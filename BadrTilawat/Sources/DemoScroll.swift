import UIKit

/// The ad's screen recordings (14 Dec): with BZ_AUTOSCROLL=<points> the screen's main list scrolls down slowly by itself,
/// as a hand would (BZ_AUTOSCROLL_AFTER seconds after the app opens, over BZ_AUTOSCROLL_SECS). Nothing happens without it.
enum DemoScroll {
    private static var done = false
    private static let env = ProcessInfo.processInfo.environment

    static func startIfAsked() {
        guard !done, let v = env["BZ_AUTOSCROLL"], let px = Double(v), px > 0 else { return }
        done = true
        let after = Double(env["BZ_AUTOSCROLL_AFTER"] ?? "") ?? 3
        DispatchQueue.main.asyncAfter(deadline: .now() + after) { run(px) }
    }

    private static func collect(_ v: UIView, _ out: inout [UIScrollView]) {
        if let s = v as? UIScrollView, s.isScrollEnabled, !s.isHidden, s.bounds.width > 200,
           s.contentSize.height > s.bounds.height + 40 { out.append(s) }
        v.subviews.forEach { collect($0, &out) }
    }

    private static func run(_ distance: Double) {
        guard let w = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first else { return }
        var all: [UIScrollView] = []; collect(w, &all)
        // the largest one on screen is the page itself (not a row of cards that scrolls sideways)
        guard let s = all.filter({ $0.window != nil }).max(by: { $0.bounds.width * $0.bounds.height < $1.bounds.width * $1.bounds.height }) else { return }
        let from = s.contentOffset.y
        let maxY = s.contentSize.height + s.adjustedContentInset.bottom - s.bounds.height
        let to = min(from + distance, maxY)
        guard to > from else { return }
        let secs = Double(env["BZ_AUTOSCROLL_SECS"] ?? "") ?? 8
        DemoScrollLink(secs: secs) { k in
            let e = k < 0.5 ? 2 * k * k : 1 - pow(-2 * k + 2, 2) / 2
            s.setContentOffset(CGPoint(x: s.contentOffset.x, y: from + (to - from) * e), animated: false)
        }.start()
    }
}

/// a display link that calls back with the share of the time gone (0…1), and stops itself at the end
final class DemoScrollLink: NSObject {
    private let secs: Double, step: (Double) -> Void
    private var link: CADisplayLink?, t0: CFTimeInterval = 0
    private static var alive: [DemoScrollLink] = []
    init(secs: Double, step: @escaping (Double) -> Void) { self.secs = secs; self.step = step }
    func start() {
        t0 = CACurrentMediaTime(); DemoScrollLink.alive.append(self)
        link = CADisplayLink(target: self, selector: #selector(tick)); link?.add(to: .main, forMode: .common)
    }
    @objc private func tick() {
        let k = min(1, (CACurrentMediaTime() - t0) / secs); step(k)
        if k >= 1 { link?.invalidate(); link = nil; DemoScrollLink.alive.removeAll { $0 === self } }
    }
}
