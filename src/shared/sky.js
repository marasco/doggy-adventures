import * as THREE from 'three';

const CLOUD_SPAN = 420;

// Sol y nubes de fondo, compartidos por los juegos. Siguen a la cámara en x (casi quietos)
// y las nubes se desplazan despacio. `rng` es una función () => [0,1) para que sea reproducible.
export function createSky(rng) {
  const group = new THREE.Group();
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(8, 32),
    new THREE.MeshBasicMaterial({ color: 0xfffbe0, fog: false }),
  );
  const sunGlow = new THREE.Mesh(
    new THREE.CircleGeometry(16, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.35, fog: false }),
  );
  sunDisc.position.set(45, 62, -170);
  sunGlow.position.set(45, 62, -171);
  group.add(sunGlow, sunDisc);

  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const cloudGeo = new THREE.SphereGeometry(1, 12, 8);
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(cloudGeo, cloudMat);
      p.position.set((k - 1.5) * 6 + rng() * 3, rng() * 3, 0);
      p.scale.set(6 + rng() * 4, 3 + rng() * 2, 2);
      c.add(p);
    }
    c.position.set(0, 35 + rng() * 55, -165 - rng() * 10);
    group.add(c);
    clouds.push({ group: c, base: (i / 9) * CLOUD_SPAN - CLOUD_SPAN / 2, speed: 1.5 + rng() * 2 });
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
    },
  };
}
