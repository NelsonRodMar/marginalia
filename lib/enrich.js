// Online metadata for annotated books that are not in the Calibre library.
// Sources: Apple Books (iTunes Search API) first, then Open Library. Neither needs an API key.
// Only the book's title and author are sent. Results and covers are cached in ./data,
// so each book is looked up once (misses are retried after a while).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RETRY_MISSING_MS = 14 * 24 * 3600 * 1000;
const USER_AGENT = 'Marginalia/1.0 (personal reading-notes viewer)';

const deaccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = (s) =>
  deaccent(String(s).toLowerCase())
    .replace(/\([^()]*\)/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);
const mainPart = (s) => String(s).split(/\s[:–—-]\s|:\s/)[0];

function jaccard(a, b) {
  const A = new Set(a);
  const B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** How well a candidate (title, authors) matches the book we are looking for. 0..1 */
export function matchScore(want, cand) {
  const wt = words(want.title);
  const ct = words(cand.title);
  const full = jaccard(wt, ct);
  const main = jaccard(words(mainPart(want.title)), words(mainPart(cand.title)));
  // Containment helps with subtitles: "Paul Watson : Sea Shepherd…" vs "Paul Watson".
  const ctSet = new Set(ct);
  const contained = ct.length >= 1 && wt.slice(0, ct.length).every((w) => ctSet.has(w)) ? 0.85 : 0;
  // The full title breaks ties, so "Ravage" beats "Ravage - Tome 03" (a comic adaptation).
  let titleScore = Math.max(full, main, contained) * 0.85 + full * 0.15;
  const volume = /\b(tome|vol|volume|t\d+|bd|manga|graphic)\b/;
  if (volume.test(ct.join(' ')) && !volume.test(wt.join(' '))) titleScore -= 0.2;

  const wa = new Set(words(want.authors.join(' ')).filter((w) => w.length > 2 && w !== 'collectif'));
  const ca = words((cand.authors || []).join(' '));
  const authorOk = wa.size === 0 ? null : ca.some((w) => wa.has(w));

  if (authorOk === false) return 0;
  if (authorOk === null) return titleScore >= 0.95 ? titleScore * 0.9 : 0; // unknown author: exact title only
  return titleScore;
}

function stripHtml(s) {
  return String(s || '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function getJSON(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

async function searchAppleBooks(want, country) {
  const results = [];
  for (const c of [...new Set([country, 'us'])]) {
    const params = new URLSearchParams({
      term: `${mainPart(want.title)} ${want.authors.join(' ')}`.slice(0, 200),
      media: 'ebook',
      entity: 'ebook',
      limit: '8',
      country: c,
    });
    const data = await getJSON(`https://itunes.apple.com/search?${params}`);
    for (const r of data.results || []) {
      results.push({
        source: 'Apple Books',
        title: r.trackName,
        authors: String(r.artistName || '').split(/\s*(?:,|&| et | and )\s*/),
        description: stripHtml(r.description),
        year: r.releaseDate ? r.releaseDate.slice(0, 4) : null,
        genres: (r.genres || []).filter((g) => !/^(livres|books)$/i.test(g)),
        coverUrl: r.artworkUrl100 ? r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/800x1200bb.') : null,
        url: r.trackViewUrl ? r.trackViewUrl.split('?')[0] : null,
      });
    }
    if (results.some((r) => matchScore(want, r) >= 0.6)) break;
  }
  return results;
}

async function searchOpenLibrary(want) {
  const params = new URLSearchParams({
    title: mainPart(want.title),
    limit: '5',
    fields: 'key,title,author_name,cover_i,first_publish_year,subject,publisher',
  });
  if (want.authors.length) params.set('author', want.authors[0]);
  const data = await getJSON(`https://openlibrary.org/search.json?${params}`);
  return (data.docs || []).map((d) => ({
    source: 'Open Library',
    key: d.key,
    title: d.title,
    authors: d.author_name || [],
    description: '',
    year: d.first_publish_year ? String(d.first_publish_year) : null,
    genres: (d.subject || []).slice(0, 3),
    publisher: d.publisher?.[0] || null,
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
    url: d.key ? `https://openlibrary.org${d.key}` : null,
  }));
}

async function openLibraryDescription(key) {
  try {
    const w = await getJSON(`https://openlibrary.org${key}.json`);
    const d = typeof w.description === 'string' ? w.description : w.description?.value;
    return d ? stripHtml(d) : '';
  } catch {
    return '';
  }
}

export function createEnricher({ dataDir, onChange }) {
  const coversDir = path.join(dataDir, 'covers');
  const cacheFile = path.join(dataDir, 'online-metadata.json');
  fs.mkdirSync(coversDir, { recursive: true });

  let cache = {};
  try {
    cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  } catch {}
  let version = 0;
  let running = null;
  let settings = { enabled: true, country: 'fr' };
  const status = { running: false, done: 0, total: 0, lastError: null };

  const save = () => fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
  const coverId = (key) => crypto.createHash('sha1').update(key).digest('hex').slice(0, 12);

  async function downloadCover(url, key) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`cover ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    // Open Library serves a tiny 1×1 placeholder when no cover exists.
    if (buf.length < 2000) return null;
    const id = coverId(key);
    fs.writeFileSync(path.join(coversDir, `${id}.jpg`), buf);
    return id;
  }

  async function lookup(want) {
    let best = null;
    let bestScore = 0;
    const consider = (list) => {
      for (const c of list) {
        const s = matchScore(want, c) + (c.coverUrl ? 0.01 : 0);
        if (s > bestScore) {
          best = c;
          bestScore = s;
        }
      }
    };
    try {
      consider(await searchAppleBooks(want, settings.country));
    } catch (err) {
      status.lastError = `Apple Books: ${err.message}`;
    }
    if (bestScore < 0.6) {
      try {
        consider(await searchOpenLibrary(want));
      } catch (err) {
        status.lastError = `Open Library: ${err.message}`;
      }
    }
    if (!best || bestScore < 0.6) return null;
    if (best.source === 'Open Library' && best.key) best.description = await openLibraryDescription(best.key);
    return best;
  }

  async function run(books, { force = false } = {}) {
    const todo = books.filter((b) => {
      const c = cache[b.key];
      if (force || !c) return true;
      return c.status === 'missing' && Date.now() - c.fetchedAt > RETRY_MISSING_MS;
    });
    if (!todo.length) return;
    status.running = true;
    status.total = todo.length;
    status.done = 0;
    status.lastError = null;
    console.log(`Looking up ${todo.length} book(s) online…`);

    for (const b of todo) {
      try {
        const found = await lookup(b);
        if (found) {
          let cover = null;
          if (found.coverUrl) {
            try {
              cover = await downloadCover(found.coverUrl, b.key);
            } catch {}
          }
          cache[b.key] = {
            status: 'found',
            fetchedAt: Date.now(),
            source: found.source,
            matchedTitle: found.title,
            matchedAuthors: found.authors,
            description: found.description || '',
            year: found.year,
            genres: found.genres || [],
            publisher: found.publisher || null,
            url: found.url,
            cover,
          };
        } else {
          cache[b.key] = { status: 'missing', fetchedAt: Date.now() };
        }
      } catch (err) {
        status.lastError = err.message;
      }
      status.done++;
      save();
      version++;
      await new Promise((r) => setTimeout(r, 350)); // be gentle with free APIs
    }
    status.running = false;
    const found = todo.filter((b) => cache[b.key]?.status === 'found').length;
    console.log(`Online metadata: ${found}/${todo.length} found.`);
    onChange?.();
  }

  return {
    configure(s) {
      settings = { ...settings, ...s };
    },
    get version() {
      return `${version}:${settings.enabled ? 1 : 0}`;
    },
    status: () => ({ ...status, enabled: settings.enabled, cached: Object.keys(cache).length }),
    /** Cached metadata for a book key, or null. */
    get(key) {
      if (!settings.enabled) return null;
      const c = cache[key];
      return c && c.status === 'found' ? c : null;
    },
    coverFile(id) {
      if (!/^[a-f0-9]{12}$/.test(id)) return null;
      const f = path.join(coversDir, `${id}.jpg`);
      return fs.existsSync(f) ? f : null;
    },
    /** Look up any book not yet in the cache (runs in the background, one batch at a time). */
    ensure(books, opts) {
      if (!settings.enabled || running) return running;
      running = run(books, opts).finally(() => (running = null));
      return running;
    },
    clear() {
      cache = {};
      save();
      for (const f of fs.readdirSync(coversDir)) fs.rmSync(path.join(coversDir, f));
      version++;
    },
  };
}
