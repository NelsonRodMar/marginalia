// Home Screen & Lock Screen widget: a new highlight from your library every day.

import SwiftUI
import WidgetKit

struct DailyProvider: TimelineProvider {
    func placeholder(in context: Context) -> DailyEntry {
        DailyEntry(date: .now, pick: DailyPick.pick(.sample), cover: nil, isPlaceholder: true)
    }

    func getSnapshot(in context: Context, completion: @escaping (DailyEntry) -> Void) {
        let snapshot = SharedStore.load() ?? .sample
        completion(entry(for: .now, snapshot: snapshot))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DailyEntry>) -> Void) {
        // Best effort: pick up a newer export straight from iCloud Drive. If the extension can't
        // open the folder, the copy imported by the app is used.
        let snapshot = (try? Importer.refresh()) ?? SharedStore.load()
        guard let snapshot else {
            completion(Timeline(entries: [DailyEntry(date: .now, pick: nil, cover: nil)], policy: .never))
            return
        }
        // One entry per day for the next week, each starting at midnight.
        let cal = Calendar.current
        let today = cal.startOfDay(for: .now)
        let entries = (0..<7).compactMap { offset -> DailyEntry? in
            guard let day = cal.date(byAdding: .day, value: offset, to: today) else { return nil }
            return entry(for: offset == 0 ? .now : day, snapshot: snapshot)
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private func entry(for date: Date, snapshot: Snapshot) -> DailyEntry {
        let pick = DailyPick.pick(snapshot, on: date)
        return DailyEntry(date: date, pick: pick, cover: pick.flatMap { CoverLoader.image(for: $0.book, maxPixel: 240) })
    }
}

struct DailyHighlightWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DailyHighlight", provider: DailyProvider()) { entry in
            DailyWidgetView(entry: entry)
        }
        .configurationDisplayName("Daily highlight")
        .description("A new passage from your library every day.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
    }
}

@main
struct MarginaliaWidgets: WidgetBundle {
    var body: some Widget { DailyHighlightWidget() }
}

#Preview(as: .systemMedium) {
    DailyHighlightWidget()
} timeline: {
    DailyEntry(date: .now, pick: DailyPick.pick(.sample), cover: nil)
}
