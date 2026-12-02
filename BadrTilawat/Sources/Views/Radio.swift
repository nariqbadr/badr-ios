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

/// The radio's card: the ornament turning while it plays, the «على الهواء» mark, moving bars, a big play button and a sleep timer.
struct RadioCard: View {
    @ObservedObject private var p = AudioPlayer.shared
    @ObservedObject private var clk = AudioPlayer.shared.clock
    @Environment(\.pal) private var c
    var body: some View {
        let cfg = Radio.cfg
        let mine = p.current?.id == Radio.id
        let playing = mine && p.playing, wait = playing && clk.buffering
        VStack(spacing: 18) {
            ZStack {
                TimelineView(.animation(minimumInterval: 1 / 30, paused: !playing)) { tl in
                    let a = playing ? tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 40) / 40 * 360 : 0
                    RadioOrnament().stroke(c.gold.opacity(0.35), lineWidth: 1).rotationEffect(.degrees(a))
                }
                Circle().fill(c.goldBrush).frame(width: 112, height: 112)
                    .overlay(SiteIcon(name: "mic", size: 44, color: c.onGold))
                    .shadow(color: c.gold.opacity(playing ? 0.45 : 0.2), radius: playing ? 26 : 12)
                    .scaleEffect(playing && !wait ? 1.02 : 1).animation(playing ? .easeInOut(duration: 1.2).repeatForever(autoreverses: true) : .default, value: playing)
                HStack(spacing: 6) {
                    Circle().fill(Color(hex: 0xFFE5534B)).frame(width: 8, height: 8)
                    Text(tr("على الهواء")).font(F.plex(12, .bold)).foregroundStyle(.white)
                }.padding(.horizontal, 12).padding(.vertical, 5).background(Capsule().fill(.black.opacity(0.55))).overlay(Capsule().stroke(.white.opacity(0.12)))
                    .frame(maxHeight: .infinity, alignment: .bottom)
            }.frame(width: 230, height: 230)
            VStack(spacing: 4) {
                Text(tr(cfg.sub)).font(F.plex(13, .semibold)).foregroundStyle(c.gold)
                Text(tr(cfg.title)).font(F.amiri(32, bold: true)).foregroundStyle(c.text).multilineTextAlignment(.center)
                Text(wait ? tr("جارٍ الاتصال بالبث…") : playing ? (p.sleepAt.map { tr("يتوقف تلقائيًا الساعة {0}", clockText($0)) } ?? tr("تستمع الآن إلى البث المباشر")) : tr("اضغط للاستماع إلى البث المباشر"))
                    .font(F.plex(14)).foregroundStyle(c.muted).multilineTextAlignment(.center)
            }
            RadioBars(playing: playing && !wait).frame(height: 40).padding(.horizontal, 24)
            HStack(spacing: 16) {
                Menu {
                    ForEach([0, 15, 30, 60, 120], id: \.self) { m in
                        Button(m == 0 ? tr("بدون إيقاف") : m == 60 ? tr("بعد ساعة") : m == 120 ? tr("بعد ساعتين") : tr("بعد {0} دقيقة", m.ar)) { p.sleep(m) }
                    }
                } label: {
                    SiteIcon(name: "timer", size: 20, color: p.sleepAt != nil ? c.gold : c.muted).frame(width: 48, height: 48).background(Circle().fill(c.surface)).overlay(Circle().stroke(c.line))
                }.accessibilityLabel(tr("إيقاف تلقائي"))
                Button { Radio.toggle() } label: {
                    ZStack {
                        Circle().fill(c.goldBrush).frame(width: 78, height: 78).shadow(color: c.gold.opacity(0.4), radius: 14, y: 8)
                        if wait { ProgressView().tint(c.onGold) } else { SiteIcon(name: playing ? "pause" : "play", size: 30, color: c.onGold) }
                    }
                }.buttonStyle(.plain).accessibilityLabel(playing ? tr("إيقاف الإذاعة") : tr("تشغيل الإذاعة"))
                ShareLink(item: URL(string: Repo.site + "live")!) { SiteIcon(name: "share", size: 20, color: c.muted).frame(width: 48, height: 48).background(Circle().fill(c.surface)).overlay(Circle().stroke(c.line)) }
            }
        }
        .padding(.vertical, 30).padding(.horizontal, 18).frame(maxWidth: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 28).fill(LinearGradient(colors: [c.gold.opacity(0.16), c.surface.opacity(0.6), c.surface], startPoint: .top, endPoint: .bottom))
        )
        .overlay(RoundedRectangle(cornerRadius: 28).stroke(c.line))
    }
    private func clockText(_ d: Date) -> String { let f = DateFormatter(); f.locale = Locale(identifier: L.code == "ar" ? "ar-EG-u-nu-latn" : L.code); f.dateFormat = "h:mm a"; return f.string(from: d) }
}

/// The moving bars under the radio's name.
struct RadioBars: View {
    let playing: Bool
    @Environment(\.pal) private var c
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 20, paused: !playing)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            HStack(alignment: .bottom, spacing: 4) {
                ForEach(0..<26, id: \.self) { i in
                    let v = playing ? 0.18 + 0.72 * abs(sin(t * (1.6 + Double(i % 5) * 0.37) + Double(i) * 0.9)) : 0.14
                    RoundedRectangle(cornerRadius: 3).fill(c.goldBrush).frame(maxWidth: .infinity).frame(height: max(4, 40 * v)).opacity(playing ? 0.95 : 0.45)
                }
            }.frame(maxHeight: .infinity, alignment: .bottom)
        }
    }
}

/// The eight-point star with its circles, behind the radio's disc.
struct RadioOrnament: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path(); let c = CGPoint(x: r.midX, y: r.midY), R = min(r.width, r.height) / 2
        for k in 0..<8 { let a = Double(k) * .pi / 4 - .pi / 2, rr = k % 2 == 0 ? R * 0.92 : R * 0.34
            let pt = CGPoint(x: c.x + rr * cos(a), y: c.y + rr * sin(a)); if k == 0 { p.move(to: pt) } else { p.addLine(to: pt) } }
        p.closeSubpath()
        let s = R * 0.64; p.addRect(CGRect(x: c.x - s, y: c.y - s, width: 2 * s, height: 2 * s))
        p.addPath(Path(CGRect(x: c.x - s, y: c.y - s, width: 2 * s, height: 2 * s)).applying(CGAffineTransform(translationX: -c.x, y: -c.y).concatenating(CGAffineTransform(rotationAngle: .pi / 4)).concatenating(CGAffineTransform(translationX: c.x, y: c.y))))
        p.addEllipse(in: CGRect(x: c.x - R * 0.4, y: c.y - R * 0.4, width: R * 0.8, height: R * 0.8))
        p.addEllipse(in: CGRect(x: c.x - R * 0.7, y: c.y - R * 0.7, width: R * 1.4, height: R * 1.4))
        return p
    }
}
