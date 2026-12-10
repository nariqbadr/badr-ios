import SwiftUI
import WidgetKit

/// Tests only (never shipped): draws the widgets' views to pictures, so they can be seen without a home screen.
@main
struct WPrevApp: App {
    var body: some Scene { WindowGroup { Shots() } }
}

private struct Frame<V: View>: View {
    let w: CGFloat, h: CGFloat, bg: Color, radius: CGFloat; let v: V
    var body: some View {
        v.padding(radius > 20 ? 16 : 6).frame(width: w, height: h).background(bg).clipShape(RoundedRectangle(cornerRadius: radius))
            .environment(\.layoutDirection, WL.dir)
    }
}

/// a widget drawn edge to edge (photos), with what WidgetKit would put behind it
private struct Bare<V: View, B: View>: View {
    let w: CGFloat, h: CGFloat; let bg: B; let v: V
    var body: some View {
        ZStack { bg; v }.frame(width: w, height: h).clipShape(RoundedRectangle(cornerRadius: 22)).environment(\.layoutDirection, WL.dir)
    }
}
private func photo(_ n: String) -> some View {
    Color.clear.overlay { if let p = Bundle.main.path(forResource: n, ofType: "jpg"), let im = UIImage(contentsOfFile: p) { Image(uiImage: im).resizable().scaledToFill() } }.clipped()
}
private func photoBg(_ n: String, small: Bool = true) -> some View {
    ZStack {
        Color.clear.overlay { if let p = Bundle.main.path(forResource: n, ofType: "jpg"), let im = UIImage(contentsOfFile: p) { Image(uiImage: im).resizable().scaledToFill() } }.clipped()
        LinearGradient(colors: [.black.opacity(0.15), .clear, .black.opacity(0.8)], startPoint: .top, endPoint: .bottom)
    }
}

struct Shots: View {
    @State private var done = false
    var body: some View {
        Text(done ? "done" : "drawing").task { await draw(); done = true }
    }
    @MainActor private func draw() async {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let p = WPal.current
        let now = Date()
        // a day in Ramadan and one at Eid, to see those faces too
        let inRam = Hj.cal.date(from: DateComponents(year: 1448, month: 9, day: 12)) ?? now
        let inEid = Hj.cal.date(from: DateComponents(year: 1448, month: 10, day: 1)) ?? now
        func save<V: View>(_ name: String, _ v: V) {
            let r = ImageRenderer(content: v); r.scale = 3
            if let img = r.uiImage, let d = img.pngData() { try? d.write(to: dir.appendingPathComponent(name + ".png")) }
        }
        let accBg = Color(white: 0.15)
        save("ram-small", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: RamadanSmall(s: Hj.season(now), p: p, maghrib: nil, at: now)))
        save("ram-medium", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: RamadanMedium(s: Hj.season(now), p: p, maghrib: nil, at: now)))
        save("ram-small-in", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: RamadanSmall(s: Hj.season(inRam), p: p, maghrib: nil, at: inRam)))
        save("ram-medium-in", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: RamadanMedium(s: Hj.season(inRam), p: p, maghrib: nil, at: inRam)))
        save("ram-medium-eid", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: RamadanMedium(s: Hj.season(inEid), p: p, maghrib: nil, at: inEid)))
        save("ram-large", Frame(w: 364, h: 382, bg: p.bg, radius: 22, v: RamadanLarge(at: now, p: p)))
        save("ram-large-in", Frame(w: 364, h: 382, bg: p.bg, radius: 22, v: RamadanLarge(at: inRam, p: p)))
        save("day-lock", Frame(w: 170, h: 76, bg: accBg, radius: 12, v: DayRect(e: DayEntry(date: now)).foregroundStyle(.white)))
        save("ram-lock", Frame(w: 170, h: 76, bg: accBg, radius: 12, v: RamadanView(e: RamadanEntry(date: now)).foregroundStyle(.white)))
        save("day-small", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: DaySmall(e: DayEntry(date: now))))
        save("day-large", Frame(w: 364, h: 382, bg: p.bg, radius: 22, v: DayLarge(e: DayEntry(date: now))))
        // every widget in four languages (the app's words for them, as WidgetBridge.lang shares them), with sample times
        let ws: [String] = (try? JSONSerialization.jsonObject(with: Data(contentsOf: Bundle.main.url(forResource: "wkeys", withExtension: "json")!))) as? [String] ?? []
        for lg in ["ar", "en", "fr", "ur"] {
            var tb: [String: String] = [:]
            if lg != "ar", let u = Bundle.main.url(forResource: lg, withExtension: "json"), let d = try? Data(contentsOf: u), let j = try? JSONSerialization.jsonObject(with: d) as? [String: String] {
                for k in ws { tb[k] = j[k] ?? k }; tb["الشرح"] = j["surah:الشرح"] ?? tb["الشرح"]
            }
            func n(_ k: String) -> String { tb[k] ?? (lg == "ar" ? k : (try? JSONSerialization.jsonObject(with: Data(contentsOf: Bundle.main.url(forResource: lg, withExtension: "json")!)) as? [String: String])?[k] ?? k) }
            Shared.d.set(lg, forKey: "w_lang"); Shared.d.set(tb, forKey: "w_tr")
            // the day's times: the next prayer an hour ahead
            let base = Calendar.current.startOfDay(for: now)
            let times: [(String, Double)] = [("fajr", 4.5), ("sunrise", 6), ("dhuhr", 12), ("asr", 15.2), ("maghrib", 17.6), ("isha", 19)]
            var pr: [Shared.Prayer] = []
            for dd in 0..<2 { for (k, h) in times { pr.append(Shared.Prayer(key: k, name: n(["fajr": "الفجر", "sunrise": "الشروق", "dhuhr": "الظهر", "asr": "العصر", "maghrib": "المغرب", "isha": "العشاء"][k]!), at: base.addingTimeInterval(Double(dd) * 86400 + h * 3600).timeIntervalSince1970, iq: base.addingTimeInterval(Double(dd) * 86400 + h * 3600 + 1200).timeIntervalSince1970)) } }
            if let x = try? JSONEncoder().encode(pr) { Shared.d.set(x, forKey: "w_prayers") }
            Shared.d.set(lg == "ar" ? "القاهرة، مصر" : "Cairo", forKey: "w_place")
            if let x = try? JSONEncoder().encode(Shared.Wird(on: true, from: 1, to: 5, surah: lg == "ar" ? "سورة الفاتحة" : (lg == "en" ? "Surah Al-Fatihah" : n("سورة الفاتحة")), percent: 12, khatmas: 1, done: false)) { Shared.d.set(x, forKey: "w_wird") }
            let ay = Shared.Ayah(day: "", s: 94, a: 5, surah: T("سورة {0}", T("الشرح")), text: "فَإِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرًا")
            let ie = IbadaEntry(date: now)
            save("L-\(lg)-day-small", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: DaySmall(e: DayEntry(date: now))))
            save("L-\(lg)-day-row", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: PrayerRow(at: now, p: p, hijri: true)))
            save("L-\(lg)-day-callig", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: DayCallig(e: DayEntry(date: now))))
            save("L-\(lg)-day-frame", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: DayFrame(e: DayEntry(date: now))))
            save("L-\(lg)-day-large", Frame(w: 364, h: 382, bg: p.bg, radius: 22, v: DayLarge(e: DayEntry(date: now))))
            save("L-\(lg)-day-lock", Frame(w: 170, h: 76, bg: accBg, radius: 12, v: DayRect(e: DayEntry(date: now)).foregroundStyle(.white)))
            save("L-\(lg)-next", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: NextSmall(d: PDay(now), p: p)))
            save("L-\(lg)-ram-medium", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: RamadanMedium(s: Hj.season(now), p: p, maghrib: nil, at: now)))
            save("L-\(lg)-ram-small-in", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: RamadanSmall(s: Hj.season(inRam), p: p, maghrib: nil, at: inRam)))
            save("L-\(lg)-ayah", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: AyahWidgetView(e: AyahEntry(date: now, ayah: ay))))
            save("L-\(lg)-dhikr", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: DhikrWidgetView(e: DhikrEntry(date: now, label: T("أذكار الصباح"), text: "سبحان الله وبحمده", count: 100))))
            save("L-\(lg)-wird", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: WirdView(e: ie)))
            save("L-\(lg)-ibada", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: IbadaView(e: ie)))
            save("L-\(lg)-wudu", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: WuduView(e: ie)))
            save("L-\(lg)-tasbih", Frame(w: 170, h: 170, bg: p.bg, radius: 22, v: TasbihView(e: TasbihEntry(date: now))))
            save("L-\(lg)-player", Frame(w: 364, h: 170, bg: p.bg, radius: 22, v: NowWidgetView(e: NowEntry(date: now, now: nil))))
        }
        // the prayer widget on its sky (2.10.190): a few pictures, the weather in the corner, Arabic
        Shared.d.set("ar", forKey: "w_lang"); Shared.d.set([String: String](), forKey: "w_tr")
        for (k, code) in [("dawn", 0), ("day_clear", 1), ("day_cloudy", 3), ("sunset", 0), ("night_clear", 0), ("rain", 63)] {
            if let x = try? JSONEncoder().encode(SkyPick.Wx(code: code, t: 18, feel: 17, hi: 23, lo: 12, at: Date().timeIntervalSince1970)) { Shared.d.set(x, forKey: "w_wx") }
            let sp = WSky.pal(k)
            func sky<V: View>(_ v: V, _ w: CGFloat, _ h: CGFloat) -> some View {
                ZStack { SkyPhotoView(key: k, moonDay: 22, small: true, moonAt: w < 200 ? CGPoint(x: 0.12, y: 0.5) : CGPoint(x: 0.5, y: 0.45), moonR: w < 200 ? 0.06 : 0.035); LinearGradient(colors: [.black.opacity(0.28), .black.opacity(0.08), .black.opacity(0.32)], startPoint: .top, endPoint: .bottom); v.padding(16) }
                    .frame(width: w, height: h).clipShape(RoundedRectangle(cornerRadius: 22)).environment(\.layoutDirection, WL.dir)
            }
            save("S-\(k)-small", sky(NextSmall(d: PDay(now), p: sp).overlay(alignment: .topTrailing) { WxCorner(at: now).offset(x: 4, y: -4) }.shadow(color: .black.opacity(0.4), radius: 3), 170, 170))
            save("S-\(k)-medium", sky(PrayerRow(at: now, p: sp, hijri: true).overlay(alignment: .top) { WxCorner(at: now).offset(y: 2) }.shadow(color: .black.opacity(0.4), radius: 3), 364, 170))
        }
        // 7 Dec: the new widgets and the new sizes, in Arabic, in two themes (the app's «الويدجت» shows these pictures)
        Shared.d.set("ar", forKey: "w_lang"); Shared.d.set([String: String](), forKey: "w_tr")
        do {
            let base = Calendar.current.startOfDay(for: now)
            let times: [(String, String, Double)] = [("fajr", "الفجر", 4.9), ("sunrise", "الشروق", 6.4), ("dhuhr", "الظهر", 11.7), ("asr", "العصر", 14.75), ("maghrib", "المغرب", 17.1), ("isha", "العشاء", 18.4)]
            var pr: [Shared.Prayer] = []
            for dd in 0..<2 { for (k, n, h) in times { let t = base.addingTimeInterval(Double(dd) * 86400 + h * 3600).timeIntervalSince1970; pr.append(Shared.Prayer(key: k, name: n, at: t, iq: t + 1200)) } }
            if let x = try? JSONEncoder().encode(pr) { Shared.d.set(x, forKey: "w_prayers") }
            Shared.d.set("القاهرة، مصر", forKey: "w_place")
            let at = now.addingTimeInterval(3600).timeIntervalSince1970
            let hs = [HaramSlot(m: "mk", key: "maghrib", name: "المغرب", at: at, iq: at + 600, end: at + 1140, imam: "الشيخ د. الوليد الشمسان", nick: "شمس الحرم", id: "x1", clock: "٥:٤٢ م"),
                      HaramSlot(m: "md", key: "maghrib", name: "المغرب", at: at + 600, iq: at + 1200, end: at + 1700, imam: "الشيخ عبدالله القرافي", nick: "", id: "x2", clock: "٥:٥٢ م")]
            if let x = try? JSONEncoder().encode(hs) { Shared.d.set(x, forKey: "w_haram") }
            let hp = [HPItem(id: "a", title: "الفجر من المسجد النبوي من سورة القصص", sub: "محمد برهجي · ٩ س"), HPItem(id: "b", title: "المغرب من المسجد الحرام من سورتي الطارق والفيل", sub: "عبدالرحمن السديس · ١٠ س"),
                      HPItem(id: "c", title: "العشاء من المسجد الحرام", sub: "ماهر المعيقلي · ١ ي"), HPItem(id: "d", title: "العشاء من المسجد النبوي", sub: "عبدالله البعيجان · ١ ي")]
            if let x = try? JSONEncoder().encode(hp) { Shared.d.set(x, forKey: "w_hp") }; Shared.d.set(17, forKey: "w_hpCount")
            // the thumbnails: the photos of the designs stand in for the videos' pictures
            for (i, n) in ["wp-madnight", "wp-haramn", "wp-mataf", "wp-dome"].enumerated() {
                if let p = Bundle.main.path(forResource: n, ofType: "jpg"), let im = UIImage(contentsOfFile: p) {
                    let r = UIGraphicsImageRenderer(size: CGSize(width: 320, height: 180)).image { _ in
                        let s = max(320 / im.size.width, 180 / im.size.height)
                        im.draw(in: CGRect(x: (320 - im.size.width * s) / 2, y: (180 - im.size.height * s) / 2, width: im.size.width * s, height: im.size.height * s))
                    }
                    Shared.d.set(r.jpegData(compressionQuality: 0.8), forKey: "w_hpimg_\(i)")
                }
            }
            let pals = (Shared.read("w_pals", [Shared.PalOpt].self) ?? [])
            for (tk, pp) in [("app", WPal.current)] + ["silver"].compactMap({ k in pals.first { $0.key == k }.map { _ in (k, WPal.of(k)) } }) {
                save("N-\(tk)-times-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: TimesView(forced: .systemSmall, e: TimesEntry(date: now, pal: pp))))
                save("N-\(tk)-times-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: TimesView(forced: .systemMedium, e: TimesEntry(date: now, pal: pp))))
                save("N-\(tk)-times-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: TimesView(forced: .systemLarge, e: TimesEntry(date: now, pal: pp))))
                save("N-\(tk)-hijri-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: HijriView(forced: .systemMedium, e: HijriEntry(date: now, pal: pp))))
                save("N-\(tk)-hijri-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: HijriView(forced: .systemLarge, e: HijriEntry(date: now, pal: pp))))
                save("N-\(tk)-imam-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: ImamView(forced: .systemSmall, e: ImamEntry(date: now, pal: pp))))
                save("N-\(tk)-imam-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: ImamView(forced: .systemMedium, e: ImamEntry(date: now, pal: pp))))
                save("N-\(tk)-hp-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: HPView(forced: .systemMedium, e: HPEntry(date: now, pal: pp))))
                save("N-\(tk)-hp-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: HPView(forced: .systemLarge, e: HPEntry(date: now, pal: pp))))
                save("N-\(tk)-tasbih-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: TasbihView(e: TasbihEntry(date: now, pal: pp), forced: .systemMedium)))
                save("N-\(tk)-dhikr-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: DhikrWidgetView(e: DhikrEntry(date: now, label: T("أذكار الصباح"), text: "أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير", count: 1, pal: pp), forced: .systemLarge)))
                // 8 Dec: each widget's three sizes
                let d = PDay(now), sp = WSky.pal(WSky.key(now))
                func sky<V: View>(_ v: V, _ w: CGFloat, _ h: CGFloat) -> some View {
                    ZStack { SkyPhotoView(key: WSky.key(now), moonDay: 22, small: true, moonAt: CGPoint(x: 0.5, y: 0.45), moonR: 0.035); LinearGradient(colors: [.black.opacity(0.28), .black.opacity(0.08), .black.opacity(0.32)], startPoint: .top, endPoint: .bottom); v.padding(16) }
                        .frame(width: w, height: h).clipShape(RoundedRectangle(cornerRadius: 22)).environment(\.layoutDirection, WL.dir)
                }
                save("Z-\(tk)-prayer-small", sky(PrayerRing(d: d, p: sp), 170, 170))
                save("Z-\(tk)-prayer-medium", sky(PrayerBar(d: d, p: sp, at: now), 364, 170))
                save("Z-\(tk)-prayer-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: PrayerSun(d: d, p: pp, at: now)))
                save("Z-\(tk)-imam-small", Bare(w: 170, h: 170, bg: pp.bg, v: ImamSmall(at: now, p: pp)))
                save("Z-\(tk)-imam-medium", Bare(w: 364, h: 170, bg: pp.bg, v: ImamWide(at: now, p: pp).padding(14)))
                save("Z-\(tk)-imam-large", Bare(w: 364, h: 382, bg: pp.bg, v: ImamDay(at: now, p: pp).padding(16)))
                save("Z-\(tk)-hp-small", Bare(w: 170, h: 170, bg: pp.bg, v: HPSizes(fam: .systemSmall, p: pp)))
                save("Z-\(tk)-hp-medium", Bare(w: 364, h: 170, bg: pp.bg, v: HPSizes(fam: .systemMedium, p: pp).padding(10)))
                save("Z-\(tk)-hp-large", Bare(w: 364, h: 382, bg: pp.bg, v: HPSizes(fam: .systemLarge, p: pp).padding(12)))
                var ayt = Shared.Ayah(day: "", s: 2, a: 286, surah: "سورة البقرة", text: "لَا يُكَلِّفُ ٱللَّهُ نَفۡسًا إِلَّا وُسۡعَهَاۚ لَهَا مَا كَسَبَتۡ وَعَلَيۡهَا مَا ٱكۡتَسَبَتۡۗ")
                ayt.tf = "لا يكلف الله نفسًا إلا ما تطيقه، لها ثواب ما عملت من خير، وعليها وزر ما اكتسبت من شر."
                let aye = AyahEntry(date: now, ayah: ayt, pal: pp, short: Shared.Ayah(day: "", s: 94, a: 5, surah: "الشرح", text: "فَإِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرًا"))
                save("Z-\(tk)-ayah-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: AyahSized(e: aye, large: false)))
                save("Z-\(tk)-ayah-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: AyahSized(e: aye, large: true)))
                save("Z-\(tk)-wird-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: WirdSized(p: pp, large: false)))
                save("Z-\(tk)-wird-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: WirdSized(p: pp, large: true)))
                save("Z-\(tk)-hijri-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: HijriSmall(at: now, p: pp)))
                save("Z-\(tk)-hijri-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: HijriWide(at: now, p: pp)))
                save("Z-\(tk)-tasbih-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: TasbihBeads(p: pp, word: "سبحان الله", n: 21, of: 33)))
                save("Z-\(tk)-ram-large", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: RamadanLarge(at: now, p: pp)))
                save("Z-\(tk)-ram-large-in", Frame(w: 364, h: 382, bg: pp.bg, radius: 22, v: RamadanLarge(at: inRam, p: pp)))
                let se = SimpleEntry(date: now, pal: pp)
                save("Z-\(tk)-asma-small", Frame(w: 170, h: 170, bg: pp.bg, radius: 22, v: AsmaView(e: se, forced: .systemSmall)))
                save("Z-\(tk)-asma-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: AsmaView(e: se, forced: .systemMedium)))
                save("Z-\(tk)-friday-small", Bare(w: 170, h: 170, bg: ZStack { photo("wp-dome"); FridayShade(small: true) }, v: FridayView(e: se, forced: .systemSmall)))
                save("Z-\(tk)-friday-medium", Bare(w: 364, h: 170, bg: ZStack { photo("wp-dome"); FridayShade(small: false) }, v: FridayView(e: se, forced: .systemMedium)))
                save("Z-\(tk)-live-small", Bare(w: 170, h: 170, bg: photoBg("wp-mataf"), v: LiveView(e: se, forced: .systemSmall)))
                save("Z-\(tk)-live-medium", Bare(w: 364, h: 170, bg: photoBg("wp-mataf"), v: LiveView(e: se, forced: .systemMedium)))
                save("N-\(tk)-dhikr-medium", Frame(w: 364, h: 170, bg: pp.bg, radius: 22, v: DhikrWidgetView(e: DhikrEntry(date: now, label: T("أذكار الصباح"), text: "سبحان الله وبحمده، سبحان الله العظيم", count: 100, pal: pp), forced: .systemMedium)))
            }
        }
        // «الويدجت الخاص»: every ready design in its three sizes, and two of one's own (a plain colour, a ready photo with other choices)
        do {
            let data = WDData.load(now, t: { T($0) })
            let own = [WDesign(id: "u1", name: "حبر", bg: "ink", show: "times", accent: "D9B26A", dim: 0.85, frame: true, font: "plex", ink: "101A2A", mine: true),
                       WDesign(id: "u2", name: "ليل", bg: "clockn", show: "ayah", accent: "FFFFFF", dim: 1, frame: false, font: "amiri", mine: true)]
            for x in WDStore.ready + own { for sz in WDSize.allCases { save("C-\(x.id)-\(sz.rawValue)", WDPreview(x: x, size: sz, data: data)) } }
        }
        try? "ok".write(to: dir.appendingPathComponent("done.txt"), atomically: true, encoding: .utf8)
    }
}
