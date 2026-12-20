import './style.css';
import { games, sections } from './games/index.js';
import { showShop } from './shop.js';
import { settings } from './shared/settings.js';
import { store } from './shared/store.js';
import { createAudio } from './shared/audio.js';
import { cardArt } from './menu-art.js';
import { createCurtain } from './shared/curtain.js';
import { playIntro } from './intro.js';
import { initI18n } from './i18n/index.js';
import { mountSettings } from './settings-ui.js';

const app = document.getElementById('app');
mountSettings(); // la tuerca de configuración, siempre visible
initI18n(); // traduce todo al idioma elegido (en español no hace nada)
let running = null;

// Botón "Salir" arriba en el centro, en cualquier juego y en la tienda: cierra el telón y vuelve al menú.
const exitBtn = document.createElement('button');
exitBtn.className = 'exit-btn';
exitBtn.textContent = 'Salir';
exitBtn.hidden = true;
document.body.appendChild(exitBtn);
let exitAction = null;
exitBtn.addEventListener('click', () => {
  exitBtn.blur();
  exitAction?.();
});
function setExit(fn) {
  exitAction = fn;
  exitBtn.hidden = !fn;
}

// Telón entre pantallas: se cierra, se cambia lo de atrás y se abre (menú ↔ juego).
const curtain = createCurtain(document.body, { global: true });
let busy = false;
function transition(swap) {
  if (busy) return;
  busy = true;
  curtain.close();
  setTimeout(() => {
    swap();
    // dos frames para que el cambio se pinte con el telón todavía cerrado
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        curtain.open();
        setTimeout(() => (busy = false), 700);
      }),
    );
  }, 650);
}

// Música y sonidos del menú (y de la tienda). Se crea con el primer gesto del usuario: los navegadores
// no dejan sonar nada antes. Al entrar a un juego se libera, y el juego pone la suya.
let menuAudio = null;
let menuSection = sections[0].id; // sección elegida en el menú (se recuerda al volver de un juego)
function ensureMenuAudio() {
  if (!menuAudio) {
    menuAudio = createAudio('menu');
  }
  menuAudio.unlock();
  menuAudio.startMusic();
  return menuAudio;
}
function releaseMenuAudio() {
  menuAudio?.dispose();
  menuAudio = null;
}
const clickSfx = () => menuAudio?.play('click');

function showMenu() {
  setExit(null);
  history.replaceState(null, '', location.pathname);
  app.innerHTML = `
    <main class="menu">
      <div class="menu-sky" aria-hidden="true"><i class="moon"></i><i class="skyline"></i></div>
      <button class="menu-mute" data-mute title="Sonido" aria-label="Sonido">${settings.muted() ? '🔇' : '🔊'}</button>
      <h1>Doggy Adventures</h1>
      <p class="dim">Elegí un juego</p>
      <nav class="tabs" role="tablist" aria-label="Secciones">
        ${sections
          .map((sec) => `<button class="tab" role="tab" data-section="${sec.id}" aria-selected="${sec.id === menuSection}">${sec.label}</button>`)
          .join('')}
      </nav>
      <div class="cards" data-cards role="tabpanel"></div>
      <div class="menu-foot">
      <div class="coins" aria-label="Monedas"><span class="coin"></span><strong>${store.coins()}</strong><small>monedas</small></div>
      <button class="shop-btn" data-shop aria-label="Tienda">
        <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
          <path d="M6 24 10 8h44l4 16z" fill="#ff0068"/>
          <path d="M6 24h13v6a6.5 6.5 0 0 1-13 0zM19 24h13v6a6.5 6.5 0 0 1-13 0zM32 24h13v6a6.5 6.5 0 0 1-13 0zM45 24h13v6a6.5 6.5 0 0 1-13 0z" fill="#fff"/>
          <path d="M19 24h13v6a6.5 6.5 0 0 1-13 0zM45 24h13v6a6.5 6.5 0 0 1-13 0z" fill="#ffd1e2"/>
          <rect x="10" y="38" width="44" height="18" fill="#f8f8f8"/>
          <rect x="14" y="42" width="16" height="10" fill="#7fc4ff"/>
          <rect x="36" y="42" width="14" height="14" fill="#8a4b1f"/>
          <rect x="6" y="56" width="52" height="3" fill="#242424"/>
        </svg>
        <span>Tienda</span>
      </button>
      </div>
    </main>`;
  app.querySelector('[data-shop]').addEventListener('click', () => {
    ensureMenuAudio();
    clickSfx();
    transition(() => {
      showShop(app, { onBack: () => transition(showMenu) });
      // la tienda ya sabe volver con ESC: el botón hace lo mismo
      setExit(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })));
    });
  });
  // tarjetas de la sección elegida (se vuelven a dibujar al cambiar de pestaña, sin tocar el resto del menú)
  const cardsEl = app.querySelector('[data-cards]');
  function renderCards() {
    const list = games.filter((g) => g.section === menuSection);
    cardsEl.innerHTML = list.length
      ? list
          .map(
            (g) => `<button class="card" data-id="${g.id}">${cardArt(g.id)}<div class="card-body"><strong>${g.title}</strong><span>${g.blurb}</span></div></button>`,
          )
          .join('')
      : '<p class="empty">Todavía no hay juegos en esta sección. ¡Pronto vas a ver novedades!</p>';
    cardsEl.querySelectorAll('.card').forEach((c) => {
      c.addEventListener('mouseenter', () => menuAudio?.play('hover'));
      c.addEventListener('click', () => {
        ensureMenuAudio();
        clickSfx();
        transition(() => launch(c.dataset.id));
      });
    });
  }
  renderCards();
  app.querySelectorAll('.tab').forEach((t) =>
    t.addEventListener('click', () => {
      if (t.dataset.section === menuSection) return;
      menuSection = t.dataset.section;
      ensureMenuAudio();
      clickSfx();
      app.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.section === menuSection)));
      renderCards();
    }),
  );
  app.querySelector('[data-mute]').addEventListener('click', (e) => {
    ensureMenuAudio();
    menuAudio.toggleMute(); // el ícono lo actualiza settings-ui (el sonido es global)
  });
  // Intentar sonar ya: si el navegador lo permite (o si el usuario ya tocó algo antes, por ejemplo al volver
  // de un juego con ESC) arranca sola. Si no, queda esperando el primer toque o tecla.
  ensureMenuAudio(); // suena sola si el navegador lo permite; si no, arranca con el primer toque o tecla (ver `arm`)
  const arm = () => {
    window.removeEventListener('pointerdown', arm);
    window.removeEventListener('keydown', arm);
    if (document.querySelector('.menu') || document.querySelector('.shop')) ensureMenuAudio();
  };
  window.addEventListener('pointerdown', arm);
  window.addEventListener('keydown', arm);
}

function launch(id) {
  const game = games.find((g) => g.id === id);
  if (!game) return showMenu();
  releaseMenuAudio();
  app.innerHTML = '';
  history.replaceState(null, '', `?game=${id}`);
  const exit = () => {
    transition(() => {
      running?.dispose();
      running = null;
      showMenu();
    });
  };
  running = game.start(app, { exit });
  // mismo camino que ESC: cada juego hace su propia limpieza antes de pedir la salida
  setExit(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })));
}

const wanted = new URLSearchParams(location.search).get('game');
if (wanted) launch(wanted);
else if (new URLSearchParams(location.search).has('nointro')) showMenu();
else playIntro({ onReveal: showMenu }); // presentación de la marca; el menú se arma cuando empieza a desvanecerse
