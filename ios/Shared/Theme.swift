// Colours and type matching the Marginalia website (paper / terracotta, serif quotes).

import SwiftUI
import UIKit
import ImageIO

extension Color {
    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            let v = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((v >> 16) & 0xff) / 255,
                green: CGFloat((v >> 8) & 0xff) / 255,
                blue: CGFloat(v & 0xff) / 255,
                alpha: 1
            )
        })
    }

    static let paper = Color(light: 0xF5EFE4, dark: 0x1B1916)
    static let paperRaised = Color(light: 0xFBF8F2, dark: 0x24211D)
    static let ink = Color(light: 0x2A241D, dark: 0xEDE6DA)
    static let inkSoft = Color(light: 0x7A6F62, dark: 0xA89E90)
    static let accent = Color(light: 0xB4532A, dark: 0xD9784C)
    static let noteFill = Color(light: 0xEFE2D6, dark: 0x3A2C22)
}

extension Font {
    static func quote(_ size: CGFloat) -> Font { .system(size: size, weight: .regular, design: .serif) }
    static func bookTitle(_ size: CGFloat) -> Font { .system(size: size, weight: .semibold, design: .serif) }
}

enum CoverLoader {
    /// A downscaled cover (widgets have a small memory budget).
    static func image(for book: Book, maxPixel: Int = 360) -> UIImage? {
        guard let url = SharedStore.coverURL(for: book),
              let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
            kCGImageSourceCreateThumbnailWithTransform: true,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// The website's generated-cover colours, picked by the same FNV-1a hash of the title,
/// so a book without a cover looks the same on the Mac and on the iPhone.
enum CoverPalette {
    static let pairs: [(UInt32, UInt32)] = [
        (0x7a2e1f, 0x3e1710), (0x1f4e5f, 0x0f2730), (0x2f5233, 0x152818), (0x5b3a6b, 0x2b1a35),
        (0x8a5a1c, 0x432a0b), (0x264653, 0x12232a), (0x6d2e46, 0x361522), (0x3d405b, 0x1e2030),
        (0x9c4a2f, 0x4b2014), (0x2a6f6f, 0x123636), (0x4a5d23, 0x232d10), (0x7b3f61, 0x3b1d2f),
    ]

    static func colors(for title: String) -> (Color, Color) {
        var h: UInt32 = 2166136261
        for scalar in title.unicodeScalars { h = (h ^ scalar.value) &* 16777619 }
        let (a, b) = pairs[Int(h % UInt32(pairs.count))]
        return (Color(light: a, dark: a), Color(light: b, dark: b))
    }
}

/// A book cover, or a generated one in the website's style when there is none.
struct CoverView: View {
    let book: Book
    var image: UIImage?

    /// Sized by the longest word as well as the cover width, so a word is never split
    /// across lines (like the website's generated covers).
    private func titleSize(width: CGFloat) -> CGFloat {
        let longest = book.title.split(whereSeparator: \.isWhitespace).map(\.count).max() ?? 1
        return min(width / 7, width * 1.2 / CGFloat(max(longest, 1)))
    }

    var body: some View {
        Group {
            if let image {
                // The image fills a 2:3 frame instead of sizing it, so every cover is the same height.
                Color.clear.overlay { Image(uiImage: image).resizable().aspectRatio(contentMode: .fill) }
            } else {
                ZStack {
                    let (c1, c2) = CoverPalette.colors(for: book.title)
                    LinearGradient(colors: [c1, c2], startPoint: .topLeading, endPoint: .bottomTrailing)
                    GeometryReader { geo in
                        // Small thumbnails show just the cover colour, like the website's mini covers.
                        if geo.size.width >= 70 {
                            Text(book.title)
                                .font(.bookTitle(titleSize(width: geo.size.width)))
                                .foregroundStyle(.white.opacity(0.92))
                                .multilineTextAlignment(.center)
                                .minimumScaleFactor(0.4)
                                .padding(geo.size.width / 12)
                                .frame(width: geo.size.width, height: geo.size.height)
                        } else {
                            Rectangle().fill(.white.opacity(0.5))
                                .frame(width: geo.size.width * 0.35, height: 1.5)
                                .position(x: geo.size.width * 0.38, y: geo.size.height * 0.16)
                        }
                    }
                }
            }
        }
        .aspectRatio(2 / 3, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
        .shadow(color: .black.opacity(0.18), radius: 3, y: 2)
    }
}

extension Color {
    // Shelf wood, matching the website's planks.
    static let woodTop = Color(light: 0xD9B386, dark: 0x75553B)
    static let woodTopDeep = Color(light: 0xC49766, dark: 0x5E4430)
    static let woodFront = Color(light: 0xB07F4F, dark: 0x543A26)
    static let woodFrontDeep = Color(light: 0x8D5F35, dark: 0x3A281A)
}

/// A silk bookmark ribbon tucked into the top of a book, showing how many passages are
/// marked (same design as the website): it comes out from between the pages (the darker
/// strip is in the shadow of the top edge) and hangs over the cover with a notched tail.
struct BookmarkRibbon: View {
    let count: Int
    var width: CGFloat = 20

    var body: some View {
        RibbonShape()
            .fill(Color.accent)
            .overlay {
                LinearGradient(colors: [.black.opacity(0.2), .white.opacity(0.14), .black.opacity(0.14)],
                               startPoint: .leading, endPoint: .trailing)
                    .clipShape(RibbonShape())
            }
            .overlay(alignment: .top) {
                Rectangle().fill(.black.opacity(0.38)).frame(height: 4)
            }
            .overlay(alignment: .top) {
                Text("\(count)")
                    .font(.system(size: width * 0.5, weight: .bold))
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.25), radius: 0.5, y: 0.5)
                    .padding(.top, width * 0.38)
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
            }
            .frame(width: width, height: width * 1.9)
            .shadow(color: Color(red: 0.12, green: 0.07, blue: 0.02).opacity(0.4), radius: 1.2, y: 1.5)
            .accessibilityLabel("\(count) highlights")
    }
}

private struct RibbonShape: Shape {
    func path(in r: CGRect) -> Path {
        Path { p in
            p.move(to: CGPoint(x: r.minX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
            p.addLine(to: CGPoint(x: r.midX, y: r.minY + r.height * 0.78))
            p.addLine(to: CGPoint(x: r.minX, y: r.maxY))
            p.closeSubpath()
        }
    }
}
