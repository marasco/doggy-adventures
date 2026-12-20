import * as THREE from 'three';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createDog, placeOn, stepDog } from '../dachshund-jump/physics.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { createLavaLevel, createLava, stepLava, burned, FX, pickupFor, createCombo, comboHit, comboMult, comboAlive, applyPickup } from './lava.js';
import { buildLavaWorld } from './world.js';
import { disposeCityCache } from '../dachshund-jump/city.js';
import { setupRenderer, addEnvironment, disposeEnvironment } from '../../shared/quality.js';

const STEP = 1 / 120;
const DOG_Z = 0.5;
const BEST_KEY = 'doggy-adventures:lava-rush:best';

export function start(container, { exit }) {
  let level = createLavaLevel();
  let lava = createLava();

  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  setupRenderer(renderer, { exposure: 0.95 });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  renderer.domElement.style.background = 'linear-gradient(#0d0412, #a02a14 50%, #ff8a2e)'; // atardecer volcánico
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  addEnvironment(renderer, scene, { intensity: 0.15 });
  const world = buildLavaWorld(scene);
  world.attach(level);
  const dachshund = createDachshund(store.equipped(), store.dog());
  scene.add(dachshund.root);
  dachshund.root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  const audio = createAudio('lava');

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0</span><small>edificios</small></div>
      <div class="hud-stats">
        <span data-coins></span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="danger"><span>🌋 Lava</span><i><b data-danger></b></i></div>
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
  let score = 0; // edificios nuevos a los que llegaste en esta carrera
  let reached = 0; // el más lejano que pisaste
  let best = loadBest(BEST_KEY);
  let newRecord = false;
  let raf = 0;
  let stepTimer = 0;
  const dog = createDog(level);
  const input = { x: 0, jumpHeld: false, jumpPressed: false };
  const keys = new Set();
  const cam = { x: dog.x + 3, y: dog.y + 2 };
  const sink = { y: 0 }; // el perro se hunde en la lava al morir
  let combo = createCombo();
  const fx = { ice: 0 }; // segundos de hielo que quedan
  let bestStreak = 0;
  const items = new Map(); // edificio -> { kind, mesh }
  const itemGeo = {
    bone: new THREE.OctahedronGeometry(0.55),
    ice: new THREE.IcosahedronGeometry(0.6),
    water: new THREE.SphereGeometry(0.5, 14, 10),
  };
  const itemMat = {
    bone: new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xaa7a00, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.3 }),
    ice: new THREE.MeshStandardMaterial({ color: 0xaee8ff, emissive: 0x3aa8e0, emissiveIntensity: 0.8, roughness: 0.2 }),
    water: new THREE.MeshStandardMaterial({ color: 0x3a8bff, emissive: 0x1a50d0, emissiveIntensity: 0.8, roughness: 0.2 }),
  };
  function syncItems() {
    const first = Math.max(2, reached - 2);
    for (let i = first; i < Math.min(level.buildings.length, reached + 12); i++) {
      if (items.has(i)) continue;
      const kind = pickupFor(level.seed, i);
      if (!kind) continue;
      const b = level.buildings[i];
      const mesh = new THREE.Mesh(itemGeo[kind], itemMat[kind]);
      mesh.position.set(b.x, b.h + 1.6, DOG_Z);
      scene.add(mesh);
      items.set(i, { kind, mesh });
    }
    for (const [i, it] of items) {
      if (i < reached - 3) {
        scene.remove(it.mesh);
        items.delete(i);
      }
    }
  }
  function clearItems() {
    for (const it of items.values()) scene.remove(it.mesh);
    items.clear();
  }
  const fxBar = document.createElement('div');
  fxBar.style.cssText = 'position:absolute;top:64px;left:50%;transform:translateX(-50%);display:flex;gap:8px;pointer-events:none;font-weight:800;text-shadow:0 2px 6px #000;color:#fff';
  hud.appendChild(fxBar);
  const toastEl = document.createElement('div');
  toastEl.style.cssText = 'position:absolute;top:28%;left:50%;transform:translateX(-50%);pointer-events:none;font-weight:900;font-size:26px;color:#ffd23a;text-shadow:0 3px 10px #000;opacity:0;transition:opacity .3s';
  hud.appendChild(toastEl);
  let toastTimer = 0;
  function toast(parts) {
    toastEl.textContent = '';
    for (const p of parts) {
      const sp = document.createElement('span');
      sp.textContent = p;
      toastEl.appendChild(sp);
    }
    toastEl.style.opacity = '1';
    toastTimer = 1.6;
  }
  let lastFx = '';
  function updateFxBar() {
    const alive = state === 'playing' && comboAlive(combo, t);
    const sig = `${state}|${Math.ceil(fx.ice)}|${alive ? comboMult(combo) : 0}|${combo.streak}`;
    if (sig === lastFx) return;
    lastFx = sig;
    fxBar.textContent = '';
    const chip = (bg, parts) => {
      const d = document.createElement('div');
      d.style.cssText = `background:${bg};padding:4px 10px;border-radius:14px;font-size:14px`;
      for (const p of parts) {
        const sp = document.createElement('span');
        sp.textContent = p;
        d.appendChild(sp);
      }
      fxBar.appendChild(d);
    };
    if (state !== 'playing') return;
    if (fx.ice > 0) chip('rgba(40,150,230,.85)', ['❄ ', 'Hielo', ` ${Math.ceil(fx.ice)}s`]);
    if (alive && comboMult(combo) > 1) chip('rgba(255,0,104,.85)', ['🔥 ', 'Racha', ` x${comboMult(combo)}`]);
  }

  function commitRecord() {
    if (score > best) {
      best = score;
      saveBest(BEST_KEY, best);
      return true;
    }
    return false;
  }

  // Carrera nueva desde el comienzo: ciudad distinta y la lava abajo de todo otra vez.
  function newRun() {
    curtain.open();
    level = createLavaLevel();
    lava = createLava();
    world.attach(level);
    dog.checkpoint = 0;
    placeOn(dog, level, 0, -level.buildings[0].w / 4, t);
    score = 0;
    reached = 0;
    combo = createCombo();
    fx.ice = 0;
    bestStreak = 0;
    clearItems();
    newRecord = false;
    cam.x = dog.x + 3;
    cam.y = dog.y + 2;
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
    } else if (state === 'dead' && deadTimer < 1.0) deadTimer = 0;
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
    sink.y = 0;
    newRecord = commitRecord();
    audio.play('fall');
    if (newRecord) audio.play('record');
  }

  function simStep() {
    t += STEP;

    if (state === 'dead') {
      lava.y += 0.4 * STEP; // la lava sigue subiendo mientras se te hunde el perro
      sink.y -= 1.5 * STEP;
      deadTimer -= STEP;
      if (deadTimer <= 1.0) curtain.close(); // el telón tarda ~0,6 s en cerrarse
      if (deadTimer <= 0) newRun();
      return;
    }
    if (state !== 'playing') return;

    readInput();
    const events = stepDog(dog, level, input, t, STEP);
    input.jumpPressed = false;

    for (const ev of events) {
      if (ev === 'jump') audio.play('jump');
      else if (ev.startsWith('land:')) {
        audio.play('land');
        const i = +ev.slice(5);
        if (i > reached) {
          // edificio nuevo: un punto y una moneda para la tienda
          reached = i;
          score += 1;
          const mult = comboHit(combo, t);
          bestStreak = Math.max(bestStreak, combo.streak);
          store.addCoins(mult);
          audio.play('coin');
          if (mult > 1 && combo.streak % FX.comboEvery === 0) {
            audio.play('power');
            toast(['🔥 ', 'Racha', ` x${mult}`]);
          }
          if (score % FX.milestoneEvery === 0) {
            store.addCoins(FX.milestoneCoins);
            audio.play('cheer');
            toast(['🏢 ', `${score} `, 'edificios', ` · +${FX.milestoneCoins} `, 'monedas']);
          }
        }
      }
      // ev === 'fall' se ignora: lo que te mata es la lava, que sube desde más abajo
    }

    fx.ice = Math.max(0, fx.ice - STEP);
    syncItems();
    for (const [i, it] of items) {
      const dx = it.mesh.position.x - dog.x;
      const dy = it.mesh.position.y - (dog.y + 0.6);
      if (dx * dx + dy * dy < 2.2) {
        scene.remove(it.mesh);
        items.delete(i);
        const coins = applyPickup(it.kind, lava, fx);
        if (coins) {
          store.addCoins(coins);
          audio.play('bone');
          toast(['🦴 +', `${coins} `, 'monedas']);
        } else if (it.kind === 'ice') {
          audio.play('power');
          toast(['❄ ', 'Hielo: la lava sube más lento']);
        } else {
          audio.play('splat');
          toast(['💧 ', 'Balde de agua: la lava bajó']);
        }
      }
    }
    stepLava(lava, dog.y, reached, STEP, fx.ice > 0 ? FX.iceMult : 1);
    if (burned(lava, dog.y)) return die();

    if (dog.grounded >= 0 && dog.speed > 0.1) {
      stepTimer -= STEP;
      if (stepTimer <= 0) {
        audio.play('step');
        stepTimer = 0.18;
      }
    }
  }

  // ---------- render ----------
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    world.resize(h * renderer.getPixelRatio());
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  function render(dt) {
    const dead = state === 'dead';
    const grounded = dog.grounded >= 0;
    dachshund.root.position.set(dog.x, dog.y + (dead ? sink.y : 0), DOG_Z);
    dachshund.root.rotation.z = dead
      ? t * 5
      : grounded
        ? 0
        : dog.dir * Math.max(-0.5, Math.min(0.5, dog.vy * 0.035));
    dachshund.update(dt, { dir: dog.dir, speed: dog.speed, grounded: dead ? false : grounded, vy: dog.vy, time: t });

    // cámara: sigue al perro; sube con él
    const k = 1 - Math.exp(-dt * 4);
    cam.x += (dog.x + 3 * dog.dir - cam.x) * k;
    cam.y += (dog.y + 2 - cam.y) * k;
    const dist = Math.min(60, Math.max(21, 32 / camera.aspect));
    camera.position.set(cam.x, cam.y + 1.5, dist);
    camera.lookAt(cam.x, cam.y - 2.5, 0);
    world.update(cam.x, cam.y, lava.y, t);
    for (const it of items.values()) {
      it.mesh.rotation.y = t * 2;
      it.mesh.position.y += Math.sin(t * 3 + it.mesh.position.x) * 0.004;
    }
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) toastEl.style.opacity = '0';
    updateFxBar();

    renderer.render(scene, camera);
    updateHud();
  }

  let lastHud = '';
  function updateHud() {
    const lead = dog.y - lava.y;
    $('[data-danger]').style.width = `${Math.round(Math.max(0, Math.min(1, 1 - lead / 14)) * 100)}%`; // llena = la lava te alcanza
    hud.classList.toggle('alert', state === 'playing' && lead < 4);
    const shownBest = Math.max(best, score);
    const sig = `${state}|${score}|${shownBest}|${newRecord}|${store.coins()}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Lava ascendente</h1>
        <p>La lava sube sin parar: saltá de edificio en edificio y escapá hacia arriba.</p>
        <p class="dim">Cada edificio nuevo es un punto y una moneda. Si te alcanza, empezás de nuevo${best ? ` (récord: ${best})` : ''}.</p>
        <p class="dim">Juntá huesos dorados, hielo y baldes de agua. Si encadenás edificios rápido, la racha multiplica tus monedas.</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : '¡Te quemaste!'}</h1>
        <p>${score} ${score === 1 ? 'edificio' : 'edificios'} · récord ${best}</p>
        <p>Mejor racha: <span>${bestStreak}</span></p>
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
      clearItems();
      for (const g of Object.values(itemGeo)) g.dispose();
      for (const m of Object.values(itemMat)) m.dispose();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      world.dispose();
      disposeCityCache();
      disposeEnvironment(scene);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
