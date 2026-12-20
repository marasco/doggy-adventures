// Arte en píxeles de Super Doggy, dibujado con canvas (sin archivos): sprites desde texto y casilleros de 16x16.
// Todo se precalcula en canvases chicos; game.js solo hace drawImage.
import { T } from './level.js';

// ---------- utilidades de color ----------
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const A = hex(a), B = hex(b); return toHex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k); };
const lighten = (c, k) => mix(c, '#ffffff', k);
const darken = (c, k) => mix(c, '#000000', k);

// aleatorio determinista (mulberry32): los casilleros no cambian entre cuadros
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// sprite desde texto. `edge` oscurece el borde (abajo/costados) y aclara el de arriba: da volumen sin cambiar el tamaño.
const NO_EDGE = 'kwKn';
const sprite = (rows, pal, flip = false, edge = true) => {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const grid = rows.map((r) => r.padEnd(w, '.'));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && grid[y][x] !== '.' && pal[grid[y][x]];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = grid[y][x];
      if (ch === '.' || !pal[ch]) continue;
      let col = pal[ch];
      if (edge && !NO_EDGE.includes(ch)) {
        if (!on(x, y - 1)) col = lighten(col, 0.16);
        else if (!on(x, y + 1) || !on(x + 1, y) || !on(x - 1, y)) col = darken(col, 0.24);
      }
      g.fillStyle = col;
      g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  }
  return c;
};

// ---------- doggy (16 de ancho, mira a la derecha) ----------
// b pelo · h luz · d sombra · e oreja · l panza · m hocico · n nariz · t cola · f patas del lado lejano · r/R collar
const HEAD_UP = [
  '................',
  '..........ee....',
  '.........eebhb..',
  'tt.......eebbwk.',
];
const HEAD_BACK = [ // orejas al viento: al correr y al saltar
  '................',
  '..........bhb...',
  '.........bbhbb..',
  'tt......eeeebwk.',
];
const BODY_LOW = [
  '.ttbhhhhheebbbmn',
  '..bhhhbbbbbbbbb.',
  '..bbbbbbbbrrbbd.',
  '..lllllllbbbbbd.',
  '..ddddddddddd...',
];
const LEGS = {
  idle: ['..bb..ff.bb.ff..', '..bb..ff.bb.ff..', '..kk..kk.kk.kk..'],
  run0: ['.bb..f....f..bb.', '.bb.ff...ff..bb.', '.kk.kk...kk..kk.'],
  run1: ['..bb.ff..bb.ff..', '..kk.kk..kk.kk..'],
  run2: ['..b.ff..bb..f...', '...bb....bb.bb..', '...kk....kk.kk..'],
  run3: ['..bb.ff..bb.ff..', '..kk.kk..kk.kk..'],
  jump: ['bb.......b...bb.', '.bb.....bb..bb..', '.kk.....kk..kk..'],
};
const DOG_BASE = { b: '#b3622c', h: '#d58846', d: '#7c4119', e: '#5c2c12', l: '#e9bd82', m: '#e6b277', k: '#1b1b1b', n: '#1b1b1b', w: '#ffffff', r: '#ff0068', R: '#a8003f', t: '#9a5222', f: '#8a4a20' };
const tintPal = (base) => ({ ...DOG_BASE, b: base, h: lighten(base, 0.38), d: darken(base, 0.38), e: darken(base, 0.55), t: darken(base, 0.15), f: darken(base, 0.28), l: '#fff6c8', m: '#fff0b0' });
const STAR_TINTS = ['#ffd23f', '#ff6f9c', '#4dd0ff', '#7bd88f'];
const STAR_PALS = {};
STAR_TINTS.forEach((c, i) => { STAR_PALS['star' + i] = tintPal(c); });
// pelaje del perro y disfraz puestos en la tienda (ver shared/dog2d.js)
const lookPal = (L) => ({ ...DOG_BASE, b: L.base, h: L.c(0.2), d: L.c(-0.4), e: L.costume === 'pancho' || L.costume === 'classic' ? L.c(-0.5) : L.ear, l: L.costume === 'pancho' ? '#e8b45a' : L.belly, m: L.belly, t: L.tail || L.c(-0.15), f: L.c(-0.28), n: L.nose });
const PAD = 7; // filas de aire arriba para cuernos y orejas largas
// accesorios del disfraz, en píxeles [x, y, color] (mirando a la derecha; y ya incluye PAD)
const gearPixels = (L) => {
  const o = [], px = (x, y, c) => o.push([x, y, c]), col = (x, y0, y1, c) => { for (let y = y0; y <= y1; y++) px(x, y, c); };
  switch (L.costume) {
    case 'unicornio': px(13, 8, '#ffd24a'); px(13, 7, '#ffd24a'); px(14, 6, '#ffd24a'); px(14, 5, '#fff3a0'); px(8, 9, '#ff6fb8'); px(8, 10, '#b25cff'); px(7, 11, '#24a8ff'); px(8, 11, '#5c6dff'); break;
    case 'gato': px(10, 7, L.base); px(11, 7, L.base); px(10, 6, L.base); px(10, 8, '#ff9fb5'); px(13, 8, L.base); px(13, 7, L.base); px(14, 8, L.base); px(13, 6, L.base); break;
    case 'conejo': col(9, 1, 8, L.base); col(10, 1, 8, L.base); col(10, 2, 7, '#ffb0c4'); col(12, 3, 8, L.base); col(13, 3, 8, L.base); col(13, 4, 7, '#ffb0c4'); break;
    case 'tiburon': px(7, 8, '#5a7790'); px(6, 9, '#5a7790'); px(7, 9, '#5a7790'); for (let x = 5; x <= 8; x++) px(x, 10, '#5a7790'); break;
    case 'rata': for (const x of [9, 10, 12, 13]) { px(x, 7, L.base); } px(10, 7, '#f0a6b8'); px(12, 7, '#f0a6b8'); px(9, 6, L.base); px(13, 6, L.base); break;
    case 'pescado': for (let x = 4; x <= 9; x++) px(x, 10, '#d9531a'); px(6, 9, '#ff7a2e'); px(7, 9, '#ff7a2e'); px(7, 8, '#ff7a2e'); break;
    case 'alien': col(10, 5, 7, '#2468b8'); px(10, 4, '#7dffb0'); col(13, 5, 7, '#2468b8'); px(14, 4, '#7dffb0'); px(14, 3, '#7dffb0'); break;
    case 'pancho': for (let x = 4; x <= 10; x++) px(x, 11, x % 2 ? '#f4c900' : '#c8160f'); break;
    default:
  }
  return o;
};

// devuelve get(variante, cuadro, dir, orejas, parpadeo, cola) con caché perezosa
export function makeDog(look) {
  const cache = new Map();
  const base = lookPal(look), gear = gearPixels(look);
  return (variant, frame, dir, ears = 0, blink = false, tail = 0) => {
    const key = `${variant}|${frame}|${dir}|${ears}|${blink ? 1 : 0}|${tail}`;
    let img = cache.get(key);
    if (img) return img;
    const head = (ears ? HEAD_BACK : HEAD_UP).map((r) => r.split(''));
    const low = BODY_LOW.map((r) => r.split(''));
    if (blink) { head[3][13] = 'd'; head[3][14] = 'd'; }
    if (tail === 1) { head[2][0] = 't'; head[2][1] = 't'; head[1][0] = 't'; }
    else if (tail === 2) { head[3][0] = '.'; head[3][1] = '.'; low[1][1] = 't'; }
    const rows = [...head, ...low].map((r) => r.join('')).concat(LEGS[frame]);
    const spr = sprite(rows, STAR_PALS[variant] || base, dir === 1);
    img = document.createElement('canvas');
    img.width = spr.width; img.height = spr.height + PAD;
    const gx = img.getContext('2d');
    gx.drawImage(spr, 0, PAD);
    for (const [x, y, c] of gear) { gx.fillStyle = c; gx.fillRect(dir === 1 ? spr.width - 1 - x : x, y, 1, 1); }
    cache.set(key, img);
    return img;
  };
}

// ---------- enemigos (miran a la izquierda) ----------
// o pelo · s franja · h luz · p orejas · m hocico · n nariz · x ojos tachados
const CAT = {
  a: ['.oo........oo.', '.opo......opo.', 'ooddooooooddoo', 'oowkooooowkooo', 'ooommmnmmoooss', 'oohoollloooooo', '.ooosoooosooo.', '.oooosooosooo.', '..oossssssoo..', '..dd......dd..', '..dd......dd..'],
  b: ['.oo........oo.', '.opo......opo.', 'ooddooooooddoo', 'oowkooooowkooo', 'ooommmnmmoooss', 'oohoollloooooo', '.ooosoooosooo.', '.oooosooosooo.', '..oossssssoo..', '...dd....dd...', '...dd....dd...'],
  squash: ['..............', '..............', '..............', '..............', '..............', '..............', '..............', '.oo........oo.', 'oooooooooooooo', 'ooxxooooooxxoo', '.dd........dd.'],
};
const CAT_PAL = { o: '#ff8a3d', s: '#d96a22', d: '#a9501a', h: '#ffb070', l: '#ffd9a8', m: '#ffe6c4', w: '#ffffff', k: '#111111', n: '#ff7a9a', p: '#ff9ab5', x: '#111111' };
const HOG = {
  a: ['..T..T..T..T..', '.sTsssTsssTss.', 'sTsssTsssTssss', 'bbsssTsssTssss', 'nbkssssssssSdd', 'bbbsssssssssdd', '.bbsssssssssdd', '..dd......dd..'],
  b: ['..T..T..T..T..', '.sTsssTsssTss.', 'sTsssTsssTssss', 'bbsssTsssTssss', 'nbkssssssssSdd', 'bbbsssssssssdd', '.bbsssssssssdd', '...dd....dd...'],
};
const HOG_PAL = { s: '#5a3a82', S: '#40285f', T: '#8a66b8', b: '#e8c498', d: '#3a2358', k: '#111111', n: '#2a1a1a' };
const STAR = ['......yy......', '.....yyyy.....', 'yyyyyyyyyyyyyy', '.yyyyyyyyyyyy.', '..yyykyykyyy..', '...yyyyyyyy...', '..yyyyyyyyyy..', '.yyyy....yyyy.', '.yy........yy.'];
const BONE = ['hw......wh', 'wwhhhhhhww', 'wwwwwwwwww', 'ss......ss'];

export function makeActors() {
  const mk = (rows, pal) => [sprite(rows, pal), sprite(rows, pal, true)];
  return {
    catA: mk(CAT.a, CAT_PAL), catB: mk(CAT.b, CAT_PAL), catSquash: mk(CAT.squash, CAT_PAL),
    hogA: mk(HOG.a, HOG_PAL), hogB: mk(HOG.b, HOG_PAL),
    star: [sprite(STAR, { y: '#ffd23f', k: '#7a4a10' }), sprite(STAR, { y: '#fff3a0', k: '#7a4a10' })],
    bone: sprite(BONE, { w: '#fff8e0', h: '#ffffff', s: '#cdb98a' }),
  };
}

// ---------- casilleros 16x16, uno por tema ----------
const cv = (w = 16, h = 16) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const R = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

const TILE_THEMES = {
  day: { dirt: '#c8742c', grass: '#3ea84a', blade: '#6be06f', brick: '#d0642c', snow: false },
  sunset: { dirt: '#a8582e', grass: '#8a9a3a', blade: '#c4cc5a', brick: '#b8503a', snow: false },
  night: { dirt: '#6a4a3a', grass: '#2f7a5a', blade: '#4fb08a', brick: '#8a4a46', snow: false },
  snow: { dirt: '#7a6a82', grass: '#f2faff', blade: '#ffffff', brick: '#a65a4a', snow: true },
};

export function makeTiles(themeName = 'day') {
  const th = TILE_THEMES[themeName] || TILE_THEMES.day;
  const tiles = {};
  const add = (key, fn) => { const [c, g] = cv(); fn(g); tiles[key] = c; };

  // tierra con grano, piedritas y sombra hacia abajo; 4 variantes para que no se repita
  const dirt = (g, seed) => {
    const r = rng(seed * 7919 + 11);
    const base = th.dirt, dk = darken(base, 0.18), dk2 = darken(base, 0.34), lt = lighten(base, 0.2);
    R(g, base, 0, 0, 16, 16);
    for (let i = 0; i < 22; i++) R(g, r() < 0.55 ? dk : lt, Math.floor(r() * 16), Math.floor(r() * 16), 1, 1);
    for (let i = 0; i < 4; i++) R(g, dk, Math.floor(r() * 14), Math.floor(r() * 15), 2, 1);
    const px = 2 + Math.floor(r() * 9), py = 5 + Math.floor(r() * 7);
    R(g, dk2, px, py + 1, 4, 2); R(g, themeName === 'snow' ? '#a89cb2' : '#a98a6a', px, py, 4, 2); R(g, lighten(themeName === 'snow' ? '#a89cb2' : '#a98a6a', 0.35), px, py, 2, 1); R(g, dk2, px + 3, py, 1, 2);
    if (seed % 2) { R(g, dk2, 1 + Math.floor(r() * 4), 10, 1, 3); R(g, dk2, 2 + Math.floor(r() * 4), 12, 2, 1); }
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 11, 16, 5);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 15, 16, 1); g.fillRect(15, 0, 1, 16);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16);
  };
  const grass = (g, seed) => {
    dirt(g, seed);
    const r = rng(seed * 104729 + 5);
    const gc = th.grass, hi = th.blade, lo = darken(gc, th.snow ? 0.14 : 0.28);
    R(g, gc, 0, 0, 16, 5);
    // borde inferior irregular: flecos de pasto que cuelgan
    for (let x = 0; x < 16; x++) {
      const len = 5 + (r() < 0.45 ? 1 : 0) + (r() < 0.2 ? 1 : 0);
      R(g, gc, x, 4, 1, len - 4);
      R(g, lo, x, len - 1, 1, 1);
    }
    for (let x = 0; x < 16; x++) if (r() < 0.55) R(g, hi, x, 0, 1, 1);
    for (let x = 0; x < 16; x += 3) if (r() < 0.6) R(g, hi, x, 1, 1, 1);
    R(g, lo, 0, 3, 16, 1);
    if (th.snow) { for (let i = 0; i < 6; i++) R(g, '#ffffff', Math.floor(r() * 16), Math.floor(r() * 4), 1, 1); R(g, '#cfe4f2', 0, 3, 16, 1); }
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(15, 0, 1, 16);
  };
  for (let v = 0; v < 4; v++) { add('ground' + v, (g) => dirt(g, v)); add('grass' + v, (g) => grass(g, v)); }

  // ladrillos con tonos propios, argamasa y luz arriba
  const brick = (g, seed) => {
    const r = rng(seed * 31 + 3);
    const base = th.brick, mortar = darken(base, 0.5), hi = lighten(base, 0.28);
    R(g, mortar, 0, 0, 16, 16);
    const bricks = [[0, 0, 7], [8, 0, 8], [0, 8, 3], [4, 8, 7], [12, 8, 4]];
    for (const [x, y, w] of bricks) {
      const tone = (r() - 0.5) * 0.12;
      const c = tone > 0 ? lighten(base, tone) : darken(base, -tone);
      R(g, c, x, y + 1, w, 6);
      R(g, lighten(c, 0.3), x, y + 1, w, 1);
      R(g, darken(c, 0.25), x, y + 6, w, 1);
      if (r() < 0.5) R(g, darken(c, 0.2), x + 1 + Math.floor(r() * (w - 2)), y + 3 + Math.floor(r() * 2), 1, 1);
      if (r() < 0.4) R(g, hi, x + 1 + Math.floor(r() * (w - 2)), y + 2, 1, 1);
    }
  };
  add('brick', (g) => brick(g, 1));

  // bloque "?" con relieve, remaches y brillo
  const qblock = (g, hot) => {
    const f = hot ? '#ffe066' : '#ffc41f';
    R(g, '#6e3a00', 0, 0, 16, 16);
    R(g, f, 1, 1, 14, 14);
    R(g, hot ? '#fff6b8' : '#fff0a0', 1, 1, 14, 1); R(g, hot ? '#fff6b8' : '#fff0a0', 1, 1, 1, 14);
    R(g, '#d98b00', 1, 14, 14, 1); R(g, '#d98b00', 14, 1, 1, 14);
    R(g, '#e9a000', 2, 13, 12, 1);
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) { R(g, '#8a4a00', x, y, 2, 2); R(g, '#ffe9a0', x, y, 1, 1); }
    const q = ['..xxxx..', '.xx..xx.', '.xx..xx.', '....xx..', '...xx...', '...xx...', '........', '...xx...'];
    q.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x') { R(g, '#8a4a00', 5 + x, 5 + y, 1, 1); R(g, '#6e3a00', 4 + x, 4 + y, 1, 1); } }));
    q.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x') R(g, '#fff6c8', 4 + x, 4 + y, 1, 1); }));
    q.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x' && (y === 0 || x === 2 || y === 3)) R(g, '#8a4a00', 4 + x, 5 + y, 1, 1); }));
    if (hot) { R(g, '#ffffff', 3, 3, 2, 1); R(g, '#ffffff', 3, 4, 1, 1); }
  };
  add('q0', (g) => qblock(g, false));
  add('q1', (g) => qblock(g, true));
  add('used', (g) => {
    R(g, '#4a3a22', 0, 0, 16, 16); R(g, '#a88a5a', 1, 1, 14, 14); R(g, '#c8a874', 1, 1, 14, 1); R(g, '#c8a874', 1, 1, 1, 14);
    R(g, '#7a6038', 1, 14, 14, 1); R(g, '#7a6038', 14, 1, 1, 14); R(g, '#947646', 2, 13, 12, 1);
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) { R(g, '#4a3a22', x, y, 2, 2); R(g, '#c8a874', x, y, 1, 1); }
    R(g, '#8f7448', 5, 6, 6, 4); R(g, '#7a6038', 5, 9, 6, 1);
  });
  add('hard', (g) => {
    R(g, '#5a3a1a', 0, 0, 16, 16); R(g, '#d9b27a', 1, 1, 14, 14); R(g, '#f3d9a8', 1, 1, 14, 2); R(g, '#f3d9a8', 1, 1, 2, 14);
    R(g, '#a97c45', 3, 13, 12, 2); R(g, '#a97c45', 13, 3, 2, 12); R(g, '#c49a62', 4, 4, 8, 8);
    R(g, '#d9b27a', 4, 4, 8, 1); R(g, '#b08650', 4, 11, 8, 1); R(g, '#e8c890', 5, 6, 1, 1); R(g, '#e8c890', 9, 8, 2, 1); R(g, '#a97c45', 7, 5, 1, 2);
  });
  // pipa: degradé horizontal con luz y sombra, y un labio más ancho arriba
  const pipeBody = (g, left) => {
    const o = left ? 1 : 0;
    R(g, '#0b4a1a', left ? 1 : 0, 0, 15, 16);
    R(g, '#1b8a38', o + 1, 0, 13, 16);
    R(g, '#2fb04a', o + 2, 0, 9, 16);
    R(g, '#6fd77a', o + 3, 0, 3, 16);
    R(g, '#d6ffd0', o + 4, 0, 1, 16);
    R(g, '#157a30', o + 10, 0, 3, 16);
    R(g, '#0f5a22', o + 12, 0, 2, 16);
    if (left) R(g, '#0b4a1a', 1, 0, 1, 16); else R(g, '#0b4a1a', 15, 0, 1, 16);
    R(g, 'rgba(0,0,0,0.12)', 0, 8, 16, 1);
  };
  const pipeTop = (g, left) => {
    const o = left ? 1 : 0;
    R(g, '#0b4a1a', 0, 0, 16, 16);
    R(g, '#1b8a38', o, 1, 15, 14);
    R(g, '#2fb04a', o + 1, 1, 10, 14);
    R(g, '#6fd77a', o + 2, 2, 3, 12);
    R(g, '#d6ffd0', o + 3, 2, 1, 12);
    R(g, '#157a30', o + 10, 2, 3, 12);
    R(g, '#0f5a22', o + 12, 2, 3, 12);
    R(g, '#0b4a1a', 0, 0, 16, 1); R(g, '#0b4a1a', 0, 15, 16, 1);
    R(g, '#8de88d', o, 1, 15, 1);
    R(g, '#0f5a22', o, 13, 15, 2);
    if (left) R(g, '#0b4a1a', 0, 0, 1, 16);
    else R(g, '#0b4a1a', 15, 0, 1, 16);
  };
  add('pipeTL', (g) => pipeTop(g, true));
  add('pipeTR', (g) => pipeTop(g, false));
  add('pipeL', (g) => pipeBody(g, true));
  add('pipeR', (g) => pipeBody(g, false));
  // gorrito de nieve para los bloques (se dibuja 2 px más arriba)
  const [capC, capG] = cv(16, 5);
  R(capG, '#cfe4f2', 0, 2, 16, 3); R(capG, '#ffffff', 0, 0, 16, 3);
  for (const x of [1, 4, 8, 11, 14]) R(capG, '#cfe4f2', x, 4, 1, 1);
  R(capG, '#ffffff', 0, 4, 1, 1); R(capG, '#ffffff', 6, 3, 2, 1); R(capG, '#ffffff', 12, 3, 2, 1);
  tiles.cap = capC;
  return tiles;
}

const NO_CAP = new Set([T.GROUND, T.AIR, T.Q]);
export const wantsCap = (v, above) => above === T.AIR && !NO_CAP.has(v);

export const tileKey = (v, t, above, tx = 0, ty = 0) => {
  switch (v) {
    case T.GROUND: return (above === T.GROUND ? 'ground' : 'grass') + Math.floor(hash2(tx, ty) * 4);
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

// ---------- adornos sobre el pasto (se paran sobre el borde de arriba del casillero) ----------
export function makeDecor(themeName = 'day') {
  const S = (rows, pal, edge = false) => sprite(rows, pal, false, edge);
  const grassPal = { g: '#5fd06a', G: '#2f8a3c' };
  const flower = (c) => S(['.p.', 'pyp', '.p.', '.G.', '.G.'], { p: c, y: '#fff3a0', G: '#2f8a3c' });
  const tuftA = ['g..g.g', 'gG.gGg', 'GgGgGg'];
  const tuftB = ['..g..', '.gGg.', 'gGgGg'];
  const rock = (c) => S(['.rrr.', 'rrrrR', 'RRRRR'], { r: c, R: darken(c, 0.28) }, true);
  const mush = (cap, dot) => S(['.ccc.', 'cdccc', '.sss.', '..s..'], { c: cap, d: dot, s: '#f1e6cf' }, true);
  const T4 = (p) => ({ g: p[0], G: p[1] });
  if (themeName === 'snow') {
    const sp = { w: '#ffffff', W: '#cfe4f2' };
    return [
      S(['.www.', 'wwwwW', 'WWWWW'], sp), S(['..ww....', '.wwwW..w', 'wwwwWWWW'], sp),
      S(['.i.', 'iIi', '.i.', '.i.'], { i: '#bfeaff', I: '#ffffff' }),
      S(['..p..', '.ppp.', 'wpppw', '.ppp.', 'wpppw', '..t..'], { p: '#2f7a5a', w: '#ffffff', t: '#6e4a2a' }),
      S(['d..d.d', '.d.dd.', '.ddd.d'], { d: '#8a6a4a' }), rock('#9aa6b4'),
    ];
  }
  if (themeName === 'night') {
    return [S(tuftA, T4(['#3f9a78', '#1f5a48'])), S(tuftB, T4(['#3f9a78', '#1f5a48'])), mush('#4dd0ff', '#d6f6ff'), mush('#4dd0ff', '#d6f6ff'), flower('#b48cff'), rock('#6a7a9a')];
  }
  if (themeName === 'sunset') {
    return [S(tuftA, T4(['#b8c254', '#6a7a2a'])), S(tuftB, T4(['#b8c254', '#6a7a2a'])), flower('#ff9a4d'), flower('#ffd23f'), rock('#9a7a6a'), mush('#e0503a', '#fff1d6')];
  }
  return [S(tuftA, grassPal), S(tuftB, grassPal), flower('#ff4d6d'), flower('#ffffff'), flower('#ffd23f'), flower('#7ab8ff'), rock('#a8a8a8'), mush('#e0503a', '#ffffff')];
}
