import { settings } from '../../shared/settings.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { BPM, STEP, LENGTH, FALL, DIRS, WINDOWS, createDance, press, update, summary, sectionAt } from './dance.js';
import { createSong } from './song.js';
import { lyricAt } from './vocal.js';
import { POSES, LIGHT_COLORS, drawBackdrop, drawAudience, drawDancer, drawDrummer, drawGuitarist, drawPianist } from './stage.js';

const BEST_KEY = 'doggy-adventures:dogjackson:best';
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
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (e.code in KEYS || e.code === 'Space' || e.code === 'Enter') e.preventDefault();
    if (e.repeat) return;
    if (e.code in KEYS) tap(KEYS[e.code]);
    else if ((e.code === 'Space' || e.code === 'Enter') && !started) begin();
  }
  window.addEventListener('keydown', onKeyDown);

  // deslizar el dedo: la dirección se toma apenas el dedo se aleja lo suficiente
  let swipe = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!started) { begin(); return; }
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

  // ---------- tamaño y distribución ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);
  function layout() {
    const panelW = Math.max(210, Math.min(W * (W < 640 ? 0.52 : 0.34), 400));
    const pad = Math.min(14, panelW * 0.05);
    return { panelW, px: W - panelW, pad, laneW: (panelW - pad * 2) / 4, ty: H * 0.8 };
  }

  // ---------- dibujo ----------
  function drawArrow(x, y, size, dir, color, alpha = 1, glow = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ROT[DIRS[dir]]);
    ctx.globalAlpha = alpha;
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
    const s = size / 2;
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(s * 0.42, 0); ctx.lineTo(s * 0.42, s); ctx.lineTo(-s * 0.42, s); ctx.lineTo(-s * 0.42, 0); ctx.lineTo(-s, 0); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(2, size * 0.06); ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }
  function drawOutline(x, y, size, dir, color, k) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ROT[DIRS[dir]]);
    const s = size / 2 * (1 + k * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(s * 0.42, 0); ctx.lineTo(s * 0.42, s); ctx.lineTo(-s * 0.42, s); ctx.lineTo(-s * 0.42, 0); ctx.lineTo(-s, 0); ctx.closePath();
    ctx.fillStyle = color + (k > 0.05 ? '88' : '22'); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.globalAlpha = 0.55 + k * 0.45; ctx.shadowColor = color; ctx.shadowBlur = 8 + k * 22; ctx.stroke();
    ctx.restore();
  }

  function draw(now) {
    const L = layout();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const beats = (started ? songTime : now / 1000) / BEAT;
    const sw = L.px;
    const sec = started ? sectionAt(Math.max(0, Math.floor(songTime / (BEAT * 4)))).name : 'intro';
    drawBackdrop(ctx, W, H, sw, beats, mood, flash, beats / 8);
    // banda
    const s = Math.min(H * 0.0028, sw * 0.0034);
    const bs = s * 0.8;
    const hitKick = (beats % 1) < 0.12;
    drawDrummer(ctx, sw * 0.17, H * 0.665, bs, beats, hitKick);
    drawGuitarist(ctx, sw * 0.73, H * 0.7, bs, beats);
    drawPianist(ctx, sw * 0.9, H * 0.655, bs * 0.95, beats);
    // el bailarín, con foco propio
    const dx = sw * 0.46, dy = H * 0.85;
    const fg = ctx.createRadialGradient(dx, dy - H * 0.2, 10, dx, dy - H * 0.2, H * 0.5);
    fg.addColorStop(0, 'rgba(255,240,200,0.28)'); fg.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, sw, H);
    drawDancer(ctx, dx, dy, s * 0.98, pose, beats);
    drawAudience(ctx, W, H, beats, mood);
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
    }
    // la cuerda brillante
    const pulseB = 0.5 + 0.5 * Math.abs(Math.sin((started ? songTime : now / 1000) / BEAT * Math.PI));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff'; ctx.shadowColor = '#ff7ad0'; ctx.shadowBlur = 14 + pulseB * 22; ctx.lineWidth = 4 + pulseB * 2;
    ctx.beginPath(); ctx.moveTo(L.px + 6, L.ty); ctx.lineTo(W - 6, L.ty); ctx.stroke();
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,122,208,0.55)'; ctx.lineWidth = 12 + pulseB * 8;
    ctx.beginPath(); ctx.moveTo(L.px + 6, L.ty); ctx.lineTo(W - 6, L.ty); ctx.stroke();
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
      if (n.state === 'missed') drawArrow(x, y, size * 0.9, n.dir, '#777', 0.45);
      else drawArrow(x, y, size, n.dir, COLORS[DIRS[n.dir]], Math.min(1, (FALL - dt) * 4), 10);
    }
    // chispas
    for (const p of sparks) { ctx.globalAlpha = Math.max(0, p.life * 1.6); ctx.fillStyle = p.c; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); }
    ctx.globalAlpha = 1;
    // juicio y combo
    if (judgeT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, judgeT * 2);
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(Math.min(34, L.panelW * 0.12))}px system-ui,sans-serif`;
      ctx.fillStyle = judgeKey === 'miss' ? '#ff6b6b' : judgeKey === 'perfect' ? '#ffd23f' : '#fff';
      ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
      ctx.fillText(judgeTxt, L.px + L.panelW / 2, L.ty - size * 1.5 - (0.7 - judgeT) * 20);
      ctx.restore();
    }
    if (g.combo >= 3) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#ff3d9a'; ctx.shadowBlur = 14;
      ctx.font = `800 ${Math.round(Math.min(46, L.panelW * 0.14))}px system-ui,sans-serif`;
      ctx.fillText(`${g.combo}`, L.px + L.panelW / 2, H * 0.2);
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
    const sig = `${started}|${g.score}|${Math.floor(Math.max(0, songTime) / LENGTH * 100)}|${best}|${finished}|${newRecord}`;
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
      msg = `<h1 style="font-size:min(30vw,150px);line-height:1">${sm.rating}</h1><p>${newRecord && best ? '¡Nuevo récord! ' : ''}${pad(g.score, 6)} puntos · mejor combo ${g.maxCombo}</p><p class="dim">Perfectos ${c.perfect} · Geniales ${c.great} · Bien ${c.ok} · Fallos ${c.miss}</p><p class="dim">+${sm.coins} monedas</p>`;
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
          if (ev.name === 'miss') { judgeTxt = LABEL.miss; judgeKey = 'miss'; judgeT = 0.7; sfx('miss'); poseTarget = POSES.miss; poseT = 0.45; }
          if (ev.name === 'end') finish();
        }
      }
      g.events.length = 0;
    }
    // ánimo del público: sube con el combo y baja con los fallos
    const want = started ? Math.min(1, g.combo / 24) : 0.15;
    mood += (want - mood) * Math.min(1, dt * 1.5);
    flash = Math.max(0, flash - dt * 3);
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
  }
  function finish() {
    finished = true;
    doneTimer = END_DELAY;
    newRecord = g.score > best;
    if (newRecord) { best = g.score; saveBest(BEST_KEY, best); }
    store.addCoins(summary(g).coins);
    flash = 1;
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
