import logoUrl from './assets/studios-logo.png';
import { settings } from './shared/settings.js';
import introSoundUrl from './assets/sounds/intro.mp3';

// Presentación de la marca (como el logo de un estudio al abrir un juego): fondo negro, el logo aparece con un fade in
// suave, se queda y se apaga con un fade out, con un sonido de entrada. Dura 3 s y se puede saltear tocando o con una tecla.
//
// Los navegadores no dejan sonar nada antes del primer toque del usuario: se intenta reproducir el sonido y, si el navegador
// lo bloquea, la presentación corre igual en silencio (no se pide ningún toque). Si hay un toque durante la presentación, se saltea.
const FADE_OUT = 700; // ms de fade out del negro (el menú ya está armado debajo)
const TOTAL = 3000; // ms hasta que desaparece del todo
const SOUND_FADE = 400; // ms en los que baja el volumen del sonido al final

// onReveal: se llama cuando empieza el fade out (acá se arma el menú, que queda debajo y se va descubriendo).
// Devuelve una promesa que se resuelve cuando la presentación terminó.
export function playIntro({ onReveal, sound = introSoundUrl } = {}) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'intro';
    el.setAttribute('aria-hidden', 'true');
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.src = logoUrl;
    el.appendChild(img);
    document.body.appendChild(el);

    const audio = sound ? new Audio(sound) : null;
    if (audio) { audio.volume = 0.7; audio.muted = settings.muted(); } // volumen de la presentación: 70 %

    let started = false;
    let revealed = false;
    let finished = false;
    const timers = [];
    let fadeTimer = 0;

    const fadeAudio = (ms) => {
      if (!audio) return;
      clearInterval(fadeTimer);
      const v0 = audio.volume;
      const t0 = performance.now();
      fadeTimer = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        audio.volume = v0 * (1 - k);
        if (k >= 1) {
          clearInterval(fadeTimer);
          audio.pause();
        }
      }, 40);
    };
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      onReveal?.();
      el.classList.add('out');
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      window.removeEventListener('pointerdown', onInput);
      window.removeEventListener('keydown', onInput);
      el.remove();
      resolve();
    };
    function skip() {
      el.classList.add('fast');
      reveal();
      fadeAudio(350);
      timers.push(setTimeout(finish, 400));
    }
    function onInput() {
      skip(); // un toque o una tecla saltea la presentación
    }

    const run = () => {
      if (started) return;
      started = true;
      el.classList.add('run');
      timers.push(setTimeout(() => fadeAudio(SOUND_FADE), TOTAL - SOUND_FADE));
      timers.push(setTimeout(reveal, TOTAL - FADE_OUT));
      timers.push(setTimeout(finish, TOTAL + 100));
    };
    // intenta con sonido; si el navegador lo bloquea, corre igual sin sonido
    const start = () => {
      if (!audio) return run();
      audio.play().then(run, run);
    };

    window.addEventListener('pointerdown', onInput);
    window.addEventListener('keydown', onInput);
    img.decode().then(start, start);
  });
}
