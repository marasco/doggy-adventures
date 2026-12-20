// Lógica pura de "Almohadones" (sin three, se prueba desde Node).
// Doggy recorre una casa de 4 ambientes y busca 5 almohadones escondidos; cada uno hay que morderlo 3 veces para romperlo.
// Coordenadas: x a la derecha, z hacia abajo (hacia la cámara). Todo en metros-juego.

export const HALF = { x: 15, z: 11 };
export const DOG_R = 0.7;
export const CFG = { cushions: 5, bites: 3, reach: 2.6, minApart: 8, hot: 3.5, warm: 7 };
export const START = { x: -1.6, z: 2.2 };

// paredes: [x0, z0, x1, z1]
export const WALLS = [
  [-15, -11, 15, -10.5], [-15, 10.5, 15, 11], [-15, -11, -14.5, 11], [14.5, -11, 15, 11], // contorno
  [-0.25, -11, 0.25, -7], [-0.25, -4.5, 0.25, 4.5], [-0.25, 7, 0.25, 11], // pared del medio (dos puertas)
  [-15, -0.25, -9, 0.25], [-6.5, -0.25, -0.25, 0.25], // pared izquierda (puerta)
  [0.25, -0.25, 7, 0.25], [9.5, -0.25, 14.5, 0.25], // pared derecha (puerta)
];

export const ROOMS = [
  { id: 'living', name: 'Living', x0: -15, z0: -11, x1: 0, z1: 0, floor: 'wood' },
  { id: 'kitchen', name: 'Cocina', x0: 0, z0: -11, x1: 15, z1: 0, floor: 'tile' },
  { id: 'bedroom', name: 'Dormitorio', x0: -15, z0: 0, x1: 0, z1: 11, floor: 'carpet' },
  { id: 'study', name: 'Escritorio', x0: 0, z0: 0, x1: 15, z1: 11, floor: 'plank' },
];
export const roomOf = (x, z) => ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)?.id;

// muebles que bloquean: x, z (centro), w, d (medidas en el mundo), h, kind, color; rot = hacia dónde mira (radianes)
const PI2 = Math.PI / 2;
export const FURNITURE = [
  // living
  { kind: 'sofa', x: -10, z: -7.6, w: 5.2, d: 2.1, h: 1.0, color: 0x6d7fb3 },
  { kind: 'table', x: -9, z: -4.6, w: 3.2, d: 1.8, h: 0.8, color: 0x8a5a33 },
  { kind: 'tv', x: -14.1, z: -5, w: 0.8, d: 4, h: 1.0, color: 0x2b2b33 },
  { kind: 'bookcase', x: -14.1, z: -9.2, w: 0.8, d: 2.4, h: 1.7, color: 0x7a5231, rot: PI2 },
  { kind: 'armchair', x: -3.6, z: -1.8, w: 2, d: 2, h: 0.9, color: 0xd0a04a },
  { kind: 'lamp', x: -4.6, z: -9.8, w: 0.7, d: 0.7, h: 2.0, color: 0xf5d98a },
  { kind: 'plant', x: -1.5, z: -9.8, w: 1.2, d: 1.2, h: 1.6, color: 0x2f9e5b },
  { kind: 'plant', x: -13.9, z: -1.2, w: 1.2, d: 1.2, h: 1.6, color: 0x2f9e5b },
  // cocina
  { kind: 'counter', x: 8, z: -10, w: 12, d: 1.2, h: 1.0, color: 0xd9d4c7 },
  { kind: 'table', x: 7.5, z: -5, w: 4.2, d: 2.4, h: 1.0, color: 0xb98550 },
  { kind: 'chair', x: 5.3, z: -5, w: 0.9, d: 0.9, h: 0.9, color: 0xc8a06a, rot: PI2 },
  { kind: 'chair', x: 9.7, z: -5, w: 0.9, d: 0.9, h: 0.9, color: 0xc8a06a, rot: -PI2 },
  { kind: 'chair', x: 6.4, z: -3.1, w: 0.9, d: 0.9, h: 0.9, color: 0xc8a06a, rot: Math.PI },
  { kind: 'chair', x: 8.6, z: -3.1, w: 0.9, d: 0.9, h: 0.9, color: 0xc8a06a, rot: Math.PI },
  { kind: 'fridge', x: 13.9, z: -3, w: 1.4, d: 1.4, h: 1.8, color: 0xdfe6ea },
  { kind: 'pantry', x: 14.1, z: -7, w: 1.2, d: 1.8, h: 1.9, color: 0xc9b99a },
  // dormitorio
  { kind: 'bed', x: -11.2, z: 7.4, w: 4.6, d: 6.2, h: 0.8, color: 0xc9856b },
  { kind: 'nightstand', x: -7.7, z: 3.4, w: 1.2, d: 1.2, h: 0.8, color: 0x8a5a33 },
  { kind: 'wardrobe', x: -5.5, z: 9.9, w: 4, d: 1.2, h: 1.6, color: 0x7a5231 },
  { kind: 'dresser', x: -2.5, z: 10.0, w: 2, d: 1.2, h: 1.0, color: 0xb88a5a },
  { kind: 'beanbag', x: -4.2, z: 5.6, w: 1.8, d: 1.8, h: 0.7, color: 0x5aa9a0 },
  { kind: 'toybox', x: -7.6, z: 7.8, w: 1.6, d: 1.1, h: 0.7, color: 0xd9594c },
  // escritorio
  { kind: 'desk', x: 10, z: 9.8, w: 5, d: 1.3, h: 1.0, color: 0x9b7048 },
  { kind: 'chair', x: 10, z: 8.3, w: 0.9, d: 0.9, h: 0.9, color: 0x3c5a8a, rot: Math.PI },
  { kind: 'armchair', x: 12.6, z: 4.4, w: 2.2, d: 2.2, h: 0.9, color: 0xb25a4a },
  { kind: 'shelf', x: 3, z: 10.1, w: 4, d: 0.8, h: 1.5, color: 0x7a5231 },
  { kind: 'table', x: 6, z: 6.4, w: 2.6, d: 2.0, h: 0.8, color: 0x9b7048 },
  { kind: 'bookcase', x: 14.1, z: 7.7, w: 0.8, d: 3, h: 1.7, color: 0x7a5231, rot: -PI2 },
  { kind: 'cabinet', x: 13.9, z: 1.3, w: 1.2, d: 1.2, h: 1.1, color: 0x8a96a0 },
  { kind: 'plant', x: 1.3, z: 9.9, w: 1.2, d: 1.2, h: 1.6, color: 0x2f9e5b },
];

// escondites: debajo de las mesas y la cama, detrás de los muebles, en los rincones
// cover: con qué está tapado (mesa y cama ya son muebles; el resto son objetos que se agregan)
export const SPOTS = [
  { x: -9, z: -4.6, cover: 'table' }, { x: -10, z: -9.6, cover: 'sofa' }, { x: -3.4, z: -5.3, cover: 'box' }, // living
  { x: 7.5, z: -5, cover: 'table' }, { x: 13.4, z: -4.9, cover: 'nook' }, { x: 3.2, z: -2.1, cover: 'basket' }, { x: 11.5, z: -1.7, cover: 'blanket' }, // cocina
  { x: -11.2, z: 5.5, cover: 'bed' }, { x: -12.4, z: 2.5, cover: 'box' }, { x: -2.8, z: 8.0, cover: 'blanket' }, // dormitorio
  { x: 10, z: 9.8, cover: 'table' }, { x: 6, z: 6.4, cover: 'table' }, { x: 11.2, z: 1.8, cover: 'box' }, { x: 3.2, z: 2.6, cover: 'basket' }, // escritorio
].map((s) => ({ ...s, y: 0, room: roomOf(s.x, s.z) }));
export const COVER_SIZE = 2.0;
const COVERED = SPOTS.filter((s) => ['box', 'basket', 'blanket'].includes(s.cover));

export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rects = [
  ...WALLS.map(([x0, z0, x1, z1]) => [x0, z0, x1, z1]),
  ...COVERED.map((c) => [c.x - COVER_SIZE / 2, c.z - COVER_SIZE / 2, c.x + COVER_SIZE / 2, c.z + COVER_SIZE / 2]),
  ...FURNITURE.map((f) => [f.x - f.w / 2, f.z - f.d / 2, f.x + f.w / 2, f.z + f.d / 2]),
];

// empuja un círculo fuera de las paredes y los muebles
export function resolve(x, z, r = DOG_R) {
  for (let pass = 0; pass < 3; pass++) {
    for (const [x0, z0, x1, z1] of rects) {
      const cx = Math.max(x0, Math.min(x, x1));
      const cz = Math.max(z0, Math.min(z, z1));
      let dx = x - cx;
      let dz = z - cz;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 1e-6) { // el centro quedó adentro: salir por el lado más cercano que no dé a otra pared
        const exits = [[x - x0, -1, 0], [x1 - x, 1, 0], [z - z0, 0, -1], [z1 - z, 0, 1]].sort((a, b) => a[0] - b[0]);
        const clear = (px, pz) => !rects.some(([a0, b0, a1, b1]) => px > a0 - r * 0.5 && px < a1 + r * 0.5 && pz > b0 - r * 0.5 && pz < b1 + r * 0.5 && !(a0 === x0 && b0 === z0));
        const pick = exits.find((e) => clear(x + e[1] * (e[0] + r), z + e[2] * (e[0] + r))) || exits[0];
        x += pick[1] * (pick[0] + r);
        z += pick[2] * (pick[0] + r);
      } else {
        x = cx + (dx / d) * r;
        z = cz + (dz / d) * r;
      }
    }
  }
  x = Math.max(-HALF.x + 0.05, Math.min(HALF.x - 0.05, x)); // las paredes del contorno ya frenan; esto es solo red de seguridad
  z = Math.max(-HALF.z + 0.05, Math.min(HALF.z - 0.05, z));
  return [x, z];
}

// doggy mide ~3.4 de largo: lo tratamos como tres círculos (cabeza, cuerpo y cola) para que no atraviese paredes ni muebles con el cuerpo
export const BODY = { off: 0.7, r: 0.5 };
export function resolveDog(x, z, yaw) {
  const dx = Math.cos(yaw), dz = -Math.sin(yaw);
  for (let pass = 0; pass < 5; pass++) {
    for (const k of [0, 1, -1]) {
      const cx = x + dx * BODY.off * k, cz = z + dz * BODY.off * k;
      const [rx, rz] = resolve(cx, cz, k === 0 ? DOG_R : BODY.r);
      x += rx - cx; z += rz - cz;
    }
  }
  return [x, z];
}

// cuánto se mete el cuerpo (cabeza, centro o cola) en una pared o un mueble: 0 si no toca nada
export function sink(x, z, yaw) {
  const dx = Math.cos(yaw), dz = -Math.sin(yaw);
  let worst = 0;
  for (const k of [0, 1, -1]) {
    const cx = x + dx * BODY.off * k, cz = z + dz * BODY.off * k;
    const r = k === 0 ? DOG_R : BODY.r;
    for (const [x0, z0, x1, z1] of rects) worst = Math.max(worst, r - Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(z0 - cz, 0, cz - z1)));
  }
  return worst;
}
// mueve a doggy de (x,z) a (nx,nz): se desliza por las paredes y, si de todos modos el cuerpo quedaría metido, se queda donde estaba
export function moveDog(x, z, nx, nz, yaw) {
  for (const [tx, tz] of [[nx, nz], [nx, z], [x, nz]]) {
    const [rx, rz] = resolveDog(tx, tz, yaw);
    if (sink(rx, rz, yaw) < 0.06) return [rx, rz];
  }
  return [x, z];
}

// gira a doggy hacia `target` solo si al girar no mete la cabeza o la cola en una pared o un mueble
export function turnDog(x, z, yaw, target) {
  for (const f of [1, 0.5, 0.25]) {
    const y = yaw + (target - yaw) * f;
    const [rx, rz] = resolveDog(x, z, y);
    if (Math.hypot(rx - x, rz - z) < 0.03 && sink(x, z, y) < 0.06) return y;
  }
  return yaw;
}

// elige 5 escondites bien separados, repartidos por la casa
export function pickCushions(rng, n = CFG.cushions) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const pool = [...SPOTS].sort(() => rng() - 0.5);
    const chosen = [];
    for (const s of pool) {
      if (chosen.every((c) => Math.hypot(c.x - s.x, c.z - s.z) >= CFG.minApart)) chosen.push(s);
      if (chosen.length === n) break;
    }
    const rooms = new Set(chosen.map((c) => c.room));
    if (chosen.length === n && rooms.size >= 3) return chosen;
  }
  return [...SPOTS].slice(0, n);
}

export function createHunt(seed = 1) {
  const rng = mulberry32(seed);
  const spots = pickCushions(rng);
  return {
    cushions: spots.map((s, i) => ({ id: i, ...s, bites: 0, ripped: false, style: i % 5 })),
    ripped: 0,
    total: spots.length,
  };
}

export const nearestCushion = (h, x, z, range = Infinity) => {
  let best = null;
  let bd = range;
  for (const c of h.cushions) {
    if (c.ripped) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d <= bd) { bd = d; best = c; }
  }
  return best;
};

// morder: a la tercera mordida el almohadón se rompe
export function bite(h, x, z) {
  const c = nearestCushion(h, x, z, CFG.reach);
  if (!c) return { result: 'none' };
  c.bites++;
  if (c.bites >= CFG.bites) {
    c.ripped = true;
    h.ripped++;
    return { result: 'ripped', cushion: c };
  }
  return { result: 'bite', cushion: c };
}

export const isDone = (h) => h.ripped >= h.total;

// qué tan cerca está el más cercano: 'hot' | 'warm' | 'cold'
export function hotness(h, x, z) {
  const c = nearestCushion(h, x, z);
  if (!c) return { level: 'done', d: 0 };
  const d = Math.hypot(c.x - x, c.z - z);
  return { level: d < CFG.hot ? 'hot' : d < CFG.warm ? 'warm' : 'cold', d };
}

// ---------- novedades: objetos sueltos, combo y puntos ----------
// huesitos (puntos), rayo turbo (más velocidad) y nariz (flecha hacia el almohadón más cercano)
export const ITEM_CFG = { bone: 8, turbo: 2, nose: 1, reach: 1.7, minApart: 3.4, comboWindow: 3, turboTime: 6, noseTime: 9, turboMul: 1.45, boneScore: 25, biteScore: 10, ripScore: 100, maxMult: 5 };

// distancia al obstáculo más cercano
export const clearance = (x, z) => Math.min(...rects.map(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))));

export function pickItems(seed = 1) {
  const rng = mulberry32((seed * 7919 + 1337) | 0);
  const kinds = [...Array(ITEM_CFG.bone).fill('bone'), ...Array(ITEM_CFG.turbo).fill('turbo'), ...Array(ITEM_CFG.nose).fill('nose')];
  const items = [];
  for (let attempt = 0; attempt < 6000 && items.length < kinds.length; attempt++) {
    const x = -HALF.x + 1.5 + rng() * (HALF.x * 2 - 3);
    const z = -HALF.z + 1.5 + rng() * (HALF.z * 2 - 3);
    if (clearance(x, z) < 1.3) continue; // libre con margen (ni paredes ni muebles ni escondites)
    if (Math.hypot(x - START.x, z - START.z) < 3) continue;
    if (items.some((i) => Math.hypot(i.x - x, i.z - z) < ITEM_CFG.minApart)) continue;
    items.push({ id: items.length, kind: kinds[items.length], x, z, taken: false });
  }
  return items;
}

// agarra el objeto que quede al alcance (devuelve el objeto o null)
export function collect(items, x, z, reach = ITEM_CFG.reach) {
  for (const it of items) {
    if (it.taken || Math.hypot(it.x - x, it.z - z) > reach) continue;
    it.taken = true;
    return it;
  }
  return null;
}

export const multOf = (combo) => Math.min(ITEM_CFG.maxMult, 1 + Math.floor(combo / 3));
export const newScore = () => ({ score: 0, combo: 0, maxCombo: 0, timer: 0 });
// suma puntos usando el multiplicador actual y alarga la racha; devuelve lo ganado
export function addPoints(s, base) {
  const gain = base * multOf(s.combo);
  s.score += gain;
  s.combo++;
  s.maxCombo = Math.max(s.maxCombo, s.combo);
  s.timer = ITEM_CFG.comboWindow;
  return gain;
}
// la racha se corta si pasa mucho tiempo sin morder ni juntar nada
export function tickScore(s, dt) {
  if (s.combo > 0 && (s.timer -= dt) <= 0) { s.combo = 0; s.timer = 0; }
}
export const timeBonus = (elapsed) => Math.max(0, Math.round((180 - elapsed) * 3));
