import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { dogLook, drawHeadGear, drawBodyGear } from '../../shared/dog2d.js';
import { createRun, stepRun, hAt, hRaw, slopeAt, cruise, CFG } from './turbo.js';

const BEST_KEY = 'doggy-adventures:turbo:best';
const STEP = 1 / 120;
const VIEW_H = 13; // unidades visibles a lo alto
const TAU = Math.PI * 2;

export function start(container, { exit }) {
  const L = dogLook(); // perro y disfraz de la tienda
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const audio = createAudio('turbo');
  let g = createRun();
  let W = 800, H = 600, dpr = 1, S = 50;

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0 m</span><small data-best>metros</small></div>
      <div class="hud-stats"><span data-rings>🦴 0</span><span data-speed>⚡ 0</span><button class="mute" data-mute title="Sonido (M)">🔊</button></div>
    </div>
    <div class="hud-center" data-msg></div>
    <div data-tb-status style="position:absolute;left:50%;top:64px;transform:translateX(-50%);display:flex;gap:8px;font-weight:700;font-size:14px;pointer-events:none;text-shadow:0 1px 3px #000"></div>
    <div class="touch">
      <div><button data-k="left">◀</button><button data-k="right">▶</button></div>
      <div><button data-k="down" class="jump" style="background:#4dd0ff77">RODAR</button><button data-k="jump" class="jump">SALTAR</button></div>
    </div>
    <div class="hud-hint">ESPACIO / ↑ saltar (mantené para saltar más alto) · ↓ rodar (derrota gatos y baja más rápido) · → acelera · ← frena · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);

  // ---------- estado ----------
  let started = false, raf = 0, exiting = false, acc = 0, overT = 0, jumpTap = false, shake = 0;
  let best = loadBest(BEST_KEY);
  const cam = { x: 0, y: 3 };
  const keys = new Set();
  const touch = new Set();
  const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], JUMP = ['ArrowUp', 'KeyW', 'Space'], DOWN = ['ArrowDown', 'KeyS'];
  const ALL = [...LEFT, ...RIGHT, ...JUMP, ...DOWN, 'Enter'];
  const held = (list, k) => list.some((c) => keys.has(c)) || touch.has(k);
  const readInput = () => ({ left: held(LEFT, 'left'), right: held(RIGHT, 'right'), jump: held(JUMP, 'jump') || jumpTap, down: held(DOWN, 'down') });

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

  const SFX = { jump: 'jump', bone: 'bone', hurt: 'yelp', die: 'yelp', fall: 'fall', spring: 'jump', pad: 'hover', kill: 'meow', roll: 'click', loop: 'coin' };
  const pops = []; // textos que flotan en la pantalla
  const pop = (text, color = '#ffd34a') => pops.push({ text, color, t: 0 });
  function handleEvents() {
    for (const ev of g.events) {
      if (ev.name === 'combo') { store.addCoins(ev.bonus); audio.play('point'); pop(`¡Combo x${ev.n}!`, '#ff7ac0'); pop(`+${ev.bonus} 🦴`, '#ffffff'); }
      else if (ev.name === 'shieldBreak') { audio.play('boom'); shake = 0.3; pop('¡El escudo te salvó!', '#8fd0ff'); }
      else if (ev.name === 'item') {
        audio.play('power');
        pop(ev.kind === 'shield' ? '¡Escudo!' : ev.kind === 'star' ? '¡Estrella turbo!' : '¡Imán de huesos!', ev.kind === 'shield' ? '#8fd0ff' : ev.kind === 'star' ? '#ffe45a' : '#ff8a8a');
      }
      if (SFX[ev.name]) audio.play(SFX[ev.name]);
      if (ev.name === 'bone') store.addCoins(1);
      if (ev.name === 'hurt' || ev.name === 'die') shake = 0.35;
    }
    g.events.length = 0;
  }

  // ---------- tamaño ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    S = H / VIEW_H;
  }
  resize();
  window.addEventListener('resize', resize);
  const sx = (x) => (x - cam.x) * S + W * 0.34;
  const sy = (y) => H * 0.66 - (y - cam.y) * S;

  // ---------- dibujo ----------
  const ellipse = (x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
  const rnd = (i) => { const v = Math.sin(i * 91.7 + 13.3) * 43758.5453; return v - Math.floor(v); };

  function background(t) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#2f86e8'); sky.addColorStop(0.55, '#7cc4ff'); sky.addColorStop(1, '#d6f0ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sol
    ctx.fillStyle = '#fff6b0'; ellipse(W * 0.82, H * 0.17, S * 0.9, S * 0.9); ctx.fill();
    ctx.fillStyle = '#fff6b055'; ellipse(W * 0.82, H * 0.17, S * 1.5, S * 1.5); ctx.fill();
    // nubes
    ctx.fillStyle = '#ffffffd0';
    for (let i = 0; i < 8; i++) {
      const px = ((i * 340 + 120 - cam.x * S * 0.08 + t * 6) % (W + 400) + (W + 400)) % (W + 400) - 200;
      const py = H * (0.08 + rnd(i) * 0.3);
      for (let k = 0; k < 4; k++) { ellipse(px + k * S * 0.7, py + (k % 2) * S * 0.12, S * (0.9 - k * 0.1), S * 0.45); ctx.fill(); }
    }
    // montañas lejanas y colinas con parallax
    const layer = (par, base, amp, wl, color, seed) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = -10; x <= W + 10; x += 14) {
        const wx = x / S + cam.x * par;
        const y = base - (Math.sin(wx * wl + seed) * 0.5 + Math.sin(wx * wl * 2.3 + seed * 3) * 0.28 + 0.8) * amp * S - (cam.y - 3) * S * par * 0.5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 10, H); ctx.closePath(); ctx.fill();
    };
    layer(0.12, H * 0.62, 2.2, 0.16, '#79b8ec', 1);
    layer(0.25, H * 0.74, 1.4, 0.24, '#4aa86a', 2);
    layer(0.42, H * 0.86, 1.0, 0.33, '#3b9a45', 3);
  }

  function terrain() {
    const w = g.w;
    const x0 = cam.x - (W * 0.34) / S - 2, x1 = cam.x + (W * 0.66) / S + 2;
    const stepU = 7 / S;
    const runs = [];
    let run = null;
    for (let x = Math.max(0, x0); x <= x1; x += stepU) {
      const h = hAt(w, x);
      if (h == null) { run = null; continue; }
      if (!run) { run = []; runs.push(run); }
      run.push([sx(x), sy(h), x]);
    }
    const bottom = H + 40;
    for (const r of runs) {
      if (r.length < 2) continue;
      ctx.beginPath(); ctx.moveTo(r[0][0], bottom);
      for (const p of r) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(r[r.length - 1][0], bottom); ctx.closePath();
      ctx.fillStyle = '#c0661c'; ctx.fill();
      ctx.save(); ctx.clip();
      // cuadriculado marrón de la tierra
      const gx0 = Math.floor(r[0][2] / 2), gx1 = Math.ceil(r[r.length - 1][2] / 2);
      const yTop = cam.y + (H * 0.66) / S, yBot = cam.y - (H * 0.34) / S - 2;
      const gy0 = Math.floor(yBot / 2), gy1 = Math.ceil(yTop / 2);
      ctx.fillStyle = '#9a4a12';
      for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) if ((gx + gy) & 1) ctx.fillRect(sx(gx * 2), sy(gy * 2 + 2), 2 * S + 1, 2 * S + 1);
      ctx.restore();
      // pasto arriba
      ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
      ctx.beginPath(); r.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + S * 0.27) : ctx.moveTo(p[0], p[1] + S * 0.27)));
      ctx.strokeStyle = '#3fbf3a'; ctx.lineWidth = S * 0.56; ctx.stroke();
      ctx.beginPath(); r.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + S * 0.04) : ctx.moveTo(p[0], p[1] + S * 0.04)));
      ctx.strokeStyle = '#8be86a'; ctx.lineWidth = S * 0.14; ctx.stroke();
      ctx.beginPath(); r.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + S * 0.58) : ctx.moveTo(p[0], p[1] + S * 0.58)));
      ctx.strokeStyle = '#2a8a2a'; ctx.lineWidth = S * 0.1; ctx.stroke();
    }
  }

  function decor() {
    const w = g.w;
    for (const d of w.decor) {
      if (d.x < cam.x - 16 || d.x > cam.x + 24) continue;
      const h = hAt(w, d.x); if (h == null) continue;
      const x = sx(d.x), y = sy(h) + S * 0.1, k = d.s * S;
      ctx.save(); ctx.translate(x, y);
      if (d.kind === 'palm') {
        ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = k * 0.22; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(k * 0.35, -k * 1.6, k * 0.15, -k * 3); ctx.stroke();
        ctx.strokeStyle = '#a97a3a'; ctx.lineWidth = k * 0.06;
        for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-k * 0.1, -i * k * 0.5); ctx.lineTo(k * 0.35, -i * k * 0.5 - k * 0.05); ctx.stroke(); }
        ctx.fillStyle = '#2fa83a';
        for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(k * 0.15, -k * 3); ctx.rotate(-1.2 + i * 0.5 + Math.sin(g.t * 1.5 + d.x) * 0.05); ellipse(k * 0.9, 0, k * 0.95, k * 0.2); ctx.fill(); ctx.restore(); }
      } else if (d.kind === 'flower') {
        ctx.strokeStyle = '#2f9a30'; ctx.lineWidth = k * 0.08; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -k * 1.1); ctx.stroke();
        const col = ['#ffd23f', '#ff6f9c', '#ffffff'][d.v];
        for (let i = 0; i < 8; i++) { ctx.fillStyle = col; ctx.save(); ctx.translate(0, -k * 1.15); ctx.rotate((i / 8) * TAU + g.t * 0.3); ellipse(k * 0.32, 0, k * 0.22, k * 0.11); ctx.fill(); ctx.restore(); }
        ctx.fillStyle = '#7a4a10'; ellipse(0, -k * 1.15, k * 0.16, k * 0.16); ctx.fill();
      } else {
        ctx.fillStyle = '#2f9a30'; ellipse(-k * 0.3, -k * 0.2, k * 0.42, k * 0.32); ctx.fill(); ellipse(k * 0.25, -k * 0.25, k * 0.5, k * 0.4); ctx.fill();
        ctx.fillStyle = '#58c25a'; ellipse(k * 0.15, -k * 0.38, k * 0.25, k * 0.15); ctx.fill();
      }
      ctx.restore();
    }
  }

  function loops() {
    for (const L of g.w.loops) {
      if (L.x < cam.x - 12 || L.x > cam.x + 24) continue;
      const cx = sx(L.x), cy = sy(L.base + L.R), R = L.R * S;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#7a3a0e'; ctx.lineWidth = S * 1.0; ellipse(cx, cy, R + S * 0.5, R + S * 0.5); ctx.stroke();
      ctx.strokeStyle = '#c0661c'; ctx.lineWidth = S * 0.7; ellipse(cx, cy, R + S * 0.45, R + S * 0.45); ctx.stroke();
      ctx.strokeStyle = '#3fbf3a'; ctx.lineWidth = S * 0.2; ellipse(cx, cy, R + S * 0.07, R + S * 0.07); ctx.stroke();
      ctx.strokeStyle = '#ffffff33'; ctx.lineWidth = S * 0.08; ellipse(cx, cy, R + S * 0.9, R + S * 0.9); ctx.stroke();
    }
  }

  function bone(x, y, rot = 0, s = 1, a = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = a;
    ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#c9b88a'; ctx.lineWidth = S * 0.04;
    const k = S * 0.3 * s;
    ctx.beginPath(); ctx.rect(-k, -k * 0.22, k * 2, k * 0.44); ctx.fill();
    for (const sd of [-1, 1]) for (const yy of [-1, 1]) { ellipse(sd * k, yy * k * 0.28, k * 0.26, k * 0.26); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  const ITEM_COL = { shield: '#5ab8ff', star: '#ffd93a', magnet: '#ff5a5a' };
  function drawItem(it) {
    const x = sx(it.x), y = sy(it.y + Math.sin(g.t * 4 + it.x) * 0.15), k = S * 0.5;
    ctx.save(); ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, k * 0.2, 0, 0, k * 1.6);
    glow.addColorStop(0, ITEM_COL[it.kind] + 'aa'); glow.addColorStop(1, ITEM_COL[it.kind] + '00');
    ctx.fillStyle = glow; ellipse(0, 0, k * 1.6, k * 1.6); ctx.fill();
    ctx.lineJoin = 'round';
    if (it.kind === 'star') {
      ctx.rotate(Math.sin(g.t * 3) * 0.2);
      ctx.fillStyle = '#ffd93a'; ctx.strokeStyle = '#c98a00'; ctx.lineWidth = k * 0.12;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? k * 0.45 : k * 1.0, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (it.kind === 'shield') {
      ctx.fillStyle = '#5ab8ff'; ctx.strokeStyle = '#1d6fb8'; ctx.lineWidth = k * 0.12;
      ctx.beginPath(); ctx.moveTo(0, -k); ctx.quadraticCurveTo(k * 0.95, -k * 0.8, k * 0.85, 0); ctx.quadraticCurveTo(k * 0.6, k * 0.7, 0, k * 1.05); ctx.quadraticCurveTo(-k * 0.6, k * 0.7, -k * 0.85, 0); ctx.quadraticCurveTo(-k * 0.95, -k * 0.8, 0, -k); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff88'; ellipse(-k * 0.25, -k * 0.3, k * 0.14, k * 0.3, 0.3); ctx.fill();
    } else {
      ctx.strokeStyle = '#d83a3a'; ctx.lineWidth = k * 0.42; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(0, k * 0.1, k * 0.6, Math.PI, 0); ctx.lineTo(k * 0.6, k * 0.65); ctx.moveTo(-k * 0.6, k * 0.1); ctx.lineTo(-k * 0.6, k * 0.65); ctx.stroke();
      ctx.fillStyle = '#f2f2f2'; ctx.fillRect(-k * 0.81, k * 0.5, k * 0.42, k * 0.3); ctx.fillRect(k * 0.39, k * 0.5, k * 0.42, k * 0.3);
    }
    ctx.restore();
  }

  function objects() {
    const w = g.w;
    for (const b of w.bones) { if (b.got || b.x < cam.x - 14 || b.x > cam.x + 24) continue; bone(sx(b.x), sy(b.y + Math.sin(g.t * 5 + b.x) * 0.06), Math.sin(g.t * 3 + b.x) * 0.25, 1); }
    for (const it of w.items) {
      if (it.got || it.x < cam.x - 14 || it.x > cam.x + 24) continue;
      drawItem(it);
    }
    for (const s of g.scatter) bone(sx(s.x), sy(s.y), s.life * 8, 1, Math.min(1, s.life * 2));
    for (const pd of w.pads) {
      if (pd.x < cam.x - 12 || pd.x > cam.x + 24) continue;
      const h = hRaw(w, pd.x);
      ctx.save(); ctx.translate(sx(pd.x), sy(h)); ctx.rotate(-slopeAt(w, pd.x));
      ctx.fillStyle = '#1a2a6a'; ctx.fillRect(-S * 1.1, -S * 0.14, S * 2.2, S * 0.2);
      ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-S * 0.8 + i * S * 0.55, -S * 0.1); ctx.lineTo(-S * 0.5 + i * S * 0.55, -S * 0.05); ctx.lineTo(-S * 0.8 + i * S * 0.55, 0); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    for (const s of w.springs) {
      if (s.x < cam.x - 12 || s.x > cam.x + 24) continue;
      const h = hRaw(w, s.x), c = s.anim > 0 ? 0.45 : 1;
      ctx.save(); ctx.translate(sx(s.x), sy(h));
      ctx.fillStyle = '#9aa7b8'; ctx.fillRect(-S * 0.55, -S * 0.12, S * 1.1, S * 0.14);
      ctx.strokeStyle = '#e9eef5'; ctx.lineWidth = S * 0.09;
      ctx.beginPath(); for (let i = 0; i <= 6; i++) { const yy = -S * 0.12 - (i / 6) * S * 0.5 * c; ctx.lineTo((i % 2 ? 1 : -1) * S * 0.3, yy); } ctx.stroke();
      ctx.fillStyle = '#ff3d3d'; ctx.fillRect(-S * 0.55, -S * 0.12 - S * 0.62 * c, S * 1.1, S * 0.16);
      ctx.restore();
    }
    for (const s of w.spikes) {
      if (s.x < cam.x - 12 || s.x > cam.x + 24) continue;
      const h = hRaw(w, s.x);
      ctx.fillStyle = '#9aa7b8'; ctx.strokeStyle = '#5a6678'; ctx.lineWidth = S * 0.04;
      const n = Math.round(s.w / 0.6);
      for (let i = 0; i < n; i++) { const x = sx(s.x - s.w / 2 + (i + 0.5) * (s.w / n)); ctx.beginPath(); ctx.moveTo(x - S * 0.3, sy(h)); ctx.lineTo(x, sy(h) - S * 0.75); ctx.lineTo(x + S * 0.3, sy(h)); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
    for (const e of w.enemies) {
      if (!e.alive || e.x < cam.x - 12 || e.x > cam.x + 24) continue;
      cat(sx(e.x), sy(e.y), e);
    }
  }

  function cat(x, y, e) {
    const k = S;
    ctx.save(); ctx.translate(x, y);
    if (e.kind === 'flyer') {
      ctx.fillStyle = '#3a3a4a'; ellipse(0, k * 0.45, k * 0.55, k * 0.12); ctx.fill();
      ctx.strokeStyle = '#9aa7b8'; ctx.lineWidth = k * 0.06; ctx.beginPath(); ctx.moveTo(0, k * 0.4); ctx.lineTo(0, k * 0.95); ctx.stroke();
      ctx.save(); ctx.translate(0, k * 0.98); ctx.scale(Math.cos(g.t * 30), 1); ctx.fillStyle = '#cfd6e2'; ellipse(0, 0, k * 0.65, k * 0.07); ctx.fill(); ctx.restore();
    }
    const dir = e.dir === 1 ? 1 : -1;
    ctx.scale(-dir * 1, 1);
    ctx.fillStyle = '#ff8a3d';
    ellipse(0, -k * 0.35, k * 0.5, k * 0.3); ctx.fill();
    ellipse(k * 0.42, -k * 0.58, k * 0.28, k * 0.26); ctx.fill();
    ctx.beginPath(); ctx.moveTo(k * 0.28, -k * 0.78); ctx.lineTo(k * 0.28, -k * 1.02); ctx.lineTo(k * 0.46, -k * 0.82); ctx.fill();
    ctx.beginPath(); ctx.moveTo(k * 0.52, -k * 0.8); ctx.lineTo(k * 0.64, -k * 1.0); ctx.lineTo(k * 0.64, -k * 0.74); ctx.fill();
    ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = k * 0.12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-k * 0.45, -k * 0.4); ctx.quadraticCurveTo(-k * 0.8, -k * 0.7, -k * 0.62, -k * 0.95 + Math.sin(g.t * 6) * k * 0.08); ctx.stroke();
    ctx.fillStyle = '#ff3d3d'; ellipse(k * 0.5, -k * 0.62, k * 0.07, k * 0.1); ctx.fill(); ellipse(k * 0.36, -k * 0.62, k * 0.07, k * 0.1); ctx.fill(); // ojos enojados rojos
    ctx.strokeStyle = '#111'; ctx.lineWidth = k * 0.05; ctx.beginPath(); ctx.moveTo(k * 0.3, -k * 0.74); ctx.lineTo(k * 0.44, -k * 0.68); ctx.moveTo(k * 0.56, -k * 0.74); ctx.lineTo(k * 0.44, -k * 0.68); ctx.stroke();
    ctx.fillStyle = '#a9501a'; ctx.fillRect(-k * 0.3, -k * 0.12, k * 0.14, k * 0.12); ctx.fillRect(k * 0.18, -k * 0.12, k * 0.14, k * 0.12);
    ctx.restore();
  }

  // ---------- doggy ----------
  function dogBody(p, speed, ghost = 0) {
    const ph = p.anim;
    ctx.fillStyle = L.base;
    if (ghost) ctx.globalAlpha = ghost;
    // cola
    ctx.strokeStyle = L.tail || L.c(-0.22); ctx.lineWidth = S * 0.13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-S * 0.55, S * 0.66); ctx.quadraticCurveTo(-S * 0.95, S * 0.78, -S * 0.9, S * (0.98 + Math.sin(ph * 2) * 0.06)); ctx.stroke();
    // patas
    if (speed > 13) {
      // a toda velocidad las patas son un remolino
      ctx.save(); ctx.translate(0, S * 0.2); ctx.rotate(-ph * 2.2);
      ctx.strokeStyle = '#e8365d'; ctx.lineWidth = S * 0.11; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, S * 0.33, i * (TAU / 4), i * (TAU / 4) + 1.0); ctx.stroke(); }
      ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = S * 0.05;
      ctx.beginPath(); ctx.arc(0, 0, S * 0.33, 0.2, 1.3); ctx.stroke();
      ctx.restore();
    } else {
      for (const [bx, off] of [[-0.35, 0], [0.38, Math.PI], [-0.22, Math.PI * 0.5], [0.5, Math.PI * 1.5]]) {
        const sw = Math.sin(ph + off), lift = Math.max(0, Math.cos(ph + off));
        const fx = bx * S + sw * S * 0.3, fy = S * (0.1 + lift * 0.12);
        ctx.strokeStyle = L.c(-0.22); ctx.lineWidth = S * 0.12;
        ctx.beginPath(); ctx.moveTo(bx * S, S * 0.55); ctx.lineTo(fx, fy + S * 0.08); ctx.stroke();
        ctx.fillStyle = '#e8365d'; ellipse(fx + S * 0.05, fy, S * 0.16, S * 0.09); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(fx - S * 0.03, fy - S * 0.03, S * 0.14, S * 0.04);
      }
    }
    // cuerpo largo (salchicha)
    ctx.save(); ctx.scale(1, -1); drawBodyGear(ctx, L, 0, -S * 0.62, S * 0.62, S * 0.24, false); ctx.restore();
    ctx.fillStyle = L.base; ellipse(0, S * 0.62, S * 0.62, S * 0.24); ctx.fill();
    ctx.fillStyle = L.belly; ellipse(S * 0.02, S * 0.52, S * 0.5, S * 0.1); ctx.fill();
    // cabeza
    ctx.save(); ctx.scale(1, -1); drawBodyGear(ctx, L, 0, -S * 0.62, S * 0.62, S * 0.24, true); ctx.restore();
    ctx.fillStyle = L.base; ellipse(S * 0.62, S * 0.8, S * 0.27, S * 0.23); ctx.fill();
    ctx.fillStyle = L.belly; ellipse(S * 0.9, S * 0.72, S * 0.22, S * 0.12); ctx.fill();
    ctx.fillStyle = L.nose; ellipse(S * 1.08, S * 0.76, S * 0.07, S * 0.06); ctx.fill();
    ctx.fillStyle = '#fff'; ellipse(S * 0.72, S * 0.86, S * 0.09, S * 0.1); ctx.fill();
    ctx.fillStyle = '#111'; ellipse(S * 0.75, S * 0.86, S * 0.045, S * 0.06); ctx.fill();
    // diadema roja y oreja que vuela
    ctx.fillStyle = '#e8365d'; ctx.save(); ctx.translate(S * 0.6, S * 0.95); ctx.rotate(-0.25); ctx.fillRect(-S * 0.26, -S * 0.04, S * 0.5, S * 0.09); ctx.restore();
    ctx.fillStyle = '#e8365d'; ctx.beginPath(); ctx.moveTo(S * 0.38, S * 0.96); ctx.lineTo(S * 0.08, S * 1.04 + Math.sin(ph * 3) * S * 0.05); ctx.lineTo(S * 0.38, S * 0.9); ctx.fill();
    ctx.fillStyle = L.c(-0.45); ctx.save(); ctx.translate(S * 0.5, S * 0.78); ctx.rotate(0.35 + Math.min(0.8, speed / 30) + Math.sin(ph * 3) * 0.1); ellipse(-S * 0.1, -S * 0.02, S * 0.25, S * 0.1); ctx.fill(); ctx.restore();
    ctx.save(); ctx.scale(1, -1); drawHeadGear(ctx, L, S * 0.62, -S * 0.84, S * 0.3, ph); ctx.restore();
    ctx.globalAlpha = 1;
  }
  function dogBall(p, ghost = 0) {
    ctx.save(); ctx.translate(0, S * 0.45); ctx.rotate(-p.anim * 2.4);
    if (ghost) ctx.globalAlpha = ghost;
    ctx.fillStyle = L.c(-0.22); ellipse(0, 0, S * 0.46, S * 0.46); ctx.fill();
    ctx.fillStyle = L.base; ellipse(0, 0, S * 0.38, S * 0.38); ctx.fill();
    ctx.strokeStyle = L.belly; ctx.lineWidth = S * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, S * 0.24, 0.3, 2.2); ctx.stroke();
    ctx.strokeStyle = '#e8365d'; ctx.lineWidth = S * 0.08; ctx.beginPath(); ctx.arc(0, 0, S * 0.31, 3.4, 5.2); ctx.stroke();
    ctx.fillStyle = L.c(-0.45); ellipse(S * 0.2, -S * 0.22, S * 0.14, S * 0.07, 0.6); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawDog(ghostOffset = 0, ghost = 0) {
    const p = g.p;
    const speed = p.loop || p.grounded ? p.gsp : Math.hypot(p.vx, p.vy);
    ctx.save();
    ctx.translate(sx(p.x - ghostOffset), sy(p.y));
    const rot = g.dead ? g.deadT * 9 : p.rot;
    ctx.rotate(-rot);
    if (g.dead) ctx.translate(0, -S * 0.3);
    ctx.scale(1, -1); // desde acá, y positivo es hacia arriba
    if (p.ball && !g.dead) dogBall(p, ghost); else dogBody(p, speed, ghost);
    ctx.restore();
  }

  function render(now) {
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = g.p;
    // cámara con adelanto según la velocidad
    const spd = p.loop || p.grounded ? p.gsp : p.vx;
    const dt = 1 / 60;
    cam.x += (p.x + Math.min(8, spd * 0.32) - cam.x) * Math.min(1, dt * 7);
    const ty = Math.max(p.y, g.dead ? cam.y : -1e9) + 1.6;
    cam.y += (ty - cam.y) * Math.min(1, dt * (p.grounded ? 3.5 : 2.2));
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 18, (Math.random() - 0.5) * shake * 18);
    background(t);
    decor();
    loops();
    terrain();
    objects();
    // estela cuando va muy rápido o con el impulso
    if (!g.dead && (g.boostT > 0 || spd > 18)) for (let i = 3; i >= 1; i--) drawDog(i * Math.max(0.5, spd * 0.03), 0.12 + (3 - i) * 0.04);
    const blink = p.invuln > 0 && g.starT <= 0 && Math.floor(g.t * 14) % 2 === 0;
    const px = sx(p.x), py = sy(p.y + 0.5);
    if (g.starT > 0 && !g.dead) { // estrella: aura de arcoíris (parpadea cuando se acaba)
      if (g.starT > 1.5 || Math.floor(g.t * 10) % 2 === 0) {
        const hue = (g.t * 360) % 360;
        const aura = ctx.createRadialGradient(px, py, S * 0.3, px, py, S * 1.7);
        aura.addColorStop(0, `hsla(${hue},100%,65%,0.55)`); aura.addColorStop(1, `hsla(${(hue + 120) % 360},100%,60%,0)`);
        ctx.fillStyle = aura; ellipse(px, py, S * 1.7, S * 1.7); ctx.fill();
      }
    }
    if (g.magnetT > 0 && !g.dead) {
      ctx.strokeStyle = '#ff6a6a55'; ctx.lineWidth = S * 0.08;
      for (let i = 0; i < 2; i++) { const r = ((g.t * 1.5 + i * 0.5) % 1); ctx.globalAlpha = 1 - r; ellipse(px, py, S * (0.8 + r * 2.4), S * (0.8 + r * 2.4)); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (!blink) drawDog();
    if (g.shield && !g.dead) {
      ctx.fillStyle = '#6fc4ff2a'; ctx.strokeStyle = '#8fd0ffcc'; ctx.lineWidth = S * 0.07;
      const pulse = 1 + Math.sin(g.t * 6) * 0.04;
      ellipse(px, py, S * 1.15 * pulse, S * 1.15 * pulse); ctx.fill(); ctx.stroke();
    }
    // rayas de velocidad
    if (spd > 15 && !g.dead) {
      ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const y = H * (0.2 + rnd(i + Math.floor(t * 8)) * 0.6), x = rnd(i * 3 + Math.floor(t * 8)) * W, len = 40 + spd * 4;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y); ctx.stroke();
      }
    }
    ctx.restore();
    // textos flotantes
    ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(S * 0.7)}px system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = '#000000aa';
    for (let i = pops.length - 1; i >= 0; i--) {
      const q = pops[i]; q.t += 1 / 60;
      if (q.t > 1.3) { pops.splice(i, 1); continue; }
      const k = pops.length - 1 - i;
      ctx.globalAlpha = Math.min(1, (1.3 - q.t) * 2.5); ctx.fillStyle = q.color;
      const yy = H * 0.3 - q.t * S * 0.8 + k * S * 0.8;
      ctx.strokeText(q.text, W * 0.5, yy); ctx.fillText(q.text, W * 0.5, yy);
    }
    ctx.globalAlpha = 1;
    if (p.invuln > 0 && p.hurt > 0) { ctx.fillStyle = `rgba(255,60,60,${p.hurt * 0.3})`; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- HUD ----------
  let lastHud = '', lastStatus = '';
  function updateHud() {
    const d = Math.floor(g.dist);
    const sp = Math.round((g.p.loop || g.p.grounded ? g.p.gsp : g.p.vx) * 3.6);
    const stSig = `${g.shield}|${Math.ceil(g.starT)}|${Math.ceil(g.magnetT)}|${g.combo}|${g.dead}`;
    if (stSig !== lastStatus) {
      lastStatus = stSig;
      const chip = (c, a, b) => `<span style="background:${c};padding:3px 10px;border-radius:12px">${a}${b ?? ''}</span>`;
      const chips = [];
      if (!g.dead) {
        if (g.combo >= 2) chips.push(chip('#c2185b', '🔥 Combo x', g.combo));
        if (g.shield) chips.push(chip('#1e78c8', '🛡️ Escudo'));
        if (g.starT > 0) chips.push(chip('#b88a00', '⭐ Estrella ', `${Math.ceil(g.starT)}s`));
        if (g.magnetT > 0) chips.push(chip('#b23030', '🧲 Imán ', `${Math.ceil(g.magnetT)}s`));
      }
      $('[data-tb-status]').innerHTML = chips.join('');
    }
    const sig = `${started}|${d}|${g.rings}|${sp}|${best}|${g.over}|${g.dead}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = `${d} m`;
    $('[data-best]').textContent = best ? `🏆 Récord ${best} m` : 'metros';
    $('[data-rings]').textContent = `🦴 ${g.rings}`;
    $('[data-speed]').textContent = `⚡ ${sp} km/h`;
    let msg = '';
    if (!started) msg = `<h1>Doggy Turbo</h1><p>¡Corré a toda velocidad! Saltá los pozos, subí por los rulos y pisá a los gatos.</p><p class="dim">Si te pegan perdés los huesos que juntaste; sin huesos, perdés la carrera.</p><p class="dim">Pisá gatos seguidos para armar combos que regalan huesos. Por el camino hay escudos, estrellas turbo e imanes.</p><p class="dim">Apretá una tecla o tocá la pantalla para empezar</p>`;
    else if (g.over) msg = `<h1>${d} m</h1><p>${d >= best && d > 0 ? '¡Nuevo récord!' : `Récord ${best} m`}</p><p class="dim">${g.kills} gatos pisados · mejor combo x${Math.max(1, g.bestCombo)}</p>`;
    $('[data-msg]').innerHTML = msg;
  }

  // ---------- bucle ----------
  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    shake = Math.max(0, shake - dt);
    if (started && !g.over) {
      acc += dt;
      while (acc >= STEP) { stepRun(g, readInput(), STEP); jumpTap = false; acc -= STEP; handleEvents(); }
    }
    if (g.over) {
      if (Math.floor(g.dist) > best) { best = Math.floor(g.dist); saveBest(BEST_KEY, best); }
      overT += dt;
      if (overT > 1.6) { g = createRun(); overT = 0; cam.x = 0; cam.y = 3; acc = 0; lastHud = ''; }
    }
    render(now);
    updateHud();
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__turbo = { get g() { return g; }, begin, cruise, CFG, get started() { return started; } };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      canvas.remove();
      hud.remove();
    },
  };
}
