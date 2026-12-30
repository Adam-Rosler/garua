// Shared traffic density preset (Calm / Normal / Rush hour) for desktop and mobile.
// Desktop presets respect each tier’s existing population budget.
// Mobile uses separate caps for low and standard detail.

export const TRAFFIC_PRESETS = ['calm', 'normal', 'rush'] as const;
export type TrafficPreset = typeof TRAFFIC_PRESETS[number];

export interface TrafficTuning {
  /** Multiplier applied to the existing time-of-day density curve. */
  densityScale: number;
  /** Minimum share of Lima's rush-hour density (DENS[cls][0]) guaranteed in this preset. */
  rushFloor: number;
  /** Hard ceiling relative to DENS[cls][0]. */
  rushCap: number;
  /** Share of the active tier's agent cap (`TIERS[mode].max`) used (never > 1.0). */
  maxScale: number;
  /** Share of that cap reserved for the 560 m zone around the player (normal = existing 0.75). */
  innerShare: number;
  /** Multiplier on AI horn probability (still bounded by Behave's global horn cooldown). */
  hornScale: number;
  /** Bounded mobile active-car cap on low/performance detail (normal preserves existing 11). */
  mobileCarsLow: number;
  /** Bounded mobile active-car cap on standard/high detail (normal preserves existing 20). */
  mobileCarsNormal: number;
}

export const TRAFFIC_TUNING: Record<TrafficPreset, TrafficTuning> = {
  calm: {
    densityScale: 0.50,
    rushFloor: 0,
    rushCap: 1.0,
    maxScale: 0.55,
    innerShare: 0.75,
    hornScale: 0.45,
    mobileCarsLow: 6,
    mobileCarsNormal: 10,
  },
  normal: {
    densityScale: 1.00,
    rushFloor: 0,
    rushCap: 1.0,
    maxScale: 1.00,
    innerShare: 0.75,
    hornScale: 1.00,
    mobileCarsLow: 11,
    mobileCarsNormal: 20,
  },
  rush: {
    densityScale: 1.35,
    rushFloor: 1.00,
    rushCap: 1.12,
    maxScale: 1.00,
    innerShare: 0.81,
    hornScale: 1.45,
    mobileCarsLow: 15,
    mobileCarsNormal: 28,
  },
};

export function trafficPreset(value: unknown): TrafficPreset {
  return value === 'calm' || value === 'normal' || value === 'rush' ? value : 'normal';
}

export function trafficLabel(mode: TrafficPreset, es: boolean): string {
  if (mode === 'calm') return es ? 'Calmado' : 'Calm';
  if (mode === 'rush') return es ? 'Hora punta' : 'Rush hour';
  return 'Normal';
}

/**
 * Effective vehicles/km/lane for road class `cls`, given the existing time-of-day
 * density and Lima rush-hour peak (DENS[cls][0]).
 */
export function demandForClass(
  baseDensity: number,
  rushPeak: number,
  preset: TrafficPreset,
): number {
  if (preset === 'normal') return baseDensity;
  const t = TRAFFIC_TUNING[preset];
  if (preset === 'calm') return baseDensity * t.densityScale;
  if (rushPeak <= 0) return 0;
  return Math.min(rushPeak * t.rushCap, Math.max(baseDensity * t.densityScale, rushPeak * t.rushFloor));
}
