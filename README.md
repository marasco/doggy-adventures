# Doggy Adventures

Juegos de navegador con three.js, al estilo de los del Circus de Sega. Cada juego es un módulo en `src/games/`.

```
yarn install --ignore-engines   # el flag solo hace falta si `node -v` devuelve una versión rara
yarn dev                        # http://localhost:5173  (?game=dachshund-jump salta el menú)
yarn test:physics               # bot que verifica el nivel sin abrir el navegador
yarn test:store                 # prueba monedas y compras sin navegador
```

## Juego 1 — Salchicha en la ciudad
Perro salchicha que salta entre edificios que se tambalean. Carrera infinita: cada hueso es un punto,
caerse a la calle reinicia desde el comienzo (con edificios nuevos) y el récord se guarda en el navegador
(`localStorage`). ← → / A D caminar · ESPACIO saltar (mantené para saltar más alto) · M sonido · ESC menú.
En celular hay botones táctiles.

- `endless.js` — generador de edificios al vuelo; la dificultad sube durante los primeros ~24 edificios.
- `physics.js` — física 2D pura (sin three). Edificio = péndulo con pivote en el suelo.
- `city.js` — escena: crea y descarta edificios/huesos según la cámara. `dachshund.js` — el perro.
- `audio.js` — efectos y música sintetizados con Web Audio (sin archivos).
- `game.js` — bucle, HUD, entrada, récord.

## Monedas y tienda
Cada hueso suma 1 moneda al perfil del jugador (`src/shared/store.js`, en `localStorage`, compartido por todos los juegos).
El menú muestra el marcador y un botón **Tienda** (`src/shop.js`) con los disfraces de `src/shared/costumes.js`:
Pancho 75 · Unicornio 100 · Gato 150 · Conejo 175 · Tiburón 200. Comprar resta el precio; sin saldo no se puede.
Cada disfraz se arma en `dachshund.js` (`costumes`); para sumar uno, agregalo ahí y en el catálogo.

Para sumar un juego: carpeta nueva en `src/games/` que exporte `start(container, { exit })`
(devuelve `{ dispose }`) y registrarlo en `src/games/index.js`.
