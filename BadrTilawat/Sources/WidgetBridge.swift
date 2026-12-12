import Foundation
import WidgetKit
import UIKit
import SwiftUI

/// Shares with the home-screen widgets (App Group): the prayer times ahead, the ayahs of the coming days, what is playing, the theme.
@MainActor
enum WidgetBridge {
    static let group = "group.com.bawazirquran.app"
    private static var d: UserDefaults? { UserDefaults(suiteName: group) }
    private struct Prayer: Codable { let key: String; let name: String; let at: Double; var iq: Double? = nil }
    private struct WirdW: Codable { let on: Bool; let from: Int; let to: Int; let surah: String; let percent: Int; let khatmas: Int; let done: Bool }
    private struct Ayah: Codable { let day: String; let s: Int; let a: Int; let surah: String; let text: String; var tf: String? = nil }
    private struct Now: Codable { let title: String; let sub: String; let playing: Bool; let art: String }
    private struct Pal: Codable { let bg: String, surface: String, text: String, muted: String, gold: String, onGold: String; let dark: Bool }
    private struct PalOpt: Codable { let key: String; let name: String; let pal: Pal }
    private struct TrackOpt: Codable { let id: String; let title: String; let sub: String }
    private static func put<T: Encodable>(_ k: String, _ v: T) { if let x = try? JSONEncoder().encode(v) { d?.set(x, forKey: k) } }

    /// everything (when the app opens)
    /// the daily wird, for its widget
    static func wird() {
        let (f, t) = Wird.range
        put("w_wird", WirdW(on: Wird.on, from: f, to: t, surah: tr("سورة {0}", Quran.surahs[Wird.surahOfPage(f) - 1]), percent: Wird.percent, khatmas: Wird.khatmas, done: Wird.doneToday))
        WidgetCenter.shared.reloadTimelines(ofKind: "wird")
    }
    /// the widgets' words in the app's language (the widgets ask with T("…"); a word missing here stays in Arabic):
    /// the language's code and each word's translation, shared through the App Group
    static let words: [String] = [
        "(أيام)",
        "(اليوم {0} من الشهر)",
        "(اليوم من الشهر)",
        "(يوم)",
        "{0} أيام",
        "{0} مرات",
        "{0} هـ",
        "{0} يومًا",
        "آية اليوم",
        "آية تتغير كل يوم، والمس لتسمعها في التطبيق",
        "أذكار الصباح",
        "أذكار الصباح والمساء والنوم حسب الوقت",
        "أذكار المساء",
        "أذكار النوم",
        "إطار المصحف",
        "ابدأ وردك اليومي",
        "اسم اليوم بالخط مع التاريخ الهجري، ومواقيت الصلاة",
        "افتح التطبيق مرة لتظهر آية اليوم",
        "افتح التطبيق مرة لتظهر المواقيت",
        "الأذكار",
        "الإفطار",
        "الإقامة {0}",
        "التاريخ الهجري في إطار مزدوج، ومواقيت الصلاة والعدّ التنازلي",
        "التاريخ الهجري ومواقيت الصلاة والعدّ التنازلي — صغير ومتوسط وكبير، وعلى شاشة القفل",
        "التاريخ ومواقيت الصلاة",
        "التلاوة الحالية",
        "التلاوة الحالية أو التي تختارها — المس لتشغيلها",
        "الثلث الأخير",
        "الختمات {0}",
        "الختمة {0}٪",
        "السنن",
        "الشرح",
        "الشيخ خالد بن سالم باوزير",
        "الصلاة القادمة",
        "الصلاة القادمة والعدّ التنازلي — وعلى شاشة القفل",
        "الضحى",
        "الظهر",
        "العشاء",
        "العصر",
        "الفجر",
        "المتبقي",
        "المس الأداة عند الوضوء، ومرة أخرى إذا انتقض",
        "المس الأداة لتسبّح: سبحان الله، الحمد لله، الله أكبر",
        "المس لتختار مقدار الورد وموعد التذكير",
        "المس لفتح التلاوات",
        "المشغّل",
        "المغرب",
        "الوتر",
        "الورد",
        "الورد اليومي",
        "اليوم",
        "اليوم {0}",
        "اليوم {0} من رمضان",
        "اليوم {0} من شوال",
        "اليوم بالخط ومواقيت الصلاة",
        "بعد {0}",
        "تقبّل الله منا ومنكم", "ساعة · دقيقة · ثانية", "الإفطار بعد", "يبدأ بعد", "من رمضان",
        "تلاوة من سورة الكهف",
        "رمضان",
        "رمضان بعد",
        "رمضان بعد {0}",
        "رمضان كريم",
        "سورة {0}",
        "شهر القرآن",
        "صفحة {0}",
        "صفحة {0} – {1}",
        "عبادات اليوم",
        "عدّاد التسبيح",
        "على وضوء",
        "علّم على صلواتك وأذكارك ووردك من الأداة نفسها — تبدأ من جديد كل يوم",
        "عيد",
        "عيد الفطر",
        "عيد مبارك",
        "قيام الليل",
        "كم يومًا بقي على رمضان، وفي رمضان: اليوم والوقت المتبقي للإفطار",
        "لا يوجد تشغيل الآن",
        "لستَ على وضوء",
        "لون التطبيق",
        "ما يعمل الآن في التطبيق",
        "مبارك",
        "متابعة الوضوء",
        "متبقٍ",
        "مرة واحدة",
        "من {0} · اليوم {1}",
        "منتصف الليل",
        "منذ {0}",
        "مواقيت الصلاة",
        "ورد اليوم من المصحف ونسبة الختمة",
        "وردك اليوم",
        "يوم واحد",
        "يومان",
        "١ رمضان {0}",
        // 7 Dec: the new widgets and «الويدجت الخاص»
        "الويدجت الخاص",
        "تصاميم على صور حقيقية للحرمين، أو تصميمك أنت من التطبيق — اختره من «تعديل الأداة»",
        "برج الساعة",
        "القبة الخضراء",
        "ليل المدينة",
        "أروقة النبوي",
        "المطاف",
        "الحرم ليلًا",
        "{0} بعد",
        "الصلاة",
        "سورة الرعد",
        "مواقيت الصلاة بألوان المظهر",
        "المواقيت مكتوبة بخط واضح والصلاة القادمة والعدّ التنازلي، بألوان المظهر الذي تختاره",
        "من يؤم الآن",
        "إمام الصلاة الحالية أو القادمة في المسجد الحرام والمسجد النبوي، بصورته",
        "أحدث صلوات الحرمين",
        "آخر ما سُجّل من صلوات المسجد الحرام والمسجد النبوي — المس لتشاهد",
        "التقويم الهجري",
        "الشهر الهجري كاملًا واليوم فيه، مع الأيام البيض وما يقترب من المناسبات",
        "الأيام البيض",
        "الأيام البيض بعد {0}",
        "{0} بعد {1}",
        "يؤم الآن",
        "المس للتسبيح",
        "افتح التطبيق مرة لتظهر الصلوات",
        // the weather on the prayer widget
        "صافٍ", "غائم جزئيًا", "غائم", "ضباب", "رذاذ", "أمطار خفيفة", "أمطار", "أمطار غزيرة", "ثلوج", "عاصفة رعدية",
        // 8 Dec: the three sizes and the new widgets
        "{0} أسابيع", "{0} من ٩٩", "{0}٪", "أئمة اليوم", "أتممت ورد اليوم", "أكثروا من الصلاة على النبي ﷺ", "أيام", "اسم اليوم", "اسم من أسماء الله الحسنى كل يوم ومعناه", "اقرأ ورد اليوم", "الأذان", "الإقامة", "البث المباشر", "البث المباشر من المسجد الحرام أو المسجد النبوي — المس لتشاهد", "التالي", "التفسير الميسر", "الجمعة", "الحرم المكي", "الختمة", "الختمة {0}", "الشروق", "المس لتسمعها في التطبيق", "المسجد الحرام", "المسجد النبوي", "بعد {0} {1}", "ساعة الاستجابة قبل المغرب · {0}", "سورة الكهف", "سورة الكهف وساعة الاستجابة", "سورة الكهف وساعة الاستجابة يوم الجمعة، وكم بقي عليها", "غدًا", "لم يُعلن الإمام بعد", "ليلة الجمعة", "مباشر", "من {0}", "من أسماء الله الحسنى", "من الختمة", "نور ما بين الجمعتين", "و", "وردك: الجزء {0}", "يؤم الآن · {0}", "يوم", "يوم الجمعة", "يومًا", "الجزء {0}"
    ]
    static func lang() {
        var t: [String: String] = [:]
        for k in words { t[k] = L.t(k) }
        // a surah's own name (Al-Fajr, Al-Asr — not the prayers of the same names)
        t["الشرح"] = L.table["surah:الشرح"] ?? L.t("الشرح")
        // «اسم اليوم»: the meanings, by the phone's translator (as the recitations' titles); the widget shows the Arabic until they arrive
        if !L.ar { for (_, m) in AsmaData.all { let v = AutoTr.shared.t(m); if v != m { t[m] = v } } }
        d?.set(L.code, forKey: "w_lang"); d?.set(t, forKey: "w_tr")
    }
    static func refreshAll() {
        lang(); prayers(); theme(); now(); tracks(); wird(); haram()
        Task.detached(priority: .utility) {
            MushafData.load()
            await MainActor.run { ayahs(); WidgetCenter.shared.reloadAllTimelines() }
        }
    }
    static func prayers() {
        let p = Prayers.shared, cal = Calendar.current
        var out: [Prayer] = []
        for k in 0..<3 { if let day = cal.date(byAdding: .day, value: k, to: Date()) {
            for x in p.forDay(day) { out.append(Prayer(key: x.key, name: x.key == "dhuhr" && cal.component(.weekday, from: x.time) == 6 ? tr("الجمعة") : x.name, at: x.time.timeIntervalSince1970, iq: p.iqamaAt(x)?.timeIntervalSince1970)) }
        } }
        put("w_prayers", out); d?.set(p.place, forKey: "w_place")
        for k in ["prayer", "day", "dayCallig", "dayFrame", "ramadan"] { WidgetCenter.shared.reloadTimelines(ofKind: k) }
    }
    /// the ayah of each of the next 7 days (the same one «آية اليوم» shows)
    static func ayahs() {
        guard MushafData.loaded else { return }
        let cal = Calendar.current, f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        let out: [Ayah] = (0..<7).compactMap { k in
            guard let day = cal.date(byAdding: .day, value: k, to: Date()) else { return nil }
            let (s, a) = cal.component(.weekday, from: day) == 6 ? (33, 56) : Quran.daily(Int64(cal.ordinality(of: .day, in: .era, for: day) ?? 1))
            return Ayah(day: f.string(from: day), s: s, a: a, surah: tr("سورة {0}", Quran.surahs[s - 1]), text: MushafData.text(MushafData.gid(s, a)))
        }
        put("w_ayahs", out)
        // the large widget shows the muyassar tafsir under the ayah (Arabic only), fetched once a day and kept
        if L.code == "ar" {
            Task { @MainActor in
                var withTf = out, got = false
                for i in withTf.indices {
                    let k = "w_tf_\(withTf[i].s):\(withTf[i].a)"
                    if let c = d?.string(forKey: k) { withTf[i].tf = c; got = true; continue }
                    if i > 1 { continue }
                    if let t = await Repo.shared.tafsir(withTf[i].s)[withTf[i].a], !t.isEmpty { d?.set(t, forKey: k); withTf[i].tf = t; got = true }
                }
                if got { put("w_ayahs", withTf); WidgetCenter.shared.reloadTimelines(ofKind: "ayah") }
            }
        }
        // short ones for the lock screen (a few words between the ornate brackets)
        let short: [Ayah] = (0..<7).compactMap { k in
            guard let day = cal.date(byAdding: .day, value: k, to: Date()) else { return nil }
            var seed = Int64(cal.ordinality(of: .day, in: .era, for: day) ?? 1) * 31 + 7
            for _ in 0..<60 {
                let (s, a) = Quran.daily(seed); let t = MushafData.text(MushafData.gid(s, a))
                if (10...58).contains(t.count) { return Ayah(day: f.string(from: day), s: s, a: a, surah: Quran.surahs[s - 1], text: t) }
                seed += 101
            }
            return nil
        }
        put("w_short", short)
        WidgetCenter.shared.reloadTimelines(ofKind: "ayah")
    }
    /// the theme's colours for the widgets, without reloading them (the «الويدجت» page draws them right after a change)
    static func writePal() {
        let p = Themes.get(Store.shared.theme)
        func hex(_ c: Color) -> String { var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0; UIColor(c).getRed(&r, green: &g, blue: &b, alpha: &a); return String(format: "%02X%02X%02X%02X", Int(a * 255), Int(r * 255), Int(g * 255), Int(b * 255)) }
        put("w_pal", Pal(bg: hex(p.bg), surface: hex(p.surface), text: hex(p.text), muted: hex(p.muted), gold: hex(p.gold), onGold: hex(p.onGold), dark: p.dark))
    }
    static func theme() {
        let p = Themes.get(Store.shared.theme)
        func hex(_ c: Color) -> String { var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0; UIColor(c).getRed(&r, green: &g, blue: &b, alpha: &a); return String(format: "%02X%02X%02X%02X", Int(a * 255), Int(r * 255), Int(g * 255), Int(b * 255)) }
        func pal(_ p: Palette) -> Pal { Pal(bg: hex(p.bg), surface: hex(p.surface), text: hex(p.text), muted: hex(p.muted), gold: hex(p.gold), onGold: hex(p.onGold), dark: p.dark) }
        put("w_pal", pal(p))
        // every palette, so each widget can be given its own colour
        put("w_pals", Themes.all.map { PalOpt(key: $0.key, name: tr($0.name), pal: pal($0)) })
        WidgetCenter.shared.reloadAllTimelines()
    }
    /// the recitations to choose from in the player widget (audio ones, as the site lists them)
    static func tracks() {
        guard let d = Repo.shared.data else { return }
        put("w_tracks", d.recitations.filter { !$0.isVideo }.prefix(400).map { TrackOpt(id: $0.id, title: titleL($0), sub: nm(Repo.shared.reciter($0.reciterId)?.name)) })
    }
    // 7 Dec: «من يؤم الآن» and «أحدث صلوات الحرمين»
    private struct HaramSlot: Codable { let m: String; let key: String; let name: String; let at: Double; let iq: Double; let end: Double; let imam: String; let nick: String; let id: String; let clock: String }
    private struct HPItem: Codable { let id: String; let title: String; let sub: String }
    private static var sentPics = Set<String>()
    /// each mosque's prayers of today and tomorrow (Makkah's clock) with their imams and photos; the latest prayers of the
    /// Two Holy Mosques with their pictures
    static func haram() {
        var out: [HaramSlot] = []
        var faces: [(String, String)] = []
        for m in ["mk", "md"] {
            for off in 0...1 {
                guard let day = Haram.ksaCal.date(byAdding: .day, value: off, to: Date()) else { continue }
                let t = Haram.times(m, day), sl = Haram.slots(m, day), fri = Haram.ksaCal.component(.weekday, from: day) == 6
                for p in Haram.prayerKeys {
                    guard let at = t[p] else { continue }
                    let jum = fri && p == "dhuhr", k = jum ? "jumuah" : p
                    let iq = at.addingTimeInterval(TimeInterval((jum ? Haram.khutbahMin : Haram.iqamaMin(m, p)) * 60))
                    let end = iq.addingTimeInterval(TimeInterval(Haram.prayMin(m, p) * 60))
                    let who = Haram.person(sl?[k]?.imam ?? sl?[p]?.imam)
                    if let who, !who.photo.isEmpty { faces.append((who.id, who.photo)) }
                    out.append(HaramSlot(m: m, key: k, name: jum ? tr("الجمعة") : Haram.prayerName(p), at: at.timeIntervalSince1970, iq: iq.timeIntervalSince1970, end: end.timeIntervalSince1970,
                                         imam: who?.name ?? "", nick: who?.nick ?? "", id: who?.id ?? "", clock: Haram.clock(at)))
                }
            }
        }
        put("w_haram", out)
        // the imams' names (and their photos, below) for the widget to put in the one the recorder heard leading
        let ppl = Haram.people()
        d?.set(Dictionary(ppl.map { ($0.id, [$0.name, $0.nick]) }, uniquingKeysWith: { a, _ in a }), forKey: "w_people")
        for p in ppl where !p.photo.isEmpty { faces.append((p.id, p.photo)) }
        d?.set(Dictionary(Haram.ledNow.map { k, v in (k, v) }, uniquingKeysWith: { a, _ in a }), forKey: "w_led")
        d?.set(Haram.chosen, forKey: "w_liveMosque")
        if let data = Repo.shared.data {
            let l = data.recitations.filter { $0.isHaramPrayer && $0.isVideo }.sorted { $0.stamp > $1.stamp }
            let head: (Track) -> String = { t in
                var s = t.title.components(separatedBy: " | ").first ?? t.title
                if s.hasPrefix("صلاة ") { s = String(s.dropFirst(5)) }
                return s.trimmingCharacters(in: .whitespaces)
            }
            put("w_hp", l.prefix(4).map { HPItem(id: $0.id, title: head($0), sub: [nm(Repo.shared.reciter($0.reciterId)?.name), Fmt.ago($0.stamp)].filter { !$0.isEmpty }.joined(separator: " · ")) })
            d?.set(l.count, forKey: "w_hpCount")
            for (i, t) in l.prefix(4).enumerated() {
                let key = "hp\(i)|" + t.cover
                guard !sentPics.contains(key), let u = Repo.media(t.cover) else { continue }
                sentPics.insert(key)
                Task { if let im = await ImageCache.shared.load(u), let sm = im.preparingThumbnail(of: i == 0 ? CGSize(width: 720, height: 405) : CGSize(width: 320, height: 180)), let j = sm.jpegData(compressionQuality: 0.75) { d?.set(j, forKey: "w_hpimg_\(i)"); WidgetCenter.shared.reloadTimelines(ofKind: "hpray") } }
            }
        }
        for (id, ph) in Dictionary(faces, uniquingKeysWith: { a, _ in a }) {
            let key = "imam|" + id + "|" + ph
            guard !sentPics.contains(key), let u = Repo.media(ph) else { continue }
            sentPics.insert(key)
            Task { if let im = await ImageCache.shared.load(u), let sm = im.preparingThumbnail(of: CGSize(width: 420, height: 420 * im.size.height / max(1, im.size.width))), let j = sm.jpegData(compressionQuality: 0.8) { d?.set(j, forKey: "w_imam_" + id); WidgetCenter.shared.reloadTimelines(ofKind: "imam") } }
        }
        WidgetCenter.shared.reloadTimelines(ofKind: "imam"); WidgetCenter.shared.reloadTimelines(ofKind: "hpray"); WidgetCenter.shared.reloadTimelines(ofKind: "live")
    }
    private static var lastNow = ""
    private static var lastArt = ""
    static func now() {
        let pl = AudioPlayer.shared
        guard let t = pl.current ?? Store.shared.history.first.flatMap({ Repo.shared.track($0) }) else { return }
        let sub = Repo.shared.reciter(t.reciterId)?.shown ?? ""
        let key = "\(t.id)|\(pl.playing)"
        if key == lastNow { return }
        lastNow = key
        put("w_now", Now(title: titleL(t), sub: sub, playing: pl.playing, art: t.cover))
        let art = t.cover.isEmpty ? (Repo.shared.reciter(t.reciterId)?.image ?? "") : t.cover
        if art != lastArt, let u = Repo.media(art) {
            lastArt = art
            Task { if let i = await ImageCache.shared.load(u), let small = i.preparingThumbnail(of: CGSize(width: 120, height: 120)), let j = small.jpegData(compressionQuality: 0.8) { d?.set(j, forKey: "w_art"); WidgetCenter.shared.reloadTimelines(ofKind: "player") } }
        }
        WidgetCenter.shared.reloadTimelines(ofKind: "player")
    }
}
