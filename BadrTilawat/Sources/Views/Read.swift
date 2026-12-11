import SwiftUI
import UIKit

/// One recitation the reader can follow: one of the site's analysed recitations, or a whole-surah reciter.
struct RSrc: Hashable { let kind: String, id: String, label: String; var from = 0, to = 0; var name = "", title = "", img = "" }

extension Repo {
    func readSources(_ sn: Int) -> [RSrc] {
        guard let d = data else { return [] }
        var out: [RSrc] = []
        for (id, v) in d.readableTracks.sorted(by: { $0.key < $1.key }) where v.count >= 3 && v[0] == sn {
            guard let t = track(id) else { continue }
            let r = reciter(t.reciterId)
            out.append(RSrc(kind: "track", id: id, label: "\(r?.name ?? "") — \(t.title)", from: v[1], to: v[2], name: r?.name ?? "", title: t.title, img: t.image.isEmpty ? (r?.image ?? "") : t.image))
        }
        for r in d.surahReciters where (d.readableSr[r.id] ?? []).contains(sn) {
            out.append(RSrc(kind: "sr", id: r.id, label: r.name, name: r.name, title: tr("المصحف المرتّل"), img: quranRec(r.id).map { quranImage($0) } ?? ""))
        }
        return out
    }
    func readSurahs() -> [Int] {
        guard let d = data else { return [] }
        return Array(Set(d.readableTracks.values.filter { $0.count >= 3 }.map { $0[0] } + d.readableSr.values.flatMap { $0 })).sorted()
    }
}
func rangeText(_ a: Int, _ b: Int) -> String { a == b ? tr("الآية {0}", a.ar) : tr("الآيات {0} – {1}", a.ar, b.ar) }
func noSheikh(_ n: String) -> String { n.replacingOccurrences(of: "^\\s*الشيخ\\s+", with: "", options: .regularExpression) }

/// A menu shown as a small labelled field.
struct OptMenu<V: Hashable>: View {
    let label: String; let value: V; let opts: [(V, String)]; let pick: (V) -> Void
    @Environment(\.pal) private var c
    var body: some View {
        Menu { ForEach(opts, id: \.0) { o in Button { pick(o.0) } label: { if o.0 == value { Label(o.1, systemImage: "checkmark") } else { Text(o.1) } } } } label: {
            HStack(spacing: 6) {
                if !label.isEmpty { Text(label).font(F.plex(11.5)).foregroundStyle(c.muted) }
                Text(opts.first { $0.0 == value }?.1 ?? "").font(F.plex(13, .medium)).foregroundStyle(c.text).lineLimit(1)
                Ico(name: "chevron.down", size: 12.0).foregroundStyle(c.gold)
            }.padding(.horizontal, 11).padding(.vertical, 7).background(Capsule().fill(c.surface.opacity(0.7))).overlay(Capsule().stroke(c.line))
        }
    }
}

/// Index of «اقرأ واستمع واحفظ»: continue, the site's analysed recitations (filtered by reciter), and the recited mushaf.
struct ReadIndexView: View {
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @EnvironmentObject var player: AudioPlayer
    @Environment(\.pal) private var c
    @State private var who = ""
    @State private var rec = ""
    @State private var q = ""
    var body: some View {
        let d = repo.data
        let own: [(String, Track, Int, Int, Int)] = (d?.readableTracks ?? [:]).compactMap { id, v in v.count >= 3 ? repo.track(id).map { (id, $0, v[0], v[1], v[2]) } : nil }.sorted { $0.1.stamp > $1.1.stamp }   // 11 Dec: the newest first (by surah it began with old ones)
        var cnt: [String: Int] = [:]; own.forEach { cnt[$0.1.reciterId, default: 0] += 1 }
        let whos = cnt.sorted { $0.value > $1.value }.compactMap { repo.reciter($0.key) }
        let shown = own.filter { who.isEmpty || $0.1.reciterId == who }
        let srs = (d?.surahReciters ?? []).map { ($0, d?.readableSr[$0.id] ?? []) }.filter { !$0.1.isEmpty }
        let cur = srs.first { $0.0.id == rec } ?? srs.first
        let last = Store.shared.str("readLast")
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                if last.contains("|") {
                    let p = (last.components(separatedBy: "|") + ["", "", ""])
                    Button { if let r = Route.readPath(p[0]) { ui.path.append(r) } } label: {
                        HStack(spacing: 12) {
                            Ico(name: "play.circle.fill", size: 38.4).foregroundStyle(c.onGold)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(tr("تابع من حيث توقفت")).font(F.plex(12, .medium)); Text(p[1]).font(F.plex(15, .bold)); Text(p[2]).font(F.plex(12)).opacity(0.8).lineLimit(1)
                            }.foregroundStyle(c.onGold)
                            Spacer(); Ico(name: "chevron.left", size: 20).foregroundStyle(c.onGold)
                        }.padding(16).background(RoundedRectangle(cornerRadius: 20).fill(c.goldGradient))
                    }.buttonStyle(Press()).padding(.horizontal, 16)
                }
                if !own.isEmpty {
                    head(tr("أحدث التلاوات"), tr("{0} تلاوة تضيء كلمةً كلمة مع الصوت", own.count.ar))
                    if whos.count > 1 {
                        ScrollViewReader { sp in
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 0) {
                                    Color.clear.frame(width: 0, height: 1).id("whoStart")
                                    HStack(spacing: 10) {
                                        avatarChip(nil, tr("الكل"), who.isEmpty) { who = "" }
                                        ForEach(whos) { r in avatarChip(r.image, nm(noSheikh(r.name)), who == r.id) { who = r.id } }
                                    }.padding(.horizontal, 16)
                                }
                            }
                            // opens at its start («الكل»), as on Android — also once the list has loaded
                            .onAppear { DispatchQueue.main.async { sp.scrollTo("whoStart") } }
                            .onChange(of: whos.count) { _ in DispatchQueue.main.async { sp.scrollTo("whoStart") } }
                        }
                    }
                    ScrollViewReader { sp in
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 0) {
                                Color.clear.frame(width: 0, height: 1).id("ownStart")
                                HStack(alignment: .top, spacing: 14) {
                                    ForEach(shown, id: \.0) { x in card(x.1, x.2, x.3, x.4, player.current?.id == x.1.id) { ui.path.append(.read("track", x.0)) } }
                                }.padding(.horizontal, 16)
                            }
                        }
                        // opens at the newest recitation, and again when another reciter is picked
                        .onAppear { DispatchQueue.main.async { sp.scrollTo("ownStart") } }
                        .onChange(of: who) { _ in DispatchQueue.main.async { withAnimation(.easeOut(duration: 0.25)) { sp.scrollTo("ownStart") } } }
                        .onChange(of: shown.count) { _ in DispatchQueue.main.async { sp.scrollTo("ownStart") } }
                    }
                }
                if let cur {
                    head(tr("المصحف المرتّل"), tr("{0} — {1} سورة", noSheikh(cur.0.name), cur.1.count.ar))
                    if srs.count > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(srs, id: \.0.id) { r, l in
                                    let on = r.id == cur.0.id
                                    Button { rec = r.id } label: {
                                        VStack(alignment: .leading, spacing: 1) { Text(nm(noSheikh(r.name))).font(F.plex(13, .semibold)).foregroundStyle(c.text).lineLimit(1); Text(l.count >= 114 ? tr("المصحف كاملًا") : tr("{0} سورة", l.count.ar)).font(F.plex(11)).foregroundStyle(c.muted) }
                                            .padding(.horizontal, 14).padding(.vertical, 8).background(RoundedRectangle(cornerRadius: 16).fill(on ? c.gold.opacity(0.12) : c.surface)).overlay(RoundedRectangle(cornerRadius: 16).stroke(on ? c.gold : c.lineSoft))
                                    }.buttonStyle(.plain)
                                }
                            }.padding(.horizontal, 16)
                        }
                    }
                    SearchField(text: $q, hint: tr("ابحث باسم السورة أو رقمها")).padding(.horizontal, 16)
                    let lastSn: Int? = {
                        let p = last.components(separatedBy: "|").first ?? ""
                        guard p.hasSuffix("/" + cur.0.id), let n = Int(p.components(separatedBy: "/").dropFirst().first ?? "") else { return nil }
                        return n
                    }()
                    let list = cur.1.filter { q.isEmpty || QuranMeta.norm(Quran.surahs[$0 - 1]).contains(QuranMeta.norm(q)) || "\($0)" == q.trimmingCharacters(in: .whitespaces) }
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                        ForEach(list, id: \.self) { sn in
                            Button { ui.path.append(.read("\(sn)", cur.0.id)) } label: {
                                VStack(spacing: 1) {
                                    Text(sn.ar).font(F.plex(11.5)).foregroundStyle(sn == lastSn ? c.gold : c.faint)
                                    Text(Quran.surahs[sn - 1]).font(F.amiri(18)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.7)
                                    Text(tr("{0} آية", Quran.ayahs[sn - 1].ar)).font(F.plex(11)).foregroundStyle(c.muted)
                                }.frame(maxWidth: .infinity).padding(.vertical, 9).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(sn == lastSn ? c.gold : c.lineSoft))
                            }.buttonStyle(Press())
                        }
                    }.padding(.horizontal, 16)
                }
                if own.isEmpty && cur == nil { Empty(text: tr("لا توجد تلاوات جاهزة للمتابعة بعد."), icon: "waveform") }
            }.padding(.vertical, 12).padding(.bottom, 20)
        }
        .navigationTitle(tr("اقرأ واستمع واحفظ")).navigationBarTitleDisplayMode(.inline)
    }
    private func head(_ t: String, _ k: String) -> some View {
        VStack(alignment: .leading, spacing: 2) { Text(t).font(F.amiri(22)).foregroundStyle(c.text); Text(k).font(F.plex(12)).foregroundStyle(c.gold) }.padding(.horizontal, 16).padding(.top, 6)
    }
    private func avatarChip(_ img: String?, _ name: String, _ on: Bool, _ a: @escaping () -> Void) -> some View {
        Button(action: a) {
            VStack(spacing: 5) {
                ZStack { if let img { RemoteImage(raw: img) } else { c.surface3; Ico(name: "person.3.fill", size: 20).foregroundStyle(c.text) } }
                    .frame(width: 56, height: 56).clipShape(Circle()).overlay(Circle().stroke(on ? c.gold : c.lineSoft, lineWidth: on ? 2 : 1))
                Text(name).font(F.plex(12, on ? .bold : .regular)).foregroundStyle(on ? c.text : c.muted).lineLimit(2).multilineTextAlignment(.center).frame(width: 70)
            }
        }.buttonStyle(.plain)
    }
    private func card(_ t: Track, _ sn: Int, _ a: Int, _ b: Int, _ cur: Bool, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            VStack(alignment: .leading, spacing: 4) {
                ZStack(alignment: .bottom) {
                    RemoteImage(raw: t.image.isEmpty ? repo.reciter(t.reciterId)?.image : t.image)
                    LinearGradient(colors: [.clear, Color.black.opacity(0.15), Color.black.opacity(0.9)], startPoint: .top, endPoint: .bottom)
                    HStack(alignment: .bottom) {
                        VStack(alignment: .leading, spacing: 1) { Text(rangeText(a, b)).font(F.plex(11.5, .semibold)).foregroundStyle(.white.opacity(0.8)); Text(tr("سورة {0}", Quran.surahs[sn - 1])).font(F.amiri(18)).foregroundStyle(.white).lineLimit(2) }
                        Spacer(minLength: 4)
                        Ico(name: "play.fill", size: 15.6).foregroundStyle(c.onGold).frame(width: 34, height: 34).background(Circle().fill(c.gold))
                    }.padding(10)
                }.frame(width: 150, height: 180).clipShape(RoundedRectangle(cornerRadius: 18)).overlay(RoundedRectangle(cornerRadius: 18).stroke(cur ? c.gold : .clear, lineWidth: 2))
                Text(repo.reciter(t.reciterId)?.shown ?? "").font(F.plex(13, .semibold)).foregroundStyle(c.text).lineLimit(1).frame(width: 150, alignment: .leading)
            }
        }.buttonStyle(Press())
    }
}

extension Route {
    /// "read/track/<id>" or "read/<surah>/<reciter>"
    static func readPath(_ p: String) -> Route? {
        let x = p.components(separatedBy: "/"); guard x.count >= 3, x[0] == "read" else { return nil }
        return .read(x[1], x.dropFirst(2).joined(separator: "/"))
    }
}

/// One ayah of the reader: its time span, words and the start time of each word.
struct RItem { let n: Int, st: Int, en: Int; let toks: [String]; let wt: [Int]?; let w0: Int }

/// Start time of each displayed word from the model's word timings (same as the site's wordStarts).
/// 11 Dec: a pause sign standing alone («ۖ», «ۗ»…) goes with the word before it: alone it has nothing to sit on, and
/// showed as a wide gap between two words
func joinMarks(_ toks: [String]) -> [String] {
    var out: [String] = []
    for t in toks {
        let letters = t.unicodeScalars.contains { (0x621...0x64A).contains($0.value) || $0.value == 0x671 || (0x6A9...0x6D3).contains($0.value) }
        if !letters, let last = out.last { out[out.count - 1] = last + t } else { out.append(t) }
    }
    return out
}
func readWordStarts(_ toks: [String], _ wt: [[Int]]) -> [Int]? {
    if wt.isEmpty { return nil }
    func nLet(_ t: String) -> Int { t.unicodeScalars.filter { (0x621...0x63A).contains($0.value) || (0x641...0x64A).contains($0.value) || $0.value == 0x671 }.count }
    let total = max(1, toks.reduce(0) { $0 + nLet($1) })
    var acc = 0; var prev: Int?
    return toks.map { t in
        let f = Double(acc) / Double(total) * 1000; acc += nLet(t)
        if nLet(t) == 0, let p = prev { return p }
        var k = 0; while k + 1 < wt.count && Double(wt[k + 1][0]) <= f + 8 { k += 1 }
        var ms = Double(wt[k][1])
        if k + 1 < wt.count && f > Double(wt[k][0]) {
            let f0 = Double(wt[k][0]), m0 = Double(wt[k][1]), f1 = Double(wt[k + 1][0]), m1 = Double(wt[k + 1][1])
            ms = m0 + (m1 - m0) * min(1, (f - f0) / max(1, f1 - f0))
        }
        let v = Int(ms - 60); prev = v; return v
    }
}

/// «اقرأ واستمع واحفظ»: the ayahs light up word by word with the recitation; memorisation mode repeats and hides words.
/// The recitation plays in the app's player, so it goes on when the page is left.
struct ReadView: View {
    let a: String, b: String
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @EnvironmentObject var player: AudioPlayer
    @Environment(\.pal) private var c
    @State private var items: [RItem]?
    @State private var failed = false
    @State private var pos = -1
    @State private var size: CGFloat = CGFloat(Double(ProcessInfo.processInfo.environment["BZ_RSIZE"] ?? "") ?? 1)   // (tests: BZ_RSIZE)
    // 11 Dec: no word-by-word following — the ayah is followed as in the mushaf (the word times exist for few recitations,
    // and «تتبّع الكلمة» did nothing on the others)
    private let words = false
    @AppStorage("readFollow") private var follow = true
    // «التجويد»: the same switch as the mushaf's; each ayah's colours worked out away from the screen
    @AppStorage("tajweed") private var tajweed = false
    @State private var tjRules: [[String?]?]? = nil
    @State private var hifz = false
    @State private var hifzOpen = Store.shared.str("readHifzOpen").isEmpty || Store.shared.str("readHifzOpen") == "1"
    @State private var from = 1
    @State private var to = 5
    @AppStorage("readRepA") private var repA = 3
    @AppStorage("readRepR") private var repR = 0
    @State private var hide = "none"
    @State private var rep = 0
    @State private var round = 0
    @State private var hcur = -1
    @State private var peek = Set<Int>()
    @State private var lastUser = Date.distantPast
    @State private var logged = -1
    @State private var whoOpen = false
    @State private var scrollTo: Int?

    private var sn: Int { a == "track" ? (repo.data?.readableTracks[b]?.first ?? 0) : (Int(a) ?? 0) }
    private var src: RSrc? {
        let all = repo.readSources(sn)
        return a == "track" ? all.first { $0.kind == "track" && $0.id == b } : (all.first { $0.kind == "sr" && $0.id == b } ?? all.first)
    }
    private var tid: String { guard let s = src else { return "" }; return s.kind == "track" ? (Repo.partBase(s.id) ?? s.id) : "quran-\(s.id)-\(sn)" }
    private var track: Track? { repo.track(tid) }
    private var mine: Bool { player.current?.id == tid && !tid.isEmpty }
    private var playing: Bool { mine && player.playing }
    private var path: String { guard let s = src else { return "" }; return s.kind == "track" ? "read/track/\(s.id)" : "read/\(sn)/\(s.id)" }

    /// The part of the same recording heard at [sec] («<id>» its first surah, «<id>__s<N>» the others), or the next one after
    /// [end] going forward; nil when there is none (or it is the one shown).
    @MainActor static func nextPart(_ base: String, _ shown: String, _ sn: Int, _ sec: Double, _ end: Double, _ forward: Bool) -> String? {
        guard let rt = Repo.shared.data?.readableTracks else { return nil }
        func key(_ surah: Int) -> String? { rt[base]?.first == surah ? base : (rt["\(base)__s\(surah)"] != nil ? "\(base)__s\(surah)" : nil) }
        let chs = Chapters.shared.id == base ? Chapters.shared.list.filter { $0.surah != 1 && key($0.surah) != nil } : []
        if !chs.isEmpty {
            let here = chs.last { sec >= $0.at - 0.3 && sec <= $0.end + 1.0 }
            let pick = here ?? (forward ? chs.filter { $0.at >= end - 0.5 }.min { $0.at < $1.at } : nil)
            guard let p = pick, let k = key(p.surah), k != shown else { return nil }
            return k
        }
        guard forward else { return nil }
        let parts = rt.filter { (Repo.partBase($0.key) ?? $0.key) == base && !$0.value.isEmpty && $0.key != shown && $0.value[0] > sn }
        return parts.min { $0.value[0] < $1.value[0] }?.key
    }

    var body: some View {
        if let src, sn > 0 { content(src).modifier(FollowMark(pushed: true)) }
        else { Empty(text: tr("تعذّر العثور على هذه التلاوة."), icon: "waveform").navigationTitle(tr("اقرأ واستمع واحفظ")) }
    }

    private static func stored(_ k: String, _ d: Int) -> Int { UserDefaults.standard.object(forKey: k) == nil ? d : UserDefaults.standard.integer(forKey: k) }
    private func rangeIdx() -> (Int, Int) {
        guard let l = items else { return (0, 0) }
        var x = l.firstIndex { $0.n == from } ?? 0, y = l.firstIndex { $0.n == to } ?? 0
        if y < x { swap(&x, &y) }; return (x, y)
    }
    private func seekAyah(_ i: Int, play: Bool = false) {
        guard let it = items?[safe: i], let t = track else { return }
        let at = Double(max(0, it.st)) / 1000
        if player.current?.id == tid { player.seek(at); if play && !player.playing { player.toggle() } }
        else if play { player.play(t, in: [t], startAt: at) }
        hcur = i; pos = Int(at * 1000)
    }
    /// the ayah heard now: marked when its voice starts (its first word), not in the pause before it
    private var idx: Int { idxAt(pos) }
    private func idxAt(_ pos: Int) -> Int {
        guard let l = items, pos >= 0 else { return -1 }
        var k = -1
        for j in l.indices {
            let x = l[j]; let go = max(x.st, x.w0 > 0 ? x.w0 - 250 : 0, j > 0 ? l[j - 1].en - 250 : 0)
            if go <= pos + 120 { k = j } else if x.st > pos + 120 { break }
        }
        return k < 0 && !l.isEmpty ? 0 : k
    }
    private func wcur(_ i: Int) -> Int {
        wcurAt(i, pos)
    }
    private func rawWord(_ i: Int, _ pos: Int) -> Int {
        guard let w = items?[safe: i]?.wt else { return -1 }
        var k = -1; for j in w.indices where pos >= w[j] { k = j }; return k
    }
    private func wcurAt(_ i: Int, _ pos: Int) -> Int {
        guard words, let w = items?[safe: i]?.wt else { return -1 }
        var k = -1; for j in w.indices where pos >= w[j] { k = j }; return k
    }
    /// The word the sheikh has reached, for «إخفاء حتى تُقرأ»: by the word times when the recitation has them, else spread
    /// over the ayah by the words' lengths — never the whole ayah at once, and whether or not «تتبّع الكلمة» is on.
    private func revealAt(_ i: Int, _ p: Int) -> Int {
        guard let it = items?[safe: i] else { return -1 }
        if let w = it.wt { var k = -1; for j in w.indices where p >= w[j] { k = j }; return k }
        if p < it.st || it.en <= it.st { return -1 }
        let f = Double(p - it.st) / Double(it.en - it.st); let lens = it.toks.map { max(1, $0.count) }; let all = Double(lens.reduce(0, +))
        var acc = 0.0
        for (j, l) in lens.enumerated() { if f * all < acc + Double(l) * 0.35 { return j - 1 }; acc += Double(l) }
        return it.toks.count - 1
    }
    private func hidden(_ i: Int, _ k: Int, _ cur: Int, _ wc: Int) -> Bool {
        // the words are hidden only in memorizing mode: leaving it shows the whole text again
        guard hifz else { return false }
        switch hide {
        case "first": return k > 0
        case "all": return !peek.contains(i << 20 | k)
        case "until": return i > cur || (i == cur && k > revealAt(cur, pos))
        case "grow": return (k * 7 + i * 3) % max(1, repA) < rep
        default: return false
        }
    }
    private func playPause() {
        guard let t = track, let src else { return }
        if playing { player.pause(); return }
        let (x, y) = rangeIdx()
        if hifz && (hcur < 0 || !(x...y).contains(hcur)) { seekAyah(x, play: true) }
        else if mine { player.toggle() }
        else if src.kind == "track" && src.id != tid { seekAyah(0, play: true) }
        else { player.play(t, in: [t], startAt: 0) }
    }

    private func load(_ src: RSrc) async {
        items = nil; failed = false
        var ay: [[Int]] = [], ws: [[[Int]]] = []
        if src.kind == "track" { if let tm = await repo.trackTimes(src.id) { ay = tm.ayahs; ws = tm.words } }
        else if let tm = await repo.ayahTimes("sr:\(src.id)", sn) { ay = tm.ayahs; ws = tm.words }
        guard !ay.isEmpty, let text = await repo.surahText(sn), track != nil else { failed = true; return }
        let l: [RItem] = ay.enumerated().compactMap { i, v in
            guard v.count >= 3, v[0] >= 1, v[0] <= text.count else { return nil }
            let toks = joinMarks(ayahClean(sn, v[0], text[v[0] - 1]).split(whereSeparator: { $0.isWhitespace }).map(String.init))
            let w = ws[safe: i] ?? []
            return RItem(n: v[0], st: v[1], en: v[2], toks: toks, wt: readWordStarts(toks, w), w0: w.first?[safe: 1] ?? 0)
        }
        if l.isEmpty { failed = true; return }
        items = l; from = l[0].n; to = l[min(l.count - 1, 4)].n
    }

    private func content(_ src: RSrc) -> some View {
        let cur = idx, wc = wcur(cur)
        return VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 8) {
                Text(tr("سورة {0}", Quran.surahs[sn - 1])).font(F.amiri(28)).foregroundStyle(c.text)
                HStack(spacing: 8) {
                    Button { whoOpen = true } label: {
                        HStack(spacing: 8) {
                            RemoteImage(raw: src.img).frame(width: 32, height: 32).clipShape(Circle())
                            VStack(alignment: .leading, spacing: 0) {
                                Text(nm(noSheikh(src.name))).font(F.plex(13, .semibold)).foregroundStyle(c.text).lineLimit(1)
                                Text(src.kind == "track" ? rangeText(src.from, src.to) : tr("المصحف المرتّل")).font(F.plex(11)).foregroundStyle(c.muted).lineLimit(1)
                            }
                            Ico(name: "chevron.down", size: 13.2).foregroundStyle(c.muted)
                        }.padding(.leading, 5).padding(.trailing, 10).padding(.vertical, 4).background(Capsule().fill(c.surface.opacity(0.6))).overlay(Capsule().stroke(c.line))
                    }.buttonStyle(.plain)
                    OptMenu(label: "", value: sn, opts: repo.readSurahs().map { ($0, "\($0.ar) \(Quran.surahs[$0 - 1])") }) { s in if s != sn { ui.path.removeLast(); ui.path.append(.read("\(s)", "")) } }
                }
                FlowLayout(spacing: 6) {
                    Pill(title: playing ? tr("إيقاف") : tr("استمع"), on: true) { playPause() }
                    Pill(title: tr("تمرير تلقائي"), on: follow) { follow.toggle() }
                    Pill(title: tr("وضع الحفظ"), on: hifz) { hifz.toggle(); rep = 0; round = 0 }
                    Pill(title: tr("التجويد"), on: tajweed) { tajweed.toggle() }
                    Pill(title: tr("أ−"), on: false) { size = max(0.7, size - 0.1) }
                    Pill(title: tr("أ+"), on: false) { size = min(1.8, size + 0.1) }
                }
                if tajweed { TajweedLegend().padding(.top, 2) }
                if hifz, let its = items {
                    let ns = its.map { ($0.n, $0.n.ar) }
                    let (x0, y0) = rangeIdx()
                    let now: String? = { if let it = its[safe: hcur], (x0...y0).contains(hcur) { return tr("الآية {0} — التكرار {1} من {2}", it.n.ar, (rep + 1).ar, repA.ar) }; return nil }()
                    // the memorizing options fold to one line (the ayahs get the screen); remembered for the next time
                    let fold = Button { withAnimation(.easeOut(duration: 0.2)) { hifzOpen.toggle() }; Store.shared.set("readHifzOpen", hifzOpen ? "1" : "0") } label: {
                        Image(systemName: hifzOpen ? "chevron.up" : "chevron.down").font(.system(size: 12, weight: .bold)).foregroundStyle(c.gold).frame(width: 30, height: 30).background(Circle().fill(c.surface3))
                    }.buttonStyle(.plain).accessibilityLabel(hifzOpen ? tr("طيّ خيارات الحفظ") : tr("فتح خيارات الحفظ"))
                    VStack(alignment: .leading, spacing: 6) {
                        if !hifzOpen {
                            HStack(spacing: 8) {
                                Text(tr("من {0} إلى {1}", from.ar, to.ar) + " · " + (repA == 1 ? tr("مرة") : tr("{0} مرات", repA.ar))).font(F.plex(12.5)).foregroundStyle(c.text).lineLimit(1)
                                if let now { Text(now).font(F.plex(12.5)).foregroundStyle(c.gold).lineLimit(1) }
                                Spacer(minLength: 0)
                                fold
                            }.contentShape(Rectangle()).onTapGesture { withAnimation(.easeOut(duration: 0.2)) { hifzOpen = true }; Store.shared.set("readHifzOpen", "1") }
                        } else {
                        HStack(alignment: .top, spacing: 6) {
                        FlowLayout(spacing: 6) {
                            OptMenu(label: tr("من"), value: from, opts: ns) { from = $0; rep = 0; round = 0 }
                            OptMenu(label: tr("إلى"), value: to, opts: ns) { to = $0; rep = 0; round = 0 }
                            OptMenu(label: tr("تكرار كل آية"), value: repA, opts: [(1, tr("مرة")), (2, tr("مرتين")), (3, tr("٣ مرات")), (5, tr("٥ مرات")), (10, tr("١٠ مرات"))]) { repA = $0; rep = 0 }
                            OptMenu(label: tr("تكرار المقطع"), value: repR, opts: [(1, tr("مرة")), (2, tr("مرتين")), (3, tr("٣ مرات")), (0, tr("بلا توقف"))]) { repR = $0; round = 0 }
                            OptMenu(label: tr("إخفاء الكلمات"), value: hide, opts: [("none", tr("إظهار الكل")), ("until", tr("إخفاء حتى تُقرأ")), ("first", tr("أول كلمة فقط")), ("all", tr("إخفاء الكل (المس للإظهار)")), ("grow", tr("إخفاء يزيد مع كل تكرار"))]) { hide = $0; peek = [] }
                        }
                        Spacer(minLength: 0)
                        fold
                        }
                        let (x, y) = rangeIdx()
                        if let it = its[safe: hcur], (x...y).contains(hcur) {
                            Text(tr("الآية {0} — التكرار {1} من {2}", it.n.ar, (rep + 1).ar, repA.ar) + (repR != 1 ? tr(" · الجولة {0}{1}", (round + 1).ar, repR != 0 ? " من \(repR.ar)" : "") : "")).font(F.plex(12.5, .medium)).foregroundStyle(c.gold)
                        }
                        }
                    }.padding(10).frame(maxWidth: .infinity, alignment: .leading).background(RoundedRectangle(cornerRadius: 16).fill(c.surface2))
                }
            }.padding(.horizontal, 14).padding(.vertical, 6)
            ZStack {
                if let its = items {
                    ReadText(items: its, sn: sn, cur: cur, wcur: wc, words: words, size: size, scrollTo: follow && playing && Date().timeIntervalSince(lastUser) > 4 ? cur : nil,
                             hidden: { i, k in hidden(i, k, cur, wc) }, pal: c, tj: tajweed ? tjRules : nil,
                             onTap: { i, k in
                                 if hide == "all" && k >= 0 { let key = i << 20 | k; if peek.contains(key) { peek.remove(key) } else { peek.insert(key) }; return }
                                 rep = 0; seekAyah(i, play: true)
                             }, onUser: { lastUser = Date() })
                } else if failed { Text(tr("تعذّر تحميل التلاوة الآن. حاول مرة أخرى.")).font(F.plex(14)).foregroundStyle(c.muted) }
                else { ProgressView().tint(c.gold) }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .navigationTitle(tr("اقرأ واستمع واحفظ")).navigationBarTitleDisplayMode(.inline)
        .task(id: "\(tajweed)|\(items?.count ?? -1)|\(items?.first?.n ?? 0)|\(sn)") {
            guard tajweed, let its = items else { tjRules = nil; return }
            let s0 = sn
            tjRules = await Task.detached { its.map { ReadTajweed.rules(s0, $0.n, $0.toks.joined(separator: " ")) } }.value
        }
        .task(id: src) {
            await load(src)
            // the simulator's screenshots (BZ_HIFZ=until …): memorizing mode on with that hiding, playing from the first ayah
            if RootView.shot != nil, let h = ProcessInfo.processInfo.environment["BZ_HIFZ"], !h.isEmpty, items != nil {
                hifz = true; hide = h; hifzOpen = false
                try? await Task.sleep(nanoseconds: 1_500_000_000); if !playing { playPause() }
            }
        }
        .task(id: tid) {
            while !Task.isCancelled {
                let m = player.current?.id == tid
                let pl = m && player.playing
                let np = m ? Int(player.currentTime * 1000) : -1
                // the screen redraws only when the lit ayah or word changes (not 25 times a second)
                let ni = idxAt(np), oi = idxAt(pos)
                // the word reached, whatever «تتبّع الكلمة» says (this loop holds an older copy of that switch),
                // and «إخفاء حتى تُقرأ» moving word by word even with no word times
                let wMoved = rawWord(ni, np) != rawWord(oi, pos) || (hifz && hide == "until" && revealAt(ni, np) != revealAt(oi, pos))
                if ni != oi || wMoved || (np < 0) != (pos < 0) { pos = np }
                // 11 Dec: a recording with several surahs (al-Hashr, then at-Taghabun…): when the voice goes past this part's
                // last ayah (or back before its first), the screen goes on to the part being heard — the audio untouched (as Android)
                // in memorizing mode too, forward (the voice more than a second past the part's last ayah: the next surah)
                if src.kind == "track", m, np >= 0, let l = items, !l.isEmpty {
                    let forward = np > l[l.count - 1].en + 1000, back = !hifz && np < l[0].st - 1500
                    if forward || back, let k = Self.nextPart(tid, src.id, sn, Double(np) / 1000, Double(l[l.count - 1].en) / 1000, forward) {
                        if !ui.path.isEmpty { ui.path.removeLast() }; ui.path.append(.read("track", k)); return
                    }
                }
                if pl && hifz, let l = items, hcur >= 0 {
                    let pos = np
                    let (x, y) = rangeIdx()
                    // the listener moved the bar (or the lock screen) himself: follow him, never pull him back to the ayah
                    // being repeated (it jumped back to it from wherever he went)
                    let st0 = l[hcur].st, en0 = hcur + 1 < l.count ? max(l[hcur].en, l[hcur + 1].st) : l[hcur].en
                    if pos >= 0 && (pos < st0 - 1500 || pos > en0 + 2500) { hcur = idxAt(pos); rep = 0 }
                    else if (x...y).contains(hcur) {
                        let it = l[hcur]; let nextSt = hcur + 1 < l.count ? l[hcur + 1].st : Int.max
                        if pos >= min(it.en, nextSt == Int.max ? Int.max : nextSt + 150) {
                            // the counts as chosen now: this loop began with an older copy of the view, whose @AppStorage
                            // kept the old numbers (one time chosen, still three repeats)
                            let ra = Self.stored("readRepA", 3), rr = Self.stored("readRepR", 0)
                            if rep + 1 < max(1, ra) { rep += 1; seekAyah(hcur) }
                            else if hcur < y { rep = 0; seekAyah(hcur + 1) }
                            else { rep = 0; round += 1; if rr != 0 && round >= rr { player.pause(); round = 0 }; seekAyah(x) }
                        }
                    }
                }
                try? await Task.sleep(nanoseconds: pl ? 40_000_000 : 250_000_000)
            }
        }
        .onChange(of: cur) { i in
            guard let it = items?[safe: i] else { return }
            if mine { player.nowLabel = (tid, tr("سورة {0} · الآية {1}", Quran.surahs[sn - 1], it.n.ar)) }
            if playing && i != logged {
                logged = i
                Store.shared.set("readLast", tr("{0}|سورة {1} — الآية {2}|{3}", path, Quran.surahs[sn - 1], it.n.ar, src.name.isEmpty ? src.label : src.name))
                repo.event("ayah", ["s": "\(sn)", "a": "\(it.n)"])
            }
        }
        .onDisappear { if player.nowLabel?.0 == tid { player.nowLabel = nil } }
        .bzSheet(isPresented: $whoOpen) {
            MenuSheet(title: tr("اختر التلاوة")) {
                ForEach(repo.readSources(sn), id: \.self) { x in
                    let on = x.kind == src.kind && x.id == src.id
                    Button {
                        whoOpen = false
                        if !on { ui.path.removeLast(); ui.path.append(x.kind == "track" ? .read("track", x.id) : .read("\(sn)", x.id)) }
                    } label: {
                        HStack(spacing: 12) {
                            RemoteImage(raw: x.img).frame(width: 46, height: 46).clipShape(Circle())
                            VStack(alignment: .leading, spacing: 2) {
                                Text(nm(x.name)).font(F.plex(14.5, .bold)).foregroundStyle(c.text).lineLimit(1)
                                Text(x.kind == "track" ? "\(x.title) · \(rangeText(x.from, x.to))" : tr("المصحف المرتّل — السورة كاملة")).font(F.plex(12)).foregroundStyle(c.muted).lineLimit(2)
                            }
                            Spacer(); if on { Ico(name: "checkmark", size: 20).foregroundStyle(c.gold) }
                        }.padding(10).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(on ? c.gold : c.lineSoft))
                    }.buttonStyle(.plain).padding(.horizontal, 14)
                }
            }.presentationDetents([.medium, .large])
        }
    }
}


/// The reader's text: one justified right-to-left block in the Quran font; a tap on a word reports (ayah, word), a tap on
/// the ayah number (ayah, -1). Rebuilt only when what it shows changes.
struct ReadText: UIViewRepresentable {
    let items: [RItem]; let sn: Int; let cur: Int; let wcur: Int; let words: Bool; let size: CGFloat; let scrollTo: Int?
    let hidden: (Int, Int) -> Bool; let pal: Palette; var tj: [[String?]?]? = nil
    let onTap: (Int, Int) -> Void; let onUser: () -> Void
    static let key = NSAttributedString.Key("bzWord")
    /// 11 Dec: the ayah being read (and its word) marked as in the mushaf: a soft rounded band under the words of each line
    static let band = NSAttributedString.Key("bzBand"), wordBand = NSAttributedString.Key("bzWordBand")
    /// a word or an ayah's number as laid out by build(): its characters, and its place on its line counted from the
    /// line's right edge (the app fills the lines itself, so it knows where each piece is)
    struct Piece { let r: NSRange; var dx: CGFloat; let w: CGFloat }
    /// the places in a word (UTF-16) where a tatweel can go, the last first: after a letter that joins the next one
    /// (with its marks), before a letter it joins — never before lam-alef's alef
    static func joints(_ w: String) -> [Int] {
        let u = Array(w.utf16), n = u.count
        let dual: Set<UInt16> = [0x0628, 0x062A, 0x062B, 0x062C, 0x062D, 0x062E, 0x0633, 0x0634, 0x0635, 0x0636, 0x0637, 0x0638, 0x0639, 0x063A, 0x0641, 0x0642, 0x0643, 0x0644, 0x0645, 0x0646, 0x0647, 0x064A, 0x0626, 0x0649]
        let alef: Set<UInt16> = [0x0627, 0x0623, 0x0625, 0x0622, 0x0671, 0x0672, 0x0673]
        func mark(_ c: UInt16) -> Bool { (0x064B ... 0x065F).contains(c) || c == 0x0670 || (0x06D6 ... 0x06ED).contains(c) || (0x0610 ... 0x061A).contains(c) || (0x08D3 ... 0x08FF).contains(c) }
        func letter(_ c: UInt16) -> Bool { ((0x0620 ... 0x064A).contains(c) && c != 0x0621 && c != 0x0640) || (0x0671 ... 0x06D3).contains(c) }
        var r: [Int] = []
        var x = 0
        while x < n {
            let c = u[x]; var e = x + 1
            while e < n && mark(u[e]) { e += 1 }
            if dual.contains(c), e < n, letter(u[e]), !(c == 0x0644 && alef.contains(u[e])) { r.append(e) }
            x = e
        }
        return r.reversed()
    }
    final class BandLayout: NSLayoutManager {
        var pieces: [Piece] = []
        override func drawBackground(forGlyphRange glyphsToShow: NSRange, at origin: CGPoint) {
            super.drawBackground(forGlyphRange: glyphsToShow, at: origin)
            guard let ts = textStorage, let tc = textContainers.first, let ctx = UIGraphicsGetCurrentContext() else { return }
            let chars = characterRange(forGlyphRange: glyphsToShow, actualGlyphRange: nil)
            for key in [ReadText.band, ReadText.wordBand] {
                ts.enumerateAttribute(key, in: chars) { val, r, _ in
                    guard let col = val as? UIColor else { return }
                    // 11 Dec: the band from the pieces' own places (TextKit's place for a letter in right-to-left text,
                    // one by one or as a range, was a word or more off): per line, from its first piece to its last
                    if !self.pieces.isEmpty {
                        var lines: [(lf: CGRect, base: CGFloat, x0: CGFloat, x1: CGFloat, fs: CGFloat)] = []
                        for p in self.pieces where NSIntersectionRange(p.r, r).length > 0 {
                            let gi = self.glyphIndexForCharacter(at: p.r.location)
                            let lf = self.lineFragmentRect(forGlyphAt: gi, effectiveRange: nil)
                            let right = lf.maxX - tc.lineFragmentPadding
                            let x1 = right - p.dx, x0 = x1 - p.w
                            if let k = lines.lastIndex(where: { abs($0.lf.minY - lf.minY) < 0.5 }) {
                                lines[k].x0 = min(lines[k].x0, x0); lines[k].x1 = max(lines[k].x1, x1)
                            } else {
                                let fs = ((ts.attribute(.font, at: p.r.location, effectiveRange: nil) as? UIFont)?.pointSize) ?? 24
                                lines.append((lf, lf.minY + self.location(forGlyphAt: gi).y, x0, x1, fs))
                            }
                        }
                        for l in lines {
                            let top = l.base - l.fs * 0.98, bot = l.base + l.fs * 0.58
                            let rr = CGRect(x: l.x0 - l.fs * 0.16, y: top, width: l.x1 - l.x0 + l.fs * 0.32, height: bot - top).offsetBy(dx: origin.x, dy: origin.y)
                            ctx.saveGState(); col.setFill(); UIBezierPath(roundedRect: rr, cornerRadius: l.fs * 0.3).fill(); ctx.restoreGState()
                        }
                        return
                    }
                    let g = glyphRange(forCharacterRange: r, actualCharacterRange: nil)
                    // line by line: the part of the ayah on each line, its letters' own extent (boundingRect, right to left as drawn)
                    enumerateLineFragments(forGlyphRange: g) { lf, _, _, lineRange, _ in
                        let part = NSIntersectionRange(lineRange, g); if part.length == 0 { return }
                        // the part's letters one by one (a range's boundingRect in right-to-left text reached over to the line's
                        // other end: the band took «إنما» and the number of the ayah before, the word's mark two words)
                        var box = CGRect.null
                        let str = ts.string as NSString
                        for gi in part.location ..< NSMaxRange(part) {
                            let ci = self.characterIndexForGlyph(at: gi)
                            if ci < str.length, let u = UnicodeScalar(str.character(at: ci)), CharacterSet.whitespacesAndNewlines.contains(u) { continue }
                            let r = self.boundingRect(forGlyphRange: NSRange(location: gi, length: 1), in: tc)
                            if r.width > 0.01 { box = box.union(r) }
                        }
                        if box.isNull { return }
                        // the band sits on the line's letters: from the baseline up by the letters' height and down by their marks
                        // (the line's box is taller than its letters — its spacing is above them — so a band on it showed shifted up)
                        let base = lf.minY + self.location(forGlyphAt: part.location).y
                        let ci = self.characterIndexForGlyph(at: part.location)
                        let fs = ((ts.attribute(.font, at: min(ci, max(0, ts.length - 1)), effectiveRange: nil) as? UIFont)?.pointSize) ?? 24
                        // as the mushaf's band (HiBandLine): about 1.5 of the font high over the letters and their marks, a clear gap
                        // to the next line's band; the word's mark the same height, softly rounded (not a pill)
                        let top = base - fs * 0.98, bot = base + fs * 0.58
                        let rr = CGRect(x: box.minX - fs * 0.16, y: top, width: box.width + fs * 0.32, height: bot - top).offsetBy(dx: origin.x, dy: origin.y)
                        ctx.saveGState(); col.setFill(); UIBezierPath(roundedRect: rr, cornerRadius: fs * 0.3).fill(); ctx.restoreGState()
                    }
                }
            }
        }
    }

    func makeUIView(context: Context) -> UITextView {
        let ts = NSTextStorage(), lm = BandLayout(), tc = NSTextContainer(size: CGSize(width: 0, height: CGFloat.greatestFiniteMagnitude))
        tc.widthTracksTextView = true; ts.addLayoutManager(lm); lm.addTextContainer(tc)
        let v = UITextView(frame: .zero, textContainer: tc)
        v.isEditable = false; v.isSelectable = false; v.backgroundColor = .clear
        v.textContainerInset = UIEdgeInsets(top: 10, left: 14, bottom: 60, right: 14)
        v.semanticContentAttribute = .forceRightToLeft
        v.addGestureRecognizer(UITapGestureRecognizer(target: context.coordinator, action: #selector(Coord.tap(_:))))
        v.delegate = context.coordinator
        return v
    }
    func makeCoordinator() -> Coord { Coord() }
    func updateUIView(_ v: UITextView, context: Context) {
        let co = context.coordinator; co.parent = self
        var sig = Hasher(); sig.combine(items.count); sig.combine(items.first?.n); sig.combine(cur); sig.combine(wcur); sig.combine(words); sig.combine(size); sig.combine(pal.key); sig.combine(tj == nil); sig.combine(tj?.count ?? 0)
        for i in items.indices { for k in items[i].toks.indices where hidden(i, k) { sig.combine(i << 20 | k) } }
        // the width the lines are filled to (rebuilt when it changes; before the view has a width, once more just after)
        let tw = v.bounds.width - v.textContainerInset.left - v.textContainerInset.right - 2 * v.textContainer.lineFragmentPadding
        sig.combine(Int(tw.rounded()))
        if tw <= 40 { DispatchQueue.main.async { [weak v] in guard let v, v.bounds.width > 40 else { return }; co.sig = 0; self.updateUIView(v, context: context) } }
        let s = sig.finalize()
        if s != co.sig {
            co.sig = s
            let off = v.contentOffset
            // planned to the width; a line TextKit still broke in two (a word or a number alone on a line) planned again a
            // little narrower, then every line filled back to the edge as laid out
            var w = tw
            for attempt in 0 ..< 4 {
                let (str, offs, pcs) = build(width: w); co.offsets = offs
                (v.layoutManager as? BandLayout)?.pieces = pcs
                v.attributedText = str
                v.layoutIfNeeded()
                if tw <= 40 || !ReadText.wrapped(v) { break }
                w -= 6 + CGFloat(attempt) * 6
            }
            if tw > 40 { ReadText.fillLines(v, tw) }
            v.setContentOffset(off, animated: false)
        }
        if let i = scrollTo, i != co.scrolled, let o = co.offsets[safe: i] {
            co.scrolled = i
            let r = v.layoutManager.boundingRect(forGlyphRange: v.layoutManager.glyphRange(forCharacterRange: NSRange(location: o, length: 1), actualCharacterRange: nil), in: v.textContainer)
            let y = max(0, min(r.minY + v.textContainerInset.top - 160, v.contentSize.height - v.bounds.height))
            v.setContentOffset(CGPoint(x: 0, y: y), animated: true)
        }
        if scrollTo == nil { co.scrolled = -1 }
    }
    /// the number at an ayah's end in right-to-left text: ﴿ then the number then ﴾, no direction marks (with them the
    /// brackets came out facing away from the number, and in the surah page the number went to the start of the line)
    /// 11 Dec: each line read back as TextKit laid it out and filled to the edge: the widths measured word by word were a little
    /// off at large sizes (a gap down the left side). The line's spaces take what is missing; the band's places move with them.
    /// A pass that would break a line (more lines than before) is undone.
    /// a line TextKit broke by itself (every planned line ends with a line break; the last line of all excepted)
    static func wrapped(_ v: UITextView) -> Bool {
        let lm = v.layoutManager, ns = v.textStorage.string as NSString
        var lines: [NSRange] = []
        lm.enumerateLineFragments(forGlyphRange: lm.glyphRange(for: v.textContainer)) { _, _, _, gr, _ in lines.append(lm.characterRange(forGlyphRange: gr, actualGlyphRange: nil)) }
        for (i, r) in lines.enumerated() where i < lines.count - 1 && r.length > 0 {
            if ns.character(at: r.location + r.length - 1) != 10 { return true }
        }
        return false
    }
    static func fillLines(_ v: UITextView, _ tw: CGFloat) {
        guard let lm = v.layoutManager as? BandLayout else { return }
        let tc = v.textContainer
        for _ in 0 ..< 3 {
            let ts = v.textStorage, ns = ts.string as NSString
            let all = lm.glyphRange(for: tc)
            var lines: [(cr: NSRange, w: CGFloat)] = []
            lm.enumerateLineFragments(forGlyphRange: all) { _, used, _, gr, _ in
                // the line's width as drawn: its glyphs' extent (the line break left out); a line never wraps (clipping)
                let cr = lm.characterRange(forGlyphRange: gr, actualGlyphRange: nil)
                var g2 = gr
                if cr.length > 0, ns.character(at: cr.location + cr.length - 1) == 10, g2.length > 1 { g2.length -= 1 }
                let bw = lm.boundingRect(forGlyphRange: g2, in: tc).width
                lines.append((cr, bw > 1 ? bw : used.width - 2 * tc.lineFragmentPadding))
            }
            guard lines.count > 1 else { return }
            let before = NSAttributedString(attributedString: ts), piecesBefore = lm.pieces
            var changed = false
            ts.beginEditing()
            for (idx, l) in lines.enumerated() where idx < lines.count - 1 {
                let last = l.cr.location + l.cr.length - 1
                guard last > l.cr.location, last + 1 < ns.length, ns.character(at: last) == 10 else { continue }
                if let ps = ts.attribute(.paragraphStyle, at: l.cr.location, effectiveRange: nil) as? NSParagraphStyle, ps.alignment == .center { continue }
                var sp: [Int] = []
                for i in l.cr.location ..< last where ns.character(at: i) == 32 { sp.append(i) }
                guard !sp.isEmpty else { continue }
                // short of the edge or past it (a line no longer wraps): its spaces take the difference either way
                let d = (tw - 1) - max(0, l.w)
                guard abs(d) > 0.75 else { continue }
                let per = d / CGFloat(sp.count)
                for i in sp {
                    let k = (ts.attribute(.kern, at: i, effectiveRange: nil) as? CGFloat) ?? 0
                    ts.addAttribute(.kern, value: k + per, range: NSRange(location: i, length: 1))
                }
                for (pi, p) in lm.pieces.enumerated() where p.r.location >= l.cr.location && p.r.location < last {
                    lm.pieces[pi].dx += per * CGFloat(sp.filter { $0 < p.r.location }.count)
                }
                changed = true
            }
            ts.endEditing()
            guard changed else { return }
            v.layoutIfNeeded()
            var n = 0; lm.enumerateLineFragments(forGlyphRange: lm.glyphRange(for: tc)) { _, _, _, _, _ in n += 1 }
            if n != lines.count { ts.setAttributedString(before); lm.pieces = piecesBefore; v.layoutIfNeeded(); return }
        }
    }
    static func mark(_ n: String) -> String { "\u{FD3F}\(n)\u{FD3E}" }
    private func build(width: CGFloat) -> (NSAttributedString, [Int], [Piece]) {
        let font = UIFont(name: "AmiriQuran-Regular", size: 25 * size) ?? .systemFont(ofSize: 25 * size)
        let ps = NSMutableParagraphStyle(); ps.alignment = .natural; ps.lineBreakMode = .byClipping;   // 11 Dec: each planned line its own paragraph, never broken by TextKit (a word or a number alone on a line, a gap before the edge)
          // not justified: the places TextKit gives for the widened text put the band a word off (as on Android)
        ps.baseWritingDirection = .rightToLeft; ps.minimumLineHeight = 54 * size; ps.maximumLineHeight = 54 * size
        let out = NSMutableAttributedString()
        let gold = UIColor(pal.gold), text = UIColor(pal.text)
        if sn != 1 && sn != 9 && items.first?.n == 1 {
            let bp = NSMutableParagraphStyle(); bp.alignment = .center; bp.baseWritingDirection = .rightToLeft; bp.paragraphSpacing = 10
            out.append(NSAttributedString(string: tr("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\n"), attributes: [.font: UIFont(name: "AmiriQuran-Regular", size: 24 * size) ?? font, .foregroundColor: gold, .paragraphStyle: bp]))
        }
        // 11 Dec: the lines filled to the edge here (each word measured, the spaces of a full line widened alike): TextKit's own
        // justification moved the words but its places for them were a word off, and the band fell beside the words
        func wd(_ t: String) -> CGFloat { NSAttributedString(string: t, attributes: [.font: font]).size().width }
        let spw = max(1, wd("ب ب") - 2 * wd("ب")), fs = 25 * size
        var texts: [String] = [], isNum: [Bool] = []
        for it in items { for t in it.toks { texts.append(t); isNum.append(false) }; texts.append(ReadText.mark(it.n.ar)); isNum.append(true) }
        var pieces = texts.map(wd)
        var ends = [Bool](repeating: false, count: pieces.count), extra = [CGFloat](repeating: 0, count: pieces.count)
        var dxs = [CGFloat](repeating: 0, count: pieces.count)
        // the tatweels put in each word: (the place in the word, how many) — the mushaf's kashida
        var tats = [[(Int, Int)]](repeating: [], count: pieces.count)
        if width > 40 {
            let avail = width - 2, tw = max(1, wd("ـ")), maxSp = fs * 0.35
            func with(_ t: String, _ ins: [(Int, Int)]) -> String {
                var u = Array(t.utf16)
                for (p, n) in ins.sorted(by: { $0.0 > $1.0 }) { u.insert(contentsOf: Array(repeating: UInt16(0x0640), count: n), at: p) }
                return String(utf16CodeUnits: u, count: u.count)
            }
            var i = 0
            while i < pieces.count {
                var j = i, lw = pieces[i]
                while j + 1 < pieces.count && lw + spw + pieces[j + 1] <= avail { lw += spw + pieces[j + 1]; j += 1 }
                // an ayah's number never starts a line alone: first the line's spaces a little tighter to keep it; if it still
                // does not fit, the line's last word goes down with it (as in the mushaf)
                if j + 1 < pieces.count && isNum[j + 1] {
                    // 11 Dec: no tighter spaces (TextKit broke such a line, the number went down alone and a gap stayed):
                    // the line's last word goes down with the number
                    if j > i && !isNum[j] { lw -= spw + pieces[j]; j -= 1 }
                }
                ends[j] = true
                let gaps = j - i
                if j + 1 < pieces.count {
                    var slack = avail - lw
                    // the spaces grow a little; the rest goes into the words (tatweels), spread over the line's words
                    let rest = slack - min(max(slack, 0), CGFloat(gaps) * maxSp)
                    var n = rest > tw * 0.5 ? Int((rest / tw).rounded()) : 0
                    let ws = (i ... j).filter { !isNum[$0] && !ReadText.joints(texts[$0]).isEmpty }
                    if n > 0 && !ws.isEmpty {
                        var cnt = [Int: Int]()
                        var r = 0
                        while n > 0 { cnt[ws[r % ws.count], default: 0] += 1; r += 1; n -= 1 }
                        func place(_ k: Int, _ c: Int) -> [(Int, Int)] {
                            let jt = ReadText.joints(texts[k]); var m = [Int: Int]()
                            for t in 0 ..< c { m[jt[(t / 2) % jt.count], default: 0] += 1 }   // two at its last joint, then the one before…
                            return m.map { ($0.key, $0.value) }
                        }
                        // measured again with the tatweels (a ligature broken can change a word's width): never over the line
                        while true {
                            var nw = lw
                            for (k, c) in cnt where c > 0 { tats[k] = place(k, c); let w2 = wd(with(texts[k], tats[k])); nw += w2 - pieces[k] }
                            if nw - CGFloat(gaps) * spw * 0.3 <= avail || cnt.values.reduce(0, +) == 0 {
                                for (k, c) in cnt where c > 0 { let w2 = wd(with(texts[k], tats[k])); lw += w2 - pieces[k]; pieces[k] = w2 }
                                for (k, c) in cnt where c == 0 { tats[k] = [] }
                                break
                            }
                            // one tatweel less, from the word with the most
                            if let k = cnt.max(by: { $0.value < $1.value })?.key { cnt[k]! -= 1 }
                        }
                        slack = avail - lw
                    }
                    if gaps > 0 { let e = slack / CGFloat(gaps); for k in i ..< j { extra[k] = e } }
                } else if lw > avail && gaps > 0 {
                    // the last line with its number kept by tighter spaces: tighter, not over the edge
                    let e = (avail - lw) / CGFloat(gaps); for k in i ..< j { extra[k] = e }
                }
                var off: CGFloat = 0
                for k in i ... j { dxs[k] = off; off += pieces[k] + spw + extra[k] }
                i = j + 1
            }
        }
        var pc = 0, geo: [Piece] = []
        // a piece just added: its characters and its place on its line
        func put(_ a: NSAttributedString) {
            if width > 40, pc < pieces.count { geo.append(Piece(r: NSRange(location: out.length, length: a.length), dx: dxs[pc], w: pieces[pc])) }
            out.append(a)
        }
        // the space after a piece (a word or an ayah's number): a line's end, or a space widened as its line needs
        func gap(_ a: [NSAttributedString.Key: Any]) -> NSAttributedString {
            defer { pc += 1 }
            guard width > 40, pc < pieces.count else { return NSAttributedString(string: " ", attributes: a) }
            if ends[pc] { return NSAttributedString(string: "\n", attributes: a) }
            var b = a; if abs(extra[pc]) > 0.01 { b[.kern] = extra[pc] }
            return NSAttributedString(string: " ", attributes: b)
        }
        var offs: [Int] = []
        for (i, it) in items.enumerated() {
            offs.append(out.length)
            let on = i == cur
            let tr0 = tj?[safe: i] ?? nil; var o = 0
            for (k, w) in it.toks.enumerated() {
                let h = hidden(i, k)
                // a hidden word is not seen at all (its place kept, no grey block); the ayah being read
                // has no boxes: its word in gold, or the whole ayah in gold when the words are not followed
                let track = on && words && it.wt != nil
                // 11 Dec: the ayah being read marked as in the mushaf — a soft rounded band under its words on each line,
                // the letters in their own colour; its word, when the words are followed, on a brighter band. In «فضي»
                // the gold letters were the text's own colour: nothing seemed to follow the recitation.
                let col: UIColor = h ? .clear : text
                var at: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: col, .paragraphStyle: ps, ReadText.key: "\(i):\(k)"]
                if on && !h { at[ReadText.band] = gold.withAlphaComponent(0.14) }
                if !h && track && k == wcur { at[ReadText.wordBand] = gold.withAlphaComponent(0.22) }
                let ws = NSMutableAttributedString(string: w, attributes: at)
                // the word in the tajweed colours: each letter (with its marks) as in the mushaf
                if let r = tr0, !h {
                    let n = (w as NSString).length
                    for x in 0..<n { if let k2 = r[safe: o + x] ?? nil { ws.addAttribute(.foregroundColor, value: Tajweed.uiColor(k2, dark: pal.dark), range: NSRange(location: x, length: 1)) } }
                }
                o += (w as NSString).length + 1
                // the kashida: tatweels inside the word, in its letter's colour and with the word's own marks (key, band)
                if pc < tats.count { for (p, n) in tats[pc].sorted(by: { $0.0 > $1.0 }) where p > 0 && p <= ws.length {
                    ws.insert(NSAttributedString(string: String(repeating: "\u{0640}", count: n), attributes: ws.attributes(at: p - 1, effectiveRange: nil)), at: p)
                } }
                put(ws)
                var sp: [NSAttributedString.Key: Any] = [.font: font, .paragraphStyle: ps]
                if on && !h { sp[ReadText.band] = gold.withAlphaComponent(0.14) }   // the space before the ayah's number too: the number inside the band
                out.append(gap(sp))
            }
            var ma: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: gold, .paragraphStyle: ps, ReadText.key: "\(i):-1"]
            if on { ma[ReadText.band] = gold.withAlphaComponent(0.14) }   // the ayah's number inside its band, as in the mushaf
            put(NSAttributedString(string: ReadText.mark(it.n.ar), attributes: ma))
            out.append(gap([.font: font, .paragraphStyle: ps]))
        }
        return (out, offs, geo.count == pieces.count ? geo : [])
    }
    final class Coord: NSObject, UITextViewDelegate {
        var parent: ReadText?
        var sig = 0
        var scrolled = -1
        var offsets: [Int] = []
        @objc func tap(_ g: UITapGestureRecognizer) {
            guard let v = g.view as? UITextView, let p = parent else { return }
            var pt = g.location(in: v); pt.x -= v.textContainerInset.left; pt.y -= v.textContainerInset.top
            let i = v.layoutManager.characterIndex(for: pt, in: v.textContainer, fractionOfDistanceBetweenInsertionPoints: nil)
            guard i < v.attributedText.length, let s = v.attributedText.attribute(ReadText.key, at: i, effectiveRange: nil) as? String else { return }
            let x = s.split(separator: ":").compactMap { Int($0) }
            if x.count == 2 { p.onUser(); p.onTap(x[0], x[1]) }
        }
        func scrollViewWillBeginDragging(_ scrollView: UIScrollView) { parent?.onUser() }
    }
}


/// 11 Dec: the mushaf's tajweed colours on the read-along text. The colours are the mushaf's own (Resources/tajweed.json, per
/// printed piece); the read text is the site's (other marks, the same letters), so the ayah's letters are matched one by one (the
/// longest common run of letters) and each letter takes, with its marks, the colour it has in the mushaf. A colour the mushaf gives
/// a mark alone (a madda, a dagger alef, a tanween, the small meem) goes to the mark's letter with its marks: a letter and its marks
/// are never coloured apart (Core Text then draws the mark away from its letter). (As on Android: ReadTajweed in Read.kt.)
enum ReadTajweed {
    nonisolated(unsafe) private static var cache: [String: [String?]] = [:]
    private static let lock = NSLock()
    private static func isMark(_ c: unichar) -> Bool { (0x610...0x61A).contains(c) || (0x64B...0x65F).contains(c) || c == 0x670 || (0x6D6...0x6ED).contains(c) || (0x8D3...0x8FF).contains(c) }
    private static func isLetter(_ c: unichar) -> Bool { !isMark(c) && ((0x621...0x64A).contains(c) || (0x671...0x6D3).contains(c) || c == 0x6D5) }
    private static func norm(_ c: unichar) -> unichar {
        switch c {
        case 0x623, 0x625, 0x622, 0x671, 0x627: return 0x627
        case 0x649, 0x64A, 0x626, 0x6E6: return 0x64A
        case 0x624, 0x648, 0x6E5: return 0x648
        case 0x629: return 0x647
        default: return c
        }
    }
    /// each letter of [t] (with the marks after it) as (start, end, letter), in UTF-16
    private static func clusters(_ t: NSString) -> [(Int, Int, unichar)] {
        var out: [(Int, Int, unichar)] = []; var i = 0; let n = t.length
        while i < n {
            let ch = t.character(at: i)
            if isLetter(ch) { var e = i + 1; while e < n && (isMark(t.character(at: e)) || t.character(at: e) == 0x640) { e += 1 }; out.append((i, e, norm(ch))); i = e } else { i += 1 }
        }
        return out
    }
    /// the rule of each UTF-16 unit of [text] (the ayah's words joined by single spaces), or nil
    static func rules(_ s: Int, _ a: Int, _ text: String) -> [String?]? {
        let key = "\(s):\(a):\(text.hashValue)"
        lock.lock(); if let c = cache[key] { lock.unlock(); return c }; lock.unlock()
        MushafData.load()
        guard MushafData.loaded else { return nil }
        let g = MushafData.gid(s, a), p = MushafData.pageOf(g)
        // the mushaf's ayah: its pieces in order (on its page and the next), each unit's colour
        let mt = NSMutableString(); var mr: [String?] = []
        for pg in p...min(604, p + 1) {
            for ln in MushafData.pages[pg - 1] {
                guard case .words(let segs) = ln else { continue }
                for sg in segs where sg.g == g {
                    let t = (Tajweed.text(pg, sg.li, sg.si) ?? sg.text) as NSString
                    var rr = [String?](repeating: nil, count: t.length)
                    for (a0, b0, k) in Tajweed.runs(pg, sg.li, sg.si) { for x in max(0, a0)..<max(max(0, a0), min(t.length, b0)) { rr[x] = k } }
                    if mt.length > 0 { mt.append(" "); mr.append(nil) }
                    mt.append(t as String); mr += rr
                }
            }
        }
        if mt.length == 0 { return nil }
        let mc: [(unichar, String?)] = clusters(mt).map { b, e, l in let rs = Array(mr[b..<e]); return (l, rs[0] ?? rs.compactMap { $0 }.first) }
        let ns = text as NSString, rc = clusters(ns)
        let n = rc.count, m = mc.count
        // the longest common run of letters (the texts differ in a few spellings)
        var dp = [[Int32]](repeating: [Int32](repeating: 0, count: m + 1), count: n + 1)
        if n > 0 && m > 0 { for i in stride(from: n - 1, through: 0, by: -1) { for j in stride(from: m - 1, through: 0, by: -1) { dp[i][j] = rc[i].2 == mc[j].0 ? dp[i + 1][j + 1] + 1 : max(dp[i + 1][j], dp[i][j + 1]) } } }
        var out = [String?](repeating: nil, count: ns.length)
        var i = 0, j = 0
        while i < n && j < m {
            if rc[i].2 == mc[j].0 { if let r = mc[j].1 { for x in rc[i].0..<rc[i].1 { out[x] = r } }; i += 1; j += 1 }
            else if dp[i + 1][j] >= dp[i][j + 1] { i += 1 } else { j += 1 }
        }
        lock.lock(); cache[key] = out; lock.unlock()
        return out
    }
}
