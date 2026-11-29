import * as THREE from 'three';
import { createSky } from '../../shared/sky.js';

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

// Escena de la cuerda floja: la soga (y = 0) está muy alto, con la ciudad abajo.
export function buildRopeWorld(scene) {
  scene.add(new THREE.HemisphereLight(0xdff0ff, 0x8a8f99, 1.5));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
  sun.position.set(-8, 14, 18);
  scene.add(sun);
  scene.fog = new THREE.Fog(0xcfe6f8, 30, 130);

  const rng = rngFrom(7);
  const sky = createSky(rng);
  scene.add(sky.group);

  // soga
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 200, 8),
    new THREE.MeshLambertMaterial({ color: 0xc9a46a }),
  );
  rope.rotation.z = Math.PI / 2;
  rope.position.y = -0.07;
  scene.add(rope);

  // postes a rayas, cada tanto, detrás de la soga
  const stripeA = new THREE.MeshLambertMaterial({ color: 0xff0068 });
  const stripeB = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const posts = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 14; k++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 6, 10), k % 2 ? stripeA : stripeB);
      seg.position.y = 6 - k * 6;
      g.add(seg);
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshLambertMaterial({ color: 0xffd23f }));
    ball.position.y = 9.4;
    g.add(ball);
    g.position.z = -1.2;
    scene.add(g);
    posts.push(g);
  }

  // banderines colgando de la soga
  const pennantGeo = new THREE.ConeGeometry(0.28, 0.6, 3);
  const pennants = [];
  for (let i = 0; i < PENNANT_COUNT; i++) {
    const m = new THREE.Mesh(pennantGeo, new THREE.MeshLambertMaterial({ color: COLORS[i % COLORS.length] }));
    m.rotation.x = Math.PI; // punta hacia abajo
    m.scale.z = 0.3;
    m.position.set(0, -0.45, -0.45);
    scene.add(m);
    pennants.push(m);
  }

  // ciudad abajo: dos capas de edificios (la de adelante pasa más rápido). Alto de sobra para tapar el vacío.
  const dots = document.createElement('canvas');
  dots.width = dots.height = 64;
  const d = dots.getContext('2d');
  d.fillStyle = '#b4c9df';
  d.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 14; i++) {
    d.fillStyle = rng() < 0.6 ? '#e4effa' : '#8ea7c2';
    d.fillRect(Math.floor(rng() * 16) * 4, Math.floor(rng() * 16) * 4, 3, 3);
  }
  const tex = new THREE.CanvasTexture(dots);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const cityMat = new THREE.MeshLambertMaterial({ map: tex });
  const layers = [];
  const addLayer = (count, zMin, zMax, topMin, topMax, wMin, wMax) => {
    for (let i = 0; i < count; i++) {
      const w = wMin + rng() * (wMax - wMin);
      const h = 90;
      const geo = new THREE.BoxGeometry(w, h, 8);
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * w) / 5, (uv.getY(k) * h) / 5);
      const m = new THREE.Mesh(geo, cityMat);
      const top = topMin + rng() * (topMax - topMin);
      m.position.set((i / count) * SPAN, top - h / 2, zMin + rng() * (zMax - zMin));
      scene.add(m);
      layers.push(m);
    }
  };
  addLayer(30, -45, -75, -22, -14, 9, 15); // lejos
  addLayer(26, -22, -34, -26, -17, 7, 12); // medio
  addLayer(14, -8, -14, -34, -25, 6, 9); // cerca

  return {
    update(camX, time) {
      sky.update(camX, time);
      rope.position.x = camX;
      posts.forEach((g, i) => {
        const base = Math.floor(camX / POST_STEP) * POST_STEP;
        g.position.x = base + (i - 2) * POST_STEP;
      });
      const start = Math.floor(camX / PENNANT_STEP) * PENNANT_STEP - (PENNANT_COUNT / 2) * PENNANT_STEP;
      pennants.forEach((m, i) => {
        m.position.x = start + i * PENNANT_STEP;
        m.rotation.z = Math.sin(time * 4 + m.position.x) * 0.15;
        const idx = Math.round(m.position.x / PENNANT_STEP);
        m.material.color.setHex(COLORS[((idx % 5) + 5) % 5]);
      });
      for (const m of layers) {
        while (m.position.x < camX - SPAN / 2) m.position.x += SPAN;
        while (m.position.x > camX + SPAN / 2) m.position.x -= SPAN;
      }
    },
  };
}
