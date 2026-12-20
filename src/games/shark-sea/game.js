import * as THREE from 'three';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { createRun, stepRun, CFG, nearBonus } from './swim.js';
import { createShark } from './sharks.js';
import { createHazard } from './hazards.js';
import { buildSeaWorld, laneY } from './world.js';
import { setupRenderer, addEnvironment, disposeEnvironment } from '../../shared/quality.js';
import { disposeSharkAssets } from './sharks.js';
import { disposeHazardAssets } from './hazards.js';

const STEP = 1 / 120;
const BEST_KEY = 'doggy-adventures:shark-sea:best';
const DEATH = {
  shark: '¡Te comió un tiburón!',
  jelly: '¡Te picó una medusa!',
  mine: '¡Te explotó una mina!',
  anchor: '¡Te aplastó un ancla!',
  sword: '¡Te atravesó un pez espada!',
};
const CAM_AHEAD = 8; // doggy queda en el tercio izquierdo: se ven venir los tiburones

export function start(container, { exit }) {
  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  setupRenderer(renderer, { exposure: 1.0 });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  renderer.domElement.style.background = 'linear-gradient(#8fe3ff 0%, #2aa7d6 22%, #0b5a94 62%, #062d57 100%)';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  addEnvironment(renderer, scene, { intensity: 0.6 });
  const world = buildSeaWorld(scene);
  const dachshund = createDachshund(store.equipped(), store.dog());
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
  const hazardMeshes = new Map();
  let eat = null; // { id, t }: el tiburón que se está comiendo a doggy
  const sink = { x: 0, y: 0, vx: 0, vy: 0, g: 6, spin: 0, rate: 5 }; // doggy sale despedido / se hunde y gira al perder
  let flash = null; // explosión de la mina: { mesh, ring, t }
  let shake = 0; // sacudida de cámara tras la explosión
  let biteBurst = false;
  const flashGeo = new THREE.SphereGeometry(1, 20, 14);
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffa21f, transparent: true, opacity: 0.95, fog: false, blending: THREE.AdditiveBlending, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xcdf3ff, transparent: true, opacity: 0.8, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const cam = { x: CAM_AHEAD };

  // ---- novedades: ítems, burbuja, rasantes, bancos de perlas ----
  const itemGeo = {
    pearl: new THREE.SphereGeometry(0.45, 16, 12),
    shield: new THREE.SphereGeometry(0.62, 18, 14),
    golden: new THREE.SphereGeometry(0.5, 14, 10),
  };
  itemGeo.golden.scale(1.6, 0.9, 0.6);
  const itemMat = {
    pearl: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfe6ff, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.3 }),
    shield: new THREE.MeshStandardMaterial({ color: 0x7fd8ff, emissive: 0x2a9ad8, emissiveIntensity: 0.7, roughness: 0.1, transparent: true, opacity: 0.6 }),
    golden: new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xc88a00, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.6 }),
  };
  const itemMeshes = new Map();
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.28, fog: false, depthWrite: false }));
  bubble.visible = false;
  scene.add(bubble);
  function clearItems() {
    for (const m of itemMeshes.values()) scene.remove(m);
    itemMeshes.clear();
  }
  function syncItems() {
    const alive = new Set();
    for (const it of run.items) {
      alive.add(it.id);
      let m = itemMeshes.get(it.id);
      if (!m) {
        m = new THREE.Mesh(itemGeo[it.kind], itemMat[it.kind]);
        scene.add(m);
        itemMeshes.set(it.id, m);
      }
      m.position.set(it.x, laneY(it.lane) + Math.sin(t * 3 + it.id) * 0.15, 0.2);
      m.rotation.y = t * 2;
    }
    for (const [id, m] of itemMeshes) {
      if (!alive.has(id)) {
        scene.remove(m);
        itemMeshes.delete(id);
      }
    }
  }
  const fxBar = document.createElement('div');
  fxBar.style.cssText = 'position:absolute;top:64px;left:50%;transform:translateX(-50%);display:flex;gap:8px;pointer-events:none;font-weight:800;text-shadow:0 2px 6px #000;color:#fff';
  hud.appendChild(fxBar);
  const toastEl = document.createElement('div');
  toastEl.style.cssText = 'position:absolute;top:28%;left:50%;transform:translateX(-50%);pointer-events:none;font-weight:900;font-size:26px;color:#fff;text-shadow:0 3px 10px #000;opacity:0;transition:opacity .3s;white-space:nowrap';
  hud.appendChild(toastEl);
  let toastTimer = 0;
  function toast(parts, color = '#ffd23a') {
    toastEl.textContent = '';
    toastEl.style.color = color;
    for (const p of parts) {
      const sp = document.createElement('span');
      sp.textContent = p;
      toastEl.appendChild(sp);
    }
    toastEl.style.opacity = '1';
    toastTimer = 1.5;
  }
  let lastFx = '';
  function updateFxBar() {
    const sig = `${state}|${run.shield}|${run.nearStreak}`;
    if (sig === lastFx) return;
    lastFx = sig;
    fxBar.textContent = '';
    if (state !== 'playing') return;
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
    if (run.shield) chip('rgba(40,150,230,.85)', ['🫧 ', 'Burbuja']);
    if (run.nearStreak > 0) chip('rgba(255,0,104,.85)', ['😮 ', 'Rasantes', ` x${run.nearStreak}`]);
  }

  function commitRecord() {
    if (run.score > best) {
      best = run.score;
      saveBest(BEST_KEY, best);
      return true;
    }
    return false;
  }

  function clearFlash() {
    if (flash) {
      scene.remove(flash.mesh);
      scene.remove(flash.ring);
      flash.mesh.material.dispose();
      flash.ring.material.dispose();
    }
    flash = null;
  }
  function removeSharkMeshes() {
    for (const { mesh, shark } of sharkMeshes.values()) {
      scene.remove(mesh);
      shark.dispose();
    }
    sharkMeshes.clear();
    for (const { mesh, hz } of hazardMeshes.values()) {
      scene.remove(mesh);
      hz.dispose();
    }
    hazardMeshes.clear();
  }

  // Mar nuevo desde el comienzo, con tiburones distintos.
  function newRun() {
    curtain.open();
    commitRecord();
    removeSharkMeshes();
    clearItems();
    eat = null;
    dachshund.root.scale.setScalar(1);
    dachshund.root.visible = true;
    run = createRun();
    newRecord = false;
    sink.x = sink.y = sink.vx = sink.vy = sink.spin = 0;
    sink.g = 6;
    sink.rate = 5;
    clearFlash();
    shake = 0;
    biteBurst = false;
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
    const kind = run.hit?.kind;
    Object.assign(sink, { x: 0, y: 0, vx: 0, vy: 2.5, g: 6, spin: 0, rate: 5 });
    newRecord = commitRecord();
    if (kind === 'shark') {
      eat = { id: run.hit.id, t: 0, sx: 0, sy: 0 }; // el tiburón se lo come
      audio.play('bite');
    } else if (kind === 'mine') {
      // explosión: bola de fuego y doggy sale volando
      Object.assign(sink, { vx: -4, vy: 7, rate: 16 });
      const mesh = new THREE.Mesh(flashGeo, flashMat.clone());
      mesh.position.set(run.x, laneY(run.lane), 1);
      scene.add(mesh);
      const ring = new THREE.Mesh(ringGeo, ringMat.clone());
      ring.position.copy(mesh.position);
      scene.add(ring);
      flash = { mesh, ring, t: 0 };
      shake = 0.5;
      world.burst(run.x, laneY(run.lane), 1, { n: 70, speed: 9, size: 1.6, spread: 0.6, life: 2.2 });
      audio.play('boom');
    } else if (kind === 'anchor') {
      Object.assign(sink, { vy: -2, g: 22, rate: 2 }); // el ancla lo aplasta y se hunde de golpe
      audio.play('land');
    } else if (kind === 'sword') {
      Object.assign(sink, { vx: -9, vy: 3, rate: 12 }); // el pez espada lo manda para atrás
      audio.play('yelp');
    } else {
      audio.play('yelp'); // medusa: te pica
      world.burst(run.x, laneY(run.lane), 1, { n: 14, speed: 2, size: 0.8 });
    }
    if (kind === 'sword' || kind === 'anchor') world.burst(run.x, laneY(run.lane), 1, { n: 22, speed: 4, size: 1 });
    audio.play('fall');
    if (newRecord) audio.play('record');
  }

  function simStep() {
    t += STEP;

    if (state === 'dead') {
      if (eat) {
        eat.t += STEP;
      } else {
        sink.vy -= sink.g * STEP;
        sink.y += sink.vy * STEP;
        sink.x += sink.vx * STEP;
        sink.spin += STEP * sink.rate;
        if (flash) flash.t += STEP;
      }
      // el resto del mar sigue su camino (y el tiburón, ya con doggy adentro, se va nadando)
      for (const s of run.sharks) s.x -= (s.speed + (eat && s.id === eat.id && eat.t > 0.65 ? 6 : 0)) * STEP;
      for (const j of run.hazards) {
        j.x -= j.speed * STEP;
        j.lane -= j.vy * STEP;
      }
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
      } else if (ev === 'near') {
        const extra = nearBonus(run);
        store.addCoins(extra);
        audio.play('snap');
        toast(['😮 ', '¡Rasante!', ` +${extra} `, 'monedas'], '#ff5a9a');
      } else if (ev === 'item:pearl' || ev === 'item:golden') {
        const n = CFG.itemCoins[ev.slice(5)];
        store.addCoins(n);
        audio.play(ev === 'item:golden' ? 'golden' : 'pick');
        world.burst(run.x, laneY(run.lane), 1, { n: 10, speed: 2, size: 0.6 });
        toast([ev === 'item:golden' ? '🐠 ' : '🦪 ', `+${n} `, 'monedas']);
      } else if (ev === 'item:shield') {
        audio.play('power');
        toast(['🫧 ', 'Burbuja: aguanta un golpe'], '#9fe4ff');
      } else if (ev === 'shield') {
        audio.play('boom');
        world.burst(run.x, laneY(run.lane), 1, { n: 30, speed: 4, size: 1 });
        toast(['🫧 ', '¡La burbuja te salvó!'], '#9fe4ff');
      } else if (ev === 'bonus') {
        audio.play('cheer');
        toast(['🦪 ', '¡Banco de perlas!'], '#ffffff');
      } else if (ev === 'hit') die();
    }
  }

  // ---------- render ----------
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    world.setPixelHeight(h * renderer.getPixelRatio());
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
      if (eat && s.id === eat.id) {
        // abre la boca, se traga a doggy, la cierra de golpe y queda el bulto en la panza
        const o = eat.t < 0.5 ? Math.min(1, eat.t / 0.25) : Math.max(0, 1 - (eat.t - 0.5) / 0.15);
        entry.shark.setOpen(o);
        entry.shark.setBulge(eat.t > 0.55);
        eat.sx = s.x;
        eat.sy = laneY(s.lane);
      }
    }
    for (const [id, { mesh }] of sharkMeshes) {
      if (!alive.has(id)) {
        scene.remove(mesh);
        sharkMeshes.delete(id);
      }
    }
    // medusas
    const aliveJ = new Set();
    for (const j of run.hazards) {
      aliveJ.add(j.id);
      let entry = hazardMeshes.get(j.id);
      if (!entry) {
        const hz = createHazard(j.kind);
        if (j.kind === 'sword') hz.root.rotation.y = Math.PI; // nada hacia -x, como los tiburones
        scene.add(hz.root);
        entry = { hz, mesh: hz.root };
        hazardMeshes.set(j.id, entry);
      }
      entry.mesh.position.set(j.x, laneY(j.lane) + (j.kind === 'mine' ? Math.sin(t * 2 + j.id) * 0.18 : 0), 0);
      entry.hz.update(t);
    }
    for (const [id, { mesh }] of hazardMeshes) {
      if (!aliveJ.has(id)) {
        scene.remove(mesh);
        hazardMeshes.delete(id);
      }
    }
  }

  function render(dt) {
    const dead = state === 'dead';
    const bob = Math.sin(t * 4) * 0.12;
    const y = laneY(run.lane) + bob + (dead ? sink.y : 0);
    dachshund.root.position.set(run.x + (dead ? sink.x : 0), y, 0.5);
    if (flash) {
      const k = Math.min(1, flash.t / 0.5);
      flash.mesh.scale.setScalar(0.5 + k * 3.5);
      flash.mesh.material.opacity = 0.95 * (1 - k) * (1 - k);
      flash.mesh.visible = k < 1;
      const kr = Math.min(1, flash.t / 0.9);
      flash.ring.scale.setScalar(0.6 + 7 * (1 - (1 - kr) * (1 - kr)));
      flash.ring.material.opacity = 0.8 * (1 - kr);
      flash.ring.visible = kr < 1;
    }
    // se inclina hacia donde nada: lane crece hacia abajo
    dachshund.root.rotation.z = dead ? sink.spin : Math.max(-0.6, Math.min(0.6, -run.laneVel * 0.09));
    if (dead && eat && eat.sx) {
      // doggy es succionado hacia la boca del tiburón (que mira hacia -x) y se achica hasta desaparecer
      const k = Math.min(1, eat.t / 0.5);
      const e = k * k * (3 - 2 * k);
      dachshund.root.position.set(run.x + (eat.sx - 1.5 - run.x) * e, y + (eat.sy - 0.25 - y) * e, 0.3);
      dachshund.root.scale.setScalar(Math.max(0.05, 1 - 0.9 * e));
      dachshund.root.rotation.z = e * 0.8;
      dachshund.root.visible = k < 1;
    }
    if (state === 'playing') world.trail(run.x, y, dt);
    if (eat && eat.t > 0.5 && !biteBurst) {
      biteBurst = true;
      world.burst(eat.sx - 1.4, eat.sy - 0.3, 0.3, { n: 26, speed: 3, size: 1.1 });
    }
    dachshund.update(dt, { dir: 1, speed: state === 'playing' ? 8 : 2, grounded: true, vy: 0, time: t });
    syncSharks(dt);
    syncItems();
    bubble.visible = !dead && (run.shield > 0 || run.inv > 0) && (run.shield > 0 || Math.floor(t * 12) % 2 === 0);
    bubble.position.set(dachshund.root.position.x, y, 0.5);
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) toastEl.style.opacity = '0';
    updateFxBar();

    cam.x += (run.x + CAM_AHEAD - cam.x) * (1 - Math.exp(-dt * 8));
    world.update(cam.x, t, dt);
    const dist = Math.min(60, Math.max(24, 30 / camera.aspect));
    shake = Math.max(0, shake - dt);
    const sk = shake * shake * 1.6;
    camera.position.set(cam.x + Math.sin(t * 90) * sk, Math.cos(t * 77) * sk, dist);
    camera.lookAt(cam.x, 0, 0);
    if (import.meta.env.DEV && window.__sea?.camOverride) {
      const o = window.__sea.camOverride; // solo para pruebas: { x, y, z } mira a (x, y, 0)
      camera.position.set(o.x, o.y, o.z);
      camera.lookAt(o.x, o.y, 0);
    }

    renderer.render(scene, camera);
    updateHud();
  }

  let lastHud = '';
  function updateHud() {
    const shownBest = Math.max(best, run.score);
    const sig = `${state}|${run.score}|${shownBest}|${newRecord}|${store.coins()}|${run.hit?.kind}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = run.score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Mar de tiburones</h1>
        <p>Doggy nada en el mar y le vienen tiburones de frente. Cambiá de carril con ↑ y ↓.</p>
        <p class="dim">Cada tiburón esquivado es un punto y una moneda. Cada vez vienen más y más seguido, y con el tiempo se suman medusas, minas, anclas y peces espada. Si te toca cualquiera, empezás de nuevo${best ? ` (récord: ${best})` : ''}.</p>
        <p class="dim">Juntá perlas y peces dorados para ganar monedas, y burbujas para aguantar un golpe. Pasá rasante de un tiburón y ganás monedas extra.</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : DEATH[run.hit?.kind] || '¡Perdiste!'}</h1>
        <p>${run.score} ${run.score === 1 ? 'tiburón esquivado' : 'tiburones esquivados'} · récord ${best}</p>
        <p class="dim">Volvés al comienzo…</p>`;
    }
    $('[data-msg]').innerHTML = msg;
  }

  if (import.meta.env.DEV) window.__sea = { get run() { return run; }, camOverride: null }; // solo para pruebas en desarrollo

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
      removeSharkMeshes();
      clearFlash();
      clearItems();
      for (const g of Object.values(itemGeo)) g.dispose();
      for (const m of Object.values(itemMat)) m.dispose();
      bubble.geometry.dispose();
      bubble.material.dispose();
      flashGeo.dispose();
      flashMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      world.dispose();
      disposeSharkAssets();
      disposeHazardAssets();
      disposeEnvironment(scene);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
