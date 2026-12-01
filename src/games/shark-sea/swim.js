// Lógica pura de "Mar de tiburones" (sin three, se prueba desde Node).
// Doggy nada hacia +x por un mar con 3 carriles (renglones): arriba (0), medio (1) y abajo (2).
// Cambia de carril con ↑ / ↓. Le vienen tiburones de frente, de a uno o de a dos (siempre queda un carril libre).
// Cada tiburón esquivado = 1 punto y 1 moneda (en game.js). Si te toca uno, perdés y se empieza de nuevo.

export const CFG = {
  lanes: 3,
  laneSpeed: 6.5, // carriles por segundo al cambiar
  speedMin: 8, // velocidad de nado (m/s), sube con la distancia
  speedMax: 15,
  speedRamp: 700, // metros para llegar a ~63 % de la dificultad máxima
  dogHalf: 0.8,
  sharkHalf: 2.0,
  hitLane: 0.55, // distancia (en carriles) a la que el tiburón te toca
  spawnAhead: 60,
  cleanup: 25,
  firstX: 30,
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
    nextX: CFG.firstX,
    nextId: 0,
    prevFree: [0, 1, 2], // carriles libres de la ola anterior
    score: 0, // tiburones esquivados
    dead: false,
    rng: mulberry32(seed),
  };
}

// 0 al empezar → 1 lejos. Gobierna velocidad, cantidad de tiburones y tiempo entre olas.
export const progress = (run) => 1 - Math.exp(-run.x / CFG.speedRamp);

function spawn(run) {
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
  const sharkSpeed = lerp(2.5, 5, p);
  blocked.forEach((lane, i) => {
    run.sharks.push({ id: run.nextId++, x: run.nextX + i * run.rng() * 1.5, lane, speed: sharkSpeed, done: false });
  });
  const rel = lerp(CFG.speedMin, CFG.speedMax, p) + sharkSpeed;
  const seconds = lerp(2.1, 0.85, p) + run.rng() * lerp(1.0, 0.2, p); // cada vez más seguido
  run.nextX += rel * seconds;
}

// input: { up, down } (flancos: true solo el paso en que se aprieta). Eventos: 'swim', 'dodge', 'hit'.
export function stepRun(run, input, dt) {
  const events = [];
  if (run.dead) return events;
  run.t += dt;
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

  for (const s of run.sharks) {
    s.x -= s.speed * dt;
    if (s.done) continue;
    const dx = Math.abs(s.x - run.x);
    if (dx < CFG.sharkHalf + CFG.dogHalf && Math.abs(s.lane - run.lane) < CFG.hitLane) {
      run.dead = true;
      events.push('hit');
      return events;
    }
    if (s.x + CFG.sharkHalf < run.x - CFG.dogHalf) {
      s.done = true;
      run.score += 1;
      events.push('dodge');
    }
  }
  run.sharks = run.sharks.filter((s) => s.x > run.x - CFG.cleanup);
  return events;
}
