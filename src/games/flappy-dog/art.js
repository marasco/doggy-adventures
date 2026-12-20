// Flappy Dog: sprites pintados una sola vez en canvas fuera de pantalla (nubes, montañas, ciudad, árboles, madera, huesos...).
// Todo se dibuja en "unidades del juego" y se guarda al doble de resolución (Q) para que se vea nítido.
const TAU = Math.PI * 2;
const Q = 2;

export function createArt() {
  let seed = 17;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * Q); c.height = Math.ceil(h * Q); const x = c.getContext('2d'); x.scale(Q, Q); return { c, x, w, h }; };
  const lin = (x, y0, y1, stops, x0 = 0, x1 = 0) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const art = {};

  // ---------- nubes con volumen ----------
  art.clouds = [0, 1, 2].map((n) => {
    const s = mk(230, 96), x = s.x, count = 8 + n * 2;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1), px = 34 + f * 162 + (rnd() - 0.5) * 8, r = 16 + Math.sin(f * Math.PI) * 24 + rnd() * 8, py = 70 - r * 0.6;
      const g = x.createRadialGradient(px - r * 0.3, py - r * 0.4, r * 0.1, px, py, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#f4f8fd'); g.addColorStop(1, '#d7e3f2');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
    }
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = lin(x, 30, 90, [[0, '#8fa6c800'], [1, '#8fa6c88a']]); x.fillRect(0, 0, 230, 96);
    return s;
  });

  // ---------- montañas (periódicas, con nieve y bruma) ----------
  const ridge = (x, w, h, base, amps, seedOff) => {
    const ks = [2, 3, 5, 8, 13, 21, 34], ph = ks.map((_, i) => (seedOff + i * 1.7) % TAU);
    const y = (px) => base - amps.reduce((a, amp, i) => a + amp * Math.sin((TAU * ks[i] * px) / w + ph[i]), 0);
    x.beginPath(); x.moveTo(0, h); for (let px = 0; px <= w; px += 6) x.lineTo(px, y(px)); x.lineTo(w, h); x.closePath();
    return y;
  };
  const mountain = (top, bottom, base, amps, off, snow) => {
    const s = mk(1400, 300), x = s.x;
    ridge(x, 1400, 300, base, amps, off);
    x.fillStyle = lin(x, 0, 300, [[0, top], [1, bottom]]); x.fill();
    x.save(); ridge(x, 1400, 300, base, amps, off); x.clip();
    if (snow) { x.fillStyle = lin(x, 0, base - 60, [[0, '#ffffffee'], [0.55, '#eef4fbcc'], [1, '#ffffff00']]); x.fillRect(0, 0, 1400, base - 18); }
    // sombras de ladera
    for (let i = 0; i < 70; i++) { x.strokeStyle = '#00000012'; x.lineWidth = 2 + rnd() * 3; x.beginPath(); const px = rnd() * 1400, py = base - 90 + rnd() * 90; x.moveTo(px, py); x.lineTo(px + 18 + rnd() * 24, py + 36 + rnd() * 30); x.stroke(); }
    x.restore();
    return s;
  };
  art.mtFar = mountain('#a5bddd', '#d4e3f3', 170, [34, 22, 14, 8, 4, 3, 1.5], 0.4, true);
  art.mtNear = mountain('#7b9fc4', '#b4cde2', 190, [20, 13, 9, 5, 3, 2, 1], 2.2, false);

  // ---------- ciudad (con ventanas que se prenden de noche) ----------
  art.lights = [[], []];
  art.skyline = [0, 1].map((depth) => {
    const w = 1800, s = mk(w, 300), x = s.x;
    const cols = depth ? [['#7a90c4', '#5b6fa6'], ['#8aa0d2', '#6a80b6'], ['#6f86bb', '#52669c']] : [['#9db3dc', '#8499c8'], ['#a8bce2', '#8ea3d0'], ['#93aad6', '#7b90c0']];
    let px = 0;
    while (px < w) {
      let bw = 48 + rnd() * 70; if (px + bw > w - 20) bw = w - px;
      const bh = (depth ? 90 : 60) + rnd() * (depth ? 150 : 120), by = 300 - bh, c = cols[Math.floor(rnd() * 3)];
      x.fillStyle = lin(x, 0, 0, [[0, c[0]], [1, c[1]]], px, px + bw); x.fillRect(px, by, bw, bh);
      x.fillStyle = '#ffffff22'; x.fillRect(px, by, 3, bh); x.fillStyle = '#00000024'; x.fillRect(px + bw - 4, by, 4, bh);
      x.fillStyle = '#00000018'; x.fillRect(px, by, bw, 5);
      for (let wy = by + 14; wy < 288; wy += 20) for (let wx = px + 9; wx < px + bw - 12; wx += 15) {
        x.fillStyle = '#2b3a6a55'; x.fillRect(wx, wy, 7, 11); x.fillStyle = '#ffffff30'; x.fillRect(wx, wy, 7, 2);
        if (rnd() < 0.42) art.lights[depth].push([wx, wy, 7, 11]);
      }
      if (rnd() < 0.5) { x.fillStyle = '#4b5686'; x.fillRect(px + bw / 2 - 1.5, by - 22, 3, 22); x.fillStyle = '#ff3355'; x.beginPath(); x.arc(px + bw / 2, by - 23, 2.4, 0, TAU); x.fill(); }
      else if (rnd() < 0.5) { x.fillStyle = '#5a4a4a'; x.fillRect(px + 8, by - 16, 16, 16); x.fillStyle = '#463838'; x.fillRect(px + 6, by - 19, 20, 4); }
      px += bw + 3 + rnd() * 8;
    }
    return s;
  });

  // ---------- árboles ----------
  const round = () => {
    const s = mk(130, 150), x = s.x;
    x.fillStyle = lin(x, 0, 0, [[0, '#5a3516'], [0.5, '#8a5a2c'], [1, '#4a2c12']], 58, 72); x.fillRect(58, 76, 14, 74);
    const blobs = [[65, 50, 34], [38, 70, 26], [92, 70, 26], [52, 36, 24], [80, 38, 24], [65, 78, 28]];
    for (const [bx, by, r] of blobs) {
      const g = x.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.1, bx, by, r);
      g.addColorStop(0, '#7fd36a'); g.addColorStop(0.55, '#3fae5c'); g.addColorStop(1, '#23783f');
      x.fillStyle = g; x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill();
    }
    for (let i = 0; i < 40; i++) { x.fillStyle = rnd() > 0.5 ? '#ffffff14' : '#00000014'; const a = rnd() * TAU, d = rnd() * 40; x.beginPath(); x.arc(65 + Math.cos(a) * d, 58 + Math.sin(a) * d * 0.8, 2 + rnd() * 3, 0, TAU); x.fill(); }
    return s;
  };
  const pine = () => {
    const s = mk(100, 160), x = s.x;
    x.fillStyle = '#5a3516'; x.fillRect(46, 120, 8, 40);
    for (let i = 0; i < 4; i++) {
      const y = 108 - i * 28, w = 44 - i * 8;
      x.fillStyle = lin(x, 0, 0, [[0, '#1f6a3a'], [0.5, '#35934f'], [1, '#175530']], 50 - w, 50 + w);
      x.beginPath(); x.moveTo(50, y - 36); x.lineTo(50 + w, y + 10); x.lineTo(50 - w, y + 10); x.closePath(); x.fill();
    }
    return s;
  };
  art.trees = [round(), pine(), round(), pine()];
  art.bush = (() => { const s = mk(90, 50), x = s.x; for (const [bx, by, r] of [[24, 32, 18], [46, 26, 22], [68, 32, 18]]) { const g = x.createRadialGradient(bx - 5, by - 7, 2, bx, by, r); g.addColorStop(0, '#6fcf68'); g.addColorStop(1, '#2d8a45'); x.fillStyle = g; x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill(); } return s; })();

  // ---------- cerca de madera ----------
  art.fence = (() => {
    const s = mk(160, 64), x = s.x;
    x.fillStyle = '#00000022'; x.fillRect(0, 56, 160, 8);
    for (let i = 0; i < 8; i++) {
      const bx = i * 20 + 2;
      x.fillStyle = lin(x, 0, 0, [[0, '#f4ead2'], [1, '#d9c9a2']], bx, bx + 16);
      x.beginPath(); x.moveTo(bx, 62); x.lineTo(bx, 14); x.lineTo(bx + 8, 4); x.lineTo(bx + 16, 14); x.lineTo(bx + 16, 62); x.closePath(); x.fill();
      x.fillStyle = '#00000012'; x.fillRect(bx + 12, 14, 4, 48);
    }
    x.fillStyle = '#c8b78c'; x.fillRect(0, 22, 160, 6); x.fillRect(0, 44, 160, 6);
    x.fillStyle = '#00000020'; x.fillRect(0, 28, 160, 2); x.fillRect(0, 50, 160, 2);
    return s;
  })();

  // ---------- suelo y pasto ----------
  art.ground = (() => {
    const s = mk(256, 170), x = s.x;
    x.fillStyle = lin(x, 0, 170, [[0, '#b9824a'], [0.35, '#a06a38'], [1, '#6e4524']]); x.fillRect(0, 0, 256, 170);
    for (let i = 0; i < 70; i++) { const px = rnd() * 256, py = 26 + rnd() * 140, r = 2 + rnd() * 6; x.fillStyle = '#00000022'; x.beginPath(); x.ellipse(px + 1, py + 2, r, r * 0.7, 0, 0, TAU); x.fill(); x.fillStyle = lin(x, py - r, py + r, [[0, '#d9b98a'], [1, '#8f6a42']]); x.beginPath(); x.ellipse(px, py, r, r * 0.7, 0, 0, TAU); x.fill(); }
    for (let i = 0; i < 26; i++) { x.strokeStyle = '#4a2c1488'; x.lineWidth = 1.2; x.beginPath(); const px = rnd() * 256, py = 30 + rnd() * 130; x.moveTo(px, py); x.quadraticCurveTo(px + 10, py + 6, px + 22 + rnd() * 14, py + 3); x.stroke(); }
    x.fillStyle = '#00000018'; x.fillRect(0, 96, 256, 3);
    x.fillStyle = lin(x, 0, 30, [[0, '#6ad45c'], [0.6, '#3fae4a'], [1, '#2a7a36']]); x.fillRect(0, 0, 256, 24);
    x.fillStyle = '#00000030'; x.fillRect(0, 24, 256, 3);
    return s;
  })();
  art.blades = (n, h, light) => {
    const s = mk(300, h + 6), x = s.x;
    for (let i = 0; i < n; i++) {
      const px = (i / n) * 300 + rnd() * 6, bh = h * (0.45 + rnd() * 0.55), lean = (rnd() - 0.5) * 12;
      x.fillStyle = lin(x, h + 6, h + 6 - bh, [[0, '#2a7a36'], [1, light ? '#8be07a' : '#58c452']]);
      x.beginPath(); x.moveTo(px - 2.4, h + 6); x.quadraticCurveTo(px + lean * 0.3, h + 6 - bh * 0.6, px + lean, h + 6 - bh); x.quadraticCurveTo(px + lean * 0.3 + 1, h + 6 - bh * 0.6, px + 2.4, h + 6); x.fill();
    }
    for (let i = 0; i < 6; i++) { const px = rnd() * 300, py = h - rnd() * 8; x.fillStyle = ['#fff', '#ffd23f', '#ff7aa8'][i % 3]; x.beginPath(); x.arc(px, py, 2.2, 0, TAU); x.fill(); }
    return s;
  };
  art.grassBack = art.blades(110, 18, true);
  art.grassFront = art.blades(70, 30, false);

  // ---------- pilar de madera ----------
  art.wood = (() => {
    const w = 86, h = 512, s = mk(w, h), x = s.x;
    x.fillStyle = lin(x, 0, 0, [[0, '#7c4a1e'], [0.14, '#b87a38'], [0.34, '#e6b266'], [0.5, '#d99f52'], [0.78, '#b4752f'], [1, '#6f4119']], 0, w); x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const px = rnd() * w; x.strokeStyle = rnd() > 0.5 ? '#5a331244' : '#ffe2a822'; x.lineWidth = 0.6 + rnd() * 1.4; x.beginPath(); x.moveTo(px, 0); for (let py = 0; py <= h; py += 64) x.lineTo(px + Math.sin(py * 0.05 + i) * 2.2, py); x.stroke(); }
    for (let i = 0; i < 7; i++) { const kx = 10 + rnd() * (w - 20), ky = 30 + rnd() * (h - 60); x.fillStyle = '#5a331255'; x.beginPath(); x.ellipse(kx, ky, 6, 10, 0, 0, TAU); x.fill(); x.strokeStyle = '#5a331299'; x.lineWidth = 1.2; x.beginPath(); x.ellipse(kx, ky, 3.2, 6, 0, 0, TAU); x.stroke(); }
    for (let py = 128; py < h; py += 128) { x.fillStyle = '#3a220e55'; x.fillRect(0, py - 1, w, 2); x.fillStyle = '#ffe2a82a'; x.fillRect(0, py + 1, w, 1.5); }
    // bandas de metal con remaches
    for (const by of [40, 296]) {
      x.fillStyle = lin(x, by, by + 14, [[0, '#8a909c'], [0.4, '#d5dae4'], [1, '#585e6a']]); x.fillRect(0, by, w, 14);
      x.fillStyle = '#2b2f38'; x.fillRect(0, by + 14, w, 1.5);
      for (const rx of [8, 29, 50, 70]) { x.fillStyle = '#3c4048'; x.beginPath(); x.arc(rx, by + 7, 2.5, 0, TAU); x.fill(); x.fillStyle = '#ffffff99'; x.beginPath(); x.arc(rx - 0.7, by + 6.2, 0.9, 0, TAU); x.fill(); }
    }
    x.fillStyle = '#00000030'; x.fillRect(w - 5, 0, 5, h); x.fillStyle = '#ffffff22'; x.fillRect(0, 0, 3, h);
    return s;
  })();

  // ---------- tapa de hueso y hueso suelto ----------
  const boneShape = (x, w, h, r) => {
    x.fillStyle = lin(x, 0, h, [[0, '#fffdf6'], [0.5, '#f3e6c6'], [1, '#d3c196']]);
    x.strokeStyle = '#b9a676'; x.lineWidth = 2;
    x.beginPath(); x.roundRect(r * 0.9, 1, w - r * 1.8, h - 2, 6); x.fill(); x.stroke();
    for (const [bx, by] of [[r, r - 1], [r, h - r + 1], [w - r, r - 1], [w - r, h - r + 1]]) { x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill(); x.stroke(); }
    x.fillStyle = lin(x, 0, h, [[0, '#fffdf6'], [1, '#e9dbb8']]); x.fillRect(r, 2, w - r * 2, h - 4);
    x.fillStyle = '#ffffffaa'; x.fillRect(r + 2, 4, w - r * 2 - 4, 3);
  };
  art.cap = (() => { const s = mk(104, 34), x = s.x; x.save(); x.beginPath(); x.rect(0, 0, 104, 34); x.clip();
    x.fillStyle = lin(x, 0, 34, [[0, '#fffdf6'], [0.5, '#f3e6c6'], [1, '#d3c196']]); x.strokeStyle = '#b9a676'; x.lineWidth = 2.5;
    x.beginPath(); x.roundRect(5, 1.5, 94, 22, 7); x.fill(); x.stroke();
    for (const bx of [13, 91]) { x.beginPath(); x.arc(bx, 24, 9, 0, TAU); x.fill(); x.stroke(); }
    x.fillStyle = lin(x, 0, 30, [[0, '#fffdf6'], [1, '#ead9b2']]); x.fillRect(10, 3, 84, 20);
    x.fillStyle = '#ffffffb0'; x.fillRect(12, 5, 80, 3);
    x.strokeStyle = '#b9a67655'; x.lineWidth = 1; x.beginPath(); x.moveTo(40, 8); x.lineTo(46, 14); x.lineTo(43, 20); x.stroke();
    x.restore(); return s; })();
  art.bone = (() => { const s = mk(58, 30), x = s.x; boneShape(x, 58, 30, 8); return s; })();

  // ---------- globo aerostático ----------
  art.balloon = (() => {
    const s = mk(96, 150), x = s.x;
    const cols = ['#ff4d6d', '#ffd23f', '#4dd0ff', '#ff4d6d', '#ffd23f'];
    x.save(); x.beginPath(); x.moveTo(48, 4); x.bezierCurveTo(-14, 6, 0, 84, 36, 108); x.lineTo(60, 108); x.bezierCurveTo(96, 84, 110, 6, 48, 4); x.closePath(); x.clip();
    cols.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * 20 - 2, 0, 20, 110); });
    x.fillStyle = lin(x, 0, 0, [[0, '#ffffff55'], [0.35, '#ffffff00'], [0.7, '#00000010'], [1, '#00000055']], 0, 96); x.fillRect(0, 0, 96, 110);
    x.restore();
    x.strokeStyle = '#5a4630'; x.lineWidth = 1.5; for (const [a, b] of [[38, 108], [58, 108]]) { x.beginPath(); x.moveTo(a, 108); x.lineTo(a < 48 ? 40 : 56, 132); x.stroke(); }
    x.fillStyle = '#8a5a2c'; x.fillRect(38, 130, 20, 14); x.fillStyle = '#5a3a1a'; x.fillRect(38, 130, 20, 3);
    return s;
  })();

  // ---------- estrellas y pájaros ----------
  art.stars = Array.from({ length: 140 }, () => ({ x: rnd(), y: rnd() * 0.75, r: 0.6 + rnd() * 1.4, p: rnd() * 6.3 }));
  art.rnd = rnd;
  return art;
}
