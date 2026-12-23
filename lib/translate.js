// Translation helpers for the share window:
//  - the book's published title in another language, from Wikidata (cached in data/titles.json)
//  - optional DeepL translation of a quote, when the user has added an API key in Settings
// The browser's on-device translator is used instead when there is no DeepL key.

import fs from 'node:fs';
import path from 'node:path';
import { normTitle } from './library.js';

const UA = { 'User-Agent': 'Marginalia/1.0 (self-hosted reading app)' };
const WIKIDATA = 'https://www.wikidata.org/w/api.php';
const EDITION = 'Q3331189'; // "version, edition or translation"
const deaccent = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const STOP = new Set(['and', 'the', 'des', 'les', 'van', 'von', 'del', 'pope', 'pape', 'saint']);

function tokens(names) {
  const set = new Set();
  for (const n of names) {
    for (const t of deaccent(String(n).toLowerCase()).split(/[^a-z]+/)) if (t.length >= 3 && !STOP.has(t)) set.add(t);
  }
  return set;
}

// Wikidata throttles bursts: one request at a time, a short gap, and retry when asked to wait.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let queue = Promise.resolve();
function wd(params) {
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${WIKIDATA}?${new URLSearchParams({ format: 'json', ...params })}`, {
        headers: UA,
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 429 && attempt < 5) {
        await sleep(Math.min(10, Number(res.headers.get('retry-after')) || 2) * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`Wikidata ${res.status}`);
      await sleep(400);
      return res.json();
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

const claimIds = (item, prop) => (item?.claims?.[prop] || []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
const allNames = (item) => [
  ...Object.values(item?.labels || {}).map((l) => l.value),
  ...Object.values(item?.aliases || {}).flat().map((a) => a.value),
];

/**
 * Find the title a book was published under in `lang` (e.g. "en").
 * Matches on title AND author, prefers the work over one of its editions.
 * Returns { title, wikidata } or null.
 */
export async function lookupTitle({ title, authors }, lang) {
  const main = title.split(/:| - | – | — /)[0].trim();
  const wanted = new Set([normTitle(title), normTitle(main)]);
  const authorSet = tokens(authors);

  const search = async (q) =>
    (await wd({ action: 'query', list: 'search', srsearch: q, srlimit: '12', srnamespace: '0' })).query?.search?.map((s) => s.title) || [];
  const fetchItems = async (list) =>
    list.length ? (await wd({ action: 'wbgetentities', ids: list.slice(0, 50).join('|'), props: 'labels|aliases|claims' })).entities || {} : {};

  const pick = async (ids) => {
    if (!ids.length) return null;
    const items = await fetchItems(ids);
    const byTitle = (it) => allNames(it).some((n) => wanted.has(normTitle(n)));
    const candidates = ids.filter((id) => items[id] && byTitle(items[id]));
    if (!candidates.length) return null;

    // Follow editions to the work they belong to.
    const works = [...new Set(candidates.flatMap((id) => claimIds(items[id], 'P629')))].filter((id) => !items[id]);
    Object.assign(items, await fetchItems(works));

    // Author names, to check the match.
    const authorIds = [...new Set(candidates.flatMap((id) => [items[id], items[claimIds(items[id], 'P629')[0]]]).flatMap((it) => claimIds(it, 'P50')))];
    const people = await fetchItems(authorIds);
    const byAuthor = (it) => {
      if (!authorSet.size) return true;
      for (const id of claimIds(it, 'P50')) for (const t of tokens(allNames(people[id]))) if (authorSet.has(t)) return true;
      return false;
    };

    let best = null;
    let bestScore = 0;
    for (const id of candidates) {
      let it = items[id];
      let score = 2;
      if (claimIds(it, 'P31').includes(EDITION)) {
        const work = items[claimIds(it, 'P629')[0]];
        if (work) it = work;
        else score = 1;
      }
      if (!byAuthor(it) && !byAuthor(items[id])) continue;
      if (score > bestScore) {
        best = it;
        bestScore = score;
      }
    }
    return best;
  };

  let best = await pick(await search(main));
  if (!best && authors.length) best = await pick(await search(`${main} ${authors[0]}`));
  const label = best?.labels?.[lang]?.value;
  return label ? { title: label, wikidata: best.id } : null;
}

/** Wikidata title lookups, cached per book and language. */
export function createTitleCache({ dataDir }) {
  const file = path.join(dataDir, 'titles.json');
  let cache = {};
  try {
    cache = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    cache = {};
  }
  const save = () => {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(cache, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };
  return {
    async get(book, lang) {
      const key = `${book.id}|${lang}`;
      const hit = cache[key];
      // Cached misses are retried after a week (Wikidata keeps growing).
      if (hit && (hit.title || Date.now() - hit.at < 7 * 864e5)) return hit.title ? hit : null;
      const found = await lookupTitle(book, lang).catch(() => undefined);
      if (found === undefined) return null; // network error: don't cache
      cache[key] = { ...(found || {}), at: Date.now() };
      save();
      return found;
    },
  };
}

// ───────── DeepL ─────────
const DEEPL_LANG = { en: 'EN-GB', pt: 'PT-PT' }; // DeepL wants a variant for these targets

export function deeplEndpoint(key) {
  if (process.env.DEEPL_API_URL) return process.env.DEEPL_API_URL; // for tests
  return key.trim().endsWith(':fx') ? 'https://api-free.deepl.com/v2/translate' : 'https://api.deepl.com/v2/translate';
}

/** Translate several texts with DeepL. Returns { texts, detected }. */
export async function deeplTranslate(key, texts, target, source = null) {
  const res = await fetch(deeplEndpoint(key), {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${key.trim()}`, 'Content-Type': 'application/json', ...UA },
    body: JSON.stringify({
      text: texts,
      target_lang: DEEPL_LANG[target] || target.toUpperCase(),
      ...(source ? { source_lang: source.toUpperCase() } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 403) throw new Error('DeepL rejected the API key — check it in Settings');
  if (res.status === 456) throw new Error('DeepL monthly quota reached');
  if (!res.ok) throw new Error(`DeepL error ${res.status}`);
  const data = await res.json();
  return {
    texts: data.translations.map((t) => t.text),
    detected: data.translations[0]?.detected_source_language?.toLowerCase() || source,
  };
}
