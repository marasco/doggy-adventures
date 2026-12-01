import { createRun, stepRun, CFG, progress } from '../src/games/shark-sea/swim.js';

const DT = 1 / 120;
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// Bot: mira los tiburones que vienen y pasa a un carril libre antes de que lleguen, con retraso humano (segundos).
function play(seed, { reaction = 0, maxSeconds = 600, idle = false } = {}) {
  const run = createRun(seed);
  let pending = null; // { at, lane }
  let dodged = 0;
  while (!run.dead && run.t < maxSeconds) {
    const input = { up: false, down: false };
    if (!idle) {
      const rel = (s) => (s.x - run.x) / (run.speed + s.speed); // segundos hasta cruzarse
      const threat = run.sharks.filter((s) => !s.done && rel(s) > -0.2 && rel(s) < 2.0);
      const lanesBlocked = new Set(threat.filter((s) => rel(s) < 2.0).map((s) => s.lane));
      if (!pending && lanesBlocked.has(run.target)) {
        // ir al carril libre más cercano
        const free = [0, 1, 2].filter((l) => !lanesBlocked.has(l)).sort((a, b) => Math.abs(a - run.target) - Math.abs(b - run.target))[0];
        if (free !== undefined) pending = { at: run.t + reaction, lane: free };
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
  return { t: run.t, dead: run.dead, score: run.score, x: run.x, dodged };
}

const perfect = Array.from({ length: 10 }, (_, i) => play(10 + i));
check(`bot perfecto sobrevive 10 min en 10 mares (murió ${perfect.filter((r) => r.dead).length})`, perfect.every((r) => !r.dead));
check('puntos = tiburones esquivados', perfect.every((r) => r.score === r.dodged));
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
