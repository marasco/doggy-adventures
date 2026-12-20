import * as THREE from 'three';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { CFG, createRun, multOfStreak, stepRun } from './runner.js';
import { createCat, disposeCats } from './cats.js';
import { setupRenderer, addEnvironment, disposeEnvironment } from '../../shared/quality.js';
import { buildRopeWorld } from './world.js';

const STEP = 1 / 120;
const BEST_KEY = 'doggy-adventures:cat-rope:best';
const CSS = `
.cr-pop{position:absolute;z-index:5;pointer-events:none;font-weight:800;font-size:22px;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.55);transform:translate(-50%,-50%);animation:cr-up 1s ease-out forwards;white-space:nowrap}
.cr-pop.gold{color:#ffd23f;font-size:28px}.cr-pop.big{color:#7dffb0;font-size:28px}.cr-pop.fish{color:#8fd8ff}
@keyframes cr-up{0%{opacity:0;margin-top:0;scale:.6}15%{opacity:1;scale:1.15}100%{opacity:0;margin-top:-70px;scale:1}}
.cr-combo{position:absolute;top:84px;left:50%;transform:translateX(-50%);z-index:4;pointer-events:none;padding:4px 14px;border-radius:20px;background:rgba(0,0,0,.45);color:#fff;font-weight:800;font-size:18px;white-space:nowrap}
.cr-combo b{color:#ffd23f}.cr-combo.shield{background:rgba(255,170,0,.7)}
`;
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
    <div class="cr-combo" data-combo style="opacity:0"></div>
    <div class="touch">
      <div></div>
      <button data-k="jump" class="jump">SALTAR</button>
    </div>
    <div class="hud-hint">ESPACIO, ↑ o W para saltar · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const style = document.createElement('style');
  style.textContent = CSS;
  hud.appendChild(style);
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
  const fishMeshes = new Map(); // id de pescado → mesh
  // pescados: cuerpo ovalado + cola; el dorado brilla
  const fishGeo = {
    body: new THREE.SphereGeometry(0.5, 14, 10),
    tail: new THREE.ConeGeometry(0.3, 0.5, 4),
    eye: new THREE.SphereGeometry(0.07, 8, 6),
  };
  const fishMat = {
    fish: new THREE.MeshStandardMaterial({ color: 0x6ec6ff, roughness: 0.4, emissive: 0x1a4a70 }),
    golden: new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.25, metalness: 0.5, emissive: 0xaa6a00 }),
    eye: new THREE.MeshBasicMaterial({ color: 0x111111 }),
  };
  function makeFish(kind) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(fishGeo.body, fishMat[kind]);
    body.scale.set(1.2, 0.65, 0.5);
    const tail = new THREE.Mesh(fishGeo.tail, fishMat[kind]);
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = 0.75;
    tail.scale.set(1, 1, 0.4);
    const eye = new THREE.Mesh(fishGeo.eye, fishMat.eye);
    eye.position.set(-0.4, 0.1, 0.25);
    g.add(body, tail, eye);
    if (kind === 'golden') g.scale.setScalar(1.3);
    return g;
  }
  // burbuja dorada del imparable
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shieldMesh.visible = false;
  scene.add(shieldMesh);

  function popup(text, wx, wy, cls = '') {
    const v = new THREE.Vector3(wx, wy, 0).project(camera);
    const el = document.createElement('div');
    el.className = `cr-pop ${cls}`;
    el.textContent = text;
    el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
    hud.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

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
    for (const m of fishMeshes.values()) scene.remove(m);
    fishMeshes.clear();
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
        const m = multOfStreak(run.streak);
        store.addCoins(m); // cada gato saltado es también una moneda para la tienda (más con racha)
        audio.play('coin');
        if (m > 1) popup(`+${m}`, run.x, run.y + 1.8, 'gold');
      } else if (ev === 'close') {
        store.addCoins(1);
        popup('¡Justo!', run.x + 1, run.y + 2.4, 'big');
      } else if (ev === 'smash') audio.play('kick');
      else if (ev.startsWith('streak:')) {
        popup(`¡Racha de ${ev.slice(7)}!`, run.x, run.y + 3.2, 'big');
        audio.play('power');
      } else if (ev === 'fish') {
        store.addCoins(2);
        audio.play('munch');
        popup('+2', run.x, run.y + 1.8, 'fish');
      } else if (ev === 'golden') {
        store.addCoins(5);
        audio.play('golden');
        popup('¡Imparable!', run.x, run.y + 3, 'gold');
      } else if (ev === 'shield_end') audio.play('click');
      else if (ev === 'stumble') audio.play('yelp'); // chocaste un gato: el gordo se acerca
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

  function syncFish() {
    const alive = new Set();
    for (const f of run.items) {
      if (f.done) continue;
      alive.add(f.id);
      let m = fishMeshes.get(f.id);
      if (!m) {
        m = makeFish(f.kind);
        scene.add(m);
        fishMeshes.set(f.id, m);
      }
      m.position.set(f.x, CFG.fishHeight + Math.sin(t * 5 + f.id) * 0.15, 0);
      m.rotation.z = Math.sin(t * 6 + f.id) * 0.15;
    }
    for (const [id, m] of fishMeshes) {
      if (!alive.has(id)) {
        scene.remove(m);
        fishMeshes.delete(id);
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
    syncFish();
    shieldMesh.visible = !dead && run.shield > 0 && (run.shield > 1.2 || Math.floor(t * 8) % 2 === 0);
    shieldMesh.position.set(run.x, y + 0.7, 0);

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
    const sig = `${state}|${run.streak}|${Math.ceil(run.shield)}|${run.score}|${shownBest}|${newRecord}|${store.coins()}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = run.score;
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = `🏆 Récord ${shownBest}`;
    const cb = $('[data-combo]');
    const shielded = run.shield > 0;
    cb.style.opacity = state === 'playing' && (shielded || run.streak >= 3) ? 1 : 0;
    cb.classList.toggle('shield', shielded);
    cb.innerHTML = shielded
      ? `<span>Imparable</span> <b>${Math.ceil(run.shield)}</b>`
      : `<span>Racha</span> <b>${run.streak}</b>${multOfStreak(run.streak) > 1 ? ` · <b>x${multOfStreak(run.streak)}</b>` : ''}`;
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Cuerda floja</h1>
        <p>Corré por la soga y saltá a los gatos.</p>
        <p class="dim">Cada gato esquivado es un punto y una moneda. Si chocás uno, tropezás y el gato gordo que te persigue se acerca. Si te alcanza, empezás de nuevo${best ? ` (récord: ${best})` : ''}.</p>
        <p class="dim">Juntá pescados en lo alto del salto: el dorado te hace imparable. Cada 5 gatos seguidos el gordo retrocede.</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'dead') {
      msg = `<h1>${newRecord ? '¡Nuevo récord!' : '¡Te alcanzó el gato gordo!'}</h1>
        <p>${run.score} ${run.score === 1 ? 'gato saltado' : 'gatos saltados'} · récord ${best}</p>
        <p class="dim">Mejor racha: ${run.bestStreak}</p>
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
      for (const g of Object.values(fishGeo)) g.dispose();
      for (const m of Object.values(fishMat)) m.dispose();
      shieldMesh.geometry.dispose();
      shieldMesh.material.dispose();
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
