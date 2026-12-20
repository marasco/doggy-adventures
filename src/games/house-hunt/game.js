import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, addEnvironment, disposeEnvironment, createSun, canvasTexture } from '../../shared/quality.js';
import { SPOTS, COVER_SIZE, HALF, ROOMS, WALLS, FURNITURE, START, CFG, createHunt, bite, hotness, nearestCushion, isDone, moveDog, turnDog, mulberry32, ITEM_CFG, pickItems, collect, multOf, newScore, addPoints, tickScore, timeBonus } from './house.js';
import * as TX from './textures.js';

const BEST_KEY = 'doggy-adventures:house:best-time';
const SCORE_KEY = 'doggy-adventures:house:best-score';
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

export function start(container, { exit }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 0.92 });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x151a2e);
  addEnvironment(renderer, scene, { intensity: 0.55 });
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 200);
  const audio = createAudio('house');
  const disposables = [];
  const own = (x) => (disposables.push(x), x);
  const mat = (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o }));

  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x4a3a5a, 0.7));
  const sun = createSun({ color: 0xfff0d8, intensity: 1.8, offset: [-8, 26, 12], area: 44, far: 90, mapSize: 2048 });
  scene.add(sun, sun.target);
  const lamp = new THREE.PointLight(0xffd9a0, 40, 24); // luz cálida que acompaña a doggy
  scene.add(lamp);

  // ---------- la casa ----------
  const T = {
    wood: own(TX.woodGrain()), weave: own(TX.weave(40)), plaster: own(TX.plaster()),
    cardboard: own(TX.cardboard()), wicker: own(TX.wicker()),
  };
  const K = (o) => Object.entries(o).map(([k, v]) => k + ':' + ((v && v.uuid) || v)).join();
  const cache = new Map();
  const cmat = (key, color, o = {}) => { if (!cache.has(key)) cache.set(key, mat(color, o)); return cache.get(key); };
  const FLOORS = { wood: () => TX.plankFloor('wood'), plank: () => TX.plankFloor('plank'), tile: () => TX.tileFloor(), carpet: () => TX.carpetFloor() };
  for (const r of ROOMS) {
    const tex = own(FLOORS[r.floor]());
    const o = { map: tex, roughness: 0.8, envMapIntensity: 0.5 };
    if (r.floor === 'tile') { o.roughness = 0.28; o.envMapIntensity = 1.1; o.bumpMap = tex; o.bumpScale = 0.4; }
    else if (r.floor === 'carpet') { o.roughness = 1; o.bumpMap = tex; o.bumpScale = 1.2; }
    else { o.roughness = 0.55; o.bumpMap = tex; o.bumpScale = 1.5; }
    const f = new THREE.Mesh(own(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0)), mat(0xffffff, o));
    f.rotation.x = -Math.PI / 2;
    f.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
    f.receiveShadow = true;
    scene.add(f);
  }
  const wallMat = mat(0xf2e9d8, { map: T.plaster, bumpMap: T.plaster, bumpScale: 0.6, roughness: 0.92 });
  const trimMat = mat(0x8a6a4a, { roughness: 0.5, map: T.wood });
  const trimWhite = mat(0xf7f1e6, { roughness: 0.45 });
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
    const geo = own(new THREE.BoxGeometry(w, WALL_H, d));
    const uv = geo.attributes.uv, dims = [[d, WALL_H], [d, WALL_H], [w, d], [w, d], [w, WALL_H], [w, WALL_H]];
    for (let fc = 0; fc < 6; fc++) for (let i = 0; i < 4; i++) { const k = fc * 4 + i; uv.setXY(k, (uv.getX(k) * dims[fc][0]) / 3, (uv.getY(k) * dims[fc][1]) / 3); }
    const wm = new THREE.Mesh(geo, wallMat);
    wm.position.set(cx, WALL_H / 2, cz); wm.castShadow = true; wm.receiveShadow = true;
    scene.add(wm);
    scene.add(box(capMat, w + 0.05, 0.1, d + 0.05, cx, WALL_H + 0.05, cz, false));
    // zócalo y moldura de madera blanca alrededor de cada tramo
    scene.add(box(trimWhite, w + 0.06, 0.22, d + 0.06, cx, 0.11, cz, false));
    scene.add(box(trimWhite, w + 0.04, 0.05, d + 0.04, cx, 0.24, cz, false));
  }
  // zócalo de madera en las paredes largas
  scene.add(box(trimMat, 29, 0.25, 0.12, 0, 0.125, -10.44, false), box(trimMat, 29, 0.25, 0.12, 0, 0.125, 10.44, false));
  // umbrales de las puertas
  for (const [x, z, w, d] of [[0, -5.75, 0.5, 2.5], [0, 5.75, 0.5, 2.5], [-7.75, 0, 2.5, 0.5], [8.25, 0, 2.5, 0.5]]) scene.add(box(trimMat, w, 0.025, d, x, 0.0125, z, false));

  // sombras de contacto debajo de cada mueble (apoyan todo en el piso)
  const aoTex = own(TX.softDot([[0, 'rgba(0,0,0,.9)'], [0.55, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]));
  const aoMat = own(new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const aoPlane = own(new THREE.PlaneGeometry(1, 1));
  const ao = (x, z, w, d) => { const m = new THREE.Mesh(aoPlane, aoMat); m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.set(x, 0.03, z); m.renderOrder = 1; scene.add(m); };

  const WOODY = new Set(['table', 'desk', 'bookcase', 'bed', 'chair', 'nightstand', 'wardrobe', 'dresser', 'shelf']);
  const SOFTY = new Set(['sofa', 'armchair', 'beanbag']);
  const WOODHEX = new Set([0x6e4a2a, 0x7a5231, 0x5a3a1e, 0x9a6f40, 0x3a2614, 0x8a5a33]);
  const flowerCols = [0xff5a7a, 0xffd23f, 0xffffff];
  const leafGeo = own(new THREE.SphereGeometry(0.22, 8, 6));
  const lights = [];

  function furniture(f) {
    const g = new THREE.Group();
    const woody = WOODY.has(f.kind), softy = SOFTY.has(f.kind);
    const sw = !!f.rot; // girado de costado: las medidas locales se intercambian
    const w = sw ? f.d : f.w, d = sw ? f.w : f.d, h = f.h;
    const rb = (bw, bh, bd, x, y, z, c = f.color, r = 0.12, o = null) => {
      let m;
      const wd = woody && (c === f.color || WOODHEX.has(c));
      if (o) m = cmat(`o${c}${K(o)}`, c, o);
      else if (wd) m = cmat(`w${c}`, c, { map: T.wood, bumpMap: T.wood, bumpScale: 1.4, roughness: 0.5 });
      else if (softy && (c === f.color || c === 0x8294c8 || c === 0xe0a43a)) m = cmat(`s${c}`, c, { bumpMap: T.weave, bumpScale: 1.2, roughness: 1 });
      else m = cmat(`p${c}`, c, { roughness: 0.65 });
      const mesh = new THREE.Mesh(own(new RoundedBoxGeometry(bw, bh, bd, 3, Math.min(r, bw / 2 - 0.001, bh / 2 - 0.001, bd / 2 - 0.001))), m);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    const cyl = (rt, rbm, hh, x, y, z, c, o = {}, seg = 14) => { const m = new THREE.Mesh(own(new THREE.CylinderGeometry(rt, rbm, hh, seg)), cmat(`c${c}${K(o)}`, c, { roughness: 0.5, ...o })); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const sph = (r, x, y, z, c, o = {}) => { const m = new THREE.Mesh(own(new THREE.SphereGeometry(r, 12, 10)), cmat(`p${c}${K(o)}`, c, { roughness: 0.6, ...o })); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const mug = (x, y, z, c) => { cyl(0.11, 0.1, 0.18, x, y + 0.09, z, c, { roughness: 0.35 }, 12); const t = new THREE.Mesh(own(new THREE.TorusGeometry(0.06, 0.018, 6, 10)), cmat(`p${c}`, c, { roughness: 0.4 })); t.position.set(x + 0.12, y + 0.09, z); g.add(t); };
    const books = (x, y, z, cols, rotY = 0) => { let yy = y; cols.forEach((c, i) => { const b = rb(0.62 - i * 0.04, 0.07, 0.44, x, yy + 0.035, z, c, 0.02); b.rotation.y = rotY + i * 0.18; yy += 0.07; }); };
    switch (f.kind) {
      case 'sofa': {
        rb(w, h * 0.5, d, 0, h * 0.25 + 0.08); rb(w, h * 0.9, d * 0.28, 0, h * 0.55 + 0.08, -d * 0.36); rb(w * 0.1, h * 0.75, d, -w / 2 + w * 0.05, h * 0.45 + 0.08, 0); rb(w * 0.1, h * 0.75, d, w / 2 - w * 0.05, h * 0.45 + 0.08, 0);
        rb(w * 0.4, 0.22, d * 0.62, -w * 0.22, h * 0.55 + 0.08, d * 0.08, 0x8294c8); rb(w * 0.4, 0.22, d * 0.62, w * 0.22, h * 0.55 + 0.08, d * 0.08, 0x8294c8);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.06, 0.05, 0.1, sx * (w / 2 - 0.15), 0.05, sz * (d / 2 - 0.15), 0x3a2614);
        const p1 = rb(0.62, 0.58, 0.2, -w * 0.38, h * 0.95, -d * 0.12, 0xe0a43a, 0.09); p1.rotation.set(-0.35, 0.3, 0.12);
        const p2 = rb(0.56, 0.52, 0.2, w * 0.36, h * 0.93, -d * 0.1, 0xd94f6b, 0.09, { bumpMap: T.weave, bumpScale: 1.2, roughness: 1 }); p2.rotation.set(-0.4, -0.25, -0.1);
        break;
      }
      case 'table': case 'desk': {
        const topH = 0.14;
        rb(w, topH, d, 0, h - topH / 2, 0, f.color, 0.05);
        rb(w - 0.5, 0.1, d - 0.5, 0, h - topH - 0.05, 0, 0x6e4a2a, 0.03); // travesaño
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(0.14, h - topH, 0.14, sx * (w / 2 - 0.15), (h - topH) / 2, sz * (d / 2 - 0.15), 0x6e4a2a, 0.03);
        if (f.kind === 'desk') {
          // notebook abierta mirando a la silla, taza, lapicero y papeles
          rb(0.95, 0.04, 0.62, 0.2, h + 0.02, 0.05, 0xb8bcc4, 0.02, { roughness: 0.3, metalness: 0.7 });
          const lid = rb(0.95, 0.62, 0.035, 0.2, h + 0.34, 0.33, 0x9da2ab, 0.02, { roughness: 0.3, metalness: 0.7 }); lid.rotation.x = -0.18;
          const logo = cyl(0.07, 0.07, 0.01, 0.2, h + 0.34, 0.355, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.7 }, 12); logo.rotation.x = Math.PI / 2 - 0.18;
          mug(-1.3, h, -0.2, 0xd94f6b);
          cyl(0.13, 0.13, 0.26, 1.7, h + 0.13, 0.25, 0x4a4f58, { roughness: 0.4 });
          for (const [px, c] of [[1.64, 0xffd23f], [1.72, 0x3c8fd6], [1.76, 0xd94f6b]]) { const pc = cyl(0.015, 0.015, 0.34, px, h + 0.4, 0.25, c); pc.rotation.z = (px - 1.7) * 3; }
          rb(0.55, 0.02, 0.4, -0.7, h + 0.01, 0.2, 0xfdf9ee, 0.005).rotation.y = 0.2; rb(0.5, 0.02, 0.38, -0.55, h + 0.03, 0.15, 0xf3ecd8, 0.005).rotation.y = -0.1;
        } else if (f.x < -5) { // living: libros y taza
          books(0.5, h, 0.1, [0x3c8fd6, 0xd94f6b, 0xe0a43a], 0.2); mug(-0.7, h, -0.1, 0xf5efe0);
          rb(0.3, 0.02, 0.3, -0.7, h + 0.011, -0.1, 0x8a5a33, 0.005);
        } else if (f.z < 0) { // cocina: frutero y platos
          cyl(0.5, 0.2, 0.22, 0, h + 0.11, 0, 0xf2efe6, { roughness: 0.3 }, 20);
          for (const [fx, fz, fy, c, r] of [[-0.15, 0, 0.3, 0xd9402f, 0.14], [0.14, 0.05, 0.3, 0xf08a1c, 0.15], [0, -0.14, 0.32, 0xf0d23a, 0.13], [0.05, 0.14, 0.34, 0x7bbf3a, 0.12]]) sph(r, fx, h + fy, fz, c, { roughness: 0.4 });
          for (const [px, pz] of [[-1.55, 0.65], [1.55, 0.65], [-1.55, -0.65], [1.55, -0.65]]) { cyl(0.28, 0.24, 0.03, px, h + 0.015, pz, 0xffffff, { roughness: 0.25 }, 18); }
        } else { // escritorio: florero
          cyl(0.16, 0.12, 0.34, 0.3, h + 0.17, 0, 0x4aa3c7, { roughness: 0.15, metalness: 0.1 });
          for (let i = 0; i < 5; i++) { const a = i * 1.25, st = cyl(0.01, 0.01, 0.4, 0.3 + Math.cos(a) * 0.05, h + 0.5, Math.sin(a) * 0.05, 0x3a8a4a); st.rotation.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3); sph(0.07, 0.3 + Math.cos(a) * 0.14, h + 0.7, Math.sin(a) * 0.14, flowerCols[i % 3], { roughness: 0.7 }); }
          books(-0.6, h, 0.1, [0x4fae7a, 0x8a5ad6], 0.4);
        }
        break;
      }
      case 'tv': {
        rb(w, 0.5, d, 0, 0.25, 0, 0x4a3f3a, 0.06, { map: T.wood, bumpMap: T.wood, bumpScale: 1.2, roughness: 0.5 });
        for (let i = -1; i <= 1; i++) rb(0.04, 0.36, 1.1, w / 2 + 0.005, 0.25, i * 1.3, 0x2f2723, 0.01);
        rb(0.1, 1.0, 3.2, 0, 1.0, 0, 0x14141a, 0.04, { roughness: 0.3, metalness: 0.4 });
        rb(0.16, 0.5, 0.5, 0, 0.55, 0, 0x14141a, 0.04);
        const scr = new THREE.Mesh(own(new THREE.PlaneGeometry(3.04, 0.92)), cmat('tvscr', 0x000000, { emissive: 0xffffff, emissiveIntensity: 0.9, emissiveMap: own(TX.tvScreen()), roughness: 0.2 }));
        scr.rotation.y = Math.PI / 2; scr.position.set(0.056, 1.0, 0); g.add(scr);
        const tl = new THREE.PointLight(0x9fc8ff, 9, 8, 2); tl.position.set(1.4, 1.0, 0); g.add(tl); lights.push({ l: tl, base: 9, seed: 1 });
        break;
      }
      case 'plant': {
        cyl(w * 0.42, w * 0.3, 0.6, 0, 0.3, 0, 0xb5651d, { roughness: 0.85 }, 18);
        cyl(w * 0.46, w * 0.46, 0.08, 0, 0.62, 0, 0xc4742a, { roughness: 0.85 }, 18);
        cyl(w * 0.4, w * 0.4, 0.02, 0, 0.64, 0, 0x3a2a1a, { roughness: 1 }, 14);
        const gcols = [0x2f9e5b, 0x3fae4f, 0x2a8a50, 0x4cbd62];
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4, up = 0.55 + (i % 4) * 0.16, rr = 0.08 + (i % 5) * 0.09;
          const l = new THREE.Mesh(leafGeo, cmat(`leaf${i % 4}`, gcols[i % 4], { roughness: 0.55 }));
          l.scale.set(0.9, 0.35, 2.0 + (i % 3) * 0.3);
          l.position.set(Math.cos(a) * rr, 0.9 + up * 0.55, Math.sin(a) * rr);
          l.rotation.set(-0.6 - (i % 3) * 0.25, -a + Math.PI / 2, 0);
          l.rotation.order = 'YXZ'; l.castShadow = true; g.add(l);
        }
        break;
      }
      case 'counter': {
        rb(w, h - 0.12, d - 0.06, 0, (h - 0.12) / 2 + 0.12, -0.03, 0xd9d4c7, 0.04, { roughness: 0.55 });
        rb(w, 0.12, d - 0.2, 0, 0.06, -0.03, 0x4a4540, 0.02);
        for (let i = 0; i < 6; i++) { const x = -w / 2 + 1 + i * 2; rb(1.7, 0.78, 0.04, x, 0.55, d / 2 - 0.05, 0xe8e2d2, 0.02, { roughness: 0.5 }); rb(0.3, 0.04, 0.05, x, 0.88, d / 2 - 0.015, 0xb9bec2, 0.015, { metalness: 0.9, roughness: 0.3 }); }
        rb(w, 0.1, d + 0.1, 0, h + 0.05, 0, 0x5b6770, 0.03, { roughness: 0.25, envMapIntensity: 1.3 });
        // pileta con grifo
        rb(1.5, 0.05, 0.8, 2.6, h + 0.1, 0.05, 0xaeb6bb, 0.02, { metalness: 0.9, roughness: 0.25 }); rb(1.3, 0.02, 0.6, 2.6, h + 0.125, 0.05, 0x2e3a42, 0.01, { metalness: 0.5, roughness: 0.2 });
        cyl(0.035, 0.035, 0.38, 2.6, h + 0.3, -0.35, 0xcfd6da, { metalness: 0.95, roughness: 0.2 }, 8);
        const sp = cyl(0.03, 0.03, 0.3, 2.6, h + 0.47, -0.2, 0xcfd6da, { metalness: 0.95, roughness: 0.2 }, 8); sp.rotation.x = Math.PI / 2;
        // cocina con hornallas
        rb(1.7, 0.04, 0.95, -2.4, h + 0.12, 0, 0x2c2f33, 0.02, { roughness: 0.2, metalness: 0.5 });
        for (const [bx, bz] of [[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]]) { const t = new THREE.Mesh(own(new THREE.TorusGeometry(0.15, 0.025, 6, 16)), cmat('burner', 0x111111, { roughness: 0.4 })); t.rotation.x = Math.PI / 2; t.position.set(-2.4 + bx, h + 0.15, bz); g.add(t); }
        cyl(0.2, 0.22, 0.2, -2.9, h + 0.24, -0.1, 0xb9bec2, { metalness: 0.85, roughness: 0.3 }, 14); cyl(0.2, 0.2, 0.02, -2.9, h + 0.34, -0.1, 0x8a9096, { metalness: 0.8, roughness: 0.3 }, 14);
        // frascos y tabla
        for (let i = 0; i < 3; i++) cyl(0.12, 0.12, 0.3 + i * 0.06, -0.2 + i * 0.35, h + 0.27 + i * 0.03, -0.3, [0xe8dfc8, 0xd9a05a, 0xc9d8c0][i], { roughness: 0.15, transparent: true, opacity: 0.85 }, 12);
        rb(0.7, 0.04, 0.45, 4.3, h + 0.12, 0.05, 0xb98550, 0.02);
        break;
      }
      case 'fridge':
        rb(w, h, d, 0, h / 2, 0, 0xdfe6ea, 0.1, { roughness: 0.25, metalness: 0.3, envMapIntensity: 1.2 });
        rb(w * 0.98, 0.03, 0.03, 0, h * 0.62, d / 2 + 0.003, 0x7d868c, 0.01);
        rb(0.06, 0.55, 0.07, w / 2 - 0.2, h * 0.8, d / 2 + 0.04, 0x8a9096, 0.02, { metalness: 0.9, roughness: 0.25 }); rb(0.06, 0.8, 0.07, w / 2 - 0.2, h * 0.38, d / 2 + 0.04, 0x8a9096, 0.02, { metalness: 0.9, roughness: 0.25 });
        for (const [mx, my, c] of [[-0.3, 1.3, 0xd94f6b], [-0.1, 1.45, 0x3c8fd6], [-0.25, 1.1, 0xffd23f]]) rb(0.12, 0.12, 0.02, mx, my, d / 2 + 0.012, c, 0.02);
        rb(0.4, 0.3, 0.01, 0.15, 1.25, d / 2 + 0.01, 0xfdf9ee, 0.003); // notita
        break;
      case 'bed': {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(0.3, 0.6, 0.3, sx * (w / 2 - 0.25), 0.3, sz * (d / 2 - 0.25), 0x7a5231, 0.05);
        rb(w, 0.2, d, 0, 0.7, 0, 0x7a5231, 0.06);
        rb(w * 0.96, 0.4, d * 0.78, 0, 1.0, d * 0.1, 0xf4f0fa, 0.15, { bumpMap: T.weave, bumpScale: 1, roughness: 1 });
        rb(w * 0.98, 0.44, d * 0.52, 0, 1.06, d * 0.22, 0xffffff, 0.15, { map: own(TX.quilt(f.color)), bumpMap: T.weave, bumpScale: 1, roughness: 1 });
        rb(w * 0.98, 0.1, d * 0.1, 0, 1.12, d * 0.46, 0xf4f0fa, 0.05, { roughness: 1 }); // doblez de la sábana
        rb(w, 1.0, 0.2, 0, 1.1, -d / 2 + 0.1, 0x7a5231, 0.06);
        rb(w * 0.96, 0.18, 0.12, 0, 1.55, -d / 2 + 0.1, 0x6a4524, 0.05);
        for (const sx of [-1, 1]) { const p = rb(w * 0.4, 0.26, 0.9, sx * w * 0.22, 1.37, -d * 0.36, 0xffffff, 0.12, { bumpMap: T.weave, bumpScale: 1, roughness: 1 }); p.rotation.x = -0.1; }
        const th = rb(w * 0.9, 0.14, 0.5, 0, 1.3, d * 0.34, 0xe0a43a, 0.06, { map: own(TX.plaid(0xe0a43a)), roughness: 1 }); th.rotation.x = 0.03; // manta doblada
        break;
      }
      case 'chair':
        rb(w, 0.14, d, 0, 0.5, 0, f.color, 0.04); rb(w * 0.9, 0.06, d * 0.9, 0, 0.58, 0, 0xd94f6b, 0.04, { bumpMap: T.weave, bumpScale: 1, roughness: 1 });
        rb(w, 0.7, 0.12, 0, 0.9, -d / 2 + 0.06, f.color, 0.04); for (const sx of [-0.3, 0, 0.3]) rb(0.06, 0.5, 0.06, sx * w, 0.95, -d / 2 + 0.06, 0x5a3a1e, 0.01);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(0.1, 0.45, 0.1, sx * (w / 2 - 0.1), 0.23, sz * (d / 2 - 0.1), 0x5a3a1e, 0.02);
        break;
      case 'bookcase': {
        rb(w, h, d, 0, h / 2, 0, f.color, 0.04);
        const cols = [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a, 0x8a5ad6, 0xf2efe6, 0x2f4858, 0xc4742a];
        const rng = mulberry32(f.z * 10 + 3);
        for (let r = 0; r < 4; r++) {
          rb(w * 1.02, 0.05, d * 1.05, 0, 0.12 + r * 0.4, 0.02, 0x5a3a1e, 0.01);
          let x = -w / 2 + 0.1;
          while (x < w / 2 - 0.25) { const bw = 0.12 + rng() * 0.16, bh = 0.24 + rng() * 0.12; const b = rb(bw, bh, 0.3, x + bw / 2, 0.15 + r * 0.4 + bh / 2, d / 2 + 0.02, cols[(rng() * 8) | 0], 0.02); if (rng() < 0.1) b.rotation.z = 0.2; x += bw + 0.01; }
        }
        break;
      }
      case 'lamp': {
        cyl(0.3, 0.34, 0.12, 0, 0.06, 0, 0x3a2e28, { roughness: 0.4, metalness: 0.4 }, 18);
        cyl(0.05, 0.05, 1.4, 0, 0.8, 0, 0x3a2e28, { roughness: 0.4, metalness: 0.4 }, 8);
        const sh = new THREE.Mesh(own(new THREE.CylinderGeometry(0.28, 0.46, 0.6, 20, 1, true)), mat(f.color, { emissive: f.color, emissiveIntensity: 0.7, side: THREE.DoubleSide, roughness: 1 })); sh.position.y = 1.7; g.add(sh);
        const bulb = new THREE.Mesh(own(new THREE.SphereGeometry(0.1, 10, 8)), cmat('bulb', 0xffffff, { emissive: 0xfff2c0, emissiveIntensity: 3 })); bulb.position.y = 1.65; g.add(bulb);
        const pl = new THREE.PointLight(0xffc880, 11, 9, 2); pl.position.y = 1.7; g.add(pl);
        break;
      }
      case 'dresser':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.06);
        for (let i = 0; i < 3; i++) { rb(w * 0.3, 0.26, 0.05, (i - 1) * w * 0.32, h * 0.5, d / 2, 0x9a6f40, 0.02); rb(0.1, 0.06, 0.06, (i - 1) * w * 0.32, h * 0.5, d / 2 + 0.04, 0xd8c79a, 0.02, { metalness: 0.9, roughness: 0.3 }); rb(w * 0.3, 0.26, 0.05, (i - 1) * w * 0.32, h * 0.2, d / 2, 0x9a6f40, 0.02); }
        cyl(0.17, 0.2, 0.34, -w * 0.3, h + 0.17, 0, 0x4aa3c7, { roughness: 0.15 });
        for (let i = 0; i < 4; i++) { const a = i * 1.6; sph(0.07, -w * 0.3 + Math.cos(a) * 0.1, h + 0.5 + Math.sin(a) * 0.05, Math.sin(a) * 0.08, flowerCols[i % 3]); }
        { const fr = rb(0.5, 0.4, 0.04, w * 0.25, h + 0.22, -0.2, 0x3a2614, 0.01); fr.rotation.x = -0.15; const ph = new THREE.Mesh(own(new THREE.PlaneGeometry(0.4, 0.3)), cmat('photo', 0xffffff, { map: own(TX.skyView()), roughness: 0.3 })); ph.position.set(w * 0.25, h + 0.22, -0.17); ph.rotation.x = -0.15; g.add(ph); }
        break;
      case 'beanbag': { const b = new THREE.Mesh(own(new THREE.SphereGeometry(w / 2, 24, 16)), cmat('bean', f.color, { roughness: 1, bumpMap: T.weave, bumpScale: 1.2 })); b.scale.y = 0.75; b.position.y = 0.4; b.castShadow = true; g.add(b); const dimp = new THREE.Mesh(own(new THREE.SphereGeometry(w * 0.26, 14, 8)), cmat('beandimple', 0x4a948b, { roughness: 1 })); dimp.scale.y = 0.3; dimp.position.y = 0.88; g.add(dimp); break; }
      case 'toybox': {
        rb(w, h, d, 0, h / 2, 0, f.color, 0.08, { roughness: 0.5 }); rb(w * 1.04, 0.1, d * 1.04, 0, h, 0, 0xf2c14e, 0.04, { roughness: 0.5 });
        for (const [x, c] of [[-0.4, 0xd94f6b], [0, 0x4fae7a], [0.4, 0x3c8fd6]]) { const st = rb(w * 0.26, h * 0.8, 0.02, x, h / 2, d / 2 + 0.01, c, 0.01); void st; }
        sph(0.28, 0.3, h + 0.28, 0, 0x3c8fd6, { roughness: 0.35 });
        for (const [x, z, c, r] of [[-0.3, 0.1, 0xd94f6b, 0.2], [-0.05, -0.15, 0xffd23f, 0.22]]) { const bl = rb(r * 1.5, r * 1.5, r * 1.5, x, h + 0.2, z, c, 0.03, { roughness: 0.5 }); bl.rotation.y = x * 3; }
        break;
      }
      case 'cabinet':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.05, { roughness: 0.4, metalness: 0.3 });
        for (let i = 0; i < 3; i++) { rb(w * 0.86, 0.26, 0.04, 0, 0.2 + i * 0.32, d / 2, 0x6c7880, 0.02, { metalness: 0.4, roughness: 0.4 }); rb(0.3, 0.05, 0.05, 0, 0.2 + i * 0.32, d / 2 + 0.04, 0xcfd6da, 0.02, { metalness: 0.9, roughness: 0.25 }); }
        mug(0, h, 0, 0x4fae7a);
        break;
      case 'pantry':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.06);
        for (let i = 0; i < 3; i++) { rb(0.04, h * 0.28, d * 0.8, w / 2, 0.45 + i * 0.6, 0, 0x8a7a5a, 0.01); for (let j = 0; j < 4; j++) cyl(0.07, 0.07, 0.18 + (j % 2) * 0.08, w / 2 + 0.07, 0.55 + i * 0.6 + (j % 2) * 0.04, -d * 0.32 + j * 0.2, [0xd94f6b, 0xe0a43a, 0x4fae7a, 0xf2efe6][(i + j) % 4], { roughness: 0.4 }, 10); }
        break;
      case 'nightstand':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.06); rb(w * 0.8, 0.26, 0.04, 0, h * 0.65, d / 2, 0x9a6f40, 0.02); rb(0.1, 0.05, 0.05, 0, h * 0.65, d / 2 + 0.03, 0xd8c79a, 0.02, { metalness: 0.9, roughness: 0.3 });
        cyl(0.17, 0.17, 0.04, -0.25, h + 0.02, -0.1, 0x3a2e28, { metalness: 0.4 }); cyl(0.03, 0.03, 0.32, -0.25, h + 0.2, -0.1, 0x3a2e28);
        { const sh = new THREE.Mesh(own(new THREE.CylinderGeometry(0.14, 0.22, 0.26, 14, 1, true)), mat(0xf5d98a, { emissive: 0xf5d98a, emissiveIntensity: 0.8, side: THREE.DoubleSide, roughness: 1 })); sh.position.set(-0.25, h + 0.45, -0.1); g.add(sh); }
        rb(0.22, 0.12, 0.14, 0.25, h + 0.06, 0.15, 0xd94f6b, 0.04);
        break;
      case 'wardrobe':
        rb(w, h, d, 0, h / 2, 0, f.color, 0.06); rb(w * 1.03, 0.1, d * 1.05, 0, h + 0.04, 0, 0x5a3a1e, 0.03);
        rb(0.03, h * 0.9, 0.03, 0, h / 2, d / 2 + 0.005, 0x3a2614, 0.01);
        for (const sx of [-1, 1]) { rb(w * 0.4, h * 0.82, 0.03, sx * w * 0.23, h / 2, d / 2 + 0.01, 0x8a5e38, 0.02); sph(0.05, sx * 0.14, h * 0.5, d / 2 + 0.06, 0xd8c79a, { metalness: 0.9, roughness: 0.3 }); }
        break;
      case 'armchair': {
        rb(w, h * 0.5, d, 0, h * 0.25, 0, f.color); rb(w, h * 0.95, d * 0.3, 0, h * 0.5, -d * 0.35, f.color); rb(w * 0.2, h * 0.7, d, -w * 0.4, h * 0.4, 0, f.color); rb(w * 0.2, h * 0.7, d, w * 0.4, h * 0.4, 0, f.color);
        rb(w * 0.56, 0.2, d * 0.58, 0, h * 0.55, d * 0.08, f.color, 0.12);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.06, 0.05, 0.1, sx * (w / 2 - 0.15), 0.05, sz * (d / 2 - 0.15), 0x3a2614);
        break;
      }
      case 'shelf': {
        rb(w, h, d, 0, h / 2, 0, f.color, 0.04);
        for (let i = 0; i < 4; i++) rb(w * 0.9, 0.22, 0.1, ((i * 13) % 7) / 7 * 1.6 - 0.9, 0.5 + (i % 3) * 0.4, d / 2, [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a][i], 0.02);
        for (let i = 0; i < 3; i++) rb(w * 0.96, 0.04, d * 1.02, 0, 0.35 + i * 0.4, 0.01, 0x5a3a1e, 0.01);
        cyl(0.12, 0.1, 0.3, 1.2, h + 0.15, 0, 0xd9594c, { roughness: 0.4 }); sph(0.16, 1.2, h + 0.42, 0, 0x3fae4f);
        books(-1.2, h, 0, [0x8a5ad6, 0xe0a43a], 0.1);
        break;
      }
      default: { const m = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), cmat(`p${f.color}`, f.color)); m.position.y = h / 2; g.add(m); }
    }
    g.position.set(f.x, 0, f.z);
    g.rotation.y = f.rot || 0;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  for (const f of FURNITURE) { scene.add(furniture(f)); if (!['plant', 'lamp'].includes(f.kind)) ao(f.x, f.z, f.w + 1.0, f.d + 1.0); else ao(f.x, f.z, f.w + 0.7, f.d + 0.7); }

  // ---------- decoración (no estorba) ----------
  const rug = (x, z, w, d, base, edge, ink, kind) => {
    const tex = own(TX.rugBump(base, edge, ink, kind));
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, d)), mat(0xffffff, { map: tex, bumpMap: tex, bumpScale: 1.6, roughness: 1 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.receiveShadow = true; scene.add(m);
    const sh = new THREE.Mesh(aoPlane, aoMat); sh.rotation.x = -Math.PI / 2; sh.scale.set(w + 0.5, d + 0.5, 1); sh.position.set(x, 0.012, z); scene.add(sh); // borde apoyado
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
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * 128, Math.random() * 80, 2, 2); } // pincelada
  }));
  const frameMat = mat(0x5a3a1e, { roughness: 0.45, map: T.wood });
  const goldMat = mat(0xc9a14a, { roughness: 0.35, metalness: 0.7 });
  const picture = (x, y, z, ry, w, h, kind) => {
    const gr = new THREE.Group();
    gr.add(box(frameMat, w + 0.16, h + 0.16, 0.08, 0, 0, 0, false));
    gr.add(box(goldMat, w + 0.06, h + 0.06, 0.09, 0, 0, 0, false));
    gr.add(box(trimWhite, w + 0.02, h + 0.02, 0.095, 0, 0, 0, false)); // paspartú
    const p = new THREE.Mesh(own(new THREE.PlaneGeometry(w - 0.12, h - 0.12)), mat(0xffffff, { map: paintTex(kind), roughness: 0.5 })); p.position.z = 0.05; gr.add(p);
    const gl = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), own(new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.02, metalness: 0, envMapIntensity: 2 }))); gl.position.z = 0.055; gr.add(gl);
    gr.position.set(x, y, z); gr.rotation.y = ry; scene.add(gr);
  };
  picture(-11.5, 1.0, -10.4, 0, 1.6, 0.9, 0); picture(-8.5, 1.0, -10.4, 0, 0.9, 0.9, 2);
  picture(-14.4, 1.0, 2.6, Math.PI / 2, 1.4, 0.9, 1); picture(-14.4, 1.05, 7.6, Math.PI / 2, 1.4, 0.9, 0);
  picture(14.4, 1.05, 4.5, -Math.PI / 2, 1.4, 0.9, 2);
  { // reloj de pared en la cocina
    const c = new THREE.Mesh(own(new THREE.CircleGeometry(0.36, 28)), mat(0xffffff, { map: own(TX.clockFace()), roughness: 0.4 }));
    c.position.set(14.44, 1.05, -1.1); c.rotation.y = -Math.PI / 2; scene.add(c);
  }
  { // ventana en el living, con cielo de día, cortinas y alféizar
    const gr = new THREE.Group();
    gr.add(box(trimWhite, 3.0, 1.0, 0.1, 0, 0, 0, false));
    const gl = new THREE.Mesh(own(new THREE.PlaneGeometry(2.8, 0.84)), mat(0xffffff, { emissive: 0xffffff, emissiveMap: own(TX.skyView()), map: own(TX.skyView()), emissiveIntensity: 0.55, roughness: 0.1 })); gl.position.z = 0.06; gr.add(gl);
    gr.add(box(trimWhite, 0.06, 0.88, 0.04, 0, 0, 0.08, false)); gr.add(box(trimWhite, 2.84, 0.06, 0.04, 0, 0, 0.08, false));
    gr.add(box(trimWhite, 3.3, 0.06, 0.28, 0, -0.55, 0.1, false)); // alféizar
    gr.add(box(trimMat, 3.7, 0.05, 0.05, 0, 0.62, 0.3, false)); // barral
    const curtGeo = own(new THREE.PlaneGeometry(0.9, 1.2, 18, 1));
    const cp = curtGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) cp.setZ(i, 0.05 * Math.sin(cp.getX(i) * 22));
    curtGeo.computeVertexNormals();
    const curtMat = mat(0xd96a7a, { side: THREE.DoubleSide, roughness: 1, bumpMap: T.weave, bumpScale: 0.5 });
    for (const sx of [-1, 1]) { const c = new THREE.Mesh(curtGeo, curtMat); c.position.set(sx * 1.6, -0.05, 0.22); c.castShadow = true; gr.add(c); }
    gr.position.set(-3.8, 0.95, -10.4); scene.add(gr);
  }
  { // objetos que tapan escondites (hay uno en cada escondite posible, tenga o no un almohadón)
    const rbm = (w, h, d, c, r = 0.1, o = {}) => { const m = new THREE.Mesh(own(new RoundedBoxGeometry(w, h, d, 3, r)), mat(c, o)); m.castShadow = true; m.receiveShadow = true; return m; };
    SPOTS.forEach((s, i) => {
      const gr = new THREE.Group();
      if (s.cover === 'box') {
        const b = rbm(COVER_SIZE, 1.2, COVER_SIZE, 0xffffff, 0.05, { map: T.cardboard, bumpMap: T.cardboard, bumpScale: 1, roughness: 0.95 }); b.position.y = 0.6; gr.add(b);
        const tape = rbm(0.35, 0.04, COVER_SIZE + 0.02, 0xe8d3a0, 0.01, { roughness: 0.3 }); tape.position.y = 1.22; gr.add(tape);
        const seam = rbm(0.03, 0.03, COVER_SIZE - 0.02, 0x6a4520, 0.005); seam.position.y = 1.215; seam.position.x = 0.2; gr.add(seam);
        gr.rotation.y = (i % 3 - 1) * 0.08;
      } else if (s.cover === 'blanket') {
        const cols = [0xd94f6b, 0x3c8fd6, 0xe0a43a, 0x4fae7a];
        const c = cols[i % 4], pm = mat(0xffffff, { map: own(TX.plaid(c)), bumpMap: T.weave, bumpScale: 1, roughness: 1 });
        const b = new THREE.Mesh(own(new RoundedBoxGeometry(COVER_SIZE, 0.7, COVER_SIZE, 3, 0.3)), pm); b.position.y = 0.35; b.castShadow = true; b.receiveShadow = true; gr.add(b);
        const lump = new THREE.Mesh(own(new THREE.SphereGeometry(0.7, 16, 10)), pm); lump.scale.y = 0.55; lump.position.set(0.1, 0.72, -0.1); lump.castShadow = true; gr.add(lump);
        const lump2 = new THREE.Mesh(own(new THREE.SphereGeometry(0.5, 14, 8)), pm); lump2.scale.set(1.2, 0.4, 0.8); lump2.position.set(-0.45, 0.62, 0.35); lump2.rotation.y = 0.6; lump2.castShadow = true; gr.add(lump2);
        const fr = rbm(COVER_SIZE * 0.96, 0.05, 0.12, 0xf5efe0, 0.02, { roughness: 1 }); fr.position.set(0, 0.35, COVER_SIZE / 2 + 0.01); gr.add(fr); // flecos
        gr.rotation.y = (i % 5 - 2) * 0.12;
      } else if (s.cover === 'basket') {
        const wm = mat(0xffffff, { map: T.wicker, bumpMap: T.wicker, bumpScale: 1.6, roughness: 1 });
        const b = new THREE.Mesh(own(new THREE.CylinderGeometry(1.0, 0.85, 1.1, 24, 1, true)), wm); b.material.side = THREE.DoubleSide; b.position.y = 0.55; b.castShadow = true; gr.add(b);
        const rim = new THREE.Mesh(own(new THREE.TorusGeometry(1.0, 0.07, 8, 28)), mat(0xa57a3e, { roughness: 0.9 })); rim.rotation.x = Math.PI / 2; rim.position.y = 1.1; gr.add(rim);
        const bot = new THREE.Mesh(own(new THREE.CylinderGeometry(0.85, 0.85, 0.05, 20)), wm); bot.position.y = 0.03; gr.add(bot);
        const tcol = [0xf5efe0, 0xe9f0f5][i % 2];
        const towel = new THREE.Mesh(own(new THREE.SphereGeometry(0.95, 18, 10)), mat(tcol, { roughness: 1, bumpMap: T.weave, bumpScale: 1.5 })); towel.scale.y = 0.5; towel.position.y = 1.1; towel.castShadow = true; gr.add(towel);
        const th = new THREE.Mesh(own(new THREE.TorusGeometry(0.97, 0.05, 6, 20, Math.PI)), mat(0xa57a3e, { roughness: 0.9 })); th.position.y = 1.1; th.rotation.y = Math.PI / 2; gr.add(th);
        const thread = new THREE.Mesh(own(new THREE.TorusGeometry(0.9, 0.03, 6, 20)), mat(0xd94f6b, { roughness: 0.9 })); thread.rotation.x = Math.PI / 2; thread.position.y = 0.72; gr.add(thread);
      } else return;
      gr.position.set(s.x, 0, s.z);
      scene.add(gr);
      ao(s.x, s.z, COVER_SIZE + 0.9, COVER_SIZE + 0.9);
    });
  }
  { // cama de perro, platos y juguetes
    const bedDog = new THREE.Group();
    const bm = mat(0xc77d4a, { bumpMap: T.weave, bumpScale: 1.5, roughness: 1 });
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(1.0, 0.28, 12, 28)), bm); ring.rotation.x = Math.PI / 2; ring.position.y = 0.28; bedDog.add(ring);
    const pad = new THREE.Mesh(own(new THREE.CylinderGeometry(1.0, 1.0, 0.18, 28)), mat(0xffffff, { map: own(TX.pawPad()), roughness: 1, bumpMap: T.weave, bumpScale: 0.8 })); pad.position.y = 0.09; bedDog.add(pad);
    bedDog.position.set(-3.2, 0, 3.9); bedDog.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(bedDog);
    ao(-3.2, 3.9, 3.4, 3.4);
    const bowl = (x, z, c, content, cc) => {
      const b = new THREE.Mesh(own(new THREE.CylinderGeometry(0.4, 0.3, 0.2, 20)), mat(c, { roughness: 0.25 })); b.position.set(x, 0.1, z); b.castShadow = true; scene.add(b);
      const rm = new THREE.Mesh(own(new THREE.TorusGeometry(0.4, 0.03, 6, 20)), mat(0xdfe3e6, { roughness: 0.2, metalness: 0.7 })); rm.rotation.x = Math.PI / 2; rm.position.set(x, 0.2, z); scene.add(rm);
      const fill = new THREE.Mesh(own(new THREE.CylinderGeometry(0.34, 0.33, 0.02, 18)), mat(cc, content === 'water' ? { roughness: 0.03, transparent: true, opacity: 0.8, metalness: 0.1 } : { roughness: 0.9 })); fill.position.set(x, content === 'water' ? 0.16 : 0.2, z); scene.add(fill);
      if (content === 'food') for (let i = 0; i < 14; i++) { const k = new THREE.Mesh(own(new THREE.SphereGeometry(0.05, 6, 5)), mat(0x8a5a2a, { roughness: 0.9 })); k.position.set(x + Math.cos(i * 2.4) * (0.05 + (i % 4) * 0.06), 0.23 + (i % 3) * 0.02, z + Math.sin(i * 2.4) * (0.05 + (i % 4) * 0.06)); scene.add(k); }
      ao(x, z, 1.3, 1.3);
    };
    bowl(3.3, -8.3, 0xd94f6b, 'food', 0x6a4a2a); bowl(4.3, -8.3, 0x3c8fd6, 'water', 0x9fd8ff);
    const ball = new THREE.Mesh(own(new THREE.SphereGeometry(0.3, 18, 14)), mat(0xffffff, { map: own(TX.ballTex()), roughness: 0.95, bumpMap: T.weave, bumpScale: 1.2 })); ball.position.set(-12.0, 0.3, -1.6); ball.castShadow = true; scene.add(ball); ao(-12.0, -1.6, 1.1, 1.1);
    const bone = new THREE.Group();
    const boneMat = mat(0xf5efe0, { roughness: 0.55 });
    const shaft = new THREE.Mesh(own(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 10)), boneMat); shaft.rotation.z = Math.PI / 2; bone.add(shaft);
    for (const sx of [-1, 1]) for (const sz of [-0.1, 0.1]) { const k = new THREE.Mesh(own(new THREE.SphereGeometry(0.14, 10, 8)), boneMat); k.position.set(sx * 0.32, 0, sz); bone.add(k); }
    bone.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    bone.position.set(1.2, 0.14, 3.6); bone.rotation.y = 0.6; scene.add(bone); ao(1.2, 3.6, 1.3, 1.0);
    // pelotita de lana y calcetín tirado
    const sock = new THREE.Mesh(own(new RoundedBoxGeometry(0.7, 0.14, 0.26, 3, 0.07)), mat(0xe0a43a, { bumpMap: T.weave, bumpScale: 1.2, roughness: 1 })); sock.position.set(-8.9, 0.07, 2.2); sock.rotation.y = 0.8; sock.castShadow = true; scene.add(sock);
  }
  // motas de polvo flotando en el aire
  const DUST = 160;
  const dustPos = new Float32Array(DUST * 3), dustVel = [];
  for (let i = 0; i < DUST; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 34; dustPos[i * 3 + 1] = 0.4 + Math.random() * 6; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 22; dustVel.push([(Math.random() - 0.5) * 0.25, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.25]); }
  const dustGeo = own(new THREE.BufferGeometry()); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMap = own(TX.softDot([[0, 'rgba(255,248,230,.9)'], [0.5, 'rgba(255,240,210,.35)'], [1, 'rgba(255,240,210,0)']]));
  const dust = new THREE.Points(dustGeo, own(new THREE.PointsMaterial({ map: dustMap, size: 0.2, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })));
  dust.frustumCulled = false; scene.add(dust);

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
  const seed = (Math.random() * 2 ** 31) | 0;
  const hunt = createHunt(seed);
  const items = pickItems(seed);
  // almohadón hinchado: más grueso en el centro y con las puntas apenas fruncidas
  const cushGeo = own(new RoundedBoxGeometry(1.6, 0.6, 1.6, 8, 0.24));
  {
    const p = cushGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.min(1, Math.max(Math.abs(x), Math.abs(z)) / 0.8);
      p.setY(i, p.getY(i) * (1.25 - 0.55 * r * r));
      const pinch = 1 - 0.07 * Math.abs(x * z) / 0.64;
      p.setX(i, x * pinch); p.setZ(i, z * pinch);
    }
    p.needsUpdate = true;
  }
  const tuftGeo = own(new THREE.SphereGeometry(0.1, 10, 8));
  const tasselGeo = own(new THREE.ConeGeometry(0.07, 0.22, 8));
  const sparkTex = own(canvasTexture(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,230,120,.8)'); grd.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  }));
  const views = hunt.cushions.map((c) => {
    const f = FABRICS[c.style];
    const ft = own(TX.cushionFabric(f));
    const m = mat(0xffffff, { map: ft, bumpMap: T.weave, bumpScale: 1.2, roughness: 0.95 });
    const g = new THREE.Group();
    const body = new THREE.Mesh(cushGeo, m);
    body.position.y = 0.3;
    body.castShadow = true;
    g.add(body);
    const tufts = [];
    const inkMat = mat(new THREE.Color(f.ink), { roughness: 0.8 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const t = new THREE.Mesh(tasselGeo, inkMat); t.position.set(sx * 0.8, 0.27, sz * 0.8); t.rotation.set(sz * 1.2, 0, -sx * 1.2); g.add(t); tufts.push(t);
    }
    for (const sy of [1, -1]) { const b = new THREE.Mesh(tuftGeo, mat(new THREE.Color(f.base).multiplyScalar(0.7), { roughness: 0.6 })); b.position.set(0, 0.3 + sy * 0.33, 0); b.scale.y = 0.6; g.add(b); tufts.push(b); }
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = 0; // derecho, para que quede tapado por el mueble
    scene.add(g);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.set(2.6, 2.6, 1);
    sp.position.set(c.x, c.y + 1.2, c.z);
    scene.add(sp);
    return { c, g, body, tufts, sp, shake: 0, fabric: f };
  });

  // objetos sueltos: huesitos, rayo turbo y nariz
  const boneMat = mat(0xf6efe0, { roughness: 0.5 });
  const boneShaft = own(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 10));
  const boneKnob = own(new THREE.SphereGeometry(0.17, 12, 10));
  const emojiTex = (ch) => own(canvasTexture(128, 128, (g) => { g.font = '92px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 64, 70); }));
  const fxTex = { turbo: emojiTex('⚡'), nose: emojiTex('👃') };
  const glowTex = own(TX.softDot([[0, 'rgba(255,240,150,.9)'], [0.5, 'rgba(255,220,90,.35)'], [1, 'rgba(255,210,60,0)']]));
  const itemViews = items.map((it) => {
    const g = new THREE.Group();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    glow.scale.set(2.2, 2.2, 1); glow.position.y = 0.05;
    g.add(glow);
    let body;
    if (it.kind === 'bone') {
      body = new THREE.Group();
      const sh = new THREE.Mesh(boneShaft, boneMat); sh.rotation.z = Math.PI / 2; body.add(sh);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const k = new THREE.Mesh(boneKnob, boneMat); k.position.set(sx * 0.38, 0, sz * 0.1); body.add(k); }
      body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    } else {
      body = new THREE.Sprite(new THREE.SpriteMaterial({ map: fxTex[it.kind], transparent: true, depthWrite: false }));
      body.scale.set(1.5, 1.5, 1);
    }
    g.add(body);
    g.position.set(it.x, 0, it.z);
    scene.add(g);
    return { it, g, body, glow };
  });

  // plumas / relleno: hojitas con forma de pluma
  const MAXP = 700;
  const pGeo = own(new THREE.PlaneGeometry(0.4, 0.2));
  const pMat = own(new THREE.MeshBasicMaterial({ map: own(TX.featherTex()), side: THREE.DoubleSide, transparent: true, alphaTest: 0.25, depthWrite: false }));
  const pMesh = new THREE.InstancedMesh(pGeo, pMat, MAXP);
  pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pMesh.frustumCulled = false;
  scene.add(pMesh);
  const parts = [];
  const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tS = new THREE.Vector3(), tP = new THREE.Vector3(), tC = new THREE.Color();
  function burst(x, y, z, n, colors, power = 4, life = 6) {
    for (let i = 0; i < n && parts.length < MAXP; i++) {
      const a = Math.random() * Math.PI * 2, sp = (0.3 + Math.random()) * power;
      parts.push({ x, y, z, vx: Math.cos(a) * sp, vy: 2 + Math.random() * power, vz: Math.sin(a) * sp, r: Math.random() * 6, life, max: life, c: colors[(Math.random() * colors.length) | 0], s: 0.7 + Math.random() * 0.9, w: 3 + Math.random() * 4 });
    }
  }
  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      if (p.y > 0.04) {
        p.vy -= 4.5 * dt; // las plumas caen despacio
        if (p.vy < -1.1) p.vy = -1.1; // velocidad límite: planean
        p.vx *= 1 - dt * 1.4; p.vz *= 1 - dt * 1.4;
        p.x += (p.vx + Math.sin(p.r * 1.3) * 0.5) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(p.r * 1.1) * 0.5) * dt;
        p.r += dt * p.w;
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

  // nubecitas de polvo al morder (sprites que crecen y se desvanecen)
  const puffTex = own(TX.softDot([[0, 'rgba(235,225,205,.85)'], [0.6, 'rgba(220,208,185,.4)'], [1, 'rgba(220,208,185,0)']]));
  const puffs = [];
  function puff(x, y, z, size = 1.4, n = 3) {
    for (let i = 0; i < n; i++) {
      let p = puffs.find((q) => q.life <= 0);
      if (!p) { if (puffs.length >= 24) return; p = { sp: new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })), life: 0, max: 1, size: 1, vx: 0, vz: 0 }; scene.add(p.sp); puffs.push(p); }
      p.life = p.max = 0.9 + Math.random() * 0.5; p.size = size * (0.7 + Math.random() * 0.6);
      p.vx = (Math.random() - 0.5) * 2.2; p.vz = (Math.random() - 0.5) * 2.2;
      p.sp.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.6);
      p.sp.visible = true;
    }
  }
  function updatePuffs(dt) {
    for (const p of puffs) {
      if (p.life <= 0) { p.sp.visible = false; continue; }
      p.life -= dt;
      const k = 1 - Math.max(0, p.life) / p.max;
      p.sp.scale.setScalar(p.size * (0.5 + k * 1.6));
      p.sp.material.opacity = Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.7 * (1 - k * 0.3);
      p.sp.position.x += p.vx * dt * (1 - k); p.sp.position.z += p.vz * dt * (1 - k); p.sp.position.y += dt * 0.6;
    }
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
    <div class="hud-extra" style="display:flex;gap:14px;align-items:baseline;flex-wrap:wrap;margin-top:6px;font-weight:700;text-shadow:0 1px 3px #0009,0 0 8px #0005">
      <span><span data-pts style="font-size:26px">0</span> <small>puntos</small></span>
      <span data-combo style="color:#ffd23f"></span>
      <span data-fx style="color:#7be0ff"></span>
    </div>
    <div data-arrow style="position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;opacity:0"><div style="position:absolute;left:-18px;top:-130px;font-size:36px;line-height:36px;width:36px;text-align:center;color:#ff0068;text-shadow:0 0 10px #000a">▲</div></div>
    <div data-toasts style="position:absolute;left:0;right:0;top:34%;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none"></div>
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
  let t = 0, elapsed = 0, doneTimer = 0, raf = 0, exiting = false, newRecord = false, lunge = 0, camShake = 0, stepT = 0;
  let best = loadBest(BEST_KEY);
  let bestScore = loadBest(SCORE_KEY), newScoreRecord = false, bonusPts = 0;
  const sc = newScore();
  let turboT = 0, noseT = 0;
  if (!document.getElementById('house-toast-css')) {
    const st = document.createElement('style');
    st.id = 'house-toast-css';
    st.textContent = '@keyframes house-toast{0%{opacity:0;transform:translateY(10px) scale(.8)}15%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(-26px)}}';
    document.head.appendChild(st);
  }
  function toast(text, color = '#fff') {
    const box = $('[data-toasts]');
    const el = document.createElement('span');
    el.textContent = text;
    el.style.cssText = `font-size:24px;font-weight:800;color:${color};text-shadow:0 2px 6px #000b;animation:house-toast 1.4s ease-out forwards`;
    box.appendChild(el);
    setTimeout(() => el.remove(), 1450);
    while (box.children.length > 4) box.firstChild.remove();
  }
  function gain(base, x, z) {
    const m = multOf(sc.combo);
    const g = addPoints(sc, base);
    if (m > 1 && multOf(sc.combo) > m) { toast(`x${multOf(sc.combo)}`, '#ffd23f'); }
    return g;
  }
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
    const pts = gain(r.result === 'bite' ? ITEM_CFG.biteScore : ITEM_CFG.ripScore);
    if (r.result === 'bite') {
      v.shake = 0.35;
      camShake = Math.max(camShake, 0.12);
      audio.play('tug');
      burst(r.cushion.x, r.cushion.y + 0.7, r.cushion.z, 14, [0xffffff, 0xfff6dc], 2.8, 4.5);
      puff(r.cushion.x, r.cushion.y + 0.5, r.cushion.z, 1.2, 2);
    } else {
      audio.play('rip');
      toast(`+${pts}`, '#ffffff');
      if (sc.combo >= 4) { toast('¡Racha!', '#ff7ab0'); audio.play('cheer'); }
      const cols = [0xffffff, 0xfff6dc, 0xfffbe8, new THREE.Color(v.fabric.base).getHex()];
      burst(r.cushion.x, r.cushion.y + 0.7, r.cushion.z, 110, cols, 5.5, 9);
      puff(r.cushion.x, r.cushion.y + 0.6, r.cushion.z, 2.2, 6);
      camShake = 0.4;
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
    bonusPts = timeBonus(elapsed);
    sc.score += bonusPts;
    newScoreRecord = sc.score > bestScore;
    if (newScoreRecord) { bestScore = sc.score; saveBest(SCORE_KEY, bestScore); }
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
    if (state === 'playing') {
      elapsed += dt;
      tickScore(sc, dt);
      turboT = Math.max(0, turboT - dt);
      noseT = Math.max(0, noseT - dt);
    }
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
    const spd = SPEED * (turboT > 0 ? ITEM_CFG.turboMul : 1);
    vel.x += ((ix / len) * spd - vel.x) * k;
    vel.z += ((iz / len) * spd - vel.z) * k;
    [pos.x, pos.z] = moveDog(pos.x, pos.z, pos.x + vel.x * dt, pos.z + vel.z * dt, yaw);
    const sp = Math.hypot(vel.x, vel.z);
    if (state === 'playing') {
      const it = collect(items, pos.x, pos.z);
      if (it) {
        if (it.kind === 'bone') { const g = gain(ITEM_CFG.boneScore); toast(`+${g}`, '#fff3c4'); audio.play('bone'); }
        else if (it.kind === 'turbo') { turboT = ITEM_CFG.turboTime; toast('¡Turbo!', '#ffe14d'); audio.play('power'); }
        else { noseT = ITEM_CFG.noseTime; toast('¡Olfato!', '#7be0ff'); audio.play('power'); }
        burst(it.x, 0.8, it.z, 18, [0xffffff, 0xffe27a, 0xffd23f], 2.5, 3);
      }
    }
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
      const sq = v.shake / 0.35; // aplastón al morder
      v.body.scale.set(1 + 0.1 * sq, 1 - 0.28 * sq, 1 + 0.1 * sq);
      // destello cuando doggy está cerca: más fuerte cuanto más caliente
      const d = Math.hypot(v.c.x - pos.x, v.c.z - pos.z);
      v.sp.material.opacity = d < 5 ? Math.min(1, (5 - d) / 3) * (0.55 + Math.sin(t * 5 + v.c.id) * 0.25) : 0;
      v.sp.position.y = v.c.y + 1.2 + Math.sin(t * 2.5 + v.c.id) * 0.12;
    });
    for (const iv of itemViews) {
      iv.g.visible = !iv.it.taken;
      if (iv.it.taken) continue;
      iv.body.position.y = 0.9 + Math.sin(t * 3 + iv.it.id) * 0.2;
      if (iv.it.kind === 'bone') iv.body.rotation.y = t * 1.6 + iv.it.id;
      iv.glow.material.opacity = 0.55 + Math.sin(t * 4 + iv.it.id) * 0.25;
    }
    if (turboT > 0 && sp > 2 && Math.random() < dt * 14) puff(pos.x - vel.x * 0.1, 0.3, pos.z - vel.z * 0.1, 0.9, 1);
    updateParticles(dt);
    updatePuffs(dt);
    camShake = Math.max(0, camShake - dt);
    // la tele titila apenas
    for (const L of lights) L.l.intensity = L.base * (0.9 + 0.1 * Math.sin(t * 7 + L.seed) * Math.sin(t * 2.3));
    // motas de polvo: derivan y se reciclan alrededor de la cámara
    {
      const a = dustGeo.attributes.position, ar = a.array;
      for (let i = 0; i < DUST; i++) {
        const v = dustVel[i], j = i * 3;
        ar[j] += (v[0] + Math.sin(t * 0.5 + i) * 0.1) * dt; ar[j + 1] += v[1] * dt; ar[j + 2] += (v[2] + Math.cos(t * 0.4 + i) * 0.1) * dt;
        if (ar[j] - cam.x > 17) ar[j] -= 34; else if (ar[j] - cam.x < -17) ar[j] += 34;
        if (ar[j + 2] - cam.z > 11) ar[j + 2] -= 22; else if (ar[j + 2] - cam.z < -11) ar[j + 2] += 22;
        if (ar[j + 1] > 6.5) ar[j + 1] = 0.3;
      }
      a.needsUpdate = true;
    }
    // pasitos
    if (state === 'playing' && sp > 1.5) { stepT -= dt * (sp / SPEED); if (stepT <= 0) { stepT = 0.2; audio.play('step'); } } else stepT = 0;

    // cámara: sigue a doggy desde arriba y un poco atrás
    const kx = 1 - Math.exp(-dt * 4);
    cam.x += (Math.max(-HALF.x + 7, Math.min(HALF.x - 7, pos.x)) - cam.x) * kx;
    cam.z += (Math.max(-HALF.z + 3.5, Math.min(HALF.z - 3.5, pos.z)) - cam.z) * kx;
    const cs = camShake > 0 ? camShake * 0.5 : 0;
    camera.position.set(cam.x + (Math.random() - 0.5) * cs, 13.5 + (Math.random() - 0.5) * cs, cam.z + 8);
    camera.lookAt(cam.x, 0, cam.z - 0.5);
    renderer.render(scene, camera);
    updateHud(heat);
    updateExtras();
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

  let lastX = '';
  function updateExtras() {
    const m = multOf(sc.combo);
    const sig = `${sc.score}|${sc.combo > 0 ? m : 0}|${Math.ceil(turboT)}|${Math.ceil(noseT)}`;
    if (sig !== lastX) {
      lastX = sig;
      $('[data-pts]').textContent = String(sc.score);
      $('[data-combo]').textContent = sc.combo > 1 ? `🔥 x${m} · ${sc.combo}` : '';
      const fx = [];
      if (turboT > 0) fx.push(`⚡ ${Math.ceil(turboT)}s`);
      if (noseT > 0) fx.push(`👃 ${Math.ceil(noseT)}s`);
      $('[data-fx]').textContent = fx.join('  ');
    }
    const ar = $('[data-arrow]');
    const c = noseT > 0 && state === 'playing' ? nearestCushion(hunt, pos.x, pos.z) : null;
    if (c) { ar.style.opacity = '0.9'; ar.style.transform = `rotate(${Math.atan2(c.x - pos.x, -(c.z - pos.z))}rad)`; } else ar.style.opacity = '0';
  }

  let lastHud = '';
  function updateHud(heat) {
    const sig = `${state}|${sc.score}|${hunt.ripped}|${Math.floor(elapsed)}|${best}|${newRecord}|${heat.level}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = `${hunt.ripped}/${hunt.total}`;
    $('[data-time]').textContent = `⏱ ${fmt(elapsed)}`;
    $('[data-best]').textContent = best ? `🏆 Mejor ${fmt(best)}` : '';
    $('[data-temp]').textContent = { hot: '🔥 ¡Caliente!', warm: '🌤 Tibio', cold: '❄️ Frío', done: '' }[heat.level];
    let msg = '';
    if (state === 'ready') msg = `<h1>Almohadones</h1><p>Hay ${hunt.total} almohadones escondidos por la casa. ¡Encontralos y rompelos!</p><p class="dim">Recorré los cuatro ambientes: cuando estés cerca se ve un destello y el marcador se pone "caliente".</p><p class="dim">Juntá huesitos, rayos turbo y narices; las mordidas seguidas hacen combo y suman más puntos.</p><p class="dim">Apretá una flecha para empezar</p>`;
    else if (state === 'done') msg = `<h1>${newRecord && best ? '¡Nuevo mejor tiempo!' : '¡Casa hecha un desastre!'}</h1><p>${hunt.total} almohadones · ${fmt(elapsed)}${best ? ` · mejor ${fmt(best)}` : ''}</p><p><span>Puntos</span> <b>${sc.score}</b>${bonusPts ? ` · <span>bonus de tiempo</span> <b>+${bonusPts}</b>` : ''}</p><p><span>${newScoreRecord ? '¡Récord de puntos!' : 'Récord de puntos'}</span> <b>${bestScore}</b></p>`;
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
  if (import.meta.env.DEV) window.__house = { hunt, items, pos, get state() { return state; }, act, begin };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      disposables.forEach((o) => o.dispose?.());
      views.forEach((v) => v.sp.material.dispose());
      puffs.forEach((p) => p.sp.material.dispose());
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
