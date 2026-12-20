// Ilustraciones del menú: un perro salchicha (SVG, sin archivos) en la escena de cada juego.
// Los degradés llevan un prefijo por escena (`u`) porque los ids de SVG son globales en la página.
const dogDefs = (u) => `
  <linearGradient id="${u}-fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a3f18"/><stop offset=".45" stop-color="#b3622c"/><stop offset="1" stop-color="#d8955a"/></linearGradient>
  <linearGradient id="${u}-ear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a3315"/><stop offset="1" stop-color="#4a210c"/></linearGradient>
  <radialGradient id="${u}-shade" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".38"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;

const dog = (x, y, s = 1, rot = 0, u = 'd', shadow = true) => `
  <g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    ${shadow ? `<ellipse cx="40" cy="43" rx="40" ry="4.5" fill="url(#${u}-shade)"/>` : ''}
    <path d="M12 17 Q1 14 0 1" stroke="#7a3a17" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M12 17 Q1 14 0 1" stroke="#c07a46" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".55" transform="translate(-.8 0)"/>
    <g fill="#5a2a10"><rect x="14" y="28" width="7" height="13" rx="3.4"/><rect x="48" y="28" width="7" height="13" rx="3.4"/></g>
    <g fill="#a35a2a"><rect x="14" y="28" width="3" height="12" rx="1.5"/><rect x="48" y="28" width="3" height="12" rx="1.5"/></g>
    <g fill="#1d1612"><ellipse cx="18" cy="41.4" rx="5.4" ry="2.2"/><ellipse cx="52" cy="41.4" rx="5.4" ry="2.2"/></g>
    <rect x="9" y="9" width="63" height="23" rx="11.5" fill="url(#${u}-fur)"/>
    <path d="M16 12 Q40 7.5 66 12" stroke="#e0a876" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".45"/>
    <path d="M14 27 Q40 31 68 27" stroke="#f2c79a" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".5"/>
    <g fill="#7a3a17"><rect x="24" y="29" width="7" height="12.5" rx="3.4"/><rect x="60" y="29" width="7" height="12.5" rx="3.4"/></g>
    <g fill="#b36a36"><rect x="24" y="29" width="3" height="11.5" rx="1.5"/><rect x="60" y="29" width="3" height="11.5" rx="1.5"/></g>
    <g fill="#1d1612"><ellipse cx="28" cy="41.5" rx="5.4" ry="2.2"/><ellipse cx="64" cy="41.5" rx="5.4" ry="2.2"/></g>
    <rect x="63" y="8.5" width="6" height="18" rx="3" fill="#ff0068"/><rect x="63" y="8.5" width="2" height="18" rx="1" fill="#ff7aa8"/>
    <circle cx="69" cy="25.5" r="2.4" fill="#f1cf6a" stroke="#a8801f" stroke-width=".8"/>
    <circle cx="76" cy="14" r="10.5" fill="url(#${u}-fur)"/>
    <rect x="80" y="13.5" width="18" height="9.5" rx="4.75" fill="#b3622c"/>
    <path d="M82 22 Q90 24.5 97 21.5" stroke="#f2c79a" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".55"/>
    <path d="M85 21.5 Q91 22.6 97 20" stroke="#3a1420" stroke-width=".7" fill="none"/>
    <ellipse cx="97" cy="16.2" rx="3.3" ry="2.9" fill="#0c0a0a"/><ellipse cx="96.2" cy="15.2" rx="1.2" ry=".8" fill="#fff" opacity=".8"/>
    <circle cx="79" cy="10.5" r="2.6" fill="#2a1408"/><circle cx="79" cy="10.5" r="1.4" fill="#000"/><circle cx="79.8" cy="9.6" r=".8" fill="#fff"/>
    <path d="M75.5 6.6 Q79 4.6 82.2 7" stroke="#4a210c" stroke-width="1.3" stroke-linecap="round" fill="none"/>
    <ellipse cx="70" cy="21.5" rx="4.8" ry="10" fill="url(#${u}-ear)" transform="rotate(12 70 21.5)"/>
    <ellipse cx="68.6" cy="19" rx="1.6" ry="6" fill="#8a4a24" opacity=".6" transform="rotate(12 68.6 19)"/>
  </g>`;

const windows = (x, y, cols, rows, lit = '#ffd27a') =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) =>
      `<rect x="${x + c * 16}" y="${y + r * 18}" width="9" height="11" rx="1" fill="${(r + c) % 3 === 0 ? lit : '#5f86a8'}" stroke="#00000030" stroke-width=".6"/><rect x="${x + c * 16}" y="${y + r * 18}" width="9" height="3" rx="1" fill="#fff" opacity=".28"/>`).join('')).join('');

const SCENES = {
  // perro parado sobre un techo
  parkour: `
    <defs><linearGradient id="pkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb2ea"/><stop offset="1" stop-color="#f6d6b0"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#pkg)"/>
    <rect x="0" y="52" width="46" height="78" fill="#a7b4c4"/><rect x="214" y="40" width="46" height="90" fill="#d6a58a"/><rect x="190" y="70" width="30" height="60" fill="#9fb59b"/>
    <path d="M96 130L108 58H152L164 130Z" fill="#7d8590"/><path d="M124 130L129 58M146 130L142 58" stroke="#f2efe6" stroke-width="2.5" stroke-dasharray="8 7"/>
    <rect x="100" y="86" width="26" height="9" rx="2" fill="#e04a3a"/><rect x="104" y="90" width="18" height="3" fill="#f2efe6"/>
    <rect x="136" y="104" width="42" height="26" rx="3" fill="#2a6f9a"/>
    <g transform="translate(120 112)"><ellipse rx="8" ry="15" fill="#9a4f22"/><circle cy="-15" r="6" fill="#9a4f22"/><ellipse cx="-5" cy="-14" rx="2.4" ry="5" fill="#5c2c12"/><ellipse cx="5" cy="-14" rx="2.4" ry="5" fill="#5c2c12"/><rect x="-8" y="-9" width="16" height="3" fill="#ff0068"/></g>
    <g fill="#fff4dc" stroke="#d9c9a6"><rect x="118" y="66" width="12" height="4" rx="2"/></g>`,
  'dachshund-jump': `
    <defs>${dogDefs('d1')}<linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f9cea"/><stop offset="1" stop-color="#d6efff"/></linearGradient>
      <linearGradient id="bl1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e4d4bd"/><stop offset=".7" stop-color="#d2bda1"/><stop offset="1" stop-color="#b6a186"/></linearGradient>
      <radialGradient id="sun1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#fff3b0" stop-opacity=".8"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></radialGradient></defs>
    <rect width="260" height="130" fill="url(#sky1)"/>
    <circle cx="222" cy="26" r="34" fill="url(#sun1)"/><circle cx="222" cy="26" r="12" fill="#fffbe0"/>
    <rect x="12" y="62" width="44" height="70" fill="#9bb3cc"/><rect x="12" y="62" width="44" height="70" fill="#fff" opacity=".12"/><rect x="196" y="52" width="52" height="80" fill="#a6bfd4"/><rect x="196" y="52" width="8" height="80" fill="#fff" opacity=".16"/>
    <rect x="70" y="58" width="110" height="80" fill="url(#bl1)"/><rect x="70" y="58" width="5" height="80" fill="#fff" opacity=".35"/>
    <rect x="66" y="54" width="118" height="8" fill="#b9b5c9"/><rect x="66" y="54" width="118" height="2.4" fill="#fff" opacity=".6"/><rect x="66" y="62" width="118" height="3" fill="#000" opacity=".16"/>
    ${windows(80, 72, 6, 3)}
    <rect x="150" y="42" width="14" height="12" fill="#8d8a99"/><rect x="150" y="42" width="14" height="3" fill="#fff" opacity=".4"/><rect x="96" y="47" width="20" height="7" rx="1" fill="#a7a4b3"/>
    ${dog(78, 29, 0.62, 0, 'd1')}`,
  // perro corriendo sobre una soga
  'cat-rope': `
    <defs>${dogDefs('d2')}<linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa8ee"/><stop offset="1" stop-color="#cfeaff"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#sky2)"/>
    <ellipse cx="50" cy="26" rx="26" ry="9" fill="#fff"/><ellipse cx="44" cy="22" rx="14" ry="6" fill="#fff"/><ellipse cx="50" cy="30" rx="24" ry="4" fill="#bcd8f0" opacity=".5"/><ellipse cx="190" cy="40" rx="30" ry="10" fill="#fff"/><ellipse cx="198" cy="35" rx="15" ry="6" fill="#fff"/><ellipse cx="190" cy="44" rx="28" ry="4" fill="#bcd8f0" opacity=".5"/>
    <rect x="20" y="100" width="40" height="40" fill="#9bb3cc"/><rect x="84" y="92" width="50" height="50" fill="#a6bfd4"/><rect x="170" y="104" width="60" height="40" fill="#9bb3cc"/>
    <rect x="8" y="46" width="7" height="90" fill="#ff0068"/><rect x="245" y="46" width="7" height="90" fill="#ff0068"/>
    <path d="M12 50 Q130 66 248 50" stroke="#6b4a2b" stroke-width="3.5" fill="none"/>
    <path d="M12 50 Q130 66 248 50" stroke="#d9b98a" stroke-width="1.2" stroke-dasharray="4 3" fill="none"/>
    ${dog(88, 35, 0.62, 2, 'd2', false)}
    <g transform="translate(205 34)"><ellipse cx="9" cy="14" rx="9" ry="8" fill="#f39b3a"/><circle cx="9" cy="5" r="6" fill="#f39b3a"/><path d="M4 0 6 -5 9 0M9 0 12 -5 14 0" fill="#f39b3a"/><circle cx="7" cy="4" r="1" fill="#111"/><circle cx="12" cy="4" r="1" fill="#111"/></g>`,
  // perro nadando con un tiburón de frente
  'shark-sea': `
    <defs>${dogDefs('d4')}<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe3ff"/><stop offset=".3" stop-color="#2aa7d6"/><stop offset="1" stop-color="#083a6b"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#sea)"/>
    <path d="M0 14 Q16 8 32 14 T64 14 T96 14 T128 14 T160 14 T192 14 T224 14 T260 14 V0 H0Z" fill="#d8f8ff"/>
    <path d="M40 14 L90 14 L130 124 L60 124Z M150 14 L190 14 L240 124 L180 124Z" fill="#fff" opacity=".07"/><rect y="40" width="260" height="22" fill="#fff" opacity=".07"/><rect y="68" width="260" height="22" fill="#fff" opacity=".07"/>
    <path d="M0 122 Q60 110 130 120 T260 116 V130 H0Z" fill="#d9c48a"/>
    <path d="M30 124 q-6 -22 2 -34 q2 14 6 34z M42 124 q4 -18 -1 -30 q8 12 5 30z" fill="#2f9e5b"/>
    <g transform="translate(150 92)"><path d="M-9 0 A9 9 0 0 1 9 0Z" fill="#ff7ad9"/><path d="M-6 0v9M-2 0v11M2 0v8M6 0v10" stroke="#ff9be3" stroke-width="1.4"/></g>
    <circle cx="40" cy="30" r="3" fill="#fff" opacity=".5"/><circle cx="120" cy="96" r="2.5" fill="#fff" opacity=".5"/><circle cx="224" cy="60" r="3.5" fill="#fff" opacity=".5"/>
    ${dog(34, 38, 0.6, -4, 'd4', false)}
    <g transform="translate(236 76) scale(-1 1)">
      <path d="M0 14 Q40 -6 76 14 Q40 34 0 14Z" fill="#6f8fa8"/><path d="M6 16 Q40 30 74 16 Q40 36 6 16Z" fill="#eef5f8"/>
      <path d="M30 4 L40 -12 L50 5Z" fill="#56768e"/><path d="M0 14 L-14 2 L-12 26Z" fill="#56768e"/>
      <circle cx="62" cy="11" r="2.2" fill="#111"/><path d="M60 21 l2 5 l3 -5 l3 5 l3 -5" stroke="#fff" stroke-width="1.6" fill="none"/>
    </g>`,
  // vista desde arriba: piso cuadriculado, alfombra con piezas, tablero y doggy
  puzzle: `
    <defs>
      <pattern id="pzgrid" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="#34465f"/><path d="M0 0H26M0 0V26" stroke="#cfdcf2" stroke-opacity=".8" stroke-width="1.6" fill="none"/></pattern>
      <linearGradient id="pzpic" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b2a7a"/><stop offset="1" stop-color="#e0658f"/></linearGradient>
    </defs>
    <rect width="260" height="130" fill="url(#pzgrid)"/>
    <rect x="8" y="12" width="104" height="106" rx="10" fill="#b8483f"/><rect x="13" y="17" width="94" height="96" rx="7" fill="none" stroke="#f2d7a0" stroke-width="2"/>
    <rect x="148" y="30" width="96" height="70" rx="3" fill="#8a5a2e"/><rect x="153" y="35" width="86" height="60" fill="#efe6d6"/>
    <path d="M153 35h43v30h-43z" fill="url(#pzpic)"/><circle cx="170" cy="46" r="6" fill="#fff5cf"/>
    <path d="M196 65h43v30h-43z" fill="url(#pzpic)" opacity=".9"/><path d="M200 95v-14h5v14M210 95v-22h6v22M222 95v-16h5v16" stroke="#ffd27a" stroke-width="3" fill="none"/>
    <g fill="#c9b7e8" stroke="#2a1850" stroke-width="1.4">
      <path d="M22 28h24v6a4 4 0 1 1 0 8v10H22V42a4 4 0 1 0 0-8z" fill="#6a3d9a"/>
      <path d="M60 24h24v10a4 4 0 1 1 0 8v10H60z" fill="#e0658f"/>
      <path d="M28 66h22v8a4 4 0 1 1 0 8v10H28z" fill="#3d6fb5"/>
      <path d="M70 62h24v9a4 4 0 1 0 0 8v9H70z" fill="#f2a65a"/>
      <path d="M40 94h22v7a4 4 0 1 1 0 8v5H40z" fill="#4fae7a"/>
    </g>
    <g transform="translate(116 66) rotate(-18)"><ellipse cx="0" cy="0" rx="22" ry="6.5" fill="#9a4f22"/><circle cx="23" cy="-1" r="6.4" fill="#9a4f22"/><rect x="27" y="-3" width="9" height="5" rx="2.5" fill="#9a4f22"/><ellipse cx="22" cy="5" rx="3" ry="6" fill="#5c2c12"/><ellipse cx="19" cy="-6" rx="3" ry="5" fill="#5c2c12"/><path d="M-22 0q-8 -3 -10 5" stroke="#9a4f22" stroke-width="3" stroke-linecap="round" fill="none"/><rect x="11" y="-6.5" width="3" height="13" fill="#ff0068"/></g>`,
  // laberinto de gatos: pasillos azules, huesitos, doggy y gatos asustados
  'maze-chase': `
    <rect width="260" height="130" fill="#0a0d1f"/>
    <g fill="none" stroke="#3a56e8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
      <rect x="8" y="8" width="244" height="114" rx="14"/>
      <path d="M40 34h46M120 22v34M156 34h60M40 64h30v30M104 64h52M190 64v30h-26M104 98h26M60 98h18M210 98h20"/>
      <rect x="106" y="40" width="48" height="20" rx="4" stroke="#ff7ad9" stroke-width="3"/>
    </g>
    <g fill="#fff1c2"><circle cx="30" cy="22" r="3"/><circle cx="50" cy="22" r="3"/><circle cx="70" cy="22" r="3"/><circle cx="96" cy="22" r="3"/><circle cx="22" cy="50" r="3"/><circle cx="22" cy="76" r="3"/><circle cx="22" cy="104" r="3"/><circle cx="96" cy="50" r="3"/><circle cx="96" cy="78" r="3"/><circle cx="170" cy="78" r="3"/><circle cx="196" cy="48" r="3"/><circle cx="232" cy="48" r="3"/><circle cx="232" cy="78" r="3"/><circle cx="196" cy="108" r="3"/><circle cx="170" cy="108" r="3"/><circle cx="144" cy="108" r="3"/></g>
    <g transform="translate(236 22) rotate(90)"><rect x="-6" y="-2.5" width="12" height="5" rx="2.5" fill="#fff4d6"/><circle cx="-6" cy="-3" r="3.5" fill="#fff4d6"/><circle cx="-6" cy="3" r="3.5" fill="#fff4d6"/><circle cx="6" cy="-3" r="3.5" fill="#fff4d6"/><circle cx="6" cy="3" r="3.5" fill="#fff4d6"/></g>
    <g transform="translate(58 78)"><ellipse rx="14" ry="5.5" fill="#9a4f22"/><circle cx="15" cy="-1" r="5.4" fill="#9a4f22"/><rect x="18" y="-3" width="8" height="4.4" rx="2.2" fill="#9a4f22"/><ellipse cx="14" cy="4.5" rx="2.6" ry="5" fill="#5c2c12"/><path d="M-14 0q-7 -2 -9 4" stroke="#9a4f22" stroke-width="2.6" stroke-linecap="round" fill="none"/><rect x="7" y="-5.5" width="2.6" height="11" fill="#ff0068"/></g>
    <g transform="translate(150 78)"><path d="M-11 6v-8a11 11 0 0 1 22 0v8l-4 -3 -3 3 -4 -3 -4 3 -3 -3z" fill="#3b6bff"/><path d="M-9 -10l-2 -8 7 4zM9 -10l2 -8 -7 4z" fill="#3b6bff"/><circle cx="-4" cy="-3" r="2.4" fill="#fff"/><circle cx="4" cy="-3" r="2.4" fill="#fff"/><path d="M-6 3l2 -2 2 2 2 -2 2 2 2 -2 2 2" stroke="#fff" stroke-width="1.4" fill="none"/></g>
    <g transform="translate(205 22)"><path d="M-11 6v-8a11 11 0 0 1 22 0v8l-4 -3 -3 3 -4 -3 -4 3 -3 -3z" fill="#ff8a3d"/><path d="M-9 -10l-2 -8 7 4zM9 -10l2 -8 -7 4z" fill="#ff8a3d"/><circle cx="-4" cy="-3" r="2.6" fill="#fff"/><circle cx="4" cy="-3" r="2.6" fill="#fff"/><circle cx="-3" cy="-3" r="1.2" fill="#111"/><circle cx="5" cy="-3" r="1.2" fill="#111"/></g>`,
  // plataformero de costado: bloques, pipa, bandera y doggy corriendo
  'super-doggy': `
    <rect width="260" height="130" fill="#5fb8f5"/><rect y="70" width="260" height="60" fill="#8fd0ff"/>
    <g fill="#ffffff22">${Array.from({ length: 17 }, (_, i) => `<rect x="${i * 16}" width="1" height="130"/>`).join('')}${Array.from({ length: 9 }, (_, i) => `<rect y="${i * 16}" width="260" height="1"/>`).join('')}</g>
    <g fill="#fff"><rect x="26" y="20" width="30" height="8"/><rect x="32" y="14" width="14" height="8"/><rect x="170" y="30" width="26" height="7"/><rect x="176" y="25" width="12" height="7"/></g>
    <path d="M10 98 q30 -42 60 0z" fill="#49b85a"/>
    <rect y="98" width="260" height="32" fill="#c8742c"/><rect y="98" width="260" height="6" fill="#3ea84a"/>
    <g stroke="#9a5320" stroke-width="1">${Array.from({ length: 17 }, (_, i) => `<path d="M${i * 16} 98v32"/>`).join('')}<path d="M0 114h260"/></g>
    <g><rect x="104" y="46" width="16" height="16" fill="#d0642c" stroke="#6e2c10"/><rect x="120" y="46" width="16" height="16" fill="#ffc41f" stroke="#6e3a00"/><text x="124" y="59" font-family="system-ui,sans-serif" font-weight="900" font-size="13" fill="#6e3a00">?</text><rect x="136" y="46" width="16" height="16" fill="#d0642c" stroke="#6e2c10"/></g>
    <g><rect x="196" y="72" width="32" height="26" fill="#2fb04a" stroke="#0f5a22" stroke-width="2"/><rect x="199" y="58" width="26" height="14" fill="#2fb04a" stroke="#0f5a22" stroke-width="2"/></g>
    <g><rect x="238" y="30" width="3" height="68" fill="#e7eef7"/><path d="M238 33 l-18 6 l18 6z" fill="#ff0068"/><rect x="236" y="26" width="7" height="7" fill="#ffd23f"/></g>
    <g transform="translate(60 80)"><rect x="2" y="3" width="14" height="6" fill="#b3622c"/><rect x="12" y="-1" width="6" height="7" fill="#b3622c"/><rect x="17" y="1" width="4" height="3" fill="#b3622c"/><rect x="12" y="1" width="3" height="5" fill="#5c2c12"/><rect x="15" y="1" width="2" height="2" fill="#111"/><rect x="2" y="9" width="3" height="6" fill="#b3622c"/><rect x="8" y="9" width="3" height="6" fill="#b3622c"/><rect x="14" y="9" width="3" height="6" fill="#b3622c"/><rect x="11" y="4" width="2" height="5" fill="#ff0068"/></g>
    <g transform="translate(150 84)"><rect x="0" y="0" width="14" height="14" fill="#ff8a3d"/><rect x="0" y="-4" width="3" height="4" fill="#ff8a3d"/><rect x="11" y="-4" width="3" height="4" fill="#ff8a3d"/><rect x="2" y="4" width="3" height="3" fill="#fff"/><rect x="9" y="4" width="3" height="3" fill="#fff"/><rect x="3" y="5" width="2" height="2" fill="#111"/><rect x="9" y="5" width="2" height="2" fill="#111"/></g>`,
  // escenario: luces, doggy con sombrero, la banda y las flechas cayendo a la derecha
  'dog-jackson': `
    <defs>
      <linearGradient id="dj-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0420"/><stop offset=".6" stop-color="#2d0b4a"/><stop offset="1" stop-color="#0a0514"/></linearGradient>
      <linearGradient id="dj-b1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3d9a" stop-opacity=".55"/><stop offset="1" stop-color="#ff3d9a" stop-opacity="0"/></linearGradient>
      <linearGradient id="dj-b2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3dd9ff" stop-opacity=".55"/><stop offset="1" stop-color="#3dd9ff" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="260" height="130" fill="url(#dj-bg)"/>
    <path d="M30 6 L18 96 L60 96Z" fill="url(#dj-b1)"/><path d="M96 6 L74 96 L130 96Z" fill="url(#dj-b2)"/><path d="M150 6 L140 96 L184 96Z" fill="url(#dj-b1)"/>
    <path d="M0 78 H190 L206 106 H-16Z" fill="#26134a"/><rect x="0" y="77" width="190" height="2" fill="#ff3d9a"/>
    <g transform="translate(40 52)"><rect x="-14" y="2" width="28" height="22" rx="4" fill="#2a2438"/><ellipse cx="0" cy="-4" rx="10" ry="9" fill="#c9a36a"/><circle cx="-18" cy="26" r="5" fill="#e8365d"/><circle cx="18" cy="26" r="5" fill="#e8365d"/><rect x="-22" y="14" width="2" height="12" fill="#ffd23f"/><ellipse cx="-21" cy="14" rx="9" ry="2" fill="#ffd23f"/></g>
    <g transform="translate(150 54)"><rect x="-12" y="4" width="24" height="26" rx="4" fill="#2a2438"/><ellipse cx="0" cy="-4" rx="10" ry="9" fill="#2a2a32"/><rect x="-6" y="-7" width="12" height="4" fill="#000"/><rect x="-6" y="12" width="40" height="3" fill="#4a3320" transform="rotate(-24 0 12)"/><ellipse cx="2" cy="22" rx="12" ry="8" fill="#e8365d" transform="rotate(-24 2 22)"/></g>
    <g transform="translate(95 46)"><ellipse cx="0" cy="40" rx="18" ry="3" fill="#000" opacity=".5"/><path d="M-10 30 L-14 40 M10 30 L14 40" stroke="#17141f" stroke-width="6" stroke-linecap="round"/><ellipse cx="0" cy="14" rx="12" ry="19" fill="#6a4cc4"/><path d="M-12 8 L-30 -6 M12 8 L28 -14" stroke="#4d3a96" stroke-width="5" stroke-linecap="round"/><circle cx="-31" cy="-7" r="4.5" fill="#fff"/><circle cx="29" cy="-15" r="4.5" fill="#fff"/><ellipse cx="0" cy="-12" rx="11" ry="10" fill="#b3622c"/><ellipse cx="0" cy="-7" rx="6" ry="5" fill="#e0a566"/><rect x="-8" y="-17" width="16" height="5" rx="2" fill="#0a0a10"/><ellipse cx="0" cy="-22" rx="15" ry="3.5" fill="#0c0a12"/><rect x="-8" y="-32" width="16" height="11" rx="4" fill="#0c0a12"/><rect x="-8" y="-24" width="16" height="3" fill="#f2efe6"/></g>
    <rect x="190" y="0" width="70" height="130" fill="#08031488"/><rect x="189" y="0" width="2" height="130" fill="#ff3d9a"/>
    <g fill="#ff3d9a" stroke="#fff" stroke-width="1.5"><path d="M200 24 l9 -9 l9 9 h-5 v9 h-8 v-9z" transform="rotate(-90 209 24)"/></g>
    <g stroke="#fff" stroke-width="1.5"><path d="M224 60 l8 -8 l8 8 h-4.5 v8 h-7 v-8z" fill="#3dd9ff" transform="rotate(180 232 60)"/><path d="M244 36 l8 -8 l8 8 h-4.5 v8 h-7 v-8z" fill="#7dff6a" transform="translate(-16 -8)"/><path d="M200 82 l8 -8 l8 8 h-4.5 v8 h-7 v-8z" fill="#ffb02e" transform="rotate(90 208 82)"/></g>
    <rect x="192" y="104" width="66" height="3" rx="1.5" fill="#fff"/><rect x="192" y="102" width="66" height="7" rx="3" fill="#ff7ad0" opacity=".45"/>
    <g fill="#030108"><path d="M0 130 V112 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 q6 -8 14 0 q6 -9 14 0 V130Z"/><circle cx="30" cy="106" r="7"/><circle cx="92" cy="108" r="7"/><circle cx="160" cy="105" r="7"/><circle cx="220" cy="108" r="7"/><path d="M26 106 l-3 -10 l6 5z M34 106 l3 -10 l-6 5z"/></g>`,
  // corredor veloz: colinas con cuadros, un rulo, huesos y doggy a toda velocidad
  'doggy-turbo': `
    <defs><linearGradient id="dt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f86e8"/><stop offset=".7" stop-color="#9ad4ff"/><stop offset="1" stop-color="#d6f0ff"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#dt-sky)"/>
    <circle cx="222" cy="24" r="14" fill="#fff6b0"/>
    <path d="M0 80 Q40 50 90 74 T180 70 T270 78 V130 H0Z" fill="#79b8ec" opacity=".7"/>
    <path d="M0 96 Q60 70 120 92 T260 88 V130 H0Z" fill="#c0661c"/>
    <g fill="#9a4a12">${Array.from({ length: 14 }, (_, i) => `<rect x="${i * 20}" y="${100 + (i % 2) * 14}" width="20" height="14"/>`).join('')}</g>
    <path d="M0 96 Q60 70 120 92 T260 88" fill="none" stroke="#3fbf3a" stroke-width="7"/>
    <circle cx="170" cy="62" r="34" fill="none" stroke="#7a3a0e" stroke-width="9"/><circle cx="170" cy="62" r="34" fill="none" stroke="#c0661c" stroke-width="6"/><circle cx="170" cy="62" r="30" fill="none" stroke="#3fbf3a" stroke-width="2"/>
    <g fill="#fffaf0" stroke="#c9b88a"><rect x="198" y="60" width="14" height="5" rx="2"/><rect x="226" y="52" width="14" height="5" rx="2"/><rect x="40" y="64" width="14" height="5" rx="2"/></g>
    <g stroke="#ffffffaa" stroke-width="3" stroke-linecap="round"><path d="M6 60h40M10 72h30M16 84h26"/></g>
    <g transform="translate(90 70) rotate(-12)"><circle cx="0" cy="16" r="9" fill="#e8365d" opacity=".9"/><ellipse cx="0" cy="12" rx="18" ry="6.5" fill="#b3622c"/><ellipse cx="17" cy="7" rx="7" ry="6" fill="#b3622c"/><ellipse cx="26" cy="9" rx="6" ry="3.4" fill="#d8955a"/><circle cx="31" cy="8" r="2" fill="#16121c"/><circle cx="19" cy="6" r="1.8" fill="#fff"/><rect x="11" y="1" width="12" height="2.6" fill="#e8365d" transform="rotate(-14 17 3)"/><path d="M-18 11 q-8 -3 -12 5" stroke="#8a4418" stroke-width="3" stroke-linecap="round" fill="none"/></g>`,
  // cancha vista desde arriba con perros, gatos y la pelota
  futbol: `
    <rect width="260" height="130" fill="#2f8f3a"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${i * 32.5}" width="16.25" height="130" fill="#ffffff0d"/>`).join('')}
    <g fill="none" stroke="#fff" stroke-width="2" opacity=".85"><rect x="8" y="8" width="244" height="114"/><path d="M130 8V122"/><circle cx="130" cy="65" r="20"/><rect x="8" y="38" width="38" height="54"/><rect x="214" y="38" width="38" height="54"/><rect x="8" y="52" width="14" height="26"/><rect x="238" y="52" width="14" height="26"/></g>
    ${[[60, 40], [78, 92], [104, 64], [150, 36]].map(([x, y]) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="3" rx="11" ry="8" fill="#0004"/><ellipse rx="9" ry="8" fill="#2f7bff"/><circle cx="8" cy="0" r="5.5" fill="#b3622c"/><ellipse cx="6" cy="-6" rx="2.6" ry="3.4" fill="#6e3510"/><ellipse cx="6" cy="6" rx="2.6" ry="3.4" fill="#6e3510"/><circle cx="12" cy="0" r="1.3" fill="#16121c"/></g>`).join('')}
    ${[[176, 84], [196, 48], [158, 100]].map(([x, y]) => `<g transform="translate(${x} ${y}) rotate(180)"><ellipse cx="0" cy="3" rx="11" ry="8" fill="#0004"/><ellipse rx="9" ry="8" fill="#e8365d"/><circle cx="8" cy="0" r="5.5" fill="#9aa0a8"/><path d="M5 -3 L5 -9 L10 -5Z M5 3 L5 9 L10 5Z" fill="#70757d"/><circle cx="12" cy="0" r="1.3" fill="#16121c"/></g>`).join('')}
    <circle cx="118" cy="62" r="6" fill="#fff" stroke="#999"/><path d="M118 59 L121 61 L120 65 L116 65 L115 61Z" fill="#222"/>
    <path d="M70 46 Q95 56 112 60" stroke="#ffffffaa" stroke-width="2" stroke-dasharray="5 4" fill="none"/>
    <path d="M232 52V78" stroke="#fff" stroke-width="3"/>`,
  // perro con gorro de hélice entre pilares con tapa de hueso
  'flappy-dog': `
    <defs><linearGradient id="fl-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55b9ee"/><stop offset=".7" stop-color="#c3ebff"/><stop offset="1" stop-color="#ffe8c2"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#fl-bg)"/><circle cx="214" cy="28" r="15" fill="#fff3a8"/>
    <g fill="#ffffffdd"><ellipse cx="46" cy="26" rx="22" ry="8"/><ellipse cx="62" cy="21" rx="14" ry="8"/><ellipse cx="170" cy="44" rx="18" ry="6"/></g>
    <path d="M0 98 Q40 74 90 94 T190 88 T260 92 V130H0Z" fill="#6ac584"/>
    <rect y="108" width="260" height="22" fill="#c98f4f"/><rect y="108" width="260" height="8" fill="#4fc15a"/>
    <g><rect x="150" y="0" width="34" height="42" fill="#d99a4e"/><rect x="144" y="38" width="46" height="14" rx="4" fill="#fff3d6" stroke="#bfae85" stroke-width="2"/><circle cx="150" cy="50" r="5" fill="#fff3d6" stroke="#bfae85" stroke-width="2"/><circle cx="184" cy="50" r="5" fill="#fff3d6" stroke="#bfae85" stroke-width="2"/>
    <rect x="150" y="84" width="34" height="30" fill="#d99a4e"/><rect x="144" y="78" width="46" height="14" rx="4" fill="#fff3d6" stroke="#bfae85" stroke-width="2"/><circle cx="150" cy="80" r="5" fill="#fff3d6" stroke="#bfae85" stroke-width="2"/><circle cx="184" cy="80" r="5" fill="#fff3d6" stroke="#bfae85" stroke-width="2"/></g>
    <g transform="translate(78 52) rotate(-14)"><ellipse cx="-30" cy="2" rx="9" ry="3" fill="#00000010"/><path d="M-26 2 q-9 -4 -11 -12" stroke="#8a4418" stroke-width="4" stroke-linecap="round" fill="none"/><ellipse cx="-2" cy="3" rx="26" ry="10" fill="#b3622c"/><ellipse cx="-2" cy="6" rx="20" ry="5" fill="#c9783a"/><rect x="14" y="-6" width="6" height="16" rx="2" fill="#ff0068"/><circle cx="24" cy="-4" r="10.5" fill="#b3622c"/><ellipse cx="33" cy="-1" rx="8" ry="5.4" fill="#d8955a"/><circle cx="39" cy="-3" r="2.6" fill="#16121c"/><circle cx="26" cy="-7" r="3" fill="#fff"/><circle cx="27" cy="-6.7" r="1.5" fill="#16121c"/><ellipse cx="19" cy="4" rx="5" ry="10" transform="rotate(10 19 4)" fill="#6e3510"/><path d="M14 -11 a9 9 0 0 1 20 0z" fill="#ff0068"/><rect x="22" y="-24" width="2.5" height="7" fill="#444"/><ellipse cx="23" cy="-25" rx="22" ry="2.4" fill="#4dd0ff"/><g fill="#9a521f"><rect x="-16" y="8" width="6" height="11" rx="3"/><rect x="-6" y="9" width="6" height="11" rx="3" transform="rotate(20 -3 9)"/><rect x="12" y="9" width="6" height="11" rx="3" transform="rotate(-18 15 9)"/><rect x="20" y="8" width="6" height="11" rx="3"/></g></g>
    <g transform="translate(126 98) rotate(25)"><rect x="-9" y="-3" width="18" height="6" rx="3" fill="#fff6df" stroke="#c9b88a"/><circle cx="-9" cy="-3.5" r="3.6" fill="#fff6df" stroke="#c9b88a"/><circle cx="-9" cy="3.5" r="3.6" fill="#fff6df" stroke="#c9b88a"/><circle cx="9" cy="-3.5" r="3.6" fill="#fff6df" stroke="#c9b88a"/><circle cx="9" cy="3.5" r="3.6" fill="#fff6df" stroke="#c9b88a"/></g>`,
  // tres columnas con manteles, hamburguesas y una bomba cayendo, y el perro con la boca abierta
  'burger-rain': `
    <defs><linearGradient id="br-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb3ee"/><stop offset=".75" stop-color="#cdeeff"/><stop offset="1" stop-color="#ffeccc"/></linearGradient>
    <linearGradient id="br-bun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2b560"/><stop offset="1" stop-color="#b8721f"/></linearGradient>
    <pattern id="br-gi" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#fbf6ee"/><rect width="6" height="12" fill="#e04646" opacity=".8"/><rect width="12" height="6" fill="#e04646" opacity=".8"/></pattern></defs>
    <rect width="260" height="130" fill="url(#br-bg)"/><circle cx="222" cy="24" r="14" fill="#fff3a8"/>
    <g fill="#ffffffdd"><ellipse cx="40" cy="22" rx="22" ry="8"/><ellipse cx="56" cy="17" rx="14" ry="8"/><ellipse cx="160" cy="34" rx="18" ry="6"/></g>
    <path d="M0 92 Q50 70 100 88 T200 84 T260 90 V130H0Z" fill="#7bc47a"/><rect y="100" width="260" height="30" fill="#45b13c"/>
    <path d="M24 104H92L96 130H20Z" fill="url(#br-gi)"/><path d="M96 104H164L168 130H92Z" fill="url(#br-gi)" opacity=".92"/><path d="M168 104H236L240 130H164Z" fill="url(#br-gi)"/>
    <g stroke="#7a4a24" stroke-width="3"><path d="M94 40V104M166 40V104"/></g>
    <g transform="translate(58 44) rotate(-12)"><ellipse cx="0" cy="12" rx="22" ry="6" fill="#c9783a" /><path d="M-22 6 Q-22 -16 0 -16 Q22 -16 22 6Z" fill="url(#br-bun)"/><rect x="-23" y="6" width="46" height="5" rx="2" fill="#6a3a22"/><rect x="-22" y="2" width="44" height="4" fill="#ffd43a"/><path d="M-22 -1 q6 -6 11 0 t11 0 t11 0 t11 0" fill="none" stroke="#6fd04a" stroke-width="4"/><ellipse cx="-8" cy="-8" rx="2.4" ry="1.2" fill="#fff2cf"/><ellipse cx="6" cy="-10" rx="2.4" ry="1.2" fill="#fff2cf"/><ellipse cx="12" cy="-4" rx="2.4" ry="1.2" fill="#fff2cf"/></g>
    <g transform="translate(130 70)"><circle r="15" fill="#23262f"/><circle cx="-5" cy="-5" r="5" fill="#ffffff55"/><rect x="-5" y="-20" width="10" height="7" rx="2" fill="#8a8f9a"/><path d="M0 -20 Q4 -28 10 -28" stroke="#c9a56a" stroke-width="2.4" fill="none"/><circle cx="10" cy="-28" r="3" fill="#ffb02a"/><circle cx="0" cy="2" r="6" fill="#f0ece0"/></g>
    <g transform="translate(206 54) rotate(10)"><ellipse cx="0" cy="12" rx="22" ry="6" fill="#d9a21f"/><path d="M-22 6 Q-22 -16 0 -16 Q22 -16 22 6Z" fill="#ffd24a"/><rect x="-23" y="6" width="46" height="5" rx="2" fill="#6a3a22"/><rect x="-22" y="2" width="44" height="4" fill="#ffd43a"/><path d="M-22 -1 q6 -6 11 0 t11 0 t11 0 t11 0" fill="none" stroke="#6fd04a" stroke-width="4"/></g>
    <g transform="translate(60 112)"><ellipse cx="-2" cy="4" rx="14" ry="3" fill="#0003"/><path d="M-14 0 L-4 -28" stroke="#b3622c" stroke-width="14" stroke-linecap="round"/><circle cx="0" cy="-34" r="9" fill="#b3622c"/><ellipse cx="9" cy="-44" rx="9" ry="4.5" transform="rotate(-55 9 -44)" fill="#d8955a"/><circle cx="-1" cy="-37" r="2.4" fill="#fff"/><circle cx="0" cy="-37" r="1.2" fill="#16121c"/><ellipse cx="-7" cy="-34" rx="3" ry="7" fill="#6e3510"/><rect x="-6" y="-26" width="10" height="3" fill="#ff0068" transform="rotate(-18 0 -25)"/></g>`,
  // arco con red, pelota y un arquero gato tirándose
  penales: `
    <defs><linearGradient id="pn-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1230"/><stop offset="1" stop-color="#27408c"/></linearGradient></defs>
    <rect width="260" height="130" fill="url(#pn-bg)"/>
    <g>${Array.from({ length: 20 }, (_, i) => `<circle cx="${i * 13 + 6}" cy="${14 + (i % 3) * 7}" r="4" fill="${['#ff4d7e', '#ffd23f', '#4dd0ff', '#fff'][i % 4]}"/>`).join('')}</g>
    <rect y="62" width="260" height="68" fill="#2f8f3a"/><rect y="86" width="260" height="14" fill="#ffffff14"/><rect y="62" width="260" height="2" fill="#fff"/>
    <rect x="50" y="26" width="160" height="38" fill="#0006"/>
    <g stroke="#ffffff55" stroke-width="1">${Array.from({ length: 13 }, (_, i) => `<path d="M${50 + i * 13.3} 26V64"/>`).join('')}<path d="M50 35H210M50 44H210M50 54H210"/></g>
    <path d="M50 64V26H210V64" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    <g transform="translate(88 52) rotate(-62)"><rect x="-8" y="-12" width="16" height="16" rx="4" fill="#3fcf5f"/><ellipse cx="0" cy="-19" rx="8" ry="7.5" fill="#9aa0a8"/><path d="M-6 -24 L-4 -32 L0 -25 L4 -32 L6 -24Z" fill="#9aa0a8"/><circle cx="-3" cy="-20" r="2" fill="#fff"/><circle cx="3" cy="-20" r="2" fill="#fff"/><circle cx="-3" cy="-19.5" r="1" fill="#16121c"/><circle cx="3" cy="-19.5" r="1" fill="#16121c"/><circle cx="-12" cy="-6" r="4.5" fill="#ff7a2e"/><circle cx="12" cy="-6" r="4.5" fill="#ff7a2e"/></g>
    <g transform="translate(176 40)"><circle r="8" fill="#fff" stroke="#999"/><path d="M0 -4 L4 -1 L2.5 4 L-2.5 4 L-4 -1Z" fill="#222"/></g>
    <g transform="translate(60 104)"><rect x="-8" y="-12" width="16" height="16" rx="4" fill="#2f7bff"/><ellipse cx="0" cy="-19" rx="8" ry="7.5" fill="#b3622c"/><ellipse cx="-8" cy="-17" rx="3" ry="6" fill="#7a3d14"/><ellipse cx="8" cy="-17" rx="3" ry="6" fill="#7a3d14"/><rect x="-6" y="4" width="5" height="7" fill="#7a3d14"/><rect x="2" y="4" width="5" height="7" fill="#7a3d14"/></g>
    <circle cx="124" cy="112" r="8" fill="#fff" stroke="#999"/><path d="M124 108 L128 111 L126.5 116 L121.5 116 L120 111Z" fill="#222"/>`,
  // casa vista desde arriba: cuatro ambientes, muebles y un almohadón con relleno volando
  'hide-seek': `
    <rect width="260" height="130" fill="#05060d"/>
    <circle cx="130" cy="68" r="62" fill="#3f8f45" opacity=".9"/><circle cx="130" cy="68" r="62" fill="url(#hsg)"/>
    <defs><radialGradient id="hsg"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#05060d" stop-opacity="1"/></radialGradient></defs>
    <rect x="86" y="40" width="46" height="12" rx="6" fill="#2f7d3a"/><circle cx="170" cy="48" r="13" fill="#2a6f4a"/><rect x="152" y="86" width="30" height="14" rx="4" fill="#b98550"/>
    <g transform="translate(130 70) rotate(-8)"><ellipse rx="16" ry="6" fill="#9a4f22"/><circle cx="17" cy="-1" r="6" fill="#9a4f22"/><rect x="20" y="-3" width="9" height="5" rx="2.5" fill="#9a4f22"/><ellipse cx="16" cy="5" rx="3" ry="5.5" fill="#5c2c12"/><path d="M-16 0q-8 -2 -10 4" stroke="#9a4f22" stroke-width="3" stroke-linecap="round" fill="none"/></g>
    <g fill="#ffd23f"><ellipse cx="108" cy="62" rx="3" ry="3.6"/><ellipse cx="116" cy="62" rx="3" ry="3.6"/><ellipse cx="108" cy="62" rx="1" ry="3.2" fill="#111"/><ellipse cx="116" cy="62" rx="1" ry="3.2" fill="#111"/></g>
    <text x="14" y="26" font-family="system-ui,sans-serif" font-weight="800" font-size="20" fill="#ffd23f">1 2 3…</text>`,
  'house-hunt': `
    <rect width="260" height="130" fill="#2a2440"/>
    <rect x="8" y="8" width="122" height="57" fill="#b07a4a"/><rect x="130" y="8" width="122" height="57" fill="#7ea7b8"/>
    <rect x="8" y="65" width="122" height="57" fill="#9a7fb5"/><rect x="130" y="65" width="122" height="57" fill="#d2b07c"/>
    <path d="M130 8v22M130 48v34M130 100v22M8 65h50M76 65h54M130 65h50M200 65h52" stroke="#f2e9d8" stroke-width="5"/>
    <rect x="8" y="8" width="244" height="114" fill="none" stroke="#f2e9d8" stroke-width="6"/>
    <rect x="22" y="14" width="56" height="16" rx="5" fill="#6d7fb3"/><rect x="40" y="38" width="30" height="14" rx="3" fill="#8a5a33"/>
    <rect x="160" y="30" width="46" height="24" rx="4" fill="#b98550"/><rect x="146" y="12" width="90" height="9" fill="#d9d4c7"/>
    <rect x="20" y="78" width="50" height="38" rx="5" fill="#c9856b"/><rect x="24" y="82" width="42" height="12" rx="4" fill="#fff"/>
    <rect x="176" y="106" width="50" height="10" fill="#9b7048"/><rect x="226" y="74" width="18" height="18" rx="4" fill="#b25a4a"/>
    <g transform="translate(98 90) rotate(-14)"><rect x="-17" y="-12" width="34" height="24" rx="9" fill="#d94f6b"/><path d="M-9 -12v24M0 -12v24M9 -12v24" stroke="#ffd6df" stroke-width="3"/></g>
    <g fill="#fff"><ellipse cx="78" cy="76" rx="4" ry="2" transform="rotate(30 78 76)"/><ellipse cx="116" cy="70" rx="4" ry="2"/><ellipse cx="124" cy="100" rx="4" ry="2" transform="rotate(-40 124 100)"/><ellipse cx="86" cy="108" rx="4" ry="2" transform="rotate(60 86 108)"/><ellipse cx="108" cy="110" rx="3.5" ry="1.8"/></g>
    <g transform="translate(160 88) rotate(160)"><ellipse rx="14" ry="5.5" fill="#9a4f22"/><circle cx="15" cy="-1" r="5.4" fill="#9a4f22"/><rect x="18" y="-3" width="8" height="4.4" rx="2.2" fill="#9a4f22"/><ellipse cx="14" cy="4.5" rx="2.6" ry="5" fill="#5c2c12"/><path d="M-14 0q-7 -2 -9 4" stroke="#9a4f22" stroke-width="2.6" stroke-linecap="round" fill="none"/><rect x="7" y="-5.5" width="2.6" height="11" fill="#ff0068"/></g>`,
  // perro hundiéndose en la lava
  'lava-rush': `
    <defs>
      ${dogDefs('d3')}
      <linearGradient id="sky3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b1d2c"/><stop offset="1" stop-color="#e0643a"/></linearGradient>
      <linearGradient id="lava" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd23f"/><stop offset=".25" stop-color="#ff8a1f"/><stop offset="1" stop-color="#b52a0a"/></linearGradient>
    </defs>
    <rect width="260" height="130" fill="url(#sky3)"/><ellipse cx="130" cy="92" rx="140" ry="40" fill="#ffb347" opacity=".22"/>
    <rect x="16" y="30" width="40" height="100" fill="#6b3a3a"/><rect x="200" y="22" width="44" height="110" fill="#6b3a3a"/><rect x="62" y="52" width="30" height="80" fill="#7d4545"/>
    ${dog(86, 68, 0.7, -24, 'd3', false)}
    <path d="M0 86 Q22 76 44 86 T88 86 T132 86 T176 86 T220 86 T264 86 V130 H0Z" fill="url(#lava)"/>
    <path d="M0 86 Q22 76 44 86 T88 86 T132 86 T176 86 T220 86 T264 86" stroke="#fff1a8" stroke-width="2.5" fill="none"/>
    <circle cx="100" cy="74" r="4" fill="#ffb347"/><circle cx="162" cy="70" r="3" fill="#ffb347"/><circle cx="68" cy="68" r="2.5" fill="#ffd27a"/>
    <circle cx="130" cy="104" r="5" fill="#ffd23f" opacity=".7"/><circle cx="50" cy="110" r="4" fill="#ffd23f" opacity=".6"/><circle cx="196" cy="108" r="6" fill="#ffd23f" opacity=".6"/>
    <path d="M168 70 q-4-10 2-16 q2 8 8 6 q-2 6-2 10z" fill="#ff8a1f"/>`,
};

export const cardArt = (id) =>
  SCENES[id] ? `<svg class="card-art" viewBox="0 0 260 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[id]}</svg>` : '';
