import { createGame, step, doPass, doShoot, tackle, pickPass, minute, result, reward, CFG, POSITIONS, inBox, OBJECTIVES, objectiveDone, baseReward } from '../src/games/futbol/futbol.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// un "jugador" automático: lleva la pelota al arco, pasa si lo presionan y patea de cerca
function autoInput(g) {
  const c = g.ctrl, b = g.ball, inp = { dx: 0, dy: 0, pass: false, shoot: false, tackle: false, switch: false };
  if (!c) return inp;
  if (b.owner === c) {
    const dGoal = CFG.L - c.x;
    inp.dx = 1; inp.dy = (30 - c.y) / 30;
    if (dGoal < 28 || (g.state === 'set' && g.restart?.type === 'penalty')) inp.shoot = true;
    else if (g.state === 'set' && g.stateT > 0.8) inp.pass = true;
    else if (g.rng() < 0.01) inp.pass = true;
  } else {
    const t = b.owner || b;
    inp.dx = t.x - c.x; inp.dy = t.y - c.y; inp.tackle = true;
  }
  return inp;
}

{
  const g = createGame({ rng: seeded(1) });
  check('hay 11 jugadores por equipo', g.players.filter((p) => p.team === 'dog').length === 11 && g.players.filter((p) => p.team === 'cat').length === 11);
  check('cada equipo tiene 1 arquero, 4 defensores, 4 medios y 2 delanteros', ['dog', 'cat'].every((t) => ['gk', 'def', 'mid', 'fwd'].map((r) => g.players.filter((p) => p.team === t && p.role === r).length).join() === '1,4,4,2'));
  check('empezás con la pelota y la controlás', g.ball.owner === g.ctrl && g.ctrl.team === 'dog');
}
for (const pos of POSITIONS) {
  const g = createGame({ position: pos, rng: seeded(2) });
  check(`elegir ${pos}: empezás controlando a un ${pos} con la pelota`, g.ctrl.role === pos && g.ball.owner === g.ctrl);
}
{
  // pasar: pasás a controlar al que la recibe
  const g = createGame({ position: 'mid', rng: seeded(3) });
  step(g, 0.5);
  const from = g.ctrl;
  g.players.filter((q) => q.team === 'cat').forEach((q) => { q.x = 80; q.y = 58; q.vx = q.vy = 0; });
  doPass(g, from, 1, 0);
  const target = g.ctrl;
  check('después del pase controlás a otro jugador', target !== from && target.team === 'dog');
  for (let i = 0; i < 120 && g.ball.owner !== target; i++) step(g, 1 / 60);
  check('el receptor llega a la pelota y la tiene', g.ball.owner === target);
}
{
  // pase a un compañero elegido a mano (decisión de 5 s) y tiro con la mira elegida
  const g = createGame({ position: 'mid', rng: seeded(5) });
  for (let i = 0; i < 30; i++) step(g, 1 / 60);
  const from = g.ctrl;
  g.players.filter((q) => q.team === 'cat').forEach((q) => { q.x = 80; q.y = 58; q.vx = q.vy = 0; });
  const mate = g.players.find((q) => q.team === 'dog' && q !== from && q.role === 'def');
  step(g, 1 / 60, { pass: true, dx: 1, dy: 0, passTo: mate });
  check('pase elegido: pasa a controlar al compañero elegido', g.ctrl === mate && g.ball.receiver === mate.id);
  const g2 = createGame({ position: 'fwd', rng: () => 0.5 });
  for (let i = 0; i < 30; i++) step(g2, 1 / 60);
  const sh = g2.ctrl; sh.x = 80; sh.y = 30; g2.ball.x = sh.x + 1.35; g2.ball.y = sh.y;
  step(g2, 1 / 60, { shoot: true, aim: -0.85 });
  check('tiro con mira: la pelota sale hacia el palo elegido', g2.ball.vy < -0.5 && g2.ball.vx > 20);
}
{
  // pase hacia adelante prefiere al compañero que está adelante
  const g = createGame({ position: 'mid', rng: seeded(4) });
  const p = g.ctrl;
  const { target } = pickPass(g, p, 1, 0);
  check('pasando hacia la derecha elegís un compañero más adelantado', target && target.x > p.x);
}
{
  // gol
  const g = createGame({ position: 'fwd', rng: seeded(5) });
  step(g, 0.5);
  const p = g.ctrl; p.x = 90; p.y = 30; g.ball.x = 91; g.ball.y = 30;
  g.players.filter((q) => q.team === 'cat' && q.role === 'gk').forEach((q) => { q.y = 5; });
  g.rng = () => 0.5;
  doShoot(g, p, 0);
  for (let i = 0; i < 200 && g.state === 'play'; i++) step(g, 1 / 60);
  check('un tiro al medio con el arquero corrido es gol de los perros', g.score.dog === 1 && g.state === 'goal');
  for (let i = 0; i < 170; i++) step(g, 1 / 60);
  check('tras el gol saca el centro el equipo que lo recibió (gatos)', g.state === 'set' && g.restart?.type === 'kickoff' && g.restart.team === 'cat');
}
{
  // falta por la espalda → tiro libre para el que la recibió
  let fouls = 0, frees = 0;
  for (let s = 0; s < 40; s++) {
    const g = createGame({ position: 'mid', rng: seeded(100 + s) });
    step(g, 0.5);
    const o = g.ctrl; o.x = 50; o.y = 30; o.f = 0;
    const a = g.players.find((q) => q.team === 'cat' && q.role === 'mid'); a.x = 48.5; a.y = 30; a.tackleCd = 0; a.stun = 0;
    g.ball.x = o.x + 1.35; g.ball.y = 30;
    tackle(g, a, o);
    if (g.events.some((e) => e.name === 'foul')) { fouls++; if (g.state === 'set' && g.restart.type === 'free' && g.restart.team === 'dog') frees++; }
  }
  check('tacleando por la espalda se cobra falta casi siempre', fouls >= 15 && fouls <= 38);
  check('cada falta es un tiro libre para el equipo del que la sufrió', frees === fouls);
}
{
  // falta en el área propia: penal
  const g = createGame({ position: 'mid', rng: () => 0.01 });
  step(g, 0.5);
  const o = g.ctrl; o.x = 90; o.y = 30; o.f = 0; g.ball.x = 91.35; g.ball.y = 30;
  const a = g.players.find((q) => q.team === 'cat' && q.role === 'def'); a.x = 88.5; a.y = 30; a.tackleCd = 0;
  tackle(g, a, o);
  check('falta de un gato en su área: penal para los perros', g.state === 'set' && g.restart.type === 'penalty' && g.restart.team === 'dog' && g.ball.x > 85);
  const near = g.players.filter((q) => q !== g.restart.taker && q.role !== 'gk' && inBox('cat', q.x, q.y));
  check('en el penal nadie más está dentro del área', near.length === 0);
}
{
  // tarjetas: la tercera falta del mismo jugador es roja
  const g = createGame({ position: 'mid', rng: () => 0.01 });
  const a = g.players.find((q) => q.team === 'cat' && q.role === 'mid');
  let o;
  for (let i = 0; i < 3; i++) {
    g.state = 'play'; g.restart = null;
    o = g.players.find((q) => q.team === 'dog' && q.role === 'mid' && !q.out);
    o.x = 50; o.y = 20; o.f = 0; a.x = 48.5; a.y = 20; a.tackleCd = 0; a.stun = 0; g.ball.owner = o;
    tackle(g, a, o);
  }
  check('3 faltas del mismo jugador: expulsado', a.out && g.events.some((e) => e.name === 'card' && e.card === 'red'));
}
{
  // pelota afuera: lateral y saque de arco
  const g = createGame({ position: 'mid', rng: seeded(7) });
  step(g, 0.5); g.state = 'play'; g.restart = null;
  const o = g.ctrl; g.ball.owner = null; g.ball.x = 40; g.ball.y = 59.5; g.ball.vx = 0; g.ball.vy = 12; g.ball.last = 'dog';
  o.x = 5; o.y = 5; g.players.forEach((q) => { if (q !== o) { q.x = 50; q.y = 5; } });
  step(g, 0.1);
  check('pelota por la banda: lateral para el otro equipo', g.state === 'set' && g.restart.type === 'throw' && g.restart.team === 'cat');
}
{
  const g = createGame({ position: 'mid', rng: seeded(8) });
  step(g, 0.5); g.state = 'play'; g.restart = null;
  g.ball.owner = null; g.ball.x = 99; g.ball.y = 50; g.ball.vx = 20; g.ball.vy = 0; g.ball.last = 'dog';
  g.players.forEach((q) => { q.x = 30; q.y = 5; });
  for (let i = 0; i < 12 && g.state === 'play'; i++) step(g, 0.05);
  check('la tira afuera un perro atacando: saque de arco de los gatos', g.state === 'set' && g.restart.type === 'goalkick' && g.restart.team === 'cat' && g.ball.owner?.role === 'gk');
}
{
  // el arquero no pierde la pelota por un tacle
  const g = createGame({ position: 'mid', rng: () => 0.9 });
  for (let i = 0; i < 30; i++) step(g, 1 / 60);
  const gk = g.players.find((q) => q.team === 'cat' && q.role === 'gk'), d = g.ctrl;
  g.state = 'play'; g.restart = null; g.ball.owner = gk; gk.x = 94; gk.y = 30; d.x = 92; d.y = 30; d.tackleCd = 0; d.stun = 0;
  check('tacle al arquero: no se le saca la pelota', tackle(g, d, gk) === false && g.ball.owner === gk);
}
{
  // llevarse la pelota por la banda: lateral para el otro equipo
  const g = createGame({ position: 'mid', rng: seeded(21) });
  for (let i = 0; i < 30; i++) step(g, 1 / 60);
  g.state = 'play'; g.restart = null;
  const o = g.ctrl; g.players.forEach((q) => { if (q !== o) { q.x = 40; q.y = 10; q.vx = q.vy = 0; } });
  o.x = 60; o.y = 59.8; o.f = Math.PI / 2; g.ball.owner = o;
  step(g, 1 / 60, { dx: 0, dy: 1 });
  check('sacar la pelota por la banda gambeteando: lateral para los gatos', g.state === 'set' && g.restart.type === 'throw' && g.restart.team === 'cat');
}
{
  // por la línea de fondo, fuera del arco: saque de arco del rival (el que la sacó es el atacante)
  const g = createGame({ position: 'mid', rng: seeded(22) });
  for (let i = 0; i < 30; i++) step(g, 1 / 60);
  g.state = 'play'; g.restart = null;
  const o = g.ctrl; g.players.forEach((q) => { if (q !== o) { q.x = 40; q.y = 50; q.vx = q.vy = 0; } });
  o.x = 99.2; o.y = 10; o.f = 0; g.ball.owner = o;
  step(g, 1 / 60, { dx: 1, dy: 0 });
  check('sacarla por el fondo gambeteando: saque de arco de los gatos', g.state === 'set' && g.restart.type === 'goalkick' && g.restart.team === 'cat');
}
// partidos completos con jugador automático
let goalsDog = 0, goalsCat = 0, finished = 0, saves = 0, fouls = 0, nan = false, outOfField = false, gkOut = false;
for (let seed = 1; seed <= 8; seed++) {
  const g = createGame({ position: POSITIONS[seed % 4], rng: seeded(seed * 77) });
  let steps = 0;
  while (!g.over && steps < 60 * 60 * 5) {
    step(g, 1 / 60, autoInput(g)); steps++;
    for (const p of g.players) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) nan = true;
    if (!Number.isFinite(g.ball.x) || !Number.isFinite(g.ball.y)) nan = true;
    if (g.state === 'play' && (g.ball.x < -3 || g.ball.x > 103 || g.ball.y < -3 || g.ball.y > 63)) outOfField = true;
    if (g.players.some((q) => q.role === 'gk' && !inBox(q.team, q.x, q.y))) gkOut = true;
    if (g.players.some((p) => !p.out && (p.x < 0 || p.x > CFG.L || p.y < 0 || p.y > CFG.W))) outOfField = true;
  }
  if (g.over) finished++;
  goalsDog += g.score.dog; goalsCat += g.score.cat; fouls += g.stats.fouls.dog + g.stats.fouls.cat;
  saves += g.events.filter((e) => e.name === 'save').length;
  g.events.length = 0;
}
check('8 partidos completos terminan solos', finished === 8);
check('nada se vuelve NaN', !nan);
check('nadie ni la pelota (en juego) se sale de la cancha', !outOfField);
check('los arqueros nunca salen de su área', !gkOut);
console.log(`       goles perros ${goalsDog} · gatos ${goalsCat} · atajadas ${saves} · faltas ${fouls} (8 partidos, perros automáticos)`);
check('se meten goles pero no una goleada absurda', goalsDog + goalsCat >= 4 && (goalsDog + goalsCat) / 8 <= 16);
check('los gatos también atacan', goalsCat >= 1 || saves >= 4);
{
  const g = createGame({ position: 'mid', rng: seeded(9) });
  g.score.dog = 2; g.score.cat = 1;
  check('ganar paga 40, empatar 15, perder 5', (g.score.dog = 2, reward(g) === CFG.rewardWin) && (g.score.cat = 2, reward(g) === CFG.rewardDraw) && (g.score.cat = 3, reward(g) === CFG.rewardLose) && result(g) === 'lose');
  check('el reloj marca 0 al principio', minute(g) === 0);
}
// ---------- novedades: racha de pases, pelota de fuego, objetivo, bonus ----------
{
  const g = createGame({ position: 'mid', rng: seeded(11), objective: 'combo', weather: 'clear' });
  check('el partido arranca sin racha, sin fuego y sin monedas extra', g.combo.dog === 0 && !g.fire && g.bonus === 0 && !g.objective.done);
  check('el objetivo y el clima se pueden fijar', g.objective.id === 'combo' && g.weather === 'clear' && OBJECTIVES.includes(g.objective.id));
  const evs = [];
  // simulo 4 pases seguidos entre perros: cada recepción de un pase suma
  step(g, 0.5);
  g.players.filter((q) => q.team === 'cat').forEach((q) => { q.x = 90; q.y = 58; q.vx = q.vy = 0; q.think = 99; });
  for (let i = 0; i < 4 && !g.over; i++) {
    const from = g.ctrl;
    if (g.ball.owner !== from) break;
    g.state = 'play';
    from.x = 30; from.y = 30;
    const mate = g.players.find((q) => q.team === 'dog' && q !== from && q.role !== 'gk');
    mate.x = 40; mate.y = 30; mate.vx = mate.vy = 0;
    g.players.forEach((q) => { if (q.team === 'dog' && q !== from && q !== mate) { q.x = 10; q.y = 5; q.vx = q.vy = 0; q.think = 99; } });
    doPass(g, from, 1, 0, mate);
    for (let k = 0; k < 120 && g.ball.owner !== mate; k++) { step(g, 0.02); evs.push(...g.events); g.events.length = 0; }
  }
  check('4 pases seguidos: racha 4 y se enciende la pelota de fuego', g.combo.dog === 4 && g.fire && evs.some((e) => e.name === 'fire'));
  check('al tercer pase salta el evento "combo" (y paga al múltiplo de 3)', evs.some((e) => e.name === 'combo' && e.n === 3 && e.coins === CFG.bonus.combo) && g.bonus === CFG.bonus.combo);
  const c = g.ctrl; c.x = 80; c.y = 30; g.state = 'play';
  doShoot(g, c, 0);
  check('el tiro con la pelota de fuego sale más rápido y gasta el fuego', !g.fire && g.ball.fire && Math.hypot(g.ball.vx, g.ball.vy) > CFG.shot * 1.05);
  g.maxCombo = 5; step(g, 0.01);
  g.ball.fire = false;
}
{
  const g = createGame({ position: 'mid', rng: seeded(12), objective: 'goals', weather: 'rain' });
  check('clima fijable (lluvia)', g.weather === 'rain');
  g.score.dog = 1; check('objetivo "2 goles" sin cumplir con 1 gol', !objectiveDone(g));
  g.score.dog = 2; check('objetivo "2 goles" cumplido con 2', objectiveDone(g));
  const g2 = createGame({ rng: seeded(13), objective: 'clean' });
  check('"valla invicta" solo se evalúa al final', !objectiveDone(g2) && objectiveDone(g2, true));
  g2.score.cat = 1; check('"valla invicta" falla si te hacen gol', !objectiveDone(g2, true));
  const g3 = createGame({ rng: seeded(14), objective: 'shots' }); g3.stats.shots.dog = 4;
  check('objetivo "4 tiros" cumplido', objectiveDone(g3));
}
{
  // goles: triplete y golazo pagan; todo en la recompensa
  const g = createGame({ position: 'mid', rng: seeded(15), objective: 'goals' });
  const evs = [];
  const score = () => { g.combo.dog = 0; g.ball.fire = false; g.state = 'play'; g.ball.x = CFG.L - 1; g.ball.y = 30; g.ball.vx = 40; g.ball.vy = 0; g.ball.owner = null; g.ball.last = 'dog'; g.ball.shot = true; g.ball.receiver = null;
    g.players.forEach((q) => { if (q.team === 'cat') { q.x = 60; q.y = 5; q.stun = 5; } });
    for (let k = 0; k < 30 && g.state === 'play'; k++) { step(g, 0.02); evs.push(...g.events); g.events.length = 0; } };
  for (let i = 0; i < 3; i++) { score(); g.state = 'play'; g.stateT = 0; }
  check('tres goles: triplete (+5) y objetivo cumplido (+10)', g.score.dog === 3 && evs.some((e) => e.name === 'hattrick') && g.objective.done && g.bonus >= CFG.bonus.hattrick + CFG.bonus.objective);
  g.score.cat = 0;
  check('la recompensa suma el bonus a la base', reward(g) === baseReward(g) + g.bonus && reward(g) > CFG.rewardWin);
  const f = createGame({ rng: seeded(16), objective: 'combo' });
  f.combo.dog = 3; f.ball.fire = false;
  f.ball.x = CFG.L - 1; f.ball.y = 30; f.ball.vx = 40; f.ball.vy = 0; f.ball.owner = null; f.ball.last = 'dog'; f.state = 'play'; f.ball.shot = true;
  f.players.forEach((q) => { if (q.team === 'cat') { q.x = 60; q.y = 5; q.stun = 5; } });
  const e2 = []; for (let k = 0; k < 30 && f.state === 'play'; k++) { step(f, 0.02); e2.push(...f.events); f.events.length = 0; }
  check('gol con racha de 3 o más: golazo (+3)', e2.some((e) => e.name === 'golazo') && f.bonus === CFG.bonus.golazo);
}
console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
