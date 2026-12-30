// What the law minds, how much, and how it is noticed. Severity 0..10; `cap` = highest level this kind of thing alone can lead to.
import type { L } from '../types';
export interface CrimeDef { sev: number; cap: number; /** metres at which it can be heard */ loud: number; es: string; en: string; /** soles, when it ends with a fine */ fine: number; /** opens the way for deadly force */ lethal?: boolean; /** needs a person who feels hurt or robbed to complain */ victim?: boolean; /** same kind again within this time belongs to the same incident */ merge: number }
const C = (sev: number, cap: number, loud: number, fine: number, merge: number, es: string, en: string, o: Partial<CrimeDef> = {}): CrimeDef => ({ sev, cap, loud, fine, merge, es, en, ...o });
export const CRIMES: Record<string, CrimeDef> = {
  bump: C(.5, 1, 14, 60, 20, 'choque leve', 'fender bender'), trespass: C(1, 1, 6, 120, 30, 'ingreso no autorizado', 'trespassing'), speeding: C(1, 1, 30, 180, 40, 'exceso de velocidad', 'speeding'), redLight: C(1, 1, 10, 150, 40, 'luz roja', 'running a red light'), vandalism: C(1.5, 2, 28, 160, 12, 'daños', 'vandalism'), brandish: C(2, 2, 10, 300, 25, 'portar un arma en la vía pública', 'brandishing a weapon'),
  escape: C(2, 2, 4, 200, 20, 'fuga', 'fleeing the police'), theft: C(2.5, 2, 12, 350, 10, 'hurto', 'theft', { victim: true }), resist: C(3, 3, 10, 300, 15, 'resistencia a la autoridad', 'resisting arrest'), assault: C(3, 2, 18, 300, 6, 'agresión', 'assault', { victim: true }), vehicleTheft: C(3, 2, 14, 500, 10, 'robo de vehículo', 'vehicle theft'), carjack: C(4, 3, 24, 700, 10, 'asalto a conductor', 'carjacking', { victim: true }), hitAndRun: C(4, 3, 34, 800, 5, 'atropello y fuga', 'hit and run'),
  robbery: C(5, 3, 24, 1200, 20, 'robo a mano armada', 'armed robbery', { lethal: true, victim: true }), shooting: C(5, 3, 170, 1200, 5, 'disparos', 'shots fired', { lethal: true }), assaultOfficer: C(6, 3, 24, 1500, 5, 'agresión a un policía', 'assaulting an officer'), arson: C(6, 3, 30, 1500, 12, 'incendio provocado', 'arson'), murder: C(7, 4, 40, 0, .5, 'homicidio', 'homicide', { lethal: true }), explosion: C(8, 4, 400, 0, 3, 'explosión', 'explosion', { lethal: true }), murderOfficer: C(9, 5, 60, 0, .5, 'homicidio de un policía', 'killing an officer', { lethal: true }), massDestruction: C(10, 5, 500, 0, 5, 'destrucción masiva', 'mass destruction', { lethal: true }) };
export const crimeName = (k: string): L => { const c = CRIMES[k]; return c ? { es: c.es, en: c.en } : { es: k, en: k }; };
/** heat (0..100) at which a level starts */
export const LEVELS = [0, 8, 25, 45, 68, 88, 101];
export const levelOf = (heat: number) => { let l = 0; while (l < 5 && heat >= LEVELS[l + 1]) l++; return l; };
/** seconds without being seen until the search is called off */
export const UNSEEN = [0, 20, 35, 60, 85, 120];
/** heat a perceived crime adds */
export const heatFor = (sev: number) => sev < 1 ? 5 : 6 + sev * 3.6 + Math.max(0, sev - 5) * 3.2;
