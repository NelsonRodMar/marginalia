// Translation for the share window.
// DeepL (through the local server) when an API key is set in Settings, otherwise the
// browser's on-device translator (Chrome's Translator API): the text stays on this computer.

export const LANGUAGES = ['en', 'fr', 'es', 'de', 'it', 'pt', 'nl'];

export function languageName(code, inLang = 'en') {
  try {
    const name = new Intl.DisplayNames([inLang], { type: 'language' }).of(code);
    return name ? name[0].toUpperCase() + name.slice(1) : code;
  } catch {
    return code;
  }
}

// ───────── Language detection ─────────
const STOPWORDS = {
  fr: 'le la les des une est et que qui dans pour pas sur au aux du ne se ce il elle nous vous sont avec mais plus comme',
  en: 'the and of to is that it in was for on are with as his they be at this have from not but what all were when',
  es: 'el la los las que de y en un una es por con no se del al lo como más pero sus le ya',
  de: 'der die das und ist nicht ein eine zu den mit sich des auf für im dem von sie es auch wie',
  it: 'il la che di e è un una per non con del della le si sono come ma più gli lo',
  pt: 'o a os as que de e é um uma para com não do da em no na se mais como mas',
  nl: 'de het een en van is dat in op te zijn met voor niet die aan er maar ook als',
};
const STOP_SETS = Object.fromEntries(Object.entries(STOPWORDS).map(([k, v]) => [k, new Set(v.split(' '))]));

/** Cheap stopword guess, used when the browser has no language detector. */
export function guessLanguage(text) {
  const words = text.toLowerCase().normalize('NFC').split(/[^\p{L}]+/u).filter(Boolean);
  let best = 'en';
  let bestScore = 0;
  for (const [lang, set] of Object.entries(STOP_SETS)) {
    const score = words.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0);
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}

export async function detectLanguage(text) {
  try {
    if ('LanguageDetector' in self && (await LanguageDetector.availability()) === 'available') {
      const detector = await LanguageDetector.create();
      const [top] = await detector.detect(text);
      if (top && top.confidence > 0.5 && top.detectedLanguage !== 'und') return top.detectedLanguage.split('-')[0];
    }
  } catch {
    /* fall back to the guess */
  }
  return guessLanguage(text);
}

// ───────── Engines ─────────
export async function hasDeepL() {
  try {
    return (await (await fetch('/api/translate')).json()).deepl === true;
  } catch {
    return false;
  }
}

export const hasBrowserTranslator = () => 'Translator' in self;

/**
 * Translate texts (empty strings are kept as-is).
 * @returns {Promise<{texts:string[], provider:'deepl'|'chrome'|'none'}>}
 */
export async function translateTexts(texts, { source, target, deepl, onProgress }) {
  const idx = texts.map((t, i) => (t && t.trim() ? i : -1)).filter((i) => i >= 0);
  const input = idx.map((i) => texts[i]);
  const out = [...texts];
  if (!input.length || source === target) return { texts: out, provider: 'none' };

  let translated;
  let provider;
  if (deepl) {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: input, target, source }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Translation failed');
    translated = data.texts;
    provider = 'deepl';
  } else {
    if (!hasBrowserTranslator()) {
      throw new Error('Translation needs Chrome’s built-in translator, or a DeepL key in Settings');
    }
    const opts = { sourceLanguage: source, targetLanguage: target };
    const availability = await Translator.availability(opts);
    if (availability === 'unavailable') {
      throw new Error(`Chrome can’t translate ${languageName(source)} → ${languageName(target)} — add a DeepL key in Settings`);
    }
    const translator = await Translator.create({
      ...opts,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => onProgress?.(e.loaded));
      },
    });
    translated = [];
    for (const t of input) translated.push(await translator.translate(t));
    translator.destroy?.();
    provider = 'chrome';
  }
  idx.forEach((i, k) => (out[i] = translated[k]));
  return { texts: out, provider };
}

/** The book's published title in `lang`, from Wikidata (via the server). */
export async function publishedTitle(bookId, lang) {
  try {
    const res = await fetch('/api/book-title', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookId, lang }),
    });
    return res.ok ? (await res.json()).title : null;
  } catch {
    return null;
  }
}

// ───────── "Translated from …" caption, written in the target language ─────────
const CAPTION = {
  en: (l) => `Translated from ${l}`,
  fr: (l) => `Traduction de l’original en ${l.toLowerCase()}`,
  es: (l) => `Traducido del ${l.toLowerCase()}`,
  de: (l) => `Übersetzung · Original: ${l}`,
  it: (l) => `Traduzione dall’originale in ${l.toLowerCase()}`,
  pt: (l) => `Traduzido do ${l.toLowerCase()}`,
  nl: (l) => `Vertaald uit het ${l}`,
};

export function translationCaption(source, target) {
  return (CAPTION[target] || CAPTION.en)(languageName(source, CAPTION[target] ? target : 'en'));
}
