import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createGame, step, setLane, move, begin, multOf, CFG } from './burger.js';
import { createArt } from './art.js';
import { dogLook, drawHeadGear, drawBodyGear } from '../../shared/dog2d.js';

const BEST_KEY = 'doggy-adventures:burger-rain:best';
const STEP = 1 / 120;
const TAU = Math.PI * 2;

export function start(container, { exit }) {
  const L = dogLook(); // perro y disfraz de la tienda
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const audio = createAudio('burger');

  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div></div>
      <div class="hud-stats"><span data-coins></span><span data-best></span><button class="mute" data-mute title="Sonido (M)">🔊</button></div>
    </div>
    <div class="burger-score" data-score>0</div>
    <div class="burger-lives" data-lives></div>
    <div data-badges style="position:absolute;top:128px;left:0;right:0;display:flex;justify-content:center;gap:10px;pointer-events:none;font-weight:800;font-size:15px;flex-wrap:wrap"></div>
    <div class="hud-center" data-msg></div>
    <div class="touch"><div><button data-k="left">◀</button></div><div><button data-k="right">▶</button></div></div>
    <div class="hud-hint">A / D o ← → para moverte · 1 2 3 para elegir columna · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);

  // ---------- estado ----------
  let g = createGame();
  let W = 800, H = 600, dpr = 1, S = 1, VW = 800, laneW = 180, kItem = 1;
  let t = 0, acc = 0, raf = 0, deadT = 0, started = false, exiting = false;
  let best = loadBest(BEST_KEY), newRecord = false, committed = false;
  let shake = 0, flash = 0, chompT = 0, hopT = 0, faceS = 1, lastMissT = -9, lastMult = 1;
  const parts = [], pops = [], decals = [], rings = [];
  let lastHud = '';

  function commit() {
    if (committed) return;
    committed = true;
    if (g.score > best) { best = g.score; saveBest(BEST_KEY, best); newRecord = true; }
  }
  function leave() { if (exiting) return; exiting = true; commit(); exit(); }
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }
  const cx = (i) => VW / 2 + (i - 1) * laneW;

  const tripped = () => g.state === 'dead' && g.cause === 'misses';
  const canRestart = () => deadT > (tripped() ? 1.7 : 0.9);
  function restart() { g = createGame(); committed = false; newRecord = false; lastHud = ''; parts.length = 0; pops.length = 0; decals.length = 0; rings.length = 0; chompT = 0; lastMult = 1; }
  function ensureStarted() {
    audio.unlock();
    if (!started) { started = true; audio.startMusic(); }
  }
  function act(fn) {
    ensureStarted();
    if (g.state === 'dead') { if (canRestart()) restart(); return; }
    fn();
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); act(() => move(g, -1)); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); act(() => move(g, 1)); }
    else if (e.code === 'Digit1' || e.code === 'Numpad1') act(() => setLane(g, 0));
    else if (e.code === 'Digit2' || e.code === 'Numpad2') act(() => setLane(g, 1));
    else if (e.code === 'Digit3' || e.code === 'Numpad3') act(() => setLane(g, 2));
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); act(() => begin(g)); }
  }
  window.addEventListener('keydown', onKeyDown);
  // tocar una columna manda ahí a doggy
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const x = (e.clientX - canvas.getBoundingClientRect().left) / S;
    const lane = Math.max(0, Math.min(2, Math.round((x - VW / 2) / laneW + 1)));
    act(() => setLane(g, lane));
  });
  for (const [k, d] of [['left', -1], ['right', 1]]) $(`[data-k="${k}"]`).addEventListener('pointerdown', (e) => { e.preventDefault(); act(() => move(g, d)); });
  $('[data-mute]').addEventListener('click', toggleMute);

  // ---------- partículas ----------
  const mouth = () => ({ x: cx(g.dog.x), y: CFG.catchY });
  function crumbs(x, y, gold) {
    const cols = gold ? ['#ffe27a', '#fff3a0', '#ffd24a', '#fffbe0'] : ['#e0993a', '#f2b560', '#fff2cf', '#8fe05a', '#ff5a4a', '#6a3a22'];
    for (let i = 0; i < (gold ? 26 : 16); i++) parts.push({ k: 'crumb', x, y, vx: (Math.random() - 0.5) * 320, vy: -80 - Math.random() * 280, life: 0.7 + Math.random() * 0.4, max: 1.1, r: 2 + Math.random() * 3, c: cols[i % cols.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
    if (gold) for (let i = 0; i < 12; i++) parts.push({ k: 'spark', x, y, vx: (Math.random() - 0.5) * 220, vy: -Math.random() * 240, life: 0.8, max: 0.8, r: 3 + Math.random() * 4, c: '#fff6b0', rot: 0, vr: 0 });
  }
  function explode(x, y) {
    rings.push({ x, y, r: 10, life: 0.5, max: 0.5, c: '255,220,140' }, { x, y, r: 6, life: 0.8, max: 0.8, c: '255,120,40' });
    for (let i = 0; i < 34; i++) { const a = Math.random() * TAU, v = 80 + Math.random() * 420; parts.push({ k: 'fire', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.6, max: 1.1, r: 10 + Math.random() * 22, c: '', rot: 0, vr: 0 }); }
    for (let i = 0; i < 22; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 180; parts.push({ k: 'smoke', x: x + (Math.random() - 0.5) * 30, y, vx: Math.cos(a) * v * 0.5, vy: -60 - Math.random() * 120, life: 1.2 + Math.random() * 1.2, max: 2.4, r: 16 + Math.random() * 26, c: '', rot: 0, vr: 0 }); }
    for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, v = 200 + Math.random() * 520; parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 100, life: 0.5 + Math.random() * 0.5, max: 1, r: 2 + Math.random() * 3, c: '#ffd36a', rot: 0, vr: 0 }); }
  }

  // ---------- simulación ----------
  function sim() {
    t += STEP;
    step(g, STEP);
    for (const ev of g.events) {
      const x = ev.lane != null ? cx(ev.lane) : 0;
      if (ev.t === 'move') { /* sin sonido: es muy frecuente */ }
      else if (ev.t === 'catch') {
        audio.play(ev.gold ? 'golden' : 'munch'); chompT = 0.2; hopT = 0.25;
        store.addCoins(ev.pts);
        crumbs(x, CFG.catchY, ev.gold);
        pops.push({ x, y: CFG.catchY - 70, text: `+${ev.pts}`, life: 0.9, c: ev.gold ? '#ffe27a' : '#fff' });
        const m = multOf(g.streak);
        if (m > lastMult) { audio.play('power'); rings.push({ x, y: CFG.catchY, r: 10, life: 0.5, max: 0.5, c: '125,255,176' }); pops.push({ x, y: CFG.catchY - 120, text: `🔥 x${m}`, life: 1.3, c: '#7dffb0' }); }
        lastMult = m;
      } else if (ev.t === 'ice') {
        audio.play('power'); chompT = 0.2; rings.push({ x, y: CFG.catchY, r: 10, life: 0.6, max: 0.6, c: '140,215,255' });
        pops.push({ x, y: CFG.catchY - 80, text: '🧊', life: 1.2, c: '#bfeaff' });
      } else if (ev.t === 'heal') {
        audio.play('yelp'); chompT = 0.2; lastHud = ''; rings.push({ x, y: CFG.catchY, r: 10, life: 0.6, max: 0.6, c: '255,200,90' });
        pops.push({ x, y: CFG.catchY - 80, text: '🍟 +1 🍔', life: 1.2, c: '#ffe27a' });
      } else if (ev.t === 'feastStart') {
        audio.play('cheer'); flash = 0.5; pops.push({ x: VW / 2, y: 190, text: '🍔🍔🍔', life: 2, c: '#ffe27a' });
      } else if (ev.t === 'feastEnd') {
        audio.play('click');
      } else if (ev.t === 'feastDrop') {
        for (let i = 0; i < 4; i++) parts.push({ k: 'crumb', x, y: CFG.ground - 14, vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 100, life: 0.5, max: 0.5, r: 2 + Math.random() * 2, c: '#f2b560', rot: 0, vr: 6 });
      } else if (ev.t === 'streakLost') {
        audio.play('nope');
      } else if (ev.t === 'miss') {
        audio.play('splat'); lastMissT = t; shake = 0.15; lastMult = 1;
        decals.push({ k: 'splat', x, life: 4, max: 4, rot: (Math.random() - 0.5) * 0.3 });
        for (let i = 0; i < 8; i++) parts.push({ k: 'crumb', x, y: CFG.ground - 14, vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 160, life: 0.6, max: 0.6, r: 2 + Math.random() * 2.5, c: ['#e0993a', '#c4241a', '#8fe05a'][i % 3], rot: 0, vr: 6 });
        pops.push({ x, y: CFG.ground - 70, text: ev.left > 0 ? `¡${ev.left}!` : '✖', life: 1, c: '#ff6b6b' });
      } else if (ev.t === 'dud') {
        audio.play('splat');
        decals.push({ k: 'dud', x, life: 3, max: 3, rot: 0 });
        for (let i = 0; i < 6; i++) parts.push({ k: 'smoke', x, y: CFG.ground - 20, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, life: 0.9, max: 0.9, r: 8 + Math.random() * 8, c: '', rot: 0, vr: 0 });
      } else if (ev.t === 'bomb') {
        audio.play('boom'); shake = 0.7; flash = 1; deadT = 0; commit();
        const m = mouth(); explode(m.x, m.y);
        decals.push({ k: 'scorch', x: m.x, life: 6, max: 6, rot: 0 });
        setTimeout(() => { if (!exiting) audio.play('fall'); if (newRecord) audio.play('record'); }, 350);
      }
    }
    g.events.length = 0;
    if (g.state === 'dead') {
      if (g.cause === 'misses' && deadT === 0) { audio.play('gameover'); shake = 0.3; commit(); if (newRecord) audio.play('record'); }
      if (tripped() && deadT < 0.85 && deadT + STEP >= 0.85) { audio.play('splat'); shake = 0.35; const m = cx(g.dog.x); for (let i = 0; i < 16; i++) parts.push({ k: 'smoke', x: m + 40 * Math.sign(g.dog.face || 1) + (Math.random() - 0.5) * 50, y: CFG.ground + 6, vx: (Math.random() - 0.5) * 140, vy: -20 - Math.random() * 50, life: 0.8, max: 0.8, r: 8 + Math.random() * 9, c: '', rot: 0, vr: 0 }); }
      deadT += STEP;
    }
    chompT = Math.max(0, chompT - STEP); hopT = Math.max(0, hopT - STEP);
    // chispas de la mecha
    if (g.state === 'play') for (const it of g.items) if (it.kind === 'bomb' && Math.random() < 0.5) { const p = fuseTipAt(it); parts.push({ k: 'spark', x: p.x, y: p.y, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 80, life: 0.3, max: 0.3, r: 1.5 + Math.random() * 1.5, c: Math.random() < 0.5 ? '#ffd36a' : '#ff8a3a', rot: 0, vr: 0 }); }
  }
  function fuseTipAt(it) {
    const k = kItem * 0.9, a = itemRot(it), ox = (art.fuseTip.x - 38) * k, oy = (art.fuseTip.y - 58) * k;
    return { x: cx(it.lane) + ox * Math.cos(a) - oy * Math.sin(a), y: it.y + ox * Math.sin(a) + oy * Math.cos(a) };
  }
  const itemRot = (it) => (it.kind === 'bomb' ? Math.sin(t * 5 + it.seed * 9) * 0.12 : Math.sin(t * 2.6 + it.seed * 9) * 0.22 + it.rot * 0.35);

  // ---------- tamaño ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    S = H / CFG.H; VW = W / S;
    laneW = Math.max(96, Math.min(190, VW / 3.3));
    kItem = Math.min(1, laneW / 112);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------- arte y ciclo de día ----------
  const art = createArt();
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const KF = [ // hora (0–1), cielo arriba / medio / abajo, velo de color sobre el paisaje, cuánto de noche es
    [0.0, '#4fb3ee', '#b5e4ff', '#ffeccc', [255, 255, 255, 0], 0],
    [0.3, '#3f86d6', '#f2b27c', '#ffd592', [255, 160, 80, 0.14], 0],
    [0.5, '#34407f', '#a2487a', '#f2905e', [130, 60, 120, 0.3], 0.15],
    [0.7, '#0d1438', '#243474', '#4a4c96', [16, 24, 70, 0.5], 1],
    [0.88, '#1f2a60', '#6a5a9a', '#f0a68a', [150, 110, 170, 0.26], 0.45],
    [1.0, '#4fb3ee', '#b5e4ff', '#ffeccc', [255, 255, 255, 0], 0],
  ].map(([h, a, b, c, ov, n]) => ({ h, top: hex(a), mid: hex(b), low: hex(c), ov, night: n }));
  let tod = 0, todLock = null, sky = null, night = 0;
  function skyAt(h) {
    let i = 0; while (i < KF.length - 2 && h > KF[i + 1].h) i++;
    const a = KF[i], b = KF[i + 1], f = Math.max(0, Math.min(1, (h - a.h) / (b.h - a.h)));
    return { top: mix(a.top, b.top, f), mid: mix(a.mid, b.mid, f), low: mix(a.low, b.low, f), ov: mix(a.ov, b.ov, f), night: a.night + (b.night - a.night) * f };
  }
  sky = skyAt(0);
  const wrap = (x, span) => ((x % span) + span) % span;
  const gingham = ctx.createPattern(art.gingham.c, 'repeat');
  gingham.setTransform(new DOMMatrix().scale(1 / 3, 1 / 3)); // el sprite está al triple de resolución
  const gy0 = CFG.ground;

  const cloudDefs = Array.from({ length: 6 }, (_, i) => ({ x: art.rnd() * 1600, y: 30 + art.rnd() * 190, s: 0.7 + art.rnd() * 0.9, v: 4 + art.rnd() * 8, n: i }));
  const birds = Array.from({ length: 5 }, () => ({ x: art.rnd() * 1600, y: 60 + art.rnd() * 150, s: 0.6 + art.rnd(), v: 26 + art.rnd() * 18, p: art.rnd() * 6 }));
  const trees = Array.from({ length: 18 }, (_, i) => ({ x: i * 112 + art.rnd() * 50, n: Math.floor(art.rnd() * 3), s: 0.55 + art.rnd() * 0.45 }));
  const flies = Array.from({ length: 16 }, () => ({ x: art.rnd(), y: art.rnd(), s: 0.5 + art.rnd(), p: art.rnd() * 6 }));

  function cloud(c, a = 1) {
    const x = wrap(c.x + t * c.v, VW + 400) - 200, y = c.y, s = c.s;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(s, s);
    const dim = 1 - night * 0.55;
    for (const [px, py, r] of [[0, 0, 26], [28, -10, 32], [62, -2, 28], [90, 4, 22], [40, 8, 30]]) {
      const gr = ctx.createRadialGradient(px - r * 0.3, py - r * 0.4, 2, px, py, r);
      gr.addColorStop(0, `rgba(${255 * dim | 0},${255 * dim | 0},${255 * dim | 0},1)`); gr.addColorStop(1, `rgba(${(214 - night * 90) | 0},${(226 - night * 90) | 0},${(244 - night * 70) | 0},1)`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function background() {
    const gr = ctx.createLinearGradient(0, -20, 0, gy0);
    gr.addColorStop(0, rgb(sky.top)); gr.addColorStop(0.55, rgb(sky.mid)); gr.addColorStop(1, rgb(sky.low));
    ctx.fillStyle = gr; ctx.fillRect(0, -40, VW, gy0 + 60);
    if (night > 0.02) for (const s of art.stars) { ctx.fillStyle = `rgba(255,255,255,${night * (0.4 + 0.55 * Math.sin(t * 2 + s.p))})`; ctx.fillRect(s.x * VW, s.y * (gy0 - 140), s.r, s.r); }
    // sol y luna en arco
    const sunA = (tod * 1.0) * TAU;
    const sx = VW * 0.5 + Math.cos(Math.PI - ((tod + 0.05) % 1) * Math.PI * 1.9) * VW * 0.42, sy = 360 - Math.sin(((tod + 0.05) % 1) * Math.PI * 1.9) * 300;
    if (night < 0.6) {
      const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 170); sg.addColorStop(0, `rgba(255,240,180,${0.55 * (1 - night)})`); sg.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx - 170, sy - 170, 340, 340);
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, TAU); ctx.fill();
    }
    if (night > 0.3) {
      const mx = VW * 0.78, my = 100 + (1 - night) * 80;
      const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 120); mg.addColorStop(0, `rgba(210,225,255,${0.4 * night})`); mg.addColorStop(1, 'rgba(210,225,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - 120, my - 120, 240, 240);
      ctx.fillStyle = `rgba(244,242,226,${night})`; ctx.beginPath(); ctx.arc(mx, my, 26, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(210,208,190,${night})`; for (const [dx, dy, r] of [[-8, -5, 5], [7, 5, 4], [-3, 11, 3]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, TAU); ctx.fill(); }
    }
    for (const c of cloudDefs.slice(0, 3)) cloud(c, 0.9);
    // pájaros
    ctx.strokeStyle = `rgba(40,40,60,${0.7 - night * 0.5})`; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (const b of birds) { const x = wrap(b.x + t * b.v, VW + 200) - 100, f = Math.sin(t * 8 + b.p) * 5 * b.s; ctx.beginPath(); ctx.moveTo(x - 9 * b.s, b.y + f); ctx.quadraticCurveTo(x - 4 * b.s, b.y - 4 * b.s, x, b.y); ctx.quadraticCurveTo(x + 4 * b.s, b.y - 4 * b.s, x + 9 * b.s, b.y + f); ctx.stroke(); }
    // lomas lejanas
    const hill = (base, amp, ph, w, col1, col2) => {
      const hg = ctx.createLinearGradient(0, base - amp, 0, gy0); hg.addColorStop(0, col1); hg.addColorStop(1, col2);
      ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(0, gy0);
      for (let x = 0; x <= VW + 10; x += 10) ctx.lineTo(x, base - amp * (0.55 * Math.sin(x / w + ph) + 0.3 * Math.sin(x / (w * 0.43) + ph * 2) + 0.15 * Math.sin(x / (w * 0.2) + ph * 3)));
      ctx.lineTo(VW + 10, gy0); ctx.closePath(); ctx.fill();
    };
    hill(gy0 - 120, 70, 1.2, 190, '#9fc4d9', '#86b3c4');
    hill(gy0 - 70, 56, 3.1, 140, '#7bc47a', '#5aa85a');
    windmill(VW * 0.2, gy0 - 118);
    // hilera de árboles
    for (const tr of trees) { const x = tr.x * (VW / 2000 + 0.5) - 60, sprite = art.trees[tr.n]; ctx.drawImage(sprite.c, x, gy0 - 8 - 170 * tr.s * 0.78, 130 * tr.s * 0.78, 170 * tr.s * 0.78); }
  }
  function windmill(x, y) {
    ctx.save(); ctx.translate(x, y);
    const dim = 1 - night * 0.4;
    ctx.fillStyle = `rgb(${236 * dim | 0},${228 * dim | 0},${210 * dim | 0})`; ctx.beginPath(); ctx.moveTo(-14, 66); ctx.lineTo(-8, 8); ctx.lineTo(8, 8); ctx.lineTo(14, 66); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgb(${200 * dim | 0},${70 * dim | 0},${60 * dim | 0})`; ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(0, -8); ctx.lineTo(11, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgb(${120 * dim | 0},${80 * dim | 0},${50 * dim | 0})`; ctx.fillRect(-4, 48, 8, 18);
    ctx.translate(0, 4); ctx.rotate(t * 0.5);
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = `rgba(${250 * dim | 0},${244 * dim | 0},${230 * dim | 0},0.95)`; ctx.fillRect(3, -3, 46, 8); ctx.fillStyle = `rgba(${150 * dim | 0},${110 * dim | 0},${70 * dim | 0},1)`; ctx.fillRect(3, -4, 46, 1.6); }
    ctx.fillStyle = '#6a4a2a'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function ground() {
    // pasto
    const gg = ctx.createLinearGradient(0, gy0 - 6, 0, CFG.H + 40);
    gg.addColorStop(0, '#6cd35a'); gg.addColorStop(0.12, '#45b13c'); gg.addColorStop(1, '#2b7a2a');
    ctx.fillStyle = gg; ctx.fillRect(0, gy0 - 6, VW, CFG.H - gy0 + 90);
    ctx.fillStyle = '#ffffff18'; for (let i = 0; i < 6; i++) ctx.fillRect(0, gy0 + 6 + i * 14, VW, 5);
    // un mantel de picnic por columna (con perspectiva)
    for (let i = 0; i < 3; i++) {
      const x = cx(i), tw = laneW - 26, bw = laneW - 4, y0 = gy0 + 3, y1 = CFG.H + 20;
      ctx.save();
      ctx.fillStyle = '#00000030'; ctx.beginPath(); ctx.moveTo(x - tw / 2 + 4, y0 + 4); ctx.lineTo(x + tw / 2 + 4, y0 + 4); ctx.lineTo(x + bw / 2 + 4, y1); ctx.lineTo(x - bw / 2 + 4, y1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - tw / 2, y0); ctx.lineTo(x + tw / 2, y0); ctx.lineTo(x + bw / 2, y1); ctx.lineTo(x - bw / 2, y1); ctx.closePath(); ctx.clip();
      ctx.fillStyle = gingham; ctx.fillRect(x - bw / 2, y0, bw, y1 - y0);
      const sh = ctx.createLinearGradient(0, y0, 0, y1); sh.addColorStop(0, 'rgba(0,0,0,0.28)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.12)'); ctx.fillStyle = sh; ctx.fillRect(x - bw / 2, y0, bw, y1 - y0);
      const act = Math.max(0, 1 - Math.abs(g.dog.x - i) * 1.2);
      if (act > 0) { ctx.fillStyle = `rgba(255,240,170,${0.22 * act})`; ctx.fillRect(x - bw / 2, y0, bw, y1 - y0); }
      ctx.restore();
      ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - tw / 2, y0); ctx.lineTo(x + tw / 2, y0); ctx.stroke();
    }
    // marcas de lo que pasó en el piso
    for (const d of decals) {
      const a = Math.min(1, d.life / 1.2) * (d.k === 'scorch' ? 0.6 : 0.9), x = d.x, y = gy0 + 22;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(d.rot);
      if (d.k === 'splat') {
        ctx.save(); ctx.scale(kItem * 0.9, kItem * 0.28); ctx.drawImage(art.burger.c, -48, -42, 96, 84); ctx.restore();
        ctx.fillStyle = '#c4241a'; ctx.beginPath(); ctx.ellipse(10, 4, 18, 4, 0.1, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = d.k === 'scorch' ? '#1a1410' : '#3a3d48'; ctx.beginPath(); ctx.ellipse(0, 0, d.k === 'scorch' ? 56 : 20, d.k === 'scorch' ? 12 : 5, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function stakesAndLights() {
    // postes entre columnas y guirnalda de luces
    const xs = [cx(0) - laneW / 2, cx(0) + laneW / 2, cx(1) + laneW / 2, cx(2) + laneW / 2];
    const lit = night > 0.25 ? night : 0;
    for (const x of xs) {
      const pg = ctx.createLinearGradient(x - 4, 0, x + 4, 0); pg.addColorStop(0, '#9a6a3a'); pg.addColorStop(1, '#5e3a1c');
      ctx.fillStyle = pg; ctx.fillRect(x - 3.5, gy0 - 250, 7, 258);
      ctx.fillStyle = '#00000033'; ctx.beginPath(); ctx.ellipse(x, gy0 + 8, 11, 3, 0, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const x0 = xs[i], x1 = xs[i + 1], y0 = gy0 - 244;
      ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, y0 + 30, x1, y0); ctx.stroke();
      for (let k = 1; k <= 5; k++) {
        const f = k / 6, bx = x0 + (x1 - x0) * f, by = y0 + 2 * f * (1 - f) * 30 + 5;
        const col = ['#ff4d6d', '#ffd23f', '#4dd0ff', '#7bd88f', '#ff9a3d'][(k + i) % 5];
        if (lit > 0) { const gl = ctx.createRadialGradient(bx, by, 0, bx, by, 22); gl.addColorStop(0, col + 'aa'); gl.addColorStop(1, col + '00'); ctx.fillStyle = gl; ctx.globalAlpha = lit; ctx.fillRect(bx - 22, by - 22, 44, 44); ctx.globalAlpha = 1; }
        ctx.fillStyle = col; ctx.globalAlpha = 0.55 + lit * 0.45; ctx.beginPath(); ctx.arc(bx, by, 3.6, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }

  // ---------- el perro ----------
  function drawDog(px) {
    const d = g.dog, dead = g.state === 'dead', bombed = dead && g.cause === 'bombs';
    const trip = dead && !bombed, tt = deadT;
    const run = trip && tt < 0.5 ? 1 : Math.min(1, Math.abs(d.vx) / 3), ph = trip ? tt * 34 : t * 20;
    // se tropieza: tambalea, se va de cara y rebota un poco contra el piso
    let tilt = 0;
    if (trip) {
      if (tt < 0.3) tilt = Math.sin(tt * 38) * 0.07 + tt * 0.35;
      else if (tt < 0.85) { const u = (tt - 0.3) / 0.55; tilt = 0.1 + 1.38 * u * u; }
      else { const u = tt - 0.85; tilt = 1.48 - 0.12 * Math.abs(Math.sin(u * 11)) * Math.exp(-u * 4.5); }
    }
    faceS += (d.face - faceS) * 0.55;
    const f = Math.abs(faceS) < 0.25 ? 0.25 * Math.sign(faceS || 1) : faceS;
    const hop = hopT > 0 ? Math.sin((hopT / 0.25) * Math.PI) * 9 : 0;
    const open = dead ? 0.15 : chompT > 0 ? 0.55 * (1 - chompT / 0.2) * 0.5 : 0.52 + Math.sin(t * 6) * 0.05;
    const cap = (x1, y1, x2, y2, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    ctx.save();
    ctx.translate(px - 28 * f, gy0 - hop); ctx.scale(f, 1);
    if (bombed) ctx.rotate(0.08);
    else if (trip) { ctx.translate(-12, 0); ctx.rotate(tilt); ctx.translate(12, 0); }
    // cola
    ctx.strokeStyle = L.tail || L.c(-0.18); ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-22, -38); ctx.quadraticCurveTo(-42, -40, -47 + Math.sin(t * (dead ? 2 : 12)) * 5, -58); ctx.stroke();
    // patas de atrás
    for (let k = 0; k < 2; k++) {
      const sw = Math.sin(ph + k * Math.PI) * run * 9, lift = Math.cos(ph + k * Math.PI) > 0 ? run * 6 : 0;
      const hx = -16 + k * 10, fx = -20 + k * 15 + sw, fy = -5 - lift;
      cap(hx, -36, fx, fy, 12, k ? L.c(-0.08) : L.c(-0.3));
      ctx.fillStyle = L.c(-0.62); ctx.beginPath(); ctx.ellipse(fx + 4, fy + 1, 10, 5.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = L.c(-0.35); for (const dx of [0, 4, 8]) { ctx.beginPath(); ctx.arc(fx + dx + 1, fy + 3.5, 1.4, 0, TAU); ctx.fill(); }
    }
    // pancho: el pan atrás del cuerpo
    ctx.save(); ctx.translate(-6, -62); ctx.rotate(-1.1); drawBodyGear(ctx, L, 0, 0, 46, 18, false); ctx.restore();
    // torso (parado de manos, como pidiendo)
    const tg = ctx.createLinearGradient(-26, 0, 22, 0); tg.addColorStop(0, L.c(-0.34)); tg.addColorStop(0.45, L.base); tg.addColorStop(0.75, L.c(0.14)); tg.addColorStop(1, L.c(-0.05));
    cap(-17, -36, 6, -88, 34, tg);
    cap(-4, -44, 15, -82, 13, L.belly);
    ctx.strokeStyle = L.c(-0.5) + '40'; ctx.lineWidth = 1; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-22 + i * 3.6, -46 - i * 6.5); ctx.lineTo(-17 + i * 3.6, -42 - i * 6.5); ctx.stroke(); }
    ctx.save(); ctx.translate(-6, -62); ctx.rotate(-1.1); drawBodyGear(ctx, L, 0, 0, 46, 18, true); ctx.restore();
    // patitas de adelante, levantadas
    const bob = Math.sin(t * 7) * 2;
    cap(9, -66, 32, -76 + bob, 10, L.c(-0.1));
    ctx.fillStyle = L.belly; ctx.beginPath(); ctx.ellipse(34, -77 + bob, 6.4, 5.4, 0.2, 0, TAU); ctx.fill();
    cap(4, -58, 28, -62 + bob, 10, L.c(-0.3));
    ctx.fillStyle = L.c(0.05); ctx.beginPath(); ctx.ellipse(30, -62 + bob, 6.2, 5.2, 0.2, 0, TAU); ctx.fill();
    // collar con chapita
    cap(-9, -84, 19, -92, 7, '#ff0068'); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(21, -86 + Math.sin(t * 9) * 0.8, 3.4, 0, TAU); ctx.fill();
    // cabeza
    const hg = ctx.createRadialGradient(8, -108, 2, 12, -102, 17); hg.addColorStop(0, L.c(0.2)); hg.addColorStop(1, L.c(-0.12));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(12, -102, 15, 0, TAU); ctx.fill();
    // boca abierta, lengua y mandíbula
    const sa = -1.0;
    ctx.save(); ctx.translate(21, -113); ctx.rotate(sa + open * 0.6);
    ctx.fillStyle = '#5a1420'; ctx.beginPath(); ctx.ellipse(10, 0, 13, 6.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e9707f'; ctx.beginPath(); ctx.ellipse(8, 2.2, 8, 3, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(21, -113); ctx.rotate(sa + open);
    const jg = ctx.createLinearGradient(0, -4, 0, 6); jg.addColorStop(0, L.belly); jg.addColorStop(1, L.c(-0.1));
    ctx.fillStyle = jg; ctx.beginPath(); ctx.ellipse(11, 3, 13, 5, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(26, -121); ctx.rotate(sa);
    const sg = ctx.createLinearGradient(0, -8, 0, 6); sg.addColorStop(0, L.belly); sg.addColorStop(1, L.c(-0.08));
    ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(0, -2, 14, 7.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = L.nose; ctx.beginPath(); ctx.ellipse(13, -2, 4.4, 3.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff88'; ctx.beginPath(); ctx.arc(12, -3.4, 1.1, 0, TAU); ctx.fill();
    ctx.restore();
    // ojo: mira lo que cae
    let gx = 0, gyy = -1.5;
    if (!dead) { const it = g.items.filter((q) => q.y < CFG.catchY).sort((a, b) => b.y - a.y)[0]; if (it) { gx = Math.max(-1.5, Math.min(2, ((cx(it.lane) - px) / 60) * f)); gyy = -2.2; } }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(17, -108, 4.6, 4.9, 0, 0, TAU); ctx.fill();
    if (bombed) { ctx.strokeStyle = '#222'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(14.5, -110.5); ctx.lineTo(19.5, -105.5); ctx.moveTo(19.5, -110.5); ctx.lineTo(14.5, -105.5); ctx.stroke(); }
    else if (dead) { ctx.strokeStyle = '#222'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(17, -107, 3.4, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.ellipse(20, -100 + (deadT * 18) % 14, 1.4, 2.4, 0, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = '#5a2e12'; ctx.beginPath(); ctx.arc(18 + gx, -108 + gyy, 2.9, 0, TAU); ctx.fill(); ctx.fillStyle = '#0c0a10'; ctx.beginPath(); ctx.arc(18.4 + gx, -108 + gyy, 1.7, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(17.4 + gx, -109.4 + gyy, 0.9, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = L.c(-0.5); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(11, -116 + (dead ? 3 : 0)); ctx.quadraticCurveTo(17, -118 - (dead ? 0 : 1.5), 22, -114); ctx.stroke();
    // bigotes
    ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 0.8; for (const dy of [-1, 2]) { ctx.beginPath(); ctx.moveTo(30, -124 + dy); ctx.lineTo(40 + dy, -131 + dy * 2); ctx.stroke(); }
    // oreja que se mueve con la carrera
    ctx.save(); ctx.translate(5, -108); ctx.rotate(0.25 + Math.sin(t * 7) * 0.06 + d.vx * 0.04 * f);
    const eg = ctx.createLinearGradient(-6, -4, 6, 24); eg.addColorStop(0, L.c(-0.22)); eg.addColorStop(1, L.c(-0.55));
    ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(-2, 11, 7, 15, 0.1, 0, TAU); ctx.fill(); ctx.restore();
    // disfraz
    ctx.save(); ctx.translate(12, -102); ctx.rotate(-0.4); drawHeadGear(ctx, L, 0, 0, 13, t); ctx.restore();
    // hollín y estrellitas si le explotó
    if (bombed) {
      ctx.fillStyle = 'rgba(20,14,10,0.42)'; ctx.beginPath(); ctx.ellipse(16, -104, 18, 20, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) { const a = t * 3 + i * 1.57; ctx.fillStyle = '#ffd23f'; ctx.font = '16px system-ui'; ctx.textAlign = 'center'; ctx.fillText('★', 14 + Math.cos(a) * 24, -132 + Math.sin(a) * 7); }
    }
    ctx.restore();
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(px - 2, gy0 + 4, 40 - hop * 0.6, 7, 0, 0, TAU); ctx.fill();
  }

  // ---------- cosas que caen ----------
  function drawItem(it) {
    const x = cx(it.lane), k = kItem;
    const prog = Math.max(0, Math.min(1, it.y / gy0));
    // sombra en el piso: avisa en qué columna cae y qué es
    const sx = 18 + 30 * prog, bomb = it.kind === 'bomb';
    ctx.fillStyle = bomb ? `rgba(120,10,10,${0.18 + prog * 0.35})` : `rgba(0,0,0,${0.1 + prog * 0.28})`;
    ctx.beginPath(); ctx.ellipse(x, gy0 + 20, sx * k, sx * 0.22 * k, 0, 0, TAU); ctx.fill();
    if (bomb && prog > 0.12) { ctx.strokeStyle = `rgba(255,60,40,${0.2 + 0.35 * Math.abs(Math.sin(t * 8))})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, gy0 + 20, (sx + 4) * k, (sx * 0.22 + 2) * k, 0, 0, TAU); ctx.stroke(); }
    // estela por la velocidad
    ctx.save(); ctx.translate(x, it.y); ctx.rotate(itemRot(it));
    if (it.kind === 'ice' || it.kind === 'fries') {
      const ice = it.kind === 'ice', c = ice ? '140,215,255' : '255,200,90';
      const gl = ctx.createRadialGradient(0, 0, 8, 0, 0, 70 * k); gl.addColorStop(0, `rgba(${c},0.6)`); gl.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = gl; ctx.fillRect(-70 * k, -70 * k, 140 * k, 140 * k);
      ctx.fillStyle = `rgba(${c},0.35)`; ctx.strokeStyle = `rgba(${c},0.95)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 32 * k, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.font = `${Math.round(40 * k)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(ice ? '🧊' : '🍟', 0, 2); ctx.textBaseline = 'alphabetic';
    } else if (bomb) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 12 + it.seed * 5);
      const gl = ctx.createRadialGradient(0, 0, 10, 0, 0, 80 * k); gl.addColorStop(0, `rgba(255,70,40,${0.25 + 0.2 * pulse})`); gl.addColorStop(1, 'rgba(255,70,40,0)');
      ctx.fillStyle = gl; ctx.fillRect(-80 * k, -80 * k, 160 * k, 160 * k);
      ctx.scale(k * 0.9, k * 0.9); ctx.drawImage(art.bomb.c, -38, -58, 76, 96);
    } else {
      if (it.gold) { const gl = ctx.createRadialGradient(0, 0, 10, 0, 0, 90 * k); gl.addColorStop(0, 'rgba(255,230,120,0.6)'); gl.addColorStop(1, 'rgba(255,230,120,0)'); ctx.fillStyle = gl; ctx.fillRect(-90 * k, -90 * k, 180 * k, 180 * k); }
      ctx.scale(k, k); ctx.drawImage((it.gold ? art.gold : art.burger).c, -48, -42, 96, 84);
    }
    ctx.restore();
    if (it.gold) for (let i = 0; i < 3; i++) { const a = t * 3 + i * 2.1 + it.seed * 6, r = 36 * k; ctx.fillStyle = `rgba(255,252,200,${0.5 + 0.5 * Math.sin(t * 9 + i)})`; ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✦', x + Math.cos(a) * r, it.y + Math.sin(a) * r * 0.8); }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.scale(S, S);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
    background();
    // velo de color del momento del día sobre el paisaje
    ctx.fillStyle = rgb(sky.ov, sky.ov[3]); ctx.fillRect(0, -40, VW, gy0 + 60);
    ground();
    stakesAndLights();
    for (const it of g.items) drawItem(it);
    drawDog(cx(g.dog.x));
    // partículas
    for (const q of parts) {
      const k = 1 - q.life / q.max;
      if (q.k === 'crumb') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = Math.min(1, q.life * 3); ctx.fillStyle = q.c; ctx.beginPath(); ctx.ellipse(0, 0, q.r, q.r * 0.6, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      else if (q.k === 'spark') { ctx.globalAlpha = Math.min(1, q.life * 3); ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1 - k * 0.5), 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      else if (q.k === 'fire') { const gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r * (0.6 + k)); gr.addColorStop(0, `rgba(255,${240 - k * 120 | 0},${160 - k * 140 | 0},${0.9 * (1 - k)})`); gr.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gr; ctx.fillRect(q.x - q.r * 2, q.y - q.r * 2, q.r * 4, q.r * 4); }
      else if (q.k === 'smoke') { ctx.fillStyle = `rgba(${60 + k * 40 | 0},${58 + k * 40 | 0},${64 + k * 40 | 0},${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (0.6 + k), 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (const r of rings) { const k = 1 - r.life / r.max; ctx.strokeStyle = `rgba(${r.c},${0.8 * (1 - k)})`; ctx.lineWidth = 6 * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r + k * 190, 0, TAU); ctx.stroke(); }
    // luciérnagas de noche
    if (night > 0.3) for (const f of flies) { const x = wrap(f.x * VW + Math.sin(t * 0.5 * f.s + f.p) * 40, VW), y = 330 + f.y * 170 + Math.sin(t * 0.9 * f.s + f.p * 2) * 20, a = night * (0.4 + 0.6 * Math.abs(Math.sin(t * 2 * f.s + f.p))); const fg = ctx.createRadialGradient(x, y, 0, x, y, 9); fg.addColorStop(0, `rgba(220,255,140,${a})`); fg.addColorStop(1, 'rgba(220,255,140,0)'); ctx.fillStyle = fg; ctx.fillRect(x - 9, y - 9, 18, 18); }
    // pasto de adelante, que se mece
    for (let kx = -1; kx * 300 < VW + 300; kx++) { ctx.save(); ctx.translate(kx * 300, CFG.H - 10); ctx.transform(1, 0, Math.sin(t * 2 + kx) * 0.06, 1, 0, 0); ctx.drawImage(art.blades.c, 0, -24, 300, 34); ctx.restore(); }
    for (const q of pops) { ctx.font = '800 28px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 1.5)); ctx.fillStyle = q.c; ctx.strokeStyle = '#0007'; ctx.lineWidth = 4; ctx.strokeText(q.text, q.x, q.y); ctx.fillText(q.text, q.x, q.y); }
    ctx.globalAlpha = 1;
    ctx.restore();
    // viñeta y destello
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (g.slow > 0) { ctx.fillStyle = `rgba(150,215,255,${Math.min(0.18, g.slow * 0.12)})`; ctx.fillRect(0, 0, W, H); }
    if (g.feast > 0) { const fv = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); fv.addColorStop(0, 'rgba(255,210,80,0)'); fv.addColorStop(1, `rgba(255,190,40,${0.25 + 0.1 * Math.sin(t * 6)})`); ctx.fillStyle = fv; ctx.fillRect(0, 0, W, H); }
    if (flash > 0) { ctx.fillStyle = `rgba(255,240,210,${flash * 0.75})`; ctx.fillRect(0, 0, W, H); }
    if (t - lastMissT < 0.25) { ctx.fillStyle = `rgba(255,40,40,${(0.25 - (t - lastMissT)) * 0.9})`; ctx.fillRect(0, 0, W, H); }
  }

  function fx(dt) {
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 2.2);
    const target = todLock ?? ((g.score / 45) % 1);
    const diff = ((target - tod + 1.5) % 1) - 0.5;
    tod = wrap(tod + diff * Math.min(1, dt * (todLock != null ? 20 : 0.9)), 1);
    sky = skyAt(tod); night = sky.night;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      q.vy += (q.k === 'smoke' ? -20 : q.k === 'fire' ? 30 : 700) * dt; if (q.k !== 'crumb' && q.k !== 'spark') { q.vx *= 1 - dt * 1.2; }
      if (q.life <= 0) parts.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]; q.life -= dt; q.y -= 46 * dt; if (q.life <= 0) pops.splice(i, 1); }
    for (let i = decals.length - 1; i >= 0; i--) { decals[i].life -= dt; if (decals[i].life <= 0) decals.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].life -= dt; if (rings[i].life <= 0) rings.splice(i, 1); }
  }

  // ---------- HUD ----------
  function updateHud() {
    const shownBest = Math.max(best, g.score);
    const showPanel = g.state === 'dead' && (g.cause === 'bombs' || deadT > 1.2), again = g.state === 'dead' && canRestart();
    const sig = `${g.state}|${g.cause}|${g.score}|${g.misses}|${shownBest}|${newRecord}|${store.coins()}|${showPanel}|${again}|${g.streak}|${Math.ceil(g.slow)}|${Math.ceil(g.feast)}|${g.bestStreak}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = g.state === 'ready' ? '' : g.score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    const mult = multOf(g.streak), pill = (bg, inner) => `<span style="background:${bg};color:#fff;border-radius:14px;padding:3px 12px">${inner}</span>`;
    $('[data-badges]').innerHTML = g.state !== 'play' ? '' :
      (g.streak >= 3 ? pill('#0b6b3acc', `🔥 <span>Racha</span> ${g.streak} · x${mult}`) : '') +
      (g.feast > 0 ? pill('#9a6b00cc', `🍔 <span>¡Banquete!</span> ${Math.ceil(g.feast)}s`) : '') +
      (g.slow > 0 ? pill('#0a5d86cc', `🧊 <span>Hielo</span> ${Math.ceil(g.slow)}s`) : '');
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    $('[data-lives]').innerHTML = Array.from({ length: CFG.maxMisses }, (_, i) => `<span class="bl ${i < CFG.maxMisses - g.misses ? 'on' : 'off'}">🍔</span>`).join('');
    let msg = '';
    if (g.state === 'ready') {
      msg = `<h1>Lluvia de hamburguesas</h1>
        <p>Movete entre las 3 columnas y atrapá con la boca las hamburguesas que caen del cielo.</p>
        <p class="dim">Si se te caen 5 hamburguesas quedás eliminado. ¡Y cuidado con las bombas: si atrapás una, también!</p>
        <p class="dim">Atrapá seguidas sin fallar para subir el multiplicador. El 🧊 frena la lluvia, las 🍟 te devuelven una vida y cada tanto llega un banquete bonus.</p>
        <p class="dim">Tocá una columna o apretá ← → para empezar</p>`;
    } else if (showPanel) {
      msg = `<h1>${g.cause === 'bombs' ? '¡BOOM!' : '¡Se cayeron 5 hamburguesas!'}</h1>
        <p>${g.cause === 'bombs' ? 'Atrapaste una bomba.' : ''}</p>
        ${g.bestStreak >= 3 ? `<p class="dim"><span>Mejor racha</span> ${g.bestStreak}</p>` : ''}
        <p>${newRecord ? '<b>¡Nuevo récord!</b> ' : ''}${g.score} <span>puntos</span> · <span>🏆 Récord ${best}</span></p>
        ${again ? '<p class="dim">Tocá para volver a intentar</p>' : ''}`;
    }
    $('[data-msg]').innerHTML = msg ? `<div class="flap-panel burger-panel">${msg}</div>` : '';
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
  if (import.meta.env.DEV) window.__burger = { get g() { return g; }, act, setLane: (l) => act(() => setLane(g, l)), lockTod(v) { todLock = v; }, restart };

  // tocar en cualquier lado después de perder reinicia
  hud.querySelector('[data-msg]').addEventListener('pointerdown', (e) => { e.preventDefault(); act(() => {}); });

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
