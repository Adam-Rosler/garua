// Shared types and constants for the Bocina (Lima road-rage) barrio module.
import type { L, P3 } from '../../types';

export const BOCINA_ACT_ID = 'bocina_cruce';
export const BOCINA_EVENT_ID = 'bocina_calle';

export type BocinaPhase =
  | 'approach'
  | 'brake'
  | 'exit'
  | 'argue'
  | 'brawl'
  | 'escalate'
  | 'resolve'
  | 'done';

/** Escalation ceiling if the brawl is not defused in time. */
export type EscalationKind = 'none' | 'blade' | 'handgun';

/** How the player engaged with the confrontation. */
export type PlayerStance = 'uncommitted' | 'defuse' | 'back_away' | 'intervene' | 'hostile';

/** Final narrative & mechanical outcome of the encounter. */
export type BocinaOutcome =
  | 'defused'
  | 'stopped_aggressor'
  | 'backed_away'
  | 'chaotic';

export interface BocinaLine {
  who: 'ramiro' | 'braulio' | 'witness' | 'player';
  mood: string;
  text: L;
}

export interface RoadStage {
  /** Human-readable Miraflores street name. */
  street: string;
  /** Center of the bumper-to-bumper standoff on the carriageway. */
  center: P3;
  /** Legal driving heading along the lane (radians). */
  yaw: number;
  /** Lane width in metres. */
  width: number;
  /** Nav lane id when backed by ctx.nav, else -1. */
  laneId: number;
  /** Starting point of the right-way taxi behind the standoff. */
  rightStart: P3;
  /** Final stopped point of the right-way taxi. */
  rightStop: P3;
  /** Starting point of the wrong-way SUV approaching head-on. */
  wrongStart: P3;
  /** Final stopped point of the wrong-way SUV (facing yaw + PI). */
  wrongStop: P3;
  /** Kerbside spot where the player/witnesses have a clear safe view. */
  kerb: P3;
  /** Two adult sidewalk witness positions flanking the standoff. */
  witnesses: [P3, P3];
}

export interface BocinaConsequences {
  outcome: BocinaOutcome;
  barrioRep: number;
  respect: number;
  cash: number;
  /** 0 = none, 1 = bronze, 2 = silver, 3 = gold. */
  medal: 0 | 1 | 2 | 3;
  policeCrime: null | 'assault' | 'shooting';
  newsKind: 'defused' | 'brawl' | 'armed' | 'chaos';
  summary: L;
}

export interface BocinaOptions {
  /** Explicit road stage (used by ActDef spots and deterministic tests/captures). */
  stage?: RoadStage;
  /** Force a specific escalation tier instead of tension/seed roll. */
  escalation?: EscalationKind;
  /** Deterministic seed for line and escalation selection. */
  seed?: number;
  /** True when launched from the replayable ActDef vs spontaneous BarrioEvent. */
  activity?: boolean;
  /** Skip the interactive choice prompt in automated showcase captures if desired. */
  autoChoice?: 'defuse' | 'back_away' | 'intervene';
  /** Faster pacing multiplier for headless tests (default 1). */
  pace?: number;
}

export interface BocinaRecord {
  played: number;
  defused: number;
  stopped: number;
  backedAway: number;
  escalations: number;
  lastEventMin: number;
  bestMedal: number;
}
