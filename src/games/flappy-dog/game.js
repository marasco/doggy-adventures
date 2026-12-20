import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createGame, step, flap, medal, multOf, CFG } from './flappy.js';
import { createArt } from './art.js';
import { dogLook, drawHeadGear, drawBodyGear, shade } from '../../shared/dog2d.js';

const BEST_KEY = 'doggy-adventures:flappy-dog:best';
const STEP = 1 / 120;
const TAU = Math.PI * 2;
const MEDALS = { bronze: ['🥉', 'Medalla de bronce'], silver: ['🥈', 'Medalla de plata'], gold: ['🥇', 'Medalla de oro'], platinum: ['💎', 'Medalla de platino'] };

export function start(container, { exit }) {
  const L = dogLook(); // perro y disfraz de la tienda
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  container.appendChild(canvas);
  const mainCtx = canvas.getContext('2d');
  let ctx = mainCtx; // se cambia un instante para armar las capas
  const audio = createAudio('flappy');

  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div></div>
      <div class="hud-stats"><span data-coins></span><span data-best></span><button class="mute" data-mute title="Sonido (M)">🔊</button></div>
    </div>
    <div class="flap-score" data-score>0</div>
    <div data-badges style="position:absolute;top:96px;left:0;right:0;display:flex;justify-content:center;gap:10px;pointer-events:none;font-weight:800;font-size:15px"></div>
    <div class="hud-center" data-msg></div>
    <div class="touch"><div></div><button data-flap class="jump">ALETEAR</button></div>
    <div class="hud-hint">ESPACIO, ↑ o clic para aletear · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);

  // ---------- estado ----------
  let g = createGame();
  let W = 800, H = 600, dpr = 1, S = 1, VW = 800;
  let t = 0, acc = 0, raf = 0, deadT = 0, started = false, exiting = false;
  let best = loadBest(BEST_KEY), newRecord = false, committed = false;
  let shake = 0, flash = 0, flapT = 0;
  const puffs = [], pops = [];
  let lastHud = '';

  function commit() {
    if (committed) return;
    committed = true;
    if (g.score > best) { best = g.score; saveBest(BEST_KEY, best); newRecord = true; }
  }
  function leave() { if (exiting) return; exiting = true; commit(); exit(); }
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }
  const dogX = () => Math.min(170, VW * 0.28);

  function press() {
    audio.unlock();
    if (!started) { started = true; audio.startMusic(); }
    if (g.state === 'dead') {
      if (deadT > 0.7) { g = createGame(); committed = false; newRecord = false; lastHud = ''; }
      return;
    }
    flap(g);
  }
  const KEYS = ['Space', 'ArrowUp', 'KeyW', 'Enter'];
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (KEYS.includes(e.code)) { e.preventDefault(); if (!e.repeat) press(); }
  }
  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  $('[data-flap]').addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  $('[data-mute]').addEventListener('click', toggleMute);

  // ---------- simulación ----------
  function sim() {
    t += STEP;
    step(g, STEP, dogX());
    const d = g.dog;
    for (const ev of g.events) {
      if (typeof ev === 'object') {
        if (ev.t === 'perfect') {
          const extra = ev.mult - 1;
          if (extra > 0) store.addCoins(extra);
          audio.play(ev.streak % CFG.streakStep === 0 ? 'power' : 'coin');
          pops.push({ x: dogX() + 30, y: d.y - 64, text: ev.mult > 1 ? `✨ x${ev.mult}` : '✨', life: 1, c: '#7dffb0' });
          for (let i = 0; i < 8; i++) puffs.push({ x: dogX() + 20, y: d.y, vx: (Math.random() - 0.3) * 260, vy: (Math.random() - 0.8) * 220, life: 0.5, r: 3 + Math.random() * 3, c: '#7dffb0' });
        } else if (ev.t === 'streakLost') { lastHud = ''; }
        continue;
      }
      if (ev === 'shield') {
        audio.play('power'); pops.push({ x: dogX() + 30, y: d.y - 40, text: '🛡️', life: 1, c: '#7ad7ff' });
      } else if (ev === 'shieldBreak') {
        audio.play('snap'); shake = 0.25; flash = 0.5;
        for (let i = 0; i < 18; i++) puffs.push({ x: dogX() + 10, y: d.y, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420, life: 0.6, r: 3 + Math.random() * 4, c: '#7ad7ff' });
      } else if (ev === 'flap') {
        audio.play('flap'); flapT = 0.35;
        for (let i = 0; i < 3; i++) puffs.push({ x: dogX() - 26, y: d.y + 8 + i * 4, vx: -60 - Math.random() * 40, vy: 30 + Math.random() * 40, life: 0.45, r: 5 + Math.random() * 4 });
      } else if (ev === 'score') {
        audio.play('point'); store.addCoins(1);
        pops.push({ x: dogX() + 30, y: d.y - 40, text: '+1', life: 0.9, c: '#fff' });
        const mm = medal(g.score);
        if (mm && g.score === { bronze: 10, silver: 20, gold: 30, platinum: 40 }[mm]) { // medalla en vivo
          audio.play('cheer'); pops.push({ x: dogX() + 60, y: d.y - 90, text: MEDALS[mm][0], life: 1.6, c: '#fff' });
          for (let i = 0; i < 16; i++) puffs.push({ x: dogX(), y: d.y, vx: (Math.random() - 0.5) * 400, vy: (Math.random() - 0.9) * 300, life: 0.8, r: 3 + Math.random() * 4, c: '#ffd23f' });
        }
      } else if (ev === 'bone') {
        audio.play('bone'); store.addCoins(1);
        pops.push({ x: dogX() + 30, y: d.y - 20, text: '🦴 +1', life: 1, c: '#ffd23f' });
      } else if (ev === 'hit') {
        audio.play('fall'); shake = 0.35; flash = 1; deadT = 0; commit();
        if (newRecord) audio.play('record');
        for (let i = 0; i < 14; i++) puffs.push({ x: dogX(), y: d.y, vx: (Math.random() - 0.5) * 360, vy: (Math.random() - 0.7) * 360, life: 0.7, r: 4 + Math.random() * 5, c: '#ffd23f' });
      }
    }
    g.events.length = 0;
    if (g.state === 'dead') deadT += STEP;
    flapT = Math.max(0, flapT - STEP);
  }

  // ---------- tamaño ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    S = H / CFG.H; VW = W / S;
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------- arte y ciclo de día ----------
  const art = createArt();
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const KF = [ // hora (0–1), cielo arriba / medio / abajo, velo de color [r,g,b,alpha] sobre el paisaje, cuánto de noche es
    [0.0, '#6a9fe0', '#f4bfa0', '#ffe2b8', [255, 170, 140, 0.12], 0.25],
    [0.18, '#4fb3ee', '#b5e4ff', '#ffe8c4', [255, 255, 255, 0], 0],
    [0.42, '#3f86d6', '#f2b27c', '#ffd592', [255, 160, 80, 0.14], 0],
    [0.58, '#34407f', '#a2487a', '#f2905e', [130, 60, 120, 0.3], 0.15],
    [0.74, '#0d1438', '#243474', '#4a4c96', [16, 24, 70, 0.55], 1],
    [0.9, '#1f2a60', '#6a5a9a', '#f0a68a', [150, 110, 170, 0.28], 0.45],
    [1.0, '#6a9fe0', '#f4bfa0', '#ffe2b8', [255, 170, 140, 0.12], 0.25],
  ].map(([h, a, b, c, ov, n]) => ({ h, top: hex(a), mid: hex(b), low: hex(c), ov, night: n }));
  let tod = 0.2, todLock = null;
  function skyAt(h) {
    let i = 0; while (i < KF.length - 2 && h > KF[i + 1].h) i++;
    const a = KF[i], b = KF[i + 1], f = Math.max(0, Math.min(1, (h - a.h) / (b.h - a.h)));
    return { top: mix(a.top, b.top, f), mid: mix(a.mid, b.mid, f), low: mix(a.low, b.low, f), ov: mix(a.ov, b.ov, f), night: a.night + (b.night - a.night) * f };
  }
  const wrap = (x, span) => ((x % span) + span) % span;
  function layer(off, span, draw) { // capa que se repite
    const o = wrap(off, span);
    for (let k = -1; k * span - o < VW + 50; k++) draw(k * span - o);
  }
  const treeList = Array.from({ length: 12 }, (_, i) => ({ x: i * 125 + art.rnd() * 50, k: Math.floor(art.rnd() * 4), s: 0.8 + art.rnd() * 0.55 }));
  const bushList = Array.from({ length: 9 }, (_, i) => ({ x: i * 165 + art.rnd() * 80, s: 0.7 + art.rnd() * 0.5 }));
  const cloudList = Array.from({ length: 9 }, () => ({ x: art.rnd() * 1900, y: 30 + art.rnd() * 210, k: Math.floor(art.rnd() * 3), s: 0.55 + art.rnd() * 0.7 }));
  const birds = Array.from({ length: 6 }, (_, i) => ({ x: i * 46, y: 90 + (i % 3) * 22 + art.rnd() * 14, p: art.rnd() * 6 }));
  const flies = Array.from({ length: 30 }, () => ({ x: art.rnd(), y: 0.45 + art.rnd() * 0.5, p: art.rnd() * 6.3, s: 0.4 + art.rnd() }));
  const wind = Array.from({ length: 14 }, () => ({ x: art.rnd() * 1400, y: art.rnd() * 480, l: 40 + art.rnd() * 70, v: 0.7 + art.rnd() * 0.8 }));
  let sky = skyAt(tod), night = 0;

  function drawSky() {
    const gr = ctx.createLinearGradient(0, -120, 0, CFG.ground);
    gr.addColorStop(0, rgb(sky.top)); gr.addColorStop(0.55, rgb(sky.mid)); gr.addColorStop(1, rgb(sky.low));
    ctx.fillStyle = gr; ctx.fillRect(0, -260, VW, CFG.ground + 260);
    if (sky.night > 0.02) for (const s of art.stars) { ctx.fillStyle = `rgba(255,255,255,${sky.night * (0.45 + 0.5 * Math.sin(t * 2 + s.p))})`; ctx.fillRect(s.x * VW, -100 + s.y * (CFG.ground + 100), s.r, s.r); }
    // sol y luna siguen un arco
    const arc = (u) => [VW * (0.1 + 0.8 * u), 380 - Math.sin(u * Math.PI) * 320];
    if (tod < 0.66) {
      const u = tod / 0.66, [sx, sy] = arc(u), warm = 1 - Math.sin(u * Math.PI), col = mix([255, 244, 176], [255, 140, 70], warm);
      const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 190); sg.addColorStop(0, rgb(col, 0.75)); sg.addColorStop(1, rgb(col, 0));
      ctx.fillStyle = sg; ctx.fillRect(sx - 200, sy - 200, 400, 400);
      ctx.fillStyle = rgb(col); ctx.beginPath(); ctx.arc(sx, sy, 38, 0, TAU); ctx.fill();
    }
    if (tod > 0.55) {
      const u = (tod - 0.55) / 0.45, [mx, my] = arc(u);
      const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 120); mg.addColorStop(0, 'rgba(200,215,255,0.45)'); mg.addColorStop(1, 'rgba(200,215,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - 130, my - 130, 260, 260);
      ctx.fillStyle = '#f4f2e2'; ctx.beginPath(); ctx.arc(mx, my, 28, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d9d6c2'; for (const [dx, dy, r] of [[-9, -6, 6], [8, 5, 5], [-3, 12, 4], [11, -10, 3]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, TAU); ctx.fill(); }
    }
  }
  function haze(y0, a) { const h = ctx.createLinearGradient(0, y0, 0, CFG.ground); h.addColorStop(0, rgb(sky.low, 0)); h.addColorStop(1, rgb(sky.low, a)); ctx.fillStyle = h; ctx.fillRect(0, y0, VW, CFG.ground - y0); }
  function drawFar() {
    const d = g.dist, gy = CFG.ground;
    layer(d * 0.025, 1400, (ox) => ctx.drawImage(art.mtFar.c, ox, gy - 300, 1400, 300)); haze(gy - 260, 0.45);
    layer(d * 0.06, 1400, (ox) => ctx.drawImage(art.mtNear.c, ox, gy - 270, 1400, 300)); haze(gy - 220, 0.4);
    // globo aerostático
    layer(d * 0.015 + t * 6, 2200, (ox) => { const bx = ox + 900, by = 150 + Math.sin(t * 0.7) * 7; ctx.drawImage(art.balloon.c, bx, by, 86, 135); });
    // nubes lejanas y cercanas
    ctx.globalAlpha = 0.85; layer(d * 0.03 + t * 3, 1900, (ox) => { for (const c of cloudList) if (c.k !== 0) ctx.drawImage(art.clouds[c.k].c, ox + c.x, c.y, 230 * c.s * 0.8, 96 * c.s * 0.8); }); ctx.globalAlpha = 1;
    layer(d * 0.07 + t * 7, 1900, (ox) => { for (const c of cloudList) if (c.k === 0) ctx.drawImage(art.clouds[0].c, ox + c.x, c.y + 20, 230 * c.s, 96 * c.s); });
    // pájaros
    ctx.strokeStyle = rgb(mix([40, 52, 80], sky.low, 0.2)); ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const b of birds) { const x = wrap(b.x * 3 + t * 55, VW + 300) - 150, y = b.y + Math.sin(t * 2 + b.p) * 7, a = Math.sin(t * 11 + b.p) * 6; ctx.beginPath(); ctx.moveTo(x - 9, y - 3 + a); ctx.quadraticCurveTo(x - 4, y - 6 + a, x, y); ctx.quadraticCurveTo(x + 4, y - 6 + a, x + 9, y - 3 + a); ctx.stroke(); }
    // ciudad en dos planos
    layer(d * 0.12, 1800, (ox) => ctx.drawImage(art.skyline[0].c, ox, gy - 250, 1800, 300)); haze(gy - 250, 0.35);
    layer(d * 0.2, 1800, (ox) => ctx.drawImage(art.skyline[1].c, ox, gy - 215, 1800, 300));
  }
  function drawNear() {
    const d = g.dist, gy = CFG.ground;
    layer(d * 0.42, 1500, (ox) => { for (const tr of treeList) { const s = art.trees[tr.k], w = s.w * tr.s, h = s.h * tr.s; ctx.drawImage(s.c, ox + tr.x, gy - h + 8, w, h); } });
    layer(d * 0.6, 1500, (ox) => { for (const b of bushList) ctx.drawImage(art.bush.c, ox + b.x, gy - 40 * b.s + 4, 90 * b.s, 50 * b.s); });
    layer(d * 0.85, 160, (ox) => ctx.drawImage(art.fence.c, ox, gy - 58, 160, 64));
  }

  // ---------- pilares ----------
  function wood(x, y, h) {
    for (let yy = y; yy < y + h; yy += 512) { const hh = Math.min(512, y + h - yy); ctx.drawImage(art.wood.c, 0, 0, art.wood.c.width, hh * 2, x, yy, CFG.pipeW, hh); }
  }
  function drawPipe(p) {
    const w = CFG.pipeW, top = p.gapY - p.gap / 2, bot = p.gapY + p.gap / 2, x0 = p.x - w / 2;
    // sombra sobre el fondo (la luz viene de arriba a la izquierda)
    const sh = ctx.createLinearGradient(x0 + w, 0, x0 + w + 30, 0); sh.addColorStop(0, 'rgba(10,20,40,0.22)'); sh.addColorStop(1, 'rgba(10,20,40,0)');
    ctx.fillStyle = sh; ctx.fillRect(x0 + w, -300, 30, top + 300); ctx.fillRect(x0 + w, bot, 30, CFG.ground - bot);
    wood(x0, -300, top - CFG.capH + 302); wood(x0, bot + CFG.capH - 2, CFG.ground - bot - CFG.capH + 2);
    // contacto con las tapas
    const ct = ctx.createLinearGradient(0, top - CFG.capH - 18, 0, top - CFG.capH); ct.addColorStop(0, 'rgba(0,0,0,0)'); ct.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = ct; ctx.fillRect(x0, top - CFG.capH - 18, w, 18);
    const cb = ctx.createLinearGradient(0, bot + CFG.capH, 0, bot + CFG.capH + 18); cb.addColorStop(0, 'rgba(0,0,0,0.3)'); cb.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = cb; ctx.fillRect(x0, bot + CFG.capH, w, 18);
    ctx.drawImage(art.cap.c, p.x - 52, top - CFG.capH, 104, 34);
    ctx.save(); ctx.translate(p.x - 52, bot + 34); ctx.scale(1, -1); ctx.drawImage(art.cap.c, 0, 0, 104, 34); ctx.restore();
    // sombra de la base en el suelo
    const bs = ctx.createRadialGradient(p.x + 8, CFG.ground + 3, 4, p.x + 8, CFG.ground + 3, 62); bs.addColorStop(0, 'rgba(0,0,0,0.38)'); bs.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(0, CFG.ground + 3); ctx.scale(1, 0.18); ctx.translate(0, -(CFG.ground + 3)); ctx.fillStyle = bs; ctx.fillRect(p.x - 70, CFG.ground - 60, 160, 130); ctx.restore();
    if (p.shield && !p.shieldTaken) {
      const by = p.gapY + Math.sin(t * 4 + p.x * 0.01) * 5;
      const gl = ctx.createRadialGradient(p.x, by, 2, p.x, by, 42); gl.addColorStop(0, 'rgba(120,215,255,0.6)'); gl.addColorStop(1, 'rgba(120,215,255,0)'); ctx.fillStyle = gl; ctx.fillRect(p.x - 44, by - 44, 88, 88);
      ctx.fillStyle = 'rgba(122,215,255,0.35)'; ctx.strokeStyle = '#bff0ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, by, 18, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText('🛡️', p.x, by + 1); ctx.textBaseline = 'alphabetic';
    }
    for (const e of p.extra) if (!e.taken) {
      const by = p.gapY + e.dy + Math.sin(t * 5 + e.dy) * 4;
      const gl = ctx.createRadialGradient(p.x, by, 2, p.x, by, 30); gl.addColorStop(0, 'rgba(255,225,120,0.65)'); gl.addColorStop(1, 'rgba(255,225,120,0)'); ctx.fillStyle = gl; ctx.fillRect(p.x - 32, by - 32, 64, 64);
      ctx.save(); ctx.translate(p.x, by); ctx.rotate(Math.sin(t * 3 + e.dy) * 0.3 + 0.2); ctx.drawImage(art.bone.c, -24, -12.4, 48, 25); ctx.restore();
    }
    if (p.bone && !p.boneTaken) {
      const by = p.gapY + Math.sin(t * 4 + p.x * 0.01) * 5;
      const gl = ctx.createRadialGradient(p.x, by, 2, p.x, by, 38); gl.addColorStop(0, 'rgba(255,225,120,0.55)'); gl.addColorStop(1, 'rgba(255,225,120,0)'); ctx.fillStyle = gl; ctx.fillRect(p.x - 40, by - 40, 80, 80);
      ctx.save(); ctx.translate(p.x, by); ctx.rotate(Math.sin(t * 2 + p.x) * 0.3 + 0.2); ctx.drawImage(art.bone.c, -32, -16.5, 64, 33); ctx.restore();
    }
  }
  function drawGround() {
    const d = g.dist, gy = CFG.ground;
    layer(d, 256, (ox) => ctx.drawImage(art.ground.c, ox, gy, 256, 170));
    layer(d, 300, (ox) => { ctx.save(); ctx.translate(ox, gy + 2); ctx.transform(1, 0, Math.sin(t * 2 + ox * 0.01) * 0.07, 1, 0, 0); ctx.drawImage(art.grassBack.c, 0, -24, 300, 27); ctx.restore(); });
  }

  // ---------- el perro ----------
  function drawDog(x, y, rot) {
    const sw = Math.sin(t * 34) * (flapT > 0 ? 1 : 0.35), br = Math.sin(t * 3) * 0.6;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    // bufanda al viento
    const sp = Math.min(1, (g.speed - 170) / 120 + 0.4);
    ctx.fillStyle = '#e8143c'; ctx.beginPath(); ctx.moveTo(18, -4);
    ctx.bezierCurveTo(4, -2 + sw * 3, -10, 2 - sw * 4, -22 - sp * 10, 0 + Math.sin(t * 12) * 4);
    ctx.lineTo(-22 - sp * 10, 7 + Math.sin(t * 12 + 1) * 4); ctx.bezierCurveTo(-8, 8 - sw * 3, 4, 8 + sw * 3, 18, 7); ctx.closePath(); ctx.fill();
    // cola
    const tg = ctx.createLinearGradient(-44, -16, -26, 4); tg.addColorStop(0, L.tail || L.c(-0.3)); tg.addColorStop(1, L.tail || L.c(-0.08));
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.quadraticCurveTo(-38, -6 + sw * 5, -44, -16 + sw * 7); ctx.quadraticCurveTo(-36, -4 + sw * 3, -25, 7); ctx.closePath(); ctx.fill();
    // patas de atrás
    const leg = (lx, ph, back) => { const a = Math.sin(t * 30 + ph) * (flapT > 0 ? 0.9 : 0.3); ctx.save(); ctx.translate(lx, 9); ctx.rotate(a); const lg = ctx.createLinearGradient(-4, 0, 4, 0); lg.addColorStop(0, back ? L.c(-0.28) : L.c(-0.08)); lg.addColorStop(1, back ? L.c(-0.48) : L.c(-0.22)); ctx.fillStyle = lg; ctx.beginPath(); ctx.roundRect(-3.6, 0, 7.2, 12, 3.5); ctx.fill(); ctx.fillStyle = L.c(-0.65); ctx.beginPath(); ctx.ellipse(1, 12.5, 5.2, 3.2, 0, 0, TAU); ctx.fill(); ctx.restore(); };
    leg(-16, 0, true); leg(18, 2, true);
    // cuerpo largo de salchicha
    const bg = ctx.createLinearGradient(0, -10, 0, 16); bg.addColorStop(0, L.c(0.2)); bg.addColorStop(0.45, L.base); bg.addColorStop(1, L.c(-0.3));
    drawBodyGear(ctx, L, -2, 3, 34, 13, false);
    ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(-2, 3 + br * 0.3, 33, 12.5 + br * 0.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = L.belly; ctx.beginPath(); ctx.ellipse(-1, 9, 25, 5.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = L.c(0.5) + '55'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-24, -4); ctx.quadraticCurveTo(-4, -10, 18, -5); ctx.stroke();
    ctx.strokeStyle = L.c(-0.5) + '44'; ctx.lineWidth = 1; for (let i = 0; i < 9; i++) { const fx0 = -22 + i * 5; ctx.beginPath(); ctx.moveTo(fx0, 0); ctx.lineTo(fx0 + 3, 5); ctx.stroke(); }
    leg(-6, 1, false); leg(26, 3, false);
    drawBodyGear(ctx, L, -2, 3, 34, 13, true);
    // collar con chapita
    ctx.fillStyle = '#ff0068'; ctx.beginPath(); ctx.roundRect(17, -8, 7, 19, 3); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(21, 14 + Math.sin(t * 9) * 0.8, 3.1, 0, TAU); ctx.fill();
    // cabeza
    const hg = ctx.createRadialGradient(26, -10, 2, 29, -5, 15); hg.addColorStop(0, L.c(0.18)); hg.addColorStop(1, L.c(-0.12));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(29, -5, 12.8, 0, TAU); ctx.fill();
    const sg = ctx.createLinearGradient(0, -8, 0, 5); sg.addColorStop(0, shade(L.belly, 0.08)); sg.addColorStop(1, shade(L.belly, -0.12));
    ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(40, -1, 10.5, 6.8, 0.12, 0, TAU); ctx.fill();
    ctx.strokeStyle = L.c(-0.45); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(37, 3); ctx.quadraticCurveTo(43, 5, 49, 1); ctx.stroke();
    ctx.fillStyle = L.nose; ctx.beginPath(); ctx.ellipse(48.5, -3, 3.6, 3, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff99'; ctx.beginPath(); ctx.arc(47.6, -4, 1, 0, TAU); ctx.fill();
    if (flapT > 0) { ctx.fillStyle = '#e9707f'; ctx.beginPath(); ctx.ellipse(43, 6.5, 3.2, 5.5, 0.2, 0, TAU); ctx.fill(); }
    // ojo
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(33, -8.5, 3.9, 4.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5a2e12'; ctx.beginPath(); ctx.arc(34.2, -8.2, 2.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#0c0a10'; ctx.beginPath(); ctx.arc(34.6, -8.2, 1.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(33.8, -9.3, 0.9, 0, TAU); ctx.fill();
    ctx.strokeStyle = L.c(-0.5); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(29, -13); ctx.quadraticCurveTo(34, -14.5 - (flapT > 0 ? 1.5 : 0), 38, -12); ctx.stroke();
    // bigotes
    ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 0.8; for (const dy of [-1, 1.5]) { ctx.beginPath(); ctx.moveTo(44, 0 + dy); ctx.lineTo(53, -2 + dy * 2.4); ctx.stroke(); }
    // oreja caída que aletea
    ctx.save(); ctx.translate(24, -9); ctx.rotate(-0.5 + (flapT > 0 ? Math.sin(t * 40) * 0.7 : Math.sin(t * 3) * 0.08));
    const eg = ctx.createLinearGradient(-6, -4, 6, 22); eg.addColorStop(0, L.c(-0.22)); eg.addColorStop(1, L.c(-0.55));
    ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(-2, 9, 6.8, 14, 0.15, 0, TAU); ctx.fill(); ctx.restore();
    // gorro de piloto con antiparras y hélice
    ctx.fillStyle = '#7a4a24'; ctx.beginPath(); ctx.arc(28, -12, 11.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#5a3416'; ctx.fillRect(16.5, -13, 23, 3);
    ctx.fillStyle = '#c9c9d4'; ctx.beginPath(); ctx.arc(33, -14.5, 4.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#4dd0ffcc'; ctx.beginPath(); ctx.arc(33, -14.5, 3.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffffaa'; ctx.beginPath(); ctx.arc(32, -15.6, 1.2, 0, TAU); ctx.fill();
    drawHeadGear(ctx, L, 29, -6, 12.8, t);
    ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(28, -23); ctx.lineTo(28, -30); ctx.stroke();
    const spin = Math.cos(t * (flapT > 0 ? 46 : 14));
    for (const [k, a] of [[1, 0.5], [0.75, 0.25], [0.5, 0.15]]) { ctx.fillStyle = `rgba(210,240,255,${a * (flapT > 0 ? 0.9 : 0.6)})`; ctx.beginPath(); ctx.ellipse(28, -31, (8 + 28 * Math.abs(spin)) * k, 2.6, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#c9c9d4'; ctx.beginPath(); ctx.ellipse(28, -31, 4 + 22 * Math.abs(spin), 1.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8143c'; ctx.beginPath(); ctx.arc(28, -31, 2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ---------- dibujo ----------
  // El paisaje lejano y el cercano se arman en capas aparte para teñirlos con la hora del día
  // (ventanas encendidas detrás de los árboles, por ejemplo) sin tocar el cielo.
  const farL = { c: document.createElement('canvas') }, nearL = { c: document.createElement('canvas') };
  farL.x = farL.c.getContext('2d'); nearL.x = nearL.c.getContext('2d');
  function renderLayer(L, fn, after, ox, oy) {
    if (L.c.width !== canvas.width || L.c.height !== canvas.height) { L.c.width = canvas.width; L.c.height = canvas.height; }
    ctx = L.x; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, L.c.width, L.c.height); ctx.setTransform(dpr * S, 0, 0, dpr * S, 0, 0);
    fn();
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = rgb(sky.ov, sky.ov[3]); ctx.fillRect(-60, -320, VW + 120, CFG.H + 500); ctx.globalCompositeOperation = 'source-over';
    if (after) after();
    ctx = mainCtx; mainCtx.save(); mainCtx.setTransform(1, 0, 0, 1, 0, 0); mainCtx.drawImage(L.c, ox * dpr * S, oy * dpr * S); mainCtx.restore();
  }
  function drawLights() { // ventanas encendidas de noche (sobre la ciudad ya teñida)
    if (night < 0.12) return;
    const gy = CFG.ground;
    for (const [depth, spd, yb] of [[0, 0.12, gy - 250], [1, 0.2, gy - 215]]) layer(g.dist * spd, 1800, (ox) => { ctx.fillStyle = `rgba(255,214,120,${night * (depth ? 0.95 : 0.6)})`; for (const [wx, wy, ww, wh] of art.lights[depth]) ctx.fillRect(ox + wx, yb + wy, ww, wh); });
  }
  function drawNearScene() {
    drawNear();
    for (const p of g.pipes) if (p.x > -120 && p.x < VW + 120) drawPipe(p);
    drawGround();
    // sombra del perro en el suelo: más chica y tenue cuanto más alto
    const alt = Math.max(0, Math.min(1, (CFG.ground - g.dog.y) / 460));
    ctx.fillStyle = `rgba(0,0,0,${0.32 * (1 - alt * 0.7)})`; ctx.beginPath(); ctx.ellipse(dogX() + 4, CFG.ground + 9, 34 * (1 - alt * 0.45), 5 * (1 - alt * 0.4), 0, 0, TAU); ctx.fill();
    for (const q of puffs) { ctx.globalAlpha = Math.max(0, q.life * 1.6); ctx.fillStyle = q.c || '#fff'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (g.inv > 0 && Math.floor(t * 16) % 2) ctx.globalAlpha = 0.45;
    drawDog(dogX(), g.dog.y, g.dog.rot);
    ctx.globalAlpha = 1;
    if (g.shield) { const bx = dogX() + 8, by = g.dog.y - 4; ctx.fillStyle = 'rgba(122,215,255,0.22)'; ctx.strokeStyle = `rgba(190,240,255,${0.7 + 0.3 * Math.sin(t * 8)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(bx, by, 52, 40, g.dog.rot, 0, TAU); ctx.fill(); ctx.stroke(); }
    layer(g.dist * 1.35, 300, (ox) => { ctx.save(); ctx.translate(ox, CFG.ground + 6); ctx.transform(1, 0, Math.sin(t * 2.4 + ox * 0.02) * 0.1, 1, 0, 0); ctx.drawImage(art.grassFront.c, 0, -34, 300, 38); ctx.restore(); });
  }
  function draw() {
    const ox = shake > 0 ? (Math.random() - 0.5) * shake * 30 : 0, oy = shake > 0 ? (Math.random() - 0.5) * shake * 30 : 0;
    ctx = mainCtx; ctx.setTransform(dpr * S, 0, 0, dpr * S, 0, 0);
    ctx.save(); ctx.translate(ox, oy); drawSky(); ctx.restore();
    renderLayer(farL, drawFar, drawLights, ox, oy);
    renderLayer(nearL, drawNearScene, null, ox, oy);
    ctx.setTransform(dpr * S, 0, 0, dpr * S, 0, 0);
    ctx.save(); ctx.translate(ox, oy);
    // luciérnagas
    if (night > 0.12) {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of flies) { const fx0 = wrap(f.x * VW + Math.sin(t * 0.5 * f.s + f.p) * 40 - g.dist * 0.1, VW), fy = f.y * CFG.ground + Math.sin(t * 0.9 * f.s + f.p * 2) * 22, a = night * (0.4 + 0.6 * Math.abs(Math.sin(t * 2 * f.s + f.p))); const fg = ctx.createRadialGradient(fx0, fy, 0, fx0, fy, 9); fg.addColorStop(0, `rgba(220,255,140,${a})`); fg.addColorStop(1, 'rgba(220,255,140,0)'); ctx.fillStyle = fg; ctx.fillRect(fx0 - 9, fy - 9, 18, 18); }
      ctx.globalCompositeOperation = 'source-over';
    }
    // viento: rayitas cuando va rápido
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (const w of wind) { const x = wrap(w.x - t * g.speed * 1.5 * w.v, VW + 200) - 100; ctx.beginPath(); ctx.moveTo(x, w.y); ctx.lineTo(x + w.l, w.y); ctx.stroke(); }
    for (const q of pops) { ctx.font = '800 26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 1.5)); ctx.fillStyle = q.c; ctx.strokeStyle = '#0006'; ctx.lineWidth = 4; ctx.strokeText(q.text, q.x, q.y); ctx.fillText(q.text, q.x, q.y); }
    ctx.globalAlpha = 1;
    ctx.restore();
    // viñeta y destello
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.78); vg.addColorStop(0, 'rgba(0,0,30,0)'); vg.addColorStop(1, `rgba(0,0,30,${0.28 + night * 0.15})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); }
  }

  function fx(dt) {
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 3);
    const target = todLock ?? (0.2 + g.score / 60) % 1;
    const diff = ((target - tod + 1.5) % 1) - 0.5;
    tod = wrap(tod + diff * Math.min(1, dt * (todLock != null ? 20 : 0.9)), 1);
    sky = skyAt(tod); night = sky.night;
    for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.c ? 500 : 20) * dt; if (q.life <= 0) puffs.splice(i, 1); }
    for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]; q.life -= dt; q.y -= 40 * dt; if (q.life <= 0) pops.splice(i, 1); }
  }

  // ---------- HUD ----------
  function updateHud() {
    const shownBest = Math.max(best, g.score);
    const sig = `${g.state}|${g.streak}|${g.shield}|${g.bestStreak}|${g.score}|${shownBest}|${newRecord}|${store.coins()}|${deadT > 0.7}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = g.state === 'ready' ? '' : g.score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    const mult = multOf(g.streak), alive = g.state === 'play';
    $('[data-badges]').innerHTML = (alive && g.streak >= 2 ? `<span style="background:#0b6b3acc;color:#fff;border-radius:14px;padding:3px 12px"><span>Racha</span> ${g.streak} · x${mult}</span>` : '') + (alive && g.shield ? '<span style="background:#0a5d86cc;color:#fff;border-radius:14px;padding:3px 12px">🛡️ <span>Escudo</span></span>' : '');
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    let msg = '';
    if (g.state === 'ready') {
      msg = `<h1>Flappy Dog</h1>
        <p>Tocá, hacé clic o apretá ESPACIO para aletear con tu perro helicóptero.</p>
        <p class="dim">Pasá entre los pilares sin tocarlos: cada uno vale 1 punto y 1 moneda, y los huesos una moneda más.</p>
        <p class="dim">Pasá por el medio del hueco para armar rachas y ganar más monedas. Agarrá el 🛡️ para aguantar un golpe.</p>
        <p class="dim">Tocá para empezar</p>`;
    } else if (g.state === 'dead') {
      const m = medal(g.score);
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : '¡Auch!'}</h1>
        ${m ? `<p class="flap-medal">${MEDALS[m][0]}</p><p>${MEDALS[m][1]}</p>` : ''}
        <p>${g.score} <span>puntos</span> · <span>🏆 Récord ${best}</span></p>
        ${g.bestStreak >= 2 ? `<p class="dim"><span>Mejor racha</span> ${g.bestStreak}</p>` : ''}
        ${deadT > 0.7 ? '<p class="dim">Tocá para volver a intentar</p>' : ''}`;
    }
    $('[data-msg]').innerHTML = msg ? `<div class="flap-panel">${msg}</div>` : '';
  }

  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    acc += dt;
    while (acc >= STEP) { sim(); acc -= STEP; }
    fx(dt);
    draw();
    updateHud();
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__flappy = { get g() { return g; }, press, lockTod(v) { todLock = v; } };

  return {
    dispose() {
      commit();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      audio.dispose();
      canvas.remove();
      hud.remove();
    },
  };
}
