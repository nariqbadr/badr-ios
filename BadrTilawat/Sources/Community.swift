import Foundation
import UIKit
import AVFoundation
import CoreTransferable
import UniformTypeIdentifiers

struct Member: Identifiable, Hashable {
    let id: Int, handle: String, name: String, avatar: String, badges: [String], bio: String, cover: String, location: String
    let followers: Int, following: Int, posts: Int, iFollow: Bool, followsMe: Bool, email: String
    /// admin limit (read-only until this time); canLimit: this account may limit others (admin or «مشرف المجتمع»)
    let limitedUntil: Int, limitNote: String, canLimit: Bool
    /// my relation with this account: I blocked / muted it, or it blocked me
    let blocked: Bool, muted: Bool, blockedMe: Bool
    let website: String, created: Int, canFeedPin: Bool, feedPin: Int
    var limitedNow: Bool { Double(limitedUntil) > Date().timeIntervalSince1970 }
    init(_ j: J) {
        id = j["id"].int; handle = j["handle"].str; name = j["name"].str.isEmpty ? j["handle"].str : j["name"].str; avatar = j["avatar"].str
        var b = j["badges"].strings
        if b.isEmpty { switch j["verified"].int { case 1: b = ["verified"]; case 2: b = ["official"]; case 3, 9: b = ["owner"]; default: break } }
        badges = b; bio = j["bio"].str; cover = j["cover"].str; location = j["location"].str
        followers = j["followers"].int; following = j["following"].int; posts = j["posts"].int; iFollow = j["iFollow"].bool(); followsMe = j["followsMe"].bool(); email = j["email"].str
        limitedUntil = j["limitedUntil"].int; limitNote = j["limitNote"].str; canLimit = j["canLimit"].bool()
        blocked = j["rel"]["block"].bool(); muted = j["rel"]["mute"].bool(); blockedMe = j["rel"]["blockedMe"].bool()
        website = j["website"].str; created = j["created"].int; canFeedPin = j["canFeedPin"].bool(); feedPin = j["feedPin"].int
    }
}
struct CMedia: Hashable { let type: String, url: String, path: String, w: Int, h: Int
    /// «نص بديل» (ALT) of a photo, ≤ 420 characters (sites with the «alt» feature)
    var alt = ""
    init(_ j: J) { type = j["type"].str; url = j["url"].str; path = j["path"].str; w = j["w"].int; h = j["h"].int; alt = j["alt"].str }
    init(type: String, url: String, path: String, w: Int, h: Int, alt: String = "") { self.type = type; self.url = url; self.path = path; self.w = w; self.h = h; self.alt = alt }
    var json: [String: Any] { var d: [String: Any] = ["type": type, "url": url, "path": path, "w": w, "h": h]; if !alt.isEmpty { d["alt"] = alt }; return d }
}
final class Post: Identifiable, Hashable {
    let id: Int, author: Member?, media: [CMedia], embed: String, created: Date
    var text: String
    var likes: Int, reposts: Int, replies: Int, liked: Bool, reposted: Bool, gone: Bool
    let quote: Post?, replyToHandle: String, replyToId: Int, mine: Bool
    let quotes: Int, pinned: Bool, feedPinned: Bool, views: Int, replyRule: String, canReply: Bool, restricted: Bool
    /// Community 2.0 (only from a site that has them): the poll, «المحفوظات», the last edit (unix time, 0 = never),
    /// whether its writer may still edit it, and a reply to a post by the same writer (a thread)
    var poll: Poll?
    var bookmarked: Bool, bookmarks: Int, edited: Int, editable: Bool
    /// a reply to its own writer's post · a post its writer went on with (a thread) · its share link from the site
    let selfReply: Bool, hasThread: Bool, url: String
    init(_ j: J) {
        id = j["id"].int; author = j["author"].isNull ? nil : Member(j["author"]); text = j["text"].str; media = j["media"].array.map(CMedia.init); embed = j["embed"].str
        created = Date(timeIntervalSince1970: Double(j["created"].int)); likes = j["likes"].int; reposts = j["reposts"].int; replies = j["replies"].int
        liked = j["liked"].bool(); reposted = j["reposted"].bool(); quote = j["quote"].isNull ? nil : Post(j["quote"]); replyToHandle = j["replyTo"]["handle"].str; replyToId = j["replyTo"]["id"].int; mine = j["mine"].bool()
        gone = j["gone"].bool(); quotes = j["quotes"].int; pinned = j["pinned"].bool(); feedPinned = j["feedPinned"].bool(); views = j["views"].int
        replyRule = j["replyRule"].str.isEmpty ? "all" : j["replyRule"].str; canReply = j["canReply"].bool(true); restricted = j["restricted"].bool()
        poll = j["poll"].isNull || j["poll"]["options"].array.count < 2 ? nil : Poll(j["poll"])
        bookmarked = j["bookmarked"].bool(); bookmarks = j["bookmarks"].int; edited = j["edited"].int; editable = j["editable"].bool(); selfReply = j["selfReply"].bool()
        hasThread = j["hasThread"].bool(); url = j["url"].str
    }
    static func == (a: Post, b: Post) -> Bool { a.id == b.id && a.likes == b.likes && a.liked == b.liked && a.reposts == b.reposts && a.bookmarked == b.bookmarked && a.text == b.text && a.poll == b.poll }
    func hash(into h: inout Hasher) { h.combine(id) }
}
struct Notif: Identifiable { let id: Int, type: String, actor: Member, post: Post?, seen: Bool, created: Date
    init(_ j: J) { id = j["id"].int; type = j["type"].str; actor = Member(j["actor"]); post = j["post"].isNull ? nil : Post(j["post"]); seen = j["seen"].bool(); created = Date(timeIntervalSince1970: Double(j["created"].int)) }
}
struct FeedItem: Identifiable { let key: Int; let post: Post; let repostBy: Member?; var id: Int { key == 0 ? post.id : key } }

struct CmError: Error { let code: String; let data: J? }

/// «المجتمع»: the same endpoints and session (cookie + X-BZC-CSRF) as the website and the Android app.
@MainActor
final class Community: ObservableObject {
    static let shared = Community()
    @Published var me: Member? = Demo.on ? Demo.me : nil
    @Published var unread = 0
    /// c_me has answered once this run (a screen opened straight from a link asks it itself)
    var meLoaded = false
    @Published var relRev = 0
    @Published var allowSignup = true
    private var csrf = ""

    static let badges: [(String, String, String)] = [("owner", "مالك الموقع", "crown.fill"), ("admin", "إدارة الموقع", "shield.fill"), ("mod", "مشرف", "shield.lefthalf.filled"),
        ("official", tr("حساب رسمي"), "checkmark.seal.fill"), ("verified", tr("حساب موثّق"), "checkmark.seal.fill"), ("reciter", tr("قارئ"), "mic.fill"),
        ("teacher", tr("معلّم ومحفّظ"), "book.fill"), ("supporter", tr("داعم للموقع"), "heart.fill"), ("founder", tr("عضو مؤسس"), "star.fill")]

    static let errors: [String: String] = [
        "c_login_required": tr("سجّل الدخول أولًا."), "csrf": tr("انتهت الجلسة — حاول مرة أخرى."), "c_disabled": tr("المجتمع متوقف حاليًا."), "c_signup_closed": tr("التسجيل مغلق حاليًا."),
        "c_name_required": tr("اكتب اسمك."), "c_bad_handle": tr("اسم المستخدم من 3 إلى 20 حرفًا إنجليزيًا أو أرقام أو _ فقط."),
        "c_handle_taken": tr("اسم المستخدم هذا مسجّل مسبقًا. إن كان حسابك فسجّل الدخول، وإلا فاختر اسمًا آخر."), "c_handle_staff": tr("اسم المستخدم هذا مسجّل مسبقًا."),
        "password_too_short": tr("كلمة المرور 8 أحرف على الأقل."), "c_bad_email": tr("البريد غير صحيح."), "c_email_taken": tr("هذا البريد مسجّل بحساب آخر."),
        "c_email_required": tr("اكتب بريدك الإلكتروني — نحتاجه لإرسال رمز استعادة الحساب إن نسيت كلمة المرور."), "mail_not_ready": tr("إرسال البريد غير مفعّل في الموقع بعد — تواصل مع إدارة الموقع."), "mail_failed": tr("تعذّر إرسال البريد الآن — حاول بعد قليل."),
        "too_many": tr("محاولات كثيرة — انتظر قليلًا ثم حاول مجددًا."), "bad_code": tr("رمز التحقق غير صحيح."), "code_expired": tr("انتهت صلاحية الرمز — اطلب رمزًا جديدًا."),
        "invalid_login": tr("اسم المستخدم أو كلمة المرور غير صحيحة."), "locked": tr("محاولات كثيرة — انتظر ربع ساعة."), "c_suspended": tr("هذا الحساب موقوف."),
        "c_slow_down": tr("أنت تنشر بسرعة — انتظر قليلًا."), "c_too_long": tr("المنشور أطول من المسموح."), "c_empty": tr("اكتب شيئًا أو أضف صورة."),
        "c_post_gone": tr("هذا المنشور لم يعد موجودًا."), "c_limited": tr("حسابك مقيّد مؤقتًا من الإدارة."), "c_cant_limit": tr("لا يمكن تقييد هذا الحساب."), "forbidden": tr("ليس لديك صلاحية لهذا الإجراء."), "file_too_large": tr("الملف أكبر من المسموح."), "c_upload_lost": tr("انقطع رفع الفيديو — حاول مرة أخرى."), "c_bad_words": tr("فيه ألفاظ غير لائقة — غيّرها وحاول مرة أخرى."), "type_not_allowed": tr("نوع الملف غير مدعوم."), "network": tr("تعذّر الاتصال — تحقق من الإنترنت."),
        "c_poll_closed": tr("انتهى هذا الاستطلاع."), "c_voted": tr("صوّتَّ في هذا الاستطلاع من قبل."), "c_poll_media": tr("لا يجتمع الاستطلاع مع الصور أو الفيديو."),
        "c_poll_bad": tr("الاستطلاع من خيارين إلى أربعة، كل خيار حتى ٢٥ حرفًا."), "c_edit_late": tr("مضت مدة التعديل (٣٠ دقيقة)."), "c_edit_many": tr("عدّلت هذا المنشور ٥ مرات — لا يمكن تعديله بعد ذلك."),
    ]
    static func limitDate(_ t: Int) -> String {
        let f = DateFormatter(); f.locale = L.locale; f.dateFormat = tr("d MMMM 'في' h:mm a")
        return f.string(from: Date(timeIntervalSince1970: Double(t)))
    }
    static func limitMsg(_ until: Int, _ note: String) -> String {
        tr("حسابك مقيّد مؤقتًا من الإدارة حتى {0}", limitDate(until)) + (note.isEmpty ? "" : " — \(note)") + tr(". يمكنك التصفح والقراءة فقط.")
    }
    static func msg(_ e: Error) -> String {
        if let c = e as? CmError, c.code == "c_limited", let d = c.data, d["until"].int > 0 { return limitMsg(d["until"].int, d["note"].str) }
        if let c = e as? CmError, c.code == "file_too_large", let d = c.data, d["max"].int > 0 { return tr("الملف أكبر من المسموح ({0} ميجا).", (d["max"].int / 1048576).ar) }
        return (e as? CmError).flatMap { errors[$0.code] } ?? tr("حدث خطأ — حاول مرة أخرى.")
    }

    func api(_ action: String, query: [String: String] = [:], form: [String: String]? = nil, file: (name: String, mime: String, data: Data)? = nil, retry: Bool = true) async throws -> J {
        var u = Repo.ajax + "?action=bz&do=" + action
        for (k, v) in query { u += "&\(k)=" + Repo.enc(v) }
        // always fresh from the server, as the site does (cache: no-store): a stored copy of the visitors' feed was shown
        // to a signed-in member, who then saw only a few posts
        u += "&_=\(Int(Date().timeIntervalSince1970 * 1000))"
        var req = URLRequest(url: URL(string: u)!, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData)
        req.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        if !csrf.isEmpty { req.setValue(csrf, forHTTPHeaderField: "X-BZC-CSRF") }
        if form != nil || file != nil {
            let b = "----bz\(UUID().uuidString)"
            var body = Data()
            for (k, v) in form ?? [:] { body.append("--\(b)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n".data(using: .utf8)!) }
            if let f = file {
                body.append("--\(b)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(f.name)\"\r\nContent-Type: \(f.mime)\r\n\r\n".data(using: .utf8)!)
                body.append(f.data); body.append("\r\n".data(using: .utf8)!)
            }
            body.append("--\(b)--\r\n".data(using: .utf8)!)
            req.httpMethod = "POST"; req.setValue("multipart/form-data; boundary=\(b)", forHTTPHeaderField: "Content-Type"); req.httpBody = body
            req.timeoutInterval = 180
        }
        let d: Data, code: Int
        do { let (x, r) = try await Repo.shared.session.data(for: req); d = x; code = (r as? HTTPURLResponse)?.statusCode ?? 0 } catch { throw CmError(code: "network", data: nil) }
        let j = J(data: d)
        if j.isNull { throw CmError(code: "network", data: nil) }
        if code >= 400 || j["ok"].raw as? Bool == false {
            let err = j["error"].str.isEmpty ? "error" : j["error"].str
            if retry && (err == "csrf" || err == "c_login_required") && form != nil { await loadMe(); if me != nil { return try await api(action, query: query, form: form, file: file, retry: false) } }
            throw CmError(code: err, data: j)
        }
        return j
    }

    func loadMe() async {
        // tried again on a failure: a missed answer left the app signed out for the whole visit (the feed then showed
        // only the visitors' posts)
        var j: J?
        for i in 0..<3 { j = try? await api("c_me", retry: false); if j != nil { break }; try? await Task.sleep(nanoseconds: UInt64(800_000_000 * (i + 1))) }
        guard let j else { return }
        csrf = j["csrf"].str; me = j["me"].isNull ? nil : Member(j["me"]); unread = j["unread"].int
        allowSignup = j["cfg"]["allowSignup"].bool(true)
        allowImages = j["cfg"]["allowImages"].bool(true); allowVideo = j["cfg"]["allowVideo"].bool(true)
        videoMaxMb = j["cfg"]["videoMaxMb"].int > 0 ? j["cfg"]["videoMaxMb"].int : 500; chunk = j["cfg"]["chunk"].int > 0 ? j["cfg"]["chunk"].int : 4 * 1048576
        // Community 2.0: only what the site says it has (the live site has none of it yet: the app stays as it was)
        let f = Set(j["features"].strings)
        if f != features { features = f }
        meLoaded = true
        Demo.apply(self)
    }
    /// the site's Community 2.0 features (c_me «features»): polls, bookmarks, edit, alt, threads, tags, views, share
    @Published var features: Set<String> = Demo.features ?? []
    func has(_ k: String) -> Bool { features.contains(k) }
    /// any of them (the newer looks: compact counts, «نسخ النص», autocomplete)
    var fx: Bool { !features.isEmpty }

    @Published var allowImages = true
    @Published var allowVideo = true
    var videoMaxMb = 500, chunk = 4 * 1048576
    /// how far the video being sent has come (0–100), -1 when none is
    @Published var videoPct = -1
    /**
     A video from the phone, in pieces (c_upload_chunk) as the site and Android send it: any size the site allows, never all
     of it in memory at once; a piece that fails is tried again (3 times), a lost start sends it all again.
     */
    /// 12 Dec: made smaller first (720p, as the post shows it): an 18-second video from the camera is tens of MB and took
    /// minutes to send; made smaller it is a few MB. When it cannot be done (or comes out no smaller) the original is sent.
    func uploadVideo(_ url: URL) async throws -> CMedia {
        if let small = await shrinkVideo(url) {
            defer { try? FileManager.default.removeItem(at: small) }
            return try await uploadVideoRaw(small)
        }
        return try await uploadVideoRaw(url)
    }
    private func shrinkVideo(_ url: URL) async -> URL? {
        let asset = AVURLAsset(url: url)
        let size = ((try? FileManager.default.attributesOfItem(atPath: url.path)[.size]) as? NSNumber)?.intValue ?? 0
        guard let t = try? await asset.loadTracks(withMediaType: .video).first, let p = try? await t.load(.naturalSize, .preferredTransform) else { return nil }
        let (n, tf) = p
        let r = CGRect(origin: .zero, size: n).applying(tf), short = min(abs(r.width), abs(r.height))
        let rate = (try? await t.load(.estimatedDataRate)) ?? 0
        if short <= 720 && rate > 0 && rate <= 3_200_000 { return nil }   // already small
        guard let ex = AVAssetExportSession(asset: asset, presetName: AVAssetExportPreset1280x720) else { return nil }
        let out = FileManager.default.temporaryDirectory.appendingPathComponent("c-video-\(UUID().uuidString).mp4")
        ex.outputURL = out; ex.outputFileType = .mp4; ex.shouldOptimizeForNetworkUse = true
        await ex.export()
        let os = ((try? FileManager.default.attributesOfItem(atPath: out.path)[.size]) as? NSNumber)?.intValue ?? 0
        guard ex.status == .completed, os > 0, size <= 0 || os < size else { try? FileManager.default.removeItem(at: out); return nil }
        return out
    }
    private func uploadVideoRaw(_ url: URL) async throws -> CMedia {
        let size = ((try? FileManager.default.attributesOfItem(atPath: url.path)[.size]) as? NSNumber)?.intValue ?? 0
        if size <= 0 { throw CmError(code: "type_not_allowed", data: nil) }
        if size > videoMaxMb * 1048576 { throw CmError(code: "file_too_large", data: J(["max": videoMaxMb * 1048576])) }
        var w = 0, h = 0
        if let t = try? await AVURLAsset(url: url).loadTracks(withMediaType: .video).first,
           let p = try? await t.load(.naturalSize, .preferredTransform) {
            let (n, tf) = p
            let r = CGRect(origin: .zero, size: n).applying(tf); w = Int(abs(r.width)); h = Int(abs(r.height))
        }
        let piece = chunk, n = (size + piece - 1) / piece
        let id = (0..<12).map { _ in String(format: "%02x", Int.random(in: 0..<256)) }.joined()
        videoPct = 0
        defer { videoPct = -1 }
        guard let fh = try? FileHandle(forReadingFrom: url) else { throw CmError(code: "type_not_allowed", data: nil) }
        defer { try? fh.close() }
        for _ in 0..<2 {
            var i = 0, lost = false
            while i < n {
                try fh.seek(toOffset: UInt64(piece * i))
                guard let d = try fh.read(upToCount: i < n - 1 ? piece : size - piece * (n - 1)) else { throw CmError(code: "network", data: nil) }
                var r: J?
                for t in 0..<3 {
                    do { r = try await api("c_upload_chunk", form: ["id": id, "i": "\(i)", "n": "\(n)", "size": "\(size)", "w": "\(w)", "h": "\(h)"], file: ("video.part", "application/octet-stream", d)); break }
                    catch let e as CmError {
                        if e.code == "c_upload_lost" { lost = true; break }
                        // a site not yet updated has no pieces: the whole file at once, as before
                        if e.code == "unknown_action" && i == 0 {
                            let all = try Data(contentsOf: url, options: .mappedIfSafe)
                            let r = try await api("c_upload", form: ["kind": "video", "w": "\(w)", "h": "\(h)"], file: ("video.mp4", "video/mp4", all))
                            return CMedia(type: "video", url: r["url"].str, path: r["path"].str, w: r["w"].int, h: r["h"].int)
                        }
                        if t == 2 || e.code != "network" { throw e }
                        try await Task.sleep(nanoseconds: UInt64(1_500_000_000 * (t + 1)))
                    }
                }
                if lost { break }
                videoPct = min(99, (i + 1) * 100 / n)
                if i == n - 1, let r { return CMedia(type: r["type"].str.isEmpty ? "video" : r["type"].str, url: r["url"].str, path: r["path"].str, w: r["w"].int, h: r["h"].int) }
                i += 1
            }
            if !lost { break }
            videoPct = 0
        }
        throw CmError(code: "c_upload_lost", data: nil)
    }
    private func session(_ j: J) { csrf = j["csrf"].str; me = j["me"].isNull ? nil : Member(j["me"]) }
    func login(_ handle: String, _ password: String) async throws { session(try await api("c_login", form: ["handle": handle, "password": password, "newHandle": ""])) }
    /// «نسيت كلمة المرور»: a 6-digit code to the account's e-mail, then the new password (returns the username to sign in with).
    func forgotSend(_ login: String) async throws { _ = try await api("forgot_send", form: ["who": "member", "login": login]) }
    func forgotReset(_ login: String, code: String, password: String) async throws -> String {
        let j = try await api("forgot_reset", form: ["who": "member", "login": login, "code": code, "password": password]); return j["login"].str.isEmpty ? login : j["login"].str }
    /// Without [code] the site e-mails a 6-digit code and throws CmError("c_code_sent"); then the same form again with the code.
    func register(name: String, handle: String, password: String, email: String, code: String = "") async throws { session(try await api("c_register", form: ["name": name, "handle": handle, "password": password, "email": email, "code": code])) }
    func logout() async { _ = try? await api("c_logout", form: [:], retry: false); clear() }
    func deleteAccount(_ password: String) async throws { _ = try await api("c_delete_account", form: ["password": password], retry: false); clear() }
    private func clear() { HTTPCookieStorage.shared.cookies?.filter { $0.name.hasPrefix("bzc") }.forEach { HTTPCookieStorage.shared.deleteCookie($0) }; csrf = ""; me = nil; unread = 0 }

    struct Page { let items: [FeedItem]; let next: Int; let user: Member?; var blocked = false; var pinned: Post? = nil; var people: [Member] = [] }
    /// posts already seen in a list: a post opens with it at once while its replies load
    var seen: [Int: Post] = [:]
    func page(_ j: J) -> Page {
        let p = pageOf(j)
        for it in p.items { seen[it.post.id] = it.post }
        if seen.count > 600 { seen.removeAll() }
        return p
    }
    private func pageOf(_ j: J) -> Page {
        Page(items: j["items"].array.map { FeedItem(key: $0["key"].int, post: Post($0["post"]), repostBy: $0["repostBy"].isNull ? nil : Member($0["repostBy"])) }, next: j["next"].int, user: j["user"].isNull ? nil : Member(j["user"]), blocked: j["blocked"].bool(), pinned: j["pinned"].isNull ? nil : Post(j["pinned"]), people: j["people"].array.map(Member.init))
    }
    func feed(_ tab: String, before: Int) async throws -> Page { if Demo.on { return Demo.page(before) }; return page(try await api("c_feed", query: ["tab": tab, "before": "\(before)"])) }
    func user(_ handle: String, tab: String = "posts", before: Int) async throws -> Page { page(try await api("c_user", query: ["handle": handle, "tab": tab, "before": "\(before)"])) }
    func search(_ q: String, before: Int) async throws -> Page { if Demo.on { return Demo.search(q, before) }; return page(try await api("c_search", query: ["q": q, "before": "\(before)"])) }
    func notifs() async throws -> [Notif] { let l = try await api("c_notifs", query: ["mark": "1"])["items"].array.map(Notif.init); unread = 0; return l }
    /// «حسابات مقترحة» (as on X); forHandle: the accounts like the one just followed. A visitor's «×» are kept on the phone and sent along.
    func suggest(for forHandle: String? = nil, shown: [String] = []) async throws -> (people: [Member], tags: [(String, Int)]) {
        if Demo.on { return ([], []) }
        var q: [String: String] = [:]
        if let forHandle { q["for"] = forHandle }
        // a visitor's closed ones, and the ones already on screen (not shown twice)
        if me == nil, !nosugLocal.isEmpty { q["skip"] = nosugLocal.joined(separator: ",") }
        // (the ones on screen come last there, filling in when there are too few others)
        let sh = shown.filter { $0 != forHandle }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        if !sh.isEmpty { q["shown"] = sh.joined(separator: ",") }
        let j = try await api("c_suggest", query: q); return (j["people"].array.map(Member.init), j["tags"].array.map { ($0["tag"].str, $0["n"].int) })
    }
    private var nosugLocal: [String] { (UserDefaults.standard.string(forKey: "nosug") ?? "").split(separator: ",").map(String.init) }
    /// «×» on a suggested account: not suggested again (a member: on the site, on every device; a visitor: on this phone)
    func hideSuggestion(_ handle: String) async {
        if me != nil { _ = try? await api("c_suggest_hide", form: ["handle": handle, "on": "1"]) }
        else { var l = nosugLocal.filter { $0 != handle }; l.append(handle); UserDefaults.standard.set(l.suffix(200).joined(separator: ","), forKey: "nosug") }
    }
    func pin(_ p: Post, _ on: Bool) async throws { _ = try await api("c_pin", form: ["id": "\(p.id)", "on": on ? "1" : "0"]) }
    func feedPin(_ p: Post, _ on: Bool) async throws { _ = try await api("c_feed_pin", form: ["id": "\(p.id)", "on": on ? "1" : "0"]); await loadMe() }
    /// One page (30) of followers / following / verified followers, optionally filtered by name or handle.
    func people(_ handle: String, list: String, off: Int, q: String) async throws -> (people: [Member], next: Int, user: Member?) {
        let j = try await api("c_people", query: ["handle": handle, "list": list, "off": "\(off)", "q": q])
        return (j["people"].array.map(Member.init), j["next"].int, j["user"].isNull ? nil : Member(j["user"]))
    }
    /// the post, its replies, the posts above it and (Community 2.0) its writer's own continuation, joined by a line
    func thread(_ id: Int) async throws -> (Post, [Post], [Post], [Post]) {
        if Demo.on, let t = Demo.thread(id) { return t }
        // a site that counts views itself (c_view) is not told again by the opening
        let j = try await api("c_thread", query: ["id": "\(id)", "view": has("views") ? "0" : "1"])
        let chain = j["chain"].array.map(Post.init), inChain = Set(chain.map(\.id))
        return (Post(j["post"]), j["replies"].array.map(Post.init).filter { !inChain.contains($0.id) }, j["ancestors"].array.map(Post.init), chain)
    }
    /// like / repost / follow return an error message to show (e.g. «حسابك مقيّد…»), or nil
    @discardableResult func like(_ p: Post) async -> String? { let on = !p.liked; p.liked = on; p.likes += on ? 1 : -1; objectWillChange.send()
        do { let j = try await api("c_like", form: ["id": "\(p.id)", "on": on ? "1" : "0"]); p.likes = j["likes"].int; objectWillChange.send(); return nil }
        catch { p.liked = !on; p.likes += on ? -1 : 1; objectWillChange.send(); return Community.msg(error) } }
    @discardableResult func repost(_ p: Post) async -> String? { let on = !p.reposted; p.reposted = on; p.reposts += on ? 1 : -1; objectWillChange.send()
        do { let j = try await api("c_repost", form: ["id": "\(p.id)", "on": on ? "1" : "0"]); p.reposts = j["reposts"].int; objectWillChange.send(); return nil }
        catch { p.reposted = !on; p.reposts += on ? -1 : 1; objectWillChange.send(); return Community.msg(error) } }
    @discardableResult func follow(_ handle: String, _ on: Bool) async -> String? {
        do { _ = try await api("c_follow", form: ["handle": handle, "on": on ? "1" : "0"]); return nil } catch { return Community.msg(error) } }
    /// admin limit: hours = 0 lifts it; returns the new end time
    func limit(_ handle: String, hours: Double, note: String) async throws -> Int {
        try await api("c_limit", form: ["handle": handle, "hours": "\(hours)", "note": note])["limitedUntil"].int }
    func delete(_ p: Post) async throws { _ = try await api("c_delete", form: ["id": "\(p.id)"]); p.gone = true; relRev += 1 }
    func report(_ p: Post, _ reason: String) async throws { _ = try await api("c_report", form: ["id": "\(p.id)", "reason": reason]) }
    /// block / mute (on = false undoes it); bumps relRev so open lists reload without that account
    func rel(_ handle: String, _ kind: String, _ on: Bool) async throws { _ = try await api("c_rel", form: ["handle": handle, "kind": kind, "on": on ? "1" : "0"]); relRev += 1 }
    func rels(_ kind: String) async throws -> [Member] { try await api("c_rels", query: ["kind": kind])["people"].array.map(Member.init) }
    /// kept back for an insult until the administration allows it: its number and the text with those words as «***»; nil when out
    @discardableResult func post(text: String, media: [CMedia], embed: String, replyTo: Int, quoteOf: Int) async throws -> HeldPost? {
        try await publish(text: text, media: media, embed: embed, replyTo: replyTo, quoteOf: quoteOf).held
    }
    /// the new post's number (for the next part of a thread), or the notice of a post kept back
    func publish(text: String, media: [CMedia], embed: String, replyTo: Int, quoteOf: Int, poll: [String]? = nil, hours: Int = 24) async throws -> (id: Int, held: HeldPost?) {
        let m = String(data: (try? JSONSerialization.data(withJSONObject: media.map { $0.json })) ?? Data("[]".utf8), encoding: .utf8) ?? "[]"
        var f = ["text": text, "media": m, "embed": AyahPlayer.fitEmbed(embed), "replyTo": "\(replyTo)", "quoteOf": "\(quoteOf)"]
        if let poll, let d = try? JSONSerialization.data(withJSONObject: ["options": poll, "hours": hours] as [String: Any]) { f["poll"] = String(data: d, encoding: .utf8) }
        let r = try await api("c_post", form: f)
        if r["held"].bool() { return (r["id"].int, HeldPost(id: r["id"].int, preview: r["preview"].str)) }
        return (r["post"]["id"].int > 0 ? r["post"]["id"].int : r["id"].int, nil)
    }
    /// a post still waiting for approval, taken back by its writer
    func withdraw(_ id: Int) async throws { _ = try await api("c_delete", form: ["id": "\(id)"]) }
    func saveProfile(_ f: [String: String]) async throws { let j = try await api("c_profile_save", form: f); if !j["csrf"].str.isEmpty { csrf = j["csrf"].str }; await loadMe() }
    /// Images are scaled to ≤2048 px JPEG first, like the site.
    func upload(_ img: UIImage, kind: String = "post") async throws -> CMedia {
        let max: CGFloat = kind == "avatar" ? 800 : 2048
        let k = min(1, max / Swift.max(img.size.width, img.size.height))
        let size = CGSize(width: img.size.width * k, height: img.size.height * k)
        let scaled = UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        guard let d = scaled.jpegData(compressionQuality: 0.86) else { throw CmError(code: "type_not_allowed", data: nil) }
        let r = try await api("c_upload", form: ["kind": kind], file: ("image.jpg", "image/jpeg", d))
        return CMedia(type: "image", url: r["url"].str, path: r["path"].str, w: r["w"].int, h: r["h"].int)
    }
    static func num(_ n: Int) -> String {
        if n < 1000 { return n.ar }
        // (Community 2.0) the language's own short form: 1.2K, «١٫٢ ألف»
        if shared.fx {
            let big = n >= 1_000_000, v = Double(n) / (big ? 1_000_000 : 1000)
            // one decimal under 10 (1.2K), none above (12K, 480K), as on X
            var s = v >= 10 ? String(Int(v)) : String(format: "%.1f", (v * 10).rounded(.down) / 10)
            if s.hasSuffix(".0") { s.removeLast(2) }
            // «١٫٢ ألف» in Arabic (the decimal comma of Arabic and Persian), 1.2K elsewhere
            if L.rtl { s = L.digits(s).replacingOccurrences(of: ".", with: "٫") }
            return L.ar ? s + (big ? " مليون" : " ألف") : s + (big ? "M" : "K")
        }
        return String(format: "%.1fK", Double(n) / 1000).replacingOccurrences(of: ".0K", with: "K")
    }
}


/// a post kept back for an insult (see HeldSheet)
struct HeldPost: Identifiable { let id: Int; let preview: String }
