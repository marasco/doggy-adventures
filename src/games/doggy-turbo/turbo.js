// Doggy Turbo: lógica pura de un corredor de velocidad con colinas, rulos y saltos (sin DOM ni canvas).
// Mundo en unidades; y hacia arriba. El terreno es un perfil de alturas que se genera hacia adelante, sin fin.

export const CFG = {
  g: 32, jumpV: 12.5, jumpCut: 0.5, r: 0.45,
  v0: 10, vCruiseMax: 22, accel: 9, friction: 5, throttle: 5,
  slopeG: 22, rollSlope: 30, rollFriction: 0.6,
  loopR: 4, loopMin: 9, springV: 19, padBoost: 8, padMax: 30,
  invuln: 2, res: 0.25, bonesPerHit: 0,
  comboWindow: 3, comboMax: 6, starTime: 6, magnetTime: 9, magnetR: 6.5, itemChance: 0.24, // novedades: combo de gatos, ítems
};
const RES = CFG.res;

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------- el terreno ----------------
export function createWorld(seed = 1) {
  const w = {
    seed, rng: mulberry32(seed), H: [], solid: [], cur: { x: 0, h: 0 }, difficulty: 0,
    bones: [], enemies: [], springs: [], pads: [], loops: [], spikes: [], decor: [],
    items: [], rng2: mulberry32((seed * 7919 + 13) | 0), // azar aparte para los ítems: no cambia el terreno
  };
  const push = (h, solid = true) => { w.H.push(h); w.solid.push(solid); w.cur.x += RES; w.cur.h = h; };
  w.flat = (len, solid = true) => { const h = w.cur.h; for (let i = 0; i < Math.round(len / RES); i++) push(h, solid); };
  w.ease = (len, dh) => {
    const n = Math.max(1, Math.round(len / RES)), h0 = w.cur.h;
    for (let i = 1; i <= n; i++) push(h0 + dh * smoother(i / n));
  };
  w.flat(36);
  ensure(w, 120);
  return w;
}

// altura en x (null si hay un pozo o todavía no se generó); hRaw ignora los pozos
export function hAt(w, x) {
  const f = Math.max(0, x) / RES;
  const i = Math.floor(f);
  if (i + 1 >= w.H.length) return null;
  if (!w.solid[i] || !w.solid[i + 1]) return null;
  const t = f - i;
  return w.H[i] * (1 - t) + w.H[i + 1] * t;
}
export function hRaw(w, x) {
  const f = Math.max(0, x) / RES;
  const i = Math.min(w.H.length - 2, Math.floor(f));
  const t = f - i;
  return w.H[i] * (1 - t) + w.H[i + 1] * t;
}
export const slopeAt = (w, x) => {
  const a = hAt(w, x - 0.3), b = hAt(w, x + 0.3);
  if (a == null || b == null) return 0;
  return Math.atan2(b - a, 0.6);
};

// ---------------- piezas ----------------
const row = (w, x, y, n, dx = 1) => { for (let i = 0; i < n; i++) w.bones.push({ x: x + i * dx, y, got: false }); };
const arc = (w, x0, x1, base, hgt, n) => { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); w.bones.push({ x: x0 + (x1 - x0) * t, y: base + Math.sin(t * Math.PI) * hgt, got: false }); } };
const decorate = (w, x0, x1) => {
  for (let x = x0 + 2; x < x1 - 1; x += 3 + w.rng() * 6) {
    const r = w.rng();
    w.decor.push({ x, kind: r < 0.3 ? 'palm' : r < 0.65 ? 'flower' : 'bush', s: 0.8 + w.rng() * 0.6, v: Math.floor(w.rng() * 3) });
  }
};

function pieceFlat(w, d) {
  const len = 14 + w.rng() * 12, x0 = w.cur.x, h = w.cur.h;
  w.flat(len);
  row(w, x0 + 3, h + 0.7, 4 + Math.floor(w.rng() * 4), 1.1);
  decorate(w, x0, w.cur.x);
}
function pieceHills(w) {
  const x0 = w.cur.x;
  const n = 1 + Math.floor(w.rng() * 2);
  for (let i = 0; i < n; i++) {
    const len = 26 + w.rng() * 16;
    let dh = (1.4 + w.rng() * 3.2) * (w.rng() < 0.5 ? -1 : 1);
    if (w.cur.h > 12) dh = -Math.abs(dh); else if (w.cur.h < -8) dh = Math.abs(dh);
    dh = clamp(dh, -0.25 * len, 0.25 * len);
    const xa = w.cur.x, ha = w.cur.h;
    w.ease(len, dh);
    row(w, xa + len * 0.25, ha + dh * 0.1 + 0.8, 5, 1.2);
  }
  w.flat(5);
  decorate(w, x0, w.cur.x);
}
function pieceCrest(w) {
  // una subida y una bajada: a buena velocidad doggy sale volando por la cima
  const x0 = w.cur.x, h0 = w.cur.h;
  w.flat(4);
  w.ease(24, 5);
  const cx = w.cur.x, ch = w.cur.h;
  w.ease(26, -5.5);
  arc(w, cx - 2, cx + 9, ch + 1.2, 2.6, 7);
  w.flat(6);
  decorate(w, x0, w.cur.x);
}
function pieceGap(w, d) {
  const x0 = w.cur.x;
  w.flat(6);
  w.ease(9, 1.8);
  const lipX = w.cur.x, lipH = w.cur.h;
  const G = 3.4 + d * 3.4 + w.rng() * 1.2;
  w.flat(G, false);
  const gx = w.cur.x;
  w.flat(10);
  arc(w, lipX - 1.5, gx + 1.5, lipH + 1.4, 2.4, 8);
  decorate(w, gx, w.cur.x);
  w.flat(4);
  void x0;
}
function pieceLoop(w) {
  const R = CFG.loopR, x0 = w.cur.x;
  w.flat(9);
  const cx = w.cur.x, base = w.cur.h;
  w.flat(3);
  w.loops.push({ x: cx, base, R, used: false });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.4; w.bones.push({ x: cx + R * Math.sin(a), y: base + R - R * Math.cos(a), got: false }); }
  row(w, cx - 6, base + 0.7, 3, 1.1);
  w.flat(12);
  decorate(w, x0, cx - 2);
  decorate(w, cx + R + 1, w.cur.x);
}
function pieceSpring(w) {
  const x0 = w.cur.x, h = w.cur.h;
  w.flat(8);
  const sx = w.cur.x;
  w.springs.push({ x: sx, anim: 0 });
  w.flat(14);
  arc(w, sx + 1, sx + 9, h + 4.2, 3.8, 7);
  decorate(w, x0, w.cur.x);
}
function piecePad(w) {
  const x0 = w.cur.x;
  w.flat(7);
  w.pads.push({ x: w.cur.x });
  w.flat(5);
  const xa = w.cur.x, ha = w.cur.h;
  w.ease(34, -4.5);
  row(w, xa + 4, ha - 0.5, 8, 2.2);
  w.flat(10);
  decorate(w, x0, w.cur.x);
}
function pieceEnemies(w, d) {
  const x0 = w.cur.x;
  w.flat(10);
  const n = 1 + Math.floor(d * 3 * w.rng() + 0.6);
  for (let i = 0; i < n; i++) {
    const x = w.cur.x + 4, h = w.cur.h;
    const r = w.rng();
    if (r < 0.4 || d < 0.05) w.enemies.push({ kind: 'cat', x, y: h, home: x, range: w.rng() < 0.5 ? 2.5 : 0, dir: -1, alive: true, t: w.rng() * 6 });
    else if (r < 0.7) w.enemies.push({ kind: 'flyer', x, y: h + 2.3, base: h + 2.3, alive: true, t: w.rng() * 6 });
    else { w.spikes.push({ x, y: h, w: 1.8 }); row(w, x - 0.2, h + 2.6, 3, 0.9); }
    w.flat(8 + w.rng() * 4);
  }
  decorate(w, x0, w.cur.x);
}

// ítem suelto sobre el piso de la pieza recién armada: escudo, estrella o imán
function placeItem(w, x0, x1) {
  if (w.rng2() > CFG.itemChance || x0 < 60) return;
  const x = x0 + (x1 - x0) * (0.3 + w.rng2() * 0.4);
  const r = w.rng2();
  const kind = r < 0.4 ? 'shield' : r < 0.65 ? 'star' : 'magnet';
  const h = hAt(w, x);
  if (h == null) return;
  if (w.enemies.some((e) => Math.abs(e.x - x) < 4) || w.spikes.some((s) => Math.abs(s.x - x) < 4) || w.loops.some((l) => Math.abs(l.x - x) < l.R + 4)) return;
  if (w.springs.some((sp) => Math.abs(sp.x - x) < 3) || w.pads.some((pd) => Math.abs(pd.x - x) < 3)) return;
  // el piso alrededor tiene que existir (nada de ítems al borde de un pozo)
  if (hAt(w, x - 1.5) == null || hAt(w, x + 1.5) == null) return;
  w.items.push({ kind, x, y: h + 1.0, got: false });
}
function addPiece(w) {
  const x0 = w.cur.x;
  addPieceBase(w);
  placeItem(w, x0, w.cur.x);
}
function addPieceBase(w) {
  const d = clamp(w.cur.x / 2600, 0, 1);
  w.difficulty = d;
  const table = [
    [pieceFlat, 2.5], [pieceHills, 3], [pieceCrest, 1.6], [pieceGap, 1 + d * 2.2], [pieceLoop, 1.4],
    [pieceSpring, 1], [piecePad, 1.1], [pieceEnemies, 1.2 + d * 3],
  ];
  const last = w.lastPiece;
  let total = 0;
  for (const [fn, wt] of table) total += fn === last ? wt * 0.3 : wt;
  let r = w.rng() * total;
  for (const [fn, wt] of table) { r -= fn === last ? wt * 0.3 : wt; if (r <= 0) { fn(w, d); w.lastPiece = fn; return; } }
  pieceFlat(w, d);
}
export function ensure(w, upto) { while (w.cur.x < upto) addPiece(w); }

// ---------------- la partida ----------------
export function createRun(seed = (Math.random() * 2 ** 31) | 0) {
  const w = createWorld(seed);
  return {
    w, t: 0, events: [], dead: false, deadT: 0, over: false,
    rings: 0, collected: 0, kills: 0, best: 0, dist: 0, boostT: 0,
    combo: 0, comboT: 0, bestCombo: 0, shield: false, starT: 0, magnetT: 0, itemsGot: 0,
    p: { x: 4, y: 0, vx: 0, vy: 0, gsp: CFG.v0, grounded: true, ball: false, rolling: false, ang: 0, rot: 0, loop: null, invuln: 0, jumpPrev: false, buffer: 0, coyote: 0, cut: false, anim: 0, face: 1, hurt: 0 },
    scatter: [],
  };
}
export const cruise = (g) => CFG.v0 + Math.min(CFG.vCruiseMax - CFG.v0, g.dist / 220);
const emit = (g, name, data) => g.events.push({ name, ...data });

function hurt(g, from) {
  const p = g.p;
  if (p.invuln > 0 || g.dead || g.starT > 0) return;
  if (g.shield) { // el escudo aguanta un golpe, sin perder huesos
    g.shield = false; p.invuln = 1.2; p.hurt = 0.2; emit(g, 'shieldBreak'); return;
  }
  if (g.rings <= 0) { die(g, 'hit'); return; }
  const n = Math.min(g.rings, 12);
  for (let i = 0; i < n; i++) g.scatter.push({ x: p.x, y: p.y + 0.5, vx: (Math.random() - 0.5) * 12, vy: 4 + Math.random() * 8, life: 1.6 });
  g.rings = 0;
  p.invuln = CFG.invuln; p.hurt = 0.5;
  p.grounded = false; p.loop = null; p.ball = false; p.rolling = false;
  p.vy = 8; p.vx = Math.max(4, p.gsp * 0.5) * (from === 'front' ? -0.4 : 1); p.gsp = Math.abs(p.vx);
  emit(g, 'hurt');
}
function die(g, why) {
  if (g.dead) return;
  g.dead = true; g.deadT = 0;
  g.p.vy = why === 'fell' ? 0 : 11; g.p.vx = 0; g.p.loop = null; g.p.grounded = false;
  emit(g, why === 'fell' ? 'fall' : 'die');
}

export function stepRun(g, input, dt) {
  const w = g.w, p = g.p;
  g.t += dt;
  if (g.dead) {
    g.deadT += dt;
    if (g.deadT > 0.4) { p.vy -= CFG.g * 0.8 * dt; p.y += p.vy * dt; }
    if (g.deadT > 1.8) g.over = true;
    return;
  }
  ensure(w, p.x + 90);
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  g.boostT = Math.max(0, g.boostT - dt);
  g.starT = Math.max(0, g.starT - dt);
  g.magnetT = Math.max(0, g.magnetT - dt);
  if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0; }
  const prevX = p.x;

  // salto con "buffer" y "coyote"
  if (input.jump && !p.jumpPrev) p.buffer = 0.12;
  p.jumpPrev = !!input.jump;
  p.buffer = Math.max(0, p.buffer - dt);
  p.coyote = p.grounded ? 0.08 : Math.max(0, p.coyote - dt);

  if (p.loop) {
    const L = p.loop;
    L.theta += (p.gsp / L.R) * dt;
    p.x = L.x + L.R * Math.sin(L.theta);
    p.y = L.base + L.R - L.R * Math.cos(L.theta);
    p.rot = L.theta; p.ang = 0;
    if (L.theta >= Math.PI * 2) {
      p.loop = null; p.x = L.x + 0.01; p.y = L.base; p.rot = 0;
      emit(g, 'loopdone');
    }
  } else if (p.grounded) {
    const a = slopeAt(w, p.x);
    p.ang = a; p.rot = a;
    // rodar con la flecha de abajo
    if (input.down && p.gsp > 4) { if (!p.rolling) emit(g, 'roll'); p.rolling = true; } else if (!input.down || p.gsp <= 3) p.rolling = false;
    p.ball = p.rolling;
    p.gsp -= (p.rolling ? CFG.rollSlope : CFG.slopeG) * Math.sin(a) * dt;
    const target = cruise(g) + (input.right ? CFG.throttle : 0) - (input.left ? CFG.throttle * 1.6 : 0) + (g.boostT > 0 ? 6 : 0) + (g.starT > 0 ? 5 : 0);
    if (p.rolling) p.gsp -= Math.sign(p.gsp) * CFG.rollFriction * dt;
    else if (p.gsp < target) p.gsp = Math.min(target, p.gsp + CFG.accel * dt);
    else p.gsp = Math.max(target, p.gsp - CFG.friction * dt);
    if (p.gsp < 2) p.gsp = 2;
    // rulo: con velocidad suficiente se sube por el aro
    for (const L of w.loops) {
      if (!L.used && prevX < L.x && p.x + p.gsp * dt >= L.x && p.gsp >= CFG.loopMin) {
        L.used = true; p.loop = { x: L.x, base: L.base, R: L.R, theta: 0 };
        p.ball = false; p.rolling = false;
        emit(g, 'loop');
      }
    }
    if (!p.loop) {
      // salto
      if (p.buffer > 0) {
        const c = Math.cos(a), s = Math.sin(a);
        p.vx = p.gsp * c - CFG.jumpV * s; p.vy = p.gsp * s + CFG.jumpV * c;
        p.grounded = false; p.ball = true; p.rolling = false; p.buffer = 0; p.cut = false;
        emit(g, 'jump');
      } else {
        const c = Math.cos(a), s = Math.sin(a);
        const dx = p.gsp * c * dt, x2 = p.x + dx;
        const hg = hAt(w, x2);
        const yb = p.y + p.gsp * s * dt - 0.5 * CFG.g * dt * dt;
        if (hg == null || yb > hg + 0.05) {
          p.grounded = false; p.vx = p.gsp * c; p.vy = p.gsp * s; p.x = x2; p.y = yb;
          if (hg == null) p.coyote = 0.08;
        } else { p.x = x2; p.y = hg; }
      }
    }
  } else {
    // en el aire
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) p.vx += dir * 7 * dt;
    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = CFG.jumpV; p.ball = true; p.buffer = 0; p.coyote = 0; p.cut = false;
      emit(g, 'jump');
    }
    if (!input.jump && p.vy > CFG.jumpV * 0.5 && p.ball && !p.cut) { p.vy *= CFG.jumpCut; p.cut = true; }
    p.vy -= CFG.g * dt;
    p.vy = Math.max(p.vy, -40);
    const ox = p.x, oy = p.y;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const hg = hAt(w, p.x);
    if (hg != null) {
      const hOld = hAt(w, ox);
      if (hOld == null && p.y < hg - 0.25) { p.x = ox; p.vx = Math.min(p.vx, 0) * 0.2; } // chocó contra el borde del pozo
      else if (p.y <= hg && oy >= (hOld == null ? hg : hOld) - 0.05) {
        // aterrizó
        p.y = hg; p.grounded = true;
        const a = slopeAt(w, p.x);
        p.ang = a; p.rot = a;
        p.gsp = p.vx * Math.cos(a) + p.vy * Math.sin(a);
        if (p.gsp < 4) p.gsp = 4;
        p.rolling = !!input.down && p.ball; p.ball = p.rolling;
        emit(g, 'land');
      }
    }
    if (!p.grounded) p.rot += (0 - p.rot) * Math.min(1, dt * 8);
    // el pozo
    if (p.y < hRaw(w, p.x) - 9) { die(g, 'fell'); return; }
  }
  p.face = 1;
  p.anim += dt * Math.max(2, p.gsp || 0) * 0.55;

  // ---- resortes y rampas de impulso ----
  for (const s of w.springs) {
    if (Math.abs(s.x - p.x) < 0.8 && Math.abs(hRaw(w, s.x) - p.y) < 1.2 && !p.loop) {
      p.vy = CFG.springV; p.vx = Math.max(p.vx, p.gsp * 0.9, 8); p.grounded = false; p.ball = false; p.rolling = false; s.anim = 0.35;
      emit(g, 'spring');
    }
    s.anim = Math.max(0, s.anim - dt);
  }
  for (const pd of w.pads) {
    if (p.grounded && Math.abs(pd.x - p.x) < 0.9 && !pd.hit) {
      pd.hit = true; p.gsp = Math.min(CFG.padMax, p.gsp + CFG.padBoost); g.boostT = 0.8;
      emit(g, 'pad');
    }
    if (p.x - pd.x > 3) pd.hit = false;
  }

  // ---- huesos ----
  const reach = g.magnetT > 0 ? CFG.magnetR : 1.2;
  for (const b of w.bones) {
    if (b.got || Math.abs(b.x - p.x) > reach) continue;
    if (g.magnetT > 0) { // el imán los atrae hacia doggy
      const dx = p.x - b.x, dy = p.y + 0.45 - b.y, d = Math.hypot(dx, dy);
      if (d < CFG.magnetR && d > 0.01) { const k = Math.min(1, (22 * dt) / d); b.x += dx * k; b.y += dy * k; }
    }
    if (Math.hypot(b.x - p.x, b.y - (p.y + 0.45)) < 0.95) { b.got = true; g.rings++; g.collected++; emit(g, 'bone'); }
  }
  // ---- ítems ----
  for (const it of w.items) {
    if (it.got || Math.abs(it.x - p.x) > 1.5) continue;
    if (Math.hypot(it.x - p.x, it.y - (p.y + 0.45)) < 1.2) {
      it.got = true; g.itemsGot++;
      if (it.kind === 'shield') g.shield = true;
      else if (it.kind === 'star') { g.starT = CFG.starTime; p.invuln = Math.max(p.invuln, 0); }
      else g.magnetT = CFG.magnetTime;
      emit(g, 'item', { kind: it.kind });
    }
  }
  for (const s of g.scatter) { s.vy -= CFG.g * 0.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
  g.scatter = g.scatter.filter((s) => s.life > 0);

  // ---- enemigos y pinchos ----
  for (const e of w.enemies) {
    if (!e.alive || Math.abs(e.x - p.x) > 30) continue;
    e.t += dt;
    if (e.kind === 'cat' && e.range) { e.x += e.dir * 1.6 * dt; if (Math.abs(e.x - e.home) > e.range) e.dir = -e.dir; e.y = hRaw(w, e.x); }
    if (e.kind === 'flyer') e.y = e.base + Math.sin(e.t * 2.2) * 0.5;
    if (p.loop) continue;
    const dx = e.x - p.x, dy = (e.y + 0.45) - (p.y + 0.45);
    if (Math.hypot(dx, dy) < 0.95) {
      if (p.ball || g.starT > 0) {
        e.alive = false; g.kills++;
        g.combo = g.comboT > 0 ? g.combo + 1 : 1; g.comboT = CFG.comboWindow; g.bestCombo = Math.max(g.bestCombo, g.combo);
        if (g.combo >= 2) { const bonus = Math.min(g.combo, CFG.comboMax); g.rings += bonus; g.collected += bonus; emit(g, 'combo', { n: g.combo, bonus }); }
        if (!p.grounded) { p.vy = Math.max(7, Math.abs(p.vy) * 0.8); p.cut = true; }
        emit(g, 'kill');
      } else hurt(g, 'front');
    }
  }
  for (const s of w.spikes) {
    if (Math.abs(s.x - p.x) < s.w / 2 + 0.3 && p.y < s.y + 0.8 && !p.loop) hurt(g, 'front');
  }
  g.dist = Math.max(g.dist, p.x - 4);
  // limpieza de lo que quedó atrás
  g.cleanT = (g.cleanT || 0) + dt;
  if (g.cleanT > 5) {
    g.cleanT = 0;
    const cut = p.x - 60;
    w.bones = w.bones.filter((b) => b.x > cut); w.enemies = w.enemies.filter((e) => e.x > cut);
    w.decor = w.decor.filter((d) => d.x > cut); w.spikes = w.spikes.filter((s) => s.x > cut);
    w.items = w.items.filter((i) => i.x > cut); w.springs = w.springs.filter((s) => s.x > cut); w.pads = w.pads.filter((s) => s.x > cut); w.loops = w.loops.filter((l) => l.x > cut);
  }
}
