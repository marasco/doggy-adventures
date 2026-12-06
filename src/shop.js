import * as THREE from 'three';
import { createDachshund } from './games/dachshund-jump/dachshund.js';
import { COSTUMES, DOGS } from './shared/costumes.js';
import { store } from './shared/store.js';
import { setupRenderer, addEnvironment, disposeEnvironment, createSun } from './shared/quality.js';

// Una imagen por disfraz, dibujada una sola vez con three (fondo transparente + sombra suave) y guardada como data URL.
const PW = 540;
const PH = 375;
// qué se dibuja en la tienda: cada perro (con el disfraz clásico) y cada disfraz (sobre el perro marrón)
const ITEMS = [...DOGS.map((d) => ({ key: `dog:${d.id}`, costume: 'classic', dog: d.id })), ...COSTUMES.map((c) => ({ key: c.id, costume: c.id, dog: 'cafe' }))];
const previews = new Map();
let job = null; // trabajo en curso: una imagen por cuadro para no congelar la pantalla
const listeners = new Set();
function startPreviews() {
  if (job || previews.size === ITEMS.length) return;
  job = true;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  setupRenderer(renderer, { exposure: 1.05 });
  renderer.setPixelRatio(1);
  renderer.setSize(PW, PH);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  addEnvironment(renderer, scene, { intensity: 0.55 });
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x6a5a66, 0.9));
  const sun = createSun({ color: 0xfff0d8, intensity: 2.6, offset: [3.5, 6, 5], area: 8, far: 30, mapSize: 1024, bias: -0.0004 });
  sun.shadow.radius = 5;
  sun.target.position.set(0.3, 0, 0);
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xff9ac4, 1.2);
  rim.position.set(-4, 3, -4);
  scene.add(rim);
  // peana redonda que recibe la sombra
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.ShadowMaterial({ opacity: 0.38 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.3, 0, 0);
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, PW / PH, 0.1, 50);
  camera.position.set(0.45, 1.2, 4.75);
  camera.lookAt(0.3, 0.74, 0);
  const queue = ITEMS.filter((it) => !previews.has(it.key));
  const step = () => {
    const it = queue.shift();
    if (it) {
      const dog = createDachshund(it.costume, it.dog);
      dog.root.rotation.y = -0.5; // 3/4, para que se vea la cara
      dog.update(0, { dir: 1, speed: 0, grounded: true, vy: 0, time: 0.4 });
      scene.add(dog.root);
      renderer.render(scene, camera);
      previews.set(it.key, renderer.domElement.toDataURL('image/png'));
      scene.remove(dog.root);
      dog.dispose();
      listeners.forEach((fn) => fn());
    }
    if (queue.length) return requestAnimationFrame(step);
    disposeEnvironment(scene);
    floor.geometry.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    job = null;
  };
  requestAnimationFrame(step);
}

const coin = '<span class="coin"></span>';

export function showShop(app, { onBack }) {
  let message = '';
  let first = true; // la entrada de las tarjetas se anima solo la primera vez

  function onKey(e) {
    if (e.code === 'Escape') back();
  }
  function back() {
    window.removeEventListener('keydown', onKey);
    listeners.delete(paint);
    onBack();
  }
  window.addEventListener('keydown', onKey);

  function render() {
    const coins = store.coins();
    app.innerHTML = `
      <main class="shop${first ? ' shop-first' : ''}">
        <div class="menu-sky" aria-hidden="true"><i class="moon"></i><i class="skyline"></i></div>
        <header class="shop-head">
          <button class="back" data-back>← Volver</button>
          <h1>Tienda</h1>
          <div class="coins">${coin}<strong>${coins}</strong><small>monedas</small></div>
        </header>
        <p class="shop-msg" role="status" aria-live="polite">${message}</p>
        <h2 class="shop-sub">Perros</h2>
        <div class="shop-grid">
          ${DOGS.map((d, i) => {
            const owned = store.ownsDog(d.id);
            const equipped = store.dog() === d.id;
            const missing = d.price - coins;
            const action = equipped
              ? '<button disabled>Puesto</button>'
              : owned
                ? `<button data-equip-dog="${d.id}">Ponerle</button>`
                : missing > 0
                  ? `<button disabled title="Te faltan ${missing} monedas">Faltan ${missing}</button>`
                  : `<button class="buy" data-buy-dog="${d.id}">Comprar</button>`;
            const badge = equipped ? '<em class="badge on">Puesto</em>' : owned ? '<em class="badge own">Tuyo</em>' : '';
            return `<article class="shop-card${equipped ? ' on' : ''}${owned ? ' owned' : ''}" data-dog="${d.id}" style="--i:${i}">
              <div class="shop-img">${badge}<img data-img="dog:${d.id}" alt="Perro ${d.name}" width="540" height="375" /></div>
              <strong>${d.name}</strong>
              <span class="price">${owned ? (d.price ? 'Tuyo' : 'Gratis') : `${coin}${d.price.toLocaleString('es-AR')}`}</span>
              ${action}
            </article>`;
          }).join('')}
        </div>
        <h2 class="shop-sub">Disfraces</h2>
        <div class="shop-grid">
          ${COSTUMES.map((c) => {
            const owned = store.owns(c.id);
            const equipped = store.equipped() === c.id;
            const missing = c.price - coins;
            const action = equipped
              ? '<button disabled>Puesto</button>'
              : owned
                ? `<button data-equip="${c.id}">Ponerle</button>`
                : missing > 0
                  ? `<button disabled title="Te faltan ${missing} monedas">Faltan ${missing}</button>`
                  : `<button class="buy" data-buy="${c.id}">Comprar</button>`;
            const badge = equipped ? '<em class="badge on">Puesto</em>' : owned ? '<em class="badge own">Tuyo</em>' : '';
            return `<article class="shop-card${equipped ? ' on' : ''}${owned ? ' owned' : ''}" data-costume="${c.id}" style="--i:${COSTUMES.indexOf(c) + DOGS.length}">
              <div class="shop-img">${badge}<img data-img="${c.id}" alt="Disfraz de ${c.name}" width="540" height="375" /></div>
              <strong>${c.name}</strong>
              <span class="price">${owned ? (c.price ? 'Tuyo' : 'Gratis') : `${coin}${c.price.toLocaleString('es-AR')}`}</span>
              ${action}
            </article>`;
          }).join('')}
        </div>
      </main>`;

    app.querySelector('[data-back]').addEventListener('click', back);
    app.querySelectorAll('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.buy;
        const name = COSTUMES.find((c) => c.id === id).name;
        const r = store.buy(id);
        message = r.ok
          ? `¡Disfraz de ${name} comprado y puesto!`
          : r.reason === 'funds'
            ? `No te alcanzan las monedas: te faltan ${r.missing}.`
            : '';
        render();
      }),
    );
    app.querySelectorAll('[data-buy-dog]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.buyDog;
        const name = DOGS.find((d) => d.id === id).name;
        const r = store.buyDog(id);
        message = r.ok
          ? `¡Perro comprado y puesto: ${name}!`
          : r.reason === 'funds'
            ? `No te alcanzan las monedas: te faltan ${r.missing}.`
            : '';
        render();
      }),
    );
    app.querySelectorAll('[data-equip-dog]').forEach((b) =>
      b.addEventListener('click', () => {
        store.equipDog(b.dataset.equipDog);
        message = '';
        render();
      }),
    );
    app.querySelectorAll('[data-equip]').forEach((b) =>
      b.addEventListener('click', () => {
        store.equip(b.dataset.equip);
        message = '';
        render();
      }),
    );

    // las imágenes se arman de a una por cuadro: la primera vez demora un instante
    first = false;
    paint();
    startPreviews();
  }
  const paint = () => {
    app.querySelectorAll('[data-img]').forEach((img) => {
      const url = previews.get(img.dataset.img);
      if (url && img.getAttribute('src') !== url) img.src = url;
    });
  };
  listeners.add(paint);
  render();
}
