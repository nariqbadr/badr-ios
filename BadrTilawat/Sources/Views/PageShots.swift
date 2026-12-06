import SwiftUI
import UIKit

/// 2.10.241: the page turn was not smooth — the page coming in (some 150–200 words, each coloured word a UIKit label while
/// tajweed is on) was built only when the finger began to move, and the slide stood still for 50–100 ms at its start.
/// Now, while the reader rests on a page, the pages on either side are drawn once into pictures (one at a time, off screen);
/// the slide moves a picture, and the real page takes its place under it the moment it settles (the same pixels).
@MainActor final class PageShots: ObservableObject {
    static let shared = PageShots()
    @Published private(set) var img: [String: UIImage] = [:]
    /// the size a page takes in each kind of pager (its key without the page)
    var size: [String: CGSize] = [:]
    private var order: [String] = []
    private var queue: [(String, () -> AnyView, CGSize)] = []
    private var busy = false
    private var gen = 0

    func image(_ p: Int, _ key: String) -> UIImage? { img["\(p)|\(key)"] }

    /// draw pages [ps] (nearest first) for this pager, after a short rest; an earlier request not yet drawn is dropped
    func warm(_ ps: [Int], key: String, build: @escaping (Int) -> AnyView) {
        gen += 1; let g = gen
        guard let sz = size[key], sz.width > 10, sz.height > 10 else { return }
        queue = ps.filter { (1...604).contains($0) && img["\($0)|\(key)"] == nil }.map { p in ("\(p)|\(key)", { build(p) }, sz) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in
            guard let self, self.gen == g else { return }
            self.next()
        }
    }

    private func next() {
        guard !busy, !queue.isEmpty else { return }
        guard let win = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.windows.first(where: \.isKeyWindow) }).first else { queue = []; return }
        busy = true
        let (k, build, sz) = queue.removeFirst()
        let hc = UIHostingController(rootView: build())
        hc.view.backgroundColor = .clear
        // off screen, out of the reader's sight (a view with no opacity is not drawn at all)
        hc.view.frame = CGRect(origin: CGPoint(x: -sz.width * 3 - 400, y: 0), size: sz)
        hc.view.isUserInteractionEnabled = false
        win.addSubview(hc.view)
        hc.view.setNeedsLayout(); hc.view.layoutIfNeeded()
        // the coloured words (UIKit) are laid out on the next turn of the run loop
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) { [weak self] in
            guard let self else { hc.view.removeFromSuperview(); return }
            hc.view.layoutIfNeeded()
            let fmt = UIGraphicsImageRendererFormat(); fmt.opaque = false; fmt.scale = win.screen.scale
            let pic = UIGraphicsImageRenderer(size: sz, format: fmt).image { _ in
                _ = hc.view.drawHierarchy(in: CGRect(origin: .zero, size: sz), afterScreenUpdates: true)
            }
            hc.view.removeFromSuperview()
            self.keep(k, pic)
            if ProcessInfo.processInfo.environment["BZ_SHOTDUMP"] != nil, let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {
                try? pic.pngData()?.write(to: d.appendingPathComponent("pageshot-\(k.split(separator: "|").first ?? "x").png"))
            }
            self.busy = false
            // the next one a moment later, so the reader's own touches are never kept waiting long
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { [weak self] in self?.next() }
        }
    }

    private func keep(_ k: String, _ pic: UIImage) {
        img[k] = pic; order.removeAll { $0 == k }; order.append(k)
        // a few pages only (each is a screen's worth of pixels)
        while order.count > 6 { img[order.removeFirst()] = nil }
    }
}

/// One page in a pager: its picture while it is not the page being read (if one is ready), else the page itself.
/// [key]: what the page looks like (its size, colours, tajweed, theme…) — a picture is used only for the same look.
struct ShotPage<Live: View>: View {
    let p: Int; let current: Int; let key: String; let enabled: Bool
    @ViewBuilder let live: () -> Live
    @ObservedObject private var shots = PageShots.shared
    var body: some View {
        if enabled, p != current, let pic = shots.image(p, key), let sz = shots.size[key], abs(sz.width - pic.size.width) < 1, abs(sz.height - pic.size.height) < 1 {
            Image(uiImage: pic).resizable().frame(width: pic.size.width, height: pic.size.height)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else {
            live().background(GeometryReader { g in
                Color.clear
                    .onAppear { if p == current { shots.size[key] = g.size } }
                    .onChange(of: g.size) { s in if p == current { shots.size[key] = s } }
            })
        }
    }
}
