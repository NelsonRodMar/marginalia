import SwiftUI
import WidgetKit

@main
struct MarginaliaApp: App {
    @StateObject private var store = LibraryStore()
    @Environment(\.scenePhase) private var scenePhase
    @State private var splash = true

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
                .overlay {
                    if splash {
                        SplashView {
                            withAnimation(.easeInOut(duration: 0.6)) { splash = false }
                        }
                        .transition(.opacity.combined(with: .scale(scale: 1.04)))
                    }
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
    /// The passage a widget tap asked for; the book page scrolls to it and highlights it.
    @Published var focusedHighlight: String?
    /// Bumped on every widget tap, so the same passage is scrolled to again.
    @Published var focusRequest = 0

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
