// La tuerca de configuración: siempre visible arriba a la izquierda (menú, tienda y dentro de cada juego).
// Abre un panel con "Idioma" (todos los idiomas del mundo, con buscador) y "Sonido" (una palanca: derecha suena, izquierda no).
import { settings } from './shared/settings.js';
import { allLanguages, searchLanguages } from './i18n/languages.js';

const GEAR = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7.6 7.6 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6c-.6.2-1.2.6-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6L4.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5c.1.2.4.3.6.2l2.5-1c.5.4 1.1.8 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.3 0 .5-.2.5-.4l.4-2.6c.6-.2 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>`;

export function mountSettings() {
  if (document.querySelector('.cfg')) return;
  const root = document.createElement('div');
  root.className = 'cfg';
  root.innerHTML = `
    <button class="cfg-btn" data-open aria-haspopup="dialog" aria-expanded="false" title="Configuración" aria-label="Configuración">${GEAR}<span>Configuración</span></button>
    <div class="cfg-panel" data-panel role="dialog" aria-label="Configuración" hidden></div>`;
  document.body.appendChild(root);
  const btn = root.querySelector('[data-open]');
  const panel = root.querySelector('[data-panel]');
  let open = false;
  let view = 'main';

  const langOf = (code) => allLanguages().find((l) => l.code === code) ?? { native: 'Español', code: 'es', translated: true };

  function renderMain() {
    view = 'main';
    const cur = langOf(settings.lang());
    const on = !settings.muted();
    panel.innerHTML = `
      <div class="cfg-head"><strong>Configuración</strong><button class="cfg-x" data-close aria-label="Cerrar">✕</button></div>
      <button class="cfg-row" data-lang><span>Idioma</span><em data-no-i18n>${cur.native} ›</em></button>
      <div class="cfg-row cfg-sound"><span>Sonido</span>
        <div class="lever" role="switch" aria-checked="${on}" aria-label="Sonido" data-on="${on}">
          <button class="lever-half" data-snd="off" aria-label="Sin sonido" title="Sin sonido"></button>
          <button class="lever-half" data-snd="on" aria-label="Con sonido" title="Con sonido"></button>
          <i class="lever-stick"></i>
          <b class="lever-ico off">🔇</b><b class="lever-ico on">🔊</b>
        </div>
      </div>`;
  }

  function renderLangs(q = '') {
    const list = searchLanguages(q);
    const cur = settings.lang();
    panel.querySelector('[data-list]').innerHTML = list.length
      ? list
          .map(
            (l) => `<button class="cfg-lang" data-code="${l.code}" aria-current="${l.code === cur}"><b data-no-i18n>${l.native}</b><small><span data-no-i18n>${l.es}</span>${l.translated ? '' : ' · <span>se ve en inglés</span>'}</small></button>`,
          )
          .join('')
      : '<p class="cfg-empty">No hay ningún idioma con ese nombre.</p>';
  }

  function openLangs() {
    view = 'langs';
    panel.innerHTML = `
      <div class="cfg-head"><button class="cfg-x" data-back aria-label="Volver">‹</button><strong>Idioma</strong><button class="cfg-x" data-close aria-label="Cerrar">✕</button></div>
      <input class="cfg-search" data-search type="search" placeholder="Buscar idioma…" aria-label="Buscar idioma…" autocomplete="off" spellcheck="false" />
      <div class="cfg-list" data-list></div>`;
    renderLangs();
    const inp = panel.querySelector('[data-search]');
    inp.addEventListener('input', () => renderLangs(inp.value));
    setTimeout(() => inp.focus(), 0);
  }

  function setOpen(v) {
    open = v;
    panel.hidden = !v;
    btn.setAttribute('aria-expanded', String(v));
    if (v) renderMain();
  }

  // los botones 🔊/🔇 de los juegos y del menú siempre muestran el estado global
  const syncIcons = () => document.querySelectorAll('[data-mute]').forEach((b) => { const t = settings.muted() ? '🔇' : '🔊'; if (b.textContent !== t) b.textContent = t; });
  settings.subscribe(syncIcons);
  new MutationObserver(syncIcons).observe(document.body, { childList: true, subtree: true });
  syncIcons();

  btn.addEventListener('click', () => setOpen(!open));
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.matches('[data-close]')) return setOpen(false);
    if (t.matches('[data-back]')) return renderMain();
    if (t.matches('[data-lang]')) return openLangs();
    if (t.dataset.snd) return settings.setMuted(t.dataset.snd === 'off');
    if (t.dataset.code) { settings.setLang(t.dataset.code); renderMain(); }
  });
  // el panel se redibuja si cambia el sonido desde otro lado (botón 🔊 del juego, tecla M)
  settings.subscribe(() => { if (open && view === 'main') renderMain(); });

  // clic afuera cierra; ESC cierra el panel sin salir del juego
  document.addEventListener('pointerdown', (e) => { if (open && !root.contains(e.target)) setOpen(false); }, true);
  window.addEventListener('keydown', (e) => {
    if (open && e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); if (view === 'langs') renderMain(); else setOpen(false); }
  }, true);
  // lo que se toca o se escribe acá no le llega al juego (teclas, toques, clics)
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'wheel'])
    root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
}
