import { createEndlessLevel } from '../src/games/dachshund-jump/endless.js';
import { createDog, placeOn, stepDog } from '../src/games/dachshund-jump/physics.js';

const DT = 1 / 120;
const level = createEndlessLevel(7);
level.ensure(400);
const N = level.buildings.length;
console.log(`edificios generados: ${N}`);

// 1) quieto 20 s sobre cada edificio: no debe caerse
let bad = 0;
for (let i = 0; i < N; i++) {
  const dog = createDog(level);
  placeOn(dog, level, i, 0, 0);
  let t = 0;
  for (let k = 0; k < 20 / DT; k++) {
    t += DT;
    if (stepDog(dog, level, { x: 0 }, t, DT).includes('fall') || dog.grounded !== i) { bad++; break; }
  }
}
console.log(`quieto: ${bad ? 'FALLA en ' + bad + ' edificios' : 'ok'}`);

// 2) bot ingenuo (camina al borde y salta): % de salidas que llegan, por tramo de dificultad
const buckets = {};
for (let i = 0; i < N - 1; i++) {
  let ok = 0, total = 0;
  for (let t0 = 0; t0 < 12; t0 += 0.1) {
    const dog = createDog(level);
    let t = t0;
    placeOn(dog, level, i, 0, t);
    let jumped = false;
    for (let s = 0; s < 4 / DT; s++) {
      t += DT;
      const b = level.buildings[i];
      const atEdge = dog.grounded === i && dog.u > b.w / 2 - 0.3;
      const input = { x: 1, jumpHeld: true, jumpPressed: atEdge && !jumped };
      if (input.jumpPressed) jumped = true;
      const ev = stepDog(dog, level, input, t, DT);
      if (ev.includes(`land:${i + 1}`)) { ok++; break; }
      if (ev.includes('fall')) break;
    }
    total++;
  }
  const k = i < 8 ? '0-7' : i < 16 ? '8-15' : i < 24 ? '16-23' : '24+';
  (buckets[k] ||= []).push(ok / total);
}
for (const [k, v] of Object.entries(buckets)) {
  console.log(`saltos ${k}: ${Math.round((100 * v.reduce((a, b) => a + b, 0)) / v.length)}% promedio, peor ${Math.round(100 * Math.min(...v))}%`);
}
