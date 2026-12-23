// "Today's highlight": the same one in the app and the widget, a new one every day, and every
// highlight comes up once before any repeats.

import Foundation

enum DailyPick {
    /// All highlights in a stable shuffled order (seeded by their ids, so it doesn't change
    /// from one launch to the next).
    static func order(_ snapshot: Snapshot) -> [Pick] {
        snapshot.books
            .flatMap { book in book.highlights.map { Pick(book: book, highlight: $0) } }
            .sorted { fnv1a($0.highlight.id) < fnv1a($1.highlight.id) }
    }

    static func pick(_ snapshot: Snapshot, on date: Date = .now, calendar: Calendar = .current) -> Pick? {
        let list = order(snapshot)
        guard !list.isEmpty else { return nil }
        let day = calendar.ordinality(of: .day, in: .era, for: date) ?? 0
        return list[day % list.count]
    }

    /// FNV-1a: a tiny hash that is stable across launches (Swift's Hasher is not).
    static func fnv1a(_ s: String) -> UInt64 {
        var hash: UInt64 = 0xcbf29ce484222325
        for byte in s.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x100000001b3
        }
        return hash
    }
}
