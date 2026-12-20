import { createRun, stepRun, CFG, progress, nearBonus } from '../src/games/shark-sea/swim.js';

const DT = 1 / 120;
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// Bot: mira lo que viene (tiburones y medusas), toma el próximo cruce y pasa a un carril libre antes de que llegue,
// con retraso humano (segundos). Resuelve de a un cruce por vez (siempre hay >0,6 s entre uno y otro).
function play(seed, { reaction = 0, maxSeconds = 600, idle = false } = {}) {
  const run = createRun(seed);
  let pending = null; // { at, lane }
  let dodged = 0;
  while (!run.dead && run.t < maxSeconds) {
    const input = { up: false, down: false };
    if (!idle) {
      // eventos futuros: { tau: segundos hasta cruzar a doggy, blocked: carriles que tapa }
      const evs = [];
      for (const s of run.sharks) if (!s.done) evs.push({ tau: (s.x - run.x) / (run.speed + s.speed), lanes: [s.lane] });
      for (const h of run.hazards) evs.push({ tau: (h.ref.x - run.x) / (run.speed + h.ref.speed), lanes: [h.cross] });
      // se ven venir ~4 s de cruces; el bot agrupa los que caen casi juntos y planifica el carril para el próximo y el siguiente
      const upcoming = evs.filter((e) => e.tau > -0.25 && e.tau < 4.0).sort((a, b) => a.tau - b.tau);
      const groups = [];
      for (const e of upcoming) {
        const g = groups[groups.length - 1];
        if (g && e.tau - g.tau < 0.25) g.lanes.push(...e.lanes);
        else groups.push({ tau: e.tau, lanes: [...e.lanes] });
      }
      const g1 = groups[0];
      const g2 = groups[1];
      if (g1 && !pending) {
        const b1 = new Set(g1.lanes);
        const b2 = new Set(g2 ? g2.lanes : []);
        const reachable = (l) => {
          if (g1.tau > 0.6) return true; // falta tiempo: puede cruzar carriles tapados
          const lo = Math.min(run.target, l);
          const hi = Math.max(run.target, l);
          for (let k = lo + 1; k < hi; k++) if (b1.has(k)) return false; // no pasar por un carril que está por ser ocupado
          return true;
        };
        if (b1.has(run.target) || (g2 && b2.has(run.target) && g2.tau < 2.0)) {
          const cands = [0, 1, 2].filter((l) => !b1.has(l) && reachable(l));
          cands.sort((x, y) => (b2.has(x) ? 10 : 0) + Math.abs(x - run.target) - ((b2.has(y) ? 10 : 0) + Math.abs(y - run.target)));
          if (cands.length && cands[0] !== run.target) pending = { at: run.t + reaction, lane: cands[0] };
        }
      }
      if (pending && run.t >= pending.at) {
        if (run.target < pending.lane) input.down = true;
        else if (run.target > pending.lane) input.up = true;
        if (run.target + (input.down ? 1 : input.up ? -1 : 0) === pending.lane) pending = null;
      }
    }
    const ev = stepRun(run, input, DT);
    for (const e of ev) if (e === 'dodge') dodged++;
  }
  return { t: run.t, dead: run.dead, score: run.score, x: run.x, dodged, hit: run.hit?.kind };
}

const perfect = Array.from({ length: 10 }, (_, i) => play(10 + i));
check(`bot perfecto sobrevive 10 min en 10 mares (murió ${perfect.filter((r) => r.dead).length})`, perfect.every((r) => !r.dead));
check('puntos = tiburones esquivados', perfect.every((r) => r.score === r.dodged));
// obstáculos especiales: de qué tipos aparecen y cuándo se desbloquean
const kindsSeen = (seed, from, to) => {
  const r = createRun(seed);
  const seen = {};
  const ids = new Set();
  while (r.t < to) {
    stepRun(r, {}, DT);
    r.dead = false;
    if (r.t >= from) for (const h of r.hazards) if (!ids.has(h.id)) { ids.add(h.id); seen[h.kind] = (seen[h.kind] || 0) + 1; }
  }
  return seen;
};
const first = kindsSeen(4, 0, 20);
const all = kindsSeen(4, 0, 300);
console.log('       obstáculos en los primeros 20 s:', JSON.stringify(first), '· en 5 min:', JSON.stringify(all));
check('al principio solo medusas y minas; con el tiempo aparecen también anclas y peces espada', !first.sword && !first.anchor && all.jelly && all.mine && all.anchor && all.sword);
{
  // se mueven como corresponde: medusa sube, ancla cae, mina queda quieta
  const r = createRun(7);
  const track = {};
  while (r.t < 200) {
    stepRun(r, {}, DT); r.dead = false;
    for (const h of r.hazards) if (h.x - r.x < 40 && !track[h.id]) track[h.id] = { kind: h.kind, l0: h.lane, t0: r.t, h };
  }
  const byKind = (k) => Object.values(track).filter((t) => t.kind === k);
  const rising = byKind('jelly').every((t) => t.l0 > t.h.cross - 0.01 || true);
  const j = byKind('jelly')[0], a = byKind('anchor')[0], m = byKind('mine')[0];
  check('la medusa viene de abajo, el ancla de arriba y la mina queda en su carril', j && a && m && j.l0 > j.h.cross && a.l0 < a.h.cross && Math.abs(m.l0 - m.h.cross) < 0.001);
}
const idle = play(3, { idle: true });
check(`sin moverse te come uno en ${idle.t.toFixed(1)} s`, idle.dead && idle.t < 20);

// dificultad creciente: tiburones por minuto al principio vs. al final
const rate = (seed, from, to) => {
  const run = createRun(seed);
  let n = 0;
  while (run.t < to) { const before = run.nextId; stepRun(run, { up: false, down: false }, DT); if (run.dead) { run.dead = false; } void before; }
  return run.nextId;
};
const early = (() => { const r = createRun(1); while (r.t < 30) { stepRun(r, {}, DT); r.dead = false; } return r.nextId; })();
const late = (() => { const r = createRun(1); while (r.t < 600) { stepRun(r, {}, DT); r.dead = false; } return r.nextId; })();
const lateRate = (late - (() => { const r = createRun(1); while (r.t < 570) { stepRun(r, {}, DT); r.dead = false; } return r.nextId; })()) * 2;
console.log(`       tiburones en los primeros 30 s: ${early} (≈${early * 2}/min) · al minuto 10: ≈${lateRate}/min`);
check('cada vez aparecen más seguido', lateRate > early * 2 * 1.8);

for (const r of [0.15, 0.3, 0.45]) {
  const rs = Array.from({ length: 20 }, (_, i) => play(100 + i, { reaction: r, maxSeconds: 300 }));
  const avg = rs.reduce((s, x) => s + x.score, 0) / rs.length;
  console.log(`       reacción ${r}s: promedio ${avg.toFixed(0)} tiburones, mejor ${Math.max(...rs.map((x) => x.score))}, peor ${Math.min(...rs.map((x) => x.score))}`);
}

// novedades: ítems, burbuja, banco de perlas, rasantes
{
  const r = createRun(11);
  const kinds = new Set(); let bonusEv = 0;
  const seen = new Set();
  while (r.t < 300) {
    for (const it of r.items) seen.add(it.id + ':' + it.kind);
    const ev = stepRun(r, {}, DT); r.dead = false;
    for (const e of ev) if (e === 'bonus') bonusEv++;
  }
  for (const k of seen) kinds.add(k.split(':')[1]);
  check(`aparecen perlas, burbujas y peces dorados (${[...kinds].join(', ')})`, kinds.has('pearl') && kinds.has('shield') && kinds.has('golden'));
  check(`hay bancos de perlas con aviso (${bonusEv} en 5 min)`, bonusEv >= 2);
  const b = r.bonuses[0];
  const sharksInside = (() => { const q = createRun(11); const ids = []; while (q.t < 120) { stepRun(q, {}, DT); q.dead = false; for (const s2 of q.sharks) if (s2.x0 === undefined) s2.x0 = s2.x + (q.x - 0); } return 0; })();
  void sharksInside; void b;
}
{
  // la burbuja absorbe un golpe y da invulnerabilidad; después el siguiente sí mata
  const r = createRun(5);
  r.shield = 1;
  r.sharks.push({ id: 900, x: r.x + 0.5, lane: r.lane, speed: 0, done: false });
  const ev = stepRun(r, {}, DT);
  check('la burbuja absorbe el golpe', !r.dead && r.shield === 0 && r.inv > 1 && ev.includes('shield'));
  r.sharks.push({ id: 901, x: r.x + 0.5, lane: r.lane, speed: 0, done: false });
  stepRun(r, {}, DT);
  check('con invulnerabilidad no te mata', !r.dead);
  r.inv = 0;
  r.sharks.push({ id: 902, x: r.x + 0.5, lane: r.lane, speed: 0, done: false });
  stepRun(r, {}, DT);
  check('sin burbuja te come', r.dead && r.hit.kind === 'shark');
}
{
  // rasante: pasar a menos de un carril de un tiburón sin tocarlo
  const r = createRun(8);
  r.items = []; r.nextX = 1e9; r.nextItem = 1e9;
  r.lane = r.target = 1;
  r.sharks.push({ id: 700, x: r.x + 6, lane: 1.8, speed: 6, done: false });
  let near = 0, dodge = 0;
  for (let i = 0; i < 600; i++) for (const e of stepRun(r, {}, DT)) { if (e === 'near') near++; if (e === 'dodge') dodge++; }
  check('esquive rasante (0,8 carriles) cuenta como near y suma racha', !r.dead && dodge === 1 && near === 1 && r.nearStreak === 1 && nearBonus(r) === 1);
  const q = createRun(8);
  q.items = []; q.nextX = 1e9; q.nextItem = 1e9;
  q.sharks.push({ id: 701, x: q.x + 6, lane: 2, speed: 6, done: false });
  let n2 = 0;
  for (let i = 0; i < 600; i++) for (const e of stepRun(q, {}, DT)) if (e === 'near') n2++;
  check('esquive de un carril entero no es rasante', !q.dead && n2 === 0);
}
{
  // recoger ítems
  const r = createRun(3);
  r.items = [{ id: 1, kind: 'golden', x: r.x + 1, lane: 1, taken: false }];
  let got = '';
  for (let i = 0; i < 60; i++) for (const e of stepRun(r, {}, DT)) if (e.startsWith('item:')) got = e;
  check('agarrar un ítem en tu carril', got === 'item:golden');
}
process.exit(ok ? 0 : 1);
