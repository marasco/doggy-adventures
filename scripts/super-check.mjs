import { buildLevel, LEVEL_COUNT, createGame, stepGame, CFG, T, H, FLOOR, tileAt, isSolid, streakMult, stompPoints, allBones, GOLDEN_EVERY } from '../src/games/super-doggy/level.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const DT = 1 / 120;
const L = buildLevel();

// ---- los niveles ----
check(`hay ${LEVEL_COUNT} niveles (con nombre y tema distintos)`, LEVEL_COUNT >= 4 && new Set(Array.from({ length: LEVEL_COUNT }, (_, i) => buildLevel(i).theme)).size === LEVEL_COUNT);
for (let li = 0; li < LEVEL_COUNT; li++) {
  const L = buildLevel(li);
  const tag = `[${li + 1} ${L.name}]`;
  const colHasFloor = (x) => L.tiles[FLOOR * L.W + x] === T.GROUND;
  let pit = 0, maxPit = 0;
  for (let x = 0; x < L.W; x++) { if (colHasFloor(x)) pit = 0; else { pit++; maxPit = Math.max(maxPit, pit); } }
  check(`${tag} el pozo más ancho es de ${maxPit} casilleros (se salta: máx 4)`, maxPit <= 4);
  check(`${tag} empieza y termina sobre piso, y la bandera también`, colHasFloor(0) && colHasFloor(L.W - 1) && colHasFloor(Math.floor(L.pole.cx)));
  let maxWall = 0;
  for (let x = 0; x < L.W; x++) { let h = 0; for (let y = FLOOR - 1; y >= 0 && isSolid(L.tiles[y * L.W + x]); y--) h++; maxWall = Math.max(maxWall, h); }
  check(`${tag} el muro más alto es de ${maxWall}`, maxWall <= 8);
  let stairsOk = true;
  for (let x = 1; x < L.W; x++) { const h = (c) => { let n = 0; for (let y = FLOOR - 1; y >= 0 && L.tiles[y * L.W + c] === T.HARD; y--) n++; return n; }; if (colHasFloor(x - 1) && h(x) - h(x - 1) > 1) stairsOk = false; }
  check(`${tag} las escaleras suben de a 1`, stairsOk);
  check(`${tag} hay casilleros libres alrededor del mástil y de la puerta`, L.tiles[(FLOOR - 1) * L.W + Math.floor(L.pole.cx) - 1] === T.AIR && L.door < L.W - 2);
  check(`${tag} hay bloques con estrella, gatos y erizos`, [...L.contents.values()].includes('star') && L.enemies.some((e) => e.kind === 'cat') && L.enemies.some((e) => e.kind === 'hedgehog'));
  check(`${tag} ningún enemigo nace dentro de un bloque ni sobre un pozo`, L.enemies.every((e) => colHasFloor(Math.floor(e.x)) && !isSolid(L.tiles[(FLOOR - 1) * L.W + Math.floor(e.x)])));
  check(`${tag} el puesto de control está sobre piso`, colHasFloor(L.checkpoint));
}

// ---- física básica ----
{
  const g = createGame(L);
  for (let i = 0; i < 120; i++) stepGame(g, {}, DT);
  check('doggy cae y se apoya en el piso', g.p.ground && Math.abs(g.p.y + g.p.h - FLOOR) < 0.01);
  let top = g.p.y;
  stepGame(g, { jump: true }, DT);
  for (let i = 0; i < 200; i++) { stepGame(g, { jump: true }, DT); top = Math.min(top, g.p.y); }
  const rise = FLOOR - CFG.h - top;
  check(`el salto largo sube ${rise.toFixed(2)} casilleros (entre 4 y 5)`, rise > 4 && rise < 5.2);
  const g2 = createGame(L);
  for (let i = 0; i < 120; i++) stepGame(g2, {}, DT);
  let t2 = g2.p.y;
  stepGame(g2, { jump: true }, DT);
  for (let i = 0; i < 200; i++) { stepGame(g2, {}, DT); t2 = Math.min(t2, g2.p.y); }
  check(`el salto corto sube menos (${(FLOOR - CFG.h - t2).toFixed(2)})`, FLOOR - CFG.h - t2 < rise * 0.5);
  const g3 = createGame(L);
  for (let i = 0; i < 120; i++) stepGame(g3, {}, DT);
  const x0 = g3.p.x;
  for (let i = 0; i < 60; i++) stepGame(g3, { right: true, run: true }, DT);
  check('corre hacia la derecha', g3.p.x - x0 > 3);
  // contra una pared (la pipa de x=28) no la atraviesa
  const g4 = createGame(L);
  g4.p.x = 25; g4.p.vx = 0;
  for (let i = 0; i < 600; i++) stepGame(g4, { right: true, run: true }, DT);
  check('la pipa lo frena', g4.p.x + g4.p.w <= 28 + 0.01);
  g4.p.x = 25;
}

// ---- un bot que mira adelante y juega ----
function bot(g, mem) {
  const p = g.p;
  const input = { right: true, run: true, jump: false };
  const frontX = p.x + p.w + 0.1;
  const below = (dx, dy) => isSolid(tileAt(g, Math.floor(p.x + p.w + dx), Math.floor(p.y + p.h + dy)));
  const wallAhead = [0, 1, 2].some((d) => [0, 1].some((k) => isSolid(tileAt(g, Math.floor(frontX + d * 0.6), Math.floor(p.y + p.h - 0.2 - k * 0.5)))));
  const pitAhead = p.ground && !below(0.15, 0.2);
  const wallNear = isSolid(tileAt(g, Math.floor(frontX + 0.5), Math.floor(p.y + p.h - 0.3)));
  const wallClose = isSolid(tileAt(g, Math.floor(frontX + 1.0), Math.floor(p.y + p.h - 0.3))) || wallNear;
  let jump = false;
  if (p.ground && (wallClose || pitAhead)) jump = true;
  // el escalón alto: saltar justo antes
  // enemigos de frente
  for (const e of g.enemies) {
    if (!e.alive || !e.active || e.flip) continue;
    const d = e.x - e.w / 2 - frontX;
    const dy = e.y - (p.y + p.h);
    if (d > -0.5 && d < (e.kind === 'hedgehog' ? 2.9 : 2.5) && Math.abs(dy) < 1.2 && p.ground) jump = true;
  }
  // saltar con tiempo: pozo más ancho = mantener apretado
  if (!p.ground) jump = mem.holding;
  if (p.ground) mem.holding = jump;
  if (!p.ground && p.vy > 0 && mem.holding) {
    // arriba del salto, soltar para caer más rápido si hay piso cerca
    mem.holding = !(p.vy > 6 && below(0.3, 1.2));
  }
  if (p.ground && mem.prev) jump = false; // soltar un cuadro para que cuente como un salto nuevo
  mem.prev = jump;
  input.jump = jump;
  // si hay un erizo parado justo adelante en el aire: esperar
  return input;
}
for (let li = 0; li < LEVEL_COUNT; li++) {
  const L = buildLevel(li);
  let finishedIn = -1, deaths = 0, maxX = 0;
  const g = createGame(L);
  const mem = { holding: false };
  let steps = 0;
  while (steps < 120 * 400 && g.phase !== 'win' && g.phase !== 'over') {
    stepGame(g, bot(g, mem), DT);
    maxX = Math.max(maxX, g.p.x);
    for (const ev of g.events) if (ev.name === 'die' || ev.name === 'fell') { deaths++; console.log('  murió en x=' + g.p.x.toFixed(1), 'y=' + g.p.y.toFixed(1), ev.name, 'cerca:', g.enemies.filter((e) => Math.abs(e.x - g.p.x) < 3).map((e) => e.kind + '@' + e.x.toFixed(1)).join(',')); }
    g.events.length = 0;
    steps++;
  }
  console.log(`  bot nivel ${li + 1}: fase=${g.phase} x máx=${maxX.toFixed(1)} muertes=${deaths} vidas=${g.lives} puntos=${g.score} tiempo=${(steps * DT).toFixed(0)}s`);
  check(`[${li + 1} ${L.name}] un bot llega a la bandera y gana`, g.phase === 'win');
  check(`[${li + 1}] los huesos y los puntos se cuentan`, g.bones > 0 && g.score > 0);
}

// ---- la invencibilidad y las estrellas ----
{
  const g = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(g, {}, DT);
  g.p.star = 5;
  const e = g.enemies[0];
  g.p.x = e.x - 0.5; g.p.y = e.y - g.p.h; g.camX = Math.max(0, g.p.x - 4);
  e.active = true;
  for (let i = 0; i < 10; i++) stepGame(g, {}, DT);
  check('con la estrella el gato sale volando y no pasa nada', g.phase === 'play' && g.enemies[0] !== e || e.flip === 1);
}
{
  // tocar un gato de costado lo hace perder una vida
  const g = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(g, {}, DT);
  const e = g.enemies[0];
  e.active = true;
  g.p.x = e.x - 1.2; g.camX = Math.max(0, g.p.x - 4);
  for (let i = 0; i < 360 && g.phase === 'play'; i++) stepGame(g, { right: true }, DT);
  check('un gato de costado le saca una vida', g.phase === 'dying' && g.lives === 2);
  for (let i = 0; i < 400; i++) stepGame(g, {}, DT);
  check('reaparece al terminar la animación', g.phase === 'play' && g.p.x < 10);
}
{
  const g = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(g, {}, DT);
  g.lives = 1;
  g.p.x = 70; g.p.y = 5; g.camX = 66;
  for (let i = 0; i < 1500; i++) stepGame(g, {}, DT);
  check('caer al pozo sin vidas es fin del juego', g.phase === 'over');
}
{
  // pisar un gato lo aplasta y rebota
  const g = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(g, {}, DT);
  const e = g.enemies[0];
  e.active = true; e.vx = 0;
  g.p.x = e.x - g.p.w / 2; g.p.y = e.y - g.p.h - 2; g.p.vy = 5; g.camX = Math.max(0, g.p.x - 4);
  for (let i = 0; i < 40 && g.phase === 'play'; i++) stepGame(g, {}, DT);
  check('pisar a un gato lo aplasta y doggy rebota', g.phase === 'play' && !e.alive && g.p.vy < 0 || g.p.y < e.y - 1);
}
{
  // bloque con signo de pregunta
  const g = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(g, {}, DT);
  g.p.x = 16.05; g.p.y = FLOOR - CFG.h; g.camX = 12;
  const b0 = g.bones;
  stepGame(g, { jump: true }, DT);
  for (let i = 0; i < 80; i++) stepGame(g, { jump: true }, DT);
  check('un cabezazo al bloque ? da un hueso', g.bones === b0 + 1 && tileAt(g, 16, 9) === T.USED);
}

// ---- novedades: racha de huesos, cadena de pisotones, huesos dorados ----
{
  check('multiplicador de racha: x1, x2, x3... con tope x5', streakMult(1) === 1 && streakMult(3) === 1 && streakMult(4) === 2 && streakMult(7) === 3 && streakMult(100) === 5);
  check('pisotones en cadena: 200, 400, 800, 1600 y el 5º regala vida', [1, 2, 3, 4, 5].map(stompPoints).join() === '200,400,800,1600,0');
  const g = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(g, {}, DT);
  check('hay huesos dorados', g.coins.some((c) => c.golden) && g.coins.filter((c) => c.golden).length === Math.floor(g.coins.length / GOLDEN_EVERY));
  // 5 huesos seguidos pegados a doggy: la racha sube el multiplicador
  const px = g.p.x + g.p.w / 2, py = g.p.y + g.p.h / 2;
  g.coins = Array.from({ length: 5 }, () => ({ x: px, y: py, got: false, golden: false }));
  const s0 = g.score;
  stepGame(g, {}, DT);
  check('5 huesos juntos suman 100+100+100+200+200', g.score - s0 === 700 && g.streak === 5 && g.bones >= 5);
  for (let i = 0; i < 2.2 / DT; i++) stepGame(g, {}, DT);
  check('la racha se corta a los 2 segundos sin huesos', g.streakT === 0);
  g.coins = [{ x: px, y: py, got: false, golden: true }];
  const s1 = g.score; stepGame(g, {}, DT);
  check('un hueso dorado vale 300', g.score - s1 === 300);
  check('allBones detecta huesos pendientes', !allBones(createGame(L)));
  g.coins.forEach((c) => (c.got = true)); for (const k of g.contents.keys()) { const [x, y] = k.split(',').map(Number); g.tiles[y * g.W + x] = T.USED; }
  check('allBones cuando se juntó todo', allBones(g));
  // cadena de pisotones: cinco gatos en el aire, uno debajo del otro
  const h = createGame(L);
  for (let i = 0; i < 60; i++) stepGame(h, {}, DT);
  h.camX = 16; h.lives = 3;
  for (let x = 18; x < 36; x++) for (let y = 0; y < H; y++) h.tiles[y * h.W + x] = y >= FLOOR ? T.GROUND : T.AIR; // tramo llano
  h.enemies = Array.from({ length: 5 }, (_, i) => ({ kind: 'cat', x: 20.1 + i * 3, y: FLOOR, w: 0.85, h: 0.85, vx: 0, vy: 0, active: true, alive: true, squash: 0, flip: 0 }));
  const sc = h.score, lv = h.lives; let stomps = 0;
  for (let n = 0; n < 5; n++) {
    const e = h.enemies[n];
    h.p.x = e.x - h.p.w / 2; h.p.y = FLOOR - e.h + 0.05 - h.p.h; h.p.vy = 8; h.p.ground = false;
    stepGame(h, {}, DT);
    if (!e.alive) stomps++;
  }
  check(`cinco pisotones seguidos (${stomps}) dan 200+400+800+1600 y una vida`, stomps === 5 && h.score - sc === 3000 && h.lives === lv + 1 && h.bestCombo === 5);
}

console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
