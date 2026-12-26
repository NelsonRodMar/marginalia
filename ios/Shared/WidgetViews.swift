// The widget's views, shared with the app (its debug gallery draws them too).

import SwiftUI
import WidgetKit

struct DailyEntry: TimelineEntry {
    let date: Date
    let pick: Pick?
    let cover: UIImage?
    var isPlaceholder = false
}

struct DailyWidgetView: View {
    @Environment(\.widgetFamily) private var environmentFamily
    let entry: DailyEntry
    /// Lets the app's debug gallery draw a given size (widgetFamily can't be set from outside).
    var familyOverride: WidgetFamily?
    private var family: WidgetFamily { familyOverride ?? environmentFamily }

    var body: some View {
        Group {
            if let pick = entry.pick {
                switch family {
                case .accessoryCircular: circular(pick)
                case .accessoryRectangular: lockScreen(pick)
                case .accessoryInline: Text(pick.highlight.text)
                case .systemSmall: small(pick)
                case .systemLarge: large(pick)
                case .systemExtraLarge: extraLarge(pick)
                default: medium(pick)
                }
            } else {
                empty
            }
        }
        .widgetURL(url)
        .containerBackground(for: .widget) { Color.paper }
    }

    private var url: URL? {
        guard let pick = entry.pick, !entry.isPlaceholder else { return URL(string: "marginalia://open") }
        var c = URLComponents()
        c.scheme = "marginalia"
        c.host = "book"
        c.path = "/" + pick.book.id
        c.queryItems = [URLQueryItem(name: "h", value: pick.highlight.id)]
        return c.url
    }

    /// Shorter quotes get a bigger font.
    private func quoteSize(_ text: String, short: CGFloat, medium: CGFloat, long: CGFloat) -> CGFloat {
        text.count < 90 ? short : text.count < 170 ? medium : long
    }

    private var mark: some View {
        Text("“").font(.quote(34)).foregroundStyle(Color.accent.opacity(0.8)).frame(height: 18, alignment: .top)
    }

    private func byline(_ pick: Pick, size: CGFloat = 12) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(pick.book.title).font(.bookTitle(size)).foregroundStyle(Color.ink).lineLimit(1)
            Text(pick.book.authorLine).font(.system(size: size - 1)).foregroundStyle(Color.inkSoft).lineLimit(1)
        }
    }

    private func small(_ pick: Pick) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            mark
            Text(pick.highlight.text)
                .font(.quote(quoteSize(pick.highlight.text, short: 17, medium: 14, long: 13))).foregroundStyle(Color.ink)
                .minimumScaleFactor(0.6)
            Spacer(minLength: 0)
            Text(pick.book.title).font(.bookTitle(11)).foregroundStyle(Color.inkSoft).lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func medium(_ pick: Pick) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                mark
                Text(pick.highlight.text)
                    .font(.quote(quoteSize(pick.highlight.text, short: 19, medium: 16, long: 14))).foregroundStyle(Color.ink)
                    .minimumScaleFactor(0.6)
                Spacer(minLength: 0)
                HStack(spacing: 6) {
                    Rectangle().fill(Color.accent).frame(width: 14, height: 2)
                    byline(pick, size: 11)
                }
            }
            if let cover = entry.cover {
                Image(uiImage: cover).resizable().aspectRatio(2 / 3, contentMode: .fill)
                    .frame(width: 58, height: 87)
                    .clipShape(RoundedRectangle(cornerRadius: 3))
                    .shadow(color: .black.opacity(0.2), radius: 3, y: 2)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func large(_ pick: Pick) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            mark
            Spacer(minLength: 0)
            Text(pick.highlight.text)
                .font(.quote(quoteSize(pick.highlight.text, short: 27, medium: 22, long: 18))).foregroundStyle(Color.ink)
                .minimumScaleFactor(0.55)
            if let note = pick.highlight.note {
                Text(note).font(.quote(13).italic()).foregroundStyle(Color.inkSoft)
                    .lineLimit(3)
                    .padding(8).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.noteFill, in: RoundedRectangle(cornerRadius: 8))
            }
            Spacer(minLength: 0)
            HStack(spacing: 10) {
                if let cover = entry.cover {
                    Image(uiImage: cover).resizable().aspectRatio(2 / 3, contentMode: .fill)
                        .frame(width: 34, height: 51).clipShape(RoundedRectangle(cornerRadius: 2))
                }
                byline(pick, size: 13)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    /// iPad only: the book's cover (with its bookmark) beside a big quote, like an open book.
    private func extraLarge(_ pick: Pick) -> some View {
        HStack(alignment: .center, spacing: 28) {
            if let cover = entry.cover {
                Image(uiImage: cover).resizable().aspectRatio(2 / 3, contentMode: .fill)
                    .frame(width: 168, height: 252)
                    .clipShape(RoundedRectangle(cornerRadius: 4))
                    .overlay(alignment: .leading) {
                        LinearGradient(colors: [.black.opacity(0.22), .clear, .white.opacity(0.12), .clear],
                                       startPoint: .leading, endPoint: .trailing).frame(width: 12)
                    }
                    .overlay(alignment: .topTrailing) {
                        BookmarkRibbon(count: pick.book.highlights.count, width: 24).padding(.trailing, 18).offset(y: -4)
                    }
                    .shadow(color: .black.opacity(0.25), radius: 8, y: 5)
                    .padding(.leading, 6)
            }
            VStack(alignment: .leading, spacing: 14) {
                Text("“").font(.quote(54)).foregroundStyle(Color.accent.opacity(0.8)).frame(height: 26, alignment: .top)
                Text(pick.highlight.text)
                    .font(.quote(quoteSize(pick.highlight.text, short: 34, medium: 28, long: 23))).foregroundStyle(Color.ink)
                    .minimumScaleFactor(0.5)
                if let note = pick.highlight.note {
                    Text(note).font(.quote(15).italic()).foregroundStyle(Color.inkSoft)
                        .lineLimit(3)
                        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.noteFill, in: RoundedRectangle(cornerRadius: 10))
                }
                Spacer(minLength: 0)
                HStack(spacing: 10) {
                    Rectangle().fill(Color.accent).frame(width: 18, height: 2)
                    byline(pick, size: 15)
                    Spacer(minLength: 8)
                    if let date = pick.highlight.addedDate {
                        Text(date.formatted(date: .abbreviated, time: .omitted))
                            .font(.system(size: 12)).foregroundStyle(Color.inkSoft)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// Lock Screen circle: the fleuron and how many passages today's book holds.
    private func circular(_ pick: Pick) -> some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: -2) {
                Text("❦").font(.system(size: 22, design: .serif))
                Text("\(pick.book.highlights.count)").font(.system(size: 11, weight: .semibold)).opacity(0.8)
            }
        }
        .widgetAccentable()
    }

    private func lockScreen(_ pick: Pick) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(pick.highlight.text).font(.system(size: 13, design: .serif)).minimumScaleFactor(0.7)
            Text(pick.book.title).font(.system(size: 10, weight: .semibold)).lineLimit(1).opacity(0.75)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var empty: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("❦").font(.title2).foregroundStyle(Color.accent)
            Text(SharedStore.isSharedWithWidget ? "Open Marginalia to connect your library." : "The widget can’t read the app’s data. See Settings in the app.")
                .font(.footnote).foregroundStyle(Color.inkSoft)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

