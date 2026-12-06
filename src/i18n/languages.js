// Todos los idiomas con código ISO 639-1. Los nombres salen de Intl.DisplayNames (en español, en inglés y en el propio idioma),
// así la búsqueda sirve escribiendo "inglés", "english" o "English".
import { TRANSLATED } from './translate.js';

export const CODES = ('aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu').split(' ');

const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

let cached = null;
export function allLanguages() {
  if (cached) return cached;
  const names = (loc) => { try { return new Intl.DisplayNames([loc], { type: 'language' }); } catch { return null; } };
  const inEs = names('es'), inEn = names('en');
  cached = CODES.map((code) => {
    const own = names(code);
    const get = (dn) => { try { const v = dn?.of(code); return v && v !== code ? v : ''; } catch { return ''; } };
    const es = get(inEs) || code, en = get(inEn) || code;
    const native = get(own) || en;
    return {
      code, es, en, native,
      translated: TRANSLATED.includes(code) || code === 'es',
      haystack: norm([code, es, en, native].join(' ')),
    };
  }).sort((a, b) => a.es.localeCompare(b.es, 'es'));
  return cached;
}

export function searchLanguages(q) {
  const n = norm(q.trim());
  const list = allLanguages();
  if (!n) return list;
  return list.filter((l) => l.haystack.includes(n));
}
