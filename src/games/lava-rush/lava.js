// Lógica pura de "Lava ascendente" (sin three, se prueba desde Node).
// Edificios quietos que van subiendo de a poco (una ciudad en ladera) y una lava que sube sin parar.
// Usa la física del perro de dachshund-jump: cada edificio es { x, w, h, amp: 0, freq: 0, phase: 0 }.
// Cada edificio nuevo al que llegás = 1 punto y 1 moneda (en game.js).

export const CFG = {
  ramp: 30, // edificios hasta llegar a la dificultad máxima
  lavaStart: 7, // altura inicial de la lava (el primer techo está a 14)
  lavaSpeedMin: 0.5, // m/s al principio
  lavaSpeedMax: 1.1, // m/s al final de la rampa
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
export function stepLava(lava, dogY, score, dt, mult = 1) {
  const p = 1 - Math.exp(-score / CFG.lavaRamp);
  let speed = lerp(CFG.lavaSpeedMin, CFG.lavaSpeedMax, p);
  const lead = dogY - lava.y;
  if (lead > CFG.maxLead) speed += (lead - CFG.maxLead) * CFG.catchUp;
  speed *= mult; // el hielo la frena
  lava.speed = speed;
  lava.y += speed * dt;
}

export const burned = (lava, dogY) => dogY < lava.y - CFG.burnMargin;

// ---------- novedades: ítems, racha e hitos (lógica pura) ----------
export const FX = {
  iceTime: 6, // segundos que dura el hielo
  iceMult: 0.2, // la lava sube a esta fracción de su velocidad con hielo
  waterDrop: 3.5, // metros que baja la lava con un balde de agua
  boneCoins: 3,
  comboWindow: 4, // segundos entre edificios nuevos para mantener la racha
  comboEvery: 3, // cada tantos edificios seguidos sube el multiplicador
  comboMax: 5,
  milestoneEvery: 10,
  milestoneCoins: 5,
  pickChance: 0.22,
};

function hash(seed, i) {
  let h = Math.imul(seed ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Ítem que hay sobre el techo del edificio i (o null). Determinista por semilla.
export function pickupFor(seed, i) {
  if (i < 2) return null;
  if (hash(seed, i) > FX.pickChance) return null;
  const r = hash(seed ^ 0x51ed, i);
  return r < 0.55 ? 'bone' : r < 0.8 ? 'ice' : 'water';
}

export function createCombo() {
  return { streak: 0, last: -999 };
}

export const comboMult = (combo) => Math.min(FX.comboMax, 1 + Math.floor(combo.streak / FX.comboEvery));

// Llegaste a un edificio nuevo en el instante t: devuelve las monedas que corresponden.
export function comboHit(combo, t) {
  combo.streak = t - combo.last <= FX.comboWindow ? combo.streak + 1 : 1;
  combo.last = t;
  return comboMult(combo);
}

export const comboAlive = (combo, t) => combo.streak > 0 && t - combo.last <= FX.comboWindow;

// Aplica un ítem. Devuelve las monedas que da.
export function applyPickup(kind, lava, fx) {
  if (kind === 'ice') {
    fx.ice = FX.iceTime;
    return 0;
  }
  if (kind === 'water') {
    lava.y -= FX.waterDrop;
    return 0;
  }
  return FX.boneCoins;
}
