// Registro de juegos. Para sumar uno: carpeta nueva en src/games/ que exporte start(container, { exit })
// (devuelve { dispose }) y una entrada acá.
import { start as dachshundJump } from './dachshund-jump/game.js';
import { start as catRope } from './cat-rope/game.js';
import { start as lavaRush } from './lava-rush/game.js';
import { start as sharkSea } from './shark-sea/game.js';

export const games = [
  {
    id: 'dachshund-jump',
    title: 'Salchicha en la ciudad',
    blurb: 'Saltá entre edificios que se tambalean.',
    start: dachshundJump,
  },
  {
    id: 'cat-rope',
    title: 'Cuerda floja',
    blurb: 'Corré por una soga y saltá a los gatos.',
    start: catRope,
  },
  {
    id: 'lava-rush',
    title: 'Lava ascendente',
    blurb: 'Saltá de edificio en edificio antes de que te alcance la lava.',
    start: lavaRush,
  },
  {
    id: 'shark-sea',
    title: 'Mar de tiburones',
    blurb: 'Nadá en el mar y esquivá tiburones cambiando de carril.',
    start: sharkSea,
  },
];
