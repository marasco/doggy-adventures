import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { angleAt } from './physics.js';
import { createSky } from '../../shared/sky.js';
import { canvasTexture, noiseTexture, bumpTexture } from '../../shared/quality.js';

const DEPTH = 6; // profundidad de cada edificio
const ZC = -1; // centro en z (el perro corre en z = 0.5)
const FZ = ZC + DEPTH / 2; // plano de la fachada (z = 2)
const BOTTOM = -2; // la caja se hunde bajo la calle para que no se vea el pivote
const TILE = 2; // metros que cubre una repetición de la textura de pared

const rngFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

// ---------------------------------------------------------------------------------------------
// Constructor de geometría fusionada: acumula cajas/cilindros/etc. con color por vértice en UN buffer.
// ---------------------------------------------------------------------------------------------
const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  quad: new THREE.PlaneGeometry(1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12, 1),
  cone: new THREE.ConeGeometry(1, 1, 12, 1),
  sph: new THREE.SphereGeometry(1, 10, 7),
  dish: new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
};
const colorCache = new Map();
function rgb(c) {
  let v = colorCache.get(c);
  if (!v) {
    const col = new THREE.Color(c);
    v = [col.r, col.g, col.b];
    colorCache.set(c, v);
  }
  return v;
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Matrix3();
const _v = new THREE.Vector3();

class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
    this.n = 0;
  }
  add(geo, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _n.getNormalMatrix(_m);
    const P = geo.attributes.position;
    const N = geo.attributes.normal;
    const [r, g, b] = rgb(color);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      this.col.push(r, g, b);
    }
    const I = geo.index;
    for (let j = 0; j < I.count; j++) this.idx.push(I.getX(j) + this.n);
    this.n += P.count;
  }
  box(x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    this.add(UNIT.box, x, y, z, sx, sy, sz, color, rx, ry, rz);
  }
  quad(x, y, z, sx, sy, color) {
    this.add(UNIT.quad, x, y, z, sx, sy, 1, color);
  }
  cyl(x, y, z, r, h, color, rx = 0, rz = 0) {
    this.add(UNIT.cyl, x, y, z, r, h, r, color, rx, 0, rz);
  }
  build() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}

// ---------------------------------------------------------------------------------------------
// Texturas y materiales compartidos (caché): se crean la primera vez y se reutilizan en todos los edificios.
// ---------------------------------------------------------------------------------------------
const PALETTES = [
  { kind: 'brick', color: '#a8573f' },
  { kind: 'plaster', color: '#e3d3b8' },
  { kind: 'plaster', color: '#c9d6df' },
  { kind: 'brick', color: '#b77a58' },
  { kind: 'plaster', color: '#e5bfa8' },
  { kind: 'concrete', color: '#b5b4b0' },
  { kind: 'plaster', color: '#c3d1b6' },
  { kind: 'plaster', color: '#d9d3e4' },
  { kind: 'concrete', color: '#a7a9ae' },
  { kind: 'plaster', color: '#e9dcc0' },
  { kind: 'brick', color: '#8f4f3e' },
];

function speckle(g, w, h, n, rnd, lightA = 0.1, darkA = 0.14) {
  for (let i = 0; i < n; i++) {
    const light = rnd() < 0.5;
    g.fillStyle = light ? `rgba(255,255,255,${rnd() * lightA})` : `rgba(0,0,0,${rnd() * darkA})`;
    const s = rnd() < 0.2 ? 2 : 1;
    g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), s, s);
  }
}
function softBlobs(g, w, h, n, rnd, maxA) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 18 + rnd() * 50;
    const dark = rnd() < 0.55;
    const a = rnd() * maxA;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const c = dark ? '0,0,0' : '255,255,255';
    grad.addColorStop(0, `rgba(${c},${a})`);
    grad.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// Textura de color de una pared (tileable). El relieve (bump) lo comparten las paredes del mismo tipo.
function wallTexture(kind, color, seed) {
  const rnd = rngFrom(seed);
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      const base = new THREE.Color(color);
      g.fillStyle = kind === 'brick' ? '#b9b1a3' : color; // el mortero de fondo
      g.fillRect(0, 0, w, h);
      if (kind === 'brick') {
        const bw = 32;
        const bh = 16;
        for (let row = 0; row < h / bh; row++) {
          for (let col = -1; col < w / bw + 1; col++) {
            const c = base.clone().offsetHSL((rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.09);
            g.fillStyle = `#${c.getHexString()}`;
            const x = col * bw + (row % 2 ? bw / 2 : 0);
            g.fillRect(x + 1, row * bh + 1, bw - 2, bh - 2);
          }
        }
        softBlobs(g, w, h, 12, rnd, 0.16);
        speckle(g, w, h, 2600, rnd, 0.1, 0.2);
      } else if (kind === 'plaster') {
        softBlobs(g, w, h, 34, rnd, 0.11);
        speckle(g, w, h, 3200, rnd, 0.08, 0.1);
        for (let i = 0; i < 10; i++) {
          // chorreaduras de humedad
          g.fillStyle = `rgba(60,50,40,${0.03 + rnd() * 0.04})`;
          g.fillRect(rnd() * w, 0, 3 + rnd() * 7, 40 + rnd() * 160);
        }
      } else {
        softBlobs(g, w, h, 40, rnd, 0.14);
        speckle(g, w, h, 3600, rnd, 0.1, 0.16);
        g.fillStyle = 'rgba(0,0,0,0.28)'; // juntas de encofrado
        g.fillRect(0, 0, w, 2);
        g.fillRect(0, h / 2, w, 2);
        g.fillRect(0, 0, 2, h);
        g.fillRect(w / 2, 0, 2, h);
      }
    },
    { repeat: [1, 1] },
  );
}
function wallBump(kind) {
  const rnd = rngFrom(900 + kind.length);
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = kind === 'brick' ? '#202020' : '#808080';
      g.fillRect(0, 0, w, h);
      if (kind === 'brick') {
        // los ladrillos van en el mismo orden que la textura de color
        for (let row = 0; row < h / 16; row++) {
          for (let col = -1; col < w / 32 + 1; col++) {
            const v = 150 + Math.floor(rnd() * 70);
            g.fillStyle = `rgb(${v},${v},${v})`;
            g.fillRect(col * 32 + (row % 2 ? 16 : 0) + 1, row * 16 + 1, 30, 14);
          }
        }
      }
      speckle(g, w, h, 5000, rnd, 0.5, 0.5);
      if (kind === 'concrete') {
        g.fillStyle = '#303030';
        g.fillRect(0, 0, w, 2);
        g.fillRect(0, h / 2, w, 2);
        g.fillRect(0, 0, 2, h);
        g.fillRect(w / 2, 0, 2, h);
      }
    },
    { repeat: [1, 1], colorSpace: THREE.NoColorSpace },
  );
}

let A = null; // caché de recursos compartidos
function assets() {
  if (A) return A;
  const bumps = {};
  const walls = PALETTES.map((p, i) => {
    bumps[p.kind] ||= wallBump(p.kind);
    const map = wallTexture(p.kind, p.color, 300 + i * 13);
    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bumps[p.kind],
      bumpScale: p.kind === 'brick' ? 2.2 : 1.2,
      roughness: p.kind === 'brick' ? 0.92 : 0.88,
      metalness: 0,
    });
    for (const t of [map, bumps[p.kind]]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return { ...p, mat };
  });

  const roofMap = noiseTexture({ size: 128, a: '#6e6c74', b: '#8b8993', scale: 10, seed: 5, repeat: [1, 1], contrast: 1.4 });
  const roofBump = bumpTexture({ size: 128, scale: 18, seed: 9, repeat: [1, 1] });
  const roof = new THREE.MeshStandardMaterial({ map: roofMap, bumpMap: roofBump, bumpScale: 1.4, roughness: 0.95 });
  const detail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 });
  const glass = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.07,
    metalness: 0.65,
    envMapIntensity: 1.25,
  });

  const textures = [roofMap, roofBump, ...new Set(Object.values(bumps)), ...walls.map((w) => w.mat.map)];
  const materials = [roof, detail, glass, ...walls.map((w) => w.mat)];
  // Las comparten los edificios de dachshund-jump y lava-rush: un dispose() ajeno no debe liberarlas.
  for (const t of textures) t.dispose = () => {};
  for (const m of materials) m.dispose = () => {};
  A = { walls, roof, detail, glass, textures, materials };
  return A;
}

let boneParts = null; // geometría y material compartidos por todos los huesos

// Libera la caché compartida (llamar al salir del juego).
export function disposeCityCache() {
  if (A) {
    for (const t of A.textures) THREE.Texture.prototype.dispose.call(t);
    for (const m of A.materials) THREE.Material.prototype.dispose.call(m);
    A = null;
  }
  if (boneParts) {
    boneParts.geo.dispose();
    boneParts.mat.map.dispose();
    boneParts.mat.bumpMap.dispose();
    boneParts.mat.dispose();
    boneParts.starMat.map.dispose();
    boneParts.starMat.dispose();
    boneParts = null;
  }
}

// ---------------------------------------------------------------------------------------------
// Edificio
// ---------------------------------------------------------------------------------------------
const FRAMES = ['#f2f0ea', '#3a3c42', '#6d5a45', '#2f4d3a', '#e8e2d2'];
const GLASS = ['#9cc4e4', '#7fa9cc', '#6a93b8', '#4f7a9c', '#8db6d4', '#35546e'];
const BLINDS = ['#efe6d0', '#d9d4c4', '#b8c4b0', '#e3cfae', '#c9ced6'];
const CURTAINS = ['#e9d9cf', '#d4a89a', '#c8d6e2', '#f2efe6', '#b9a7c8'];
const SHUTTERS = ['#4a6b4f', '#7a5a3a', '#34506e', '#8a3b34'];
const AWNINGS = ['#b3322d', '#2d6a4f', '#2b4c7e', '#c99a2e'];
const STONE = '#d8d3c8';
const METAL = '#8d9097';
const DARK = '#2a2c31';

function addWindow(D, G, cx, top, st, rng, balcony) {
  const wW = 1.0;
  const wH = 1.4;
  const cy = top - wH / 2;
  const bottom = top - wH;
  D.box(cx, cy, FZ + 0.04, wW + 0.14, wH + 0.14, 0.08, st.frame); // marco
  G.quad(cx, cy, FZ + 0.085, wW - 0.04, wH - 0.04, pick(rng, st.glass)); // vidrio
  // postigos (persianas) a los lados
  if (st.shutters) {
    for (const sx of [-1, 1]) {
      D.box(cx + sx * (wW / 2 + 0.28), cy, FZ + 0.05, 0.3, wH + 0.1, 0.05, st.shutters);
      for (let k = 0; k < 6; k++) D.box(cx + sx * (wW / 2 + 0.28), top - 0.15 - k * 0.22, FZ + 0.08, 0.26, 0.025, 0.02, DARK);
    }
  }
  // cortina de enrollar / cortinas
  const r = rng();
  if (r < 0.3) {
    const f = 0.25 + rng() * 0.55;
    G.quad(cx, top - 0.02 - (wH * f) / 2, FZ + 0.09, wW - 0.06, wH * f, pick(rng, BLINDS)); // persiana americana
    for (let k = 0; k < Math.floor(f * 8); k++) D.box(cx, top - 0.12 - k * (wH * f) / Math.max(1, Math.floor(f * 8)), FZ + 0.093, wW - 0.07, 0.012, 0.01, '#9a947f');
  } else if (r < 0.55) {
    const c = pick(rng, CURTAINS);
    G.quad(cx - wW * 0.3, cy, FZ + 0.09, wW * 0.34, wH - 0.08, c);
    G.quad(cx + wW * 0.3, cy, FZ + 0.09, wW * 0.34, wH - 0.08, c);
  }
  // travesaños
  D.box(cx, cy, FZ + 0.1, 0.04, wH - 0.04, 0.03, st.frame);
  D.box(cx, cy + wH * 0.12, FZ + 0.1, wW - 0.04, 0.04, 0.03, st.frame);
  // alféizar y dintel
  D.box(cx, bottom - 0.06, FZ + 0.12, wW + 0.34, 0.08, 0.26, STONE);
  if (st.classic) D.box(cx, top + 0.09, FZ + 0.07, wW + 0.3, 0.12, 0.14, STONE);

  if (balcony) {
    D.box(cx, bottom - 0.14, FZ + 0.45, 1.6, 0.1, 0.9, '#c6c1b6'); // losa
    D.box(cx, bottom + 0.4, FZ + 0.88, 1.6, 0.05, 0.05, METAL); // baranda frontal
    D.box(cx, bottom - 0.05, FZ + 0.88, 1.6, 0.04, 0.04, METAL);
    for (const sx of [-1, 1]) D.box(cx + sx * 0.78, bottom + 0.4, FZ + 0.45, 0.05, 0.05, 0.86, METAL);
    for (let k = 0; k < 9; k++) D.box(cx - 0.72 + k * 0.18, bottom + 0.18, FZ + 0.88, 0.025, 0.44, 0.025, METAL);
    if (rng() < 0.6) {
      const px = cx + (rng() - 0.5) * 0.9;
      D.cyl(px, bottom + 0.1, FZ + 0.62, 0.11, 0.16, '#a4553c'); // maceta
      D.add(UNIT.sph, px, bottom + 0.34, FZ + 0.62, 0.2, 0.22, 0.2, pick(rng, ['#3d7a3e', '#4b8f45', '#2f6a36']));
    }
  } else if (rng() < 0.11) {
    D.box(cx, bottom - 0.43, FZ + 0.16, 0.62, 0.34, 0.3, '#e6e7e8'); // aire acondicionado
    D.box(cx - 0.06, bottom - 0.43, FZ + 0.32, 0.4, 0.2, 0.02, '#4a4d53');
  }
}

function addRoof(D, b, y, rng) {
  const w = b.w;
  // parapeto en el fondo y a los costados (nunca delante del perro) y un reborde bajo al frente
  D.box(0, y + 0.45, ZC - DEPTH / 2 + 0.14, w + 0.1, 0.9, 0.28, '#a9a7b4');
  for (const sx of [-1, 1]) D.box(sx * (w / 2 - 0.13), y + 0.25, ZC - 1.6, 0.26, 0.5, 3.4, '#a9a7b4');
  D.box(0, y + 0.05, FZ - 0.15, w + 0.2, 0.1, 0.42, '#c9c7d2');

  const slots = Math.max(1, Math.floor((w - 1.4) / 2.4));
  const order = Array.from({ length: slots }, (_, i) => i).sort(() => rng() - 0.5);
  const count = Math.min(slots, 2 + Math.floor(rng() * 3));
  for (let k = 0; k < count; k++) {
    const cx = -w / 2 + (w - slots * 2.4) / 2 + (order[k] + 0.5) * 2.4;
    const z = -2.5 + (rng() - 0.5) * 0.8;
    const kind = Math.floor(rng() * 8);
    if (kind === 0) {
      // tanque de agua sobre patas
      for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) D.box(cx + lx, y + 0.45, z + lz, 0.07, 0.9, 0.07, METAL);
      D.cyl(cx, y + 1.55, z, 0.8, 1.3, '#cfc8ba');
      D.cyl(cx, y + 1.25, z, 0.82, 0.07, '#7b756a');
      D.cyl(cx, y + 1.85, z, 0.82, 0.07, '#7b756a');
      D.add(UNIT.cone, cx, y + 2.4, z, 0.85, 0.5, 0.85, '#8d8579');
    } else if (kind === 1) {
      // chimenea de ladrillo
      D.box(cx, y + 0.8, z, 0.7, 1.6, 0.7, '#9a5a45');
      D.box(cx, y + 1.65, z, 0.86, 0.1, 0.86, '#bdb7ad');
    } else if (kind === 2) {
      // ventilaciones tipo hongo
      for (const dx of [-0.5, 0.5]) {
        D.cyl(cx + dx, y + 0.45, z, 0.13, 0.9, METAL);
        D.add(UNIT.cone, cx + dx, y + 1.0, z, 0.32, 0.22, 0.32, '#6b6e75');
      }
    } else if (kind === 3) {
      // antena de TV
      D.cyl(cx, y + 1.4, z, 0.035, 2.8, '#6c6c7a');
      for (let k2 = 0; k2 < 5; k2++) D.box(cx, y + 1.0 + k2 * 0.4, z, 0.9 - k2 * 0.14, 0.02, 0.02, '#8d9097');
    } else if (kind === 4) {
      // cuarto de máquinas / salida de escalera
      D.box(cx, y + 0.8, z - 0.2, 2.1, 1.6, 1.7, '#c3c0cc');
      D.box(cx, y + 1.66, z - 0.2, 2.3, 0.12, 1.9, '#8b8995');
      D.box(cx + 0.3, y + 0.55, z + 0.66, 0.7, 1.1, 0.03, '#4c4e55'); // puerta
      D.box(cx - 0.6, y + 1.0, z + 0.66, 0.4, 0.3, 0.03, '#6f93b3'); // ventanita
    } else if (kind === 5) {
      // equipo de aire acondicionado grande
      D.box(cx, y + 0.45, z, 1.4, 0.9, 1.0, '#d6d8dc');
      D.cyl(cx - 0.35, y + 0.92, z, 0.33, 0.04, DARK);
      D.cyl(cx + 0.35, y + 0.92, z, 0.33, 0.04, DARK);
      D.box(cx, y + 0.45, z + 0.51, 1.2, 0.6, 0.02, '#8d9097');
    } else if (kind === 6) {
      // antena parabólica
      D.cyl(cx, y + 0.5, z, 0.04, 1.0, '#7a7d85');
      D.add(UNIT.dish, cx, y + 1.1, z, 0.42, 0.42, 0.3, '#e3e1da', 0.3, 0, 0);
    } else {
      // paneles solares
      for (const dx of [-0.5, 0.5]) {
        D.box(cx + dx, y + 0.5, z, 0.92, 0.05, 1.2, '#1d3350', -0.55);
        D.box(cx + dx, y + 0.26, z - 0.1, 0.06, 0.52, 0.06, METAL);
      }
    }
  }
}

function addGroundFloor(D, G, b, bottom, rng) {
  const w = b.w;
  D.box(0, 0.35, FZ + 0.05, w + 0.04, 0.7, 0.1, '#7b756a'); // zócalo
  const n = Math.max(1, Math.floor(w / 3.6));
  const segW = w / n;
  const awning = pick(rng, AWNINGS);
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + segW * (i + 0.5);
    D.box(cx, 1.85, FZ + 0.04, segW - 0.5, 2.3, 0.08, '#2f3036');
    G.quad(cx - 0.35, 1.85, FZ + 0.085, segW - 1.5, 2.1, '#35546e');
    D.box(cx + segW / 2 - 0.55, 1.5, FZ + 0.06, 0.8, 2.2, 0.06, '#5a3f2b'); // puerta
    // toldo a rayas
    for (let s = 0; s < 8; s++) {
      D.box(cx - (segW - 0.5) / 2 + ((s + 0.5) * (segW - 0.5)) / 8, 3.05, FZ + 0.45, (segW - 0.5) / 8, 0.05, 1.0, s % 2 ? awning : '#f1eee6', 0.45);
    }
  }
}

// maxHeight limita cuánto baja el cuerpo bajo el techo (para torres muy altas, como en lava-rush).
// El grupo rota en z sobre el origen (b.x, 0); el techo queda en y = b.h y el ancho es b.w.
export function createBuilding(b, index, maxHeight = Infinity) {
  const A = assets();
  const rng = rngFrom(1000 + index * 77);
  const group = new THREE.Group();
  group.position.set(b.x, 0, 0);

  const height = Math.min(b.h - BOTTOM, maxHeight);
  const bottom = b.h - height;
  const pal = A.walls[index % A.walls.length];
  const st = {
    frame: pick(rng, FRAMES),
    glass: [pick(rng, GLASS), pick(rng, GLASS), pick(rng, GLASS)],
    shutters: rng() < 0.2 ? pick(rng, SHUTTERS) : null,
    classic: pal.kind !== 'concrete' && rng() < 0.55,
    balconyEvery: rng() < 0.5 ? 2 + Math.floor(rng() * 2) : 0,
  };

  // cuerpo: se descartan la cara de abajo y se usan 2 materiales (pared y azotea)
  const geo = new THREE.BoxGeometry(b.w, height, DEPTH);
  const uv = geo.attributes.uv;
  const dims = [[DEPTH, height], [DEPTH, height], [b.w, DEPTH], [b.w, DEPTH], [b.w, height], [b.w, height]];
  const ou = rng();
  const ov = rng();
  for (let f = 0; f < 6; f++) {
    for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * dims[f][0]) / TILE + ou, (uv.getY(i) * dims[f][1]) / TILE + ov);
  }
  geo.clearGroups();
  geo.addGroup(0, 12, 0); // +x, -x
  geo.addGroup(12, 6, 1); // +y: azotea
  geo.addGroup(24, 12, 0); // +z, -z
  const body = new THREE.Mesh(geo, [pal.mat, A.roof]);
  body.position.set(0, b.h - height / 2, ZC);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const D = new Builder();
  const G = new Builder();

  // cornisa con molduras
  D.box(0, b.h - 0.16, FZ + 0.11, b.w + 0.24, 0.32, 0.26, '#cdc9bd');
  D.box(0, b.h - 0.42, FZ + 0.07, b.w + 0.12, 0.14, 0.18, '#bdb9ad');
  if (st.classic) {
    const cnt = Math.floor(b.w / 0.34);
    for (let i = 0; i < cnt; i++) D.box(-b.w / 2 + 0.2 + i * 0.34, b.h - 0.56, FZ + 0.05, 0.14, 0.12, 0.12, '#cdc9bd');
    for (const sx of [-1, 1]) D.box(sx * (b.w / 2 - 0.2), b.h - height / 2 - 0.1, FZ + 0.03, 0.4, height - 0.4, 0.06, '#d5d0c3'); // esquinas
  }

  // ventanas colgando desde el techo, como siempre
  const stepX = 1.7;
  const stepY = 2.2;
  const cols = Math.max(1, Math.floor((b.w - 1) / stepX));
  const x0 = -b.w / 2 + (b.w - cols * stepX) / 2 + stepX / 2;
  const hasShop = bottom <= 0.5;
  const lowest = hasShop ? 3.7 : bottom + 0.8;
  let balconies = 0;
  for (let r = 0, top = b.h - 1.1; top - 1.4 >= lowest && r < 40; r++, top -= stepY) {
    for (let c = 0; c < cols; c++) {
      const bal = st.balconyEvery && r % st.balconyEvery === 1 && c % 2 === 0 && balconies < 9;
      if (bal) balconies++;
      addWindow(D, G, x0 + c * stepX, top, st, rng, bal);
    }
    if (st.classic && r % 3 === 2) D.box(0, top - 1.4 - 0.45, FZ + 0.03, b.w + 0.04, 0.1, 0.07, STONE); // cinta
  }
  if (hasShop) addGroundFloor(D, G, b, bottom, rng);
  addRoof(D, b, b.h, rng);

  const dg = D.build();
  if (dg) {
    const m = new THREE.Mesh(dg, A.detail);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const gg = G.build();
  if (gg) {
    const m = new THREE.Mesh(gg, A.glass);
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

// ---------------------------------------------------------------------------------------------
// Huesos
// ---------------------------------------------------------------------------------------------
function starTexture() {
  return canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,245,200,0.5)');
    grad.addColorStop(0.35, 'rgba(255,225,150,0.16)');
    grad.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    for (const rot of [0, Math.PI / 2]) {
      g.save();
      g.translate(64, 64);
      g.rotate(rot);
      const s = g.createLinearGradient(-60, 0, 60, 0);
      s.addColorStop(0, 'rgba(255,248,215,0)');
      s.addColorStop(0.5, 'rgba(255,250,225,0.95)');
      s.addColorStop(1, 'rgba(255,248,215,0)');
      g.fillStyle = s;
      g.fillRect(-60, -1.6, 120, 3.2);
      g.restore();
    }
  });
}

function getBoneParts() {
  if (boneParts) return boneParts;
  const parts = [];
  const shaft = new THREE.CylinderGeometry(0.075, 0.095, 0.66, 12, 1);
  shaft.rotateZ(Math.PI / 2);
  parts.push(shaft);
  for (const sx of [-1, 1]) {
    const collar = new THREE.CylinderGeometry(0.1, 0.13, 0.12, 12, 1); // el ensanche antes de los lóbulos
    collar.rotateZ(Math.PI / 2);
    collar.translate(sx * 0.28, 0, 0);
    parts.push(collar);
    for (const sz of [-1, 1]) {
      const knob = new THREE.SphereGeometry(0.15, 14, 10);
      knob.scale(1, 0.95, 0.95);
      knob.translate(sx * 0.36, 0, sz * 0.09);
      parts.push(knob);
    }
  }
  const geo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  const map = noiseTexture({ size: 128, a: '#e4d6b8', b: '#fff7e4', scale: 9, seed: 21, repeat: [1, 1], contrast: 1.6 });
  const bump = bumpTexture({ size: 128, scale: 14, seed: 4, repeat: [1, 1] });
  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap: bump,
    bumpScale: 1.6,
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0,
    emissive: 0x4a3a1c,
    emissiveIntensity: 0.55,
    envMapIntensity: 1.1,
  });
  const starMat = new THREE.SpriteMaterial({
    map: starTexture(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  boneParts = { geo, mat, starMat };
  return boneParts;
}

function createBone() {
  const { geo, mat, starMat } = getBoneParts();
  const bone = new THREE.Group();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  bone.add(mesh);
  const star = new THREE.Sprite(starMat);
  star.scale.setScalar(1.4);
  star.position.z = 0.2;
  bone.add(star);
  bone.userData.star = star;
  return bone;
}

function disposeGroup(group) {
  // solo las geometrías son propias del edificio; materiales y texturas son compartidos
  group.traverse((o) => o.geometry?.dispose());
}

// ---------------------------------------------------------------------------------------------
// Calle, vereda y utilería (autos, postes, árboles, cables) en un tile que se repite siguiendo a la cámara
// ---------------------------------------------------------------------------------------------
const SKY_SPAN = 320; // el skyline de fondo se repite cada tanto, siguiendo a la cámara
const PROP_L = 240; // largo del tile de utilería
const SIDEWALK_Z = 3.8; // centro de la vereda (de z = 2 a 5.6)
const CAR_COLORS = ['#b8312a', '#2e5aa8', '#e6e6e3', '#2b2e33', '#d3ac36', '#7e8a94', '#3c7a52', '#a35b2a'];

function asphaltTextures() {
  const rnd = rngFrom(77);
  const map = canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#4b4e56';
      g.fillRect(0, 0, w, h);
      softBlobs(g, w, h, 40, rnd, 0.1);
      speckle(g, w, h, 7000, rnd, 0.16, 0.22);
      g.strokeStyle = 'rgba(20,20,24,0.5)';
      g.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        let x = rnd() * w;
        let y = rnd() * h;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) g.lineTo((x += (rnd() - 0.4) * 24), (y += (rnd() - 0.5) * 24));
        g.stroke();
      }
    },
    { repeat: [500 / 6, 120 / 6] },
  );
  const bump = canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 4500, rnd, 0.6, 0.6);
    },
    { repeat: [500 / 6, 120 / 6], colorSpace: THREE.NoColorSpace },
  );
  return { map, bump };
}
function sidewalkTexture() {
  const rnd = rngFrom(5);
  return canvasTexture(
    128,
    128,
    (g, w, h) => {
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          const v = 176 + Math.floor(rnd() * 22);
          g.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
          g.fillRect(i * 64, j * 64, 64, 64);
        }
      }
      speckle(g, w, h, 1400, rnd, 0.14, 0.18);
      g.fillStyle = 'rgba(70,68,62,0.75)';
      g.fillRect(0, 0, w, 2);
      g.fillRect(0, 63, w, 2);
      g.fillRect(0, 0, 2, h);
      g.fillRect(63, 0, 2, h);
    },
    { repeat: [500 / 2, 3.6 / 2] },
  );
}
function dashTexture() {
  return canvasTexture(
    128,
    8,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#f2efe2';
      g.fillRect(0, 0, w * 0.6, h);
    },
    { repeat: [500 / 8, 1] },
  );
}

function addCar(B, x, z, dir, color) {
  const d = dir;
  B.box(x, 0.58, z, 4.2, 0.55, 1.8, color);
  B.box(x + d * 2.08, 0.55, z, 0.12, 0.3, 1.7, '#202226'); // paragolpes
  B.box(x - d * 2.08, 0.55, z, 0.12, 0.3, 1.7, '#202226');
  B.box(x - d * 0.25, 1.1, z, 2.2, 0.5, 1.6, color); // cabina
  B.box(x - d * 0.25, 1.06, z, 2.26, 0.34, 1.64, '#1b2733'); // vidrios
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      B.cyl(x + sx * 1.3, 0.34, z + sz * 0.88, 0.34, 0.22, '#17171a', Math.PI / 2);
      B.cyl(x + sx * 1.3, 0.34, z + sz * 0.9, 0.18, 0.2, '#9da0a6', Math.PI / 2);
    }
  }
  for (const sz of [-1, 1]) {
    B.box(x + d * 2.1, 0.68, z + sz * 0.6, 0.06, 0.12, 0.3, '#fff4c8');
    B.box(x - d * 2.1, 0.68, z + sz * 0.6, 0.06, 0.12, 0.3, '#a5121a');
  }
}

function buildProps() {
  const rnd = rngFrom(2024);
  const B = new Builder();
  const SY = 0.16; // altura de la vereda
  const PZ = 5.1; // z de los postes
  const wires = [];
  const poles = [];
  for (let k = 0; k * 30 + 12 < PROP_L; k++) poles.push(12 + k * 30);
  poles.forEach((px, k) => {
    B.cyl(px, SY + 3.5, PZ, 0.08, 7, '#4a4f57');
    B.cyl(px, SY + 0.25, PZ, 0.16, 0.5, '#3b3f46');
    if (k % 4 === 2) {
      // semáforo
      B.box(px, SY + 5.6, PZ + 0.22, 0.34, 1.0, 0.3, '#26282d');
      B.cyl(px, SY + 6.0, PZ + 0.39, 0.11, 0.04, '#d93a32', Math.PI / 2);
      B.cyl(px, SY + 5.6, PZ + 0.39, 0.11, 0.04, '#6b5a1c', Math.PI / 2);
      B.cyl(px, SY + 5.2, PZ + 0.39, 0.11, 0.04, '#46ea78', Math.PI / 2);
    } else {
      B.box(px, SY + 6.95, PZ + 0.8, 0.08, 0.08, 1.7, '#4a4f57'); // brazo
      B.box(px, SY + 6.88, PZ + 1.6, 0.5, 0.12, 0.26, '#f3efe0'); // farol
    }
    // cables al poste siguiente
    const next = poles[k + 1] ?? px + 30;
    for (const dz of [-0.1, 0.1, 0.3]) {
      const sag = 0.55 + dz * 0.4;
      let prev = null;
      for (let s = 0; s <= 10; s++) {
        const t = s / 10;
        const p = [px + (next - px) * t, SY + 6.85 - Math.sin(t * Math.PI) * sag, PZ + dz];
        if (prev) wires.push(...prev, ...p);
        prev = p;
      }
    }
  });
  // árboles
  for (let x = 27; x < PROP_L; x += 30) {
    const tz = 4.4 + rnd() * 0.3;
    B.cyl(x, SY + 1.2, tz, 0.14, 2.4, '#5a4331');
    for (let k = 0; k < 4; k++) {
      B.add(UNIT.sph, x + (rnd() - 0.5) * 1.3, SY + 3.4 + rnd() * 0.9, tz + (rnd() - 0.5) * 0.8, 1.0 + rnd() * 0.5, 0.85 + rnd() * 0.4, 1.0 + rnd() * 0.3, pick(rnd, ['#3f7d3c', '#4e9142', '#34703a', '#5ba04a']));
    }
  }
  // autos estacionados y circulando
  for (let x = 4; x < PROP_L - 6; x += 7 + Math.floor(rnd() * 12)) {
    if (rnd() < 0.78) addCar(B, x, 7.6, 1, pick(rnd, CAR_COLORS));
  }
  for (let x = 10; x < PROP_L - 6; x += 16 + Math.floor(rnd() * 20)) {
    addCar(B, x, 12.2, -1, pick(rnd, CAR_COLORS));
  }
  const geo = B.build();
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  return { geo, lines };
}

// ---------------------------------------------------------------------------------------------
// Mundo
// ---------------------------------------------------------------------------------------------
function skylineTexture(rng) {
  return canvasTexture(
    64,
    64,
    (g) => {
      g.fillStyle = '#8197b3';
      g.fillRect(0, 0, 64, 64);
      for (let y = 2; y < 64; y += 6) {
        for (let x = 2; x < 64; x += 6) {
          g.fillStyle = rng() < 0.3 ? '#c3d5e8' : rng() < 0.5 ? '#6b829f' : '#7990ad';
          g.fillRect(x, y, 3, 4);
        }
      }
    },
    { repeat: [1, 1] },
  );
}

export function buildWorld(scene) {
  const hemi = new THREE.HemisphereLight(0xdcecff, 0x8a8a92, 0.9);
  scene.add(hemi);
  scene.fog = new THREE.Fog(0xcfe6f8, 45, 175);
  const owned = []; // geometrías, materiales y texturas propios del mundo

  // ---- calle: asfalto, vereda con baldosas y línea de rayas ----
  const asp = asphaltTextures();
  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 120),
    new THREE.MeshStandardMaterial({ map: asp.map, bumpMap: asp.bump, bumpScale: 1.2, roughness: 0.9 }),
  );
  street.rotation.x = -Math.PI / 2;
  street.receiveShadow = true;
  scene.add(street);

  const swTex = sidewalkTexture();
  const sidewalk = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 3.6),
    new THREE.MeshStandardMaterial({ map: swTex, roughness: 0.85 }),
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0.162, SIDEWALK_Z);
  sidewalk.receiveShadow = true;
  const curb = new THREE.Mesh(new THREE.BoxGeometry(500, 0.16, 3.6), new THREE.MeshStandardMaterial({ color: 0xb4b1a8, roughness: 0.9 }));
  curb.position.set(0, 0.08, SIDEWALK_Z);
  curb.receiveShadow = true;
  scene.add(sidewalk, curb);

  const dashTex = dashTexture();
  const dashes = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 0.18),
    new THREE.MeshStandardMaterial({ map: dashTex, transparent: true, alphaTest: 0.5, roughness: 0.8 }),
  );
  dashes.rotation.x = -Math.PI / 2;
  dashes.position.set(0, 0.012, 15);
  scene.add(dashes);
  owned.push(street, sidewalk, curb, dashes, asp.map, asp.bump, swTex, dashTex);

  // utilería: dos copias del tile que se reacomodan según la cámara
  const props = buildProps();
  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2b30 });
  const tiles = [0, 1].map(() => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(props.geo, propMat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m, new THREE.LineSegments(props.lines, wireMat));
    scene.add(g);
    return g;
  });
  owned.push(props.geo, props.lines, propMat, wireMat);

  // ---- skyline de fondo, con envoltura para que dure para siempre ----
  const rng = rngFrom(42);
  const skyTex = skylineTexture(rng);
  skyTex.wrapS = skyTex.wrapT = THREE.RepeatWrapping;
  const skyMat = new THREE.MeshLambertMaterial({ map: skyTex });
  owned.push(skyTex, skyMat);
  const skyline = [];
  for (let x = 0; x < SKY_SPAN; x += 8) {
    const w = 7 + rng() * 6;
    const h = 16 + rng() * 26;
    const grp = new THREE.Group();
    const mk = (bw, bh, y) => {
      const geo = new THREE.BoxGeometry(bw, bh, 8);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * bw) / 5, (uv.getY(i) * bh) / 5);
      const m = new THREE.Mesh(geo, skyMat);
      m.position.y = y;
      grp.add(m);
      owned.push(geo);
    };
    mk(w, h, h / 2 - 2);
    if (rng() < 0.6) mk(w * 0.6, 4 + rng() * 5, h - 2 + 2.5); // retiro superior
    grp.position.set(x, 0, -28 - rng() * 45);
    scene.add(grp);
    skyline.push(grp);
  }

  const skyDome = createSky(rng, { birds: true, haze: 0xd6ebfb });
  scene.add(skyDome.group);

  // ---- nivel actual: edificios y huesos creados y descartados al vuelo ----
  let level = null;
  let nextB = 0; // próximo edificio sin malla
  let nextBone = 0;
  let oldB = 0; // primer edificio con malla viva
  let oldBone = 0;

  function clear() {
    if (!level) return;
    for (let i = oldB; i < nextB; i++) {
      const b = level.buildings[i];
      if (b.group) (scene.remove(b.group), disposeGroup(b.group), (b.group = null));
    }
    for (let i = oldBone; i < nextBone; i++) {
      const b = level.bones[i];
      if (b.mesh) (scene.remove(b.mesh), (b.mesh = null));
    }
    level = null;
  }

  return {
    // empieza un nivel nuevo (descarta el anterior)
    attach(lvl) {
      clear();
      level = lvl;
      nextB = nextBone = oldB = oldBone = 0;
    },
    update(camX, time) {
      level.ensure(camX + 70);

      while (nextB < level.buildings.length) {
        const b = level.buildings[nextB];
        b.group = createBuilding(b, nextB);
        scene.add(b.group);
        nextB++;
      }
      while (nextBone < level.bones.length) {
        const b = level.bones[nextBone++];
        b.mesh = createBone();
        b.mesh.position.set(b.x, b.y, 0.5);
        b.mesh.visible = !b.taken;
        scene.add(b.mesh);
      }
      // descartar lo que quedó atrás de la cámara
      while (oldB < nextB && level.buildings[oldB].x + level.buildings[oldB].w / 2 < camX - 45) {
        const b = level.buildings[oldB++];
        scene.remove(b.group);
        disposeGroup(b.group);
        b.group = null;
      }
      while (oldBone < nextBone && level.bones[oldBone].x < camX - 45) {
        const b = level.bones[oldBone++];
        scene.remove(b.mesh);
        b.mesh = null;
      }

      for (let i = oldB; i < nextB; i++) {
        const b = level.buildings[i];
        b.group.rotation.z = angleAt(b, time);
      }
      for (let i = oldBone; i < nextBone; i++) {
        const b = level.bones[i];
        b.mesh.rotation.y = time * 2;
        b.mesh.position.y = b.y + Math.sin(time * 3 + b.x) * 0.2;
        b.mesh.userData.star.scale.setScalar(1.25 + Math.sin(time * 4 + b.x * 1.7) * 0.4);
      }

      street.position.x = camX;
      asp.map.offset.x = (camX / 6) % 1;
      asp.bump.offset.x = (camX / 6) % 1;
      sidewalk.position.x = curb.position.x = dashes.position.x = camX;
      swTex.offset.x = (camX / 2) % 1;
      dashTex.offset.x = (camX / 8) % 1;
      const k = Math.floor((camX - 100) / PROP_L);
      tiles[0].position.x = k * PROP_L;
      tiles[1].position.x = (k + 1) * PROP_L;

      skyDome.update(camX, time);
      for (const m of skyline) {
        while (m.position.x < camX - SKY_SPAN / 2) m.position.x += SKY_SPAN;
        while (m.position.x > camX + SKY_SPAN / 2) m.position.x -= SKY_SPAN;
      }
    },
    dispose() {
      clear();
      for (const t of tiles) scene.remove(t);
      scene.remove(hemi, street, sidewalk, curb, dashes, skyDome.group);
      for (const m of skyline) scene.remove(m);
      for (const o of owned) o.dispose?.();
      for (const o of owned) (o.geometry?.dispose?.(), o.material?.dispose?.());
      skyDome.dispose();
      disposeCityCache();
      scene.fog = null;
    },
  };
}
