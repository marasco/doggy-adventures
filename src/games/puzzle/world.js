import * as THREE from 'three';
import { CFG, boardRect } from './puzzle.js';
import { setupRenderer, addEnvironment, createSun, canvasTexture, noiseTexture, bumpTexture, makeNoise } from '../../shared/quality.js';

// El cuarto visto desde arriba: piso cuadriculado con líneas claras, alfombra para las piezas, tablero y adornos.
export const FLOOR_CELL = 2; // lado de cada cuadro del piso

// Tablones de madera con vetas (color o relieve en gris).
function floorTexture(bump = false) {
  const noise = makeNoise(7);
  return canvasTexture(
    512,
    512,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      const planks = 4;
      const ph = h / planks;
      for (let y = 0; y < h; y++) {
        const row = Math.floor(y / ph);
        const off = (row % 2) * 0.37 + row * 0.19;
        for (let x = 0; x < w; x++) {
          const u = x / w + off;
          const seam = Math.floor(u * 2); // dos tablones por fila, juntas desencontradas
          const grain = noise(u * 3 + seam * 11, (y / h) * 90 + seam * 5, 3);
          const tone = noise(seam * 7.3 + row * 3.1, 0.5, 1);
          const yy = y % ph;
          const edge = yy < 2 || yy > ph - 3 ? 0.55 : 1;
          const ex = Math.abs(((u * 2) % 1) - 0) < 0.006 ? 0.55 : 1;
          const k = edge * ex;
          const i = (y * w + x) * 4;
          if (bump) {
            const v = (0.45 + grain * 0.4) * (k < 1 ? 0.2 : 1) * 255;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          } else {
            const base = 0.62 + tone * 0.5 + (grain - 0.5) * 0.5;
            img.data[i] = Math.min(255, 128 * base * k + 22);
            img.data[i + 1] = Math.min(255, 84 * base * k + 14);
            img.data[i + 2] = Math.min(255, 52 * base * k + 8);
          }
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    },
    { repeat: [60 / 8, 40 / 8], anisotropy: 8, colorSpace: bump ? THREE.NoColorSpace : THREE.SRGBColorSpace },
  );
}

function rugTexture(w, h) {
  return canvasTexture(512, Math.round((512 * h) / w), (g, cw, ch) => {
    g.fillStyle = '#b8483f';
    g.beginPath(); g.roundRect(0, 0, cw, ch, 26); g.fill();
    g.strokeStyle = '#f2d7a0'; g.lineWidth = 8; g.beginPath(); g.roundRect(14, 14, cw - 28, ch - 28, 18); g.stroke();
    g.strokeStyle = '#e5b46a'; g.lineWidth = 3; g.beginPath(); g.roundRect(30, 30, cw - 60, ch - 60, 12); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (let y = 44; y < ch - 44; y += 26) for (let x = 44 + ((y / 26) % 2) * 20; x < cw - 44; x += 40) { g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.fill(); }
    // hilos del tejido
    g.strokeStyle = 'rgba(0,0,0,.07)';
    g.lineWidth = 1;
    for (let y = 0; y < ch; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.04)';
    for (let x = 0; x < cw; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ch); g.stroke(); }
    // motivo central
    g.strokeStyle = 'rgba(242,215,160,.35)'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(cw / 2, ch / 2, cw * (0.1 + i * 0.07), ch * (0.12 + i * 0.07), 0, 0, Math.PI * 2); g.stroke(); }
  });
}

function labelTexture(text, w = 512, h = 128, color = '#f6e8c4') {
  return canvasTexture(w, h, (g, cw, ch) => {
    g.font = '800 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillText(text, cw / 2 + 3, ch / 2 + 4);
    g.fillStyle = color;
    g.fillText(text, cw / 2, ch / 2);
  });
}

export function buildPuzzleWorld(scene, renderer) {
  setupRenderer(renderer, { exposure: 1.05 });
  addEnvironment(renderer, scene, { intensity: 0.35 });
  scene.background = new THREE.Color(0x0e1624);
  const disposables = [];
  const track = (o) => (disposables.push(o), o);

  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3b4a66, 1.15));
  const sun = createSun({ color: 0xfff1da, intensity: 2.4, offset: [-7, 26, 9], area: 46, far: 90, mapSize: 2048 });
  scene.add(sun, sun.target);

  // piso cuadriculado
  const floorTex = track(floorTexture());
  const floorBump = track(floorTexture(true));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), track(new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: floorBump, bumpScale: 1.5, roughness: 0.55, envMapIntensity: 0.8 })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // paredes bajas alrededor (vistas desde arriba, un marco oscuro)
  const wallTex = track(noiseTexture({ size: 128, a: '#2a3550', b: '#3a4766', scale: 5, repeat: [8, 1] }));
  const wallMat = track(new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: track(bumpTexture({ size: 128, scale: 12, repeat: [8, 1] })), bumpScale: 0.6, roughness: 0.9 }));
  const hx = CFG.room.hx + 1.6;
  const hz = CFG.room.hz + 1.6;
  for (const [w, d, x, z] of [[2 * hx + 6, 3, 0, -hz - 1.5], [2 * hx + 6, 3, 0, hz + 1.5], [3, 2 * hz, -hx - 1.5, 0], [3, 2 * hz, hx + 1.5, 0]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, d), wallMat);
    wall.position.set(x, 0.8, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
  }
  // zócalo claro contra la pared
  const baseMat = track(new THREE.MeshStandardMaterial({ color: 0xcfd8e8, roughness: 0.6 }));
  for (const [w, d, x, z] of [[2 * hx, 0.25, 0, -hz], [2 * hx, 0.25, 0, hz], [0.25, 2 * hz, -hx, 0], [0.25, 2 * hz, hx, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), baseMat);
    b.position.set(x, 0.15, z);
    scene.add(b);
  }

  // alfombra con las piezas
  const { x0, x1, z0, z1 } = CFG.rug;
  const rw = x1 - x0 + 1.6;
  const rh = z1 - z0 + 1.6;
  const rugTex = track(rugTexture(rw, rh));
  const rugBump = track(bumpTexture({ size: 256, scale: 40, octaves: 2, repeat: [rw / 6, rh / 6] }));
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), track(new THREE.MeshStandardMaterial({ map: rugTex, bumpMap: rugBump, bumpScale: 1.2, roughness: 0.98, transparent: true, alphaTest: 0.05 })));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
  rug.receiveShadow = true;
  scene.add(rug);

  // tablero: marco de madera + el dibujo en tenue con la cuadrícula de casillas (se reemplaza al empezar cada rompecabezas)
  const br = boardRect();
  const frameTex = track(noiseTexture({ size: 256, a: '#6e4421', b: '#a06a38', scale: 3, octaves: 3, seed: 5, repeat: [3, 3] }));
  const frameMat = track(new THREE.MeshStandardMaterial({ map: frameTex, bumpMap: track(bumpTexture({ size: 256, scale: 30, octaves: 2, seed: 9, repeat: [3, 3] })), bumpScale: 0.8, roughness: 0.4, envMapIntensity: 0.9 }));
  const frame = new THREE.Mesh(new THREE.BoxGeometry(br.w + 1.1, 0.34, br.h + 1.1), frameMat);
  frame.position.set(CFG.board.cx, 0.17, CFG.board.cz);
  frame.castShadow = true;
  frame.receiveShadow = true;
  scene.add(frame);
  // bisel interior oscuro: el tablero queda hundido en el marco
  const inset = new THREE.Mesh(new THREE.BoxGeometry(br.w + 0.4, 0.05, br.h + 0.4), track(new THREE.MeshStandardMaterial({ color: 0x3a2412, roughness: 0.8 })));
  inset.position.set(CFG.board.cx, 0.3, CFG.board.cz);
  scene.add(inset);
  // tornillos de bronce en las esquinas
  const screwG = track(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10));
  const screwM = track(new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.9, roughness: 0.3 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const sc = new THREE.Mesh(screwG, screwM);
    sc.position.set(CFG.board.cx + sx * (br.w / 2 + 0.38), 0.36, CFG.board.cz + sz * (br.h / 2 + 0.38));
    scene.add(sc);
  }
  const boardMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(br.w, br.h), boardMat);
  boardFace.rotation.x = -Math.PI / 2;
  boardFace.position.set(CFG.board.cx, 0.345, CFG.board.cz);
  boardFace.receiveShadow = true;
  scene.add(boardFace);

  // carteles pintados en el piso
  const mkLabel = (text, w, h, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), track(new THREE.MeshBasicMaterial({ map: track(labelTexture(text)), transparent: true, depthWrite: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.04, z);
    scene.add(m);
  };
  mkLabel('PIEZAS', 5.2, 1.3, (x0 + x1) / 2, z0 - 1.1);
  mkLabel('TABLERO', 5.6, 1.4, CFG.board.cx, CFG.board.cz - br.h / 2 - 1.9);

  // macetas en las esquinas
  const potMat = track(new THREE.MeshStandardMaterial({ color: 0xb5651d, roughness: 0.7 }));
  const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x3f9d52, roughness: 0.7 }));
  const potG = track(new THREE.CylinderGeometry(0.75, 0.55, 0.9, 16));
  const leafG = track(new THREE.SphereGeometry(0.55, 10, 8));
  for (const [x, z] of [[-CFG.room.hx - 0.2, -CFG.room.hz - 0.1], [CFG.room.hx + 0.2, -CFG.room.hz - 0.1], [-CFG.room.hx - 0.2, CFG.room.hz + 0.1], [CFG.room.hx + 0.2, CFG.room.hz + 0.1]]) {
    const pot = new THREE.Mesh(potG, potMat);
    pot.position.set(x, 0.45, z);
    pot.castShadow = true;
    scene.add(pot);
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(leafG, leafMat);
      const a = (i / 6) * Math.PI * 2;
      leaf.position.set(x + Math.cos(a) * 0.5, 1.15 + (i % 2) * 0.25, z + Math.sin(a) * 0.5);
      leaf.scale.set(1, 0.8, 1);
      leaf.castShadow = true;
      scene.add(leaf);
    }
    const mid = new THREE.Mesh(leafG, leafMat);
    mid.position.set(x, 1.5, z);
    mid.scale.set(1.2, 1, 1.2);
    mid.castShadow = true;
    scene.add(mid);
  }

  // flecos de la alfombra
  const fringeMat = track(new THREE.MeshStandardMaterial({ color: 0xf2d7a0, roughness: 0.95 }));
  const fringeG = track(new THREE.BoxGeometry(0.5, 0.03, 0.07));
  const fringe = new THREE.InstancedMesh(fringeG, fringeMat, 2 * Math.floor(rh / 0.24));
  {
    const m = new THREE.Matrix4();
    let n = 0;
    for (const sx of [-1, 1]) for (let z = -rh / 2 + 0.15; z < rh / 2 - 0.1; z += 0.24) {
      m.makeRotationY((Math.sin(z * 12) * 0.18) * sx).setPosition(rw / 2 * sx + (x0 + x1) / 2 + sx * 0.22, 0.03, (z0 + z1) / 2 + z);
      if (n < fringe.count) fringe.setMatrixAt(n++, m);
    }
    fringe.count = n;
  }
  fringe.receiveShadow = true;
  scene.add(fringe);
  disposables.push(fringe);

  // cama de doggy y juguetes (ambientación, fuera del camino)
  const bedMat = track(new THREE.MeshStandardMaterial({ color: 0x4f6fb0, roughness: 0.95, bumpMap: track(bumpTexture({ size: 128, scale: 30, seed: 4, repeat: [3, 1] })), bumpScale: 1.5 }));
  const bed = new THREE.Mesh(track(new THREE.TorusGeometry(1.05, 0.38, 12, 28)), bedMat);
  bed.rotation.x = Math.PI / 2;
  bed.position.set(2.2, 0.38, -7.3);
  bed.castShadow = true;
  bed.receiveShadow = true;
  scene.add(bed);
  const cushion = new THREE.Mesh(track(new THREE.CylinderGeometry(1.05, 1.05, 0.2, 28)), track(new THREE.MeshStandardMaterial({ color: 0xe9d9b8, roughness: 1 })));
  cushion.position.set(2.2, 0.16, -7.3);
  cushion.receiveShadow = true;
  scene.add(cushion);
  const ball = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 18, 14)), track(new THREE.MeshStandardMaterial({ color: 0xe4572e, roughness: 0.35, envMapIntensity: 1 })));
  ball.position.set(5.2, 0.42, 7.2);
  ball.castShadow = true;
  scene.add(ball);
  const boneM = track(new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.5 }));
  const bone = new THREE.Group();
  const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.13, 1.0, 10)), boneM);
  shaft.rotation.z = Math.PI / 2;
  bone.add(shaft);
  const knobG = track(new THREE.SphereGeometry(0.2, 10, 8));
  for (const kx of [-0.5, 0.5]) for (const kz of [-0.11, 0.11]) { const k = new THREE.Mesh(knobG, boneM); k.position.set(kx, 0, kz); bone.add(k); }
  bone.position.set(1.0, 0.2, 7.3);
  bone.rotation.y = 0.5;
  bone.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(bone);
  // bloques de colores
  const blkG = track(new THREE.BoxGeometry(0.6, 0.6, 0.6));
  [[0x4dd0ff, -0.8, -7.6, 0.3], [0xffd23f, -0.1, 7.9, 0.9], [0x7bd88f, -0.4, 7.0, 1.4]].forEach(([c, x, z, r]) => {
    const b = new THREE.Mesh(blkG, track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })));
    b.position.set(x + 6, 0.3, z);
    b.rotation.y = r;
    b.castShadow = true;
    scene.add(b);
  });

  // luz de ventana sobre el piso (cuatro vidrios y travesaños) + motas de polvo flotando
  const winTex = track(canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = 'rgba(255, 240, 200, .5)';
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(x * w / 2 + 8, y * h / 2 + 8, w / 2 - 16, h / 2 - 16);
  }));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), track(new THREE.MeshBasicMaterial({ map: winTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.07 })));
  win.rotation.x = -Math.PI / 2;
  win.rotation.z = 0.35;
  win.position.set(-6.5, 0.05, 2.2);
  scene.add(win);

  const DUST = 70;
  const dustGeo = track(new THREE.BufferGeometry());
  const dustPos = new Float32Array(DUST * 3);
  const dustSeed = [];
  for (let i = 0; i < DUST; i++) {
    dustSeed.push([Math.random() * 6.28, 0.3 + Math.random() * 0.7, Math.random() * 6.28]);
    dustPos.set([(Math.random() - 0.5) * 2 * CFG.room.hx, 1 + Math.random() * 5, (Math.random() - 0.5) * 2 * CFG.room.hz], i * 3);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, track(new THREE.PointsMaterial({ color: 0xfff1da, size: 0.16, transparent: true, opacity: 0.35, depthWrite: false, sizeAttenuation: true })));
  dust.frustumCulled = false;
  scene.add(dust);

  // brillo dorado alrededor del tablero cuando se completa
  const glowMat = track(new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(br.w + 3.2, br.h + 3.2), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(CFG.board.cx, 0.06, CFG.board.cz);
  scene.add(glow);
  let glowT = -1;

  return {
    update(dt, t) {
      for (let i = 0; i < DUST; i++) {
        const [a, sp, ph] = dustSeed[i];
        dustPos[i * 3] += Math.cos(a + t * 0.2) * dt * 0.25 * sp;
        dustPos[i * 3 + 1] += Math.sin(t * 0.5 + ph) * dt * 0.15;
        dustPos[i * 3 + 2] += Math.sin(a + t * 0.17) * dt * 0.25 * sp;
        if (Math.abs(dustPos[i * 3]) > CFG.room.hx) dustPos[i * 3] *= -0.98;
        if (Math.abs(dustPos[i * 3 + 2]) > CFG.room.hz) dustPos[i * 3 + 2] *= -0.98;
      }
      dustGeo.attributes.position.needsUpdate = true;
      if (glowT >= 0) { glowT += dt; glowMat.opacity = Math.max(0, 0.22 * Math.sin(glowT * 4) * Math.exp(-glowT * 0.5)) + 0.04 * Math.exp(-glowT * 0.5); }
    },
    celebrate() { glowT = 0; },
    // tablero liso con la cuadrícula de casillas (el dibujo no se ve hasta completar)
    setBoardPicture(canvas, cols, rows) {
      const c = document.createElement('canvas');
      c.width = canvas.width;
      c.height = canvas.height;
      const g = c.getContext('2d');
      // sin el dibujo de fondo: el tablero es liso y solo marca las casillas
      g.fillStyle = '#efe7d6';
      g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = 'rgba(60, 45, 30, .55)';
      g.lineWidth = 3;
      for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo((i * c.width) / cols, 0); g.lineTo((i * c.width) / cols, c.height); g.stroke(); }
      for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, (j * c.height) / rows); g.lineTo(c.width, (j * c.height) / rows); g.stroke(); }
      boardMat.map?.dispose();
      boardMat.map = new THREE.CanvasTexture(c);
      boardMat.map.colorSpace = THREE.SRGBColorSpace;
      boardMat.map.anisotropy = 4;
      boardMat.needsUpdate = true;
    },
    // al completar: el tablero se ve a todo color
    showFullPicture(canvas) {
      boardMat.map?.dispose();
      boardMat.map = new THREE.CanvasTexture(canvas);
      boardMat.map.colorSpace = THREE.SRGBColorSpace;
      boardMat.needsUpdate = true;
    },
    sun,
    dispose() {
      boardMat.map?.dispose();
      disposables.forEach((d) => d.dispose?.());
      scene.traverse((o) => o.geometry?.dispose?.());
      scene.environment?.dispose();
      scene.environment = null;
    },
  };
}
