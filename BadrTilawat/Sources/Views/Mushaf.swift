import SwiftUI
import UIKit

/// The Madinah mushaf, bundled (works offline): every page's 15 printed lines in the King Fahd Complex HAFS script
/// (Resources/mushaf.json — the same data as the website and the Android app). A line is a surah title, the basmala, or ayah pieces.
enum MushafData {
    enum Line { case title(Int), basmala, words([Seg]) }
    struct Seg { let g: Int; let text: String; let end: Bool; var li = 0; var si = 0 }
    nonisolated(unsafe) private(set) static var pages: [[Line]] = []
    nonisolated(unsafe) private(set) static var pageStart: [Int] = []
    nonisolated(unsafe) private(set) static var juzStart: [Int] = []
    nonisolated(unsafe) private(set) static var quarterStart: [Int] = []
    private static let before: [Int] = { var b = [0]; for n in Quran.ayahs { b.append(b.last! + n) }; return b }()
    static let font = "KFGQPCHAFSUthmanicScript-Regula"
    static let basmala = "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ"
    static var loaded: Bool { !pages.isEmpty }

    static func load() {
        guard pages.isEmpty, let u = Bundle.main.url(forResource: "mushaf", withExtension: "json"), let d = try? Data(contentsOf: u),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        func ints(_ k: String) -> [Int] { (o[k] as? [Any] ?? []).map { ($0 as? NSNumber)?.intValue ?? 0 } }
        pageStart = ints("p"); juzStart = ints("j"); quarterStart = ints("r")
        // each piece keeps its place on the page (line, piece): the tajweed colours are kept by it (Resources/tajweed.json)
        pages = (o["pages"] as? [[Any]] ?? []).map { pg in
            pg.enumerated().compactMap { li, ln -> Line? in
                guard let a = ln as? [Any] else { return nil }
                if let f = a.first as? String { return f == "h" ? .title((a[1] as? NSNumber)?.intValue ?? 1) : .basmala }
                return .words(a.enumerated().compactMap { si, sg in
                    guard let x = sg as? [Any], x.count >= 3 else { return nil }
                    return Seg(g: (x[0] as? NSNumber)?.intValue ?? 0, text: x[1] as? String ?? "", end: (x[2] as? NSNumber)?.intValue == 1, li: li, si: si)
                })
            }
        }
    }
    static func gid(_ s: Int, _ a: Int) -> Int { before[s - 1] + a }
    static func sa(_ g: Int) -> (Int, Int) { var s = 1; while s < 114 && before[s] < g { s += 1 }; return (s, g - before[s - 1]) }
    static func pageOf(_ g: Int) -> Int { var lo = 1, hi = 604; while lo < hi { let m = (lo + hi + 1) / 2; if pageStart[m] <= g { lo = m } else { hi = m - 1 } }; return lo }
    static func juzOf(_ g: Int) -> Int { var j = 1; while j < 30 && juzStart[j + 1] <= g { j += 1 }; return j }
    static func hizbOf(_ g: Int) -> Int { var q = 1; while q < 240 && quarterStart[q + 1] <= g { q += 1 }; return (q + 3) / 4 }
    static func firstG(_ p: Int) -> Int {
        for l in pages[p - 1] { if case .words(let s) = l, let f = s.first { return f.g } }
        return pageStart[p]
    }
    /// the ayah's words as printed (all its pieces on its page or the next)
    static func text(_ g: Int) -> String {
        let p = pageOf(g)
        return (p...min(604, p + 1)).flatMap { pages[$0 - 1] }.flatMap { l -> [Seg] in if case .words(let s) = l { return s }; return [] }.filter { $0.g == g }.map(\.text).joined(separator: " ")
    }
    static func ayahsOn(_ p: Int) -> [Int] {
        var out: [Int] = []
        for l in pages[p - 1] { if case .words(let s) = l { for x in s where !out.contains(x.g) { out.append(x.g) } } }
        return out
    }
    /// the end mark with its number inside: Arabic-Indic digits whatever the language (the font draws «۝» and them as one ornament)
    static func endMark(_ g: Int) -> String { "\u{06DD}" + sa(g).1.qar }
}

/// «استمع للصفحة»: ayah after ayah with the chosen reciter; the page turns by itself.
@MainActor
final class MushafAudio: ObservableObject {
    static let shared = MushafAudio()
    @Published var current = 0
    func play(_ g: Int, _ rv: String) {
        current = g
        let (s, a) = MushafData.sa(g)
        UserDefaults.standard.set(g, forKey: "mushafAyah")
        // one run to the end of the mushaf: the voice goes on from ayah to ayah like a whole recitation, the mark and the page follow it
        AyahPlayer.shared.playRun(rv, s, a, onAyah: { [weak self] s2, a2 in
            let g2 = MushafData.gid(s2, a2)
            self?.current = g2; UserDefaults.standard.set(g2, forKey: "mushafAyah")
        }, then: { [weak self] in self?.stop() })
    }
    func stop() { current = 0; AyahPlayer.shared.stop() }
}

/// Mushaf: 604 pages, swiped like a printed mushaf (right to left); opens on the last page read.
struct MushafView: View {
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @EnvironmentObject var player: AudioPlayer
    @EnvironmentObject var ayah: AyahPlayer
    @EnvironmentObject var store: Store
    @ObservedObject private var ma = MushafAudio.shared
    @Environment(\.pal) private var c
    @State private var ready = MushafData.loaded
    @State private var page = max(1, min(604, UserDefaults.standard.integer(forKey: "mushafPage") == 0 ? 1 : UserDefaults.standard.integer(forKey: "mushafPage")))
    @State private var marks: [Int] = (UserDefaults.standard.string(forKey: "mushafMarks") ?? "").split(separator: ",").compactMap { Int($0) }.filter { (1...604).contains($0) }
    @State private var jump = false
    @State private var tafsir = false
    @State private var search = false
    @State private var menu: Int?
    @AppStorage("mushafSize") private var size = 1.0
    @AppStorage("tajweed") private var tajweed = false
    @State private var line: [[Int]] = []      // [surah, ayah, start, end, first word] of the recitation playing
    @State private var lineId = ""
    @State private var followG = 0
    @State private var pageFade = 1.0
    @State private var lastFollow = 0
    @State private var turnAt = Date.distantPast   // when the mushaf's recitation last moved to a new ayah
    @State private var full = false                 // «ملء الشاشة»: only the pages, the bars hidden

    /// what a page looks like here (the pictures of the pages on either side are kept for this look only)
    private var shotKey: String { "m|\(size)|\(tajweed)|\(c.key)|\(L.code)" }
    private func warmShots() {
        guard size <= 1.01 else { return }
        let sz = size, tj = tajweed, pal = c
        PageShots.shared.warm([page + 1, page - 1], key: shotKey) { p in
            AnyView(MushafPage(pg: p, size: sz, hi: 0, tajweed: tj, onAyah: { _ in }).modifier(PageFit(on: true))
                .environment(\.pal, pal).environment(\.layoutDirection, .rightToLeft))
        }
    }
    private var rv: String {
        let opts = ayah.options(1, 1).map(\.value)
        let p = store.ayahReciter.isEmpty ? (repo.data?.site.dailyReciter ?? "yasser") : store.ayahReciter
        return opts.contains(p) ? p : (opts.contains("yasser") ? "yasser" : opts.first ?? "yasser")
    }

    var body: some View {
        Group {
            if !ready { ProgressView().tint(c.gold).frame(maxWidth: .infinity, maxHeight: .infinity) }
            else { content }
        }
        .modifier(FollowMark())
        .task {
            if !ready { await Task.detached { MushafData.load() }.value; ready = true }
            // an ayah opened from the search: lit on its page
            let hi = UserDefaults.standard.integer(forKey: "mushafHi")
            if (1...6236).contains(hi) { UserDefaults.standard.removeObject(forKey: "mushafHi"); followG = hi }
            // the simulator's screenshots (BZ_HI="page:ayah index on that page:size"): an ayah lit as while reading along
            if let v = ProcessInfo.processInfo.environment["BZ_HI"]?.split(separator: ":").compactMap({ Double($0) }), v.count == 3 {
                size = v[2]; page = Int(v[0]); try? await Task.sleep(nanoseconds: 1_500_000_000); followG = MushafData.firstG(Int(v[0])) + Int(v[1])
            }
            // the simulator's pictures of «ملء الشاشة» (BZ_MFULL="page:size")
            if let v = ProcessInfo.processInfo.environment["BZ_MFULL"]?.split(separator: ":").compactMap({ Double($0) }), v.count == 2 {
                size = v[1]; page = Int(v[0]); try? await Task.sleep(nanoseconds: 1_200_000_000); full = true
            }
            // the simulator's test of the page turn (BZ_FLIP="page:count"): the page turns on by itself every 3 s, as a finger
            // would turn it (the slide is filmed and its frames compared — no frame may stand still in the middle of a slide)
            if let v = ProcessInfo.processInfo.environment["BZ_FLIP"]?.split(separator: ":").compactMap({ Int($0) }), v.count == 2 {
                page = v[0]
                for _ in 0..<v[1] { try? await Task.sleep(nanoseconds: 3_000_000_000); withAnimation(.easeInOut(duration: 0.4)) { page = min(604, page + 1) } }
            }
            // the simulator's test of reading along (BZ_MPLAY="surah:ayah:size"): the mushaf recites from there, and every quarter
            // second the ayah heard, the page shown and the voice's state go to Documents/mplay.txt
            if let v = ProcessInfo.processInfo.environment["BZ_MPLAY"]?.split(separator: ":").compactMap({ Double($0) }), v.count == 3 {
                size = v[2]; let g = MushafData.gid(Int(v[0]), Int(v[1])); page = MushafData.pageOf(g)
                try? await Task.sleep(nanoseconds: 2_500_000_000); ma.play(g, rv)
                var out = ""; let t0 = Date()
                for _ in 0..<240 {
                    try? await Task.sleep(nanoseconds: 250_000_000)
                    let (s, a) = MushafData.sa(max(1, ma.current))
                    var band = " hi=none"
                    if let d = MushafDebug.last[page] { band = String(format: " hi=%.0f..%.0f win=%.0f", d.0, d.1, d.2) + (d.0 < -2 || d.1 > d.2 + 2 ? " OUT" : "") }
                    out += String(format: "%6.2f", Date().timeIntervalSince(t0)) + " ayah=\(s):\(a) page=\(page) want=\(MushafData.pageOf(max(1, ma.current)))" + band + " \(AyahPlayer.shared.debugState)\n"
                }
                try? out.write(to: FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("mplay.txt"), atomically: true, encoding: .utf8)
            }
        }
        .onChange(of: page) { p in
            UserDefaults.standard.set(p, forKey: "mushafPage")
            // while the mushaf recites, the page slipping away by itself just as the ayah moves on is put back on the ayah's page
            // (a swipe by hand later is left alone)
            if ma.current > 0, Date().timeIntervalSince(turnAt) < 1.5 { let want = MushafData.pageOf(ma.current); if p != want { page = want } }
        }
        .onChange(of: ma.current) { g in if g > 0 { turnAt = Date(); let p = MushafData.pageOf(g); if p != page { turn(p) } } }
        .onDisappear { if ma.current != 0 { ma.stop() } }
        .task(id: player.current?.id ?? "") { await loadTimes() }
        .task(id: lineId) {
            // the mushaf follows the recitation playing in the app's player: the ayah is marked and the pages turn
            while !Task.isCancelled && !line.isEmpty {
                followG = follow(Int(player.currentTime * 1000))
                if followG > 0 && player.playing && followG != lastFollow {
                    lastFollow = followG; let p = MushafData.pageOf(followG); if p != page { turn(p) }
                }
                try? await Task.sleep(nanoseconds: 150_000_000)
            }
        }
    }

    private var content: some View {
        let fg = MushafData.firstG(page), fs = MushafData.sa(fg).0
        return VStack(spacing: 0) {
            // 2.10.195: more room for the page — one small bar (search, the surah and page in the middle, full screen, «⋯» for the
            // rest) and one slim row (the reciter, the tajweed switch, listen); the wide search field and the size row are gone
            HStack(spacing: 6) {
                Chip(text: nil, icon: "search") { search = true }.accessibilityLabel(tr("ابحث عن سورة أو آية وانتقل إليها"))
                Button { jump = true } label: {
                    VStack(spacing: 0) {
                        HStack(spacing: 3) {
                            Text(tr("سورة {0}", Quran.surahs[fs - 1])).font(F.plex(15, .semibold)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.8)
                            SiteIcon(name: "chev-d", size: 15, color: c.gold)
                        }
                        Text(tr("صفحة {0} · الجزء {1}", page.ar, MushafData.juzOf(fg).ar)).font(F.plex(11.5)).foregroundStyle(c.muted).lineLimit(1)
                    }.frame(maxWidth: .infinity).contentShape(Rectangle())
                }.buttonStyle(.plain)
                Chip(text: nil, icon: "expand") { full = true }.accessibilityLabel(tr("ملء الشاشة"))
                Menu {
                    Button { toggleMark() } label: { Label(marks.contains(page) ? tr("إزالة العلامة") : tr("علامة على هذه الصفحة"), systemImage: marks.contains(page) ? "bookmark.slash" : "bookmark") }
                    Button { tafsir = true } label: { Label(tr("تفسير الصفحة"), systemImage: "text.book.closed") }
                    Button { size = Zoom.up(size) } label: { Label(tr("تكبير الخط"), systemImage: "plus.magnifyingglass") }.disabled(size >= Zoom.max)
                    Button { size = Zoom.down(size) } label: { Label(tr("تصغير الخط"), systemImage: "minus.magnifyingglass") }.disabled(size <= 1)
                } label: {
                    Image(systemName: "ellipsis").font(.system(size: 17, weight: .semibold)).foregroundStyle(c.gold)
                        .frame(width: 38, height: 38).background(Capsule().fill(c.bg2.opacity(0.5))).overlay(Capsule().stroke(c.line))
                }.accessibilityLabel(tr("المزيد"))
            }.padding(.horizontal, 12).padding(.top, 4).padding(.bottom, 2)
            HStack(spacing: 6) {
                let (rs, ra) = ma.current > 0 ? MushafData.sa(ma.current) : (fs, 1)
                ReciterButton(opts: ayah.options(rs, ra).map { RecChoice(value: $0.value, label: $0.label, img: repo.recImg($0.value, $0.label)) }, value: rv, label: nil, title: tr("القارئ في المصحف")) { v in
                    store.ayahReciter = v; if ma.current > 0 { ma.play(ma.current, v) }
                }
                Spacer(minLength: 4)
                TajweedToggle(on: $tajweed)
                Button {
                    if ma.current > 0 { if ayah.playing { ma.stop() } else { ma.play(ma.current, rv) } } else { player.pause(); ma.play(MushafData.firstG(page), rv) }
                } label: {
                    Ico(name: ma.current > 0 && ayah.playing ? "pause" : "play", size: 17, color: c.onGold).frame(width: 36, height: 36).background(Circle().fill(c.goldBrush))
                }.buttonStyle(Press()).accessibilityLabel(tr(ma.current > 0 && ayah.playing ? "إيقاف" : "استمع للصفحة"))
            }.padding(.horizontal, 12).padding(.vertical, 2)
            if ma.current > 0 {
                let (ps, pa) = MushafData.sa(ma.current)
                HStack { Text("\(Wird.surahName(Quran.surahs[ps - 1])) · \(pa.ar)").font(F.amiri(17)).foregroundStyle(c.gold); Spacer(); Chip(text: nil, icon: "close") { ma.stop() } }.padding(.horizontal, 14).padding(.vertical, 2)
            }
            if !marks.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) { ForEach(marks.sorted(), id: \.self) { m in Pill(title: tr("صفحة {0}", m.ar), on: m == page, icon: "bookmark") { turn(m) } } }.padding(.horizontal, 12).padding(.vertical, 2)
                }
            }
            // pages: the next page is to the left, as in a printed mushaf
            TabView(selection: $page) {
                ForEach((1...604).reversed(), id: \.self) { p in
                    // 2.10.241: the pages on either side as pictures drawn while the reader rests (see PageShots)
                    ShotPage(p: p, current: page, key: shotKey, enabled: size <= 1.01) {
                        MushafPage(pg: p, size: size, hi: ma.current > 0 ? ma.current : (menu ?? followG), tajweed: tajweed,
                                   onFlip: { d in withAnimation { page = max(1, min(604, page + d)) } }) { g in menu = g }
                            .modifier(PageFit(on: size <= 1.01))
                    }
                        .padding(.horizontal, 10).padding(.vertical, 8).tag(p)
                        .environment(\.layoutDirection, .rightToLeft)
                }
            }
            .onAppear { warmShots() }
            .onChange(of: page) { _ in warmShots() }
            .onChange(of: shotKey) { _ in warmShots() }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .environment(\.layoutDirection, .leftToRight)
            .opacity(pageFade)
            .modifier(PinchSize(size: $size))
            // what each colour means, always in sight under the page while the colours are on
            if tajweed { TajweedLegend().padding(.top, 1).padding(.bottom, 3) }
        }
        .bzSheet(item: Binding(get: { menu.map(IntBox.init(v:)) }, set: { menu = $0?.v })) { b in
            AyahMenu(g: b.v, page: page, seekMs: player.playing && ma.current == 0 ? trackStart(b.v) : nil,
                     onPlay: { menu = nil; player.pause(); ma.play(b.v, rv) },
                     onTrack: { ms in menu = nil; player.seek(max(0, Double(ms - 80) / 1000)); lastFollow = 0 },
                     onMark: { p in if !marks.contains(p) { marks.append(p) }; UserDefaults.standard.set(marks.sorted().map(String.init).joined(separator: ","), forKey: "mushafMarks"); ui.say(tr("حُفظت علامة على هذه الصفحة")); menu = nil })
                .presentationDetents([.medium, .large])
        }
        .fullScreenCover(isPresented: $full) {
            MushafFull(page: $page, size: $size, tajweed: tajweed, hi: ma.current > 0 ? ma.current : followG,
                       playing: ma.current > 0 && ayah.playing,
                       onPlay: { if ma.current > 0 { if ayah.playing { ma.stop() } else { ma.play(ma.current, rv) } } else { player.pause(); ma.play(MushafData.firstG(page), rv) } },
                       onClose: { full = false },
                       onAyahPlay: { g in player.pause(); ma.play(g, rv) },
                       onMark: { p in if !marks.contains(p) { marks.append(p) }; UserDefaults.standard.set(marks.sorted().map(String.init).joined(separator: ","), forKey: "mushafMarks"); ui.say(tr("حُفظت علامة على هذه الصفحة")) })
                .environment(\.pal, c)
        }
        .bzSheet(isPresented: $jump) { MushafJump(page: page) { p in jump = false; page = p }.presentationDetents([.large]) }
        .bzSheet(isPresented: $tafsir) { PageTafsirSheet(page: page).presentationDetents([.medium, .large]) }
        .bzSheet(isPresented: $search) { MushafSearch { p, g in search = false; page = p; if g > 0 { followG = g } }.presentationDetents([.large]) }
    }

    /// the next or the previous page slides in; a far jump (another surah, a bookmark) does not race through every page
    /// between: the page fades out and the new one fades in
    private func turn(_ p: Int) {
        if abs(p - page) <= 1 { withAnimation { page = p }; return }
        withAnimation(.easeIn(duration: 0.15)) { pageFade = 0 }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.16) {
            var t = Transaction(); t.disablesAnimations = true
            withTransaction(t) { page = p }
            withAnimation(.easeOut(duration: 0.25)) { pageFade = 1 }
        }
    }
    private func toggleMark() {
        if let i = marks.firstIndex(of: page) { marks.remove(at: i); ui.say(tr("أُزيلت العلامة")) } else { marks.append(page); ui.say(tr("حُفظت علامة على هذه الصفحة")) }
        UserDefaults.standard.set(marks.sorted().map(String.init).joined(separator: ","), forKey: "mushafMarks")
    }
    /// the ayah timings of the recitation playing now (its own, or the whole-Quran reciter's)
    private func loadTimes() async {
        line = []; lineId = ""
        guard let id = player.current?.id, let t = repo.track(id) else { return }
        // «بصوت» shows the sheikh of the recitation playing below (his voice for the ayahs tapped, too), when he has one here
        if ma.current == 0, let v = Self.voice(of: t, ayah, repo), v != store.ayahReciter { store.ayahReciter = v }
        var ay: [[Int]] = [], ws: [[[Int]]] = [], sn = t.surahNumber, extra: [[Int]] = []
        if id.hasPrefix("quran-") {
            let rid = id.replacingOccurrences(of: "^quran-(.+)-\\d+$", with: "$1", options: .regularExpression)
            if repo.data?.surahReciters.contains(where: { $0.id == rid }) == true, let tm = await repo.ayahTimes("sr:\(rid)", sn) { ay = tm.ayahs; ws = tm.words }
        } else if let tm = await repo.trackTimes(id) {
            ay = tm.ayahs; ws = tm.words; if (1...114).contains(tm.surah) { sn = tm.surah }
            // a recording of several surahs (a juz, a night's prayer): the surahs it goes on to and al-Fatiha of each rak'ah
            // are followed too (only the first surah was, and the mushaf stayed on another page)
            extra = tm.parts.flatMap { p in p.ayahs.enumerated().map { i, x in [p.surah, x[0], x[1], x.count > 2 ? x[2] : 0, p.words[safe: i]?.first?[safe: 1] ?? 0] } }
        }
        guard (1...114).contains(sn), !ay.isEmpty else {
            // no ayah timings: at least open its surah
            if (1...114).contains(t.surahNumber) && player.playing && ma.current == 0 && MushafData.sa(MushafData.firstG(page)).0 != t.surahNumber { turn(Quran.surahPage[t.surahNumber - 1]) }
            return
        }
        line = (ay.enumerated().map { i, x in [sn, x[0], x[1], x.count > 2 ? x[2] : 0, ws[safe: i]?.first?[safe: 1] ?? 0] } + extra)
            .filter { (1...114).contains($0[0]) && $0[1] >= 1 }.sorted { $0[2] < $1[2] }
        lineId = id
    }
    /// the mushaf's voice of a recitation's sheikh: his analysed recitations («tk:»), his whole surahs («sr:»), or a voice of
    /// the same name; nil when he has none
    static func voice(of t: Track, _ ayah: AyahPlayer, _ repo: Repo) -> String? {
        let opts = ayah.options(1, 1)
        var want: [String] = []
        if t.id.hasPrefix("quran-") {
            let rid = t.id.replacingOccurrences(of: "^quran-(.+)-\\d+$", with: "$1", options: .regularExpression)
            want += ["sr:" + rid, rid]
        }
        if !t.reciterId.isEmpty { want += ["tk:" + t.reciterId, "sr:" + t.reciterId, t.reciterId] }
        if let v = want.first(where: { w in opts.contains { $0.value == w } }) { return v }
        let key = { (x: String) in x.replacingOccurrences(of: "^(الشيخ|فضيلة الشيخ)\\s+", with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces) }
        guard let n = repo.reciter(t.reciterId)?.name, !key(n).isEmpty else { return nil }
        return opts.first { key($0.label) == key(Repo.withSheikh(n)) || key($0.label) == key(n) }?.value
    }
    private func follow(_ pos: Int) -> Int {
        guard ma.current == 0, !line.isEmpty else { return 0 }
        if let l = line.last, l[3] > 0, pos > l[3] + 2000 { return 0 }
        var i = -1
        for (k, x) in line.enumerated() {
            let prev = k > 0 ? line[k - 1] : nil
            let go = max(x[2], x[4] > 0 ? x[4] - 250 : 0, prev != nil && prev![0] == x[0] && prev![3] > 0 ? prev![3] - 250 : 0)
            if go <= pos + 150 { i = k } else if x[2] > pos + 150 { break }
        }
        let h = line[max(0, i)]
        return MushafData.gid(h[0], max(1, min(Quran.ayahs[h[0] - 1], h[1])))
    }
    private func trackStart(_ g: Int) -> Int? {
        let (s0, a0) = MushafData.sa(g)
        let hits = line.filter { $0[0] == s0 && $0[1] == a0 }
        let pos = Int(player.currentTime * 1000)
        return (hits.first { $0[2] >= pos - 1000 } ?? hits.first)?[2]
    }
}

/// A magnified page inside its frame: one finger moves it (both ways), it opens on the top right where reading starts, and
/// the ayah being read is brought into sight. Drawn left-to-right for the geometry; the lines inside keep their own direction.
struct ZoomedPage<Content: View>: View {
    let size: Double; let view: CGSize; let hi: Int
    var onFlip: ((Int) -> Void)? = nil
    @ViewBuilder let content: () -> Content
    @State private var off = CGSize.zero      // how far the page is moved: x from its right edge, y from its top
    @State private var start = CGSize.zero
    private var maxX: CGFloat { max(0, view.width * size - view.width) }
    private var maxY: CGFloat { max(0, view.height * size - view.height) }
    var body: some View {
        ZStack(alignment: .topTrailing) {
            content()
                .environment(\.layoutDirection, .rightToLeft)
                .overlayPreferenceValue(HiWords.self) { a in
                    GeometryReader { g in
                        let r = a.map { g[$0] }.reduce(CGRect.null) { $0.union($1) }
                        Color.clear
                            .onChange(of: r.isNull ? -1 : Int(r.minY) * 10000 + Int(r.maxX)) { _ in reveal(r) }
                            .onAppear { reveal(r) }
                    }
                }
                .offset(x: off.width, y: -off.height)
        }
        .frame(width: view.width, height: view.height, alignment: .topTrailing)
        .clipped()
        .contentShape(Rectangle())
        .highPriorityGesture(DragGesture(minimumDistance: 6)
            .onChanged { v in off = CGSize(width: clamp(start.width + v.translation.width, maxX), height: clamp(start.height - v.translation.height, maxY)) }
            .onEnded { v in
                // pulled on past the left edge: the next page (it lies to the left, as in a printed mushaf); past the right: the previous
                if start.width >= maxX - 1 && v.translation.width > 80 && abs(v.translation.width) > abs(v.translation.height) { onFlip?(1) }
                else if start.width <= 1 && v.translation.width < -80 && abs(v.translation.width) > abs(v.translation.height) { onFlip?(-1) }
                start = off
            })
        .onChange(of: size) { _ in off = CGSize(width: min(off.width, maxX), height: min(off.height, maxY)); start = off }
        .environment(\.layoutDirection, .leftToRight)
    }
    private func clamp(_ v: CGFloat, _ m: CGFloat) -> CGFloat { min(m, max(0, v)) }
    /// the ayah being read in sight: a third from the top, its start (right) near the right edge
    private func reveal(_ r: CGRect) {
        guard !r.isNull, hi > 0 else { return }
        let w = view.width * size
        let x = clamp(w - min(w, r.maxX + view.width * 0.06), maxX), y = clamp(r.minY - view.height * 0.3, maxY)
        let visibleX = (w - view.width - off.width)...(w - off.width), visibleY = off.height...(off.height + view.height)
        if visibleX.contains(r.maxX) && visibleY.contains(r.minY) && visibleY.contains(min(r.maxY, r.minY + 40)) { return }
        withAnimation(.easeInOut(duration: 0.4)) { off = CGSize(width: x, height: y) }; start = off
    }
}

/// The mushaf page's look (as on the website): the theme's paper, a little darker at its edges, and its gold as gold leaf.
enum MushafLook {
    static func gilt(_ c: Palette) -> LinearGradient {
        LinearGradient(colors: [c.gold.opacity(0.78), c.gold2, c.gold, c.gold2, c.gold.opacity(0.78)], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
    static func paper(_ c: Palette, radius: CGFloat) -> some View {
        let base = c.dark ? c.surface.opacity(0.92) : Color(hex: 0xFFFFFCF4)
        return RoundedRectangle(cornerRadius: radius).fill(base)
            .overlay(RoundedRectangle(cornerRadius: radius).fill(RadialGradient(colors: [.clear, .black.opacity(c.dark ? 0.28 : 0.06)], center: UnitPoint(x: 0.5, y: 0.4), startRadius: 60, endRadius: 520)))
    }
}
struct Diamond: Shape {
    func path(in r: CGRect) -> Path { Path { p in p.move(to: CGPoint(x: r.midX, y: r.minY)); p.addLine(to: CGPoint(x: r.maxX, y: r.midY)); p.addLine(to: CGPoint(x: r.midX, y: r.maxY)); p.addLine(to: CGPoint(x: r.minX, y: r.midY)); p.closeSubpath() } }
}
/// The page's frame (as on the website): on each side a gilded rule, thicker in the middle and fine toward the corners, between
/// two hairlines, with a small diamond and two dots in its middle; a gilded eight-pointed star at each corner.
struct GoldFrame: View {
    @Environment(\.pal) private var c
    var body: some View {
        Canvas { ctx, size in
            let g = GraphicsContext.Shading.linearGradient(Gradient(colors: [c.gold.opacity(0.78), c.gold2, c.gold, c.gold2, c.gold.opacity(0.78)]), startPoint: .zero, endPoint: CGPoint(x: size.width, y: size.height))
            let e: CGFloat = 14, w = size.width, h = size.height
            // the four sides: from corner to corner (inside the stars), each with its middle ornament
            let sides: [(CGPoint, CGPoint)] = [(CGPoint(x: 28, y: e), CGPoint(x: w - 28, y: e)), (CGPoint(x: 28, y: h - e), CGPoint(x: w - 28, y: h - e)),
                                               (CGPoint(x: e, y: 28), CGPoint(x: e, y: h - 28)), (CGPoint(x: w - e, y: 28), CGPoint(x: w - e, y: h - 28))]
            for (a, b) in sides {
                let horiz = a.y == b.y, mid = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
                let n = horiz ? CGPoint(x: 0, y: 1) : CGPoint(x: 1, y: 0), t = horiz ? CGPoint(x: 1, y: 0) : CGPoint(x: 0, y: 1)
                func p(_ base: CGPoint, _ dn: CGFloat, _ dt: CGFloat = 0) -> CGPoint { CGPoint(x: base.x + n.x * dn + t.x * dt, y: base.y + n.y * dn + t.y * dt) }
                // the rule: a long thin lozenge, 3.2 pt thick at the middle
                ctx.fill(Path { q in q.move(to: a); q.addLine(to: p(mid, -1.6)); q.addLine(to: b); q.addLine(to: p(mid, 1.6)); q.closeSubpath() }, with: g)
                // the two hairlines
                for d: CGFloat in [-4.6, 4.6] { ctx.stroke(Path { q in q.move(to: p(a, d)); q.addLine(to: p(b, d)) }, with: g, style: StrokeStyle(lineWidth: 0.5)) }
                // the middle ornament: a diamond with a dot on each side of it
                ctx.fill(Path { q in q.move(to: p(mid, 0, -6)); q.addLine(to: p(mid, -6)); q.addLine(to: p(mid, 0, 6)); q.addLine(to: p(mid, 6)); q.closeSubpath() }, with: g)
                for d: CGFloat in [-11, 11] { let o = p(mid, 0, d); ctx.fill(Path(ellipseIn: CGRect(x: o.x - 1.6, y: o.y - 1.6, width: 3.2, height: 3.2)), with: g) }
            }
            for q in [CGPoint(x: e, y: e), CGPoint(x: w - e, y: e), CGPoint(x: e, y: h - e), CGPoint(x: w - e, y: h - e)] {
                ctx.stroke(GoldFrame.star(q, 9.1), with: g, lineWidth: 1)
                ctx.fill(GoldFrame.star(q, 4.6), with: g)
                ctx.stroke(Path(ellipseIn: CGRect(x: q.x - 12, y: q.y - 12, width: 24, height: 24)), with: g, style: StrokeStyle(lineWidth: 0.5))
            }
        }
        .allowsHitTesting(false)
    }
    static func star(_ c: CGPoint, _ r: CGFloat) -> Path {
        Path { p in
            for i in 0..<16 {
                let a = Double.pi / 8 * Double(i) - Double.pi / 2, rr = i % 2 == 0 ? r : r * 0.55
                let pt = CGPoint(x: c.x + rr * CGFloat(cos(a)), y: c.y + rr * CGFloat(sin(a)))
                if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
            }
            p.closeSubpath()
        }
    }
}

/// «تكبير»: the page magnified as a whole, like a picture of the printed mushaf (its 15 lines stay as printed); the steps
/// of the A+ / A− buttons
enum Zoom {
    static let steps: [Double] = [1, 1.5, 2, 2.5, 3]
    static let max = 3.0
    static func up(_ z: Double) -> Double { steps.first { $0 > z + 0.01 } ?? max }
    static func down(_ z: Double) -> Double { steps.last { $0 < z - 0.01 } ?? 1 }
}

/// Two fingers on the pages: apart to enlarge the ayat, together to make them smaller (1…2.6, as the A+ / A− buttons).
/// While the fingers move the page is only scaled (smooth); the new size is set when they lift.
struct PinchSize: ViewModifier {
    @Binding var size: Double
    @State private var k: CGFloat = 1
    func body(content: Content) -> some View {
        content
            .scaleEffect(k)
            .simultaneousGesture(MagnificationGesture()
                .onChanged { v in k = min(Zoom.max / max(1, size), max(1 / max(1, size), v)) }
                .onEnded { v in
                    let n = min(Zoom.max, max(1, size * Double(v)))
                    k = 1; size = (n * 4).rounded() / 4
                })
            .animation(.easeOut(duration: 0.15), value: k == 1)
    }
}

/// «ملء الشاشة»: the pages alone over the whole screen (no bars, no clock); a tap shows or hides the few controls
/// (leave, the surah and page, listen, the size); two fingers enlarge or shrink the ayat; the pages still swipe.
struct MushafFull: View {
    @Binding var page: Int
    @Binding var size: Double
    let tajweed: Bool, hi: Int, playing: Bool
    let onPlay: () -> Void, onClose: () -> Void
    /// a tapped ayah: listen from it, and a bookmark on its page (the same menu as on the page outside full screen)
    var onAyahPlay: (Int) -> Void = { _ in }
    var onMark: (Int) -> Void = { _ in }
    @Environment(\.pal) private var c
    @State private var chrome = true
    @State private var menu: Int?
    @State private var hide: Task<Void, Never>?
    private var shotKey: String { "f|\(size)|\(tajweed)|\(c.key)|\(L.code)" }
    private func warmShots() {
        guard size <= 1.01 else { return }
        let sz = size, tj = tajweed, pal = c
        PageShots.shared.warm([page + 1, page - 1], key: shotKey) { p in
            AnyView(MushafPage(pg: p, size: sz, hi: 0, tajweed: tj, bare: true, onAyah: { _ in })
                .environment(\.pal, pal).environment(\.layoutDirection, .rightToLeft))
        }
    }
    var body: some View {
        let fg = MushafData.firstG(page), fs = MushafData.sa(fg).0
        ZStack {
            // the whole screen is the page, as in the Quran apps: the 15 lines spread from top to bottom
            (c.dark ? c.surface : Color(hex: 0xFFFFFCF4)).ignoresSafeArea()
            TabView(selection: $page) {
                ForEach((1...604).reversed(), id: \.self) { p in
                    ShotPage(p: p, current: page, key: shotKey, enabled: size <= 1.01) {
                        MushafPage(pg: p, size: size, hi: menu ?? hi, tajweed: tajweed, bare: true,
                                   onFlip: { d in withAnimation { page = max(1, min(604, page + d)) } }) { g in hide?.cancel(); menu = g }
                    }
                        .tag(p)
                        .environment(\.layoutDirection, .rightToLeft)
                }
            }
            .onAppear { warmShots() }
            .onChange(of: page) { _ in warmShots() }
            .onChange(of: shotKey) { _ in warmShots() }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .environment(\.layoutDirection, .leftToRight)
            .modifier(PinchSize(size: $size))
            // two quick taps: the page magnified ×2, or whole again; one tap: the controls
            .contentShape(Rectangle())
            .gesture(TapGesture(count: 2).onEnded { withAnimation(.easeInOut(duration: 0.25)) { size = size > 1.01 ? 1 : 2 } }
                .exclusively(before: TapGesture().onEnded { toggle() }))
            if chrome {
                // 2.10.239: no bar over the page — the surah's name between two hairlines, as a printed mushaf's heading, a small
                // round «close» and «listen» in the corners, the size below, a thin line of the way through at the bottom.
                // Every colour is the reader's theme (its text, its accent, its surface), none fixed.
                let paper = c.dark ? c.surface : Color(hex: 0xFFFFFCF4)
                let glass = c.dark ? c.surface.opacity(0.78) : Color.white.opacity(0.78)
                let edge = c.text.opacity(c.dark ? 0.14 : 0.12)
                ZStack(alignment: .bottom) {
                    // a soft veil of the page's own paper behind the controls, so the page's printed header does not show through
                    VStack(spacing: 0) {
                        LinearGradient(stops: [.init(color: paper, location: 0), .init(color: paper.opacity(0.96), location: 0.72), .init(color: paper.opacity(0), location: 1)], startPoint: .top, endPoint: .bottom)
                            .frame(height: 215)   // the notch's height (the screen's very top) + the controls
                        Spacer()
                        LinearGradient(stops: [.init(color: paper.opacity(0), location: 0), .init(color: paper.opacity(0.88), location: 0.45), .init(color: paper, location: 1)], startPoint: .top, endPoint: .bottom)
                            .frame(height: 112)
                    }
                    .ignoresSafeArea().allowsHitTesting(false)
                    VStack(spacing: 0) {
                        ZStack(alignment: .top) {
                            HStack {
                                Button(action: onClose) { Ico(name: "close", size: 16, color: c.text).frame(width: 38, height: 38).background(Circle().fill(glass)).overlay(Circle().stroke(edge, lineWidth: 0.5)) }
                                    .buttonStyle(.plain).accessibilityLabel(tr("الخروج من ملء الشاشة"))
                                Spacer(minLength: 0)
                                Button(action: { onPlay(); keep() }) { Ico(name: playing ? "pause" : "play", size: 16, color: c.onGold).frame(width: 38, height: 38).background(Circle().fill(c.goldBrush)) }
                                    .buttonStyle(.plain).accessibilityLabel(tr(playing ? "إيقاف" : "استمع"))
                            }
                            VStack(spacing: 2) {
                                Text(tr("سورة {0}", Quran.surahs[fs - 1])).font(F.amiri(23)).foregroundStyle(c.text).lineLimit(1)
                                    .shadow(color: paper, radius: 6).shadow(color: paper, radius: 3)
                                HStack(spacing: 6) {
                                    LinearGradient(colors: [.clear, c.gold], startPoint: .leading, endPoint: .trailing).frame(width: 42, height: 1)
                                    Rectangle().fill(c.gold).frame(width: 5, height: 5).rotationEffect(.degrees(45))
                                    LinearGradient(colors: [c.gold, .clear], startPoint: .leading, endPoint: .trailing).frame(width: 42, height: 1)
                                }
                                Text(tr("الجزء {0} · صفحة {1}", MushafData.juzOf(fg).ar, page.ar)).font(F.plex(11.5)).foregroundStyle(c.muted).lineLimit(1)
                                    .shadow(color: paper, radius: 4).padding(.top, 1)
                            }
                            .padding(.horizontal, 52)
                        }
                        .padding(.horizontal, 16).padding(.top, 8)
                        Spacer()
                        HStack(spacing: 12) {
                            Button { size = Zoom.down(size); keep() } label: { Text(tr("أ−")).font(F.amiri(15)).foregroundStyle(size > 1 ? c.text : c.faint).frame(width: 36, height: 36).background(Circle().fill(glass)).overlay(Circle().stroke(edge, lineWidth: 0.5)) }
                                .buttonStyle(.plain).disabled(size <= 1)
                            Text(tr("حجم الخط")).font(F.plex(12)).foregroundStyle(c.muted).shadow(color: paper, radius: 4)
                            Button { size = Zoom.up(size); keep() } label: { Text(tr("أ+")).font(F.amiri(15)).foregroundStyle(size < Zoom.max ? c.text : c.faint).frame(width: 36, height: 36).background(Circle().fill(glass)).overlay(Circle().stroke(edge, lineWidth: 0.5)) }
                                .buttonStyle(.plain).disabled(size >= Zoom.max)
                        }
                        .padding(.bottom, 16)
                    }
                    // how far through the mushaf: a hairline of the theme's accent along the bottom edge, from the right
                    GeometryReader { g in
                        Rectangle().fill(c.gold.opacity(0.85)).frame(width: g.size.width * CGFloat(page) / 604, height: 2)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                    }
                    .frame(height: 2).ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                }
                .environment(\.layoutDirection, L.dir)
                .transition(.opacity)
            }
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .bzSheet(item: Binding(get: { menu.map(IntBox.init(v:)) }, set: { menu = $0?.v })) { b in
            AyahMenu(g: b.v, page: page, seekMs: nil, onPlay: { menu = nil; onAyahPlay(b.v) }, onTrack: { _ in menu = nil }, onMark: { p in onMark(p); menu = nil })
                .presentationDetents([.medium, .large]).environment(\.pal, c)
        }
        .onAppear {
            keep()
            // the simulator's picture of a tap on an ayah in full screen (BZ_MFMENU=global ayah number): its menu opens
            if let v = ProcessInfo.processInfo.environment["BZ_MFMENU"], let g = Int(v) { DispatchQueue.main.asyncAfter(deadline: .now() + 4) { menu = g } }
        }
        .onDisappear { hide?.cancel() }
    }
    private func toggle() { withAnimation(.easeInOut(duration: 0.2)) { chrome.toggle() }; if chrome { keep() } }
    /// the controls fade away by themselves a few seconds after the last touch
    private func keep() {
        hide?.cancel()
        // the simulator's pictures of full screen (BZ_MFULL): the controls stay, to be seen
        if ProcessInfo.processInfo.environment["BZ_MFULL"] != nil { return }
        hide = Task { try? await Task.sleep(nanoseconds: 3_500_000_000); if !Task.isCancelled { await MainActor.run { withAnimation(.easeInOut(duration: 0.3)) { chrome = false } } } }
    }
}

/// The whole page in sight, shaped like a printed page (1 : 1.55, as on the site): the 15 lines sit evenly and
/// close together, never spread out over a tall screen. Enlarged text scrolls instead.
private struct PageFit: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on { content.aspectRatio(1 / 1.55, contentMode: .fit).frame(maxWidth: .infinity, maxHeight: .infinity) } else { content }
    }
}

/// One printed page: header, the 15 lines justified edge to edge, page number. [hi]: the ayah being read or chosen.
struct MushafPage: View {
    let pg: Int; let size: Double; let hi: Int; var tajweed = false
    /// «ملء الشاشة»: the page is the whole screen — no card, no frame
    var bare = false
    /// a magnified page moved past its edge: the next (+1) or previous (−1) page
    var onFlip: ((Int) -> Void)? = nil
    let onAyah: (Int) -> Void
    @Environment(\.pal) private var c
    var body: some View {
        let lines = MushafData.pages[pg - 1]
        let fg = MushafData.firstG(pg), fs = MushafData.sa(fg).0
        let open = pg <= 2
        // 2.10.195: the header and the page number in the mushaf's own letters at a modest size, as in a printed mushaf (they were
        // gold Ruqaa and the UI font); the number has its own room under the last line (it was drawn over «وَلَا ٱلضَّآلِّينَ»)
        GeometryReader { outer in
            let widths0 = lines.map { l -> CGFloat in if case .words(let s) = l { return MushafPage.width(s) } else { return 0 } }
            let base = min(100 * ((outer.size.width - 60) * 0.97) / max(1, widths0.max() ?? 1), max(8, outer.size.height - 64) / (open ? 17.5 : 28))
            VStack(spacing: 0) {
                HStack {
                    Text(Wird.surahName(Quran.surahs[fs - 1])).font(.custom(MushafData.font, size: base * 0.58)).foregroundStyle(c.gold).lineLimit(1)
                    Spacer()
                    Text(tr("الجزء {0} · الحزب {1}", MushafData.juzOf(fg).ar, MushafData.hizbOf(fg).ar)).font(.custom(MushafData.font, size: base * 0.58)).foregroundStyle(c.gold.opacity(0.8)).lineLimit(1)
                }.padding(.bottom, 2)
                GeometryReader { geo in
                    let widths = widths0
                    let widest = max(1, widths.max() ?? 1)
                    let byW = 100 * (geo.size.width * 0.97) / widest
                    // the first two pages: as many rows as they have lines (with the gaps between them), so the last never runs past the page
                    let n = CGFloat(max(1, lines.count))
                    let byH = open ? (geo.size.height - 10 * (n - 1) - 6) / (n * 1.78) : geo.size.height / 15 / 1.75
                    let font = min(byW, byH) * size
                    if size > 1.01 {
                        // magnified: the page's words laid again in lines that fit the bigger letters, every line edge to edge
                        // (letters stretched a little), the page scrolls up and down only — nothing is cut off at the sides
                        flowed(lines, font, geo.size.width)
                    } else {
                        printed(lines, widths, widest, font, open, geo.size.width)
                    }
                }
                .clipped(antialiased: false)
                Text(pg.ar).font(.custom(MushafData.font, size: base * 0.55)).foregroundStyle(c.gold).lineLimit(1)
                    .padding(.horizontal, base * 0.5).padding(.vertical, 0)
                    .overlay(RoundedRectangle(cornerRadius: 2).stroke(c.gold.opacity(0.45), lineWidth: 0.75)).padding(.top, base * 0.3)
            }
        }
        // inside the gold frame: room for its lines and the stars at its corners
        .padding(.horizontal, 30).padding(.top, 30).padding(.bottom, 22)
        .background(MushafLook.paper(c, radius: bare ? 0 : 6))
        .overlay(GoldFrame())
    }
    /// A magnified page: the words of each passage (between the surah titles) broken into lines that fit `w`, each line
    /// justified edge to edge with its letters stretched a little (up to 35%) before the rest is shared between its words;
    /// the last, shorter line of a passage starts at the right. The ayah being read is brought into sight by itself.
    @ViewBuilder private func flowed(_ lines: [MushafData.Line], _ font: CGFloat, _ w: CGFloat) -> some View {
        let blocks = MushafPage.flowBlocks(lines, tokens, font, w)
        ScrollViewReader { sp in
            ScrollView(.vertical, showsIndicators: false) {
                VStack(spacing: font * 0.55) {
                    ForEach(Array(blocks.enumerated()), id: \.offset) { _, b in
                        switch b {
                        case .title(let s): title(s, font)
                        case .basmala: basmala(font).frame(maxWidth: .infinity)
                        case .line(let toks, let sx, let last):
                            HStack(spacing: last ? font * 0.3 : 0) {
                                ForEach(Array(toks.enumerated()), id: \.offset) { k, t in
                                    word(t, font)
                                    if !last && k < toks.count - 1 { Spacer(minLength: font * 0.12) }
                                }
                            }
                            .backgroundPreferenceValue(HiWords.self) { a in hiBand(a, font) }
                            // 2.10.193: a stretched line is centred before it is stretched from its middle (it was kept at the start, the right side
                            // in Arabic, so stretching from the middle pushed its first letters past the frame); the last short line keeps to the start
                            .frame(width: last ? nil : w / sx).frame(maxWidth: .infinity, alignment: last ? .leading : .center)
                            .scaleEffect(x: sx, y: 1, anchor: .center)
                        }
                    }
                }
                .padding(.vertical, 6)
                // where to scroll for the ayah being read: a mark as wide as the page at the height of its first words
                // (scrolled to the word itself, the pages — a sideways scroll of their own — slid toward the page before)
                // 2.10.196: the mark is laid at that height (a padded spacer), not drawn there by .offset — an offset moves only the
                // drawing, so the mark stayed at the top of the page and every new ayah scrolled the page back to its top
                .backgroundPreferenceValue(HiWords.self) { a in
                    GeometryReader { geo in
                        let top = a.map { geo[$0].minY }.min()
                        VStack(spacing: 0) {
                            Color.clear.frame(height: max(0, top ?? 0))
                            Color.clear.frame(width: geo.size.width, height: 1).id(top == nil ? "nohi\(pg)" : "hi\(pg)")
                            Spacer(minLength: 0)
                        }
                    }
                }
            }
            .onChange(of: hi) { g in follow(sp, g) }
            .onAppear { follow(sp, hi, delay: 0.35) }
            // the simulator's reading-along test (BZ_MPLAY): where the ayah being read is in the window, four times a second
            .overlayPreferenceValue(HiWords.self) { a in
                if MushafDebug.on {
                    TimelineView(.periodic(from: .now, by: 0.25)) { _ in
                        GeometryReader { g in
                            let rs = a.map { g[$0] }
                            let _ = MushafDebug.note(pg, rs, g.size.height)
                            Color.clear
                        }
                    }.allowsHitTesting(false)
                }
            }
        }
    }
    enum FlowBlock { case title(Int), basmala, line([Tok], CGFloat, Bool) }
    nonisolated(unsafe) private static var tcache: [String: CGFloat] = [:]
    static func textW(_ t: String, _ size: CGFloat) -> CGFloat {
        if let w = tcache[t] { return w * size / 100 }
        let f = UIFont(name: MushafData.font, size: 100) ?? .systemFont(ofSize: 100)
        let w = (t as NSString).size(withAttributes: [.font: f]).width
        tcache[t] = w; return w * size / 100
    }
    static func flowBlocks(_ lines: [MushafData.Line], _ tokens: ([MushafData.Seg]) -> [Tok], _ font: CGFloat, _ w: CGFloat) -> [FlowBlock] {
        var out: [FlowBlock] = [], words: [Tok] = []
        let sp = textW(" ", font) * 1.1, room = w * 0.985
        func flush() {
            guard !words.isEmpty else { return }
            // 2.10.196: the lines are broken all together (the least uneven set of lines, as a typesetter does), not one by one:
            // breaking greedily left lines of two words spread across the whole width («عَلَيۡهِمۡ … غَيۡرِ») next to full ones;
            // an ayah's number never starts a line
            let ws = words.map { textW($0.w, font) }, n = ws.count
            func natural(_ a: Int, _ b: Int) -> CGFloat { ws[a..<b].reduce(0, +) + sp * CGFloat(b - a - 1) }
            var best = [CGFloat](repeating: .infinity, count: n + 1), from = [Int](repeating: 0, count: n + 1)
            best[0] = 0
            for b in 1...n {
                var a = b - 1
                while a >= 0 {
                    let nat = natural(a, b)
                    if nat > room && b - a > 1 { break }
                    if best[a] < .infinity {
                        let lastLine = b == n
                        // what is left after the letters are stretched (up to 35%) is shared between the words: that gap is the cost
                        let gap = max(0, room - nat * 1.35) / CGFloat(max(1, b - a - 1)) / max(1, sp)
                        var cost = lastLine ? 0 : pow(max(0, room - nat) / room, 2) * 100 + pow(gap, 2) * 4
                        if words[a].mark { cost += 1000 }
                        if best[a] + cost < best[b] { best[b] = best[a] + cost; from[b] = a }
                    }
                    a -= 1
                }
            }
            var cuts: [Int] = [], b = n
            while b > 0 { cuts.append(b); b = from[b] }
            var a0 = 0
            for b in cuts.reversed() {
                let line = Array(words[a0..<b]), nat = natural(a0, b)
                let last = b == n && nat < w * 0.82
                out.append(.line(line, last ? 1 : max(1, min(1.35, room / max(1, nat))), last)); a0 = b
            }
            words = []
        }
        for l in lines {
            switch l {
            case .title(let s): flush(); out.append(.title(s))
            case .basmala: flush(); out.append(.basmala)
            case .words(let segs): words += tokens(segs)
            }
        }
        flush()
        return out
    }
    /// the page's 15 lines as printed: each line justified edge to edge (short lines centred)
    @ViewBuilder private func printed(_ lines: [MushafData.Line], _ widths: [CGFloat], _ widest: CGFloat, _ font: CGFloat, _ open: Bool, _ lineW: CGFloat) -> some View {
                    VStack(spacing: open ? 10 : 0) {
                        if open { Spacer(minLength: 0) }
                        ForEach(Array(lines.enumerated()), id: \.offset) { i, l in
                            Group {
                                switch l {
                                case .title(let s): title(s, font)
                                case .basmala: basmala(font)
                                case .words(let segs):
                                    let short = widths[i] > 0 && widths[i] <= widest * 0.55
                                    // a line shorter than the widest is drawn a little wider (its letters stretched sideways, up to 35%)
                                    // before the rest is shared between its words: in print the letters are lengthened, the words never stand far apart
                                    let sx = open || short || widths[i] <= 0 ? 1 : min(1.35, widest / widths[i])
                                    HStack(spacing: open || short ? font * 0.28 : 0) {
                                        let toks = tokens(segs)
                                        ForEach(Array(toks.enumerated()), id: \.offset) { k, t in
                                            word(t, font)
                                            if !(open || short) && k < toks.count - 1 { Spacer(minLength: 0) }
                                        }
                                    }
                                    .backgroundPreferenceValue(HiWords.self) { a in hiBand(a, font) }
                                    .frame(width: sx > 1.005 ? lineW / sx : nil).frame(maxWidth: .infinity)
                                    .scaleEffect(x: sx, y: 1, anchor: .center)
                                }
                            }.frame(maxWidth: .infinity, maxHeight: open ? nil : .infinity)
                        }
                        if open { Spacer(minLength: 0) }
                    }
    }
    /// [runs]: the tajweed colours on this word (UTF-16 ranges in it, and the rule)
    struct Tok { let g: Int; let k: Int; let w: String; let mark: Bool; let first: Bool; var runs: [(Int, Int, String)] = []; var marks: Tajweed.WordMarks? = nil }
    /// [first]: the ayah's first word here (not the first word of each of its printed lines)
    /// 2.10.216: the basmala above a surah, in the tajweed colours too while they are on (as the colour-coded mushaf prints it);
    /// drawn by UIKit over the plain text, like a coloured word
    @ViewBuilder private func basmala(_ font: CGFloat) -> some View {
        let t = Text(MushafData.basmala).font(.custom(MushafData.font, size: font)).lineLimit(1)
        if tajweed {
            t.foregroundStyle(Color.clear).fixedSize()
                .overlay { TajweedLabel(text: MushafData.basmala, runs: Tajweed.basmalaRuns, size: font, base: UIColor(c.text), dark: c.dark, marks: Tajweed.basmalaMarks).allowsHitTesting(false) }
        } else { t.foregroundStyle(c.text) }
    }
    private func tokens(_ segs: [MushafData.Seg]) -> [Tok] {
        var prev = -1
        return segs.flatMap { sg -> [Tok] in
            // the words with where each starts in the piece (UTF-16, as the tajweed ranges are counted)
            var ws: [(String, Int)] = [], at = 0
            // tajweed mode: the piece may read with the colour-coded mushaf's own pause marks (tajweed.json «_text»)
            let text = (tajweed ? Tajweed.text(pg, sg.li, sg.si) : nil) ?? sg.text
            for w in text.split(separator: " ", omittingEmptySubsequences: false) {
                if !w.isEmpty { ws.append((String(w), at)) }
                at += w.utf16.count + 1
            }
            let runs = tajweed ? Tajweed.runs(pg, sg.li, sg.si) : []
            var toks = ws.enumerated().map { i, w -> Tok in
                let a = w.1, b = w.1 + w.0.utf16.count
                let mine = runs.compactMap { r -> (Int, Int, String)? in
                    let x = max(r.0, a), y = min(r.1, b); return x < y ? (x - a, y - a, r.2) : nil
                }
                return Tok(g: sg.g, k: i, w: w.0, mark: false, first: false, runs: mine, marks: tajweed ? Tajweed.marks(pg, sg.li, sg.si, w.1) : nil)
            }
            if sg.end { toks.append(Tok(g: sg.g, k: toks.count, w: MushafData.endMark(sg.g), mark: true, first: false)) }
            let start = sg.g != prev; prev = sg.g
            if start, !toks.isEmpty { let t = toks[0]; toks[0] = Tok(g: t.g, k: t.k, w: t.w, mark: t.mark, first: true, runs: t.runs, marks: t.marks) }
            return toks
        }
    }
    private func follow(_ sp: ScrollViewProxy, _ g: Int, delay: Double = 0.05) {
        guard g > 0, MushafData.ayahsOn(pg).contains(g) else { return }   // only the page that has the ayah moves
        // once the mark has moved under the new ayah (next frames)
        DispatchQueue.main.asyncAfter(deadline: .now() + max(delay, 0.12)) { withAnimation(.easeInOut(duration: 0.45)) { sp.scrollTo("hi\(pg)", anchor: UnitPoint(x: 0.5, y: 0.3)) } }
    }
    private func word(_ t: Tok, _ font: CGFloat) -> some View {
        // the ayah being read: gold words on a gold band (as on the site), the band reaching over the gaps between words
        // (the band itself is drawn once per line under the ayah's words — see hiBand — one piece, not a box per word)
        // tajweed: the word with its letters in their colours (the end marks uncoloured)
        // 2.10.193: the coloured word is drawn by UIKit over the plain word (SwiftUI cut a word whose colour began or ended on
        // a mark — «مَٰلِكِ» showed «مَلِ»); the plain word, clear, keeps the measure, so the line and its stretch stay the same
        // 2.10.201: the ayah being read keeps its tajweed colours (its other letters turn gold); the coloured word stays drawn
        // by UIKit whether it is read or not — it was swapped for a plain gold word, so the colours went and the change flashed
        // (a word with the print's box at a pause mark, or marks drawn over it, is a coloured word too)
        let coloured = !t.runs.isEmpty || t.marks != nil
        return Text(t.w)
            .font(.custom(MushafData.font, size: font)).foregroundStyle(coloured ? Color.clear : t.g == hi ? c.gold2 : t.mark ? c.gold : c.text).lineLimit(1).fixedSize()
            .overlay { if coloured { TajweedLabel(text: t.w, runs: t.runs, size: font, base: UIColor(t.g == hi && hi > 0 ? c.gold2 : c.text), dark: c.dark, marks: t.marks).allowsHitTesting(false) } }
            .anchorPreference(key: HiWords.self, value: .bounds) { t.g == hi && hi > 0 ? [$0] : [] }
            .animation(.easeOut(duration: 0.35), value: t.g == hi)
            .contentShape(Rectangle()).onTapGesture { onAyah(t.g) }   // 2.10.195: in full screen too (the menu opens over the pages)
    }
    /// the ayah being read: one gold band under its words on each line, reaching over the gaps between them
    private func hiBand(_ a: [Anchor<CGRect>], _ font: CGFloat) -> some View {
        GeometryReader { p in
            HiBandLine(rows: HiWords.rows(a.map { p[$0] }, font * 0.5), font: font, color: c.gold)
        }
        // the words' places are measured from the left; in a right-to-left page .position counts from the right, so the band
        // was drawn mirrored (under other words of the line) — it is placed left-to-right
        .environment(\.layoutDirection, .leftToRight)
    }
    /// the surah's name in the mushaf's letters between two gold lines that end in small diamonds (as on the website)
    private func title(_ s: Int, _ font: CGFloat) -> some View {
        HStack(spacing: 6) {
            LinearGradient(colors: [c.gold, .clear], startPoint: .leading, endPoint: .trailing).frame(height: 1)
            Diamond().fill(c.gold).frame(width: 6, height: 6)
            // 2.10.195: in the mushaf's own letters, about the ayat's size, muted gold (it was large gold Ruqaa)
            Text(tr("سورة {0}", Quran.surahs[s - 1])).font(.custom(MushafData.font, size: font * CGFloat(size > 1.01 ? min(1, 1.4 / size) : 1))).foregroundStyle(c.gold).lineLimit(1).fixedSize()
                .padding(.horizontal, 3)
            Diamond().fill(c.gold).frame(width: 6, height: 6)
            LinearGradient(colors: [.clear, c.gold], startPoint: .leading, endPoint: .trailing).frame(height: 1)
        }
    }
    /// enlarged pages: the ayat flow and wrap between the titles
    private func groups(_ lines: [MushafData.Line]) -> [MushafData.Line] {
        var out: [MushafData.Line] = [], cur: [MushafData.Seg] = []
        for l in lines { if case .words(let s) = l { cur += s } else { if !cur.isEmpty { out.append(.words(cur)); cur = [] }; out.append(l) } }
        if !cur.isEmpty { out.append(.words(cur)) }
        return out
    }
    /// a printed line's width at size 100
    nonisolated(unsafe) private static var wcache: [String: CGFloat] = [:]
    static func width(_ s: [MushafData.Seg]) -> CGFloat {
        let str = s.map { $0.text + ($0.end ? " " + MushafData.endMark($0.g) : "") }.joined(separator: " ")
        if let w = wcache[str] { return w }
        let f = UIFont(name: MushafData.font, size: 100) ?? .systemFont(ofSize: 100)
        let w = (str as NSString).size(withAttributes: [.font: f]).width
        wcache[str] = w; return w
    }
}

/// Tapping an ayah: carry on the recitation from here, listen, tafsir, copy, share, bookmark.
struct AyahMenu: View {
    let g: Int; let page: Int; let seekMs: Int?
    let onPlay: () -> Void; let onTrack: (Int) -> Void; let onMark: (Int) -> Void
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var tafsir = false
    var body: some View {
        let (s, a) = MushafData.sa(g), text = MushafData.text(g)
        let cite = tr("﴿{0}﴾ [سورة {1}: {2}]", text, Quran.surahs[s - 1], a)
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                SheetHead(title: tr("سورة {0} — الآية {1}", Quran.surahs[s - 1], a.ar))
                Text(orn(text)).font(.custom(MushafData.font, size: 22)).foregroundStyle(c.text).lineSpacing(16).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.horizontal, 20)
                VStack(spacing: 8) {
                    if let ms = seekMs {
                        GoldButton(title: tr("أكمل التلاوة من هنا"), icon: "play") { onTrack(ms) }.frame(maxWidth: .infinity)
                        Chip(text: tr("استمع لهذه الآية بصوت قارئ المصحف"), icon: "play") { onPlay() }
                    } else { GoldButton(title: tr("استمع من هنا"), icon: "play") { onPlay() } }
                    HStack(spacing: 8) {
                        Chip(text: tr("التفسير"), icon: "scroll") { tafsir = true }.frame(maxWidth: .infinity)
                        Chip(text: tr("نسخ"), icon: "copy") { UIPasteboard.general.string = cite; ui.say(tr("نُسخت الآية")) }.frame(maxWidth: .infinity)
                    }
                    HStack(spacing: 8) {
                        Chip(text: tr("مشاركة"), icon: "share") { share(cite) }.frame(maxWidth: .infinity)
                        Chip(text: tr("علامة على الصفحة"), icon: "bookmark") { onMark(page) }.frame(maxWidth: .infinity)
                    }
                }.padding(20)
            }
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .onAppear { UserDefaults.standard.set(g, forKey: "mushafAyah") }
        .bzSheet(isPresented: $tafsir) { TafsirSheet(s: s, a: a, text: text).presentationDetents([.medium, .large]) }
    }
}

/// «انتقل إلى»: a surah, a juz or a page.
struct MushafJump: View {
    let page: Int; let go: (Int) -> Void
    @Environment(\.pal) private var c
    @State private var tab = 0
    @State private var num = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            SheetHead(title: tr("انتقل إلى"))
            Seg(items: [tr("السورة"), tr("الجزء"), tr("الصفحة")], selected: tab) { tab = $0 }.padding(.horizontal, 20)
            switch tab {
            case 0:
                List(0..<114, id: \.self) { i in
                    Button { go(Quran.surahPage[i]) } label: {
                        HStack(spacing: 12) {
                            ZStack { Canvas { ctx, s in ctx.stroke(star8(CGPoint(x: s.width / 2, y: s.height / 2), s.width / 2 - 1), with: .color(c.gold.opacity(0.6)), lineWidth: 1) }; Text((i + 1).ar).font(F.plex(12, .bold)).foregroundStyle(c.gold) }.frame(width: 38, height: 38)
                            Text(tr("سورة {0}", Quran.surahs[i])).font(F.amiri(19)).foregroundStyle(c.text)
                            Spacer(); Text(tr("ص {0}", Quran.surahPage[i].ar)).font(F.plex(13)).foregroundStyle(c.muted)
                        }
                    }.listRowBackground(Color.clear)
                }.listStyle(.plain).scrollContentBackground(.hidden)
            case 1:
                ScrollView {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 8) {
                        ForEach(0..<30, id: \.self) { j in
                            let on = Quran.juzOfPage(page) == j + 1
                            Button { go(Quran.juzPage[j]) } label: {
                                Text((j + 1).ar).font(F.plex(14, .semibold)).foregroundStyle(on ? c.onGold : c.text).frame(maxWidth: .infinity).frame(height: 50)
                                    .background(RoundedRectangle(cornerRadius: 14).fill(on ? c.gold : c.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(c.line))
                            }.buttonStyle(Press())
                        }
                    }.padding(.horizontal, 16)
                }
            default:
                HStack(spacing: 10) {
                    TextField(tr("رقم الصفحة (١–٦٠٤)"), text: Binding(get: { num }, set: { num = String($0.filter(\.isNumber).prefix(3)) })).keyboardType(.numberPad).font(F.plex(15))
                        .padding(12).background(RoundedRectangle(cornerRadius: 18).fill(c.surface.opacity(0.6))).overlay(RoundedRectangle(cornerRadius: 18).stroke(c.line))
                    GoldButton(title: tr("انتقل")) { if let p = Int(num), (1...604).contains(p) { go(p) } }
                }.padding(20)
                Spacer()
            }
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
    }
}

/// «تفسير الصفحة»: every ayah on the page with its tafsir.
struct PageTafsirSheet: View {
    let page: Int
    @EnvironmentObject var repo: Repo
    @Environment(\.pal) private var c
    @AppStorage("tafsirEd") private var ed = L.quran[L.code]?.0 ?? "ar.muyassar"
    @State private var rows: [(Int, Int, String, String)]?
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                SheetHead(title: tr("تفسير الصفحة {0}", page.ar))
                Seg(items: TafsirSheet.editions.map(\.1), selected: TafsirSheet.editions.firstIndex { $0.0 == ed } ?? 0) { ed = TafsirSheet.editions[$0].0 }.padding(.horizontal, 20)
                if let rows {
                    if rows.isEmpty { Text(tr("تعذّر تحميل التفسير الآن.")).font(F.plex(14)).foregroundStyle(c.muted).padding(20) }
                    ForEach(Array(rows.enumerated()), id: \.offset) { _, r in
                        Panel(pad: 14, lattice: false) {
                            Text(orn(r.2)).font(.custom(MushafData.font, size: 19)).foregroundStyle(c.text).lineSpacing(12)
                            Text("\(Wird.surahName(Quran.surahs[r.0 - 1])) \(r.1.ar)").font(F.plex(12.5, .medium)).foregroundStyle(c.gold)
                            Text(r.3).font(!ed.hasPrefix("ar.") ? F.plex(16) : F.amiri(17, bold: false)).foregroundStyle(c.text).lineSpacing(8).padding(.top, 6)
                                .environment(\.layoutDirection, !ed.hasPrefix("ar.") ? (["ur.jalandhry", "fa.khorramdel"].contains(ed) ? .rightToLeft : .leftToRight) : .rightToLeft).frame(maxWidth: .infinity, alignment: .leading)
                        }.padding(.horizontal, 20).padding(.vertical, 5)
                    }
                } else { ProgressView().tint(c.gold).frame(maxWidth: .infinity).padding(40) }
            }.padding(.bottom, 20)
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .task(id: ed) {
            rows = nil
            let gs = MushafData.ayahsOn(page)
            var bySurah: [Int: [Int: String]] = [:]
            for s in Set(gs.map { MushafData.sa($0).0 }) { bySurah[s] = await repo.tafsir(s, edition: ed) }
            rows = gs.map { g in let (s, a) = MushafData.sa(g); return (s, a, MushafData.text(g), bySurah[s]?[a] ?? "") }
        }
    }
}

/// One button with the chosen reciter's photo; it opens a sheet of every reciter.
struct ReciterButton: View {
    let opts: [RecChoice]; let value: String; var label: String? = nil; var title = tr("اختر القارئ")
    /// big: the designer's full-width field (photo, name, «تغيير»), as on Android
    var big = false
    let pick: (String) -> Void
    @Environment(\.pal) private var c
    @State private var open = false
    @State private var q = ""
    @ViewBuilder private func face(_ o: RecChoice?, _ size: CGFloat, ring: Bool = false) -> some View {
        if let o, !o.value.isEmpty { Avatar2(img: o.img, name: o.label, size: size, ring: ring) }
        else { ZStack { Circle().fill(c.surface3); Image(systemName: "person.fill").font(.system(size: size * 0.36)).foregroundStyle(c.muted) }.frame(width: size, height: size) }
    }
    @ViewBuilder private func grid(_ head: String?, _ list: [RecChoice]) -> some View {
        if !list.isEmpty {
            if let head { Text(head).font(F.plex(12.5, .medium)).foregroundStyle(c.faint).padding(.horizontal, 18).padding(.top, 10) }
            // every row filled edge to edge (4 across on a phone, more on a wide screen)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 78), spacing: 6)], spacing: 8) {
                ForEach(list, id: \.value) { o in
                    Button { pick(o.value); open = false } label: {
                        VStack(spacing: 5) {
                            face(o, 58, ring: o.value == value)
                            Text(nm(noSheikh(o.label))).font(F.plex(12, o.value == value ? .bold : .regular)).foregroundStyle(o.value == value ? c.text : c.muted).lineLimit(2).multilineTextAlignment(.center)
                        }.frame(maxWidth: .infinity).padding(.vertical, 4).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
            }.padding(.horizontal, 12)
        }
    }
    var body: some View {
        let cur = opts.first { $0.value == value } ?? opts.first
        Button { open = true } label: {
            HStack(spacing: 8) {
                face(cur, big ? 40 : 30)
                VStack(alignment: .leading, spacing: 0) {
                    if let label { Text(label).font(F.plex(11)).foregroundStyle(c.muted) }
                    Text(big ? nm(cur?.label ?? "") : nm(noSheikh(cur?.label ?? ""))).font(F.plex(14, .semibold)).foregroundStyle(c.text).lineLimit(1)
                }
                if big { Spacer(minLength: 6); Text(tr("تغيير")).font(F.plex(14, .semibold)).foregroundStyle(c.gold) }
                else { SiteIcon(name: "chev-d", size: 16, color: c.muted) }
            }.padding(.leading, 5).padding(.trailing, big ? 14 : 8).padding(.vertical, 4)
            .frame(maxWidth: big ? .infinity : nil, alignment: .leading)
            .background(Capsule().fill(big ? c.surface2 : c.surface.opacity(0.6))).overlay(Capsule().stroke(c.line))
        }.buttonStyle(.plain)
        // tests: the designer's list of reciters open
        .onAppear { if big && ProcessInfo.processInfo.environment["BZ_RECSHEET"] == "1" { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { open = true } } }
        .bzSheet(isPresented: $open) {
            ScrollView {
                VStack(alignment: .leading, spacing: 6) {
                    SheetHead(title: title)
                    if opts.count > 8 { SearchField(text: $q, hint: tr("ابحث باسم القارئ")).padding(.horizontal, 16) }
                    let shown = opts.filter { q.isEmpty || $0.label.contains(q.trimmingCharacters(in: .whitespaces)) || nm($0.label).localizedCaseInsensitiveContains(q.trimmingCharacters(in: .whitespaces)) }
                    // the site's own recitations first, then the other reciters, then «بدون صوت» (as on Android)
                    let site = shown.filter { $0.value.range(of: "^(tkr?|sr):", options: .regularExpression) != nil }
                    let other = shown.filter { !$0.value.isEmpty && $0.value.range(of: "^(tkr?|sr):", options: .regularExpression) == nil }
                    let none = shown.filter { $0.value.isEmpty }
                    grid(other.isEmpty ? nil : tr("من تلاوات الموقع"), site)
                    grid(site.isEmpty ? nil : tr("قرّاء آخرون"), other)
                    grid(nil, none)
                }.padding(.bottom, 20)
            }.background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir).presentationDetents([.medium, .large])
        }
    }
}


/// Marks a page that lights the words with the voice while it is on screen (the player then keeps exact timing).
struct FollowMark: ViewModifier {
    /// a pushed page (not a tab) counts whenever it is shown
    var pushed = false
    @Environment(\.tabActive) private var tabOn
    private var active: Bool { pushed || tabOn }
    @State private var on = false
    private func set(_ v: Bool) { if v != on { on = v; AudioPlayer.shared.follow += v ? 1 : -1 } }
    func body(content: Content) -> some View {
        content.onAppear { set(active) }.onDisappear { set(false) }.onChange(of: active) { set($0) }
    }
}

/// Where the words of the ayah being read are on a line (or on each wrapped line of an enlarged page).
/// the simulator's reading-along test: the band of the ayah being read, in the page's window (top, bottom, window height)
enum MushafDebug {
    static let on = ProcessInfo.processInfo.environment["BZ_MPLAY"] != nil
    nonisolated(unsafe) static var last: [Int: (CGFloat, CGFloat, CGFloat)] = [:]
    static func note(_ pg: Int, _ rs: [CGRect], _ h: CGFloat) { if let t = rs.map({ $0.minY }).min(), let b = rs.map({ $0.maxY }).max() { last[pg] = (t, b, h) } else { last[pg] = nil } }
}
struct HiWords: PreferenceKey {
    static var defaultValue: [Anchor<CGRect>] = []
    static func reduce(value: inout [Anchor<CGRect>], nextValue: () -> [Anchor<CGRect>]) { value += nextValue() }
    /// the words' boxes joined into one box per row
    static func rows(_ rs: [CGRect], _ tol: CGFloat) -> [CGRect] {
        var out: [CGRect] = []
        for r in rs.sorted(by: { $0.midY < $1.midY }) {
            if let i = out.firstIndex(where: { abs($0.midY - r.midY) < tol }) { out[i] = out[i].union(r) } else { out.append(r) }
        }
        return out
    }
}

/// One line's reading band, moved by its own state (2.10.211): on a phone the band jumped from ayah to ayah at once — the
/// animation tied to the words' measured places did not run there (it did in the simulator). On a line where the reading goes
/// on, the band glides to the next ayah's words; where it starts it fades in where it stands, where it ends it fades out.
private struct HiBandLine: View {
    let rows: [CGRect]; let font: CGFloat; let color: Color
    @State private var shown: [CGRect] = []
    @State private var alpha: Double = 0
    var body: some View {
        ZStack {
            ForEach(Array(shown.enumerated()), id: \.offset) { _, r in
                // a soft wash hugging the words (2.10.195)
                RoundedRectangle(cornerRadius: font * 0.34).fill(color.opacity(0.13))
                    .frame(width: r.width + font * 0.26, height: min(r.height * 0.7, font * 1.25)).position(x: r.midX, y: r.midY + r.height * 0.05)
            }
        }
        .opacity(alpha)
        .allowsHitTesting(false)
        .onAppear { shown = rows; alpha = rows.isEmpty ? 0 : 1 }
        .onChange(of: rows) { new in
            if new.isEmpty {
                withAnimation(.easeOut(duration: 0.32)) { alpha = 0 }
            } else if alpha < 0.05 || shown.isEmpty || shown.count != new.count {
                var t = Transaction(); t.disablesAnimations = true
                if alpha < 0.05 || shown.isEmpty { withTransaction(t) { shown = new } } else { withAnimation(.easeInOut(duration: 0.36)) { shown = new } }
                withAnimation(.easeOut(duration: 0.32)) { alpha = 1 }
            } else {
                withAnimation(.easeInOut(duration: 0.36)) { shown = new; alpha = 1 }
            }
        }
    }
}
