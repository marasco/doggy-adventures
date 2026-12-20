import { resolveDog, turnDog, moveDog, BODY, generate, resolve, look, isDone, nearestCat, CFG, BONUS, collect, newScore, tickScore, starPoints, findPoints, timeBonus, START, SIZE, DOG_R } from '../src/games/hide-seek/hide.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

let genOk = true, apart = true, clear = true, far = true, count = true, inside = true;
const sigs = new Set();
const t0 = Date.now();
for (let s = 1; s <= 120; s++) {
  let h;
  try { h = generate(s); } catch { genOk = false; continue; }
  sigs.add(h.cats.map((c) => c.x.toFixed(1) + c.z.toFixed(1)).join());
  if (h.cats.length !== CFG.cats) count = false;
  for (const a of h.cats) {
    if (Math.hypot(a.x - START.x, a.z - START.z) < CFG.minFromStart) far = false;
    if (Math.abs(a.x) > SIZE.w / 2 || Math.abs(a.z) > SIZE.h / 2) inside = false;
    const [rx, rz] = resolve(h.obstacles, a.x, a.z);
    if (Math.hypot(rx - a.x, rz - a.z) > 1e-3) clear = false; // el gato está en un lugar libre
    for (const b of h.cats) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < CFG.minApart) apart = false;
  }
}
check('se genera un jardín con 5 gatos para 120 semillas', genOk && count);
check('los gatos están separados', apart);
check('los gatos están lejos del comienzo', far);
check('los gatos están en un lugar libre dentro del jardín', clear && inside);
check(`cada partida es distinta (${sigs.size}/120)`, sigs.size > 110);
{ const th = new Set(); for (let q = 1; q <= 60; q++) th.add(generate(q).theme); check('hay jardín, granja y pueblo (' + [...th].join(', ') + ')', th.size === 3); }
check('la misma semilla da el mismo jardín', JSON.stringify(generate(7)) === JSON.stringify(generate(7)));
console.log(`(generar 120 jardines: ${Date.now() - t0} ms)`);

{
  const h = generate(3);
  const [sx, sz] = resolve(h.obstacles, START.x, START.z);
  check('doggy empieza en un lugar libre', Math.hypot(sx - START.x, sz - START.z) < 1e-6);
  const [bx] = resolve(h.obstacles, -SIZE.w, 0);
  check('el borde del jardín frena a doggy', bx > -SIZE.w / 2);
  let bad = 0;
  for (let n = 0; n < 3000; n++) {
    const [rx, rz] = resolve(h.obstacles, (Math.random() - 0.5) * 36, (Math.random() - 0.5) * 26);
    for (const q of h.obstacles) if (Math.abs(rx - q.x) < q.w / 2 - 0.01 && Math.abs(rz - q.z) < q.d / 2 - 0.01) bad++;
  }
  check('doggy nunca queda dentro de un obstáculo', bad === 0);
  let bad2 = 0, px = START.x, pz = START.z, yaw = Math.PI / 2, ang = 0;
  for (let n = 0; n < 20000; n++) {
    if (n % 40 === 0) ang = Math.random() * 6.3;
    [px, pz] = moveDog(h.obstacles, px, pz, px + Math.cos(ang) * 0.1, pz + Math.sin(ang) * 0.1, yaw);
    for (const kk of [-1, 1]) {
      const hx = px + Math.cos(yaw) * BODY.off * kk, hz = pz - Math.sin(yaw) * BODY.off * kk;
      for (const q of h.obstacles) if (Math.hypot(Math.max(q.x - q.w / 2 - hx, 0, hx - q.x - q.w / 2), Math.max(q.z - q.d / 2 - hz, 0, hz - q.z - q.d / 2)) < BODY.r - 0.1) bad2++;
    }
    let d = Math.atan2(-Math.sin(ang), Math.cos(ang)) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw = turnDog(h.obstacles, px, pz, yaw, yaw + d * 0.25);
  }
  check('ni la cabeza ni la cola entran en los obstáculos', bad2 === 0);

  check('lejos no encuentra nada', look(h, START.x, START.z).length === 0);
  const c = h.cats[0];
  check('cerca encuentra al gato', look(h, c.x + 1, c.z).length === 1 && h.found === 1);
  check('un gato encontrado no se cuenta dos veces', look(h, c.x, c.z).length === 0 && h.found === 1);
  check('el más cercano ignora a los encontrados', nearestCat(h, c.x, c.z) !== c);
  for (const k of h.cats) look(h, k.x, k.z);
  check('con los 5 encontrados se termina', isDone(h));
}
// objetos sueltos, racha y puntos
{
  let okItems = true, spread = true;
  for (let s = 1; s <= 60; s++) {
    const h = generate(s);
    if (h.items.length !== BONUS.star + BONUS.lantern + BONUS.fish) okItems = false;
    for (const it of h.items) {
      const [rx, rz] = resolve(h.obstacles, it.x, it.z);
      if (Math.hypot(rx - it.x, rz - it.z) > 1e-3) okItems = false;
      if (Math.hypot(it.x - START.x, it.z - START.z) < 4) okItems = false;
      for (const o of h.items) if (o !== it && Math.hypot(o.x - it.x, o.z - it.z) < 4) spread = false;
    }
  }
  check('60 semillas: 11 objetos en lugar libre', okItems);
  check('los objetos están separados', spread);
  const h = generate(5), it = h.items[0];
  check('no agarra lejos', collect(h.items, it.x + 9, it.z) === null);
  check('agarra una sola vez', collect(h.items, it.x, it.z) === it && collect(h.items, it.x, it.z) === null);
  const sc = newScore();
  const a = findPoints(sc); tickScore(sc, 10); const b = findPoints(sc); tickScore(sc, 30); const c = findPoints(sc);
  check('racha: x1, x2 si es rápido, vuelve a x1 si tardó', a.mult === 1 && b.mult === 2 && c.mult === 1 && sc.maxChain === 2);
  check('puntos suman', sc.score === 200 + 400 + 200 && starPoints(sc) === BONUS.starScore);
  check('tope de multiplicador', (() => { const q = newScore(); let m = 0; for (let i = 0; i < 9; i++) m = findPoints(q).mult; return m === BONUS.maxMult; })());
  check('bonus de tiempo', timeBonus(40) === 400 && timeBonus(999) === 0);
}

console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
