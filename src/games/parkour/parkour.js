// Lógica pura de "Parkour" (sin three, se prueba desde Node).
// Doggy corre sin parar por azoteas con 3 carriles. Hay que saltar vallas y huecos, agacharse bajo barras,
// esquivar paredes y autos que vienen de frente. Camino infinito generado por patrones.
// `s` es la distancia recorrida (el eje de avance).

export const LANE_W = 2.6;
export const CHUNK = 6; // el piso se arma en bloques de este largo; los huecos son múltiplos
export const CFG = {
  v0: 16, vmax: 36, accel: 0.014, // velocidad según la distancia
  jumpV: 11.5, gravity: 32, slideTime: 0.65, laneLerp: 18,
  halfW: 0.42, halfL: 0.5, standH: 1.3, slideH: 0.5,
  carSpeed: 10, fallDeath: -7,
  gap0: 14, caughtGap: 1.2, stumbleCost: 6, invuln: 1.0, calmTime: 3, // el gato policía que te persigue
};
export const speedFor = (s) => Math.min(CFG.vmax, CFG.v0 + s * CFG.accel);

// tipos de obstáculo: largo, alto desde el piso, alto hasta
export const KINDS = {
  hurdle: { len: 0.8, y0: 0, y1: 0.9 }, // vallita: saltar
  crate: { len: 1.2, y0: 0, y1: 1.5 }, // cajón: saltar bien o esquivar
  bar: { len: 0.6, y0: 0.8, y1: 2.6 }, // barra alta: agacharse
  wall: { len: 1.4, y0: 0, y1: 3.4 }, // pared: cambiar de carril
  car: { len: 3.6, y0: 0, y1: 1.3 }, // auto que viene de frente: cambiar de carril
};

export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRun(seed = (Math.random() * 2 ** 31) | 0) {
  return {
    rng: mulberry32(seed),
    s: 0, speed: CFG.v0, t: 0,
    lane: 0, x: 0, y: 0, vy: 0, grounded: true, slide: 0, falling: false, gap: CFG.gap0, invuln: 0, calm: 0, caught: false,
    obstacles: [], gaps: [], bones: [],
    nextS: 50, id: 0,
    score: 0, bonesGot: 0, alive: true, fell: false, crash: null, mult: 1,
  };
}

const lanesPick = (rng, n) => [-1, 0, 1].sort(() => rng() - 0.5).slice(0, n);

function addObs(run, kind, lane, s) {
  run.obstacles.push({ id: run.id++, kind, lane, s, v: 0, drive: kind === 'car' });
}
function addBones(run, lane, s, n, y = 0.8, step = 2.2) {
  for (let i = 0; i < n; i++) run.bones.push({ id: run.id++, lane, s: s + i * step, y: typeof y === 'function' ? y(i, n) : y, got: false });
}
const arc = (peak) => (i, n) => 0.8 + Math.sin((i / (n - 1)) * Math.PI) * (peak - 0.8);

// agrega el siguiente patrón en run.nextS y avanza nextS
function generate(run) {
  const { rng } = run;
  const s = run.nextS;
  const v = speedFor(s);
  const diff = Math.min(1, s / 1400);
  const react = Math.max(0.7, 1.3 - diff * 0.6); // segundos de respiro entre patrones
  const pool = ['hurdle', 'hurdle', 'bar', 'wall', 'hurdle'];
  if (diff > 0.02) pool.push('gap6', 'crate');
  if (diff > 0.08) pool.push('slalom', 'car');
  if (diff > 0.15) pool.push('combo', 'bar', 'wall', 'car');
  if (diff > 0.25) pool.push('gap12', 'combo', 'slalom', 'car', 'gap6');
  const pick = pool[(rng() * pool.length) | 0];
  let len = 2;
  switch (pick) {
    case 'hurdle': case 'crate': {
      const n = rng() < 0.35 + diff * 0.3 ? 3 : 1 + ((rng() * 2) | 0);
      const lanes = n >= 3 ? [-1, 0, 1] : lanesPick(rng, n);
      for (const l of lanes) addObs(run, pick, l, s);
      const free = [-1, 0, 1].filter((l) => !lanes.includes(l));
      const bl = lanes[0];
      addBones(run, bl, s - 5, 5, arc(pick === 'crate' ? 2.2 : 1.8), 2.5);
      if (free.length && rng() < 0.5) addBones(run, free[0], s - 4, 4);
      break;
    }
    case 'bar': {
      const n = 1 + ((rng() * (diff > 0.2 ? 3 : 2)) | 0);
      for (const l of lanesPick(rng, n)) addObs(run, 'bar', l, s);
      addBones(run, lanesPick(rng, 1)[0], s - 4, 5, 0.5);
      break;
    }
    case 'wall': {
      const n = 1 + ((rng() * 2) | 0);
      const lanes = lanesPick(rng, n);
      for (const l of lanes) addObs(run, 'wall', l, s);
      const free = [-1, 0, 1].filter((l) => !lanes.includes(l));
      addBones(run, free[(rng() * free.length) | 0], s - 4, 6);
      break;
    }
    case 'car': {
      const n = 1 + (rng() < 0.4 ? 1 : 0);
      const lanes = lanesPick(rng, n);
      for (const l of lanes) addObs(run, 'car', l, s + v * 1.1); // arranca a andar cuando doggy se acerca
      len = v * 1.1;
      break;
    }
    case 'slalom': {
      let l = lanesPick(rng, 1)[0];
      const k = 3 + ((rng() * 3) | 0);
      for (let i = 0; i < k; i++) {
        addObs(run, 'wall', l, s + i * v * 0.5);
        const next = l === 0 ? (rng() < 0.5 ? -1 : 1) : 0; // siempre un carril vecino libre
        addBones(run, next, s + i * v * 0.5 - 1.5, 2, 0.8, 2);
        l = next;
      }
      len = k * v * 0.5;
      break;
    }
    case 'combo': { // vallas en todos los carriles y, tras aterrizar, una barra
      for (const l of [-1, 0, 1]) addObs(run, 'hurdle', l, s);
      for (const l of [-1, 0, 1]) addObs(run, 'bar', l, s + v * 0.95);
      addBones(run, 0, s - 5, 5, arc(1.9), 2.5);
      len = v * 0.95;
      break;
    }
    case 'gap6': case 'gap12': {
      const L = pick === 'gap6' ? CHUNK : CHUNK * 2;
      const g0 = Math.ceil(s / CHUNK) * CHUNK + CHUNK; // alineado a la grilla del piso
      run.gaps.push({ s0: g0, s1: g0 + L });
      addBones(run, 0, g0 - L * 0.25, 5, arc(2.0), (L * 1.5) / 4);
      len = g0 + L - s;
      break;
    }
    default: { // solo huesos
      addBones(run, lanesPick(rng, 1)[0], s, 8);
      len = 18;
    }
  }
  run.nextS = s + len + v * react + 3;
}

export const inGap = (run, s) => run.gaps.some((g) => s > g.s0 + 0.3 && s < g.s1 - 0.3);

const overlap = (a0, a1, b0, b1) => a0 < b1 && a1 > b0;

// avanza la simulación. input: { jump, slide, left, right } (pulsaciones de un solo fotograma)
export function stepRun(run, input, dt) {
  const events = [];
  if (!run.alive) return events;
  run.t += dt;
  run.speed = speedFor(run.s);
  // carriles
  if (input.left && run.lane > -1) { run.lane--; events.push('lane'); }
  if (input.right && run.lane < 1) { run.lane++; events.push('lane'); }
  const tx = run.lane * LANE_W;
  run.x += (tx - run.x) * (1 - Math.exp(-dt * CFG.laneLerp));
  // salto / deslizarse
  if (input.jump && (run.grounded || (run.falling && run.y > -0.7))) { // (un instante de gracia al pisar el vacío)
    run.falling = false; run.vy = CFG.jumpV; run.grounded = false; run.slide = 0; events.push('jump'); }
  if (input.slide) {
    if (run.grounded) { if (run.slide <= 0) events.push('slide'); run.slide = CFG.slideTime; }
    else run.vy = Math.min(run.vy, -16); // en el aire: caer rápido
  }
  if (run.slide > 0) run.slide -= dt;
  // avance
  run.s += run.speed * dt;
  const gap = inGap(run, run.s);
  if (gap && run.y <= 0) run.falling = true; // pisó el vacío: ya no hay vuelta atrás
  if (!run.grounded || gap || run.falling) {
    run.vy -= CFG.gravity * dt;
    run.y += run.vy * dt;
    if (run.y <= 0 && !gap && !run.falling) {
      if (!run.grounded) events.push('land');
      run.y = 0; run.vy = 0; run.grounded = true;
    } else if (run.y <= 0) run.grounded = false;
  }
  if (run.y < CFG.fallDeath) { run.alive = false; run.fell = true; events.push('fell'); return events; }

  // objetos que se mueven (autos)
  for (const o of run.obstacles) {
    if (o.drive && !o.v && o.s - run.s < run.speed * 1.1) o.v = -CFG.carSpeed; // el auto arranca y viene hacia vos
    o.s += o.v * dt;
  }
  // choques
  const px0 = run.x - CFG.halfW, px1 = run.x + CFG.halfW;
  const ph = run.slide > 0 && run.grounded ? CFG.slideH : CFG.standH;
  for (const o of run.obstacles) {
    const k = KINDS[o.kind];
    if (o.hit || o.s > run.s + 3 || o.s + k.len < run.s - 3) continue;
    const lx = o.lane * LANE_W;
    if (overlap(px0, px1, lx - 1.15, lx + 1.15) && overlap(run.s - CFG.halfL, run.s + CFG.halfL, o.s, o.s + k.len) && overlap(run.y, run.y + ph, k.y0, k.y1)) {
      if (o.kind === 'wall' || o.kind === 'car') { run.alive = false; run.crash = o; events.push('crash'); return events; }
      if (run.invuln <= 0) { // tropezón con una valla, un cajón o una barra: el gato policía se acerca
        run.gap -= CFG.stumbleCost; run.invuln = CFG.invuln; run.calm = 0; o.hit = true; run.lastHit = o; events.push('stumble');
      }
    }
  }
  run.invuln = Math.max(0, run.invuln - dt);
  run.calm += dt;
  // el gato policía: se acerca de a poco y, si estás tranquilo un rato, te vas alejando
  const diffNow = Math.min(1, run.s / 1400);
  if (run.calm > CFG.calmTime) run.gap = Math.min(CFG.gap0 + 2, run.gap + 0.5 * dt);
  else run.gap -= (0.15 + diffNow * 0.35) * dt;
  if (run.gap <= CFG.caughtGap) { run.alive = false; run.caught = true; events.push('caught'); return events; }
  // huesos
  for (const b of run.bones) {
    if (b.got) continue;
    if (Math.abs(b.s - run.s) < 1.0 && Math.abs(b.lane * LANE_W - run.x) < 1.3 && b.y > run.y - 0.4 && b.y < run.y + ph + 0.4) {
      b.got = true; run.bonesGot++; run.gap = Math.min(CFG.gap0 + 2, run.gap + 0.4); events.push('bone');
    }
  }
  run.score = Math.floor(run.s / 4) + run.bonesGot * 2;
  // generar más camino por delante y limpiar lo que quedó atrás
  while (run.nextS < run.s + 160) generate(run);
  run.obstacles = run.obstacles.filter((o) => o.s + KINDS[o.kind].len > run.s - 20);
  run.bones = run.bones.filter((b) => b.s > run.s - 20);
  run.gaps = run.gaps.filter((g) => g.s1 > run.s - 30);
  return events;
}
