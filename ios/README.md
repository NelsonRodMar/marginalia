# ❦ Marginalia for iPhone & iPad

A small SwiftUI app with a **daily-highlight widget**: every day, a new passage from your library on your Home Screen or Lock Screen, in every size (including extra large on iPad). Tap it and the app opens right on that passage. It opens on a paper-coloured launch screen with the Marginalia fleuron (light and dark). You can also browse your books on wooden shelves, like on the website (tap a book and its cover flies to its place on the book's page, and home again when you go back), and their highlights (in book order, by date, or only the ones with a note), search them, and **share a quote as an image card**:
- **Formats and styles:** the same as the website, Post 1:1, Story 9:16 and Wide 16:9, in Paper, Night, Cover or Terracotta, with or without your note.
- **Translation:** *Language* translates the quote with Apple's **on-device** translator and uses the book's published title in that language from Wikidata. Translations are read-only, so what you share stays faithful to the book.
- **Sharing:** *Share…* opens the iOS share sheet (Messages, Instagram, X, Photos…), or use *Copy image*.

Trimming is done on the Mac (the iPhone reads a copy); trimmed highlights come through the snapshot.

It reads a **read-only snapshot** that Marginalia on your Mac writes to iCloud Drive. Your Calibre library stays on the Mac: Calibre warns against putting its library in a synced folder, so only the snapshot goes through iCloud.

<p align="center">
  <img src="../docs/screenshots/ios-library.jpg" width="23%" alt="Today's highlight and the library on wooden shelves">
  <img src="../docs/screenshots/ios-book.jpg" width="23%" alt="A book page">
  <img src="../docs/screenshots/ios-share.jpg" width="23%" alt="Sharing a quote card">
  <img src="../docs/screenshots/ios-widgets.jpg" width="23%" alt="Widget sizes">
  <br><img src="../docs/screenshots/ios-widget-ipad.jpg" width="72%" alt="The extra-large iPad widget">
</p>

```
Kindle ─▶ Calibre (Mac, local) ─▶ Marginalia website ─▶ iCloud Drive/Marginalia/ ─▶ iPhone app ─▶ widget
                                   (Settings → Sync)     library.json + covers/
```

## Set up

### 1. On your Mac
Open Marginalia → **Settings** and turn on **Sync to iPhone & iPad (iCloud Drive)**. It writes `iCloud Drive/Marginalia/` right away, and again after every Kindle sync or trim.

### 2. Build the app onto your iPhone (free Apple ID is fine)
1. `cp ios/Config/Local.xcconfig.example ios/Config/Local.xcconfig` and set `MARGINALIA_BUNDLE_ID` to something unique to you, e.g. `com.yourname.marginalia`. This file is git-ignored.
2. Open `ios/Marginalia.xcodeproj` in Xcode.
3. Xcode → Settings → Accounts: add your Apple ID if needed.
4. For **both** targets (*Marginalia* and *MarginaliaWidgetExtension*), go to Signing & Capabilities and pick your team (your name, "Personal Team").
5. Plug in your iPhone, select it as the run destination, and press **Run** (⌘R).
6. The first time: on the iPhone, open Settings → General → VPN & Device Management and trust your developer certificate. You also need to turn on Developer Mode (Settings → Privacy & Security).

With a free Apple ID, apps installed from Xcode **expire after 7 days**. Press Run again to reinstall: your data stays.

### 3. In the app
Tap **Choose folder**, then pick **iCloud Drive → Marginalia**. Then long-press the Home Screen → **Edit → Add Widget → Marginalia**.

## Free Apple ID and the widget

The app and its widget run separately. They share your highlights through an **App Group** (`group.<your bundle id>`). Apple may not allow App Groups for free "Personal Team" accounts. If so:

- Xcode shows a signing error about the App Group capability. You can remove the capability from both targets to install the app anyway.
- In the app, **Settings → Widget** shows whether the widget can read your highlights (✓ or ✕).

If the widget can't, a paid Apple Developer Program membership fixes it. That's the thing this first version is meant to find out.

## How it works

| File | What it does |
| --- | --- |
| `Shared/Snapshot.swift` | The snapshot format (decoding is tolerant of numbers and strings) |
| `Shared/Importer.swift` | Copies the snapshot from the chosen folder into the App Group (coordinated reads also download iCloud files) |
| `Shared/SharedStore.swift` | Where the copy lives (the App Group, or the app's own container as a fallback) |
| `Shared/DailyPick.swift` | Today's highlight: the same in the app and the widget, and every highlight comes up once before any repeats |
| `Shared/WidgetViews.swift` | The widget's views: small, medium, large, extra large (iPad), and the Lock Screen's rectangular, circular and inline |
| `MarginaliaWidget/` | The widget: one timeline entry per day for a week, reloaded every night |
| `Marginalia/` | The app: onboarding, library, book pages, settings |
| `Marginalia/ShareSheet.swift`, `ShareCard.swift` | The share window and the quote card (rendered with `ImageRenderer`) |
| `Marginalia/Wikidata.swift` | Published titles in other languages (same matching as the website) |

**Privacy:** translation runs on the iPhone (Apple's Translation framework, so iOS may ask to download a language the first time). To find a published title, only the book's title and author are sent to Wikidata. Translations and titles are cached on the iPhone.

The widget moves to a new highlight every midnight on its own, without opening the app: it plans a week of days ahead and asks for a new plan every night. To get new highlights from your Mac, it tries to read the folder itself (for at most 3 seconds, so a slow iCloud download can't freeze it) and otherwise uses the app's copy. The app refreshes that copy each time it opens or comes to the foreground, and now and then in the background (Background App Refresh; iOS decides when).

### Snapshot format (`library.json`, format 1)

```json
{
  "format": 1,
  "generatedAt": "2026-12-23T14:36:09.660Z",
  "stats": { "books": 13, "highlights": 35 },
  "books": [{
    "id": "5b2e79af67", "title": "Alice’s Adventures in Wonderland", "authors": ["Lewis Carroll"],
    "year": 1865, "cover": "covers/de550e542ed4.jpg",
    "highlights": [{ "id": "bcced4fc3c", "text": "…", "note": null, "page": "18",
                     "location": 241, "chapter": null, "date": "2026-12-20T22:40:00", "trimmed": false }]
  }]
}
```

### Developing in the Simulator
The Simulator has no iCloud Drive, so debug builds accept two launch arguments:

```sh
xcrun simctl launch booted <bundle id> -MarginaliaImportPath /path/to/Marginalia   # import a snapshot folder from the Mac
xcrun simctl launch booted <bundle id> -MarginaliaGallery YES                       # show every widget size
xcrun simctl launch booted <bundle id> -MarginaliaImportPath … -MarginaliaOpenBook <book id> -MarginaliaShare <highlight id>
```

Create a demo snapshot with `node web/scripts/demo-library.mjs /tmp/demo`. Run Marginalia on it with *Sync to iPhone & iPad* pointing to a folder.
