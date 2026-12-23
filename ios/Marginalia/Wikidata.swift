// The title a book was published under in another language, from Wikidata — the same
// matching as the website (lib/translate.js): title AND author must match, editions are
// followed to their work. Only the title and author are sent. Results are cached.

import Foundation

enum Wikidata {
    private static let edition = "Q3331189"
    private static let stop: Set<String> = ["and", "the", "des", "les", "van", "von", "del", "pope", "pape", "saint"]

    static func publishedTitle(for book: Book, in lang: String) async -> String? {
        let key = "title|\(book.id)|\(lang)"
        if let cached = UserDefaults.standard.string(forKey: key) { return cached.isEmpty ? nil : cached }
        let found: String?
        do { found = try await lookup(title: book.title, authors: book.authors, lang: lang) } catch { return nil } // offline: retry later
        UserDefaults.standard.set(found ?? "", forKey: key) // "" = no published title (cached too)
        return found
    }

    // ───────── Matching ─────────
    static func norm(_ s: String) -> String {
        var t = s.lowercased().folding(options: .diacriticInsensitive, locale: nil)
        while let r = t.range(of: #"\([^()]*\)|\[[^\]]*\]"#, options: .regularExpression) { t.replaceSubrange(r, with: " ") }
        t = t.replacingOccurrences(of: "&", with: " and ")
        t = t.replacingOccurrences(of: #"[^a-z0-9]+"#, with: " ", options: .regularExpression)
        return t.trimmingCharacters(in: .whitespaces)
    }

    static func tokens(_ names: [String]) -> Set<String> {
        Set(names.flatMap { name in
            name.lowercased().folding(options: .diacriticInsensitive, locale: nil)
                .components(separatedBy: CharacterSet.lowercaseLetters.inverted)
                .filter { $0.count >= 3 && !stop.contains($0) }
        })
    }

    static func mainTitle(_ title: String) -> String {
        let parts = title.components(separatedBy: CharacterSet(charactersIn: ":—–"))
        return (parts.first ?? title).trimmingCharacters(in: .whitespaces)
    }

    private static func lookup(title: String, authors: [String], lang: String) async throws -> String? {
        let main = mainTitle(title)
        let wanted: Set<String> = [norm(title), norm(main)]
        let authorSet = tokens(authors)

        func pick(_ ids: [String]) async throws -> Entity? {
            guard !ids.isEmpty else { return nil }
            var items = try await entities(ids)
            let candidates = ids.filter { items[$0].map { $0.names.contains { wanted.contains(norm($0)) } } ?? false }
            guard !candidates.isEmpty else { return nil }
            let works = Set(candidates.flatMap { items[$0]?.claimIDs("P629") ?? [] }).filter { items[$0] == nil }
            items.merge(try await entities(Array(works))) { a, _ in a }
            let authorIDs = Set(candidates.flatMap { id -> [String] in
                let it = items[id]
                let work = it?.claimIDs("P629").first.flatMap { items[$0] }
                return (it?.claimIDs("P50") ?? []) + (work?.claimIDs("P50") ?? [])
            })
            let people = try await entities(Array(authorIDs))
            func byAuthor(_ e: Entity?) -> Bool {
                guard let e else { return false }
                if authorSet.isEmpty { return true }
                return e.claimIDs("P50").contains { !tokens(people[$0]?.names ?? []).isDisjoint(with: authorSet) }
            }
            var best: Entity?
            var bestScore = 0
            for id in candidates {
                guard let item = items[id] else { continue }
                var chosen = item
                var score = 2
                if item.claimIDs("P31").contains(edition) {
                    if let work = item.claimIDs("P629").first.flatMap({ items[$0] }) { chosen = work } else { score = 1 }
                }
                guard byAuthor(chosen) || byAuthor(item) else { continue }
                if score > bestScore { best = chosen; bestScore = score }
            }
            return best
        }

        var best = try await pick(try await search(main))
        if best == nil, let first = authors.first { best = try await pick(try await search("\(main) \(first)")) }
        return best?.labels?[lang]?.value
    }

    // ───────── API ─────────
    struct Entity: Decodable {
        let labels: [String: LangValue]?
        let aliases: [String: [LangValue]]?
        let claims: [String: [Claim]]?

        var names: [String] {
            (labels?.values.map(\.value) ?? []) + (aliases?.values.flatMap { $0.map(\.value) } ?? [])
        }
        func claimIDs(_ prop: String) -> [String] { claims?[prop]?.compactMap { $0.mainsnak.datavalue?.id } ?? [] }
    }
    struct LangValue: Decodable { let value: String }
    struct Claim: Decodable { let mainsnak: Snak }
    struct Snak: Decodable { let datavalue: DataValue? }
    struct DataValue: Decodable {
        let id: String?
        private struct IDBox: Decodable { let id: String }
        private enum Keys: String, CodingKey { case value }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            id = (try? c.decode(IDBox.self, forKey: .value))?.id
        }
    }

    private static func get(_ params: [String: String]) async throws -> Data {
        var c = URLComponents(string: "https://www.wikidata.org/w/api.php")!
        c.queryItems = (params.merging(["format": "json"]) { a, _ in a }).map { URLQueryItem(name: $0.key, value: $0.value) }
        var req = URLRequest(url: c.url!, timeoutInterval: 10)
        req.setValue("Marginalia/1.0 (self-hosted reading app)", forHTTPHeaderField: "User-Agent")
        for attempt in 0..<3 {
            let (data, response) = try await URLSession.shared.data(for: req)
            if (response as? HTTPURLResponse)?.statusCode == 429, attempt < 2 {
                try await Task.sleep(for: .seconds(2))
                continue
            }
            return data
        }
        throw URLError(.cannotLoadFromNetwork)
    }

    private static func search(_ q: String) async throws -> [String] {
        struct R: Decodable { struct Q: Decodable { struct S: Decodable { let title: String }; let search: [S] }; let query: Q? }
        let data = try await get(["action": "query", "list": "search", "srsearch": q, "srlimit": "12", "srnamespace": "0"])
        return (try JSONDecoder().decode(R.self, from: data)).query?.search.map(\.title) ?? []
    }

    private static func entities(_ ids: [String]) async throws -> [String: Entity] {
        guard !ids.isEmpty else { return [:] }
        struct R: Decodable { let entities: [String: Entity]? }
        let data = try await get(["action": "wbgetentities", "ids": ids.prefix(50).joined(separator: "|"), "props": "labels|aliases|claims"])
        return (try JSONDecoder().decode(R.self, from: data)).entities ?? [:]
    }
}
