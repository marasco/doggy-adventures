import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { buildLevel, createGame, stepGame, CFG, TILE, H, FLOOR, tileAt } from './level.js';
import { makeDog, makeActors, makeTiles, tileKey } from './sprites.js';

const BEST_KEY = 'doggy-adventures:super:best';
const TOP = 2; // las 2 filas de arriba son solo cielo: no se muestran, así doggy se ve más grande
const VH = (H - TOP) * TILE; // alto interno en píxeles: siempre 13 casilleros
const STEP = 1 / 120;
const END_DELAY = 3.6;
const pad = (n, k) => String(Math.max(0, Math.floor(n))).padStart(k, '0');

export function start(container, { exit }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas pixel-canvas';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const audio = createAudio('super');
  const level = buildLevel();
  const g = createGame(level);
  const dogs = makeDog();
  const actors = makeActors();
  const tiles = makeTiles();
  const totalBones = level.coins.length + [...level.contents.values()].filter((v) => v === 'coin').length;

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>000000</span><small data-best></small></div>
      <div class="hud-stats">
        <span data-bones>🦴 ×00</span><span data-lives>🐶 ×3</span><span data-time>⏱ 250</span>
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
  function begin() { if (started) return; started = true; audio.unlock(); audio.startMusic(); }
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
  const SFX = { jump: 'jump', land: null, bone: 'bone', coin: 'coin', bump: 'hover', thud: 'click', stomp: 'meow', kick: 'meow', die: 'yelp', fell: 'fall', sprout: 'gatito', power: 'record', flag: 'win', hop: 'jump', checkpoint: 'gatito', tick: 'click', timeup: 'yelp' };
  function handleEvents() {
    for (const ev of g.events) {
      if (SFX[ev.name]) audio.play(SFX[ev.name]);
      if (ev.name === 'win') finish();
      if (ev.name === 'power') flash = 1;
    }
    g.events.length = 0;
  }
  function finish() {
    if (finished) return;
    finished = true;
    doneTimer = END_DELAY;
    newRecord = g.score > best;
    if (newRecord) { best = g.score; saveBest(BEST_KEY, best); }
    store.addCoins(10 + Math.min(g.bones, totalBones));
    audio.play('record');
  }

  // ---------- dibujo ----------
  let VW = 427;
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    VW = Math.max(VH, Math.min(32 * TILE, Math.ceil((w / h) * VH)));
    canvas.width = VW; canvas.height = VH;
    g.viewW = VW / TILE;
    ctx.imageSmoothingEnabled = false;
  }
  resize();
  window.addEventListener('resize', resize);

  // nubes, cerros y arbustos son pura decoración, con parallax
  const cloud = (x, y, s) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 4 * s, y, 12 * s, 4 * s); ctx.fillRect(x, y + 4 * s, 28 * s, 6 * s); ctx.fillRect(x + 8 * s, y - 3 * s, 8 * s, 4 * s);
    ctx.fillStyle = '#d6ecff'; ctx.fillRect(x, y + 8 * s, 28 * s, 2 * s);
  };
  function hill(x, h, w, c1, c2) {
    const top = FLOOR * TILE - h;
    for (let r = 0; r < h; r += 4) {
      const inset = Math.round((r / h) * 0 + Math.sqrt(Math.max(0, 1 - ((h - r) / h) ** 2)) * 0);
      const half = (w / 2) * Math.sqrt(Math.max(0, 1 - ((h - r - 2) / h) ** 2));
      ctx.fillStyle = r < 4 ? c2 : c1;
      ctx.fillRect(Math.round(x - half) + inset, top + r, Math.round(half * 2), 4);
    }
    ctx.fillStyle = c2;
    ctx.fillRect(Math.round(x - 8), top + 10, 4, 4); ctx.fillRect(Math.round(x + 6), top + 18, 4, 4);
  }
  function bush(x, n) {
    const y = FLOOR * TILE;
    for (let i = 0; i < n; i++) {
      const bx = x + i * 14;
      ctx.fillStyle = '#2b8438'; ctx.fillRect(bx, y - 12, 16, 12); ctx.fillRect(bx + 3, y - 15, 10, 4);
      ctx.fillStyle = '#4fc15c'; ctx.fillRect(bx + 2, y - 11, 5, 3);
    }
  }
  const gridPat = (() => {
    const c = document.createElement('canvas'); c.width = TILE; c.height = TILE;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff1f'; x.fillRect(0, 0, TILE, 1); x.fillRect(0, 0, 1, TILE);
    return c;
  })();

  function drawEntity(img, x, yFeet, flipY = false) {
    ctx.save();
    if (flipY) { ctx.translate(0, yFeet * 2 - img.height); ctx.scale(1, -1); }
    ctx.drawImage(img, Math.round(x), Math.round(yFeet - img.height));
    ctx.restore();
  }

  function draw() {
    const cam = Math.round(g.camX * TILE);
    ctx.save();
    ctx.translate(0, -TOP * TILE);
    const Y0 = TOP * TILE;
    // cielo en franjas, con cuadrícula fina
    ctx.fillStyle = '#5fb8f5'; ctx.fillRect(0, Y0, VW, VH);
    ctx.fillStyle = '#74c4fa'; ctx.fillRect(0, Y0 + VH * 0.45, VW, VH);
    ctx.fillStyle = '#8fd0ff'; ctx.fillRect(0, Y0 + VH * 0.72, VW, VH);
    for (let x = -(cam % TILE); x < VW; x += TILE) { ctx.fillStyle = '#ffffff12'; ctx.fillRect(x, Y0, 1, VH); }
    for (let y = Y0; y < Y0 + VH; y += TILE) { ctx.fillStyle = '#ffffff12'; ctx.fillRect(0, y, VW, 1); }
    // nubes (parallax lento)
    for (let i = 0; i < 14; i++) {
      const px = i * 150 + (i % 3) * 40 - cam * 0.25;
      const x = ((px % (VW + 160)) + (VW + 160)) % (VW + 160) - 80;
      cloud(Math.round(x), 50 + (i * 37) % 60, 1 + (i % 2) * 0.5);
    }
    // cerros y arbustos (parallax medio)
    for (let i = 0; i < 9; i++) {
      const x = i * 260 + 120 - cam * 0.5;
      const wrapped = ((x % (VW + 360)) + (VW + 360)) % (VW + 360) - 180;
      hill(wrapped, 44 + (i % 2) * 28, 120 + (i % 3) * 40, '#49b85a', '#2f9444');
    }
    for (let i = 0; i < 16; i++) {
      const x = i * 210 + 70 - cam * 0.8;
      const wrapped = ((x % (VW + 300)) + (VW + 300)) % (VW + 300) - 150;
      bush(wrapped, 2 + (i % 2));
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
      drawEntity(img, it.x * TILE - 3 - cam, (it.y + it.h) * TILE + 2);
    }
    // casilleros
    const x0 = Math.max(0, Math.floor(g.camX) - 1), x1 = Math.min(g.W - 1, Math.ceil(g.camX + g.viewW) + 1);
    for (let ty = 0; ty < H; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const v = g.tiles[ty * g.W + tx];
        if (!v) continue;
        const key = tileKey(v, g.t, ty > 0 ? g.tiles[(ty - 1) * g.W + tx] : 0);
        let off = 0;
        for (const b of g.bumps) if (b.x === tx && b.y === ty) off = -Math.round(Math.sin((b.t / 0.22) * Math.PI) * 6);
        ctx.drawImage(tiles[key], tx * TILE - cam, ty * TILE + off);
      }
    }

    // mástil, bandera y castillo
    {
      const pl = level.pole;
      const px = Math.round(pl.cx * TILE) - 1 - cam;
      ctx.fillStyle = '#e7eef7'; ctx.fillRect(px, pl.top * TILE, 3, (pl.base - pl.top) * TILE);
      ctx.fillStyle = '#9aa7b8'; ctx.fillRect(px + 2, pl.top * TILE, 1, (pl.base - pl.top) * TILE);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(px - 2, pl.top * TILE - 5, 7, 7); ctx.fillStyle = '#fff3a0'; ctx.fillRect(px - 1, pl.top * TILE - 4, 3, 3);
      const fy = Math.round(g.flag.y * TILE);
      ctx.fillStyle = '#ff0068';
      for (let r = 0; r < 10; r++) ctx.fillRect(px - 2 - (r < 5 ? 14 - r * 2 : 14 - (9 - r) * 2) + 2, fy + r, r < 5 ? 14 - r * 2 : 14 - (9 - r) * 2, 1);
      ctx.fillStyle = '#fff'; ctx.fillRect(px - 12, fy + 3, 6, 2); ctx.fillRect(px - 13, fy + 2, 2, 4); ctx.fillRect(px - 7, fy + 2, 2, 4);
      // castillo
      const cx = Math.round((level.door - 2.5) * TILE) - cam, cy = FLOOR * TILE;
      ctx.fillStyle = '#b8552a'; ctx.fillRect(cx, cy - 56, 80, 56);
      ctx.fillStyle = '#6e2c10';
      for (let y = 0; y < 56; y += 8) ctx.fillRect(cx, cy - 56 + y, 80, 1);
      for (let y = 0; y < 56; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 80; x += 16) ctx.fillRect(cx + x, cy - 56 + y, 1, 8);
      ctx.fillStyle = '#b8552a';
      for (let x = 0; x < 80; x += 16) ctx.fillRect(cx + x, cy - 64, 8, 8);
      ctx.fillStyle = '#6e2c10'; ctx.fillRect(cx + 28, cy - 28, 24, 28); ctx.fillRect(cx + 30, cy - 32, 20, 4);
      ctx.fillStyle = '#2a1408'; ctx.fillRect(cx + 29, cy - 27, 22, 27);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(cx + 10, cy - 44, 8, 10); ctx.fillRect(cx + 62, cy - 44, 8, 10);
    }

    // huesos sueltos (flotan)
    for (const c of g.coins) {
      if (c.got) continue;
      const bob = Math.round(Math.sin(g.t * 5 + c.x) * 1.5);
      ctx.drawImage(actors.bone, Math.round(c.x * TILE - 5 - cam), Math.round(c.y * TILE - 2 + bob));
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
    const p = g.p;
    if (!p.hidden) {
      const dead = g.phase === 'dying';
      const variant = p.star > 0 ? 'star' + (Math.floor(g.t * 14) % 4) : 'normal';
      let frame = 'idle';
      if (!p.ground && g.phase !== 'slide') frame = 'jump';
      else if (g.phase === 'slide') frame = 'jump';
      else if (Math.abs(p.vx) > 0.4 || g.phase === 'walk') frame = Math.floor(p.anim) % 2 ? 'runA' : 'runB';
      if (dead) frame = 'jump';
      const img = dogs[variant][frame][p.face >= 0 ? 0 : 1];
      const blink = p.star > 0 && p.star < 2 && Math.floor(g.t * 10) % 2 === 0;
      if (!blink) {
        ctx.save();
        const bx = Math.round((p.x + p.w / 2) * TILE - 8 - cam), by = Math.round((p.y + p.h) * TILE + 1);
        if (dead) { ctx.translate(0, (by - 12) * 2 + 12); ctx.scale(1, -1); }
        ctx.drawImage(img, bx, by - 12);
        ctx.restore();
      }
    }
    ctx.restore();
    // destello al agarrar la estrella
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.5})`; ctx.fillRect(0, 0, VW, VH); }
  }

  // ---------- HUD y mensajes ----------
  let lastHud = '';
  function updateHud() {
    const secs = Math.ceil(g.time);
    const sig = `${started}|${g.phase}|${g.score}|${g.bones}|${g.lives}|${secs}|${best}|${newRecord}|${finished}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = pad(g.score, 6);
    $('[data-best]').textContent = best ? `🏆 Mejor ${pad(best, 6)}` : 'puntos';
    $('[data-bones]').textContent = `🦴 ×${pad(g.bones, 2)}`;
    $('[data-lives]').textContent = `🐶 ×${Math.max(0, g.lives)}`;
    $('[data-time]').textContent = `⏱ ${secs}`;
    let msg = '';
    if (!started) msg = `<h1>Super Doggy</h1><p>Corré y saltá hasta la bandera. Pisá a los gatos, esquivá a los erizos y juntá huesos.</p><p class="dim">Pegale con la cabeza a los bloques ? · ¡cuidado con los pozos!</p><p class="dim">Apretá una tecla para empezar</p>`;
    else if (g.phase === 'dying' && g.lives > 0) msg = `<h1>¡Ay!</h1><p>Te quedan ${g.lives} ${g.lives === 1 ? 'vida' : 'vidas'}</p>`;
    else if (g.phase === 'over') msg = `<h1>Fin del juego</h1><p>${pad(g.score, 6)} puntos</p>`;
    else if (g.phase === 'castle' || g.phase === 'win') msg = `<h1>${newRecord && best ? '¡Nuevo récord!' : '¡Nivel completo!'}</h1><p>${pad(g.score, 6)} puntos · 🦴 ${g.bones}${best ? ` · mejor ${pad(best, 6)}` : ''}</p>`;
    $('[data-msg]').innerHTML = msg;
  }

  // ---------- bucle ----------
  let prev = performance.now(), overTimer = 0;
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
    if (finished) { doneTimer -= dt; if (doneTimer <= 0.8) curtain.close(); if (doneTimer <= 0) leave(); }
    if (g.phase === 'over') { overTimer += dt; if (overTimer > 3.0) curtain.close(); if (overTimer > 3.8) leave(); }
    draw();
    updateHud();
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__super = { g, level, tileAt, begin, CFG, get started() { return started; } };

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
