# Doggy Adventures

Juegos de navegador con three.js, al estilo de los del Circus de Sega. Cada juego es un módulo en `src/games/`.

```
yarn install --ignore-engines   # el flag solo hace falta si `node -v` devuelve una versión rara
yarn dev                        # http://localhost:5173  (?game=dachshund-jump salta el menú)
yarn test:physics               # bot que verifica el nivel sin abrir el navegador
yarn test:store                 # prueba monedas y compras sin navegador
yarn test:runner                # bot que prueba la lógica de Cuerda floja
yarn test:lava                  # bot que prueba Lava ascendente (alcanzabilidad y dificultad)
yarn test:swim                  # bot que prueba Mar de tiburones (siempre hay camino, dificultad creciente)
```

## Juego 1 — Salchicha en la ciudad
Perro salchicha que salta entre edificios que se tambalean. Carrera infinita: cada hueso es un punto,
caerse a la calle reinicia desde el comienzo (con edificios nuevos) y el récord se guarda en el navegador
(`localStorage`). ← → / A D caminar · ESPACIO saltar (mantené para saltar más alto) · M sonido · ESC menú.
En celular hay botones táctiles.

- `endless.js` — generador de edificios al vuelo; la dificultad sube durante los primeros ~24 edificios.
- `physics.js` — física 2D pura (sin three). Edificio = péndulo con pivote en el suelo.
- `city.js` — escena: crea y descarta edificios/huesos según la cámara. `dachshund.js` — el perro.
- `game.js` — bucle, HUD, entrada, récord.

## Juego 2 — Cuerda floja
El perro corre solo por una soga muy alta y le vienen gatos de frente (de a uno, de a dos o de a tres).
ESPACIO / ↑ / W (o tocar la pantalla) para saltar. Cada gato saltado = 1 punto y 1 moneda.
Un **gato gordo** te persigue desde atrás: si chocás un gato tropezás (frenás y el gordo se acerca) y, si te
alcanza, te caés y empezás de nuevo (resurrecciones infinitas). La distancia se recupera de a poco; la barra
de peligro (arriba a la derecha) avisa. Récord propio en `localStorage`.

- `runner.js` — lógica pura (sin three): velocidad creciente, generador de gatos, tropezones y gato gordo (`gap`).
- `cats.js` — modelo del gato; `world.js` — soga, postes, banderines y ciudad abajo; `game.js` — bucle y HUD.

## Juego 3 — Lava ascendente
Edificios quietos que van subiendo y una lava que sube sin parar. ← → / A D para caminar, ESPACIO para saltar.
Cada edificio nuevo al que llegás = 1 punto y 1 moneda; si la lava te alcanza empezás de nuevo (infinito).
Récord propio en `localStorage`. La barra "Lava" avisa cuánto falta para que te alcance.

- `lava.js` — lógica pura: generador de edificios (suben de a poco, huecos más cortos si el salto es hacia arriba) y la lava (velocidad creciente, nunca queda muy lejos). Usa la física de `dachshund-jump/physics.js`.
- `world.js` — cielo de atardecer, siluetas, edificios al vuelo y la lava; `game.js` — bucle y HUD.

## Juego 4 — Mar de tiburones
Doggy nada en un mar con 3 carriles (renglones). ↑ ↓ / W S (o tocar arriba/abajo de la pantalla) para cambiar de carril.
Le vienen tiburones de frente, de a uno o de a dos (siempre queda un carril libre) y cada vez más seguido y en mayor
cantidad. Cada tiburón esquivado = 1 punto y 1 moneda; si te toca uno **se te come** (abre la boca, te traga y se va nadando)
y empezás de nuevo (infinito). Además hay obstáculos que no dan puntos y se desbloquean con la dificultad, dentro de las
mismas olas (cada uno cruza a doggy en un carril, como un tiburón): **medusas** (suben desde el fondo), **minas** (flotan
quietas y explotan), **anclas** (caen desde arriba) y **peces espada** (rápidos). Si te toca cualquiera, perdés. Récord propio en `localStorage`.

- `swim.js` — lógica pura: carriles, olas de tiburones (la ola siguiente siempre se puede alcanzar desde la anterior), dificultad por distancia.
- `sharks.js` — modelo del tiburón (con mandíbula); `hazards.js` — modelos de medusa, mina, ancla y pez espada; `world.js` — mar, rayos de luz, burbujas, algas, arena y las franjas de carril; `game.js` — bucle y HUD.

## Compartido (`src/shared/`)
`store.js` (monedas y disfraces), `costumes.js` (catálogo), `audio.js` (efectos y música sintetizados con
Web Audio, una pista por juego), `record.js` (récords) y `sky.js` (sol y nubes).

## Monedas y tienda
Cada hueso (juego 1), cada gato saltado (juego 2) y cada edificio nuevo (juego 3) y cada tiburón esquivado (juego 4) suma 1 moneda al perfil del jugador (`src/shared/store.js`, en `localStorage`, compartido por todos los juegos).
El menú muestra el marcador y un botón **Tienda** (`src/shop.js`) con los disfraces de `src/shared/costumes.js`:
Pancho 75 · Unicornio 100 · Gato 150 · Conejo 175 · Tiburón 200. Comprar resta el precio; sin saldo no se puede.
Cada disfraz se arma en `dachshund.js` (`costumes`); para sumar uno, agregalo ahí y en el catálogo.

Para sumar un juego: carpeta nueva en `src/games/` que exporte `start(container, { exit })`
(devuelve `{ dispose }`) y registrarlo en `src/games/index.js`.
