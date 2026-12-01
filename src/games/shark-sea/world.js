import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSun, followSun, canvasTexture, noiseTexture, makeNoise } from '../../shared/quality.js';

const SPAN = 240; // el fondo se repite cada tanto, siguiendo a la cámara
export const LANE_GAP = 3; // separación vertical entre carriles
export const laneY = (lane) => (1 - lane) * LANE_GAP;

const SAND_Y = -6.3; // el techo de la arena queda debajo del carril de abajo
const SAND_Z = -3;
const K1 = (Math.PI * 2 * 5) / SPAN;
const K2 = (Math.PI * 2 * 14) / SPAN;
// ondulaciones de la arena (periódicas en SPAN para que las plantas sigan apoyadas al repetirse)
const sandOff = (x, z) => Math.sin(x * K1 + z * 0.25) * 0.16 + Math.sin(x * K2 - z * 0.1) * 0.06;

// ---------------------------------------------------------------- shaders compartidos
const U = { uTime: { value: 0 }, uCam: { value: 0 }, uPx: { value: 1000 } };

const CAUSTIC = /* glsl */ `
float caustic(vec2 pp, float t) {
  vec2 p = mod(pp, 6.28318) - 250.0; // tileable, y evita el desborde cerca del origen
  vec2 i = p;
  float c = 1.0;
  float inten = 0.0055;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}`;

// Parche genérico para materiales estándar: viento de algas, repetición de las instancias alrededor de la cámara,
// relieve de la arena y cáusticas proyectadas desde arriba.
function patch(mat, { instanced = false, sway = 0, wrap = false, caustic = 0, sand = false, wag = false } = {}) {
  mat.customProgramCacheKey = () => `sea${instanced}${sway}${wrap}${caustic}${sand}${wag}`;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uCam = U.uCam;
    let vs = `uniform float uTime;\nuniform float uCam;\nvarying vec3 vWPos;\n${sh.vertexShader}`;
    let begin = '#include <begin_vertex>\n';
    if (sway) {
      const ph = instanced ? 'instanceMatrix[3].x * 1.7 + instanceMatrix[3].z' : '0.0';
      begin += `
        float swH = max(transformed.y, 0.0);
        float swF = pow(clamp(swH * 0.2, 0.0, 1.5), 1.6);
        float swP = ${ph};
        transformed.x += sin(uTime * 1.5 + swP + transformed.y * 0.8) * swF * ${sway.toFixed(2)};
        transformed.z += cos(uTime * 1.2 + swP * 1.3 + transformed.y * 0.6) * swF * ${(sway * 0.6).toFixed(2)};`;
    }
    if (wag) begin += 'transformed.z += sin(uTime * 9.0 + instanceMatrix[3].x * 3.1) * clamp(-transformed.x * 3.0, 0.0, 1.0) * 0.12;\n';
    if (sand) {
      begin += `
        float swx = position.x + uCam;
        float swz = position.z + ${SAND_Z.toFixed(1)};
        transformed.y += sin(swx * ${K1.toFixed(5)} + swz * 0.25) * 0.16 + sin(swx * ${K2.toFixed(5)} - swz * 0.1) * 0.06;
        transformed.y -= smoothstep(3.0, 13.0, swz) * 3.2;`;
    }
    vs = vs.replace('#include <begin_vertex>', begin);
    vs = vs.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4(transformed, 1.0);
      float wrapSh = 0.0;
      ${instanced ? 'mvPosition = instanceMatrix * mvPosition;' : ''}
      ${instanced && wrap ? `wrapSh = floor((uCam - instanceMatrix[3].x + ${(SPAN / 2).toFixed(1)}) / ${SPAN.toFixed(1)}) * ${SPAN.toFixed(1)};` : ''}
      vec4 wp = modelMatrix * mvPosition;
      wp.x += wrapSh;
      vWPos = wp.xyz;
      mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`,
    );
    sh.vertexShader = vs;
    let fs = `uniform float uTime;\nvarying vec3 vWPos;\n${CAUSTIC}\n${sh.fragmentShader}`;
    if (caustic) {
      fs = fs.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float cz = caustic(vWPos.xz * 0.34, uTime * 0.55) * 0.75 + caustic(vWPos.xz * 0.21 + 7.0, uTime * 0.4) * 0.5;
        totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * cz * ${caustic.toFixed(2)} * (0.35 + 0.65 * smoothstep(-9.0, 5.0, vWPos.y));`,
      );
    }
    sh.fragmentShader = fs;
  };
}

// ---------------------------------------------------------------- texturas
function sandTextures() {
  const color = canvasTexture(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    const A = [0.62, 0.52, 0.32];
    const B = [0.82, 0.74, 0.5];
    const T = Math.PI * 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        // sumas de senos con frecuencias enteras: la textura repite sin costuras
        let n = 0.5 + 0.18 * Math.sin(T * (2 * u + v) + 1.3) + 0.14 * Math.sin(T * (3 * v - u * 2) + 0.4) + 0.1 * Math.sin(T * (7 * u + 5 * v)) + 0.08 * Math.sin(T * (13 * u - 11 * v) + 2);
        n += ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 0.06;
        n = Math.max(0, Math.min(1, n));
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) img.data[i + c] = (A[c] + (B[c] - A[c]) * n) * 255;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  const nz = makeNoise(9);
  const bump = canvasTexture(
    256,
    256,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const v = y / h;
          const warp = nz(u * 4, v * 4, 3) * 6;
          // ondas de arena (periódicas en u) + grano fino
          const rip = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 5 + warp + v * 2);
          const val = 0.35 + rip * 0.45 + (nz(u * 90, v * 90, 2) - 0.5) * 0.25;
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(1, val)) * 255;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    },
    { colorSpace: THREE.NoColorSpace },
  );
  for (const t of [color, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(26, 3.2);
  }
  return { color, bump };
}

function fanTexture() {
  return canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      const cx = w / 2;
      const cy = h - 2;
      for (let k = 0; k <= 22; k++) {
        const a = Math.PI * (0.06 + (k / 22) * 0.88);
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * h * 1.05, cy - Math.sin(a) * h * 1.05);
        g.stroke();
      }
      g.lineWidth = 2;
      for (let r = 18; r < h; r += 13) {
        g.beginPath();
        g.arc(cx, cy, r, Math.PI * 1.04, Math.PI * 1.96);
        g.stroke();
      }
    },
    { anisotropy: 2 },
  );
}

function brainTexture() {
  const nz = makeNoise(21);
  const map = canvasTexture(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = nz((x / w) * 9, (y / h) * 9, 3);
        const groove = Math.abs(n - 0.5) < 0.045 ? 1 : 0;
        const i = (y * w + x) * 4;
        const k = groove ? 0.45 : 0.85 + (n - 0.5) * 0.4;
        img.data[i] = 235 * k;
        img.data[i + 1] = 215 * k;
        img.data[i + 2] = 150 * k;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  return map;
}

// ---------------------------------------------------------------- geometrías
function kelpGeometry() {
  const segs = 12;
  const H = 4.5;
  const pos = [];
  const col = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const w = 0.22 * (1 - f * 0.85) * (1 + Math.sin(f * 9) * 0.12);
    const y = f * H;
    const z = Math.sin(f * 3) * 0.18;
    pos.push(-w, y, z, w, y, z);
    const c = new THREE.Color(0x1f6b3a).lerp(new THREE.Color(0x8fd45a), f * 0.9);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i < segs) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function rockGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const nz = makeNoise(seed);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 0.78 + nz(v.x * 1.4 + 5, v.y * 1.4 + v.z * 1.1 + 3, 3) * 0.6;
    v.multiplyScalar(k);
    v.y *= 0.72;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function branchCoral(seed) {
  let s = seed;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const parts = [];
  const grow = (origin, dir, len, rad, depth) => {
    const cyl = new THREE.CylinderGeometry(rad * 0.7, rad, len, 6, 1);
    cyl.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    cyl.applyMatrix4(new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1)));
    parts.push(cyl.toNonIndexed());
    cyl.dispose();
    const end = origin.clone().addScaledVector(dir, len);
    if (depth === 0) {
      const tip = new THREE.SphereGeometry(rad * 0.75, 6, 4);
      tip.translate(end.x, end.y, end.z);
      parts.push(tip.toNonIndexed());
      tip.dispose();
      return;
    }
    const n = 2 + (rnd() < 0.4 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const d = dir.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.3, rnd() * 0.3, (rnd() - 0.5) * 1.3)).normalize();
      grow(end, d, len * (0.68 + rnd() * 0.15), rad * 0.72, depth - 1);
    }
  };
  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 0.55, 0.09, 3);
  const out = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return out;
}

function fanGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.absarc(0, 0, 1.3, Math.PI * 0.04, Math.PI * 0.96, false);
  shape.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(shape, 18);
  // uv en [0,1] a partir de la posición para que la textura de nervaduras calce
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / 1.3) * 0.5 + 0.5, pos.getY(i) / 1.3);
  return g;
}

function fishGeometry() {
  const body = new THREE.SphereGeometry(1, 8, 6);
  body.scale(0.22, 0.085, 0.05);
  const tail = new THREE.ConeGeometry(0.1, 0.16, 3);
  tail.rotateZ(Math.PI / 2);
  tail.translate(-0.26, 0, 0);
  tail.scale(1, 1, 0.3);
  const out = mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()]);
  body.dispose();
  tail.dispose();
  return out;
}

// ---------------------------------------------------------------- puntos GPU (nieve marina, burbujas)
const BUBBLE_FS = /* glsl */ `
varying float vA;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;
  float rim = smoothstep(0.55, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
  float hl = smoothstep(0.32, 0.0, length(c - vec2(-0.38, 0.38))) * 0.95;
  float hl2 = smoothstep(0.16, 0.0, length(c - vec2(0.4, -0.42))) * 0.4;
  float fill = (1.0 - r) * 0.07;
  float a = (rim * 0.55 + hl + hl2 + fill) * vA;
  gl_FragColor = vec4(mix(vec3(0.75, 0.93, 1.0), vec3(1.0), hl), a);
}`;

function makeBubbleMaterial(vertexBody, extraUniforms = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uCam: U.uCam, uPx: U.uPx, ...extraUniforms },
    vertexShader: vertexBody,
    fragmentShader: BUBBLE_FS,
    transparent: true,
    depthWrite: false,
  });
}

export function buildSeaWorld(scene) {
  const disposables = [];
  const objects = [];
  const track = (d) => (disposables.push(d), d);
  const add = (o) => (scene.add(o), objects.push(o), o);
  let seed = 11;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

  // ----- luces y niebla -----
  const hemi = add(new THREE.HemisphereLight(0xa8dcf5, 0x1d4f7a, 0.65));
  const sun = createSun({ color: 0xe3f6ff, intensity: 1.5, offset: [-7, 18, 12], area: 46, far: 90, mapSize: 2048 });
  sun.shadow.radius = 5;
  add(sun);
  add(sun.target);
  scene.fog = new THREE.Fog(0x0a5c96, 30, 125);

  // ----- fondo de agua: degradé vertical con niebla azul y neblina del horizonte -----
  const backdrop = new THREE.Mesh(
    track(new THREE.PlaneGeometry(700, 300)),
    track(
      new THREE.ShaderMaterial({
        uniforms: { uCam: U.uCam },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec2 vUv;
          void main(){
            float y = (vUv.y - 0.5) * 300.0;
            vec3 top = vec3(0.16, 0.56, 0.78);
            vec3 mid = vec3(0.04, 0.37, 0.62);
            vec3 low = vec3(0.01, 0.12, 0.27);
            vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 22.0, y)) : mix(mid, low, smoothstep(0.0, -34.0, y));
            c += vec3(0.03, 0.10, 0.12) * exp(-pow((y - 2.0) / 9.0, 2.0)); // neblina del horizonte
            gl_FragColor = vec4(c, 1.0);
          }`,
        depthWrite: false,
        fog: false,
      }),
    ),
  );
  backdrop.position.set(0, 0, -150);
  backdrop.renderOrder = -10;
  add(backdrop);

  // ----- superficie vista desde abajo: ondas, brillo y cáusticas -----
  const surf = new THREE.Mesh(
    track(new THREE.PlaneGeometry(420, 200, 120, 40).rotateX(Math.PI / 2)),
    track(
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uCam: U.uCam },
        vertexShader: `uniform float uTime; varying vec3 vW;
          void main(){
            vec3 p = position;
            float wx = p.x + uCam;
            p.y += sin(wx * 0.3 + uTime * 1.2) * 0.14 + sin(p.z * 0.22 + wx * 0.1 - uTime) * 0.1;
            vec4 w = modelMatrix * vec4(p, 1.0);
            vW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`.replace('uniform float uTime;', 'uniform float uTime; uniform float uCam;'),
        fragmentShader: `uniform float uTime; varying vec3 vW;
          ${CAUSTIC}
          void main(){
            float c1 = caustic(vW.xz * 0.16, uTime * 0.35);
            float rip = 0.5 + 0.5 * sin(vW.x * 0.7 + uTime * 1.6 + sin(vW.z * 0.4 + uTime * 0.5) * 2.0) * sin(vW.z * 0.45 - uTime * 0.9 + vW.x * 0.2);
            vec3 col = mix(vec3(0.10, 0.46, 0.70), vec3(0.34, 0.74, 0.93), rip) + vec3(0.25, 0.4, 0.45) * c1;
            float dist = length(vW.xz - cameraPosition.xz);
            float a = 1.0 - smoothstep(18.0, 95.0, dist);
            gl_FragColor = vec4(col, a * 0.95);
          }`,
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide,
        fog: false,
      }),
    ),
  );
  surf.position.set(0, 9.2, -40);
  add(surf);

  // ----- franjas de los carriles: tenues, con borde punteado y cáusticas -----
  const laneMat = track(
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vW;
        ${CAUSTIC}
        void main(){
          float edge = min(vUv.y, 1.0 - vUv.y);
          float soft = smoothstep(0.0, 0.5, edge);
          float line = smoothstep(0.055, 0.0, edge);
          float dash = 0.45 + 0.55 * step(0.5, fract(vW.x * 0.12));
          float c = caustic(vW.xy * 0.45, uTime * 0.6);
          float a = 0.028 * soft + line * 0.1 * dash + c * 0.07 * soft;
          gl_FragColor = vec4(vec3(0.82, 0.95, 1.0), a);
        }`,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  const laneGeo = track(new THREE.PlaneGeometry(400, 2.4));
  const lanes = [0, 1, 2].map((l) => {
    const m = new THREE.Mesh(laneGeo, laneMat);
    m.position.set(0, laneY(l), -0.6);
    return add(m);
  });

  // ----- arena con ondulaciones, relieve y cáusticas -----
  const st = sandTextures();
  track(st.color);
  track(st.bump);
  const sandMat = track(new THREE.MeshStandardMaterial({ map: st.color, bumpMap: st.bump, bumpScale: 1.2, roughness: 0.95, metalness: 0 }));
  patch(sandMat, { sand: true, caustic: 0.8 });
  const sand = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 32, 130, 32).rotateX(-Math.PI / 2)), sandMat);
  sand.position.set(0, SAND_Y, SAND_Z);
  sand.receiveShadow = true;
  add(sand);

  // ----- plantas, rocas y corales (instanciados; las instancias se repiten alrededor de la cámara) -----
  const spots = [];
  for (let x = 0; x < SPAN; x += 2.4) {
    const z = -1.8 - rnd() * 3.5;
    const r = rnd();
    spots.push({ x: x + (rnd() - 0.5) * 1.5, z, r, k: rnd() });
  }
  const groundY = (x, z) => SAND_Y + sandOff(x, z);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const makeInst = (geo, mat, list, setup) => {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      color.set(0xffffff);
      setup(it, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color);
    });
    mesh.count = list.length;
    mesh.frustumCulled = false;
    track(mesh);
    return add(mesh);
  };
  const kelpList = [];
  const rockList = [[], [], []];
  const coralBr = [];
  const coralBrain = [];
  const coralFan = [];
  for (const s of spots) {
    if (s.r < 0.36) {
      const n = 3 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) kelpList.push({ x: s.x + (i - n / 2) * 0.35 + rnd() * 0.3, z: s.z - rnd() * 1.5, sc: 0.7 + rnd() * 1.0, g: rnd() });
    } else if (s.r < 0.52) rockList[Math.floor(rnd() * 3)].push({ x: s.x, z: s.z, sc: 0.7 + rnd() * 1.3, a: rnd() * 6 });
    else if (s.r < 0.62) coralBr.push({ x: s.x, z: s.z, sc: 1 + rnd() * 1.3, a: rnd() * 6, k: s.k });
    else if (s.r < 0.69) coralBrain.push({ x: s.x, z: s.z, sc: 0.7 + rnd() * 0.7, a: rnd() * 6, k: s.k });
    else if (s.r < 0.77) coralFan.push({ x: s.x, z: s.z, sc: 0.8 + rnd() * 0.7, a: rnd() * 0.8 - 0.4, k: s.k });
  }
  // rocas grandes de fondo
  for (let i = 0; i < 9; i++) rockList[i % 3].push({ x: rnd() * SPAN, z: -9 - rnd() * 8, sc: 2.5 + rnd() * 2.5, a: rnd() * 6 });

  const kelpMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, emissive: 0x0b3a1a, emissiveIntensity: 0.5 }));
  patch(kelpMat, { instanced: true, sway: 0.9, wrap: true, caustic: 0.35 });
  makeInst(track(kelpGeometry()), kelpMat, kelpList, (it) => {
    dummy.position.set(it.x, groundY(it.x, it.z) - 0.05, it.z);
    dummy.rotation.y = it.g * 6;
    dummy.scale.set(1, it.sc, 1);
    color.setHSL(0.3 + it.g * 0.1, 0.5, 0.32 + it.g * 0.2);
  });

  const rockTex = noiseTexture({ size: 256, a: '#6a7580', b: '#a4aaae', scale: 7, octaves: 5, seed: 12, contrast: 1.6 });
  const rockBump = noiseTexture({ size: 256, a: '#000', b: '#fff', scale: 10, octaves: 5, seed: 13, contrast: 1.4 });
  track(rockTex);
  track(rockBump);
  const rockMat = track(new THREE.MeshStandardMaterial({ map: rockTex, bumpMap: rockBump, bumpScale: 0.12, roughness: 0.92, metalness: 0.02 }));
  patch(rockMat, { instanced: true, wrap: true, caustic: 0.55 });
  rockList.forEach((list, vi) => {
    makeInst(track(rockGeometry(40 + vi * 7)), rockMat, list, (it) => {
      dummy.position.set(it.x, groundY(it.x, it.z) + 0.15 * it.sc, it.z);
      dummy.rotation.y = it.a;
      dummy.scale.set(it.sc, it.sc * (0.8 + (it.a % 1) * 0.4), it.sc * 1.1);
      color.setHSL(0.58 + (it.a % 1) * 0.05, 0.12, 0.7 + (it.a % 1) * 0.25);
    });
  });

  const coralPal = [0xff6f91, 0xff9b54, 0xb86bff, 0xffd166, 0xef476f];
  const branchMat = track(new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x220a14, emissiveIntensity: 0.6 }));
  patch(branchMat, { instanced: true, wrap: true, caustic: 0.5 });
  makeInst(track(branchCoral(5)), branchMat, coralBr, (it) => {
    dummy.position.set(it.x, groundY(it.x, it.z) - 0.05, it.z);
    dummy.rotation.y = it.a;
    dummy.scale.setScalar(it.sc);
    color.set(coralPal[Math.floor(it.k * 5) % 5]);
  });
  const brainTex = track(brainTexture());
  const brainMat = track(new THREE.MeshStandardMaterial({ map: brainTex, bumpMap: brainTex, bumpScale: 0.8, roughness: 0.7 }));
  patch(brainMat, { instanced: true, wrap: true, caustic: 0.5 });
  makeInst(track(new THREE.SphereGeometry(0.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2)), brainMat, coralBrain, (it) => {
    dummy.position.set(it.x, groundY(it.x, it.z) - 0.02, it.z);
    dummy.rotation.y = it.a;
    dummy.scale.set(it.sc, it.sc * 0.75, it.sc);
    color.setHSL(0.08 + it.k * 0.25, 0.55, 0.62);
  });
  const fanTex = track(fanTexture());
  const fanMat = track(new THREE.MeshStandardMaterial({ map: fanTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x200818, emissiveIntensity: 0.5 }));
  patch(fanMat, { instanced: true, wrap: true, caustic: 0.4 });
  makeInst(track(fanGeometry()), fanMat, coralFan, (it) => {
    dummy.position.set(it.x, groundY(it.x, it.z) - 0.05, it.z);
    dummy.rotation.set(0, 0.25 + it.a * 0.5, 0);
    dummy.scale.setScalar(it.sc);
    color.set(coralPal[Math.floor(it.k * 5 + 2) % 5]);
  });

  // ----- formaciones lejanas en penumbra (se repiten cada 100 m, así no se nota el salto) -----
  const reefList = [];
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 8; i++) reefList.push({ x: (k - 1) * 100 + (i / 8) * 100 + rnd() * 8, z: -55 - rnd() * 40, sc: 2.5 + rnd() * 3, h: 1.6 + rnd() * 2 });
  }
  const reefMat = track(new THREE.MeshBasicMaterial({ color: 0x083f6a }));
  const reefGeo = track(rockGeometry(77));
  const reef = new THREE.InstancedMesh(reefGeo, reefMat, reefList.length);
  reefList.forEach((it, i) => {
    dummy.position.set(it.x, -9 + it.sc * 0.35, it.z);
    dummy.rotation.set(0, it.x, 0);
    dummy.scale.set(it.sc, it.sc * it.h, it.sc);
    dummy.updateMatrix();
    reef.setMatrixAt(i, dummy.matrix);
  });
  reef.frustumCulled = false;
  track(reef);
  add(reef);

  // ----- cardúmenes de peces pequeños (instanciados, se mueven en la CPU) -----
  const FISH_N = 72;
  const fishMat = track(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.35, emissive: 0x0a2236, emissiveIntensity: 0.5 }));
  patch(fishMat, { instanced: true, wag: true });
  const fishMesh = new THREE.InstancedMesh(track(fishGeometry()), fishMat, FISH_N);
  const schools = [];
  for (let sIdx = 0; sIdx < 4; sIdx++) {
    const school = { x: rnd() * SPAN, y: -3 + rnd() * 8, z: -9 - rnd() * 14, dir: sIdx % 2 ? -1 : 1, sp: 1.2 + rnd() * 1.6, hue: [0.55, 0.12, 0.5, 0.62][sIdx], fish: [] };
    for (let i = 0; i < FISH_N / 4; i++) school.fish.push({ ox: (rnd() - 0.5) * 7, oy: (rnd() - 0.5) * 2.6, oz: (rnd() - 0.5) * 3.5, p: rnd() * 6, sc: 0.8 + rnd() * 0.5 });
    schools.push(school);
  }
  schools.forEach((sc, si) => sc.fish.forEach((f, i) => fishMesh.setColorAt(si * (FISH_N / 4) + i, color.setHSL(sc.hue, 0.45, 0.62 + f.sc * 0.1))));
  fishMesh.frustumCulled = false;
  track(fishMesh);
  add(fishMesh);

  // ----- una raya lejana -----
  const manta = new THREE.Group();
  {
    const wing = new THREE.Shape();
    wing.moveTo(0.5, 0);
    wing.quadraticCurveTo(0.1, 1.2, -0.5, 3.4);
    wing.quadraticCurveTo(-0.9, 1.3, -1.2, 0);
    wing.lineTo(0.5, 0);
    const wg = track(new THREE.ShapeGeometry(wing, 12));
    const mm = track(new THREE.MeshLambertMaterial({ color: 0x14486e, side: THREE.DoubleSide }));
    const body = new THREE.Mesh(track(new THREE.SphereGeometry(1, 12, 8)), mm);
    body.scale.set(0.9, 0.16, 0.45);
    body.position.x = -0.2;
    const tail = new THREE.Mesh(track(new THREE.ConeGeometry(0.06, 2.4, 6)), mm);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -2.1;
    manta.add(body, tail);
    manta.userData.wings = [1, -1].map((s) => {
      const hinge = new THREE.Group();
      const w = new THREE.Mesh(wg, mm);
      w.rotation.x = -Math.PI / 2; // la forma (x, y) pasa a (x, -z)
      hinge.add(w);
      hinge.userData.s = s;
      if (s < 0) hinge.scale.z = -1;
      manta.add(hinge);
      return hinge;
    });
  }
  manta.scale.setScalar(2.2);
  manta.position.set(60, 5.5, -34);
  manta.rotation.x = 0.55;
  add(manta);

  // ----- rayos de luz que bajan en diagonal (una sola malla; la repetición se resuelve en el shader) -----
  const rayParts = [];
  for (let x = 0; x < SPAN; x += 20) {
    const w = 2.5 + rnd() * 4;
    const g = new THREE.PlaneGeometry(w, 24);
    g.rotateZ(-0.3);
    const cx = x + rnd() * 10;
    g.translate(cx, -1 + rnd() * 2, -6 - rnd() * 20);
    const n = g.attributes.position.count;
    g.setAttribute('aCx', new THREE.Float32BufferAttribute(new Array(n).fill(cx), 1));
    g.setAttribute('aPh', new THREE.Float32BufferAttribute(new Array(n).fill(rnd() * 6.28), 1));
    g.setAttribute('aAmp', new THREE.Float32BufferAttribute(new Array(n).fill(0.5 + rnd() * 0.5), 1));
    rayParts.push(g);
  }
  const rayGeo = track(mergeGeometries(rayParts));
  rayParts.forEach((g) => g.dispose());
  const rays = new THREE.Mesh(
    rayGeo,
    track(
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uCam: U.uCam },
        vertexShader: `uniform float uCam; attribute float aCx; attribute float aPh; attribute float aAmp; varying vec2 vUv; varying float vPh; varying float vAmp;
          void main(){
            vUv = uv; vPh = aPh; vAmp = aAmp;
            float sh = floor((uCam - aCx + ${(SPAN / 2).toFixed(1)}) / ${SPAN.toFixed(1)}) * ${SPAN.toFixed(1)};
            vec3 p = position; p.x += sh;
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vPh; varying float vAmp;
          void main(){
            float across = abs(vUv.x - 0.5) * 2.0;
            float body = pow(1.0 - across, 2.2);
            float along = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.55, 1.0, 1.0 - vUv.y) * 0.0);
            float flick = 0.55 + 0.45 * sin(uTime * 0.6 + vPh) * sin(uTime * 0.37 + vPh * 1.7);
            float stripes = 0.75 + 0.25 * sin(vUv.x * 40.0 + vPh * 3.0 + uTime * 0.3);
            float a = body * along * flick * stripes * vAmp * 0.2;
            gl_FragColor = vec4(vec3(0.85, 0.97, 1.0), a);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
    ),
  );
  rays.frustumCulled = false;
  add(rays);

  // ----- nieve marina (partículas flotando) -----
  const SN = 600;
  const snowGeo = track(new THREE.BufferGeometry());
  {
    const p = new Float32Array(SN * 3);
    const sz = new Float32Array(SN);
    for (let i = 0; i < SN; i++) {
      p[i * 3] = rnd();
      p[i * 3 + 1] = rnd();
      p[i * 3 + 2] = rnd();
      sz[i] = 0.5 + rnd() * 1.2;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  }
  const snow = new THREE.Points(
    snowGeo,
    track(
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uCam: U.uCam, uPx: U.uPx },
        vertexShader: `uniform float uTime; uniform float uCam; uniform float uPx; attribute float aSize; varying float vA;
          void main(){
            float BX = 90.0; float BY = 20.0;
            float bx = position.x * BX;
            float wx = uCam + mod(bx - uCam + uTime * (0.25 + position.z * 0.4), BX) - BX * 0.5;
            float wy = mod(position.y * BY - uTime * (0.12 + position.x * 0.2), BY) - BY * 0.5 + 1.0;
            wy += sin(uTime * 0.6 + position.x * 40.0) * 0.2;
            float wz = position.z * 26.0 - 16.0;
            vec4 mv = viewMatrix * vec4(wx, wy, wz, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(aSize * 0.09 * uPx / -mv.z, 1.0, 7.0);
            vA = (0.25 + 0.4 * position.z) * (1.0 - smoothstep(0.3, 0.5, abs((wx - uCam) / BX)) * 0.0);
          }`,
        fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard; gl_FragColor = vec4(0.85, 0.95, 1.0, (1.0 - r) * vA); }`,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    ),
  );
  snow.frustumCulled = false;
  add(snow);

  // ----- burbujas ambiente (con brillo) -----
  const BN = 70;
  const bubGeo = track(new THREE.BufferGeometry());
  {
    const p = new Float32Array(BN * 3);
    const sz = new Float32Array(BN);
    for (let i = 0; i < BN; i++) {
      p[i * 3] = rnd();
      p[i * 3 + 1] = rnd();
      p[i * 3 + 2] = rnd();
      sz[i] = 0.5 + rnd() * rnd() * 2.2;
    }
    bubGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    bubGeo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  }
  const bubbles = new THREE.Points(
    bubGeo,
    track(
      makeBubbleMaterial(`uniform float uTime; uniform float uCam; uniform float uPx; attribute float aSize; varying float vA; varying float vSeed;
        void main(){
          float BX = 110.0;
          float wx = uCam + mod(position.x * BX - uCam, BX) - BX * 0.5 + sin(uTime * 1.3 + position.y * 40.0) * 0.18;
          float wy = mod(position.y * 18.0 + uTime * (0.7 + position.z * 1.2), 18.0) - 9.0;
          float wz = position.z * 10.0 - 6.0;
          vec4 mv = viewMatrix * vec4(wx, wy, wz, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * 0.28 * uPx / -mv.z, 2.0, 40.0);
          vA = 0.8 * (1.0 - smoothstep(7.5, 9.0, wy));
          vSeed = position.z;
        }`),
    ),
  );
  bubbles.frustumCulled = false;
  add(bubbles);

  // ----- partículas dinámicas: rastro de burbujas de doggy y ráfagas (mordida, explosión) -----
  const PN = 260;
  const pPos = new Float32Array(PN * 3);
  const pSize = new Float32Array(PN);
  const pAlpha = new Float32Array(PN);
  const parts = Array.from({ length: PN }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, buoy: 1 }));
  let pNext = 0;
  const partGeo = track(new THREE.BufferGeometry());
  partGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  partGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  partGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));
  const partPoints = new THREE.Points(
    partGeo,
    track(
      makeBubbleMaterial(`uniform float uPx; attribute float aSize; attribute float aAlpha; varying float vA; varying float vSeed;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * 0.28 * uPx / -mv.z, 1.0, 60.0);
          vA = aAlpha; vSeed = 0.0;
        }`),
    ),
  );
  partPoints.frustumCulled = false;
  add(partPoints);
  const spawn = (x, y, z, vx, vy, vz, s, max, buoy = 1) => {
    const p = parts[pNext];
    pNext = (pNext + 1) % PN;
    Object.assign(p, { x, y, z, vx, vy, vz, s, max, life: max, buoy });
  };
  let trailAcc = 0;

  // ----- actualización -----
  const wrap = (obj, camX) => {
    while (obj.position.x < camX - SPAN / 2) obj.position.x += SPAN;
    while (obj.position.x > camX + SPAN / 2) obj.position.x -= SPAN;
  };
  const fm = new THREE.Object3D();

  return {
    update(camX, time, dt) {
      U.uTime.value = time;
      U.uCam.value = camX;
      followSun(sun, camX, 0, 0);
      for (const l of lanes) l.position.x = camX;
      backdrop.position.x = camX;
      surf.position.x = camX;
      sand.position.x = camX;
      for (const t of [st.color, st.bump]) t.offset.x = (((camX / 10) % 1) + 1) % 1 - 13;
      reef.position.x = Math.floor(camX / 100) * 100;

      // cardúmenes
      let n = 0;
      for (const sc of schools) {
        sc.x += sc.dir * sc.sp * dt;
        while (sc.x < camX - SPAN / 2) sc.x += SPAN;
        while (sc.x > camX + SPAN / 2) sc.x -= SPAN;
        const cy = sc.y + Math.sin(time * 0.3 + sc.z) * 0.8;
        for (const f of sc.fish) {
          fm.position.set(sc.x + f.ox + Math.sin(time * 0.9 + f.p) * 0.6, cy + f.oy + Math.cos(time * 0.7 + f.p) * 0.35, sc.z + f.oz);
          fm.rotation.set(0, (sc.dir < 0 ? Math.PI : 0) + Math.sin(time * 1.1 + f.p) * 0.25, 0);
          fm.scale.setScalar(f.sc);
          fm.updateMatrix();
          fishMesh.setMatrixAt(n++, fm.matrix);
        }
      }
      fishMesh.instanceMatrix.needsUpdate = true;

      // raya
      manta.position.x += 3 * dt;
      wrap(manta, camX);
      manta.position.y = 5.5 + Math.sin(time * 0.25) * 0.8;
      const flap = Math.sin(time * 1.6) * 0.35;
      manta.userData.wings.forEach((h) => (h.rotation.x = h.userData.s * flap));

      // partículas dinámicas
      for (let i = 0; i < PN; i++) {
        const p = parts[i];
        if (p.life > 0) {
          p.life -= dt;
          p.vy += p.buoy * 2.2 * dt;
          const drag = Math.exp(-dt * 1.8);
          p.vx *= drag;
          p.vz *= drag;
          p.vy = p.buoy ? p.vy * Math.exp(-dt * 0.9) : p.vy * drag;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const k = Math.max(0, p.life / p.max);
          pPos[i * 3] = p.x;
          pPos[i * 3 + 1] = p.y;
          pPos[i * 3 + 2] = p.z;
          pSize[i] = p.s * (1.2 - 0.3 * k);
          pAlpha[i] = Math.min(1, k * 2.2) * (p.y > 8.8 ? 0 : 1);
        } else pAlpha[i] = 0;
      }
      partGeo.attributes.position.needsUpdate = true;
      partGeo.attributes.aSize.needsUpdate = true;
      partGeo.attributes.aAlpha.needsUpdate = true;
    },
    // rastro de burbujas detrás de doggy (llamar cada cuadro mientras nada)
    trail(x, y, dt) {
      trailAcc += dt;
      while (trailAcc > 0.06) {
        trailAcc -= 0.06;
        spawn(x - 0.8 + (Math.random() - 0.5) * 0.3, y + 0.1 + (Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.4, -0.3 - Math.random() * 0.5, 0.4 + Math.random() * 0.5, 0, 0.35 + Math.random() * 0.7, 1.6 + Math.random() * 1.2);
      }
    },
    // ráfaga de burbujas (mordida, explosión)
    burst(x, y, z, { n = 20, speed = 3, size = 1, spread = 0.4, life = 1.6 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const e = (Math.random() - 0.3) * Math.PI;
        const sp = speed * (0.3 + Math.random() * 0.8);
        spawn(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp * 0.5, size * (0.3 + Math.random() * 1.0), life * (0.6 + Math.random() * 0.8));
      }
    },
    // alto en píxeles del canvas, para el tamaño de las partículas
    setPixelHeight(h) {
      U.uPx.value = h * 1.3737; // h / (2 tan(fov/2)) con fov = 40°
    },
    dispose() {
      for (const o of objects) scene.remove(o);
      scene.fog = null;
      hemi.dispose?.();
      sun.shadow.map?.dispose();
      for (const d of disposables) d.dispose?.();
    },
  };
}
