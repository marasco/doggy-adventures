// Flappy Dog: lógica pura (sin DOM). Mundo de 600 de alto; el perro queda fijo en x y los pilares vienen hacia él.
export const CFG = {
  H: 600, ground: 520, gravity: 1500, flapV: -500, maxFall: 640, dogR: 16,
  pipeW: 86, capW: 104, capH: 34,
  speed0: 150, speedMax: 210, speedPerPoint: 1.2,
  gap0: 260, gapMin: 200, gapPerPoint: 1.2,
  spacing: 350, ahead: 760, gapMargin: 70, maxShift: 140,
  boneChance: 0.8,
  shieldChance: 0.14, invT: 1.3, // escudo: probabilidad por pilar y segundos de invulnerabilidad al romperse
  perfectFrac: 0.2, streakStep: 3, multMax: 4, // pasada "perfecta" = cerca del centro; cada 3 seguidas sube el multiplicador de monedas
  bonusEvery: 8, bonusBones: [-62, 0, 62], // cada 8 pilares hay uno con lluvia de huesos
};

export function createGame(rng = Math.random) {
  return { rng, state: 'ready', t: 0, dist: 0, score: 0, bones: 0, streak: 0, bestStreak: 0, shield: false, inv: 0, spawned: 0, speed: CFG.speed0, dog: { y: 300, vy: 0, rot: 0 }, pipes: [], events: [], lastGapY: 300 };
}

export const gapOf = (score) => Math.max(CFG.gapMin, CFG.gap0 - score * CFG.gapPerPoint);
export const speedOf = (score) => Math.min(CFG.speedMax, CFG.speed0 + score * CFG.speedPerPoint);
export const multOf = (streak) => Math.min(CFG.multMax, 1 + Math.floor(streak / CFG.streakStep));
export const medal = (score) => (score >= 40 ? 'platinum' : score >= 30 ? 'gold' : score >= 20 ? 'silver' : score >= 10 ? 'bronze' : null);

// aletear: el primer toque arranca la partida
export function flap(g) {
  if (g.state === 'dead') return false;
  if (g.state === 'ready') g.state = 'play';
  g.dog.vy = CFG.flapV;
  g.events.push('flap');
  return true;
}

function spawnPipe(g, x) {
  const gap = gapOf(g.score);
  const lo = CFG.gapMargin + gap / 2, hi = CFG.ground - CFG.gapMargin - gap / 2;
  let y = lo + g.rng() * (hi - lo);
  y = Math.max(g.lastGapY - CFG.maxShift, Math.min(g.lastGapY + CFG.maxShift, y)); // que siempre se pueda llegar
  y = Math.max(lo, Math.min(hi, y));
  g.lastGapY = y;
  g.spawned++;
  const bonus = g.spawned % CFG.bonusEvery === 0;
  let bone = g.rng() < CFG.boneChance;
  const shield = !bonus && g.rng() < CFG.shieldChance; // el escudo ocupa el lugar del hueso
  if (shield) bone = false;
  g.pipes.push({ x, gapY: y, gap, passed: false, bone, boneTaken: false, shield, shieldTaken: false, bonus, extra: bonus ? CFG.bonusBones.map((dy) => ({ dy, taken: false })) : [] });
}

// ¿el círculo del perro toca un rectángulo?
const hitsRect = (cx, cy, r, x0, y0, x1, y1) => {
  const nx = Math.max(x0, Math.min(cx, x1)), ny = Math.max(y0, Math.min(cy, y1));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
};
export function hitsPipe(p, dogX, dogY, r = CFG.dogR) {
  const top = p.gapY - p.gap / 2, bot = p.gapY + p.gap / 2, w = CFG.pipeW / 2, cw = CFG.capW / 2;
  return hitsRect(dogX, dogY, r, p.x - w, -1000, p.x + w, top) || hitsRect(dogX, dogY, r, p.x - w, bot, p.x + w, CFG.ground) ||
    hitsRect(dogX, dogY, r, p.x - cw, top - CFG.capH, p.x + cw, top) || hitsRect(dogX, dogY, r, p.x - cw, bot, p.x + cw, bot + CFG.capH);
}

export function step(g, dt, dogX = 150) {
  g.t += dt;
  const d = g.dog;
  if (g.state === 'ready') { d.y = 300 + Math.sin(g.t * 3.2) * 12; d.vy = 0; d.rot = Math.sin(g.t * 3.2) * 0.08; return; }
  d.vy = Math.min(CFG.maxFall, d.vy + CFG.gravity * dt);
  d.y += d.vy * dt;
  d.rot += (Math.max(-0.45, Math.min(1.1, d.vy / 650)) - d.rot) * Math.min(1, dt * 10);
  if (d.y < -90) { d.y = -90; d.vy = Math.max(0, d.vy); } // por arriba se puede, pero no hay salida: los pilares no tienen techo
  if (g.state === 'dead') {
    if (d.y > CFG.ground - CFG.dogR) { d.y = CFG.ground - CFG.dogR; d.vy = 0; }
    return;
  }
  g.inv = Math.max(0, g.inv - dt);
  g.speed = speedOf(g.score);
  g.dist += g.speed * dt;
  for (const p of g.pipes) p.x -= g.speed * dt;
  while (g.pipes.length && g.pipes[0].x < dogX - 400) g.pipes.shift();
  const last = g.pipes[g.pipes.length - 1];
  if (!last) spawnPipe(g, dogX + CFG.ahead);
  else if (last.x < dogX + CFG.ahead - CFG.spacing) spawnPipe(g, last.x + CFG.spacing);
  for (const p of g.pipes) {
    if (!p.passed && p.x + CFG.pipeW / 2 < dogX - CFG.dogR) {
      p.passed = true; g.score++; g.events.push('score');
      if (Math.abs(d.y - p.gapY) <= p.gap * CFG.perfectFrac) { // pasada limpia por el medio: racha
        g.streak++; g.bestStreak = Math.max(g.bestStreak, g.streak);
        g.events.push({ t: 'perfect', streak: g.streak, mult: multOf(g.streak) });
      } else if (g.streak > 0) { g.events.push({ t: 'streakLost', streak: g.streak }); g.streak = 0; }
    }
    if (p.bone && !p.boneTaken && Math.hypot(p.x - dogX, p.gapY - d.y) < 30) { p.boneTaken = true; g.bones++; g.events.push('bone'); }
    if (p.shield && !p.shieldTaken && Math.hypot(p.x - dogX, p.gapY - d.y) < 32) { p.shieldTaken = true; g.shield = true; g.events.push('shield'); }
    for (const e of p.extra) if (!e.taken && Math.hypot(p.x - dogX, p.gapY + e.dy - d.y) < 28) { e.taken = true; g.bones++; g.events.push('bone'); }
    if (g.inv <= 0 && hitsPipe(p, dogX, d.y)) { if (hurt(g)) { die(g); return; } }
  }
  if (d.y + CFG.dogR >= CFG.ground) {
    if (g.inv <= 0 && hurt(g)) { d.y = CFG.ground - CFG.dogR; die(g); }
    else { d.y = CFG.ground - CFG.dogR; d.vy = CFG.flapV; } // el escudo rebota contra el piso
  }
}

// golpe: si hay escudo se rompe (y queda un rato invulnerable); devuelve true si el golpe mata
function hurt(g) {
  if (!g.shield) return true;
  g.shield = false; g.inv = CFG.invT; g.streak = 0; g.events.push('shieldBreak');
  return false;
}

function die(g) {
  g.state = 'dead'; g.events.push('hit');
  g.dog.vy = Math.max(g.dog.vy, 0) + 120; // el golpe lo tira para abajo
}
