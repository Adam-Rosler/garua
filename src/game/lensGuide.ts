// Viewfinder guidance, bilingual target checklist, timing meter, recenter and adaptive assist helpers for Lens.
import type { V3Like } from '../core/types';
import type { Framed, PhotoTarget } from './lens';
import type { L } from './types';
import { clamp } from '../core/math';

export interface LensChecklistItem {
  id: string;
  name: L;
  detail?: L;
  done: boolean;
  active?: boolean;
  ready?: boolean;
}

export interface LensTimingState {
  ready: boolean;
  /** 0..1 bar fill (drains while lit, fills while waiting) */
  progress: number;
  /** seconds remaining in the current phase */
  left: number;
  /** true when the light window is imminent */
  soon?: boolean;
  label: L;
}

export interface LensStatusLine {
  text: L;
  tone: 'neutral' | 'ready' | 'wait' | 'warn';
}

export interface LensFeedback {
  text: L;
  kind: 'good' | 'warn' | 'bad' | 'info';
  ttl: number;
}

export interface LensTolerances {
  /** max normalized distance from center to edge (default 0.92) */
  edge: number;
  /** multiplier applied to each target's min screen-height share (default 1) */
  minScale: number;
  /** extra seconds of shutter forgiveness around a timing window (default 0) */
  beamGrace: number;
}

export interface LensRecenterTarget {
  pos: V3Like;
  fov?: number;
  label?: L;
}

export interface LensGuideSpec {
  checklist?: () => LensChecklistItem[];
  timing?: () => LensTimingState | null;
  status?: (all: Framed[], timing: LensTimingState | null) => LensStatusLine | null;
  onRecenter?: () => LensRecenterTarget | null;
  recenterHint?: L;
  assistTier?: () => number;
  tolerances?: () => LensTolerances;
  /** gentle aiming pull (rad/s multiplier) toward a nearby remaining target when assist is active */
  magnet?: () => number;
}

export interface DirectionCue {
  /** normalized screen x (-1 left .. +1 right), may exceed +-1 off-screen */
  sx: number;
  /** normalized screen y (-1 bottom .. +1 top), may exceed +-1 off-screen */
  sy: number;
  /** screen angle in radians (0 = right, +pi/2 = down) */
  angle: number;
  onScreen: boolean;
}

export const targetPos = (t: PhotoTarget): V3Like => (typeof t.pos === 'function' ? t.pos() : t.pos);

/** Vertical FOV (degrees) at which a target of `size` metres at `dist` fills `minShare * fillFactor` of the frame height. */
export function idealFovForTarget(
  dist: number,
  size: number,
  minShare: number,
  minFov: number,
  maxFov: number,
  fillFactor = 1.65,
): number {
  const safeDist = Math.max(1, dist);
  const want = Math.max(0.015, minShare * fillFactor);
  const tanHalf = size / (2 * safeDist * want);
  const deg = (2 * Math.atan(tanHalf) * 180) / Math.PI;
  return clamp(deg, minFov, maxFov);
}

/** Project a target into normalized viewfinder coordinates and compute an edge-arrow angle when off-screen. */
export function computeDirectionCue(
  target: PhotoTarget,
  viewPos: ArrayLike<number>,
  look: ArrayLike<number>,
  fovRad: number,
  aspect = 1.6,
): DirectionCue {
  const q = targetPos(target);
  const dx = q[0] - viewPos[0];
  const dy = q[1] - viewPos[1];
  const dz = q[2] - viewPos[2];
  const fl = Math.hypot(look[0], look[2]) || 1e-6;
  const rx = -look[2] / fl;
  const rz = look[0] / fl;
  const ux = -(look[1] * look[0]) / fl;
  const uy = fl;
  const uz = -(look[1] * look[2]) / fl;
  const z = dx * look[0] + dy * look[1] + dz * look[2];
  const x = dx * rx + dz * rz;
  const y = dx * ux + dy * uy + dz * uz;
  const T = Math.tan(fovRad / 2) || 1e-4;
  if (z > 0.1) {
    const sx = x / (z * T * aspect);
    const sy = y / (z * T);
    const onScreen = Math.abs(sx) <= 0.92 && Math.abs(sy) <= 0.92;
    return { sx, sy, angle: Math.atan2(-sy, sx), onScreen };
  }
  // Behind camera: push to the nearest horizontal/vertical border along the lateral direction.
  const len = Math.hypot(x, y) || 1;
  const sx = (x / len) * 2.5;
  const sy = (y / len) * 2.5;
  return { sx, sy, angle: Math.atan2(-sy, sx), onScreen: false };
}

/** Choose the most relevant remaining target to guide the player toward. */
export function pickFocusTarget(all: Framed[]): Framed | null {
  if (!all.length) return null;
  let best: Framed | null = null;
  let bestScore = Infinity;
  for (const f of all) {
    const score = (f.ok ? -10 : 0) + (f.clear ? 0 : 4) + Math.min(f.off, 6);
    if (score < bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return best;
}

/** Explain concisely why a shutter click did not register any target. */
export function classifyMiss(
  all: Framed[],
  timing: LensTimingState | null,
  tolerances?: Partial<LensTolerances>,
): { reason: 'dark' | 'blocked' | 'zoom' | 'aim'; text: L } {
  if (timing && !timing.ready) {
    return {
      reason: 'dark',
      text: {
        es: 'Muy oscuro — dispara solo cuando pase el haz de luz',
        en: 'Too dark — shoot only while the beam is on the yard',
      },
    };
  }
  const focus = pickFocusTarget(all);
  if (!focus) {
    return {
      reason: 'aim',
      text: {
        es: 'Ahí no hay nada que encuadrar — presiona R para centrar',
        en: 'Nothing in frame — press R to recenter on a target',
      },
    };
  }
  const edge = tolerances?.edge ?? 0.92;
  const minScale = tolerances?.minScale ?? 1;
  if (focus.off >= edge) {
    return {
      reason: 'aim',
      text: {
        es: `Fuera de encuadre — sigue la flecha hacia ${focus.t.name.es} o presiona R`,
        en: `Off frame — follow the arrow to ${focus.t.name.en} or press R`,
      },
    };
  }
  if (!focus.clear) {
    return {
      reason: 'blocked',
      text: {
        es: `Vista obstruida hacia ${focus.t.name.es} — ajusta el encuadre`,
        en: `Line of sight blocked to ${focus.t.name.en} — adjust framing`,
      },
    };
  }
  if (focus.k <= (focus.t.min ?? 0.1) * minScale) {
    return {
      reason: 'zoom',
      text: {
        es: `Demasiado lejos — acerca el zoom (Rueda o W) sobre ${focus.t.name.es}`,
        en: `Too far — zoom in closer (Wheel or W) on ${focus.t.name.en}`,
      },
    };
  }
  return {
    reason: 'aim',
    text: {
      es: `Ajusta el encuadre sobre ${focus.t.name.es} y dispara`,
      en: `Center ${focus.t.name.en} in the frame and shoot`,
    },
  };
}

/** Build live bilingual guidance telling the player the next concrete action to frame and capture the focus target. */
export function buildFramingGuidance(
  focus: Framed | null,
  timing: LensTimingState | null,
  assistTier = 0,
  recenterAvailable = false,
  tolerances?: Partial<LensTolerances>,
): LensStatusLine | null {
  if (!focus) return null;
  const edge = tolerances?.edge ?? 0.92;
  const minScale = tolerances?.minScale ?? 1;
  const nameEs = focus.t.name.es;
  const nameEn = focus.t.name.en;
  const rSuffixEs = recenterAvailable ? ' · R: centrar' : '';
  const rSuffixEn = recenterAvailable ? ' · R: center' : '';

  if (focus.ok) {
    if (timing && !timing.ready) {
      return {
        tone: timing.soon ? 'warn' : 'wait',
        text: timing.soon
          ? {
              es: `En foco: ${nameEs} — el haz llega en ${timing.left.toFixed(1)} s`,
              en: `${nameEn} framed — beam arriving in ${timing.left.toFixed(1)} s`,
            }
          : {
              es: `En foco: ${nameEs} — espera el haz de luz`,
              en: `${nameEn} framed — wait for the beam`,
            },
      };
    }
    return {
      tone: 'ready',
      text: {
        es: `¡En foco: ${nameEs}! Haz clic para disparar`,
        en: `${nameEn} locked! Click to shoot`,
      },
    };
  }
  if (!focus.clear && focus.off < 1) {
    return {
      tone: 'warn',
      text: {
        es: `Algo tapa ${nameEs.toLowerCase()} — mueve la cámara${rSuffixEs}`,
        en: `${nameEn} is obstructed — adjust aim${rSuffixEn}`,
      },
    };
  }
  if (focus.off >= edge) {
    return {
      tone: assistTier > 0 ? 'warn' : 'neutral',
      text: {
        es: `Sigue la flecha hacia ${nameEs}${rSuffixEs}`,
        en: `Follow the arrow to ${nameEn}${rSuffixEn}`,
      },
    };
  }
  if (focus.k <= (focus.t.min ?? 0.1) * minScale) {
    return {
      tone: 'neutral',
      text: {
        es: `Acerca el zoom sobre ${nameEs} (Rueda / W)${assistTier > 0 ? rSuffixEs : ''}`,
        en: `Zoom in on ${nameEn} (Wheel / W)${assistTier > 0 ? rSuffixEn : ''}`,
      },
    };
  }
  return {
    tone: 'neutral',
    text: {
      es: `Centra ${nameEs}${rSuffixEs}`,
      en: `Center ${nameEn}${rSuffixEn}`,
    },
  };
}

/**
 * Progressive, fair assist tracker:
 * - Tier 0 (default): full manual challenge, normal framing and beam window.
 * - Tier 1 (after 2 missed shots or 2 uncaptured light cycles): highlights recenter (R),
 *   relaxes edge/size thresholds slightly and adds a subtle aim pull when already close.
 * - Tier 2 (after 4 missed shots or 4 uncaptured light cycles): widens shutter grace around
 *   the beam pass and increases framing forgiveness so a struggling player never soft-locks.
 */
export class AdaptiveAssist {
  misses = 0;
  dryCycles = 0;
  captures = 0;
  private peakTier = 0;
  private cycleHadCapture = false;
  private wasLit = false;

  get tier(): 0 | 1 | 2 {
    const score = this.misses + this.dryCycles;
    const raw: 0 | 1 | 2 = score >= 4 ? 2 : score >= 2 ? 1 : 0;
    if (raw > this.peakTier) this.peakTier = raw;
    // Once a player needed Tier 2 assist, keep at least Tier 1 active for remaining shots.
    return (this.peakTier >= 2 ? Math.max(raw, 1) : raw) as 0 | 1 | 2;
  }

  recordMiss() {
    this.misses++;
  }

  recordCapture() {
    this.captures++;
    this.cycleHadCapture = true;
    // Ease miss pressure slightly on success while preserving earned comfort if they struggled.
    this.misses = Math.max(0, this.misses - 1);
    this.dryCycles = Math.max(0, this.dryCycles - 1);
  }

  /** Call once per frame with whether the light window is currently active. */
  observeBeam(lit: boolean) {
    if (this.wasLit && !lit) {
      if (!this.cycleHadCapture) this.dryCycles++;
      this.cycleHadCapture = false;
    }
    this.wasLit = lit;
  }

  tolerances(): LensTolerances {
    const t = this.tier;
    if (t === 2) return { edge: 0.98, minScale: 0.72, beamGrace: 1.05 };
    if (t === 1) return { edge: 0.96, minScale: 0.85, beamGrace: 0.65 };
    return { edge: 0.92, minScale: 1.0, beamGrace: 0.35 };
  }

  /** Soft aim magnet strength (0 at Tier 0 so normal play is untouched). */
  magnet(): number {
    const t = this.tier;
    return t === 2 ? 3.0 : t === 1 ? 1.2 : 0;
  }
}
