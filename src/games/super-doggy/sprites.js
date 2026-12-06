// Arte en píxeles de Super Doggy, dibujado con canvas (sin archivos): sprites desde texto y casilleros de 16x16.
import { T } from './level.js';

const sprite = (rows, pal, flip = false) => {
  const w = rows[0].length, h = rows.length;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === '.' || !pal[ch]) continue;
      g.fillStyle = pal[ch];
      g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  }
  return c;
};

// ---------- doggy (16x12, mira a la derecha) ----------
const BODY = [
  '................',
  '...........bb...',
  '..........bbbb..',
  '.bb......dbbbwk.',
  '.bbbbbbbbdbbbbbk',
  '..bbbbbbbbbbbbb.',
  '..bbbbbbbbrrbbb.',
  '..llllllllbbbl..',
  '..bbbbbbbbbb....',
];
const LEGS = {
  idle: ['..bb..bb.bb.bb..', '..bb..bb.bb.bb..', '..kk..kk.kk.kk..'],
  runA: ['.bb..b....b..bb.', '.bb.bb...bb..bb.', '.kk.kk...kk..kk.'],
  runB: ['..b.bb..bb..b...', '...bb....bb.bb..', '...kk....kk.kk..'],
  jump: ['bb.......b...bb.', '.bb.....bb..bb..', '.kk.....kk..kk..'],
};
const DOG_PAL = {
  normal: { b: '#b3622c', d: '#5c2c12', l: '#e0a566', k: '#1b1b1b', w: '#ffffff', r: '#ff0068' },
};
const STAR_TINTS = ['#ffd23f', '#ff6f9c', '#4dd0ff', '#7bd88f'];

export function makeDog() {
  const out = {};
  const variants = [{ name: 'normal', pal: DOG_PAL.normal }, ...STAR_TINTS.map((c, i) => ({ name: 'star' + i, pal: { ...DOG_PAL.normal, b: c, l: '#fff6c8', d: '#7a4a10' } }))];
  for (const v of variants) {
    out[v.name] = {};
    for (const [f, legs] of Object.entries(LEGS)) {
      const rows = [...BODY, ...legs];
      out[v.name][f] = [sprite(rows, v.pal), sprite(rows, v.pal, true)]; // [derecha, izquierda]
    }
  }
  return out;
}

// ---------- enemigos (miran a la izquierda) ----------
const CAT = {
  a: ['.oo........oo.', '.ooo......ooo.', 'oooooooooooooo', 'oowkooooowkooo', 'oooooonnoooooo', 'oooooooooooooo', '.oooooooooooo.', '.oooooooooooo.', '..oooooooooo..', '..dd......dd..', '..dd......dd..'],
  b: ['.oo........oo.', '.ooo......ooo.', 'oooooooooooooo', 'oowkooooowkooo', 'oooooonnoooooo', 'oooooooooooooo', '.oooooooooooo.', '.oooooooooooo.', '..oooooooooo..', '...dd....dd...', '...dd....dd...'],
  squash: ['..............', '..............', '..............', '..............', '..............', '..............', '..............', '.oo........oo.', 'oooooooooooooo', 'ooxxooooooxxoo', '.dd........dd.'],
};
const CAT_PAL = { o: '#ff8a3d', d: '#a9501a', w: '#ffffff', k: '#111111', n: '#ff9ab5', x: '#111111' };
const HOG = {
  a: ['..s..s..s..s..', '.ssssssssssss.', 'ssssssssssssss', 'bbssssssssssss', 'bkbsssssssssss', 'bbbsssssssssss', '.bbsssssssssss', '..dd......dd..'],
  b: ['..s..s..s..s..', '.ssssssssssss.', 'ssssssssssssss', 'bbssssssssssss', 'bkbsssssssssss', 'bbbsssssssssss', '.bbsssssssssss', '...dd....dd...'],
};
const HOG_PAL = { s: '#5a3a82', b: '#e0b88a', d: '#3a2358', k: '#111111' };
const STAR = ['......yy......', '.....yyyy.....', 'yyyyyyyyyyyyyy', '.yyyyyyyyyyyy.', '..yyykyykyyy..', '...yyyyyyyy...', '..yyyyyyyyyy..', '.yyyy....yyyy.', '.yy........yy.'];
const BONE = ['ww......ww', 'wwwwwwwwww', 'wwwwwwwwww', 'ss......ss'];

export function makeActors() {
  const mk = (rows, pal) => [sprite(rows, pal), sprite(rows, pal, true)];
  return {
    catA: mk(CAT.a, CAT_PAL), catB: mk(CAT.b, CAT_PAL), catSquash: mk(CAT.squash, CAT_PAL),
    hogA: mk(HOG.a, HOG_PAL), hogB: mk(HOG.b, HOG_PAL),
    star: [sprite(STAR, { y: '#ffd23f', k: '#7a4a10' }), sprite(STAR, { y: '#fff3a0', k: '#7a4a10' })],
    bone: sprite(BONE, { w: '#fff8e0', s: '#d9c9a0' }),
  };
}

// ---------- casilleros 16x16 ----------
const cv = () => { const c = document.createElement('canvas'); c.width = 16; c.height = 16; return [c, c.getContext('2d')]; };
const R = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

export function makeTiles() {
  const tiles = {};
  const add = (key, fn) => { const [c, g] = cv(); fn(g); tiles[key] = c; };
  // piso: tierra con cuadrícula visible; con pasto cuando no hay nada arriba
  const dirt = (g) => {
    R(g, '#c8742c', 0, 0, 16, 16);
    R(g, '#9a5320', 0, 15, 16, 1); R(g, '#9a5320', 15, 0, 1, 16);
    R(g, '#e19650', 0, 0, 16, 1); R(g, '#e19650', 0, 0, 1, 16);
    R(g, '#a85d24', 4, 5, 2, 2); R(g, '#a85d24', 10, 10, 3, 2); R(g, '#d98a45', 9, 4, 2, 1);
  };
  add('ground', dirt);
  add('grass', (g) => { dirt(g); R(g, '#3ea84a', 0, 0, 16, 5); R(g, '#6be06f', 0, 0, 16, 1); R(g, '#2b8438', 0, 5, 16, 1); for (let x = 1; x < 16; x += 4) R(g, '#2b8438', x, 5, 2, 2); R(g, '#9a5320', 15, 0, 1, 16); });
  add('brick', (g) => {
    R(g, '#d0642c', 0, 0, 16, 16);
    R(g, '#6e2c10', 0, 0, 16, 1); R(g, '#6e2c10', 0, 7, 16, 1); R(g, '#6e2c10', 0, 15, 16, 1);
    R(g, '#6e2c10', 7, 0, 1, 7); R(g, '#6e2c10', 3, 8, 1, 7); R(g, '#6e2c10', 11, 8, 1, 7);
    R(g, '#f08a50', 1, 1, 6, 1); R(g, '#f08a50', 8, 1, 7, 1); R(g, '#f08a50', 4, 9, 7, 1); R(g, '#f08a50', 12, 9, 3, 1); R(g, '#f08a50', 0, 9, 3, 1);
  });
  const qblock = (g, hot) => {
    R(g, '#6e3a00', 0, 0, 16, 16);
    R(g, hot ? '#ffe066' : '#ffc41f', 1, 1, 14, 14);
    R(g, '#fff0a0', 1, 1, 14, 1); R(g, '#fff0a0', 1, 1, 1, 14);
    R(g, '#d98b00', 1, 14, 14, 1); R(g, '#d98b00', 14, 1, 1, 14);
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) R(g, '#8a4a00', x, y, 2, 2);
    const q = ['..xxxx..', '.xx..xx.', '.xx..xx.', '....xx..', '...xx...', '...xx...', '........', '...xx...'];
    q.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x') R(g, '#6e3a00', 4 + x, 4 + y, 1, 1); }));
  };
  add('q0', (g) => qblock(g, false));
  add('q1', (g) => qblock(g, true));
  add('used', (g) => { R(g, '#4a3a22', 0, 0, 16, 16); R(g, '#a88a5a', 1, 1, 14, 14); R(g, '#c8a874', 1, 1, 14, 1); R(g, '#c8a874', 1, 1, 1, 14); R(g, '#7a6038', 1, 14, 14, 1); R(g, '#7a6038', 14, 1, 1, 14); for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) R(g, '#4a3a22', x, y, 2, 2); });
  add('hard', (g) => { R(g, '#5a3a1a', 0, 0, 16, 16); R(g, '#d9b27a', 1, 1, 14, 14); R(g, '#f3d9a8', 1, 1, 14, 2); R(g, '#f3d9a8', 1, 1, 2, 14); R(g, '#a97c45', 3, 13, 12, 2); R(g, '#a97c45', 13, 3, 2, 12); R(g, '#c49a62', 4, 4, 8, 8); });
  // pipa verde: la boca (arriba) es más ancha que el cuerpo
  const pipeBody = (g, left) => {
    R(g, '#0f5a22', left ? 1 : 0, 0, 15, 16);
    R(g, '#2fb04a', left ? 2 : 0, 0, 14, 16);
    R(g, '#8de88d', left ? 3 : 1, 0, 3, 16);
    R(g, '#1b8a38', left ? 11 : 9, 0, 3, 16);
    R(g, '#0f5a22', left ? 1 : 15, 0, 1, 16);
  };
  const pipeTop = (g, left) => {
    R(g, '#0f5a22', 0, 0, 16, 16);
    R(g, '#2fb04a', left ? 1 : 0, 1, left ? 15 : 15, 14);
    R(g, '#8de88d', left ? 2 : 1, 2, 3, 12);
    R(g, '#1b8a38', left ? 11 : 9, 2, 3, 12);
    R(g, '#0f5a22', 0, 0, 16, 1); R(g, '#0f5a22', 0, 15, 16, 1);
  };
  add('pipeTL', (g) => pipeTop(g, true));
  add('pipeTR', (g) => pipeTop(g, false));
  add('pipeL', (g) => pipeBody(g, true));
  add('pipeR', (g) => pipeBody(g, false));
  return tiles;
}

export const tileKey = (v, t, above) => {
  switch (v) {
    case T.GROUND: return above === T.GROUND ? 'ground' : 'grass';
    case T.BRICK: return 'brick';
    case T.Q: return Math.floor(t * 4) % 6 === 0 ? 'q1' : 'q0';
    case T.USED: return 'used';
    case T.HARD: return 'hard';
    case T.PIPE_TL: return 'pipeTL';
    case T.PIPE_TR: return 'pipeTR';
    case T.PIPE_L: return 'pipeL';
    case T.PIPE_R: return 'pipeR';
    default: return null;
  }
};
