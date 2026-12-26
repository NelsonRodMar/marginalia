#!/usr/bin/env node
// End-to-end smoke test: builds the demo library, starts the real server on it and checks
// what the README promises (library, trims, settings, local-only API, live updates, covers).
// Uses its own temporary data and config folders, so it never touches yours.
//
//   node web/scripts/smoke-test.mjs    (or `npm test`; exit code 0 = everything passed)

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marginalia-smoke-'));
const lib = path.join(tmp, 'library');
const PORT = 4300 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;

let failures = 0;
const ok = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => { failures++; console.log(`  ✕ ${msg}`); };
const check = (cond, msg) => (cond ? ok(msg) : fail(msg));

execFileSync(process.execPath, [path.join(ROOT, 'scripts/demo-library.mjs'), lib], { stdio: 'ignore' });

const server = spawn(process.execPath, ['--no-warnings', path.join(ROOT, 'server.js')], {
  env: {
    ...process.env,
    CALIBRE_LIBRARY: lib,
    CLIPPINGS_PATH: path.join(lib, 'My Clippings.txt'),
    PORT: String(PORT),
    MARGINALIA_DATA_DIR: path.join(tmp, 'data'),
    MARGINALIA_CONFIG_DIR: tmp,
    MARGINALIA_LOCAL_NAME: '0', // don't announce marginalia.local from a test run
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

const get = (p, headers = {}) => fetch(BASE + p, { headers });
// fetch() normalizes "../" away and won't send a custom Host header; node:http sends them as is.
const raw = (p, headers = {}) =>
  new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: PORT, path: p, headers }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
const post = (p, body, type = 'application/json') =>
  fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) });

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try { if ((await get('/')).ok) return true; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

try {
  console.log('Server');
  check(await waitForServer(), `starts on the demo library (port ${PORT})`);

  console.log('Pages');
  const home = await get('/');
  check(home.ok && (await home.text()).includes('Marginalia'), 'GET / serves the app');
  for (const f of ['/app.js', '/styles.css', '/share.js', '/trim.js', '/translate.js']) {
    check((await get(f)).ok, `GET ${f}`);
  }
  for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%2fconfig.example.json']) {
    const r = await raw(p);
    check(!r.body.includes('createServer') && !r.body.includes('libraryPath'), `${p} does not leak files outside public/`);
  }

  console.log('Library');
  const res = await get('/api/library');
  check(res.status === 200, 'GET /api/library → 200');
  const data = await res.json();
  const books = data.books || [];
  check(books.length > 0, `${books.length} annotated books`);
  check(books.every((b) => b.highlights?.length > 0), 'books without annotations are hidden');
  check(data.stats?.highlights === books.reduce((n, b) => n + b.highlights.length, 0), 'stats count every highlight');
  check(books.some((b) => /Alice/.test(b.title)), 'Kindle clippings are included (Alice)');
  check(books.some((b) => b.calibreId), 'Calibre books are included');
  const etag = res.headers.get('etag');
  check(etag && (await get('/api/library', { 'If-None-Match': etag })).status === 304, 'ETag → 304 when unchanged');

  console.log('Local-only API');
  check((await raw('/api/library', { Host: 'evil.example' })).status === 403, 'a foreign Host header is refused');
  for (const name of ['marginalia.localhost', 'marginalia.local']) {
    check((await raw('/api/library', { Host: `${name}:${PORT}` })).status === 200, `the ${name} address is accepted`);
  }
  check((await post('/api/settings/validate', 'x', 'text/plain')).status === 415, 'POST without JSON is refused');

  console.log('Trim (only removes text, never adds)');
  const h = books.flatMap((b) => b.highlights).find((x) => x.key && x.text.split(' ').length > 6);
  const trimmed = h.text.split(' ').slice(1, 5).join(' ');
  let r = await post('/api/highlights/edit', { key: h.key, text: trimmed });
  check(r.status === 200 && (await r.json()).highlight?.text === trimmed, 'a highlight can be trimmed');
  const after = (await (await get('/api/library')).json()).books.flatMap((b) => b.highlights).find((x) => x.key === h.key);
  check(after?.text === trimmed && after?.original === h.text, 'the library shows the trim and keeps the original');
  r = await post('/api/highlights/edit', { key: h.key, text: h.text + ' and some added words' });
  check(r.status === 400, 'adding text is refused');
  r = await post('/api/highlights/edit', { key: h.key, text: null });
  check(r.status === 200 && (await r.json()).highlight?.text === h.text, '"text": null restores the original');

  console.log('Settings & translation');
  const settings = await (await get('/api/settings')).json();
  check(!JSON.stringify(settings).includes('deeplKey"'), 'settings never return the DeepL key');
  const v = await (await post('/api/settings/validate', { libraryPath: lib, clippingsPath: path.join(lib, 'My Clippings.txt') })).json();
  check(v.library?.ok && v.clippings?.ok, 'the demo paths validate');
  check((await (await get('/api/translate')).json()).deepl === false, 'GET /api/translate reports no DeepL key');
  check((await post('/api/export', {})).status === 400, 'export is refused while iPhone sync is off');

  console.log('Covers & live updates');
  const withCover = books.find((b) => b.cover);
  if (withCover) {
    const c = await get(withCover.cover);
    check(c.ok && /^image\//.test(c.headers.get('content-type') || ''), `cover ${withCover.cover} is an image`);
  } else {
    ok('no covers in the demo library to check');
  }
  const ctrl = new AbortController();
  const ev = await fetch(BASE + '/api/events', { signal: ctrl.signal });
  check(ev.ok && (ev.headers.get('content-type') || '').startsWith('text/event-stream'), 'GET /api/events streams Server-Sent Events');
  ctrl.abort();
} catch (err) {
  fail(`unexpected error: ${err.stack || err}`);
} finally {
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (failures) {
  console.log(`\n${failures} check(s) failed. Server output:\n${serverLog}`);
  process.exit(1);
}
console.log('\nAll checks passed.');
