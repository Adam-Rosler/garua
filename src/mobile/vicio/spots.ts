// Lightweight static venue registration for the 4 Lima minigames on phone.
// Keeps the playable stage in play.ts dynamically imported so first-load bundle stays untouched.
import { distance } from '../hud/types';
import { VICIO_LIST, VICIO_VENUES, type VicioGameId } from '../../game/vicio/venues';
import { isSpotOpen, registerMobileActivities, type MobileActivityId, type MobileActivitySpot } from './find';
import { formatVicioBest } from './records';
import type { Profile } from '../profile';

export const VICIO_MOBILE_SPOTS: MobileActivitySpot[] = VICIO_LIST.map(v => ({
  id: v.id,
  kind: v.mobileKind,
  es: v.title.es,
  en: v.title.en,
  descEs: v.desc.es,
  descEn: v.desc.en,
  placeEs: v.place.es,
  placeEn: v.place.en,
  x: v.pos[0],
  z: v.pos[2],
  yaw: v.yaw,
  hours: v.hours,
  vicio: true,
}));

export function initMobileVicioSpots(launch: (id: VicioGameId) => boolean) {
  registerMobileActivities(
    VICIO_MOBILE_SPOTS,
    (id: MobileActivityId, profile: Profile, es: boolean) => {
      if (id === 'sapo' || id === 'karaoke' || id === 'fulbito' || id === 'fronton') {
        return formatVicioBest(id, profile.vicio, es);
      }
      return null;
    },
    (id: MobileActivityId) => {
      if (id === 'sapo' || id === 'karaoke' || id === 'fulbito' || id === 'fronton') {
        return launch(id);
      }
      return false;
    },
  );
}

/** Find a Lima minigame venue within interaction range on foot. */
export function vicioSpotNear(pos: { x: number; z: number }, radius = 4.2): MobileActivitySpot | null {
  let best: MobileActivitySpot | null = null;
  let bestD = radius;
  for (const s of VICIO_MOBILE_SPOTS) {
    const d = distance(pos, s);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function vicioSpotPrompt(spot: MobileActivitySpot, hour: number, es: boolean): string {
  const v = VICIO_VENUES[spot.id as VicioGameId];
  if (!isSpotOpen(spot, hour)) {
    return es ? `${v.short.es} · Abre ${String(Math.floor(v.hours[0])).padStart(2, '0')}:00` : `${v.short.en} · Opens ${String(Math.floor(v.hours[0])).padStart(2, '0')}:00`;
  }
  return es ? v.label.es : v.label.en;
}
