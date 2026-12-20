// Reglas de la tanda de penales (sin dibujo): perros vs gatos, 5 tiros cada uno y, si empatan, muerte súbita.
// Los perros patean primero; después de cada tiro del perro patea el gato.
export const DIRS = ['left', 'up', 'right'];
export const CFG = {
  rounds: 5,
  catMiss: 0.25, // el gato la manda afuera
  catTellHonest: 0.9, // cuánto de las veces el gato "avisa" para dónde va a patear
  catKeeperLazy: 0.25, // el gato arquero a veces se queda parado y no se tira
  rewardWin: 30,
  rewardLose: 5,
  goldBonus: 8, // el penal de oro paga extra si te sale (gol del perro / atajada del arquero)
  objBonus: 10, // objetivo de la tanda cumplido
  streakMax: 8, // tope de monedas por racha en un solo tiro
};

const other = (side) => (side === 'dog' ? 'cat' : 'dog');

export function createMatch() {
  return {
    turn: 'dog', // a quién le toca patear
    goals: { dog: 0, cat: 0 },
    shots: { dog: [], cat: [] }, // 'goal' | 'saved' | 'miss'
    over: false,
    winner: null,
  };
}

// ¿Ya se definió? (se corta cuando uno no puede alcanzar al otro; pasado el quinto, se define por pares)
export function decided(m) {
  const R = CFG.rounds;
  const dn = m.shots.dog.length, cn = m.shots.cat.length;
  const dg = m.goals.dog, cg = m.goals.cat;
  if (dn >= R && cn >= R) return dn === cn && dg !== cg;
  if (dg > cg + (R - cn)) return true;
  if (cg > dg + (R - dn)) return true;
  return false;
}

export function suddenDeath(m) {
  return m.shots.dog.length >= CFG.rounds && m.shots.cat.length >= CFG.rounds;
}

// Registra un tiro. `outcome`: 'goal' | 'saved' | 'miss'. Devuelve el estado actualizado.
export function record(m, outcome) {
  const side = m.turn;
  m.shots[side].push(outcome);
  if (outcome === 'goal') m.goals[side]++;
  m.turn = other(side);
  if (decided(m)) {
    m.over = true;
    m.winner = m.goals.dog > m.goals.cat ? 'dog' : 'cat';
  }
  return m;
}

// Resuelve un tiro: shotDir hacia dónde patea, keeperDir hacia dónde se tira el arquero (null = no se movió).
export function resolve(shotDir, keeperDir, { miss = false } = {}) {
  if (miss) return 'miss';
  return shotDir === keeperDir ? 'saved' : 'goal';
}

const pick = (arr, rnd) => arr[Math.min(arr.length - 1, Math.floor(rnd() * arr.length))];

// El gato elige a dónde patear, si la manda afuera y para dónde "avisa" con el cuerpo.
export function catShot(rnd = Math.random) {
  const dir = pick(DIRS, rnd);
  const miss = rnd() < CFG.catMiss;
  const tell = rnd() < CFG.catTellHonest ? dir : pick(DIRS.filter((d) => d !== dir), rnd);
  return { dir, miss, tell };
}

// El gato arquero adivina: tiene un leve gusto por los rincones.
export function catKeeper(rnd = Math.random) {
  if (rnd() < CFG.catKeeperLazy) return null;
  const r = rnd();
  return r < 0.36 ? 'left' : r < 0.72 ? 'right' : 'up';
}

export function reward(m) {
  return m.winner === 'dog' ? CFG.rewardWin : CFG.rewardLose;
}

// ---------- novedades: racha, penal de oro, objetivo de la tanda ----------
// "Te salió" = gol cuando pateás vos; cuando patea el gato, que no sea gol (atajada o afuera).
export const good = (side, outcome) => (side === 'dog' ? outcome === 'goal' : outcome !== 'goal');
export const nextStreak = (streak, side, outcome) => (good(side, outcome) ? streak + 1 : 0);
// monedas por racha: desde la segunda seguida, 2 por cada una de más (con tope)
export const streakCoins = (streak) => (streak < 2 ? 0 : Math.min(CFG.streakMax, (streak - 1) * 2));
// en qué tiro (0..rounds-1) de cada equipo cae el penal de oro
export function pickGold(rnd = Math.random) {
  return { dog: Math.floor(rnd() * CFG.rounds), cat: Math.floor(rnd() * CFG.rounds) };
}
// ¿el próximo tiro de `side` es el de oro? (solo en los 5 tiros reglamentarios)
export const isGold = (m, gold, side) => m.shots[side].length === gold[side] && m.shots[side].length < CFG.rounds;
export const OBJECTIVES = ['goals3', 'saves2', 'perfect'];
export const pickObjective = (rnd = Math.random) => OBJECTIVES[Math.floor(rnd() * OBJECTIVES.length)];
export const countOf = (arr, v) => arr.filter((x) => x === v).length;
// se evalúa al terminar la tanda
export function objectiveDone(id, m) {
  if (id === 'goals3') return m.goals.dog >= 3;
  if (id === 'saves2') return countOf(m.shots.cat, 'saved') >= 2;
  if (id === 'perfect') return m.shots.dog.length >= 3 && m.shots.dog.every((o) => o === 'goal');
  return false;
}
