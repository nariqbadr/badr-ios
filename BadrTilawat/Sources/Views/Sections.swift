import SwiftUI
import AVKit
import WebKit

/// YouTube player (live stream, fiqh lessons).
struct YouTube: UIViewRepresentable {
    let id: String
    var autoplay = false
    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration(); cfg.allowsInlineMediaPlayback = true; cfg.mediaTypesRequiringUserActionForPlayback = []
        let w = WKWebView(frame: .zero, configuration: cfg); w.isOpaque = false; w.backgroundColor = .black; w.scrollView.isScrollEnabled = false
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {
        let html = """
        <html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#000;height:100%}iframe{border:0;width:100%;height:100%}</style></head>
        <body><iframe src="https://www.youtube.com/embed/\(id)\(id.contains("?") ? "&" : "?")playsinline=1&autoplay=\(autoplay ? 1 : 0)&rel=0&origin=https://bawazirquran.com" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>
        """
        if context.coordinator.loaded != id { context.coordinator.loaded = id; w.loadHTMLString(html, baseURL: URL(string: Repo.site)) }   // 14 Dec: YouTube now asks who embeds it — from youtube.com itself it refused («This video is unavailable», 152-4)
    }
    func makeCoordinator() -> Coord { Coord() }
    final class Coord { var loaded = "" }
}

/// «البث المباشر»: the live stream from the Haram, with sound, reload and open-in-YouTube (like the Android app).
struct LiveView: View {
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var prayers: Prayers
    @Environment(\.pal) private var c
    @StateObject private var ctl = LiveCtl()
    @State private var sound = true
    @State private var key = 0
    var body: some View {
        let l = repo.data?.site.live
        let id = ytId(l?["url"].str ?? "") ?? "eC4LfEVxvKg"
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                LiveEmbedFull(id: id, ctl: ctl).id(key).onAppear { ctl.sound = sound }.onChange(of: sound) { ctl.sound = $0 }.aspectRatio(16 / 9, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 22)).overlay(RoundedRectangle(cornerRadius: 22).stroke(c.line))
                Text(l?["title"].str.isEmpty == false ? l!["title"].str : tr("البث المباشر من المسجد الحرام")).font(F.amiri(22)).foregroundStyle(c.text)
                if let n = prayers.next() {
                    TimelineView(.periodic(from: .now, by: 1)) { tl in
                        let left = max(0, Int(n.time.timeIntervalSince(tl.date)))
                        HStack(spacing: 6) {
                            SiteIcon(name: "clock", size: 18, color: c.gold)
                            Text(tr("{0} بعد ", n.name)).font(F.plex(14)).foregroundStyle(c.muted)
                            Text(String(format: "%02d:%02d:%02d", left / 3600, left % 3600 / 60, left % 60)).font(F.plex(14, .bold)).foregroundStyle(c.gold).monospacedDigit().environment(\.layoutDirection, .leftToRight)
                        }.padding(.horizontal, 14).padding(.vertical, 8).background(Capsule().fill(c.surface)).overlay(Capsule().stroke(c.line))
                    }
                }
                HStack(spacing: 8) {
                    Chip(text: sound ? tr("كتم الصوت") : tr("تشغيل الصوت"), icon: sound ? "mute" : "volume") { sound.toggle(); if sound { AdhanPlayer.shared.stop() }; ctl.js(sound ? "cmd('unMute');cmd('setVolume',[100]);cmd('playVideo')" : "cmd('mute')") }
                    Chip(text: tr("إعادة تحميل"), icon: "refresh") { key += 1 }
                }
                Text(tr("لملء الشاشة اضغط زر التكبير داخل المشغّل.")).font(F.plex(12.5)).foregroundStyle(c.faint)
            }.padding(16)
        }
        .onAppear { AudioPlayer.shared.pause(); AyahPlayer.shared.stop() }
    }
}
/// The live player with its own controls (sound on).
struct LiveEmbedFull: UIViewRepresentable {
    let id: String; let ctl: LiveCtl
    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration(); cfg.allowsInlineMediaPlayback = true; cfg.mediaTypesRequiringUserActionForPlayback = []
        let w = WKWebView(frame: .zero, configuration: cfg); w.isOpaque = false; w.backgroundColor = .black; w.scrollView.isScrollEnabled = false
        ctl.web = w
        if id.hasPrefix("hls:") {
            let k = String(id.dropFirst(4)), muted = ctl.sound == false
            Task { @MainActor in let u = await Haram.Official.url(k); w.loadHTMLString(hlsPage(u, autoplay: true, muted: muted, controls: true, handler: false, mosque: k), baseURL: URL(string: Repo.site)) }
            return w
        }
        let html = """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head>
        <body><iframe id="f" src="https://www.youtube.com/embed/\(id)\(id.contains("?") ? "&" : "?")autoplay=1&mute=\(ctl.sound == false ? 1 : 0)&playsinline=1&rel=0&modestbranding=1&enablejsapi=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
        <script>function cmd(f,a){document.getElementById('f').contentWindow.postMessage(JSON.stringify({event:'command',func:f,args:a||[]}),'*')}</script></body></html>
        """
        w.loadHTMLString(html, baseURL: URL(string: Repo.site))
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}
}

/// «الدروس العلمية» (2.10.235): the series (their covers in an arch), and a series' lessons in order — an audio lesson plays
/// in the app's player (with the sheikh and the cover on the lock screen, and where it stopped), a video one in its row.
/// A ✓ marks a lesson heard to its end (kept on the phone), and «أكمل» goes back to the last one.
@MainActor enum Lessons {
    static var title: String { let t = Repo.shared.data?.site.j["lessonsTitle"].str ?? ""; return t.isEmpty ? tr("الدروس العلمية") : tr(t) }
    static func series(_ d: SiteData?) -> [LessonSeries] {
        guard let d else { return [] }
        if !d.series.isEmpty { return d.series }
        return d.lessons.isEmpty ? [] : [LessonSeries(id: "", title: title)]
    }
    static func of(_ d: SiteData?, _ sid: String) -> [Fiqh] {
        guard let d else { return [] }
        let ids = Set(d.series.map(\.id))
        return d.lessons.filter { $0.series == sid || (sid.isEmpty && !ids.contains($0.series)) }
    }
    @MainActor static func track(_ x: Fiqh, _ sr: LessonSeries?) -> Track {
        Track(id: "lesson-" + x.id, reciterId: "ls:" + x.series, title: x.title, surah: "", surahNumber: 0, audio: x.audio, image: sr?.cover.isEmpty == false ? sr!.cover : x.poster, durationSec: x.durationSec)
    }
    static func heard(_ id: String) -> Bool { Store.shared.heard("lesson-" + id) }
    static func dur(_ s: Int) -> String {
        guard s > 0 else { return "" }
        let h = s / 3600, m = (s % 3600) / 60
        return h > 0 ? tr("{0} س", h.ar) + (m > 0 ? " " + tr("{0} د", m.ar) : "") : tr("{0} د", max(1, m).ar)
    }
    static func clock(_ s: Double) -> String {
        let t = max(0, Int(s.rounded())), h = t / 3600, m = (t % 3600) / 60, x = t % 60
        return L.digits(h > 0 ? String(format: "%d:%02d:%02d", h, m, x) : String(format: "%d:%02d", m, x))
    }
}

/// a series' cover in the arch of the app (an icon when it has none)
struct LessonCover: View {
    let raw: String; var w: CGFloat = 78
    @Environment(\.pal) private var c
    var body: some View {
        let shape = UnevenRoundedRectangle(topLeadingRadius: w / 2, bottomLeadingRadius: 12, bottomTrailingRadius: 12, topTrailingRadius: w / 2)
        ZStack {
            c.surface3
            if raw.isEmpty { SiteIcon(name: "book", size: w * 0.36, color: c.gold) } else { RemoteImage(raw: raw) }
        }
        .frame(width: w, height: w * 4 / 3).clipShape(shape).overlay(shape.stroke(c.line, lineWidth: 1))
    }
}

struct FiqhView: View {
    @EnvironmentObject var repo: Repo
    @Environment(\.pal) private var c
    @State private var sel: String?
    @State private var rev = 0
    var body: some View {
        let list = Lessons.series(repo.data)
        Group {
            if let sel, let sr = list.first(where: { $0.id == sel }) {
                SeriesView(sr: sr) { withAnimation(.easeOut(duration: 0.2)) { self.sel = nil } }.transition(.move(edge: .leading).combined(with: .opacity))
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        let all = Lessons.of(repo.data, "").count + list.filter { !$0.id.isEmpty }.reduce(0) { $0 + Lessons.of(repo.data, $1.id).count }
                        if all > 0 { Text(list.count > 1 ? tr("{0} سلاسل، {1} درسًا", list.count.ar, all.ar) : tr("{0} درسًا", all.ar)).font(F.plex(13.5)).foregroundStyle(c.muted) }
                        if list.isEmpty { Empty(text: tr("لا توجد دروس منشورة حاليًا."), icon: "graduationcap") }
                        ForEach(list) { sr in
                            let ls = Lessons.of(repo.data, sr.id), au = ls.filter(\.isAudio).count, vi = ls.count - au
                            let heard = ls.filter { Lessons.heard($0.id) }.count
                            Button { withAnimation(.easeOut(duration: 0.2)) { sel = sr.id } } label: {
                                HStack(spacing: 14) {
                                    LessonCover(raw: sr.cover)
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(AutoTr.shared.t(sr.title)).font(F.plex(16.5, .bold)).foregroundStyle(c.text).multilineTextAlignment(.leading)
                                        if !sr.speaker.isEmpty { Text(nm(sr.speaker)).font(F.plex(13)).foregroundStyle(c.muted) }
                                        HStack(spacing: 6) {
                                            Pill(icon: au > 0 && vi == 0 ? "phones" : vi > 0 && au == 0 ? "film" : "playlist",
                                                 text: ls.isEmpty ? tr("قريبًا") : au > 0 && vi == 0 ? tr(au > 10 ? "{0} درسًا صوتيًا" : "{0} دروس صوتية", au.ar) : vi > 0 && au == 0 ? tr(vi > 10 ? "{0} درسًا مرئيًا" : "{0} دروس مرئية", vi.ar) : tr("{0} درسًا", ls.count.ar), on: false)
                                            if heard > 0 { Pill(icon: "check", text: "\(heard.ar)/\(ls.count.ar)", on: true) }
                                        }.padding(.top, 5)
                                    }
                                    Spacer(minLength: 0)
                                    SiteIcon(name: "chev-l", size: 18, color: c.faint)
                                }
                                .padding(14).background(RoundedRectangle(cornerRadius: 22).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 22).stroke(c.lineSoft))
                            }.buttonStyle(.plain)
                        }
                    }.padding(16).id(rev)
                }
                .onAppear { rev += 1 }
            }
        }
    }
    private struct Pill: View {
        let icon: String, text: String, on: Bool
        @Environment(\.pal) private var c
        var body: some View {
            HStack(spacing: 5) { SiteIcon(name: icon, size: 13, color: on ? c.gold : c.muted); Text(text).font(F.plex(12)).foregroundStyle(on ? c.gold : c.muted) }
                .padding(.horizontal, 10).padding(.vertical, 4).background(Capsule().fill(c.surface3))
        }
    }
}

/// one series: its cover, «تشغيل الكل» / «أكمل من الدرس …», and the lessons in order
struct SeriesView: View {
    let sr: LessonSeries; let back: () -> Void
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var player: AudioPlayer
    @Environment(\.pal) private var c
    @State private var openVideo: String?
    @State private var tick = 0
    var body: some View {
        let ls = Lessons.of(repo.data, sr.id)
        let tracks = ls.filter(\.isAudio).map { Lessons.track($0, sr) }
        let total = ls.reduce(0) { $0 + $1.durationSec }
        let next: Fiqh? = ls.first { Store.shared.position("lesson-" + $0.id) > 5 } ?? (ls.contains { Lessons.heard($0.id) } ? ls.first { !Lessons.heard($0.id) } : nil)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Button(action: back) { HStack(spacing: 4) { SiteIcon(name: "chev-r", size: 16, color: c.muted); Text(Lessons.title).font(F.plex(13.5)).foregroundStyle(c.muted) } }
                    .buttonStyle(.plain).padding(.bottom, 14)
                HStack(alignment: .bottom, spacing: 16) {
                    LessonCover(raw: sr.cover, w: 104)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(tr("سلسلة")).font(F.plex(12)).foregroundStyle(c.muted)
                        Text(AutoTr.shared.t(sr.title)).font(F.plex(22, .bold)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                        Text([nm(sr.speaker), ls.isEmpty ? "" : tr(ls.count > 10 ? "{0} درسًا" : "{0} دروس", ls.count.ar), Lessons.dur(total)].filter { !$0.isEmpty }.joined(separator: "، "))
                            .font(F.plex(12.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
                    }
                }
                if !sr.desc.isEmpty { Text(sr.desc).font(F.plex(13.5)).foregroundStyle(c.muted).padding(.top, 10).fixedSize(horizontal: false, vertical: true) }
                HStack(spacing: 8) {
                    if let first = tracks.first {
                        Button { player.play(first, in: tracks) } label: {
                            HStack(spacing: 6) { SiteIcon(name: "play", size: 15, color: c.onGold); Text(tr("تشغيل الكل")).font(F.plex(13.5, .semibold)).foregroundStyle(c.onGold) }
                                .padding(.horizontal, 16).padding(.vertical, 10).background(Capsule().fill(c.goldBrush))
                        }.buttonStyle(.plain)
                    }
                    if let next, let i = ls.firstIndex(where: { $0.id == next.id }) {
                        Button { tap(next, tracks) } label: {
                            HStack(spacing: 6) { SiteIcon(name: "play", size: 14, color: c.text); Text(tr("أكمل من الدرس {0}", (i + 1).ar)).font(F.plex(13.5, .medium)).foregroundStyle(c.text) }
                                .padding(.horizontal, 14).padding(.vertical, 10).overlay(Capsule().stroke(c.line))
                        }.buttonStyle(.plain)
                    }
                }.padding(.top, 14)
                VStack(spacing: 2) {
                    if ls.isEmpty { Empty(text: tr("لم تُضف دروس هذه السلسلة بعد."), icon: "graduationcap").padding(.top, 20) }
                    ForEach(Array(ls.enumerated()), id: \.element.id) { i, x in row(i, x, tracks) }
                }.padding(.top, 18)
            }.padding(16)
        }
        .onReceive(Timer.publish(every: 1, on: .main, in: .common).autoconnect()) { _ in if player.current?.id.hasPrefix("lesson-") == true { tick &+= 1 } }
    }
    @ViewBuilder private func row(_ i: Int, _ x: Fiqh, _ tracks: [Track]) -> some View {
        let id = "lesson-" + x.id, isCur = player.current?.id == id, playing = isCur && player.playing
        let done = Lessons.heard(x.id), at = isCur ? player.position : Store.shared.position(id)
        let d = isCur && player.duration > 0 ? player.duration : Double(x.durationSec)
        VStack(spacing: 10) {
            HStack(spacing: 12) {
                if x.isAudio {
                    ZStack {
                        Circle().fill(isCur ? c.gold : .clear); Circle().stroke(isCur ? c.gold : c.line)
                        if playing { SiteIcon(name: "pause", size: 16, color: c.onGold) }
                        else if isCur { SiteIcon(name: "play", size: 16, color: c.onGold) }
                        else if done { SiteIcon(name: "check", size: 16, color: c.gold) }
                        else { Text((i + 1).ar).font(F.plex(13.5)).foregroundStyle(c.muted) }
                    }.frame(width: 38, height: 38)
                } else {
                    ZStack {
                        RemoteImage(raw: ytId(x.video).map { "https://i.ytimg.com/vi/\($0)/hqdefault.jpg" } ?? (x.poster.isEmpty ? sr.cover : x.poster))
                        Color.black.opacity(0.25); SiteIcon(name: "play", size: 18, color: .white)
                    }.frame(width: 80, height: 45).clipShape(RoundedRectangle(cornerRadius: 9))
                }
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Text((x.isAudio ? "" : "\((i + 1).ar). ") + x.title).font(F.plex(15, .semibold)).foregroundStyle(isCur ? c.gold2 : c.text).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        if !x.isAudio { Text(tr("مرئي")).font(F.plex(11)).foregroundStyle(c.muted).padding(.horizontal, 7).padding(.vertical, 1).background(Capsule().fill(c.surface3)) }
                    }
                    if isCur {
                        HStack(spacing: 8) { Wave(on: playing, color: c.gold); Text(Lessons.clock(at) + (d > 0 ? " " + tr("من") + " " + Lessons.clock(d) : "")).font(F.plex(12)).foregroundStyle(c.muted).monospacedDigit() }
                    } else {
                        let sub = [d > 0 ? Lessons.clock(d) : "", done ? tr("استُمع") : at > 5 ? tr("توقفت عند {0}", Lessons.clock(at)) : ""].filter { !$0.isEmpty }.joined(separator: "، ")
                        if !sub.isEmpty { Text(sub).font(F.plex(12)).foregroundStyle(c.muted) }
                    }
                    if !done, d > 0, at > 5, !isCur {
                        GeometryReader { g in ZStack(alignment: .leading) { Capsule().fill(c.lineSoft); Capsule().fill(c.gold).frame(width: g.size.width * min(1, at / d)) } }.frame(maxWidth: 220).frame(height: 3)
                    }
                }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle()).onTapGesture { tap(x, tracks) }
            if openVideo == x.id {
                ZStack { Color.black; if let yid = ytId(x.video) { YouTube(id: yid, autoplay: true) } else { InlineVideo(url: Repo.media(x.video) ?? URL(string: "about:blank")!) } }
                    .aspectRatio(16 / 9, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 14))
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 11)
        .background(RoundedRectangle(cornerRadius: 16).fill(isCur ? c.surface2 : .clear))
        .overlay(alignment: .bottom) { if !isCur { Rectangle().fill(c.lineSoft).frame(height: 1).padding(.horizontal, 6) } }
    }
    private func tap(_ x: Fiqh, _ tracks: [Track]) {
        if x.isAudio {
            let id = "lesson-" + x.id
            if player.current?.id == id { player.toggle(); return }
            if let t = tracks.first(where: { $0.id == id }) { player.play(t, in: tracks) }
        } else {
            player.pause(); Store.shared.markHeard("lesson-" + x.id)
            withAnimation(.easeOut(duration: 0.2)) { openVideo = openVideo == x.id ? nil : x.id }
        }
    }
}

/// a little moving wave beside the lesson that plays
private struct Wave: View {
    let on: Bool; let color: Color
    @State private var phase = false
    var body: some View {
        HStack(spacing: 2) {
            ForEach(0..<14, id: \.self) { i in
                Capsule().fill(color.opacity(0.85)).frame(width: 2.5, height: on ? (phase ? CGFloat(4 + (i * 7) % 11) : CGFloat(15 - (i * 5) % 10)) : 6)
            }
        }
        .frame(height: 16)
        .animation(on ? .easeInOut(duration: 0.55).repeatForever(autoreverses: true) : .default, value: phase)
        .onAppear { phase.toggle() }
    }
}

/// a lesson's own video file (not YouTube), in its row
private struct InlineVideo: View {
    let url: URL
    @State private var p: AVPlayer?
    // 14 Dec: the player that keeps the status bar (time, battery) while it plays, as the community's
    var body: some View { Group { if let p { KeepBarVideo(player: p) } else { Color.black } }.onAppear { if p == nil { p = AVPlayer(url: url); p?.play() } }.onDisappear { p?.pause() } }
}

/// One sheikh on «عن الشيخ»: the main one (the dashboard's page) or one beside him (about.people: Sheikh Badr…)
struct AboutPerson: Identifiable {
    let id: String, name: String, role: String, intro: String, bio: String, image: String, reciterId: String
    let milestones: [(year: String, greg: String, text: String, peak: Bool)], gallery: [String], main: Bool
}

/// «عن الشيخ» (2.10.226): the sheikhs to choose between at the top, then the chosen one's portrait in the arch, words,
/// biography, «رحلته» (a gold line down the years, the highest stop shining) and gallery — all from the dashboard.
struct AboutView: View {
    @EnvironmentObject var repo: Repo
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var photo: String?
    @State private var sel = ""
    private var people: [AboutPerson] {
        let a = repo.data?.site.about
        let featured = repo.reciter(repo.data?.site.featuredReciterId) ?? repo.data?.reciters.first
        let ms = { (j: J?) in (j?["milestones"].array ?? []).filter { !$0["year"].str.isEmpty || !$0["text"].str.isEmpty }.map { (year: $0["year"].str, greg: $0["greg"].str, text: $0["text"].str, peak: $0["peak"].bool()) } }
        let main = AboutPerson(id: "main", name: a?["name"].str.isEmpty == false ? a!["name"].str : featured?.name ?? "", role: a?["title"].str.isEmpty == false ? a!["title"].str : "عن الشيخ",
                               intro: a?["intro"].str ?? "", bio: a?["bio"].str.isEmpty == false ? a!["bio"].str : featured?.bio ?? "", image: a?["image"].str.isEmpty == false ? a!["image"].str : featured?.image ?? "",
                               reciterId: featured?.id ?? "", milestones: ms(a), gallery: (a?["gallery"].array ?? []).map(\.str).filter { !$0.isEmpty }, main: true)
        let more: [AboutPerson] = (a?["people"].array ?? []).filter { !$0["name"].str.isEmpty }.map { x in
            let key = { (n: String) in n.replacingOccurrences(of: "^الشيخ\\s+", with: "", options: .regularExpression) }
            let r = repo.reciter(x["reciterId"].str) ?? repo.data?.reciters.first { !$0.name.isEmpty && x["name"].str.contains(key($0.name)) }
            return AboutPerson(id: x["id"].str.isEmpty ? x["name"].str : x["id"].str, name: x["name"].str, role: x["role"].str, intro: x["intro"].str,
                               bio: x["bio"].str.isEmpty ? r?.bio ?? "" : x["bio"].str, image: x["image"].str.isEmpty ? r?.image ?? "" : x["image"].str,
                               reciterId: x["reciterId"].str.isEmpty ? r?.id ?? "" : x["reciterId"].str, milestones: ms(x), gallery: (x["gallery"].array).map(\.str).filter { !$0.isEmpty }, main: false)
        }
        // the one shown first (the dashboard's «يظهر أولًا»: Sheikh Badr), the others one tap away
        let all = [main] + more
        if let f = all.first(where: { $0.id == a?["primary"].str }) { return [f] + all.filter { $0.id != f.id } }
        return all
    }
    var body: some View {
        let all = people
        let p = all.first { $0.id == sel } ?? all[0]
        let n = (repo.data?.recitations ?? []).filter { $0.reciterId == p.reciterId && !p.reciterId.isEmpty }.count
        let bio = p.bio.trimmingCharacters(in: .whitespacesAndNewlines)
        ScrollView {
            VStack(spacing: 0) {
                if all.count > 1 {
                    HStack(spacing: 10) {
                        ForEach(all) { x in
                            let on = x.id == p.id
                            Button { withAnimation(.easeInOut(duration: 0.3)) { sel = x.id } } label: {
                                VStack(spacing: 6) {
                                    ZStack {
                                        Circle().fill(c.surface2)
                                        Text(String(x.name.replacingOccurrences(of: "^الشيخ\\s+", with: "", options: .regularExpression).prefix(1))).font(F.amiri(22)).foregroundStyle(c.gold)
                                        if !x.image.isEmpty { RemoteImage(raw: x.image).clipShape(Circle()) }
                                    }.frame(width: 54, height: 54).overlay(Circle().stroke(c.gold.opacity(on ? 0.9 : 0.4), lineWidth: on ? 2 : 1.5))
                                    Text(tr(x.name)).font(F.amiri(15)).foregroundStyle(c.text).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
                                    if !x.main && !x.role.isEmpty { Text(tr(x.role)).font(F.plex(11.5)).foregroundStyle(c.gold).lineLimit(1) }
                                }
                                .padding(.vertical, 12).padding(.horizontal, 8).frame(maxWidth: .infinity)
                                .background(RoundedRectangle(cornerRadius: 20).fill(on ? c.gold.opacity(0.12) : c.surface))
                                .overlay(RoundedRectangle(cornerRadius: 20).stroke(on ? c.gold.opacity(0.7) : c.lineSoft))
                            }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }.padding(.bottom, 18)
                }
                Group {
                    // 7 Dec: the glow behind it was a square (its corners showed around the arch) — the arch alone now
                    ArchImg(raw: p.image).frame(width: 210, height: 272)
                    // the site's words for the page (Arabic) in the app's language, when the language has them
                    if !p.role.isEmpty { Text(tr(p.role)).font(F.plex(14, .semibold)).foregroundStyle(c.gold).padding(.top, 16) }
                    Text(tr(p.name)).font(F.amiri(28)).foregroundStyle(c.text).multilineTextAlignment(.center)
                    if !p.intro.isEmpty { Text(p.intro).font(F.plex(16)).foregroundStyle(c.muted).multilineTextAlignment(.center).padding(.top, 6) }
                    if !p.reciterId.isEmpty { GoldButton(title: tr("استمع لتلاواته"), icon: "headphones") { ui.path.append(.reciter(p.reciterId)) }.padding(.top, 14) }
                    Ornament(width: 200).padding(.vertical, 18)
                    if bio.isEmpty { Text(tr("ستُضاف السيرة قريبًا بإذن الله.")).font(F.plex(14)).foregroundStyle(c.muted) }
                    else { ForEach(Array(bio.components(separatedBy: "\n\n").enumerated()), id: \.offset) { _, t in Text(t.trimmingCharacters(in: .whitespacesAndNewlines)).font(F.amiri(19, bold: false)).foregroundStyle(c.text).lineSpacing(12).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 12) } }
                    Panel(pad: 18) {
                        if !p.milestones.isEmpty {
                            Text(tr("رحلته")).font(F.amiri(22)).foregroundStyle(c.text).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 10)
                            let peak = p.milestones.lastIndex { $0.peak } ?? (p.main ? -1 : p.milestones.count - 1)
                            ForEach(Array(p.milestones.enumerated()), id: \.offset) { i, m in
                                JourneyStop(year: m.year, greg: m.greg, text: m.text, peak: i == peak, last: i == p.milestones.count - 1)
                            }
                        }
                        if n > 0 {
                            HStack(alignment: .top, spacing: 8) { Text(n.ar).font(F.plex(16, .semibold)).foregroundStyle(c.gold).frame(minWidth: 40, alignment: .leading); Text(tr("تلاوة منشورة على الموقع")).font(F.plex(14)).foregroundStyle(c.text) }.padding(.top, p.milestones.isEmpty ? 0 : 12)
                        }
                    }.padding(.top, 8)
                    if !p.gallery.isEmpty {
                        SectionHead(title: tr("معرض الصور"))
                        ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 10) { ForEach(p.gallery, id: \.self) { g in RemoteImage(raw: g).frame(width: 150, height: 150).clipShape(RoundedRectangle(cornerRadius: 18)).onTapGesture { photo = g } } } }
                    }
                }.id(p.id).transition(.opacity.combined(with: .offset(y: 8)))
            }.padding(20)
        }
        .fullScreenCover(item: Binding(get: { photo.map { StrBox(v: $0) } }, set: { photo = $0?.v })) { b in Lightbox(urls: [b.v], start: 0) }
    }
}

/// One stop of «رحلته»: a dot on the gold line, the hijri year, the gregorian beside it, what happened; the highest stop in a gold card.
struct JourneyStop: View {
    let year: String, greg: String, text: String, peak: Bool, last: Bool
    @Environment(\.pal) private var c
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Color.clear.frame(width: 20, height: 1)
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(year).font(F.amiri(18)).foregroundStyle(c.gold)
                    if !greg.isEmpty { Text(greg).font(F.plex(12)).foregroundStyle(c.muted) }
                }
                Text(text).font(F.plex(14.5, peak ? .semibold : .regular)).foregroundStyle(c.text).lineSpacing(5).fixedSize(horizontal: false, vertical: true)
            }
            .padding(peak ? 12 : 0)
            .background(RoundedRectangle(cornerRadius: 14).fill(peak ? c.gold.opacity(0.13) : .clear))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(peak ? c.gold.opacity(0.45) : .clear))
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.bottom, last ? 0 : 14)
        }
        // the line and the dot take the stop's own height (a line of infinite height inside the scroll view would not)
        .background(alignment: .topLeading) {
            ZStack(alignment: .top) {
                if !last { Rectangle().fill(c.gold.opacity(0.45)).frame(width: 2).padding(.top, 14) }
                Circle().fill(peak ? c.gold : c.bg).frame(width: peak ? 16 : 12, height: peak ? 16 : 12)
                    .overlay(Circle().stroke(c.gold, lineWidth: 2)).padding(.top, peak ? 14 : 7)
                    .shadow(color: peak ? c.gold.opacity(0.5) : .clear, radius: 6)
            }.frame(width: 20).frame(maxHeight: .infinity, alignment: .top)
        }
    }
}
struct StrBox: Identifiable { let v: String; var id: String { v } }

/// «الخط الزمني»: recitations and events by date, grouped by hijri year.
struct TimelineScreen: View {
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var player: AudioPlayer
    @Environment(\.pal) private var c
    @State private var f = 0
    private struct Item { let at: Date; var t: Track?; var ev: TimelineEvent? }
    var body: some View {
        var items: [Item] = []
        if f != 2 { for e in repo.data?.events ?? [] { if let d = Fmt.parse(e.date) { items.append(Item(at: d, ev: e)) } } }
        if f != 1 { for t in repo.data?.recitations ?? [] { if let d = Fmt.parse(t.recordedAt.isEmpty ? t.createdAt : t.recordedAt) { items.append(Item(at: d, t: t)) } } }
        items.sort { $0.at > $1.at }
        let yr: (Date) -> String = { d in let fm = DateFormatter(); fm.calendar = Calendar(identifier: .islamicUmmAlQura); fm.locale = L.locale; fm.dateFormat = "y"; return fm.string(from: d) + tr(" هـ") }
        let greg: (Date) -> String = { d in let fm = DateFormatter(); fm.locale = L.locale; fm.dateFormat = "d MMMM yyyy"; return fm.string(from: d) }
        return ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Seg(items: [tr("الكل"), tr("المناسبات"), tr("التلاوات")], selected: f) { f = $0 }.padding(.bottom, 10)
                if items.isEmpty { Empty(text: tr("لا توجد عناصر بعد."), icon: "clock") }
                ForEach(Array(items.enumerated()), id: \.offset) { i, x in
                    if i == 0 || yr(items[i - 1].at) != yr(x.at) { Text(yr(x.at)).font(F.amiri(22)).foregroundStyle(c.gold).padding(.top, 14).padding(.bottom, 6) }
                    HStack(alignment: .top, spacing: 0) {
                        VStack(spacing: 0) {
                            Circle().fill(x.ev != nil ? c.gold : c.surface3).frame(width: 12, height: 12).overlay(Circle().stroke(c.gold, lineWidth: 2))
                            Rectangle().fill(c.line).frame(width: 2).frame(maxHeight: .infinity)
                        }.frame(width: 26).padding(.top, 18)
                        Panel(pad: 14, lattice: false) {
                            Text("\(Prayers.hijri(x.at)) — \(greg(x.at))").font(F.plex(11)).foregroundStyle(c.muted)
                            if let e = x.ev {
                                Text(e.title).font(F.plex(16, .semibold)).foregroundStyle(c.text)
                                if !e.text.isEmpty { Text(e.text).font(F.plex(12.5)).foregroundStyle(c.muted).padding(.top, 4) }
                                if !e.image.isEmpty { RemoteImage(raw: e.image).frame(height: 150).clipShape(RoundedRectangle(cornerRadius: 14)).padding(.top, 8) }
                            } else if let t = x.t {
                                HStack {
                                    VStack(alignment: .leading, spacing: 1) {
                                        ATText(titleL(t)).font(F.plex(14, .semibold)).foregroundStyle(c.text).lineLimit(2)
                                        Text([repo.reciter(t.reciterId)?.shown, t.location.isEmpty ? nil : AutoTr.shared.t(t.location)].compactMap { $0 }.joined(separator: " — ")).font(F.plex(12.5)).foregroundStyle(c.muted)
                                    }
                                    Spacer()
                                    RemoteImage(raw: t.cover.isEmpty ? repo.reciter(t.reciterId)?.image : t.cover).frame(width: 54, height: 54).clipShape(RoundedRectangle(cornerRadius: 14))
                                }
                                Chip(text: tr("استماع"), icon: "play") { if t.isVideo { } else { player.play(t, in: [t]) } }.padding(.top, 8)
                            }
                        }.padding(.vertical, 6)
                    }
                }
            }.padding(16)
        }
    }
}

struct ThemeSheet: View {
    @EnvironmentObject var store: Store
    var body: some View {
        let c = Themes.get(store.theme)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                SheetHead(title: tr("المظهر"))
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    ForEach(Themes.all, id: \.key) { p in
                        let on = store.theme == p.key
                        Button { withAnimation { store.theme = p.key } } label: {
                            ZStack(alignment: .topLeading) {
                                Canvas { ctx, s in let ctr = CGPoint(x: s.width / 2, y: s.height / 2); ctx.fill(star8(ctr, s.width / 2), with: .color(p.gold.opacity(0.25))); ctx.stroke(star8(ctr, s.width / 2), with: .color(p.gold), lineWidth: 1.5) }.frame(width: 34, height: 34)
                                VStack(alignment: .leading, spacing: 6) {
                                    Spacer()
                                    Text(tr(tr(p.name))).font(F.plex(15, .bold)).foregroundStyle(p.text)
                                    Capsule().fill(LinearGradient(colors: [p.gold2, p.gold], startPoint: .leading, endPoint: .trailing)).frame(width: 46, height: 5)
                                }
                                if on { HStack { Spacer(); SiteIcon(name: "check", size: 22, color: p.gold) } }
                            }
                            .padding(14).frame(height: 96)
                            .background(RoundedRectangle(cornerRadius: 20).fill(p.stars ? LinearGradient(colors: [Color(hex: 0xFF05061A), Color(hex: 0xFF1D1838)], startPoint: .top, endPoint: .bottom) : LinearGradient(colors: p.grad, startPoint: .top, endPoint: .bottom)))
                            .overlay(RoundedRectangle(cornerRadius: 20).stroke(on ? p.gold : p.line, lineWidth: on ? 2 : 1))
                        }.buttonStyle(Press())
                    }
                }.padding(.horizontal, 16)
                AppIconPicker(c: c).padding(.horizontal, 16).padding(.top, 18)
            }.padding(.bottom, 20)
        }.background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir).environment(\.pal, c).presentationDetents([.medium, .large])
    }
}

struct NameSheet: View {
    @EnvironmentObject var store: Store
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var v = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SheetHead(title: tr("اسمك في التطبيق"))
            VStack(alignment: .leading, spacing: 10) {
                Text(tr("اكتب اسمك هنا للترحيب بك.")).font(F.plex(14)).foregroundStyle(c.muted)
                HStack(spacing: 8) { SiteIcon(name: "user", size: 22, color: c.gold); TextField(tr("مثال: أحمد"), text: Binding(get: { v }, set: { v = String($0.prefix(30)) })).font(F.plex(16)) }
                    .padding(.horizontal, 14).padding(.vertical, 13).background(RoundedRectangle(cornerRadius: 18).fill(c.surface.opacity(0.45))).overlay(RoundedRectangle(cornerRadius: 18).stroke(c.line))
                HStack(spacing: 10) {
                    GoldButton(title: tr("حفظ"), icon: "check") { store.name = v.trimmingCharacters(in: .whitespaces); if !store.name.isEmpty { ui.say(tr("أهلًا {0}", store.name)); Repo.shared.event("name", ["visitorName": store.name]) }; dismiss() }
                    if !store.name.isEmpty { GhostButton(title: tr("حذف الاسم")) { store.name = ""; dismiss() } }
                }.padding(.vertical, 16)
            }.padding(.horizontal, 22)
            Spacer()
        }.background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir).onAppear { v = store.name }.presentationDetents([.medium])
    }
}

/// «الويدجت على الشاشة الرئيسية» (7 Dec): every widget as it is on the home screen — its name above it, no card around it,
/// at its own size; a tap on it shows its next shape (its sizes; the designs of «الويدجت الخاص»).
struct WidgetsHelpView: View {
    struct Item { let icon: String; let title: String; let sub: String; let pics: [String] }
    /// the order: the day and its prayers, the Two Holy Mosques, the Quran, remembrance, the rest
    /// 8 Dec: in groups, each under its heading: the prayers, the Two Holy Mosques, the Quran, remembrance, the calendar
    static let groups: [(String, [Item])] = [
        ("الصلاة", [
            Item(icon: "clock", title: "الصلاة القادمة", sub: "الصلاة القادمة والعدّ التنازلي على سماء وقتك وطقسك — وعلى شاشة القفل", pics: ["Z-app-prayer-small", "Z-app-prayer-medium", "Z-app-prayer-large"]),
            Item(icon: "calendar", title: "مواقيت الصلاة بألوان المظهر", sub: "المواقيت مكتوبة بخط واضح والصلاة القادمة والعدّ التنازلي، بألوان المظهر الذي تختاره", pics: ["N-app-times-small", "N-app-times-medium", "N-app-times-large"]),
            Item(icon: "calendar", title: "التاريخ ومواقيت الصلاة", sub: "التاريخ الهجري والمواقيت والعدّ التنازلي — صغير ومتوسط وكبير، وعلى شاشة القفل", pics: ["L-ar-day-small", "L-ar-day-row", "L-ar-day-large"]),
            Item(icon: "calendar", title: "اليوم بالخط ومواقيت الصلاة", sub: "اسم اليوم بالخط مع التاريخ الهجري والمواقيت", pics: ["L-ar-day-callig"]),
            Item(icon: "calendar", title: "إطار المصحف", sub: "التاريخ الهجري في إطار مزدوج مع المواقيت والعدّ التنازلي", pics: ["L-ar-day-frame"])]),
        ("الحرمان الشريفان", [
            Item(icon: "user", title: "من يؤم الآن", sub: "إمام الصلاة الحالية أو القادمة في المسجد الحرام والمسجد النبوي، بصورته", pics: ["Z-app-imam-small", "Z-app-imam-medium", "Z-app-imam-large"]),
            Item(icon: "play", title: "أحدث صلوات الحرمين", sub: "آخر ما سُجّل من صلوات المسجد الحرام والمسجد النبوي — المس لتشاهد", pics: ["Z-app-hp-small", "Z-app-hp-medium", "Z-app-hp-large"]),
            Item(icon: "play", title: "البث المباشر", sub: "البث المباشر من المسجد الحرام أو المسجد النبوي — المس لتشاهد", pics: ["Z-app-live-small", "Z-app-live-medium"])]),
        ("القرآن الكريم", [
            Item(icon: "book", title: "آية اليوم", sub: "آية تتغير كل يوم؛ وعلى شاشة القفل آية قصيرة بين القوسين المزخرفين", pics: ["Z-app-ayah-small", "L-ar-ayah", "Z-app-ayah-large"]),
            Item(icon: "scroll", title: "الورد اليومي", sub: "ورد اليوم ونسبة الختمة", pics: ["Z-app-wird-small", "Z-app-wird-large"]),
            Item(icon: "book", title: "يوم الجمعة", sub: "سورة الكهف وساعة الاستجابة يوم الجمعة، وكم بقي عليها", pics: ["Z-app-friday-small", "Z-app-friday-medium"]),
            Item(icon: "play", title: "المشغّل", sub: "التلاوة الحالية — المسه لفتح المشغّل", pics: ["L-ar-player"])]),
        ("الذكر والعبادة", [
            Item(icon: "beads", title: "الأذكار", sub: "أذكار الصباح والمساء والنوم حسب الوقت", pics: ["L-ar-dhikr", "N-app-dhikr-medium", "N-app-dhikr-large"]),
            Item(icon: "beads", title: "عدّاد التسبيح", sub: "المس الأداة نفسها لتسبّح", pics: ["Z-app-tasbih-small", "N-app-tasbih-medium"]),
            Item(icon: "star", title: "اسم اليوم", sub: "اسم من أسماء الله الحسنى كل يوم ومعناه", pics: ["Z-app-asma-small", "Z-app-asma-medium"]),
            Item(icon: "check", title: "عبادات اليوم", sub: "علّم على صلواتك وأذكارك ووردك من الأداة", pics: ["L-ar-ibada"]),
            Item(icon: "refresh", title: "متابعة الوضوء", sub: "المسها عند الوضوء، ومرة أخرى إذا انتقض", pics: ["L-ar-wudu"])]),
        ("التقويم", [
            Item(icon: "calendar", title: "التقويم الهجري", sub: "الشهر الهجري كاملًا واليوم فيه، مع الأيام البيض وما يقترب من المناسبات", pics: ["Z-app-hijri-small", "Z-app-hijri-medium", "N-app-hijri-large"]),
            Item(icon: "moon", title: "رمضان", sub: "كم يومًا بقي على رمضان، وفي رمضان: اليوم والوقت المتبقي للإفطار", pics: ["L-ar-ram-small-in", "L-ar-ram-medium", "Z-app-ram-large"])])]
    @Environment(\.pal) private var c
    private var ui: UIState { UIState.shared! }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(tr("المس الصورة لتغيير الشكل · لإضافتها: المس الشاشة الرئيسية مطوّلًا ← + ← «بدر التلاوات»")).font(F.plex(13)).foregroundStyle(c.muted)
                    .padding(.bottom, 14)
                WidgetShow(title: tr("الويدجت الخاص"), sub: tr("تصاميم على صور حقيقية للحرمين، أو صمّم ويدجتك بنفسك"),
                           shapes: WDStore.all.prefix(8).flatMap { d in [WShape.design(d, .medium), .design(d, .small), .design(d, .large)] }) {
                    Button { ui.path.append(.widgetStudio) } label: {
                        Label(tr("صمّم بنفسك"), systemImage: "slider.horizontal.3").font(F.plex(14, .semibold)).foregroundStyle(c.onGold)
                            .padding(.horizontal, 18).padding(.vertical, 9).background(Capsule().fill(c.gold))
                    }.buttonStyle(Press())
                }
                ForEach(WidgetsHelpView.groups, id: \.0) { g in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(tr(g.0)).font(F.amiri(24)).foregroundStyle(c.gold)
                        Rectangle().fill(c.gold.opacity(0.25)).frame(height: 1)
                    }.padding(.top, 30).padding(.bottom, 4)
                    ForEach(Array(g.1.enumerated()), id: \.element.title) { i, it in
                        if i > 0 { Rectangle().fill(c.line).frame(height: 0.5).padding(.vertical, 18) } else { Spacer().frame(height: 14) }
                        WidgetShow(title: tr(it.title), sub: tr(it.sub), shapes: it.pics.map { WShape.pic($0) }) { EmptyView() }
                    }
                }
                Text(tr("تأخذ الويدجت ألوان المظهر الذي تختاره في التطبيق، ويمكنك تغيير لون كل ويدجت من «تعديل الأداة».")).font(F.plex(12.5)).foregroundStyle(c.faint).padding(.top, 22)
            }.padding(16)
        }
    }
}

enum WShape { case pic(String), design(WDesign, WDSize) }

/// one widget: its name and what it shows, then the widget itself at its size (a tap: the next shape), dots for its shapes
private struct WidgetShow<Extra: View>: View {
    let title: String; let sub: String; let shapes: [WShape]
    @ViewBuilder let extra: () -> Extra
    @Environment(\.pal) private var c
    @State private var at = 0
    private let data = WDData.sample(t: { tr($0) })
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(F.plex(17, .semibold)).foregroundStyle(c.text)
            Text(sub).font(F.plex(12.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
            if !shapes.isEmpty {
                shape(shapes[at % shapes.count])
                    .frame(maxWidth: .infinity).padding(.top, 10)
                    .contentShape(Rectangle())
                    .onTapGesture { if shapes.count > 1 { withAnimation(.easeInOut(duration: 0.22)) { at = (at + 1) % shapes.count } } }
                if shapes.count > 1 {
                    HStack(spacing: 6) {
                        if shapes.count <= 12 { ForEach(0..<shapes.count, id: \.self) { j in Circle().fill(j == at % shapes.count ? c.gold : c.line).frame(width: j == at % shapes.count ? 8 : 6, height: j == at % shapes.count ? 8 : 6) } }
                        else { Text("\((at % shapes.count + 1).ar) / \(shapes.count.ar)").font(F.plex(12)).foregroundStyle(c.faint) }
                    }.frame(maxWidth: .infinity).padding(.top, 8)
                }
            }
            HStack { Spacer(); extra(); Spacer() }.padding(.top, 8)
        }
    }
    @ViewBuilder private func shape(_ s: WShape) -> some View {
        switch s {
        case .design(let d, let size): WDPreview(x: d, size: size, data: data)
        case .pic(let n):
            // 10 Dec: drawn now, in the person's theme, language and times (as on Android); the fixed picture where it can't be
            if let i = WidgetLive.image(n, theme: c.key) ?? UIImage(named: "wpv-" + n) {
                // the pictures are drawn at 3× the widget's size in points (14 Dec: those drawn now say so in their scale —
                // their size is already in points, and they were shown a third of it)
                Image(uiImage: i).resizable().scaledToFit().frame(maxWidth: i.size.width * i.scale / 3, maxHeight: i.size.height * i.scale / 3)
            }
        }
    }
}

/// «أيقونة التطبيق»: the colour of the app's icon on the home screen (alternate icons «AppIcon-<key>» in the asset catalog).
struct AppIconPicker: View {
    let c: Palette
    // 2.10.218: the silver icon is the app's own (the default); the emerald one is a choice like the others. Whoever chose a
    // colour keeps it; whoever left the icon as it came now has the silver one
    static let all: [(String, String)] = [("silver", "فضي"), ("emerald", "زمردي"), ("marble", "رخام الحرم"), ("gold", "ذهبي"), ("graphite", "رمادي"), ("maroon", "عنابي"),
                                          ("navy", "كحلي"), ("sky", "سماوي"), ("turquoise", "فيروزي"), ("nightblue", "ليل أزرق"), ("dusk", "شفق")]
    /// the icon on the home screen: «silver» is the default one (no alternate icon)
    static var currentKey: String { UIApplication.shared.alternateIconName.map { String($0.dropFirst("AppIcon-".count)) } ?? "silver" }
    @State private var current: String = AppIconPicker.currentKey
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(tr("أيقونة التطبيق")).font(F.plex(16, .bold)).foregroundStyle(c.text)
            Text(tr("لون الأيقونة على الشاشة الرئيسية لجوالك")).font(F.plex(12.5)).foregroundStyle(c.muted).padding(.bottom, 10)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 5), spacing: 12) {
                ForEach(Self.all, id: \.0) { k, name in
                    let on = current == k
                    Button {
                        guard UIApplication.shared.supportsAlternateIcons, !on else { return }
                        UIApplication.shared.setAlternateIconName(k == "silver" ? nil : "AppIcon-\(k)") { err in
                            if err == nil { Task { @MainActor in current = k } }
                        }
                    } label: {
                        VStack(spacing: 5) {
                            Image("IconPreview-\(k)").resizable().scaledToFill().frame(width: 54, height: 54)
                                .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).stroke(on ? c.gold : .clear, lineWidth: 2.5))
                            Text(tr(name)).font(F.plex(11)).foregroundStyle(on ? c.gold : c.muted).lineLimit(1).minimumScaleFactor(0.8)
                        }
                    }.buttonStyle(Press())
                }
            }
        }
    }
}


/// 10 Dec: the widgets drawn now for the «الويدجت» page, by the widgets' own views (the WidgetLook framework, loaded on
/// iOS 17 and later). A picture is kept per theme and language for the session; nil (then the fixed one) where it can't.
@MainActor enum WidgetLive {
    private static var cache: [String: UIImage] = [:]
    private static var cls: NSObject.Type?
    private static var tried = false
    private static var palFor = ""
    static func image(_ name: String, theme: String) -> UIImage? {
        guard #available(iOS 17, *) else { return nil }
        let key = name + "|" + theme + "|" + L.code
        if let i = cache[key] { return i }
        if !tried {
            tried = true
            if let c = NSClassFromString("BZWidgetLook") as? NSObject.Type { cls = c }
            else if let p = Bundle.main.privateFrameworksPath, let b = Bundle(path: p + "/WidgetLook.framework"), b.load() { cls = NSClassFromString("BZWidgetLook") as? NSObject.Type }
        }
        guard let cls else { return nil }
        // the widgets read the theme from their shared data: written now if the theme just changed (it's written a second later otherwise)
        if palFor != theme { WidgetBridge.writePal(); palFor = theme }
        let sel = NSSelectorFromString("imageNamed:")
        guard cls.responds(to: sel), let r = cls.perform(sel, with: name)?.takeUnretainedValue() as? UIImage else { return nil }
        cache[key] = r
        return r
    }
}
