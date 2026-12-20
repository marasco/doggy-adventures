import * as THREE from 'three';
import { canvasTexture } from '../../shared/quality.js';
import { mulberry32 } from './house.js';

// Texturas procedurales de la casa (todas se repiten sin costura salvo las que se estiran sobre una sola cara).
const css = (n) => '#' + n.toString(16).padStart(6, '0');
const shade = (hex, k) => {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, k);
  return '#' + c.getHexString();
};

// piso de tablas: filas de tablas con vetas, nudos y juntas de testa
export function plankFloor(kind) {
  const pal = kind === 'wood' ? ['#b07a4a', '#a56f40', '#bb8654', '#9c6639', '#b98250'] : ['#d6b684', '#caa874', '#e0be8a', '#c19d68', '#d2b07c'];
  const rows = kind === 'wood' ? 8 : 6;
  const rnd = mulberry32(kind === 'wood' ? 5 : 9);
  return canvasTexture(512, 512, (g, w, h) => {
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rh;
      g.fillStyle = pal[(r * 3 + ((rnd() * 5) | 0)) % pal.length];
      g.fillRect(0, y0, w, rh);
      // veta: líneas onduladas con períodos enteros para que repitan sin costura
      for (let k = 0; k < 16; k++) {
        const yy = y0 + 3 + rnd() * (rh - 6), amp = 0.5 + rnd() * 2, per = 1 + ((rnd() * 3) | 0), ph = rnd() * 6.28;
        g.strokeStyle = rnd() < 0.55 ? `rgba(60,30,10,${0.06 + rnd() * 0.14})` : `rgba(255,235,200,${0.05 + rnd() * 0.08})`;
        g.lineWidth = 0.7 + rnd() * 1.2;
        g.beginPath();
        for (let x = 0; x <= w; x += 8) { const y = yy + amp * Math.sin((x / w) * Math.PI * 2 * per + ph); x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      if (rnd() < 0.4) { // nudo
        const kx = 30 + rnd() * (w - 60), ky = y0 + rh / 2;
        for (let i = 4; i >= 1; i--) { g.strokeStyle = `rgba(70,35,10,${0.14 + (4 - i) * 0.05})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(kx, ky, i * 3.4, i * 1.6, 0, 0, 7); g.stroke(); }
      }
      // junta de testa
      const sx = (((r * 197) % w) + 40) % w;
      g.fillStyle = 'rgba(30,15,5,.55)'; g.fillRect(sx, y0, 2, rh);
      g.fillStyle = 'rgba(255,230,190,.18)'; g.fillRect(sx + 2, y0, 1, rh);
      // junta larga
      g.fillStyle = 'rgba(30,15,5,.6)'; g.fillRect(0, y0, w, 2.5);
      g.fillStyle = 'rgba(255,235,200,.16)'; g.fillRect(0, y0 + 2.5, w, 1.2);
    }
  }, { repeat: kind === 'wood' ? [6, 4.5] : [6, 4.5], anisotropy: 8 });
}

// baldosas bicolor con juntas, bisel y salpicado
export function tileFloor() {
  const rnd = mulberry32(21);
  return canvasTexture(256, 256, (g, w, h) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const base = (x + y) % 2 ? '#e8e4da' : '#7ea7b8';
      const x0 = (x * w) / 2, y0 = (y * h) / 2;
      g.fillStyle = shade(base, (rnd() - 0.5) * 0.04); g.fillRect(x0, y0, w / 2, h / 2);
      const sh = g.createLinearGradient(x0, y0, x0 + w / 2, y0 + h / 2);
      sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.08)');
      g.fillStyle = sh; g.fillRect(x0, y0, w / 2, h / 2);
      for (let i = 0; i < 80; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.12)'; g.fillRect(x0 + rnd() * w / 2, y0 + rnd() * h / 2, 1.5, 1.5); }
    }
    g.strokeStyle = '#b9b4a6'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(0, 0); g.lineTo(w, 0); g.moveTo(0, 0); g.lineTo(0, h); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(w / 2 + 3, 0); g.lineTo(w / 2 + 3, h); g.moveTo(0, h / 2 + 3); g.lineTo(w, h / 2 + 3); g.stroke();
  }, { repeat: [7.5, 5.5], anisotropy: 8 });
}

// alfombra de pelo: salpicado fino que sirve también de relieve
export function carpetFloor() {
  const rnd = mulberry32(33);
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#9a7fb5'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const l = rnd(); g.fillStyle = l < 0.5 ? `rgba(255,255,255,${rnd() * 0.12})` : `rgba(40,20,70,${rnd() * 0.12})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.5, 1 + rnd() * 2.5); }
  }, { repeat: [8, 6], anisotropy: 8 });
}

// revoque suave para paredes (la escala de UV se ajusta a cada pared)
export function plaster() {
  const rnd = mulberry32(44);
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,70,40' : '255,255,255'},${rnd() * 0.07})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
    for (let i = 0; i < 18; i++) { const x = rnd() * w, y = rnd() * h, gr = g.createRadialGradient(x, y, 0, x, y, 40 + rnd() * 30); gr.addColorStop(0, 'rgba(120,90,50,.05)'); gr.addColorStop(1, 'rgba(120,90,50,0)'); g.fillStyle = gr; g.fillRect(x - 80, y - 80, 160, 160); }
  }, { repeat: [1, 1], anisotropy: 4 });
}

// veta de madera para muebles (se multiplica por el color del mueble)
export function woodGrain() {
  const rnd = mulberry32(55);
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 70; k++) {
      const yy = rnd() * h, amp = 1 + rnd() * 5, per = 1 + ((rnd() * 3) | 0), ph = rnd() * 6.28;
      g.strokeStyle = rnd() < 0.6 ? `rgba(40,20,5,${0.05 + rnd() * 0.16})` : `rgba(255,255,255,${0.1 + rnd() * 0.15})`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 6) { const y = yy + amp * Math.sin((x / w) * Math.PI * 2 * per + ph); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
  }, { anisotropy: 8 });
}

// trama de tela como relieve (repetida muchas veces)
export function weave(rep = 40) {
  return canvasTexture(32, 32, (g, w, h) => {
    for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
      g.fillStyle = (cx + cy) % 2 ? '#b4b4b4' : '#6c6c6c'; g.fillRect(cx * 4, cy * 4, 4, 4);
      g.fillStyle = 'rgba(0,0,0,.35)'; (cx + cy) % 2 ? g.fillRect(cx * 4, cy * 4 + 1.5, 4, 1) : g.fillRect(cx * 4 + 1.5, cy * 4, 1, 4);
    }
  }, { repeat: [rep, rep], anisotropy: 4, colorSpace: THREE.NoColorSpace });
}

// funda del almohadón: motivo + trama + sombreado de relleno + costuras
export function cushionFabric(f) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.save(); g.scale(2, 2); const W = 128, H = 128;
    g.fillStyle = f.base; g.fillRect(0, 0, W, H);
    g.strokeStyle = f.ink; g.fillStyle = f.ink; g.lineWidth = 8;
    if (f.kind === 'stripes') for (let x = 8; x < W; x += 32) g.fillRect(x, 0, 14, H);
    else if (f.kind === 'dots') for (let y = 16; y < H; y += 32) for (let x = 16 + ((y / 32) % 2) * 16; x < W; x += 32) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
    else if (f.kind === 'plaid') { g.globalAlpha = 0.85; for (let x = 10; x < W; x += 42) g.fillRect(x, 0, 10, H); for (let y = 10; y < H; y += 42) g.fillRect(0, y, W, 10); g.globalAlpha = 1; }
    else if (f.kind === 'zigzag') for (let y = 14; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + (x / 16 % 2 ? 12 : -4)); g.stroke(); }
    else for (let y = 20; y < H; y += 44) for (let x = 20 + ((y / 44) % 2) * 22; x < W; x += 44) { for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.26) * 7, y + Math.sin(a * 1.26) * 7, 5, 0, 7); g.fill(); } g.fillStyle = '#ffe066'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = f.ink; }
    g.restore();
    // trama fina
    g.fillStyle = 'rgba(0,0,0,.07)';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    g.fillStyle = 'rgba(255,255,255,.05)';
    for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
    // sombreado: el centro hinchado y las puntas más oscuras
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.72);
    gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.34)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeRect(9, 9, w - 18, h - 18);
  }, { anisotropy: 4 });
}

// edredón matelaseado
export function quilt(color) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = css(color); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([5, 4]);
    for (let i = -h; i < w + h; i += 43) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
    g.setLineDash([]);
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.75); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.18)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { anisotropy: 4 });
}

// manta escocesa
export function plaid(color) {
  const c = css(color);
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = c; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.28)';
    for (let x = 12; x < w; x += 42) g.fillRect(x, 0, 12, h);
    for (let y = 12; y < h; y += 42) g.fillRect(0, y, w, 12);
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (let x = 4; x < w; x += 42) g.fillRect(x, 0, 4, h);
    for (let y = 4; y < h; y += 42) g.fillRect(0, y, w, 4);
    g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  }, { repeat: [2, 2], anisotropy: 4 });
}

export function cardboard() {
  const rnd = mulberry32(66);
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#d6a468'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,55,20' : '255,230,180'},${rnd() * 0.12})`; g.fillRect(0, rnd() * h, w, 1 + rnd() * 2); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,30,5,${rnd() * 0.1})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
    g.strokeStyle = 'rgba(70,40,10,.4)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  }, { anisotropy: 4 });
}

export function wicker() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#6e4a22'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      const x = c * 32 + (r % 2) * 16 - 16, y = r * 16;
      const gr = g.createLinearGradient(0, y, 0, y + 14); gr.addColorStop(0, '#d9ab6a'); gr.addColorStop(0.5, '#b98a4c'); gr.addColorStop(1, '#8a6232');
      g.fillStyle = gr; g.beginPath(); g.roundRect(x + 1, y + 1, 30, 14, 6); g.fill();
      g.fillStyle = 'rgba(255,235,190,.2)'; g.fillRect(x + 5, y + 3, 20, 1.5);
    }
  }, { repeat: [3, 2], anisotropy: 4 });
}

export function rugBump(base, edge, ink, kind) {
  const rnd = mulberry32(base.length * 13 + kind.length);
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = edge; g.fillRect(0, 0, 256, 256);
    g.fillStyle = base; g.fillRect(18, 18, 220, 220);
    g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(34, 34, 188, 188);
    g.fillStyle = ink;
    if (kind === 'diamonds') for (let y = 64; y < 220; y += 48) for (let x = 64; x < 220; x += 48) { g.beginPath(); g.moveTo(x, y - 16); g.lineTo(x + 16, y); g.lineTo(x, y + 16); g.lineTo(x - 16, y); g.fill(); }
    else if (kind === 'checks') for (let y = 40; y < 216; y += 44) for (let x = 40; x < 216; x += 44) if (((x + y) / 44) % 2 < 1) g.fillRect(x, y, 44, 44);
    else if (kind === 'circles') { for (let r = 20; r < 100; r += 26) { g.lineWidth = 6; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } }
    else for (let x = 50; x < 210; x += 28) g.fillRect(x, 44, 12, 168);
    // pelo del tejido
    for (let i = 0; i < 7000; i++) { g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${rnd() * 0.1})` : `rgba(0,0,0,${rnd() * 0.12})`; g.fillRect(rnd() * 256, rnd() * 256, 1.5, 2); }
    // flecos arriba y abajo
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let x = 0; x < 256; x += 6) { g.fillRect(x, 0, 2, 5); g.fillRect(x, 251, 2, 5); }
  }, { anisotropy: 8 });
}

export function skyView() {
  return canvasTexture(256, 128, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#7cc0f4'); sky.addColorStop(0.7, '#cfeaff'); sky.addColorStop(1, '#f7e8c6');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (const [x, y, r] of [[60, 34, 16], [80, 30, 20], [100, 36, 14], [190, 52, 14], [208, 48, 18]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = '#4f9a62'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 92); g.quadraticCurveTo(70, 70, 140, 96); g.quadraticCurveTo(200, 80, 256, 94); g.lineTo(w, h); g.fill();
    g.fillStyle = '#2f6f45'; for (const x of [30, 120, 220]) { g.beginPath(); g.arc(x, 90, 14, 0, 7); g.fill(); g.fillRect(x - 2, 90, 4, 18); }
  }, { anisotropy: 4 });
}

export function tvScreen() {
  return canvasTexture(256, 96, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#3a6fd0'); sky.addColorStop(1, '#9ee0ff');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(200, 26, 12, 0, 7); g.fill();
    g.fillStyle = '#4fae7a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 60); g.quadraticCurveTo(90, 36, 170, 64); g.lineTo(w, 56); g.lineTo(w, h); g.fill();
    // huesito
    g.fillStyle = '#fff'; g.fillRect(100, 66, 40, 8); for (const [x, y] of [[100, 66], [100, 74], [140, 66], [140, 74]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  }, { anisotropy: 4 });
}

export function clockFace() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#5a3a1e'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.fillStyle = '#fdf6e6'; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill();
    g.strokeStyle = '#333'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.beginPath(); g.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42); g.lineTo(64 + Math.cos(a) * 49, 64 + Math.sin(a) * 49); g.stroke(); }
    g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 26, 64 - 14); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 - 4, 64 - 38); g.stroke();
    g.fillStyle = '#d94f6b'; g.beginPath(); g.arc(64, 64, 4, 0, 7); g.fill();
  }, { anisotropy: 4 });
}

export function ballTex() {
  return canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = '#d7e23a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 5;
    g.beginPath(); g.arc(32, -8, 36, 0.2, 2.9); g.stroke(); g.beginPath(); g.arc(96, 72, 36, 3.3, 6.0); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  });
}

export function pawPad() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f0d9b5'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(120,80,40,.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(160,100,60,.5)';
    g.beginPath(); g.ellipse(64, 74, 17, 14, 0, 0, 7); g.fill();
    for (const [x, y] of [[40, 48], [56, 36], [74, 36], [90, 48]]) { g.beginPath(); g.ellipse(x, y, 7, 9, 0, 0, 7); g.fill(); }
  }, { anisotropy: 4 });
}

export function featherTex() {
  return canvasTexture(128, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#e9e3d2');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(6, 32); g.bezierCurveTo(30, 2, 90, 2, 124, 32); g.bezierCurveTo(90, 62, 30, 62, 6, 32); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { const x = 24 + i * 10; g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 14, 32 - (14 - i)); g.moveTo(x, 32); g.lineTo(x + 14, 32 + (14 - i)); g.stroke(); }
    g.strokeStyle = 'rgba(120,100,70,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 32); g.lineTo(120, 32); g.stroke();
  }, { anisotropy: 1 });
}

export function softDot(stops) {
  return canvasTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}
