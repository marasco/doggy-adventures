import * as THREE from 'three';

// Tiburón hecho con primitivas. Mira hacia +x en su propio espacio; game.js lo da vuelta (nada hacia -x).
let parts = null;
function getParts() {
  if (!parts) {
    const m = (color) => new THREE.MeshLambertMaterial({ color });
    parts = {
      skin: m(0x6f8fa8),
      fin: m(0x56768e),
      belly: m(0xeef5f8),
      black: m(0x111111),
      white: m(0xffffff),
      mouth: m(0x7a1f2b),
      body: new THREE.CapsuleGeometry(0.62, 2.3, 6, 16),
      bellyG: new THREE.CapsuleGeometry(0.5, 2.1, 4, 12),
      dorsal: new THREE.ConeGeometry(0.42, 1.0, 3),
      tail: new THREE.ConeGeometry(0.4, 1.1, 3),
      side: new THREE.ConeGeometry(0.28, 0.8, 3),
      tooth: new THREE.ConeGeometry(0.07, 0.2, 4),
      eye: new THREE.SphereGeometry(0.09, 8, 8),
      mouthG: new THREE.BoxGeometry(0.6, 0.06, 0.6),
      jawG: new THREE.BoxGeometry(0.75, 0.12, 0.55),
      bulgeG: new THREE.SphereGeometry(0.42, 12, 10),
      dog: new THREE.MeshLambertMaterial({ color: 0x9a4f22 }),
    };
  }
  return parts;
}

export function createShark() {
  const p = getParts();
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  const add = (geo, mat, x, y, z, parent = model) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const body = add(p.body, p.skin, 0, 0, 0);
  body.rotation.z = Math.PI / 2;
  body.scale.set(1, 1, 0.85);
  const belly = add(p.bellyG, p.belly, 0, -0.16, 0);
  belly.rotation.z = Math.PI / 2;
  belly.scale.set(1, 1, 0.8);
  const dorsal = add(p.dorsal, p.fin, -0.1, 0.8, 0);
  dorsal.rotation.z = 0.28;
  dorsal.scale.z = 0.22;
  for (const s of [-1, 1]) {
    const f = add(p.side, p.fin, 0.35, -0.45, s * 0.5);
    f.rotation.set(s * 0.5, 0, -2.4);
    f.scale.z = 0.25;
    add(p.eye, p.black, 1.35, 0.2, s * 0.43);
    for (let i = 0; i < 5; i++) {
      const t = add(p.tooth, p.white, 1.25 + i * 0.1, -0.3, s * (0.12 + i * 0.07));
      t.rotation.z = Math.PI;
    }
  }
  add(p.mouthG, p.mouth, 1.45, -0.3, 0);

  // mandíbula de abajo con pivote atrás: se abre para comerse a doggy
  const jaw = new THREE.Group();
  jaw.position.set(0.85, -0.32, 0);
  model.add(jaw);
  add(p.jawG, p.belly, 0.4, -0.04, 0, jaw);
  for (let i = 0; i < 5; i++) add(p.tooth, p.white, 0.2 + i * 0.12, 0.08, i % 2 ? 0.14 : -0.14, jaw);

  // bulto con forma de perro adentro de la panza (aparece después de comérselo)
  const bulge = add(p.bulgeG, p.dog, 0.5, -0.5, 0);
  bulge.scale.set(1.5, 0.9, 1);
  bulge.visible = false;

  // cola con pivote en la unión para poder menearla
  const tail = new THREE.Group();
  tail.position.set(-1.7, 0, 0);
  model.add(tail);
  const up = add(p.tail, p.fin, -0.35, 0.35, 0, tail);
  up.rotation.z = 2.6;
  up.scale.z = 0.22;
  const down = add(p.tail, p.fin, -0.3, -0.3, 0, tail);
  down.rotation.z = 3.6;
  down.scale.z = 0.22;

  const phase = Math.random() * 6;
  return {
    root,
    // open: 0 = cerrada, 1 = abierta del todo
    setOpen(open) {
      jaw.rotation.z = -open * 0.75;
    },
    setBulge(on) {
      bulge.visible = on;
    },
    update(t) {
      tail.rotation.y = Math.sin(t * 7 + phase) * 0.45;
      model.rotation.y = Math.sin(t * 3.5 + phase) * 0.06;
      model.position.y = Math.sin(t * 2 + phase) * 0.1;
    },
  };
}
