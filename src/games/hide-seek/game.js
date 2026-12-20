import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createCat, disposeCats } from '../cat-rope/cats.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, canvasTexture, makeNoise, bumpTexture } from '../../shared/quality.js';
import { SIZE, THEMES, START, CFG, generate, moveDog, turnDog, look, nearestCat, isDone, mulberry32, BONUS, collect, newScore, tickScore, starPoints, findPoints, timeBonus } from './hide.js';

const BEST_KEY = 'doggy-adventures:hide:best-time';
const SCORE_KEY = 'doggy-adventures:hide:best-score';
const SPEED = 6.6;
const END_DELAY = 3.4;
const CAT_COLORS = [0, 1, 2, 3, 4];
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function start(container, { exit }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 1.25, shadows: true });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02030a);
  scene.fog = new THREE.FogExp2(0x04060f, 0.021); // neblina nocturna: el fondo se hunde en el negro
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 120);
  const audio = createAudio('hide');
  const disposables = [];
  const own = (x) => (disposables.push(x), x);
  const mat = (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o }));

  // casi todo negro: solo ilumina una luz que va con doggy (visión corta)
  scene.add(new THREE.AmbientLight(0x5060a0, 0.07));
  scene.add(new THREE.HemisphereLight(0x3a4c8a, 0x0a1208, 0.12)); // un poco de luna
  const moon = new THREE.DirectionalLight(0x7f9bd8, 0.22);
  moon.position.set(-12, 22, 8);
  scene.add(moon);
  let lampBase = 40;
  const lamp = new THREE.PointLight(0xffe2b0, 110, CFG.sight * 1.8, 2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.camera.near = 0.3;
  scene.add(lamp);
  const leafBump = own(bumpTexture({ size: 128, scale: 10, octaves: 4, seed: 7, repeat: [2, 2] }));
  const barkBump = own(bumpTexture({ size: 128, scale: 5, octaves: 3, seed: 11, repeat: [1, 3] }));
  const stoneBump = own(bumpTexture({ size: 128, scale: 7, octaves: 5, seed: 21, repeat: [2, 2] }));

  // ---------- el jardín (siempre distinto) ----------
  const garden = generate((Math.random() * 2 ** 31) | 0);
  const rng = mulberry32(garden.seed ^ 0x9e3779b9);
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(SIZE.w + 10, SIZE.h + 10)), mat(0xffffff, {
    map: own((() => {
      const t = canvasTexture(256, 256, (g) => {
        const P = { garden: ['#3f8f45', ['#4aa052', '#357a3b', '#58b05e']], farm: ['#8aa44a', ['#9ab455', '#7a9440', '#b3a85a']], village: ['#4a9a55', ['#58a862', '#3f8a4a', '#6cb872']] }[garden.theme];
        g.fillStyle = P[0]; g.fillRect(0, 0, 256, 256);
        const nz = makeNoise(5 + garden.seed % 50); // manchas de pasto seco y pasto más oscuro
        for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) { const n = nz(x / 40, y / 40, 3); g.fillStyle = n > 0.55 ? 'rgba(20,50,20,' + (n - 0.55) * 1.6 + ')' : 'rgba(170,160,80,' + (0.5 - n) * 0.5 + ')'; g.fillRect(x, y, 4, 4); }
        for (let i = 0; i < 2200; i++) { g.fillStyle = P[1][i % 3]; const x = Math.random() * 256, y = Math.random() * 256; g.fillRect(x, y, 1.5, 3 + Math.random() * 5); }
        for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 0, 6.3); g.fill(); }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 7); return t;
    })()),
    bumpMap: own(bumpTexture({ size: 256, scale: 24, octaves: 4, seed: 3, repeat: [10, 7] })), bumpScale: 2.5, roughness: 1,
  }));
  ground.receiveShadow = true;
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const rb = (g, w, h, d, x, y, z, c, r = 0.12, bump = null) => {
    const m = new THREE.Mesh(own(new RoundedBoxGeometry(w, h, d, 3, r)), mat(c, bump ? { bumpMap: bump, bumpScale: 1.2 } : {}));
    m.position.set(x, y, z); g.add(m); return m;
  };
  const sph = (g, r, x, y, z, c, sy = 1) => {
    const m = new THREE.Mesh(own(new THREE.SphereGeometry(r, 16, 12)), mat(c, { roughness: 1, bumpMap: leafBump, bumpScale: 2.2 }));
    m.position.set(x, y, z); m.scale.y = sy; g.add(m); return m;
  };
  const GREENS = [0x2f7d3a, 0x3a9145, 0x2a6f4a, 0x4a9a3a];
  function build(o) {
    const g = new THREE.Group();
    const { w, d, v } = o;
    switch (o.kind) {
      case 'hedge':
        rb(g, w, 1.9, d, 0, 0.95, 0, GREENS[v], 0.4, leafBump);
        for (let i = 0; i < Math.max(w, d) / 1.1; i++) { const along = -Math.max(w, d) / 2 + 0.6 + i * 1.1; sph(g, 0.5, w > d ? along : 0, 1.9, w > d ? 0 : along, GREENS[(v + 1) % 4], 0.8); }
        break;
      case 'wall': rb(g, w, 1.5, d, 0, 0.75, 0, 0x9a948a, 0.05, stoneBump); rb(g, w + 0.15, 0.2, d + 0.15, 0, 1.55, 0, 0xc9c3b8, 0.05); break;
      case 'crate':
        rb(g, w, 1.4, d, 0, 0.7, 0, 0xb98550, 0.06);
        rb(g, w + 0.06, 0.16, d + 0.06, 0, 0.3, 0, 0x7a5231, 0.03); rb(g, w + 0.06, 0.16, d + 0.06, 0, 1.1, 0, 0x7a5231, 0.03);
        break;
      case 'tree': {
        const t = new THREE.Mesh(own(new THREE.CylinderGeometry(0.28, 0.4, 1.8, 10)), mat(0x6b4423, { bumpMap: barkBump, bumpScale: 3 })); t.position.y = 0.9; g.add(t);
        sph(g, 1.2, 0, 2.3, 0, GREENS[v]); sph(g, 0.9, 0.4, 3.2, 0.2, GREENS[(v + 1) % 4]); sph(g, 0.8, -0.4, 3.7, -0.2, GREENS[(v + 2) % 4]);
        sph(g, 0.7, -0.8, 2.7, 0.5, GREENS[(v + 3) % 4]); sph(g, 0.65, 0.9, 2.8, -0.5, GREENS[v]); sph(g, 0.55, 0.1, 4.2, 0.3, GREENS[(v + 1) % 4]);
        for (const a of [0.5, 2.2, 4.1]) { const rt = new THREE.Mesh(own(new THREE.CylinderGeometry(0.08, 0.14, 0.6, 6)), mat(0x6b4423)); rt.position.set(Math.cos(a) * 0.4, 0.15, Math.sin(a) * 0.4); rt.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(rt); }
        break;
      }
      case 'rock': { const r = new THREE.Mesh(own(new THREE.DodecahedronGeometry(w / 2, 0)), mat([0x8a8a8f, 0x77777c, 0x9a958a, 0x6f7480][v], { roughness: 1, bumpMap: stoneBump, bumpScale: 4, flatShading: true })); r.position.y = w * 0.3; r.scale.set(1, 0.8, d / w); g.add(r); break; }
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
        for (const sx of [-1, 1]) { const wn = rb(g, 0.7, 0.6, 0.08, sx * w * 0.3, 1.2, d / 2 + 0.02, 0xffc870, 0.03); wn.material.emissive = new THREE.Color(0xffa23a); wn.material.emissiveIntensity = 0.55; rb(g, 0.8, 0.07, 0.1, sx * w * 0.3, 0.9, d / 2 + 0.04, 0x5a3a1e, 0.02); }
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
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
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
  // pasto suelto, florcitas, hongos, piedritas y hojas caídas
  {
    const N = 900;
    const tuft = new THREE.InstancedMesh(own(new THREE.ConeGeometry(0.07, 0.5, 4)), mat(0xffffff, { roughness: 1, emissive: 0x1c3a1c }), N);
    const FN = 120;
    const stems = new THREE.InstancedMesh(own(new THREE.CylinderGeometry(0.015, 0.02, 0.5, 4)), mat(0x3f8f45), FN);
    const heads = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.1, 8, 6)), mat(0xffffff, { roughness: 0.7 }), FN);
    const MN = 24;
    const mstem = new THREE.InstancedMesh(own(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 6)), mat(0xe8dfc8), MN);
    const mcap = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0xffffff, { roughness: 0.6 }), MN);
    const PN = 140;
    const peb = new THREE.InstancedMesh(own(new THREE.DodecahedronGeometry(0.09, 0)), mat(0x8c8a84, { roughness: 1, flatShading: true }), PN);
    const LN = 90;
    const leaf = new THREE.InstancedMesh(own(new THREE.CircleGeometry(0.09, 5)), mat(0xffffff, { roughness: 1, side: THREE.DoubleSide }), LN);
    const m = new THREE.Matrix4(), c = new THREE.Color(), up = new THREE.Vector3(1, 1, 1);
    const place = (mesh, i, x, y, z, sx, sy, sz, rx = 0, ry = rng() * 6, rz = 0) => { m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); mesh.setMatrixAt(i, m); };
    const rp = () => [(rng() - 0.5) * (SIZE.w - 1), (rng() - 0.5) * (SIZE.h - 1)];
    for (let i = 0; i < N; i++) {
      const [x, z] = rp(), k = 0.6 + rng() * 1.1;
      place(tuft, i, x, 0.25 * k, z, 1, k, 1, (rng() - 0.5) * 0.4, rng() * 6, (rng() - 0.5) * 0.4);
      tuft.setColorAt(i, c.set([0x4aa052, 0x58b05e, 0x357a3b, 0x6a9a45][i % 4]));
    }
    for (let i = 0; i < FN; i++) {
      const [x, z] = rp(), h = 0.7 + rng() * 0.6;
      place(stems, i, x, 0.25 * h, z, 1, h, 1);
      place(heads, i, x, 0.5 * h, z, 1, 0.8, 1);
      heads.setColorAt(i, c.set([0xff6f9c, 0xffe066, 0xffffff, 0xb28cff][i % 4]));
    }
    for (let i = 0; i < MN; i++) {
      const [x, z] = rp(), k = 0.8 + rng() * 0.8;
      place(mstem, i, x, 0.11 * k, z, k, k, k); place(mcap, i, x, 0.2 * k, z, k, k, k);
      mcap.setColorAt(i, c.set([0xd9482f, 0xcfa56a, 0xe8dfc8][i % 3]));
    }
    for (let i = 0; i < PN; i++) { const [x, z] = rp(), k = 0.6 + rng() * 1.2; place(peb, i, x, 0.03, z, k, k * 0.6, k, 0, rng() * 6, 0); peb.setColorAt(i, c.set([0x8c8a84, 0x6f6e6a, 0xa09a8c][i % 3])); }
    for (let i = 0; i < LN; i++) { const [x, z] = rp(); place(leaf, i, x, 0.025, z, 1, 1, 1, -Math.PI / 2, rng() * 6, 0); leaf.setColorAt(i, c.set([0xb8742a, 0x9a4a22, 0xd9a03a, 0x7a5a2a][i % 4])); }
    for (const mesh of [tuft, stems, heads, mstem, mcap, peb, leaf]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; scene.add(mesh); }
    void up;
  }
  // luciérnagas
  const flies = [];
  const flyTex = own(canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,200,1)'); r.addColorStop(0.25, 'rgba(255,230,120,0.6)'); r.addColorStop(1, 'rgba(255,220,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
  const FLY = 40;
  const flyGeo = own(new THREE.BufferGeometry());
  const flyPos = new Float32Array(FLY * 3);
  for (let i = 0; i < FLY; i++) flies.push({ x: (rng() - 0.5) * SIZE.w, y: 0.6 + rng() * 2, z: (rng() - 0.5) * SIZE.h, ph: rng() * 6.3, sp: 0.3 + rng() * 0.5 });
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flyMat = own(new THREE.PointsMaterial({ map: flyTex, size: 0.55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe9a0 }));
  const flyPts = new THREE.Points(flyGeo, flyMat);
  flyPts.frustumCulled = false;
  scene.add(flyPts);
  // halo cálido en el piso alrededor de doggy
  const halo = new THREE.Mesh(own(new THREE.PlaneGeometry(CFG.sight * 2.6, CFG.sight * 2.6)), own(new THREE.MeshBasicMaterial({
    map: own(canvasTexture(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,0.35)'); r.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, { colorSpace: THREE.SRGBColorSpace })),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  })));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.06;
  scene.add(halo);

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
  dog.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  scene.add(dogHolder);
  const followers = [], trail = [], TRAIL_STEP = 0.3;
  const catViews = garden.cats.map((c, i) => {
    const cat = createCat(CAT_COLORS[i]);
    const holder = new THREE.Group();
    holder.add(cat.root);
    cat.root.scale.setScalar(fit(cat.root, 1.5));
    cat.root.rotation.y = Math.PI; // el modelo del gato mira hacia -x (viene del juego de la soga); el perro mira hacia +x
    holder.position.set(c.x, 0, c.z);
    holder.rotation.y = c.yaw;
    scene.add(holder);
    const glow = new THREE.PointLight(0xffd68a, 0, 5, 2); // se enciende al encontrarlo, para no perderlo de vista
    glow.position.set(c.x, 2.0, c.z);
    scene.add(glow);
    return { c, cat, holder, glow, hop: 0 };
  });

  // objetos sueltos: estrellas, linternas y peces
  const emojiTex = (ch) => own(canvasTexture(128, 128, (g) => { g.font = '92px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 64, 70); }));
  const itemTex = { star: emojiTex('⭐'), lantern: emojiTex('🔦'), fish: emojiTex('🐟') };
  const glowTex = own(canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,235,140,.95)'); r.addColorStop(0.5, 'rgba(255,215,90,.35)'); r.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
  const itemViews = garden.items.map((it) => {
    const g = new THREE.Group();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.8, 2.8, 1); glow.position.y = 0.9;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: itemTex[it.kind], transparent: true, depthWrite: false }));
    icon.scale.set(it.kind === 'star' ? 1.3 : 1.7, it.kind === 'star' ? 1.3 : 1.7, 1);
    g.add(glow, icon);
    g.position.set(it.x, 0, it.z);
    scene.add(g);
    return { it, g, icon, glow };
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
    <div class="hud-extra" style="display:flex;gap:14px;align-items:baseline;flex-wrap:wrap;margin-top:6px;font-weight:700;text-shadow:0 1px 3px #0009,0 0 8px #0005">
      <span><span data-pts style="font-size:26px">0</span> <small>puntos</small></span>
      <span data-chain style="color:#ffd23f"></span>
      <span data-fx style="color:#7be0ff"></span>
    </div>
    <div data-arrow style="position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;opacity:0"><div style="position:absolute;left:-18px;top:-130px;font-size:36px;line-height:36px;width:36px;text-align:center;color:#4dd0ff;text-shadow:0 0 10px #000a">▲</div></div>
    <div data-pops style="position:absolute;left:0;right:0;top:30%;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none"></div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div class="dpad"><button data-k="up">▲</button><button data-k="left">◀</button><button data-k="down">▼</button><button data-k="right">▶</button></div>
      <div></div>
    </div>
    <div class="hud-hint">Flechas o WASD para moverte · acercate a un gato escondido para encontrarlo · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  if (!document.getElementById('hide-pop-css')) {
    const st = document.createElement('style');
    st.id = 'hide-pop-css';
    st.textContent = '@keyframes hide-pop{0%{opacity:0;transform:translateY(10px) scale(.8)}15%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(-26px)}}';
    document.head.appendChild(st);
  }
  function pop(text, color = '#fff') {
    const box = $('[data-pops]');
    const el = document.createElement('span');
    el.textContent = text;
    el.style.cssText = `font-size:24px;font-weight:800;color:${color};text-shadow:0 2px 6px #000b;animation:hide-pop 1.5s ease-out forwards`;
    box.appendChild(el);
    setTimeout(() => el.remove(), 1550);
    while (box.children.length > 4) box.firstChild.remove();
  }
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let state = 'ready'; // ready | count | play | done
  let t = 0, elapsed = 0, countT = 0, goT = 0, doneTimer = 0, raf = 0, exiting = false, newRecord = false, pingT = 0, toast = '', toastT = 0;
  let best = loadBest(BEST_KEY);
  let bestScore = loadBest(SCORE_KEY), newScoreRecord = false, bonusPts = 0;
  const sc = newScore();
  let lanternT = 0, fishT = 0, lanternK = 0;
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
    bonusPts = timeBonus(elapsed);
    sc.score += bonusPts;
    newScoreRecord = sc.score > bestScore;
    if (newScoreRecord) { bestScore = sc.score; saveBest(SCORE_KEY, bestScore); }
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
    if (state === 'play') {
      elapsed += dt;
      tickScore(sc, dt);
      lanternT = Math.max(0, lanternT - dt);
      fishT = Math.max(0, fishT - dt);
    }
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
      const idx = Math.max(0, trail.length - 1 - Math.round(((k + 1) * 2.0) / TRAIL_STEP));
      const tp = trail[idx];
      const dx = tp.x - v.px, dz = tp.z - v.pz, d = Math.hypot(dx, dz);
      v.speed = 0;
      if (d > 0.15) {
        const step = Math.min(d, Math.min(14, 3 + d * 3) * dt);
        v.px += (dx / d) * step; v.pz += (dz / d) * step;
        v.speed = step / Math.max(dt, 1e-4);
      }
      // siempre miran hacia adelante, como el perro: siguen el rumbo del camino (hacia el perro), no el de su propio paso
      const ahead = trail[Math.min(trail.length - 1, idx + 3)];
      let tx = ahead.x - tp.x, tz = ahead.z - tp.z;
      let target = Math.hypot(tx, tz) > 0.05 ? Math.atan2(-tz, tx) : (k === 0 ? yaw : followers[k - 1].yaw);
      let a = target - v.yaw;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      v.yaw += a * (1 - Math.exp(-dt * 12));
    });

    if (state === 'play') {
      const got = collect(garden.items, pos.x, pos.z);
      if (got) {
        if (got.kind === 'star') { pop(`+${starPoints(sc)}`, '#ffe27a'); audio.play('coin'); }
        else if (got.kind === 'lantern') { lanternT = BONUS.lanternTime; pop('¡Linterna!', '#fff3a8'); audio.play('power'); }
        else { fishT = BONUS.fishTime; pop('¡Olfato de pez!', '#7be0ff'); audio.play('power'); }
        burst(got.x, 1.2, got.z, 22, [0xffffff, 0xffe27a, 0xffd23f], 3, 2);
      }
      for (const c of look(garden, pos.x, pos.z)) {
        const v = catViews[c.id];
        v.hop = 1.2;
        v.glow.intensity = 18;
        v.px = c.x; v.pz = c.z; v.yaw = c.yaw;
        followers.push(v);
        audio.play('meow');
        audio.play('coin');
        burst(c.x, 1.4, c.z, 40, [0xffd23f, 0xff6f9c, 0x4dd0ff, 0xffffff], 4, 2.2);
        const fp = findPoints(sc);
        pop(`+${fp.gain}`, '#ffffff');
        if (fp.mult > 1) { pop(`¡Racha x${fp.mult}!`, '#ffd23f'); audio.play('cheer'); }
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
    halo.position.x = pos.x; halo.position.z = pos.z;
    for (let i = 0; i < flies.length; i++) {
      const f = flies[i], ph = t * f.sp + f.ph;
      flyPos[i * 3] = f.x + Math.sin(ph * 1.3) * 1.2; flyPos[i * 3 + 1] = f.y + Math.sin(ph * 2.1) * 0.3; flyPos[i * 3 + 2] = f.z + Math.cos(ph) * 1.2;
    }
    flyGeo.attributes.position.needsUpdate = true;
    flyMat.opacity = 0.55 + Math.sin(t * 2.3) * 0.3;
    const lampTarget = state === 'ready' ? 40 : state === 'count' ? 16 : 100; // con los ojos cerrados casi no ve
    lampBase += (lampTarget - lampBase) * (1 - Math.exp(-dt * 6));
    lamp.intensity = lampBase * (1 + 0.5 * lanternK) * (0.97 + 0.03 * Math.sin(t * 17) * Math.sin(t * 5.3) + 0.01 * Math.sin(t * 41)); // titileo de la llama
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
    for (const iv of itemViews) {
      iv.g.visible = !iv.it.taken;
      if (iv.it.taken) continue;
      iv.icon.position.y = 0.9 + Math.sin(t * 3 + iv.it.id) * 0.2;
      iv.glow.material.opacity = 0.6 + Math.sin(t * 4 + iv.it.id) * 0.3;
    }
    lanternK += ((lanternT > 0 ? 1 : 0) - lanternK) * (1 - Math.exp(-dt * 4));
    lamp.distance = CFG.sight * 1.8 * (1 + (BONUS.lanternMul - 1) * lanternK);
    halo.scale.setScalar(1 + (BONUS.lanternMul - 1) * lanternK);
    updateParticles(dt);
    updateExtras();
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

  let lastX = '';
  function updateExtras() {
    const chain = state === 'play' && sc.chain > 0 && sc.sinceFind <= BONUS.chainWindow ? Math.min(BONUS.maxMult, sc.chain) : 0;
    const sig = `${sc.score}|${chain}|${Math.ceil(lanternT)}|${Math.ceil(fishT)}`;
    if (sig !== lastX) {
      lastX = sig;
      $('[data-pts]').textContent = String(sc.score);
      $('[data-chain]').textContent = chain ? `🔥 x${chain}` : '';
      const fx = [];
      if (lanternT > 0) fx.push(`🔦 ${Math.ceil(lanternT)}s`);
      if (fishT > 0) fx.push(`🐟 ${Math.ceil(fishT)}s`);
      $('[data-fx]').textContent = fx.join('  ');
    }
    const ar = $('[data-arrow]');
    const c = fishT > 0 && state === 'play' ? nearestCat(garden, pos.x, pos.z) : null;
    if (c) { ar.style.opacity = '0.9'; ar.style.transform = `rotate(${Math.atan2(c.x - pos.x, -(c.z - pos.z))}rad)`; } else ar.style.opacity = '0';
  }

  let lastHud = '';
  function updateHud() {
    const num = Math.min(CFG.count, Math.floor(countT) + 1);
    const sig = `${state}|${sc.score}|${garden.found}|${Math.floor(elapsed)}|${best}|${newRecord}|${num}|${goT > 0}|${toastT > 0}|${toast}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = `${garden.found}/${garden.total}`;
    $('[data-time]').textContent = `⏱ ${fmt(elapsed)}`;
    $('[data-best]').textContent = best ? `🏆 Mejor ${fmt(best)}` : '';
    let msg = '';
    if (state === 'ready') msg = `<h1>Escondidas</h1><p>Doggy cuenta hasta ${CFG.count} mientras ${garden.total} gatos se esconden en ${THEMES[garden.theme].name}, de noche.</p><p class="dim">Después hay que encontrarlos a todos: solo ves un poquito alrededor de doggy. El lugar (jardín, granja o pueblo) y el mapa cambian en cada partida.</p><p class="dim">Juntá estrellas, linternas y peces; si encontrás gatos seguidos, la racha multiplica los puntos.</p><p class="dim">Apretá una flecha para empezar</p>`;
    else if (state === 'count') msg = `<h1 style="font-size:min(30vw,170px);line-height:1">${num}</h1><p>¡Doggy cuenta con los ojos cerrados!</p>`;
    else if (state === 'play' && goT > 0) msg = `<h1>¡Listo o no, ahí voy!</h1>`;
    else if (state === 'play' && toastT > 0) msg = `<p>${toast}</p>`;
    else if (state === 'done') msg = `<h1>${newRecord && best ? '¡Nuevo mejor tiempo!' : '¡Los encontraste a todos!'}</h1><p>${garden.total} gatos · ${fmt(elapsed)}${best ? ` · mejor ${fmt(best)}` : ''}</p><p><span>Puntos</span> <b>${sc.score}</b>${bonusPts ? ` · <span>bonus de tiempo</span> <b>+${bonusPts}</b>` : ''}</p><p><span>${newScoreRecord ? '¡Récord de puntos!' : 'Récord de puntos'}</span> <b>${bestScore}</b></p>`;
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
