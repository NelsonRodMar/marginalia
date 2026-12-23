// Copies the snapshot from the folder the user picked (iCloud Drive/Marginalia) into SharedStore.
// Reads go through NSFileCoordinator, which also makes iCloud download files that are only
// in the cloud.

import Foundation

enum ImportError: LocalizedError {
    case noFolder, folderUnavailable, notASnapshot, unreadable(String), unsupportedFormat(Int)

    var errorDescription: String? {
        switch self {
        case .noFolder: return "Choose your Marginalia folder first."
        case .folderUnavailable: return "The Marginalia folder can’t be opened. Choose it again in Settings."
        case .notASnapshot: return "No library.json in this folder. Turn on “Sync to iPhone & iPad” in Marginalia’s Settings on your Mac, then choose iCloud Drive → Marginalia."
        case .unreadable(let why): return "library.json couldn’t be read: \(why)"
        case .unsupportedFormat(let v): return "This snapshot (format \(v)) is newer than the app. Update the Marginalia app."
        }
    }
}

enum Importer {
    static let bookmarkKey = "folderBookmark"

    static var hasFolder: Bool { SharedStore.defaults.data(forKey: bookmarkKey) != nil }

    /// Remember a folder chosen with the document picker.
    static func remember(folder: URL) throws {
        let ok = folder.startAccessingSecurityScopedResource()
        defer { if ok { folder.stopAccessingSecurityScopedResource() } }
        let data = try folder.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
        SharedStore.defaults.set(data, forKey: bookmarkKey)
    }

    static func resolveFolder() throws -> URL {
        guard let data = SharedStore.defaults.data(forKey: bookmarkKey) else { throw ImportError.noFolder }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale) else {
            throw ImportError.folderUnavailable
        }
        if stale, let fresh = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
            SharedStore.defaults.set(fresh, forKey: bookmarkKey)
        }
        return url
    }

    /// Import from the remembered folder. Returns the new snapshot.
    @discardableResult
    static func refresh() throws -> Snapshot {
        let folder = try resolveFolder()
        let ok = folder.startAccessingSecurityScopedResource()
        defer { if ok { folder.stopAccessingSecurityScopedResource() } }
        return try importSnapshot(from: folder)
    }

    static func importSnapshot(from folder: URL) throws -> Snapshot {
        let fm = FileManager.default
        let source = folder.appendingPathComponent("library.json")
        try? fm.startDownloadingUbiquitousItem(at: source)
        let data: Data
        do { data = try coordinatedRead(source) } catch { throw ImportError.notASnapshot }
        let snapshot: Snapshot
        do { snapshot = try JSONDecoder().decode(Snapshot.self, from: data) } catch { throw ImportError.unreadable(String(describing: error).prefix(160).description) }
        guard snapshot.format <= 1 else { throw ImportError.unsupportedFormat(snapshot.format) }

        let root = SharedStore.root
        try fm.createDirectory(at: root.appendingPathComponent("covers"), withIntermediateDirectories: true)

        // Covers first (only new or changed ones), then library.json, so readers never see
        // a library that points at missing covers.
        var wanted = Set<String>()
        for book in snapshot.books {
            guard let cover = book.cover, !cover.contains("..") else { continue }
            wanted.insert((cover as NSString).lastPathComponent)
            let src = folder.appendingPathComponent(cover)
            let dest = root.appendingPathComponent(cover)
            if let a = size(of: src), a == size(of: dest) { continue }
            try? fm.startDownloadingUbiquitousItem(at: src)
            if let bytes = try? coordinatedRead(src) { try? bytes.write(to: dest, options: .atomic) }
        }
        if let existing = try? fm.contentsOfDirectory(atPath: root.appendingPathComponent("covers").path) {
            for name in existing where !wanted.contains(name) {
                try? fm.removeItem(at: root.appendingPathComponent("covers").appendingPathComponent(name))
            }
        }
        try data.write(to: SharedStore.libraryFile, options: .atomic)
        SharedStore.defaults.set(Date(), forKey: "lastImport")
        return snapshot
    }

    private static func size(of url: URL) -> Int? {
        (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize
    }

    private static func coordinatedRead(_ url: URL) throws -> Data {
        var coordError: NSError?
        var result: Result<Data, Error> = .failure(ImportError.notASnapshot)
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordError) { readURL in
            result = Result { try Data(contentsOf: readURL) }
        }
        if let coordError { throw coordError }
        return try result.get()
    }
}
