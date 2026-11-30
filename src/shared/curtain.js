// Telón de teatro: se cierra al perder y se abre cuando arranca la carrera nueva.
// Son dos paneles rojos que vienen de los costados (CSS en style.css, clase .curtain).
// global: true → cubre toda la ventana (para pasar del menú a un juego), no solo el contenedor.
export function createCurtain(container, { global = false } = {}) {
  const el = document.createElement('div');
  el.className = global ? 'curtain global' : 'curtain';
  el.innerHTML = '<i class="curtain-l"></i><i class="curtain-r"></i>';
  container.appendChild(el);
  return {
    close: () => el.classList.add('closed'),
    open: () => el.classList.remove('closed'),
    dispose: () => el.remove(),
  };
}
