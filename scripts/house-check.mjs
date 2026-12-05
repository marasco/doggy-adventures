import { CFG, START, SPOTS, FURNITURE, WALLS, DOG_R, resolve, createHunt, bite, hotness, isDone, pickCushions, mulberry32, roomOf } from '../src/games/house-hunt/house.js';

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

process.exit(ok ? 0 : 1);
