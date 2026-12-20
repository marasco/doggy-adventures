import { createGame, step, setLane, move, CFG, speedOf, intervalOf, bombChanceOf, multOf } from '../src/games/burger-rain/burger.js';
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 120;

{
  const g = createGame(seeded(1));
  for (let i = 0; i < 240; i++) step(g, DT);
  check('en espera no cae nada', g.state === 'ready' && g.items.length === 0);
  setLane(g, 2);
  check('el primer movimiento arranca la partida', g.state === 'play' && g.dog.lane === 2 && g.dog.face === 1);
  move(g, -1); move(g, -1); move(g, -1);
  check('no se sale de las 3 columnas', g.dog.lane === 0 && g.dog.face === -1);
}
{
  // quieto en el medio: atrapa lo que cae en el medio, pierde por fallas o bombas
  const g = createGame(seeded(2)); setLane(g, 1);
  let guard = 0;
  while (g.state === 'play' && guard++ < 120 * 600) step(g, DT);
  check('sin moverse se termina la partida', g.state === 'dead');
  check('el motivo es fallas o bomba', g.cause === 'misses' || g.cause === 'bombs');
  if (g.cause === 'misses') check('eliminado con 5 fallas', g.misses === CFG.maxMisses);
}
{
  // 5 hamburguesas al piso = eliminado
  const g = createGame(seeded(3)); setLane(g, 0);
  g.rng = () => 0.99; // siempre columna 2, nunca bomba ni dorada
  let guard = 0;
  while (g.state === 'play' && guard++ < 120 * 120) step(g, DT);
  check('5 fallas eliminan', g.state === 'dead' && g.cause === 'misses' && g.misses === 5 && g.score === 0);
}
{
  // la bomba atrapada elimina al instante
  const g = createGame(seeded(4)); setLane(g, 1);
  g.items.push({ id: 99, lane: 1, y: CFG.catchY - 30, kind: 'bomb', gold: false, rot: 0, spin: 0 });
  let guard = 0; while (g.state === 'play' && guard++ < 600) step(g, DT);
  check('atrapar una bomba elimina', g.state === 'dead' && g.cause === 'bombs' && g.events.some((e) => e.t === 'bomb'));
}
{
  // una bomba que cae a otra columna no hace nada, ni cuenta como falla
  const g = createGame(seeded(5)); setLane(g, 1); g.spawnT = 99;
  g.items.push({ id: 98, lane: 2, y: CFG.catchY - 30, kind: 'bomb', gold: false, rot: 0, spin: 0 });
  for (let i = 0; i < 400; i++) step(g, DT);
  check('bomba esquivada: sigue el juego, sin fallas', g.state === 'play' && g.misses === 0 && g.events.some((e) => e.t === 'dud'));
}
{
  // atrapar hamburguesa suma; la dorada vale 5
  const g = createGame(seeded(6)); setLane(g, 1); g.spawnT = 99;
  g.items.push({ id: 1, lane: 1, y: CFG.catchY - 30, kind: 'burger', gold: false, rot: 0, spin: 0 });
  g.items.push({ id: 2, lane: 1, y: CFG.catchY - 180, kind: 'burger', gold: true, rot: 0, spin: 0 });
  for (let i = 0; i < 400; i++) step(g, DT);
  check('hamburguesa +1 y dorada +5', g.score === 1 + CFG.goldPoints && g.misses === 0);
}
{
  // un bot que mira lo que viene: lleva el juego muy lejos, no se acaba nunca
  const g = createGame(seeded(7)); setLane(g, 1);
  let guard = 0;
  while (g.state === 'play' && g.score < 600 && guard++ < 120 * 3000) {
    const next = g.items.filter((i) => i.y < CFG.catchY + CFG.catchDown).sort((a, b) => b.y - a.y);
    const first = next[0];
    let target = g.dog.lane;
    if (first) {
      if (first.kind === 'burger') target = first.lane;
      else if (first.lane === g.dog.lane) target = first.lane === 1 ? 0 : 1;
    }
    if (target !== g.dog.lane) setLane(g, target);
    step(g, DT);
    g.events.length = 0;
  }
  check('es infinito: un bot llega a 600 puntos sin perder', g.state === 'play' && g.score >= 600 && g.misses < CFG.maxMisses);
  check('no se acumulan cosas en pantalla', g.items.length < 12);
  check('hubo bombas y doradas', g.spawned > 80 && g.golds > 0);
}
{
  const v = speedOf(0), v2 = speedOf(5000), i0 = intervalOf(0), i2 = intervalOf(5000);
  check('la dificultad sube y se frena en un tope', speedOf(50) > v && v2 === CFG.vMax && intervalOf(50) < i0 && i2 === CFG.intMin && bombChanceOf(5000) === CFG.bombMax);
  // alcanzable: cruzar 2 columnas lleva menos que el intervalo mínimo
  const cross = Math.log(2 / CFG.reach) / CFG.laneRate;
  check('siempre da el tiempo de cambiar de columna', cross < CFG.intMin * 0.5);
}
{
  // racha y multiplicador
  check('multiplicador: x1, x2 a las 8, tope x4', multOf(0) === 1 && multOf(7) === 1 && multOf(8) === 2 && multOf(16) === 3 && multOf(999) === CFG.multMax);
  const g = createGame(seeded(20)); setLane(g, 1); g.spawnT = 99; g.streak = 8;
  g.items.push({ id: 1, lane: 1, y: CFG.catchY - 30, kind: 'burger', gold: false, rot: 0, spin: 0 });
  for (let i = 0; i < 300; i++) step(g, DT);
  check('con racha x2 la hamburguesa vale 2', g.score === 2 && g.streak === 9);
  g.items.push({ id: 2, lane: 2, y: CFG.ground - 20, kind: 'burger', gold: false, rot: 0, spin: 0 });
  for (let i = 0; i < 60; i++) step(g, DT);
  check('una falla corta la racha', g.streak === 0 && g.misses === 1 && g.events.some((e) => e.t === 'streakLost'));
}
{
  // hielo y papas
  const g = createGame(seeded(21)); setLane(g, 1); g.spawnT = 99; g.misses = 2;
  g.items.push({ id: 1, lane: 1, y: CFG.catchY - 30, kind: 'ice', gold: false, rot: 0, spin: 0 });
  for (let i = 0; i < 300; i++) step(g, DT);
  check('el hielo enlentece la lluvia y no suma', g.slow > 0 && g.score === 0 && g.streak === 0);
  const y0 = 100; g.items.push({ id: 5, lane: 2, y: y0, kind: 'burger', gold: false, rot: 0, spin: 0 }); step(g, DT);
  check('con hielo cae más lento', g.items[0].y - y0 < speedOf(0) * DT * 0.9);
  g.items.push({ id: 2, lane: 1, y: CFG.catchY - 30, kind: 'fries', gold: false, rot: 0, spin: 0 });
  for (let i = 0; i < 300; i++) step(g, DT);
  check('las papas devuelven una vida', g.misses === 1);
  const h = createGame(seeded(22)); h.rng = () => 0.03; // siempre columna 0 y prueba de que sin vidas perdidas no salen papas
  let sawFries = false; setLane(h, 0);
  for (let i = 0; i < 120 * 30 && h.state === 'play'; i++) { step(h, DT); if (h.items.some((x) => x.kind === 'fries')) sawFries = true; h.events.length = 0; }
  check('sin vidas perdidas no salen papas', !sawFries);
}
{
  // banquete: ronda bonus sin bombas ni vidas perdidas, vale doble
  const g = createGame(seeded(23)); setLane(g, 1); g.catches = CFG.feastFirst;
  step(g, DT);
  check('a las 25 atrapadas empieza el banquete', g.feast > 0 && g.events.some((e) => e.t === 'feastStart'));
  g.events.length = 0; g.items.length = 0; g.rng = () => 0.99; // siempre columna 2: no las atrapa
  let guard = 0, bombs = 0;
  while (g.feast > 0 && guard++ < 120 * 12) { step(g, DT); if (g.items.some((x) => x.kind === 'bomb')) bombs++; }
  check('el banquete se termina solo', g.feast === 0 && g.events.some((e) => e.t === 'feastEnd'));
  check('en el banquete no hay bombas ni se pierden vidas', bombs === 0 && g.misses === 0 && g.state === 'play');
  const f = createGame(seeded(24)); setLane(f, 1); f.spawnT = 99; f.feast = 5; f.nextFeast = 999;
  f.items.push({ id: 1, lane: 1, y: CFG.catchY - 30, kind: 'burger', gold: false, rot: 0, spin: 0 });
  for (let i = 0; i < 300; i++) step(f, DT);
  check('en el banquete todo vale doble', f.score === 2);
  const w = createGame(seeded(25)); setLane(w, 1);
  let g2 = 0, feasts = 0; w.rng = seeded(26);
  while (w.state === 'play' && w.score < 800 && g2++ < 120 * 3000) {
    const first = w.items.filter((i) => i.y < CFG.catchY + CFG.catchDown).sort((a, b) => b.y - a.y)[0];
    let target = w.dog.lane;
    if (first) { if (first.kind !== 'bomb') target = first.lane; else if (first.lane === w.dog.lane) target = first.lane === 1 ? 0 : 1; }
    if (target !== w.dog.lane) setLane(w, target);
    step(w, DT); for (const e of w.events) if (e.t === 'feastStart') feasts++; w.events.length = 0;
  }
  check('sigue siendo infinito y hay varios banquetes', w.state === 'play' && w.score >= 800 && feasts >= 3);
}
console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
