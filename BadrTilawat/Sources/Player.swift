import Foundation
import AVFoundation
import MediaPlayer
import UIKit

/// The recitations player: background audio, lock-screen controls, queue, speed, sleep timer, resume position.
@MainActor
final class PlayerClock: ObservableObject {
    @Published var position: Double = 0
    @Published var duration: Double = 0
    @Published var buffering = false
}

@MainActor
final class AudioPlayer: ObservableObject {
    static let shared = AudioPlayer()
    private let player = AVPlayer()
    private var timeObs: Any?
    private var endObs: NSObjectProtocol?

    @Published private(set) var queue: [Track] = []
    @Published private(set) var index = -1
    @Published private(set) var playing = false
    /// it was playing when another sound cut it off
    private var cutOff = false
    /// Position, length and buffering change several times a second: they live in [clock], so only the views that
    /// show them (the seek bars) redraw, not every screen that knows about the player.
    let clock = PlayerClock()
    private(set) var buffering: Bool { get { clock.buffering } set { if clock.buffering != newValue { clock.buffering = newValue } } }
    var position: Double { get { clock.position } set { if clock.position != newValue { clock.position = newValue } } }
    private(set) var duration: Double { get { clock.duration } set { if clock.duration != newValue { clock.duration = newValue } } }
    @Published var repeatMode = 0      // 0 off, 1 all, 2 one
    @Published var shuffle = false
    @Published private(set) var sleepAt: Date?
    /// «تكرار عددًا محددًا»: each recitation plays repN times, then the next (0 = off)
    @Published private(set) var repN = 0
    @Published private(set) var repDone = 0
    func repeatTimes(_ n: Int) { repN = n; repDone = 1; repeatMode = 0 }
    func setRepeat(_ m: Int) { repeatMode = m; repN = 0; repDone = 0 }
    private var sleepEndOfTrack = false
    private var sleepTask: Task<Void, Never>?
    private var lastSave = Date.distantPast
    /// the recitation in the player now: its place is kept the moment another one replaces it
    private var loaded: Track?
    /// keeps the exact place of the recitation playing (pause, switching, leaving the app), so it goes on from there
    /// the recitation being replaced keeps its place (not when it played to the end: that one starts over next time)
    private func leave() {
        if let old = loaded, !old.isLive { let p = currentTime; if p > 3 && (duration <= 0 || p < duration - 5) { Store.shared.savePosition(old.id, p, duration) } }
        loaded = nil
    }
    func savePlace() { if let t = loaded, current != nil, !t.isLive { let p = currentTime; if p > 0 { Store.shared.savePosition(t.id, p, duration) }; lastSave = Date() } }
    private var progressSent = Set<Int>()

    var current: Track? { queue.indices.contains(index) ? queue[index] : nil }
    /// the exact playing position (position is updated twice a second)
    var currentTime: Double { if let st = seekTo { return st }; let t = player.currentTime().seconds; return t.isFinite ? t : position }

    private init() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        timeObs = player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.5, preferredTimescale: 600), queue: .main) { [weak self] t in
            Task { @MainActor in self?.tick(t.seconds) }
        }
        // something else took the sound for a moment (a call, the live stream's player starting, Siri…): the recitation
        // that was playing goes on by itself once it is given back (it stayed stopped)
        NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(), queue: .main) { [weak self] n in
            let type = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
            let opts = AVAudioSession.InterruptionOptions(rawValue: n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
            Task { @MainActor in
                guard let self else { return }
                if type == .began { self.cutOff = self.playing || self.player.rate > 0 }
                else if type == .ended, self.cutOff {
                    self.cutOff = false
                    if opts.contains(.shouldResume) || UIApplication.shared.applicationState == .active {
                        try? AVAudioSession.sharedInstance().setActive(true); self.player.play(); self.player.rate = Store.shared.speed
                    }
                }
            }
        }
        endObs = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main) { [weak self] n in
            Task { @MainActor in
                guard let self, (n.object as? AVPlayerItem) === self.player.currentItem else { return }
                self.ended()
            }
        }
        // an online file that could not be read to its very end (the connection dropped near the end): go on to the next
        failObs = NotificationCenter.default.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: nil, queue: .main) { [weak self] n in
            Task { @MainActor in
                guard let self, (n.object as? AVPlayerItem) === self.player.currentItem else { return }
                self.ended()
            }
        }
        // the end-of-file signal sometimes never comes for an online file (the bar stood at the end with the pause button
        // showing and the next recitation never started): standing still at the end for 2 seconds counts as the end
        endWatch = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.watchEnd() }
        }
        remote()
        bgObs = NotificationCenter.default.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.savePlace() }
        }
    }
    private var bgObs: NSObjectProtocol?, failObs: NSObjectProtocol?
    private var endWatch: Timer?
    private var stuck: (at: Double, since: Date)?
    private func watchEnd() {
        guard playing, loaded != nil, seekTo == nil, let item = player.currentItem else { stuck = nil; return }
        let d = item.duration.seconds, len = d.isFinite && d > 0 ? d : duration
        let p = player.currentTime().seconds
        guard len > 0, p.isFinite, p >= len - 1.5 else { stuck = nil; return }
        if let s = stuck, abs(s.at - p) < 0.05 {
            if Date().timeIntervalSince(s.since) >= 2 { stuck = nil; ended() }
        } else { stuck = (p, Date()) }
    }

    // MARK: control
    /// «اقرأ واحفظ» names the ayah being read under the title in the small player (track id, label)
    @Published var nowLabel: (String, String)?
    private var startAt: Double?
    func play(_ t: Track, in list: [Track]? = nil, fromStart: Bool = false, startAt: Double? = nil) {
        AyahPlayer.shared.stop()
        if loaded?.id != t.id { leave() } else { savePlace() }
        self.startAt = startAt
        if fromStart { for x in list ?? [t] { Store.shared.savePosition(x.id, 0, 0) } }
        let l = list ?? [t]
        queue = l; index = l.firstIndex(of: t) ?? 0
        if !l.contains(t) { queue = [t]; index = 0 }
        load()
    }
    /// the recitation's sound starts: a video playing stops (as playing a video stops the recitation), and the lock screen's buttons come back
    private func takeOver() {
        if VideoEngine.shared.playing { VideoEngine.shared.pause() }
        if yieldRemote { yieldRemote = false; remote() }
    }
    func toggle() {
        if current == nil { return }
        if playing { player.pause(); savePlace() } else { takeOver(); AyahPlayer.shared.stop(); try? AVAudioSession.sharedInstance().setActive(true); player.play(); player.rate = Store.shared.speed }
        playing.toggle(); nowPlaying()
    }
    func pause() { player.pause(); playing = false; savePlace(); nowPlaying() }
    func next() {
        guard !queue.isEmpty, current?.isLive != true else { return }
        if shuffle && queue.count > 1 { var i = index; while i == index { i = Int.random(in: 0..<queue.count) }; index = i }
        else if index + 1 < queue.count { index += 1 } else if repeatMode == 1 { index = 0 }
        // the last one in the list (or a recitation opened on its own): «التالي» — on the lock screen too — goes on to the
        // sheikh's next recitation instead of doing nothing
        else if let t = current, let n = neighbour(t, 1) ?? following(t) { queue.insert(n, at: index + 1); index += 1 }
        else { return }
        load()
    }
    func prev() {
        if position > 4 { seek(0) }
        else if index > 0 { index -= 1; load() }
        else if let t = current, let p = neighbour(t, -1) { queue.insert(p, at: 0); index = 0; load() }
        else { seek(0) }
    }
    /// the sheikh's recitation next to this one (as listed on the site), for «التالي» / «السابق» past the ends of the list
    private func neighbour(_ t: Track, _ d: Int) -> Track? {
        let l = (Repo.shared.data?.sortedTracks ?? []).filter { $0.reciterId == t.reciterId && !$0.isVideo && !$0.audio.isEmpty }
        guard let i = l.firstIndex(where: { $0.id == t.id }), l.indices.contains(i + d) else { return nil }
        let n = l[i + d]; return queue.contains(n) ? nil : n
    }
    /// past the sheikh's last recitation: the next one on the site's list (another sheikh), so listening goes on
    private func following(_ t: Track) -> Track? {
        let l = (Repo.shared.data?.sortedTracks ?? []).filter { !$0.isVideo && !$0.audio.isEmpty }
        guard l.count > 1 else { return nil }
        let i = l.firstIndex(where: { $0.id == t.id }) ?? -1
        for k in 1..<l.count { let n = l[(i + k + l.count) % l.count]; if n.id != t.id, !queue.contains(n) { return n } }
        return nil
    }
    /// where a seek is going: the bar stays there until it lands (it showed the old place for a moment and seemed to jump back)
    private var seekTo: Double?, seekAt = Date.distantPast, seekN = 0
    func seek(_ s0: Double) {
        let s = max(0, s0); seekN += 1; let n = seekN
        seekTo = s; seekAt = Date(); position = s
        player.seek(to: CMTime(seconds: s, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] ok in
            Task { @MainActor in guard let self, self.seekN == n else { return }; if ok { self.seekTo = nil } }
        }
        // an online file that takes long to reach the exact second: the nearest point it can play at once
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            guard let self, self.seekN == n, self.seekTo != nil else { return }
            self.player.seek(to: CMTime(seconds: s, preferredTimescale: 600)) { [weak self] _ in Task { @MainActor in if self?.seekN == n { self?.seekTo = nil } } }
        }
        nowPlaying()
    }
    func skip(_ s: Double) { seek(min(max(0, position + s), duration)) }
    func setSpeed(_ r: Float) { Store.shared.speed = r; if playing { player.rate = r }; nowPlaying() }
    func cycleRepeat() { repeatMode = (repeatMode + 1) % 3 }
    func playNext(_ t: Track) { if current == nil { play(t); return }; queue.insert(t, at: index + 1) }
    func enqueue(_ t: Track) { if current == nil { play(t); return }; queue.append(t) }
    func playAt(_ i: Int) { guard queue.indices.contains(i) else { return }; index = i; load() }
    func remove(at i: Int) { guard queue.indices.contains(i), i != index else { return }; queue.remove(at: i); if i < index { index -= 1 } }
    func move(_ from: Int, _ to: Int) { guard queue.indices.contains(from), queue.indices.contains(to), from != index, from != to else { return }; let t = queue.remove(at: from); queue.insert(t, at: to); if from > index && to <= index { index += 1 } }
    /// «إغلاق المشغّل»: stop and empty the queue
    func close() { if let t = current { Store.shared.savePosition(t.id, position, duration) }; player.pause(); player.replaceCurrentItem(with: nil); loaded = nil; playing = false; queue = []; index = -1; nowPlaying() }
    func clearUpcoming() { if index >= 0 { queue = Array(queue.prefix(index + 1)) } }

    /// minutes; -1 = at the end of this recitation; 0 = off
    func sleep(_ minutes: Int) {
        sleepTask?.cancel(); sleepEndOfTrack = false; sleepAt = nil
        if minutes == -1 { sleepEndOfTrack = true; return }
        guard minutes > 0 else { return }
        let at = Date().addingTimeInterval(Double(minutes) * 60); sleepAt = at
        sleepTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(minutes) * 60_000_000_000)
            guard !Task.isCancelled else { return }
            await MainActor.run { self?.pause(); self?.sleepAt = nil }
        }
    }
    var sleepOn: Bool { sleepAt != nil || sleepEndOfTrack }

    /// pages that light the words with the voice (Mushaf, «اقرأ واستمع واحفظ»). An online recitation is never reloaded or
    /// opened in precise-timing mode for them: that mode reads the whole file (30+ minutes) before a single word plays, and the
    /// recitation — and every one after it while the Mushaf stayed open — span forever.
    var follow = 0

    // MARK: internals
    private func load() {
        guard let t = current, let url = Repo.media(t.audio) else { return }
        if loaded?.id != t.id { leave() }
        loaded = t
        NewSeen.shared.mark(t.id)
        Chapters.shared.follow(t)   // «سور هذه التلاوة» of a juz or a long night
        takeOver()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try? AVAudioSession.sharedInstance().setActive(true)
        // precise timing (exact word lighting after a seek) only for saved files: online it reads the file through before playing
        let local = OfflineFiles.local(t.id)
        // a long VBR recording has an exact copy on the site (like Android): played instead, so going on from the second it
        // stopped at lands on that very word — an estimated seek in a VBR file can be many seconds off
        var exact: URL?
        if local == nil, let v = Repo.shared.data?.readablePlay[t.id], v > 0, let id = t.id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) {
            exact = URL(string: Repo.ajax + "?action=bz&do=track_audio&id=\(id)&v=\(v)")
        }
        if t.isLive {
            // a live radio: from now, waiting for enough sound to never stutter, at normal speed, nothing kept
            player.automaticallyWaitsToMinimizeStalling = true
            player.replaceCurrentItem(with: AVPlayerItem(url: url))
            position = 0; duration = 0
            player.play(); player.rate = 1
            playing = true; buffering = true; progressSent = []
            Repo.shared.event("radio", ["id": t.id])
            nowPlaying(); artwork(t)
            return
        }
        var opts: [String: Any] = [AVURLAssetPreferPreciseDurationAndTimingKey: local != nil]
        if exact != nil, #available(iOS 17.0, *) { opts[AVURLAssetOverrideMIMETypeKey] = "audio/mpeg" }
        let item = AVPlayerItem(asset: AVURLAsset(url: local ?? exact ?? url, options: opts))
        item.preferredForwardBufferDuration = 0
        player.automaticallyWaitsToMinimizeStalling = local == nil ? false : true
        player.replaceCurrentItem(with: item)
        let resume = startAt ?? Store.shared.position(t.id); startAt = nil
        // it goes on from the exact second it stopped at
        if resume > 0 { player.seek(to: CMTime(seconds: resume, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) }
        position = resume; duration = Double(t.durationSec)
        if repN > 0 { repDone = 1 }
        player.play(); player.rate = Store.shared.speed
        playing = true; buffering = true; progressSent = []
        Store.shared.addHistory(t.id)
        Repo.shared.event("play", ["id": t.id])
        nowPlaying(); artwork(t)
    }
    private func tick(_ s: Double) {
        guard current != nil else { return }
        if let st = seekTo, Date().timeIntervalSince(seekAt) < 8 { position = st; return }
        seekTo = nil
        position = s.isFinite ? s : 0
        if let d = player.currentItem?.duration.seconds, d.isFinite, d > 0 { duration = d }
        buffering = player.timeControlStatus == .waitingToPlayAtSpecifiedRate
        if playing, Date().timeIntervalSince(lastSave) > 2, let t = current, !t.isLive { lastSave = Date(); Store.shared.savePosition(t.id, position, duration) }
        if playing, duration > 0, let t = current, !t.isLive {
            let pc = Int(100 * position / duration)
            for m in [25, 50, 75, 100] where pc >= (m == 100 ? 97 : m) && !progressSent.contains(m) { progressSent.insert(m); Repo.shared.event("progress", ["id": t.id, "pct": "\(m)"]) }
        }
    }
    private func ended() {
        // a live radio whose connection dropped: it connects again by itself
        if let t = current, t.isLive { if playing { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in if self?.current?.isLive == true, self?.playing == true { self?.load() } } }; return }
        if let t = current { Store.shared.savePosition(t.id, 0, 0); if t.id.hasPrefix("lesson-") { Store.shared.markHeard(t.id) } }
        if repeatMode != 2 && !(repN > 1 && repDone < repN) { loaded = nil }
        if sleepEndOfTrack { sleepEndOfTrack = false; player.pause(); playing = false; nowPlaying(); return }
        if repeatMode == 2 { seek(0); player.play(); return }
        if repN > 1 && repDone < repN { repDone += 1; seek(0); player.play(); return }
        if repN > 0 { repDone = 1 }
        // the end of the list (or a recitation played on its own): on to the sheikh's next recitation, then the site's next one
        if index + 1 < queue.count || repeatMode == 1 || shuffle { next() }
        else if let t = current, let n = neighbour(t, 1) ?? following(t) { queue.insert(n, at: index + 1); index += 1; load() }
        else { player.pause(); playing = false; nowPlaying() }
    }

    // MARK: lock screen
    private var art: MPMediaItemArtwork?
    private func nowPlaying() {
        WidgetBridge.now()
        guard let t = current else { MPNowPlayingInfoCenter.default().nowPlayingInfo = nil; return }
        var info: [String: Any] = [MPMediaItemPropertyTitle: t.isLive ? t.title : titleL(t), MPMediaItemPropertyArtist: t.isLive ? t.surah : (Repo.shared.reciter(t.reciterId)?.shown ?? ""),
                                   MPMediaItemPropertyPlaybackDuration: duration, MPNowPlayingInfoPropertyElapsedPlaybackTime: position,
                                   MPNowPlayingInfoPropertyPlaybackRate: playing ? Double(Store.shared.speed) : 0]
        if let a = art { info[MPMediaItemPropertyArtwork] = a }
        if t.isLive { info[MPNowPlayingInfoPropertyIsLiveStream] = true; info[MPNowPlayingInfoPropertyPlaybackRate] = playing ? 1.0 : 0.0 }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
    private func artwork(_ t: Track) {
        art = nil
        if t.isLive { if let img = UIImage(named: "RadioArt") { art = makeArtwork(img); nowPlaying() }; return }
        guard let u = Repo.media(Repo.shared.image(for: t)) else { return }
        Task {
            guard let (d, _) = try? await Repo.shared.session.data(from: u), let img = UIImage(data: d) else { return }
            await MainActor.run { self.art = makeArtwork(img); self.nowPlaying() }
        }
    }
    /// The video page took the lock-screen controls; the next recitation played takes them back.
    var yieldRemote = false
    private func remote() {
        let c = MPRemoteCommandCenter.shared()
        for cmd in [c.playCommand, c.pauseCommand, c.togglePlayPauseCommand, c.nextTrackCommand, c.previousTrackCommand, c.changePlaybackPositionCommand, c.skipForwardCommand, c.skipBackwardCommand] { cmd.removeTarget(nil) }
        c.skipForwardCommand.isEnabled = false; c.skipBackwardCommand.isEnabled = false
        c.nextTrackCommand.isEnabled = true; c.previousTrackCommand.isEnabled = true
        c.playCommand.addTarget { [weak self] _ in Task { @MainActor in if self?.playing == false { self?.toggle() } }; return .success }
        c.pauseCommand.addTarget { [weak self] _ in Task { @MainActor in self?.pause() }; return .success }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in Task { @MainActor in self?.toggle() }; return .success }
        c.nextTrackCommand.addTarget { [weak self] _ in Task { @MainActor in self?.next() }; return .success }
        c.previousTrackCommand.addTarget { [weak self] _ in Task { @MainActor in self?.prev() }; return .success }
        c.changePlaybackPositionCommand.addTarget { [weak self] e in
            if let e = e as? MPChangePlaybackPositionCommandEvent { Task { @MainActor in self?.seek(e.positionTime) } }
            return .success
        }
    }
}

@MainActor final class AyahProgress: ObservableObject { @Published var value: Double = 0 }

/// Short ayah playback («آية اليوم», the Quran reader) — everyayah reciters, whole-surah reciters (sr:) and the site's analysed recitations (tk:).
@MainActor
final class AyahPlayer: ObservableObject {
    static let shared = AyahPlayer()
    /// a queue: when ayat play one after another (the mushaf, the reader) the next ayah is already loaded, so the voice runs on without a stop
    private let player = AVQueuePlayer()
    /// ayat playing one after another: the voice, the last ayah to reach, and who wants to know which ayah is heard now
    private var run: (rv: String, last: (Int, Int), onAyah: (Int, Int) -> Void)?
    /// the items waiting in the queue, in order, with their ayah (the first is the one heard now)
    private var queued: [(item: AVPlayerItem, s: Int, a: Int)] = []
    @Published private(set) var key: String?
    @Published private(set) var playing = false
    @Published private(set) var status = ""
    /// 0…1 of the ayah playing (for the seek bar) — its own object, so only the bar redraws 5× a second, not every view watching the player
    let progress = AyahProgress()
    private var tickObs: Any?
    private var left = 1, repeatN = 1
    private var then: (() -> Void)?
    private var endObs: NSObjectProtocol?
    /// 18 Dec: an ayah heard inside a whole recording (one the site cannot cut: m4a with no light MP3 copy) — where it starts and ends
    private var win: (CMTime, CMTime)?
    private var readyObs: NSKeyValueObservation?
    /// each play / run / stop: a sound fetched for an earlier one is dropped (the same ayah asked for twice included)
    private var gen = 0

    private init() {
        tickObs = player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.2, preferredTimescale: 600), queue: .main) { [weak self] t in
            Task { @MainActor in
                guard let self else { return }
                // an ayah inside a whole recording (win): its own part of the bar, from its start to its end
                if let w = self.win { let v = max(0, min(1, (t.seconds - w.0.seconds) / max(0.1, w.1.seconds - w.0.seconds))); if abs(v - self.progress.value) > 0.004 { self.progress.value = v }; return }
                guard let d = self.player.currentItem?.duration.seconds, d.isFinite, d > 0 else { return }; let v = min(1, t.seconds / d); if abs(v - self.progress.value) > 0.004 { self.progress.value = v } }
        }
        endObs = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main) { [weak self] n in
            Task { @MainActor in
                guard let self else { return }
                if let r = self.run {
                    // one ayah ended inside a run: the queue already plays the next one, loaded in advance
                    guard let i = self.queued.firstIndex(where: { $0.item === (n.object as? AVPlayerItem) }) else { return }
                    self.queued.removeFirst(i + 1)
                    if let nx = self.queued.first { self.key = "\(nx.s):\(nx.a)|\(r.rv)"; self.progress.value = 0; r.onAyah(nx.s, nx.a); self.topUp() }
                    else { self.run = nil; self.playing = false; self.key = nil; let f = self.then; self.then = nil; f?() }
                    return
                }
                guard (n.object as? AVPlayerItem) === self.player.currentItem else { return }
                if self.repeatN == 0 || self.left > 1 { self.left -= 1; self.player.seek(to: self.win?.0 ?? .zero, toleranceBefore: .zero, toleranceAfter: .zero); self.player.play() }
                else { self.playing = false; self.key = nil; let f = self.then; self.then = nil; f?() }
            }
        }
    }

    struct Option: Hashable { let value: String, label: String, ok: Bool }
    /// One chosen recitation of a sheikh who recited the surah more than once: «tt:<id>»; «tk:<sheikh>» = his newest.
    static func base(_ v: String) -> String {
        guard v.hasPrefix("tt:") else { return v }
        return "tk:" + (Repo.shared.track(String(v.dropFirst(3)))?.reciterId ?? "")
    }
    /// his recitations that have this ayah, newest first (by the date it was published)
    func covering(_ rid: String, _ s: Int, _ a: Int) -> [String] {
        guard let d = Repo.shared.data else { return [] }
        return d.readableTracks.filter { $0.value.count >= 3 && $0.value[0] == s && $0.value[1] <= a && a <= $0.value[2] && Repo.shared.track($0.key)?.reciterId == rid }
            .map { $0.key }.sorted { (Repo.shared.track($0)?.stamp ?? .distantPast, $1) > (Repo.shared.track($1)?.stamp ?? .distantPast, $0) }
    }
    /// the recitation heard for this voice and ayah (the chosen one, else his newest that has it)
    func hit(_ rv: String, _ s: Int, _ a: Int) -> String? {
        if rv.hasPrefix("tt:") {
            let k = String(rv.dropFirst(3))
            if let v = Repo.shared.data?.readableTracks[k], v.count >= 3, v[0] == s, v[1] <= a, a <= v[2] { return k }
            return covering(Repo.shared.track(k)?.reciterId ?? "", s, a).first
        }
        if rv.hasPrefix("tk:") { return covering(String(rv.dropFirst(3)), s, a).first }
        return nil
    }
    struct Version: Hashable { let value: String, title: String, sub: String, newest: Bool }
    /// «التلاوة»: the voice's sheikh recited this ayah more than once — a choice (two or more), newest first
    func versions(_ rv: String, _ s: Int, _ a: Int) -> [Version] {
        let b = AyahPlayer.base(rv); guard b.hasPrefix("tk:") else { return [] }
        return covering(String(b.dropFirst(3)), s, a).enumerated().map { i, k in
            let t = Repo.shared.track(k)
            return Version(value: i == 0 ? b : "tt:" + k, title: t?.title ?? "", sub: t?.location ?? "", newest: i == 0)
        }
    }
    /// Reciters that can play this ayah.
    func options(_ s: Int, _ a: Int) -> [Option] {
        guard let d = Repo.shared.data else { return Quran.everyayah.map { Option(value: $0.key, label: $0.name, ok: true) } }
        var out: [Option] = []
        for r in d.reciters {
            let mine = d.readableTracks.filter { Repo.shared.track($0.key)?.reciterId == r.id && $0.value.count >= 3 }
            if !mine.isEmpty { out.append(Option(value: "tk:" + r.id, label: Repo.withSheikh(r.name), ok: mine.contains { $0.value[0] == s && $0.value[1] <= a && a <= $0.value[2] })) }
        }
        for e in Quran.everyayah { let n = d.site.reciterName(e.key); if !n.hideAyah { out.append(Option(value: e.key, label: Repo.withSheikh(n.name.isEmpty ? e.name : n.name), ok: true)) } }
        for sr in d.surahReciters { let v = "sr:" + sr.id; let n = d.site.reciterName(v); if !n.hideAyah { out.append(Option(value: v, label: Repo.withSheikh(n.name.isEmpty ? sr.name : n.name), ok: (d.readableSr[sr.id] ?? []).contains(s))) } }
        return out
    }
    /// What a voice can say in «آية اليوم»: (surah, from, to) in surah order for a voice with part of the Quran (his own
    /// analysed recitations «tk:», whole prepared surahs «sr:»); nil for the everyayah voices, which have every ayah.
    func scope(_ rv0: String) -> [(Int, Int, Int)]? {
        guard let d = Repo.shared.data else { return nil }
        let rv = AyahPlayer.base(rv0)
        if rv.hasPrefix("tk:") {
            let id = String(rv.dropFirst(3)); var seen = Set<String>(); var out: [(Int, Int, Int)] = []
            for (tid, v) in d.readableTracks where v.count >= 3 && Repo.shared.track(tid)?.reciterId == id {
                if seen.insert("\(v[0]):\(v[1]):\(v[2])").inserted { out.append((v[0], v[1], v[2])) }
            }
            return out.sorted { ($0.0, $0.1) < ($1.0, $1.1) }
        }
        if rv.hasPrefix("sr:") { return Array(Set(d.readableSr[String(rv.dropFirst(3))] ?? [])).sorted().map { ($0, 1, Quran.ayahs[max(0, min(113, $0 - 1))]) } }
        return nil
    }
    static func inScope(_ sc: [(Int, Int, Int)]?, _ s: Int, _ a: Int) -> Bool { sc == nil || sc!.contains { $0.0 == s && a >= $0.1 && a <= $0.2 } }
    /// What this voice has recorded, for the «not available» line: «المتاح بصوته: سورة الجن (١–١٠)، سورة الملك …»
    func available(_ rv0: String) -> String {
        guard let d = Repo.shared.data else { return "" }
        let rv = AyahPlayer.base(rv0)
        var parts: [String] = []
        if rv.hasPrefix("tk:") {
            let id = String(rv.dropFirst(3))
            var seen = Set<String>()
            for (tid, v) in d.readableTracks.sorted(by: { $0.value.first ?? 0 < $1.value.first ?? 0 }) where v.count >= 3 && Repo.shared.track(tid)?.reciterId == id {
                let p = tr("سورة {0}", Quran.surahs[max(0, min(113, v[0] - 1))]) + " (" + v[1].ar + "–" + v[2].ar + ")"
                if seen.insert(p).inserted { parts.append(p) }
            }
        } else if rv.hasPrefix("sr:") {
            parts = (d.readableSr[String(rv.dropFirst(3))] ?? []).sorted().map { tr("سورة {0}", Quran.surahs[max(0, min(113, $0 - 1))]) }
        }
        guard !parts.isEmpty else { return "" }
        let shown = parts.prefix(6).joined(separator: tr("، "))
        return "\n" + tr("المتاح بصوته: {0}", shown) + (parts.count > 6 ? " " + tr("و{0} غيرها", (parts.count - 6).ar) : "")
    }
    func label(_ v: String, _ s: Int = 1, _ a: Int = 1) -> String { let b = AyahPlayer.base(v); return options(s, a).first { $0.value == b }?.label ?? "" }
    /// 17 Dec: the voice really heard for this ayah — this one, or Yasser Al-Dosari when he has not recited it (as play() does):
    /// a post kept «Al-Baqarah 45 in Badr Al-Turki's voice» while Yasser was heard
    func heard(_ rv: String, _ s: Int, _ a: Int) -> String { url(rv, s, a) == nil ? "yasser" : rv }
    /// an ayah post («ayah:2:45|tk:…») with the voice that will be heard in it
    static func fitEmbed(_ e: String) -> String {
        guard e.hasPrefix("ayah:") else { return e }
        let parts = e.split(separator: "|", maxSplits: 1, omittingEmptySubsequences: false)
        let sa = parts[0].dropFirst(5).split(separator: ":").compactMap { Int($0) }
        guard sa.count >= 2, parts.count > 1, !parts[1].isEmpty else { return e }
        let v = String(parts[1]), h = shared.heard(v, sa[0], sa[1])
        return h == v ? e : "ayah:\(sa[0]):\(sa[1])|\(h)"
    }

    private func url(_ rv: String, _ s: Int, _ a: Int) -> URL? {
        let k = Quran.key(s, a)
        if rv.hasPrefix("tk:") || rv.hasPrefix("tt:") {
            guard let tid = hit(rv, s, a) else { return nil }
            return URL(string: Repo.ajax + "?action=bz&do=track_clip&id=\(Repo.enc(tid))&from=\(a)&to=\(a)")
        }
        if rv.hasPrefix("sr:") {
            guard (Repo.shared.data?.readableSr[String(rv.dropFirst(3))] ?? []).contains(s) else { return nil }
            return URL(string: Repo.ajax + "?action=bz&do=ayah_audio&r=\(Repo.enc(rv))&k=\(k)")
        }
        let folder = Quran.everyayah.first { $0.key == rv }?.folder ?? Quran.everyayah[0].folder
        return URL(string: "https://everyayah.com/data/\(folder)/\(k).mp3")
    }

    /// repeat: 1, 3, 5, 10 … or 0 for endless. Falls back to Yasser Al-Dosari when the reciter has no recording of this ayah.
    func play(_ rv: String, _ s: Int, _ a: Int, repeat r: Int = 1, then: (() -> Void)? = nil) {
        AudioPlayer.shared.pause()
        let main = url(rv, s, a)
        guard let u = main ?? url("yasser", s, a) else { status = tr("تعذّر تحميل الصوت"); return }
        try? AVAudioSession.sharedInstance().setActive(true)
        run = nil; queued = []; player.removeAllItems(); player.actionAtItemEnd = .pause; win = nil; readyObs = nil
        key = "\(s):\(a)|\(rv)"; playing = true; repeatN = r; left = r == 0 ? Int.max : r; self.then = then
        gen += 1; let g = gen
        clipItem(u) { [weak self] it, w in
            guard let self, self.gen == g, self.run == nil else { return }   // another ayah asked for meanwhile
            self.win = w; self.player.insert(it, after: nil)
            guard let w else { self.player.play(); return }
            // the whole recording: from the ayah's start, once it can be played
            self.readyObs = it.observe(\.status, options: [.initial, .new]) { [weak self] i, _ in
                guard i.status == .readyToPlay else { return }
                Task { @MainActor in guard let self, self.gen == g else { return }; self.readyObs = nil; self.player.seek(to: w.0, toleranceBefore: .zero, toleranceAfter: .zero) { _ in Task { @MainActor in self.player.play() } } }
            }
        }
        status = main == nil ? tr("هذه الآية غير متاحة بهذا الصوت — تُشغَّل بصوت الشيخ ياسر الدوسري") + available(rv) : (r == 0 ? tr("تكرار مستمر") : label(rv, s, a))
        Repo.shared.event("ayah", ["s": "\(s)", "a": "\(a)"])
    }
    /// 18 Dec («آيات بتطول أو ممكن تفضل دقيقة مش تشتغل» — the site played them at once): a sheikh's ayah (track_clip) is
    /// fetched whole before it plays — the player asked the site for it in parts and got all of it each time — and kept on
    /// the phone for the next time; when the site answers that the recording cannot be cut (m4a with no light MP3 copy:
    /// «whole»), the recording itself plays from the ayah's start to its end, as the site does.
    private func clipItem(_ u: URL, _ done: @escaping @MainActor (AVPlayerItem, (CMTime, CMTime)?) -> Void) {
        guard u.absoluteString.contains("do=track_clip") else { done(AVPlayerItem(url: u), nil); return }
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("ayahclips")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let name = String(u.absoluteString.utf8.reduce(UInt64(5381)) { ($0 &* 33) &+ UInt64($1) }, radix: 36) + ".mp3"
        let file = dir.appendingPathComponent(name)
        // kept a day (as the site lets it be cached): a recitation analysed again cuts its ayat anew
        if let at = (try? file.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate, Date().timeIntervalSince(at) < 86_400 { done(AVPlayerItem(url: file), nil); return }
        var rq = URLRequest(url: u); rq.timeoutInterval = 25
        URLSession.shared.dataTask(with: rq) { d, r, _ in
            let h = r as? HTTPURLResponse, ct = h?.value(forHTTPHeaderField: "Content-Type") ?? ""
            var whole: (URL, Double, Double)?, saved = false
            if let d, ct.contains("json"), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], (j["error"] as? String) == "whole",
               let ws = j["url"] as? String, let wu = URL(string: ws, relativeTo: URL(string: Repo.site)) {
                whole = (wu.absoluteURL, ((j["start"] as? NSNumber)?.doubleValue ?? 0) / 1000, ((j["end"] as? NSNumber)?.doubleValue ?? 0) / 1000)
            } else if let d, d.count > 1000, h?.statusCode == 200 || h?.statusCode == 206, !ct.contains("json"), (try? d.write(to: file)) != nil {
                saved = true
                // a few hundred ayat kept at most: the oldest go
                if let fs = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey]), fs.count > 300 {
                    let at = { (f: URL) in (try? f.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast }
                    fs.sorted { at($0) < at($1) }.prefix(fs.count - 250).forEach { try? FileManager.default.removeItem(at: $0) }
                }
            }
            Task { @MainActor in
                if let wh = whole {
                    let (wu, st, en) = wh
                    let it = AVPlayerItem(url: wu)
                    guard en > st else { done(it, nil); return }
                    it.forwardPlaybackEndTime = CMTime(seconds: en, preferredTimescale: 1000)
                    done(it, (CMTime(seconds: max(0, st - 0.05), preferredTimescale: 1000), CMTime(seconds: en, preferredTimescale: 1000)))
                } else { done(AVPlayerItem(url: saved ? file : u), nil) }
            }
        }.resume()
    }
    /// Ayat one after another from (s, a) to `last`, with no stop between them: the next two are always loaded while one plays.
    /// onAyah tells which ayah is heard now (the first one too); then runs after the last.
    func playRun(_ rv: String, _ s: Int, _ a: Int, last: (Int, Int) = (114, 6), onAyah: @escaping (Int, Int) -> Void, then: (() -> Void)? = nil) {
        AudioPlayer.shared.pause()
        try? AVAudioSession.sharedInstance().setActive(true)
        player.pause(); player.removeAllItems(); queued = []; win = nil; readyObs = nil; gen += 1
        player.actionAtItemEnd = .advance
        run = (rv, last, onAyah); repeatN = 1; left = 1; self.then = then
        enqueue(s, a)
        guard !queued.isEmpty else { run = nil; status = tr("تعذّر تحميل الصوت"); return }
        topUp(); player.play()
        key = "\(s):\(a)|\(rv)"; playing = true; progress.value = 0
        status = url(rv, s, a) == nil ? tr("هذه الآية غير متاحة بهذا الصوت — تُشغَّل بصوت الشيخ ياسر الدوسري") + available(rv) : label(rv, s, a)
        onAyah(s, a)
        Repo.shared.event("ayah", ["s": "\(s)", "a": "\(a)"])
    }
    private func enqueue(_ s: Int, _ a: Int) {
        guard let r = run, let u = url(r.rv, s, a) ?? url("yasser", s, a) else { return }
        let it = AVPlayerItem(url: u); it.preferredForwardBufferDuration = 0
        player.insert(it, after: nil); queued.append((it, s, a))
    }
    /// keeps two ayat waiting after the one heard now (they load while it plays)
    private func topUp() {
        guard let r = run else { return }
        while queued.count < 3, let l = queued.last {
            var (s, a) = (l.s, l.a + 1)
            if a > Quran.ayahs[max(0, min(113, s - 1))] { s += 1; a = 1 }
            if s > 114 || (s, a) > r.last { return }
            let n = queued.count; enqueue(s, a); if queued.count == n { return }
        }
    }
    /// for the simulator's test: playing (2) or waiting for the sound to load (1), where in the ayah, how many wait in the queue
    var debugState: String { "status=\(player.timeControlStatus.rawValue) t=\(String(format: "%.2f", player.currentTime().seconds)) queued=\(queued.count)" }
    func stop() { player.pause(); player.removeAllItems(); queued = []; run = nil; playing = false; key = nil; then = nil; win = nil; readyObs = nil; gen += 1 }
}

/// «بدون إنترنت»: recitations saved on the phone.
enum OfflineFiles {
    static var dir: URL { let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("offline"); try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d }
    static func file(_ id: String) -> URL { dir.appendingPathComponent(id.replacingOccurrences(of: "/", with: "_") + ".mp3") }
    static func local(_ id: String) -> URL? { FileManager.default.fileExists(atPath: file(id).path) ? file(id) : nil }
    static var ids: [String] { (try? FileManager.default.contentsOfDirectory(atPath: dir.path))?.map { String($0.dropLast(4)) } ?? [] }
    /// downloads with its progress shown (DownloadProgress): the bar «جارٍ حفظ التلاوة … ٤٥٪» until it is saved
    static func save(_ t: Track) async -> Bool {
        guard let u = await Repo.media(t.audio) else { return false }
        await MainActor.run { DownloadProgress.shared.start(t.id, titleL(t)) }
        final class Obs { var o: NSKeyValueObservation? }
        let obs = Obs()
        let got: URL? = await withCheckedContinuation { (k: CheckedContinuation<URL?, Never>) in
            let task = URLSession.shared.downloadTask(with: u) { tmp, r, e in
                guard let tmp, e == nil, (r as? HTTPURLResponse)?.statusCode == 200 else { k.resume(returning: nil); return }
                // the temporary file is gone once this returns: kept aside first
                let keep = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp3")
                k.resume(returning: (try? FileManager.default.moveItem(at: tmp, to: keep)) != nil ? keep : nil)
            }
            obs.o = task.progress.observe(\.fractionCompleted) { p, _ in
                let f = p.fractionCompleted
                Task { @MainActor in DownloadProgress.shared.set(t.id, f) }
            }
            task.resume()
        }
        obs.o?.invalidate()
        await MainActor.run { DownloadProgress.shared.end(t.id) }
        guard let got else { return false }
        try? FileManager.default.removeItem(at: file(t.id))
        return (try? FileManager.default.moveItem(at: got, to: file(t.id))) != nil
    }
    static func delete(_ id: String) { try? FileManager.default.removeItem(at: file(id)) }
}

/// Recitations being saved for listening offline, with how much of each has arrived (0…1).
@MainActor
final class DownloadProgress: ObservableObject {
    static let shared = DownloadProgress()
    @Published private(set) var items: [(id: String, title: String, f: Double)] = []
    func start(_ id: String, _ title: String) { if !items.contains(where: { $0.id == id }) { items.append((id, title, 0)) } }
    func set(_ id: String, _ f: Double) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        // redraws only when the shown percent changes
        if Int(f * 100) != Int(items[i].f * 100) { items[i].f = f }
    }
    func end(_ id: String) { items.removeAll { $0.id == id } }
    func of(_ id: String) -> Double? { items.first { $0.id == id }?.f }
}

/// Lock-screen artwork. Made outside the main actor: the system asks for the picture from a background thread.
func makeArtwork(_ img: UIImage) -> MPMediaItemArtwork {
    MPMediaItemArtwork(boundsSize: img.size) { @Sendable _ in img }
}
