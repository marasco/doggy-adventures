import * as THREE from 'three';
import { CFG } from './puzzle.js';
import { bumpTexture } from '../../shared/quality.js';

// Piezas de rompecabezas con lengüetas, apoyadas en el piso (vista desde arriba: la cara con el dibujo mira hacia +y).

const THICK = 0.22;

// Puntos de un borde desde P0 hasta P1 (sin incluir P1). `o` = normal hacia afuera, `tab` = 1 lengüeta afuera, -1 hacia adentro, 0 recto.
function edgePoints(P0, P1, o, tab, s) {
  const pts = [P0.clone()];
  if (!tab) return pts;
  const d = P1.clone().sub(P0);
  const at = (t, n) => P0.clone().addScaledVector(d, t).addScaledVector(o, n * s * tab);
  const w = 0.075; // medio ancho del cuello
  const c = [0.5, 0.135]; // centro de la cabeza (t, n)
  const r = 0.095;
  const neckY = c[1] - Math.sqrt(r * r - w * w);
  pts.push(at(0.5 - w, 0), at(0.5 - w, neckY * 0.55), at(0.5 - w, neckY));
  const a0 = Math.atan2(neckY - c[1], -w); // ángulo donde empieza la cabeza
  const a1 = Math.atan2(neckY - c[1], w);
  // de a0 (≈ 218°) bajando hasta a1 (≈ -38°) pasando por arriba (90°)
  const start = a0 < 0 ? a0 + Math.PI * 2 : a0;
  const end = a1;
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const a = start + (end - start) * (i / N);
    pts.push(at(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r));
  }
  pts.push(at(0.5 + w, neckY * 0.55), at(0.5 + w, 0));
  return pts;
}

export function jigsawShape(edges, s = CFG.size) {
  const h = s / 2;
  const V = (x, y) => new THREE.Vector2(x, y);
  const pts = [
    ...edgePoints(V(-h, h), V(h, h), V(0, 1), edges.top, s),
    ...edgePoints(V(h, h), V(h, -h), V(1, 0), edges.right, s),
    ...edgePoints(V(h, -h), V(-h, -h), V(0, -1), edges.bottom, s),
    ...edgePoints(V(-h, -h), V(-h, h), V(-1, 0), edges.left, s),
  ];
  return new THREE.Shape(pts);
}

// Geometría de una pieza: plana en XZ, con el dibujo mapeado según su lugar en el rompecabezas completo.
export function pieceGeometry(piece, cols, rows, s = CFG.size) {
  const geo = new THREE.ExtrudeGeometry(jigsawShape(piece.edges, s), {
    depth: THICK,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2); // (x, y, z) → (x, z, -y): la parte de arriba de la pieza queda hacia -z (arriba en la pantalla)
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const cx = (piece.col + 0.5) * s;
  const cy = (piece.row + 0.5) * s;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, (cx + x) / (cols * s), 1 - (cy + z) / (rows * s));
  }
  uv.needsUpdate = true;
  return geo;
}

export function createPieceMeshes(puzzle, pictureTexture) {
  // cartón impreso con un barniz suave y grano fino; el canto muestra el cartón
  const grain = bumpTexture({ size: 128, scale: 48, octaves: 2, seed: 11, repeat: [4, 3] });
  const cap = new THREE.MeshPhysicalMaterial({ map: pictureTexture, bumpMap: grain, bumpScale: 0.35, roughness: 0.5, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const edgeGrain = bumpTexture({ size: 64, scale: 20, seed: 13, repeat: [2, 2] });
  const side = new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.9, bumpMap: edgeGrain, bumpScale: 1 });
  const meshes = puzzle.pieces.map((p) => {
    const mesh = new THREE.Mesh(pieceGeometry(p, puzzle.cols, puzzle.rows, puzzle.size), [cap, side]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.piece = p;
    return mesh;
  });
  return {
    meshes,
    thick: THICK,
    dispose() {
      meshes.forEach((m) => m.geometry.dispose());
      cap.dispose();
      grain.dispose();
      edgeGrain.dispose();
      side.dispose();
    },
  };
}
