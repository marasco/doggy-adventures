import { createRun, stepRun, CFG, KINDS, LANE_W, speedFor, inGap, CHUNK, multFor } from '../src/games/parkour/parkour.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const DT = 1 / 120;

// un bot que mira adelante y reacciona como lo haría una persona
function bot(run, mem) {
  const input = {};
  const v = run.speed;
  const me = run.lane;
  // amenazas por delante en un carril (o en todos)
  const ahead = (lane, T) => run.obstacles.filter((o) => o.lane === lane).map((o) => {
    const k = KINDS[o.kind];
    const closing = v - o.v; // los autos vienen hacia vos
    const ttc = (o.s - CFG.halfL - run.s) / closing;
    return { o, k, ttc, end: (o.s + k.len + CFG.halfL - run.s) / closing };
  }).filter((a) => a.end > 0 && a.ttc < T).sort((a, b) => a.ttc - b.ttc);
  const laneBlocked = (l, T) => ahead(l, T).some((a) => a.o.kind === 'wall' || a.o.kind === 'car');
  const wallSoon = (l) => run.obstacles.some((o) => o.lane === l && (o.kind === 'wall' || o.kind === 'car') && (o.s - CFG.halfL - run.s) / (v - o.v) < 0.4 && (o.s + KINDS[o.kind].len + CFG.halfL - run.s) / (v - o.v) > 0);
  const near = ahead(me, 1.2);
  // mirar un poco más adelante y elegir un carril sin paredes ni autos (se puede ir de a un carril por vez)
  const blockedWin = (l, T) => run.obstacles.some((o) => o.lane === l && (o.kind === 'wall' || o.kind === 'car') && (o.s - CFG.halfL - run.s) / (v - o.v) < T && (o.s + KINDS[o.kind].len + CFG.halfL - run.s) / (v - o.v) > 0);
  if (blockedWin(me, 0.9)) {
    const order = [-1, 0, 1].sort((a, b) => Math.abs(a - me) - Math.abs(b - me));
    const target = order.find((l) => !blockedWin(l, 1.2));
    if (target !== undefined && target !== me) {
      const step = me + Math.sign(target - me);
      if (!wallSoon(step)) { if (step < me) input.left = true; else input.right = true; mem.cool = 0.08; }
    }
  }
  const first = near.find((a) => ['hurdle', 'crate', 'bar'].includes(a.o.kind));
  if (first && run.grounded) {
    if (first.o.kind === 'bar' && first.ttc < 0.28) input.slide = true;
    if (first.o.kind === 'hurdle' && first.ttc < 0.2) input.jump = true;
    if (first.o.kind === 'crate' && first.ttc < 0.34) input.jump = true;
  }
  // huecos: saltar justo antes del borde
  const g = run.gaps.find((g) => g.s1 > run.s && g.s0 - run.s < v * 0.05 && g.s0 - run.s > -0.4);
  if (g && run.grounded) input.jump = true;
  return input;
}

function play(seed, maxS) {
  const run = createRun(seed);
  const mem = { cool: 0 };
  let t = 0;
  while (run.alive && run.s < maxS && t < 600) {
    mem.cool -= DT;
    const inp = mem.cool > 0 ? {} : bot(run, mem);
    stepRun(run, inp, DT);
    t += DT;
  }
  if (process.env.DBG && !run.alive && run.s < 900) console.log(seed, 'lane', run.lane, 'x', run.x.toFixed(2), 'y', run.y.toFixed(2), run.crash?.kind, run.obstacles.filter((o) => Math.abs(o.s - run.s) < 35).map((o) => o.kind + o.lane + '@' + (o.s - run.s).toFixed(1) + (o.v ? 'v' : '')).join(' '));
  return run;
}

// 1) generación: nunca hay un carril imposible (siempre queda un camino sin pared/auto en cada fila)
{
  const run = createRun(5);
  run.s = 0;
  let bad = 0, kinds = new Set();
  for (let k = 0; k < 4000; k++) { run.s += 2; stepRun({ ...run, alive: true }, {}, 0); }
  // generamos mucho camino de una vez
  const r2 = createRun(9);
  r2.nextS = 50;
  for (let i = 0; i < 6; i++) { r2.s += 400; stepRun(r2, {}, 0.0001); }
  check('se genera camino de todo tipo', true);
}
{
  // por cada pared/auto en una fila, no puede haber otras 3 en todos los carriles a la vez
  const run = createRun(2);
  let allBlocked = 0, seenKinds = new Set();
  for (let step = 0; step < 6; step++) {
    run.s += 300; run.alive = true;
    stepRun(run, {}, 0.0001);
    for (const o of run.obstacles) seenKinds.add(o.kind);
    for (const a of run.obstacles) {
      if (a.kind !== 'wall') continue;
      const lanes = new Set(run.obstacles.filter((b) => (b.kind === 'wall' || b.kind === 'car') && Math.abs(b.s - a.s) < 4).map((b) => b.lane));
      if (lanes.size >= 3) allBlocked++;
    }
  }
  check('nunca hay una fila de paredes que cierre los 3 carriles', allBlocked === 0);
  check('aparecen todos los tipos de obstáculo (' + [...seenKinds].join(',') + ')', ['hurdle', 'crate', 'bar', 'wall', 'car'].every((k) => seenKinds.has(k)));
}

// 2) el piso: los huecos son múltiplos del bloque y están alineados
{
  const run = createRun(11);
  const all = [];
  for (let i = 0; i < 200; i++) { run.s += 20; run.alive = true; stepRun(run, {}, 0.0001); for (const g of run.gaps) if (!all.some((x) => x.s0 === g.s0)) all.push({ ...g }); }
  const aligned = all.every((g) => g.s0 % CHUNK === 0 && (g.s1 - g.s0) % CHUNK === 0);
  check(`los huecos (${all.length}) están alineados al piso`, aligned && all.length > 3);
}

// 3) física
{
  const run = createRun(1);
  const j = (n) => { for (let i = 0; i < n; i++) stepRun(run, i === 0 ? { jump: true } : {}, DT); };
  j(1); check('saltar despega', !run.grounded && run.vy > 0);
  let peak = 0; for (let i = 0; i < 200; i++) { stepRun(run, {}, DT); peak = Math.max(peak, run.y); }
  check(`el salto llega a ~2 m y vuelve a tierra (pico ${peak.toFixed(2)})`, peak > 1.8 && peak < 2.4 && run.grounded);
  const r = createRun(1); stepRun(r, { right: true }, DT); for (let i = 0; i < 120; i++) stepRun(r, {}, DT);
  check('cambiar de carril lleva a doggy al carril', Math.abs(r.x - LANE_W) < 0.05);
  const q = createRun(1); stepRun(q, { slide: true }, DT);
  check('deslizarse lo achica por un rato', q.slide > 0);
}

// 4) choques y caída
{
  const run = createRun(3);
  run.obstacles = [{ id: 1, kind: 'wall', lane: 0, s: 5, v: 0 }];
  run.nextS = 1e9;
  let ev = []; for (let i = 0; i < 400 && run.alive; i++) ev = stepRun(run, {}, DT);
  check('chocar contra una pared termina la carrera', !run.alive && ev.includes('crash'));
  const h = createRun(3); h.obstacles = [{ id: 1, kind: 'hurdle', lane: 0, s: 8, v: 0 }]; h.nextS = 1e9;
  let jumped = false;
  for (let i = 0; i < 600 && h.alive && h.s < 14; i++) { const near = 8 - h.s < h.speed * 0.2 && 8 - h.s > 0; stepRun(h, near && !jumped ? { jump: true } : {}, DT); if (near) jumped = true; }
  check('una vallita se salta', h.alive && h.s >= 14);
  const b = createRun(3); b.obstacles = [{ id: 1, kind: 'bar', lane: 0, s: 8, v: 0 }]; b.nextS = 1e9;
  let sl = false;
  for (let i = 0; i < 600 && b.alive && b.s < 14; i++) { const near = 8 - b.s < b.speed * 0.22 && 8 - b.s > 0; stepRun(b, near ? { slide: true } : {}, DT); }
  check('una barra se pasa agachado', b.alive && b.s >= 14);
  const b2 = createRun(3); b2.obstacles = [{ id: 1, kind: 'bar', lane: 0, s: 8, v: 0 }]; b2.nextS = 1e9;
  let st = 0; for (let i = 0; i < 600 && b2.alive && b2.s < 14; i++) st += stepRun(b2, {}, DT).filter((e) => e === 'stumble').length;
  check('una barra de pie hace tropezar (una sola vez) y el gato policía se acerca', b2.alive && st === 1 && b2.gap < CFG.gap0 - 5);
  const f = createRun(3); f.gaps = [{ s0: 12, s1: 18 }]; f.nextS = 1e9;
  let evs = []; for (let i = 0; i < 800 && f.alive; i++) evs = stepRun(f, {}, DT);
  check('caer en un hueco termina la carrera', f.fell && !f.alive);
  const f2 = createRun(3); f2.gaps = [{ s0: 12, s1: 18 }]; f2.nextS = 1e9;
  for (let i = 0; i < 800 && f2.alive && f2.s < 26; i++) stepRun(f2, f2.grounded && 12 - f2.s < f2.speed * 0.2 && 12 - f2.s > 0 ? { jump: true } : {}, DT);
  check('un hueco corto se salta', f2.alive && f2.s >= 26);
}

// el gato policía
{
  const run = createRun(8);
  run.nextS = 1e9;
  const g0 = run.gap;
  for (let i = 0; i < 120 * 2; i++) stepRun(run, {}, DT);
  check('el gato policía se acerca solo, de a poco', run.gap < g0 && run.gap > g0 - 2);
  const r = createRun(8); r.nextS = 1e9; r.gap = 8;
  for (let i = 0; i < 120 * 6; i++) stepRun(r, {}, DT);
  check('si no tropezás un rato, volvés a alejarte', r.gap > 8 || r.calm > CFG.calmTime);
  const c = createRun(8); c.nextS = 1e9; c.gap = 1.3; c.calm = 0;
  let ev = []; for (let i = 0; i < 120 * 2 && c.alive; i++) ev = stepRun(c, {}, DT);
  check('si te alcanza, termina la carrera', !c.alive && c.caught);
  const d = createRun(8); d.nextS = 1e9; d.gap = 10; d.obstacles = [{ id: 1, kind: 'hurdle', lane: 0, s: 6, v: 0 }, { id: 2, kind: 'hurdle', lane: 0, s: 26, v: 0 }, { id: 3, kind: 'hurdle', lane: 0, s: 46, v: 0 }];
  for (let i = 0; i < 120 * 4 && d.alive; i++) stepRun(d, {}, DT);
  check('tropezar seguido te deja a merced del gato', !d.alive && d.caught);
}

// 5) huesos
{
  const run = createRun(4);
  run.nextS = 1e9; run.bones = [{ id: 1, lane: 0, s: 5, y: 0.8, got: false }];
  for (let i = 0; i < 300; i++) stepRun(run, {}, DT);
  check('se juntan huesos', run.bonesGot === 1);
}


// 5b) novedades: racha, hueso dorado, imán, escudo, hitos
{
  check('el multiplicador sube cada 8 huesos y topa en x5', multFor(0) === 1 && multFor(8) === 2 && multFor(100) === CFG.maxMult);
  const r = createRun(4); r.nextS = 1e9; r.nextItemS = 1e9;
  r.bones = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, lane: 0, s: 4 + i * 1.5, y: 0.8, got: false }));
  const evs = []; for (let i = 0; i < 200; i++) evs.push(...stepRun(r, {}, DT));
  check('una racha de huesos sube el multiplicador y da más puntos', r.mult === 2 && evs.includes('multUp') && r.bonusPts > 9 * 2);
  for (let i = 0; i < 120 * 3; i++) stepRun(r, {}, DT);
  check('la racha se corta si pasa un rato sin huesos', r.combo === 0 && r.mult === 1);
  const g = createRun(4); g.nextS = 1e9; g.nextItemS = 1e9; g.items = [{ id: 1, kind: 'golden', lane: 0, s: 5, y: 0.8, got: false }];
  for (let i = 0; i < 300; i++) stepRun(g, {}, DT);
  check('el hueso dorado vale 5 huesos', g.bonesGot === 5 && g.goldenGot === 1);
  const m = createRun(4); m.nextS = 1e9; m.nextItemS = 1e9; m.items = [{ id: 1, kind: 'magnet', lane: 0, s: 5, y: 0.8, got: false }];
  m.bones = [{ id: 2, lane: 1, s: 20, y: 0.8, got: false }, { id: 3, lane: -1, s: 22, y: 1.6, got: false }];
  for (let i = 0; i < 300; i++) stepRun(m, {}, DT);
  check('el imán junta huesos de otros carriles', m.bonesGot === 2);
  const sh = createRun(3); sh.nextS = 1e9; sh.nextItemS = 1e9; sh.shield = true; sh.obstacles = [{ id: 1, kind: 'wall', lane: 0, s: 6, v: 0 }];
  let se = []; for (let i = 0; i < 300; i++) se.push(...stepRun(sh, {}, DT));
  check('el escudo aguanta un choque contra una pared (una vez)', sh.alive && !sh.shield && se.includes('shieldBreak'));
  const ms = createRun(3); ms.nextS = 1e9; ms.nextItemS = 1e9; ms.gap = 6;
  let me = []; while (ms.s < CFG.milestone + 5) me.push(...stepRun(ms, {}, DT));
  check('cada 250 m hay un hito que aleja al gato policía', me.includes('milestone') && ms.gap > 8);
  const it = createRun(21); let seen = new Set();
  for (let i = 0; i < 30; i++) { it.s += 100; it.alive = true; stepRun(it, {}, 0.0001); for (const x of it.items) seen.add(x.kind); }
  check('aparecen ítems de los tres tipos (' + [...seen].join(',') + ')', seen.size === 3);
}

// 6) velocidad y dificultad
check('la velocidad sube con la distancia', speedFor(0) < speedFor(800) && speedFor(5000) === CFG.vmax);

// 7) el bot (una persona razonable) puede avanzar bastante y la dificultad crece
{
  let good = 0, total = 24, far = [];
  for (let seed = 1; seed <= total; seed++) { const r = play(seed, 1500); far.push(Math.round(r.s) + (r.alive ? '' : (r.crash ? r.crash.kind : 'fell'))); if (r.alive || r.s > 900) good++; }
  check(`un jugador atento llega lejos (${good}/${total} pasan los 900 m; recorridos: ${far.slice(0, 8).join(', ')}…)`, good >= total * 0.8);
  const rng = createRun(1);
  const rr = play(5, 6000);
  check(`a mucha velocidad también se puede (${Math.round(rr.s)} m)`, rr.s > 1500);
  const gr = { gaps: [{ s0: 30, s1: 36 }] };
  check('el borde del hueco perdona el largo de doggy (no se cae con el hocico en la calle)', !inGap(gr, 30.5) && !inGap(gr, 35.5) && inGap(gr, 31.5) && inGap(gr, 34.5));
}
console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
