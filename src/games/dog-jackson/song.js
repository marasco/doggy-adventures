// La canción de Dog Jackson: un funk-pop original en mi menor a 112 BPM, sintetizado con Web Audio (sin archivos).
// Se programa por adelantado, paso a paso (semicorcheas), para que la partitura de flechas quede clavada al audio.
import { STEP, BARS, sectionAt } from './dance.js';
import { VOICE_BY_STEP } from './vocal.js';
import { createVoice } from './voice.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const ROOT = [40, 40, 36, 38]; // mi, mi, do, re (bajo)
const TRIAD = [[52, 55, 59], [52, 55, 59], [48, 52, 55], [50, 54, 57]];
const HOOK = [
  { 0: 76, 3: 74, 5: 71, 7: 67, 10: 71, 12: 74, 14: 76 },
  { 0: 79, 3: 76, 6: 74, 8: 71, 11: 74, 14: 71 },
  { 0: 72, 3: 76, 5: 79, 8: 76, 10: 72, 12: 67 },
  { 0: 74, 3: 78, 6: 81, 8: 78, 10: 74, 12: 71 },
];
const BASS_FULL = { 0: 0, 3: 0, 6: 12, 8: 0, 10: 7, 12: 0, 14: 10 };
const BASS_SPARSE = { 0: 0, 8: 0, 11: 0 };

const KICK = { cuenta: [0, 8], intro: [0, 6, 10], estrofa: [0, 3, 10], estribillo: [0, 3, 6, 10], estrofa2: [0, 3, 10], puente: [0], final: [0, 3, 6, 8, 10], cierre: [0, 3, 6, 10] };
const SNARE = { intro: [4, 12], estrofa: [4, 12], estribillo: [4, 12], estrofa2: [4, 12], puente: [], final: [4, 12], cierre: [4, 12] };

export function createSong(ctx, out) {
  // ruido para platillos y redoblante
  const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const tone = ({ type = 'sine', f, to, at, dur, vol = 0.2, attack = 0.004, lp = 0, decay = false }) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    if (decay) g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    else { g.gain.setValueAtTime(vol, at + Math.max(attack, dur - 0.03)); g.gain.linearRampToValueAtTime(0.0001, at + dur); }
    let node = o;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); node = fl; }
    node.connect(g); g.connect(out);
    o.start(at); o.stop(at + dur + 0.05);
  };
  const noise = ({ at, dur, vol = 0.2, hp = 0, bp = 0 }) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = nb;
    const fl = ctx.createBiquadFilter();
    if (bp) { fl.type = 'bandpass'; fl.frequency.value = bp; } else { fl.type = 'highpass'; fl.frequency.value = hp || 6000; }
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(fl); fl.connect(g); g.connect(out);
    s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.02);
  };
  const kick = (at, v = 0.9) => tone({ type: 'sine', f: 150, to: 42, at, dur: 0.16, vol: v, decay: true, attack: 0.002 });
  const snare = (at, v = 0.45) => { noise({ at, dur: 0.15, vol: v, bp: 1900 }); tone({ type: 'triangle', f: 200, to: 120, at, dur: 0.09, vol: v * 0.5, decay: true, attack: 0.002 }); };
  const hat = (at, v = 0.14, open = false) => noise({ at, dur: open ? 0.16 : 0.035, vol: v, hp: 7500 });
  const crash = (at) => noise({ at, dur: 1.2, vol: 0.22, hp: 5200 });

  const voice = createVoice(ctx, out, nb);
  let next = 0;
  function playStep(step, at) {
    const bar = Math.floor(step / 16), s = step % 16;
    for (const e of VOICE_BY_STEP.get(step) || []) voice.sing({ ...e, at, dur: e.len * STEP });
    const sec = sectionAt(bar).name;
    const prog = bar % 4;
    const root = ROOT[prog];
    // --- batería ---
    if (KICK[sec].includes(s)) kick(at, sec === 'puente' ? 0.7 : 0.9);
    if (SNARE[sec]?.includes(s)) { snare(at); if (sec === 'estribillo' || sec === 'final') noise({ at, dur: 0.1, vol: 0.18, bp: 1100 }); }
    if (sec === 'cuenta') { if (s % 4 === 0) hat(at, 0.2); }
    else if (sec === 'estribillo' || sec === 'final') hat(at, s % 2 === 0 ? 0.15 : 0.07, s === 14);
    else if (sec === 'puente') { if (s % 4 === 0) hat(at, 0.1); }
    else if (sec === 'cierre') { if (s % 2 === 0) hat(at, 0.13); }
    else { if (s % 2 === 0) hat(at, 0.13, s === 14); if (s === 15 && sec !== 'intro') snare(at, 0.1); }
    if (s === 0 && (sec === 'estribillo' || sec === 'final') && bar % 4 === (sectionAt(bar).from % 4)) crash(at);
    if (sec === 'puente') {
      if (bar === 33) { if (s % 2 === 0 || bar === 33) snare(at, 0.18 + (s / 16) * 0.4); }
      else if (bar === 32 && s >= 8 && s % 2 === 0) snare(at, 0.2 + ((s - 8) / 8) * 0.25);
    }
    if (bar === 42 && s === 0) crash(at);
    if (bar === 43 && s === 0) { crash(at); kick(at, 1); snare(at, 0.6); }
    // --- bajo ---
    if (bar >= 1 && sec !== 'cuenta' || bar === 1) {
      const pat = sec === 'puente' ? { 0: 0 } : sec === 'intro' || sec === 'cierre' ? BASS_SPARSE : BASS_FULL;
      if (bar === 43) { if (s === 0) { tone({ type: 'sawtooth', f: hz(40), at, dur: 1.6, vol: 0.34, lp: 500 }); } }
      else if (pat[s] !== undefined) {
        const len = sec === 'puente' ? STEP * 14 : STEP * 1.8;
        tone({ type: 'sawtooth', f: hz(root + pat[s]), at, dur: len, vol: 0.3, lp: 650, attack: 0.006 });
        tone({ type: 'sine', f: hz(root + pat[s]), at, dur: len, vol: 0.2, attack: 0.006 });
      }
    }
    // --- guitarra: golpes de acorde a contratiempo ---
    if (sec === 'estrofa' || sec === 'estribillo' || sec === 'estrofa2' || sec === 'final') {
      const hits = sec === 'estrofa' || sec === 'estrofa2' ? [2, 6, 10, 14] : [2, 3, 6, 10, 11, 14];
      if (hits.includes(s)) for (const m of TRIAD[prog]) tone({ type: 'square', f: hz(m + 12), at, dur: STEP * 0.9, vol: 0.035, lp: 2600, attack: 0.002 });
    }
    // --- piano ---
    if (sec === 'estrofa' || sec === 'estrofa2') {
      if (s % 2 === 0) {
        const tri = TRIAD[prog];
        const m = tri[[0, 1, 2, 1, 2, 1, 0, 1][s / 2]] + 12;
        tone({ type: 'triangle', f: hz(m), at, dur: 0.32, vol: 0.12, decay: true, attack: 0.003 });
        tone({ type: 'sine', f: hz(m + 12), at, dur: 0.22, vol: 0.04, decay: true, attack: 0.003 });
      }
    }
    // --- gancho del estribillo (la melodía) ---
    if (sec === 'estribillo' || sec === 'final' || (sec === 'estrofa2' && bar >= 28)) {
      const m = HOOK[prog][s];
      if (m !== undefined) {
        tone({ type: 'square', f: hz(m), at, dur: STEP * 2.2, vol: 0.06, lp: 3200, attack: 0.004 });
        tone({ type: 'triangle', f: hz(m - 12), at, dur: STEP * 2.2, vol: 0.08, attack: 0.004 });
      }
    }
    // --- colchón del puente y cierre ---
    if (sec === 'puente' && s === 0) for (const m of TRIAD[prog]) tone({ type: 'sawtooth', f: hz(m), at, dur: STEP * 15, vol: 0.03, lp: 1400, attack: 0.3 });
    if (bar === 43 && s === 0) for (const m of [52, 55, 59, 64]) tone({ type: 'square', f: hz(m), at, dur: 1.4, vol: 0.06, lp: 2400, decay: true, attack: 0.004 });
  }

  return {
    // programa todo lo que caiga antes de `until` (tiempo del AudioContext); t0 = momento en que arranca la canción
    schedule(t0, until) {
      while (next < BARS * 16) {
        const at = t0 + next * STEP;
        if (at > until) break;
        if (at >= ctx.currentTime - 0.02) playStep(next, at);
        next++;
      }
    },
    get finished() { return next >= BARS * 16; },
  };
}
