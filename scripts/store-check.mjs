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
// perros (color del pelaje) y precios de la tienda
const { COSTUMES, DOGS } = await import('../src/shared/costumes.js');
const price = (list, id) => list.find((x) => x.id === id)?.price;
check('perros: marrón gratis, negro y marrón 1000, amarillo claro 10000, gris 25000', price(DOGS, 'cafe') === 0 && price(DOGS, 'bicolor') === 1000 && price(DOGS, 'crema') === 10000 && price(DOGS, 'gris') === 25000);
check('disfraces nuevos: rata 1000, pescado 5000, alienígena 15000', price(COSTUMES, 'rata') === 1000 && price(COSTUMES, 'pescado') === 5000 && price(COSTUMES, 'alien') === 15000);
mem.clear();
s = await fresh(4);
check('arranca con el perro marrón', s.dog() === 'cafe' && s.ownsDog('cafe'));
s.addCoins(999);
r = s.buyDog('bicolor');
check('999 monedas no alcanzan para el perro negro y marrón: falta 1', !r.ok && r.reason === 'funds' && r.missing === 1 && !s.ownsDog('bicolor') && s.coins() === 999);
s.addCoins(1);
r = s.buyDog('bicolor');
check('1000 monedas: compra el perro, quedan 0, se pone', r.ok && s.coins() === 0 && s.dog() === 'bicolor');
check('no se compra dos veces ni se pone el que no se tiene', s.buyDog('bicolor').reason === 'owned' && s.equipDog('gris') === false && s.dog() === 'bicolor');
check('volver al marrón', s.equipDog('cafe') && s.dog() === 'cafe' && s.ownsDog('bicolor'));
s.addCoins(1000);
r = s.buy('rata');
check('el disfraz de rata se compra aparte del perro', r.ok && s.equipped() === 'rata' && s.dog() === 'cafe' && s.coins() === 0);
s = await fresh(5);
check('perro y disfraz sobreviven a recargar', s.dog() === 'cafe' && s.ownsDog('bicolor') && s.owns('rata') && s.equipped() === 'rata');
mem.set('doggy-adventures:profile', '{"coins":5,"owned":["classic"],"equipped":"classic","dogs":["gris","nada"],"dog":"gris"}');
s = await fresh(6);
check('perfil viejo sin perros: queda el marrón; datos sueltos se aceptan', s.ownsDog('cafe') && s.dog() === 'gris');
mem.set('doggy-adventures:profile', '{"coins":5,"owned":["classic"],"equipped":"classic"}');
s = await fresh(7);
check('perfil viejo sin campo de perros', s.dog() === 'cafe' && s.ownsDog('cafe') && !s.ownsDog('gris'));
process.exit(ok ? 0 : 1);
