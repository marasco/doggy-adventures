import * as THREE from 'three';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { createRun, stepRun } from './swim.js';
import { createShark } from './sharks.js';
import { buildSeaWorld, laneY } from './world.js';

const STEP = 1 / 120;
const BEST_KEY = 'doggy-adventures:shark-sea:best';
const CAM_AHEAD = 8; // doggy queda en el tercio izquierdo: se ven venir los tiburones

export function start(container, { exit }) {
  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  renderer.domElement.style.background = 'linear-gradient(#8fe3ff 0%, #2aa7d6 22%, #0b5a94 62%, #062d57 100%)';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  const world = buildSeaWorld(scene);
  const dachshund = createDachshund(store.equipped());
  scene.add(dachshund.root);
  const audio = createAudio('sea');

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0</span><small>tiburones esquivados</small></div>
      <div class="hud-stats">
        <span data-coins></span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div><button data-k="up">▲</button><button data-k="down">▼</button></div>
      <div></div>
    </div>
    <div class="hud-hint">↑ ↓ o W S para cambiar de carril · M sonido · ESC menú</div>`;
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
  const input = { up: false, down: false };
  const sharkMeshes = new Map(); // id → { shark, mesh }
  const sink = { y: 0, vy: 0, spin: 0 }; // doggy se hunde y gira al perder
  const cam = { x: CAM_AHEAD };

  function commitRecord() {
    if (run.score > best) {
      best = run.score;
      saveBest(BEST_KEY, best);
      return true;
    }
    return false;
  }

  // Mar nuevo desde el comienzo, con tiburones distintos.
  function newRun() {
    curtain.open();
    commitRecord();
    for (const { mesh } of sharkMeshes.values()) scene.remove(mesh);
    sharkMeshes.clear();
    run = createRun();
    newRecord = false;
    sink.y = sink.vy = sink.spin = 0;
    cam.x = CAM_AHEAD;
    state = 'playing';
  }

  // ---------- entrada ----------
  const UP = ['ArrowUp', 'KeyW'];
  const DOWN = ['ArrowDown', 'KeyS'];
  function press(dir) {
    audio.unlock();
    if (state === 'ready') {
      state = 'playing';
      audio.startMusic();
    } else if (state === 'dead') {
      if (deadTimer < 1.0) deadTimer = 0; // saltear la pausa
    } else if (dir) input[dir] = true;
  }
  function toggleMute() {
    $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊';
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return exit();
    if (e.code === 'KeyM') return toggleMute();
    if ([...UP, ...DOWN, 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (UP.includes(e.code)) press('up');
    else if (DOWN.includes(e.code)) press('down');
    else if (e.code === 'Space' || e.code === 'Enter') press();
  }
  window.addEventListener('keydown', onKeyDown);
  hud.querySelectorAll('.touch button').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      press(btn.dataset.k);
    });
  });
  $('[data-mute]').addEventListener('click', toggleMute);
  // tocar la mitad de arriba de la pantalla sube, la de abajo baja
  renderer.domElement.addEventListener('pointerdown', (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    press(e.clientY - r.top < r.height / 2 ? 'up' : 'down');
  });

  // ---------- simulación ----------
  function die() {
    state = 'dead';
    deadTimer = 1.8;
    sink.y = 0;
    sink.vy = 2.5;
    newRecord = commitRecord();
    audio.play('bite');
    audio.play('fall');
    if (newRecord) audio.play('record');
  }

  function simStep() {
    t += STEP;

    if (state === 'dead') {
      sink.vy -= 6 * STEP;
      sink.y += sink.vy * STEP;
      sink.spin += STEP * 5;
      deadTimer -= STEP;
      if (deadTimer <= 1.0) curtain.close(); // el telón tarda ~0,6 s en cerrarse
      if (deadTimer <= 0) newRun();
      return;
    }
    if (state !== 'playing') return;

    const events = stepRun(run, input, STEP);
    input.up = input.down = false;
    for (const ev of events) {
      if (ev === 'swim') audio.play('swim');
      else if (ev === 'dodge') {
        store.addCoins(1); // cada tiburón esquivado es también una moneda para la tienda
        audio.play('coin');
      } else if (ev === 'hit') die();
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

  function syncSharks(dt) {
    const alive = new Set();
    for (const s of run.sharks) {
      alive.add(s.id);
      let entry = sharkMeshes.get(s.id);
      if (!entry) {
        const shark = createShark();
        shark.root.rotation.y = Math.PI; // nada hacia -x
        scene.add(shark.root);
        entry = { shark, mesh: shark.root };
        sharkMeshes.set(s.id, entry);
      }
      entry.mesh.position.set(s.x, laneY(s.lane), 0);
      entry.shark.update(t);
    }
    for (const [id, { mesh }] of sharkMeshes) {
      if (!alive.has(id)) {
        scene.remove(mesh);
        sharkMeshes.delete(id);
      }
    }
  }

  function render(dt) {
    const dead = state === 'dead';
    const bob = Math.sin(t * 4) * 0.12;
    const y = laneY(run.lane) + bob + (dead ? sink.y : 0);
    dachshund.root.position.set(run.x, y, 0.5);
    // se inclina hacia donde nada: lane crece hacia abajo
    dachshund.root.rotation.z = dead ? sink.spin : Math.max(-0.6, Math.min(0.6, -run.laneVel * 0.09));
    dachshund.update(dt, { dir: 1, speed: state === 'playing' ? 8 : 2, grounded: true, vy: 0, time: t });
    syncSharks(dt);

    cam.x += (run.x + CAM_AHEAD - cam.x) * (1 - Math.exp(-dt * 8));
    world.update(cam.x, t, dt);
    const dist = Math.min(60, Math.max(24, 30 / camera.aspect));
    camera.position.set(cam.x, 0, dist);
    camera.lookAt(cam.x, 0, 0);

    renderer.render(scene, camera);
    updateHud();
  }

  let lastHud = '';
  function updateHud() {
    const shownBest = Math.max(best, run.score);
    const sig = `${state}|${run.score}|${shownBest}|${newRecord}|${store.coins()}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = run.score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Mar de tiburones</h1>
        <p>Doggy nada en el mar y le vienen tiburones de frente. Cambiá de carril con ↑ y ↓.</p>
        <p class="dim">Cada tiburón esquivado es un punto y una moneda. Cada vez vienen más y más seguido. Si te toca uno, empezás de nuevo${best ? ` (récord: ${best})` : ''}.</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : '¡Te comió un tiburón!'}</h1>
        <p>${run.score} ${run.score === 1 ? 'tiburón esquivado' : 'tiburones esquivados'} · récord ${best}</p>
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
      commitRecord();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      audio.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
