import SwiftUI
import WidgetKit

/* 10 Dec: the app's «الويدجت» page shows each widget drawn now, in the person's own theme and language and with their
   own times (as Android's page does), instead of fixed pictures in one theme. This framework holds the widgets' own
   views (the same files as the widget extension, kept apart from the app's code) and draws one by its picture's name.
   The app loads it on iOS 17 and later (the widgets' views need it); on iOS 16 the fixed pictures stay.
   It only reads the widgets' shared data (the theme, the prayers, the wird…); it never writes it. */

private struct Frame<V: View>: View {
    let w: CGFloat, h: CGFloat, bg: Color, radius: CGFloat; let v: V
    var body: some View {
        v.padding(radius > 20 ? 16 : 6).frame(width: w, height: h).background(bg).clipShape(RoundedRectangle(cornerRadius: radius))
            .environment(\.layoutDirection, WL.dir)
    }
}
private struct Bare<V: View, B: View>: View {
    let w: CGFloat, h: CGFloat; let bg: B; let v: V
    var body: some View {
        ZStack { bg; v }.frame(width: w, height: h).clipShape(RoundedRectangle(cornerRadius: 22)).environment(\.layoutDirection, WL.dir)
    }
}
private func photo(_ n: String) -> some View {
    Color.clear.overlay { if let p = Bundle.main.path(forResource: n, ofType: "jpg"), let im = UIImage(contentsOfFile: p) { Image(uiImage: im).resizable().scaledToFill() } }.clipped()
}
private func photoBg(_ n: String) -> some View {
    ZStack {
        Color.clear.overlay { if let p = Bundle.main.path(forResource: n, ofType: "jpg"), let im = UIImage(contentsOfFile: p) { Image(uiImage: im).resizable().scaledToFill() } }.clipped()
        LinearGradient(colors: [.black.opacity(0.15), .clear, .black.opacity(0.8)], startPoint: .top, endPoint: .bottom)
    }
}

@objc(BZWidgetLook) public final class BZWidgetLook: NSObject {
    /// the picture of one widget, by the name the app's page gives it («Z-app-friday-medium», «L-ar-player», «N-app-times-large»…),
    /// at 3× its size in points; nil for a name it does not know (the page then keeps its fixed picture)
    @MainActor @objc public static func imageNamed(_ name: String) -> UIImage? {
        guard let v = view(name) else { return nil }
        let r = ImageRenderer(content: v); r.scale = 3
        return r.uiImage
    }

    @MainActor private static func view(_ name: String) -> AnyView? {
        let now = Date(), pp = WPal.current, accBg = Color(white: 0.15)
        // «L-ar-x» and «N-app-x» and «Z-app-x»: the part after the second dash
        let parts = name.split(separator: "-", maxSplits: 2).map(String.init)
        guard parts.count == 3 else { return nil }
        let k = parts[2]
        let se = SimpleEntry(date: now, pal: pp), d = PDay(now)
        let inRam = Hj.cal.date(from: DateComponents(year: 1448, month: 9, day: 12)) ?? now
        func sky<V: View>(_ v: V, _ w: CGFloat, _ h: CGFloat) -> AnyView {
            AnyView(ZStack { SkyPhotoView(key: WSky.key(now), moonDay: 22, small: true, moonAt: CGPoint(x: 0.5, y: 0.45), moonR: 0.035); LinearGradient(colors: [.black.opacity(0.28), .black.opacity(0.08), .black.opacity(0.32)], startPoint: .top, endPoint: .bottom); v.padding(16) }
                .frame(width: w, height: h).clipShape(RoundedRectangle(cornerRadius: 22)).environment(\.layoutDirection, WL.dir))
        }
        func fr<V: View>(_ w: CGFloat, _ h: CGFloat, _ v: V) -> AnyView { AnyView(Frame(w: w, h: h, bg: pp.bg, radius: 22, v: v)) }
        let sp = WSky.pal(WSky.key(now))
        var ayt = Shared.Ayah(day: "", s: 2, a: 286, surah: T("سورة البقرة"), text: "لَا يُكَلِّفُ ٱللَّهُ نَفۡسًا إِلَّا وُسۡعَهَاۚ لَهَا مَا كَسَبَتۡ وَعَلَيۡهَا مَا ٱكۡتَسَبَتۡۗ")
        ayt.tf = "لا يكلف الله نفسًا إلا ما تطيقه، لها ثواب ما عملت من خير، وعليها وزر ما اكتسبت من شر."
        let aye = AyahEntry(date: now, ayah: ayt, pal: pp, short: Shared.Ayah(day: "", s: 94, a: 5, surah: T("الشرح"), text: "فَإِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرًا"))
        let ie = IbadaEntry(date: now)
        switch parts[0] {
        case "L":
            switch k {
            case "day-small": return fr(170, 170, DaySmall(e: DayEntry(date: now)))
            case "day-row": return fr(364, 170, PrayerRow(at: now, p: pp, hijri: true))
            case "day-callig": return fr(364, 170, DayCallig(e: DayEntry(date: now)))
            case "day-frame": return fr(364, 170, DayFrame(e: DayEntry(date: now)))
            case "day-large": return fr(364, 382, DayLarge(e: DayEntry(date: now)))
            case "day-lock": return AnyView(Frame(w: 170, h: 76, bg: accBg, radius: 12, v: DayRect(e: DayEntry(date: now)).foregroundStyle(.white)))
            case "next": return fr(170, 170, NextSmall(d: d, p: pp))
            case "ram-medium": return fr(364, 170, RamadanMedium(s: Hj.season(now), p: pp, maghrib: nil, at: now))
            case "ram-small-in": return fr(170, 170, RamadanSmall(s: Hj.season(inRam), p: pp, maghrib: nil, at: inRam))
            case "ayah": return fr(364, 170, AyahWidgetView(e: aye))
            case "dhikr": return fr(170, 170, DhikrWidgetView(e: DhikrEntry(date: now, label: T("أذكار الصباح"), text: "سبحان الله وبحمده", count: 100)))
            case "wird": return fr(170, 170, WirdView(e: ie))
            case "ibada": return fr(364, 170, IbadaView(e: ie))
            case "wudu": return fr(170, 170, WuduView(e: ie))
            case "tasbih": return fr(170, 170, TasbihView(e: TasbihEntry(date: now)))
            case "player": return fr(364, 170, NowWidgetView(e: NowEntry(date: now, now: nil)))
            default: return nil
            }
        case "N":
            switch k {
            case "times-small": return fr(170, 170, TimesView(forced: .systemSmall, e: TimesEntry(date: now, pal: pp)))
            case "times-medium": return fr(364, 170, TimesView(forced: .systemMedium, e: TimesEntry(date: now, pal: pp)))
            case "times-large": return fr(364, 382, TimesView(forced: .systemLarge, e: TimesEntry(date: now, pal: pp)))
            case "hijri-medium": return fr(364, 170, HijriView(forced: .systemMedium, e: HijriEntry(date: now, pal: pp)))
            case "hijri-large": return fr(364, 382, HijriView(forced: .systemLarge, e: HijriEntry(date: now, pal: pp)))
            case "imam-small": return fr(170, 170, ImamView(forced: .systemSmall, e: ImamEntry(date: now, pal: pp)))
            case "imam-medium": return fr(364, 170, ImamView(forced: .systemMedium, e: ImamEntry(date: now, pal: pp)))
            case "hp-medium": return fr(364, 170, HPView(forced: .systemMedium, e: HPEntry(date: now, pal: pp)))
            case "hp-large": return fr(364, 382, HPView(forced: .systemLarge, e: HPEntry(date: now, pal: pp)))
            case "tasbih-medium": return fr(364, 170, TasbihView(e: TasbihEntry(date: now, pal: pp), forced: .systemMedium))
            case "dhikr-medium": return fr(364, 170, DhikrWidgetView(e: DhikrEntry(date: now, label: T("أذكار الصباح"), text: "سبحان الله وبحمده، سبحان الله العظيم", count: 100, pal: pp), forced: .systemMedium))
            default: return nil
            }
        case "Z":
            switch k {
            case "prayer-small": return sky(PrayerRing(d: d, p: sp), 170, 170)
            case "prayer-medium": return sky(PrayerBar(d: d, p: sp, at: now), 364, 170)
            case "prayer-large": return fr(364, 382, PrayerSun(d: d, p: pp, at: now))
            case "imam-small": return AnyView(Bare(w: 170, h: 170, bg: pp.bg, v: ImamSmall(at: now, p: pp)))
            case "imam-medium": return AnyView(Bare(w: 364, h: 170, bg: pp.bg, v: ImamWide(at: now, p: pp).padding(14)))
            case "imam-large": return AnyView(Bare(w: 364, h: 382, bg: pp.bg, v: ImamDay(at: now, p: pp).padding(16)))
            case "hp-small": return AnyView(Bare(w: 170, h: 170, bg: pp.bg, v: HPSizes(fam: .systemSmall, p: pp)))
            case "hp-medium": return AnyView(Bare(w: 364, h: 170, bg: pp.bg, v: HPSizes(fam: .systemMedium, p: pp).padding(10)))
            case "hp-large": return AnyView(Bare(w: 364, h: 382, bg: pp.bg, v: HPSizes(fam: .systemLarge, p: pp).padding(12)))
            case "ayah-small": return fr(170, 170, AyahSized(e: aye, large: false))
            case "ayah-large": return fr(364, 382, AyahSized(e: aye, large: true))
            case "wird-small": return fr(170, 170, WirdSized(p: pp, large: false))
            case "wird-large": return fr(364, 382, WirdSized(p: pp, large: true))
            case "hijri-small": return fr(170, 170, HijriSmall(at: now, p: pp))
            case "hijri-medium": return fr(364, 170, HijriWide(at: now, p: pp))
            case "tasbih-small": return fr(170, 170, TasbihBeads(p: pp, word: T("سبحان الله"), n: 21, of: 33))
            case "ram-large": return fr(364, 382, RamadanLarge(at: now, p: pp))
            case "ram-large-in": return fr(364, 382, RamadanLarge(at: inRam, p: pp))
            case "asma-small": return fr(170, 170, AsmaView(e: se, forced: .systemSmall))
            case "asma-medium": return fr(364, 170, AsmaView(e: se, forced: .systemMedium))
            case "friday-small": return AnyView(Bare(w: 170, h: 170, bg: ZStack { photo("wp-dome"); FridayShade(small: true) }, v: FridayView(e: se, forced: .systemSmall)))
            case "friday-medium": return AnyView(Bare(w: 364, h: 170, bg: ZStack { photo("wp-dome"); FridayShade(small: false) }, v: FridayView(e: se, forced: .systemMedium)))
            case "live-small": return AnyView(Bare(w: 170, h: 170, bg: photoBg("wp-mataf"), v: LiveView(e: se, forced: .systemSmall)))
            case "live-medium": return AnyView(Bare(w: 364, h: 170, bg: photoBg("wp-mataf"), v: LiveView(e: se, forced: .systemMedium)))
            default: return nil
            }
        default: return nil
        }
    }
}
