// Decorado de Super Doggy: capas de parallax, nubes, castillo y brillos. Todo se dibuja una vez en canvases chicos.
import { mix } from './sprites.js';

const lighten = (c, k) => mix(c, '#ffffff', k);
const darken = (c, k) => mix(c, '#000000', k);
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const R = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// disco de píxeles (sin suavizado)
const disc = (g, cx, cy, r, col) => { g.fillStyle = col; for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5); g.fillRect(cx - hw, cy + dy, hw * 2, 1); } };

// ---------- cielo: franjas con tramado (dither) ----------
export function makeSky(th, totalH, y0) {
  const [c, g] = cv(2, totalH);
  const [s0, s1, s2] = th.sky;
  const at = (k) => (k < 0.5 ? mix(s0, s1, k * 2) : mix(s1, s2, (k - 0.5) * 2));
  const visible = totalH - y0, bands = 9;
  for (let y = 0; y < totalH; y++) {
    const k = Math.max(0, Math.min(1, (y - y0) / visible));
    const b = Math.min(bands - 1, Math.floor(k * bands));
    const edge = (b + 1) / bands * visible - (y - y0); // px hasta el próximo borde
    for (let x = 0; x < 2; x++) {
      const nb = edge <= 2 && ((x + y) & 1) ? b + 1 : b;
      g.fillStyle = at(Math.min(1, (nb + 0.5) / bands));
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// ---------- capas con parallax ----------
const layer = (w, h, fn) => { const [c, g] = cv(w, h); fn(g, w, h); return c; };

function mountains(th, seed, w, h) {
  const r = rng(seed);
  const hs = new Float32Array(w);
  const peaks = [];
  const n = 4;
  for (let i = 0; i < n; i++) peaks.push({ x: (i + 0.3 + r() * 0.4) * (w / n), h: h * (0.55 + r() * 0.42), s: 0.7 + r() * 0.5 });
  for (let x = 0; x < w; x++) {
    let v = 0;
    for (const p of peaks) { let d = Math.abs(x - p.x); d = Math.min(d, w - d); v = Math.max(v, p.h - d * p.s * 0.8); }
    hs[x] = v + (r() - 0.5) * 3;
  }
  for (let x = 0; x < w; x += 3) { const a = hs[x]; for (let i = 1; i < 3 && x + i < w; i++) hs[x + i] = a; } // escalones: más pixelado
  return layer(w, h, (g) => {
    const [lit, shade, cap] = th.mtn;
    for (let x = 0; x < w; x++) {
      const top = Math.round(h - hs[x]);
      const rising = hs[(x + 3) % w] >= hs[x];
      R(g, rising ? lit : shade, x, top, 1, h - top);
      if (hs[x] > h * 0.62) { const d = 5 + ((x >> 1) % 3) * 3; R(g, cap, x, top, 1, d); if (!rising) R(g, mix(cap, shade, 0.35), x, top + 2, 1, Math.max(0, d - 2)); }
      if (((x >> 2) & 3) === 1 && hs[x] > 8) R(g, rising ? darken(lit, 0.1) : darken(shade, 0.12), x, top + 8 + ((x * 7) % 14), 1, 5);
    }
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.4, 'rgba(0,0,0,0)'); grad.addColorStop(1, th.mist);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}

function hills(th, seed, w, h) {
  const r = rng(seed);
  const waves = [{ a: 0.5, f: 1, p: r() * 6 }, { a: 0.28, f: 2, p: r() * 6 }, { a: 0.14, f: 5, p: r() * 6 }];
  const prof = (x) => { let v = 0.55; for (const k of waves) v += k.a * 0.5 * Math.sin((x / w) * Math.PI * 2 * k.f + k.p); return Math.max(0.12, Math.min(1, v)) * h; };
  return layer(w, h, (g) => {
    for (let x = 0; x < w; x++) {
      const top = Math.round(h - prof(x));
      R(g, th.hill[0], x, top, 1, h - top);
      R(g, th.hill[1], x, top, 1, 2);
      R(g, lighten(th.hill[0], 0.12), x, top + 2, 1, 1);
      if (r() < 0.04) R(g, darken(th.hill[0], 0.14), x, top + 5 + Math.floor(r() * 12), 2, 1);
      if (r() < 0.03) R(g, lighten(th.hill[0], 0.14), x, top + 4 + Math.floor(r() * 10), 1, 1);
    }
    const grad = g.createLinearGradient(0, h * 0.4, 0, h);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}

function roundTree(g, cx, base, sz, c) {
  const tr = Math.round(sz * 0.45);
  R(g, c.trunk, cx - 1, base - tr, 3, tr);
  R(g, darken(c.trunk, 0.35), cx + 1, base - tr, 1, tr);
  const cy = base - sz * 0.62, r = Math.round(sz * 0.38);
  disc(g, cx, cy, r, c.dark);
  disc(g, cx - Math.round(r * 0.6), cy + Math.round(r * 0.3), Math.round(r * 0.7), c.dark);
  disc(g, cx + Math.round(r * 0.6), cy + Math.round(r * 0.3), Math.round(r * 0.7), c.dark);
  disc(g, cx - 1, cy - 1, Math.max(2, r - 1), c.mid);
  disc(g, cx - Math.round(r * 0.55), cy + Math.round(r * 0.2), Math.max(2, Math.round(r * 0.6)), c.mid);
  disc(g, cx - Math.round(r * 0.3), cy - Math.round(r * 0.35), Math.max(1, Math.round(r * 0.5)), c.lit);
  for (let i = 0; i < 6; i++) R(g, c.lit, cx - r + 1 + ((i * 5) % (2 * r - 2)), cy - r + 2 + ((i * 7) % (r + 2)), 1, 1);
}

function pine(g, cx, base, sz, c, snowy) {
  R(g, c.trunk, cx - 1, base - 5, 3, 5);
  const tiers = 4, hh = Math.round(sz / tiers) + 2;
  for (let t = 0; t < tiers; t++) {
    const yb = base - 4 - t * Math.round((sz - 8) / tiers), wmax = Math.round((sz * 0.32) * (1 - t * 0.2)) + 2;
    for (let y = 0; y < hh; y++) {
      const hw = Math.max(1, Math.round((y / hh) * wmax));
      const yy = yb - hh + y;
      R(g, c.dark, cx - hw, yy, hw * 2 + 1, 1);
      R(g, c.mid, cx - hw, yy, Math.ceil(hw * 1.1), 1);
      if (snowy) { R(g, '#ffffff', cx - hw, yy, Math.max(1, Math.round(hw * 0.5)), 1); if (y < 2) R(g, '#ffffff', cx - hw, yy, hw * 2 + 1, 1); }
      else if (y % 3 === 1) R(g, c.lit, cx - hw + 1, yy, 1, 1);
    }
  }
  R(g, snowy ? '#ffffff' : c.lit, cx, base - sz - 2, 1, 3);
}

function trees(th, seed, w, h) {
  const r = rng(seed);
  return layer(w, h, (g) => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const cx = Math.round((i + 0.2 + r() * 0.6) * (w / n)), sz = Math.round(h * (0.55 + r() * 0.45));
      if (th.trees.kind === 'pine') pine(g, cx, h, sz, th.trees, th.snowTrees);
      else roundTree(g, cx, h, sz, th.trees);
    }
    // se funden con la neblina del fondo
    if (th.treeFog) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = th.treeFog; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
  });
}

function bushes(th, seed, w, h) {
  const r = rng(seed);
  const [dk, lt] = th.bush;
  return layer(w, h, (g) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const cx = Math.round((i + 0.25 + r() * 0.5) * (w / n)), cnt = 2 + Math.floor(r() * 2);
      for (let k = 0; k < cnt; k++) {
        const bx = cx + k * 9, rad = 7 + Math.floor(r() * 3), by = h - rad + 1;
        disc(g, bx, by, rad, darken(dk, 0.2));
        disc(g, bx - 1, by - 1, rad - 1, dk);
        disc(g, bx - 2, by - 3, Math.max(2, rad - 4), lt);
        R(g, lighten(lt, 0.25), bx - 3, by - 5, 2, 1);
        if (th.berries) for (let b = 0; b < 3; b++) R(g, th.berries, bx - 4 + b * 4, by - 1 + (b % 2) * 3, 2, 2);
        if (th.snowBush) { R(g, '#ffffff', bx - 4, by - rad + 1, 8, 2); R(g, '#e4f2fa', bx - 6, by - rad + 3, 4, 1); }
      }
    }
    R(g, darken(dk, 0.35), 0, h - 1, w, 1);
  });
}

export function makeLayers(th) {
  const out = {
    mtn: mountains(th, 11, 512, 118),
    hills: hills(th, 29, 480, 70),
    trees: trees(th, 47, 420, 58),
    bushes: bushes(th, 83, 340, 20),
  };
  return out;
}

// ---------- nubes ----------
export function makeClouds(th) {
  const mk = (w, seed, flat) => {
    const r = rng(seed), h = Math.round(w * (flat ? 0.22 : 0.42));
    const [c, g] = cv(w, h + 3);
    const base = h - 2;
    const blobs = [];
    const n = flat ? 5 : 4 + Math.floor(w / 24);
    for (let i = 0; i < n; i++) { const rr = flat ? 3 + Math.floor(r() * 2) : Math.round(w * (0.12 + r() * 0.14)); blobs.push({ x: Math.round(rr + (w - 2 * rr) * (i / (n - 1))), r: rr, y: base - (flat ? rr - 1 : rr * (0.6 + r() * 0.9)) }); }
    for (const b of blobs) disc(g, b.x, Math.round(b.y) + 2, b.r, th.cloud[1]);
    for (const b of blobs) disc(g, b.x, Math.round(b.y), b.r, th.cloud[0]);
    for (const b of blobs) if (!flat) disc(g, b.x - Math.round(b.r * 0.25), Math.round(b.y - b.r * 0.3), Math.max(1, Math.round(b.r * 0.45)), th.cloud[2] || th.cloud[0]);
    g.clearRect(0, base + 2, w, 3);
    R(g, th.cloud[1], 2, base + 1, w - 4, 1);
    return c;
  };
  const flat = !!th.flatClouds;
  return [mk(30, 5, flat), mk(44, 9, flat), mk(62, 21, flat), mk(36, 33, flat)];
}

// ---------- brillo suave (anillos), para huesos, luciérnagas y la estrella ----------
export function makeGlow(color, r) {
  const [c, g] = cv(r * 2 + 1, r * 2 + 1);
  g.globalAlpha = 0.16;
  for (let k = r; k >= 2; k -= 2) disc(g, r, r, k, color);
  return c;
}

// ---------- castillo (80 x 88), con banderines animados desde game.js ----------
export const CASTLE_W = 80, CASTLE_H = 88;
export function makeCastle(th) {
  const [c, g] = cv(CASTLE_W, CASTLE_H);
  const { lit, shade, mortar, glow } = th.castle;
  const wall = (x, y, w, h, side = 4) => {
    R(g, lit, x, y, w, h);
    for (let yy = 0; yy < h; yy += 6) {
      R(g, mortar, x, y + yy, w, 1);
      for (let xx = ((yy / 6) % 2) ? 5 : 0; xx < w; xx += 10) R(g, mortar, x + xx, y + yy, 1, 6);
    }
    for (let yy = 1; yy < h; yy += 6) for (let xx = 1; xx < w; xx += 10) { R(g, lighten(lit, 0.15), x + xx, y + yy, 3, 1); }
    R(g, shade, x + w - side, y, side, h);
    R(g, darken(shade, 0.2), x + w - 1, y, 1, h);
    R(g, lighten(lit, 0.3), x, y, w, 1);
  };
  const merlons = (x, y, w) => { for (let i = 0; i < w; i += 8) { wall(x + i, y, 6, 6, 2); } };
  // cuerpo central y torres
  wall(12, 48, 56, 40, 6);
  merlons(12, 42, 56);
  R(g, darken(lit, 0.15), 12, 48, 56, 2); R(g, mortar, 12, 50, 56, 1);
  wall(0, 26, 20, 62, 5);
  merlons(0, 20, 20);
  wall(60, 26, 20, 62, 5);
  merlons(60, 20, 20);
  R(g, mortar, 0, 28, 20, 1); R(g, mortar, 60, 28, 20, 1);
  R(g, lighten(lit, 0.12), 0, 26, 20, 2); R(g, lighten(lit, 0.12), 60, 26, 20, 2);
  // mástiles de los banderines
  R(g, '#d8e0ea', 10, 4, 1, 17); R(g, '#d8e0ea', 70, 4, 1, 17);
  R(g, '#ffd23f', 9, 2, 3, 3); R(g, '#ffd23f', 69, 2, 3, 3);
  // ventanas con arco
  const win = (x, y, on) => {
    R(g, darken(lit, 0.4), x - 1, y - 1, 8, 12);
    R(g, on ? glow : '#25304a', x, y, 6, 10); R(g, on ? glow : '#25304a', x + 1, y - 1, 4, 1);
    R(g, on ? lighten(glow, 0.5) : '#3a4868', x + 1, y + 1, 1, 8);
    R(g, darken(lit, 0.45), x + 3, y, 1, 10); R(g, darken(lit, 0.45), x, y + 4, 6, 1);
    R(g, lighten(lit, 0.3), x - 1, y + 10, 8, 1);
  };
  win(7, 36, th.castle.lit_windows); win(67, 36, th.castle.lit_windows);
  win(30, 55, false);
  // portón en arco
  R(g, darken(lit, 0.45), 27, 60, 26, 28);
  disc(g, 40, 66, 13, darken(lit, 0.45));
  R(g, '#2a1408', 29, 66, 22, 22); disc(g, 40, 67, 11, '#2a1408');
  R(g, '#4a2a12', 29, 74, 22, 14);
  for (let x = 31; x < 50; x += 4) R(g, '#5a3a20', x, 60, 1, 28);
  for (let y = 64; y < 88; y += 6) R(g, '#5a3a20', 29, y, 22, 1);
  R(g, lighten(lit, 0.25), 25, 62, 2, 26); R(g, lighten(lit, 0.25), 53, 62, 2, 26);
  // sombra bajo los aleros
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(12, 50, 56, 4);
  if (th.snowCastle) {
    for (const [x, w] of [[0, 20], [60, 20], [12, 56]]) { const y = x === 12 ? 42 : 20; R(g, '#ffffff', x, y - 2, w, 3); for (let i = 0; i < w; i += 3) R(g, '#ffffff', x + i, y + 1, 2, 1); }
    R(g, '#ffffff', 0, 25, 20, 2); R(g, '#ffffff', 60, 25, 20, 2);
  }
  return c;
}

// banderín que ondea: dibuja columna por columna
export function drawPennant(ctx, x, y, len, hgt, t, col, shade) {
  for (let c = 0; c < len; c++) {
    const hh = Math.max(1, Math.round(hgt * (1 - (c / len) * 0.7)));
    const dy = Math.round(Math.sin(t * 5 - c * 0.6) * c * 0.09);
    ctx.fillStyle = col; ctx.fillRect(x + c, y + dy, 1, hh);
    ctx.fillStyle = shade; ctx.fillRect(x + c, y + dy + Math.max(0, hh - 2), 1, Math.min(2, hh));
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + c, y + dy, 1, 1);
  }
}
