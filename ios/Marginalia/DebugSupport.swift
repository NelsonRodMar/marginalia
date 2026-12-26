// Debug-only helpers for the Simulator (not compiled into release builds):
//   -MarginaliaImportPath <folder>   import a snapshot from a folder on the Mac (the Simulator has no iCloud Drive)
//   -MarginaliaGallery               show every widget size, drawn by the real widget views
//   -MarginaliaTapBook <id>          tap a book on the shelf after launch (to watch it open)
//   -MarginaliaSlowMotion YES        play the cover flight 5× slower
//   -MarginaliaTapBack YES           press Back 4 s after a book opens
//   -MarginaliaOpenURL <url>         3 s after launch, open a widget link (marginalia://book/<id>?h=<id>)
//   -MarginaliaOpenBook <id>         open a book;  -MarginaliaShare <highlight id>  then open its share window

#if DEBUG
import SwiftUI
import WidgetKit

enum DebugSupport {
    static var importPath: String? { UserDefaults.standard.string(forKey: "MarginaliaImportPath") }
    static var showGallery: Bool { UserDefaults.standard.bool(forKey: "MarginaliaGallery") }
    static var openBook: String? { nonEmpty("MarginaliaOpenBook") }
    static var tapBook: String? { nonEmpty("MarginaliaTapBook") }
    @MainActor static var didTapBook = false
    static var openURL: String? { nonEmpty("MarginaliaOpenURL") }
    static var tapBack: Bool { UserDefaults.standard.bool(forKey: "MarginaliaTapBack") }
    static var slowMotion: Double { UserDefaults.standard.bool(forKey: "MarginaliaSlowMotion") ? 5 : 1 }
    static var shareHighlight: String? { nonEmpty("MarginaliaShare") }
    private static func nonEmpty(_ key: String) -> String? {
        guard let v = UserDefaults.standard.string(forKey: key), !v.isEmpty else { return nil }
        return v
    }

    @MainActor
    static func importIfRequested(into store: LibraryStore) {
        guard let path = importPath else { return }
        do {
            store.snapshot = try Importer.importSnapshot(from: URL(fileURLWithPath: path))
            store.error = nil
            WidgetCenter.shared.reloadAllTimelines()
        } catch {
            store.error = "Debug import failed: \(error.localizedDescription)"
        }
    }
}

struct WidgetGalleryView: View {
    @EnvironmentObject private var store: LibraryStore
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var entry: DailyEntry {
        let snapshot = store.snapshot ?? .sample
        let pick = DailyPick.pick(snapshot)
        return DailyEntry(date: .now, pick: pick, cover: pick.flatMap { CoverLoader.image(for: $0.book, maxPixel: 240) })
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                HStack(spacing: 22) {
                    tile(.systemSmall, width: 170, height: 170)
                    VStack(spacing: 14) {
                        tile(.accessoryRectangular, width: 160, height: 72, lock: true)
                        tile(.accessoryCircular, width: 72, height: 72, lock: true)
                    }
                }
                tile(.systemMedium, width: 364, height: 170)
                tile(.systemLarge, width: 364, height: 382)
                if sizeClass == .regular { tile(.systemExtraLarge, width: 715, height: 330) } // iPad only
            }

            .padding(.vertical, 30)
            .frame(maxWidth: .infinity)
        }
        .background(LinearGradient(colors: [Color(light: 0x5B7FA6, dark: 0x22344A), Color(light: 0xC98E6B, dark: 0x4A2E22)], startPoint: .top, endPoint: .bottom))
    }

    private func tile(_ family: WidgetFamily, width: CGFloat, height: CGFloat, lock: Bool = false) -> some View {
        DailyWidgetView(entry: entry, familyOverride: family)
            .padding(lock ? (family == .accessoryCircular ? 0 : 8) : 16)
            .frame(width: width, height: height)
            .foregroundStyle(lock ? Color.white : Color.ink)
            .background(lock ? AnyShapeStyle(.ultraThinMaterial) : AnyShapeStyle(Color.paper))
            .clipShape(RoundedRectangle(cornerRadius: family == .accessoryCircular ? 36 : lock ? 14 : 22, style: .continuous))
            .shadow(color: .black.opacity(0.2), radius: 10, y: 4)
    }
}
#endif
