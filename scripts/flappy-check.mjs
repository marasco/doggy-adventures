import { createGame, step, flap, hitsPipe, medal, multOf, gapOf, speedOf, CFG } from '../src/games/flappy-dog/flappy.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 120, X = 150;

{
  const g = createGame(seeded(1));
  for (let i = 0; i < 240; i++) step(g, DT, X);
  check('en espera el perro flota y no empieza solo', g.state === 'ready' && g.pipes.length === 0 && g.dog.y > 280 && g.dog.y < 320);
  flap(g);
  check('el primer aleteo arranca la partida', g.state === 'play' && g.dog.vy < 0);
}
{
  const g = createGame(seeded(2));
  flap(g);
  for (let i = 0; i < 120 * 4 && g.state === 'play'; i++) step(g, DT, X);
  check('sin aletear el perro cae y pierde', g.state === 'dead' && g.events.includes('hit'));
  check('muerto no puntúa ni aletea', !flap(g) || g.state === 'dead');
}
{
  // gravedad y aleteo: un aleteo lo sube y después cae
  const g = createGame(seeded(3));
  flap(g); const y0 = g.dog.y;
  for (let i = 0; i < 30; i++) step(g, DT, X);
  check('un aleteo sube al perro', g.dog.y < y0);
  for (let i = 0; i < 40; i++) step(g, DT, X);
  check('y después cae', g.dog.vy > 0);
}
{
  // pilares: aparecen, se separan y los huecos son alcanzables
  const g = createGame(seeded(4));
  flap(g);
  g.dog.y = 300;
  let maxShift = 0, prev = null;
  for (let i = 0; i < 120 * 60 && g.state === 'play'; i++) {
    g.dog.y = 300; g.dog.vy = 0; // dios: el perro queda quieto para mirar el nivel
    step(g, DT, X);
    for (const p of g.pipes) { if (prev !== null && p.gapY !== prev.y && p.x > prev.x) { maxShift = Math.max(maxShift, Math.abs(p.gapY - prev.y)); } }
    const last = g.pipes[g.pipes.length - 1]; if (last) prev = { x: last.x - 1, y: last.gapY };
  }
  check('aparecen pilares', g.pipes.length > 0);
  check('cada hueco queda dentro de la pantalla', g.pipes.every((p) => p.gapY - p.gap / 2 >= CFG.gapMargin - 1 && p.gapY + p.gap / 2 <= CFG.ground - CFG.gapMargin + 1));
  check('un hueco no se corre más de lo posible respecto del anterior', maxShift <= CFG.maxShift + 1);
}
{
  // un bot que apunta al centro del hueco pasa muchos pilares; hay puntos y huesos
  const g = createGame(seeded(5));
  flap(g);
  let guard = 0;
  while (g.state === 'play' && g.score < 400 && guard++ < 120 * 4000) {
    const nxt = g.pipes.find((p) => p.x + CFG.pipeW / 2 > X - CFG.dogR);
    const target = nxt ? nxt.gapY + 22 : 300;
    if (g.dog.y > target && g.dog.vy > -80) flap(g);
    step(g, DT, X);
  }
  check('es infinito: un bot llega a 400 pilares sin que se acabe', g.state === 'play' && g.score >= 400);
  check('los pilares siguen generándose y no se acumulan', g.pipes.length > 0 && g.pipes.length < 10);
  check('hay huesos recogibles', g.bones > 0);
  check('la dificultad sube: más rápido y hueco más chico', speedOf(30) > speedOf(0) && gapOf(30) < gapOf(0) && gapOf(5000) === CFG.gapMin && speedOf(5000) === CFG.speedMax);
}
{
  const p = { x: 300, gapY: 300, gap: 160 };
  check('colisión: dentro del hueco no toca', !hitsPipe(p, 300, 300));
  check('colisión: pegado al pilar de arriba toca', hitsPipe(p, 300, 300 - 80 - 10));
  check('colisión: pegado al pilar de abajo toca', hitsPipe(p, 300, 300 + 80 + 10));
  check('colisión: lejos del pilar no toca', !hitsPipe(p, 100, 10));
}
{
  // racha: pasar por el medio sube el multiplicador; pasar rasante la corta
  const g = createGame(seeded(8)); flap(g);
  let perfects = 0, lost = 0, guard = 0;
  while (g.state === 'play' && g.score < 12 && guard++ < 120 * 600) {
    const nxt = g.pipes.find((p) => p.x + CFG.pipeW / 2 > X - CFG.dogR);
    const target = nxt ? nxt.gapY + 22 : 300;
    if (g.dog.y > target && g.dog.vy > -80) flap(g);
    step(g, DT, X);
    for (const e of g.events) { if (e.t === 'perfect') perfects++; if (e.t === 'streakLost') lost++; }
    g.events.length = 0;
  }
  check('un bot por el medio encadena pasadas perfectas', perfects >= 6 && g.bestStreak >= 4);
  check('multiplicador: x1, x2 a las 3, tope x4', multOf(0) === 1 && multOf(3) === 2 && multOf(6) === 3 && multOf(99) === CFG.multMax);
}
{
  // escudo: absorbe un golpe contra pilar, queda invulnerable un rato y se gasta
  const g = createGame(seeded(9)); flap(g);
  g.shield = true; g.pipes.push({ x: X, gapY: 100, gap: 120, passed: false, bone: false, boneTaken: false, shield: false, shieldTaken: false, extra: [] });
  g.dog.y = 400; g.dog.vy = 0; step(g, DT, X);
  check('con escudo el golpe no mata, lo rompe', g.state === 'play' && !g.shield && g.events.includes('shieldBreak') && g.inv > 0);
  for (let i = 0; i < 20; i++) { g.dog.y = 400; g.dog.vy = 0; step(g, DT, X); }
  check('invulnerable mientras dura', g.state === 'play');
  const h = createGame(seeded(9)); flap(h);
  h.pipes.push({ x: X, gapY: 100, gap: 120, passed: false, bone: false, boneTaken: false, shield: false, shieldTaken: false, extra: [] });
  h.dog.y = 400; h.dog.vy = 0; step(h, DT, X);
  check('sin escudo el mismo golpe mata', h.state === 'dead');
  // el piso con escudo rebota
  const f = createGame(seeded(10)); flap(f); f.shield = true; f.dog.y = CFG.ground - 5; f.dog.vy = 300; step(f, DT, X);
  check('el escudo rebota contra el piso', f.state === 'play' && f.dog.vy < 0 && !f.shield);
}
{
  // se ven escudos y pilares bonus, y recoger el escudo lo activa
  const g = createGame(seeded(11)); flap(g);
  let sawShield = false, sawBonus = false, picked = false, guard = 0;
  while (g.state === 'play' && g.score < 120 && guard++ < 120 * 2000) {
    const nxt = g.pipes.find((p) => p.x + CFG.pipeW / 2 > X - CFG.dogR);
    const target = nxt ? nxt.gapY + 22 : 300;
    if (g.dog.y > target && g.dog.vy > -80) flap(g);
    step(g, DT, X);
    if (g.pipes.some((p) => p.shield)) sawShield = true;
    if (g.pipes.some((p) => p.bonus && p.extra.length === 3)) sawBonus = true;
    if (g.events.includes('shield')) picked = true;
    g.events.length = 0;
  }
  check('aparecen escudos y pilares bonus', sawShield && sawBonus);
  check('el bot recoge algún escudo', picked);
}
check('medallas', medal(5) === null && medal(10) === 'bronze' && medal(25) === 'silver' && medal(30) === 'gold' && medal(99) === 'platinum');

console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
