import type { Actor, V3Like } from '../../../core/types';
import { clamp, damp, quat, wrapAngle } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { S_RED, W_FLASH, W_WALK } from '../../../ai/nav/signals';
import type { Body } from '../../cast';
import type { Game } from '../../game';
import { thing, type Thing } from '../../acts/shapes';
import type { P3 } from '../../types';
import { ahead, d2, d3, floorAt, yawTo } from '../../util';
import {
  CHANGE_NO_CASH,
  CHANGE_THANKS,
  CLOWN_NO_CASH,
  CLOWN_THANKS,
  DOG_FED,
  DOG_PETTED,
  FLOWER_NO_CASH,
  FLOWER_SOLD,
  MONEY_REASONS,
  NIGHT_GREETINGS,
  NIGHT_VOICES,
  PROMPTS,
  VOICES,
} from './lines';
import { aloud, mine } from '../spoken';
import {
  FIT,
  WORN,
  balloonDogModel,
  cardboardMatModel,
  holdUp,
  clownBowTieModel,
  clownHatModel,
  clownNoseModel,
  coinCupModel,
  flowerBucketModel,
  handBouquetModel,
  handbagModel,
  jugglingClubModel,
  placeChangeSign,
  placeFlowerSign,
  tipHatModel,
  woodCrateModel,
} from './props';
import type {
  ChangeSpot,
  ClownSpot,
  DogCrossSpot,
  EsquinaOffer,
  FlowerSpot,
  NightArequipaSpot,
} from './types';
import {
  CHANGE_AVATARS,
  CLOWN_AVATARS,
  FLOWER_AVATARS,
  NIGHT_AREQUIPA_AVATARS,
  STRAY_DOG_MODELS,
  groundPoint,
  hasVehicleThreat,
  isAdultAvatarSpec,
  isClearWalkPath,
  isSafeSidewalkSpot,
} from './validate';

export interface EsquinaAgent {
  readonly id: string;
  readonly kind: 'clown' | 'flower' | 'change' | 'dog' | 'arequipa_night';
  readonly anchorPos: P3;
  readonly alive: boolean;
  update(dt: number): void;
  offer(): EsquinaOffer | null;
  dispose(): void;
}

const DOG_FOOD_ITEMS = ['pan', 'empanada', 'butifarra', 'galletas', 'salchipapa', 'brasa', 'atun', 'croquetas', 'anchovetas'];

function spawnAdultBody(
  g: Game,
  id: string,
  specIdx: number,
  pool: readonly (typeof CLOWN_AVATARS)[number][],
  pos: P3,
  yaw: number,
  seed: number,
): Body | null {
  const spec = pool[Math.abs(specIdx) % pool.length];
  if (!isAdultAvatarSpec(spec) || !g.ctx.actors) return null;
  const p = groundPoint(g.ctx, pos, pos[1]);
  const b = g.cast.spawn(id, p, yaw, {
    model: spec.model,
    sex: spec.sex,
    age: spec.age,
    seed,
    palette: spec.palette,
  });
  const a: any = b.a;
  a.brain = 'game';
  a.kind = 'ped';
  // Protect ambient street-life people from accidental ragdoll death while still reacting if bumped
  const origDmg = a.damage?.bind(a);
  a.damage = (d: any) => {
    const hp = a.hp ?? 100;
    if (origDmg) origDmg({ ...d, amount: Math.min(d?.amount ?? 0, Math.max(0, hp - 15)) });
    if (a.hp !== undefined && a.hp < 15) a.hp = 15;
  };
  return b;
}

function playPlayerGesture(g: Game, clip: string, dur = 1.2) {
  const P: any = g.ctx.player;
  if (!P || P.vehicle) return;
  try {
    if (P.play) P.play([clip, 'give_item'], { dur, fade: 0.2 });
    else P.ent?.play?.({ clip, upper: true, loop: false, fade: 0.2 });
  } catch { /* ignore */ }
}

// ============================================================================
// 1. TRAFFIC LIGHT CLOWN (Payaso de semáforo)
// ============================================================================
type ClownState = 'waiting' | 'entering' | 'performing' | 'bowing' | 'retreating';

export class ClownAgent implements EsquinaAgent {
  readonly id: string;
  readonly kind = 'clown' as const;
  private stagePos: P3;
  private stageYaw: number;
  private stageChecked = false;
  private body: Body | null = null;
  private atts: { remove(): void }[] = [];
  private balloon: { remove(): void; show?(v: boolean): void } | null = null;
  private clubs: Thing[] = [];
  private tipHat: Thing | null = null;
  private state: ClownState = 'waiting';
  private rng: Rng;
  private juggleT = 0;
  private stateT = 0;
  private flourishT = 0;
  private cooldown = 0;
  private forcedShow = false;
  private disposed = false;

  constructor(
    private g: Game,
    readonly spot: ClownSpot,
    private onTipped: () => void,
  ) {
    this.id = spot.id;
    this.stagePos = [...spot.stagePos] as P3;
    this.stageYaw = spot.stageYaw;
    this.rng = new Rng(spot.seed);
    this.spawn();
  }

  get anchorPos(): P3 {
    return this.stagePos;
  }

  get actor(): Actor | null {
    return this.body?.a ?? null;
  }

  get alive(): boolean {
    return !this.disposed && !!this.body?.alive;
  }

  get currentState(): ClownState {
    return this.state;
  }

  /** Used by tests/captures to verify performing state deterministically when signal is red. */
  forcePerform(on: boolean) {
    this.forcedShow = on;
  }

  private spawn() {
    const g = this.g, s = this.spot;
    const variant = Math.abs(s.junctionId) % CLOWN_AVATARS.length;
    const body = spawnAdultBody(g, s.id, variant, CLOWN_AVATARS, s.stagePos, s.stageYaw, s.seed);
    if (!body) return;
    this.body = body;
    const a: any = body.a;
    a.name = 'Payaso de esquina';
    a.expression = 'happy';

    // Physical clown accessories attached directly to adult rig sockets
    const actors: any = g.ctx.actors;
    const fit = FIT[variant], noseH = clownNoseModel(g);
    if (noseH && actors?.attach) {
      this.atts.push(actors.attach(a, noseH, 'mouth', fit.nose, undefined, a.scale));
    }
    const hatH = clownHatModel(g, variant);
    if (hatH && actors?.attach) {
      this.atts.push(actors.attach(a, hatH, 'hat', fit.hat, undefined, a.scale * fit.size));
    }
    const bowH = clownBowTieModel(g, variant);
    if (bowH && actors?.attach) {
      this.atts.push(actors.attach(a, bowH, ...(a.sex === 'f' ? WORN.bowF : WORN.bow), undefined, a.scale));
    }
    const balH = balloonDogModel(g, variant);
    if (balH && actors?.attach) {
      const att = actors.attach(a, balH, ...WORN.dog);
      att.up = 0.95;
      this.balloon = att;
      this.atts.push(att);
    }

    // Tip hat resting neatly on the staging sidewalk curb
    const hatPos = groundPoint(g.ctx, ahead(s.stagePos, s.stageYaw, 0.65, 0.45), s.stagePos[1]);
    const tipH = tipHatModel(g);
    if (tipH) this.tipHat = thing(g, tipH, hatPos, quat.euler([0, 0, 0, 1], s.stageYaw, 0, 0), 1);

    // 3 juggling clubs (hidden while waiting on sidewalk, airborne during red-light show)
    for (let i = 0; i < 3; i++) {
      const ch = jugglingClubModel(g, i);
      const cl = thing(g, ch, s.stagePos, [0, 0, 0, 1], 1);
      cl.show(false);
      this.clubs.push(cl);
    }

    a.play({ clip: body.clip('idle_neutral_05'), loop: true, fade: 0.2 });
  }

  private signalInfo(): { isRed: boolean; left: number } {
    if (this.forcedShow) return { isRed: true, left: 22 };
    const sig: any = (this.g.ctx.nav as any)?.signals;
    if (!sig) return { isRed: false, left: 0 };
    const st = sig.group(this.spot.junctionId, this.spot.groupIdx);
    const left = sig.left(this.spot.junctionId, this.spot.groupIdx);
    return { isRed: st === S_RED, left: Number.isFinite(left) ? left : 0 };
  }

  private clearHands() {
    if (!this.body) return;
    const a: any = this.body.a;
    holdUp(a, false);
    a.ikL = null;
    a.ikR = null;
    for (const c of this.clubs) c.show(false);
  }

  private enterState(next: ClownState) {
    if (this.state === next || !this.body) return;
    this.state = next;
    this.stateT = 0;
    const b = this.body, a: any = b.a;

    if (next === 'waiting') {
      this.clearHands();
      this.balloon?.show?.(true);
      b.stop();
      void b.turnTo(this.stageYaw);
      a.expression = 'happy';
      a.play({ clip: b.clip('idle_neutral_05'), loop: true, fade: 0.3 });
    } else if (next === 'entering') {
      this.clearHands();
      this.balloon?.show?.(false);
      a.expression = 'happy';
      void b.goTo(this.spot.performPos, { straight: true, speed: 2.3, stop: 0.32, yaw: this.spot.performYaw });
    } else if (next === 'performing') {
      this.balloon?.show?.(false);
      b.stop();
      a.yaw = this.spot.performYaw;
      a.expression = 'happy';
      this.juggleT = 0;
      this.flourishT = 5.5;
      a.play({ clip: b.clip('idle_neutral_03'), loop: true, fade: 0.25 });
      for (const c of this.clubs) c.show(true);
    } else if (next === 'bowing') {
      this.clearHands();
      this.balloon?.show?.(true);
      b.stop();
      a.expression = 'happy';
      a.play({ clip: b.clip('gestic_presentation_left_01'), loop: false, fade: 0.2 });
    } else if (next === 'retreating') {
      this.clearHands();
      this.balloon?.show?.(true);
      void b.goTo(this.stagePos, { straight: true, speed: 2.75, stop: 0.35, yaw: this.stageYaw });
    }
  }

  private updateJuggling(dt: number) {
    if (!this.body) return;
    const a: any = this.body.a;
    const pos = a.pos;
    const yaw = a.yaw ?? this.spot.performYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw); // right hand: looking along +z it is at -x

    this.juggleT += dt;
    this.flourishT -= dt;

    // 3-club cascade: alternating parabolic throws between left and right hands,
    // with periodic high-arc flourish peaks (clubs always stay synced with hands)
    const rate = 1.45;
    const phaseBase = this.juggleT * rate;
    const highFlourish = this.flourishT < 0 && this.flourishT > -1.8;
    if (this.flourishT <= -1.8) this.flourishT = 5.4;

    const handY = pos[1] + 1.14;
    const handFwd = 0.28;
    const handSpan = 0.26;
    const arcPeak = highFlourish ? 1.18 : 0.90;

    // Natural rhythmic scooping IK hand motion synced to throw beat (within comfortable arm reach so torso stays upright)
    const lScoop = phaseBase * Math.PI;
    const rScoop = (phaseBase + 0.5) * Math.PI;
    a.ikL = [
      pos[0] + rx * (-handSpan + Math.cos(lScoop) * 0.05) + fx * (handFwd + 0.02),
      handY + Math.sin(lScoop) * 0.07,
      pos[2] + rz * (-handSpan + Math.cos(lScoop) * 0.05) + fz * (handFwd + 0.02),
    ];
    a.ikR = [
      pos[0] + rx * (handSpan - Math.cos(rScoop) * 0.05) + fx * (handFwd + 0.02),
      handY + Math.sin(rScoop) * 0.07,
      pos[2] + rz * (handSpan - Math.cos(rScoop) * 0.05) + fz * (handFwd + 0.02),
    ];

    for (let i = 0; i < 3; i++) {
      const beat = phaseBase + i * (2 / 3);
      const cycle = Math.floor(beat);
      const u = beat - cycle;
      const fromSide = cycle % 2 === 0 ? -1 : 1;
      const toSide = -fromSide;

      let side = fromSide * handSpan;
      let y = handY;
      let fwd = handFwd + 0.05;
      let pitch = 0.2;

      if (u < 0.74) {
        const f = u / 0.74;
        side = (fromSide + (toSide - fromSide) * f) * handSpan;
        y = handY + 4 * arcPeak * f * (1 - f);
        fwd = handFwd + 0.07 + Math.sin(f * Math.PI) * 0.05;
        pitch = f * Math.PI * 2 + i * 0.8;
      } else {
        const f = (u - 0.74) / 0.26;
        side = toSide * (handSpan + Math.sin(f * Math.PI) * 0.055);
        y = handY - Math.sin(f * Math.PI) * 0.09;
        fwd = handFwd + 0.03;
        pitch = 0.15;
      }

      const cx = pos[0] + rx * side + fx * fwd;
      const cz = pos[2] + rz * side + fz * fwd;
      this.clubs[i].show(true);
      this.clubs[i].set([cx, y, cz], quat.euler([0, 0, 0, 1], yaw, pitch, fromSide * 0.18));
    }
  }

  /** Once streamed hedges/props around the junction load, verify the curb walk is unobstructed; if a hedge blocks it, move to the clear opposite curb or gap. */
  private recheckStage() {
    if (this.stageChecked || !this.body) return;
    const ctx = this.g.ctx;
    const w: any = ctx.world;
    if (w?.settled ? !w.settled(this.stagePos, 14) : (w?.ready && !w.ready(this.stagePos, 12))) return;
    this.stageChecked = true;
    if (isSafeSidewalkSpot(ctx, this.stagePos, { minRoadMargin: 0.45 }) && isClearWalkPath(ctx, this.stagePos, this.spot.performPos)) return;
    const cands: { pos: P3; yaw: number }[] = [];
    if (this.spot.altStagePos) {
      const alt = this.spot.altStagePos;
      const ay = this.spot.altStageYaw ?? yawTo(alt, this.spot.performPos);
      cands.push({ pos: alt, yaw: ay });
      const asx = Math.cos(ay), asz = -Math.sin(ay);
      for (const lat of [1.8, -1.8, 3.2, -3.2]) {
        const p = groundPoint(ctx, [alt[0] + asx * lat, alt[1], alt[2] + asz * lat], alt[1]);
        cands.push({ pos: p, yaw: yawTo(p, this.spot.performPos) });
      }
    }
    // Also check lateral curb offsets on the original side for a gap in a park hedge
    const sx = Math.cos(this.stageYaw), sz = -Math.sin(this.stageYaw);
    for (const lat of [1.8, -1.8, 3.0, -3.0]) {
      const p = groundPoint(ctx, [this.stagePos[0] + sx * lat, this.stagePos[1], this.stagePos[2] + sz * lat], this.stagePos[1]);
      cands.push({ pos: p, yaw: yawTo(p, this.spot.performPos) });
    }
    for (const c of cands) {
      if (isSafeSidewalkSpot(ctx, c.pos, { minRoadMargin: 0.55 }) && isClearWalkPath(ctx, c.pos, this.spot.performPos)) {
        this.stagePos = c.pos;
        this.stageYaw = c.yaw;
        this.body.put(c.pos, c.yaw);
        const hatPos = groundPoint(ctx, ahead(c.pos, c.yaw, 0.65, 0.45), c.pos[1]);
        this.tipHat?.set(hatPos, quat.euler([0, 0, 0, 1], c.yaw, 0, 0));
        return;
      }
    }
  }

  update(dt: number) {
    if (!this.alive || !this.body) return;
    if (this.cooldown > 0) this.cooldown -= dt;
    this.stateT += dt;

    const { isRed, left } = this.signalInfo();
    const danger = !this.forcedShow && hasVehicleThreat(this.g.ctx, this.spot.performPos, { radius: 10.5, minSpeed: 1.1, hardRadius: 2.6 });

    // the balloon dog stands on the fist while he waits; right after a tip both arms go up
    holdUp(this.body.a, this.state === 'waiting' && !!this.balloon && this.cooldown < 1.5 && !(this.body.a as any).ragdoll);

    if (this.state === 'waiting') {
      this.recheckStage();
      const distPlayer = d2(this.body.pos, this.g.pos);
      if (distPlayer < 9) this.body.gaze(this.g.ctx.player?.ent ?? null);
      else this.body.gaze(null);

      if (isRed && left >= 7.5 && !danger) {
        this.enterState('entering');
      } else if (this.stateT > 6.5) {
        this.stateT = 0;
        this.body.a.play({ clip: this.body.clip(this.rng.bool(0.5) ? 'wave_01' : 'idle_look_around_01'), loop: false, fade: 0.25 });
      }
    } else if (this.state === 'entering') {
      if (!isRed || left < 5.0 || danger) {
        this.enterState('retreating');
      } else if (d2(this.body.pos, this.spot.performPos) < 0.65 || this.stateT > 4.5) {
        this.enterState('performing');
      }
    } else if (this.state === 'performing') {
      if (!isRed || left < 4.8 || danger) {
        this.enterState('retreating');
      } else if (left < 6.4 && !this.forcedShow) {
        this.enterState('bowing');
      } else {
        this.updateJuggling(dt);
      }
    } else if (this.state === 'bowing') {
      if (!isRed || left < 4.5 || danger || this.stateT > 1.7) {
        this.enterState('retreating');
      }
    } else if (this.state === 'retreating') {
      if (d2(this.body.pos, this.stagePos) < 0.7 || this.stateT > 5.0) {
        if (d2(this.body.pos, this.stagePos) > 1.6) {
          this.body.put(this.stagePos, this.stageYaw);
        }
        this.enterState('waiting');
      }
    }
  }

  offer(): EsquinaOffer | null {
    if (!this.alive || !this.body || this.cooldown > 0) return null;
    const inCar = !!this.g.ctx.player?.vehicle;
    const carSlow = !inCar || Math.abs(this.g.ctx.player!.vehicle!.speed ?? 0) < 1.4;
    if (!carSlow) return null;
    const radius = inCar ? 6.5 : 3.4;
    if (d3(this.g.pos, this.body.pos) > radius) return null;
    return {
      id: this.id,
      kind: 'clown',
      pos: [this.body.pos[0], this.body.pos[1] + 0.9, this.body.pos[2]],
      radius,
      label: PROMPTS.tipClown,
      action: () => this.tip(),
    };
  }

  private tip() {
    if (!this.alive || !this.body) return;
    const g = this.g;
    this.cooldown = 3.5;
    if (g.money < 2) {
      g.hud.toast(CLOWN_NO_CASH, { icon: 'star' });
      this.body.a.play({ clip: this.body.clip('wave_02'), loop: false, fade: 0.2 });
      return;
    }
    g.addMoney(-2, MONEY_REASONS.clownTip);
    g.addRep(g.barrioAt(this.body.pos), 1, 'esquina_clown');
    playPlayerGesture(g, 'give_item', 1.0);
    g.ctx.audio?.play?.('coins', { pos: this.body.pos, gain: 0.65 });
    const who = VOICES.clown[this.body.a.sex === 'f' ? 'f' : 'm'], own = mine(who, g.who === 'maca' ? CLOWN_THANKS.filter(t => !/jefe/.test(t.es)) : CLOWN_THANKS, t => t.es), line = own[Math.floor(this.rng.next() * own.length)];
    g.hud.speech('Payaso', line, 3.6);
    aloud(g, this.body.a, who, line);
    g.hud.toast(line, { kind: 'good', icon: 'star' });
    this.body.a.expression = 'happy';
    if (this.state !== 'performing') {
      this.body.a.play({ clip: this.body.clip('cheer_01'), loop: false, fade: 0.2 });
    }
    this.onTipped();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearHands();
    for (const a of this.atts) try { a.remove(); } catch { /* ignore */ }
    this.atts.length = 0;
    this.balloon = null;
    for (const c of this.clubs) c.remove();
    this.clubs.length = 0;
    this.tipHat?.remove();
    this.tipHat = null;
    if (this.body) {
      this.g.cast.drop(this.body);
      this.body = null;
    }
  }
}

// ============================================================================
// 2. CORNER FLOWER SELLER (Florista de esquina)
// ============================================================================
export class FlowerSellerAgent implements EsquinaAgent {
  readonly id: string;
  readonly kind = 'flower' as const;
  readonly anchorPos: P3;
  private body: Body | null = null;
  private atts: { remove(): void }[] = [];
  private props: { remove(): void }[] = [];
  private rng: Rng;
  private idleT = 0;
  private cooldown = 0;
  private disposed = false;

  constructor(
    private g: Game,
    readonly spot: FlowerSpot,
    private onBought: () => void,
    private givePlayerBouquet: () => void,
  ) {
    this.id = spot.id;
    this.anchorPos = spot.pos;
    this.rng = new Rng(spot.seed);
    this.spawn();
  }

  get alive(): boolean {
    return !this.disposed && !!this.body?.alive;
  }

  private spawn() {
    const g = this.g, s = this.spot;
    const body = spawnAdultBody(g, s.id, s.seed, FLOWER_AVATARS, s.pos, s.yaw, s.seed);
    if (!body) return;
    this.body = body;
    const a: any = body.a;
    a.name = 'Florista';
    a.expression = 'happy';

    // Held bouquet in left hand
    const bqH = handBouquetModel(g);
    const actors: any = g.ctx.actors;
    if (bqH && actors?.attach) {
      const att = actors.attach(a, bqH, ...WORN.bouquet);
      att.up = 0.95;
      this.atts.push(att);
    }

    // Tiered flower buckets + wooden crate + corner price card arranged neatly beside seller
    const cratePos = groundPoint(g.ctx, ahead(s.pos, s.yaw, 0.42, 0.78), s.pos[1]);
    const crateH = woodCrateModel(g);
    if (crateH) {
      this.props.push(thing(g, crateH, cratePos, quat.euler([0, 0, 0, 1], s.yaw + 0.15, 0, 0), 1));
    }

    const bucket0Pos: P3 = [cratePos[0], cratePos[1] + 0.32, cratePos[2]];
    const bucket1Pos = groundPoint(g.ctx, ahead(s.pos, s.yaw, 0.56, 0.34), s.pos[1]);
    const bucket2Pos = groundPoint(g.ctx, ahead(s.pos, s.yaw, 0.48, -0.68), s.pos[1]);
    const places: [P3, 0 | 1 | 2][] = [
      [bucket0Pos, 0],
      [bucket1Pos, 1],
      [bucket2Pos, 2],
    ];
    for (const [bp, v] of places) {
      const bh = flowerBucketModel(g, v);
      if (bh) this.props.push(thing(g, bh, bp, quat.euler([0, 0, 0, 1], s.yaw + v * 0.9, 0, 0), 1));
    }

    // Small price card right in front of the crate facing passersby
    const signPos = groundPoint(g.ctx, ahead(s.pos, s.yaw, 0.78, 0.56), s.pos[1]);
    this.props.push(placeFlowerSign(g, signPos, s.yaw));

    a.play({ clip: body.clip('idle_waiting_01'), loop: true, fade: 0.25 });
  }

  update(dt: number) {
    if (!this.alive || !this.body) return;
    if (this.cooldown > 0) this.cooldown -= dt;
    this.idleT += dt;
    const dist = d2(this.body.pos, this.g.pos);
    holdUp(this.body.a, !(this.body.a as any).ragdoll && this.atts.length > 0);
    if (dist < 8.5) {
      this.body.gaze(this.g.ctx.player?.ent ?? null);
      if (this.idleT > 7.5) {
        this.idleT = 0;
        this.body.a.play({ clip: this.body.clip(this.rng.bool(0.5) ? 'wave_01' : 'gestic_presentation_right_01'), loop: false, fade: 0.25 });
      }
    } else {
      this.body.gaze(null);
      if (this.idleT > 11) {
        this.idleT = 0;
        this.body.a.play({ clip: this.body.clip('idle_look_around_01'), loop: false, fade: 0.3 });
      }
    }
  }

  offer(): EsquinaOffer | null {
    if (!this.alive || !this.body || this.cooldown > 0 || this.g.ctx.player?.vehicle) return null;
    if (d3(this.g.pos, this.body.pos) > 3.1) return null;
    return {
      id: this.id,
      kind: 'flower',
      pos: [this.body.pos[0], this.body.pos[1] + 0.95, this.body.pos[2]],
      radius: 3.1,
      label: PROMPTS.buyFlowers,
      action: () => this.buy(),
    };
  }

  private buy() {
    if (!this.alive || !this.body) return;
    const g = this.g;
    this.cooldown = 3.0;
    if (g.money < 15) {
      g.hud.toast(FLOWER_NO_CASH, { kind: 'bad', icon: 'shop' });
      return;
    }
    g.addMoney(-15, MONEY_REASONS.flowers);
    (g.ctx.player as any)?.inventory?.add?.('flores', 1);
    g.addRep(g.barrioAt(this.body.pos), 2, 'esquina_flowers');
    playPlayerGesture(g, 'pay_counter', 1.25);
    g.ctx.audio?.play?.('coins', { pos: this.body.pos, gain: 0.6 });
    this.givePlayerBouquet();

    const who = VOICES.flower[this.body.a.sex === 'm' ? 'm' : 'f'], own = mine(who, g.who === 'maca' ? FLOWER_SOLD.filter(t => !/casero/.test(t.es)) : FLOWER_SOLD, t => t.es), line = own[Math.floor(this.rng.next() * own.length)];
    g.hud.speech('Florista', line, 3.8);
    aloud(g, this.body.a, who, line);
    g.hud.toast(line, { kind: 'good', icon: 'shop' });
    this.body.a.expression = 'happy';
    this.body.a.play({ clip: this.body.clip('gestic_talk_relaxed_01'), loop: false, fade: 0.25 });
    this.onBought();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const a of this.atts) try { a.remove(); } catch { /* ignore */ }
    this.atts.length = 0;
    for (const p of this.props) try { p.remove(); } catch { /* ignore */ }
    this.props.length = 0;
    if (this.body) {
      this.g.cast.drop(this.body);
      this.body = null;
    }
  }
}

// ============================================================================
// 3. ADULT PERSON ASKING FOR SPARE CHANGE (Persona adulta pidiendo sencillo)
// ============================================================================
export class ChangeAskerAgent implements EsquinaAgent {
  readonly id: string;
  readonly kind = 'change' as const;
  readonly anchorPos: P3;
  private body: Body | null = null;
  private atts: { remove(): void }[] = [];
  private props: { remove(): void }[] = [];
  private rng: Rng;
  private idleT = 0;
  private cooldown = 0;
  private disposed = false;

  constructor(
    private g: Game,
    readonly spot: ChangeSpot,
    private onGiven: () => void,
  ) {
    this.id = spot.id;
    this.anchorPos = spot.pos;
    this.rng = new Rng(spot.seed);
    this.spawn();
  }

  get alive(): boolean {
    return !this.disposed && !!this.body?.alive;
  }

  private spawn() {
    const g = this.g, s = this.spot;
    const body = spawnAdultBody(g, s.id, s.seed, CHANGE_AVATARS, s.pos, s.yaw, s.seed);
    if (!body) return;
    this.body = body;
    const a: any = body.a;
    a.name = a.sex === 'f' ? 'Vecina de esquina' : 'Vecino de esquina';

    if (s.seated) {
      const matH = cardboardMatModel(g);
      if (matH) this.props.push(thing(g, matH, s.pos, quat.euler([0, 0, 0, 1], s.yaw, 0, 0), 1));

      const cupPos = groundPoint(g.ctx, ahead(s.pos, s.yaw, 0.56, 0.24), s.pos[1]);
      const cupH = coinCupModel(g);
      if (cupH) this.props.push(thing(g, cupH, cupPos, quat.euler([0, 0, 0, 1], s.yaw, 0, 0), 1));

      const signPos = groundPoint(g.ctx, ahead(s.pos, s.yaw, 0.62, -0.26), s.pos[1]);
      this.props.push(placeChangeSign(g, signPos, s.yaw));

      a.play({ clip: 'sit_ground_cross', loop: true, fade: 0.1 });
    } else {
      const cupH = coinCupModel(g);
      const actors: any = g.ctx.actors;
      if (cupH && actors?.attach) {
        const att = actors.attach(a, cupH, 'grip_r', [0, 0.02, 0.03]);
        att.up = 0.9;
        this.atts.push(att);
      }
      a.play({ clip: body.clip('idle_waiting_02'), loop: true, fade: 0.2 });
    }
  }

  update(dt: number) {
    if (!this.alive || !this.body) return;
    if (this.cooldown > 0) this.cooldown -= dt;
    this.idleT += dt;
    const dist = d2(this.body.pos, this.g.pos);
    if (dist < 7.5) {
      this.body.gaze(this.g.ctx.player?.ent ?? null);
      if (!this.spot.seated && this.idleT > 9) {
        this.idleT = 0;
        this.body.a.play({ clip: this.body.clip('gestic_listen_accept_01'), loop: false, fade: 0.3 });
      }
    } else {
      this.body.gaze(null);
    }
  }

  offer(): EsquinaOffer | null {
    if (!this.alive || !this.body || this.cooldown > 0 || this.g.ctx.player?.vehicle) return null;
    if (d3(this.g.pos, this.body.pos) > 3.0) return null;
    return {
      id: this.id,
      kind: 'change',
      pos: [this.body.pos[0], this.body.pos[1] + (this.spot.seated ? 0.65 : 0.95), this.body.pos[2]],
      radius: 3.0,
      label: PROMPTS.giveChange,
      action: () => this.give(),
    };
  }

  private give() {
    if (!this.alive || !this.body) return;
    const g = this.g;
    this.cooldown = 3.5;
    if (g.money < 2) {
      g.hud.toast(CHANGE_NO_CASH);
      return;
    }
    g.addMoney(-2, MONEY_REASONS.change);
    g.addRep(g.barrioAt(this.body.pos), 2, 'esquina_change');
    playPlayerGesture(g, 'give_item', 1.1);
    g.ctx.audio?.play?.('coins', { pos: this.body.pos, gain: 0.55 });
    const who = VOICES.change[this.body.a.sex === 'f' ? 'f' : 'm'], own = mine(who, CHANGE_THANKS, t => t.es), line = own[Math.floor(this.rng.next() * own.length)];
    g.hud.speech(this.body.a.sex === 'f' ? 'Vecina' : 'Vecino', line, 3.8);
    aloud(g, this.body.a, who, line);
    g.hud.toast(line, { kind: 'good', icon: 'star' });
    this.body.a.expression = 'happy';
    if (!this.spot.seated) {
      this.body.a.play({ clip: this.body.clip('gestic_listen_accept_01'), loop: false, fade: 0.25 });
    }
    this.onGiven();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const a of this.atts) try { a.remove(); } catch { /* ignore */ }
    this.atts.length = 0;
    for (const p of this.props) try { p.remove(); } catch { /* ignore */ }
    this.props.length = 0;
    if (this.body) {
      this.g.cast.drop(this.body);
      this.body = null;
    }
  }
}

// ============================================================================
// 4. SLIM STRAY ADULT DOG CROSSING (Perro callejero flaquito cruzando)
// ============================================================================
type DogState = 'wait_curb' | 'crossing' | 'roam_curb' | 'petted' | 'follow_brief';

export class StrayDogAgent implements EsquinaAgent {
  readonly id: string;
  readonly kind = 'dog' as const;
  readonly anchorPos: P3;
  private animal: Actor | null = null;
  private state: DogState = 'wait_curb';
  private side: 0 | 1 = 0;
  private rng: Rng;
  private timer = 0;
  private lookTimer = 0;
  private lookLeft = true;
  private cooldown = 0;
  private followT = 0;
  private disposed = false;

  constructor(
    private g: Game,
    readonly spot: DogCrossSpot,
    private onPetted: () => void,
  ) {
    this.id = spot.id;
    this.anchorPos = spot.midPos;
    this.rng = new Rng(spot.seed);
    this.spawn();
  }

  get alive(): boolean {
    return !this.disposed && !!this.animal && !this.animal.removed && this.animal.alive !== false;
  }

  get currentState(): DogState {
    return this.state;
  }

  get actor(): Actor | null {
    return this.animal;
  }

  private spawn() {
    const actors: any = this.g.ctx.actors;
    if (!actors?.spawnAnimal) return;
    const spec = STRAY_DOG_MODELS[Math.abs(this.spot.seed) % STRAY_DOG_MODELS.length];
    const p = groundPoint(this.g.ctx, this.spot.curbA, this.spot.curbA[1]);
    const a: any = actors.spawnAnimal('dog', {
      pos: p,
      yaw: this.spot.crossYaw,
      seed: this.spot.seed,
      model: spec.model,
      coat: spec.coat,
      scale: spec.scale,
      name: 'Perro callejero',
    });
    if (!a) return;
    a.brain = 'game';
    a.mood = 'calm';
    // Make the adult stray visibly slim/lean across trunk joints without distorting head/paws
    if (a.build instanceof Float32Array) {
      for (let j = 0; j < Math.min(10, a.build.length / 2); j++) {
        a.build[j * 2] = 0.84;
        a.build[j * 2 + 1] = 0.80;
      }
    }
    this.animal = a;
    this.timer = 2.0 + this.rng.next() * 2.5;
    a.play({ clip: 'idle', loop: true, fade: 0.2 });
  }

  private targetCurb(): P3 {
    return this.side === 0 ? this.spot.curbB : this.spot.curbA;
  }

  private currentCurb(): P3 {
    return this.side === 0 ? this.spot.curbA : this.spot.curbB;
  }

  private isSafeToCross(): boolean {
    const ctx = this.g.ctx;
    if (hasVehicleThreat(ctx, this.spot.midPos, { radius: 15, minSpeed: 1.0, hardRadius: 3.2 })) {
      return false;
    }
    const sig: any = (ctx.nav as any)?.signals;
    if (sig && this.spot.signalJunction >= 0 && this.spot.pedGroup >= 0) {
      const ps = sig.ped(this.spot.signalJunction, this.spot.pedGroup);
      if (ps === W_WALK || ps === W_FLASH) return true;
      // Allow crossing on unmarked / quiet gap even when signal is stop if street is genuinely clear
      return !hasVehicleThreat(ctx, this.spot.midPos, { radius: 22, minSpeed: 0.6, hardRadius: 4.5 });
    }
    return true;
  }

  private moveToward(goal: P3, speed: number, dt: number): boolean {
    if (!this.animal) return true;
    const a: any = this.animal;
    const dist = d2(a.pos, goal);
    if (dist < 0.35) {
      a.gait.speed = 0;
      return true;
    }
    const desiredYaw = yawTo(a.pos, goal);
    const err = wrapAngle(desiredYaw - (a.yaw ?? 0));
    const yaw = wrapAngle((a.yaw ?? 0) + clamp(err * 8, -6, 6) * dt);
    const v = Math.min(speed, 0.55 + dist * 2.0) * clamp(1.25 - Math.abs(err), 0.2, 1);
    const nx = a.pos[0] + Math.sin(yaw) * v * dt;
    const nz = a.pos[2] + Math.cos(yaw) * v * dt;
    const fy = floorAt(this.g.ctx, nx, nz, a.pos[1] + 0.45);
    a.pos[0] = nx;
    a.pos[2] = nz;
    a.pos[1] = Math.abs(fy - a.pos[1]) > 0.02 ? damp(a.pos[1], fy, 14, dt) : fy;
    a.yaw = yaw;
    a.quat[0] = 0;
    a.quat[1] = Math.sin(yaw / 2);
    a.quat[2] = 0;
    a.quat[3] = Math.cos(yaw / 2);
    a.gait.speed = v;
    this.g.ctx.ents.moved(a);
    return false;
  }

  /** Trigger crossing immediately (used in tests/captures when clear). */
  startCrossing() {
    if (!this.alive || !this.animal) return;
    this.state = 'crossing';
    this.timer = 0;
    (this.animal as any).lookAt = null;
    (this.animal as any).stop?.(undefined, 0.15);
  }

  /** Keep stationary/roaming dogs from standing inside a clown's or passer-by's legs. */
  private avoidPeople(dt: number): boolean {
    if (!this.animal) return false;
    const a: any = this.animal;
    const actors: Iterable<any> | undefined = (this.g.ctx.actors as any)?.all;
    if (!actors) return false;
    let pushX = 0, pushZ = 0;
    for (const e of actors) {
      if (!e || e === a || e.removed || !e.pos) continue;
      if (e.kind !== 'ped' && e.kind !== 'player') continue;
      if (e.kind === 'player' && this.state === 'petted') continue;
      const minSep = e.kind === 'player' ? 1.15 : 1.2;
      const dx = a.pos[0] - e.pos[0];
      const dz = a.pos[2] - e.pos[2];
      const d = Math.hypot(dx, dz);
      if (d >= minSep) continue;
      if (d > 0.02) {
        const w = (minSep - d) / minSep;
        pushX += (dx / d) * w;
        pushZ += (dz / d) * w;
      } else {
        const ang = (this.spot.seed % 360) * (Math.PI / 180);
        pushX += Math.sin(ang);
        pushZ += Math.cos(ang);
      }
    }
    const len = Math.hypot(pushX, pushZ);
    if (len < 1e-4) return false;
    const step = Math.min(1.8 * dt, 0.35);
    const nx = a.pos[0] + (pushX / len) * step;
    const nz = a.pos[2] + (pushZ / len) * step;
    const fy = floorAt(this.g.ctx, nx, nz, a.pos[1] + 0.45);
    a.pos[0] = nx;
    a.pos[2] = nz;
    a.pos[1] = Math.abs(fy - a.pos[1]) > 0.02 ? damp(a.pos[1], fy, 14, dt) : fy;
    a.yaw = Math.atan2(pushX, pushZ);
    a.quat[0] = 0;
    a.quat[1] = Math.sin(a.yaw / 2);
    a.quat[2] = 0;
    a.quat[3] = Math.cos(a.yaw / 2);
    a.gait.speed = Math.min(1.4, len * 1.4);
    this.g.ctx.ents.moved(a);
    return true;
  }

  update(dt: number) {
    if (!this.alive || !this.animal) return;
    const a: any = this.animal;
    if (this.cooldown > 0) this.cooldown -= dt;
    this.timer -= dt;
    if (this.state !== 'crossing' && this.state !== 'petted' && this.avoidPeople(dt)) return;

    if (this.state === 'wait_curb') {
      a.gait.speed = 0;
      const target = this.targetCurb();
      const faceYaw = yawTo(a.pos, target);
      a.yaw = wrapAngle((a.yaw ?? faceYaw) + clamp(wrapAngle(faceYaw - (a.yaw ?? faceYaw)) * 5, -4, 4) * dt);
      a.quat[1] = Math.sin(a.yaw / 2);
      a.quat[3] = Math.cos(a.yaw / 2);

      // Look left and right along the road before stepping into the crosswalk
      this.lookTimer -= dt;
      if (this.lookTimer <= 0) {
        this.lookTimer = 1.1;
        this.lookLeft = !this.lookLeft;
      }
      const s = this.lookLeft ? 1 : -1;
      a.lookAt = [
        a.pos[0] + this.spot.roadDir[0] * 6 * s,
        a.pos[1] + 0.48,
        a.pos[2] + this.spot.roadDir[1] * 6 * s,
      ];

      if (this.timer <= 0 && this.isSafeToCross()) {
        this.startCrossing();
      }
    } else if (this.state === 'crossing') {
      const threat = hasVehicleThreat(this.g.ctx, a.pos, { radius: 10, minSpeed: 1.5, hardRadius: 3.0 });
      const speed = threat ? 3.5 : 2.35;
      const arrived = this.moveToward(this.targetCurb(), speed, dt);
      if (arrived || this.timer < -14) {
        this.side = this.side === 0 ? 1 : 0;
        this.state = 'roam_curb';
        this.timer = 5.5 + this.rng.next() * 5.0;
        a.gait.speed = 0;
        a.play({ clip: this.rng.bool(0.55) ? 'sniff' : 'sit_wag', loop: true, fade: 0.25 });
      }
    } else if (this.state === 'roam_curb') {
      a.gait.speed = 0;
      const distP = d2(a.pos, this.g.pos);
      a.lookAt = distP < 6 ? [this.g.pos[0], this.g.pos[1] + 1.1, this.g.pos[2]] : null;
      if (this.timer <= 0) {
        this.state = 'wait_curb';
        this.timer = 2.0 + this.rng.next() * 2.0;
        a.play({ clip: 'idle', loop: true, fade: 0.25 });
      }
    } else if (this.state === 'petted') {
      a.gait.speed = 0;
      a.lookAt = [this.g.pos[0], this.g.pos[1] + 1.0, this.g.pos[2]];
      if (this.timer <= 0) {
        this.state = 'follow_brief';
        this.followT = 7.0;
        a.stop?.(undefined, 0.2);
      }
    } else if (this.state === 'follow_brief') {
      this.followT -= dt;
      const distP = d2(a.pos, this.g.pos);
      const distHome = d2(a.pos, this.currentCurb());
      if (this.followT <= 0 || distP > 14 || distHome > 12 || this.g.ctx.player?.vehicle) {
        this.state = 'roam_curb';
        this.timer = 4.0;
        a.mood = 'calm';
        a.gait.speed = 0;
        a.play({ clip: 'sit', loop: true, fade: 0.25 });
      } else if (distP > 2.2) {
        this.moveToward(this.g.pos, 2.0, dt);
      } else {
        a.gait.speed = 0;
        a.play({ clip: 'sit_wag', loop: true, fade: 0.25 });
      }
    }
  }

  private findFood(): string | undefined {
    const inv: any = (this.g.ctx.player as any)?.inventory;
    return DOG_FOOD_ITEMS.find(k => inv?.has?.(k));
  }

  offer(): EsquinaOffer | null {
    if (!this.alive || !this.animal || this.cooldown > 0 || this.g.ctx.player?.vehicle) return null;
    if (this.state === 'crossing') return null; // Never stop the player mid-crosswalk
    if (d3(this.g.pos, this.animal.pos) > 2.9) return null;
    const hasFood = !!this.findFood();
    return {
      id: this.id,
      kind: 'dog',
      pos: [this.animal.pos[0], this.animal.pos[1] + 0.55, this.animal.pos[2]],
      radius: 2.9,
      label: hasFood ? PROMPTS.feedDog : PROMPTS.petDog,
      action: () => this.interact(),
    };
  }

  private interact() {
    if (!this.alive || !this.animal) return;
    const g = this.g;
    const a: any = this.animal;
    this.cooldown = 4.5;
    const food = this.findFood();
    if (food) (g.ctx.player as any)?.inventory?.take?.(food, 1);

    a.gait.speed = 0;
    a.yaw = yawTo(a.pos, g.pos);
    a.quat[1] = Math.sin(a.yaw / 2);
    a.quat[3] = Math.cos(a.yaw / 2);
    a.mood = 'happy';
    playPlayerGesture(g, 'pet_animal', 1.6);

    if (food) {
      a.play({ clip: 'eat', loop: false, fade: 0.2, next: 'sit_wag' });
      g.ctx.audio?.play?.('eat', { pos: a.pos, gain: 0.45 });
      const msg = DOG_FED[Math.floor(this.rng.next() * DOG_FED.length)];
      g.hud.toast(msg, { kind: 'good', icon: 'star' });
    } else {
      a.play({ clip: 'petted', loop: false, fade: 0.2, next: 'sit_wag' });
      g.ctx.audio?.play?.('dog_pant', { pos: a.pos, gain: 0.55 });
      const msg = DOG_PETTED[Math.floor(this.rng.next() * DOG_PETTED.length)];
      g.hud.toast(msg, { kind: 'good', icon: 'star' });
    }

    g.addRep(g.barrioAt(a.pos), 1, 'esquina_dog');
    this.state = 'petted';
    this.timer = 3.2;
    this.onPetted();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.animal) {
      this.g.ctx.actors?.remove(this.animal);
      this.animal = null;
    }
  }
}

// ============================================================================
// 5. SPARSE ADULT WOMEN WORKING AT NIGHT ALONG AVENIDA AREQUIPA
//    (Strictly clothed, tasteful, non-explicit, night-only, >=150m from schools)
// ============================================================================
export class NightArequipaAgent implements EsquinaAgent {
  readonly id: string;
  readonly kind = 'arequipa_night' as const;
  readonly anchorPos: P3;
  private body: Body | null = null;
  private atts: { remove(): void }[] = [];
  private rng: Rng;
  private phase: 'idle' | 'phone' | 'stroll' = 'idle';
  private phaseT = 4;
  private patrolToggle = false;
  private cooldown = 0;
  private disposed = false;

  constructor(
    private g: Game,
    readonly spot: NightArequipaSpot,
    private onGreeted: () => void,
  ) {
    this.id = spot.id;
    this.anchorPos = spot.pos;
    this.rng = new Rng(spot.seed);
    this.spawn();
  }

  get alive(): boolean {
    return !this.disposed && !!this.body?.alive;
  }

  private spawn() {
    const g = this.g, s = this.spot;
    const variant = Math.abs(s.seed) % NIGHT_AREQUIPA_AVATARS.length;
    const body = spawnAdultBody(g, s.id, variant, NIGHT_AREQUIPA_AVATARS, s.pos, s.yaw, s.seed);
    if (!body) return;
    this.body = body;
    const a: any = body.a;
    a.name = 'Transeúnte nocturna';

    const bagH = handbagModel(g, variant);
    const actors: any = g.ctx.actors;
    if (bagH && actors?.attach) {
      const att = actors.attach(a, bagH, 'grip_l', [0, 0.0, 0.01]);
      att.up = 0.85;
      this.atts.push(att);
    }

    this.phaseT = 4 + this.rng.next() * 5;
    a.play({ clip: 'f_idle_waiting_01', loop: true, fade: 0.25 });
  }

  update(dt: number) {
    if (!this.alive || !this.body) return;
    if (this.cooldown > 0) this.cooldown -= dt;
    this.phaseT -= dt;

    const b = this.body, a: any = b.a;
    const dist = d2(b.pos, this.g.pos);
    if (dist < 7) b.gaze(this.g.ctx.player?.ent ?? null);
    else b.gaze(null);

    if (this.phase === 'stroll') {
      if (!b.busy || this.phaseT <= 0) {
        this.phase = 'idle';
        this.phaseT = 6 + this.rng.next() * 6;
        void b.turnTo(this.spot.yaw);
        a.play({ clip: this.rng.bool(0.5) ? 'f_idle_waiting_01' : 'f_idle_waiting_02', loop: true, fade: 0.3 });
      }
      return;
    }

    if (this.phaseT <= 0) {
      const u = this.rng.next();
      if (u < 0.35 && d2(this.spot.patrolA, this.spot.patrolB) > 1.2) {
        this.phase = 'stroll';
        this.phaseT = 7;
        this.patrolToggle = !this.patrolToggle;
        const dst = this.patrolToggle ? this.spot.patrolA : this.spot.patrolB;
        void b.goTo(dst, { straight: true, speed: 0.95, stop: 0.25, yaw: this.spot.yaw });
      } else if (u < 0.68) {
        this.phase = 'phone';
        this.phaseT = 5 + this.rng.next() * 5;
        a.play({ clip: 'f_cell_phone_textmessage', upper: true, loop: true, fade: 0.3 });
      } else {
        this.phase = 'idle';
        this.phaseT = 5 + this.rng.next() * 5;
        a.play({ clip: 'f_idle_look_around_01', upper: true, loop: false, fade: 0.3 });
      }
    }
  }

  offer(): EsquinaOffer | null {
    if (!this.alive || !this.body || this.cooldown > 0 || this.g.ctx.player?.vehicle) return null;
    if (d3(this.g.pos, this.body.pos) > 3.0) return null;
    return {
      id: this.id,
      kind: 'arequipa_night',
      pos: [this.body.pos[0], this.body.pos[1] + 0.95, this.body.pos[2]],
      radius: 3.0,
      label: PROMPTS.greetNight,
      action: () => this.greet(),
    };
  }

  private greet() {
    if (!this.alive || !this.body) return;
    const g = this.g;
    this.cooldown = 5.0;
    const who = NIGHT_VOICES[Math.abs(this.spot.seed) % 2], own = mine(who, NIGHT_GREETINGS, t => t.es), line = own[Math.floor(this.rng.next() * own.length)];
    g.hud.speech('Av. Arequipa', line, 4.0);
    aloud(g, this.body.a, who, line);
    g.hud.toast(line, { icon: 'message' });
    this.body.a.play({ clip: 'f_gestic_talk_relaxed_01', upper: true, loop: false, fade: 0.25 });
    this.onGreeted();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const a of this.atts) try { a.remove(); } catch { /* ignore */ }
    this.atts.length = 0;
    if (this.body) {
      this.g.cast.drop(this.body);
      this.body = null;
    }
  }
}

export function hashSpot(id: string): number {
  let h = 17;
  for (let i = 0; i < id.length; i++) h = Math.imul(h, 31) + id.charCodeAt(i) | 0;
  return hash32(h >>> 0, 41);
}
