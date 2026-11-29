import './style.css';
import { games } from './games/index.js';
import { showShop } from './shop.js';
import { store } from './shared/store.js';

const app = document.getElementById('app');
let running = null;

function showMenu() {
  history.replaceState(null, '', location.pathname);
  app.innerHTML = `
    <main class="menu">
      <h1>Doggy Adventures</h1>
      <p class="dim">Elegí un juego</p>
      <div class="cards">
        ${games
          .map(
            (g) => `<button class="card" data-id="${g.id}"><strong>${g.title}</strong><span>${g.blurb}</span></button>`,
          )
          .join('')}
      </div>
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
    </main>`;
  app.querySelector('[data-shop]').addEventListener('click', () => showShop(app, { onBack: showMenu }));
  app.querySelectorAll('.card').forEach((c) => c.addEventListener('click', () => launch(c.dataset.id)));
}

function launch(id) {
  const game = games.find((g) => g.id === id);
  if (!game) return showMenu();
  app.innerHTML = '';
  history.replaceState(null, '', `?game=${id}`);
  running = game.start(app, {
    exit() {
      running?.dispose();
      running = null;
      showMenu();
    },
  });
}

const wanted = new URLSearchParams(location.search).get('game');
wanted ? launch(wanted) : showMenu();
