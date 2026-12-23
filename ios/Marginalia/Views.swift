import SwiftUI
import UniformTypeIdentifiers

struct RootView: View {
    @EnvironmentObject private var store: LibraryStore
    @State private var path: [String] = [] // book ids
    @State private var focus: String?      // highlight id to scroll to

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if let snapshot = store.snapshot {
                    LibraryView(snapshot: snapshot)
                } else {
                    OnboardingView()
                }
            }
            .navigationDestination(for: String.self) { id in
                if let book = store.book(id: id) {
                    BookView(book: book, focus: focus)
                } else {
                    ContentUnavailableView("Book not found", systemImage: "book.closed")
                }
            }
        }
        // Widget taps: marginalia://book/<bookId>?h=<highlightId>
        .onOpenURL { url in
            guard url.scheme == "marginalia", url.host() == "book" else { return }
            let id = url.lastPathComponent
            focus = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first { $0.name == "h" }?.value
            path = [id]
        }
    }
}

// ───────── First launch ─────────
struct OnboardingView: View {
    @EnvironmentObject private var store: LibraryStore
    @State private var picking = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text("❦").font(.system(size: 44)).foregroundStyle(Color.accent)
                Text("Your highlights, on your iPhone")
                    .font(.bookTitle(30)).foregroundStyle(Color.ink)
                Text("Marginalia on your Mac keeps a copy of your Kindle and Calibre highlights in iCloud Drive. Connect it once and a new highlight greets you every day in the widget.")
                    .foregroundStyle(Color.inkSoft)

                VStack(alignment: .leading, spacing: 14) {
                    step(1, "On your Mac, open Marginalia → Settings and turn on **Sync to iPhone & iPad**.")
                    step(2, "Tap **Choose folder** below, then pick **iCloud Drive → Marginalia**.")
                    step(3, "Add the **Marginalia** widget to your Home Screen.")
                }
                .padding(18)
                .background(Color.paperRaised, in: RoundedRectangle(cornerRadius: 16))

                Button {
                    picking = true
                } label: {
                    Label("Choose folder", systemImage: "folder").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)

                if store.isRefreshing { ProgressView("Importing…").frame(maxWidth: .infinity) }
                if let error = store.error {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                Text("Everything stays between your Mac, your iCloud and this iPhone.")
                    .font(.footnote).foregroundStyle(Color.inkSoft)
            }
            .padding(24)
        }
        .background(Color.paper)
        .fileImporter(isPresented: $picking, allowedContentTypes: [.folder]) { result in
            if case .success(let url) = result { Task { await store.connect(url) } }
        }
    }

    private func step(_ n: Int, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text("\(n)").font(.headline).foregroundStyle(Color.accent).frame(width: 18)
            Text(text).foregroundStyle(Color.ink)
        }
    }
}

// ───────── Library ─────────
struct LibraryView: View {
    @EnvironmentObject private var store: LibraryStore
    let snapshot: Snapshot
    @State private var showSettings = false
    @State private var query = ""

    private var books: [Book] {
        guard !query.isEmpty else { return snapshot.books }
        return snapshot.books.filter {
            $0.title.localizedStandardContains(query) || $0.authorLine.localizedStandardContains(query)
                || $0.highlights.contains { $0.text.localizedStandardContains(query) }
        }
    }

    var body: some View {
        List {
            if query.isEmpty, let today = DailyPick.pick(snapshot) {
                Section {
                    NavigationLink(value: today.book.id) { TodayCard(pick: today) }
                        .listRowBackground(Color.paperRaised)
                } header: {
                    Text("Today’s highlight")
                }
            }
            Section {
                ForEach(books) { book in
                    NavigationLink(value: book.id) { BookRow(book: book) }
                }
            } header: {
                Text("\(snapshot.books.count) books · \(snapshot.highlightCount) highlights")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.paper)
        .navigationTitle("Marginalia")
        .searchable(text: $query, prompt: "Books, authors, highlights")
        .refreshable { await store.refresh() }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showSettings = true } label: { Image(systemName: "gearshape") }
            }
        }
        .sheet(isPresented: $showSettings) { SettingsView() }
        .overlay(alignment: .bottom) {
            if let error = store.error {
                Text(error).font(.footnote).padding(10)
                    .background(.thinMaterial, in: Capsule()).padding()
            }
        }
    }
}

struct TodayCard: View {
    let pick: Pick
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(pick.highlight.text)
                .font(.quote(20)).foregroundStyle(Color.ink)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 8) {
                Rectangle().fill(Color.accent).frame(width: 18, height: 2)
                Text(pick.book.title).font(.bookTitle(14)).foregroundStyle(Color.ink).lineLimit(1)
                Text(pick.book.authorLine).font(.footnote).foregroundStyle(Color.inkSoft).lineLimit(1)
            }
        }
        .padding(.vertical, 8)
    }
}

struct BookRow: View {
    let book: Book
    var body: some View {
        HStack(spacing: 14) {
            CoverView(book: book, image: CoverLoader.image(for: book, maxPixel: 180)).frame(width: 44)
            VStack(alignment: .leading, spacing: 3) {
                Text(book.title).font(.bookTitle(16)).foregroundStyle(Color.ink).lineLimit(2)
                Text(book.authorLine).font(.subheadline).foregroundStyle(Color.inkSoft).lineLimit(1)
            }
            Spacer()
            Text("\(book.highlights.count)")
                .font(.caption.weight(.semibold)).foregroundStyle(.white)
                .padding(.horizontal, 7).padding(.vertical, 3)
                .background(Color.accent, in: Capsule())
        }
        .padding(.vertical, 4)
    }
}

// ───────── Book ─────────
struct BookView: View {
    let book: Book
    var focus: String?

    var body: some View {
        ScrollViewReader { proxy in
            List {
                Section {
                    HStack(alignment: .top, spacing: 16) {
                        CoverView(book: book, image: CoverLoader.image(for: book, maxPixel: 400)).frame(width: 96)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(book.title).font(.bookTitle(22)).foregroundStyle(Color.ink)
                            Text(book.authorLine).foregroundStyle(Color.inkSoft)
                            if let year = book.year { Text(String(year)).font(.footnote).foregroundStyle(Color.inkSoft) }
                        }
                    }
                    .listRowBackground(Color.clear)
                }
                Section("\(book.highlights.count) highlights") {
                    ForEach(book.highlights) { h in
                        HighlightRow(highlight: h, book: book).id(h.id)
                            .listRowBackground(h.id == focus ? Color.noteFill : Color.paperRaised)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color.paper)
            .navigationBarTitleDisplayMode(.inline)
            .onAppear { if let focus { proxy.scrollTo(focus, anchor: .center) } }
        }
    }
}

struct HighlightRow: View {
    let highlight: Highlight
    let book: Book

    private var shareText: String {
        "“\(highlight.text)”\n— \(book.authorLine), \(book.title)"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(highlight.text).font(.quote(18)).foregroundStyle(Color.ink)
                .fixedSize(horizontal: false, vertical: true)
                .textSelection(.enabled)
            if let note = highlight.note {
                Label(note, systemImage: "pencil")
                    .font(.subheadline).foregroundStyle(Color.ink)
                    .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.noteFill, in: RoundedRectangle(cornerRadius: 10))
            }
            HStack {
                Text(highlight.metaLine).font(.caption).foregroundStyle(Color.inkSoft)
                if highlight.trimmed == true {
                    Text("Trimmed").font(.caption.weight(.medium)).foregroundStyle(Color.accent)
                }
                Spacer()
                ShareLink(item: shareText) { Image(systemName: "square.and.arrow.up") }
                    .font(.caption).buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 6)
        .contextMenu {
            Button { UIPasteboard.general.string = shareText } label: { Label("Copy quote", systemImage: "doc.on.doc") }
            ShareLink(item: shareText)
        }
    }
}

// ───────── Settings ─────────
struct SettingsView: View {
    @EnvironmentObject private var store: LibraryStore
    @Environment(\.dismiss) private var dismiss
    @State private var picking = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Your Marginalia folder") {
                    Button("Choose folder…") { picking = true }
                    Button("Refresh now") { Task { await store.refresh() } }.disabled(!store.hasFolder)
                    if let date = store.snapshot?.generatedDate {
                        LabeledContent("Exported by your Mac", value: date.formatted(date: .abbreviated, time: .shortened))
                    }
                    if let date = store.lastImport {
                        LabeledContent("Imported on this iPhone", value: date.formatted(date: .abbreviated, time: .shortened))
                    }
                    if let error = store.error { Text(error).foregroundStyle(.red).font(.footnote) }
                }
                Section {
                    if SharedStore.isSharedWithWidget {
                        Label("The widget can read your highlights.", systemImage: "checkmark.circle.fill")
                            .foregroundStyle(.green)
                    } else {
                        Label("The widget can’t read your highlights: App Groups aren’t available with this signing (free Apple ID?).", systemImage: "xmark.octagon.fill")
                            .foregroundStyle(.red)
                    }
                    LabeledContent("App Group", value: SharedStore.groupID).font(.footnote)
                } header: {
                    Text("Widget")
                } footer: {
                    Text("Long-press your Home Screen → Edit → Add Widget → Marginalia. A new highlight every day; tap it to open the book.")
                }
            }
            .navigationTitle("Settings")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.folder]) { result in
                if case .success(let url) = result { Task { await store.connect(url) } }
            }
        }
    }
}
