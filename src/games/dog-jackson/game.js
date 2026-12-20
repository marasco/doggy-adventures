import { settings } from '../../shared/settings.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { BPM, STEP, LENGTH, FALL, DIRS, WINDOWS, createDance, press, update, summary, sectionAt, activateFever, FEVER_LEN, FULL_COMBO_BONUS, RUN_BONUS } from './dance.js';
import { createSong } from './song.js';
import { lyricAt } from './vocal.js';
import { POSES, LIGHT_COLORS, setStageDpr, drawBackdrop, drawFog, drawSpot, drawReflection, drawVignette, drawAudience, drawDancer, drawDrummer, drawGuitarist, drawPianist } from './stage.js';

const BEST_KEY = 'doggy-adventures:dogjackson:best';
const COMBO_KEY = 'doggy-adventures:dogjackson:bestcombo'; // el mejor combo de todos los tiempos
const GOLD = '#ffd23f';
const LEAD = 1.2; // segundos entre apretar y que arranque la canción
const BEAT = 60 / BPM;
const END_DELAY = 7;
const COLORS = { left: '#ff3d9a', down: '#3dd9ff', up: '#7dff6a', right: '#ffb02e' };
const ROT = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };
const LABEL = { perfect: '¡PERFECTO!', great: '¡Genial!', ok: 'Bien', miss: 'Fallaste' };
const pad = (n, k) => String(Math.max(0, Math.floor(n))).padStart(k, '0');
const TAU = Math.PI * 2;
const rrect = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

export function start(container, { exit }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const g = createDance();
  let W = 800, H = 600, dpr = 1;

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>000000</span><small data-best>puntos</small></div>
      <div class="hud-stats"><span data-prog>🎵 0%</span><button class="mute" data-mute title="Sonido (M)">🔊</button></div>
    </div>
    <div class="hud-center" data-msg></div>
    <div data-fever style="position:absolute;left:16px;bottom:34px;width:min(230px,38vw);pointer-events:none;font:800 13px system-ui,sans-serif;color:#fff;text-shadow:0 1px 4px #000">
      <div style="display:flex;justify-content:space-between;gap:8px"><span data-fever-label>🔥 Fiebre</span><span data-fever-hint style="color:${'#ffd23f'}"></span></div>
      <div style="height:9px;margin-top:3px;border-radius:6px;background:rgba(255,255,255,0.18);overflow:hidden"><div data-fever-bar style="height:100%;width:0;background:linear-gradient(90deg,#ff3d9a,#ffd23f)"></div></div>
    </div>
    <div data-toast style="position:absolute;left:0;top:34%;width:calc(100% - min(400px,34%));text-align:center;pointer-events:none;font:800 min(6vw,34px) system-ui,sans-serif;color:#ffd23f;text-shadow:0 2px 10px #000,0 0 18px #ff9d00;opacity:0;transition:opacity .25s"></div>
    <div class="hud-hint">← ↓ ↑ → (o A S W D) cuando las flechas lleguen a la cuerda · en celular o tableta deslizá el dedo hacia ese lado · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- audio (la canción tiene su propio reloj, así las flechas quedan clavadas) ----------
  let actx = null, master = null, song = null, t0 = 0, muted = settings.muted();
  const unsubMute = settings.subscribe((st) => { muted = st.muted; if (master) master.gain.value = muted ? 0 : 0.55; });
  function startAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    actx.resume?.();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    const comp = actx.createDynamicsCompressor();
    master.connect(comp); comp.connect(actx.destination);
    song = createSong(actx, master);
    t0 = actx.currentTime + LEAD;
  }
  const sfx = (kind) => {
    if (!actx || muted) return;
    const at = actx.currentTime;
    const o = actx.createOscillator(), gn = actx.createGain();
    o.type = kind === 'miss' ? 'sawtooth' : 'sine';
    o.frequency.setValueAtTime(kind === 'perfect' ? 1320 : kind === 'great' ? 990 : kind === 'ok' ? 740 : 110, at);
    if (kind === 'miss') o.frequency.exponentialRampToValueAtTime(60, at + 0.2);
    gn.gain.setValueAtTime(kind === 'miss' ? 0.16 : 0.1, at);
    gn.gain.exponentialRampToValueAtTime(0.0001, at + (kind === 'miss' ? 0.2 : 0.12));
    o.connect(gn); gn.connect(actx.destination);
    o.start(at); o.stop(at + 0.25);
  };
  function toggleMute() {
    settings.setMuted(!muted); // global: actualiza el volumen y el ícono (ver settings-ui)
  }
  $('[data-mute]').addEventListener('click', toggleMute);

  // ---------- estado ----------
  let started = false, finished = false, doneTimer = 0, raf = 0, exiting = false, newRecord = false;
  let best = loadBest(BEST_KEY);
  let songTime = -LEAD, mood = 0, flash = 0, poseT = 0, judgeT = 0, judgeTxt = '', judgeKey = 'ok';
  const pose = { ...POSES.idle };
  let poseTarget = POSES.idle;
  const pulse = [0, 0, 0, 0]; // brillo de cada carril al tocar
  const sparks = [];
  const confetti = [];
  let bestCombo = loadBest(COMBO_KEY), newCombo = false, fullCombo = false, toastT = 0, feverFx = 0;
  let shake = 0, lastCombo = 0, comboPop = 0;
  const arrowCache = new Map();
  const quiet = Math.random; // (solo para destellos)

  function leave() { if (exiting) return; exiting = true; exit(); }
  function begin() { if (started) return; started = true; startAudio(); }

  const KEYS = { ArrowLeft: 0, KeyA: 0, ArrowDown: 1, KeyS: 1, ArrowUp: 2, KeyW: 2, ArrowRight: 3, KeyD: 3 };
  function tap(dir) {
    if (!started) { begin(); return; }
    if (finished) return;
    const j = press(g, dir, songTime);
    pulse[dir] = 1;
    poseTarget = POSES[DIRS[dir]]; poseT = 0.3;
    if (j) {
      judgeTxt = LABEL[j]; judgeKey = j; judgeT = 0.7; sfx(j);
      if (j === 'perfect') flash = Math.min(1, flash + 0.5);
      burst(dir, j === 'perfect' ? 16 : 9);
    }
  }
  function tryFever() {
    if (!started || finished || !activateFever(g, songTime)) return;
    flash = 1; shake = 0; confettiBurst(50, true);
    toast('🔥 ¡Fiebre!', '×2');
  }
  function toast(a, b) {
    const el = $('[data-toast]');
    el.innerHTML = `<span>${a}</span> <span>${b}</span>`;
    el.style.opacity = '1'; toastT = 1.4;
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (e.code in KEYS || e.code === 'Space' || e.code === 'Enter') e.preventDefault();
    if (e.repeat) return;
    if (e.code in KEYS) tap(KEYS[e.code]);
    else if ((e.code === 'Space' || e.code === 'Enter') && !started) begin();
    else if (e.code === 'Space' || e.code === 'Enter') tryFever();
  }
  window.addEventListener('keydown', onKeyDown);

  // deslizar el dedo: la dirección se toma apenas el dedo se aleja lo suficiente
  let swipe = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!started) { begin(); return; }
    if (e.clientX - canvas.getBoundingClientRect().left < layout().px) { tryFever(); return; } // un toque sobre la escena enciende la fiebre
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!swipe || swipe.id !== e.pointerId || swipe.done) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.hypot(dx, dy) < 22) return;
    swipe.done = true;
    tap(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 3) : dy < 0 ? 2 : 1);
  });
  const endSwipe = (e) => {
    if (!swipe || swipe.id !== e.pointerId) return;
    // un toque sobre una columna también vale
    if (!swipe.done && e.type === 'pointerup') {
      const L = layout();
      const x = e.clientX - canvas.getBoundingClientRect().left;
      if (x >= L.px) tap(Math.max(0, Math.min(3, Math.floor((x - L.px - L.pad) / L.laneW))));
    }
    swipe = null;
  };
  canvas.addEventListener('pointerup', endSwipe);
  canvas.addEventListener('pointercancel', endSwipe);

  function burst(dir, n) {
    const L = layout();
    const x = L.px + L.pad + (dir + 0.5) * L.laneW;
    for (let i = 0; i < n; i++) sparks.push({ x, y: L.ty, vx: (quiet() - 0.5) * 320, vy: -quiet() * 280 - 40, life: 0.55, c: LIGHT_COLORS[(i + dir) % LIGHT_COLORS.length] });
  }
  function confettiBurst(n, big) {
    const L = layout();
    for (let i = 0; i < n && confetti.length < 220; i++) {
      const fromTop = big || i % 2;
      confetti.push({ x: fromTop ? quiet() * W * 0.95 : L.px * quiet(), y: fromTop ? -10 : H * 0.55, vx: (quiet() - 0.5) * 140, vy: fromTop ? 40 + quiet() * 120 : -200 - quiet() * 260, rot: quiet() * TAU, vr: (quiet() - 0.5) * 12, w: 5 + quiet() * 5, h: 3 + quiet() * 4, c: LIGHT_COLORS[(quiet() * 5) | 0], life: 2.4 + quiet() * 1.2, ph: quiet() * TAU });
    }
  }

  // ---------- tamaño y distribución ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    setStageDpr(dpr); arrowCache.clear();
  }
  resize();
  window.addEventListener('resize', resize);
  function layout() {
    const panelW = Math.max(210, Math.min(W * (W < 640 ? 0.52 : 0.34), 400));
    const pad = Math.min(14, panelW * 0.05);
    return { panelW, px: W - panelW, pad, laneW: (panelW - pad * 2) / 4, ty: H * 0.8 };
  }

  // ---------- dibujo ----------
  const arrowPath = (c, s) => {
    c.beginPath();
    c.moveTo(0, -s); c.lineTo(s, 0); c.lineTo(s * 0.42, 0); c.lineTo(s * 0.42, s); c.lineTo(-s * 0.42, s); c.lineTo(-s * 0.42, 0); c.lineTo(-s, 0); c.closePath();
  };
  // las flechas son sprites cacheados (con brillo incluido): dibujarlas es un drawImage
  function arrowSprite(dir, color, size) {
    const key = `${dir}|${color}|${Math.round(size)}`;
    let sp = arrowCache.get(key);
    if (sp) return sp;
    const pad = 18, dim = Math.ceil((size + pad * 2) * dpr);
    const cv = document.createElement('canvas'); cv.width = cv.height = dim;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr); c.translate(size / 2 + pad, size / 2 + pad); c.rotate(ROT[DIRS[dir]]);
    const s = size / 2;
    c.shadowColor = color; c.shadowBlur = 12;
    arrowPath(c, s);
    const gr = c.createLinearGradient(0, -s, 0, s);
    gr.addColorStop(0, '#ffffffcc'); gr.addColorStop(0.3, color); gr.addColorStop(1, color + 'aa');
    c.fillStyle = gr; c.fill();
    c.shadowBlur = 0;
    c.lineWidth = Math.max(2, size * 0.06); c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.stroke();
    // bisel interior y brillo
    c.save(); arrowPath(c, s * 0.8); c.lineWidth = Math.max(1, size * 0.03); c.strokeStyle = '#00000033'; c.stroke(); c.restore();
    c.fillStyle = '#ffffff55'; c.beginPath(); c.ellipse(-s * 0.2, -s * 0.35, s * 0.22, s * 0.1, -0.6, 0, TAU); c.fill();
    sp = { cv, pad, dim: dim / dpr };
    arrowCache.set(key, sp);
    return sp;
  }
  function drawArrow(x, y, size, dir, color, alpha = 1) {
    const sp = arrowSprite(dir, color, size);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp.cv, x - sp.dim / 2, y - sp.dim / 2, sp.dim, sp.dim);
    ctx.globalAlpha = 1;
  }
  // receptor: arrow vacía con aro que se expande al acertar
  function drawOutline(x, y, size, dir, color, k) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ROT[DIRS[dir]]);
    const s = size / 2 * (1 + k * 0.18);
    arrowPath(ctx, s);
    ctx.fillStyle = color + (k > 0.05 ? '88' : '22'); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.globalAlpha = 0.55 + k * 0.45; ctx.shadowColor = color; ctx.shadowBlur = 8 + k * 22; ctx.stroke();
    ctx.restore();
    if (k > 0.05) { ctx.save(); ctx.globalAlpha = k * 0.6; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size * (0.5 + (1 - k) * 0.7), 0, TAU); ctx.stroke(); ctx.restore(); }
  }

  function draw(now) {
    const L = layout();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const beats = (started ? songTime : now / 1000) / BEAT;
    const sw = L.px;
    const sec = started ? sectionAt(Math.max(0, Math.floor(songTime / (BEAT * 4)))).name : 'intro';
    // cámara: pulso sutil al compás, más fuerte con el público entusiasmado, y un temblor al fallar
    const kb = Math.exp(-(beats - Math.floor(beats)) * 6);
    const zoom = started && !finished ? 1 + (0.004 + 0.008 * mood) * kb + flash * 0.006 : 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, sw, H); ctx.clip();
    ctx.translate(sw / 2 + (shake > 0 ? Math.sin(now * 0.09) * shake * 6 : 0), H * 0.62 + (shake > 0 ? Math.cos(now * 0.11) * shake * 4 : 0));
    ctx.scale(zoom, zoom); ctx.translate(-sw / 2, -H * 0.62);
    drawBackdrop(ctx, W, H, sw, beats, mood, flash, beats / 8);
    // banda y bailarín, con reflejo en el piso
    const s = Math.min(H * 0.0028, sw * 0.0034);
    const bs = s * 0.8;
    const hitKick = (beats % 1) < 0.12;
    const dx = sw * 0.46, dy = H * 0.85;
    const band = [[sw * 0.17, H * 0.665, bs, drawDrummer], [sw * 0.73, H * 0.7, bs, drawGuitarist], [sw * 0.9, H * 0.655, bs * 0.95, drawPianist]];
    for (const [bx, by, sc, fn] of band) drawReflection(ctx, sw, by + 2, 70 * sc, 0.06, () => fn(ctx, bx, by, sc, beats, hitKick));
    for (const [bx, by, sc, fn] of band) fn(ctx, bx, by, sc, beats, hitKick);
    drawFog(ctx, W, H, sw, beats, mood, beats / 8);
    drawSpot(ctx, H, sw, dx, dy, beats, flash);
    drawReflection(ctx, sw, dy + 2, 90 * s, 0.09, () => drawDancer(ctx, dx, dy, s * 0.98, pose, beats));
    drawDancer(ctx, dx, dy, s * 0.98, pose, beats);
    drawAudience(ctx, W, H, beats, mood, flash);
    ctx.restore();
    drawVignette(ctx, W, H);
    // confeti
    for (const p of confetti) {
      const f = Math.abs(Math.cos(p.rot));
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.5);
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h * f / 2, p.w, Math.max(0.8, p.h * f));
      ctx.restore();
    }
    // letra tipo karaoke: lo que ya cantó doggy se ilumina
    if (started && !finished) {
      const ly = lyricAt(songTime);
      if (ly) {
        const fs = Math.round(Math.max(18, Math.min(38, sw * 0.055)));
        ctx.save();
        ctx.font = `800 ${fs}px system-ui,sans-serif`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(ly.text).width;
        const x0 = sw / 2 - tw / 2, yy = H * 0.2;
        ctx.fillStyle = 'rgba(8,3,20,0.62)';
        rrect(ctx, x0 - 18, yy - fs * 0.85, tw + 36, fs * 1.7, 14); ctx.fill();
        const pre = ly.text.slice(0, ly.cut);
        ctx.fillStyle = '#ffd23f'; ctx.shadowColor = '#ff9d00'; ctx.shadowBlur = 12;
        ctx.fillText(pre, x0, yy);
        ctx.shadowBlur = 0; ctx.fillStyle = '#ffffffcc';
        ctx.fillText(ly.text.slice(ly.cut), x0 + ctx.measureText(pre).width, yy);
        ctx.restore();
      }
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.16})`; ctx.fillRect(0, 0, W, H); }
    if (sec === 'puente') { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, sw, H); }

    // ---- columna de flechas, a la derecha ----
    const pg = ctx.createLinearGradient(L.px, 0, W, 0);
    pg.addColorStop(0, 'rgba(8,3,20,0.55)'); pg.addColorStop(0.1, 'rgba(8,3,20,0.82)'); pg.addColorStop(1, 'rgba(8,3,20,0.9)');
    ctx.fillStyle = pg; ctx.fillRect(L.px, 0, L.panelW, H);
    ctx.fillStyle = '#ff3d9a'; ctx.shadowColor = '#ff3d9a'; ctx.shadowBlur = 16; ctx.fillRect(L.px - 1, 0, 3, H); ctx.shadowBlur = 0;
    const size = Math.min(L.laneW * 0.8, 70);
    for (let d = 0; d < 4; d++) {
      const x = L.px + L.pad + (d + 0.5) * L.laneW;
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(x - L.laneW / 2 + 3, 0, L.laneW - 6, H);
      if (pulse[d] > 0.02) { const lg = ctx.createLinearGradient(0, L.ty - H * 0.5, 0, L.ty); lg.addColorStop(0, COLORS[DIRS[d]] + '00'); lg.addColorStop(1, COLORS[DIRS[d]] + Math.round(pulse[d] * 70).toString(16).padStart(2, '0')); ctx.fillStyle = lg; ctx.fillRect(x - L.laneW / 2 + 3, L.ty - H * 0.5, L.laneW - 6, H * 0.5); }
    }
    // la cuerda brillante: vibra donde se toca y marca las cuatro columnas
    const pMax = Math.max(...pulse);
    const pulseB = 0.5 + 0.5 * Math.abs(Math.sin((started ? songTime : now / 1000) / BEAT * Math.PI));
    const wob = (xx) => Math.sin(xx * 0.09 + now * 0.05) * pMax * 7 * Math.sin(((xx - L.px) / L.panelW) * Math.PI);
    const strand = () => { ctx.beginPath(); ctx.moveTo(L.px + 6, L.ty); for (let xx = L.px + 6; xx <= W - 6; xx += 8) ctx.lineTo(xx, L.ty + wob(xx)); ctx.lineTo(W - 6, L.ty); };
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const hg = ctx.createLinearGradient(0, L.ty - size, 0, L.ty + size);
    hg.addColorStop(0, 'rgba(255,61,154,0)'); hg.addColorStop(0.5, `rgba(255,122,208,${0.16 + pulseB * 0.1})`); hg.addColorStop(1, 'rgba(255,61,154,0)');
    ctx.fillStyle = hg; ctx.fillRect(L.px, L.ty - size, L.panelW, size * 2);
    ctx.strokeStyle = 'rgba(255,122,208,0.45)'; ctx.lineWidth = 12 + pulseB * 8; strand(); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.shadowColor = '#ff7ad0'; ctx.shadowBlur = 14 + pulseB * 22; ctx.lineWidth = 4 + pulseB * 2; strand(); ctx.stroke();
    ctx.shadowBlur = 0;
    // clavijas de los extremos y marcas de carril
    ctx.fillStyle = '#ffd23f'; for (const xx of [L.px + 6, W - 6]) { ctx.beginPath(); ctx.arc(xx, L.ty, 5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#ffffff66'; for (let d = 1; d < 4; d++) ctx.fillRect(L.px + L.pad + d * L.laneW - 1, L.ty - 8, 2, 16);
    ctx.restore();
    for (let d = 0; d < 4; d++) drawOutline(L.px + L.pad + (d + 0.5) * L.laneW, L.ty, size, d, COLORS[DIRS[d]], pulse[d]);
    // flechas que caen
    const span = L.ty + size;
    for (const n of g.notes) {
      const dt = n.t - songTime;
      if (finished || dt > FALL || dt < -0.5) continue;
      if (n.state === 'hit') continue;
      const y = L.ty - (dt / FALL) * span;
      const x = L.px + L.pad + (n.dir + 0.5) * L.laneW;
      if (n.state === 'missed') drawArrow(x, y, size * 0.9, n.dir, '#777777', 0.45);
      else if (n.golden) {
        const a = Math.min(1, (FALL - dt) * 4);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (0.35 + 0.25 * Math.sin(now * 0.012));
        ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x, y, size * 0.75, 0, TAU); ctx.fill(); ctx.restore();
        drawArrow(x, y, size * 1.05, n.dir, GOLD, a);
        ctx.fillStyle = '#fff'; ctx.globalAlpha = a; const tw = (now * 0.004 + n.id) % 1; ctx.fillRect(x + (tw - 0.5) * size, y - size * 0.5 + tw * size * 0.2, 3, 3); ctx.globalAlpha = 1;
      } else drawArrow(x, y, size, n.dir, COLORS[DIRS[n.dir]], Math.min(1, (FALL - dt) * 4));
    }
    // fiebre: el panel y el escenario se tiñen de dorado
    if (feverFx > 0.02) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createLinearGradient(0, H, 0, 0); fg.addColorStop(0, `rgba(255,170,30,${0.22 * feverFx})`); fg.addColorStop(1, 'rgba(255,170,30,0)');
      ctx.fillStyle = fg; ctx.fillRect(L.px, 0, L.panelW, H);
      ctx.strokeStyle = `rgba(255,210,63,${(0.5 + 0.3 * Math.sin(now * 0.02)) * feverFx})`; ctx.lineWidth = 6; ctx.strokeRect(3, 3, sw - 6, H - 6);
      ctx.restore();
    }
    // chispas
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of sparks) { ctx.globalAlpha = Math.max(0, p.life * 1.6); ctx.strokeStyle = p.c; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    ctx.restore();
    ctx.globalAlpha = 1;
    // juicio y combo
    if (judgeT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, judgeT * 2);
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(Math.min(34, L.panelW * 0.12))}px system-ui,sans-serif`;
      ctx.fillStyle = judgeKey === 'miss' ? '#ff6b6b' : judgeKey === 'perfect' ? '#ffd23f' : '#fff';
      const pop = 1 + Math.max(0, judgeT - 0.5) * 1.2;
      ctx.translate(L.px + L.panelW / 2, L.ty - size * 1.5 - (0.7 - judgeT) * 20); ctx.scale(pop, pop);
      ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,3,24,0.85)'; ctx.strokeText(judgeTxt, 0, 0);
      ctx.shadowColor = judgeKey === 'perfect' ? '#ff9d00' : '#000'; ctx.shadowBlur = judgeKey === 'perfect' ? 16 : 8;
      ctx.fillText(judgeTxt, 0, 0);
      ctx.restore();
    }
    if (g.combo >= 3) {
      ctx.save();
      ctx.textAlign = 'center';
      const cp = 1 + comboPop * 0.25, cx = L.px + L.panelW / 2, cs = Math.round(Math.min(46, L.panelW * 0.14));
      ctx.translate(cx, H * 0.2); ctx.scale(cp, cp); ctx.translate(-cx, -H * 0.2);
      const cg = ctx.createLinearGradient(0, H * 0.2 - cs, 0, H * 0.2 + 4);
      cg.addColorStop(0, '#fff'); cg.addColorStop(1, g.combo >= 20 ? '#ffd23f' : '#ff9ad0');
      ctx.fillStyle = cg; ctx.shadowColor = '#ff3d9a'; ctx.shadowBlur = 14 + Math.min(g.combo, 30);
      ctx.font = `800 ${cs}px system-ui,sans-serif`;
      ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,3,24,0.7)'; ctx.strokeText(`${g.combo}`, cx, H * 0.2);
      ctx.fillText(`${g.combo}`, cx, H * 0.2);
      ctx.font = `700 ${Math.round(Math.min(15, L.panelW * 0.045))}px system-ui,sans-serif`;
      ctx.fillText(g.combo >= 10 ? `COMBO ×${Math.min(4, 1 + Math.floor(g.combo / 10))}` : 'COMBO', L.px + L.panelW / 2, H * 0.2 + 22);
      ctx.restore();
    }
    if (finished) { ctx.fillStyle = 'rgba(5,2,14,0.55)'; ctx.fillRect(0, 0, W, H); }
    // barra de la canción
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(L.px + L.pad, H - 10, L.panelW - L.pad * 2, 4);
    ctx.fillStyle = '#ff3d9a'; ctx.fillRect(L.px + L.pad, H - 10, (L.panelW - L.pad * 2) * Math.max(0, Math.min(1, songTime / LENGTH)), 4);
  }

  // ---------- HUD y mensajes ----------
  let lastHud = '';
  function updateHud() {
    const sig = `${bestCombo}|${fullCombo}|${started}|${g.score}|${Math.floor(Math.max(0, songTime) / LENGTH * 100)}|${best}|${finished}|${newRecord}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = pad(g.score, 6);
    $('[data-best]').textContent = best ? `🏆 Mejor ${pad(best, 6)}` : 'puntos';
    $('[data-prog]').textContent = `🎵 ${Math.min(100, Math.floor(Math.max(0, songTime) / LENGTH * 100))}%`;
    let msg = '';
    if (!started) msg = `<h1>Dog Jackson</h1><p>¡Doggy sube al escenario y canta! Cuando las flechas lleguen a la cuerda brillante, apretá esa flecha del teclado (← ↓ ↑ →).</p><p class="dim">En celular o tableta, deslizá el dedo hacia el lado correcto.</p><p class="dim">Apretá una tecla o tocá la pantalla para empezar</p>`;
    else if (finished) {
      const sm = summary(g);
      const c = g.counts;
      msg = `<h1 style="font-size:min(30vw,150px);line-height:1">${sm.rating}</h1><p>${newRecord && best ? '¡Nuevo récord! ' : ''}${pad(g.score, 6)} puntos · mejor combo ${g.maxCombo}</p>${fullCombo ? `<p><span>✨ ¡Combo completo!</span> <span>+${FULL_COMBO_BONUS}</span></p>` : ''}<p class="dim">Perfectos ${c.perfect} · Geniales ${c.great} · Bien ${c.ok} · Fallos ${c.miss}</p><p class="dim">+${sm.coins} monedas</p><p class="dim"><span>${newCombo && bestCombo > 1 ? '🔥 ¡Nuevo mejor combo!' : '🔥 Tu mejor combo'}</span> <span>${bestCombo}</span></p>`;
    }
    $('[data-msg]').innerHTML = msg;
  }

  // ---------- bucle ----------
  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (started && actx) {
      songTime = actx.currentTime - t0 - Math.min(0.2, actx.outputLatency || actx.baseLatency || 0);
      song.schedule(t0, actx.currentTime + 0.35);
      if (!finished) {
        update(g, songTime);
        for (const ev of g.events) {
          if (ev.name === 'miss') { judgeTxt = LABEL.miss; judgeKey = 'miss'; judgeT = 0.7; sfx('miss'); shake = 1; poseTarget = POSES.miss; poseT = 0.45; }
          if (ev.name === 'run') { toast('✨ ¡Racha perfecta!', `+${RUN_BONUS}`); flash = 1; confettiBurst(30, true); }
          if (ev.name === 'feverReady') toast('🔥 ¡Fiebre lista!', '');
          if (ev.name === 'feverEnd') toast('Se apagó la fiebre', '');
          if (ev.name === 'end') finish();
        }
      }
      g.events.length = 0;
    }
    // ánimo del público: sube con el combo y baja con los fallos
    const want = started ? (g.fever.active ? 1 : Math.min(1, g.combo / 24)) : 0.15;
    feverFx += ((g.fever.active ? 1 : 0) - feverFx) * Math.min(1, dt * 4);
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('[data-toast]').style.opacity = '0'; }
    mood += (want - mood) * Math.min(1, dt * 1.5);
    flash = Math.max(0, flash - dt * 3);
    shake = Math.max(0, shake - dt * 4);
    comboPop = Math.max(0, comboPop - dt * 5);
    if (g.combo > lastCombo) { comboPop = 1; if (g.combo >= 10) confettiBurst(g.combo % 10 === 0 ? 60 : 3, g.combo % 10 === 0); }
    lastCombo = g.combo;
    for (const p of confetti) { p.x += (p.vx + Math.sin(p.ph + p.life * 4) * 30) * dt; p.y += p.vy * dt; p.vy += (p.vy < 90 ? 260 : -40) * dt; p.rot += p.vr * dt; p.life -= dt; }
    for (let i = confetti.length - 1; i >= 0; i--) if (confetti[i].life <= 0 || confetti[i].y > H + 20) confetti.splice(i, 1);
    judgeT = Math.max(0, judgeT - dt);
    poseT = Math.max(0, poseT - dt);
    for (let i = 0; i < 4; i++) pulse[i] = Math.max(0, pulse[i] - dt * 5);
    const target = poseT > 0 ? poseTarget : POSES.idle;
    const k = 1 - Math.exp(-dt * 16);
    for (const key of Object.keys(pose)) pose[key] += (target[key] - pose[key]) * k;
    for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.life -= dt; }
    for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
    if (finished) { doneTimer -= dt; if (doneTimer <= 0.8) curtain.close(); if (doneTimer <= 0) leave(); }
    draw(now);
    updateHud();
    updateFever();
  }
  let feverSig = '';
  function updateFever() {
    const f = g.fever;
    const box = $('[data-fever]');
    box.style.display = started && !finished ? '' : 'none';
    $('[data-fever-bar]').style.width = `${Math.round(f.meter * 100)}%`;
    const mode = f.active ? 'on' : f.meter >= 1 ? 'ready' : 'fill';
    if (mode === feverSig) return;
    feverSig = mode;
    $('[data-fever-label]').textContent = mode === 'on' ? '🔥 ¡FIEBRE ×2!' : '🔥 Fiebre';
    $('[data-fever-hint]').textContent = mode === 'ready' ? 'ESPACIO' : '';
    $('[data-fever-bar]').style.boxShadow = mode === 'ready' ? '0 0 12px #ffd23f' : '';
  }
  function finish() {
    finished = true;
    doneTimer = END_DELAY;
    const sm0 = summary(g);
    fullCombo = sm0.fullCombo;
    if (fullCombo) g.score += FULL_COMBO_BONUS;
    if (g.maxCombo > bestCombo) { bestCombo = g.maxCombo; newCombo = true; saveBest(COMBO_KEY, bestCombo); }
    newRecord = g.score > best;
    if (newRecord) { best = g.score; saveBest(BEST_KEY, best); }
    store.addCoins(summary(g).coins);
    flash = 1;
    confettiBurst(120, true);
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__dance = { g, begin, tap, finish, get time() { return songTime; }, get started() { return started; } };

  return {
    dispose() {
      unsubMute();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      try { actx?.close(); } catch { /* ya cerrado */ }
      canvas.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
