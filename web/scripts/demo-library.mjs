#!/usr/bin/env node
// Creates a small demo library (public-domain classics) to try Marginalia without a Kindle:
// a minimal Calibre-like metadata.db and a Kindle "My Clippings.txt".
//
//   node web/scripts/demo-library.mjs /tmp/marginalia-demo
//   CALIBRE_LIBRARY=/tmp/marginalia-demo CLIPPINGS_PATH="/tmp/marginalia-demo/My Clippings.txt" PORT=4330 npm start

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const out = path.resolve(process.argv[2] || 'demo-library');
fs.mkdirSync(out, { recursive: true });

// inCalibre: the book is part of the Calibre library (otherwise it's a "Kindle-only" purchase,
// whose cover and details Marginalia fetches from the web).
const BOOKS = [
  { title: 'Walden', author: ['Thoreau, Henry David', 'Henry David Thoreau'], lang: 'en', inCalibre: true, year: 1854,
    publisher: 'Ticknor and Fields', tags: ['Essays', 'Nature'],
    description: 'Thoreau’s account of the two years he spent living simply in a cabin near Walden Pond — a reflection on self-reliance, nature and what a life really needs.',
    clips: [
      [ 92, 1102, '2026-12-19T21:40', 'I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived.', 'The reason I keep coming back to this book.' ],
      [ 93, 1110, '2026-12-19T21:52', 'Our life is frittered away by detail. Simplify, simplify.' ],
      [ 8, 104, '2026-12-12T22:03', 'The mass of men lead lives of quiet desperation.' ],
      [ 17, 230, '2026-12-14T20:11', 'Most of the luxuries, and many of the so-called comforts of life, are not only not indispensable, but positive hindrances to the elevation of mankind.' ],
    ] },
  { title: 'Les Misérables', author: ['Hugo, Victor', 'Victor Hugo'], lang: 'fr', inCalibre: false,
    clips: [
      [ 212, 3120, '2026-11-28T23:10', 'Il n’y a ni mauvaises herbes ni mauvais hommes. Il n’y a que de mauvais cultivateurs.' ],
      [ 1490, 22010, '2026-12-02T22:45', 'Aimer ou avoir aimé, cela suffit. Ne demandez rien ensuite.', 'Toute la fin du livre tient dans cette phrase.' ],
      [ 640, 9420, '2026-11-30T21:18', 'Rien n’est stupide comme vaincre ; la vraie gloire est convaincre.' ],
    ] },
  { title: 'Pride and Prejudice', author: ['Austen, Jane', 'Jane Austen'], lang: 'en', inCalibre: false,
    clips: [
      [ 1, 6, '2026-09-03T19:02', 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.' ],
      [ 18, 270, '2026-09-04T22:30', 'I could easily forgive his pride, if he had not mortified mine.' ],
      [ 152, 2310, '2026-09-12T23:01', 'There is a stubbornness about me that never can bear to be frightened at the will of others. My courage always rises at every attempt to intimidate me.' ],
    ] },
  { title: 'Frankenstein', author: ['Shelley, Mary', 'Mary Shelley'], lang: 'en', inCalibre: true, year: 1818,
    publisher: 'Lackington, Hughes', tags: ['Gothic', 'Science fiction'],
    description: 'Victor Frankenstein builds a living being and abandons it — the founding novel of science fiction, and a meditation on creation and responsibility.',
    clips: [
      [ 160, 2410, '2026-06-21T23:40', 'Beware; for I am fearless, and therefore powerful.' ],
      [ 52, 780, '2026-06-14T22:05', 'Nothing is so painful to the human mind as a great and sudden change.' ],
      [ 98, 1480, '2026-06-17T21:20', 'Life, although it may only be an accumulation of anguish, is dear to me, and I will defend it.' ],
    ] },
  { title: 'Vingt mille lieues sous les mers', author: ['Verne, Jules', 'Jules Verne'], lang: 'fr', inCalibre: false,
    clips: [
      [ 88, 1290, '2026-04-02T22:15', 'La mer est tout ! Elle couvre les sept dixièmes du globe terrestre. Son souffle est pur et sain. C’est l’immense désert où l’homme n’est jamais seul, car il sent frémir la vie à ses côtés.' ],
      [ 90, 1301, '2026-04-02T22:19', 'Là seulement est l’indépendance ! Là je ne reconnais pas de maîtres ! Là je suis libre !' ],
    ] },
  { title: 'The Adventures of Sherlock Holmes', author: ['Doyle, Arthur Conan', 'Arthur Conan Doyle'], lang: 'en', inCalibre: false,
    clips: [
      [ 4, 61, '2025-12-27T16:20', 'You see, but you do not observe. The distinction is clear.' ],
      [ 3, 40, '2025-12-27T15:58', 'It is a capital mistake to theorize before one has data. Insensibly one begins to twist facts to suit theories, instead of theories to suit facts.' ],
      [ 61, 905, '2026-01-04T21:30', 'Life is infinitely stranger than anything which the mind of man could invent.' ],
    ] },
  { title: 'Jane Eyre', author: ['Brontë, Charlotte', 'Charlotte Brontë'], lang: 'en', inCalibre: false,
    clips: [
      [ 260, 3890, '2025-08-11T22:40', 'I am no bird; and no net ensnares me: I am a free human being with an independent will.' ],
      [ 120, 1790, '2025-08-06T23:12', 'I would always rather be happy than dignified.' ],
    ] },
  { title: 'Candide', author: ['Voltaire', 'Voltaire'], lang: 'fr', inCalibre: false,
    clips: [
      [ 152, 2201, '2025-05-18T17:30', 'Cela est bien dit, répondit Candide, mais il faut cultiver notre jardin.', 'La meilleure fin de livre qui soit.' ],
      [ 9, 120, '2025-05-11T15:05', 'Si c’est ici le meilleur des mondes possibles, que sont donc les autres ?' ],
    ] },
  { title: 'The Great Gatsby', author: ['Fitzgerald, F. Scott', 'F. Scott Fitzgerald'], lang: 'en', inCalibre: false,
    clips: [
      [ 1, 8, '2024-11-02T20:44', 'Whenever you feel like criticizing any one, just remember that all the people in this world haven’t had the advantages that you’ve had.' ],
      [ 180, 2690, '2024-11-09T23:59', 'So we beat on, boats against the current, borne back ceaselessly into the past.' ],
    ] },
  { title: 'Moby-Dick', author: ['Melville, Herman', 'Herman Melville'], lang: 'en', inCalibre: true, year: 1851,
    publisher: 'Harper & Brothers', tags: ['Adventure', 'Sea'],
    description: 'Ishmael joins the whaler Pequod and its captain Ahab on an obsessive hunt for the white whale.',
    clips: [
      [ 64, 960, '2024-03-08T22:20', 'It is not down on any map; true places never are.' ],
      [ 19, 280, '2024-03-02T21:41', 'Better to sleep with a sober cannibal than a drunken Christian.' ],
    ] },
  { title: 'The Art of War', author: ['Sun Tzu', 'Sun Tzu'], lang: 'en', inCalibre: false,
    clips: [
      [ 6, 82, '2023-10-15T08:30', 'All warfare is based on deception.' ],
      [ 11, 160, '2023-10-15T08:44', 'Supreme excellence consists in breaking the enemy’s resistance without fighting.' ],
    ] },
  { title: 'Alice’s Adventures in Wonderland', author: ['Carroll, Lewis', 'Lewis Carroll'], lang: 'en', inCalibre: false,
    clips: [
      [ 63, 870, '2026-12-21T21:15', '“Would you tell me, please, which way I ought to go from here?” “That depends a good deal on where you want to get to,” said the Cat.', 'Still the best answer to any career advice.' ],
      [ 64, 884, '2026-12-21T21:18', '“Oh, you can’t help that,” said the Cat: “we’re all mad here. I’m mad. You’re mad.”' ],
      [ 18, 241, '2026-12-20T22:40', 'Who in the world am I? Ah, that’s the great puzzle!' ],
      [ 112, 1585, '2026-12-22T22:05', 'It’s no use going back to yesterday, because I was a different person then.' ],
      [ 131, 1860, '2026-12-22T22:31', '“Begin at the beginning,” the King said, very gravely, “and go on till you come to the end: then stop.”' ],
    ] },
  { title: 'Through the Looking-Glass', author: ['Carroll, Lewis', 'Lewis Carroll'], lang: 'en', inCalibre: false,
    clips: [
      [ 77, 1130, '2023-02-19T22:10', 'Why, sometimes I’ve believed as many as six impossible things before breakfast.' ],
    ] },
];

// ───────── Kindle clippings ─────────
const DAYS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');

function header(lang, kind, page, loc, iso, endLoc) {
  const d = new Date(iso + ':00');
  const locStr = endLoc ? `${loc}-${endLoc}` : `${loc}`;
  if (lang === 'fr') {
    const what = kind === 'note' ? 'Votre note' : 'Votre surlignement';
    return `- ${what} sur la page ${page} | emplacement ${locStr} | Ajouté le ${DAYS_FR[d.getDay()]} ${d.getDate()} ${MONTHS_FR[d.getMonth()]} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  }
  const what = kind === 'note' ? 'Your Note' : 'Your Highlight';
  const h12 = d.getHours() % 12 || 12;
  return `- ${what} on page ${page} | Location ${locStr} | Added on ${DAYS_EN[d.getDay()]}, ${MONTHS_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${h12}:${pad(d.getMinutes())}:00 ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

const blocks = [];
for (const b of BOOKS) {
  const titleLine = `${b.title}${b.lang === 'fr' ? ' (French Edition)' : ''} (${b.author[0]})`;
  for (const [page, loc, date, text, note] of b.clips) {
    const end = loc + Math.max(1, Math.round(text.length / 120));
    blocks.push({ date, s: `${titleLine}\r\n${header(b.lang, 'highlight', page, loc, date, end)}\r\n\r\n${text}\r\n==========\r\n` });
    if (note) {
      const nd = date.replace(/:(\d\d)$/, (m, mm) => `:${pad(Math.min(59, +mm + 1))}`);
      blocks.push({ date: nd, s: `${titleLine}\r\n${header(b.lang, 'note', page, end, nd)}\r\n\r\n${note}\r\n==========\r\n` });
    }
  }
}
blocks.sort((a, b) => a.date.localeCompare(b.date));
const clippingsFile = path.join(out, 'My Clippings.txt');
fs.writeFileSync(clippingsFile, '\uFEFF' + blocks.map((b) => b.s).join(''));

// ───────── Minimal Calibre metadata.db ─────────
const dbFile = path.join(out, 'metadata.db');
fs.rmSync(dbFile, { force: true });
const db = new DatabaseSync(dbFile);
db.exec(`
  CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, path TEXT, has_cover INTEGER DEFAULT 0,
                      pubdate TEXT, series_index REAL DEFAULT 1, last_modified TEXT);
  CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE books_authors_link (book INTEGER, author INTEGER);
  CREATE TABLE series (id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE books_series_link (book INTEGER, series INTEGER);
  CREATE TABLE comments (book INTEGER, text TEXT);
  CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE books_tags_link (book INTEGER, tag INTEGER);
  CREATE TABLE publishers (id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE books_publishers_link (book INTEGER, publisher INTEGER);
  CREATE TABLE data (book INTEGER, format TEXT, name TEXT);
  CREATE TABLE annotations (id INTEGER PRIMARY KEY, book INTEGER, format TEXT, user_type TEXT, user TEXT,
                            timestamp REAL, annot_id TEXT, annot_type TEXT, annot_data TEXT, searchable_text TEXT);
`);
let bookId = 0;
const tagIds = new Map();
for (const b of BOOKS.filter((x) => x.inCalibre)) {
  const id = ++bookId;
  const author = b.author[1];
  const dir = `${author}/${b.title} (${id})`;
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  db.prepare('INSERT INTO books (id, title, path, has_cover, pubdate, last_modified) VALUES (?, ?, ?, 0, ?, ?)')
    .run(id, b.title, dir, `${b.year}-01-01T00:00:00+00:00`, new Date().toISOString());
  db.prepare('INSERT INTO authors (id, name) VALUES (?, ?)').run(id, author);
  db.prepare('INSERT INTO books_authors_link VALUES (?, ?)').run(id, id);
  db.prepare('INSERT INTO comments VALUES (?, ?)').run(id, `<p>${b.description}</p>`);
  db.prepare('INSERT INTO publishers (id, name) VALUES (?, ?)').run(id, b.publisher);
  db.prepare('INSERT INTO books_publishers_link VALUES (?, ?)').run(id, id);
  db.prepare('INSERT INTO data VALUES (?, ?, ?)').run(id, 'EPUB', b.title);
  for (const t of b.tags) {
    if (!tagIds.has(t)) {
      tagIds.set(t, tagIds.size + 1);
      db.prepare('INSERT INTO tags (id, name) VALUES (?, ?)').run(tagIds.get(t), t);
    }
    db.prepare('INSERT INTO books_tags_link VALUES (?, ?)').run(id, tagIds.get(t));
  }
}
// A highlight made in Calibre's own e-book viewer (on Moby-Dick).
const moby = BOOKS.filter((x) => x.inCalibre).findIndex((b) => b.title === 'Moby-Dick') + 1;
db.prepare(`INSERT INTO annotations (book, format, user_type, user, timestamp, annot_id, annot_type, annot_data, searchable_text)
            VALUES (?, 'EPUB', 'local', 'viewer', ?, 'demo-1', 'highlight', ?, '')`)
  .run(moby, Date.parse('2024-03-12T22:30:00Z') / 1000, JSON.stringify({
    highlighted_text: 'Call me Ishmael. Some years ago—never mind how long precisely—having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.',
    notes: 'The best first line in American literature.',
    timestamp: '2024-03-12T22:30:00.000Z',
    toc_family_titles: ['Chapter 1. Loomings'],
  }));
db.close();

console.log(`Demo library written to ${out}
  ${BOOKS.length} books (${bookId} in Calibre), ${blocks.length} clippings

Try it:
  CALIBRE_LIBRARY="${out}" CLIPPINGS_PATH="${clippingsFile}" PORT=4330 npm start`);
