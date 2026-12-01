import * as THREE from 'three';

// Obstáculos del mar que no son tiburones, hechos con primitivas (compartiendo geometrías y materiales).
// Todos mantienen el origen en su centro. createHazard(kind) → { root, update(t) }.
let P = null;
function parts() {
  if (!P) {
    const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
    P = {
      // medusa
      bellG: new THREE.SphereGeometry(0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      bell: lam(0xff7ad9, { emissive: 0x7a1f66, transparent: true, opacity: 0.88 }),
      dotG: new THREE.SphereGeometry(0.12, 8, 8),
      dot: new THREE.MeshBasicMaterial({ color: 0xffd1f4 }),
      tentG: new THREE.CylinderGeometry(0.05, 0.02, 1.4, 6),
      tent: lam(0xff9be3, { emissive: 0x7a1f66, transparent: true, opacity: 0.8 }),
      // mina
      mineG: new THREE.SphereGeometry(0.62, 16, 12),
      mine: lam(0x2b2f38),
      spikeG: new THREE.ConeGeometry(0.13, 0.42, 8),
      spike: lam(0x4a505c),
      lightG: new THREE.SphereGeometry(0.14, 8, 8),
      lightOn: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
      lightOff: new THREE.MeshBasicMaterial({ color: 0x661111 }),
      // ancla
      iron: lam(0x39424e),
      chain: lam(0x5a6470),
      shankG: new THREE.CylinderGeometry(0.11, 0.11, 2.2, 8),
      stockG: new THREE.CylinderGeometry(0.09, 0.09, 1.1, 8),
      crownG: new THREE.TorusGeometry(0.8, 0.12, 8, 16, Math.PI),
      flukeG: new THREE.ConeGeometry(0.2, 0.5, 4),
      ringG: new THREE.TorusGeometry(0.2, 0.05, 6, 12),
      chainG: new THREE.CylinderGeometry(0.04, 0.04, 22, 5),
      // pez espada
      sword: lam(0x3d6fb5),
      belly: lam(0xe8f0fa),
      blade: lam(0xc9d6e4),
      black: lam(0x111111),
      bodyG: new THREE.CapsuleGeometry(0.34, 1.7, 6, 12),
      bellyG: new THREE.CapsuleGeometry(0.26, 1.5, 4, 10),
      bladeG: new THREE.ConeGeometry(0.1, 2.4, 6),
      finG: new THREE.ConeGeometry(0.3, 0.9, 3),
      eyeG: new THREE.SphereGeometry(0.07, 8, 8),
    };
  }
  return P;
}

function jelly() {
  const p = parts();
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

// mina: bola oscura con púas y una luz roja que parpadea
function mine() {
  const p = parts();
  const root = new THREE.Group();
  root.add(new THREE.Mesh(p.mineG, p.mine));
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) dirs.push([sx, sy, sz]);
  for (const d of dirs) {
    const v = new THREE.Vector3(...d).normalize();
    const spike = new THREE.Mesh(p.spikeG, p.spike);
    spike.position.copy(v).multiplyScalar(0.7);
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    root.add(spike);
  }
  const light = new THREE.Mesh(p.lightG, p.lightOn);
  light.position.set(0, 0.62, 0.2);
  root.add(light);
  const phase = Math.random() * 6;
  return {
    root,
    update(t) {
      light.material = Math.sin(t * 6 + phase) > 0 ? p.lightOn : p.lightOff;
      root.rotation.z = Math.sin(t * 1.5 + phase) * 0.2;
      root.position.y = 0; // game.js le suma el vaivén
    },
  };
}

// ancla colgando de una cadena que llega hasta la superficie
function anchor() {
  const p = parts();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const add = (geo, mat, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  add(p.shankG, p.iron, 0, 0, 0);
  const stock = add(p.stockG, p.iron, 0, 0.8, 0);
  stock.rotation.z = Math.PI / 2;
  const ring = add(p.ringG, p.iron, 0, 1.25, 0);
  ring.rotation.y = Math.PI / 2;
  const crown = add(p.crownG, p.iron, 0, -0.95, 0);
  crown.rotation.z = Math.PI; // la curva abre hacia arriba
  for (const s of [-1, 1]) {
    const fluke = add(p.flukeG, p.iron, s * 0.8, -0.95, 0);
    fluke.rotation.z = -s * 0.9;
  }
  // cadena hasta la superficie (no se mueve con el balanceo)
  add(p.chainG, p.chain, 0, 12.4, 0, root);
  return {
    root,
    update(t) {
      body.rotation.z = Math.sin(t * 2.2) * 0.12; // se balancea
    },
  };
}

// pez espada: cuerpo azul, panza clara, espada larga adelante (mira hacia +x; game.js lo da vuelta)
function sword() {
  const p = parts();
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const add = (geo, mat, x, y, z, parent = model) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  add(p.bodyG, p.sword, 0, 0, 0).rotation.z = Math.PI / 2;
  const belly = add(p.bellyG, p.belly, 0, -0.1, 0);
  belly.rotation.z = Math.PI / 2;
  belly.scale.z = 0.85;
  const blade = add(p.bladeG, p.blade, 2.1, 0, 0);
  blade.rotation.z = -Math.PI / 2;
  const dorsal = add(p.finG, p.sword, -0.1, 0.5, 0);
  dorsal.rotation.z = 0.35;
  dorsal.scale.z = 0.2;
  for (const s of [-1, 1]) add(p.eyeG, p.black, 0.75, 0.12, s * 0.28);
  const tail = new THREE.Group();
  tail.position.set(-1.15, 0, 0);
  model.add(tail);
  const tf = add(p.finG, p.sword, -0.3, 0, 0, tail);
  tf.rotation.z = Math.PI / 2;
  tf.scale.set(1, 1.2, 0.2);
  const phase = Math.random() * 6;
  return {
    root,
    update(t) {
      tail.rotation.y = Math.sin(t * 14 + phase) * 0.5;
    },
  };
}

const BUILDERS = { jelly, mine, anchor, sword };
export const createHazard = (kind) => BUILDERS[kind]();
