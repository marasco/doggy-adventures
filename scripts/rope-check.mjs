import { CFG, createRun, stepRun, multOfStreak } from '../src/games/cat-rope/runner.js';
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const DT = 1 / 120;
const quiet = (seed) => { const r = createRun(seed); r.nextX = 1e9; return r; };
const run = (r, n, input = {}) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepRun(r, input, DT)); return ev; };

check('multiplicador de racha', multOfStreak(0) === 1 && multOfStreak(10) === 2 && multOfStreak(30) === 4 && multOfStreak(99) === CFG.maxMult);
{
  // 5 gatos seguidos: premio y el gordo retrocede
  const r = quiet(1); r.gap = 5;
  for (let i = 0; i < 5; i++) r.cats.push({ id: i, x: r.x - 1 - i * 0.1, speed: 3, group: 0, color: 0, done: false });
  const ev = run(r, 2);
  check('5 gatos seguidos dan premio una sola vez', r.score === 5 && r.streak === 5 && ev.filter((e) => e === 'streak:5').length === 1 && r.gap > 5);
}
{
  const r = quiet(2); r.streak = 7;
  r.cats.push({ id: 1, x: r.x + 0.3, speed: 3, group: 0, color: 0, done: false });
  const ev = run(r, 5);
  check('tropezar corta la racha', ev.includes('stumble') && r.streak === 0);
}
{
  // pescado común: aleja al gordo; dorado: imparable y atraviesa gatos sumando
  const r = quiet(3); r.gap = 4; r.y = CFG.fishHeight; r.grounded = false; r.vy = 0;
  r.items.push({ id: 1, x: r.x, speed: 3, kind: 'fish', done: false });
  const ev = run(r, 1);
  check('pescado común: +distancia', ev.includes('fish') && r.gap > 4);
  const q = quiet(4); q.y = CFG.fishHeight; q.grounded = false;
  q.items.push({ id: 1, x: q.x, speed: 3, kind: 'golden', done: false });
  check('pescado dorado da escudo', run(q, 1).includes('golden') && q.shield > 4);
  const q2 = quiet(5); q2.shield = 3;
  q2.cats.push({ id: 1, x: q2.x + 0.3, speed: 3, group: 0, color: 0, done: false });
  const e2 = run(q2, 5);
  check('imparable: atraviesa el gato sin tropezar y suma', e2.includes('smash') && !e2.includes('stumble') && q2.score === 1 && q2.stun === 0);
  const q3 = quiet(6); q3.shield = 0.01;
  check('el escudo se acaba', run(q3, 5).includes('shield_end') && q3.shield === 0);
}
{
  const r = quiet(7); r.y = 1.2; r.grounded = false; r.vy = 0;
  r.cats.push({ id: 1, x: r.x + 0.05, speed: 3, group: 0, color: 0, done: false });
  r.y = 2.5; // alto: sin cerca
  const ev = run(r, 3);
  check('salto alto no es justo', ev.includes('coin') && !ev.includes('close'));
}
{
  // la simulación completa sigue andando y los pescados aparecen
  const r = createRun(11); let seen = new Set(); let caught = false;
  for (let i = 0; i < 120 * 120 && !caught; i++) { for (const f of r.items) seen.add(f.id); const ev = stepRun(r, { jumpPressed: i % 70 === 0 }, DT); if (ev.includes('caught')) caught = true; }
  check('se generan pescados', seen.size > 3);
  check('la lista de pescados se limpia', r.items.length < 30);
}
process.exit(ok ? 0 : 1);
