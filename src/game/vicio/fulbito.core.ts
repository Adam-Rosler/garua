// Pure deterministic simulation for FULBITO street futsal penalty shoot-out.
// 5 kicks each + sudden death (cap 8). Supports aiming, power/curve sweet spot, keeper reads & dives.
import { clamp } from '../../core/math';
import type { Difficulty } from './venues';

export const FULBITO_GOAL = {
  /** Half-width of futsal goal (3.0 m wide). */
  hw: 1.5,
  /** Height of crossbar (2.0 m high). */
  hh: 2.0,
  /** Penalty spot distance in front of goal line (+z). */
  spotZ: 6.2,
  /** Ball radius. */
  r: 0.11,
};

export type KickResult = '' | 'goal' | 'save' | 'post' | 'wide' | 'over';
export type FulbitoPhase = 'aim' | 'charge' | 'fly' | 'keep_wait' | 'keep_tell' | 'keep_fly' | 'pause' | 'done';

export interface FulbitoInput {
  /** Aim movement (-1..1). */
  ax: number;
  ay: number;
  /** Optional direct goal-plane aim override (touch drag). */
  directX?: number;
  directY?: number;
  /** Hold to charge shot power/curve, release to strike. */
  shootHold: boolean;
  /** Keeper dive selection: side (-1 left, 0 center, 1 right), high (0 low, 1 high). */
  dive?: { side: -1 | 0 | 1; high: 0 | 1 } | null;
}

export interface FulbitoEvent {
  kind: 'kick' | 'goal' | 'save' | 'post' | 'miss' | 'dive';
}

const G = 9.81;

export class FulbitoGame {
  readonly difficulty: Difficulty;
  /** 0 = player shooting, 1 = Braulio shooting (player keeping). */
  turn: 0 | 1 = 0;
  me: boolean[] = [];
  rival: boolean[] = [];
  phase: FulbitoPhase = 'aim';
  phaseT = 0;

  /** Player shot aim in goal coordinates. */
  aimX = 0;
  aimY = 0.85;
  /** Shot power 0..1.18 (0.58..0.90 is the golden curve sweet spot). */
  power = 0;
  powerDir = 1;

  /** Ball state in goal coordinates (z = 0 is goal line, +z is towards penalty spot). */
  ball = { x: 0, y: FULBITO_GOAL.r, z: FULBITO_GOAL.spotZ, vx: 0, vy: 0, vz: 0, spinX: 0 };
  /** Keeper state in goal coordinates (x in [-1.35, 1.35], y height of hands). */
  keeper = { x: 0, y: 0.95, side: 0, high: 0, dived: false, t: 0 };
  /** Kicker tell before Braulio shoots (-1 left, 0 center, 1 right; high 0/1). */
  tell = { side: 0 as -1 | 0 | 1, high: 0 as 0 | 1, realSide: 0 as -1 | 0 | 1, realHigh: 0 as 0 | 1, show: false };

  lastRes: KickResult = '';
  events: FulbitoEvent[] = [];
  private history: number[] = [];
  private rngState: number;
  private keepWait = 1.0;

  constructor(difficulty: Difficulty = 0, seed = 6201) {
    this.difficulty = difficulty;
    this.rngState = (seed | 0) || 6201;
    this.resetTurn(0);
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) | 0;
    return (this.rngState >>> 0) / 4294967296;
  }

  get myGoals(): number { return this.me.filter(Boolean).length; }
  get rivalGoals(): number { return this.rival.filter(Boolean).length; }
  get over(): boolean { return this.phase === 'done'; }
  get won(): boolean { return this.myGoals > this.rivalGoals; }
  get draw(): boolean { return this.myGoals === this.rivalGoals; }
  get sweetSpot(): boolean { return this.power >= 0.56 && this.power <= 0.90; }

  get medal(): number {
    if (!this.won) return 0;
    const diff = this.myGoals - this.rivalGoals;
    if (diff >= 3 || (this.difficulty === 2 && diff >= 2)) return 3;
    if (diff >= 2 || this.difficulty >= 1) return 2;
    return 1;
  }

  private isMatchDecided(): boolean {
    const a = this.myGoals, b = this.rivalGoals;
    const i = this.me.length, j = this.rival.length;
    if (i <= 5 && j <= 5 && (i < 5 || j < 5)) {
      return a > b + (5 - j) || b > a + (5 - i);
    }
    return (i === j && a !== b) || (i >= 8 && j >= 8);
  }

  private resetTurn(turn: 0 | 1) {
    this.turn = turn;
    this.lastRes = '';
    this.ball = { x: 0, y: FULBITO_GOAL.r, z: FULBITO_GOAL.spotZ, vx: 0, vy: 0, vz: 0, spinX: 0 };
    this.keeper = { x: 0, y: 0.95, side: 0, high: 0, dived: false, t: 0 };
    this.phaseT = 0;
    if (turn === 0) {
      this.phase = 'aim';
      this.power = 0;
      this.powerDir = 1;
    } else {
      this.phase = 'keep_wait';
      this.keepWait = 0.72 + this.rand() * 0.45;
      const realSide = (this.rand() < 0.14 ? 0 : this.rand() < 0.5 ? -1 : 1) as -1 | 0 | 1;
      const realHigh = (this.rand() < 0.44 ? 1 : 0) as 0 | 1;
      const feintChance = [0.06, 0.28, 0.46][this.difficulty];
      const fake = this.rand() < feintChance;
      const tellSide = fake ? ((realSide === 0 ? (this.rand() < 0.5 ? -1 : 1) : -realSide) as -1 | 0 | 1) : realSide;
      this.tell = { side: tellSide, high: realHigh, realSide, realHigh, show: false };
    }
  }

  step(dt: number, input: FulbitoInput): FulbitoEvent[] {
    this.events = [];
    if (dt <= 0 || this.phase === 'done') return this.events;
    this.phaseT += dt;

    if (this.phase === 'aim' || this.phase === 'charge') {
      if (input.directX !== undefined && input.directY !== undefined) {
        this.aimX = clamp(input.directX, -FULBITO_GOAL.hw - 0.18, FULBITO_GOAL.hw + 0.18);
        this.aimY = clamp(input.directY, 0.14, FULBITO_GOAL.hh + 0.18);
      } else {
        this.aimX = clamp(this.aimX + input.ax * 2.5 * dt, -FULBITO_GOAL.hw - 0.18, FULBITO_GOAL.hw + 0.18);
        this.aimY = clamp(this.aimY + input.ay * 1.9 * dt, 0.14, FULBITO_GOAL.hh + 0.18);
      }
    }

    if (this.phase === 'aim') {
      if (input.shootHold && this.phaseT >= 0.15) {
        this.phase = 'charge';
        this.phaseT = 0;
        this.power = 0.08;
        this.powerDir = 1;
      }
    } else if (this.phase === 'charge') {
      const rate = [1.0, 1.24, 1.48][this.difficulty];
      this.power += this.powerDir * rate * dt;
      if (this.power >= 1.15) { this.power = 1.15; this.powerDir = -1; }
      else if (this.power <= 0.08) { this.power = 0.08; this.powerDir = 1; }
      if (!input.shootHold && this.phaseT >= 0.08) {
        this.strikeByPlayer();
      }
    } else if (this.phase === 'fly') {
      this.stepFlight(dt);
    } else if (this.phase === 'keep_wait') {
      if (this.phaseT >= this.keepWait) {
        this.phase = 'keep_tell';
        this.phaseT = 0;
        this.tell.show = true;
      }
    } else if (this.phase === 'keep_tell') {
      if (input.dive && !this.keeper.dived) {
        this.triggerDive(input.dive.side, input.dive.high);
      }
      const tellDur = [0.68, 0.54, 0.42][this.difficulty];
      if (this.phaseT >= tellDur) {
        this.strikeByRival();
      }
    } else if (this.phase === 'keep_fly') {
      if (input.dive && !this.keeper.dived) {
        this.triggerDive(input.dive.side, input.dive.high);
      }
      this.stepFlight(dt);
    } else if (this.phase === 'pause') {
      if (this.phaseT >= 0.95) {
        if (this.isMatchDecided()) {
          this.phase = 'done';
        } else {
          this.resetTurn(this.turn === 0 ? 1 : 0);
        }
      }
    }
    return this.events;
  }

  private triggerDive(side: -1 | 0 | 1, high: 0 | 1) {
    this.keeper.dived = true;
    this.keeper.side = side;
    this.keeper.high = high;
    this.keeper.t = 0;
    this.events.push({ kind: 'dive' });
  }

  private strikeByPlayer() {
    const over = Math.max(0, this.power - 0.92);
    const speed = 13.5 + Math.min(1, this.power) * 11.5;
    const spread = 0.05 + over * 0.95 + (this.power < 0.35 ? 0.1 : 0);
    const tx = this.aimX + (this.rand() - 0.5) * 2 * spread;
    const ty = Math.max(0.12, this.aimY + (this.rand() - 0.5) * 2 * spread * 0.7 + over * 1.45);
    const tFlight = FULBITO_GOAL.spotZ / speed;

    this.ball.vx = tx / tFlight;
    this.ball.vy = (ty - FULBITO_GOAL.r) / tFlight + 0.5 * G * tFlight;
    this.ball.vz = -FULBITO_GOAL.spotZ / tFlight;
    // Slight street-fulbito curve towards the aimed post when inside sweet spot
    this.ball.spinX = this.sweetSpot ? Math.sign(this.aimX) * 0.55 : 0;

    // Braulio reads corner tendencies based on difficulty
    const playerSide = Math.abs(this.aimX) < 0.38 ? 0 : Math.sign(this.aimX);
    this.history.push(playerSide);
    if (this.history.length > 6) this.history.shift();

    const readChance = [0.22, 0.45, 0.64][this.difficulty];
    let kSide: -1 | 0 | 1;
    if (this.rand() < readChance) {
      kSide = playerSide as -1 | 0 | 1;
    } else if (this.history.length >= 3 && this.rand() < 0.35) {
      kSide = this.history[this.history.length - 2] as -1 | 0 | 1;
    } else {
      kSide = (Math.floor(this.rand() * 3) - 1) as -1 | 0 | 1;
    }
    const kHigh: 0 | 1 = this.rand() < (0.35 + this.difficulty * 0.18)
      ? (this.aimY > 1.05 ? 1 : 0)
      : (this.rand() < 0.45 ? 1 : 0);
    this.triggerDive(kSide, kHigh);

    this.phase = 'fly';
    this.phaseT = 0;
    this.events.push({ kind: 'kick' });
  }

  private strikeByRival() {
    const speed = [13.0, 15.2, 17.8][this.difficulty];
    const wild = [0.26, 0.18, 0.10][this.difficulty];
    const tx = this.tell.realSide * 1.12 + (this.rand() - 0.5) * 2 * wild;
    const ty = (this.tell.realHigh ? 1.42 : 0.38) + (this.rand() - 0.5) * 2 * wild;
    const tFlight = FULBITO_GOAL.spotZ / speed;

    this.ball.vx = tx / tFlight;
    this.ball.vy = (Math.max(0.14, ty) - FULBITO_GOAL.r) / tFlight + 0.5 * G * tFlight;
    this.ball.vz = -FULBITO_GOAL.spotZ / tFlight;
    this.ball.spinX = 0;

    this.phase = 'keep_fly';
    this.phaseT = 0;
    this.events.push({ kind: 'kick' });
  }

  private stepFlight(dt: number) {
    const b = this.ball, k = this.keeper;
    if (k.dived) {
      k.t += dt;
      const s = 1 - Math.exp(-k.t * 6.5);
      k.x = k.side * 1.12 * s;
      k.y = k.side === 0
        ? (k.high ? 1.55 : 0.65)
        : (k.high ? 1.38 : 0.42) * s + 0.95 * (1 - s);
    }

    const z0 = b.z;
    b.vy -= G * dt;
    b.vx += b.spinX * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.y < FULBITO_GOAL.r) {
      b.y = FULBITO_GOAL.r;
      b.vy = Math.abs(b.vy) * 0.45;
    }

    if (z0 > 0 && b.z <= 0 && !this.lastRes) {
      const ax = Math.abs(b.x);
      const reach = this.turn === 1 ? 0.56 : [0.40, 0.47, 0.54][this.difficulty];
      const keeperDist = Math.hypot(b.x - k.x, b.y - k.y);
      const inFrame = ax < FULBITO_GOAL.hw - 0.05 && b.y < FULBITO_GOAL.hh - 0.05;
      const hitPost =
        (Math.abs(ax - FULBITO_GOAL.hw) < 0.10 && b.y <= FULBITO_GOAL.hh + 0.08) ||
        (Math.abs(b.y - FULBITO_GOAL.hh) < 0.10 && ax <= FULBITO_GOAL.hw + 0.08);

      if (hitPost) {
        this.lastRes = 'post';
        b.vz = Math.abs(b.vz) * 0.42;
        b.vx = Math.sign(b.x || 1) * 3.2;
        this.events.push({ kind: 'post' });
      } else if (inFrame && keeperDist <= reach) {
        this.lastRes = 'save';
        b.vz = Math.abs(b.vz) * 0.35;
        b.vx = (k.side || Math.sign(b.x || 1)) * 2.5;
        b.vy = 2.6;
        this.events.push({ kind: 'save' });
      } else if (inFrame) {
        this.lastRes = 'goal';
        b.vz *= 0.14;
        b.vx *= 0.25;
        this.events.push({ kind: 'goal' });
      } else {
        this.lastRes = b.y >= FULBITO_GOAL.hh ? 'over' : 'wide';
        this.events.push({ kind: 'miss' });
      }

      const scored = this.lastRes === 'goal';
      if (this.turn === 0) this.me.push(scored);
      else this.rival.push(scored);
      this.phase = 'pause';
      this.phaseT = 0;
    } else if (this.phaseT > 1.8) {
      this.lastRes = 'wide';
      if (this.turn === 0) this.me.push(false);
      else this.rival.push(false);
      this.events.push({ kind: 'miss' });
      this.phase = 'pause';
      this.phaseT = 0;
    }
  }
}
