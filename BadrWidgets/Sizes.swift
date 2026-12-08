import WidgetKit
import SwiftUI
import AppIntents

// 8 Dec: the widgets in three real sizes — small (a glance), wide (the details), large (the whole day) — each laid out
// for its size, not the same picture stretched (as Android's WNew). And three more: «اسم اليوم», «يوم الجمعة», «البث المباشر».

private func amiriB(_ s: CGFloat) -> Font { .custom("Amiri-Bold", size: s) }
private func ruqaaF(_ s: CGFloat) -> Font { .custom("ArefRuqaa-Bold", size: s) }
private func quranF(_ s: CGFloat) -> Font { .custom("AmiriQuran-Regular", size: s) }
private let redLive = Color(red: 1, green: 0.42, blue: 0.37)

/// a small capsule label («يؤم الآن», «جديد», «مباشر»)
struct WChip: View {
    let text: String; var fg: Color = .white; var bg: Color = .black.opacity(0.4); var dot: Color? = nil
    var body: some View {
        HStack(spacing: 4) {
            if let dot { Circle().fill(dot).frame(width: 6, height: 6) }
            Text(text).font(plex(10, .semibold)).foregroundStyle(fg).lineLimit(1)
        }.padding(.horizontal, 8).padding(.vertical, 3).background(Capsule().fill(bg))
    }
}
private struct PlayDot: View {
    let r: CGFloat; let p: WPal
    var body: some View { Image(systemName: "play.fill").font(.system(size: r * 0.8)).foregroundStyle(p.onGold).frame(width: r * 2, height: r * 2).background(Circle().fill(p.gold)) }
}
/// a photo filling its box, darker towards the bottom where the words are
private struct Photo: View {
    let img: UIImage?; var top = false; let p: WPal
    var body: some View {
        Color.clear.overlay(alignment: top ? .top : .center) { if let img { Image(uiImage: img).resizable().scaledToFill() } else { p.surface } }
            .overlay(LinearGradient(colors: [.clear, .clear, .black.opacity(0.82)], startPoint: .top, endPoint: .bottom)).clipped()
    }
}

// MARK: - الصلاة القادمة

/// small: a ring that fills from the last prayer to the next, the countdown in it
struct PrayerRing: View {
    let d: PDay; let p: WPal
    var body: some View {
        ZStack {
            if let n = d.next, let pr = d.prev {
                ProgressView(timerInterval: Date(timeIntervalSince1970: pr.at)...Date(timeIntervalSince1970: n.at), countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                    .progressViewStyle(RingStyle(p: p))
            } else { Circle().stroke(p.text.opacity(0.1), lineWidth: 6) }
            VStack(spacing: 1) {
                Text(T("{0} بعد", d.next?.name ?? "—")).font(plex(10.5)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
                if let n = d.next { Countdown(to: n.at, font: plex(19, .bold), color: p.text).multilineTextAlignment(.center).frame(maxWidth: 96) }
                if let n = d.next { Text(rtl("\(PDay.hm(n.at)) \(PDay.ampm(n.at))")).font(plex(10.5, .semibold)).foregroundStyle(p.gold) }
            }
        }.padding(6)
    }
}
private struct RingStyle: ProgressViewStyle {
    let p: WPal
    func makeBody(configuration: Configuration) -> some View {
        ZStack {
            Circle().stroke(p.text.opacity(0.1), lineWidth: 6)
            Circle().trim(from: 0, to: configuration.fractionCompleted ?? 0).stroke(p.gold, style: StrokeStyle(lineWidth: 6, lineCap: .round)).rotationEffect(.degrees(-90)).scaleEffect(x: -1)
        }
    }
}
/// wide: the next prayer and its countdown, the day as a line from Fajr to Isha, the five times under it
struct PrayerBar: View {
    let d: PDay; let p: WPal; let at: Date
    var body: some View {
        let five = d.five, n = d.next
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(T("الصلاة القادمة") + (d.place.isEmpty ? "" : " · " + d.place)).font(plex(10.5)).foregroundStyle(p.muted).lineLimit(1)
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(n?.name ?? "—").font(amiriB(27)).foregroundStyle(p.text)
                        if let n { Countdown(to: n.at, font: plex(19, .bold), color: p.gold) }
                    }
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 1) {
                    Text(Hj.weekday(at)).font(plex(10.5, .semibold)).foregroundStyle(p.text)
                    Text("\(Hj.day(at)) \(Hj.month(at))").font(plex(10.5)).foregroundStyle(p.muted)
                }
            }
            Spacer(minLength: 4)
            if let f = five.first, let l = five.last {
                let t = max(0, min(1, (at.timeIntervalSince1970 - f.at) / max(1, l.at - f.at)))
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(p.text.opacity(0.12)).frame(height: 3)
                        Capsule().fill(LinearGradient(colors: [p.gold.opacity(0.55), p.gold], startPoint: .trailing, endPoint: .leading)).frame(width: g.size.width * t, height: 3)
                        Circle().fill(p.text).frame(width: 9, height: 9).shadow(color: p.text.opacity(0.6), radius: 5).offset(x: g.size.width * t - 4.5)
                    }.frame(maxHeight: .infinity)
                }.frame(height: 12).padding(.bottom, 6)
            }
            HStack(spacing: 2) {
                ForEach(five, id: \.at) { o in
                    let on = n.map { $0.key == o.key && abs($0.at - o.at) < 3600 } ?? false, past = !on && o.at < at.timeIntervalSince1970
                    VStack(spacing: 1) {
                        Text(o.name).font(plex(10.5, on ? .semibold : .regular)).foregroundStyle(on ? p.text : p.muted).lineLimit(1).minimumScaleFactor(0.7)
                        Text(PDay.hm(o.at)).font(plex(13, .semibold)).foregroundStyle(on ? p.gold : past ? p.muted : p.text).monospacedDigit()
                    }.frame(maxWidth: .infinity).padding(.vertical, 4)
                    .background { if on { RoundedRectangle(cornerRadius: 11).fill(p.text.opacity(0.1)) } }
                }
            }
        }
    }
}
/// large: the sun's path from sunrise to sunset with the sun where it is now, the times with the iqama
struct PrayerSun: View {
    let d: PDay; let p: WPal; let at: Date
    var body: some View {
        let n = d.next, rows = d.today
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 0) {
                    if !d.place.isEmpty { Text(d.place).font(plex(10.5)).foregroundStyle(p.muted) }
                    Text("\(Hj.weekday(at)) \(Hj.day(at)) \(Hj.month(at))").font(amiriB(19)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.7)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 0) { Text(Hj.greg(at)).font(plex(10.5)).foregroundStyle(p.muted); Text(Hj.ah(Hj.year(at))).font(plex(10.5)).foregroundStyle(p.muted) }
            }
            SunArc(d: d, p: p, at: at).frame(height: 96)
            VStack(spacing: 0) {
                HStack { Text(T("الصلاة")); Spacer(); Text(T("الأذان")).frame(width: 66); Text(T("الإقامة")).frame(width: 56) }.font(plex(9.5)).foregroundStyle(p.muted).padding(.horizontal, 8)
                ForEach(rows, id: \.at) { o in
                    let on = n.map { $0.key == o.key && abs($0.at - o.at) < 3600 } ?? false, past = !on && o.at < at.timeIntervalSince1970
                    HStack(spacing: 6) {
                        if on { Circle().fill(p.gold).frame(width: 6, height: 6) }
                        Text(o.name).font(plex(13, on ? .semibold : .regular))
                        if on, let n { Countdown(to: n.at, font: plex(11, .semibold), color: p.gold) }
                        Spacer()
                        Text(PDay.hm(o.at)).font(plex(13, on ? .semibold : .regular)).monospacedDigit().frame(width: 66)
                        Text(o.key == "sunrise" ? "—" : o.iq.map { PDay.hm($0) } ?? "—").font(plex(13, on ? .semibold : .regular)).monospacedDigit().frame(width: 56)
                    }
                    .foregroundStyle(past ? p.muted : p.text).padding(.horizontal, 8).frame(maxHeight: .infinity)
                    .background { if on { RoundedRectangle(cornerRadius: 10).fill(p.text.opacity(0.1)) } }
                }
            }
        }
    }
}
private struct SunArc: View {
    let d: PDay; let p: WPal; let at: Date
    var body: some View {
        let sr = d.today.first { $0.key == "sunrise" }, mg = d.today.first { $0.key == "maghrib" }
        GeometryReader { g in
            let w = g.size.width, h = g.size.height, base = h - 16
            // right to left: sunrise on the right, sunset on the left
            let p0 = CGPoint(x: w - 8, y: base), c = CGPoint(x: w / 2, y: -h * 0.55), p2 = CGPoint(x: 8, y: base)
            let t: Double? = { guard let sr, let mg else { return nil }; let v = (at.timeIntervalSince1970 - sr.at) / max(1, mg.at - sr.at); return (0...1).contains(v) ? v : nil }()
            ZStack {
                Path { $0.move(to: CGPoint(x: 0, y: base)); $0.addLine(to: CGPoint(x: w, y: base)) }.stroke(p.text.opacity(0.12), lineWidth: 0.6)
                Path { $0.move(to: p0); $0.addQuadCurve(to: p2, control: c) }.stroke(p.text.opacity(0.18), style: StrokeStyle(lineWidth: 1.5, dash: [3, 5]))
                if let t {
                    let q0 = CGPoint(x: p0.x + (c.x - p0.x) * t, y: p0.y + (c.y - p0.y) * t)
                    let s = CGPoint(x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p2.x, y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p2.y)
                    Path { $0.move(to: p0); $0.addQuadCurve(to: s, control: q0) }.stroke(p.gold, style: StrokeStyle(lineWidth: 2.4, lineCap: .round))
                    Circle().fill(RadialGradient(colors: [p.text.opacity(0.55), .clear], center: .center, startRadius: 0, endRadius: 18)).frame(width: 36, height: 36).position(s)
                    Circle().fill(p.text).frame(width: 12, height: 12).position(s)
                } else {
                    Image(systemName: "moon.fill").font(.system(size: 20)).foregroundStyle(p.text).position(x: w / 2, y: h * 0.38)
                }
                if let sr { Text(rtl(T("الشروق") + " " + PDay.hm(sr.at))).font(plex(9.5)).foregroundStyle(p.muted).position(x: w - 34, y: h - 5) }
                if let mg { Text(rtl(T("المغرب") + " " + PDay.hm(mg.at))).font(plex(9.5)).foregroundStyle(p.muted).position(x: 34, y: h - 5) }
            }
        }.environment(\.layoutDirection, .leftToRight)
    }
}

// MARK: - من يؤم الآن

enum HaramNow {
    static var all: [HaramSlot] { Shared.read("w_haram", [HaramSlot].self) ?? [] }
    static var mine: String { (Shared.d.string(forKey: "w_liveMosque") ?? "mk") == "md" ? "md" : "mk" }
    /// the mosque's prayers of the day that [at] falls in (Makkah's), in order
    static func day(_ m: String, _ at: Date) -> [HaramSlot] {
        let l = all.filter { $0.m == m }.sorted { $0.at < $1.at }
        guard let cur = l.first(where: { $0.end > at.timeIntervalSince1970 }) else { return Array(l.suffix(5)) }
        let i = l.firstIndex { $0.at == cur.at } ?? 0
        let start = (i / 5) * 5
        return Array(l[start..<min(l.count, start + 5)])
    }
    static func cur(_ m: String, _ at: Date) -> HaramSlot? { all.filter { $0.m == m }.sorted { $0.at < $1.at }.first { $0.end > at.timeIntervalSince1970 } }
    static func after(_ m: String, _ s: HaramSlot?) -> HaramSlot? { guard let s else { return nil }; return all.filter { $0.m == m }.sorted { $0.at < $1.at }.first { $0.at > s.at } }
    static func img(_ s: HaramSlot?) -> UIImage? { s.flatMap { Shared.d.data(forKey: "w_imam_" + $0.id) }.flatMap { UIImage(data: $0) } }
    static func name(_ s: HaramSlot?) -> String { guard let s, !s.imam.isEmpty else { return T("لم يُعلن الإمام بعد") }; return s.nick.isEmpty ? s.imam : s.nick }
    static func mosque(_ m: String) -> String { m == "md" ? T("المسجد النبوي") : T("الحرم المكي") }
}
private struct Face: View {
    let s: HaramSlot?; let size: CGFloat; let p: WPal
    var body: some View {
        ZStack {
            Circle().fill(p.gold).frame(width: size + 3, height: size + 3)
            if let i = HaramNow.img(s) { Image(uiImage: i).resizable().scaledToFill().frame(width: size, height: size, alignment: .top).clipShape(Circle()) }
            else { Circle().fill(p.surface).frame(width: size, height: size); Text(WInitial.of(s?.imam ?? "")).font(amiriB(size * 0.42)).foregroundStyle(p.gold) }
        }
    }
}
struct ImamSmall: View {
    let at: Date; let p: WPal
    var body: some View {
        let m = HaramNow.mine, s = HaramNow.cur(m, at), now = s.map { at.timeIntervalSince1970 >= $0.iq } ?? false
        ZStack(alignment: .bottomLeading) {
            if let i = HaramNow.img(s) { Photo(img: i, top: true, p: p) } else { VStack { Face(s: s, size: 64, p: p).padding(.top, 26); Spacer() }.frame(maxWidth: .infinity) }
            VStack(alignment: .leading, spacing: 1) {
                Text(HaramNow.name(s)).font(amiriB(18)).foregroundStyle(HaramNow.img(s) != nil ? .white : p.text).lineLimit(1).minimumScaleFactor(0.6)
                Text(rtl("\(s?.name ?? "") · \(HaramNow.mosque(m))")).font(plex(10)).foregroundStyle(HaramNow.img(s) != nil ? .white.opacity(0.85) : p.muted).lineLimit(1)
            }.padding(12)
        }
        .overlay(alignment: .topLeading) { WChip(text: now ? T("يؤم الآن") : rtl("\(s?.name ?? "") · \(s?.clock ?? "")"), dot: now ? redLive : nil).padding(10) }
    }
}
struct ImamWide: View {
    let at: Date; let p: WPal
    var body: some View {
        let m = HaramNow.mine, s = HaramNow.cur(m, at), now = s.map { at.timeIntervalSince1970 >= $0.iq } ?? false, nx = HaramNow.after(m, s)
        HStack(spacing: 12) {
            Face(s: s, size: 80, p: p).padding(4).background(Circle().fill(p.text.opacity(0.06)))
            VStack(alignment: .leading, spacing: 4) {
                WChip(text: now ? T("يؤم الآن · {0}", s?.name ?? "") : rtl("\(s?.name ?? "") · \(s?.clock ?? "")"), fg: p.text, bg: p.text.opacity(0.12), dot: now ? redLive : nil)
                Text(HaramNow.name(s)).font(amiriB(20)).foregroundStyle(p.text).lineLimit(2).minimumScaleFactor(0.6)
                Text(HaramNow.mosque(m)).font(plex(10.5)).foregroundStyle(p.muted)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(p.text.opacity(0.14)).frame(width: 0.6).padding(.vertical, 6)
            VStack(spacing: 4) {
                Face(s: nx, size: 44, p: p).opacity(0.9)
                Text(rtl("\(nx?.name ?? "") \(nx?.clock ?? "")")).font(plex(9.5)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
                Text(HaramNow.name(nx)).font(plex(11, .semibold)).foregroundStyle(p.text).lineLimit(2).multilineTextAlignment(.center).minimumScaleFactor(0.7)
            }.frame(width: 96)
        }
    }
}
struct ImamDay: View {
    let at: Date; let p: WPal
    var body: some View {
        let m = HaramNow.mine, s = HaramNow.cur(m, at), now = s.map { at.timeIntervalSince1970 >= $0.iq } ?? false
        let o = m == "mk" ? "md" : "mk", so = HaramNow.cur(o, at)
        VStack(alignment: .leading, spacing: 8) {
            HStack { Text(T("أئمة اليوم")).font(amiriB(21)).foregroundStyle(p.text); Spacer(); WChip(text: HaramNow.mosque(m), fg: p.onGold, bg: p.gold) }
            HStack(spacing: 10) {
                Face(s: s, size: 50, p: p)
                VStack(alignment: .leading, spacing: 2) {
                    WChip(text: now ? T("يؤم الآن") : T("التالي"), fg: p.text, bg: p.text.opacity(0.12), dot: now ? redLive : nil)
                    Text(HaramNow.name(s)).font(amiriB(18)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.6)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 0) { Text(s?.name ?? "").font(plex(10)).foregroundStyle(p.muted); Text(s?.clock ?? "").font(amiriB(18)).foregroundStyle(p.gold) }
            }.padding(10).background(RoundedRectangle(cornerRadius: 16).fill(p.text.opacity(0.07)))
            VStack(spacing: 0) {
                ForEach(HaramNow.day(m, at), id: \.at) { x in
                    let on = x.at == s?.at
                    HStack {
                        Text(x.name).font(plex(11)).foregroundStyle(p.muted).frame(width: 46, alignment: .leading)
                        Text(x.imam.isEmpty ? "—" : (x.nick.isEmpty ? x.imam : x.nick)).font(plex(13, on ? .semibold : .regular)).foregroundStyle(on ? p.text : p.text.opacity(0.75)).lineLimit(1).minimumScaleFactor(0.7)
                        Spacer()
                        Text(x.clock).font(plex(10.5)).foregroundStyle(on ? p.gold : p.muted)
                    }.frame(maxHeight: .infinity)
                }
            }
            Rectangle().fill(p.text.opacity(0.14)).frame(height: 0.6)
            HStack(spacing: 8) {
                Face(s: so, size: 26, p: p)
                VStack(alignment: .leading, spacing: 0) {
                    Text(rtl("\(HaramNow.mosque(o)) · \(so?.name ?? "")")).font(plex(9.5)).foregroundStyle(p.muted)
                    Text(HaramNow.name(so)).font(plex(11.5, .semibold)).foregroundStyle(p.text).lineLimit(1)
                }
                Spacer()
            }
        }
    }
}

// MARK: - أحدث صلوات الحرمين

struct HPSizes: View {
    let fam: WidgetFamily; let p: WPal
    private func pic(_ i: Int) -> UIImage? { Shared.d.data(forKey: "w_hpimg_\(i)").flatMap { UIImage(data: $0) } }
    var body: some View {
        let l = Shared.read("w_hp", [HPItem].self) ?? []
        if l.isEmpty { Text(T("افتح التطبيق مرة لتظهر الصلوات")).font(plex(11)).foregroundStyle(p.muted).frame(maxWidth: .infinity, maxHeight: .infinity) }
        else {
            switch fam {
            case .systemSmall: hero(l[0], 0, big: false)
            case .systemLarge:
                VStack(spacing: 6) {
                    hero(l[0], 0, big: true).clipShape(RoundedRectangle(cornerRadius: 16)).frame(maxHeight: .infinity)
                    VStack(spacing: 0) {
                        ForEach(Array(l.dropFirst().prefix(3).enumerated()), id: \.offset) { i, t in
                            Link(destination: URL(string: "badr://watchid/" + t.id)!) {
                                HStack(spacing: 10) {
                                    Color.clear.overlay { if let im = pic(i + 1) { Image(uiImage: im).resizable().scaledToFill() } else { p.surface } }.frame(width: 64, height: 40).clipShape(RoundedRectangle(cornerRadius: 9))
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(t.title).font(plex(12, .semibold)).foregroundStyle(p.text).lineLimit(1)
                                        Text(t.sub).font(plex(10)).foregroundStyle(p.muted).lineLimit(1)
                                    }
                                    Spacer(minLength: 0)
                                }.frame(maxHeight: .infinity)
                            }
                        }
                    }.frame(height: 150)
                }
            default:
                HStack(spacing: 8) {
                    hero(l[0], 0, big: false).clipShape(RoundedRectangle(cornerRadius: 14)).frame(maxWidth: .infinity).layoutPriority(1)
                    VStack(spacing: 8) {
                        ForEach(Array(l.dropFirst().prefix(2).enumerated()), id: \.offset) { i, t in
                            Link(destination: URL(string: "badr://watchid/" + t.id)!) {
                                Photo(img: pic(i + 1), p: p).overlay(alignment: .bottomLeading) { Text(t.title).font(plex(10.5, .semibold)).foregroundStyle(.white).lineLimit(1).padding(7) }
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                        }
                    }.frame(width: 120)
                }
            }
        }
    }
    private func hero(_ t: HPItem, _ i: Int, big: Bool) -> some View {
        Link(destination: URL(string: "badr://watchid/" + t.id)!) {
            Photo(img: pic(i), p: p).overlay(alignment: .bottomLeading) {
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(t.title).font(amiriB(big ? 19 : 15)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.7)
                        Text(t.sub).font(plex(10)).foregroundStyle(.white.opacity(0.85)).lineLimit(1)
                    }
                    Spacer(minLength: 4)
                    PlayDot(r: big ? 16 : 13, p: p)
                }.padding(12)
            }
        }
    }
}

// MARK: - آية اليوم (صغير · كبير)

struct AyahSized: View {
    let e: AyahEntry; let large: Bool
    var body: some View {
        let p = e.pal, a = large ? e.ayah : (e.short ?? e.ayah)
        VStack(spacing: 6) {
            if large {
                HStack { Text(T("آية اليوم")).font(plex(11.5, .semibold)).foregroundStyle(p.gold); Spacer(); if let a { Text("\(a.surah) · \(a.a.ar)").font(plex(10.5)).foregroundStyle(p.muted) } }
            } else { Text("۞").font(plex(12)).foregroundStyle(p.muted) }
            Spacer(minLength: 0)
            Text(a.map { ayahLine($0.text) } ?? T("افتح التطبيق مرة لتظهر آية اليوم")).font(quranF(large ? 27 : 20)).foregroundStyle(p.text)
                .multilineTextAlignment(.center).lineSpacing(large ? 8 : 4).minimumScaleFactor(0.4).frame(maxWidth: .infinity)
            Spacer(minLength: 0)
            if large, let tf = a?.tf, !tf.isEmpty {
                VStack(alignment: .leading, spacing: 3) {
                    Text(T("التفسير الميسر")).font(plex(10.5, .semibold)).foregroundStyle(p.gold)
                    Text(tf).font(plex(12.5)).foregroundStyle(p.text.opacity(0.85)).lineSpacing(3).lineLimit(4).minimumScaleFactor(0.7)
                }.frame(maxWidth: .infinity, alignment: .leading).padding(11).background(RoundedRectangle(cornerRadius: 14).fill(p.text.opacity(0.06)))
            }
            if large { HStack(spacing: 10) { PlayDot(r: 15, p: p); Text(T("المس لتسمعها في التطبيق")).font(plex(11.5, .semibold)).foregroundStyle(p.text); Spacer() } }
            else if let a { Text("\(a.surah) · \(a.a.ar)").font(plex(10)).foregroundStyle(p.muted).lineLimit(1) }
        }
    }
}

// MARK: - الورد والختمة (صغير · كبير)

struct WirdSized: View {
    let p: WPal; let large: Bool
    var body: some View {
        let w = Shared.read("w_wird", Shared.Wird.self), pct = w?.percent ?? 0
        let juz = { (pg: Int) in pg < 22 ? 1 : min(30, (pg - 2) / 20 + 1) }(w?.from ?? 1)
        if !large {
            VStack(spacing: 6) {
                ZStack {
                    Circle().stroke(p.text.opacity(0.1), lineWidth: 8)
                    Circle().trim(from: 0, to: max(0.01, Double(pct) / 100)).stroke(p.gold, style: StrokeStyle(lineWidth: 8, lineCap: .round)).rotationEffect(.degrees(-90)).scaleEffect(x: -1)
                    VStack(spacing: -2) { Text(T("{0}٪", pct.ar)).font(amiriB(26)).foregroundStyle(p.text); Text(T("من الختمة")).font(plex(9.5)).foregroundStyle(p.muted) }
                }.padding(.horizontal, 18)
                Text(w?.on == true ? T("وردك: الجزء {0}", juz.ar) : T("ابدأ وردك اليومي")).font(plex(10.5)).foregroundStyle(w?.done == true ? p.gold : p.muted).lineLimit(1)
            }
        } else {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text((w?.khatmas ?? 0) > 0 ? T("الختمة {0}", ((w?.khatmas ?? 0) + 1).ar) : T("الختمة")).font(plex(10.5)).foregroundStyle(p.muted)
                        Text(T("{0}٪", pct.ar)).font(amiriB(40)).foregroundStyle(p.text)
                    }
                    Spacer()
                    if let w, w.on { VStack(alignment: .trailing, spacing: 0) { Text(T("وردك اليوم")).font(plex(10.5)).foregroundStyle(p.muted); Text(w.surah).font(amiriB(17)).foregroundStyle(p.text).lineLimit(1) } }
                }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 5), count: 10), spacing: 5) {
                    ForEach(1...30, id: \.self) { j in
                        let done = j < juz, on = j == juz
                        Text(j.ar).font(plex(10.5, .semibold)).foregroundStyle(done ? p.bg : on ? p.text : p.muted).frame(maxWidth: .infinity).frame(height: 28)
                            .background(RoundedRectangle(cornerRadius: 8).fill(done ? p.text.opacity(0.85) : p.text.opacity(on ? 0.14 : 0.05)))
                            .overlay { if on { RoundedRectangle(cornerRadius: 8).stroke(p.text, lineWidth: 1.4) } }
                    }
                }
                Spacer(minLength: 0)
                HStack {
                    if w?.done == true { Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)); Text(T("أتممت ورد اليوم")).font(plex(13, .semibold)) }
                    else { Text(w?.on == true ? T("اقرأ ورد اليوم") : T("ابدأ وردك اليومي")).font(plex(13, .semibold)); Spacer(); if let w, w.on { Text(T("صفحة {0}", w.from.ar)).font(plex(11)) } }
                }.foregroundStyle(w?.done == true ? p.text : p.onGold).padding(.horizontal, 14).frame(height: 38).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 14).fill(w?.done == true ? p.text.opacity(0.1) : p.gold))
            }
        }
    }
}

// MARK: - التقويم الهجري (صغير · مستطيل)

struct HijriSmall: View {
    let at: Date; let p: WPal
    var body: some View {
        VStack(spacing: 0) {
            HStack { Text(Hj.weekday(at)).font(plex(11, .semibold)).foregroundStyle(p.gold); Spacer() }
            Spacer(minLength: 0)
            Text(Hj.day(at).ar).font(amiriB(58)).foregroundStyle(p.text).frame(height: 64)
            Text(Hj.month(at)).font(amiriB(17)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            HStack { Text(Hj.ah(Hj.year(at))).font(plex(10)).foregroundStyle(p.muted); Spacer(); Text(Hj.greg(at)).font(plex(10)).foregroundStyle(p.muted) }
        }
    }
}
struct HijriWide: View {
    let at: Date; let p: WPal
    var body: some View {
        let d = Hj.day(at)
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text(Hj.long(at)).font(WL.ar ? ruqaaF(40) : amiriB(30)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.6)
                Text(Hj.full(at)).font(amiriB(16)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.7)
                Text(Hj.greg(at)).font(plex(10.5)).foregroundStyle(p.muted)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(p.text.opacity(0.14)).frame(width: 0.6).padding(.vertical, 4)
            VStack(spacing: 2) {
                switch Hj.season(at) {
                case .before(let n, _): Text(T("رمضان بعد")).font(plex(10.5)).foregroundStyle(p.muted); Text(n.ar).font(amiriB(36)).foregroundStyle(p.gold); Text(n == 1 ? T("يوم") : n == 2 ? T("يومان") : (3...10).contains(n) ? T("أيام") : T("يومًا")).font(plex(10.5)).foregroundStyle(p.muted)
                case .ramadan(let n): Text(T("رمضان")).font(WL.ar ? ruqaaF(22) : plex(16, .bold)).foregroundStyle(p.gold); Text(rtl(T("اليوم {0} من رمضان", n))).font(plex(11, .semibold)).foregroundStyle(p.text).multilineTextAlignment(.center)
                case .eid: Text(T("عيد مبارك")).font(amiriB(20)).foregroundStyle(p.gold)
                }
                if d < 13 { Text(T("الأيام البيض بعد {0}", (13 - d).ar)).font(plex(9.5)).foregroundStyle(p.muted).padding(.top, 4).lineLimit(1).minimumScaleFactor(0.7) }
                else if d <= 15 { Text(T("الأيام البيض")).font(plex(9.5)).foregroundStyle(p.muted).padding(.top, 4) }
            }.frame(width: 110)
        }
    }
}

// MARK: - عدّاد التسبيح (صغير: الخرز)

struct TasbihBeads: View {
    let p: WPal; let word: String; let n: Int; let of: Int
    var body: some View {
        VStack(spacing: 2) {
            ZStack {
                let m = min(of, 33), lit = Int(Double(n) / Double(max(1, of)) * Double(m))
                ForEach(0..<m, id: \.self) { i in
                    Circle().fill(i < lit ? p.text : p.text.opacity(0.14)).frame(width: i < lit ? 7 : 6, height: i < lit ? 7 : 6)
                        .offset(y: -47).rotationEffect(.degrees(-Double(i) * 360 / Double(m)))
                }
                VStack(spacing: -4) { Text(n.ar).font(amiriB(30)).foregroundStyle(p.text).contentTransition(.numericText()); Text(T("من {0}", of.ar)).font(plex(9.5)).foregroundStyle(p.muted) }
            }.frame(width: 104, height: 104)
            Text(word).font(amiriB(16)).foregroundStyle(p.gold).lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: - المتبقي على رمضان (كبير)

struct RamadanLarge: View {
    let at: Date; let p: WPal
    var body: some View {
        VStack(spacing: 4) {
            ZStack { Circle().fill(p.gold).frame(width: 40, height: 40); Circle().fill(p.bg).frame(width: 37, height: 37).offset(x: 9, y: -6) }.frame(height: 44).padding(.top, 6)
            switch Hj.season(at) {
            case .before(let n, _):
                let start = Hj.ramadanStart(at)
                Text(T("رمضان")).font(WL.ar ? ruqaaF(36) : amiriB(30)).foregroundStyle(p.gold)
                Text(T("المتبقي")).font(plex(11)).foregroundStyle(p.muted)
                Text(n.ar).font(amiriB(64)).foregroundStyle(p.text).frame(height: 70)
                Text(n == 1 ? T("يوم") : n == 2 ? T("يومان") : (3...10).contains(n) ? T("أيام") : T("يومًا")).font(plex(13, .semibold)).foregroundStyle(p.muted)
                if n / 7 > 0 && n % 7 > 0 { Text(rtl(T("{0} أسابيع", (n / 7).ar) + " " + T("و") + " " + T("{0} أيام", (n % 7).ar))).font(plex(10.5)).foregroundStyle(p.muted) }
                Spacer(minLength: 0)
                let show = min(n, 60)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 15), spacing: 7) {
                    ForEach(0..<60, id: \.self) { i in Circle().fill(i >= 60 - show ? p.gold.opacity(0.85) : p.text.opacity(0.1)).frame(width: 5, height: 5) }
                }.padding(.horizontal, 8)
                Text(rtl(T("١ رمضان {0}", Hj.ah(Hj.year(start))) + " · " + Hj.gregFull(start))).font(plex(10)).foregroundStyle(p.muted).padding(.top, 4)
            case .ramadan(let n):
                Text(T("رمضان")).font(WL.ar ? ruqaaF(40) : amiriB(32)).foregroundStyle(p.gold)
                Spacer(minLength: 0)
                Text(n.ar).font(amiriB(64)).foregroundStyle(p.text)
                Text(rtl(T("اليوم {0} من رمضان", n))).font(plex(13, .semibold)).foregroundStyle(p.muted)
                Spacer(minLength: 0)
                ProgressView(value: Double(n), total: 30).tint(p.gold).padding(.horizontal, 20)
                Text(T("رمضان كريم")).font(plex(10.5)).foregroundStyle(p.muted)
            case .eid:
                Text(T("عيد الفطر")).font(WL.ar ? ruqaaF(40) : amiriB(32)).foregroundStyle(p.gold)
                Spacer(minLength: 0)
                Text(T("عيد مبارك")).font(amiriB(28)).foregroundStyle(p.text)
                Spacer(minLength: 0)
                Text(T("تقبّل الله منا ومنكم")).font(plex(11)).foregroundStyle(p.muted)
            }
        }.frame(maxWidth: .infinity)
    }
}

// MARK: - جديد: اسم اليوم · يوم الجمعة · البث المباشر

struct SimpleEntry: TimelineEntry { let date: Date; var pal = WPal.current }
struct DayChangeProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> SimpleEntry { SimpleEntry(date: Date()) }
    func snapshot(for c: ColorIntent, in context: Context) async -> SimpleEntry { SimpleEntry(date: Date(), pal: .of(c.color?.id)) }
    func timeline(for c: ColorIntent, in context: Context) async -> Timeline<SimpleEntry> {
        let now = Date(), pal = WPal.of(c.color?.id), ds = PDay.dates(now)
        return Timeline(entries: ds.map { SimpleEntry(date: $0, pal: pal) }, policy: .after(ds.last.map { $0.addingTimeInterval(60) } ?? now.addingTimeInterval(3600)))
    }
}

struct AsmaView: View {
    let e: SimpleEntry
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    var body: some View {
        let p = e.pal, day = Calendar.current.ordinality(of: .day, in: .era, for: e.date) ?? 0
        let i = day % AsmaData.all.count, (name, mean) = AsmaData.all[i]
        Group {
            if fam == .systemSmall {
                VStack(spacing: 4) {
                    Text(T("من أسماء الله الحسنى")).font(plex(10)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                    Text(name).font(amiriB(38)).foregroundStyle(p.gold).lineLimit(1).minimumScaleFactor(0.5)
                    Spacer(minLength: 0)
                    Text(T(mean)).font(plex(11)).foregroundStyle(p.text.opacity(0.85)).multilineTextAlignment(.center).lineLimit(3).minimumScaleFactor(0.7)
                }
            } else {
                HStack(spacing: 14) {
                    Text(name).font(amiriB(44)).foregroundStyle(p.gold).lineLimit(1).minimumScaleFactor(0.5).frame(maxWidth: .infinity)
                    Rectangle().fill(p.text.opacity(0.14)).frame(width: 0.6).padding(.vertical, 4)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(T("من أسماء الله الحسنى")).font(plex(10.5)).foregroundStyle(p.muted)
                        Text(T(mean)).font(amiriB(17)).foregroundStyle(p.text).lineSpacing(3).minimumScaleFactor(0.6)
                        Spacer(minLength: 0)
                        Text(T("{0} من ٩٩", (i + 1).ar)).font(plex(10)).foregroundStyle(p.muted)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .containerBackground(for: .widget) { ZStack { WInk(p: p); RadialGradient(colors: [p.gold.opacity(0.12), .clear], center: .center, startRadius: 0, endRadius: 160) } }
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://home"))
    }
}
struct AsmaWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "asma", intent: ColorIntent.self, provider: DayChangeProvider()) { AsmaView(e: $0) }
            .configurationDisplayName(T("اسم اليوم")).description(T("اسم من أسماء الله الحسنى كل يوم ومعناه"))
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct FridayView: View {
    let e: SimpleEntry
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    var body: some View {
        let p = e.pal, cal = Calendar.current, wd = cal.component(.weekday, from: e.date)
        let mg = PDay(e.date).today.first { $0.key == "maghrib" }
        let fri = wd == 6, thuNight = wd == 5 && (mg.map { $0.at <= e.date.timeIntervalSince1970 } ?? false)
        let days = (6 - wd + 7) % 7
        let small = fam == .systemSmall
        let img = Bundle.main.path(forResource: "wp-dome", ofType: "jpg").flatMap { UIImage(contentsOfFile: $0) }
        let fg: Color = small ? .white : p.text, mu: Color = small ? .white.opacity(0.85) : p.muted
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 3) {
                Text(fri ? T("يوم الجمعة") : thuNight ? T("ليلة الجمعة") : T("الجمعة")).font(plex(11, .semibold)).foregroundStyle(small ? .white : p.gold)
                Spacer(minLength: 0)
                Text(fri || thuNight ? T("سورة الكهف") : days == 1 ? T("غدًا") : rtl(T("بعد {0} {1}", days.ar, days == 2 ? T("يومان") : (3...10).contains(days) ? T("أيام") : T("يومًا")))).font(amiriB(small ? 22 : 25)).foregroundStyle(fg).lineLimit(1).minimumScaleFactor(0.6)
                Text(fri || thuNight ? T("نور ما بين الجمعتين") : T("سورة الكهف وساعة الاستجابة")).font(plex(10.5)).foregroundStyle(mu).lineLimit(1).minimumScaleFactor(0.7)
                if !small {
                    Spacer(minLength: 0)
                    if fri, let mg { WChip(text: T("ساعة الاستجابة قبل المغرب · {0}", PDay.hm(mg.at - 3600)), fg: p.text, bg: p.text.opacity(0.12)) }
                    Text(T("أكثروا من الصلاة على النبي ﷺ")).font(plex(10.5)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
                }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(small ? 12 : 16)
            if !small { Color.clear.overlay { if let img { Image(uiImage: img).resizable().scaledToFill() } }.frame(width: 130).clipped().mask(LinearGradient(colors: [.clear, .black, .black], startPoint: .leading, endPoint: .trailing)) }
        }
        .containerBackground(for: .widget) {
            if small { ZStack { if let img { Image(uiImage: img).resizable().scaledToFill() }; LinearGradient(colors: [.black.opacity(0.1), .black.opacity(0.78)], startPoint: .top, endPoint: .bottom) } } else { WInk(p: p) }
        }
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://mushaf/293"))
    }
}
struct FridayWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "friday", intent: ColorIntent.self, provider: DayChangeProvider()) { FridayView(e: $0) }
            .configurationDisplayName(T("يوم الجمعة")).description(T("سورة الكهف وساعة الاستجابة يوم الجمعة، وكم بقي عليها"))
            .contentMarginsDisabled()
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct LiveView: View {
    let e: SimpleEntry
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    var body: some View {
        let m = HaramNow.mine, img = Bundle.main.path(forResource: m == "md" ? "wp-madnight" : "wp-mataf", ofType: "jpg").flatMap { UIImage(contentsOfFile: $0) }
        let nx = HaramNow.all.filter { $0.m == m && $0.at > e.date.timeIntervalSince1970 }.sorted { $0.at < $1.at }.first
        VStack(alignment: .leading) {
            HStack { WChip(text: T("مباشر"), bg: Color(red: 0.86, green: 0.2, blue: 0.2).opacity(0.9), dot: .white); Spacer() }
            Spacer()
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(m == "md" ? T("المسجد النبوي") : T("المسجد الحرام")).font(amiriB(fam == .systemSmall ? 18 : 22)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                    Text(nx.map { rtl("\($0.name) \($0.clock)") } ?? T("البث المباشر")).font(plex(10.5)).foregroundStyle(.white.opacity(0.85))
                }
                Spacer()
                Image(systemName: "play.fill").font(.system(size: 13)).foregroundStyle(.black).frame(width: 32, height: 32).background(Circle().fill(.white))
            }
        }
        .padding(12)
        .containerBackground(for: .widget) { ZStack { if let img { Image(uiImage: img).resizable().scaledToFill() } else { Color.black }; LinearGradient(colors: [.black.opacity(0.15), .clear, .black.opacity(0.8)], startPoint: .top, endPoint: .bottom) } }
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://live/" + m))
    }
}
struct LiveWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "live", intent: ColorIntent.self, provider: DayChangeProvider()) { LiveView(e: $0) }
            .configurationDisplayName(T("البث المباشر")).description(T("البث المباشر من المسجد الحرام أو المسجد النبوي — المس لتشاهد"))
            .contentMarginsDisabled()
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct SizesWidgets: WidgetBundle {
    var body: some Widget { AsmaWidget(); FridayWidget(); LiveWidget() }
}

/// The 99 names, one a day: the name and a short meaning (as Android's Asma).
enum AsmaData {
    static let all: [(String, String)] = [
        ("الرحمن", "ذو الرحمة الواسعة التي وسعت كل شيء"), ("الرحيم", "الذي يرحم عباده المؤمنين"), ("الملك", "المالك لكل شيء، المتصرف فيه"), ("القدوس", "المنزّه عن كل نقص وعيب"),
        ("السلام", "السالم من كل عيب، ومنه السلام"), ("المؤمن", "المصدّق رسله، الذي يؤمّن عباده"), ("المهيمن", "الرقيب الحافظ لكل شيء"), ("العزيز", "الغالب الذي لا يُغلب"),
        ("الجبار", "الذي يجبر الضعيف والكسير"), ("المتكبر", "المتعالي عن صفات الخلق"), ("الخالق", "الموجد للأشياء من العدم"), ("البارئ", "الذي خلق الخلق بريئًا من التفاوت"),
        ("المصور", "الذي صوّر كل مخلوق على هيئته"), ("الغفار", "كثير المغفرة لذنوب عباده"), ("القهار", "الذي قهر كل شيء وذلّ له"), ("الوهاب", "كثير العطاء بلا عوض"),
        ("الرزاق", "الذي يرزق الخلق جميعًا"), ("الفتاح", "الذي يفتح أبواب الرحمة والرزق"), ("العليم", "الذي أحاط علمه بكل شيء"), ("القابض", "الذي يقبض الأرزاق والأرواح بحكمته"),
        ("الباسط", "الذي يبسط الرزق لمن يشاء"), ("الخافض", "الذي يخفض المتكبرين"), ("الرافع", "الذي يرفع أولياءه بالطاعة"), ("المعز", "الذي يهب العزة لمن يشاء"),
        ("المذل", "الذي يذل من عصاه"), ("السميع", "الذي يسمع كل صوت وإن خفي"), ("البصير", "الذي يرى كل شيء وإن دقّ"), ("الحكم", "الحاكم بين عباده بالعدل"),
        ("العدل", "الذي لا يظلم مثقال ذرة"), ("اللطيف", "العالم بدقائق الأمور، الرفيق بعباده"), ("الخبير", "العالم ببواطن الأشياء"), ("الحليم", "الذي لا يعاجل بالعقوبة"),
        ("العظيم", "ذو العظمة والجلال"), ("الغفور", "الذي يستر الذنوب ويعفو عنها"), ("الشكور", "الذي يثيب على القليل بالكثير"), ("العلي", "العالي فوق خلقه"),
        ("الكبير", "الذي كل شيء دونه"), ("الحفيظ", "الذي يحفظ عباده وأعمالهم"), ("المقيت", "الذي يوصل الأقوات إلى خلقه"), ("الحسيب", "الكافي عباده، المحاسب لهم"),
        ("الجليل", "ذو الجلال والكمال"), ("الكريم", "كثير الخير والعطاء"), ("الرقيب", "المطّلع على كل شيء"), ("المجيب", "الذي يجيب دعاء من دعاه"),
        ("الواسع", "الذي وسع كل شيء رحمة وعلمًا"), ("الحكيم", "الذي يضع الأشياء مواضعها"), ("الودود", "المحب لأوليائه، المحبوب لهم"), ("المجيد", "الواسع الكرم، العظيم الشأن"),
        ("الباعث", "الذي يبعث الخلق يوم القيامة"), ("الشهيد", "الحاضر الذي لا يغيب عنه شيء"), ("الحق", "الثابت الذي لا شك فيه"), ("الوكيل", "الكفيل بأرزاق العباد ومصالحهم"),
        ("القوي", "صاحب القدرة التامة"), ("المتين", "الشديد القوة"), ("الولي", "الناصر لعباده المؤمنين"), ("الحميد", "المحمود في ذاته وصفاته وأفعاله"),
        ("المحصي", "الذي أحصى كل شيء عددًا"), ("المبدئ", "الذي بدأ الخلق"), ("المعيد", "الذي يعيد الخلق بعد الموت"), ("المحيي", "الذي يحيي الموتى"),
        ("المميت", "الذي يميت الأحياء"), ("الحي", "الحي الذي لا يموت"), ("القيوم", "القائم بنفسه، المقيم لغيره"), ("الواجد", "الغني الذي لا يعوزه شيء"),
        ("الماجد", "الكامل في الشرف والكرم"), ("الواحد", "المتفرد بالوحدانية"), ("الأحد", "الذي لا شريك له ولا نظير"), ("الصمد", "الذي يُقصد في الحوائج"),
        ("القادر", "الذي لا يعجزه شيء"), ("المقتدر", "التام القدرة"), ("المقدم", "الذي يقدم من يشاء بحكمته"), ("المؤخر", "الذي يؤخر من يشاء بحكمته"),
        ("الأول", "الذي ليس قبله شيء"), ("الآخر", "الذي ليس بعده شيء"), ("الظاهر", "الذي ليس فوقه شيء"), ("الباطن", "الذي ليس دونه شيء"),
        ("الوالي", "المالك المتصرف في الأمور"), ("المتعالي", "المتنزه عن صفات المخلوقين"), ("البر", "المحسن إلى عباده"), ("التواب", "الذي يقبل توبة التائبين"),
        ("المنتقم", "الذي ينتقم من المعاندين"), ("العفو", "الذي يمحو الذنوب"), ("الرؤوف", "شديد الرحمة بعباده"), ("مالك الملك", "الذي يملك الملك كله"),
        ("ذو الجلال والإكرام", "المستحق للتعظيم والإكرام"), ("المقسط", "العادل في حكمه"), ("الجامع", "الذي يجمع الخلق ليوم لا ريب فيه"), ("الغني", "المستغني عن كل ما سواه"),
        ("المغني", "الذي يغني من يشاء من عباده"), ("المانع", "الذي يمنع ما يشاء بحكمته"), ("الضار", "الذي يقدّر الضر بحكمته"), ("النافع", "الذي يوصل النفع إلى من يشاء"),
        ("النور", "نور السماوات والأرض"), ("الهادي", "الذي يهدي القلوب إلى الحق"), ("البديع", "الخالق على غير مثال سابق"), ("الباقي", "الدائم الذي لا يفنى"),
        ("الوارث", "الباقي بعد فناء الخلق"), ("الرشيد", "الذي يرشد الخلق إلى مصالحهم"), ("الصبور", "الذي لا يعاجل العصاة بالعقوبة")]
}
