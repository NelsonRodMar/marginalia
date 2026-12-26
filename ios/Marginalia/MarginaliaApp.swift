import BackgroundTasks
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
                    if phase == .background { BackgroundRefresh.schedule() }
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
        .backgroundTask(.appRefresh(BackgroundRefresh.identifier)) {
            await BackgroundRefresh.run()
        }
    }
}

/// Now and then (iOS decides when), the app wakes in the background, imports the latest
/// snapshot from iCloud Drive and refreshes the widget, so new highlights from the Mac
/// show up without opening the app.
enum BackgroundRefresh {
    static let identifier = (Bundle.main.bundleIdentifier ?? "app.marginalia") + ".refresh"

    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: identifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 4 * 3600)
        try? BGTaskScheduler.shared.submit(request)
    }

    static func run() async {
        schedule() // keep the chain going
        guard Importer.hasFolder else { return }
        _ = try? await Task.detached(priority: .background) { try Importer.refresh() }.value
        WidgetCenter.shared.reloadAllTimelines()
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
