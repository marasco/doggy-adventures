// Super Doggy: lógica pura de un plataformero de costado, en cuadrícula (sin three, sin DOM).
// Unidades: casilleros. El mundo es de H filas; el piso empieza en la fila FLOOR (y crece hacia abajo).

export const TILE = 16;
export const H = 15;
export const FLOOR = 13;
export const T = { AIR: 0, GROUND: 1, BRICK: 2, Q: 3, HARD: 4, USED: 5, PIPE_TL: 6, PIPE_TR: 7, PIPE_L: 8, PIPE_R: 9 };

export const CFG = {
  walk: 5.2,
  run: 8.2,
  accel: 34,
  brake: 52,
  friction: 30,
  airAccel: 24,
  gravity: 56,
  jumpV: 22,
  jumpCut: 0.45,
  maxFall: 26,
  coyote: 0.1,
  buffer: 0.12,
  w: 0.9,
  h: 0.7,
  enemySpeed: 1.7,
  stompBounce: 12,
  stompBounceHeld: 17,
  lives: 3,
  time: 250,
  starTime: 9,
  viewW: 26,
};

const EPS = 1e-4;

// ---------- el nivel (siempre el mismo, armado con ayudantes) ----------
export function buildLevel() {
  const W = 192;
  const tiles = new Uint8Array(W * H);
  const set = (x, y, t) => { if (x >= 0 && x < W && y >= 0 && y < H) tiles[y * W + x] = t; };
  const ground = (a, b) => { for (let x = a; x <= b; x++) { set(x, FLOOR, T.GROUND); set(x, FLOOR + 1, T.GROUND); } };
  const row = (x, y, n, t = T.BRICK) => { for (let i = 0; i < n; i++) set(x + i, y, t); };
  const pipe = (x, h) => {
    const top = FLOOR - h;
    set(x, top, T.PIPE_TL); set(x + 1, top, T.PIPE_TR);
    for (let y = top + 1; y < FLOOR; y++) { set(x, y, T.PIPE_L); set(x + 1, y, T.PIPE_R); }
  };
  const stairs = (x, n, dir) => {
    for (let i = 0; i < n; i++) {
      const col = dir > 0 ? x + i : x + n - 1 - i;
      for (let k = 0; k <= i; k++) set(col, FLOOR - 1 - k, T.HARD);
    }
  };
  const contents = new Map(); // 'x,y' -> 'coin' | 'star'
  const q = (x, y, what = 'coin') => { set(x, y, T.Q); contents.set(`${x},${y}`, what); };
  const enemies = [];
  const cat = (...xs) => xs.forEach((x) => enemies.push({ kind: 'cat', x: x + 0.5 }));
  const hog = (...xs) => xs.forEach((x) => enemies.push({ kind: 'hedgehog', x: x + 0.5 }));
  const coins = [];
  const bones = (x, y, n, dx = 1, dy = 0) => { for (let i = 0; i < n; i++) coins.push({ x: x + i * dx + 0.5, y: y + i * dy + 0.5 }); };
  const arc = (x, y, n, h) => { for (let i = 0; i < n; i++) coins.push({ x: x + i + 0.5, y: y - Math.sin((i / (n - 1)) * Math.PI) * h + 0.5 }); };

  // 1) arranque tranquilo: bloques, pipas y los primeros gatos
  ground(0, 68);
  q(16, 9);
  row(20, 9, 1); q(21, 9, 'star'); row(22, 9, 1); q(23, 9); row(24, 9, 1);
  q(22, 5);
  pipe(28, 2); pipe(38, 3); pipe(46, 4); pipe(57, 4);
  cat(34, 43, 52, 54);
  hog(62);
  arc(30, 10, 6, 2); bones(48, 7, 6); bones(59, 8, 4);
  // 2) primer pozo y plataformas
  ground(72, 88);
  row(77, 9, 5); q(79, 9); row(80, 5, 3);
  cat(75, 80); hog(87);
  bones(81, 4, 1); bones(73, 10, 3);
  // 3) escaleras con un pozo en el medio (hay que pasar el puesto de control)
  ground(91, 100);
  stairs(97, 4, +1);
  ground(104, 128);
  stairs(104, 4, -1);
  cat(94, 112); hog(116); cat(119, 121);
  row(110, 9, 5); q(112, 9, 'star');
  pipe(124, 2);
  bones(101, 6, 3); bones(111, 8, 3);
  // 4) pozo largo con una isla en el medio
  ground(132, 191);
  arc(128, 9, 5, 2);
  // 5) tramo final: gatos y erizos antes de la escalera
  row(140, 9, 6); q(142, 9); q(144, 9);
  cat(138, 146, 148, 150); hog(143, 153);
  pipe(156, 2);
  bones(142, 6, 4); bones(160, 8, 3);
  stairs(163, 8, +1);
  // 6) bandera y castillo
  const pole = { x: 178, top: 3 }; // columna del mástil
  set(pole.x, FLOOR - 1, T.HARD);
  cat(171, 174);

  return {
    W, tiles, contents,
    enemies: enemies.map((e) => ({ ...e })),
    coins,
    pole: { cx: pole.x + 0.5, top: pole.top, base: FLOOR - 1 },
    door: 186.5,
    start: { x: 2, y: FLOOR - CFG.h },
    checkpoint: 96,
  };
}

// ---------- el estado ----------
const makePlayer = (x, y) => ({
  x, y, w: CFG.w, h: CFG.h, vx: 0, vy: 0, face: 1, ground: false, coyote: 0, buffer: 0,
  jumpPrev: false, cut: false, star: 0, anim: 0, run: false, hidden: false,
});

export function createGame(level = buildLevel()) {
  const g = {
    level, tiles: null, contents: null, W: level.W,
    phase: 'play', // play | dying | slide | walk | castle | win | over
    t: 0, time: CFG.time, timeAcc: 0, lives: CFG.lives, score: 0, bones: 0,
    p: null, enemies: [], items: [], bumps: [], pops: [], coins: [], camX: 0, viewW: CFG.viewW,
    events: [], deadT: 0, midway: false, flag: { y: level.pole.top + 0.6 }, poleScore: 0, bonusT: 0, slideT: 0,
  };
  spawn(g);
  return g;
}

function spawn(g) {
  const L = g.level;
  g.tiles = L.tiles.slice();
  g.contents = new Map(L.contents);
  const sx = g.midway ? L.checkpoint : L.start.x;
  g.p = makePlayer(sx, L.start.y);
  g.enemies = L.enemies.map((e) => ({ kind: e.kind, x: e.x, y: FLOOR, w: 0.85, h: e.kind === 'cat' ? 0.85 : 0.75, vx: -CFG.enemySpeed, vy: 0, active: false, alive: true, squash: 0, flip: 0, ground: true }));
  g.items = []; g.bumps = []; g.pops = [];
  g.coins = L.coins.map((c) => ({ ...c, got: false }));
  g.camX = Math.max(0, sx - 4);
  g.time = CFG.time; g.timeAcc = 0;
  g.phase = 'play';
  g.flag.y = L.pole.top + 0.6;
}

export const tileAt = (g, x, y) => {
  if (x < 0 || x >= g.W) return T.HARD; // paredes invisibles a los costados
  if (y < 0) return T.AIR;
  if (y >= H) return T.AIR; // el pozo
  return g.tiles[y * g.W + x];
};
export const isSolid = (v) => v !== T.AIR;

// mueve una caja y la frena contra los casilleros; devuelve qué chocó
function moveBox(g, b, dx, dy) {
  const out = { hitX: false, ground: false, head: null };
  if (dx) {
    b.x += dx;
    const y0 = Math.floor(b.y + EPS), y1 = Math.floor(b.y + b.h - EPS);
    const x0 = Math.floor(b.x), x1 = Math.floor(b.x + b.w - EPS);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!isSolid(tileAt(g, tx, ty))) continue;
        b.x = dx > 0 ? tx - b.w - EPS : tx + 1 + EPS;
        out.hitX = true;
        return out;
      }
    }
  }
  if (dy) {
    b.y += dy;
    const y0 = Math.floor(b.y), y1 = Math.floor(b.y + b.h - EPS);
    const x0 = Math.floor(b.x + EPS), x1 = Math.floor(b.x + b.w - EPS);
    for (let ty = y0; ty <= y1; ty++) {
      let best = null;
      for (let tx = x0; tx <= x1; tx++) {
        if (!isSolid(tileAt(g, tx, ty))) continue;
        if (dy > 0) { b.y = ty - b.h - EPS; out.ground = true; return out; }
        // golpe de cabeza: se bumpea el casillero más cercano al centro
        const d = Math.abs(tx + 0.5 - (b.x + b.w / 2));
        if (!best || d < best.d) best = { tx, ty, d };
      }
      if (best) {
        b.y = ty + 1 + EPS;
        out.head = { tx: best.tx, ty: best.ty };
        return out;
      }
    }
  }
  return out;
}

const overlap = (a, b, s = 0) => a.x + s < b.x + b.w && a.x + a.w - s > b.x && a.y + s < b.y + b.h && a.y + a.h - s > b.y;
const emit = (g, name, data) => g.events.push({ name, ...data });

function killPlayer(g, reason = 'hit') {
  const p = g.p;
  if (g.phase !== 'play') return;
  g.phase = 'dying';
  g.deadT = 0;
  g.lives--;
  p.vx = 0;
  p.vy = reason === 'fell' ? 0 : -17;
  p.star = 0;
  emit(g, reason === 'fell' ? 'fell' : 'die');
}

function bumpTile(g, tx, ty) {
  const v = tileAt(g, tx, ty);
  if (v === T.BRICK || v === T.Q) {
    g.bumps.push({ x: tx, y: ty, t: 0, tile: v });
    emit(g, 'bump');
    // lo que está parado arriba del bloque sale volando
    for (const e of g.enemies) {
      if (e.alive && e.x + e.w / 2 > tx - 0.2 && e.x - e.w / 2 < tx + 1.2 && Math.abs(e.y - ty) < 0.3) killEnemy(g, e, true);
    }
  }
  if (v === T.Q) {
    const what = g.contents.get(`${tx},${ty}`) || 'coin';
    g.tiles[ty * g.W + tx] = T.USED;
    if (what === 'star') {
      g.items.push({ kind: 'star', x: tx + 0.1, y: ty, w: 0.8, h: 0.8, vx: 0, vy: 0, emerge: 0, ty });
      emit(g, 'sprout');
    } else {
      g.bones++; g.score += 100;
      g.pops.push({ x: tx + 0.5, y: ty, t: 0 });
      emit(g, 'coin');
    }
  } else if (v === T.USED || v === T.HARD) emit(g, 'thud');
}

function killEnemy(g, e, flip = false) {
  e.alive = false;
  if (flip) { e.flip = 1; e.vy = -9; e.vx = (Math.random() - 0.5) * 3; }
  g.score += 200;
}

// pasa un paso de dt segundos con la entrada { left, right, jump, run }
export function stepGame(g, input, dt) {
  g.t += dt;
  const p = g.p;
  const L = g.level;

  // casilleros que rebotan y monedas que suben
  for (const b of g.bumps) b.t += dt;
  g.bumps = g.bumps.filter((b) => b.t < 0.22);
  for (const c of g.pops) c.t += dt;
  g.pops = g.pops.filter((c) => c.t < 0.7);

  if (g.phase === 'dying') {
    g.deadT += dt;
    if (g.deadT > 0.35) { p.vy += CFG.gravity * 0.8 * dt; p.y += p.vy * dt; }
    if (g.deadT > 2.1) {
      if (g.lives <= 0) g.phase = 'over';
      else { spawn(g); emit(g, 'respawn'); }
    }
    return;
  }
  if (g.phase === 'over' || g.phase === 'win') return;

  if (g.phase === 'slide') {
    g.slideT += dt;
    const floorY = L.pole.base - p.h;
    if (g.flag.y < L.pole.base - 0.9) g.flag.y += 5 * dt;
    if (p.y < floorY) { p.y = Math.min(floorY, p.y + 5 * dt); }
    else if (g.flag.y >= L.pole.base - 0.9 && g.slideT > 0.3) {
      g.phase = 'walk';
      p.x = L.pole.cx + 0.25; p.face = 1; p.vy = 0;
      emit(g, 'hop');
    }
    return;
  }
  if (g.phase === 'walk') {
    p.vy = Math.min(CFG.maxFall, p.vy + CFG.gravity * dt);
    moveBox(g, p, 4 * dt, 0);
    const r = moveBox(g, p, 0, p.vy * dt);
    if (r.ground) p.vy = 0;
    p.anim += dt * 4;
    p.ground = r.ground;
    if (p.x + p.w / 2 >= L.door) { g.phase = 'castle'; p.hidden = true; g.bonusT = 0; }
    return;
  }
  if (g.phase === 'castle') {
    g.bonusT += dt;
    if (g.time > 0) {
      const take = Math.min(g.time, 25 * dt * 4);
      g.time -= take; g.score += Math.round(take * 50);
      g.timeAcc = 0;
      if (Math.floor(g.t * 20) % 2 === 0) emit(g, 'tick');
    } else if (g.bonusT > 1.2) { g.phase = 'win'; emit(g, 'win'); }
    return;
  }

  // ---- jugando ----
  g.timeAcc += dt;
  if (g.timeAcc >= 1) { g.timeAcc -= 1; g.time = Math.max(0, g.time - 1); if (g.time === 0) { killPlayer(g, 'hit'); emit(g, 'timeup'); return; } }

  // mover a doggy
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.run = !!input.run;
  const top = p.run ? CFG.run : CFG.walk;
  if (dir) {
    p.face = dir;
    const braking = Math.sign(p.vx) === -dir && Math.abs(p.vx) > 0.5;
    const a = braking ? CFG.brake : p.ground ? CFG.accel : CFG.airAccel;
    if (dir * p.vx < top) p.vx += dir * a * dt; // no frena de golpe si venía más rápido en el aire
    if (dir * p.vx > top && p.ground) p.vx = dir * Math.max(top, Math.abs(p.vx) - CFG.friction * dt);
  } else if (p.ground) {
    const f = CFG.friction * dt;
    p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
  }
  // salto: con "buffer" y "coyote" para que no se sienta duro
  if (input.jump && !p.jumpPrev) p.buffer = CFG.buffer;
  p.jumpPrev = !!input.jump;
  p.buffer = Math.max(0, p.buffer - dt);
  p.coyote = p.ground ? CFG.coyote : Math.max(0, p.coyote - dt);
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = -CFG.jumpV; p.ground = false; p.coyote = 0; p.buffer = 0; p.cut = false;
    emit(g, 'jump');
  }
  if (!input.jump && p.vy < -9 && !p.cut && !p.ground) { p.vy *= CFG.jumpCut; p.cut = true; }
  p.vy = Math.min(CFG.maxFall, p.vy + CFG.gravity * dt);

  const rx = moveBox(g, p, p.vx * dt, 0);
  if (rx.hitX) p.vx = 0;
  if (p.x < g.camX) { p.x = g.camX; if (p.vx < 0) p.vx = 0; } // no se puede volver para atrás
  const wasGround = p.ground;
  const ry = moveBox(g, p, 0, p.vy * dt);
  p.ground = ry.ground;
  if (ry.ground) { p.vy = 0; if (!wasGround) emit(g, 'land'); }
  if (ry.head) { p.vy = Math.max(0, p.vy) + 1; bumpTile(g, ry.head.tx, ry.head.ty); }
  p.anim += dt * (p.ground ? Math.abs(p.vx) * 1.9 : 0);
  p.star = Math.max(0, p.star - dt);

  // la cámara solo avanza
  const target = p.x - g.viewW * 0.4;
  if (target > g.camX) g.camX = target;
  g.camX = Math.min(g.camX, g.W - g.viewW);

  if (p.y > H + 0.5) { killPlayer(g, 'fell'); return; }

  // bandera: al tocar el mástil se desliza
  const pl = L.pole;
  if (p.x + p.w > pl.cx - 0.15 && p.x < pl.cx + 0.15 && p.y + p.h > pl.top) {
    g.phase = 'slide'; g.slideT = 0;
    const frac = Math.max(0, Math.min(1, (pl.base - (p.y + p.h)) / (pl.base - pl.top)));
    g.poleScore = Math.max(100, Math.round((frac * 4900 + 100) / 100) * 100);
    g.score += g.poleScore;
    p.x = pl.cx - p.w - 0.02; p.vx = 0; p.vy = 0;
    emit(g, 'flag');
    return;
  }
  if (!g.midway && p.x >= L.checkpoint + 1) { g.midway = true; emit(g, 'checkpoint'); }

  // huesos sueltos
  for (const c of g.coins) {
    if (c.got) continue;
    if (Math.abs(c.x - (p.x + p.w / 2)) < 0.65 && Math.abs(c.y - (p.y + p.h / 2)) < 0.65) {
      c.got = true; g.bones++; g.score += 100; emit(g, 'bone');
    }
  }

  // la estrella: sale del bloque, rebota y da invencibilidad
  for (const it of g.items) {
    if (it.emerge < 1) { it.emerge = Math.min(1, it.emerge + dt * 1.6); it.y = it.ty - it.emerge * 0.95; if (it.emerge >= 1) it.vx = 3.2; continue; }
    it.vy = Math.min(CFG.maxFall, it.vy + CFG.gravity * 0.6 * dt);
    const ix = moveBox(g, it, it.vx * dt, 0);
    if (ix.hitX) it.vx = -it.vx;
    const iy = moveBox(g, it, 0, it.vy * dt);
    if (iy.ground) it.vy = -15;
    else if (iy.head) it.vy = 0;
    if (it.y > H + 1) it.dead = true;
    if (!it.dead && overlap(p, it, 0.05)) { it.dead = true; p.star = CFG.starTime; g.score += 1000; emit(g, 'power'); }
  }
  g.items = g.items.filter((i) => !i.dead);

  // enemigos
  const prevBottom = p.y + p.h - p.vy * dt;
  for (const e of g.enemies) {
    if (e.flip) { e.vy += CFG.gravity * dt; e.y += e.vy * dt; e.x += e.vx * dt; if (e.y > H + 2) e.gone = true; continue; }
    if (e.squash) { e.squash -= dt; if (e.squash <= 0) e.gone = true; continue; }
    if (!e.alive) continue;
    if (!e.active) { if (e.x < g.camX + g.viewW + 2) e.active = true; else continue; }
    e.vy = Math.min(CFG.maxFall, e.vy + CFG.gravity * dt);
    // las cajas de los enemigos usan (x,y) como pies y centro: se pasan a esquina para la colisión
    const box = { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
    const mx = moveBox(g, box, e.vx * dt, 0);
    if (mx.hitX) e.vx = -e.vx;
    const my = moveBox(g, box, 0, e.vy * dt);
    if (my.ground) e.vy = 0;
    e.x = box.x + e.w / 2; e.y = box.y + e.h;
    if (e.y > H + 2) { e.gone = true; continue; }
    if (e.x < g.camX - 3) { e.gone = true; continue; }
    const eb = { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
    if (!overlap(p, eb, 0.08)) continue;
    if (p.star > 0) { killEnemy(g, e, true); emit(g, 'kick'); }
    else if (p.vy > 0 && prevBottom <= eb.y + 0.45 && e.kind !== 'hedgehog') {
      e.alive = false; e.squash = 0.45; g.score += 200;
      p.vy = -(input.jump ? CFG.stompBounceHeld : CFG.stompBounce); p.ground = false; p.cut = false;
      emit(g, 'stomp');
    } else { killPlayer(g, 'hit'); return; }
  }
  g.enemies = g.enemies.filter((e) => !e.gone);
}

// ayuda para tests
export const solidAt = (g, x, y) => isSolid(tileAt(g, Math.floor(x), Math.floor(y)));
