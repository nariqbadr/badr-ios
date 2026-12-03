import Foundation
import UIKit

// MARK: - Community 2.0 (X-like): polls, bookmarks, edits, tags, views, drafts — data and calls.
// Every feature shows only when the site's c_me lists it in «features»; drafts are the phone's own and always there.

/// A poll in a post: its options and votes; «mine» is the viewer's choice (-1: not voted).
struct Poll: Hashable {
    struct Opt: Hashable { let text: String; var votes: Int }
    var options: [Opt]; var total: Int; var endsAt: Int; var closed: Bool; var mine: Int
    init(_ j: J) {
        options = j["options"].array.map { o in o.raw is String ? Opt(text: o.str, votes: 0) : Opt(text: o["text"].str, votes: o["votes"].int) }
        total = j["total"].int; endsAt = j["endsAt"].int; closed = j["closed"].bool(); mine = j["mine"].isNull ? -1 : j["mine"].int
    }
    init(options: [Opt], total: Int, endsAt: Int, closed: Bool, mine: Int) { self.options = options; self.total = total; self.endsAt = endsAt; self.closed = closed; self.mine = mine }
    var ended: Bool { closed || (endsAt > 0 && Double(endsAt) <= Date().timeIntervalSince1970) }
    /// «متبقٍ ٥ ساعات» · «انتهى»
    var left: String {
        if ended { return tr("انتهى") }
        let s = max(60, Double(endsAt) - Date().timeIntervalSince1970)
        let f = DateComponentsFormatter(); var cal = Calendar(identifier: .gregorian); cal.locale = L.locale; f.calendar = cal
        f.unitsStyle = .full; f.maximumUnitCount = 1; f.allowedUnits = s >= 86400 ? [.day] : s >= 3600 ? [.hour] : [.minute]
        return tr("متبقٍ {0}", L.digits(f.string(from: s) ?? ""))
    }
    /// «N صوت» — in Arabic with its number's form (صوت واحد · صوتان · ٣ أصوات · ١١ صوتًا), as the site writes it
    @MainActor var votesText: String {
        guard L.ar else { return tr("{0} صوت", Community.num(total)) }
        let n = total
        if n == 1 { return "صوت واحد" }
        if n == 2 { return "صوتان" }
        if n >= 3 && n <= 10 { return "\(n.ar) أصوات" }
        if n >= 1000 || n == 0 { return "\(Community.num(n)) صوت" }
        return "\(n.ar) صوتًا"
    }
}

/// every Community 2.0 feature key (c_me «features»)
let CM_ALL_FEATURES: Set<String> = ["polls", "bookmarks", "edit", "alt", "threads", "tags", "views", "share"]

/// The poll durations offered in the composer (hours, label)
var POLL_HOURS: [(Int, String)] { [(1, tr("ساعة")), (6, tr("٦ ساعات")), (24, tr("يوم")), (72, tr("٣ أيام")), (168, tr("٧ أيام"))] }

extension Community {
    /// a vote in a poll (one, final); the bars come back with everyone's votes
    @discardableResult func vote(_ p: Post, _ opt: Int) async -> String? {
        guard var q = p.poll, q.mine < 0, !q.ended, opt >= 0, opt < q.options.count else { return nil }
        if me == nil { return tr("سجّل الدخول أولًا.") }
        if Demo.on { q.options[opt].votes += 1; q.total += 1; q.mine = opt; p.poll = q; objectWillChange.send(); return nil }
        do {
            let j = try await api("c_vote", form: ["postId": "\(p.id)", "opt": "\(opt)"])
            if !j["poll"].isNull { p.poll = Poll(j["poll"]) } else { q.options[opt].votes += 1; q.total += 1; q.mine = opt; p.poll = q }
            objectWillChange.send(); return nil
        } catch {
            if let d = (error as? CmError)?.data, !d["poll"].isNull { p.poll = Poll(d["poll"]); objectWillChange.send() }
            return Community.msg(error)
        }
    }
    /// «المحفوظات»: on / off (private to the viewer)
    @discardableResult func bookmark(_ p: Post) async -> String? {
        let on = !p.bookmarked; p.bookmarked = on; p.bookmarks = max(0, p.bookmarks + (on ? 1 : -1)); objectWillChange.send()
        if Demo.on { return nil }
        do {
            let j = try await api("c_bookmark", form: ["postId": "\(p.id)", "on": on ? "1" : "0"])
            p.bookmarked = j["bookmarked"].bool(on); if !j["bookmarks"].isNull { p.bookmarks = j["bookmarks"].int }; objectWillChange.send(); return nil
        } catch { p.bookmarked = !on; p.bookmarks = max(0, p.bookmarks + (on ? -1 : 1)); objectWillChange.send(); return Community.msg(error) }
    }
    func bookmarks(before: Int) async throws -> Page {
        if Demo.on { return Demo.page(before, bookmarked: true) }
        return page(try await api("c_bookmarks", query: ["before": "\(before)"]))
    }
    /// the posts with #tag (without the «#»)
    func tagFeed(_ tag: String, before: Int) async throws -> Page {
        if Demo.on { return Demo.page(before, tag: tag) }
        return page(try await api("c_tag", query: ["tag": tag, "before": "\(before)"]))
    }
    /// «الأكثر تداولًا»: the top tags of the last two days (kept 5 minutes)
    func trends() async -> [(tag: String, posts: Int)] {
        if Demo.on { return Demo.trends }
        if let t = TrendCache.at, Date().timeIntervalSince(t) < 300 { return TrendCache.items }
        guard let j = try? await api("c_trends") else { return TrendCache.items }
        TrendCache.items = j["items"].array.map { (tag: $0["tag"].str, posts: $0["posts"].int) }.filter { !$0.tag.isEmpty }; TrendCache.at = Date()
        return TrendCache.items
    }
    /// edits a post's text (its writer, within 30 minutes, 5 times at most); an edit with an insult is kept back for
    /// review as a new post is (its notice; c_delete with its id takes the edit back and the post returns as it was)
    func edit(_ p: Post, text: String) async throws -> HeldPost? {
        if Demo.on { p.text = text; p.edited = Int(Date().timeIntervalSince1970); objectWillChange.send(); return nil }
        let j = try await api("c_edit", form: ["postId": "\(p.id)", "text": text])
        if j["held"].bool() { return HeldPost(id: j["id"].int > 0 ? j["id"].int : p.id, preview: j["preview"].str) }
        if !j["post"].isNull { let n = Post(j["post"]); p.text = n.text; p.edited = n.edited; p.editable = n.editable } else { p.text = text; p.edited = Int(Date().timeIntervalSince1970) }
        objectWillChange.send(); return nil
    }
    /// a post's versions, oldest first (the current one last)
    func edits(_ id: Int) async throws -> [(text: String, at: Int)] {
        if Demo.on { return Demo.edits }
        return try await api("c_edits", query: ["postId": "\(id)"])["items"].array.map { (text: $0["text"].str, at: $0["at"].int) }
    }
    /// accounts for «@» in the composer (the site's own search)
    func mentionPeople(_ q: String) async -> [Member] {
        if Demo.on { return Demo.people.filter { q.isEmpty || $0.handle.lowercased().hasPrefix(q.lowercased()) || $0.name.contains(q) } }
        // (with its «@»: c_search answers nothing under 2 characters and takes the «@» off for the names, so «@m» finds
        // people from the first letter)
        return (try? await api("c_search", query: ["q": "@" + q, "before": "0"]))?["people"].array.map(Member.init) ?? []
    }
}
enum TrendCache {
    nonisolated(unsafe) static var items: [(tag: String, posts: Int)] = []
    nonisolated(unsafe) static var at: Date?
}

/// Views: the posts at least half on screen for a second, sent together (≤ 50) after ~2 s of quiet.
@MainActor final class ViewTracker {
    static let shared = ViewTracker()
    private var pending: [Int] = []
    private var sent = Set<Int>()
    private var task: Task<Void, Never>?
    /// a batch is on its way: its task is not cancelled (that cancelled the request, and the loop then took every id still
    /// waiting off the list without sending it: views seen while one was being sent were lost)
    private var sending = false
    func add(_ id: Int) {
        guard Community.shared.has("views"), id > 0, !sent.contains(id) else { return }
        sent.insert(id); pending.append(id)
        if !sending { schedule() }
    }
    /// the next batch, 2 s after the last one seen (at once with 50 waiting)
    private func schedule() {
        task?.cancel()
        task = Task { [weak self] in
            try? await Task.sleep(nanoseconds: (self?.pending.count ?? 0) >= 50 ? 0 : 2_000_000_000)
            if Task.isCancelled { return }
            await self?.flush()
        }
    }
    private func flush() async {
        sending = true
        let all = pending; pending.removeAll()
        for k in stride(from: 0, to: all.count, by: 50) where !Demo.on {
            let ids = all[k..<min(k + 50, all.count)]
            _ = try? await Community.shared.api("c_view", form: ["ids": ids.map(String.init).joined(separator: ",")], retry: false)
        }
        sending = false
        // the ones seen meanwhile: their own batch, after the same quiet time
        if !pending.isEmpty { schedule() }
    }
}
/// where a card is on screen (read without redrawing it)
@MainActor final class VisBox { var f: CGRect = .zero
    var half: Bool { let s = UIScreen.main.bounds; let v = f.intersection(s); return f.height > 0 && !v.isNull && v.height >= min(f.height, s.height) * 0.5 }
}

// MARK: - drafts (on the phone)

struct DraftMedia: Codable, Hashable { var kind: String; var file: String; var alt: String }
struct Draft: Codable, Identifiable, Hashable {
    var id: String; var text: String; var parts: [String]; var poll: [String]?; var hours: Int; var media: [DraftMedia]; var embed: String; var at: Double
}
enum Drafts {
    private static let key = "cmDrafts"
    /// a draft chosen in another composer (a reply's draft opens its own composer)
    nonisolated(unsafe) static var pendingLoad: String?
    static var dir: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("drafts")
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d
    }
    static func all() -> [Draft] {
        guard let d = UserDefaults.standard.data(forKey: key), let l = try? JSONDecoder().decode([Draft].self, from: d) else { return [] }
        return l.sorted { $0.at > $1.at }
    }
    private static func write(_ l: [Draft]) { UserDefaults.standard.set(try? JSONEncoder().encode(l), forKey: key) }
    static func save(_ d: Draft) { var l = all().filter { $0.id != d.id }; l.insert(d, at: 0); write(Array(l.prefix(50))) }
    /// removes a draft (and its kept pictures and video, unless they are still in use)
    static func remove(_ id: String, except: Set<String> = []) {
        let l = all()
        if let d = l.first(where: { $0.id == id }) { for m in d.media where !except.contains(m.file) { try? FileManager.default.removeItem(at: dir.appendingPathComponent(m.file)) } }
        write(l.filter { $0.id != id })
    }
    /// a picture kept for a draft: its file name in the drafts folder
    static func keep(_ img: UIImage) -> String? {
        let n = "img-\(UUID().uuidString).jpg"
        guard let d = img.jpegData(compressionQuality: 0.9), (try? d.write(to: dir.appendingPathComponent(n))) != nil else { return nil }
        return n
    }
    /// a video kept for a draft: moved into the drafts folder (it is not copied: it may be large)
    static func keepVideo(_ u: URL) -> String? {
        if u.deletingLastPathComponent().standardizedFileURL == dir.standardizedFileURL { return u.lastPathComponent }
        let n = "mv-\(UUID().uuidString).\(u.pathExtension.isEmpty ? "mov" : u.pathExtension)"
        do { try FileManager.default.moveItem(at: u, to: dir.appendingPathComponent(n)); return n } catch { return nil }
    }
    static func url(_ file: String) -> URL? { let u = dir.appendingPathComponent(file); return FileManager.default.fileExists(atPath: u.path) ? u : nil }
}

// MARK: - the screenshots' sample community (simulator only: BZ_DEMO=1 / BZ_FEATURES=all)

enum Demo {
    #if targetEnvironment(simulator)
    static let on = ProcessInfo.processInfo.environment["BZ_ROUTE"] != nil && ProcessInfo.processInfo.environment["BZ_DEMO"] == "1"
    static let features: Set<String>? = {
        guard ProcessInfo.processInfo.environment["BZ_ROUTE"] != nil, let f = ProcessInfo.processInfo.environment["BZ_FEATURES"], !f.isEmpty else { return nil }
        return f == "all" ? CM_ALL_FEATURES : f == "none" ? [] : Set(f.split(separator: ",").map(String.init))
    }()
    #else
    static let on = false
    static let features: Set<String>? = nil
    #endif
    @MainActor static func apply(_ cm: Community) {
        if let f = features, cm.features != f { cm.features = f }
        guard on else { return }
        if cm.me == nil { cm.me = me }
    }
    static var now: Int { Int(Date().timeIntervalSince1970) }
    static let me = Member(J(["id": 9001, "handle": "abdullah", "name": "عبدالله", "badges": ["verified"], "followers": 120, "following": 80, "email": "abdullah@example.com"] as [String: Any]))
    private static func m(_ id: Int, _ h: String, _ n: String, _ b: [String] = []) -> [String: Any] { ["id": id, "handle": h, "name": n, "badges": b] }
    static let people: [Member] = [m(9002, "maryam_q", "مريم", ["teacher"]), m(9003, "yusuf", "يوسف"), m(9004, "maher", "ماهر", ["reciter"]), m(9005, "sara_h", "سارة")].map { Member(J($0)) }
    /// a sample picture, kept in the image cache under a made-up address
    @MainActor static func img(_ sky: String) -> String {
        let u = "https://bawazirquran.com/demo/\(sky).jpg"
        if let i = SkyImages.image(sky, small: false), let url = URL(string: u) { ImageCache.shared.put(i, url) }
        return u
    }
    @MainActor private static var built: [Post]?
    @MainActor static var posts: [Post] { if let b = built { return b }; let l = build(); built = l; return l }
    private typealias D = [String: Any]
    private static func opt(_ s: String, _ v: Int) -> D { ["text": s, "votes": v] }
    private static func poll(_ o: [D], _ total: Int, _ ends: Int, _ closed: Bool, _ mine: Int) -> D { ["options": o, "total": total, "endsAt": ends, "closed": closed, "mine": mine] }
    private static func to(_ id: Int, _ h: String) -> D { ["id": id, "handle": h] }
    @MainActor private static func photo(_ sky: String, _ alt: String) -> D { ["type": "image", "url": img(sky), "path": "", "w": 1280, "h": 854, "alt": alt] }
    @MainActor private static func build() -> [Post] {
        let t = now
        let yusuf = m(9003, "yusuf", "يوسف"), maryam = m(9002, "maryam_q", "مريم", ["teacher"]), maher = m(9004, "maher", "ماهر", ["reciter"]), sara = m(9005, "sara_h", "سارة")
        let mine = m(9001, "abdullah", "عبدالله", ["verified"])
        var l: [D] = []
        var x: D = ["id": 101, "author": maryam, "text": "ما الوقت الذي تفضّله لمراجعة حفظك؟ #مراجعة", "created": t - 3600, "likes": 34, "replies": 6, "reposts": 3, "views": 2400, "bookmarks": 9]
        x["poll"] = poll([opt("بعد الفجر", 0), opt("بعد العصر", 0), opt("قبل النوم", 0)], 128, t + 5 * 3600 + 600, false, -1); l.append(x)
        x = ["id": 102, "author": maher, "text": "أيّ السور تحبّ أن تسمعها في رمضان؟ #رمضان", "created": t - 7200, "likes": 12500, "replies": 340, "reposts": 1200, "views": 48200, "bookmarked": true, "bookmarks": 210]
        x["poll"] = poll([opt("سورة الكهف", 412), opt("سورة يس", 230), opt("سورة الرحمن", 96), opt("سورة الملك", 61)], 799, t + 26 * 3600, false, 0); l.append(x)
        x = ["id": 103, "author": sara, "text": "منظر الغروب من شرفة الحرم اليوم، سبحان الله 🤍 #الحرم", "created": t - 9000, "likes": 860, "replies": 21, "reposts": 40, "views": 9100, "bookmarks": 15]
        x["media"] = [photo("sunset", "سماء الغروب بألوان ذهبية وبرتقالية فوق الأفق، والشمس تلامس الأرض"), photo("dusk", "")]; l.append(x)
        x = ["id": 104, "author": mine, "mine": true, "text": "جزاكم الله خيرًا على الختمة المباركة @maryam_q — نلتقي في الختمة القادمة بإذن الله #ختمة #القرآن", "created": t - 1200, "edited": t - 600, "editable": true]
        x["likes"] = 45; x["replies"] = 4; x["views"] = 610; x["bookmarks"] = 2; l.append(x)
        x = ["id": 105, "author": yusuf, "hasThread": true, "text": "خمس فوائد من سورة الكهف 🧵 (١/٣)\nالأولى: الفتنة في الدين، وعلاجها الصحبة الصالحة. #الكهف", "created": t - 20000, "likes": 230, "replies": 12, "reposts": 30, "views": 5300]
        l.append(x)
        x = ["id": 106, "author": yusuf, "text": "(٢/٣) الثانية: فتنة المال، وعلاجها معرفة حقيقة الدنيا.", "created": t - 19950, "selfReply": true, "likes": 120, "views": 3900]
        x["replyTo"] = to(105, "yusuf"); l.append(x)
        x = ["id": 107, "author": yusuf, "text": "(٣/٣) الثالثة: فتنة العلم، وعلاجها التواضع. والرابعة والخامسة في التعليقات 🌿", "created": t - 19900, "selfReply": true, "likes": 98, "views": 3500, "bookmarked": true]
        x["replyTo"] = to(106, "yusuf"); l.append(x)
        x = ["id": 108, "author": maryam, "text": "انتهى استطلاع الأسبوع الماضي، شكرًا لكل من شارك 🌷", "created": t - 90000, "likes": 77, "views": 1500]
        x["poll"] = poll([opt("حلقة أسبوعية", 64), opt("حلقتان", 101)], 165, t - 3600, true, 1); l.append(x)
        return l.map { Post(J($0)) }
    }
    @MainActor static func page(_ before: Int, bookmarked: Bool = false, tag: String? = nil) -> Community.Page {
        var l = posts
        // (cmfeed2: the feed from the photos on: ALT, the edited post, the thread)
        if !bookmarked && tag == nil && ProcessInfo.processInfo.environment["BZ_ROUTE"] == "cmfeed2" { l = Array(l.dropFirst(2)) }
        if bookmarked { l = l.filter(\.bookmarked) }
        if let tag { l = l.filter { $0.text.contains("#" + tag) }; if l.isEmpty { l = Array(posts.prefix(3)) } }
        return Community.Page(items: before > 0 ? [] : l.map { FeedItem(key: 0, post: $0, repostBy: nil) }, next: 0, user: nil)
    }
    @MainActor static func search(_ q: String, _ before: Int) -> Community.Page {
        var p = page(before, tag: q.hasPrefix("#") ? String(q.dropFirst()) : nil); p.people = people.filter { $0.handle.hasPrefix(q.lowercased()) }; return p
    }
    @MainActor static func thread(_ id: Int) -> (Post, [Post], [Post], [Post])? {
        guard let p = posts.first(where: { $0.id == id }) else { return nil }
        let anc = id == 106 ? posts.filter { $0.id == 105 } : id == 107 ? posts.filter { [105, 106].contains($0.id) } : []
        let chain = id == 105 ? posts.filter { [106, 107].contains($0.id) } : id == 106 ? posts.filter { $0.id == 107 } : []
        let rep = id == 104 || id == 102 ? [posts[0]] : []
        return (p, rep, anc, chain)
    }
    static let trends: [(tag: String, posts: Int)] = [("رمضان", 1240), ("ختمة", 860), ("القرآن", 640), ("تدبر", 410), ("الكهف", 233), ("مراجعة", 120), ("الحرم", 98)]
    static var edits: [(text: String, at: Int)] {
        [("جزاكم الله خيرًا على الختمة @maryam_q #ختمة", now - 1200),
         ("جزاكم الله خيرًا على الختمة المباركة @maryam_q #ختمة #القرآن", now - 900),
         ("جزاكم الله خيرًا على الختمة المباركة @maryam_q — نلتقي في الختمة القادمة بإذن الله #ختمة #القرآن", now - 600)]
    }
    /// two drafts for the drafts list's picture
    static func seedDrafts() {
        guard on, Drafts.all().isEmpty else { return }
        Drafts.save(Draft(id: "d1", text: "اللهم اجعل القرآن ربيع قلوبنا ونور صدورنا", parts: [], poll: nil, hours: 24, media: [], embed: "", at: Date().timeIntervalSince1970 - 3600))
        Drafts.save(Draft(id: "d2", text: "أيّ وقت يناسبكم لحلقة التسميع؟", parts: [], poll: ["بعد الفجر", "بعد المغرب"], hours: 24, media: [], embed: "", at: Date().timeIntervalSince1970 - 600))
    }
}
