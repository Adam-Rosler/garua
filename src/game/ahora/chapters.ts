import type { L, SaveInfo } from '../types';
/** The names of the chapters. The start menu stands before the game does and cannot ask it (tests/game/ahora.test.ts compares them) */
export const CHAPTERS: readonly (readonly [string, string])[] = [
  ['Cuarenta sonrisas', 'Forty Smiles'],
  ['La vela roja', 'The Red Wing'],
  ['Cuarenta y dos Teos', 'Forty-two Teos'],
  ['Novecientas una', 'Nine Hundred and One'],
  ['Fiado', 'On Credit'],
  ['Cuarto 304', 'Room 304'],
  ['Lavado completo', 'Full Wash'],
  ['La gata del parque', 'The Park Cat'],
  ['Luz de guardia', 'Light on Duty'],
  ['La ingeniera', 'The Engineer'],
  ['Dos kilos de palta', 'Two Kilos of Avocado'],
  ['Función de medianoche', 'Late Show'],
  ['Piso quince', 'Fifteenth Floor'],
  ['Flagrancia', 'In the Act'],
  ['Debajo', 'Underneath'],
  ['Al aire', 'On the Air'],
  ['La noche de la garúa', 'The Night of the Garúa'],
  ['Farallón', 'Farallón'],
  ['Novecientas tres', 'Nine Hundred and Three'],
];
/** "Capítulo 4 de 19" */
export const chapterLine = (n: number, name = false): L => { const c = CHAPTERS[n - 1], of = CHAPTERS.length; return { es: `Capítulo ${n} de ${of}${name && c ? ` · ${c[0]}` : ''}`, en: `Chapter ${n} of ${of}${name && c ? ` · ${c[1]}` : ''}` }; };
/** the chapter a saved story stands in: tickets carry only its title, also as «Antes de …» between two chapters */
export function chapterOf(s: SaveInfo): number { return 1 + CHAPTERS.findIndex(c => s.title.es === c[0] || s.title.es.includes(`«${c[0]}»`)); }
