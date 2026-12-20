import { createCurtain } from '../../shared/curtain.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createMatch, record, resolve, catShot, catKeeper, reward, suddenDeath, CFG, good, nextStreak, streakCoins, pickGold, isGold, pickObjective, objectiveDone } from './penales.js';

const BEST_KEY = 'doggy-adventures:penales:wins';
const STREAK_KEY = 'doggy-adventures:penales:streak'; // mejor racha de tiros que te salieron
const OBJ_TEXT = { goals3: 'Hacé 3 goles', saves2: 'Atajá 2 penales', perfect: 'Que no se te escape ninguno' };
const TAU = Math.PI * 2;
const FLIGHT = 1.1; // lo que tarda la pelota en llegar al arco
const KICK_AT = 0.1; // la pelota sale cuando el pie pega
const LOCK_AFTER = 0.7; // pasado esto del disparo del gato ya no podés elegir a dónde atajar
const DIVE = 0.28; // lo que dura la tirada del arquero
const RUNUP = [1.3, 2.0];

export function start(container, { exit }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  container.appendChild(canvas);
  let ctx = canvas.getContext('2d');
  const mainCtx = ctx; // ctx se cambia un instante para armar las capas cacheadas
  const audio = createAudio('penales');
  const curtain = createCurtain(container); // al terminar la tanda se cierra el telón y se vuelve al menú
  let W = 800, H = 600, dpr = 1;

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="pen-board">
        <div class="pen-team"><b>🐶 Perros</b><span class="pen-dots" data-row="dog"></span><i data-goals="dog">0</i></div>
        <div class="pen-round" data-round></div>
        <div class="pen-team"><i data-goals="cat">0</i><span class="pen-dots" data-row="cat"></span><b>Gatos 🐱</b></div>
      </div>
      <div class="hud-stats"><button class="mute" data-mute title="Sonido (M)">🔊</button></div>
    </div>
    <div data-chips style="position:absolute;left:0;right:0;top:70px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;pointer-events:none;font-weight:800;font-size:13px;text-shadow:0 2px 4px #000a" hidden>
      <span style="background:#0b1230cc;border:1px solid #ffffff33;border-radius:10px;padding:4px 10px">🎯 <span data-objtext></span> <span data-objok style="color:#7dff6a"></span></span>
      <span data-streakchip style="background:#0b1230cc;border:1px solid #ffd23f88;border-radius:10px;padding:4px 10px;color:#ffd23f" hidden>🔥 <span data-streaktext>Racha</span> <span data-streaknum>0</span></span>
      <span data-rainchip style="background:#0b1230cc;border:1px solid #ffffff33;border-radius:10px;padding:4px 10px" hidden>🌧️ <span>Lluvia</span></span>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch"><div style="margin:0 auto"><button data-k="left">◀</button><button data-k="up">▲</button><button data-k="right">▶</button></div></div>
    <div class="hud-hint">← ↑ → patear y atajar · ENTER empezar · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);

  // ---------- estado ----------
  let m = createMatch();
  let phase = 'intro'; // intro | aim | runup | flight | result | over
  let started = false, raf = 0, exiting = false, t = 0;
  let wins = loadBest(BEST_KEY);
  let shot = null; // { side, dir, miss, tell, keeper, keeperT, f, outcome }
  let runT = 0, runLen = 1.5, tell = null, tellDir = null;
  let resT = 0, msg = '', msgKind = '', overT = 0, paid = false;
  let cheer = 0, kickT = 9, netT = 9, shake = 0, lastOutcome = null;
  const confetti = [];
  let zoom = 1, flare = 0;
  const trail = [], bits = [], flashes = [], smoke = []; // efectos visuales
  // novedades: racha, penal de oro, objetivo de la tanda, lluvia
  const gold = pickGold(), objective = pickObjective(), rain = Math.random() < 0.35;
  let streak = 0, bestStreak = loadBest(STREAK_KEY), newBestStreak = false, runBest = 0, bonus = 0, lastGain = 0, goldGain = 0, objDone = false, lightning = 0;
  const drops = [];

  const DIRKEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up' };

  function leave() { if (exiting) return; exiting = true; exit(); }
  function begin() { if (started) return; started = true; audio.unlock(); audio.startMusic(); }
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }

  function onDir(dir) {
    begin();
    if (phase === 'intro') return nextTurn();
    if (phase === 'over') return;
    if (phase === 'aim') return kick('dog', { dir, miss: false });
    // el jugador es el arquero: la primera flecha fija a dónde se tira
    if ((phase === 'runup' || (phase === 'flight' && shot.side === 'cat' && shot.f < LOCK_AFTER)) && !keeper.dir) {
      keeper.dir = dir; keeper.t = 0;
      audio.play('swim');
    }
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    const dir = DIRKEY[e.code];
    if (dir || e.code === 'Enter' || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (dir) onDir(dir);
    else if (e.code === 'Enter' || e.code === 'Space') { begin(); if (phase === 'intro') nextTurn(); }
  }
  window.addEventListener('keydown', onKeyDown);
  hud.querySelectorAll('.touch button').forEach((btn) => btn.addEventListener('pointerdown', (e) => { e.preventDefault(); onDir(btn.dataset.k); }));
  canvas.addEventListener('pointerdown', () => { begin(); if (phase === 'intro') nextTurn(); });
  $('[data-mute]').addEventListener('click', toggleMute);

  // ---------- reglas en juego ----------
  const keeper = { dir: null, t: 0 }; // el arquero que ataja en este tiro
  function nextTurn() {
    keeper.dir = null; keeper.t = 0; shot = null; msg = ''; msgKind = '';
    if (m.turn === 'dog') { phase = 'aim'; kickT = 9; }
    else {
      phase = 'runup'; runT = 0; runLen = RUNUP[0] + Math.random() * (RUNUP[1] - RUNUP[0]);
      tell = catShot(); tellDir = tell.tell;
    }
  }

  function kick(side, { dir, miss }) {
    shot = { side, dir, miss, f: 0, outcome: null, botKeeper: null, gold: isGold(m, gold, side) };
    if (side === 'dog') shot.botKeeper = catKeeper();
    phase = 'flight'; kickT = 0;
    audio.play('click');
  }

  function land() {
    const kd = shot.side === 'dog' ? shot.botKeeper : keeper.dir;
    shot.outcome = resolve(shot.dir, kd, { miss: shot.miss });
    lastOutcome = shot.outcome;
    const side = shot.side;
    record(m, shot.outcome);
    streak = nextStreak(streak, side, shot.outcome);
    runBest = Math.max(runBest, streak);
    lastGain = streakCoins(streak); goldGain = shot.gold && good(side, shot.outcome) ? CFG.goldBonus : 0;
    bonus += lastGain + goldGain;
    phase = 'result'; resT = 0;
    if (shot.outcome === 'goal') { cheer = 1.6; netT = 0; msg = side === 'dog' ? '¡GOOOL!' : '¡Gol del gato!'; msgKind = side === 'dog' ? 'good' : 'bad'; audio.play(side === 'dog' ? 'power' : 'nope'); if (side === 'dog') burst(); }
    else if (shot.outcome === 'saved') { shake = 0.25; msg = side === 'dog' ? '¡Atajó el gato!' : '¡Atajaste!'; msgKind = side === 'dog' ? 'bad' : 'good'; audio.play(side === 'dog' ? 'nope' : 'power'); if (side === 'cat') cheer = 1; }
    else { msg = '¡La mandó afuera!'; msgKind = 'good'; audio.play('land'); cheer = 0.8; }
  }

  function finish() {
    phase = 'over'; overT = 0;
    const won = m.winner === 'dog';
    if (!paid) {
      paid = true;
      store.addCoins(reward(m));
      if (won) { wins += 1; saveBest(BEST_KEY, wins); burst(80); }
    }
    objDone = objectiveDone(objective, m);
    if (objDone) bonus += CFG.objBonus;
    if (runBest > bestStreak) { bestStreak = runBest; saveBest(STREAK_KEY, bestStreak); newBestStreak = true; }
    if (bonus) store.addCoins(bonus);
    audio.play(won ? 'win' : 'gameover');
    if (objDone) audio.play('coin');
  }

  function burst(n = 40) {
    for (let i = 0; i < n; i++) confetti.push({ x: W * (0.2 + Math.random() * 0.6), y: H * 0.2, vx: (Math.random() - 0.5) * 340, vy: -Math.random() * 380 - 60, c: ['#ffd23f', '#ff4d7e', '#4dd0ff', '#7dff6a', '#fff'][i % 5], r: Math.random() * TAU, life: 2.4 });
  }

  function update(dt) {
    fxUpdate(dt);
    t += dt; kickT += dt; netT += dt; cheer = Math.max(0, cheer - dt); shake = Math.max(0, shake - dt);
    if (keeper.dir) keeper.t += dt;
    for (const c of confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 700 * dt; c.r += dt * 8; c.life -= dt; }
    while (confetti.length && confetti[0].life <= 0) confetti.shift();
    if (rain && lightning > 0) lightning -= dt; else if (rain && Math.random() < dt * 0.12) lightning = 0.18;
    if (phase === 'runup') {
      runT += dt;
      if (runT >= runLen) kick('cat', { dir: tell.dir, miss: tell.miss });
    } else if (phase === 'flight') {
      shot.f += dt / FLIGHT;
      if (shot.f >= 1) land();
    } else if (phase === 'result') {
      resT += dt;
      if (resT > 1.7) { if (m.over) finish(); else nextTurn(); }
    } else if (phase === 'over') {
      overT += dt;
      if (overT > 2.6) curtain.close(); // el telón tarda ~0,6 s en cerrarse
      if (overT > 3.3) leave();
    }
  }

  // ---------- tamaño ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------- geometría de la escena ----------
  function geo() {
    const gw = Math.min(W * 0.72, H * 1.05), gh = gw * 0.34;
    const cx = W / 2, gTop = H * 0.21, goalY = gTop + gh;
    const ballY = H * 0.8, r0 = Math.max(10, H * 0.032);
    const target = {
      left: [cx - gw * 0.3, gTop + gh * 0.62],
      right: [cx + gw * 0.3, gTop + gh * 0.62],
      up: [cx, gTop + gh * 0.22],
    };
    return { gw, gh, cx, gTop, goalY, ballY, r0, target };
  }
  // volumen del arco: el fondo de la red es más chico y queda más abajo en el horizonte
  function netGeo(G) {
    const x0 = G.cx - G.gw / 2, x1 = x0 + G.gw;
    return { x0, x1, bx0: x0 + G.gw * 0.055, bx1: x1 - G.gw * 0.055, bt: G.gTop + G.gh * 0.11, bb: G.goalY - G.gh * 0.1 };
  }
  function lay(G) {
    const boardBottom = G.goalY - G.gh * 0.12, boardTop = boardBottom - G.gh * 0.17;
    const standTop = Math.max(10, H * 0.085), span = boardTop - standTop;
    return { boardTop, boardBottom, standTop, gap0: standTop + span * 0.5, gap1: standTop + span * 0.58 };
  }

  // ---------- dibujo ----------
  function ellipse(x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); }
  const rnd = (i) => { const v = Math.sin(i * 91.7 + 13.3) * 43758.5453; return v - Math.floor(v); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerpPt = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

  // capas estáticas cacheadas: bgA (cielo, tribunas) / gente dinámica / bgB (carteles, césped, líneas, red)
  const bgA = document.createElement('canvas'), bgB = document.createElement('canvas');
  let bgKey = '', L = null;
  const rows = []; // filas de gente: { a, groups[8], skins[4], arms }
  const people = [];
  const CROWD = ['#ff4d7e', '#ffd23f', '#4dd0ff', '#f4f4f4', '#7dff6a', '#b57bff', '#ff8a3d', '#2f7bff'];
  const SKIN = ['#f2c9a0', '#d9a272', '#9a6642', '#f6dcc0'];
  const sprite = (c, size, stops) => {
    const s = document.createElement('canvas'); s.width = s.height = size;
    const g = s.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(([o, a]) => gr.addColorStop(o, c + a)); g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return s;
  };
  const smokeSpr = ['#ff2d55', '#eeeeff', '#ffb020'].map((c) => sprite(c, 64, [[0, 'cc'], [0.5, '55'], [1, '00']]));
  const vig = (() => {
    const s = document.createElement('canvas'); s.width = s.height = 256;
    const g = s.getContext('2d'), gr = g.createRadialGradient(128, 128, 60, 128, 128, 190);
    gr.addColorStop(0, '#00000000'); gr.addColorStop(1, '#000000aa'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return s;
  })();

  function buildBg(G) {
    const key = `${W}|${H}|${dpr}`;
    if (key === bgKey) return;
    bgKey = key; L = lay(G);
    for (const cv of [bgA, bgB]) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx = bgA.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawBack(G, L);
    ctx = bgB.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawFront(G, L);
    ctx = mainCtx;
  }

  function drawBack(G, Lt) {
    // cielo nocturno y techo de la tribuna
    const sky = ctx.createLinearGradient(0, 0, 0, Lt.boardTop);
    sky.addColorStop(0, '#04081c'); sky.addColorStop(0.5, '#0f1a44'); sky.addColorStop(1, '#22397f');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // estructura de la tribuna (cemento)
    const conc = ctx.createLinearGradient(0, Lt.standTop, 0, Lt.boardTop);
    conc.addColorStop(0, '#0d1330'); conc.addColorStop(1, '#222e5e');
    ctx.fillStyle = conc; ctx.fillRect(0, Lt.standTop, W, Lt.boardTop - Lt.standTop);
    // torres de reflectores
    for (const px of [0.1, 0.9]) {
      const x = W * px, pw = Math.max(40, W * 0.075), ph = Math.max(14, Lt.standTop * 0.62);
      ctx.strokeStyle = '#1a2350'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - pw * 0.3, Lt.standTop); ctx.lineTo(x - pw * 0.18, ph); ctx.moveTo(x + pw * 0.3, Lt.standTop); ctx.lineTo(x + pw * 0.18, ph); ctx.stroke();
      ctx.fillStyle = '#0a0f26'; ctx.fillRect(x - pw / 2 - 3, 2, pw + 6, ph + 2);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
        const lx = x - pw / 2 + (pw / 6) * (i + 0.5), ly = 2 + (ph / 2) * (j + 0.5);
        ctx.fillStyle = '#fffdf0'; ellipse(lx, ly, pw / 14, ph / 5); ctx.fill();
      }
    }
    // techo con el borde iluminado
    const roof = ctx.createLinearGradient(0, 0, 0, Lt.standTop + 6);
    roof.addColorStop(0, '#02040e'); roof.addColorStop(1, '#10173a');
    ctx.fillStyle = roof; ctx.fillRect(0, 0, W * 0.04, Lt.standTop + 6); ctx.fillRect(W * 0.96, 0, W * 0.04, Lt.standTop + 6);
    ctx.fillStyle = '#ffffff22'; ctx.fillRect(0, Lt.standTop + 4, W, 2);
    // dos anillos de tribuna con gente en perspectiva
    rows.length = 0; people.length = 0;
    const tiers = [
      { y0: Lt.standTop + 6, y1: Lt.gap0, n: 6 },
      { y0: Lt.gap1, y1: Lt.boardTop, n: 5 },
    ];
    let rowIdx = 0, seed = 1;
    const totalRows = 11;
    for (const tier of tiers) {
      let wsum = 0; for (let r = 0; r < tier.n; r++) wsum += 1 + r * 0.14;
      let y = tier.y0;
      for (let r = 0; r < tier.n; r++) {
        const rh = ((tier.y1 - tier.y0) * (1 + r * 0.14)) / wsum, yb = y + rh;
        const u = Math.max(2.6, rh * 0.4);
        const sg = ctx.createLinearGradient(0, y, 0, yb);
        sg.addColorStop(0, '#2b3a78'); sg.addColorStop(1, '#10183a');
        ctx.fillStyle = sg; ctx.fillRect(0, y, W, rh + 0.5);
        ctx.fillStyle = '#ffffff1c'; ctx.fillRect(0, y, W, 1);
        ctx.fillStyle = '#00000066'; ctx.fillRect(0, yb - 1.5, W, 1.5);
        const row = { a: 0.5 + 0.5 * (rowIdx / (totalRows - 1)), groups: CROWD.map(() => []), skins: SKIN.map(() => []), u, yb };
        const step = u * 2.35;
        for (let x = step * (0.3 + rnd(seed++) * 0.5); x < W + step; x += step) {
          // pasillos de escalera
          const nearAisle = [1, 2, 3, 4, 5].some((k) => Math.abs(x - (W * k) / 6) < u * 1.7);
          if (nearAisle || rnd(seed++) < 0.06) continue;
          const k = rnd(seed++), p = { x: x + (rnd(seed++) - 0.5) * u * 0.5, y: yb, u, ph: rnd(seed++) * 9, row };
          row.groups[Math.floor(k * 8)].push(p); row.skins[Math.floor(rnd(seed++) * 4)].push(p); people.push(p);
        }
        rows.push(row);
        y = yb; rowIdx++;
      }
      // escaleras de los pasillos
      ctx.fillStyle = '#3a4a8a66';
      for (let k = 1; k <= 5; k++) ctx.fillRect((W * k) / 6 - 5, tier.y0, 10, tier.y1 - tier.y0);
    }
    // pasarela entre los dos anillos con una cinta de luces y salidas
    const gy = Lt.gap0, gh2 = Lt.gap1 - Lt.gap0;
    ctx.fillStyle = '#080d24'; ctx.fillRect(0, gy, W, gh2);
    ctx.fillStyle = '#ffd23f'; for (let x = 6; x < W; x += 14) ctx.fillRect(x, gy + gh2 * 0.42, 6, 2);
    ctx.fillStyle = '#12224f'; for (let k = 0; k < 8; k++) { const x = (W * (k + 0.5)) / 8; ctx.beginPath(); ctx.roundRect(x - 9, gy + 1, 18, gh2 - 1, [8, 8, 0, 0]); ctx.fill(); }
  }

  function quadLine(xa, ya, xb, yb, wa, wb) { // línea con grosor en perspectiva
    ctx.beginPath(); ctx.moveTo(xa - wa / 2, ya); ctx.lineTo(xa + wa / 2, ya); ctx.lineTo(xb + wb / 2, yb); ctx.lineTo(xb - wb / 2, yb); ctx.closePath(); ctx.fill();
  }

  function drawFront(G, Lt) {
    const y0 = G.goalY, N = netGeo(G), ph = H - y0;
    // banderas colgadas en la baranda de la tribuna baja
    for (const [f, c1, c2] of [[0.14, '#ff4d7e', '#fff'], [0.3, '#2f7bff', '#ffd23f'], [0.7, '#ffd23f', '#2f7bff'], [0.86, '#fff', '#ff4d7e']]) {
      const bw = Math.max(28, W * 0.06), bh = (Lt.boardTop - Lt.gap1) * 0.32, bx = W * f - bw / 2;
      ctx.fillStyle = c1; ctx.fillRect(bx, Lt.boardTop - bh, bw, bh);
      ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(bx, Lt.boardTop - bh); ctx.lineTo(bx + bw, Lt.boardTop - bh); ctx.lineTo(bx + bw, Lt.boardTop - bh * 0.62); ctx.lineTo(bx, Lt.boardTop - bh * 0.35); ctx.fill();
      ctx.fillStyle = '#00000033'; ctx.fillRect(bx, Lt.boardTop - bh, bw, 2);
    }
    // cartel led con publicidad
    const bh = Lt.boardBottom - Lt.boardTop;
    ctx.fillStyle = '#05081a'; ctx.fillRect(0, Lt.boardTop - 3, W, bh + 5);
    const pw = Math.max(110, W / 6.5), brands = ['DOGGY', 'KIBBLE', 'PAWS', 'WOOF', 'BARK', 'FETCH'];
    const cols = [['#c8102e', '#fff'], ['#0a6cff', '#fff'], ['#ffd23f', '#14213d'], ['#13a35b', '#fff'], ['#ff7a2e', '#fff'], ['#7b3ff2', '#fff']];
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let i = 0, x = -pw * 0.25; x < W; i++, x += pw) {
      const [bg, fg] = cols[i % 6];
      const pg = ctx.createLinearGradient(0, Lt.boardTop, 0, Lt.boardBottom);
      pg.addColorStop(0, bg); pg.addColorStop(1, bg + 'bb');
      ctx.fillStyle = pg; ctx.fillRect(x + 2, Lt.boardTop, pw - 4, bh);
      ctx.fillStyle = fg; ellipse(x + pw * 0.16, Lt.boardTop + bh * 0.5, bh * 0.14, bh * 0.12); ctx.fill();
      for (const [dx, dy] of [[-0.19, -0.2], [-0.07, -0.3], [0.07, -0.3], [0.19, -0.2]]) { ellipse(x + pw * 0.16 + dx * bh, Lt.boardTop + bh * (0.5 + dy * 0.5), bh * 0.05, bh * 0.065); ctx.fill(); }
      ctx.font = `900 ${Math.round(bh * 0.46)}px system-ui, sans-serif`;
      ctx.fillText(brands[i % 6], x + pw * 0.28, Lt.boardTop + bh * 0.52, pw * 0.62);
    }
    const gl = ctx.createLinearGradient(0, Lt.boardTop, 0, Lt.boardBottom);
    gl.addColorStop(0, '#ffffff40'); gl.addColorStop(0.45, '#ffffff08'); gl.addColorStop(1, '#00000055');
    ctx.fillStyle = gl; ctx.fillRect(0, Lt.boardTop, W, bh);
    // franja de césped detrás del arco (más oscura, más lejos)
    const back = ctx.createLinearGradient(0, Lt.boardBottom, 0, y0);
    back.addColorStop(0, '#1f6a2c'); back.addColorStop(1, '#277a33');
    ctx.fillStyle = back; ctx.fillRect(0, Lt.boardBottom, W, y0 - Lt.boardBottom + 1);
    ctx.fillStyle = '#00000044'; ctx.fillRect(0, Lt.boardBottom, W, 3);
    // césped
    const grass = ctx.createLinearGradient(0, y0, 0, H);
    grass.addColorStop(0, '#2c8a37'); grass.addColorStop(1, '#40b64c');
    ctx.fillStyle = grass; ctx.fillRect(0, y0, W, ph);
    let y = y0, h = ph * 0.05, i = 0;
    while (y < H) { ctx.fillStyle = i++ % 2 ? '#ffffff14' : '#00000012'; ctx.fillRect(0, y, W, h); y += h; h *= 1.35; }
    // textura: briznas en perspectiva
    const blades = Math.min(3600, Math.round((W * H) / 130));
    const styles = ['#0000001c', '#ffffff1a', '#c6ff9a14'];
    for (let s = 0; s < 3; s++) {
      ctx.strokeStyle = styles[s]; ctx.lineWidth = 1; ctx.beginPath();
      for (let k = s; k < blades; k += 3) {
        const u = Math.pow(rnd(k * 3.1), 0.8), by = y0 + ph * u, bx = rnd(k * 5.7 + 2) * W, len = 2 + 9 * u, a = (rnd(k * 1.9) - 0.5) * 0.8;
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.sin(a) * len, by - Math.cos(a) * len);
      }
      ctx.stroke();
    }
    // desgaste: área del arco y punto penal
    ctx.fillStyle = 'rgba(120,90,45,0.16)'; ellipse(G.cx, y0 + ph * 0.03, G.gw * 0.34, ph * 0.045); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,45,0.26)'; ellipse(G.cx, G.ballY + G.r0 * 0.9, G.r0 * 1.7, G.r0 * 0.55); ctx.fill();
    // luz de los reflectores sobre el césped
    ctx.save(); ctx.translate(G.cx, y0 + ph * 0.42); ctx.scale(1, 0.5);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.62); pool.addColorStop(0, '#ffffff22'); pool.addColorStop(1, '#ffffff00');
    ctx.fillStyle = pool; ctx.fillRect(-W, -H, W * 2, H * 2); ctx.restore();
    // sombra del arco sobre el pasto
    const sh = ctx.createLinearGradient(0, y0, 0, y0 + G.gh * 0.1);
    sh.addColorStop(0, '#00000055'); sh.addColorStop(1, '#00000000');
    ctx.fillStyle = sh; ctx.fillRect(N.x0 - G.gw * 0.02, y0, G.gw * 1.04, G.gh * 0.1);
    // interior de la red (oscuro, da profundidad)
    ctx.fillStyle = '#00000047'; ctx.fillRect(N.bx0, N.bt, N.bx1 - N.bx0, N.bb - N.bt);
    ctx.fillStyle = '#0000002e';
    ctx.beginPath(); ctx.moveTo(N.x0, G.gTop); ctx.lineTo(N.bx0, N.bt); ctx.lineTo(N.bx0, N.bb); ctx.lineTo(N.x0, y0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(N.x1, G.gTop); ctx.lineTo(N.bx1, N.bt); ctx.lineTo(N.bx1, N.bb); ctx.lineTo(N.x1, y0); ctx.fill();
    ctx.fillStyle = '#00000038'; ctx.beginPath(); ctx.moveTo(N.x0, G.gTop); ctx.lineTo(N.x1, G.gTop); ctx.lineTo(N.bx1, N.bt); ctx.lineTo(N.bx0, N.bt); ctx.fill();
    // líneas del campo (el grosor crece hacia el frente)
    ctx.fillStyle = '#ffffffd9';
    const lw = (yy) => Math.max(2, H * 0.004) * (1 + ((yy - y0) / ph) * 1.6);
    const bxp = (frac, yy) => G.cx + frac * (W * 0.9) * (0.45 + ((yy - y0) / ph) * 0.7);
    const yb = y0 + ph * 0.3, yb2 = y0 + ph * 0.97;
    ctx.fillRect(0, y0 - lw(y0) / 2, W, lw(y0));
    for (const [f, yy] of [[0.38, yb], [0.78, yb2]]) {
      for (const s of [-1, 1]) quadLine(bxp(s * f, y0), y0, bxp(s * f, yy), yy, lw(y0), lw(yy));
      ctx.fillRect(bxp(-f, yy), yy - lw(yy) / 2, bxp(f, yy) - bxp(-f, yy), lw(yy));
    }
    // punto penal
    ctx.fillStyle = '#fff'; ellipse(G.cx, G.ballY + G.r0 * 0.9, G.r0 * 0.5, G.r0 * 0.22); ctx.fill();
    // haces de luz y halos de los reflectores (aditivos)
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const px of [0.1, 0.9]) {
      const x = W * px, ty = Math.max(10, Lt.standTop * 0.35);
      const beam = ctx.createLinearGradient(x, ty, G.cx, y0);
      beam.addColorStop(0, '#fff6c818'); beam.addColorStop(1, '#fff6c800');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(x - 14, ty); ctx.lineTo(x + 14, ty); ctx.lineTo(G.cx + (px < 0.5 ? 1 : -1) * W * 0.05 + (px < 0.5 ? W * 0.28 : -W * 0.28), y0); ctx.lineTo(G.cx + (px < 0.5 ? -1 : 1) * W * 0.3 + (px < 0.5 ? W * 0.05 : -W * 0.05), y0); ctx.fill();
      const halo = ctx.createRadialGradient(x, ty, 0, x, ty, H * 0.42);
      halo.addColorStop(0, '#fffbe0dd'); halo.addColorStop(0.12, '#fffbe088'); halo.addColorStop(0.4, '#cfe0ff22'); halo.addColorStop(1, '#cfe0ff00');
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H * 0.7);
      for (const [ang, ln] of [[0.2, 1], [-0.2, 1], [1.3, 0.7], [-1.3, 0.7]]) { // destellos en cruz
        ctx.strokeStyle = '#fffbe055'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 60 * ln, ty - Math.sin(ang) * 60 * ln); ctx.lineTo(x + Math.cos(ang) * 60 * ln, ty + Math.sin(ang) * 60 * ln); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // gente de la tribuna: salta cuando hay festejo, ola cuando se hace gol
  function crowdDraw() {
    const exc = clamp01(cheer / 1.2) * (cheer > 0 ? 1 : 0);
    for (const row of rows) {
      const u = row.u;
      ctx.globalAlpha = row.a;
      for (let c = 0; c < 8; c++) {
        const g = row.groups[c]; if (!g.length) continue;
        ctx.fillStyle = CROWD[c]; ctx.beginPath();
        for (const p of g) { const b = bob(p, exc); ctx.moveTo(p.x + u, p.y - u * 0.5 + b); ctx.ellipse(p.x, p.y - u * 0.5 + b, u, u * 0.9, 0, 0, TAU); }
        ctx.fill();
      }
      for (let s = 0; s < 4; s++) {
        const g = row.skins[s]; if (!g.length) continue;
        ctx.fillStyle = SKIN[s]; ctx.beginPath();
        for (const p of g) { const b = bob(p, exc); ctx.moveTo(p.x + u * 0.55, p.y - u * 1.65 + b); ctx.arc(p.x, p.y - u * 1.65 + b, u * 0.55, 0, TAU); }
        ctx.fill();
      }
      if (exc > 0.05 && u > 3.4) { // brazos en alto
        ctx.strokeStyle = '#e0b088'; ctx.lineWidth = u * 0.38; ctx.lineCap = 'round'; ctx.beginPath();
        for (const g of row.groups) for (const p of g) {
          const b = bob(p, exc), r = exc * (0.6 + 0.4 * Math.sin(t * 9 + p.ph));
          for (const s of [-1, 1]) { ctx.moveTo(p.x + s * u * 0.8, p.y - u * 0.9 + b); ctx.lineTo(p.x + s * u * (1.0 + r * 0.3), p.y - u * (1.1 + r * 1.5) + b); }
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  function bob(p, exc) {
    const idle = Math.sin(t * (2 + (p.ph % 2)) + p.ph) * p.u * 0.06;
    if (!exc) return idle;
    const wave = Math.max(0, Math.sin(p.x * 0.014 - t * 7)); // la ola recorre la tribuna
    return idle - exc * p.u * (0.35 * Math.abs(Math.sin(t * (7 + (p.ph % 3)) + p.ph * 2)) + 0.8 * wave);
  }

  function drawFx() {
    // humo y bengalas del gol
    for (const s of smoke) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life / s.max * 1.6)) * 0.5;
      const sz = s.s0 * (1 + (1 - s.life / s.max) * 3.2);
      ctx.drawImage(smokeSpr[s.c], s.x - sz / 2, s.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    if (flare > 0 && L) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const fx of [0.07, 0.93]) {
        const fl = 0.7 + Math.random() * 0.3, x = W * fx, y = L.boardTop - 4;
        const g = ctx.createRadialGradient(x, y, 0, x, y, H * 0.12 * fl);
        g.addColorStop(0, '#ffe0e0ff'); g.addColorStop(0.15, '#ff4455aa'); g.addColorStop(1, '#ff223300');
        ctx.fillStyle = g; ctx.fillRect(x - H * 0.13, y - H * 0.13, H * 0.26, H * 0.26);
      }
      ctx.restore();
    }
    // flashes de cámara en la tribuna
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of flashes) {
      const a = Math.max(0, f.life / f.max), r = f.u * (2 + 6 * a);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`; ellipse(f.x, f.y, r * 0.25, r * 0.25); ctx.fill();
      ctx.strokeStyle = `rgba(255,250,220,${0.8 * a})`; ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.moveTo(f.x - r, f.y); ctx.lineTo(f.x + r, f.y); ctx.moveTo(f.x, f.y - r); ctx.lineTo(f.x, f.y + r); ctx.stroke();
    }
    ctx.restore();
  }

  // red con volumen: fondo, laterales y techo; vibra cuando entra la pelota
  function net(G) {
    const { x0, x1, bx0, bx1, bt, bb } = netGeo(G), { gTop, goalY, gw, gh } = G;
    const hit = shot && shot.outcome === 'goal' ? G.target[shot.dir] : null;
    const amp = hit ? Math.exp(-netT * 1.7) * gh * 0.16 : 0;
    const P = (px, py) => {
      if (!hit) return [px, py];
      const dx = px - hit[0], dy = py - hit[1], d = Math.hypot(dx, dy);
      const b = amp * Math.exp(-(d * d) / (gw * 0.22) ** 2) * Math.sin(netT * 15 - d / (gw * 0.12));
      return [px + b * 0.5, py + b];
    };
    ctx.save();
    // varillas traseras del arco
    ctx.strokeStyle = '#bfc8d4aa'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, gTop); ctx.lineTo(bx0, bt); ctx.moveTo(x1, gTop); ctx.lineTo(bx1, bt); ctx.moveTo(x0, goalY); ctx.lineTo(bx0, bb); ctx.moveTo(x1, goalY); ctx.lineTo(bx1, bb);
    ctx.moveTo(bx0, bb); ctx.lineTo(bx0, bt); ctx.lineTo(bx1, bt); ctx.lineTo(bx1, bb); ctx.stroke();
    const path = new Path2D();
    const seg = (a, b, n) => { // línea curva a trozos para que la ondulación se vea
      for (let i = 0; i <= n; i++) { const p = P(...lerpPt(a, b, i / n)); if (i) path.lineTo(p[0], p[1]); else path.moveTo(p[0], p[1]); }
    };
    const nc = 22, nr = 9; // paño del fondo
    for (let i = 0; i <= nc; i++) { const px = lerp(bx0, bx1, i / nc); seg([px, bt], [px, bb], 10); }
    for (let j = 0; j <= nr; j++) { const py = lerp(bt, bb, j / nr); seg([bx0, py], [bx1, py], 22); }
    for (let j = 0; j <= 8; j++) { // laterales
      const v = j / 8;
      seg([x0, lerp(gTop, goalY, v)], [bx0, lerp(bt, bb, v)], 4); seg([x1, lerp(gTop, goalY, v)], [bx1, lerp(bt, bb, v)], 4);
    }
    for (let d = 1; d <= 6; d++) {
      const k = d / 7;
      seg([lerp(x0, bx0, k), lerp(gTop, bt, k)], [lerp(x0, bx0, k), lerp(goalY, bb, k)], 6);
      seg([lerp(x1, bx1, k), lerp(gTop, bt, k)], [lerp(x1, bx1, k), lerp(goalY, bb, k)], 6);
    }
    for (let i = 0; i <= 16; i++) { const u = i / 16; seg([lerp(x0, x1, u), gTop], [lerp(bx0, bx1, u), bt], 4); } // techo
    for (let d = 1; d <= 5; d++) { const k = d / 6; seg([lerp(x0, bx0, k), lerp(gTop, bt, k)], [lerp(x1, bx1, k), lerp(gTop, bt, k)], 16); }
    ctx.lineWidth = 2; ctx.strokeStyle = '#00000038'; ctx.save(); ctx.translate(0.8, 1.3); ctx.stroke(path); ctx.restore();
    ctx.lineWidth = 1.1; ctx.strokeStyle = '#ffffff70'; ctx.stroke(path);
    ctx.restore();
  }

  // postes y travesaño con volumen
  function frame3(G) {
    const { cx, gw, gTop, goalY } = G, x0 = cx - gw / 2, th = Math.max(6, gw * 0.014);
    const p = () => { ctx.beginPath(); ctx.moveTo(x0, goalY); ctx.lineTo(x0, gTop); ctx.lineTo(x0 + gw, gTop); ctx.lineTo(x0 + gw, goalY); ctx.stroke(); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(2, 3); ctx.strokeStyle = '#00000040'; ctx.lineWidth = th + 3; p(); ctx.restore();
    ctx.strokeStyle = '#e4e9f0'; ctx.lineWidth = th; p();
    ctx.save(); ctx.translate(th * 0.26, th * 0.26); ctx.strokeStyle = '#a9b3c2'; ctx.lineWidth = th * 0.32; p(); ctx.restore();
    ctx.save(); ctx.translate(-th * 0.2, -th * 0.2); ctx.strokeStyle = '#ffffffee'; ctx.lineWidth = th * 0.3; p(); ctx.restore();
    ctx.fillStyle = '#c3ccd8'; for (const px of [x0, x0 + gw]) { ellipse(px, goalY + 2, th * 0.9, th * 0.35); ctx.fill(); }
  }

  const FUR = { dog: ['#b3622c', '#7a3d14', '#e0a566'], cat: ['#9aa0a8', '#656b75', '#d6d9de'] };
  // Dibuja un jugador de frente o de espalda. h = alto total.
  // o: back, rot, up (brazos 0..1), look, swing (-1 atrás..1 impacto), kicker, run/runT, spread, squash, sx, jersey/trim/shorts/sock/boot, glove, num, mood ('happy'|'sad'), hands ('head')
  function player(kind, x, y, h, o = {}) {
    const [fur, dark, light] = FUR[kind];
    const w = h * 0.5, back = !!o.back, mood = o.mood || '';
    const jersey = o.jersey || '#2f7bff', trim = o.trim || '#ffffff', shorts = o.shorts || '#101a3a', sock = o.sock || jersey;
    const sw = o.swing || 0, run = o.run || 0, rp = o.runT || 0;
    ctx.save();
    ctx.fillStyle = '#00000052'; ellipse(x, y + h * 0.006, w * (0.85 + Math.abs(o.rot || 0) * 0.3), h * 0.05); ctx.fill();
    ctx.translate(x, y); ctx.scale(o.sx == null ? 1 : o.sx, 1 - (o.squash || 0) * 0.1);
    ctx.translate(0, -h * 0.35); ctx.rotate(o.rot || 0); ctx.translate(0, h * 0.35);
    const tail = () => {
      ctx.save(); ctx.lineCap = 'round';
      const wag = Math.sin(t * (mood === 'happy' ? 18 : 6)) * h * (mood === 'happy' ? 0.07 : 0.03);
      if (kind === 'dog') {
        ctx.strokeStyle = dark; ctx.lineWidth = h * 0.055; ctx.beginPath(); ctx.moveTo(w * 0.1, -h * 0.2); ctx.quadraticCurveTo(w * 0.62 + wag, -h * 0.2, w * 0.68 + wag, -h * 0.44); ctx.stroke();
      } else {
        ctx.strokeStyle = fur; ctx.lineWidth = h * 0.05; ctx.beginPath(); ctx.moveTo(-w * 0.1, -h * 0.2); ctx.bezierCurveTo(-w * 0.8, -h * 0.1, -w * 0.5 + wag, -h * 0.42, -w * 0.72 + wag, -h * 0.58); ctx.stroke();
        ctx.fillStyle = dark; ellipse(-w * 0.72 + wag, -h * 0.58, h * 0.03, h * 0.03); ctx.fill();
      }
      ctx.restore();
    };
    if (!back) tail();
    // piernas: short, pelaje, media con franja y botín
    for (const s of [-1, 1]) {
      let lift = 0, shift = 0, sc = 1;
      if (run) lift = Math.max(0, Math.sin(rp * 14 + (s > 0 ? 0 : Math.PI))) * h * 0.05 * run;
      if (o.kicker && s === 1) { lift = Math.abs(Math.min(0, sw)) * h * 0.1 + Math.max(0, sw) * h * 0.035; shift = -Math.max(0, sw) * w * 0.16; sc = 1 - Math.max(0, sw) * 0.2; }
      ctx.save(); ctx.translate(s * w * 0.26 + shift, -h * 0.19 - lift); ctx.scale(1, sc);
      if (o.spread) ctx.rotate(s * o.spread * 0.45);
      ctx.fillStyle = dark; ctx.fillRect(-w * 0.09, h * 0.07, w * 0.18, h * 0.05);
      ctx.fillStyle = sock; ctx.fillRect(-w * 0.12, h * 0.105, w * 0.24, h * 0.065);
      ctx.fillStyle = trim; ctx.fillRect(-w * 0.12, h * 0.118, w * 0.24, h * 0.014);
      ctx.fillStyle = shorts; ctx.beginPath(); ctx.roundRect(-w * 0.18, 0, w * 0.36, h * 0.095, h * 0.02); ctx.fill();
      ctx.fillStyle = '#ffffff22'; ctx.fillRect(-w * 0.18, 0, w * 0.05, h * 0.095);
      ctx.fillStyle = '#14141b'; ellipse(0, h * 0.178, w * 0.2, h * 0.032); ctx.fill();
      ctx.fillStyle = o.boot || '#ff2d7a'; ellipse(w * 0.03 * s, h * 0.172, w * 0.1, h * 0.012); ctx.fill();
      ctx.fillStyle = '#ffffffaa'; ctx.fillRect(-w * 0.18, h * 0.198, w * 0.36, h * 0.006);
      ctx.restore();
    }
    // brazos (el pelaje; la manga se dibuja encima de la camiseta)
    const up = o.up || 0, arms = [];
    ctx.lineCap = 'round'; ctx.lineWidth = h * 0.1;
    for (const s of [-1, 1]) {
      const ax = s * w * 0.5, ay = -h * 0.5;
      let ex = s * w * (0.7 + up * 0.15), ey = -h * (0.24 + up * 0.62) + s * sw * h * 0.05 + (run ? Math.sin(rp * 14 + (s > 0 ? Math.PI : 0)) * h * 0.05 * run : 0);
      if (o.hands === 'head') { ex = s * h * 0.27; ey = -h * 0.72; }
      arms.push([ax, ay, ex, ey, s]);
      ctx.strokeStyle = fur; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
    }
    // cuello
    ctx.fillStyle = dark; ellipse(0, -h * 0.59, w * 0.2, h * 0.05); ctx.fill();
    // camiseta
    const jg = ctx.createLinearGradient(0, -h * 0.58, 0, -h * 0.15);
    jg.addColorStop(0, '#ffffff38'); jg.addColorStop(0.5, '#ffffff00'); jg.addColorStop(1, '#00000050');
    ctx.fillStyle = jersey; ctx.beginPath(); ctx.roundRect(-w * 0.5, -h * 0.58, w, h * 0.43, h * 0.08); ctx.fill();
    ctx.fillStyle = jg; ctx.fill();
    ctx.fillStyle = trim + '88'; ctx.fillRect(-w * 0.5, -h * 0.5, w * 0.06, h * 0.33); ctx.fillRect(w * 0.44, -h * 0.5, w * 0.06, h * 0.33);
    ctx.fillStyle = '#00000030'; ctx.fillRect(-w * 0.5, -h * 0.185, w, h * 0.03);
    // cuello de la camiseta
    ctx.fillStyle = trim; ctx.beginPath();
    if (back) { ctx.ellipse(0, -h * 0.575, w * 0.2, h * 0.04, 0, 0, Math.PI); ctx.fill(); }
    else { ctx.moveTo(-w * 0.2, -h * 0.58); ctx.lineTo(w * 0.2, -h * 0.58); ctx.lineTo(0, -h * 0.5); ctx.closePath(); ctx.fill(); ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-w * 0.14, -h * 0.58); ctx.lineTo(w * 0.14, -h * 0.58); ctx.lineTo(0, -h * 0.525); ctx.fill(); }
    if (back) { // número en la espalda
      ctx.fillStyle = trim; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${Math.round(h * 0.2)}px system-ui, sans-serif`;
      ctx.fillText(o.num || '9', 0, -h * 0.36);
    } else { // escudo y marca
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); const cxs = -w * 0.22, cys = -h * 0.47, sz = h * 0.05;
      ctx.moveTo(cxs - sz, cys - sz); ctx.lineTo(cxs + sz, cys - sz); ctx.lineTo(cxs + sz, cys + sz * 0.3); ctx.quadraticCurveTo(cxs, cys + sz * 1.5, cxs - sz, cys + sz * 0.3); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = dark; ellipse(cxs, cys, sz * 0.4, sz * 0.35); ctx.fill();
      ctx.strokeStyle = trim; ctx.lineWidth = h * 0.012; ctx.beginPath(); ctx.moveTo(w * 0.14, -h * 0.46); ctx.quadraticCurveTo(w * 0.22, -h * 0.5, w * 0.3, -h * 0.45); ctx.stroke();
      if (o.num) { ctx.fillStyle = trim; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${Math.round(h * 0.11)}px system-ui, sans-serif`; ctx.fillText(o.num, w * 0.02, -h * 0.3); }
    }
    // mangas, manos y guantes
    for (const [ax, ay, ex, ey, s] of arms) {
      ctx.lineWidth = h * 0.115; ctx.strokeStyle = jersey; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ax, ex, 0.32), lerp(ay, ey, 0.32)); ctx.stroke();
      ctx.lineWidth = h * 0.118; ctx.strokeStyle = trim; ctx.beginPath(); ctx.moveTo(lerp(ax, ex, 0.3), lerp(ay, ey, 0.3)); ctx.lineTo(lerp(ax, ex, 0.34), lerp(ay, ey, 0.34)); ctx.stroke();
      if (o.glove) {
        ctx.fillStyle = o.glove; ellipse(ex, ey, h * 0.09, h * 0.1); ctx.fill();
        ctx.fillStyle = '#ffffffbb'; ctx.fillRect(ex - h * 0.085, ey + h * 0.055, h * 0.17, h * 0.025);
        ctx.strokeStyle = '#00000044'; ctx.lineWidth = 1.2; ctx.beginPath(); for (const k of [-0.03, 0.01, 0.05]) { ctx.moveTo(ex + h * k, ey - h * 0.08); ctx.lineTo(ex + h * k, ey - h * 0.01); } ctx.stroke();
      } else { ctx.fillStyle = light; ellipse(ex, ey, h * 0.058, h * 0.062); ctx.fill(); }
      void s;
    }
    if (back) tail();
    // cabeza
    const hy = -h * 0.78 + (mood === 'sad' ? h * 0.025 : 0);
    if (kind === 'dog') {
      ctx.fillStyle = dark; const fl = o.up > 0.6 ? Math.sin(t * 14) * 0.12 : 0;
      for (const s of [-1, 1]) { ellipse(s * h * 0.22, hy + h * 0.06, h * 0.075, h * 0.16, s * 0.3 + fl * s); ctx.fill(); }
    } else {
      for (const s of [-1, 1]) {
        ctx.fillStyle = fur; ctx.beginPath(); ctx.moveTo(s * h * 0.07, hy - h * 0.1); ctx.lineTo(s * h * 0.23, hy - h * 0.08); ctx.lineTo(s * h * 0.2, hy - h * 0.31); ctx.closePath(); ctx.fill();
        ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(s * h * 0.17, hy - h * 0.255); ctx.lineTo(s * h * 0.2, hy - h * 0.31); ctx.lineTo(s * h * 0.225, hy - h * 0.09); ctx.lineTo(s * h * 0.205, hy - h * 0.1); ctx.closePath(); ctx.fill();
        if (!back) { ctx.fillStyle = '#f4a6b8'; ctx.beginPath(); ctx.moveTo(s * h * 0.1, hy - h * 0.11); ctx.lineTo(s * h * 0.19, hy - h * 0.11); ctx.lineTo(s * h * 0.185, hy - h * 0.23); ctx.closePath(); ctx.fill(); }
      }
    }
    ctx.fillStyle = fur; ellipse(0, hy, h * 0.24, h * 0.21); ctx.fill();
    ctx.fillStyle = '#00000022'; ellipse(0, hy + h * 0.14, h * 0.2, h * 0.07); ctx.fill(); // sombra bajo el mentón
    ctx.fillStyle = '#ffffff18'; ellipse(-h * 0.06, hy - h * 0.09, h * 0.13, h * 0.07); ctx.fill();
    // pelaje: mechón y rayas
    ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.4, h * 0.016); ctx.lineCap = 'round'; ctx.beginPath();
    if (kind === 'cat') { for (const k of [-1, 0, 1]) { ctx.moveTo(k * h * 0.07, hy - h * 0.205); ctx.lineTo(k * h * 0.06, hy - h * 0.12); } }
    else { ctx.moveTo(-h * 0.03, hy - h * 0.205); ctx.quadraticCurveTo(0, hy - h * 0.27, h * 0.04, hy - h * 0.2); ctx.moveTo(h * 0.0, hy - h * 0.205); ctx.quadraticCurveTo(h * 0.06, hy - h * 0.25, h * 0.09, hy - h * 0.18); }
    ctx.stroke();
    if (!back) {
      const lk = (o.look || 0) * h * 0.022;
      if (kind === 'dog') {
        ctx.fillStyle = dark; ellipse(h * 0.1, hy - h * 0.03, h * 0.085, h * 0.09); ctx.fill(); // mancha en un ojo
        ctx.fillStyle = light; ellipse(0, hy + h * 0.07, h * 0.115, h * 0.085); ctx.fill();
        ctx.fillStyle = '#16121c'; ellipse(0, hy + h * 0.035, h * 0.048, h * 0.032); ctx.fill();
        ctx.fillStyle = '#ffffff99'; ellipse(-h * 0.012, hy + h * 0.027, h * 0.014, h * 0.008); ctx.fill();
        ctx.fillStyle = '#00000033'; for (const s of [-1, 1]) for (const k of [0, 1]) { ellipse(s * h * (0.05 + k * 0.025), hy + h * (0.085 + k * 0.012), h * 0.008, h * 0.008); ctx.fill(); }
      } else {
        ctx.fillStyle = '#f08aa4'; ctx.beginPath(); ctx.moveTo(-h * 0.03, hy + h * 0.04); ctx.lineTo(h * 0.03, hy + h * 0.04); ctx.lineTo(0, hy + h * 0.075); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffffffbb'; ctx.lineWidth = 1.4; ctx.beginPath();
        for (const s of [-1, 1]) for (const k of [-1, 1]) { ctx.moveTo(s * h * 0.07, hy + h * 0.07); ctx.lineTo(s * h * 0.22, hy + h * 0.07 + k * h * 0.035); }
        ctx.stroke();
      }
      // ojos
      for (const s of [-1, 1]) {
        const ex = s * h * 0.095, ey = hy - h * 0.03;
        if (mood === 'happy') { ctx.strokeStyle = '#16121c'; ctx.lineWidth = h * 0.02; ctx.beginPath(); ctx.arc(ex, ey + h * 0.015, h * 0.045, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); continue; }
        ctx.fillStyle = '#fff'; ellipse(ex, ey, h * 0.06, h * (mood === 'sad' ? 0.052 : 0.065)); ctx.fill();
        ctx.fillStyle = kind === 'cat' ? '#2c9a4a' : '#3a2410'; ellipse(ex + lk, ey + h * 0.005, h * 0.032, h * 0.042); ctx.fill();
        ctx.fillStyle = '#10101a'; if (kind === 'cat') ellipse(ex + lk, ey + h * 0.005, h * 0.01, h * 0.036); else ellipse(ex + lk, ey + h * 0.005, h * 0.02, h * 0.026); ctx.fill();
        ctx.fillStyle = '#ffffffee'; ellipse(ex + lk - h * 0.01, ey - h * 0.012, h * 0.01, h * 0.01); ctx.fill();
        ctx.strokeStyle = dark; ctx.lineWidth = h * 0.016; ctx.beginPath(); // cejas
        const tilt = mood === 'sad' ? -h * 0.03 : mood === 'focus' ? h * 0.02 : 0;
        ctx.moveTo(ex - s * h * 0.05, ey - h * 0.085 + (mood === 'sad' ? 0 : tilt)); ctx.lineTo(ex + s * h * 0.05, ey - h * 0.085 + (mood === 'sad' ? tilt : 0)); ctx.stroke();
        if (mood === 'sad') { ctx.fillStyle = '#8fd8ffcc'; ellipse(ex + s * h * 0.03, ey + h * 0.09 + Math.abs(Math.sin(t * 3)) * h * 0.02, h * 0.014, h * 0.024); ctx.fill(); }
      }
      // boca
      const my = hy + h * (kind === 'dog' ? 0.115 : 0.1);
      ctx.strokeStyle = '#2a1410'; ctx.lineWidth = h * 0.014;
      if (mood === 'happy') { ctx.fillStyle = '#5a1020'; ctx.beginPath(); ctx.ellipse(0, my, h * 0.055, h * 0.045, 0, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#ff7f9b'; ellipse(0, my + h * 0.03, h * 0.028, h * 0.016); ctx.fill(); }
      else if (mood === 'sad') { ctx.beginPath(); ctx.arc(0, my + h * 0.04, h * 0.04, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(0, my - h * 0.012, h * 0.035, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    }
    ctx.restore();
  }

  // pelota con paneles que giran en 3D, brillo y sombreado
  const ICO = (() => { const p = (1 + Math.sqrt(5)) / 2, v = []; for (const a of [-1, 1]) for (const b of [-p, p]) v.push([0, a, b], [a, b, 0], [b, 0, a]); return v.map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }); })();
  function ballShadow(x, y, r, lift) {
    ctx.fillStyle = `rgba(0,0,0,${Math.max(0.12, 0.38 - lift * 0.35)})`; ellipse(x, y, r * (1 + lift * 0.2), r * 0.3); ctx.fill();
  }
  function ball(x, y, r, ax, ay) {
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
    ctx.fillStyle = '#f6f6f6'; ctx.fillRect(-r, -r, r * 2, r * 2);
    const ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay);
    ctx.fillStyle = '#1d1d22';
    for (const [vx, vy, vz] of ICO) {
      const y1 = vy * ca - vz * sa, z1 = vy * sa + vz * ca, x2 = vx * cb + z1 * sb, z2 = -vx * sb + z1 * cb;
      if (z2 < -0.1) continue;
      const px = x2 * r, py = y1 * r, f = Math.max(0.12, z2), ang = Math.atan2(py, px);
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.scale(f, 1);
      ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + ax; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3); } ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    const sh = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
    sh.addColorStop(0, '#ffffff66'); sh.addColorStop(0.5, '#ffffff00'); sh.addColorStop(1, '#00000066');
    ctx.fillStyle = sh; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = '#00000040'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }

  // posición de la pelota (x, y, radio) según la fase
  function ballPos(G) {
    const spot = [G.cx, G.ballY];
    if (!shot) return { x: spot[0], y: spot[1], r: G.r0, ax: 0, ay: 0, gy: spot[1] + G.r0 * 0.95, lift: 0 };
    const kf = Math.max(0, (shot.f * FLIGHT - KICK_AT) / (FLIGHT - KICK_AT)); // 0 hasta que el pie pega
    const f = Math.min(1, kf);
    let [tx, ty] = G.target[shot.dir];
    if (shot.miss) { tx = G.cx + (shot.dir === 'left' ? -1 : shot.dir === 'right' ? 1 : 0.3) * G.gw * 0.62; ty = G.gTop - G.gh * 0.55; }
    const e = 1 - (1 - f) * (1 - f);
    let x = spot[0] + (tx - spot[0]) * e;
    let y = spot[1] + (ty - spot[1]) * e - Math.sin(f * Math.PI) * H * 0.06;
    let r = G.r0 + (G.r0 * 0.52 - G.r0) * e;
    let ground = (G.ballY + G.r0 * 0.95) + (G.goalY - G.ballY) * e; // dónde cae la sombra
    let rt = 0;
    if (phase === 'result' || phase === 'over') {
      rt = Math.min(resT, 1.3);
      if (shot.outcome === 'saved') { // rebota y cae
        x += (shot.dir === 'left' ? -1 : shot.dir === 'right' ? 1 : 0.5) * G.gw * 0.22 * rt;
        y += (-rt * 1.4 + rt * rt * 2.2) * G.gh * 0.35;
      } else if (shot.outcome === 'goal') { const b = Math.min(resT, 0.7); y += b * G.gh * 0.1 + Math.abs(Math.sin(resT * 7)) * -G.gh * 0.02 * Math.exp(-resT * 3); x += (tx - G.cx) * 0.03 * b; }
      else { y -= resT * H * 0.25; r *= Math.max(0.3, 1 - resT * 0.4); }
    }
    return { x, y, r, ax: f * 16 + rt * 5, ay: f * 5 * (shot.dir === 'left' ? -1 : 1) + rt * 2, gy: ground, lift: Math.min(1, Math.max(0, (ground - y) / (H * 0.3))) };
  }

  // arquero: quién es y cómo se lanza (agacharse, impulso, extensión, caída)
  function keeperPose(G) {
    let dir = null, d = 0;
    if (phase === 'aim' || (phase === 'flight' && shot.side === 'dog')) {
      // el arquero bot adivina cuando sale la pelota y se tira apenas después
      if (shot && shot.side === 'dog') { dir = shot.botKeeper; d = Math.min(1, Math.max(0, (shot.f * FLIGHT - KICK_AT) / DIVE)); }
    } else if (keeper.dir) { dir = keeper.dir; d = Math.min(1, keeper.t / DIVE); }
    if (phase === 'result' || phase === 'over') {
      if (shot.side === 'dog') { dir = shot.botKeeper; d = 1; } else if (keeper.dir) { dir = keeper.dir; d = 1; }
    }
    const e = d * (2 - d);
    const kh = G.gh * 0.62;
    let x = G.cx, y = G.goalY - G.gh * 0.03, rot = 0, up = 0, squash = 0, spread = 0, mood = '', hands = '';
    if (dir) squash = d < 0.25 ? Math.sin((d / 0.25) * Math.PI) * 0.9 : 0;
    if (dir === 'left') { x -= G.gw * 0.15 * e; y -= G.gh * 0.07 * e; rot = -1.1 * e; up = 0.7 * e; }
    else if (dir === 'right') { x += G.gw * 0.15 * e; y -= G.gh * 0.07 * e; rot = 1.1 * e; up = 0.7 * e; }
    else if (dir === 'up') { y -= G.gh * 0.2 * e; up = e; }
    else { up = 0.15 + Math.sin(t * 4) * 0.12; x += Math.sin(t * 1.7) * G.gw * 0.01; squash = 0.5 + 0.5 * Math.sin(t * 4); }
    spread = dir ? e : 0;
    const res = phase === 'result' || phase === 'over' ? shot.outcome : null;
    if (res) {
      const settle = clamp01(resT / 0.45);
      if (dir && dir !== 'up') { y += G.gh * 0.06 * settle; up *= 1 - 0.3 * settle; }
      else if (dir === 'up') y += G.gh * 0.2 * settle;
      if (res === 'goal') { mood = 'sad'; if (!dir) { up = 0.1; squash = 0.2; } }
      else {
        mood = 'happy'; const cel = clamp01((resT - 0.4) / 0.4);
        rot *= 1 - cel * 0.8; up = lerp(up, 1, cel); y -= Math.abs(Math.sin(t * 10)) * G.gh * 0.05 * cel; spread *= 1 - cel;
        if (res === 'miss' && !dir) { up = 0.2 + cel * 0.6; }
      }
    }
    return { x, y, h: kh, rot, up, squash, spread, mood, hands };
  }

  function scene() {
    const G = geo();
    buildBg(G);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#04081c'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
    // cámara: leve zoom hacia el arco cuando se patea
    const pvY = G.gTop + G.gh * 0.55;
    ctx.translate(G.cx, pvY); ctx.scale(zoom, zoom); ctx.translate(-G.cx, -pvY);
    ctx.drawImage(bgA, 0, 0, W, H);
    crowdDraw();
    drawFx();
    ctx.drawImage(bgB, 0, 0, W, H);
    // brillo que recorre el cartel led
    ctx.save(); ctx.beginPath(); ctx.rect(0, L.boardTop, W, L.boardBottom - L.boardTop); ctx.clip();
    const lx = ((t * 140) % (W + 400)) - 200, sg = ctx.createLinearGradient(lx, 0, lx + 200, 0);
    sg.addColorStop(0, '#ffffff00'); sg.addColorStop(0.5, '#ffffff30'); sg.addColorStop(1, '#ffffff00');
    ctx.fillStyle = sg; ctx.fillRect(lx, L.boardTop, 200, L.boardBottom - L.boardTop); ctx.restore();
    net(G);
    // arquero
    const K = keeperPose(G);
    const keeperKind = (shot ? shot.side : m.turn) === 'dog' ? 'cat' : 'dog';
    player(keeperKind, K.x, K.y, K.h, { rot: K.rot, up: K.up, squash: K.squash, spread: K.spread, mood: K.mood, jersey: keeperKind === 'cat' ? '#3fcf5f' : '#ffd23f', shorts: keeperKind === 'cat' ? '#14502a' : '#4a3d00', sock: keeperKind === 'cat' ? '#3fcf5f' : '#ffd23f', trim: '#ffffff', boot: '#ff7a2e', glove: '#ff7a2e', num: '1', look: 0 });
    frame3(G);
    // marcas de a dónde patear
    if (phase === 'aim' || (phase === 'runup' && runT > runLen * 0.4)) {
      const glyph = { left: '◀', up: '▲', right: '▶' };
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${Math.round(G.gh * 0.2)}px system-ui, sans-serif`;
      for (const dir of ['left', 'up', 'right']) {
        const [px, py] = G.target[dir];
        const pulse = 0.5 + 0.5 * Math.sin(t * 6);
        ctx.fillStyle = `rgba(255,255,255,${0.12 + 0.12 * pulse})`; ellipse(px, py, G.gh * 0.22, G.gh * 0.22); ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.3 * pulse})`; ctx.fillText(glyph[dir], px, py);
      }
    }
    // pelota: sombra en el piso, estela y pelota
    const B = ballPos(G);
    if (!(phase === 'result' && shot && shot.outcome === 'goal')) ballShadow(B.x, B.gy, B.r, B.lift);
    // jugador que patea
    const kickerKind = shot ? shot.side : m.turn;
    const kh = H * 0.3, res = (phase === 'result' || phase === 'over') && shot ? shot.outcome : null;
    let kx = G.cx - kh * 0.38, ky = G.ballY + kh * 0.36, kRot = 0, swing = 0, run = 0, back = true, sx = 1, mood = '', up = 0, hands = '';
    if (kickerKind === 'cat' && phase === 'runup') {
      const p = Math.min(1, runT / runLen);
      kx = G.cx - kh * (1.5 - 1.12 * p); run = p < 0.92 ? 1 : 0; ky += Math.abs(Math.sin(runT * 14)) * -kh * 0.03 * run;
      if (runT > runLen * 0.4) { const a = Math.min(1, (runT - runLen * 0.4) / (runLen * 0.25)); kRot = (tellDir === 'left' ? -0.16 : tellDir === 'right' ? 0.16 : 0) * a; if (tellDir === 'up') ky -= kh * 0.02 * a; }
      if (p > 0.92) swing = -(p - 0.92) / 0.08 * 0.8; // el pie se arma antes de pegar
    }
    if (shot) {
      const ts = shot.f * FLIGHT;
      swing = ts < 0.05 ? -(ts / 0.05) : ts < KICK_AT ? -1 + 2 * ((ts - 0.05) / (KICK_AT - 0.05)) : Math.max(0, 1 - (ts - KICK_AT) / 0.4);
      kRot += swing * 0.05;
    }
    if (phase === 'aim') ky += Math.sin(t * 3) * kh * 0.006;
    if (res) { // festejo o lamento: se da vuelta hacia la cámara
      const p = clamp01(resT / 0.3); sx = Math.abs(Math.cos(p * Math.PI)); back = p < 0.5; swing = 0;
      if (res === 'goal') { mood = 'happy'; up = 0.85 + 0.15 * Math.sin(t * 14); ky -= Math.abs(Math.sin(t * 9)) * kh * 0.1 * p; }
      else { mood = 'sad'; hands = 'head'; ky += Math.sin(t * 2) * kh * 0.004; }
      kRot = 0;
    }
    player(kickerKind, kx, ky, kh, { back, sx, rot: kRot, swing, kicker: true, run, runT, mood, up, hands, num: kickerKind === 'dog' ? '9' : '10', jersey: kickerKind === 'dog' ? '#2f7bff' : '#e8365d', shorts: kickerKind === 'dog' ? '#0f1f4f' : '#3a0f1c', sock: kickerKind === 'dog' ? '#2f7bff' : '#e8365d', boot: '#ffd23f' });
    // estela y pelota
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i], a = p.a * (i / trail.length);
      ctx.fillStyle = `rgba(210,235,255,${0.32 * a})`; ellipse(p.x, p.y, p.r * (0.45 + 0.5 * (i / trail.length)), p.r * (0.45 + 0.5 * (i / trail.length))); ctx.fill();
    }
    const goldNow = shot ? shot.gold : phase !== 'intro' && phase !== 'over' && !m.over && isGold(m, gold, m.turn);
    if (goldNow) {
      const gl = ctx.createRadialGradient(B.x, B.y, B.r * 0.4, B.x, B.y, B.r * (2.2 + 0.4 * Math.sin(t * 8)));
      gl.addColorStop(0, '#ffd23fcc'); gl.addColorStop(1, '#ffd23f00');
      ctx.fillStyle = gl; ctx.fillRect(B.x - B.r * 3, B.y - B.r * 3, B.r * 6, B.r * 6);
    }
    ball(B.x, B.y, B.r, B.ax, B.ay);
    // pasto y tierra que saltan al patear
    for (const b of bits) {
      ctx.globalAlpha = clamp01(b.life / b.max * 1.5);
      if (b.puff) { ctx.fillStyle = '#d9c9a0'; ellipse(b.x, b.y, b.s * (2 - b.life / b.max), b.s * (2 - b.life / b.max)); ctx.fill(); continue; }
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s, -b.s * 0.3, b.s * 2, b.s * 0.6); ctx.restore();
    }
    ctx.globalAlpha = 1;
    // confetti
    for (const c of confetti) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.fillStyle = c.c; ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
    ctx.restore();
    if (rain) drawRain();
    ctx.drawImage(vig, 0, 0, W, H); // viñeta
  }

  function drawRain() {
    const n = Math.round(Math.min(W * H / 4500, 200)), dt = 1 / 60;
    while (drops.length < n) drops.push({ x: Math.random() * W, y: Math.random() * H, v: 700 + Math.random() * 500, l: 10 + Math.random() * 14 });
    ctx.fillStyle = 'rgba(10,20,50,0.16)'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(200,225,255,0.4)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (const d of drops) {
      d.y += d.v * dt; d.x -= d.v * dt * 0.18;
      if (d.y > H) { d.y = -20; d.x = Math.random() * W * 1.2; }
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.18, d.y - d.l);
    }
    ctx.stroke();
    if (lightning > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(1, lightning / 0.18) * 0.35})`; ctx.fillRect(0, 0, W, H); }
  }

  // efectos visuales (no tocan las reglas): estela, pasto, flashes, humo
  function fxUpdate(dt) {
    const G = geo();
    if (!shot) trail.length = 0;
    else {
      if (phase === 'flight' && !shot.fxKick && shot.f * FLIGHT >= KICK_AT) {
        shot.fxKick = true;
        for (let i = 0; i < 18; i++) bits.push({ x: G.cx + (Math.random() - 0.5) * G.r0 * 2, y: G.ballY + G.r0 * 0.9, vx: (Math.random() - 0.5) * 240, vy: -60 - Math.random() * 260, r: Math.random() * TAU, vr: (Math.random() - 0.5) * 18, s: 2 + Math.random() * 3, c: ['#3fb34a', '#2a8a36', '#6fd36a', '#7a5a2e'][i % 4], life: 0.7 + Math.random() * 0.5, max: 1.2 });
        for (let i = 0; i < 5; i++) bits.push({ puff: true, x: G.cx + (Math.random() - 0.5) * G.r0 * 3, y: G.ballY + G.r0 * 0.8, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 30, s: G.r0 * 0.4, r: 0, vr: 0, life: 0.6, max: 0.6 });
        spawnFlashes(10);
      }
      if (phase === 'flight' && shot.fxKick) { const B = ballPos(G); trail.push({ x: B.x, y: B.y, r: B.r, a: 1 }); if (trail.length > 14) trail.shift(); }
      if (phase === 'result' && !shot.fxLand) {
        shot.fxLand = true;
        if (shot.outcome === 'goal') { spawnFlashes(16); if (shot.side === 'dog') flare = 2.6; }
        else if (shot.outcome === 'saved') spawnFlashes(6);
      }
    }
    for (const p of trail) p.a -= dt * 4;
    while (trail.length && trail[0].a <= 0) trail.shift();
    for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; if (!b.puff) { b.vy += 900 * dt; b.r += b.vr * dt; } b.life -= dt; }
    for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
    if ((phase === 'flight' || phase === 'result' || phase === 'aim') && people.length && Math.random() < dt * (cheer > 0 ? 28 : phase === 'flight' ? 7 : 1.2)) spawnFlashes(1);
    for (const f of flashes) f.life -= dt;
    for (let i = flashes.length - 1; i >= 0; i--) if (flashes[i].life <= 0) flashes.splice(i, 1);
    if (flare > 0 && L) {
      flare -= dt;
      if (Math.random() < dt * 34) for (const fx of [0.07, 0.93]) smoke.push({ x: W * fx + (Math.random() - 0.5) * 10, y: L.boardTop - 6, vx: (0.5 - fx) * (14 + Math.random() * 20) + (Math.random() - 0.5) * 10, vy: -(26 + Math.random() * 34), s0: H * (0.07 + Math.random() * 0.04), life: 3, max: 3, c: Math.random() < 0.6 ? 0 : Math.random() < 0.5 ? 1 : 2 });
    }
    for (const s of smoke) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].life <= 0) smoke.splice(i, 1);
    zoom += ((phase === 'flight' ? 1.05 : phase === 'result' && shot && shot.outcome === 'goal' ? 1.022 : 1) - zoom) * Math.min(1, dt * (phase === 'flight' ? 3.2 : 2));
  }
  function spawnFlashes(n) {
    for (let i = 0; i < n && people.length; i++) {
      const p = people[Math.floor(Math.random() * people.length)];
      flashes.push({ x: p.x, y: p.y - p.u * 1.7, u: p.u, life: 0.16 + Math.random() * 0.14, max: 0.3 });
    }
  }

  // ---------- HUD ----------
  let lastHud = '';
  function dots(side) {
    const n = Math.max(CFG.rounds, m.shots[side].length + (m.turn === side && !m.over && phase !== 'intro' ? 1 : 0));
    let h = '';
    for (let i = 0; i < n; i++) {
      const s = m.shots[side][i];
      h += `<u class="${s ? (s === 'goal' ? 'g' : 'x') : i === m.shots[side].length && m.turn === side && !m.over && phase !== 'intro' ? 'now' : ''}"></u>`;
    }
    return h;
  }
  function updateHud() {
    const sig = `${phase}|${m.goals.dog}|${m.goals.cat}|${m.shots.dog.length}|${m.shots.cat.length}|${msg}|${wins}|${m.winner}|${streak}|${bonus}|${m.shots.dog.length}|${m.shots.cat.length}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-row="dog"]').innerHTML = dots('dog');
    $('[data-row="cat"]').innerHTML = dots('cat');
    $('[data-goals="dog"]').textContent = m.goals.dog;
    $('[data-goals="cat"]').textContent = m.goals.cat;
    $('[data-round]').textContent = phase === 'intro' ? '' : suddenDeath(m) ? 'Muerte súbita' : '';
    $('[data-chips]').hidden = phase === 'intro';
    $('[data-objtext]').textContent = OBJ_TEXT[objective];
    $('[data-objok]').textContent = phase === 'over' && objDone ? '✔' : '';
    $('[data-streakchip]').hidden = streak < 2;
    $('[data-streaknum]').textContent = streak;
    $('[data-rainchip]').hidden = !rain;
    const goldTurn = !m.over && phase !== 'intro' && isGold(m, gold, m.turn);
    let html = '';
    if (phase === 'intro') html = `<h1>Penales</h1><p>Perros contra gatos: cada equipo patea 5 penales.</p><p>Cuando patean los perros, elegí a dónde con ← ↑ →. Cuando patean los gatos, tirate a atajar con la misma flecha.</p><p class="dim">Fijate cómo se inclina el gato antes de patear: ¡a veces te quiere engañar!</p><p class="dim">Apretá una flecha o tocá la pantalla para empezar</p>`;
    else if (phase === 'aim') html = `${goldTurn ? '<p class="pen-call" style="color:#ffd23f">⭐ <span>¡Penal de oro!</span></p>' : ''}<p class="pen-call">¡Te toca patear! Elegí: ← ↑ →</p>`;
    else if (phase === 'runup' || (phase === 'flight' && shot && shot.side === 'cat' && !keeper.dir)) html = `${goldTurn ? '<p class="pen-call" style="color:#ffd23f">⭐ <span>¡Penal de oro!</span></p>' : ''}<p class="pen-call">¡Atajá! Elegí: ← ↑ →</p>`;
    else if (phase === 'result') html = `<h1 class="pen-${msgKind}">${msg}</h1>${goldGain ? `<p style="color:#ffd23f">⭐ <span>¡Penal de oro!</span> <span>+${goldGain} monedas</span></p>` : ''}${lastGain ? `<p style="color:#ffd23f">🔥 <span>Racha</span> <span>x${streak}</span> <span>+${lastGain} monedas</span></p>` : ''}`;
    else if (phase === 'over') {
      const won = m.winner === 'dog';
      html = `<h1>${won ? '¡Ganaron los perros!' : '¡Ganaron los gatos!'}</h1><p>Resultado: ${m.goals.dog} - ${m.goals.cat}</p><p>+${reward(m)} monedas</p>${bonus ? `<p>Bonus: +${bonus} monedas</p>` : ''}<p class="dim">${objDone ? '🎯 Objetivo cumplido' : '🎯 Objetivo sin cumplir'}</p>${newBestStreak ? '<p>🏅 ¡Récord de racha!</p>' : bestStreak ? `<p class="dim">🔥 Mejor racha: ${bestStreak}</p>` : ''}${wins ? `<p class="dim">🏆 Victorias: ${wins}</p>` : ''}`;
    }
    $('[data-msg]').innerHTML = html;
  }

  // ---------- bucle ----------
  let prev = performance.now();
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (started || phase === 'intro') update(dt);
    scene(now);
    updateHud();
  }
  raf = requestAnimationFrame(loop);
  if (import.meta.env.DEV) window.__penales = { get m() { return m; }, get phase() { return phase; }, get shot() { return shot; }, onDir, begin };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      curtain.dispose();
      audio.dispose();
      canvas.remove();
      hud.remove();
    },
  };
}
