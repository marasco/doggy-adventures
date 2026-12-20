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
yarn test:puzzle                # prueba la lógica del rompecabezas (piezas, tablero, dibujos que no se repiten)
yarn test:house                 # prueba la lógica de la casa (colisiones, escondites alcanzables, mordidas)
yarn test:parkour               # prueba la lógica del parkour (patrones, huecos, choques y un bot que lo juega)
yarn test:hide                  # prueba la generación del jardín (siempre distinto, gatos alcanzables y separados)
yarn test:super                 # prueba Super Doggy (nivel completable, física, enemigos, bloques, bandera y un bot que lo juega)
yarn test:dance                 # prueba Dog Jackson (partitura, ventanas de acierto, puntaje, un jugador perfecto y uno que falla)
yarn test:i18n                  # revisa los diccionarios de traducción (10 idiomas completos, marcadores, búsqueda de idiomas)
yarn test:penales               # reglas de Penales (tanda de 5, muerte súbita, bot de los gatos)
yarn test:futbol                # reglas de Fútbol (11 contra 11, pases, faltas, penales, partidos completos)
yarn test:flappy                # Flappy Dog (física, pilares alcanzables, colisiones, dificultad)
yarn test:burger                # Lluvia de hamburguesas (fallas, bombas, infinito con un bot)
yarn test:turbo                 # prueba Doggy Turbo (terreno, física, rulos, pozos, enemigos y un bot que corre 2500 m)
yarn test:maze                  # prueba la lógica del laberinto de gatos (mapa, gatos que no se atascan, hueso grande, vidas)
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

## Juego 9 — Parkour (sección "Juegos sin fin")
Doggy corre sin parar por azoteas de 3 carriles, visto desde atrás. ← → cambian de carril, ↑ / ESPACIO saltan (vallas, cajones y huecos en el piso),
↓ lo agacha bajo las barras altas (o lo hace caer rápido en el aire); hay paredes y autos que vienen de frente para esquivar. En el celular se
controla deslizando el dedo. Cada hueso es una moneda; los metros son el puntaje y el récord se guarda. Un **gato policía** te persigue desde atrás: si tropezás con una valla, un cajón o una barra se acerca (la barra "Gato policía" avisa) y, si te alcanza, perdés; si corrés limpio un rato, te vas alejando. Las paredes, los autos y los huecos son fatales. Al perder empezás de nuevo.
La velocidad y los patrones difíciles (combos, slalom, huecos largos) aparecen con la distancia.

- `parkour.js` — lógica pura: patrones, huecos del piso, choques, autos que arrancan al acercarte, huesos.
- `game.js` — escena (azoteas, edificios, obstáculos procedurales), cámara, HUD y controles.

## Juego 5 — Rompecabezas (sección "Juegos con fin")
Vista desde arriba: un cuarto con el piso cuadriculado (líneas claras), una alfombra con las 12 piezas mezcladas y un tablero con una casilla
por pieza (con el dibujo en tenue de guía). Doggy se mueve con flechas o WASD y agarra o suelta con ESPACIO (en el celular, cruceta + botón).
Una pieza solo queda en su casilla correcta; en otra vuelve volando a la alfombra. Cada partida usa un dibujo distinto (8 escenas dibujadas con canvas,
nunca el mismo dos veces seguidas). Al completarlo hay festejo y, tras unos segundos, el telón lleva automáticamente de vuelta al menú. Guarda el mejor tiempo.

- `puzzle.js` — lógica pura: piezas con lengüetas que encajan, mezcla sobre la alfombra, colocar/rechazar, elegir un dibujo nuevo.
- `pictures.js` — los dibujos; `pieces.js` — geometría de las piezas (forma de rompecabezas, el dibujo mapeado); `world.js` — el cuarto; `game.js` — bucle, doggy, HUD y final.

## Juego 6 — Laberinto de gatos (sección "Juegos con fin")
Como el Pac-Man: doggy come huesitos por un laberinto visto desde arriba (con un poco de inclinación) y cuatro gatos lo persiguen, cada uno con su
estilo (uno lo sigue, otro apunta adelante, otro lo cerca, otro se asusta si está cerca). Los huesos grandes asustan a los gatos 7 s (se ponen azules y
parpadean al final): ahí doggy se los come (200, 400, 800, 1600) y vuelven como ojitos a la casa. El túnel de los costados une los dos lados.
Tiene 5 vidas. Se gana comiendo todos los huesitos y se pierde sin vidas; en los dos casos el telón lleva solo de vuelta al menú. Guarda el mejor puntaje.
Cada gato comido suma 1 moneda y limpiar el laberinto 10.

- `maze.js` — lógica pura: mapa, movimiento por casillas con giros anticipados, gatos que buscan por el camino más corto (modos dispersar/perseguir/asustado/comido), vidas.
- `game.js` — mundo 3D (paredes, huesitos, hueso grande), doggy y gatos (los modelos del juego 2), HUD, controles de teclado, cruceta y deslizar el dedo, final.

## Juego 7 — Almohadones (sección "Juegos con fin")
Doggy está en una casa de 4 ambientes (living, cocina, dormitorio, escritorio) vista desde arriba con la cámara siguiéndolo. Hay 5 almohadones
escondidos (en un sillón, bajo la mesa, sobre la cama, en un rincón...), en lugares que cambian en cada partida. Con ESPACIO muerde: a la tercera
mordida el almohadón se rompe y suelta el relleno. Un destello y un marcador frío/tibio/caliente ayudan a encontrarlos. Al romper el quinto hay festejo y el
telón vuelve al menú (suma 10 monedas y guarda el mejor tiempo).

- `house.js` — lógica pura: paredes, muebles, colisiones, escondites, mordidas, frío/caliente.
- `game.js` — la casa 3D (pisos, muebles procedurales, almohadones con telas distintas), relleno que cae, cámara, HUD y final.

## Juego 8 — Escondidas (sección "Juegos con fin")
Un jardín de noche. Doggy cuenta hasta 10 (con los ojos cerrados) mientras 5 gatos se esconden; después los busca con visión corta:
todo está negro salvo un círculo alrededor de doggy. Acercándose a un gato lo encuentra (se enciende una lucecita) y desde ese momento el gato lo sigue en fila. El lugar (jardín, granja o pueblo) y el mapa se generan
distinto en cada partida (setos, árboles, cajas, carpas, fuente...). Al encontrar al quinto hay festejo y el telón vuelve al menú (10 monedas, mejor tiempo).

- `hide.js` — lógica pura: generación del jardín con semilla (obstáculos separados, todo conectado), escondites alcanzables, colisiones, encontrar gatos.
- `game.js` — escena 3D casi sin luz (una luz que sigue a doggy), obstáculos procedurales, cuenta regresiva, HUD y final.

## Juego 10 — Super Doggy (sección "Juegos con fin")
Plataformero 2D de costado, en cuadrícula de 16 px y arte de píxeles dibujado con canvas, como los clásicos: **4 niveles** (Pradera, Atardecer, Noche y Nieve, cada uno con su diseño, cielo y colores) con pozos, pipas, escaleras, bloques de
ladrillo y bloques `?`, y una **bandera** al final con castillo. ← → / A D mover · ESPACIO / ↑ saltar (mantené para saltar más alto) · SHIFT correr. Pisá a los gatos
(los erizos no se pisan), juntá huesos, pegale con la cabeza a los bloques `?` (un par dan una estrella que te hace invencible unos segundos). 3 vidas, tiempo límite,
puesto de control a mitad de camino. Al llegar al mástil, más alto es más puntaje; el tiempo que sobra se suma. Premio por nivel: 10 monedas + los huesos juntados. Al tocar la bandera cierra el telón y se pasa al nivel siguiente, con una vida de regalo (hasta 5); se conservan puntos y huesos. Si perdés todas las vidas, se termina todo. El récord se guarda al terminar los 4 niveles o al perder.

- `level.js` — lógica pura: los niveles (`LEVELS`, se arman con ayudantes), física por casilleros, enemigos, bloques, estrella, bandera, vidas.
- `sprites.js` — sprites y casilleros en píxeles; `game.js` — render 2D en un canvas chico escalado sin suavizar, HUD, controles y final.

## Juego 11 — Dog Jackson (sección "Juegos con fin")
Juego de ritmo. Doggy baila en un escenario con luces, pantalla de leds y una banda de perros (batería, guitarra y piano), y el público son siluetas oscuras en la
platea. A la derecha cae una columna de flechas (← ↓ ↑ →) hacia una **cuerda brillante**: cuando una flecha llega, hay que apretar esa flecha del teclado (o A S W D);
en celular o tableta se desliza el dedo hacia ese lado (también vale tocar la columna). Perfecto / genial / bien según el momento, con combo y multiplicador (hasta ×4);
la calificación final (S, A, B, C) da monedas. La canción es **original** (funk-pop sintetizado con Web Audio, 112 BPM, 44 compases): no hay música con derechos de autor.

- `dance.js` — lógica pura: la canción como estructura, la partitura de flechas (siempre la misma), ventanas de acierto, puntaje y calificación.
- `song.js` — la canción sintetizada paso a paso (batería, bajo, guitarra, piano, melodía), programada sobre el reloj del audio para que las flechas queden sincronizadas.
- `voice.js` — la **voz de doggy**: cantante sintetizado con formantes (vocales a-e-i-o-u que se deslizan, consonantes, vibrato y ladridos). `vocal.js` — la letra original en español y la melodía cantada, sílaba por sílaba sobre los pasos de la canción; se ve en pantalla tipo karaoke.
- `stage.js` — dibujo del escenario, doggy, la banda y el público; `game.js` — bucle, entrada (teclado y deslizar), cuerda y flechas, HUD y final.

## Juego 12 — Doggy Turbo (sección "Juegos sin fin")
Corredor de velocidad al estilo Sonic, pero sin final y con doggy de protagonista. Doggy corre solo por colinas, rulos, resortes y plataformas de impulso, y
la velocidad sube con la distancia. Se salta (Espacio / ↑, más tiempo apretado = más alto), se rueda con ↓ (derrota gatos y baja más rápido), → acelera y ← frena;
en celular hay botones. Los huesos son los "anillos": al chocar con un gato o unas púas se pierden (si no tenés ninguno, se termina); los pozos terminan la partida.
El terreno se genera adelante, siempre igual para una misma semilla.

- `turbo.js` — lógica pura: terreno por piezas (llano, colinas, cresta, pozo, rulo, resorte, impulso, enemigos), física pegada al suelo con inercia y pendientes, rulos, colisiones.
- `game.js` — dibujo en canvas (cielo con parallax, terreno a cuadros, perro, estela), HUD, teclado y toques, sonidos y reinicio automático.

## Juego 13 — Penales (sección "Juegos con fin")
Tanda de penales de **perros contra gatos**: cada equipo patea 5 y, si empatan, hay muerte súbita. Los perros patean primero y después patea un gato, y así se alternan; se corta apenas uno no puede alcanzar al otro.
Cuando patean los perros elegís a dónde con ← ↑ → (o A W D, o los botones del celular); cuando patean los gatos te tirás a atajar con la misma flecha (la primera que apretás fija la tirada, y tenés más de media pelota de viaje para decidir).
Los gatos son bots: eligen un lado al azar, a veces la mandan afuera (1 de cada 4) y, antes de patear, se inclinan hacia un lado (el verdadero 9 de cada 10 veces; el resto es un engaño). El arquero gato a veces se queda parado. Al terminar la tanda se cierra el telón y se vuelve al menú. El arquero gato también adivina. Ganar da 30 monedas, perder 5; se guarda la cantidad de victorias.

- `penales.js` — lógica pura: reglas de la tanda, cuándo se define, muerte súbita, bots de los gatos y recompensas.
- `game.js` — escena en canvas (tribuna, arco con red que se mueve, jugadores, pelota), marcador, teclado y toques, sonidos.

## Configuración e idiomas
La **tuerca** de arriba a la izquierda está siempre visible (`src/settings-ui.js`). Abre un panel con **Idioma** (todos los idiomas ISO 639-1, con buscador por nombre en español, inglés o en el propio idioma)
y **Sonido** (una palanca: lado derecho suena, izquierdo silencia; vale para menú, intro y todos los juegos, y se recuerda). Los ajustes viven en `src/shared/settings.js`.

La traducción (`src/i18n/`) funciona sobre el texto en español: `index.js` recorre el DOM, vigila los cambios y traduce también lo que se dibuja en canvas; `translate.js` busca cada texto en los diccionarios
(`src/i18n/dict/*.js`, con marcadores `{n}` para números y nombres). Hay traducción hecha a mano para inglés, portugués, francés, italiano, alemán, ruso, japonés, chino, coreano y turco; el resto de los idiomas se ve en inglés.
Para sumar un texto: agregalo al diccionario y corré `yarn test:i18n`. La letra de la canción de Dog Jackson queda en español.

## Compartido (`src/shared/`)
`store.js` (monedas y disfraces), `costumes.js` (catálogo), `audio.js` (efectos y música sintetizados con
Web Audio, una pista por juego), `record.js` (récords) y `sky.js` (sol y nubes).

## Monedas y tienda
Cada hueso (juego 1), cada gato saltado (juego 2) y cada edificio nuevo (juego 3) y cada tiburón esquivado (juego 4) suma 1 moneda al perfil del jugador (`src/shared/store.js`, en `localStorage`, compartido por todos los juegos).
El menú muestra el marcador y un botón **Tienda** (`src/shop.js`) con los disfraces de `src/shared/costumes.js`:
Pancho 75 · Unicornio 100 · Gato 150 · Conejo 175 · Tiburón 200 · Rata 1000 · Pescado 5000 · Alienígena azul 15000. Comprar resta el precio; sin saldo no se puede.
Arriba de los disfraces hay cuatro **perros** (color del pelaje, aparte del disfraz): Marrón (gratis, el primero), Negro y marrón 1000, Amarillo claro 10000 y Gris 25000. El elegido se usa en todos los juegos en 3D (`createDachshund(disfraz, perro)`).
Cada disfraz se arma en `dachshund.js` (`costumes`); para sumar uno, agregalo ahí y en el catálogo.

Para sumar un juego: carpeta nueva en `src/games/` que exporte `start(container, { exit })`
(devuelve `{ dispose }`) y registrarlo en `src/games/index.js`.

### Juego 14 — Fútbol

Partido de **perros contra gatos**, 11 contra 11 (4-4-2), en dos tiempos de 70 segundos (el reloj marca 90 minutos). Al empezar elegís tu puesto (arquero, defensor, mediocampista o delantero) y arrancás con la pelota ahí. Siempre manejás al perro que tiene la pelota: si pasás, pasás a controlar al compañero que la recibe; sin pelota, manejás al perro más cercano. Hay tacles, faltas (por la espalda casi siempre), tiros libres, penales dentro del área, tarjetas amarillas y rojas, laterales, saques de arco, córners y entretiempo. Los gatos son bots.

- Vista 3D detrás del jugador que manejás. Cada vez que agarrás la pelota el partido casi se congela y tenés **5 segundos para decidir**: ← → elegí a quién pasarle o a qué rincón del arco tirar, ESPACIO o X confirma, ↑ sigue con la pelota (si se acaba el tiempo también). Sin pelota hay que marcar a los gatos (los otros perros marcan solos).
- Controles al correr: ← → girar · ↑ avanzar · ESPACIO pasar (sin pelota, cambiar de jugador) · X tirar al arco / sacar la pelota (sin pelota, tacle). Radar arriba a la derecha.
- `futbol.js` — lógica pura (sin DOM): formaciones, física de la pelota, bots, reglas y recompensas (ganar 40, empatar 15, perder 5).
- `game.js` — three.js: cancha, tribunas, arcos, jugadores low-poly animados, cámara en tercera persona, marcas de pase, radar y HUD.

### Juego 15 — Flappy Dog

Un Flappy Bird con un perro salchicha con gorro de hélice (sección «Juegos sin fin»). Tocá, hacé clic o apretá ESPACIO / ↑ para aletear y pasá entre los pilares con tapa de hueso: cada pilar vale 1 punto y 1 moneda, y los huesos del medio otra moneda. La velocidad sube y el hueco se achica con los puntos; hay medallas a los 10, 20, 30 y 40. El récord queda guardado.

- `flappy.js` — lógica pura: física, generación de pilares siempre alcanzables, colisiones, dificultad y medallas.
- `game.js` — canvas 2D con fondo en capas (sol, nubes, lomas, ciudad, árboles), el perro animado, partículas y HUD.

### Juego 16 — Lluvia de hamburguesas

Doggy, parado de manos con la boca abierta, se mueve entre 3 columnas (← → / A D, teclas 1 2 3, o tocando la columna) y atrapa las hamburguesas que caen del cielo (sección «Juegos sin fin»). Cada hamburguesa vale 1 punto y 1 moneda; las doradas, 5. Si se te caen 5 hamburguesas quedás eliminado, y si atrapás una bomba también (una bomba que cae al piso no hace nada). La velocidad y la frecuencia suben con lo atrapado hasta un tope, así que es infinito. El perro y el disfraz salen de la tienda.

- `burger.js` — lógica pura: columnas, caída, atrapar, fallas, bombas, dorada, dificultad.
- `art.js` — sprites prerenderizados (hamburguesa y versión dorada, bomba, mantel a cuadros, árboles, pasto).
- `game.js` — canvas 2D: ciclo de día/noche, molino, guirnaldas, perro animado con disfraz, partículas, explosión, manchas en el piso y HUD con las 5 hamburguesas de vida.
