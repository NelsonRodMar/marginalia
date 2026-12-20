// Parser for Kindle "My Clippings.txt" files.
// Handles French and English headers (and a few other languages loosely),
// mixed CR / LF / CRLF line endings, the UTF-8 BOM, highlight de-duplication
// (Kindle appends a new clipping every time a highlight is extended) and
// attaching notes to the highlight they belong to.

import fs from 'node:fs';

const SEPARATOR = '==========';

const MONTHS = {
  // French
  janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6,
  juillet: 7, août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11,
  décembre: 12, decembre: 12,
  // English
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  // Spanish / Portuguese / German / Italian (best effort)
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  januar: 1, februar: 2, märz: 3, juni: 6, juli: 7, oktober: 10, dezember: 12,
  gennaio: 1, febbraio: 2, aprile: 4, maggio: 5, giugno: 6, luglio: 7,
  settembre: 9, ottobre: 10, dicembre: 12,
};

const LIMIT_PATTERNS = [
  /limite de coupures/i,
  /clipping limit/i,
  /límite de recortes/i,
];

function pad(n) {
  return String(n).padStart(2, '0');
}

export function parseDate(segment) {
  if (!segment) return null;
  const s = segment.toLowerCase();

  // "6 décembre 2019 21:47:13" (fr / es / de / it — day first)
  let m = s.match(/(\d{1,2})\.?\s+(?:de\s+)?([a-zà-ÿ]+)\.?\s+(?:de\s+)?(\d{4})\D+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (m && MONTHS[m[2]]) {
    let h = +m[4];
    if (m[7] === 'pm' && h < 12) h += 12;
    if (m[7] === 'am' && h === 12) h = 0;
    return `${m[3]}-${pad(MONTHS[m[2]])}-${pad(m[1])}T${pad(h)}:${m[5]}:${m[6] || '00'}`;
  }

  // "December 6, 2019 9:47:13 PM" (en — month first)
  m = s.match(/([a-z]+)\s+(\d{1,2}),?\s+(\d{4})\D+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (m && MONTHS[m[1]]) {
    let h = +m[4];
    if (m[7] === 'pm' && h < 12) h += 12;
    if (m[7] === 'am' && h === 12) h = 0;
    return `${m[3]}-${pad(MONTHS[m[1]])}-${pad(m[2])}T${pad(h)}:${m[5]}:${m[6] || '00'}`;
  }
  return null;
}

function parseType(header) {
  const h = header.toLowerCase();
  if (/(surlignement|highlight|subrayado|markierung|evidenziazione|destaque)/.test(h)) return 'highlight';
  if (/(signet|bookmark|marcador|lesezeichen|segnalibro)/.test(h)) return 'bookmark';
  if (/(note|notiz|nota)/.test(h)) return 'note';
  return 'unknown';
}

/** Split "Title (Publisher) (French Edition) (Last, First)" into title + author. */
export function splitTitleLine(line) {
  const raw = line.replace(/^﻿/, '').trim();
  const m = raw.match(/^(.*)\(([^()]*)\)\s*$/);
  let title = raw;
  let author = '';
  if (m && m[1].trim()) {
    title = m[1].trim();
    author = m[2].trim();
  }
  return { raw, title, author };
}

function parseHeader(header) {
  const segments = header.replace(/^-\s*/, '').split('|').map((s) => s.trim());
  const type = parseType(segments[0]);
  let page = null;
  let locStart = null;
  let locEnd = null;
  let date = null;

  for (const seg of segments) {
    const p = seg.match(/(?:page|página|seite|pagina)\s+([\w\-ivxlc]+)/i);
    if (p && page === null) page = p[1];
    const l = seg.match(/(?:emplacement|location|posición|position|posizione|posição)\s+(\d+)(?:\s*-\s*(\d+))?/i);
    if (l && locStart === null) {
      locStart = +l[1];
      locEnd = l[2] ? +l[2] : +l[1];
      // Kindle sometimes abbreviates the end, e.g. "1205-08" means 1205-1208.
      if (locEnd < locStart && l[2]) {
        const s = String(locStart);
        locEnd = +(s.slice(0, s.length - l[2].length) + l[2]);
      }
    }
  }
  date = parseDate(segments[segments.length - 1]);
  return { type, page, locStart, locEnd, date };
}

function normText(t) {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function overlaps(a, b) {
  if (a.locStart == null || b.locStart == null) return false;
  return a.locStart <= b.locEnd + 1 && b.locStart <= a.locEnd + 1;
}

/**
 * Parse a clippings file into a flat list of entries.
 * Each entry: { titleLine, title, author, type, page, locStart, locEnd, date, text, index }
 */
export function parseClippings(content) {
  const text = content.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const blocks = text.split(SEPARATOR);
  const entries = [];
  let index = 0;

  for (const block of blocks) {
    const lines = block.replace(/^\n+/, '').split('\n');
    if (lines.length < 2 || !lines[0].trim()) continue;
    const { raw, title, author } = splitTitleLine(lines[0]);
    const headerLine = lines[1].trim();
    if (!headerLine.startsWith('-')) continue;
    const header = parseHeader(headerLine);
    const body = lines.slice(2).join('\n').trim();
    const limitReached = LIMIT_PATTERNS.some((r) => r.test(body)) && body.length < 120;
    entries.push({
      titleLine: raw,
      title,
      author,
      ...header,
      text: body,
      limitReached,
      index: index++,
    });
  }
  return entries;
}

/**
 * Turn raw entries for ONE book into clean highlights:
 *  - drops bookmarks and empty highlights
 *  - collapses extended / duplicated highlights (keeps the latest, longest version)
 *  - attaches notes to their highlight
 */
export function cleanBookEntries(entries) {
  const highlights = [];
  const notes = [];

  for (const e of entries) {
    if (e.type === 'note' && e.text) notes.push(e);
    else if (e.type === 'highlight' && (e.text || e.limitReached)) highlights.push(e);
  }

  // Oldest first so later versions replace earlier ones.
  highlights.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.index - b.index);

  const kept = [];
  for (const h of highlights) {
    const n = normText(h.text);
    let replaced = false;
    for (let i = 0; i < kept.length; i++) {
      const k = kept[i];
      const kn = normText(k.text);
      const sameText = n === kn;
      const contains = n && kn && (n.includes(kn) || kn.includes(n));
      if (sameText || (contains && (overlaps(h, k) || h.locStart == null))) {
        // Keep the longer one; when equal keep the newest.
        if (n.length >= kn.length) kept[i] = h;
        replaced = true;
        break;
      }
    }
    if (!replaced) kept.push(h);
  }

  const result = kept.map((h) => ({
    id: `k${h.index}`,
    source: 'kindle',
    text: h.text,
    page: h.page,
    locStart: h.locStart,
    locEnd: h.locEnd,
    date: h.date,
    limitReached: h.limitReached,
    note: null,
  }));

  const orphanNotes = [];
  for (const note of notes) {
    // A Kindle note sits at the last location of the highlight it annotates.
    const target = result
      .filter((h) => h.locStart != null && note.locStart >= h.locStart && note.locStart <= h.locEnd + 1)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    if (target) {
      target.note = target.note ? `${target.note}\n\n${note.text}` : note.text;
    } else {
      orphanNotes.push(note);
    }
  }
  for (const note of orphanNotes) {
    result.push({
      id: `k${note.index}`,
      source: 'kindle',
      text: '',
      page: note.page,
      locStart: note.locStart,
      locEnd: note.locEnd,
      date: note.date,
      limitReached: false,
      note: note.text,
    });
  }
  return result;
}

export function readClippingsFile(path) {
  return parseClippings(fs.readFileSync(path, 'utf8'));
}
