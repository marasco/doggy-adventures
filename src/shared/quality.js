import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Ajustes de calidad compartidos por los cuatro juegos, la tienda y las vistas previas:
// tono cinematográfico (ACES), sombras, reflejos con un entorno y texturas procedurales (sin archivos).

// Llamar justo después de crear el WebGLRenderer.
export function setupRenderer(renderer, { exposure = 1.0, shadows = true } = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

// Entorno para que los materiales metálicos/brillosos (MeshStandardMaterial, MeshPhysicalMaterial) tengan algo que reflejar.
export function addEnvironment(renderer, scene, { intensity = 0.5 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = intensity;
  return env;
}
export function disposeEnvironment(scene) {
  scene.environment?.dispose();
  scene.environment = null;
}

// Sol con sombras. `area` = lado (m) del cuadro de sombras que sigue a `followSun`.
export function createSun({ color = 0xffffff, intensity = 2, offset = [-8, 16, 18], area = 30, far = 120, mapSize = 2048, bias = -0.0005 } = {}) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.userData.offset = new THREE.Vector3(...offset);
  light.castShadow = true;
  light.shadow.mapSize.set(mapSize, mapSize);
  const c = light.shadow.camera;
  c.left = -area / 2;
  c.right = area / 2;
  c.top = area / 2;
  c.bottom = -area / 2;
  c.near = 1;
  c.far = far;
  light.shadow.bias = bias;
  light.shadow.normalBias = 0.02;
  light.shadow.radius = 3;
  light.position.copy(light.userData.offset);
  return light;
}
// Mover el sol (y su cuadro de sombras) junto con la cámara. Agregar `light` y `light.target` a la escena.
export function followSun(light, x, y = 0, z = 0) {
  light.target.position.set(x, y, z);
  light.position.set(x, y, z).add(light.userData.offset);
  light.target.updateMatrixWorld();
}

// ---------- texturas procedurales ----------
export function canvasTexture(w, h, draw, { repeat = null, colorSpace = THREE.SRGBColorSpace, anisotropy = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = colorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

// Ruido de valor suave (fbm) → [0,1]. `seed` hace que sea reproducible.
export function makeNoise(seed = 1) {
  const rnd = (i, j) => {
    let h = Math.imul(i * 374761393 + j * 668265263 + seed * 1442695041, 1274126177);
    h = (h ^ (h >>> 13)) >>> 0;
    return (h % 100000) / 100000;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = smooth(x - xi);
    const ty = smooth(y - yi);
    const a = rnd(xi, yi);
    const b = rnd(xi + 1, yi);
    const c = rnd(xi, yi + 1);
    const d = rnd(xi + 1, yi + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  return (x, y, octaves = 4) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += value(x * f, y * f) * amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum;
  };
}

// Textura de ruido entre dos colores (pelaje, piel, arena, piedra…). Devuelve una CanvasTexture que se puede repetir.
export function noiseTexture({ size = 256, a = '#888', b = '#bbb', scale = 6, octaves = 4, seed = 1, repeat = null, contrast = 1 } = {}) {
  const noise = makeNoise(seed);
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return canvasTexture(
    size,
    size,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let n = noise((x / w) * scale, (y / h) * scale, octaves);
          n = Math.min(1, Math.max(0, (n - 0.5) * contrast + 0.5));
          const i = (y * w + x) * 4;
          img.data[i] = (ca.r + (cb.r - ca.r) * n) * 255;
          img.data[i + 1] = (ca.g + (cb.g - ca.g) * n) * 255;
          img.data[i + 2] = (ca.b + (cb.b - ca.b) * n) * 255;
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    },
    { repeat },
  );
}

// Mapa de relieve a partir de un ruido (escala de grises) para `bumpMap` / `roughnessMap`.
export function bumpTexture({ size = 256, scale = 8, octaves = 4, seed = 2, repeat = null } = {}) {
  return noiseTexture({ size, a: '#000', b: '#fff', scale, octaves, seed, repeat });
}
