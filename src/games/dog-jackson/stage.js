// Dibujo del escenario de Dog Jackson en un canvas 2D: luces con haces y niebla, piso con reflejos, pantalla de leds,
// banda de perros, el bailarín y el público a oscuras. Lo estático se cachea en canvases fuera de pantalla.
const TAU = Math.PI * 2;
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const ell = (ctx, x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const kickOf = (beats, k = 7) => Math.exp(-(beats - Math.floor(beats)) * k); // pulso que decae después de cada tiempo

export const LIGHT_COLORS = ['#ff3d9a', '#3dd9ff', '#ffd23f', '#9b6bff', '#7dff6a'];

// ---------------- caches ----------------
let DPR = 1;
export function setStageDpr(d) { DPR = d; }
const layers = new Map();
function layer(name, w, h, paint) {
  const key = `${w}|${h}|${DPR}`;
  let c = layers.get(name);
  if (!c || c.key !== key) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(w * DPR)); cv.height = Math.max(1, Math.ceil(h * DPR));
    const x = cv.getContext('2d');
    x.scale(DPR, DPR);
    paint(x);
    c = { key, cv };
    layers.set(name, c);
  }
  return c.cv;
}
const sprites = new Map();
function sprite(name, w, h, paint) {
  let c = sprites.get(name);
  if (!c) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    paint(cv.getContext('2d'), w, h);
    c = cv; sprites.set(name, c);
  }
  return c;
}
const hazeSprite = (col) => sprite('haze' + col, 128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, col + 'cc'); g.addColorStop(0.5, col + '44'); g.addColorStop(1, col + '00');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
const coneSprite = () => sprite('cone', 64, 128, (x, w, h) => {
  const g = x.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0, 'rgba(210,235,255,0.7)'); g.addColorStop(1, 'rgba(210,235,255,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.42, h); x.lineTo(w * 0.58, h); x.lineTo(w, 0); x.lineTo(0, 0); x.closePath(); x.fill();
});

// ---------------- cabezas de perro (de frente) ----------------
function head(ctx, r, c, { shades = true, hat = false, tilt = 0, mouth = 0, mic = false, flop = 0, beats = 0 } = {}) {
  ctx.save();
  ctx.rotate(tilt);
  // orejas largas colgando, con interior
  for (const sd of [-1, 1]) {
    ctx.fillStyle = c.ear;
    ell(ctx, sd * r * 1.02, r * 0.3, r * 0.34, r * 0.82, sd * -0.18 + flop * -sd * 0 + flop); ctx.fill();
    ctx.fillStyle = '#00000030';
    ell(ctx, sd * r * 1.0, r * 0.36, r * 0.18, r * 0.58, sd * -0.18 + flop); ctx.fill();
  }
  // cabeza con volumen
  ctx.fillStyle = c.fur;
  ell(ctx, 0, 0, r, r * 0.92); ctx.fill();
  const fg = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.05);
  fg.addColorStop(0, 'rgba(255,255,255,0.3)'); fg.addColorStop(0.6, 'rgba(255,255,255,0)'); fg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = fg; ell(ctx, 0, 0, r, r * 0.92); ctx.fill();
  // hocico
  ctx.fillStyle = c.snout;
  ell(ctx, 0, r * 0.38, r * 0.52, r * 0.42); ctx.fill();
  ctx.fillStyle = '#ffffff22'; ell(ctx, -r * 0.1, r * 0.3, r * 0.3, r * 0.2); ctx.fill();
  ctx.fillStyle = '#00000022';
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { ell(ctx, sd * r * (0.22 + i * 0.07), r * (0.42 + i * 0.05), r * 0.025, r * 0.025); ctx.fill(); }
  // nariz con brillo
  ctx.fillStyle = '#16121c';
  ell(ctx, 0, r * 0.2, r * 0.2, r * 0.13); ctx.fill();
  ctx.fillStyle = '#ffffff99'; ell(ctx, -r * 0.07, r * 0.16, r * 0.06, r * 0.03); ctx.fill();
  ctx.strokeStyle = '#2a1a14'; ctx.lineWidth = r * 0.06; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, r * 0.32); ctx.lineTo(0, r * (0.46 + mouth * 0.1)); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, r * 0.46, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (mouth > 0.4) {
    ctx.fillStyle = '#7a1c2a'; ell(ctx, 0, r * 0.58, r * 0.16, r * 0.12 * mouth); ctx.fill();
    ctx.fillStyle = '#ff7a9a'; ell(ctx, 0, r * (0.62 + 0.04 * mouth), r * 0.09, r * 0.06 * mouth); ctx.fill();
  }
  if (shades) {
    for (const sd of [-1, 1]) {
      const x0 = sd < 0 ? -r * 0.82 : r * 0.08;
      const lg = ctx.createLinearGradient(x0, -r * 0.34, x0 + r * 0.74, r * 0.06);
      lg.addColorStop(0, '#2a2a46'); lg.addColorStop(0.5, '#08080e'); lg.addColorStop(1, '#14142a');
      ctx.fillStyle = lg; rr(ctx, x0, -r * 0.34, r * 0.74, r * 0.4, r * 0.14); ctx.fill();
      ctx.strokeStyle = '#555a70'; ctx.lineWidth = r * 0.03; rr(ctx, x0, -r * 0.34, r * 0.74, r * 0.4, r * 0.14); ctx.stroke();
    }
    ctx.fillStyle = '#0a0a10'; ctx.fillRect(-r * 0.1, -r * 0.24, r * 0.2, r * 0.06);
    // reflejo de las luces que se desliza por los lentes
    const gl = ((beats * 0.35) % 1) * r * 0.5;
    ctx.fillStyle = '#ffffff66';
    ctx.beginPath(); ctx.moveTo(-r * 0.74 + gl, -r * 0.3); ctx.lineTo(-r * 0.6 + gl, -r * 0.3); ctx.lineTo(-r * 0.7 + gl, r * 0.02); ctx.lineTo(-r * 0.8 + gl, r * 0.02); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 0.16 + gl, -r * 0.3); ctx.lineTo(r * 0.3 + gl, -r * 0.3); ctx.lineTo(r * 0.2 + gl, r * 0.02); ctx.lineTo(r * 0.1 + gl, r * 0.02); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#fff'; ell(ctx, -r * 0.38, -r * 0.1, r * 0.17, r * 0.2); ctx.fill(); ell(ctx, r * 0.38, -r * 0.1, r * 0.17, r * 0.2); ctx.fill();
    ctx.fillStyle = '#111'; ell(ctx, -r * 0.36, -r * 0.08, r * 0.09, r * 0.13); ctx.fill(); ell(ctx, r * 0.4, -r * 0.08, r * 0.09, r * 0.13); ctx.fill();
    ctx.fillStyle = '#fff'; ell(ctx, -r * 0.33, -r * 0.13, r * 0.03, r * 0.03); ctx.fill(); ell(ctx, r * 0.43, -r * 0.13, r * 0.03, r * 0.03); ctx.fill();
  }
  if (mic) { // vincha con micrófono
    ctx.strokeStyle = '#d6d6e0'; ctx.lineWidth = r * 0.05;
    ctx.beginPath(); ctx.moveTo(r * 0.92, -r * 0.1); ctx.quadraticCurveTo(r * 1.0, r * 0.6, r * 0.3, r * 0.62); ctx.stroke();
    ctx.fillStyle = '#16121c'; ell(ctx, r * 0.26, r * 0.62, r * 0.1, r * 0.08); ctx.fill();
  }
  if (hat) {
    ctx.save();
    ctx.translate(0, -r * 0.78);
    ctx.rotate(-0.12);
    ctx.fillStyle = '#0c0a12';
    ell(ctx, 0, r * 0.2, r * 1.45, r * 0.3); ctx.fill();
    rr(ctx, -r * 0.72, -r * 0.72, r * 1.44, r * 0.95, r * 0.34); ctx.fill();
    ctx.fillStyle = '#1c1830'; rr(ctx, -r * 0.2, -r * 0.7, r * 0.4, r * 0.12, r * 0.06); ctx.fill(); // pellizco de la copa
    ctx.fillStyle = '#f2efe6'; ctx.fillRect(-r * 0.72, -r * 0.06, r * 1.44, r * 0.2);
    ctx.fillStyle = '#ff3d9a'; ctx.fillRect(-r * 0.72, r * 0.1, r * 1.44, r * 0.05);
    ctx.fillStyle = '#ffffff22'; ctx.fillRect(-r * 0.55, -r * 0.62, r * 0.18, r * 0.5);
    ctx.fillStyle = '#ffffff33'; ell(ctx, -r * 0.9, r * 0.14, r * 0.35, r * 0.05); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// ---------------- el bailarín (de frente, parado) ----------------
export const POSES = {
  idle: { lean: 0, armL: 0.35, armR: 0.35, jump: 0, crouch: 0, step: 0.3, tilt: 0, mouth: 0 },
  left: { lean: -0.3, armL: 1.6, armR: 0.2, jump: 0, crouch: 0.15, step: 1, tilt: -0.2, mouth: 0.6 },
  right: { lean: 0.3, armL: 0.2, armR: 1.6, jump: 0, crouch: 0.15, step: 1, tilt: 0.2, mouth: 0.6 },
  up: { lean: 0, armL: 2.8, armR: 2.8, jump: 22, crouch: 0, step: 0.1, tilt: 0, mouth: 1 },
  down: { lean: 0, armL: 0.9, armR: 0.9, jump: 0, crouch: 0.95, step: 0.8, tilt: 0.1, mouth: 0.4 },
  miss: { lean: 0.12, armL: -0.1, armR: -0.1, jump: 0, crouch: 0.35, step: 0.2, tilt: 0.35, mouth: 0 },
};

function arm(ctx, sx, sy, ex, ey, sd, color, w) {
  const mx = (sx + ex) / 2 + sd * 7, my = (sy + ey) / 2 + 2; // codo apenas doblado hacia afuera
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = '#ffffff1c'; ctx.lineWidth = w * 0.3;
  ctx.beginPath(); ctx.moveTo(sx - 1, sy - 1); ctx.lineTo(mx - 1, my - 1); ctx.lineTo(ex - 1, ey - 1); ctx.stroke();
}

export function drawDancer(ctx, x, y, s, P, beats) {
  const bounce = Math.abs(Math.sin(beats * Math.PI)) * 5;
  const act = clamp((Math.abs(P.armL - 0.35) + Math.abs(P.armR - 0.35)) / 1.2 + P.crouch + P.jump / 10, 0, 1);
  const idle = 1 - act;
  const sway = Math.sin(beats * Math.PI) * 4 * idle;
  ctx.save();
  ctx.translate(x + sway, y - P.jump * 1 - (P.jump ? 0 : bounce * (1 - P.crouch)));
  ctx.scale(s, s);
  // sombra sobre el piso
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#000'; ell(ctx, -sway, P.jump + bounce, 44 - P.jump * 0.4, 8); ctx.fill(); ctx.restore();
  const hipY = -58 + P.crouch * 20;
  const spread = 10 + P.step * 15;
  // cola que mueve
  ctx.save();
  ctx.strokeStyle = '#8a4520'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  const wag = Math.sin(beats * Math.PI * 4) * (6 + act * 8);
  ctx.beginPath(); ctx.moveTo(0, hipY - 6); ctx.quadraticCurveTo(-26, hipY - 12 + wag * 0.3, -30 + wag, hipY - 36); ctx.stroke();
  ctx.restore();
  // piernas, pantalón con raya, medias blancas y mocasines
  for (const sd of [-1, 1]) {
    const hx = sd * 9, fx = sd * spread, up = P.jump ? 8 : 0;
    ctx.strokeStyle = '#17141f'; ctx.lineWidth = 15; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hipY); ctx.lineTo(fx, -12 - up); ctx.stroke();
    ctx.strokeStyle = '#ffffff14'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - sd * 3, hipY); ctx.lineTo(fx - sd * 3, -12 - up); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(fx - sd * 0.5, -22 - up); ctx.lineTo(fx, -12 - up); ctx.stroke();
    ctx.fillStyle = '#0a0a10'; ell(ctx, fx + sd * 5, -6 - up, 14, 7); ctx.fill();
    ctx.fillStyle = '#ffffff55'; ell(ctx, fx + sd * 8, -9 - up, 6, 1.6); ctx.fill();
  }
  // torso con campera brillante
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(P.lean + Math.sin(beats * Math.PI) * 0.04 * idle);
  const jacket = ctx.createLinearGradient(-26, -90, 26, 0);
  jacket.addColorStop(0, '#3a2c66'); jacket.addColorStop(0.5, '#6a4cc4'); jacket.addColorStop(1, '#2a2050');
  ctx.fillStyle = jacket;
  ell(ctx, 0, -38, 25, 44); ctx.fill();
  // brillo que recorre la campera
  const sh = ctx.createLinearGradient(-26 + ((beats * 0.4) % 1) * 60 - 10, -90, -6 + ((beats * 0.4) % 1) * 60 - 10, 0);
  sh.addColorStop(0, '#ffffff00'); sh.addColorStop(0.5, '#ffffff33'); sh.addColorStop(1, '#ffffff00');
  ctx.fillStyle = sh; ell(ctx, 0, -38, 25, 44); ctx.fill();
  // solapas, camisa, cinturón con hebilla
  ctx.fillStyle = '#f5f1e8'; ctx.beginPath(); ctx.moveTo(-8, -76); ctx.lineTo(0, -52); ctx.lineTo(8, -76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4d3a96'; ctx.beginPath(); ctx.moveTo(-14, -80); ctx.lineTo(-3, -50); ctx.lineTo(-8, -76); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(14, -80); ctx.lineTo(3, -50); ctx.lineTo(8, -76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-14, -26, 28, 5);
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(-4, -27, 8, 7);
  // hombreras doradas
  for (const sd of [-1, 1]) { ctx.fillStyle = '#ffd23f'; ell(ctx, sd * 22, -74, 7, 4, sd * 0.4); ctx.fill(); ctx.fillStyle = '#fff6'; ell(ctx, sd * 22 - 1, -75, 3, 1.2, sd * 0.4); ctx.fill(); }
  // lentejuelas que titilan
  for (let i = 0; i < 14; i++) {
    const tw = 0.5 + 0.5 * Math.sin(beats * 5 + i * 2.1);
    ctx.fillStyle = i % 2 ? '#fff' : '#ffd23f'; ctx.globalAlpha = 0.35 + tw * 0.65;
    ell(ctx, -17 + rand(i) * 34, -72 + rand(i + 9) * 62, 1.4 + tw * 0.8, 1.4 + tw * 0.8); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // brazos con guante blanco (el derecho con strass)
  for (const sd of [-1, 1]) {
    const swing = Math.sin(beats * Math.PI + (sd < 0 ? 0 : 1.2)) * 0.1 * idle;
    const a = (sd < 0 ? P.armL : P.armR) + swing;
    const sx = sd * 22, sy = -72;
    const ex = sx + sd * Math.sin(a) * 50, ey = sy + Math.cos(a) * 50;
    arm(ctx, sx, sy, ex, ey, sd, '#4d3a96', 12);
    ctx.fillStyle = '#4d3a96'; ctx.fillRect(ex - 6, ey - 8, 12, 3);
    ctx.fillStyle = '#fff'; ell(ctx, ex, ey, 9, 9); ctx.fill();
    ctx.fillStyle = '#ffffff88'; ell(ctx, ex - 2, ey - 3, 3, 3); ctx.fill();
    if (sd > 0) for (let i = 0; i < 4; i++) {
      const tw = Math.sin(beats * 6 + i * 1.7);
      ctx.fillStyle = tw > 0.3 ? '#9bf' : '#ffd23f';
      ell(ctx, ex - 4 + i * 2.6, ey - 2 + (i % 2) * 3, 1.3, 1.3); ctx.fill();
      if (tw > 0.85) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex - 9 + i * 2.6, ey - 2); ctx.lineTo(ex + 1 + i * 2.6, ey - 2); ctx.moveTo(ex - 4 + i * 2.6, ey - 7); ctx.lineTo(ex - 4 + i * 2.6, ey + 3); ctx.stroke(); }
    }
  }
  // cabeza con sombrero, anteojos y micrófono
  ctx.translate(0, -100);
  head(ctx, 26, { fur: '#b3622c', snout: '#e0a566', ear: '#6a3315' }, { shades: true, hat: true, tilt: P.tilt, mouth: P.mouth, mic: true, flop: -P.jump * 0.012 + P.tilt * 0.4, beats });
  ctx.restore();
  ctx.restore();
}

// ---------------- banda ----------------
function body(ctx, rx, ry, color, accent) {
  const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
  g.addColorStop(0, '#4a4262'); g.addColorStop(0.35, color); g.addColorStop(1, '#0e0a18');
  ctx.fillStyle = g; ell(ctx, 0, 0, rx, ry); ctx.fill();
  if (accent) { ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(-rx * 0.35, -ry * 0.8); ctx.lineTo(0, -ry * 0.3); ctx.lineTo(rx * 0.35, -ry * 0.8); ctx.closePath(); ctx.fill(); }
}

export function drawDrummer(ctx, x, y, s, beats, hit) {
  const A0 = ctx.globalAlpha;
  const k = kickOf(beats), k2 = kickOf(beats * 2, 9);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const p = beats * 2; // corcheas
  // sombra
  ctx.globalAlpha = 0.45 * A0; ctx.fillStyle = '#000'; ell(ctx, 0, 2, 74, 9); ctx.fill(); ctx.globalAlpha = A0;
  // tarima
  ctx.fillStyle = '#17102a'; rr(ctx, -78, -8, 156, 10, 3); ctx.fill();
  ctx.fillStyle = '#ffffff12'; ctx.fillRect(-78, -8, 156, 2);
  // perro detrás
  ctx.save(); ctx.translate(0, -48); body(ctx, 24, 32, '#2a2438', '#e8365d'); ctx.restore();
  ctx.save(); ctx.translate(0, -92 + Math.sin(beats * Math.PI * 2) * 2); head(ctx, 24, { fur: '#c9a36a', snout: '#efd9b0', ear: '#7a5a2a' }, { shades: true, tilt: Math.sin(beats * Math.PI) * 0.12, flop: Math.sin(beats * Math.PI * 2) * 0.12, beats }); ctx.restore();
  // pie de platillos y platillos (vibran cuando suena)
  ctx.fillStyle = '#c2c8d6'; ctx.fillRect(-62, -86, 2, 60); ctx.fillRect(60, -92, 2, 66);
  const wob = k * Math.sin(beats * 60) * 1.8;
  ctx.fillStyle = '#ffd23f'; ell(ctx, -61, -88 + wob, 28, 5); ctx.fill(); ell(ctx, 61, -94 - wob, 30, 5); ctx.fill();
  ctx.fillStyle = hit ? '#fff' : '#ffffffaa'; ell(ctx, -61, -89 + wob, 20, 2); ctx.fill();
  ctx.fillStyle = '#fff8'; ell(ctx, 58, -95 - wob, 14, 1.6); ctx.fill();
  // hi-hat
  ctx.fillStyle = '#c2c8d6'; ctx.fillRect(-45, -50, 2, 26);
  ctx.fillStyle = '#e0b830'; ell(ctx, -44, -52, 15, 3); ctx.fill();
  // toms
  for (const sd of [-1, 1]) {
    const hx = sd * 22, tk = (sd < 0 ? k2 : kickOf(beats * 2 + 0.5, 9));
    ctx.fillStyle = '#9a1f3d'; rr(ctx, hx - 17, -42, 34, 14, 3); ctx.fill();
    ctx.fillStyle = '#e8365d'; ell(ctx, hx, -42, 17, 6); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.55 + tk * 0.45})`; ell(ctx, hx, -43, 14 + tk * 2, 4); ctx.fill();
  }
  // bombo con aro, logo y brillo de golpe
  const kick = 1 + k * 0.05;
  ctx.fillStyle = '#e8365d'; ell(ctx, 0, -2, 32 * kick, 32 * kick); ctx.fill();
  ctx.fillStyle = '#16121c'; ell(ctx, 0, -2, 25 * kick, 25 * kick); ctx.fill();
  if (k > 0.1) { ctx.strokeStyle = `rgba(255,210,63,${k * 0.8})`; ctx.lineWidth = 3; ell(ctx, 0, -2, 30 + (1 - k) * 8, 30 + (1 - k) * 8); ctx.stroke(); }
  ctx.fillStyle = '#ffd23f'; ctx.font = '700 14px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DJ', 0, 3);
  // brazos con palillos, con estela
  for (const sd of [-1, 1]) {
    const sw = Math.sin(p * Math.PI + (sd < 0 ? 0 : Math.PI));
    const ex = sd * (30 + sw * 14), ey = -44 + (sw > 0 ? -18 : 6);
    ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sd * 18, -70); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = '#fff'; ell(ctx, ex, ey, 5, 5); ctx.fill();
    ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + sd * 12, ey - 14 - sw * 6); ctx.stroke();
    ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + sd * 14, ey - 8 + sw * 8); ctx.stroke();
  }
  ctx.restore();
}

export function drawGuitarist(ctx, x, y, s, beats) {
  const A0 = ctx.globalAlpha;
  const k = kickOf(beats, 6);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const bob = Math.sin(beats * Math.PI * 2) * 3;
  ctx.globalAlpha = 0.45 * A0; ctx.fillStyle = '#000'; ell(ctx, 4, 2, 52, 8); ctx.fill(); ctx.globalAlpha = A0;
  // amplificador detrás
  ctx.fillStyle = '#14101e'; rr(ctx, -78, -62, 34, 60, 3); ctx.fill();
  ctx.fillStyle = '#26203a'; rr(ctx, -74, -58, 26, 38, 2); ctx.fill();
  ctx.strokeStyle = '#ffffff10'; ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-74, -56 + i * 5.5); ctx.lineTo(-48, -56 + i * 5.5); ctx.stroke(); }
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-74, -16, 26, 2); ctx.fillStyle = '#e8365d'; ell(ctx, -52, -9, 2, 2); ctx.fill();
  for (const sd of [-1, 1]) { ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#17141f'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(sd * 9, -36); ctx.lineTo(sd * 16, -4); ctx.stroke(); ctx.fillStyle = '#0a0a10'; ell(ctx, sd * 18, -2, 11, 5); ctx.fill(); ctx.restore(); }
  ctx.save(); ctx.translate(0, -62 + bob * 0.4); body(ctx, 23, 36, '#2a2438', '#ffd23f'); ctx.restore();
  ctx.save(); ctx.translate(0, -112 + bob); head(ctx, 24, { fur: '#2a2a32', snout: '#6a5a4a', ear: '#14141a' }, { shades: true, tilt: Math.sin(beats * Math.PI) * 0.18, flop: Math.sin(beats * Math.PI) * 0.2, beats }); ctx.restore();
  // correa
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-14, -86); ctx.lineTo(16, -42); ctx.stroke();
  // guitarra
  ctx.save(); ctx.translate(0, -52); ctx.rotate(-0.5);
  ctx.fillStyle = '#e8365d'; ell(ctx, 0, 6, 26, 17); ctx.fill(); ell(ctx, 18, 2, 14, 11); ctx.fill();
  ctx.fillStyle = '#ffffff55'; ell(ctx, -6, 0, 10, 4); ctx.fill();
  ctx.fillStyle = '#f2efe6'; rr(ctx, -4, 3, 22, 10, 4); ctx.fill(); // golpeador
  ctx.fillStyle = '#4a3320'; ctx.fillRect(28, -2, 58, 7);
  ctx.strokeStyle = '#d6d6e0'; ctx.lineWidth = 0.8;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(10, -0.5 + i * 2.5); ctx.lineTo(96, -0.5 + i * 2.5); ctx.stroke(); }
  ctx.fillStyle = '#c2a070'; for (let i = 0; i < 5; i++) ctx.fillRect(36 + i * 11, -2, 1.4, 7);
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(84, -5, 14, 13);
  ctx.fillStyle = '#c2c8d6'; for (let i = 0; i < 3; i++) ell(ctx, 88 + i * 4, -5, 1.4, 1.4), ctx.fill();
  ctx.restore();
  // mano que acuerda en el mástil
  ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  const fx = 58 + Math.sin(beats * Math.PI) * 4, fy = -76 - Math.sin(beats * Math.PI) * 3;
  ctx.beginPath(); ctx.moveTo(-14, -86); ctx.lineTo(24, -86); ctx.lineTo(fx, fy); ctx.stroke();
  ctx.fillStyle = '#fff'; ell(ctx, fx, fy, 5.5, 5.5); ctx.fill();
  // brazo que rasguea
  const st = Math.sin(beats * Math.PI * 4) * 8;
  ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(14, -80); ctx.lineTo(10 + st * 0.3, -50 + st); ctx.stroke();
  ctx.fillStyle = '#fff'; ell(ctx, 10 + st * 0.3, -50 + st, 6, 6); ctx.fill();
  // destello de las cuerdas en el golpe
  if (k > 0.2) { ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 1.5; const cx = 8, cy = -52; ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); ctx.stroke(); }
  ctx.restore();
}

export function drawPianist(ctx, x, y, s, beats) {
  const A0 = ctx.globalAlpha;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const sway = Math.sin(beats * Math.PI) * 0.12;
  ctx.globalAlpha = 0.45 * A0; ctx.fillStyle = '#000'; ell(ctx, 0, 2, 74, 9); ctx.fill(); ctx.globalAlpha = A0;
  ctx.save(); ctx.translate(sway * 14, -50); body(ctx, 26, 34, '#2a2438', '#f2efe6'); ctx.restore();
  ctx.save(); ctx.translate(sway * 18, -96 + Math.abs(Math.sin(beats * Math.PI)) * -2); head(ctx, 25, { fur: '#e6e0d2', snout: '#f7efe0', ear: '#9a8a70' }, { shades: true, tilt: sway, flop: sway, beats }); ctx.restore();
  // teclado con pie en X y panel con lucecitas
  ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-54, -16); ctx.lineTo(54, 0); ctx.moveTo(54, -16); ctx.lineTo(-54, 0); ctx.stroke();
  ctx.fillStyle = '#12101a'; rr(ctx, -66, -40, 132, 24, 4); ctx.fill();
  ctx.fillStyle = '#ffffff10'; ctx.fillRect(-66, -40, 132, 2);
  for (let i = 0; i < 8; i++) { ctx.fillStyle = LIGHT_COLORS[(i + (beats | 0)) % 5]; ctx.globalAlpha = A0 * (0.4 + 0.6 * ((Math.sin(beats * 4 + i) + 1) / 2)); ell(ctx, -54 + i * 5, -37, 1.4, 1.4); ctx.fill(); }
  ctx.globalAlpha = A0;
  ctx.fillStyle = '#f2efe6'; ctx.fillRect(-62, -34, 124, 12);
  ctx.fillStyle = '#12101a'; for (let i = 0; i < 12; i++) ctx.fillRect(-58 + i * 10.4, -34, 5, 7);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-66, -42, 132, 3);
  // teclas que se hunden y se iluminan
  for (const sd of [-1, 1]) {
    const ph = Math.sin(beats * Math.PI * 4 + (sd < 0 ? 0 : 1.7));
    const kx = sd * (30 + ph * 8);
    if (ph > 0.5) { ctx.fillStyle = LIGHT_COLORS[(sd + 3 + (beats * 2 | 0)) % 5] + 'aa'; ctx.fillRect(kx - 5, -34, 10, 12); }
    ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sd * 18, -66); ctx.lineTo(sd * 26, -52); ctx.lineTo(kx, -38 + (ph > 0.5 ? 2 : 0)); ctx.stroke();
    ctx.fillStyle = '#fff'; ell(ctx, kx, -38, 6, 6); ctx.fill();
  }
  // notitas que suben
  for (let i = 0; i < 3; i++) {
    const ph = ((beats * 0.5 + i / 3) % 1);
    const nx = -30 + i * 30 + Math.sin(ph * 6 + i) * 8, ny = -50 - ph * 70;
    ctx.globalAlpha = A0 * Math.sin(ph * Math.PI) * 0.9; ctx.fillStyle = LIGHT_COLORS[(i + 1) % 5]; ctx.strokeStyle = ctx.fillStyle;
    ell(ctx, nx, ny, 4.5, 3.4, -0.4); ctx.fill();
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(nx + 4, ny - 1); ctx.lineTo(nx + 4, ny - 13); ctx.lineTo(nx + 9, ny - 9); ctx.stroke();
  }
  ctx.globalAlpha = A0;
  ctx.restore();
}

// ---------------- pantalla de leds ----------------
const LED_COLS = 32, LED_ROWS = 10;
let ledCv = null;
function paintLed(sW, sH, beats, mood, tColor) {
  if (!ledCv) ledCv = document.createElement('canvas');
  const w = Math.round(sW), h = Math.round(sH);
  if (ledCv.width !== w || ledCv.height !== h) { ledCv.width = w; ledCv.height = h; }
  const x = ledCv.getContext('2d');
  x.clearRect(0, 0, w, h);
  x.fillStyle = '#0a0414'; x.fillRect(0, 0, w, h);
  const cw = (w - 16) / LED_COLS, ch = (h - 16) / LED_ROWS;
  const mode = Math.floor(beats / 8) % 4, t = tColor | 0, k = kickOf(beats, 5);
  const gain = 0.55 + mood * 0.45;
  for (let r = 0; r < LED_ROWS; r++) for (let c = 0; c < LED_COLS; c++) {
    let v, ci;
    if (mode === 0) { v = (Math.sin(c * 0.45 + beats * 1.4) + Math.sin(r * 0.8 - beats * 2.1) + Math.sin((c + r) * 0.3 + beats) + 3) / 6; ci = c + r + t; }
    else if (mode === 1) {
      const hh = (0.25 + 0.75 * Math.abs(Math.sin(c * 0.7 + beats * 2.3 + Math.sin(c * 1.9) * 2))) * LED_ROWS;
      const lvl = LED_ROWS - 1 - r;
      v = lvl < hh ? 0.95 : 0.06; ci = lvl > LED_ROWS * 0.7 ? 0 : lvl > LED_ROWS * 0.4 ? 2 : 4;
    } else if (mode === 2) {
      const d = Math.hypot((c - LED_COLS / 2 + 0.5) * 0.55, r - LED_ROWS / 2 + 0.5);
      v = (Math.sin(d * 1.6 - beats * 3) + 1) / 2; ci = Math.floor(d / 2) + t;
    } else { v = ((c + r * 2 + Math.floor(beats * 4)) % 6 < 3) ? 0.9 : 0.1; ci = Math.floor((c + r * 2) / 6) + t; }
    v = clamp(v + k * 0.25, 0, 1);
    x.fillStyle = LIGHT_COLORS[ci % LIGHT_COLORS.length];
    x.globalAlpha = (0.1 + v * 0.8) * gain;
    x.fillRect(8 + c * cw, 8 + r * ch, cw - 2.5, ch - 2.5);
  }
  x.globalAlpha = 1;
  if (mode === 2) { // patita al centro, late con el bajo
    x.save(); x.translate(w / 2, h / 2 + 4); x.scale(0.6 + k * 0.12, 0.6 + k * 0.12);
    x.fillStyle = '#fff'; x.shadowColor = '#ff3d9a'; x.shadowBlur = 18;
    const sz = h * 0.28;
    x.beginPath(); x.ellipse(0, sz * 0.35, sz * 0.5, sz * 0.4, 0, 0, TAU); x.fill();
    for (const [px, py] of [[-0.62, -0.1], [-0.22, -0.5], [0.22, -0.5], [0.62, -0.1]]) { x.beginPath(); x.ellipse(px * sz, py * sz, sz * 0.18, sz * 0.24, px * 0.4, 0, TAU); x.fill(); }
    x.restore();
  }
}

// ---------------- escenario y luces ----------------
export function drawBackdrop(ctx, W, H, sw, beats, mood, flash, tColor) {
  const sx = sw * 0.14, sy = H * 0.1, sW = sw * 0.72, sH = H * 0.34;
  const fy = H * 0.64;
  const kick = kickOf(beats, 6);
  // capa estática A: fondo, cortinas y marco de la pantalla
  ctx.drawImage(layer('bgA', W, H, (x) => {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0c0420'); g.addColorStop(0.55, '#26093f'); g.addColorStop(1, '#0a0514');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffffff08'; for (let i = 0; i < 14; i++) x.fillRect(sw * 0.1 + i * sw * 0.06, H * 0.05, 1.5, H * 0.6); // paneles del fondo
    for (let i = 0; i < 40; i++) { x.fillStyle = '#ffffff' + (8 + Math.floor(rand(i + 300) * 20)).toString(16).padStart(2, '0'); x.fillRect(rand(i) * sw, H * 0.06 + rand(i + 40) * H * 0.55, 1.5, 1.5); }
    // marco de la pantalla
    x.fillStyle = '#05020a'; rr(x, sx - 8, sy - 8, sW + 16, sH + 16, 14); x.fill();
    const mg = x.createLinearGradient(0, sy - 8, 0, sy + sH + 8);
    mg.addColorStop(0, '#5a5470'); mg.addColorStop(0.5, '#1a1428'); mg.addColorStop(1, '#3a3450');
    x.strokeStyle = mg; x.lineWidth = 3; rr(x, sx - 6, sy - 6, sW + 12, sH + 12, 12); x.stroke();
    // cortinas con pliegues
    const cg = x.createLinearGradient(0, 0, sw * 0.08, 0);
    cg.addColorStop(0, '#12051f'); cg.addColorStop(1, '#26103e');
    x.fillStyle = cg; x.fillRect(0, 0, sw * 0.08, H * 0.7);
    const cg2 = x.createLinearGradient(sw * 0.92, 0, sw, 0);
    cg2.addColorStop(0, '#26103e'); cg2.addColorStop(1, '#12051f');
    x.fillStyle = cg2; x.fillRect(sw * 0.92, 0, sw * 0.08 + (W - sw), H * 0.7);
    for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#ffffff0d' : '#00000033'; x.fillRect(i * sw * 0.0133, 0, 3, H * 0.7); x.fillRect(sw * 0.92 + i * sw * 0.0133, 0, 3, H * 0.7); }
    x.fillStyle = '#3a1450'; x.fillRect(0, 0, sw, H * 0.035); // frunce de arriba
  }), 0, 0, W, H);
  // pantalla de leds (con reflejo en el piso)
  paintLed(sW - 16, sH - 16, beats, mood, tColor);
  ctx.drawImage(ledCv, sx + 8, sy + 8);
  ctx.drawImage(layer('glare', sW, sH, (x) => {
    x.fillStyle = '#00000030'; for (let y = 0; y < sH; y += 3) x.fillRect(0, y, sW, 1);
    const gg = x.createLinearGradient(0, 0, sW, sH);
    gg.addColorStop(0, '#ffffff22'); gg.addColorStop(0.35, '#ffffff00'); gg.addColorStop(1, '#ffffff08');
    x.fillStyle = gg; rr(x, 0, 0, sW, sH, 10); x.fill();
  }), sx, sy);
  ctx.save(); // halo de la pantalla
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.12 + mood * 0.08 + kick * 0.05;
  ctx.drawImage(hazeSprite(LIGHT_COLORS[(tColor | 0) % 5]), sx - sW * 0.1, sy - sH * 0.4, sW * 1.2, sH * 1.8);
  ctx.restore();
  // haces de luz: ancho que respira, núcleo y bruma
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beamH = H * 0.85;
  for (let i = 0; i < 6; i++) {
    const lx = (i + 0.5) * (sw / 6), ly = H * 0.05 + 4;
    const col = LIGHT_COLORS[(i + (tColor | 0)) % LIGHT_COLORS.length];
    const ang = Math.sin(beats * 0.5 + i * 1.3) * 0.35 + (i - 2.5) * 0.06;
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(ang);
    const beam = ctx.createLinearGradient(0, 0, 0, beamH);
    beam.addColorStop(0, col + '99'); beam.addColorStop(0.6, col + '22'); beam.addColorStop(1, col + '00');
    ctx.globalAlpha = 0.2 + mood * 0.16 + flash * 0.16 + kick * 0.05;
    ctx.fillStyle = beam;
    const wd = sw * (0.06 + 0.012 * Math.sin(beats + i));
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(wd, beamH); ctx.lineTo(-wd, beamH); ctx.closePath(); ctx.fill();
    ctx.globalAlpha *= 1.3; // núcleo
    ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(3, 0); ctx.lineTo(wd * 0.35, beamH); ctx.lineTo(-wd * 0.35, beamH); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // bruma en suspensión que atraviesa los haces
  for (let i = 0; i < 7; i++) {
    const hx = ((rand(i + 70) * sw * 1.3 + beats * (6 + rand(i) * 8)) % (sw * 1.3)) - sw * 0.15;
    const hy = H * (0.25 + rand(i + 5) * 0.45) + Math.sin(beats * 0.4 + i) * 14;
    const sz = sw * (0.25 + rand(i + 20) * 0.25);
    ctx.globalAlpha = 0.07 + mood * 0.05;
    ctx.drawImage(hazeSprite(LIGHT_COLORS[(i + (tColor | 0)) % 5]), hx - sz / 2, hy - sz * 0.3, sz, sz * 0.6);
  }
  ctx.restore();
  // capa estática B: piso brilloso con perspectiva y estructura de luces
  ctx.drawImage(layer('bgB', W, H, (x) => {
    const fg = x.createLinearGradient(0, fy, 0, H * 0.92);
    fg.addColorStop(0, '#2c1854'); fg.addColorStop(0.5, '#1a0c38'); fg.addColorStop(1, '#0d0620');
    x.fillStyle = fg;
    x.beginPath(); x.moveTo(sw * 0.02, fy); x.lineTo(sw * 0.98, fy); x.lineTo(sw * 1.08, H * 0.92); x.lineTo(-sw * 0.08, H * 0.92); x.closePath(); x.fill();
    x.strokeStyle = '#ff3d9a40'; x.lineWidth = 1.5;
    for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(sw * 0.5 + i * sw * 0.08, fy); x.lineTo(sw * 0.5 + i * sw * 0.17, H * 0.92); x.stroke(); }
    for (let j = 0; j < 5; j++) { const yy = fy + (j / 5) ** 1.6 * (H * 0.28); x.beginPath(); x.moveTo(0, yy); x.lineTo(sw, yy); x.stroke(); }
    // brillo de laca: franja diagonal
    const lg = x.createLinearGradient(0, fy, sw, H * 0.92);
    lg.addColorStop(0.3, '#ffffff00'); lg.addColorStop(0.5, '#ffffff10'); lg.addColorStop(0.7, '#ffffff00');
    x.fillStyle = lg; x.fillRect(0, fy, sw, H * 0.28);
    // estructura de luces con reflectores
    x.fillStyle = '#2b2740'; x.fillRect(0, H * 0.045, W, 8);
    x.fillStyle = '#3d3860'; x.fillRect(0, H * 0.045, W, 2);
    x.strokeStyle = '#2b2740'; x.lineWidth = 2;
    for (let i = 0; i < 40; i++) { x.beginPath(); x.moveTo(i * 36, H * 0.045 + 8); x.lineTo(i * 36 + 18, H * 0.045 + 14); x.lineTo(i * 36 + 36, H * 0.045 + 8); x.stroke(); }
    for (let i = 0; i < 6; i++) {
      const lx = (i + 0.5) * (sw / 6), ly = H * 0.05 + 4;
      x.fillStyle = '#14101e'; rr(x, lx - 11, ly, 22, 14, 4); x.fill();
      x.fillStyle = '#2b2740'; x.fillRect(lx - 2, ly - 4, 4, 5);
    }
  }), 0, 0, W, H);
  // borde luminoso del frente del escenario
  ctx.fillStyle = '#ff3d9a'; ctx.globalAlpha = 0.5 + 0.3 * Math.abs(Math.sin(beats * Math.PI)); ctx.fillRect(sw * 0.02, fy - 2, sw * 0.96, 3); ctx.globalAlpha = 1;
  // reflejo de la pantalla y manchas de luz sobre el piso
  ctx.save();
  ctx.beginPath(); ctx.rect(0, fy, sw, H * 0.28); ctx.clip();
  ctx.globalAlpha = 0.14 + mood * 0.06;
  ctx.drawImage(ledCv, sx + 8, fy + 6, sW - 16, H * 0.2);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const lx = (i + 0.5) * (sw / 6), ly = H * 0.05 + 4;
    const ang = Math.sin(beats * 0.5 + i * 1.3) * 0.35 + (i - 2.5) * 0.06;
    const yy = fy + H * 0.1 + (i % 2) * H * 0.05, d = (yy - ly) / Math.cos(ang);
    const px = lx - Math.sin(ang) * d;
    ctx.globalAlpha = 0.32 + mood * 0.2 + flash * 0.2 + kick * 0.08;
    ctx.drawImage(hazeSprite(LIGHT_COLORS[(i + (tColor | 0)) % 5]), px - sw * 0.1, yy - H * 0.035, sw * 0.2, H * 0.07);
  }
  ctx.restore();
  // luz de las lámparas
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const lx = (i + 0.5) * (sw / 6), ly = H * 0.05 + 4;
    const col = LIGHT_COLORS[(i + (tColor | 0)) % LIGHT_COLORS.length];
    ctx.globalAlpha = 0.7 + kick * 0.3;
    ctx.drawImage(hazeSprite(col), lx - 22, ly - 14, 44, 44);
    ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.9; ell(ctx, lx, ly + 11, 6, 3); ctx.fill();
  }
  ctx.restore();
  // motas de polvo que flotan en los haces
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 36; i++) {
    const dx = (rand(i + 11) * sw + Math.sin(beats * 0.3 + i) * 18 + sw) % sw;
    const dy = H * 0.08 + ((rand(i + 99) * H * 0.62 - beats * (4 + rand(i + 7) * 7)) % (H * 0.62) + H * 0.62) % (H * 0.62);
    ctx.globalAlpha = 0.1 + 0.25 * rand(i + 3) * (0.4 + mood);
    ctx.fillRect(dx, dy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
}

// niebla baja en el piso, para dibujar delante de la banda
export function drawFog(ctx, W, H, sw, beats, mood, tColor) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const fx = ((rand(i + 140) * sw * 1.4 + beats * (4 + i * 1.5)) % (sw * 1.4)) - sw * 0.2;
    const sz = sw * (0.35 + rand(i + 31) * 0.2);
    ctx.globalAlpha = 0.1 + mood * 0.06;
    ctx.drawImage(hazeSprite(LIGHT_COLORS[(i + (tColor | 0)) % 5]), fx - sz / 2, H * 0.72 + Math.sin(beats * 0.3 + i) * 6, sz, H * 0.14);
  }
  ctx.restore();
}

// foco propio sobre el bailarín: cono desde arriba y charco en el piso
export function drawSpot(ctx, H, sw, dx, dy, beats, flash) {
  const kk = kickOf(beats, 6);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const top = H * 0.055;
  const g = ctx.createLinearGradient(0, top, 0, dy);
  g.addColorStop(0, 'rgba(255,240,200,0.3)'); g.addColorStop(1, 'rgba(255,240,200,0.04)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(dx - 8, top); ctx.lineTo(dx + 8, top); ctx.lineTo(dx + H * 0.16, dy + 6); ctx.lineTo(dx - H * 0.16, dy + 6); ctx.closePath(); ctx.fill();
  const fg = ctx.createRadialGradient(dx, dy - H * 0.2, 10, dx, dy - H * 0.2, H * 0.5);
  fg.addColorStop(0, `rgba(255,240,200,${0.2 + kk * 0.05 + flash * 0.08})`); fg.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = fg; ctx.fillRect(0, 0, sw, H);
  ctx.globalAlpha = 0.5 + kk * 0.2;
  ctx.drawImage(hazeSprite('#fff0c8'), dx - H * 0.22, dy - H * 0.04, H * 0.44, H * 0.1);
  ctx.restore();
}

// reflejo espejado sobre el piso brilloso (fn dibuja a la figura)
export function drawReflection(ctx, sw, footY, depth, alpha, fn) {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, footY, sw, depth); ctx.clip();
  ctx.translate(0, footY); ctx.scale(1, -1); ctx.translate(0, -footY);
  ctx.globalAlpha = alpha;
  fn();
  ctx.restore();
}

export function drawVignette(ctx, W, H) {
  ctx.drawImage(layer('vig', W, H, (x) => {
    const g = x.createRadialGradient(W * 0.4, H * 0.5, Math.min(W, H) * 0.35, W * 0.4, H * 0.5, Math.max(W, H) * 0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,10,0.55)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }), 0, 0, W, H);
}

// ---------------- público: siluetas con manos, celulares, ondas ----------------
export function drawAudience(ctx, W, H, beats, mood, flash = 0) {
  const kk = kickOf(beats, 5);
  for (let row = 0; row < 3; row++) {
    const sc = row === 0 ? 0.7 : row === 1 ? 0.9 : 1.25;
    const base = H * (row === 0 ? 0.885 : row === 1 ? 0.93 : 1.02);
    const gap = 64 * sc;
    const n = Math.ceil(W / gap) + 2;
    const fillC = row === 0 ? '#100820' : row === 1 ? '#07030f' : '#030108';
    for (let i = 0; i < n; i++) {
      const r = rand(i + row * 50), r2 = rand(i * 3 + row * 17 + 5);
      const x = i * gap + (row === 1 ? gap * 0.5 : row === 0 ? gap * 0.25 : 0) - 20 + r * 14;
      const sway = Math.sin(beats * Math.PI * 0.5 + i * 0.9 + row) * 5 * sc;
      // ola: un frente que recorre el público
      const wave = Math.sin(x / W * 5 - beats * 1.2 + row * 0.6) > 0.72 - mood * 0.3;
      let mode = 0; // 0 baja, 1 saluda, 2 los dos arriba, 3 celular, 4 barra luminosa
      if (wave) mode = 2;
      else if (r < 0.2 + mood * 0.5) mode = r2 < 0.2 ? 3 : r2 < 0.4 ? 4 : r2 < 0.65 ? 2 : 1;
      else if (mood > 0.3 && r2 > 0.9) mode = 3;
      const hr = (20 + r * 5) * sc;
      const bounceH = Math.abs(Math.sin(beats * Math.PI + i)) * 3 * mood;
      const hy = base - (74 + r * 14) * sc + bounceH;
      const rim = LIGHT_COLORS[(i + row) % LIGHT_COLORS.length];
      ctx.save();
      ctx.translate(x + sway, 0);
      ctx.fillStyle = fillC; ctx.strokeStyle = fillC;
      ell(ctx, 0, base - 18 * sc, 36 * sc, 46 * sc); ctx.fill();
      if (mode) {
        const wv = Math.sin(beats * Math.PI * 2 + i) * 8 * sc;
        ctx.lineWidth = 11 * sc; ctx.lineCap = 'round';
        for (const sd of [-1, 1]) {
          if (mode !== 2 && mode !== 3 && sd > 0 && r > 0.55) continue;
          if ((mode === 3 || mode === 4) && sd < 0) continue;
          const hx = sd * (mode === 2 ? 30 * sc + wv * 0.4 : 34 * sc + wv * sd), hh = mode === 2 ? hy - 34 * sc - Math.abs(wv) * 0.5 : hy - 18 * sc + (sd > 0 ? wv : -wv);
          ctx.strokeStyle = fillC;
          ctx.beginPath(); ctx.moveTo(sd * 24 * sc, base - 40 * sc); ctx.lineTo(hx, hh); ctx.stroke();
          if (mode === 3 && sd > 0) { // celular con linternita
            ctx.save(); ctx.translate(hx, hh - 4 * sc); ctx.rotate(-0.15 + Math.sin(beats + i) * 0.15);
            ctx.fillStyle = '#10101a'; rr(ctx, -4 * sc, -9 * sc, 8 * sc, 14 * sc, 2); ctx.fill();
            ctx.fillStyle = '#dff3ff'; ctx.fillRect(-3 * sc, -8 * sc, 6 * sc, 9 * sc);
            ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + mood * 0.3 + flash * 0.2;
            ctx.drawImage(coneSprite(), -34 * sc, -86 * sc, 68 * sc, 80 * sc);
            ctx.restore();
          } else if (mode === 4 && sd > 0) { // barra luminosa
            ctx.save(); ctx.translate(hx, hh); ctx.rotate(Math.sin(beats * 3 + i) * 0.5);
            ctx.shadowColor = rim; ctx.shadowBlur = 10;
            ctx.strokeStyle = rim; ctx.lineWidth = 4 * sc; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -22 * sc); ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = fillC; ctx.strokeStyle = fillC;
        }
      }
      // cabeza y orejas: caídas, paradas o redondas, algunos con gorro
      ell(ctx, 0, hy, hr, hr * 0.92); ctx.fill();
      if (r < 0.33) { ell(ctx, -hr * 0.95, hy + hr * 0.5, hr * 0.32, hr * 0.8, 0.2); ctx.fill(); ell(ctx, hr * 0.95, hy + hr * 0.5, hr * 0.32, hr * 0.8, -0.2); ctx.fill(); }
      else if (r < 0.66) { ctx.beginPath(); ctx.moveTo(-hr * 0.9, hy - hr * 0.3); ctx.lineTo(-hr * 0.5, hy - hr * 1.5); ctx.lineTo(-hr * 0.1, hy - hr * 0.7); ctx.fill(); ctx.beginPath(); ctx.moveTo(hr * 0.9, hy - hr * 0.3); ctx.lineTo(hr * 0.5, hy - hr * 1.5); ctx.lineTo(hr * 0.1, hy - hr * 0.7); ctx.fill(); }
      else { ell(ctx, -hr * 0.8, hy - hr * 0.7, hr * 0.3, hr * 0.3); ctx.fill(); ell(ctx, hr * 0.8, hy - hr * 0.7, hr * 0.3, hr * 0.3); ctx.fill(); }
      if (r2 > 0.82 && mode !== 4) { rr(ctx, -hr * 0.8, hy - hr * 1.05, hr * 1.6, hr * 0.5, hr * 0.25); ctx.fill(); ell(ctx, 0, hy - hr * 1.1, hr * 0.2, hr * 0.2); ctx.fill(); }
      // hilo de luz del escenario en el borde de arriba
      ctx.strokeStyle = rim + (row === 0 ? '30' : '55'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, hy, hr, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      if (kk > 0.4 && mode === 2 && row === 2) { ctx.strokeStyle = '#ffffff22'; ctx.beginPath(); ctx.arc(0, hy, hr + 2, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); }
      ctx.restore();
    }
  }
}
