// Export a read-only snapshot of the library to a folder (by default in iCloud Drive), for the
// Marginalia iPhone/iPad app and its widget. Calibre itself stays on this Mac: only this snapshot
// is synced by iCloud.
//
//   <folder>/library.json      books + highlights (trims applied), format documented in ios/README.md
//   <folder>/covers/<id>.jpg   one cover per book that has one

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const FORMAT = 1;
export const ICLOUD_DRIVE = path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs');
export const DEFAULT_EXPORT_DIR = path.join(ICLOUD_DRIVE, 'Marginalia');

const coverName = (bookId) => `${crypto.createHash('sha1').update(String(bookId)).digest('hex').slice(0, 12)}.jpg`;

function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function sameFile(a, b) {
  try {
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    return sa.size === sb.size && Math.abs(sa.mtimeMs - sb.mtimeMs) < 2000;
  } catch {
    return false;
  }
}

/** Is `dir` usable as an export folder? */
export function validateExportDir(dir) {
  const target = dir || DEFAULT_EXPORT_DIR;
  const parent = path.dirname(target);
  if (target.startsWith(ICLOUD_DRIVE) && !fs.existsSync(ICLOUD_DRIVE)) {
    return { ok: false, path: target, message: 'iCloud Drive is not turned on for this Mac (System Settings → Apple Account → iCloud → iCloud Drive).' };
  }
  if (!fs.existsSync(parent)) return { ok: false, path: target, message: `The folder ${parent} does not exist.` };
  return { ok: true, path: target, message: target.startsWith(ICLOUD_DRIVE) ? 'Will sync through iCloud Drive.' : 'Folder OK.' };
}

/**
 * Write the snapshot. `coverSource(book)` returns the local path of a book's cover, or null.
 * Returns { ok, path, books, highlights, at } or { ok:false, error }.
 */
export function exportSnapshot(data, dir, coverSource) {
  const target = dir || DEFAULT_EXPORT_DIR;
  try {
    const coversDir = path.join(target, 'covers');
    fs.mkdirSync(coversDir, { recursive: true });

    const keep = new Set();
    const books = [];
    for (const b of data.books) {
      const highlights = b.highlights
        .filter((h) => h.text && !h.limitReached)
        .map((h) => ({
          id: h.key || h.id,
          text: h.text,
          note: h.note || null,
          page: h.page != null && h.page !== '' ? String(h.page) : null,
          location: h.locStart ?? null,
          chapter: h.chapter || null,
          date: h.date || null,
          trimmed: !!h.original,
        }));
      if (!highlights.length) continue;

      let cover = null;
      const src = coverSource(b);
      if (src && fs.existsSync(src)) {
        const name = coverName(b.id);
        const dest = path.join(coversDir, name);
        if (!sameFile(src, dest)) {
          fs.copyFileSync(src, dest);
          const st = fs.statSync(src);
          fs.utimesSync(dest, st.atime, st.mtime);
        }
        keep.add(name);
        cover = `covers/${name}`;
      }
      books.push({
        id: String(b.id),
        title: b.title,
        authors: b.authors,
        year: Number.parseInt(b.year, 10) || null,
        cover,
        highlights,
      });
    }

    // Remove covers of books that are gone.
    try {
      for (const f of fs.readdirSync(coversDir)) if (f.endsWith('.jpg') && !keep.has(f)) fs.rmSync(path.join(coversDir, f), { force: true });
    } catch {
      /* listing can be refused by macOS privacy settings; stale covers are harmless */
    }

    const snapshot = {
      format: FORMAT,
      app: 'Marginalia',
      generatedAt: new Date().toISOString(),
      stats: {
        books: books.length,
        highlights: books.reduce((n, b) => n + b.highlights.length, 0),
      },
      books,
    };
    writeAtomic(path.join(target, 'library.json'), JSON.stringify(snapshot));
    return { ok: true, path: target, books: snapshot.stats.books, highlights: snapshot.stats.highlights, at: snapshot.generatedAt };
  } catch (err) {
    return { ok: false, path: target, error: err.code === 'EPERM' ? `macOS blocked writing to ${target}` : err.message };
  }
}
