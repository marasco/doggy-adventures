import * as THREE from 'three';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { CFG, createRun, stepRun } from './runner.js';
import { createCat, disposeCats } from './cats.js';
import { setupRenderer, addEnvironment, disposeEnvironment } from '../../shared/quality.js';
import { buildRopeWorld } from './world.js';

const STEP = 1 / 120;
const BEST_KEY = 'doggy-adventures:cat-rope:best';
const CAM_AHEAD = 6; // la cámara va por delante del perro: así se ven venir los gatos

export function start(container, { exit }) {
  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  setupRenderer(renderer, { exposure: 0.92 });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  addEnvironment(renderer, scene, { intensity: 0.45 });
  const world = buildRopeWorld(scene);
  const dachshund = createDachshund(store.equipped(), store.dog());
  scene.add(dachshund.root);
  dachshund.root.traverse((o) => {
    if (o.isMesh) o.castShadow = true; // el perro proyecta sombra sobre la soga
  });
  const chaser = createCat(1, { fat: true }); // el gato gordo que te persigue
  scene.add(chaser.root);
  const audio = createAudio('rope');

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0</span><small>gatos saltados</small></div>
      <div class="hud-stats">
        <span data-coins></span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="danger"><span>😾 Gato gordo</span><i><b data-danger></b></i></div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div></div>
      <button data-k="jump" class="jump">SALTAR</button>
    </div>
    <div class="hud-hint">ESPACIO, ↑ o W para saltar · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container); // se cierra al perder, se abre al volver a empezar

  // ---------- estado ----------
  let run = createRun();
  let t = 0;
  let acc = 0;
  let state = 'ready'; // ready | playing | dead
  let deadTimer = 0;
  let best = loadBest(BEST_KEY);
  let newRecord = false;
  let raf = 0;
  let stepTimer = 0;
  let warned = false; // ya maulló el gato gordo en esta aproximación
  const input = { jumpPressed: false };
  const catMeshes = new Map(); // id de gato → { cat, mesh }
  // el perro cae de la soga al perder: estado visual aparte de la simulación
  const fall = { y: 0, vy: 0, spin: 0 };
  const cam = { x: CAM_AHEAD };

  function commitRecord() {
    if (run.score > best) {
      best = run.score;
      saveBest(BEST_KEY, best);
      return true;
    }
    return false;
  }

  // Carrera nueva desde el comienzo, con gatos distintos.
  function newRun() {
    curtain.open();
    commitRecord();
    for (const { mesh } of catMeshes.values()) scene.remove(mesh);
    catMeshes.clear();
    run = createRun();
    warned = false;
    newRecord = false;
    fall.y = fall.vy = fall.spin = 0;
    state = 'playing';
  }

  // ---------- entrada ----------
  const JUMP = ['Space', 'ArrowUp', 'KeyW'];
  function press() {
    audio.unlock();
    if (state === 'ready') {
      state = 'playing';
      audio.startMusic();
    } else if (state === 'dead') {
      if (deadTimer < 1.0) deadTimer = 0; // saltear la pausa
    } else input.jumpPressed = true;
  }
  function toggleMute() {
    $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊';
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return exit();
    if (e.code === 'KeyM') return toggleMute();
    if (JUMP.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (JUMP.includes(e.code) || e.code === 'Enter') press();
  }
  window.addEventListener('keydown', onKeyDown);
  hud.querySelector('[data-k="jump"]').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    press();
  });
  $('[data-mute]').addEventListener('click', toggleMute);
  renderer.domElement.addEventListener('pointerdown', press); // tocar la pantalla también salta

  // ---------- simulación ----------
  function die() {
    state = 'dead';
    deadTimer = 1.8;
    fall.vy = 4; // salta un poco y se cae de la soga
    newRecord = commitRecord();
    audio.play('fall');
    if (newRecord) audio.play('record');
  }

  function simStep() {
    t += STEP;

    if (state === 'dead') {
      fall.vy -= 30 * STEP;
      fall.y += fall.vy * STEP;
      fall.spin += STEP * 6;
      deadTimer -= STEP;
      if (deadTimer <= 1.0) curtain.close(); // el telón tarda ~0,6 s en cerrarse
      if (deadTimer <= 0) newRun();
      return;
    }
    if (state !== 'playing') return;

    const events = stepRun(run, input, STEP);
    input.jumpPressed = false;
    for (const ev of events) {
      if (ev === 'jump') audio.play('jump');
      else if (ev === 'coin') {
        store.addCoins(1); // cada gato saltado es también una moneda para la tienda
        audio.play('coin');
      } else if (ev === 'stumble') audio.play('yelp'); // chocaste un gato: el gordo se acerca
      else if (ev === 'caught') die();
    }
    // aviso: el gato gordo está muy cerca (una vez por aproximación; se rearma cuando te alejás)
    if (run.gap < 3.5 && !warned) {
      warned = true;
      audio.play('gatito');
    } else if (run.gap > 5.5) warned = false;
    if (state === 'playing' && run.grounded) {
      stepTimer -= STEP;
      if (stepTimer <= 0) {
        audio.play('step');
        stepTimer = 0.17;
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

  function syncCats(dt) {
    const alive = new Set();
    for (const c of run.cats) {
      alive.add(c.id);
      let entry = catMeshes.get(c.id);
      if (!entry) {
        const cat = createCat(c.color);
        scene.add(cat.root);
        entry = { cat, mesh: cat.root };
        catMeshes.set(c.id, entry);
      }
      entry.mesh.position.set(c.x, 0, 0);
      entry.cat.update(state === 'dead' ? 0 : dt, t, c.speed);
    }
    for (const [id, { mesh }] of catMeshes) {
      if (!alive.has(id)) {
        scene.remove(mesh);
        catMeshes.delete(id);
      }
    }
  }

  function render(dt) {
    const dead = state === 'dead';
    const y = dead ? fall.y : run.y;
    dachshund.root.position.set(run.x, y, 0);
    const wobble = Math.sin(t * 45) * 0.18 * (run.stun / CFG.stunTime); // tropezón
    dachshund.root.rotation.z = dead
      ? fall.spin
      : (run.grounded ? 0 : Math.max(-0.4, Math.min(0.4, run.vy * 0.03))) + wobble;
    dachshund.root.visible = dead || !(run.invuln > 0 && Math.floor(t * 20) % 2 === 0); // parpadea tras tropezar
    chaser.root.position.set(run.x - run.gap, 0, 0);
    chaser.update(dead ? 0 : dt, t, 14);
    dachshund.update(dt, {
      dir: 1,
      speed: state === 'playing' ? 8 : 0,
      grounded: dead ? false : run.grounded,
      vy: dead ? fall.vy : run.vy,
      time: t,
    });
    syncCats(dt);

    cam.x += (run.x + CAM_AHEAD - cam.x) * (1 - Math.exp(-dt * 8));
    world.update(cam.x, t);
    const dist = Math.min(60, Math.max(20, 31 / camera.aspect));
    camera.position.set(cam.x, 1.2, dist);
    camera.lookAt(cam.x, -2.4, 0);

    renderer.render(scene, camera);
    updateHud();
  }

  let lastHud = '';
  function updateHud() {
    const shownBest = Math.max(best, run.score);
    // barra de peligro: llena = el gato gordo casi te alcanza
    const danger = Math.max(0, Math.min(1, 1 - (run.gap - CFG.catchGap) / (CFG.maxGap - CFG.catchGap)));
    $('[data-danger]').style.width = `${Math.round(danger * 100)}%`;
    hud.classList.toggle('alert', state === 'playing' && run.gap < 5);
    const sig = `${state}|${run.score}|${shownBest}|${newRecord}|${store.coins()}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = run.score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Cuerda floja</h1>
        <p>Corré por la soga y saltá a los gatos.</p>
        <p class="dim">Cada gato esquivado es un punto y una moneda. Si chocás uno, tropezás y el gato gordo que te persigue se acerca. Si te alcanza, empezás de nuevo${best ? ` (récord: ${best})` : ''}.</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : '¡Te alcanzó el gato gordo!'}</h1>
        <p>${run.score} ${run.score === 1 ? 'gato saltado' : 'gatos saltados'} · récord ${best}</p>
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
      window.removeEventListener('resize', resize);
      audio.dispose();
      world.dispose();
      disposeCats();
      disposeEnvironment(scene);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
