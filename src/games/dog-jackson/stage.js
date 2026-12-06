// Dibujo del escenario de Dog Jackson en un canvas 2D: luces, piso, banda de perros, el bailarín y el público a oscuras.
const TAU = Math.PI * 2;
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const ell = (ctx, x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export const LIGHT_COLORS = ['#ff3d9a', '#3dd9ff', '#ffd23f', '#9b6bff', '#7dff6a'];

// ---------------- cabezas de perro (de frente) ----------------
function head(ctx, r, c, { shades = true, hat = false, tilt = 0, mouth = 0 } = {}) {
  ctx.save();
  ctx.rotate(tilt);
  // orejas largas colgando
  ctx.fillStyle = c.ear;
  ell(ctx, -r * 1.02, r * 0.3, r * 0.34, r * 0.82, 0.18); ctx.fill();
  ell(ctx, r * 1.02, r * 0.3, r * 0.34, r * 0.82, -0.18); ctx.fill();
  // cabeza y hocico
  ctx.fillStyle = c.fur;
  ell(ctx, 0, 0, r, r * 0.92); ctx.fill();
  ctx.fillStyle = c.snout;
  ell(ctx, 0, r * 0.38, r * 0.52, r * 0.42); ctx.fill();
  ctx.fillStyle = '#16121c';
  ell(ctx, 0, r * 0.2, r * 0.2, r * 0.13); ctx.fill();
  ctx.strokeStyle = '#2a1a14'; ctx.lineWidth = r * 0.06; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, r * 0.32); ctx.lineTo(0, r * (0.46 + mouth * 0.1)); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, r * 0.46, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (mouth > 0.4) { ctx.fillStyle = '#7a1c2a'; ell(ctx, 0, r * 0.58, r * 0.14, r * 0.1 * mouth); ctx.fill(); }
  if (shades) {
    ctx.fillStyle = '#0a0a10';
    rr(ctx, -r * 0.82, -r * 0.34, r * 0.74, r * 0.4, r * 0.14); ctx.fill();
    rr(ctx, r * 0.08, -r * 0.34, r * 0.74, r * 0.4, r * 0.14); ctx.fill();
    ctx.fillRect(-r * 0.1, -r * 0.24, r * 0.2, r * 0.06);
    ctx.fillStyle = '#ffffff55';
    ctx.fillRect(-r * 0.7, -r * 0.28, r * 0.28, r * 0.07); ctx.fillRect(r * 0.2, -r * 0.28, r * 0.28, r * 0.07);
  } else {
    ctx.fillStyle = '#fff'; ell(ctx, -r * 0.38, -r * 0.1, r * 0.17, r * 0.2); ctx.fill(); ell(ctx, r * 0.38, -r * 0.1, r * 0.17, r * 0.2); ctx.fill();
    ctx.fillStyle = '#111'; ell(ctx, -r * 0.36, -r * 0.08, r * 0.09, r * 0.13); ctx.fill(); ell(ctx, r * 0.4, -r * 0.08, r * 0.09, r * 0.13); ctx.fill();
  }
  if (hat) {
    ctx.save();
    ctx.translate(0, -r * 0.78);
    ctx.rotate(-0.12);
    ctx.fillStyle = '#0c0a12';
    ell(ctx, 0, r * 0.2, r * 1.45, r * 0.3); ctx.fill();
    rr(ctx, -r * 0.72, -r * 0.72, r * 1.44, r * 0.95, r * 0.34); ctx.fill();
    ctx.fillStyle = '#f2efe6'; ctx.fillRect(-r * 0.72, -r * 0.06, r * 1.44, r * 0.2);
    ctx.fillStyle = '#ffffff22'; ctx.fillRect(-r * 0.55, -r * 0.62, r * 0.18, r * 0.5);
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

export function drawDancer(ctx, x, y, s, P, beats) {
  const bounce = Math.abs(Math.sin(beats * Math.PI)) * 5;
  ctx.save();
  ctx.translate(x, y - P.jump * 1 - (P.jump ? 0 : bounce * (1 - P.crouch)));
  ctx.scale(s, s);
  // sombra / brillo sobre el piso
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#000'; ell(ctx, 0, P.jump + bounce, 44 - P.jump * 0.4, 8); ctx.fill(); ctx.restore();
  const hipY = -58 + P.crouch * 20;
  const spread = 10 + P.step * 15;
  // piernas, medias blancas y mocasines
  for (const sd of [-1, 1]) {
    const hx = sd * 9, fx = sd * spread;
    ctx.strokeStyle = '#17141f'; ctx.lineWidth = 15; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hipY); ctx.lineTo(fx, -12 - (P.jump ? 8 : 0)); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(fx - sd * 0.5, -22 - (P.jump ? 8 : 0)); ctx.lineTo(fx, -12 - (P.jump ? 8 : 0)); ctx.stroke();
    ctx.fillStyle = '#0a0a10'; ell(ctx, fx + sd * 5, -6 - (P.jump ? 8 : 0), 14, 7); ctx.fill();
  }
  // torso con campera brillante
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(P.lean);
  const jacket = ctx.createLinearGradient(-26, -90, 26, 0);
  jacket.addColorStop(0, '#3a2c66'); jacket.addColorStop(0.5, '#6a4cc4'); jacket.addColorStop(1, '#2a2050');
  ctx.fillStyle = jacket;
  ell(ctx, 0, -38, 25, 44); ctx.fill();
  ctx.fillStyle = '#f5f1e8'; ctx.beginPath(); ctx.moveTo(-8, -76); ctx.lineTo(0, -52); ctx.lineTo(8, -76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-14, -26, 28, 5);
  for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? '#fff9' : '#ffd23fbb'; ell(ctx, -16 + rand(i) * 32, -70 + rand(i + 9) * 60, 1.6, 1.6); ctx.fill(); }
  // brazos con guante blanco
  for (const sd of [-1, 1]) {
    const a = sd < 0 ? P.armL : P.armR;
    const sx = sd * 22, sy = -72;
    const ex = sx + sd * Math.sin(a) * 50, ey = sy + Math.cos(a) * 50;
    ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = '#fff'; ell(ctx, ex, ey, 9, 9); ctx.fill();
    ctx.fillStyle = '#ffffff88'; ell(ctx, ex - 2, ey - 3, 3, 3); ctx.fill();
  }
  // cabeza con sombrero y anteojos
  ctx.translate(0, -100);
  head(ctx, 26, { fur: '#b3622c', snout: '#e0a566', ear: '#6a3315' }, { shades: true, hat: true, tilt: P.tilt, mouth: P.mouth });
  ctx.restore();
  ctx.restore();
}

// ---------------- banda ----------------
function body(ctx, rx, ry, color) { ctx.fillStyle = color; ell(ctx, 0, 0, rx, ry); ctx.fill(); }

export function drawDrummer(ctx, x, y, s, beats, hit) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const p = beats * 2; // corcheas
  // perro detrás
  ctx.save(); ctx.translate(0, -48); body(ctx, 24, 32, '#2a2438'); ctx.restore();
  ctx.save(); ctx.translate(0, -92 + Math.sin(beats * Math.PI * 2) * 2); head(ctx, 24, { fur: '#c9a36a', snout: '#efd9b0', ear: '#7a5a2a' }, { shades: true, tilt: Math.sin(beats * Math.PI) * 0.12 }); ctx.restore();
  // brazos con palillos
  for (const sd of [-1, 1]) {
    const sw = Math.sin(p * Math.PI + (sd < 0 ? 0 : Math.PI));
    const ex = sd * (30 + sw * 14), ey = -44 + (sw > 0 ? -18 : 6);
    ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sd * 18, -70); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + sd * 12, ey - 14 - sw * 6); ctx.stroke();
  }
  // batería
  ctx.fillStyle = '#c2c8d6'; ctx.fillRect(-62, -86, 2, 60); ctx.fillRect(60, -92, 2, 66);
  ctx.fillStyle = '#ffd23f'; ell(ctx, -61, -88, 28, 5); ctx.fill(); ell(ctx, 61, -94, 30, 5); ctx.fill();
  ctx.fillStyle = hit ? '#fff' : '#ffffffaa'; ell(ctx, -61, -89, 20, 2); ctx.fill();
  ctx.fillStyle = '#e8365d'; ell(ctx, -26, -28, 20, 9); ctx.fill(); ell(ctx, 26, -28, 20, 9); ctx.fill();
  ctx.fillStyle = '#ffd5dd'; ell(ctx, -26, -30, 17, 6); ctx.fill(); ell(ctx, 26, -30, 17, 6); ctx.fill();
  const kick = 1 + (hit ? 0.06 : 0);
  ctx.fillStyle = '#e8365d'; ell(ctx, 0, -2, 32 * kick, 32 * kick); ctx.fill();
  ctx.fillStyle = '#16121c'; ell(ctx, 0, -2, 25 * kick, 25 * kick); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.font = '700 14px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DJ', 0, 3);
  ctx.restore();
}

export function drawGuitarist(ctx, x, y, s, beats) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const bob = Math.sin(beats * Math.PI * 2) * 3;
  ctx.fillStyle = '#17141f'; for (const sd of [-1, 1]) { ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#17141f'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(sd * 9, -36); ctx.lineTo(sd * 16, -4); ctx.stroke(); ctx.restore(); }
  ctx.save(); ctx.translate(0, -62 + bob * 0.4); body(ctx, 23, 36, '#2a2438'); ctx.restore();
  ctx.save(); ctx.translate(0, -112 + bob); head(ctx, 24, { fur: '#2a2a32', snout: '#6a5a4a', ear: '#14141a' }, { shades: true, tilt: Math.sin(beats * Math.PI) * 0.18 }); ctx.restore();
  // guitarra
  ctx.save(); ctx.translate(0, -52); ctx.rotate(-0.5);
  ctx.fillStyle = '#e8365d'; ell(ctx, 0, 6, 26, 17); ctx.fill(); ell(ctx, 18, 2, 14, 11); ctx.fill();
  ctx.fillStyle = '#ffffff55'; ell(ctx, -6, 0, 10, 4); ctx.fill();
  ctx.fillStyle = '#4a3320'; ctx.fillRect(28, -2, 58, 7);
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(84, -5, 14, 13);
  ctx.restore();
  // brazo que rasguea
  const st = Math.sin(beats * Math.PI * 4) * 8;
  ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(14, -80); ctx.lineTo(10 + st * 0.3, -50 + st); ctx.stroke();
  ctx.fillStyle = '#fff'; ell(ctx, 10 + st * 0.3, -50 + st, 6, 6); ctx.fill();
  ctx.restore();
}

export function drawPianist(ctx, x, y, s, beats) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const sway = Math.sin(beats * Math.PI) * 0.12;
  ctx.save(); ctx.translate(0, -50); body(ctx, 26, 34, '#2a2438'); ctx.restore();
  ctx.save(); ctx.translate(0, -96); head(ctx, 25, { fur: '#e6e0d2', snout: '#f7efe0', ear: '#9a8a70' }, { shades: true, tilt: sway }); ctx.restore();
  // teclado
  ctx.fillStyle = '#12101a'; rr(ctx, -66, -36, 132, 20, 4); ctx.fill();
  ctx.fillStyle = '#f2efe6'; ctx.fillRect(-62, -34, 124, 12);
  ctx.fillStyle = '#12101a'; for (let i = 0; i < 12; i++) ctx.fillRect(-58 + i * 10.4, -34, 5, 7);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-66, -38, 132, 3);
  // patas sobre las teclas
  for (const sd of [-1, 1]) {
    const k = Math.sin(beats * Math.PI * 4 + (sd < 0 ? 0 : 1.7)) * 8;
    ctx.strokeStyle = '#4d3a96'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sd * 18, -66); ctx.lineTo(sd * (30 + k), -38); ctx.stroke();
    ctx.fillStyle = '#fff'; ell(ctx, sd * (30 + k), -38, 6, 6); ctx.fill();
  }
  // pie del teclado
  ctx.fillStyle = '#2a2438'; ctx.fillRect(-60, -16, 4, 16); ctx.fillRect(56, -16, 4, 16);
  ctx.restore();
}

// ---------------- escenario y luces ----------------
export function drawBackdrop(ctx, W, H, sw, beats, mood, flash, tColor) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0c0420'); g.addColorStop(0.55, '#26093f'); g.addColorStop(1, '#0a0514');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // pantalla de leds al fondo
  const sx = sw * 0.14, sy = H * 0.1, sW = sw * 0.72, sH = H * 0.34;
  ctx.fillStyle = '#0a0414'; rr(ctx, sx, sy, sW, sH, 10); ctx.fill();
  const cols = 28, rows = 8;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const v = (Math.sin(c * 0.45 + beats * 1.4) + Math.sin(r * 0.8 - beats * 2.1) + 2) / 4;
    ctx.fillStyle = LIGHT_COLORS[(c + r + (tColor | 0)) % LIGHT_COLORS.length];
    ctx.globalAlpha = 0.12 + v * 0.38 * (0.5 + mood * 0.5);
    ctx.fillRect(sx + 8 + c * ((sW - 16) / cols), sy + 8 + r * ((sH - 16) / rows), (sW - 16) / cols - 3, (sH - 16) / rows - 3);
  }
  ctx.globalAlpha = 1;
  // cortinas
  ctx.fillStyle = '#1a0830'; ctx.fillRect(0, 0, sw * 0.08, H * 0.7); ctx.fillRect(sw * 0.92, 0, sw * 0.08 + (W - sw), H * 0.7);
  ctx.fillStyle = '#ffffff0d'; for (let i = 0; i < 4; i++) { ctx.fillRect(i * sw * 0.02, 0, 3, H * 0.7); ctx.fillRect(sw * 0.92 + i * sw * 0.02, 0, 3, H * 0.7); }
  // estructura de luces y haces
  ctx.fillStyle = '#2b2740'; ctx.fillRect(0, H * 0.045, W, 8);
  for (let i = 0; i < 6; i++) {
    const lx = (i + 0.5) * (sw / 6), ly = H * 0.05 + 4;
    const col = LIGHT_COLORS[(i + (tColor | 0)) % LIGHT_COLORS.length];
    const ang = Math.sin(beats * 0.5 + i * 1.3) * 0.35 + (i - 2.5) * 0.06;
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(ang);
    const beam = ctx.createLinearGradient(0, 0, 0, H * 0.85);
    beam.addColorStop(0, col + 'aa'); beam.addColorStop(1, col + '00');
    ctx.globalAlpha = 0.28 + mood * 0.22 + flash * 0.2;
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(sw * 0.07, H * 0.85); ctx.lineTo(-sw * 0.07, H * 0.85); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = col; ell(ctx, lx, ly + 4, 9, 6); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // piso del escenario, brilloso, con líneas en perspectiva
  const fy = H * 0.64;
  const fg = ctx.createLinearGradient(0, fy, 0, H * 0.9);
  fg.addColorStop(0, '#2a1650'); fg.addColorStop(1, '#0d0620');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(sw * 0.02, fy); ctx.lineTo(sw * 0.98, fy); ctx.lineTo(sw * 1.08, H * 0.92); ctx.lineTo(-sw * 0.08, H * 0.92); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ff3d9a55'; ctx.lineWidth = 1.5;
  for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(sw * 0.5 + i * sw * 0.08, fy); ctx.lineTo(sw * 0.5 + i * sw * 0.17, H * 0.92); ctx.stroke(); }
  for (let j = 0; j < 5; j++) { const yy = fy + (j / 5) ** 1.6 * (H * 0.28); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(sw, yy); ctx.stroke(); }
  ctx.fillStyle = '#ff3d9a'; ctx.globalAlpha = 0.5 + 0.3 * Math.abs(Math.sin(beats * Math.PI)); ctx.fillRect(sw * 0.02, fy - 2, sw * 0.96, 3); ctx.globalAlpha = 1;
}

// ---------------- público: siluetas oscuras ----------------
export function drawAudience(ctx, W, H, beats, mood) {
  for (let row = 0; row < 2; row++) {
    const sc = row ? 1.25 : 0.9;
    const base = H * (row ? 1.02 : 0.93);
    const gap = 64 * sc;
    const n = Math.ceil(W / gap) + 2;
    for (let i = 0; i < n; i++) {
      const r = rand(i + row * 50);
      const x = i * gap + (row ? gap * 0.5 : 0) - 20 + r * 14;
      const sway = Math.sin(beats * Math.PI * 0.5 + i * 0.9 + row) * 5 * sc;
      const up = (r < 0.35 + mood * 0.5);
      const hr = (20 + r * 5) * sc;
      const hy = base - (74 + r * 14) * sc + Math.abs(Math.sin(beats * Math.PI + i)) * 3 * mood;
      ctx.save();
      ctx.translate(x + sway, 0);
      ctx.fillStyle = row ? '#030108' : '#07030f';
      // hombros / cuerpo
      ell(ctx, 0, base - 18 * sc, 36 * sc, 46 * sc); ctx.fill();
      // patas arriba (saludando)
      if (up) {
        const wave = Math.sin(beats * Math.PI * 2 + i) * 8 * sc;
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 11 * sc; ctx.lineCap = 'round';
        for (const sd of [-1, 1]) {
          if (sd > 0 && r > 0.55) continue;
          ctx.beginPath(); ctx.moveTo(sd * 24 * sc, base - 40 * sc); ctx.lineTo(sd * (34 * sc + wave * sd), hy - 18 * sc + (sd > 0 ? wave : -wave)); ctx.stroke();
        }
        if (mood > 0.45 && r > 0.6) { ctx.fillStyle = LIGHT_COLORS[i % LIGHT_COLORS.length]; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(beats * 6 + i); ell(ctx, 34 * sc + wave, hy - 22 * sc, 3.5 * sc, 3.5 * sc); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = row ? '#030108' : '#07030f'; }
      }
      // cabeza y orejas (perros)
      ell(ctx, 0, hy, hr, hr * 0.92); ctx.fill();
      if (r < 0.5) { ell(ctx, -hr * 0.95, hy + hr * 0.5, hr * 0.32, hr * 0.8, 0.2); ctx.fill(); ell(ctx, hr * 0.95, hy + hr * 0.5, hr * 0.32, hr * 0.8, -0.2); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(-hr * 0.9, hy - hr * 0.3); ctx.lineTo(-hr * 0.5, hy - hr * 1.5); ctx.lineTo(-hr * 0.1, hy - hr * 0.7); ctx.fill(); ctx.beginPath(); ctx.moveTo(hr * 0.9, hy - hr * 0.3); ctx.lineTo(hr * 0.5, hy - hr * 1.5); ctx.lineTo(hr * 0.1, hy - hr * 0.7); ctx.fill(); }
      // un hilo de luz del escenario en el borde de arriba
      ctx.strokeStyle = '#7a4cc455'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, hy, hr, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.restore();
    }
  }
}
