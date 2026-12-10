import SwiftUI
import PhotosUI

/// Followers / following as a full screen with tabs, search and endless scrolling (as on X).
struct PeopleView: View {
    let handle: String
    @State var list: String
    @EnvironmentObject var cm: Community
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var rows: [Member] = []
    @State private var next = 0
    @State private var loading = false
    @State private var user: Member?
    @State private var q = ""
    @State private var sent = ""
    @State private var err: String?
    @State private var gen = 0
    @State private var following: [String: Bool] = [:]
    init(handle: String, list: String) { self.handle = handle; _list = State(initialValue: list) }
    private let tabs = [("verified", tr("الموثَّقون")), ("followers", tr("المتابِعون")), ("following", tr("يتابع"))]
    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
                Section {
                    HStack(spacing: 8) {
                        Ico(name: "magnifyingglass", size: 20).foregroundStyle(c.muted)
                        TextField(tr("ابحث بالاسم أو المعرّف"), text: $q).font(F.plex(15)).textInputAutocapitalization(.never).autocorrectionDisabled()
                        if !q.isEmpty { Button { q = "" } label: { Ico(name: "xmark.circle.fill", size: 20).foregroundStyle(c.muted) } }
                    }.padding(.horizontal, 14).frame(height: 42).background(Capsule().fill(c.surface)).padding(.horizontal, 16).padding(.vertical, 10)
                    ForEach(rows) { m in row(m); Divider().overlay(c.lineSoft) }
                    if loading { ProgressView().frame(maxWidth: .infinity).padding(24) }
                    else if rows.isEmpty { Empty(text: err ?? (sent.isEmpty ? (list == "verified" ? tr("لا يوجد متابِعون موثَّقون بعد.") : list == "following" ? tr("لا يتابع أحدًا بعد.") : tr("لا يوجد متابِعون بعد.")) : tr("لا توجد نتائج مطابقة.")), icon: "person.2") }
                    if next > 0 && !loading { Color.clear.frame(height: 1).onAppear { Task { await load(more: true) } } }
                } header: {
                    HStack(spacing: 0) {
                        ForEach(tabs, id: \.0) { t in
                            Button { if list != t.0 { list = t.0 } } label: {
                                VStack(spacing: 9) {
                                    Text(t.1).font(F.plex(15, list == t.0 ? .bold : .medium)).foregroundStyle(list == t.0 ? c.text : c.muted)
                                    Capsule().fill(list == t.0 ? c.gold : .clear).frame(width: 52, height: 4)
                                }.frame(maxWidth: .infinity).padding(.top, 10).contentShape(Rectangle())
                            }.buttonStyle(.plain)
                        }
                    }.background(c.bg.opacity(0.96)).overlay(alignment: .bottom) { Divider().overlay(c.line) }
                }
            }.padding(.bottom, 90)
        }
        .scrollDismissesKeyboard(.interactively)
        .task(id: q) { try? await Task.sleep(nanoseconds: 300_000_000); let v = q.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "@", with: ""); if v != sent { sent = v } }
        .task(id: list + "|" + sent) { await cm.loadMe(); await load() }
        .toolbar {
            ToolbarItem(placement: .principal) {
                VStack(spacing: 0) {
                    HStack(spacing: 4) { Text(user?.name ?? "@\(handle)").font(F.plex(15, .bold)).foregroundStyle(c.text).lineLimit(1); BadgeIcons(m: user) }
                    if user != nil { Text("\u{2066}@\(handle)\u{2069}").font(F.plex(11.5)).foregroundStyle(c.muted) }
                }
            }
        }
        .navigationBarTitleDisplayMode(.inline)
    }
    @ViewBuilder private func row(_ m: Member) -> some View {
        HStack(alignment: .center, spacing: 10) {
            Button { ui.path.append(.user(m.handle)) } label: {
                HStack(alignment: .center, spacing: 10) {
                    Avatar(m: m, size: 46)
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 4) { Text(m.name).font(F.plex(15, .bold)).foregroundStyle(c.text).lineLimit(1); BadgeIcons(m: m) }
                        HStack(spacing: 6) {
                            Text("\u{2066}@\(m.handle)\u{2069}").font(F.plex(13)).foregroundStyle(c.muted).lineLimit(1)
                            if m.followsMe && cm.me != nil { Text(tr("يتابعك")).font(F.plex(11)).foregroundStyle(c.muted).padding(.horizontal, 6).padding(.vertical, 1).background(RoundedRectangle(cornerRadius: 6).fill(c.surface2)) }
                        }
                        if !m.bio.isEmpty { Text(m.bio).font(F.plex(13.5)).foregroundStyle(c.text).lineLimit(2) }
                    }
                    Spacer(minLength: 0)
                }.contentShape(Rectangle())
            }.buttonStyle(.plain)
            if let me = cm.me, me.handle != m.handle {
                let on = following[m.handle] ?? m.iFollow
                Button {
                    following[m.handle] = !on
                    Task { if let e = await cm.follow(m.handle, !on) { following[m.handle] = on; ui.say(e) } else { ui.say(!on ? tr("تتابع @{0} الآن", m.handle) : tr("ألغيت متابعة @{0}", m.handle)) } }
                } label: {
                    Text(on ? tr("تتابعه") : m.followsMe ? tr("رد المتابعة") : tr("متابعة")).font(F.plex(13.5, .bold)).foregroundStyle(on ? c.text : c.onGold)
                        .padding(.horizontal, 16).padding(.vertical, 7)
                        .background(Capsule().fill(on ? AnyShapeStyle(Color.clear) : AnyShapeStyle(c.goldGradient)))
                        .overlay(Capsule().stroke(on ? c.line : .clear, lineWidth: 1))
                }.buttonStyle(Press())
            }
        }.padding(.horizontal, 16).padding(.vertical, 10)
    }
    private func load(more: Bool = false) async {
        if !more { gen += 1; rows = []; next = 0; err = nil }
        let g = gen
        loading = true
        do {
            let r = try await cm.people(handle, list: list, off: more ? next : 0, q: sent)
            guard g == gen else { return }
            let have = Set(rows.map(\.id))
            rows += r.people.filter { !have.contains($0.id) }; next = r.next
            if let u = r.user { user = u }
        } catch { if g == gen { err = Community.msg(error); next = 0 } }
        if g == gen { loading = false }
    }
}

/// The composer. A photo or video picked is shown first (MediaPreview) and attached only with ✓, then sent in the
/// background (progress on its thumbnail); a tap on a thumbnail opens it again (ALT text, remove). X's ring counter,
/// and — when the site has them — a poll, a thread of posts, @ / # suggestions. Leaving it unsent offers a draft.
struct ComposeView: View {
    let embed: String
    @EnvironmentObject var cm: Community
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var text = ""
    @State private var atts: [Att] = []
    @State private var pick: [PhotosPickerItem] = []
    @State private var pickVideo: PhotosPickerItem?
    /// picked, not attached yet: shown to be confirmed with ✓
    @State private var pending: PendingBox?
    /// an attached one opened again
    @State private var review: IntBox?
    @State private var loadingPick = false
    @State private var poll: [String]?
    @State private var hours = 24
    @State private var parts: [String] = []
    /// a thread cut short by an error: the last post that went out and how many of the parts followed it
    @State private var chainId = 0
    @State private var chainDone = 0
    /// kept back for an insult: its notice (HeldSheet)
    @State private var held: HeldPost?
    @State private var heldBack = false
    /// a thread's parts not sent when one was kept back (kept as a draft if the composer is left)
    @State private var heldRest: [String] = []
    @State private var busy = false
    @State private var progress = ""
    @State private var err: String?
    @State private var auth = false
    @State private var askLeave = false
    @State private var showDrafts = false
    @State private var draftCount = 0
    @State private var draftId: String?
    /// sent, or saved / dropped on the way out: nothing more to keep
    @State private var decided = false
    /// the ayah shown with the post: the one it was opened with, or one picked here (📖), or none (×)
    @State private var embedNow: String?
    @State private var ayahPick = false
    /// «اخترنا لك آية من المتاح بصوت …»: the ayah was changed to fit the chosen voice
    @State private var ayahNote = ""
    @EnvironmentObject private var ayahP: AyahPlayer
    @EnvironmentObject private var repo: Repo
    @State private var sugPeople: [Member] = []
    @State private var sugTags: [(tag: String, posts: Int)] = []
    @FocusState private var focus: Int?
    private var reply: Int { embed.hasPrefix("reply:") ? Int(embed.dropFirst(6)) ?? 0 : 0 }
    private var quote: Int { embed.hasPrefix("quote:") ? Int(embed.dropFirst(6)) ?? 0 : 0 }
    private var att: String { embedNow ?? (embed.hasPrefix("ayah:") || embed.hasPrefix("track:") ? embed : "") }
    private var hasVideo: Bool { atts.contains { $0.kind == "video" } }
    private var isEmpty: Bool { trim(text).isEmpty && atts.isEmpty && (embedNow ?? "").isEmpty && poll == nil && parts.allSatisfy { trim($0).isEmpty } }
    private var over: Bool { ulen(text) > 280 || parts.contains { ulen($0) > 280 } }
    private func trim(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if cm.me == nil {
                    Empty(text: tr("سجّل الدخول لتنشر في المجتمع."), icon: "lock")
                    GoldButton(title: tr("تسجيل الدخول")) { auth = true }.frame(maxWidth: .infinity)
                } else if let me = cm.me, me.limitedNow {
                    HStack(alignment: .top, spacing: 10) {
                        Ico(name: "shield", size: 20).foregroundStyle(c.gold)
                        Text(Community.limitMsg(me.limitedUntil, me.limitNote)).font(F.plex(14)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                    }.padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 18).fill(c.gold.opacity(0.08))).overlay(RoundedRectangle(cornerRadius: 18).stroke(c.gold.opacity(0.35)))
                } else { editor }
            }.padding(18)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if focus != nil && (!sugPeople.isEmpty || !sugTags.isEmpty) { SuggestBar(people: sugPeople, tags: sugTags) { insert($0) } }
        }
        .animation(.easeOut(duration: 0.2), value: sugPeople.count * 100 + sugTags.count)
        .background(Backdrop()).navigationTitle(reply > 0 ? tr("ردّ") : quote > 0 ? tr("اقتباس") : tr("منشور جديد")).navigationBarTitleDisplayMode(.inline)
    }
    private var live: some View {
        page
        .task {
            await cm.loadMe()
            // tests (BZ_ROUTE=heldsheet): the notice of a post kept back, as the poster sees it
            if RootView.shot == "heldsheet" { try? await Task.sleep(nanoseconds: 1_000_000_000); held = HeldPost(id: 0, preview: "انت *** يا ***، والله ما انت فاهم حاجة") }
            if Demo.on { await demoShot() }
        }
        .onAppear {
            draftCount = Drafts.all().count
            ui.leaveGuard = { guardLeave() }
            if let id = Drafts.pendingLoad { Drafts.pendingLoad = nil; if let d = Drafts.all().first(where: { $0.id == id }) { load(d) } }
            takeDesign()
        }
        .onDisappear {
            ui.leaveGuard = nil
            // left another way (a tab, the swipe): kept as a draft rather than lost
            if !decided && !isEmpty && pending == nil && review == nil && held == nil { saveDraft(); decided = true; ui.say(tr("حُفظ في المسودات")) }
        }
        .task(id: suggestKey) { await suggest(token) }
        .onChange(of: pick) { picked($0) }
        .bzSheet(isPresented: $ayahPick) {
            // the voice already chosen for the post (or the one of «آية اليوم»): the sheet can show his surahs only
            let r0 = embedRef(att), v0 = embedVoice(att, r0.0, r0.1, ayahP, repo)
            AyahPickSheet(s0: r0.0, a0: r0.1, rv0: v0, rec0: AyahOfDay.opts(ayahP, repo, r0.0, r0.1).first { $0.value == AyahPlayer.base(v0) }.map { RecChoice(value: $0.value, label: $0.label, img: repo.recImg($0.value, $0.label)) }) { s, a, v1 in
                ayahPick = false
                // he has not recited the ayah picked: it stays, in a voice that has it
                let v = AyahPlayer.inScope(ayahP.scope(v1), s, a) ? v1 : embedVoice("", s, a, ayahP, repo, fit: true)
                withAnimation(.easeOut(duration: 0.2)) { embedNow = "ayah:\(s):\(a)|\(v)"; ayahNote = "" }
            }.presentationDetents([.large])
        }
        .onChange(of: pickVideo) { pickedVideo($0) }
    }
    /// 10 Dec: a design from «صانع التصاميم» («انشر في المجتمع»): its words, and its video or picture attached and sent at
    /// once (it was made here, not picked) — they were left out
    private func takeDesign() {
        if !PendingAttach.text.isEmpty, text.isEmpty { text = PendingAttach.text }
        PendingAttach.text = ""
        guard let u = PendingAttach.url else { return }
        let isVideo = PendingAttach.video; PendingAttach.url = nil; PendingAttach.video = false
        if isVideo {
            guard cm.allowVideo else { return }
            // a copy of its own: the design maker may clear its file while this is sending
            let t = FileManager.default.temporaryDirectory.appendingPathComponent("post-\(UUID().uuidString).mp4")
            let src = (try? FileManager.default.copyItem(at: u, to: t)) != nil ? t : u
            Task { let a = Att(video: src); await a.loadThumb(); attach([a]) }
        } else if let img = UIImage(contentsOfFile: u.path) { attach([Att(image: img)]) }
    }
    private var suggestKey: String { "\(focus ?? -1)|" + (token ?? "") }
    private func picked(_ items: [PhotosPickerItem]) {
        guard !items.isEmpty else { return }
        loadingPick = true
        Task {
            var l: [Att] = []
            for it in items { if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { l.append(Att(image: img)) } }
            pick = []; loadingPick = false
            if l.isEmpty { err = Community.errors["type_not_allowed"] } else { pending = PendingBox(items: Array(l.prefix(max(1, 4 - atts.count)))) }
        }
    }
    private func pickedVideo(_ it: PhotosPickerItem?) {
        guard let it else { return }
        pickVideo = nil; loadingPick = true
        Task {
            defer { loadingPick = false }
            guard let mv = try? await it.loadTransferable(type: PickedMovie.self) else { err = Community.msg(CmError(code: "type_not_allowed", data: nil)); return }
            let a = Att(video: mv.url); await a.loadThumb()
            pending = PendingBox(items: [a])
        }
    }
    private var covered: some View {
        live
        // picked: seen first, attached only with ✓
        .fullScreenCover(item: $pending) { box in
            MediaPreview(items: box.items, confirm: true, allowAlt: cm.has("alt"), onConfirm: { pending = nil; attach(box.items) },
                         onCancel: { pending = nil; drop(box.items) })
                .environmentObject(cm).environment(\.pal, c)
        }
        // attached: opened again before posting
        .fullScreenCover(item: $review) { b in
            MediaPreview(items: atts, confirm: false, start: b.v, allowAlt: cm.has("alt"), onConfirm: {}, onCancel: { review = nil }, onRemove: { remove($0) })
                .environmentObject(cm).environment(\.pal, c)
        }
    }
    var body: some View {
        covered
        .bzSheet(isPresented: $auth) { AuthSheet() }
        .bzSheet(isPresented: $showDrafts) { DraftsSheet { d in showDrafts = false; DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { openDraft(d) } }.presentationDetents([.medium, .large]) }
        .confirmationDialog(tr("حفظ كمسودة؟"), isPresented: $askLeave, titleVisibility: .visible) {
            Button(tr("حفظ")) { saveDraft(); leave() }
            Button(tr("تجاهل"), role: .destructive) { drop(atts); leave() }
            Button(tr("إلغاء"), role: .cancel) {}
        } message: { Text(tr("يُحفظ على هذا الجهاز وتجده في «المسودات» عند كتابة منشور جديد.")) }
        // «حسنًا» leaves the composer; «اسحبه وعدّل الكلام» takes the post back and keeps its text here
        // (left after the notice: the post went to the review with its media already sent, so the picked video's copy in tmp
        // is deleted as after a post that went out — it stayed there, up to the size of the video)
        .sheet(item: $held, onDismiss: { if !heldBack { keepHeldRest(); drop(atts); decided = true; ui.leaveGuard = nil; if !ui.path.isEmpty { ui.path.removeLast() } }; heldBack = false; heldRest = [] }) { h in
            HeldSheet(preview: h.preview) { held = nil } onEdit: {
                Task { do { try await cm.withdraw(h.id); heldBack = true; decided = false; chainId = 0; chainDone = 0; held = nil; ui.say(tr("سُحب المنشور — عدّله وانشره من جديد")) } catch { ui.say(Community.msg(error)) } }
            }.presentationDetents([.medium, .large]).modifier(SheetSkin())
        }
    }

    @ViewBuilder private var editor: some View {
        if draftCount > 0 && reply == 0 && quote == 0 {
            HStack {
                Spacer()
                Button { showDrafts = true } label: {
                    HStack(spacing: 6) { Ico(name: "doc.text", size: 15, color: c.gold); Text(tr("المسودات")).font(F.plex(13.5, .semibold)).foregroundStyle(c.gold); Text(draftCount.ar).font(F.plex(12, .bold)).foregroundStyle(c.muted) }
                        .padding(.horizontal, 12).padding(.vertical, 6).overlay(Capsule().stroke(c.line))
                }.buttonStyle(Press())
            }
        }
        HStack(alignment: .top, spacing: 10) {
            Avatar(m: cm.me, size: 42)
            VStack(alignment: .leading, spacing: 10) {
                TextField(reply > 0 ? tr("اكتب ردّك…") : poll != nil ? tr("اكتب سؤالك…") : tr("بماذا تفكر؟"), text: $text, axis: .vertical)
                    .font(F.plex(16)).lineLimit(atts.isEmpty && poll == nil && parts.isEmpty ? 4...12 : 1...12).focused($focus, equals: 0).disabled(chainId > 0)
                if !atts.isEmpty || loadingPick { attachRow }
                if poll != nil {
                    PollEditor(options: Binding(get: { poll ?? ["", ""] }, set: { poll = $0 }), hours: $hours) { withAnimation(.easeOut(duration: 0.25)) { poll = nil } }
                        .transition(.opacity.combined(with: .move(edge: .top)))
                }
            }
        }
        .background(alignment: .topLeading) { if !parts.isEmpty { threadLine(top: 48) } }
        if !att.isEmpty {
            PostEmbed(e: att).overlay(alignment: .topTrailing) {
                Button { withAnimation(.easeOut(duration: 0.2)) { embedNow = ""; ayahNote = "" } } label: { Ico(name: "close", size: 14, color: .white).frame(width: 28, height: 28).background(Circle().fill(Color.black.opacity(0.6))) }
                    .buttonStyle(.plain).padding(.top, 14).padding(.trailing, 6).accessibilityLabel(tr("إزالة"))
            }.transition(.opacity)
            if att.hasPrefix("ayah:") { EmbedVoices(e: att, note: ayahNote) { e, n in embedNow = e; ayahNote = n } }
        }
        partsList
        if cm.has("threads") && parts.count < 24 && !trim(text).isEmpty { addPart }
        if let err { Text(err).font(F.plex(13)).foregroundStyle(c.danger).fixedSize(horizontal: false, vertical: true) }
        bar
    }
    private var attachRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Array(atts.enumerated()), id: \.element.id) { k, a in
                    AttThumb(a: a, showAlt: cm.has("alt"), open: { focus = nil; review = IntBox(v: k) }, remove: { withAnimation(.easeOut(duration: 0.25)) { remove(a) } }, retry: { send(a) })
                }
                if loadingPick { ProgressView().tint(c.gold).frame(width: 118, height: 118).background(RoundedRectangle(cornerRadius: 16).fill(c.surface2)) }
            }.padding(.vertical, 2)
        }
    }
    private func partText(_ k: Int) -> Binding<String> { Binding(get: { parts[safe: k] ?? "" }, set: { v in if k < parts.count { parts[k] = v } }) }
    private var partsList: some View {
        ForEach(parts.indices, id: \.self) { k in
            HStack(alignment: .top, spacing: 10) {
                Avatar(m: cm.me, size: 32).padding(.horizontal, 5)
                TextField(tr("أضف منشورًا آخر…"), text: partText(k), axis: .vertical)
                    .font(F.plex(15.5)).lineLimit(2...8).focused($focus, equals: k + 1).disabled(k < chainDone)
                VStack(spacing: 6) {
                    Button { withAnimation(.easeOut(duration: 0.22)) { if k < parts.count { _ = parts.remove(at: k) } } } label: { Ico(name: "close", size: 13, color: c.muted).frame(width: 28, height: 28) }
                        .buttonStyle(.plain).accessibilityLabel(tr("إزالة")).disabled(k < chainDone)
                    if ulen(parts[safe: k] ?? "") > 0 { CharRing(count: ulen(parts[safe: k] ?? ""), size: 20) }
                }
            }
            .background(alignment: .topLeading) { if k < parts.count - 1 { threadLine(top: 38) } }
            .transition(.opacity.combined(with: .move(edge: .top)))
        }
    }
    private var addPart: some View {
        Button { withAnimation(.easeOut(duration: 0.25)) { parts.append("") }; DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { focus = parts.count } } label: {
            HStack(spacing: 8) { Ico(name: "plus", size: 16, color: c.gold).frame(width: 30, height: 30).background(Circle().stroke(c.gold.opacity(0.5))); Text(tr("إضافة منشور")).font(F.plex(14, .semibold)).foregroundStyle(c.gold) }
                .padding(.leading, 6)
        }.buttonStyle(.plain)
    }
    private var publishTitle: String {
        if busy { return progress.isEmpty ? tr("لحظات…") : progress }
        if reply > 0 { return tr("ردّ") }
        return parts.isEmpty ? tr("نشر") : tr("نشر الكل")
    }
    /// the characters of the field being written
    private var count: Int {
        guard let f = focus, f > 0 else { return ulen(text) }
        return ulen(parts[safe: f - 1] ?? "")
    }
    private var bar: some View {
        HStack(spacing: 4) {
            let noMedia = poll != nil
            if cm.allowImages {
                PhotosPicker(selection: $pick, maxSelectionCount: max(1, 4 - atts.count), matching: .images) { Ico(name: "photo", size: 24.0).foregroundStyle(c.gold).frame(width: 40, height: 40) }
                    .disabled(hasVideo || atts.count >= 4 || noMedia || loadingPick).opacity(hasVideo || atts.count >= 4 || noMedia ? 0.4 : 1).accessibilityLabel(tr("صورة"))
            }
            // one video, alone in its post (as on the site and Android)
            if cm.allowVideo {
                PhotosPicker(selection: $pickVideo, matching: .videos) { Ico(name: "film", size: 24.0).foregroundStyle(c.gold).frame(width: 40, height: 40) }
                    .disabled(!atts.isEmpty || noMedia || loadingPick).opacity(!atts.isEmpty || noMedia ? 0.4 : 1).accessibilityLabel(tr("فيديو"))
            }
            if cm.has("polls") {
                Button { withAnimation(.easeOut(duration: 0.25)) { poll = poll == nil ? ["", ""] : nil } } label: { Ico(name: "chart.bar.xaxis", size: 22, color: c.gold).frame(width: 40, height: 40) }
                    .buttonStyle(.plain).disabled(!atts.isEmpty).opacity(!atts.isEmpty ? 0.4 : 1).accessibilityLabel(tr("استطلاع"))
            }
            // an ayah with the post (as on Android and the site)
            Button { ayahPick = true } label: { Ico(name: "book", size: 22, color: c.gold).frame(width: 40, height: 40) }
                .buttonStyle(.plain).accessibilityLabel(tr("آية"))
            Spacer(minLength: 6)
            CharRing(count: count)
            Rectangle().fill(c.line).frame(width: 1, height: 26).padding(.horizontal, 6)
            GoldButton(title: publishTitle) { publish() }.opacity(over ? 0.5 : 1).disabled(over)
        }
    }
    /// the line joining a thread's avatars
    private func threadLine(top: CGFloat) -> some View {
        Rectangle().fill(c.line).frame(width: 2).frame(maxHeight: .infinity).padding(.top, top).padding(.bottom, -10).padding(.leading, 20)
    }

    // MARK: media
    private func attach(_ l: [Att]) {
        withAnimation(.spring(response: 0.35, dampingFraction: 0.85)) { atts += l.prefix(max(0, (l.first?.kind == "video" ? 1 : 4) - atts.count)) }
        for a in l where atts.contains(where: { $0.id == a.id }) { send(a) }
    }
    private func send(_ a: Att) {
        a.task?.cancel(); a.state = 0; err = nil
        a.task = Task {
            do {
                if Demo.on {
                    if a.kind == "video" { cm.videoPct = 42; return }
                    let slow = atts.count > 1 && a === atts.last
                    try await Task.sleep(nanoseconds: slow ? 60_000_000_000 : 900_000_000)
                    a.media = CMedia(type: a.kind, url: "", path: "", w: 0, h: 0); a.state = 1; return
                }
                let m: CMedia
                if a.kind == "video", let u = a.video { m = try await cm.uploadVideo(u) } else if let i = a.image { m = try await cm.upload(i) } else { return }
                if Task.isCancelled { return }
                a.media = m; a.state = 1
            } catch { if !Task.isCancelled { a.state = 2; err = Community.msg(error) } }
        }
    }
    private func remove(_ a: Att) {
        a.task?.cancel()
        atts.removeAll { $0.id == a.id }
        if let u = a.video, !inDrafts(u) { try? FileManager.default.removeItem(at: u) }
    }
    /// picked files no longer needed (a draft's own files stay with the draft)
    private func drop(_ l: [Att]) { for a in l { a.task?.cancel(); if let u = a.video, !inDrafts(u) { try? FileManager.default.removeItem(at: u) } } }
    private func inDrafts(_ u: URL) -> Bool { u.deletingLastPathComponent().standardizedFileURL == Drafts.dir.standardizedFileURL }

    // MARK: publishing
    private func publish() {
        guard !busy else { return }
        focus = nil
        if atts.contains(where: { $0.state == 0 }) { err = tr("انتظر حتى يكتمل رفع الصور أو الفيديو."); return }
        if atts.contains(where: { $0.state == 2 }) { err = tr("تعذّر رفع بعضها — اضغط عليها لإعادة المحاولة أو أزلها."); return }
        if over { err = Community.errors["c_too_long"]; return }
        var opts: [String]?
        if let poll {
            let o = poll.map(trim).filter { !$0.isEmpty }
            if trim(text).isEmpty { err = tr("اكتب سؤال الاستطلاع."); return }
            if o.count < 2 { err = tr("اكتب خيارين على الأقل للاستطلاع."); return }
            opts = o
        }
        let rest = parts.map(trim).filter { !$0.isEmpty }
        let media = atts.compactMap { a -> CMedia? in
            guard var m = a.media else { return nil }
            if a.kind == "image" && cm.has("alt") { m.alt = uclip(trim(a.alt), 420) }
            return m
        }
        busy = true; err = nil
        Task {
            do {
                var last = chainId
                if last == 0 {
                    let r = try await cm.publish(text: text, media: media, embed: att, replyTo: reply, quoteOf: quote, poll: opts, hours: hours)
                    if let h = r.held { heldRest = rest; held = h; busy = false; return }
                    last = r.id; chainId = last; chainDone = 0
                }
                // a thread: each part a reply to the one before (the site allows a few posts a minute: a short wait when it asks)
                for (k, t) in rest.enumerated() where k >= chainDone {
                    progress = tr("نشر {0} من {1}", (k + 2).ar, (rest.count + 1).ar)
                    var tries = 0, r: (id: Int, held: HeldPost?) = (0, nil)
                    while true {
                        do { r = try await cm.publish(text: t, media: [], embed: "", replyTo: last, quoteOf: 0); break }
                        catch let e as CmError where e.code == "c_slow_down" && tries < 8 { tries += 1; try await Task.sleep(nanoseconds: 10_000_000_000) }
                    }
                    if let h = r.held { heldRest = Array(rest.dropFirst(k + 1)); held = h; busy = false; progress = ""; return }
                    last = r.id; chainId = last; chainDone = k + 1
                }
                finish(); ui.say(tr("نُشر ✓")); leave()
            } catch {
                err = Community.msg(error) + (chainId > 0 ? " " + tr("نُشر جزء من السلسلة — اضغط «نشر الكل» لإكمال الباقي.") : "")
            }
            busy = false; progress = ""
        }
    }
    /// the parts of a thread after one kept back: a draft of their own (as on the site)
    private func keepHeldRest() {
        guard let first = heldRest.first else { return }
        Drafts.save(Draft(id: UUID().uuidString, text: first, parts: Array(heldRest.dropFirst()), poll: nil, hours: 24, media: [], embed: "", at: Date().timeIntervalSince1970))
        ui.say(tr("حُفظ باقي السلسلة في المسودات"))
    }
    private func finish() {
        decided = true
        if let d = draftId { Drafts.remove(d); draftId = nil }
        drop(atts)
    }
    /// (the uploads still running stop: a Task outlives its view, and a video of up to 500 MB went on being sent after
    /// «حفظ» had kept it as a draft — it is sent again when the draft is opened)
    private func leave() { for a in atts { a.task?.cancel() }; decided = true; ui.leaveGuard = nil; if !ui.path.isEmpty { ui.path.removeLast() } }
    /// the bar's back button and the swipe: a composer with something in it asks first
    private func guardLeave() -> Bool {
        if decided || isEmpty || busy { return false }
        focus = nil; askLeave = true; return true
    }

    // MARK: drafts
    private func saveDraft() {
        var media: [DraftMedia] = []
        for a in atts {
            if a.kind == "image", let i = a.image, let f = Drafts.keep(i) { media.append(DraftMedia(kind: "image", file: f, alt: a.alt)) }
            else if a.kind == "video", let u = a.video, let f = Drafts.keepVideo(u) { media.append(DraftMedia(kind: "video", file: f, alt: "")) }
        }
        let id = draftId ?? UUID().uuidString
        if let old = draftId { Drafts.remove(old, except: Set(media.map(\.file))) }
        Drafts.save(Draft(id: id, text: text, parts: parts, poll: poll, hours: hours, media: media, embed: reply > 0 || quote > 0 ? embed : att, at: Date().timeIntervalSince1970))
        draftId = id; draftCount = Drafts.all().count
    }
    /// a draft from the list: here, or in its own composer (a reply's draft)
    private func openDraft(_ d: Draft) {
        let here = embed == "new" ? "" : embed
        // a new post's draft (with its ayah or not) opens here; a reply's or a quote's in its own composer
        let plain = { (e: String) in !e.hasPrefix("reply:") && !e.hasPrefix("quote:") }
        if d.embed != here && !(plain(d.embed) && plain(here)) {
            if !isEmpty { saveDraft() }
            for a in atts { a.task?.cancel() }
            decided = true; ui.leaveGuard = nil; Drafts.pendingLoad = d.id
            if !ui.path.isEmpty { ui.path[ui.path.count - 1] = .compose(d.embed.isEmpty ? "new" : d.embed) }
            return
        }
        if !isEmpty && draftId != d.id { saveDraft() }
        load(d)
    }
    private func load(_ d: Draft) {
        for a in atts { a.task?.cancel() }
        if reply == 0 && quote == 0 { embedNow = d.embed }
        text = d.text; parts = d.parts; poll = d.poll; hours = d.hours; draftId = d.id; chainId = 0; chainDone = 0; err = nil
        // the media still on the phone (a file gone since is left out)
        var l: [Att] = []
        for m in d.media {
            guard let u = Drafts.url(m.file) else { continue }
            if m.kind == "video" { let a = Att(video: u); Task { await a.loadThumb() }; l.append(a) }
            else if let i = UIImage(contentsOfFile: u.path) { let a = Att(image: i); a.alt = m.alt; l.append(a) }
        }
        atts = l
        for a in l { send(a) }
    }

    // MARK: @ / # suggestions
    /// the word being written, when it starts with @ or #
    private var token: String? {
        guard cm.fx, let f = focus else { return nil }
        let s = f == 0 ? text : (parts[safe: f - 1] ?? "")
        guard let ch = s.last, !ch.isWhitespace else { return nil }
        let w = s.split(whereSeparator: { $0.isWhitespace }).last.map(String.init) ?? ""
        return (w.hasPrefix("@") || (w.hasPrefix("#") && cm.has("tags"))) && w.count >= 2 ? w : nil
    }
    private func suggest(_ t: String?) async {
        guard let t else { if !sugPeople.isEmpty || !sugTags.isEmpty { sugPeople = []; sugTags = [] }; return }
        try? await Task.sleep(nanoseconds: 250_000_000)
        if Task.isCancelled { return }
        let q = String(t.dropFirst())
        if t.hasPrefix("@") {
            let l = await cm.mentionPeople(q)
            if !Task.isCancelled { sugPeople = Array(l.prefix(6)); sugTags = [] }
        } else {
            let l = await cm.trends(), k = q.lowercased()
            if !Task.isCancelled { sugTags = Array(l.filter { $0.tag.lowercased().hasPrefix(k) && $0.tag.lowercased() != k }.prefix(6)); sugPeople = [] }
        }
    }
    private func insert(_ s: String) {
        func rep(_ x: String) -> String { guard let r = x.range(of: "[@#][^\\s@#]*$", options: .regularExpression) else { return x }; return x.replacingCharacters(in: r, with: s + " ") }
        if let f = focus, f > 0 { if f - 1 < parts.count { parts[f - 1] = rep(parts[f - 1]) } } else { text = rep(text) }
        sugPeople = []; sugTags = []
    }

    // MARK: screenshots (simulator, BZ_DEMO=1): the composer in each of its states
    private func demoShot() async {
        try? await Task.sleep(nanoseconds: 700_000_000)
        let imgs = ["sunset", "dawn"].compactMap { SkyImages.image($0, small: false) }
        let vid = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("sample.mp4")
        let hasVid = FileManager.default.fileExists(atPath: vid.path)
        switch RootView.shot ?? "" {
        case "cmpreview":
            if hasVid { let a = Att(video: vid); await a.loadThumb(); pending = PendingBox(items: [a]) } else { pending = PendingBox(items: imgs.map { Att(image: $0) }) }
        case "cmpreviewimg": pending = PendingBox(items: imgs.map { Att(image: $0) })
        case "cmcompose":
            text = "سبحان الله وبحمده، سبحان الله العظيم. منظر الغروب اليوم من سطح المسجد كان آية من آيات الله؛ اللهم بارك لنا في أوقاتنا واجعل القرآن ربيع قلوبنا ونور صدورنا وجلاء أحزاننا وذهاب همومنا. شاركوني صوركم الجميلة لغروب اليوم في مدنكم، وتقبّل الله منا ومنكم صالح الأعمال 🌅"
            let l = imgs.map { Att(image: $0) }; l.first?.alt = "سماء الغروب بألوان ذهبية وبرتقالية فوق الأفق"
            attach(l)
            if cm.has("threads") { parts = ["وهذه صورة أخرى من الفجر 🌄"] }
        case "cmcompose2":
            text = "منظر الغروب اليوم من سطح المسجد 🌅"
            let l = imgs.map { Att(image: $0) }; l.first?.alt = "سماء الغروب بألوان ذهبية وبرتقالية فوق الأفق"
            attach(l)
        case "cmthreadc":
            text = "خمس فوائد من سورة الكهف 🧵"
            parts = ["الأولى: الفتنة في الدين، وعلاجها الصحبة الصالحة.", "الثانية: فتنة المال، وعلاجها معرفة حقيقة الدنيا."]
        case "cmvideo":
            text = "تلاوة اليوم من صلاة التراويح"
            if hasVid { let a = Att(video: vid); await a.loadThumb(); attach([a]) }
        case "cmpoll":
            text = "ما الوقت الذي تفضّله لحلقة التسميع؟"
            poll = ["بعد الفجر", "بعد المغرب", ""]; hours = 72
        case "cmmention":
            text = "بارك الله فيكم يا @ma"; focus = 0
        case "cmalt":
            let l = imgs.map { Att(image: $0) }; attach(l)
            try? await Task.sleep(nanoseconds: 500_000_000); review = IntBox(v: 0)
        case "cmdrafts":
            Demo.seedDrafts(); draftCount = Drafts.all().count
            try? await Task.sleep(nanoseconds: 300_000_000); showDrafts = true
        case "cmleave":
            text = "مسودة لم تكتمل بعد…"
            try? await Task.sleep(nanoseconds: 300_000_000); _ = guardLeave()
        default: break
        }
    }
}

/// A post kept back for an insult: a seal (a shield in a turning dashed ring), what happens next, the post as others would
/// have seen it (the words that kept it back as dots), «حسنًا» and «اسحبه وعدّل الكلام». As the site's notice.
struct HeldSheet: View {
    let preview: String
    let onOk: () -> Void
    let onEdit: () -> Void
    @Environment(\.pal) private var c
    @State private var turn = false
    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                ZStack {
                    Circle().stroke(c.gold.opacity(0.55), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4])).frame(width: 98, height: 98)
                        .rotationEffect(.degrees(turn ? 360 : 0)).animation(.linear(duration: 14).repeatForever(autoreverses: false), value: turn)
                    Circle().fill(c.gold.opacity(0.14)).frame(width: 84, height: 84)
                    Ico(name: "shield", size: 40).foregroundStyle(c.gold)
                    Text("!").font(.system(size: 17, weight: .heavy)).foregroundStyle(c.gold).offset(y: 1)
                }.padding(.top, 22).onAppear { turn = true }
                Text(tr("منشورك قيد المراجعة")).font(F.amiri(25)).foregroundStyle(c.text).padding(.top, 16)
                Text(tr("فيه كلمات لا تليق بمجتمعنا، فأرسلناه للإدارة لتراجعه. يظهر للجميع فور الموافقة عليه.")).font(F.plex(15)).foregroundStyle(c.muted)
                    .multilineTextAlignment(.center).lineSpacing(5).fixedSize(horizontal: false, vertical: true).padding(.top, 8).padding(.bottom, 16)
                if !preview.trimmingCharacters(in: .whitespaces).isEmpty {
                    marked.font(F.plex(15)).lineSpacing(6).lineLimit(5).frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16).padding(.vertical, 12)
                        .background(RoundedRectangle(cornerRadius: 16).fill(c.surface)).overlay(RoundedRectangle(cornerRadius: 16).stroke(c.danger.opacity(0.3), lineWidth: 1))
                }
                Button { onOk() } label: {
                    Text(tr("حسنًا")).font(F.plex(16, .bold)).foregroundStyle(c.onGold).frame(maxWidth: .infinity).frame(minHeight: 52)
                        .background(RoundedRectangle(cornerRadius: 16).fill(c.goldBrush))
                }.buttonStyle(Press()).padding(.top, 20)
                Button { onEdit() } label: { Text(tr("اسحبه وعدّل الكلام")).font(F.plex(14.5, .semibold)).foregroundStyle(c.gold).frame(maxWidth: .infinity).padding(12) }.padding(.top, 6)
            }.padding(.horizontal, 24).padding(.bottom, 12)
        }.environment(\.layoutDirection, L.dir)
    }
    /// the text, each word that kept it back as a rounded red mark with three dots in its middle
    private var marked: Text {
        let pill = Self.pill(UIColor(c.danger))
        return preview.components(separatedBy: "***").enumerated().reduce(Text("")) { t, p in
            (p.offset > 0 ? t + Text(" ") + Text(Image(uiImage: pill)).baselineOffset(-5) + Text(" ") : t) + Text(p.element).foregroundColor(c.text)
        }
    }
    /// the mark: 40 × 22 pt, the dots drawn as circles (centred exactly, whatever the font)
    static func pill(_ col: UIColor) -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 40, height: 22)).image { _ in
            col.withAlphaComponent(0.2).setFill(); UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: 40, height: 22), cornerRadius: 8).fill()
            col.setFill(); for i in 0..<3 { UIBezierPath(ovalIn: CGRect(x: 20 - 2.5 + CGFloat(i - 1) * 8, y: 8.5, width: 5, height: 5)).fill() }
        }
    }
}

struct AuthSheet: View {
    @EnvironmentObject var cm: Community
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var signup = false
    @State private var name = ""
    @State private var handle = ""
    @State private var pass = ""
    @State private var email = ""
    @State private var rejected = false
    @State private var busy = false
    @State private var err: String?
    @State private var mode = ""          // "" sign in / sign up · "forgot" · "code"
    @State private var code = ""
    /// a new account confirms its e-mail: the address the code was sent to, and the code typed
    @State private var sentTo: String?
    @State private var vcode = ""
    var body: some View {
        if mode.isEmpty { authForm } else { forgotForm }
    }
    private var forgotForm: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(mode == "forgot" ? tr("نسيت كلمة المرور") : tr("رمز التحقق")).font(F.amiri(26)).foregroundStyle(c.text)
                Text(mode == "forgot" ? tr("اكتب اسم المستخدم أو البريد المسجّل في حسابك، وسنرسل رمز تحقق من ٦ أرقام إلى بريدك.")
                     : tr("إن كان الحساب مرتبطًا ببريد، فقد أرسلنا إليه رمزًا من ٦ أرقام صالحًا ١٥ دقيقة. راجع البريد الوارد ومجلد الرسائل غير المرغوب فيها (Spam)."))
                    .font(F.plex(13.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
                if mode == "forgot" {
                    TextField(tr("اسم المستخدم أو البريد"), text: $handle).textInputAutocapitalization(.never).autocorrectionDisabled().padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                } else {
                    TextField(tr("رمز التحقق (٦ أرقام)"), text: Binding(get: { code }, set: { v in
                        let digits = v.map { ch -> Character in if let d = tr("٠١٢٣٤٥٦٧٨٩").firstIndex(of: ch) { return Character(String(tr("٠١٢٣٤٥٦٧٨٩").distance(from: tr("٠١٢٣٤٥٦٧٨٩").startIndex, to: d))) }; return ch }.filter { $0.isASCII && $0.isNumber }
                        code = String(String(digits).prefix(6)) }))
                        .keyboardType(.numberPad).textContentType(.oneTimeCode).multilineTextAlignment(.center).font(.system(size: 22, weight: .semibold, design: .rounded))
                        .environment(\.layoutDirection, .leftToRight).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                    SecureField(tr("كلمة المرور الجديدة (8 أحرف على الأقل)"), text: $pass).textContentType(.newPassword).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                }
                if let err { Text(err).font(F.plex(13)).foregroundStyle(c.danger) }
                GoldButton(title: busy ? tr("لحظات…") : (mode == "forgot" ? tr("إرسال الرمز") : tr("تغيير كلمة المرور"))) {
                    guard !busy else { return }
                    let login = handle.trimmingCharacters(in: .whitespaces)
                    if mode == "forgot" && login.isEmpty { err = tr("اكتب اسم المستخدم أو البريد."); return }
                    if mode == "code" && code.count != 6 { err = tr("اكتب الرمز المكوّن من ٦ أرقام."); return }
                    if mode == "code" && pass.count < 8 { err = tr("كلمة المرور 8 أحرف على الأقل."); return }
                    busy = true; err = nil
                    Task {
                        do {
                            if mode == "forgot" { try await cm.forgotSend(login); pass = ""; mode = "code" }
                            else {
                                let u = try await cm.forgotReset(login, code: code, password: pass)
                                do { try await cm.login(u, pass); ui.say(tr("تم تغيير كلمة المرور — أهلًا بك")); dismiss() }
                                catch { ui.say(tr("تم تغيير كلمة المرور — سجّل الدخول بها الآن")); mode = ""; signup = false }
                            }
                        } catch { err = Community.msg(error); if (error as? CmError)?.code == "code_expired" { code = "" } }
                        busy = false
                    }
                }.frame(maxWidth: .infinity)
                Button(mode == "code" ? tr("لم يصلك الرمز؟ أرسله مرة أخرى") : tr("رجوع إلى تسجيل الدخول")) {
                    if mode == "code" { Task { do { try await cm.forgotSend(handle.trimmingCharacters(in: .whitespaces)); ui.say(tr("أُرسل رمز جديد إن كان الحساب مرتبطًا ببريد")) } catch { ui.say(Community.msg(error)) } } }
                    else { mode = ""; err = nil }
                }.font(F.plex(14, .semibold)).foregroundStyle(c.gold).frame(maxWidth: .infinity)
            }.padding(22).font(F.plex(15))
        }.background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
    }
    private var authForm: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(signup ? tr("إنشاء حساب") : tr("تسجيل الدخول")).font(F.amiri(26)).foregroundStyle(c.text)
                HStack { Pill(title: tr("دخول"), on: !signup) { signup = false }; Pill(title: tr("حساب جديد"), on: signup) { signup = true } }
                if signup { field(tr("الاسم"), $name) }
                TextField(signup ? tr("اسم المستخدم (إنجليزي)") : tr("اسم المستخدم أو البريد"), text: Binding(get: { handle }, set: { v in
                    if signup { let ok = String(v.lowercased().replacingOccurrences(of: " ", with: "_").filter { ("a"..."z").contains($0) || ("0"..."9").contains($0) || $0 == "_" }.prefix(20)); rejected = ok.count < min(20, v.count); handle = ok } else { handle = v }
                })).textInputAutocapitalization(.never).autocorrectionDisabled().padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                if signup { Text(rejected ? tr("اسم المستخدم بالحروف الإنجليزية فقط — غيّر لغة لوحة المفاتيح إلى الإنجليزية") : tr("حروف إنجليزية وأرقام و _ (3–20)، واكتب اسمك العربي في خانة «الاسم»")).font(F.plex(11.5)).foregroundStyle(rejected ? c.danger : c.faint) }
                SecureField(signup ? tr("كلمة المرور (8 أحرف على الأقل)") : tr("كلمة المرور"), text: $pass).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                if signup {
                    TextField(tr("البريد الإلكتروني"), text: Binding(get: { email }, set: { v in if v != email { sentTo = nil; vcode = "" }; email = v })).keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                    if let to = sentTo {
                        Text(tr("أرسلنا رمزًا من ٦ أرقام إلى {0} صالحًا ١٥ دقيقة — راجع البريد الوارد ومجلد الرسائل غير المرغوب فيها (Spam).", to)).font(F.plex(13.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
                        TextField(tr("رمز التحقق (٦ أرقام)"), text: Binding(get: { vcode }, set: { vcode = Self.digits6($0) }))
                            .keyboardType(.numberPad).textContentType(.oneTimeCode).multilineTextAlignment(.center).font(.system(size: 22, weight: .semibold, design: .rounded))
                            .environment(\.layoutDirection, .leftToRight).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                    }
                }
                if signup { Text(tr("بإنشاء الحساب توافق على آداب المجتمع: لا محتوى مسيئًا أو مخالفًا أو إساءة لأحد. يمكنك الإبلاغ عن أي منشور وحظر أي حساب، وتراجع الإدارة البلاغات وتحذف المخالف وتوقف صاحبه.")).font(F.plex(11.5)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true) }
                if let err { Text(err).font(F.plex(13)).foregroundStyle(c.danger) }
                GoldButton(title: busy ? tr("لحظات…") : (signup ? (sentTo != nil ? tr("تأكيد البريد وإنشاء الحساب") : tr("إنشاء الحساب")) : tr("دخول"))) {
                    guard !busy else { return }
                    if signup && email.trimmingCharacters(in: .whitespaces).isEmpty { err = tr("اكتب بريدك الإلكتروني — نحتاجه لإرسال رمز استعادة الحساب إن نسيت كلمة المرور."); return }
                    if signup && sentTo != nil && vcode.count != 6 { err = tr("اكتب الرمز المكوّن من ٦ أرقام."); return }
                    busy = true; err = nil
                    Task {
                        do { if signup { try await cm.register(name: name, handle: handle, password: pass, email: email.trimmingCharacters(in: .whitespaces), code: sentTo != nil ? vcode : "") } else { try await cm.login(handle.trimmingCharacters(in: .whitespaces), pass) }
                             ui.say(signup ? tr("أهلًا {0} — حسابك جاهز", cm.me?.name ?? "") : tr("أهلًا {0}", cm.me?.name ?? "")); dismiss() }
                        catch {
                            let e = error as? CmError
                            if e?.code == "c_code_sent" { let m = e?.data?["email"].str ?? ""; sentTo = m.isEmpty ? email : m }
                            else { err = Community.msg(error) + ((e?.data?["left"].int ?? 0) > 0 ? " " + tr("(متبقٍ {0} محاولات)", e!.data!["left"].int.ar) : ""); if e?.code == "code_expired" { vcode = "" } }
                        }
                        busy = false
                    }
                }.frame(maxWidth: .infinity)
                if signup && sentTo != nil {
                    Button(tr("لم يصلك الرمز؟ أرسله مرة أخرى")) {
                        Task {
                            do { try await cm.register(name: name, handle: handle, password: pass, email: email.trimmingCharacters(in: .whitespaces)) }
                            catch { let e = error as? CmError; let w = e?.data?["wait"].int ?? 60
                                ui.say(e?.code == "c_code_sent" ? (e?.data?["sent"].bool() == false ? tr("انتظر {0} ثانية ثم أعد الإرسال", w.ar) : tr("أُرسل رمز جديد إلى بريدك")) : Community.msg(error)) }
                        }
                    }.font(F.plex(14, .semibold)).foregroundStyle(c.gold).frame(maxWidth: .infinity)
                }
                if !signup { Button(tr("نسيت كلمة المرور؟")) { mode = "forgot"; err = nil }.font(F.plex(14, .semibold)).foregroundStyle(c.gold).frame(maxWidth: .infinity) }
                Link(tr("سياسة الخصوصية"), destination: URL(string: Repo.site + "privacy")!).font(F.plex(12)).foregroundStyle(c.faint)
            }.padding(22).font(F.plex(15))
        }.background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
    }
    /// Arabic-Indic / Persian digits → ASCII, digits only, at most 6.
    static func digits6(_ v: String) -> String {
        String(String(v.compactMap { ch -> Character? in
            if let n = "٠١٢٣٤٥٦٧٨٩".firstIndex(of: ch) { return Character(String("٠١٢٣٤٥٦٧٨٩".distance(from: "٠١٢٣٤٥٦٧٨٩".startIndex, to: n))) }
            if let n = "۰۱۲۳۴۵۶۷۸۹".firstIndex(of: ch) { return Character(String("۰۱۲۳۴۵۶۷۸۹".distance(from: "۰۱۲۳۴۵۶۷۸۹".startIndex, to: n))) }
            return ch.isASCII && ch.isNumber ? ch : nil
        }).prefix(6))
    }
    private func field(_ p: String, _ b: Binding<String>) -> some View { TextField(p, text: b).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)) }
}

/// «تقييد (إدارة)»: read-only for a set time, lifted automatically — admins or a role with «تقييد أعضاء المجتمع».
struct LimitSheet: View {
    let m: Member
    @EnvironmentObject var cm: Community
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var hours: Double = 24
    @State private var days = ""
    @State private var note = ""
    @State private var busy = false
    @State private var err: String?
    private let opts: [(Double, String)] = [(1, tr("ساعة")), (6, tr("٦ ساعات")), (24, tr("يوم")), (72, tr("٣ أيام")), (168, tr("أسبوع")), (720, tr("شهر")), (-1, tr("عدد أيام…"))]
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(tr("تقييد \u{2066}@{0}\u{2069}", m.handle)).font(F.amiri(24)).foregroundStyle(c.text)
                if m.limitedNow { Text(tr("مقيّد حاليًا حتى {0}.", Community.limitDate(m.limitedUntil))).font(F.plex(14)).foregroundStyle(c.gold) }
                Text(tr("المقيَّد يتصفح ويقرأ فقط: لا ينشر ولا يرد ولا يعيد النشر ولا يعجب ولا يتابع حتى تنتهي المدة، ثم يُرفع التقييد تلقائيًا.")).font(F.plex(13)).foregroundStyle(c.muted).fixedSize(horizontal: false, vertical: true)
                Text(tr("المدة")).font(F.plex(14, .bold)).foregroundStyle(c.text)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 92), spacing: 8)], spacing: 8) {
                    ForEach(opts, id: \.0) { o in Pill(title: o.1, on: hours == o.0) { hours = o.0 } }
                }
                if hours < 0 { TextField(tr("عدد الأيام (1–365)"), text: $days).keyboardType(.numberPad).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface)) }
                TextField(tr("السبب (يظهر له — اختياري)"), text: $note).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                if let err { Text(err).font(F.plex(13)).foregroundStyle(c.danger) }
                GoldButton(title: busy ? tr("لحظات…") : tr("تقييد الحساب"), icon: "shield") {
                    let h = hours < 0 ? Double((Int(days) ?? 0) * 24) : hours
                    if h <= 0 { err = tr("اكتب عدد أيام التقييد"); return }
                    send(h)
                }.frame(maxWidth: .infinity)
                GhostButton(title: tr("إلغاء التقييد")) { send(0) }.frame(maxWidth: .infinity)
            }.padding(20)
        }.background(Backdrop()).presentationDetents([.medium, .large])
    }
    private func send(_ h: Double) {
        guard !busy else { return }; busy = true; err = nil
        Task {
            do { let t = try await cm.limit(m.handle, hours: h, note: h > 0 ? note.trimmingCharacters(in: .whitespaces) : ""); ui.say(t > 0 ? tr("قُيّد @{0} حتى {1}", m.handle, Community.limitDate(t)) : tr("أُلغي تقييد @{0}", m.handle)); dismiss() }
            catch { err = Community.msg(error) }
            busy = false
        }
    }
}
struct EditProfileSheet: View {
    @EnvironmentObject var cm: Community
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var bio = ""
    @State private var location = ""
    @State private var email = ""
    @State private var busy = false
    @State private var err: String?
    @State private var askDel = false
    @State private var delPass = ""
    @State private var delErr: String?
    @State private var avatarPick: PhotosPickerItem?
    @State private var avatarPath: String?
    @State private var avatarUrl: String?
    @State private var coverPick: PhotosPickerItem?
    @State private var coverPath: String?
    @State private var coverUrl: String?
    @State private var handle = ""
    @State private var website = ""
    @State private var curPass = ""
    @State private var newPass = ""
    private func field(_ t: Binding<String>, _ ph: String, _ icon: String? = nil, secure: Bool = false, lines: Bool = false) -> some View {
        HStack(spacing: 8) {
            if let icon { Image(systemName: icon).foregroundStyle(c.faint) }
            if secure { SecureField(ph, text: t) }
            else if lines { TextField(ph, text: t, axis: .vertical).lineLimit(2...5) }
            // one line, but laid out as the bio is: the one-line kind writes from the phone's language side, this one from the app's
            else { TextField(ph, text: Binding(get: { t.wrappedValue }, set: { t.wrappedValue = $0.replacingOccurrences(of: "\n", with: "") }), axis: .vertical)
                    .lineLimit(1).submitLabel(.done).textInputAutocapitalization(.never).autocorrectionDisabled(icon != nil) }
        }
        .padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(tr("تعديل الملف الشخصي")).font(F.amiri(24)).foregroundStyle(c.text)
                // (as Android and the website) the cover, and the photo over it
                PhotosPicker(selection: $coverPick, matching: .images) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 18).fill(c.surface3)
                        if let cv = coverUrl ?? cm.me?.cover, !cv.isEmpty { RemoteImage(raw: cv).frame(maxWidth: .infinity).frame(height: 120).clipShape(RoundedRectangle(cornerRadius: 18)) }
                        HStack(spacing: 6) { Image(systemName: "camera.fill"); Text(tr("الغلاف")).font(F.plex(16)) }
                            .foregroundStyle(.white).padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(Color.black.opacity(0.6)))
                    }.frame(maxWidth: .infinity).frame(height: 120).contentShape(Rectangle())
                }.buttonStyle(.plain)
                PhotosPicker(selection: $avatarPick, matching: .images) {
                    ZStack {
                        Group {
                            if let a = avatarUrl { RemoteImage(raw: a).frame(width: 80, height: 80).clipShape(Circle()) } else { Avatar(m: cm.me, size: 80) }
                        }.padding(4).background(Circle().fill(c.bg2))
                        Image(systemName: "camera.fill").foregroundStyle(.white).padding(7).background(Circle().fill(Color.black.opacity(0.6)))
                    }
                }.buttonStyle(.plain).padding(.leading, 12).padding(.top, -42)
                field($name, tr("الاسم"))
                field($handle, tr("اسم المستخدم"), "at")
                field($bio, tr("نبذة"), lines: true)
                field($location, tr("المكان"), "mappin")
                field($website, tr("الموقع (https://…)"), "link")
                field($email, tr("البريد الإلكتروني (لاستعادة الحساب)"), "envelope")
                Text(tr("تغيير كلمة المرور")).font(F.plex(14, .semibold)).foregroundStyle(c.gold).padding(.top, 6)
                field($curPass, tr("كلمة المرور الحالية"), secure: true)
                field($newPass, tr("كلمة المرور الجديدة (8 أحرف على الأقل)"), secure: true)
                if let err { Text(err).font(F.plex(13)).foregroundStyle(c.danger) }
                HStack {
                    GoldButton(title: busy ? tr("لحظات…") : tr("حفظ"), icon: "checkmark") {
                        guard let me = cm.me, !busy else { return }; busy = true; err = nil
                        let h = handle.trimmingCharacters(in: .whitespaces)
                        var f = ["name": name, "handle": h.isEmpty ? me.handle : h, "bio": bio, "location": location, "website": website, "email": email]
                        if let a = avatarPath { f["avatar"] = a }
                        if let cv = coverPath { f["cover"] = cv }
                        if !newPass.isEmpty { f["password"] = curPass; f["newPassword"] = newPass }
                        Task { do { try await cm.saveProfile(f); ui.say(tr("حُفظ ملفك الشخصي")); dismiss() } catch { err = Community.msg(error) }; busy = false }
                    }
                    GhostButton(title: tr("خروج"), icon: "rectangle.portrait.and.arrow.right") { Task { await cm.logout(); ui.say(tr("سُجّل خروجك")); dismiss() } }
                }
                Divider().overlay(c.line).padding(.vertical, 8)
                if !askDel {
                    Button { askDel = true } label: { Label(tr("حذف حسابي"), systemImage: "trash").font(F.plex(15, .semibold)).foregroundStyle(c.danger) }
                } else {
                    Text(tr("حذف الحساب نهائيًا")).font(F.plex(15, .bold)).foregroundStyle(c.danger)
                    Text(tr("سيُحذف حسابك وكل منشوراتك وردودك وصورك وإعجاباتك ومتابعاتك فورًا، ولا يمكن التراجع. اكتب كلمة المرور للتأكيد.")).font(F.plex(13)).foregroundStyle(c.muted)
                    SecureField(tr("كلمة المرور"), text: $delPass).padding(13).background(RoundedRectangle(cornerRadius: 14).fill(c.surface))
                    if let delErr { Text(delErr).font(F.plex(13)).foregroundStyle(c.danger) }
                    HStack {
                        GhostButton(title: tr("إلغاء")) { askDel = false; delPass = "" }
                        Button { Task { do { try await cm.deleteAccount(delPass); ui.say(tr("حُذف حسابك وكل بياناته")); dismiss() } catch { delErr = Community.msg(error) } } } label: {
                            Text(tr("احذف نهائيًا")).font(F.plex(15, .bold)).foregroundStyle(.white).padding(.horizontal, 20).frame(minHeight: 48).background(Capsule().fill(c.danger))
                        }
                    }
                }
                Link(tr("سياسة الخصوصية"), destination: URL(string: Repo.site + "privacy")!).font(F.plex(12)).foregroundStyle(c.faint)
            }.padding(22).font(F.plex(15))
        }
        .background(c.bg2.ignoresSafeArea()).environment(\.layoutDirection, L.dir)
        .onAppear { name = cm.me?.name ?? ""; bio = cm.me?.bio ?? ""; location = cm.me?.location ?? ""; email = cm.me?.email ?? ""; handle = cm.me?.handle ?? ""; website = cm.me?.website ?? "" }
        .onChange(of: avatarPick) { it in
            Task {
                guard let d = try? await it?.loadTransferable(type: Data.self), let img = UIImage(data: d) else { return }
                do { let m = try await cm.upload(img, kind: "avatar"); avatarPath = m.path; avatarUrl = m.url; ui.say(tr("رُفعت الصورة — اضغط حفظ")) } catch { ui.say(Community.msg(error)) }
            }
        }
        .onChange(of: coverPick) { it in
            Task {
                guard let d = try? await it?.loadTransferable(type: Data.self), let img = UIImage(data: d) else { return }
                do { let m = try await cm.upload(img, kind: "cover"); coverPath = m.path; coverUrl = m.url; ui.say(tr("رُفعت الصورة — اضغط حفظ")) } catch { ui.say(Community.msg(error)) }
            }
        }
    }
}

var REPORT_REASONS: [String] { [tr("محتوى مسيء أو غير لائق"), tr("إساءة أو تحرش"), tr("رسائل مزعجة (سبام)"), tr("معلومات مضللة"), tr("انتحال شخصية"), tr("سبب آخر")] }
var BLOCK_NOTE: String { tr("لن يتمكن من متابعتك أو رؤية منشوراتك أو التفاعل معك، ولن ترى منشوراته. تُلغى المتابعة بينكما.") }
var REL_DONE: [String: (String, String)] { ["block": (tr("حُظر الحساب — لن يرى منشوراتك ولن يتفاعل معك"), tr("أُلغي الحظر")), "mute": (tr("كُتم الحساب — لن تظهر لك منشوراته"), tr("أُلغي الكتم"))] }

/// «الحظر والكتم»: the accounts I blocked or muted, with undo.
struct BlockedView: View {
    @EnvironmentObject var cm: Community
    /* UI actions only: reading it does not redraw this view on every tab or sheet change */ private var ui: UIState { UIState.shared! }
    @Environment(\.pal) private var c
    @State private var kind = "block"
    @State private var list: [Member]?
    var body: some View {
        VStack(spacing: 0) {
            Picker("", selection: $kind) { Text(tr("المحظورون")).tag("block"); Text(tr("المكتومون")).tag("mute") }.pickerStyle(.segmented).padding(16)
            if let list {
                if list.isEmpty { Empty(text: kind == "block" ? tr("لم تحظر أحدًا.") : tr("لم تكتم أحدًا."), icon: "hand.raised"); Spacer() }
                else {
                    List(list) { m in
                        HStack(spacing: 10) {
                            Avatar(m: m, size: 40)
                            VStack(alignment: .leading) { Text(m.name).font(F.plex(14.5, .bold)); Text("\u{2066}@\(m.handle)\u{2069}").font(F.plex(12)).foregroundStyle(c.faint) }
                            Spacer()
                            GhostButton(title: kind == "block" ? tr("إلغاء الحظر") : tr("إلغاء الكتم")) {
                                Task { do { try await cm.rel(m.handle, kind, false); self.list = self.list?.filter { $0.id != m.id }; ui.say(REL_DONE[kind]!.1) } catch { ui.say(Community.msg(error)) } }
                            }
                        }.listRowBackground(Color.clear)
                    }.listStyle(.plain).scrollContentBackground(.hidden)
                }
            } else { ProgressView().padding(40); Spacer() }
        }
        .task(id: kind) { list = nil; do { list = try await cm.rels(kind) } catch { list = []; ui.say(Community.msg(error)) } }
        .navigationTitle(tr("الحظر والكتم")).navigationBarTitleDisplayMode(.inline)
    }
}

/// the post's ayah: (surah, ayah) written in it
func embedRef(_ e: String) -> (Int, Int) {
    guard let m = e.range(of: "^ayah:(\\d+):(\\d+)", options: .regularExpression) else { return (1, 1) }
    let sa = e[m].dropFirst(5).split(separator: ":").compactMap { Int($0) }
    return (max(1, min(114, sa.first ?? 1)), sa.count > 1 ? sa[1] : 1)
}
/// the voice of the post's ayah: the one written in it, else the one of «آية اليوم» (with fit, only a voice that has this ayah)
@MainActor func embedVoice(_ e: String, _ s: Int, _ a: Int, _ p: AyahPlayer, _ repo: Repo, fit: Bool = false) -> String {
    if let i = e.firstIndex(of: "|"), !e[e.index(after: i)...].isEmpty { return String(e[e.index(after: i)...]) }
    let opts = AyahOfDay.opts(p, repo, s, a).filter { !fit || $0.ok }.map(\.value)
    let pref = Store.shared.ayahReciter.isEmpty ? (repo.data?.site.dailyReciter ?? "yasser") : Store.shared.ayahReciter
    return opts.contains(pref) ? pref : (opts.contains("yasser") ? "yasser" : opts.first ?? "yasser")
}
/// «بصوت» under the post's ayah, as in «آية اليوم»: a voice that has not recited it gives one of his own ayahs instead, and says so
struct EmbedVoices: View {
    let e: String; let note: String; let set: (String, String) -> Void
    @EnvironmentObject var ayah: AyahPlayer
    @EnvironmentObject var repo: Repo
    @Environment(\.pal) private var c
    var body: some View {
        let (s, a) = embedRef(e)
        let rv0 = embedVoice(e, s, a, ayah, repo), rv = AyahPlayer.base(rv0)
        let vs = ayah.versions(rv, s, a)
        VStack(alignment: .leading, spacing: 8) {
            if !note.isEmpty {
                HStack(spacing: 8) { SiteIcon(name: "info", size: 17, color: c.gold); Text(note).font(F.plex(12.5)).foregroundStyle(c.muted); Spacer(minLength: 0) }
                    .padding(.horizontal, 12).padding(.vertical, 9).background(RoundedRectangle(cornerRadius: 14).fill(c.text.opacity(0.06)))
            }
            ReciterPhotos(opts: AyahOfDay.opts(ayah, repo, s, a).map { RecChoice(value: $0.value, label: $0.label, img: repo.recImg($0.value, $0.label)) }, value: rv) { v in
                ayah.stop()
                if let sc = ayah.scope(v), !sc.isEmpty, !AyahPlayer.inScope(sc, s, a), let p = sc.randomElement() {
                    set("ayah:\(p.0):\(Int.random(in: p.1...max(p.1, p.2)))|\(v)", tr("اخترنا لك آية من المتاح بصوت {0}", ayah.label(v, p.0, p.1)))
                } else { set("ayah:\(s):\(a)|\(v)", "") }
            }
            if vs.count > 1 { VersionList(list: vs, value: vs.contains { $0.value == rv0 } ? rv0 : rv) { v in ayah.stop(); set("ayah:\(s):\(a)|\(v)", note) } }
        }.padding(.top, 4)
    }
}
