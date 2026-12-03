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
    private static let lock = NSLock()
    private static func load() -> [String: [String: [[Any]]]] {
        lock.lock(); defer { lock.unlock() }
        if let d = data { return d }
        var d: [String: [String: [[Any]]]] = [:]
        if let u = Bundle.main.url(forResource: "tajweed", withExtension: "json"), let raw = try? Data(contentsOf: u),
           let o = try? JSONSerialization.jsonObject(with: raw) as? [String: [String: [[Any]]]] { d = o }
        data = d; return d
    }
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
        let n = (w as NSString).length
        for (s, e, k) in runs where s < e && e <= n { a.addAttribute(.foregroundColor, value: uiColor(k, dark: dark), range: NSRange(location: s, length: e - s)) }
        return a
    }
}

/// a tajweed-coloured word drawn by UIKit, laid exactly over the plain SwiftUI word that keeps the line's measure
struct TajweedLabel: UIViewRepresentable {
    let text: String, runs: [(Int, Int, String)], size: CGFloat, base: UIColor, dark: Bool
    func makeUIView(context: Context) -> UILabel {
        let l = UILabel()
        l.numberOfLines = 1; l.lineBreakMode = .byClipping; l.clipsToBounds = false; l.backgroundColor = .clear
        l.textAlignment = .natural; l.semanticContentAttribute = .forceRightToLeft; l.isUserInteractionEnabled = false
        l.adjustsFontSizeToFitWidth = false
        for ax in [NSLayoutConstraint.Axis.horizontal, .vertical] { l.setContentHuggingPriority(.defaultLow, for: ax); l.setContentCompressionResistancePriority(.defaultLow, for: ax) }
        return l
    }
    func updateUIView(_ l: UILabel, context: Context) {
        let f = UIFont(name: MushafData.font, size: size) ?? .systemFont(ofSize: size)
        let new = Tajweed.nsColoured(text, runs, font: f, base: base, dark: dark)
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
                    Capsule().fill(on ? c.gold : c.muted.opacity(0.35)).frame(width: 30, height: 18)
                    Circle().fill(on ? c.onGold : c.bg).frame(width: 14, height: 14).padding(2)
                }
                .environment(\.layoutDirection, .leftToRight)
            }
            .padding(.horizontal, 11).padding(.vertical, 7)
            .background(Capsule().fill(c.surface.opacity(0.6))).overlay(Capsule().stroke(on ? c.gold.opacity(0.55) : c.line))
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
        let w = proposal.width ?? 360, rs = rows(w, subviews)
        let h = rs.reduce(CGFloat(0)) { $0 + ($1.map(\.1.height).max() ?? 0) } + rowSpacing * CGFloat(max(0, rs.count - 1))
        return CGSize(width: w, height: h)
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
