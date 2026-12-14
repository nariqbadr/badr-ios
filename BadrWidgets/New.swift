import WidgetKit
import SwiftUI
import AppIntents

// 7 Dec: four more widgets — «مواقيت الصلاة بألوان المظهر» (the times written plainly, in the theme's colours),
// «التقويم الهجري», «من يؤم الآن» and «أحدث صلوات الحرمين» — and the second hairline inside every themed widget.

private func amiriB(_ s: CGFloat) -> Font { .custom("Amiri-Bold", size: s) }

/// The themed card: the theme's ink, a soft glow of its accent in a corner, and a second hairline inside (as a printed
/// mushaf's frame).
struct WInk: View {
    let p: WPal
    var body: some View {
        ZStack {
            p.bg
            RadialGradient(colors: [p.gold.opacity(0.16), .clear], center: .topTrailing, startRadius: 0, endRadius: 260)
            ContainerRelativeShape().inset(by: 5).stroke(p.gold.opacity(0.18), lineWidth: 0.6)
        }
    }
}
struct WInkCard: ViewModifier {
    let p: WPal
    func body(content: Content) -> some View { content.containerBackground(for: .widget) { WInk(p: p) } }
}

// MARK: - «مواقيت الصلاة بألوان المظهر»

struct TimesEntry: TimelineEntry { let date: Date; var pal = WPal.current }
struct TimesProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> TimesEntry { TimesEntry(date: Date()) }
    func snapshot(for c: ColorIntent, in context: Context) async -> TimesEntry { TimesEntry(date: Date(), pal: .of(c.color?.id)) }
    func timeline(for c: ColorIntent, in context: Context) async -> Timeline<TimesEntry> {
        let now = Date(), pal = WPal.of(c.color?.id), ds = PDay.dates(now)
        return Timeline(entries: ds.map { TimesEntry(date: $0, pal: pal) }, policy: .after(ds.last.map { $0.addingTimeInterval(60) } ?? now.addingTimeInterval(3600)))
    }
}
/// one prayer in the list: the past ones faded, the next one in the accent with a bar on its side
private struct TimeLine: View {
    let x: Shared.Prayer; let next: Shared.Prayer?; let at: Date; let p: WPal; let size: CGFloat
    var body: some View {
        let on = next.map { $0.key == x.key && abs($0.at - x.at) < 3600 } ?? false, past = !on && x.at < at.timeIntervalSince1970
        HStack(spacing: 0) {
            Text(x.name).font(plex(size, on ? .semibold : .regular)).lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 4)
            Text(PDay.hm(x.at)).font(plex(size, .semibold)).monospacedDigit().environment(\.layoutDirection, .leftToRight)
        }
        .foregroundStyle(on ? p.gold : past ? p.muted : p.text)
        .padding(.horizontal, 8).frame(maxHeight: .infinity)
        .background {
            if on { RoundedRectangle(cornerRadius: 8).fill(p.gold.opacity(0.14)).overlay(alignment: .leading) { RoundedRectangle(cornerRadius: 1.5).fill(p.gold).frame(width: 2.5).padding(.vertical, 4) } }
        }
    }
}
struct TimesView: View {
    var forced: WidgetFamily? = nil
    let e: TimesEntry
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    var body: some View {
        let d = PDay(e.date), p = e.pal
        Group {
            if d.empty { Text(T("افتح التطبيق مرة لتظهر المواقيت")).font(plex(12)).foregroundStyle(p.muted).multilineTextAlignment(.center) }
            else {
                switch fam {
                case .systemSmall:
                    VStack(spacing: 3) {
                        HStack {
                            Text(d.next?.name ?? "—").font(amiriB(15)).foregroundStyle(p.gold).lineLimit(1)
                            Spacer(minLength: 4)
                            if let n = d.next { Countdown(to: n.at, font: plex(11.5, .semibold), color: p.text) }
                        }.padding(.horizontal, 6)
                        Rectangle().fill(p.gold.opacity(0.3)).frame(height: 0.5).padding(.horizontal, 4)
                        VStack(spacing: 0) { ForEach(d.five, id: \.key) { TimeLine(x: $0, next: d.next, at: e.date, p: p, size: 11.5) } }
                    }
                case .systemLarge:
                    VStack(spacing: 8) {
                        HStack(alignment: .top) {
                            Text(Hj.weekday(d.day)).font(amiriB(26)).foregroundStyle(p.text)
                            Spacer()
                            VStack(alignment: .trailing, spacing: 1) {
                                Text(rtl(Hj.full(d.day))).font(plex(11)).foregroundStyle(p.muted)
                                Text(rtl(Hj.greg(d.day) + (d.place.isEmpty ? "" : " · \(d.place)"))).font(plex(11)).foregroundStyle(p.muted)
                            }
                        }
                        VStack(spacing: 2) {
                            Text(T("الصلاة القادمة") + (d.next?.iq.map { " · " + T("الإقامة {0}", PDay.hm($0)) } ?? "")).font(plex(11)).foregroundStyle(p.muted)
                            Text(d.next?.name ?? "—").font(amiriB(24)).foregroundStyle(p.text)
                            if let n = d.next { Countdown(to: n.at, font: plex(18, .bold), color: p.gold) }
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 8)
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(p.gold.opacity(0.35), lineWidth: 0.6))
                        VStack(spacing: 0) { ForEach(d.today, id: \.key) { TimeLine(x: $0, next: d.next, at: e.date, p: p, size: 14) } }
                        if let nt = d.night {
                            HStack {
                                Text(T("منتصف الليل") + " " + PDay.hm(nt.mid))
                                Spacer()
                                Text(T("الثلث الأخير") + " " + PDay.hm(nt.third))
                            }.font(plex(10.5)).foregroundStyle(p.muted)
                        }
                    }
                default:
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(T("الصلاة القادمة")).font(plex(11)).foregroundStyle(p.muted)
                            Text(d.next?.name ?? "—").font(amiriB(28)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.7)
                            if let n = d.next { Countdown(to: n.at, font: plex(20, .bold), color: p.gold) }
                            Spacer(minLength: 0)
                            Text(rtl(Hj.full(d.day))).font(plex(10.5)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                        Rectangle().fill(p.gold.opacity(0.3)).frame(width: 0.5)
                        VStack(spacing: 0) { ForEach(d.five, id: \.key) { TimeLine(x: $0, next: d.next, at: e.date, p: p, size: 12.5) } }.frame(maxWidth: .infinity)
                    }
                }
            }
        }
        .modifier(WInkCard(p: p))
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://prayer"))
    }
}
struct TimesWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "times", intent: ColorIntent.self, provider: TimesProvider()) { TimesView(e: $0) }
            .configurationDisplayName(T("مواقيت الصلاة بألوان المظهر")).description(T("المواقيت مكتوبة بخط واضح والصلاة القادمة والعدّ التنازلي، بألوان المظهر الذي تختاره"))
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: - «التقويم الهجري»

struct HijriEntry: TimelineEntry { let date: Date; var pal = WPal.current }
struct HijriProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> HijriEntry { HijriEntry(date: Date()) }
    func snapshot(for c: ColorIntent, in context: Context) async -> HijriEntry { HijriEntry(date: Date(), pal: .of(c.color?.id)) }
    func timeline(for c: ColorIntent, in context: Context) async -> Timeline<HijriEntry> {
        let cal = Calendar.current, now = Date(), pal = WPal.of(c.color?.id)
        let days = (1..<8).compactMap { cal.date(byAdding: .day, value: $0, to: cal.startOfDay(for: now)) }
        return Timeline(entries: [HijriEntry(date: now, pal: pal)] + days.map { HijriEntry(date: $0, pal: pal) }, policy: .after(days.last ?? now.addingTimeInterval(86400)))
    }
}
struct HijriView: View {
    var forced: WidgetFamily? = nil
    let e: HijriEntry
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    private var letters: [String] {
        if WL.ar { return ["ح", "ن", "ث", "ر", "خ", "ج", "س"] }
        let f = DateFormatter(); f.locale = WL.locale; f.dateFormat = "EEE"
        return (0..<7).map { String(f.string(from: Date(timeIntervalSince1970: 1_700_352_000 + Double($0) * 86400)).prefix(2)) }
    }
    var body: some View {
        if fam == .systemLarge { month } else {
            Group { if fam == .systemSmall { HijriSmall(at: e.date, p: e.pal) } else { HijriWide(at: e.date, p: e.pal) } }
            .modifier(WInkCard(p: e.pal))
            .environment(\.layoutDirection, WL.dir)
            .widgetURL(URL(string: "badr://prayer"))
        }
    }
    @ViewBuilder private var month: some View {
        let cal = Hj.cal, p = e.pal, d = Hj.day(e.date)
        let len = cal.range(of: .day, in: .month, for: e.date)?.count ?? 30
        let day1 = Calendar.current.date(byAdding: .day, value: -(d - 1), to: e.date) ?? e.date
        let first = Calendar(identifier: .gregorian).component(.weekday, from: day1) - 1   // 0 = Sunday
        let last = Calendar.current.date(byAdding: .day, value: len - 1, to: day1) ?? e.date
        let prevLen = cal.range(of: .day, in: .month, for: day1.addingTimeInterval(-86400))?.count ?? 30
        let gf: DateFormatter = { let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = WL.locale; f.dateFormat = "d MMM"; return f }()
        let note: String = {
            if d < 13 { return T("الأيام البيض بعد {0}", Hj.daysText(13 - d)) }
            if d <= 15 { return T("الأيام البيض") }
            if case .before(let n, _) = Hj.season(e.date), n <= 60 { return T("رمضان بعد") + " " + Hj.daysText(n) }
            let nm = Hj.month(Calendar.current.date(byAdding: .day, value: len - d + 1, to: e.date) ?? e.date)
            return T("{0} بعد {1}", nm, Hj.daysText(len - d + 1))
        }()
        func cell(_ n: Int, _ col: Int, _ size: CGFloat) -> some View {
            ZStack {
                if n == d { Circle().fill(LinearGradient(colors: [p.gold, p.gold.opacity(0.8)], startPoint: .top, endPoint: .bottom)).frame(width: size * 1.9, height: size * 1.9) }
                Text(String(n)).font(plex(size, .semibold)).foregroundStyle(n == d ? p.onGold : col == 5 ? p.gold : p.text)
                if (13...15).contains(n) && n != d { Circle().fill(p.gold.opacity(0.8)).frame(width: 3, height: 3).offset(y: size * 0.85) }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        return VStack(spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(Hj.month(e.date)).font(amiriB(fam == .systemLarge ? 26 : 22)).foregroundStyle(p.text)
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    Text(Hj.ah(Hj.year(e.date))).font(plex(12, .semibold)).foregroundStyle(p.gold)
                    Text(Hj.latin(gf.string(from: day1) + " – " + gf.string(from: last))).font(plex(10.5)).foregroundStyle(p.muted)
                }
            }
            Rectangle().fill(p.gold.opacity(0.3)).frame(height: 0.5)
            HStack(spacing: 0) { ForEach(0..<7, id: \.self) { i in Text(letters[i]).font(plex(10.5)).foregroundStyle(i == 5 ? p.gold : p.muted).frame(maxWidth: .infinity) } }
            if fam == .systemLarge {
                let rows = (first + len + 6) / 7
                VStack(spacing: 0) {
                    ForEach(0..<rows, id: \.self) { r in
                        HStack(spacing: 0) { ForEach(0..<7, id: \.self) { c in let n = r * 7 + c - first + 1; if (1...len).contains(n) { cell(n, c, 14) } else { Color.clear.frame(maxWidth: .infinity, maxHeight: .infinity) } } }
                    }
                }
            } else {
                let col0 = (first + d - 1) % 7
                HStack(spacing: 0) { ForEach(0..<7, id: \.self) { c in let n = d - col0 + c
                    if (1...len).contains(n) { cell(n, c, 15) }
                    else { Text(String(n < 1 ? n + prevLen : n - len)).font(plex(15, .semibold)).foregroundStyle(p.muted.opacity(0.55)).frame(maxWidth: .infinity, maxHeight: .infinity) } } }
                    .frame(maxHeight: .infinity)
            }
            Rectangle().fill(p.gold.opacity(0.25)).frame(height: 0.5)
            HStack {
                Text(note).font(plex(10.5)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
                Spacer()
                if fam == .systemLarge { Text(Hj.weekday(e.date)).font(plex(10.5, .semibold)).foregroundStyle(p.gold) }
            }
        }
        .modifier(WInkCard(p: p))
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://prayer"))
    }
}
struct HijriWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "hijri", intent: ColorIntent.self, provider: HijriProvider()) { HijriView(e: $0) }
            .configurationDisplayName(T("التقويم الهجري")).description(T("الشهر الهجري كاملًا واليوم فيه، مع الأيام البيض وما يقترب من المناسبات"))
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: - «من يؤم الآن»

/// What the app shares for it (WidgetBridge.haram): each mosque's prayers of today and tomorrow, Makkah's clock, with
/// their imams (the photos apart: «w_imam_<id>»)
struct HaramSlot: Codable { let m: String; let key: String; let name: String; let at: Double; let iq: Double; let end: Double; let imam: String; let nick: String; let id: String; let clock: String }
/// 12 Dec: the slots as the app shared them, with the imam the recorder heard leading (another than the timetable's) put in:
/// the widget asks the site itself («imams_led»), so it changes even when the app is not opened.
enum HaramLive {
    static func ymd(_ t: Double) -> String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "Asia/Riyadh"); f.dateFormat = "yyyy-MM-dd"; return f.string(from: Date(timeIntervalSince1970: t)) }
    static var slots: [HaramSlot] {
        let all = Shared.read("w_haram", [HaramSlot].self) ?? []   // 14 Dec: it read itself (HaramLive.slots) — an endless loop that closed the app on the «الويدجت» page
        let led = (Shared.d.dictionary(forKey: "w_led") as? [String: String]) ?? [:]
        let people = (Shared.d.dictionary(forKey: "w_people") as? [String: [String]]) ?? [:]
        if led.isEmpty { return all }
        return all.map { s in
            let k = s.m + "|" + ymd(s.at) + "|" + (s.key == "jumuah" ? "dhuhr" : s.key)
            guard let id = led[k], id != s.id, let pp = people[id], let nm = pp.first, !nm.isEmpty else { return s }
            return HaramSlot(m: s.m, key: s.key, name: s.name, at: s.at, iq: s.iq, end: s.end, imam: nm, nick: pp.count > 1 ? pp[1] : "", id: id, clock: s.clock)
        }
    }
    static func refresh() async {
        guard let u = URL(string: "https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=imams_led") else { return }
        var r = URLRequest(url: u); r.timeoutInterval = 10
        guard let (d, resp) = try? await URLSession.shared.data(for: r), (resp as? HTTPURLResponse)?.statusCode == 200,
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], (j["ok"] as? Bool) == true else { return }
        var m: [String: String] = [:]
        for x in (j["now"] as? [[String: Any]]) ?? [] where (x["how"] as? String) == "voice" {
            guard let im = x["imam"] as? String, !im.isEmpty, let date = x["date"] as? String, !date.isEmpty, let pr = x["prayer"] as? String else { continue }
            m[((x["mosque"] as? String) == "md" ? "md" : "mk") + "|" + date + "|" + pr] = im
        }
        Shared.d.set(m, forKey: "w_led")
    }
}
struct ImamEntry: TimelineEntry { let date: Date; var pal = WPal.current }
struct ImamProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> ImamEntry { ImamEntry(date: Date()) }
    func snapshot(for c: ColorIntent, in context: Context) async -> ImamEntry { ImamEntry(date: Date(), pal: .of(c.color?.id)) }
    func timeline(for c: ColorIntent, in context: Context) async -> Timeline<ImamEntry> {
        await HaramLive.refresh()
        let now = Date(), pal = WPal.of(c.color?.id)
        let all = HaramLive.slots
        var ds = [now] + all.flatMap { [$0.iq, $0.end] }.map { Date(timeIntervalSince1970: $0) }.filter { $0 > now && $0 < now.addingTimeInterval(30 * 3600) }
        ds = Array(Set(ds)).sorted()
        // asked again a few minutes after the next prayer starts (when the recorder has heard who leads), else in an hour
        let ask = all.map { Date(timeIntervalSince1970: $0.at + 6 * 60) }.filter { $0 > now }.min() ?? now.addingTimeInterval(3600)
        return Timeline(entries: ds.filter { $0 <= ask }.map { ImamEntry(date: $0, pal: pal) }, policy: .after(min(ask, ds.last.map { $0.addingTimeInterval(60) } ?? ask)))
    }
}
private struct ImamCol: View {
    let m: String; let at: Date; let p: WPal; let small: Bool
    var body: some View {
        let all = HaramLive.slots
        let s = all.filter { $0.m == m }.sorted { $0.at < $1.at }.first { $0.end > at.timeIntervalSince1970 }
        let now = s.map { at.timeIntervalSince1970 >= $0.iq } ?? false
        let mosque = m == "md" ? T("المسجد النبوي") : T("المسجد الحرام")
        VStack(spacing: 3) {
            if now {
                HStack(spacing: 4) { Circle().fill(Color(red: 1, green: 0.42, blue: 0.37)).frame(width: 6, height: 6); Text(T("يؤم الآن")).font(plex(10.5, .semibold)).foregroundStyle(Color(red: 1, green: 0.42, blue: 0.37)) }
            } else { Text(mosque).font(plex(10.5, .semibold)).foregroundStyle(p.gold).lineLimit(1).minimumScaleFactor(0.7) }
            if let s, !s.imam.isEmpty {
                let img = Shared.d.data(forKey: "w_imam_" + s.id).flatMap { UIImage(data: $0) }
                ZStack {
                    Circle().fill(p.gold).frame(width: small ? 54 : 50, height: small ? 54 : 50)
                    if let img { Image(uiImage: img).resizable().scaledToFill().frame(width: small ? 51 : 47, height: small ? 51 : 47, alignment: .top).clipShape(Circle()) }
                    else { Circle().fill(p.surface).frame(width: small ? 51 : 47, height: small ? 51 : 47); Text(WInitial.of(s.imam)).font(amiriB(22)).foregroundStyle(p.gold) }
                }.padding(.vertical, 2)
                if !s.nick.isEmpty {
                    Text(s.nick).font(amiriB(15)).foregroundStyle(p.gold).lineLimit(1).minimumScaleFactor(0.7)
                    Text(s.imam).font(plex(10)).foregroundStyle(p.text).lineLimit(1).minimumScaleFactor(0.7)
                } else { Text(s.imam).font(plex(12, .semibold)).foregroundStyle(p.text).lineLimit(2).multilineTextAlignment(.center).minimumScaleFactor(0.7) }
            } else {
                Spacer(minLength: 0)
                Text(s?.name ?? "—").font(amiriB(24)).foregroundStyle(p.text)
                Text(T("لم يُعلن الإمام بعد")).font(plex(11)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7)
            }
            Spacer(minLength: 0)
            if let s { Text(rtl(small && now ? mosque : "\(s.name) · \(s.clock)")).font(plex(10)).foregroundStyle(p.muted).lineLimit(1).minimumScaleFactor(0.7) }
        }.frame(maxWidth: .infinity)
    }
}
struct ImamView: View {
    var forced: WidgetFamily? = nil
    let e: ImamEntry
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    var body: some View {
        let mine = (Shared.d.string(forKey: "w_liveMosque") ?? "mk") == "md" ? "md" : "mk"
        Group {
            switch fam {
            case .systemSmall: ImamSmall(at: e.date, p: e.pal)
            case .systemLarge: ImamDay(at: e.date, p: e.pal).padding(16)
            default: ImamWide(at: e.date, p: e.pal).padding(14)
            }
        }
        .modifier(WInkCard(p: e.pal))
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://live/" + mine))
    }
}
struct ImamWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "imam", intent: ColorIntent.self, provider: ImamProvider()) { ImamView(e: $0) }
            .configurationDisplayName(T("من يؤم الآن")).description(T("إمام الصلاة الحالية أو القادمة في المسجد الحرام والمسجد النبوي، بصورته"))
            .contentMarginsDisabled()
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: - «أحدث صلوات الحرمين»

struct HPItem: Codable { let id: String; let title: String; let sub: String }
struct HPEntry: TimelineEntry { let date: Date; var pal = WPal.current }
struct HPProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> HPEntry { HPEntry(date: Date()) }
    func snapshot(for c: ColorIntent, in context: Context) async -> HPEntry { HPEntry(date: Date(), pal: .of(c.color?.id)) }
    func timeline(for c: ColorIntent, in context: Context) async -> Timeline<HPEntry> {
        Timeline(entries: [HPEntry(date: Date(), pal: .of(c.color?.id))], policy: .after(Date().addingTimeInterval(3 * 3600)))
    }
}
struct HPView: View {
    var forced: WidgetFamily? = nil
    let e: HPEntry
    @Environment(\.widgetFamily) private var famEnv
    private var fam: WidgetFamily { forced ?? famEnv }
    var body: some View {
        let p = e.pal
        Group {
            if fam == .systemSmall { HPSizes(fam: fam, p: p) }
            else { HPSizes(fam: fam, p: p).padding(fam == .systemLarge ? 12 : 10) }
        }
        .modifier(WInkCard(p: p))
        .environment(\.layoutDirection, WL.dir)
        .widgetURL(URL(string: "badr://haram"))
    }
    private var old: some View {
        let l = Shared.read("w_hp", [HPItem].self) ?? [], p = e.pal, n = Shared.d.integer(forKey: "w_hpCount")
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(T("أحدث صلوات الحرمين")).font(plex(12.5, .semibold)).foregroundStyle(p.text)
                Spacer()
                if n > 0 { Text(T("{0} صلاة", n.ar)).font(plex(10.5)).foregroundStyle(p.gold) }
            }
            if l.isEmpty { Spacer(); Text(T("افتح التطبيق مرة لتظهر الصلوات")).font(plex(11)).foregroundStyle(p.muted).frame(maxWidth: .infinity); Spacer() }
            else if fam == .systemLarge {
                VStack(spacing: 0) {
                    ForEach(Array(l.prefix(4).enumerated()), id: \.offset) { i, t in
                        Link(destination: URL(string: "badr://watchid/" + t.id)!) {
                            HStack(spacing: 10) {
                                thumb(pic(i), p).frame(width: 96)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(t.title).font(plex(11.5, .semibold)).foregroundStyle(p.text).lineLimit(2)
                                    Text(t.sub).font(plex(10)).foregroundStyle(p.muted).lineLimit(1)
                                }.frame(maxWidth: .infinity, alignment: .leading)
                            }.padding(.vertical, 4).frame(maxHeight: .infinity)
                        }
                        if i < min(4, l.count) - 1 { Rectangle().fill(p.gold.opacity(0.18)).frame(height: 0.5) }
                    }
                }
            } else {
                HStack(spacing: 10) {
                    ForEach(Array(l.prefix(2).enumerated()), id: \.offset) { i, t in
                        Link(destination: URL(string: "badr://watchid/" + t.id)!) {
                            VStack(alignment: .leading, spacing: 3) {
                                thumb(pic(i), p)
                                Text(t.title).font(plex(11, .semibold)).foregroundStyle(p.text).lineLimit(1)
                                Text(t.sub).font(plex(9.5)).foregroundStyle(p.muted).lineLimit(1)
                            }
                        }
                    }
                }
            }
        }
    }
    private func pic(_ i: Int) -> UIImage? { Shared.d.data(forKey: "w_hpimg_\(i)").flatMap { UIImage(data: $0) } }
    private func thumb(_ i: UIImage?, _ p: WPal) -> some View {
        Color.clear.overlay { if let i { Image(uiImage: i).resizable().scaledToFill() } else { p.surface } }
            .clipShape(RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(p.gold.opacity(0.3), lineWidth: 0.6))
    }
}
struct HPWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "hpray", intent: ColorIntent.self, provider: HPProvider()) { HPView(e: $0) }
            .configurationDisplayName(T("أحدث صلوات الحرمين")).description(T("آخر ما سُجّل من صلوات المسجد الحرام والمسجد النبوي — المس لتشاهد"))
            .contentMarginsDisabled()
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct NewWidgets: WidgetBundle {
    var body: some Widget { DesignWidget(); TimesWidget(); HijriWidget(); ImamWidget(); HPWidget() }
}

/// the letter in the imam's circle when there's no photo: the family name's first letter, without «ال» (an alef alone reads as «١»)
enum WInitial {
    static func of(_ name: String) -> String {
        var w = String(name.split(separator: " ").last ?? "")
        if w.hasPrefix("ال") && w.count > 2 { w = String(w.dropFirst(2)) }
        return String(w.prefix(1))
    }
}
