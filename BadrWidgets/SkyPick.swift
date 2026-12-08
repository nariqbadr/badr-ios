import SwiftUI

/// The sky behind the prayer card and the prayer widgets: a photographed sky for the time of day (from the day's prayer
/// times) and the weather at the place (Open-Meteo's WMO code) — the same rules as the website and the Android app.
/// (In the widget folder: the app compiles this file too, so the card and the widgets choose alike.)
enum SkyPick {
    /// the last weather at the place, shared by the app with the widgets (App Group «w_wx»)
    struct Wx: Codable, Equatable { var code: Int; var t: Double; var feel: Double; var hi: Double; var lo: Double; var at: Double }

    /// the time slot: dawn, sunrise, day, afternoon, sunset, dusk, night
    static func slot(_ times: [String: Date], _ now: Date) -> String {
        guard let fajr = times["fajr"], let sunrise = times["sunrise"], let asr = times["asr"], let maghrib = times["maghrib"], let isha = times["isha"] else { return "day" }
        if now >= fajr && now < sunrise { return "dawn" }
        if now >= sunrise && now < sunrise.addingTimeInterval(45 * 60) { return "sunrise" }
        if now >= sunrise.addingTimeInterval(45 * 60) && now < asr { return "day" }
        if now >= asr && now < maghrib.addingTimeInterval(-25 * 60) { return "afternoon" }
        if now >= maghrib.addingTimeInterval(-25 * 60) && now < maghrib.addingTimeInterval(20 * 60) { return "sunset" }
        if now >= maghrib.addingTimeInterval(20 * 60) && now < isha.addingTimeInterval(30 * 60) { return "dusk" }
        return "night"
    }
    /// the moments the slot changes (for the widgets' timelines)
    static func edges(_ times: [String: Date]) -> [Date] {
        var d: [Date] = []
        if let x = times["fajr"] { d.append(x) }
        if let x = times["sunrise"] { d += [x, x.addingTimeInterval(45 * 60)] }
        if let x = times["asr"] { d.append(x) }
        if let x = times["maghrib"] { d += [x.addingTimeInterval(-25 * 60), x.addingTimeInterval(20 * 60)] }
        if let x = times["isha"] { d.append(x.addingTimeInterval(30 * 60)) }
        return d
    }
    /// clear, partly, overcast, fog, rain (no weather: clear)
    static func cls(_ code: Int?) -> String {
        guard let c = code else { return "clear" }
        switch c {
        case 0, 1: return "clear"
        case 2: return "partly"
        case 3, 71...77, 85, 86: return "overcast"
        case 45, 48: return "fog"
        case 51...67, 80...82, 95...99: return "rain"
        default: return "clear"
        }
    }
    /// the picture's key (Resources/Sky/sky-<key>.jpg)
    static func key(slot: String, cls: String) -> String {
        switch cls {
        case "rain": return ["day", "afternoon", "sunrise"].contains(slot) ? "rain" : "rain_night"
        case "fog": return ["dawn", "sunrise", "day", "afternoon"].contains(slot) ? "fog" : slot == "night" ? "night_overcast" : slot
        case "overcast": return ["day", "afternoon"].contains(slot) ? "day_cloudy" : slot == "night" ? "night_overcast" : slot
        case "partly": return slot == "day" ? "day_cloudy" : slot == "night" ? "night_clouds" : slot
        default: return slot == "day" ? "day_clear" : slot == "night" ? "night_clear" : slot
        }
    }
    /// the moon is drawn on these pictures
    static func moonOn(_ key: String) -> Bool { ["dusk", "night_clear", "night_clouds"].contains(key) }
    /// the ground under the sky and the accent of the ring, for each picture
    static let colours: [String: (UInt32, UInt32)] = [
        "dawn": (0xFF182233, 0xFFB9C8FF), "sunrise": (0xFF3D312B, 0xFFFFC27A), "day_clear": (0xFF2A3A46, 0xFFFFE6A8), "day_cloudy": (0xFF3B3A3D, 0xFFE6EEF7),
        "afternoon": (0xFF352B1F, 0xFFFFC27A), "sunset": (0xFF2F1A17, 0xFFFFB37A), "dusk": (0xFF211A27, 0xFFD6B8FF), "night_clear": (0xFF0E0E15, 0xFFB9C8FF),
        "night_clouds": (0xFF0D0F16, 0xFFB9C8FF), "night_overcast": (0xFF0F0F15, 0xFFC9D2E0), "rain": (0xFF26272D, 0xFFD3DEEA), "rain_night": (0xFF1D1716, 0xFFC9D2E0),
        "fog": (0xFF373942, 0xFFE3E7EC)]
    static func ground(_ key: String) -> Color { Color(hex: colours[key]?.0 ?? 0xFF121530) }
    static func accent(_ key: String) -> Color { Color(hex: colours[key]?.1 ?? 0xFFE9B48C) }
    /// the words for the weather (keys of the translations)
    static func text(_ code: Int) -> String {
        switch code {
        case 0, 1: return "صافٍ"
        case 2: return "غائم جزئيًا"
        case 3: return "غائم"
        case 45, 48: return "ضباب"
        case 51...57: return "رذاذ"
        case 61, 80: return "أمطار خفيفة"
        case 63, 81, 66, 67: return "أمطار"
        case 65, 82: return "أمطار غزيرة"
        case 71...77, 85, 86: return "ثلوج"
        case 95...99: return "عاصفة رعدية"
        default: return "صافٍ"
        }
    }
    /// the weather's symbol (SF Symbols, outlined in white as on the website), the moon on a clear night
    static func symbol(_ code: Int, night: Bool) -> String {
        switch cls(code) {
        case "partly": return night ? "cloud.moon" : "cloud.sun"
        case "overcast": return (71...77).contains(code) || code == 85 || code == 86 ? "snowflake" : "cloud"
        case "fog": return "cloud.fog"
        case "rain": return (95...99).contains(code) ? "cloud.bolt.rain" : "cloud.rain"
        default: return night ? "moon" : "sun.max"
        }
    }
    static func isNight(_ slot: String) -> Bool { ["dusk", "night"].contains(slot) }
    /// a night picture (the weather's symbol shows the moon, not the sun)
    static func nightKey(_ key: String) -> Bool { key.hasPrefix("night") || key == "dusk" || key == "rain_night" }
    /// the lit part of the moon on this Hijri day, in a circle of radius r at c (waxing: lit on the right)
    static func moonLit(day: Int, c: CGPoint, r: CGFloat) -> Path {
        let f = (Double(max(1, min(30, day))) - 0.5) / 29.53, k = CGFloat(cos(2 * .pi * f)), waxing = f < 0.5
        var lit = Path(), back: [CGPoint] = []
        for i in 0...40 {
            let y = -r + 2 * r * CGFloat(i) / 40, limb = sqrt(max(0, r * r - y * y))
            let p = CGPoint(x: c.x + (waxing ? limb : -limb), y: c.y + y)
            if i == 0 { lit.move(to: p) } else { lit.addLine(to: p) }
            back.append(CGPoint(x: c.x + (waxing ? limb * k : -limb * k), y: c.y + y))
        }
        for p in back.reversed() { lit.addLine(to: p) }
        lit.closeSubpath()
        return lit
    }
    static func litFraction(_ day: Int) -> Double { let f = (Double(max(1, min(30, day))) - 0.5) / 29.53; return (1 - cos(2 * .pi * f)) / 2 }
    static func hijriDay(_ d: Date) -> Int { Calendar(identifier: .islamicUmmAlQura).component(.day, from: d) }
}

/// A sky photo filling its frame, bottom aligned, with the moon at its phase on the night pictures.
struct SkyPhotoView: View {
    let key: String
    var moonDay: Int = 15
    /// the widget's smaller copies («wsky-…»)
    var small = false
    /// where the moon is (fractions of the width and the height) and its radius (fraction of the width)
    var moonAt = CGPoint(x: 0.52, y: 0.17)
    var moonR: CGFloat = 0.033
    var body: some View {
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            ZStack(alignment: .topLeading) {
                if let img = SkyImages.sky(key, small: small) {
                    // 8 Dec: the sky only (the widgets and the app) — the photo without the dark line of sea at its foot
                    Image(uiImage: img).resizable().scaledToFill().frame(width: w, height: h, alignment: .bottom).clipped()
                } else { SkyPick.ground(key) }
                if SkyPick.moonOn(key) && SkyPick.litFraction(moonDay) >= 0.04, let moon = SkyImages.image("moon", small: small, ext: "png") {
                    let r = max(9, w * moonR), c = CGPoint(x: w * moonAt.x, y: h * moonAt.y)
                    Canvas { ctx, _ in
                        ctx.fill(Path(ellipseIn: CGRect(x: c.x - r * 3.2, y: c.y - r * 3.2, width: r * 6.4, height: r * 6.4)),
                                 with: .radialGradient(Gradient(colors: [Color(red: 0.91, green: 0.93, blue: 0.99).opacity(0.28), .clear]), center: c, startRadius: 0, endRadius: r * 3.2))
                        let im = ctx.resolve(Image(uiImage: moon)), box = CGRect(x: c.x - r * 1.08, y: c.y - r * 1.08, width: r * 2.16, height: r * 2.16)
                        var dark = ctx; dark.clip(to: Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2))); dark.opacity = 0.07; dark.draw(im, in: box)
                        var lit = ctx; lit.clip(to: SkyPick.moonLit(day: moonDay, c: c, r: r)); lit.draw(im, in: box)
                    }.frame(width: w, height: h)
                }
            }
            .environment(\.layoutDirection, .leftToRight)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// The sky pictures, read once (the widget's own smaller ones in the widget).
enum SkyImages {
    nonisolated(unsafe) private static var cache: [String: UIImage] = [:]
    private static let lock = NSLock()
    static func image(_ key: String, small: Bool, ext: String = "jpg") -> UIImage? {
        let name = (small ? "wsky-" : "sky-") + key
        lock.lock(); defer { lock.unlock() }
        if let i = cache[name] { return i }
        guard let p = Bundle.main.path(forResource: name, ofType: ext), let i = UIImage(contentsOfFile: p) else { return nil }
        cache[name] = i; return i
    }
    /// 8 Dec: the photo without its foot: every sky ends in a dark line of sea (up to a fifth of the height) that showed
    /// as a black band under the times — the top 77% is kept, then drawn bottom aligned as before
    static func sky(_ key: String, small: Bool) -> UIImage? {
        let name = (small ? "wsky-" : "sky-") + key + "#cut"
        lock.lock(); if let i = cache[name] { lock.unlock(); return i }; lock.unlock()
        guard let full = image(key, small: small), let cg = full.cgImage else { return nil }
        let keep = Int(CGFloat(cg.height) * 0.77)
        guard let top = cg.cropping(to: CGRect(x: 0, y: 0, width: cg.width, height: keep)) else { return full }
        let i = UIImage(cgImage: top, scale: full.scale, orientation: full.imageOrientation)
        lock.lock(); cache[name] = i; lock.unlock(); return i
    }
}
