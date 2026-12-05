import * as THREE from 'three';
import { CFG, boardRect } from './puzzle.js';
import { setupRenderer, addEnvironment, createSun, canvasTexture } from '../../shared/quality.js';

// El cuarto visto desde arriba: piso cuadriculado con líneas claras, alfombra para las piezas, tablero y adornos.
export const FLOOR_CELL = 2; // lado de cada cuadro del piso

function floorTexture() {
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#34465f';
      g.fillRect(0, 0, w, h);
      // un poco de variación en cada baldosa
      g.fillStyle = 'rgba(255,255,255,.035)';
      g.fillRect(0, 0, w / 2, h / 2);
      g.fillRect(w / 2, h / 2, w / 2, h / 2);
      // líneas claras que marcan la cuadrícula
      g.strokeStyle = 'rgba(206, 222, 246, .85)';
      g.lineWidth = 4;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.strokeStyle = 'rgba(206, 222, 246, .12)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2);
      g.stroke();
    },
    { repeat: [60 / FLOOR_CELL, 40 / FLOOR_CELL], anisotropy: 8 },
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.75 })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // paredes bajas alrededor (vistas desde arriba, un marco oscuro)
  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0x1f2a3d, roughness: 0.9 }));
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
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), track(new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95, transparent: true, alphaTest: 0.05 })));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
  rug.receiveShadow = true;
  scene.add(rug);

  // tablero: marco de madera + el dibujo en tenue con la cuadrícula de casillas (se reemplaza al empezar cada rompecabezas)
  const br = boardRect();
  const frameMat = track(new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.55 }));
  const frame = new THREE.Mesh(new THREE.BoxGeometry(br.w + 1.1, 0.34, br.h + 1.1), frameMat);
  frame.position.set(CFG.board.cx, 0.17, CFG.board.cz);
  frame.castShadow = true;
  frame.receiveShadow = true;
  scene.add(frame);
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

  return {
    // pone el dibujo (canvas) como fondo guía del tablero: apagado, con la cuadrícula de casillas
    setBoardPicture(canvas, cols, rows) {
      const c = document.createElement('canvas');
      c.width = canvas.width;
      c.height = canvas.height;
      const g = c.getContext('2d');
      g.drawImage(canvas, 0, 0);
      g.fillStyle = 'rgba(245, 240, 228, .66)';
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
