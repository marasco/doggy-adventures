import { VOICE, LINES, lyricAt, parseSyllable } from '../src/games/dog-jackson/vocal.js';
import { buildChart, createDance, press, update, summary, BPM, STEP, BARS, LENGTH, WINDOWS, FALL, sectionAt, activateFever, FEVER_LEN, GOLDEN_EVERY, PERFECT_RUN, RUN_BONUS } from '../src/games/dog-jackson/dance.js';

let ok = true;
const check = (name, cond) => { console.log((cond ? 'ok     ' : 'FALLA  ') + name); if (!cond) ok = false; };

const notes = buildChart();
check(`la canción dura ${LENGTH.toFixed(1)} s (${BARS} compases a ${BPM} BPM)`, LENGTH > 80 && LENGTH < 120);
check(`hay ${notes.length} flechas (entre 120 y 320)`, notes.length > 120 && notes.length < 320);
check('están ordenadas por tiempo', notes.every((n, i) => i === 0 || n.t >= notes[i - 1].t));
check('arrancan después de la cuenta de 2 compases', notes[0].t >= 2 * 16 * STEP - 1e-9);
check('terminan antes del final de la canción', notes[notes.length - 1].t < LENGTH);
check('usan las 4 direcciones', [0, 1, 2, 3].every((d) => notes.some((n) => n.dir === d)));
let minGap = 9, same3 = false;
for (let i = 1; i < notes.length; i++) { minGap = Math.min(minGap, notes[i].t - notes[i - 1].t); if (i > 2 && notes[i].dir === notes[i - 1].dir && notes[i].dir === notes[i - 2].dir) same3 = true; }
check(`la separación mínima es una semicorchea (${minGap.toFixed(3)} s ≥ ${STEP.toFixed(3)})`, minGap >= STEP - 1e-9);
check('nunca hay 3 flechas seguidas iguales', !same3);
const dens = (name) => { const s = notes.filter((n) => sectionAt(Math.floor(n.t / (STEP * 16))).name === name).length; const sec = [...Array(BARS).keys()].filter((b) => sectionAt(b).name === name).length; return s / sec; };
check(`la dificultad sube: estrofa ${dens('estrofa').toFixed(1)} < estribillo ${dens('estribillo').toFixed(1)} ≤ final ${dens('final').toFixed(1)} flechas por compás`, dens('estrofa') < dens('estribillo') && dens('estribillo') <= dens('final'));
check('la partitura es siempre la misma', JSON.stringify(buildChart().map((n) => [n.t, n.dir])) === JSON.stringify(notes.map((n) => [n.t, n.dir])));
check(`las flechas tardan ${FALL}s en caer y hay tiempo de cuenta (${(2 * 16 * STEP).toFixed(1)}s)`, FALL < 2 * 16 * STEP);

// ---- juego con un jugador perfecto ----
function play(offsetFn, skip = () => false) {
  const g = createDance(buildChart());
  let t = -1;
  const queue = g.notes.map((n) => ({ n, at: n.t + offsetFn(n) }));
  queue.sort((a, b) => a.at - b.at);
  let qi = 0;
  while (t < LENGTH + 2) {
    t += 1 / 120;
    while (qi < queue.length && queue[qi].at <= t) { const q = queue[qi++]; if (!skip(q.n)) { update(g, q.at); press(g, q.n.dir, q.at); } }
    update(g, t);
  }
  return g;
}
{
  const g = play(() => 0);
  check('jugador perfecto: todas perfectas, sin fallos', g.counts.perfect === notes.length && g.counts.miss === 0);
  check('jugador perfecto: calificación S', summary(g).rating === 'S');
  check('el combo llega al total', g.maxCombo === notes.length);
  check('el juego termina al final de la canción', g.done);
}
{
  const g = play((n) => 0.2);
  check('un poco tarde (0,2 s): "genial", no fallo', g.counts.great === notes.length && g.counts.miss === 0);
}
{
  const g = play((n) => 0.3);
  check('muy tarde (0,3 s): "bien"', g.counts.ok === notes.length);
}
{
  const g = createDance([{ t: 5, dir: 1, state: 'wait', judge: null, id: 0 }]);
  update(g, 5.4);
  check('una flecha sola tocada 0,45 s tarde ya es un fallo', g.counts.miss === 1 && press(g, 1, 5.45) === null && g.score === 0);
}
{
  const g = play(() => 0, (n) => n.id % 2 === 0);
  check('sin tocar la mitad: la mitad son fallos', Math.abs(g.counts.miss - Math.ceil(notes.length / 2)) <= 1 && summary(g).rating !== 'S');
  check('un fallo corta el combo', g.maxCombo < 5);
}
{
  // direcciones: tocar otra dirección no acierta
  const g = createDance(buildChart());
  const n = g.notes[0];
  update(g, n.t);
  const wrong = (n.dir + 1) % 4;
  check('tocar otra flecha no acierta (sin castigo)', press(g, wrong, n.t) === null && g.counts.miss === 0);
  check('tocar la correcta acierta', press(g, n.dir, n.t + 0.02) === 'perfect');
  check('una flecha no se puede acertar dos veces', press(g, n.dir, n.t + 0.03) === null);
  // puntaje con multiplicador
  const h = play(() => 0);
  check('el multiplicador hace que el puntaje supere flechas×300', h.score > notes.length * 300);
}
// ---- la voz ----
{
  check(`doggy canta ${VOICE.length} sílabas en ${LINES.length} frases`, VOICE.length > 100 && LINES.length > 20);
  check('todas las sílabas caen dentro de la canción y en orden', VOICE.every((e, i) => e.step >= 0 && e.step < BARS * 16 && (i === 0 || e.step >= VOICE[i - 1].step)));
  check('ninguna sílaba se pisa con la siguiente', VOICE.every((e, i) => i === 0 || VOICE[i - 1].step + VOICE[i - 1].len <= e.step));
  check('las notas están en un registro cantable (do3 a la4)', VOICE.every((e) => e.midi >= 48 && e.midi <= 72));
  check('toda sílaba tiene vocal y nota', VOICE.every((e) => e.vowels.length > 0 && Number.isFinite(e.midi) && e.text));
  check('canta en las estrofas y en los estribillos', [6, 14, 22, 34].every((b) => VOICE.some((e) => e.step >= b * 16 && e.step < (b + 1) * 16)));
  const p = parseSyllable('¡guau!');
  check('"guau" suena u-a-u con una g al principio', p.vowels.join('') === 'uau' && p.cons === 'plos');
  check('"bai" empieza con consonante explosiva y se desliza a-i', parseSyllable('bai').vowels.join('') === 'ai' && parseSyllable('bai').cons === 'plos');
  check('"que" suena "ke"', parseSyllable('Que').cons === 'plos' && parseSyllable('Que').vowels.join('') === 'e');
  const first = LINES[0];
  const during = lyricAt(first.start + 0.01);
  check('la letra en pantalla aparece antes de cantarse', lyricAt(first.start - 0.5)?.cut === 0);
  check('la letra se ilumina a medida que se canta', during && during.cut > 0 && during.cut < during.text.length + 1);
  check('al terminar la frase está toda iluminada', lyricAt(first.end - 0.2).cut === lyricAt(first.end - 0.2).text.length);
  check('no hay letra en la cuenta del principio', lyricAt(0.5) === null);
}
// ---- novedades: flechas doradas, fiebre, racha de perfectos y combo completo ----
{
  const gold = notes.filter((n) => n.golden).length;
  check(`hay ${gold} flechas doradas (1 de cada ${GOLDEN_EVERY})`, gold === Math.floor(notes.length / GOLDEN_EVERY) && gold >= 8);
  const g = play(() => 0);
  check('jugador perfecto: la racha de perfectos da premios', g.runs === Math.floor(notes.length / PERFECT_RUN) && g.bonus === g.runs * RUN_BONUS);
  check('jugador perfecto: combo completo', summary(g).fullCombo);
  const m = play(() => 0, (n) => n.id === 5);
  check('un fallo quita el combo completo', !summary(m).fullCombo);
  // la barra de fiebre: se llena, se activa y duplica los puntos
  const f = createDance(buildChart());
  check('no se puede activar la fiebre con la barra vacía', !activateFever(f, 0));
  let i = 0;
  const hit = () => { const n = f.notes[i++]; update(f, n.t); return press(f, n.dir, n.t); };
  const plain = f.notes.findIndex((n) => !n.golden);
  while (f.fever.meter < 1 && i < f.notes.length) hit();
  check(`la barra se llena con aciertos (${i} flechas)`, f.fever.meter >= 1 && f.events.some((e) => e.name === 'feverReady'));
  const t0 = f.notes[i - 1].t + 0.1;
  check('se activa la fiebre y dura ' + FEVER_LEN + ' s', activateFever(f, t0) && f.fever.active && !activateFever(f, t0));
  const twin = () => { const d = createDance(buildChart()); for (let k = 0; k < 3; k++) { const x = d.notes[k]; update(d, x.t); press(d, x.dir, x.t); } return d; };
  const A = twin(), B = twin(); B.fever.active = true; B.fever.until = 1e9;
  const x = A.notes[3]; const a0 = A.score, b0 = B.score;
  update(A, x.t); press(A, x.dir, x.t); update(B, x.t); press(B, x.dir, x.t);
  check('con fiebre los puntos valen el doble', !x.golden && B.score - b0 === 2 * (A.score - a0));
  const dg = createDance(buildChart()); const gi = dg.notes.findIndex((y) => y.golden);
  for (let k = 0; k < gi; k++) dg.notes[k].state = 'hit';
  const gn = dg.notes[gi]; const gs = dg.score; update(dg, gn.t); press(dg, gn.dir, gn.t);
  check('una flecha dorada vale el triple', dg.score - gs === 300 * 3);
  update(f, t0 + FEVER_LEN + 0.1);
  check('la fiebre se apaga sola y la barra vuelve a cero', !f.fever.active && f.fever.meter === 0 && f.events.some((e) => e.name === 'feverEnd'));
  const q = createDance(buildChart()); q.fever.meter = 0.5; const nn = q.notes[0]; update(q, nn.t + 1); 
  check('un fallo baja la barra', q.fever.meter < 0.5);
}

console.log(ok ? '\nTODO OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
