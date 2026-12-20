// Fútbol: lógica pura de un partido simple de 11 contra 11 (perros contra gatos). Sin DOM ni audio.
// Cancha de 100 × 60. Los perros atacan hacia la derecha (arco en x = 100) y los gatos hacia la izquierda (x = 0).
// Vos manejás al perro que tiene la pelota: si pasás, pasás a controlar al que la recibe. Sin pelota, manejás al perro más cercano a ella.

export const CFG = {
  L: 100, W: 60,
  goal: [25, 35], // boca del arco (en y)
  box: { x: 16, y: [14, 46] }, // área grande
  half: 70, // segundos reales por tiempo (2 tiempos = 90 minutos de mentira)
  speed: { human: 16.5, humanBall: 16, dog: 14, cat: 12.5, catBall: 11, gk: 10, catGk: 11 },
  pass: { min: 22, max: 46 },
  shot: 62,
  rewardWin: 40, rewardDraw: 15, rewardLose: 5,
  comboFire: 4, // pases seguidos para encender la pelota de fuego
  fireSpeed: 1.12, fireSave: 0.3, // la pelota de fuego va más rápido y se ataja menos
  bonus: { combo: 2, hattrick: 5, golazo: 3, objective: 10 },
};
// objetivos del partido (uno al azar): al cumplirlo suma monedas extra
export const OBJECTIVES = ['goals', 'combo', 'shots', 'clean'];
export function objectiveDone(g, final = false) {
  switch (g.objective.id) {
    case 'goals': return g.score.dog >= 2;
    case 'combo': return g.maxCombo >= 5;
    case 'shots': return g.stats.shots.dog >= 4;
    case 'clean': return final && g.score.cat === 0;
    default: return false;
  }
}
function checkObjective(g, final = false) {
  if (g.objective.done || !objectiveDone(g, final)) return;
  g.objective.done = true; g.bonus += CFG.bonus.objective;
  emit(g, 'objective', { coins: CFG.bonus.objective });
}
export const POSITIONS = ['gk', 'def', 'mid', 'fwd'];
// 4-4-2 en "coordenadas de ataque": x = 0 es el arco propio
const FORMATION = [
  ['gk', 4, 30],
  ['def', 22, 10], ['def', 22, 22], ['def', 22, 38], ['def', 22, 50],
  ['mid', 45, 9], ['mid', 45, 22], ['mid', 45, 38], ['mid', 45, 51],
  ['fwd', 68, 23], ['fwd', 68, 37],
];
const START_IDX = { gk: 0, def: 2, mid: 6, fwd: 9 };
const R = { pick: 1.9, gkPick: 3.3, tackle: 2.5, ballOff: 1.35 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const other = (t) => (t === 'dog' ? 'cat' : 'dog');
const dirOf = (t) => (t === 'dog' ? 1 : -1);
export const inBox = (tm, x, y) => (tm === 'dog' ? x < CFG.box.x : x > CFG.L - CFG.box.x) && y > CFG.box.y[0] && y < CFG.box.y[1];

function homeOf(p) { return { x: p.team === 'dog' ? p.ax : CFG.L - p.ax, y: p.ay }; }

export function createGame({ position = 'mid', rng = Math.random, objective = null, weather = null } = {}) {
  const players = [];
  for (const tm of ['dog', 'cat'])
    FORMATION.forEach(([role, ax, ay], i) => {
      const p = { id: tm + i, team: tm, role, idx: i, ax, ay, x: 0, y: 0, vx: 0, vy: 0, f: tm === 'dog' ? 0 : Math.PI, stun: 0, cool: 0, tackleCd: 0, think: rng() * 0.4, fouls: 0, out: false, num: i + 1 };
      Object.assign(p, homeOf(p));
      players.push(p);
    });
  const g = {
    rng, players, ball: { x: 50, y: 30, vx: 0, vy: 0, owner: null, last: 'dog', receiver: null, shot: false, gkRoll: null },
    score: { dog: 0, cat: 0 }, time: 0, half: 1, state: 'set', stateT: 0, restart: null,
    ctrl: null, ctrlAuto: 0, position, events: [], banner: '', bannerT: 0, cards: null, over: false,
    stats: { fouls: { dog: 0, cat: 0 }, shots: { dog: 0, cat: 0 } },
    // novedades: racha de pases, pelota de fuego, objetivo del partido, monedas extra y clima (no usan g.rng: no cambian el partido)
    combo: { dog: 0, cat: 0 }, maxCombo: 0, fire: false, bonus: 0, hatTrick: false,
    objective: { id: objective || OBJECTIVES[Math.floor(Math.random() * OBJECTIVES.length)], done: false },
    weather: weather || (Math.random() < 0.35 ? 'rain' : 'clear'),
  };
  startKickoff(g, 'dog', position);
  return g;
}

const team = (g, t) => g.players.filter((p) => p.team === t && !p.out);
const gkOf = (g, t) => g.players.find((p) => p.team === t && p.role === 'gk');
const emit = (g, name, extra = {}) => g.events.push({ name, ...extra });
function say(g, text, t = 1.8) { g.banner = text; g.bannerT = t; }
function nearestOf(g, tm, pt, filter = () => true) {
  let best = null, bd = 1e9;
  for (const p of team(g, tm)) { if (!filter(p)) continue; const d = dist(p, pt); if (d < bd) { bd = d; best = p; } }
  return best;
}

function give(g, p) {
  const b = g.ball;
  b.owner = p; b.receiver = null; b.shot = false; b.fire = false; b.last = p.team; b.vx = b.vy = 0;
  p.think = 0.6 + g.rng() * 0.3;
  if (p.team === 'dog') { g.ctrl = p; p.shield = 1.6; }
}
const release = (g) => { g.ball.owner = null; };

// ---------- saques ----------
function placeFormation(g) {
  for (const p of g.players) {
    const ax = p.role === 'gk' ? p.ax : p.ax * 0.72;
    p.x = p.team === 'dog' ? ax : CFG.L - ax;
    p.y = p.ay; p.vx = p.vy = 0; p.stun = 0; p.cool = 0;
    p.f = p.team === 'dog' ? 0 : Math.PI;
  }
}
function startKickoff(g, tm, position) {
  g.state = 'set'; g.stateT = 0;
  g.combo.dog = g.combo.cat = 0; g.fire = false;
  placeFormation(g);
  let taker;
  if (position) {
    // al principio elegís tu puesto: empezás con la pelota ahí (los gatos quedan en su mitad)
    for (const p of g.players) if (p.team === 'dog') p.x = p.ax;
    taker = team(g, 'dog')[START_IDX[position]];
    g.restart = { type: 'start', team: 'dog', taker };
  } else {
    taker = team(g, tm).find((p) => p.idx === 9) || team(g, tm).find((p) => p.role !== 'gk');
    taker.x = 50 - dirOf(tm) * 1.2; taker.y = 30;
    g.restart = { type: 'kickoff', team: tm, taker };
  }
  give(g, taker);
  g.ball.x = taker.x + Math.cos(taker.f) * R.ballOff; g.ball.y = taker.y;
  if (tm === 'cat') g.ctrl = nearestOf(g, 'dog', { x: 50, y: 30 });
}

function pushAway(g, from, tm, radius) {
  for (const p of team(g, tm)) {
    const d = dist(p, from);
    if (d < radius) {
      const a = d > 0.01 ? Math.atan2(p.y - from.y, p.x - from.x) : (tm === 'cat' ? 0 : Math.PI);
      p.x = clamp(from.x + Math.cos(a) * radius, 1, CFG.L - 1); p.y = clamp(from.y + Math.sin(a) * radius, 1, CFG.W - 1);
    }
  }
}
function setPiece(g, type, tm, spot, taker) {
  g.state = 'set'; g.stateT = 0;
  g.restart = { type, team: tm, taker };
  taker.x = spot.x; taker.y = spot.y; taker.vx = taker.vy = 0; taker.stun = 0;
  taker.f = tm === 'dog' ? 0 : Math.PI;
  if (type === 'throw') taker.f = spot.y < 30 ? Math.PI / 2 : -Math.PI / 2;
  if (type === 'corner') taker.f = Math.atan2(30 - spot.y, 50 - spot.x);
  if (type === 'penalty') taker.x = spot.x - dirOf(tm) * 2.2;
  give(g, taker);
  g.ball.x = taker.x + Math.cos(taker.f) * R.ballOff; g.ball.y = taker.y + Math.sin(taker.f) * R.ballOff;
  const def = other(tm);
  if (type === 'penalty') {
    // todos fuera del área, menos el arquero que ataja
    for (const p of g.players) {
      if (p === taker) continue;
      if (p.team === def && p.role === 'gk') { p.x = def === 'dog' ? 1.5 : CFG.L - 1.5; p.y = 30; continue; }
      p.x = tm === 'dog' ? Math.min(p.x, CFG.L - CFG.box.x - 4) : Math.max(p.x, CFG.box.x + 4);
    }
  } else if (type === 'goalkick') {
    for (const p of g.players) if (p !== taker && p.team !== tm && inBox(tm, p.x, p.y)) p.x = tm === 'dog' ? CFG.box.x + 3 : CFG.L - CFG.box.x - 3;
  } else pushAway(g, g.ball, def, type === 'throw' ? 5 : 8);
  if (tm === 'cat') g.ctrl = type === 'penalty' ? gkOf(g, 'dog') : nearestOf(g, 'dog', g.ball);
}

// ---------- reglas ----------
function foul(g, off, victim) {
  off.fouls++; g.stats.fouls[off.team]++;
  const spot = { x: victim.x, y: victim.y };
  const pen = inBox(off.team, spot.x, spot.y);
  emit(g, 'foul', { team: off.team });
  let card = '';
  if (off.fouls === 2) card = 'yellow';
  if (off.fouls >= 3 && off.role !== 'gk' && team(g, off.team).length > 8) { card = 'red'; off.out = true; }
  if (card) emit(g, 'card', { team: off.team, card });
  g.cards = { team: off.team, card, id: off.id, t: 2.2 };
  say(g, pen ? '¡Penal!' : card === 'red' ? '¡Falta y tarjeta roja!' : card === 'yellow' ? '¡Falta y tarjeta amarilla!' : '¡Falta!', 2.2);
  release(g);
  const tm = victim.team;
  if (pen) {
    const spotX = tm === 'dog' ? CFG.L - 11 : 11;
    setPiece(g, 'penalty', tm, { x: spotX, y: 30 }, team(g, tm).find((p) => p.idx === 9) || team(g, tm).find((p) => p.role !== 'gk') || victim);
  } else setPiece(g, 'free', tm, spot, nearestOf(g, tm, spot, (p) => p.role !== 'gk') || victim);
}

export function tackle(g, a, o) {
  if (a.tackleCd > 0 || a.stun > 0 || g.ball.owner !== o || o.role === 'gk') return false; // al arquero no se le saca la pelota
  a.tackleCd = 0.9;
  const behind = Math.cos(o.f) * (a.x - o.x) + Math.sin(o.f) * (a.y - o.y) < -0.4 * dist(a, o);
  const human = a === g.ctrl;
  if (g.rng() < (behind ? (human ? 0.25 : 0.45) : (human ? 0.02 : 0.06))) { foul(g, a, o); return true; }
  const pWin = human ? 0.7 : a.team === 'cat' ? 0.25 : 0.6;
  if (g.rng() < pWin) {
    o.stun = 0.7; o.cool = 0.4;
    give(g, a);
    emit(g, 'tackle', { team: a.team });
    return true;
  }
  a.stun = 0.55; emit(g, 'miss');
  return false;
}

function kickBall(g, p, vx, vy, { shot = false, receiver = null } = {}) {
  const b = g.ball;
  b.owner = null; b.vx = vx; b.vy = vy; b.shot = shot; b.receiver = receiver ? receiver.id : null; b.last = p.team; b.gkRoll = null;
  b.x = p.x + Math.cos(p.f) * R.ballOff; b.y = p.y + Math.sin(p.f) * R.ballOff;
  p.cool = 0.35;
}

// elige a quién pasarle: el compañero más "en esa dirección", cerca y libre
export function pickPass(g, p, dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len < 0.01) { dx = Math.cos(p.f); dy = Math.sin(p.f); } else { dx /= len; dy /= len; }
  const foes = team(g, other(p.team));
  let best = null, bs = -1e9;
  for (const q of team(g, p.team)) {
    if (q === p) continue;
    const d = dist(p, q);
    if (d < 4 || d > 52) continue;
    const c = ((q.x - p.x) * dx + (q.y - p.y) * dy) / d;
    if (c < 0.5) continue;
    const open = Math.min(...foes.map((f) => dist(f, q)));
    const s = c * 1.2 - d / 90 + (open > 5 ? 0.25 : 0) + (q.role === 'gk' ? -0.4 : 0);
    if (s > bs) { bs = s; best = q; }
  }
  return { target: best, dx, dy };
}

export function doPass(g, p, dx, dy, forced = null) {
  if (g.ball.owner !== p) return false;
  const { target: auto, dx: ux, dy: uy } = pickPass(g, p, dx, dy);
  const target = forced && forced !== p && forced.team === p.team && !forced.out ? forced : auto;
  if (target) {
    const tx = target.x + target.vx * 0.35, ty = target.y + target.vy * 0.35;
    const d = Math.hypot(tx - p.x, ty - p.y);
    const sp = clamp(d * 1.4 + 14, CFG.pass.min, CFG.pass.max);
    const a = Math.atan2(ty - p.y, tx - p.x); p.f = a;
    kickBall(g, p, Math.cos(a) * sp, Math.sin(a) * sp, { receiver: target });
    if (p.team === 'dog') { g.ctrl = target; g.ctrlAuto = 1.4; } // pasás a controlar al que la recibe
  } else {
    p.f = Math.atan2(uy, ux);
    kickBall(g, p, ux * 30, uy * 30);
  }
  emit(g, 'pass', { team: p.team });
  endSet(g);
  return true;
}

export function doShoot(g, p, aimY = 0) {
  if (g.ball.owner !== p) return false;
  const gx = p.team === 'dog' ? CFG.L + 1 : -1;
  const d = Math.abs(gx - p.x);
  const ty = 30 + clamp(aimY, -1, 1) * 4.2;
  const pen = g.state === 'set' && g.restart && g.restart.type === 'penalty';
  const err = (g.rng() - 0.5) * 2 * (pen ? 0.05 : 0.045 + 0.0068 * d) * (p.team === 'cat' ? 1.15 : 1);
  const a = Math.atan2(ty - p.y, gx - p.x) + err; p.f = a;
  const fire = p.team === 'dog' && g.fire;
  const sp = CFG.shot * (fire ? CFG.fireSpeed : 1);
  kickBall(g, p, Math.cos(a) * sp, Math.sin(a) * sp, { shot: true });
  if (fire) { g.ball.fire = true; g.fire = false; }
  g.stats.shots[p.team]++;
  emit(g, 'shot', { team: p.team, fire });
  checkObjective(g);
  endSet(g);
  return true;
}
function endSet(g) { if (g.state === 'set') { g.state = 'play'; g.restart = null; emit(g, 'whistle'); } }

// ---------- movimiento ----------
function steer(p, tx, ty, sp, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  let wx = 0, wy = 0;
  if (d > 0.5) { const s = Math.min(sp, d * 6); wx = (dx / d) * s; wy = (dy / d) * s; }
  const k = Math.min(1, dt * 9);
  p.vx += (wx - p.vx) * k; p.vy += (wy - p.vy) * k;
}
// el arquero no sale de su área
function confine(p) {
  if (p.role !== 'gk') return;
  const x0 = p.team === 'dog' ? 0.6 : CFG.L - CFG.box.x + 0.6, x1 = p.team === 'dog' ? CFG.box.x - 0.6 : CFG.L - 0.6;
  p.x = clamp(p.x, x0, x1); p.y = clamp(p.y, CFG.box.y[0] + 0.6, CFG.box.y[1] - 0.6);
}
function integrate(p, dt) {
  if (p.stun > 0) { p.vx = p.vy = 0; return; }
  p.x = clamp(p.x + p.vx * dt, 0.6, CFG.L - 0.6); p.y = clamp(p.y + p.vy * dt, 0.6, CFG.W - 0.6);
  confine(p);
  if (Math.hypot(p.vx, p.vy) > 1.2) p.f = Math.atan2(p.vy, p.vx);
}

function formationTarget(g, p) {
  const h = homeOf(p), b = g.ball;
  if (p.role === 'gk') return { x: h.x, y: 30 + clamp((b.y - 30) * 0.18, -4, 4) };
  const push = clamp(b.x - 50, -30, 30) * 0.45;
  return { x: clamp(h.x + push, 3, CFG.L - 3), y: clamp(h.y + (b.y - 30) * 0.25, 3, CFG.W - 3) };
}

function projectedGoalY(g, tm) {
  const b = g.ball, gx = tm === 'dog' ? 0 : CFG.L;
  const toward = tm === 'dog' ? b.vx < -1 : b.vx > 1;
  if (!toward) return null;
  return b.y + b.vy * ((gx - b.x) / b.vx);
}

function think(g, p, dt) {
  const b = g.ball, tm = p.team, foes = team(g, other(tm));
  const speed = p.role === 'gk' ? (tm === 'cat' ? CFG.speed.catGk : CFG.speed.gk) : tm === 'cat' ? CFG.speed.cat : CFG.speed.dog;
  p.think -= dt;
  const owner = b.owner;
  if (owner === p) {
    // ---- bot con la pelota (los gatos; el perro con pelota lo maneja el jugador) ----
    const goalX = tm === 'cat' ? 0 : CFG.L;
    const dGoal = Math.abs(p.x - goalX);
    const near = Math.min(...foes.map((f) => dist(f, p)));
    if (g.state === 'set') {
      if (g.stateT > 1.1) {
        if (g.restart?.type === 'penalty' || (dGoal < 30 && p.role !== 'gk')) doShoot(g, p, g.rng() * 2 - 1);
        else doPass(g, p, dirOf(tm), (g.rng() - 0.5) * 1.2);
      }
      return;
    }
    if (p.role === 'gk') { if (p.think <= 0) doPass(g, p, dirOf(tm), g.rng() - 0.5); return; }
    if (p.think <= 0) {
      p.think = 0.35 + g.rng() * 0.25;
      if (dGoal < 26 && g.rng() < 0.55) return void doShoot(g, p, g.rng() * 2 - 1);
      if (dGoal < 42 && near > 7 && g.rng() < 0.2) return void doShoot(g, p, g.rng() * 2 - 1);
      if ((near < 5 && g.rng() < 0.6) || g.rng() < 0.12) {
        const pick = pickPass(g, p, dirOf(tm), (30 - p.y) / 40);
        if (pick.target && Math.abs(pick.target.x - goalX) < dGoal + 12) return void doPass(g, p, pick.target.x - p.x, pick.target.y - p.y);
      }
    }
    // gambeta hacia el arco, esquivando al rival más cercano
    const f = foes.reduce((a, c) => (dist(c, p) < dist(a, p) ? c : a), foes[0]);
    let ex = 0, ey = 0;
    if (f && dist(f, p) < 6) { ex = p.x - f.x; ey = p.y - f.y; const m = Math.hypot(ex, ey) || 1; ex = (ex / m) * 14; ey = (ey / m) * 14; }
    steer(p, p.x + (goalX - p.x) * 0.1 + ex, p.y + (30 - p.y) * 0.05 + ey, CFG.speed.catBall, dt);
    return;
  }
  if (g.state === 'set') { p.vx = p.vy = 0; return; }

  // ---- sin pelota ----
  if (p.role === 'gk') {
    const gy = projectedGoalY(g, tm);
    const gx = tm === 'dog' ? 1.8 : CFG.L - 1.8;
    const ty = gy != null && gy > 17 && gy < 43 ? clamp(gy, CFG.goal[0] - 1.5, CFG.goal[1] + 1.5) : formationTarget(g, p).y;
    const loose = inBox(tm, b.x, b.y) && !b.owner && Math.hypot(b.vx, b.vy) < 22;
    if (loose && nearestOf(g, tm, b)?.id === p.id) steer(p, b.x, b.y, speed, dt);
    else steer(p, gx, ty, speed * (gy != null ? 1.5 : 1), dt);
    return;
  }
  const chasers = team(g, tm).filter((q) => q.role !== 'gk' && q !== g.ctrl).sort((x, y) => dist(x, b) - dist(y, b)).slice(0, tm === 'cat' ? 2 : 1);
  if ((!owner || owner.team !== tm) && chasers.includes(p) && !(owner && owner.role === 'gk')) { // al arquero no se lo marca
    const tgt = owner ? { x: owner.x + owner.vx * 0.25, y: owner.y + owner.vy * 0.25 } : { x: b.x + b.vx * 0.25, y: b.y + b.vy * 0.25 };
    steer(p, tgt.x, tgt.y, speed, dt);
    if (owner && !(owner.shield > 0) && dist(p, owner) < R.tackle - 0.3 && p.tackleCd <= 0 && g.rng() < dt * 2.5) tackle(g, p, owner);
    return;
  }
  if (tm === 'dog' && owner && owner.team === 'cat' && p.role !== 'gk' && p !== g.ctrl) {
    // los perros marcan: cada uno se pone entre el gato más cercano a él y el arco propio
    const mark = foes.filter((f) => f.role !== 'gk' && f !== owner && !f.out).sort((x, y) => dist(x, p) - dist(y, p))[0];
    if (mark && dist(mark, p) < 22) { steer(p, mark.x - 2.4, mark.y + (30 - mark.y) * 0.1, speed * 0.9, dt); return; }
  }
  const t = formationTarget(g, p);
  if (owner && owner.team === tm) t.x += dirOf(tm) * 7; // acompañan el ataque
  steer(p, t.x, t.y, speed * 0.8, dt);
}

function humanMove(g, p, inp, dt) {
  const has = g.ball.owner === p;
  const sp = p.role === 'gk' ? CFG.speed.gk + 1 : has ? CFG.speed.humanBall : CFG.speed.human;
  const len = Math.hypot(inp.dx, inp.dy);
  const k = Math.min(1, dt * 12);
  if (len > 0.1) {
    g.ctrlAuto = 0;
    p.vx += ((inp.dx / len) * sp - p.vx) * k; p.vy += ((inp.dy / len) * sp - p.vy) * k;
  } else if (g.ctrlAuto > 0 && !g.ball.owner) {
    steer(p, g.ball.x + g.ball.vx * 0.3, g.ball.y + g.ball.vy * 0.3, sp, dt); // el que recibe el pase va solo a buscarla
  } else { p.vx -= p.vx * k; p.vy -= p.vy * k; }
}

function separate(g, dt) {
  const ps = g.players.filter((p) => !p.out);
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], c = ps[j], d = dist(a, c);
      if (d < 1.7 && d > 0.001) {
        const push = ((1.7 - d) / d) * 6 * dt;
        const ox = (a.x - c.x) * push, oy = (a.y - c.y) * push;
        a.x += ox; a.y += oy; c.x -= ox; c.y -= oy;
      }
    }
  for (const p of ps) { p.x = clamp(p.x, 0.6, CFG.L - 0.6); p.y = clamp(p.y, 0.6, CFG.W - 0.6); confine(p); }
}

// ---------- pelota ----------
function ballStep(g, dt, free = false) {
  const b = g.ball;
  if (b.owner) {
    const o = b.owner;
    const rx = o.x + Math.cos(o.f) * R.ballOff, ry = o.y + Math.sin(o.f) * R.ballOff;
    // el que lleva la pelota se la puede llevar afuera (menos por el arco: ahí no se entra gambeteando)
    const inGoalMouth = ry > CFG.goal[0] && ry < CFG.goal[1];
    const out = g.state === 'play' && !free && o.role !== 'gk' && (ry < 0 || ry > CFG.W || ((rx < 0 || rx > CFG.L) && !inGoalMouth));
    if (out) {
      b.owner = null; b.x = rx; b.y = ry; b.vx = b.vy = 0; b.shot = false; b.last = o.team; o.cool = 0.6;
      return outOfBounds(g);
    }
    b.x = clamp(rx, 0.3, CFG.L - 0.3); b.y = clamp(ry, 0.3, CFG.W - 0.3);
    b.vx = o.vx; b.vy = o.vy;
    return;
  }
  const f = Math.exp(-0.75 * dt);
  b.vx *= f; b.vy *= f;
  b.x += b.vx * dt; b.y += b.vy * dt;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp < 0.4) { b.vx = b.vy = 0; b.shot = false; }
  if (free) { if (b.x < -2.5 || b.x > CFG.L + 2.5) b.vx = -b.vx * 0.3; return; } // festejo: rueda dentro del arco, sin reglas
  // quién la agarra
  let best = null, bd = 1e9;
  for (const p of g.players) {
    if (p.out || p.stun > 0 || p.cool > 0) continue;
    const d = dist(p, b), rec = b.receiver === p.id;
    const r = p.role === 'gk' ? R.gkPick : rec ? 2.6 : sp > 30 ? 1.4 : R.pick;
    if (d > r) continue;
    if (sp > 48 && p.role !== 'gk' && !rec) continue;
    if (d < bd) { bd = d; best = p; }
  }
  if (best) {
    if (best.role === 'gk' && b.shot && best.team !== b.last && sp > 30) {
      // atajada: la agarra, la rechaza o se le cuela
      if (b.gkRoll !== best.id) {
        b.gkRoll = best.id;
        const r = g.rng(), pc = b.fire ? CFG.fireSave : best.team === 'cat' ? 0.62 : 0.6;
        if (r < pc) { give(g, best); emit(g, 'save'); say(g, best.team === 'cat' ? '¡Atajó el gato!' : '¡Atajó tu arquero!', 1.6); return; }
        if (r < pc + 0.28) {
          const a = Math.atan2(b.y - best.y, b.x - best.x) + (g.rng() - 0.5) * 1.4;
          b.vx = Math.cos(a) * sp * 0.45; b.vy = Math.sin(a) * sp * 0.45; b.shot = false; best.cool = 0.5; b.last = best.team;
          emit(g, 'save');
          return;
        }
        best.cool = 0.6; // se le coló
      }
    } else {
      const was = b.last, passed = b.receiver === best.id;
      give(g, best);
      if (was !== best.team) { g.combo.dog = g.combo.cat = 0; g.fire = false; emit(g, 'steal', { team: best.team }); }
      else if (passed) addCombo(g, best.team);
      return;
    }
  }
  outOfBounds(g);
}

function outOfBounds(g) {
  const b = g.ball;
  if (b.x < 0 || b.x > CFG.L) {
    const tm = b.x > CFG.L ? 'dog' : 'cat'; // el equipo que atacaba ese arco
    if (b.y > CFG.goal[0] && b.y < CFG.goal[1]) return goal(g, tm);
    const def = other(tm);
    emit(g, 'out');
    if (b.last === tm) {
      setPiece(g, 'goalkick', def, { x: def === 'dog' ? 6 : CFG.L - 6, y: 30 }, gkOf(g, def));
      say(g, 'Saque de arco', 1.2);
    } else {
      const spot = { x: tm === 'dog' ? CFG.L - 0.8 : 0.8, y: b.y < 30 ? 0.8 : CFG.W - 0.8 };
      setPiece(g, 'corner', tm, spot, nearestOf(g, tm, spot, (p) => p.role !== 'gk'));
      say(g, 'Córner', 1.2);
    }
  } else if (b.y < 0 || b.y > CFG.W) {
    emit(g, 'out');
    const tm = other(b.last);
    const spot = { x: clamp(b.x, 3, CFG.L - 3), y: b.y < 0 ? 0.8 : CFG.W - 0.8 };
    setPiece(g, 'throw', tm, spot, nearestOf(g, tm, spot, (p) => p.role !== 'gk'));
    say(g, 'Lateral', 1);
  }
}

function addCombo(g, tm) {
  const n = ++g.combo[tm];
  if (tm !== 'dog') return;
  g.maxCombo = Math.max(g.maxCombo, n);
  if (n >= 3) {
    const pay = n % 3 === 0 ? CFG.bonus.combo : 0;
    g.bonus += pay;
    emit(g, 'combo', { n, coins: pay });
  }
  if (n === CFG.comboFire) { g.fire = true; emit(g, 'fire'); }
  checkObjective(g);
}

function goal(g, tm) {
  const golazo = tm === 'dog' && (g.ball.fire || g.combo.dog >= 3);
  g.combo.dog = g.combo.cat = 0; g.fire = false;
  g.score[tm]++;
  g.state = 'goal'; g.stateT = 0; g.lastGoal = tm;
  g.ball.owner = null; g.ball.vx *= 0.15; g.ball.vy *= 0.15;
  emit(g, 'goal', { team: tm });
  say(g, tm === 'dog' ? '¡GOOOL de los perros!' : '¡Gol de los gatos!', 2.6);
  if (tm === 'dog') {
    if (golazo) { g.bonus += CFG.bonus.golazo; emit(g, 'golazo', { coins: CFG.bonus.golazo }); say(g, '¡Golazo!', 2.6); }
    if (g.score.dog === 3 && !g.hatTrick) { g.hatTrick = true; g.bonus += CFG.bonus.hattrick; emit(g, 'hattrick', { coins: CFG.bonus.hattrick }); say(g, '¡Triplete!', 2.6); }
  }
  checkObjective(g);
}

// ---------- paso del juego ----------
export function step(g, dt, inp = {}) {
  dt = Math.min(dt, 0.05);
  inp = { dx: 0, dy: 0, pass: false, shoot: false, tackle: false, switch: false, ...inp };
  g.stateT += dt; g.bannerT = Math.max(0, g.bannerT - dt);
  if (g.cards) { g.cards.t -= dt; if (g.cards.t <= 0) g.cards = null; }
  if (g.over) return;
  for (const p of g.players) { p.stun = Math.max(0, p.stun - dt); p.cool = Math.max(0, p.cool - dt); p.tackleCd = Math.max(0, p.tackleCd - dt); p.shield = Math.max(0, (p.shield || 0) - dt); }
  g.ctrlAuto = Math.max(0, g.ctrlAuto - dt);

  if (g.state === 'goal') {
    ballStep(g, dt, true); // sigue rodando dentro del arco
    g.ball.x = clamp(g.ball.x, -2.5, CFG.L + 2.5);
    if (g.stateT > 2.6) { startKickoff(g, other(g.lastGoal), null); emit(g, 'whistle'); }
    return;
  }
  if (g.state === 'half') {
    if (g.stateT > 2.4) { g.half = 2; startKickoff(g, 'cat', null); emit(g, 'whistle'); }
    return;
  }

  // control: quien tiene la pelota; sin pelota, el perro más cercano a ella
  const b = g.ball;
  if (b.owner && b.owner.team === 'dog') g.ctrl = b.owner;
  else if (g.state !== 'set') {
    const cur = g.ctrl && !g.ctrl.out ? g.ctrl : null;
    if (inp.switch) {
      const cands = team(g, 'dog').filter((p) => p !== cur).sort((a, c) => dist(a, b) - dist(c, b));
      if (cands[0]) { g.ctrl = cands[0]; g.ctrlAuto = 0; }
    } else if (!(g.ctrlAuto > 0 && cur)) {
      const n = nearestOf(g, 'dog', b);
      if (!cur || (n && n !== cur && dist(n, b) < dist(cur, b) - 1.0)) g.ctrl = n;
    }
  }

  const c = g.ctrl;
  if (c && b.owner === c) {
    if (g.state === 'set' && g.stateT < 0.35) { /* todavía acomodándose */ }
    else if (inp.shoot) doShoot(g, c, inp.aim ?? inp.dy);
    else if (inp.pass) doPass(g, c, inp.dx, inp.dy, inp.passTo || null);
    else if (g.state === 'set' && g.restart?.type !== 'penalty' && g.stateT > 0.5 && Math.hypot(inp.dx, inp.dy) > 0.1) endSet(g);
  } else if (c && g.state === 'play' && inp.tackle && b.owner && b.owner.team === 'cat' && dist(c, b.owner) < R.tackle + 0.9) tackle(g, c, b.owner);

  if (g.state === 'set') {
    // los que no sacan, quietos; el que saca (si sos vos) se puede mover un poco
    for (const p of g.players) {
      if (p.out) continue;
      if (p === g.ctrl) humanMove(g, p, g.restart?.type === 'penalty' || g.stateT < 0.5 ? { dx: 0, dy: 0 } : inp, dt);
      else if (b.owner === p) think(g, p, dt);
      else p.vx = p.vy = 0;
      integrate(p, dt);
    }
    ballStep(g, dt);
    return;
  }

  g.time += dt;
  for (const p of g.players) {
    if (p.out) continue;
    if (p === g.ctrl) humanMove(g, p, inp, dt);
    else think(g, p, dt);
    integrate(p, dt);
  }
  separate(g, dt);
  ballStep(g, dt);

  if (g.state === 'play') {
    if (g.half === 1 && g.time >= CFG.half) { g.state = 'half'; g.stateT = 0; emit(g, 'half'); say(g, 'Entretiempo', 2.4); release(g); }
    else if (g.time >= CFG.half * 2) { g.over = true; g.state = 'over'; g.stateT = 0; checkObjective(g, true); emit(g, 'end'); }
  }
}

export const minute = (g) => Math.min(90, Math.floor((g.time / (CFG.half * 2)) * 90));
export function result(g) { return g.score.dog > g.score.cat ? 'win' : g.score.dog < g.score.cat ? 'lose' : 'draw'; }
export function baseReward(g) { const r = result(g); return r === 'win' ? CFG.rewardWin : r === 'draw' ? CFG.rewardDraw : CFG.rewardLose; }
export function reward(g) { return baseReward(g) + (g.bonus || 0); }
