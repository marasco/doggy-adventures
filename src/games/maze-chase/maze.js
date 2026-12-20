// Lógica pura de "Laberinto de gatos" (sin three, se prueba desde Node).
// Como el Pac-Man: doggy come huesitos por el laberinto, cuatro gatos lo persiguen. Si agarra un hueso grande,
// los gatos se asustan un rato y puede comérselos (vuelven como ojitos a la casa y reviven).
// Coordenadas en casillas: x a la derecha, y hacia abajo. La fila del túnel se une por los costados.

//  # pared · . huesito · o hueso grande · ' ' piso vacío · - puerta de la casa de los gatos · G casa · P doggy
export const MAP = [
  '###################',
  '#........#........#',
  '#o##.###.#.###.##o#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.###.#.###.####',
  '####.#       #.####',
  '####.# ##-## #.####',
  '    .  #GGG#  .    ',
  '####.# ##### #.####',
  '####.#       #.####',
  '####.###.#.###.####',
  '#........#........#',
  '#.##.###.#.###.##.#',
  '#o.#.....P.....#.o#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '#.######.#.######.#',
  '#.................#',
  '###################',
];

export const COLS = MAP[0].length;
export const ROWS = MAP.length;
export const DX = [0, -1, 0, 1]; // 0 arriba, 1 izquierda, 2 abajo, 3 derecha
export const DY = [-1, 0, 1, 0];
export const opposite = (d) => (d + 2) % 4;

export const CFG = {
  dogSpeed: 6.4, // casillas por segundo
  catSpeed: 4.4,
  scaredSpeed: 3.4,
  eatenSpeed: 12,
  leaveSpeed: 4,
  scaredTime: 10,
  lives: 5,
  catchDist: 0.6,
  release: [0, 5, 11, 18], // cuándo sale cada gato de la casa (segundos)
  comboWindow: 1.3, // segundos máximos entre huesitos para mantener la racha
  comboStep: 12, // cada tantos huesitos seguidos sube el multiplicador (hasta x4)
  itemAt: [0.3, 0.65], // cuándo aparece cada bonus (fracción de huesitos comidos)
  itemTime: 11, // segundos que dura un bonus en el laberinto
  fruitPoints: 300,
  shoePoints: 100,
  turboTime: 6,
  turboMult: 1.35,
  lifeBonus: 500, // puntos por cada vida que queda al limpiar el laberinto
  revive: 1.2, // un gato comido espera esto en la casa antes de volver a salir
  schedule: [['scatter', 8], ['chase', 14], ['scatter', 8], ['chase', 16], ['scatter', 7], ['chase', Infinity]],
};

export const DOOR = (() => {
  for (let y = 0; y < ROWS; y++) { const x = MAP[y].indexOf('-'); if (x >= 0) return { x, y }; }
  return null;
})();
export const DOG_START = (() => {
  for (let y = 0; y < ROWS; y++) { const x = MAP[y].indexOf('P'); if (x >= 0) return { x, y }; }
  return null;
})();
export const comboMult = (n) => Math.min(4, 1 + Math.floor(n / CFG.comboStep));
export const lifeBonus = (g) => Math.max(0, g.lives) * CFG.lifeBonus;
const HOME = { x: DOOR.x, y: DOOR.y + 1 }; // centro de la casa
const OUT = { x: DOOR.x, y: DOOR.y - 1 }; // justo afuera de la puerta
export const ITEM_POS = { x: DOOR.x, y: DOOR.y + 3 }; // abajo de la casa de los gatos
const CORNERS = [
  { x: COLS - 2, y: 1 },
  { x: 1, y: 1 },
  { x: COLS - 2, y: ROWS - 2 },
  { x: 1, y: ROWS - 2 },
];

const wrapX = (x) => (x + COLS) % COLS;
const cell = (x, y) => (y < 0 || y >= ROWS ? '#' : MAP[y][wrapX(x)]);
export function passable(x, y, door = false) {
  const c = cell(x, y);
  return c !== '#' && (c !== '-' || door);
}

// distancia (en casillas) desde cada casilla hasta el objetivo, dando la vuelta por el túnel
const bfsCache = new Map();
export function distMap(tx, ty, door) {
  const key = `${tx},${ty},${door ? 1 : 0}`;
  if (bfsCache.has(key)) return bfsCache.get(key);
  const d = new Int16Array(COLS * ROWS).fill(-1);
  if (passable(tx, ty, door)) {
    const q = [[tx, ty]];
    d[ty * COLS + tx] = 0;
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (let k = 0; k < 4; k++) {
        const nx = wrapX(x + DX[k]);
        const ny = y + DY[k];
        if (!passable(nx, ny, door) || d[ny * COLS + nx] >= 0) continue;
        d[ny * COLS + nx] = d[y * COLS + x] + 1;
        q.push([nx, ny]);
      }
    }
  }
  bfsCache.set(key, d);
  return d;
}

export function createGame(seed = 1) {
  let s = seed | 0;
  const rng = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pellets = new Uint8Array(COLS * ROWS); // 1 huesito, 2 hueso grande
  let left = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = MAP[y][x];
    if (c === '.') { pellets[y * COLS + x] = 1; left++; } else if (c === 'o') { pellets[y * COLS + x] = 2; left++; }
  }
  const g = {
    rng, pellets, left, total: left, score: 0, lives: CFG.lives, clock: 0, modeIdx: 0, modeT: 0, mode: 'scatter',
    scared: 0, chain: 0, dead: false, over: false, won: false, harmless: false, eaten: 0,
    comboN: 0, comboT: 0, comboMult: 1, bestMult: 1, turbo: 0, item: null, spawned: 0, itemsTaken: 0,
    dog: null, cats: [], events: [],
  };
  resetPositions(g);
  return g;
}

function resetPositions(g) {
  g.dog = { tx: DOG_START.x, ty: DOG_START.y, dir: -1, p: 0, want: -1, face: 3 };
  g.cats = [0, 1, 2, 3].map((i) => ({
    id: i,
    tx: i === 0 ? OUT.x : HOME.x + (i - 2),
    ty: i === 0 ? OUT.y : HOME.y,
    dir: i === 0 ? 1 : -1,
    p: 0,
    state: i === 0 ? 'roam' : 'house',
    scared: false,
    release: CFG.release[i],
  }));
  g.clock = 0;
  g.modeIdx = 0;
  g.modeT = 0;
  g.mode = CFG.schedule[0][0];
  g.scared = 0;
  g.chain = 0;
  g.dead = false;
  g.turbo = 0;
  g.comboN = 0;
  g.comboT = 0;
  g.comboMult = 1;
}

export function pos(e) {
  return { x: e.tx + DX[e.dir >= 0 ? e.dir : 0] * (e.dir >= 0 ? e.p : 0), y: e.ty + DY[e.dir >= 0 ? e.dir : 0] * (e.dir >= 0 ? e.p : 0) };
}

// mueve una entidad `dist` casillas; en cada centro de casilla pide dirección a choose(e) y avisa con onTile(e)
function advance(e, dist, choose, onTile) {
  let guard = 0;
  while (dist > 1e-9 && guard++ < 8) {
    if (e.p === 0) {
      e.dir = choose(e);
      if (e.dir < 0) return;
    }
    const step = Math.min(dist, 1 - e.p);
    e.p += step;
    dist -= step;
    if (e.p >= 1 - 1e-9) {
      e.tx = wrapX(e.tx + DX[e.dir]);
      e.ty += DY[e.dir];
      e.p = 0;
      onTile(e);
    }
  }
}

// da media vuelta en el medio de una casilla (sirve para doggy y para los gatos que se asustan)
function flip(e) {
  if (e.dir < 0) return;
  if (e.p > 0) {
    e.tx = wrapX(e.tx + DX[e.dir]);
    e.ty += DY[e.dir];
    e.p = 1 - e.p;
  }
  e.dir = opposite(e.dir);
}

function dogChoose(g) {
  return (e) => {
    if (e.want >= 0 && passable(e.tx + DX[e.want], e.ty + DY[e.want])) { e.face = e.want; return e.want; }
    if (e.dir >= 0 && passable(e.tx + DX[e.dir], e.ty + DY[e.dir])) return e.dir;
    return -1;
  };
}

function collectItem(g, e) {
  const it = g.item;
  if (!it || e.tx !== it.x || e.ty !== it.y) return;
  g.item = null;
  g.itemsTaken++;
  const points = it.kind === 'fruit' ? CFG.fruitPoints : CFG.shoePoints;
  g.score += points;
  if (it.kind === 'shoe') g.turbo = CFG.turboTime;
  g.events.push({ type: 'item', kind: it.kind, points, x: it.x, y: it.y });
}

function eatAt(g, e) {
  collectItem(g, e);
  const i = e.ty * COLS + e.tx;
  const v = g.pellets[i];
  if (!v) return;
  g.pellets[i] = 0;
  g.left--;
  if (v === 1) {
    g.comboN = g.comboT > 0 ? g.comboN + 1 : 1;
    g.comboT = CFG.comboWindow;
    const m = comboMult(g.comboN);
    const points = 10 * m;
    g.score += points;
    g.events.push({ type: 'pellet', x: e.tx, y: e.ty, points, mult: m });
    if (m > g.comboMult) { g.comboMult = m; g.bestMult = Math.max(g.bestMult, m); g.events.push({ type: 'combo', mult: m, x: e.tx, y: e.ty }); }
    const eaten = g.total - g.left;
    if (!g.item && g.spawned < CFG.itemAt.length && eaten >= Math.floor(g.total * CFG.itemAt[g.spawned])) {
      g.item = { kind: g.spawned % 2 === 0 ? 'fruit' : 'shoe', x: ITEM_POS.x, y: ITEM_POS.y, t: CFG.itemTime };
      g.spawned++;
      g.events.push({ type: 'itemSpawn', kind: g.item.kind });
    }
  } else {
    g.comboT = CFG.comboWindow;
    g.score += 50;
    g.scared = CFG.scaredTime;
    g.chain = 0;
    for (const c of g.cats) if (c.state !== 'eaten' && !c.scared) { c.scared = true; if (c.state === 'roam') flip(c); }
    g.events.push({ type: 'power', x: e.tx, y: e.ty });
  }
  if (g.left === 0) { g.won = true; g.events.push({ type: 'win' }); }
}

function aheadOfDog(g, n) {
  const d = g.dog;
  const k = d.dir >= 0 ? d.dir : d.face;
  return { x: Math.max(0, Math.min(COLS - 1, d.tx + DX[k] * n)), y: Math.max(0, Math.min(ROWS - 1, d.ty + DY[k] * n)) };
}

function targetFor(g, c) {
  const d = g.dog;
  let t = { x: d.tx, y: d.ty };
  if (g.mode === 'scatter') return CORNERS[c.id];
  if (c.id === 1) t = aheadOfDog(g, 4);
  else if (c.id === 2) {
    const a = aheadOfDog(g, 2);
    const r = g.cats[0];
    t = { x: Math.max(0, Math.min(COLS - 1, a.x * 2 - r.tx)), y: Math.max(0, Math.min(ROWS - 1, a.y * 2 - r.ty)) };
  } else if (c.id === 3) {
    const far = distMap(d.tx, d.ty, false)[c.ty * COLS + c.tx];
    if (far >= 0 && far < 8) return CORNERS[3];
  }
  if (!passable(t.x, t.y)) t = { x: d.tx, y: d.ty };
  return t;
}

function catChoose(g) {
  return (c) => {
    const door = c.state === 'leave' || c.state === 'eaten';
    let target;
    if (c.state === 'leave') target = OUT;
    else if (c.state === 'eaten') target = HOME;
    else if (c.scared) target = null;
    else target = targetFor(g, c);
    const back = c.dir >= 0 ? opposite(c.dir) : -1;
    const options = [];
    for (let k = 0; k < 4; k++) {
      if (k === back) continue;
      if (passable(c.tx + DX[k], c.ty + DY[k], door)) options.push(k);
    }
    if (!options.length) return back >= 0 && passable(c.tx + DX[back], c.ty + DY[back], door) ? back : -1;
    if (!target) return options[(g.rng() * options.length) | 0];
    const dm = distMap(target.x, target.y, door);
    let best = options[0];
    let bestD = Infinity;
    for (const k of options) {
      const nx = wrapX(c.tx + DX[k]);
      const ny = c.ty + DY[k];
      const v = dm[ny * COLS + nx];
      const score = v < 0 ? 1e6 : v;
      if (score < bestD) { bestD = score; best = k; }
    }
    return best;
  };
}

function catTile(g, c) {
  if (c.state === 'leave' && c.tx === OUT.x && c.ty === OUT.y) c.state = 'roam';
  else if (c.state === 'eaten' && c.tx === HOME.x && c.ty === HOME.y) {
    c.state = 'house';
    c.dir = -1;
    c.p = 0;
    c.scared = false;
    c.release = g.clock + CFG.revive;
    g.events.push({ type: 'revive', id: c.id });
  }
}

const catSpeed = (g, c) => (c.state === 'eaten' ? CFG.eatenSpeed : c.state === 'leave' ? CFG.leaveSpeed : c.scared ? CFG.scaredSpeed : CFG.catSpeed);

function sub(g, input, dt) {
  g.clock += dt;
  const d = g.dog;
  d.want = input.want ?? -1;
  // media vuelta en el medio del pasillo
  if (d.want >= 0 && d.dir >= 0 && d.want === opposite(d.dir)) flip(d);
  advance(d, CFG.dogSpeed * (g.turbo > 0 ? CFG.turboMult : 1) * dt, dogChoose(g), (e) => eatAt(g, e));

  if (g.turbo > 0) g.turbo = Math.max(0, g.turbo - dt);
  if (g.comboT > 0) {
    g.comboT -= dt;
    if (g.comboT <= 0) { g.comboT = 0; g.comboN = 0; g.comboMult = 1; g.events.push({ type: 'comboEnd' }); }
  }
  if (g.item) {
    g.item.t -= dt;
    if (g.item.t <= 0) { g.item = null; g.events.push({ type: 'itemGone' }); }
  }

  if (g.scared > 0) {
    g.scared -= dt;
    if (g.scared <= 0) { g.scared = 0; for (const c of g.cats) c.scared = false; }
  } else {
    g.modeT += dt;
    const [, len] = CFG.schedule[g.modeIdx];
    if (g.modeT >= len && g.modeIdx < CFG.schedule.length - 1) {
      g.modeIdx++;
      g.modeT = 0;
      g.mode = CFG.schedule[g.modeIdx][0];
      for (const c of g.cats) if (c.state === 'roam') flip(c);
    }
  }

  for (const c of g.cats) {
    if (c.state === 'house') {
      if (g.clock >= c.release) { c.state = 'leave'; c.dir = -1; c.p = 0; }
      else continue;
    }
    advance(c, catSpeed(g, c) * dt, catChoose(g), (e) => catTile(g, e));
  }

  // choques
  if (g.won || g.dead) return;
  const dp = pos(d);
  for (const c of g.cats) {
    if (c.state === 'house' || c.state === 'eaten') continue;
    const cp = pos(c);
    if (Math.hypot(cp.x - dp.x, cp.y - dp.y) > CFG.catchDist) continue;
    if (c.scared) {
      c.state = 'eaten';
      c.scared = false;
      const pts = 200 * 2 ** g.chain;
      g.chain = Math.min(3, g.chain + 1);
      g.score += pts;
      g.eaten++;
      g.events.push({ type: 'eatCat', id: c.id, points: pts });
    } else if (!g.harmless) {
      g.dead = true;
      g.events.push({ type: 'dead' });
      return;
    }
  }
}

// input: { want: dirección pedida (0-3) o -1 }. Devuelve y vacía la lista de eventos.
export function step(g, input, dt) {
  if (g.won || g.dead || g.over) return [];
  const n = Math.max(1, Math.ceil(dt / (1 / 60)));
  for (let i = 0; i < n && !g.dead && !g.won; i++) sub(g, input, dt / n);
  const ev = g.events;
  g.events = [];
  return ev;
}

// después de que doggy pierde una vida: vuelven todos a su lugar (los huesitos comidos siguen comidos)
export function loseLife(g) {
  g.lives--;
  if (g.lives <= 0) { g.over = true; return; }
  resetPositions(g);
}
