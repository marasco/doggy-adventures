import * as THREE from 'three';
import { createDachshund } from './dachshund.js';
import { createEndlessLevel } from './endless.js';
import { buildWorld } from './city.js';
import { angleAt, createDog, placeOn, stepDog } from './physics.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, addEnvironment, disposeEnvironment, createSun, followSun } from '../../shared/quality.js';

const STEP = 1 / 120;
const DOG_Z = 0.5;
const BEST_KEY = 'doggy-adventures:dachshund-jump:best';

export function start(container, { exit }) {
  let level = createEndlessLevel();

  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setupRenderer(renderer, { exposure: 1.0 });
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  addEnvironment(renderer, scene, { intensity: 0.45 });
  // sol con sombras: los edificios (que se mecen) la proyectan sobre la calle y el perro sobre los techos
  const sun = createSun({ color: 0xfff1d4, intensity: 2.6, offset: [-12, 20, 14], area: 60, far: 140 });
  scene.add(sun, sun.target);
  const world = buildWorld(scene);
  world.attach(level);
  const dachshund = createDachshund(store.equipped(), store.dog());
  scene.add(dachshund.root);
  dachshund.root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  const audio = createAudio();

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0</span><small>huesos</small></div>
      <div class="hud-stats">
        <span data-coins></span><span data-best></span><span data-progress></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div><button data-k="left">◀</button><button data-k="right">▶</button></div>
      <button data-k="jump" class="jump">SALTAR</button>
    </div>
    <div class="hud-hint">← → o A D para caminar · ESPACIO para saltar · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container); // se cierra al perder, se abre al volver a empezar

  // ---------- estado ----------
  let t = 0;
  let acc = 0;
  let state = 'ready'; // ready | playing | dead
  let deadTimer = 0;
  let score = 0; // huesos de esta carrera
  let best = loadBest(BEST_KEY); // récord guardado
  let newRecord = false; // ¿esta carrera lo rompió?
  let raf = 0;
  let stepTimer = 0;
  const dog = createDog(level);
  const input = { x: 0, jumpHeld: false, jumpPressed: false };
  const keys = new Set();
  const cam = { x: dog.x + 3, y: dog.y + 1.5 };

  // Guarda el récord si esta carrera lo superó. Devuelve true si fue nuevo.
  function commitRecord() {
    if (score > best) {
      best = score;
      saveBest(BEST_KEY, best);
      return true;
    }
    return false;
  }

  // Carrera nueva desde el comienzo, con edificios distintos.
  function newRun() {
    curtain.open();
    level = createEndlessLevel();
    world.attach(level);
    dog.checkpoint = 0;
    placeOn(dog, level, 0, -level.buildings[0].w / 4, t);
    score = 0;
    newRecord = false;
    cam.x = dog.x + 3;
    cam.y = dog.y + 1.5;
    state = 'playing';
  }

  // ---------- entrada ----------
  const LEFT = ['ArrowLeft', 'KeyA'];
  const RIGHT = ['ArrowRight', 'KeyD'];
  const JUMP = ['Space', 'ArrowUp', 'KeyW'];

  function press() {
    audio.unlock();
    if (state === 'ready') {
      state = 'playing';
      audio.startMusic();
    } else if (state === 'dead' && deadTimer < 1.0) deadTimer = 0; // saltear la pausa
    else if (state === 'playing') input.jumpPressed = true;
  }
  function toggleMute() {
    $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊';
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return exit();
    if (e.code === 'KeyM') return toggleMute();
    if ([...LEFT, ...RIGHT, ...JUMP].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (JUMP.includes(e.code) || e.code === 'Enter') press();
  }
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const touchHeld = new Set();
  hud.querySelectorAll('.touch button').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      touchHeld.add(k);
      if (k === 'jump') press();
    });
    const up = () => touchHeld.delete(k);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });
  $('[data-mute]').addEventListener('click', toggleMute);
  renderer.domElement.addEventListener('pointerdown', () => {
    if (state !== 'playing') press();
  });

  function readInput() {
    const left = LEFT.some((k) => keys.has(k)) || touchHeld.has('left');
    const right = RIGHT.some((k) => keys.has(k)) || touchHeld.has('right');
    input.x = state === 'playing' ? (right ? 1 : 0) - (left ? 1 : 0) : 0;
    input.jumpHeld = JUMP.some((k) => keys.has(k)) || touchHeld.has('jump');
  }

  // ---------- simulación ----------
  function die() {
    state = 'dead';
    deadTimer = 1.8;
    newRecord = commitRecord();
    audio.play('fall');
    if (newRecord) audio.play('record');
  }

  function simStep() {
    t += STEP;

    if (state === 'dead') {
      deadTimer -= STEP;
      if (deadTimer <= 1.0) curtain.close(); // el telón tarda ~0,6 s en cerrarse
      if (deadTimer <= 0) newRun();
      return;
    }

    readInput();
    const events = stepDog(dog, level, input, t, STEP);
    input.jumpPressed = false;

    for (const ev of events) {
      if (ev === 'fall') die();
      else if (ev === 'jump') audio.play('jump');
      else if (ev.startsWith('land:')) audio.play('land');
    }

    if (state === 'playing') {
      // pasitos mientras camina
      if (dog.grounded >= 0 && dog.speed > 0.1) {
        stepTimer -= STEP;
        if (stepTimer <= 0) {
          audio.play('step');
          stepTimer = 0.18;
        }
      }
      // huesos: cada uno vale un punto
      for (const b of level.bones) {
        if (b.taken || Math.abs(dog.x - b.x) > 2) continue;
        if (Math.hypot(dog.x - b.x, dog.y + 0.6 - b.y) < 1.3) {
          b.taken = true;
          if (b.mesh) b.mesh.visible = false;
          score += 1;
          store.addCoins(1); // cada hueso es también una moneda para la tienda
          audio.play('bone');
        }
      }
    }
  }

  // ---------- render ----------
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  function render(dt) {
    const grounded = dog.grounded >= 0;
    dachshund.root.visible = state !== 'dead';
    dachshund.root.position.set(dog.x, dog.y, DOG_Z);
    dachshund.root.rotation.z = grounded
      ? angleAt(level.buildings[dog.grounded], t)
      : dog.dir * Math.max(-0.5, Math.min(0.5, dog.vy * 0.035));
    dachshund.update(dt, { dir: dog.dir, speed: dog.speed, grounded, vy: dog.vy, time: t });

    // cámara: sigue al perro, un poco por delante
    const k = 1 - Math.exp(-dt * 4);
    cam.x += (dog.x + 3 * dog.dir - cam.x) * k;
    cam.y += (Math.max(dog.y, 9) + 1.5 - cam.y) * k;
    world.update(cam.x, t);
    followSun(sun, cam.x, cam.y - 2);
    const dist = Math.min(60, Math.max(21, 32 / camera.aspect));
    camera.position.set(cam.x, cam.y + 1.5, dist);
    camera.lookAt(cam.x, cam.y - 2.5, 0);

    renderer.render(scene, camera);
    updateHud();
  }

  let lastHud = '';
  function updateHud() {
    const shownBest = Math.max(best, score);
    const sig = `${state}|${score}|${shownBest}|${dog.checkpoint}|${newRecord}|${store.coins()}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    $('[data-progress]').textContent = `Edificio ${dog.checkpoint + 1}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Perro salchicha en la ciudad</h1>
        <p>Cada hueso es un punto. Los edificios no se terminan nunca.</p>
        <p class="dim">Si caés a la calle, empezás de nuevo. ¿Podés romper tu récord${best ? ` de ${best}` : ''}?</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : '¡A la calle!'}</h1>
        <p>${score} ${score === 1 ? 'hueso' : 'huesos'} · récord ${best}</p>
        <p class="dim">Volvés al comienzo…</p>`;
    }
    $('[data-msg]').innerHTML = msg;
  }

  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    acc += dt;
    while (acc >= STEP) {
      simStep();
      acc -= STEP;
    }
    render(dt);
  }
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      commitRecord(); // si salís con ESC a mitad de carrera, el récord no se pierde
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      world.dispose();
      disposeEnvironment(scene);
      sun.shadow.map?.dispose();
      dachshund.root.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [].concat(o.material || [])) {
          m.map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
