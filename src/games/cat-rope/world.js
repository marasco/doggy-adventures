import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSky } from '../../shared/sky.js';
import { createSun, followSun, canvasTexture, makeNoise, bumpTexture } from '../../shared/quality.js';

const rngFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const SPAN = 320; // capas de edificios que se repiten, siguiendo a la cámara
const PENNANT_STEP = 3;
const PENNANT_COUNT = 22;
const POST_STEP = 36;
const COLORS = [0xff0068, 0xffd23f, 0x3bb4ff, 0x6fd96f, 0xffffff];
const FOG = 0xcfe6f8;
const ROPE_LEN = 80;
const PITCH = 0.5; // paso de la trenza (m)

const mod = (a, n) => ((a % n) + n) % n;

// Modifica el vertex shader de un material estándar sin cambiar nada más.
function patchVertex(material, key, uniforms, header, body) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `${header}\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`);
  };
  material.customProgramCacheKey = () => key;
}

// Escena de la cuerda floja: la soga (y = 0) está muy alto, con la ciudad abajo.
export function buildRopeWorld(scene) {
  const disposables = [];
  const track = (o) => {
    disposables.push(o);
    return o;
  };

  scene.add(new THREE.HemisphereLight(0xd6eaff, 0x8d8f98, 0.95));
  const sun = createSun({ color: 0xfff0d2, intensity: 2.7, offset: [-8, 16, 18], area: 44, far: 90 });
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(FOG, 32, 175);

  const rng = rngFrom(7);
  const sky = createSky(rng);
  scene.add(sky.group);

  const uniforms = { uTime: { value: 0 }, uOff: { value: 0 } };

  // ---------- soga trenzada ----------
  const ropeTex = track(
    canvasTexture(
      128,
      64,
      (g, w, h) => {
        g.fillStyle = '#c9a46a';
        g.fillRect(0, 0, w, h);
        const n = makeNoise(4);
        const img = g.getImageData(0, 0, w, h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const k = 0.78 + 0.4 * n(x * 0.12, y * 0.5, 3);
            const i = (y * w + x) * 4;
            img.data[i] *= k;
            img.data[i + 1] *= k;
            img.data[i + 2] *= k;
          }
        g.putImageData(img, 0, 0);
        g.lineCap = 'round';
        for (let i = 0; i < 260; i++) {
          const y = Math.random() * h;
          const x = Math.random() * w;
          g.strokeStyle = Math.random() < 0.5 ? 'rgba(70,45,20,0.35)' : 'rgba(255,235,190,0.32)';
          g.lineWidth = 0.8;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 10 + Math.random() * 12, y + 4 + Math.random() * 3);
          g.stroke();
        }
      },
      { repeat: [ROPE_LEN * 4, 1] },
    ),
  );
  const ropeBump = track(bumpTexture({ size: 128, scale: 14, octaves: 3, seed: 8, repeat: [ROPE_LEN * 6, 2] }));
  const ropeMat = track(
    new THREE.MeshStandardMaterial({ map: ropeTex, bumpMap: ropeBump, bumpScale: 2, roughness: 0.95, metalness: 0 }),
  );
  patchVertex(
    ropeMat,
    'rope-wobble',
    uniforms,
    'uniform float uTime; uniform float uOff;',
    'transformed.y += sin((position.x + uOff) * 0.8 - uTime * 17.0) * 0.007 + sin((position.x + uOff) * 0.21 + uTime * 8.0) * 0.009;',
  );

  class Helix extends THREE.Curve {
    constructor(phase) {
      super();
      this.phase = phase;
    }
    getPoint(t, target = new THREE.Vector3()) {
      const a = (t * ROPE_LEN * Math.PI * 2) / PITCH + this.phase;
      return target.set(-ROPE_LEN / 2 + t * ROPE_LEN, 0.034 * Math.cos(a), 0.034 * Math.sin(a));
    }
  }
  const ropeGroup = new THREE.Group();
  ropeGroup.position.y = -0.07;
  scene.add(ropeGroup);
  const turns = ROPE_LEN / PITCH;
  for (let k = 0; k < 3; k++) {
    const g = track(new THREE.TubeGeometry(new Helix((k * Math.PI * 2) / 3), turns * 9, 0.036, 6, false));
    const m = new THREE.Mesh(g, ropeMat);
    m.castShadow = true;
    m.receiveShadow = true;
    ropeGroup.add(m);
  }
  const core = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.03, 0.03, ROPE_LEN, 6, 1).rotateZ(Math.PI / 2)),
    track(new THREE.MeshStandardMaterial({ color: 0x5a4328, roughness: 1 })),
  );
  ropeGroup.add(core);
  // hilachas sueltas
  const fuzz = [];
  for (let i = 0; i < 900; i++) {
    const x = (rng() - 0.5) * ROPE_LEN;
    const a = rng() * Math.PI * 2;
    const r = 0.06 + rng() * 0.02;
    const l = 0.04 + rng() * 0.09;
    const dir = rng() < 0.5 ? 1 : -1;
    fuzz.push(x, Math.cos(a) * r, Math.sin(a) * r, x + dir * l, Math.cos(a) * (r + l * 0.7), Math.sin(a) * (r + l * 0.7));
  }
  const fuzzGeo = track(new THREE.BufferGeometry());
  fuzzGeo.setAttribute('position', new THREE.Float32BufferAttribute(fuzz, 3));
  const fuzzMat = track(new THREE.LineBasicMaterial({ color: 0xe6d0a0, transparent: true, opacity: 0.75 }));
  patchVertex(
    fuzzMat,
    'fuzz-wobble',
    uniforms,
    'uniform float uTime; uniform float uOff;',
    'transformed.y += sin((position.x + uOff) * 0.8 - uTime * 17.0) * 0.007 + sin((position.x + uOff) * 0.21 + uTime * 8.0) * 0.009;',
  );
  ropeGroup.add(new THREE.LineSegments(fuzzGeo, fuzzMat));
  // nudos
  const knotGeo = track(new THREE.SphereGeometry(0.1, 12, 8));
  const knots = [];
  for (let i = 0; i < 9; i++) {
    const k = new THREE.Mesh(knotGeo, ropeMat);
    k.scale.set(1.5, 1.05, 1.05);
    k.rotation.z = 0.3;
    k.castShadow = true;
    scene.add(k);
    knots.push(k);
  }

  // ---------- postes ----------
  const poleTex = track(
    canvasTexture(
      64,
      256,
      (g, w, h) => {
        g.fillStyle = '#ff1a6f';
        g.fillRect(0, 0, w, h / 2);
        g.fillStyle = '#f4f1ea';
        g.fillRect(0, h / 2, w, h / 2);
        const n = makeNoise(12);
        const img = g.getImageData(0, 0, w, h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const k = 0.82 + 0.3 * n(x * 0.18, y * 0.05, 4);
            const i = (y * w + x) * 4;
            img.data[i] *= k;
            img.data[i + 1] *= k;
            img.data[i + 2] *= k;
          }
        g.putImageData(img, 0, 0);
        for (let i = 0; i < 60; i++) {
          g.fillStyle = `rgba(${90 + Math.random() * 40},50,30,${0.1 + Math.random() * 0.25})`;
          g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 2 + Math.random() * 7);
        }
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(0, 0, w, 3);
        g.fillRect(0, h / 2, w, 3);
      },
      { repeat: [1, 7] },
    ),
  );
  const poleBump = track(bumpTexture({ size: 128, scale: 10, octaves: 4, seed: 5, repeat: [2, 14] }));
  const poleMat = track(new THREE.MeshStandardMaterial({ map: poleTex, bumpMap: poleBump, bumpScale: 1.5, roughness: 0.55, metalness: 0.08 }));
  const poleGeo = track(new THREE.CylinderGeometry(0.3, 0.3, 84, 20, 1, false));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: 0x9a9ea6, roughness: 0.32, metalness: 0.95 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xffc83a, roughness: 0.25, metalness: 1 }));
  const ballGeo = track(new THREE.SphereGeometry(0.55, 20, 14));
  // herrajes: placa con tornillos, brazo, cáncamo, camisa tensora, abrazaderas
  const hw = [];
  const put = (g, p, r = [0, 0, 0]) => {
    g.rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]);
    g.translate(p[0], p[1], p[2]);
    hw.push(g);
  };
  put(new THREE.BoxGeometry(0.62, 0.9, 0.07), [0, -0.05, -0.9]);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) put(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6), [sx * 0.23, -0.05 + sy * 0.36, -0.85], [Math.PI / 2, 0, 0]);
  put(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 10), [0, -0.07, -0.51], [Math.PI / 2, 0, 0]);
  put(new THREE.TorusGeometry(0.13, 0.026, 8, 18), [0, -0.07, -0.13], [0, Math.PI / 2, 0]);
  for (const sx of [-1, 1]) {
    put(new THREE.CylinderGeometry(0.095, 0.095, 0.55, 12).rotateZ(Math.PI / 2), [sx * 1.7, -0.07, 0]);
    for (const e of [-1, 1]) put(new THREE.CylinderGeometry(0.115, 0.115, 0.07, 12).rotateZ(Math.PI / 2), [sx * 1.7 + e * 0.28, -0.07, 0]);
    put(new THREE.CylinderGeometry(0.115, 0.115, 0.07, 12).rotateZ(Math.PI / 2), [sx * 1.7, -0.07, 0]);
  }
  for (const y of [1.6, -1.6, 5.5]) put(new THREE.TorusGeometry(0.32, 0.035, 8, 24), [0, y, -1.2], [Math.PI / 2, 0, 0]);
  const hwGeo = track(mergeGeometries(hw, false));
  hw.forEach((g) => g.dispose());

  const posts = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(0, -33, -1.2);
    pole.receiveShadow = true;
    g.add(pole);
    const ball = new THREE.Mesh(ballGeo, goldMat);
    ball.position.set(0, 9.4, -1.2);
    g.add(ball);
    const hard = new THREE.Mesh(hwGeo, metalMat);
    hard.castShadow = true;
    hard.receiveShadow = true;
    g.add(hard);
    scene.add(g);
    posts.push(g);
  }

  // ---------- banderines de tela que flamean ----------
  const cordPts = [];
  const CORD_HALF = 12; // segmentos de 3 m a cada lado
  for (let k = -CORD_HALF; k <= CORD_HALF; k++) {
    const x = k * PENNANT_STEP;
    cordPts.push(new THREE.Vector3(x, -0.13, -0.45));
    cordPts.push(new THREE.Vector3(x + PENNANT_STEP * 0.25, -0.24, -0.45));
    cordPts.push(new THREE.Vector3(x + PENNANT_STEP * 0.5, -0.28, -0.45));
    cordPts.push(new THREE.Vector3(x + PENNANT_STEP * 0.75, -0.24, -0.45));
  }
  const cord = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), cordPts.length * 3, 0.011, 4, false)),
    track(new THREE.MeshStandardMaterial({ color: 0x4a3c2a, roughness: 0.9 })),
  );
  cord.castShadow = true;
  scene.add(cord);

  const C = 5; // columnas y filas del paño
  const R = 7;
  const pPos = [];
  const pUv = [];
  const pIdx = [];
  for (let i = 0; i <= R; i++)
    for (let j = 0; j <= C; j++) {
      const t = i / R;
      pPos.push((j / C - 0.5) * 0.52 * (1 - t), -t * 0.62, 0);
      pUv.push(j / C, 1 - t);
    }
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      const a = i * (C + 1) + j;
      pIdx.push(a, a + C + 1, a + 1, a + 1, a + C + 1, a + C + 2);
    }
  const pennantGeo = track(new THREE.BufferGeometry());
  pennantGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
  pennantGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pUv, 2));
  pennantGeo.setIndex(pIdx);
  pennantGeo.computeVertexNormals();
  const clothTex = track(
    canvasTexture(64, 64, (g, w, h) => {
      g.fillStyle = '#e8e8e8';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        g.fillStyle = y % 4 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.12)';
        g.fillRect(0, y, w, 1);
      }
      for (let x = 0; x < w; x += 2) {
        g.fillStyle = x % 4 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)';
        g.fillRect(x, 0, 1, h);
      }
    }),
  );
  const pennantMat = track(
    new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.85, side: THREE.DoubleSide }),
  );
  patchVertex(
    pennantMat,
    'pennant-wave',
    uniforms,
    'uniform float uTime;',
    `float ph = instanceMatrix[3].x;
     float d = -position.y;
     float w = sin(uTime * 5.0 + ph * 0.9 + d * 8.0);
     transformed.z += w * 0.06 * d;
     transformed.x += sin(uTime * 2.4 + ph) * 0.07 * d + w * 0.015 * d;
     transformed.y += abs(w) * -0.01 * d;`,
  );
  const pennants = new THREE.InstancedMesh(pennantGeo, pennantMat, PENNANT_COUNT);
  pennants.receiveShadow = true;
  pennants.frustumCulled = false;
  scene.add(pennants);
  const pm = new THREE.Matrix4();
  const pc = new THREE.Color();

  // ---------- ciudad ----------
  const facade = track(
    canvasTexture(256, 256, (g, w, h) => {
      const n = makeNoise(21);
      g.fillStyle = '#d4d9df';
      g.fillRect(0, 0, w, h);
      const img = g.getImageData(0, 0, w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const k = 0.86 + 0.24 * n(x * 0.05, y * 0.05, 4);
          const i = (y * w + x) * 4;
          img.data[i] *= k;
          img.data[i + 1] *= k;
          img.data[i + 2] *= k;
        }
      g.putImageData(img, 0, 0);
      const r = rngFrom(99);
      for (let cy = 0; cy < 4; cy++)
        for (let cx = 0; cx < 4; cx++) {
          const x = cx * 64 + 9;
          const y = cy * 64 + 8;
          g.fillStyle = '#7d848c';
          g.fillRect(x - 2, y - 2, 50, 52);
          const grad = g.createLinearGradient(0, y, 0, y + 48);
          const dark = r() < 0.25;
          grad.addColorStop(0, dark ? '#46607c' : '#9cbcd8');
          grad.addColorStop(1, dark ? '#2f4259' : '#5b7f9f');
          g.fillStyle = grad;
          g.fillRect(x, y, 46, 48);
          g.fillStyle = 'rgba(255,255,255,0.28)';
          g.beginPath();
          g.moveTo(x, y + 30);
          g.lineTo(x + 30, y);
          g.lineTo(x + 46, y);
          g.lineTo(x, y + 48);
          g.closePath();
          g.fill();
          g.fillStyle = '#6b7279';
          g.fillRect(x + 22, y, 2, 48);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(x - 2, y + 50, 50, 2);
        }
      g.fillStyle = 'rgba(0,0,0,0.12)';
      for (let cy = 0; cy < 4; cy++) g.fillRect(0, cy * 64 + 60, w, 2);
    }),
  );
  facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
  const lights = track(
    canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, h);
        const r = rngFrom(5);
        for (let cy = 0; cy < 4; cy++)
          for (let cx = 0; cx < 4; cx++) {
            if (r() < 0.22) {
              g.fillStyle = r() < 0.7 ? '#ffd890' : '#fff0c0';
              g.fillRect(cx * 64 + 9, cy * 64 + 8, 46, 48);
            }
          }
      },
      { colorSpace: THREE.SRGBColorSpace },
    ),
  );
  lights.wrapS = lights.wrapT = THREE.RepeatWrapping;
  const glassRough = track(
    canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = '#d0d0d0';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#505050';
        for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) g.fillRect(cx * 64 + 9, cy * 64 + 8, 46, 48);
      },
      { colorSpace: THREE.NoColorSpace },
    ),
  );
  glassRough.wrapS = glassRough.wrapT = THREE.RepeatWrapping;
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      map: facade,
      roughnessMap: glassRough,
      roughness: 1,
      metalness: 0,
      emissive: 0xffffff,
      emissiveMap: lights,
      emissiveIntensity: 0.55,
      vertexColors: true,
    }),
  );
  const roofMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }));

  const colored = (g, hex) => {
    const c = new THREE.Color(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };
  const box = (w, h, d, x, y, z, hex) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
  const cyl = (rt, rb, h, x, y, z, hex, seg = 8) => colored(new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z), hex);

  const TINTS = ['#ffffff', '#f2ece4', '#e6edf5', '#f7efe0', '#dfe5ea'];
  const ROOFS = ['#8b8f94', '#a39d94', '#7d858c', '#9a8f84'];
  const layers = [];
  function addLayer({ count, zMin, zMax, topMin, topMax, wMin, wMax, depth = 8, crane = false, scale = 1 }) {
    const bodies = [];
    const extras = [];
    for (let i = 0; i < count; i++) {
      const w = wMin + rng() * (wMax - wMin);
      const h = 90;
      const top = topMin + rng() * (topMax - topMin);
      const x = (i / count) * SPAN - SPAN / 2;
      const z = zMin + rng() * (zMax - zMin);
      const g = new THREE.BoxGeometry(w, h, depth);
      const uv = g.attributes.uv;
      const u0 = rng();
      const v0 = rng();
      const sc = (a, b, k) => {
        for (let q = k * 4; q < k * 4 + 4; q++) uv.setXY(q, (uv.getX(q) * a) / (12 * scale) + u0, (uv.getY(q) * b) / (13.6 * scale) + v0);
      };
      sc(depth, h, 0);
      sc(depth, h, 1);
      sc(w, depth, 2);
      sc(w, depth, 3);
      sc(w, h, 4);
      sc(w, h, 5);
      g.translate(x, top - h / 2, z);
      colored(g, TINTS[(rng() * TINTS.length) | 0]);
      bodies.push(g);
      // azotea
      const roof = ROOFS[(rng() * ROOFS.length) | 0];
      extras.push(box(w + 0.2, 0.35, depth + 0.2, x, top + 0.05, z, roof));
      extras.push(box(w + 0.3, 0.45, 0.2, x, top + 0.4, z + depth / 2, '#b9bcc0'));
      extras.push(box(w + 0.3, 0.45, 0.2, x, top + 0.4, z - depth / 2, '#b9bcc0'));
      extras.push(box(0.2, 0.45, depth, x + w / 2, top + 0.4, z, '#b9bcc0'));
      extras.push(box(0.2, 0.45, depth, x - w / 2, top + 0.4, z, '#b9bcc0'));
      const units = (rng() * 4) | 0;
      for (let u = 0; u < units; u++)
        extras.push(box(0.9 + rng() * 1.2, 0.7 + rng() * 0.6, 0.9 + rng() * 1.0, x + (rng() - 0.5) * (w - 2), top + 0.55, z + (rng() - 0.5) * (depth - 2), rng() < 0.5 ? '#c7cbd0' : '#9ea5ab'));
      if (rng() < 0.3) {
        const tx = x + (rng() - 0.5) * (w - 3);
        const tz = z + (rng() - 0.5) * (depth - 3);
        extras.push(cyl(0.9, 0.9, 1.7, tx, top + 2.0, tz, '#a0643c', 10));
        extras.push(colored(new THREE.ConeGeometry(1.0, 0.6, 10).translate(tx, top + 3.1, tz), '#6d4a30'));
        for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) extras.push(cyl(0.05, 0.05, 1.2, tx + a, top + 0.8, tz + b, '#555a5e', 4));
      }
      if (rng() < 0.35) extras.push(cyl(0.05, 0.05, 4 + rng() * 6, x + (rng() - 0.5) * (w - 1), top + 3.5, z, '#6a6f75', 4));
      if (rng() < 0.4) extras.push(box(2.2, 1.6, 2.2, x + (rng() - 0.5) * (w - 3), top + 1.1, z, '#bfc3c8'));
      if (crane && i % 8 === 3) {
        const cx = x;
        extras.push(box(0.9, 24, 0.9, cx, top + 12, z, '#e0a323'));
        extras.push(box(26, 0.7, 0.7, cx + 7, top + 24.4, z, '#e0a323'));
        extras.push(box(7, 0.5, 0.5, cx - 6, top + 24.2, z, '#e0a323'));
        extras.push(box(2.4, 1.6, 1.6, cx - 8, top + 23.2, z, '#555'));
        extras.push(box(1.4, 1.2, 1.4, cx + 0.8, top + 25.6, z, '#e0a323'));
        extras.push(cyl(0.04, 0.04, 8, cx + 15, top + 20, z, '#222', 4));
        extras.push(box(0.6, 0.6, 0.6, cx + 15, top + 15.8, z, '#444'));
        extras.push(box(0.12, 14, 0.12, cx + 2, top + 18.5, z, '#222').rotateZ(0));
      }
    }
    const bodyGeo = track(mergeGeometries(bodies, false));
    const extraGeo = track(mergeGeometries(extras, false));
    bodies.forEach((g) => g.dispose());
    extras.forEach((g) => g.dispose());
    const group = new THREE.Group();
    for (let c = -1; c <= 1; c++) {
      const g = new THREE.Group();
      g.position.x = c * SPAN;
      g.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(extraGeo, roofMat));
      g.children.forEach((m) => (m.matrixAutoUpdate = true));
      group.add(g);
    }
    scene.add(group);
    layers.push(group);
  }
  addLayer({ count: 18, zMin: -110, zMax: -125, topMin: -14, topMax: 6, wMin: 14, wMax: 24, depth: 14, scale: 2 }); // horizonte
  addLayer({ count: 30, zMin: -45, zMax: -75, topMin: -22, topMax: -12, wMin: 9, wMax: 15, crane: true }); // lejos
  addLayer({ count: 26, zMin: -22, zMax: -34, topMin: -26, topMax: -17, wMin: 7, wMax: 12 }); // medio
  addLayer({ count: 14, zMin: -8, zMax: -14, topMin: -34, topMax: -25, wMin: 6, wMax: 9 }); // cerca

  // neblina entre capas: da profundidad atmosférica
  const mistTex = track(
    canvasTexture(8, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(207,230,248,0)');
      gr.addColorStop(0.45, 'rgba(207,230,248,0.55)');
      gr.addColorStop(1, 'rgba(207,230,248,0.95)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }),
  );
  const mists = [];
  for (const [z, op, top] of [[-17, 0.22, -16], [-40, 0.38, -10], [-90, 0.5, 2]]) {
    const m = new THREE.Mesh(
      track(new THREE.PlaneGeometry(520, 110)),
      track(new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: op, depthWrite: false, fog: false, toneMapped: false })),
    );
    m.position.set(0, top - 55, z);
    scene.add(m);
    mists.push(m);
  }

  // ---------- pájaros ----------
  const bGeo = track(new THREE.BufferGeometry());
  bGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0.14, 0, 0, -0.14, 0, 0, -0.06, 0, 0.62, 0.14, 0, 0, -0.06, 0, -0.62, -0.14, 0, 0], 3),
  );
  const bMat = track(new THREE.MeshBasicMaterial({ color: 0x27323f, side: THREE.DoubleSide }));
  patchVertex(
    bMat,
    'bird-flap',
    uniforms,
    'uniform float uTime;',
    'transformed.y += sin(uTime * 9.0 + instanceMatrix[3].x * 0.7) * 0.28 * abs(position.z) / 0.62;',
  );
  const BIRDS = 14;
  const birds = new THREE.InstancedMesh(bGeo, bMat, BIRDS);
  birds.frustumCulled = false;
  scene.add(birds);
  const birdData = Array.from({ length: BIRDS }, () => ({
    x: rng() * 160,
    y: -6 + rng() * 16,
    z: -14 - rng() * 45,
    v: (rng() < 0.5 ? -1 : 1) * (2.5 + rng() * 3),
    ph: rng() * 6,
    s: 1.2 + rng() * 1.2,
  }));
  const bm = new THREE.Matrix4();
  const bq = new THREE.Quaternion();
  const bs = new THREE.Vector3();
  const bp = new THREE.Vector3();

  // ---------- polvo / viento ----------
  const DUST = 150;
  const dustBase = Array.from({ length: DUST }, () => ({ x: rng() * 60, y: -9 + rng() * 17, z: -5 + rng() * 11, v: 0.6 + rng() * 1.6, ph: rng() * 6 }));
  const dustPos = new Float32Array(DUST * 3);
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustTex = track(
    canvasTexture(32, 32, (g) => {
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 32, 32);
    }),
  );
  const dust = new THREE.Points(
    dustGeo,
    track(new THREE.PointsMaterial({ map: dustTex, size: 0.16, transparent: true, opacity: 0.45, depthWrite: false, fog: false })),
  );
  dust.frustumCulled = false;
  scene.add(dust);

  return {
    update(camX, time) {
      sky.update(camX, time);
      followSun(sun, camX - 1, -1, 0);
      uniforms.uTime.value = time;
      const rx = Math.floor(camX / PITCH) * PITCH;
      ropeGroup.position.x = rx;
      uniforms.uOff.value = rx;
      const kb = Math.floor(camX / 9) * 9;
      knots.forEach((k, i) => k.position.set(kb + (i - 4) * 9 + 3.7, -0.07, 0));
      posts.forEach((g, i) => {
        const base = Math.floor(camX / POST_STEP) * POST_STEP;
        g.position.x = base + (i - 2) * POST_STEP;
      });
      const pb = Math.floor(camX / PENNANT_STEP) * PENNANT_STEP;
      cord.position.x = pb;
      for (let i = 0; i < PENNANT_COUNT; i++) {
        const idx = Math.round(pb / PENNANT_STEP) + i - PENNANT_COUNT / 2;
        pm.makeTranslation(idx * PENNANT_STEP + PENNANT_STEP * 0.5, -0.27, -0.45);
        pennants.setMatrixAt(i, pm);
        pennants.setColorAt(i, pc.setHex(COLORS[mod(idx, 5)]));
      }
      pennants.instanceMatrix.needsUpdate = true;
      if (pennants.instanceColor) pennants.instanceColor.needsUpdate = true;
      const lx = Math.round(camX / SPAN) * SPAN;
      for (const l of layers) l.position.x = lx;
      for (const m of mists) m.position.x = camX;
      // pájaros
      birdData.forEach((b, i) => {
        const x = camX + mod(b.x + time * b.v - camX + 80, 160) - 80;
        bp.set(x, b.y + Math.sin(time * 0.8 + b.ph) * 0.6, b.z);
        bq.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, b.v > 0 ? 0 : Math.PI);
        bs.setScalar(b.s);
        bm.compose(bp, bq, bs);
        birds.setMatrixAt(i, bm);
      });
      birds.instanceMatrix.needsUpdate = true;
      // polvo que el viento arrastra
      for (let i = 0; i < DUST; i++) {
        const d = dustBase[i];
        dustPos[i * 3] = camX + mod(d.x - time * d.v * 2 - camX + 30, 60) - 30;
        dustPos[i * 3 + 1] = d.y + Math.sin(time * 0.9 + d.ph) * 0.35;
        dustPos[i * 3 + 2] = d.z;
      }
      dustGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      for (const o of disposables) o.dispose();
      sky.group.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      pennants.dispose();
      birds.dispose();
      sun.shadow.map?.dispose();
      scene.fog = null;
    },
  };
}
