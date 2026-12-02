import SwiftUI

/// The tajweed colours of the mushaf (Resources/tajweed.json, the same data as the website and the Android app): for each
/// page, each printed piece («line.piece») and its ranges (UTF-16 offsets in the piece's text) with the rule they show.
/// The rules: alquran.cloud's tajweed marking, checked against cpfair/quran-tajweed (Dar al-Maarifah's scheme) and
/// corrected where they differ; the colours are Dar al-Maarifah's, a little lighter on the dark themes.
enum Tajweed {
    /// the categories, in the legend's order
    static let order = ["m6", "m45", "m246", "m2", "gh", "sl", "qq"]
    static let labels: [String: String] = ["m6": "مد لازم ٦", "m45": "مد واجب ٤ أو ٥", "m246": "مد جائز ٢ أو ٤ أو ٦", "m2": "مد حركتان",
                                           "gh": "غنة وإخفاء", "sl": "إدغام، وحروف لا تُنطق", "qq": "قلقلة"]
    private static let light: [String: UInt32] = ["m6": 0xFF8B1A1A, "m45": 0xFFE3242B, "m246": 0xFFD8722A, "m2": 0xFFA8820F, "gh": 0xFF149A3D, "sl": 0xFF8C8C8C, "qq": 0xFF1A8FC4]
    private static let darkC: [String: UInt32] = ["m6": 0xFFD9534F, "m45": 0xFFFF5C6C, "m246": 0xFFFFA048, "m2": 0xFFE8C55A, "gh": 0xFF46D483, "sl": 0xFF8B929B, "qq": 0xFF5CC8F2]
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
            .padding(.horizontal, 12).padding(.vertical, 9)
            .background(Capsule().fill(c.surface.opacity(0.6))).overlay(Capsule().stroke(on ? c.gold.opacity(0.55) : c.line))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tr("تلوين أحكام التجويد")).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// What each colour means: the seven rules under the page, a dot in its colour and its name, in centred rows.
struct TajweedLegend: View {
    @Environment(\.pal) private var c
    var body: some View {
        CenteredFlow(spacing: 14, rowSpacing: 4) {
            ForEach(Tajweed.order, id: \.self) { k in
                HStack(spacing: 5) {
                    Circle().fill(Tajweed.color(k, dark: c.dark)).frame(width: 8, height: 8)
                    Text(tr(Tajweed.labels[k] ?? "")).font(F.plex(11)).foregroundStyle(c.muted).lineLimit(1).fixedSize()
                }
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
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
