import SwiftUI
import UserNotifications

private struct TabDef { let key: String, label: String, icon: String, sec: String? }
private var TAB_DEFS: [TabDef] { [
    TabDef(key: "home", label: tr("الرئيسية"), icon: "home", sec: nil), TabDef(key: "recitations", label: tr("التلاوات"), icon: "mic", sec: "recitations"),
    TabDef(key: "quran", label: tr("المصحف"), icon: "book", sec: "mushaf"), TabDef(key: "adhkar", label: tr("الأذكار"), icon: "beads", sec: "adhkar"),
    TabDef(key: "community", label: tr("المجتمع"), icon: "chat", sec: "community"), TabDef(key: "library", label: tr("مكتبتي"), icon: "library", sec: nil),
    TabDef(key: "fiqh", label: tr("الدروس"), icon: "scroll", sec: "fiqh"), TabDef(key: "live", label: tr("مباشر"), icon: "live", sec: "live"),
    TabDef(key: "timeline", label: tr("الخط الزمني"), icon: "clock", sec: "timeline"), TabDef(key: "about", label: tr("عن الشيخ"), icon: "user", sec: "about"),
    TabDef(key: "prayer", label: tr("الصلاة"), icon: "clock", sec: "prayer"),
] }

private struct TabActiveKey: EnvironmentKey { static let defaultValue = true }
extension EnvironmentValues {
    /// false while this tab is kept alive behind another one (or under a pushed screen): live video pauses
    var tabActive: Bool { get { self[TabActiveKey.self] } set { self[TabActiveKey.self] = newValue } }
}

struct RootView: View {
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var ui: UIState
    @EnvironmentObject var player: AudioPlayer
    @EnvironmentObject var store: Store
    @Environment(\.pal) private var c
    /// screenshot runs in the simulator (CI): open this screen straight away, no intro or onboarding
    static let shot = ProcessInfo.processInfo.environment["BZ_ROUTE"]
    /// what lasts for the whole run of the app, though the screen is drawn again (a language change): the intro and What's New, once
    static var introDone = false, wnSettled = false
    static let launchedAt = Date()
    @State private var intro = (RootView.shot == nil && !RootView.introDone) || RootView.shot == "intro"
    /// the intro is decided once, from the saved copy of the site at the opening; the site's newer word only fades it out
    @State private var introAtStart = Repo.shared.data?.site.introOn != false
    /// no intro: the app comes up from the opening colour softly instead of at once
    @State private var rise = RootView.shot == nil && !RootView.introDone && Repo.shared.data?.site.introOn == false
    @State private var onboard = RootView.shot == nil && !UserDefaults.standard.bool(forKey: "onboarded")
    @State private var wnExisting = WhatsNew.existingUser()
    /// tests only: «تعديل الملف الشخصي» opened straight away (BZ_ROUTE=editprofile)
    @State private var shotEdit = false
    @State private var wnDone = RootView.wnSettled
    @State private var wnWaitOver = false
    @State private var barH: CGFloat = 70
    /// the keyboard is up: the tab bar steps aside (it does not ride on top of the keyboard), as on Android
    @State private var kb = false
    @State private var opened: [String] = []

    private var tabs: [TabDef] {
        let s = repo.data?.site
        let chosen = (s?.tabs ?? ["home", "recitations", "quran", "adhkar", "community"]).compactMap { k in TAB_DEFS.first { $0.key == k } }
            .filter { t in (t.sec == nil || s?.sec(t.sec!) != false) && (t.sec != "mosques" || mosquesOn) }.prefix(5)
        return Array(chosen.isEmpty ? [TAB_DEFS[0]] : Array(chosen))
    }

    private func openSite(_ u: URL) { openSiteLink(u) }

    var body: some View {
        ZStack {
            Backdrop()
            NavigationStack(path: $ui.path) {
                VStack(spacing: 0) {
                    TopBar(home: ui.tab == "home", tab: true, title: TAB_DEFS.first { $0.key == ui.tab }?.label ?? "")
                    // the tabs already opened stay alive (switching back is instant, the scroll position is kept)
                    ZStack {
                        ForEach(opened, id: \.self) { k in
                            let on = k == ui.tab
                            screen(k).opacity(on ? 1 : 0).allowsHitTesting(on).accessibilityHidden(!on).environment(\.tabActive, on && ui.path.isEmpty && !intro)
                        }
                    }.frame(maxHeight: .infinity)
                    // 12 Dec: no cross-fade between tabs — fading a whole tab (the home with the live card's blurred poster,
                    // its shadow and the stream) redrew it off-screen every frame and the switch stuttered; it is instant now
                }
                .safeAreaInset(edge: .bottom, spacing: 0) { Color.clear.frame(height: kb ? 0 : barH) }
                .background(Backdrop())
                .toolbar(.hidden, for: .navigationBar)
                .navigationDestination(for: Route.self) { r in
                    VStack(spacing: 0) {
                        if !ui.videoFull { TopBar(home: false, tab: false, title: title(r)) }
                        pushed(r).frame(maxHeight: .infinity)
                    }
                    // every screen ends above the tab bar: its last row can be scrolled into view and stays there
                    .safeAreaInset(edge: .bottom, spacing: 0) { Color.clear.frame(height: ui.videoFull || kb ? 0 : barH) }
                    .toolbar(.hidden, for: .navigationBar).background(Backdrop())
                }
            }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in kb = true }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in kb = false }
            .overlay(alignment: .bottom) {
                // a video in full screen covers everything: no tab bar, no mini player on top of it
                if !ui.videoFull && !kb {
                    VStack(spacing: 0) {
                        if repo.offline { Text(tr("بدون اتصال — نعرض آخر بيانات محفوظة")).font(F.plex(11.5)).foregroundStyle(c.muted).frame(maxWidth: .infinity).padding(4).background(c.surface) }
                        if player.current != nil { MiniPlayer() }
                        bottomBar
                    }
                    .background(GeometryReader { g in Color.clear.onAppear { barH = g.size.height }.onChange(of: g.size.height) { barH = $0 } })
                }
            }
            if ui.drawer { DrawerView() }
            DownloadPill().padding(.bottom, 160)
            if let t = ui.toast {
                VStack { Spacer(); Text(t).font(F.plex(14, .medium)).foregroundStyle(c.text).padding(.horizontal, 18).padding(.vertical, 11)
                    .background(Capsule().fill(c.surface3)).overlay(Capsule().stroke(c.line)).padding(.bottom, 160) }.transition(.opacity).allowsHitTesting(false)
            }
            // «الجديد في بدر التلاوات» once after an update, then the dashboard's message (never both at once). It is laid under
            // the intro, so the intro fades out into it (the home screen does not show for a moment between them) — as on Android.
            // the intro skipped before the site has answered: wait for its word (a moment, at most 2 s) on the intro's colour, so
            // a What's New sent again from the dashboard comes straight after the intro, not over the home screen a moment later
            let decided = repo.fresh || wnWaitOver || RootView.shot != nil
            // What's New is decided from the saved copy of the site at once: nothing is waited for on a blank screen, the app opens
            // straight on the home page when it was already seen (one sent again from the dashboard shows at the next opening)
            let showWn = RootView.shot?.hasPrefix("whatsnew") == true ? !wnDone : (repo.data != nil && !wnDone && RootView.shot == nil && WhatsNew.shouldShow(repo.data?.site, existing: wnExisting))
            if let m = repo.data?.site.maintenance, m.on, ProcessInfo.processInfo.environment["BZ_NOMAINT"] != "1" { Maintenance(title: m.title, message: m.message) }
            else {
                if showWn && !onboard { WhatsNewView(ready: !(intro && (introAtStart || RootView.shot == "intro"))) { go in wnDone = true; RootView.wnSettled = true; go?() }.transition(.identity) }
                if intro && (introAtStart || RootView.shot == "intro") { IntroView(stop: repo.data?.site.introOn == false && RootView.shot != "intro") { RootView.introDone = true; withAnimation(.easeOut(duration: 0.5)) { intro = false } } }
                if rise { Color("LaunchNeutral").ignoresSafeArea().transition(.opacity).allowsHitTesting(false).task { try? await Task.sleep(nanoseconds: 60_000_000); withAnimation(.easeOut(duration: 0.45)) { rise = false } } }
                else if onboard { Onboarding { withAnimation { onboard = false } } }
                else if decided, !showWn, let s = repo.data?.site, RootView.shot == nil { AppMessages(site: s) }
            }
        }
        .fullScreenCover(isPresented: $ui.playerOpen) { PlayerView() }
        .fullScreenCover(item: $ui.adhan) { a in if a.iqama { IqamaScreen(key: a.key) } else { AdhanScreen(key: a.key) } }
        .fullScreenCover(item: $ui.voice) { v in ReminderScreen(k: v.k) }
        // 10 Dec: a shared link (bawazirquran.com/track/…, /reciter/…, /community/p/…) opens its own screen in the app
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { a in if let u = a.webpageURL { openSite(u) } }
        // the simulator checks only (10 Dec): a shared link (BZ_LINK) or a notification's tap (BZ_NOTICE, its JSON) on launch
        .task {
            let e = ProcessInfo.processInfo.environment
            if let l = e["BZ_LINK"], let u = URL(string: l) { openSite(u) }
            if let j = e["BZ_NOTICE"], let d = j.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { AppDelegate.noticeTap(o) }
        }
        .onOpenURL { u in
            if u.scheme == "https" || u.scheme == "http" { openSite(u); return }
            // from the home-screen widgets: badr://prayer · badr://ayah/s/a · badr://player · badr://adhkar
            guard u.scheme == "badr" else { return }
            let p = [u.host ?? ""] + u.pathComponents.filter { $0 != "/" }
            ui.drawer = false; ui.sheet = nil
            if p[0] != "player" && p[0] != "play" { ui.playerOpen = false }
            switch p[0] {
            case "prayer": ui.go(.prayer)
            case "adhkar", "adhkarEve": ui.go(.adhkar)
            case "wird": ui.sheet = .wird
            case "mushaf": ui.tab = "quran"; ui.path = []
            case "player": if player.current != nil { ui.playerOpen = true } else { ui.go(.recitations) }
            case "play": if p.count >= 2, let t = repo.track(p[1].removingPercentEncoding ?? p[1]) { player.play(t); ui.playerOpen = true } else { ui.go(.recitations) }
            case "ayah": if p.count >= 3, let s = Int(p[1]), let a = Int(p[2]), (1...114).contains(s) { ui.tab = "quran"; ui.path = []; openInMushaf(s, a) }
            // the widgets of the Two Holy Mosques (7 Dec): the live stream of a mosque, a prayer to watch, their row of prayers
            case "live": ui.go(.liveAt(p.count >= 2 && p[1] == "md" ? "md" : "mk"))
            case "watchid": if p.count >= 2 { ui.openWatch(p[1].removingPercentEncoding ?? p[1]) }
            case "haram": RecKind.haram()
            default: ui.go(.home)
            }
        }
        .bzSheet(item: $ui.menuFor) { t in TrackMenu(t: t).presentationDetents([.medium, .large]) }
        .bzSheet(item: $ui.sheet) { k in sheetView(k).presentationDetents([.large]) }
        .bzSheet(isPresented: $shotEdit) { EditProfileSheet() }
        .animation(.easeInOut(duration: 0.3), value: ui.drawer)
        // (What's New) the site's word is waited for 2 s at most after the intro
        .task(id: intro) { if !intro && !repo.fresh { try? await Task.sleep(nanoseconds: 2_000_000_000); withAnimation(.easeOut(duration: 0.3)) { wnWaitOver = true } } }
        .onChange(of: repo.fresh) { f in if f && !intro { withAnimation(.easeOut(duration: 0.3)) { wnWaitOver = true } } }
        // decided once a run (as on Android): not to be shown now, it does not pop up later over the home page
        // settled only once the site has answered (or the 2 s wait is over): settled on the saved copy at once, a round sent
        // again from the dashboard waited for the next launch
        .task(id: "\(repo.data != nil) \(repo.fresh) \(wnWaitOver)") { _ = RootView.launchedAt; if RootView.shot == nil, repo.data != nil, repo.fresh || wnWaitOver, !wnDone, !WhatsNew.shouldShow(repo.data?.site, existing: wnExisting) { wnDone = true; RootView.wnSettled = true } }
        // the dashboard's «إعادة العرض للجميع»: the app opens on its saved copy of the site, and the new round comes with the
        // fresh copy a few seconds later — it was decided on the old one and the screen waited for the next launch. A new
        // round that arrives in the first minute after launch is shown now.
        .onChange(of: WhatsNew.key(repo.data?.site)) { _ in
            if RootView.shot == nil, wnDone, Date().timeIntervalSince(RootView.launchedAt) < 60, WhatsNew.shouldShow(repo.data?.site, existing: wnExisting) { RootView.wnSettled = false; wnDone = false }
        }
        .task {
            #if targetEnvironment(simulator)
            // the CI's screenshots of the community as a signed-in test member (never in a real build)
            let env = ProcessInfo.processInfo.environment
            if let l = env["BZ_LOGIN"], let p = env["BZ_PASS"], !l.isEmpty { try? await Community.shared.login(l, p) }
            #endif
            await repo.refresh(); WidgetBridge.tracks(); WidgetBridge.haram(); NoticeFeed.collectDelivered(); if let t = repo.data?.site.defaultTheme { store.applyDefaultTheme(t) }
            if RootView.shot != nil, let th = ProcessInfo.processInfo.environment["BZ_THEME"], !th.isEmpty { store.theme = th }
            if let r = RootView.shot { openShot(r) }
        }
        .onAppear { if !opened.contains(ui.tab) { opened.append(ui.tab) } }
        // the last three tabs stay alive: more of them made every change redraw many hidden pages
        .onChange(of: ui.tab) { t in opened.removeAll { $0 == t }; opened.append(t); if opened.count > 3 { opened.removeFirst(opened.count - 3) } }
        // a new colour: only the open tab is drawn again now, the others when they are opened
        .onChange(of: store.theme) { _ in opened = [ui.tab] }
        .onChange(of: ui.tab) { t in Repo.shared.page = TAB_DEFS.first { $0.key == t }?.label ?? tr("الرئيسية"); Repo.shared.event("page", ["pageLabel": Repo.shared.page]) }
    }

    private func openShot(_ r: String) {
        let d = repo.data
        let firstAudio = d?.recitations.first { !$0.isVideo }
        switch r {
        case "readIndex": ui.path = [.readIndex]
        case "read": if let k = d?.readableTracks.keys.sorted().first { ui.path = [.read("track", k)] }
        case "maker": ui.path = [.maker(0, 0)]
        case "listen": ui.path = [.listen]
        case "mushaf": ui.path = [.mushaf]
        case "compose": ui.path = [.compose("")]
        // Community 2.0 with the sample community (BZ_DEMO=1, BZ_FEATURES=all): the composer's states, a feed of sample posts
        // (polls, a thread, ALT, an edited post), the bookmarks, a tag, the trends, a thread, an edit history, the share menu
        case "cmpreview", "cmpreviewimg", "cmcompose", "cmcompose2", "cmthreadc", "cmvideo", "cmpoll", "cmmention", "cmalt", "cmdrafts", "cmleave": ui.path = [.compose("new")]
        case "cmfeed", "cmfeed2": ui.go(.community)
        case "cmbookmarks": ui.path = [.cm("bookmarks")]
        case "cmtag": ui.path = [.cm("tag:رمضان")]
        case "cmtrends": ui.path = [.cm("search")]
        case "cmthread": ui.path = [.thread(106)]
        case "cmedits", "cmmenu": ui.path = [.thread(104)]
        case "cmshare": ui.path = [.thread(102)]
        case "heldsheet": ui.path = [.compose("")]
        case "editprofile": shotEdit = true
        // a recitation playing below, the mushaf open over it («بصوت» shows its sheikh)
        case "mushafplay": if let t = repo.track(ProcessInfo.processInfo.environment["BZ_TRACK"] ?? "") { player.play(t); ui.path = [.mushaf] }
        // tests: «اقرأ واستمع» following a recitation from a given second (BZ_TRACK, BZ_AT)
        case "readplay":
            // the data may come a little after the first refresh on a slow run: tried again for half a minute
            let id = ProcessInfo.processInfo.environment["BZ_TRACK"] ?? "", at = Double(ProcessInfo.processInfo.environment["BZ_AT"] ?? "")
            Task { @MainActor in
                for _ in 0 ..< 15 {
                    if let t = repo.track(id) { player.play(t, startAt: at); ui.path = [.read("track", t.id)]; return }
                    try? await Task.sleep(nanoseconds: 2_000_000_000); await repo.refresh()
                }
            }
        case "search": ui.path = [.search]
        case "surah": ui.path = [.surah(18)]
        case "watch": if let v = d?.recitations.first(where: { $0.isVideo }) { ui.path = [.watch(v.id)] }
        case "clipfonts": if let v = d?.recitations.first(where: { $0.isVideo }) { ui.path = [.clip(v.id)] }
        case "clip": if let v = d?.recitations.first(where: { $0.isVideo && d?.readableTracks[$0.id] != nil }) ?? d?.recitations.first(where: { $0.isVideo }) { ui.path = [.clip(v.id)] }
        case "reciter": if let r = d?.reciters.first { ui.path = [.reciter(r.id)] }
        case "collection": if let c = repo.collections().first { ui.path = [.collection(c.id)] }
        case "player": if let t = firstAudio { player.play(t); ui.playerOpen = true }
        case "drawer": ui.drawer = true
        case "wird": ui.sheet = .wird
        case "ambient": ui.sheet = .ambient
        case "blocked": ui.path = [.blocked]
        case "widgets": ui.path = [.widgets]
        case "imams": ui.path = [.imams("mk")]
        case "imamsMd": ui.path = [.imams("md")]
        case "imamAlerts": ui.path = [.imamAlerts]
        case "mosques": if mosquesOn { ui.path = [.mosques] }
        case "friday": ui.adhkarTab = "friday"; ui.go(.adhkar)
        case "fadail": ui.path = [.fadail]
        case "studio": ui.path = [.widgets, .widgetStudio]
        case "liveMd": ui.path = [.liveAt("md")]
        case "lang": ui.sheet = .lang
        // the place found as each start finds it (the tests' cities: loc.txt), then the prayer page
        case "locate": Task { await Prayers.shared.relocateIfStale() }; if let t = Route.tab("prayer") { ui.go(t) }
        // tests: what iOS will deliver (pending.txt: each alert, its time and whether it sounds), then the prayer page
        // tests: the next prayer's adhan «already came» a minute and a half earlier (at the old place), then the schedule again:
        // it must not be there twice (pending.txt shows the schedule after)
        case "pendingMoved":
            if let nx = Prayers.shared.next() { Prayers.testFired(nx, minutesBefore: Int(ProcessInfo.processInfo.environment["BZ_MOVEDMIN"] ?? "") ?? 0) }
            fallthrough
        case "pending":
            Prayers.shared.schedule(); if let t = Route.tab("prayer") { ui.go(t) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
                do { let rs = Prayers.lastPlan
                    let f = DateFormatter(); f.dateFormat = "MM-dd HH:mm"; f.timeZone = .current
                    let lines = rs.map { r -> (Date, String) in
                        let d = (r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate() ?? .distantFuture
                        return (d, "\(f.string(from: d))  \(r.identifier)  sound=\(r.content.sound == nil ? "none" : "yes")  \(r.content.interruptionLevel == .timeSensitive ? "TS" : "active")  \(r.content.title)")
                    }.sorted { $0.0 < $1.0 }.map(\.1)
                    let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                    try? ("count=\(rs.count)\n" + lines.joined(separator: "\n")).write(to: dir.appendingPathComponent("pending.txt"), atomically: true, encoding: .utf8)
                }
            }
        case "prayerSettings": ui.sheet = .prayer
        case "quranSearch": ui.go(.quran)
        case "voiceQiyam": ui.voice = VoiceKey(k: "qiyam")
        case "prayerRemind": Prayers.shared.setMode("qiyam", "notify"); ui.sheet = .prayer
        case "adhan": ui.adhan = AdhanKey(key: "fajr")
        default: if let t = Route.tab(r) { ui.go(t) }
        }
    }

    /// the bar's title for a screen opened on top of a tab (like the Android app's)
    private func title(_ r: Route) -> String {
        switch r {
        case .reciter(let id): return repo.reciter(id).map { nm($0.name) } ?? tr("القارئ")
        case .collection(let id): return repo.collection(id).map { AutoTr.shared.t($0.name) } ?? tr("مجموعة")
        case .surah(let n): return tr("سورة {0}", Quran.surahs[max(0, min(113, (n > 1000 ? n / 1000 : n) - 1))])
        case .mushaf: return tr("المصحف")
        case .search: return tr("البحث")
        case .qibla: return tr("اتجاه القبلة")
        case .compose: return tr("منشور جديد")
        case .user(let h): return "@" + h
        case .people: return tr("المجتمع")
        case .thread: return tr("المنشور")
        case .watch: return tr("تلاوة مرئية")
        case .listen: return tr("القرآن الكريم كاملًا")
        case .clip: return tr("اصنع مقطعًا")
        case .maker: return tr("صانع التصاميم")
        case .blocked: return tr("الحظر والكتم")
        case .readIndex, .read: return tr("اقرأ واستمع واحفظ")
        case .widgets: return tr("الويدجت")
        case .mosques: return tr("بيوت الله")
        case .imams: return tr("جدول أئمة الحرمين")
        case .imamAlerts: return tr("تنبيهات الأئمة")
        case .fadail: return tr("فضائل يوم الجمعة")
        case .widgetStudio: return tr("الويدجت الخاص")
        case .liveAt: return tr("البث المباشر")
        case .cm(let a): return a == "notifications" ? tr("الإشعارات") : a.hasPrefix("search") ? tr("استكشف") : a == "bookmarks" ? tr("المحفوظات") : a.hasPrefix("tag:") ? "\u{2068}#\(a.dropFirst(4))\u{2069}" : tr("المجتمع")
        default: return ["recitations": tr("التلاوات"), "quran": tr("القرآن الكريم"), "adhkar": tr("الأذكار"), "library": tr("مكتبتي"), "prayer": tr("مواقيت الصلاة"), "live": tr("مباشر"), "fiqh": Lessons.title, "about": tr("عن الشيخ"), "timeline": tr("الخط الزمني"), "community": tr("المجتمع"), "home": tr("الرئيسية")][r.tabKey ?? ""] ?? ""
        }
    }

    private var bottomBar: some View {
        HStack(spacing: 0) {
            ForEach(tabs, id: \.key) { t in
                let sel = ui.tab == t.key && ui.path.isEmpty
                Button { ui.go(Route.tab(t.key) ?? .home) } label: { navItem(t.icon, t.label, sel) }.buttonStyle(Press(scale: 0.92))
            }
            Button { ui.drawer = true } label: { navItem("menu", tr("القائمة"), false) }.buttonStyle(Press(scale: 0.92))
        }
        .padding(.horizontal, 4).padding(.vertical, 6)
        .background(LinearGradient(colors: [c.bg2.opacity(0.97), c.bg.opacity(0.99)], startPoint: .top, endPoint: .bottom).ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { LinearGradient(colors: [.clear, c.gold.opacity(0.45), .clear], startPoint: .leading, endPoint: .trailing).frame(height: 1.2) }
    }
    private func navItem(_ icon: String, _ label: String, _ sel: Bool) -> some View {
        VStack(spacing: 3) {
            ZStack {
                Capsule().fill(c.gold.opacity(0.14)).scaleEffect(x: sel ? 1 : 0.5, y: 1).opacity(sel ? 1 : 0)
                SiteIcon(name: icon, size: 24, color: c.gold)
            }.frame(width: 52, height: 32)
            Text(label).font(F.plex(11, sel ? .bold : .medium)).foregroundStyle(sel ? c.gold : c.text.opacity(0.85)).lineLimit(1)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 4).contentShape(Rectangle())
        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: sel)
    }


    @ViewBuilder private func screen(_ k: String) -> some View {
        switch k {
        case "recitations": RecitationsView()
        case "quran": QuranView()
        case "adhkar": AdhkarView()
        case "community": CommunityView()
        case "library": LibraryView()
        case "fiqh": FiqhView()
        case "live": HaramLiveView()
        case "about": AboutView()
        case "timeline": TimelineScreen()
        case "prayer": PrayerView()
        default: HomeView()
        }
    }
    @ViewBuilder private func pushed(_ r: Route) -> some View {
        switch r {
        case .reciter(let id): ReciterView(id: id)
        case .collection(let id): CollectionView(id: id)
        case .surah(let s): SurahView(s: s)
        case .mushaf: MushafView()
        case .search: SearchView()
        case .qibla: QiblaView()
        case .compose(let e): ComposeView(embed: e)
        case .user(let h): CommunityView(user: h)
        case .people(let h, let l): PeopleView(handle: h, list: l)
        case .thread(let id): ThreadView(id: id)
        // a new page for each video (one taking the place of another kept the old page's state: the title of one
        // video over the picture of another)
        case .watch(let id): WatchView(id: id).id(id)
        case .listen: ListenView().navigationTitle(tr("القرآن الكريم كاملًا"))
        case .clip(let id): ClipView(trackId: id)
        case .maker(let s, let a): MakerView(s0: s, a0: a)
        case .blocked: BlockedView()
        case .cm(let a): CommunityView(arg: a)
        case .widgets: WidgetsHelpView()
        case .mosques: MosquesView()
        case .imams(let m): ImamsView(start: m)
        case .imamAlerts: ImamAlertsView()
        case .fadail: FadailView()
        case .widgetStudio: WidgetStudioView()
        case .liveAt(let m): HaramLiveView(start: m)
        case .readIndex: ReadIndexView()
        case .read(let a, let b): ReadView(a: a, b: b).id(a + "/" + b)
        default: screen(r.tabKey ?? "home")
        }
    }
    @ViewBuilder private func sheetView(_ k: SheetKind) -> some View {
        switch k {
        case .prayer: PrayerSettings()
        case .theme: ThemeSheet()
        case .wird: WirdSheet()
        case .ambient: AmbientSheet()
        case .name: NameSheet()
        case .notices: NoticesSheet()
        case .lang: LangSheet()
        }
    }
}

/// The app bar like the site and the Android app: the emblem and «بدر التلاوات» (gold) on tabs, or back + the title;
/// then search, the notices bell (red dot when there is something new) and the theme.
struct TopBar: View {
    let home: Bool; let tab: Bool; let title: String
    @EnvironmentObject var ui: UIState
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var store: Store
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        let unseen = NoticeFeed.unread(repo) > 0
        HStack(spacing: 0) {
            if !tab {
                Button { if ui.leaveGuard?() == true { return }; if !ui.path.isEmpty { ui.path.removeLast() } else { dismiss() } } label: { Ico(name: "arrow.right", size: 24.0).foregroundStyle(c.text).frame(width: 48, height: 48) }.accessibilityLabel(tr("رجوع"))
            } else {
                Image("Logo").resizable().scaledToFit().logoTint().frame(width: 38, height: 38).padding(.leading, 6).padding(.trailing, 8)
            }
            if home { Text(tr("بدر التلاوات")).font(F.amiri(22)).foregroundStyle(c.goldBrushV) }
            else { Text(title).font(F.amiri(21)).foregroundStyle(c.text).lineLimit(1) }
            Spacer(minLength: 4)
            barButton("search", tr("بحث")) { ui.path.append(.search) }
            barButton("bell", tr("التنبيهات")) { ui.sheet = .notices }
                .overlay(alignment: .topTrailing) { if unseen { Circle().fill(c.danger).frame(width: 8, height: 8).offset(x: -12, y: 12) } }
            barButton("palette", tr("المظهر")) { ui.sheet = .theme }
        }
        .padding(.horizontal, 8).frame(height: 58)
        .background(c.bg.opacity(home ? 0 : 0.92).ignoresSafeArea(edges: .top))
        .overlay(alignment: .bottom) { if !home { LinearGradient(colors: [.clear, c.gold.opacity(0.35), .clear], startPoint: .leading, endPoint: .trailing).frame(height: 1) } }
    }
    private func barButton(_ icon: String, _ label: String, _ a: @escaping () -> Void) -> some View {
        Button(action: a) { SiteIcon(name: icon, size: 24, color: c.text).frame(width: 48, height: 48) }.buttonStyle(Press(scale: 0.9)).accessibilityLabel(label)
    }
}

/// The side menu, as on the site: four quick tiles, then the sections in groups; the current page is highlighted.
struct DrawerView: View {
    @EnvironmentObject var ui: UIState
    @EnvironmentObject var repo: Repo
    @Environment(\.pal) private var c
    @State private var shown = false
    private struct Item: Identifiable { let id: String, label: String, icon: String, sec: String?; var feat: String? = nil; let action: () -> Void }
    var body: some View {
        let s = repo.data?.site
        func ok(_ it: Item) -> Bool { (it.sec == nil || s?.sec(it.sec!) != false) && (it.sec != "mosques" || mosquesOn) && (it.feat == nil || s?.j["features"][it.feat!].bool(true) != false) && (it.id != "live" || s?.liveOn != false) && (it.id != "listen" || !repo.quranRecs().isEmpty) }
        let quick: [Item] = [
            Item(id: "home", label: tr("الرئيسية"), icon: "home", sec: nil) { ui.go(.home) }, Item(id: "recitations", label: tr("التلاوات"), icon: "mic", sec: "recitations") { ui.go(.recitations) },
            Item(id: "quran", label: tr("المصحف"), icon: "book", sec: "mushaf") { ui.go(.quran) }, Item(id: "prayer", label: tr("الصلاة"), icon: "clock", sec: "prayer") { ui.go(.prayer) },
        ].filter(ok)
        let push: (Route) -> Void = { r in ui.drawer = false; ui.path.append(r) }
        let sheet: (SheetKind) -> Void = { k in ui.drawer = false; ui.sheet = k }
        let groups: [(String, [Item])] = [
            (tr("القرآن والتلاوات"), [Item(id: "listen", label: tr("القرآن الكريم كاملًا"), icon: "play", sec: "mushaf") { push(.listen) }, Item(id: "library", label: tr("مكتبتي"), icon: "library", sec: nil) { ui.go(.library) },
                                  Item(id: "wird", label: tr("الورد اليومي"), icon: "calendar", sec: "mushaf") { sheet(.wird) }, Item(id: "ambient", label: tr("أصوات هادئة للاستماع"), icon: "rain", sec: nil) { sheet(.ambient) }]),
            (tr("الصلاة والأذكار"), [Item(id: "prayer2", label: tr("مواقيت الصلاة والأذان"), icon: "clock", sec: "prayer") { ui.go(.prayer) }, Item(id: "qibla", label: tr("اتجاه القبلة"), icon: "compass", sec: nil, feat: "qibla") { push(.qibla) }, Item(id: "mosques", label: tr("بيوت الله"), icon: "mosque", sec: "mosques") { push(.mosques) },
                                 Item(id: "adhkar", label: tr("الأذكار"), icon: "beads", sec: "adhkar") { ui.go(.adhkar) }]),
            (tr("تعلّم وشارك"), [Item(id: "maker", label: tr("صمّم آية للمشاركة"), icon: "image", sec: "maker") { push(.maker(0, 0)) }, Item(id: "live", label: tr("البث المباشر والإذاعة"), icon: "live", sec: "live") { ui.go(.live) }, Item(id: "imams", label: tr("جدول أئمة الحرمين"), icon: "calendar", sec: "live") { push(.imams(Haram.chosen)) }, Item(id: "imamAlerts", label: tr("تنبيهات الأئمة"), icon: "bell", sec: "live") { push(.imamAlerts) },
                             Item(id: "fiqh", label: Lessons.title, icon: "scroll", sec: "fiqh") { ui.go(.fiqh) }, Item(id: "community", label: tr("المجتمع"), icon: "chat", sec: "community") { ui.go(.community) }]),
            (tr("عن الشيخ"), [Item(id: "about", label: tr("عن الشيخ"), icon: "user", sec: "about") { ui.go(.about) }, Item(id: "timeline", label: tr("الخط الزمني"), icon: "clock", sec: "timeline") { ui.go(.timeline) }]),
            (tr("الإعدادات"), [Item(id: "lang", label: tr("اللغة") + " · " + Lang.shared.name, icon: "globe", sec: nil) { sheet(.lang) }, Item(id: "theme", label: tr("المظهر"), icon: "palette", sec: nil) { sheet(.theme) }, Item(id: "name", label: tr("اسمك في التطبيق"), icon: "user", sec: nil, feat: "greeting") { sheet(.name) },
                           Item(id: "widgets", label: tr("الويدجت على الشاشة الرئيسية"), icon: "image", sec: nil) { push(.widgets) },
                           // 10 Dec (as on Android): share the app — one link that opens the right store for the phone
                           Item(id: "@share", label: tr("شارك التطبيق"), icon: "share", sec: nil) { ui.drawer = false; shareApp() }]),
        ].map { ($0.0, $0.1.filter(ok)) }.filter { !$0.1.isEmpty }
        func sel(_ id: String) -> Bool { ui.path.isEmpty && (ui.tab == id || (id == "prayer2" && ui.tab == "prayer")) }
        return ZStack(alignment: .leading) {
            Color.black.opacity(shown ? 0.55 : 0).ignoresSafeArea().onTapGesture { close() }
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 10) {
                    Image("Logo").resizable().scaledToFit().logoTint().frame(width: 34, height: 34)
                    Text(tr("بدر التلاوات")).font(F.plex(16, .bold)).foregroundStyle(c.goldBrushV)
                    Spacer()
                    Button { close() } label: { SiteIcon(name: "close", size: 22, color: c.muted).frame(width: 44, height: 44) }.accessibilityLabel(tr("إغلاق"))
                }.padding(.leading, 18).padding(.trailing, 8).padding(.top, 8).padding(.bottom, 4)
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        HStack(spacing: 8) {
                            ForEach(quick) { it in
                                let on = sel(it.id)
                                Button(action: it.action) {
                                    VStack(spacing: 6) { SiteIcon(name: it.icon, size: 22, color: c.gold); Text(it.label).font(F.plex(12, on ? .bold : .medium)).foregroundStyle(on ? c.gold : c.text).lineLimit(1) }
                                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                                        .background(RoundedRectangle(cornerRadius: 16).fill(on ? c.gold.opacity(0.14) : c.surface)).overlay(RoundedRectangle(cornerRadius: 16).stroke(on ? c.gold.opacity(0.5) : c.lineSoft))
                                }.buttonStyle(Press(scale: 0.95))
                            }
                        }.padding(.top, 4).padding(.bottom, 6)
                        ForEach(groups, id: \.0) { title, items in
                            Text(title).font(F.plex(12.5, .semibold)).foregroundStyle(c.muted).padding(.leading, 6).padding(.top, 14).padding(.bottom, 6)
                            VStack(spacing: 0) {
                                ForEach(Array(items.enumerated()), id: \.element.id) { i, it in
                                    if i > 0 { Rectangle().fill(c.lineSoft).frame(height: 1).padding(.leading, 52) }
                                    Button(action: it.action) {
                                        HStack(spacing: 14) {
                                            SiteIcon(name: it.icon, size: 22, color: c.gold)
                                            Text(it.label).font(F.plex(15.5, .medium)).foregroundStyle(sel(it.id) ? c.gold : c.text).lineLimit(1)
                                            Spacer()
                                            Ico(name: "chevron.left", size: 15.6).foregroundStyle(c.faint)
                                        }.padding(.horizontal, 14).padding(.vertical, 13).background(sel(it.id) ? c.gold.opacity(0.1) : .clear).contentShape(Rectangle())
                                    }.buttonStyle(.plain)
                                }
                            }.background(RoundedRectangle(cornerRadius: 18).fill(c.surface)).clipShape(RoundedRectangle(cornerRadius: 18)).overlay(RoundedRectangle(cornerRadius: 18).stroke(c.lineSoft))
                        }
                        Link(tr("سياسة الخصوصية"), destination: URL(string: Repo.site + "privacy")!).font(F.plex(12)).foregroundStyle(c.faint).padding(.leading, 8).padding(.top, 16).padding(.bottom, 12)
                    }.padding(.horizontal, 14).padding(.vertical, 4)
                }
            }
            .frame(maxWidth: min(390, UIScreen.main.bounds.width * 0.84), maxHeight: .infinity, alignment: .top)
            .background(c.bg2.ignoresSafeArea())
            .overlay(alignment: .trailing) { Rectangle().fill(c.line).frame(width: 1).ignoresSafeArea() }
            .offset(x: shown ? 0 : -UIScreen.main.bounds.width)   // mirrored in right-to-left: off the right edge
        }
        .onAppear { withAnimation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.34)) { shown = true } }
    }
    private func close() { withAnimation(.easeIn(duration: 0.24)) { shown = false }; DispatchQueue.main.asyncAfter(deadline: .now() + 0.24) { ui.drawer = false } }
}

struct Maintenance: View {
    let title: String, message: String
    @Environment(\.pal) private var c
    var body: some View {
        ZStack { Backdrop()
            VStack(spacing: 14) {
                Image("Logo").resizable().scaledToFit().logoTint().frame(width: 90)
                Text(title.isEmpty ? tr("نجري بعض التحديثات") : title).font(F.amiri(28)).foregroundStyle(c.text)
                Text(message).font(F.plex(16)).foregroundStyle(c.muted).multilineTextAlignment(.center)
            }.padding(32)
        }
    }
}


/// «جارٍ حفظ التلاوة»: the recitation being saved for offline listening, with its percent, until it is saved
private struct DownloadPill: View {
    @ObservedObject private var dl = DownloadProgress.shared
    @Environment(\.pal) private var c
    var body: some View {
        VStack {
            Spacer()
            if let d = dl.items.first {
                VStack(alignment: .leading, spacing: 7) {
                    HStack(spacing: 8) {
                        Ico(name: "offline", size: 15).foregroundStyle(c.gold)
                        Text(tr("جارٍ حفظ التلاوة · {0}", d.title)).font(F.plex(13, .medium)).foregroundStyle(c.text).lineLimit(1)
                        Spacer(minLength: 6)
                        Text(tr("{0}٪", Int(d.f * 100).ar)).font(F.plex(13, .bold).monospacedDigit()).foregroundStyle(c.gold)
                    }
                    ProgressView(value: d.f).tint(c.gold)
                    if dl.items.count > 1 { Text(tr("و{0} في الانتظار", (dl.items.count - 1).ar)).font(F.plex(11.5)).foregroundStyle(c.muted) }
                }
                .padding(.horizontal, 16).padding(.vertical, 11)
                .background(RoundedRectangle(cornerRadius: 16).fill(c.surface3)).overlay(RoundedRectangle(cornerRadius: 16).stroke(c.line))
                .padding(.horizontal, 22)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.4, dampingFraction: 0.85), value: dl.items.first?.id)
        .allowsHitTesting(false)
    }
}

/// 10 Dec: a link to the site, opened in the app (a shared link, a notification, «الإشعارات»): a recitation plays and its
/// player opens, a video opens its page, every other link its own screen. Waits for the site's data on a cold start (≤ 20 s).
@MainActor func openSiteLink(_ u: URL) {
    guard (u.host ?? "").hasSuffix("bawazirquran.com") else { return }
    Task { @MainActor in
        var n = 0
        while (UIState.shared == nil || Repo.shared.data == nil) && n < 40 { try? await Task.sleep(nanoseconds: 500_000_000); n += 1 }
        guard let ui = UIState.shared else { return }
        // the full-screen player would stay over the page the link opens: closed first (it reopens for a recitation)
        ui.drawer = false; ui.sheet = nil; ui.playerOpen = false
        let p = u.path.split(separator: "/").map { String($0).removingPercentEncoding ?? String($0) }
        if p.first == "app" { ui.go(.home); return }
        if p.first == "track" || p.first == "watch", p.count > 1, let t = Repo.shared.track(p[1]) {
            if t.isVideo { ui.openWatch(t.id) } else { AudioPlayer.shared.play(t); ui.playerOpen = true }
            return
        }
        if p.first == "watch", p.count > 1 { ui.openWatch(p[1]); return }
        if p.first == "live", p.count > 1 { ui.path = [.liveAt(p[1] == "md" ? "md" : "mk")]; return }
        if let r = Route.fromSite(u.absoluteString) { ui.go(r) }
    }
}
