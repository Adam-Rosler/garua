// The cast of «La deuda». All of them invented, all of them adults.
import type { Scr, NpcOpt } from '../../script';
import type { V3Like } from '../../../core/types';

export const NAMES: Record<string, string> = {
  pocha: 'Tía Pocha', quincena: 'Quincena', fideo: 'Fideo', ladrillo: 'Ladrillo',
  notario: 'El Notario', nieves: 'Señorita Nieves', madre: 'Mamá', maca: 'Maca', teo: 'Teo', tello: 'Capitana Tello',
  cobra: 'Cobrador', cobra2: 'El otro', casera2: 'Casera',
};
const LOOK: Record<string, NpcOpt> = {
  pocha: { model: 'f_adult_02', sex: 'f', age: 'old', seed: 8801, palette: { upper: [.21, .075, .05], lower: 'charcoal', hair: [2.1, 2.1, 2.2], build: .7, scale: .9 }, idle: 'f_idle_neutral_05' },
  quincena: { model: 'm_adult_07', sex: 'm', age: 'adult', seed: 8802, palette: { upper: 'navy', lower: 'black' }, idle: 'm_idle_neutral_03' },
  fideo: { model: 'm_adult_02', sex: 'm', age: 'adult', seed: 8803, palette: { upper: 'burgundy', lower: 'mid_denim', build: -.9 }, idle: 'm_idle_nervous_01' },
  ladrillo: { model: 'm_adult_06', sex: 'm', age: 'adult', seed: 8804, palette: { upper: 'olive', lower: 'black_denim', build: 1.2, scale: 1.06 }, idle: 'm_idle_neutral_05' },
  notario: { model: 'm_business_04', sex: 'm', age: 'old', seed: 8805, palette: { upper: 'black', lower: 'black', hair: [2.5, 2.5, 2.6], build: -.4 }, idle: 'm_idle_neutral_01' },
  nieves: { model: 'f_business_01', sex: 'f', age: 'adult', seed: 8806, palette: { upper: 'charcoal', lower: 'charcoal' }, idle: 'f_idle_neutral_01' },
  cobra: { model: 'm_adult_11', sex: 'm', age: 'adult', seed: 8811, palette: { upper: 'black', lower: 'mid_denim' }, idle: 'm_idle_neutral_03' },
  cobra2: { model: 'm_adult_13', sex: 'm', age: 'adult', seed: 8812, palette: { upper: 'grey_melange', lower: 'charcoal', build: .8 }, idle: 'm_idle_neutral_05' },
  casera2: { model: 'f_adult_09', sex: 'f', age: 'adult', seed: 8813, palette: { upper: 'teal', lower: 'slate', build: .4, scale: .92 }, idle: 'f_idle_neutral_05' },
};
export const looks = LOOK;
export const person = (s: Scr, id: string, pos: V3Like, yaw: number, o: NpcOpt = {}) => {
  const reuse = !s.people.has(id) && s.g.cast.find(id);
  const b = s.npc(id, id, pos, yaw, { ...LOOK[id], name: NAMES[id], ...o });
  if (reuse === b && !o.seat) {
    if (b.a.ragdoll) b.a.setRagdoll(false);
    b.standUp();
    b.stop();
    b.a.stop(undefined, 0);
    b.a.hp = 100;
    b.a.faction = 'civil';
    (b.a as any).surrendered = false;
    b.gaze(null);
    b.put(pos, yaw);
  }
  return b;
};
