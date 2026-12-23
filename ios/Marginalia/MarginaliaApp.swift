import SwiftUI
import WidgetKit

@main
struct MarginaliaApp: App {
    @StateObject private var store = LibraryStore()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            Group {
                #if DEBUG
                if DebugSupport.showGallery { WidgetGalleryView() } else { RootView() }
                #else
                RootView()
                #endif
            }
                .environmentObject(store)
                #if DEBUG
                .task { DebugSupport.importIfRequested(into: store) }
                #endif
                .tint(.accent)
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active { Task { await store.refresh() } }
                }
        }
    }
}

@MainActor
final class LibraryStore: ObservableObject {
    @Published var snapshot: Snapshot? = SharedStore.load()
    @Published var error: String?
    @Published var isRefreshing = false
    @Published var hasFolder = Importer.hasFolder

    var lastImport: Date? { SharedStore.defaults.object(forKey: "lastImport") as? Date }

    func connect(_ url: URL) async {
        do {
            try Importer.remember(folder: url)
            hasFolder = true
            await refresh()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func refresh() async {
        #if DEBUG
        if DebugSupport.importPath != nil { return }
        #endif
        guard hasFolder, !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }
        do {
            let fresh = try await Task.detached(priority: .userInitiated) { try Importer.refresh() }.value
            snapshot = fresh
            error = nil
            WidgetCenter.shared.reloadAllTimelines()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func book(id: String) -> Book? { snapshot?.books.first { $0.id == id } }
}
