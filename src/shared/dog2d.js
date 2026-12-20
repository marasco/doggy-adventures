// Apariencia 2D del perro para los juegos de canvas: lee el perro y el disfraz que están puestos en la tienda
// (ids de src/shared/costumes.js) y da colores de pelaje + accesorios dibujados con trazos.
import { store } from './store.js';

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const A = hex(a), B = hex(b); return toHex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k); };
// k > 0 aclara, k < 0 oscurece
export const shade = (c, k) => (k >= 0 ? mix(c, '#ffffff', k) : mix(c, '#000000', -k));

// pelaje por perro: base, panza/hocico, y el color de las manchas (negro y marrón)
const FURS = {
  cafe: { base: '#b3622c', belly: '#d9a06a', ear: '#6a3315' },
  bicolor: { base: '#3b302b', belly: '#b8702f', ear: '#1e1713' },
  crema: { base: '#cfa43e', belly: '#f0dca0', ear: '#a77c28' },
  gris: { base: '#8f959c', belly: '#d6dbe2', ear: '#5e646b' },
};
// los disfraces que cambian el pelaje
const SKINS = {
  unicornio: { base: '#f8eef5', belly: '#ffffff', ear: '#f2aad2' },
  gato: { base: '#e8872e', belly: '#ffe0b8', ear: '#a85a1c' },
  conejo: { base: '#f7f5f5', belly: '#ffffff', ear: '#e7c3cd' },
  tiburon: { base: '#6f8fa8', belly: '#eef5f8', ear: '#4a6579' },
  rata: { base: '#8d8d96', belly: '#c9c9d0', ear: '#f0a6b8' },
  pescado: { base: '#ff8a3d', belly: '#ffd9a0', ear: '#d9531a' },
  alien: { base: '#4aa8ff', belly: '#a8dcff', ear: '#2468b8' },
};

export function dogLook(costume = store.equipped(), dogId = store.dog()) {
  const f = SKINS[costume] || FURS[dogId] || FURS.cafe;
  const base = f.base;
  return {
    costume, dogId, base, belly: f.belly, ear: f.ear,
    tan: dogId === 'bicolor' && !SKINS[costume] ? '#b8702f' : null,
    nose: costume === 'rata' || costume === 'gato' ? '#e46a86' : '#14101a',
    tail: costume === 'rata' ? '#f0a6b8' : null,
    c: (k) => shade(base, k), // el pelaje más claro (k>0) u oscuro (k<0)
  };
}

// Accesorios sobre la cabeza. Se dibuja con y hacia ABAJO, mirando a la derecha; (hx,hy) es el centro de la cabeza y s su radio.
export function drawHeadGear(ctx, look, hx, hy, s, t = 0) {
  const k = s / 13;
  ctx.save(); ctx.translate(hx, hy); ctx.scale(k, k);
  const tri = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
  switch (look.costume) {
    case 'unicornio': {
      for (let i = 0; i < 5; i++) { ctx.fillStyle = ['#ff2f86', '#ff6fb8', '#b25cff', '#5c6dff', '#24a8ff'][i]; ctx.beginPath(); ctx.arc(-10 - i * 2.2, -6 + i * 3.4 + Math.sin(t * 6 + i) * 1.2, 4.6, 0, 6.3); ctx.fill(); }
      tri([4, -11, 13, -11, 11, -30], '#ffd24a');
      ctx.strokeStyle = '#c9961a'; ctx.lineWidth = 1.2; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(5 + i * 1.7, -12 - i * 4.4); ctx.lineTo(12 - i * 0.2, -12 - i * 4.4 + 2); ctx.stroke(); }
      break;
    }
    case 'gato':
      tri([-6, -9, -2, -23, 5, -11], look.base); tri([-4, -11, -2, -19, 2, -12], '#ff9fb5');
      tri([6, -11, 13, -22, 15, -7], look.base); tri([8, -11, 13, -18, 13, -9], '#ff9fb5');
      ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 1; for (const dy of [-1, 2, 5]) { ctx.beginPath(); ctx.moveTo(14, dy + 4); ctx.lineTo(30, dy + 4 + (dy - 2) * 1.6); ctx.stroke(); }
      break;
    case 'conejo': {
      for (const [x, a] of [[-2, -0.35 + Math.sin(t * 5) * 0.05], [7, -0.12]]) {
        ctx.save(); ctx.translate(x, -9); ctx.rotate(a);
        ctx.fillStyle = look.base; ctx.beginPath(); ctx.ellipse(0, -14, 4.6, 15, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#ffb0c4'; ctx.beginPath(); ctx.ellipse(0, -14, 2.3, 11, 0, 0, 6.3); ctx.fill(); ctx.restore();
      }
      break;
    }
    case 'tiburon':
      tri([-8, -9, 2, -29, 9, -10], '#5a7790'); tri([-3, -10, 2, -22, 5, -10], '#7f9fb6');
      break;
    case 'rata':
      for (const x of [-3, 9]) { ctx.fillStyle = look.base; ctx.beginPath(); ctx.arc(x, -13, 7, 0, 6.3); ctx.fill(); ctx.fillStyle = '#f0a6b8'; ctx.beginPath(); ctx.arc(x, -13, 4.2, 0, 6.3); ctx.fill(); }
      break;
    case 'pescado':
      tri([-9, -8, -4, -22, 0, -12], '#d9531a'); tri([-2, -11, 4, -25, 9, -10], '#ff7a2e'); tri([7, -10, 13, -20, 14, -8], '#d9531a');
      break;
    case 'alien':
      for (const [x, dx] of [[-1, -6], [9, 6]]) {
        ctx.strokeStyle = '#2468b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, -11); ctx.quadraticCurveTo(x + dx * 0.3, -20, x + dx, -26); ctx.stroke();
        ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.arc(x + dx, -26, 3.4, 0, 6.3); ctx.fill();
      }
      break;
    default:
  }
  ctx.restore();
}

// Pancho: pan de hot dog alrededor del cuerpo. `over` false = lo de atrás, true = mostaza y ketchup por arriba.
export function drawBodyGear(ctx, look, cx, cy, rx, ry, over) {
  if (look.costume !== 'pancho') return;
  ctx.save(); ctx.translate(cx, cy);
  if (!over) { ctx.fillStyle = '#e8b45a'; ctx.beginPath(); ctx.ellipse(0, ry * 0.25, rx * 1.05, ry * 1.1, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = '#c98a30'; ctx.beginPath(); ctx.ellipse(0, ry * 0.55, rx * 0.95, ry * 0.5, 0, 0, 6.3); ctx.fill(); }
  else {
    for (const [col, off, ph] of [['#f4c900', -ry * 0.55, 0], ['#c8160f', -ry * 0.4, 2]]) { ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, ry * 0.18); ctx.lineJoin = 'round'; ctx.beginPath(); for (let i = 0; i <= 14; i++) { const x = -rx * 0.8 + (i / 14) * rx * 1.6, y = off + (i % 2 ? ry * 0.12 : -ry * 0.05) + ph * 0; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
  }
  ctx.restore();
}
