import SwiftUI
import AVFoundation
import UserNotifications

// MARK: - «الورد اليومي»

/// The daily Quran portion: how many pages a day, where the next portion starts, and a daily reminder (like the site's «الورد اليومي»).
@MainActor
enum Wird {
    static let amounts: [(Int, String)] = [(1, "صفحة"), (2, "صفحتان"), (5, "ربع جزء"), (10, "حزب"), (20, "جزء"), (40, "جزءان")]
    private static var s: Store { Store.shared }
    static var on: Bool { s.str("wirdOn", "0") == "1" }
    static var remind: Bool { s.str("wirdRemind", "1") == "1" }
    static var pages: Int { let p = Int(s.str("wirdPages", "5")) ?? 5; return amounts.contains { $0.0 == p } ? p : 5 }
    static var time: String { let t = s.str("wirdTime", "21:00"); return t.range(of: "^([01]\\d|2[0-3]):[0-5]\\d$", options: .regularExpression) != nil ? t : "21:00" }
    static var next: Int { min(604, max(1, Int(s.str("wirdNext", "1")) ?? 1)) }
    static var khatmas: Int { Int(s.str("wirdKhatmas", "0")) ?? 0 }
    private static var prev: Int { Int(s.str("wirdPrev", "0")) ?? 0 }
    static var today: String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f.string(from: Date()) }
    static var doneToday: Bool { s.str("wirdDone") == today }
    static var canUndo: Bool { doneToday && prev > 0 }
    static var range: (Int, Int) { (next, min(604, next + pages - 1)) }
    static func juzOf(_ p: Int) -> Int { p < 22 ? 1 : min(30, (p - 2) / 20 + 1) }
    static func surahOfPage(_ p: Int) -> Int { (Quran.surahPage.lastIndex { $0 <= p } ?? 0) + 1 }
    static var text: String { let (f, t) = range; return (f == t ? tr("صفحة {0}", f.ar) : tr("من صفحة {0} إلى {1}", f.ar, t.ar)) + " — " + surahName(Quran.surahs[surahOfPage(f) - 1]) }
    /// a surah's own name in the app's language (Al-Fajr, not the prayer «Fajr»)
    static func surahName(_ n: String) -> String { L.ar ? n : (L.table["surah:" + n] ?? L.t(n)) }
    static var percent: Int { (next - 1) * 100 / 604 }

    private static func put(_ kv: [(String, String)]) { kv.forEach { s.set($0.0, $0.1) }; s.objectWillChange.send(); Prayers.shared.schedule(); WidgetBridge.wird() }
    static func setOn(_ r: Bool) { put([("wirdOn", "1"), ("wirdRemind", r ? "1" : "0")]) }
    static func setPages(_ n: Int) { put([("wirdOn", "1"), ("wirdPages", "\(n)")]) }
    static func setTime(_ t: String) { put([("wirdOn", "1"), ("wirdTime", t)]) }
    static func setStart(_ p: Int) { put([("wirdOn", "1"), ("wirdNext", "\(min(604, max(1, p)))"), ("wirdDone", ""), ("wirdPrev", "0")]) }
    /// «أتممت ورد اليوم»: the next portion starts after this one. True when this finished a khatma.
    static func done() -> Bool {
        let (f, t) = range; var n = t + 1, k = khatmas; let kh = n > 604
        if kh { n = 1; k += 1 }
        put([("wirdOn", "1"), ("wirdNext", "\(n)"), ("wirdKhatmas", "\(k)"), ("wirdDone", today), ("wirdPrev", "\(f)")]); return kh
    }
    static func undo() {
        let p = prev; guard p > 0 else { return }
        let k = next == 1 && p > 1 ? max(0, khatmas - 1) : khatmas
        put([("wirdNext", "\(p)"), ("wirdKhatmas", "\(k)"), ("wirdDone", ""), ("wirdPrev", "0")])
    }
    /// the next 7 reminders (today's is skipped once the portion is done); added by Prayers.schedule()
    static func requests() -> [UNNotificationRequest] {
        guard on && remind else { return [] }
        let hm = time.split(separator: ":").compactMap { Int($0) }; guard hm.count == 2 else { return [] }
        var out: [UNNotificationRequest] = []
        let cal = Calendar.current, now = Date()
        for d in 0..<7 {
            guard let day = cal.date(byAdding: .day, value: d, to: now), let at = cal.date(bySettingHour: hm[0], minute: hm[1], second: 0, of: day), at > now else { continue }
            if d == 0 && doneToday { continue }
            let n = UNMutableNotificationContent(); n.title = tr("وردك من القرآن"); n.body = tr("وردك اليوم: {0}", text); n.sound = .default; n.userInfo = ["open": "wird"]
            out.append(UNNotificationRequest(identifier: "wird-\(d)", content: n, trigger: UNCalendarNotificationTrigger(dateMatching: cal.dateComponents([.year, .month, .day, .hour, .minute], from: at), repeats: false)))
        }
        return out
    }
}

struct WirdSheet: View {
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @EnvironmentObject var store: Store
    @EnvironmentObject var prayers: Prayers
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var start = false
    @State private var pickTime = false
    @State private var t = Date()
    var body: some View {
        let done = Wird.doneToday, (f, _) = Wird.range
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(tr("الورد اليومي")).font(F.amiri(26)).foregroundStyle(c.text)
                VStack(alignment: .leading, spacing: 6) {
                    Text(done ? tr("وردك القادم") : tr("وردك اليوم")).font(F.plex(12)).foregroundStyle(c.muted)
                    Text(Wird.text).font(F.plex(18, .bold)).foregroundStyle(c.text)
                    Text(tr("الجزء {0}", Wird.juzOf(f).ar) + (done ? tr(" · أتممت ورد اليوم، بارك الله فيك") : "")).font(F.plex(12)).foregroundStyle(c.muted)
                    ProgressView(value: Double(Wird.percent), total: 100).tint(c.gold)
                    Text(tr("أنجزت {0}٪ من الختمة", Wird.percent.ar) + (Wird.khatmas > 0 ? tr(" · الختمات: {0}", Wird.khatmas.ar) : "")).font(F.plex(12)).foregroundStyle(c.muted)
                }.padding(18).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 22).fill(LinearGradient(colors: [c.gold.opacity(0.16), c.surface], startPoint: .topLeading, endPoint: .bottomTrailing)))
                .overlay(RoundedRectangle(cornerRadius: 22).stroke(c.gold.opacity(0.4)))
                HStack(spacing: 10) {
                    GoldButton(title: tr("اقرأ الورد"), icon: "book") {
                        if !Wird.on { Wird.setOn(Wird.remind) }
                        UserDefaults.standard.set(Wird.range.0, forKey: "mushafPage"); dismiss(); ui.drawer = false; ui.path.append(.mushaf)
                    }
                    if !done { GhostButton(title: tr("أتممت ورد اليوم"), icon: "checkmark") { ui.say(Wird.done() ? tr("مبارك! أتممت ختم القرآن الكريم — تقبّل الله منك") : tr("تقبّل الله منك — حُفظ موضع وردك القادم")) } }
                    else if Wird.canUndo { GhostButton(title: tr("تراجع عن «أتممت»")) { Wird.undo() } }
                }
                Text(tr("مقدار الورد كل يوم")).font(F.plex(15, .bold)).padding(.top, 8)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) { ForEach(Wird.amounts, id: \.0) { n, l in Pill(title: n == 1 ? tr(l) : tr("{0} · {1} ص", l, n.ar), on: Wird.pages == n) { Wird.setPages(n) } } }
                }
                Text(tr("التذكير")).font(F.plex(15, .bold)).padding(.top, 8)
                Toggle(isOn: Binding(get: { Wird.on && Wird.remind }, set: { v in
                    Wird.setOn(v); if v { Task { _ = await prayers.requestNotifications() } }
                    ui.say(v ? tr("سيصلك التذكير كل يوم الساعة {0}", timeText(Wird.time)) : tr("أُوقف تذكير الورد"))
                })) { Text(tr("ذكّرني بوردي كل يوم")).font(F.plex(15)) }.tint(c.gold)
                DatePicker(tr("وقت التذكير"), selection: Binding(get: {
                    let hm = Wird.time.split(separator: ":").compactMap { Int($0) }
                    return Calendar.current.date(bySettingHour: hm.first ?? 21, minute: hm.last ?? 0, second: 0, of: Date()) ?? Date()
                }, set: { d in let x = Calendar.current.dateComponents([.hour, .minute], from: d); Wird.setTime(String(format: "%02d:%02d", x.hour ?? 21, x.minute ?? 0)) }), displayedComponents: .hourAndMinute)
                    .font(F.plex(15)).padding(12).background(RoundedRectangle(cornerRadius: 16).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 16).stroke(c.lineSoft))
                Button(tr("ابدأ من موضع آخر")) { start = true }.font(F.plex(14, .semibold)).foregroundStyle(c.gold).padding(.top, 6)
            }.padding(22)
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .bzSheet(isPresented: $start) { WirdStart().presentationDetents([.large]) }
    }
    private func timeText(_ t: String) -> String {
        let hm = t.split(separator: ":").compactMap { Int($0) }; guard hm.count == 2 else { return t }
        return L.digits("\((hm[0] + 11) % 12 + 1):\(String(format: "%02d", hm[1]))") + " " + L.ampm(hm[0] < 12)
    }
}

private struct WirdStart: View {
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var page = "\(Wird.next)"
    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack { TextField(tr("رقم الصفحة (١–٦٠٤)"), text: Binding(get: { page }, set: { page = String($0.filter(\.isNumber).prefix(3)) })).keyboardType(.numberPad)
                        Button(tr("حفظ")) { guard let p = Int(page), (1...604).contains(p) else { ui.say(tr("اكتب رقم صفحة من ١ إلى ٦٠٤")); return }; Wird.setStart(p); ui.say(tr("حُفظ موضع الورد")); dismiss() }.foregroundStyle(c.gold) }
                } header: { Text(tr("رقم الصفحة")) }.listRowBackground(c.surface)
                Section {
                    ForEach(0..<114, id: \.self) { i in
                        Button { Wird.setStart(Quran.surahPage[i]); ui.say(tr("حُفظ موضع الورد: سورة {0}", Quran.surahs[i])); dismiss() } label: {
                            HStack { Text((i + 1).ar).foregroundStyle(c.gold).frame(width: 34); Text(tr("سورة {0}", Quran.surahs[i])).font(F.amiri(18)).foregroundStyle(c.text); Spacer(); Text(tr("صفحة {0}", Quran.surahPage[i].ar)).font(F.plex(12)).foregroundStyle(c.muted) }
                        }
                    }
                } header: { Text(tr("أو من أول سورة")) }.listRowBackground(c.surface)
            }.bzList(c).navigationTitle(tr("ابدأ وردك من…")).navigationBarTitleDisplayMode(.inline)
        }.environment(\.layoutDirection, L.dir)
    }
}

// MARK: - «أصوات هادئة»

/// Rain, wind, waves and brown noise generated on the phone (no files), like the site's ambient sounds.
@MainActor
final class Ambient: ObservableObject {
    static let shared = Ambient()
    static let kinds: [(key: String, name: String, sub: String, icon: String)] = [("rain", "مطر", "زخات هادئة", "cloud.rain"), ("wind", "رياح", "نسيم في الصحراء", "wind"), ("waves", "أمواج", "بحر هادئ", "water.waves"), ("brown", "عزل الضوضاء", "ضوضاء بنية ناعمة", "waveform")]
    @Published private(set) var current = ""
    @Published var volume: Double = Double(Int(Store.shared.str("ambVol", "45")) ?? 45) { didSet { Store.shared.set("ambVol", "\(Int(volume))"); gen.target = volume / 100 } }
    private var engine: AVAudioEngine?
    private let gen = Gen()

    func toggle(_ k: String) { if current == k { stop() } else { start(k) } }
    func stop() { engine?.stop(); engine = nil; current = "" }
    func start(_ k: String) {
        stop()
        let e = AVAudioEngine()
        let sr = e.outputNode.outputFormat(forBus: 0).sampleRate > 0 ? e.outputNode.outputFormat(forBus: 0).sampleRate : 44100
        let fmt = AVAudioFormat(standardFormatWithSampleRate: sr, channels: 2)!
        gen.reset(k, sr); gen.target = volume / 100
        let g = gen
        let node = AVAudioSourceNode(format: fmt) { _, _, frames, abl -> OSStatus in
            let l = UnsafeMutableAudioBufferListPointer(abl)
            guard l.count >= 2, let a = l[0].mData?.assumingMemoryBound(to: Float.self), let b = l[1].mData?.assumingMemoryBound(to: Float.self) else { return noErr }
            g.render(a, b, Int(frames)); return noErr
        }
        e.attach(node); e.connect(node, to: e.mainMixerNode, format: fmt)
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers]); try? AVAudioSession.sharedInstance().setActive(true)
        do { try e.start(); engine = e; current = k } catch { current = "" }
    }

    /// the generator (runs on the audio thread)
    final class Gen: @unchecked Sendable {
        var target = 0.45
        private var kind = "rain", sr = 44100.0, gain = 0.0, t = 0, drop = 0.0, nextDrop = 0
        private var brown = [0.0, 0.0], p0 = [0.0, 0.0], p1 = [0.0, 0.0], p2 = [0.0, 0.0], one = [0.0, 0.0]
        private var bp: [Biquad] = [], lp500: [Biquad] = [], hp: [Biquad] = [], lp900: [Biquad] = []
        func reset(_ k: String, _ s: Double) {
            kind = k; sr = s; gain = 0; t = 0; drop = 0; nextDrop = 0
            bp = (0..<2).map { _ in Biquad("bp", 2600, 0.4, s) }; lp500 = (0..<2).map { _ in Biquad("lp", 500, 0.7, s) }
            hp = (0..<2).map { _ in Biquad("hp", 3500, 0.7, s) }; lp900 = (0..<2).map { _ in Biquad("lp", 900, 0.7, s) }
            brown = [0, 0]; p0 = [0, 0]; p1 = [0, 0]; p2 = [0, 0]; one = [0, 0]
        }
        func render(_ a: UnsafeMutablePointer<Float>, _ b: UnsafeMutablePointer<Float>, _ n: Int) {
            for i in 0..<n {
                let time = Double(t) / sr
                if kind == "rain" && t >= nextDrop { drop = 0.25 + Double.random(in: 0..<0.35); nextDrop = t + Int(sr * (0.01 + Double.random(in: 0..<0.05))) }
                drop *= pow(0.9965, 22050 / sr)
                gain += (target - gain) * (6 / (sr * 2.5))
                for ch in 0..<2 {
                    let w = Double.random(in: -1..<1)
                    brown[ch] = (brown[ch] + 0.02 * w) / 1.02
                    p0[ch] = 0.99765 * p0[ch] + w * 0.099046; p1[ch] = 0.963 * p1[ch] + w * 0.2965164; p2[ch] = 0.57 * p2[ch] + w * 1.0526913
                    let pink = (p0[ch] + p1[ch] + p2[ch] + w * 0.1848) * 0.11
                    var v: Double
                    switch kind {
                    case "rain": v = bp[ch].f(w * 0.5) * 1.21 + lp500[ch].f(brown[ch] * 3.5) * 0.5 + hp[ch].f(w * 0.5) * drop
                    case "wind":
                        let fc = 650 + 380 * sin(2 * .pi * 0.07 * time + Double(ch)); let al = exp(-2 * .pi * fc / sr)
                        one[ch] = (1 - al) * pink + al * one[ch]; v = one[ch] * (0.7 + 0.35 * sin(2 * .pi * 0.11 * time)) * 2.4
                    case "waves": v = lp900[ch].f(pink) * max(0, 0.6 + 0.55 * sin(2 * .pi * 0.085 * time)) * 1.6
                    default: v = lp900[ch].f(brown[ch] * 3.5) * 0.9
                    }
                    let s = Float(max(-1, min(1, v * gain * 0.67)))
                    if ch == 0 { a[i] = s } else { b[i] = s }
                }
                t += 1
            }
        }
    }
    final class Biquad {
        private let b0, b1, b2, a1, a2: Double
        private var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0
        init(_ type: String, _ f: Double, _ q: Double, _ sr: Double) {
            let w = 2 * .pi * f / sr, al = sin(w) / (2 * q), cw = cos(w), a0 = 1 + al
            switch type {
            case "bp": b0 = al / a0; b1 = 0; b2 = -al / a0
            case "hp": b0 = (1 + cw) / 2 / a0; b1 = -(1 + cw) / a0; b2 = (1 + cw) / 2 / a0
            default: b0 = (1 - cw) / 2 / a0; b1 = (1 - cw) / a0; b2 = (1 - cw) / 2 / a0
            }
            a1 = -2 * cw / a0; a2 = (1 - al) / a0
        }
        func f(_ x: Double) -> Double { let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y }
    }
}

struct AmbientSheet: View {
    @ObservedObject private var amb = Ambient.shared
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(tr("أصوات هادئة مع الاستماع")).font(F.amiri(24)).foregroundStyle(c.text)
            Text(tr("تعمل مع التلاوة وتساعد على التركيز وعزل الضوضاء حولك.")).font(F.plex(14)).foregroundStyle(c.muted)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(Ambient.kinds, id: \.key) { k in
                    let on = amb.current == k.key
                    Button { amb.toggle(k.key) } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Ico(name: k.icon, size: 30, color: on ? c.onGold : c.gold)
                            Text(k.name).font(F.plex(15, .bold)).foregroundStyle(on ? c.onGold : c.text).padding(.top, 6)
                            Text(k.sub).font(F.plex(12)).foregroundStyle(on ? c.onGold.opacity(0.8) : c.muted)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(16)
                        .background(RoundedRectangle(cornerRadius: 20).fill(on ? AnyShapeStyle(c.goldGradient) : AnyShapeStyle(LinearGradient(colors: [c.surface2, c.surface], startPoint: .top, endPoint: .bottom))))
                        .overlay(RoundedRectangle(cornerRadius: 20).stroke(on ? .clear : c.line))
                    }.buttonStyle(Press())
                }
            }
            HStack { Ico(name: "speaker.wave.2", size: 20).foregroundStyle(c.gold); Text(tr("مستوى الصوت")).font(F.plex(14, .medium)); Slider(value: $amb.volume, in: 5...100).tint(c.gold) }
            if !amb.current.isEmpty { GhostButton(title: tr("إيقاف الأصوات"), icon: "stop.fill") { amb.stop(); dismiss() } }
            Spacer()
        }.padding(22).background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
    }
}

// MARK: - الأذان

/// The adhan voices: the site's list (dashboard) or the two built-in ones.
@MainActor
enum Adhan {
    struct Voice: Hashable { let id: String, name: String, muezzin: String, url: String, fajr: String }
    static var voices: [Voice] {
        let site = (Repo.shared.data?.adhans ?? []).filter { !$0.url.isEmpty }.map { Voice(id: $0.id, name: $0.name, muezzin: $0.muezzin, url: $0.url, fajr: $0.fajr) }
        if !site.isEmpty { return site }
        return [Voice(id: "makkah", name: tr("أذان الحرم المكي"), muezzin: tr("الشيخ هاشم السقاف"), url: Repo.shared.data?.site.j["adhanUrl"].str.isEmpty == false ? Repo.shared.data!.site.j["adhanUrl"].str : "/Makaah Azan.mp3", fajr: ""),
                Voice(id: "madinah", name: tr("أذان الحرم النبوي"), muezzin: tr("الشيخ محمد قصاص"), url: "/wp-content/themes/bawazir-library-premium-v2/assets/adhan/madinah-qassas.mp3", fajr: "/wp-content/themes/bawazir-library-premium-v2/assets/adhan/madinah-qassas-fajr.mp3")]
    }
    static var voiceId: String { let v = Store.shared.str("adhanVoice", "makkah"); return voices.contains { $0.id == v } ? v : (voices.first?.id ?? "makkah") }
    static var voice: Voice? { voices.first { $0.id == voiceId } }
    static func setVoice(_ id: String) { Store.shared.set("adhanVoice", id); Task { await prepare(); Prayers.shared.schedule() } }
    static func url(_ fajr: Bool) -> URL? { guard let v = voice else { return nil }; return Repo.media(fajr && !v.fajr.isEmpty ? v.fajr : v.url) }

    /// iOS plays at most 30 s of a notification sound, from the app's Library/Sounds: the chosen voice is cut there once.
    static var soundsDir: URL { let d = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("Sounds"); try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d }
    static func soundName(_ fajr: Bool) -> String? {
        let n = "bz2-\(voiceId.filter { $0.isLetter || $0.isNumber })\(fajr && !(voice?.fajr.isEmpty ?? true) ? "-f" : "").caf"
        return FileManager.default.fileExists(atPath: soundsDir.appendingPathComponent(n).path) ? n : nil
    }
    // MARK: the iqama voice ("" = the usual alert sound)
    static var iqVoices: [Voice] { (Repo.shared.data?.iqamas ?? []).map { Voice(id: $0.id, name: $0.name, muezzin: $0.muezzin, url: $0.url, fajr: "") } }
    static var iqVoiceId: String { let v = Store.shared.str("iqamaVoice", ""); return iqVoices.contains { $0.id == v } ? v : "" }
    static var iqVoice: Voice? { iqVoices.first { $0.id == iqVoiceId } }
    static func setIqVoice(_ id: String) { Store.shared.set("iqamaVoice", id); Task { await prepare(); Prayers.shared.schedule() } }
    private static func iqFile(_ id: String) -> String { "bz2-iq-\(id.filter { $0.isLetter || $0.isNumber }).caf" }
    /// the iqama notification's sound: the chosen voice's first 30 s, once it is on the phone
    static func iqSoundName() -> String? {
        let id = iqVoiceId; guard !id.isEmpty else { return nil }
        return FileManager.default.fileExists(atPath: soundsDir.appendingPathComponent(iqFile(id)).path) ? iqFile(id) : nil
    }
    private static func prepareIqama() async {
        guard let v = iqVoice, let u = Repo.media(v.url) else { return }
        let dst = soundsDir.appendingPathComponent(iqFile(v.id))
        if FileManager.default.fileExists(atPath: dst.path) { return }
        guard let (tmp, r) = try? await URLSession.shared.download(from: u), (r as? HTTPURLResponse)?.statusCode == 200 else { return }
        let src = tmp.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".mp3"); try? FileManager.default.moveItem(at: tmp, to: src)
        await Task.detached { cut(src, dst) }.value
        try? FileManager.default.removeItem(at: src)
    }
    /// the whole adhan kept on the phone (the in-app adhan played from the internet: a slow or broken connection at the
    /// prayer time left the adhan screen «playing» in silence)
    static var fullDir: URL { let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("adhan"); try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); return d }
    nonisolated static func fullName(_ u: URL) -> String {
        var h: UInt64 = 1469598103934665603; for b in u.absoluteString.utf8 { h = (h ^ UInt64(b)) &* 1099511628211 }
        return String(h, radix: 36) + ".mp3"
    }
    static func full(_ u: URL) -> URL? { let f = fullDir.appendingPathComponent(fullName(u)); return FileManager.default.fileExists(atPath: f.path) ? f : nil }
    static func keepFull(_ u: URL) async { await AdhanFiles.shared.get(u) }
    /// the voice's files (its adhan, and its fajr adhan if it has one)
    static func files(_ v: Voice) -> [URL] { [v.url, v.fajr].filter { !$0.isEmpty }.compactMap { Repo.media($0) } }
    static func saved(_ v: Voice) -> Bool { let f = files(v); return !f.isEmpty && f.allSatisfy { full($0) != nil } }
    /// downloads a voice now (from the settings), its fajr adhan too
    static func download(_ v: Voice) { Task { for u in files(v) { await keepFull(u) } } }
    static func prepare() async {
        for f in [false, true] { if let u = url(f) { await keepFull(u) } }
        if let v = iqVoice, let u = Repo.media(v.url) { await keepFull(u) }
        await prepareIqama()
        // the quieter clips of older versions are removed once (they are rebuilt louder as «bz2-»)
        if let old = try? FileManager.default.contentsOfDirectory(atPath: soundsDir.path) { for f in old where f.hasPrefix("bz-") { try? FileManager.default.removeItem(at: soundsDir.appendingPathComponent(f)) } }
        for fajr in [false, true] {
            if fajr && (voice?.fajr.isEmpty ?? true) { continue }
            let n = "bz2-\(voiceId.filter { $0.isLetter || $0.isNumber })\(fajr ? "-f" : "").caf"
            let dst = soundsDir.appendingPathComponent(n)
            if FileManager.default.fileExists(atPath: dst.path) { continue }
            guard let u = url(fajr), let src = full(u) else { continue }
            await Task.detached { cut(src, dst) }.value
        }
        // then every other voice too, in the background (the chosen one is ready first): any voice picked later plays at
        // once, without internet
        Task {
            for v in voices { for u in files(v) { await keepFull(u) } }; for v in iqVoices { if let u = Repo.media(v.url) { await keepFull(u) } }
            // 18 Dec: every voice's 30 s as a notification sound too (small, IMA4): a test from the dashboard can sound any
            // adhan or iqama on this iPhone (iOS plays only sounds already on the phone)
            for v in voices { for fajr in [false, true] {
                if fajr && v.fajr.isEmpty { continue }
                let dst = soundsDir.appendingPathComponent("bz2-\(v.id.filter { $0.isLetter || $0.isNumber })\(fajr ? "-f" : "").caf")
                guard !FileManager.default.fileExists(atPath: dst.path), let u = Repo.media(fajr ? v.fajr : v.url), let src = full(u) else { continue }
                await Task.detached { cut(src, dst, compact: true) }.value
            } }
            for v in iqVoices {
                let dst = soundsDir.appendingPathComponent(iqFile(v.id))
                guard !FileManager.default.fileExists(atPath: dst.path), let u = Repo.media(v.url), let src = full(u) else { continue }
                await Task.detached { cut(src, dst, compact: true) }.value
            }
            // a voice removed or replaced in the dashboard: its old file leaves the phone (only once the site's list is known)
            guard Repo.shared.data != nil else { return }
            let keep = Set((voices.flatMap { files($0) } + iqVoices.compactMap { Repo.media($0.url) }).map { fullName($0) })
            for f in (try? FileManager.default.contentsOfDirectory(atPath: fullDir.path)) ?? [] where !keep.contains(f) && !f.hasSuffix(".part") {
                try? FileManager.default.removeItem(at: fullDir.appendingPathComponent(f))
            }
        }
    }
    /// the first 29 s (iOS plays at most 30 s in a notification), mono 44.1 kHz, made as loud as the recording allows — the peak
    /// raised to full scale and a gentle limiter on top (+4 dB), since a notification sounds at the ringer volume, below the
    /// media volume the adhan is heard at in the app — with a short fade at the end
    nonisolated static func cut(_ src: URL, _ dst: URL, compact: Bool = false) {
        let sr = 44100.0
        guard let inF = try? AVAudioFile(forReading: src) else { return }
        let inFmt = inF.processingFormat
        let outFmt = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: sr, channels: 1, interleaved: false)!
        let frames = AVAudioFrameCount(min(Double(inF.length), 29 * inFmt.sampleRate))
        guard let ib = AVAudioPCMBuffer(pcmFormat: inFmt, frameCapacity: frames), (try? inF.read(into: ib, frameCount: frames)) != nil,
              let conv = AVAudioConverter(from: inFmt, to: outFmt), let ob = AVAudioPCMBuffer(pcmFormat: outFmt, frameCapacity: AVAudioFrameCount(29 * sr + 2048)) else { return }
        var fed = false
        _ = conv.convert(to: ob, error: nil) { _, st in if fed { st.pointee = .endOfStream; return nil }; fed = true; st.pointee = .haveData; return ib }
        let n = Int(ob.frameLength), fade = min(n, Int(sr * 1.5))
        if let p = ob.floatChannelData?[0], n > 0 {
            var peak: Float = 0
            for i in 0..<n { peak = max(peak, abs(p[i])) }
            if peak > 0.0001 {
                // normalise to full scale (at most ×8), then +4 dB through a soft (tanh) limiter that never clips
                let g = min(8, 1 / peak) * 1.58, k: Float = tanh(1.58)
                for i in 0..<n { p[i] = tanh(p[i] * g) / k * 0.98 }
            }
            for i in 0..<fade { p[n - 1 - i] *= Float(i) / Float(fade) }
        }
        let tmp = dst.deletingPathExtension().appendingPathExtension("tmp.caf")
        try? FileManager.default.removeItem(at: tmp)
        // 18 Dec: the other voices (kept only for the dashboard's tests of any voice) in IMA4, a quarter of the size
        let settings: [String: Any] = compact ? [AVFormatIDKey: kAudioFormatAppleIMA4, AVSampleRateKey: sr, AVNumberOfChannelsKey: 1]
            : [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: sr, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false]
        guard let outF = try? AVAudioFile(forWriting: tmp, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false),
              (try? outF.write(from: ob)) != nil else { return }
        try? FileManager.default.moveItem(at: tmp, to: dst)
    }
}

/// The adhans saved on the phone (as most adhan apps do: downloaded once, then heard at once and without internet),
/// with how far each download has come for the settings.
@MainActor
final class AdhanFiles: ObservableObject {
    static let shared = AdhanFiles()
    /// url → 0…1 while it downloads
    @Published private(set) var progress: [String: Double] = [:]
    @Published private(set) var changed = 0
    private var running: [String: Task<Void, Never>] = [:]
    /// a voice's progress (its files together), nil when nothing of it is downloading
    func progress(_ v: Adhan.Voice) -> Double? {
        let f = Adhan.files(v); let p = f.compactMap { progress[$0.absoluteString] }
        guard !p.isEmpty else { return nil }
        return f.map { progress[$0.absoluteString] ?? (Adhan.full($0) != nil ? 1 : 0) }.reduce(0, +) / Double(f.count)
    }
    func get(_ u: URL) async {
        if Adhan.full(u) != nil { return }
        let k = u.absoluteString
        if let t = running[k] { await t.value; return }
        let t = Task { @MainActor in
            progress[k] = 0
            defer { progress[k] = nil; running[k] = nil; changed += 1 }
            guard let (bytes, r) = try? await URLSession.shared.bytes(from: u), (r as? HTTPURLResponse)?.statusCode == 200 else { return }
            let total = Double(max(1, r.expectedContentLength))
            let dst = Adhan.fullDir.appendingPathComponent(Adhan.fullName(u)), tmp = dst.appendingPathExtension("part")
            FileManager.default.createFile(atPath: tmp.path, contents: nil)
            guard let h = try? FileHandle(forWritingTo: tmp) else { return }
            var buf = Data(); buf.reserveCapacity(1 << 16); var got = 0.0, shown = 0.0
            do {
                for try await b in bytes {
                    buf.append(b)
                    if buf.count >= 1 << 16 {
                        try h.write(contentsOf: buf); got += Double(buf.count); buf.removeAll(keepingCapacity: true)
                        if got / total - shown > 0.02 { shown = got / total; progress[k] = min(0.99, shown) }
                    }
                }
                try h.write(contentsOf: buf); try h.close()
            } catch { try? h.close(); try? FileManager.default.removeItem(at: tmp); return }
            try? FileManager.default.removeItem(at: dst); try? FileManager.default.moveItem(at: tmp, to: dst)
            var rv = URLResourceValues(); rv.isExcludedFromBackup = true; var d = dst; try? d.setResourceValues(rv)
        }
        running[k] = t
        await t.value
    }
}

/// The whole adhan, played in the app (from the adhan notification, or «تجربة»).
@MainActor
final class AdhanPlayer: ObservableObject {
    static let shared = AdhanPlayer()
    @Published private(set) var playing = false
    private let player = AVPlayer()
    private var obs: NSObjectProtocol?
    /// which voice is sounding: the adhan's id, or "iq:<id>" for an iqama voice
    @Published private(set) var what = ""
    func playIqama(_ v: Adhan.Voice) {
        guard let u = Repo.media(v.url) else { return }
        start(u); what = "iq:" + v.id
    }
    /// at: go on from this second (the adhan was already sounding from its notifications when the person opened it)
    func play(fajr: Bool, at: Double = 0) {
        guard let u = Adhan.url(fajr) else { return }
        start(u, at: at); what = Adhan.voiceId
    }
    /// the sound is coming out (false while it is still loading)
    @Published private(set) var sounding = false
    /// the phone's media volume is (almost) off: the adhan in the app is heard at the media volume, not the ringer's
    @Published private(set) var quiet = false
    private var volKVO: NSKeyValueObservation?, stKVO: NSKeyValueObservation?
    private var gen = 0
    private func start(_ u: URL, at: Double = 0) {
        AudioPlayer.shared.pause(); AyahPlayer.shared.stop()
        if VideoEngine.shared.playing { VideoEngine.shared.pause() }
        let ses = AVAudioSession.sharedInstance()
        try? ses.setCategory(.playback, mode: .default); try? ses.setActive(true)
        quiet = ses.outputVolume < 0.12
        volKVO = ses.observe(\.outputVolume, options: [.new]) { [weak self] s, _ in let v = s.outputVolume; Task { @MainActor in self?.quiet = v < 0.12 } }
        // the copy on the phone first; from the internet only until it has been saved (saved now for next time)
        let local = Adhan.full(u)
        if local == nil { Task { await Adhan.keepFull(u) } }
        gen += 1; let g = gen
        play(local ?? u, at: at)
        playing = true; sounding = false
        // not sounding after 8 s (a broken connection): the whole adhan is tried again, from the copy on the phone if it arrived
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 8_000_000_000)
            guard let self, self.gen == g, self.playing, !self.sounding else { return }
            self.play(Adhan.full(u) ?? u, at: at)
        }
    }
    private func play(_ u: URL, at: Double = 0) {
        let item = AVPlayerItem(url: u)
        stKVO = player.observe(\.timeControlStatus, options: [.new]) { [weak self] p, _ in
            let on = p.timeControlStatus == .playing
            Task { @MainActor in if on { self?.sounding = true } }
        }
        player.automaticallyWaitsToMinimizeStalling = false
        player.replaceCurrentItem(with: item)
        if at > 1 { player.seek(to: CMTime(seconds: at, preferredTimescale: 600)) }
        player.playImmediately(atRate: 1)
        if let o = obs { NotificationCenter.default.removeObserver(o) }
        obs = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in Task { @MainActor in self?.playing = false; self?.sounding = false } }
    }
    func stop() { gen += 1; player.pause(); player.replaceCurrentItem(with: nil); playing = false; sounding = false; what = ""; volKVO = nil }
}

struct AdhanKey: Identifiable { let key: String; var iqama = false; var id: String { key + (iqama ? "-iq" : "") } }
struct VoiceKey: Identifiable { let k: String; var id: String { k } }

/// «صلِّ على محمد ﷺ» / «قيام الليل» opened from its notification: Sheikh Badr al-Turki's whole recording plays at once (the
/// notification sounds only its first 30 s), with its progress, the hadith, play / pause and close — as on Android.
struct ReminderScreen: View {
    let k: String
    @EnvironmentObject var prayers: Prayers
    @ObservedObject private var rv = ReminderVoice.shared
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var pulse = false
    private var qiyam: Bool { k == "qiyam" }
    private func close() { rv.stop(); UIState.shared?.voice = nil; dismiss() }
    var body: some View {
        let playing = rv.playing == k
        ZStack(alignment: .topLeading) {
            RadialGradient(colors: [c.gold.opacity(0.14), c.bg], center: .center, startRadius: 10, endRadius: 600).ignoresSafeArea()
            ScrollView {
                VStack(spacing: 6) {
                    Ico(name: qiyam ? "moon" : "heart", size: 30).foregroundStyle(c.gold).frame(width: 64, height: 64).background(Circle().fill(c.gold.opacity(0.16)))
                    Text(qiyam ? tr("الثلث الأخير من الليل") : tr("تذكير")).font(F.plex(17)).foregroundStyle(c.muted).padding(.top, 14)
                    Text(qiyam ? tr("قيام الليل") : tr("صلِّ على محمد ﷺ")).font(F.amiri(44)).foregroundStyle(c.gold).multilineTextAlignment(.center)
                    if qiyam, let t = prayers.extras().first(where: { $0.key == "qiyam" }) { Text(Fmt.time(t.time)).font(F.plex(15)).foregroundStyle(c.muted) }
                    // play / pause, with the recording's progress around it
                    TimelineView(.periodic(from: .now, by: 0.2)) { _ in
                        let prog = playing ? rv.progress : 0
                        ZStack {
                            Circle().stroke(c.text.opacity(0.1), lineWidth: 5)
                            Circle().trim(from: 0, to: prog).stroke(c.gold, style: StrokeStyle(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90))
                            Button { if playing { rv.stop() } else { rv.full(k) } } label: {
                                Ico(name: playing ? "pause.fill" : "play.fill", size: 46).foregroundStyle(c.onGold).frame(width: 108, height: 108).background(Circle().fill(c.goldGradient))
                                    .scaleEffect(playing && pulse ? 1.06 : 1)
                            }.buttonStyle(.plain).accessibilityLabel(playing ? tr("إيقاف") : tr("استماع"))
                        }.frame(width: 140, height: 140)
                    }.padding(.top, 30)
                    Text(playing ? tr("إيقاف") : tr("استماع مرة أخرى")).font(F.plex(17, .semibold)).foregroundStyle(c.text).padding(.top, 16)
                    Text(tr("إمام الحرم المكي")).font(F.plex(12.5, .semibold)).foregroundStyle(c.gold2).padding(.top, 6)
                    Text(tr("الشيخ د. بدر بن محمد التركي")).font(F.plex(14)).foregroundStyle(c.faint.mix(c.muted, 0.5))
                    Hadith(words: qiyam ? tr("«ينزل ربُّنا تبارك وتعالى كلَّ ليلةٍ إلى السماء الدنيا حين يبقى ثلثُ الليل الآخر، يقول: من يدعوني فأستجيب له، من يسألني فأعطيه، من يستغفرني فأغفر له» متفق عليه")
                                            : tr("«من صلّى عليَّ واحدةً صلّى الله عليه عشرًا» رواه مسلم")).padding(.top, 26)
                    GhostButton(title: tr("إغلاق")) { close() }.frame(minWidth: 160).padding(.top, 22)
                }.padding(24).frame(maxWidth: 440).frame(maxWidth: .infinity).padding(.top, 70)
            }
            Button { close() } label: { Ico(name: "xmark", size: 21.6).foregroundStyle(c.text).frame(width: 44, height: 44).contentShape(Rectangle()) }
                .padding(12).accessibilityLabel(tr("إغلاق"))
        }
        .environment(\.layoutDirection, L.dir)
        .onAppear { rv.full(k); withAnimation(.easeInOut(duration: 1.1).repeatForever()) { pulse = true } }
        .onDisappear { rv.stop() }
    }
}

/// «حان وقت إقامة صلاة …» with the hadith, full screen (opened from the iqama notification), as on Android.
struct IqamaScreen: View {
    let key: String
    @EnvironmentObject var prayers: Prayers
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    private var name: String { prayers.forDay().first { $0.key == key }?.name ?? "" }
    @ObservedObject private var ap = AdhanPlayer.shared
    private func close() { if ap.what.hasPrefix("iq:") { ap.stop() }; UIState.shared?.adhan = nil; dismiss() }
    var body: some View {
        ZStack(alignment: .topLeading) {
            RadialGradient(colors: [c.gold.opacity(0.14), c.bg], center: .center, startRadius: 10, endRadius: 600).ignoresSafeArea()
            ScrollView {
                VStack(spacing: 6) {
                    Ico(name: "bell", size: 30).foregroundStyle(c.gold).frame(width: 64, height: 64).background(Circle().fill(c.gold.opacity(0.18)))
                    Text(tr("حان وقت إقامة صلاة")).font(F.plex(18)).foregroundStyle(c.muted).padding(.top, 14)
                    Text(name).font(F.amiri(52)).foregroundStyle(c.gold)
                    Hadith(words: tr("«إذا أُقيمَت الصلاةُ فلا تأتوها تَسْعَوْن، وأْتوها تمشون، وعليكم السَّكينة، فما أدركتم فصلُّوا، وما فاتكم فأتِمُّوا»")).padding(.top, 22)
                    if let v = Adhan.iqVoice {
                        let on = ap.playing && ap.what == "iq:" + v.id
                        GhostButton(title: on ? tr("إيقاف") : tr("استماع للإقامة"), icon: on ? "stop.fill" : "play.fill") { if on { ap.stop() } else { ap.playIqama(v) } }.padding(.top, 18)
                    }
                    GoldButton(title: tr("حسنًا"), icon: nil) { close() }.frame(minWidth: 180).padding(.top, 22)
                }.padding(24).frame(maxWidth: 440).frame(maxWidth: .infinity).padding(.top, 70)
            }
            Button { close() } label: { Ico(name: "xmark", size: 21.6).foregroundStyle(c.text).frame(width: 44, height: 44).contentShape(Rectangle()) }
                .padding(12).accessibilityLabel(tr("إغلاق"))
        }
        .environment(\.layoutDirection, L.dir)
    }
}

/// «حان الآن موعد صلاة …» (opened from the adhan notification): stop the adhan or play it; «test» tries the chosen voice.
struct AdhanScreen: View {
    let key: String
    @ObservedObject private var ap = AdhanPlayer.shared
    @EnvironmentObject var prayers: Prayers
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var pulse = false
    private var test: Bool { key == "test" }
    private var name: String {
        if test { return tr("الأذان") }
        if key == "dhuhr" && Calendar.current.component(.weekday, from: Date()) == 6 { return tr("الجمعة") }
        return prayers.forDay().first { $0.key == key }?.name ?? ""
    }
    var body: some View {
        ZStack(alignment: .topLeading) {
            RadialGradient(colors: [c.gold.opacity(0.14), c.bg], center: .center, startRadius: 10, endRadius: 600).ignoresSafeArea()
            ScrollView {
                VStack(spacing: 6) {
                    Text(test ? tr("تجربة") : tr("حان الآن موعد صلاة")).font(F.plex(18)).foregroundStyle(c.muted)
                    Text(name).font(F.amiri(56)).foregroundStyle(c.gold)
                    Text(prayers.place).font(F.plex(15)).foregroundStyle(c.muted).padding(.bottom, 30)
                    Button { if ap.playing { ap.stop() } else { ap.play(fajr: key == "fajr") } } label: {
                        Ico(name: ap.playing ? "pause.fill" : "play.fill", size: 52.8).foregroundStyle(c.onGold).frame(width: 120, height: 120).background(Circle().fill(c.goldGradient))
                            .scaleEffect(ap.playing && pulse ? 1.08 : 1)
                    }.buttonStyle(.plain).accessibilityLabel(ap.playing ? tr("إيقاف الأذان") : tr("تشغيل الأذان"))
                    Text(ap.playing ? tr("إيقاف الأذان") : tr("تشغيل الأذان")).font(F.plex(18, .semibold)).foregroundStyle(c.text).padding(.top, 20)
                    if let v = Adhan.voice { Text("\(v.name) · \(v.muezzin)").font(F.plex(14)).foregroundStyle(c.faint).padding(.top, 4) }
                    if ap.playing && !ap.sounding { HStack(spacing: 8) { ProgressView().tint(c.gold); Text(tr("جارٍ تحميل الأذان…")).font(F.plex(14)).foregroundStyle(c.muted) }.padding(.top, 10) }
                    if ap.playing && ap.quiet { Label(tr("صوت الوسائط منخفض — ارفع الصوت من أزرار الجانب لتسمع الأذان"), systemImage: "speaker.slash.fill").font(F.plex(14, .semibold)).foregroundStyle(c.gold).multilineTextAlignment(.center).padding(.top, 10) }
                    Hadith(words: tr("«إذا سَمِعتُمُ النِّداءَ، فقولوا مِثلَ ما يقولُ المُؤَذِّنُ»")).padding(.top, 26)
                }.padding(24).frame(maxWidth: 440).frame(maxWidth: .infinity).padding(.top, 70)
            }
            // the close button above the scrolling page (it sat under it, and taps went to the page)
            Button { ap.stop(); UIState.shared?.adhan = nil; dismiss() } label: { Ico(name: "xmark", size: 21.6).foregroundStyle(c.text).frame(width: 44, height: 44).contentShape(Rectangle()) }
                .padding(12).accessibilityLabel(tr("إغلاق"))
        }
        .environment(\.layoutDirection, L.dir)
        .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { pulse = true } }
    }
}

struct Hadith: View {
    let words: String
    @Environment(\.pal) private var c
    var body: some View {
        VStack(spacing: 6) {
            (Text(tr("قال رسول الله ﷺ: ")).foregroundColor(c.gold) + Text(words).foregroundColor(c.text)).font(F.amiri(20, bold: false)).multilineTextAlignment(.center).lineSpacing(10)
                .padding(.horizontal, 20).padding(.vertical, 18).frame(maxWidth: .infinity)
                .background(RoundedRectangle(cornerRadius: 24).fill(c.gold.opacity(0.09))).overlay(RoundedRectangle(cornerRadius: 24).stroke(c.gold.opacity(0.35)))
            Text(tr("متفق عليه")).font(F.plex(13)).foregroundStyle(c.muted)
        }
    }
}
