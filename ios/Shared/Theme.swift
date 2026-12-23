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

/// A book cover, or a generated one in the website's style when there is none.
struct CoverView: View {
    let book: Book
    var image: UIImage?

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().aspectRatio(contentMode: .fill)
            } else {
                ZStack {
                    LinearGradient(
                        colors: [Color(light: 0x7A3B4E, dark: 0x7A3B4E), Color(light: 0x3E1E2B, dark: 0x3E1E2B)],
                        startPoint: .topLeading, endPoint: .bottomTrailing
                    )
                    GeometryReader { geo in
                        // Small thumbnails show just the cover colour, like the website's mini covers.
                        if geo.size.width >= 70 {
                            Text(book.title)
                                .font(.bookTitle(geo.size.width / 7))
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
