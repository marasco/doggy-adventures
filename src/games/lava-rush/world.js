import * as THREE from 'three';
import { createBuilding } from '../dachshund-jump/city.js';
import { canvasTexture, createSun, followSun } from '../../shared/quality.js';

const SKY_SPAN = 320;
const TOWER = 36; // cuánto se hunde cada edificio bajo su techo (la lava tapa el resto)
const WALL_Z = 2.6; // la pared de lava queda delante del perro y de los edificios

// ---------- GLSL compartido ----------
const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x), f.y);
}
float fbm(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a*vn(p); p = p*2.03 + vec2(17.1,9.7); a *= 0.5; }
  return s;
}
float fbm3(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a*vn(p); p = p*2.03 + vec2(17.1,9.7); a *= 0.5; }
  return s;
}
`;

const LAVA_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vW;
float wave(float x, float z){
  return 0.10*sin(x*0.35 + uTime*1.4 + z*0.4) + 0.06*sin(x*0.9 - uTime*2.1 + z*0.7) + 0.03*sin(x*2.1 + uTime*3.0);
}
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  #ifdef WALL
    if (position.y > -0.5) wp.y += wave(wp.x, ${WALL_Z.toFixed(1)});
  #else
    wp.y += wave(wp.x, wp.z);
  #endif
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const LAVA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uLavaY;
varying vec3 vW;
${NOISE}
vec3 lava(vec2 p, float depth){
  vec2 s = p*0.16;
  vec2 fl = vec2(uTime*0.025, uTime*0.018);
  vec2 q = vec2(fbm3(s+fl), fbm3(s+vec2(5.2,1.3)-fl));
  float n = fbm(s*1.4 + q*1.8 + vec2(0.0, uTime*0.03));
  float ridge = abs(n-0.5);
  float crack = 1.0 - smoothstep(0.0, 0.022, ridge);
  float halo = 1.0 - smoothstep(0.0, 0.1, ridge);
  float tex = vn(s*9.0 + q*3.0);
  vec3 crust = mix(vec3(0.02,0.008,0.006), vec3(0.22,0.07,0.035), tex);
  float pulse = 0.8 + 0.2*sin(uTime*1.6 + n*14.0);
  vec3 hot = mix(vec3(1.0,0.2,0.02), vec3(1.0,0.55,0.12), crack*crack);
  vec3 c = crust + vec3(0.5,0.08,0.01)*halo;
  c = mix(c, hot*1.3, clamp(crack*pulse, 0.0, 1.0));
  // burbujas que crecen y revientan
  vec2 g = p*0.4;
  vec2 id = floor(g), f = fract(g);
  float r1 = h21(id), r2 = h21(id+7.3);
  if (r1 > 0.45) {
    float ph = fract(uTime*(0.14+0.12*r2) + r1*5.0);
    vec2 ce = vec2(0.3+0.4*r2, 0.3+0.4*fract(r1*7.0));
    float rad = ph*0.3;
    float d = length(f-ce);
    float ring = smoothstep(0.05, 0.0, abs(d-rad))*(1.0-ph);
    float fill = smoothstep(rad, rad-0.06, d)*0.35*(1.0-ph);
    float pop = smoothstep(0.92, 0.96, ph)*smoothstep(0.3, 0.0, d)*(1.0-smoothstep(0.96,1.0,ph));
    c += vec3(1.0,0.5,0.1)*(ring*0.9 + fill*0.6) + vec3(1.0,0.8,0.4)*pop*2.5;
  }
  c *= mix(1.0, 0.3, smoothstep(0.0, 18.0, depth));
  // labio incandescente en el borde de la pared
  c += vec3(1.0,0.55,0.1)*smoothstep(0.7, 0.0, depth)*0.5;
  return c;
}
void main(){
  #ifdef WALL
    vec3 c = lava(vec2(vW.x, vW.y*0.9), max(0.0, uLavaY - vW.y));
  #else
    vec3 c = lava(vec2(vW.x, -vW.z*1.5), 3.0);
  #endif
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const GLOW_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main(){
  float a = pow(1.0 - vUv.y, 3.0) * (0.32 + 0.08*sin(uTime*3.1) + 0.05*sin(uTime*7.3));
  gl_FragColor = vec4(vec3(1.0,0.34,0.07)*a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
const UV_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const SKY_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vL;
${NOISE}
void main(){
  float t = clamp((vL.y + 110.0)/160.0, 0.0, 1.0);
  vec3 bot = vec3(1.0,0.5,0.16), mid = vec3(0.62,0.13,0.08), top = vec3(0.05,0.014,0.05);
  vec3 c = t < 0.45 ? mix(bot, mid, t/0.45) : mix(mid, top, (t-0.45)/0.55);
  // resplandor del horizonte
  vec2 hv = vec2((vL.x-45.0)*0.5, vL.y+40.0);
  c += vec3(1.0,0.38,0.08)*exp(-dot(hv,hv)/1600.0)*0.9;
  // nubes de ceniza
  vec2 p = vec2(vL.x*0.012 + uTime*0.006, vL.y*0.035);
  float f = fbm(p*vec2(1.0,1.8));
  float f2 = fbm((p-vec2(0.0,0.06))*vec2(1.0,1.8));
  float d = smoothstep(0.46, 0.7, f)*smoothstep(-80.0, -5.0, vL.y);
  float lit = clamp(0.45 + (f-f2)*12.0, 0.0, 1.0);
  vec3 cc = mix(vec3(0.05,0.02,0.025), vec3(0.95,0.3,0.08), lit*(1.0-t*0.75));
  c = mix(c, cc, d*0.88);
  // volcán lejano
  float cx = vL.x - 45.0;
  float ac = abs(cx);
  float tp = -20.0 - max(ac-5.0, 0.0)*0.5 + (fbm(vec2(cx*0.15, 3.0))-0.5)*5.0;
  float h = vL.y - tp;
  // columna de humo y brasas sobre el cráter
  float width = 6.0 + max(h,0.0)*0.45;
  float pn = fbm(vec2(cx*0.06, vL.y*0.03 - uTime*0.03));
  float plume = smoothstep(width, width*0.3, abs(cx - h*0.25 + (pn-0.5)*12.0))*step(0.0, h)*smoothstep(90.0, 10.0, h);
  c = mix(c, mix(vec3(0.5,0.12,0.04), vec3(0.06,0.03,0.03), clamp(h/30.0,0.0,1.0)), plume*0.85*(0.6+pn));
  c += vec3(1.0,0.4,0.08)*exp(-length(vec2(cx*0.55, h*0.45))*0.14)*0.55*step(-6.0,h);
  float vm = smoothstep(0.5, -0.5, h);
  float sn = fbm(vec2(cx*0.22, vL.y*0.06));
  float streak = (1.0 - smoothstep(0.0, 0.05, abs(sn-0.5)))*smoothstep(-34.0, 0.0, h);
  vec3 vc = vec3(0.04,0.015,0.02) + vec3(1.0,0.35,0.05)*streak*(0.7+0.3*sin(uTime*1.3+sn*20.0))*smoothstep(0.0,-8.0,h);
  c = mix(c, vc, vm);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------- partículas sin estado: todo se calcula en el shader a partir del tiempo ----------
const PART_VERT = /* glsl */ `
uniform float uTime, uCamX, uLavaY, uView;
attribute vec4 aA; // x base, fase, vida, velocidad
attribute vec4 aB; // tamaño, z, deriva, parpadeo
varying float vAge;
varying float vK;
void main(){
  float life = aA.z;
  float age = fract(uTime/life + aA.y);
  float x = uCamX + mod(aA.x - uCamX + 45.0, 90.0) - 45.0;
  float rise = aA.w*life*(age*(1.0 - 0.3*age));
  #ifdef SMOKE
    x += aB.z*age*life + sin(uTime*0.4 + aA.y*30.0)*1.5;
    float y = uLavaY + 0.5 + rise;
  #else
    x += aB.z*age*life + sin(uTime*1.7 + aA.y*40.0)*0.6*age;
    float y = uLavaY + 0.4 + rise;
  #endif
  vec4 mv = viewMatrix * vec4(x, y, aB.y, 1.0);
  gl_Position = projectionMatrix * mv;
  vAge = age;
  vK = 0.65 + 0.35*sin(uTime*(8.0+aB.w*10.0) + aA.y*50.0);
  #ifdef SMOKE
    float sz = aB.x*(0.5 + age*1.3);
  #else
    float sz = aB.x*(1.0 - age*0.55);
  #endif
  gl_PointSize = min(256.0, sz * uView*0.5*projectionMatrix[1][1] / max(0.1, -mv.z));
}
`;
const EMBER_FRAG = /* glsl */ `
varying float vAge; varying float vK;
void main(){
  float d = length(gl_PointCoord - 0.5)*2.0;
  float a = smoothstep(1.0, 0.0, d);
  float fade = (1.0 - vAge); fade *= fade;
  vec3 col = mix(vec3(1.0,0.22,0.03), vec3(1.0,0.78,0.3), fade*a);
  gl_FragColor = vec4(col*1.8, a*a*fade*vK);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
const SMOKE_FRAG = /* glsl */ `
varying float vAge; varying float vK;
void main(){
  float d = length(gl_PointCoord - 0.5)*2.0;
  float a = smoothstep(1.0, 0.1, d);
  vec3 col = mix(vec3(0.5,0.14,0.05), vec3(0.06,0.04,0.04), smoothstep(0.0, 0.35, vAge));
  gl_FragColor = vec4(col, a*0.3*sin(3.14159*vAge));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function makePoints(count, rnd, { smoke, material }) {
  const geo = new THREE.BufferGeometry();
  const A = new Float32Array(count * 4);
  const B = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    A[i * 4] = rnd() * 90;
    A[i * 4 + 1] = rnd();
    if (smoke) {
      A[i * 4 + 2] = 9 + rnd() * 6;
      A[i * 4 + 3] = 1.2 + rnd() * 1.6;
      B[i * 4] = 4 + rnd() * 4;
      B[i * 4 + 2] = 0.15 + rnd() * 0.25;
    } else {
      A[i * 4 + 2] = 2.5 + rnd() * 4;
      A[i * 4 + 3] = 2.5 + rnd() * 5;
      B[i * 4] = 0.1 + rnd() * rnd() * 0.3;
      B[i * 4 + 2] = (rnd() - 0.4) * 0.8;
    }
    B[i * 4 + 1] = -6 + rnd() * 8.5;
    B[i * 4 + 3] = rnd();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aA', new THREE.BufferAttribute(A, 4));
  geo.setAttribute('aB', new THREE.BufferAttribute(B, 4));
  const pts = new THREE.Points(geo, material);
  pts.frustumCulled = false;
  return pts;
}

function disposeGroup(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.dispose();
    }
  });
}

// Materiales de un edificio recién creado: sombras y brillo base de ventanas; guarda los que se calientan.
function prepareBuilding(group) {
  const mats = new Set();
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    for (const m of [].concat(o.material || [])) mats.add(m);
  });
  const list = [];
  for (const m of mats) {
    if (!m.emissive) continue;
    if (m.emissiveMap) {
      if ('emissiveIntensity' in m) m.emissiveIntensity = 0.9; // ventanas encendidas al atardecer
      continue;
    }
    if (!m.userData.e0) m.userData.e0 = m.emissive.clone();
    list.push(m);
  }
  return list;
}

// Ciudad en llamas: cielo volcánico, siluetas lejanas, edificios al vuelo y la lava que sube.
export function buildLavaWorld(scene) {
  const disposables = [];
  const own = [];
  const add = (o) => (scene.add(o), own.push(o), o);

  // ---- luces ----
  add(new THREE.HemisphereLight(0xffb98a, 0x4a1a14, 0.6));
  const sun = createSun({ color: 0xff8f55, intensity: 1.9, offset: [-14, 11, 22], area: 46, far: 90 });
  add(sun);
  add(sun.target);
  const lavaLight = add(new THREE.PointLight(0xff5a14, 18, 40, 2));
  scene.fog = new THREE.Fog(0xb4461f, 55, 260);

  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

  // ---- cielo volcánico (un plano lejano con shader, sigue a la cámara) ----
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCamX: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uCamX; varying vec2 vL;
      void main(){ vL = position.xy + vec2(uCamX*0.03, -40.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: SKY_FRAG,
    fog: false,
    depthWrite: false,
  });
  const skyGeo = new THREE.PlaneGeometry(1100, 560);
  const sky = add(new THREE.Mesh(skyGeo, skyMat));
  sky.position.z = -235;
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  disposables.push(skyGeo, skyMat);

  // ---- siluetas de ciudad en llamas (siguen a la cámara en y) ----
  const skyline = add(new THREE.Group());
  const winTex = (bg, lit) =>
    canvasTexture(
      32,
      64,
      (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        let s = 11;
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 4; x++) {
            s = (Math.imul(s, 1103515245) + 12345) >>> 0;
            g.fillStyle = s % 100 < 26 ? lit : 'rgba(0,0,0,0.35)';
            g.fillRect(x * 8 + 2, y * 8 + 2, 4, 5);
          }
        }
      },
      { repeat: [1, 1], anisotropy: 1 },
    );
  const nearMat = new THREE.MeshBasicMaterial({ map: winTex('#3a1613', '#ffb347') });
  const farMat = new THREE.MeshBasicMaterial({ map: winTex('#6a2a22', '#ff9a3c') });
  disposables.push(nearMat, nearMat.map, farMat, farMat.map);
  const towers = [];
  const place = (mat, zMin, zRange, step, hMin, hRange, near) => {
    for (let x = 0; x < SKY_SPAN; x += step) {
      const w = 8 + rnd() * 6;
      const h = hMin + rnd() * hRange;
      const geo = new THREE.BoxGeometry(w, h, 8);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 10, (uv.getY(i) * h) / 12);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, h / 2 - 34, zMin - rnd() * zRange);
      m.userData.h = h;
      m.userData.near = near;
      skyline.add(m);
      towers.push(m);
      disposables.push(geo);
    }
  };
  place(farMat, -120, 30, 12, 30, 50, false);
  place(nearMat, -45, 40, 9, 20, 34, true);
  mapWrapRepeat(nearMat.map);
  mapWrapRepeat(farMat.map);
  function mapWrapRepeat(t) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }

  // incendios y humo sobre algunas torres cercanas
  const glowTex = canvasTexture(
    64,
    64,
    (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.3, 'rgba(255,255,255,0.5)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    },
    { anisotropy: 1 },
  );
  disposables.push(glowTex);
  const fireMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xff5a1a,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    transparent: true,
  });
  disposables.push(fireMat);
  const nearTowers = towers.filter((t) => t.userData.near);
  const fires = [];
  for (let i = 0; i < nearTowers.length; i += 4) {
    const tw = nearTowers[i];
    const glow = new THREE.Sprite(fireMat);
    skyline.add(glow);
    const puffs = [];
    for (let k = 0; k < 3; k++) {
      const mat = new THREE.SpriteMaterial({ map: glowTex, color: 0x1c0f0e, depthWrite: false, transparent: true, fog: false });
      disposables.push(mat);
      const s = new THREE.Sprite(mat);
      skyline.add(s);
      puffs.push({ s, off: k * 6.7 + rnd() * 3 });
    }
    fires.push({ tw, glow, puffs, ph: rnd() * 10 });
  }

  // ---- lava: pared al frente + superficie ondulada vista desde arriba ----
  const lavaUniforms = { uTime: { value: 0 }, uLavaY: { value: 0 } };
  const wallMat = new THREE.ShaderMaterial({
    uniforms: lavaUniforms,
    vertexShader: LAVA_VERT,
    fragmentShader: LAVA_FRAG,
    defines: { WALL: 1 },
    fog: false,
  });
  const topMat = new THREE.ShaderMaterial({ uniforms: lavaUniforms, vertexShader: LAVA_VERT, fragmentShader: LAVA_FRAG, fog: false });
  const wallGeo = new THREE.PlaneGeometry(420, 160, 1, 1).translate(0, -80, 0); // el borde de arriba queda en y=0
  const wall = add(new THREE.Mesh(wallGeo, wallMat));
  wall.position.z = WALL_Z;
  const topGeo = new THREE.PlaneGeometry(420, WALL_Z + 20, 300, 14).rotateX(-Math.PI / 2).translate(0, 0, (WALL_Z - 20) / 2);
  const top = add(new THREE.Mesh(topGeo, topMat));
  wall.frustumCulled = top.frustumCulled = false;
  disposables.push(wallGeo, topGeo, wallMat, topMat);

  // resplandor sobre la superficie (bloom falso)
  const glowGeo = new THREE.PlaneGeometry(420, 12).translate(0, 6, 0);
  const glowMat = new THREE.ShaderMaterial({
    uniforms: lavaUniforms,
    vertexShader: UV_VERT,
    fragmentShader: GLOW_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const glowPlane = add(new THREE.Mesh(glowGeo, glowMat));
  glowPlane.position.z = WALL_Z + 0.3;
  glowPlane.frustumCulled = false;
  disposables.push(glowGeo, glowMat);

  // brasas (aditivas) y humo
  const partUniforms = { uTime: { value: 0 }, uCamX: { value: 0 }, uLavaY: { value: 0 }, uView: { value: 720 } };
  const emberMat = new THREE.ShaderMaterial({
    uniforms: partUniforms,
    vertexShader: PART_VERT,
    fragmentShader: EMBER_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: partUniforms,
    vertexShader: PART_VERT,
    fragmentShader: SMOKE_FRAG,
    defines: { SMOKE: 1 },
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const smoke = add(makePoints(70, rnd, { smoke: true, material: smokeMat }));
  const embers = add(makePoints(420, rnd, { smoke: false, material: emberMat }));
  smoke.renderOrder = 1;
  embers.renderOrder = 2;
  disposables.push(smoke.geometry, embers.geometry, emberMat, smokeMat);

  // ---- edificios al vuelo ----
  let level = null;
  let next = 0;
  let old = 0;
  const LAVA_ORANGE = [1.0, 0.27, 0.05];

  function drop(b) {
    scene.remove(b.group);
    disposeGroup(b.group);
    b.group = null;
    b.heat = null;
  }
  function clear() {
    if (!level) return;
    for (let i = old; i < next; i++) if (level.buildings[i].group) drop(level.buildings[i]);
    level = null;
  }

  return {
    attach(lvl) {
      clear();
      level = lvl;
      next = old = 0;
    },
    // alto de pantalla en píxeles (para el tamaño de las partículas)
    resize(pixelHeight) {
      partUniforms.uView.value = pixelHeight;
    },
    update(camX, camY, lavaY, time) {
      level.ensure(camX + 70);
      while (next < level.buildings.length) {
        const b = level.buildings[next];
        b.group = createBuilding(b, next, TOWER);
        b.heat = prepareBuilding(b.group);
        scene.add(b.group);
        next++;
      }
      while (old < next && level.buildings[old].x + level.buildings[old].w / 2 < camX - 45) drop(level.buildings[old++]);

      // los materiales de edificios son compartidos: el calor se calcula con el edificio vivo más bajo
      {
        const b = level.buildings[old];
        const k = Math.min(1, Math.max(0, 1 - (b.h - lavaY) / 26));
        const heat = k * k * 0.3;
        for (let i = old; i < next; i++) {
          for (const m of level.buildings[i].heat) {
            const e0 = m.userData.e0;
            m.emissive.setRGB(e0.r + LAVA_ORANGE[0] * heat, e0.g + LAVA_ORANGE[1] * heat, e0.b + LAVA_ORANGE[2] * heat);
          }
        }
      }

      // lava
      lavaUniforms.uTime.value = time;
      lavaUniforms.uLavaY.value = lavaY;
      wall.position.set(camX, lavaY + 0.2, WALL_Z);
      top.position.set(camX, lavaY + 0.2, 0);
      glowPlane.position.set(camX, lavaY + 0.2, WALL_Z + 0.3);
      partUniforms.uTime.value = time;
      partUniforms.uCamX.value = camX;
      partUniforms.uLavaY.value = lavaY;
      const flick = 1 + Math.sin(time * 9) * 0.07 + Math.sin(time * 23.1) * 0.05 + Math.sin(time * 3.3) * 0.06;
      lavaLight.position.set(camX, lavaY + 2.2, 4.5);
      lavaLight.intensity = 18 * flick;

      // sol con sombras sigue a la cámara
      followSun(sun, camX, camY);

      // cielo y siluetas
      skyMat.uniforms.uTime.value = time;
      skyMat.uniforms.uCamX.value = camX;
      sky.position.set(camX * 0.97, camY - 40, -235);
      skyline.position.y = camY;
      for (const m of towers) {
        while (m.position.x < camX - SKY_SPAN / 2) m.position.x += SKY_SPAN;
        while (m.position.x > camX + SKY_SPAN / 2) m.position.x -= SKY_SPAN;
      }
      for (const f of fires) {
        const { tw } = f;
        const topY = tw.position.y + tw.userData.h / 2;
        const fl = 1 + Math.sin(time * 7 + f.ph) * 0.15 + Math.sin(time * 17 + f.ph * 2) * 0.1;
        f.glow.position.set(tw.position.x, topY + 1, tw.position.z + 4.5);
        f.glow.scale.setScalar(16 * fl);
        for (const p of f.puffs) {
          const age = ((time * 0.07 + p.off / 20) % 1 + 1) % 1;
          p.s.position.set(tw.position.x + age * 14, topY + 2 + age * 34, tw.position.z + 4);
          p.s.scale.setScalar(7 + age * 20);
          p.s.material.opacity = 0.55 * Math.sin(Math.PI * age);
        }
      }
    },
    dispose() {
      clear();
      for (const o of own) scene.remove(o);
      for (const d of disposables) d.dispose();
      scene.fog = null;
      lavaLight.dispose?.();
    },
  };
}
