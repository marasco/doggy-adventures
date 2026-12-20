import { createMatch, record, decided, suddenDeath, resolve, catShot, catKeeper, reward, CFG, DIRS, good, nextStreak, streakCoins, pickGold, isGold, objectiveDone, pickObjective, OBJECTIVES } from '../src/games/penales/penales.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const play = (m, list) => { for (const o of list) record(m, o); return m; };

{
  const m = createMatch();
  check('empiezan pateando los perros', m.turn === 'dog');
  record(m, 'goal');
  check('después del perro patea el gato', m.turn === 'cat' && m.goals.dog === 1);
}
{
  // se corta apenas uno no puede alcanzar al otro
  const m = play(createMatch(), ['goal', 'miss', 'goal', 'miss']);
  check('2-0 tras 2 tiros de cada uno (al gato le quedan 3): sigue', !m.over);
  play(m, ['goal', 'miss']);
  check('3-0 con 2 tiros del gato restantes: ya no lo alcanza, termina (perros)', m.over && m.winner === 'dog');
}
{
  const m = play(createMatch(), ['miss', 'goal', 'miss', 'goal', 'miss']);
  check('0-2 y al perro le quedan 2 tiros: sigue', !m.over);
  play(m, ['goal']);
  check('0-3 y al perro le quedan 2 tiros: no lo alcanza, termina ganando el gato', m.over && m.winner === 'cat');
}
{
  // empate en 5 -> muerte súbita
  const m = createMatch();
  for (let i = 0; i < 5; i++) play(m, ['goal', 'goal']);
  check('5-5: sigue y entra en muerte súbita', !m.over && suddenDeath(m));
  play(m, ['goal', 'goal']);
  check('en muerte súbita, si los dos hacen gol sigue', !m.over);
  play(m, ['saved', 'goal']);
  check('en muerte súbita gana el gato si el perro falla y él convierte', m.over && m.winner === 'cat');
}
{
  const m = play(createMatch(), ['goal', 'goal', 'goal', 'goal', 'goal', 'goal', 'goal', 'goal', 'goal']);
  check('4-4 con el 5.º tiro del gato pendiente: sigue y le toca al gato', !m.over && m.turn === 'cat');
  play(m, ['goal']);
  check('5-5 tras el 5.º del gato: muerte súbita', !m.over && suddenDeath(m));
}
{
  check('mismo lado: ataja', resolve('left', 'left') === 'saved');
  check('lado distinto: gol', resolve('left', 'right') === 'goal' && resolve('up', null) === 'goal');
  check('afuera es afuera', resolve('up', 'up', { miss: true }) === 'miss');
}
{
  // el bot: reparte direcciones, la manda afuera a veces y avisa casi siempre bien
  let n = 20000, miss = 0, honest = 0; const c = { left: 0, up: 0, right: 0 }; const k = { left: 0, up: 0, right: 0 };
  for (let i = 0; i < n; i++) { const s = catShot(); c[s.dir]++; miss += s.miss; honest += s.tell === s.dir; { const kk = catKeeper(); if (kk) k[kk]++; }; }
  check(`el gato patea a los tres lados (${DIRS.map((d) => (c[d] / n).toFixed(2)).join('/')})`, DIRS.every((d) => c[d] / n > 0.28));
  check(`la manda afuera ~${(miss / n * 100).toFixed(0)}% (≈${CFG.catMiss * 100}%)`, Math.abs(miss / n - CFG.catMiss) < 0.02);
  check(`avisa bien ~${(honest / n * 100).toFixed(0)}%`, Math.abs(honest / n - CFG.catTellHonest - (1 - CFG.catTellHonest) * 0) < 0.03);
  check(`el gato arquero se tira a los tres lados (${DIRS.map((d) => (k[d] / n).toFixed(2)).join('/')})`, DIRS.every((d) => k[d] / n > 0.2));
}
{
  // simulaciones completas: siempre terminan, nunca más de 5 tiros sin muerte súbita ni goles incoherentes
  let allOk = true, longest = 0, dogWins = 0; const N = 5000;
  for (let i = 0; i < N; i++) {
    const m = createMatch(); let guard = 0;
    while (!m.over && guard++ < 100) {
      const side = m.turn;
      const shot = side === 'dog' ? DIRS[Math.floor(Math.random() * 3)] : catShot().dir;
      const keeper = catKeeper();
      record(m, resolve(shot, keeper, { miss: side === 'cat' && Math.random() < CFG.catMiss }));
    }
    if (!m.over || m.goals.dog === m.goals.cat) allOk = false;
    if (m.goals.dog !== m.shots.dog.filter((s) => s === 'goal').length) allOk = false;
    longest = Math.max(longest, m.shots.dog.length + m.shots.cat.length);
    dogWins += m.winner === 'dog';
  }
  check(`${N} tandas al azar terminan siempre con ganador (la más larga: ${longest} tiros)`, allOk);
  check(`recompensas: ganar ${reward({ winner: 'dog' })}, perder ${reward({ winner: 'cat' })}`, reward({ winner: 'dog' }) > reward({ winner: 'cat' }));
}
{
  // racha: gol del perro o que el gato no convierta
  check('"te salió": gol del perro, y del gato que no sea gol', good('dog', 'goal') && !good('dog', 'saved') && !good('dog', 'miss') && good('cat', 'saved') && good('cat', 'miss') && !good('cat', 'goal'));
  let s = 0; s = nextStreak(s, 'dog', 'goal'); s = nextStreak(s, 'cat', 'saved'); s = nextStreak(s, 'dog', 'goal');
  check('tres que te salen seguidos: racha 3', s === 3);
  check('un fallo corta la racha', nextStreak(s, 'cat', 'goal') === 0 && nextStreak(s, 'dog', 'miss') === 0);
  check('monedas por racha: 0, 0, 2, 4, 6, 8 y tope', [0, 1, 2, 3, 4, 5, 6, 20].map(streakCoins).join() === '0,0,2,4,6,8,8,8');
  // penal de oro
  let all = true;
  for (let i = 0; i < 500; i++) { const g = pickGold(); if (g.dog < 0 || g.dog >= CFG.rounds || g.cat < 0 || g.cat >= CFG.rounds) all = false; }
  check('el penal de oro cae siempre dentro de los 5 tiros', all);
  const m = createMatch(), gold = { dog: 2, cat: 0 };
  check('el primer tiro del gato es el de oro', isGold(m, gold, 'cat') && !isGold(m, gold, 'dog'));
  play(m, ['goal', 'goal', 'goal', 'goal']);
  check('el tercer tiro del perro es el de oro', isGold(m, gold, 'dog'));
  const sd = createMatch(); for (let i = 0; i < 5; i++) play(sd, ['goal', 'goal']);
  check('en muerte súbita ya no hay penal de oro', !isGold(sd, { dog: 5, cat: 5 }, 'dog') && !isGold(sd, { dog: 0, cat: 0 }, 'dog'));
  // objetivos
  const o = createMatch(); play(o, ['goal', 'saved', 'goal', 'saved', 'goal', 'miss']);
  check('objetivo 3 goles y 2 atajadas se cumplen', objectiveDone('goals3', o) && objectiveDone('saves2', o));
  check('"perfecta" exige todos los tiros del perro adentro', objectiveDone('perfect', o) && !objectiveDone('perfect', play(createMatch(), ['goal', 'goal', 'saved', 'goal'])));
  check('objetivos válidos', OBJECTIVES.includes(pickObjective()) && !objectiveDone('nada', o));
}
console.log(ok ? '\ntodo bien' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
