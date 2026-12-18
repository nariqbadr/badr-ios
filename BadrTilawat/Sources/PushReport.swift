import UIKit
import UserNotifications

/// 18 Dec: what became of the prayers' alerts on this iPhone, for the dashboard's «تقرير الصلوات».
///
/// iOS wakes no app when its own notifications come, so this looks back each time the app is opened: each adhan and iqama
/// set for a prayer whose time has passed (the last day and a half) is found in the notification centre (shown), or else
/// was set and the notification settings let it through (most likely shown), or the settings stop it (and which one), or it
/// was never set. Only reads; nothing here can change an alert. And with the registration: how the phone is set for the
/// app's notifications (the dashboard shows what would stop them), and the sounds' names (the dashboard's tests sound the
/// same adhan and iqama).
enum PushReport {
    private static let doneKey = "pushRepDone", sinceKey = "pushRepSince"
    private static let five: Set<String> = ["fajr", "dhuhr", "asr", "maghrib", "isha"]

    /// the phone's settings for the dashboard (sent with the token)
    static func diag() async -> String {
        let s = await UNUserNotificationCenter.current().notificationSettings()
        var o: [String: Any] = ["rep": true]
        o["alert"] = s.authorizationStatus == .authorized || s.authorizationStatus == .provisional ? s.alertSetting != .disabled : false
        o["sound"] = s.soundSetting != .disabled
        o["lock"] = s.lockScreenSetting != .disabled
        o["ns"] = s.notificationCenterSetting != .disabled
        if #available(iOS 15.0, *) { o["ts"] = s.timeSensitiveSetting != .disabled }
        await MainActor.run {
            let p = Prayers.shared
            o["on"] = p.alertsOn; o["rs"] = p.ringSilent; o["pre"] = p.preMinutes
            var ad: [String: String] = [:], pt: [String: Int] = [:], iq: [String] = []
            for x in p.forDay(Date()) where five.contains(x.key) {
                ad[x.key] = p.mode(x.key); pt[x.key] = Int(x.time.timeIntervalSince1970)
                if p.iqamaAt(x) != nil { iq.append(x.key) }
            }
            o["ad"] = ad; o["pt"] = pt; o["iqk"] = iq
            o["tz"] = TimeZone.current.secondsFromGMT() / 60
            if let n = Adhan.soundName(false) { o["snd"] = n }
            if let n = Adhan.soundName(true) { o["snf"] = n }
            if let n = Adhan.iqSoundName() { o["iqs"] = n }
        }
        guard let d = try? JSONSerialization.data(withJSONObject: o), let t = String(data: d, encoding: .utf8) else { return "" }
        return t
    }

    /// at each opening: the prayers' alerts that came since the last look
    static func run() {
        guard let tok = UserDefaults.standard.string(forKey: "apnsTok"), !tok.isEmpty else { return }
        Task {
            let now = Date().timeIntervalSince1970
            let since = UserDefaults.standard.double(forKey: sinceKey)
            if since == 0 { UserDefaults.standard.set(now, forKey: sinceKey); return }   // the first opening of this version: from now on
            let s = await UNUserNotificationCenter.current().notificationSettings()
            let delivered = Set(await UNUserNotificationCenter.current().deliveredNotifications().map(\.request.identifier))
            // told already (kept three days: «p-fajr-<prayer's time>»)
            var done = Set((UserDefaults.standard.stringArray(forKey: doneKey) ?? []).filter { (Double($0.split(separator: "-").last ?? "") ?? 0) > now - 3 * 86400 })
            let allowed = s.authorizationStatus == .authorized || s.authorizationStatus == .provisional
            var ev: [[String: Any]] = []
            let day = DateFormatter(); day.locale = Locale(identifier: "en_US_POSIX"); day.dateFormat = "yyyy-MM-dd"
            // what was handed to iOS, from the plan's log: «cls|key|prayer's time|when it comes»
            let plan = (UserDefaults.standard.stringArray(forKey: "prayerPlanLog") ?? []).compactMap { e -> (String, String, Double, Double)? in
                let f = e.split(separator: "|").map(String.init)
                guard f.count == 4, let at = Double(f[2]), let fire = Double(f[3]) else { return nil }
                return (f[0], f[1], at, fire)
            }
            func look(_ cls: String, _ key: String, _ at: Double, _ fire: Double, planned: Bool) {
                let id = "\(cls)-\(key)-\(Int(at))"
                guard !done.contains(id) else { return }
                done.insert(id)
                var st = "likely", w: [String] = []
                if !planned { st = "bad"; w.append("plan") }
                else if delivered.contains(id) { st = "ok" }
                else if !allowed { st = "bad"; w.append("denied") }
                else if s.alertSetting == .disabled { st = "bad"; w.append("alert") }
                if planned && allowed && s.soundSetting == .disabled { if st != "bad" { st = "quiet" }; w.append("sound") }
                ev.append(["d": day.string(from: Date(timeIntervalSince1970: at)), "k": key, "c": cls == "p" ? "adhan" : "iqama", "st": st, "w": w.joined(separator: ","), "at": Int(fire)])
            }
            for (cls, key, at, fire) in plan where (cls == "p" || cls == "iq") && five.contains(key) && fire <= now - 60 && fire > max(since, now - 36 * 3600) {
                look(cls, key, at, fire, planned: true)
            }
            // a prayer whose alert is on but was never handed to iOS (the app not opened for days, or iOS's 64 kept)
            let (on, never): (Bool, [(String, Double)]) = await MainActor.run {
                let p = Prayers.shared
                guard p.alertsOn else { return (false, []) }
                var out: [(String, Double)] = []
                for d in [-1, 0] {
                    guard let dd = Calendar.current.date(byAdding: .day, value: d, to: Date()) else { continue }
                    for x in p.forDay(dd) where five.contains(x.key) && p.mode(x.key) != "off" {
                        let t = x.time.timeIntervalSince1970
                        if t < now - 60 && t > max(since, now - 36 * 3600) && !plan.contains(where: { $0.0 == "p" && $0.1 == x.key && abs($0.2 - t) < 15 * 60 }) { out.append((x.key, t)) }
                    }
                }
                return (true, out)
            }
            if on { for (k, t) in never { look("p", k, t, t, planned: false) } }
            guard !ev.isEmpty else { return }
            var req = URLRequest(url: URL(string: Repo.ajax + "?action=bz&do=push_rep")!)
            req.httpMethod = "POST"; req.timeoutInterval = 15
            req.setValue(Repo.ua, forHTTPHeaderField: "User-Agent")
            req.setValue("application/x-www-form-urlencoded; charset=utf-8", forHTTPHeaderField: "Content-Type")
            guard let evj = try? JSONSerialization.data(withJSONObject: ev), let evs = String(data: evj, encoding: .utf8) else { return }
            req.httpBody = "token=\(form(tok))&p=i&ev=\(form(evs))".data(using: .utf8)
            guard let (data, r) = try? await URLSession.shared.data(for: req), (r as? HTTPURLResponse)?.statusCode == 200,
                  let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any], (j["ok"] as? Bool) == true else { return }
            // told: not told again (the newest few hundred kept)
            UserDefaults.standard.set(Array(done), forKey: doneKey)
        }
    }
    static func form(_ s: String) -> String {
        var ok = CharacterSet.alphanumerics; ok.insert(charactersIn: "-._~")
        return s.addingPercentEncoding(withAllowedCharacters: ok) ?? ""
    }
}
