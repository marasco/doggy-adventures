import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, makeNoise } from '../../shared/quality.js';
import { loftGeometry } from './sharks.js';

// Obstáculos del mar que no son tiburones, procedurales (geometrías y materiales compartidos).
// Todos mantienen el origen en su centro. createHazard(kind) → { root, update(t), dispose() }.
let P = null;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Óxido con manchas oscuras, algas verdes y percebes claros.
function rustTextures(seed, { algae = 0.5, rust = [0x5a3622, 0xb0652c] } = {}) {
  const noise = makeNoise(seed);
  const n2 = makeNoise(seed + 5);
  const ca = new THREE.Color(rust[0]);
  const cb = new THREE.Color(rust[1]);
  const green = new THREE.Color(0x2f6b3a);
  const dark = new THREE.Color(0x1d1812);
  const map = canvasTexture(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const n = noise(u * 9, v * 9, 4);
        const c = ca.clone().lerp(cb, smooth(0.35, 0.7, n));
        c.lerp(dark, smooth(0.62, 0.75, n2(u * 5, v * 5, 3)) * 0.8);
        c.lerp(green, smooth(0.6 - algae * 0.2, 0.7, n2(u * 7 + 9, v * 7, 3)) * algae * 0.9);
        const i = (y * w + x) * 4;
        img.data[i] = c.r * 255;
        img.data[i + 1] = c.g * 255;
        img.data[i + 2] = c.b * 255;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // percebes: grupitos de círculos claros
    let s = seed * 7919;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
    for (let k = 0; k < 14; k++) {
      const cx = rnd() * w;
      const cy = rnd() * h;
      for (let q = 0; q < 14; q++) {
        const r = 1.5 + rnd() * 2.2;
        g.fillStyle = `rgba(${200 + rnd() * 40},${196 + rnd() * 30},${176 + rnd() * 30},0.9)`;
        g.beginPath();
        g.arc(cx + (rnd() - 0.5) * 22, cy + (rnd() - 0.5) * 22, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  const bump = canvasTexture(
    256,
    256,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = noise((x / w) * 24, (y / h) * 24, 4);
          const pits = smooth(0.55, 0.7, n2((x / w) * 10, (y / h) * 10, 3));
          const val = Math.max(0, Math.min(1, 0.3 + n * 0.8 - pits * 0.35));
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = val * 255;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    },
    { colorSpace: THREE.NoColorSpace },
  );
  return { map, bump };
}

function scalesTextures() {
  const noise = makeNoise(31);
  const draw = (g, w, h, bumpMode) => {
    if (bumpMode) {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
    } else {
      const grad = g.createLinearGradient(0, 0, 0, h);
      // v = 0 abajo del canvas = lomo (la textura se da vuelta en y)
      grad.addColorStop(0, '#1f3a63');
      grad.addColorStop(0.2, '#35609a');
      grad.addColorStop(0.4, '#8fb0cf');
      grad.addColorStop(0.5, '#e7eff7');
      grad.addColorStop(0.6, '#8fb0cf');
      grad.addColorStop(0.8, '#35609a');
      grad.addColorStop(1, '#1f3a63');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }
    const sx = 14;
    const sy = 9;
    for (let r = 0; r * sy < h + sy; r++) {
      for (let c = -1; c * sx < w + sx; c++) {
        const x = c * sx + (r % 2) * (sx / 2);
        const y = r * sy;
        const j = noise(c * 0.7, r * 0.7, 2);
        g.beginPath();
        g.arc(x, y, sx * 0.62, 0.15, Math.PI - 0.15);
        g.lineWidth = bumpMode ? 2.2 : 1.4;
        g.strokeStyle = bumpMode ? `rgba(255,255,255,0.9)` : `rgba(255,255,255,${0.12 + j * 0.22})`;
        g.stroke();
        if (!bumpMode) {
          g.fillStyle = `rgba(10,25,50,${0.05 + j * 0.08})`;
          g.fill();
        }
      }
    }
  };
  return {
    map: canvasTexture(256, 256, (g, w, h) => draw(g, w, h, false)),
    bump: canvasTexture(256, 256, (g, w, h) => draw(g, w, h, true), { colorSpace: THREE.NoColorSpace }),
  };
}

function glowTexture() {
  return canvasTexture(
    64,
    64,
    (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    { anisotropy: 1 },
  );
}

function extrudeShape(shape, depth, bevel = 0.01) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function merge(list) {
  const ni = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(ni);
  list.forEach((g) => g.dispose());
  return out;
}
const placed = (geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
  geo.applyMatrix4(m);
  return geo;
};

function parts() {
  if (P) return P;
  const rustMine = rustTextures(3, { algae: 0.45 });
  const rustAnchor = rustTextures(8, { algae: 0.6, rust: [0x2d2a26, 0x7a4a2c] });
  const scales = scalesTextures();
  const glow = glowTexture();

  // ---- medusa ----
  const rim = new THREE.TorusGeometry(0.85, 0.05, 8, 60);
  {
    const pos = rim.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i));
      pos.setZ(i, pos.getZ(i) + Math.sin(a * 12) * 0.055);
    }
    rim.rotateX(Math.PI / 2);
  }
  // venas radiales y gónadas, todo en una sola malla brillante
  const inner = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const ph = (i / 12) * (Math.PI / 2) * 0.98;
      pts.push(new THREE.Vector3(Math.sin(ph) * Math.cos(a) * 0.8, Math.cos(ph) * 0.8, Math.sin(ph) * Math.sin(a) * 0.8));
    }
    inner.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.007, 4, false));
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const t = new THREE.TorusGeometry(0.15, 0.03, 8, 18, 4.9);
    t.rotateX(Math.PI / 2);
    t.translate(Math.cos(a) * 0.32, 0.38, Math.sin(a) * 0.32);
    inner.push(t);
  }
  const innerG = merge(inner);

  // ---- mina ----
  const horn = merge([
    new THREE.CylinderGeometry(0.11, 0.13, 0.14, 12).translate(0, 0.62, 0),
    new THREE.ConeGeometry(0.085, 0.27, 12).translate(0, 0.82, 0),
    new THREE.SphereGeometry(0.045, 10, 8).translate(0, 0.96, 0),
  ]);

  // ---- ancla ----
  const iron = [];
  iron.push(new THREE.CylinderGeometry(0.09, 0.12, 2.2, 12));
  iron.push(placed(new THREE.CylinderGeometry(0.075, 0.075, 1.1, 10), { pos: [0, 0.8, 0], rot: [0, 0, Math.PI / 2] }));
  for (const s of [-1, 1]) iron.push(new THREE.SphereGeometry(0.11, 10, 8).translate(s * 0.55, 0.8, 0));
  iron.push(placed(new THREE.TorusGeometry(0.2, 0.05, 8, 18), { pos: [0, 1.25, 0], rot: [0, Math.PI / 2, 0] }));
  iron.push(placed(new THREE.SphereGeometry(0.16, 10, 8), { pos: [0, -1.0, 0] }));
  iron.push(placed(new THREE.TorusGeometry(0.8, 0.12, 10, 24, Math.PI), { pos: [0, -0.95, 0], rot: [0, 0, Math.PI] }));
  const fl = new THREE.Shape();
  fl.moveTo(-0.2, 0);
  fl.quadraticCurveTo(-0.24, 0.3, 0, 0.6);
  fl.quadraticCurveTo(0.24, 0.3, 0.2, 0);
  fl.lineTo(-0.2, 0);
  for (const s of [-1, 1]) iron.push(placed(extrudeShape(fl, 0.1, 0.02), { pos: [s * 0.8, -0.95, 0], rot: [0, 0, -s * 0.9] }));
  const ironG = merge(iron);

  // ---- pez espada ----
  const sail = new THREE.Shape();
  sail.moveTo(0.55, -0.05);
  sail.lineTo(0.55, 0);
  sail.quadraticCurveTo(0.35, 0.8, 0.12, 0.95);
  sail.quadraticCurveTo(-0.3, 0.7, -0.65, 0);
  sail.lineTo(-0.65, -0.05);
  const fork = new THREE.Shape();
  fork.moveTo(0.1, 0.05);
  fork.quadraticCurveTo(-0.15, 0.4, -0.55, 0.9);
  fork.quadraticCurveTo(-0.32, 0.35, -0.3, 0);
  fork.quadraticCurveTo(-0.32, -0.35, -0.55, -0.9);
  fork.quadraticCurveTo(-0.15, -0.4, 0.1, -0.05);
  fork.lineTo(0.1, 0.05);
  const pect = new THREE.Shape();
  pect.moveTo(0.1, 0);
  pect.quadraticCurveTo(0.0, 0.35, -0.4, 0.6);
  pect.quadraticCurveTo(-0.1, 0.25, -0.1, 0);
  pect.lineTo(0.1, 0);
  const bladeG = new THREE.ConeGeometry(0.085, 2.3, 12, 1);
  bladeG.rotateZ(-Math.PI / 2);
  bladeG.scale(1, 1, 0.55);

  P = {
    tex: [rustMine.map, rustMine.bump, rustAnchor.map, rustAnchor.bump, scales.map, scales.bump, glow],
    glow,
    // medusa
    bellG: new THREE.SphereGeometry(0.85, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    bell: new THREE.MeshPhysicalMaterial({
      color: 0xff8fe0,
      emissive: 0x8a2a70,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.55,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rimG: rim,
    rimMat: new THREE.MeshStandardMaterial({ color: 0xffb6ee, emissive: 0xc0409e, emissiveIntensity: 0.7, roughness: 0.3, transparent: true, opacity: 0.8 }),
    innerG,
    inner: new THREE.MeshBasicMaterial({ color: 0xff9ee8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    strand: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    halo: new THREE.SpriteMaterial({ map: glow, color: 0xff6fd2, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }),
    // mina
    mineG: new THREE.SphereGeometry(0.62, 40, 28),
    mine: new THREE.MeshStandardMaterial({ map: rustMine.map, bumpMap: rustMine.bump, bumpScale: 0.8, color: 0xe8d8c8, roughness: 0.6, metalness: 0.5 }),
    hornG: horn,
    hornMat: new THREE.MeshStandardMaterial({ color: 0x9b8a7a, roughness: 0.5, metalness: 0.55, map: rustMine.map }),
    beltG: new THREE.TorusGeometry(0.625, 0.03, 8, 48),
    rivetG: new THREE.SphereGeometry(0.032, 8, 6),
    metal: new THREE.MeshStandardMaterial({ color: 0x7a746c, roughness: 0.45, metalness: 0.6 }),
    lightG: new THREE.SphereGeometry(0.1, 14, 10),
    capG: new THREE.CylinderGeometry(0.13, 0.15, 0.08, 12),
    lightOn: new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
    lightOff: new THREE.MeshStandardMaterial({ color: 0x4a1210, roughness: 0.3, emissive: 0x240606 }),
    redHalo: new THREE.SpriteMaterial({ map: glow, color: 0xff2a1a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }),
    linkG: new THREE.TorusGeometry(0.085, 0.026, 8, 16),
    brokenG: new THREE.TorusGeometry(0.085, 0.026, 8, 16, 4.6),
    // ancla
    ironG,
    iron: new THREE.MeshStandardMaterial({ map: rustAnchor.map, bumpMap: rustAnchor.bump, bumpScale: 0.8, color: 0xe0d8d0, roughness: 0.55, metalness: 0.5 }),
    chainMat: new THREE.MeshStandardMaterial({ color: 0x8b8178, roughness: 0.5, metalness: 0.55, map: rustAnchor.map }),
    chainLinkG: new THREE.TorusGeometry(0.1, 0.03, 8, 14),
    barnG: new THREE.IcosahedronGeometry(0.05, 0),
    barn: new THREE.MeshStandardMaterial({ color: 0xd8d0be, roughness: 0.85, metalness: 0 }),
    weedG: new THREE.ConeGeometry(0.045, 0.8, 4).rotateX(Math.PI).translate(0, -0.4, 0),
    weed: new THREE.MeshStandardMaterial({ color: 0x3a8a4a, roughness: 0.7, side: THREE.DoubleSide }),
    // pez espada
    fish: new THREE.MeshPhysicalMaterial({ map: scales.map, bumpMap: scales.bump, bumpScale: 0.6, roughness: 0.32, metalness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    fishFin: new THREE.MeshStandardMaterial({ color: 0x24427a, roughness: 0.5, metalness: 0.2 }),
    bladeMat: new THREE.MeshStandardMaterial({ color: 0xc4cdd6, roughness: 0.25, metalness: 0.85 }),
    sailG: extrudeShape(sail, 0.03, 0.008),
    forkG: extrudeShape(fork, 0.04, 0.01),
    pectG: extrudeShape(pect, 0.03, 0.008),
    bladeG,
    eyeRing: new THREE.MeshStandardMaterial({ color: 0xd9c57c, roughness: 0.3, metalness: 0.4 }),
    eyeBlack: new THREE.MeshPhysicalMaterial({ color: 0x05070a, roughness: 0.1, clearcoat: 1 }),
    eyeG: new THREE.SphereGeometry(0.085, 14, 10),
    pupilG: new THREE.SphereGeometry(0.06, 12, 8),
  };
  return P;
}
export function disposeHazardAssets() {
  if (!P) return;
  for (const v of Object.values(P)) if (v?.dispose) v.dispose();
  for (const t of P.tex) t.dispose();
  P = null;
}

const mk = (geo, mat, parent, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

// ---------------------------------------------------------------- medusa
function makeStrands() {
  const pos = [];
  const col = [];
  const idx = [];
  const meta = []; // por vértice: fracción f, fase
  const strand = (cx, cz, len, segs, rad0, rad1, sides, spiral, phase, tint) => {
    const start = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const r = rad0 + (rad1 - rad0) * f;
      const ox = Math.cos(f * 9 * spiral + phase) * 0.07 * spiral * (1 - f * 0.5);
      const oz = Math.sin(f * 9 * spiral + phase) * 0.07 * spiral * (1 - f * 0.5);
      const fade = (1 - f * 0.85) * tint;
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        pos.push(cx + ox + Math.cos(a) * r, -f * len, cz + oz + Math.sin(a) * r);
        col.push(0.55 * fade, 0.26 * fade, 0.46 * fade);
        meta.push(f, phase, len);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < sides; j++) {
        const a = start + i * sides + j;
        const b = start + i * sides + ((j + 1) % sides);
        idx.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  };
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    strand(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 1.5 + (k % 3) * 0.3, 18, 0.014, 0.004, 4, 0, k * 1.7, 0.8);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.7;
    strand(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 1.0, 14, 0.055, 0.012, 6, 1, k * 2.1, 1.0);
  }
  const g = new THREE.BufferGeometry();
  const arr = new Float32Array(pos);
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.8, 0), 2.5);
  return { g, base: arr.slice(), meta: new Float32Array(meta) };
}

function jelly() {
  const p = parts();
  const root = new THREE.Group();
  const bell = new THREE.Group();
  root.add(bell);
  bell.scale.y = 0.85;
  const dome = mk(p.bellG, p.bell, bell);
  dome.renderOrder = 2;
  mk(p.rimG, p.rimMat, bell);
  const inner = mk(p.innerG, p.inner, bell);
  inner.renderOrder = 3;
  const halo = new THREE.Sprite(p.halo);
  halo.scale.setScalar(3.6);
  halo.position.y = 0.25;
  root.add(halo);
  const s = makeStrands();
  const strands = new THREE.Mesh(s.g, p.strand);
  strands.renderOrder = 1;
  root.add(strands);
  const phase = Math.random() * 6;
  const posAttr = s.g.attributes.position;
  return {
    root,
    update(t) {
      const pulse = Math.sin(t * 4 + phase);
      bell.scale.set(1 + pulse * 0.08, 0.85 * (1 - pulse * 0.12), 1 + pulse * 0.08);
      halo.scale.setScalar(3.6 + pulse * 0.25);
      const arr = posAttr.array;
      const base = s.base;
      const meta = s.meta;
      const n = meta.length / 3;
      for (let i = 0; i < n; i++) {
        const f = meta[i * 3];
        const ph = meta[i * 3 + 1];
        const w = f * f * 0.5 + f * 0.08;
        arr[i * 3] = base[i * 3] + Math.sin(t * 2.4 - f * 5 + ph + phase) * w;
        arr[i * 3 + 1] = base[i * 3 + 1] * (1 - pulse * 0.07);
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 2.0 - f * 4 + ph + phase) * w * 0.6;
      }
      posAttr.needsUpdate = true;
    },
    dispose() {
      s.g.dispose();
    },
  };
}

// ---------------------------------------------------------------- mina
function mine() {
  const p = parts();
  const root = new THREE.Group();
  const ball = mk(p.mineG, p.mine, root);
  ball.castShadow = true;
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) dirs.push([sx, sy, sz]);
  const horns = new THREE.InstancedMesh(p.hornG, p.hornMat, dirs.length);
  const m4 = new THREE.Matrix4();
  dirs.forEach((d, i) => {
    const v = new THREE.Vector3(...d).normalize();
    m4.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v));
    horns.setMatrixAt(i, m4);
  });
  horns.castShadow = true;
  root.add(horns);
  // cinturones con remaches
  const b1 = mk(p.beltG, p.metal, root);
  b1.rotation.x = Math.PI / 2;
  const b2 = mk(p.beltG, p.metal, root);
  const rivets = new THREE.InstancedMesh(p.rivetG, p.metal, 32);
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2;
    m4.makeTranslation(Math.cos(a) * 0.64, 0, Math.sin(a) * 0.64);
    rivets.setMatrixAt(k, m4);
    m4.makeTranslation(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0);
    rivets.setMatrixAt(16 + k, m4);
  }
  root.add(rivets);
  // luz roja que parpadea, sobre una base
  const lp = new THREE.Vector3(0, 0.707, 0.707);
  const base = mk(p.capG, p.metal, root);
  base.position.copy(lp).multiplyScalar(0.61);
  base.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lp);
  const light = mk(p.lightG, p.lightOn, root);
  light.position.copy(lp).multiplyScalar(0.7);
  const halo = new THREE.Sprite(p.redHalo.clone());
  halo.position.copy(light.position);
  halo.scale.setScalar(1.5);
  root.add(halo);
  // cadena rota colgando
  const chain = new THREE.Group();
  chain.position.set(0, -0.6, 0);
  root.add(chain);
  const links = [];
  let parent = chain;
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    g.position.y = i === 0 ? 0 : -0.15;
    parent.add(g);
    const l = mk(i === 4 ? p.brokenG : p.linkG, p.chainMat, g, 0, -0.09, 0);
    l.scale.y = 1.45;
    l.rotation.y = (i % 2) * (Math.PI / 2);
    if (i === 4) l.rotation.z = 0.6;
    links.push(g);
    parent = g;
  }
  const phase = Math.random() * 6;
  return {
    root,
    update(t) {
      const k = Math.sin(t * 6 + phase);
      const on = k > 0;
      light.material = on ? p.lightOn : p.lightOff;
      halo.material.opacity = Math.max(0, k) * 0.9;
      root.rotation.z = Math.sin(t * 1.5 + phase) * 0.2;
      links.forEach((g, i) => (g.rotation.z = Math.sin(t * 1.8 + phase - i * 0.6) * (0.12 + i * 0.05) - root.rotation.z * 0.4));
    },
    dispose() {
      horns.dispose();
      rivets.dispose();
      halo.material.dispose();
    },
  };
}

// ---------------------------------------------------------------- ancla
function anchor() {
  const p = parts();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const iron = mk(p.ironG, p.iron, body);
  iron.castShadow = true;
  // percebes y algas
  let s = 17;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const barn = new THREE.InstancedMesh(p.barnG, p.barn, 48);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 48; i++) {
    if (i < 28) {
      const a = rnd() * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 0.11, -0.9 + rnd() * 1.7, Math.sin(a) * 0.11);
    } else {
      const a = rnd() * Math.PI;
      dummy.position.set(Math.cos(a) * 0.82, -0.95 - Math.sin(a) * 0.82, (rnd() - 0.5) * 0.15);
    }
    dummy.scale.setScalar(0.6 + rnd() * 1.1);
    dummy.rotation.set(rnd() * 3, rnd() * 3, 0);
    dummy.updateMatrix();
    barn.setMatrixAt(i, dummy.matrix);
  }
  body.add(barn);
  const weeds = new THREE.InstancedMesh(p.weedG, p.weed, 7);
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.82 * (i % 2 ? 1 : -1), -1.0 - Math.abs(Math.sin(a)) * 0.2, 0);
    if (i > 4) dummy.position.set((rnd() - 0.5) * 0.9, 0.8, 0);
    dummy.scale.set(1, 0.6 + rnd() * 0.8, 1);
    dummy.rotation.set(0, rnd() * 3, (rnd() - 0.5) * 0.4);
    dummy.updateMatrix();
    weeds.setMatrixAt(i, dummy.matrix);
  }
  body.add(weeds);
  // cadena con eslabones reales hasta la superficie (no se mueve con el balanceo)
  const N = 86;
  const chain = new THREE.InstancedMesh(p.chainLinkG, p.chainMat, N);
  for (let i = 0; i < N; i++) {
    dummy.position.set(0, 1.5 + i * 0.26, 0);
    dummy.rotation.set(0, (i % 2) * (Math.PI / 2), 0);
    dummy.scale.set(1, 1.45, 1);
    dummy.updateMatrix();
    chain.setMatrixAt(i, dummy.matrix);
  }
  chain.frustumCulled = false;
  root.add(chain);
  return {
    root,
    update(t) {
      body.rotation.z = Math.sin(t * 2.2) * 0.12; // se balancea
    },
    dispose() {
      barn.dispose();
      weeds.dispose();
      chain.dispose();
    },
  };
}

// ---------------------------------------------------------------- pez espada
function swordProfile(u) {
  const f = u < 0.35 ? Math.pow(Math.sin((u / 0.35) * Math.PI * 0.5), 0.8) : 1 - 0.88 * Math.pow((u - 0.35) / 0.65, 1.6);
  return [0.34 * f, 0.26 * f, 0, 0.9];
}
const S_NOSE = 1.2;
const S_TAIL = -1.4;
const S_LEN = S_NOSE - S_TAIL;

// pez espada: cuerpo plateado-azul, espada larga adelante (mira hacia +x; game.js lo da vuelta)
function sword() {
  const p = parts();
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const geo = loftGeometry({ x0: S_NOSE, x1: S_TAIL, segs: 40, ring: 18, profile: swordProfile });
  const body = mk(geo, p.fish, model);
  body.castShadow = true;
  const base = geo.attributes.position.array.slice();
  mk(p.bladeG, p.bladeMat, model, 2.2, 0.0, 0).castShadow = true;
  const holders = [];
  const holder = (x, y, z = 0) => {
    const h = new THREE.Group();
    h.position.set(x, y, z);
    h.userData = { x, y, z };
    model.add(h);
    holders.push(h);
    return h;
  };
  mk(p.sailG, p.fishFin, holder(0.1, 0.3));
  const d2 = mk(p.sailG, p.fishFin, holder(-0.95, 0.12));
  d2.scale.setScalar(0.22);
  const an = mk(p.sailG, p.fishFin, holder(-0.9, -0.12));
  an.scale.setScalar(0.2);
  an.rotation.x = Math.PI;
  for (const sd of [-1, 1]) {
    const h = holder(0.4, -0.25, sd * 0.17);
    const f = mk(p.pectG, p.fishFin, h);
    f.rotation.x = sd * 2.0;
    const ring = mk(p.eyeG, p.eyeRing, model, 0.8, 0.1, sd * 0.2);
    ring.scale.setScalar(1.05);
    mk(p.pupilG, p.eyeBlack, model, 0.82, 0.1, sd * 0.235);
  }
  const caudal = holder(S_TAIL + 0.05, 0);
  mk(p.forkG, p.fishFin, caudal);
  const phase = Math.random() * 6;
  const sz = (x, w) => {
    const xn = (S_NOSE - x) / S_LEN;
    return (0.015 + 0.3 * xn * xn) * Math.sin(5 * xn - w);
  };
  return {
    root,
    update(t) {
      const w = t * 13 + phase;
      const pos = geo.attributes.position.array;
      const rs = 19;
      for (let i = 0; i <= 40; i++) {
        const o = i * rs * 3;
        const dz = sz(base[o], w);
        for (let j = 0; j < rs; j++) pos[o + j * 3 + 2] = base[o + j * 3 + 2] + dz;
      }
      geo.attributes.position.needsUpdate = true;
      for (const h of holders) {
        const x = h.userData.x;
        h.position.z = h.userData.z + sz(x, w);
        h.rotation.y = -Math.atan((sz(x - 0.05, w) - sz(x + 0.05, w)) / 0.1) * -1;
      }
      caudal.rotation.y += Math.sin(w - 0.6) * 0.3;
    },
    dispose() {
      geo.dispose();
    },
  };
}

const BUILDERS = { jelly, mine, anchor, sword };
export const createHazard = (kind) => BUILDERS[kind]();
