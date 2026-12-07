import WidgetKit
import SwiftUI
import AppIntents

// «الويدجت الخاص»: one widget that shows the design chosen in «تعديل الأداة» — a ready one or one of the person's own.

struct DesignEntity: AppEntity {
    let id: String; let name: String
    static var typeDisplayRepresentation: TypeDisplayRepresentation { "التصميم" }
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static var defaultQuery = DesignQuery()
}
struct DesignQuery: EntityQuery {
    static func all() -> [DesignEntity] { WDStore.all.map { DesignEntity(id: $0.id, name: $0.mine ? $0.name : T($0.name)) } }
    func entities(for identifiers: [String]) async throws -> [DesignEntity] { Self.all().filter { identifiers.contains($0.id) } }
    func suggestedEntities() async throws -> [DesignEntity] { Self.all() }
    func defaultResult() async -> DesignEntity? { Self.all().first }
}
struct DesignIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource { "التصميم" }
    static var description: IntentDescription { IntentDescription("اختر تصميمًا جاهزًا أو أحد تصاميمك من التطبيق") }
    @Parameter(title: "التصميم") var design: DesignEntity?
    init() {}
}

struct DesignEntry: TimelineEntry { let date: Date; let id: String? }
struct DesignProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> DesignEntry { DesignEntry(date: Date(), id: nil) }
    func snapshot(for c: DesignIntent, in context: Context) async -> DesignEntry { DesignEntry(date: Date(), id: c.design?.id) }
    func timeline(for c: DesignIntent, in context: Context) async -> Timeline<DesignEntry> {
        let now = Date(), ds = PDay.dates(now)
        return Timeline(entries: ds.map { DesignEntry(date: $0, id: c.design?.id) }, policy: .after(ds.last.map { $0.addingTimeInterval(60) } ?? now.addingTimeInterval(3600)))
    }
}

struct DesignWidgetView: View {
    var forced: WidgetFamily? = nil
    let e: DesignEntry
    @Environment(\.widgetFamily) private var famEnv
    var body: some View {
        let fam = forced ?? famEnv
        let size: WDSize = fam == .systemLarge ? .large : fam == .systemMedium ? .medium : .small
        let x = WDStore.find(e.id), data = WDData.load(e.date, t: { T($0) })
        let v = WDesignView(x: x, size: size, data: data)
        v.content.padding(16)
            .environment(\.layoutDirection, data.rtl ? .rightToLeft : .leftToRight)
            .containerBackground(for: .widget) {
                ZStack {
                    v.background
                    ContainerRelativeShape().inset(by: 5).stroke(x.accentColor.opacity(x.frame ? 0.38 : 0), lineWidth: 0.7)
                }
            }
            .widgetURL(URL(string: "badr://prayer"))
    }
}

struct DesignWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "custom", intent: DesignIntent.self, provider: DesignProvider()) { DesignWidgetView(e: $0) }
            .configurationDisplayName(T("الويدجت الخاص"))
            .description(T("تصاميم على صور حقيقية للحرمين، أو تصميمك أنت من التطبيق — اختره من «تعديل الأداة»"))
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
            .contentMarginsDisabled()
    }
}
