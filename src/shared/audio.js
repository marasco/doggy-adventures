import barkUrl from '../assets/sounds/ladrido1.mp3';
import catUrl from '../assets/sounds/gatito1.mp3';

// Sonido con Web Audio: los efectos y la música se sintetizan; solo el ladrido y el maullido son archivos mp3 (src/assets/sounds). El AudioContext se crea en el primer gesto del usuario.
const TRACKS = {
  // ciudad: tranquila
  city: {
    tempo: 0.2,
    bass: [110, 110, 165, 110, 147, 147, 196, 147],
    mel: [440, 0, 523, 440, 659, 0, 587, 523, 440, 0, 523, 587, 659, 587, 523, 0],
  },
  // cuerda floja: marcha de circo, más rápida
  rope: {
    tempo: 0.15,
    bass: [131, 196, 131, 196, 147, 220, 196, 196],
    mel: [523, 0, 523, 659, 784, 0, 784, 659, 587, 0, 587, 698, 880, 0, 784, 0],
  },
  // menú: alegre y tranquila, en mayor
  menu: {
    tempo: 0.24,
    gain: 0.3, // el menú suena más fuerte que la música de los juegos
    bass: [131, 131, 175, 175, 196, 196, 165, 165],
    mel: [523, 659, 784, 659, 698, 0, 880, 784, 659, 784, 988, 784, 880, 0, 784, 0],
  },
  // mar: ondulante, con aire de aventura
  sea: {
    tempo: 0.2,
    bass: [110, 110, 147, 147, 131, 131, 165, 147],
    mel: [440, 0, 523, 587, 659, 0, 587, 523, 494, 0, 587, 659, 784, 659, 587, 0],
  },
  // lava: tensa, en menor
  lava: {
    tempo: 0.13,
    bass: [98, 98, 117, 98, 87, 87, 104, 117],
    mel: [392, 0, 466, 392, 523, 0, 466, 392, 349, 0, 392, 466, 587, 523, 466, 0],
  },
};

// track: 'city' | 'rope' | 'lava' | 'menu' | 'sea'
export function createAudio(track = 'city') {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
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

  function tone({ type = 'square', from, to = from, dur = 0.15, vol = 0.3, delay = 0, dest }) {
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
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
  const { bass: BASS, mel: MEL, tempo: TEMPO } = TRACKS[track] || TRACKS.city;
  function scheduleMusic() {
    while (nextNote < ctx.currentTime + 0.5) {
      const d = Math.max(0, nextNote - ctx.currentTime);
      if (step % 2 === 0) {
        tone({ type: 'triangle', from: BASS[(step / 2) % BASS.length], dur: TEMPO * 1.8, vol: 0.5, delay: d, dest: musicGain });
      }
      const m = MEL[step % MEL.length];
      if (m) tone({ type: 'square', from: m, dur: TEMPO * 0.8, vol: 0.18, delay: d, dest: musicGain });
      step++;
      nextNote += TEMPO;
    }
  }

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
    click: () => {
      tone({ type: 'square', from: 660, to: 880, dur: 0.07, vol: 0.18 });
      tone({ type: 'square', from: 990, dur: 0.09, vol: 0.14, delay: 0.06 });
    },
    hover: () => tone({ type: 'triangle', from: 520, to: 620, dur: 0.06, vol: 0.12 }),
    jump: () => tone({ type: 'square', from: 280, to: 640, dur: 0.16, vol: 0.2 }),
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
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.6;
      return muted;
    },
    isMuted: () => muted,
    isRunning: () => ctx?.state === 'running',
    dispose() {
      clearInterval(musicTimer);
      musicTimer = 0;
      ctx?.close().catch(() => {}); // si ya estaba cerrado, no es un error
      ctx = null;
    },
  };
}
