// La letra y la melodía cantada de la canción (datos puros, sin audio): cada sílaba cae en un paso exacto de la canción.
import { STEP } from './dance.js';

const strip = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zñ]/g, '');

// de una sílaba escrita saca la consonante del comienzo (cómo arranca el sonido) y la secuencia de vocales
export function parseSyllable(text) {
  let s = strip(text);
  if (s.startsWith('qu')) s = 'k' + s.slice(2);
  if (s.startsWith('gu') && /^gu[ei]/.test(s)) s = 'g' + s.slice(2);
  const m = s.match(/^([^aeiouy]*)([aeiouy]+)/);
  const lead = m ? m[1] : s;
  const vow = m ? m[2].replace(/y/g, 'i') : 'a';
  let cons = 'none';
  const c = lead[0];
  if (c && 'bdgptkc'.includes(c)) cons = 'plos';
  else if (c && 'sfjzx'.includes(c)) cons = 'fric';
  else if (c && 'mnlrvñ'.includes(c)) cons = 'nas';
  return { cons, vowels: [...vow].filter((v, i, a) => i === 0 || v !== a[i - 1]) };
}

const events = []; // { step, midi, len (pasos), text, vowels, cons, bark, line }
const lines = []; // { words: [[sílabas]], first, last }

function addLine(sylls) {
  const idx = lines.length;
  lines.push({ words: sylls.words, first: events.length, last: events.length + sylls.items.length - 1 });
  sylls.items.forEach((e) => events.push({ ...e, line: idx }));
}

// una frase: compases consecutivos, con los pasos y las notas de cada sílaba
function sing(startBar, stepsPerBar, notes, words) {
  const items = [];
  const flat = words.flat();
  let k = 0;
  stepsPerBar.forEach((steps, b) => steps.forEach((s) => {
    const text = flat[k];
    items.push({ step: (startBar + b) * 16 + s, midi: notes[k], text, ...parseSyllable(text), bark: /gu?au/i.test(text) });
    k++;
  }));
  // la duración llega hasta la sílaba que sigue (máximo 6 pasos) y la última de la frase se alarga un poco
  items.forEach((e, i) => { const nx = items[i + 1]; e.len = nx ? Math.min(6, nx.step - e.step) : 5; });
  return { words, items };
}

const VERSE_STEPS = [[2, 5, 8, 12], [2, 5, 8, 12]];
const VERSE1 = [
  { bar: 6, notes: [64, 64, 67, 64, 62, 62, 64, 59], words: [['Las'], ['lu', 'ces'], ['se'], ['en', 'cien', 'den'], ['ya']] },
  { bar: 8, notes: [64, 67, 69, 67, 64, 62, 64, 67], words: [['El'], ['es', 'ce', 'na', 'rio'], ['es'], ['mí', 'o']] },
  { bar: 10, notes: [67, 67, 64, 67, 69, 67, 64, 62], words: [['Pa', 'ti', 'tas'], ['al'], ['rit', 'mo'], ['hoy'], ['¡ey!']] },
  { bar: 12, notes: [64, 62, 59, 62, 64, 67, 64, 64], words: [['Mué', 've', 'te'], ['con', 'mi', 'go'], ['ya'], ['¡ya!']] },
];
const VERSE2 = [
  { bar: 22, notes: [64, 64, 67, 64, 62, 62, 64, 59], words: [['Gui', 'ta', 'rra'], ['y'], ['pia', 'no'], ['ya'], ['¡ey!']] },
  { bar: 24, notes: [64, 67, 69, 67, 64, 62, 64, 67], words: [['Y'], ['la'], ['ba', 'te', 'rí', 'a'], ['sue', 'na']] },
  { bar: 26, notes: [67, 67, 64, 67, 69, 67, 64, 62], words: [['No'], ['pa', 'res'], ['no'], ['pa', 'res'], ['hoy'], ['¡ey!']] },
  { bar: 28, notes: [64, 62, 59, 62, 64, 67, 64, 64], words: [['Que'], ['bai', 'le'], ['to', 'do'], ['el'], ['mun', 'do']] },
];

const CHORUS_STEPS = [[0, 3, 5, 7, 10, 12, 14], [0, 3, 6, 8, 11, 14], [0, 3, 5, 8, 10, 12], [0, 3, 6, 8, 10, 12]];
const CHORUS_NOTES = [[64, 62, 59, 55, 59, 62, 64], [67, 64, 62, 59, 62, 59], [60, 64, 67, 64, 60, 55], [62, 66, 69, 66, 62, 59]];
const CHORUS_WORDS = [
  [['Bai', 'lá'], ['bai', 'lá'], ['con', 'mi', 'go']],
  [['Sal', 'tá'], ['gi', 'rá'], ['hoy'], ['¡ey!']],
  [['Dog', 'gy'], ['va'], ['a'], ['bai', 'lar']],
  [['Y'], ['el'], ['pú', 'bli', 'co'], ['¡guau!']],
];

for (const v of VERSE1) {
  const per = [VERSE_STEPS[0], VERSE_STEPS[1]];
  // cada frase son 8 sílabas en 2 compases (4 + 4)
  addLine(sing(v.bar, per, v.notes, v.words));
}
for (const start of [14, 18]) for (let b = 0; b < 4; b++) addLine(sing(start + b, [CHORUS_STEPS[b]], CHORUS_NOTES[b], CHORUS_WORDS[b]));
for (const v of VERSE2) addLine(sing(v.bar, [VERSE_STEPS[0], VERSE_STEPS[1]], v.notes, v.words));
// puente: la voz sola, largas y subiendo
addLine(sing(30, [[0]], [64], [['Ooh']]));
addLine(sing(31, [[0]], [67], [['Ooh']]));
addLine(sing(32, [[0, 8]], [69, 71], [['Ah'], ['ah']]));
addLine(sing(33, [[12]], [64], [['¡Hey!']]));
for (const start of [34, 38]) for (let b = 0; b < 4; b++) addLine(sing(start + b, [CHORUS_STEPS[b]], CHORUS_NOTES[b], CHORUS_WORDS[b]));
addLine(sing(42, [[0]], [64], [['¡Guau!']]));
addLine(sing(43, [[0, 5]], [64, 67], [['Gra', 'cias']]));
// ninguna sílaba se pisa con la que sigue
events.forEach((e, i) => { const nx = events[i + 1]; if (nx) e.len = Math.max(1, Math.min(e.len, nx.step - e.step)); });
// ajustes de las notas largas
const fix = (step, len) => { const e = events.find((x) => x.step === step); if (e) e.len = len; };
fix(30 * 16, 15); fix(31 * 16, 15); fix(32 * 16, 7); fix(32 * 16 + 8, 7); fix(33 * 16 + 12, 3); fix(42 * 16, 12); fix(43 * 16, 5); fix(43 * 16 + 5, 11);

export const VOICE = events;
export const LINES = lines.map((l) => ({
  ...l,
  start: events[l.first].step * STEP,
  end: (events[l.last].step + events[l.last].len) * STEP,
}));

// por paso, para programar el audio sin recorrer todo
export const VOICE_BY_STEP = new Map();
for (const e of events) { if (!VOICE_BY_STEP.has(e.step)) VOICE_BY_STEP.set(e.step, []); VOICE_BY_STEP.get(e.step).push(e); }

// la letra que se ve en pantalla en el momento t: la línea activa y cuánto de ella ya se cantó
export function lyricAt(t) {
  let li = LINES.findIndex((l) => t >= l.start - 0.8 && t < l.end + 0.6);
  if (li < 0) return null;
  // si dos líneas se pisan, queda la que ya empezó a cantarse
  const next = LINES[li + 1];
  if (next && t >= next.start - 0.15) li++;
  const line = LINES[li];
  let sung = 0;
  for (let i = line.first; i <= line.last; i++) if (t >= events[i].step * STEP - 0.02) sung = i - line.first + 1;
  let text = '', cut = 0, count = 0;
  line.words.forEach((w, wi) => {
    if (wi) text += ' ';
    w.forEach((s) => { text += s; count++; if (count <= sung) cut = text.length; });
  });
  return { text, cut, line: li };
}
