import { MAP, COLS, ROWS, CFG, DX, DY, DOOR, DOG_START, passable, distMap, createGame, step, pos, loseLife } from '../src/games/maze-chase/maze.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

check('todas las filas miden lo mismo', MAP.every((r) => r.length === COLS));
check('el mapa es simétrico izquierda-derecha', MAP.every((r) => [...r].every((c, i) => c === r[COLS - 1 - i] || ('o.P'.includes(c) && 'o.P'.includes(r[COLS - 1 - i])))));

// todo huesito es alcanzable desde doggy
{
  const dm = distMap(DOG_START.x, DOG_START.y, false);
  let bad = 0, n = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if ('.o'.includes(MAP[y][x])) { n++; if (dm[y * COLS + x] < 0) bad++; }
  check(`los ${n} huesos son alcanzables`, bad === 0);
  const hm = distMap(DOOR.x, DOOR.y + 1, true);
  check('la casa de los gatos se conecta con el laberinto por la puerta', hm[DOG_START.y * COLS + DOG_START.x] > 0);
  check('doggy no puede entrar a la casa', distMap(DOG_START.x, DOG_START.y, false)[(DOOR.y + 1) * COLS + DOOR.x] < 0);
}

// un doggy que va de huesito en huesito (decidiendo en cada casilla) limpia todo, con gatos inofensivos
{
  const g = createGame(7);
  g.harmless = true;
  let t = 0;
  const tile = 1 / CFG.dogSpeed; // lo que tarda en cruzar una casilla
  while (!g.won && t < 400) {
    const d = g.dog;
    const here = distMap(d.tx, d.ty, false);
    let goal = null, best = Infinity;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g.pellets[y * COLS + x] && here[y * COLS + x] >= 0 && here[y * COLS + x] < best) { best = here[y * COLS + x]; goal = { x, y }; }
    const dm = distMap(goal.x, goal.y, false);
    let want = -1, bv = Infinity;
    for (let k = 0; k < 4; k++) {
      const nx = (d.tx + DX[k] + COLS) % COLS, ny = d.ty + DY[k];
      if (passable(nx, ny) && dm[ny * COLS + nx] >= 0 && dm[ny * COLS + nx] < bv) { bv = dm[ny * COLS + nx]; want = k; }
    }
    step(g, { want }, tile);
    t += tile;
  }
  check(`limpiar el laberinto se puede (${t.toFixed(0)} s, puntaje ${g.score})`, g.won && g.left === 0);
}

// los gatos nunca se atascan ni se meten en paredes, y salen de la casa
{
  const g = createGame(3);
  g.harmless = true;
  let stuck = 0, inWall = 0, moved = [0, 0, 0, 0];
  const last = g.cats.map((c) => ({ ...pos(c), t: 0 }));
  for (let i = 0; i < 30 * 120; i++) {
    step(g, { want: [0, 1, 2, 3][((i / 40) | 0) % 4] }, 1 / 30);
    g.left = 99; g.won = false; // que no termine
    g.cats.forEach((c, k) => {
      if (!passable(c.tx, c.ty, true)) inWall++;
      const p = pos(c);
      if (Math.hypot(p.x - last[k].x, p.y - last[k].y) > 0.01) { last[k] = { ...p, t: 0 }; moved[k]++; } else if (c.state !== 'house') { last[k].t += 1 / 30; if (last[k].t > 2) stuck++; }
    });
  }
  check('ningún gato queda atrapado más de 2 s', stuck === 0);
  check('ningún gato entra en una pared', inWall === 0);
  check('los 4 gatos salen y se mueven', moved.every((m) => m > 100));
  check('ningún gato quedó en la casa pasados 2 min', g.cats.every((c) => c.state !== 'house'));
}

// hueso grande: asusta, doggy se come al gato, vuelve como ojitos y revive
{
  const g = createGame(5);
  const c = g.cats[0];
  g.scared = CFG.scaredTime; c.scared = true;
  c.tx = g.dog.tx; c.ty = g.dog.ty - 1; c.dir = 2; c.p = 0.3;
  const ev = step(g, { want: -1 }, 1 / 30);
  check('un gato asustado se deja comer (+200)', ev.some((e) => e.type === 'eatCat' && e.points === 200) && c.state === 'eaten');
  let back = false;
  for (let i = 0; i < 30 * 10 && !back; i++) { step(g, { want: -1 }, 1 / 30); back = c.state !== 'eaten'; }
  check('el gato comido vuelve a la casa y revive', back);
}

// tocar a un gato sin susto cuesta una vida; con 3 vidas perdidas se acaba
{
  const g = createGame(9);
  const c = g.cats[0];
  c.tx = g.dog.tx; c.ty = g.dog.ty - 1; c.dir = 2; c.p = 0.3;
  const ev = step(g, { want: -1 }, 1 / 30);
  check('un gato sin susto te atrapa', g.dead && ev.some((e) => e.type === 'dead'));
  loseLife(g);
  check('pierde una vida y todos vuelven a su lugar', g.lives === CFG.lives - 1 && !g.dead && g.dog.tx === DOG_START.x);
  loseLife(g); loseLife(g);
  check('sin vidas se termina el juego', g.over);
}

// pasar por el túnel
{
  const g = createGame(2);
  g.harmless = true;
  g.dog.tx = 1; g.dog.ty = 9; g.dog.dir = -1;
  for (let i = 0; i < 30 * 2; i++) step(g, { want: 1 }, 1 / 30);
  check('doggy cruza el túnel y aparece del otro lado', g.dog.tx > COLS / 2);
}

process.exit(ok ? 0 : 1);
