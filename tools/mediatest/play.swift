import AVFoundation
import Foundation
// Does AVFoundation (the iPhone app's and Safari's player) open this video, and how fast is it ready?
func test(_ s: String, override: Bool) {
    let url = URL(string: s)!
    var opts: [String: Any] = [:]
    if override { if #available(macOS 14.0, *) { opts[AVURLAssetOverrideMIMETypeKey] = "video/mp4" } }
    let asset = AVURLAsset(url: url, options: opts)
    let item = AVPlayerItem(asset: asset)
    let player = AVPlayer(playerItem: item)
    player.isMuted = true
    let t0 = Date()
    player.play()
    var ready = -1.0, seekOK = false
    while Date().timeIntervalSince(t0) < 40 {
        RunLoop.current.run(until: Date().addingTimeInterval(0.1))
        if item.status == .failed { print("FAILED", override ? "(override)" : "", item.error?.localizedDescription ?? "", (item.error as NSError?)?.code ?? 0, s.prefix(70)); return }
        if item.status == .readyToPlay && ready < 0 { ready = Date().timeIntervalSince(t0) }
        if ready >= 0 && player.currentTime().seconds > 1.0 { break }
    }
    if ready < 0 { print("NOT READY in 40 s", s.prefix(70)); return }
    let played = player.currentTime().seconds
    let t1 = Date(); var done = false
    player.seek(to: CMTime(seconds: 300, preferredTimescale: 600)) { ok in seekOK = ok; done = true }
    while !done && Date().timeIntervalSince(t1) < 30 { RunLoop.current.run(until: Date().addingTimeInterval(0.1)) }
    let ts = Date().timeIntervalSince(t1)
    print(String(format: "OK %@ ready %.2fs, played %.1fs, duration %.0fs, seek to 5:00 %@ in %.2fs — %@", override ? "(override)" : "", ready, played, item.duration.seconds, seekOK ? "ok" : "FAILED", ts, String(s.prefix(70))))
    player.pause()
}
for s in CommandLine.arguments.dropFirst() { test(s, override: false); test(s, override: true) }
