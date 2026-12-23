// Where the app keeps its copy of the snapshot, so the widget can read it too.
//
// App and widget share data through an App Group ("group.<app bundle id>"). If the App Group
// isn't available (free Apple ID / personal team), the app falls back to its own container and
// the widget can't see the highlights. The app's Settings screen shows which case applies.

import Foundation

enum SharedStore {
    /// The app's bundle id, also when running inside the widget extension ("<app id>.widget").
    static var appBundleID: String {
        let id = Bundle.main.bundleIdentifier ?? "app.marginalia"
        return id.hasSuffix(".widget") ? String(id.dropLast(".widget".count)) : id
    }

    static var groupID: String { "group.\(appBundleID)" }

    static var groupContainer: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupID)
    }

    /// True when the widget can read what the app imports.
    static var isSharedWithWidget: Bool { groupContainer != nil }

    static var root: URL {
        let base = groupContainer
            ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("Snapshot", isDirectory: true)
    }

    static var libraryFile: URL { root.appendingPathComponent("library.json") }

    static var defaults: UserDefaults { UserDefaults(suiteName: groupID) ?? .standard }

    static func load() -> Snapshot? {
        guard let data = try? Data(contentsOf: libraryFile) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    static func coverURL(for book: Book) -> URL? {
        guard let cover = book.cover, !cover.contains("..") else { return nil }
        return root.appendingPathComponent(cover)
    }
}
