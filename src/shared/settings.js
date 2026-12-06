// Ajustes globales del jugador: idioma y sonido. Se guardan en localStorage y avisan a quien los escuche.
// El sonido es uno solo para todo el juego (menú, intro y cada juego): la palanca de configuración y los
// botones 🔊/🔇 de cada juego leen y escriben acá.
const KEY = 'doggy-adventures:settings';

function load() {
  const fresh = { lang: 'es', muted: false };
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return fresh;
    return { lang: typeof raw.lang === 'string' && /^[a-z]{2,3}$/.test(raw.lang) ? raw.lang : 'es', muted: raw.muted === true };
  } catch {
    return fresh;
  }
}

let state = load();
const listeners = new Set();

function commit(patch) {
  const next = { ...state, ...patch };
  if (next.lang === state.lang && next.muted === state.muted) return;
  state = next;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(state));
  } catch {
    /* sin almacenamiento: dura lo que dure la pestaña */
  }
  for (const fn of [...listeners]) fn(state);
}

export const settings = {
  lang: () => state.lang,
  muted: () => state.muted,
  setLang: (lang) => commit({ lang }),
  setMuted: (muted) => commit({ muted: !!muted }),
  // devuelve la función para dejar de escuchar
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
