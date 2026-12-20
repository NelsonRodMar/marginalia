// Read-only access to a Calibre library (metadata.db) via Node's built-in SQLite.

import path from 'node:path';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

function htmlToText(html) {
  if (!html) return '';
  return html
    .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function withDb(libraryPath, fn) {
  const db = new DatabaseSync(path.join(libraryPath, 'metadata.db'), { readOnly: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

/** Load every book of the library with the metadata the viewer needs. */
export function loadBooks(libraryPath) {
  return withDb(libraryPath, (db) => {
    const rows = db
      .prepare(
        `SELECT b.id, b.title, b.path, b.has_cover, b.pubdate,
                (SELECT group_concat(a.name, char(31)) FROM books_authors_link l
                   JOIN authors a ON a.id = l.author WHERE l.book = b.id) AS authors,
                (SELECT s.name FROM books_series_link sl JOIN series s ON s.id = sl.series
                   WHERE sl.book = b.id) AS series,
                b.series_index,
                (SELECT text FROM comments c WHERE c.book = b.id) AS comments,
                (SELECT group_concat(t.name, char(31)) FROM books_tags_link tl
                   JOIN tags t ON t.id = tl.tag WHERE tl.book = b.id) AS tags,
                (SELECT p.name FROM books_publishers_link pl JOIN publishers p ON p.id = pl.publisher
                   WHERE pl.book = b.id) AS publisher
           FROM books b`
      )
      .all();
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      path: r.path,
      hasCover: !!r.has_cover,
      year: r.pubdate && !r.pubdate.startsWith('0101') ? r.pubdate.slice(0, 4) : null,
      authors: r.authors ? r.authors.split('\x1f').map((a) => a.replace(/\|/g, ',')) : [],
      series: r.series || null,
      seriesIndex: r.series ? r.series_index : null,
      description: htmlToText(r.comments),
      tags: r.tags ? r.tags.split('\x1f') : [],
      publisher: r.publisher || null,
    }));
  });
}

/** Highlights made in Calibre's own e-book viewer (annotations table). */
export function loadCalibreAnnotations(libraryPath) {
  return withDb(libraryPath, (db) => {
    let rows = [];
    try {
      rows = db
        .prepare(`SELECT id, book, annot_data FROM annotations WHERE annot_type = 'highlight'`)
        .all();
    } catch {
      return [];
    }
    const out = [];
    for (const r of rows) {
      let data;
      try {
        data = JSON.parse(r.annot_data);
      } catch {
        continue;
      }
      if (data.removed || !data.highlighted_text) continue;
      out.push({
        book: r.book,
        id: `c${r.id}`,
        source: 'calibre',
        text: data.highlighted_text,
        note: data.notes || null,
        page: null,
        locStart: null,
        locEnd: null,
        chapter: Array.isArray(data.toc_family_titles) ? data.toc_family_titles.at(-1) : null,
        date: data.timestamp ? data.timestamp.slice(0, 19) : null,
        limitReached: false,
      });
    }
    return out;
  });
}

/** Find the "My Clippings" TXT file Calibre stores in the library. */
export function findClippingsFile(libraryPath) {
  return withDb(libraryPath, (db) => {
    const row = db
      .prepare(
        `SELECT b.path, d.name FROM books b JOIN data d ON d.book = b.id
          WHERE d.format = 'TXT' AND b.title LIKE 'My Clippings%'
          ORDER BY b.last_modified DESC LIMIT 1`
      )
      .get();
    if (!row) return null;
    const file = path.join(libraryPath, row.path, `${row.name}.txt`);
    return fs.existsSync(file) ? file : null;
  });
}

export function coverPath(libraryPath, book) {
  return path.join(libraryPath, book.path, 'cover.jpg');
}
