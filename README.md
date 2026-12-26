# ❦ Marginalia

**A local website for every passage you've highlighted on your Kindle and in Calibre, now also on iPhone & iPad.**

Marginalia reads your Calibre library and your Kindle's `My Clippings.txt` and shows your annotations as a bookcase: covers standing on wooden shelves. Each book has its own page of quotes, and there's a reading journal, full-text search, share cards with translation, and a daily-highlight widget on iPhone & iPad. When you sync your Kindle with Calibre, new highlights appear on their own.

Everything runs on your computer. Nothing is uploaded, and there's no account. The optional iPhone app only reads a copy that your Mac writes to your own iCloud Drive.

![The Marginalia library: a highlight shown at random, reading stats, and annotated books on wooden shelves, with one book lifted under the mouse, its cover opening a crack](docs/screenshots/library.jpg)

<p align="center">
  <img src="docs/screenshots/ios-library.jpg" width="23%" alt="iPhone app: today's highlight and the library on wooden shelves">
  <img src="docs/screenshots/ios-book.jpg" width="23%" alt="iPhone app: a book page with highlights and a note">
  <img src="docs/screenshots/ios-share.jpg" width="23%" alt="iPhone app: sharing a quote as an image card">
  <img src="docs/screenshots/ios-widgets.jpg" width="23%" alt="The daily-highlight widget in small, Lock Screen (rectangular and round), medium and large sizes">
  <br><img src="docs/screenshots/ios-widget-ipad.jpg" width="72%" alt="The extra-large iPad widget: the book's cover beside a big quote, the note, and the date it was highlighted">
  <br><sub><b>iPhone & iPad</b>: library, book page, quote cards and the daily-highlight widget in every size, including extra large on iPad (<a href="ios/README.md">ios/</a>)</sub>
</p>

<sub>The screenshots use the built-in demo library of public-domain classics.</sub>

## What's in this repository

| Folder | What it is | Read more |
| --- | --- | --- |
| [`web/`](web/) | **The website**, running on your computer: library, book pages, journal, search, trims, share cards with translation, live sync. Node, no dependencies. | [web/README.md](web/README.md) |
| [`ios/`](ios/) | **The iPhone & iPad app** and its widget, in every size. SwiftUI. | [ios/README.md](ios/README.md) |
| `docs/screenshots/` | The images in these READMEs, taken from the demo library. | |
| `.github/workflows/` | The checks run on every pull request. | [below](#checks-on-every-pull-request) |

## Quick start

**The website.** With [Node.js](https://nodejs.org) 22.13+ and a [Calibre](https://calibre-ebook.com) library (no `npm install` needed):

```sh
npm start
```

Then open **<http://marginalia.localhost:4321>** (on a Mac also <http://marginalia.local:4321>) and follow the welcome screen. No library yet? [Try it with demo data](web/README.md#try-it-with-demo-data).

**The iPhone & iPad app.** Turn on *Sync to iPhone & iPad* in the website's Settings, then build the app with Xcode. A free Apple ID works. See [ios/README.md](ios/README.md).

## How it fits together

```
Kindle ─▶ Calibre (Mac, local) ─▶ Marginalia website (web/) ─▶ iCloud Drive/Marginalia/ ─▶ iPhone & iPad app (ios/) ─▶ widget
                                   http://marginalia.localhost:4321      read-only snapshot
```

Calibre stays on your Mac and is never modified. The website reads it, and, if you turn on iPhone sync, writes a read-only snapshot to your iCloud Drive for the app.

## Privacy

- The website listens only on your own computer (`127.0.0.1`).
- Book details for Kindle-only books send just a title and author to Apple Books or Open Library. You can turn this off.
- Translating uses Chrome's on-device translator, or DeepL if you add a key.
- iPhone sync only writes to your own iCloud Drive.

Details: [web/README.md#privacy](web/README.md#privacy).

## Checks on every pull request

`main` is protected: changes arrive through pull requests, and two GitHub Actions check each one.

- **CI** (`.github/workflows/ci.yml`), automatic:
  - every JavaScript file must parse;
  - `web/scripts/smoke-test.mjs` builds the demo library, starts the real server on it and checks what the [website README](web/README.md) promises: the library loads, books without annotations are hidden, trims can only remove text and can be undone, settings never return the DeepL key, the API refuses other hosts and non-JSON posts, files outside `public/` aren't served, live updates stream;
  - the iOS app and widget must build (on macOS, without signing).
- **Claude review** (`.github/workflows/claude-review.yml`): Claude reads the change next to the READMEs, runs the checks, and looks for bugs, regressions, behaviour that contradicts the READMEs, user-visible changes without a README update, and personal data or secrets. It posts one comment on the pull request (updated on every push) and fails the check if it finds a blocking problem.

Setup for the Claude review, once per repository: install the [Claude GitHub app](https://github.com/apps/claude) and add one repository secret, `ANTHROPIC_API_KEY` (an API key) or `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`, uses a Claude subscription). Pull requests from forks don't get secrets, so they aren't reviewed by Claude. For safety, Claude also only runs the review workflow as it is on `main`: a pull request that changes `claude-review.yml` itself (like the one that added it) isn't reviewed.

Run the smoke test yourself with `npm test` (it never touches your own data or settings).
