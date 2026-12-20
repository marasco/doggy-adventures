import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createCat, disposeCats } from '../cat-rope/cats.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, addEnvironment, disposeEnvironment, createSun, canvasTexture } from '../../shared/quality.js';
import { LANE_W, CHUNK, CFG, KINDS, createRun, stepRun, inGap } from './parkour.js';

const STEP = 1 / 120;
const BEST_KEY = 'doggy-adventures:parkour:best';
const AHEAD = 130;
const BEHIND = 25;

export function start(container, { exit }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 1.0 });
  const scene = new THREE.Scene();
  const FOG = 0xf3d9c0;
  scene.background = new THREE.Color(FOG);
  scene.fog = new THREE.Fog(FOG, 45, 150);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 220);
  addEnvironment(renderer, scene, { intensity: 0.5 });
  scene.add(new THREE.HemisphereLight(0xfff0dd, 0x6a7a9a, 0.8));
  const sun = createSun({ color: 0xffe2bd, intensity: 2.2, offset: [-14, 22, 12], area: 46, far: 90, mapSize: 2048 });
  scene.add(sun, sun.target);
  const audio = createAudio('parkour');
  const disposables = [];
  const own = (x) => (disposables.push(x), x);
  const mat = (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }));

  // cielo de atardecer
  {
    const tex = own(canvasTexture(8, 256, (g) => {
      const grd = g.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0, '#6fb2ea'); grd.addColorStop(0.55, '#f6d6b0'); grd.addColorStop(1, '#f3d9c0');
      g.fillStyle = grd; g.fillRect(0, 0, 8, 256);
    }));
    scene.background = tex;
  }
  // el vacío de abajo (la calle, lejos)
  const street = new THREE.Mesh(own(new THREE.PlaneGeometry(400, 400)), own(new THREE.MeshBasicMaterial({ color: 0x0b0d14, fog: false })));
  street.rotation.x = -Math.PI / 2; street.position.y = -16;
  scene.add(street);

  // ---------- piso y edificios ----------
  const roofTex = own(canvasTexture(256, 256, (g) => {
    g.fillStyle = '#7d8590'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) { g.fillStyle = i % 2 ? '#8a929c' : '#6f7782'; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
    g.strokeStyle = '#5f6670'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
    g.fillStyle = '#f2efe6'; // rayas de carril discontinuas
    for (const x of [256 * 0.33, 256 * 0.67]) g.fillRect(x - 3, 40, 6, 70), g.fillRect(x - 3, 170, 6, 60);
  }));
  const slabGeo = own(new THREE.BoxGeometry(LANE_W * 3 + 1.2, 0.8, CHUNK));
  const slabMat = mat(0xffffff, { map: roofTex, roughness: 0.9 });
  const edgeGeo = own(new THREE.BoxGeometry(0.4, 0.35, CHUNK));
  const edgeMat = mat(0xd9d4c7);
  const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
  const BCOLS = [0xc9b8a0, 0xa7b4c4, 0xd6a58a, 0x9fb59b, 0xb9a4c4, 0xe0cfa0];
  const bGeo = own(new THREE.BoxGeometry(1, 1, 1));
  const windowTex = own(canvasTexture(64, 64, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#3a4a66';
    for (let y = 8; y < 60; y += 16) for (let x = 8; x < 60; x += 16) g.fillRect(x, y, 8, 10);
  }));
  const chunks = new Map(); // índice → grupo
  const lipTex = own(canvasTexture(128, 32, (g) => {
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#2b2b30';
    for (let x = -32; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0); g.fill(); }
  }));
  const lipGeo = own(new THREE.PlaneGeometry(LANE_W * 3 + 1.2, 0.5));
  const lipMat = own(new THREE.MeshBasicMaterial({ map: lipTex }));
  const lampPole = own(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 8));
  const lampArm = own(new THREE.BoxGeometry(0.9, 0.08, 0.08));
  const lampBulb = own(new THREE.SphereGeometry(0.16, 8, 6));
  const lampMat = mat(0x3a3f4a, { roughness: 0.5, metalness: 0.4 });
  const lampGlow = own(new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
  const isGapChunk = (i) => inGap({ gaps: runView.gaps }, (i + 0.5) * CHUNK);
  function makeChunk(i) {
    const g = new THREE.Group();
    const c = (i + 0.5) * CHUNK;
    const gap = isGapChunk(i);
    g.userData.gap = gap;
    if (!gap) {
      // franja amarilla y negra en el borde de un hueco, para que se vea de lejos
      for (const [dir, nb] of [[1, i + 1], [-1, i - 1]]) {
        if (!isGapChunk(nb)) continue;
        const lip = new THREE.Mesh(lipGeo, lipMat);
        lip.rotation.x = -Math.PI / 2;
        lip.position.set(0, 0.02, -(c + dir * (CHUNK / 2 - 0.3)));
        g.add(lip);
      }
    }
    if (!gap) {
      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.position.set(0, -0.4, -c);
      slab.receiveShadow = true;
      g.add(slab);
      for (const sx of [-1, 1]) {
        const e = new THREE.Mesh(edgeGeo, edgeMat);
        e.position.set(sx * (LANE_W * 1.5 + 0.8), 0.17, -c);
        e.castShadow = true; e.receiveShadow = true;
        g.add(e);
      }
    }
    // faroles a los costados del camino
    if (i % 2 === 0) for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(lampPole, lampMat); pole.position.set(sx * (LANE_W * 1.5 + 1.0), 1.7, -c); pole.castShadow = true; g.add(pole);
      const arm = new THREE.Mesh(lampArm, lampMat); arm.position.set(sx * (LANE_W * 1.5 + 0.55), 3.35, -c); g.add(arm);
      const bulb = new THREE.Mesh(lampBulb, lampGlow); bulb.position.set(sx * (LANE_W * 1.5 + 0.2), 3.3, -c); g.add(bulb);
    }
    // edificios a los costados (siempre, también al lado de los huecos)
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const r1 = hash(i * 7 + k * 3 + (sx > 0 ? 100 : 0)), r2 = hash(i * 13 + k + (sx > 0 ? 55 : 5)), r3 = hash(i * 31 + k * 9 + sx);
        const w = 4 + r1 * 5, d = CHUNK * 0.85, h = 3 + r2 * 11 + (k ? 6 : 0);
        const x = sx * (LANE_W * 1.5 + 6 + k * 9 + r3 * 3 + w / 2);
        const m = new THREE.Mesh(bGeo, mat(BCOLS[(r1 * 6) | 0], { map: windowTex }));
        const top = h - 4 - r3 * 2, hh = top + 20; // llegan hasta abajo del todo: no se ve el vacío a los costados
        m.scale.set(w, hh, d);
        m.material.map = windowTex.clone(); m.material.map.repeat.set(w / 4, hh / 4); m.material.map.wrapS = m.material.map.wrapT = THREE.RepeatWrapping; m.material.map.needsUpdate = true;
        disposables.push(m.material.map);
        m.position.set(x, (top - 20) / 2, -c);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
      }
    }
    scene.add(g);
    return g;
  }

  // ---------- obstáculos y huesos ----------
  const stripeTex = (a, b) => own(canvasTexture(128, 32, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 128, 32); g.fillStyle = b;
    for (let x = -32; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0); g.fill(); }
  }));
  const hurdleTex = stripeTex('#f2efe6', '#e04a3a');
  const barTex = stripeTex('#f2c230', '#2b2b30');
  const rbm = (g, w, h, d, x, y, z, color, r = 0.08, extra) => {
    const m = new THREE.Mesh(own(new RoundedBoxGeometry(w, h, d, 3, r)), typeof color === 'object' ? color : mat(color, extra));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  const hurdleMat = mat(0xffffff, { map: hurdleTex });
  const barMat = mat(0xffffff, { map: barTex });
  const CAR_COLS = [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a, 0x8a5ad6];
  const CONT_COLS = [0xc0392b, 0x2a6f9a, 0x3a8a5a, 0xd08a2a];
  function buildObstacle(o) {
    const g = new THREE.Group();
    const k = KINDS[o.kind];
    switch (o.kind) {
      case 'hurdle':
        rbm(g, 2.3, 0.4, 0.4, 0, 0.7, 0, hurdleMat, 0.05);
        for (const sx of [-1, 1]) rbm(g, 0.16, 0.9, 0.16, sx * 1.0, 0.45, 0, 0x555a66, 0.03);
        break;
      case 'crate':
        rbm(g, 2.2, 1.5, 1.2, 0, 0.75, 0, 0xb98550, 0.06);
        for (const y of [0.25, 1.25]) rbm(g, 2.26, 0.14, 1.26, 0, y, 0, 0x7a5231, 0.03);
        for (const sx of [-1, 1]) rbm(g, 0.14, 1.52, 1.26, sx * 0.95, 0.75, 0, 0x7a5231, 0.03);
        break;
      case 'bar':
        for (const sx of [-1, 1]) rbm(g, 0.2, 2.7, 0.3, sx * 1.15, 1.35, 0, 0x555a66, 0.04);
        rbm(g, 2.4, 0.55, 0.4, 0, 1.15, 0, barMat, 0.05);
        break;
      case 'wall':
        rbm(g, 2.3, 3.4, 1.4, 0, 1.7, 0, CONT_COLS[o.id % 4], 0.06);
        for (let i = -4; i <= 4; i++) rbm(g, 0.08, 3.3, 1.46, i * 0.26, 1.7, 0, 0x000000, 0.01, { transparent: true, opacity: 0.18 });
        break;
      case 'car': {
        const c = CAR_COLS[o.id % 5];
        rbm(g, 2.0, 0.75, 3.6, 0, 0.65, 0, c, 0.2);
        rbm(g, 1.7, 0.6, 1.8, 0, 1.3, 0.2, c, 0.18);
        rbm(g, 1.72, 0.4, 1.6, 0, 1.33, 0.2, 0x1d2a3a, 0.1);
        for (const sx of [-1, 1]) for (const sz of [-1.1, 1.1]) { const w = new THREE.Mesh(own(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14)), mat(0x1c1c20)); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.0, 0.4, sz); w.castShadow = true; g.add(w); }
        for (const sx of [-1, 1]) { const l = new THREE.Mesh(own(new THREE.PlaneGeometry(0.4, 0.2)), mat(0xfff2b0, { emissive: 0xfff2b0, emissiveIntensity: 1 })); l.position.set(sx * 0.6, 0.75, 1.81); g.add(l); }
        break;
      }
    }
    const holder = new THREE.Group();
    holder.add(g);
    g.position.z = -k.len / 2; // el origen del obstáculo es su borde cercano
    return holder;
  }
  const boneMat = mat(0xfff4dc, { roughness: 0.5 });
  const boneShaft = own(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 8));
  const boneKnob = own(new THREE.SphereGeometry(0.15, 8, 6));
  function buildBone() {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(boneShaft, boneMat); shaft.rotation.z = Math.PI / 2; g.add(shaft);
    for (const sx of [-1, 1]) for (const sz of [-0.09, 0.09]) { const k = new THREE.Mesh(boneKnob, boneMat); k.position.set(sx * 0.3, 0, sz); g.add(k); }
    g.scale.setScalar(1.5);
    return g;
  }
  const obsViews = new Map();
  const boneViews = new Map();
  const itemViews = new Map();
  const goldMat = mat(0xffc93c, { roughness: 0.25, metalness: 0.7, emissive: 0xaa7a10, emissiveIntensity: 0.5 });
  const magnetMat = mat(0xe03a3a, { roughness: 0.4, metalness: 0.4 });
  const shieldMat = mat(0x4fb4ff, { roughness: 0.2, emissive: 0x2a7fd0, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 });
  const glowRing = own(new THREE.TorusGeometry(0.62, 0.05, 8, 24));
  function buildItem(kind) {
    const g = new THREE.Group();
    if (kind === 'golden') {
      const shaft = new THREE.Mesh(boneShaft, goldMat); shaft.rotation.z = Math.PI / 2; g.add(shaft);
      for (const sx of [-1, 1]) for (const sz of [-0.09, 0.09]) { const k = new THREE.Mesh(boneKnob, goldMat); k.position.set(sx * 0.3, 0, sz); g.add(k); }
      g.scale.setScalar(2.1);
    } else if (kind === 'magnet') {
      const arc = new THREE.Mesh(own(new THREE.TorusGeometry(0.34, 0.12, 10, 18, Math.PI)), magnetMat); g.add(arc);
      for (const sx of [-1, 1]) { const tip = new THREE.Mesh(own(new THREE.BoxGeometry(0.24, 0.3, 0.24)), mat(0xf2f2f2)); tip.position.set(sx * 0.34, -0.12, 0); g.add(tip); }
      g.scale.setScalar(1.3);
    } else {
      const sh = new THREE.Mesh(own(new THREE.SphereGeometry(0.5, 16, 12)), shieldMat); g.add(sh);
      g.scale.setScalar(1.1);
    }
    const ring = new THREE.Mesh(glowRing, own(new THREE.MeshBasicMaterial({ color: kind === 'golden' ? 0xffd34a : kind === 'magnet' ? 0xff6a6a : 0x8fd0ff, transparent: true, opacity: 0.6 })));
    ring.rotation.x = Math.PI / 2; ring.scale.setScalar(1 / g.scale.x); g.add(ring);
    return g;
  }
  // burbuja del escudo alrededor de doggy
  const bubble = new THREE.Mesh(own(new THREE.SphereGeometry(1.6, 20, 14)), own(new THREE.MeshBasicMaterial({ color: 0x6fc4ff, transparent: true, opacity: 0.22, depthWrite: false })));
  bubble.visible = false; scene.add(bubble);

  // ---------- doggy ----------
  const dachshund = createDachshund(store.equipped(), store.dog());
  dachshund.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const dogHolder = new THREE.Group();
  dogHolder.add(dachshund.root);
  {
    dachshund.root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(dachshund.root).getSize(new THREE.Vector3());
    dachshund.root.scale.setScalar(3.3 / Math.max(size.x, size.z, 0.01));
  }
  dogHolder.rotation.y = Math.PI / 2; // de frente al camino (-z)
  scene.add(dogHolder);

  // ---------- el gato policía ----------
  const cop = createCat(1, { fat: true });
  const copHolder = new THREE.Group();
  copHolder.add(cop.root);
  {
    cop.root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(cop.root).getSize(new THREE.Vector3());
    cop.root.scale.setScalar(1.9 / Math.max(size.x, size.z, 0.01));
  }
  copHolder.rotation.y = Math.PI / 2;
  scene.add(copHolder);
  const siren = { red: null, blue: null, light: null };
  {
    const hat = new THREE.Group();
    const navy = mat(0x1c2a52, { roughness: 0.6 });
    const cap = new THREE.Mesh(own(new THREE.CylinderGeometry(0.42, 0.46, 0.26, 18)), navy); cap.position.y = 0.13; hat.add(cap);
    const top = new THREE.Mesh(own(new THREE.CylinderGeometry(0.34, 0.42, 0.14, 18)), navy); top.position.y = 0.32; hat.add(top);
    const visor = new THREE.Mesh(own(new THREE.BoxGeometry(0.34, 0.05, 0.5)), mat(0x0e1630)); visor.position.set(0.4, 0.04, 0); hat.add(visor);
    const badge = new THREE.Mesh(own(new THREE.SphereGeometry(0.09, 10, 8)), mat(0xf2c230, { metalness: 0.6, roughness: 0.3 })); badge.position.set(0.44, 0.17, 0); hat.add(badge);
    const base = new THREE.Mesh(own(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 12)), mat(0x333344)); base.position.y = 0.44; hat.add(base);
    for (const [k, x, c] of [['red', -0.07, 0xff2a2a], ['blue', 0.07, 0x2a6bff]]) {
      const m = new THREE.Mesh(own(new THREE.SphereGeometry(0.1, 10, 8)), own(new THREE.MeshBasicMaterial({ color: c })));
      m.position.set(0, 0.54, x * 1.6); hat.add(m); siren[k] = m;
    }
    siren.light = new THREE.PointLight(0xff2a2a, 25, 14, 2); siren.light.position.set(0, 0.8, 0); hat.add(siren.light);
    hat.position.set(1.0, 1.9, 0); // sobre la cabeza del gato gordo (en el espacio del modelo)
    cop.root.add(hat);
  }

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0</span><small>metros</small></div>
      <div class="hud-stats">
        <span data-bones></span><span data-coins></span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="danger"><span>👮 Gato policía</span><i><b data-danger></b></i></div>
    <div class="hud-center" data-msg></div>
    <div data-pk-status style="position:absolute;left:50%;top:64px;transform:translateX(-50%);display:flex;gap:8px;font-weight:700;font-size:14px;pointer-events:none;text-shadow:0 1px 3px #000"></div>
    <div data-pk-toast style="position:absolute;left:50%;top:34%;transform:translateX(-50%);font-weight:800;font-size:26px;color:#ffd34a;text-shadow:0 2px 6px #000;pointer-events:none;opacity:0;transition:opacity .25s"></div>
    <div class="hud-hint">← → carriles · ↑ / ESPACIO saltar · ↓ agacharse · en el celular, deslizá el dedo · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let run = createRun();
  let runView = run; // el piso mira los huecos de la carrera actual
  let t = 0, acc = 0, raf = 0, deadTimer = 0, stepTimer = 0, exiting = false, newRecord = false;
  let state = 'ready'; // ready | playing | dead
  let best = loadBest(BEST_KEY);
  const input = {};
  const cam = { x: 0, y: 5.4 };
  const tumble = { spin: 0 };
  let warned = false;
  const trail = []; // por dónde pasó doggy (distancia, carril, altura): el gato policía sigue ese mismo camino

  function commitRecord() {
    if (run.score > best) { best = run.score; saveBest(BEST_KEY, best); return true; }
    return false;
  }
  function clearViews() {
    for (const v of obsViews.values()) scene.remove(v);
    for (const v of boneViews.values()) scene.remove(v);
    for (const v of itemViews.values()) scene.remove(v);
    itemViews.clear();
    for (const v of chunks.values()) scene.remove(v);
    obsViews.clear(); boneViews.clear(); chunks.clear();
  }
  let toastT = 0;
  function toast(text) { const el = $('[data-pk-toast]'); el.textContent = text; el.style.opacity = '1'; toastT = 1.4; }
  function newRun() {
    curtain.open();
    commitRecord();
    clearViews();
    run = createRun();
    runView = run;
    tumble.spin = 0;
    trail.length = 0; flying.clear(); warned = false;
    newRecord = false;
    state = 'playing';
  }

  // ---------- entrada ----------
  const KEYS = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
    jump: ['ArrowUp', 'KeyW', 'Space'], slide: ['ArrowDown', 'KeyS'],
  };
  const ALL = Object.values(KEYS).flat();
  function press(action) {
    audio.unlock();
    if (state === 'ready') { state = 'playing'; audio.startMusic(); return; }
    if (state === 'dead') { if (deadTimer < 1.0) deadTimer = 0; return; }
    input[action] = true;
  }
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }
  function leave() { if (exiting) return; exiting = true; exit(); }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (ALL.includes(e.code) || e.code === 'Enter') e.preventDefault();
    if (e.repeat) return;
    for (const [a, codes] of Object.entries(KEYS)) if (codes.includes(e.code)) press(a);
    if (e.code === 'Enter') press('jump');
  }
  window.addEventListener('keydown', onKeyDown);
  $('[data-mute]').addEventListener('click', toggleMute);
  // deslizar el dedo: izquierda / derecha / arriba (saltar) / abajo (agacharse); un toque salta
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return press('jump');
    if (Math.abs(dx) > Math.abs(dy)) press(dx < 0 ? 'left' : 'right');
    else press(dy < 0 ? 'jump' : 'slide');
  });

  // ---------- simulación ----------
  function simStep() {
    t += STEP;
    if (state === 'dead') {
      deadTimer -= STEP;
      tumble.spin += STEP * 9;
      if (run.fell) run.y -= 9 * STEP * (1 + (-run.y) * 0.1);
      if (deadTimer <= 1.0) curtain.close();
      if (deadTimer <= 0) newRun();
      return;
    }
    if (state !== 'playing') return;
    const prevBones = run.bonesGot;
    const events = stepRun(run, input, STEP);
    for (const k of Object.keys(input)) delete input[k];
    for (const ev of events) {
      if (ev === 'jump') audio.play('jump');
      else if (ev === 'slide') audio.play('hover');
      else if (ev === 'land') audio.play('land');
      else if (ev === 'bone') { store.addCoins(1); audio.play('bone'); }
      else if (ev === 'multUp') { audio.play('point'); toast(`¡Racha x${run.mult}!`); }
      else if (ev === 'comboEnd') { /* la racha se apagó */ }
      else if (ev === 'item') {
        const k = run.lastItem.kind;
        if (k === 'golden') { store.addCoins(5); audio.play('golden'); toast('¡Hueso dorado!'); }
        else if (k === 'magnet') { audio.play('power'); toast('¡Imán de huesos!'); }
        else { audio.play('power'); toast('¡Escudo!'); }
      }
      else if (ev === 'shieldBreak') { audio.play('boom'); toast('¡El escudo te salvó!'); if (run.lastHit) launch(run.lastHit.id); }
      else if (ev === 'milestone') { audio.play('cheer'); toast(`¡${run.milestones * CFG.milestone} metros!`); }
      else if (ev === 'stumble') { audio.play('yelp'); if (run.lastHit) launch(run.lastHit.id); }
      else if (ev === 'crash' || ev === 'fell' || ev === 'caught') die(ev);
    }
    if (state === 'playing' && run.grounded && run.slide <= 0) {
      stepTimer -= STEP;
      if (stepTimer <= 0) { audio.play('step'); stepTimer = Math.max(0.09, 0.2 - run.speed * 0.004); }
    }
    if (run.gap < 5 && !warned) { warned = true; audio.play('gatito'); } else if (run.gap > 8) warned = false;
    void prevBones;
  }
  const flying = new Map(); // obstáculos que doggy se llevó por delante: salen volando
  function launch(id) {
    flying.set(id, { vx: (Math.random() - 0.5) * 8, vy: 8 + Math.random() * 3, vz: -(run.speed * 0.7), spin: (Math.random() - 0.5) * 14, t: 0 });
  }
  function die(kind) {
    state = 'dead';
    deadTimer = 1.8;
    newRecord = commitRecord();
    audio.play(kind === 'fell' ? 'fall' : 'yelp');
    if (kind === 'caught') audio.play('gatito');
    if (newRecord) audio.play('record');
  }

  // ---------- dibujo ----------
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 78 : 60;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let dtView = 0.016;
  function syncWorld() {
    const lo = Math.floor((run.s - BEHIND) / CHUNK), hi = Math.floor((run.s + AHEAD) / CHUNK);
    for (let i = lo; i <= hi; i++) if (!chunks.has(i)) chunks.set(i, makeChunk(i));
    for (const [i, g] of chunks) {
      // si el piso dibujado ya no coincide con los huecos de la carrera, se rehace
      if (i < lo || i > hi || g.userData.gap !== isGapChunk(i)) { scene.remove(g); chunks.delete(i); if (i >= lo && i <= hi) chunks.set(i, makeChunk(i)); }
    }
    const alive = new Set();
    for (const o of run.obstacles) {
      if (o.s > run.s + AHEAD) continue;
      alive.add(o.id);
      let v = obsViews.get(o.id);
      if (!v) { v = buildObstacle(o); scene.add(v); obsViews.set(o.id, v); }
      const f = flying.get(o.id);
      if (f) {
        f.t += dtView; f.vy -= 30 * dtView;
        v.userData.fx = (v.userData.fx || 0) + f.vx * dtView; v.userData.fy = (v.userData.fy || 0) + f.vy * dtView; v.userData.fz = (v.userData.fz || 0) + f.vz * dtView;
        v.position.set(o.lane * LANE_W + v.userData.fx, Math.max(0, v.userData.fy), -o.s + v.userData.fz);
        v.rotation.set(f.t * f.spin, f.t * f.spin * 0.6, f.t * f.spin * 0.8);
        v.visible = v.userData.fy > -6 && f.t < 1.6;
        continue;
      }
      v.position.set(o.lane * LANE_W, 0, -o.s);
    }
    for (const [id, v] of obsViews) if (!alive.has(id)) { scene.remove(v); obsViews.delete(id); }
    const aliveI = new Set();
    for (const it of run.items) {
      if (it.got || it.s > run.s + AHEAD) continue;
      aliveI.add(it.id);
      let v = itemViews.get(it.id);
      if (!v) { v = buildItem(it.kind); scene.add(v); itemViews.set(it.id, v); }
      v.position.set(it.lane * LANE_W, it.y + 0.2 + Math.sin(t * 3 + it.id) * 0.15, -it.s);
      v.rotation.y = t * 2.5;
    }
    for (const [id, v] of itemViews) if (!aliveI.has(id)) { scene.remove(v); itemViews.delete(id); }
    const aliveB = new Set();
    for (const b of run.bones) {
      if (b.got || b.s > run.s + AHEAD) continue;
      aliveB.add(b.id);
      let v = boneViews.get(b.id);
      if (!v) { v = buildBone(); scene.add(v); boneViews.set(b.id, v); }
      v.position.set(b.lane * LANE_W, b.y + Math.sin(t * 3 + b.id) * 0.08, -b.s);
      v.rotation.y = t * 2 + b.id;
    }
    for (const [id, v] of boneViews) if (!aliveB.has(id)) { scene.remove(v); boneViews.delete(id); }
  }

  function render(dt) {
    dtView = dt;
    syncWorld();
    const dead = state === 'dead';
    const crashed = dead && !run.fell;
    dogHolder.position.set(run.x, run.y, -run.s);
    dogHolder.visible = !(run.invuln > 0 && !dead && Math.floor(t * 20) % 2 === 0); // parpadea tras tropezar
    const sliding = run.slide > 0 && run.grounded && !dead;
    dogHolder.scale.set(1, sliding ? 0.55 : 1, 1);
    dogHolder.rotation.y = Math.PI / 2 + (dead ? tumble.spin * 0.6 : (run.x - run.lane * LANE_W) * -0.15);
    dogHolder.rotation.z = crashed ? tumble.spin * 0.5 : 0;
    dachshund.update(dt, {
      dir: 1,
      speed: state === 'playing' ? 9 + (run.speed - 14) * 0.2 : 0,
      grounded: dead ? false : run.grounded,
      vy: run.vy,
      time: t,
    });
    bubble.visible = run.shield && !dead;
    if (bubble.visible) { bubble.position.set(run.x, run.y + 1.0, -run.s); bubble.scale.setScalar(1 + Math.sin(t * 6) * 0.04); }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('[data-pk-toast]').style.opacity = '0'; }
    // gato policía: corre detrás de doggy, con la sirena prendida
    if (state === 'playing') { trail.push({ s: run.s, x: run.x, y: Math.max(0, run.y) }); while (trail.length > 2 && trail[1].s < run.s - 40) trail.shift(); }
    const cs = run.s - Math.max(0, run.gap);
    let cx = 0, cy = 0;
    for (let i = trail.length - 1; i > 0; i--) {
      if (trail[i - 1].s <= cs) { const a = trail[i - 1], b = trail[i], u = b.s > a.s ? Math.min(1, (cs - a.s) / (b.s - a.s)) : 1; cx = a.x + (b.x - a.x) * u; cy = a.y + (b.y - a.y) * u; break; }
      cx = trail[i - 1].x; cy = trail[i - 1].y;
    }
    copHolder.position.set(cx, cy + Math.abs(Math.sin(t * 12)) * 0.12, -cs);
    cop.update(dead && !run.caught ? 0 : dt, t, 14);
    const flash = Math.floor(t * 6) % 2 === 0;
    siren.red.visible = flash; siren.blue.visible = !flash;
    siren.light.color.set(flash ? 0xff2a2a : 0x2a6bff);
    // cámara detrás y arriba, mirando hacia adelante
    const kx = 1 - Math.exp(-dt * 6);
    cam.x += (run.x * 0.6 - cam.x) * kx;
    cam.y += ((5.4 + Math.max(0, run.y) * 0.35) - cam.y) * kx;
    camera.position.set(cam.x, cam.y, -run.s + 14);
    camera.lookAt(cam.x * 0.8, 1.0, -run.s - 14);
    followSun();
    renderer.render(scene, camera);
    updateHud();
  }
  function followSun() {
    sun.target.position.set(run.x, 0, -run.s - 8);
    sun.position.set(run.x - 14, 22, -run.s + 4);
    sun.target.updateMatrixWorld();
  }

  let lastHud = '', lastStatus = '';
  function updateHud() {
    const shownBest = Math.max(best, run.score);
    const danger = Math.max(0, Math.min(1, 1 - (run.gap - CFG.caughtGap) / (CFG.gap0 - CFG.caughtGap)));
    $('[data-danger]').style.width = `${Math.round(danger * 100)}%`;
    hud.classList.toggle('alert', state === 'playing' && run.gap < 5);
    const mg = Math.ceil(run.magnet);
    const stSig = `${state === 'playing'}|${run.mult}|${run.combo % CFG.comboStep}|${run.shield}|${mg}`;
    if (stSig !== lastStatus) {
      lastStatus = stSig;
      const chips = [];
      const chip = (c, a, b) => `<span style="background:${c};padding:3px 10px;border-radius:12px">${a}${b ?? ''}</span>`;
      if (state === 'playing') {
        if (run.mult > 1) chips.push(chip('#c2185b', '🔥 Racha x', run.mult));
        if (run.shield) chips.push(chip('#1e78c8', '🛡️ Escudo'));
        if (mg > 0) chips.push(chip('#b23030', '🧲 Imán ', `${mg}s`));
      }
      $('[data-pk-status]').innerHTML = chips.join('');
    }
    const sig = `${state}|${run.score}|${shownBest}|${run.bonesGot}|${newRecord}|${store.coins()}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = run.score;
    $('[data-bones]').textContent = `🦴 ${run.bonesGot}`;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Parkour</h1>
        <p>Corré por las azoteas sin parar.</p>
        <p class="dim">← → cambian de carril · ↑ salta vallas y huecos · ↓ te agacha bajo las barras · esquivá paredes y autos. Si tropezás con una valla o una barra, el gato policía que te persigue se acerca: si te alcanza, perdés. Cada hueso es una moneda.${best ? ` (récord: ${best})` : ''}</p>
        <p class="dim">Juntá huesos seguidos para subir la racha. El hueso dorado vale 5, el imán junta los huesos de alrededor y el escudo aguanta un choque.</p>
        <p class="dim">Apretá cualquier tecla (o tocá) para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : run.caught ? '¡Te atrapó el gato policía!' : run.fell ? '¡Te caíste!' : '¡Chocaste!'}</h1>
        <p>${run.score} metros · ${run.bonesGot} huesos · racha máxima x${run.bestMult} · récord ${best}</p>
        <p class="dim">Volvés al comienzo…</p>`;
    }
    $('[data-msg]').innerHTML = msg;
  }

  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    acc += dt;
    while (acc >= STEP) { simStep(); acc -= STEP; }
    render(dt);
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__parkour = { get run() { return run; }, get state() { return state; }, press };

  return {
    dispose() {
      commitRecord();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      audio.dispose();
      clearViews();
      disposables.forEach((o) => o.dispose?.());
      dachshund.dispose?.();
      disposeCats();
      disposeEnvironment(scene);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
