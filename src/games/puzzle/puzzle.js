// Lógica pura del rompecabezas (sin three, se prueba desde Node).
// Vista desde arriba: x hacia la derecha, z hacia ABAJO de la pantalla (arriba de la pantalla = -z).
// A la izquierda hay una alfombra con las piezas mezcladas y a la derecha el tablero con una casilla por pieza.
// Una pieza solo "queda" si se suelta en su casilla correcta; en otra casilla vuelve a la alfombra.

export const CFG = {
  cols: 4,
  rows: 3,
  size: 2.4, // lado de cada pieza/casilla
  board: { cx: 8.4, cz: 0 }, // centro del tablero
  rug: { x0: -14, x1: -1.6, z0: -6.8, z1: 6.8 }, // alfombra donde se desparraman las piezas
  room: { hx: 14.8, hz: 8.4 }, // límites donde puede caminar doggy
  grabRange: 2.0, // distancia para agarrar una pieza
  reach: 1.5, // la pieza se suelta a esta distancia delante de doggy
  minGap: 3.1, // separación mínima entre piezas al mezclarlas
};

export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TEMPLATE_COUNT = 8; // dibujos distintos (ver pictures.js)

// Elige un dibujo distinto del anterior.
export function pickTemplate(last, rng = Math.random) {
  let n = Math.floor(rng() * TEMPLATE_COUNT);
  if (n === last) n = (n + 1 + Math.floor(rng() * (TEMPLATE_COUNT - 1))) % TEMPLATE_COUNT;
  return n;
}

export function boardRect(cfg = CFG) {
  const w = cfg.cols * cfg.size;
  const h = cfg.rows * cfg.size;
  return { left: cfg.board.cx - w / 2, top: cfg.board.cz - h / 2, w, h };
}
export function slotCenter(col, row, cfg = CFG) {
  const b = boardRect(cfg);
  return [b.left + (col + 0.5) * cfg.size, b.top + (row + 0.5) * cfg.size];
}
// casilla del tablero bajo el punto (x, z), o null
export function slotAt(x, z, cfg = CFG) {
  const b = boardRect(cfg);
  const col = Math.floor((x - b.left) / cfg.size);
  const row = Math.floor((z - b.top) / cfg.size);
  return col >= 0 && col < cfg.cols && row >= 0 && row < cfg.rows ? { col, row } : null;
}

// Arma un rompecabezas nuevo: piezas con sus bordes (1 = lengüeta hacia afuera, -1 = hacia adentro, 0 = borde recto)
// y posiciones mezcladas sobre la alfombra.
export function createPuzzle(seed = (Math.random() * 2 ** 31) | 0, cfg = CFG) {
  const rng = mulberry32(seed);
  const { cols, rows } = cfg;
  // lengüetas: horizontales entre (r,c) y (r,c+1); verticales entre (r,c) y (r+1,c)
  const hTab = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => (rng() < 0.5 ? 1 : -1)));
  const vTab = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => (rng() < 0.5 ? 1 : -1)));
  const pieces = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      pieces.push({
        id: r * cols + c,
        col: c,
        row: r,
        edges: {
          top: r === 0 ? 0 : -vTab[r - 1][c],
          bottom: r === rows - 1 ? 0 : vTab[r][c],
          left: c === 0 ? 0 : -hTab[r][c - 1],
          right: c === cols - 1 ? 0 : hTab[r][c],
        },
        x: 0,
        z: 0,
        yaw: 0,
        state: 'floor', // floor | carried | placed
      });
    }
  }
  const puzzle = { seed, cols, rows, size: cfg.size, pieces, rng };
  scatter(puzzle, cfg);
  return puzzle;
}

// Desparrama las piezas que están en el piso por la alfombra, sin que se pisen.
// Sin `only`: reparte todas en una grilla de casilleros con un poco de azar (así nunca se superponen).
// Con `only`: ubica solo esas piezas en el lugar más libre que encuentre (cuando una vuelve por una casilla equivocada).
export function scatter(puzzle, cfg = CFG, only = null) {
  const { x0, x1, z0, z1 } = cfg.rug;
  const rng = puzzle.rng;
  if (!only) {
    const gc = 3;
    const gr = Math.ceil(puzzle.pieces.length / gc);
    const cw = (x1 - x0) / gc;
    const ch = (z1 - z0) / gr;
    const cells = Array.from({ length: gc * gr }, (_, i) => i).sort(() => rng() - 0.5);
    puzzle.pieces.forEach((p, i) => {
      const cell = cells[i];
      const jx = (rng() - 0.5) * Math.max(0, cw - cfg.size - 0.4);
      const jz = (rng() - 0.5) * Math.max(0, ch - cfg.size - 0.4);
      p.x = x0 + ((cell % gc) + 0.5) * cw + jx;
      p.z = z0 + (Math.floor(cell / gc) + 0.5) * ch + jz;
      p.yaw = (rng() - 0.5) * 0.7;
      p.state = 'floor';
    });
    return;
  }
  for (const p of only) {
    const others = puzzle.pieces.filter((q) => q !== p && q.state === 'floor');
    let best = [(x0 + x1) / 2, (z0 + z1) / 2];
    let bestD = -1;
    for (let tries = 0; tries < 120; tries++) {
      const x = x0 + 1.4 + rng() * (x1 - x0 - 2.8);
      const z = z0 + 1.4 + rng() * (z1 - z0 - 2.8);
      const d = others.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.z - z)), Infinity);
      if (d > bestD) { bestD = d; best = [x, z]; }
    }
    p.x = best[0];
    p.z = best[1];
    p.yaw = (rng() - 0.5) * 0.7;
    p.state = 'floor';
  }
}

export function nearestPiece(puzzle, x, z, range = CFG.grabRange) {
  let best = null;
  let bd = range;
  for (const p of puzzle.pieces) {
    if (p.state !== 'floor') continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Soltar la pieza `piece` en (x, z). Devuelve { result: 'placed' | 'wrong' | 'floor', slot? }.
//  placed: casilla correcta (queda fija)   wrong: casilla equivocada u ocupada (vuelve a la alfombra)   floor: fuera del tablero
export function dropPiece(puzzle, piece, x, z, cfg = CFG) {
  const slot = slotAt(x, z, cfg);
  if (!slot) {
    piece.state = 'floor';
    piece.x = x;
    piece.z = z;
    return { result: 'floor' };
  }
  const occupied = puzzle.pieces.some((p) => p.state === 'placed' && p.col === slot.col && p.row === slot.row);
  if (slot.col === piece.col && slot.row === piece.row && !occupied) {
    piece.state = 'placed';
    [piece.x, piece.z] = slotCenter(slot.col, slot.row, cfg);
    piece.yaw = 0;
    return { result: 'placed', slot };
  }
  piece.state = 'floor';
  scatter(puzzle, cfg, [piece]);
  return { result: 'wrong', slot };
}

export const placedCount = (puzzle) => puzzle.pieces.filter((p) => p.state === 'placed').length;
export const isComplete = (puzzle) => puzzle.pieces.every((p) => p.state === 'placed');

export function clampToRoom(x, z, cfg = CFG) {
  return [Math.max(-cfg.room.hx, Math.min(cfg.room.hx, x)), Math.max(-cfg.room.hz, Math.min(cfg.room.hz, z))];
}
