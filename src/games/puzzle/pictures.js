import { mulberry32 } from './puzzle.js';

// Dibujos para los rompecabezas, hechos con canvas 2D (sin archivos). Cada vez sale uno distinto:
// hay 8 escenas distintas y cada una cambia colores y detalles según la semilla.
export const PICTURE_NAMES = ['Playa', 'Ciudad de noche', 'Montañas', 'Granja', 'Fondo del mar', 'Espacio', 'Jardín de doggy', 'Globos aerostáticos'];

const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360}, ${s}%, ${l}%, ${a})`;

function vgrad(g, w, h, stops) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
}
function circle(g, x, y, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function cloud(g, x, y, s, color = 'rgba(255,255,255,.92)') {
  g.fillStyle = color;
  for (const [dx, dy, r] of [[0, 0, 1], [0.9, -0.3, 1.3], [1.9, 0, 1.1], [1.0, 0.35, 1.2], [0.2, 0.3, 0.8], [1.7, 0.35, 0.9]]) {
    g.beginPath();
    g.arc(x + dx * s, y + dy * s, r * s * 0.55, 0, Math.PI * 2);
    g.fill();
  }
}
function pine(g, x, y, s, color) {
  g.fillStyle = '#5b3a1e';
  g.fillRect(x - s * 0.06, y - s * 0.1, s * 0.12, s * 0.25);
  g.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = s * (0.5 - i * 0.12);
    const top = y - s * (0.35 + i * 0.3);
    g.beginPath();
    g.moveTo(x, top - s * 0.3);
    g.lineTo(x + w, top + s * 0.25);
    g.lineTo(x - w, top + s * 0.25);
    g.closePath();
    g.fill();
  }
}
function star(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}
function dachshund(g, x, y, s, fur = '#9a4f22') {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.strokeStyle = fur; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(8, 18); g.quadraticCurveTo(-6, 10, -8, -6); g.stroke();
  g.fillStyle = '#6e3410';
  for (const lx of [16, 30, 56, 70]) { g.beginPath(); g.roundRect(lx, 30, 9, 16, 4); g.fill(); }
  g.fillStyle = fur;
  g.beginPath(); g.roundRect(10, 8, 72, 28, 14); g.fill();
  g.fillStyle = '#ff0068'; g.fillRect(70, 7, 6, 24);
  circle(g, 88, 14, 13, fur);
  g.beginPath(); g.roundRect(94, 14, 24, 12, 6); g.fill();
  circle(g, 116, 17, 4, '#111');
  circle(g, 91, 9, 2.6, '#111');
  g.fillStyle = '#5c2c12';
  g.beginPath(); g.ellipse(82, 26, 6, 13, 0.2, 0, Math.PI * 2); g.fill();
  g.restore();
}

const SCENES = [
  // 0 playa
  (g, w, h, r) => {
    const hue = 195 + r() * 20;
    vgrad(g, w, h * 0.55, [[0, hsl(hue, 80, 62)], [1, hsl(hue - 10, 85, 85)]]);
    circle(g, w * (0.2 + r() * 0.6), h * 0.16, 52, '#fff3b0');
    circle(g, w * 0.5, h * 0.16, 0, '#fff3b0');
    cloud(g, w * (0.1 + r() * 0.2), h * 0.2, 46);
    cloud(g, w * (0.6 + r() * 0.2), h * 0.12, 38);
    vgrad(g, w, h, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']]);
    g.fillStyle = hsl(hue + 5, 75, 48); g.fillRect(0, h * 0.5, w, h * 0.2);
    g.fillStyle = hsl(hue + 5, 70, 60);
    for (let i = 0; i < 6; i++) g.fillRect(0, h * 0.5 + i * h * 0.03, w, 3);
    g.fillStyle = '#f3d9a0'; g.beginPath(); g.moveTo(0, h * 0.66); g.quadraticCurveTo(w * 0.5, h * 0.6, w, h * 0.68); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    // sombrilla
    const ux = w * (0.25 + r() * 0.4), uy = h * 0.72;
    g.fillStyle = '#6b4a2b'; g.fillRect(ux - 3, uy - 110, 6, 150);
    const col = [hsl(0, 85, 55), hsl(40, 90, 55), hsl(320, 70, 55)][Math.floor(r() * 3)];
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#fff' : col; g.beginPath(); g.moveTo(ux, uy - 150); g.arc(ux, uy - 105, 96, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6); g.closePath(); g.fill(); }
    // palmera y pelota
    const px = w * (0.78 + r() * 0.1);
    g.strokeStyle = '#7a5230'; g.lineWidth = 14; g.beginPath(); g.moveTo(px, h * 0.82); g.quadraticCurveTo(px - 30, h * 0.6, px + 10, h * 0.42); g.stroke();
    g.fillStyle = '#2f9e3a';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(px + 10 + Math.cos(i) * 40, h * 0.42 + Math.sin(i) * 14, 56, 12, i * 0.55 - 1, 0, Math.PI * 2); g.fill(); }
    circle(g, w * 0.5, h * 0.9, 24, '#fff'); g.fillStyle = '#e63946'; g.beginPath(); g.moveTo(w * 0.5, h * 0.9); g.arc(w * 0.5, h * 0.9, 24, 0, Math.PI / 2); g.fill();
    dachshund(g, w * 0.46, h * 0.76, 0.75);
  },
  // 1 ciudad de noche
  (g, w, h, r) => {
    const hue = 240 + r() * 50;
    vgrad(g, w, h, [[0, hsl(hue, 60, 10)], [0.6, hsl(hue + 30, 55, 28)], [1, hsl(hue + 60, 70, 45)]]);
    for (let i = 0; i < 70; i++) circle(g, r() * w, r() * h * 0.55, 0.8 + r() * 1.8, 'rgba(255,255,255,.8)');
    circle(g, w * (0.15 + r() * 0.7), h * 0.17, 46, '#fff5cf');
    circle(g, w * 0.5 + 18, h * 0.17 - 8, 0, '#000');
    let x = -20;
    while (x < w) {
      const bw = 70 + r() * 90, bh = h * (0.25 + r() * 0.42);
      g.fillStyle = hsl(hue + 10, 40, 8 + r() * 10);
      g.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 14; wy < h - 20; wy += 24) for (let wx = x + 10; wx < x + bw - 14; wx += 20) {
        g.fillStyle = r() < 0.55 ? hsl(45 + r() * 15, 95, 62) : hsl(hue, 30, 22);
        g.fillRect(wx, wy, 10, 13);
      }
      x += bw + 4;
    }
    g.fillStyle = hsl(hue, 30, 12); g.fillRect(0, h * 0.93, w, h * 0.07);
  },
  // 2 montañas y lago
  (g, w, h, r) => {
    const hue = 205 + r() * 25;
    vgrad(g, w, h * 0.7, [[0, hsl(hue, 70, 55)], [1, hsl(hue, 70, 85)]]);
    circle(g, w * (0.15 + r() * 0.7), h * 0.17, 40, '#fffbe0');
    cloud(g, w * r() * 0.5, h * 0.22, 40);
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = hsl(hue + 20 + layer * 6, 28 - layer * 4, 62 - layer * 17);
      g.beginPath(); g.moveTo(0, h * 0.7);
      let x = 0;
      while (x < w + 80) { const px = x + 70 + r() * 90; g.lineTo(px, h * (0.28 + layer * 0.1 + r() * 0.12)); x = px + 60 + r() * 60; g.lineTo(x, h * (0.55 + layer * 0.05)); }
      g.lineTo(w, h * 0.7); g.closePath(); g.fill();
    }
    vgrad(g, w, h, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']]);
    const lake = g.createLinearGradient(0, h * 0.68, 0, h);
    lake.addColorStop(0, hsl(hue, 60, 55)); lake.addColorStop(1, hsl(hue + 10, 70, 30));
    g.fillStyle = lake; g.fillRect(0, h * 0.68, w, h * 0.32);
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 14; i++) g.fillRect(r() * w, h * (0.72 + r() * 0.25), 40 + r() * 60, 3);
    for (let i = 0; i < 9; i++) pine(g, r() * w, h * (0.67 + r() * 0.05), 70 + r() * 50, hsl(140, 45, 22 + r() * 12));
  },
  // 3 granja
  (g, w, h, r) => {
    vgrad(g, w, h * 0.6, [[0, hsl(200, 75, 62)], [1, hsl(200, 80, 88)]]);
    circle(g, w * 0.82, h * 0.15, 44, '#fff0a0');
    cloud(g, w * 0.1, h * 0.14, 42); cloud(g, w * 0.5, h * 0.22, 34);
    const g1 = 95 + r() * 30;
    g.fillStyle = hsl(g1, 55, 45); g.beginPath(); g.moveTo(0, h * 0.55); g.quadraticCurveTo(w * 0.3, h * 0.42, w * 0.6, h * 0.55); g.quadraticCurveTo(w * 0.85, h * 0.62, w, h * 0.5); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = hsl(g1 + 10, 55, 38); g.beginPath(); g.moveTo(0, h * 0.72); g.quadraticCurveTo(w * 0.5, h * 0.6, w, h * 0.76); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    // granero
    const bx = w * (0.15 + r() * 0.2), by = h * 0.5;
    g.fillStyle = hsl(5, 70, 40); g.fillRect(bx, by, 190, 130);
    g.beginPath(); g.moveTo(bx - 14, by); g.lineTo(bx + 95, by - 70); g.lineTo(bx + 204, by); g.closePath(); g.fillStyle = hsl(5, 60, 28); g.fill();
    g.fillStyle = '#fff'; g.fillRect(bx + 62, by + 40, 66, 90); g.strokeStyle = hsl(5, 70, 40); g.lineWidth = 6; g.strokeRect(bx + 62, by + 40, 66, 90);
    g.beginPath(); g.moveTo(bx + 62, by + 40); g.lineTo(bx + 128, by + 130); g.moveTo(bx + 128, by + 40); g.lineTo(bx + 62, by + 130); g.stroke();
    // cerca, flores, ovejas
    g.fillStyle = '#f4ead2'; for (let x = 20; x < w; x += 54) { g.fillRect(x, h * 0.78, 10, 50); } g.fillRect(0, h * 0.8, w, 8); g.fillRect(0, h * 0.86, w, 8);
    for (let i = 0; i < 26; i++) { const fx = r() * w, fy = h * (0.88 + r() * 0.1); circle(g, fx, fy, 6, hsl(r() * 360, 85, 62)); circle(g, fx, fy, 2.4, '#ffe066'); }
    for (const sx of [w * 0.6, w * 0.78]) { circle(g, sx, h * 0.68, 26, '#fff'); circle(g, sx + 22, h * 0.68 - 4, 12, '#2b2b2b'); circle(g, sx - 12, h * 0.68 - 14, 16, '#fff'); g.fillStyle = '#2b2b2b'; g.fillRect(sx - 10, h * 0.68 + 18, 5, 16); g.fillRect(sx + 8, h * 0.68 + 18, 5, 16); }
  },
  // 4 fondo del mar
  (g, w, h, r) => {
    const hue = 190 + r() * 25;
    vgrad(g, w, h, [[0, hsl(hue, 80, 62)], [0.5, hsl(hue + 10, 85, 40)], [1, hsl(hue + 25, 85, 18)]]);
    g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w * (0.1 + i * 0.17), 0); g.lineTo(w * (0.1 + i * 0.17) + 60, 0); g.lineTo(w * (0.1 + i * 0.17) - 90, h); g.lineTo(w * (0.1 + i * 0.17) - 150, h); g.fill(); }
    g.fillStyle = '#e9d393'; g.beginPath(); g.moveTo(0, h * 0.86); g.quadraticCurveTo(w * 0.5, h * 0.78, w, h * 0.88); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    for (let i = 0; i < 7; i++) { const cx = r() * w, cy = h * (0.84 + r() * 0.1), col = hsl(r() < 0.5 ? 330 : 15 + r() * 30, 80, 60); g.strokeStyle = col; g.lineWidth = 9; g.lineCap = 'round'; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + k * 30, cy - 50, cx + k * 44, cy - 90 - r() * 30); g.stroke(); } }
    for (let i = 0; i < 4; i++) { const ax = r() * w; g.strokeStyle = hsl(130, 60, 35); g.lineWidth = 10; g.beginPath(); g.moveTo(ax, h * 0.9); for (let k = 1; k <= 6; k++) g.lineTo(ax + Math.sin(k * 1.3 + i) * 16, h * 0.9 - k * 34); g.stroke(); }
    const fish = (x, y, s, c, dir) => { g.save(); g.translate(x, y); g.scale(dir * s, s); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 38, 20, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(-34, 0); g.lineTo(-62, -20); g.lineTo(-62, 20); g.closePath(); g.fill(); circle(g, 20, -4, 4.5, '#fff'); circle(g, 21, -4, 2, '#111'); g.restore(); };
    for (let i = 0; i < 7; i++) fish(r() * w, h * (0.15 + r() * 0.6), 0.7 + r() * 0.9, hsl(r() * 360, 85, 58), r() < 0.5 ? 1 : -1);
    for (let i = 0; i < 28; i++) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(r() * w, r() * h * 0.8, 3 + r() * 9, 0, Math.PI * 2); g.stroke(); }
  },
  // 5 espacio
  (g, w, h, r) => {
    const hue = 250 + r() * 60;
    vgrad(g, w, h, [[0, hsl(hue, 70, 8)], [1, hsl(hue + 40, 65, 20)]]);
    for (let i = 0; i < 160; i++) circle(g, r() * w, r() * h, 0.6 + r() * 1.8, `rgba(255,255,255,${0.4 + r() * 0.6})`);
    const neb = g.createRadialGradient(w * 0.7, h * 0.3, 10, w * 0.7, h * 0.3, 300);
    neb.addColorStop(0, hsl(hue + 80, 90, 60, 0.35)); neb.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = neb; g.fillRect(0, 0, w, h);
    // planeta con anillo
    const pcx = w * (0.25 + r() * 0.2), pcy = h * (0.35 + r() * 0.2), pr = 96;
    const pg = g.createRadialGradient(pcx - 30, pcy - 30, 10, pcx, pcy, pr); const ph = r() * 360;
    pg.addColorStop(0, hsl(ph, 80, 70)); pg.addColorStop(1, hsl(ph + 20, 75, 35)); circle(g, pcx, pcy, pr, pg);
    g.strokeStyle = hsl(ph + 150, 60, 75, 0.8); g.lineWidth = 14; g.beginPath(); g.ellipse(pcx, pcy, pr * 1.7, pr * 0.4, -0.3, 0, Math.PI * 2); g.stroke();
    circle(g, w * 0.82, h * 0.78, 52, '#c9ccd8'); circle(g, w * 0.8, h * 0.76, 12, '#9aa0b4'); circle(g, w * 0.85, h * 0.82, 9, '#9aa0b4');
    // cohete
    g.save(); g.translate(w * 0.58, h * 0.6); g.rotate(0.6);
    g.fillStyle = '#f2f2f2'; g.beginPath(); g.ellipse(0, 0, 34, 90, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e63946'; g.beginPath(); g.moveTo(-30, -52); g.quadraticCurveTo(0, -130, 30, -52); g.fill();
    circle(g, 0, -8, 15, '#7fd0ff'); g.fillStyle = '#e63946'; g.beginPath(); g.moveTo(-32, 40); g.lineTo(-60, 86); g.lineTo(-26, 70); g.fill(); g.beginPath(); g.moveTo(32, 40); g.lineTo(60, 86); g.lineTo(26, 70); g.fill();
    g.fillStyle = '#ffb703'; g.beginPath(); g.moveTo(-18, 88); g.quadraticCurveTo(0, 170, 18, 88); g.fill(); g.restore();
    star(g, w * 0.9, h * 0.15, 20, '#ffe066'); star(g, w * 0.08, h * 0.8, 14, '#ffe066');
  },
  // 6 jardín de doggy
  (g, w, h, r) => {
    vgrad(g, w, h * 0.6, [[0, hsl(205, 80, 65)], [1, hsl(205, 85, 90)]]);
    cloud(g, w * 0.15, h * 0.15, 44); cloud(g, w * 0.62, h * 0.1, 36);
    circle(g, w * 0.88, h * 0.14, 40, '#fff1a0');
    g.fillStyle = hsl(100 + r() * 30, 55, 48); g.fillRect(0, h * 0.55, w, h * 0.45);
    g.fillStyle = hsl(100, 50, 40); for (let i = 0; i < 80; i++) { const x = r() * w, y = h * (0.58 + r() * 0.4); g.fillRect(x, y, 3, 12); }
    // casita
    const hx = w * 0.62, hy = h * 0.3;
    g.fillStyle = hsl(30 + r() * 20, 70, 78); g.fillRect(hx, hy + 60, 220, 150);
    g.fillStyle = hsl(10, 60, 42); g.beginPath(); g.moveTo(hx - 20, hy + 62); g.lineTo(hx + 110, hy - 20); g.lineTo(hx + 240, hy + 62); g.fill();
    g.fillStyle = '#7fd0ff'; g.fillRect(hx + 24, hy + 100, 48, 48); g.fillRect(hx + 150, hy + 100, 48, 48);
    g.fillStyle = '#7a4a22'; g.fillRect(hx + 86, hy + 130, 48, 80);
    // árbol y flores
    g.fillStyle = '#6b4a2b'; g.fillRect(w * 0.1, h * 0.38, 26, 120); circle(g, w * 0.1 + 13, h * 0.33, 74, hsl(125, 50, 38)); circle(g, w * 0.1 - 30, h * 0.4, 48, hsl(125, 50, 42)); circle(g, w * 0.1 + 55, h * 0.4, 50, hsl(125, 50, 34));
    for (let i = 0; i < 20; i++) { const fx = r() * w, fy = h * (0.72 + r() * 0.25); g.strokeStyle = '#2f9e3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy + 24); g.stroke(); for (let k = 0; k < 5; k++) circle(g, fx + Math.cos(k * 1.26) * 8, fy + Math.sin(k * 1.26) * 8, 6, hsl(r() * 360, 85, 62)); circle(g, fx, fy, 4.5, '#ffe066'); }
    // doggy con un hueso
    dachshund(g, w * 0.28, h * 0.66, 1.25);
    g.fillStyle = '#fff1d6'; g.beginPath(); g.roundRect(w * 0.14, h * 0.82, 70, 14, 7); g.fill(); circle(g, w * 0.14, h * 0.82 + 3, 11, '#fff1d6'); circle(g, w * 0.14, h * 0.82 + 12, 11, '#fff1d6'); circle(g, w * 0.14 + 70, h * 0.82 + 3, 11, '#fff1d6'); circle(g, w * 0.14 + 70, h * 0.82 + 12, 11, '#fff1d6');
  },
  // 7 globos aerostáticos
  (g, w, h, r) => {
    const hue = 15 + r() * 330;
    vgrad(g, w, h, [[0, hsl(hue, 80, 70)], [0.55, hsl(hue + 30, 85, 78)], [1, hsl(hue + 60, 75, 88)]]);
    circle(g, w * (0.2 + r() * 0.6), h * 0.78, 70, hsl(hue + 20, 95, 82, 0.9));
    cloud(g, w * 0.05, h * 0.78, 60, 'rgba(255,255,255,.85)'); cloud(g, w * 0.55, h * 0.85, 70, 'rgba(255,255,255,.85)'); cloud(g, w * 0.3, h * 0.12, 34, 'rgba(255,255,255,.8)');
    const balloon = (x, y, s, c1, c2) => {
      g.save(); g.translate(x, y); g.scale(s, s);
      const grd = g.createRadialGradient(-22, -50, 10, 0, 0, 90); grd.addColorStop(0, c1); grd.addColorStop(1, c2);
      g.fillStyle = grd; g.beginPath(); g.moveTo(0, 90); g.bezierCurveTo(-110, 20, -80, -100, 0, -100); g.bezierCurveTo(80, -100, 110, 20, 0, 90); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -100); g.quadraticCurveTo(-46, -10, 0, 90); g.moveTo(0, -100); g.quadraticCurveTo(46, -10, 0, 90); g.stroke();
      g.strokeStyle = '#5b3a1e'; g.lineWidth = 3; g.beginPath(); g.moveTo(-22, 82); g.lineTo(-16, 112); g.moveTo(22, 82); g.lineTo(16, 112); g.stroke();
      g.fillStyle = '#8a5a2b'; g.fillRect(-20, 112, 40, 26); g.restore();
    };
    balloon(w * 0.3, h * 0.4, 1.35, hsl(0, 90, 65), hsl(340, 80, 42));
    balloon(w * 0.68, h * 0.3, 0.9, hsl(48, 95, 62), hsl(28, 90, 48));
    balloon(w * 0.82, h * 0.62, 0.65, hsl(200, 85, 62), hsl(220, 80, 42));
    balloon(w * 0.1, h * 0.2, 0.5, hsl(120, 60, 55), hsl(150, 70, 35));
    for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); const bx = r() * w, by = r() * h * 0.9; g.moveTo(bx, by); g.quadraticCurveTo(bx + 10, by - 6, bx + 20, by); g.quadraticCurveTo(bx + 30, by - 6, bx + 40, by); g.stroke(); }
  },
];

// Dibuja el dibujo número `index` en un canvas nuevo de w x h y lo devuelve.
export function drawPicture(index, seed = 1, w = 960, h = 720) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  SCENES[index % SCENES.length](g, w, h, mulberry32(seed));
  return canvas;
}
