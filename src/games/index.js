// Registro de juegos. Para sumar uno: carpeta nueva en src/games/ que exporte start(container, { exit })
// (devuelve { dispose }) y una entrada acá, con su `section` ('endless' = sin fin, 'finite' = con fin).

export const sections = [
  { id: 'endless', label: 'Juegos sin fin' },
  { id: 'finite', label: 'Juegos con fin' },
];
import { start as dachshundJump } from './dachshund-jump/game.js';
import { start as catRope } from './cat-rope/game.js';
import { start as lavaRush } from './lava-rush/game.js';
import { start as sharkSea } from './shark-sea/game.js';
import { start as puzzle } from './puzzle/game.js';
import { start as mazeChase } from './maze-chase/game.js';
import { start as houseHunt } from './house-hunt/game.js';
import { start as hideSeek } from './hide-seek/game.js';
import { start as parkour } from './parkour/game.js';
import { start as superDoggy } from './super-doggy/game.js';
import { start as dogJackson } from './dog-jackson/game.js';
import { start as doggyTurbo } from './doggy-turbo/game.js';
import { start as penales } from './penales/game.js';
import { start as futbol } from './futbol/game.js';
import { start as flappyDog } from './flappy-dog/game.js';
import { start as burgerRain } from './burger-rain/game.js';

export const games = [
  {
    id: 'dachshund-jump',
    section: 'endless',
    title: 'Salchicha en la ciudad',
    blurb: 'Saltá entre edificios que se tambalean.',
    start: dachshundJump,
  },
  {
    id: 'cat-rope',
    section: 'endless',
    title: 'Cuerda floja',
    blurb: 'Corré por una soga y saltá a los gatos.',
    start: catRope,
  },
  {
    id: 'lava-rush',
    section: 'endless',
    title: 'Lava ascendente',
    blurb: 'Saltá de edificio en edificio antes de que te alcance la lava.',
    start: lavaRush,
  },
  {
    id: 'shark-sea',
    section: 'endless',
    title: 'Mar de tiburones',
    blurb: 'Nadá en el mar y esquivá tiburones cambiando de carril.',
    start: sharkSea,
  },
  {
    id: 'flappy-dog',
    section: 'endless',
    title: 'Flappy Dog',
    blurb: 'Aletá con tu perro helicóptero y pasá entre los pilares de hueso.',
    start: flappyDog,
  },
  {
    id: 'burger-rain',
    section: 'endless',
    title: 'Lluvia de hamburguesas',
    blurb: 'Atrapá las hamburguesas que caen del cielo, pero esquivá las bombas.',
    start: burgerRain,
  },
  {
    id: 'puzzle',
    section: 'finite',
    title: 'Rompecabezas',
    blurb: 'Llevá las piezas al tablero y armá el dibujo.',
    start: puzzle,
  },
  {
    id: 'maze-chase',
    section: 'finite',
    title: 'Laberinto de gatos',
    blurb: 'Comé todos los huesitos y escapá de los gatos.',
    start: mazeChase,
  },
  {
    id: 'house-hunt',
    section: 'finite',
    title: 'Almohadones',
    blurb: 'Encontrá y rompé los 5 almohadones escondidos en la casa.',
    start: houseHunt,
  },
  {
    id: 'hide-seek',
    section: 'finite',
    title: 'Escondidas',
    blurb: 'Contá hasta 10 y encontrá a los 5 gatos escondidos en la oscuridad.',
    start: hideSeek,
  },
  {
    id: 'parkour',
    section: 'endless',
    title: 'Parkour',
    blurb: 'Corré por las azoteas: saltá, agachate y esquivá sin parar.',
    start: parkour,
  },
  {
    id: 'doggy-turbo',
    section: 'endless',
    title: 'Doggy Turbo',
    blurb: 'Corré a toda velocidad por colinas y rulos, saltá pozos y pisá gatos.',
    start: doggyTurbo,
  },
  {
    id: 'super-doggy',
    section: 'finite',
    title: 'Super Doggy',
    blurb: 'Corré y saltá de costado hasta la bandera en 4 niveles, como en los clásicos.',
    start: superDoggy,
  },
  {
    id: 'dog-jackson',
    section: 'finite',
    title: 'Dog Jackson',
    blurb: 'Bailá en el escenario: tocá las flechas justo cuando lleguen a la cuerda.',
    start: dogJackson,
  },
  {
    id: 'penales',
    section: 'finite',
    title: 'Penales',
    blurb: 'Perros contra gatos: 5 penales cada uno. Pateá y atajá con las flechas.',
    start: penales,
  },
  {
    id: 'futbol',
    section: 'finite',
    title: 'Fútbol',
    blurb: 'Perros contra gatos, 11 contra 11. Pasá, tirá al arco y manejá al que tiene la pelota.',
    start: futbol,
  },
];
