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

/**
 * Build a trim editor.
 * @param {object} o
 * @param {string} o.text      current text
 * @param {string} [o.original] original text when it was already trimmed
 * @param {(text:string)=>void} [o.onInput] live preview
 * @param {(text:string|null)=>Promise<void>} o.onSave  null = restore original
 * @param {()=>void} o.onCancel
 */
export function trimEditor({ text, original, onInput, onSave, onCancel }) {
  const el = document.createElement('div');
  el.className = 'trim';
  el.innerHTML = `
    <textarea class="trim-input" spellcheck="false" aria-label="Highlight text">${esc(text)}</textarea>
    <div class="trim-hint">Select the words you want to keep, then <b>Keep selection</b> — or just delete the extra text.</div>
    <div class="trim-bar">
      <button class="btn small" data-trim="keep" disabled>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>Keep selection</button>
      ${original ? '<button class="btn small ghost" data-trim="restore">Restore original</button>' : ''}
      <span class="trim-spacer"></span>
      <button class="btn small ghost" data-trim="cancel">Cancel</button>
      <button class="btn small primary" data-trim="save">Save</button>
    </div>`;

  const ta = el.querySelector('textarea');
  const keep = el.querySelector('[data-trim="keep"]');
  const fit = () => {
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight + 2}px`;
  };
  const selection = () => ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
  const syncKeep = () => (keep.disabled = !selection() || selection() === ta.value.trim());

  ta.addEventListener('input', () => {
    fit();
    syncKeep();
    onInput?.(ta.value);
  });
  ['select', 'keyup', 'mouseup'].forEach((ev) => ta.addEventListener(ev, syncKeep));
  document.addEventListener('selectionchange', syncKeep);

  let busy = false;
  const finish = async (value) => {
    if (busy) return;
    busy = true;
    el.classList.add('busy');
    try {
      await onSave(value);
      document.removeEventListener('selectionchange', syncKeep);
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
      ta.value = tidy(selection());
      fit();
      syncKeep();
      onInput?.(ta.value);
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    if (act === 'restore') finish(null);
    if (act === 'cancel') {
      document.removeEventListener('selectionchange', syncKeep);
      onCancel();
    }
    if (act === 'save') {
      const v = tidy(ta.value);
      if (!v) return ta.focus();
      finish(v);
    }
  });
  ta.addEventListener('keydown', (e) => {
    e.stopPropagation(); // keep the "/" search shortcut and Escape-to-close out of the way
    if (e.key === 'Escape') {
      document.removeEventListener('selectionchange', syncKeep);
      onCancel();
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) el.querySelector('[data-trim="save"]').click();
  });

  el.focusInput = () => {
    fit();
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  };
  requestAnimationFrame(fit);
  return el;
}
