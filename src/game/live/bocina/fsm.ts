// Pure, deterministic state machine for Bocina road-rage escalation and consequences.
import { clamp } from '../../../core/math';
import { OUTCOME_SUMMARIES } from './lines';
import type {
  BocinaConsequences,
  BocinaOutcome,
  BocinaPhase,
  EscalationKind,
  PlayerStance,
} from './types';

export interface FsmConfig {
  seed?: number;
  forcedEscalation?: EscalationKind;
}

export class BocinaFSM {
  phase: BocinaPhase = 'approach';
  tension = 0.25;
  stance: PlayerStance = 'uncommitted';
  escalation: EscalationKind = 'none';
  outcome: BocinaOutcome | null = null;
  playerHitAggressor = false;
  playerHitVictim = false;
  playerFiredPublic = false;
  playerBrandishedGun = false;
  aggressorDown = false;
  aggressorSurrendered = false;
  victimDown = false;
  witnessesPanicked = false;
  policeAlertedByNpc = false;

  readonly plannedEscalation: EscalationKind;

  constructor(cfg: FsmConfig = {}) {
    if (cfg.forcedEscalation !== undefined) {
      this.plannedEscalation = cfg.forcedEscalation;
    } else {
      const s = Math.abs(Math.floor(cfg.seed ?? 1)) % 10;
      // 40% stays fists, 40% escalates to blade, 20% escalates to handgun.
      this.plannedEscalation = s < 4 ? 'blade' : s < 6 ? 'handgun' : 'none';
    }
  }

  advance(next: BocinaPhase) {
    this.phase = next;
    if (next === 'brake') this.tension = Math.max(this.tension, 0.35);
    if (next === 'argue') this.tension = Math.max(this.tension, 0.55);
    if (next === 'brawl') this.tension = Math.max(this.tension, 0.75);
    if (next === 'escalate') this.tension = 1;
  }

  addTension(delta: number) {
    this.tension = clamp(this.tension + delta, 0, 1);
  }

  /** Player tries to calm both drivers down. Returns true if peaceful defusal succeeds. */
  attemptDefuse(playerHoldingGun: boolean, firmFollowup = true): boolean {
    if (playerHoldingGun) {
      this.playerBrandishedGun = true;
      this.stance = 'hostile';
      this.addTension(0.45);
      return false;
    }
    if (!firmFollowup) {
      this.stance = 'intervene';
      this.addTension(0.35);
      return false;
    }
    this.stance = 'defuse';
    this.tension = 0.1;
    this.outcome = 'defused';
    this.phase = 'resolve';
    return true;
  }

  chooseBackAway() {
    if (this.stance === 'uncommitted') this.stance = 'back_away';
  }

  chooseIntervene() {
    this.stance = 'intervene';
    this.addTension(0.25);
  }

  recordPlayerAssault(target: 'aggressor' | 'victim', withGun = false) {
    if (withGun) this.playerFiredPublic = true;
    if (target === 'victim') {
      this.playerHitVictim = true;
      this.stance = 'hostile';
      this.addTension(0.45);
    } else {
      this.playerHitAggressor = true;
      if (this.stance !== 'hostile') this.stance = 'intervene';
      this.addTension(0.25);
    }
  }

  recordPlayerGunshot() {
    this.playerFiredPublic = true;
    this.addTension(0.4);
    if (this.playerHitVictim) this.stance = 'hostile';
  }

  /** Decides whether the fistfight escalates to a weapon right now. */
  triggerEscalation(aggressorHpRatio: number, brawlSeconds: number): EscalationKind {
    if (this.escalation !== 'none') return this.escalation;
    if (this.plannedEscalation === 'none') return 'none';
    const ready =
      aggressorHpRatio <= 0.72 ||
      brawlSeconds >= 3.2 ||
      this.tension >= 0.92;
    if (!ready) return 'none';
    this.escalation = this.plannedEscalation;
    this.witnessesPanicked = true;
    if (this.escalation === 'handgun') this.policeAlertedByNpc = true;
    this.advance('escalate');
    return this.escalation;
  }

  markAggressorStopped(surrendered: boolean) {
    this.aggressorDown = true;
    this.aggressorSurrendered = surrendered;
    this.phase = 'resolve';
  }

  finalize(): BocinaConsequences {
    let outcome: BocinaOutcome;
    if (this.outcome === 'defused' && !this.playerHitVictim && !this.playerFiredPublic) {
      outcome = 'defused';
    } else if (this.playerHitVictim || (this.playerFiredPublic && !this.aggressorDown)) {
      outcome = 'chaotic';
    } else if (this.aggressorDown && (this.stance === 'intervene' || this.playerHitAggressor)) {
      outcome = 'stopped_aggressor';
    } else if (this.stance === 'hostile') {
      outcome = 'chaotic';
    } else {
      outcome = 'backed_away';
    }
    this.outcome = outcome;
    this.phase = 'done';

    if (outcome === 'defused') {
      return {
        outcome,
        barrioRep: 3,
        respect: 1,
        cash: 35,
        medal: 3,
        policeCrime: null,
        newsKind: 'defused',
        summary: OUTCOME_SUMMARIES.defused,
      };
    }

    if (outcome === 'stopped_aggressor') {
      const armedStop = this.escalation !== 'none';
      const reckless = this.playerFiredPublic;
      return {
        outcome,
        barrioRep: reckless ? 0 : armedStop ? 4 : 3,
        respect: armedStop ? 2 : 1,
        cash: reckless ? 0 : armedStop ? 60 : 40,
        medal: reckless ? 2 : armedStop ? 3 : 2,
        policeCrime: reckless ? 'shooting' : null,
        newsKind: armedStop ? 'armed' : 'brawl',
        summary: OUTCOME_SUMMARIES.stopped_aggressor,
      };
    }

    if (outcome === 'chaotic') {
      return {
        outcome,
        barrioRep: -3,
        respect: 0,
        cash: 0,
        medal: 0,
        policeCrime: this.playerFiredPublic ? 'shooting' : 'assault',
        newsKind: 'chaos',
        summary: OUTCOME_SUMMARIES.chaotic,
      };
    }

    return {
      outcome: 'backed_away',
      barrioRep: 0,
      respect: 0,
      cash: 0,
      medal: 1,
      policeCrime: null,
      newsKind: this.escalation !== 'none' ? 'armed' : 'brawl',
      summary: OUTCOME_SUMMARIES.backed_away,
    };
  }
}
