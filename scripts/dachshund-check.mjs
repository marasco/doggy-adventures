import { COMBO, multOf, isGolden, createCombo, takeBone, missBone, milestoneBonus } from '../src/games/dachshund-jump/combo.js';
let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

check('multiplicador por escalones', multOf(0) === 1 && multOf(4) === 1 && multOf(5) === 2 && multOf(10) === 3 && multOf(15) === 4 && multOf(99) === 4);
{
  const c = createCombo();
  let pts = 0, ups = 0;
  for (let i = 0; i < 10; i++) { const r = takeBone(c, false); pts += r.points; if (r.up) ups++; }
  check('10 huesos seguidos: 4x1 + 5x2 + 1x3 = 17 puntos', pts === 17 && ups === 2);
  check('mejor racha', c.bestStreak === 10);
  check('perder racha larga avisa', missBone(c) === true && c.streak === 0);
  check('perder racha corta no avisa', (takeBone(c, false), missBone(c)) === false);
  check('el dorado vale 5 x multiplicador', takeBone(createCombo(), true).points === COMBO.goldPoints);
}
{
  const c = createCombo();
  check('bonus de edificio 10 una sola vez', milestoneBonus(c, 9) === 0 && milestoneBonus(c, 10) === COMBO.milestoneBonus && milestoneBonus(c, 10) === 0 && milestoneBonus(c, 20) === COMBO.milestoneBonus);
}
{
  let g = 0; for (let i = 0; i < 7000; i++) if (isGolden(i)) g++;
  check('aprox. 1 de cada 7 es dorado', g > 800 && g < 1200);
  check('los primeros no son dorados', !isGolden(0) && !isGolden(1) && !isGolden(2));
}
process.exit(ok ? 0 : 1);
