import * as THREE from 'three';

const CLOUD_SPAN = 420;
const BIRD_SPAN = 320;

// ---------- texturas compartidas (se generan una sola vez; las comparten todos los juegos) ----------
let shared = null;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function tex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blob(g, x, y, r, a0, color) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${color},${a0})`);
  grad.addColorStop(0.55, `rgba(${color},${a0 * 0.55})`);
  grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
const lcg = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

// Una nube: muchas manchas redondas suaves, más claras arriba y con la panza gris azulada.
function cloudTexture(seed) {
  const r = lcg(seed);
  const W = 256;
  const H = 128;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const n = 26;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = 36 + t * (W - 72) + (r() - 0.5) * 16;
      const hump = Math.sin(t * Math.PI); // más alta en el medio
      const y = H * 0.62 - hump * H * 0.2 - r() * 12 * hump;
      const rad = 14 + r() * 14 + hump * 14;
      if (pass === 0) blob(g, x, y + rad * 0.25, rad, 0.5, '196,210,228'); // sombra de la panza
      else blob(g, x, y - rad * 0.12, rad * 0.9, 0.55, '255,255,255'); // cima luminosa
    }
  }
  return tex(c);
}

function glowTexture(stops) {
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return tex(c);
}

function ringTexture() {
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 20, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return tex(c);
}

function birdTexture() {
  const c = canvas(64, 32);
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(6, 10);
  g.quadraticCurveTo(20, 8, 32, 22);
  g.quadraticCurveTo(44, 8, 58, 10);
  g.stroke();
  return tex(c);
}

function hazeTexture() {
  const c = canvas(4, 128);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0.85)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return tex(c);
}

function sharedTextures() {
  if (!shared) {
    shared = {
      clouds: [cloudTexture(11), cloudTexture(23), cloudTexture(37)],
      sunGlow: glowTexture([
        [0, 'rgba(255,255,235,1)'],
        [0.12, 'rgba(255,250,215,0.95)'],
        [0.3, 'rgba(255,238,170,0.45)'],
        [0.6, 'rgba(255,225,150,0.14)'],
        [1, 'rgba(255,220,140,0)'],
      ]),
      halo: glowTexture([
        [0, 'rgba(255,235,180,0.4)'],
        [0.4, 'rgba(255,230,170,0.14)'],
        [1, 'rgba(255,225,160,0)'],
      ]),
      ring: ringTexture(),
      bird: birdTexture(),
      haze: hazeTexture(),
    };
    // las comparten varios juegos: que un dispose() ajeno no las libere
    for (const k of Object.values(shared)) for (const t of [].concat(k)) t.dispose = () => {};
  }
  return shared;
}

function sprite(map, { color = 0xffffff, opacity = 1, additive = false } = {}) {
  const mat = new THREE.SpriteMaterial({
    map,
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return new THREE.Sprite(mat);
}

// Sol (con halo y destellos), nubes en capas y, si se pide, pájaros lejanos y bruma de horizonte.
// Siguen a la cámara en x (casi quietos) y las nubes se desplazan despacio.
// `rng` es una función () => [0,1) para que sea reproducible.
// Opciones (todas opcionales): sunColor, cloudColor, birds (false), haze (false o color de la bruma).
export function createSky(rng, { sunColor = 0xfff2c4, cloudColor = 0xffffff, birds = false, haze = false } = {}) {
  const T = sharedTextures();
  const group = new THREE.Group();
  const own = []; // materiales propios para liberar

  // ---- sol ----
  const SX = 45;
  const SY = 62;
  const SZ = -170;
  const sunTint = new THREE.Color(sunColor);
  const halo = sprite(T.halo, { color: sunTint, additive: true });
  halo.scale.set(230, 230, 1);
  halo.position.set(SX, SY, SZ - 2);
  const glow = sprite(T.sunGlow, { color: sunTint, additive: true });
  glow.scale.set(95, 95, 1);
  glow.position.set(SX, SY, SZ - 1);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(7, 40),
    new THREE.MeshBasicMaterial({ color: sunTint.clone().lerp(new THREE.Color(0xffffff), 0.7), fog: false, toneMapped: false }),
  );
  disc.position.set(SX, SY, SZ);
  group.add(halo, glow, disc);
  own.push(halo.material, glow.material, disc.material, disc.geometry);

  // destellos de lente: aros tenues sobre la línea del sol al centro de la pantalla
  const flares = [];
  for (const [t, size, op] of [[0.28, 14, 0.5], [0.5, 8, 0.45], [0.74, 22, 0.28], [0.95, 10, 0.4]]) {
    const f = sprite(T.ring, { color: sunTint, opacity: op, additive: true });
    f.scale.set(size, size, 1);
    f.position.set(SX * (1 - t), SY * (1 - t) + 20 * t, SZ + 2);
    group.add(f);
    flares.push(f);
    own.push(f.material);
  }

  // ---- bruma de horizonte (opcional) ----
  if (haze) {
    const h = sprite(T.haze, { color: haze, opacity: 0.9 });
    h.scale.set(900, 120, 1);
    h.position.set(0, -5, -172);
    group.add(h);
    own.push(h.material);
  }

  // ---- nubes: cada una son 3 capas de sprites (fondo grisáceo, medio, frente blanco) ----
  const base = new THREE.Color(cloudColor);
  const tints = [base.clone().multiplyScalar(0.86), base.clone().multiplyScalar(0.95), base];
  const cloudMats = T.clouds.map((map) => tints.map((c) => sprite(map, { color: c, opacity: 0.96 }).material));
  own.push(...cloudMats.flat());
  const clouds = [];
  const N = 11;
  for (let i = 0; i < N; i++) {
    const c = new THREE.Group();
    const v = Math.floor(rng() * T.clouds.length);
    const w = 60 + rng() * 55;
    const hgt = w * 0.42;
    for (let k = 0; k < 3; k++) {
      const s = new THREE.Sprite(cloudMats[v][k]);
      s.scale.set(w * (1 - k * 0.12), hgt * (1 - k * 0.1), 1);
      s.position.set((k - 1) * w * 0.07 + (rng() - 0.5) * 4, (k - 1) * hgt * 0.05, k * 0.5);
      c.add(s);
    }
    c.position.set(0, 30 + rng() * 60, -160 - rng() * 14);
    group.add(c);
    clouds.push({ group: c, base: (i / N) * CLOUD_SPAN - CLOUD_SPAN / 2, speed: 1.2 + rng() * 2 });
  }

  // ---- pájaros lejanos ----
  const flock = [];
  if (birds) {
    const bm = new THREE.SpriteMaterial({ map: T.bird, color: 0x3d4a5c, transparent: true, opacity: 0.8, depthWrite: false, fog: false, toneMapped: false });
    own.push(bm);
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Sprite(bm);
      s.scale.set(5, 2.5, 1);
      group.add(s);
      flock.push({ s, base: rng() * BIRD_SPAN - BIRD_SPAN / 2, y: 38 + rng() * 40, z: -120 - rng() * 30, speed: 5 + rng() * 3, ph: rng() * 6 });
    }
  }

  return {
    group,
    update(camX, time, camY = 0) {
      group.position.x = camX * 0.97;
      group.position.y = camY; // si la cámara sube (lava-rush), el cielo sube con ella
      for (const c of clouds) {
        let x = c.base + time * c.speed;
        x = ((((x + CLOUD_SPAN / 2) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN) - CLOUD_SPAN / 2;
        c.group.position.x = x;
      }
      glow.material.opacity = 0.92 + Math.sin(time * 0.9) * 0.08;
      for (const f of flares) f.material.rotation = time * 0.05;
      for (const b of flock) {
        let x = b.base + time * b.speed;
        x = ((((x + BIRD_SPAN / 2) % BIRD_SPAN) + BIRD_SPAN) % BIRD_SPAN) - BIRD_SPAN / 2;
        b.s.position.set(x, b.y + Math.sin(time * 0.7 + b.ph) * 2, b.z);
        b.s.scale.y = 1 + Math.abs(Math.sin(time * 5 + b.ph)) * 2.2; // aleteo
      }
    },
    dispose() {
      for (const m of own) m.dispose();
    },
  };
}
