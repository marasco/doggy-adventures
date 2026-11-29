import * as THREE from 'three';
import { angleAt } from './physics.js';

const DEPTH = 6; // profundidad de cada edificio
const ZC = -1; // centro en z (el perro corre en z = 0.5)
const BOTTOM = -2; // la caja se hunde bajo la calle para que no se vea el pivote
const WALLS = ['#d9c7b0', '#c9d3dc', '#e0b9a3', '#b8c7b0', '#d8d0e0', '#cdbba2', '#bcd0d8'];

const rngFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function canvasTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Fachada con ventanas. Devuelve la textura de color y la emisiva (solo las ventanas prendidas).
function facade(w, h, wall, rng) {
  const PX = 20;
  const cw = Math.round(w * PX);
  const ch = Math.round(h * PX);
  const make = () => {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    return c;
  };
  const color = make();
  const glow = make();
  const g = color.getContext('2d');
  const e = glow.getContext('2d');
  g.fillStyle = wall;
  g.fillRect(0, 0, cw, ch);
  e.fillStyle = '#000';
  e.fillRect(0, 0, cw, ch);

  const stepX = 1.7;
  const stepY = 2.2;
  const cols = Math.max(1, Math.floor((w - 1) / stepX));
  const offX = (w - cols * stepX) / 2 + 0.4;
  for (let y = 1.2; y + 1.1 < h + BOTTOM - 0.5 + 2; y += stepY) {
    for (let c = 0; c < cols; c++) {
      const x = (offX + c * stepX) * PX;
      const lit = rng() < 0.45;
      g.fillStyle = lit ? '#cfe8f8' : '#5f86a8'; // vidrios: unos reflejan el cielo
      g.fillRect(x, y * PX, 0.9 * PX, 1.1 * PX);
      if (lit) {
        e.fillStyle = '#ffc766';
        e.fillRect(x, y * PX, 0.9 * PX, 1.1 * PX);
      }
    }
  }
  return { map: canvasTexture(color), emissive: canvasTexture(glow) };
}

export function createBuilding(b, index) {
  const rng = rngFrom(1000 + index * 77);
  const group = new THREE.Group();
  group.position.set(b.x, 0, 0);

  const height = b.h - BOTTOM;
  const wall = WALLS[index % WALLS.length];
  const { map, emissive } = facade(b.w, height, wall, rng);
  const front = new THREE.MeshLambertMaterial({
    map,
    emissiveMap: emissive,
    emissive: 0xffffff,
    emissiveIntensity: 0, // de día las ventanas no brillan
  });
  const side = new THREE.MeshLambertMaterial({ color: new THREE.Color(wall).multiplyScalar(0.6) });
  const roof = new THREE.MeshLambertMaterial({ color: 0x8d8a99 });

  // orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z
  const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, height, DEPTH), [
    side, side, roof, side, front, front,
  ]);
  body.position.set(0, (b.h + BOTTOM) / 2, ZC);
  group.add(body);

  // cornisa al frente y detalles en el techo
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xb9b5c9 });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, 0.35, 0.3), rimMat);
  rim.position.set(0, b.h + 0.17, ZC + DEPTH / 2);
  group.add(rim);
  const ac = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1), roof);
  ac.position.set(-b.w / 4, b.h + 0.45, ZC - 1.6);
  group.add(ac);
  if (index % 2 === 0) {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6),
      new THREE.MeshLambertMaterial({ color: 0x6c6c7a }),
    );
    mast.position.set(b.w / 4, b.h + 1.2, ZC - 1.8);
    group.add(mast);
  }
  return group;
}

let boneParts = null; // geometría y material compartidos por todos los huesos
function createBone() {
  if (!boneParts) {
    boneParts = {
      mat: new THREE.MeshLambertMaterial({ color: 0xfff1d6, emissive: 0x6b5a3a }),
      shaft: new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8),
      knob: new THREE.SphereGeometry(0.15, 8, 8),
    };
  }
  const { mat, shaft, knob } = boneParts;
  const bone = new THREE.Group();
  const s = new THREE.Mesh(shaft, mat);
  s.rotation.z = Math.PI / 2;
  bone.add(s);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const k = new THREE.Mesh(knob, mat);
      k.position.set(sx * 0.36, 0, sz * 0.09);
      bone.add(k);
    }
  }
  return bone;
}

function disposeGroup(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.dispose();
    }
  });
}

const CLOUD_SPAN = 420;
const SKY_SPAN = 320; // el skyline de fondo se repite cada tanto, siguiendo a la cámara

export function buildWorld(scene) {
  scene.add(new THREE.HemisphereLight(0xdff0ff, 0x8a8f99, 1.5));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
  sun.position.set(-8, 14, 18);
  scene.add(sun);
  scene.fog = new THREE.Fog(0xcfe6f8, 30, 120);

  // calle (sigue a la cámara)
  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 120),
    new THREE.MeshLambertMaterial({ color: 0x5b5e68 }),
  );
  street.rotation.x = -Math.PI / 2;
  scene.add(street);

  // skyline de fondo, con envoltura para que dure para siempre
  const rng = rngFrom(42);
  const dots = document.createElement('canvas');
  dots.width = dots.height = 64;
  const d = dots.getContext('2d');
  d.fillStyle = '#b4c9df';
  d.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 14; i++) {
    d.fillStyle = rng() < 0.6 ? '#e4effa' : '#8ea7c2';
    d.fillRect(Math.floor(rng() * 16) * 4, Math.floor(rng() * 16) * 4, 3, 3);
  }
  const dotTex = canvasTexture(dots);
  dotTex.wrapS = dotTex.wrapT = THREE.RepeatWrapping;
  const skyMat = new THREE.MeshLambertMaterial({
    map: dotTex,
  });
  const skyline = [];
  for (let x = 0; x < SKY_SPAN; x += 8) {
    const w = 7 + rng() * 6;
    const h = 16 + rng() * 26;
    const geo = new THREE.BoxGeometry(w, h, 8);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 5, (uv.getY(i) * h) / 5);
    const m = new THREE.Mesh(geo, skyMat);
    m.position.set(x, h / 2 - 2, -28 - rng() * 45);
    scene.add(m);
    skyline.push(m);
  }

  // sol y nubes (siguen a la cámara en x; las nubes se desplazan despacio)
  const sky = new THREE.Group();
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(8, 32),
    new THREE.MeshBasicMaterial({ color: 0xfffbe0, fog: false }),
  );
  const sunGlow = new THREE.Mesh(
    new THREE.CircleGeometry(16, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.35, fog: false }),
  );
  sunDisc.position.set(45, 62, -170);
  sunGlow.position.set(45, 62, -171);
  sky.add(sunGlow, sunDisc);
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const cloudGeo = new THREE.SphereGeometry(1, 12, 8);
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(cloudGeo, cloudMat);
      p.position.set((k - 1.5) * 6 + rng() * 3, rng() * 3, 0);
      p.scale.set(6 + rng() * 4, 3 + rng() * 2, 2);
      c.add(p);
    }
    c.position.set(0, 35 + rng() * 55, -165 - rng() * 10);
    sky.add(c);
    clouds.push({ group: c, base: (i / 9) * CLOUD_SPAN - CLOUD_SPAN / 2, speed: 1.5 + rng() * 2 });
  }
  scene.add(sky);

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
      }

      street.position.x = camX;
      sky.position.x = camX * 0.97;
      for (const c of clouds) {
        let x = c.base + time * c.speed;
        x = ((((x + CLOUD_SPAN / 2) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN) - CLOUD_SPAN / 2;
        c.group.position.x = x;
      }
      for (const m of skyline) {
        while (m.position.x < camX - SKY_SPAN / 2) m.position.x += SKY_SPAN;
        while (m.position.x > camX + SKY_SPAN / 2) m.position.x -= SKY_SPAN;
      }
    },
  };
}
