// Marginalia — a local viewer for the annotations in your Calibre library.
// Zero dependencies: Node >= 22.13 (uses the built-in node:sqlite).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLibrary } from './lib/library.js';
import { coverPath, loadBooks } from './lib/calibre.js';
import { createConfigStore, validateLibrary, validateClippings, detect, normalizePath } from './lib/config.js';
import { createEnricher } from './lib/enrich.js';
import { createEdits } from './lib/edits.js';
import { createTitleCache, deeplTranslate } from './lib/translate.js';
import { exportSnapshot, validateExportDir, DEFAULT_EXPORT_DIR } from './lib/export.js';
import { LOCAL_NAME, LOCALHOST_NAME, publishLocalName } from './lib/localname.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
// Caches and trims. MARGINALIA_DATA_DIR points elsewhere (used by the smoke test).
const DATA = process.env.MARGINALIA_DATA_DIR ? path.resolve(process.env.MARGINALIA_DATA_DIR) : path.join(ROOT, 'data');

// MARGINALIA_CONFIG_DIR keeps config.json elsewhere (the smoke test uses a blank one).
const configStore = createConfigStore(process.env.MARGINALIA_CONFIG_DIR ? path.resolve(process.env.MARGINALIA_CONFIG_DIR) : ROOT);
let config = configStore.load();
const PORT = config.port;

// ───────── State (rebuilt whenever settings change) ─────────
let library = null; // null => first-run setup needed
let watched = [];
let lastVersion = null;
let pathCache = { version: null, map: new Map() };

const edits = createEdits({ dataDir: DATA });
const titles = createTitleCache({ dataDir: DATA });
const enricher = createEnricher({ dataDir: DATA, onChange: () => checkForChanges('metadata') });

function resolveClippings(cfg) {
  const v = validateClippings(cfg.clippingsPath, cfg.libraryPath);
  return v.ok && !v.empty ? v.path : null;
}

function startLibrary() {
  for (const f of watched) fs.unwatchFile(f);
  watched = [];
  library = null;
  lastVersion = null;
  pathCache = { version: null, map: new Map() };

  enricher.configure({ enabled: config.onlineMetadata !== false, country: config.metadataCountry || 'us' });

  const lib = validateLibrary(config.libraryPath);
  if (!lib.ok) {
    console.log(`\n  ⚙︎  Setup needed: ${config.libraryPath ? lib.message : 'no Calibre library configured yet.'}`);
    return false;
  }
  const clippingsPath = resolveClippings(config);
  library = createLibrary({ libraryPath: lib.path, clippingsPath, enricher, edits });
  const data = library.get();
  lastVersion = data.version;

  for (const f of library.watchFiles()) {
    // watchFile (polling) survives the file being replaced by Calibre.
    fs.watchFile(f, { interval: 2000 }, () => setTimeout(() => checkForChanges('sync'), 500));
    watched.push(f);
  }
  enricher.ensure(library.kindleOnlyBooks());
  scheduleExport();

  console.log(`\n  Library:   ${lib.path}`);
  console.log(`  Clippings: ${clippingsPath || '(none)'}`);
  console.log(`  ${data.stats.highlights} highlights · ${data.stats.books} books · ${data.stats.inCalibre} in Calibre\n`);
  return true;
}

// ───────── iPhone / iPad snapshot (iCloud Drive) ─────────
let lastExport = null;
let exportTimer = null;
function coverSource(book) {
  if (book.calibreId && book.hasCover) {
    const rel = calibreBookPath(book.calibreId);
    return rel ? coverPath(config.libraryPath, { path: rel }) : null;
  }
  const web = /^\/cover\/web\/([a-f0-9]{12})$/.exec(book.cover || '');
  return web ? enricher.coverFile(web[1]) : null;
}
function runExport() {
  if (!library || !config.icloudExport) return null;
  lastExport = exportSnapshot(library.get(), config.exportPath || DEFAULT_EXPORT_DIR, coverSource);
  if (lastExport.ok) console.log(`Exported ${lastExport.highlights} highlights to ${lastExport.path}`);
  else console.error(`Export failed: ${lastExport.error}`);
  return lastExport;
}
function scheduleExport() {
  if (!config.icloudExport) return;
  clearTimeout(exportTimer);
  exportTimer = setTimeout(runExport, 1500);
}

// ───────── Live updates (Server-Sent Events) ─────────
const clients = new Set();
function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) res.write(msg);
}
function checkForChanges(reason) {
  if (!library) return;
  try {
    const { version, stats } = library.get();
    if (version !== lastVersion) {
      broadcast('update', { version, stats, reason });
      console.log(`Library updated (${reason}) — ${stats.highlights} highlights in ${stats.books} books`);
      // New Kindle-only books may have appeared after a sync.
      if (reason === 'sync') enricher.ensure(library.kindleOnlyBooks());
      scheduleExport();
    }
    lastVersion = version;
  } catch (err) {
    console.error('Could not refresh library:', err.message);
  }
}

// ───────── HTTP helpers ─────────
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}
function json(res, status, obj, headers = {}) {
  send(res, status, JSON.stringify(obj), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
    ...headers,
  });
}
function sendFile(res, file, type, cache = 'no-cache') {
  fs.readFile(file, (err, data) =>
    err ? send(res, 404, 'Not found') : send(res, 200, data, { 'Content-Type': type, 'Cache-Control': cache })
  );
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) reject(new Error('Body too large'));
      else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// Only answer requests addressed to this machine (blocks DNS-rebinding), and require JSON
// for writes (a cross-site form cannot send application/json without a CORS preflight).
function isLocalHost(req) {
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  return ['localhost', '127.0.0.1', '[::1]', LOCALHOST_NAME, LOCAL_NAME].includes(host);
}

function settingsPayload() {
  const lib = validateLibrary(config.libraryPath);
  return {
    configured: !!library,
    config: {
      libraryPath: config.libraryPath || '',
      clippingsPath: config.clippingsPath || '',
      onlineMetadata: config.onlineMetadata !== false,
      metadataCountry: config.metadataCountry || 'us',
    },
    // The key itself is never sent back to the browser.
    deepl: deeplInfo(),
    export: {
      enabled: !!config.icloudExport,
      path: config.exportPath || '',
      defaultPath: DEFAULT_EXPORT_DIR,
      validation: validateExportDir(config.exportPath),
      last: lastExport,
    },
    validation: {
      library: lib,
      clippings: validateClippings(config.clippingsPath, config.libraryPath),
    },
    detected: detect(),
    metadata: enricher.status(),
    configFile: configStore.file,
  };
}

function deeplInfo() {
  const key = (config.deeplKey || '').trim();
  return key ? { configured: true, hint: `…${key.slice(-6)}`, free: key.endsWith(':fx') } : { configured: false };
}

function calibreBookPath(id) {
  const v = library.get().version;
  if (pathCache.version !== v) {
    pathCache = { version: v, map: new Map(loadBooks(config.libraryPath).map((b) => [b.id, b.path])) };
  }
  return pathCache.map.get(id);
}

// ───────── Routes ─────────
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (p.startsWith('/api/') && !isLocalHost(req)) return send(res, 403, 'Forbidden');
  if (req.method === 'POST' && !(req.headers['content-type'] || '').startsWith('application/json')) {
    return send(res, 415, 'Expected application/json');
  }

  if (p === '/api/library') {
    if (!library) return json(res, 409, { setup: true });
    const data = library.get();
    if (req.headers['if-none-match'] === `"${data.version}"`) return send(res, 304, '');
    return json(res, 200, data, { ETag: `"${data.version}"` });
  }

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 3000\n\n');
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      clients.delete(res);
    });
    return;
  }

  if (p === '/api/settings' && req.method === 'GET') return json(res, 200, settingsPayload());

  if (p === '/api/settings/validate' && req.method === 'POST') {
    const body = await readBody(req);
    return json(res, 200, {
      library: validateLibrary(body.libraryPath),
      clippings: validateClippings(body.clippingsPath, body.libraryPath),
    });
  }

  if (p === '/api/settings' && req.method === 'POST') {
    const body = await readBody(req);
    const lib = validateLibrary(body.libraryPath);
    const clip = validateClippings(body.clippingsPath, body.libraryPath);
    if (!lib.ok || !clip.ok) return json(res, 400, { library: lib, clippings: clip });
    if (body.deeplKey && !/^[A-Za-z0-9:_-]{20,100}$/.test(String(body.deeplKey).trim())) {
      return json(res, 400, { library: lib, clippings: clip, deepl: 'That doesn’t look like a DeepL API key.' });
    }
    const typedClippings = normalizePath(body.clippingsPath);
    configStore.save({
      libraryPath: lib.path,
      // Empty = let the app find the clippings file through Calibre (survives renamed folders).
      clippingsPath: typedClippings && !clip.auto ? clip.path : '',
      onlineMetadata: body.onlineMetadata !== false,
      metadataCountry: /^[a-z]{2}$/i.test(body.metadataCountry || '') ? body.metadataCountry.toLowerCase() : 'us',
      // Empty field = keep the saved key; removeDeeplKey clears it.
      deeplKey: body.removeDeeplKey
        ? ''
        : typeof body.deeplKey === 'string' && /^[A-Za-z0-9:_-]{20,100}$/.test(body.deeplKey.trim())
          ? body.deeplKey.trim()
          : config.deeplKey || '',
      icloudExport: body.icloudExport === true,
      // Empty = the default folder in iCloud Drive.
      exportPath: normalizePath(body.exportPath) === DEFAULT_EXPORT_DIR ? '' : normalizePath(body.exportPath),
    });
    config = configStore.load(); // re-applies environment overrides (CALIBRE_LIBRARY, CLIPPINGS_PATH, PORT)
    startLibrary();
    broadcast('update', { reason: 'settings' });
    return json(res, 200, settingsPayload());
  }

  if (p === '/api/metadata/refresh' && req.method === 'POST') {
    if (!library) return json(res, 409, { setup: true });
    const body = await readBody(req);
    if (body.clear) enricher.clear();
    enricher.ensure(library.kindleOnlyBooks(), { force: !!body.force });
    return json(res, 200, enricher.status());
  }

  if (p === '/api/highlights/edit' && req.method === 'POST') {
    if (!library) return json(res, 409, { setup: true });
    const body = await readBody(req);
    if (typeof body.key !== 'string' || !/^[a-f0-9]{10}$/.test(body.key)) return json(res, 400, { error: 'Bad key' });
    if (body.text != null && (typeof body.text !== 'string' || body.text.length > 20000)) {
      return json(res, 400, { error: 'Bad text' });
    }
    const found = library.findHighlight(body.key);
    if (!found) return json(res, 404, { error: 'Highlight not found' });
    if (!edits.set(body.key, body.text, found.h.original ?? found.h.text)) {
      return json(res, 400, { error: 'A trim can only remove text from the highlight' });
    }
    checkForChanges('edit');
    return json(res, 200, { highlight: library.findHighlight(body.key)?.h || null });
  }

  if (p === '/api/export' && req.method === 'POST') {
    if (!library) return json(res, 409, { setup: true });
    if (!config.icloudExport) return json(res, 400, { error: 'iPhone sync is turned off' });
    return json(res, 200, runExport());
  }

  if (p === '/api/translate' && req.method === 'GET') return json(res, 200, { deepl: deeplInfo().configured });

  if (p === '/api/translate' && req.method === 'POST') {
    if (!config.deeplKey) return json(res, 409, { error: 'No DeepL key', deepl: false });
    const body = await readBody(req);
    const texts = Array.isArray(body.texts) ? body.texts.filter((t) => typeof t === 'string') : [];
    const target = String(body.target || '');
    const source = /^[a-z]{2}$/.test(body.source || '') ? body.source : null;
    if (!texts.length || texts.join('').length > 10000 || !/^[a-z]{2}$/.test(target)) {
      return json(res, 400, { error: 'Bad request' });
    }
    try {
      return json(res, 200, { provider: 'deepl', ...(await deeplTranslate(config.deeplKey, texts, target, source)) });
    } catch (err) {
      return json(res, 502, { error: err.message });
    }
  }

  if (p === '/api/book-title' && req.method === 'POST') {
    if (!library) return json(res, 409, { setup: true });
    const body = await readBody(req);
    const lang = String(body.lang || '');
    const book = library.get().books.find((b) => b.id === body.bookId);
    if (!book || !/^[a-z]{2}$/.test(lang)) return json(res, 400, { error: 'Bad request' });
    const found = await titles.get(book, lang);
    return json(res, 200, found ? { title: found.title, source: 'wikidata', wikidata: found.wikidata } : { title: null });
  }

  if (p === '/api/metadata/status') return json(res, 200, enricher.status());

  const webCover = p.match(/^\/cover\/web\/([a-f0-9]{12})$/);
  if (webCover) {
    const f = enricher.coverFile(webCover[1]);
    return f ? sendFile(res, f, 'image/jpeg', 'max-age=86400') : send(res, 404, 'No cover');
  }

  const cover = p.match(/^\/cover\/(\d+)$/);
  if (cover) {
    if (!library) return send(res, 404, 'No cover');
    const rel = calibreBookPath(+cover[1]);
    if (!rel) return send(res, 404, 'No cover');
    return sendFile(res, coverPath(config.libraryPath, { path: rel }), 'image/jpeg', 'max-age=3600');
  }

  // Static files with SPA fallback.
  const rel = p === '/' ? 'index.html' : p.slice(1);
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden');
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    return sendFile(res, file, MIME[path.extname(file)] || 'application/octet-stream');
  }
  return sendFile(res, path.join(PUBLIC, 'index.html'), MIME['.html']);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: String(err.message || err) });
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Port ${PORT} is already in use. Is Marginalia already running? Try PORT=4322 npm start\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, '127.0.0.1', () => {
  // Also announce marginalia.local (macOS), unless turned off in config.json or for this run.
  const named = config.localName && process.env.MARGINALIA_LOCAL_NAME !== '0' ? publishLocalName(PORT) : null;
  const url = `http://${LOCALHOST_NAME}:${PORT}`;
  console.log(`\n  📚 Marginalia is running at ${url}`);
  console.log(`     (also ${named ? `${named} and ` : ''}http://localhost:${PORT})`);
  if (!startLibrary()) console.log(`     Open ${url} to finish the setup.\n`);
});
