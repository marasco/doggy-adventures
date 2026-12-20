// Lógica pura de "Mar de tiburones" (sin three, se prueba desde Node).
// Doggy nada hacia +x por un mar con 3 carriles (renglones): arriba (0), medio (1) y abajo (2).
// Cambia de carril con ↑ / ↓. Le vienen tiburones de frente, de a uno o de a dos (siempre queda un carril libre).
// Cada tiburón esquivado = 1 punto y 1 moneda (en game.js). Si te toca uno (el tiburón se te come), perdés y se empieza de nuevo.
// También hay medusas (suben), minas (flotan), anclas (caen) y peces espada (rápidos), dentro de las mismas olas
// (ocupan un carril al cruzarse): si te tocan, perdés; no dan puntos. Se van desbloqueando con la dificultad.

export const CFG = {
  lanes: 3,
  laneSpeed: 6.5, // carriles por segundo al cambiar
  speedMin: 8, // velocidad de nado (m/s), sube con la distancia
  speedMax: 16.5,
  speedRamp: 550, // metros para llegar a ~63 % de la dificultad máxima
  dogHalf: 0.8,
  sharkHalf: 2.0,
  hitLane: 0.55, // distancia (en carriles) a la que el tiburón te toca
  spawnAhead: 60,
  cleanup: 25,
  firstX: 30,
  // otros obstáculos (no dan puntos; si te tocan, perdés). Cada uno ocupa un carril al cruzarse con doggy, dentro de una ola:
  //   jelly  = medusa: sube desde el fondo         mine  = mina marina: flota quieta
  //   anchor = ancla: cae desde arriba              sword = pez espada: muy rápido y largo
  hazards: {
    jelly: { half: 0.8, speed: 0.5, from: 3.7, unlock: 0, weight: 3 }, // `from` = carril de donde viene (decimal)
    mine: { half: 0.75, speed: 0, from: null, unlock: 0.06, weight: 2.5 },
    anchor: { half: 0.7, speed: 0.5, from: -2.4, unlock: 0.15, weight: 2.5 },
    sword: { half: 2.2, speed: 9, from: null, unlock: 0.28, weight: 2 },
  },
  specialOnly: [0.3, 0.55], // prob. de que una ola de 1 sola cosa sea un obstáculo especial: [al empezar, dificultad máxima]
  specialMixed: [0.5, 0.85], // prob. de que una de las 2 cosas de una ola doble sea un obstáculo especial (la otra es tiburón)
  // novedades
  nearLane: 0.95, // pasar a menos de esto (en carriles) de un tiburón al cruzarlo = esquive "rasante" (cambio de carril a último momento)
  nearMaxBonus: 4, // monedas extra máximas por racha de rasantes
  itemGap: [60, 130], // metros entre ítems sueltos
  itemHalf: 1.1, // alcance para agarrar un ítem
  itemLane: 0.6,
  itemWeights: { pearl: 0.6, shield: 0.2, golden: 0.2 }, // perla +2 monedas, burbuja = aguanta 1 golpe, pez dorado +5 monedas
  itemCoins: { pearl: 2, golden: 5 },
  shieldInv: 1.5, // segundos de invulnerabilidad tras romperse la burbuja
  bonusFirst: 450, // metros hasta el primer banco de perlas
  bonusGap: [600, 900],
  bonusPearls: 14,
  bonusStep: 4, // metros entre perlas
};

const lerp = (a, b, k) => a + (b - a) * k;

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRun(seed = (Math.random() * 2 ** 31) | 0) {
  return {
    t: 0,
    x: 0, // metros nadados
    lane: 1, // posición real (decimal) mientras cambia de carril
    target: 1, // carril al que va
    laneVel: 0, // carriles/s (para inclinar al perro)
    speed: CFG.speedMin,
    sharks: [], // { id, x, lane, speed, done }
    hazards: [], // { id, kind, x, lane (decimal), cross, vy, speed, half, ref }
    nextHazard: 0,
    hit: null, // { kind: 'shark' | 'jelly' | 'mine' | 'anchor' | 'sword', id } de lo que te tocó
    nextX: CFG.firstX,
    nextId: 0,
    items: [], // { id, kind, x, lane, taken }
    nextItem: 70,
    nextItemId: 0,
    shield: 0, // 1 = burbuja puesta
    inv: 0, // segundos de invulnerabilidad
    nearStreak: 0, // rasantes seguidos
    bonuses: [], // { x0, x1, said } bancos de perlas
    nextBonus: CFG.bonusFirst,
    prevFree: [0, 1, 2], // carriles libres de la ola anterior
    score: 0, // tiburones esquivados
    dead: false,
    rng: mulberry32(seed),
    rng2: mulberry32(seed ^ 0x5bd1e995), // ítems y bancos de perlas (aparte, para no alterar las olas)
  };
}

// 0 al empezar → 1 lejos. Gobierna velocidad, cantidad de tiburones y tiempo entre olas.
export const progress = (run) => 1 - Math.exp(-run.x / CFG.speedRamp);

// elige qué obstáculo especial sale, entre los ya desbloqueados por la dificultad
function pickHazard(run, p) {
  const open = Object.entries(CFG.hazards).filter(([, d]) => p >= d.unlock);
  let r = run.rng() * open.reduce((sum, [, d]) => sum + d.weight, 0);
  for (const [kind, d] of open) if ((r -= d.weight) < 0) return kind;
  return open[0][0];
}

// ítems sueltos: perla, burbuja o pez dorado, en un carril al azar
function spawnItem(run) {
  const w = CFG.itemWeights;
  const r = run.rng2();
  const kind = r < w.pearl ? 'pearl' : r < w.pearl + w.shield ? 'shield' : 'golden';
  run.items.push({ id: run.nextItemId++, kind, x: run.nextItem, lane: Math.floor(run.rng2() * 3), taken: false });
  run.nextItem += lerp(CFG.itemGap[0], CFG.itemGap[1], run.rng2());
}

// banco de perlas: un tramo sin tiburones con perlas en zigzag
function spawnBonus(run) {
  const x0 = run.nextX + 15;
  for (let k = 0; k < CFG.bonusPearls; k++) {
    run.items.push({ id: run.nextItemId++, kind: 'pearl', x: x0 + k * CFG.bonusStep, lane: Math.round(1 + Math.sin(k * 0.9)), taken: false, bonus: true });
  }
  const x1 = x0 + CFG.bonusPearls * CFG.bonusStep;
  run.bonuses.push({ x0, x1, said: false });
  run.nextX = x1 + 30;
  run.nextItem = Math.max(run.nextItem, x1 + 10);
  run.prevFree = [0, 1, 2];
  run.nextBonus = x1 + lerp(CFG.bonusGap[0], CFG.bonusGap[1], run.rng2());
}

// true si la burbuja o la invulnerabilidad absorben el golpe
function absorb(run, events) {
  if (run.inv > 0) return true;
  if (run.shield > 0) {
    run.shield = 0;
    run.inv = CFG.shieldInv;
    events.push('shield');
    return true;
  }
  return false;
}

function spawn(run) {
  if (run.nextX >= run.nextBonus) return spawnBonus(run);
  const p = progress(run);
  const two = run.rng() < lerp(0.1, 0.7, p); // cada vez más olas de 2 tiburones
  const n = two ? 2 : 1;
  // elegir carriles ocupados al azar, pero que algún carril libre quede a un carril de alguno libre antes
  // (así siempre hay camino: el cambio de un carril lleva ~0,15 s y las olas van separadas más que eso)
  let blocked = [];
  for (let tries = 0; tries < 30; tries++) {
    const lanes = [0, 1, 2].sort(() => run.rng() - 0.5).slice(0, n);
    const f = [0, 1, 2].filter((l) => !lanes.includes(l));
    if (f.some((l) => run.prevFree.some((q) => Math.abs(q - l) <= 1))) {
      blocked = lanes;
      run.prevFree = f;
      break;
    }
  }
  if (!blocked.length) {
    blocked = [(run.prevFree[0] + 1) % 3];
    run.prevFree = [0, 1, 2].filter((l) => !blocked.includes(l));
  }
  const sharkSpeed = lerp(2.5, 6, p);
  // cada carril ocupado de la ola es un tiburón o (a veces) un obstáculo especial que cruza a doggy justo en ese carril.
  // Siempre hay al menos un tiburón por ola, salvo olas simples que a veces son un obstáculo solo.
  const [o0, o1] = CFG.specialOnly;
  const [m0, m1] = CFG.specialMixed;
  const specialIdx = n === 1 ? (run.rng() < lerp(o0, o1, p) ? 0 : -1) : run.rng() < lerp(m0, m1, p) ? Math.floor(run.rng() * 2) : -1;
  blocked.forEach((lane, i) => {
    const x = run.nextX + i * run.rng() * 1.5;
    if (i === specialIdx) {
      const kind = pickHazard(run, p);
      const def = CFG.hazards[kind];
      // el obstáculo cruza a doggy en el mismo instante que un tiburón virtual (`ref`) de la ola: no se desfasa
      // aunque cambie la velocidad de nado
      const tj = (x - run.x) / (run.speed + sharkSpeed);
      const vy = def.from === null ? 0 : (def.from - lane) / tj; // carriles/s: sube (+) o cae (−) hacia su carril
      run.hazards.push({
        id: run.nextHazard++,
        kind,
        half: def.half,
        ref: { x, speed: sharkSpeed },
        cross: lane,
        vy,
        speed: def.speed,
        x: run.x + tj * (run.speed + def.speed),
        lane: lane + vy * tj,
      });
    } else run.sharks.push({ id: run.nextId++, x, lane, speed: sharkSpeed, done: false });
  });
  const rel = lerp(CFG.speedMin, CFG.speedMax, p) + sharkSpeed;
  const seconds = lerp(1.9, 0.78, p) + run.rng() * lerp(0.9, 0.15, p); // cada vez más seguido
  run.nextX += rel * seconds;
}

// input: { up, down } (flancos: true solo el paso en que se aprieta). Eventos: 'swim', 'dodge', 'hit'.
export function stepRun(run, input, dt) {
  const events = [];
  if (run.dead) return events;
  run.t += dt;
  run.inv = Math.max(0, run.inv - dt);
  const p = progress(run);
  run.speed = lerp(CFG.speedMin, CFG.speedMax, p);
  run.x += run.speed * dt;

  const before = run.target;
  if (input.up) run.target = Math.max(0, run.target - 1);
  if (input.down) run.target = Math.min(CFG.lanes - 1, run.target + 1);
  if (run.target !== before) events.push('swim');
  const prev = run.lane;
  const d = run.target - run.lane;
  run.lane += Math.sign(d) * Math.min(Math.abs(d), CFG.laneSpeed * dt);
  run.laneVel = (run.lane - prev) / dt;

  while (run.nextX < run.x + CFG.spawnAhead) spawn(run);
  while (run.nextItem < run.x + CFG.spawnAhead) spawnItem(run);

  for (const b of run.bonuses) {
    if (!b.said && run.x >= b.x0 - 12) {
      b.said = true;
      events.push('bonus');
    }
  }
  for (const it of run.items) {
    if (it.taken) continue;
    if (Math.abs(it.x - run.x) < CFG.itemHalf + CFG.dogHalf && Math.abs(it.lane - run.lane) < CFG.itemLane) {
      it.taken = true;
      if (it.kind === 'shield') run.shield = 1;
      events.push('item:' + it.kind);
    }
  }
  run.items = run.items.filter((it) => !it.taken && it.x > run.x - 15);

  for (const s of run.sharks) {
    s.x -= s.speed * dt;
    if (s.done) continue;
    const dx = Math.abs(s.x - run.x);
    if (dx < CFG.sharkHalf + CFG.dogHalf + 0.3) s.minD = Math.min(s.minD ?? 9, Math.abs(s.lane - run.lane));
    if (dx < CFG.sharkHalf + CFG.dogHalf && Math.abs(s.lane - run.lane) < CFG.hitLane && !absorb(run, events)) {
      run.dead = true;
      run.hit = { kind: 'shark', id: s.id };
      events.push('hit');
      return events;
    }
    if (s.x + CFG.sharkHalf < run.x - CFG.dogHalf) {
      s.done = true;
      run.score += 1;
      events.push('dodge');
      if (s.minD !== undefined && s.minD < CFG.nearLane && s.minD >= CFG.hitLane) {
        run.nearStreak += 1;
        events.push('near');
      } else run.nearStreak = 0;
    }
  }
  run.sharks = run.sharks.filter((s) => s.x > run.x - CFG.cleanup);

  for (const h of run.hazards) {
    h.ref.x -= h.ref.speed * dt;
    const tau = (h.ref.x - run.x) / (run.speed + h.ref.speed); // segundos hasta cruzarse
    h.x = run.x + tau * (run.speed + h.speed);
    h.lane = h.cross + h.vy * tau; // sube/cae de a poco: llega a `cross` justo en el cruce
    if (Math.abs(h.x - run.x) < h.half + CFG.dogHalf && Math.abs(h.lane - run.lane) < CFG.hitLane && !absorb(run, events)) {
      run.dead = true;
      run.hit = { kind: h.kind, id: h.id };
      events.push('hit');
      return events;
    }
  }
  run.hazards = run.hazards.filter((h) => h.x > run.x - CFG.cleanup && h.lane > -4 && h.lane < 5);
  return events;
}

// monedas extra de un esquive rasante según la racha
export const nearBonus = (run) => Math.min(CFG.nearMaxBonus, run.nearStreak);
