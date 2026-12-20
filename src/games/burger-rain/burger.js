// Lluvia de hamburguesas: lógica pura (sin DOM). Tres columnas; doggy se mueve entre ellas y atrapa con la boca lo que cae.
// Hamburguesa que toca el piso = 1 falla (a las 5 quedás eliminado). Bomba atrapada = eliminado. Bomba que cae al piso no pasa nada.
export const CFG = {
  H: 600, ground: 520, catchY: 398, catchUp: 16, catchDown: 44, // zona de la boca: la hamburguesa se atrapa entre catchY-catchUp y catchY+catchDown
  lanes: 3, maxMisses: 5, reach: 0.5, // cuánto se puede estar corrido de la columna y atrapar igual
  laneRate: 15, // qué tan rápido se desliza entre columnas
  v0: 290, vMax: 640, vPer: 6, // velocidad de caída
  int0: 0.95, intMin: 0.4, intPer: 0.014, // segundos entre cosas que caen
  bomb0: 0.16, bombMax: 0.36, bombPer: 0.005, safeFirst: 3, // las primeras no son bombas
  goldChance: 0.06, goldPoints: 5,
  streakStep: 8, multMax: 4, // racha: cada 8 atrapadas seguidas sube el multiplicador (x2, x3, x4); una falla la corta
  iceChance: 0.035, friesChance: 0.035, slowT: 6, slowK: 0.55, // 🧊 hielo: la lluvia cae más lenta; 🍟 papas: te devuelven una vida
  feastFirst: 25, feastEvery: 30, feastT: 7, feastInt: 0.42, feastGold: 0.22, // banquete: ronda bonus sin bombas ni fallas
};

export function createGame(rng = Math.random) {
  return { rng, state: 'ready', cause: null, t: 0, score: 0, catches: 0, misses: 0, golds: 0, streak: 0, bestStreak: 0, slow: 0, feast: 0, nextFeast: CFG.feastFirst, feasts: 0, items: [], nextId: 1, spawned: 0, spawnT: 0.5, lastLane: 1, same: 0, dog: { x: 1, lane: 1, face: 1, vx: 0 }, events: [] };
}

export const multOf = (streak) => Math.min(CFG.multMax, 1 + Math.floor(streak / CFG.streakStep));
export const speedOf = (n) => Math.min(CFG.vMax, CFG.v0 + n * CFG.vPer);
export const intervalOf = (n) => Math.max(CFG.intMin, CFG.int0 - n * CFG.intPer);
export const bombChanceOf = (n) => Math.min(CFG.bombMax, CFG.bomb0 + n * CFG.bombPer);

// pasar a una columna (0..2); el primer movimiento arranca la partida
export function setLane(g, lane) {
  if (g.state === 'dead') return false;
  if (g.state === 'ready') g.state = 'play';
  const l = Math.max(0, Math.min(CFG.lanes - 1, lane));
  if (l !== g.dog.lane) { g.dog.face = l > g.dog.lane ? 1 : -1; g.events.push({ t: 'move' }); }
  g.dog.lane = l;
  return true;
}
export const move = (g, dir) => setLane(g, g.dog.lane + dir);
export function begin(g) { if (g.state === 'ready') g.state = 'play'; }

function spawn(g) {
  const n = g.catches + g.golds; // la dificultad sube con lo atrapado
  let lane = Math.floor(g.rng() * CFG.lanes);
  if (lane === g.lastLane && ++g.same >= 3) { lane = (lane + 1 + Math.floor(g.rng() * 2)) % CFG.lanes; g.same = 0; }
  if (lane !== g.lastLane) g.same = 0;
  g.lastLane = lane;
  const feast = g.feast > 0;
  const bomb = !feast && g.spawned >= CFG.safeFirst && g.rng() < bombChanceOf(n);
  const gold = !bomb && g.rng() < (feast ? CFG.feastGold : CFG.goldChance);
  let kind = bomb ? 'bomb' : 'burger';
  if (kind === 'burger' && !gold && !feast && g.spawned >= CFG.safeFirst) {
    const r = g.rng();
    if (r < CFG.iceChance) kind = 'ice';
    else if (r < CFG.iceChance + CFG.friesChance && g.misses > 0) kind = 'fries'; // solo salen si hay una vida para recuperar
  }
  g.items.push({ id: g.nextId++, lane, y: -50, kind, gold, rot: (g.rng() - 0.5) * 0.6, spin: (g.rng() - 0.5) * 1.6, seed: g.rng() });
  g.spawned++;
}

export function step(g, dt) {
  g.t += dt;
  const d = g.dog;
  const px = d.x;
  d.x += (d.lane - d.x) * Math.min(1, dt * CFG.laneRate);
  d.vx = (d.x - px) / Math.max(dt, 1e-6);
  if (g.state !== 'play') return;
  if (g.feast > 0) { g.feast -= dt; if (g.feast <= 0) { g.feast = 0; g.events.push({ t: 'feastEnd' }); } }
  else if (g.catches + g.golds >= g.nextFeast) {
    g.feast = CFG.feastT; g.feasts++; g.nextFeast += CFG.feastEvery; g.events.push({ t: 'feastStart' });
    g.spawnT = Math.min(g.spawnT, 0.3);
  }
  const k = g.slow > 0 ? CFG.slowK : 1; // con hielo todo va más lento (también el ritmo de aparición)
  g.slow = Math.max(0, g.slow - dt);
  g.spawnT -= dt * k;
  if (g.spawnT <= 0) { spawn(g); g.spawnT += g.feast > 0 ? CFG.feastInt : intervalOf(g.catches + g.golds); }
  const v = speedOf(g.catches + g.golds) * k;
  for (let i = g.items.length - 1; i >= 0; i--) {
    const it = g.items[i];
    it.y += v * dt; it.rot += it.spin * dt;
    const inMouth = it.y >= CFG.catchY - CFG.catchUp && it.y <= CFG.catchY + CFG.catchDown && Math.abs(d.x - it.lane) < CFG.reach;
    if (inMouth) {
      g.items.splice(i, 1);
      if (it.kind === 'bomb') { g.state = 'dead'; g.cause = 'bombs'; g.events.push({ t: 'bomb', lane: it.lane, y: it.y }); return; }
      if (it.kind === 'ice') { g.slow = CFG.slowT; g.events.push({ t: 'ice', lane: it.lane, y: it.y }); continue; }
      if (it.kind === 'fries') { if (g.misses > 0) g.misses--; g.events.push({ t: 'heal', lane: it.lane, y: it.y, left: CFG.maxMisses - g.misses }); continue; }
      g.streak++; g.bestStreak = Math.max(g.bestStreak, g.streak);
      const mult = multOf(g.streak) * (g.feast > 0 ? 2 : 1); // en el banquete todo vale doble
      const base = it.gold ? CFG.goldPoints : 1, pts = base * mult;
      g.score += pts;
      if (it.gold) g.golds++; else g.catches++;
      g.events.push({ t: 'catch', lane: it.lane, y: it.y, gold: it.gold, pts, base, mult });
    } else if (it.y >= CFG.ground - 14) {
      g.items.splice(i, 1);
      if (it.kind === 'bomb') { g.events.push({ t: 'dud', lane: it.lane, y: CFG.ground - 14 }); continue; }
      if (it.kind !== 'burger') continue; // hielo y papas perdidos no cuentan
      if (g.feast > 0) { g.events.push({ t: 'feastDrop', lane: it.lane, y: CFG.ground - 14 }); continue; } // en el banquete no se pierde vida
      if (g.streak >= CFG.streakStep) g.events.push({ t: 'streakLost', streak: g.streak });
      g.streak = 0;
      g.misses++;
      g.events.push({ t: 'miss', lane: it.lane, y: CFG.ground - 14, left: CFG.maxMisses - g.misses });
      if (g.misses >= CFG.maxMisses) { g.state = 'dead'; g.cause = 'misses'; return; }
    }
  }
}
