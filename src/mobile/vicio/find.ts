// Mobile findability: map symbols, activity list with distance & best result, pass-by hints, and one-line radio/tours/weather tips.
import type { MobileMarker } from '../hud/types';
import { distance, formatDistance } from '../hud/types';
import type { Profile } from '../profile';
import type { MenuAction, Phone } from '../entry';
import { spots as barrioSpots } from '../barrio/texts';
import { venues as concertVenues, type VenueId } from '../concert/guide';

export type MobileActivityId = 'boxing' | 'pena' | 'rock' | 'sapo' | 'karaoke' | 'fulbito' | 'fronton';

export interface MobileActivitySpot {
  id: MobileActivityId;
  kind: 'game' | 'music' | 'tour';
  es: string;
  en: string;
  descEs: string;
  descEn: string;
  placeEs: string;
  placeEn: string;
  x: number;
  z: number;
  yaw: number;
  hours?: [number, number];
  /** Provided when Package 2 registers the 4 new Lima minigames. */
  vicio?: boolean;
}

const MEDAL_ES = ['Sin medalla', 'Bronce', 'Plata', 'Oro'];
const MEDAL_EN = ['No medal', 'Bronze', 'Silver', 'Gold'];
const HINTS_KEY = 'garua.mobile.vicio.hints.v1';

/** Extra activities registered dynamically by Package 2 (keeps Package 1 clean & standalone). */
const extraSpots: MobileActivitySpot[] = [];
let extraBestReader: ((id: MobileActivityId, profile: Profile, es: boolean) => string | null) | null = null;
let extraLauncher: ((id: MobileActivityId) => boolean) | null = null;

export function registerMobileActivities(
  list: MobileActivitySpot[],
  readBest: (id: MobileActivityId, profile: Profile, es: boolean) => string | null,
  launch?: (id: MobileActivityId) => boolean,
) {
  extraSpots.length = 0;
  extraSpots.push(...list);
  extraBestReader = readBest;
  extraLauncher = launch ?? null;
}

export function allMobileActivities(): MobileActivitySpot[] {
  const base: MobileActivitySpot[] = [
    {
      id: 'boxing',
      kind: 'game',
      es: 'Boxeo con Luna',
      en: 'Boxing with Luna',
      descEs: 'Duelo amistoso a cinco puntos en el Parque Kennedy.',
      descEn: 'Friendly first-to-five bout in Parque Kennedy.',
      placeEs: 'Parque Kennedy',
      placeEn: 'Parque Kennedy',
      x: barrioSpots.ring[0],
      z: barrioSpots.ring[2],
      yaw: barrioSpots.ring[3],
    },
    {
      id: 'pena',
      kind: 'music',
      es: 'Peña al paso',
      en: 'Sidewalk peña',
      descEs: 'Palmas y cajón con Violeta y Mauro al aire libre.',
      descEn: 'Claps and cajón with Violeta and Mauro outdoors.',
      placeEs: 'Parque Raimondi · Malecón',
      placeEn: 'Parque Raimondi · Malecón',
      x: concertVenues.raimondi.x,
      z: concertVenues.raimondi.z,
      yaw: concertVenues.raimondi.yaw,
      hours: [15, 21.5],
    },
    {
      id: 'rock',
      kind: 'music',
      es: 'Concierto en El Suche',
      en: 'El Suche concert',
      descEs: 'Prueba de sonido y luces de rock limeño en vivo.',
      descEn: 'Soundcheck and lights for live Lima rock.',
      placeEs: 'Pasaje El Suche',
      placeEn: 'Pasaje El Suche',
      x: concertVenues.el_suche.x,
      z: concertVenues.el_suche.z,
      yaw: concertVenues.el_suche.yaw,
      hours: [19, 24],
    },
  ];
  return [...base, ...extraSpots];
}

export function isSpotOpen(s: MobileActivitySpot, hour: number): boolean {
  if (!s.hours) return true;
  const [a, b] = s.hours;
  return a <= b ? hour >= a && hour < b : hour >= a || hour < b;
}

function fmtHour(h: number): string {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.round((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function bestForSpot(s: MobileActivitySpot, profile: Profile, es: boolean): string | null {
  if (s.id === 'boxing') {
    const rank = profile.street?.boxing ?? 0;
    const lead = profile.street?.lead ?? 0;
    if (!rank) return null;
    return es ? `${MEDAL_ES[rank]} · +${lead}` : `${MEDAL_EN[rank]} · +${lead}`;
  }
  if (s.id === 'pena') {
    const sh = profile.shows;
    const best = Math.max(sh?.palmas?.best ?? 0, sh?.cajon?.best ?? 0);
    return best ? (es ? `Mejor: ${best}%` : `Best: ${best}%`) : null;
  }
  if (s.id === 'rock') {
    const sc = profile.shows?.lights?.best ?? 0;
    return sc ? (es ? `Luces: ${sc}%` : `Lights: ${sc}%`) : null;
  }
  return extraBestReader?.(s.id, profile, es) ?? null;
}

export function mobileActivityMarkers(profile: Profile, es: boolean): MobileMarker[] {
  return allMobileActivities().map(s => {
    const best = bestForSpot(s, profile, es);
    return {
      x: s.x,
      z: s.z,
      name: es ? s.es : s.en,
      kind: s.kind,
      color: s.kind === 'game' ? '#f2a900' : s.kind === 'music' ? '#ff9f68' : '#7dd8d1',
      detail: best ?? (es ? s.placeEs : s.placeEn),
    };
  });
}

export function mobileProximityGuide(x: number, z: number, hour: number, es: boolean): string | null {
  let near: { s: MobileActivitySpot; d: number } | null = null;
  for (const s of allMobileActivities()) {
    const d = distance({ x, z }, s);
    if (d > 34 || d < 3.6) continue;
    if (!near || d < near.d) near = { s, d };
  }
  if (!near) return null;
  const { s, d } = near;
  const name = es ? s.es : s.en;
  const distStr = formatDistance(d, es);
  if (!isSpotOpen(s, hour)) {
    return es
      ? `${name} (${distStr}) · Abre ${fmtHour(s.hours![0])}`
      : `${name} (${distStr}) · Opens ${fmtHour(s.hours![0])}`;
  }
  return es
    ? `${name} a ${distStr} · acércate para jugar`
    : `${name} ${distStr} away · walk closer to play`;
}

export function openMobileGamesMenu(
  ui: Phone,
  pos: { x: number; z: number },
  hour: number,
  onTravel: (x: number, z: number) => void,
  onConcert: (id: VenueId) => void,
  back: () => void,
) {
  const es = ui.es;
  const list = allMobileActivities()
    .map(s => ({ s, d: distance(pos, s) }))
    .sort((a, b) => a.d - b.d);

  const actions: MenuAction[] = list.map(({ s, d }) => {
    const best = bestForSpot(s, ui.profile, es);
    const open = isSpotOpen(s, hour);
    const status = open
      ? formatDistance(d, es)
      : `${formatDistance(d, es)} · ${es ? 'Abre' : 'Opens'} ${fmtHour(s.hours![0])}`;
    const detail = best ? `${best} · ${status}` : `${es ? s.placeEs : s.placeEn} · ${status}`;
    return {
      title: es ? s.es : s.en,
      icon: s.kind === 'music' ? 'sound' : 'flag',
      detail,
      action: () => {
        if ((s.id === 'pena' || s.id === 'rock') && !ui.invite) {
          onConcert(s.id === 'rock' ? 'el_suche' : 'raimondi');
          return;
        }
        if (s.vicio && extraLauncher?.(s.id)) return;
        onTravel(s.x, s.z);
      },
    };
  });

  ui.options(
    es ? 'Juegos y actividades' : 'Games & activities',
    actions,
    back,
    es
      ? 'Toca cualquiera para ir directo. En el mapa puedes filtrar por Juegos.'
      : 'Tap any spot to travel right there. Use the Games filter on the map.',
  );
}

/** One-line hints for Causa FM radio, city games/tours, and changing weather on mobile. */
export class MobileHints {
  private seen: Record<string, number> = {};
  private age = 0;
  private driveT = 0;
  private cool = 6;
  private lastWet = 0;

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(HINTS_KEY) || '{}');
      if (raw && typeof raw === 'object') this.seen = raw;
    } catch {}
  }

  private mark(id: string) {
    this.seen[id] = 1;
    try { localStorage.setItem(HINTS_KEY, JSON.stringify(this.seen)); } catch {}
  }

  step(dt: number, driving: boolean, wet: number, es: boolean, notify: (text: string, ms?: number) => void) {
    this.age += dt;
    this.driveT = driving ? this.driveT + dt : 0;
    if (this.cool > 0) {
      this.cool -= dt;
      this.lastWet = wet;
      return;
    }

    if (driving && !this.seen.radio && this.driveT > 3.5) {
      this.mark('radio');
      this.cool = 18;
      notify(es
        ? 'Causa FM suena en autos · ajústala en Pausa → Causa FM.'
        : 'Causa FM plays in cars · adjust it in Pause → Causa FM.', 4600);
      return;
    }
    if (!this.seen.games && this.age > 24) {
      this.mark('games');
      this.cool = 18;
      notify(es
        ? 'Hay juegos, peña y tours por Miraflores · míralos en Mapa o Pausa → Juegos.'
        : 'Games, live music & tours await in Miraflores · check Map or Pause → Games.', 4800);
      return;
    }
    const shifted = Math.abs(wet - this.lastWet) > .18;
    this.lastWet = wet;
    if (!this.seen.weather && (shifted || this.age > 58)) {
      this.mark('weather');
      this.cool = 18;
      notify(es
        ? 'El clima varía con la hora · puedes fijarlo en Pausa → Clima.'
        : 'Weather shifts with the hour · change it anytime in Pause → Weather.', 4600);
    }
  }
}
