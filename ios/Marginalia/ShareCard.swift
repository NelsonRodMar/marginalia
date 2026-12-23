// The quote card, drawn like the website's share cards (public/share.js) and rendered to an image.

import SwiftUI

enum CardFormat: String, CaseIterable, Identifiable {
    case post, story, wide
    var id: String { rawValue }
    var label: String { ["post": "Post", "story": "Story", "wide": "Wide"][rawValue]! }
    var hint: String { ["post": "1:1 · Instagram, Threads", "story": "9:16 · Stories, Reels", "wide": "16:9 · X, LinkedIn, Bluesky"][rawValue]! }
    var size: CGSize {
        switch self {
        case .post: return CGSize(width: 1080, height: 1080)
        case .story: return CGSize(width: 1080, height: 1920)
        case .wide: return CGSize(width: 1200, height: 675)
        }
    }
}

enum CardStyle: String, CaseIterable, Identifiable {
    case paper, night, cover, terracotta
    var id: String { rawValue }
    var label: String { rawValue.capitalized }

    var background: Color {
        switch self {
        case .paper: return Color(hex: 0xF5F0E6)
        case .night: return Color(hex: 0x14120F)
        case .cover: return Color(hex: 0x1C1A17)
        case .terracotta: return Color(hex: 0xB4532A)
        }
    }
    var ink: Color {
        switch self {
        case .paper: return Color(hex: 0x23201B)
        case .night: return Color(hex: 0xECE4D4)
        case .cover: return Color(hex: 0xFBF6EA)
        case .terracotta: return Color(hex: 0xFBF3E6)
        }
    }
    var soft: Color {
        switch self {
        case .paper: return Color(hex: 0x6B6356)
        case .night: return Color(hex: 0xA39A89)
        case .cover: return Color(hex: 0xFBF6EA).opacity(0.75)
        case .terracotta: return Color(hex: 0xFBF3E6).opacity(0.78)
        }
    }
    var accent: Color {
        switch self {
        case .paper: return Color(hex: 0xB4532A)
        case .night: return Color(hex: 0xE3895C)
        case .cover: return Color(hex: 0xF0B48F)
        case .terracotta: return Color(hex: 0xFFE2C6)
        }
    }
    var noteFill: Color { self == .paper ? Color(hex: 0xB4532A).opacity(0.10) : Color.white.opacity(0.10) }
    var swatch: AnyShapeStyle {
        self == .cover
            ? AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x7A2E1F), Color(hex: 0x1F4E5F)], startPoint: .topLeading, endPoint: .bottomTrailing))
            : AnyShapeStyle(background)
    }
}

extension Color {
    init(hex: UInt32) { self.init(light: hex, dark: hex) }
}

/// Everything shown on a card (possibly translated).
struct CardContent {
    var quote: String
    var note: String?
    var title: String
    var authors: String
    var page: String?
    var caption: String?
}

struct ShareCardView: View {
    let content: CardContent
    let format: CardFormat
    let style: CardStyle
    let cover: UIImage?

    private var size: CGSize { format.size }
    private var wide: Bool { format == .wide }
    private var story: Bool { format == .story }
    private var pad: CGFloat { wide ? 64 : story ? 96 : 96 }

    var body: some View {
        ZStack {
            background
            VStack(alignment: .leading, spacing: 0) {
                if story { Spacer().frame(height: 220) }
                Text("“")
                    .font(.system(size: wide ? 150 : 200, weight: .regular, design: .serif))
                    .foregroundStyle(style.accent.opacity(0.85))
                    .frame(height: wide ? 70 : 100, alignment: .top)
                Spacer(minLength: wide ? 10 : 30)
                Text(content.quote)
                    .font(.system(size: wide ? 52 : story ? 76 : 64, weight: .regular, design: .serif))
                    .lineSpacing(wide ? 6 : 12)
                    .foregroundStyle(style.ink)
                    .minimumScaleFactor(0.35)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .layoutPriority(1)
                if let note = content.note, !note.isEmpty {
                    HStack(spacing: 0) {
                        Rectangle().fill(style.accent).frame(width: 4)
                        Text(note)
                            .font(.system(size: wide ? 24 : 30, weight: .regular, design: .serif).italic())
                            .foregroundStyle(style.soft)
                            .minimumScaleFactor(0.6)
                            .lineLimit(4)
                            .padding(.horizontal, 28).padding(.vertical, wide ? 14 : 20)
                        Spacer(minLength: 0)
                    }
                    .background(style.noteFill, in: RoundedRectangle(cornerRadius: 18))
                    .padding(.top, wide ? 18 : 30)
                }
                Spacer(minLength: wide ? 20 : 40)
                Rectangle().fill(style.accent.opacity(0.7)).frame(width: 64, height: 3)
                    .padding(.bottom, wide ? 22 : 34)
                footer
                if story { Spacer().frame(height: 140) }
            }
            .padding(pad)
        }
        .frame(width: size.width, height: size.height)
        .clipped()
    }

    @ViewBuilder private var background: some View {
        if style == .cover, let cover {
            Image(uiImage: cover).resizable().aspectRatio(contentMode: .fill)
                .frame(width: size.width, height: size.height)
                .blur(radius: 50)
                .overlay(LinearGradient(colors: [.black.opacity(0.35), .black.opacity(0.7)], startPoint: .top, endPoint: .bottom))
                .clipped()
        } else {
            style.background
        }
    }

    private var footer: some View {
        let thumbH: CGFloat = wide ? 120 : story ? 210 : 150
        let titleSize: CGFloat = wide ? 30 : story ? 44 : 36
        let authorSize: CGFloat = wide ? 22 : story ? 32 : 26
        let byline = [content.authors, content.page.map { "p. \($0)" }].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "  ·  ")
        return HStack(alignment: .center, spacing: wide ? 28 : 36) {
            if let cover {
                Image(uiImage: cover).resizable().aspectRatio(contentMode: .fill)
                    .frame(width: thumbH * 2 / 3, height: thumbH)
                    .clipShape(RoundedRectangle(cornerRadius: 6))
                    .shadow(color: .black.opacity(0.35), radius: 12, y: 10)
            }
            VStack(alignment: .leading, spacing: 10) {
                Text(content.title)
                    .font(.system(size: titleSize, weight: .semibold, design: .serif))
                    .foregroundStyle(style.ink).lineLimit(2)
                Text(byline).font(.system(size: authorSize)).foregroundStyle(style.soft).lineLimit(1)
                if let caption = content.caption {
                    Text(caption).font(.system(size: authorSize * 0.78).italic()).foregroundStyle(style.soft.opacity(0.85)).lineLimit(1)
                }
            }
        }
    }
}

enum CardRenderer {
    @MainActor
    static func image(content: CardContent, format: CardFormat, style: CardStyle, cover: UIImage?) -> UIImage? {
        let renderer = ImageRenderer(content: ShareCardView(content: content, format: format, style: style, cover: cover))
        renderer.scale = 1 // the card is laid out in pixels (1080 × 1080, …)
        return renderer.uiImage
    }
}
