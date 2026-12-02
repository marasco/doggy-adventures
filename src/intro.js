import logoUrl from './assets/studios-logo.png';
import introSoundUrl from './assets/sounds/intro.mp3';

// Presentación de la marca (como el logo de un estudio al abrir un juego): fondo negro, el logo aparece con un fade in
// suave, se queda y se apaga con un fade out, con un sonido de entrada. Dura 5 s y se puede saltear tocando o con una tecla.
//
// Los navegadores no dejan sonar nada antes del primer toque del usuario. Por eso se intenta reproducir el sonido directo
// y, si el navegador lo bloquea, se muestra una pantalla negra "Tocá para empezar": el toque desbloquea el audio (también el
// de la música del menú) y arranca la presentación.
const FADE_OUT = 900; // ms de fade out del negro (el menú ya está armado debajo)
const TOTAL = 5000; // ms hasta que desaparece del todo
const SOUND_FADE = 800; // ms en los que baja el volumen del sonido al final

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
    const gate = document.createElement('div');
    gate.className = 'intro-gate';
    gate.innerHTML = '<span>Tocá para empezar</span>';
    el.appendChild(gate);
    document.body.appendChild(el);

    const audio = sound ? new Audio(sound) : null;
    if (audio) audio.volume = 0.7; // volumen de la presentación: 70 %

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
      if (!started) beginWithSound(); // el toque que desbloquea el audio y arranca todo
      else skip();
    }

    const run = () => {
      if (started) return;
      started = true;
      gate.classList.add('hide');
      el.classList.add('run');
      timers.push(setTimeout(() => fadeAudio(SOUND_FADE), TOTAL - SOUND_FADE));
      timers.push(setTimeout(reveal, TOTAL - FADE_OUT));
      timers.push(setTimeout(finish, TOTAL + 100));
    };
    // dentro de un gesto del usuario: el navegador deja reproducir seguro
    function beginWithSound() {
      audio?.play().catch(() => {});
      run();
    }
    // sin gesto: probar; si el navegador lo bloquea, pedir el toque
    const start = () => {
      if (!audio) return run();
      audio.play().then(run, () => el.classList.add('gated'));
    };

    window.addEventListener('pointerdown', onInput);
    window.addEventListener('keydown', onInput);
    img.decode().then(start, start);
  });
}
