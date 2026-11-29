// Perfil del jugador compartido por todos los juegos: monedas y disfraces. Se guarda en localStorage.
// Cada hueso que junta el perro suma 1 moneda (ver game.js). Comprar resta el precio; sin saldo no se compra.
import { COSTUMES } from './costumes.js';

const KEY = 'doggy-adventures:profile';
const byId = (id) => COSTUMES.find((c) => c.id === id);

function load() {
  const fresh = { coins: 0, owned: ['classic'], equipped: 'classic' };
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return fresh;
    const owned = new Set(['classic', ...(Array.isArray(raw.owned) ? raw.owned : [])].filter(byId));
    return {
      coins: Math.max(0, Math.floor(Number(raw.coins)) || 0),
      owned: [...owned],
      equipped: owned.has(raw.equipped) ? raw.equipped : 'classic',
    };
  } catch {
    return fresh;
  }
}

let profile = load();

function save() {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(profile));
  } catch {
    /* sin almacenamiento: el perfil dura lo que dure la pestaña */
  }
}

export const store = {
  coins: () => profile.coins,
  owns: (id) => profile.owned.includes(id),
  equipped: () => profile.equipped,

  addCoins(n = 1) {
    profile.coins += n;
    save();
  },

  // → { ok: true } | { ok: false, reason: 'unknown' | 'owned' | 'funds', missing? }
  buy(id) {
    const c = byId(id);
    if (!c) return { ok: false, reason: 'unknown' };
    if (this.owns(id)) return { ok: false, reason: 'owned' };
    if (profile.coins < c.price) return { ok: false, reason: 'funds', missing: c.price - profile.coins };
    profile.coins -= c.price;
    profile.owned.push(id);
    profile.equipped = id; // lo comprado se pone al toque
    save();
    return { ok: true };
  },

  equip(id) {
    if (!this.owns(id)) return false;
    profile.equipped = id;
    save();
    return true;
  },
};
