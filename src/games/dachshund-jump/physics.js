// Física 2D del nivel (plano X/Y). Sin three: se puede probar desde Node.
//
// Cada edificio es una caja con el pivote en el suelo (b.x, 0). Se tambalea como
// un péndulo invertido: ángulo = amp * sin(freq * t + phase). El techo es el
// segmento local y = b.h, x ∈ [-w/2, w/2], rotado por el ángulo del edificio.
// Rotación positiva = antihoraria (el lado derecho del techo sube).

export const CFG = {
  gravity: 30,
  walk: 6, // velocidad al caminar sobre el techo
  airSpeed: 7.5, // velocidad horizontal máxima con control en el aire
  airAccel: 28,
  jump: 12.5,
  slide: 7, // cuánto "resbala" el perro por la inclinación del techo
  radius: 0.6, // radio del cuerpo contra las paredes
  edge: 0.15, // tolerancia al caminar más allá del borde
  coyote: 0.1, // segundos para saltar justo después de dejar el borde
  ledge: 0.5, // si llegás hasta tanto por debajo del techo, te sube
  fallY: 1.5, // por debajo de esto, el perro llegó a la calle
};

export function angleAt(b, t) {
  return b.amp * Math.sin(b.freq * t + b.phase);
}

export function toLocal(b, th, x, y) {
  const dx = x - b.x;
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [c * dx + s * y, -s * dx + c * y];
}

export function toWorld(b, th, lx, ly) {
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [b.x + c * lx - s * ly, s * lx + c * ly];
}

const moveToward = (v, target, delta) =>
  v < target ? Math.min(v + delta, target) : Math.max(v - delta, target);

export function createDog(level) {
  const dog = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    grounded: -1, // índice del edificio donde está parado, -1 en el aire
    u: 0, // posición sobre el techo (coordenada local x)
    dir: 1,
    coyote: 0,
    jumpBuf: 0,
    jumping: false,
    checkpoint: 0,
    speed: 0,
  };
  placeOn(dog, level, 0, -level.buildings[0].w / 4, 0);
  return dog;
}

export function placeOn(dog, level, i, u, t) {
  const b = level.buildings[i];
  const [x, y] = toWorld(b, angleAt(b, t), u, b.h);
  Object.assign(dog, { x, y, vx: 0, vy: 0, grounded: i, u, coyote: 0, jumpBuf: 0, jumping: false });
}

// Avanza dt segundos. `t` es el tiempo al FINAL del paso.
// input: { x: -1..1, jumpHeld, jumpPressed }. Devuelve eventos: 'jump', 'land:<i>', 'fall'.
export function stepDog(dog, level, input, t, dt) {
  const events = [];
  const tp = t - dt;

  dog.jumpBuf = input.jumpPressed ? 0.12 : Math.max(0, dog.jumpBuf - dt);
  if (input.x) dog.dir = Math.sign(input.x);
  dog.speed = 0;

  if (dog.grounded >= 0) {
    const b = level.buildings[dog.grounded];
    const th = angleAt(b, t);
    const move = input.x * CFG.walk;
    dog.u += (move - Math.sin(th) * CFG.slide) * dt;
    dog.speed = Math.abs(move);

    const [px, py] = toWorld(b, th, dog.u, b.h);
    const [ox, oy] = toWorld(b, angleAt(b, tp), dog.u, b.h);
    const rvx = (px - ox) / dt; // velocidad del techo bajo las patas
    const rvy = (py - oy) / dt;
    dog.x = px;
    dog.y = py;

    if (dog.jumpBuf > 0) {
      dog.vx = rvx + Math.cos(th) * move;
      dog.vy = rvy + CFG.jump;
      dog.grounded = -1;
      dog.jumping = true;
      dog.jumpBuf = 0;
      events.push('jump');
    } else if (Math.abs(dog.u) > b.w / 2 + CFG.edge) {
      dog.vx = rvx + Math.cos(th) * move;
      dog.vy = rvy + Math.sin(th) * move;
      dog.grounded = -1;
      dog.jumping = false;
      dog.coyote = CFG.coyote;
    } else {
      dog.vx = rvx;
      dog.vy = rvy;
    }
    return events;
  }

  // ---- en el aire ----
  if (input.x) dog.vx = moveToward(dog.vx, input.x * CFG.airSpeed, CFG.airAccel * dt);
  dog.vy -= CFG.gravity * dt;
  if (dog.jumping && !input.jumpHeld && dog.vy > 0) dog.vy -= CFG.gravity * 1.2 * dt; // salto corto
  dog.coyote = Math.max(0, dog.coyote - dt);
  if (dog.jumpBuf > 0 && dog.coyote > 0) {
    dog.vy = CFG.jump;
    dog.jumping = true;
    dog.coyote = 0;
    dog.jumpBuf = 0;
    events.push('jump');
  }

  const px = dog.x;
  const py = dog.y;
  dog.x += dog.vx * dt;
  dog.y += dog.vy * dt;

  for (let i = 0; i < level.buildings.length; i++) {
    const b = level.buildings[i];
    if (Math.abs(b.x - dog.x) > b.w / 2 + 12) continue; // lejos: ni mirarlo (el nivel es infinito)
    const th = angleAt(b, t);
    const [plx, ply] = toLocal(b, angleAt(b, tp), px, py);
    let [lx, ly] = toLocal(b, th, dog.x, dog.y);
    const half = b.w / 2;

    if (ply >= b.h - 0.02 && ly <= b.h && Math.abs(lx) <= half) {
      land(dog, level, i, lx, events);
      return events;
    }
    if (ly < b.h - 0.1 && Math.abs(lx) < half + CFG.radius) {
      // chocaste con la pared. Si fue por poco, te trepa al techo.
      if (ly >= b.h - CFG.ledge && dog.vy <= 0) {
        land(dog, level, i, Math.max(-half, Math.min(half, lx)), events);
        return events;
      }
      const side = Math.abs(plx) >= half ? Math.sign(plx) : Math.sign(lx) || 1;
      lx = side * (half + CFG.radius);
      [dog.x, dog.y] = toWorld(b, th, lx, ly);
      dog.vx = side > 0 ? Math.max(dog.vx, 0) : Math.min(dog.vx, 0);
    }
  }

  if (dog.y < CFG.fallY) events.push('fall');
  return events;
}

function land(dog, level, i, u, events) {
  dog.grounded = i;
  dog.u = u;
  dog.jumping = false;
  dog.coyote = 0;
  dog.checkpoint = Math.max(dog.checkpoint, i);
  events.push(`land:${i}`);
}
