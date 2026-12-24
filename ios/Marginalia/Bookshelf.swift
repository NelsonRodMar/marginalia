// The library as a bookcase: covers standing on wooden shelves, titles on labels below.

import SwiftUI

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

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .bottom, spacing: gap) {
                ForEach(0 ..< columns, id: \.self) { i in
                    if i < books.count {
                        NavigationLink(value: books[i].id) { ShelfBook(book: books[i]) }
                            .buttonStyle(PullFromShelf())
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
                        NavigationLink(value: books[i].id) { ShelfLabel(book: books[i]) }
                            .buttonStyle(.plain)
                    } else {
                        Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
                    }
                }
            }
            .padding(.horizontal, inset)
            .padding(.top, 10)
        }
    }
}

private struct ShelfBook: View {
    let book: Book

    var body: some View {
        CoverView(book: book, image: CoverLoader.image(for: book, maxPixel: 420))
            .overlay(alignment: .leading) {
                // spine shading, like the website's covers
                LinearGradient(colors: [.black.opacity(0.22), .clear, .white.opacity(0.12), .clear],
                               startPoint: .leading, endPoint: .trailing)
                    .frame(width: 10)
                    .allowsHitTesting(false)
            }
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
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(book.title), \(book.highlights.count) highlights")
    }
}

/// Pressing a book pulls it off the shelf and starts to swing its cover open.
private struct PullFromShelf: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .rotation3DEffect(.degrees(configuration.isPressed ? -28 : 0),
                              axis: (x: 0, y: 1, z: 0), anchor: .leading, perspective: 0.6)
            .offset(y: configuration.isPressed ? -8 : 0)
            .animation(.spring(response: 0.35, dampingFraction: 0.7), value: configuration.isPressed)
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
