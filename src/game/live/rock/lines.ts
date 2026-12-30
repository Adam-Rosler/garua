// Everything Doble Hoja say between the songs. Each of them has one voice.
import type { Part } from './show';
import { T } from '../../util';
import { register } from '../spoken';
import { guest } from './real';

export const singers:Partial<Record<Part|'voice',string>>={voice:'sol',guitar:'jimena',keys:'beto_teclas'};
export const hosts:Partial<Record<Part|'voice',string>>={voice:'Sol · Causa FM',guitar:'Jimena · Causa FM',keys:'Beto · Causa FM'};
export const dedication=T('“Two-Ply Thunder”, de Doble Hoja. Tema original de Causa FM.',
    '“Two-Ply Thunder” by Doble Hoja. A Causa FM original.');
export const HISTORY=T('En El Suche, la gente se acerca en cuanto se oye la primera guitarra.',
  'In El Suche the crowd gathers as soon as the first guitar rings out.');
export const HINT=T('Marca el botón que se prende. El cambio sale solo al compás.',
  'Press the lit button ahead of time. The change fires on the beat.');
export const THANKS=T('¡Gracias, El Suche! ¡Somos Doble Hoja!','Thank you, El Suche! We’re Doble Hoja!');
export const OFFER=T('Somos Doble Hoja. Tocamos un tema nuevo. ¿Te encargas de la consola?',
    'We’re Doble Hoja. We have a new song to play. Want to run the desk?');
export const GOLD=T('¡Se prendió hasta la última fila! Un aplauso para la consola.',
  'Even the back row was on fire! Let’s hear it for the desk.');
export const GOOD=T('¡Qué tal cierre! Gracias por hacernos la segunda.','What a finish! Thanks for having our backs.');
export const MISSED=T('Se nos fueron los cambios. La próxima los dejamos listos antes del golpe.',
  'We missed the changes. Next time, arm the buttons before the beat.');

// The opening lines use subtitles only.
register('rock_consola','beto_teclas','instructive',HINT);
if(!guest)register('rock_gracias','sol','stage',THANKS);
register('rock_final_oro','sol','stage',GOLD);
register('rock_final_bien','sol','stage',GOOD);
register('rock_final_tarde','sol','wry',MISSED);
