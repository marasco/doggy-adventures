// La voz de doggy: un cantante sintetizado con formantes (filtros que imitan la boca), con vibrato, consonantes y ladridos.
// Cada sílaba tiene una nota, vocales (a e i o u) que se deslizan entre sí y una consonante de arranque.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// formantes de una voz masculina clara: [F1, F2, F3]
const FORM = { a: [800, 1150, 2900], e: [420, 1750, 2600], i: [290, 2150, 2950], o: [470, 830, 2800], u: [330, 720, 2700] };
const GAIN = [1, 0.62, 0.32];
const Q = [7, 10, 13];

export function createVoice(ctx, out, noiseBuf) {
  const bus = ctx.createGain();
  bus.gain.value = 3.4;
  // un poquito de brillo y de "aire" alrededor de la voz
  const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 3500; air.gain.value = 3;
  bus.connect(air); air.connect(out);

  const burst = (at, dur, vol, type, freq) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; if (type === 'bandpass') f.Q.value = 1.2;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(at, Math.random() * 0.4); s.stop(at + dur + 0.02);
  };

  function bark(at, f0, vol = 0.5) {
    // un ladrido: voz áspera que cae de tono, con la boca pasando de "a" a "o"
    const dur = 0.22;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = o2.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.5, at); o.frequency.exponentialRampToValueAtTime(f0 * 0.75, at + dur);
    o2.frequency.setValueAtTime(f0 * 1.51, at); o2.frequency.exponentialRampToValueAtTime(f0 * 0.76, at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const mix = ctx.createGain(); mix.gain.value = 0.5;
    o.connect(mix); o2.connect(mix);
    for (let k = 0; k < 3; k++) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = Q[k];
      bp.frequency.setValueAtTime(FORM.a[k], at); bp.frequency.linearRampToValueAtTime(FORM.o[k], at + dur);
      const fg = ctx.createGain(); fg.gain.value = GAIN[k];
      mix.connect(bp); bp.connect(fg); fg.connect(g);
    }
    g.connect(bus);
    o.start(at); o2.start(at); o.stop(at + dur + 0.05); o2.stop(at + dur + 0.05);
    burst(at, 0.05, 0.18, 'bandpass', 1500);
  }

  return {
    sing({ midi, at, dur, vowels, cons, bark: isBark }) {
      const f = hz(midi);
      if (isBark) { bark(at, f, 0.55); return; }
      const lead = cons === 'plos' ? 0.03 : cons === 'fric' ? 0.06 : cons === 'nas' ? 0.04 : 0;
      const t = at + lead;
      const len = Math.max(0.1, dur - lead);
      // fuente: dos sierras apenas desafinadas, con un deslizamiento de afinación al entrar y vibrato
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      o1.type = o2.type = 'sawtooth';
      o1.detune.value = -7; o2.detune.value = 7;
      for (const o of [o1, o2]) { o.frequency.setValueAtTime(f * 0.95, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); }
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.3;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(len > 0.35 ? 28 : 8, t + Math.min(0.35, len));
      lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
      const src = ctx.createGain(); src.gain.value = 0.5;
      o1.connect(src); o2.connect(src);
      const amp = ctx.createGain();
      const peak = 0.33;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(peak, t + 0.035);
      amp.gain.setValueAtTime(peak * 0.9, t + Math.max(0.05, len - 0.07));
      amp.gain.linearRampToValueAtTime(0.0001, t + len);
      // la boca: tres filtros que se mueven de una vocal a la siguiente
      const seq = vowels.length ? vowels : ['a'];
      for (let k = 0; k < 3; k++) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = Q[k];
        const first = cons === 'nas' ? FORM.u[k] : FORM[seq[0]][k];
        bp.frequency.setValueAtTime(first, t);
        seq.forEach((v, j) => bp.frequency.setTargetAtTime(FORM[v][k], t + (cons === 'nas' ? 0.05 : 0) + (len * 0.8 * j) / seq.length, 0.045));
        const fg = ctx.createGain(); fg.gain.value = GAIN[k];
        src.connect(bp); bp.connect(fg); fg.connect(amp);
      }
      amp.connect(bus);
      lfo.start(t); o1.start(t); o2.start(t);
      const end = t + len + 0.05;
      lfo.stop(end); o1.stop(end); o2.stop(end);
      // consonantes
      if (cons === 'plos') burst(at, 0.04, 0.3, 'bandpass', 1700);
      else if (cons === 'fric') burst(at, 0.09, 0.22, 'highpass', 5200);
      // un soplido de aire al principio de las notas largas
      if (len > 0.3) burst(t, 0.12, 0.05, 'highpass', 3000);
    },
  };
}
