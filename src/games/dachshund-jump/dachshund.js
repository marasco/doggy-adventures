import * as THREE from 'three';
import { canvasTexture, makeNoise } from '../../shared/quality.js';

const FUR = 0xa4501f;
const FUR_DARK = 0x6a3515;

// Los perros (colores de pelaje). `tan`: el negro y marrón lleva manchas marrones (hocico, cejas, pecho y patas).
const DOGS = {
  cafe: { fur: FUR, dark: FUR_DARK, sheen: 0xffd9b0 },
  bicolor: { fur: 0x3b302b, dark: 0x1e1713, sheen: 0xb89a80, tan: 0xb8702f },
  crema: { fur: 0xcfa43e, dark: 0xa77c28, sheen: 0xffe9a8 },
  gris: { fur: 0x8f959c, dark: 0x5e646b, sheen: 0xe3e8f0 },
};

// ---------- texturas procedurales (se arman una sola vez y las comparten todos los perros) ----------
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function paint(size, fn, { srgb = true, repeat = [1, 1] } = {}) {
  const tex = canvasTexture(
    size,
    size,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const c = fn(x / w, y / h);
          const k = (y * w + x) * 4;
          img.data[k] = Math.min(1, Math.max(0, c[0])) * 255;
          img.data[k + 1] = Math.min(1, Math.max(0, c[1])) * 255;
          img.data[k + 2] = Math.min(1, Math.max(0, c[2])) * 255;
          img.data[k + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    },
    { colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace },
  );
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; // sin costuras visibles
  tex.repeat.set(repeat[0], repeat[1]);
  return tex;
}

let TEX = null;
function textures() {
  if (TEX) return TEX;
  const n1 = makeNoise(3);
  const n2 = makeNoise(17);
  const n3 = makeNoise(29);
  const grain = (u, v) => 0.55 + 0.6 * (0.55 * n2(u * 46, v * 46, 2) + 0.45 * n1(u * 7, v * 7, 3));
  TEX = {
    fur: paint(256, (u, v) => {
      const g = grain(u, v);
      return [g, g * 0.97, g * 0.94];
    }, { repeat: [2, 2] }),
    furBump: paint(256, (u, v) => {
      const g = n2(u * 64, v * 40, 2) * 0.7 + n3(u * 20, v * 12, 2) * 0.3;
      return [g, g, g];
    }, { srgb: false, repeat: [2, 2] }),
    // gato: rayas de tigre alrededor del cuerpo (las bandas corren a lo largo de v)
    tabby: paint(256, (u, v) => {
      const w = n1(u * 3, v * 3, 2) * 1.4;
      const brk = (n3(u * 9, v * 5, 2) - 0.5) * 0.7;
      const s = smooth(0.52, 0.68, Math.sin((v * 9 + w) * Math.PI * 2) * 0.5 + 0.5 + brk);
      const g = grain(u, v);
      const base = [0.98, 0.62, 0.27];
      const dark = [0.66, 0.31, 0.1];
      return [0, 1, 2].map((k) => (base[k] + (dark[k] - base[k]) * s) * Math.min(1.1, g * 1.1));
    }),
    // pan: dorado, tostado en manchas, con poros
    bread: paint(256, (u, v) => {
      const t = n1(u * 5, v * 5, 4);
      const toast = smooth(0.42, 0.7, t);
      const pores = smooth(0.62, 0.8, n2(u * 40, v * 40, 1));
      const c = [0.96 - toast * 0.2, 0.74 - toast * 0.26, 0.4 - toast * 0.2];
      return c.map((x) => x * (1 - pores * 0.18));
    }),
    breadBump: paint(256, (u, v) => {
      const g = n2(u * 30, v * 30, 3);
      return [g, g, g];
    }, { srgb: false }),
    // tiburón: gris suave con grano finísimo
    skin: paint(256, (u, v) => {
      const g = 0.84 + 0.2 * n2(u * 60, v * 60, 2) + 0.06 * n1(u * 5, v * 5, 2);
      return [g, g * 1.01, g * 1.03];
    }, { repeat: [2, 2] }),
    skinBump: paint(128, (u, v) => {
      const g = n2(u * 40, v * 40, 2);
      return [g, g, g];
    }, { srgb: false, repeat: [2, 2] }),
    // chapita de la correa: grabado de un hueso
    tag: canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#f1cf6a';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a8801f';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(w / 2, h / 2, w / 2 - 8, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#a8801f';
      g.fillRect(34, 56, 60, 16);
      for (const [x, y] of [[34, 52], [34, 76], [94, 52], [94, 76]]) {
        g.beginPath();
        g.arc(x, y, 10, 0, Math.PI * 2);
        g.fill();
      }
    }),
  };
  return TEX;
}

// Color por vértice para el vientre claro y el lomo más oscuro (según hacia dónde mira la normal).
// `axis`: 'x' | 'y' = componente de la normal que apunta "hacia arriba" en el mundo; null = parejo.
const BACK = [0.84, 0.8, 0.8];
const BELLY = [1.2, 1.12, 1.0];
function shade(geo, axis = null) {
  const n = geo.attributes.normal;
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const c = axis === 'x' ? n.getX(i) : axis === 'y' ? n.getY(i) : 0;
    const t = axis ? smooth(-0.55, 0.45, c) : 0.5;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = BELLY[k] + (BACK[k] - BELLY[k]) * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function earGeo(side, len = 0.5, wid = 0.115, thick = 0.034) {
  const g = new THREE.SphereGeometry(1, 18, 16);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (1 - p.getY(i)) / 2; // 0 arriba (pegado a la cabeza) … 1 punta
    const w = 0.62 + 0.5 * Math.sin(Math.PI * t);
    p.setXYZ(i, p.getX(i) * wid * w - 0.05 * t * t, -t * len, p.getZ(i) * thick + side * 0.03 * t);
  }
  g.computeVertexNormals();
  return g;
}

function finShape(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const q = pts[i];
    if (q.length === 4) s.quadraticCurveTo(q[0], q[1], q[2], q[3]);
    else s.lineTo(q[0], q[1]);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.0175);
  return g;
}

// Perro salchicha hecho con primitivas. Origen = centro del cuerpo a nivel de patas,
// mira hacia +x. `root` se orienta con la pendiente; `model` se da vuelta al cambiar de sentido.
// Los disfraces (ver setCostume) tiñen el pelaje y agregan piezas; ids en src/shared/costumes.js.
export function createDachshund(costume = 'classic', dogId = 'cafe') {
  const T = textures();
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const body = new THREE.Group(); // todo lo que sube y baja al trotar
  model.add(body);

  // ---------- materiales ----------
  const fur = new THREE.MeshPhysicalMaterial({
    color: FUR,
    map: T.fur,
    bumpMap: T.furBump,
    bumpScale: 0.5,
    roughness: 0.88,
    vertexColors: true,
    sheen: 0.7,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xffd9b0),
  });
  const furDark = new THREE.MeshStandardMaterial({ color: FUR_DARK, map: T.fur, bumpMap: T.furBump, bumpScale: 0.4, roughness: 0.9 });
  // pelaje de las partes que en el perro negro y marrón van marrones (hocico, pecho, patas); en los demás es igual a `fur`
  const furB = fur.clone();
  const nose = new THREE.MeshPhysicalMaterial({ color: 0x0c0a0a, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const iris = new THREE.MeshPhysicalMaterial({ color: 0x6d3511, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x050403, roughness: 0.1, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xe9707f, roughness: 0.38 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x3a1420, roughness: 0.6 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2b1c1c, roughness: 0.55 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x1d1612, roughness: 0.35 });
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.5 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xff0068, roughness: 0.42 });
  const tagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.tag, metalness: 1, roughness: 0.28 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xd9d9de, metalness: 1, roughness: 0.25 });

  const add = (parent, geo, material, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  };
  const tiny = { cast: false, receive: false };
  const sph = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);

  // ---------- torso: pecho profundo, lomo largo ----------
  const torso = add(body, shade(new THREE.CapsuleGeometry(0.27, 1.05, 10, 28), 'x'), fur, 0, 0.64, 0);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(1, 1, 0.9);
  const chest = add(body, shade(sph(0.3, 24, 18), 'y'), furB, 0.46, 0.62, 0);
  chest.scale.set(1.05, 1.02, 0.9);
  const rump = add(body, shade(sph(0.27, 20, 14), 'y'), fur, -0.55, 0.62, 0);
  rump.scale.set(1, 0.98, 0.88);

  // cuello y cabeza
  const neck = add(body, shade(new THREE.CapsuleGeometry(0.19, 0.2, 8, 18)), fur, 0.85, 0.88, 0);
  neck.rotation.z = Math.atan2(0.2, 0.26) - Math.PI / 2;
  neck.scale.z = 0.92;

  const head = new THREE.Group();
  head.position.set(0.98, 0.98, 0);
  body.add(head);
  add(head, shade(sph(0.26, 24, 18), 'y'), fur, 0, 0, 0).scale.set(1, 0.95, 0.9);
  const snout = add(head, shade(sph(0.1, 20, 14), 'y'), furB, 0.33, -0.09, 0);
  snout.scale.set(2.5, 0.98, 0.98);
  snout.rotation.z = -0.1;
  const jaw = add(head, shade(sph(0.075, 16, 10), 'y'), furB, 0.28, -0.17, 0);
  jaw.scale.set(2.3, 0.55, 0.9);
  jaw.rotation.z = -0.06;
  const noseMesh = add(head, sph(0.062, 16, 12), nose, 0.585, -0.07, 0);
  noseMesh.scale.set(0.85, 0.75, 1.1);
  for (const s of [-1, 1]) add(head, new THREE.CapsuleGeometry(0.006, 0.4, 2, 6), mouthMat, 0.3, -0.142, s * 0.086, tiny).rotation.z = Math.PI / 2 - 0.08;

  // ojos: iris cálido, pupila, brillo y ceja
  const pupils = [];
  const browSpots = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.14, 0.08, s * 0.185);
    head.add(eye);
    add(eye, sph(0.054, 14, 12), iris, 0, 0, 0, tiny).scale.set(1, 1, 0.8);
    const pu = add(eye, sph(0.034, 12, 10), pupilMat, 0.008, 0, s * 0.024, tiny);
    pupils.push(pu);
    add(eye, sph(0.013, 8, 6), glint, 0.026, 0.026, s * 0.036, tiny);
    const brow = add(head, sph(0.04, 10, 8), furDark, 0.15, 0.175, s * 0.16, tiny);
    brow.scale.set(1.5, 0.45, 0.7);
    brow.rotation.z = 0.12;
    const spot = add(head, sph(0.05, 10, 8), furB, 0.17, 0.2, s * 0.15, tiny); // ceja marrón del perro negro y marrón
    spot.scale.set(1.3, 0.6, 0.8);
    browSpots.push(spot);
  }

  // bigotes finos
  const whiskers = [];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const g = new THREE.Group();
      g.position.set(0.4, -0.065 - k * 0.012, s * 0.085);
      g.rotation.y = -s * (0.45 + k * 0.28);
      g.rotation.z = (k - 1) * 0.14;
      head.add(g);
      const w = add(g, new THREE.CylinderGeometry(0.004, 0.0015, 0.26, 4), whiskerMat, 0.13, 0, 0, tiny);
      w.rotation.z = Math.PI / 2;
      whiskers.push(g);
    }
  }

  // lengua (sale al correr y al nadar)
  const tongue = new THREE.Group();
  tongue.position.set(0.44, -0.17, 0);
  head.add(tongue);
  add(tongue, new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), tongueMat, 0.02, -0.07, 0, tiny).scale.set(1, 1, 0.45);
  tongue.visible = false;

  // orejas largas que cuelgan (pivote arriba para poder aletear)
  const ears = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(-0.04, 0.17, s * 0.235);
    pivot.rotation.x = s * 0.12;
    head.add(pivot);
    add(pivot, earGeo(s), furDark, 0, 0, 0);
    ears.push(pivot);
  }

  // collar con chapita metálica, perpendicular al cuello
  const neckAxis = new THREE.Vector3(0.26, 0.2, 0).normalize();
  const neckC = new THREE.Vector3(0.86, 0.87, 0);
  const collar = add(body, new THREE.TorusGeometry(0.205, 0.04, 10, 36), collarMat, neckC.x, neckC.y, 0);
  collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), neckAxis);
  const under = new THREE.Vector3(neckAxis.y, -neckAxis.x, 0).multiplyScalar(0.205); // hacia abajo y adelante
  const ring = add(body, new THREE.TorusGeometry(0.03, 0.008, 6, 14), ringMat, neckC.x + under.x, neckC.y + under.y - 0.01, 0, tiny);
  ring.rotation.y = Math.PI / 2;
  const tag = add(body, new THREE.CylinderGeometry(0.055, 0.055, 0.012, 24), tagMat, neckC.x + under.x + 0.02, neckC.y + under.y - 0.075, 0, tiny);
  tag.rotation.z = Math.PI / 2 - 0.15;

  // cola curva (segmentos encadenados) — `tailTip` es el extremo, para colgar piezas
  const tail = new THREE.Group();
  tail.position.set(-0.92, 0.72, 0);
  tail.rotation.z = 1.0;
  body.add(tail);
  add(tail, shade(new THREE.CylinderGeometry(0.05, 0.075, 0.22, 10)), fur, 0, 0.1, 0);
  const tail2 = new THREE.Group();
  tail2.position.y = 0.2;
  tail2.rotation.z = -0.3;
  tail.add(tail2);
  add(tail2, shade(new THREE.CylinderGeometry(0.036, 0.05, 0.22, 10)), fur, 0, 0.1, 0);
  const tail3 = new THREE.Group();
  tail3.position.y = 0.2;
  tail3.rotation.z = -0.34;
  tail2.add(tail3);
  add(tail3, shade(new THREE.CylinderGeometry(0.02, 0.036, 0.2, 10)), fur, 0, 0.09, 0);
  add(tail3, shade(sph(0.022, 10, 8)), fur, 0, 0.19, 0);
  const tailTip = new THREE.Group();
  tailTip.position.y = 0.19;
  tail3.add(tailTip);

  // patas con rodilla, pata, almohadilla y uñas: pivote en la cadera. Rotación z positiva = hacia adelante (+x).
  const legs = {};
  const hips = { fl: [0.58, 0.14], fr: [0.58, -0.14], bl: [-0.58, 0.14], br: [-0.58, -0.14] };
  const gThigh = shade(new THREE.CylinderGeometry(0.085, 0.062, 0.34, 12));
  const gKnee = shade(sph(0.066, 12, 10));
  const gShin = shade(new THREE.CylinderGeometry(0.055, 0.046, 0.17, 10));
  const gPaw = shade(sph(0.07, 14, 10));
  const gHaunch = shade(sph(0.14, 16, 12));
  const gPad = new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14);
  const gClaw = new THREE.ConeGeometry(0.011, 0.045, 6);
  for (const [key, [x, z]] of Object.entries(hips)) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.42, z);
    model.add(hip);
    if (key[0] === 'b') add(hip, gHaunch, fur, -0.01, -0.03, 0).scale.set(1.05, 1.15, 0.85);
    add(hip, gThigh, fur, 0, -0.09, 0);
    add(hip, gKnee, furB, 0, -0.245, 0);
    add(hip, gShin, furB, 0.005, -0.32, 0);
    const paw = add(hip, gPaw, furB, 0.04, -0.395, 0);
    paw.scale.set(1.6, 0.68, 1.15);
    add(hip, gPad, padMat, 0.03, -0.442, 0, tiny);
    for (const dz of [-0.035, 0, 0.035]) {
      const c = add(hip, gClaw, clawMat, 0.125, -0.41, dz, tiny);
      c.rotation.z = -Math.PI / 2 - 0.5;
    }
    legs[key] = hip;
  }

  // ---------- disfraces ----------
  const extras = []; // piezas del disfraz actual, para sacarlas al cambiar
  let costumeMats = [];
  const M = (color, o = {}, Cls = THREE.MeshStandardMaterial) => {
    const m = new Cls({ color, roughness: 0.7, ...o });
    costumeMats.push(m);
    return m;
  };
  const ex = (parent, geo, material, x, y, z, opts) => {
    const m = add(parent, geo, material, x, y, z, opts);
    extras.push(m);
    return m;
  };
  const exGroup = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    extras.push(g);
    return g;
  };

  const costumes = {
    classic() {},

    // pancho: el perro adentro de un pan de hot dog abierto, con la salchicha asomando, mostaza y ketchup
    pancho() {
      const bread = M(0xffffff, { map: T.bread, bumpMap: T.breadBump, bumpScale: 1.2, roughness: 0.8 });
      for (const s of [-1, 1]) {
        const half = ex(body, new THREE.CapsuleGeometry(0.235, 1.12, 10, 24), bread, 0, 0.66, s * 0.165);
        half.rotation.z = Math.PI / 2;
        half.rotation.x = -s * 0.18;
        half.scale.set(1, 1, 0.95);
      }
      const sausage = ex(body, new THREE.CapsuleGeometry(0.13, 1.18, 10, 20), M(0xb34a2c, { roughness: 0.38 }, THREE.MeshPhysicalMaterial), 0.0, 0.92, 0);
      sausage.rotation.z = Math.PI / 2;
      sausage.material.clearcoat = 0.5;
      sausage.material.clearcoatRoughness = 0.35;
      const zig = (phase, mat, y) => {
        const pts = [];
        for (let i = 0; i <= 28; i++) pts.push(new THREE.Vector3(-0.68 + i * 0.049, y + (i % 2) * 0.012, Math.sin(i * 1.6 + phase) * 0.07));
        ex(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.034, 8), mat);
      };
      const mustard = M(0xf4c900, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 }, THREE.MeshPhysicalMaterial);
      const ketchup = M(0xc8160f, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 }, THREE.MeshPhysicalMaterial);
      zig(0, mustard, 1.06);
      zig(2.4, ketchup, 1.055);
    },

    // unicornio: pelaje blanco perlado, cuerno dorado en espiral, crines y cola con degradé
    unicornio() {
      fur.color.set(0xf8eef5);
      furDark.color.set(0xf2aad2);
      nose.color.set(0x7a2a52);
      iris.color.set(0x7a3fc2);
      const hg = new THREE.ConeGeometry(0.078, 0.46, 24, 20);
      const p = hg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const k = 1 + 0.13 * Math.sin(Math.atan2(z, x) * 2 + y * 22);
        p.setXYZ(i, x * k, y, z * k);
      }
      hg.computeVertexNormals();
      const horn = ex(head, hg, M(0xffd24a, { metalness: 1, roughness: 0.22 }), 0.1, 0.47, 0);
      horn.rotation.z = -0.25;
      const grad = [0xff2f86, 0xff6fb8, 0xb25cff, 0x5c6dff, 0x24a8ff, 0x1fd6b8];
      const mats = grad.map((c) => M(c, { roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0xffffff) }, THREE.MeshPhysicalMaterial));
      const maneAt = [[0.98, 1.2], [0.8, 1.06], [0.52, 0.99], [0.24, 0.97], [-0.04, 0.97], [-0.32, 0.97]];
      maneAt.forEach(([x, y], i) => {
        const a = ex(body, sph(0.12, 14, 10), mats[i], x, y, 0);
        a.scale.set(1.15, 1, 0.8);
        const b = ex(body, sph(0.085, 12, 8), mats[Math.min(5, i + 1)], x - 0.09, y - 0.07, 0.07 * (i % 2 ? 1 : -1));
        b.scale.set(1.2, 1.1, 0.8);
      });
      for (let i = 0; i < 5; i++) {
        const t = ex(tailTip, sph(0.1 - i * 0.008, 12, 8), mats[i + 1 > 5 ? 5 : i + 1], 0.02 * (i % 2 ? 1 : -1), 0.04 + i * 0.1, 0.03 * (i % 2 ? -1 : 1));
        t.scale.set(1, 1.3, 0.9);
      }
    },

    // gato: pelaje naranja a rayas, orejas con interior rosado, nariz rosa, bigotes largos
    gato() {
      fur.color.set(0xffffff);
      fur.map = T.tabby;
      fur.needsUpdate = true;
      furDark.color.set(0x8a4a1c);
      nose.color.set(0xd86a85);
      iris.color.set(0x9ccf3a);
      pupils.forEach((p) => p.scale.set(0.3, 1.15, 1));
      whiskers.forEach((w) => w.scale.set(1.5, 1, 1));
      whiskerMat.color.set(0xffffff);
      ears.forEach((e) => (e.visible = false));
      for (const s of [-1, 1]) {
        const g = exGroup(head, -0.02, 0.2, s * 0.13);
        g.rotation.x = s * 0.22;
        const outer = add(g, shade(new THREE.ConeGeometry(0.125, 0.3, 4, 1), 'y'), fur, 0, 0.12, 0);
        outer.scale.z = 0.45;
        outer.rotation.y = Math.PI / 4;
        const inner = add(g, new THREE.ConeGeometry(0.075, 0.2, 4, 1), M(0xff9fb5, { roughness: 0.6 }), 0.035, 0.1, 0, tiny);
        inner.scale.z = 0.35;
        inner.rotation.y = Math.PI / 4;
      }
      tail.scale.set(1.4, 1.4, 1.4);
    },

    // conejo: pelaje blanco, orejas largas con interior rosado, colita de algodón, dientes
    conejo() {
      fur.color.set(0xf7f5f5);
      furDark.color.set(0xe7d3d9);
      nose.color.set(0xe58aa0);
      iris.color.set(0x4a2418);
      whiskers.forEach((w) => w.scale.set(1.25, 1, 1));
      ears.forEach((e) => (e.visible = false));
      const earBend = (len, w, th) => {
        const g = new THREE.CapsuleGeometry(w, len, 8, 16);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const t = Math.max(0, p.getY(i) / len + 0.5);
          p.setX(i, p.getX(i) - 0.12 * t * t * len);
          p.setZ(i, p.getZ(i) * th);
        }
        g.computeVertexNormals();
        return g;
      };
      const pinkMat = M(0xffb0c4, { roughness: 0.55 });
      for (const s of [-1, 1]) {
        const g = exGroup(head, -0.03, 0.2, s * 0.12);
        g.rotation.z = 0.12;
        g.rotation.x = s * 0.2;
        add(g, shade(earBend(0.5, 0.085, 0.5)), fur, 0, 0.35, 0);
        add(g, earBend(0.42, 0.052, 0.4), pinkMat, 0.005, 0.36, s * 0.026, tiny);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const f = ex(tailTip, sph(0.11, 14, 10), M(0xffffff, { map: T.fur, bumpMap: T.furBump, bumpScale: 1.5, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(0xffffff) }, THREE.MeshPhysicalMaterial), 0, 0.12 + Math.cos(a) * 0.08, Math.sin(a) * 0.08);
        f.scale.setScalar(0.95);
      }
      ex(tailTip, sph(0.17, 16, 12), M(0xffffff, { map: T.fur, bumpMap: T.furBump, bumpScale: 1.5, roughness: 0.95 }), 0, 0.14, 0);
      const toothMat = M(0xfffff4, { roughness: 0.3 });
      for (const s of [-1, 1]) {
        const t = ex(head, new THREE.BoxGeometry(0.045, 0.1, 0.05, 1, 1, 1), toothMat, 0.52, -0.17, s * 0.026, tiny);
        t.rotation.z = -0.1;
      }
      for (const s of [-1, 1]) ex(head, shade(sph(0.065, 12, 8), 'y'), fur, 0.47, -0.1, s * 0.07, tiny).scale.set(1.2, 0.9, 0.9); // cachetes
    },

    // tiburón: piel gris azulada con panza blanca, branquias, aletas y dientes en filas
    tiburon() {
      fur.color.set(0x6d8da6);
      fur.map = T.skin;
      fur.bumpMap = T.skinBump;
      fur.bumpScale = 0.1;
      fur.roughness = 0.42;
      fur.sheenColor.set(0x000000);
      fur.needsUpdate = true;
      furDark.color.set(0x4d6679);
      nose.color.set(0x2a3947);
      iris.color.set(0x07090b);
      pupils.forEach((p) => p.scale.set(0.01, 0.01, 0.01));
      ears.forEach((e) => (e.visible = false));
      const finMat = M(0x58788f, { roughness: 0.45, metalness: 0.05 });
      const belly = ex(body, shade(new THREE.CapsuleGeometry(0.2, 0.95, 8, 18), 'x'), M(0xf3f7fa, { roughness: 0.4 }), 0.05, 0.5, 0);
      belly.rotation.z = Math.PI / 2;
      belly.scale.set(1, 1, 0.95);
      const dorsal = ex(body, finShape([[0.25, 0], [0.1, 0.28, -0.14, 0.6], [-0.06, 0.28, -0.3, 0]]), finMat, 0.15, 0.88, 0);
      dorsal.rotation.z = 0.0;
      for (const s of [-1, 1]) {
        const pec = ex(body, finShape([[0, 0], [0.08, -0.18, 0.28, -0.36], [0.06, -0.08, -0.1, -0.02]]), finMat, 0.5, 0.62, s * 0.26);
        pec.rotation.x = s * 0.9;
        for (let i = 0; i < 3; i++) {
          const gill = ex(body, new THREE.BoxGeometry(0.012, 0.13, 0.012), M(0x30475a, { roughness: 0.7 }), 0.7 + i * 0.045, 0.83, s * 0.172, tiny);
          gill.rotation.z = 0.5;
        }
      }
      ex(tailTip, finShape([[-0.04, 0], [0.02, 0.2, 0.22, 0.46], [0.07, 0.28, -0.02, 0.28], [-0.07, 0.3, -0.2, 0.34], [-0.06, 0.15, -0.04, 0]]), finMat, 0, 0, 0);
      // boca abierta con dos filas de dientes
      ex(head, sph(0.06, 12, 8), M(0x4a0f18, { roughness: 0.5 }), 0.3, -0.17, 0, tiny).scale.set(3.4, 0.45, 1.3);
      const toothMat = M(0xffffff, { roughness: 0.25 }, THREE.MeshPhysicalMaterial);
      const tg = new THREE.ConeGeometry(0.02, 0.075, 5);
      for (const row of [0.085, 0.052]) {
        for (const s of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const x = 0.18 + i * 0.09 + (row < 0.06 ? 0.045 : 0);
            const t = ex(head, tg, toothMat, x, -0.15, s * row * (1 - i * 0.04), tiny);
            t.rotation.z = Math.PI;
            const u = ex(head, tg, toothMat, x + 0.02, -0.2, s * row * (1 - i * 0.04), tiny);
            u.scale.setScalar(0.85);
          }
        }
      }
    },

    // rata: pelaje gris, orejas redondas rosadas, nariz rosa, bigotes largos, dientes de adelante y cola larga y pelada
    rata() {
      fur.color.set(0x8b8794);
      furDark.color.set(0x66626f);
      nose.color.set(0xea8fa6);
      iris.color.set(0x2a1a1a);
      whiskers.forEach((w) => w.scale.set(1.7, 1, 1));
      whiskerMat.color.set(0xffffff);
      ears.forEach((e) => (e.visible = false));
      const pink = M(0xf4a3b8, { roughness: 0.55 });
      for (const s of [-1, 1]) {
        const g = exGroup(head, -0.04, 0.2, s * 0.16);
        g.rotation.x = s * 0.45;
        const outer = add(g, shade(sph(0.15, 16, 12), 'y'), fur, 0, 0.11, 0);
        outer.scale.set(1, 1, 0.3);
        const inner = add(g, sph(0.095, 14, 10), pink, 0.01, 0.11, s * 0.03, tiny);
        inner.scale.set(1, 1, 0.3);
      }
      const toothMat = M(0xfffff0, { roughness: 0.3 });
      for (const s of [-1, 1]) {
        const t = ex(head, new THREE.BoxGeometry(0.04, 0.085, 0.045), toothMat, 0.55, -0.17, s * 0.024, tiny);
        t.rotation.z = -0.1;
      }
      // cola larga y fina, rosada, sin pelo
      const tailMat = M(0xf0a2b6, { roughness: 0.5 });
      const pts = [];
      for (let i = 0; i <= 16; i++) pts.push(new THREE.Vector3(0.05 * i * 0.3 + Math.sin(i * 0.5) * 0.04, 0.06 + i * 0.075, Math.sin(i * 0.9) * 0.05));
      ex(tailTip, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.017, 8), tailMat);
    },

    // pescado: pez payaso naranja con franjas blancas, aletas, ojos saltones y labios gruesos
    pescado() {
      fur.color.set(0xff8a2a);
      fur.map = T.skin;
      fur.bumpMap = T.skinBump;
      fur.bumpScale = 0.1;
      fur.roughness = 0.35;
      fur.sheenColor.set(0xffd9a0);
      fur.needsUpdate = true;
      furDark.color.set(0xe0661a);
      nose.color.set(0xe0661a);
      ears.forEach((e) => (e.visible = false));
      whiskers.forEach((w) => (w.scale.set(0.01, 0.01, 0.01)));
      pupils.forEach((p) => p.parent.scale.set(0.01, 0.01, 0.01)); // los ojos de pez van aparte
      const finMat = M(0xff7a1a, { roughness: 0.4, side: THREE.DoubleSide });
      const white = M(0xffffff, { roughness: 0.35 });
      const edge = M(0x1c1c22, { roughness: 0.5 });
      // franjas blancas con borde oscuro alrededor del cuerpo
      for (const [x, k] of [[-0.3, 1], [0.12, 1.02], [0.52, 0.97]]) {
        const ring = ex(body, new THREE.TorusGeometry(0.29 * k, 0.034, 10, 36), white, x, 0.64, 0);
        ring.rotation.y = Math.PI / 2;
        ring.scale.set(1, 0.98, 1);
        for (const d of [-0.04, 0.04]) {
          const e = ex(body, new THREE.TorusGeometry(0.29 * k, 0.012, 8, 36), edge, x + d, 0.64, 0, tiny);
          e.rotation.y = Math.PI / 2;
        }
      }
      // aleta dorsal, aletas laterales y cola
      ex(body, finShape([[0.4, 0], [0.2, 0.3, -0.1, 0.34], [-0.2, 0.26, -0.5, 0]]), finMat, 0.05, 0.88, 0);
      for (const s of [-1, 1]) {
        const pec = ex(body, finShape([[0, 0], [0.06, -0.14, 0.24, -0.28], [0.06, -0.06, -0.08, -0.02]]), finMat, 0.45, 0.6, s * 0.26);
        pec.rotation.x = s * 0.8;
      }
      ex(tailTip, finShape([[-0.04, 0], [0.04, 0.2, 0.26, 0.52], [0.08, 0.3, -0.02, 0.3], [-0.08, 0.32, -0.24, 0.38], [-0.06, 0.15, -0.04, 0]]), finMat, 0, 0, 0);
      // ojos saltones a los costados
      for (const s of [-1, 1]) {
        const eye = ex(head, sph(0.085, 16, 12), white, 0.13, 0.1, s * 0.2);
        eye.scale.set(1, 1, 0.8);
        ex(head, sph(0.05, 12, 10), M(0x050505, { roughness: 0.1 }), 0.17, 0.1, s * 0.255, tiny);
        ex(head, sph(0.014, 8, 6), glint, 0.2, 0.125, s * 0.275, tiny);
      }
      // labios gruesos
      const lips = M(0xff7aa0, { roughness: 0.3 }, THREE.MeshPhysicalMaterial);
      ex(head, sph(0.07, 14, 10), lips, 0.56, -0.1, 0, tiny).scale.set(1, 0.75, 1.5);
      ex(head, sph(0.07, 14, 10), lips, 0.53, -0.19, 0, tiny).scale.set(1, 0.7, 1.4);
    },

    // alienígena azul: pelaje azul, orejas enormes y puntiagudas, ojos negros grandes, panza clara y mechones en la cabeza
    alien() {
      fur.color.set(0x2a58d8);
      fur.sheenColor.set(0x6a8cff);
      furDark.color.set(0x2240a8);
      nose.color.set(0x07070d);
      iris.color.set(0x050508);
      whiskers.forEach((w) => w.scale.set(0.01, 0.01, 0.01));
      ears.forEach((e) => (e.visible = false));
      pupils.forEach((p) => { p.parent.scale.set(1.75, 1.75, 1.5); });
      noseMesh.scale.set(1.15, 1, 1.4);
      const inner = M(0xd596c9, { roughness: 0.6 });
      const darkBlue = M(0x2c4fb0, { roughness: 0.8 });
      for (const s of [-1, 1]) {
        const g = exGroup(head, -0.08, 0.14, s * 0.2);
        g.rotation.x = s * 1.05; // salen hacia los costados y arriba
        g.rotation.z = -0.15;
        const outer = add(g, shade(new THREE.ConeGeometry(0.17, 0.85, 5, 1), 'y'), darkBlue, 0, 0.4, 0);
        outer.scale.z = 0.4;
        const lin = add(g, new THREE.ConeGeometry(0.11, 0.65, 5, 1), inner, 0.012, 0.34, s * 0.025, tiny);
        lin.scale.z = 0.35;
      }
      // mechones en la cabeza
      for (let i = 0; i < 3; i++) {
        const t = ex(head, new THREE.ConeGeometry(0.03, 0.2, 6), darkBlue, -0.02 + i * 0.05, 0.27, (i - 1) * 0.07, tiny);
        t.rotation.z = -0.25 + (i - 1) * 0.1;
        t.rotation.x = (i - 1) * 0.3;
      }
      // panza y pecho más claros
      const belly = ex(body, shade(sph(0.26, 20, 14), 'x'), M(0xa9c6f2, { roughness: 0.7 }), 0.18, 0.5, 0);
      belly.scale.set(1.9, 0.75, 0.95);
      // cola con punta oscura
      ex(tailTip, sph(0.06, 12, 8), darkBlue, 0, 0.05, 0).scale.set(1, 1.5, 1);
    },
  };

  function clearExtras() {
    for (const o of extras) {
      o.parent?.remove(o);
      o.traverse((c) => c.geometry?.dispose());
    }
    extras.length = 0;
    costumeMats.forEach((m) => m.dispose());
    costumeMats = [];
  }

  let curCostume = costume;
  let curDog = DOGS[dogId] ? dogId : 'cafe';
  function setCostume(id) {
    curCostume = id;
    clearExtras();
    const d = DOGS[curDog];
    fur.color.set(d.fur);
    fur.map = T.fur;
    fur.bumpMap = T.furBump;
    fur.bumpScale = 0.5;
    fur.roughness = 0.88;
    fur.sheenColor.set(d.sheen);
    fur.needsUpdate = true;
    furDark.color.set(d.dark);
    nose.color.set(0x0c0a0a);
    iris.color.set(0x6d3511);
    pupils.forEach((p) => { p.scale.set(1, 1, 1); p.parent.scale.set(1, 1, 1); });
    noseMesh.scale.set(0.85, 0.75, 1.1);
    whiskers.forEach((w) => w.scale.set(1, 1, 1));
    whiskerMat.color.set(0xece6da);
    ears.forEach((e) => (e.visible = true));
    tail.scale.set(1, 1, 1);
    (costumes[id] || costumes.classic)();
    // las manchas marrones del perro negro y marrón solo se ven si el disfraz no cambió el pelaje
    const keepsFur = fur.color.getHex() === new THREE.Color(d.fur).getHex() && fur.map === T.fur;
    for (const k of ['color', 'map', 'bumpMap', 'bumpScale', 'roughness', 'sheenColor']) furB[k] = fur[k]?.clone ? fur[k].clone() : fur[k];
    if (d.tan && keepsFur) furB.color.set(d.tan);
    furB.needsUpdate = true;
    browSpots.forEach((b) => (b.visible = !!d.tan && keepsFur));
  }
  // cambia el perro (color de pelaje) sin perder el disfraz puesto
  function setDog(id) {
    curDog = DOGS[id] ? id : 'cafe';
    setCostume(curCostume);
  }
  setCostume(costume);

  let phase = 0;
  let turn = 0; // 0 mira a +x, π a -x

  return {
    root,
    setCostume,
    setDog,
    dispose() {
      clearExtras();
      root.traverse((c) => c.geometry?.dispose());
    },
    // state: { dir, speed, grounded, vy, time }
    update(dt, { dir, speed, grounded, vy, time }) {
      const t = time ?? 0;
      turn += ((dir > 0 ? 0 : Math.PI) - turn) * Math.min(1, dt * 16);
      model.rotation.y = turn;

      const running = grounded && speed > 0.1;
      if (running) phase += dt * 15;

      // respiración
      const br = Math.sin(t * 2.6) * 0.014;
      torso.scale.set(1 + br, 1, 0.9 * (1 + br));
      chest.scale.set(1.05 * (1 + br), 1.02 * (1 + br), 0.9 * (1 + br));

      if (grounded) {
        const swing = running ? Math.sin(phase) * 0.9 : 0;
        legs.fl.rotation.z = swing;
        legs.br.rotation.z = swing;
        legs.fr.rotation.z = -swing;
        legs.bl.rotation.z = -swing;
        body.position.y = running ? Math.abs(Math.sin(phase)) * 0.05 : 0;
        head.rotation.z = running ? Math.sin(phase * 2) * 0.05 : Math.sin(t * 1.4) * 0.025;
        ears.forEach((e, i) => (e.rotation.z = running ? -0.3 + Math.sin(phase * 2 + i * 1.3) * 0.12 : Math.sin(t * 1.7 + i) * 0.03));
      } else {
        // estirado en el aire: delanteras adelante, traseras atrás
        legs.fl.rotation.z = legs.fr.rotation.z = 1.0;
        legs.bl.rotation.z = legs.br.rotation.z = -1.0;
        body.position.y = 0;
        const v = Math.max(-0.9, Math.min(0.9, (vy ?? 0) * 0.06));
        head.rotation.z = -v * 0.25;
        ears.forEach((e) => (e.rotation.z = v));
      }
      const active = running || !grounded;
      tongue.visible = active;
      if (active) tongue.rotation.z = -0.35 + Math.sin(t * 22) * 0.18;

      const w = running ? 18 : 9;
      tail.rotation.z = 1.0 + Math.sin(t * w) * 0.35;
      tail2.rotation.z = -0.3 + Math.sin(t * w - 0.8) * 0.18;
      tail3.rotation.z = -0.34 + Math.sin(t * w - 1.6) * 0.22;
    },
  };
}
