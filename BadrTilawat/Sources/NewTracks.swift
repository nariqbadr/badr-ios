import Foundation
import BackgroundTasks
import UserNotifications

/// «تلاوة جديدة» on the iPhone, as on Android: in the background (when iOS lets the app refresh, about every few hours) the
/// site's list is compared with the one seen last time, and up to three new recitations are announced. «صلوات الحرمين» are
/// left to their own notification. (3 Dec: Android announced the new recitations, the iPhone nothing.)
enum NewTracks {
    static let task = "com.bawazirquran.app.newtracks"
    private static let knownKey = "knownTracks"

    /// at launch, before the app finishes launching
    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: task, using: nil) { t in
            guard let t = t as? BGAppRefreshTask else { t.setTaskCompleted(success: false); return }
            schedule()
            let work = Task { @MainActor in
                await check()
                t.setTaskCompleted(success: true)
            }
            t.expirationHandler = { work.cancel() }
        }
    }

    /// the next check: not before 3 hours (iOS chooses the moment)
    static func schedule() {
        let r = BGAppRefreshTaskRequest(identifier: task)
        r.earliestBeginDate = Date(timeIntervalSinceNow: 3 * 3600)
        try? BGTaskScheduler.shared.submit(r)
    }

    /// the list as it is now, when nothing was kept yet: only what comes after is announced
    @MainActor static func seed() {
        guard UserDefaults.standard.string(forKey: knownKey) == nil, let d = Repo.shared.data, !d.recitations.isEmpty else { return }
        UserDefaults.standard.set(d.recitations.map(\.id).joined(separator: ","), forKey: knownKey)
    }

    /// the title and the reciter, unless the title names him already (his family name in it)
    static func withWho(_ title: String, _ who: String) -> String {
        let name = (who.components(separatedBy: " - ").first ?? who).trimmingCharacters(in: .whitespaces)
        guard let last = name.split(separator: " ").last(where: { $0.count >= 3 }) else { return title }
        return title.contains(last) ? title : title + " — " + name
    }

    @MainActor static func check() async {
        await Repo.shared.refresh()
        guard !Repo.shared.offline, let d = Repo.shared.data else { return }
        guard d.site.sec("notifications"), d.site.j["app"]["newTracksNotify"].bool(true) else { return }
        // the site announces them at once now (Push): the list is kept up to date, nothing announced a second time
        let pushed = UserDefaults.standard.bool(forKey: Push.okKey)
        let known = Set((UserDefaults.standard.string(forKey: knownKey) ?? "").split(separator: ",").map(String.init))
        UserDefaults.standard.set(d.recitations.map(\.id).joined(separator: ","), forKey: knownKey)
        if known.isEmpty || pushed { return }
        let fresh = d.recitations.filter { !known.contains($0.id) && $0.collection != "haramain" }.prefix(3)
        if fresh.isEmpty { return }
        let c = UNUserNotificationCenter.current()
        guard await c.notificationSettings().authorizationStatus == .authorized else { return }
        for (i, t) in fresh.enumerated() {
            let n = UNMutableNotificationContent()
            n.title = t.isVideo ? tr("تلاوة مرئية جديدة") : tr("تلاوة جديدة")
            n.body = withWho(t.title, Repo.shared.reciter(t.reciterId)?.name ?? "")
            n.sound = .default
            n.userInfo = ["track": t.id]
            if let a = await picture(t.cover, i) { n.attachments = [a] }
            try? await c.add(UNNotificationRequest(identifier: "newtrack-\(i)", content: n, trigger: nil))
        }
    }

    /// the cover, kept as a file for the notification
    @MainActor private static func picture(_ raw: String, _ i: Int) async -> UNNotificationAttachment? {
        guard let u = Repo.media(raw), let (data, r) = try? await URLSession.shared.data(from: u),
              (r as? HTTPURLResponse)?.statusCode == 200, !data.isEmpty else { return nil }
        let f = FileManager.default.temporaryDirectory.appendingPathComponent("newtrack-\(i)-\(UUID().uuidString).jpg")
        guard (try? data.write(to: f)) != nil else { return nil }
        return try? UNNotificationAttachment(identifier: "cover", url: f)
    }
}
