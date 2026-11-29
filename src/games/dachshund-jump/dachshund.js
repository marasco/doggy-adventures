import * as THREE from 'three';

const FUR = 0x9a4f22;
const FUR_DARK = 0x5c2c12;

// Perro salchicha hecho con primitivas. Origen = centro del cuerpo a nivel de patas,
// mira hacia +x. `root` se orienta con la pendiente; `model` se da vuelta al cambiar de sentido.
// Los disfraces (ver setCostume) tiñen el pelaje y agregan piezas; ids en src/shared/costumes.js.
export function createDachshund(costume = 'classic') {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);

  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const fur = mat(FUR);
  const furDark = mat(FUR_DARK);
  const black = mat(0x111111);
  const collarMat = mat(0xff0068);

  const add = (parent, geo, material, x, y, z) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // torso largo
  const torso = add(model, new THREE.CapsuleGeometry(0.27, 1.05, 6, 16), fur, 0, 0.64, 0);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(1, 1, 0.9);

  // cabeza, hocico, nariz, ojos
  const head = new THREE.Group();
  head.position.set(0.98, 0.98, 0);
  model.add(head);
  add(head, new THREE.SphereGeometry(0.27, 16, 12), fur, 0, 0, 0).scale.set(1, 0.95, 0.9);
  const snout = add(head, new THREE.CapsuleGeometry(0.1, 0.32, 4, 10), fur, 0.32, -0.1, 0);
  snout.rotation.z = Math.PI / 2 - 0.12;
  add(head, new THREE.SphereGeometry(0.075, 10, 8), black, 0.56, -0.05, 0);
  for (const z of [-0.2, 0.2]) add(head, new THREE.SphereGeometry(0.05, 8, 8), black, 0.14, 0.08, z);

  // orejas largas que cuelgan (pivote arriba para poder aletear)
  const ears = [];
  for (const z of [-0.25, 0.25]) {
    const pivot = new THREE.Group();
    pivot.position.set(-0.04, 0.16, z);
    head.add(pivot);
    add(pivot, new THREE.SphereGeometry(0.2, 10, 8), furDark, 0, -0.2, 0).scale.set(0.55, 1.2, 0.3);
    ears.push(pivot);
  }

  // collar
  const collar = add(model, new THREE.TorusGeometry(0.27, 0.045, 8, 20), collarMat, 0.72, 0.8, 0);
  collar.rotation.y = Math.PI / 2;

  // cola
  const tail = new THREE.Group();
  tail.position.set(-0.92, 0.72, 0);
  tail.rotation.z = 1.0;
  model.add(tail);
  add(tail, new THREE.CylinderGeometry(0.035, 0.07, 0.55, 8), fur, 0, 0.27, 0);

  // patas: pivote en la cadera. Rotación z positiva = hacia adelante (+x).
  const legs = {};
  const hips = { fl: [0.58, 0.14], fr: [0.58, -0.14], bl: [-0.58, 0.14], br: [-0.58, -0.14] };
  for (const [key, [x, z]] of Object.entries(hips)) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.42, z);
    model.add(hip);
    add(hip, new THREE.CylinderGeometry(0.075, 0.06, 0.4, 8), fur, 0, -0.2, 0);
    add(hip, new THREE.SphereGeometry(0.095, 8, 8), furDark, 0.03, -0.39, 0).scale.set(1.3, 0.7, 1);
    legs[key] = hip;
  }

  // ---------- disfraces ----------
  const extras = []; // piezas del disfraz actual, para sacarlas al cambiar
  const ex = (parent, geo, material, x, y, z) => {
    const m = add(parent, geo, material, x, y, z);
    extras.push(m);
    return m;
  };
  const exGroup = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    extras.push(g);
    return g;
  };

  const costumes = {
    classic() {},

    // pancho: el perro adentro de un pan de hot dog con mostaza en zigzag
    pancho() {
      const bun = ex(model, new THREE.CapsuleGeometry(0.36, 1.1, 6, 16), mat(0xe3a857), 0, 0.66, 0);
      bun.rotation.z = Math.PI / 2;
      bun.scale.set(1, 1, 1.12);
      const mustard = mat(0xf5d000);
      for (let i = 0; i < 8; i++) {
        const z = ex(model, new THREE.BoxGeometry(0.2, 0.05, 0.07), mustard, -0.75 + i * 0.21, 1.03, 0);
        z.position.z = i % 2 ? 0.06 : -0.06;
        z.rotation.y = i % 2 ? 0.55 : -0.55;
      }
    },

    // unicornio: pelaje rosado, cuerno dorado, crines y cola de arcoíris
    unicornio() {
      fur.color.set(0xf6ecf4);
      furDark.color.set(0xf0a6d0);
      const horn = ex(head, new THREE.ConeGeometry(0.075, 0.42, 10), mat(0xffd54a), 0.1, 0.46, 0);
      horn.rotation.z = -0.25;
      const rainbow = [0xff4d6d, 0xffa94d, 0xffe14d, 0x6fd96f, 0x4db5ff, 0xb06bff];
      rainbow.forEach((c, i) => {
        const s = ex(model, new THREE.SphereGeometry(0.11, 10, 8), mat(c), 0.8 - i * 0.28, i === 0 ? 1.2 : 0.98, 0);
        s.scale.set(1, 1, 0.8);
      });
      rainbow.slice(0, 4).forEach((c, i) => ex(tail, new THREE.SphereGeometry(0.09, 8, 8), mat(c), 0, 0.12 + i * 0.14, 0));
    },

    // gato: pelaje naranja a rayas, orejas puntiagudas, bigotes, cola gruesa
    gato() {
      fur.color.set(0xe58a3c);
      furDark.color.set(0x9a5320);
      ears.forEach((e) => (e.visible = false));
      for (const s of [-1, 1]) {
        const ear = ex(head, new THREE.ConeGeometry(0.12, 0.3, 4), fur, 0, 0.3, s * 0.15);
        ear.rotation.x = s * 0.25;
        const inner = ex(head, new THREE.ConeGeometry(0.06, 0.18, 4), mat(0xff9fb5), 0.04, 0.28, s * 0.15);
        inner.rotation.x = s * 0.25;
        for (const k of [-1, 0, 1]) {
          const w = exGroup(head, 0.42, -0.06 + k * 0.045, s * 0.12);
          w.rotation.y = s * k * 0.3;
          const hair = add(w, new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4), mat(0xffffff), 0, 0, s * 0.21);
          hair.rotation.x = Math.PI / 2;
        }
      }
      for (const x of [-0.3, 0.05, 0.4]) {
        const stripe = ex(model, new THREE.TorusGeometry(0.272, 0.03, 6, 20), furDark, x, 0.64, 0);
        stripe.rotation.y = Math.PI / 2;
        stripe.scale.set(0.9, 1, 1);
      }
      tail.scale.set(1.5, 1.5, 1.5);
    },

    // conejo: pelaje blanco, orejas largas, colita de algodón y dientes
    conejo() {
      fur.color.set(0xf6f6f6);
      furDark.color.set(0xd8c0c8);
      ears.forEach((e) => (e.visible = false));
      for (const s of [-1, 1]) {
        const g = exGroup(head, -0.02, 0.2, s * 0.12);
        g.rotation.z = 0.25;
        g.rotation.x = s * 0.2;
        add(g, new THREE.CapsuleGeometry(0.08, 0.55, 4, 10), mat(0xf6f6f6), 0, 0.38, 0).scale.set(1, 1, 0.6);
        add(g, new THREE.CapsuleGeometry(0.05, 0.42, 4, 10), mat(0xffb3c6), 0, 0.38, s * 0.03).scale.set(1, 1, 0.5);
      }
      ex(tail, new THREE.SphereGeometry(0.17, 12, 10), mat(0xffffff), 0, 0.58, 0);
      ex(head, new THREE.BoxGeometry(0.05, 0.1, 0.07), mat(0xffffff), 0.5, -0.19, 0);
    },

    // tiburón: piel gris azulada, panza blanca, aleta dorsal, aleta de cola y dientes
    tiburon() {
      fur.color.set(0x6f8fa8);
      furDark.color.set(0x4b6377);
      ears.forEach((e) => (e.visible = false));
      const fin = mat(0x56768e);
      const belly = ex(model, new THREE.CapsuleGeometry(0.2, 0.95, 4, 12), mat(0xf2f6f8), 0, 0.52, 0);
      belly.rotation.z = Math.PI / 2;
      belly.scale.set(1, 1, 0.95);
      const dorsal = ex(model, new THREE.ConeGeometry(0.22, 0.6, 3), fin, 0.05, 1.2, 0);
      dorsal.rotation.z = 0.3;
      dorsal.scale.z = 0.25;
      const caudal = ex(tail, new THREE.ConeGeometry(0.16, 0.45, 3), fin, 0, 0.6, 0);
      caudal.scale.z = 0.25;
      const teeth = mat(0xffffff);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const t = ex(head, new THREE.ConeGeometry(0.03, 0.09, 4), teeth, 0.25 + i * 0.1, -0.2, s * 0.07);
          t.rotation.z = Math.PI;
        }
      }
    },
  };

  function setCostume(id) {
    for (const o of extras) o.parent?.remove(o);
    extras.length = 0;
    fur.color.set(FUR);
    furDark.color.set(FUR_DARK);
    ears.forEach((e) => (e.visible = true));
    tail.scale.set(1, 1, 1);
    (costumes[id] || costumes.classic)();
  }
  setCostume(costume);

  let phase = 0;
  let turn = 0; // 0 mira a +x, π a -x

  return {
    root,
    setCostume,
    // state: { dir, speed, grounded, vy, time }
    update(dt, { dir, speed, grounded, vy, time }) {
      turn += ((dir > 0 ? 0 : Math.PI) - turn) * Math.min(1, dt * 16);
      model.rotation.y = turn;

      const running = grounded && speed > 0.1;
      if (running) phase += dt * 15;

      if (grounded) {
        const swing = running ? Math.sin(phase) * 0.9 : 0;
        legs.fl.rotation.z = swing;
        legs.br.rotation.z = swing;
        legs.fr.rotation.z = -swing;
        legs.bl.rotation.z = -swing;
        torso.position.y = 0.64 + (running ? Math.abs(Math.sin(phase)) * 0.05 : 0);
        ears.forEach((e) => (e.rotation.z = running ? -0.3 : 0));
      } else {
        // estirado en el aire: delanteras adelante, traseras atrás
        legs.fl.rotation.z = legs.fr.rotation.z = 1.0;
        legs.bl.rotation.z = legs.br.rotation.z = -1.0;
        torso.position.y = 0.64;
        ears.forEach((e) => (e.rotation.z = Math.max(-0.9, Math.min(0.9, vy * 0.06))));
      }
      tail.rotation.z = 1.0 + Math.sin(time * (running ? 18 : 9)) * 0.35;
    },
  };
}
