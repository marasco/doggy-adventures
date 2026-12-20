import * as THREE from 'three';
import { createCurtain } from '../../shared/curtain.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { setupRenderer, createSun, followSun, canvasTexture } from '../../shared/quality.js';
import { createGame, step, pickPass, minute, result, reward, baseReward, CFG } from './futbol.js';

// Fútbol en 3D, con la cámara detrás del jugador que manejás.
// Mundo: X = x − 50, Z = y − 30 (la lógica es 2D, ver futbol.js). Los perros atacan hacia +X.
const BEST_KEY = 'doggy-adventures:futbol:wins';
const GOALS_KEY = 'doggy-adventures:futbol:goals'; // más goles en un partido
const OBJ_TEXT = { goals: 'Hacé 2 goles', combo: 'Encadená 5 pases seguidos', shots: 'Tirá 4 veces al arco', clean: 'Terminá sin recibir goles' };
const TAU = Math.PI * 2;
const BUFFER = 0.25; // una pulsación se recuerda un ratito, por si cae justo antes de poder usarse
const DECIDE = 5; // segundos para decidir a quién pasarle o dónde tirar al agarrar la pelota
const SLOW = 0.05; // mientras decidís el partido casi se congela
const POS_LABEL = { gk: 'Arquero', def: 'Defensor', mid: 'Mediocampista', fwd: 'Delantero' };
const ADS = ['DOGGY', 'KIBBLE', 'PAWS', 'WOOF', 'BARK', 'FETCH', 'MEOW?'];
const COL = {
  dog: { jersey: 0x2f7bff, shorts: 0xffffff, fur: 0xb3622c, ear: 0x6e3510, snout: 0xd8955a },
  cat: { jersey: 0xe8365d, shorts: 0x3a0f1c, fur: 0x9aa0a8, ear: 0x70757d, snout: 0xe7c9c9 },
  dogGk: 0x2fbf5f, catGk: 0xf5c518,
};
const angDiff = (a, b) => ((((a - b + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function start(container, { exit }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 1.1, shadows: true });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const fx = document.createElement('canvas'); // confeti
  fx.className = 'game-canvas';
  fx.style.pointerEvents = 'none';
  container.appendChild(fx);
  const fctx = fx.getContext('2d');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 500);
  const audio = createAudio('futbol');
  const curtain = createCurtain(container);
  let W = 800, H = 600, dpr = 1;

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="fut-board">
        <b>🐶</b><i data-goals="dog">0</i><span class="fut-clock" data-clock>0'</span><i data-goals="cat">0</i><b>🐱</b>
      </div>
      <div class="hud-stats"><button class="mute" data-mute title="Sonido (M)">🔊</button></div>
    </div>
    <div class="fut-vig"></div>
    <canvas class="fut-radar" data-radar width="190" height="116"></canvas>
    <div class="fut-banner" data-banner></div>
    <div data-extra style="position:absolute;left:12px;top:64px;display:flex;flex-direction:column;gap:6px;pointer-events:none;font-weight:800;text-shadow:0 2px 4px #000a" hidden>
      <div data-obj style="background:#0b1230cc;border:1px solid #ffffff33;border-radius:10px;padding:5px 10px;font-size:13px">🎯 <span data-objtext></span> <span data-objok style="color:#7dff6a"></span></div>
      <div data-combo style="font-size:20px;color:#ffd23f" hidden><span data-ctext>Pases</span> <span data-cnum>0</span> <span data-cfire style="color:#ff7a2e"></span></div>
    </div>
    <div data-pop style="position:absolute;left:0;right:0;top:34%;text-align:center;font-weight:900;font-size:clamp(20px,4vw,34px);color:#7dff6a;text-shadow:0 3px 0 #000a;pointer-events:none;opacity:0;transition:opacity .25s, transform .6s;"><span data-poptext></span> <span data-popcoins style="color:#ffd23f"></span></div>
    <div class="fut-decide" data-decide hidden>
      <div class="fut-dnum" data-dnum>5</div>
      <div class="fut-dbar"><i data-dbar></i></div>
      <div class="fut-dtext" data-dtext></div>
      <div class="fut-dkeys">← → elegir · ESPACIO o X confirmar · ↑ seguir con la pelota</div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch fut-touch">
      <div class="fut-pad"><button data-hold="left">◀</button><div><button data-hold="up">▲</button><button data-hold="down">▼</button></div><button data-hold="right">▶</button></div>
      <div class="fut-acts">
        <button class="jump" data-m="decide" data-act="pass">CONFIRMAR</button>
        <button class="jump" data-m="decide" data-hold="up">SEGUIR</button>
        <button class="jump" data-m="attack" data-act="shoot">TIRAR</button>
        <button class="jump" data-m="attack" data-act="pass">PASAR</button>
        <button class="jump" data-m="defend" data-act="shoot">TACLE</button>
        <button class="jump" data-m="defend" data-act="pass">CAMBIAR</button>
      </div>
    </div>
    <div class="hud-hint">← → girar · ↑ avanzar · ESPACIO pasar · X tirar o sacar la pelota · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const radar = $('[data-radar]'), rctx = radar.getContext('2d');

  // ---------- estado ----------
  let g = createGame({ position: 'mid' });
  let phase = 'pick'; // pick | play | over
  let started = false, raf = 0, exiting = false, t = 0, overT = 0, paid = false;
  let wins = loadBest(BEST_KEY);
  let bestGoals = loadBest(GOALS_KEY), newBest = false, popT = 0, rainT = 0;
  const drops = [];
  const keys = new Set(), holds = new Set();
  const buf = { pass: 0, shoot: 0 };
  let shake = 0, flash = 0;
  const confetti = [];
  const view = { heading: 0 }; // hacia dónde mirás (y corrés)
  const cam = { yaw: 0, x: 0, z: 0, snap: true };
  const dec = { active: false, t: 0, base: 0, items: [], sel: null, lastDir: 0, cd: 0, upArmed: false, req: null, declined: null };
  let lastCtrl = null, hudSig = '';

  function leave() { if (exiting) return; exiting = true; exit(); }
  function begin() { if (started) return; started = true; audio.unlock(); audio.startMusic(); }
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }

  function choose(pos) {
    begin();
    g = createGame({ position: pos });
    buildPlayers();
    phase = 'play'; hudSig = ''; lastCtrl = null; dec.active = false; dec.declined = null; cam.snap = true; newBest = false;
    audio.play('whistle');
    if (g.weather === 'rain') pop('¡Está lloviendo!', '');
  }

  const DIRS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    const ctl = DIRS[e.code] || ['Space', 'KeyZ', 'KeyX', 'Enter', 'KeyJ', 'KeyK'].includes(e.code);
    if (ctl) e.preventDefault();
    if (phase === 'pick') {
      const n = { Digit1: 'gk', Digit2: 'def', Digit3: 'mid', Digit4: 'fwd', Numpad1: 'gk', Numpad2: 'def', Numpad3: 'mid', Numpad4: 'fwd' }[e.code];
      if (n) choose(n);
      return;
    }
    if (DIRS[e.code]) keys.add(DIRS[e.code]);
    if (e.repeat) return;
    begin();
    if (['Space', 'KeyZ', 'KeyJ'].includes(e.code)) buf.pass = BUFFER;
    if (['KeyX', 'Enter', 'KeyK'].includes(e.code)) buf.shoot = BUFFER;
  }
  function onKeyUp(e) { if (DIRS[e.code]) keys.delete(DIRS[e.code]); }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  hud.querySelectorAll('[data-hold]').forEach((b) => {
    const k = b.dataset.hold;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); begin(); holds.add(k); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => holds.delete(k)));
  });
  hud.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); begin(); buf[b.dataset.act] = BUFFER; }));
  $('[data-mute]').addEventListener('click', toggleMute);
  const has = (k) => keys.has(k) || holds.has(k);

  // =====================================================================
  //  ESCENARIO
  // =====================================================================
  const own = []; // todo lo que hay que liberar al salir
  const keep = (o) => { own.push(o); return o; };

  // cielo nocturno
  scene.background = keep(canvasTexture(2, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#050a1e'); gr.addColorStop(0.65, '#16286a'); gr.addColorStop(1, '#4a3a7a');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }));
  scene.fog = new THREE.Fog(0x16224f, 110, 330);
  scene.add(new THREE.HemisphereLight(0xc4d4ff, 0x1d3a22, 0.95));
  const sun = createSun({ color: 0xfff6e0, intensity: 2.3, offset: [-22, 58, 30], area: 150, far: 220, mapSize: 2048 });
  scene.add(sun, sun.target);
  followSun(sun, 0, 0, 0);

  // césped: franjas y líneas en una sola textura (margen de 6 alrededor de la cancha)
  const PX = 18, MARGIN = 6;
  const pitchTex = keep(canvasTexture((CFG.L + MARGIN * 2) * PX, (CFG.W + MARGIN * 2) * PX, (c, w, h) => {
    const n = 14;
    for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#2f8f3a' : '#37a044'; c.fillRect((w / n) * i, 0, w / n + 1, h); }
    let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // zonas gastadas (áreas, punto del medio, bordes) y manchones de pasto más claro/oscuro
    const patch = (cx, cy, rx, ry, col, a) => { c.save(); c.translate((cx + MARGIN) * PX, (cy + MARGIN) * PX); c.scale(1, ry / rx); const gr = c.createRadialGradient(0, 0, 0, 0, 0, rx * PX); gr.addColorStop(0, col + a); gr.addColorStop(1, col + '00'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, rx * PX, 0, TAU); c.fill(); c.restore(); };
    for (const [cx, cy, r] of [[50, 30, 6], [8, 30, 7], [92, 30, 7], [11, 30, 3], [89, 30, 3], [3, 30, 5], [97, 30, 5]]) patch(cx, cy, r, r * 1.3, '#6b5a30', '55');
    for (let i = 0; i < 40; i++) patch(rnd() * 100, rnd() * 60, 4 + rnd() * 9, 4 + rnd() * 9, rnd() > 0.5 ? '#ffffff' : '#0a2a10', '12');
    for (let i = 0; i < 9000; i++) { c.fillStyle = rnd() > 0.5 ? '#ffffff12' : '#0000001a'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 3 + rnd() * 5); }
    const X = (x) => (x + MARGIN) * PX, Y = (y) => (y + MARGIN) * PX;
    c.strokeStyle = '#ffffffee'; c.fillStyle = '#ffffffee'; c.lineWidth = 0.28 * PX; c.lineJoin = 'round';
    const line = (...a) => { c.beginPath(); c.moveTo(X(a[0]), Y(a[1])); for (let i = 2; i < a.length; i += 2) c.lineTo(X(a[i]), Y(a[i + 1])); c.stroke(); };
    c.strokeRect(X(0), Y(0), CFG.L * PX, CFG.W * PX);
    line(50, 0, 50, 60);
    c.beginPath(); c.arc(X(50), Y(30), 9 * PX, 0, TAU); c.stroke();
    c.beginPath(); c.arc(X(50), Y(30), 0.4 * PX, 0, TAU); c.fill();
    for (const side of [0, 1]) {
      const sx = side ? CFG.L : 0, d = side ? -1 : 1;
      line(sx, 14, sx + d * 16, 14, sx + d * 16, 46, sx, 46);
      line(sx, 22, sx + d * 5.5, 22, sx + d * 5.5, 38, sx, 38);
      const spot = sx + d * 11;
      c.beginPath(); c.arc(X(spot), Y(30), 0.4 * PX, 0, TAU); c.fill();
      c.beginPath(); c.arc(X(spot), Y(30), 9 * PX, side ? Math.PI - 0.93 : -0.93, side ? Math.PI + 0.93 : 0.93); c.stroke();
    }
    for (const [cx, cy, a0] of [[0, 0, 0], [CFG.L, 0, Math.PI / 2], [CFG.L, CFG.W, Math.PI], [0, CFG.W, -Math.PI / 2]]) { c.beginPath(); c.arc(X(cx), Y(cy), 1.2 * PX, a0, a0 + Math.PI / 2); c.stroke(); }
  }));
  const pitch = new THREE.Mesh(keep(new THREE.PlaneGeometry(CFG.L + MARGIN * 2, CFG.W + MARGIN * 2)), keep(new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.95 })));
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true;
  scene.add(pitch);
  const outer = new THREE.Mesh(keep(new THREE.PlaneGeometry(600, 500)), keep(new THREE.MeshStandardMaterial({ color: 0x1c5a2a, roughness: 1 })));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; outer.receiveShadow = true;
  scene.add(outer);

  // carteles publicitarios
  const adTex = (rep) => keep(canvasTexture(1024, 64, (c, w, h) => {
    const cols = ['#ff0068', '#ffd23f', '#4dd0ff', '#7dff6a', '#ff9a3c'];
    const cw = w / ADS.length;
    ADS.forEach((a, i) => {
      c.fillStyle = cols[i % cols.length]; c.fillRect(i * cw + 2, 2, cw - 4, h - 4);
      c.fillStyle = '#10163a'; c.font = '800 38px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(a, i * cw + cw / 2, h / 2 + 2);
    });
  }, { repeat: rep }));
  const boardMat = (rep) => keep(new THREE.MeshStandardMaterial({ map: adTex(rep), emissiveMap: null, roughness: 0.6 }));
  const addBoard = (w, x, z, ry, rep) => {
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, 1.05, 0.3)), boardMat([rep, 1]));
    m.position.set(x, 0.52, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
  };
  addBoard(CFG.L + 12, 0, -35, 0, 5); addBoard(CFG.L + 12, 0, 35, Math.PI, 5);
  addBoard(CFG.W + 10, -57, 0, Math.PI / 2, 3); addBoard(CFG.W + 10, 57, 0, -Math.PI / 2, 3);

  // tribunas con público
  const crowdTexs = [];
  const crowdTex = (rep) => keep(canvasTexture(512, 256, (c, w, h) => {
    c.fillStyle = '#101636'; c.fillRect(0, 0, w, h);
    let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const cols = ['#ff4d7e', '#ffd23f', '#4dd0ff', '#ffffff', '#7dff6a', '#ff9a3c', '#c58bff'];
    for (let y = 8; y < h; y += 11) for (let x = (y / 11) % 2 ? 6 : 0; x < w; x += 11) {
      c.fillStyle = cols[Math.floor(rnd() * cols.length)]; c.beginPath(); c.arc(x + rnd() * 3, y + rnd() * 3, 4.2, 0, TAU); c.fill();
      c.fillStyle = '#e9c9a0'; c.beginPath(); c.arc(x + rnd() * 3, y - 5.5, 2.8, 0, TAU); c.fill();
    }
  }, { repeat: rep }));
  const addStand = (ox, oz, width, rep, off) => {
    const run = 22, rise = 14, o = new THREE.Vector3(ox, 0, oz);
    const slope = Math.hypot(run, rise);
    const ct = crowdTex([rep, 1]); crowdTexs.push(ct);
    const mat = keep(new THREE.MeshStandardMaterial({ map: ct, emissive: 0xffffff, roughness: 1, side: THREE.DoubleSide }));
    mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.55;
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, slope)), mat);
    const base = o.clone().multiplyScalar(off);
    m.position.set(base.x + o.x * run / 2, 0.4 + rise / 2, base.z + o.z * run / 2);
    const n = new THREE.Vector3(-o.x * rise, run, -o.z * rise).normalize();
    m.lookAt(m.position.clone().add(n));
    scene.add(m);
  };
  addStand(0, 1, 150, 8, 37.5); addStand(0, -1, 150, 8, 37.5);
  addStand(1, 0, 80, 5, 58.5); addStand(-1, 0, 80, 5, 58.5);
  // ---------- hinchada: perros y gatos en 3D (instanciados) ----------
  const paint = (geo, col) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(col); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const part = (geo, col, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => { geo.scale(sx, sy, sz); if (rx) geo.rotateX(rx); geo.translate(x, y, z); return paint(geo, col); };
  const sph = (r) => new THREE.SphereGeometry(r, 7, 5);
  const headBase = () => [part(sph(0.5), 0xffffff, 0, 1.55, 0), part(sph(0.5), 0xfff4e6, 0.42, 1.42, 0, 0.55, 0.36, 0.5), part(sph(0.1), 0x15101a, 0.7, 1.45, 0), part(sph(0.07), 0x15101a, 0.4, 1.66, 0.2), part(sph(0.07), 0x15101a, 0.4, 1.66, -0.2)];
  const fanGeo = {
    body: keep(mergeGeometries([part(sph(0.55), 0xffffff, 0, 0.62, 0, 0.8, 1.0, 0.9), part(sph(0.2), 0xffffff, 0.1, 1.0, 0.62, 0.7, 1.7, 0.7), part(sph(0.2), 0xffffff, 0.1, 1.0, -0.62, 0.7, 1.7, 0.7)])),
    dog: keep(mergeGeometries([...headBase(), part(sph(0.5), 0xaaaaaa, -0.05, 1.5, 0.5, 0.4, 0.85, 0.26), part(sph(0.5), 0xaaaaaa, -0.05, 1.5, -0.5, 0.4, 0.85, 0.26)])),
    cat: keep(mergeGeometries([...headBase(), part(new THREE.ConeGeometry(0.2, 0.5, 4), 0xffffff, -0.05, 2.08, 0.26), part(new THREE.ConeGeometry(0.2, 0.5, 4), 0xffffff, -0.05, 2.08, -0.26)])),
  };
  const fanMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x20243c }));
  const fans = [];
  {
    let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const run = 22, rise = 14, ROWS = 7;
    const furs = { dog: [0xb3622c, 0xd8a36b, 0x6e4a2a, 0xf0e6d0, 0x3a3a3a, 0xc98b4a], cat: [0x9aa0a8, 0xe9a35a, 0x2a2a2e, 0xf4f0e8, 0xc8c2b6, 0x8a6a4a] };
    const shirts = [0x2f7bff, 0x2f7bff, 0xe8365d, 0xe8365d, 0xffffff, 0xffd23f, 0x2fbf5f, 0xc58bff, 0xff9a3c];
    const seat = (ox, oz, half, off) => {
      const lx = oz !== 0 ? 1 : 0, lz = oz !== 0 ? 0 : 1; // eje a lo largo de la tribuna
      const yaw = -Math.atan2(-oz, -ox);
      for (let r = 0; r < ROWS; r++) {
        const d = 2 + (r / (ROWS - 1)) * (run - 4);
        for (let u = -half; u <= half; u += 2.3) {
          if (rnd() < 0.12) continue; // asientos vacíos
          const a = u + (rnd() - 0.5) * 0.9, dd = d + (rnd() - 0.5) * 0.6;
          fans.push({ x: ox * (off + dd) + lx * a, y: 0.45 + rise * (dd / run), z: oz * (off + dd) + lz * a, yaw, sc: 1.25 + rnd() * 0.35, s: rnd() < 0.5 ? 'dog' : 'cat', ph: rnd() * 6.3, fur: furs.dog[0], shirt: shirts[Math.floor(rnd() * shirts.length)], fi: Math.floor(rnd() * 6) });
        }
      }
    };
    seat(0, 1, 68, 37.5); seat(0, -1, 68, 37.5); seat(1, 0, 36, 58.5); seat(-1, 0, 36, 58.5);
  }
  const nDog = fans.filter((f) => f.s === 'dog').length, nCat = fans.length - nDog;
  const bodies = new THREE.InstancedMesh(fanGeo.body, fanMat, fans.length);
  const heads = { dog: new THREE.InstancedMesh(fanGeo.dog, fanMat, nDog), cat: new THREE.InstancedMesh(fanGeo.cat, fanMat, nCat) };
  {
    const idx = { dog: 0, cat: 0 }, col = new THREE.Color();
    fans.forEach((f, i) => {
      f.k = idx[f.s]++;
      bodies.setColorAt(i, col.setHex(f.shirt));
      heads[f.s].setColorAt(f.k, col.setHex((f.s === 'dog' ? [0xb3622c, 0xd8a36b, 0x6e4a2a, 0xf0e6d0, 0x3a3a3a, 0xc98b4a] : [0x9aa0a8, 0xe9a35a, 0x2a2a2e, 0xf4f0e8, 0xc8c2b6, 0x8a6a4a])[f.fi]));
    });
  }
  scene.add(bodies, heads.dog, heads.cat);
  [bodies, heads.dog, heads.cat].forEach((m) => { m.frustumCulled = false; });
  const fanDummy = new THREE.Object3D();
  let fanDirty = true;
  function updateFans(jump) {
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i];
      fanDummy.position.set(f.x, f.y + (jump > 0 ? Math.abs(Math.sin(t * 8 + f.ph)) * 0.9 * jump : 0), f.z);
      fanDummy.rotation.set(0, f.yaw + (jump > 0 ? Math.sin(t * 6 + f.ph) * 0.3 * jump : 0), 0);
      fanDummy.scale.setScalar(f.sc);
      fanDummy.updateMatrix();
      bodies.setMatrixAt(i, fanDummy.matrix); heads[f.s].setMatrixAt(f.k, fanDummy.matrix);
    }
    bodies.instanceMatrix.needsUpdate = heads.dog.instanceMatrix.needsUpdate = heads.cat.instanceMatrix.needsUpdate = true;
  }
  // torres de luz en las esquinas
  const glowTex = keep(canvasTexture(128, 128, (c, w, h) => { const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#ffffffff'); gr.addColorStop(0.25, '#ffffff88'); gr.addColorStop(1, '#ffffff00'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }));
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: 0xfffbe6, toneMapped: false }));
  const poleMat = keep(new THREE.MeshStandardMaterial({ color: 0x444a5a, roughness: 0.7 }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.8, 34, 8)), poleMat);
    pole.position.set(sx * 66, 17, sz * 44); scene.add(pole);
    const head = new THREE.Mesh(keep(new THREE.BoxGeometry(7, 3.5, 1)), lampMat);
    head.position.set(sx * 66, 35, sz * 44); head.lookAt(0, 20, 0); scene.add(head);
    const glow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2c0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9, fog: false })));
    glow.scale.set(34, 34, 1); glow.position.set(sx * 64.5, 35, sz * 43); scene.add(glow);
  }
  // banderines de córner
  const flagMat = keep(new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide }));
  for (const [fx0, fz0] of [[-50, -30], [50, -30], [-50, 30], [50, 30]]) {
    const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6)), poleMat); pole.position.set(fx0, 0.85, fz0); pole.castShadow = true; scene.add(pole);
    const fl = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.7, 0.5)), flagMat); fl.position.set(fx0 + (fx0 < 0 ? 0.35 : -0.35), 1.45, fz0); fl.rotation.y = Math.PI / 2 * 0; scene.add(fl);
  }
  // bancos de suplentes
  const benchMat = keep(new THREE.MeshStandardMaterial({ color: 0x20263a, roughness: 0.7 }));
  const seatMat = keep(new THREE.MeshStandardMaterial({ color: 0xd9dde8, roughness: 0.6 }));
  for (const [bx, col] of [[-14, 0x2f7bff], [14, 0xe8365d]]) {
    const back = new THREE.Mesh(keep(new THREE.BoxGeometry(9, 1.6, 0.2)), keep(new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }))); back.position.set(bx, 0.9, -33.9); scene.add(back);
    const seat = new THREE.Mesh(keep(new THREE.BoxGeometry(9, 0.2, 1.0)), seatMat); seat.position.set(bx, 0.7, -33.2); scene.add(seat);
    const leg = new THREE.Mesh(keep(new THREE.BoxGeometry(8.6, 0.7, 0.2)), benchMat); leg.position.set(bx, 0.35, -33.2); scene.add(leg);
  }
  // pantallas gigantes detrás de cada arco
  const screens = [];
  for (const sx of [-1, 1]) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
    const tex = keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(26, 9.75)), keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
    m.position.set(sx * 80, 27, 0); m.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(m);
    const frame = new THREE.Mesh(keep(new THREE.BoxGeometry(0.6, 10.6, 27)), poleMat); frame.position.set(sx * 80.4, 27, 0); scene.add(frame);
    screens.push({ cv, tex });
  }
  function drawScreens(label) {
    for (const sc of screens) {
      const c = sc.cv.getContext('2d');
      const gr = c.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, '#0b1a4a'); gr.addColorStop(1, '#060b24');
      c.fillStyle = gr; c.fillRect(0, 0, 512, 192);
      c.strokeStyle = '#ffd23f'; c.lineWidth = 6; c.strokeRect(5, 5, 502, 182);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '800 34px system-ui, sans-serif'; c.fillText('DOGGY STADIUM', 256, 34);
      c.font = '900 84px system-ui, sans-serif'; c.fillText(label.score, 256, 106);
      c.font = '800 34px system-ui, sans-serif'; c.fillStyle = '#ffd23f'; c.fillText(label.clock, 256, 163);
      sc.tex.needsUpdate = true;
    }
  }

  // arcos con red
  const netTex = keep(canvasTexture(128, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.strokeStyle = '#ffffffcc'; c.lineWidth = 2;
    for (let x = 0; x <= w; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  }, { repeat: [1, 1] }));
  const netMat = keep(new THREE.MeshBasicMaterial({ map: netTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, depthWrite: false, opacity: 0.8 }));
  const postMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
  const netBacks = new Map();
  const GH = 3.2, GD = 2.8, GW = CFG.goal[1] - CFG.goal[0];
  for (const side of [-1, 1]) {
    const gp = new THREE.Group(); gp.position.x = side * 50; scene.add(gp);
    const post = (x, y, z, h, rz = 0) => { const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.14, 0.14, h, 8)), postMat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; gp.add(m); };
    post(0, GH / 2, -GW / 2, GH); post(0, GH / 2, GW / 2, GH);
    const bar = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.14, 0.14, GW, 8)), postMat); bar.rotation.x = Math.PI / 2; bar.position.set(0, GH, 0); bar.castShadow = true; gp.add(bar);
    const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(GW, GH)), netMat); back.rotation.y = Math.PI / 2; back.position.set(side * GD, GH / 2, 0); gp.add(back); netBacks.set(side, back);
    const top = new THREE.Mesh(keep(new THREE.PlaneGeometry(GD, GW)), netMat); top.rotation.x = Math.PI / 2; top.position.set(side * GD / 2, GH, 0); gp.add(top);
    for (const z of [-1, 1]) { const sd = new THREE.Mesh(keep(new THREE.PlaneGeometry(GD, GH)), netMat); sd.position.set(side * GD / 2, GH / 2, z * GW / 2); gp.add(sd); }
  }

  // =====================================================================
  //  JUGADORES (low-poly, compartidos)
  // =====================================================================
  const GEO = {
    torso: keep(new THREE.SphereGeometry(0.5, 16, 12)), head: keep(new THREE.SphereGeometry(0.5, 16, 12)),
    snout: keep(new THREE.SphereGeometry(0.5, 12, 10)), leg: keep(new THREE.CylinderGeometry(0.17, 0.13, 0.8, 8).translate(0, -0.4, 0)),
    paw: keep(new THREE.SphereGeometry(0.2, 8, 6)), earDog: keep(new THREE.SphereGeometry(0.5, 10, 8)), earCat: keep(new THREE.ConeGeometry(0.22, 0.5, 4)),
    tail: keep(new THREE.CylinderGeometry(0.06, 0.11, 1.0, 6).translate(0, 0.5, 0)), eye: keep(new THREE.SphereGeometry(0.075, 8, 6)),
    sock: keep(new THREE.CylinderGeometry(0.205, 0.185, 0.36, 10)), numPlane: keep(new THREE.PlaneGeometry(0.62, 0.62)), collar: keep(new THREE.TorusGeometry(0.34, 0.05, 6, 16)),
  };
  const M = (c, r = 0.8) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: r }));
  const MAT = {
    jersey: { dog: M(COL.dog.jersey, 0.7), cat: M(COL.cat.jersey, 0.7), dogGk: M(COL.dogGk, 0.7), catGk: M(COL.catGk, 0.7) },
    shorts: { dog: M(COL.dog.shorts), cat: M(COL.cat.shorts) },
    fur: { dog: M(COL.dog.fur, 0.9), cat: M(COL.cat.fur, 0.9) },
    ear: { dog: M(COL.dog.ear, 0.9), cat: M(COL.cat.ear, 0.9) },
    snout: { dog: M(COL.dog.snout, 0.85), cat: M(COL.cat.snout, 0.85) },
    dark: keep(new THREE.MeshStandardMaterial({ color: 0x0d0a10, roughness: 0.2 })),
    tongue: M(0xe9707f, 0.4), ref: M(0x15151a, 0.7), collar: M(0xffd23f, 0.4),
  };
  const views = new Map();
  const playersGroup = new THREE.Group();
  scene.add(playersGroup);

  const numTex = new Map();
  function numTexture(tm, n, gk) {
    const key = tm + n + gk;
    if (!numTex.has(key)) numTex.set(key, keep(canvasTexture(128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.font = '900 100px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 9; c.strokeStyle = '#0009'; c.fillStyle = tm === 'dog' ? '#ffffff' : gk ? '#1a1a1a' : '#ffe14a';
      c.strokeText(String(n), w / 2, h / 2 + 5); c.fillText(String(n), w / 2, h / 2 + 5);
    })));
    return numTex.get(key);
  }
  function makePlayer(p) {
    const tm = p.team, gk = p.role === 'gk', ref = p.role === 'ref';
    const jerseyMat = ref ? MAT.ref : MAT.jersey[tm + (gk ? 'Gk' : '')];
    const root = new THREE.Group();
    const inner = new THREE.Group(); root.add(inner);
    const body = new THREE.Group(); body.position.y = 1.25; inner.add(body);
    const mesh = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = body) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m;
    };
    mesh(GEO.torso, jerseyMat, 0, 0, 0, 1.9, 1.05, 1.0);
    mesh(GEO.torso, ref ? MAT.ref : MAT.shorts[tm], -0.62, -0.08, 0, 0.8, 0.9, 1.0);
    if (!ref) { // número en la camiseta
      const ng = new THREE.Group(); ng.rotation.y = -Math.PI / 2; ng.position.set(-0.05, 0.535, 0); body.add(ng);
      const num = new THREE.Mesh(GEO.numPlane, new THREE.MeshBasicMaterial({ map: numTexture(tm, p.num, gk), transparent: true, depthWrite: false })); num.rotation.x = -Math.PI / 2; ng.add(num);
    }
    const head = new THREE.Group(); head.position.set(1.15, 0.5, 0); body.add(head);
    mesh(GEO.head, MAT.fur[tm], 0, 0, 0, 1, 0.95, 0.95, head);
    mesh(GEO.snout, MAT.snout[tm], 0.5, -0.12, 0, 0.62, 0.36, 0.42, head);
    mesh(GEO.eye, MAT.dark, 0.78, -0.02, 0, 1.3, 1.3, 1.3, head); // nariz
    for (const z of [-1, 1]) mesh(GEO.eye, MAT.dark, 0.34, 0.14, z * 0.22, 1, 1, 1, head);
    const tongue = mesh(GEO.paw, MAT.tongue, 0.58, -0.3, 0, 1.3, 0.12, 0.8, head);
    const ears = [];
    if (tm === 'dog') for (const z of [-1, 1]) { const e = mesh(GEO.earDog, MAT.ear.dog, -0.05, 0.02, z * 0.46, 0.4, 0.85, 0.26, head); e.rotation.x = z * 0.35; ears.push(e); }
    else for (const z of [-1, 1]) { const e = mesh(GEO.earCat, MAT.ear.cat, -0.05, 0.52, z * 0.24, 1, 1, 1, head); e.rotation.x = -z * 0.22; ears.push(e); }
    if (gk || ref) { const col = mesh(GEO.collar, ref ? MAT.collar : MAT.dark, 0.78, -0.02, 0, 1, 1, 1); col.visible = false; }
    const tail = new THREE.Group(); tail.position.set(-1.0, 0.1, 0); tail.rotation.z = tm === 'dog' ? 0.9 : 0.5; body.add(tail);
    mesh(GEO.tail, MAT.fur[tm], 0, 0, 0, 1.35, tm === 'cat' ? 1.2 : 0.95, 1.35, tail);
    const legs = [];
    for (const [x, z] of [[0.62, -0.32], [0.62, 0.32], [-0.62, -0.32], [-0.62, 0.32]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.8, z); inner.add(hip);
      mesh(GEO.leg, MAT.fur[tm], 0, 0, 0, 1, 1, 1, hip);
      mesh(GEO.sock, jerseyMat, 0, -0.5, 0, 1, 1, 1, hip);
      mesh(GEO.paw, MAT.dark, 0.08, -0.78, 0, 1.5, 0.75, 1.15, hip); // botín
      legs.push(hip);
    }
    root.scale.setScalar(1.15);
    playersGroup.add(root);
    return { p, root, inner, body, head, tail, legs, ears, tongue, yaw: -p.f, phase: 0, lie: 0, kick: 0, dive: 0 };
  }
  const refP = { team: 'dog', role: 'ref', id: 'ref', idx: 30, num: 0, f: 0, x: 50, y: 22, vx: 0, vy: 0, stun: 0, out: false };
  function updateRef(dt) {
    const b = g.ball;
    const tx = clamp(b.x - 6, 4, CFG.L - 4), ty = clamp(b.y + (b.y > 30 ? -9 : 9), 3, CFG.W - 3);
    const dx = tx - refP.x, dy = ty - refP.y, d = Math.hypot(dx, dy), k = Math.min(1, dt * 4);
    const sp = Math.min(10, d * 1.6);
    refP.vx += ((d > 0.3 ? (dx / d) * sp : 0) - refP.vx) * k; refP.vy += ((d > 0.3 ? (dy / d) * sp : 0) - refP.vy) * k;
    refP.x += refP.vx * dt; refP.y += refP.vy * dt;
    if (Math.hypot(refP.vx, refP.vy) > 1) refP.f = Math.atan2(refP.vy, refP.vx);
  }
  function buildPlayers() {
    for (const v of views.values()) playersGroup.remove(v.root);
    views.clear();
    for (const p of g.players) views.set(p.id, makePlayer(p));
    views.set('ref', makePlayer(refP));
  }
  buildPlayers();

  // anillo y flecha del jugador que manejás, marcas de pase, pelota
  const ringGeo = keep(new THREE.RingGeometry(1.5, 1.95, 40).rotateX(-Math.PI / 2));
  const mkRing = (color) => { const m = new THREE.Mesh(ringGeo, keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }))); m.position.y = 0.08; m.visible = false; scene.add(m); return m; };
  const coneGeo = keep(new THREE.ConeGeometry(0.34, 0.7, 14).rotateX(Math.PI));
  const mkCone = (color) => { const m = new THREE.Mesh(coneGeo, keep(new THREE.MeshBasicMaterial({ color, toneMapped: false }))); m.visible = false; scene.add(m); return m; };
  const ctrlRing = mkRing(0xffd23f), ctrlCone = mkCone(0xffd23f);
  const foeRing = mkRing(0xff3355), foeCone = mkCone(0xff3355);
  const marks = new Map(); // id → { ring, cone }
  const lineMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
  const aimLine = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 0.5)), lineMat); aimLine.rotation.order = 'YXZ'; aimLine.rotation.x = -Math.PI / 2; aimLine.position.y = 0.1; aimLine.visible = false; scene.add(aimLine);
  const goalMarks = [-0.85, 0, 0.85].map((aim) => {
    const m = new THREE.Mesh(keep(new THREE.SphereGeometry(0.42, 14, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, toneMapped: false })));
    m.position.set(CFG.L - 50 + 0.6, 1.5, aim * 4.2); m.visible = false; scene.add(m); return { aim, m };
  });
  for (const p of g.players) if (p.team === 'dog') marks.set(p.id, null);
  function markOf(id) {
    let k = marks.get(id);
    if (!k) { k = { ring: mkRing(0xffffff), cone: mkCone(0xffffff) }; marks.set(id, k); }
    return k;
  }

  const ballTex = keep(canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d1d22';
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(((i + (j % 2) * 0.5) / 8) * w + 16, (j + 0.5) * (h / 3), 13, 0, TAU); c.fill(); }
  }));
  const ballMesh = new THREE.Mesh(keep(new THREE.SphereGeometry(0.55, 20, 14)), keep(new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.45 })));
  ballMesh.castShadow = true; scene.add(ballMesh);
  const cardMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.9, 1.3)), keep(new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, toneMapped: false })));
  cardMesh.visible = false; scene.add(cardMesh);

  // =====================================================================
  //  DECISIÓN: 5 segundos para elegir a quién pasarle o dónde tirar
  // =====================================================================
  function buildItems(c) {
    const items = [];
    const pen = g.state === 'set' && g.restart && g.restart.type === 'penalty';
    if (!pen) {
      const foes = g.players.filter((q) => q.team === 'cat' && !q.out);
      for (const q of g.players) {
        if (q.team !== 'dog' || q === c || q.out) continue;
        const open = Math.min(...foes.map((f) => Math.hypot(f.x - q.x, f.y - q.y)));
        items.push({ id: 'm' + q.id, type: 'mate', p: q, x: q.x, y: q.y, open: open > 5 });
      }
    }
    if (c.x > 38) for (const aim of [-0.85, 0, 0.85]) items.push({ id: 'g' + aim, type: 'goal', aim, x: CFG.L, y: 30 + aim * 4.2 });
    for (const it of items) it.b = angDiff(Math.atan2(it.y - c.y, it.x - c.x), dec.base);
    items.sort((a, b) => a.b - b.b);
    return items;
  }
  function startDecision(c) {
    dec.base = view.heading;
    dec.items = buildItems(c);
    if (!dec.items.length) { dec.declined = c; return; }
    const pick = pickPass(g, c, Math.cos(view.heading), Math.sin(view.heading)).target;
    const first = (pick && dec.items.find((i) => i.p === pick)) || dec.items.find((i) => i.type === 'goal' && i.aim === 0) || dec.items[0];
    dec.sel = first.id; dec.active = true; dec.t = DECIDE; dec.cd = 0; dec.req = null;
    dec.lastDir = (has('right') ? 1 : 0) - (has('left') ? 1 : 0); dec.upArmed = !has('up');
    buf.pass = buf.shoot = 0;
    audio.play('click');
  }
  function endDecision(c) { dec.active = false; dec.declined = c; dec.req = null; }
  const selItem = () => dec.items.find((i) => i.id === dec.sel) || dec.items[0];
  function cycle(dir) {
    const n = dec.items.length; if (!n) return;
    const i = Math.max(0, dec.items.findIndex((it) => it.id === dec.sel));
    dec.sel = dec.items[(i + dir + n) % n].id;
    audio.play('click');
  }

  // =====================================================================
  //  PASO
  // =====================================================================
  const run = new Map();
  function update(dt) {
    t += dt; shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 2);
    buf.pass = Math.max(0, buf.pass - dt); buf.shoot = Math.max(0, buf.shoot - dt);
    fxUpdate(dt);
    if (phase === 'pick') return;
    const c = g.ctrl;
    if (c !== lastCtrl) {
      lastCtrl = c;
      if (c) {
        const b = g.ball;
        view.heading = !b.owner && Math.hypot(b.vx, b.vy) > 4 ? Math.atan2(b.y - c.y, b.x - c.x) : c.f;
        if (dec.active) dec.active = false;
      }
    }
    const holding = !!c && g.ball.owner === c && (g.state === 'play' || g.state === 'set') && !g.over;
    if (!holding) { dec.active = false; dec.declined = null; dec.req = null; }
    else if (!dec.active && dec.declined !== c) startDecision(c);

    const inp = { dx: 0, dy: 0, pass: false, shoot: false, switch: false, tackle: false };
    let dtStep = dt;
    if (dec.active) {
      // ----- decidir -----
      dec.t -= dt; dec.cd -= dt;
      const dir = (has('right') ? 1 : 0) - (has('left') ? 1 : 0);
      if (dir && (dir !== dec.lastDir || dec.cd <= 0)) { cycle(dir); dec.cd = 0.3; }
      dec.lastDir = dir;
      if (!has('up')) dec.upArmed = true;
      dec.items = buildItems(c);
      const it = selItem();
      if (buf.pass > 0 || buf.shoot > 0) { dec.req = { until: t + 0.8 }; buf.pass = buf.shoot = 0; }
      if (dec.req && t > dec.req.until) dec.req = null;
      if (dec.req && it) { if (it.type === 'mate') { inp.pass = true; inp.passTo = it.p; } else { inp.shoot = true; inp.aim = it.aim; } }
      if (dec.upArmed && has('up')) endDecision(c);
      else if (dec.t <= 0) endDecision(c);
      if (it && dec.active) {
        view.heading = dec.base + it.b;
        c.f += angDiff(view.heading, c.f) * Math.min(1, dt * 12);
      }
      c.vx = c.vy = 0;
      if (g.state === 'play') dtStep = dt * SLOW;
    } else if (c) {
      // ----- jugar: ← → giran, ↑ avanza -----
      const turn = (has('right') ? 1 : 0) - (has('left') ? 1 : 0), fwd = has('up');
      const mine = g.ball.owner === c;
      if (turn) view.heading += turn * (mine ? 2.4 : 3.0) * dt;
      else if (!mine) { // sin pelota, la vista tira un poco hacia el gato que la tiene (o la pelota)
        const tgt = g.ball.owner && g.ball.owner.team === 'cat' ? g.ball.owner : g.ball;
        const want = Math.atan2(tgt.y - c.y, tgt.x - c.x), d = angDiff(want, view.heading);
        if (fwd && Math.abs(d) < 2.4) view.heading += clamp(d, -3.2 * dt, 3.2 * dt);
        else if (!fwd && Math.hypot(c.vx, c.vy) > 2) view.heading += angDiff(c.f, view.heading) * Math.min(1, dt * 6);
      } else if (!fwd && Math.hypot(c.vx, c.vy) > 2) view.heading += angDiff(c.f, view.heading) * Math.min(1, dt * 6);
      view.heading = ((view.heading + Math.PI) % TAU + TAU) % TAU - Math.PI;
      const hx = Math.cos(view.heading), hy = Math.sin(view.heading);
      if (fwd) { inp.dx = hx; inp.dy = hy; }
      if (g.ctrlAuto <= 0 || fwd || turn) c.f = view.heading;
      if (mine) {
        if (buf.pass > 0) { inp.pass = true; if (!fwd) { inp.dx = hx; inp.dy = hy; } }
        if (buf.shoot > 0) { inp.shoot = true; inp.aim = 0; }
      } else { inp.switch = buf.pass > 0; inp.tackle = buf.shoot > 0; }
    }
    const pre = g.ball.owner;
    step(g, dtStep, inp);
    for (const e of g.events) {
      if (e.name === 'pass' || e.name === 'shot') { buf.pass = buf.shoot = 0; dec.req = null; audio.play('kick'); const kv = pre && views.get(pre.id); if (kv) kv.kick = 0.28; dust(g.ball.x - 50, g.ball.y - 30, e.name === 'shot' ? 7 : 3, e.name === 'shot' ? 4 : 2); }
      else if (e.name === 'whistle') audio.play('whistle');
      else if (e.name === 'goal') { netSide = e.team === 'dog' ? 1 : -1; netT = 1; audio.play(e.team === 'dog' ? 'cheer' : 'nope'); shake = 0.5; flash = 1; if (e.team === 'dog') burst(70); buf.pass = buf.shoot = 0; }
      else if (e.name === 'save') audio.play('land');
      else if (e.name === 'foul') { audio.play('whistle'); shake = 0.2; buf.pass = buf.shoot = 0; }
      else if (e.name === 'card') audio.play('nope');
      else if (e.name === 'tackle') { audio.play('land'); dust(g.ball.x - 50, g.ball.y - 30, 9, 4); shake = Math.max(shake, 0.2); }
      else if (e.name === 'half') audio.play('whistle');
      else if (e.name === 'end') finish();
      else if (e.name === 'out') audio.play('click');
      else if (e.name === 'combo') { audio.play('point'); pop('¡Toque a toque!', `x${e.n}${e.coins ? ` +${e.coins} 🪙` : ''}`); }
      else if (e.name === 'fire') { audio.play('power'); pop('¡Pelota de fuego!', 'tu próximo tiro'); }
      else if (e.name === 'golazo') { audio.play('coin'); pop('¡Golazo!', `+${e.coins} 🪙`); burst(40); }
      else if (e.name === 'hattrick') { audio.play('coin'); pop('¡Triplete!', `+${e.coins} 🪙`); burst(80); }
      else if (e.name === 'objective') { audio.play('coin'); pop('¡Objetivo cumplido!', `+${e.coins} 🪙`); burst(30); }
    }
    g.events.length = 0;
    if (phase === 'over') {
      overT += dt;
      if (overT > 2.9) curtain.close(); // el telón tarda ~0,6 s en cerrarse
      if (overT > 3.6) leave();
    }
  }

  function finish() {
    phase = 'over'; overT = 0; hudSig = ''; dec.active = false;
    const r = result(g);
    if (g.score.dog > bestGoals) { bestGoals = g.score.dog; saveBest(GOALS_KEY, bestGoals); newBest = bestGoals > 0; }
    if (!paid) {
      paid = true;
      store.addCoins(reward(g));
      if (r === 'win') { wins += 1; saveBest(BEST_KEY, wins); burst(100); }
    }
    audio.play(r === 'lose' ? 'gameover' : 'win');
  }

  // ---------- confeti ----------
  function burst(n) {
    for (let i = 0; i < n; i++) confetti.push({ x: W * (0.15 + Math.random() * 0.7), y: H * 0.18, vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 360 - 40, c: ['#ffd23f', '#ff4d7e', '#4dd0ff', '#7dff6a', '#fff'][i % 5], r: Math.random() * TAU, life: 2.6 });
  }
  function pop(text, coins) {
    const el = $('[data-pop]');
    $('[data-poptext]').textContent = text; $('[data-popcoins]').textContent = coins;
    el.style.transition = 'none'; el.style.opacity = '1'; el.style.transform = 'translateY(0)';
    void el.offsetWidth; popT = 1.6;
  }
  function drawRain(dt) {
    if (g.weather !== 'rain' || phase === 'pick') return;
    const n = Math.round(Math.min(W * H / 4500, 220));
    while (drops.length < n) drops.push({ x: Math.random() * W, y: Math.random() * H, v: 700 + Math.random() * 500, l: 10 + Math.random() * 14 });
    fctx.fillStyle = 'rgba(10,20,50,0.14)'; fctx.fillRect(0, 0, W, H);
    fctx.strokeStyle = 'rgba(200,225,255,0.45)'; fctx.lineWidth = 1.2; fctx.beginPath();
    for (const d of drops) {
      d.y += d.v * dt; d.x -= d.v * dt * 0.18;
      if (d.y > H) { d.y = -20; d.x = Math.random() * W * 1.2; }
      fctx.moveTo(d.x, d.y); fctx.lineTo(d.x + d.l * 0.18, d.y - d.l);
    }
    fctx.stroke();
  }
  function fxUpdate(dt) {
    if (popT > 0) { popT -= dt; if (popT <= 0) { const el = $('[data-pop]'); el.style.transition = 'opacity .4s'; el.style.opacity = '0'; } }
    for (let i = confetti.length - 1; i >= 0; i--) { const c = confetti[i]; c.life -= dt; c.vy += 520 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += dt * 8; if (c.life <= 0) confetti.splice(i, 1); }
  }

  // =====================================================================
  //  DIBUJO
  // =====================================================================
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    renderer.setSize(W, H);
    fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
    fx.style.width = W + 'px'; fx.style.height = H + 'px';
    camera.aspect = W / H; camera.fov = W / H < 1 ? 82 : 68; camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  function updateCamera(dt) {
    const c = g.ctrl;
    if (phase === 'pick' || !c) { // panorámica mientras elegís puesto
      const a = t * 0.12;
      camera.position.set(Math.sin(a) * 60, 24, Math.cos(a) * 52);
      camera.lookAt(0, 0, 0);
      cam.snap = true;
      return;
    }
    const k = (r) => 1 - Math.exp(-dt * r);
    if (cam.snap) { cam.yaw = view.heading; cam.x = c.x - 50 - Math.cos(cam.yaw) * 7.6; cam.z = c.y - 30 - Math.sin(cam.yaw) * 7.6; cam.snap = false; }
    cam.yaw += angDiff(view.heading, cam.yaw) * k(dec.active ? 6 : 8);
    const tx = c.x - 50 - Math.cos(cam.yaw) * 7.6, tz = c.y - 30 - Math.sin(cam.yaw) * 7.6;
    cam.x += (tx - cam.x) * k(10); cam.z += (tz - cam.z) * k(10);
    const sh = shake > 0 ? shake * 0.5 : 0;
    camera.position.set(clamp(cam.x, -55, 55) + (Math.random() - 0.5) * sh, 4.7 + (Math.random() - 0.5) * sh * 0.5, clamp(cam.z, -34, 34) + (Math.random() - 0.5) * sh);
    camera.lookAt(c.x - 50 + Math.cos(cam.yaw) * 10, 0.8, c.y - 30 + Math.sin(cam.yaw) * 10);
    const fovT = (W / H < 1 ? 82 : 68) + Math.min(7, Math.hypot(c.vx, c.vy) * 0.45);
    if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * k(4); camera.updateProjectionMatrix(); }
  }

  function syncPlayers(dt) {
    updateRef(dt);
    const goalNow = g.state === 'goal', b = g.ball;
    for (const v of views.values()) {
      const p = v.p;
      v.root.visible = !p.out;
      if (p.out) continue;
      const sp = Math.hypot(p.vx, p.vy);
      v.phase += dt * (5 + sp * 0.75) * (sp > 0.8 ? 1 : 0);
      v.yaw += angDiff(-p.f, v.yaw) * Math.min(1, dt * 14);
      v.kick = Math.max(0, v.kick - dt);
      v.root.position.set(p.x - 50, 0, p.y - 30);
      v.root.rotation.y = v.yaw;
      const sw = Math.sin(v.phase) * 0.85, L = v.legs;
      L[0].rotation.z = sw; L[3].rotation.z = sw; L[1].rotation.z = -sw; L[2].rotation.z = -sw;
      if (v.kick > 0) { const k = Math.sin((1 - v.kick / 0.28) * Math.PI); L[1].rotation.z = 1.6 * k; L[0].rotation.z = -0.6 * k; }
      const happy = goalNow && g.lastGoal === p.team && p.role !== 'ref', sad = goalNow && !happy && p.role !== 'ref';
      let by = 1.25 + (sp > 0.8 ? Math.abs(Math.sin(v.phase)) * 0.08 : Math.sin(t * 2 + p.idx) * 0.015);
      if (happy) by += Math.abs(Math.sin(t * 9 + p.idx)) * 0.7;
      v.body.position.y = by;
      v.body.rotation.z = -Math.min(0.22, sp * 0.013) + (v.kick > 0 ? 0.18 : 0);
      v.head.rotation.z = sad ? -0.6 : Math.sin(v.phase * 2) * 0.05 + Math.sin(t * 1.3 + p.idx) * 0.02;
      v.tail.rotation.y = Math.sin(t * (happy ? 18 : 9) + p.idx) * (sad ? 0.1 : 0.55);
      v.ears.forEach((e, i) => { e.rotation.z = Math.sin(v.phase * 2 + i) * Math.min(0.55, sp * 0.035); });
      v.tongue.scale.y = 0.12 + Math.min(1, sp / 12) * 0.9 + (happy ? 0.5 : 0);
      // el arquero se tira hacia donde viene el tiro
      let dive = 0;
      if (p.role === 'gk' && !b.owner && b.shot && Math.hypot(b.x - p.x, b.y - p.y) < 9) {
        dive = clamp(((b.x - p.x) * -Math.sin(p.f) + (b.y - p.y) * Math.cos(p.f)) / 3, -1, 1) * 1.15;
      }
      v.dive += (dive - v.dive) * Math.min(1, dt * 10);
      // caído: aturdido por un tacle
      const want = p.stun > 0.12 ? 1 : 0;
      v.lie += (want - v.lie) * Math.min(1, dt * 12);
      v.inner.rotation.x = v.lie * 1.35 + v.dive; v.inner.position.y = v.lie * 0.45 + Math.abs(v.dive) * 0.3;
      // polvo al correr rápido
      if (sp > 11 && Math.random() < dt * 5) dust(p.x - 50 - Math.cos(p.f) * 0.8, p.y - 30 - Math.sin(p.f) * 0.8, 1, 1.5);
    }
  }

  function syncMarkers() {
    const c = g.ctrl, play = phase === 'play';
    ctrlRing.visible = ctrlCone.visible = !!(play && c);
    if (play && c) {
      const bob = Math.sin(t * 8) * 0.2;
      ctrlRing.position.set(c.x - 50, 0.08, c.y - 30); ctrlCone.position.set(c.x - 50, 4.6 + bob, c.y - 30);
      ctrlRing.scale.setScalar(dec.active ? 1 + Math.sin(t * 10) * 0.05 : 1);
    }
    // el gato que tiene la pelota: hay que marcarlo
    const o = g.ball.owner;
    const showFoe = play && o && o.team === 'cat' && !o.out;
    foeRing.visible = foeCone.visible = !!showFoe;
    if (showFoe) {
      const near = c && Math.hypot(c.x - o.x, c.y - o.y) < 4.4;
      foeRing.material.color.setHex(near ? 0xffd23f : 0xff3355); foeCone.material.color.setHex(near ? 0xffd23f : 0xff3355);
      foeRing.position.set(o.x - 50, 0.08, o.y - 30); foeCone.position.set(o.x - 50, 4.3 + Math.sin(t * 8) * 0.2, o.y - 30);
      foeRing.scale.setScalar(near ? 1.15 + Math.sin(t * 12) * 0.08 : 1);
    }
    // marcas de pase
    for (const [id, k] of marks) if (k) k.ring.visible = k.cone.visible = false;
    for (const gm of goalMarks) gm.m.visible = false;
    aimLine.visible = false;
    let target = null;
    if (play && c && holding()) {
      if (dec.active) {
        const sel = selItem();
        for (const it of dec.items) {
          if (it.type === 'mate') {
            const k = markOf(it.p.id), isSel = it === sel;
            const col = isSel ? 0x7dff6a : it.open ? 0xdfffd6 : 0xffb347;
            k.ring.material.color.setHex(col); k.cone.material.color.setHex(col);
            k.ring.visible = k.cone.visible = true;
            k.ring.position.set(it.p.x - 50, 0.08, it.p.y - 30);
            k.cone.position.set(it.p.x - 50, 4.2 + (isSel ? Math.sin(t * 10) * 0.3 : 0), it.p.y - 30);
            const s = isSel ? 1.35 + Math.sin(t * 10) * 0.08 : 0.8;
            k.ring.scale.setScalar(s); k.cone.scale.setScalar(isSel ? 1.5 : 0.8);
          } else {
            const gm = goalMarks.find((q) => q.aim === it.aim), isSel = it === sel;
            gm.m.visible = true; gm.m.material.color.setHex(isSel ? 0x7dff6a : 0xffffff); gm.m.material.opacity = isSel ? 1 : 0.5;
            gm.m.scale.setScalar(isSel ? 1.5 + Math.sin(t * 10) * 0.2 : 1);
          }
        }
        target = sel;
      } else if (g.state === 'play') {
        const tgt = pickPass(g, c, Math.cos(view.heading), Math.sin(view.heading)).target;
        if (tgt) {
          const k = markOf(tgt.id);
          k.ring.material.color.setHex(0x7dff6a); k.cone.material.color.setHex(0x7dff6a);
          k.ring.visible = k.cone.visible = true;
          k.ring.position.set(tgt.x - 50, 0.08, tgt.y - 30); k.cone.position.set(tgt.x - 50, 4.2 + Math.sin(t * 9) * 0.25, tgt.y - 30);
          k.ring.scale.setScalar(1.2); k.cone.scale.setScalar(1.2);
          target = { x: tgt.x, y: tgt.y };
        }
      }
    }
    if (target && c) {
      const x0 = c.x - 50, z0 = c.y - 30, x1 = target.x - 50, z1 = target.y - 30;
      const len = Math.hypot(x1 - x0, z1 - z0);
      aimLine.visible = len > 1;
      aimLine.position.set((x0 + x1) / 2, 0.1, (z0 + z1) / 2);
      aimLine.scale.set(len, 1, 1);
      aimLine.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    }
    // tarjeta sobre el infractor
    const cd = g.cards && g.cards.card ? g.players.find((q) => q.id === g.cards.id) : null;
    cardMesh.visible = !!cd;
    if (cd) { cardMesh.material.color.setHex(g.cards.card === 'red' ? 0xff2a2a : 0xffd23f); cardMesh.position.set(cd.x - 50, 4.6, cd.y - 30); cardMesh.lookAt(camera.position); }
  }
  const holding = () => !!g.ctrl && g.ball.owner === g.ctrl;

  // ---------- polvo / pasto que salta ----------
  const PMAX = 220, parts = [];
  const pPos = new Float32Array(PMAX * 3).fill(-50);
  const pGeo = keep(new THREE.BufferGeometry()); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = keep(new THREE.PointsMaterial({ size: 0.75, map: glowTex, color: 0xcfe5b0, transparent: true, opacity: 0.55, depthWrite: false }));
  const pPoints = new THREE.Points(pGeo, pMat); pPoints.frustumCulled = false; scene.add(pPoints);
  function dust(x, z, n, power = 3) {
    for (let i = 0; i < n && parts.length < PMAX; i++) parts.push({ x: x + (Math.random() - 0.5) * 0.6, y: 0.15, z: z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * power, vy: 0.6 + Math.random() * power * 0.5, vz: (Math.random() - 0.5) * power, life: 0.5 + Math.random() * 0.4 });
  }
  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt; q.vy -= 5 * dt; q.x += q.vx * dt; q.y = Math.max(0.05, q.y + q.vy * dt); q.z += q.vz * dt; if (q.life <= 0) parts.splice(i, 1); }
    for (let i = 0; i < PMAX; i++) { const q = parts[i]; pPos[i * 3] = q ? q.x : 0; pPos[i * 3 + 1] = q ? q.y : -50; pPos[i * 3 + 2] = q ? q.z : 0; }
    pGeo.attributes.position.needsUpdate = true;
  }
  // estela de la pelota en los tiros fuertes
  const trail = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.3, 0.02, 1, 8).translate(0, 0.5, 0)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })));
  trail.visible = false; scene.add(trail);
  const UP = new THREE.Vector3(0, 1, 0);
  let celeb = 0, netT = 0, netSide = 1;
  let bRoll = new THREE.Quaternion();
  function syncBall(dt) {
    const b = g.ball, r = 0.55;
    let y = r;
    if (b.owner) { const sp = Math.hypot(b.owner.vx, b.owner.vy); if (sp > 1) y += Math.abs(Math.sin((views.get(b.owner.id)?.phase || 0) * 1)) * 0.18; }
    else if (b.shot) y += Math.min(1.1, Math.hypot(b.vx, b.vy) * 0.018);
    const px = b.x - 50, pz = b.y - 30;
    const dx = px - ballMesh.position.x, dz = pz - ballMesh.position.z, d = Math.hypot(dx, dz);
    if (d > 0.001 && d < 8) {
      const axis = new THREE.Vector3(dz, 0, -dx).normalize();
      bRoll.setFromAxisAngle(axis, d / r);
      ballMesh.quaternion.premultiply(bRoll);
    }
    ballMesh.position.set(px, y, pz);
    // pelota de fuego: brilla naranja (armada para tu próximo tiro o ya pateada)
    const hot = g.fire || b.fire;
    ballMesh.material.emissive.setHex(hot ? 0xff5a10 : 0x000000);
    ballMesh.material.emissiveIntensity = hot ? 0.7 + 0.3 * Math.sin(t * 14) : 0;
    if (b.fire && Math.random() < 0.7) dust(px, pz, 1, 1.5);
    const spd = Math.hypot(b.vx, b.vy);
    trail.visible = !b.owner && spd > 30;
    trail.material.color?.setHex(b.fire ? 0xff7a2e : 0xffffff);
    if (trail.visible) {
      const dir = new THREE.Vector3(-b.vx, 0, -b.vy).normalize();
      trail.position.set(px, y, pz); trail.quaternion.setFromUnitVectors(UP, dir); trail.scale.set(1, Math.min(7, spd * 0.11), 1);
    }
  }

  function drawRadar() {
    const w = radar.width, h = radar.height, sx = w / CFG.L, sy = h / CFG.W;
    rctx.clearRect(0, 0, w, h);
    rctx.fillStyle = '#17692eee'; rctx.fillRect(0, 0, w, h);
    rctx.strokeStyle = '#ffffff99'; rctx.lineWidth = 1;
    rctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    rctx.beginPath(); rctx.moveTo(w / 2, 0); rctx.lineTo(w / 2, h); rctx.stroke();
    rctx.beginPath(); rctx.arc(w / 2, h / 2, 9 * sy, 0, TAU); rctx.stroke();
    rctx.strokeRect(0.5, 14 * sy, 16 * sx, 32 * sy); rctx.strokeRect(w - 16 * sx - 0.5, 14 * sy, 16 * sx, 32 * sy);
    const sel = dec.active ? selItem() : null;
    for (const p of g.players) {
      if (p.out) continue;
      rctx.fillStyle = p.team === 'dog' ? '#4d97ff' : '#ff4d70';
      rctx.beginPath(); rctx.arc(p.x * sx, p.y * sy, 2.6, 0, TAU); rctx.fill();
    }
    if (sel && sel.type === 'mate') { rctx.strokeStyle = '#7dff6a'; rctx.lineWidth = 2; rctx.beginPath(); rctx.arc(sel.x * sx, sel.y * sy, 6, 0, TAU); rctx.stroke(); }
    const c = g.ctrl;
    if (c) {
      rctx.fillStyle = '#ffd23f'; rctx.beginPath(); rctx.arc(c.x * sx, c.y * sy, 4, 0, TAU); rctx.fill();
      rctx.strokeStyle = '#ffd23f'; rctx.lineWidth = 2; rctx.beginPath(); rctx.moveTo(c.x * sx, c.y * sy);
      rctx.lineTo(c.x * sx + Math.cos(view.heading) * 14, c.y * sy + Math.sin(view.heading) * 14); rctx.stroke();
    }
    rctx.fillStyle = '#fff'; rctx.beginPath(); rctx.arc(g.ball.x * sx, g.ball.y * sy, 2.4, 0, TAU); rctx.fill();
    rctx.strokeStyle = '#000'; rctx.lineWidth = 1; rctx.stroke();
  }

  function draw(dt) {
    updateCamera(dt);
    syncPlayers(dt); syncBall(dt); syncMarkers(); updateParticles(dt);
    celeb = g.state === 'goal' ? 1 : Math.max(0, celeb - dt * 0.8);
    if (celeb > 0 || fanDirty) { updateFans(celeb); fanDirty = celeb > 0; }
    for (const [i, ct] of crowdTexs.entries()) ct.offset.y = celeb > 0 ? Math.abs(Math.sin(t * 9 + i)) * 0.014 * celeb : 0;
    if (netT > 0) { netT = Math.max(0, netT - dt * 1.4); const nb = netBacks.get(netSide); if (nb) nb.position.x = netSide * (GD + Math.sin(netT * 14) * 0.5 * netT); }
    renderer.render(scene, camera);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0); fctx.clearRect(0, 0, W, H);
    if (flash > 0) { fctx.fillStyle = `rgba(255,255,255,${flash * 0.35})`; fctx.fillRect(0, 0, W, H); }
    drawRain(dt);
    for (const q of confetti) { fctx.save(); fctx.translate(q.x, q.y); fctx.rotate(q.r); fctx.fillStyle = q.c; fctx.fillRect(-4, -2, 8, 4); fctx.restore(); }
    drawRadar();
  }

  // =====================================================================
  //  HUD
  // =====================================================================
  function callout() {
    if (phase !== 'play') return '';
    if (g.state === 'set' && g.restart && g.restart.team === 'dog') {
      return g.restart.type === 'penalty' ? '¡Penal a favor! Elegí hacia dónde tirar' : 'Te toca sacar: elegí a quién pasarle o dónde tirar';
    }
    if (g.state === 'play' && g.ball.owner && g.ball.owner.team === 'cat') return '¡Marcá a los gatos! Acercate al que tiene la pelota y sacásela con X';
    return '';
  }
  let dSig = '';
  function updateDecide() {
    const el = $('[data-decide]');
    el.hidden = !dec.active;
    if (!dec.active) { dSig = ''; return; }
    $('[data-dnum]').textContent = Math.max(1, Math.ceil(dec.t));
    $('[data-dbar]').style.width = Math.max(0, (dec.t / DECIDE) * 100) + '%';
    const it = selItem();
    if (!it) return;
    const sig = it.id;
    if (sig === dSig) return;
    dSig = sig;
    if (it.type === 'mate') $('[data-dtext]').innerHTML = `<b>Pasar a</b> <span>${POS_LABEL[it.p.role]}</span> <i>#${it.p.num}</i>`;
    else $('[data-dtext]').innerHTML = `<b>Tirar al arco</b> <span>${it.aim < 0 ? 'a la izquierda' : it.aim > 0 ? 'a la derecha' : 'al medio'}</span>`;
  }
  function updateHud() {
    updateDecide();
    const mode = phase !== 'play' ? 'none' : dec.active ? 'decide' : holding() ? 'attack' : 'defend';
    if (hud.dataset.mode !== mode) hud.dataset.mode = mode;
    const sig = `${phase}|${g.score.dog}|${g.score.cat}|${minute(g)}|${g.banner}|${g.bannerT > 0}|${callout()}|${g.state}|${g.ctrl?.role}|${wins}|${g.combo.dog}|${g.fire}|${g.objective.done}|${g.bonus}`;
    if (sig === hudSig) return;
    hudSig = sig;
    drawScreens({ score: `🐶 ${g.score.dog} - ${g.score.cat} 🐱`, clock: `${phase === 'pick' ? 0 : minute(g)}'` });
    $('[data-goals="dog"]').textContent = g.score.dog;
    $('[data-goals="cat"]').textContent = g.score.cat;
    $('[data-clock]').textContent = `${phase === 'pick' ? 0 : minute(g)}'`;
    const ex = $('[data-extra]');
    ex.hidden = phase !== 'play';
    $('[data-objtext]').textContent = OBJ_TEXT[g.objective.id];
    $('[data-objok]').textContent = g.objective.done ? '✔' : '';
    const cb = $('[data-combo]');
    cb.hidden = g.combo.dog < 2;
    $('[data-ctext]').textContent = 'Pases seguidos'; $('[data-cnum]').textContent = g.combo.dog;
    $('[data-cfire]').textContent = g.fire ? '🔥' : '';
    const b = $('[data-banner]');
    b.textContent = g.bannerT > 0 && phase === 'play' ? g.banner : callout();
    b.className = 'fut-banner' + (g.bannerT > 0 ? ' big' : '');
    let html = '';
    if (phase === 'pick') {
      html = `<div class="fut-pick"><h1>Fútbol</h1><p>Perros 🐶 contra gatos 🐱 · 11 contra 11</p>
        <p>Cuando agarrás la pelota tenés 5 segundos para decidir: elegí a quién pasarle o a dónde tirar. Sin pelota, marcá a los gatos.</p>
        <p class="dim">Elegí tu puesto (con el mouse o las teclas 1 a 4):</p>
        <div class="fut-picks">${Object.entries(POS_LABEL).map(([k, v], i) => `<button data-pos="${k}"><kbd>${i + 1}</kbd><span>${{ gk: '🧤', def: '🛡️', mid: '⚙️', fwd: '⚽' }[k]}</span> <span>${v}</span></button>`).join('')}</div>
        <p class="dim">Con la pelota: ← → elegí a quién pasarle o dónde tirar y confirmá con ESPACIO o X. Sin pelota: ← → girar, ↑ correr, X barrer.</p></div>`;
    } else if (phase === 'over') {
      const r = result(g);
      html = `<h1>${r === 'win' ? '¡Ganaron los perros!' : r === 'lose' ? '¡Ganaron los gatos!' : '¡Empate!'}</h1><p>Resultado: ${g.score.dog} - ${g.score.cat}</p><p>+${baseReward(g)} monedas</p>${g.bonus ? `<p>Bonus: +${g.bonus} monedas</p>` : ''}<p class="dim">${g.objective.done ? '🎯 Objetivo cumplido' : '🎯 Objetivo sin cumplir'}</p>${newBest ? '<p>🏅 ¡Récord de goles!</p>' : bestGoals ? `<p class="dim">⚽ Récord de goles: ${bestGoals}</p>` : ''}${wins ? `<p class="dim">🏆 Victorias: ${wins}</p>` : ''}`;
    }
    const m = $('[data-msg]');
    m.innerHTML = html;
    m.style.pointerEvents = phase === 'pick' ? 'auto' : 'none';
    m.querySelectorAll('[data-pos]').forEach((btn) => btn.addEventListener('click', () => choose(btn.dataset.pos)));
  }

  // ---------- bucle ----------
  let prev = performance.now();
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    update(dt);
    draw(dt);
    updateHud();
  }
  raf = requestAnimationFrame(loop);
  if (import.meta.env.DEV) window.__futbol = { get g() { return g; }, get dec() { return dec; }, get view() { return view; }, choose, get phase() { return phase; } };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      curtain.dispose();
      audio.dispose();
      own.forEach((o) => o.dispose?.());
      scene.traverse((o) => { if (o.material && !own.includes(o.material)) o.material.dispose?.(); });
      renderer.dispose();
      renderer.domElement.remove();
      fx.remove();
      hud.remove();
    },
  };
}
