// Share a highlight as an image card — like the website's share window: formats, styles,
// your note, and translation (Apple's on-device translator + the published title from Wikidata).
// Translations are read-only, so what you share stays faithful to the book.

import SwiftUI
import Translation
import NaturalLanguage

struct ShareSheet: View {
    let pick: Pick
    @Environment(\.dismiss) private var dismiss

    @AppStorage("share.format") private var format: CardFormat = .post
    @AppStorage("share.style") private var style: CardStyle = .cover
    @AppStorage("share.includeNote") private var includeNote = true
    @AppStorage("share.caption") private var showCaption = true

    @State private var cover: UIImage?
    @State private var image: UIImage?
    @State private var source = "en"
    @State private var target = "" // "" = original
    @State private var translation: Translated?
    @State private var trConfig: TranslationSession.Configuration?
    @State private var status: String?
    @State private var working = false
    @State private var copied = false

    struct Translated: Codable, Equatable {
        let lang: String
        let from: String
        let quote: String
        let note: String?
        let title: String
        let publishedTitle: Bool
    }

    static let languages = ["en", "fr", "es", "de", "it", "pt", "nl"]

    private var hasNote: Bool { !(pick.highlight.note ?? "").isEmpty }

    private var content: CardContent {
        let t = translation
        return CardContent(
            quote: t?.quote ?? pick.highlight.text,
            note: includeNote ? (t?.note ?? pick.highlight.note) : nil,
            title: t?.title ?? pick.book.title,
            authors: pick.book.authorLine,
            page: pick.highlight.page,
            caption: t != nil && showCaption ? Self.caption(from: t!.from, to: t!.lang) : nil
        )
    }

    private var shareText: String {
        "“\(content.quote)”\n— \(content.authors), \(content.title)"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    preview
                    languageSection
                    formatSection
                    styleSection
                    if hasNote { Toggle("Include my note", isOn: $includeNote).tint(.accent) }
                    actions
                }
                .padding(20)
            }
            .background(Color.paper)
            .navigationTitle("Share")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
        .task {
            cover = CoverLoader.image(for: pick.book, maxPixel: 900)
            source = Self.detectLanguage(pick.highlight.text + " " + (pick.highlight.note ?? ""))
            render()
        }
        .onChange(of: format) { render() }
        .onChange(of: style) { render() }
        .onChange(of: includeNote) { render() }
        .onChange(of: showCaption) { render() }
        .onChange(of: translation) { render() }
        .translationTask(trConfig) { session in await translate(with: session) }
    }

    // ───────── Sections ─────────
    private var preview: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().aspectRatio(contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .shadow(color: .black.opacity(0.25), radius: 14, y: 8)
            } else {
                RoundedRectangle(cornerRadius: 10).fill(Color.paperRaised).aspectRatio(1, contentMode: .fit)
                    .overlay(ProgressView())
            }
        }
        .frame(maxWidth: .infinity, maxHeight: format == .story ? 460 : 360)
    }

    private var languageSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            label("Language")
            Menu {
                Button("Original · \(Self.name(source))") { setLanguage("") }
                ForEach(Self.languages.filter { $0 != source }, id: \.self) { lang in
                    Button(Self.name(lang)) { setLanguage(lang) }
                }
            } label: {
                HStack {
                    Text(target.isEmpty ? "Original · \(Self.name(source))" : Self.name(target))
                    Spacer()
                    if working { ProgressView() } else { Image(systemName: "chevron.up.chevron.down").font(.caption) }
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(Color.paperRaised, in: Capsule())
                .foregroundStyle(Color.ink)
            }
            .disabled(working)
            if let status { Text(status).font(.caption).foregroundStyle(Color.inkSoft) }
            if let t = translation {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t.publishedTitle ? "Title · published title, from Wikidata" : "Title · translated — no published title found")
                        .font(.caption).foregroundStyle(Color.inkSoft)
                    Picker("Original language", selection: Binding(get: { source }, set: { new in
                        source = new
                        let lang = target
                        translation = nil
                        if !lang.isEmpty { setLanguage(lang) }
                    })) {
                        ForEach(Self.languages, id: \.self) { Text("From \(Self.name($0))").tag($0) }
                    }
                    .pickerStyle(.menu).font(.caption)
                    Toggle("Say it’s a translation on the card", isOn: $showCaption).tint(.accent).font(.subheadline)
                }
            }
        }
    }

    private var formatSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            label("Format")
            Picker("Format", selection: $format) {
                ForEach(CardFormat.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            Text(format.hint).font(.caption).foregroundStyle(Color.inkSoft)
        }
    }

    private var styleSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            label("Style")
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                ForEach(CardStyle.allCases) { s in
                    Button { style = s } label: {
                        HStack(spacing: 10) {
                            RoundedRectangle(cornerRadius: 5).fill(s.swatch).frame(width: 22, height: 22)
                                .overlay(RoundedRectangle(cornerRadius: 5).stroke(Color.inkSoft.opacity(0.3)))
                            Text(s.label).foregroundStyle(Color.ink)
                            Spacer()
                        }
                        .padding(10)
                        .background(Color.paperRaised, in: RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(style == s ? Color.accent : .clear, lineWidth: 2))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private var actions: some View {
        HStack(spacing: 10) {
            if let image {
                let picture = Image(uiImage: image)
                ShareLink(item: picture, message: Text(shareText), preview: SharePreview(content.title, image: picture)) {
                    Label("Share…", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                Button {
                    UIPasteboard.general.image = image
                    copied = true
                } label: {
                    Label(copied ? "Copied" : "Copy image", systemImage: copied ? "checkmark" : "doc.on.doc").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
            }
        }
        .controlSize(.large)
    }

    private func label(_ text: String) -> some View {
        Text(text.uppercased()).font(.caption.weight(.semibold)).tracking(1).foregroundStyle(Color.inkSoft)
    }

    // ───────── Rendering ─────────
    private func render() {
        copied = false
        image = CardRenderer.image(content: content, format: format, style: style, cover: cover)
    }

    // ───────── Translation ─────────
    private func cacheKey(_ lang: String) -> String {
        "tr|\(pick.book.id)|\(pick.highlight.id)|\(source)>\(lang)|\(DailyPick.fnv1a(pick.highlight.text))"
    }

    private func setLanguage(_ lang: String) {
        target = lang
        status = nil
        guard !lang.isEmpty, lang != source else {
            translation = nil
            return
        }
        if let data = UserDefaults.standard.data(forKey: cacheKey(lang)),
           let cached = try? JSONDecoder().decode(Translated.self, from: data) {
            translation = cached
            status = "Machine translation — read-only, so the card stays faithful to the book."
            return
        }
        working = true
        status = "Translating into \(Self.name(lang))…"
        let config = TranslationSession.Configuration(source: Locale.Language(identifier: source), target: Locale.Language(identifier: lang))
        if trConfig == config { trConfig?.invalidate() } else { trConfig = config }
    }

    private func translate(with session: TranslationSession) async {
        let lang = target
        guard !lang.isEmpty else { working = false; return }
        let texts = [pick.highlight.text, pick.highlight.note ?? "", pick.book.title]
        let requests = texts.enumerated()
            .filter { !$0.element.isEmpty }
            .map { TranslationSession.Request(sourceText: $0.element, clientIdentifier: String($0.offset)) }
        do {
            async let published = Wikidata.publishedTitle(for: pick.book, in: lang)
            let responses = try await session.translations(from: requests)
            var out = texts
            for r in responses { if let i = Int(r.clientIdentifier ?? "") { out[i] = r.targetText } }
            let title = await published
            guard lang == target else { return } // the user picked another language meanwhile
            let t = Translated(lang: lang, from: source, quote: out[0], note: out[1].isEmpty ? nil : out[1],
                               title: title ?? out[2], publishedTitle: title != nil)
            translation = t
            if let data = try? JSONEncoder().encode(t) { UserDefaults.standard.set(data, forKey: cacheKey(lang)) }
            status = "Translated on this iPhone by Apple. Machine translation — read-only, so the card stays faithful to the book."
        } catch {
            translation = nil
            target = ""
            status = "Couldn’t translate: \(error.localizedDescription)"
        }
        working = false
    }

    // ───────── Helpers ─────────
    static func detectLanguage(_ text: String) -> String {
        let code = NLLanguageRecognizer.dominantLanguage(for: text)?.rawValue ?? "en"
        let base = String(code.prefix(2))
        return languages.contains(base) ? base : "en"
    }

    static func name(_ code: String, in locale: String = "en") -> String {
        let n = Locale(identifier: locale).localizedString(forLanguageCode: code) ?? code
        return n.prefix(1).uppercased() + n.dropFirst()
    }

    /// "Translated from French", written in the card's language (same wording as the website).
    static func caption(from: String, to: String) -> String {
        let known = ["en", "fr", "es", "de", "it", "pt", "nl"].contains(to)
        let l = name(from, in: known ? to : "en")
        switch to {
        case "fr": return "Traduction de l’original en \(l.lowercased())"
        case "es": return "Traducido del \(l.lowercased())"
        case "de": return "Übersetzung · Original: \(l)"
        case "it": return "Traduzione dall’originale in \(l.lowercased())"
        case "pt": return "Traduzido do \(l.lowercased())"
        case "nl": return "Vertaald uit het \(l)"
        default: return "Translated from \(l)"
        }
    }
}
