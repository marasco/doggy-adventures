import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createCat, disposeCats } from '../cat-rope/cats.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { setupRenderer, addEnvironment, disposeEnvironment, createSun, canvasTexture } from '../../shared/quality.js';
import { MAP, COLS, ROWS, DX, DY, CFG, createGame, step, pos, loseLife } from './maze.js';

const BEST_KEY = 'doggy-adventures:maze:best-score';
const S = 2; // lado de cada casilla (unidades de mundo)
const END_DELAY = 3.4; // segundos entre el final y volver al menú (con el telón)
const READY_TIME = 1.6; // pausa "¡Listo!" al empezar y después de perder una vida
const DIE_TIME = 1.5;
const CAT_COLORS = [0, 1, 2, 3];
const toX = (x) => (x - (COLS - 1) / 2) * S;
const toZ = (y) => (y - (ROWS - 1) / 2) * S;

export function start(container, { exit }) {
  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  setupRenderer(renderer, { exposure: 1.05 });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0d1f);
  addEnvironment(renderer, scene, { intensity: 0.4 });
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 300);
  const audio = createAudio('maze');
  const disposables = [];
  const own = (x) => (disposables.push(x), x);

  // luces
  scene.add(new THREE.HemisphereLight(0xaab8ff, 0x1a1030, 0.9));
  const sun = createSun({ intensity: 1.9, offset: [-10, 30, 14], area: 52, far: 120, mapSize: 2048 });
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);

  // ---------- el laberinto ----------
  const gridTex = own(canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#0d1230';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,150,255,.16)';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, { repeat: [COLS + 6, ROWS + 6], anisotropy: 8 }));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry((COLS + 6) * S, (ROWS + 6) * S), own(new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.85, metalness: 0 })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallCells = [];
  let doorCell = null;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (MAP[y][x] === '#') wallCells.push([x, y]);
    else if (MAP[y][x] === '-') doorCell = [x, y];
  }
  const wallGeo = own(new RoundedBoxGeometry(S * 0.94, 1.5, S * 0.94, 3, 0.3));
  const wallMat = own(new THREE.MeshStandardMaterial({ color: 0x2f45d6, roughness: 0.35, metalness: 0.25, emissive: 0x0a1470, emissiveIntensity: 0.55 }));
  const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallCells.length);
  walls.castShadow = true;
  walls.receiveShadow = true;
  const capGeo = own(new RoundedBoxGeometry(S * 0.66, 0.16, S * 0.66, 2, 0.07));
  const capMat = own(new THREE.MeshStandardMaterial({ color: 0x8aa2ff, roughness: 0.3, emissive: 0x4a62e0, emissiveIntensity: 0.5 }));
  const caps = new THREE.InstancedMesh(capGeo, capMat, wallCells.length);
  const m4 = new THREE.Matrix4();
  wallCells.forEach(([x, y], i) => {
    m4.makeTranslation(toX(x), 0.75, toZ(y));
    walls.setMatrixAt(i, m4);
    m4.makeTranslation(toX(x), 1.56, toZ(y));
    caps.setMatrixAt(i, m4);
  });
  scene.add(walls, caps);
  if (doorCell) {
    const door = new THREE.Mesh(own(new THREE.BoxGeometry(S * 0.96, 0.2, 0.28)), own(new THREE.MeshStandardMaterial({ color: 0xff7ad9, emissive: 0xff3fa8, emissiveIntensity: 0.6 })));
    door.position.set(toX(doorCell[0]), 0.5, toZ(doorCell[1]));
    scene.add(door);
  }

  // huesitos (esferas) y huesos grandes (modelo de hueso que gira)
  const pelletIdx = [];
  const bigBones = [];
  const treatGeo = own(new THREE.SphereGeometry(0.17, 12, 8));
  const treatMat = own(new THREE.MeshStandardMaterial({ color: 0xfff1c2, roughness: 0.4, emissive: 0xffd27a, emissiveIntensity: 0.35 }));
  let nTreats = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (MAP[y][x] === '.') nTreats++;
  const treats = new THREE.InstancedMesh(treatGeo, treatMat, nTreats);
  treats.castShadow = false;
  {
    let i = 0;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (MAP[y][x] === '.') { m4.makeTranslation(toX(x), 0.42, toZ(y)); treats.setMatrixAt(i, m4); pelletIdx[y * COLS + x] = i++; }
    }
  }
  scene.add(treats);
  const boneMat = own(new THREE.MeshStandardMaterial({ color: 0xfff4d6, roughness: 0.35, emissive: 0xffc860, emissiveIntensity: 0.45 }));
  const boneShaft = own(new THREE.CylinderGeometry(0.17, 0.17, 0.95, 12));
  const boneKnob = own(new THREE.SphereGeometry(0.27, 14, 10));
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (MAP[y][x] !== 'o') continue;
    const b = new THREE.Group();
    const sh = new THREE.Mesh(boneShaft, boneMat);
    sh.rotation.z = Math.PI / 2;
    b.add(sh);
    for (const sx of [-1, 1]) for (const sz of [-0.16, 0.16]) {
      const k = new THREE.Mesh(boneKnob, boneMat);
      k.position.set(sx * 0.5, 0, sz);
      b.add(k);
    }
    b.position.set(toX(x), 0.7, toZ(y));
    b.scale.setScalar(1.15);
    b.castShadow = true;
    b.userData = { x, y };
    scene.add(b);
    bigBones.push(b);
  }

  // ---------- doggy y los gatos ----------
  const gameState = createGame((Math.random() * 2 ** 31) | 0);
  const fit = (root, length) => {
    // escala el modelo para que mida `length` de largo (cada modelo tiene su propio tamaño)
    root.scale.setScalar(1);
    root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    return length / Math.max(size.x, size.z, 0.01);
  };
  const dog = createDachshund(store.equipped(), store.dog());
  dog.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const dogHolder = new THREE.Group();
  dogHolder.add(dog.root);
  dog.root.scale.setScalar(fit(dog.root, 3.6));
  scene.add(dogHolder);

  const shellMat = own(new THREE.MeshBasicMaterial({ color: 0x3b6bff, transparent: true, opacity: 0.72, depthWrite: false }));
  const shellGeo = own(new THREE.SphereGeometry(0.85, 16, 12));
  const eyeGeo = own(new THREE.SphereGeometry(0.17, 10, 8));
  const eyeMat = own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const pupGeo = own(new THREE.SphereGeometry(0.08, 8, 6));
  const pupMat = own(new THREE.MeshBasicMaterial({ color: 0x111111 }));
  const catViews = gameState.cats.map((c, i) => {
    const cat = createCat(CAT_COLORS[i]);
    cat.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const holder = new THREE.Group();
    holder.add(cat.root);
    cat.root.scale.setScalar(fit(cat.root, 3.3));
    const shell = new THREE.Mesh(shellGeo, shellMat.clone());
    shell.position.y = 1.0;
    shell.scale.set(1.8, 1.8, 1.45);
    shell.visible = false;
    holder.add(shell);
    const eyes = new THREE.Group();
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(0.25, 0.9, s * 0.36);
      const pu = new THREE.Mesh(pupGeo, pupMat);
      pu.position.set(0.1, 0, 0);
      e.add(pu);
      eyes.add(e);
    }
    eyes.visible = false;
    holder.add(eyes);
    scene.add(holder);
    return { cat, holder, shell, eyes, yaw: Math.PI };
  });

  // partículas simples (puntos al comer, polvo)
  const popSprites = [];
  function popText(text, x, z, color = '#ffe066') {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    g.font = '800 44px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = '#000a'; g.strokeText(text, 64, 34);
    g.fillStyle = color; g.fillText(text, 64, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(3.2, 1.6, 1);
    sp.position.set(x, 2.2, z);
    scene.add(sp);
    popSprites.push({ sp, t: 0 });
  }
  const dustGeo = own(new THREE.SphereGeometry(0.14, 6, 5));
  const dust = [];
  function burst(x, z, color = 0xffe066, n = 10) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 3;
      m.position.set(x, 0.8, z);
      scene.add(m);
      dust.push({ m, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2 + Math.random() * 3, life: 0.7 });
    }
  }

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0</span><small data-sub>puntos</small></div>
      <div class="hud-stats">
        <span data-lives></span><span data-coins></span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div class="touch">
      <div class="dpad"><button data-k="up">▲</button><button data-k="left">◀</button><button data-k="down">▼</button><button data-k="right">▶</button></div>
      <div></div>
    </div>
    <div class="hud-hint">Flechas o WASD para moverte · comé todos los huesitos · el hueso grande asusta a los gatos · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let state = 'ready'; // ready | playing | dying | respawn | done
  let timer = 0;
  let t = 0;
  let raf = 0;
  let exiting = false;
  let best = loadBest(BEST_KEY);
  let newRecord = false;
  let wantTimer = 0;
  let want = -1;
  let chompCool = 0;
  let wasScared = false;
  const keys = [];
  const touchDirs = [];

  // ---------- entrada ----------
  const KEYDIR = { ArrowUp: 0, KeyW: 0, ArrowLeft: 1, KeyA: 1, ArrowDown: 2, KeyS: 2, ArrowRight: 3, KeyD: 3 };
  function leave() {
    if (exiting) return;
    exiting = true;
    exit();
  }
  function press(d) {
    want = d;
    wantTimer = 0.4;
    if (state === 'ready') begin();
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if (e.code in KEYDIR) {
      e.preventDefault();
      if (e.repeat) return;
      keys.push(KEYDIR[e.code]);
      press(KEYDIR[e.code]);
    } else if (state === 'ready' && ['Space', 'Enter'].includes(e.code)) begin();
  }
  function onKeyUp(e) {
    if (!(e.code in KEYDIR)) return;
    const i = keys.lastIndexOf(KEYDIR[e.code]);
    if (i >= 0) keys.splice(i, 1);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  const TOUCH = { up: 0, left: 1, down: 2, right: 3 };
  hud.querySelectorAll('.touch button').forEach((btn) => {
    const d = TOUCH[btn.dataset.k];
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); touchDirs.push(d); press(d); });
    const up = () => { const i = touchDirs.lastIndexOf(d); if (i >= 0) touchDirs.splice(i, 1); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });
  // deslizar el dedo sobre el juego también mueve a doggy
  let sw = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { sw = { x: e.clientX, y: e.clientY }; if (state === 'ready') begin(); });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    if (Math.hypot(dx, dy) < 24) return;
    press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : dy > 0 ? 2 : 0);
    sw = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', () => (sw = null));
  function toggleMute() {
    $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊';
  }
  $('[data-mute]').addEventListener('click', toggleMute);

  function begin() {
    audio.unlock();
    audio.startMusic();
    state = 'respawn';
    timer = READY_TIME;
  }

  // ---------- final ----------
  function finish(won) {
    state = 'done';
    timer = END_DELAY;
    newRecord = gameState.score > best;
    if (newRecord) { best = gameState.score; saveBest(BEST_KEY, best); }
    if (won) { store.addCoins(10); audio.play('win'); if (newRecord) audio.play('record'); } else audio.play('gameover');
  }

  // ---------- eventos del juego ----------
  function onEvents(events) {
    for (const ev of events) {
      if (ev.type === 'pellet') {
        if (chompCool <= 0) { audio.play('chomp'); chompCool = 0.09; }
        m4.makeScale(0, 0, 0);
        treats.setMatrixAt(pelletIdx[ev.y * COLS + ev.x], m4);
        treats.instanceMatrix.needsUpdate = true;
      } else if (ev.type === 'power') {
        audio.play('power');
        const b = bigBones.find((o) => o.userData.x === ev.x && o.userData.y === ev.y);
        if (b) b.visible = false;
        burst(toX(ev.x), toZ(ev.y), 0xfff4d6, 14);
      } else if (ev.type === 'eatCat') {
        audio.play('eatcat');
        store.addCoins(1);
        const c = gameState.cats[ev.id];
        const p = pos(c);
        popText(String(ev.points), toX(p.x), toZ(p.y));
        burst(toX(p.x), toZ(p.y), 0x6f9bff, 14);
      } else if (ev.type === 'dead') {
        state = 'dying';
        timer = DIE_TIME;
        audio.play('caught');
      } else if (ev.type === 'win') {
        finish(true);
      }
    }
  }

  // ---------- bucle ----------
  const dogView = { yaw: 0, spin: 0, scale: 1 };
  function dirYaw(d) {
    return Math.atan2(-DY[d], DX[d]);
  }
  function turnTo(cur, target, k) {
    let d = target - cur;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return cur + d * k;
  }

  function simulate(dt) {
    t += dt;
    chompCool -= dt;
    if (state === 'playing') wantTimer -= dt; // en las pausas la dirección pedida espera
    // dirección pedida: la última tecla que sigue apretada, o la que se tocó hace un instante
    const held = keys.length ? keys[keys.length - 1] : touchDirs.length ? touchDirs[touchDirs.length - 1] : -1;
    if (held >= 0) { want = held; wantTimer = 0.4; } else if (wantTimer <= 0) want = -1;

    if (state === 'playing') {
      onEvents(step(gameState, { want }, dt));
      if (gameState.scared > 0 && !wasScared) wasScared = true;
      if (gameState.scared <= 0) wasScared = false;
    } else if (state === 'dying') {
      timer -= dt;
      if (timer <= 0) {
        loseLife(gameState);
        if (gameState.over) finish(false);
        else { state = 'respawn'; timer = READY_TIME; }
      }
    } else if (state === 'respawn') {
      timer -= dt;
      if (timer <= 0) state = 'playing';
    } else if (state === 'done') {
      timer -= dt;
      if (timer <= 0.7) curtain.close();
      if (timer <= 0) leave();
    }
  }

  function updateViews(dt) {
    const d = gameState.dog;
    const dp = pos(d);
    const moving = d.dir >= 0 && (state === 'playing' || state === 'done');
    const face = d.dir >= 0 ? d.dir : d.face;
    dogView.yaw = turnTo(dogView.yaw, dirYaw(face), 1 - Math.exp(-dt * 18));
    let y = 0;
    if (state === 'dying') {
      const k = 1 - Math.max(0, timer) / DIE_TIME;
      dogView.spin += dt * 14;
      dogHolder.rotation.y = dogView.yaw + dogView.spin;
      dogHolder.scale.setScalar(Math.max(0.01, 1 - k));
      y = Math.sin(k * Math.PI) * 1.2;
    } else {
      dogView.spin = 0;
      dogHolder.rotation.y = state === 'done' && gameState.won ? t * 6 : dogView.yaw;
      dogHolder.scale.setScalar(1);
      y = state === 'done' && gameState.won ? Math.abs(Math.sin(t * 7)) * 0.6 : 0;
    }
    dogHolder.position.set(toX(dp.x), y, toZ(dp.y));
    dog.update(dt, { dir: 1, speed: moving ? 7 : 0, grounded: true, vy: 0, time: t });

    const scaredLeft = gameState.scared;
    gameState.cats.forEach((c, i) => {
      const v = catViews[i];
      const p = pos(c);
      const face = c.dir >= 0 ? c.dir : 1;
      v.yaw = turnTo(v.yaw, dirYaw(face), 1 - Math.exp(-dt * 14));
      const eaten = c.state === 'eaten';
      v.cat.root.visible = !eaten;
      v.eyes.visible = eaten;
      const scared = c.scared && !eaten;
      v.shell.visible = scared;
      if (scared) {
        const blink = scaredLeft < 2 && Math.floor(t * 6) % 2 === 0;
        v.shell.material.color.setHex(blink ? 0xffffff : 0x3b6bff);
        v.shell.material.opacity = blink ? 0.8 : 0.72;
      }
      const bob = c.state === 'house' ? Math.sin(t * 5 + i) * 0.12 : eaten ? 0.25 + Math.sin(t * 9) * 0.06 : 0;
      v.holder.position.set(toX(p.x), bob, toZ(p.y));
      v.holder.rotation.y = v.yaw + (eaten ? 0 : Math.PI);
      v.eyes.rotation.y = 0;
      const walking = state === 'playing' && c.state !== 'house';
      v.cat.update(walking ? dt : 0, t, scared ? 2.2 : c.state === 'leave' ? 2.6 : 3.2);
      v.holder.scale.setScalar(scared ? 0.92 : 1);
    });

    bigBones.forEach((b, i) => {
      b.rotation.y = t * 2 + i;
      b.position.y = 0.75 + Math.sin(t * 3 + i) * 0.1;
    });
    treatMat.emissiveIntensity = 0.3 + Math.sin(t * 4) * 0.08;

    for (let i = popSprites.length - 1; i >= 0; i--) {
      const s = popSprites[i];
      s.t += dt;
      s.sp.position.y = 2.2 + s.t * 2;
      s.sp.material.opacity = Math.max(0, 1 - s.t / 1.1);
      if (s.t >= 1.1) { scene.remove(s.sp); s.sp.material.map.dispose(); s.sp.material.dispose(); popSprites.splice(i, 1); }
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const p = dust[i];
      p.life -= dt;
      p.vy -= 9 * dt;
      p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y += p.vy * dt;
      p.m.material.opacity = Math.max(0, p.life / 0.7);
      if (p.life <= 0 || p.m.position.y < 0) { scene.remove(p.m); p.m.material.dispose(); dust.splice(i, 1); }
    }
  }

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // cámara casi desde arriba, un poco inclinada para que se vean los gatos y las paredes en relieve
    const tilt = (22 * Math.PI) / 180;
    const halfH = (ROWS * S) / 2 + 3.2;
    const halfW = (COLS * S) / 2 + 2.6;
    const tanV = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max((halfH * Math.cos(tilt) + 1.2) / tanV, halfW / camera.aspect / tanV) * 1.04;
    camera.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist);
    camera.lookAt(0, 0, 0.6);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let lastHud = '';
  function updateHud() {
    const sig = `${state}|${gameState.score}|${gameState.lives}|${best}|${newRecord}|${store.coins()}|${gameState.left}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = String(gameState.score);
    $('[data-sub]').textContent = `quedan ${gameState.left} huesitos`;
    $('[data-lives]').textContent = '🐶'.repeat(Math.max(0, gameState.lives - (state === 'dying' ? 1 : 0)));
    $('[data-coins]').innerHTML = `<span class="coin"></span>${store.coins()}`;
    $('[data-best]').textContent = best ? `🏆 Mejor ${best}` : '';
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Laberinto de gatos</h1>
        <p>Comé todos los huesitos sin que te agarren los gatos.</p>
        <p class="dim">El hueso grande los asusta un rato: ¡ahí te los podés comer!</p>
        <p class="dim">Apretá una flecha para empezar</p>`;
    } else if (state === 'respawn') msg = '<h1>¡Listo!</h1>';
    else if (state === 'done') {
      msg = gameState.won
        ? `<h1>${newRecord ? '¡Nuevo récord!' : '¡Laberinto limpio!'}</h1><p>${gameState.score} puntos${best ? ` · mejor ${best}` : ''}</p>`
        : `<h1>¡Te atraparon!</h1><p>${gameState.score} puntos · quedaban ${gameState.left} huesitos</p>`;
    }
    $('[data-msg]').innerHTML = msg;
  }

  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    simulate(dt);
    updateViews(dt);
    renderer.render(scene, camera);
    updateHud();
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__maze = { g: gameState, get state() { return state; }, press, begin };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      disposables.forEach((o) => o.dispose?.());
      walls.dispose();
      caps.dispose();
      treats.dispose();
      catViews.forEach((v) => v.shell.material.dispose());
      popSprites.forEach((s) => { s.sp.material.map.dispose(); s.sp.material.dispose(); });
      dust.forEach((p) => p.m.material.dispose());
      dog.dispose?.();
      disposeCats();
      disposeEnvironment(scene);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
