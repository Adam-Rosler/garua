// Pure deterministic simulation for PALETA FRONTÓN (Peruvian wall-paddle sport born in Lima in 1945).
// Court: 11.2m wide × 10.0m deep, 5.0m tall concrete front wall with 0.60m red metallic chapa strip.
import { clamp } from '../../core/math';
import type { Difficulty } from './venues';

export const FRONTON_COURT = {
  /** Half-width of court in metres (11.2m total, fits real Enrique Palacios 11.9m pitch). */
  hw: 5.4,
  /** Court depth from front wall (z = 0) to back line (z = 10.0). */
  depth: 10.0,
  /** Front wall height (5.0m). */
  wallH: 5.0,
  /** Iconic red metallic chapa strip height at bottom of wall (0.60m — hitting it is a fault!). */
  chapaH: 0.60,
  /** Service line distance from front wall. */
  serveZ: 4.5,
  /** Target score to win (win by 2, hard cap at 9). */
  target: 7,
  cap: 9,
};

export type FrontonShot = 'drive' | 'drop' | 'smash';

export interface FrontonInput {
  /** Movement on court (-1..1). */
  mx: number;
  mz: number;
  /** Optional direct court position override (touch drag). */
  directX?: number;
  directZ?: number;
  /** Requested paddle swing this frame, if any. */
  shot?: FrontonShot | null;
}

export interface FrontonEvent {
  kind: 'hit_me' | 'hit_rival' | 'wall' | 'chapa' | 'bounce' | 'point_me' | 'point_rival';
  shot?: FrontonShot;
  reason?: { es: string; en: string };
}

const G = 11.2;
/** Minimum body-to-body spacing (metres) so Maca and Don Lucho never crowd or clip into each other. */
const MIN_PLAYER_SEP = 1.35;

export class FrontonGame {
  readonly difficulty: Difficulty;
  meScore = 0;
  rivalScore = 0;
  /** Who must strike the ball next: 0 = player, 1 = Don Lucho. */
  hitter: 0 | 1 = 0;
  /** Who serves the current point: 0 = player, 1 = Don Lucho. */
  server: 0 | 1 = 0;
  phase: 'serve' | 'rally' | 'pause' | 'done' = 'serve';
  phaseT = 0;
  rally = 0;
  longestRally = 0;

  /** Player and Don Lucho positions on the court (x in [-hw, hw], z in [1.2, depth]). */
  me = { x: -1.3, z: 6.4, swingT: 0, lastShot: 'drive' as FrontonShot };
  rival = { x: 1.4, z: 6.2, swingT: 0, lastShot: 'drive' as FrontonShot };

  /** Fast black rubber ball in court coordinates (z = 0 is the front wall). */
  ball = { x: -1.1, y: 1.1, z: 6.0, vx: 0, vy: 0, vz: 0, hitWall: false, bounces: 0 };
  /** Predicted next floor landing point for crisp court-positioning cues. */
  landing: { x: number; z: number } | null = null;
  lastCall: { es: string; en: string } | null = null;
  events: FrontonEvent[] = [];
  private rngState: number;

  constructor(difficulty: Difficulty = 0, seed = 8845) {
    this.difficulty = difficulty;
    this.rngState = (seed | 0) || 8845;
    this.setupServe(0);
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) | 0;
    return (this.rngState >>> 0) / 4294967296;
  }

  get over(): boolean { return this.phase === 'done'; }
  get won(): boolean { return this.meScore > this.rivalScore; }
  get medal(): number {
    if (!this.won) return 0;
    const diff = this.meScore - this.rivalScore;
    if (diff >= 4 || (this.difficulty === 2 && diff >= 2)) return 3;
    if (diff >= 2 || this.difficulty >= 1) return 2;
    return 1;
  }

  /** Distance from player to ball (horizontal). */
  get playerReachDist(): number {
    return Math.hypot(this.ball.x - this.me.x, this.ball.z - this.me.z);
  }

  /** True when the ball is within the player's strike zone. */
  get canStrike(): boolean {
    if (this.phase === 'serve') return this.server === 0;
    if (this.phase !== 'rally' || this.hitter !== 0 || !this.ball.hitWall) return false;
    return this.playerReachDist <= 1.75 && this.ball.y <= 2.35;
  }

  private setupServe(who: 0 | 1) {
    this.server = who;
    this.hitter = who;
    this.phase = 'serve';
    this.phaseT = 0;
    this.rally = 0;
    this.me.x = who === 0 ? -1.25 : -1.75;
    this.me.z = who === 0 ? 5.6 : 6.2;
    this.rival.x = who === 1 ? 1.25 : 1.75;
    this.rival.z = who === 1 ? 5.6 : 6.2;
    const sx = who === 0 ? this.me.x + 0.35 : this.rival.x - 0.35;
    const sz = who === 0 ? this.me.z - 0.35 : this.rival.z - 0.35;
    this.ball = { x: sx, y: 1.05, z: sz, vx: 0, vy: 0, vz: 0, hitWall: false, bounces: 0 };
    this.landing = null;
  }

  /** Keep player and Don Lucho cleanly apart on court; the non-hitter gives right-of-way (dar cancha). */
  private separatePlayers() {
    const minX = -FRONTON_COURT.hw + 0.5, maxX = FRONTON_COURT.hw - 0.5;
    const minZ = 1.3, maxZ = FRONTON_COURT.depth - 0.4;
    let dx = this.rival.x - this.me.x;
    let dz = this.rival.z - this.me.z;
    let d = Math.hypot(dx, dz);
    if (d >= MIN_PLAYER_SEP) return;
    let nx: number, nz: number;
    if (d < 1e-4) {
      nx = this.me.x <= 0 ? 1 : -1;
      nz = 0;
    } else {
      nx = dx / d;
      nz = dz / d;
    }
    const overlap = MIN_PLAYER_SEP - d;
    const meShare = this.hitter === 0 ? 0.25 : 0.75;
    const rivalShare = 1 - meShare;
    this.me.x = clamp(this.me.x - nx * overlap * meShare, minX, maxX);
    this.me.z = clamp(this.me.z - nz * overlap * meShare, minZ, maxZ);
    this.rival.x = clamp(this.rival.x + nx * overlap * rivalShare, minX, maxX);
    this.rival.z = clamp(this.rival.z + nz * overlap * rivalShare, minZ, maxZ);

    // Second pass if either player hit a boundary so guaranteed clearance still holds
    dx = this.rival.x - this.me.x;
    dz = this.rival.z - this.me.z;
    d = Math.hypot(dx, dz);
    if (d < MIN_PLAYER_SEP - 1e-3) {
      const rem = MIN_PLAYER_SEP - d;
      const sx = Math.abs(nx) > 0.2 ? Math.sign(nx) : (this.me.x <= 0 ? 1 : -1);
      const tryRivalX = clamp(this.rival.x + sx * rem, minX, maxX);
      if (Math.hypot(tryRivalX - this.me.x, this.rival.z - this.me.z) >= MIN_PLAYER_SEP - 0.02) {
        this.rival.x = tryRivalX;
      } else {
        this.me.x = clamp(this.me.x - sx * rem, minX, maxX);
      }
    }
  }

  private isGameWon(): boolean {
    const a = this.meScore, b = this.rivalScore;
    if (a >= FRONTON_COURT.cap || b >= FRONTON_COURT.cap) return true;
    return (a >= FRONTON_COURT.target || b >= FRONTON_COURT.target) && Math.abs(a - b) >= 2;
  }

  step(dt: number, input: FrontonInput): FrontonEvent[] {
    this.events = [];
    if (dt <= 0 || this.phase === 'done') return this.events;
    this.phaseT += dt;
    this.me.swingT = Math.max(0, this.me.swingT - dt);
    this.rival.swingT = Math.max(0, this.rival.swingT - dt);

    // Move player smoothly across the concrete court
    if (this.phase === 'serve' || this.phase === 'rally') {
      if (input.directX !== undefined && input.directZ !== undefined) {
        const dx = clamp(input.directX, -FRONTON_COURT.hw + 0.5, FRONTON_COURT.hw - 0.5) - this.me.x;
        const dz = clamp(input.directZ, 1.3, FRONTON_COURT.depth - 0.4) - this.me.z;
        const d = Math.hypot(dx, dz), maxStep = 7.4 * dt;
        if (d > maxStep && d > 1e-4) {
          this.me.x += (dx / d) * maxStep;
          this.me.z += (dz / d) * maxStep;
        } else {
          this.me.x += dx;
          this.me.z += dz;
        }
      } else {
        const sp = 6.2;
        this.me.x = clamp(this.me.x + input.mx * sp * dt, -FRONTON_COURT.hw + 0.5, FRONTON_COURT.hw - 0.5);
        this.me.z = clamp(this.me.z - input.mz * sp * dt, 1.3, FRONTON_COURT.depth - 0.4);
      }
    }

    if (this.phase === 'serve') {
      this.separatePlayers();
      if (this.server === 0) {
        this.ball.x = this.me.x + 0.32;
        this.ball.z = this.me.z - 0.32;
        this.ball.y = 0.95 + Math.abs(Math.sin(this.phaseT * 4.5)) * 0.25;
        if (input.shot && this.phaseT >= 0.2) {
          this.strike(0, input.shot, input.mx);
          this.phase = 'rally';
          this.phaseT = 0;
        }
      } else {
        this.ball.x = this.rival.x - 0.32;
        this.ball.z = this.rival.z - 0.32;
        this.ball.y = 0.95 + Math.abs(Math.sin(this.phaseT * 4.5)) * 0.25;
        if (this.phaseT >= 0.85) {
          this.strike(1, 'drive', (this.rand() - 0.5) * 1.1);
          this.phase = 'rally';
          this.phaseT = 0;
        }
      }
      return this.events;
    }

    if (this.phase === 'pause') {
      if (this.phaseT >= 1.15) {
        if (this.isGameWon()) {
          this.phase = 'done';
        } else {
          const total = this.meScore + this.rivalScore;
          this.setupServe((Math.floor(total / 2) % 2) as 0 | 1);
        }
      }
      return this.events;
    }

    // Active rally: check player strike input
    if (input.shot && this.hitter === 0 && this.ball.hitWall && this.me.swingT <= 0.05) {
      if (this.canStrike) {
        this.strike(0, input.shot, input.mx);
      } else {
        // Whiff feedback without instant loss — player can still scramble if time permits
        this.me.swingT = 0.22;
      }
    }

    // Don Lucho AI movement & strike, then guarantee clean body separation on court
    this.stepRival(dt);
    this.separatePlayers();
    // Ball physics
    this.stepBall(dt);
    this.updateLanding();
    return this.events;
  }

  private strike(who: 0 | 1, shot: FrontonShot, aimDir: number) {
    const b = this.ball;
    const actor = who === 0 ? this.me : this.rival;
    actor.swingT = 0.32;
    actor.lastShot = shot;

    // Choose target point on the front wall (z = 0)
    const opponent = who === 0 ? this.rival : this.me;
    let wallX: number;
    if (who === 0) {
      // Aim across court using directional stick/keys, or automatically away from Don Lucho if neutral
      const bias = Math.abs(aimDir) > 0.15 ? aimDir * 3.8 : -Math.sign(opponent.x || 1) * 2.3;
      wallX = clamp(actor.x * 0.35 + bias, -FRONTON_COURT.hw + 0.75, FRONTON_COURT.hw - 0.75);
    } else {
      const smart = [0.35, 0.7, 0.95][this.difficulty];
      const away = -Math.sign(this.me.x || (this.rand() < 0.5 ? -1 : 1)) * (2.4 + this.difficulty * 0.9);
      wallX = clamp(away * smart + (this.rand() - 0.5) * 2.4 * (1 - smart), -FRONTON_COURT.hw + 0.7, FRONTON_COURT.hw - 0.7);
    }

    // Shot height on front wall & flight speed
    let wallY = 1.65;
    let speedZ = 12.2;
    if (shot === 'drop') {
      wallY = FRONTON_COURT.chapaH + 0.28 + (this.rand() - 0.5) * 0.14;
      speedZ = 8.4;
      // Risk hitting the red chapa if player hits a drop-shot while stretched way out
      if (who === 0 && this.phase === 'rally' && this.playerReachDist > 1.52 && this.rand() < 0.25) {
        wallY = FRONTON_COURT.chapaH - 0.08;
      }
    } else if (shot === 'smash') {
      wallY = 1.12 + this.rand() * 0.32;
      speedZ = 15.8 + (who === 1 ? this.difficulty * 1.1 : 0);
      if (who === 0 && this.phase === 'rally' && this.ball.y < 0.45 && this.rand() < 0.22) {
        wallY = FRONTON_COURT.chapaH - 0.06;
      }
    } else {
      wallY = 1.55 + this.rand() * 0.45;
      speedZ = 11.4 + this.difficulty * 0.8 + Math.min(2.6, this.rally * 0.18);
    }

    const tWall = Math.max(0.18, b.z / speedZ);
    b.vx = (wallX - b.x) / tWall;
    b.vz = -b.z / tWall;
    b.vy = (wallY - b.y + 0.5 * G * tWall * tWall) / tWall;
    b.hitWall = false;
    b.bounces = 0;

    this.hitter = who === 0 ? 1 : 0;
    this.rally++;
    if (this.rally > this.longestRally) this.longestRally = this.rally;
    this.events.push({ kind: who === 0 ? 'hit_me' : 'hit_rival', shot });
  }

  private stepRival(dt: number) {
    const r = this.rival, b = this.ball;
    const speed = [4.05, 5.15, 6.25][this.difficulty];
    let tx = 0, tz = 5.6;
    if (this.hitter === 1) {
      if (this.landing && b.hitWall) {
        // Don Lucho is left-handed ("El Zurdo"): line up cleanly to the right of the bounce
        tx = clamp(this.landing.x + 0.32, -FRONTON_COURT.hw + 0.55, FRONTON_COURT.hw - 0.55);
        tz = clamp(this.landing.z + 0.38, 1.5, FRONTON_COURT.depth - 0.5);
      } else {
        tx = clamp(b.x * 0.65, -FRONTON_COURT.hw + 0.7, FRONTON_COURT.hw - 0.7);
        tz = 5.4;
      }
      // If Maca stands directly in Don Lucho's approach lane, arc cleanly around her
      const toMeX = this.me.x - r.x, toMeZ = this.me.z - r.z;
      const dMe = Math.hypot(toMeX, toMeZ);
      if (dMe < MIN_PLAYER_SEP + 0.55 && dMe > 1e-3) {
        const dodge = r.x >= this.me.x ? 1 : -1;
        tx = clamp(tx + dodge * 0.75, -FRONTON_COURT.hw + 0.55, FRONTON_COURT.hw - 0.55);
        tz = clamp(tz + (r.z >= this.me.z ? 0.45 : -0.45), 1.5, FRONTON_COURT.depth - 0.5);
      }
    } else {
      // Clear the hitting lane (dar cancha): yield smoothly to the opposite half-court
      const awaySide = this.me.x >= 0 ? -1 : 1;
      tx = clamp(awaySide * Math.max(1.9, Math.abs(this.me.x) * 0.65 + 1.35), -FRONTON_COURT.hw + 0.9, FRONTON_COURT.hw - 0.9);
      tz = this.me.z < 5.2 ? 6.5 : 5.3;
    }

    const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz);
    if (d > 0.06) {
      const step = Math.min(d, speed * dt);
      r.x += (dx / d) * step;
      r.z += (dz / d) * step;
    }

    if (this.hitter === 1 && b.hitWall && b.bounces <= 1 && r.swingT <= 0.04) {
      const dist = Math.hypot(b.x - r.x, b.z - r.z);
      const reach = [1.28, 1.44, 1.58][this.difficulty];
      if (dist <= reach && b.y <= 2.15 && (b.bounces === 1 || b.z > 3.2)) {
        // Don Lucho picks shot mix based on difficulty
        const p = this.rand();
        let shot: FrontonShot = 'drive';
        if (this.difficulty >= 1 && this.me.z > 6.8 && p < 0.28 + this.difficulty * 0.14) shot = 'drop';
        else if (this.difficulty >= 1 && p > 0.78 - this.difficulty * 0.1) shot = 'smash';
        // Occasional unforced error on easy if rally is long
        if (this.difficulty === 0 && this.rally > 6 && this.rand() < 0.16) return;
        this.strike(1, shot, 0);
      }
    }
  }

  private stepBall(dt: number) {
    const b = this.ball;
    const sub = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      b.vy -= G * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.z += b.vz * h;

      // Front wall impact (z <= 0.06)
      if (b.z <= 0.06 && b.vz < 0) {
        b.z = 0.06;
        // Hit the red metallic chapa strip or outside wall bounds? Striker loses the point!
        if (b.y < FRONTON_COURT.chapaH || b.y > FRONTON_COURT.wallH || Math.abs(b.x) > FRONTON_COURT.hw) {
          this.events.push({ kind: 'chapa' });
          const winner: 0 | 1 = this.hitter; // The opponent of whoever just struck it
          this.awardPoint(
            winner,
            b.y < FRONTON_COURT.chapaH
              ? { es: '¡Chapa roja! Falta', en: 'Red chapa! Fault' }
              : { es: '¡Afuera de la pared!', en: 'Off the front wall!' },
          );
          return;
        }
        b.hitWall = true;
        const rebound = 0.76;
        b.vz = -b.vz * rebound;
        b.vx *= 0.86;
        // Ensure clean playable rebound loft off the concrete wall
        b.vy = Math.max(b.vy * 0.72, 1.35 + Math.min(2.4, Math.abs(b.vz) * 0.16));
        this.events.push({ kind: 'wall' });
      }

      // Floor bounce (y <= 0.04)
      if (b.y <= 0.04 && b.vy < 0) {
        b.y = 0.04;
        if (!b.hitWall) {
          // Ball bounced before reaching the front wall -> striker loses point
          this.awardPoint(this.hitter, { es: 'No llegó a la pared', en: 'Short of the wall' });
          return;
        }
        b.bounces++;
        this.events.push({ kind: 'bounce' });
        if (b.bounces === 1) {
          // First bounce out of court lines -> striker loses point!
          if (Math.abs(b.x) > FRONTON_COURT.hw || b.z > FRONTON_COURT.depth || b.z < 0.25) {
            this.awardPoint(this.hitter, { es: '¡Pelota larga! Afuera', en: 'Long ball! Out' });
            return;
          }
          b.vy = Math.max(3.1, -b.vy * 0.68);
          b.vx *= 0.88;
          b.vz *= 0.86;
        } else {
          // Second bounce -> the waiting hitter failed to return it!
          const winner: 0 | 1 = this.hitter === 0 ? 1 : 0;
          this.awardPoint(winner, { es: '¡Dos botes! Punto', en: 'Double bounce! Point' });
          return;
        }
      }

      // Ball flew past back boundary without bouncing
      if (b.z > FRONTON_COURT.depth + 2.5) {
        const winner: 0 | 1 = b.bounces >= 1 ? (this.hitter === 0 ? 1 : 0) : this.hitter;
        this.awardPoint(winner, b.bounces >= 1 ? { es: '¡Punto ganador!', en: 'Clean winner!' } : { es: '¡Se fue larga!', en: 'Out long!' });
        return;
      }
    }
  }

  private awardPoint(winner: 0 | 1, reason: { es: string; en: string }) {
    if (winner === 0) this.meScore++;
    else this.rivalScore++;
    this.lastCall = reason;
    this.phase = 'pause';
    this.phaseT = 0;
    this.landing = null;
    this.events.push({ kind: winner === 0 ? 'point_me' : 'point_rival', reason });
  }

  private updateLanding() {
    const b = this.ball;
    if (this.phase !== 'rally' || !b.hitWall || b.bounces >= 2) {
      this.landing = null;
      return;
    }
    const disc = b.vy * b.vy + 2 * G * Math.max(0, b.y - 0.04);
    const t = (b.vy + Math.sqrt(disc)) / G;
    if (t > 0 && t < 3) {
      this.landing = {
        x: clamp(b.x + b.vx * t, -FRONTON_COURT.hw, FRONTON_COURT.hw),
        z: clamp(b.z + b.vz * t, 0.5, FRONTON_COURT.depth),
      };
    } else {
      this.landing = null;
    }
  }
}
