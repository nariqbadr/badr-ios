import SwiftUI
import UIKit

// 7 Dec: «الويدجت الخاص» — designs of one's own, or ready ones on real photographs (the clock tower at night, the green
// dome, Madinah at night, the Prophet's Mosque's arcades, the mataf, the Haram at night). One widget («custom») shows the
// design chosen in «تعديل الأداة». This file is compiled into the app as well, so the gallery and the builder draw
// exactly what the home screen will.

/// a design: its picture, what it shows, its accent, how dark the shade over the picture is, the frame and the font
struct WDesign: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    /// a photo's key (WDPhotos), «user» (the person's own picture) or «ink» (a plain colour)
    var bg: String
    /// «times» (the five prayers), «next» (the next prayer, large), «date» (the Hijri date), «ayah» (the ayah of the day)
    var show: String
    /// the accent (RRGGBB)
    var accent: String
    /// the shade over the picture, 0.3 … 1
    var dim: Double = 0.85
    var frame: Bool = true
    /// «plex» or «amiri» for the titles
    var font: String = "amiri"
    /// the plain colour behind, for «ink» (RRGGBB)
    var ink: String = "0E1714"
    var mine: Bool = false

    var accentColor: Color { Color(wdHex: accent) }
}

extension Color {
    init(wdHex h: String) {
        let v = UInt32(h.replacingOccurrences(of: "#", with: ""), radix: 16) ?? 0xC9A45C
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

/// the photographs that come with the app
enum WDPhotos {
    struct P { let key: String; let name: String; let file: String; let large: String; let focus: CGPoint; let focusLarge: CGPoint; let accent: String }
    static let all: [P] = [
        P(key: "clockn", name: "برج الساعة", file: "wp-clockn1", large: "wp-clockn1", focus: CGPoint(x: 0.5, y: 0.44), focusLarge: CGPoint(x: 0.5, y: 0.42), accent: "7CE3A4"),
        P(key: "dome", name: "القبة الخضراء", file: "wp-dome", large: "wp-dome", focus: CGPoint(x: 0.32, y: 0.56), focusLarge: CGPoint(x: 0.4, y: 0.5), accent: "8FE0B0"),
        P(key: "madnight", name: "ليل المدينة", file: "wp-madnight", large: "wp-madnight", focus: CGPoint(x: 0.55, y: 0.52), focusLarge: CGPoint(x: 0.55, y: 0.52), accent: "F1DDA2"),
        P(key: "columns", name: "أروقة النبوي", file: "wp-columns", large: "wp-columns", focus: CGPoint(x: 0.5, y: 0.45), focusLarge: CGPoint(x: 0.5, y: 0.45), accent: "F3D08A"),
        P(key: "mataf", name: "المطاف", file: "wp-mataf", large: "wp-mataf", focus: CGPoint(x: 0.4, y: 0.24), focusLarge: CGPoint(x: 0.4, y: 0.22), accent: "E8E1CF"),
        P(key: "haramn", name: "الحرم ليلًا", file: "wp-haramn", large: "wp-haramn", focus: CGPoint(x: 0.5, y: 0.45), focusLarge: CGPoint(x: 0.5, y: 0.42), accent: "BFE3FF")]
    static func of(_ k: String) -> P? { all.first { $0.key == k } }
}

enum WDSize: String, CaseIterable { case small, medium, large
    /// the widget's size in points (an average iPhone), for the previews
    var box: CGSize { switch self { case .small: CGSize(width: 158, height: 158); case .medium: CGSize(width: 338, height: 158); case .large: CGSize(width: 338, height: 354) } }
}

/// the designs: the ready ones and the person's own (App Group «w_designs»; their own pictures «w_dimg_<id>»)
enum WDStore {
    static let group = "group.com.bawazirquran.app"
    static var d: UserDefaults? { UserDefaults(suiteName: group) }
    static let ready: [WDesign] = [
        WDesign(id: "r-clock", name: "برج الساعة", bg: "clockn", show: "times", accent: "7CE3A4", dim: 0.9),
        WDesign(id: "r-dome", name: "القبة الخضراء", bg: "dome", show: "next", accent: "FFFFFF", dim: 0.8),
        WDesign(id: "r-madnight", name: "ليل المدينة", bg: "madnight", show: "times", accent: "F1DDA2", dim: 0.9),
        WDesign(id: "r-columns", name: "أروقة النبوي", bg: "columns", show: "date", accent: "F3D08A", dim: 0.9),
        WDesign(id: "r-mataf", name: "المطاف", bg: "mataf", show: "ayah", accent: "E8E1CF", dim: 0.95),
        WDesign(id: "r-haramn", name: "الحرم ليلًا", bg: "haramn", show: "next", accent: "BFE3FF", dim: 0.85)]
    static var mine: [WDesign] { d?.data(forKey: "w_designs").flatMap { try? JSONDecoder().decode([WDesign].self, from: $0) } ?? [] }
    static var all: [WDesign] { mine + ready }
    static func find(_ id: String?) -> WDesign { all.first { $0.id == id } ?? ready[0] }
    static func save(_ x: WDesign) {
        var l = mine; var x = x; x.mine = true
        if let i = l.firstIndex(where: { $0.id == x.id }) { l[i] = x } else { l.insert(x, at: 0) }
        if let v = try? JSONEncoder().encode(l) { d?.set(v, forKey: "w_designs") }
    }
    static func remove(_ id: String) {
        let l = mine.filter { $0.id != id }
        if let v = try? JSONEncoder().encode(l) { d?.set(v, forKey: "w_designs") }
        d?.removeObject(forKey: "w_dimg_" + id)
    }
    /// the person's picture, made small enough for a widget (1100 px on its short side)
    static func setPicture(_ id: String, _ img: UIImage) {
        let s = min(1, 1100 / max(1, min(img.size.width, img.size.height)))
        let size = CGSize(width: (img.size.width * s).rounded(), height: (img.size.height * s).rounded())
        let r = UIGraphicsImageRenderer(size: size, format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; return f }())
        let out = r.image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        if let j = out.jpegData(compressionQuality: 0.8) { d?.set(j, forKey: "w_dimg_" + id) }
        lock.lock(); cache["w_dimg_" + id] = nil; lock.unlock()
    }
    nonisolated(unsafe) private static var cache: [String: UIImage] = [:]
    private static let lock = NSLock()
    /// the picture behind a design at a size
    static func picture(_ x: WDesign, _ size: WDSize) -> UIImage? {
        let name: String
        if x.bg == "user" { name = "w_dimg_" + x.id }
        else if let p = WDPhotos.of(x.bg) { name = size == .large ? p.large : p.file }
        else { return nil }
        lock.lock(); defer { lock.unlock() }
        if let i = cache[name] { return i }
        var img: UIImage?
        if x.bg == "user" { img = d?.data(forKey: name).flatMap { UIImage(data: $0) } }
        else if let p = Bundle.main.path(forResource: name, ofType: "jpg") { img = UIImage(contentsOfFile: p) }
        if let img { cache[name] = img }
        return img
    }
}

/// what a design shows, read from what the app shares with the widgets
struct WDData {
    struct Row: Hashable { let name: String; let time: String; let on: Bool; let past: Bool }
    var at: Date
    var nextName: String?
    var nextAt: Date?
    var rows: [Row] = []
    var weekday = "", hijriDay = "", hijriMonth = "", hijriYear = "", greg = "", place = ""
    var ayah = "", ayahSrc = ""
    var rtl = true
    var t: (String) -> String = { $0 }

    private struct P: Codable { let key: String; let name: String; let at: Double }
    private struct A: Codable { let day: String; let s: Int; let a: Int; let surah: String; let text: String }

    static func load(_ at: Date, t: @escaping (String) -> String) -> WDData {
        let d = WDStore.d
        var x = WDData(at: at); x.t = t
        let lang = d?.string(forKey: "w_lang") ?? "ar"
        x.rtl = ["ar", "ur", "fa"].contains(lang)
        let loc = Locale(identifier: lang == "ar" ? "ar@numbers=latn" : lang + "@numbers=latn")
        let all = (d?.data(forKey: "w_prayers").flatMap { try? JSONDecoder().decode([P].self, from: $0) } ?? []).sorted { $0.at < $1.at }
        let now = at.timeIntervalSince1970
        let next = all.first { $0.key != "sunrise" && $0.at > now }
        x.nextName = next?.name; x.nextAt = next.map { Date(timeIntervalSince1970: $0.at) }
        let hm = DateFormatter(); hm.locale = Locale(identifier: "en_US_POSIX"); hm.dateFormat = "h:mm"
        let today = all.filter { Calendar.current.isDate(Date(timeIntervalSince1970: $0.at), inSameDayAs: at) && $0.key != "sunrise" }
        x.rows = today.map { p in
            let on = next.map { $0.key == p.key && abs($0.at - p.at) < 3600 } ?? false
            return Row(name: p.name, time: hm.string(from: Date(timeIntervalSince1970: p.at)), on: on, past: !on && p.at < now)
        }
        let hc = Calendar(identifier: .islamicUmmAlQura)
        let f = DateFormatter(); f.locale = loc; f.calendar = hc
        f.dateFormat = "d"; x.hijriDay = f.string(from: at)
        f.dateFormat = "MMMM"; x.hijriMonth = f.string(from: at)
        f.dateFormat = "y"; x.hijriYear = f.string(from: at)
        let g = DateFormatter(); g.locale = loc; g.calendar = Calendar(identifier: .gregorian)
        g.dateFormat = "EEEE"; x.weekday = g.string(from: at)
        g.dateFormat = "d MMMM"; x.greg = g.string(from: at)
        x.place = (d?.string(forKey: "w_place") ?? "").components(separatedBy: "،").first?.trimmingCharacters(in: .whitespaces) ?? ""
        let df = DateFormatter(); df.locale = Locale(identifier: "en_US_POSIX"); df.dateFormat = "yyyy-MM-dd"
        let ays = d?.data(forKey: "w_ayahs").flatMap { try? JSONDecoder().decode([A].self, from: $0) } ?? []
        if let a = ays.first(where: { $0.day == df.string(from: at) }) ?? ays.last { x.ayah = a.text; x.ayahSrc = a.surah }
        else { x.ayah = "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ"; x.ayahSrc = t("سورة الرعد") }
        return x
    }
    /// sample data for the gallery when the app hasn't any yet
    static func sample(t: @escaping (String) -> String) -> WDData {
        var x = load(Date(), t: t)
        if x.rows.isEmpty {
            let names = ["الفجر", "الظهر", "العصر", "المغرب", "العشاء"].map(t), times = ["5:18", "12:14", "3:18", "5:39", "7:02"]
            x.rows = (0..<5).map { Row(name: names[$0], time: times[$0], on: $0 == 4, past: $0 < 4) }
            x.nextName = names[4]; x.nextAt = Date().addingTimeInterval(5048)
        }
        return x
    }
}

/// the photo filling its frame around a point of interest
struct WDPhoto: View {
    let img: UIImage?; let focus: CGPoint; let ink: Color
    /** where in the frame the photo's subject goes (fractions): clear of the writing */
    var anchor = CGPoint(x: 0.5, y: 0.5)
    var body: some View {
        GeometryReader { g in
            if let img, img.size.width > 0 {
                let s = max(g.size.width / img.size.width, g.size.height / img.size.height)
                let w = img.size.width * s, h = img.size.height * s
                let x = min(0, max(g.size.width - w, g.size.width * anchor.x - w * focus.x))
                let y = min(0, max(g.size.height - h, g.size.height * anchor.y - h * focus.y))
                Image(uiImage: img).resizable().frame(width: w, height: h).offset(x: x, y: y)
            } else { ink }
        }
        .clipped()
        .environment(\.layoutDirection, .leftToRight)
    }
}

/// a design drawn at a size: `background` is the picture with its shade, `content` what is written over it
struct WDesignView {
    let x: WDesign; let size: WDSize; let data: WDData

    private var accent: Color { x.accentColor }
    private func title(_ s: CGFloat) -> Font { x.font == "plex" ? .custom("IBMPlexSansArabic-SemiBold", size: s * 0.86) : .custom("Amiri-Bold", size: s) }
    private func plex(_ s: CGFloat, _ bold: Bool = false) -> Font { .custom(bold ? "IBMPlexSansArabic-SemiBold" : "IBMPlexSansArabic-Regular", size: s) }
    private var t: (String) -> String { data.t }
    private var photo: Bool { x.bg != "ink" }
    /// where the writing sits on a medium widget: the reading side
    private var textOnRight: Bool { data.rtl }

    /// a medium widget with the writing down one side
    private var side: Bool { size == .medium && (x.show == "times" || x.show == "date") }
    /// where the photo's subject sits: above the writing
    private var anchor: CGPoint {
        switch size {
        case .small: return CGPoint(x: 0.5, y: 0.34)
        case .medium: return x.show == "times" || x.show == "date" ? CGPoint(x: textOnRight ? 0.26 : 0.74, y: 0.5) : CGPoint(x: 0.5, y: 0.42)
        case .large: return CGPoint(x: 0.5, y: x.show == "ayah" ? 0.36 : 0.28)
        }
    }
    var background: some View {
        let p = WDPhotos.of(x.bg), focus = size == .large ? (p?.focusLarge ?? CGPoint(x: 0.5, y: 0.5)) : (p?.focus ?? CGPoint(x: 0.5, y: 0.5))
        let k = x.dim
        return ZStack {
            if photo {
                if side {
                    // the writing on one side, the photo's subject on the other: the photo fills two thirds of the width
                    GeometryReader { g in
                        ZStack(alignment: textOnRight ? .leading : .trailing) {
                            Color.black
                            WDPhoto(img: WDStore.picture(x, size), focus: focus, ink: Color(wdHex: x.ink)).frame(width: g.size.width * 0.64)
                        }
                    }
                } else {
                    WDPhoto(img: WDStore.picture(x, size), focus: focus, ink: Color(wdHex: x.ink), anchor: anchor)
                }
                scrim(k)
            } else {
                Color(wdHex: x.ink)
                RadialGradient(colors: [accent.opacity(0.22), .clear], center: .topTrailing, startRadius: 0, endRadius: 300)
            }
        }
        .environment(\.layoutDirection, .leftToRight)
    }
    @ViewBuilder private func scrim(_ k: Double) -> some View {
        let b = Color.black
        switch (size, x.show) {
        case (.medium, "times"), (.medium, "date"):
            LinearGradient(stops: [.init(color: b.opacity(0.92 * k), location: 0), .init(color: b.opacity(0.8 * k), location: 0.4), .init(color: b.opacity(0.0), location: 0.72)],
                           startPoint: textOnRight ? .trailing : .leading, endPoint: textOnRight ? .leading : .trailing)
        case (.large, _):
            LinearGradient(stops: [.init(color: b.opacity(0.95 * k), location: 0), .init(color: b.opacity(0.82 * k), location: 0.4), .init(color: b.opacity(0.25 * k), location: 0.62), .init(color: b.opacity(0.02), location: 0.85)], startPoint: .bottom, endPoint: .top)
        default:
            LinearGradient(stops: [.init(color: b.opacity(0.92 * k), location: 0), .init(color: b.opacity(0.55 * k), location: 0.5), .init(color: b.opacity(0.08), location: 1)], startPoint: .bottom, endPoint: .top)
        }
    }
    /// the hairline inside the edge
    var frameLine: some View {
        RoundedRectangle(cornerRadius: size == .small ? 17 : 18, style: .continuous).inset(by: 5)
            .stroke(accent.opacity(x.frame ? 0.38 : 0), lineWidth: 0.7)
    }

    private func countdown(_ s: CGFloat) -> some View {
        Group {
            if let n = data.nextAt { Text(timerInterval: Date()...max(Date(), n), countsDown: true) } else { Text("—") }
        }
        .font(plex(s, true)).monospacedDigit().foregroundStyle(accent).environment(\.layoutDirection, .leftToRight)
    }
    private var nextTime: String { data.rows.first { $0.on }?.time ?? "" }
    private func rowsView(_ s: CGFloat, _ pad: CGFloat = 3) -> some View {
        VStack(spacing: 0) {
            ForEach(data.rows, id: \.self) { r in
                HStack {
                    Text(r.name).font(plex(s, r.on)).lineLimit(1).fixedSize()
                    Spacer(minLength: 4)
                    Text(r.time).font(plex(s, r.on)).monospacedDigit().environment(\.layoutDirection, .leftToRight)
                }
                .foregroundStyle(r.on ? accent : .white.opacity(r.past ? 0.62 : 0.95))
                .padding(.horizontal, 6).frame(minHeight: s + pad * 2, maxHeight: .infinity)
                .background { if r.on { RoundedRectangle(cornerRadius: 7).fill(accent.opacity(0.16)) } }
            }
        }
    }
    private var nextLabel: String { t("{0} بعد").replacingOccurrences(of: "{0}", with: data.nextName ?? t("الصلاة")) }
    private var hijriLine: String { "\(data.hijriDay) \(data.hijriMonth) \(data.hijriYear)" }
    private func ayahText(_ s: CGFloat, lines: Int) -> some View {
        VStack(spacing: 4) {
            Text("﴿ " + data.ayah + " ﴾").font(.custom("Amiri-Bold", size: s)).foregroundStyle(.white).multilineTextAlignment(.center)
                .lineLimit(lines).minimumScaleFactor(0.55).lineSpacing(2)
            Text(data.ayahSrc).font(plex(10.5)).foregroundStyle(accent)
        }.frame(maxWidth: .infinity)
    }

    @ViewBuilder var content: some View {
        let lead: HorizontalAlignment = .leading
        switch size {
        case .small:
            switch x.show {
            case "date":
                VStack(alignment: lead, spacing: 0) {
                    Spacer(minLength: 0)
                    Text(data.weekday).font(plex(11)).foregroundStyle(.white.opacity(0.8))
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        Text(data.hijriDay).font(.custom("IBMPlexSansArabic-SemiBold", size: 34)).foregroundStyle(accent)
                        Text(data.hijriMonth).font(title(16)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
                    }
                    Text(data.greg).font(plex(10.5)).foregroundStyle(.white.opacity(0.7))
                }.frame(maxWidth: .infinity, alignment: .leading)
            case "ayah":
                VStack { Spacer(minLength: 0); ayahText(14, lines: 4) }
            default:
                VStack(alignment: lead, spacing: 1) {
                    Spacer(minLength: 0)
                    Text(nextLabel).font(title(15)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                    countdown(x.show == "next" ? 27 : 24)
                    Text([nextTime, data.place].filter { !$0.isEmpty }.joined(separator: " · ")).font(plex(10.5)).foregroundStyle(.white.opacity(0.72)).lineLimit(1)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        case .medium:
            switch x.show {
            case "times":
                HStack(spacing: 0) {
                    VStack(spacing: 2) {
                        HStack(alignment: .firstTextBaseline) { Text(nextLabel).font(title(14)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7); Spacer(minLength: 4); countdown(14) }
                            .padding(.horizontal, 6).padding(.bottom, 2)
                        rowsView(11.5, 1.6)
                    }.frame(width: 188)
                    Spacer(minLength: 0)
                }
            case "date":
                HStack(spacing: 0) {
                    VStack(alignment: lead, spacing: 2) {
                        Text(data.weekday).font(title(20)).foregroundStyle(.white)
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(data.hijriDay).font(.custom("IBMPlexSansArabic-SemiBold", size: 36)).foregroundStyle(accent)
                            VStack(alignment: lead, spacing: -2) { Text(data.hijriMonth).font(title(17)).foregroundStyle(.white); Text(data.hijriYear).font(plex(11)).foregroundStyle(.white.opacity(0.7)) }
                        }
                        Spacer(minLength: 0)
                        HStack(spacing: 6) { Text(nextLabel).font(plex(11.5, true)).foregroundStyle(.white.opacity(0.9)); countdown(12) }
                    }
                    Spacer(minLength: 0)
                }
            case "ayah":
                VStack { Spacer(minLength: 0); ayahText(16, lines: 3) }
            default:
                VStack(spacing: 6) {
                    HStack(alignment: .lastTextBaseline) {
                        VStack(alignment: lead, spacing: 0) { Text(nextLabel).font(title(18)).foregroundStyle(.white); Text(data.place).font(plex(10.5)).foregroundStyle(.white.opacity(0.7)) }
                        Spacer(); countdown(26)
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 0) {
                        ForEach(data.rows, id: \.self) { r in
                            VStack(spacing: 1) { Text(r.name).font(plex(10.5, r.on)).lineLimit(1).minimumScaleFactor(0.7); Text(r.time).font(plex(12, true)).monospacedDigit() }
                                .foregroundStyle(r.on ? accent : .white.opacity(r.past ? 0.6 : 0.95)).frame(maxWidth: .infinity)
                        }
                    }
                    .padding(.vertical, 5).background(RoundedRectangle(cornerRadius: 10).fill(.black.opacity(0.28)))
                }
            }
        case .large:
            switch x.show {
            case "ayah":
                VStack(spacing: 8) { Spacer(minLength: 0); ayahText(21, lines: 6); Text(hijriLine).font(plex(10.5)).foregroundStyle(.white.opacity(0.65)) }
            case "next":
                VStack(spacing: 8) {
                    Spacer(minLength: 0)
                    Text(nextLabel).font(title(24)).foregroundStyle(.white)
                    countdown(40)
                    Text([data.weekday, hijriLine].joined(separator: " · ")).font(plex(11)).foregroundStyle(.white.opacity(0.7))
                    HStack(spacing: 0) {
                        ForEach(data.rows, id: \.self) { r in
                            VStack(spacing: 1) { Text(r.name).font(plex(11, r.on)).lineLimit(1).minimumScaleFactor(0.7); Text(r.time).font(plex(13, true)).monospacedDigit() }
                                .foregroundStyle(r.on ? accent : .white.opacity(r.past ? 0.6 : 0.95)).frame(maxWidth: .infinity)
                        }
                    }.padding(.vertical, 7).background(RoundedRectangle(cornerRadius: 12).fill(.black.opacity(0.3)))
                }
            default:
                VStack(alignment: lead, spacing: 4) {
                    Spacer(minLength: 0)
                    Text(x.show == "date" ? "\(data.weekday) \(data.hijriDay) \(data.hijriMonth)" : "\(data.weekday) · \(hijriLine)")
                        .font(x.show == "date" ? title(22) : plex(11)).foregroundStyle(x.show == "date" ? .white : .white.opacity(0.75)).lineLimit(1).minimumScaleFactor(0.6)
                        .padding(.horizontal, 6)
                    HStack(alignment: .firstTextBaseline) {
                        Text(nextLabel).font(title(x.show == "date" ? 14 : 17)).foregroundStyle(.white.opacity(x.show == "date" ? 0.85 : 1)).lineLimit(1)
                        Spacer(minLength: 4); countdown(x.show == "date" ? 20 : 26)
                    }.padding(.horizontal, 6)
                    rowsView(13, 3.2).frame(height: 150)
                }
            }
        }
    }
}

/// a design as a picture in the app (the gallery and the builder): the same drawing in a rounded card
struct WDPreview: View {
    let x: WDesign; let size: WDSize; let data: WDData
    var scale: CGFloat = 1
    var body: some View {
        let v = WDesignView(x: x, size: size, data: data), b = size.box
        ZStack {
            v.background
            v.content.padding(16).environment(\.layoutDirection, data.rtl ? .rightToLeft : .leftToRight)
            v.frameLine
        }
        .frame(width: b.width, height: b.height)
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .scaleEffect(scale)
        .frame(width: b.width * scale, height: b.height * scale)
    }
}
