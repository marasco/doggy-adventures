// Dog Jackson: lógica pura de un juego de ritmo (sin DOM ni audio). El tiempo de la canción va en segundos.
// La canción es original (funk-pop sintetizado) y la partitura de flechas sale de su misma estructura.

export const BPM = 112;
export const STEP = 60 / BPM / 4; // una semicorchea
export const BAR = STEP * 16;
export const BARS = 44;
export const LENGTH = BARS * BAR; // segundos
export const DIRS = ['left', 'down', 'up', 'right'];
export const WINDOWS = { perfect: 0.14, great: 0.22, ok: 0.34 };
export const POINTS = { perfect: 300, great: 200, ok: 100 };
export const GOLDEN_EVERY = 13; // 1 de cada 13 flechas es dorada (vale x3 y llena la fiebre)
export const FEVER_LEN = 8; // segundos que dura la fiebre
export const FEVER_GAIN = { perfect: 0.08, great: 0.05, ok: 0.025, miss: -0.1 };
export const PERFECT_RUN = 10; // cada 10 perfectos seguidos hay premio
export const RUN_BONUS = 500;
export const FULL_COMBO_BONUS = 2000;
export const FALL = 2.6; // segundos que tarda una flecha en caer hasta la cuerda

// compases: 0-1 cuenta, 2-5 intro, 6-13 estrofa, 14-21 estribillo, 22-29 estrofa 2, 30-33 puente, 34-41 final, 42-43 cierre
export const SECTIONS = [
  { name: 'cuenta', from: 0, to: 2 },
  { name: 'intro', from: 2, to: 6 },
  { name: 'estrofa', from: 6, to: 14 },
  { name: 'estribillo', from: 14, to: 22 },
  { name: 'estrofa2', from: 22, to: 30 },
  { name: 'puente', from: 30, to: 34 },
  { name: 'final', from: 34, to: 42 },
  { name: 'cierre', from: 42, to: 44 },
];
export const sectionAt = (bar) => SECTIONS.find((s) => bar >= s.from && bar < s.to) || SECTIONS[SECTIONS.length - 1];

// patrones por compás (posiciones en semicorcheas). Pensados para que se pueda seguir el ritmo sin apuro: sobre todo negras y alguna corchea.
const PATTERNS = {
  intro: [[0, 8], [0, 8], [0, 8], [0, 4, 8, 12]],
  estrofa: [[0, 8], [0, 4, 8, 12], [0, 8], [0, 8, 12], [0, 4, 8], [0, 8]],
  estribillo: [[0, 4, 8, 12], [0, 8], [0, 4, 8, 12], [0, 8, 12]],
  estrofa2: [[0, 8], [0, 4, 8, 12], [0, 8], [0, 8, 12], [0, 4, 8], [0, 8]],
  puente: [[0, 8], [0, 8], [0, 4, 8, 12], [0, 8, 12]],
  final: [[0, 4, 8, 12], [0, 8, 12], [0, 4, 8, 12], [0, 8]],
  cierre: [[0, 8], [0]],
};

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// la partitura: siempre la misma (es una canción), con flechas que siguen la frase en vez de ser al azar
export function buildChart(seed = 1983) {
  const rng = mulberry32(seed);
  const notes = [];
  let last = 3, run = 0;
  for (let bar = 2; bar < BARS; bar++) {
    const sec = sectionAt(bar);
    const pats = PATTERNS[sec.name];
    let pat;
    if (sec.name === 'puente') pat = bar === 33 ? pats[3] : pats[Math.min(pats.length - 2, bar - 30)];
    else if (sec.name === 'cierre') pat = bar === 42 ? pats[0] : pats[1];
    else if (sec.name === 'intro') pat = pats[bar - 2];
    else pat = pats[Math.floor(rng() * pats.length)];
    for (const s of pat) {
      let d = Math.floor(rng() * 4);
      if (d === last) { run++; if (run >= 2) d = (d + 1 + Math.floor(rng() * 3)) % 4; } else run = 0;
      last = d;
      notes.push({ t: (bar * 16 + s) * STEP, dir: d, state: 'wait', judge: null, golden: false });
    }
  }
  notes.forEach((n, i) => { n.id = i; n.golden = i % GOLDEN_EVERY === GOLDEN_EVERY - 1; }); // el azar de las flechas no cambia: las doradas salen del orden
  return notes;
}

export function createDance(notes = buildChart()) {
  return {
    notes,
    time: -4, score: 0, combo: 0, maxCombo: 0,
    counts: { perfect: 0, great: 0, ok: 0, miss: 0 },
    fever: { meter: 0, active: false, until: 0, count: 0 }, perfectRun: 0, bonus: 0, runs: 0,
    last: null, // { judge, dir, t }
    done: false,
    events: [],
  };
}

const mult = (combo) => Math.min(4, 1 + Math.floor(combo / 10));

function register(g, judge, note, at) {
  g.counts[judge]++;
  const f = g.fever;
  if (judge === 'miss') { g.combo = 0; g.perfectRun = 0; }
  else {
    g.combo++;
    g.maxCombo = Math.max(g.maxCombo, g.combo);
    g.score += POINTS[judge] * mult(g.combo) * (f.active ? 2 : 1) * (note.golden ? 3 : 1);
    if (judge === 'perfect') {
      g.perfectRun++;
      if (g.perfectRun % PERFECT_RUN === 0) { g.score += RUN_BONUS; g.bonus += RUN_BONUS; g.runs++; g.events.push({ name: 'run', n: g.perfectRun }); }
    } else g.perfectRun = 0;
  }
  if (!f.active) {
    const before = f.meter;
    f.meter = Math.max(0, Math.min(1, f.meter + FEVER_GAIN[judge] + (note.golden && judge !== 'miss' ? 0.1 : 0)));
    if (before < 1 && f.meter >= 1) g.events.push({ name: 'feverReady' });
  }
  note.state = judge === 'miss' ? 'missed' : 'hit';
  note.judge = judge;
  g.last = { judge, dir: note.dir, t: at };
  g.events.push({ name: judge, dir: note.dir, id: note.id });
}

// activa la fiebre (si la barra está llena): durante FEVER_LEN segundos todo vale el doble
export function activateFever(g, at = g.time) {
  const f = g.fever;
  if (g.done || f.active || f.meter < 1) return false;
  f.active = true; f.until = at + FEVER_LEN; f.count++;
  g.events.push({ name: 'fever' });
  return true;
}

// el jugador toca una dirección en el tiempo `at` de la canción
export function press(g, dir, at = g.time) {
  if (g.done) return null;
  let best = null;
  for (const n of g.notes) {
    if (n.state !== 'wait' || n.dir !== dir) continue;
    const d = Math.abs(n.t - at);
    if (d > WINDOWS.ok) { if (n.t > at) break; continue; }
    best = { n, d }; // la más vieja que todavía se puede tocar
    break;
  }
  if (!best) { g.events.push({ name: 'empty', dir }); return null; }
  const judge = best.d <= WINDOWS.perfect ? 'perfect' : best.d <= WINDOWS.great ? 'great' : 'ok';
  register(g, judge, best.n, at);
  return judge;
}

// avanza el reloj: las flechas que pasaron la cuerda sin tocarse son fallos
export function update(g, time) {
  g.time = time;
  const f = g.fever;
  if (f.active) {
    f.meter = Math.max(0, (f.until - time) / FEVER_LEN);
    if (time >= f.until) { f.active = false; f.meter = 0; g.events.push({ name: 'feverEnd' }); }
  }
  for (const n of g.notes) {
    if (n.state === 'wait' && time - n.t > WINDOWS.ok) register(g, 'miss', n, time);
    if (n.t > time) break;
  }
  if (!g.done && time > LENGTH + 1.5) { g.done = true; g.events.push({ name: 'end' }); }
}

export function summary(g) {
  const c = g.counts;
  const total = g.notes.length;
  const acc = total ? (c.perfect + c.great * 0.8 + c.ok * 0.55) / total : 0;
  const rating = acc >= 0.8 ? 'S' : acc >= 0.55 ? 'A' : acc >= 0.3 ? 'B' : 'C';
  const coins = { S: 15, A: 10, B: 6, C: 3 }[rating];
  const fullCombo = total > 0 && c.miss === 0 && c.perfect + c.great + c.ok === total;
  return { acc, rating, coins: coins + (fullCombo ? 5 : 0), total, fullCombo };
}
