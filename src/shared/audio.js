import barkUrl from '../assets/sounds/ladrido1.mp3';
import catUrl from '../assets/sounds/gatito1.mp3';
import { settings } from './settings.js';

// Sonido con Web Audio: los efectos y la música se sintetizan; solo el ladrido y el maullido son archivos mp3 (src/assets/sounds). El AudioContext se crea en el primer gesto del usuario.
const TRACKS = {
  // ciudad: tranquila pero con ritmo, do mayor (do – sol – la menor – fa)
  city: {
    tempo: 0.28,
    gain: 0.22,
    bass: [131, 0, 196, 0, 98, 0, 147, 0, 110, 0, 165, 0, 87, 0, 130, 0], // fundamental y quinta en cada compás
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 3.5,
    bassAttack: 0.02,
    mel: [523, 659, 784, 659, 523, 659, 784, 0, 587, 784, 880, 784, 587, 784, 988, 0, 659, 880, 784, 659, 523, 659, 880, 0, 523, 698, 880, 698, 523, 587, 659, 0],
    melType: 'triangle',
    melVol: 0.19,
    melLen: 2,
    melAttack: 0.01,
    pad: [[262, 330, 392], [196, 247, 294], [220, 262, 330], [175, 220, 262]], // un acorde por compás
    padVol: 0.06,
    perc: 0.05, // golpecito suave de ritmo
  },
  // cuerda floja: liviana y alegre, sol mayor (sol – mi menor – do – re)
  rope: {
    tempo: 0.24,
    gain: 0.22,
    bass: [98, 0, 147, 0, 82, 0, 123, 0, 131, 0, 196, 0, 73, 0, 110, 0], // fundamental y quinta en cada compás
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 3.5,
    bassAttack: 0.02,
    mel: [784, 880, 784, 659, 587, 659, 784, 0, 659, 784, 988, 784, 659, 784, 659, 0, 659, 784, 1047, 784, 659, 523, 659, 0, 740, 880, 740, 587, 740, 880, 740, 0],
    melType: 'triangle',
    melVol: 0.19,
    melLen: 2,
    melAttack: 0.01,
    pad: [[196, 247, 294], [165, 196, 247], [262, 330, 392], [147, 185, 220]], // un acorde por compás
    padVol: 0.06,
    perc: 0.05, // golpecito suave de ritmo
  },
  // lava: con pulso y algo de tensión, la menor (la menor – fa – do – sol)
  lava: {
    tempo: 0.3,
    gain: 0.21,
    bass: [110, 0, 165, 0, 87, 0, 130, 0, 131, 0, 196, 0, 98, 0, 147, 0], // fundamental y quinta en cada compás
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 3.5,
    bassAttack: 0.02,
    mel: [659, 784, 659, 587, 659, 784, 880, 0, 698, 880, 698, 523, 587, 698, 880, 0, 784, 659, 523, 659, 784, 1047, 784, 0, 587, 784, 988, 784, 587, 659, 587, 0],
    melType: 'triangle',
    melVol: 0.17,
    melLen: 2,
    melAttack: 0.01,
    pad: [[220, 262, 330], [175, 220, 262], [262, 330, 392], [196, 247, 294]], // un acorde por compás
    padVol: 0.06,
    perc: 0.05, // golpecito suave de ritmo
  },
  // mar: fluido, con movimiento, re (re – do – sol – re)
  sea: {
    tempo: 0.34,
    gain: 0.22,
    bass: [73, 0, 110, 0, 65, 0, 98, 0, 98, 0, 147, 0, 73, 0, 110, 0], // fundamental y quinta en cada compás
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 3.5,
    bassAttack: 0.02,
    mel: [740, 880, 740, 587, 740, 880, 740, 0, 784, 659, 523, 659, 784, 659, 523, 0, 784, 988, 784, 587, 784, 988, 784, 0, 880, 740, 587, 740, 880, 740, 587, 0],
    melType: 'triangle',
    melVol: 0.19,
    melLen: 2,
    melAttack: 0.01,
    pad: [[147, 185, 220], [262, 330, 392], [196, 247, 294], [147, 185, 220]], // un acorde por compás
    padVol: 0.06,
    perc: 0.05, // golpecito suave de ritmo
  },
  // rompecabezas: amable y concentrada, fa mayor (fa – re menor – si bemol – do)
  puzzle: {
    tempo: 0.34,
    gain: 0.22,
    bass: [87, 0, 87, 0, 73, 0, 73, 0, 58, 0, 87, 0, 65, 0, 98, 0], // fundamental y quinta en cada compás
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 3.5,
    bassAttack: 0.02,
    mel: [698, 880, 1047, 880, 698, 880, 784, 0, 587, 698, 880, 698, 587, 698, 659, 0, 698, 932, 1047, 932, 698, 784, 698, 0, 784, 1047, 1047, 784, 659, 784, 880, 0],
    melType: 'sine',
    melVol: 0.2,
    melLen: 2,
    melAttack: 0.01,
    pad: [[175, 220, 262], [147, 175, 220], [117, 147, 175], [131, 165, 196]], // un acorde por compás
    padVol: 0.06,
    perc: 0.04,
  },
  // laberinto: juguetón y con ritmo, re menor (re menor – si bemol – do – la)
  maze: {
    tempo: 0.2,
    gain: 0.2,
    bass: [73, 0, 73, 0, 58, 0, 58, 0, 65, 0, 65, 0, 55, 0, 82, 0], // fundamental en cada compás
    bassType: 'triangle',
    bassVol: 0.4,
    bassLen: 1.6,
    bassAttack: 0.01,
    mel: [587, 0, 698, 880, 698, 0, 587, 0, 466, 0, 587, 698, 587, 0, 466, 0, 523, 0, 659, 784, 659, 0, 523, 0, 440, 523, 659, 523, 440, 0, 659, 0],
    melType: 'square',
    melVol: 0.09,
    melLen: 1.1,
    melAttack: 0.005,
    pad: [[147, 175, 220], [117, 147, 175], [131, 165, 196], [110, 138, 165]],
    padVol: 0.045,
    perc: 0.05,
  },
  // casa: curioso y suave, sol mayor (sol – mi menor – do – re) con un toque de pizzicato
  house: {
    tempo: 0.26,
    gain: 0.21,
    bass: [98, 0, 98, 0, 82, 0, 82, 0, 131, 0, 131, 0, 73, 0, 110, 0],
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 2.4,
    bassAttack: 0.01,
    mel: [784, 0, 988, 784, 0, 659, 0, 0, 659, 0, 784, 659, 0, 494, 0, 0, 523, 0, 659, 784, 0, 659, 0, 0, 587, 740, 587, 494, 0, 587, 0, 0],
    melType: 'triangle',
    melVol: 0.2,
    melLen: 1.2,
    melAttack: 0.005,
    pad: [[196, 247, 294], [165, 196, 247], [131, 165, 196], [147, 185, 220]],
    padVol: 0.05,
    perc: 0.04,
  },
  // escondidas: sigiloso y de noche, la menor con pizzicato suave
  hide: {
    tempo: 0.3,
    gain: 0.2,
    bass: [110, 0, 0, 110, 0, 0, 131, 0, 0, 131, 0, 0, 98, 0, 0, 98, 0, 0, 82, 0, 0, 82, 0, 0],
    bassType: 'sine',
    bassVol: 0.5,
    bassLen: 2.2,
    bassAttack: 0.01,
    mel: [0, 0, 440, 0, 0, 0, 523, 0, 0, 0, 440, 0, 0, 0, 392, 0, 0, 0, 330, 0, 0, 0, 392, 0, 0, 0, 440, 0, 0, 0, 0, 0],
    melType: 'triangle',
    melVol: 0.17,
    melLen: 0.9,
    melAttack: 0.005,
    pad: [[220, 262, 330], [196, 247, 294], [165, 196, 247], [175, 220, 262]],
    padVol: 0.04,
    perc: 0.03,
  },
  // parkour: rápido y enérgico, la menor con bajo marcado (la – fa – sol – mi)
  parkour: {
    tempo: 0.16,
    gain: 0.22,
    bass: [110, 110, 0, 110, 110, 0, 110, 0, 87, 87, 0, 87, 87, 0, 87, 0, 98, 98, 0, 98, 98, 0, 98, 0, 82, 82, 0, 82, 82, 0, 123, 0],
    bassType: 'sawtooth',
    bassVol: 0.22,
    bassLen: 1.1,
    bassAttack: 0.005,
    mel: [880, 0, 784, 0, 659, 0, 784, 880, 0, 698, 0, 880, 0, 1047, 880, 0, 784, 0, 988, 0, 784, 0, 587, 784, 0, 659, 0, 740, 0, 988, 0, 0],
    melType: 'square',
    melVol: 0.1,
    melLen: 0.8,
    melAttack: 0.004,
    pad: [[220, 262, 330], [175, 220, 262], [196, 247, 294], [165, 208, 247]],
    padVol: 0.04,
    perc: 0.08,
  },
  // super doggy: alegre y saltarín, en do mayor (do – la menor – fa – sol)
  super: {
    tempo: 0.15,
    gain: 0.2,
    bass: [131, 0, 196, 0, 131, 0, 196, 0, 110, 0, 165, 0, 110, 0, 165, 0, 87, 0, 131, 0, 87, 0, 131, 0, 98, 0, 147, 0, 98, 0, 147, 0],
    bassType: 'triangle',
    bassVol: 0.4,
    bassLen: 1.2,
    bassAttack: 0.005,
    mel: [659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 392, 0, 0, 0, 0, 0, 440, 0, 523, 0, 440, 0, 392, 0, 330, 0, 392, 440, 0, 523, 440, 0],
    melType: 'square',
    melVol: 0.1,
    melLen: 0.7,
    melAttack: 0.004,
    pad: [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]],
    padVol: 0.035,
    perc: 0.05,
  },
  // doggy turbo: rápido y brillante, en la mayor con bajo en corcheas
  turbo: {
    tempo: 0.12,
    gain: 0.21,
    bass: [110, 110, 165, 110, 110, 165, 110, 165, 147, 147, 220, 147, 147, 220, 147, 220, 131, 131, 196, 131, 131, 196, 131, 196, 165, 165, 247, 165, 165, 247, 165, 247],
    bassType: 'sawtooth',
    bassVol: 0.2,
    bassLen: 0.9,
    bassAttack: 0.004,
    mel: [880, 0, 988, 1109, 0, 988, 880, 0, 740, 0, 880, 988, 0, 880, 740, 0, 784, 0, 880, 988, 0, 880, 784, 0, 659, 0, 740, 784, 0, 988, 880, 0],
    melType: 'square',
    melVol: 0.1,
    melLen: 0.7,
    melAttack: 0.003,
    pad: [[220, 277, 330], [294, 370, 440], [262, 330, 392], [330, 415, 494]],
    padVol: 0.035,
    perc: 0.09,
  },
  // penales: tribuna alegre, marcha en do mayor
  penales: {
    tempo: 0.19,
    gain: 0.16,
    bass: [131, 0, 131, 0, 196, 0, 196, 0, 175, 0, 175, 0, 196, 0, 147, 0],
    bassType: 'triangle',
    bassVol: 0.4,
    bassLen: 1.2,
    mel: [523, 0, 523, 659, 784, 0, 659, 0, 698, 0, 698, 880, 784, 0, 659, 0, 523, 0, 587, 659, 698, 0, 587, 0, 659, 0, 587, 523, 587, 0, 0, 0],
    melType: 'square',
    melVol: 0.08,
    melLen: 0.7,
    pad: [[262, 330, 392], [349, 440, 523], [262, 330, 392], [392, 494, 587]],
    padVol: 0.04,
    perc: 0.08,
  },
  // fútbol: marcha de cancha, rápida y alegre (sol mayor)
  futbol: {
    tempo: 0.17,
    gain: 0.15,
    bass: [98, 0, 98, 0, 147, 0, 147, 0, 131, 0, 131, 0, 147, 0, 123, 0],
    bassType: 'triangle',
    bassVol: 0.4,
    bassLen: 1.1,
    mel: [784, 0, 784, 988, 1175, 0, 988, 0, 1047, 0, 1047, 1319, 1175, 0, 988, 0, 784, 0, 880, 988, 1047, 0, 880, 0, 988, 0, 880, 784, 880, 0, 0, 0],
    melType: 'square',
    melVol: 0.07,
    melLen: 0.7,
    pad: [[196, 247, 294], [262, 330, 392], [196, 247, 294], [294, 370, 440]],
    padVol: 0.04,
    perc: 0.08,
  },
  // flappy dog: saltarín y alegre, do mayor (do – fa – sol – la menor)
  flappy: {
    tempo: 0.2,
    gain: 0.17,
    bass: [131, 0, 131, 0, 175, 0, 175, 0, 196, 0, 196, 0, 110, 0, 165, 0],
    bassType: 'triangle',
    bassVol: 0.4,
    bassLen: 1.2,
    mel: [784, 988, 1047, 988, 784, 0, 659, 0, 698, 880, 1047, 880, 698, 0, 587, 0, 784, 988, 1175, 988, 784, 0, 659, 784, 880, 1047, 880, 659, 784, 0, 0, 0],
    melType: 'square',
    melVol: 0.06,
    melLen: 0.8,
    pad: [[262, 330, 392], [175, 220, 262], [196, 247, 294], [220, 262, 330]],
    padVol: 0.04,
    perc: 0.05,
  },
  // lluvia de hamburguesas: festivo y saltarín, fa mayor (fa – re menor – sib – do)
  burger: {
    tempo: 0.19,
    gain: 0.17,
    bass: [175, 0, 175, 0, 147, 0, 147, 0, 117, 0, 117, 0, 131, 0, 165, 0],
    bassType: 'triangle',
    bassVol: 0.42,
    bassLen: 1.1,
    mel: [698, 880, 1047, 880, 698, 0, 784, 0, 587, 698, 880, 698, 587, 0, 659, 0, 698, 932, 1175, 932, 698, 0, 784, 880, 1047, 880, 784, 659, 698, 0, 0, 0],
    melType: 'square',
    melVol: 0.055,
    melLen: 0.75,
    pad: [[175, 220, 262], [147, 175, 220], [233, 294, 349], [131, 165, 196]],
    padVol: 0.04,
    perc: 0.06,
  },
  // menú: amable y con un poco de ritmo (do – la menor – fa – sol)
  menu: {
    tempo: 0.32,
    gain: 0.26,
    bass: [131, 0, 196, 0, 110, 0, 165, 0, 87, 0, 130, 0, 98, 0, 147, 0], // fundamental y quinta en cada compás
    bassType: 'sine',
    bassVol: 0.45,
    bassLen: 3.5,
    bassAttack: 0.02,
    mel: [659, 784, 880, 784, 659, 784, 659, 0, 659, 587, 523, 587, 659, 523, 587, 0, 698, 784, 880, 784, 698, 784, 659, 0, 587, 784, 659, 587, 523, 587, 659, 0],
    melType: 'sine',
    melVol: 0.21,
    melLen: 2,
    melAttack: 0.01,
    pad: [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]], // un acorde por compás
    padVol: 0.06,
    perc: 0.05, // golpecito suave de ritmo
  },
};

// track: 'city' | 'rope' | 'lava' | 'menu' | 'sea' | 'puzzle' | 'maze' | 'house' | 'hide' | 'parkour' | 'super' | 'turbo'
export function createAudio(track = 'city') {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = settings.muted(); // el sonido es global: lo manda la palanca de configuración
  const unsub = settings.subscribe((st) => {
    muted = st.muted;
    if (master) master.gain.value = muted ? 0 : 0.6;
  });
  let musicTimer = 0;
  let nextNote = 0;
  let step = 0;

  // mp3 decodificados (si todavía no cargaron, suena el sonido sintetizado de respaldo)
  const samples = {};
  function loadSamples(c) {
    for (const [name, url] of [['bark', barkUrl], ['cat', catUrl]]) {
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((buf) => c.decodeAudioData(buf))
        .then((decoded) => {
          if (ctx === c) samples[name] = decoded;
        })
        .catch(() => {});
    }
  }
  function sample(name, { delay = 0, rate = 1, vol = 1 } = {}) {
    if (!samples[name]) return false;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = samples[name];
    src.playbackRate.value = rate;
    g.gain.value = vol;
    src.connect(g).connect(master);
    src.start(ctx.currentTime + delay);
    return true;
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = (TRACKS[track] || TRACKS.city).gain ?? 0.16;
      musicGain.connect(master);
      loadSamples(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {}); // si se cierra mientras espera el gesto, no es un error
    return true;
  }

  function tone({ type = 'square', from, to = from, dur = 0.15, vol = 0.3, delay = 0, dest, attack = 0 }) {
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t0 + dur);
    if (attack > 0) {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + attack); // entrada suave (sin "click")
    } else g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(dest || master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.1, vol = 0.3, freq = 800, delay = 0 }) {
    const t0 = ctx.currentTime + delay;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t0);
  }

  // "guau": diente de sierra con barrido de tono, pasado por un filtro que se abre
  function bark(delay = 0, pitch = 1) {
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(330 * pitch, t0);
    o.frequency.exponentialRampToValueAtTime(170 * pitch, t0 + 0.16);
    f.type = 'bandpass';
    f.Q.value = 4;
    f.frequency.setValueAtTime(600, t0);
    f.frequency.exponentialRampToValueAtTime(1400, t0 + 0.08);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
    o.connect(f).connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + 0.22);
  }

  // música: bajo + melodía corta en loop, agendada con adelanto
  const TR = TRACKS[track] || TRACKS.city;
  const { bass: BASS, mel: MEL, tempo: TEMPO } = TR;
  function scheduleMusic() {
    while (nextNote < ctx.currentTime + 0.5) {
      const d = Math.max(0, nextNote - ctx.currentTime);
      if (step % 2 === 0) {
        const b = BASS[(step / 2) % BASS.length];
        if (b) tone({ type: TR.bassType || 'triangle', from: b, dur: TEMPO * (TR.bassLen || 1.8), vol: TR.bassVol ?? 0.5, delay: d, dest: musicGain, attack: TR.bassAttack || 0 });
      }
      const m = MEL[step % MEL.length];
      if (m) tone({ type: TR.melType || 'square', from: m, dur: TEMPO * (TR.melLen || 0.8), vol: TR.melVol ?? 0.18, delay: d, dest: musicGain, attack: TR.melAttack || 0 });
      if (TR.perc && step % 2 === 0) noise({ dur: 0.05, vol: TR.perc * (step % 8 === 0 ? 1.6 : 1), freq: 6500, delay: d });
      if (TR.pad && step % 8 === 0) {
        const chord = TR.pad[(step / 8) % TR.pad.length];
        for (const f of chord) tone({ type: 'sine', from: f, dur: TEMPO * 8.5, vol: TR.padVol ?? 0.07, delay: d, dest: musicGain, attack: 1.2 });
      }
      step++;
      nextNote += TEMPO;
    }
  }

  let chompFlip = false;
  const sfx = {
    swim: () => {
      noise({ dur: 0.18, vol: 0.22, freq: 1100 });
      tone({ type: 'sine', from: 300, to: 520, dur: 0.14, vol: 0.18 });
    },
    bite: () => {
      noise({ dur: 0.22, vol: 0.6, freq: 700 });
      tone({ type: 'sawtooth', from: 220, to: 60, dur: 0.25, vol: 0.35 });
    },
    boom: () => {
      noise({ dur: 0.55, vol: 0.9, freq: 450 });
      tone({ type: 'sawtooth', from: 140, to: 35, dur: 0.5, vol: 0.5 });
    },
    pick: () => tone({ type: 'sine', from: 520, to: 880, dur: 0.12, vol: 0.28 }),
    drop: () => {
      noise({ dur: 0.07, vol: 0.35, freq: 700 });
      tone({ type: 'sine', from: 260, to: 150, dur: 0.1, vol: 0.3 });
    },
    snap: () => {
      tone({ type: 'triangle', from: 880, dur: 0.1, vol: 0.32 });
      tone({ type: 'triangle', from: 1319, dur: 0.22, vol: 0.28, delay: 0.07 });
    },
    nope: () => {
      tone({ type: 'sawtooth', from: 220, to: 110, dur: 0.25, vol: 0.22 });
      tone({ type: 'square', from: 160, to: 90, dur: 0.22, vol: 0.12, delay: 0.04 });
    },
    click: () => {
      tone({ type: 'square', from: 660, to: 880, dur: 0.07, vol: 0.18 });
      tone({ type: 'square', from: 990, dur: 0.09, vol: 0.14, delay: 0.06 });
    },
    hover: () => tone({ type: 'triangle', from: 520, to: 620, dur: 0.06, vol: 0.12 }),
    jump: () => tone({ type: 'square', from: 280, to: 640, dur: 0.16, vol: 0.2 }),
    flap: () => { tone({ type: 'square', from: 360, to: 760, dur: 0.1, vol: 0.14 }); noise({ dur: 0.07, vol: 0.12, freq: 1800 }); },
    munch: () => { noise({ dur: 0.06, vol: 0.3, freq: 900 }); tone({ type: 'square', from: 420, to: 260, dur: 0.07, vol: 0.14 }); tone({ type: 'square', from: 640, dur: 0.1, vol: 0.12, delay: 0.06 }); },
    golden: () => [784, 988, 1319, 1568].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.12, vol: 0.15, delay: i * 0.06 })),
    splat: () => { noise({ dur: 0.1, vol: 0.4, freq: 500 }); tone({ type: 'sine', from: 220, to: 90, dur: 0.14, vol: 0.28 }); },
    fuse: () => noise({ dur: 0.05, vol: 0.05, freq: 5000 }),
    point: () => { tone({ type: 'square', from: 880, dur: 0.07, vol: 0.14 }); tone({ type: 'square', from: 1320, dur: 0.12, vol: 0.14, delay: 0.07 }); },
    land: () => {
      noise({ dur: 0.09, vol: 0.5, freq: 500 });
      tone({ type: 'sine', from: 140, to: 70, dur: 0.1, vol: 0.4 });
    },
    coin: () => {
      tone({ type: 'square', from: 988, dur: 0.06, vol: 0.18 });
      tone({ type: 'square', from: 1319, dur: 0.16, vol: 0.18, delay: 0.06 });
    },
    // quejido corto al tropezar
    yelp: () => {
      tone({ type: 'sawtooth', from: 800, to: 380, dur: 0.14, vol: 0.28 });
      noise({ dur: 0.08, vol: 0.3, freq: 700 });
    },
    // miau: sube y baja
    meow: () => {
      tone({ type: 'triangle', from: 500, to: 950, dur: 0.14, vol: 0.3 });
      tone({ type: 'triangle', from: 950, to: 430, dur: 0.24, vol: 0.3, delay: 0.14 });
    },
    bone: () => {
      tone({ type: 'square', from: 880, dur: 0.07, vol: 0.18 });
      tone({ type: 'square', from: 1320, dur: 0.14, vol: 0.18, delay: 0.07 });
    },
    step: () => noise({ dur: 0.03, vol: 0.12, freq: 1800 }),
    // al caerse: tres ladridos, cada vez más lastimeros
    // el perro pierde: un ladrido (con el archivo; si no cargó, uno sintetizado)
    fall: () => {
      if (!sample('bark')) bark(0, 1);
    },
    // el gato gordo se acerca mucho: aviso
    gatito: () => {
      if (!sample('cat', { vol: 1 })) sfx.meow();
    },
    // laberinto: comer un huesito (dos notas que se alternan), hueso grande, comerse un gato
    chomp: () => {
      chompFlip = !chompFlip;
      tone({ type: 'square', from: chompFlip ? 330 : 440, to: chompFlip ? 440 : 330, dur: 0.07, vol: 0.14 });
    },
    power: () => [330, 440, 554, 740].forEach((f, i) => tone({ type: 'square', from: f, to: f * 1.2, dur: 0.1, vol: 0.18, delay: i * 0.07 })),
    eatcat: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.08, vol: 0.2, delay: i * 0.05 })),
    caught: () => {
      [660, 600, 540, 480, 420, 360, 300, 240].forEach((f, i) => tone({ type: 'triangle', from: f, to: f * 0.8, dur: 0.14, vol: 0.32, delay: i * 0.11 }));
      if (!sample('bark')) bark(0.9, 1);
    },
    // casa: tirón de tela al morder, y el almohadón que se rompe
    tug: () => {
      noise({ dur: 0.12, vol: 0.35, freq: 2200 });
      tone({ type: 'sawtooth', from: 180, to: 120, dur: 0.1, vol: 0.18 });
    },
    rip: () => {
      noise({ dur: 0.5, vol: 0.6, freq: 1800 });
      noise({ dur: 0.3, vol: 0.4, freq: 5000, delay: 0.05 });
      [392, 523, 659, 784].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.12, vol: 0.2, delay: 0.1 + i * 0.07 }));
    },
    // fútbol: silbato, patada y grito de gol
    whistle: () => {
      tone({ type: 'sine', from: 2900, to: 3100, dur: 0.16, vol: 0.16 });
      tone({ type: 'sine', from: 3100, to: 2850, dur: 0.22, vol: 0.16, delay: 0.17 });
    },
    kick: () => {
      noise({ dur: 0.06, vol: 0.55, freq: 900 });
      tone({ type: 'sine', from: 190, to: 95, dur: 0.09, vol: 0.4 });
    },
    cheer: () => {
      noise({ dur: 0.9, vol: 0.28, freq: 2600 });
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.14, vol: 0.14, delay: i * 0.09 }));
      bark(0.3); bark(0.55, 1.2);
    },
    record: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.18, vol: 0.2, delay: 0.9 + i * 0.1 })),
    gameover: () => [392, 330, 262, 196].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.3, vol: 0.4, delay: i * 0.25 })),
    win: () => {
      [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.2, vol: 0.2, delay: i * 0.12 }));
      bark(0.55);
      bark(0.8, 1.15);
    },
  };

  return {
    // llamar desde un gesto del usuario (tecla / toque)
    unlock: ensure,
    play(name) {
      if (muted || !ensure()) return;
      sfx[name]?.();
    },
    startMusic() {
      if (!ensure() || musicTimer) return;
      nextNote = ctx.currentTime + 0.05;
      musicTimer = setInterval(scheduleMusic, 120);
    },
    stopMusic() {
      clearInterval(musicTimer);
      musicTimer = 0;
    },
    toggleMute() {
      settings.setMuted(!muted); // avisa a todos (incluida nuestra propia suscripción)
      return muted;
    },
    isMuted: () => muted,
    isRunning: () => ctx?.state === 'running',
    dispose() {
      unsub();
      clearInterval(musicTimer);
      musicTimer = 0;
      ctx?.close().catch(() => {}); // si ya estaba cerrado, no es un error
      ctx = null;
    },
  };
}
