// Share a highlight as a beautiful image card (rendered client-side on a <canvas>).
// Formats for every network, several styles, and quick links to social networks.

import { trimEditor } from './trim.js';
import {
  LANGUAGES, languageName, guessLanguage, detectLanguage, hasDeepL, hasBrowserTranslator,
  translateTexts, publishedTitle, translationCaption,
} from './translate.js';

const SERIF = '"Iowan Old Style", "Charter", "Palatino Linotype", Palatino, Georgia, serif';
const SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", system-ui, sans-serif';

export const FORMATS = {
  square: { label: 'Post', hint: '1:1 · Instagram, Threads', w: 1080, h: 1080 },
  story: { label: 'Story', hint: '9:16 · Stories, Reels', w: 1080, h: 1920 },
  wide: { label: 'Wide', hint: '16:9 · X, LinkedIn, Bluesky', w: 1200, h: 675 },
};

export const STYLES = {
  paper: { label: 'Paper', bg: '#f5f0e6', ink: '#23201b', soft: '#6b6356', accent: '#b4532a', swatch: '#f5f0e6' },
  night: { label: 'Night', bg: '#14120f', ink: '#ece4d4', soft: '#a39a89', accent: '#e3895c', swatch: '#14120f' },
  cover: { label: 'Cover', bg: '#1c1a17', ink: '#fbf6ea', soft: 'rgba(251,246,234,.75)', accent: '#f0b48f', swatch: 'linear-gradient(135deg,#7a2e1f,#1f4e5f)' },
  terracotta: { label: 'Terracotta', bg: '#b4532a', ink: '#fbf3e6', soft: 'rgba(251,243,230,.78)', accent: '#ffe2c6', swatch: '#b4532a' },
};

const NETWORKS = [
  { id: 'x', label: 'X', url: (t) => `https://x.com/intent/post?text=${encodeURIComponent(t)}`, max: 280,
    icon: '<path d="M17.8 3h3.1l-6.8 7.8 8 10.2h-6.3l-4.9-6.4L5.3 21H2.2l7.3-8.3L1.8 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z" fill="currentColor"/>' },
  { id: 'bluesky', label: 'Bluesky', url: (t) => `https://bsky.app/intent/compose?text=${encodeURIComponent(t)}`, max: 300,
    icon: '<path d="M6.3 4.3C8.6 6 11 9.5 12 11.4c1-1.9 3.4-5.4 5.7-7.1 1.6-1.2 4.3-2.2 4.3.9 0 .6-.4 5.2-.6 5.9-.7 2.6-3.3 3.2-5.6 2.8 4 .7 5 3 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5l-.1-.4-.1.4c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.2-1.2-4.5 2.8-5.2-2.3.4-4.9-.2-5.6-2.8C2.4 10.4 2 5.8 2 5.2c0-3.1 2.7-2.1 4.3-.9z" fill="currentColor"/>' },
  { id: 'threads', label: 'Threads', url: (t) => `https://www.threads.net/intent/post?text=${encodeURIComponent(t)}`, max: 500,
    icon: '<path d="M16.7 11.2c-.1 0-.2-.1-.3-.1-.2-3-1.8-4.7-4.6-4.7h-.1c-1.6 0-3 .7-3.9 2l1.5 1c.6-1 1.6-1.2 2.4-1.2 1 0 1.7.3 2.2.8.3.4.6 1 .7 1.7-.8-.1-1.6-.2-2.5-.1-2.5.1-4.2 1.6-4 3.7.1 1.1.6 2 1.5 2.6.8.5 1.8.8 2.8.7 1.4-.1 2.5-.6 3.2-1.6.6-.7.9-1.7 1-2.9.7.4 1.2.9 1.5 1.6.5 1.1.5 2.9-.9 4.3-1.3 1.3-2.8 1.8-5.1 1.8-2.6 0-4.5-.8-5.8-2.4-1.2-1.5-1.8-3.6-1.8-6.3s.6-4.8 1.8-6.3C7.5 4.6 9.4 3.8 12 3.8s4.6.8 5.9 2.4c.6.8 1.1 1.8 1.4 2.9l1.7-.5c-.4-1.4-1-2.6-1.8-3.6C17.6 3 15.2 2 12 2c-3.2 0-5.6 1-7.2 3C3.4 6.8 2.7 9.2 2.7 12.2c0 3 .7 5.4 2.1 7.2 1.6 2 4 3 7.2 3 2.8 0 4.8-.7 6.4-2.3 2.1-2.1 2.1-4.8 1.4-6.4-.5-1.2-1.5-2.1-3.1-2.5zm-4.6 4.5c-1.1.1-2.2-.4-2.3-1.4 0-.8.6-1.7 2.4-1.8h.6c.6 0 1.2.1 1.8.2-.2 2.6-1.4 2.9-2.5 3z" fill="currentColor"/>' },
  { id: 'linkedin', label: 'LinkedIn', url: (t) => `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(t)}`, max: 3000,
    icon: '<path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4V21H3V9.75zM9.5 9.75h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V21h-4V9.75z" fill="currentColor"/>' },
  { id: 'whatsapp', label: 'WhatsApp', url: (t) => `https://wa.me/?text=${encodeURIComponent(t)}`, max: 2000,
    icon: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2l-.5-.3z" fill="currentColor"/>' },
];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ───────── Text helpers ─────────

/** Greedy word wrap. Returns lines, or null if it needs more than maxLines. */
function wrap(ctx, text, maxWidth, maxLines = Infinity) {
  const lines = [];
  // French typography: keep « » : ; ! ? glued to their word (non-breaking space), so a line
  // never starts with ":" or "»" and never ends with "«".
  const glued = text.replace(/ +([:;!?»])/g, '\u00A0$1').replace(/« +/g, '«\u00A0').replace(/ +— /g, '\u00A0— ');
  for (const para of glued.split(/\n+/)) {
    let line = '';
    for (const word of para.split(/[ \t]+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else {
        lines.push(line);
        line = word;
      }
      if (lines.length > maxLines) return null;
    }
    if (line) lines.push(line);
  }
  return lines.length > maxLines ? null : lines;
}

/** Largest font size (between max and min) at which the text fits the box; truncates as a last resort. */
function fitText(ctx, text, { width, height, max, min, lineHeight, font }) {
  for (let size = max; size >= min; size -= 2) {
    ctx.font = font(size);
    const lines = wrap(ctx, text, width);
    if (lines.length * size * lineHeight <= height) return { size, lines };
  }
  ctx.font = font(min);
  const maxLines = Math.max(1, Math.floor(height / (min * lineHeight)));
  const lines = wrap(ctx, text, width).slice(0, maxLines);
  let last = lines[lines.length - 1];
  while (last && ctx.measureText(`${last}…`).width > width) last = last.replace(/\s*\S+$/, '');
  lines[lines.length - 1] = `${last}…`;
  return { size: min, lines };
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Cheap, cross-browser blur: draw tiny, then scale up with smoothing. */
function drawBlurredCover(ctx, img, w, h) {
  const small = document.createElement('canvas');
  small.width = 24;
  small.height = Math.round((24 * h) / w);
  const s = small.getContext('2d');
  const scale = Math.max(small.width / img.width, small.height / img.height);
  s.drawImage(img, (small.width - img.width * scale) / 2, (small.height - img.height * scale) / 2, img.width * scale, img.height * scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, w, h);
}

function grain(ctx, w, h, alpha) {
  const n = document.createElement('canvas');
  n.width = n.height = 160;
  const g = n.getContext('2d');
  const d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255 * alpha;
  }
  g.putImageData(d, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(n, 'repeat');
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ───────── Card renderer ─────────

/**
 * Draw the card on `canvas`.
 * opts: { h, book, format, style, includeNote, coverImg }
 */
export function renderCard(canvas, { h, book, format, style, includeNote, coverImg, caption = '' }) {
  const F = FORMATS[format];
  const S = STYLES[style];
  const { w, h: H } = F;
  canvas.width = w;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const wide = format === 'wide';
  const story = format === 'story';
  const pad = wide ? 84 : 104;

  // Background
  ctx.fillStyle = S.bg;
  ctx.fillRect(0, 0, w, H);
  if (style === 'cover') {
    if (coverImg) {
      drawBlurredCover(ctx, coverImg, w, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, w, H);
      g.addColorStop(0, '#7a2e1f');
      g.addColorStop(1, '#1f4e5f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, H);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(10,8,6,.55)');
    shade.addColorStop(1, 'rgba(10,8,6,.78)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, H);
  } else {
    const glow = ctx.createRadialGradient(w, 0, 0, w, 0, Math.max(w, H) * 0.9);
    glow.addColorStop(0, style === 'paper' ? 'rgba(180,83,42,.10)' : 'rgba(255,255,255,.08)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, H);
  }
  grain(ctx, w, H, style === 'paper' ? 0.10 : 0.06);

  // Big decorative quote mark
  const markSize = wide ? 200 : story ? 300 : 260;
  ctx.fillStyle = S.accent;
  ctx.globalAlpha = 0.9;
  ctx.font = `${markSize}px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('“', pad - markSize * 0.06, (story ? 360 : pad) + markSize * 0.62);
  ctx.globalAlpha = 1;

  // Footer layout (cover + title + author), measured first so the quote can use the rest.
  const thumbH = coverImg ? (wide ? 120 : story ? 210 : 150) : 0;
  const thumbW = thumbH ? Math.round((thumbH * 2) / 3) : 0;
  const footerH = Math.max(thumbH, wide ? 92 : 110);
  const footerY = H - pad - footerH - (story ? 140 : 0);

  // Quote area
  const top = (story ? 360 : pad) + markSize * 0.55;
  const note = includeNote && h.note ? h.note : '';
  const noteReserve = note ? (wide ? 110 : story ? 260 : 170) : 0;
  const boxH = footerY - top - (wide ? 40 : 64) - noteReserve;
  const boxW = w - pad * 2;
  const quote = h.text || '';
  const lineHeight = 1.32;
  const fit = fitText(ctx, quote, {
    width: boxW,
    height: boxH,
    max: wide ? 52 : story ? 76 : 64,
    min: wide ? 24 : 30,
    lineHeight,
    font: (s) => `${s}px ${SERIF}`,
  });
  ctx.fillStyle = S.ink;
  ctx.font = `${fit.size}px ${SERIF}`;
  ctx.textBaseline = 'top';
  const textH = fit.lines.length * fit.size * lineHeight;
  // Vertically centre the quote in its box for a balanced look.
  let y = top + Math.max(0, (boxH - textH) / 2);
  for (const line of fit.lines) {
    ctx.fillText(line, pad, y);
    y += fit.size * lineHeight;
  }

  // Personal note
  if (note) {
    y += wide ? 18 : 30;
    const nFit = fitText(ctx, note, {
      width: boxW - 56,
      height: noteReserve - (wide ? 40 : 56),
      max: wide ? 24 : 30,
      min: 18,
      lineHeight: 1.4,
      font: (s) => `italic ${s}px ${SERIF}`,
    });
    const nH = nFit.lines.length * nFit.size * 1.4 + (wide ? 28 : 40);
    ctx.fillStyle = style === 'paper' ? 'rgba(180,83,42,.10)' : 'rgba(255,255,255,.10)';
    roundRect(ctx, pad, y, boxW, nH, 18);
    ctx.fill();
    ctx.fillStyle = S.accent;
    ctx.fillRect(pad, y + 14, 4, nH - 28);
    ctx.fillStyle = S.soft;
    ctx.font = `italic ${nFit.size}px ${SERIF}`;
    let ny = y + (wide ? 14 : 20);
    for (const line of nFit.lines) {
      ctx.fillText(line, pad + 32, ny);
      ny += nFit.size * 1.4;
    }
  }

  // Divider
  ctx.fillStyle = S.accent;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(pad, footerY - (wide ? 22 : 34), 64, 3);
  ctx.globalAlpha = 1;

  // Cover thumbnail
  let textX = pad;
  if (coverImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    roundRect(ctx, pad, footerY, thumbW, thumbH, 6);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, pad, footerY, thumbW, thumbH, 6);
    ctx.clip();
    const sc = Math.max(thumbW / coverImg.width, thumbH / coverImg.height);
    ctx.drawImage(coverImg, pad + (thumbW - coverImg.width * sc) / 2, footerY + (thumbH - coverImg.height * sc) / 2,
      coverImg.width * sc, coverImg.height * sc);
    ctx.restore();
    textX = pad + thumbW + (wide ? 28 : 36);
  }

  // Title + author (+ page)
  const textW = w - pad - textX - (wide ? 0 : 0);
  const titleSize = wide ? 30 : story ? 44 : 36;
  ctx.font = `600 ${titleSize}px ${SERIF}`;
  const titleLines = wrap(ctx, book.title, textW) || [book.title];
  const tl = titleLines.slice(0, 2);
  if (titleLines.length > 2) {
    let last = tl[1];
    while (ctx.measureText(`${last}…`).width > textW) last = last.replace(/\s*\S+$/, '');
    tl[1] = `${last}…`;
  }
  const authorSize = wide ? 22 : story ? 32 : 26;
  const captionSize = Math.round(authorSize * 0.78);
  const blockH = tl.length * titleSize * 1.2 + 10 + authorSize * 1.3 + (caption ? captionSize * 1.6 : 0);
  let ty = footerY + Math.max(0, (Math.max(thumbH, blockH) - blockH) / 2);
  ctx.fillStyle = S.ink;
  for (const line of tl) {
    ctx.fillText(line, textX, ty);
    ty += titleSize * 1.2;
  }
  ty += 10;
  ctx.fillStyle = S.soft;
  ctx.font = `${authorSize}px ${SANS}`;
  const byline = [book.authors.join(', '), h.page ? `p. ${h.page}` : ''].filter(Boolean).join('  ·  ');
  ctx.fillText(byline, textX, ty);

  // "Translated from …"
  if (caption) {
    ty += authorSize * 1.3 + captionSize * 0.3;
    ctx.font = `italic ${captionSize}px ${SANS}`;
    ctx.globalAlpha = 0.8;
    let c = caption;
    while (ctx.measureText(c).width > textW && c.length > 10) c = `${c.slice(0, -2)}…`;
    ctx.fillText(c, textX, ty);
    ctx.globalAlpha = 1;
  }
}

// ───────── Share text ─────────
export function shareText(h, book, max = 280) {
  const cite = `— ${book.authors.join(', ')}, ${book.title}`;
  let quote = (h.text || '').replace(/\s+/g, ' ').trim();
  const room = max - cite.length - 4;
  if (quote.length > room) quote = `${quote.slice(0, Math.max(20, room - 1)).replace(/\s+\S*$/, '')}…`;
  return `“${quote}”\n${cite}`;
}

const slug = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

// ───────── Modal ─────────
let modal = null;

export async function openShare({ h, book, toast, onTrim = null }) {
  closeShare();
  const prefs = JSON.parse(localStorage.getItem('sharePrefs') || '{}');
  const state = {
    format: FORMATS[prefs.format] ? prefs.format : 'square',
    style: STYLES[prefs.style] ? prefs.style : (book.cover ? 'cover' : 'paper'),
    includeNote: !!h.note && prefs.includeNote !== false,
  };
  const coverImg = await loadImage(book.cover);
  let tr = null; // active translation: { lang, from, quote, note, title, titleSource, provider, caption }
  let source = guessLanguage(`${h.text} ${h.note || ''}`);
  const deeplReady = hasDeepL();
  const returnFocus = document.activeElement;

  modal = document.createElement('div');
  modal.className = 'share-modal';
  modal.innerHTML = `
    <div class="share-backdrop" data-close></div>
    <div class="share-dialog" role="dialog" aria-modal="true" aria-label="Share this highlight">
      <button class="share-close icon-btn" data-close aria-label="Close">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
      <div class="share-preview"><canvas></canvas></div>
      <div class="share-side">
        <div class="eyebrow">Share this highlight</div>
        <h2 class="share-title" title="${esc(book.title)}">${esc(book.title)}</h2>
        ${onTrim && h.key ? `<div class="share-group share-trim">
          <button class="link-btn trim-open" data-act="trim">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>Trim the text</button>
        </div>` : ''}

        <div class="share-group share-lang">
          <div class="share-label">Language</div>
          <select class="share-select" id="share-lang" aria-label="Language of the card">
            <option value="">Original</option>
            ${LANGUAGES.map((l) => `<option value="${l}">${languageName(l)}</option>`).join('')}
          </select>
          <div class="share-hint" id="tr-status" role="status"></div>
          <div class="share-tr" hidden>
            <label class="share-mini" for="tr-title">Title <span id="tr-title-src"></span></label>
            <input id="tr-title" class="share-input" type="text" spellcheck="false">
            <label class="share-mini" for="tr-quote">Quote</label>
            <textarea id="tr-quote" class="share-input" rows="4"></textarea>
            ${h.note ? `<label class="share-mini" for="tr-note">My note</label>
            <textarea id="tr-note" class="share-input" rows="2"></textarea>` : ''}
            <div class="share-tr-meta">
              <span>From</span>
              <select class="share-select small" id="tr-from" aria-label="Original language">
                ${LANGUAGES.map((l) => `<option value="${l}">${languageName(l)}</option>`).join('')}
              </select>
              <span id="tr-provider"></span>
            </div>
            <label class="share-toggle"><input type="checkbox" class="switch" id="tr-caption" checked> Say it’s a translation on the card</label>
          </div>
        </div>

        <div class="share-group">
          <div class="share-label">Format</div>
          <div class="segmented share-formats">
            ${Object.entries(FORMATS).map(([k, f]) => `<button data-format="${k}" title="${f.hint}">${f.label}</button>`).join('')}
          </div>
          <div class="share-hint" id="format-hint"></div>
        </div>

        <div class="share-group">
          <div class="share-label">Style</div>
          <div class="share-styles">
            ${Object.entries(STYLES).map(([k, s]) => `<button data-style="${k}" title="${s.label}" aria-label="${s.label}" style="--sw:${s.swatch}"><span></span>${s.label}</button>`).join('')}
          </div>
        </div>

        ${h.note ? `<label class="share-toggle"><input type="checkbox" class="switch" id="share-note" ${state.includeNote ? 'checked' : ''}> Include my note</label>` : ''}

        <div class="share-actions">
          ${navigator.canShare ? '<button class="btn primary" data-act="native">Share…</button>' : ''}
          <button class="btn ${navigator.canShare ? '' : 'primary'}" data-act="download">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Download</button>
          <button class="btn" data-act="copy">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copy image</button>
        </div>

        <div class="share-group">
          <div class="share-label">Post to</div>
          <div class="share-networks">
            ${NETWORKS.map((n) => `<button data-net="${n.id}" title="${n.label}" aria-label="Post to ${n.label}"><svg viewBox="0 0 24 24" width="18" height="18">${n.icon}</svg></button>`).join('')}
          </div>
          <div class="share-hint">The image is copied for you — just paste it (⌘V) into your post.</div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => modal.classList.add('open'));

  const canvas = modal.querySelector('canvas');
  // The highlight as shown: an unsaved trim still applies to this share.
  const base = () => (state.preview != null ? { ...h, text: state.preview } : h);
  const current = () => (tr ? { ...h, text: tr.quote, note: tr.note || h.note } : base());
  const shownBook = () => (tr ? { ...book, title: tr.title || book.title } : book);
  const draw = () => {
    renderCard(canvas, {
      h: current(),
      book: shownBook(),
      coverImg,
      ...state,
      caption: tr && tr.caption ? translationCaption(tr.from, tr.lang) : '',
    });
    canvas.parentElement.dataset.format = state.format;
    modal.querySelectorAll('[data-format]').forEach((b) => b.classList.toggle('on', b.dataset.format === state.format));
    modal.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('on', b.dataset.style === state.style));
    modal.querySelector('#format-hint').textContent = FORMATS[state.format].hint;
    const { format, style, includeNote } = state;
    localStorage.setItem('sharePrefs', JSON.stringify({ format, style, includeNote }));
  };
  draw();

  const blob = () => new Promise((r) => canvas.toBlob(r, 'image/png'));
  const fileName = () => `marginalia-${slug(book.title)}-${state.format}.png`;
  const copyImage = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]);
      return true;
    } catch {
      return false;
    }
  };
  const download = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await blob());
    a.download = fileName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  modal.addEventListener('click', async (e) => {
    const t = e.target.closest('button, [data-close]');
    if (!t) return;
    if (t.hasAttribute('data-close')) return closeShare();
    if (t.dataset.format) { state.format = t.dataset.format; draw(); }
    if (t.dataset.style) { state.style = t.dataset.style; draw(); }
    if (t.dataset.act === 'trim') openTrim(t);
    if (t.dataset.act === 'download') { await download(); toast('Image saved'); }
    if (t.dataset.act === 'copy') toast((await copyImage()) ? 'Image copied — paste it anywhere' : 'Could not copy the image');
    if (t.dataset.act === 'native') {
      const file = new File([await blob()], fileName(), { type: 'image/png' });
      const data = { files: [file], text: shareText(current(), shownBook(), 500) };
      try {
        if (navigator.canShare(data)) await navigator.share(data);
        else await navigator.share({ text: data.text });
      } catch (err) {
        if (err.name !== 'AbortError') toast('Sharing is not available here — try Download');
      }
    }
    if (t.dataset.net) {
      const net = NETWORKS.find((n) => n.id === t.dataset.net);
      // Open the window synchronously (popup blockers), then copy the image.
      window.open(net.url(shareText(current(), shownBook(), net.max)), '_blank', 'noopener,noreferrer,width=720,height=760');
      const copied = await copyImage();
      toast(copied ? `Image copied — paste it into your ${net.label} post (⌘V)` : `Opening ${net.label}…`);
    }
  });
  function openTrim(btn) {
    if (tr) setLanguage('');
    const group = btn.parentElement;
    btn.hidden = true;
    const close = () => {
      editor.remove();
      btn.hidden = false;
      state.preview = null;
      draw();
    };
    const editor = trimEditor({
      text: h.text,
      original: h.original,
      onInput: (v) => {
        state.preview = v.trim() || null;
        draw();
      },
      onCancel: close,
      onSave: async (text) => {
        try {
          await onTrim(text);
        } catch (err) {
          toast(`Could not save: ${err.message}`);
          return;
        }
        close();
      },
    });
    group.appendChild(editor);
    editor.focusInput();
  }
  // ───────── Translation ─────────
  const $ = (sel) => modal.querySelector(sel);
  const langSelect = $('#share-lang');
  const fromSelect = $('#tr-from');
  const trBox = $('.share-tr');
  const status = (msg, bad = false) => {
    $('#tr-status').textContent = msg;
    $('#tr-status').classList.toggle('bad', bad);
  };
  const syncSourceUI = () => {
    langSelect.options[0].textContent = `Original · ${languageName(source)}`;
    fromSelect.value = source;
  };
  syncSourceUI();
  detectLanguage(`${h.text} ${h.note || ''}`).then((l) => {
    if (LANGUAGES.includes(l) && !tr) {
      source = l;
      syncSourceUI();
    }
  });

  const hashStr = (t) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7).toString(36);
  const cacheKey = (lang) => `marginalia:tr:${book.id}:${h.id}:${source}>${lang}:${hashStr(base().text || '')}`;
  const saveCache = () => tr && localStorage.setItem(cacheKey(tr.lang), JSON.stringify(tr));
  const PROVIDERS = { deepl: 'Translated by DeepL', chrome: 'Translated on this computer by Chrome' };

  const fillFields = () => {
    $('#tr-title').value = tr.title;
    $('#tr-quote').value = tr.quote;
    if ($('#tr-note')) $('#tr-note').value = tr.note || '';
    $('#tr-caption').checked = tr.caption;
    trBox.hidden = false;
    modal.querySelectorAll('.share-tr textarea').forEach(autosize);
    $('#tr-title-src').textContent = {
      wikidata: '· published title, from Wikidata',
      translated: '· translated — no published title found',
      edited: '· edited',
    }[tr.titleSource] || '';
    $('#tr-provider').textContent = PROVIDERS[tr.provider] || '';
    trBox.hidden = false;
  };

  function autosize(ta) {
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight + 2, 320)}px`;
  }
  modal.querySelectorAll('.share-tr textarea').forEach((ta) => ta.addEventListener('input', () => autosize(ta)));

  let run = 0;
  async function setLanguage(lang) {
    const token = ++run;
    langSelect.value = lang;
    if (!lang || lang === source) {
      tr = null;
      trBox.hidden = true;
      status(lang === source ? 'That’s already the original language.' : '');
      langSelect.value = '';
      return draw();
    }
    const cached = JSON.parse(localStorage.getItem(cacheKey(lang)) || 'null');
    if (cached) {
      tr = cached;
      fillFields();
      status('Check the translation before sharing — you can edit it.');
      return draw();
    }
    status(`Translating into ${languageName(lang)}…`);
    langSelect.disabled = true;
    try {
      const deepl = await deeplReady;
      const titleP = publishedTitle(book.id, lang);
      const { texts, provider } = await translateTexts([base().text || '', h.note || '', book.title], {
        source,
        target: lang,
        deepl,
        onProgress: (p) => token === run && status(`Downloading the ${languageName(source)} → ${languageName(lang)} model… ${Math.round(p * 100)}%`),
      });
      const published = await titleP;
      if (token !== run) return;
      tr = {
        lang,
        from: source,
        quote: texts[0],
        note: texts[1],
        title: published || texts[2],
        titleSource: published ? 'wikidata' : 'translated',
        provider,
        caption: true,
      };
      saveCache();
      fillFields();
      status('Check the translation before sharing — you can edit it.');
      draw();
    } catch (err) {
      if (token !== run) return;
      tr = null;
      trBox.hidden = true;
      langSelect.value = '';
      status(err.message || 'Translation failed', true);
      draw();
    } finally {
      if (token === run) langSelect.disabled = false;
    }
  }

  if (!hasBrowserTranslator()) {
    deeplReady.then((ok) => {
      if (!ok) status('To translate, open Marginalia in Chrome or add a DeepL key in Settings.');
    });
  }
  langSelect.addEventListener('change', () => setLanguage(langSelect.value));
  fromSelect.addEventListener('change', () => {
    source = fromSelect.value;
    syncSourceUI();
    const lang = tr?.lang || langSelect.value;
    tr = null;
    setLanguage(lang);
  });
  const bindField = (sel, prop) =>
    $(sel)?.addEventListener('input', (e) => {
      if (!tr) return;
      tr[prop] = e.target.value;
      if (prop === 'title') tr.titleSource = 'edited';
      saveCache();
      draw();
    });
  bindField('#tr-title', 'title');
  bindField('#tr-quote', 'quote');
  bindField('#tr-note', 'note');
  $('#tr-caption').addEventListener('change', (e) => {
    if (!tr) return;
    tr.caption = e.target.checked;
    saveCache();
    draw();
  });
  modal.querySelectorAll('.share-input, .share-select').forEach((el) =>
    el.addEventListener('keydown', (e) => e.key !== 'Escape' && e.stopPropagation())
  );

  modal.querySelector('#share-note')?.addEventListener('change', (e) => {
    state.includeNote = e.target.checked;
    draw();
  });
  modal._onKey = (e) => {
    if (e.key === 'Escape') closeShare();
  };
  modal._returnFocus = returnFocus;
  document.addEventListener('keydown', modal._onKey);
  modal.querySelector('.share-dialog [data-format].on, .share-dialog button')?.focus();
}

export function closeShare() {
  if (!modal) return;
  const m = modal;
  modal = null;
  document.removeEventListener('keydown', m._onKey);
  document.body.classList.remove('modal-open');
  m.classList.remove('open');
  setTimeout(() => m.remove(), 200);
  m._returnFocus?.focus?.();
}
