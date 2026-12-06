// Perfil del jugador compartido por todos los juegos: monedas y disfraces. Se guarda en localStorage.
// Cada hueso que junta el perro suma 1 moneda (ver game.js). Comprar resta el precio; sin saldo no se compra.
import { COSTUMES, DOGS } from './costumes.js';

const KEY = 'doggy-adventures:profile';
const byId = (id) => COSTUMES.find((c) => c.id === id);
const dogById = (id) => DOGS.find((d) => d.id === id);

function load() {
  const fresh = { coins: 0, owned: ['classic'], equipped: 'classic', dogs: ['cafe'], dog: 'cafe' };
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return fresh;
    const owned = new Set(['classic', ...(Array.isArray(raw.owned) ? raw.owned : [])].filter(byId));
    const dogs = new Set(['cafe', ...(Array.isArray(raw.dogs) ? raw.dogs : [])].filter(dogById));
    return {
      coins: Math.max(0, Math.floor(Number(raw.coins)) || 0),
      owned: [...owned],
      equipped: owned.has(raw.equipped) ? raw.equipped : 'classic',
      dogs: [...dogs],
      dog: dogs.has(raw.dog) ? raw.dog : 'cafe',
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

  // --- perros (color del pelaje): se compran y se eligen aparte de los disfraces ---
  dog: () => profile.dog,
  ownsDog: (id) => profile.dogs.includes(id),
  buyDog(id) {
    const d = dogById(id);
    if (!d) return { ok: false, reason: 'unknown' };
    if (this.ownsDog(id)) return { ok: false, reason: 'owned' };
    if (profile.coins < d.price) return { ok: false, reason: 'funds', missing: d.price - profile.coins };
    profile.coins -= d.price;
    profile.dogs.push(id);
    profile.dog = id;
    save();
    return { ok: true };
  },
  equipDog(id) {
    if (!this.ownsDog(id)) return false;
    profile.dog = id;
    save();
    return true;
  },
};
