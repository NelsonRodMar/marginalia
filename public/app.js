// Marginalia — client

import { openShare } from './share.js';
import { trimEditor, saveTrim } from './trim.js';

const app = document.getElementById('app');
const searchInput = document.getElementById('search');
const toastEl = document.getElementById('toast');
const footerInfo = document.getElementById('footer-info');

const state = {
  data: null,
  byId: new Map(),
  all: [], // flat list of { h, book }
  sort: localStorage.getItem('sort') || 'recent',
  bookOrder: localStorage.getItem('bookOrder') || 'location',
  heroIndex: null,
  live: false,
  setup: false, // true until a Calibre library has been configured
};

// ───────── Utilities ─────────
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const toDate = (iso) => (iso ? new Date(iso) : null);
const fmtDate = (iso) => (iso ? dateFmt.format(toDate(iso)) : '');
const fmtYear = (iso) => (iso ? iso.slice(0, 4) : '');

function relative(iso) {
  if (!iso) return '';
  const days = Math.round((Date.now() - toDate(iso)) / 864e5);
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.round(days / 30)} month${days >= 45 ? 's' : ''} ago`;
  const y = Math.round(days / 365);
  return `${y} year${y > 1 ? 's' : ''} ago`;
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Highlight query terms (accent-insensitive) inside already-plain text, returning safe HTML. */
function highlightTerms(text, terms) {
  if (!terms.length) return esc(text);
  // Fold each character independently so match indices map back to the original text.
  const chars = [...text];
  const fchars = chars.map((c) => fold(c) || c);
  const flat = fchars.join('');
  const ranges = [];
  for (const t of terms) {
    let i = 0;
    while ((i = flat.indexOf(t, i)) !== -1) {
      ranges.push([i, i + t.length]);
      i += t.length;
    }
  }
  if (!ranges.length) return esc(text);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged.at(-1);
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  // Convert flat indices back to char indices.
  const flatToChar = [];
  fchars.forEach((fc, ci) => { for (let k = 0; k < fc.length; k++) flatToChar.push(ci); });
  flatToChar.push(chars.length);
  let out = '';
  let pos = 0;
  for (const [a, b] of merged) {
    const ca = flatToChar[a];
    const cb = flatToChar[b] ?? chars.length;
    out += esc(chars.slice(pos, ca).join('')) + '<mark>' + esc(chars.slice(ca, cb).join('')) + '</mark>';
    pos = cb;
  }
  return out + esc(chars.slice(pos).join(''));
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

async function copy(text, msg = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast('Could not copy');
  }
}

// ───────── Covers ─────────
const PALETTES = [
  ['#7a2e1f', '#3e1710'], ['#1f4e5f', '#0f2730'], ['#2f5233', '#152818'], ['#5b3a6b', '#2b1a35'],
  ['#8a5a1c', '#432a0b'], ['#264653', '#12232a'], ['#6d2e46', '#361522'], ['#3d405b', '#1e2030'],
  ['#9c4a2f', '#4b2014'], ['#2a6f6f', '#123636'], ['#4a5d23', '#232d10'], ['#7b3f61', '#3b1d2f'],
];
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}
function coverHTML(book) {
  if (book.cover) {
    return `<div class="cover"><img src="${esc(book.cover)}" alt="" loading="lazy" decoding="async"></div>`;
  }
  const [c1, c2] = PALETTES[hash(book.title) % PALETTES.length];
  const len = book.title.length;
  // Size by overall length, but also by the longest word so a word never gets split.
  const longest = Math.max(...book.title.split(/\s+/).map((w) => w.length));
  const fs = Math.min(len < 14 ? 22 : len < 28 ? 18 : len < 50 ? 15 : 13, Math.floor(220 / Math.max(longest, 1)));
  return `<div class="cover"><div class="gen-cover" style="--c1:${c1};--c2:${c2};--fs:${fs}px;--fsc:${(fs / 1.68).toFixed(2)}">
      <div><div class="g-rule"></div></div>
      <div class="g-title">${esc(book.title)}</div>
      <div><div class="g-author">${esc(book.authors.join(', '))}</div></div>
    </div></div>`;
}

// ───────── Data ─────────
async function load() {
  const res = await fetch('/api/library', { cache: 'no-cache' });
  if (res.status === 409) {
    state.setup = true;
    state.data = null;
    footerInfo.textContent = '';
    return null;
  }
  if (!res.ok) throw new Error(await res.text());
  state.setup = false;
  const data = await res.json();
  const prev = state.data;
  state.data = data;
  state.byId = new Map(data.books.map((b) => [b.id, b]));
  state.all = data.books.flatMap((book) => book.highlights.map((h) => ({ h, book })));
  footerInfo.innerHTML = `<span class="live ${state.live ? '' : 'off'}">${
    state.live ? 'Live' : 'Offline'
  }</span> · Synced from your Kindle clippings &amp; Calibre · Last highlight ${relative(data.stats.lastDate)}`;
  return prev;
}

function connectLive() {
  const es = new EventSource('/api/events');
  const setLive = (on) => {
    state.live = on;
    const el = footerInfo.querySelector('.live');
    if (el) {
      el.classList.toggle('off', !on);
      el.textContent = on ? 'Live' : 'Offline';
    }
  };
  es.onopen = () => setLive(true);
  es.onerror = () => setLive(false);
  es.addEventListener('update', async (e) => {
    const { reason } = JSON.parse(e.data || '{}');
    if (reason === 'edit' && state.pendingEdit) {
      // Our own trim: refresh the data quietly, without redrawing an open editor.
      state.pendingEdit = false;
      await load();
      return;
    }
    const before = state.data?.stats.highlights ?? 0;
    await load();
    // Don't redraw the settings form under the user's fingers.
    if (parseRoute().parts[0] === 'settings') return;
    const diff = (state.data?.stats.highlights ?? 0) - before;
    const y = scrollY;
    render({ keepScroll: true });
    scrollTo(0, y);
    if (reason === 'metadata') toast('📖 Book details fetched from the web');
    else if (reason === 'settings') toast('Settings applied');
    else if (reason === 'edit') toast('Highlight updated');
    else toast(diff > 0 ? `✨ ${plural(diff, 'new highlight')} synced from your Kindle` : 'Library updated');
  });
}

// ───────── Router ─────────
function parseRoute() {
  const hash = decodeURIComponent(location.hash.slice(1) || '/');
  const [path, query = ''] = hash.split('?');
  const parts = path.split('/').filter(Boolean);
  return { parts, params: new URLSearchParams(query) };
}

function render({ keepScroll = false } = {}) {
  const { parts, params } = parseRoute();
  const view = parts[0] || 'library';
  state.view = { view, id: parts[1] };
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === view));
  document.body.classList.toggle('setup-mode', state.setup);
  if (view === 'settings' || state.setup) {
    if (!keepScroll) scrollTo({ top: 0 });
    return renderSettings();
  }
  document.body.classList.remove('setup-mode');
  if (!state.data) return;

  if (view !== 'search' && document.activeElement !== searchInput) searchInput.value = '';

  if (view === 'book') renderBook(parts[1], params.get('h'));
  else if (view === 'journal') renderJournal();
  else if (view === 'search') renderSearch(parts.slice(1).join('/'));
  else renderLibrary();

  if (!keepScroll && !params.get('h')) scrollTo({ top: 0 });
}

// ───────── Library view ─────────
function pickHero() {
  const pool = state.all.filter(({ h }) => h.text && h.text.length > 50 && h.text.length < 360);
  const list = pool.length ? pool : state.all;
  if (!list.length) return null;
  state.heroIndex = Math.floor(Math.random() * list.length);
  return list[state.heroIndex];
}

function heroHTML(item) {
  if (!item) return '';
  const { h, book } = item;
  return `
    <div class="eyebrow">From your margins
      <button id="shuffle" title="Another one" aria-label="Show another highlight">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>
      </button>
    </div>
    <blockquote class="hero-quote ${h.text.length > 220 ? 'long' : ''}">${esc(h.text)}</blockquote>
    <div class="hero-cite"><span class="dash"></span>
      <a href="#/book/${book.id}?h=${h.id}">${esc(book.title)}</a>
      <span>${esc(book.authors.join(', '))}</span>
      <button class="hero-share" data-share-hero data-book="${book.id}" data-id="${h.id}" title="Share as an image"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>Share</button>
    </div>`;
}

function sortBooks(books) {
  const arr = [...books];
  const byAuthor = (b) => fold((b.authors[0] || '').split(' ').at(-1));
  switch (state.sort) {
    case 'most': return arr.sort((a, b) => b.count - a.count);
    case 'title': return arr.sort((a, b) => fold(a.title).localeCompare(fold(b.title)));
    case 'author': return arr.sort((a, b) => byAuthor(a).localeCompare(byAuthor(b)) || fold(a.title).localeCompare(fold(b.title)));
    default: return arr.sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || ''));
  }
}

function cardHTML(book) {
  return `<a class="card" href="#/book/${book.id}">
      <div class="cover-wrap">${coverHTML(book)}<span class="badge" title="${plural(book.count, 'highlight')}">${book.count}</span></div>
      <div>
        <div class="card-title">${esc(book.title)}</div>
        <div class="card-author">${esc(book.authors.join(', '))}</div>
        <div class="card-meta">${book.lastDate ? relative(book.lastDate) : ''}</div>
      </div>
    </a>`;
}

// ───────── Bookshelf ─────────
// Books stand cover-out on wooden shelves. Rows are built in JS so every shelf
// runs the full width, even when the last one is only partly filled.
const SHELF_GAP = 28;
function shelfColumns(width) {
  const min = width < 600 ? 104 : 150;
  const gap = width < 600 ? 18 : SHELF_GAP;
  return Math.max(2, Math.floor((width + gap) / (min + gap)));
}

function pageExcerpt(book) {
  // The inside page shows the latest passage you marked in this book.
  const h = [...book.highlights].filter((x) => x.text && !x.limitReached)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  if (!h) return '';
  const t = h.text.length > 150 ? h.text.slice(0, 150).replace(/\s+\S*$/, '') + '…' : h.text;
  return esc(t);
}

function shelfBookHTML(book, i) {
  const notes = book.highlights.filter((h) => h.note).length;
  return `<div class="shelf-item" data-book="${book.id}" style="--i:${i}">
      <a class="book" href="#/book/${book.id}" aria-label="${esc(book.title)} — ${plural(book.count, 'highlight')}">
        <div class="book-3d">
          <div class="book-pages" aria-hidden="true"></div>
          <div class="leaf leaf-1" aria-hidden="true"></div>
          <div class="leaf leaf-2" aria-hidden="true"></div>
          <div class="page" aria-hidden="true">
            <div class="page-count">${plural(book.count, 'highlight')}${notes ? ` · ${plural(notes, 'note')}` : ''}</div>
            <p class="page-text">${pageExcerpt(book)}</p>
            <div class="page-orn">❦</div>
          </div>
          <div class="page-shade" aria-hidden="true"></div>
          <div class="book-cover">${coverHTML(book)}<div class="cover-sheen"></div><div class="cover-inside"></div></div>
        </div>
        <span class="badge" title="${plural(book.count, 'highlight')}">${book.count}</span>
      </a>
      <a class="shelf-label" href="#/book/${book.id}" tabindex="-1">
        <span class="card-title">${esc(book.title)}</span>
        <span class="card-author">${esc(book.authors.join(', '))}</span>
      </a>
    </div>`;
}

function shelvesHTML(books, cols) {
  const rows = [];
  for (let i = 0; i < books.length; i += cols) rows.push(books.slice(i, i + cols));
  return rows.map((row, r) => `<div class="shelf" style="--cols:${cols}">
      ${row.map((b, j) => shelfBookHTML(b, r * 2 + j)).join('')}
    </div>`).join('');
}

let shelfObserver;
function mountShelves(books) {
  const el = document.getElementById('shelves');
  if (!el) return;
  let cols = 0;
  const draw = () => {
    const next = shelfColumns(el.clientWidth);
    if (next === cols) return;
    cols = next;
    el.innerHTML = shelvesHTML(books, cols);
  };
  draw();
  shelfObserver?.disconnect();
  shelfObserver = new ResizeObserver(draw);
  shelfObserver.observe(el);
}

function renderLibrary() {
  const { stats, books } = state.data;
  if (!books.length) {
    app.innerHTML = `<div class="empty fade-in"><div class="orn">❦</div><h2>No annotations yet</h2>
      <p>Plug in your Kindle and sync it with Calibre — your highlights will appear here automatically.</p></div>`;
    return;
  }
  const since = fmtYear(stats.firstDate);
  app.innerHTML = `
    <section class="hero fade-in">
      <div id="hero">${heroHTML(pickHero())}</div>
      <div class="stats">
        <div><div class="stat-num">${stats.highlights}</div><div class="stat-label">Highlights</div></div>
        <div><div class="stat-num">${stats.books}</div><div class="stat-label">Books</div></div>
        <div><div class="stat-num">${stats.authors}</div><div class="stat-label">Authors</div></div>
        <div><div class="stat-num">${since}</div><div class="stat-label">Reading since</div></div>
      </div>
    </section>
    <div class="section-head">
      <h2>Your library <small>${plural(books.length, 'annotated book')}</small></h2>
      <div class="segmented" role="tablist" aria-label="Sort books">
        ${[['recent', 'Recent'], ['most', 'Most highlighted'], ['title', 'Title'], ['author', 'Author']]
          .map(([k, l]) => `<button data-sort="${k}" class="${state.sort === k ? 'on' : ''}">${l}</button>`).join('')}
      </div>
    </div>
    <div id="shelves" class="bookcase fade-in"></div>`;
  mountShelves(sortBooks(books));

  app.querySelectorAll('[data-sort]').forEach((b) =>
    b.addEventListener('click', () => {
      state.sort = b.dataset.sort;
      localStorage.setItem('sort', state.sort);
      const y = scrollY;
      renderLibrary();
      scrollTo(0, y);
    })
  );
  bindShuffle();
}

function bindShuffle() {
  const share = document.querySelector('[data-share-hero]');
  share?.addEventListener('click', () => shareHighlight(share.dataset.book, share.dataset.id));
  document.getElementById('shuffle')?.addEventListener('click', () => {
    const hero = document.getElementById('hero');
    hero.style.opacity = 0;
    setTimeout(() => {
      hero.innerHTML = heroHTML(pickHero());
      hero.style.transition = 'opacity .35s';
      hero.style.opacity = 1;
      bindShuffle();
    }, 160);
  });
}

// ───────── Highlight item ─────────
function hlHTML(h, book, { terms = [], showBook = false } = {}) {
  const meta = [];
  if (h.chapter) meta.push(esc(h.chapter));
  if (h.page) meta.push(`Page ${esc(h.page)}`);
  if (h.locStart != null) meta.push(`Loc. ${h.locStart}${h.locEnd && h.locEnd !== h.locStart ? '–' + h.locEnd : ''}`);
  if (h.date) meta.push(`<time datetime="${h.date}" title="${fmtDate(h.date)} ${timeFmt.format(toDate(h.date))}">${fmtDate(h.date)}</time>`);
  if (h.source === 'calibre') meta.push('Calibre viewer');
  if (h.original) meta.push(`<span class="hl-trimmed" title="You shortened this highlight — open Trim and use Start over to get the full text back">Trimmed</span>`);

  const text = h.limitReached
    ? `<div class="hl-text limit">Kindle clipping limit reached — this passage wasn't exported.</div>`
    : h.text
      ? `<div class="hl-text">${highlightTerms(h.text, terms)}</div>`
      : '';
  return `<article class="hl" id="${h.id}" data-id="${h.id}" data-book="${book.id}">
    ${showBook ? `<a class="hl-book" href="#/book/${book.id}?h=${h.id}">
        <div class="mini-cover">${coverHTML(book)}</div>
        <div><div class="hl-book-title">${esc(book.title)}</div><div class="hl-book-author">${esc(book.authors.join(', '))}</div></div>
      </a>` : ''}
    ${text}
    ${h.note ? `<div class="hl-note">${highlightTerms(h.note, terms)}</div>` : ''}
    <div class="hl-meta">
      ${meta.join('<span class="sep"></span>')}
      <span class="hl-actions">
        <button data-copy title="Copy quote"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copy</button>
        ${h.key ? `<button data-trim-open title="Trim this highlight"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>Trim</button>` : ''}
        ${h.text ? `<button data-share title="Share as an image"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>Share</button>` : ''}
      </span>
    </div>
  </article>`;
}

function quoteText(h, book) {
  const parts = [`“${h.text}”`, `— ${book.authors.join(', ')}, ${book.title}${h.page ? ` (p. ${h.page})` : ''}`];
  if (h.note) parts.push(`Note: ${h.note}`);
  return parts.join('\n');
}

function findHighlight(bookId, hlId) {
  const book = state.byId.get(bookId);
  return { book, h: book?.highlights.find((x) => x.id === hlId) };
}

/** Save a trim, update the local copy and every place it is shown (the live update follows). */
async function applyTrim(h, book, text) {
  state.pendingEdit = true; // the live 'edit' event can arrive before the response
  let updated;
  try {
    updated = await saveTrim(h.key, text);
  } catch (err) {
    state.pendingEdit = false;
    throw err;
  }
  if (updated) {
    h.text = updated.text;
    h.original = updated.original;
  }
  refreshHighlight(h, book);
  toast(text == null ? 'Original highlight restored' : '✂︎ Highlight trimmed');
  return h;
}

function refreshHighlight(h, book) {
  document.querySelectorAll(`.hl[data-id="${h.id}"][data-book="${book.id}"]`).forEach((art) => {
    const tmp = document.createElement('div');
    tmp.innerHTML = hlHTML(h, book, { showBook: !!art.querySelector('.hl-book') });
    const fresh = tmp.firstElementChild;
    art.replaceWith(fresh);
    bindHighlightActions(fresh.parentElement, fresh);
  });
  const hero = document.querySelector(`[data-share-hero][data-book="${book.id}"][data-id="${h.id}"]`);
  const quote = hero && document.querySelector('.hero-quote');
  if (quote) quote.textContent = h.text;
}

function shareHighlight(bookId, hlId) {
  const { book, h } = findHighlight(bookId, hlId);
  if (h) openShare({ h, book, toast, onTrim: (text) => applyTrim(h, book, text) });
}

function openTrim(art) {
  const { book, h } = findHighlight(art.dataset.book, art.dataset.id);
  if (!h?.key || art.querySelector('.trim')) return;
  const textEl = art.querySelector('.hl-text');
  const editor = trimEditor({
    text: h.text,
    original: h.original,
    onCancel: () => {
      editor.remove();
      textEl.hidden = false;
      art.classList.remove('editing');
    },
    onSave: async (text) => {
      try {
        await applyTrim(h, book, text); // re-renders this article
      } catch (err) {
        toast(`Could not save: ${err.message}`);
      }
    },
  });
  textEl.hidden = true;
  art.classList.add('editing');
  textEl.after(editor);
  editor.focusInput();
}

function bindHighlightActions(root, only = null) {
  const $$ = (sel) => (only ? only.querySelectorAll(sel) : root.querySelectorAll(sel));
  $$('[data-trim-open]').forEach((btn) =>
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openTrim(btn.closest('.hl'));
    })
  );
  $$('[data-share]').forEach((btn) =>
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const art = btn.closest('.hl');
      shareHighlight(art.dataset.book, art.dataset.id);
    })
  );
  $$('[data-copy]').forEach((btn) =>
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const art = btn.closest('.hl');
      const book = state.byId.get(art.dataset.book);
      const h = book.highlights.find((x) => x.id === art.dataset.id);
      copy(quoteText(h, book), 'Quote copied');
    })
  );
}

// ───────── Book view ─────────
function bookMarkdown(book) {
  const lines = [`# ${book.title}`, `*${book.authors.join(', ')}*`, ''];
  for (const h of orderedHighlights(book)) {
    if (h.text) lines.push(`> ${h.text.replace(/\n/g, '\n> ')}`);
    const meta = [h.page && `p. ${h.page}`, h.locStart != null && `loc. ${h.locStart}`, h.date && fmtDate(h.date)].filter(Boolean);
    if (meta.length) lines.push(`> — ${meta.join(' · ')}`);
    if (h.note) lines.push('', `**Note:** ${h.note}`);
    lines.push('');
  }
  return lines.join('\n');
}

function orderedHighlights(book) {
  const arr = [...book.highlights];
  if (state.bookOrder === 'recent') return arr.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return arr; // server already sorts by location
}

function renderBook(id, focusId) {
  const book = state.byId.get(id);
  if (!book) {
    app.innerHTML = `<div class="empty"><div class="orn">❦</div><h2>Book not found</h2><p><a class="link-btn" href="#/">Back to the library</a></p></div>`;
    return;
  }
  document.title = `${book.title} — Marginalia`;
  const facts = [];
  if (book.series) facts.push(['Series', `${esc(book.series)}${book.seriesIndex ? ' #' + book.seriesIndex : ''}`]);
  if (book.publisher) facts.push(['Publisher', esc(book.publisher)]);
  if (book.year) facts.push(['Published', esc(book.year)]);
  if (book.firstDate) {
    facts.push(['Highlighted', book.firstDate.slice(0, 10) === book.lastDate.slice(0, 10)
      ? fmtDate(book.firstDate)
      : `${fmtDate(book.firstDate)} → ${fmtDate(book.lastDate)}`]);
  }
  if (book.tags?.length) facts.push(['Genre', esc(book.tags.slice(0, 3).join(', '))]);
  facts.push(['Source', book.calibreId
    ? 'Calibre library'
    : book.online
      ? `Kindle · details from ${book.online.url
        ? `<a class="ext" href="${esc(book.online.url)}" target="_blank" rel="noopener noreferrer">${esc(book.online.source)}</a>`
        : esc(book.online.source)}`
      : 'Kindle only']);

  app.innerHTML = `
    <div class="book-page fade-in">
      <aside class="book-aside">
        <a class="back" href="#/">← Library</a>
        ${coverHTML(book)}
        <h1 class="book-title">${esc(book.title)}</h1>
        <div class="book-author">${book.authors.map((a) => `<a href="#/search/${encodeURIComponent(a)}">${esc(a)}</a>`).join(', ')}</div>
        <dl class="book-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
        ${book.description ? `<div class="book-desc" id="desc">${esc(book.description)}</div>
          <button class="link-btn" id="more">Read more</button>` : ''}
        <div class="actions">
          <button class="btn" id="copy-md">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
            Copy as Markdown</button>
          <button class="btn" id="dl-md">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
            Export</button>
        </div>
      </aside>
      <section class="book-main">
        <div class="book-main-head">
          <div class="count">${plural(book.count, 'highlight')}${
            book.highlights.some((h) => h.note) ? `<em>${plural(book.highlights.filter((h) => h.note).length, 'note')}</em>` : ''
          }</div>
          <div class="toolbar">
            <input class="filter-input" id="filter" type="search" placeholder="Filter this book…">
            <div class="segmented">
              <button data-order="location" class="${state.bookOrder === 'location' ? 'on' : ''}">Book order</button>
              <button data-order="recent" class="${state.bookOrder === 'recent' ? 'on' : ''}">Recent</button>
            </div>
          </div>
        </div>
        <div class="hl-list" id="hl-list"></div>
      </section>
    </div>`;

  const list = document.getElementById('hl-list');
  const filter = document.getElementById('filter');
  const draw = () => {
    const terms = fold(filter.value).split(/\s+/).filter(Boolean);
    const items = orderedHighlights(book).filter((h) => {
      const t = fold(`${h.text} ${h.note || ''}`);
      return terms.every((x) => t.includes(x));
    });
    list.innerHTML = items.length
      ? items.map((h) => hlHTML(h, book, { terms })).join('')
      : `<div class="empty" style="padding:60px 0"><p>No highlight matches “${esc(filter.value)}”.</p></div>`;
    bindHighlightActions(list);
  };
  draw();
  filter.addEventListener('input', draw);

  app.querySelectorAll('[data-order]').forEach((b) =>
    b.addEventListener('click', () => {
      state.bookOrder = b.dataset.order;
      localStorage.setItem('bookOrder', state.bookOrder);
      app.querySelectorAll('[data-order]').forEach((x) => x.classList.toggle('on', x === b));
      draw();
    })
  );

  const more = document.getElementById('more');
  more?.addEventListener('click', () => {
    const d = document.getElementById('desc');
    d.classList.toggle('open');
    more.textContent = d.classList.contains('open') ? 'Show less' : 'Read more';
  });
  const desc = document.getElementById('desc');
  if (desc && desc.scrollHeight <= desc.clientHeight + 4) { desc.classList.add('open'); more.remove(); }

  document.getElementById('copy-md').addEventListener('click', () => copy(bookMarkdown(book), 'Highlights copied as Markdown'));
  document.getElementById('dl-md').addEventListener('click', () => {
    const blob = new Blob([bookMarkdown(book)], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${book.title.replace(/[\\/:*?"<>|]+/g, '').slice(0, 80)}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  if (focusId) {
    requestAnimationFrame(() => {
      const el = document.getElementById(focusId);
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el.style.animation = 'flash 2.4s var(--ease)';
      }
    });
  }
}

// ───────── Journal view ─────────
function renderJournal() {
  document.title = 'Journal — Marginalia';
  const items = state.all.filter(({ h }) => h.date).sort((a, b) => b.h.date.localeCompare(a.h.date));
  const groups = new Map();
  for (const it of items) {
    const k = it.h.date.slice(0, 7);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }

  // Activity bars, one per month from first to last highlight.
  const months = [];
  if (items.length) {
    const first = items.at(-1).h.date.slice(0, 7);
    const last = items[0].h.date.slice(0, 7);
    let [y, m] = first.split('-').map(Number);
    const [ly, lm] = last.split('-').map(Number);
    while (y < ly || (y === ly && m <= lm)) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      months.push([k, groups.get(k)?.length || 0]);
      if (++m > 12) { m = 1; y++; }
    }
  }
  const max = Math.max(1, ...months.map((m) => m[1]));

  app.innerHTML = `
    <div class="journal fade-in">
      <div class="search-head">
        <h1>Reading journal</h1>
        <p>Every passage you marked, as you marked it — ${plural(items.length, 'highlight')} over ${plural(months.length, 'month')}.</p>
      </div>
      <div class="activity">
        <div class="activity-row">${months.map(([k, n]) => `<a href="#/journal" data-month="${k}" class="activity-bar ${n ? 'has' : ''}" style="height:${n ? 8 + (n / max) * 92 : 4}%" title="${monthFmt.format(new Date(k + '-01T12:00'))}: ${plural(n, 'highlight')}"></a>`).join('')}</div>
        <div class="activity-axis"><span>${months[0] ? monthFmt.format(new Date(months[0][0] + '-01T12:00')) : ''}</span><span>${months.length ? monthFmt.format(new Date(months.at(-1)[0] + '-01T12:00')) : ''}</span></div>
      </div>
      ${[...groups].map(([k, list]) => `
        <div class="journal-month" id="m-${k}"><h3>${monthFmt.format(new Date(k + '-01T12:00'))}</h3><span>${plural(list.length, 'highlight')}</span></div>
        <div class="hl-list">${list.map(({ h, book }) => hlHTML(h, book, { showBook: true })).join('')}</div>`).join('')}
    </div>`;
  bindHighlightActions(app);
  app.querySelectorAll('[data-month]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById(`m-${a.dataset.month}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    })
  );
}

// ───────── Search view ─────────
function renderSearch(q) {
  document.title = `${q} — Marginalia`;
  if (document.activeElement !== searchInput) searchInput.value = q;
  const terms = fold(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return renderLibrary();

  const books = state.data.books.filter((b) => {
    const t = fold(`${b.title} ${b.authors.join(' ')}`);
    return terms.every((x) => t.includes(x));
  });
  const bookIds = new Set(books.map((b) => b.id));
  const hits = state.all.filter(({ h, book }) => {
    if (bookIds.has(book.id)) return true;
    const t = fold(`${h.text} ${h.note || ''}`);
    return terms.every((x) => t.includes(x));
  });
  const textHits = hits.filter(({ h }) => {
    const t = fold(`${h.text} ${h.note || ''}`);
    return terms.every((x) => t.includes(x));
  });
  const ordered = [...textHits, ...hits.filter((x) => !textHits.includes(x))];

  app.innerHTML = `
    <div class="results fade-in">
      <div class="search-head">
        <h1>“${esc(q)}”</h1>
        <p>${plural(textHits.length, 'matching passage')}${books.length ? ` · ${plural(books.length, 'book')}` : ''}</p>
      </div>
      ${books.length ? `<div class="search-books">${books.map(cardHTML).join('')}</div>` : ''}
      ${ordered.length
        ? `<div class="hl-list">${ordered.slice(0, 300).map(({ h, book }) => hlHTML(h, book, { terms, showBook: true })).join('')}</div>`
        : `<div class="empty"><div class="orn">❦</div><h2>Nothing found</h2><p>No highlight, book or author matches your search.</p></div>`}
    </div>`;
  bindHighlightActions(app);
}

// ───────── Settings / first-run setup ─────────
const COUNTRIES = [
  ['us', 'United States'], ['gb', 'United Kingdom'], ['ca', 'Canada'], ['au', 'Australia'], ['fr', 'France'],
  ['be', 'Belgium'], ['ch', 'Switzerland'], ['de', 'Germany'], ['es', 'Spain'], ['it', 'Italy'], ['pt', 'Portugal'],
  ['br', 'Brazil'], ['nl', 'Netherlands'], ['jp', 'Japan'],
];

async function api(url, body) {
  const res = await fetch(url, body === undefined
    ? { cache: 'no-cache' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function statusLine(v) {
  if (!v) return '';
  const cls = v.pending ? 'wait' : v.ok ? 'ok' : 'bad';
  return `<span class="${cls}">${v.pending ? '…' : v.ok ? '✓' : '✕'}</span> ${esc(v.message)}`;
}

function exportStatusLine(e) {
  if (!e) return '';
  if (e.last && !e.last.ok) return `<span class="bad">✕</span> ${esc(e.last.error)}`;
  if (e.last?.ok) return `<span class="ok">✓</span> ${plural(e.last.highlights, 'highlight')} from ${plural(e.last.books, 'book')} exported ${new Date(e.last.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} to <code>${esc(e.last.path.replace(/^.*com~apple~CloudDocs/, 'iCloud Drive'))}</code>`;
  if (!e.validation.ok) return `<span class="bad">✕</span> ${esc(e.validation.message)}`;
  return `<span class="wait">…</span> ${esc(e.validation.message)}`;
}

function metadataStatusText(m) {
  if (!m.enabled) return 'Online lookup is turned off.';
  if (m.running) return `Looking up books… ${m.done}/${m.total}`;
  const base = m.cached ? `${plural(m.cached, 'book')} looked up so far.` : 'Nothing looked up yet.';
  return m.lastError ? `${base} Last error: ${m.lastError}` : base;
}

async function renderSettings() {
  document.title = 'Settings — Marginalia';
  const first = state.setup;
  app.innerHTML = `<div class="loading"><span></span><span></span><span></span></div>`;
  const { data: s } = await api('/api/settings');
  const c = s.config;
  // First run: pre-fill the library Calibre itself uses.
  const prefill = first && !c.libraryPath && s.detected.libraries[0];
  if (prefill) c.libraryPath = s.detected.libraries[0];
  const kindleOnly = state.data ? state.data.books.filter((b) => !b.calibreId) : [];
  const enriched = kindleOnly.filter((b) => b.online).length;

  app.innerHTML = `
    <div class="settings fade-in">
      ${first ? `
        <div class="welcome">
          <div class="orn">❦</div>
          <h1>Welcome to Marginalia</h1>
          <p>A quiet place for every passage you’ve highlighted. Tell it where your books live and it will keep itself up to date every time you sync your Kindle with Calibre.</p>
        </div>` : `
        <div class="search-head"><h1>Settings</h1><p>Where Marginalia reads your books and annotations.</p></div>`}

      <form id="settings-form" class="panel" autocomplete="off">
        <div class="field">
          <label for="lib">Calibre library folder</label>
          <p class="hint">The folder that contains <code>metadata.db</code>. In Calibre: right-click the library icon → “Show library folder”.</p>
          <input id="lib" name="libraryPath" type="text" spellcheck="false" placeholder="/Users/you/Calibre Library" value="${esc(c.libraryPath)}">
          ${s.detected.libraries.length ? `<div class="chips"><span>Found on this computer:</span>${s.detected.libraries
            .map((p) => `<button type="button" class="chip" data-fill="lib" data-value="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
          <div class="status" id="lib-status">${statusLine(s.validation.library)}</div>
        </div>

        <div class="field">
          <label for="clip">Kindle clippings file <em>optional</em></label>
          <p class="hint">Your Kindle’s <code>My Clippings.txt</code>, as imported by Calibre. Leave empty and Marginalia finds it inside your Calibre library automatically — even if Calibre renames its folder.</p>
          <input id="clip" name="clippingsPath" type="text" spellcheck="false" placeholder="Auto-detect from Calibre" value="${esc(c.clippingsPath)}">
          ${s.detected.clippings.length ? `<div class="chips"><span>Found:</span>${s.detected.clippings
            .map((p) => `<button type="button" class="chip" data-fill="clip" data-value="${esc(p)}">${esc(p.split('/').slice(-2).join('/'))}</button>`).join('')}</div>` : ''}
          <div class="status" id="clip-status">${statusLine(s.validation.clippings)}</div>
        </div>

        <div class="field">
          <label class="switch-row">
            <span>
              <strong>Fetch book details from the web</strong>
              <span class="hint">For books bought on Kindle that aren’t in Calibre, fetch the cover, description and genre from Apple Books (or Open Library). Only the title and author are sent; results are saved locally.</span>
            </span>
            <input type="checkbox" class="switch" name="onlineMetadata" ${c.onlineMetadata ? 'checked' : ''}>
          </label>
          <div class="inline-field">
            <label for="country">Store region</label>
            <select id="country" name="metadataCountry">
              ${COUNTRIES.map(([k, l]) => `<option value="${k}" ${c.metadataCountry === k ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <label class="switch-row">
            <span>
              <strong>Sync to iPhone &amp; iPad (iCloud Drive)</strong>
              <span class="hint">Keeps a read-only copy of your highlights and covers in iCloud Drive for the Marginalia iPhone app and its daily-highlight widget. Your Calibre library stays on this Mac: only this copy is synced, through your own iCloud. It's updated after every Kindle sync or trim.</span>
            </span>
            <input type="checkbox" class="switch" name="icloudExport" id="icloud-export" ${s.export?.enabled ? 'checked' : ''}>
          </label>
          <div class="export-details" ${s.export?.enabled ? '' : 'hidden'}>
            <label for="export-path" class="sub-label">Folder</label>
            <input id="export-path" name="exportPath" type="text" spellcheck="false" placeholder="${esc(s.export?.defaultPath || '')}" value="${esc(s.export?.path || '')}">
            <div class="status" id="export-status">${exportStatusLine(s.export)}</div>
            ${s.export?.enabled ? '<div class="actions"><button class="btn" type="button" id="export-now">Export now</button></div>' : ''}
          </div>
        </div>

        <div class="field">
          <label for="deepl">DeepL API key <em>optional</em></label>
          <p class="hint">Used to translate quotes in the share window. Without a key, Marginalia uses Chrome’s built-in translator, which runs on this computer. A DeepL key gives better translations; the free plan covers 500,000 characters a month (<a href="https://www.deepl.com/pro-api" target="_blank" rel="noopener">get one</a>). Only the quote and note you translate are sent to DeepL.</p>
          <input id="deepl" name="deeplKey" type="password" spellcheck="false" autocomplete="off"
            placeholder="${s.deepl?.configured ? `Saved (ends with ${esc(s.deepl.hint.slice(1))}) — paste a new key to replace it` : 'Paste your DeepL API key'}">
          ${s.deepl?.configured ? `<label class="check-row"><input type="checkbox" name="removeDeeplKey"> Remove the saved key</label>` : ''}
          <div class="status" id="deepl-status">${s.deepl?.configured ? `<span class="ok">✓</span> DeepL is used for translations${s.deepl.free ? ' (free plan)' : ''}.` : ''}</div>
        </div>

        <div class="form-actions">
          <span class="form-error" id="form-error"></span>
          ${first ? '' : '<a class="btn" href="#/">Cancel</a>'}
          <button type="submit" class="btn primary" id="save">${first ? 'Open my library →' : 'Save settings'}</button>
        </div>
      </form>

      ${first ? '' : `
      <section class="panel">
        <div class="field">
          <label>Book details from the web</label>
          <p class="hint">${kindleOnly.length
            ? `${enriched} of ${plural(kindleOnly.length, 'Kindle-only book')} have details from the web.`
            : 'Every annotated book is in your Calibre library — nothing to look up.'}</p>
          <div class="status" id="meta-status">${esc(metadataStatusText(s.metadata))}</div>
          <div class="actions">
            <button class="btn" type="button" id="meta-missing">Look up missing books</button>
            <button class="btn" type="button" id="meta-all">Re-fetch all</button>
          </div>
        </div>
      </section>
      <p class="config-path">Settings are stored in <code>${esc(s.configFile)}</code></p>`}
    </div>`;

  const form = document.getElementById('settings-form');
  document.getElementById('icloud-export')?.addEventListener('change', (e) => {
    form.querySelector('.export-details').hidden = !e.target.checked;
  });
  document.getElementById('export-now')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const { data } = await api('/api/export', {});
    e.target.disabled = false;
    document.getElementById('export-status').innerHTML = exportStatusLine({ last: data, validation: { ok: true } });
    toast(data?.ok ? 'Snapshot exported' : 'Export failed');
  });
  const lib = document.getElementById('lib');
  const clip = document.getElementById('clip');
  const libStatus = document.getElementById('lib-status');
  const clipStatus = document.getElementById('clip-status');

  let vt;
  const validate = () => {
    clearTimeout(vt);
    vt = setTimeout(async () => {
      const { data } = await api('/api/settings/validate', { libraryPath: lib.value, clippingsPath: clip.value });
      libStatus.innerHTML = statusLine(data.library);
      clipStatus.innerHTML = statusLine(data.clippings);
    }, 250);
  };
  if (prefill) validate();
  lib.addEventListener('input', validate);
  clip.addEventListener('input', validate);
  app.querySelectorAll('[data-fill]').forEach((b) =>
    b.addEventListener('click', () => {
      document.getElementById(b.dataset.fill).value = b.dataset.value;
      validate();
    })
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save');
    const err = document.getElementById('form-error');
    btn.disabled = true;
    err.textContent = '';
    const fd = new FormData(form);
    const { ok, data } = await api('/api/settings', {
      libraryPath: fd.get('libraryPath'),
      clippingsPath: fd.get('clippingsPath'),
      onlineMetadata: fd.get('onlineMetadata') === 'on',
      metadataCountry: fd.get('metadataCountry'),
      deeplKey: fd.get('deeplKey') || '',
      icloudExport: fd.get('icloudExport') === 'on',
      exportPath: fd.get('exportPath') || '',
      removeDeeplKey: fd.get('removeDeeplKey') === 'on',
    });
    btn.disabled = false;
    if (!ok) {
      libStatus.innerHTML = statusLine(data.library);
      clipStatus.innerHTML = statusLine(data.clippings);
      if (data.deepl) document.getElementById('deepl-status').innerHTML = `<span class="bad">✕</span> ${esc(data.deepl)}`;
      err.textContent = 'Please fix the highlighted fields.';
      return;
    }
    await load();
    toast(first ? `Welcome! ${plural(state.data.stats.highlights, 'highlight')} found` : 'Settings saved');
    location.hash = '#/';
    render();
  });

  const metaStatus = document.getElementById('meta-status');
  const pollMeta = async () => {
    const { data } = await api('/api/metadata/status');
    if (metaStatus) metaStatus.textContent = metadataStatusText(data);
    if (data.running && parseRoute().parts[0] === 'settings') setTimeout(pollMeta, 1000);
  };
  if (s.metadata.running) pollMeta();
  for (const [id, body] of [['meta-missing', {}], ['meta-all', { force: true }]]) {
    document.getElementById(id)?.addEventListener('click', async () => {
      const { ok, data } = await api('/api/metadata/refresh', body);
      if (!ok) return toast('Could not start the lookup');
      metaStatus.textContent = metadataStatusText(data);
      if (!data.enabled) return toast('Turn on “Fetch book details from the web” first');
      setTimeout(pollMeta, 500);
    });
  }
}

// ───────── Global events ─────────
let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const q = searchInput.value.trim();
    const target = q ? `#/search/${encodeURIComponent(q)}` : '#/';
    if (location.hash !== target) history.replaceState(null, '', target);
    render({ keepScroll: false });
  }, 140);
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    searchInput.value = '';
    searchInput.blur();
    location.hash = '#/';
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

document.getElementById('theme').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  localStorage.setItem('theme', t);
});

const topbar = document.querySelector('.topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 8), { passive: true });

addEventListener('hashchange', () => {
  document.title = 'Marginalia — your highlights';
  const from = state.view || {};
  const to = parseRoute().parts[0] || 'library';
  if (from.view === 'library') libraryScroll = scrollY;
  if (from.view === 'book' && to === 'library') return closeBook(from.id);
  render();
});

// ───────── Opening and closing a book ─────────
// Clicking a book on the shelf swings its cover fully open, then (View Transitions
// API) its page grows into the book page while the cover flies into place. Going
// back, the cover flies home to its shelf. Without the API, navigation is instant.
let libraryScroll = 0;
const hoverQuery = matchMedia('(hover: hover)');
const syncHover = () => document.documentElement.classList.toggle('can-hover', hoverQuery.matches);
syncHover();
hoverQuery.addEventListener('change', syncHover);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const canTransition = () => !!document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches;

function nameForTransition(el, name) {
  if (el) el.style.viewTransitionName = name;
}
function clearTransitionNames() {
  document.querySelectorAll('[style*="view-transition-name"]').forEach((el) => (el.style.viewTransitionName = ''));
  document.documentElement.classList.remove('vt-running');
}
function runTransition(update) {
  document.documentElement.classList.add('vt-running');
  const t = document.startViewTransition(update);
  t.finished.finally(clearTransitionNames);
  return t;
}

// When did the pointer arrive on a book? (to know whether it is already open)
app.addEventListener('pointerover', (e) => {
  const item = e.target.closest('.shelf-item');
  if (item && !item.dataset.since) item.dataset.since = performance.now();
});
app.addEventListener('pointerout', (e) => {
  const item = e.target.closest('.shelf-item');
  if (item && !item.contains(e.relatedTarget)) delete item.dataset.since;
});

app.addEventListener('click', async (e) => {
  const link = e.target.closest('.shelf-item a');
  if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !canTransition()) return;
  e.preventDefault();
  const item = link.closest('.shelf-item');
  if (item.classList.contains('is-opening')) return;
  const alreadyOpen = performance.now() - Number(item.dataset.since || Infinity) > 1300;
  item.classList.add('is-opening');
  await sleep(alreadyOpen ? 280 : 620);

  libraryScroll = scrollY;
  nameForTransition(item.querySelector('.page'), 'book-paper');
  // The cover flies from where the closed book stands. The real cover is rotated
  // open by now (it would turn edge-on mid-flight), so an invisible stand-in with
  // the closed book's frame is used, and the book page's cover fades in as it flies.
  const ghost = document.createElement('div');
  ghost.className = 'vt-ghost';
  item.querySelector('.book').append(ghost);
  nameForTransition(ghost, 'book-cover');
  runTransition(() => {
    history.pushState(null, '', link.getAttribute('href'));
    document.title = 'Marginalia — your highlights';
    render();
    // The page grows into the highlights column, unless that column is below the
    // fold (one-column layout on phones): then the page simply fades out.
    const main = app.querySelector('.book-main');
    if (main && main.getBoundingClientRect().top < innerHeight * 0.6) nameForTransition(main, 'book-paper');
    nameForTransition(app.querySelector('.book-aside .cover'), 'book-cover');
  });
});

function closeBook(id) {
  const back = () => {
    render({ keepScroll: true });
    scrollTo({ top: libraryScroll, behavior: 'instant' });
  };
  if (!canTransition()) return back();
  nameForTransition(app.querySelector('.book-aside .cover'), 'book-cover');
  runTransition(() => {
    back();
    nameForTransition(app.querySelector(`.shelf-item[data-book="${CSS.escape(id)}"] .book-cover .cover`), 'book-cover');
  });
}

// ───────── Boot ─────────
(async () => {
  try {
    await load();
    render();
    connectLive();
  } catch (err) {
    app.innerHTML = `<div class="empty"><div class="orn">❦</div><h2>Could not load your library</h2><p>${esc(err.message)}</p></div>`;
  }
})();
