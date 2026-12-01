// Ilustraciones del menú: un perro salchicha (SVG, sin archivos) en la escena de cada juego.
const dog = (x, y, s = 1, rot = 0) => `
  <g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <path d="M12 16 Q2 12 1 2" stroke="#9a4f22" stroke-width="4.5" stroke-linecap="round" fill="none"/>
    <rect x="15" y="30" width="6" height="11" rx="3" fill="#7a3a17"/><rect x="28" y="30" width="6" height="11" rx="3" fill="#7a3a17"/>
    <rect x="48" y="30" width="6" height="11" rx="3" fill="#7a3a17"/><rect x="60" y="30" width="6" height="11" rx="3" fill="#7a3a17"/>
    <rect x="9" y="10" width="62" height="22" rx="11" fill="#9a4f22"/>
    <rect x="62" y="9" width="5" height="17" rx="2" fill="#ff0068"/>
    <circle cx="76" cy="14" r="10" fill="#9a4f22"/>
    <rect x="80" y="14" width="17" height="9" rx="4.5" fill="#9a4f22"/>
    <circle cx="96" cy="16.5" r="3" fill="#111"/>
    <circle cx="78" cy="10.5" r="2" fill="#111"/><circle cx="78.6" cy="9.9" r=".6" fill="#fff"/>
    <ellipse cx="70" cy="21" rx="4.5" ry="9" fill="#5c2c12" transform="rotate(12 70 21)"/>
  </g>`;

const windows = (x, y, cols, rows, lit = '#ffd27a') =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) =>
      `<rect x="${x + c * 16}" y="${y + r * 18}" width="9" height="11" rx="1" fill="${(r + c) % 3 === 0 ? lit : '#5f86a8'}"/>`).join('')).join('');

const SCENES = {
  // perro parado sobre un techo
  'dachshund-jump': `
    <defs><linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa8ee"/><stop offset="1" stop-color="#cfeaff"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#sky1)"/>
    <circle cx="222" cy="26" r="13" fill="#fff6c2"/>
    <rect x="12" y="62" width="44" height="70" fill="#9bb3cc"/><rect x="196" y="52" width="52" height="80" fill="#a6bfd4"/>
    <rect x="70" y="58" width="110" height="80" fill="#d9c7b0"/>
    <rect x="66" y="54" width="118" height="8" fill="#b9b5c9"/>
    ${windows(80, 72, 6, 3)}
    <rect x="150" y="42" width="14" height="12" fill="#8d8a99"/>
    ${dog(78, 29, 0.62)}`,
  // perro corriendo sobre una soga
  'cat-rope': `
    <defs><linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa8ee"/><stop offset="1" stop-color="#cfeaff"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#sky2)"/>
    <ellipse cx="50" cy="26" rx="26" ry="9" fill="#fff"/><ellipse cx="190" cy="40" rx="30" ry="10" fill="#fff"/>
    <rect x="20" y="100" width="40" height="40" fill="#9bb3cc"/><rect x="84" y="92" width="50" height="50" fill="#a6bfd4"/><rect x="170" y="104" width="60" height="40" fill="#9bb3cc"/>
    <rect x="8" y="46" width="7" height="90" fill="#ff0068"/><rect x="245" y="46" width="7" height="90" fill="#ff0068"/>
    <path d="M12 50 Q130 66 248 50" stroke="#6b4a2b" stroke-width="3.5" fill="none"/>
    <path d="M12 50 Q130 66 248 50" stroke="#d9b98a" stroke-width="1.2" stroke-dasharray="4 3" fill="none"/>
    ${dog(88, 35, 0.62, 2)}
    <g transform="translate(205 34)"><ellipse cx="9" cy="14" rx="9" ry="8" fill="#f39b3a"/><circle cx="9" cy="5" r="6" fill="#f39b3a"/><path d="M4 0 6 -5 9 0M9 0 12 -5 14 0" fill="#f39b3a"/><circle cx="7" cy="4" r="1" fill="#111"/><circle cx="12" cy="4" r="1" fill="#111"/></g>`,
  // perro nadando con un tiburón de frente
  'shark-sea': `
    <defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe3ff"/><stop offset=".3" stop-color="#2aa7d6"/><stop offset="1" stop-color="#083a6b"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#sea)"/>
    <path d="M0 14 Q16 8 32 14 T64 14 T96 14 T128 14 T160 14 T192 14 T224 14 T260 14 V0 H0Z" fill="#d8f8ff"/>
    <rect y="40" width="260" height="22" fill="#fff" opacity=".07"/><rect y="68" width="260" height="22" fill="#fff" opacity=".07"/>
    <path d="M0 122 Q60 110 130 120 T260 116 V130 H0Z" fill="#d9c48a"/>
    <path d="M30 124 q-6 -22 2 -34 q2 14 6 34z M42 124 q4 -18 -1 -30 q8 12 5 30z" fill="#2f9e5b"/>
    <g transform="translate(150 92)"><path d="M-9 0 A9 9 0 0 1 9 0Z" fill="#ff7ad9"/><path d="M-6 0v9M-2 0v11M2 0v8M6 0v10" stroke="#ff9be3" stroke-width="1.4"/></g>
    <circle cx="40" cy="30" r="3" fill="#fff" opacity=".5"/><circle cx="120" cy="96" r="2.5" fill="#fff" opacity=".5"/><circle cx="224" cy="60" r="3.5" fill="#fff" opacity=".5"/>
    ${dog(34, 38, 0.6, -4)}
    <g transform="translate(236 76) scale(-1 1)">
      <path d="M0 14 Q40 -6 76 14 Q40 34 0 14Z" fill="#6f8fa8"/><path d="M6 16 Q40 30 74 16 Q40 36 6 16Z" fill="#eef5f8"/>
      <path d="M30 4 L40 -12 L50 5Z" fill="#56768e"/><path d="M0 14 L-14 2 L-12 26Z" fill="#56768e"/>
      <circle cx="62" cy="11" r="2.2" fill="#111"/><path d="M60 21 l2 5 l3 -5 l3 5 l3 -5" stroke="#fff" stroke-width="1.6" fill="none"/>
    </g>`,
  // perro hundiéndose en la lava
  'lava-rush': `
    <defs>
      <linearGradient id="sky3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b1d2c"/><stop offset="1" stop-color="#e0643a"/></linearGradient>
      <linearGradient id="lava" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd23f"/><stop offset=".25" stop-color="#ff8a1f"/><stop offset="1" stop-color="#b52a0a"/></linearGradient>
    </defs>
    <rect width="260" height="130" fill="url(#sky3)"/>
    <rect x="16" y="30" width="40" height="100" fill="#6b3a3a"/><rect x="200" y="22" width="44" height="110" fill="#6b3a3a"/><rect x="62" y="52" width="30" height="80" fill="#7d4545"/>
    ${dog(86, 68, 0.7, -24)}
    <path d="M0 86 Q22 76 44 86 T88 86 T132 86 T176 86 T220 86 T264 86 V130 H0Z" fill="url(#lava)"/>
    <path d="M0 86 Q22 76 44 86 T88 86 T132 86 T176 86 T220 86 T264 86" stroke="#fff1a8" stroke-width="2.5" fill="none"/>
    <circle cx="100" cy="74" r="4" fill="#ffb347"/><circle cx="162" cy="70" r="3" fill="#ffb347"/><circle cx="68" cy="68" r="2.5" fill="#ffd27a"/>
    <circle cx="130" cy="104" r="5" fill="#ffd23f" opacity=".7"/><circle cx="50" cy="110" r="4" fill="#ffd23f" opacity=".6"/><circle cx="196" cy="108" r="6" fill="#ffd23f" opacity=".6"/>
    <path d="M168 70 q-4-10 2-16 q2 8 8 6 q-2 6-2 10z" fill="#ff8a1f"/>`,
};

export const cardArt = (id) =>
  SCENES[id] ? `<svg class="card-art" viewBox="0 0 260 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[id]}</svg>` : '';
