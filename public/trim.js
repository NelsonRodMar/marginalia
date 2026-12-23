// Inline editor to trim a highlight: select the part to keep, or simply delete the extra words.

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** POST the new text (null restores the original). Resolves with the updated highlight. */
export async function saveTrim(key, text) {
  const res = await fetch('/api/highlights/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, text }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return (await res.json()).highlight;
}

/** Tidy the edges of a trimmed passage: stray spaces, a dangling comma or dash. */
export function tidy(text) {
  return text
    .replace(/\s+/g, (m) => (m.includes('\n') ? '\n' : ' '))
    .trim()
    .replace(/^[,;:—–-]\s*/, '')
    .replace(/\s*[,;:—–-]$/, '');
}

const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

/** A trim may only remove text: the result must be an unbroken piece of the original. */
export function isTrimOf(text, original) {
  const t = norm(text);
  return !!t && norm(original).includes(t);
}

/**
 * Build a trim editor. The text is read-only: you can only keep a part of it.
 * @param {object} o
 * @param {string} o.text      current text
 * @param {string} [o.original] full original text when it was already trimmed
 * @param {(text:string)=>void} [o.onInput] live preview
 * @param {(text:string|null)=>Promise<void>} o.onSave  null = back to the original
 * @param {()=>void} o.onCancel
 */
export function trimEditor({ text, original, onInput, onSave, onCancel }) {
  const full = original || text;
  const el = document.createElement('div');
  el.className = 'trim';
  el.innerHTML = `
    <textarea class="trim-input" readonly spellcheck="false" aria-label="Highlight text — select the part to keep">${esc(text)}</textarea>
    <div class="trim-hint">Select the words you want to keep, then <b>Keep selection</b>. You can only shorten a highlight; <b>Start over</b> brings back the full text.</div>
    <div class="trim-bar">
      <button class="btn small" data-trim="keep" disabled>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>Keep selection</button>
      <button class="btn small ghost" data-trim="reset">Start over</button>
      <span class="trim-spacer"></span>
      <button class="btn small ghost" data-trim="cancel">Cancel</button>
      <button class="btn small primary" data-trim="save">Save</button>
    </div>`;

  const ta = el.querySelector('textarea');
  const keep = el.querySelector('[data-trim="keep"]');
  const reset = el.querySelector('[data-trim="reset"]');
  const fit = () => {
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight + 2}px`;
  };
  const selection = () => ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
  const syncKeep = () => (keep.disabled = !selection() || selection() === ta.value.trim());
  const syncReset = () => (reset.hidden = norm(ta.value) === norm(full));
  const setText = (v) => {
    ta.value = v;
    fit();
    syncKeep();
    syncReset();
    onInput?.(v);
    ta.focus();
    ta.setSelectionRange(0, 0);
  };
  syncReset();

  ['select', 'keyup', 'mouseup'].forEach((ev) => ta.addEventListener(ev, syncKeep));
  document.addEventListener('selectionchange', syncKeep);
  const detach = () => document.removeEventListener('selectionchange', syncKeep);

  let busy = false;
  const finish = async (value) => {
    if (busy) return;
    busy = true;
    el.classList.add('busy');
    try {
      await onSave(value);
      detach();
    } finally {
      busy = false;
      el.classList.remove('busy');
    }
  };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-trim]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const act = b.dataset.trim;
    if (act === 'keep') {
      const v = tidy(selection());
      if (isTrimOf(v, full)) setText(v);
    }
    if (act === 'reset') setText(full);
    if (act === 'cancel') {
      detach();
      onCancel();
    }
    if (act === 'save') {
      const v = tidy(ta.value);
      if (norm(v) === norm(text)) {
        detach();
        return onCancel(); // nothing changed
      }
      if (!isTrimOf(v, full)) return;
      finish(norm(v) === norm(full) ? null : v);
    }
  });
  ta.addEventListener('keydown', (e) => {
    e.stopPropagation(); // keep the "/" search shortcut and Escape-to-close out of the way
    if (e.key === 'Escape') {
      detach();
      onCancel();
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) el.querySelector('[data-trim="save"]').click();
  });

  el.focusInput = () => {
    fit();
    ta.focus();
    ta.setSelectionRange(0, 0);
  };
  requestAnimationFrame(fit);
  return el;
}
