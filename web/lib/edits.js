// Local edits to highlights (e.g. trimming a passage that was captured too long).
// Stored in data/edits.json, keyed by a hash of the book + the ORIGINAL highlight text,
// so an edit survives re-syncs and never touches the Kindle file or Calibre's database.

import fs from 'node:fs';
import path from 'node:path';

const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

/** True when `text` only removes words from `original` (an unbroken piece of it). */
export function isTrimOf(text, original) {
  const t = norm(text);
  return !!t && norm(original).includes(t);
}

export function createEdits({ dataDir }) {
  const file = path.join(dataDir, 'edits.json');
  let edits = {};
  let version = 0;

  try {
    edits = JSON.parse(fs.readFileSync(file, 'utf8')).highlights || {};
  } catch {
    edits = {};
  }

  function save() {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, highlights: edits }, null, 2));
    fs.renameSync(tmp, file);
    version++;
  }

  return {
    file,
    get version() {
      return version;
    },
    get(key) {
      return edits[key] || null;
    },
    /**
     * Set the text shown for a highlight; null (or the original text) removes the edit.
     * Only trims are allowed: the text must be an unbroken piece of the original.
     * Returns false (and changes nothing) otherwise.
     */
    set(key, text, original) {
      const clean = typeof text === 'string' ? text.trim() : '';
      if (clean && !isTrimOf(clean, original)) return false;
      if (!clean || norm(clean) === norm(original)) delete edits[key];
      else edits[key] = { text: clean, updatedAt: new Date().toISOString() };
      save();
      return true;
    },
  };
}
