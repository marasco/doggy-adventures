// Dog Jackson: lógica pura de un juego de ritmo (sin DOM ni audio). El tiempo de la canción va en segundos.
// La canción es original (funk-pop sintetizado) y la partitura de flechas sale de su misma estructura.

export const BPM = 112;
export const STEP = 60 / BPM / 4; // una semicorchea
export const BAR = STEP * 16;
export const BARS = 44;
export const LENGTH = BARS * BAR; // segundos
export const DIRS = ['left', 'down', 'up', 'right'];
export const WINDOWS = { perfect: 0.07, great: 0.12, ok: 0.18 };
export const POINTS = { perfect: 300, great: 200, ok: 100 };
export const FALL = 1.7; // segundos que tarda una flecha en caer hasta la cuerda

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

const PATTERNS = {
  intro: [[0, 8], [0, 4, 8, 12], [0, 8], [0, 4, 8, 12]],
  estrofa: [[0, 4, 8, 12], [0, 4, 8, 11, 12], [0, 6, 10, 12], [0, 3, 6, 8, 12], [2, 4, 8, 12], [0, 4, 6, 8, 12]],
  estribillo: [[0, 4, 6, 8, 12, 14], [0, 2, 4, 8, 10, 12], [0, 4, 8, 10, 12, 14], [0, 3, 4, 8, 11, 12]],
  estrofa2: [[0, 4, 8, 12], [0, 3, 6, 8, 12], [0, 4, 8, 10, 12], [0, 6, 8, 12, 14], [2, 4, 8, 12], [0, 4, 6, 8, 12]],
  puente: [[0, 8], [0, 4, 8, 12], [0, 4, 8, 10, 12, 14], [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]],
  final: [[0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], [0, 2, 4, 6, 8, 10, 12, 13, 14], [0, 3, 4, 6, 8, 11, 12, 14]],
  cierre: [[0, 4, 8, 12], [0]],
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
      notes.push({ t: (bar * 16 + s) * STEP, dir: d, state: 'wait', judge: null });
    }
  }
  notes.forEach((n, i) => (n.id = i));
  return notes;
}

export function createDance(notes = buildChart()) {
  return {
    notes,
    time: -4, score: 0, combo: 0, maxCombo: 0,
    counts: { perfect: 0, great: 0, ok: 0, miss: 0 },
    last: null, // { judge, dir, t }
    done: false,
    events: [],
  };
}

const mult = (combo) => Math.min(4, 1 + Math.floor(combo / 10));

function register(g, judge, note, at) {
  g.counts[judge]++;
  if (judge === 'miss') g.combo = 0;
  else {
    g.combo++;
    g.maxCombo = Math.max(g.maxCombo, g.combo);
    g.score += POINTS[judge] * mult(g.combo);
  }
  note.state = judge === 'miss' ? 'missed' : 'hit';
  note.judge = judge;
  g.last = { judge, dir: note.dir, t: at };
  g.events.push({ name: judge, dir: note.dir, id: note.id });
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
  for (const n of g.notes) {
    if (n.state === 'wait' && time - n.t > WINDOWS.ok) register(g, 'miss', n, time);
    if (n.t > time) break;
  }
  if (!g.done && time > LENGTH + 1.5) { g.done = true; g.events.push({ name: 'end' }); }
}

export function summary(g) {
  const c = g.counts;
  const total = g.notes.length;
  const acc = total ? (c.perfect + c.great * 0.7 + c.ok * 0.4) / total : 0;
  const rating = acc >= 0.92 ? 'S' : acc >= 0.78 ? 'A' : acc >= 0.55 ? 'B' : 'C';
  const coins = { S: 15, A: 10, B: 6, C: 3 }[rating];
  return { acc, rating, coins, total };
}
