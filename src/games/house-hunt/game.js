import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, addEnvironment, disposeEnvironment, createSun, canvasTexture } from '../../shared/quality.js';
import { SPOTS, COVER_SIZE, HALF, ROOMS, WALLS, FURNITURE, START, CFG, createHunt, bite, hotness, isDone, moveDog, turnDog } from './house.js';

const BEST_KEY = 'doggy-adventures:house:best-time';
const SPEED = 6.8;
const WALL_H = 1.5;
const END_DELAY = 3.4;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const FABRICS = [
  { base: '#d94f6b', ink: '#ffd6df', kind: 'stripes' },
  { base: '#3c8fd6', ink: '#d8efff', kind: 'dots' },
  { base: '#e0a43a', ink: '#fff0c2', kind: 'plaid' },
  { base: '#4fae7a', ink: '#d9ffe8', kind: 'zigzag' },
  { base: '#8a5ad6', ink: '#eadcff', kind: 'flowers' },
];

function fabricTexture(f) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = f.base;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = f.ink; g.fillStyle = f.ink; g.lineWidth = 8;
    if (f.kind === 'stripes') for (let x = 8; x < w; x += 32) g.fillRect(x, 0, 14, h);
    else if (f.kind === 'dots') for (let y = 16; y < h; y += 32) for (let x = 16 + ((y / 32) % 2) * 16; x < w; x += 32) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
    else if (f.kind === 'plaid') { for (let x = 10; x < w; x += 42) g.fillRect(x, 0, 10, h); for (let y = 10; y < h; y += 42) g.fillRect(0, y, w, 10); }
    else if (f.kind === 'zigzag') for (let y = 14; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + (x / 16 % 2 ? 12 : -4)); g.stroke(); }
    else for (let y = 20; y < h; y += 44) for (let x = 20 + ((y / 44) % 2) * 22; x < w; x += 44) { for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.26) * 7, y + Math.sin(a * 1.26) * 7, 5, 0, 7); g.fill(); } g.fillStyle = '#ffe066'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = f.ink; }
    // costuras
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
  }, { anisotropy: 4 });
}

function floorTexture(kind) {
  const rep = { wood: [6, 4.5], tile: [7.5, 5.5], carpet: [3, 3], plank: [6, 4.5] }[kind];
  return canvasTexture(256, 256, (g, w, h) => {
    if (kind === 'tile') {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#e8e4da' : '#7ea7b8'; g.fillRect((x * w) / 2, (y * h) / 2, w / 2, h / 2); }
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
    } else if (kind === 'carpet') {
      g.fillStyle = '#9a7fb5'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.07})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    } else {
      const base = kind === 'wood' ? ['#b07a4a', '#a56f40', '#bb8654'] : ['#d2b07c', '#c8a672', '#dcba86'];
      for (let i = 0; i < 4; i++) { g.fillStyle = base[i % 3]; g.fillRect(0, (i * h) / 4, w, h / 4); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; g.strokeRect(0, (i * h) / 4, w, h / 4); g.beginPath(); g.moveTo(((i * 97) % w), (i * h) / 4); g.lineTo(((i * 97) % w), ((i + 1) * h) / 4); g.stroke(); }
    }
  }, { repeat: rep, anisotropy: 8 });
}

export function start(container, { exit }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 1.1 });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x151a2e);
  addEnvironment(renderer, scene, { intensity: 0.55 });
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 200);
  const audio = createAudio('house');
  const disposables = [];
  const own = (x) => (disposables.push(x), x);
  const mat = (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o }));

  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x4a3a5a, 0.9));
  const sun = createSun({ color: 0xfff0d8, intensity: 2.0, offset: [-8, 26, 12], area: 44, far: 90, mapSize: 2048 });
  scene.add(sun, sun.target);
  const lamp = new THREE.PointLight(0xffd9a0, 40, 24); // luz cálida que acompaña a doggy
  scene.add(lamp);

  // ---------- la casa ----------
  for (const r of ROOMS) {
    const tex = own(floorTexture(r.floor));
    const f = new THREE.Mesh(own(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0)), mat(0xffffff, { map: tex, roughness: r.floor === 'tile' ? 0.35 : 0.8 }));
    f.rotation.x = -Math.PI / 2;
    f.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
    f.receiveShadow = true;
    scene.add(f);
  }
  const wallMat = mat(0xf2e9d8);
  const trimMat = mat(0x8a6a4a);
  const capMat = mat(0xfffaf0);
  const box = (geoMat, w, h, d, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), geoMat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  for (const [x0, z0, x1, z1] of WALLS) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    scene.add(box(wallMat, w, WALL_H, d, cx, WALL_H / 2, cz));
    scene.add(box(capMat, w + 0.05, 0.1, d + 0.05, cx, WALL_H + 0.05, cz, false));
  }
  // zócalos del lado de adentro de las paredes largas
  scene.add(box(trimMat, 29, 0.25, 0.12, 0, 0.125, -10.44, false), box(trimMat, 29, 0.25, 0.12, 0, 0.125, 10.44, false));

  function furniture(f) {
    const g = new THREE.Group();
    const add = (m, w, h, d, x, y, z, c) => { const o = box(m, w, h, d, x, y, z); o.material = c ? mat(c) : m; g.add(o); return o; };
    const base = mat(f.color);
    const rb = (w, h, d, x, y, z, c = f.color, r = 0.12) => {
      const m = new THREE.Mesh(own(new RoundedBoxGeometry(w, h, d, 3, r)), mat(c));
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const sw = !!f.rot; // girado de costado: las medidas locales se intercambian
    const w = sw ? f.d : f.w, d = sw ? f.w : f.d, h = f.h;
    switch (f.kind) {
      case 'sofa':
        rb(w, h * 0.5, d, 0, h * 0.25); rb(w, h * 0.9, d * 0.28, 0, h * 0.55, -d * 0.36); rb(w * 0.1, h * 0.75, d, -w / 2 + w * 0.05, h * 0.45, 0); rb(w * 0.1, h * 0.75, d, w / 2 - w * 0.05, h * 0.45, 0);
        rb(w * 0.4, 0.22, d * 0.62, -w * 0.22, h * 0.55, d * 0.08, 0x8294c8); rb(w * 0.4, 0.22, d * 0.62, w * 0.22, h * 0.55, d * 0.08, 0x8294c8);
        break;
      case 'table': case 'desk': {
        const topH = 0.14;
        rb(w, topH, d, 0, h - topH / 2, 0, f.color, 0.05);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(0.14, h - topH, 0.14, sx * (w / 2 - 0.15), (h - topH) / 2, sz * (d / 2 - 0.15), 0x6e4a2a, 0.03);
        break;
      }
      case 'tv': rb(w, 0.5, d, 0, 0.25, 0, 0x4a3f3a); rb(0.1, 1.0, 3.2, 0, 1.0, 0, 0x14141a, 0.04); break;
      case 'plant': rb(w * 0.8, 0.6, d * 0.8, 0, 0.3, 0, 0xb5651d, 0.1); { const l = new THREE.Mesh(own(new THREE.SphereGeometry(0.75, 12, 10)), mat(0x2f9e5b)); l.position.y = 1.1; l.scale.y = 1.1; l.castShadow = true; g.add(l); } break;
      case 'counter': rb(w, h, d, 0, h / 2, 0, 0xd9d4c7, 0.06); rb(w, 0.1, d + 0.1, 0, h + 0.05, 0, 0x5b6770, 0.03); break;
      case 'fridge': rb(w, h, d, 0, h / 2, 0, 0xdfe6ea, 0.1); rb(0.08, 0.7, 0.08, w / 2 - 0.2, h * 0.65, d / 2, 0x888888, 0.02); break;
      case 'bed':
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(0.3, 0.6, 0.3, sx * (w / 2 - 0.25), 0.3, sz * (d / 2 - 0.25), 0x7a5231, 0.05);
        rb(w, 0.2, d, 0, 0.7, 0, 0x7a5231, 0.06); rb(w * 0.96, 0.4, d * 0.78, 0, 1.0, d * 0.1, 0xe9e4f2, 0.15); rb(w * 0.96, 0.44, d * 0.5, 0, 1.06, d * 0.22, f.color, 0.15);
        rb(w, 1.0, 0.2, 0, 1.1, -d / 2 + 0.1, 0x7a5231, 0.06);
        rb(w * 0.4, 0.22, 0.9, -w * 0.22, 1.35, -d * 0.36, 0xffffff, 0.1); rb(w * 0.4, 0.22, 0.9, w * 0.22, 1.35, -d * 0.36, 0xffffff, 0.1);
        break;
      case 'chair':
        rb(w, 0.14, d, 0, 0.5, 0, f.color, 0.04); rb(w, 0.7, 0.12, 0, 0.9, -d / 2 + 0.06, f.color, 0.04);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(0.1, 0.45, 0.1, sx * (w / 2 - 0.1), 0.23, sz * (d / 2 - 0.1), 0x5a3a1e, 0.02);
        break;
      case 'bookcase': {
        rb(w, h, d, 0, h / 2, 0, f.color, 0.04);
        const cols = [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a, 0x8a5ad6, 0xf2efe6];
        for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) rb(w / 9 * 0.82, 0.3, 0.3, -w / 2 + (i + 0.5) * (w / 9), 0.3 + r * 0.4, d / 2 + 0.02, cols[(i * 7 + r * 3) % 6], 0.02);
        break;
      }
      case 'lamp': {
        const c = new THREE.Mesh(own(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 14)), mat(0x3a2e28)); c.position.y = 0.06; g.add(c);
        const p = new THREE.Mesh(own(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 8)), mat(0x3a2e28)); p.position.y = 0.8; g.add(p);
        const sh = new THREE.Mesh(own(new THREE.CylinderGeometry(0.28, 0.46, 0.6, 16, 1, true)), mat(f.color, { emissive: f.color, emissiveIntensity: 0.6, side: THREE.DoubleSide })); sh.position.y = 1.7; g.add(sh);
        break;
      }
      case 'dresser':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.06);
        for (let i = 0; i < 3; i++) { rb(w * 0.3, 0.26, 0.05, (i - 1) * w * 0.32, h * 0.5, d / 2, 0x9a6f40, 0.02); rb(0.1, 0.06, 0.06, (i - 1) * w * 0.32, h * 0.5, d / 2 + 0.04, 0xd8c79a, 0.02); }
        { const v = new THREE.Mesh(own(new THREE.SphereGeometry(0.28, 10, 8)), mat(0x4aa3c7)); v.position.set(-w * 0.3, h + 0.25, 0); v.scale.y = 1.2; g.add(v); }
        break;
      case 'beanbag': { const b = new THREE.Mesh(own(new THREE.SphereGeometry(w / 2, 16, 12)), mat(f.color, { roughness: 0.95 })); b.scale.y = 0.75; b.position.y = 0.4; g.add(b); break; }
      case 'toybox':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.08); rb(w * 1.04, 0.1, d * 1.04, 0, h, 0, 0xf2c14e, 0.04);
        { const bl = new THREE.Mesh(own(new THREE.SphereGeometry(0.28, 12, 10)), mat(0x3c8fd6)); bl.position.set(0.3, h + 0.28, 0); g.add(bl); }
        break;
      case 'cabinet':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.05);
        for (let i = 0; i < 3; i++) { rb(w * 0.86, 0.26, 0.04, 0, 0.2 + i * 0.32, d / 2, 0x6c7880, 0.02); rb(0.3, 0.05, 0.05, 0, 0.2 + i * 0.32, d / 2 + 0.04, 0xcfd6da, 0.02); }
        break;
      case 'pantry':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.06);
        for (let i = 0; i < 3; i++) rb(0.04, h * 0.28, d * 0.8, w / 2, 0.45 + i * 0.6, 0, 0x8a7a5a, 0.01);
        break;
      case 'nightstand': rb(w, h, d, 0, h / 2, 0, f.color, 0.06); break;
      case 'wardrobe': rb(w, h, d, 0, h / 2, 0, f.color, 0.06); rb(0.05, h * 0.8, 0.04, 0, h / 2, d / 2, 0x3a2614, 0.01); break;
      case 'armchair': rb(w, h * 0.5, d, 0, h * 0.25, 0, f.color); rb(w, h * 0.95, d * 0.3, 0, h * 0.5, -d * 0.35, f.color); rb(w * 0.2, h * 0.7, d, -w * 0.4, h * 0.4, 0, f.color); rb(w * 0.2, h * 0.7, d, w * 0.4, h * 0.4, 0, f.color); break;
      case 'shelf': rb(w, h, d, 0, h / 2, 0, f.color, 0.04); for (let i = 0; i < 4; i++) rb(w * 0.9, 0.22, 0.1, ((i * 13) % 7) / 7 * 1.6 - 0.9, 0.5 + (i % 3) * 0.4, d / 2, [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a][i], 0.02); break;
      default: add(base, w, h, d, 0, h / 2, 0);
    }
    g.position.set(f.x, 0, f.z);
    g.rotation.y = f.rot || 0;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  for (const f of FURNITURE) scene.add(furniture(f));

  // ---------- decoración (no estorba) ----------
  function rugTexture(base, edge, ink, kind) {
    return own(canvasTexture(256, 256, (g) => {
      g.fillStyle = edge; g.fillRect(0, 0, 256, 256);
      g.fillStyle = base; g.fillRect(18, 18, 220, 220);
      g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(34, 34, 188, 188);
      g.fillStyle = ink;
      if (kind === 'diamonds') for (let y = 64; y < 220; y += 48) for (let x = 64; x < 220; x += 48) { g.beginPath(); g.moveTo(x, y - 16); g.lineTo(x + 16, y); g.lineTo(x, y + 16); g.lineTo(x - 16, y); g.fill(); }
      else if (kind === 'checks') for (let y = 40; y < 216; y += 44) for (let x = 40; x < 216; x += 44) if (((x + y) / 44) % 2 < 1) g.fillRect(x, y, 44, 44);
      else if (kind === 'circles') { for (let r = 20; r < 100; r += 26) { g.lineWidth = 6; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } }
      else for (let x = 50; x < 210; x += 28) g.fillRect(x, 44, 12, 168);
    }));
  }
  const rug = (x, z, w, d, base, edge, ink, kind) => {
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, d)), mat(0xffffff, { map: rugTexture(base, edge, ink, kind), roughness: 1 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.receiveShadow = true; scene.add(m);
  };
  rug(-8, -4.8, 8, 5.4, '#c8553d', '#e8c27a', '#f6e3b4', 'diamonds'); // living
  rug(7.5, -5, 7, 4.6, '#f2ead8', '#c9453d', '#c9453d', 'checks'); // cocina
  rug(-7, 6.4, 5.2, 3.6, '#5b7fb5', '#e8d9b0', '#e8d9b0', 'circles'); // dormitorio
  rug(8, 5.6, 6, 3.6, '#4f8a6a', '#e8d9b0', '#e8d9b0', 'stripes'); // escritorio

  const paintTex = (kind) => own(canvasTexture(128, 80, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 80); sky.addColorStop(0, '#8ec9f2'); sky.addColorStop(1, '#fbe5b6');
    g.fillStyle = sky; g.fillRect(0, 0, 128, 80);
    if (kind === 0) { g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(96, 24, 12, 0, 7); g.fill(); g.fillStyle = '#4fae7a'; g.beginPath(); g.moveTo(0, 80); g.lineTo(0, 50); g.quadraticCurveTo(40, 25, 80, 55); g.lineTo(128, 45); g.lineTo(128, 80); g.fill(); }
    else if (kind === 1) { g.fillStyle = '#d94f6b'; g.fillRect(0, 56, 128, 24); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 38, 18, 0, 7); g.fill(); g.fillStyle = '#6b4a2a'; g.beginPath(); g.arc(50, 24, 8, 0, 7); g.arc(78, 24, 8, 0, 7); g.fill(); g.fillStyle = '#222'; g.fillRect(56, 34, 4, 4); g.fillRect(68, 34, 4, 4); }
    else { g.fillStyle = '#8a5ad6'; g.fillRect(10, 10, 50, 60); g.fillStyle = '#e0a43a'; g.beginPath(); g.arc(88, 40, 26, 0, 7); g.fill(); g.fillStyle = '#3c8fd6'; g.fillRect(70, 52, 50, 16); }
  }));
  const frameMat = mat(0x5a3a1e);
  const picture = (x, y, z, ry, w, h, kind) => {
    const gr = new THREE.Group();
    gr.add(box(frameMat, w + 0.16, h + 0.16, 0.08, 0, 0, 0, false));
    const p = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), mat(0xffffff, { map: paintTex(kind), roughness: 0.6 })); p.position.z = 0.05; gr.add(p);
    gr.position.set(x, y, z); gr.rotation.y = ry; scene.add(gr);
  };
  picture(-11.5, 1.0, -10.4, 0, 1.6, 0.9, 0); picture(-8.5, 1.0, -10.4, 0, 0.9, 0.9, 2);
  picture(-14.4, 1.0, 2.6, Math.PI / 2, 1.4, 0.9, 1); picture(-14.4, 1.05, 7.6, Math.PI / 2, 1.4, 0.9, 0);
  picture(14.4, 1.05, 4.5, -Math.PI / 2, 1.4, 0.9, 2);
  { // ventana en el living, con cielo de día
    const gr = new THREE.Group();
    gr.add(box(mat(0xffffff), 3.0, 1.0, 0.1, 0, 0, 0, false));
    const gl = new THREE.Mesh(own(new THREE.PlaneGeometry(2.8, 0.84)), mat(0x9fd8ff, { emissive: 0x9fd8ff, emissiveIntensity: 0.5 })); gl.position.z = 0.06; gr.add(gl);
    gr.add(box(mat(0xffffff), 0.06, 0.88, 0.04, 0, 0, 0.08, false)); gr.add(box(mat(0xffffff), 2.84, 0.06, 0.04, 0, 0, 0.08, false));
    gr.position.set(-3.8, 0.95, -10.4); scene.add(gr);
  }
  { // objetos que tapan escondites (hay uno en cada escondite posible, tenga o no un almohadón)
    const rbm = (w, h, d, c, r = 0.1) => { const m = new THREE.Mesh(own(new RoundedBoxGeometry(w, h, d, 3, r)), mat(c)); m.castShadow = true; m.receiveShadow = true; return m; };
    SPOTS.forEach((s, i) => {
      const gr = new THREE.Group();
      if (s.cover === 'box') {
        const b = rbm(COVER_SIZE, 1.2, COVER_SIZE, 0xc9965a, 0.05); b.position.y = 0.6; gr.add(b);
        const tape = rbm(0.35, 0.04, COVER_SIZE + 0.02, 0xe8d3a0, 0.01); tape.position.y = 1.22; gr.add(tape);
        gr.rotation.y = (i % 3 - 1) * 0.08;
      } else if (s.cover === 'blanket') {
        const cols = [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a];
        const b = rbm(COVER_SIZE, 0.7, COVER_SIZE, cols[i % 4], 0.3); b.position.y = 0.35; gr.add(b);
        const lump = new THREE.Mesh(own(new THREE.SphereGeometry(0.7, 12, 8)), mat(cols[i % 4], { roughness: 1 })); lump.scale.y = 0.55; lump.position.set(0.1, 0.72, -0.1); lump.castShadow = true; gr.add(lump);
      } else if (s.cover === 'basket') {
        const b = new THREE.Mesh(own(new THREE.CylinderGeometry(1.0, 0.85, 1.1, 18)), mat(0xb98a52, { roughness: 1 })); b.position.y = 0.55; b.castShadow = true; gr.add(b);
        const towel = new THREE.Mesh(own(new THREE.SphereGeometry(0.95, 14, 8)), mat(0xf5efe0, { roughness: 1 })); towel.scale.y = 0.5; towel.position.y = 1.1; towel.castShadow = true; gr.add(towel);
      } else return;
      gr.position.set(s.x, 0, s.z);
      scene.add(gr);
    });
  }
  { // cama de perro, platos y juguetes
    const bedDog = new THREE.Group();
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(1.0, 0.28, 10, 24)), mat(0xc77d4a)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.28; bedDog.add(ring);
    const pad = new THREE.Mesh(own(new THREE.CylinderGeometry(1.0, 1.0, 0.18, 24)), mat(0xf0d9b5)); pad.position.y = 0.09; bedDog.add(pad);
    bedDog.position.set(-3.2, 0, 3.9); bedDog.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(bedDog);
    const bowl = (x, z, c) => { const b = new THREE.Mesh(own(new THREE.CylinderGeometry(0.4, 0.3, 0.2, 14)), mat(c)); b.position.set(x, 0.1, z); b.castShadow = true; scene.add(b); };
    bowl(3.3, -8.3, 0xd94f6b); bowl(4.3, -8.3, 0x3c8fd6);
    const ball = new THREE.Mesh(own(new THREE.SphereGeometry(0.3, 12, 10)), mat(0xe0d23a)); ball.position.set(-12.0, 0.3, -1.6); ball.castShadow = true; scene.add(ball);
    const bone = new THREE.Group();
    const shaft = new THREE.Mesh(own(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8)), mat(0xf5efe0)); shaft.rotation.z = Math.PI / 2; bone.add(shaft);
    for (const sx of [-1, 1]) for (const sz of [-0.1, 0.1]) { const k = new THREE.Mesh(own(new THREE.SphereGeometry(0.14, 8, 6)), mat(0xf5efe0)); k.position.set(sx * 0.32, 0, sz); bone.add(k); }
    bone.position.set(1.2, 0.14, 3.6); bone.rotation.y = 0.6; scene.add(bone);
  }

  // ---------- doggy ----------
  const dog = createDachshund(store.equipped(), store.dog());
  dog.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const dogHolder = new THREE.Group();
  dogHolder.add(dog.root);
  {
    dog.root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(dog.root).getSize(new THREE.Vector3());
    dog.root.scale.setScalar(2.7 / Math.max(size.x, size.z, 0.01));
  }
  scene.add(dogHolder);

  // ---------- almohadones ----------
  const hunt = createHunt((Math.random() * 2 ** 31) | 0);
  const cushGeo = own(new RoundedBoxGeometry(1.6, 0.55, 1.6, 4, 0.24));
  const tuftGeo = own(new THREE.SphereGeometry(0.13, 8, 6));
  const sparkTex = own(canvasTexture(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,230,120,.8)'); grd.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  }));
  const views = hunt.cushions.map((c) => {
    const f = FABRICS[c.style];
    const m = mat(0xffffff, { map: own(fabricTexture(f)), roughness: 0.9 });
    const g = new THREE.Group();
    const body = new THREE.Mesh(cushGeo, m);
    body.position.y = 0.27;
    body.castShadow = true;
    g.add(body);
    const tufts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const t = new THREE.Mesh(tuftGeo, mat(new THREE.Color(f.ink))); t.position.set(sx * 0.78, 0.27, sz * 0.78); g.add(t); tufts.push(t); }
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = 0; // derecho, para que quede tapado por el mueble
    scene.add(g);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.set(2.6, 2.6, 1);
    sp.position.set(c.x, c.y + 1.2, c.z);
    scene.add(sp);
    return { c, g, body, tufts, sp, shake: 0, fabric: f };
  });

  // plumas / relleno
  const MAXP = 700;
  const pGeo = own(new THREE.PlaneGeometry(0.34, 0.2));
  const pMat = own(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  const pMesh = new THREE.InstancedMesh(pGeo, pMat, MAXP);
  pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pMesh.frustumCulled = false;
  scene.add(pMesh);
  const parts = [];
  const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tS = new THREE.Vector3(), tP = new THREE.Vector3(), tC = new THREE.Color();
  function burst(x, y, z, n, colors, power = 4, life = 6) {
    for (let i = 0; i < n && parts.length < MAXP; i++) {
      const a = Math.random() * Math.PI * 2, sp = (0.3 + Math.random()) * power;
      parts.push({ x, y, z, vx: Math.cos(a) * sp, vy: 2 + Math.random() * power, vz: Math.sin(a) * sp, r: Math.random() * 6, life, max: life, c: colors[(Math.random() * colors.length) | 0], s: 0.7 + Math.random() * 0.9 });
    }
  }
  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      if (p.y > 0.04) {
        p.vy -= 4.5 * dt; // las plumas caen despacio
        p.vx *= 1 - dt * 1.4; p.vz *= 1 - dt * 1.4;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.r += dt * 5;
        if (p.y <= 0.04) { p.y = 0.04; p.vy = 0; }
      }
    }
    parts.forEach((p, i) => {
      tE.set(-Math.PI / 2 + (p.y > 0.05 ? Math.sin(p.r) * 0.9 : 0), p.r * 0.3, 0);
      tQ.setFromEuler(tE);
      tS.setScalar(Math.min(1, p.life / 1.5) * p.s);
      tM.compose(tP.set(p.x, p.y, p.z), tQ, tS);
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
      <div class="hud-score"><span data-score>0/5</span><small>almohadones rotos</small></div>
      <div class="hud-stats">
        <span data-temp></span><span data-time>⏱ 0:00</span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div class="dpad"><button data-k="up">▲</button><button data-k="left">◀</button><button data-k="down">▼</button><button data-k="right">▶</button></div>
      <button data-k="act" class="jump" data-act>MORDER</button>
    </div>
    <div class="hud-hint">Flechas o WASD para moverte · ESPACIO para morder (3 mordidas rompen un almohadón) · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let state = 'ready'; // ready | playing | done
  let t = 0, elapsed = 0, doneTimer = 0, raf = 0, exiting = false, newRecord = false, lunge = 0;
  let best = loadBest(BEST_KEY);
  const pos = { x: START.x, z: START.z };
  const vel = { x: 0, z: 0 };
  let yaw = Math.PI / 2;
  const keys = new Set();
  const touch = new Set();
  const cam = { x: pos.x, z: pos.z };

  const MOVE = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] };
  const ACT = ['Space', 'KeyE', 'Enter'];
  const ALLMOVE = Object.values(MOVE).flat();
  function leave() { if (exiting) return; exiting = true; exit(); }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if ([...ALLMOVE, ...ACT].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (ACT.includes(e.code)) act();
    else if (state === 'ready' && ALLMOVE.includes(e.code)) begin();
  }
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  hud.querySelectorAll('.touch button').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (k === 'act') act(); else { touch.add(k); if (state === 'ready') begin(); } });
    const up = () => touch.delete(k);
    btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
  });
  function toggleMute() { $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊'; }
  $('[data-mute]').addEventListener('click', toggleMute);
  renderer.domElement.addEventListener('pointerdown', () => { if (state === 'ready') begin(); });

  function begin() { audio.unlock(); audio.startMusic(); state = 'playing'; }

  function act() {
    audio.unlock();
    if (state === 'ready') return begin();
    if (state !== 'playing' || lunge > 0.05) return;
    const r = bite(hunt, pos.x, pos.z);
    if (r.result === 'none') { lunge = 0.25; audio.play('click'); return; }
    const v = views[r.cushion.id];
    lunge = 0.3;
    // doggy se da vuelta hacia el almohadón
    yaw = Math.atan2(-(r.cushion.z - pos.z), r.cushion.x - pos.x);
    if (r.result === 'bite') {
      v.shake = 0.35;
      audio.play('tug');
      burst(r.cushion.x, r.cushion.y + 0.7, r.cushion.z, 10, [0xffffff, 0xfff6dc], 2.5, 4);
    } else {
      audio.play('rip');
      const cols = [0xffffff, 0xfff6dc, 0xfffbe8, new THREE.Color(v.fabric.base).getHex()];
      burst(r.cushion.x, r.cushion.y + 0.7, r.cushion.z, 90, cols, 5.5, 9);
      // queda la funda vacía, aplastada
      v.g.scale.set(1.15, 0.22, 1.15);
      v.g.position.y = r.cushion.y;
      v.tufts.forEach((x) => (x.visible = false));
      v.sp.visible = false;
      if (isDone(hunt)) finish();
    }
  }

  function finish() {
    state = 'done';
    doneTimer = END_DELAY;
    newRecord = best === 0 || elapsed < best;
    if (newRecord) { best = Math.round(elapsed * 10) / 10; saveBest(BEST_KEY, best); }
    store.addCoins(10);
    audio.play('win');
    if (newRecord) audio.play('record');
    for (let i = 0; i < 4; i++) setTimeout(() => burst(pos.x + (Math.random() - 0.5) * 8, 5, pos.z + (Math.random() - 0.5) * 6, 60, [0xff0068, 0xffd23f, 0x4dd0ff, 0x7bd88f, 0xffffff], 4, 4), i * 300);
  }

  function simulate(dt) {
    t += dt;
    lunge = Math.max(0, lunge - dt);
    if (state === 'playing') elapsed += dt;
    if (state === 'done') {
      doneTimer -= dt;
      if (doneTimer <= 0.7) curtain.close();
      if (doneTimer <= 0) leave();
    }
    let ix = 0, iz = 0;
    if (state === 'playing' || state === 'ready') {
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
    [pos.x, pos.z] = moveDog(pos.x, pos.z, pos.x + vel.x * dt, pos.z + vel.z * dt, yaw);
    const sp = Math.hypot(vel.x, vel.z);
    if (sp > 0.6 && lunge <= 0) {
      let d = Math.atan2(-vel.z, vel.x) - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw = turnDog(pos.x, pos.z, yaw, yaw + d * (1 - Math.exp(-dt * 16)));
    }
    if (state === 'done') yaw += dt * 6;
  }

  function render(dt) {
    simulate(dt);
    const sp = Math.hypot(vel.x, vel.z);
    dogHolder.position.set(pos.x, state === 'done' ? Math.abs(Math.sin(t * 7)) * 0.7 : 0, pos.z);
    dogHolder.rotation.y = yaw;
    dogHolder.scale.setScalar(1 + Math.sin(Math.min(1, lunge / 0.3) * Math.PI) * 0.14);
    dog.update(dt, { dir: 1, speed: sp, grounded: true, vy: 0, time: t });
    lamp.position.set(pos.x, 6, pos.z);
    followSun();

    const heat = hotness(hunt, pos.x, pos.z);
    views.forEach((v) => {
      if (v.c.ripped) return;
      v.shake = Math.max(0, v.shake - dt);
      const sk = v.shake > 0 ? Math.sin(t * 60) * 0.12 * (v.shake / 0.35) : 0;
      v.g.rotation.z = sk;
      v.g.rotation.x = -sk * 0.6;
      // destello cuando doggy está cerca: más fuerte cuanto más caliente
      const d = Math.hypot(v.c.x - pos.x, v.c.z - pos.z);
      v.sp.material.opacity = d < 5 ? Math.min(1, (5 - d) / 3) * (0.55 + Math.sin(t * 5 + v.c.id) * 0.25) : 0;
      v.sp.position.y = v.c.y + 1.2 + Math.sin(t * 2.5 + v.c.id) * 0.12;
    });
    updateParticles(dt);

    // cámara: sigue a doggy desde arriba y un poco atrás
    const kx = 1 - Math.exp(-dt * 4);
    cam.x += (Math.max(-HALF.x + 7, Math.min(HALF.x - 7, pos.x)) - cam.x) * kx;
    cam.z += (Math.max(-HALF.z + 3.5, Math.min(HALF.z - 3.5, pos.z)) - cam.z) * kx;
    camera.position.set(cam.x, 13.5, cam.z + 8);
    camera.lookAt(cam.x, 0, cam.z - 0.5);
    renderer.render(scene, camera);
    updateHud(heat);
  }
  function followSun() { sun.target.position.set(pos.x, 0, pos.z); sun.position.set(pos.x - 8, 26, pos.z + 12); sun.target.updateMatrixWorld(); }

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
  function updateHud(heat) {
    const sig = `${state}|${hunt.ripped}|${Math.floor(elapsed)}|${best}|${newRecord}|${heat.level}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = `${hunt.ripped}/${hunt.total}`;
    $('[data-time]').textContent = `⏱ ${fmt(elapsed)}`;
    $('[data-best]').textContent = best ? `🏆 Mejor ${fmt(best)}` : '';
    $('[data-temp]').textContent = { hot: '🔥 ¡Caliente!', warm: '🌤 Tibio', cold: '❄️ Frío', done: '' }[heat.level];
    let msg = '';
    if (state === 'ready') msg = `<h1>Almohadones</h1><p>Hay ${hunt.total} almohadones escondidos por la casa. ¡Encontralos y rompelos!</p><p class="dim">Recorré los cuatro ambientes: cuando estés cerca se ve un destello y el marcador se pone "caliente".</p><p class="dim">Apretá una flecha para empezar</p>`;
    else if (state === 'done') msg = `<h1>${newRecord && best ? '¡Nuevo mejor tiempo!' : '¡Casa hecha un desastre!'}</h1><p>${hunt.total} almohadones · ${fmt(elapsed)}${best ? ` · mejor ${fmt(best)}` : ''}</p>`;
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
  if (import.meta.env.DEV) window.__house = { hunt, pos, get state() { return state; }, act, begin };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      disposables.forEach((o) => o.dispose?.());
      views.forEach((v) => v.sp.material.dispose());
      pMesh.dispose();
      dog.dispose?.();
      disposeEnvironment(scene);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
