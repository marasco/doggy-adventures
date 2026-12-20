// Lluvia de hamburguesas: sprites pintados una sola vez en canvas fuera de pantalla (hamburguesas, bomba, mantel a cuadros, árboles...).
// Todo en "unidades del juego"; se guarda al triple de resolución (Q) para que se vea nítido al escalar.
const TAU = Math.PI * 2;
const Q = 3;

export function createArt() {
  let seed = 41;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * Q); c.height = Math.ceil(h * Q); const x = c.getContext('2d'); x.scale(Q, Q); return { c, x, w, h }; };
  const lin = (x, y0, y1, stops) => { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const art = { rnd };

  // ---------- hamburguesa (96 x 84); gold = versión dorada ----------
  const burger = (gold) => {
    const s = mk(96, 84), x = s.x;
    const bunTop = gold ? ['#fff0a0', '#ffd24a', '#c88a12'] : ['#f2b560', '#d98a2b', '#a85a16'];
    const bunBot = gold ? ['#ffe27a', '#d9a21f'] : ['#e8a64e', '#b8721f'];
    // pan de abajo
    x.fillStyle = lin(x, 62, 80, [[0, bunBot[0]], [1, bunBot[1]]]); x.beginPath(); x.roundRect(8, 62, 80, 17, [3, 3, 11, 11]); x.fill();
    x.fillStyle = '#0000001c'; x.beginPath(); x.roundRect(8, 73, 80, 6, [0, 0, 11, 11]); x.fill();
    // carne con textura y marcas de parrilla
    x.fillStyle = lin(x, 50, 66, [[0, '#6a3a22'], [0.5, '#4a2414'], [1, '#2e160b']]); x.beginPath(); x.roundRect(5, 50, 86, 15, 7); x.fill();
    x.fillStyle = '#7a4a2e'; for (let i = 0; i < 34; i++) { x.beginPath(); x.ellipse(10 + rnd() * 76, 52 + rnd() * 10, 1.6 + rnd() * 1.4, 1 + rnd(), rnd() * 3, 0, TAU); x.fill(); }
    x.strokeStyle = '#1a0a04aa'; x.lineWidth = 2; x.lineCap = 'round'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(18 + i * 15, 52); x.lineTo(26 + i * 15, 62); x.stroke(); }
    x.fillStyle = '#ffffff22'; x.beginPath(); x.ellipse(48, 53, 38, 2, 0, 0, TAU); x.fill();
    // cebolla
    x.strokeStyle = '#f0e2f0'; x.lineWidth = 2; x.beginPath(); x.ellipse(30, 49, 11, 3, 0, 0, TAU); x.stroke(); x.beginPath(); x.ellipse(66, 49, 10, 3, 0, 0, TAU); x.stroke();
    // queso derretido, con puntas colgando
    x.fillStyle = lin(x, 40, 56, [[0, '#ffd43a'], [1, '#f0a81a']]);
    x.beginPath(); x.moveTo(5, 44); x.lineTo(91, 44); x.lineTo(91, 51); x.lineTo(80, 51); x.lineTo(76, 60); x.lineTo(71, 51); x.lineTo(30, 51); x.lineTo(26, 57); x.lineTo(21, 51); x.lineTo(5, 51); x.closePath(); x.fill();
    x.fillStyle = '#fff3a055'; x.fillRect(8, 44, 80, 2);
    // tomate
    x.fillStyle = lin(x, 36, 48, [[0, '#ff5a4a'], [1, '#c4241a']]); x.beginPath(); x.roundRect(8, 37, 80, 9, 4); x.fill();
    x.fillStyle = '#ffb4a8aa'; for (const px of [20, 40, 60, 78]) { x.beginPath(); x.ellipse(px, 41.5, 3.4, 1.4, 0, 0, TAU); x.fill(); }
    // lechuga ondulada
    x.fillStyle = lin(x, 28, 42, [[0, '#8fe05a'], [1, '#3a9a2a']]); x.beginPath(); x.moveTo(2, 38);
    for (let i = 0; i < 12; i++) x.quadraticCurveTo(2 + i * 7.6 + 3.8, i % 2 ? 46 : 30, 2 + (i + 1) * 7.6, 38);
    x.lineTo(94, 33); x.lineTo(2, 33); x.closePath(); x.fill();
    x.strokeStyle = '#d9ff9a88'; x.lineWidth = 1; x.beginPath(); for (let i = 0; i < 7; i++) { x.moveTo(8 + i * 13, 36); x.quadraticCurveTo(10 + i * 13, 40, 13 + i * 13, 38); } x.stroke();
    // pan de arriba con brillo y semillas de sésamo
    x.fillStyle = lin(x, 2, 36, [[0, bunTop[0]], [0.35, bunTop[1]], [1, bunTop[2]]]);
    x.beginPath(); x.moveTo(5, 34); x.bezierCurveTo(4, 8, 28, 1, 48, 1); x.bezierCurveTo(70, 1, 92, 8, 91, 34); x.quadraticCurveTo(48, 40, 5, 34); x.closePath(); x.fill();
    const hl = x.createRadialGradient(34, 10, 1, 34, 12, 24); hl.addColorStop(0, '#ffffff99'); hl.addColorStop(1, '#ffffff00'); x.fillStyle = hl; x.fillRect(5, 1, 60, 34);
    x.fillStyle = '#00000022'; x.beginPath(); x.moveTo(5, 34); x.quadraticCurveTo(48, 40, 91, 34); x.lineTo(91, 27); x.quadraticCurveTo(48, 33, 5, 27); x.closePath(); x.fill();
    for (let i = 0; i < 22; i++) {
      const a = rnd() * 3.14, r = 8 + rnd() * 31, px = 48 + Math.cos(a + 3.14) * r * 1.15, py = 29 - Math.sin(a) * r * 0.78;
      if (py > 31 || py < 5) continue;
      x.save(); x.translate(px, py); x.rotate(rnd() * 3);
      x.fillStyle = '#7a4a1666'; x.beginPath(); x.ellipse(0.4, 0.8, 2.3, 1.2, 0, 0, TAU); x.fill();
      x.fillStyle = gold ? '#fffbe0' : '#fff2cf'; x.beginPath(); x.ellipse(0, 0, 2.3, 1.2, 0, 0, TAU); x.fill(); x.restore();
    }
    return s;
  };
  art.burger = burger(false); art.gold = burger(true);

  // ---------- bomba (76 x 96): esfera metálica, cuello, mecha y calavera ----------
  {
    const s = mk(76, 96), x = s.x;
    const rg = x.createRadialGradient(28, 44, 2, 38, 58, 36); rg.addColorStop(0, '#6a6e7c'); rg.addColorStop(0.35, '#2c2f3a'); rg.addColorStop(1, '#07080c');
    x.fillStyle = rg; x.beginPath(); x.arc(38, 58, 34, 0, TAU); x.fill();
    x.strokeStyle = '#ffffff14'; x.lineWidth = 1.2; for (const r of [26, 30]) { x.beginPath(); x.arc(38, 58, r, 2.6, 4.4); x.stroke(); }
    x.fillStyle = lin(x, 18, 34, [[0, '#a9aeb8'], [0.5, '#6a6f7c'], [1, '#3a3d48']]); x.beginPath(); x.roundRect(26, 20, 24, 16, 3); x.fill();
    x.fillStyle = '#ffffff55'; x.fillRect(28, 21, 3, 14);
    x.fillStyle = '#2a2d36'; x.beginPath(); x.roundRect(24, 31, 28, 6, 2); x.fill();
    x.strokeStyle = '#c9a56a'; x.lineWidth = 3.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(38, 20); x.bezierCurveTo(38, 10, 50, 12, 52, 5); x.stroke();
    x.strokeStyle = '#7a5a2a'; x.lineWidth = 1; x.setLineDash([2, 2.4]); x.beginPath(); x.moveTo(38, 20); x.bezierCurveTo(38, 10, 50, 12, 52, 5); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#f0ece0'; x.beginPath(); x.arc(38, 57, 12, 3.3, 6.1); x.lineTo(46, 70); x.lineTo(30, 70); x.closePath(); x.fill();
    x.fillStyle = '#16131c'; x.beginPath(); x.ellipse(33, 57, 3.6, 4.2, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(43, 57, 3.6, 4.2, 0, 0, TAU); x.fill();
    x.beginPath(); x.moveTo(38, 61); x.lineTo(35.6, 65); x.lineTo(40.4, 65); x.closePath(); x.fill();
    x.strokeStyle = '#16131c'; x.lineWidth = 1; for (const px of [33.5, 38, 42.5]) { x.beginPath(); x.moveTo(px, 67); x.lineTo(px, 70); x.stroke(); }
    const sp = x.createRadialGradient(24, 42, 0, 24, 42, 11); sp.addColorStop(0, '#ffffffcc'); sp.addColorStop(1, '#ffffff00'); x.fillStyle = sp; x.fillRect(10, 28, 30, 30);
    art.bomb = s; art.fuseTip = { x: 52, y: 5 };
  }

  // ---------- mantel a cuadros (32 x 32, repetible) ----------
  {
    const s = mk(32, 32), x = s.x;
    x.fillStyle = '#fbf6ee'; x.fillRect(0, 0, 32, 32);
    x.fillStyle = '#e04646cc'; x.fillRect(0, 0, 16, 32); x.fillStyle = '#e0464655'; x.fillRect(16, 0, 16, 32);
    x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#e04646cc'; x.fillRect(0, 0, 32, 16); x.fillStyle = '#e0464655'; x.fillRect(0, 16, 32, 16); x.restore();
    x.strokeStyle = '#ffffff30'; x.lineWidth = 0.6; for (let i = 0; i < 32; i += 2) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 32); x.stroke(); }
    art.gingham = s;
  }

  // ---------- árboles frondosos y pino ----------
  art.trees = [0, 1, 2].map((n) => {
    const s = mk(130, 170), x = s.x;
    x.fillStyle = lin(x, 100, 170, [[0, '#7a4a24'], [1, '#4a2a12']]); x.beginPath(); x.moveTo(58, 170); x.lineTo(62, 96); x.lineTo(70, 96); x.lineTo(74, 170); x.closePath(); x.fill();
    if (n === 2) {
      for (let i = 0; i < 5; i++) { const y0 = 16 + i * 26, w = 26 + i * 10; x.fillStyle = lin(x, y0, y0 + 40, [[0, '#2f8a4a'], [1, '#14562c']]); x.beginPath(); x.moveTo(66, y0 - 12); x.lineTo(66 + w, y0 + 36); x.lineTo(66 - w, y0 + 36); x.closePath(); x.fill(); }
    } else {
      const cols = n ? ['#a8e060', '#5fb83a', '#2c7a24'] : ['#9ad45a', '#4aa83a', '#25702a'];
      for (let i = 0; i < 14; i++) {
        const px = 66 + (rnd() - 0.5) * 80, py = 56 + (rnd() - 0.5) * 60, r = 20 + rnd() * 16;
        const g = x.createRadialGradient(px - r * 0.3, py - r * 0.4, 2, px, py, r); g.addColorStop(0, cols[0]); g.addColorStop(0.55, cols[1]); g.addColorStop(1, cols[2]);
        x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
      }
      if (n === 1) { x.fillStyle = '#ff5a4a'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(40 + rnd() * 52, 34 + rnd() * 52, 3, 0, TAU); x.fill(); } }
    }
    return s;
  });

  // ---------- pasto de adelante (briznas) ----------
  art.blades = (() => {
    const s = mk(300, 34), x = s.x;
    for (let i = 0; i < 160; i++) {
      const px = rnd() * 300, h = 10 + rnd() * 20, lean = (rnd() - 0.5) * 8;
      x.strokeStyle = ['#2f8a2a', '#3fae36', '#5fcf4a', '#256f22'][i % 4]; x.lineWidth = 1.5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(px, 34); x.quadraticCurveTo(px + lean * 0.4, 34 - h * 0.6, px + lean, 34 - h); x.stroke();
    }
    return s;
  })();

  art.stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd() * 0.8, r: 0.8 + rnd() * 1.6, p: rnd() * 6 }));
  return art;
}
