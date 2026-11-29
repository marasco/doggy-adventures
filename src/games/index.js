// Registro de juegos. Para sumar uno: carpeta nueva en src/games/ que exporte start(container, { exit })
// (devuelve { dispose }) y una entrada acá.
import { start as dachshundJump } from './dachshund-jump/game.js';

export const games = [
  {
    id: 'dachshund-jump',
    title: 'Salchicha en la ciudad',
    blurb: 'Saltá entre edificios que se tambalean.',
    start: dachshundJump,
  },
];
