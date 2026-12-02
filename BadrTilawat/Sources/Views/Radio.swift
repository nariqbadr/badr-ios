import SwiftUI

/// «إذاعة القرآن الكريم» from Saudi Arabia: a live stream played by the recitations' player (lock screen, background, sleep timer).
enum Radio {
    static let id = "live:radio"
    /// the dashboard's settings («مباشر ← روابط البث والإذاعة»)
    @MainActor static var cfg: (on: Bool, title: String, sub: String, url: String) {
        let r = Repo.shared.data?.site.live["radio"]
        let url = r?["url"].str ?? ""
        return (r?["enabled"].bool(true) ?? true, (r?["title"].str).flatMap { $0.isEmpty ? nil : $0 } ?? "إذاعة القرآن الكريم",
                (r?["sub"].str).flatMap { $0.isEmpty ? nil : $0 } ?? "من المملكة العربية السعودية", url.isEmpty ? "https://n01.radiojar.com/0tpy1h0kxtzuv" : url)
    }
    @MainActor static var on: Bool { cfg.on }
    @MainActor static var isCurrent: Bool { AudioPlayer.shared.current?.id == id }
    @MainActor static func track() -> Track {
        let c = cfg
        return Track(id: id, reciterId: "", title: tr(c.title), surah: tr(c.sub), surahNumber: 0, audio: c.url, image: "", durationSec: 0)
    }
    @MainActor static func toggle() {
        let p = AudioPlayer.shared
        if isCurrent { p.toggle() } else { AdhanPlayer.shared.stop(); p.play(track()) }
    }
}

/// «الحرم المكي · المسجد النبوي · إذاعة القرآن» on the live page.
struct LiveChips: View {
    @Binding var mosque: String
    @Binding var radio: Bool
    @Environment(\.pal) private var c
    var body: some View {
        let items: [(String, String)] = [("mk", tr("الحرم المكي"))] + (Haram.madinahOn ? [("md", tr("المسجد النبوي"))] : []) + (Radio.on ? [("radio", tr("إذاعة القرآن"))] : [])
        if items.count > 1 {
            HStack(spacing: 4) {
                ForEach(items, id: \.0) { k, label in
                    let on = k == "radio" ? radio : (!radio && mosque == k)
                    Button {
                        withAnimation(.easeOut(duration: 0.25)) {
                            if k == "radio" { radio = true } else { radio = false; Haram.choose(k); mosque = k }
                            UserDefaults.standard.set(radio, forKey: "liveRadio")
                        }
                    } label: {
                        HStack(spacing: 6) {
                            if k == "radio" { Circle().fill(Color(hex: 0xFFE5534B)).frame(width: 7, height: 7) }
                            Text(label).font(F.plex(12.5, .bold)).lineLimit(1).fixedSize()
                        }
                        .foregroundStyle(on ? c.onGold : c.text)
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background(Capsule().fill(on ? AnyShapeStyle(c.goldBrush) : AnyShapeStyle(Color.clear)))
                    }.buttonStyle(.plain)
                }
            }.padding(4).background(Capsule().fill(c.surface)).overlay(Capsule().stroke(c.line))
        }
    }
}

/// The radio's card (as on the site): its own cover, «على الهواء», the name, three fine lines that breathe while it plays,
/// a big play button with the sleep timer and sharing beside it.
struct RadioCard: View {
    @ObservedObject private var p = AudioPlayer.shared
    @ObservedObject private var clk = AudioPlayer.shared.clock
    @Environment(\.pal) private var c
    var body: some View {
        let cfg = Radio.cfg
        let mine = p.current?.id == Radio.id
        let playing = mine && p.playing
        let wait = playing && clk.buffering
        VStack(spacing: 14) {
            Image("RadioArt").resizable().scaledToFit()
                .clipShape(RoundedRectangle(cornerRadius: 22))
                .overlay(RoundedRectangle(cornerRadius: 22).stroke(.white.opacity(0.05)))
                .shadow(color: .black.opacity(0.45), radius: 24, y: 16)
                .scaleEffect(playing && !wait ? 1.0 : 0.97).animation(.easeOut(duration: 0.6), value: playing && !wait)
                .frame(maxWidth: 340).padding(.bottom, 6)
            HStack(spacing: 10) {
                HStack(spacing: 6) {
                    LiveDot(on: playing && !wait)
                    Text(tr("على الهواء")).font(F.plex(12, .bold))
                }.foregroundStyle(Color(hex: 0xFFE5534B)).padding(.horizontal, 11).padding(.vertical, 4)
                    .background(Capsule().fill(Color(hex: 0xFFE5534B).opacity(0.1))).overlay(Capsule().stroke(Color(hex: 0xFFE5534B).opacity(0.28)))
                Text(tr(cfg.sub)).font(F.plex(13)).foregroundStyle(c.muted)
            }
            Text(tr(cfg.title)).font(F.amiri(34, bold: true)).foregroundStyle(c.text).multilineTextAlignment(.center)
            Text(stateText(playing: playing, wait: wait)).font(F.plex(14)).foregroundStyle(c.muted).multilineTextAlignment(.center)
            RadioWave(playing: playing && !wait).frame(height: 56).padding(.vertical, 2)
            HStack(spacing: 18) {
                Menu {
                    ForEach([0, 15, 30, 60, 120], id: \.self) { m in
                        Button(sleepLabel(m)) { p.sleep(m) }
                    }
                } label: { roundIcon("timer", on: p.sleepAt != nil) }.accessibilityLabel(tr("إيقاف تلقائي"))
                Button { Radio.toggle() } label: {
                    ZStack {
                        Circle().fill(c.goldBrush).frame(width: 74, height: 74).shadow(color: c.gold.opacity(0.45), radius: 14, y: 8)
                        if wait { ProgressView().tint(c.onGold) } else { SiteIcon(name: playing ? "pause" : "play", size: 28, color: c.onGold) }
                    }
                }.buttonStyle(.plain).accessibilityLabel(playing ? tr("إيقاف الإذاعة") : tr("تشغيل الإذاعة"))
                ShareLink(item: URL(string: Repo.site + "live")!) { roundIcon("share", on: false) }
            }
        }
        .padding(.vertical, 22).padding(.horizontal, 18).frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: 28).fill(c.surface))
        .overlay(RoundedRectangle(cornerRadius: 28).stroke(c.line))
    }
    private func roundIcon(_ n: String, on: Bool) -> some View {
        SiteIcon(name: n, size: 20, color: on ? c.gold : c.muted).frame(width: 46, height: 46).overlay(Circle().stroke(c.line))
    }
    private func sleepLabel(_ m: Int) -> String {
        switch m { case 0: return tr("بدون إيقاف"); case 60: return tr("بعد ساعة"); case 120: return tr("بعد ساعتين"); default: return tr("بعد {0} دقيقة", m.ar) }
    }
    private func stateText(playing: Bool, wait: Bool) -> String {
        if wait { return tr("جارٍ الاتصال بالبث…") }
        if !playing { return tr("اضغط للاستماع إلى البث المباشر") }
        if let at = p.sleepAt { return tr("يتوقف تلقائيًا الساعة {0}", clockText(at)) }
        return tr("تستمع الآن إلى البث المباشر")
    }
    private func clockText(_ d: Date) -> String { let f = DateFormatter(); f.locale = Locale(identifier: L.code == "ar" ? "ar-EG-u-nu-latn" : L.code); f.dateFormat = "h:mm a"; return f.string(from: d) }
}

/// The red dot of «على الهواء», pulsing while it plays.
struct LiveDot: View {
    let on: Bool
    @State private var pulse = false
    var body: some View {
        Circle().fill(Color(hex: 0xFFE5534B)).frame(width: 7, height: 7)
            .overlay(Circle().stroke(Color(hex: 0xFFE5534B).opacity(pulse && on ? 0 : 0.6), lineWidth: pulse && on ? 8 : 0).scaleEffect(pulse && on ? 2 : 1))
            .onAppear { withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { pulse = true } }
    }
}

/// Three fine gold lines that breathe while the radio plays, and rest flat when it stops.
struct RadioWave: View {
    let playing: Bool
    @Environment(\.pal) private var c
    @State private var amp: Double = 0.06
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !playing && amp <= 0.07)) { tl in
            Canvas { ctx, size in
                let t = tl.date.timeIntervalSinceReferenceDate
                let lines: [(Double, Double, Double, CGFloat)] = [(1, 0.9, 1.4, 2), (0.55, 0.5, 2.1, 1.2), (0.35, 0.3, 3.3, 1.2)]
                for (i, ln) in lines.enumerated() {
                    var path = Path()
                    let w = Double(size.width), h = Double(size.height)
                    var x = 0.0
                    while x <= w {
                        let u = x / w
                        let env = pow(sin(Double.pi * u), 1.4)
                        let wave = sin(u * Double.pi * Double(4 + i * 2) + t * ln.2 + Double(i))
                        let mod = 0.7 + 0.3 * sin(t * 0.7 + u * 6)
                        let y = h / 2 + env * amp * h * 0.38 * ln.1 * wave * mod
                        if x == 0 { path.move(to: CGPoint(x: x, y: y)) } else { path.addLine(to: CGPoint(x: x, y: y)) }
                        x += 3
                    }
                    ctx.stroke(path, with: .color(c.gold.opacity(ln.0)), lineWidth: ln.3)
                }
            }
        }
        .onChange(of: playing) { on in withAnimation(.easeInOut(duration: 0.8)) { amp = on ? 1 : 0.06 } }
        .onAppear { amp = playing ? 1 : 0.06 }
    }
}
