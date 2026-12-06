// Traductor: el texto original del juego está en español y es la clave. Cada diccionario es una lista de
// [español, { en: '…', pt: '…', … }]. Si el texto tiene partes que cambian (números, nombres) se marcan con {llaves}:
// ['Récord: {n} m', { en: 'Best: {n} m' }]. Función pura (sin DOM), así se prueba en Node.

// idiomas que tienen traducción hecha a mano; el resto se ve en inglés
export const TRANSLATED = ['en', 'pt', 'fr', 'it', 'de', 'ru', 'ja', 'zh', 'ko', 'tr'];

const exact = new Map(); // español → { lang: texto }
const patterns = []; // { re, names, tr }

const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');

export function register(entries) {
  for (const [es, tr] of entries) {
    if (!/\{\w+\}/.test(es)) { exact.set(es, tr); continue; }
    const names = [];
    const src = esc(es).replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return '(.+?)'; });
    patterns.push({ re: new RegExp(`^${src}$`), names, tr });
  }
  cache.clear();
}

const cache = new Map();

function pick(tr, lang) {
  return tr[lang] ?? (TRANSLATED.includes(lang) ? undefined : tr.en);
}

function lookup(core, lang, depth) {
  const hit = exact.get(core);
  if (hit) return pick(hit, lang);
  if (depth > 2) return undefined;
  for (const p of patterns) {
    const m = p.re.exec(core);
    if (!m) continue;
    const out = pick(p.tr, lang);
    if (out === undefined) return undefined;
    return out.replace(/\{(\w+)\}/g, (_, n) => {
      const i = p.names.indexOf(n);
      const v = i < 0 ? `{${n}}` : m[i + 1];
      return i < 0 ? v : translate(v, lang, depth + 1);
    });
  }
  return undefined;
}

// traduce `text` (en español) al idioma `lang`; lo que no está en el diccionario queda como está
export function translate(text, lang, depth = 0) {
  if (lang === 'es' || !text) return text;
  const core = text.trim();
  if (!core) return text;
  const key = lang + '\u0000' + text;
  if (depth === 0 && cache.has(key)) return cache.get(key);
  const out = lookup(core, lang, depth);
  const res = out === undefined ? text : text.replace(core, () => out);
  if (depth === 0) { if (cache.size > 4000) cache.clear(); cache.set(key, res); }
  return res;
}

export const dictionarySize = () => exact.size + patterns.length;
// para los tests: los textos que no tienen traducción en cada idioma
export function missing(lang) {
  const out = [];
  for (const [es, tr] of exact) if (tr[lang] === undefined) out.push(es);
  for (const p of patterns) if (p.tr[lang] === undefined) out.push(p.re.source);
  return out;
}
