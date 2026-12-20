import * as THREE from 'three';
import { createDachshund } from '../dachshund-jump/dachshund.js';
import { createAudio } from '../../shared/audio.js';
import { loadBest, saveBest } from '../../shared/record.js';
import { store } from '../../shared/store.js';
import { createCurtain } from '../../shared/curtain.js';
import { CFG, createPuzzle, nearestPiece, dropPiece, slotCenter, slotAt, placedCount, isComplete, clampToRoom, pickTemplate, TEMPLATE_COUNT, EXTRA, nextStreak, streakBonus, starsFor, pickGolden, spawnBonePos } from './puzzle.js';
import { drawPicture, PICTURE_NAMES } from './pictures.js';
import { createPieceMeshes } from './pieces.js';
import { buildPuzzleWorld } from './world.js';

const BEST_KEY = 'doggy-adventures:puzzle:best-time';
const BEST_STARS_KEY = 'doggy-adventures:puzzle:best-streak';
const LAST_KEY = 'doggy-adventures:puzzle:last-picture';
const SPEED = 7.6;
const FLOOR_Y = 0.03; // altura de las piezas sobre la alfombra
const BOARD_Y = 0.35; // altura de las piezas puestas sobre el tablero
const CARRY_Y = 1.1; // altura de la pieza que lleva doggy (la lleva adelante, justo donde la va a soltar)
const END_DELAY = 3.4; // segundos entre completar y volver al menú (con el telón)

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function start(container, { exit }) {
  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'game-canvas';
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 200);
  camera.up.set(0, 0, -1); // arriba de la pantalla = -z
  const world = buildPuzzleWorld(scene, renderer);
  const audio = createAudio('puzzle');

  const dog = createDachshund(store.equipped(), store.dog());
  dog.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  dog.root.scale.setScalar(2.2); // visto desde arriba doggy es angosto: se agranda para que se vea bien
  scene.add(dog.root);

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-top">
      <div class="hud-score"><span data-score>0/12</span><small data-picture>piezas</small></div>
      <div class="hud-stats">
        <span data-time>⏱ 0:00</span><span data-best></span>
        <button class="mute" data-mute title="Sonido (M)">🔊</button>
      </div>
    </div>
    <div class="hud-center" data-msg></div>
    <div data-toast style="position:absolute;left:50%;top:22%;transform:translateX(-50%);pointer-events:none;font-weight:800;font-size:clamp(20px,3.4vw,34px);text-shadow:0 2px 8px #000;opacity:0;transition:opacity .25s;white-space:nowrap"></div>
    <div data-gold style="position:absolute;left:12px;bottom:56px;pointer-events:none;font-weight:700;font-size:14px;text-shadow:0 1px 4px #000;color:#ffd23f"></div>
    <div class="touch">
      <div class="dpad"><button data-k="up">▲</button><button data-k="left">◀</button><button data-k="down">▼</button><button data-k="right">▶</button></div>
      <button data-k="act" class="jump" data-act>AGARRAR</button>
    </div>
    <div class="hud-hint" data-hint>Flechas o WASD para moverte · ESPACIO para agarrar y soltar · M sonido · ESC menú</div>`;
  container.appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const curtain = createCurtain(container);

  // ---------- estado ----------
  let puzzle = null;
  let pieces = null; // { meshes, dispose }
  let pictureCanvas = null;
  let pictureTex = null;
  let pictureName = '';
  let state = 'ready'; // ready | playing | done
  let t = 0; // reloj del juego (animaciones)
  let elapsed = 0; // segundos jugando
  let doneTimer = 0;
  let newRecord = false;
  let best = loadBest(BEST_KEY); // mejor tiempo (0 = ninguno)
  let carried = null;
  // extras: racha de piezas, pieza dorada, huesos bonus
  let streak = 0;
  let maxStreak = 0;
  let lastPlaceT = -99;
  let bestStreak = loadBest(BEST_STARS_KEY);
  let goldenId = -1;
  let goldDone = false;
  let boneTaken = 0;
  let boneTimer = 8;
  let goldSpark = 0;
  let stars = 0;
  let toastTimer = 0;
  const bones = [];
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, roughness: 0.4, emissive: 0xffc860, emissiveIntensity: 0.5 });
  const boneShaft = new THREE.CylinderGeometry(0.15, 0.15, 0.9, 10);
  const boneKnob = new THREE.SphereGeometry(0.24, 12, 8);
  function makeBone(x, z) {
    const b = new THREE.Group();
    const sh = new THREE.Mesh(boneShaft, boneMat);
    sh.rotation.z = Math.PI / 2;
    b.add(sh);
    for (const sx of [-1, 1]) for (const sz of [-0.14, 0.14]) {
      const k = new THREE.Mesh(boneKnob, boneMat);
      k.position.set(sx * 0.46, 0, sz);
      b.add(k);
    }
    b.scale.setScalar(1.2);
    b.position.set(x, 0.5, z);
    scene.add(b);
    return { mesh: b, x, z, life: EXTRA.boneLife };
  }
  function toast(label, value, color = '#ffe066') {
    const el = $('[data-toast]');
    el.innerHTML = `<span style="color:${color}">${label}</span> <span style="color:#fff">${value}</span>`;
    el.style.opacity = '1';
    toastTimer = 1.6;
  }
  function stepExtras(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) $('[data-toast]').style.opacity = '0';
    }
    if (state !== 'playing') return;
    boneTimer -= dt;
    if (boneTimer <= 0 && bones.length < 1) {
      const [bx, bz] = spawnBonePos(puzzle, pos);
      bones.push(makeBone(bx, bz));
      audio.play('point');
      boneTimer = EXTRA.boneEvery[0] + Math.random() * (EXTRA.boneEvery[1] - EXTRA.boneEvery[0]);
    }
    for (let i = bones.length - 1; i >= 0; i--) {
      const b = bones[i];
      b.life -= dt;
      b.mesh.rotation.y = t * 2.5;
      b.mesh.position.y = 0.55 + Math.sin(t * 4) * 0.12;
      b.mesh.visible = b.life > 3 || Math.floor(t * 8) % 2 === 0;
      if (Math.hypot(b.x - pos.x, b.z - pos.z) < EXTRA.boneRange) {
        elapsed = Math.max(0, elapsed - EXTRA.boneBonus);
        boneTaken++;
        audio.play('bone');
        burst(b.x, 0.6, b.z, 14, [0xfff4d6, 0xffc860, 0xffffff], 3.5, 0.6);
        toast('Hueso', `−${EXTRA.boneBonus} s`, '#fff4d6');
      } else if (b.life > 0) continue;
      scene.remove(b.mesh);
      bones.splice(i, 1);
    }
    // la pieza dorada suelta chispas
    if (goldenId >= 0 && !goldDone) {
      goldSpark -= dt;
      const gp = puzzle.pieces[goldenId];
      if (goldSpark <= 0 && gp.state !== 'placed') {
        goldSpark = 0.35;
        const m = pieces.meshes[goldenId];
        burst(m.position.x, m.position.y + 0.3, m.position.z, 2, [0xffd23f, 0xffffff], 1.2, 0.6, 2);
      }
    }
  }
  let raf = 0;
  let exiting = false;
  const pos = { x: -0.5, z: 0 };
  const vel = { x: 0, z: 0 };
  let yaw = 0;
  const keys = new Set();
  const touch = new Set();
  const anims = new Map(); // pieza → { t, dur, from, to, arc, spin }
  let flashes = []; // marcas rojas cuando se suelta en una casilla equivocada
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.55, depthWrite: false });
  const flashGeo = new THREE.PlaneGeometry(CFG.size, CFG.size);
  const hintMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.4, depthWrite: false });
  const hint = new THREE.Mesh(flashGeo, hintMat); // casilla del tablero sobre la que se soltaría la pieza
  hint.rotation.x = -Math.PI / 2;
  hint.visible = false;
  scene.add(hint);

  // partículas (chispas y confeti) en un solo InstancedMesh
  const MAXP = 400;
  const pGeo = new THREE.PlaneGeometry(0.28, 0.18);
  const pMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false });
  const pMesh = new THREE.InstancedMesh(pGeo, pMat, MAXP);
  pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pMesh.frustumCulled = false;
  const parts = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpS = new THREE.Vector3(1, 1, 1);
  const tmpP = new THREE.Vector3();
  const tmpC = new THREE.Color();
  scene.add(pMesh);
  function burst(x, y, z, n, colors, power = 4, life = 0.9, gravity = 9) {
    for (let i = 0; i < n && parts.length < MAXP; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random()) * power;
      parts.push({ x, y, z, vx: Math.cos(a) * sp, vy: 2 + Math.random() * power, vz: Math.sin(a) * sp, rx: Math.random() * 6, ry: Math.random() * 6, life, max: life, g: gravity, c: colors[(Math.random() * colors.length) | 0], s: 0.7 + Math.random() * 0.8 });
    }
  }
  function updateParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0 || p.y < 0) { parts.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += dt * 8; p.ry += dt * 6;
    }
    parts.forEach((p, i) => {
      tmpE.set(-Math.PI / 2 + Math.sin(p.rx) * 0.9, p.ry, 0);
      tmpQ.setFromEuler(tmpE);
      const k = Math.min(1, p.life / (p.max * 0.35)) * p.s;
      tmpS.setScalar(k);
      tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ, tmpS);
      pMesh.setMatrixAt(i, tmpM);
      pMesh.setColorAt(i, tmpC.set(p.c));
    });
    pMesh.count = parts.length;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }

  // ondas doradas al encajar una pieza
  const ringGeo = new THREE.RingGeometry(0.85, 1, 40);
  ringGeo.rotateX(-Math.PI / 2);
  let rings = [];
  function ring(x, z) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, BOARD_Y + 0.05, z);
    scene.add(m);
    rings.push({ m, t: 0 });
  }
  function updateRings(dt) {
    for (const r of rings) {
      r.t += dt;
      const k = r.t / 0.6;
      r.m.scale.setScalar(0.6 + k * 2);
      r.m.material.opacity = Math.max(0, 0.8 * (1 - k));
    }
    rings = rings.filter((r) => (r.t < 0.6 ? true : (scene.remove(r.m), r.m.material.dispose(), false)));
  }
  // polvito bajo las patas de doggy al correr
  let dustAcc = 0;
  function stepDust(dt) {
    if (state === 'done') return;
    const sp = Math.hypot(vel.x, vel.z);
    if (sp < 3) return;
    dustAcc += dt;
    if (dustAcc < 0.09) return;
    dustAcc = 0;
    burst(pos.x - Math.cos(yaw) * 0.9, 0.08, pos.z + Math.sin(yaw) * 0.9, 2, [0xd9c9a3, 0xb9a98a], 0.7, 0.4, 1.5);
  }

  // ---------- rompecabezas nuevo ----------
  function newPuzzle() {
    pieces?.dispose();
    pieces?.meshes.forEach((m) => scene.remove(m));
    pictureTex?.dispose();
    let last = -1;
    try { last = Number(localStorage.getItem(LAST_KEY)); if (Number.isNaN(last)) last = -1; } catch {}
    const tpl = pickTemplate(last); // siempre un dibujo distinto del anterior
    try { localStorage.setItem(LAST_KEY, String(tpl)); } catch {}
    const seed = (Math.random() * 2 ** 31) | 0;
    pictureCanvas = drawPicture(tpl, seed);
    pictureName = PICTURE_NAMES[tpl % TEMPLATE_COUNT];
    pictureTex = new THREE.CanvasTexture(pictureCanvas);
    pictureTex.colorSpace = THREE.SRGBColorSpace;
    pictureTex.anisotropy = 8;
    puzzle = createPuzzle(seed);
    pieces = createPieceMeshes(puzzle, pictureTex);
    pieces.meshes.forEach((m) => scene.add(m));
    world.setBoardPicture(pictureCanvas, puzzle.cols, puzzle.rows);
    carried = null;
    anims.clear();
    goldenId = pickGolden(puzzle);
    goldDone = false;
    streak = 0;
    maxStreak = 0;
    syncPieces(0);
  }

  // ---------- entrada ----------
  const MOVE = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] };
  const ACT = ['Space', 'KeyE', 'Enter'];
  function leave() {
    if (exiting) return;
    exiting = true;
    exit();
  }
  function onKeyDown(e) {
    if (e.code === 'Escape') return leave();
    if (e.code === 'KeyM') return toggleMute();
    if ([...Object.values(MOVE).flat(), ...ACT].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (ACT.includes(e.code)) act();
    else if (state === 'ready' && Object.values(MOVE).flat().includes(e.code)) begin();
  }
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  hud.querySelectorAll('.touch button').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (k === 'act') act();
      else {
        touch.add(k);
        if (state === 'ready') begin();
      }
    });
    const up = () => touch.delete(k);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });
  function toggleMute() {
    $('[data-mute]').textContent = audio.toggleMute() ? '🔇' : '🔊';
  }
  $('[data-mute]').addEventListener('click', toggleMute);
  renderer.domElement.addEventListener('pointerdown', () => { if (state === 'ready') begin(); });

  function begin() {
    audio.unlock();
    state = 'playing';
    audio.startMusic();
    $('[data-hint]').style.opacity = '';
  }

  // ---------- acciones: agarrar / soltar ----------
  function setAnim(p, to, dur, arc = 0, spin = 0) {
    const m = pieces.meshes[p.id];
    anims.set(p.id, { t: 0, dur, from: { x: m.position.x, y: m.position.y, z: m.position.z, yaw: m.rotation.y, s: m.scale.x }, to, arc, spin });
  }
  function act() {
    audio.unlock();
    if (state === 'ready') return begin();
    if (state !== 'playing') return;
    if (carried) return drop();
    const p = nearestPiece(puzzle, pos.x, pos.z, CFG.grabRange);
    if (!p) return;
    carried = p;
    p.state = 'carried';
    anims.delete(p.id);
    audio.play('pick');
    burst(p.x, 0.3, p.z, 6, [0xffffff, 0xffe9a8], 2, 0.35, 6);
  }
  function drop() {
    const p = carried;
    carried = null;
    const dx = Math.cos(yaw) * CFG.reach;
    const dz = -Math.sin(yaw) * CFG.reach;
    let [tx, tz] = clampToRoom(pos.x + dx, pos.z + dz);
    const m = pieces.meshes[p.id];
    const res = dropPiece(puzzle, p, tx, tz);
    if (res.result === 'placed') {
      setAnim(p, { x: p.x, y: BOARD_Y, z: p.z, yaw: 0, s: 1 }, 0.22, 0.5);
      audio.play('snap');
      streak = nextStreak(streak, t - lastPlaceT);
      lastPlaceT = t;
      maxStreak = Math.max(maxStreak, streak);
      const isGold = p.id === goldenId;
      const sec = streakBonus(streak) + (isGold ? EXTRA.goldBonus : 0);
      if (isGold) { goldDone = true; audio.play('golden'); }
      if (sec > 0) {
        elapsed = Math.max(0, elapsed - sec);
        if (isGold) toast('Pieza dorada', `−${sec} s`, '#ffd23f');
        else toast('Racha', `x${streak} −${sec} s`, '#7be0ff');
        if (streak >= 3 && !isGold) audio.play('point');
      }
      ring(p.x, p.z);
      burst(p.x, BOARD_Y + 0.4, p.z, 22, [0xffd23f, 0xffffff, 0xff9f1c, 0x9be564], 4.5, 0.8);
      if (isComplete(puzzle)) finish();
    } else if (res.result === 'wrong') {
      // casilla equivocada: marca roja y la pieza vuelve volando a la alfombra
      const [fx, fz] = slotCenter(res.slot.col, res.slot.row);
      const f = new THREE.Mesh(flashGeo, flashMat.clone());
      f.rotation.x = -Math.PI / 2;
      f.position.set(fx, BOARD_Y + 0.03, fz);
      scene.add(f);
      flashes.push({ mesh: f, t: 0 });
      setAnim(p, { x: p.x, y: FLOOR_Y, z: p.z, yaw: p.yaw, s: 1 }, 0.55, 3.2, 6);
      m.position.set(tx, CARRY_Y, tz);
      audio.play('nope');
      if (streak >= 2) toast('Racha perdida', '', '#ff8a8a');
      streak = 0;
    } else {
      setAnim(p, { x: p.x, y: FLOOR_Y, z: p.z, yaw: p.yaw, s: 1 }, 0.25, 0.6);
      audio.play('drop');
    }
  }

  // ---------- final ----------
  function finish() {
    state = 'done';
    doneTimer = END_DELAY;
    stars = starsFor(elapsed);
    if (maxStreak > bestStreak) { bestStreak = maxStreak; saveBest(BEST_STARS_KEY, bestStreak); }
    for (const b of bones) scene.remove(b.mesh);
    bones.length = 0;
    newRecord = best === 0 || elapsed < best;
    if (newRecord) { best = Math.round(elapsed * 10) / 10; saveBest(BEST_KEY, best); }
    world.showFullPicture(pictureCanvas);
    world.celebrate?.();
    audio.play('win');
    if (newRecord) audio.play('record');
    for (let i = 0; i < 3; i++) setTimeout(() => burst((Math.random() - 0.5) * 20, 9, (Math.random() - 0.5) * 8, 70, [0xff0068, 0xffd23f, 0x4dd0ff, 0x7bd88f, 0xffffff, 0xb28dff], 6, 3.2, 4), i * 420);
  }

  // ---------- simulación ----------
  function syncPieces(dt) {
    for (const p of puzzle.pieces) {
      const m = pieces.meshes[p.id];
      const a = anims.get(p.id);
      if (a) {
        a.t += dt;
        const k = Math.min(1, a.t / a.dur);
        const e = k * k * (3 - 2 * k);
        m.position.set(a.from.x + (a.to.x - a.from.x) * e, a.from.y + (a.to.y - a.from.y) * e + Math.sin(k * Math.PI) * a.arc, a.from.z + (a.to.z - a.from.z) * e);
        m.rotation.y = a.from.yaw + (a.to.yaw - a.from.yaw) * e + a.spin * k;
        m.scale.setScalar(a.from.s + (a.to.s - a.from.s) * e);
        if (k >= 1) anims.delete(p.id);
        continue;
      }
      if (p.state === 'carried') {
        // la lleva adelante, derecha (para poder leer el dibujo), justo donde la va a soltar
        const [cx, cz] = clampToRoom(pos.x + Math.cos(yaw) * CFG.reach, pos.z - Math.sin(yaw) * CFG.reach);
        m.position.set(cx, CARRY_Y + Math.sin(t * 5) * 0.06, cz);
        m.rotation.y = 0;
        m.scale.setScalar(0.9);
        continue;
      }
      const y = p.state === 'placed' ? BOARD_Y : FLOOR_Y;
      m.position.set(p.x, y, p.z);
      m.rotation.y = p.yaw;
      m.scale.setScalar(1);
    }
    if (carried) {
      const [cx, cz] = clampToRoom(pos.x + Math.cos(yaw) * CFG.reach, pos.z - Math.sin(yaw) * CFG.reach);
      const sl = slotAt(cx, cz);
      hint.visible = !!sl;
      if (sl) { const [hx, hz] = slotCenter(sl.col, sl.row); hint.position.set(hx, BOARD_Y + 0.02, hz); hintMat.opacity = 0.3 + Math.sin(t * 8) * 0.12; }
    } else hint.visible = false;
    // la pieza más cercana (que se puede agarrar) se resalta suavemente
    const near = state === 'playing' && !carried ? nearestPiece(puzzle, pos.x, pos.z, CFG.grabRange) : null;
    for (const p of puzzle.pieces) {
      const m = pieces.meshes[p.id];
      const on = p === near && !anims.has(p.id);
      const cap = m.material[0];
      const gold = p.id === goldenId && p.state !== 'placed' && !on;
      cap.emissive.setHex(on ? 0x886611 : gold ? 0xffb400 : 0x000000);
      cap.emissiveIntensity = on ? 0.5 + Math.sin(t * 8) * 0.25 : gold ? 0.55 + Math.sin(t * 6) * 0.3 : 0;
      if (on) m.position.y = FLOOR_Y + 0.12;
    }
  }

  function simStep(dt) {
    t += dt;
    if (state === 'playing') elapsed += dt;
    if (state === 'done') {
      doneTimer -= dt;
      if (doneTimer <= 0.7) curtain.close(); // el telón empieza a cerrarse un poco antes de salir
      if (doneTimer <= 0) leave(); // main.js cierra el telón general y vuelve al menú
    }

    // doggy: movimiento con aceleración suave
    let ix = 0;
    let iz = 0;
    if (state === 'playing' || state === 'ready') {
      const held = (names) => names.some((n) => keys.has(n)) || false;
      if (held(MOVE.left) || touch.has('left')) ix -= 1;
      if (held(MOVE.right) || touch.has('right')) ix += 1;
      if (held(MOVE.up) || touch.has('up')) iz -= 1;
      if (held(MOVE.down) || touch.has('down')) iz += 1;
    }
    const len = Math.hypot(ix, iz) || 1;
    const k = 1 - Math.exp(-dt * 14);
    vel.x += ((ix / len) * SPEED - vel.x) * k;
    vel.z += ((iz / len) * SPEED - vel.z) * k;
    [pos.x, pos.z] = clampToRoom(pos.x + vel.x * dt, pos.z + vel.z * dt);
    const speed = Math.hypot(vel.x, vel.z);
    if (speed > 0.6) {
      const target = Math.atan2(-vel.z, vel.x);
      let d = target - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * (1 - Math.exp(-dt * 16));
    }
    if (state === 'done') yaw += dt * 6; // doggy festeja girando
  }

  // ---------- render ----------
  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // que entre todo el cuarto (con las paredes) en pantalla, sea ancha o angosta
    const halfW = CFG.room.hx + 2.4;
    const halfH = CFG.room.hz + 2.0;
    const need = Math.max(halfH, halfW / camera.aspect);
    camera.position.set(0, (need / Math.tan((camera.fov * Math.PI) / 360)) * 1.02, 0);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  function render(dt) {
    simStep(dt);
    syncPieces(dt);
    updateParticles(dt);
    stepExtras(dt);
    world.update?.(dt, t);
    updateRings(dt);
    stepDust(dt);
    for (const f of flashes) {
      f.t += dt;
      f.mesh.material.opacity = Math.max(0, 0.55 * (1 - f.t / 0.5));
    }
    flashes = flashes.filter((f) => (f.t < 0.5 ? true : (scene.remove(f.mesh), f.mesh.material.dispose(), false)));

    const moving = Math.hypot(vel.x, vel.z);
    dog.root.position.set(pos.x, state === 'done' ? Math.abs(Math.sin(t * 7)) * 0.6 : 0, pos.z);
    dog.root.rotation.y = yaw;
    dog.update(dt, { dir: 1, speed: moving, grounded: true, vy: 0, time: t });
    renderer.render(scene, camera);
    updateHud();
  }

  let lastHud = '';
  function updateHud() {
    const n = placedCount(puzzle);
    const sig = `${state}|${n}|${Math.floor(elapsed)}|${best}|${newRecord}|${!!carried}|${stars}|${maxStreak}|${goldDone}`;
    if (sig === lastHud) return;
    lastHud = sig;
    $('[data-score]').textContent = `${n}/${puzzle.pieces.length}`;
    $('[data-picture]').textContent = state === 'ready' ? 'piezas' : `piezas · ${pictureName}`;
    $('[data-time]').textContent = `⏱ ${fmt(elapsed)}`;
    $('[data-best]').textContent = best ? `🏆 Mejor ${fmt(best)}` : '';
    $('[data-gold]').innerHTML = state === 'playing' && !goldDone ? '⭐ <span>Una pieza brilla dorada: poné primero esa y ganás tiempo</span>' : '';
    $('[data-act]').textContent = carried ? 'SOLTAR' : 'AGARRAR';
    let msg = '';
    if (state === 'ready') {
      msg = `<h1>Rompecabezas</h1>
        <p>Llevá las piezas de la alfombra al tablero, cada una a su lugar.</p>
        <p class="dim">Moveté con las flechas o WASD y agarrá o soltá con ESPACIO. Cada vez hay un dibujo distinto.</p>
        <p class="dim">Las piezas seguidas bien puestas arman una racha que te resta segundos. La pieza dorada y los huesos también.</p>
        <p class="dim">Apretá ESPACIO para empezar</p>`;
    } else if (state === 'done') {
      msg = `<h1>${newRecord && best ? '¡Nuevo mejor tiempo!' : '¡Rompecabezas completo!'}</h1>
        <p>${pictureName} · ${fmt(elapsed)}${best ? ` · mejor ${fmt(best)}` : ''}</p>
        <p style="font-size:34px;letter-spacing:6px;color:#ffd23f">${'★'.repeat(stars)}<span style="color:#ffffff44">${'★'.repeat(3 - stars)}</span></p>
        <p class="dim"><span>Mejor racha</span> <span>${maxStreak}</span>${bestStreak ? ` · <span>récord</span> <span>${bestStreak}</span>` : ''}${boneTaken ? ` · <span>Huesos</span> <span>${boneTaken}</span>` : ''}</p>`;
    }
    $('[data-msg]').innerHTML = msg;
  }

  newPuzzle();
  let prev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    render(dt);
  }
  raf = requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.__puz = { get puzzle() { return puzzle; }, get state() { return state; }, pos, get carried() { return carried; }, act, setYaw: (v) => (yaw = v), get yaw() { return yaw; } };

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      audio.dispose();
      pieces?.dispose();
      pictureTex?.dispose();
      pGeo.dispose();
      pMat.dispose();
      pMesh.dispose();
      flashGeo.dispose();
      ringGeo.dispose();
      rings.forEach((r) => r.m.material.dispose());
      flashMat.dispose();
      bones.forEach((b) => scene.remove(b.mesh));
      boneMat.dispose();
      boneShaft.dispose();
      boneKnob.dispose();
      hintMat.dispose();
      flashes.forEach((f) => f.mesh.material.dispose());
      dog.dispose?.();
      world.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
      curtain.dispose();
    },
  };
}
