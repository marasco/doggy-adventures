import * as THREE from 'three';

const SPAN = 240; // el fondo se repite cada tanto, siguiendo a la cámara
export const LANE_GAP = 3; // separación vertical entre carriles
export const laneY = (lane) => (1 - lane) * LANE_GAP;

// Mar: rayos de luz, burbujas, algas, arena, superficie con olas y franjas tenues que marcan los 3 carriles.
export function buildSeaWorld(scene) {
  scene.add(new THREE.HemisphereLight(0xcdf4ff, 0x1d4f7a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(-6, 16, 14);
  scene.add(sun);
  scene.fog = new THREE.Fog(0x0e6aa5, 35, 110);

  // franjas de los carriles
  const lanes = [0, 1, 2].map((l) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 2.4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false, fog: false }),
    );
    m.position.set(0, laneY(l), -0.6);
    scene.add(m);
    return m;
  });

  // fondo arenoso
  const sand = new THREE.Mesh(new THREE.BoxGeometry(400, 3.4, 30), new THREE.MeshLambertMaterial({ color: 0xd9c48a }));
  sand.position.set(0, -8, -4); // el techo de la arena queda en y = -6.3, debajo del carril de abajo
  scene.add(sand);

  // superficie con olas (la fila de arriba de vértices se mueve)
  const surfGeo = new THREE.PlaneGeometry(400, 4, 160, 1);
  const surf = new THREE.Mesh(
    surfGeo,
    new THREE.MeshBasicMaterial({ color: 0xc9f6ff, transparent: true, opacity: 0.85, fog: false }),
  );
  surf.position.set(0, 8.9, -1);
  scene.add(surf);
  const surfPos = surfGeo.attributes.position;

  // algas y rocas del fondo
  const algaMat = new THREE.MeshLambertMaterial({ color: 0x2f9e5b });
  const algaMat2 = new THREE.MeshLambertMaterial({ color: 0x4fc46f });
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x5b6b7a });
  const algae = [];
  let seed = 11;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  for (let x = 0; x < SPAN; x += 5) {
    const g = new THREE.Group();
    if (rnd() < 0.3) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + rnd() * 1.2, 0), rockMat);
      r.scale.y = 0.7;
      g.add(r);
    } else {
      const n = 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) {
        const h = 2.5 + rnd() * 3.5;
        const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, h, 4, 8), i % 2 ? algaMat : algaMat2);
        blade.position.set((i - n / 2) * 0.5, h / 2, rnd() - 0.5);
        blade.userData = { phase: rnd() * 6, h };
        g.add(blade);
      }
    }
    g.position.set(x, -6.2 + rnd() * 0.4, -2.5 - rnd() * 2);
    scene.add(g);
    algae.push(g);
  }

  // rayos de luz que bajan en diagonal
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.08, depthWrite: false, fog: false });
  const rays = [];
  for (let x = 0; x < SPAN; x += 24) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(3 + rnd() * 3, 40), rayMat);
    r.position.set(x, 0, -14);
    r.rotation.z = -0.28;
    scene.add(r);
    rays.push(r);
  }

  // burbujas que suben
  const bubGeo = new THREE.SphereGeometry(0.12, 8, 8);
  const bubMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, fog: false });
  const bubbles = [];
  for (let i = 0; i < 40; i++) {
    const b = new THREE.Mesh(bubGeo, bubMat);
    b.position.x = rnd() * SPAN;
    b.userData = { dx: 0, y: rnd() * 16 - 8, speed: 0.6 + rnd() * 1.4, s: 0.5 + rnd() * 1.5, z: -2 + rnd() * 4 };
    b.scale.setScalar(b.userData.s);
    scene.add(b);
    bubbles.push(b);
  }

  const wrap = (obj, camX) => {
    while (obj.position.x < camX - SPAN / 2) obj.position.x += SPAN;
    while (obj.position.x > camX + SPAN / 2) obj.position.x -= SPAN;
  };

  return {
    update(camX, time, dt) {
      for (const l of lanes) l.position.x = camX;
      sand.position.x = camX;
      surf.position.x = camX;
      for (let i = 0; i < surfPos.count; i++) {
        const x = surfPos.getX(i) + camX;
        // la fila de arriba (primera mitad) ondula; la de abajo queda fija
        if (i < surfPos.count / 2) surfPos.setY(i, 2 + Math.sin(x * 0.4 + time * 2) * 0.28 + Math.sin(x * 0.17 - time * 1.3) * 0.2);
      }
      surfPos.needsUpdate = true;
      for (const g of algae) {
        wrap(g, camX);
        for (const c of g.children) if (c.userData.phase !== undefined) c.rotation.z = Math.sin(time * 1.6 + c.userData.phase) * 0.2;
      }
      for (const r of rays) {
        wrap(r, camX);
        r.material.opacity = 0.08;
      }
      for (const b of bubbles) {
        const u = b.userData;
        u.y += u.speed * dt;
        if (u.y > 8.4) u.y = -8;
        wrap(b, camX);
        b.position.set(b.position.x, u.y, u.z);
      }
    },
  };
}
