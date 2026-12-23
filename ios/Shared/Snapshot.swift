// The read-only snapshot written by the Marginalia website on the Mac
// (Settings → "Sync to iPhone & iPad"): <folder>/library.json + <folder>/covers/*.jpg

import Foundation

struct Snapshot: Codable {
    let format: Int
    let generatedAt: String
    let books: [Book]

    var generatedDate: Date? { ISO8601DateFormatter.marginalia.date(from: generatedAt) }
    var highlightCount: Int { books.reduce(0) { $0 + $1.highlights.count } }
}

struct Book: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let authors: [String]
    let year: Int?
    let cover: String?
    let highlights: [Highlight]

    var authorLine: String { authors.joined(separator: ", ") }

    init(id: String, title: String, authors: [String], year: Int?, cover: String?, highlights: [Highlight]) {
        self.id = id; self.title = title; self.authors = authors; self.year = year; self.cover = cover; self.highlights = highlights
    }

    // Tolerant decoding: "year" may be a number or a string ("1865").
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        authors = (try? c.decode([String].self, forKey: .authors)) ?? []
        year = c.flexibleInt(.year)
        cover = try? c.decodeIfPresent(String.self, forKey: .cover)
        highlights = try c.decode([Highlight].self, forKey: .highlights)
    }
}

struct Highlight: Codable, Identifiable, Hashable {
    let id: String
    let text: String
    let note: String?
    let page: String?
    let location: Int?
    let chapter: String?
    let date: String?
    let trimmed: Bool?

    /// Kindle dates are local times without a time zone ("2026-12-20T22:40:00").
    var addedDate: Date? {
        guard let date else { return nil }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
        return f.date(from: String(date.prefix(19)))
    }

    init(id: String, text: String, note: String?, page: String?, location: Int?, chapter: String?, date: String?, trimmed: Bool?) {
        self.id = id; self.text = text; self.note = note; self.page = page; self.location = location
        self.chapter = chapter; self.date = date; self.trimmed = trimmed
    }

    // Tolerant decoding: "page" may be a number or a string.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        text = try c.decode(String.self, forKey: .text)
        note = try? c.decodeIfPresent(String.self, forKey: .note)
        page = c.flexibleString(.page)
        location = c.flexibleInt(.location)
        chapter = try? c.decodeIfPresent(String.self, forKey: .chapter)
        date = try? c.decodeIfPresent(String.self, forKey: .date)
        trimmed = try? c.decodeIfPresent(Bool.self, forKey: .trimmed)
    }

    var metaLine: String {
        var parts: [String] = []
        if let chapter { parts.append(chapter) }
        if let page { parts.append("Page \(page)") }
        if let d = addedDate { parts.append(d.formatted(date: .abbreviated, time: .omitted)) }
        return parts.joined(separator: " · ")
    }
}

/// One highlight together with its book.
struct Pick: Hashable {
    let book: Book
    let highlight: Highlight
}

extension KeyedDecodingContainer {
    func flexibleInt(_ key: Key) -> Int? {
        if let v = try? decodeIfPresent(Int.self, forKey: key) { return v }
        if let s = try? decodeIfPresent(String.self, forKey: key) { return Int(s) }
        return nil
    }
    func flexibleString(_ key: Key) -> String? {
        if let s = try? decodeIfPresent(String.self, forKey: key) { return s }
        if let v = try? decodeIfPresent(Int.self, forKey: key) { return String(v) }
        return nil
    }
}

extension ISO8601DateFormatter {
    static let marginalia: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
}

extension Snapshot {
    static let sample = Snapshot(
        format: 1,
        generatedAt: "2026-12-23T12:00:00.000Z",
        books: [
            Book(
                id: "sample",
                title: "Alice’s Adventures in Wonderland",
                authors: ["Lewis Carroll"],
                year: 1865,
                cover: nil,
                highlights: [
                    Highlight(
                        id: "sample-1",
                        text: "“Would you tell me, please, which way I ought to go from here?” “That depends a good deal on where you want to get to,” said the Cat.",
                        note: "Still the best answer to any career advice.",
                        page: "63", location: 870, chapter: nil, date: "2026-12-21T21:15:00", trimmed: false
                    ),
                ]
            ),
        ]
    )
}
