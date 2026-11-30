import { createLavaLevel, createLava, stepLava, burned, CFG } from '../src/games/lava-rush/lava.js';
import { createDog, stepDog, CFG as PHYS } from '../src/games/dachshund-jump/physics.js';

const DT = 1 / 120;
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// Bot: camina a la derecha y salta al llegar al borde del techo, con error humano (retraso en segundos).
// Devuelve cuántos edificios alcanzó y cuánto duró.
function play(seed, { jitter = 0, lavaOn = true, maxSeconds = 600, idle = false } = {}) {
  const level = createLavaLevel(seed);
  const dog = createDog(level);
  const lava = createLava();
  let rng = seed ^ 0x9e3779b9;
  const rnd = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  let reached = 0;
  let t = 0;
  let delay = rnd() * jitter;
  let died = false;
  while (t < maxSeconds) {
    t += DT;
    level.ensure(dog.x + 70);
    let jumpPressed = false;
    let jumpHeld = false;
    if (!idle && dog.grounded >= 0) {
      const b = level.buildings[dog.grounded];
      if (dog.u > b.w / 2 - 0.35 - jitter * PHYS.walk * 0.5 + delay) {
        jumpPressed = true;
        delay = (rnd() - 0.5) * jitter * PHYS.walk;
      }
    }
    if (!idle) jumpHeld = dog.grounded < 0 || jumpPressed;
    const events = stepDog(dog, level, { x: idle ? 0 : 1, jumpHeld, jumpPressed }, t, DT);
    for (const ev of events) if (ev.startsWith('land:')) reached = Math.max(reached, +ev.slice(5));
    if (lavaOn) {
      stepLava(lava, dog.y, reached, DT);
      if (burned(lava, dog.y)) { died = true; break; }
    } else if (dog.y < 0) { died = true; break; } // sin lava: ¿se puede llegar siempre?
  }
  return { reached, t, died };
}

// 1) los edificios siempre se pueden alcanzar (sin lava)
let fails = 0;
for (let s = 1; s <= 20; s++) if (play(s, { lavaOn: false, maxSeconds: 400 }).died) fails++;
check(`sin lava, un bot perfecto llega lejos en 20 niveles (cayó en ${fails})`, fails === 0);

// 2) con lava
const runs = (opts) => Array.from({ length: 20 }, (_, i) => play(100 + i, opts));
const avg = (a, f) => a.reduce((s, r) => s + f(r), 0) / a.length;
const perfect = runs({ jitter: 0 });
console.log(`       bot perfecto: ${avg(perfect, (r) => r.reached).toFixed(0)} edificios, murió ${perfect.filter((r) => r.died).length}/20, dura ${avg(perfect, (r) => r.t).toFixed(0)} s`);
const idle = play(7, { idle: true });
check(`sin moverse te quemás en ${idle.t.toFixed(1)} s`, idle.died && idle.t < 30 && idle.t > 5);
for (const j of [0.15, 0.3]) {
  const r = runs({ jitter: j });
  console.log(`       error ±${j}: promedio ${avg(r, (x) => x.reached).toFixed(0)} edificios, mejor ${Math.max(...r.map((x) => x.reached))}, peor ${Math.min(...r.map((x) => x.reached))}`);
}
const first = play(5, { jitter: 0, maxSeconds: 25 });
check('el bot perfecto sobrevive los primeros 25 s', !first.died);
console.log(`       lava: ${CFG.lavaSpeedMin}→${CFG.lavaSpeedMax} m/s`);
process.exit(ok ? 0 : 1);
