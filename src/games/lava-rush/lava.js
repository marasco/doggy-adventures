// Lógica pura de "Lava ascendente" (sin three, se prueba desde Node).
// Edificios quietos que van subiendo de a poco (una ciudad en ladera) y una lava que sube sin parar.
// Usa la física del perro de dachshund-jump: cada edificio es { x, w, h, amp: 0, freq: 0, phase: 0 }.
// Cada edificio nuevo al que llegás = 1 punto y 1 moneda (en game.js).

export const CFG = {
  ramp: 30, // edificios hasta llegar a la dificultad máxima
  lavaStart: 7, // altura inicial de la lava (el primer techo está a 14)
  lavaSpeedMin: 0.55, // m/s al principio
  lavaSpeedMax: 1.2, // m/s al final de la rampa
  lavaRamp: 30, // puntos para llegar a ~63 % de la velocidad máxima
  maxLead: 15, // la lava nunca queda más lejos que esto por debajo del perro
  catchUp: 0.35, // y si te adelantás más de eso, acelera para alcanzarte
  burnMargin: 0.2, // el perro se quema cuando sus patas quedan tanto por debajo de la lava
};

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, k) => a + (b - a) * k;

export function createLavaLevel(seed = (Math.random() * 2 ** 31) | 0) {
  const rng = mulberry32(seed);
  const buildings = [];
  let edge = 0;

  function add() {
    const i = buildings.length;
    if (i === 0) {
      buildings.push({ x: 4, w: 8, h: 14, amp: 0, freq: 0, phase: 0 });
      edge = 8;
      return;
    }
    const prev = buildings[i - 1];
    const d = Math.min(1, i / CFG.ramp);
    const w = Math.max(3.2, lerp(6.5, 3.6, d) + (rng() - 0.5));
    // casi siempre sube (hay que escapar de la lava); a veces baja un poco
    const rise = lerp(0.8, 1.15, d);
    const delta = rng() < 0.12 ? -(0.4 + rng() * 1.0) : Math.min(1.8, rise * (0.4 + rng() * 1.4));
    // si el salto es hacia arriba, el hueco tiene que ser más corto para que se llegue
    const gap = Math.max(2.4, lerp(2.6, 5.4, d) + rng() * 0.3 - Math.max(0, delta) * 0.6);
    const left = edge + gap;
    buildings.push({ x: left + w / 2, w, h: prev.h + delta, amp: 0, freq: 0, phase: 0 });
    edge = left + w;
  }

  add();
  return {
    seed,
    buildings,
    bones: [],
    ensure(x) {
      while (edge < x) add();
    },
  };
}

export function createLava() {
  return { y: CFG.lavaStart, speed: CFG.lavaSpeedMin };
}

// Sube la lava dt segundos. `score` = edificios alcanzados, `dogY` = altura del perro.
export function stepLava(lava, dogY, score, dt) {
  const p = 1 - Math.exp(-score / CFG.lavaRamp);
  let speed = lerp(CFG.lavaSpeedMin, CFG.lavaSpeedMax, p);
  const lead = dogY - lava.y;
  if (lead > CFG.maxLead) speed += (lead - CFG.maxLead) * CFG.catchUp;
  lava.speed = speed;
  lava.y += speed * dt;
}

export const burned = (lava, dogY) => dogY < lava.y - CFG.burnMargin;
