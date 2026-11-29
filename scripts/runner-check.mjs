import { createRun, stepRun, CFG, progress } from '../src/games/cat-rope/runner.js';

const DT = 1 / 120;
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// Bot: salta cuando el centro del próximo grupo está a (tiempo en el aire / 2) de distancia, con error humano.
function play(seed, jitter, maxSeconds) {
  const run = createRun(seed);
  let rng = seed ^ 0x9e3779b9;
  const rnd = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  let delay = (rnd() - 0.5) * 2 * jitter;
  let target = -1;
  const air = (2 * CFG.jump) / CFG.gravity;
  while (!run.dead && run.t < maxSeconds) {
    let jump = false;
    const next = run.cats.find((c) => !c.done);
    if (next && run.grounded) {
      const grp = run.cats.filter((c) => c.group === next.group);
      const center = (grp[0].x + grp[grp.length - 1].x) / 2;
      if (next.group !== target) { target = next.group; delay = (rnd() - 0.5) * 2 * jitter; }
      const rel = run.speed + next.speed;
      if (center - run.x <= rel * (air / 2 + delay)) jump = true;
    }
    stepRun(run, { jumpPressed: jump }, DT);
  }
  return run;
}

let r = play(1, 0, 120);
check(`bot perfecto sobrevive 120 s (saltó ${r.score} gatos)`, !r.dead);
r = play(2, 0, 600);
check(`bot perfecto sobrevive 600 s (saltó ${r.score} gatos, velocidad ${r.speed.toFixed(1)})`, !r.dead);

// con error humano de ±jitter segundos: ¿cuánto dura? (debería ser difícil pero posible)
for (const jitter of [0.05, 0.1, 0.15, 0.25]) {
  const scores = [];
  for (let s = 10; s < 40; s++) scores.push(play(s, jitter, 300).score);
  scores.sort((a, b) => a - b);
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  console.log(`error ±${jitter}s: promedio ${avg.toFixed(1)} gatos, mediana ${scores[15]}, mejor ${scores[29]}, peor ${scores[0]}`);
}

// sin saltar: tropezás con cada gato y el gato gordo te alcanza
const idle = createRun(3);
let stumbles = 0, caught = false;
while (!idle.dead && idle.t < 120) {
  const ev = stepRun(idle, {}, DT);
  stumbles += ev.filter((e) => e === 'stumble').length;
  caught = caught || ev.includes('caught');
}
check(`sin saltar: ${stumbles} tropezones y te alcanza el gato gordo (a los ${idle.t.toFixed(1)} s)`, caught && stumbles >= 2 && stumbles <= 6 && idle.score === 0);

// un tropezón solo NO mata, y la distancia se recupera de a poco
{
  const run = createRun(5);
  let minGap = run.gap, stumbled = 0;
  const air = (2 * CFG.jump) / CFG.gravity;
  while (!run.dead && run.t < 90) {
    const next = run.cats.find((c) => !c.done);
    let jump = false;
    if (next && run.grounded && next.group !== 0) { // no salta el primer grupo: tropieza a propósito
      const grp = run.cats.filter((c) => c.group === next.group);
      const center = (grp[0].x + grp[grp.length - 1].x) / 2;
      if (center - run.x <= (run.speed + next.speed) * (air / 2)) jump = true;
    }
    const ev = stepRun(run, { jumpPressed: jump }, DT);
    stumbled += ev.filter((e) => e === 'stumble').length;
    minGap = Math.min(minGap, run.gap);
  }
  check(`un tropezón no mata (distancia mínima ${minGap.toFixed(1)}, tropezones ${stumbled})`, !run.dead && stumbled >= 1 && minGap > CFG.catchGap + 2);
  check(`y la distancia se recupera (${run.gap.toFixed(1)} a los 90 s)`, run.gap > minGap + 3);
}

// cada gato saltado da exactamente un 'coin'
const run = createRun(4);
let coins = 0;
for (let k = 0; k < 120 / DT && !run.dead; k++) {
  const next = run.cats.find((c) => !c.done);
  const jump = next && run.grounded && next.x - run.x <= (run.speed + next.speed) * 0.39;
  coins += stepRun(run, { jumpPressed: jump }, DT).filter((e) => e === 'coin').length;
}
check(`monedas = puntos (${coins} = ${run.score})`, coins === run.score && coins > 0);
check('la dificultad sube', progress(run) > 0.2 && run.speed > CFG.speedMin);
process.exit(ok ? 0 : 1);
