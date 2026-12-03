import SwiftUI
import AVKit
import PhotosUI

// MARK: - Community 2.0 views: the composer's media preview, the ring counter, polls, edits, bookmarks, tags, drafts.

/// characters as the site counts them (mb_strlen: Arabic marks count, as they are sent)
func ulen(_ s: String) -> Int { s.unicodeScalars.count }
/// @handles kept whole in a right-to-left line (as RichText shows them)
func cmIsolate(_ s: String) -> String { s.replacingOccurrences(of: "@([A-Za-z0-9_]{3,20})", with: "\u{2066}@$1\u{2069}", options: .regularExpression) }
func uclip(_ s: String, _ n: Int) -> String { ulen(s) <= n ? s : String(String.UnicodeScalarView(s.unicodeScalars.prefix(n))) }

/// A picked photo or video: shown first, attached after ✓, then sent (progress on its thumbnail, a retry if it fails).
@MainActor final class Att: ObservableObject, Identifiable {
    let id = UUID()
    let kind: String
    let image: UIImage?
    let video: URL?
    @Published var thumb: UIImage?
    @Published var duration: Double = 0
    @Published var alt = ""
    @Published var media: CMedia?
    /// 0 sending · 1 sent · 2 failed
    @Published var state = 0
    var task: Task<Void, Never>?
    init(image: UIImage) { kind = "image"; self.image = image; video = nil; thumb = image }
    init(video: URL) { kind = "video"; image = nil; self.video = video }
    /// the video's first frame and its length
    func loadThumb() async {
        guard let video else { return }
        let a = AVURLAsset(url: video)
        if let d = try? await a.load(.duration), d.seconds.isFinite { duration = d.seconds }
        let g = AVAssetImageGenerator(asset: a); g.appliesPreferredTrackTransform = true; g.maximumSize = CGSize(width: 720, height: 720)
        if let r = try? await g.image(at: .zero) { thumb = UIImage(cgImage: r.image) }
    }
}
struct PendingBox: Identifiable { let id = UUID(); let items: [Att] }

/// X's circular counter: gold, amber from 260, red past 280 (the characters left shown from 20)
struct CharRing: View {
    let count: Int; var limit = 280; var size: CGFloat = 26
    @Environment(\.pal) private var c
    var body: some View {
        let left = limit - count, near = left <= 20
        let col: Color = count > limit ? c.danger : count >= limit - 20 ? Color(hex: 0xFFF2A33A) : c.gold
        ZStack {
            Circle().stroke(c.line, lineWidth: 2.4)
            Circle().trim(from: 0, to: min(1, CGFloat(count) / CGFloat(limit))).stroke(col, style: StrokeStyle(lineWidth: 2.4, lineCap: .round)).rotationEffect(.degrees(-90))
            if near { Text(left.ar).font(F.plex(left <= -100 ? 9 : 11, .semibold)).foregroundStyle(count > limit ? c.danger : c.muted).lineLimit(1).minimumScaleFactor(0.6).padding(2) }
        }
        .frame(width: near ? size + 6 : size, height: near ? size + 6 : size)
        .opacity(count == 0 ? 0.55 : 1)
        .animation(.easeOut(duration: 0.22), value: near)
        .animation(.easeOut(duration: 0.22), value: count > limit)
        .accessibilityLabel(tr("متبقٍ {0} حرفًا", left.ar))
    }
}

/// A thumbnail in the composer: the photo, or the video's first frame with ▶ and its length; ✕ removes it.
struct AttThumb: View {
    @ObservedObject var a: Att
    var showAlt = false
    let open: () -> Void; let remove: () -> Void; let retry: () -> Void
    @EnvironmentObject var cm: Community
    @Environment(\.pal) private var c
    var body: some View {
        ZStack {
            Group { if let t = a.thumb { Image(uiImage: t).resizable().scaledToFill() } else { Rectangle().fill(c.surface2) } }
                .frame(width: 118, height: 118).clipped()
            if a.kind == "video" && a.state != 2 { SiteIcon(name: "play", size: 22, color: .white).frame(width: 42, height: 42).background(Circle().fill(Color.black.opacity(0.45))) }
            if a.state == 0 {
                Color.black.opacity(0.32)
                if a.kind == "video" && cm.videoPct >= 0 {
                    ZStack {
                        Circle().stroke(Color.white.opacity(0.3), lineWidth: 3)
                        Circle().trim(from: 0, to: CGFloat(cm.videoPct) / 100).stroke(c.gold, style: StrokeStyle(lineWidth: 3, lineCap: .round)).rotationEffect(.degrees(-90))
                        Text(tr("{0}٪", cm.videoPct.ar)).font(F.plex(12, .semibold)).foregroundStyle(.white)
                    }.frame(width: 50, height: 50).animation(.easeOut(duration: 0.25), value: cm.videoPct)
                } else { ProgressView().tint(.white) }
            }
            if a.state == 2 {
                Color.black.opacity(0.55)
                VStack(spacing: 4) { Ico(name: "refresh", size: 22, color: .white); Text(tr("إعادة المحاولة")).font(F.plex(11.5, .semibold)).foregroundStyle(.white) }
            }
        }
        .frame(width: 118, height: 118).clipShape(RoundedRectangle(cornerRadius: 16)).overlay(RoundedRectangle(cornerRadius: 16).stroke(c.lineSoft))
        .overlay(alignment: .bottomLeading) {
            if a.kind == "video" && a.duration >= 1 { badge(Fmt.dur(Int(a.duration.rounded()))) }
            else if showAlt && !a.alt.isEmpty { badge("ALT") }
        }
        .overlay(alignment: .topTrailing) {
            Button(action: remove) { Ico(name: "close", size: 13, color: .white).frame(width: 26, height: 26).background(Circle().fill(Color.black.opacity(0.62))) }
                .buttonStyle(.plain).padding(5).accessibilityLabel(tr("إزالة"))
        }
        .contentShape(Rectangle())
        .onTapGesture { if a.state == 2 { retry() } else { open() } }
        .transition(.scale(scale: 0.85).combined(with: .opacity))
    }
    private func badge(_ t: String) -> some View {
        Text(t).font(.system(size: 11, weight: .bold).monospacedDigit()).foregroundStyle(.white).environment(\.layoutDirection, .leftToRight)
            .padding(.horizontal, 6).padding(.vertical, 2).background(Capsule().fill(Color.black.opacity(0.62))).padding(6)
    }
}

// MARK: the full-screen preview (before attaching, and again from a thumbnail)

/// Dark, edge to edge: a video plays inline (play/pause, scrubber, time, mute), photos swipe and zoom; ✕ discards,
/// the gold ✓ attaches. Opened again from a thumbnail: «نص بديل» for a photo, and «إزالة».
struct MediaPreview: View {
    let items: [Att]; let confirm: Bool
    var start = 0
    var allowAlt = false
    let onConfirm: () -> Void
    let onCancel: () -> Void
    var onRemove: ((Att) -> Void)? = nil
    @State private var list: [Att] = []
    @State private var i = 0
    @State private var altFor: Att?
    @Environment(\.pal) private var c
    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            TabView(selection: $i) {
                ForEach(Array(list.enumerated()), id: \.element.id) { k, a in
                    Group {
                        if a.kind == "video", let u = a.video { PreviewVideo(url: u, active: k == i) }
                        else if let img = a.image { ZoomLocal(img: img) }
                    }.tag(k)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: list.count > 1 ? .always : .never)).ignoresSafeArea()
            // 2.10.209: placed by the window's own insets — opened straight after the photo picker, the cover was laid out with
            // no safe area and «تم» / «إلغاء» sat under the clock and the battery, where they cannot be tapped
            VStack(spacing: 0) {
                top.padding(.top, WinInsets.top)
                Spacer()
                if let a = list[safe: i], a.kind == "image", allowAlt { AltBar(a: a) { altFor = a }.padding(.bottom, (list.count > 1 ? 34 : 18) + WinInsets.bottom) }
            }
            .ignoresSafeArea()
        }
        .environment(\.layoutDirection, L.dir).environment(\.pal, c).preferredColorScheme(.dark)
        .onAppear { if list.isEmpty { list = items; i = min(max(0, start), max(0, items.count - 1)) } }
        .bzSheet(item: $altFor) { a in AltSheet(a: a).presentationDetents([.medium, .large]) }
        .task { if Demo.on && RootView.shot == "cmalt" { try? await Task.sleep(nanoseconds: 900_000_000); altFor = list.first } }
    }
    private var top: some View {
        HStack(spacing: 10) {
            Button(action: onCancel) {
                HStack(spacing: 6) { Ico(name: "close", size: 15, color: .white); if confirm { Text(tr("إلغاء")).font(F.plex(15, .semibold)).foregroundStyle(.white) } }
                    .padding(.horizontal, confirm ? 14 : 0).frame(minWidth: 42, minHeight: 42).background(Capsule().fill(Color.white.opacity(0.14)))
            }.buttonStyle(Press()).accessibilityLabel(confirm ? tr("إلغاء") : tr("إغلاق"))
            Spacer(minLength: 4)
            if list.count > 1 { Text("\((i + 1).ar) / \(list.count.ar)").font(F.plex(13, .medium)).foregroundStyle(.white.opacity(0.75)) }
            Spacer(minLength: 4)
            if confirm {
                Button(action: onConfirm) {
                    HStack(spacing: 6) { Ico(name: "check", size: 17, color: c.onGold); Text(tr("تم")).font(F.plex(15, .bold)).foregroundStyle(c.onGold) }
                        .padding(.horizontal, 18).frame(minHeight: 42).background(Capsule().fill(c.goldBrush)).shadow(color: c.gold.opacity(0.4), radius: 8, y: 2)
                }.buttonStyle(Press()).accessibilityLabel(tr("تم"))
            } else if let onRemove, let a = list[safe: i] {
                Button {
                    onRemove(a)
                    withAnimation(.easeOut(duration: 0.25)) { list.removeAll { $0.id == a.id }; i = min(i, max(0, list.count - 1)) }
                    if list.isEmpty { onCancel() }
                } label: {
                    HStack(spacing: 6) { Ico(name: "trash", size: 16, color: .white); Text(tr("إزالة")).font(F.plex(14.5, .semibold)).foregroundStyle(.white) }
                        .padding(.horizontal, 14).frame(minHeight: 42).background(Capsule().fill(Color.white.opacity(0.14)))
                }.buttonStyle(Press())
            }
        }.padding(.horizontal, 16).padding(.top, 6)
    }
}

/// «نص بديل» under a photo in the preview (its text when it has one)
private struct AltBar: View {
    @ObservedObject var a: Att
    let edit: () -> Void
    @Environment(\.pal) private var c
    var body: some View {
        Button(action: edit) {
            HStack(spacing: 8) {
                Text("ALT").font(.system(size: 11, weight: .heavy)).foregroundStyle(a.alt.isEmpty ? .white : c.onGold)
                    .padding(.horizontal, 5).padding(.vertical, 1).background(RoundedRectangle(cornerRadius: 4).fill(a.alt.isEmpty ? Color.white.opacity(0.25) : c.gold))
                Text(a.alt.isEmpty ? tr("نص بديل") : a.alt).font(F.plex(14, .medium)).foregroundStyle(.white).lineLimit(1)
                if !a.alt.isEmpty { Ico(name: "pencil", size: 14, color: .white.opacity(0.8)) }
            }
            .padding(.horizontal, 14).frame(minHeight: 40).background(Capsule().fill(Color.white.opacity(0.14))).overlay(Capsule().stroke(Color.white.opacity(0.18)))
        }.buttonStyle(Press()).padding(.horizontal, 24)
    }
}

/// The ALT text of one photo (up to 420 characters)
struct AltSheet: View {
    @ObservedObject var a: Att
    @Environment(\.dismiss) private var dismiss
    @Environment(\.pal) private var c
    @State private var t = ""
    @FocusState private var on: Bool
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SheetHead(title: tr("نص بديل"))
                HStack(alignment: .top, spacing: 12) {
                    if let th = a.thumb { Image(uiImage: th).resizable().scaledToFill().frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 12)) }
                    Text(tr("صِف الصورة لمن لا يراها — يقرؤه قارئ الشاشة لفاقدي البصر.")).font(F.plex(13)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
                }.padding(.horizontal, 22)
                TextField(tr("اكتب وصف الصورة…"), text: Binding(get: { t }, set: { t = uclip($0, 420) }), axis: .vertical)
                    .font(F.plex(15)).lineLimit(3...8).focused($on).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)).padding(.horizontal, 22)
                HStack {
                    Text("\(ulen(t).ar) / \(420.ar)").font(F.plex(12)).foregroundStyle(ulen(t) >= 400 ? c.danger : c.muted)
                    Spacer()
                    GoldButton(title: tr("حفظ"), icon: "checkmark") { a.alt = t.trimmingCharacters(in: .whitespacesAndNewlines); dismiss() }
                }.padding(.horizontal, 22)
            }.padding(.bottom, 20)
        }
        .onAppear { t = a.alt; DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { on = true } }
    }
}

/// a photo that pinches to zoom (twice tapped: in / out), moved about when zoomed
private struct ZoomLocal: View {
    let img: UIImage
    @State private var z: CGFloat = 1
    @State private var base: CGFloat = 1
    @State private var off: CGSize = .zero
    @State private var last: CGSize = .zero
    var body: some View {
        Image(uiImage: img).resizable().scaledToFit().scaleEffect(z).offset(off)
            .frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
            .gesture(MagnificationGesture().onChanged { z = min(5, max(1, base * $0)) }.onEnded { _ in base = z; if z <= 1.02 { reset() } })
            .simultaneousGesture(TapGesture(count: 2).onEnded { if z > 1 { reset() } else { withAnimation(.spring(response: 0.32, dampingFraction: 0.86)) { z = 2.5; base = 2.5 } } })
            .highPriorityGesture(DragGesture().onChanged { v in off = CGSize(width: last.width + v.translation.width, height: last.height + v.translation.height) }.onEnded { _ in last = off }, including: z > 1 ? .all : .subviews)
            .accessibilityAddTraits(.isImage)
    }
    private func reset() { withAnimation(.spring(response: 0.32, dampingFraction: 0.86)) { z = 1; base = 1; off = .zero; last = .zero } }
}

/// a video's player for the preview
@MainActor final class PreviewPlayer: ObservableObject {
    let player: AVPlayer
    @Published var t: Double = 0
    @Published var dur: Double = 0
    @Published var playing = false
    @Published var muted = false
    var scrubbing = false
    private var obs: Any?
    private var endObs: NSObjectProtocol?
    init(_ url: URL) {
        player = AVPlayer(url: url)
        obs = player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.1, preferredTimescale: 600), queue: .main) { [weak self] tm in
            Task { @MainActor in
                guard let self else { return }
                if !self.scrubbing { self.t = tm.seconds }
                if let d = self.player.currentItem?.duration.seconds, d.isFinite, d > 0, d != self.dur { self.dur = d }
            }
        }
        endObs = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: player.currentItem, queue: .main) { [weak self] _ in
            Task { @MainActor in guard let self else { return }; self.playing = false; self.player.seek(to: .zero); self.t = 0 }
        }
        Task { @MainActor [weak self] in
            if let d = try? await self?.player.currentItem?.asset.load(.duration), d.seconds.isFinite, d.seconds > 0 { self?.dur = d.seconds }
        }
    }
    func toggle() { if playing { pause() } else { AudioPlayer.shared.pause(); player.play(); playing = true } }
    func pause() { player.pause(); playing = false }
    func seek(_ s: Double) { player.seek(to: CMTime(seconds: s, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) }
    func setMuted(_ m: Bool) { muted = m; player.isMuted = m }
    func stop() {
        pause()
        if let obs { player.removeTimeObserver(obs); self.obs = nil }
        if let endObs { NotificationCenter.default.removeObserver(endObs); self.endObs = nil }
    }
}
struct PlayerLayerView: UIViewRepresentable {
    let player: AVPlayer
    final class V: UIView { override class var layerClass: AnyClass { AVPlayerLayer.self }; var pl: AVPlayerLayer { layer as! AVPlayerLayer } }
    func makeUIView(context: Context) -> V { let v = V(); v.pl.player = player; v.pl.videoGravity = .resizeAspect; v.backgroundColor = .black; return v }
    func updateUIView(_ v: V, context: Context) { if v.pl.player !== player { v.pl.player = player } }
}
private struct PreviewVideo: View {
    let url: URL; let active: Bool
    @StateObject private var pp: PreviewPlayer
    @Environment(\.pal) private var c
    init(url: URL, active: Bool) { self.url = url; self.active = active; _pp = StateObject(wrappedValue: PreviewPlayer(url)) }
    var body: some View {
        ZStack {
            PlayerLayerView(player: pp.player).ignoresSafeArea()
            Color.clear.contentShape(Rectangle()).onTapGesture { withAnimation(.easeOut(duration: 0.2)) { pp.toggle() } }
            if !pp.playing {
                Button { withAnimation(.easeOut(duration: 0.2)) { pp.toggle() } } label: {
                    SiteIcon(name: "play", size: 30, color: c.onGold).frame(width: 72, height: 72).background(Circle().fill(c.goldBrush)).shadow(color: .black.opacity(0.35), radius: 10, y: 3)
                }.buttonStyle(Press(scale: 0.92)).transition(.scale(scale: 0.85).combined(with: .opacity)).accessibilityLabel(tr("تشغيل الفيديو"))
            }
            VStack { Spacer(); controls }
        }
        .onChange(of: active) { on in if !on { pp.pause() } }
        .onDisappear { pp.pause() }
    }
    private func time(_ s: Double) -> String { let v = Int(max(0, s.isFinite ? s : 0)); return String(format: "%d:%02d", v / 60, v % 60) }
    private var controls: some View {
        HStack(spacing: 10) {
            Button { pp.toggle() } label: { SiteIcon(name: pp.playing ? "pause" : "play", size: 20, color: .white).frame(width: 34, height: 34) }.buttonStyle(.plain).accessibilityLabel(pp.playing ? tr("إيقاف مؤقت") : tr("تشغيل"))
            Text(time(pp.t)).font(.system(size: 12, weight: .medium).monospacedDigit()).foregroundStyle(.white)
            Slider(value: Binding(get: { min(pp.t, max(pp.dur, 0.1)) }, set: { pp.t = $0; pp.seek($0) }), in: 0...max(pp.dur, 0.1), onEditingChanged: { pp.scrubbing = $0 }).tint(c.gold)
            Text(time(pp.dur)).font(.system(size: 12, weight: .medium).monospacedDigit()).foregroundStyle(.white.opacity(0.75))
            Button { pp.setMuted(!pp.muted) } label: { SiteIcon(name: pp.muted ? "mute" : "volume", size: 19, color: .white).frame(width: 34, height: 34) }.buttonStyle(.plain).accessibilityLabel(pp.muted ? tr("تشغيل الصوت") : tr("كتم الصوت"))
        }
        // a timeline runs left to right in every language (as the system's players)
        .environment(\.layoutDirection, .leftToRight)
        .padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(Color.black.opacity(0.5))).overlay(Capsule().stroke(Color.white.opacity(0.12)))
        .padding(.horizontal, 14).padding(.bottom, 18 + WinInsets.bottom)
        .ignoresSafeArea()
    }
}

/// The key window's safe-area insets (the clock and the Dynamic Island above, the home bar below), read from UIKit: a full
/// screen cover shown as the photo picker closes can be given none by SwiftUI. At least 20 above (a phone without a notch).
enum WinInsets {
    @MainActor static var all: UIEdgeInsets {
        UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows).first { $0.isKeyWindow }?.safeAreaInsets ?? .zero
    }
    @MainActor static var top: CGFloat { max(20, all.top) }
    @MainActor static var bottom: CGFloat { all.bottom }
}

// MARK: polls

/// The poll editor in the composer: 2–4 options (25 characters each) and how long it stays open.
struct PollEditor: View {
    @Binding var options: [String]
    @Binding var hours: Int
    let onRemove: () -> Void
    @Environment(\.pal) private var c
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Ico(name: "chart.bar.xaxis", size: 18, color: c.gold)
                Text(tr("استطلاع")).font(F.plex(14.5, .bold)).foregroundStyle(c.text)
                Spacer()
                Button(action: onRemove) { Text(tr("إزالة الاستطلاع")).font(F.plex(13, .semibold)).foregroundStyle(c.danger) }.buttonStyle(.plain)
            }
            ForEach(options.indices, id: \.self) { k in
                HStack(spacing: 8) {
                    TextField(k < 2 ? tr("الخيار {0}", (k + 1).ar) : tr("الخيار {0} (اختياري)", (k + 1).ar),
                              text: Binding(get: { options[safe: k] ?? "" }, set: { v in if k < options.count { options[k] = String(v.replacingOccurrences(of: "\n", with: " ").prefix(25)) } }))
                        .font(F.plex(15)).padding(.leading, 14).padding(.trailing, 34).frame(height: 46)
                        .background(RoundedRectangle(cornerRadius: 14).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(c.line))
                        .overlay(alignment: .trailing) {
                            let n = (options[safe: k] ?? "").count
                            if n > 0 { Text((25 - n).ar).font(F.plex(11)).foregroundStyle(n >= 22 ? c.danger : c.faint).padding(.trailing, 12) }
                        }
                    if k >= 2 {
                        Button { withAnimation(.easeOut(duration: 0.22)) { if k < options.count { _ = options.remove(at: k) } } } label: { Ico(name: "close", size: 14, color: c.muted).frame(width: 32, height: 32) }
                            .buttonStyle(.plain).accessibilityLabel(tr("إزالة"))
                    }
                }
            }
            if options.count < 4 {
                Button { withAnimation(.easeOut(duration: 0.22)) { options.append("") } } label: {
                    HStack(spacing: 6) { Ico(name: "plus", size: 16, color: c.gold); Text(tr("إضافة خيار")).font(F.plex(14, .semibold)).foregroundStyle(c.gold) }.padding(.vertical, 4)
                }.buttonStyle(.plain)
            }
            Text(tr("مدة الاستطلاع")).font(F.plex(13, .semibold)).foregroundStyle(c.muted).padding(.top, 2)
            FlowLayout(spacing: 6) { ForEach(POLL_HOURS, id: \.0) { h in Pill(title: h.1, on: hours == h.0) { hours = h.0 } } }
        }
        .padding(14).background(RoundedRectangle(cornerRadius: 18).fill(c.surface.opacity(0.45))).overlay(RoundedRectangle(cornerRadius: 18).stroke(c.gold.opacity(0.35)))
    }
}

/// A poll in a post: outlined options to vote; after voting (or once it ends, or for its writer) bars with the share of each,
/// the leading one bold, ✓ on the viewer's choice; «N صوت · متبقٍ ٥ ساعات».
struct PollView: View {
    let p: Post
    @EnvironmentObject var cm: Community
    @Environment(\.pal) private var c
    private var ui: UIState { UIState.shared! }
    @State private var busy = false
    @State private var shown = false
    @State private var tick = 0
    var body: some View {
        let _ = tick
        if let q = p.poll {
            let reveal = q.mine >= 0 || q.ended || p.mine
            let top = q.options.map(\.votes).max() ?? 0
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(q.options.enumerated()), id: \.offset) { k, o in
                    if reveal { bar(o, k, q, top) }
                    else {
                        Button { vote(k) } label: {
                            Text(o.text).font(F.plex(15, .semibold)).foregroundStyle(c.gold).lineLimit(2).multilineTextAlignment(.center)
                                .frame(maxWidth: .infinity).padding(.vertical, 9).padding(.horizontal, 14)
                                .overlay(Capsule().stroke(c.gold.opacity(0.75), lineWidth: 1.2)).contentShape(Capsule())
                        }.buttonStyle(Press()).disabled(busy)
                    }
                }
                Text(q.votesText + " · " + q.left).font(F.plex(12.5)).foregroundStyle(c.muted)
            }
            .padding(.top, 10)
            .onAppear { if reveal && !shown { withAnimation(.easeOut(duration: 0.35)) { shown = true } } }
        }
    }
    private func bar(_ o: Poll.Opt, _ k: Int, _ q: Poll, _ top: Int) -> some View {
        let pct = q.total > 0 ? Double(o.votes) / Double(q.total) : 0
        let win = top > 0 && o.votes == top
        return ZStack(alignment: .leading) {
            // a faint track the whole width, the share filled in over it
            RoundedRectangle(cornerRadius: 10).fill(c.surface.opacity(0.35)).overlay(RoundedRectangle(cornerRadius: 10).stroke(c.lineSoft))
            GeometryReader { g in
                RoundedRectangle(cornerRadius: 10).fill(win ? c.gold.opacity(0.30) : c.surface3.opacity(0.9))
                    .frame(width: max(10, g.size.width * pct * (shown ? 1 : 0)))
            }
            HStack(spacing: 6) {
                Text(o.text).font(F.plex(14.5, win ? .bold : .regular)).foregroundStyle(c.text).lineLimit(2)
                if q.mine == k { SiteIcon(name: "check", size: 16, color: c.gold).accessibilityLabel(tr("اخترته")) }
                Spacer(minLength: 6)
                Text(tr("{0}٪", Int((pct * 100).rounded()).ar)).font(F.plex(14, win ? .bold : .medium)).foregroundStyle(c.text)
            }.padding(.horizontal, 12)
        }
        .frame(minHeight: 38)
    }
    private func vote(_ k: Int) {
        if cm.me == nil { ui.go(.community); ui.say(tr("سجّل الدخول أولًا.")); return }
        busy = true; shown = false
        Task {
            if let e = await cm.vote(p, k) { ui.say(e) }
            tick += 1; busy = false
            withAnimation(.spring(response: 0.45, dampingFraction: 0.85)) { shown = true }
        }
    }
}

// MARK: edits

/// «تعديل»: the post's text again (its writer, within 30 minutes, 5 times at most)
struct EditPostSheet: View {
    let p: Post; let done: () -> Void
    @EnvironmentObject var cm: Community
    private var ui: UIState { UIState.shared! }
    @Environment(\.dismiss) private var dismiss
    @Environment(\.pal) private var c
    @State private var t = ""
    @State private var busy = false
    @State private var err: String?
    /// an edit with an insult: kept back for review (its notice, and «اسحبه وعدّل الكلام» to take it back)
    @State private var held: HeldPost?
    @State private var heldBack = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SheetHead(title: tr("تعديل المنشور"))
                TextField(tr("بماذا تفكر؟"), text: $t, axis: .vertical).font(F.plex(16)).lineLimit(3...10)
                    .padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)).padding(.horizontal, 22)
                Text(tr("يمكنك التعديل خلال ٣٠ دقيقة من النشر، ٥ مرات على الأكثر، ويظهر للجميع أنه «معدّل» مع سجل تعديلاته."))
                    .font(F.plex(12.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 22)
                if let err { Text(err).font(F.plex(13)).foregroundStyle(c.danger).padding(.horizontal, 22) }
                HStack(spacing: 12) {
                    CharRing(count: ulen(t))
                    Spacer()
                    GoldButton(title: busy ? tr("لحظات…") : tr("حفظ التعديل"), icon: "checkmark") { save() }.opacity(ulen(t) > 280 ? 0.5 : 1)
                }.padding(.horizontal, 22)
            }.padding(.bottom, 20)
        }
        .onAppear { t = p.text }
        .sheet(item: $held, onDismiss: { if !heldBack { done(); dismiss() }; heldBack = false }) { h in
            HeldSheet(preview: h.preview) { held = nil } onEdit: {
                Task { do { try await cm.withdraw(h.id); heldBack = true; held = nil; ui.say(tr("سُحب التعديل — عدّله واحفظه من جديد")) } catch { ui.say(Community.msg(error)) } }
            }.presentationDetents([.medium, .large]).modifier(SheetSkin())
        }
    }
    private func save() {
        let v = t.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !busy, ulen(t) <= 280 else { return }
        if v.isEmpty && p.media.isEmpty && p.poll == nil { err = Community.errors["c_empty"]; return }
        if v == p.text { dismiss(); return }
        busy = true; err = nil
        Task {
            do { if let h = try await cm.edit(p, text: v) { held = h } else { ui.say(tr("عُدّل المنشور")); done(); dismiss() } }
            catch { err = Community.msg(error) }
            busy = false
        }
    }
}

/// «سجل التعديلات»: each version of a post, the current one first
struct EditHistorySheet: View {
    let id: Int
    @EnvironmentObject var cm: Community
    @Environment(\.pal) private var c
    @State private var items: [(text: String, at: Int)]?
    @State private var err: String?
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                SheetHead(title: tr("سجل التعديلات"))
                if let items {
                    let n = items.count
                    ForEach(Array(Array(items.enumerated()).reversed()), id: \.offset) { k, v in
                        let cur = k == n - 1
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(cur ? tr("النسخة الحالية") : k == 0 ? tr("النسخة الأصلية") : tr("التعديل {0}", k.ar)).font(F.plex(12.5, .bold)).foregroundStyle(cur ? c.gold : c.muted)
                                Spacer()
                                Text(fullDate(Date(timeIntervalSince1970: Double(v.at)))).font(F.plex(11.5)).foregroundStyle(c.faint)
                            }
                            Text(cmIsolate(v.text)).font(F.plex(15)).foregroundStyle(c.text).lineSpacing(4).fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 16).fill(cur ? c.gold.opacity(0.08) : c.surface.opacity(0.5)))
                        .overlay(RoundedRectangle(cornerRadius: 16).stroke(cur ? c.gold.opacity(0.4) : c.lineSoft))
                        .padding(.horizontal, 18).padding(.bottom, 10)
                    }
                    if items.isEmpty { Empty(text: tr("لا تعديلات."), icon: "pencil") }
                } else if let err { Empty(text: err, icon: "offline") }
                else { ProgressView().tint(c.gold).frame(maxWidth: .infinity).padding(40) }
            }.padding(.bottom, 20)
        }
        .task { do { items = try await cm.edits(id) } catch { err = Community.msg(error) } }
    }
}

// MARK: new screens

/// a screen's heading: an icon in a soft circle, the title, a line under it
struct CmHeader: View {
    let icon: String; let title: String; var sub: String? = nil
    @Environment(\.pal) private var c
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Ico(name: icon, size: 21, color: c.gold).frame(width: 44, height: 44).background(Circle().fill(c.gold.opacity(0.12)))
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(F.amiri(23)).foregroundStyle(c.text).lineLimit(1).minimumScaleFactor(0.8)
                    if let sub { Text(sub).font(F.plex(12.5)).foregroundStyle(c.muted).lineLimit(2) }
                }
                Spacer(minLength: 0)
            }.padding(.horizontal, 16).padding(.vertical, 12)
            Rectangle().fill(c.lineSoft).frame(height: 1)
        }
    }
}

/// «المحفوظات»: the posts I saved (seen by me alone)
struct BookmarksView: View {
    @EnvironmentObject var cm: Community
    var body: some View {
        if cm.me == nil { VStack { Empty(text: tr("سجّل الدخول لترى المحفوظات."), icon: "bookmark"); Spacer() } }
        else {
            PagedPosts(key: "bookmarks", load: { try await cm.bookmarks(before: $0) }, empty: tr("لا محفوظات بعد — احفظ أي منشور بعلامة الحفظ لتجده هنا.")) { _ in
                CmHeader(icon: "bookmark", title: tr("المحفوظات"), sub: tr("خاصة بك — لا يراها أحد غيرك"))
            }
        }
    }
}

/// a #tag's posts
struct TagFeedView: View {
    let tag: String
    @EnvironmentObject var cm: Community
    var body: some View {
        PagedPosts(key: "tag:" + tag, load: { try await cm.tagFeed(tag, before: $0) }, empty: tr("لا منشورات بهذا الوسم بعد.")) { _ in
            CmHeader(icon: "number", title: "\u{2068}#\(tag)\u{2069}", sub: tr("منشورات الوسم"))
        }
    }
}

/// «الأكثر تداولًا»: the top tags of the last two days, a tap opens the tag's posts
struct TrendsPanel: View {
    @EnvironmentObject var cm: Community
    private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var items: [(tag: String, posts: Int)] = []
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if !items.isEmpty {
                SectionHead(title: tr("الأكثر تداولًا"))
                let l = Array(items.prefix(10))
                ForEach(Array(l.enumerated()), id: \.offset) { k, t in
                    Button { ui.path.append(.cm("tag:" + t.tag)) } label: {
                        HStack(spacing: 12) {
                            Text((k + 1).ar).font(F.plex(13, .bold)).foregroundStyle(c.gold).frame(width: 28, height: 28).background(Circle().fill(c.gold.opacity(0.12)))
                            VStack(alignment: .leading, spacing: 1) {
                                Text("\u{2068}#\(t.tag)\u{2069}").font(F.plex(15.5, .semibold)).foregroundStyle(c.text).lineLimit(1)
                                Text(tr("{0} منشور", Community.num(t.posts))).font(F.plex(12)).foregroundStyle(c.muted)
                            }
                            Spacer(minLength: 4)
                            SiteIcon(name: "chev-l", size: 18, color: c.faint)
                        }.padding(.horizontal, 18).padding(.vertical, 9).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                    if k < l.count - 1 { Rectangle().fill(c.lineSoft).frame(height: 1).padding(.leading, 58).padding(.trailing, 18) }
                }
            }
        }
        .task { let l = await cm.trends(); withAnimation(.easeOut(duration: 0.25)) { items = l } }
    }
}

/// «المسودات»: the posts kept on this phone; a tap opens one in the composer
struct DraftsSheet: View {
    let pick: (Draft) -> Void
    @Environment(\.pal) private var c
    @State private var list: [Draft] = []
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                SheetHead(title: tr("المسودات"))
                if list.isEmpty { Empty(text: tr("لا مسودات."), icon: "pencil") }
                ForEach(list) { d in
                    HStack(alignment: .top, spacing: 10) {
                        Button { pick(d) } label: {
                            VStack(alignment: .leading, spacing: 5) {
                                Text(d.text.isEmpty ? tr("(بلا نص)") : d.text).font(F.plex(15)).foregroundStyle(d.text.isEmpty ? c.muted : c.text).lineLimit(3).multilineTextAlignment(.leading)
                                HStack(spacing: 10) {
                                    Text(ago(d.at))
                                    if !d.media.isEmpty { HStack(spacing: 3) { Ico(name: d.media.first?.kind == "video" ? "film" : "image", size: 14, color: c.muted); Text(d.media.count.ar) } }
                                    if d.poll != nil { Ico(name: "chart.bar.xaxis", size: 14, color: c.muted) }
                                    if !d.parts.isEmpty { Text(tr("سلسلة من {0}", (d.parts.count + 1).ar)) }
                                }.font(F.plex(12)).foregroundStyle(c.muted)
                            }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                        }.buttonStyle(.plain)
                        Button { withAnimation(.easeOut(duration: 0.22)) { Drafts.remove(d.id); list = Drafts.all() } } label: { Ico(name: "trash", size: 18, color: c.danger).frame(width: 40, height: 40) }
                            .buttonStyle(.plain).accessibilityLabel(tr("حذف"))
                    }.padding(.horizontal, 20).padding(.vertical, 12)
                    Rectangle().fill(c.lineSoft).frame(height: 1).padding(.horizontal, 20)
                }
            }.padding(.bottom, 20)
        }.onAppear { list = Drafts.all() }
    }
    private func ago(_ t: Double) -> String { let f = RelativeDateTimeFormatter(); f.locale = L.locale; f.unitsStyle = .full; return L.digits(f.localizedString(for: Date(timeIntervalSince1970: t), relativeTo: Date())) }
}

/// @accounts and #tags offered while writing (above the keyboard)
struct SuggestBar: View {
    let people: [Member]; let tags: [(tag: String, posts: Int)]; let pick: (String) -> Void
    @Environment(\.pal) private var c
    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(c.line).frame(height: 1)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(people) { m in
                        Button { pick("@" + m.handle) } label: {
                            HStack(spacing: 10) {
                                Avatar(m: m, size: 34)
                                VStack(alignment: .leading, spacing: 0) {
                                    HStack(spacing: 3) { Text(m.name).font(F.plex(14, .semibold)).foregroundStyle(c.text).lineLimit(1); BadgeIcons(m: m, max: 1, size: 14) }
                                    Text("\u{2066}@\(m.handle)\u{2069}").font(F.plex(12)).foregroundStyle(c.muted).lineLimit(1)
                                }
                                Spacer(minLength: 0)
                            }.padding(.horizontal, 16).padding(.vertical, 7).contentShape(Rectangle())
                        }.buttonStyle(.plain)
                    }
                    ForEach(tags, id: \.0) { t in
                        Button { pick("#" + t.tag) } label: {
                            HStack(spacing: 10) {
                                Ico(name: "number", size: 17, color: c.gold).frame(width: 34, height: 34).background(Circle().fill(c.gold.opacity(0.12)))
                                Text("\u{2068}#\(t.tag)\u{2069}").font(F.plex(14.5, .semibold)).foregroundStyle(c.text).lineLimit(1)
                                Spacer(minLength: 4)
                                Text(tr("{0} منشور", Community.num(t.posts))).font(F.plex(12)).foregroundStyle(c.muted)
                            }.padding(.horizontal, 16).padding(.vertical, 7).contentShape(Rectangle())
                        }.buttonStyle(.plain)
                    }
                }
            }.frame(maxHeight: 210)
        }
        .background(c.bg2.opacity(0.98).ignoresSafeArea(edges: .bottom))
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}
