// Lógica pura de rachas y bonus de "Perro salchicha en la ciudad" (sin three, se prueba desde Node).
// Racha = huesos seguidos sin dejar ninguno atrás. Cada 5 huesos seguidos sube el multiplicador (hasta x4).
export const COMBO = {
  every: 5, // huesos seguidos por cada escalón del multiplicador
  maxMult: 4,
  goldEvery: 7, // en promedio, 1 de cada tantos huesos es dorado
  goldPoints: 5,
  milestoneEvery: 10, // cada tantos edificios hay bonus
  milestoneBonus: 5,
};

export const multOf = (streak) => Math.min(COMBO.maxMult, 1 + Math.floor(streak / COMBO.every));

// Hash determinista por índice: el mismo hueso es dorado siempre, sin tocar el generador del nivel.
export function isGolden(index) {
  if (index < 3) return false; // los primeros son normales
  let h = Math.imul(index + 1, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) % COMBO.goldEvery === 0;
}

export function createCombo() {
  return { streak: 0, bestStreak: 0, milestone: 0 };
}

// Agarró un hueso. Devuelve { points, mult, up } (up = subió el multiplicador).
export function takeBone(c, golden) {
  const before = multOf(c.streak);
  c.streak += 1;
  c.bestStreak = Math.max(c.bestStreak, c.streak);
  const mult = multOf(c.streak);
  return { points: (golden ? COMBO.goldPoints : 1) * mult, mult, up: mult > before };
}

// Dejó un hueso atrás. Devuelve true si perdió una racha de 2 o más.
export function missBone(c) {
  const lost = c.streak >= 2;
  c.streak = 0;
  return lost;
}

// Llegó al edificio `checkpoint` (0 = salida). Devuelve el bonus (0 si no toca).
export function milestoneBonus(c, checkpoint) {
  const k = Math.floor(checkpoint / COMBO.milestoneEvery);
  if (k > c.milestone) {
    c.milestone = k;
    return COMBO.milestoneBonus;
  }
  return 0;
}
