import { resolveDog, turnDog, moveDog, BODY, CFG, START, SPOTS, FURNITURE, WALLS, DOG_R, resolve, createHunt, bite, hotness, isDone, pickCushions, mulberry32, roomOf, pickItems, clearance, collect, ITEM_CFG, multOf, newScore, addPoints, tickScore, timeBonus } from '../src/games/house-hunt/house.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// zona caminable (grilla de 0,4 m): doggy parte del centro y debe llegar a cerca de cada escondite
const STEP = 0.4;
const key = (i, j) => `${i},${j}`;
const free = (x, z) => { const [rx, rz] = resolve(x, z); return Math.hypot(rx - x, rz - z) < 1e-3; };
const seen = new Set();
const q = [[Math.round(START.x / STEP), Math.round(START.z / STEP)]];
check('doggy empieza en un lugar libre', free(START.x, START.z));
seen.add(key(...q[0]));
for (let k = 0; k < q.length; k++) {
  const [i, j] = q[k];
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const ni = i + di, nj = j + dj;
    if (seen.has(key(ni, nj)) || !free(ni * STEP, nj * STEP)) continue;
    seen.add(key(ni, nj));
    q.push([ni, nj]);
  }
}
const reach = (s) => [...seen].some((k) => { const [i, j] = k.split(',').map(Number); return Math.hypot(i * STEP - s.x, j * STEP - s.z) <= CFG.reach - 0.2; });
check(`los ${SPOTS.length} escondites se pueden alcanzar a mordida`, SPOTS.every(reach));
check('los cuatro ambientes se conectan', ['living', 'kitchen', 'bedroom', 'study'].every((r) => [...seen].some((k) => { const [i, j] = k.split(',').map(Number); return roomOf(i * STEP, j * STEP) === r; })));

// con el cuerpo largo (cabeza + cola) tampoco se atraviesa nada y se llega a los escondites
{
  const clearDog = (x, z, yaw) => { const [rx, rz] = resolveDog(x, z, yaw); return Math.hypot(rx - x, rz - z) < 0.12; }; // un roce se resuelve deslizando
  const seen2 = new Set([key(Math.round(START.x / STEP), Math.round(START.z / STEP))]);
  const q2 = [[Math.round(START.x / STEP), Math.round(START.z / STEP)]];
  const dirs = [[1, 0, 0], [-1, 0, Math.PI], [0, 1, -Math.PI / 2], [0, -1, Math.PI / 2]]; // yaw mira hacia donde camina
  for (let k = 0; k < q2.length; k++) {
    const [i, j] = q2[k];
    for (const [di, dj, yaw] of dirs) {
      const ni = i + di, nj = j + dj;
      if (seen2.has(key(ni, nj)) || !(clearDog(ni * STEP, nj * STEP, yaw) || clearDog(ni * STEP, nj * STEP, yaw + Math.PI / 2))) continue; // doggy gira mientras camina
      seen2.add(key(ni, nj)); q2.push([ni, nj]);
    }
  }
  const reach2 = (s) => [...seen2].some((k2) => { const [i, j] = k2.split(',').map(Number); return Math.hypot(i * STEP - s.x, j * STEP - s.z) <= CFG.reach - 0.2; });
  const missed = SPOTS.filter((s) => !reach2(s));
  check(`con el cuerpo largo se llega a los ${SPOTS.length} escondites${missed.length ? ' (no: ' + missed.map((m) => m.x + ',' + m.z).join(' ') + ')' : ''}`, missed.length === 0);
  // caminata al azar como en el juego: avanza de a poco y gira hacia donde camina
  let bad = 0, px = START.x, pz = START.z, yaw = Math.PI / 2, ang = 0;
  const rectsAll = [...FURNITURE.map((f) => [f.x - f.w / 2, f.z - f.d / 2, f.x + f.w / 2, f.z + f.d / 2]), ...WALLS];
  for (let n = 0; n < 20000; n++) {
    if (n % 40 === 0) ang = Math.random() * 6.3;
    [px, pz] = moveDog(px, pz, px + Math.cos(ang) * 0.1, pz + Math.sin(ang) * 0.1, yaw);
    for (const kk of [-1, 1]) {
      const hx = px + Math.cos(yaw) * BODY.off * kk, hz = pz - Math.sin(yaw) * BODY.off * kk;
      for (const [x0, z0, x1, z1] of rectsAll) if (Math.hypot(Math.max(x0 - hx, 0, hx - x1), Math.max(z0 - hz, 0, hz - z1)) < BODY.r - 0.1) bad++;
    }
    let d = Math.atan2(-Math.sin(ang), Math.cos(ang)) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw = turnDog(px, pz, yaw, yaw + d * 0.25);
  }
  check('ni la cabeza ni la cola entran en los muebles', bad === 0);
}

// los almohadones salen distintos, separados y en al menos 3 ambientes
{
  let good = true, differ = new Set();
  for (let s = 1; s <= 300; s++) {
    const c = pickCushions(mulberry32(s));
    differ.add(c.map((x) => SPOTS.indexOf(x)).sort().join());
    if (c.length !== CFG.cushions || new Set(c.map((x) => x.room)).size < 3) good = false;
    for (const a of c) for (const b of c) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < CFG.minApart) good = false;
  }
  check('5 almohadones separados, en 3+ ambientes', good);
  check(`la ubicación cambia de una partida a otra (${differ.size} combinaciones)`, differ.size > 20);
}

// colisiones: no se atraviesan paredes ni muebles
{
  let bad = 0;
  for (let n = 0; n < 4000; n++) {
    const x = (Math.random() - 0.5) * 29, z = (Math.random() - 0.5) * 21; // dentro de la casa
    if (FURNITURE.some((f) => Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2)) continue; // (adentro de un mueble doggy no puede estar)
    const [rx, rz] = resolve(x, z);
    // el resultado no debe quedar adentro de una pared
    for (const [x0, z0, x1, z1] of WALLS) if (rx > x0 && rx < x1 && rz > z0 && rz < z1) { if (!bad) console.log("pared", x, z, rx, rz); bad++; }
    for (const f of FURNITURE) if (Math.abs(rx - f.x) < f.w / 2 - 0.01 && Math.abs(rz - f.z) < f.d / 2 - 0.01) bad++;
  }
  check('doggy nunca queda dentro de una pared o un mueble', bad === 0);
  const [px] = resolve(-0.1, -2); // contra la pared del medio
  check('la pared del medio lo frena', Math.abs(px) >= DOG_R - 0.01);
  const [gx, gz] = resolve(-0.2, -5.7); // por la puerta (z -7..-4.5) pasa
  check('por la puerta se pasa', Math.hypot(gx + 0.2, gz + 5.7) < 1e-6);
}

// morder 3 veces rompe, desde lejos no hace nada; ganar rompiendo 5
{
  const h = createHunt(11);
  const c = h.cushions[0];
  check('lejos no muerde nada', bite(h, c.x + 10, c.z).result === 'none');
  const r1 = bite(h, c.x + 1, c.z), r2 = bite(h, c.x + 1, c.z), r3 = bite(h, c.x + 1, c.z);
  check('2 mordidas no rompen, la 3ª sí', r1.result === 'bite' && r2.result === 'bite' && r3.result === 'ripped' && c.ripped);
  check('un almohadón roto no se vuelve a morder', bite(h, c.x, c.z).result === 'none' || h.cushions.some((o) => o !== c && !o.ripped && Math.hypot(o.x - c.x, o.z - c.z) < CFG.reach));
  for (const o of h.cushions) while (!o.ripped) bite(h, o.x, o.z);
  check('con los 5 rotos se termina', isDone(h) && h.ripped === 5);
}

// frío / tibio / caliente
{
  const h = createHunt(4);
  const c = h.cushions[0];
  check('caliente cerca', hotness(h, c.x + 1, c.z).level === 'hot');
  check('frío lejos', hotness({ ...h, cushions: [c] }, c.x + 20, c.z).level === 'cold');
}

// objetos sueltos, combo y puntos
{
  let allOk = true, reach = true;
  for (let seed = 1; seed <= 30; seed++) {
    const its = pickItems(seed);
    if (its.length !== ITEM_CFG.bone + ITEM_CFG.turbo + ITEM_CFG.nose) allOk = false;
    for (const it of its) {
      if (clearance(it.x, it.z) < 1.3) allOk = false;
      if (!seen.has(key(Math.round(it.x / STEP), Math.round(it.z / STEP)))) { reach = false; console.log('inalcanzable', seed, it.kind, it.x.toFixed(1), it.z.toFixed(1)); }
    }
  }
  check('30 semillas: todos los objetos se colocan en lugar libre', allOk);
  check('todos los objetos son alcanzables caminando', reach);
  const its = pickItems(3);
  const it = its[0];
  check('no agarra lejos', collect(its, it.x + 9, it.z) === null);
  check('agarra cerca y una sola vez', collect(its, it.x, it.z) === it && collect(its, it.x, it.z) === null);
  const s = newScore();
  const g = [addPoints(s, 10), addPoints(s, 10), addPoints(s, 10), addPoints(s, 10)];
  check('racha: x1 las primeras 3, x2 la 4ª', g.join() === '10,10,10,20' && multOf(s.combo) === 2);
  tickScore(s, 1); check('la racha sigue dentro de la ventana', s.combo === 4);
  tickScore(s, 3); check('la racha se corta sola', s.combo === 0 && s.maxCombo === 4);
  check('multiplicador tope', multOf(99) === ITEM_CFG.maxMult);
  check('bonus de tiempo', timeBonus(60) === 360 && timeBonus(999) === 0);
}

process.exit(ok ? 0 : 1);
