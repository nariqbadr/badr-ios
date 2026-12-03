import SwiftUI

// The home page's new look: the sky over the Haram that wears the next prayer's colour, the imam's photo struck in gold
// like a coin inside an eight-pointed star, the moon of the Hijri day, and the two dates written as one line.

// MARK: shapes

/// The eight-pointed star (two squares, one turned): the imam's medal.
struct EightStar: Shape {
    func path(in r: CGRect) -> Path {
        let pts: [(CGFloat, CGFloat)] = [(0.5, 0), (0.635, 0.174), (0.854, 0.146), (0.826, 0.365), (1, 0.5), (0.826, 0.635), (0.854, 0.854), (0.635, 0.826),
                                          (0.5, 1), (0.365, 0.826), (0.146, 0.854), (0.174, 0.635), (0, 0.5), (0.174, 0.365), (0.146, 0.146), (0.365, 0.174)]
        var p = Path()
        for (i, q) in pts.enumerated() {
            let pt = CGPoint(x: r.minX + q.0 * r.width, y: r.minY + q.1 * r.height)
            if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        p.closeSubpath(); return p
    }
}

/// The Haram on the horizon: minarets, domes and the clock tower (drawn on a 390 × 96 grid, scaled to the width, sitting on the bottom).
struct Skyline: Shape {
    static let tower: CGFloat = 190
    /// below 1: the skyline squashed to fit a short card
    var vScale: CGFloat = 1
    func path(in r: CGRect) -> Path {
        let s = r.width / 390, base = r.maxY, sv = s * vScale
        func P(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * s, y: base - (96 - y) * sv) }
        var p = Path()
        func poly(_ q: [(CGFloat, CGFloat)]) { p.move(to: P(q[0].0, q[0].1)); for v in q.dropFirst() { p.addLine(to: P(v.0, v.1)) }; p.closeSubpath() }
        let B: CGFloat = 96
        poly([(0, B), (0, B - 9), (390, B - 9), (390, B)])
        for (x, w, h) in [(34, 32, 13), (298, 40, 16), (228, 32, 12), (118, 32, 12)] as [(CGFloat, CGFloat, CGFloat)] {
            p.move(to: P(x, B - 9)); p.addQuadCurve(to: P(x + w, B - 9), control: P(x + w / 2, B - 9 - h * 2)); p.closeSubpath()
        }
        for (x, h) in [(14, 30), (56, 36), (92, 33), (126, 38), (256, 38), (288, 33), (350, 36), (378, 30)] as [(CGFloat, CGFloat)] {
            poly([(x - 2.2, B), (x - 2.2, B - h), (x, B - h - h * 0.09), (x + 2.2, B - h), (x + 2.2, B)])
            poly([(x - 3.4, B - h * 0.55), (x + 3.4, B - h * 0.55), (x + 3.4, B - h * 0.55 + 2.2), (x - 3.4, B - h * 0.55 + 2.2)])
            poly([(x - 3, B - h * 0.8), (x + 3, B - h * 0.8), (x + 3, B - h * 0.8 + 1.8), (x - 3, B - h * 0.8 + 1.8)])
        }
        let t = Skyline.tower
        poly([(t - 30, B), (t - 30, B - 18), (t + 30, B - 18), (t + 30, B)])
        poly([(t - 10, B - 18), (t - 10, B - 56), (t + 10, B - 56), (t + 10, B - 18)])
        poly([(t - 12, B - 56), (t - 12, B - 74), (t + 12, B - 74), (t + 12, B - 56)])
        poly([(t - 11, B - 74), (t - 6, B - 84), (t + 6, B - 84), (t + 11, B - 74)])
        poly([(t - 1.4, B - 84), (t, B - 96), (t + 1.4, B - 84)])
        return p
    }
}

// MARK: the imam's medal

/// The imam's photo struck in gold, like the portrait on a coin, inside the eight-pointed star (his initial when there is no photo).
struct ImamMedal: View {
    let photo: String?
    var initial: String = "؟"
    var size: CGFloat = 46
    @State private var img: UIImage?
    /// the metal follows the person's colour (gold with emerald, silver with silver, …)
    @Environment(\.pal) private var c
    private var ink: Color { c.gold.mix(.black, 0.62) }
    var body: some View {
        ZStack {
            EightStar().fill(LinearGradient(colors: [c.gold.mix(.white, 0.5), c.gold.mix(.black, 0.3)], startPoint: .topLeading, endPoint: .bottomTrailing))
                .frame(width: size + 6, height: size + 6)
            face.frame(width: size, height: size).clipShape(EightStar())
        }
        .shadow(color: .black.opacity(0.45), radius: 7, y: 4)
        .task(id: photo) {
            guard let u = Repo.media(photo) else { img = nil; return }
            if let i = ImageCache.shared.cached(u) { img = i; return }
            img = await ImageCache.shared.load(u)
        }
    }
    private var face: some View {
        ZStack {
            RadialGradient(colors: [c.gold.mix(.white, 0.55), c.gold, c.gold.mix(.black, 0.38)], center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: size * 0.8)
            if let img {
                // the face sits in the upper part of most photos: the crop keeps the top
                Image(uiImage: img).resizable().scaledToFill().frame(width: size, height: size, alignment: .top).clipped()
                    .grayscale(1).contrast(1.35).brightness(0.04).blendMode(.multiply)
            } else if photo == nil || photo?.isEmpty == true {
                // no imam named yet: the app's emblem engraved in the gold
                Image("Logo").renderingMode(.template).resizable().scaledToFit().padding(size * 0.2).foregroundStyle(ink.opacity(0.85))
            } else {
                Text(initial).font(F.amiri(size * 0.42, bold: true)).foregroundStyle(ink)
            }
            // the fine engraved rings of a coin
            Canvas { ctx, sz in
                let c = CGPoint(x: sz.width / 2, y: sz.height * 0.6)
                var r: CGFloat = 2.3
                while r < sz.width {
                    ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)), with: .color(ink.opacity(0.13)), lineWidth: 0.6)
                    r += 2.6
                }
            }.blendMode(.multiply)
        }.compositingGroup()
    }
}

// MARK: the moon

/// The moon as it is on this night of the Hijri month: lit on the right while it grows, on the left while it wanes.
struct MoonPhase: View {
    let day: Int
    var size: CGFloat = 26
    var body: some View {
        Canvas { ctx, sz in
            let r = sz.width / 2 - 1, c = CGPoint(x: sz.width / 2, y: sz.height / 2)
            ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)), with: .color(Color(hex: 0xFF1C1D24)))
            ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)), with: .color(Color(hex: 0x2EE3C88D)), lineWidth: 0.6)
            let f = (Double(max(1, min(30, day))) - 0.5) / 29.53, k = CGFloat(cos(2 * .pi * f)), waxing = f < 0.5
            var lit = Path(), back: [CGPoint] = []
            let n = 40
            for i in 0...n {
                let y = -r + 2 * r * CGFloat(i) / CGFloat(n), limb = sqrt(max(0, r * r - y * y))
                let edge = waxing ? limb : -limb, term = waxing ? limb * k : -limb * k
                let p1 = CGPoint(x: c.x + edge, y: c.y + y)
                if i == 0 { lit.move(to: p1) } else { lit.addLine(to: p1) }
                back.append(CGPoint(x: c.x + term, y: c.y + y))
            }
            for p in back.reversed() { lit.addLine(to: p) }
            lit.closeSubpath()
            var glow = ctx; glow.addFilter(.blur(radius: 1.6)); glow.opacity = 0.5
            glow.fill(lit, with: .color(Color(hex: 0xFFF3DFA8)))
            ctx.fill(lit, with: .radialGradient(Gradient(colors: [Color(hex: 0xFFFFF6DC), Color(hex: 0xFFCDB37A)]), center: CGPoint(x: c.x - r * 0.3, y: c.y - r * 0.3), startRadius: 0, endRadius: r * 1.6))
            var craters = ctx; craters.clip(to: lit)
            for (x, y, rr) in [(-0.38, -0.31, 0.15), (-0.5, 0.21, 0.1), (-0.23, 0.5, 0.18), (0.3, -0.2, 0.12), (0.4, 0.35, 0.1)] as [(CGFloat, CGFloat, CGFloat)] {
                craters.fill(Path(ellipseIn: CGRect(x: c.x + x * r - rr * r, y: c.y + y * r - rr * r, width: rr * r * 2, height: rr * r * 2)), with: .color(Color(hex: 0x38785F32)))
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// MARK: the dates under the greeting

/// «الأربعاء | 🌓 22 جمادى الآخرة 1448 هـ  الموافق  2 ديسمبر 2026 م»
struct DatesRow: View {
    @Environment(\.pal) private var c
    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { tl in
            // 2.10.193: in languages with long month names (French: «joumada ath-thania», «décembre») the row was wider than
            // the screen and pushed the whole home page sideways; it now takes the first form that fits: whole, without
            // «الموافق», then a little smaller
            ViewThatFits(in: .horizontal) {
                row(tl.date, 1, true); row(tl.date, 1, false); row(tl.date, 0.85, false); row(tl.date, 0.72, false)
            }
            .accessibilityElement(children: .combine)
        }
    }
    private func row(_ d: Date, _ k: CGFloat, _ soit: Bool) -> some View {
            HStack(alignment: .center, spacing: 10 * k) {
                Text(fmt(d, "EEEE", hijri: false)).font(F.amiri(21 * k, bold: true)).foregroundStyle(c.gold2).lineLimit(1).fixedSize()
                LinearGradient(colors: [c.gold2.opacity(0), c.gold2.opacity(0.5), c.gold2.opacity(0)], startPoint: .top, endPoint: .bottom).frame(width: 1, height: 32 * k)
                HStack(spacing: 7 * k) {
                    MoonPhase(day: Int(fmt(d, "d", hijri: true, latin: true)) ?? 15)
                    Text(fmt(d, "d", hijri: true)).font(F.amiri(29 * k, bold: true)).foregroundStyle(c.gold2).fixedSize()
                    VStack(alignment: .leading, spacing: 0) {
                        Text(fmt(d, "MMMM", hijri: true)).font(F.plex(12.5 * k, .semibold)).foregroundStyle(c.text.opacity(0.92)).lineLimit(1)
                        Text(fmt(d, "y", hijri: true) + tr(" هـ")).font(F.plex(10.5 * k, .medium)).foregroundStyle(c.muted).lineLimit(1)
                    }.fixedSize()
                }
                if soit { Text(tr("الموافق")).font(F.plex(10.5 * k)).foregroundStyle(c.muted.opacity(0.85)).lineLimit(1).fixedSize() }
                HStack(spacing: 7 * k) {
                    Text(fmt(d, "d", hijri: false)).font(F.amiri(29 * k, bold: true)).foregroundStyle(c.text).fixedSize()
                    VStack(alignment: .leading, spacing: 0) {
                        Text(fmt(d, "MMMM", hijri: false)).font(F.plex(12.5 * k, .semibold)).foregroundStyle(c.text.opacity(0.92)).lineLimit(1)
                        Text(L.ar ? fmt(d, "y", hijri: false) + " م" : tr("{0} ميلادي", fmt(d, "y", hijri: false))).font(F.plex(10.5 * k, .medium)).foregroundStyle(c.muted).lineLimit(1)
                    }.fixedSize()
                }
                Spacer(minLength: 0)
            }
    }
    private func fmt(_ d: Date, _ f: String, hijri: Bool, latin: Bool = false) -> String {
        let x = DateFormatter()
        x.calendar = Calendar(identifier: hijri ? .islamicUmmAlQura : .gregorian)
        x.locale = latin ? Locale(identifier: "en_US_POSIX") : L.locale
        x.dateFormat = f
        return x.string(from: d)
    }
}

// MARK: the sky of each prayer

/// The sky at each prayer's time: its colours from the top to the horizon, the glow on the horizon, the ground under it,
/// the accent of the ring and the day line, the stars, and the sun or the moon.
struct Sky {
    enum Orb { case none, sun(x: CGFloat, y: CGFloat, core: CGFloat, halo: CGFloat, color: Color), moon(x: CGFloat, y: CGFloat, size: CGFloat) }
    let g: [Color], glow: [Color], ground: Color, acc: Color, stars: Double, sil: Color, orb: Orb
    static func of(_ k: String) -> Sky {
        func h(_ v: UInt32, _ a: Double = 1) -> Color { Color(hex: 0xFF000000 | v).opacity(a) }
        switch k {
        case "dhuhr": return Sky(g: [h(0x173C66), h(0x2F6496), h(0x7FA9CF)], glow: [h(0xEBF0F5, 0.7), h(0xA0C8E6, 0)], ground: h(0x14283F), acc: h(0xBFE0F6), stars: 0, sil: h(0x102238),
                                 orb: .sun(x: 0.536, y: 64, core: 16, halo: 40, color: h(0xFFF8E1)))
        case "asr": return Sky(g: [h(0x2A2238), h(0x6B4E3A), h(0xC89254)], glow: [h(0xFFD696, 0.85), h(0xC88C50, 0)], ground: h(0x2A2118), acc: h(0xF2C98A), stars: 0, sil: h(0x21190F),
                               orb: .sun(x: 0.6, y: 120, core: 15, halo: 36, color: h(0xFFE6B0)))
        case "maghrib": return Sky(g: [h(0x1A1430), h(0x4E2442), h(0xB4483C)], glow: [h(0xFF9A55), h(0xDC503C, 0.8), h(0x782846, 0)], ground: h(0x1F1322), acc: h(0xFFB37A), stars: 0.35, sil: h(0x170D18),
                                   orb: .sun(x: 0.838, y: 210, core: 30, halo: 58, color: h(0xFFD08A)))
        case "isha": return Sky(g: [h(0x05070F), h(0x0B1124), h(0x16203F)], glow: [h(0x5A6EB4, 0.55), h(0x283264, 0)], ground: h(0x0A0E1C), acc: h(0xC9D3F2), stars: 1, sil: h(0x060812),
                                orb: .moon(x: 0.466, y: 61, size: 34))
        default: return Sky(g: [h(0x0A0E26), h(0x1A1F48), h(0x3B3466)], glow: [h(0xE7A27A), h(0xC46E78, 0.75), h(0x503C78, 0)], ground: h(0x121530), acc: h(0xE9B48C), stars: 0.8, sil: h(0x0D1028), orb: .none)
        }
    }
}

/// The sky part of the prayer card: the gradient, the stars, the glow on the horizon, the sun or the moon, and the Haram's skyline.
struct SkyBackdrop: View {
    let sky: Sky
    /// a short card (the prayer page's list): the sun, the moon and the skyline drawn smaller to fit it
    var compact = false
    @Environment(\.layoutDirection) private var dir
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, hgt = geo.size.height
            let k: CGFloat = compact ? min(1, max(0.5, hgt / 212)) : 1
            let vs: CGFloat = compact ? min(1, hgt * 0.42 / (96 * w / 390)) : 1
            ZStack(alignment: .topLeading) {
                LinearGradient(stops: [.init(color: sky.g[0], location: 0), .init(color: sky.g[1], location: 0.52), .init(color: sky.g[2], location: 1)], startPoint: .top, endPoint: .bottom)
                if sky.stars > 0 { stars(w, hgt) }
                EllipticalGradient(colors: sky.glow + [.clear], center: .center, startRadiusFraction: 0, endRadiusFraction: 0.5)
                    .frame(width: w * 1.2, height: 150).blur(radius: 18).position(x: w / 2, y: hgt + 5)
                orb(w, k: k, hgt: hgt)
                Skyline(vScale: vs).fill(sky.sil).frame(width: w, height: hgt)
                // the clock's face, lit
                let s = w / 390
                Circle().fill(Color(hex: 0x1FFFECBE)).frame(width: 20 * s * vs, height: 20 * s * vs).position(x: Skyline.tower * s, y: hgt - 65 * s * vs)
                Circle().fill(Color(hex: 0x99FFECBE)).frame(width: 10.4 * s * vs, height: 10.4 * s * vs).position(x: Skyline.tower * s, y: hgt - 65 * s * vs)
            }
            .environment(\.layoutDirection, .leftToRight)
        }
        .allowsHitTesting(false)
    }
    private func stars(_ w: CGFloat, _ hgt: CGFloat) -> some View {
        Canvas { ctx, _ in
            var r: UInt32 = 7
            func R() -> CGFloat { r = (r &* 9301 &+ 49297) % 233280; return CGFloat(r) / 233280 }
            for _ in 0..<46 {
                let x: CGFloat = R() * w, yf: Double = Double(R()) * 0.62, br: Double = 0.25 + Double(R()) * 0.75
                let a: Double = br * sky.stars * (1.0 - yf / 0.7), big = R() < 0.15
                let rad: CGFloat = big ? 1.6 : 1
                ctx.fill(Path(ellipseIn: CGRect(x: x - rad, y: CGFloat(yf) * hgt - rad, width: rad * 2, height: rad * 2)), with: .color(.white.opacity(a)))
            }
        }
    }
    @ViewBuilder private func orb(_ w: CGFloat, k: CGFloat = 1, hgt: CGFloat = 212) -> some View {
        // the sun and the moon stay between the name and the ring: mirrored when the page reads left to right
        let flip = dir == .leftToRight
        switch sky.orb {
        case .none: EmptyView()
        case let .sun(x, y, core, halo, color):
            // a short card: the sun beside the bell, clear of the name
            let px = compact ? (flip ? 0.6 : 0.4) * w : (flip ? 1 - x : x) * w
            ZStack {
                Circle().fill(RadialGradient(colors: [color.opacity(0.35), color.opacity(0)], center: .center, startRadius: core * k, endRadius: halo * k)).frame(width: halo * 2 * k, height: halo * 2 * k)
                Circle().fill(color).frame(width: core * 2 * k, height: core * 2 * k)
            }.position(x: px, y: y * hgt / 212)
        case let .moon(x, y, size):
            let px = compact ? (flip ? 0.6 : 0.4) * w : (flip ? 1 - x : x) * w
            Crescent(color: Color(hex: 0xFFE8ECF8)).frame(width: size * k, height: size * k).shadow(color: Color(hex: 0x73DCE6FF), radius: 7).position(x: px, y: y * hgt / 212)
        }
    }
}

/// A crescent (the night's moon in the sky): a disc with a smaller disc taken out of it.
struct Crescent: View {
    let color: Color
    var body: some View {
        GeometryReader { g in
            let d = g.size.width
            Circle().fill(color)
                .mask {
                    ZStack {
                        Circle()
                        Circle().frame(width: d * 0.82, height: d * 0.82).offset(x: d * 0.26, y: -d * 0.16).blendMode(.destinationOut)
                    }.compositingGroup()
                }
        }
    }
}

// MARK: the little icons of duha and the night

struct SunIcon: View {
    let color: Color
    var body: some View {
        Canvas { ctx, sz in
            let s = sz.width / 28
            ctx.fill(Path(ellipseIn: CGRect(x: 8.5 * s, y: 11.5 * s, width: 11 * s, height: 11 * s)), with: .color(color))
            var r = Path()
            for (a, b) in [((14, 6), (14, 9)), ((5, 17), (3, 17)), ((25, 17), (23, 17)), ((7.6, 10.6), (6.2, 9.2)), ((20.4, 10.6), (21.8, 9.2)), ((3, 22), (25, 22))] as [((CGFloat, CGFloat), (CGFloat, CGFloat))] {
                r.move(to: CGPoint(x: a.0 * s, y: a.1 * s)); r.addLine(to: CGPoint(x: b.0 * s, y: b.1 * s))
            }
            ctx.stroke(r, with: .color(color), style: StrokeStyle(lineWidth: 1.6 * s, lineCap: .round))
        }.frame(width: 26, height: 26)
    }
}
