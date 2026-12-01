import * as THREE from 'three';

// Medusa: campana translúcida que pulsa y tentáculos que ondulan.
let parts = null;
function getParts() {
  if (!parts) {
    parts = {
      bellG: new THREE.SphereGeometry(0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      bell: new THREE.MeshLambertMaterial({ color: 0xff7ad9, emissive: 0x7a1f66, transparent: true, opacity: 0.88 }),
      dotG: new THREE.SphereGeometry(0.12, 8, 8),
      dot: new THREE.MeshBasicMaterial({ color: 0xffd1f4 }),
      tentG: new THREE.CylinderGeometry(0.05, 0.02, 1.4, 6),
      tent: new THREE.MeshLambertMaterial({ color: 0xff9be3, emissive: 0x7a1f66, transparent: true, opacity: 0.8 }),
    };
  }
  return parts;
}

export function createJelly() {
  const p = getParts();
  const root = new THREE.Group();
  const bell = new THREE.Mesh(p.bellG, p.bell);
  root.add(bell);
  for (const [x, z] of [[-0.35, 0.2], [0.3, -0.25], [0.05, 0.45]]) {
    const d = new THREE.Mesh(p.dotG, p.dot);
    d.position.set(x, 0.55, z);
    bell.add(d);
  }
  const tents = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    g.position.set((i - 2) * 0.28, 0, ((i % 2) - 0.5) * 0.3);
    const t = new THREE.Mesh(p.tentG, p.tent);
    t.position.y = -0.7;
    g.add(t);
    root.add(g);
    tents.push(g);
  }
  const phase = Math.random() * 6;
  return {
    root,
    update(t) {
      const pulse = Math.sin(t * 5 + phase);
      bell.scale.set(1 + pulse * 0.08, 1 - pulse * 0.1, 1 + pulse * 0.08);
      tents.forEach((g, i) => {
        g.rotation.z = Math.sin(t * 4 + phase + i) * 0.22;
        g.scale.y = 1 - pulse * 0.08;
      });
    },
  };
}
