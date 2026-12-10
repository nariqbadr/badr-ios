import SwiftUI

/// «إذاعة القرآن الكريم» from Saudi Arabia: a live stream played by the recitations' player (lock screen, background, sleep timer).
extension Notification.Name { static let radioOn = Notification.Name("radioOn") }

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
        // the stream above goes quiet while the radio plays
        if p.playing { NotificationCenter.default.post(name: .radioOn, object: nil); watch() } else { watcher?.cancel() }
    }
    /// 2.10.198: a stream that does not come within 15 s is tried again, twice; then the radio stops with a word instead of
    /// «جارٍ الاتصال بالبث…» turning for ever
    @MainActor private static var watcher: Task<Void, Never>?
    @MainActor static func watch() {
        watcher?.cancel()
        watcher = Task { @MainActor in
            var waited = 0, tries = 0
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                let p = AudioPlayer.shared
                guard p.current?.id == id, p.playing else { return }
                waited = p.clock.buffering ? waited + 1 : 0
                if waited >= 15 {
                    waited = 0; tries += 1
                    if tries > 2 { p.pause(); UIState.shared?.say(tr("تعذّر الاتصال بالإذاعة. حاول مرة أخرى بعد قليل.")); return }
                    p.play(track())
                }
            }
        }
    }
}

/// One of the two mosques under the player: its picture with «مباشر», its city and name, and what is happening there now.
struct MosquePick: View {
    let k: String, on: Bool, pick: () -> Void
    @Environment(\.pal) private var c
    var body: some View {
        let src = Haram.src(k), m = Haram.mosque(k)
        Button(action: pick) {
            VStack(alignment: .leading, spacing: 6) {
                ZStack {
                    Color(hex: 0xFF0B1714)
                    if !src.poster.isEmpty { RemoteImage(raw: src.poster) }
                    LinearGradient(colors: [.black.opacity(0.05), .black.opacity(0.45)], startPoint: .top, endPoint: .bottom)
                    if !on { SiteIcon(name: "play", size: 16, color: .white).frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.2))) }
                }
                .aspectRatio(16 / 10, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(alignment: .topLeading) {
                    HStack(spacing: 4) { Circle().fill(.white).frame(width: 5, height: 5); Text(tr("مباشر")).font(F.plex(10.5, .bold)) }
                        .foregroundStyle(.white).padding(.horizontal, 7).padding(.vertical, 2).background(Capsule().fill(Color(hex: 0xFFE5534B))).padding(6)
                }
                .overlay(alignment: .bottomLeading) {
                    if on { Text(tr("يُعرض الآن")).font(F.plex(10.5, .semibold)).foregroundStyle(.white).padding(.horizontal, 7).padding(.vertical, 2).background(Capsule().fill(.black.opacity(0.6))).padding(6) }
                }
                Text(m.city).font(F.plex(11.5, .semibold)).foregroundStyle(c.gold)
                Text(m.name).font(F.amiri(18, bold: true)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.8)
                TimelineView(.periodic(from: .now, by: 1)) { tl in
                    let st = Haram.state(k, tl.date)
                    Text(st.kind == "now" ? st.label : "\(st.label) \(st.value)").font(F.plex(11)).foregroundStyle(c.muted).lineLimit(2).monospacedDigit()
                }
            }
            .padding(8).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 18).fill(c.surface))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(on ? c.gold : c.line, lineWidth: on ? 1.5 : 1))
            .shadow(color: on ? c.gold.opacity(0.25) : .clear, radius: 12, y: 6)
        }.buttonStyle(.plain).disabled(on)
    }
}

/// A small heading with a hairline after it («إذاعة القرآن الكريم ———»).
struct SectionLine: View {
    let title: String
    @Environment(\.pal) private var c
    var body: some View {
        HStack(spacing: 10) { Text(title).font(F.plex(14, .bold)).foregroundStyle(c.muted); Rectangle().fill(c.line).frame(height: 1) }.padding(.top, 10)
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
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 14) {
                Image("RadioArt").resizable().scaledToFit().frame(width: 96, height: 96)
                    .clipShape(RoundedRectangle(cornerRadius: 14)).shadow(color: .black.opacity(0.4), radius: 10, y: 6)
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        HStack(spacing: 5) { LiveDot(on: playing && !wait); Text(tr("على الهواء")).font(F.plex(11, .bold)) }
                            .foregroundStyle(Color(hex: 0xFFE5534B)).padding(.horizontal, 9).padding(.vertical, 3)
                            .background(Capsule().fill(Color(hex: 0xFFE5534B).opacity(0.1))).overlay(Capsule().stroke(Color(hex: 0xFFE5534B).opacity(0.28)))
                        Text(tr(cfg.sub)).font(F.plex(11.5)).foregroundStyle(c.muted).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    Text(tr(cfg.title)).font(F.amiri(24, bold: true)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.7)
                    Text(stateText(playing: playing, wait: wait)).font(F.plex(12.5)).foregroundStyle(c.muted).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 0)
            }
            RadioWave(playing: playing && !wait).frame(height: 36)
            HStack(spacing: 10) {
                Button { Radio.toggle() } label: {
                    ZStack {
                        Circle().fill(c.goldBrush).frame(width: 56, height: 56).shadow(color: c.gold.opacity(0.4), radius: 10, y: 6)
                        if wait { ProgressView().tint(c.onGold) } else { SiteIcon(name: playing ? "pause" : "play", size: 24, color: c.onGold) }
                    }
                }.buttonStyle(.plain).accessibilityLabel(playing ? tr("إيقاف الإذاعة") : tr("تشغيل الإذاعة"))
                Menu {
                    ForEach([0, 15, 30, 60, 120], id: \.self) { m in Button(sleepLabel(m)) { p.sleep(m) } }
                } label: {
                    HStack(spacing: 8) { SiteIcon(name: "timer", size: 18, color: p.sleepAt != nil ? c.gold : c.muted); Text(p.sleepAt != nil ? stateText(playing: true, wait: false) : tr("بدون إيقاف")).font(F.plex(13, .medium)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.7) }
                        .frame(maxWidth: .infinity).frame(height: 44).overlay(Capsule().stroke(c.line))
                }.accessibilityLabel(tr("إيقاف تلقائي"))
                Button { share(tr("البث المباشر والإذاعة") + " — " + tr("بدر التلاوات") + "\n" + Repo.site + "live") } label: { roundIcon("share", on: false) }
            }
        }
        .padding(14).frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: 24).fill(c.surface))
        .overlay(RoundedRectangle(cornerRadius: 24).stroke(c.line))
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
