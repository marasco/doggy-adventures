// Lógica pura de "Escondidas" (sin three, se prueba desde Node).
// Un jardín de noche que se genera distinto cada vez: obstáculos al azar y 5 gatos escondidos detrás de ellos.
// Coordenadas: x a la derecha, z hacia la cámara.

export const SIZE = { w: 36, h: 26 };
export const DOG_R = 0.7;
export const CFG = { cats: 5, count: 10, find: 1.25, minApart: 11, minFromStart: 12, gap: 2.0, sight: 3.8 };
export const START = { x: 0, z: 0 };
const BORDER = 0.6; // la pared del jardín frena al perro a esta distancia del borde

export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// tipo: [ancho min, ancho max, fondo min, fondo max]
const KINDS = {
  hedge: [4, 8, 1.1, 1.1],
  wall: [4, 6, 0.8, 0.8],
  crate: [1.6, 2.2, 1.6, 2.2],
  tree: [1.4, 1.4, 1.4, 1.4],
  rock: [1.8, 2.4, 1.8, 2.4],
  bench: [3, 3, 1.1, 1.1],
  tent: [2.6, 2.6, 2.6, 2.6],
  fountain: [3.6, 3.6, 3.6, 3.6],
  house: [4.2, 5, 3.8, 4.4],
  barn: [6, 6, 5, 5],
  silo: [2.6, 2.6, 2.6, 2.6],
  haystack: [2.2, 2.6, 2.2, 2.6],
  fence: [4, 7, 0.5, 0.5],
  well: [1.8, 1.8, 1.8, 1.8],
  tractor: [3.2, 3.2, 2, 2],
  doghouse: [1.8, 1.8, 1.8, 1.8],
};
const TURNABLE = ['hedge', 'wall', 'bench', 'fence'];

// lugares: cada uno con sus propios obstáculos (peso) y cantidad
export const THEMES = {
  garden: { name: 'el jardín', count: [30, 36], w: { hedge: 5, wall: 2, crate: 4, tree: 6, rock: 3, bench: 2, tent: 3, fountain: 1 } },
  farm: { name: 'la granja', count: [24, 30], w: { barn: 3, silo: 2, haystack: 6, fence: 6, tractor: 2, well: 1, tree: 3, crate: 3, rock: 1, house: 1 } },
  village: { name: 'el pueblo', count: [22, 28], w: { house: 7, hedge: 3, tree: 4, fence: 4, bench: 2, well: 1, crate: 2, doghouse: 2, fountain: 1 } },
};
export const THEME_IDS = Object.keys(THEMES);

const rectOf = (o) => [o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2];
const hx = SIZE.w / 2, hz = SIZE.h / 2;

// distancia del punto al rectángulo (0 si está adentro)
const distRect = (x, z, [x0, z0, x1, z1]) => Math.hypot(x - Math.max(x0, Math.min(x, x1)), z - Math.max(z0, Math.min(z, z1)));

// empuja un círculo fuera de los obstáculos y lo deja dentro del jardín
// el borde del jardín cuenta como cuatro paredes gruesas (así también frena la cabeza y la cola)
const EDGE = [[-hx - 8, -hz - 8, hx + 8, -hz], [-hx - 8, hz, hx + 8, hz + 8], [-hx - 8, -hz - 8, -hx, hz + 8], [hx, -hz - 8, hx + 8, hz + 8]];
const rectCache = new WeakMap();
const rectsFor = (obs) => { let r = rectCache.get(obs); if (!r || r.n !== obs.length) { r = [...EDGE, ...obs.map(rectOf)]; r.n = obs.length; rectCache.set(obs, r); } return r; };
export function resolve(obstacles, x, z, r = DOG_R) {
  for (let pass = 0; pass < 3; pass++) {
    for (const [x0, z0, x1, z1] of rectsFor(obstacles)) {
      const cx = Math.max(x0, Math.min(x, x1));
      const cz = Math.max(z0, Math.min(z, z1));
      const dx = x - cx, dz = z - cz;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 1e-6) { // el centro quedó adentro: salir por el lado más cercano
        const e = [[x - x0, -1, 0], [x1 - x, 1, 0], [z - z0, 0, -1], [z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        x += e[1] * (e[0] + r); z += e[2] * (e[0] + r);
      } else { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
    }
  }
  return [Math.max(-hx + 0.1, Math.min(hx - 0.1, x)), Math.max(-hz + 0.1, Math.min(hz - 0.1, z))];
}

// doggy mide ~3.4 de largo: tres círculos (cabeza, cuerpo y cola) para que el cuerpo no atraviese los obstáculos
export const BODY = { off: 1.0, r: 0.56 };
export function resolveDog(obstacles, x, z, yaw) {
  const dx = Math.cos(yaw), dz = -Math.sin(yaw);
  for (let pass = 0; pass < 5; pass++) {
    for (const k of [0, 1, -1]) {
      const cx = x + dx * BODY.off * k, cz = z + dz * BODY.off * k;
      const [rx, rz] = resolve(obstacles, cx, cz, k === 0 ? DOG_R : BODY.r);
      x += rx - cx; z += rz - cz;
    }
  }
  return [x, z];
}

// cuánto se mete el cuerpo (cabeza, centro o cola) en un obstáculo: 0 si no toca nada
export function sink(obstacles, x, z, yaw) {
  const dx = Math.cos(yaw), dz = -Math.sin(yaw);
  let worst = 0;
  for (const k of [0, 1, -1]) {
    const cx = x + dx * BODY.off * k, cz = z + dz * BODY.off * k;
    const r = k === 0 ? DOG_R : BODY.r;
    for (const [x0, z0, x1, z1] of rectsFor(obstacles)) worst = Math.max(worst, r - Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(z0 - cz, 0, cz - z1)));
  }
  return worst;
}
// mueve a doggy de (x,z) a (nx,nz): se desliza por las paredes y, si de todos modos el cuerpo quedaría metido, se queda donde estaba
export function moveDog(obstacles, x, z, nx, nz, yaw) {
  for (const [tx, tz] of [[nx, nz], [nx, z], [x, nz]]) {
    const [rx, rz] = resolveDog(obstacles, tx, tz, yaw);
    if (sink(obstacles, rx, rz, yaw) < 0.06) return [rx, rz];
  }
  return [x, z];
}

// gira a doggy hacia `target` solo si al girar no mete la cabeza o la cola en un obstáculo
export function turnDog(obstacles, x, z, yaw, target) {
  for (const f of [1, 0.5, 0.25]) {
    const y = yaw + (target - yaw) * f;
    const [rx, rz] = resolveDog(obstacles, x, z, y);
    if (Math.hypot(rx - x, rz - z) < 0.03 && sink(obstacles, x, z, y) < 0.06) return y;
  }
  return yaw;
}

function pickKind(rng, theme) {
  const list = Object.entries(THEMES[theme].w);
  let r = rng() * list.reduce((a, [, w]) => a + w, 0);
  for (const [name, w] of list) { r -= w; if (r <= 0) return [name, KINDS[name]]; }
  return [list[0][0], KINDS[list[0][0]]];
}

function scatter(rng, target, theme) {
  const obs = [];
  const gap = CFG.gap;
  for (let i = 0; i < 500 && obs.length < target; i++) {
    const [kind, k] = pickKind(rng, theme);
    let w = k[0] + rng() * (k[1] - k[0]);
    let d = k[2] + rng() * (k[3] - k[2]);
    const turn = TURNABLE.includes(kind) && rng() < 0.5; // algunos de costado
    if (turn) [w, d] = [d, w];
    const x = (rng() * 2 - 1) * (hx - gap - w / 2);
    const z = (rng() * 2 - 1) * (hz - gap - d / 2);
    const o = { kind, x, z, w, d, turn, v: (rng() * 4) | 0 };
    const [a0, b0, a1, b1] = rectOf(o);
    if (distRect(START.x, START.z, [a0, b0, a1, b1]) < 4) continue; // el comienzo queda despejado
    if (obs.some((p) => {
      const [c0, d0, c1, d1] = rectOf(p);
      return a0 < c1 + gap && a1 > c0 - gap && b0 < d1 + gap && b1 > d0 - gap;
    })) continue;
    obs.push(o);
  }
  return obs;
}

const CELL = 0.5;
function walkable(obs) {
  const nx = Math.round(SIZE.w / CELL), nz = Math.round(SIZE.h / CELL);
  const rs = rectsFor(obs);
  const okArr = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = -hx + (i + 0.5) * CELL, z = -hz + (j + 0.5) * CELL;
    okArr[j * nx + i] = rs.every(([x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) >= DOG_R - 1e-3) ? 1 : 0;
  }
  const ok = (i, j) => !!okArr[j * nx + i];
  const seen = new Uint8Array(nx * nz);
  const si = Math.floor((START.x + hx) / CELL), sj = Math.floor((START.z + hz) / CELL);
  const q = [[si, sj]];
  seen[sj * nx + si] = 1;
  let free = 0;
  for (let k = 0; k < okArr.length; k++) free += okArr[k];
  for (let k = 0; k < q.length; k++) {
    const [i, j] = q[k];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz || seen[b * nx + a] || !ok(a, b)) continue;
      seen[b * nx + a] = 1;
      q.push([a, b]);
    }
  }
  return { reach: q.length, free, has: (x, z) => { const i = Math.floor((x + hx) / CELL), j = Math.floor((z + hz) / CELL); return i >= 0 && j >= 0 && i < nx && j < nz && !!seen[j * nx + i]; } };
}

// lugares para esconderse: pegados a un obstáculo, del lado de atrás (alejado del centro)
function hidingSpots(rng, obs, walk) {
  const spots = [];
  for (const o of obs) {
    for (const [sx, sz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const off = 0.8;
      const x = o.x + sx * (o.w / 2 + off) + (sz ? (rng() - 0.5) * o.w * 0.6 : 0);
      const z = o.z + sz * (o.d / 2 + off) + (sx ? (rng() - 0.5) * o.d * 0.6 : 0);
      if (Math.abs(x) > hx - 1.2 || Math.abs(z) > hz - 1.2) continue;
      if (Math.hypot(x - START.x, z - START.z) < CFG.minFromStart) continue;
      if (obs.some((p) => distRect(x, z, rectOf(p)) < 0.6)) continue;
      if (!walk.has(x, z)) continue;
      spots.push({ x, z, kind: o.kind });
    }
  }
  return spots;
}

// ---------- novedades: objetos sueltos, racha de hallazgos y puntos ----------
// estrellas (puntos), linterna (ve más lejos un rato) y pez (flecha hacia el gato más cercano)
export const BONUS = { star: 8, lantern: 2, fish: 1, reach: 1.7, lanternTime: 9, fishTime: 10, lanternMul: 1.7, starScore: 25, catScore: 200, chainWindow: 25, maxMult: 4 };

function placeItems(rng, obs, walk, cats) {
  const kinds = [...Array(BONUS.star).fill('star'), ...Array(BONUS.lantern).fill('lantern'), ...Array(BONUS.fish).fill('fish')];
  const items = [];
  for (let attempt = 0; attempt < 4000 && items.length < kinds.length; attempt++) {
    const x = (rng() * 2 - 1) * (hx - 2), z = (rng() * 2 - 1) * (hz - 2);
    if (!walk.has(x, z)) continue;
    if (Math.hypot(x - START.x, z - START.z) < 4) continue;
    if (obs.some((p) => distRect(x, z, rectOf(p)) < 1.1)) continue;
    if (cats.some((c) => Math.hypot(c.x - x, c.z - z) < 2.5)) continue;
    if (items.some((i) => Math.hypot(i.x - x, i.z - z) < 4)) continue;
    items.push({ id: items.length, kind: kinds[items.length], x, z, taken: false });
  }
  return items;
}

// agarra el objeto que esté al alcance (devuelve el objeto o null)
export function collect(items, x, z, reach = BONUS.reach) {
  for (const it of items) {
    if (it.taken || Math.hypot(it.x - x, it.z - z) > reach) continue;
    it.taken = true;
    return it;
  }
  return null;
}

export const newScore = () => ({ score: 0, chain: 0, maxChain: 0, sinceFind: 0 });
export const tickScore = (s, dt) => { s.sinceFind += dt; };
export function starPoints(s) { s.score += BONUS.starScore; return BONUS.starScore; }
// hallar un gato: si pasó poco desde el anterior, la racha sube y el premio se multiplica
export function findPoints(s) {
  s.chain = s.chain > 0 && s.sinceFind <= BONUS.chainWindow ? s.chain + 1 : 1;
  s.maxChain = Math.max(s.maxChain, s.chain);
  const mult = Math.min(BONUS.maxMult, s.chain);
  const gain = BONUS.catScore * mult;
  s.score += gain;
  s.sinceFind = 0;
  return { gain, mult };
}
export const timeBonus = (elapsed) => Math.max(0, Math.round((240 - elapsed) * 2));

export function generate(seed = 1) {
  const rng = mulberry32(seed);
  const theme = THEME_IDS[(rng() * THEME_IDS.length) | 0];
  for (let attempt = 0; attempt < 60; attempt++) {
    const [c0, c1] = THEMES[theme].count;
    const obs = scatter(rng, c0 + ((rng() * (c1 - c0 + 1)) | 0), theme);
    const walk = walkable(obs);
    if (walk.reach < walk.free * 0.98) continue;
    const pool = hidingSpots(rng, obs, walk).sort(() => rng() - 0.5);
    const chosen = [];
    for (const s of pool) {
      if (chosen.every((c) => Math.hypot(c.x - s.x, c.z - s.z) >= CFG.minApart)) chosen.push(s);
      if (chosen.length === CFG.cats) break;
    }
    if (chosen.length < CFG.cats) continue;
    const items = placeItems(mulberry32(seed ^ 0x51ed27), obs, walk, chosen);
    return {
      seed,
      theme,
      obstacles: obs,
      items,
      cats: chosen.map((s, i) => ({ id: i, x: s.x, z: s.z, kind: s.kind, yaw: rng() * Math.PI * 2, found: false })),
      found: 0,
      total: CFG.cats,
    };
  }
  throw new Error('no se pudo generar el jardín');
}

export const nearestCat = (h, x, z, range = Infinity) => {
  let best = null, bd = range;
  for (const c of h.cats) {
    if (c.found) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d <= bd) { bd = d; best = c; }
  }
  return best;
};

// doggy se acerca a un gato escondido: lo encuentra. Devuelve los gatos nuevos encontrados.
export function look(h, x, z) {
  const out = [];
  for (const c of h.cats) if (!c.found && Math.hypot(c.x - x, c.z - z) <= CFG.find) { c.found = true; h.found++; out.push(c); }
  return out;
}
export const isDone = (h) => h.found >= h.total;
