import * as THREE from 'three';
import { createBuilding } from '../dachshund-jump/city.js';
import { createSky } from '../../shared/sky.js';

const SKY_SPAN = 320;
const TOWER = 36; // cuánto se hunde cada edificio bajo su techo (la lava tapa el resto)

function lavaTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffd23f');
  grad.addColorStop(0.12, '#ff8a1f');
  grad.addColorStop(0.5, '#d9360b');
  grad.addColorStop(1, '#7a1205');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  // burbujas y grietas brillantes
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(255, ${150 + Math.floor(Math.random() * 90)}, 40, ${0.25 + Math.random() * 0.35})`;
    g.beginPath();
    g.ellipse(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 9, 2 + Math.random() * 5, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function disposeGroup(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.dispose();
    }
  });
}

// Ciudad en llamas: cielo de atardecer rojizo, siluetas lejanas, edificios al vuelo y la lava que sube.
export function buildLavaWorld(scene) {
  scene.add(new THREE.HemisphereLight(0xffe2c8, 0x7a4a3a, 1.5));
  const sun = new THREE.DirectionalLight(0xffd9a8, 1.8);
  sun.position.set(-8, 14, 18);
  scene.add(sun);
  scene.fog = new THREE.Fog(0xe9a074, 40, 150);

  // siluetas lejanas (siguen a la cámara en y: quedan siempre en el mismo lugar de la pantalla)
  const skyline = new THREE.Group();
  scene.add(skyline);
  const mat = new THREE.MeshBasicMaterial({ color: 0x6b3a3a });
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const towers = [];
  for (let x = 0; x < SKY_SPAN; x += 9) {
    const w = 8 + rnd() * 6;
    const h = 20 + rnd() * 34;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8), mat);
    m.position.set(x, h / 2 - 34, -45 - rnd() * 40);
    skyline.add(m);
    towers.push(m);
  }

  const sky = createSky(rnd);
  scene.add(sky.group);

  // ---- lava: pared al frente (tapa lo que está debajo) + superficie vista desde arriba ----
  const tex = lavaTexture();
  const glow = new THREE.MeshBasicMaterial({ map: tex, fog: false });
  const wallGeo = new THREE.PlaneGeometry(420, 160, 120, 1);
  const wall = new THREE.Mesh(wallGeo, glow);
  wall.position.z = 2.6;
  scene.add(wall);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(420, 12), glow);
  top.rotation.x = -Math.PI / 2;
  scene.add(top);
  const topPos = wallGeo.attributes.position;
  const rows = topPos.count / 2; // la fila de arriba es la primera mitad de vértices

  // ---- edificios al vuelo ----
  let level = null;
  let next = 0;
  let old = 0;

  function clear() {
    if (!level) return;
    for (let i = old; i < next; i++) {
      const b = level.buildings[i];
      if (b.group) (scene.remove(b.group), disposeGroup(b.group), (b.group = null));
    }
    level = null;
  }

  return {
    attach(lvl) {
      clear();
      level = lvl;
      next = old = 0;
    },
    update(camX, camY, lavaY, time) {
      level.ensure(camX + 70);
      while (next < level.buildings.length) {
        const b = level.buildings[next];
        b.group = createBuilding(b, next, TOWER);
        scene.add(b.group);
        next++;
      }
      while (old < next && level.buildings[old].x + level.buildings[old].w / 2 < camX - 45) {
        const b = level.buildings[old++];
        scene.remove(b.group);
        disposeGroup(b.group);
        b.group = null;
      }

      // lava: la pared ondula arriba y la textura se desliza
      wall.position.x = camX;
      for (let i = 0; i < rows; i++) {
        const x = topPos.getX(i) + camX;
        topPos.setY(i, 80 + Math.sin(x * 0.35 + time * 2.2) * 0.35 + Math.sin(x * 0.9 - time * 3.1) * 0.15);
      }
      topPos.needsUpdate = true;
      wall.position.y = lavaY - 80;
      top.position.set(camX, lavaY + 0.2, -3.2);
      tex.offset.x = time * 0.02;
      tex.repeat.set(3, 1);

      sky.update(camX, time, camY);
      skyline.position.y = camY;
      for (const m of towers) {
        while (m.position.x < camX - SKY_SPAN / 2) m.position.x += SKY_SPAN;
        while (m.position.x > camX + SKY_SPAN / 2) m.position.x -= SKY_SPAN;
      }
    },
  };
}
