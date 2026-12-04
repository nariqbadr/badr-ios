import UIKit
import SwiftUI

/// The tajweed colours of the mushaf (Resources/tajweed.json, the same data as the website and the Android app): for each
/// page, each printed piece («line.piece») and its ranges (UTF-16 offsets in the piece's text) with the rule they show.
/// The rules: alquran.cloud's tajweed marking, checked against cpfair/quran-tajweed (Dar al-Maarifah's scheme) and
/// corrected where they differ; the colours are Dar al-Maarifah's, a little lighter on the dark themes.
enum Tajweed {
    /// the categories (the data's names), in the order the colour-coded mushaf prints its legend
    static let order = ["m6", "m45", "m246", "m2", "gh", "sl", "tf", "qq"]
    /// 2.10.216: named as in the mushaf's own legend
    static let labels: [String: String] = ["m6": "مدّ ٦ حركات لزوماً", "m45": "مدّ واجب ٤ أو ٥ حركات", "m246": "مدّ ٢ أو ٤ أو ٦ جوازاً", "m2": "مدّ حركتان",
                                           "gh": "إخفاء، ومواقع الغنّة (حركتان)", "sl": "إدغام، وما لا يُلفظ", "tf": "تفخيم", "qq": "قلقلة"]
    /// the mushaf's print colours (light pages), the same hues brighter on the dark themes
    private static let light: [String: UInt32] = ["m6": 0xFFC4006B, "m45": 0xFFF5009A, "m246": 0xFFF47A12, "m2": 0xFFE8A800, "gh": 0xFF00A04A, "sl": 0xFF9A9A9A, "qq": 0xFF00ADF5, "tf": 0xFF0377A8]
    private static let darkC: [String: UInt32] = ["m6": 0xFFE2559E, "m45": 0xFFFF62BE, "m246": 0xFFFF9A45, "m2": 0xFFFFC83A, "gh": 0xFF3DD883, "sl": 0xFF8B929B, "qq": 0xFF6FD8FF, "tf": 0xFF4E9FD6]
    /// the basmala above each surah, coloured as the Fatihah's first ayah
    static let basmalaRuns: [(Int, Int, String)] = [(16, 17, "sl"), (17, 20, "tf"), (24, 25, "m2"), (29, 30, "sl"), (30, 33, "tf"), (35, 36, "m246")]
    static func color(_ k: String, dark: Bool) -> Color { Color(hex: (dark ? darkC : light)[k] ?? 0xFF888888) }

    nonisolated(unsafe) private static var data: [String: [String: [[Any]]]]? = nil
    /// 2.10.216: the marks that carry a colour alone, where HarfBuzz puts them in their word («_marks» in tajweed.json): per page,
    /// per piece, [wordStart, W, [rule, glyph, x, y]…] in the font's units, and the glyphs' outlines. CoreText colours a mark
    /// apart from its letter, but not one the font joined into its letter's glyph (a ligature: «ٱلرَّحۡمَٰنِ», «أَنۢبِئۡهُم») — the
    /// marks are drawn again over the word from their outlines.
    /// box > 0: a box of the print at a pause mark (side, lower-left x, y), no path
    struct MarkGlyph { let rule: String; let path: CGPath?; let x: CGFloat; let y: CGFloat; var box: CGFloat = 0 }
    struct WordMarks { let w: CGFloat; let marks: [MarkGlyph] }
    nonisolated(unsafe) private static var marksData: (upem: CGFloat, pages: [String: [String: [[Any]]]], glyphs: [Int: CGPath], basmala: [[Any]])? = nil
    private static let lock = NSLock()
    private static func load() -> [String: [String: [[Any]]]] {
        lock.lock(); defer { lock.unlock() }
        if let d = data { return d }
        var d: [String: [String: [[Any]]]] = [:]
        // 2.10.216: the file also holds «_marks» (where HarfBuzz puts the coloured marks, for the platforms that need it): pages only here
        if let u = Bundle.main.url(forResource: "tajweed", withExtension: "json"), let raw = try? Data(contentsOf: u),
           let o = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] {
            for (k, v) in o where !k.hasPrefix("_") { if let pg = v as? [String: [[Any]]] { d[k] = pg } }
            if let t = o["_text"] as? [String: [String: String]] { texts = t }
            if let m = o["_marks"] as? [String: Any] {
                var gl: [Int: CGPath] = [:]
                for (k, v) in (m["g"] as? [String: String]) ?? [:] { if let g = Int(k) { gl[g] = svgPath(v) } }
                marksData = (CGFloat((m["upem"] as? NSNumber)?.doubleValue ?? 2048), (m["p"] as? [String: [String: [[Any]]]]) ?? [:], gl, (m["bw"] as? [[Any]]) ?? [])
            }
        }
        data = d; return d
    }
    /// an outline in SVG path syntax (M L Q C Z, absolute, font units) as a CGPath
    private static func svgPath(_ d: String) -> CGPath {
        let p = CGMutablePath(); var nums: [CGFloat] = []; var cmd: Character = "M"; var cur = ""
        func flush() {
            switch cmd {
            case "M": if nums.count >= 2 { p.move(to: CGPoint(x: nums[0], y: nums[1])) }
            case "L": if nums.count >= 2 { p.addLine(to: CGPoint(x: nums[0], y: nums[1])) }
            case "Q": if nums.count >= 4 { p.addQuadCurve(to: CGPoint(x: nums[2], y: nums[3]), control: CGPoint(x: nums[0], y: nums[1])) }
            case "C": if nums.count >= 6 { p.addCurve(to: CGPoint(x: nums[4], y: nums[5]), control1: CGPoint(x: nums[0], y: nums[1]), control2: CGPoint(x: nums[2], y: nums[3])) }
            case "Z": p.closeSubpath()
            default: break
            }
            nums = []
        }
        for ch in d {
            if "MLQCZ".contains(ch) { if !cur.isEmpty { nums.append(CGFloat(Double(cur) ?? 0)); cur = "" }; flush(); cmd = ch }
            else if ch == " " { if !cur.isEmpty { nums.append(CGFloat(Double(cur) ?? 0)); cur = "" } }
            else { cur.append(ch) }
        }
        if !cur.isEmpty { nums.append(CGFloat(Double(cur) ?? 0)) }
        flush()
        return p
    }
    private static func wordMarks(_ e: [Any], from: Int) -> WordMarks? {
        guard let md = marksData, e.count > from, let w = (e[from] as? NSNumber)?.doubleValue, w > 0 else { return nil }
        var out: [MarkGlyph] = []
        for m in e.dropFirst(from + 1) {
            guard let a = m as? [Any], a.count == 4, let r = a[0] as? String, let g = (a[1] as? NSNumber)?.intValue,
                  let x = (a[2] as? NSNumber)?.doubleValue, let y = (a[3] as? NSNumber)?.doubleValue else { continue }
            if g < 0 { out.append(MarkGlyph(rule: r, path: nil, x: CGFloat(x), y: CGFloat(y), box: CGFloat(-g))); continue }
            guard let path = md.glyphs[g] else { continue }
            out.append(MarkGlyph(rule: r, path: path, x: CGFloat(x), y: CGFloat(y)))
        }
        return out.isEmpty ? nil : WordMarks(w: CGFloat(w), marks: out)
    }
    /// a word's coloured marks: the word that starts at [w0] in a printed piece
    static func marks(_ page: Int, _ li: Int, _ si: Int, _ w0: Int) -> WordMarks? {
        _ = load()
        guard let e = marksData?.pages[String(page)]?["\(li).\(si)"]?.first(where: { ($0.first as? NSNumber)?.intValue == w0 }) else { return nil }
        return wordMarks(e, from: 1)
    }
    nonisolated(unsafe) private static var texts: [String: [String: String]] = [:]
    /// the piece's text with the colour-coded mushaf's own pause marks, where they differ from the Madinah text
    static func text(_ page: Int, _ li: Int, _ si: Int) -> String? { _ = load(); return texts[String(page)]?["\(li).\(si)"] }
    static var basmalaMarks: WordMarks? { _ = load(); return marksData?.basmala.first.flatMap { wordMarks($0, from: 1) } }
    static var upem: CGFloat { marksData?.upem ?? 2048 }
    /// the ranges on one printed piece of a page
    static func runs(_ page: Int, _ li: Int, _ si: Int) -> [(Int, Int, String)] {
        (load()[String(page)]?["\(li).\(si)"] ?? []).compactMap { r in
            guard r.count == 3, let a = (r[0] as? NSNumber)?.intValue, let b = (r[1] as? NSNumber)?.intValue, let k = r[2] as? String else { return nil }
            return (a, b, k)
        }
    }
    /// a word with its letters coloured (ranges in UTF-16 = unicode scalars: the mushaf's text is all in the BMP); a range may
    /// colour a mark alone (a dagger alef, a tanween), so it is placed by scalars, not by whole characters
    static func coloured(_ w: String, _ runs: [(Int, Int, String)], dark: Bool) -> AttributedString {
        var a = AttributedString(w)
        let sc = a.unicodeScalars, n = sc.count
        for (s, e, k) in runs where s < e && e <= n {
            let lo = sc.index(sc.startIndex, offsetBy: s), hi = sc.index(sc.startIndex, offsetBy: e)
            a[lo..<hi].foregroundColor = color(k, dark: dark)
        }
        return a
    }
    /// 2.10.193: the same colours for UIKit. A range that colours a mark alone (a dagger alef, a madda) splits a character;
    /// SwiftUI then measured the word too narrow and cut it after that mark («مَٰلِكِ» showed «مَلِ»). UIKit (Core Text) lays
    /// such a string out whole, so the coloured word is drawn by a UILabel over the plain SwiftUI word (see TajweedLabel).
    static func uiColor(_ k: String, dark: Bool) -> UIColor {
        let v = (dark ? darkC : light)[k] ?? 0xFF888888
        return UIColor(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: CGFloat((v >> 24) & 0xFF) / 255)
    }
    static func nsColoured(_ w: String, _ runs: [(Int, Int, String)], font: UIFont, base: UIColor, dark: Bool) -> NSAttributedString {
        let a = NSMutableAttributedString(string: w, attributes: [.font: font, .foregroundColor: base])
        let ns = w as NSString, n = ns.length
        // 2.10.216: a run of marks alone is drawn by TajweedUILabel from its outline, never as a colour of its own (CoreText then
        // shaped it apart from its letter and drew it astray); a colour reaches over its last letter's marks, so a letter and its
        // marks are shaped together
        func isMark(_ c: unichar) -> Bool { (0x610...0x61A).contains(c) || (0x64B...0x65F).contains(c) || c == 0x670 || (0x6D6...0x6ED).contains(c) || (0x8D3...0x8FF).contains(c) }
        for (s, e, k) in runs where s < e && e <= n {
            if (s..<e).allSatisfy({ isMark(ns.character(at: $0)) }) { continue }
            var end = e; while end < n && isMark(ns.character(at: end)) { end += 1 }
            a.addAttribute(.foregroundColor, value: uiColor(k, dark: dark), range: NSRange(location: s, length: end - s))
        }
        return a
    }
}

/// a tajweed-coloured word drawn by UIKit, laid exactly over the plain SwiftUI word that keeps the line's measure
/// The coloured marks (and the print's boxes at a pause mark) drawn over a word. A layer of its own, larger than the label:
/// a box sits past the word's end, and what a label draws itself is clipped to its bounds.
final class TajweedMarksLayer: CALayer {
    var marks: Tajweed.WordMarks?
    var font: UIFont?
    var dark = false
    var baseColor: UIColor = .label
    var textRect: CGRect = .zero     // the text's box in this layer's coordinates
    override func draw(in ctx: CGContext) {
        guard let m = marks, let f = font else { return }
        let tr = textRect
        let s = f.pointSize / Tajweed.upem, k = m.w > 0 ? tr.width / (m.w * s) : 1, baseY = tr.minY + f.ascender
        UIGraphicsPushContext(ctx); defer { UIGraphicsPopContext() }
        for g in m.marks {
            ctx.saveGState()
            ctx.translateBy(x: tr.minX + g.x * s * k, y: baseY - g.y * s); ctx.scaleBy(x: s * k, y: -s)
            // «tx»: a mark with no colour of its own on a coloured letter (a pause mark, a plain tanween): the text's colour
            let col = g.rule == "tx" ? baseColor.cgColor : Tajweed.uiColor(g.rule, dark: dark).cgColor
            if g.box > 0 {
                ctx.setStrokeColor(baseColor.withAlphaComponent(0.7).cgColor); ctx.setLineWidth(40); ctx.stroke(CGRect(x: 0, y: 0, width: g.box, height: g.box))
            } else if let p = g.path {
                ctx.addPath(p); ctx.setFillColor(col); ctx.setStrokeColor(col)
                ctx.setLineWidth(36); ctx.setLineJoin(.round); ctx.drawPath(using: .fillStroke)
            }
            ctx.restoreGState()
        }
    }
}

final class TajweedUILabel: UILabel {
    private let overlay: TajweedMarksLayer = { let l = TajweedMarksLayer(); l.contentsScale = UIScreen.main.scale; l.needsDisplayOnBoundsChange = true; return l }()
    var marks: Tajweed.WordMarks? { didSet { refresh() } }
    var dark = false
    var baseColor: UIColor = .label
    var mushafFont: UIFont?   // the word's font (the label's own font property is not the attributed text's)
    private func refresh() {
        if overlay.superlayer == nil { layer.addSublayer(overlay) }
        guard let f = mushafFont, marks != nil else { overlay.marks = nil; overlay.isHidden = true; return }
        let pad = f.pointSize * 1.2
        overlay.isHidden = false
        overlay.frame = bounds.insetBy(dx: -pad, dy: -pad)
        overlay.textRect = textRect(forBounds: bounds, limitedToNumberOfLines: 1).offsetBy(dx: pad, dy: pad)
        overlay.marks = marks; overlay.font = f; overlay.dark = dark; overlay.baseColor = baseColor
        overlay.setNeedsDisplay()
    }
    override func layoutSubviews() { super.layoutSubviews(); refresh() }
}

struct TajweedLabel: UIViewRepresentable {
    let text: String, runs: [(Int, Int, String)], size: CGFloat, base: UIColor, dark: Bool
    var marks: Tajweed.WordMarks? = nil
    func makeUIView(context: Context) -> UILabel {
        let l = TajweedUILabel()
        l.numberOfLines = 1; l.lineBreakMode = .byClipping; l.clipsToBounds = false; l.backgroundColor = .clear
        l.textAlignment = .natural; l.semanticContentAttribute = .forceRightToLeft; l.isUserInteractionEnabled = false
        l.adjustsFontSizeToFitWidth = false
        for ax in [NSLayoutConstraint.Axis.horizontal, .vertical] { l.setContentHuggingPriority(.defaultLow, for: ax); l.setContentCompressionResistancePriority(.defaultLow, for: ax) }
        return l
    }
    func updateUIView(_ l: UILabel, context: Context) {
        let f = UIFont(name: MushafData.font, size: size) ?? .systemFont(ofSize: size)
        let new = Tajweed.nsColoured(text, runs, font: f, base: base, dark: dark)
        if let tl = l as? TajweedUILabel { tl.dark = dark; tl.baseColor = base; tl.mushafFont = f; tl.marks = marks }
        if let old = l.attributedText, old.isEqual(to: new) { return }
        // the reading moving on: the word's letters pass softly to gold and back (as the plain words do), never at a jump
        if let old = l.attributedText, old.string == new.string, old.length > 0,
           let f0 = old.attribute(.font, at: 0, effectiveRange: nil) as? UIFont, f0.pointSize == f.pointSize {
            UIView.transition(with: l, duration: 0.35, options: [.transitionCrossDissolve, .allowUserInteraction, .beginFromCurrentState]) { l.attributedText = new }
        } else { l.attributedText = new }
    }
    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UILabel, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 0, height: proposal.height ?? 0)
    }
}

/// «التجويد» beside the reciter: three of the colours and a switch; on, the mushaf shows the rules in colour.
struct TajweedToggle: View {
    @Binding var on: Bool
    @Environment(\.pal) private var c
    var body: some View {
        Button { withAnimation(.easeInOut(duration: 0.2)) { on.toggle() } } label: {
            HStack(spacing: 8) {
                HStack(spacing: 3) { ForEach(["m45", "gh", "qq"], id: \.self) { k in Circle().fill(Tajweed.color(k, dark: c.dark)).frame(width: 6, height: 6) } }
                Text(tr("التجويد")).font(F.plex(13.5, .semibold)).foregroundStyle(c.text).lineLimit(1)
                ZStack(alignment: on ? .trailing : .leading) {
                    Capsule().fill(on ? Tajweed.color("gh", dark: c.dark) : c.muted.opacity(0.35)).frame(width: 30, height: 18)
                    Circle().fill(on ? Color.white : c.bg).frame(width: 14, height: 14).padding(2)
                }
                .environment(\.layoutDirection, .leftToRight)
            }
            .padding(.horizontal, 11).padding(.vertical, 7)
            .background(Capsule().fill(c.surface.opacity(0.6))).overlay(Capsule().stroke(on ? Tajweed.color("gh", dark: c.dark).opacity(0.55) : c.line))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tr("تلوين أحكام التجويد")).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// What each colour means: one small line under the page (short names; it slides sideways when the screen is narrow), so the
/// page keeps its room (2.10.195: it was two centred rows of the full names)
struct TajweedLegend: View {
    @Environment(\.pal) private var c
    // 2.10.201: the madd names in full (it was «لازم ٦»), on two centred lines when the screen is narrow — nothing slides away
    static var short: [String: String] { Tajweed.labels }
    var body: some View {
        CenteredFlow(spacing: 11, rowSpacing: 2) {
            ForEach(Tajweed.order, id: \.self) { k in
                HStack(spacing: 4) {
                    Circle().fill(Tajweed.color(k, dark: c.dark)).frame(width: 6.5, height: 6.5)
                    Text(tr(TajweedLegend.short[k] ?? "")).font(F.plex(10.5)).foregroundStyle(c.muted).lineLimit(1).fixedSize()
                }
                .accessibilityElement(children: .ignore).accessibilityLabel(tr(Tajweed.labels[k] ?? ""))
            }
        }
        .padding(.horizontal, 12)
        .environment(\.layoutDirection, L.dir)
    }
}

/// Rows that wrap and sit centred (the legend), in the layout's direction.
struct CenteredFlow: Layout {
    var spacing: CGFloat = 8, rowSpacing: CGFloat = 4
    private func rows(_ w: CGFloat, _ subs: Subviews) -> [[(Int, CGSize)]] {
        var out: [[(Int, CGSize)]] = [[]], x: CGFloat = 0
        for (i, s) in subs.enumerated() {
            let z = s.sizeThatFits(.unspecified)
            if x > 0 && x + z.width > w { out.append([]); x = 0 }
            out[out.count - 1].append((i, z)); x += z.width + spacing
        }
        return out
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        // an open width (a ScrollView / Button measuring its ideal size) must not lay the chips out in one endless row:
        // the What's New card then grew wider than the screen and was cut on both sides
        let fin = proposal.width.flatMap { $0.isFinite && $0 > 0 ? $0 : nil }
        let w = fin ?? 320, rs = rows(w, subviews)
        let h = rs.reduce(CGFloat(0)) { $0 + ($1.map(\.1.height).max() ?? 0) } + rowSpacing * CGFloat(max(0, rs.count - 1))
        let used = rs.map { r in r.reduce(CGFloat(0)) { $0 + $1.1.width } + spacing * CGFloat(max(0, r.count - 1)) }.max() ?? 0
        return CGSize(width: fin ?? min(w, used), height: h)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = b.minY
        for r in rows(b.width, subviews) {
            let rw = r.reduce(CGFloat(0)) { $0 + $1.1.width } + spacing * CGFloat(max(0, r.count - 1)), rh = r.map(\.1.height).max() ?? 0
            var x = b.minX + (b.width - rw) / 2
            for (i, z) in r { subviews[i].place(at: CGPoint(x: x, y: y + (rh - z.height) / 2), proposal: ProposedViewSize(z)); x += z.width + spacing }
            y += rh + rowSpacing
        }
    }
}
