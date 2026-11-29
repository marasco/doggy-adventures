import * as THREE from 'three';

// Gato hecho con primitivas. Por defecto mira hacia -x (viene hacia el perro); con `chaser` mira a +x
// y es el gato gordo que persigue al perro desde atrás. Origen = patas sobre la soga.
const COLORS = [0x3a3a44, 0xe58a3c, 0xb8b8c2, 0xf1ead8, 0x8a6b4a]; // negro, naranja, gris, crema, marrón

const geo = {
  body: new THREE.CapsuleGeometry(0.19, 0.5, 4, 10),
  head: new THREE.SphereGeometry(0.21, 12, 10),
  ear: new THREE.ConeGeometry(0.085, 0.2, 4),
  eye: new THREE.SphereGeometry(0.035, 6, 6),
  tail: new THREE.CylinderGeometry(0.035, 0.05, 0.6, 6),
  leg: new THREE.CylinderGeometry(0.05, 0.042, 0.32, 6),
  nose: new THREE.SphereGeometry(0.03, 6, 6),
};
const matCache = new Map();
const mat = (color) => {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
};

export function createCat(colorIndex = 0, { fat = false } = {}) {
  const fur = mat(COLORS[colorIndex % COLORS.length]);
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = fat ? 0 : Math.PI; // construido mirando a +x; los gatos comunes se dan vuelta para mirar a -x
  model.scale.setScalar(fat ? 2.1 : 1.2);
  root.add(model);

  const put = (g, parent, material, x, y, z) => {
    const m = new THREE.Mesh(g, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const body = put(geo.body, model, fur, 0, 0.5, 0);
  body.rotation.z = Math.PI / 2;
  if (fat) body.scale.set(1.7, 1, 1.7); // panzón
  const head = new THREE.Group();
  head.position.set(0.52, 0.7, 0);
  model.add(head);
  put(geo.head, head, fur, 0, 0, 0);
  for (const z of [-0.12, 0.12]) {
    const ear = put(geo.ear, head, fur, -0.02, 0.2, z);
    ear.rotation.x = z > 0 ? 0.2 : -0.2;
    put(geo.eye, head, mat(0x7bd35a), 0.17, 0.04, z * 0.75);
  }
  put(geo.nose, head, mat(0xff9fb5), 0.21, -0.03, 0);
  if (fat) {
    // cascabel en el cuello
    put(geo.eye, head, mat(0xffd23f), -0.05, -0.2, 0).scale.setScalar(2.2);
    // barriga clara
    const belly = put(geo.head, model, mat(0xf6e2c4), 0, 0.42, 0.14);
    belly.scale.set(1.7, 1.15, 1.0);
  }

  const tail = new THREE.Group();
  tail.position.set(-0.5, 0.55, 0);
  tail.rotation.z = 1.15;
  model.add(tail);
  put(geo.tail, tail, fur, 0, 0.3, 0);

  const legs = [];
  for (const [x, z] of [[0.3, 0.1], [0.3, -0.1], [-0.3, 0.1], [-0.3, -0.1]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.34, z);
    model.add(hip);
    put(geo.leg, hip, fur, 0, -0.16, 0);
    legs.push(hip);
  }

  let phase = Math.random() * 6;
  return {
    root,
    update(dt, time, speed) {
      phase += dt * speed * 3.2;
      legs[0].rotation.z = legs[3].rotation.z = Math.sin(phase) * 0.7;
      legs[1].rotation.z = legs[2].rotation.z = -Math.sin(phase) * 0.7;
      body.position.y = 0.5 + Math.abs(Math.sin(phase)) * 0.02;
      tail.rotation.z = 1.15 + Math.sin(time * 5 + phase) * 0.25;
    },
  };
}
