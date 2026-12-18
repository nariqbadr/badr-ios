import Network
import SwiftUI
import WebKit

struct HomeView: View {
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @EnvironmentObject var store: Store
    @EnvironmentObject var player: AudioPlayer
    @Environment(\.pal) private var c
    @State private var annClosed = UserDefaults.standard.string(forKey: "annClosed") ?? ""

    var body: some View {
        let d = repo.data
        let s = d?.site
        let all = d?.sortedTracks ?? []
        ScrollViewReader { sp in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                banner(s)
                if s?.liveOn == true && s?.live["showOnHome"].bool(true) == true { LiveStage().reveal() }
                QuickHead()
                if s?.sec("prayer") != false { PrayerBand().padding(.top, 12).reveal(0.05).id("prayerBand") }
                QuickTiles()
                ResumeCard(all: all)
                if s?.sec("recitations") != false {
                    // 6 Dec: the Two Holy Mosques' prayers in a row of their own (first), the recitations apart from them
                    let prayers = all.filter { $0.isHaramPrayer && $0.isVideo }
                    let recs = all.filter { !$0.isHaramPrayer }
                    if !prayers.isEmpty {
                        SectionHead(title: tr("أحدث صلوات الحرمين"), action: tr("عرض الكل"), kicker: tr("{0} صلاة", prayers.count.ar)) { RecKind.haram() }
                        ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(prayers.prefix(10)) { t in VideoCard(t: t).frame(width: 250) } }.padding(.horizontal, 16) }
                    }
                    // 10 Dec: every video recitation, the Two Holy Mosques' too (as «مرئي» in «التلاوات»), not the recorded prayers («hp-…»)
                    let vids = all.filter { $0.isVideo && !$0.id.hasPrefix("hp-") }
                    if !vids.isEmpty {
                        SectionHead(title: tr("تلاوات مرئية"), action: tr("عرض الكل"), kicker: "\(vids.count.ar) \(vids.count == 1 ? "تلاوة" : "تلاوات")") { RecKind.open("video") }
                        ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(vids.prefix(10)) { t in VideoCard(t: t).frame(width: 250) } }.padding(.horizontal, 16) }
                    }
                    SectionHead(title: tr("أحدث التلاوات"), action: tr("عرض الكل"), kicker: tr("{0} تلاوة", recs.count.ar)) { RecKind.open("all") }
                    ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(recs.prefix(10)) { t in TrackCard(t: t, list: recs).frame(width: 150) } }.padding(.horizontal, 16) }
                    let w1 = (d?.weekly ?? []).compactMap { w in repo.track(w.id).map { ($0, w.count) } }
                    let weekly = Array((w1.isEmpty ? all.filter { (d?.plays[$0.id] ?? 0) > 0 }.sorted { (d?.plays[$0.id] ?? 0) > (d?.plays[$1.id] ?? 0) }.prefix(5).map { ($0, d?.plays[$0.id] ?? 0) } : w1).prefix(5))
                    if s?.feat("weeklyPopular") != false && !weekly.isEmpty {
                        SectionHead(title: tr("الأكثر استماعًا هذا الأسبوع"))
                        Panel(pad: 4, lattice: false) { ForEach(Array(weekly.enumerated()), id: \.offset) { i, w in TrackRow(t: w.0, list: weekly.map { $0.0 }, rank: i + 1, count: w.1) } }.padding(.horizontal, 12)
                    }
                }
                if s?.sec("reciters") != false, let rs = d?.reciters, !rs.isEmpty {
                    SectionHead(title: tr("القرّاء"), kicker: tr("{0} قارئ", rs.count.ar))
                    ReciterRow(rs: rs)
                }
                if s?.sec("ayah") != false { AyahOfDay().padding(.horizontal, 16).padding(.vertical, 8).reveal() }
                if s?.sec("dua") != false { DuaCard() }
                SectionHead(title: tr("استكشف أيضًا"))
                ExploreTiles()
                HomeFooter()
            }.padding(.bottom, 28)
            // never wider than the screen (5 Dec: the page slid sideways under the finger while scrolling — a line laid out
            // at its full length for a moment made the content wider than the screen, and the scroll view let it move across)
            .pageWidth()
        }
        .noSideBounce()
        .refreshable { await repo.refresh() }
        // tests (BZ_NAHY): the prayer card in full view
        .onAppear { if !PrayerBand.shotNahy.isEmpty || !PrayerBand.shotSky.isEmpty { for t in [4.0, 8.0, 11.0] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { sp.scrollTo("prayerBand", anchor: .center) } } } }
        }
    }

    @ViewBuilder private func banner(_ s: Site?) -> some View {
        let n = s?.notice
        let appBanner = n?.enabled == true && n?.style == "banner"
        let text = appBanner ? [n!.title, n!.text].filter { !$0.isEmpty }.joined(separator: " — ") : (s?.announcement ?? "")
        let link = appBanner ? n!.link : (s?.announcementLink ?? "")
        if !text.isEmpty && annClosed != String(text.prefix(80)) {
            HStack(spacing: 8) {
                Ico(name: "megaphone.fill", size: 20).foregroundStyle(c.onGold)
                Text(text).font(F.plex(14, .medium)).foregroundStyle(c.onGold).frame(maxWidth: .infinity, alignment: .leading)
                if !link.isEmpty, let u = URL(string: link) { Link(appBanner && !(n?.linkLabel.isEmpty ?? true) ? n!.linkLabel : tr("التفاصيل"), destination: u).font(F.plex(14, .bold)).foregroundStyle(c.onGold) }
                Button { annClosed = String(text.prefix(80)); UserDefaults.standard.set(annClosed, forKey: "annClosed") } label: { SiteIcon(name: "close", size: 22, color: c.onGold).frame(width: 40, height: 40) }.accessibilityLabel(tr("إغلاق"))
            }.padding(.leading, 14).padding(.trailing, 4).padding(.vertical, 6).background(RoundedRectangle(cornerRadius: 18).fill(c.goldBrush)).padding(.horizontal, 16).padding(.vertical, 6)
        }
    }
}

/// «تلاوات مرئية» → the recitations list opens on its videos.
enum RecKind {
    @MainActor static var value = "all"
    static let jump = Notification.Name("recKindJump")
    /// «عرض الكل»: the recitations from the top — all reciters, no search — even when the tab is kept alive
    @MainActor static func open(_ k: String) { value = k; NotificationCenter.default.post(name: jump, object: k); UIState.shared?.go(.recitations) }
    /// «أحدث صلوات الحرمين»: their own collection («صلوات الحرمين»), or «مرئي» when the site has none
    @MainActor static func haram() { if Repo.shared.collection("haramain") != nil { UIState.shared?.go(.collection("haramain")) } else { open("video") } }
}

/// Greeting and the date / city, as on the site's home.
struct QuickHead: View {
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var store: Store
    @EnvironmentObject var prayers: Prayers
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    var body: some View {
        VStack(spacing: 0) { head }
    }
    @ViewBuilder private var head: some View {
        let h = Calendar.current.component(.hour, from: Date())
        let g = (4...11).contains(h) ? tr("صباح الخير") : (12...16).contains(h) ? tr("طاب يومك") : tr("مساء الخير")
        let greet = repo.data?.site.feat("greeting") != false
        Button { if greet { ui.sheet = .name } } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .center, spacing: 8) {
                    Text(greet && !store.name.isEmpty ? tr("{0} يا {1}", g, store.name) : tr("{0}، أهلًا بك", g)).font(F.amiri(24)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.7).layoutPriority(1)
                    // a hint that the name can be written (or changed), as on the site
                    if greet {
                        HStack(spacing: 4) {
                            Ico(name: "pencil", size: 13, color: c.gold)
                            Text(store.name.isEmpty ? tr("اكتب اسمك") : tr("تغيير")).font(F.plex(11.5, .medium)).foregroundStyle(c.gold)
                        }
                        .padding(.horizontal, 9).padding(.vertical, 4)
                        .background(Capsule().fill(c.gold.opacity(0.12))).overlay(Capsule().stroke(c.gold.opacity(0.35), style: StrokeStyle(lineWidth: 1, dash: [3, 3])))
                        .fixedSize()
                    }
                }
                DatesRow().padding(.top, 4)
            }.frame(maxWidth: .infinity, alignment: .leading)
        }.buttonStyle(.plain).padding(.horizontal, 16).padding(.top, 14)
        // «بيوت الله»: the nearest mosque and the walk to it
        if mosquesOn, repo.data?.site.sec("mosques") != false { NearestMosquePill().frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 16) }
    }
}

/// The home shortcuts: full rows of four; the person can pick their own (4 or 8, in their order), as on the site.
struct QuickTiles: View {
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @AppStorage("homeTiles") private var mineRaw = ""
    @State private var edit = false
    @State private var pick: [String] = []
    struct T: Hashable { let icon: String, title: String, go: String, sec: String? }
    private var all: [T] {
        let s = repo.data?.site
        return [T(icon: "mic", title: tr("التلاوات"), go: "recitations", sec: "recitations"), T(icon: "mosque", title: tr("بيوت الله"), go: "mosques", sec: "mosques"),
                T(icon: "book", title: tr("المصحف"), go: "quran", sec: "mushaf"), T(icon: "beads", title: tr("الأذكار"), go: "adhkar", sec: "adhkar"),
                T(icon: "clock", title: tr("الصلاة"), go: "prayer", sec: "prayer"), T(icon: "compass", title: tr("القبلة"), go: "qibla", sec: nil),
                T(icon: "image", title: tr("صمّم آية"), go: "maker", sec: "maker"), T(icon: "library", title: tr("مكتبتي"), go: "library", sec: nil),
                T(icon: "play", title: tr("القرآن كاملًا"), go: "listen", sec: "mushaf"),
                T(icon: "chat", title: tr("المجتمع"), go: "community", sec: "community"), T(icon: "live", title: tr("البث المباشر"), go: "live", sec: "live"),
                T(icon: "scroll", title: Lessons.title, go: "fiqh", sec: "fiqh"), T(icon: "clock", title: tr("الخط الزمني"), go: "timeline", sec: "timeline"),
                T(icon: "user", title: tr("عن الشيخ"), go: "about", sec: "about")]
            .filter { $0.sec == nil || s?.sec($0.sec!) != false }.filter { $0.sec != "mosques" || mosquesOn }.filter { $0.go != "listen" || !repo.quranRecs().isEmpty }.filter { $0.go != "live" || s?.liveOn != false }
    }
    private var tiles: [T] {
        let mine = mineRaw.split(separator: ",").map(String.init)
        if !mine.isEmpty {
            var chosen = mine.compactMap { k in all.first { $0.go == k } }
            for t in all where !chosen.contains(t) && chosen.count % 4 != 0 { chosen.append(t) }
            return Array(chosen.prefix(8))
        }
        let l = all.filter { $0.go != "about" }
        let n = l.count >= 8 ? 8 : (l.count / 4) * 4
        return n == 0 ? l : Array(l.prefix(n))
    }
    var body: some View {
        VStack(spacing: 10) {
            grid(tiles) { t in tile(t, 38, 20, 11.5) { open(t.go) } }.padding(.horizontal, 16).padding(.top, 14)
            Button { pick = tiles.map(\.go); edit = true } label: {
                HStack(spacing: 6) { Ico(name: "slider.horizontal.3", size: 15.6).foregroundStyle(c.gold); Text(tr("تخصيص الاختصارات")).font(F.plex(12.5)).foregroundStyle(c.muted) }
                    .padding(.horizontal, 12).padding(.vertical, 6).overlay(Capsule().stroke(c.lineSoft))
            }.buttonStyle(Press())
        }
        .bzSheet(isPresented: $edit) {
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    SheetHead(title: tr("تخصيص الاختصارات"))
                    Text(tr("اختر ٤ أو ٨ اختصارات بالترتيب الذي تفضّله، ليبقى الشكل متساويًا.")).font(F.plex(14)).foregroundStyle(c.muted).padding(.horizontal, 20)
                    grid(all) { t in
                        let i = pick.firstIndex(of: t.go)
                        tile(t, 34, 18, 11, on: i != nil) { if let i { pick.remove(at: i) } else if pick.count < 8 { pick.append(t.go) } }
                            .overlay(alignment: .topLeading) { if let i { Text((i + 1).ar).font(F.plex(10.5, .bold)).foregroundStyle(c.onGold).frame(width: 18, height: 18).background(Circle().fill(c.gold)).padding(5) } }
                    }.padding(.horizontal, 16).padding(.vertical, 10)
                    let ok = pick.count == 4 || pick.count == 8
                    HStack(spacing: 10) {
                        GoldButton(title: ok ? tr("حفظ") : tr("اخترت {0} — اختر ٤ أو ٨", pick.count.ar)) { if ok { mineRaw = pick.joined(separator: ","); edit = false } }
                        GhostButton(title: tr("استعادة الافتراضي")) { mineRaw = ""; edit = false }
                    }.padding(.horizontal, 16)
                }.padding(.bottom, 20)
            }.background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir).presentationDetents([.large])
        }
    }
    private func grid(_ l: [T], @ViewBuilder _ cell: @escaping (T) -> some View) -> some View {
        let rows = stride(from: 0, to: l.count, by: 4).map { Array(l[$0..<min(l.count, $0 + 4)]) }
        return VStack(spacing: 8) {
            ForEach(rows.indices, id: \.self) { r in
                HStack(spacing: 8) { ForEach(rows[r], id: \.self) { cell($0) }; ForEach(0..<(4 - rows[r].count), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity, maxHeight: 1) } }
            }
        }
    }
    private func tile(_ t: T, _ box: CGFloat, _ ic: CGFloat, _ fs: CGFloat, on: Bool = false, _ a: @escaping () -> Void) -> some View {
        Button(action: a) {
            VStack(spacing: 7) {
                SiteIcon(name: t.icon, size: ic, color: c.gold).frame(width: box, height: box).background(RoundedRectangle(cornerRadius: 12).fill(c.gold.opacity(0.14)))
                Text(t.title).font(F.plex(fs, .medium)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.8)
            }.frame(maxWidth: .infinity).padding(.top, 12).padding(.bottom, 10)
            .background(RoundedRectangle(cornerRadius: 16).fill(on ? c.gold.opacity(0.1) : c.surface)).overlay(RoundedRectangle(cornerRadius: 16).stroke(on ? c.gold : c.lineSoft))
        }.buttonStyle(Press(scale: 0.95))
    }
    private func open(_ go: String) {
        switch go {
        case "listen": ui.path.append(.listen)
        case "mosques": if mosquesOn { ui.path.append(.mosques) }
        case "qibla": ui.path.append(.qibla)
        case "maker": ui.path.append(.maker(0, 0))
        default: if let r = Route.tab(go) { ui.go(r) }
        }
    }
}

/// «تابع الاستماع»: the last recitation left half-way.
struct ResumeCard: View {
    let all: [Track]
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var player: AudioPlayer
    @EnvironmentObject var store: Store
    @Environment(\.pal) private var c
    var body: some View {
        if repo.data?.site.feat("rememberPosition") != false, let (t, pos) = last {
            Panel(pad: 12, lattice: false) {
                HStack(spacing: 12) {
                    RemoteImage(raw: t.cover.isEmpty ? repo.reciter(t.reciterId)?.image : t.cover).frame(width: 56, height: 56).clipShape(RoundedRectangle(cornerRadius: 14))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(tr("تابع الاستماع")).font(F.plex(12.5, .medium)).foregroundStyle(c.gold)
                        ATText(titleL(t)).font(F.plex(14, .semibold)).foregroundStyle(c.text).lineLimit(1)
                        Text(tr("توقفت عند {0}{1}", Fmt.dur(Int(pos.0)).isEmpty ? "0:00" : Fmt.dur(Int(pos.0)), pos.1 > 0 ? " من \(Fmt.dur(Int(pos.1)))" : "")).font(F.plex(12.5)).foregroundStyle(c.muted)
                        if pos.1 > 0 { ProgressView(value: min(1, pos.0 / pos.1)).tint(c.gold).padding(.top, 6) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    PlayCircle(playing: false, size: 44) { play(t) }
                }
            }
            .contentShape(Rectangle()).onTapGesture { play(t) }
            .padding(.horizontal, 16).padding(.vertical, 8)
        }
    }
    private var last: (Track, (Double, Double))? {
        let p = UserDefaults.standard.dictionary(forKey: "positions") as? [String: Double] ?? [:]
        for id in store.history { if id != player.current?.id, let s = p[id], s > 0, let t = repo.track(id) { return (t, (s, Double(t.durationSec))) } }
        return nil
    }
    private func play(_ t: Track) { player.play(t, in: all.filter { $0.reciterId == t.reciterId && !$0.isVideo }) }
}

/// The reciters in their mihrab arches, swiped sideways.
struct ReciterRow: View {
    let rs: [Reciter]; var active = ""
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 14) {
                ForEach(rs) { r in
                    Button { ui.path.append(.reciter(r.id)) } label: {
                        VStack(spacing: 0) {
                            ArchImg(raw: r.image).frame(width: 116, height: 150)
                            Text(nm(r.name)).font(F.plex(14, .semibold)).foregroundStyle(r.id == active ? c.gold : c.text).lineLimit(2).multilineTextAlignment(.center).padding(.top, 8)
                            Text(tr("{0} تلاوة", (repo.data?.recitations.filter { $0.reciterId == r.id }.count ?? 0).ar)).font(F.plex(11)).foregroundStyle(c.muted)
                        }.frame(width: 116)
                    }.buttonStyle(Press())
                }
            }.padding(.horizontal, 16)
        }
    }
}

/// «استكشف أيضًا»: two tiles a row.
struct ExploreTiles: View {
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @ObservedObject private var amb = Ambient.shared
    @Environment(\.pal) private var c
    var body: some View {
        let s = repo.data?.site
        let tiles: [(String, String, String, String, String?)] = [
            ("waveform", tr("اقرأ واستمع واحفظ"), tr("الآيات تضيء مع الصوت"), "read", "mushaf"), ("live", tr("البث المباشر"), tr("من المسجد الحرام"), "live", "live"),
            ("graduationcap", Lessons.title, tr("سلاسل صوتية ومرئية"), "fiqh", "fiqh"), ("chat", tr("المجتمع"), tr("شارك وتابع"), "community", "community"),
            ("clock", tr("الخط الزمني"), tr("التلاوات والمناسبات"), "timeline", "timeline"), ("user", tr("عن الشيخ"), tr("السيرة والمحطات"), "about", "about"),
            ("wave", amb.current.isEmpty ? tr("أصوات هادئة") : tr("أصوات هادئة (تعمل)"), tr("مطر، رياح، أمواج"), "#ambient", nil),
        ].filter { $0.4 == nil || (s?.sec($0.4!) != false && ($0.3 != "live" || s?.liveOn != false)) }
        let rows = stride(from: 0, to: tiles.count, by: 2).map { Array(tiles[$0..<min(tiles.count, $0 + 2)]) }
        VStack(spacing: 10) {
            ForEach(rows.indices, id: \.self) { r in
                HStack(spacing: 10) {
                    ForEach(rows[r], id: \.1) { t in
                        Button { go(t.3) } label: {
                            HStack(spacing: 10) {
                                Ico(name: t.0, size: 22, color: c.gold).frame(width: 40, height: 40).background(RoundedRectangle(cornerRadius: 13).fill(c.gold.opacity(0.13)))
                                VStack(alignment: .leading, spacing: 1) { Text(t.1).font(F.plex(14, .semibold)).foregroundStyle(c.text).lineLimit(1); Text(t.2).font(F.plex(11)).foregroundStyle(c.muted).lineLimit(1) }
                                Spacer(minLength: 0)
                            }.padding(12).frame(maxWidth: .infinity)
                            .background(RoundedRectangle(cornerRadius: 20).fill(LinearGradient(colors: [c.surface2, c.surface], startPoint: .topLeading, endPoint: .bottomTrailing))).overlay(RoundedRectangle(cornerRadius: 20).stroke(c.line))
                        }.buttonStyle(Press())
                    }
                    if rows[r].count == 1 { Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
                }
            }
        }.padding(.horizontal, 12)
    }
    private func go(_ g: String) {
        switch g {
        case "#ambient": ui.sheet = .ambient
        case "read": ui.path.append(.readIndex)
        default: if let r = Route.tab(g) { ui.go(r) }
        }
    }
}

/// The site's footer: its title, about text, the contact chips and the credit.
struct HomeFooter: View {
    @EnvironmentObject var repo: Repo
    @Environment(\.pal) private var c
    var body: some View {
        let s = repo.data?.site, f = s?.footer
        VStack(spacing: 0) {
            Ornament(width: 200)
            Text(s?.title ?? "").font(F.amiri(24)).foregroundStyle(c.text).multilineTextAlignment(.center).padding(.top, 10)
            if let a = f?["about"].str, !a.isEmpty { Text(a).font(F.plex(12.5)).foregroundStyle(c.muted).multilineTextAlignment(.center).padding(.top, 4) }
            FlowLayout(spacing: 8) {
                if let e = f?["email"].str, !e.isEmpty { Chip(text: tr("البريد"), icon: "mail") { open("mailto:\(e)") } }
                if let u = f?["instagram"].str, !u.isEmpty { Chip(text: "Instagram", icon: "insta") { open(u) } }
                if let u = f?["youtube"].str, !u.isEmpty { Chip(text: "YouTube", icon: "yt") { open(u) } }
                if let u = f?["telegram"].str, !u.isEmpty { Chip(text: "Telegram", icon: "send") { open(u) } }
                if let u = f?["whatsapp"].str, !u.isEmpty { Chip(text: tr("واتساب"), icon: "chat") { open(u.hasPrefix("http") ? u : "https://wa.me/" + u.filter(\.isNumber)) } }
                if let u = f?["x"].str, !u.isEmpty { Chip(text: "X", icon: "number") { open(u) } }
            }.padding(.top, 12)
            if let cr = f?["credit"].str, !cr.isEmpty { Text(tr("إعداد وتطوير: {0}", cr)).font(F.plex(11)).foregroundStyle(c.faint).padding(.top, 14) }
        }.frame(maxWidth: .infinity).padding(.top, 18).padding(.horizontal, 24)
    }
    private func open(_ s: String) { if let u = URL(string: s) { UIApplication.shared.open(u) } }
}

struct DuaCard: View {
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var i = Int(Date().timeIntervalSince1970 / 86400) % Quran.duas.count
    var body: some View {
        Panel(pad: 22) {
            Text(tr("دعاء اليوم")).font(F.amiri(22)).foregroundStyle(c.gold)
            Ornament(width: 110).padding(.vertical, 6)
            Text(Quran.duas[i]).font(F.amiri(22, bold: false)).foregroundStyle(c.text).lineSpacing(14).id(i).transition(.opacity)
            HStack(spacing: 8) {
                Chip(text: tr("دعاء آخر"), icon: "refresh") { withAnimation(.easeOut(duration: 0.4)) { i = (i + 1) % Quran.duas.count } }
                Chip(text: tr("نسخ"), icon: "copy") { UIPasteboard.general.string = Quran.duas[i]; ui.say(tr("نُسخ الدعاء")) }
            }.padding(.top, 12)
        }.padding(.horizontal, 16).padding(.vertical, 14)
    }
}

/// A video recitation as a 16:9 card.
struct VideoCard: View {
    let t: Track
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    var body: some View {
        let r = Repo.shared.reciter(t.reciterId), top = t.video?.q.first?.h ?? 0
        Button { ui.openWatch(t.id) } label: {
            VStack(alignment: .leading, spacing: 0) {
                ZStack {
                    RemoteImage(raw: t.cover.isEmpty ? r?.image : t.cover)
                    VStack {
                        HStack { Spacer(); if top >= 720 { Text(top >= 1080 ? "1080p" : "HD").font(F.plex(10, .semibold)).foregroundStyle(.white).padding(.horizontal, 7).padding(.vertical, 1).background(Capsule().fill(.black.opacity(0.55))).overlay(Capsule().stroke(.white.opacity(0.28))) } }
                        Spacer()
                        HStack { if !t.durationText.isEmpty { Text(t.durationText).font(F.plex(11, .semibold)).foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 1).background(RoundedRectangle(cornerRadius: 6).fill(.black.opacity(0.7))) }; Spacer() }
                    }.padding(8)
                }
                .aspectRatio(16 / 9, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 14)).overlay(RoundedRectangle(cornerRadius: 14).stroke(c.line))
                ATText(t.title).font(F.plex(13, .semibold)).foregroundStyle(c.text).lineLimit(2).multilineTextAlignment(.leading).padding(.top, 7)
                HStack(spacing: 5) {
                    RemoteImage(raw: r?.image).frame(width: 18, height: 18).clipShape(Circle())
                    Text(nm((r?.name ?? "").replacingOccurrences(of: "الشيخ ", with: ""))).font(F.plex(11)).foregroundStyle(c.muted).lineLimit(1)
                    if !relAgo(t).isEmpty { Text("· " + relAgo(t)).font(F.plex(11)).foregroundStyle(c.faint) }
                }.padding(.top, 3)
            }
        }.buttonStyle(Press(scale: 0.98))
    }
}

/// «آية اليوم» (like the site): the ayah, play with a seek bar, every reciter with his photo, repeat, and the actions.
struct AyahOfDay: View {
    @EnvironmentObject var ayah: AyahPlayer
    @EnvironmentObject var store: Store
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    /// a new ayah each time the app is opened (and when it comes back after a while); on Friday always
    /// ﴿إن الله وملائكته يصلون على النبي﴾ — kept for the whole visit, even if the home page is made again
    static func newRef() -> (Int, Int) { Calendar.current.component(.weekday, from: Date()) == 6 ? (33, 56) : Quran.daily(Int64.random(in: 1...Int64(Int32.max))) }
    nonisolated(unsafe) static var shown = newRef()
    nonisolated(unsafe) static var leftAt = Date()
    @State private var ref = AyahOfDay.shown
    @State private var text: String?
    @State private var repeatN = 1
    @State private var tafsir = false
    @State private var picking = false
    /// «اخترنا لك آية من المتاح بصوت …»: the ayah was changed to fit the chosen voice
    @State private var note = ""
    /// «التلاوة»: one of his recitations of this ayah (he recited it more than once); empty: his newest
    @State private var ver = ""
    @State private var allSc = false
    /// the voice heard: the sheikh, or the recitation chosen under him
    var voice: String { let vs = ayah.versions(rv, ref.0, ref.1); return vs.count > 1 && vs.contains { $0.value == ver } ? ver : rv }
    var rv: String {
        let opts = AyahOfDay.opts(ayah, repo, ref.0, ref.1).map(\.value)
        let p = store.ayahReciter.isEmpty ? (repo.data?.site.dailyReciter ?? "yasser") : store.ayahReciter
        return opts.contains(p) ? p : (opts.contains("yasser") ? "yasser" : opts.first ?? "yasser")
    }
    var body: some View {
        let (s, a) = ref
        let mine = ayah.key?.hasPrefix("\(s):\(a)|") == true
        let cite = tr("﴿{0}﴾ [سورة {1}: {2}]", text ?? "", Quran.surahs[s - 1], a)
        Panel(pad: 20) {
            HStack {
                VStack(alignment: .leading, spacing: 0) {
                    Text(tr("آية اليوم")).font(F.amiri(22)).foregroundStyle(c.gold)
                    Text(tr("سورة {0} — الآية {1}", Quran.surahs[s - 1], a.ar)).font(F.plex(12.5)).foregroundStyle(c.muted)
                }
                Spacer()
                Chip(text: nil, icon: "refresh") { newAyah() }
            }
            Ornament().frame(maxWidth: .infinity).padding(.vertical, 6)
            if !note.isEmpty {
                HStack(spacing: 8) { SiteIcon(name: "info", size: 17, color: c.gold); Text(note).font(F.plex(12.5)).foregroundStyle(c.muted); Spacer(minLength: 0) }
                    .padding(.horizontal, 12).padding(.vertical, 9).background(RoundedRectangle(cornerRadius: 14).fill(c.text.opacity(0.06))).overlay(RoundedRectangle(cornerRadius: 14).stroke(c.lineSoft))
            }
            Group {
                if let t = text { Text(orn(t)).font(F.quran(25)).foregroundStyle(c.text).lineSpacing(18).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity).padding(.vertical, 8) }
                else { RoundedRectangle(cornerRadius: 14).fill(c.surface2).frame(height: 90).padding(.vertical, 10) }
            }.animation(.easeOut(duration: 0.45), value: text)
            HStack(spacing: 12) {
                PlayCircle(playing: mine && ayah.playing, size: 58) {
                    if mine && ayah.playing { ayah.stop(); return }
                    // a voice that has not recited this ayah: one he did, chosen at random, plays in his own voice
                    let r = fit(rv) ?? (s, a)
                    ayah.play(r == (s, a) ? voice : rv, r.0, r.1, repeat: repeatN)
                }
                VStack(alignment: .leading, spacing: 2) {
                    AyahBar(p: ayah.progress, on: mine).padding(.vertical, 10)
                    Text(mine ? ayah.status : tr("اختر القارئ واضغط تشغيل")).font(F.plex(11)).foregroundStyle(c.muted).lineLimit(4).fixedSize(horizontal: false, vertical: true)
                }
            }.padding(.top, 6)
            ReciterPhotos(opts: AyahOfDay.opts(ayah, repo, s, a).map { RecChoice(value: $0.value, label: $0.label, img: repo.recImg($0.value, $0.label)) }, value: rv) { v in store.ayahReciter = v; ver = ""; ayah.stop(); fit(v) }.padding(.top, 10)
            let vs = ayah.versions(rv, s, a)
            if vs.count > 1 { VersionList(list: vs, value: voice) { ver = $0; ayah.stop() }.padding(.top, 10) }
            // «المتاح بصوته»: his surahs (a tap gives an ayah from it)
            if let sc = ayah.scope(rv), !sc.isEmpty {
                Text(tr("المتاح بصوته")).font(F.plex(12, .medium)).foregroundStyle(c.muted).padding(.top, 12)
                // a voice with the whole Quran: the first twelve, then «عرض الكل» (114 chips filled the card)
                FlowLayout(spacing: 7) {
                    ForEach((allSc || sc.count <= 14) ? Array(sc.indices) : Array(sc.indices.prefix(12)), id: \.self) { i in
                        let (ss, f, t) = sc[i]
                        Button { setRef((ss, Int.random(in: f...max(f, t)))) } label: {
                            HStack(spacing: 5) {
                                Text(Quran.surahs[ss - 1]).font(F.plex(13, .semibold)).foregroundStyle(c.text)
                                Text(f == 1 && t >= Quran.ayahs[ss - 1] ? tr("كاملة") : "\(f.ar)–\(t.ar)").font(F.plex(11)).foregroundStyle(c.muted)
                            }.padding(.horizontal, 13).padding(.vertical, 7).overlay(Capsule().stroke(c.line))
                        }.buttonStyle(Press())
                    }
                    if sc.count > 14 {
                        Button { allSc.toggle() } label: { Text(allSc ? tr("عرض أقل") : tr("عرض الكل ({0})", sc.count.ar)).font(F.plex(13, .semibold)).foregroundStyle(c.gold).padding(.horizontal, 13).padding(.vertical, 7).overlay(Capsule().stroke(c.gold.opacity(0.5))) }.buttonStyle(Press())
                    }
                }.padding(.top, 2)
            }
            OptMenu(label: tr("التكرار"), value: repeatN, opts: [(1, tr("مرة")), (3, tr("٣ مرات")), (5, tr("٥ مرات")), (10, tr("١٠ مرات")), (0, tr("مستمر"))]) { repeatN = $0; ayah.stop() }.padding(.top, 10)
            FlowLayout(spacing: 8) {
                Chip(text: tr("اختر آية"), icon: "book") { picking = true }
                Chip(text: tr("آية أخرى"), icon: "refresh") { newAyah() }
                Chip(text: nil, icon: "copy") { UIPasteboard.general.string = cite; ui.say(tr("نُسخت الآية")) }
                Chip(text: tr("التفسير"), icon: "scroll") { tafsir = true }
                if repo.data?.site.sec("maker") != false { Chip(text: tr("صمّمها"), icon: "image") { ui.path.append(.maker(s, a)) } }
                if repo.data?.site.sec("community") != false { Chip(text: tr("انشرها في المجتمع"), icon: "chat") { ui.path.append(.compose("ayah:\(s):\(a)|\(ayah.heard(voice, s, a))")) } }
                Chip(text: tr("مشاركة"), icon: "share") { share(ShareText.words(cite)) }
            }.padding(.top, 12)
        }
        .task(id: "\(s):\(a)") { text = nil; text = await load(s, a) }
        .onChange(of: s * 1000 + a) { _ in AyahOfDay.shown = ref }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didEnterBackgroundNotification)) { _ in AyahOfDay.leftAt = Date() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in
            if Date().timeIntervalSince(AyahOfDay.leftAt) > 600, ayah.key == nil { AyahOfDay.shown = AyahOfDay.newRef(); ref = AyahOfDay.shown }
        }
        .bzSheet(isPresented: $tafsir) { TafsirSheet(s: s, a: a, text: text ?? "").presentationDetents([.medium, .large]) }
        .bzSheet(isPresented: $picking) { AyahPickSheet(s0: s, a0: a, rv0: voice, rec0: AyahOfDay.opts(ayah, repo, s, a).first { $0.value == rv }.map { RecChoice(value: $0.value, label: $0.label, img: repo.recImg($0.value, $0.label)) }) { s2, a2, v2 in picking = false; let b2 = AyahPlayer.base(v2); if b2 != rv { store.ayahReciter = b2 }; setRef((s2, a2)); ver = v2.hasPrefix("tt:") ? v2 : ""; fit(b2) }.presentationDetents([.large]) }
    }
    /// the reciters, worked out once per ayah and data (not on every redraw while it plays)
    nonisolated(unsafe) private static var cache: (key: String, opts: [AyahPlayer.Option]) = ("", [])
    static func opts(_ p: AyahPlayer, _ repo: Repo, _ s: Int, _ a: Int) -> [AyahPlayer.Option] {
        let k = "\(s):\(a)|\(repo.gen)|\(L.code)"
        if cache.key != k { cache = (k, p.options(s, a)) }
        return cache.opts
    }
    private func load(_ s: Int, _ a: Int) async -> String { ayahClean(s, a, (await repo.surahText(s))?[safe: a - 1] ?? "") }
    private func setRef(_ r: (Int, Int)) { ayah.stop(); note = ""; ref = r }
    /// the voice changed: the ayah stays if he recited it, else one he did is chosen, and the card says so (as on the site)
    @discardableResult private func fit(_ v: String) -> (Int, Int)? {
        guard let sc = ayah.scope(v), let p = sc.randomElement(), !AyahPlayer.inScope(sc, ref.0, ref.1) else { return nil }
        let r = (p.0, Int.random(in: p.1...max(p.1, p.2)))
        ref = r
        note = tr("اخترنا لك آية من المتاح بصوت {0}", ayah.label(v, p.0, p.1))
        return r
    }
    private func newAyah() {
        ayah.stop(); note = ""
        if let sc = ayah.scope(rv), let p = sc.randomElement() { ref = (p.0, Int.random(in: p.1...max(p.1, p.2))); return }
        Task { for _ in 0..<5 { let r = Quran.random(); if let t = (await repo.surahText(r.0))?[safe: r.1 - 1], t.count <= 230 { ref = r; return } }; ref = (13, 28) }
    }
}

/// One reciter to choose: the value as stored, the name shown, his photo (blank: the first letter instead).
struct RecChoice: Hashable { let value: String, label: String, img: String }
private func initial(_ n: String) -> String { String(n.replacingOccurrences(of: "^\\s*(الشيخ|القارئ|الإمام|فضيلة)\\s+", with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces).prefix(1)) }
/// A reciter's photo in a circle, or the first letter of his name.
struct Avatar2: View {
    let img: String?; let name: String; let size: CGFloat; var ring = false
    @Environment(\.pal) private var c
    var body: some View {
        ZStack {
            Circle().fill(c.surface3)
            if let img, !img.isEmpty { RemoteImage(raw: img).clipShape(Circle()) } else { Text(initial(name).isEmpty ? tr("؟") : initial(name)).font(F.amiri(size * 0.38)).foregroundStyle(c.text) }
        }
        .frame(width: ring ? size - 6 : size, height: ring ? size - 6 : size).padding(ring ? 3 : 0)
        .overlay(Circle().stroke(ring ? c.gold : c.lineSoft, lineWidth: ring ? 2 : 1))
    }
}
/// Every reciter side by side with his photo; the chosen one has a ring.
struct ReciterPhotos: View {
    let opts: [RecChoice]; let value: String; var label = tr("بصوت"); let pick: (String) -> Void
    @Environment(\.pal) private var c
    var body: some View {
        let list = opts.enumerated().sorted { ($0.element.img.isEmpty ? 1 : 0, $0.offset) < ($1.element.img.isEmpty ? 1 : 0, $1.offset) }.map(\.element).filter { !$0.value.isEmpty }
        VStack(alignment: .leading, spacing: 6) {
            HStack { Text(label).font(F.plex(12.5, .medium)).foregroundStyle(c.muted); Spacer(); Text(list.first { $0.value == value }?.label ?? "").font(F.plex(14, .semibold)).foregroundStyle(c.text).lineLimit(1) }
            ScrollViewReader { sp in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 6) {
                        ForEach(list, id: \.value) { o in
                            Button { pick(o.value) } label: {
                                VStack(spacing: 5) {
                                    Avatar2(img: o.img, name: o.label, size: 56, ring: o.value == value)
                                    Text(nm(noSheikh(o.label))).font(F.plex(12, o.value == value ? .bold : .regular)).foregroundStyle(o.value == value ? c.text : c.muted).lineLimit(2).multilineTextAlignment(.center)
                                }.frame(width: 74).padding(.vertical, 4)
                            }.buttonStyle(.plain).id(o.value)
                        }
                    }
                }.onAppear { sp.scrollTo(value, anchor: .center) }
            }
        }
    }
}

/// The tafsir of one ayah (الميسر / الجلالين / English).
struct TafsirSheet: View {
    let s: Int, a: Int, text: String
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @AppStorage("tafsirEd") private var ed = L.quran[L.code]?.0 ?? "ar.muyassar"
    @State private var t: String?
    static var editions: [(String, String)] { let base = [("ar.muyassar", "التفسير الميسّر"), ("ar.jalalayn", "الجلالين"), ("en.sahih", "English")]; if let q = L.quran[L.code], q.0 != "en.sahih" { return [(q.0, q.1)] + base }; return base }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                SheetHead(title: tr("تفسير سورة {0} — الآية {1}", Quran.surahs[s - 1], a.ar))
                Seg(items: TafsirSheet.editions.map(\.1), selected: TafsirSheet.editions.firstIndex { $0.0 == ed } ?? 0) { ed = TafsirSheet.editions[$0].0 }.padding(.horizontal, 20)
                Text(orn(text)).font(F.quran(21)).foregroundStyle(c.text).lineSpacing(14).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.horizontal, 20)
                if let t { Text(t).font(!ed.hasPrefix("ar.") ? F.plex(16) : F.amiri(18, bold: false)).foregroundStyle(c.text).lineSpacing(10).environment(\.layoutDirection, !ed.hasPrefix("ar.") ? (["ur.jalandhry", "fa.khorramdel"].contains(ed) ? .rightToLeft : .leftToRight) : .rightToLeft).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20) }
                else { ProgressView().tint(c.gold).frame(maxWidth: .infinity).padding(30) }
                HStack(spacing: 8) { Chip(text: tr("نسخ"), icon: "copy") { UIPasteboard.general.string = "﴿\(text)﴾\n\(t ?? "")"; ui.say(tr("نُسخ التفسير")) } }.padding(.horizontal, 20)
            }.padding(.bottom, 20)
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .task(id: ed) { t = nil; let m = await repo.tafsir(s, edition: ed); t = m[a] ?? tr("تعذّر تحميل التفسير الآن.") }
    }
}

/// «اختر آية»: the voice, his surahs (or all of them), every ayah of the surah as a number, a preview, then show it.
struct AyahPickSheet: View {
    let s0: Int, a0: Int; var rv0 = ""; var rec0: RecChoice? = nil; let pick: (Int, Int, String) -> Void
    @EnvironmentObject var repo: Repo
    private var ayahP: AyahPlayer { AyahPlayer.shared }
    /// the voice: a tap on him opens the others (his surahs follow the one chosen)
    @State private var rvSet: String?
    @State private var voices = false
    private var rv: String { AyahPlayer.base(rvSet ?? rv0) }
    /// «التلاوة»: the chosen recitation when he recited the ayah more than once (empty: his newest)
    @State private var ver = ""
    private var vers: [AyahPlayer.Version] { ayahP.versions(rv, s, a) }
    private var verNow: String { vers.contains { $0.value == ver } ? ver : (vers.first?.value ?? rv) }
    private var opts: [RecChoice] { AyahOfDay.opts(ayahP, repo, s0, a0).map { RecChoice(value: $0.value, label: $0.label, img: repo.recImg($0.value, $0.label)) } }
    private var rec: RecChoice? { rec0 == nil ? nil : (opts.first { $0.value == rv } ?? rec0) }
    @Environment(\.pal) private var c
    @State private var s = 1
    @State private var a = 1
    @State private var all = true
    @State private var q = ""
    @State private var prev = ""
    private var sc: [(Int, Int, Int)]? { AyahPlayer.shared.scope(rv).flatMap { $0.isEmpty ? nil : $0 } }
    /// his surahs, each with the first and last ayah he has in it
    private var mine: [(Int, Int, Int)] { Dictionary(grouping: sc ?? [], by: { $0.0 }).map { k, v in (k, v.map { $0.1 }.min() ?? 1, v.map { $0.2 }.max() ?? 1) }.sorted { $0.0 < $1.0 } }
    private var list: [(Int, Int, Int)] {
        let base = all ? (1...114).map { ($0, 1, Quran.ayahs[$0 - 1]) } : mine
        let t = q.trimmingCharacters(in: .whitespaces)
        return t.isEmpty ? base : base.filter { Quran.surahs[$0.0 - 1].contains(t) || String($0.0) == t || $0.0.ar == t }
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SheetHead(title: tr("اختر آية"))
                VStack(alignment: .leading, spacing: 12) {
                    if let rec {
                        HStack(spacing: 10) {
                            Avatar2(img: rec.img, name: rec.label, size: 44, ring: true)
                            VStack(alignment: .leading, spacing: 1) { Text(tr("بصوت")).font(F.plex(11)).foregroundStyle(c.muted); Text(nm(rec.label)).font(F.plex(14, .bold)).foregroundStyle(c.text).lineLimit(1) }
                            Spacer(minLength: 0)
                            Text(tr("تغيير")).font(F.plex(13, .semibold)).foregroundStyle(c.gold)
                            SiteIcon(name: "chev-d", size: 18, color: c.gold).rotationEffect(.degrees(voices ? 180 : 0))
                        }.padding(10).background(RoundedRectangle(cornerRadius: 18).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 18).stroke(voices ? c.gold : c.lineSoft))
                        .contentShape(Rectangle()).onTapGesture { withAnimation(.easeOut(duration: 0.2)) { voices.toggle() } }
                        if voices {
                            ReciterPhotos(opts: opts, value: rv, label: tr("اختر الشيخ")) { v in
                                withAnimation(.easeOut(duration: 0.2)) {
                                    rvSet = v; voices = false; q = ""
                                    let nsc = ayahP.scope(v).flatMap { $0.isEmpty ? nil : $0 }
                                    all = nsc == nil
                                    // he has not recited the ayah shown: the first of his
                                    if let nsc, !AyahPlayer.inScope(nsc, s, a), let f = nsc.first { s = f.0; a = f.1 }
                                }
                            }
                        }
                    }
                    // 17 Dec: a sheikh with part of the Quran shows his own ayat only — «كل السور» let an ayah he has not recited
                    // be picked (Al-Baqarah 45 for Badr Al-Turki, who has 142–203), posted in his name while Yasser was heard
                    if sc != nil {
                        HStack(spacing: 8) { Pill(title: tr("المتاح بصوته ({0})", mine.count.ar), on: true) {} }
                    }
                    HStack(spacing: 8) {
                        SiteIcon(name: "search", size: 18, color: c.muted)
                        TextField(tr("ابحث باسم السورة أو رقمها"), text: $q).font(F.plex(14)).foregroundStyle(c.text)
                    }.padding(.horizontal, 14).frame(height: 44).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(c.lineSoft))
                    ScrollViewReader { sp in
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(list.map { SurahSpan(n: $0.0, f: $0.1, t: $0.2) }, id: \.n) { sp0 in
                                    let it = (sp0.n, sp0.f, sp0.t); let on = it.0 == s
                                    Button { s = it.0; a = all ? 1 : it.1 } label: {
                                        VStack(alignment: .leading, spacing: 1) {
                                            Text(Quran.surahs[it.0 - 1]).font(F.amiri(18)).foregroundStyle(c.text)
                                            Text(all ? tr("{0} · {1} آية", it.0.ar, Quran.ayahs[it.0 - 1].ar) : tr("الآيات {0}–{1}", it.1.ar, it.2.ar)).font(F.plex(10.5)).foregroundStyle(c.muted).lineLimit(1)
                                        }.padding(.horizontal, 14).padding(.vertical, 8)
                                        .background(RoundedRectangle(cornerRadius: 16).fill(on ? c.gold.opacity(0.12) : c.surface))
                                        .overlay(RoundedRectangle(cornerRadius: 16).stroke(on ? c.gold : c.line, lineWidth: on ? 2 : 1))
                                    }.buttonStyle(Press()).id(it.0)
                                }
                            }
                        }.onAppear { sp.scrollTo(s, anchor: .center) }.onChange(of: all) { _ in sp.scrollTo(s, anchor: .center) }
                    }
                    HStack { Text(tr("اختر الآية")).font(F.plex(14, .bold)).foregroundStyle(c.text); Spacer(); Text(tr("سورة {0} · {1} آية", Quran.surahs[s - 1], Quran.ayahs[s - 1].ar)).font(F.plex(11.5)).foregroundStyle(c.muted) }
                    ScrollView {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 40), spacing: 6)], spacing: 6) {
                            ForEach((1...Quran.ayahs[s - 1]).filter { AyahPlayer.inScope(sc, s, $0) }, id: \.self) { n in
                                let on = n == a, has = AyahPlayer.inScope(sc, s, n)
                                Button { a = n } label: {
                                    Text(n.ar).font(F.plex(13, .semibold)).foregroundStyle(on ? c.onGold : c.text.opacity(has ? 1 : 0.45))
                                        .frame(maxWidth: .infinity).frame(height: 36).background(RoundedRectangle(cornerRadius: 11).fill(on ? c.gold : c.surface)).overlay(RoundedRectangle(cornerRadius: 11).stroke(on ? c.gold : c.lineSoft))
                                }.buttonStyle(.plain)
                            }
                        }
                    }.frame(maxHeight: 236)
                    if !prev.isEmpty {
                        Text(orn(prev)).font(F.quran(19)).foregroundStyle(c.text).lineSpacing(12).multilineTextAlignment(.center).frame(maxWidth: .infinity)
                            .padding(.horizontal, 14).padding(.vertical, 10).overlay(RoundedRectangle(cornerRadius: 18).stroke(c.line, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
                    }
                    if vers.count > 1 { VersionList(list: vers, value: verNow) { ver = $0 } }
                    GoldButton(title: tr("عرض الآية"), icon: "check") { pick(s, a, vers.count > 1 ? verNow : rv) }.frame(maxWidth: .infinity)
                }.padding(.horizontal, 18)
            }.padding(.bottom, 24)
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .onAppear {
            if rv0.hasPrefix("tt:") { ver = rv0 }
            all = sc == nil
            if sc != nil, !mine.contains(where: { $0.0 == s0 }), let f = mine.first { s = f.0; a = f.1 } else { s = s0; a = a0 }
            // 18 Dec: an ayah of his surah that he has not recited (Al-Baqarah 45 for 142–203): the first of his in it
            if sc != nil, !AyahPlayer.inScope(sc, s, a), let f = (1...Quran.ayahs[s - 1]).first(where: { AyahPlayer.inScope(sc, s, $0) }) { a = f }
        }
        .task(id: s * 1000 + a) { prev = ayahClean(s, a, (await repo.surahText(s))?[safe: a - 1] ?? "") }
    }
}

struct SurahSpan: Hashable { let n: Int, f: Int, t: Int }

/// «التلاوة»: the sheikh recited this ayah more than once — his recitations, newest first, one chosen
struct VersionList: View {
    let list: [AyahPlayer.Version]; let value: String; let set: (String) -> Void
    @Environment(\.pal) private var c
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(list.count == 2 ? tr("التلاوة — للشيخ تلاوتان لهذه الآية") : tr("التلاوة — للشيخ {0} تلاوات لهذه الآية", list.count.ar)).font(F.plex(12)).foregroundStyle(c.muted)
            ForEach(list, id: \.value) { v in
                let on = v.value == value
                Button { set(v.value) } label: {
                    HStack(spacing: 10) {
                        ZStack { Circle().stroke(on ? c.gold : c.muted, lineWidth: 2).frame(width: 18, height: 18); if on { Circle().fill(c.gold).frame(width: 8, height: 8) } }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(v.title).font(F.plex(13.5, .semibold)).foregroundStyle(c.text).lineLimit(2).multilineTextAlignment(.leading)
                            if !v.sub.isEmpty { Text(v.sub).font(F.plex(11.5)).foregroundStyle(c.muted) }
                        }
                        Spacer(minLength: 0)
                        if v.newest { Text(tr("الأحدث")).font(F.plex(10.5, .semibold)).foregroundStyle(c.onGold).padding(.horizontal, 8).padding(.vertical, 2).background(Capsule().fill(c.gold)) }
                    }.padding(10).background(RoundedRectangle(cornerRadius: 14).fill(on ? c.gold.opacity(0.1) : c.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(on ? c.gold : c.lineSoft))
                }.buttonStyle(.plain)
            }
        }
    }
}

extension Array { subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil } }

/// The live stream on the home page (like the site): plays by itself without sound, framed in its own colours.
/// On it: the two mosques to switch between, pause and sound; under it a glass strip with the imam (struck in gold in an
/// eight-pointed star) and the countdown. A swipe turns to the other mosque (the picture slides with depth); a tap opens the live page.
struct LiveStage: View {
    @Environment(\.tabActive) private var active
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.scenePhase) private var phase
    @State private var sound = false
    @State private var poster = true
    @State private var pulse = false
    @State private var mosque = Haram.chosen
    @State private var started = false
    /// 12 Dec: the stream's web view is made once the opening has ended — made during it (WebKit's start is heavy work on
    /// the main thread), the logo's drawing stopped for a moment
    private func startLater(_ d: Double) {
        Task { @MainActor in
            var n = 0
            while RootView.shot == nil && !RootView.introDone && Repo.shared.data?.site.introOn != false && n < 60 { try? await Task.sleep(nanoseconds: 100_000_000); n += 1 }
            try? await Task.sleep(nanoseconds: UInt64(d * 1_000_000_000)); started = true
        }
    }
    @State private var drag: CGFloat = 0
    @State private var axis = 0          // a drag's direction, decided once: 1 across (turns the mosque), 2 down (the page scrolls)
    @State private var width: CGFloat = 360
    /// the glass strip (the prayer, the imam, the countdown) hidden by the eye button: only the stream shows
    @AppStorage("liveBarHidden") private var barHidden = false
    @StateObject private var ctl = LiveCtl()
    @ObservedObject private var net = Net.shared
    @EnvironmentObject private var audio: AudioPlayer
    /// a recitation or a video is playing (and the stream's sound is off): the stream does not start by itself
    private var busy: Bool { !sound && (audio.playing || VideoEngine.shared.playing) }
    private var other: String { mosque == "md" ? "mk" : "md" }
    var body: some View {
        let l = repo.data?.site.live
        let src = Haram.src(mosque)
        let auto = l?["autoplayHome"].bool(true) ?? true
        ZStack {
            stage(src: src, auto: auto)
            VStack(spacing: 0) {
                top(auto: auto)
                Spacer(minLength: 0)
                if !barHidden { HaramBar(mosque: mosque, showCount: l?["showPrayer"].bool(true) != false).id(mosque).transition(.opacity.combined(with: .move(edge: .bottom))) }
            }.padding(8)
        }
        .aspectRatio(16 / 9, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 24))
        .padding(4)
        // the frame takes the stream's own colours
        // 12 Dec: the blurred poster made once as a picture (the same blur, colour and dimming), not blurred again on every
        // frame — a tab's fade redrew it each frame and the switch to the home stuttered
        .background { BlurredPoster(raw: src.poster).id(mosque).transition(.opacity) }
        .clipShape(RoundedRectangle(cornerRadius: 28))
        .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Color.white.opacity(0.12)))
        // the same shadow, drawn from the card's rounded shape (worked out from the whole card — the stream too — on every frame before)
        .background(CardShadow(radius: 28))
        .background(GeometryReader { g in Color.clear.onAppear { width = g.size.width }.onChange(of: g.size.width) { width = $0 } })
        .padding(.horizontal, 16).padding(.vertical, 8)
        .onChange(of: mosque) { _ in poster = true; DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { poster = false } }
        .onAppear { mosque = Haram.chosen; withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true }; DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { poster = false } }
        .onChange(of: phase) { p in ctl.js(p == .active && active && !busy ? "cmd('playVideo')" : "cmd('pauseVideo')") }
        .onChange(of: active) { a in ctl.js(a && phase == .active && !busy ? "cmd('playVideo')" : "cmd('pauseVideo')"); if a && !started { startLater(0.9) } }
        // a recitation starts while the muted stream plays: the stream stops (its player took the sound and stopped the recitation)
        .onReceive(AudioPlayer.shared.$playing) { on in if on && !sound { ctl.js("cmd('pauseVideo')"); ctl.playing = false } }
        .onAppear { if active && !started { startLater(0.3) } }
        .onDisappear { ctl.js("cmd('pauseVideo')") }
    }

    /// The picture: the stream (or its poster) sliding slower than the other mosque's poster coming in — depth while swiping.
    private func stage(src: Haram.Src, auto: Bool) -> some View {
        let w = max(width - 8, 1)
        return ZStack {
            ZStack {
                c.surface3
                // the video player is made only once the opening has gone (making it is heavy and made the logo stutter)
                if auto && started && !src.embed.isEmpty { LiveEmbed(id: src.embed, ctl: ctl, play: !busy).id("\(mosque)-\(net.back)").onAppear { ctl.sound = sound }.onChange(of: sound) { ctl.sound = $0 } }
                RemoteImage(raw: src.poster).opacity(poster || !auto || (busy && !ctl.playing) ? 1 : 0).animation(.easeOut(duration: 0.6), value: poster)
            }
            .offset(x: drag * 0.45)
            if drag != 0 { RemoteImage(raw: Haram.src(other).poster).offset(x: (drag < 0 ? w : -w) + drag) }
            LinearGradient(stops: [.init(color: .black.opacity(0.38), location: 0), .init(color: .clear, location: 0.3), .init(color: .clear, location: 0.5), .init(color: .black.opacity(0.55), location: 1)], startPoint: .top, endPoint: .bottom)
                .contentShape(Rectangle())
                .onTapGesture { ui.path.append(.liveAt(mosque)) }
                .gesture(swipe(w), including: Haram.madinahOn ? .all : .none)
        }
        .clipped()
        .environment(\.layoutDirection, .leftToRight)
    }
    private func swipe(_ w: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 14)
            .onChanged { v in
                if axis == 0 { axis = abs(v.translation.width) > abs(v.translation.height) ? 1 : 2 }
                if axis == 1 { drag = v.translation.width }
            }
            .onEnded { v in
                defer { axis = 0 }
                guard axis == 1 else { return }
                let t = v.translation.width, p = v.predictedEndTranslation.width
                if abs(t) > w * 0.3 || abs(p) > w * 0.45 { turn(t < 0 ? -1 : 1, w) }
                else { withAnimation(.spring(response: 0.38, dampingFraction: 0.86)) { drag = 0 } }
            }
    }
    /// Slides the other mosque in (from the side it was pulled from), then shows it.
    private func turn(_ side: CGFloat, _ w: CGFloat) {
        let to = other
        UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        withAnimation(.spring(response: 0.42, dampingFraction: 0.9)) { drag = side * w }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
            var t = Transaction(); t.disablesAnimations = true
            withTransaction(t) { poster = true; drag = 0 }
            withAnimation(.easeInOut(duration: 0.35)) { mosque = to }
            Haram.choose(to)
        }
    }
    /// Over the picture: the two mosques (the one playing marked live), then pause and sound.
    private func top(auto: Bool) -> some View {
        HStack(spacing: 6) {
            HStack(spacing: 0) {
                ForEach(Haram.madinahOn ? ["mk", "md"] : ["mk"], id: \.self) { k in
                    let on = k == mosque
                    Button { if !on { turn(k == "md" ? 1 : -1, max(width - 8, 1)) } } label: {
                        HStack(spacing: 6) {
                            if on { Circle().fill(Color(hex: 0xFFE5484D)).frame(width: 6, height: 6).opacity(pulse ? 1 : 0.4) }
                            Text(L.rtl ? Haram.mosque(k).short : (k == "md" ? tr("المدينة") : tr("مكة"))).font(F.plex(11.5, .semibold)).lineLimit(1)  // left-to-right: the short names, so the eye, sound and pause fit beside them
                        }
                        .foregroundStyle(on ? Color(hex: 0xFF17140F) : .white.opacity(0.65))
                        .padding(.horizontal, 11).padding(.vertical, 5)
                        .background(Capsule().fill(on ? Color(hex: 0xEBF4ECD8) : .clear))
                    }.buttonStyle(.plain)
                    .accessibilityLabel(on ? tr("{0}، يُعرض الآن", Haram.mosque(k).short) : Haram.mosque(k).short)
                }
            }
            .padding(3).background(Capsule().fill(Color.black.opacity(0.42))).overlay(Capsule().stroke(Color.white.opacity(0.13)))
            Spacer(minLength: 4)
            glass(barHidden ? "eye" : "eye-off", barHidden ? tr("إظهار تفاصيل الصلاة") : tr("إخفاء تفاصيل الصلاة")) {
                withAnimation(.spring(response: 0.4, dampingFraction: 0.85)) { barHidden.toggle() }
            }
            if auto {
                glass(sound ? "volume" : "mute", sound ? tr("كتم الصوت") : tr("تشغيل الصوت")) {
                    sound.toggle()
                    if sound { AdhanPlayer.shared.stop(); AudioPlayer.shared.pause(); AyahPlayer.shared.stop(); ctl.js("cmd('unMute');cmd('setVolume',[100]);cmd('playVideo')") } else { ctl.js("cmd('mute')") }
                }
                if started { glass(ctl.playing ? "pause" : "play", ctl.playing ? tr("إيقاف مؤقت") : tr("تشغيل")) { ctl.toggle() } }
            }
        }
    }
    private func glass(_ icon: String, _ label: String, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            SiteIcon(name: icon, size: 16, color: .white).frame(width: 32, height: 32)
                .background(Circle().fill(Color.black.opacity(0.42))).overlay(Circle().stroke(Color.white.opacity(0.13)))
        }.buttonStyle(.plain).accessibilityLabel(label)
    }
}

/// The glass strip at the foot of the live card: the imam of the coming prayer (or the mosque) and the countdown.
struct HaramBar: View {
    let mosque: String
    var showCount = true
    @Environment(\.pal) private var c
    var body: some View { bar.task(id: mosque) { await Haram.watchLed(mosque) } }
    @ViewBuilder private var bar: some View {
        TimelineView(.periodic(from: .now, by: 1)) { tl in
            let now = tl.date, st = Haram.state(mosque, now), n = Haram.next(mosque, now), m = Haram.mosque(mosque)
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    if let n, let p = n.imam {
                        let name = n.key == "jumuah" ? tr("الجمعة") : Haram.prayerName(n.key)
                        let iq = n.at.addingTimeInterval(TimeInterval((n.key == "jumuah" ? Haram.khutbahMin : Haram.iqamaMin(mosque, n.key)) * 60))
                        Text(tr("يؤم صلاة {0} · الإقامة {1}", name, Haram.clock(iq))).font(F.plex(10.5, .medium)).foregroundStyle(PrayerSky.light.opacity(0.7)).lineLimit(1).minimumScaleFactor(0.8)
                        Text(tr("الشيخ {0}", p.name)).font(F.amiri(15.5, bold: true)).foregroundStyle(PrayerSky.light).lineLimit(1).minimumScaleFactor(0.75)
                    } else if let n {
                        // the week's imams not published yet: still about the prayer
                        let name = n.key == "jumuah" ? tr("الجمعة") : Haram.prayerName(n.key)
                        let iq = n.at.addingTimeInterval(TimeInterval((n.key == "jumuah" ? Haram.khutbahMin : Haram.iqamaMin(mosque, n.key)) * 60))
                        Text(tr("صلاة {0} · الإقامة {1}", name, Haram.clock(iq))).font(F.plex(10.5, .medium)).foregroundStyle(PrayerSky.light.opacity(0.7)).lineLimit(1).minimumScaleFactor(0.8)
                        Text(tr("لم يُعلن الإمام بعد")).font(F.amiri(15.5, bold: true)).foregroundStyle(PrayerSky.light.opacity(0.85)).lineLimit(1).minimumScaleFactor(0.75)
                    } else {
                        Text(m.city).font(F.plex(10.5, .medium)).foregroundStyle(PrayerSky.light.opacity(0.7)).lineLimit(1)
                        Text(m.name).font(F.amiri(16, bold: true)).foregroundStyle(PrayerSky.light).lineLimit(1)
                    }
                }
                Spacer(minLength: 4)
                if showCount && !st.value.isEmpty {
                    let ticking = st.kind == "next" || st.kind == "wait"
                    VStack(alignment: .trailing, spacing: 0) {
                        Text(st.kind == "next" ? tr("الأذان بعد") : st.kind == "wait" ? tr("الإقامة بعد") : st.label)
                            .font(F.plex(10.5, .medium)).foregroundStyle(c.gold.mix(.white, 0.35).opacity(0.9)).lineLimit(1).minimumScaleFactor(0.75)
                        Text(st.value).font(F.amiri(ticking ? 19 : 15.5, bold: true)).foregroundStyle(PrayerSky.light).monospacedDigit().lineLimit(1)
                            .environment(\.layoutDirection, ticking ? .leftToRight : L.dir)
                    }
                    .padding(.leading, 10)
                    .overlay(alignment: .leading) { Rectangle().fill(Color.white.opacity(0.14)).frame(width: 1) }
                }
            }
            .padding(.vertical, 7).padding(.trailing, 12).padding(.leading, 62)
            .background(RoundedRectangle(cornerRadius: 18).fill(.ultraThinMaterial).environment(\.colorScheme, .dark))
            .background(RoundedRectangle(cornerRadius: 18).fill(Color(hex: 0x8C100E0B)))
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(c.gold.mix(.white, 0.35).opacity(0.25)))
            .overlay(alignment: .bottomLeading) {
                ImamMedal(photo: n?.imam?.photo, initial: String((n?.imam?.nameAr ?? m.name).replacingOccurrences(of: "أ.د. ", with: "").replacingOccurrences(of: "د. ", with: "").prefix(1)), size: 46)
                    .padding(.leading, 8).padding(.bottom, 4)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

/// Talks to the muted YouTube player inside the live card.
/// Whether the phone is online: the live stream starts again by itself when the connection comes back.
@MainActor
final class Net: ObservableObject {
    static let shared = Net()
    @Published private(set) var back = 0   // goes up each time the connection returns
    private let mon = NWPathMonitor()
    private var online = true
    private init() {
        mon.pathUpdateHandler = { p in
            let on = p.status == .satisfied
            Task { @MainActor in let s = Net.shared; if on && !s.online { s.back += 1 }; s.online = on }
        }
        mon.start(queue: DispatchQueue(label: "net"))
    }
}

/// Talks to the YouTube player inside the live card, and knows whether it is playing (its own button shows the same thing).
final class LiveCtl: NSObject, ObservableObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    @Published var playing = false
    func js(_ s: String) { web?.evaluateJavaScript(s) }
    func toggle() { js(playing ? "cmd('pauseVideo')" : "cmd('playVideo')"); playing.toggle() }
    /// the sound the person chose (nil: leave the player's own)
    var sound: Bool?
    // YouTube's states: 1 playing, 3 buffering (about to play); 0 ended, 2 paused, -1 / 5 not started
    func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let st = (m.body as? NSNumber)?.intValue else { return }
        let p = st == 1 || st == 3
        if p != playing { DispatchQueue.main.async { self.playing = p } }
        // a new stream (the other mosque, a reload) starts in the sound the person chose
        if st == 1, let on = sound { DispatchQueue.main.async { self.js(on ? "cmd('unMute');cmd('setVolume',[100])" : "cmd('mute')") } }
    }
}
struct LiveEmbed: UIViewRepresentable {
    let id: String; let ctl: LiveCtl; var play = true
    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration(); cfg.allowsInlineMediaPlayback = true; cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(WeakYT(ctl), name: "yt")
        let w = WKWebView(frame: .zero, configuration: cfg); w.isOpaque = false; w.backgroundColor = .black; w.scrollView.isScrollEnabled = false; w.isUserInteractionEnabled = false
        ctl.web = w
        if id.hasPrefix("hls:") {
            let k = String(id.dropFirst(4)), play = play
            Task { @MainActor in let u = await Haram.Official.url(k); w.loadHTMLString(hlsPage(u, autoplay: play, muted: true, controls: false, handler: true, mosque: k), baseURL: URL(string: Repo.site)) }
            return w
        }
        let html = """
        <html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#000;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%;pointer-events:none}</style></head>
        <body><iframe id="p" src="https://www.youtube.com/embed/\(id)\(id.contains("?") ? "&" : "?")playsinline=1&autoplay=\(play ? 1 : 0)&mute=1&controls=0&rel=0&modestbranding=1&enablejsapi=1" allow="autoplay; encrypted-media"></iframe>
        <script>function cmd(f,a){document.getElementById('p').contentWindow.postMessage(JSON.stringify({event:'command',func:f,args:a||[]}),'*')}
        var last=-9;window.addEventListener('message',function(e){try{var d=typeof e.data==='string'?JSON.parse(e.data):e.data;var s=d&&d.info&&d.info.playerState!==undefined?d.info.playerState:(d&&d.event==='onStateChange'?d.info:undefined);if(s!==undefined&&s!==last){last=s;window.webkit.messageHandlers.yt.postMessage(s)}}catch(x){}});
        document.getElementById('p').addEventListener('load',function(){var f=this;var n=0;var t=setInterval(function(){f.contentWindow.postMessage(JSON.stringify({event:'listening',id:'p',channel:'widget'}),'*');if(++n>20)clearInterval(t)},500)});</script></body></html>
        """
        w.loadHTMLString(html, baseURL: URL(string: Repo.site))
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}
    static func dismantleUIView(_ w: WKWebView, coordinator: ()) { w.configuration.userContentController.removeScriptMessageHandler(forName: "yt") }
}
/// The page holds its message handler strongly: a weak link, so the card can go away.
private final class WeakYT: NSObject, WKScriptMessageHandler {
    weak var to: LiveCtl?
    init(_ t: LiveCtl) { to = t }
    func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) { to?.userContentController(uc, didReceive: m) }
}

/// (9 Dec) an official stream (HLS) in the same page shape as the YouTube one: the same commands, the same states
/// 12 Dec: with what the phone shows while it plays (the lock screen, Control Centre): «الحرم المكي/المدني» · «بدر التلاوات»
/// and the app's logo — the stream's host («kwikmotion.com») and the last recitation's picture showed before
func hlsPage(_ src: String, autoplay: Bool, muted: Bool, controls: Bool, handler: Bool, mosque: String = "mk") -> String {
    let esc = src.replacingOccurrences(of: "\"", with: "%22")
    let title = mosque == "md" ? "الحرم المدني" : "الحرم المكي"
    let art = Repo.site + "wp-content/themes/bawazir-library-premium-v2/assets/img/icon-512.png"
    return """
    <html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#000;height:100%;overflow:hidden}video{width:100%;height:100%;object-fit:contain;background:#000}</style></head>
    <body><video id="v" playsinline webkit-playsinline \(autoplay ? "autoplay" : "") \(muted ? "muted" : "") \(controls ? "controls" : "") src="\(esc)"></video>
    <script>var v=document.getElementById('v');
    function cmd(f,a){if(f=='playVideo')v.play();else if(f=='pauseVideo')v.pause();else if(f=='mute')v.muted=true;else if(f=='unMute')v.muted=false;else if(f=='setVolume'&&a)v.volume=Math.max(0,Math.min(1,a[0]/100))}
    function st(s){\(handler ? "try{window.webkit.messageHandlers.yt.postMessage(s)}catch(x){}" : "")}
    v.addEventListener('playing',function(){st(1)});v.addEventListener('pause',function(){st(2)});v.addEventListener('waiting',function(){st(3)});
    v.addEventListener('error',function(){setTimeout(function(){v.load();v.play()},4000)});
    function meta(){try{if('mediaSession' in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:'\(title)',artist:'بدر التلاوات',album:'البث المباشر',artwork:[{src:'\(art)',sizes:'512x512',type:'image/png'}]});}}catch(x){}}
    meta();v.addEventListener('playing',meta);v.addEventListener('volumechange',meta);document.title='\(title) - بدر التلاوات';</script></body></html>
    """
}

func ytId(_ url: String) -> String? {
    let pats = ["youtu\\.be/([\\w-]{6,})", "youtube\\.com/(?:watch\\?v=|embed/|live/|shorts/)([\\w-]{6,})", "[?&]v=([\\w-]{6,})"]
    for p in pats {
        if let r = try? NSRegularExpression(pattern: p), let m = r.firstMatch(in: url, range: NSRange(url.startIndex..., in: url)), let g = Range(m.range(at: 1), in: url) { return String(url[g]) }
    }
    return nil
}


/// The ayah's seek bar: the only part that follows the playing position.
struct AyahBar: View {
    @ObservedObject var p: AyahProgress
    let on: Bool
    @Environment(\.pal) private var c
    var body: some View { ProgressView(value: on ? p.value : 0).tint(c.gold) }
}


/// The live card's frame: the poster blurred, more saturated and a little dimmed — drawn once with the very same SwiftUI
/// blur as before (ImageRenderer), kept for its size, and shown as a still picture. Until it is ready the live blur shows.
struct BlurredPoster: View {
    let raw: String?
    @State private var out: UIImage?
    @Environment(\.displayScale) private var scale
    @MainActor private static var cache: [String: UIImage] = [:]
    private static func look<V: View>(_ v: V) -> some View { v.blur(radius: 26).saturation(1.7).overlay(Color.black.opacity(0.18)) }
    var body: some View {
        GeometryReader { g in
            ZStack {
                if let out { Image(uiImage: out).resizable().frame(width: g.size.width, height: g.size.height) }
                else { Self.look(RemoteImage(raw: raw)) }
            }
            .task(id: "\(raw ?? "")|\(Int(g.size.width))x\(Int(g.size.height))") { await make(g.size) }
        }
    }
    @MainActor private func make(_ s: CGSize) async {
        guard s.width > 1, s.height > 1, let u = Repo.media(raw) else { out = nil; return }
        let k = "\(u.absoluteString)|\(Int(s.width))x\(Int(s.height))"
        if let c = Self.cache[k] { out = c; return }
        var img = ImageCache.shared.cached(u)
        if img == nil { img = await ImageCache.shared.load(u) }
        guard let img, !Task.isCancelled else { return }
        let r = ImageRenderer(content: Self.look(Color.clear.overlay { Image(uiImage: img).resizable().aspectRatio(contentMode: .fill) }.clipped())
            .frame(width: s.width, height: s.height))
        r.scale = scale; r.isOpaque = false
        if let ui = r.uiImage { Self.cache[k] = ui; out = ui }
    }
}

/// A card's drop shadow (black 50 %, radius 16, 10 down), from its rounded shape only: nothing is drawn inside the card.
struct CardShadow: View {
    let radius: CGFloat
    var body: some View {
        GeometryReader { g in
            RoundedRectangle(cornerRadius: radius).fill(Color.black).shadow(color: .black.opacity(0.5), radius: 16, y: 10)
                .mask(Path { p in
                    p.addRect(CGRect(x: -80, y: -80, width: g.size.width + 160, height: g.size.height + 160))
                    p.addRoundedRect(in: CGRect(origin: .zero, size: g.size), cornerSize: CGSize(width: radius, height: radius), style: .continuous)
                }.fill(style: FillStyle(eoFill: true)))
        }
    }
}
