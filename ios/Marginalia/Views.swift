import SwiftUI
import UniformTypeIdentifiers

struct RootView: View {
    @EnvironmentObject private var store: LibraryStore
    @State private var path: [String] = [] // book ids
    @StateObject private var flight = CoverFlight()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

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
                    BookView(book: book, arriving: flight.hides(id))
                } else {
                    ContentUnavailableView("Book not found", systemImage: "book.closed")
                }
            }
        }
        .overlay { CoverFlightOverlay() }
        .environmentObject(flight)
        .environment(\.bookOpener, BookOpener { id in
            store.focusedHighlight = nil
            guard !reduceMotion, let book = store.book(id: id), flight.start(book) else {
                path.append(id)
                return
            }
            // No slide: the book page fades in under the flying cover instead.
            var t = Transaction()
            t.disablesAnimations = true
            withTransaction(t) { path.append(id) }
        } close: { id, from in
            guard !path.isEmpty else { return }
            guard !reduceMotion, let book = store.book(id: id), let from, flight.startReturn(book, from: from) else {
                path.removeLast()
                return
            }
            var t = Transaction()
            t.disablesAnimations = true
            withTransaction(t) { _ = path.removeLast() }
            if let shelf = flight.sources[id] { flight.land(id, at: shelf, onShelf: true) }
        })
        #if DEBUG
        .task { if let id = DebugSupport.openBook { path = [id] } }
        #endif
        .onOpenURL(perform: openFromWidget)
        #if DEBUG
        .task {
            guard let link = DebugSupport.openURL, let url = URL(string: link) else { return }
            try? await Task.sleep(for: .seconds(3))
            openFromWidget(url)
        }
        #endif
    }
}

extension RootView {
    /// Widget taps: marginalia://book/<bookId>?h=<highlightId>. Goes straight to the book
    /// page (no slide over the library) and scrolls to the passage, also when that book
    /// is already open.
    func openFromWidget(_ url: URL) {
        guard url.scheme == "marginalia", url.host() == "book" else { return }
        let id = url.lastPathComponent
        store.focusedHighlight = URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .queryItems?.first { $0.name == "h" }?.value
        store.focusRequest += 1
        var t = Transaction()
        t.disablesAnimations = true
        withTransaction(t) { if path != [id] { path = [id] } }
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
    @State private var sharing: Pick?

    private var books: [Book] {
        guard !query.isEmpty else { return snapshot.books }
        return snapshot.books.filter {
            $0.title.localizedStandardContains(query) || $0.authorLine.localizedStandardContains(query)
                || $0.highlights.contains { $0.text.localizedStandardContains(query) }
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if query.isEmpty, let today = DailyPick.pick(snapshot) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text("Today’s highlight").sectionHeader()
                            Spacer()
                            Button { sharing = today } label: { Image(systemName: "square.and.arrow.up") }
                                .font(.subheadline)
                                .accessibilityLabel("Share today’s highlight")
                        }
                        NavigationLink(value: today.book.id) {
                            TodayCard(pick: today)
                                .padding(.horizontal, 16).padding(.vertical, 6)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(Color.paperRaised, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        .contextMenu { Button { sharing = today } label: { Label("Share as image…", systemImage: "photo") } }
                    }
                    .padding(.horizontal, 16)
                }

                VStack(alignment: .leading, spacing: 4) {
                    Text(query.isEmpty
                         ? "\(snapshot.books.count) books · \(snapshot.highlightCount) highlights"
                         : "\(books.count) of \(snapshot.books.count) books")
                        .sectionHeader()
                        .padding(.horizontal, 16)
                    if books.isEmpty {
                        ContentUnavailableView.search(text: query).padding(.top, 30)
                    } else {
                        Bookshelf(books: books)
                    }
                }
            }
            .padding(.top, 8)
            .padding(.bottom, 30)
        }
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
        .sheet(item: $sharing) { pick in ShareSheet(pick: pick) }
        .overlay(alignment: .bottom) {
            if let error = store.error {
                Text(error).font(.footnote).padding(10)
                    .background(.thinMaterial, in: Capsule()).padding()
            }
        }
    }
}

private extension Text {
    func sectionHeader() -> some View {
        self.font(.footnote.weight(.semibold)).foregroundStyle(Color.inkSoft).textCase(.uppercase)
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

// ───────── Book ─────────
extension Pick: Identifiable { var id: String { highlight.id } }

enum BookOrder: String, CaseIterable, Identifiable {
    case book = "Book order", recent = "Recent", notes = "With notes"
    var id: String { rawValue }
}

struct BookView: View {
    let book: Book
    @EnvironmentObject private var store: LibraryStore
    /// The passage to scroll to (from a widget tap), if it is in this book.
    private var focus: String? {
        guard let id = store.focusedHighlight, book.highlights.contains(where: { $0.id == id }) else { return nil }
        return id
    }
    @State private var veiled: Bool
    @State private var coverFrame: CGRect?
    @State private var pull: CGFloat = 0 // how far the edge swipe has pulled the page
    @EnvironmentObject private var flight: CoverFlight
    @Environment(\.bookOpener) private var opener

    init(book: Book, arriving: Bool = false) {
        self.book = book
        _veiled = State(initialValue: arriving)
    }
    @State private var order: BookOrder = .book
    @State private var query = ""
    @State private var sharing: Pick?

    private var noteCount: Int { book.highlights.filter { !($0.note ?? "").isEmpty }.count }

    private var shown: [Highlight] {
        var list = book.highlights
        switch order {
        case .book: list.sort { ($0.location ?? .max, $0.date ?? "") < ($1.location ?? .max, $1.date ?? "") }
        case .recent: list.sort { ($0.date ?? "") > ($1.date ?? "") }
        case .notes: list = list.filter { !($0.note ?? "").isEmpty }
        }
        guard !query.isEmpty else { return list }
        return list.filter { $0.text.localizedStandardContains(query) || ($0.note ?? "").localizedStandardContains(query) }
    }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    header.padding(.bottom, 18)
                    Picker("Order", selection: $order) {
                        ForEach(BookOrder.allCases) { Text($0 == .notes ? "Notes (\(noteCount))" : $0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .padding(.bottom, 6)

                    if shown.isEmpty {
                        Text(query.isEmpty ? "No highlights with a note." : "Nothing matches “\(query)”.")
                            .foregroundStyle(Color.inkSoft).padding(.vertical, 40).frame(maxWidth: .infinity)
                    }
                    ForEach(shown) { h in
                        HighlightRow(highlight: h, book: book, isFocused: h.id == focus) {
                            sharing = Pick(book: book, highlight: h)
                        }
                        .id(h.id)
                        if h.id != shown.last?.id { Divider().overlay(Color.inkSoft.opacity(0.15)) }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 30)
                .opacity(veiled ? 0 : 1)
            }
            .background(Color.paper)
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .automatic), prompt: "Search this book")
            .onAppear {
                if veiled {
                    var fade = 0.4
                    #if DEBUG
                    fade *= DebugSupport.slowMotion
                    #endif
                    withAnimation(.easeOut(duration: fade).delay(0.05)) { veiled = false }
                }
                #if DEBUG
                if DebugSupport.tapBack {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 4) { opener.close(book.id, coverFrame) }
                }
                if let id = DebugSupport.shareHighlight, let h = book.highlights.first(where: { $0.id == id }) {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { sharing = Pick(book: book, highlight: h) }
                }
                #endif
                scrollToFocus(proxy)
            }
            .onChange(of: store.focusRequest) { scrollToFocus(proxy) }
            .sheet(item: $sharing) { pick in ShareSheet(pick: pick) }
            // Our own back button and edge swipe (the system ones can't be intercepted),
            // so going back always flies the cover home to its shelf.
            .offset(x: pull)
            .overlay(alignment: .leading) {
                Color.clear
                    .frame(width: 24)
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture(minimumDistance: 8, coordinateSpace: .global)
                            .onChanged { v in
                                // only a sideways pull: a vertical scroll that starts at the edge is left alone
                                guard abs(v.translation.width) > abs(v.translation.height) else { return }
                                pull = max(0, v.translation.width) * 0.35
                            }
                            .onEnded { v in
                                let sideways = abs(v.translation.width) > abs(v.translation.height)
                                if sideways, v.translation.width > 70 || v.predictedEndTranslation.width > 180 {
                                    opener.close(book.id, coverFrame)
                                    pull = 0
                                } else {
                                    withAnimation(.spring(duration: 0.3)) { pull = 0 }
                                }
                            }
                    )
                    .ignoresSafeArea()
            }
            .navigationBarBackButtonHidden(true)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { opener.close(book.id, coverFrame) } label: {
                        Image(systemName: "chevron.left").fontWeight(.semibold)
                    }
                    .accessibilityLabel("Library")
                }
            }
        }
    }

    private func scrollToFocus(_ proxy: ScrollViewProxy) {
        guard let focus else { return }
        // A filter or search left on this page could be hiding the passage.
        if !shown.contains(where: { $0.id == focus }) { order = .book; query = "" }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
            withAnimation { proxy.scrollTo(focus, anchor: .center) }
        }
    }

    private var header: some View {
        HStack(alignment: .top, spacing: 16) {
            CoverView(book: book, image: CoverLoader.image(for: book, maxPixel: 400)).frame(width: 86)
                // While the shelf's cover flies here, this one waits hidden, then takes over.
                .opacity(flight.hides(book.id) ? 0 : 1)
                .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: {
                    coverFrame = $0
                    flight.land(book.id, at: $0, onShelf: false)
                }
            VStack(alignment: .leading, spacing: 6) {
                Text(book.title).font(.bookTitle(22)).foregroundStyle(Color.ink)
                Text(book.authorLine).foregroundStyle(Color.inkSoft)
                Text([book.year.map(String.init),
                      book.highlights.count == 1 ? "1 highlight" : "\(book.highlights.count) highlights",
                      noteCount == 0 ? nil : noteCount == 1 ? "1 note" : "\(noteCount) notes"]
                        .compactMap { $0 }.joined(separator: " · "))
                    .font(.footnote).foregroundStyle(Color.inkSoft)
            }
        }
        .padding(.top, 8)
    }
}

struct HighlightRow: View {
    let highlight: Highlight
    let book: Book
    var isFocused = false
    var onShare: () -> Void = {}
    @State private var expanded = false

    private var isLong: Bool { highlight.text.count > 320 }

    private var quoteText: String {
        "“\(highlight.text)”\n— \(book.authorLine), \(book.title)"
    }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            RoundedRectangle(cornerRadius: 1).fill(Color.accent.opacity(isFocused ? 0.9 : 0.45)).frame(width: 2.5)
            VStack(alignment: .leading, spacing: 10) {
                Text(highlight.text)
                    .font(.quote(18)).foregroundStyle(Color.ink)
                    .lineSpacing(3)
                    .lineLimit(isLong && !expanded ? 7 : nil)
                    .fixedSize(horizontal: false, vertical: true)
                if isLong {
                    Button(expanded ? "Less" : "More") { withAnimation(.easeInOut(duration: 0.2)) { expanded.toggle() } }
                        .font(.footnote.weight(.medium)).foregroundStyle(Color.accent)
                }
                if let note = highlight.note, !note.isEmpty {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Image(systemName: "pencil").font(.caption).foregroundStyle(Color.accent)
                        Text(note).font(.subheadline).foregroundStyle(Color.ink.opacity(0.85))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 9)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.noteFill.opacity(0.7), in: RoundedRectangle(cornerRadius: 10))
                }
                HStack(spacing: 10) {
                    Text(highlight.metaLine).font(.caption).foregroundStyle(Color.inkSoft)
                    if highlight.trimmed == true {
                        Text("Trimmed").font(.caption.weight(.medium)).foregroundStyle(Color.accent)
                    }
                    Spacer()
                    Menu {
                        Button(action: onShare) { Label("Share as image…", systemImage: "photo") }
                        Button { UIPasteboard.general.string = quoteText } label: { Label("Copy quote", systemImage: "doc.on.doc") }
                        ShareLink(item: quoteText) { Label("Share text…", systemImage: "text.quote") }
                    } label: {
                        Image(systemName: "square.and.arrow.up").font(.subheadline).foregroundStyle(Color.accent)
                            .frame(width: 32, height: 28)
                    }
                }
            }
        }
        .padding(.vertical, 16)
        .padding(.horizontal, isFocused ? 10 : 0)
        .background(isFocused ? Color.noteFill.opacity(0.35) : .clear, in: RoundedRectangle(cornerRadius: 12))
        .contentShape(Rectangle())
        .contextMenu {
            Button(action: onShare) { Label("Share as image…", systemImage: "photo") }
            Button { UIPasteboard.general.string = quoteText } label: { Label("Copy quote", systemImage: "doc.on.doc") }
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

