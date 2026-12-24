// The library as a bookcase: covers standing on wooden shelves, titles on labels below.
// Tapping a book flies its cover to its place on the book page (see CoverFlight).

import SwiftUI

/// How the shelf asks RootView to show a book.
struct BookOpener {
    var open: (String) -> Void = { _ in }
}

extension EnvironmentValues {
    @Entry var bookOpener = BookOpener()
}

struct Bookshelf: View {
    let books: [Book]
    @State private var width: CGFloat = 0

    private let gap: CGFloat = 16
    private let inset: CGFloat = 14

    /// Three books a shelf on iPhone, more on wider screens.
    private var columns: Int {
        let usable = width - inset * 2
        return max(3, Int((usable + gap) / (104 + gap)))
    }

    private var rows: [[Book]] {
        stride(from: 0, to: books.count, by: columns).map {
            Array(books[$0 ..< min($0 + columns, books.count)])
        }
    }

    var body: some View {
        LazyVStack(spacing: 28) {
            if width > 0 {
                ForEach(rows, id: \.first?.id) { row in
                    ShelfRow(books: row, columns: columns, gap: gap, inset: inset)
                }
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
    }
}

private struct ShelfRow: View {
    let books: [Book]
    let columns: Int
    let gap: CGFloat
    let inset: CGFloat

    @Environment(\.bookOpener) private var opener

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .bottom, spacing: gap) {
                ForEach(0 ..< columns, id: \.self) { i in
                    if i < books.count {
                        book(books[i])
                    } else {
                        Color.clear.aspectRatio(2 / 3, contentMode: .fit).frame(maxWidth: .infinity)
                    }
                }
            }
            .padding(.horizontal, inset)
            .padding(.top, 12) // room for the badges and the lift
            .zIndex(1)

            Plank().padding(.top, -7) // the books stand on the plank's top surface

            HStack(alignment: .top, spacing: gap) {
                ForEach(0 ..< columns, id: \.self) { i in
                    if i < books.count {
                        Button { open(books[i]) } label: { ShelfLabel(book: books[i]) }
                            .buttonStyle(.plain)
                    } else {
                        Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
                    }
                }
            }
            .padding(.horizontal, inset)
            .padding(.top, 10)
        }
        #if DEBUG
        .task {
            guard let id = DebugSupport.tapBook, let book = books.first(where: { $0.id == id }) else { return }
            try? await Task.sleep(for: .seconds(2.5))
            open(book)
        }
        #endif
    }

    private func book(_ book: Book) -> some View {
        Button { open(book) } label: { ShelfBook(book: book) }
            .buttonStyle(PullFromShelf())
            .accessibilityLabel("\(book.title), \(book.highlights.count) highlights")
    }

    private func open(_ book: Book) {
        opener.open(book.id)
    }
}

private struct ShelfBook: View {
    let book: Book
    @EnvironmentObject private var flight: CoverFlight

    var body: some View {
        CoverView(book: book, image: CoverLoader.image(for: book, maxPixel: 420))
            .overlay(alignment: .leading) {
                // spine shading, like the website's covers
                LinearGradient(colors: [.black.opacity(0.22), .clear, .white.opacity(0.12), .clear],
                               startPoint: .leading, endPoint: .trailing)
                    .frame(width: 10)
            }
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { flight.sources[book.id] = $0 }
            .overlay(alignment: .topTrailing) {
                Text("\(book.highlights.count)")
                    .font(.caption2.weight(.bold)).foregroundStyle(.white)
                    .padding(.horizontal, 6).frame(minWidth: 22, minHeight: 22)
                    .background(Color.accent, in: Capsule())
                    .shadow(color: .black.opacity(0.25), radius: 3, y: 2)
                    .offset(x: 6, y: -6)
            }
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
    }
}

/// Pressing a book takes it off the shelf a little: it lifts and grows slightly.
private struct PullFromShelf: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 1.04 : 1, anchor: .bottom)
            .offset(y: configuration.isPressed ? -5 : 0)
            .animation(.spring(response: 0.25, dampingFraction: 0.75), value: configuration.isPressed)
    }
}

private struct ShelfLabel: View {
    let book: Book
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(book.title).font(.bookTitle(13)).foregroundStyle(Color.ink).lineLimit(2)
            Text(book.authorLine).font(.caption).foregroundStyle(Color.inkSoft).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .multilineTextAlignment(.leading)
    }
}

private struct Plank: View {
    var body: some View {
        VStack(spacing: 0) {
            LinearGradient(colors: [.woodTopDeep, .woodTop], startPoint: .top, endPoint: .bottom)
                .frame(height: 8)
            Rectangle().fill(.white.opacity(0.18)).frame(height: 1)
            LinearGradient(colors: [.woodFront, .woodFrontDeep], startPoint: .top, endPoint: .bottom)
                .frame(height: 13)
        }
        .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
        .shadow(color: Color(red: 0.16, green: 0.1, blue: 0.04).opacity(0.35), radius: 7, y: 7)
        .accessibilityHidden(true)
    }
}

/// Flies a book's cover from its spot on the shelf to its place on the book page,
/// like the website: the book page appears (without the usual slide) and fades in
/// underneath while a copy of the cover travels; the real cover takes over on landing.
@MainActor
final class CoverFlight: ObservableObject {
    struct Flight {
        let book: Book
        var rect: CGRect
        var landing = false
    }

    @Published private(set) var flight: Flight?
    /// Where each cover currently is on screen (global coordinates). Not published:
    /// it changes on every scroll and nothing needs to redraw for it.
    var sources: [String: CGRect] = [:]

    func start(_ book: Book) -> Bool {
        guard let from = sources[book.id], from.width > 0 else { return false }
        flight = Flight(book: book, rect: from)
        return true
    }

    /// Called with every measurement of the destination cover. The first layout pass
    /// can report a bogus position, so off-screen rects are ignored, and a later
    /// measurement re-targets the flight (SwiftUI blends the springs smoothly).
    func land(_ id: String, at rect: CGRect) {
        guard var f = flight, f.book.id == id, rect.width > 0, rect.minX >= 0, rect.minY >= 0,
              rect != f.rect else { return }
        f.landing = true
        f.rect = rect
        var duration = 0.55
        #if DEBUG
        duration *= DebugSupport.slowMotion
        #endif
        withAnimation(.spring(duration: duration, bounce: 0.1)) { flight = f }
        landingID += 1
        let token = landingID
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(duration + 0.05))
            if self?.landingID == token { self?.flight = nil }
        }
    }

    private var landingID = 0

    func hides(_ id: String) -> Bool { flight?.book.id == id }
}

/// The cover in flight, drawn above everything.
struct CoverFlightOverlay: View {
    @EnvironmentObject private var flight: CoverFlight

    var body: some View {
        GeometryReader { geo in
            if let f = flight.flight {
                let origin = geo.frame(in: .global).origin
                CoverView(book: f.book, image: CoverLoader.image(for: f.book, maxPixel: 420))
                    .frame(width: f.rect.width, height: f.rect.height)
                    .position(x: f.rect.midX - origin.x, y: f.rect.midY - origin.y)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
    }
}
