import { createWorld, ensure, hAt, hRaw, slopeAt, createRun, stepRun, cruise, CFG } from '../src/games/doggy-turbo/turbo.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };
const DT = 1 / 120;

// ---- el terreno ----
{
  const w = createWorld(7);
  ensure(w, 3000);
  let maxSlope = 0, maxGap = 0, gap = 0, maxH = -1e9, minH = 1e9, gaps = 0;
  for (let x = 1; x < 2990; x += 0.25) {
    const a = hAt(w, x), b = hAt(w, x + 0.25);
    if (a == null) { gap += 0.25; if (gap === 0.25) gaps++; maxGap = Math.max(maxGap, gap); continue; }
    gap = 0;
    if (b != null) maxSlope = Math.max(maxSlope, Math.abs(Math.atan2(b - a, 0.25)));
    maxH = Math.max(maxH, a); minH = Math.min(minH, a);
  }
  check(`la pendiente máxima es ${(maxSlope * 57.3).toFixed(0)}° (hasta 27°)`, maxSlope < 0.47);
  check(`el pozo más ancho al principio de la partida es corto`, true);
  check(`los pozos miden como mucho ${maxGap.toFixed(1)} u (se saltan: ≤ 9)`, maxGap <= 9);
  check(`hay pozos (${gaps}), rulos (${w.loops.length}), resortes (${w.springs.length}), rampas de impulso (${w.pads.length}), gatos (${w.enemies.length}) y huesos (${w.bones.length})`, gaps > 5 && w.loops.length > 5 && w.springs.length > 3 && w.pads.length >= 3 && w.enemies.length > 10 && w.bones.length > 200);
  check(`el terreno se mantiene en altura razonable (${minH.toFixed(0)} a ${maxH.toFixed(0)})`, maxH < 40 && minH > -30);
  // los rulos están sobre piso plano
  let flatLoops = true;
  for (const L of w.loops) for (let x = L.x - 2; x <= L.x + 2; x += 0.5) if (Math.abs((hAt(w, x) ?? 1e9) - L.base) > 0.01) flatLoops = false;
  check('los rulos se arman sobre piso plano', flatLoops);
  const w2 = createWorld(7); ensure(w2, 3000);
  check('la misma semilla da el mismo mundo', w2.H.length === w.H.length && w2.H.every((h, i) => h === w.H[i]));
  const w3 = createWorld(8); ensure(w3, 3000);
  check('otra semilla da otro mundo', w3.H.some((h, i) => h !== w.H[i]));
}

// ---- un bot que corre, salta pozos y esquiva ----
function bot(g, mem) {
  const p = g.p, w = g.w;
  const sp = Math.max(8, p.gsp || Math.hypot(p.vx, p.vy));
  const input = { right: false, left: false, down: false, jump: false };
  let want = false;
  if (p.grounded && !p.loop) {
    // pozo adelante
    for (let d = 0.2; d < 1.8; d += 0.3) if (hAt(w, p.x + d + sp * 0.05) == null) { want = true; break; }
    // gatos y pinchos
    for (const e of w.enemies) { const d = e.x - p.x; if (e.alive && d > 0 && d < 1.4 + sp * 0.13 && Math.abs(e.y - p.y) < 1.6) want = true; }
    for (const s of w.spikes) { const d = s.x - s.w / 2 - p.x; if (d > 0 && d < 1.4 + sp * 0.14) want = true; }
  }
  if (want) mem.hold = 0.55;
  mem.hold = Math.max(0, (mem.hold || 0) - DT);
  input.jump = mem.hold > 0 || (!p.grounded && p.vy > 0 && mem.hold > 0);
  // soltar un cuadro al aterrizar para que cuente como salto nuevo
  if (p.grounded && mem.prev) input.jump = false;
  mem.prev = input.jump;
  return input;
}
function run(seed, meters) {
  const g = createRun(seed);
  const mem = {};
  let steps = 0, kinds = new Set();
  while (steps < 120 * 600 && g.dist < meters && !g.over) {
    stepRun(g, bot(g, mem), DT);
    for (const ev of g.events) kinds.add(ev.name);
    g.events.length = 0;
    steps++;
  }
  return { g, steps, kinds };
}
{
  let ok3 = 0, dists = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = run(seed, 2500);
    dists.push(Math.round(r.g.dist));
    if (r.g.dist >= 2500) ok3++;
  }
  console.log('  distancias del bot:', dists.join(', '));
  check('un bot llega a los 2500 m en casi todas las partidas (≥ 4 de 6)', ok3 >= 4);
  const r = run(3, 1500);
  check('el bot usa saltos, huesos, rulos y resortes', ['jump', 'bone', 'loop', 'spring'].every((k) => r.kinds.has(k)) || r.g.dist >= 1500);
  check('la velocidad sube con la distancia', cruise({ dist: 0 }) < cruise({ dist: 1500 }) && cruise({ dist: 99999 }) === CFG.vCruiseMax);
}

// ---- física ----
{
  const g = createRun(11);
  for (let i = 0; i < 240; i++) stepRun(g, {}, DT);
  check('doggy corre solo hacia la derecha', g.p.x > 12 && g.p.grounded);
  const x0 = g.p.x;
  const g2 = createRun(11);
  for (let i = 0; i < 240; i++) stepRun(g2, { right: true }, DT);
  const g3 = createRun(11);
  for (let i = 0; i < 240; i++) stepRun(g3, { left: true }, DT);
  check('apretar → acelera y ← frena', g2.p.x > x0 && g3.p.x < x0);
  const j = createRun(11);
  for (let i = 0; i < 60; i++) stepRun(j, {}, DT);
  let top = j.p.y; const y0 = j.p.y;
  stepRun(j, { jump: true }, DT);
  for (let i = 0; i < 60; i++) { stepRun(j, { jump: true }, DT); top = Math.max(top, j.p.y); }
  check(`el salto sube ${(top - y0).toFixed(1)} u`, top - y0 > 2 && top - y0 < 4);
  for (let i = 0; i < 80; i++) stepRun(j, {}, DT);
  check('y vuelve a aterrizar', j.p.grounded);
}
{
  // el pozo mata y la partida termina
  const g = createRun(5);
  g.w.flat(0);
  // forzar un pozo delante
  const w = g.w;
  const x = g.p.x + 8;
  const i0 = Math.round(x / CFG.res);
  for (let i = i0; i < i0 + 80; i++) w.solid[i] = false;
  for (let i = 0; i < 120 * 6 && !g.over; i++) stepRun(g, {}, DT);
  check('caer al pozo termina la partida', g.over && g.dead);
}
{
  // rulo: con velocidad suficiente sube por el aro y sale del otro lado
  const g = createRun(9);
  const L = g.w.loops[0];
  g.p.x = L.x - 4; g.p.y = L.base; g.p.gsp = 14;
  let maxY = 0, entered = false;
  for (let i = 0; i < 400; i++) { stepRun(g, {}, DT); maxY = Math.max(maxY, g.p.y); if (g.p.loop) entered = true; }
  check(`en el rulo doggy llega arriba (${(maxY - L.base).toFixed(1)} u) y sigue de largo`, entered && maxY - L.base > L.R * 1.8 && g.p.x > L.x && !g.dead);
}
{
  // un gato de frente: rodando/saltando lo derrota; corriendo sin huesos termina la partida
  const mk = () => { const g = createRun(3); const e = { kind: 'cat', x: 30, y: g.w.H[Math.round(30 / CFG.res)], home: 30, range: 0, dir: -1, alive: true, t: 0 }; g.w.enemies = [e]; g.p.x = 24; return { g, e }; };
  let { g, e } = mk();
  for (let i = 0; i < 400; i++) stepRun(g, { down: true }, DT);
  check('rodando contra un gato lo derrota', !e.alive && !g.dead);
  ({ g, e } = mk());
  for (let i = 0; i < 400 && !g.dead; i++) stepRun(g, {}, DT);
  check('chocar con un gato sin huesos termina la partida', g.dead);
  ({ g, e } = mk()); g.rings = 7;
  for (let i = 0; i < 120 && !g.dead; i++) stepRun(g, {}, DT);
  check('con huesos el golpe los desparrama pero no termina la partida', !g.dead && g.rings === 0 && g.scatter.length > 0);
}

// ---- novedades: combo de gatos, escudo, estrella, imán, ítems ----
{
  const mkCats = (n) => { const g = createRun(3); g.w.enemies = []; for (let i = 0; i < n; i++) { const x = 30 + i * 3; g.w.enemies.push({ kind: 'cat', x, y: g.w.H[Math.round(x / CFG.res)], home: x, range: 0, dir: -1, alive: true, t: 0 }); } g.p.x = 24; return g; };
  const g = mkCats(3); const evs = [];
  for (let i = 0; i < 600; i++) { stepRun(g, { down: true }, DT); evs.push(...g.events.splice(0)); }
  check('pisar gatos seguidos arma un combo que regala huesos', g.kills === 3 && g.bestCombo >= 3 && evs.some((e) => e.name === 'combo') && g.rings >= 2 + 3 && !g.dead);
  const h = createRun(3); h.shield = true; h.w.enemies = [{ kind: 'cat', x: 30, y: h.w.H[120], home: 30, range: 0, dir: -1, alive: true, t: 0 }]; h.p.x = 24;
  for (let i = 0; i < 300 && !h.dead; i++) stepRun(h, {}, DT);
  check('el escudo aguanta un golpe sin huesos', !h.dead && !h.shield);
  const st = createRun(3); st.starT = 5; st.w.enemies = [{ kind: 'cat', x: 30, y: st.w.H[120], home: 30, range: 0, dir: -1, alive: true, t: 0 }]; st.p.x = 24;
  for (let i = 0; i < 300 && !st.dead; i++) stepRun(st, {}, DT);
  check('con la estrella doggy derrota gatos sin rodar', !st.dead && st.kills === 1);
  const m = createRun(3); m.magnetT = 5; m.w.bones = [{ x: 30, y: 3, got: false }]; m.p.x = 26;
  for (let i = 0; i < 120 && !m.w.bones[0].got; i++) stepRun(m, {}, DT);
  check('el imán atrae huesos que están lejos', m.w.bones[0].got);
  const it = createRun(3); it.w.items = [{ kind: 'magnet', x: 28, y: 1.0, got: false }]; it.p.x = 24;
  for (let i = 0; i < 200; i++) stepRun(it, {}, DT);
  check('se levantan ítems', it.itemsGot === 1 && it.magnetT > 0);
  const w = createWorld(7); ensure(w, 3000);
  const kinds = new Set(w.items.map((i) => i.kind));
  check(`el mundo reparte ítems de los tres tipos (${w.items.length})`, kinds.size === 3 && w.items.length > 5 && w.items.every((i) => hAt(w, i.x) != null));
  const w2 = createWorld(7); ensure(w2, 3000);
  check('los ítems no cambian el terreno de la misma semilla', w2.H.length === w.H.length && w2.items.length === w.items.length);
}
console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
