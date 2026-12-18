import SwiftUI
import UserNotifications

@main
struct BadrApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @StateObject private var repo = Repo.shared
    @StateObject private var store = Store.shared
    @StateObject private var player = AudioPlayer.shared
    @StateObject private var ayah = AyahPlayer.shared
    @StateObject private var prayers = Prayers.shared
    @StateObject private var ui = UIState()
    @StateObject private var cm = Community.shared
    @StateObject private var lang = Lang.shared
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView().modifier(AutoTrHost())
                .environmentObject(repo).environmentObject(store).environmentObject(player).environmentObject(ayah)
                .environmentObject(prayers).environmentObject(ui).environmentObject(cm).environmentObject(lang)
                .environment(\.pal, Themes.get(store.theme))
                .environment(\.layoutDirection, lang.direction)
                .environment(\.locale, L.locale)
                // a new language draws the whole app again in it
                .id(lang.code)
                .preferredColorScheme(Themes.get(store.theme).dark ? .dark : .light)
                .tint(Themes.get(store.theme).gold)
        }
        .onChange(of: phase) { p in
            // «تلاوة جديدة»: the next background check
            if p == .background { NewTracks.schedule(); AdhkarView.leftApp() }
            if p == .active {
                AdhkarView.cameBack()
                DemoScroll.startIfAsked()   // the ad's recordings only (BZ_AUTOSCROLL)
                Push.start()   // allowed since the last time (the adhan's question): the token now
                Task { await repo.refresh(); if let t = repo.data?.site.defaultTheme { store.applyDefaultTheme(t) }; NewTracks.seed() }
                // the place follows the phone each time the app opens or comes back (a guess from the internet is replaced; a city chosen by hand stays)
                if RootView.shot == nil { Task { await Prayers.shared.relocateIfStale() } }
                Repo.shared.event("heartbeat")
                // the rest waits a moment: coming back (or returning from the floating video) answers at once
                Task {
                    try? await Task.sleep(nanoseconds: 1_200_000_000)
                    Haram.schedule()
                    await Adhan.prepare(); prayers.schedule()
                    try? await Task.sleep(nanoseconds: 600_000_000)
                    WidgetBridge.refreshAll()
                }
                // the Mushaf's pages read ahead in the background: it opens at once
                Task.detached(priority: .utility) { MushafData.load() }
            }
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    /// portrait, except while a video is in full screen
    static var orientation: UIInterfaceOrientationMask = .portrait
    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask { AppDelegate.orientation }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) { Push.token(deviceToken) }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {}
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        NewTracks.register()
        Push.start()
        // (the simulator's check of the first open after an update) someone who already had the app
        // tests: the welcome done at the first opening (as «سماح ومتابعة» or «لاحقًا» leaves it)
        if ProcessInfo.processInfo.environment["BZ_ONBOARDED"] == "1" { UserDefaults.standard.set(true, forKey: "onboarded") }
        // tests: settings as a person may have them («salawatEvery=30,preMin=10»)
        for kv in (ProcessInfo.processInfo.environment["BZ_SET"] ?? "").split(separator: ",") {
            // numbers as numbers («mushafSize=2.6» is read as a number by the mushaf)
            let p = kv.split(separator: "=", maxSplits: 1).map(String.init)
            // («tajweed=true»: a switch; «theme=silver»: set on the store too — it was read before this ran, and the site's default
            // theme replaced a theme not chosen by hand, so the screenshots' themes never showed)
            if p.count == 2 {
                if p[1] == "true" || p[1] == "false" { UserDefaults.standard.set(p[1] == "true", forKey: p[0]) }
                else if let i = Int(p[1]) { UserDefaults.standard.set(i, forKey: p[0]) } else if let d = Double(p[1]) { UserDefaults.standard.set(d, forKey: p[0]) } else { UserDefaults.standard.set(p[1], forKey: p[0]) }
                if p[0] == "theme" { let t = p[1]; Task { @MainActor in Store.shared.theme = t } }
                if p[0] == "notheme" { Task { @MainActor in Store.shared.resetThemeForShot() } }
            }
        }
        if let ic = ProcessInfo.processInfo.environment["BZ_ICON"], !ic.isEmpty { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { UIApplication.shared.setAlternateIconName(ic == "silver" ? nil : "AppIcon-\(ic)") { _ in } } }
        // 2.10.228: iOS keeps a picture of the launch screen from the first install (the old green) and shows it until the phone
        // restarts; once per version that picture is cleared, so the next opening draws the neutral colour of today
        let v = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        if UserDefaults.standard.string(forKey: "splashCleared") != v {
            try? FileManager.default.removeItem(atPath: NSHomeDirectory() + "/Library/SplashBoard")
            UserDefaults.standard.set(v, forKey: "splashCleared")
        }
        if ProcessInfo.processInfo.environment["BZ_EXISTING"] == "1" { UserDefaults.standard.set(true, forKey: "onboarded"); UserDefaults.standard.removeObject(forKey: "wnSeen"); UserDefaults.standard.removeObject(forKey: "wnInstall") }
        Repo.shared.event("view")
        // the simulator's test of the Quran radio (BZ_RADIO=1): it starts, and every 2 s its state goes to Documents/radio.txt
        if ProcessInfo.processInfo.environment["BZ_RADIO"] == "1" {
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 8_000_000_000)
                Radio.toggle()
                var out = "url=\(Radio.cfg.url) ats=\((Bundle.main.object(forInfoDictionaryKey: "NSAppTransportSecurity") as? [String: Any]).map { "\($0)" } ?? "none")\n"
                for k in 0..<30 {
                    try? await Task.sleep(nanoseconds: 2_000_000_000)
                    let p = AudioPlayer.shared
                    out += "\(k * 2 + 2)s current=\(p.current?.id ?? "-") playing=\(p.playing) buffering=\(p.clock.buffering) time=\(String(format: "%.1f", p.currentTime))\n"
                }
                try? out.write(to: FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("radio.txt"), atomically: true, encoding: .utf8)
            }
        }
        Task { @MainActor in
            while true {
                try? await Task.sleep(nanoseconds: 120_000_000_000)
                if UIApplication.shared.applicationState == .active || AudioPlayer.shared.playing { Repo.shared.event("heartbeat") }
            }
        }
        return true
    }
    // show the adhan alert (with its sound) even while the app is open
    // the adhan while the app is open: the full-screen adhan plays the whole adhan instead of the 30 s sound
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        await MainActor.run { NoticeFeed.log(notification.request.content, at: notification.date, id: notification.request.identifier) }
        // «يتقدم الآن»: the live card shows the imam who leads at once (his name and photo), not the timetable's
        if let o = notification.request.content.userInfo["open"] as? String, o.hasPrefix("live/") { Task { await Haram.refreshLed(force: true) } }
        // the test from the settings: shown as it arrives, with the adhan's own sound (the settings sheet stays open)
        // 2.10.203: the iqama's and the reminders' sounds while the app is open are the system's own again (2.10.200 played
        // them in the app, and then nothing stopped them — not swiping the banner away, the volume keys or locking the phone)
        if notification.request.identifier == "adhan-test" || notification.request.identifier == "iqama-test" { return [.banner, .sound, .list] }
        if let k = notification.request.content.userInfo["adhan"] as? String {
            await MainActor.run { UIState.shared?.adhan = AdhanKey(key: k); AdhanPlayer.shared.play(fajr: k == "fajr") }
            return [.banner, .list]
        }
        return [.banner, .sound, .list]
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        await MainActor.run { NoticeFeed.log(response.notification.request.content, at: response.notification.date, id: response.notification.request.identifier) }
        await MainActor.run { Self.noticeTap(info) }
    }
    /// a tap on a notification: its screen (10 Dec: also run by the simulator checks, BZ_NOTICE)
    @MainActor static func noticeTap(_ info: [AnyHashable: Any]) {
            // a page opened by the notice shows over nothing: the full-screen player closes (a recitation opens it again)
            if info["adhan"] == nil && info["iqama"] == nil { UIState.shared?.playerOpen = false }
            // a tap on the adhan notification: the whole adhan plays at once — the 30 s the notification sounded are not
            // the whole adhan (it opened the adhan screen only, and play had to be pressed)
            if let k = info["adhan"] as? String {
                // exactly as «تشغيل الأذان» on its screen; opened from a closed app the screen comes once the app is drawn
                Task { @MainActor in
                    for _ in 0..<30 where UIState.shared == nil { try? await Task.sleep(nanoseconds: 100_000_000) }
                    UIState.shared?.adhan = AdhanKey(key: k)
                    if !AdhanPlayer.shared.playing { AdhanPlayer.shared.play(fajr: k == "fajr") }
                }
            }
            else if let k = info["iqama"] as? String { UIState.shared?.adhan = AdhanKey(key: k, iqama: true) }
            // «تلاوة جديدة»: a video opens its page, a recitation plays
            else if let id = info["track"] as? String {
                Task { @MainActor in
                    // 10 Dec: up to 20 s for the site's data on a cold start (3 s was too short: it fell back to «التلاوات»)
                    for _ in 0..<200 where UIState.shared == nil || Repo.shared.data == nil { try? await Task.sleep(nanoseconds: 100_000_000) }
                    guard let ui = UIState.shared, let t = Repo.shared.track(id) else { UIState.shared?.go(.recitations); return }
                    if t.isVideo { ui.openWatch(t.id) } else { AudioPlayer.shared.play(t); ui.playerOpen = true }
                }
            }
            else if info["open"] as? String == "wird" { UIState.shared?.sheet = .wird }
            else if info["open"] as? String == "mosques", mosquesOn { UIState.shared?.path = [.mosques] }
            else if let o = info["open"] as? String, o.hasPrefix("live/") { UIState.shared?.path = [.liveAt(String(o.dropFirst(5)))] }
            // 10 Dec: any other page of the site the notice points to (a reciter, a collection, a post…)
            else if let l = info["url"] as? String, !l.isEmpty, let x = URL(string: l.hasPrefix("http") ? l : Repo.site + l.trimmingCharacters(in: CharacterSet(charactersIn: "/"))) { Task { @MainActor in openSiteLink(x) } }
            // «صلِّ على محمد ﷺ» / «قيام الليل»: the whole recording, full screen
            else if let v = info["voice"] as? String {
                Task { @MainActor in
                    for _ in 0..<30 where UIState.shared == nil { try? await Task.sleep(nanoseconds: 100_000_000) }
                    // a sheet left open (the settings, say) would keep it from showing: closed first
                    if UIState.shared?.sheet != nil { UIState.shared?.sheet = nil; try? await Task.sleep(nanoseconds: 600_000_000) }
                    UIState.shared?.voice = VoiceKey(k: v)
                }
            }
            // the Friday reminders: Kahf opens the mushaf on Surat al-Kahf; the sunnahs and the salawat open «سنن يوم الجمعة»
            else if let o = info["open"] as? String, o == "kahf" || o == "friday" {
                Task { @MainActor in
                    for _ in 0..<30 where UIState.shared == nil { try? await Task.sleep(nanoseconds: 100_000_000) }
                    guard let ui = UIState.shared else { return }
                    if o == "kahf" { UserDefaults.standard.set(293, forKey: "mushafPage"); ui.go(.mushaf) }
                    else { ui.adhkarTab = "friday"; ui.go(.adhkar) }
                }
            }
    }
}

/// Shared UI state: the open menus, sheets and the selected tab.
@MainActor
final class UIState: ObservableObject {
    /// a video recitation: from another video's page it takes that page's place (it piled up page over page before)
    func openWatch(_ id: String) {
        if case .watch = path.last { path[path.count - 1] = .watch(id) } else { path.append(.watch(id)) }
    }
    @Published var tab = "home"
    @Published var path: [Route] = []
    @Published var drawer = false
    @Published var playerOpen = false
    @Published var menuFor: Track?
    @Published var sheet: SheetKind?
    @Published var toast: String?
    /// the full-screen adhan (from its notification, or «تجربة»)
    @Published var adhan: AdhanKey?
    /// a video in full screen: the app bar is hidden
    @Published var videoFull = false
    /// open the adhkar on this tab («friday» from the Friday reminders)
    @Published var adhkarTab: String?
    /// «صلِّ على محمد ﷺ» or «قيام الليل» opened from its notification: its whole recording, full screen
    @Published var voice: VoiceKey?
    private var toastTask: Task<Void, Never>?
    /// a screen that asks before it is left (the composer: «حفظ كمسودة؟»): true when it took the back tap or swipe itself
    var leaveGuard: (() -> Bool)?
    /// for code outside the views (the video engine, downloads)
    static var shared: UIState?
    init() { UIState.shared = self }

    func go(_ r: Route) {
        if let t = r.tabKey { tab = t; path = [] } else { path.append(r) }
        drawer = false
    }
    func say(_ s: String) {
        toastTask?.cancel(); withAnimation { toast = s }
        toastTask = Task { try? await Task.sleep(nanoseconds: 2_600_000_000); if !Task.isCancelled { withAnimation { toast = nil } } }
    }
}

enum SheetKind: String, Identifiable { case prayer, theme, name, notices, wird, ambient, lang; var id: String { rawValue } }

enum Route: Hashable {
    case home, recitations, quran, adhkar, community, library, fiqh, live, about, timeline, prayer, search, qibla
    case reciter(String), collection(String), surah(Int), mushaf, compose(String), user(String), people(String, String), thread(Int)
    case watch(String), clip(String), listen, maker(Int, Int), blocked, readIndex, read(String, String), cm(String), widgets
    case imams(String), imamAlerts, liveAt(String), mosques, fadail, widgetStudio
    var tabKey: String? {
        switch self { case .home: return "home"; case .recitations: return "recitations"; case .quran: return "quran"; case .adhkar: return "adhkar"; case .community: return "community"
        case .library: return "library"; case .fiqh: return "fiqh"; case .live: return "live"; case .about: return "about"; case .timeline: return "timeline"; case .prayer: return "prayer"; default: return nil }
    }
    /// a link to the site → the matching screen (/recitations/, /track/x, /reciter/x, /quran/18 …)
    @MainActor static func fromSite(_ u: String) -> Route? {
        guard let url = URL(string: u) else { return nil }
        let p = url.path.split(separator: "/").map { String($0).removingPercentEncoding ?? String($0) }
        switch p.first ?? "" {
        case "": return .home
        case "track": return p.count > 1 ? (Repo.shared.track(p[1])?.isVideo == true ? .watch(p[1]) : .recitations) : .recitations
        case "reciter": return p.count > 1 ? .reciter(p[1]) : .recitations
        case "collection": return p.count > 1 ? .collection(p[1]) : .recitations
        case "quran", "surah":   // a surah opens in the mushaf, at its first page
            if p.count > 1, let n = Int(p[1]), (1...114).contains(n) { UserDefaults.standard.set(Quran.surahPage[n - 1], forKey: "mushafPage"); return .mushaf }
            return .quran
        case "mushaf": return .mushaf
        case "community": return p.count > 2 && p[1] == "p" ? Int(p[2]).map { .thread($0) } : .community
        case "read": return .readIndex
        case "maker": return .maker(0, 0)
        case "mosques": return mosquesOn ? .mosques : tab("prayer")
        default: return tab(p[0])
        }
    }
    static func tab(_ k: String) -> Route? {
        ["home": .home, "recitations": .recitations, "quran": .quran, "adhkar": .adhkar, "community": .community, "library": .library,
         "fiqh": .fiqh, "live": .live, "about": .about, "timeline": .timeline, "prayer": .prayer][k]
    }
}

/// The app bar is drawn by the app (like the Android app), so the system bar is hidden: keep the swipe-back gesture.
extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
    override open func viewDidLoad() { super.viewDidLoad(); interactivePopGestureRecognizer?.delegate = self }
    public func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool { viewControllers.count > 1 && UIState.shared?.leaveGuard?() != true }
}

