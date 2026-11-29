// Nivel infinito: los edificios se generan a medida que el perro avanza y la dificultad
// sube durante los primeros ~24 edificios (huecos más grandes, techos más angostos, vaivén más rápido).
// Cada edificio: { x, w, h, amp, freq, phase }. Un hueso flota sobre cada hueco: 1 hueso = 1 punto.
const RAMP = 24;

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, k) => a + (b - a) * k;

export function createEndlessLevel(seed = (Math.random() * 2 ** 31) | 0) {
  const rng = mulberry32(seed);
  const buildings = [];
  const bones = [];
  let edge = 0; // borde derecho del último edificio

  function add() {
    const i = buildings.length;
    if (i === 0) {
      buildings.push({ x: 4, w: 8, h: 14, amp: 0, freq: 0, phase: 0 }); // salida, quieto
      edge = 8;
      return;
    }
    const prev = buildings[i - 1];
    const d = Math.min(1, i / RAMP);
    const w = Math.max(3.2, lerp(6, 3.5, d) + (rng() - 0.5));
    const gap = lerp(2.8, 6.2, d) + rng() * 0.3;
    const amp = lerp(0.04, 0.15, d) * (0.85 + rng() * 0.3);
    const freq = lerp(1.1, 1.9, d) + (rng() - 0.5) * 0.3;
    const h = Math.max(12.5, Math.min(16, prev.h + (rng() - 0.5) * 2.8));
    const left = edge + gap;
    const b = { x: left + w / 2, w, h, amp, freq, phase: rng() * Math.PI * 2 };
    buildings.push(b);
    // hueso a la altura del vértice del salto, sobre el medio del hueco
    bones.push({ x: (edge + left) / 2, y: Math.max(prev.h, h) + 2.4, taken: false });
    edge = left + w;
  }

  add();
  return {
    seed,
    buildings,
    bones,
    // asegura que haya edificios hasta la coordenada x
    ensure(x) {
      while (edge < x) add();
    },
  };
}
