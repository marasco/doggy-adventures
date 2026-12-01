import * as THREE from 'three';
import { canvasTexture, makeNoise } from '../../shared/quality.js';

// Tiburón procedural. Mira hacia +x en su propio espacio; game.js lo da vuelta (nada hacia -x).
// Cuerpo "loft" (secciones elípticas) con piel contrasombreada, branquias pintadas y nado ondulante
// del cuerpo entero. Largo total ≈ 4,7 m. API: { root, update(t), setOpen(o), setBulge(on), dispose() }.

const NOSE = 1.95;
const TAIL = -1.9;
const LEN = NOSE - TAIL;

// Cuerpo de revolución con perfil variable. profile(u) → [ry, rz, yc, bellyK]; u = 0 en la nariz, 1 en la cola.
export function loftGeometry({ x0, x1, segs = 56, ring = 24, profile }) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = x0 + (x1 - x0) * u;
    const [ry, rz, yc, bk] = profile(u);
    for (let j = 0; j <= ring; j++) {
      const th = (j / ring) * Math.PI * 2;
      const cy = Math.cos(th);
      pos.push(x, yc + cy * ry * (cy < 0 ? bk : 1), Math.sin(th) * rz);
      uv.push(u, j / ring);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * (ring + 1) + j;
      const b = a + ring + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function sharkProfile(u) {
  let f;
  if (u < 0.42) f = Math.pow(Math.sin((u / 0.42) * Math.PI * 0.5), 0.7);
  else f = 1 - 0.9 * Math.pow((u - 0.42) / 0.58, 1.5);
  return [0.62 * f, 0.53 * f, 0, 0.92];
}
const bodyBottom = (x) => {
  const [ry, , , bk] = sharkProfile((NOSE - x) / LEN);
  return -ry * bk;
};

function skinTextures() {
  const noise = makeNoise(7);
  const color = canvasTexture(512, 512, (g, w, h) => {
    const img = g.createImageData(w, h);
    const back = [0.33, 0.45, 0.55];
    const belly = [0.93, 0.96, 0.97];
    for (let y = 0; y < h; y++) {
      const v = 1 - y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const d = Math.abs(v - 0.5) * 2; // 1 en el lomo, 0 en la panza
        const warp = (noise(u * 6, v * 6, 3) - 0.5) * 0.2;
        const m = smooth(0.42, 0.6, d + warp);
        const sp = 0.9 + noise(u * 90, v * 90, 2) * 0.2;
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          let val = (belly[c] + (back[c] - belly[c]) * m) * sp;
          // el lomo se oscurece un poco hacia arriba
          val *= 1 - 0.18 * smooth(0.7, 1, d);
          img.data[i + c] = Math.min(255, val * 255);
        }
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    drawSlits(g, w, h, '#1b2832', 3);
  });
  const bump = canvasTexture(
    256,
    256,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = 0.5 + (noise((x / w) * 110, (y / h) * 110, 2) - 0.5) * 0.7;
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = n * 255;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      drawSlits(g, w, h, '#000', 2);
    },
    { colorSpace: THREE.NoColorSpace },
  );
  return { color, bump };
}
function drawSlits(g, w, h, col, lw) {
  g.strokeStyle = col;
  g.fillStyle = col;
  g.lineCap = 'round';
  g.lineWidth = lw * (w / 512 < 1 ? 1 : 1.6);
  for (const vc of [0.25, 0.75]) {
    for (let k = 0; k < 5; k++) {
      const u = 0.255 + k * 0.027;
      const half = 0.05 + 0.006 * (4 - k);
      g.beginPath();
      g.moveTo(u * w, (1 - (vc - half)) * h);
      g.quadraticCurveTo((u + 0.012) * w, (1 - vc) * h, u * w, (1 - (vc + half)) * h);
      g.stroke();
    }
  }
  for (const vc of [0.12, 0.88]) {
    g.beginPath();
    g.ellipse(0.052 * w, (1 - vc) * h, 0.006 * w, 0.012 * h, 0.4, 0, Math.PI * 2);
    g.fill();
  }
}

function finGeometry(shape, depth = 0.05) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

let P = null;
function getParts() {
  if (P) return P;
  const tex = skinTextures();
  const dorsal = new THREE.Shape();
  dorsal.moveTo(0.5, -0.1);
  dorsal.lineTo(0.5, 0);
  dorsal.quadraticCurveTo(0.22, 0.5, -0.3, 0.85);
  dorsal.quadraticCurveTo(-0.3, 0.35, -0.5, 0);
  dorsal.lineTo(-0.5, -0.1);
  const pect = new THREE.Shape();
  pect.moveTo(0.25, 0);
  pect.quadraticCurveTo(0.12, 0.55, -0.55, 0.95);
  pect.quadraticCurveTo(-0.15, 0.5, -0.15, 0);
  pect.lineTo(0.25, 0);
  const caudal = new THREE.Shape();
  caudal.moveTo(0.1, 0.06);
  caudal.quadraticCurveTo(-0.3, 0.35, -0.95, 1.0);
  caudal.quadraticCurveTo(-0.55, 0.35, -0.5, 0);
  caudal.quadraticCurveTo(-0.55, -0.3, -0.65, -0.65);
  caudal.quadraticCurveTo(-0.2, -0.2, 0.1, -0.05);
  caudal.lineTo(0.1, 0.06);
  const tooth = new THREE.ConeGeometry(0.045, 0.16, 3, 1);
  tooth.translate(0, 0.08, 0);
  const jawBowl = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  P = {
    tex,
    skin: new THREE.MeshPhysicalMaterial({ map: tex.color, bumpMap: tex.bump, bumpScale: 0.8, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
    fin: new THREE.MeshStandardMaterial({ color: 0x4f6d83, roughness: 0.55, metalness: 0.05 }),
    jawMat: new THREE.MeshStandardMaterial({ color: 0xdfe9ee, roughness: 0.5 }),
    gum: new THREE.MeshStandardMaterial({ color: 0x9a3344, roughness: 0.45, emissive: 0x2a0710 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x4a1019, roughness: 0.6 }),
    toothMat: new THREE.MeshStandardMaterial({ color: 0xf6f3e6, roughness: 0.3 }),
    eye: new THREE.MeshPhysicalMaterial({ color: 0x07090c, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
    dog: new THREE.MeshStandardMaterial({ color: 0x9a4f22, roughness: 0.7 }),
    dorsalG: finGeometry(dorsal),
    pectG: finGeometry(pect, 0.04),
    caudalG: finGeometry(caudal, 0.06),
    toothG: tooth,
    jawBowlG: jawBowl,
    discG: new THREE.CircleGeometry(1, 20),
    eyeG: new THREE.SphereGeometry(0.075, 14, 10),
    bulgeG: new THREE.SphereGeometry(0.42, 14, 10),
    cavityG: new THREE.SphereGeometry(1, 14, 8),
  };
  return P;
}
export function disposeSharkAssets() {
  if (!P) return;
  for (const v of Object.values(P)) {
    if (v?.dispose) v.dispose();
  }
  P.tex.color.dispose();
  P.tex.bump.dispose();
  P = null;
}

const dummy = new THREE.Object3D();
function teethRow(geo, mat, count, a, b, cx, size, up, yAt, zScale = 1) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  for (let i = 0; i < count; i++) {
    const phi = -1.95 + (3.9 * i) / (count - 1);
    const x = cx + a * Math.cos(phi);
    const z = b * Math.sin(phi);
    dummy.position.set(x, yAt(x), z);
    dummy.rotation.set(up ? 0 : Math.PI, 0, 0);
    // los dientes laterales se inclinan hacia adentro
    dummy.rotation.z = -Math.sin(phi) * 0.0;
    dummy.rotation.x += (up ? -1 : 1) * Math.sin(phi) * 0.35;
    const s = size * (0.8 + 0.4 * Math.cos(phi * 0.8));
    dummy.scale.set(s, s, s * 0.45 * zScale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.castShadow = false;
  return mesh;
}

export function createShark() {
  const p = getParts();
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const disposables = [];

  // ----- cuerpo con piel -----
  const bodyGeo = loftGeometry({ x0: NOSE, x1: TAIL, segs: 60, ring: 24, profile: sharkProfile });
  disposables.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, p.skin);
  body.castShadow = true;
  model.add(body);
  const basePos = bodyGeo.attributes.position.array.slice();
  const ringCount = 61;
  const ringSize = 25;

  const holder = (x, y, z = 0) => {
    const h = new THREE.Group();
    h.position.set(x, y, z);
    h.userData = { x, y, z };
    model.add(h);
    return h;
  };
  const mesh = (geo, mat, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // ----- aletas -----
  const dorsalH = holder(0.05, 0.5);
  mesh(p.dorsalG, p.fin, dorsalH);
  const dorsal2H = holder(-1.15, 0.28);
  const d2 = mesh(p.dorsalG, p.fin, dorsal2H);
  d2.scale.setScalar(0.28);
  const analH = holder(-1.1, -0.26);
  const an = mesh(p.dorsalG, p.fin, analH);
  an.scale.set(0.3, 0.28, 0.28);
  an.rotation.x = Math.PI;
  const pects = [-1, 1].map((s) => {
    const h = holder(0.55, -0.46, s * 0.3);
    const f = mesh(p.pectG, p.fin, h);
    f.rotation.x = s * 2.1;
    f.userData.s = s;
    return { h, f, s };
  });
  const caudalH = holder(TAIL + 0.05, 0);
  mesh(p.caudalG, p.fin, caudalH);

  // ----- cabeza: ojos, boca, dientes -----
  for (const s of [-1, 1]) {
    const e = mesh(p.eyeG, p.eye, model);
    e.position.set(1.3, 0.15, s * 0.355);
    e.castShadow = false;
  }
  const cavity = new THREE.Mesh(p.cavityG, p.mouth);
  cavity.position.set(1.38, bodyBottom(1.38) + 0.02, 0);
  cavity.scale.set(0.5, 0.07, 0.27);
  model.add(cavity);
  const up = teethRow(p.toothG, p.toothMat, 15, 0.36, 0.26, 1.3, 0.8, false, (x) => bodyBottom(x) + 0.05);
  const up2 = teethRow(p.toothG, p.toothMat, 11, 0.27, 0.19, 1.28, 0.6, false, (x) => bodyBottom(x) + 0.06);
  model.add(up, up2);
  disposables.push(up, up2);

  // mandíbula de abajo con pivote atrás: se abre para comerse a doggy
  const jaw = new THREE.Group();
  jaw.position.set(0.9, -0.36, 0);
  model.add(jaw);
  const bowl = new THREE.Mesh(p.jawBowlG, p.jawMat);
  bowl.position.set(0.42, 0.04, 0);
  bowl.scale.set(0.5, 0.13, 0.3);
  jaw.add(bowl);
  const gumDisc = new THREE.Mesh(p.discG, p.gum);
  gumDisc.rotation.x = -Math.PI / 2;
  gumDisc.position.set(0.42, 0.04, 0);
  gumDisc.scale.set(0.5, 0.3, 1);
  jaw.add(gumDisc);
  const lo = teethRow(p.toothG, p.toothMat, 15, 0.38, 0.27, 0.42, 0.8, true, () => 0.04);
  const lo2 = teethRow(p.toothG, p.toothMat, 11, 0.29, 0.2, 0.42, 0.6, true, () => 0.04);
  jaw.add(lo, lo2);
  disposables.push(lo, lo2);

  // bulto con forma de perro adentro de la panza (aparece después de comérselo)
  const bulge = new THREE.Mesh(p.bulgeG, p.dog);
  bulge.position.set(0.5, -0.5, 0);
  bulge.scale.set(1.5, 0.9, 1);
  bulge.visible = false;
  model.add(bulge);

  const phase = Math.random() * 6;
  const swayZ = (x, w) => {
    const xn = (NOSE - x) / LEN;
    return (0.02 + 0.34 * xn * xn) * Math.sin(5.2 * xn - w);
  };
  const swayY = (x, w) => {
    const xn = (NOSE - x) / LEN;
    return 0.1 * (0.02 + 0.34 * xn * xn) * 3 * Math.sin(5.2 * xn - w + 1.6);
  };
  const place = (h, w, extraZ = 0) => {
    const x = h.userData.x;
    h.position.z = h.userData.z + swayZ(x, w) + extraZ;
    h.position.y = h.userData.y + swayY(x, w);
    const slope = (swayZ(x - 0.05, w) - swayZ(x + 0.05, w)) / 0.1;
    h.rotation.y = -Math.atan(slope) * -1;
  };

  return {
    root,
    // open: 0 = cerrada, 1 = abierta del todo
    setOpen(open) {
      jaw.rotation.z = -open * 0.75;
    },
    setBulge(on) {
      bulge.visible = on;
    },
    update(t) {
      const w = t * 7 + phase;
      const pos = bodyGeo.attributes.position.array;
      for (let i = 0; i < ringCount; i++) {
        const o = i * ringSize * 3;
        const bx = basePos[o];
        const dz = swayZ(bx, w);
        const dy = swayY(bx, w);
        for (let j = 0; j < ringSize; j++) {
          const k = o + j * 3;
          pos[k + 1] = basePos[k + 1] + dy;
          pos[k + 2] = basePos[k + 2] + dz;
        }
      }
      bodyGeo.attributes.position.needsUpdate = true;
      for (const h of [dorsalH, dorsal2H, analH, caudalH]) place(h, w);
      caudalH.rotation.y += Math.sin(w - 0.6) * 0.25;
      for (const { h, s } of pects) {
        place(h, w);
        h.rotation.x = s * 0.05 + Math.sin(t * 2 + phase) * 0.06 * s;
      }
      model.position.y = Math.sin(t * 2 + phase) * 0.1;
      model.rotation.y = Math.sin(w - 0.4) * 0.05;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
