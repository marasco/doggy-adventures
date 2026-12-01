import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, makeNoise } from '../../shared/quality.js';

// Gato con anatomía felina hecho con primitivas, pelaje procedural y materiales PBR. Se construye mirando a +x;
// los gatos comunes se dan vuelta para mirar a -x (vienen hacia el perro) y el gordo (`fat`) queda mirando a +x
// (persigue al perro desde atrás). Origen = patas sobre la soga. Colisión (en runner.js): semiancho 0,46 y alto 1,1.

// ---------- estilos de pelaje: negro, naranja atigrado, gris manchado, siamés, marrón con parches ----------
const STYLES = [
  { name: 'negro', base: '#26262d', alt: '#3b3b46', mark: '#15151a', kind: 'ghost', eye: 0xd8c43a, nose: 0x6b4a55, belly: '#34343e' },
  { name: 'naranja', base: '#dc7424', alt: '#f09444', mark: '#8a3410', kind: 'tabby', eye: 0x72c95a, nose: 0xff9fb5, belly: '#f4d3a6' },
  { name: 'gris', base: '#b4b4be', alt: '#cfcfd8', mark: '#6f6f7c', kind: 'spots', eye: 0x4fc3a1, nose: 0xe9a1b2, belly: '#e7e7ee' },
  { name: 'siames', base: '#f1ead8', alt: '#fff8e8', mark: '#4a382c', kind: 'siamese', eye: 0x4aa8e8, nose: 0x8a5a58, belly: '#fbf5e6' },
  { name: 'marron', base: '#8a6b4a', alt: '#a98862', mark: '#f1ead8', kind: 'patches', eye: 0xe0b23a, nose: 0xe39a9a, belly: '#d8c4a0' },
];

// texturas, materiales y geometrías compartidos (se liberan con disposeCats)
const store = { geo: new Map(), mat: new Map(), tex: new Map(), hair: null };

function strokes(g, w, h, n, colors, len = 10, seed = 5) {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const a = Math.PI / 2 + (rnd() - 0.5) * 0.9;
    const l = len * (0.5 + rnd());
    g.strokeStyle = colors[(rnd() * colors.length) | 0];
    g.lineWidth = 0.7 + rnd() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l);
    g.stroke();
  }
}

// Textura de pelaje: ruido de dos tonos + dibujo (rayas/manchas) + miles de pelitos.
function furTexture(style, { points = false } = {}) {
  const key = style.name + (points ? '-p' : '');
  if (store.tex.has(key)) return store.tex.get(key);
  const t = canvasTexture(256, 256, (g, w, h) => {
    const noise = makeNoise(style.name.length * 17 + (points ? 5 : 1));
    const patch = makeNoise(91 + style.name.charCodeAt(0));
    const A = new THREE.Color(points ? style.mark : style.base);
    const B = new THREE.Color(points ? '#6b5444' : style.alt);
    const M = new THREE.Color(style.mark);
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const ny = y / h;
        let n = noise(nx * 9, ny * 9, 4);
        n = Math.min(1, Math.max(0, (n - 0.5) * 1.8 + 0.5));
        let c = A.clone().lerp(B, n);
        if (style.kind === 'patches' && !points) {
          const p = patch(nx * 3.2, ny * 3.2, 3);
          const k = THREE.MathUtils.smoothstep(p, 0.5, 0.56);
          const q = patch(nx * 3.2 + 7, ny * 3.2 + 3, 3);
          const k2 = THREE.MathUtils.smoothstep(q, 0.55, 0.6);
          c = c.lerp(M, k * 0.95).lerp(new THREE.Color('#1c1814'), k2 * 0.9);
        }
        const i = (y * w + x) * 4;
        img.data[i] = c.r * 255;
        img.data[i + 1] = c.g * 255;
        img.data[i + 2] = c.b * 255;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    if (!points && (style.kind === 'tabby' || style.kind === 'ghost')) {
      g.lineCap = 'round';
      const a = style.kind === 'ghost' ? 0.16 : 0.85;
      for (let i = 0; i < 17; i++) {
        const y0 = (i + 0.5) * (h / 17);
        g.strokeStyle = style.mark;
        g.globalAlpha = a * (0.7 + 0.3 * Math.sin(i * 12.9));
        g.lineWidth = 5 + (i % 3) * 3;
        g.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const yy = y0 + Math.sin(x * 0.045 + i * 1.7) * 4 + Math.sin(x * 0.13 + i) * 1.5;
          if (x === 0) g.moveTo(x, yy);
          else g.lineTo(x, yy);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (!points && style.kind === 'spots') {
      for (let i = 0; i < 46; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        g.fillStyle = style.mark;
        g.globalAlpha = 0.25 + Math.random() * 0.35;
        g.beginPath();
        g.ellipse(x, y, 4 + Math.random() * 11, 3 + Math.random() * 8, Math.random() * 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    strokes(g, w, h, 2600, ['rgba(255,255,255,0.10)', 'rgba(0,0,0,0.12)', 'rgba(255,255,255,0.06)'], 11, 3 + style.name.length);
  });
  store.tex.set(key, t);
  return t;
}

function bellyTexture(style) {
  const key = style.name + '-b';
  if (store.tex.has(key)) return store.tex.get(key);
  const t = canvasTexture(256, 256, (g, w, h) => {
    const noise = makeNoise(33);
    const A = new THREE.Color(style.belly);
    const B = A.clone().multiplyScalar(0.86);
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = noise((x / w) * 10, (y / h) * 10, 4);
        const c = A.clone().lerp(B, n);
        const i = (y * w + x) * 4;
        img.data[i] = c.r * 255;
        img.data[i + 1] = c.g * 255;
        img.data[i + 2] = c.b * 255;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    strokes(g, w, h, 3800, ['rgba(255,255,255,0.14)', 'rgba(120,80,40,0.14)'], 9, 11);
  });
  store.tex.set(key, t);
  return t;
}

// Relieve de pelo: trazos finos claros y oscuros sobre gris medio.
function hairBump() {
  if (store.hair) return store.hair;
  store.hair = canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      strokes(g, w, h, 5000, ['rgba(255,255,255,0.5)', 'rgba(0,0,0,0.5)', 'rgba(255,255,255,0.3)'], 12, 21);
    },
    { colorSpace: THREE.NoColorSpace },
  );
  return store.hair;
}

function furMat(style, kind) {
  const key = style.name + kind;
  if (store.mat.has(key)) return store.mat.get(key);
  const m = new THREE.MeshPhysicalMaterial({
    map: kind === 'belly' ? bellyTexture(style) : furTexture(style, { points: kind === 'points' }),
    bumpMap: hairBump(),
    bumpScale: kind === 'belly' ? 2.4 : 1.4,
    roughness: 0.92,
    metalness: 0,
    sheen: 0.55,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(style.base).multiplyScalar(0.9),
  });
  store.mat.set(key, m);
  return m;
}

const simple = (key, make) => {
  if (!store.mat.has(key)) store.mat.set(key, make());
  return store.mat.get(key);
};
const M = {
  pink: () => simple('pink', () => new THREE.MeshStandardMaterial({ color: 0xf4a5b4, roughness: 0.7 })),
  pad: () => simple('pad', () => new THREE.MeshStandardMaterial({ color: 0xd98a98, roughness: 0.55 })),
  pupil: () => simple('pupil', () => new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.3 })),
  glint: () => simple('glint', () => new THREE.MeshBasicMaterial({ color: 0xffffff })),
  dark: () => simple('dark', () => new THREE.MeshStandardMaterial({ color: 0x3a2a2a, roughness: 0.6 })),
  whisker: () => simple('whisker', () => new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.5 })),
  brow: () => simple('brow', () => new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 0.9 })),
  scar: () => simple('scar', () => new THREE.MeshStandardMaterial({ color: 0xf0b9b0, roughness: 0.6 })),
  gold: () => simple('gold', () => new THREE.MeshStandardMaterial({ color: 0xffc83a, roughness: 0.22, metalness: 1 })),
  collar: () => simple('collar', () => new THREE.MeshStandardMaterial({ color: 0xd8203f, roughness: 0.3, metalness: 0.75 })),
  eye: (c) => simple('eye' + c, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 })),
};

// ---------- geometrías ----------
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
// Geometría transformada (posición, rotación, escala) lista para fusionar.
function part(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const c = g.clone();
  _m.compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s));
  c.applyMatrix4(_m);
  return c;
}
const merge = (list) => mergeGeometries(list, false);
const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);

function buildGeos(fat) {
  const G = {};
  // torso: lomo curvo, pecho, anca, cuello
  const torso = [
    part(new THREE.CapsuleGeometry(0.17, 0.46, 6, 14), [0, fat ? 0.55 : 0.54, 0], [0, 0, Math.PI / 2], fat ? [1.3, 1.0, 1.5] : [1, 1, 0.92]),
    part(sph(0.2, 14, 12), [0.27, fat ? 0.56 : 0.53, 0], [0, 0, 0], fat ? [1.0, 1.25, 1.35] : [0.95, 1.08, 0.92]), // pecho
    part(sph(0.19, 14, 12), [-0.27, fat ? 0.55 : 0.52, 0], [0, 0, 0], fat ? [1.05, 1.2, 1.4] : [1.0, 1.0, 1.0]), // anca
    part(new THREE.CapsuleGeometry(0.1, 0.12, 4, 10), [0.37, 0.64, 0], [0, 0, -0.75], fat ? [1.2, 1, 1.4] : [1, 1, 1]), // cuello
  ];
  if (!fat) torso.push(part(sph(0.15, 12, 8), [0.0, 0.63, 0], [0, 0, 0], [1.6, 0.45, 0.8])); // lomo curvo
  G.torso = merge(torso);
  G.belly = sph(0.2, 18, 14);
  // cabeza (con orejas, mejillas, hocico)
  const head = [
    part(sph(0.2, 18, 14), [0, 0, 0], [0, 0, 0], fat ? [1.0, 0.95, 1.25] : [1, 0.92, 1.08]),
    part(sph(0.1, 12, 10), [0.1, -0.06, 0.13], [0, 0, 0], fat ? [1.0, 1.0, 1.1] : [1, 1, 1]),
    part(sph(0.1, 12, 10), [0.1, -0.06, -0.13], [0, 0, 0], fat ? [1.0, 1.0, 1.1] : [1, 1, 1]),
    part(sph(0.085, 12, 10), [0.17, -0.06, 0], [0, 0, 0], [1, 0.8, 1.25]), // hocico
    part(sph(0.06, 10, 8), [0.14, -0.14, 0], [0, 0, 0], [1, 0.7, 1.2]), // mentón
    part(new THREE.ConeGeometry(0.105, 0.25, 3).rotateY(-Math.PI / 2), [-0.02, 0.21, 0.12], [-0.28, 0, 0.1], [0.85, 1, 1]),
    part(new THREE.ConeGeometry(0.105, 0.25, 3).rotateY(-Math.PI / 2), [-0.02, 0.21, -0.12], [0.28, 0, 0.1], [0.85, 1, 1]),
  ];
  if (fat) {
    head.push(part(sph(0.12, 12, 10), [0.02, -0.15, 0], [0, 0, 0], [1.1, 0.6, 1.3])); // papada
  }
  G.head = merge(head);
  // interior rosado de las orejas, con pelitos blancos
  const inner = [];
  for (const z of [0.12, -0.12]) {
    inner.push(part(new THREE.ConeGeometry(0.07, 0.18, 3).rotateY(-Math.PI / 2), [0.012, 0.2, z], [z > 0 ? -0.28 : 0.28, 0, 0.1], [0.6, 1, 1]));
  }
  G.inner = merge(inner);
  // ojos: globo, pupila vertical, brillo
  const eye = [];
  const pupil = [];
  const glint = [];
  for (const z of [0.088, -0.088]) {
    const ez = fat ? z * 1.12 : z;
    eye.push(part(sph(0.048, 14, 10), [0.15, 0.045, ez], [0, 0, 0], [0.75, 1, 1]));
    pupil.push(part(sph(0.04, 10, 8), [0.178, 0.045, ez], [0, 0, 0], [0.12, 1.05, fat ? 0.2 : 0.3]));
    glint.push(part(sph(0.011, 6, 5), [0.186, 0.066, ez + 0.012]));
  }
  G.eye = merge(eye);
  G.pupil = merge(pupil);
  G.glint = merge(glint);
  G.nose = part(sph(0.025, 10, 8), [0.255, -0.03, 0], [0, 0, 0], [0.8, 0.7, 1.25]);
  // boca y bigotes
  const mouth = [
    part(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 4), [0.247, -0.07, 0]),
    part(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 4), [0.235, -0.095, 0.022], [0, 0, 1.15 - 0.4], [1, 1, 1]),
    part(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 4), [0.235, -0.095, -0.022], [0, 0, 1.15 - 0.4], [1, 1, 1]),
  ];
  G.mouth = merge(mouth);
  const wh2 = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.CylinderGeometry(0.0035, 0.0012, 0.26, 3);
      wh2.push(part(g, [0.215, -0.04 - i * 0.012, side * 0.15], [side * (Math.PI / 2 - 0.12 * (i - 1)), 0, -0.25 + (i - 1) * 0.25 * -1]));
    }
  }
  G.whisker = merge(wh2);
  if (fat) {
    const brow = [
      part(new THREE.CapsuleGeometry(0.014, 0.085, 3, 6), [0.168, 0.112, 0.092], [Math.PI / 2 - 0.45, 0, 0]),
      part(new THREE.CapsuleGeometry(0.014, 0.085, 3, 6), [0.168, 0.112, -0.092], [-(Math.PI / 2 - 0.45), 0, 0]),
    ];
    G.brow = merge(brow);
    // párpado superior (ojo achinado)
    const lid = [
      part(sph(0.052, 10, 8), [0.15, 0.065, 0.098], [0, 0, 0], [0.8, 0.55, 1]),
      part(sph(0.052, 10, 8), [0.15, 0.065, -0.098], [0, 0, 0], [0.8, 0.55, 1]),
    ];
    G.lid = merge(lid);
    G.scar = part(new THREE.BoxGeometry(0.01, 0.12, 0.012), [0.11, 0.03, 0.172], [0.0, 0.1, 0.4]);
    G.notch = part(new THREE.ConeGeometry(0.035, 0.07, 3).rotateY(-Math.PI / 2), [-0.04, 0.3, 0.15], [-0.28, 0, 0.1 + Math.PI], [0.6, 1, 1]);
    G.collar = new THREE.TorusGeometry(0.15, 0.028, 8, 22);
    G.bell = sph(0.055, 14, 10);
    G.bellSlot = new THREE.BoxGeometry(0.06, 0.008, 0.006);
  }
  // patas
  G.upper = part(new THREE.CapsuleGeometry(fat ? 0.062 : 0.052, 0.11, 4, 8), [0, -0.085, 0]);
  G.lower = part(new THREE.CylinderGeometry(0.036, 0.044, 0.19, 8), [0, -0.1, 0]);
  G.paw = part(sph(0.058, 10, 8), [0.018, -0.205, 0], [0, 0, 0], [1.25, 0.6, 1]);
  G.pad = part(sph(0.028, 8, 6), [0.018, -0.232, 0], [0, 0, 0], [1.3, 0.35, 1]);
  G.tail = (i, n) => {
    const r0 = fat ? 0.06 : 0.045;
    const r = r0 * (1 - (i / n) * 0.4);
    return part(new THREE.CapsuleGeometry(r, 0.06, 3, 8), [0, 0.045, 0]);
  };
  return G;
}

function geos(fat) {
  const key = fat ? 'fat' : 'norm';
  if (!store.geo.has(key)) store.geo.set(key, buildGeos(fat));
  return store.geo.get(key);
}

export function disposeCats() {
  for (const G of store.geo.values()) {
    for (const v of Object.values(G)) if (v?.dispose) v.dispose();
  }
  store.geo.clear();
  for (const m of store.mat.values()) m.dispose();
  store.mat.clear();
  for (const t of store.tex.values()) t.dispose();
  store.tex.clear();
  store.hair?.dispose();
  store.hair = null;
}

const TAIL_SEGS = 9;

export function createCat(colorIndex = 0, { fat = false } = {}) {
  const style = fat ? { ...STYLES[1], name: STYLES[1].name } : STYLES[colorIndex % STYLES.length];
  const G = geos(fat);
  const siamese = style.kind === 'siamese';
  const fur = furMat(style, 'body');
  const points = siamese ? furMat(style, 'points') : fur;

  const root = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = fat ? 0 : Math.PI;
  model.scale.setScalar(fat ? 2.1 : 1.2);
  root.add(model);

  const add = (parent, geo, material, shadow = true) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = shadow;
    parent.add(m);
    return m;
  };

  const body = new THREE.Group(); // torso + cabeza: se mecen al caminar
  model.add(body);
  add(body, G.torso, fur);
  let belly = null;
  if (fat) {
    belly = add(body, G.belly, furMat(style, 'belly'));
    belly.position.set(0.0, 0.4, 0);
    belly.scale.set(1.5, 1.0, 1.28);
    // collar con cascabel
    const collar = new THREE.Group();
    collar.position.set(0.39, 0.66, 0);
    collar.rotation.z = 0.82; // el eje del anillo sigue el cuello
    body.add(collar);
    const ring = add(collar, G.collar, M.collar());
    ring.rotation.y = Math.PI / 2;
    const bell = add(collar, G.bell, M.gold());
    bell.position.set(0, -0.15, 0);
    const slot = add(bell, G.bellSlot, M.dark(), false);
    slot.position.set(0, -0.012, 0.054);
    slot.rotation.y = 0;
  }

  const head = new THREE.Group();
  head.position.set(fat ? 0.5 : 0.5, fat ? 0.74 : 0.73, 0);
  body.add(head);
  add(head, G.head, siamese ? points : fur);
  add(head, G.inner, M.pink(), false);
  add(head, G.eye, M.eye(style.eye), false);
  add(head, G.pupil, M.pupil(), false);
  add(head, G.glint, M.glint(), false);
  add(head, G.nose, simple('nose' + style.nose, () => new THREE.MeshStandardMaterial({ color: style.nose, roughness: 0.4 })), false);
  add(head, G.mouth, M.dark(), false);
  add(head, G.whisker, M.whisker(), false);
  if (fat) {
    add(head, G.brow, M.brow(), false);
    add(head, G.lid, fur, false);
    add(head, G.scar, M.scar(), false);
    add(head, G.notch, M.pink(), false); // muesca en la oreja
  }

  // cola larga: cadena de segmentos que ondula
  const tailRoot = new THREE.Group();
  tailRoot.position.set(-0.42, 0.6, 0);
  body.add(tailRoot);
  const tail = [];
  let parent = tailRoot;
  for (let i = 0; i < TAIL_SEGS; i++) {
    const seg = new THREE.Group();
    if (i > 0) seg.position.y = 0.092;
    parent.add(seg);
    add(seg, G.tail(i, TAIL_SEGS), siamese ? points : fur);
    tail.push(seg);
    parent = seg;
  }

  // patas con articulaciones (cadera -> rodilla/codo) y almohadillas
  const legs = [];
  const legPos = [
    [0.28, 0.1, true],
    [0.28, -0.1, true],
    [-0.28, 0.1, false],
    [-0.28, -0.1, false],
  ];
  for (const [x, z, front] of legPos) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.375, fat ? z * 1.4 : z);
    model.add(hip);
    add(hip, G.upper, siamese ? points : fur);
    const knee = new THREE.Group();
    knee.position.y = -0.17;
    hip.add(knee);
    add(knee, G.lower, siamese ? points : fur);
    add(knee, G.paw, siamese ? points : fur);
    add(knee, G.pad, M.pad(), false);
    legs.push({ hip, knee, front });
  }

  const phase0 = Math.random() * 6;
  let phase = phase0;
  const rate = fat ? 0.3 : 1;
  return {
    root,
    update(dt, time, speed) {
      phase += dt * speed * 3.2 * rate;
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      // patas en diagonal: delantera izq. + trasera der. juntas
      const swing = fat ? 0.5 : 0.7;
      legs.forEach((l, i) => {
        const p = i === 0 || i === 3 ? phase : phase + Math.PI;
        const sp = Math.sin(p);
        const cp = Math.cos(p);
        l.hip.rotation.z = sp * swing * (l.front ? 1 : 0.9);
        // flexiona la rodilla cuando la pata pasa hacia adelante (se levanta)
        const lift = Math.max(0, cp);
        l.knee.rotation.z = (l.front ? -1 : -1.15) * lift * (fat ? 0.6 : 0.95);
      });
      // balanceo de caderas y lomo; el gordo rebota más
      const bob = fat ? 0.055 : 0.02;
      body.position.y = Math.abs(s) * bob;
      body.rotation.y = s * (fat ? 0.07 : 0.06);
      body.rotation.x = c * (fat ? 0.035 : 0.03);
      body.rotation.z = Math.sin(phase * 2) * 0.018;
      head.rotation.z = -Math.sin(phase * 2) * 0.03 + Math.sin(time * 1.3) * 0.015;
      head.rotation.y = -s * 0.06;
      if (belly) {
        const j = Math.sin(phase * 2 - 0.9);
        belly.scale.set(1.5 + j * 0.03, 1.0 - j * 0.06, 1.28 + j * 0.04);
        belly.position.y = 0.4 - Math.abs(j) * 0.015;
      }
      // cola: ondulación a lo largo de la cadena
      tailRoot.rotation.z = 0.95 + Math.sin(time * 2.2 + phase0) * 0.08;
      for (let i = 0; i < TAIL_SEGS; i++) {
        tail[i].rotation.z = -0.2 + Math.sin(time * 4 - i * 0.7 + phase0) * 0.11;
        tail[i].rotation.x = Math.sin(time * 3 - i * 0.6 + phase0 * 2) * 0.09;
      }
    },
  };
}
