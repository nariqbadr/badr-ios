import SwiftUI
import PhotosUI
import WidgetKit

/// «الويدجت الخاص»: ready designs on real photographs of the two Holy Mosques, a builder for one's own, and one's
/// saved designs. All of them are chosen on the home screen in one widget («الويدجت الخاص» → «تعديل الأداة»).
struct WidgetStudioView: View {
    @Environment(\.pal) private var c
    @State private var tab = 0
    @State private var mine: [WDesign] = WDStore.mine
    @State private var draft = WidgetStudioView.blank()
    @State private var size: WDSize = .medium
    @State private var pick: PhotosPickerItem?
    @State private var rev = 0
    @State private var saved = false
    private let data = WDData.sample(t: { tr($0) })

    static func blank() -> WDesign { WDesign(id: "u-" + String(Int(Date().timeIntervalSince1970)), name: "", bg: "clockn", show: "times", accent: "7CE3A4", dim: 0.85, frame: true, font: "amiri", mine: true) }
    static let accents = ["7CE3A4", "F3D08A", "FFFFFF", "BFE3FF", "F1DDA2", "E8B4B8", "C9A45C", "9FD8CB"]
    static let inks = ["0E1714", "101A2A", "1E1420", "241A10", "2A2A2E", "0B2530"]
    static let shows: [(String, String)] = [("times", "مواقيت الصلاة"), ("next", "الصلاة القادمة"), ("date", "التاريخ الهجري"), ("ayah", "آية اليوم")]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Picker("", selection: $tab) {
                    Text(tr("تصاميم جاهزة")).tag(0); Text(tr("صمّم بنفسك")).tag(1); Text(tr("تصاميمي")).tag(2)
                }.pickerStyle(.segmented)
                switch tab {
                case 0: ready
                case 1: builder
                default: mineList
                }
                how
            }.padding(16)
        }
        .onChange(of: pick) { it in
            guard let it else { return }
            Task {
                if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) {
                    await MainActor.run { WDStore.setPicture(draft.id, img); draft.bg = "user"; rev += 1; pick = nil }
                }
            }
        }
    }

    // MARK: the ready designs, each in its three sizes

    private var ready: some View {
        VStack(alignment: .leading, spacing: 22) {
            Text(tr("صور حقيقية للحرمين بثلاثة أحجام. أضف «الويدجت الخاص» ثم اختر التصميم من «تعديل الأداة»، أو عدّل عليه واحفظه في تصاميمك.")).font(F.plex(13.5)).foregroundStyle(c.muted)
            ForEach(WDStore.ready) { x in
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text(tr(x.name)).font(F.amiri(21)).foregroundStyle(c.text)
                        Spacer()
                        Button { var y = x; y.id = WidgetStudioView.blank().id; y.name = tr(x.name); y.mine = true; draft = y; tab = 1 } label: {
                            Label(tr("عدّل عليه"), systemImage: "slider.horizontal.3").font(F.plex(13, .semibold)).foregroundStyle(c.gold)
                        }.buttonStyle(Press())
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .bottom, spacing: 12) {
                            ForEach(WDSize.allCases, id: \.self) { s in
                                VStack(spacing: 5) {
                                    WDPreview(x: x, size: s, data: data, scale: s == .small ? 0.8 : 0.62)
                                    Text(tr(sizeName(s))).font(F.plex(11)).foregroundStyle(c.faint)
                                }
                            }
                        }.padding(.vertical, 2)
                    }
                }
            }
        }
    }

    // MARK: the builder

    private var builder: some View {
        VStack(alignment: .leading, spacing: 16) {
            Picker("", selection: $size) { ForEach(WDSize.allCases, id: \.self) { Text(tr(sizeName($0))).tag($0) } }.pickerStyle(.segmented)
            HStack { Spacer(); WDPreview(x: draft, size: size, data: data, scale: size == .small ? 1.2 : 1).id(rev); Spacer() }
                .animation(.easeInOut(duration: 0.2), value: draft)
            section(tr("الخلفية")) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        PhotosPicker(selection: $pick, matching: .images) {
                            tile(on: draft.bg == "user") {
                                if draft.bg == "user", let i = WDStore.picture(draft, .small) { Image(uiImage: i).resizable().scaledToFill() }
                                else { VStack(spacing: 3) { Image(systemName: "photo.badge.plus").font(.system(size: 20)); Text(tr("صورتك")).font(F.plex(10.5)) }.foregroundStyle(c.gold).frame(maxWidth: .infinity, maxHeight: .infinity).background(c.surface2) }
                            }
                        }
                        Button { draft.bg = "ink" } label: { tile(on: draft.bg == "ink") { ZStack { Color(wdHex: draft.ink); Text(tr("لون")).font(F.plex(11, .semibold)).foregroundStyle(.white) } } }.buttonStyle(Press())
                        ForEach(WDPhotos.all, id: \.key) { p in
                            Button { draft.bg = p.key; draft.accent = p.accent } label: {
                                tile(on: draft.bg == p.key) { WDPhoto(img: WDStore.picture(WDesign(id: "", name: "", bg: p.key, show: "", accent: ""), .small), focus: p.focus, ink: .black) }
                            }.buttonStyle(Press())
                        }
                    }.padding(2)
                }
            }
            if draft.bg == "ink" { section(tr("لون الخلفية")) { swatches(Self.inks, $draft.ink) } }
            section(tr("ماذا تعرض")) {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    ForEach(Self.shows, id: \.0) { k, n in
                        Button { draft.show = k } label: {
                            Text(tr(n)).font(F.plex(13.5, .semibold)).frame(maxWidth: .infinity).padding(.vertical, 10)
                                .foregroundStyle(draft.show == k ? c.onGold : c.text)
                                .background(RoundedRectangle(cornerRadius: 12).fill(draft.show == k ? c.gold : c.surface2))
                        }.buttonStyle(Press())
                    }
                }
            }
            section(tr("لون الكتابة المميزة")) { swatches(Self.accents, $draft.accent) }
            if draft.bg != "ink" {
                section(tr("تظليل الصورة")) {
                    HStack { Image(systemName: "sun.max").foregroundStyle(c.muted); Slider(value: $draft.dim, in: 0.4...1).tint(c.gold); Image(systemName: "moon.fill").foregroundStyle(c.muted) }
                }
            }
            section(tr("الشكل")) {
                VStack(spacing: 10) {
                    Toggle(tr("إطار رفيع داخل الحافة"), isOn: $draft.frame).font(F.plex(14)).tint(c.gold)
                    Picker("", selection: $draft.font) { Text(tr("خط أميري")).tag("amiri"); Text(tr("خط بلكس")).tag("plex") }.pickerStyle(.segmented)
                }
            }
            section(tr("اسم التصميم")) {
                TextField(tr("مثلًا: مواقيتي بالليل"), text: $draft.name).font(F.plex(15)).padding(12)
                    .background(RoundedRectangle(cornerRadius: 12).fill(c.surface2))
            }
            Button {
                if draft.name.trimmingCharacters(in: .whitespaces).isEmpty { draft.name = tr("تصميمي") + " " + String(mine.count + 1) }
                WDStore.save(draft); mine = WDStore.mine
                WidgetCenter.shared.reloadTimelines(ofKind: "custom")
                saved = true
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { saved = false }
            } label: {
                Label(saved ? tr("حُفظ في تصاميمك") : tr("احفظ التصميم"), systemImage: saved ? "checkmark" : "square.and.arrow.down")
                    .font(F.plex(15, .semibold)).frame(maxWidth: .infinity).padding(.vertical, 13)
                    .foregroundStyle(c.onGold).background(RoundedRectangle(cornerRadius: 14).fill(c.gold))
            }.buttonStyle(Press())
            if mine.contains(where: { $0.id == draft.id }) {
                Button { draft = Self.blank(); rev += 1 } label: { Text(tr("تصميم جديد")).font(F.plex(14, .semibold)).foregroundStyle(c.gold).frame(maxWidth: .infinity) }.buttonStyle(Press())
            }
        }
    }

    // MARK: one's own designs

    private var mineList: some View {
        VStack(alignment: .leading, spacing: 18) {
            if mine.isEmpty {
                VStack(spacing: 8) {
                    Text(tr("صمّم ويدجت على ذوقك")).font(F.amiri(22)).foregroundStyle(c.text)
                    Text(tr("اختر الصورة وما تعرضه والألوان، واحفظه هنا لتختاره على الشاشة الرئيسية.")).font(F.plex(13.5)).foregroundStyle(c.muted).multilineTextAlignment(.center)
                    Button { tab = 1 } label: { Text(tr("صمّم بنفسك")).font(F.plex(14, .semibold)).foregroundStyle(c.onGold).padding(.horizontal, 22).padding(.vertical, 10).background(Capsule().fill(c.gold)) }.buttonStyle(Press()).padding(.top, 6)
                }.frame(maxWidth: .infinity).padding(.vertical, 30)
            }
            ForEach(mine) { x in
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(x.name).font(F.plex(15, .semibold)).foregroundStyle(c.text)
                        Spacer()
                        Button { draft = x; tab = 1; rev += 1 } label: { Image(systemName: "pencil").foregroundStyle(c.gold).frame(width: 34, height: 34) }.buttonStyle(Press())
                        Button { WDStore.remove(x.id); mine = WDStore.mine; WidgetCenter.shared.reloadTimelines(ofKind: "custom") } label: { Image(systemName: "trash").foregroundStyle(c.danger).frame(width: 34, height: 34) }.buttonStyle(Press())
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .bottom, spacing: 12) { ForEach(WDSize.allCases, id: \.self) { s in WDPreview(x: x, size: s, data: data, scale: s == .small ? 0.8 : 0.62) } }
                    }
                }
            }
        }
    }

    private var how: some View {
        Panel(pad: 14, lattice: false) {
            VStack(alignment: .leading, spacing: 6) {
                Text(tr("على الشاشة الرئيسية")).font(F.plex(14, .semibold)).foregroundStyle(c.text)
                Text(tr("أضف ويدجت «الويدجت الخاص» بالحجم الذي تريده، ثم المسه مطوّلًا ← «تعديل الأداة» ← «التصميم» واختر أحد التصاميم الجاهزة أو تصاميمك.")).font(F.plex(12.5)).foregroundStyle(c.muted)
            }
        }
    }

    // MARK: small parts

    private func sizeName(_ s: WDSize) -> String { s == .small ? "صغير" : s == .medium ? "متوسط" : "كبير" }
    private func section<V: View>(_ t: String, @ViewBuilder _ v: () -> V) -> some View {
        VStack(alignment: .leading, spacing: 8) { Text(t).font(F.plex(13, .semibold)).foregroundStyle(c.muted); v() }
    }
    private func tile<V: View>(on: Bool, @ViewBuilder _ v: () -> V) -> some View {
        v().frame(width: 62, height: 62).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(on ? c.gold : c.line, lineWidth: on ? 2.5 : 0.7))
    }
    private func swatches(_ l: [String], _ b: Binding<String>) -> some View {
        HStack(spacing: 10) {
            ForEach(l, id: \.self) { h in
                Button { b.wrappedValue = h } label: {
                    Circle().fill(Color(wdHex: h)).frame(width: 30, height: 30)
                        .overlay(Circle().stroke(c.line, lineWidth: 0.7))
                        .overlay(Circle().stroke(b.wrappedValue == h ? c.gold : .clear, lineWidth: 2).padding(-4))
                }.buttonStyle(Press())
            }
        }.padding(.horizontal, 4)
    }
}
