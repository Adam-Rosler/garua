// The house band plays the original studio score.
import data from './real.json';
import { T } from '../../util';
import type { L } from '../../types';

export const real:boolean=data.recording;
export const guest:boolean=data.band||real;
/** the band on the stage and the piece that is played */
export const band='Doble Hoja';
export const piece=real?data.title:'Two-Ply Thunder';
/** one line for a title on screen: what is heard, and whose it is */
export const card:L=guest&&!real?T('“Two-Ply Thunder”  ·  Tema original de GARÚA','“Two-Ply Thunder”  ·  An original GARÚA track'):
  T(band+' · '+piece,band+' · '+piece);
/** the same with the reason for it, where there is room */
export const credits:L=real?T('“'+piece+'”, en grabación de la propia banda.','“'+piece+'”, in the band’s own recording.'):
  T('“Two-Ply Thunder”, tema original de GARÚA.','“Two-Ply Thunder”, an original GARÚA track.');
/** what the desk shows as the tempo; a band without a click is "about" */
export const tempo=real?'± '+data.bpm+' BPM':'112.5 BPM';
/** small line below the name on the sign */
export const billing='CAUSA FM · EN VIVO';
