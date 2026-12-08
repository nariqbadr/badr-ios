import SwiftUI

/// First launch: location (prayer times for the user's city) and notifications (adhan).
struct Onboarding: View {
    let done: () -> Void
    @EnvironmentObject var prayers: Prayers
    @Environment(\.pal) private var c
    @State private var busy = false
    var body: some View {
        ZStack {
            Backdrop()
            // scrolls when the screen is short (an iPad or a Mac on its side): «سماح ومتابعة» stays reachable
            GeometryReader { g in ScrollView(showsIndicators: false) {
            VStack(spacing: 14) {
                Image("Logo").resizable().scaledToFit().logoTint().frame(width: 80)
                Text(tr("أهلًا بك")).font(F.amiri(32)).foregroundStyle(c.goldGradient)
                Text(tr("لتكون مواقيت الصلاة والأذان دقيقة لمدينتك، يحتاج التطبيق بعض الأذونات:")).font(F.plex(15)).foregroundStyle(c.muted).multilineTextAlignment(.center).padding(.bottom, 8)
                need("mappin.and.ellipse", tr("الموقع"), busy ? tr("جارٍ تحديد مدينتك…") : (prayers.place.isEmpty ? tr("لحساب مواقيت الصلاة واتجاه القبلة لمدينتك") : prayers.place))
                need("bell.badge", tr("الإشعارات"), tr("تنبيه الأذان وقبل الصلاة"))
                GoldButton(title: busy ? tr("لحظات…") : tr("سماح ومتابعة"), icon: "checkmark") {
                    guard !busy else { return }
                    busy = true
                    Task {
                        _ = await prayers.locate()
                        _ = await prayers.requestNotifications()
                        prayers.schedule(); busy = false; finish()
                    }
                }.padding(.top, 10)
                Button(tr("لاحقًا")) { Task { if !prayers.hasPlace { _ = await prayers.locateByIp() }; finish() } }.font(F.plex(14)).foregroundStyle(c.muted)
            }.padding(26).frame(maxWidth: 460).frame(maxWidth: .infinity, minHeight: g.size.height)
            } }
        }
    }
    private func finish() { UserDefaults.standard.set(true, forKey: "onboarded"); done() }
    private func need(_ icon: String, _ t: String, _ s: String) -> some View {
        HStack(spacing: 12) {
            Ico(name: icon, size: 22, color: c.gold).frame(width: 40, height: 40).background(Circle().fill(c.gold.opacity(0.14)))
            VStack(alignment: .leading) { Text(t).font(F.plex(15, .semibold)).foregroundStyle(c.text); Text(s).font(F.plex(12.5)).foregroundStyle(c.muted) }
            Spacer()
        }.padding(14).background(RoundedRectangle(cornerRadius: 18).fill(c.surface.opacity(0.7)))
    }
}

/// What the dashboard («التحكم في التطبيق») asks the app to show: a required update, a new version, a message.
struct AppMessages: View {
    @ObservedObject private var autoTr = AutoTr.shared
    let site: Site
    @Environment(\.pal) private var c
    @State private var seenUpd = UserDefaults.standard.integer(forKey: "updSeenIos")
    @State private var seenNotice = UserDefaults.standard.string(forKey: "noticeSeen") ?? ""
    var body: some View {
        let n = site.notice, u = site.updateIos
        let build = Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0
        // the iPhone app's own versions (separate from Android's); the message is shared
        if u.latestCode > 0 || u.minCode > 0, u.required(build) {
            card(image: "", title: tr("تحديث مطلوب"), text: u.message.isEmpty ? tr("يتوفر إصدار أحدث من التطبيق، حدّثه لتتابع الاستخدام.") : AutoTr.shared.t(u.message), action: u.url.isEmpty ? nil : tr("تحديث الآن"), link: u.url, closable: false) {}
        } else if u.latestCode > build && seenUpd != u.latestCode {
            card(image: "", title: tr("يتوفر تحديث جديد"), text: u.message.isEmpty ? tr("الإصدار {0} متاح الآن.", u.latestVersion) : u.message, action: u.url.isEmpty ? nil : tr("تحديث"), link: u.url, later: true) { UserDefaults.standard.set(u.latestCode, forKey: "updSeenIos"); seenUpd = u.latestCode }
        } else if n.enabled && n.style == "popup" && (!n.title.isEmpty || !n.text.isEmpty) && seenNotice != n.id {
            card(image: n.image, title: AutoTr.shared.t(n.title), text: AutoTr.shared.t(n.text), action: n.link.isEmpty ? nil : (n.linkLabel.isEmpty ? tr("التفاصيل") : AutoTr.shared.t(n.linkLabel)), link: n.link) { UserDefaults.standard.set(n.id, forKey: "noticeSeen"); seenNotice = n.id }
        }
    }
    /// [closable] false: a required update (no way past it); [later]: «لاحقًا» in place of «حسنًا»
    private func card(image: String, title: String, text: String, action: String?, link: String, closable: Bool = true, later: Bool = false, close: @escaping () -> Void) -> some View {
        ZStack {
            Color.black.opacity(closable ? 0.6 : 0.92).ignoresSafeArea().onTapGesture { if closable { close() } }
            VStack(spacing: 12) {
                if !image.isEmpty { RemoteImage(raw: image).aspectRatio(16 / 9, contentMode: .fill).clipShape(RoundedRectangle(cornerRadius: 18)) } else { Image("Logo").resizable().scaledToFit().logoTint().frame(width: 64) }
                if !title.isEmpty { Text(title).font(F.amiri(24)).foregroundStyle(c.goldGradient).multilineTextAlignment(.center) }
                if !text.isEmpty { Text(text).font(F.plex(15)).foregroundStyle(c.muted).multilineTextAlignment(.center) }
                HStack {
                    if closable { GhostButton(title: later ? tr("لاحقًا") : tr("حسنًا"), action: close) }
                    if let action, let u = URL(string: link) { GoldButton(title: action) { UIApplication.shared.open(u); if closable { close() } } }
                }.padding(.top, 6)
            }
            .padding(22).frame(maxWidth: 400).background(RoundedRectangle(cornerRadius: 26).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 26).stroke(c.line)).padding(26)
        }
    }
}
