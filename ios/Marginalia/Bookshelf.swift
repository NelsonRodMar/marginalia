// The library as a bookcase: covers standing on wooden shelves, titles on labels below.
// Tapping a book flies its cover to its place on the book page (see CoverFlight).

import SwiftUI

/// How the shelf asks RootView to show a book, and the book page to go back to the
/// shelf (with where its cover currently is, for the flight home).
struct BookOpener {
    var open: (String) -> Void = { _ in }
    var close: (String, CGRect?) -> Void = { _, _ in }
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
            guard let id = DebugSupport.tapBook, !DebugSupport.didTapBook,
                  let book = books.first(where: { $0.id == id }) else { return }
            DebugSupport.didTapBook = true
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
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: {
                flight.sources[book.id] = $0
                flight.land(book.id, at: $0, onShelf: true)
            }
            // Hidden while its cover is flying back to this spot; the copy in flight is
            // swapped for it in place, then the bookmark fades back in.
            .opacity(flight.hides(book.id) ? 0 : 1)
            .overlay(alignment: .topTrailing) {
                BookmarkRibbon(count: book.highlights.count).padding(.trailing, 12).offset(y: -4)
                    .opacity(flight.hides(book.id) ? 0 : 1)
                    .animation(.easeOut(duration: 0.3), value: flight.hides(book.id))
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

/// Flies a book's cover between its spot on the shelf and its place on the book page,
/// like the website. Opening: the book page appears (without the usual slide) and fades
/// in underneath while a copy of the cover travels; the real cover takes over on
/// landing. Going back: the page closes, a paper veil fades off the library, and the
/// cover flies home to its shelf.
@MainActor
final class CoverFlight: ObservableObject {
    struct Flight {
        let book: Book
        var rect: CGRect
        let returning: Bool
    }

    @Published private(set) var flight: Flight?
    /// Opacity of the paper veil over the library while a cover flies back.
    @Published private(set) var veil: Double = 0
    /// Where each cover currently is on screen (global coordinates). Not published:
    /// it changes on every scroll and nothing needs to redraw for it.
    var sources: [String: CGRect] = [:]
    private var landingID = 0

    private var duration: Double {
        var d = 0.55
        #if DEBUG
        d *= DebugSupport.slowMotion
        #endif
        return d
    }

    func start(_ book: Book) -> Bool {
        guard let from = sources[book.id], from.width > 0 else { return false }
        flight = Flight(book: book, rect: from, returning: false)
        return true
    }

    func startReturn(_ book: Book, from: CGRect) -> Bool {
        guard from.width > 0, sources[book.id] != nil else { return false }
        flight = Flight(book: book, rect: from, returning: true)
        veil = 1
        let fade = duration * 0.7
        DispatchQueue.main.async { withAnimation(.easeOut(duration: fade)) { self.veil = 0 } }
        return true
    }

    /// Called with every measurement of the destination cover (the book page's when
    /// opening, the shelf's when going back). The first layout pass can report a bogus
    /// position, so off-screen rects are ignored, and a later measurement re-targets
    /// the flight (SwiftUI blends the springs smoothly).
    func land(_ id: String, at rect: CGRect, onShelf: Bool) {
        guard var f = flight, f.book.id == id, f.returning == onShelf,
              rect.width > 0, rect.minX >= 0, rect.minY >= 0, rect != f.rect else { return }
        f.rect = rect
        let d = duration
        withAnimation(.spring(duration: d, bounce: 0.1)) { flight = f }
        landingID += 1
        let token = landingID
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(d + 0.05))
            if self?.landingID == token { self?.flight = nil }
        }
    }

    func hides(_ id: String) -> Bool { flight?.book.id == id }
}

/// The cover in flight, drawn above everything.
struct CoverFlightOverlay: View {
    @EnvironmentObject private var flight: CoverFlight

    var body: some View {
        GeometryReader { geo in
            Color.paper.opacity(flight.veil)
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
