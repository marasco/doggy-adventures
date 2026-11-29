// Lógica pura de "Cuerda floja" (sin three, se prueba desde Node).
// El perro corre solo hacia +x sobre una soga (y = 0). Los gatos vienen caminando hacia él (-x).
// Saltar un gato = +1 punto (y +1 moneda, en game.js). Tocar un gato = caída; se resucita desde el comienzo.

export const CFG = {
  gravity: 36,
  jump: 14, // en el aire ~0,78 s; ~0,55 s por encima de un gato
  speedMin: 7,
  speedMax: 16,
  speedRamp: 350, // metros para llegar a ~63 % de la velocidad máxima
  dogHalf: 0.5, // semiancho del perro contra los gatos
  catHalf: 0.46,
  catHeight: 1.1,
  spawnAhead: 42, // los gatos nacen tan lejos adelante (fuera de pantalla)
  cleanup: 20, // y se descartan tan atrás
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
    x: 0, // posición del perro (metros recorridos)
    y: 0, // altura sobre la soga
    vy: 0,
    grounded: true,
    jumpBuf: 0,
    speed: CFG.speedMin,
    cats: [], // { id, x, speed, group, color, done }
    nextX: 26, // dónde nace el próximo grupo de gatos
    nextId: 0,
    nextGroup: 0,
    score: 0, // gatos saltados
    dead: false,
    rng: mulberry32(seed),
  };
}

// 0 al empezar → 1 a lo lejos. Gobierna velocidad, grupos de gatos y espacio entre ellos.
export const progress = (run) => 1 - Math.exp(-run.x / CFG.speedRamp);

function spawn(run) {
  const p = progress(run);
  const r = run.rng();
  const pTriple = lerp(0, 0.15, p);
  const pDouble = lerp(0.05, 0.4, p);
  const n = r < pTriple ? 3 : r < pTriple + pDouble ? 2 : 1;
  const sep = n === 3 ? 1.7 : 1.8;
  const catSpeed = lerp(2.5, 5, p);
  const group = run.nextGroup++;
  const color = Math.floor(run.rng() * 5);
  for (let i = 0; i < n; i++) {
    run.cats.push({ id: run.nextId++, x: run.nextX + i * sep, speed: catSpeed, group, color, done: false });
  }
  // el próximo grupo llega tantos segundos después como pide la dificultad (siempre alcanza para caer y volver a saltar)
  const rel = lerp(CFG.speedMin, CFG.speedMax, p) + catSpeed;
  const seconds = lerp(1.7, 0.95, p) + run.rng() * lerp(1.4, 0.4, p);
  run.nextX += (n - 1) * sep + rel * seconds;
}

// input: { jumpPressed }. Devuelve eventos: 'jump', 'land', 'coin', 'hit'.
export function stepRun(run, input, dt) {
  const events = [];
  if (run.dead) return events;
  run.t += dt;
  run.speed = lerp(CFG.speedMin, CFG.speedMax, progress(run));
  run.x += run.speed * dt;

  run.jumpBuf = input.jumpPressed ? 0.12 : Math.max(0, run.jumpBuf - dt);
  if (run.grounded && run.jumpBuf > 0) {
    run.vy = CFG.jump;
    run.grounded = false;
    run.jumpBuf = 0;
    events.push('jump');
  }
  if (!run.grounded) {
    run.vy -= CFG.gravity * dt;
    run.y += run.vy * dt;
    if (run.y <= 0 && run.vy <= 0) {
      run.y = 0;
      run.vy = 0;
      run.grounded = true;
      events.push('land');
    }
  }

  while (run.nextX < run.x + CFG.spawnAhead) spawn(run);

  for (const c of run.cats) {
    c.x -= c.speed * dt;
    if (c.done) continue;
    if (Math.abs(c.x - run.x) < CFG.dogHalf + CFG.catHalf && run.y < CFG.catHeight - 0.05) {
      run.dead = true;
      c.hit = true;
      events.push('hit');
      break;
    }
    if (c.x < run.x) {
      c.done = true; // el perro ya pasó por encima: punto
      run.score += 1;
      events.push('coin');
    }
  }
  run.cats = run.cats.filter((c) => c.x > run.x - CFG.cleanup);
  return events;
}
