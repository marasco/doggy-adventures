import { CFG, createPuzzle, nearestPiece, dropPiece, slotAt, slotCenter, isComplete, placedCount, pickTemplate, mulberry32, boardRect, TEMPLATE_COUNT, EXTRA, nextStreak, streakBonus, starsFor, pickGolden, spawnBonePos } from '../src/games/puzzle/puzzle.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

// 1) cada rompecabezas tiene todas las piezas, bordes que encajan y piezas dentro de la alfombra, separadas
{
  let good = true, tabsOk = true, rugOk = true, apart = Infinity;
  for (let seed = 1; seed <= 200; seed++) {
    const p = createPuzzle(seed);
    if (p.pieces.length !== CFG.cols * CFG.rows) good = false;
    const at = (c, r) => p.pieces[r * CFG.cols + c];
    for (const pc of p.pieces) {
      if (pc.col < CFG.cols - 1 && pc.edges.right !== -at(pc.col + 1, pc.row).edges.left) tabsOk = false;
      if (pc.row < CFG.rows - 1 && pc.edges.bottom !== -at(pc.col, pc.row + 1).edges.top) tabsOk = false;
      if (pc.col === 0 && pc.edges.left !== 0) tabsOk = false;
      if (pc.row === 0 && pc.edges.top !== 0) tabsOk = false;
      if (pc.x < CFG.rug.x0 || pc.x > CFG.rug.x1 || pc.z < CFG.rug.z0 || pc.z > CFG.rug.z1) rugOk = false;
      for (const q of p.pieces) if (q !== pc) apart = Math.min(apart, Math.hypot(q.x - pc.x, q.z - pc.z));
    }
  }
  check('12 piezas por rompecabezas', good);
  check('las lengüetas encajan entre piezas vecinas y los bordes son rectos', tabsOk);
  check('todas las piezas arrancan sobre la alfombra', rugOk);
  check(`las piezas no se superponen (mínima separación ${apart.toFixed(2)})`, apart > CFG.size * 1.1);
}

// 2) un jugador que agarra y suelta bien completa el rompecabezas
{
  const p = createPuzzle(42);
  let carried = 0;
  while (!isComplete(p) && carried < 50) {
    const pc = p.pieces.find((q) => q.state === 'floor');
    pc.state = 'carried';
    const [sx, sz] = slotCenter(pc.col, pc.row);
    const r = dropPiece(p, pc, sx + 0.3, sz - 0.2);
    if (r.result !== 'placed') break;
    carried++;
  }
  check(`soltando cada pieza en su casilla se completa (${placedCount(p)}/12)`, isComplete(p) && placedCount(p) === 12);
}

// 3) casilla equivocada: vuelve a la alfombra; casilla ocupada: rechaza; fuera del tablero: queda en el piso
{
  const p = createPuzzle(7);
  const a = p.pieces[0], b = p.pieces[5];
  a.state = 'carried';
  const [bx, bz] = slotCenter(b.col, b.row);
  const wrong = dropPiece(p, a, bx, bz);
  check('en una casilla equivocada la pieza no queda y vuelve a la alfombra', wrong.result === 'wrong' && a.state === 'floor' && a.x >= CFG.rug.x0 && a.x <= CFG.rug.x1);
  b.state = 'carried';
  check('en la casilla correcta queda fija', dropPiece(p, b, bx, bz).result === 'placed' && b.state === 'placed');
  const c = p.pieces[1];
  c.state = 'carried';
  const away = dropPiece(p, c, -3, 0);
  check('fuera del tablero la pieza queda donde se suelta', away.result === 'floor' && c.x === -3 && c.z === 0 && c.state === 'floor');
  check('no se puede agarrar una pieza ya colocada', nearestPiece(p, bx, bz, 3) !== b);
}

// 4) el tablero y la casilla bajo un punto
{
  const br = boardRect();
  check('el tablero no pisa la alfombra', br.left > CFG.rug.x1);
  check('slotAt coincide con el centro de cada casilla', Array.from({ length: 12 }, (_, i) => { const c = i % 4, r = (i / 4) | 0; const [x, z] = slotCenter(c, r); const s = slotAt(x, z); return s && s.col === c && s.row === r; }).every(Boolean));
  check('fuera del tablero no hay casilla', slotAt(0, 0) === null && slotAt(br.left + br.w + 0.1, 0) === null);
}

// 5) dibujos: siempre uno distinto del anterior
{
  let rng = mulberry32(5), last = -1, repeats = 0; const seen = new Set();
  for (let i = 0; i < 2000; i++) { const t = pickTemplate(last, rng); if (t === last) repeats++; seen.add(t); last = t; }
  check(`nunca repite el dibujo anterior (${TEMPLATE_COUNT} dibujos distintos)`, repeats === 0 && seen.size === TEMPLATE_COUNT);
}
// 6) extras: racha, estrellas, pieza dorada y huesos bonus
{
  check('la racha arranca en 1 y crece si se pone a tiempo', nextStreak(0, 99) === 1 && nextStreak(1, 3) === 2 && nextStreak(4, EXTRA.streakWindow) === 5);
  check('la racha se corta si pasa mucho tiempo', nextStreak(4, EXTRA.streakWindow + 0.1) === 1);
  check('el bonus de racha va de 0 a 4 segundos', streakBonus(1) === 0 && streakBonus(2) === 1 && streakBonus(5) === 4 && streakBonus(12) === 4);
  check('estrellas por tiempo', starsFor(60) === 3 && starsFor(EXTRA.stars[0]) === 3 && starsFor(200) === 2 && starsFor(EXTRA.stars[1] + 1) === 1);
  let goldOk = true, boneOk = true;
  for (let seed = 1; seed <= 100; seed++) {
    const p = createPuzzle(seed);
    const r = mulberry32(seed);
    const id = pickGolden(p, r);
    if (!p.pieces.some((q) => q.id === id)) goldOk = false;
    const [x, z] = spawnBonePos(p, { x: 0, z: 0 }, r);
    if (x < CFG.rug.x0 || x > CFG.rug.x1 || z < CFG.rug.z0 || z > CFG.rug.z1) boneOk = false;
  }
  check('la pieza dorada es una pieza del rompecabezas', goldOk);
  check('los huesos aparecen dentro de la alfombra', boneOk);
}
process.exit(ok ? 0 : 1);
