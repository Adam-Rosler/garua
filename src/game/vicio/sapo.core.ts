// Pure deterministic simulation for SAPO (traditional Peruvian brass-coin frog table game).
// Shared identically between desktop 3D WebGPU and mobile touch/canvas builds.
import { clamp } from '../../core/math';
import type { Difficulty } from './venues';

export interface SapoHole {
  id: string;
  /** Local table coordinates: x in [-0.26, 0.26], z in [-0.26, 0.26] (back = -z, front = +z). */
  x: number;
  z: number;
  r: number;
  pts: number;
  kind: 'frog' | 'ranita' | 'molino' | 'puente' | 'hole';
  es: string;
  en: string;
}

export const SAPO_TABLE = {
  /** Table top size in metres (half-extents). */
  hw: 0.29,
  hd: 0.29,
  topY: 0.88,
  /** Throw line distance in front of table centre (+z). */
  throwZ: 2.35,
  throwY: 1.12,
  /** Total brass fichas per match (2 sets of 6). */
  totalCoins: 12,
};

/** Authentic Peruvian Sapo layout: brass frog mouth at center (1000), small frog behind (500),
 *  molino spinner (400), two bridges (250), and surrounding scoring slots (50–300). */
export const SAPO_HOLES: SapoHole[] = [
  { id: 'sapo', x: 0, z: -0.02, r: 0.044, pts: 1000, kind: 'frog', es: '¡SAPO! +1000', en: 'FROG MOUTH! +1000' },
  { id: 'ranita', x: 0, z: -0.175, r: 0.036, pts: 500, kind: 'ranita', es: '¡Ranita! +500', en: 'Little Frog! +500' },
  { id: 'molino', x: 0, z: 0.145, r: 0.038, pts: 400, kind: 'molino', es: '¡Molino! +400', en: 'Spinner! +400' },
  { id: 'puente_l', x: -0.155, z: -0.02, r: 0.038, pts: 250, kind: 'puente', es: 'Puente izq. +250', en: 'Left Bridge +250' },
  { id: 'puente_r', x: 0.155, z: -0.02, r: 0.038, pts: 250, kind: 'puente', es: 'Puente der. +250', en: 'Right Bridge +250' },
  { id: 'h_tl', x: -0.165, z: -0.175, r: 0.04, pts: 300, kind: 'hole', es: 'Esquina +300', en: 'Back Corner +300' },
  { id: 'h_tr', x: 0.165, z: -0.175, r: 0.04, pts: 300, kind: 'hole', es: 'Esquina +300', en: 'Back Corner +300' },
  { id: 'h_ml', x: -0.165, z: 0.13, r: 0.04, pts: 150, kind: 'hole', es: 'Hoyo +150', en: 'Slot +150' },
  { id: 'h_mr', x: 0.165, z: 0.13, r: 0.04, pts: 150, kind: 'hole', es: 'Hoyo +150', en: 'Slot +150' },
  { id: 'h_fl', x: -0.085, z: 0.215, r: 0.038, pts: 100, kind: 'hole', es: 'Borde +100', en: 'Front Slot +100' },
  { id: 'h_fr', x: 0.085, z: 0.215, r: 0.038, pts: 100, kind: 'hole', es: 'Borde +100', en: 'Front Slot +100' },
];

export interface SapoCoin {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  angle: number;
  alive: boolean;
  bounces: number;
  landed: SapoHole | null;
}

export interface SapoInput {
  /** Horizontal aim rate (-1..1). */
  aimX: number;
  /** Depth aim rate (-1..1, +1 = deeper towards back of table). */
  aimZ: number;
  /** Direct target coordinate override (touch/pointer), optional. */
  directX?: number;
  directZ?: number;
  /** True while holding the throw button to charge wrist loft. */
  hold: boolean;
}

export interface SapoEvent {
  kind: 'throw' | 'wood' | 'brass' | 'frog' | 'score' | 'miss';
  pts?: number;
  label?: { es: string; en: string };
}

const G = 9.81;
const TARGETS = [1100, 1850, 2650] as const;
const WIND_MAX = [0.05, 0.32, 0.62] as const;
const SWAY = [0.012, 0.028, 0.048] as const;
const METER_SPEED = [1.05, 1.35, 1.72] as const;

export class SapoGame {
  readonly difficulty: Difficulty;
  readonly target: number;
  score = 0;
  frogs = 0;
  hits = 0;
  thrown = 0;
  left = SAPO_TABLE.totalCoins;
  /** Aim target on the table surface. */
  aimX = 0;
  aimZ = -0.02;
  /** Wrist charge 0..1 oscillating while held; sweet spot is around 0.72. */
  charge = 0;
  chargeDir = 1;
  phase: 'aim' | 'charge' | 'fly' | 'settle' | 'done' = 'aim';
  phaseT = 0;
  /** Terrace breeze along X (m/s^2 lateral acceleration on coin). */
  windX = 0;
  coin: SapoCoin | null = null;
  /** Coins resting on the table (missed holes) or recent landing markers. */
  settled: { x: number; z: number; hit: boolean }[] = [];
  lastLabel: { es: string; en: string } | null = null;
  lastPts = 0;
  events: SapoEvent[] = [];
  private time = 0;
  private rngState: number;

  constructor(difficulty: Difficulty = 0, seed = 4501) {
    this.difficulty = difficulty;
    this.target = TARGETS[difficulty];
    this.rngState = (seed | 0) || 4501;
    this.pickWind();
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) | 0;
    return ((this.rngState >>> 0) / 4294967296);
  }

  private pickWind() {
    const m = WIND_MAX[this.difficulty];
    this.windX = (this.rand() * 2 - 1) * m;
  }

  get over(): boolean { return this.phase === 'done'; }
  get won(): boolean { return this.score >= this.target; }

  /** Sweet-spot quality (1 = dead centre at 0.72, 0 = far off). */
  get releaseQuality(): number {
    return clamp(1 - Math.abs(this.charge - 0.72) / 0.34, 0, 1);
  }

  /** Effective aim coordinate including gentle hand breathing sway. */
  get liveAim(): { x: number; z: number } {
    const s = SWAY[this.difficulty];
    return {
      x: clamp(this.aimX + Math.sin(this.time * 2.1) * s, -SAPO_TABLE.hw + 0.03, SAPO_TABLE.hw - 0.03),
      z: clamp(this.aimZ + Math.cos(this.time * 1.65) * s * 0.7, -SAPO_TABLE.hd + 0.03, SAPO_TABLE.hd - 0.03),
    };
  }

  /** Preview arc points in local table coordinates for visual trajectory aid. */
  previewArc(steps = 12): [number, number, number][] {
    const a = this.liveAim;
    const loft = 0.56 + (this.phase === 'charge' ? this.charge : 0.72) * 0.38;
    const pts: [number, number, number][] = [];
    const x0 = a.x * 0.25, y0 = SAPO_TABLE.throwY, z0 = SAPO_TABLE.throwZ;
    const dz = a.z - z0;
    const dx = a.x - x0;
    const dy = SAPO_TABLE.topY - y0;
    const T = loft;
    const vx = dx / T, vz = dz / T, vy = (dy + 0.5 * G * T * T) / T;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * T;
      pts.push([
        x0 + vx * t + 0.5 * this.windX * t * t * (this.difficulty === 0 ? 0.35 : 0.6),
        y0 + vy * t - 0.5 * G * t * t,
        z0 + vz * t,
      ]);
    }
    return pts;
  }

  step(dt: number, input: SapoInput): SapoEvent[] {
    this.events = [];
    if (dt <= 0 || this.phase === 'done') return this.events;
    this.time += dt;
    this.phaseT += dt;

    if (this.phase === 'aim' || this.phase === 'charge') {
      if (input.directX !== undefined && input.directZ !== undefined) {
        this.aimX = clamp(input.directX, -SAPO_TABLE.hw + 0.03, SAPO_TABLE.hw - 0.03);
        this.aimZ = clamp(input.directZ, -SAPO_TABLE.hd + 0.03, SAPO_TABLE.hd - 0.03);
      } else {
        const sp = 0.44;
        this.aimX = clamp(this.aimX + input.aimX * sp * dt, -SAPO_TABLE.hw + 0.03, SAPO_TABLE.hw - 0.03);
        this.aimZ = clamp(this.aimZ - input.aimZ * sp * dt, -SAPO_TABLE.hd + 0.03, SAPO_TABLE.hd - 0.03);
      }
    }

    if (this.phase === 'aim') {
      if (input.hold && this.phaseT >= 0.14) {
        this.phase = 'charge';
        this.phaseT = 0;
        this.charge = 0.08;
        this.chargeDir = 1;
      }
    } else if (this.phase === 'charge') {
      this.charge += this.chargeDir * METER_SPEED[this.difficulty] * dt;
      if (this.charge >= 1) { this.charge = 1; this.chargeDir = -1; }
      else if (this.charge <= 0.04) { this.charge = 0.04; this.chargeDir = 1; }
      if (!input.hold && this.phaseT >= 0.07) {
        this.launch();
      }
    } else if (this.phase === 'fly') {
      this.stepCoin(dt);
    } else if (this.phase === 'settle') {
      if (this.phaseT >= 0.65) {
        if (this.left <= 0) {
          this.phase = 'done';
        } else {
          this.phase = 'aim';
          this.phaseT = 0;
          this.coin = null;
          if (this.thrown % 3 === 0) this.pickWind();
        }
      }
    }
    return this.events;
  }

  private launch() {
    const a = this.liveAim;
    const q = this.releaseQuality;
    const errScale = (1 - q) * (0.11 + this.difficulty * 0.035) + 0.008;
    const depthOff = (this.charge - 0.72) * (0.28 + this.difficulty * 0.08);
    const jitterX = (this.rand() - 0.5) * 2 * errScale;
    const jitterZ = (this.rand() - 0.5) * 2 * errScale * 0.8 + depthOff;

    const x0 = a.x * 0.25, y0 = SAPO_TABLE.throwY, z0 = SAPO_TABLE.throwZ;
    const tx = a.x + jitterX;
    const tz = a.z + jitterZ;
    const flightT = 0.56 + this.charge * 0.36;
    const vx = (tx - x0) / flightT;
    const vz = (tz - z0) / flightT;
    const vy = (SAPO_TABLE.topY - y0 + 0.5 * G * flightT * flightT) / flightT;

    this.coin = {
      x: x0, y: y0, z: z0,
      vx, vy, vz,
      spin: 14 + q * 10,
      angle: 0,
      alive: true,
      bounces: 0,
      landed: null,
    };
    this.thrown++;
    this.left = Math.max(0, SAPO_TABLE.totalCoins - this.thrown);
    this.phase = 'fly';
    this.phaseT = 0;
    this.events.push({ kind: 'throw' });
  }

  private stepCoin(dt: number) {
    const c = this.coin;
    if (!c || !c.alive) return;
    const sub = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / sub;
    const top = SAPO_TABLE.topY;

    for (let i = 0; i < sub; i++) {
      c.vy -= G * h;
      c.vx += this.windX * h;
      c.x += c.vx * h;
      c.y += c.vy * h;
      c.z += c.vz * h;
      c.angle += c.spin * h;

      // Backboard & angled wooden wing bounce (authentic Sapo cabinet has 3 raised walls around the deck)
      if (c.y >= top && c.y <= top + 0.42) {
        if (c.z < -SAPO_TABLE.hd && c.vz < 0 && Math.abs(c.x) <= SAPO_TABLE.hw + 0.04) {
          c.z = -SAPO_TABLE.hd;
          c.vz = -c.vz * 0.36;
          c.vx *= 0.72;
          c.bounces++;
          this.events.push({ kind: 'wood' });
        }
        if (Math.abs(c.x) > SAPO_TABLE.hw && c.z <= SAPO_TABLE.hd && c.z >= -SAPO_TABLE.hd && Math.sign(c.x) * c.vx > 0) {
          c.x = Math.sign(c.x) * SAPO_TABLE.hw;
          c.vx = -c.vx * 0.36;
          c.vz *= 0.78;
          c.bounces++;
          this.events.push({ kind: 'wood' });
        }
      }

      // Check table deck contact
      if (c.y <= top && c.vy < 0) {
        const onDeck = Math.abs(c.x) <= SAPO_TABLE.hw + 0.015 && Math.abs(c.z) <= SAPO_TABLE.hd + 0.015;
        if (onDeck) {
          const hit = this.checkHole(c.x, c.z);
          if (hit) {
            c.landed = hit;
            c.alive = false;
            c.y = top - 0.04;
            this.score += hit.pts;
            this.hits++;
            if (hit.kind === 'frog') this.frogs++;
            this.lastPts = hit.pts;
            this.lastLabel = { es: hit.es, en: hit.en };
            this.settled.push({ x: hit.x, z: hit.z, hit: true });
            this.events.push({
              kind: hit.kind === 'frog' ? 'frog' : hit.kind === 'molino' || hit.kind === 'puente' ? 'brass' : 'score',
              pts: hit.pts,
              label: this.lastLabel,
            });
            this.phase = 'settle';
            this.phaseT = 0;
            return;
          }
          // Missed holes: bounce once on the wooden deck, may still roll into a nearby hole!
          if (c.bounces < 2 && Math.abs(c.vy) > 0.65) {
            c.y = top + 0.002;
            c.vy = -c.vy * 0.34;
            c.vx *= 0.48;
            c.vz *= 0.48;
            c.spin *= 0.5;
            c.bounces++;
            this.events.push({ kind: 'wood' });
          } else {
            c.y = top + 0.004;
            c.alive = false;
            this.lastPts = 0;
            this.lastLabel = { es: 'En la madera · 0', en: 'On the wood · 0' };
            this.settled.push({ x: clamp(c.x, -SAPO_TABLE.hw, SAPO_TABLE.hw), z: clamp(c.z, -SAPO_TABLE.hd, SAPO_TABLE.hd), hit: false });
            this.events.push({ kind: 'miss', pts: 0, label: this.lastLabel });
            this.phase = 'settle';
            this.phaseT = 0;
            return;
          }
        } else if (c.y < 0.02 || this.phaseT > 1.8) {
          c.alive = false;
          this.lastPts = 0;
          this.lastLabel = { es: 'Afuera · 0', en: 'Wide · 0' };
          this.events.push({ kind: 'miss', pts: 0, label: this.lastLabel });
          this.phase = 'settle';
          this.phaseT = 0;
          return;
        }
      }
    }
    if (this.phaseT > 2.2) {
      c.alive = false;
      this.lastPts = 0;
      this.lastLabel = { es: 'Afuera · 0', en: 'Wide · 0' };
      this.events.push({ kind: 'miss', pts: 0, label: this.lastLabel });
      this.phase = 'settle';
      this.phaseT = 0;
    }
  }

  private checkHole(x: number, z: number): SapoHole | null {
    // Slightly generous capture radius on easy so new players feel the table respond fairly
    const bonus = this.difficulty === 0 ? 0.011 : this.difficulty === 1 ? 0.005 : 0;
    let best: SapoHole | null = null;
    let bestD = 1e9;
    for (const h of SAPO_HOLES) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d <= h.r + bonus && d < bestD) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  /** Medal 0..3 based on target score. */
  get medal(): number {
    if (this.score >= Math.round(this.target * 1.45)) return 3;
    if (this.score >= Math.round(this.target * 1.15)) return 2;
    if (this.score >= this.target) return 1;
    return 0;
  }
}
