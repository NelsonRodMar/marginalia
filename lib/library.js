// Builds the viewer's data model: books (with at least one annotation) + their highlights.

import fs from 'node:fs';
import crypto from 'node:crypto';
import { readClippingsFile, cleanBookEntries } from './clippings.js';
import { loadBooks, loadCalibreAnnotations } from './calibre.js';
import { isTrimOf } from './edits.js';

const deaccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function normTitle(s) {
  return deaccent(String(s).toLowerCase())
    .replace(/\([^()]*\)/g, ' ').replace(/\([^()]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function mainTitle(s) {
  return normTitle(String(s).split(/:| - | – | — /)[0]);
}

const STOP = new Set(['and', 'the', 'des', 'les', 'van', 'von', 'del', 'collectif']);
function authorTokens(names) {
  const set = new Set();
  for (const n of names) {
    for (const t of deaccent(n.toLowerCase()).split(/[^a-z]+/)) {
      if (t.length >= 3 && !STOP.has(t)) set.add(t);
    }
  }
  return set;
}

/** "Orwell, George" -> "George Orwell"; "GENDROT, Valentin" -> "Valentin Gendrot". */
export function prettyAuthor(name) {
  let n = name.trim();
  if (/^[^,]+,[^,]+$/.test(n)) {
    const [last, first] = n.split(',').map((s) => s.trim());
    n = `${first} ${last}`;
  }
  return n
    .split(/\s+/)
    // Title-case ALL-CAPS surnames, but keep Roman numerals ("Léon XIV", "Jean XXIII").
    .map((w, i) => (w.length > 1 && w === w.toUpperCase() && /[A-ZÀ-Þ]/.test(w) && !(i > 0 && /^X{0,3}(IX|IV|V?I{0,3})$/.test(w))
      ? w[0] + w.slice(1).toLowerCase()
      : w))
    .join(' ');
}

function splitAuthors(s) {
  if (!s) return [];
  return s.split(/;|&| and | et /).map((a) => prettyAuthor(a)).filter(Boolean);
}

function cleanTitle(t) {
  let out = t;
  // Strip innermost parentheses repeatedly to handle nesting like "(Documents (H.C))".
  while (/\([^()]*\)/.test(out)) out = out.replace(/\s*\([^()]*\)/g, '');
  return out.replace(/\s+/g, ' ').trim() || t;
}

function matchBook(title, authors, books, index) {
  const nt = normTitle(title);
  const mt = mainTitle(title);
  const at = authorTokens(authors);
  const authorOverlap = (b) => {
    if (!at.size) return false;
    for (const t of authorTokens(b.authors)) if (at.has(t)) return true;
    return false;
  };

  let best = null;
  let bestScore = 0;
  const consider = (b, score) => {
    if (score > bestScore) {
      best = b;
      bestScore = score;
    }
  };

  for (const b of index.byTitle.get(nt) || []) consider(b, authorOverlap(b) ? 100 : 60);
  if (bestScore >= 100) return best;

  for (const b of books) {
    if (!authorOverlap(b)) continue;
    const bt = b._norm;
    const bm = b._main;
    if (bm === mt && mt.length >= 3) consider(b, 90);
    else if (bt.startsWith(nt + ' ') || nt.startsWith(bt + ' ')) consider(b, 80);
  }
  return best;
}

function hashId(s) {
  return crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
}

function computeVersion(files) {
  return files
    .map((f) => {
      try {
        const st = fs.statSync(f);
        return `${st.mtimeMs}:${st.size}`;
      } catch {
        return 'missing';
      }
    })
    .join('|');
}

export function createLibrary({ libraryPath, clippingsPath, enricher = null, edits = null }) {
  let cache = null;
  let kindleOnly = [];

  function build() {
    const books = loadBooks(libraryPath);
    for (const b of books) {
      b._norm = normTitle(b.title);
      b._main = mainTitle(b.title);
    }
    const index = { byTitle: new Map() };
    for (const b of books) {
      if (!index.byTitle.has(b._norm)) index.byTitle.set(b._norm, []);
      index.byTitle.get(b._norm).push(b);
    }
    const byId = new Map(books.map((b) => [b.id, b]));

    // --- Kindle clippings, grouped per title line ---
    const entries = clippingsPath && fs.existsSync(clippingsPath) ? readClippingsFile(clippingsPath) : [];
    const groups = new Map();
    for (const e of entries) {
      if (!groups.has(e.titleLine)) groups.set(e.titleLine, []);
      groups.get(e.titleLine).push(e);
    }

    // Merge groups that resolve to the same book (same Calibre book, or same clean title).
    const out = new Map();
    const ensure = (key, init) => {
      if (!out.has(key)) out.set(key, { ...init(), highlights: [], _raw: [] });
      return out.get(key);
    };

    for (const [, list] of groups) {
      const { title, author } = list[0];
      const authors = splitAuthors(author);
      const clean = cleanTitle(title);
      const match = matchBook(clean, authors, books, index);
      const key = match ? `cal:${match.id}` : `k:${normTitle(clean)}|${[...authorTokens(authors)].sort().join(',')}`;
      const book = ensure(key, () =>
        match
          ? calibreBookView(match)
          : {
              id: hashId(key),
              calibreId: null,
              title: clean,
              authors,
              hasCover: false,
              year: null,
              series: null,
              seriesIndex: null,
              description: '',
              tags: [],
              publisher: null,
              lookupKey: key,
            }
      );
      book._raw.push(...list);
    }

    for (const book of out.values()) {
      book.highlights = cleanBookEntries(book._raw);
      delete book._raw;
    }

    // --- Highlights made in Calibre's viewer ---
    for (const a of loadCalibreAnnotations(libraryPath)) {
      const b = byId.get(a.book);
      if (!b) continue;
      const book = ensure(`cal:${b.id}`, () => calibreBookView(b));
      delete a.book;
      book.highlights.push(a);
      delete book._raw;
    }

    // --- Finalise: only books with annotations ---
    const result = [];
    for (const book of out.values()) {
      if (!book.highlights.length) continue;
      for (const h of book.highlights) {
        if (!h.text) continue;
        // Stable across re-syncs: based on the book and the original text, not the clipping index.
        h.key = hashId(`${book.id}|${h.source}|${h.text}`);
        const edit = edits?.get(h.key);
        if (edit && edit.text !== h.text && isTrimOf(edit.text, h.text)) {
          h.original = h.text;
          h.text = edit.text;
        }
      }
      book.highlights.sort(
        (a, b) =>
          (a.locStart ?? Infinity) - (b.locStart ?? Infinity) || (a.date || '').localeCompare(b.date || '')
      );
      const dates = book.highlights.map((h) => h.date).filter(Boolean).sort();
      book.firstDate = dates[0] || null;
      book.lastDate = dates.at(-1) || null;
      book.count = book.highlights.length;
      result.push(book);
    }
    result.sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || ''));

    // --- Covers, plus online metadata for books that are not in Calibre ---
    kindleOnly = [];
    for (const book of result) {
      if (book.calibreId) {
        book.cover = book.hasCover ? `/cover/${book.calibreId}` : null;
        continue;
      }
      kindleOnly.push({ key: book.lookupKey, title: book.title, authors: book.authors });
      const meta = enricher?.get(book.lookupKey);
      delete book.lookupKey;
      book.cover = null;
      if (!meta) continue;
      if (meta.cover) book.cover = `/cover/web/${meta.cover}`;
      book.description = meta.description || '';
      book.year = meta.year || null;
      book.publisher = meta.publisher || null;
      book.tags = meta.genres || [];
      book.online = { source: meta.source, url: meta.url };
    }

    const authorsSet = new Set(result.flatMap((b) => b.authors));
    const allDates = result.flatMap((b) => b.highlights.map((h) => h.date)).filter(Boolean).sort();
    return {
      generatedAt: new Date().toISOString(),
      clippingsPath,
      stats: {
        books: result.length,
        highlights: result.reduce((n, b) => n + b.count, 0),
        notes: result.reduce((n, b) => n + b.highlights.filter((h) => h.note).length, 0),
        authors: authorsSet.size,
        inCalibre: result.filter((b) => b.calibreId).length,
        firstDate: allDates[0] || null,
        lastDate: allDates.at(-1) || null,
      },
      books: result,
    };
  }

  function calibreBookView(b) {
    return {
      id: String(b.id),
      calibreId: b.id,
      title: b.title,
      authors: b.authors.map(prettyAuthor),
      hasCover: b.hasCover,
      year: b.year,
      series: b.series,
      seriesIndex: b.seriesIndex,
      description: b.description,
      tags: b.tags,
      publisher: b.publisher,
    };
  }

  return {
    get() {
      const version =
        computeVersion([clippingsPath, `${libraryPath}/metadata.db`]) + `|${enricher ? enricher.version : ''}|${edits ? edits.version : ''}`;
      if (!cache || cache.version !== version) {
        const data = build();
        data.version = hashId(version);
        cache = { version, data };
      }
      return cache.data;
    },
    /** Annotated books that are not in Calibre (candidates for online metadata). */
    kindleOnlyBooks() {
      this.get();
      return kindleOnly;
    },
    /** Find a highlight by its stable key. */
    findHighlight(key) {
      for (const book of this.get().books) {
        const h = book.highlights.find((x) => x.key === key);
        if (h) return { h, book };
      }
      return null;
    },
    watchFiles() {
      return [clippingsPath, `${libraryPath}/metadata.db`].filter(Boolean);
    },
  };
}
