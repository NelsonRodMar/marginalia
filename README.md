# ❦ Marginalia

**A local website for every passage you've highlighted on your Kindle and in Calibre, now also on iPhone & iPad.**

> 📱 **New: Marginalia for iOS.** A new highlight every day in a Home Screen or Lock Screen widget. You can also browse your library on your iPhone and share quote cards, with translation. Your Calibre library stays on your Mac: only a read-only copy goes through your own iCloud Drive. [Set it up →](ios/README.md)

Marginalia reads your Calibre library and your Kindle's `My Clippings.txt` and shows your annotations as a bookcase: covers standing on wooden shelves. Each book has its own page of quotes, and there's also a reading journal and full-text search. When you plug in your Kindle and sync it with Calibre, new highlights appear on their own, without reloading the page.

Everything runs on your computer. Nothing is uploaded, and there's no account. The optional iPhone app only reads a copy that your Mac writes to your own iCloud Drive.

![The Marginalia library: a highlight shown at random, reading stats, and annotated books on wooden shelves, with one book lifted under the mouse, its cover opening a crack](docs/screenshots/library.jpg)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/book.jpg" alt="The page for Alice’s Adventures in Wonderland in dark mode, with the cover, details, highlights and a note"></td>
    <td width="50%"><img src="docs/screenshots/share.jpg" alt="Sharing a Cheshire Cat quote from Alice’s Adventures in Wonderland as an image card, with a personal note"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Book page</b>: every highlight with page, location, date and notes (dark mode)</sub></td>
    <td align="center"><sub><b>Share as an image</b>: quote cards for Instagram, X, LinkedIn…</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/trim.jpg" alt="Trimming a highlight: the passage is selected and only the chosen sentence will be kept"></td>
    <td width="50%"><img src="docs/screenshots/translate.jpg" alt="A French highlight translated into English on a share card, with the book's published English title"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Trim</b>: keep only the part of a highlight you meant. Trimming only removes text, and the original can always be restored</sub></td>
    <td align="center"><sub><b>Translate</b>: share a French quote in English, with the book's published English title</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/journal.jpg" alt="The reading journal: highlights by month with a chart of activity"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub><b>Journal</b>: every passage in date order, with a chart of highlights per month</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/ios-library.jpg" width="23%" alt="iPhone app: today's highlight and the library on wooden shelves">
  <img src="docs/screenshots/ios-book.jpg" width="23%" alt="iPhone app: a book page with highlights and a note">
  <img src="docs/screenshots/ios-share.jpg" width="23%" alt="iPhone app: sharing a quote as an image card">
  <img src="docs/screenshots/ios-widgets.jpg" width="23%" alt="The daily-highlight widget in small, Lock Screen (rectangular and round), medium and large sizes">
  <br><img src="docs/screenshots/ios-widget-ipad.jpg" width="72%" alt="The extra-large iPad widget: the book's cover beside a big quote, the note, and the date it was highlighted">
  <br><sub><b>iPhone & iPad</b>: library, book page, quote cards and the daily-highlight widget in every size, including extra large on iPad (<a href="ios/README.md">ios/</a>)</sub>
</p>

<sub>The screenshots use the built-in demo library of public-domain classics. See <a href="#try-it-with-demo-data">Try it with demo data</a>.</sub>

---

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [Try it with demo data](#try-it-with-demo-data)
- [Settings](#settings)
- [How your Kindle highlights get here](#how-your-kindle-highlights-get-here)
- [How it works](#how-it-works)
- [Privacy](#privacy)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)
- [Checks on every pull request](#checks-on-every-pull-request)

---

## Features

- **Library:** every book you've annotated, cover-out on wooden shelves, with a silk bookmark ribbon showing how many passages you marked. Hover a book and it comes off the shelf a little, its cover opening a crack onto the edges of its pages. Click it and its cover flies to its place on the book's page; going back, it returns to its shelf, right where you left off (Chrome, Edge and Safari 18+; other browsers switch instantly). Books with no annotations are hidden. Sort by most recent, most highlighted, title or author.
- **Random highlight:** the home page shows one of your highlights at random. Press ↻ to see another.
- **Book pages:** quotes with their page, location and date, and your notes. Show them in book order or by date, filter within a book, copy one quote, or copy/export all of a book's highlights as Markdown (handy for Obsidian or Notion).
- **Trim a highlight:** captured a bit more than you meant? Click **Trim** on a highlight, or **Trim the text** in the share window. Select the words you want to keep, press **Keep selection**, then save. A trim can only **remove** text, never add or change it; the server checks this too. The shorter version is used everywhere: on the page, in search, in Markdown exports and on share cards. It's marked *Trimmed*, and **Start over** brings back the full text. In the share window you can also trim just for one image without saving.
- **Translate before sharing:** in the share window, choose a **Language**. The quote and your note are translated, and the card uses the book's **published title in that language**, found on Wikidata (e.g. *Vingt mille lieues sous les mers* → *Twenty Thousand Leagues Under the Sea*). If no published title is found, the title is translated too. Like trimming, the translation **can't be edited**, so what you share stays faithful to the book. A small *Translated from French* line can be added to the card. Translations use **Chrome's built-in translator**, on your computer, or **DeepL** if you add an API key in Settings.
- **Share as an image:** every highlight has a **Share** button that makes a quote card with the book's cover. Choose a format (Post 1:1, Story 9:16, Wide 16:9) and a style (Paper, Night, Cover, Terracotta). You can share, download or copy the image, or open X, Bluesky, Threads, LinkedIn or WhatsApp with the text already written and the image copied, ready to paste.
- **Journal:** all highlights in date order, grouped by month, with a chart of how much you highlighted each month.
- **Search:** press `/` to search highlights, notes, titles and authors. Accents don't matter: `eleve` finds `élevé`.
- **Live sync:** open pages update a few seconds after Calibre imports new clippings.
- **Kindle-only books:** books you bought on Kindle that were never added to Calibre still appear. Their cover, description and genre are fetched from Apple Books or Open Library.
- **Cleaned-up clippings:** when you extend a highlight, the Kindle saves it again as a new entry. Marginalia keeps only the final version and attaches each note to its highlight.
- **Highlights from Calibre's viewer:** highlights you made in Calibre's own e-book viewer appear too.
- **Light and dark themes**, and it works on mobile.
- **iPhone & iPad app with a daily widget** *(first version)*: turn on **Sync to iPhone & iPad** in Settings. Marginalia then keeps a read-only copy of your highlights in iCloud Drive, and the iOS app in [`ios/`](ios/README.md) shows a new one every day on your Home Screen or Lock Screen, in every widget size (small, medium, large, extra large on iPad, and the Lock Screen's rectangle, circle and inline line). Tap the quote and the app opens right on that passage. You can also browse your books on the same wooden shelves (tap one and its cover flies to its place on the book's page and back to its shelf, like on the website) and share quote cards (with translation) from the iPhone. Calibre stays on your Mac.

## Requirements

- **[Node.js](https://nodejs.org) 22.13 or newer.** Check with `node -v`.
- **A [Calibre](https://calibre-ebook.com) library.**
- Optionally, a **Kindle** whose clippings you import into Calibre.
- For the **iPhone & iPad app** (optional): iOS 18+, a Mac with Xcode, iCloud Drive, and an Apple ID. A free Apple ID works; the app then has to be reinstalled from Xcode every 7 days. See [ios/README.md](ios/README.md).

There is no `npm install` step. The project has no dependencies: it uses Node's built-in SQLite module to read Calibre's database.

## Getting started

```sh
cd marginalia
npm start
```

Then open **<http://localhost:4321>**.

On first launch you'll see a **welcome screen**:

1. **Calibre library folder:** usually filled in for you, because Marginalia reads it from Calibre's own preferences. Otherwise, click one of the folders it found or paste a path. This is the folder that contains `metadata.db`. In Calibre, right-click the library icon and choose *Show library folder*.
2. **Kindle clippings file (optional):** leave it empty and Marginalia finds the "My Clippings" file Calibre imported into your library. To use a specific file, paste its path. Paths copied from Terminal (`My\ Clippings\ \(597\)`) and `~/…` both work.
3. **Fetch book details from the web:** on by default. See [Privacy](#privacy).
4. Click **Open my library →**.

A green ✓ next to a field means the path is valid. The library check also confirms that `metadata.db` exists, and the clippings check tells you how many clippings and books it found.

To stop the server, press `Ctrl+C` in the terminal.

## Try it with demo data

No Kindle or Calibre library yet? Create a demo library of public-domain classics (Carroll, Thoreau, Hugo, Austen, Verne…), with highlights, notes and a highlight made in Calibre's viewer:

```sh
node scripts/demo-library.mjs /tmp/marginalia-demo
CALIBRE_LIBRARY=/tmp/marginalia-demo CLIPPINGS_PATH="/tmp/marginalia-demo/My Clippings.txt" PORT=4330 npm start
```

Then open <http://localhost:4330>. The environment variables only apply to that run, so your own settings in `config.json` aren't changed.

## Settings

Click the **gear icon** in the top bar to change these settings at any time. Changes apply immediately, with no restart.

| Setting | What it does |
| --- | --- |
| Calibre library folder | The library to read, i.e. the folder that contains `metadata.db`. |
| Kindle clippings file | Path to `My Clippings.txt`. Leave it empty to auto-detect it. Auto-detect keeps working if Calibre renames the folder. |
| Fetch book details from the web | Fetch the cover, description and genre for annotated books that aren't in Calibre. |
| Store region | Which Apple Books store to search first (default: United States). Match it to the language of your books, e.g. France for French books. |
| Sync to iPhone & iPad (iCloud Drive) | Off by default. Writes a read-only snapshot (`library.json` and covers) to `iCloud Drive/Marginalia`, or to another folder you choose, for the [iPhone app](ios/README.md). It's updated after every sync or trim. **Export now** writes it right away. |
| DeepL API key | Optional. Used to translate quotes in the share window, instead of Chrome's built-in translator. The free DeepL plan covers 500,000 characters a month. The key is saved in `config.json` and never sent to the page. |
| Look up missing books / Re-fetch all | Retry books that weren't found, or refresh every book's details. |

Settings are saved in `config.json` in the project folder (see `config.example.json`). Environment variables override them:

```sh
CALIBRE_LIBRARY="/path/to/Calibre Library" \
CLIPPINGS_PATH="/path/to/My Clippings.txt" \
PORT=8080 npm start
```

## How your Kindle highlights get here

1. Plug your Kindle into your computer.
2. In Calibre, import the clippings. Calibre stores them as a book called **"My Clippings"** by **Kindle**, with a TXT file.
3. Marginalia notices that the file changed, re-reads it, and updates any open page. A toast says, for example, "✨ 3 new highlights synced from your Kindle".

The Kindle's `My Clippings.txt` file only ever grows: deleting a highlight on the Kindle doesn't remove it from the file. Marginalia shows everything the file contains.

## How it works

```
 Kindle ──sync──▶ Calibre library ─────────┐
                  ├─ metadata.db (books, covers, viewer highlights)
                  └─ Kindle/My Clippings (…)/My Clippings - Kindle.txt
                                            │  read-only, watched for changes
                                            ▼
                         server.js (Node, port 4321) ──▶ browser (public/)
                                            │                ▲
                     Apple Books / Open Library   live updates (Server-Sent Events)
                     (Kindle-only books, cached in data/)
```

- **Parsing:** works with French and English Kindle clippings (and, mostly, Spanish, German and Italian), and with mixed Windows/Mac line endings.
- **Matching to Calibre:** a Kindle book is matched to a Calibre book by **title and author**, so two books with similar titles don't get mixed up. Kindle additions such as "(French Edition)" or a publisher's series name are ignored.
- **Cleaning up:** Kindle saves a new clipping every time you extend a highlight. When two clippings overlap and one contains the other, only the longest one is kept. A note is attached to the highlight at the same location. Bookmarks are ignored.
- **Online details:** a result from Apple Books or Open Library is used only if both the **title and author** match. A book with no reliable match keeps a generated cover. Results and covers are cached in `data/`, so each book is looked up once. Books that weren't found are retried after two weeks.
- **Calibre is never modified.** The database is opened read-only.
- **Trims are stored locally** in `data/edits.json`, never in your clippings file or in Calibre. Each one is linked to the book and the original text, so it survives re-syncs. If you later extend that highlight on your Kindle, the new, longer version shows up untrimmed.

## Privacy

- The server listens only on `127.0.0.1`, so other devices on your network can't reach it. It refuses requests addressed to any host other than `localhost`, and settings can only be changed with JSON requests, which websites you visit can't send to it.
- **iPhone sync** (only if you turn it on): the snapshot, with your highlights, notes and covers, is written to your own iCloud Drive and synced by Apple to your devices. Your Calibre library itself never leaves the Mac.
- **Translating** (only when you pick a language in the share window): Chrome's built-in translator runs on your computer, so nothing is sent. With a DeepL key, the quote, your note and the book title are sent to DeepL. To find the published title, the book's **title and author** are sent to Wikidata. Translations and titles are cached locally (`data/titles.json` and the browser).
- The web lookup sends **only a book's title and author** to Apple's iTunes Search API and Open Library, and only for books that aren't in Calibre. Neither service needs an account or API key. To turn it off, uncheck *Fetch book details from the web* in Settings; deleting `data/` also removes everything that was cached.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Port 4321 is already in use` | Marginalia is probably already running. Otherwise, start it on another port: `PORT=4322 npm start`. |
| `No metadata.db here` | You picked a folder inside the library. Choose the top-level library folder. |
| New highlights don't appear | Make sure Calibre actually imported the new clippings (the "My Clippings" book should have a recent date). The page updates within about 5 seconds. |
| A Kindle-only book has the wrong cover | Open Settings → **Re-fetch all**. If it's still wrong, set the store region to the book's country. |
| Errors mentioning `node:sqlite` | Your Node is too old. Install Node 22.13 or newer. |

## Project structure

```
server.js            HTTP server: API, covers, live updates, settings
lib/clippings.js     Kindle "My Clippings" parser, de-duplication, notes
lib/calibre.js       Read-only access to Calibre's metadata.db
lib/library.js       Builds the data model, matches Kindle books to Calibre
lib/enrich.js        Book details from Apple Books / Open Library, with a cache
lib/config.js        Settings: load/save, path checks, auto-detection
lib/edits.js         Your trimmed highlights (data/edits.json)
lib/translate.js     Published titles from Wikidata, DeepL translation
lib/export.js        Snapshot for the iPhone app (iCloud Drive)
public/              The website (plain HTML, CSS and JavaScript, no build step)
public/share.js      Share cards: drawn in the browser, plus links to social networks
public/trim.js       The trim editor
public/translate.js  Language detection and translation (Chrome on-device or DeepL)
ios/                 iPhone & iPad app and daily-highlight widget (SwiftUI, see ios/README.md)
scripts/demo-library.mjs  Creates a demo library to try the app
scripts/smoke-test.mjs    End-to-end test of the server on the demo library
.github/workflows/   Checks run on every pull request (see below)
docs/screenshots/    Images used in this README (taken from the demo library)
config.json          Your settings (created by the setup screen, git-ignored)
data/                Cached book details, covers and your trims (git-ignored)
```

API endpoints (all on `localhost`):

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/library` | All annotated books and their highlights (returns `409` until setup is done) |
| GET | `/api/events` | Server-Sent Events: sent when the library changes |
| GET / POST | `/api/settings` | Read / save settings |
| POST | `/api/settings/validate` | Check paths without saving |
| POST | `/api/metadata/refresh` | Look up book details (`{"force": true}` to re-fetch all) |
| POST | `/api/highlights/edit` | Trim a highlight: `{"key", "text"}`, where `text` must be an unbroken piece of the original; `"text": null` restores it |
| GET / POST | `/api/translate` | Whether a DeepL key is set / translate `{"texts", "target", "source"}` with DeepL |
| POST | `/api/export` | Write the iPhone snapshot now (when *Sync to iPhone & iPad* is on) |
| POST | `/api/book-title` | The book's published title in a language: `{"bookId", "lang"}` (Wikidata) |
| GET | `/cover/:calibreId`, `/cover/web/:id` | Cover images |

## Checks on every pull request

`main` is protected: changes arrive through pull requests, and two GitHub Actions check each one.

- **CI** (`.github/workflows/ci.yml`), automatic:
  - every JavaScript file must parse;
  - `scripts/smoke-test.mjs` builds the demo library, starts the real server on it and checks what this README promises: the library loads, books without annotations are hidden, trims can only remove text and can be undone, settings never return the DeepL key, the API refuses other hosts and non-JSON posts, files outside `public/` aren't served, live updates stream;
  - the iOS app and widget must build (on macOS, without signing).
- **Claude review** (`.github/workflows/claude-review.yml`): Claude reads the change next to the README, runs the checks, and looks for bugs, regressions, behaviour that contradicts the README, user-visible changes without a README update, and personal data or secrets. It posts one comment on the pull request (updated on every push) and fails the check if it finds a blocking problem.

Setup for the Claude review, once per repository: install the [Claude GitHub app](https://github.com/apps/claude) and add one repository secret, `ANTHROPIC_API_KEY` (an API key) or `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`, uses a Claude subscription). Pull requests from forks don't get secrets, so they aren't reviewed by Claude. For safety, Claude also only runs the review workflow as it is on `main`: a pull request that changes `claude-review.yml` itself (like the one that added it) isn't reviewed.

Run the smoke test yourself with:

```sh
node scripts/smoke-test.mjs
```

It uses its own temporary data and settings (via `MARGINALIA_DATA_DIR` and `MARGINALIA_CONFIG_DIR`), so it never touches yours.
