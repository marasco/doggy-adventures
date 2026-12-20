// Lógica pura de "Cuerda floja" (sin three, se prueba desde Node).
// El perro corre solo hacia +x sobre una soga (y = 0). Los gatos vienen caminando hacia él (-x).
// Saltar un gato = +1 punto (y +1 moneda, en game.js).
// Un gato gordo persigue al perro desde atrás (`gap` = distancia que los separa). Tocar un gato lo hace
// tropezar: frena, rebota hacia atrás y el gordo se acerca. Si lo alcanza, se cae y se resucita desde el comienzo.

export const CFG = {
  gravity: 36,
  jump: 14, // en el aire ~0,78 s; ~0,55 s por encima de un gato
  speedMin: 7,
  speedMax: 16,
  speedRamp: 350, // metros para llegar a ~63 % de la velocidad máxima
  dogHalf: 0.5, // semiancho del perro contra los gatos
  catHalf: 0.46,
  catHeight: 1.1,
  spawnAhead: 42, // los gatos nacen tan lejos adelante (fuera de pantalla)
  cleanup: 20, // y se descartan tan atrás
  // gato gordo perseguidor
  startGap: 10, // distancia inicial detrás del perro (fuera de pantalla)
  maxGap: 11,
  catchGap: 1.0, // si la distancia llega acá, te alcanzó
  chaserFactor: 0.97, // corre al 97 % de tu velocidad: de a poco recuperás distancia
  stunTime: 0.7, // al tropezar frenás y volvés a acelerar durante este tiempo
  stunSlow: 0.55, // pérdida máxima de velocidad al tropezar
  knock: 4.2, // el tropezón te hace perder esta distancia de golpe
  invuln: 0.9, // sin poder tropezar de nuevo (para no chocar todo un grupo de gatos)
  // novedades
  streakEvery: 5, // cada tantos gatos seguidos sin tropezar: premio (el gordo retrocede y monedas extra)
  streakPush: 1.4, // metros que se aleja el gato gordo en cada premio
  maxMult: 4, // multiplicador de monedas por racha: 1 + racha/10, hasta este tope
  fishHeight: 2.0, // altura de los pescados: se agarran en lo alto del salto
  fishReach: 1.0, // alcance horizontal
  fishY: 0.9, // tolerancia vertical
  fishChance: 0.4, // probabilidad de que un grupo traiga pescado
  goldChance: 0.18, // de esos, cuántos son dorados
  fishPush: 1.5, // el pescado común aleja al gato gordo
  shieldTime: 5, // el pescado dorado te vuelve imparable por tantos segundos
  closeMargin: 0.35, // pasar a menos de esto por encima de un gato = salto justo
};
export const multOfStreak = (streak) => Math.min(CFG.maxMult, 1 + Math.floor(streak / 10));

const lerp = (a, b, k) => a + (b - a) * k;

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRun(seed = (Math.random() * 2 ** 31) | 0) {
  return {
    t: 0,
    x: 0, // posición del perro (metros recorridos)
    y: 0, // altura sobre la soga
    vy: 0,
    grounded: true,
    jumpBuf: 0,
    speed: CFG.speedMin, // velocidad real (frenada si tropezás)
    base: CFG.speedMin, // velocidad sin frenar
    gap: CFG.startGap, // distancia del gato gordo que te persigue
    stun: 0,
    invuln: 0,
    cats: [], // { id, x, speed, group, color, done }
    nextX: 26, // dónde nace el próximo grupo de gatos
    nextId: 0,
    nextGroup: 0,
    score: 0, // gatos saltados
    streak: 0, // gatos seguidos sin tropezar
    bestStreak: 0,
    awarded: 0, // última racha premiada
    shield: 0, // segundos que quedan de imparable
    items: [], // pescados: { id, x, kind: 'fish' | 'golden', done }
    dead: false,
    rng: mulberry32(seed),
  };
}

// 0 al empezar → 1 a lo lejos. Gobierna velocidad, grupos de gatos y espacio entre ellos.
export const progress = (run) => 1 - Math.exp(-run.x / CFG.speedRamp);

function spawn(run) {
  const p = progress(run);
  const r = run.rng();
  const pTriple = lerp(0.03, 0.22, p);
  const pDouble = lerp(0.12, 0.45, p);
  const n = r < pTriple ? 3 : r < pTriple + pDouble ? 2 : 1;
  const sep = n === 3 ? 1.7 : 1.8;
  const catSpeed = lerp(2.5, 5, p);
  const group = run.nextGroup++;
  const color = Math.floor(run.rng() * 5);
  for (let i = 0; i < n; i++) {
    run.cats.push({ id: run.nextId++, x: run.nextX + i * sep, speed: catSpeed, group, color, done: false });
  }
  // a veces un pescado flota sobre el grupo y viaja con él: se agarra en lo alto del salto
  if (run.rng() < CFG.fishChance) {
    const kind = run.rng() < CFG.goldChance ? 'golden' : 'fish';
    run.items.push({ id: run.nextId++, x: run.nextX + ((n - 1) * sep) / 2, speed: catSpeed, kind, done: false });
  }
  // el próximo grupo llega tantos segundos después como pide la dificultad (siempre alcanza para caer y volver a saltar)
  const rel = lerp(CFG.speedMin, CFG.speedMax, p) + catSpeed;
  const seconds = lerp(0.85, 0.72, p) + run.rng() * lerp(0.6, 0.15, p);
  run.nextX += (n - 1) * sep + rel * seconds;
}

// input: { jumpPressed }. Devuelve eventos: 'jump', 'land', 'coin', 'stumble', 'caught',
// 'smash' (cruzó un gato imparable), 'close' (salto justo), 'streak:N', 'fish', 'golden', 'shield_end'.
export function stepRun(run, input, dt) {
  const events = [];
  if (run.dead) return events;
  run.t += dt;
  run.stun = Math.max(0, run.stun - dt);
  run.invuln = Math.max(0, run.invuln - dt);
  if (run.shield > 0) {
    run.shield = Math.max(0, run.shield - dt);
    if (run.shield === 0) events.push('shield_end');
  }
  run.base = lerp(CFG.speedMin, CFG.speedMax, progress(run));
  run.speed = run.base * (1 - CFG.stunSlow * (run.stun / CFG.stunTime));
  run.x += run.speed * dt;
  run.gap = Math.min(CFG.maxGap, run.gap + (run.speed - run.base * CFG.chaserFactor) * dt);

  run.jumpBuf = input.jumpPressed ? 0.12 : Math.max(0, run.jumpBuf - dt);
  if (run.grounded && run.jumpBuf > 0) {
    run.vy = CFG.jump;
    run.grounded = false;
    run.jumpBuf = 0;
    events.push('jump');
  }
  if (!run.grounded) {
    run.vy -= CFG.gravity * dt;
    run.y += run.vy * dt;
    if (run.y <= 0 && run.vy <= 0) {
      run.y = 0;
      run.vy = 0;
      run.grounded = true;
      events.push('land');
    }
  }

  while (run.nextX < run.x + CFG.spawnAhead) spawn(run);

  for (const c of run.cats) {
    c.x -= c.speed * dt;
    if (c.done) continue;
    if (Math.abs(c.x - run.x) < CFG.dogHalf + CFG.catHalf && run.y < CFG.catHeight - 0.05) {
      c.done = true; // lo atravesó a ras de la soga: no cuenta como salto
      if (run.shield > 0) {
        // imparable: se lleva puesto al gato y suma igual
        run.score += 1;
        run.streak += 1;
        events.push('smash', 'coin');
      } else if (run.invuln <= 0) {
        c.hit = true;
        run.stun = CFG.stunTime;
        run.invuln = CFG.invuln;
        run.gap -= CFG.knock;
        run.streak = 0;
        events.push('stumble');
      }
      continue;
    }
    if (c.x < run.x) {
      c.done = true; // el perro ya pasó por encima: punto
      run.score += 1;
      run.streak += 1;
      events.push('coin');
      if (run.y < CFG.catHeight + CFG.closeMargin) events.push('close');
    }
  }
  run.bestStreak = Math.max(run.bestStreak, run.streak);
  if (run.streak === 0) run.awarded = 0;
  if (run.streak > 0 && run.streak % CFG.streakEvery === 0 && run.streak !== run.awarded) {
    run.awarded = run.streak;
    run.gap = Math.min(CFG.maxGap, run.gap + CFG.streakPush);
    events.push(`streak:${run.streak}`);
  }
  for (const f of run.items) {
    f.x -= f.speed * dt;
    if (f.done) continue;
    if (Math.abs(f.x - run.x) < CFG.fishReach && Math.abs(run.y - CFG.fishHeight) < CFG.fishY) {
      f.done = true;
      if (f.kind === 'golden') {
        run.shield = CFG.shieldTime;
        events.push('golden');
      } else {
        run.gap = Math.min(CFG.maxGap, run.gap + CFG.fishPush);
        events.push('fish');
      }
    }
  }
  run.items = run.items.filter((f) => f.x > run.x - CFG.cleanup);
  if (run.gap <= CFG.catchGap) {
    run.dead = true;
    events.push('caught');
  }
  run.cats = run.cats.filter((c) => c.x > run.x - CFG.cleanup);
  return events;
}
