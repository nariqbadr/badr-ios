import SwiftUI
import WidgetKit

/// The weather at the prayer place (Open-Meteo: free, no key). Kept 30 minutes per place; shared with the widgets.
/// Tests: BZ_WX="<code>,<temp>" sets it without the network.
@MainActor final class Weather: ObservableObject {
    static let shared = Weather()
    @Published private(set) var now: SkyPick.Wx?
    private var loading = false
    private let group = UserDefaults(suiteName: "group.com.bawazirquran.app")

    init() {
        if let f = ProcessInfo.processInfo.environment["BZ_WX"], !f.isEmpty {
            let p = f.split(separator: ",").compactMap { Double($0) }
            if let code = p.first { let t = p.count > 1 ? p[1] : 20; now = SkyPick.Wx(code: Int(code), t: t, feel: t - 1, hi: t + 4, lo: t - 6, at: Date().timeIntervalSince1970) }
        }
    }
    private func cacheKey(_ lat: Double, _ lon: Double) -> String { String(format: "wx.%.1f.%.1f", lat, lon) }

    /// the weather now (from the cache when fresh, else from the network)
    func refresh(lat: Double, lon: Double) {
        if ProcessInfo.processInfo.environment["BZ_WX"] != nil { share(); return }
        let k = cacheKey(lat, lon)
        if let d = UserDefaults.standard.data(forKey: k), let w = try? JSONDecoder().decode(SkyPick.Wx.self, from: d) {
            if now != w { now = w; share() }
            if Date().timeIntervalSince1970 - w.at < 30 * 60 { return }
        }
        guard !loading else { return }
        loading = true
        let u = URL(string: String(format: "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1", lat, lon))!
        Task {
            defer { loading = false }
            guard let (data, _) = try? await URLSession.shared.data(from: u),
                  let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let cur = j["current"] as? [String: Any], let daily = j["daily"] as? [String: Any] else { return }
            func num(_ x: Any?) -> Double? { (x as? NSNumber)?.doubleValue }
            func first(_ x: Any?) -> Double? { (x as? [Any])?.first.flatMap { num($0) } }
            guard let code = num(cur["weather_code"]), let t = num(cur["temperature_2m"]) else { return }
            let w = SkyPick.Wx(code: Int(code), t: t, feel: num(cur["apparent_temperature"]) ?? t, hi: first(daily["temperature_2m_max"]) ?? t, lo: first(daily["temperature_2m_min"]) ?? t, at: Date().timeIntervalSince1970)
            if let d = try? JSONEncoder().encode(w) { UserDefaults.standard.set(d, forKey: k) }
            now = w; share()
        }
    }
    /// the widgets draw the same sky: the weather and the moon's day go to them, and their timelines are drawn again
    private func share() {
        guard let w = now, let d = try? JSONEncoder().encode(w) else { return }
        if group?.data(forKey: "w_wx") != d {
            group?.set(d, forKey: "w_wx")
            for k in ["prayer", "day"] { WidgetCenter.shared.reloadTimelines(ofKind: k) }
        }
    }
}

/// The weather on the card, in the place row: the condition's symbol and the temperature, the day's highest and lowest — on glass.
struct WxChip: View {
    let w: SkyPick.Wx; let night: Bool
    var body: some View {
        // (as on the website) the condition's symbol and the temperature, then the day's highest and lowest, tiny, one over the other;
        // the condition's words are read out, not shown
        HStack(spacing: 6) {
            Image(systemName: SkyPick.symbol(w.code, night: night)).font(.system(size: 15, weight: .medium)).foregroundStyle(.white)
            Text(Int(w.t.rounded()).ar + "°").font(F.plex(16, .medium)).foregroundStyle(.white).monospacedDigit()
            VStack(alignment: .leading, spacing: -2) {
                Text("↑" + Int(w.hi.rounded()).ar + "°").font(F.plex(8.5, .medium)).foregroundStyle(.white.opacity(0.85))
                Text("↓" + Int(w.lo.rounded()).ar + "°").font(F.plex(8.5, .medium)).foregroundStyle(.white.opacity(0.7))
            }
        }
        .padding(.horizontal, 9).padding(.vertical, 3)
        .background(RoundedRectangle(cornerRadius: 14).fill(Color(red: 20 / 255, green: 24 / 255, blue: 40 / 255).opacity(0.34)))
        .background(.ultraThinMaterial.opacity(0.55), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(.white.opacity(0.16)))
        .environment(\.colorScheme, .dark)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(tr("الطقس الآن") + ": " + tr(SkyPick.text(w.code)) + ", " + Int(w.t.rounded()).ar + "°. " + tr("العظمى {0}°، الصغرى {1}°، المحسوسة {2}°", Int(w.hi.rounded()).ar, Int(w.lo.rounded()).ar, Int(w.feel.rounded()).ar))
    }
}
