import * as THREE from 'three';
import { createDachshund } from './games/dachshund-jump/dachshund.js';
import { COSTUMES } from './shared/costumes.js';
import { store } from './shared/store.js';

// Una imagen por disfraz, dibujada una sola vez con three y guardada como data URL.
let previews = null;
function renderPreviews() {
  if (previews) return previews;
  previews = new Map();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(360, 250);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2);
  sun.position.set(3, 5, 6);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 360 / 250, 0.1, 50);
  camera.position.set(0.4, 1.1, 5.7);
  camera.lookAt(0.35, 0.9, 0);
  for (const c of COSTUMES) {
    const dog = createDachshund(c.id);
    dog.root.rotation.y = -0.45; // 3/4, para que se vea la cara
    dog.update(0, { dir: 1, speed: 0, grounded: true, vy: 0, time: 0 });
    scene.add(dog.root);
    renderer.render(scene, camera);
    previews.set(c.id, renderer.domElement.toDataURL('image/png'));
    scene.remove(dog.root);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return previews;
}

const coin = '<span class="coin"></span>';

export function showShop(app, { onBack }) {
  let message = '';

  function onKey(e) {
    if (e.code === 'Escape') back();
  }
  function back() {
    window.removeEventListener('keydown', onKey);
    onBack();
  }
  window.addEventListener('keydown', onKey);

  function render() {
    const coins = store.coins();
    app.innerHTML = `
      <main class="shop">
        <div class="menu-sky" aria-hidden="true"><i class="moon"></i><i class="skyline"></i></div>
        <header class="shop-head">
          <button class="back" data-back>← Volver</button>
          <h1>Tienda</h1>
          <div class="coins">${coin}<strong>${coins}</strong><small>monedas</small></div>
        </header>
        <p class="shop-msg" role="status" aria-live="polite">${message}</p>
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
            return `<article class="shop-card${equipped ? ' on' : ''}">
              <div class="shop-img"><img data-img="${c.id}" alt="Disfraz de ${c.name}" width="360" height="250" /></div>
              <strong>${c.name}</strong>
              <span class="price">${owned ? (c.price ? 'Tuyo' : 'Gratis') : `${coin}${c.price}`}</span>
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
    app.querySelectorAll('[data-equip]').forEach((b) =>
      b.addEventListener('click', () => {
        store.equip(b.dataset.equip);
        message = '';
        render();
      }),
    );

    // las imágenes se arman recién acá: la primera vez demora un instante
    requestAnimationFrame(() => {
      const imgs = renderPreviews();
      app.querySelectorAll('[data-img]').forEach((img) => (img.src = imgs.get(img.dataset.img)));
    });
  }
  render();
}
