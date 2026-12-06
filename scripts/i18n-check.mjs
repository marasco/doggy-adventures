// Revisa los diccionarios de traducción: cada texto tiene los 10 idiomas, los {marcadores} coinciden, no hay claves repetidas.
// Uso: node scripts/i18n-check.mjs [archivo-de-diccionario ...]   (sin argumentos revisa todos)
import { register, translate, TRANSLATED, missing, dictionarySize } from '../src/i18n/translate.js';
import { allLanguages, searchLanguages, CODES } from '../src/i18n/languages.js';
import { readdirSync } from 'node:fs';

let fails = 0;
const bad = (m) => { fails++; console.log('FALLA:', m); };
const files = process.argv.length > 2 ? process.argv.slice(2).map((f) => f.replace(/^.*dict\//, '')) : readdirSync(new URL('../src/i18n/dict/', import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'index.js');
const seen = new Map();
for (const f of files) {
  const entries = (await import(new URL(`../src/i18n/dict/${f}`, import.meta.url))).default;
  for (const [es, tr] of entries) {
    // una clave repetida en dos archivos es válida si dice lo mismo; si no, la segunda pisaría a la primera
    const prev = seen.get(es);
    if (prev && JSON.stringify(prev.tr) !== JSON.stringify(tr)) console.log(`aviso: ${f}: clave repetida con otra traducción "${es}" (también en ${prev.f})`);
    seen.set(es, { f, tr });
    const marks = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
    for (const l of TRANSLATED) {
      if (typeof tr[l] !== 'string' || !tr[l].trim()) { bad(`${f}: "${es}" sin ${l}`); continue; }
      if (marks(tr[l]) !== marks(es)) bad(`${f}: "${es}" → ${l}: los {marcadores} no coinciden ("${tr[l]}")`);
    }
    for (const k of Object.keys(tr)) if (!TRANSLATED.includes(k)) bad(`${f}: "${es}" tiene un idioma desconocido: ${k}`);
  }
  register(entries);
  console.log(`${f}: ${entries.length} textos`);
}
console.log(`total ${dictionarySize()} textos`);
// funcionamiento del traductor
register([['Hola {n} amigos', { en: 'Hi {n} friends', pt: 'Oi {n} amigos', fr: 'x', it: 'x', de: 'x', ru: 'x', ja: 'x', zh: 'x', ko: 'x', tr: 'x' }], ['Probando', { en: 'Testing', pt: 'a', fr: 'a', it: 'a', de: 'a', ru: 'a', ja: 'a', zh: 'a', ko: 'a', tr: 'a' }]]);
if (translate('  Probando ', 'en') !== '  Testing ') bad('translate: respeta los espacios');
if (translate('Hola 12 amigos', 'en') !== 'Hi 12 friends') bad('translate: marcadores');
if (translate('Probando', 'es') !== 'Probando') bad('translate: español queda igual');
if (translate('Probando', 'sw') !== 'Testing') bad('translate: idioma sin diccionario cae en inglés');
if (translate('No existe', 'en') !== 'No existe') bad('translate: lo que falta queda en español');
if (CODES.length < 180) bad('faltan idiomas');
const langs = allLanguages();
if (!searchLanguages('ingles').some((l) => l.code === 'en')) bad('búsqueda: "ingles"');
if (!searchLanguages('Deutsch').some((l) => l.code === 'de')) bad('búsqueda: autónimo');
console.log(`${langs.length} idiomas en la lista`);
console.log(fails ? `\n${fails} fallas` : '\ntodo bien');
process.exit(fails ? 1 : 0);
