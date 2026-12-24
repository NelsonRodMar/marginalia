// The library as a bookcase: covers standing on wooden shelves, titles on labels below.
// Tapping a book opens it like the website does (the cover swings open onto its
// endpaper, a couple of loose leaves flutter, the first page appears), then the
// open book zooms into its page.

import SwiftUI

/// How the shelf asks RootView to show a book, and the namespace the zoom transition uses.
struct BookOpener {
    var namespace: Namespace.ID?
    var open: (String) -> Void = { _ in }
}

extension EnvironmentValues {
    @Entry var bookOpener = BookOpener()
}

struct Bookshelf: View {
    let books: [Book]
    @State private var width: CGFloat = 0
    @State private var opening: String?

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
                    ShelfRow(books: row, columns: columns, gap: gap, inset: inset, opening: $opening)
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
    @Binding var opening: String?

    @Environment(\.bookOpener) private var opener
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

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

    @ViewBuilder
    private func book(_ book: Book) -> some View {
        let source = Button { open(book) } label: {
            OpeningBook(book: book, progress: opening == book.id ? 1 : 0)
        }
        .buttonStyle(PullFromShelf())
        .zIndex(opening == book.id ? 1 : 0)
        .accessibilityLabel("\(book.title), \(book.highlights.count) highlights")

        if let ns = opener.namespace {
            source.matchedTransitionSource(id: book.id, in: ns)
        } else {
            source
        }
    }

    private func open(_ book: Book) {
        guard opening == nil else { return }
        if reduceMotion { return opener.open(book.id) }
        withAnimation(.timingCurve(0.35, 0.1, 0.25, 1, duration: 0.85)) { opening = book.id }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(780))
            opener.open(book.id)
            // Close it again, hidden under the book page, so going back zooms into a closed book.
            try? await Task.sleep(for: .milliseconds(700))
            var t = Transaction(); t.disablesAnimations = true
            withTransaction(t) { opening = nil }
        }
    }
}

/// A book that can open. Everything is driven by one animatable `progress` (0 closed,
/// 1 open), so the cover can swap to its endpaper exactly when it passes 90°.
private struct OpeningBook: View, Animatable {
    let book: Book
    var progress: Double

    var animatableData: Double {
        get { progress }
        set { progress = newValue }
    }

    private func ramp(_ from: Double, _ to: Double) -> Double {
        min(max((progress - from) / (to - from), 0), 1)
    }

    var body: some View {
        let coverAngle = -165 * progress
        // Loose leaves: pulled up after the cover, then they fall back.
        let leaf1 = -58 * sin(.pi * ramp(0.28, 0.95))
        let leaf2 = -36 * sin(.pi * ramp(0.38, 1.0))

        ZStack(alignment: .leading) {
            PageStack(book: book, textOpacity: ramp(0.8, 1), shade: 0.25 * ramp(0.2, 0.6))
                .padding(.vertical, 3)
            Leaf().padding(.vertical, 4)
                .rotation3DEffect(.degrees(leaf1), axis: (0, 1, 0), anchor: .leading, perspective: 0.45)
                .opacity(progress > 0 ? 1 : 0)
            Leaf().padding(.vertical, 5)
                .rotation3DEffect(.degrees(leaf2), axis: (0, 1, 0), anchor: .leading, perspective: 0.45)
                .opacity(progress > 0 ? 1 : 0)
            Group {
                if coverAngle > -90 {
                    ShelfCover(book: book, glint: sin(.pi * ramp(0, 0.45)) * 0.35)
                } else {
                    Endpaper()
                }
            }
            .rotation3DEffect(.degrees(coverAngle), axis: (0, 1, 0), anchor: .leading, perspective: 0.45)
        }
        .aspectRatio(2 / 3, contentMode: .fit)
        .overlay(alignment: .topTrailing) {
            Text("\(book.highlights.count)")
                .font(.caption2.weight(.bold)).foregroundStyle(.white)
                .padding(.horizontal, 6).frame(minWidth: 22, minHeight: 22)
                .background(Color.accent, in: Capsule())
                .shadow(color: .black.opacity(0.25), radius: 3, y: 2)
                .offset(x: 6, y: -6)
                .opacity(1 - ramp(0, 0.2))
        }
        .visualEffect { content, proxy in
            content.offset(x: proxy.size.width * 0.14 * progress, y: -6 * progress)
        }
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
    }
}

private struct ShelfCover: View {
    let book: Book
    var glint: Double

    var body: some View {
        CoverView(book: book, image: CoverLoader.image(for: book, maxPixel: 420))
            .overlay(alignment: .leading) {
                // spine shading, like the website's covers
                LinearGradient(colors: [.black.opacity(0.22), .clear, .white.opacity(0.12), .clear],
                               startPoint: .leading, endPoint: .trailing)
                    .frame(width: 10)
            }
            .overlay {
                // light catching the cover as it lifts
                LinearGradient(colors: [.clear, .white.opacity(0.5), .clear],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
                    .opacity(glint)
                    .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
            }
            .allowsHitTesting(false)
    }
}

/// The page you see once the cover is open: how many highlights, and the latest one.
private struct PageStack: View {
    let book: Book
    var textOpacity: Double
    var shade: Double

    private var latest: String {
        let h = book.highlights.max { ($0.date ?? "") < ($1.date ?? "") }
        let text = h?.text ?? ""
        return text.count > 140 ? String(text.prefix(140)) + "…" : text
    }

    private var countLine: String {
        let notes = book.highlights.filter { !($0.note ?? "").isEmpty }.count
        let h = "\(book.highlights.count) highlight\(book.highlights.count == 1 ? "" : "s")"
        return notes > 0 ? "\(h) · \(notes) note\(notes == 1 ? "" : "s")" : h
    }

    var body: some View {
        RoundedRectangle(cornerRadius: 4, style: .continuous)
            .fill(Color.paperRaised)
            .overlay(alignment: .leading) {
                LinearGradient(colors: [.black.opacity(0.14), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 14)
            }
            .overlay {
                GeometryReader { geo in
                    VStack(alignment: .leading, spacing: geo.size.height * 0.05) {
                        Text(countLine.uppercased())
                            .font(.system(size: max(7, geo.size.width * 0.065), weight: .semibold))
                            .kerning(0.6)
                            .foregroundStyle(Color.accent)
                        Text(latest)
                            .font(.system(size: max(8, geo.size.width * 0.085), design: .serif).italic())
                            .foregroundStyle(Color.ink)
                            .lineLimit(7)
                    }
                    .padding(.leading, geo.size.width * 0.14)
                    .padding(.trailing, geo.size.width * 0.1)
                    .frame(width: geo.size.width, height: geo.size.height, alignment: .leading)
                }
                .opacity(textOpacity)
            }
            .overlay {
                LinearGradient(colors: [Color(red: 0.12, green: 0.07, blue: 0.02).opacity(0.38), .clear],
                               startPoint: .leading, endPoint: UnitPoint(x: 0.85, y: 0.5))
                    .opacity(shade)
                    .clipShape(RoundedRectangle(cornerRadius: 4, style: .continuous))
            }
            .shadow(color: .black.opacity(0.12), radius: 2, y: 1)
    }
}

private struct Leaf: View {
    var body: some View {
        RoundedRectangle(cornerRadius: 3, style: .continuous)
            .fill(Color.paperRaised)
            .overlay(alignment: .leading) {
                LinearGradient(colors: [.black.opacity(0.1), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 18)
            }
            .overlay(RoundedRectangle(cornerRadius: 3, style: .continuous).strokeBorder(.black.opacity(0.06), lineWidth: 0.5))
            .padding(.trailing, 1)
    }
}

/// The inside of the front cover: a terracotta endpaper with a dot pattern, as on the website.
private struct Endpaper: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let base = scheme == .dark ? Color(red: 0.49, green: 0.23, blue: 0.13) : Color(red: 0.79, green: 0.40, blue: 0.23)
        let edge = scheme == .dark ? Color(red: 0.37, green: 0.16, blue: 0.09) : Color(red: 0.66, green: 0.31, blue: 0.17)
        let dot = Color(red: 1, green: 0.92, blue: 0.82).opacity(scheme == .dark ? 0.22 : 0.35)
        RoundedRectangle(cornerRadius: 3, style: .continuous)
            .fill(base)
            .overlay {
                Canvas { ctx, size in
                    let step: CGFloat = 9
                    var y: CGFloat = 0, row = 0
                    while y < size.height + step {
                        var x: CGFloat = row % 2 == 0 ? 0 : step / 2
                        while x < size.width + step {
                            ctx.fill(Path(ellipseIn: CGRect(x: x - 1, y: y - 1, width: 2, height: 2)), with: .color(dot))
                            x += step
                        }
                        y += step / 2; row += 1
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
            }
            .overlay(RoundedRectangle(cornerRadius: 3, style: .continuous).strokeBorder(edge, lineWidth: 3))
            .overlay(alignment: .trailing) {
                // the fold near the spine (mirrored: the spine is on the right once the cover is open)
                LinearGradient(colors: [.clear, .black.opacity(0.25)], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 10)
            }
    }
}

/// Pressing a book lifts it off the shelf a little.
private struct PullFromShelf: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .offset(y: configuration.isPressed ? -4 : 0)
            .animation(.spring(response: 0.3, dampingFraction: 0.7), value: configuration.isPressed)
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
