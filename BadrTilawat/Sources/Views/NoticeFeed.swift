import SwiftUI
import UserNotifications

/// «التنبيهات» (7 Dec): not only the dashboard's notices — what was added lately (recitations, videos, the Two Holy
/// Mosques' prayers) and the notifications this phone received (who leads now, new recitations), newest first; the
/// ones not read yet marked, and «قراءة الكل».
enum NoticeFeed {
    struct Item: Identifiable, Equatable {
        let id: String, icon: String, title: String, text: String, at: Date
        var track = "", link = "", open = ""
    }
    private static let d = UserDefaults.standard

    // MARK: the notifications received (kept 30 days, 80 at most)
    static func log(_ c: UNNotificationContent, at: Date = Date(), id: String) {
        let u = c.userInfo
        if u["adhan"] != nil || u["iqama"] != nil || id.hasSuffix("-test") { return }
        if c.title.isEmpty && c.body.isEmpty { return }
        var l = d.array(forKey: "pushLog") as? [[String: Any]] ?? []
        // 13 Dec: a notification repeated each day (the wird) keeps one identifier — it was taken as logged already and
        // only its first day ever showed. One shown is its identifier and its moment (a minute either way: the same one)
        let ts = at.timeIntervalSince1970
        if l.contains(where: { (($0["rid"] as? String) ?? ($0["id"] as? String)) == id && abs(($0["at"] as? Double ?? 0) - ts) < 90 }) { return }
        l.insert(["id": id + "@" + String(Int(ts)), "rid": id, "title": c.title, "body": c.body, "at": at.timeIntervalSince1970,
                  "track": u["track"] as? String ?? "", "open": u["open"] as? String ?? ""], at: 0)
        let cut = Date().addingTimeInterval(-30 * 86400).timeIntervalSince1970
        d.set(Array(l.filter { ($0["at"] as? Double ?? 0) > cut }.prefix(80)), forKey: "pushLog")
    }
    /// the ones still in the notification centre (received while the app was closed)
    static func collectDelivered() {
        UNUserNotificationCenter.current().getDeliveredNotifications { ns in
            DispatchQueue.main.async { for n in ns { log(n.request.content, at: n.date, id: n.request.identifier) } }
        }
    }

    // made once (a formatter is slow to make, and the bell asks on every screen)
    private static let iso = ISO8601DateFormatter()
    private static let isoF: ISO8601DateFormatter = { let i = ISO8601DateFormatter(); i.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return i }()
    private static let plain: DateFormatter = { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "UTC"); return f }()
    private static func date(_ s: String) -> Date? {
        if s.isEmpty { return nil }
        if let x = iso.date(from: s) ?? isoF.date(from: s) { return x }
        for p in ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd"] { plain.dateFormat = p; if let x = plain.date(from: s) { return x } }
        return nil
    }
    // the list worked out once for the same data and the same notifications
    @MainActor private static var cache: (key: String, items: [Item])?

    @MainActor static func items(_ repo: Repo) -> [Item] {
        let log = d.array(forKey: "pushLog") as? [[String: Any]] ?? []
        let key = "\(L.code):\(ObjectIdentifier(repo).hashValue):\(repo.data?.recitations.count ?? -1):\(repo.data?.notices.count ?? -1):\(repo.data?.recitations.first?.id ?? ""):\(log.count):\((log.first?["id"] as? String) ?? ""):\(Int(Date().timeIntervalSince1970 / 600))"
        if let c = cache, c.key == key { return c.items }
        var out: [Item] = []
        for n in repo.data?.notices ?? [] {
            out.append(Item(id: "n:" + n.id, icon: "bell", title: n.title, text: n.text, at: date(n.date) ?? .distantPast, link: n.link))
        }
        // what was added in the last two weeks
        let since = Date().addingTimeInterval(-14 * 86400)
        let added = (repo.data?.recitations ?? []).compactMap { t -> (Track, Date)? in
            let at = t.stamp
            guard at > since, at <= Date().addingTimeInterval(600) else { return nil }
            return (t, at)
        }.sorted { $0.1 > $1.1 }.prefix(30)
        for (t, at) in added {
            let kind = t.isHaramPrayer ? tr("صلاة جديدة من الحرمين") : t.isVideo ? tr("تلاوة مرئية جديدة") : tr("تلاوة جديدة")
            let who = repo.reciter(t.reciterId).map { Repo.withSheikh($0.name) } ?? ""
            out.append(Item(id: "t:" + t.id, icon: t.isHaramPrayer ? "mosque" : t.isVideo ? "play" : "headphones", title: kind, text: t.title + (who.isEmpty || t.title.contains(who) ? "" : " — " + who), at: at, track: t.id))
        }
        // the notifications received: the imams («يتقدم الآن»), and what the list above does not have already
        let have = Set(out.map(\.track).filter { !$0.isEmpty })
        for p in log {
            let tid = (p["track"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? ((p["open"] as? String).flatMap { $0.hasPrefix("track/") ? String($0.dropFirst(6)) : nil } ?? "")
            if !tid.isEmpty && have.contains(tid) { continue }
            let open = p["open"] as? String ?? ""
            out.append(Item(id: "p:" + (p["id"] as? String ?? ""), icon: open.hasPrefix("live") ? "mosque" : "bell", title: p["title"] as? String ?? "", text: p["body"] as? String ?? "",
                            at: Date(timeIntervalSince1970: p["at"] as? Double ?? 0), track: tid, open: open))
        }
        let res = out.sorted { $0.at > $1.at }
        cache = (key, res)
        return res
    }

    // MARK: read / not read
    // 9 Dec: «قراءة الكل» also remembers when it was pressed: whatever is dated before it counts as read, even when it
    // reaches the list only later (a notification gathered from the notification centre afterwards, a prayer published
    // before but loaded after) — it came back unread after «قراءة الكل». And the ids kept are the newest 400 (a Set has no
    // order: its «last 400» were any 400)
    static var seen: Set<String> { Set((d.string(forKey: "feedSeen") ?? "").split(separator: ",").map(String.init)) }
    static var readAt: Double { d.double(forKey: "feedReadAt") }
    static func isRead(_ n: Item, _ s: Set<String>, _ at: Double) -> Bool { s.contains(n.id) || n.at.timeIntervalSince1970 <= at }
    static func markRead(_ ids: [String]) {
        var order = (d.string(forKey: "feedSeen") ?? "").split(separator: ",").map(String.init)
        let have = Set(order)
        order += ids.filter { !have.contains($0) }
        d.set(order.suffix(400).joined(separator: ","), forKey: "feedSeen")
    }
    static func markAll(_ ids: [String]) { markRead(ids); d.set(Date().timeIntervalSince1970, forKey: "feedReadAt") }
    @MainActor static func unread(_ repo: Repo) -> Int {
        // the first time: what is there already counts as read (no wall of dots)
        if d.object(forKey: "feedSeen") == nil { markAll(items(repo).map(\.id)); return 0 }
        let s = seen, at = readAt; return items(repo).filter { !isRead($0, s, at) }.count
    }
}

struct NoticesSheet: View {
    @EnvironmentObject var repo: Repo
    private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var seen = NoticeFeed.seen
    @State private var readAt = NoticeFeed.readAt
    @ObservedObject private var autoTr = AutoTr.shared
    var body: some View {
        let list = NoticeFeed.items(repo)
        let unread = list.filter { !NoticeFeed.isRead($0, seen, readAt) }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                SheetHead(title: tr("التنبيهات"))
                HStack {
                    Text(unread.isEmpty ? tr("لا جديد") : tr("{0} جديدة", unread.count.ar)).font(F.plex(13)).foregroundStyle(c.muted)
                    Spacer()
                    if !unread.isEmpty {
                        Button { NoticeFeed.markAll(list.map(\.id)); withAnimation { seen = NoticeFeed.seen; readAt = NoticeFeed.readAt }; repo.objectWillChange.send() } label: {
                            Text(tr("قراءة الكل")).font(F.plex(13.5, .semibold)).foregroundStyle(c.gold).padding(.horizontal, 14).padding(.vertical, 7)
                                .background(Capsule().stroke(c.gold.opacity(0.6)))
                        }.buttonStyle(Press())
                    }
                }.padding(.horizontal, 20).padding(.bottom, 8)
                if list.isEmpty { Empty(text: tr("لا توجد تنبيهات جديدة."), icon: "bell") }
                ForEach(list) { n in
                    let new = !NoticeFeed.isRead(n, seen, readAt)
                    Button { tap(n) } label: {
                        HStack(alignment: .top, spacing: 12) {
                            SiteIcon(name: n.icon == "headphones" ? "play" : n.icon, size: 19, color: c.gold).frame(width: 38, height: 38).background(Circle().fill(c.gold.opacity(new ? 0.18 : 0.08)))
                            VStack(alignment: .leading, spacing: 3) {
                                HStack(alignment: .firstTextBaseline) {
                                    Text(AutoTr.shared.t(n.title)).font(F.plex(15, new ? .bold : .semibold)).foregroundStyle(c.text).lineLimit(2)
                                    Spacer(minLength: 6)
                                    if n.at > .distantPast { Text(Self.ago(n.at)).font(F.plex(11.5)).foregroundStyle(c.faint) }
                                }
                                if !n.text.isEmpty { Text(AutoTr.shared.t(n.text)).font(F.plex(13.5)).foregroundStyle(c.muted).multilineTextAlignment(.leading).lineLimit(3) }
                            }
                            if new { Circle().fill(c.gold).frame(width: 8, height: 8).padding(.top, 8) }
                        }
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 18).fill(new ? c.gold.opacity(0.07) : c.surface.opacity(0.6)))
                        .overlay(RoundedRectangle(cornerRadius: 18).stroke(new ? c.gold.opacity(0.35) : c.lineSoft))
                    }.buttonStyle(Press()).padding(.horizontal, 16).padding(.vertical, 5)
                }
            }.padding(.bottom, 16)
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .onAppear { NoticeFeed.collectDelivered() }
    }
    static func ago(_ d: Date) -> String {
        let s = Date().timeIntervalSince(d)
        if s < 3600 { return tr("منذ {0} د", max(1, Int(s / 60)).ar) }
        if s < 86400 { return tr("منذ {0} س", Int(s / 3600).ar) }
        return tr("منذ {0} ي", Int(s / 86400).ar)
    }
    private func tap(_ n: NoticeFeed.Item) {
        NoticeFeed.markRead([n.id]); seen = NoticeFeed.seen; repo.objectWillChange.send()
        if !n.track.isEmpty, let t = repo.track(n.track) {
            dismiss()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { if t.isVideo { ui.openWatch(t.id) } else { AudioPlayer.shared.play(t); ui.playerOpen = true } }
        } else if n.open.hasPrefix("live/") {
            dismiss(); let m = String(n.open.dropFirst(5)); DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { ui.path = [.liveAt(m)] }
        } else if !n.link.isEmpty { open(n.link) }
    }
    private func open(_ l: String) {
        let u = l.hasPrefix("/") ? Repo.site.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + l : l
        if u.hasPrefix(Repo.site), let x = URL(string: u) { dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { openSiteLink(x) } }
        else if let x = URL(string: u) { UIApplication.shared.open(x) }
    }
}
