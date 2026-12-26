// Settings: load / validate / save config.json and auto-detect paths.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findClippingsFile } from './calibre.js';
import { parseClippings } from './clippings.js';

export const DEFAULTS = {
  libraryPath: '',
  clippingsPath: '',
  port: 4321,
  onlineMetadata: true,
  metadataCountry: 'us',
  deeplKey: '',
  icloudExport: false,
  exportPath: '',
  localName: true, // also announce http://marginalia.local:<port> on macOS (Bonjour)
};

export function createConfigStore(root) {
  const file = path.join(root, 'config.json');

  function readFile() {
    if (!fs.existsSync(file)) return {};
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      console.warn(`config.json is not valid JSON (${err.message}); ignoring it.`);
      return {};
    }
  }

  return {
    file,
    /** Saved settings merged with defaults and environment overrides. */
    load() {
      const cfg = { ...DEFAULTS, ...readFile() };
      if (process.env.CALIBRE_LIBRARY) cfg.libraryPath = process.env.CALIBRE_LIBRARY;
      if (process.env.CLIPPINGS_PATH) cfg.clippingsPath = process.env.CLIPPINGS_PATH;
      if (process.env.PORT) cfg.port = +process.env.PORT;
      return cfg;
    },
    save(patch) {
      const next = { ...DEFAULTS, ...readFile(), ...patch };
      fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
      return next;
    },
  };
}

const expandHome = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

export function normalizePath(p) {
  if (!p) return '';
  // Accept paths pasted from a terminal ("My\ Clippings\ \(597\)") or wrapped in quotes.
  let s = String(p).trim().replace(/^['"]|['"]$/g, '').replace(/\\([ ()'&])/g, '$1');
  s = expandHome(s);
  return s ? path.resolve(s) : '';
}

export function validateLibrary(libraryPath) {
  const p = normalizePath(libraryPath);
  if (!p) return { ok: false, message: 'Choose your Calibre library folder.' };
  if (!fs.existsSync(p)) return { ok: false, message: 'This folder does not exist.' };
  if (!fs.statSync(p).isDirectory()) return { ok: false, message: 'This is a file, not a folder.' };
  if (!fs.existsSync(path.join(p, 'metadata.db'))) {
    return { ok: false, message: 'No metadata.db here — pick the folder Calibre calls your library.' };
  }
  return { ok: true, path: p, message: 'Calibre library found.' };
}

export function validateClippings(clippingsPath, libraryPath) {
  let p = normalizePath(clippingsPath);
  let auto = false;
  if (!p) {
    const lib = validateLibrary(libraryPath);
    if (lib.ok) {
      try {
        p = findClippingsFile(lib.path) || '';
        auto = !!p;
      } catch {
        p = '';
      }
    }
    if (!p && !lib.ok) {
      return { ok: true, empty: true, pending: true, message: 'Will be found automatically once your library is set.' };
    }
    if (!p) {
      return {
        ok: true,
        empty: true,
        message: 'No clippings file — only highlights made in Calibre’s viewer will be shown.',
      };
    }
  }
  if (!fs.existsSync(p)) return { ok: false, message: 'This file does not exist.' };
  if (fs.statSync(p).isDirectory()) {
    const inside = fs.readdirSync(p).find((f) => /clippings.*\.txt$/i.test(f));
    if (!inside) return { ok: false, message: 'This is a folder — pick the “My Clippings” .txt file inside it.' };
    p = path.join(p, inside);
  }
  try {
    const entries = parseClippings(fs.readFileSync(p, 'utf8'));
    if (!entries.length) return { ok: false, path: p, message: 'This file does not look like Kindle clippings.' };
    const books = new Set(entries.map((e) => e.titleLine)).size;
    return {
      ok: true,
      path: p,
      auto,
      message: `${auto ? 'Found automatically: ' : ''}${entries.length} clippings from ${books} books.`,
    };
  } catch (err) {
    return { ok: false, message: `Could not read this file: ${err.message}` };
  }
}

function calibrePrefsDirs() {
  const home = os.homedir();
  return [
    path.join(home, 'Library', 'Preferences', 'calibre'), // macOS
    path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'calibre'), // Linux
    process.env.APPDATA ? path.join(process.env.APPDATA, 'calibre') : null, // Windows
  ].filter(Boolean);
}

/** Suggest library folders and clippings files found on this computer. */
export function detect() {
  const libs = new Set();
  for (const dir of calibrePrefsDirs()) {
    try {
      const g = JSON.parse(fs.readFileSync(path.join(dir, 'global.py.json'), 'utf8'));
      if (g.library_path) libs.add(g.library_path);
    } catch {}
    try {
      const gui = JSON.parse(fs.readFileSync(path.join(dir, 'gui.json'), 'utf8'));
      for (const p of Object.keys(gui.library_usage_stats || {})) libs.add(p);
    } catch {}
  }
  const home = os.homedir();
  for (const p of ['Calibre Library', 'Documents/Calibre Library', 'Documents/Calibre', 'Calibre', 'Books']) {
    libs.add(path.join(home, p));
  }
  const libraries = [...libs].filter((p) => validateLibrary(p).ok);

  const clips = new Set();
  for (const lib of libraries) {
    try {
      const f = findClippingsFile(lib);
      if (f) clips.add(f);
    } catch {}
  }
  // A Kindle plugged in over USB.
  const volumes = ['/Volumes/Kindle', '/media', '/run/media'].filter((v) => fs.existsSync(v));
  for (const v of volumes) {
    const direct = path.join(v, 'documents', 'My Clippings.txt');
    if (fs.existsSync(direct)) clips.add(direct);
  }
  return { libraries, clippings: [...clips] };
}
