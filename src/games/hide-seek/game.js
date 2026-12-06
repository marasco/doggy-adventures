import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createCat, disposeCats } from '../cat-rope/cats.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, canvasTexture } from '../../shared/quality.js';
import { SIZE, THEMES, START, CFG, generate, moveDog, turnDog, look, nearestCat, isDone, mulberry32 } from './hide.js';

const BEST_KEY = 'doggy-adventures:hide:best-time';
const SPEED = 6.6;
const END_DELAY = 3.4;
const CAT_COLORS = [0, 1, 2, 3, 4];
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function start(container, { exit }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 1.25, shadows: false });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 120);
  const audio = createAudio('hide');
  const disposables = [];
  const own = (x) => (disposables.push(x), x);
  const mat = (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o }));

  // casi todo negro: solo ilumina una luz que va con doggy (visión corta)
  scene.add(new THREE.AmbientLight(0x5060a0, 0.05));
  const lamp = new THREE.PointLight(0xffe2b0, 110, CFG.sight * 1.8, 2);
  scene.add(lamp);

  // ---------- el jardín (siempre distinto) ----------
  const garden = generate((Math.random() * 2 ** 31) | 0);
  const rng = mulberry32(garden.seed ^ 0x9e3779b9);
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(SIZE.w + 10, SIZE.h + 10)), mat(0xffffff, {
    map: own((() => {
      const t = canvasTexture(256, 256, (g) => {
        const P = { garden: ['#3f8f45', ['#4aa052', '#357a3b', '#58b05e']], farm: ['#8aa44a', ['#9ab455', '#7a9440', '#b3a85a']], village: ['#4a9a55', ['#58a862', '#3f8a4a', '#6cb872']] }[garden.theme];
        g.fillStyle = P[0]; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 900; i++) { g.fillStyle = P[1][i % 3]; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 5); }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 7); return t;
    })()),
  }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const rb = (g, w, h, d, x, y, z, c, r = 0.12) => {
    const m = new THREE.Mesh(own(new RoundedBoxGeometry(w, h, d, 3, r)), mat(c));
    m.position.set(x, y, z); g.add(m); return m;
  };
  const sph = (g, r, x, y, z, c, sy = 1) => {
    const m = new THREE.Mesh(own(new THREE.SphereGeometry(r, 12, 9)), mat(c, { roughness: 1 }));
    m.position.set(x, y, z); m.scale.y = sy; g.add(m); return m;
  };
  const GREENS = [0x2f7d3a, 0x3a9145, 0x2a6f4a, 0x4a9a3a];
  function build(o) {
    const g = new THREE.Group();
    const { w, d, v } = o;
    switch (o.kind) {
      case 'hedge':
        rb(g, w, 1.9, d, 0, 0.95, 0, GREENS[v], 0.4);
        for (let i = 0; i < Math.max(w, d) / 1.1; i++) { const along = -Math.max(w, d) / 2 + 0.6 + i * 1.1; sph(g, 0.5, w > d ? along : 0, 1.9, w > d ? 0 : along, GREENS[(v + 1) % 4], 0.8); }
        break;
      case 'wall': rb(g, w, 1.5, d, 0, 0.75, 0, 0x9a948a, 0.05); rb(g, w + 0.15, 0.2, d + 0.15, 0, 1.55, 0, 0xc9c3b8, 0.05); break;
      case 'crate':
        rb(g, w, 1.4, d, 0, 0.7, 0, 0xb98550, 0.06);
        rb(g, w + 0.06, 0.16, d + 0.06, 0, 0.3, 0, 0x7a5231, 0.03); rb(g, w + 0.06, 0.16, d + 0.06, 0, 1.1, 0, 0x7a5231, 0.03);
        break;
      case 'tree': {
        const t = new THREE.Mesh(own(new THREE.CylinderGeometry(0.28, 0.4, 1.8, 8)), mat(0x6b4423)); t.position.y = 0.9; g.add(t);
        sph(g, 1.2, 0, 2.3, 0, GREENS[v]); sph(g, 0.9, 0.4, 3.2, 0.2, GREENS[(v + 1) % 4]); sph(g, 0.8, -0.4, 3.7, -0.2, GREENS[(v + 2) % 4]);
        break;
      }
      case 'rock': { const r = new THREE.Mesh(own(new THREE.DodecahedronGeometry(w / 2, 0)), mat([0x8a8a8f, 0x77777c, 0x9a958a, 0x6f7480][v], { roughness: 1 })); r.position.y = w * 0.3; r.scale.set(1, 0.8, d / w); g.add(r); break; }
      case 'bench': {
        const lw = w > d ? w : d, ld = w > d ? d : w; // el banco se arma a lo largo y se gira abajo
        const b = new THREE.Group();
        rb(b, lw, 0.14, ld * 0.75, 0, 0.7, 0, 0xa8693a, 0.04); rb(b, lw, 0.6, 0.12, 0, 1.1, -ld * 0.35, 0xa8693a, 0.04);
        for (const sx of [-1, 1]) rb(b, 0.14, 0.7, ld * 0.7, sx * (lw / 2 - 0.2), 0.35, 0, 0x3a3a40, 0.03);
        if (w <= d) b.rotation.y = Math.PI / 2;
        g.add(b);
        break;
      }
      case 'tent': {
        const c = new THREE.Mesh(own(new THREE.ConeGeometry(w * 0.78, 2.3, 4, 1)), mat([0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x8a5ad6][v], { roughness: 0.9 })); c.position.y = 1.15; c.rotation.y = Math.PI / 4; g.add(c);
        const door = new THREE.Mesh(own(new THREE.PlaneGeometry(0.9, 1.2)), mat(0x1a1420)); door.position.set(0, 0.6, w * 0.55 - 0.1); g.add(door);
        break;
      }
      case 'house': {
        const wc = [0xf2e6c9, 0xe8b4a0, 0xb9d3e8, 0xe9d27a][v];
        rb(g, w, 2.0, d, 0, 1.0, 0, wc, 0.06);
        const roof = new THREE.Mesh(own(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.5, 4)), mat([0xb5483a, 0x6b4a8a, 0x3f6f8f, 0x8a5a33][v], { roughness: 0.9 })); roof.position.y = 2.75; roof.rotation.y = Math.PI / 4; roof.scale.set(w >= d ? 1 : d / w * 0.9, 1, w >= d ? d / w * 0.9 : 1); g.add(roof);
        rb(g, 0.5, 1.0, 0.5, w * 0.25, 3.0, -d * 0.1, 0x8a5a4a, 0.04);
        rb(g, 0.8, 1.3, 0.08, 0, 0.65, d / 2 + 0.02, 0x5a3a1e, 0.03);
        for (const sx of [-1, 1]) rb(g, 0.7, 0.6, 0.08, sx * w * 0.3, 1.2, d / 2 + 0.02, 0x3c5a7a, 0.03);
        break;
      }
      case 'barn':
        rb(g, w, 2.6, d, 0, 1.3, 0, 0xb83a32, 0.06);
        { const roof = new THREE.Mesh(own(new THREE.ConeGeometry(w * 0.8, 1.9, 4)), mat(0x4a3a36, { roughness: 0.9 })); roof.position.y = 3.5; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w * 0.95); g.add(roof); }
        rb(g, 2.2, 2.0, 0.1, 0, 1.0, d / 2 + 0.03, 0xf2efe6, 0.03);
        for (const sg of [-1, 1]) { const x = new THREE.Mesh(own(new THREE.BoxGeometry(0.12, 2.5, 0.06)), mat(0xb83a32)); x.position.set(0, 1.0, d / 2 + 0.1); x.rotation.z = sg * 0.7; g.add(x); }
        break;
      case 'silo': {
        const c = new THREE.Mesh(own(new THREE.CylinderGeometry(w / 2, w / 2, 4.2, 16)), mat(0xa9b4bd, { metalness: 0.2, roughness: 0.6 })); c.position.y = 2.1; g.add(c);
        const dome = new THREE.Mesh(own(new THREE.SphereGeometry(w / 2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0x8a96a0)); dome.position.y = 4.2; g.add(dome);
        break;
      }
      case 'haystack': {
        const c = new THREE.Mesh(own(new THREE.CylinderGeometry(w / 2, w / 2, 1.2, 14)), mat(0xd9b64a, { roughness: 1 })); c.position.y = 0.6; g.add(c);
        sph(g, w / 2, 0, 1.2, 0, 0xe3c35a, 0.7);
        break;
      }
      case 'fence': {
        const len = Math.max(w, d), b = new THREE.Group();
        for (let i = 0; i <= Math.round(len / 1.2); i++) rb(b, 0.18, 1.1, 0.18, -len / 2 + i * (len / Math.round(len / 1.2)), 0.55, 0, 0x8a5a33, 0.03);
        for (const y of [0.45, 0.85]) rb(b, len, 0.12, 0.1, 0, y, 0, 0xa8713f, 0.02);
        if (d > w) b.rotation.y = Math.PI / 2;
        g.add(b);
        break;
      }
      case 'well': {
        const c = new THREE.Mesh(own(new THREE.CylinderGeometry(0.85, 0.9, 0.9, 14)), mat(0x9a948a)); c.position.y = 0.45; g.add(c);
        const wt = new THREE.Mesh(own(new THREE.CylinderGeometry(0.65, 0.65, 0.05, 14)), mat(0x1a2a3a)); wt.position.y = 0.88; g.add(wt);
        for (const sx of [-1, 1]) rb(g, 0.12, 1.8, 0.12, sx * 0.75, 1.4, 0, 0x6b4423, 0.02);
        const r = new THREE.Mesh(own(new THREE.ConeGeometry(1.2, 0.7, 4)), mat(0xb5483a)); r.position.y = 2.5; r.rotation.y = Math.PI / 4; g.add(r);
        break;
      }
      case 'tractor': {
        rb(g, 2.2, 0.9, 1.2, 0.3, 1.0, 0, 0xc0392b, 0.1); rb(g, 0.9, 0.9, 1.0, -0.6, 1.8, 0, 0x2a6f9a, 0.08);
        for (const [x, r, z] of [[-0.9, 0.6, 0.95], [-0.9, 0.6, -0.95], [1.0, 0.4, 0.8], [1.0, 0.4, -0.8]]) {
          const wh = new THREE.Mesh(own(new THREE.CylinderGeometry(r, r, 0.35, 14)), mat(0x1c1c20)); wh.rotation.x = Math.PI / 2; wh.position.set(x, r, z); g.add(wh);
        }
        break;
      }
      case 'doghouse': {
        rb(g, 1.6, 1.2, 1.6, 0, 0.6, 0, 0xc9965a, 0.05);
        const r = new THREE.Mesh(own(new THREE.ConeGeometry(1.35, 0.9, 4)), mat(0xb5483a)); r.position.y = 1.65; r.rotation.y = Math.PI / 4; g.add(r);
        const door = new THREE.Mesh(own(new THREE.CircleGeometry(0.4, 14)), mat(0x1a1420)); door.position.set(0, 0.5, 0.81); g.add(door);
        break;
      }
      case 'fountain': {
        const p = new THREE.Mesh(own(new THREE.CylinderGeometry(w / 2, w / 2, 0.6, 20)), mat(0xaaa59a)); p.position.y = 0.3; g.add(p);
        const wt = new THREE.Mesh(own(new THREE.CylinderGeometry(w / 2 - 0.25, w / 2 - 0.25, 0.1, 20)), mat(0x4aa3d6, { roughness: 0.2, metalness: 0.2 })); wt.position.y = 0.58; g.add(wt);
        const c = new THREE.Mesh(own(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 10)), mat(0xc9c3b8)); c.position.y = 1.2; g.add(c);
        sph(g, 0.4, 0, 2.1, 0, 0xc9c3b8);
        break;
      }
    }
    if (o.turn && o.kind !== 'bench') { /* hedge/wall ya traen w y d finales */ }
    g.position.set(o.x, 0, o.z);
    return g;
  }
  for (const o of garden.obstacles) scene.add(build(o));
  // pared del jardín
  {
    const g = new THREE.Group();
    const hx = SIZE.w / 2, hz = SIZE.h / 2;
    rb(g, SIZE.w + 1, 2.4, 1, 0, 1.2, -hz - 0.5, 0x2a6f4a, 0.3); rb(g, SIZE.w + 1, 2.4, 1, 0, 1.2, hz + 0.5, 0x2a6f4a, 0.3);
    rb(g, 1, 2.4, SIZE.h, -hx - 0.5, 1.2, 0, 0x2a6f4a, 0.3); rb(g, 1, 2.4, SIZE.h, hx + 0.5, 1.2, 0, 0x2a6f4a, 0.3);
    scene.add(g);
  }
  // pasto suelto y florcitas
  {
    const N = 320;
    const tuft = new THREE.InstancedMesh(own(new THREE.ConeGeometry(0.1, 0.55, 5)), mat(0xffffff, { roughness: 1 }), N);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const x = (rng() - 0.5) * (SIZE.w - 1), z = (rng() - 0.5) * (SIZE.h - 1);
      const flower = i % 7 === 0;
      m.compose(new THREE.Vector3(x, flower ? 0.3 : 0.25, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6, (rng() - 0.5) * 0.3)), new THREE.Vector3(1, flower ? 0.6 : 0.6 + rng() * 0.8, 1));
      tuft.setMatrixAt(i, m);
      tuft.setColorAt(i, c.set(flower ? [0xff6f9c, 0xffe066, 0xffffff][i % 3] : [0x4aa052, 0x58b05e][i % 2]));
    }
    scene.add(tuft);
  }

  // ---------- doggy y los gatos ----------
  const fit = (root, length) => {
    root.scale.setScalar(1);
    root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    return length / Math.max(size.x, size.z, 0.01);
  };
  const dog = createDachshund(store.equipped(), store.dog());
  const dogHolder = new THREE.Group();
  dogHolder.add(dog.root);
  dog.root.scale.setScalar(fit(dog.root, 3.4));
  scene.add(dogHolder);
  const followers = [], trail = [], TRAIL_STEP = 0.3;
  const catViews = garden.cats.map((c, i) => {
    const cat = createCat(CAT_COLORS[i]);
    const holder = new THREE.Group();
    holder.add(cat.root);
    cat.root.scale.setScalar(fit(cat.root, 1.5));
    holder.position.set(c.x, 0, c.z);
    holder.rotation.y = c.yaw;
    scene.add(holder);
    const glow = new THREE.PointLight(0xffd68a, 0, 5, 2); // se enciende al encontrarlo, para no perderlo de vista
    glow.position.set(c.x, 2.0, c.z);
    scene.add(glow);
    return { c, cat, holder, glow, hop: 0 };
  });

  // confeti / estrellitas
  const MAXP = 400;
  const pMat = own(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  const pMesh = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(0.3, 0.2)), pMat, MAXP);
  pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pMesh.frustumCulled = false;
  scene.add(pMesh);
  const parts = [];
  const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tS = new THREE.Vector3(), tP = new THREE.Vector3(), tC = new THREE.Color();
  function burst(x, y, z, n, colors, power = 4, life = 3) {
    for (let i = 0; i < n && parts.length < MAXP; i++) {
      const a = Math.random() * Math.PI * 2, sp = (0.3 + Math.random()) * power;
      parts.push({ x, y, z, vx: Math.cos(a) * sp, vy: 3 + Math.random() * power, vz: Math.sin(a) * sp, r: Math.random() * 6, life, c: colors[(Math.random() * colors.length) | 0] });
    }
  }
  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy -= 9 * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.r += dt * 8;
    }
    parts.forEach((p, i) => {
      tE.set(p.r, p.r * 0.5, 0); tQ.setFromEuler(tE);
      tM.compose(tP.set(p.x, p.y, p.z), tQ, tS.setScalar(Math.min(1, p.life)));
      pMesh.setMatrixAt(i, tM);
      pMesh.setColorAt(i, tC.set(p.c));
    });
    pMesh.count = parts.length;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0/5</span><small>gatos encontrados</small></div>
      <div class="hud-stats">
        <span data-time>⏱ 0:00</span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div class="dpad"><button data-k="up">▲</button><button data-k="left">◀</button><button data-k="down">▼</button><button data-k="right">▶</button></div>
      <div></div>
    </div>
    <div class="hud-hint">Flechas o WASD para moverte · acercate a un gato escondido para encontrarlo · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let state = 'ready'; // ready | count | play | done
  let t = 0, elapsed = 0, countT = 0, goT = 0, doneTimer = 0, raf = 0, exiting = false, newRecord = false, pingT = 0, toast = '', toastT = 0;
  let best = loadBest(BEST_KEY);
  const pos = { x: START.x, z: START.z };
  const vel = { x: 0, z: 0 };
  let yaw = Math.PI / 2; // mirando "a la pared" mientras cuenta
  const keys = new Set();
  const touch = new Set();
  const cam = { x: pos.x, z: pos.z };

  const MOVE = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] };
  const ALLMOVE = Object.values(MOVE).flat();
  function leave() { if (exiting) return; exiting = true; exit(); }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if ([...ALLMOVE, 'Space', 'Enter'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (state === 'ready' && [...ALLMOVE, 'Space', 'Enter'].includes(e.code)) begin();
  }
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  hud.querySelectorAll('.touch button').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); touch.add(k); if (state === 'ready') begin(); });
    const up = () => touch.delete(k);
    btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
  });
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }
  $('[data-mute]').addEventListener('click', toggleMute);
  renderer.domElement.addEventListener('pointerdown', () => { if (state === 'ready') begin(); });

  function begin() { audio.unlock(); audio.startMusic(); state = 'count'; countT = 0; }

  function finish() {
    state = 'done';
    doneTimer = END_DELAY;
    newRecord = best === 0 || elapsed < best;
    if (newRecord) { best = Math.round(elapsed * 10) / 10; saveBest(BEST_KEY, best); }
    store.addCoins(10);
    audio.play('win');
    if (newRecord) audio.play('record');
    for (let i = 0; i < 4; i++) setTimeout(() => burst(pos.x + (Math.random() - 0.5) * 8, 5, pos.z + (Math.random() - 0.5) * 6, 50, [0xff0068, 0xffd23f, 0x4dd0ff, 0x7bd88f, 0xffffff], 4, 3), i * 300);
  }

  function simulate(dt) {
    t += dt;
    toastT = Math.max(0, toastT - dt);
    if (state === 'count') {
      const prev = Math.floor(countT);
      countT += dt;
      if (Math.floor(countT) !== prev && countT < CFG.count) audio.play('click');
      if (countT >= CFG.count) { state = 'play'; goT = 2.2; audio.play('gatito'); }
    }
    if (state === 'play') elapsed += dt;
    goT = Math.max(0, goT - dt);
    if (state === 'done') {
      doneTimer -= dt;
      if (doneTimer <= 0.7) curtain.close();
      if (doneTimer <= 0) leave();
    }
    let ix = 0, iz = 0;
    if (state === 'play') {
      const h = (n) => n.some((k) => keys.has(k));
      if (h(MOVE.left) || touch.has('left')) ix -= 1;
      if (h(MOVE.right) || touch.has('right')) ix += 1;
      if (h(MOVE.up) || touch.has('up')) iz -= 1;
      if (h(MOVE.down) || touch.has('down')) iz += 1;
    }
    const len = Math.hypot(ix, iz) || 1;
    const k = 1 - Math.exp(-dt * 14);
    vel.x += ((ix / len) * SPEED - vel.x) * k;
    vel.z += ((iz / len) * SPEED - vel.z) * k;
    [pos.x, pos.z] = moveDog(garden.obstacles, pos.x, pos.z, pos.x + vel.x * dt, pos.z + vel.z * dt, yaw);
    const sp = Math.hypot(vel.x, vel.z);
    if (sp > 0.6) {
      let d = Math.atan2(-vel.z, vel.x) - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw = turnDog(garden.obstacles, pos.x, pos.z, yaw, yaw + d * (1 - Math.exp(-dt * 16)));
    }
    if (state === 'done') yaw += dt * 6;

    // rastro del perro: los gatos encontrados lo siguen por el mismo camino
    {
      const lt = trail[trail.length - 1];
      if (!lt || Math.hypot(pos.x - lt.x, pos.z - lt.z) > TRAIL_STEP) trail.push({ x: pos.x, z: pos.z });
      if (trail.length > 400) trail.splice(0, trail.length - 400);
    }
    followers.forEach((v, k) => {
      const back = Math.round(((k + 1) * 2.0) / TRAIL_STEP);
      const tp = trail[Math.max(0, trail.length - 1 - back)];
      const dx = tp.x - v.px, dz = tp.z - v.pz, d = Math.hypot(dx, dz);
      v.speed = 0;
      if (d > 0.15) {
        const step = Math.min(d, Math.min(14, 3 + d * 3) * dt);
        v.px += (dx / d) * step; v.pz += (dz / d) * step;
        v.speed = step / Math.max(dt, 1e-4);
        let a = Math.atan2(-dz, dx) - v.yaw;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        v.yaw += a * (1 - Math.exp(-dt * 12));
      }
    });

    if (state === 'play') {
      for (const c of look(garden, pos.x, pos.z)) {
        const v = catViews[c.id];
        v.hop = 1.2;
        v.glow.intensity = 18;
        v.px = c.x; v.pz = c.z; v.yaw = c.yaw;
        followers.push(v);
        audio.play('meow');
        audio.play('coin');
        burst(c.x, 1.4, c.z, 40, [0xffd23f, 0xff6f9c, 0x4dd0ff, 0xffffff], 4, 2.2);
        toast = garden.found === garden.total ? '' : `¡Encontraste a un gato! Faltan ${garden.total - garden.found}`;
        toastT = 2;
        if (isDone(garden)) finish();
      }
      // un maullido que se hace más seguido cuanto más cerca hay un gato escondido
      const n = nearestCat(garden, pos.x, pos.z);
      pingT -= dt;
      if (n && pingT <= 0) {
        const d = Math.hypot(n.x - pos.x, n.z - pos.z);
        if (d < 5) audio.play('hover');
        pingT = Math.max(0.6, Math.min(2.5, d * 0.3));
      }
    }
  }

  function render(dt) {
    simulate(dt);
    const sp = Math.hypot(vel.x, vel.z);
    dogHolder.position.set(pos.x, state === 'done' ? Math.abs(Math.sin(t * 7)) * 0.7 : 0, pos.z);
    dogHolder.rotation.y = yaw;
    dog.update(dt, { dir: 1, speed: sp, grounded: true, vy: 0, time: t });
    lamp.position.set(pos.x, 3.4, pos.z);
    const lampTarget = state === 'ready' ? 70 : state === 'count' ? 22 : 110; // con los ojos cerrados casi no ve
    lamp.intensity += (lampTarget - lamp.intensity) * (1 - Math.exp(-dt * 6));
    for (const v of catViews) {
      v.hop = Math.max(0, v.hop - dt);
      if (v.c.found) {
        v.holder.position.set(v.px, state === 'done' ? Math.abs(Math.sin(t * 6 + v.px)) * 0.35 : Math.abs(Math.sin(t * 6)) * 0.35 * Math.min(1, v.hop), v.pz);
        v.holder.rotation.y = v.yaw;
        v.glow.position.set(v.px, 2.0, v.pz);
        v.glow.intensity += (6 - v.glow.intensity) * (1 - Math.exp(-dt * 2)); // luz tenue que los acompaña
        v.cat.update(dt, t, Math.min(8, v.speed || 0));
      } else v.cat.update(0, t, 0);
    }
    updateParticles(dt);
    const kx = 1 - Math.exp(-dt * 5);
    cam.x += (pos.x - cam.x) * kx;
    cam.z += (pos.z - cam.z) * kx;
    camera.position.set(cam.x, 11.5, cam.z + 6.5);
    camera.lookAt(cam.x, 0, cam.z - 0.2);
    renderer.render(scene, camera);
    updateHud();
  }

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 58 : 42;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let lastHud = '';
  function updateHud() {
    const num = Math.min(CFG.count, Math.floor(countT) + 1);
    const sig = `${state}|${garden.found}|${Math.floor(elapsed)}|${best}|${newRecord}|${num}|${goT > 0}|${toastT > 0}|${toast}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = `${garden.found}/${garden.total}`;
    $('[data-time]').textContent = `⏱ ${fmt(elapsed)}`;
    $('[data-best]').textContent = best ? `🏆 Mejor ${fmt(best)}` : '';
    let msg = '';
    if (state === 'ready') msg = `<h1>Escondidas</h1><p>Doggy cuenta hasta ${CFG.count} mientras ${garden.total} gatos se esconden en ${THEMES[garden.theme].name}, de noche.</p><p class="dim">Después hay que encontrarlos a todos: solo ves un poquito alrededor de doggy. El lugar (jardín, granja o pueblo) y el mapa cambian en cada partida.</p><p class="dim">Apretá una flecha para empezar</p>`;
    else if (state === 'count') msg = `<h1 style="font-size:min(30vw,170px);line-height:1">${num}</h1><p>¡Doggy cuenta con los ojos cerrados!</p>`;
    else if (state === 'play' && goT > 0) msg = `<h1>¡Listo o no, ahí voy!</h1>`;
    else if (state === 'play' && toastT > 0) msg = `<p>${toast}</p>`;
    else if (state === 'done') msg = `<h1>${newRecord && best ? '¡Nuevo mejor tiempo!' : '¡Los encontraste a todos!'}</h1><p>${garden.total} gatos · ${fmt(elapsed)}${best ? ` · mejor ${fmt(best)}` : ''}</p>`;
    $('[data-msg]').innerHTML = msg;
  }

  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    render(dt);
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__hide = { followers, trail, scene, camera, THREE, garden, pos, get state() { return state; }, begin, skipCount: () => { countT = CFG.count - 0.05; } };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      disposables.forEach((o) => o.dispose?.());
      pMesh.dispose();
      dog.dispose?.();
      disposeCats();
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
