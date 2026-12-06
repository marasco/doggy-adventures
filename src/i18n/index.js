// Traducción en vivo: recorre el DOM (y vigila cambios) y reemplaza cada texto en español por el del idioma elegido.
// Guarda el original de cada nodo, así se puede cambiar de idioma las veces que se quiera y volver al español.
// También traduce lo que se dibuja en canvas (fillText / strokeText / measureText).
import { settings } from '../shared/settings.js';
import { register, translate } from './translate.js';
import dicts from './dict/index.js';

for (const d of dicts) register(d);

const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'TEXTAREA', 'INPUT']);
const texts = new WeakMap(); // nodo de texto → { src, out }
const attrs = new WeakMap(); // elemento → { attr: { src, out } }
let lang = 'es';
let observer = null;

const skip = (el) => !el || SKIP.has(el.tagName) || el.closest?.('[data-no-i18n]');

function doText(n) {
  if (skip(n.parentElement)) return;
  const v = n.data;
  const rec = texts.get(n);
  const src = rec && v === rec.out ? rec.src : v;
  const out = lang === 'es' ? src : translate(src, lang);
  if (out !== v) n.data = out;
  if (out !== src || rec) texts.set(n, { src, out });
}

function doAttr(el, a) {
  if (skip(el) && el.tagName !== 'INPUT') return;
  const v = el.getAttribute(a);
  if (v === null) return;
  const m = attrs.get(el) ?? {};
  const rec = m[a];
  const src = rec && v === rec.out ? rec.src : v;
  const out = lang === 'es' ? src : translate(src, lang);
  if (out !== v) el.setAttribute(a, out);
  if (out !== src || rec) { m[a] = { src, out }; attrs.set(el, m); }
}

function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  for (const a of ATTRS) if (root.hasAttribute?.(a)) doAttr(root, a);
  for (const c of root.childNodes) walk(c);
}

function onMutations(list) {
  for (const m of list) {
    if (m.type === 'characterData') doText(m.target);
    else if (m.type === 'attributes') doAttr(m.target, m.attributeName);
    else for (const n of m.addedNodes) walk(n);
  }
}

function applyAll() {
  walk(document.body);
  const key = lang === 'es' ? 'Doggy Adventures' : translate('Doggy Adventures', lang);
  document.title = key;
}

function setLang(l) {
  lang = l;
  document.documentElement.lang = l;
  if (l === 'es' && !observer) return;
  if (!observer) {
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  applyAll();
}

// canvas: el texto que se dibuja pasa por el traductor (no cuesta nada en español)
function patchCanvas() {
  const P = globalThis.CanvasRenderingContext2D?.prototype;
  if (!P || P.__i18n) return;
  P.__i18n = true;
  for (const fn of ['fillText', 'strokeText', 'measureText']) {
    const orig = P[fn];
    P[fn] = function (text, ...rest) {
      return orig.call(this, lang === 'es' || typeof text !== 'string' ? text : translate(text, lang), ...rest);
    };
  }
}

export const t = (es) => translate(es, lang);
export const currentLang = () => lang;

export function initI18n() {
  patchCanvas();
  setLang(settings.lang());
  settings.subscribe((st) => { if (st.lang !== lang) setLang(st.lang); });
}
