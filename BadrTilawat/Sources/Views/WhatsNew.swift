import SwiftUI

/// «الجديد في بدر التلاوات»: shown once after an update (right after the intro), in the user's theme — as on Android. Set in
/// the dashboard (التحكم في التطبيق ← ما الجديد): on/off, until when, «اعرضها تاني للكل», new installs too, the recitations,
/// the reciters and which cards. «متابعة» fades it out; it never shows again for this version (and this dashboard round).
@MainActor
enum WhatsNew {
    private static func w(_ s: Site?) -> J? { guard let s else { return nil }; let j = s.j["app"]["whatsNew"]; return j.isNull ? nil : j }
    /// The round of «ما الجديد» this build carries: changed only for an update that has a new screen (a bug-fix update keeps
    /// it, so the screen does not come again) — the same round as on Android. The dashboard's «إعادة العرض للجميع» adds its count.
    static let round = "2.10.215"
    private static func key(_ s: Site?) -> String { round + "#" + String(w(s)?["rev"].int ?? 0) }
    static func shouldShow(_ s: Site?, existing: Bool) -> Bool {
        // a site that has no «ما الجديد» settings yet (its theme not updated): the defaults — on, for those who had the app
        let j = w(s)
        if let j, !j["enabled"].bool(true) { return false }
        let until = j?["until"].str ?? ""
        if !until.isEmpty { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; if f.string(from: Date()) > until { return false } }
        if !existing && j?["newUsers"].bool() != true { return false }
        return UserDefaults.standard.string(forKey: "wnSeen") != key(s)
    }
    static func seen(_ s: Site?) { UserDefaults.standard.set(key(s), forKey: "wnSeen") }
    /// Had the app before this round («ما الجديد» is for them). Someone who installs it now is new for this whole round — not
    /// only at the first opening (it came at the second one before) — unless the dashboard shows it to new users too; the next
    /// round (an update with a new screen) is shown to them as to everyone. As on Android.
    static func existingUser() -> Bool {
        let d = UserDefaults.standard
        if !d.bool(forKey: "onboarded") && (d.string(forKey: "wnInstall") ?? "").isEmpty { d.set(round, forKey: "wnInstall") }
        return d.bool(forKey: "onboarded") && d.string(forKey: "wnInstall") != round
    }
    static func card(_ s: Site?, _ k: String) -> Bool { w(s)?["cards"][k].bool(true) ?? true }
    /// the collections the dashboard picked (empty on «اختيار تلقائي»)
    static func collections(_ s: Site?) -> [TrackCollection] {
        guard let all = s?.collections else { return [] }
        var out: [TrackCollection] = []
        for k in ["col1", "col2"] { let id = w(s)?[k].str ?? ""; if !id.isEmpty, let c = all.first(where: { $0.id == id }), !out.contains(c) { out.append(c) } }
        return out
    }
    /// a tile of «تلاوات جديدة»: its picture (from the site, or bundled with the app), its title, the reciter, and where it opens
    struct Tile: Identifiable { let id: String; let title, sub: String; let image: String?; let asset: String?; let go: () -> Void }
    /// «اختيار تلقائي» (3 Dec: «خليه يتعرف تلقائي على التلاوات كمان» — it was «تلاوات ١٤٢٥ هـ» and «الفجريات» written in the app):
    /// the recitations added last, one for each sheikh, three at most; one in a collection shows its collection. «صلوات الحرمين»
    /// (recorded every day by itself) is left out. The same rule as the dashboard's and Android's.
    static let autoMax = 3
    static func tiles(_ s: Site?) -> [Tile] {
        let picked = collections(s)
        if !picked.isEmpty { return picked.map(colTile) }
        guard let d = Repo.shared.data else { return [] }
        let cols = s?.collections ?? []
        var out: [Tile] = []; var seen = Set<String>()
        for t in d.recitations.filter({ $0.collection != "haramain" && !$0.reciterId.isEmpty }).sorted(by: { $0.stamp > $1.stamp }) {
            if out.count >= autoMax { break }
            if !seen.insert(t.reciterId).inserted { continue }
            if !t.collection.isEmpty, let col = cols.first(where: { $0.id == t.collection }) { out.append(colTile(col)); continue }
            let r = Repo.shared.reciter(t.reciterId)
            let img = t.cover.isEmpty ? (r?.image ?? "") : t.cover
            out.append(Tile(id: "t" + t.id, title: shortTitle(t), sub: bare(r?.shown ?? ""), image: img.isEmpty ? nil : img, asset: nil) {
                if let r { UIState.shared?.go(.reciter(r.id)) }
                if t.isVideo { UIState.shared?.openWatch(t.id) } else { AudioPlayer.shared.play(t, in: [t]) }
            })
        }
        return out
    }
    private static func colTile(_ col: TrackCollection) -> Tile {
        let r = Repo.shared.reciter(col.reciterId)
        let img = col.cover.isEmpty ? (r?.image ?? "") : col.cover
        return Tile(id: "c" + col.id, title: col.name, sub: bare(r?.shown ?? ""), image: img.isEmpty ? nil : img, asset: nil) { UIState.shared?.go(.collection(col.id)) }
    }
    static func reciters(_ s: Site?) -> [Reciter] {
        guard let all = Repo.shared.data?.reciters else { return [] }
        let picked = ["rec1", "rec2"].compactMap { k -> Reciter? in let id = w(s)?[k].str ?? ""; return id.isEmpty ? nil : all.first { $0.id == id } }
        if !picked.isEmpty { return picked }
        // a site not updated yet (it sends the newest two itself): the two added last, by the time in their ids («reciter-» + base 36)
        func born(_ id: String) -> Int64 {
            guard id.hasPrefix("reciter-") else { return 0 }
            let t = id.dropFirst(8); guard t.count >= 10, t.allSatisfy({ $0.isNumber || ("a"..."z").contains($0) }) else { return 0 }
            return Int64(t.prefix(8), radix: 36) ?? 0
        }
        return Array(all.enumerated().sorted { a, b in let x = born(a.element.id), y = born(b.element.id); return x != y ? x > y : a.offset > b.offset }.prefix(2).map { $0.element })
    }
    /// «الشيخ ياسر بن راشد الدوسري» → «ياسر بن راشد الدوسري» (the card says «مشايخ جدد» already)
    static func bare(_ n: String) -> String { n.replacingOccurrences(of: "^\\s*(الشيخ|القارئ|الإمام|فضيلة)\\s+", with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces) }
}

struct WhatsNewView: View {
    @EnvironmentObject var repo: Repo
    @EnvironmentObject var prayers: Prayers
    @Environment(\.pal) private var c
    /// false while the intro is still over it: only its background is drawn (nothing heavy during the intro's animation)
    var ready = true
    let done: (_ go: (() -> Void)?) -> Void
    @State private var shown = 1.0
    @State private var leaving = false
    @State private var ringSilent = false
    /// the new recitations' row: where it started, how far it has been dragged (0…1), its width
    @State private var rowX0: CGFloat?
    @State private var rowMoved: CGFloat = 0
    @State private var rowW: CGFloat = 0

    private func leave(_ go: (() -> Void)? = nil) {
        guard !leaving else { return }; leaving = true; WhatsNew.seen(repo.data?.site)
        withAnimation(.easeInOut(duration: 0.7)) { shown = 0 }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { done(go) }
    }
    private func card<V: View>(pad: CGFloat = 20, @ViewBuilder _ v: () -> V) -> some View {
        VStack(alignment: .leading, spacing: 6) { v() }.padding(pad).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 24).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(c.gold.opacity(0.18)))
    }
    private func eyebrow(_ t: String) -> some View { Text(t).font(F.plex(12.5, .semibold)).foregroundStyle(c.gold) }
    private func body(_ t: String, _ size: CGFloat = 14) -> some View { Text(t).font(F.plex(size)).foregroundStyle(c.muted).lineSpacing(size * 0.6).fixedSize(horizontal: false, vertical: true) }

    var body: some View {
        let s = repo.data?.site
        ZStack(alignment: .top) {
            c.bg.ignoresSafeArea()
            RadialGradient(colors: [c.gold.opacity(0.24), c.gold.opacity(0.05), .clear], center: .top, startRadius: 0, endRadius: 300).frame(height: 420).ignoresSafeArea()
            if ready {
            ScrollViewReader { px in
            ScrollView {
                VStack(spacing: 0) {
                    hero
                    VStack(spacing: 14) {
                        if WhatsNew.card(s, "tajweed") { tajweed }
                        if WhatsNew.card(s, "sky") { sky.id("sky") }
                        if WhatsNew.card(s, "radio") && Radio.on { radio }
                        if WhatsNew.card(s, "community") && s?.sec("community") != false { community.id("community") }
                        recitations(s)
                        reciters(s)
                        if WhatsNew.card(s, "more") { more }
                        GoldButton(title: tr("متابعة")) { leave() }.frame(maxWidth: .infinity).padding(.top, 8)
                    }.padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
                }
            }.ignoresSafeArea(edges: .top)
            // (screenshots) whatsnew2: the Friday and salawat cards · whatsnew3: the mushaf's verse
            .onAppear { if let k = ["whatsnew2": "sky", "whatsnew3": "community"][RootView.shot ?? ""] { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { px.scrollTo(k, anchor: .top) } } }
            }.transition(.opacity)
            }
        }
        .opacity(shown).environment(\.layoutDirection, L.dir)
        .onAppear { ringSilent = prayers.ringSilent }
    }
    // 2.10.215 — the design «الجديد في بدر التلاوات: التحديث الكبير»: the tajweed page itself as the head, the reading band on
    // it, the title over its foot; then the mushaf, the prayer card's new look, the radio, the community, the new recitations
    // and sheikhs, and the rest in a short list
    /// the boxes inside the cards: darker on a dark theme, a gold tint on a light one (black looked grey and muddy there)
    private var inset: Color { c.dark ? Color.black.opacity(0.2) : c.gold.opacity(0.08) }
    private var hero: some View {
        ZStack(alignment: .bottomLeading) {
            // the picture fills a box of the screen's width (an image laid out «to fill» reports its own width — wider than
            // the screen — and the whole page grew with it, cut on both sides)
            Color.clear.frame(maxWidth: .infinity).frame(height: 540)
                .overlay(Image("WNMushaf").resizable().scaledToFill()).clipped()
            LinearGradient(stops: [.init(color: c.bg.opacity(0.92), location: 0), .init(color: c.bg.opacity(0.15), location: 0.26), .init(color: c.bg.opacity(0.05), location: 0.48),
                                   .init(color: c.bg.opacity(0.88), location: 0.76), .init(color: c.bg, location: 1)], startPoint: .top, endPoint: .bottom)
            VStack(alignment: .leading, spacing: 10) {
                Text(tr("الجديد في\nبدر التلاوات")).font(F.amiri(40)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                Text(tr("المصحف بألوان التجويد يتابع الشيخ آية آية، وتصميم جديد لمواقيت الصلاة، وإذاعة القرآن الكريم، ومجتمع أغنى.")).font(F.plex(15.5))
                    .foregroundStyle(c.text.opacity(0.8)).lineSpacing(8).fixedSize(horizontal: false, vertical: true)
            }.padding(.horizontal, 20).padding(.bottom, 26)
            VStack {
                HStack(spacing: 10) {
                    Image("IconPreview-\(UIApplication.shared.alternateIconName.map { String($0.dropFirst("AppIcon-".count)) } ?? "emerald")").resizable().scaledToFill()
                        .frame(width: 36, height: 36).clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    Text(tr("بدر التلاوات")).font(F.amiri(18)).foregroundStyle(c.text).lineLimit(1)
                    Spacer(minLength: 4)
                    Text(tr("الإصدار {0}", L.digits(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? WhatsNew.round))).font(F.plex(12.5, .semibold)).foregroundStyle(c.gold2)
                        .padding(.horizontal, 12).padding(.vertical, 4).background(Capsule().fill(c.bg.opacity(0.6))).overlay(Capsule().strokeBorder(c.gold.opacity(0.45)))
                }.padding(.horizontal, 20).padding(.top, (UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow?.safeAreaInsets.top }.first ?? 47) + 10)
                Spacer()
            }
        }.frame(height: 540).clipped()
    }
    private func row4(_ ic: String, _ t: String, _ d: String) -> some View {
        HStack(spacing: 12) {
            SiteIcon(name: ic, size: 19, color: c.gold2).frame(width: 36, height: 36).background(RoundedRectangle(cornerRadius: 11).fill(c.gold.opacity(0.12)))
            VStack(alignment: .leading, spacing: 1) {
                Text(t).font(F.plex(14.5, .semibold)).foregroundStyle(c.text)
                Text(d).font(F.plex(12.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }.padding(.vertical, 10)
    }
    private var tajweed: some View {
        let legend: [(String, Color)] = Tajweed.order.map { (Tajweed.labels[$0] ?? "", Tajweed.color($0, dark: c.dark)) }
        return Button { leave { UIState.shared?.go(.mushaf) } } label: {
            card(pad: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    eyebrow(tr("المصحف بالتجويد")); Text(tr("كل حكم بلونه")).font(F.amiri(28)).foregroundStyle(c.text)
                    body(tr("شغّل «التجويد» بجانب اسم الشيخ، فتتلوّن الحروف بأحكامها، ومعنى كل لون مكتوب تحت الصفحة. وتبقى الألوان على الآية وهي تُقرأ."))
                    CenteredFlow(spacing: 6, rowSpacing: 6) {
                        ForEach(legend, id: \.0) { n, col in
                            HStack(spacing: 6) { Circle().fill(col).frame(width: 9, height: 9); Text(tr(n)).font(F.plex(12)).foregroundStyle(c.text).lineLimit(1) }
                                .padding(.horizontal, 10).padding(.vertical, 5).background(Capsule().fill(inset))
                        }
                    }.padding(.top, 6)
                    VStack(spacing: 0) {
                        row4("next", tr("يتابع الشيخ آية آية"), tr("ينتقل التظليل بنعومة، وتتقلّب الصفحة وحدها")); Hairline(inset: 48)
                        row4("expand", tr("ملء الشاشة والتكبير"), tr("الصفحة وحدها على الشاشة، وكبّرها بإصبعين")); Hairline(inset: 48)
                        row4("eye-off", tr("وضع الحفظ"), tr("تختفي الكلمات وتظهر كلمة كلمة مع التلاوة")); Hairline(inset: 48)
                        row4("search", tr("ابحث بكلمات الآية"), tr("اكتب ما تتذكّره، فتفتح الآية في المصحف"))
                    }.padding(.horizontal, 14).background(RoundedRectangle(cornerRadius: 18).fill(inset)).padding(.top, 10)
                }.padding(.horizontal, 20).padding(.top, 22).padding(.bottom, 12)
            }
        }.buttonStyle(.plain)
    }
    private var sky: some View {
        let nx = prayers.next()
        return card(pad: 0) {
            Button { leave { UIState.shared?.go(.prayer) } } label: {
                ZStack(alignment: .bottom) {
                    SkyPhotoView(key: "sunset", moonDay: 0).frame(maxWidth: .infinity).frame(height: 236).clipped()
                    LinearGradient(colors: [.black.opacity(0.05), .black.opacity(0.6)], startPoint: UnitPoint(x: 0.5, y: 0.3), endPoint: .bottom)
                    HStack(alignment: .lastTextBaseline) {
                        Text(nx?.name ?? tr("المغرب")).font(F.amiri(30)).foregroundStyle(.white).lineLimit(1)
                        Spacer()
                        if let nx { Text(L.digits(Fmt.time(nx.time))).font(F.amiri(28)).foregroundStyle(.white).lineLimit(1) }
                    }.padding(.horizontal, 18).padding(.vertical, 16)
                    if let w = Weather.shared.now {
                        VStack { HStack {
                            HStack(spacing: 6) {
                                Text(L.digits("\(Int(w.t.rounded()))°")).font(F.plex(13, .semibold)).foregroundStyle(.white)
                                Text(L.digits("↑\(Int(w.hi.rounded())) ↓\(Int(w.lo.rounded()))")).font(F.plex(13)).foregroundStyle(.white.opacity(0.85))
                            }.padding(.horizontal, 11).padding(.vertical, 6).background(Capsule().fill(.black.opacity(0.4)))
                            Spacer()
                        }; Spacer() }.padding(14).environment(\.layoutDirection, .leftToRight)
                    }
                }.frame(height: 236).clipped()
            }.buttonStyle(.plain)
            VStack(alignment: .leading, spacing: 8) {
                eyebrow(tr("مواقيت الصلاة")); Text(tr("بطاقة الصلاة بتصميم جديد")).font(F.amiri(28)).foregroundStyle(c.text)
                body(tr("كل صلاة بشكل يناسب وقتها وحال الجو عندك، ومعها درجة الحرارة الآن وأعلاها وأدناها اليوم."))
                HStack(spacing: 12) {
                    SiteIcon(name: "info", size: 18, color: c.gold2).frame(width: 36, height: 36).overlay(Circle().strokeBorder(c.gold2.opacity(0.55), lineWidth: 1.5))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(tr("أوقات النهي")).font(F.plex(14.5, .semibold)).foregroundStyle(c.text)
                        Text(tr("تعرف وقت النهي عن الصلاة وما بقي منه")).font(F.plex(12.5)).foregroundStyle(c.muted)
                    }
                    Spacer(minLength: 0)
                }.padding(.horizontal, 14).padding(.vertical, 12).background(RoundedRectangle(cornerRadius: 16).fill(inset)).padding(.top, 6)
            }.padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 20)
        }
    }
    private var radio: some View {
        HStack(spacing: 14) {
            Image("RadioArt").resizable().scaledToFill().frame(width: 104, height: 104).clipShape(RoundedRectangle(cornerRadius: 18))
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) { Circle().fill(Color(red: 1, green: 0.36, blue: 0.42)).frame(width: 7, height: 7); Text(tr("مباشر")).font(F.plex(12, .bold)).foregroundStyle(Color(red: 1, green: 0.54, blue: 0.54)) }
                Text(tr(Radio.cfg.title)).font(F.amiri(22)).foregroundStyle(c.text).lineLimit(2)
                Text(tr(Radio.cfg.sub)).font(F.plex(13)).foregroundStyle(c.muted).lineLimit(2)
            }
            Spacer(minLength: 4)
            Button { Radio.toggle() } label: {
                SiteIcon(name: Radio.isCurrent && AudioPlayer.shared.playing ? "pause" : "play", size: 18, color: c.onGold).frame(width: 48, height: 48).background(Circle().fill(c.goldGradient))
            }.buttonStyle(.plain).accessibilityLabel(tr("تشغيل الإذاعة"))
        }.padding(14).frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 24).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(c.gold.opacity(0.18)))
    }
    private var community: some View {
        card(pad: 20) {
            eyebrow(tr("المجتمع")); Text(tr("شارك، واسأل، واحفظ")).font(F.amiri(28)).foregroundStyle(c.text)
            body(tr("ترى الصورة والفيديو قبل أن تُرفقهما، وتسأل باستطلاع، وتكتب سلسلة، وتحفظ ما يعجبك لترجع إليه."))
            VStack(alignment: .leading, spacing: 8) {
                Text(tr("أيّ التلاوات تسمع بعد الفجر؟")).font(F.plex(14, .semibold)).foregroundStyle(c.text)
                ForEach([(tr("سورة الكهف"), 0.64, true), (tr("سورة الملك"), 0.36, false)], id: \.0) { n, v, win in
                    ZStack(alignment: .leading) {
                        RoundedRectangle(cornerRadius: 10).fill(c.text.opacity(0.06))
                        GeometryReader { g in Rectangle().fill(win ? c.gold.opacity(0.32) : c.text.opacity(0.1)).frame(width: g.size.width * v) }
                        HStack { Text(n).font(F.plex(13, win ? .semibold : .medium)).foregroundStyle(c.text); Spacer(); Text(L.digits("\(Int(v * 100))٪")).font(F.plex(13)).foregroundStyle(c.text) }.padding(.horizontal, 12)
                    }.frame(height: 38).clipShape(RoundedRectangle(cornerRadius: 10))
                }
                Text(tr("مثال على استطلاع")).font(F.plex(11.5)).foregroundStyle(c.muted)
            }.padding(14).background(RoundedRectangle(cornerRadius: 18).fill(inset)).padding(.top, 8)
            CenteredFlow(spacing: 6, rowSpacing: 6) {
                ForEach(["معاينة قبل الإرفاق", "استطلاعات", "سلاسل", "المحفوظات", "الوسوم", "تعديل المنشور"], id: \.self) { n in
                    Text(tr(n)).font(F.plex(12.5)).foregroundStyle(c.gold2).padding(.horizontal, 12).padding(.vertical, 6).overlay(Capsule().strokeBorder(c.gold.opacity(0.28)))
                }
            }.padding(.top, 6)
        }
    }
    private var more: some View {
        card(pad: 20) {
            eyebrow(tr("وأيضًا"))
            VStack(spacing: 0) {
                row4("bell", tr("الأذان في وقته بصوت المؤذن الذي تختاره"), tr("والإقامة والتذكيرات بأصواتها")); Hairline(inset: 48)
                row4("book", tr("الأذكار كاملة من حصن المسلم"), tr("ومع كل ذكر فضله وعدده ومصدره")); Hairline(inset: 48)
                row4("palette", tr("لون الويدجت على ذوقك"), tr("اضغط مطوّلًا على الويدجت واختر «تعديل الأداة»")); Hairline(inset: 48)
                row4("calendar", tr("سنن الجمعة وفضائلها"), tr("بالترتيب مع أحاديثها، وتذكير بسورة الكهف"))
            }
        }
    }
    private var head: some View {
        VStack(spacing: 12) {
            // the home-screen icon the user picked under «أيقونة التطبيق»
            Image("IconPreview-\(UIApplication.shared.alternateIconName.map { String($0.dropFirst("AppIcon-".count)) } ?? "emerald")").resizable().scaledToFill()
                .frame(width: 80, height: 80).clipShape(RoundedRectangle(cornerRadius: 21, style: .continuous)).shadow(color: .black.opacity(0.4), radius: 10, y: 4)
            Text(tr("الإصدار {0}", L.digits(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? WhatsNew.round))).font(F.plex(13, .semibold)).foregroundStyle(c.gold2)
                .padding(.horizontal, 14).padding(.vertical, 5).background(Capsule().fill(c.gold.opacity(0.08))).overlay(Capsule().strokeBorder(c.gold.opacity(0.35)))
            Text(tr("الجديد في بدر التلاوات")).font(F.amiri(32)).foregroundStyle(c.text).multilineTextAlignment(.center)
            body(tr("جمعنا لك أهم ما تغيّر في هذا التحديث."), 15)
        }.frame(maxWidth: .infinity).padding(.bottom, 16)
    }
    // new recitations: equal posters in a row, dragged sideways, the title and the reciter under each; dots show where the
    // row is. For show only: they tell what was added, they open nothing.
    @ViewBuilder private func recitations(_ s: Site?) -> some View {
        let tiles = WhatsNew.tiles(s)
        if !tiles.isEmpty {
            let n = tiles.count, contentW = CGFloat(n) * 150 + CGFloat(n - 1) * 10 + 40
            VStack(alignment: .leading, spacing: 6) {
                VStack(alignment: .leading, spacing: 6) {
                    eyebrow(tr("تلاوات جديدة")); Text(tr("أحدث ما أُضيف")).font(F.amiri(26)).foregroundStyle(c.text)
                }.padding(.horizontal, 20).padding(.top, 20)
                // the posters in a row dragged sideways; where the first poster is on the screen tells how far it has gone
                let maxS = max(0, contentW - rowW)
                let shown = min(maxS, rowMoved)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 10) {
                        ForEach(Array(tiles.enumerated()), id: \.element.id) { i, t in
                            poster(t).background {
                                if i == 0 {
                                    GeometryReader { g in
                                        let x = g.frame(in: .global).minX
                                        Color.clear
                                            .onAppear { rowX0 = x }
                                            .onChange(of: x) { nx in rowMoved = abs(nx - (rowX0 ?? nx)) }
                                    }
                                }
                            }
                        }
                    }.padding(.horizontal, 20)
                }
                .background(GeometryReader { g in Color.clear.onAppear { rowW = g.size.width }.onChange(of: g.size.width) { rowW = $0 } })
                .padding(.top, 10)
                // the dots: which part of the row is in sight (none when it all fits)
                if rowW > 0 && maxS > 1 {
                    let on = Int((shown / maxS * CGFloat(n - 1)).rounded())
                    HStack(spacing: 5) {
                        ForEach(0..<n, id: \.self) { i in Capsule().fill(i == on ? c.gold : c.text.opacity(0.25)).frame(width: i == on ? 16 : 5, height: 5) }
                    }.frame(maxWidth: .infinity).padding(.top, 6).animation(.easeOut(duration: 0.2), value: on)
                }
            }
            .padding(.bottom, 18).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 24).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(c.gold.opacity(0.18)))
        }
    }
    private func poster(_ t: WhatsNew.Tile) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            // the picture fills its frame without widening it
            Color.clear.frame(width: 150, height: 200)
                .overlay { if let a = t.asset { Image(a).resizable().scaledToFill() } else { RemoteImage(raw: t.image) } }
                .clipShape(RoundedRectangle(cornerRadius: 18)).overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(.white.opacity(0.08)))
                .overlay(alignment: .topLeading) { Text(tr("جديد")).font(F.plex(10.5, .bold)).foregroundStyle(.white).padding(.horizontal, 8).padding(.vertical, 2).background(Capsule().fill(.black.opacity(0.45))).padding(8) }
            ATText(t.title).font(F.amiri(17)).foregroundStyle(c.text).lineLimit(2).fixedSize(horizontal: false, vertical: true).padding(.top, 8).padding(.horizontal, 2)
            ATText(t.sub).font(F.plex(11.5)).foregroundStyle(c.muted).lineLimit(1).padding(.horizontal, 2)
        }.frame(width: 150, alignment: .leading)
    }
    @ViewBuilder private func reciters(_ s: Site?) -> some View {
        let recs = WhatsNew.reciters(s)
        if !recs.isEmpty {
            card(pad: 14) {
                eyebrow(tr("مشايخ جدد")).padding(.horizontal, 6).padding(.top, 6)
                ForEach(Array(recs.enumerated()), id: \.element.id) { i, r in
                    if i > 0 { Hairline(inset: 70) }
                    HStack(spacing: 14) {
                        RemoteImage(raw: r.image).frame(width: 52, height: 52).clipShape(Circle())
                            .padding(2).background(Circle().fill(LinearGradient(colors: [c.gold2, c.gold.mix(.black, 0.3)], startPoint: .topLeading, endPoint: .bottomTrailing)))
                        VStack(alignment: .leading, spacing: 0) {
                            Text(WhatsNew.bare(r.shown)).font(F.amiri(18)).foregroundStyle(c.text).lineLimit(1)
                            Text(tr("تلاواته الآن في قسم التلاوات")).font(F.plex(12.5)).foregroundStyle(c.muted).lineLimit(1)
                        }
                        Spacer(minLength: 4)
                        Button { leave { UIState.shared?.go(.reciter(r.id)) } } label: {
                            HStack(spacing: 6) { SiteIcon(name: "play", size: 12, color: c.gold2); Text(tr("استمع")).font(F.plex(13, .semibold)).foregroundStyle(c.gold2) }
                                .padding(.horizontal, 14).frame(height: 36).overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(c.gold.opacity(0.3)))
                        }.buttonStyle(.plain)
                    }.padding(.horizontal, 6).frame(height: 72)
                }
            }
        }
    }
    private var friday: some View {
        card {
            eyebrow(tr("يوم الجمعة")); Text(tr("سنن الجمعة في مكان واحد")).font(F.amiri(26)).foregroundStyle(c.text)
            body(tr("السنن الست بالترتيب مع أحاديثها في قسم الأذكار، وتعلّم كل سنّة تؤديها. ويصلك تذكير بقراءة سورة الكهف ليلة الجمعة وصباحها يفتح لك المصحف عليها، وتذكير بالسنن قبل الصلاة."))
            Button { leave { UIState.shared?.adhkarTab = "friday"; UIState.shared?.go(.adhkar) } } label: {
                VStack(spacing: 0) {
                    ForEach(Array([(tr("الاستعداد"), true), (tr("التبكير إلى المسجد"), true), (tr("قراءة سورة الكهف"), false)].enumerated()), id: \.offset) { i, x in
                        if i > 0 { Hairline(inset: 32) }
                        HStack(spacing: 10) {
                            ZStack {
                                Circle().fill(x.1 ? c.gold : .clear); Circle().strokeBorder(x.1 ? .clear : c.gold.opacity(0.45), lineWidth: 1.5)
                                if x.1 { SiteIcon(name: "check", size: 13, color: c.onGold) }
                            }.frame(width: 22, height: 22)
                            Text(x.0).font(F.plex(14)).foregroundStyle(x.1 ? c.muted : c.text).frame(maxWidth: .infinity, alignment: .leading)
                            if !x.1 { Text(tr("اقرأ الآن")).font(F.plex(12)).foregroundStyle(c.gold2) }
                        }.frame(height: 44)
                    }
                }.padding(.horizontal, 14).padding(.vertical, 4).background(RoundedRectangle(cornerRadius: 16).fill(Color.black.opacity(0.2))).contentShape(Rectangle())
            }.buttonStyle(.plain).padding(.top, 10)
        }
    }
    private var salawat: some View {
        card {
            eyebrow(tr("تذكير")); Text(tr("صلِّ على محمد ﷺ")).font(F.amiri(26)).foregroundStyle(c.text)
            body(tr("تذكير بالصلاة على النبي ﷺ كل نصف ساعة أو كل ساعة أو كل ساعتين أو مرة في اليوم، على حسب اختيارك."))
            VStack(alignment: .leading, spacing: 6) {
                Text(tr("عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:")).font(F.plex(12)).foregroundStyle(c.muted)
                Text(rtlText(tr("«من صلّى عليَّ واحدةً صلّى الله عليه عشرًا»"))).font(F.amiri(17, bold: false)).foregroundStyle(c.text).lineSpacing(10)
                Text(tr("رواه مسلم")).font(F.plex(12)).foregroundStyle(c.gold)
            }.padding(.horizontal, 16).padding(.vertical, 14).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 16).fill(Color.black.opacity(0.2))).padding(.top, 10)
        }
    }
    private var mushaf: some View {
        card {
            eyebrow(tr("المصحف")); Text(tr("المصحف يتابعك")).font(F.amiri(26)).foregroundStyle(c.text)
            body(tr("مع التلاوة تنزل الصفحة وحدها إلى الآية التي يقرؤها الشيخ، فلا تحتاج أن تبحث عنها."))
            VerseSample().padding(16).frame(maxWidth: .infinity)
                .background(RoundedRectangle(cornerRadius: 16).fill(Color(red: 0.957, green: 0.925, blue: 0.847))).padding(.top, 10)
        }
    }
    private var silent: some View {
        card {
            eyebrow(tr("الأذان")); Text(tr("يرنّ حتى في الصامت")).font(F.amiri(26)).foregroundStyle(c.text)
            body(tr("اختر الصلاة، فيرنّ أذانها بالصوت الذي اخترته ولو كان الهاتف على الصامت، وتوقفه بلمسة."))
            Toggle(isOn: Binding(get: { ringSilent }, set: { v in ringSilent = v; Task { let ok = await prayers.setRingSilent(v); if v && !ok { ringSilent = false } } })) {
                HStack(spacing: 12) {
                    SiteIcon(name: "bell", size: 22, color: c.gold)
                    VStack(alignment: .leading, spacing: 0) { Text(tr("يرنّ حتى في الصامت")).font(F.plex(15, .bold)).foregroundStyle(c.text); Text(tr("بصوت الأذان المختار")).font(F.plex(12.5)).foregroundStyle(c.muted) }
                }
            }.tint(c.gold).padding(.horizontal, 14).padding(.vertical, 10).background(RoundedRectangle(cornerRadius: 16).fill(c.surface2)).padding(.top, 10)
        }
    }
    @ViewBuilder private func pair(_ s: Site?) -> some View {
        let two: [(String, String, String)] = [WhatsNew.card(s, "power") ? ("power", tr("زر الباور يوقفه"), tr("ضغطة على زر الباور توقف الأذان، وقفل الشاشة أو فتحها لا يقطعه.")) : nil,
                                                WhatsNew.card(s, "night") ? ("moon", tr("قيام الليل والضحى"), tr("تذكير بصوتٍ بالثلث الأخير من الليل، وآخر بوقت صلاة الضحى.")) : nil].compactMap { $0 }
        if !two.isEmpty {
            HStack(alignment: .top, spacing: 12) {
                ForEach(two, id: \.0) { ic, t, d in
                    VStack(alignment: .leading, spacing: 8) {
                        Group { if ic == "power" { Image(systemName: "power").font(.system(size: 19, weight: .semibold)).foregroundStyle(c.gold2) } else { SiteIcon(name: ic, size: 22, color: c.gold2) } }
                            .frame(width: 44, height: 44).background(RoundedRectangle(cornerRadius: 14).fill(c.gold.opacity(0.12)))
                        Text(t).font(F.amiri(20)).foregroundStyle(c.text)
                        body(d, 13)
                    }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .background(RoundedRectangle(cornerRadius: 24).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(c.gold.opacity(0.18)))
                }
            }.fixedSize(horizontal: false, vertical: true)
        }
    }
    private var colors: some View {
        let five = [("fajr", tr("الفجر")), ("dhuhr", tr("الظهر")), ("asr", tr("العصر")), ("maghrib", tr("المغرب")), ("isha", tr("العشاء"))]
        let nk = prayers.next()?.key
        return card {
            eyebrow(tr("مواقيت الصلاة")); Text(tr("لكل صلاة لونها")).font(F.amiri(24)).foregroundStyle(c.text)
            body(tr("كل صلاة بلون سمائها، والصلاة القادمة أوضح من غيرها، والضحى وقيام الليل في سطر تحتها."), 13.5)
            HStack(spacing: 6) {
                ForEach(five, id: \.0) { k, _ in
                    RoundedRectangle(cornerRadius: 12).fill(PrayerSky.swatch(k)).frame(height: 60).overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(.white.opacity(0.07)))
                        .padding(k == nk ? 2 : 0).overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(k == nk ? c.gold2.opacity(0.7) : .clear))
                }
            }.padding(.top, 10)
            HStack(spacing: 6) { ForEach(five, id: \.0) { k, n in Text(n).font(F.plex(11, k == nk ? .bold : .medium)).foregroundStyle(k == nk ? c.gold2 : c.muted).frame(maxWidth: .infinity).lineLimit(1) } }
            Hairline().padding(.vertical, 4)
            HStack(spacing: 8) {
                ForEach([("duha", tr("صلاة الضحى")), ("qiyam", tr("قيام الليل"))], id: \.0) { k, n in
                    HStack(spacing: 10) { RoundedRectangle(cornerRadius: 7).fill(PrayerSky.swatch(k)).frame(width: 22, height: 22); Text(n).font(F.plex(13)).foregroundStyle(c.text).lineLimit(1); Spacer(minLength: 0) }
                        .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity).background(RoundedRectangle(cornerRadius: 14).fill(.black.opacity(0.2)))
                }
            }
        }
    }
}

/// Four ayahs on a mushaf page, the one being read under a rounded gold band drawn on its own words, line by line (the
/// text laid out by TextKit, so each band sits exactly on the ayah's glyphs) — as on Android.
struct VerseSample: UIViewRepresentable {
    func makeUIView(context: Context) -> BandTextView { BandTextView() }
    func updateUIView(_ v: BandTextView, context: Context) {}
    func sizeThatFits(_ p: ProposedViewSize, uiView v: BandTextView, context: Context) -> CGSize? {
        let w = p.width ?? 320
        return CGSize(width: w, height: ceil(v.sizeThatFits(CGSize(width: w, height: .greatestFiniteMagnitude)).height))
    }
}
final class BandTextView: UITextView {
    private let band = CAShapeLayer()
    private var hi = NSRange()
    init() {
        let tc = NSTextContainer(size: .zero), lm = NSLayoutManager(), ts = NSTextStorage()
        lm.addTextContainer(tc); ts.addLayoutManager(lm)
        super.init(frame: .zero, textContainer: tc)
        isEditable = false; isSelectable = false; isScrollEnabled = false; backgroundColor = .clear
        textContainerInset = UIEdgeInsets(top: 4, left: 0, bottom: 4, right: 0); textContainer.lineFragmentPadding = 0
        let ink = UIColor(red: 0.16, green: 0.14, blue: 0.09, alpha: 1)
        let pre = "وَٱلَّيۡلِ إِذَا عَسۡعَسَ \(ReadText.mark("١٧")) وَٱلصُّبۡحِ إِذَا تَنَفَّسَ \(ReadText.mark("١٨")) \u{2002}"
        let mid = "إِنَّهُۥ لَقَوۡلُ رَسُولࣲ كَرِيمࣲ \(ReadText.mark("١٩"))"
        let post = "\u{2002} ذِي قُوَّةٍ عِندَ ذِي ٱلۡعَرۡشِ مَكِينࣲ \(ReadText.mark("٢٠"))"
        let ps = NSMutableParagraphStyle(); ps.alignment = .center; ps.baseWritingDirection = .rightToLeft; ps.lineSpacing = 12
        let font = UIFont(name: "AmiriQuran-Regular", size: 18) ?? .systemFont(ofSize: 18)
        let soft: [NSAttributedString.Key: Any] = [.font: font, .paragraphStyle: ps, .foregroundColor: ink.withAlphaComponent(0.55)]
        let s = NSMutableAttributedString(string: "\u{202B}" + pre, attributes: soft)
        hi = NSRange(location: s.length, length: (mid as NSString).length)
        s.append(NSAttributedString(string: mid, attributes: [.font: font, .paragraphStyle: ps, .foregroundColor: ink]))
        s.append(NSAttributedString(string: post + "\u{202C}", attributes: soft))
        attributedText = s
        band.fillColor = UIColor(red: 0.79, green: 0.64, blue: 0.36, alpha: 0.38).cgColor
        band.strokeColor = UIColor(red: 0.54, green: 0.42, blue: 0.18, alpha: 0.35).cgColor
        band.lineWidth = 1
        layer.insertSublayer(band, at: 0)
    }
    required init?(coder: NSCoder) { fatalError() }
    override func layoutSubviews() {
        super.layoutSubviews()
        layoutManager.ensureLayout(for: textContainer)
        let g = layoutManager.glyphRange(forCharacterRange: hi, actualCharacterRange: nil)
        let path = UIBezierPath()
        layoutManager.enumerateEnclosingRects(forGlyphRange: g, withinSelectedGlyphRange: NSRange(location: NSNotFound, length: 0), in: textContainer) { r, _ in
            guard r.width > 1 else { return }
            // a little more room on the right, where the ayah starts (its first letter's marks reach out past it)
            let f = r.offsetBy(dx: self.textContainerInset.left, dy: self.textContainerInset.top)
            let h: CGFloat = 34, box = CGRect(x: f.minX - 8, y: f.midY - h / 2 + 2, width: f.width + 19, height: h)
            path.append(UIBezierPath(roundedRect: box, cornerRadius: 9))
        }
        band.frame = bounds; band.path = path.cgPath
    }
}

