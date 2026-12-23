# ❦ Marginalia for iPhone & iPad

A small SwiftUI app with a **daily-highlight widget**: every day, a new passage from your library on your Home Screen or Lock Screen. You can also browse your books and highlights, search them and share a quote.

It reads a **read-only snapshot** that Marginalia on your Mac writes to iCloud Drive. Your Calibre library stays on the Mac: Calibre warns against putting its library in a synced folder, so only the snapshot goes through iCloud.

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
| `Shared/WidgetViews.swift` | The widget's views (small, medium, large, Lock Screen) |
| `MarginaliaWidget/` | The widget: one timeline entry per day for a week |
| `Marginalia/` | The app: onboarding, library, book pages, settings |

The app refreshes the snapshot each time it opens or comes to the foreground. The widget also tries to read the folder itself, and falls back to the app's copy.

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
```

Create a demo snapshot with `node scripts/demo-library.mjs /tmp/demo`. Run Marginalia on it with *Sync to iPhone & iPad* pointing to a folder.
