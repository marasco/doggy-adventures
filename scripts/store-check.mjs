// Prueba la tienda sin navegador: shim de localStorage y recarga del módulo.
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
const fresh = async (n) => (await import(`../src/shared/store.js?${n}`)).store;
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

let s = await fresh(1);
check('arranca con 0 monedas y clásico', s.coins() === 0 && s.equipped() === 'classic');
s.addCoins(74);
let r = s.buy('pancho');
check('74 monedas no alcanzan para el pancho (75): faltan 1', !r.ok && r.reason === 'funds' && r.missing === 1 && s.coins() === 74 && !s.owns('pancho'));
s.addCoins(1);
r = s.buy('pancho');
check('75 monedas: compra el pancho, quedan 0, se equipa', r.ok && s.coins() === 0 && s.owns('pancho') && s.equipped() === 'pancho');
check('no se puede comprar dos veces', s.buy('pancho').reason === 'owned' && s.coins() === 0);
check('no se puede equipar lo que no se tiene', s.equip('tiburon') === false && s.equipped() === 'pancho');
s.addCoins(250);
const prices = { unicornio: 100, gato: 150, conejo: 175, tiburon: 200 };
let left = 250;
for (const [id, p] of Object.entries(prices)) {
  if (left >= p) { r = s.buy(id); left -= p; check(`compra ${id} (${p}), quedan ${left}`, r.ok && s.coins() === left); }
  else { r = s.buy(id); check(`${id} (${p}) con ${left}: rechazado`, !r.ok && r.reason === 'funds' && s.coins() === left); }
}
check('equipar clásico', s.equip('classic') && s.equipped() === 'classic');
const keep = s.coins();
s = await fresh(2);
check('el perfil sobrevive a recargar', s.coins() === keep && s.owns('pancho') && s.equipped() === 'classic');
mem.set('doggy-adventures:profile', '{"coins":-5,"owned":["nada","gato"],"equipped":"tiburon"}');
s = await fresh(3);
check('datos corruptos se sanean', s.coins() === 0 && s.owns('gato') && s.owns('classic') && s.equipped() === 'classic');
process.exit(ok ? 0 : 1);
