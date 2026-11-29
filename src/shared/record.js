// Récord personal de un juego, en localStorage (sin almacenamiento dura lo que dure la pestaña).
export function loadBest(key) {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(key, n) {
  try {
    localStorage.setItem(key, String(n));
  } catch {
    /* sin almacenamiento */
  }
}
