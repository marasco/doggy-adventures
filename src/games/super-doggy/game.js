import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { dogLook } from '../../shared/dog2d.js';
import { createCurtain } from '../../shared/curtain.js';
import { buildLevel, createGame, stepGame, allBones, streakMult, STREAK_WINDOW, LEVELS, LEVEL_COUNT, CFG, TILE, H, FLOOR, T, tileAt } from './level.js';
import { makeDog, makeActors, makeTiles, makeDecor, tileKey, wantsCap, hash2 } from './sprites.js';
import { makeSky, makeLayers, makeClouds, makeGlow, makeCastle, drawPennant, CASTLE_H } from './scenery.js';

const BEST_KEY = 'doggy-adventures:super:best';
const COMBO_KEY = 'doggy-adventures:super:bestcombo'; // la cadena de pisotones más larga
const PERFECT_BONUS = 1000;
const TOP = 2; // las 2 filas de arriba son solo cielo: no se muestran, así doggy se ve más grande
const VH = (H - TOP) * TILE; // alto interno en píxeles: siempre 13 casilleros
const STEP = 1 / 120;
const END_DELAY = 3.6;
// cada nivel tiene su cielo, sus cerros y su filtro de color
const THEMES = {
  day: {
    sky: ['#3f9ff0', '#7cc8fa', '#cdeeff'], cloud: ['#ffffff', '#cfe4f7', '#ffffff'], mtn: ['#86aed6', '#6f98c4', '#ffffff'], mist: 'rgba(205,238,255,0.55)',
    hill: ['#49b85a', '#6fd77a'], trees: { kind: 'round', dark: '#1f6a2c', mid: '#2e8f3e', lit: '#5fd06a', trunk: '#6e4a2a' }, treeFog: 'rgba(205,238,255,0.08)',
    bush: ['#2b8438', '#5fd06a'], berries: '#ff4d6d', castle: { lit: '#c05a2e', shade: '#8f3e1c', mortar: '#6e2c10', glow: '#ffd23f', lit_windows: false },
    filter: '', fog: 'rgba(205,238,255,0.35)', glow: '#fff3a0', abyss: ['#1d3b26', '#08140c'], dust: '#e6c79a', brickCol: '#d0642c',
    daySun: true, birds: '#2a3a50', butterflies: true, motes: '#ffffffaa',
  },
  sunset: {
    sky: ['#5a3d8a', '#f0766b', '#ffc888'], cloud: ['#ffd3b0', '#e0877a', '#fff0d8'], mtn: ['#9a5a78', '#74405e', '#f7b090'], mist: 'rgba(255,190,130,0.5)',
    hill: ['#a8553a', '#d2794f'], trees: { kind: 'round', dark: '#4a2a2a', mid: '#7a4a2e', lit: '#c8803f', trunk: '#4a2a1a' }, treeFog: 'rgba(255,160,110,0.22)',
    bush: ['#6e3a2a', '#c8803f'], castle: { lit: '#a8503a', shade: '#74301f', mortar: '#4a1c12', glow: '#ffb347', lit_windows: true },
    filter: 'saturate(1.1)', fog: 'rgba(255,170,110,0.4)', glow: '#ffd08a', abyss: ['#3a1a24', '#120609'], dust: '#e0a878', brickCol: '#b8503a',
    sun: true, birds: '#3a1f33', flatClouds: true, motes: '#ffe0a0aa',
  },
  night: {
    sky: ['#070c24', '#15225a', '#2f3f80'], cloud: ['#4a5896', '#2c386c', '#6676b4'], mtn: ['#25356a', '#1a2750', '#5a6aa0'], mist: 'rgba(47,63,128,0.55)',
    hill: ['#1d3a4e', '#2f5a6e'], trees: { kind: 'pine', dark: '#0e2a2c', mid: '#173d3a', lit: '#2f6a58', trunk: '#2a1f2a' }, treeFog: 'rgba(30,45,100,0.3)',
    bush: ['#143333', '#2d6a5a'], castle: { lit: '#6a4a5e', shade: '#4a3246', mortar: '#2a1c2a', glow: '#ffd23f', lit_windows: true },
    filter: 'brightness(0.9) saturate(0.95)', fog: 'rgba(40,60,130,0.4)', glow: '#d8ff9a', abyss: ['#0a1224', '#02040a'], dust: '#8a8ab0', brickCol: '#8a4a46',
    stars: true, night: true, flies: true,
  },
  snow: {
    sky: ['#86c2ea', '#bfe3f8', '#eef8ff'], cloud: ['#ffffff', '#d2e4f2', '#ffffff'], mtn: ['#a4c0da', '#86a6c6', '#ffffff'], mist: 'rgba(238,248,255,0.6)',
    hill: ['#eef8ff', '#ffffff'], trees: { kind: 'pine', dark: '#1d4a3e', mid: '#2d6a54', lit: '#5fa088', trunk: '#4a3a2a' }, snowTrees: true, treeFog: 'rgba(230,244,255,0.2)',
    bush: ['#8fb8cc', '#e4f4fc'], snowBush: true, castle: { lit: '#9a8aa0', shade: '#74667e', mortar: '#4a3e54', glow: '#ffd23f', lit_windows: true },
    filter: 'saturate(0.9) brightness(1.04)', fog: 'rgba(238,248,255,0.5)', glow: '#e6f6ff', abyss: ['#3a4a66', '#101828'], dust: '#f4fbff', brickCol: '#a65a4a',
    snowfall: true, snowCap: true, snowCastle: true,
  },
};
const pad = (n, k) => String(Math.max(0, Math.floor(n))).padStart(k, '0');

export function start(container, { exit }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas pixel-canvas';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const audio = createAudio('super');
  let levelIdx = 0;
  let level = buildLevel(levelIdx);
  let g = createGame(level);
  let theme = THEMES[level.theme];
  canvas.style.filter = theme.filter;
  const dogs = makeDog(dogLook());
  const actors = makeActors();
  let totalBones = level.coins.length + [...level.contents.values()].filter((v) => v === 'coin').length;
  let bonesAtStart = 0, introT = 0;

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>000000</span><small data-best></small></div>
      <div class="hud-stats">
        <span data-level>🏁 Nivel 1</span><span data-bones>🦴 ×00</span><span data-lives>🐶 ×3</span><span data-time>⏱ 250</span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div><button data-k="left">◀</button><button data-k="right">▶</button></div>
      <div><button data-k="run" class="jump" style="background:#4dd0ff77">CORRER</button><button data-k="jump" class="jump">SALTAR</button></div>
    </div>
    <div class="hud-hint">← → o A D para moverte · ESPACIO / ↑ para saltar (mantené para saltar más alto) · SHIFT para correr · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let perfect = false, bestCombo = loadBest(COMBO_KEY), newCombo = false;
  let started = false, raf = 0, exiting = false, acc = 0, doneTimer = 0, finished = false, newRecord = false, shownT = 0, flash = 0;
  let best = loadBest(BEST_KEY);
  const keys = new Set();
  const touch = new Set();
  const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], JUMP = ['ArrowUp', 'KeyW', 'Space', 'KeyZ'], RUN = ['ShiftLeft', 'ShiftRight', 'KeyX'];
  const ALL = [...LEFT, ...RIGHT, ...JUMP, ...RUN, 'Enter'];
  const down = (list, k) => list.some((c) => keys.has(c)) || touch.has(k);
  let jumpTap = false; // una pulsación muy corta (entre dos cuadros) igual cuenta como salto
  const readInput = () => ({ left: down(LEFT, 'left'), right: down(RIGHT, 'right'), jump: down(JUMP, 'jump') || jumpTap, run: down(RUN, 'run') });

  function leave() { if (exiting) return; exiting = true; exit(); }
  function begin() { if (started) return; started = true; introT = 2.2; audio.unlock(); audio.startMusic(); }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (ALL.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (JUMP.includes(e.code)) jumpTap = true;
    if (!started && ALL.includes(e.code)) begin();
  }
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  hud.querySelectorAll('.touch button').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); touch.add(k); if (k === 'jump') jumpTap = true; begin(); });
    const up = () => touch.delete(k);
    btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
  });
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }
  $('[data-mute]').addEventListener('click', toggleMute);
  canvas.addEventListener('pointerdown', begin);

  // ---------- eventos del juego -> sonido ----------
  const SFX = { jump: 'jump', land: null, bone: 'bone', golden: 'golden', streakup: 'point', oneup: 'cheer', coin: 'coin', bump: 'hover', thud: 'click', stomp: 'meow', kick: 'meow', die: 'yelp', fell: 'fall', sprout: 'gatito', power: 'record', flag: 'win', hop: 'jump', checkpoint: 'gatito', tick: 'click', timeup: 'yelp' };
  function handleEvents() {
    for (const ev of g.events) {
      if (SFX[ev.name]) audio.play(SFX[ev.name]);
      if (ev.name === 'win') finish();
      if (ev.name === 'power') flash = 1;
      onEvent(ev.name);
    }
    g.events.length = 0;
  }
  // se tocó la bandera: se suman las monedas del nivel y, si hay otro, se pasa al siguiente con el telón
  function finish() {
    if (finished) return;
    finished = true;
    doneTimer = END_DELAY;
    const last = levelIdx === LEVEL_COUNT - 1;
    perfect = allBones(g);
    if (perfect) g.score += PERFECT_BONUS;
    if (g.bestCombo > bestCombo) { bestCombo = g.bestCombo; newCombo = true; saveBest(COMBO_KEY, bestCombo); }
    store.addCoins(10 + Math.min(g.bones - bonesAtStart, totalBones) + (perfect ? 10 : 0));
    newRecord = g.score > best;
    if (newRecord && last) { best = g.score; saveBest(BEST_KEY, best); }
    audio.play('record');
  }
  function nextLevel() {
    const prev = g;
    levelIdx++;
    level = buildLevel(levelIdx);
    g = createGame(level);
    g.score = prev.score; g.bones = prev.bones; g.lives = Math.min(5, prev.lives + 1); // una vida de regalo por nivel
    g.viewW = prev.viewW; g.bestCombo = prev.bestCombo;
    perfect = false; newCombo = false;
    theme = THEMES[level.theme];
    canvas.style.filter = theme.filter;
    art = artFor(level.theme); buildOverlays(); parts.length = 0;
    totalBones = level.coins.length + [...level.contents.values()].filter((v) => v === 'coin').length;
    bonesAtStart = g.bones;
    introT = 2.2;
    finished = false; newRecord = false; acc = 0; lastHud = '';
    if (import.meta.env.DEV) window.__super.g = g;
    curtain.open();
  }

  // ---------- dibujo ----------
  let VW = 427;
  let vignette = null, fog = null, snowFlakes = [];
  const ART = {}; // arte precalculado por tema
  const artFor = (name) => ART[name] || (ART[name] = (() => {
    const th = THEMES[name];
    return {
      tiles: makeTiles(name), decor: makeDecor(name), layers: makeLayers(th), clouds: makeClouds(th), castle: makeCastle(th),
      sky: makeSky(th, H * TILE, TOP * TILE),
      glow: makeGlow(th.glow, 12), glowSm: makeGlow(th.glow, 6), glowBig: makeGlow(th.glow, 20),
    };
  })());
  let art = artFor(level.theme);
  function buildOverlays() {
    const v = document.createElement('canvas');
    v.width = VW; v.height = VH;
    const x = v.getContext('2d');
    const gr = x.createRadialGradient(VW / 2, VH / 2, VH * 0.45, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
    x.fillStyle = gr; x.fillRect(0, 0, VW, VH);
    vignette = v;
    const f = document.createElement('canvas'); f.width = 4; f.height = 64;
    const fx = f.getContext('2d'), fg = fx.createLinearGradient(0, 0, 0, 64);
    fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, theme.fog);
    fx.fillStyle = fg; fx.fillRect(0, 0, 4, 64);
    fog = f;
    snowFlakes = Array.from({ length: Math.round(VW / 3.2) }, (_, i) => ({ x: (i * 97.3) % VW, y: (i * 53.7) % VH, z: 0.25 + ((i * 37) % 100) / 133, ph: i * 1.7 }));
  }
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    VW = Math.max(VH, Math.min(32 * TILE, Math.ceil((w / h) * VH)));
    canvas.width = VW; canvas.height = VH;
    g.viewW = VW / TILE;
    ctx.imageSmoothingEnabled = false;
    buildOverlays();
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------- partículas ----------
  const parts = [];
  const seen = new WeakSet();
  let amb = 0, lastIn = { left: false, right: false }, dustT = 0, starT = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const addP = (o) => { if (parts.length < 420) parts.push({ life: 0, g: 0, drag: 0, size: 1, ...o }); };
  const puff = (x, y, n, col = theme.dust, spread = 18, up = 10) => { for (let i = 0; i < n; i++) addP({ x: x + rnd(-3, 3), y, vx: rnd(-spread, spread), vy: -rnd(1, up), max: rnd(0.25, 0.5), size: Math.random() < 0.5 ? 2 : 3, col, g: -10, drag: 3, shrink: true }); };
  const sparkle = (x, y, n, cols = ['#fff6c8', '#ffd23f', '#ffffff'], sp = 40) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = rnd(sp * 0.3, sp); addP({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 10, max: rnd(0.35, 0.7), size: Math.random() < 0.4 ? 2 : 1, col: cols[i % cols.length], g: 60, twinkle: true }); } };
  const chips = (x, y, col, n) => { for (let i = 0; i < n; i++) addP({ x: x + rnd(-5, 5), y, vx: rnd(-30, 30), vy: -rnd(25, 60), max: rnd(0.4, 0.7), size: 2, col, g: 200 }); };
  function fxUpdate(dt) {
    amb += dt;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.life += dt;
      if (q.life >= q.max) { parts.splice(i, 1); continue; }
      q.vy += q.g * dt;
      if (q.drag) { const k = Math.max(0, 1 - q.drag * dt); q.vx *= k; }
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
    const p = g.p, feetX = (p.x + p.w / 2) * TILE, feetY = (p.y + p.h) * TILE;
    if (!p.hidden && (g.phase === 'play' || g.phase === 'walk')) {
      const spd = Math.abs(p.vx);
      dustT -= dt;
      if (p.ground && spd > 3 && dustT <= 0) {
        dustT = spd > 7 ? 0.06 : 0.1;
        const skid = (lastIn.left && p.vx > 2) || (lastIn.right && p.vx < -2);
        puff(feetX - p.face * 5, feetY, skid ? 3 : 1, theme.dust, skid ? 26 : 10, skid ? 14 : 6);
      }
      if (p.star > 0) { starT -= dt; if (starT <= 0) { starT = 0.04; addP({ x: feetX + rnd(-6, 6), y: feetY - rnd(0, 10), vx: rnd(-8, 8), vy: rnd(-12, 4), max: 0.5, size: 2, col: STAR_COLS[Math.floor(Math.random() * 4)], g: 30, twinkle: true }); } }
    }
    // cosas que pasaron en el mundo (el juego no avisa dónde: se detecta mirando el estado)
    for (const c of g.coins) if (c.got && !seen.has(c)) { seen.add(c); sparkle(c.x * TILE, c.y * TILE + 2, 8); }
    for (const q of g.pops) if (!seen.has(q)) { seen.add(q); sparkle(q.x * TILE, (q.y - 0.4) * TILE, 6); }
    for (const b of g.bumps) if (!seen.has(b)) {
      seen.add(b);
      const bx = (b.x + 0.5) * TILE, by = b.y * TILE + 14;
      if (b.tile === T.BRICK) chips(bx, by, theme.brickCol, 5);
      puff(bx, by, 3, '#ffffff66', 14, 5);
    }
    for (const e of g.enemies) if (!e.alive && !seen.has(e)) {
      seen.add(e);
      const ex = e.x * TILE, ey = e.y * TILE - 3;
      if (e.squash > 0) { puff(ex, ey + 2, 6, theme.dust, 28, 12); sparkle(ex, ey - 4, 5, ['#ffffff', '#ffd23f'], 50); }
      else sparkle(ex, ey - 4, 8, ['#ffffff', '#ffd23f', '#ff9a4d'], 60);
    }
  }
  const STAR_COLS = ['#ffd23f', '#ff6f9c', '#4dd0ff', '#7bd88f'];
  function onEvent(name) {
    const p = g.p, fx = (p.x + p.w / 2) * TILE, fy = (p.y + p.h) * TILE;
    if (name === 'land') puff(fx, fy, 5, theme.dust, 26, 9);
    else if (name === 'jump') puff(fx, fy, 3, theme.dust, 14, 6);
    else if (name === 'power') sparkle(fx, fy - 6, 26, STAR_COLS, 90);
    else if (name === 'flag') for (let i = 0; i < 26; i++) addP({ x: level.pole.cx * TILE + rnd(-8, 8), y: level.pole.top * TILE + 4, vx: rnd(-60, 60), vy: -rnd(20, 80), max: rnd(1.2, 2), size: 2, col: ['#ff0068', '#ffd23f', '#ffffff', '#4dd0ff'][i % 4], g: 90, drag: 1 });
    else if (name === 'win') for (let i = 0; i < 30; i++) addP({ x: level.door * TILE + rnd(-30, 30), y: (FLOOR - 4) * TILE, vx: rnd(-50, 50), vy: -rnd(30, 100), max: rnd(1, 1.8), size: 2, col: ['#ff0068', '#ffd23f', '#ffffff', '#7bd88f'][i % 4], g: 100, drag: 1 });
    else if (name === 'die' || name === 'fell') sparkle(fx, fy - 6, 10, ['#ffffff', '#ffd23f'], 50);
    else if (name === 'sprout') sparkle((g.items[g.items.length - 1]?.x ?? p.x) * TILE + 6, ((g.items[g.items.length - 1]?.y ?? p.y)) * TILE, 8);
  }

  // ---------- dibujo de escenas ----------
  const wrapX = (v, P) => ((v % P) + P) % P;
  function tileLayer(img, factor, y, cam) {
    const P = img.width, off = -wrapX(cam * factor, P);
    for (let x = off; x < VW; x += P) ctx.drawImage(img, Math.round(x), Math.round(y));
  }
  const rect = (col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  function shadow(cx, groundY, w, a) {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.fillRect(Math.round(cx - w / 2 + 1), groundY, w - 2, 1);
    ctx.fillRect(Math.round(cx - w / 2), groundY + 1, w, 1);
    ctx.fillRect(Math.round(cx - w / 2 + 1), groundY + 2, w - 2, 1);
  }
  // primer casillero sólido hacia abajo desde los pies: devuelve el y (en píxeles) o -1
  function groundBelow(cxTiles, feetTiles) {
    const tx = Math.floor(cxTiles);
    for (let ty = Math.max(0, Math.floor(feetTiles - 0.05)); ty < H; ty++) if (tileAt(g, tx, ty) !== T.AIR) return ty * TILE;
    return -1;
  }
  function drawEntity(img, x, yFeet, flipY = false) {
    ctx.save();
    if (flipY) { ctx.translate(0, yFeet * 2 - img.height); ctx.scale(1, -1); }
    ctx.drawImage(img, Math.round(x), Math.round(yFeet - img.height));
    ctx.restore();
  }

  function drawSkyStuff(cam, Y0) {
    const T0 = amb;
    if (theme.sun) { // sol bajo, con halo en anillos
      const sx = VW * 0.3, sy = Y0 + VH * 0.68;
      for (const [r, a] of [[78, 0.06], [62, 0.07], [48, 0.09]]) { ctx.fillStyle = `rgba(255,225,150,${a})`; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff1b8'; ctx.beginPath(); ctx.arc(sx - 2, sy - 2, 21, 0, Math.PI * 2); ctx.fill();
    }
    if (theme.daySun) {
      const sx = VW * 0.8, sy = Y0 + 34;
      for (const [r, a] of [[30, 0.08], [22, 0.1]]) { ctx.fillStyle = `rgba(255,250,200,${a})`; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fff4a8'; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx - 1, sy - 1, 8, 0, Math.PI * 2); ctx.fill();
    }
    if (theme.stars) {
      for (let i = 0; i < 80; i++) {
        const z = 1 + (i % 3);
        const sx = ((i * 97 + (i % 7) * 31) % (VW + 40)) - cam * 0.03 * z;
        const x = wrapX(sx, VW), y = Y0 + 4 + ((i * 53) % Math.floor(VH * 0.62));
        const tw = Math.sin(T0 * (1.5 + (i % 5) * 0.4) + i) > 0.55;
        const big = i % 9 === 0;
        ctx.fillStyle = tw ? '#ffffff55' : (i % 4 === 0 ? '#cfe0ff' : '#ffffff');
        ctx.fillRect(Math.round(x), Math.round(y), big ? 2 : 1, big ? 2 : 1);
        if (big && !tw) { ctx.fillStyle = '#ffffff66'; ctx.fillRect(Math.round(x) - 1, Math.round(y) , 4, 1); ctx.fillRect(Math.round(x), Math.round(y) - 1, 2, 4); }
      }
      const mx = VW * 0.82, my = Y0 + 40;
      for (const [r, a] of [[30, 0.05], [24, 0.07], [19, 0.09]]) { ctx.fillStyle = `rgba(220,230,255,${a})`; ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(mx, my, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e4d9a4'; for (const [dx, dy, r] of [[-5, -3, 3], [4, 3, 4], [-2, 7, 2], [6, -6, 2]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fffdf0'; ctx.fillRect(Math.round(mx - 9), Math.round(my - 9), 3, 2);
      // estrella fugaz
      const ph = T0 % 9;
      if (ph < 0.8) {
        const k = ph / 0.8, sx0 = VW * 0.15 + ((Math.floor(T0 / 9) * 131) % (VW * 0.5)), sy0 = Y0 + 12;
        for (let i = 0; i < 9; i++) { const kk = Math.max(0, k - i * 0.025); ctx.fillStyle = `rgba(255,255,255,${(1 - i / 9) * 0.9})`; ctx.fillRect(Math.round(sx0 + kk * 120), Math.round(sy0 + kk * 50), 2, 1); }
      }
    }
    // pájaros lejanos
    if (theme.birds) {
      for (let i = 0; i < 4; i++) {
        const x = wrapX(i * 140 + T0 * (12 + i * 3) - cam * 0.12, VW + 80) - 40, y = Y0 + 34 + i * 17 + Math.sin(T0 * 1.2 + i) * 4;
        const up = Math.floor(T0 * 6 + i) % 2;
        ctx.fillStyle = theme.birds;
        if (up) { ctx.fillRect(Math.round(x) - 3, Math.round(y) - 2, 2, 1); ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 1); ctx.fillRect(Math.round(x) + 1, Math.round(y) - 2, 2, 1); }
        else { ctx.fillRect(Math.round(x) - 3, Math.round(y), 2, 1); ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 1); ctx.fillRect(Math.round(x) + 1, Math.round(y), 2, 1); }
      }
    }
  }

  function drawFlag(px, fy) {
    ctx.fillStyle = '#ff0068';
    const len = 15;
    for (let c = 0; c < len; c++) {
      const hh = Math.max(2, Math.round(11 * (1 - (c / len) * 0.4)));
      const dy = Math.round(Math.sin(amb * 4 - c * 0.45) * c * 0.07);
      const x = px - 1 - c;
      ctx.fillStyle = '#ff0068'; ctx.fillRect(x, fy + dy, 1, hh);
      ctx.fillStyle = '#b8004a'; ctx.fillRect(x, fy + dy + hh - 3, 1, 3);
      ctx.fillStyle = '#ff6fa6'; ctx.fillRect(x, fy + dy, 1, 1);
      if (c >= 4 && c <= 9) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, fy + dy + 4, 1, 3); }
      if (c === 4 || c === 9) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, fy + dy + 3, 1, 5); }
    }
  }

  function draw() {
    const cam = Math.round(g.camX * TILE);
    ctx.save();
    ctx.translate(0, -TOP * TILE);
    const Y0 = TOP * TILE, floorY = FLOOR * TILE;
    // cielo
    ctx.fillStyle = ctx.createPattern(art.sky, 'repeat');
    ctx.fillRect(0, Y0, VW, VH);
    drawSkyStuff(cam, Y0);
    // montañas lejanas, nubes, cerros, árboles y arbustos: cada capa se mueve a su ritmo
    tileLayer(art.layers.mtn, 0.12, floorY - art.layers.mtn.height, cam);
    for (let i = 0; i < 10; i++) {
      const cl = art.clouds[i % 4], P = VW + 200;
      const x = wrapX(i * 170 + (i % 3) * 53 - cam * (0.2 + (i % 3) * 0.04) + amb * (2 + (i % 4)), P) - 100;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(cl, Math.round(x), Math.round(Y0 + 8 + ((i * 41) % 56)));
    }
    ctx.globalAlpha = 1;
    tileLayer(art.layers.hills, 0.3, floorY - art.layers.hills.height, cam);
    tileLayer(art.layers.trees, 0.55, floorY - art.layers.trees.height, cam);
    // bruma sobre el horizonte
    ctx.drawImage(fog, 0, 0, 4, 64, 0, floorY - 60, VW, 62);
    tileLayer(art.layers.bushes, 0.8, floorY - art.layers.bushes.height, cam);
    // bajo el piso (los pozos): oscuridad
    const ab = ctx.createLinearGradient(0, floorY, 0, H * TILE);
    ab.addColorStop(0, theme.abyss[0]); ab.addColorStop(1, theme.abyss[1]);
    ctx.fillStyle = ab; ctx.fillRect(0, floorY, VW, H * TILE - floorY);
    // luciérnagas y mariposas (detrás del juego)
    if (theme.flies) {
      for (let i = 0; i < 26; i++) {
        const x = wrapX(i * 83 - cam * 0.9 + Math.sin(amb * 0.7 + i) * 14, VW + 40) - 20;
        const y = Y0 + 70 + ((i * 47) % 110) + Math.sin(amb * 1.1 + i * 2) * 8;
        const b = 0.5 + 0.5 * Math.sin(amb * 2.4 + i * 1.9);
        if (b < 0.25) continue;
        ctx.globalAlpha = b * 0.7; ctx.drawImage(art.glowSm, Math.round(x) - 5, Math.round(y) - 5);
        ctx.globalAlpha = 1; rect(b > 0.7 ? '#f4ffb0' : '#d8ff6a', x, y, 2, 2);
      }
    }
    if (theme.butterflies) {
      for (let i = 0; i < 5; i++) {
        const x = wrapX(i * 190 + 60 - cam * 0.95 + Math.sin(amb * 0.8 + i) * 22, VW + 40) - 20;
        const y = floorY - 24 - ((i * 29) % 40) + Math.sin(amb * 1.6 + i * 3) * 9;
        const open = Math.floor(amb * 7 + i) % 2;
        const col = ['#ffb3d9', '#ffe066', '#b3d9ff', '#ffffff', '#ffb3d9'][i];
        rect(col, x - (open ? 2 : 1), y - (open ? 1 : 0), open ? 2 : 1, open ? 2 : 2); rect(col, x + 1, y - (open ? 1 : 0), open ? 2 : 1, open ? 2 : 2); rect('#3a2a2a', x, y, 1, 2);
      }
    }

    // lo que sale de los bloques se dibuja ANTES de los casilleros: así sale desde atrás del bloque
    for (const p of g.pops) {
      const k = p.t / 0.7;
      const y = (p.y - 0.5 - Math.sin(Math.min(1, k * 1.4) * Math.PI) * 3) * TILE;
      ctx.drawImage(actors.bone, Math.round(p.x * TILE - 5 - cam), Math.round(y));
    }
    // estrella
    for (const it of g.items) {
      const img = actors.star[Math.floor(g.t * 8) % 2];
      if (theme.night) { ctx.globalAlpha = 0.8; ctx.drawImage(art.glowBig, Math.round((it.x + 0.4) * TILE - 20 - cam), Math.round((it.y + 0.4) * TILE - 20)); ctx.globalAlpha = 1; }
      drawEntity(img, it.x * TILE - 3 - cam, (it.y + it.h) * TILE + 2);
    }
    // adornos sobre el pasto (detrás de los casilleros)
    const x0 = Math.max(0, Math.floor(g.camX) - 1), x1 = Math.min(g.W - 1, Math.ceil(g.camX + g.viewW) + 1);
    for (let tx = x0; tx <= x1; tx++) {
      const ty = FLOOR;
      if (g.tiles[ty * g.W + tx] !== T.GROUND || g.tiles[(ty - 1) * g.W + tx] !== T.AIR) continue;
      const h1 = hash2(tx, 77);
      if (h1 > 0.62) continue;
      const img = art.decor[Math.floor(hash2(tx, 31) * art.decor.length)];
      const dx = Math.floor(hash2(tx, 5) * (TILE - img.width));
      ctx.drawImage(img, tx * TILE - cam + dx, ty * TILE - img.height + 1);
    }
    // casilleros
    for (let ty = 0; ty < H; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const v = g.tiles[ty * g.W + tx];
        if (!v) continue;
        const above = ty > 0 ? g.tiles[(ty - 1) * g.W + tx] : 0;
        const key = tileKey(v, g.t, above, tx, ty);
        let off = 0;
        for (const b of g.bumps) if (b.x === tx && b.y === ty) off = -Math.round(Math.sin((b.t / 0.22) * Math.PI) * 6);
        ctx.drawImage(art.tiles[key], tx * TILE - cam, ty * TILE + off);
        if (theme.snowCap && wantsCap(v, above)) ctx.drawImage(art.tiles.cap, tx * TILE - cam, ty * TILE + off - 3);
      }
    }

    // mástil, bandera y castillo
    {
      const pl = level.pole;
      const px = Math.round(pl.cx * TILE) - 1 - cam;
      const castleX = Math.round((level.door - 2.5) * TILE) - cam, castleY = floorY - CASTLE_H;
      ctx.drawImage(art.castle, castleX, castleY);
      drawPennant(ctx, castleX + 11, castleY + 4, 11, 6, amb, '#ff0068', '#b8004a');
      drawPennant(ctx, castleX + 71, castleY + 4, 11, 6, amb + 1, '#ff0068', '#b8004a');
      const h = (pl.base - pl.top) * TILE;
      ctx.fillStyle = '#8896aa'; ctx.fillRect(px, pl.top * TILE, 3, h);
      ctx.fillStyle = '#e7eef7'; ctx.fillRect(px, pl.top * TILE, 2, h);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px, pl.top * TILE, 1, h);
      ctx.fillStyle = '#6a788c'; ctx.fillRect(px + 2, pl.top * TILE, 1, h);
      ctx.fillStyle = '#b8860b'; ctx.fillRect(px - 2, pl.top * TILE - 5, 7, 7);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(px - 2, pl.top * TILE - 5, 6, 6);
      ctx.fillStyle = '#fff3a0'; ctx.fillRect(px - 1, pl.top * TILE - 4, 3, 2); ctx.fillStyle = '#fff'; ctx.fillRect(px - 1, pl.top * TILE - 4, 1, 1);
      drawFlag(px, Math.round(g.flag.y * TILE));
    }

    // sombras (sobre los casilleros, bajo los personajes)
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const gy = groundBelow(e.x, e.y);
      if (gy >= 0) shadow(e.x * TILE - cam, gy, e.kind === 'cat' ? 12 : 12, 0.3);
    }
    const p = g.p;
    if (!p.hidden && g.phase !== 'dying') {
      const gy = groundBelow(p.x + p.w / 2, p.y + p.h);
      if (gy >= 0) { const hgt = Math.max(0, gy - (p.y + p.h) * TILE); shadow((p.x + p.w / 2) * TILE - cam, gy, Math.max(6, 12 - Math.floor(hgt / 14) * 2), Math.max(0.1, 0.32 - hgt / 400)); }
    }

    // huesos sueltos (flotan, brillan)
    for (const c of g.coins) {
      if (c.got) continue;
      const bob = Math.round(Math.sin(g.t * 5 + c.x) * 1.5);
      const bx = Math.round(c.x * TILE - 5 - cam), by = Math.round(c.y * TILE - 2 + bob);
      if (theme.night) { ctx.globalAlpha = 0.6; ctx.drawImage(art.glow, bx - 7, by - 10); ctx.globalAlpha = 1; }
      ctx.drawImage(actors.bone, bx, by);
      const sp = (g.t * 1.5 + c.x * 0.37) % 2;
      if (sp < 0.2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx + 1 + Math.floor(sp * 25), by - 1, 1, 1); ctx.fillRect(bx + 1 + Math.floor(sp * 25) - 1, by, 3, 1); ctx.fillRect(bx + 1 + Math.floor(sp * 25), by + 1, 1, 1); }
    }
    // enemigos
    for (const e of g.enemies) {
      const left = e.vx <= 0 ? 0 : 1;
      const step = Math.floor(g.t * 6 + e.x) % 2;
      let img;
      if (e.kind === 'cat') img = e.squash > 0 ? actors.catSquash[left] : (step ? actors.catA : actors.catB)[left];
      else img = (step ? actors.hogA : actors.hogB)[left];
      drawEntity(img, e.x * TILE - img.width / 2 - cam, e.y * TILE + 1, !!e.flip);
    }
    // doggy
    if (!p.hidden) {
      const dead = g.phase === 'dying';
      const variant = p.star > 0 ? 'star' + (Math.floor(g.t * 14) % 4) : 'normal';
      let frame = 'idle', moving = false;
      if (!p.ground && g.phase !== 'slide') frame = 'jump';
      else if (g.phase === 'slide') frame = 'jump';
      else if (Math.abs(p.vx) > 0.4 || g.phase === 'walk') { frame = 'run' + (Math.floor(p.anim * 0.75) % 4); moving = true; }
      if (dead) frame = 'jump';
      const blink = (amb % 3.4) < 0.13;
      const tail = frame === 'idle' ? 1 + (Math.floor(amb * 3.5) % 2) : (moving ? 1 : 0);
      const ears = frame === 'idle' ? 0 : (frame === 'jump' && p.vy > 0 ? 1 : (moving && Math.abs(p.vx) > 2 ? 1 : 0));
      const img = dogs(variant, frame, p.face >= 0 ? 0 : 1, ears, blink || dead, tail);
      const flicker = p.star > 0 && p.star < 2 && Math.floor(g.t * 10) % 2 === 0;
      if (!flicker) {
        const bx = Math.round((p.x + p.w / 2) * TILE - 8 - cam), by = Math.round((p.y + p.h) * TILE + 1);
        if (p.star > 0) { ctx.globalAlpha = 0.7; ctx.drawImage(art.glow, bx + 8 - 12, by - 6 - 12); ctx.globalAlpha = 1; }
        ctx.save();
        if (dead) ctx.translate(0, (by - img.height) * 2 + img.height), ctx.scale(1, -1);
        ctx.drawImage(img, bx, by - img.height);
        ctx.restore();
      }
    }

    // partículas
    for (const q of parts) {
      const k = q.life / q.max;
      if (q.twinkle && Math.floor(q.life * 30) % 3 === 0) continue;
      ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
      const s = q.shrink ? Math.max(1, Math.round(q.size * (1 - k * 0.6))) : q.size;
      ctx.fillStyle = q.col; ctx.fillRect(Math.round(q.x - cam - s / 2), Math.round(q.y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
    // puntos flotantes (+300 ×2, 1UP...)
    ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center';
    for (const f of g.floats) {
      const k = f.t, x = Math.round(f.x * TILE - cam), y = Math.round(f.y * TILE - k * 18);
      ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      ctx.fillStyle = '#000000'; ctx.fillText(f.text, x + 1, y + 1);
      ctx.fillStyle = f.col; ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';

    // nieve que cae (en dos planos: la de adelante es más grande y rápida)
    if (theme.snowfall) {
      for (const f of snowFlakes) {
        const x = wrapX(f.x - cam * 0.5 * f.z + Math.sin(amb * 0.9 + f.ph) * 6 - amb * 9 * f.z, VW);
        const y = Y0 + wrapX(f.y + amb * (16 + 34 * f.z), VH);
        const big = f.z > 0.85;
        ctx.fillStyle = f.z > 0.6 ? '#ffffff' : '#ffffffaa';
        const s = big ? 2 : 1;
        ctx.fillRect(Math.round(x), Math.round(y), s, s);
        if (big) { ctx.fillStyle = '#ffffff88'; ctx.fillRect(Math.round(x) - 1, Math.round(y), 4, 1); ctx.fillRect(Math.round(x), Math.round(y) - 1, 2, 4); }
      }
    }
    // pelusas flotando (día y atardecer)
    if (theme.motes) {
      for (let i = 0; i < 16; i++) {
        const x = wrapX(i * 71 - cam * 0.7 + amb * 6 + Math.sin(amb + i) * 8, VW), y = Y0 + 60 + ((i * 43) % 120) + Math.sin(amb * 0.8 + i * 2) * 6;
        ctx.fillStyle = theme.motes; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
    ctx.restore();
    // viñeta suave y destello al agarrar la estrella
    ctx.drawImage(vignette, 0, 0);
    // racha de huesos: el multiplicador y lo que falta para que se corte
    if (g.streakT > 0 && g.phase === 'play' && streakMult(g.streak) > 1) {
      const m = streakMult(g.streak), bw = 30;
      ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = '#000000'; ctx.fillText(`×${m}`, VW / 2 + 1, 25);
      ctx.fillStyle = m >= 5 ? '#ffd23f' : '#ff9ad0'; ctx.fillText(`×${m}`, VW / 2, 24);
      ctx.fillStyle = '#00000088'; ctx.fillRect(Math.round(VW / 2 - bw / 2), 29, bw, 3);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(VW / 2 - bw / 2), 29, Math.round((bw * g.streakT) / STREAK_WINDOW), 3);
      ctx.textAlign = 'left';
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.5})`; ctx.fillRect(0, 0, VW, VH); }
  }

  // ---------- HUD y mensajes ----------
  let lastHud = '';
  function updateHud() {
    const secs = Math.ceil(g.time);
    const sig = `${perfect}|${bestCombo}|${started}|${levelIdx}|${introT > 0}|${g.phase}|${g.score}|${g.bones}|${g.lives}|${secs}|${best}|${newRecord}|${finished}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = pad(g.score, 6);
    $('[data-best]').textContent = best ? `🏆 Mejor ${pad(best, 6)}` : 'puntos';
    $('[data-level]').textContent = `🏁 Nivel ${levelIdx + 1}`;
    $('[data-bones]').textContent = `🦴 ×${pad(g.bones, 2)}`;
    $('[data-lives]').textContent = `🐶 ×${Math.max(0, g.lives)}`;
    $('[data-time]').textContent = `⏱ ${secs}`;
    let msg = '';
    if (!started) msg = `<h1>Super Doggy</h1><p>Corré y saltá hasta la bandera. Pisá a los gatos, esquivá a los erizos y juntá huesos.</p><p class="dim">Pegale con la cabeza a los bloques ? · ¡cuidado con los pozos!</p><p class="dim">Apretá una tecla para empezar</p>`;
    else if (g.phase === 'dying' && g.lives > 0) msg = `<h1>¡Ay!</h1><p>Te quedan ${g.lives} ${g.lives === 1 ? 'vida' : 'vidas'}</p>`;
    else if (g.phase === 'over') msg = `<h1>Fin del juego</h1><p>${pad(g.score, 6)} puntos</p>`;
    else if (g.phase === 'castle' || g.phase === 'win') {
      const extra = (perfect ? `<p class="dim"><span>🦴 ¡Todos los huesos!</span> <span>+${PERFECT_BONUS}</span></p>` : '')
        + (g.bestCombo > 1 ? `<p class="dim"><span>${newCombo ? '🔥 ¡Nueva cadena récord!' : '🔥 Cadena de pisotones'}</span> <span>×${g.bestCombo}</span></p>` : '');
      if (levelIdx < LEVEL_COUNT - 1) msg = `<h1>¡Nivel ${levelIdx + 1} completo!</h1><p>${pad(g.score, 6)} puntos · 🦴 ${g.bones}</p><p class="dim">${LEVELS[levelIdx + 1].name}</p>${extra}`;
      else msg = `<h1>${newRecord && best ? '¡Nuevo récord!' : '¡Terminaste todos los niveles!'}</h1><p>${pad(g.score, 6)} puntos · 🦴 ${g.bones}${best ? ` · mejor ${pad(best, 6)}` : ''}</p>${extra}`;
    } else if (introT > 0 && g.phase === 'play') msg = `<h1>Nivel ${levelIdx + 1}</h1><p>${level.name}</p>`;
    $('[data-msg]').innerHTML = msg;
  }

  // ---------- bucle ----------
  let prev = performance.now(), overTimer = 0, overSaved = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (started) {
      acc += dt;
      while (acc >= STEP) {
        stepGame(g, readInput(), STEP);
        jumpTap = false;
        acc -= STEP;
        handleEvents();
      }
    }
    flash = Math.max(0, flash - dt * 2.5);
    lastIn = { left: down(LEFT, 'left'), right: down(RIGHT, 'right') };
    fxUpdate(dt);
    if (started && introT > 0 && g.phase === 'play') { introT -= dt; if (introT <= 0) lastHud = ''; }
    if (finished) {
      doneTimer -= dt;
      if (doneTimer <= 0.8) curtain.close();
      if (doneTimer <= 0) { if (levelIdx < LEVEL_COUNT - 1) nextLevel(); else leave(); }
    }
    if (g.phase === 'over') { if (!overSaved) { overSaved = true; if (g.score > best) { best = g.score; saveBest(BEST_KEY, best); } } overTimer += dt; if (overTimer > 3.0) curtain.close(); if (overTimer > 3.8) leave(); }
    draw();
    updateHud();
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__super = { g, level, nextLevel, tileAt, begin, CFG, get started() { return started; } };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      canvas.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
