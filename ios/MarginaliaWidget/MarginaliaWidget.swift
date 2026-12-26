// Home Screen & Lock Screen widget: a new highlight from your library every day.

import SwiftUI
import WidgetKit

struct DailyProvider: TimelineProvider {
    func placeholder(in context: Context) -> DailyEntry {
        DailyEntry(date: .now, pick: DailyPick.pick(.sample), cover: nil, isPlaceholder: true)
    }

    func getSnapshot(in context: Context, completion: @escaping (DailyEntry) -> Void) {
        let snapshot = SharedStore.load() ?? .sample
        completion(entry(for: .now, snapshot: snapshot, family: context.family))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DailyEntry>) -> Void) {
        // Never wait on iCloud: a read that has to download can block until iOS kills the
        // extension, and then no timeline arrives and the widget freezes on an old day.
        // So a fresh import gets a few seconds; otherwise the copy the app imported is used.
        let snapshot = Self.freshSnapshot(within: 3) ?? SharedStore.load()
        let cal = Calendar.current
        let now = Date()
        guard let snapshot else {
            completion(Timeline(entries: [DailyEntry(date: now, pick: nil, cover: nil)],
                                policy: .after(now.addingTimeInterval(3600))))
            return
        }
        // One entry per day for the next week, each starting at midnight, so the widget moves
        // on every day by itself even if a later reload can't run...
        let today = cal.startOfDay(for: now)
        let entries = (0..<7).compactMap { offset -> DailyEntry? in
            guard let day = cal.date(byAdding: .day, value: offset, to: today) else { return nil }
            return entry(for: offset == 0 ? now : day, snapshot: snapshot, family: context.family)
        }
        // ...and it asks again just after the next midnight, to pick up new highlights.
        let tomorrow = cal.date(byAdding: .day, value: 1, to: today) ?? now.addingTimeInterval(86400)
        completion(Timeline(entries: entries, policy: .after(tomorrow.addingTimeInterval(5 * 60))))
    }

    /// Imports from iCloud Drive on a separate thread and gives up after `seconds`.
    private static func freshSnapshot(within seconds: Double) -> Snapshot? {
        final class Box: @unchecked Sendable { var value: Snapshot? }
        let box = Box()
        let done = DispatchSemaphore(value: 0)
        Thread.detachNewThread {
            box.value = try? Importer.refresh()
            done.signal()
        }
        return done.wait(timeout: .now() + seconds) == .success ? box.value : nil
    }

    private func entry(for date: Date, snapshot: Snapshot, family: WidgetFamily) -> DailyEntry {
        let pick = DailyPick.pick(snapshot, on: date)
        // The iPad's extra-large widget shows the cover big; the others only need a thumbnail.
        let size = family == .systemExtraLarge ? 600 : 240
        return DailyEntry(date: date, pick: pick, cover: pick.flatMap { CoverLoader.image(for: $0.book, maxPixel: size) })
    }
}

struct DailyHighlightWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DailyHighlight", provider: DailyProvider()) { entry in
            DailyWidgetView(entry: entry)
        }
        .configurationDisplayName("Daily highlight")
        .description("A new passage from your library every day.")
        // Every size: extra large only exists on iPad, and iOS ignores it on iPhone.
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge,
                            .accessoryCircular, .accessoryRectangular, .accessoryInline])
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
