import { createRun, stepRun, CFG, progress } from '../src/games/shark-sea/swim.js';

const DT = 1 / 120;
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// Bot: mira lo que viene (tiburones y medusas), toma el próximo cruce y pasa a un carril libre antes de que llegue,
// con retraso humano (segundos). Resuelve de a un cruce por vez (siempre hay >0,6 s entre uno y otro).
function play(seed, { reaction = 0, maxSeconds = 600, idle = false } = {}) {
  const run = createRun(seed);
  let pending = null; // { at, lane }
  let dodged = 0;
  const jellyHits = { jelly: 0, shark: 0 };
  while (!run.dead && run.t < maxSeconds) {
    const input = { up: false, down: false };
    if (!idle) {
      // eventos futuros: { tau: segundos hasta cruzar a doggy, blocked: carriles que tapa }
      const evs = [];
      for (const s of run.sharks) if (!s.done) evs.push({ tau: (s.x - run.x) / (run.speed + s.speed), lanes: [s.lane] });
      for (const j of run.jellies) {
        const tau = (j.x - run.x) / (run.speed + j.speed);
        const lc = j.lane - j.vy * tau; // dónde va a estar al cruzarse
        evs.push({ tau, lanes: [0, 1, 2].filter((l) => Math.abs(l - lc) < CFG.hitLane + 0.15) });
      }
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
  if (run.hit) jellyHits[run.hit.kind]++;
  return { t: run.t, dead: run.dead, score: run.score, x: run.x, dodged, hit: run.hit?.kind };
}

const perfect = Array.from({ length: 10 }, (_, i) => play(10 + i));
check(`bot perfecto sobrevive 10 min en 10 mares (murió ${perfect.filter((r) => r.dead).length})`, perfect.every((r) => !r.dead));
check('puntos = tiburones esquivados', perfect.every((r) => r.score === r.dodged));
let maxJ = 0;
{ const r = createRun(2); let seen = new Set(); while (r.t < 120) { stepRun(r, {}, DT); r.dead = false; r.jellies.forEach((j) => seen.add(j.id)); } maxJ = seen.size; }
check(`aparecen medusas (${maxJ} en 2 minutos) y suben desde abajo`, maxJ > 5 && (() => { const r = createRun(2); let j; while (!(j = r.jellies[0])) { stepRun(r, {}, DT); r.dead = false; } const l0 = j.lane; for (let i = 0; i < 240; i++) { stepRun(r, {}, DT); r.dead = false; } return l0 > 3 && j.lane < l0; })());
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
process.exit(ok ? 0 : 1);
