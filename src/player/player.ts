// The controllable lead: owns the state machine, the fixed-step body and the interpolated entity everybody else sees.
import { BODIES } from './own';
import type { Actor, CharBody, Ctx, Damage, Entity, PlayerService, V3Like, Vehicle } from '../core/types';
import { LAYER } from '../core/types';
import { clamp, damp, quat, sat, wrapAngle } from '../core/math';
import { Intent } from './intent';
import { Foot } from './foot';
import { Climb, Ladders, LadderState } from './climb';
import { CoverState } from './cover';
import { Swim } from './swim';
import { Ride } from './ride';
import { Aside } from './aside';
import { Glide } from './glide';
import { Vitals } from './vitals';
import { Inventory } from './inventory';
import { Wardrobe } from './wardrobe';
import { Leads, type Who } from './leads';
import { Seat, type SeatSpec } from './seat';
import { Interact } from './interact';
import { Bot } from './bot';
import { stubActor } from './stub';
import { rest, rotY } from './util';
import type { CameraRig } from './camera';

export type Mode = PlayerService['mode'];
export interface State {
  readonly name: string; readonly mode: Mode;
  begin?(arg?: any): void; end?(next: State): void;
  /** 60 Hz */ fixed(dt: number): void;
  /** once per rendered frame, after the interpolated pose is set */ frame?(dt: number): void;
}

export interface PlayOpts { fade?: number; speed?: number; loop?: boolean; upper?: boolean; mask?: 'upper' | 'arms' | 'armR' | 'armL' | 'head'; weight?: number; /** seconds the clip shall take */ dur?: number; from?: number; hold?: boolean; next?: string; root?: 'move' | 'offset' | 'none'; onEvent?(n: string, d?: any): void; onEnd?(): void }
/** frozen body: streaming in, teleporting, being posed by a cutscene */
class Hold implements State { readonly name = 'hold'; readonly mode: Mode = 'cutscene'; constructor(private P: Player) { } fixed() { const P = this.P; P.v[0] = P.v[1] = P.v[2] = 0; P.gait(0, 0, 0, 0); } }
class Puppet implements State {
  readonly name = 'puppet'; readonly mode: Mode = 'cutscene'; constructor(private P: Player) { }
  fixed() { const P = this.P, e = P.ent; for (let i = 0; i < 3; i++) P.p[i] = P.pp[i] = e.pos[i] as number; P.y0 = P.y1 = e.yaw ?? 0; P.char?.teleport(P.p); }
}

export class Player implements PlayerService {
  ent!: Actor; char: CharBody | null = null; who: Who = 'maca'; vehicle: Vehicle | null = null; stamina = 1; /** seconds with energy left from the last meal (game/live/sabor/food.ts) */ energy = 0; control = true; inside: string | null = null;
  /** interpolated pose of this frame */ pos: number[] = [0, 0, 0]; yaw = 0; vel: number[] = [0, 0, 0];
  // fixed-step body: feet position now / before, facing now / before, horizontal wish velocity
  p: number[] = [0, 0, 0]; pp: number[] = [0, 0, 0]; y1 = 0; y0 = 0; v: number[] = [0, 0, 0]; /** measured velocity of the last step, without the platform */ act: number[] = [0, 0, 0]; /** velocity of what we stand on */ plat: number[] = [0, 0, 0]; /** outside pushes, m/s, decays */ ext: number[] = [0, 0, 0];
  /** lean of the whole body about the feet (sliding, swimming): quaternion in the frame of the body, null = upright */ tilt: number[] | null = null;
  wish3: number[] = [0, 0, 0]; /** visual height offset that hides capsule steps */ lift = 0; private lift0 = 0;
  grounded = true; air = 0; crouching = false; crouchK = 0; sprinting = false; speed = 0; turn = 0;
  wet = 0; dirt = 0; breath = 1; waterY = -1e9; depth = 0; groundSurface = 1; tight = 0;
  state!: State; intent!: Intent; ready = false; private locks = new Map<string, number>(); private sampledFrame = -1; last: State | null = null; stateT = 0; private lastGood = [0, 0, 0]; private goodT = 0; private slowT = 0; private lostT = 0;
  foot!: Foot; climb!: Climb; ladderS!: LadderState; coverS!: CoverState; swim!: Swim; ride!: Ride; aside!: Aside; glide!: Glide; seat!: Seat; hold!: State; puppetS!: State;
  vitals!: Vitals; inventory!: Inventory; wardrobe!: Wardrobe; leads!: Leads; interact!: Interact; bot!: Bot; ladders = new Ladders(); cam!: CameraRig;

  constructor(public ctx: Ctx) {
    // the parts need ctx, so they are made here and not as field initialisers (those run before ctx is set)
    this.intent = new Intent(this); this.leads = new Leads(this); this.wardrobe = new Wardrobe(this); this.inventory = new Inventory(this); this.foot = new Foot(this); this.climb = new Climb(this); this.ladderS = new LadderState(this); this.coverS = new CoverState(this); this.swim = new Swim(this); this.ride = new Ride(this); this.aside = new Aside(this); this.glide = new Glide(this); this.seat = new Seat(this); this.hold = new Hold(this); this.puppetS = new Puppet(this); this.vitals = new Vitals(this); this.interact = new Interact(this); this.bot = new Bot(this);
    this.state = this.hold; this.ent = stubActor(ctx, { pos: [0, -500, 0], sex: 'f' }); this.adopt(this.ent);
  }

  // ---- service shortcuts
  get mode(): Mode { return this.vitals.dead ? 'dead' : this.state.mode; }
  get weapon(): any { const w = this.ctx.combat && (this.ctx.combat as any).hud?.weapon; return w === undefined ? null : typeof w === 'string' ? w === 'fists' ? null : { id: w, ...(this.ctx.combat!.weapons?.[w] ?? {}) } : w; }
  get aiming() { return this.intent.aim > .05 && (this.ctx.combat as any)?.hud?.aimStyle !== 'melee'; } /** squared up to somebody with fists or a club */ get duel(): Entity | null { const H = (this.ctx.combat as any)?.hud; return H?.lock && !H.lock.removed ? H.lock : null; }
  get aimPoint() { return this.cam.aimPoint; }
  get cover() { return this.coverS.info; }
  get glider() { return this.glide.data; }
  get outfits() { return this.wardrobe.list(); } get outfit() { return this.wardrobe.current; }
  get look() { return this.wardrobe.signature(); }
  get hp() { return this.ent.hp; } get armor() { return this.ent.armor; }
  get locked() { return !this.control || this.locks.size > 0 || !!this.ctx.ui?.paused; }
  lock(why = 'x') { this.locks.set(why, (this.locks.get(why) ?? 0) + 1); }
  unlock(why = 'x') { const n = (this.locks.get(why) ?? 0) - 1; if (n > 0) this.locks.set(why, n); else this.locks.delete(why); }
  setOutfit(id: string, o?: { quiet?: boolean }) { return this.wardrobe.wear(id, o); } wear(id: string, o?: { quiet?: boolean }) { return this.wardrobe.wear(id, o); }
  give(item: string, n = 1) { this.inventory.add(item, n); }
  heal(n: number) { this.vitals.heal(n); }
  damage(d: Damage) { this.vitals.damage(d); }
  kill(cause = 'script') { this.vitals.die(cause); } arrest() { this.vitals.bust(); }
  respawn(at?: V3Like) { void this.vitals.respawn(at); }
  enterVehicle(v: Vehicle, seat = 0) { return this.ride.enter(v, seat); }
  exitVehicle() { return this.ride.leave(); }
  switchTo(who: Who, o?: { fast?: boolean }) { return this.leads.switchTo(who, o); }
  sit(o: SeatSpec) { return this.seat.sit(o); } stand() { return this.seat.stand(); }
  knock(impulse?: V3Like, bone?: string, seconds?: number) { this.vitals.knock(impulse, bone, seconds); }
  stagger(dir: V3Like, k = 1) { this.foot.stagger(dir, k); }
  /** a blow or a dodge pulls the body: velocity (m/s) and heading, called every frame while it lasts */
  lunge(push: V3Like, face: number | null = null) { this.foot.lunge(push, face); }
  /** in custody: hands up or being led away */ get arrested() { return this.vitals.busted; } /** slow-motion skill is running */ get focus() { return this.ride.focusing; } get carrying() { return this.inventory.carrying; } get camera() { return this.cam; }
  launchGlider(o?: any) { return this.glide.prepare(o); } /** paraglider: set down at once */ land() { if (this.state === this.glide) this.glide.land(); } addLaunch(o: { pos: V3Like; yaw: number; r?: number }) { return this.glide.addLaunch(o); }
  /** a cutscene (or any script) moves the body itself: we stop writing the entity until it is released */
  puppet(on: boolean) { if (on) this.go(this.puppetS); else if (this.state === this.puppetS) { this.warp(this.ent.pos, this.ent.yaw); this.go(this.foot); } }
  /** one-shot key press, true once */ tap(a: any) { return this.intent.take(a); }
  /** scripted walk with the normal movement */
  goTo(p: V3Like, o: { yaw?: number; speed?: number; stop?: number; timeout?: number } = {}) { return this.intent.drive(p, o); }

  // ---- body
  /** entity fields every system relies on */
  adopt(a: Actor) {
    const e: any = a; e.kind = 'player'; e.faction = 'player'; e.brain = 'player'; e.name = this.leads.spec(this.who).name; e.lead = this.who; e.radius = .3; e.hp ??= 100; e.damage = (d: Damage) => this.vitals.damage(d); e.quat ??= [0, 0, 0, 1]; e.vel ??= [0, 0, 0]; this.ent = a;
  }
  async makeBody(who: Who, pos: V3Like, yaw: number): Promise<Actor> {
    const A = this.ctx.actors, L = this.leads.spec(who); let a: Actor;
    if (A) { await A.ready; const R = this.wardrobe.request(who); a = A.spawnHuman({ sex: L.sex, role: 'lead', age: 'adult', seed: L.seed, ...R, pos, yaw }); this.wardrobe.paint(a, who, R.outfit); if (R.seed !== undefined) (a as any).years = BODIES[R.model!]?.years; } else a = stubActor(this.ctx, { pos, yaw, sex: L.sex });
    return a;
  }
  /** swap the visible body (wardrobe, other lead) without touching the motion state */
  async rebody(valid: () => boolean = () => true) {
    const old: any = this.ent, who = this.who, a: any = await this.makeBody(who, this.pos, this.yaw);
    // On a slow line the model arrives after the body: the old one stays until the new one can be drawn, so nobody walks around invisible.
    if (old.inst >= 0 && a.inst < 0 && a.setVisible) { a.setVisible(false); for (let i = 0; i < 100 && a.inst < 0 && !a.removed && this.ent === old && valid(); i++) await new Promise(r => setTimeout(r, 50)); a.setVisible(old.visible !== false); }
    if (this.ent !== old || this.who !== who || !valid()) { this.removeBody(a); return; }
    a.hp = old.hp; a.armor = old.armor; (a as any).seat = old.seat; const S = this.vehicle?.seats, i = S?.indexOf(old as any) ?? -1; if (i >= 0) (S as any)[i] = a; this.adopt(a); if (this.char) { this.ctx.ents.bind(this.char.body, a); a.body = this.char.body; } this.removeBody(old); this.sync(0); }
  removeBody(a: Actor) { if ((a as any).stub) this.ctx.ents.remove(a); else this.ctx.actors?.remove(a); }

  async init() {
    const c = this.ctx, sp: number[] | undefined = c.spawn; await this.leads.init(); await this.ctx.physics?.ready;
    const at = sp ? [sp[0], 0, sp[2]] : [-18, 0, 32]; at[1] = this.floorAt(at[0], sp && sp[1] ? sp[1] : 1e4, at[2]); const yaw = +(c.params.get('yaw') ?? 20) * Math.PI / 180;
    this.p = at.slice(); this.pp = at.slice(); this.pos = at.slice(); this.y0 = this.y1 = this.yaw = yaw;
    const stub = this.ent, body = await this.makeBody(this.who, at, yaw); if (body !== stub) { this.adopt(body); this.ctx.ents.remove(stub); }
    this.makeChar(); this.glide.init(); this.ready = true; this.go(this.hold); this.cam.yaw = yaw; this.cam.snap(); void this.settle(at);
  }
  makeChar() { const ph = this.ctx.physics; if (!ph?.character) return; this.char?.remove(); this.char = ph.character({ radius: .28, height: 1.72, pos: this.p, mass: this.who === 'maca' ? 62 : 74, entity: this.ent }); this.ent.body = this.char.body; }
  /** wait for the ground under us, then hand over control */
  private async settle(at: number[]) {
    const move = this.startMove();
    try {
      await this.waitForGround(at, 24, move);
      if (this.move !== move || this.state !== this.hold) return;
      const y = this.floorAt(at[0], at[1] + 2, at[2]);
      this.applyWarp([at[0], y, at[2]], this.y1);
    } catch (err) { console.warn('[player] spawn', err); }
    finally { this.finishMove(move); }
  }
  private move: AbortController | null = null;
  get moving() { return !!this.move; }
  private startMove() {
    this.move?.abort();
    return this.move = new AbortController();
  }
  private finishMove(move: AbortController, puppet = false) {
    move.abort();
    if (this.move !== move) return;
    this.move = null;
    if (this.state === this.hold) this.go(puppet ? this.puppetS : this.foot);
  }
  private async waitForGround(p: number[], radius: number, move: AbortController) {
    const w = this.ctx.world;
    if (!w?.whenReady) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        // Load the footprint before asking interiors which level contains the
        // destination. Terrain by itself cannot identify an upper storey.
        Promise.all([
          w.whenReady(p, radius, 2500, move.signal),
          this.ctx.buildings?.whenReady?.(p, 1, move.signal),
        ]),
        new Promise<void>(resolve => { timer = setTimeout(resolve, 20000); }),
      ]);
    } finally { clearTimeout(timer); }
  }

  /** highest thing one can stand on at or below y (physics first, then the services) */
  floorAt(x: number, y: number, z: number, range = 400): number {
    const c = this.ctx, w = c.world; const top = y > 5000 ? (w?.groundY?.(x, z) ?? 60) + 2 : y + .5; const h = c.physics?.raycast?.([x, top, z], [0, -1, 0], range, LAYER.world); if (h) return h.point[1];
    const f = w?.floorY?.(x, top, z); if (f !== undefined && isFinite(f)) return f; const g = w?.groundY?.(x, z); return g !== undefined && isFinite(g) ? g : 0;
  }
  /** can a person stand here (feet at x, y, z)? */
  fits(x: number, y: number, z: number, h = 1.72, r = .27): boolean { const ph = this.ctx.physics; if (!ph) return true; for (const q of [r + .03, h * .5, h - r]) for (const b of ph.overlap([x, y + q, z], r, LAYER.world | LAYER.vehicle | LAYER.glass)) if (b !== this.char?.body) return false; return true; }
  /** nearest place to stand around p within about a metre; on stairs a little above the tread (4th number). null = none */
  spotNear(p: ArrayLike<number>, h = 1.72): number[] | null { for (const r of [0, .1, .2, .32, .46, .62, .8, 1]) for (let k = 0, n = r ? 10 : 1; k < n; k++) { const a = this.y1 + k * 2.399, x = p[0] + Math.sin(a) * r, z = p[2] + Math.cos(a) * r, y = r ? this.floorAt(x, p[1] + .3, z, 1.2) : p[1]; if (Math.abs(y - p[1]) < .5) for (const up of [.01, .12, .23, .34]) if (this.fits(x, y + up, z, h)) return [x, y + up, z, up]; } return null; }
  /** Was there no room here yet when somebody was saved at p? Their feet are then below its floor. Read from the plan, so it does not matter whether the room is loaded;
   *  once it is, a tread that carries the feet counts: the steps inside an entrance go down to the street. */
  under(p: ArrayLike<number>): boolean {
    const c = this.ctx, I = c.interiors, at = I?.at?.([p[0], p[1] + .1, p[2]]) ?? I?.at?.([p[0], p[1] + 1, p[2]]), plan = at && (c.buildings as any)?.planNow?.(at.bldg);
    if (!plan || plan.origin[1] + plan.levels[at!.level].y - p[1] <= .3) return false;
    return !((I!.at([p[0], p[1] + 1, p[2]])?.room ?? -1) >= 0 && Math.abs(this.floorAt(p[0], p[1] + 1.2, p[2], 2.2) - p[1]) <= .3);
  }
  /** Where somebody who was saved at p stands today, whatever has been built, lowered or taken away since: on the nearest floor below, however deep that is;
   *  without room there, or shut in between the walls of a building where no room is, on the pavement beside it. Never in the air, never in a wall. */
  landing(p: ArrayLike<number>): number[] {
    const c = this.ctx, w = c.world, I = c.interiors, ground = (x: number, z: number) => w?.groundY?.(x, z) ?? NaN;
    // A building is hollow where its rooms are not loaded, and many have none at all.
    const shut = (q: number[]) => { const at = [q[0], q[1] + 1, q[2]]; return !!c.buildings?.within?.(at) && !((I?.at?.(at)?.room ?? -1) >= 0); };
    const y = this.floorAt(p[0], p[1] + 1.2, p[2]), g = ground(p[0], p[2]);
    // Without any floor the services answer 0; far below, only what is not under the terrain counts.
    if (!this.under(p) && (Math.abs(y - p[1]) < 60 || y > g - 3)) {
      const at = [p[0], y, p[2]], s = shut(at) ? null : this.spotNear(at) ?? this.spotNear(at, 1.1);
      if (s) return [s[0], s[1], s[2]];
    }
    // The nearest footpath leads somewhere; a yard behind the house may not.
    const ped = (c.nav as any)?.ped, way = ped?.ready === false ? null : ped?.nearest?.(p[0], p[2], 90, undefined, Number.isFinite(g) ? g : undefined);
    if (way && Number.isFinite(way.y)) {
      const at = [way.x, this.floorAt(way.x, way.y + 1, way.z, 3), way.z], s = Math.abs(at[1] - way.y) < 1 && !shut(at) ? this.spotNear(at) : null;
      if (s) return [s[0], s[1], s[2]];
    }
    for (let r = 1.5; r < 60; r += 1.5) for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8 + r, x = p[0] + Math.sin(a) * r, z = p[2] + Math.cos(a) * r, h = ground(x, z);
      if (!Number.isFinite(h)) continue;
      const f = this.floorAt(x, h + 1.5, z, 4);
      if (Math.abs(f - h) < .9 && !I?.at?.([x, f + 1, z]) && !shut([x, f, z]) && this.fits(x, f + .02, z)) return [x, f + .02, z];
    }
    return [p[0], Number.isFinite(g) ? g : y, p[2]];
  }
  /** immediate relocation without waiting */
  warp(p: V3Like, yaw?: number) {
    if (this.move) this.finishMove(this.move);
    this.applyWarp(p, yaw);
  }
  private applyWarp(p: V3Like, yaw?: number) {
    for (let i = 0; i < 3; i++) this.p[i] = this.pp[i] = this.pos[i] = this.lastGood[i] = p[i]; if (yaw !== undefined) { this.y0 = this.y1 = this.yaw = yaw; } this.v[0] = this.v[1] = this.v[2] = 0; this.ext[0] = this.ext[1] = this.ext[2] = 0; this.lift = this.lift0 = 0; this.eoT = 99; this.char?.teleport(this.p); this.foot.reset(); this.sync(0); this.lostT = 0;
  }
  /** the drawn body starts `o` (world offset) away from the capsule and eases into it together with a pose blend of the same length */
  easeFrom(o: ArrayLike<number>, fade: number) { for (let i = 0; i < 3; i++) this.eo[i] = o[i]; this.eoT = 0; this.eoF = fade; } private eo = [0, 0, 0]; private eoT = 99; private eoF = .2;
  /** a limp body or one that is getting up stands at once (it is being moved somewhere else) */
  upright() { const e: any = this.ent; if (e.stub || !e.ragdoll && !e.gettingUp || e.alive === false) return; e.stun = 0; e.revive?.(); if (e.gettingUp) { e.clear?.(); e.anchor = null; e.gettingUp = false; } }
  async teleport(p: V3Like, yaw?: number, o: { air?: boolean; valid?: () => boolean; ready?: boolean; /** a place from a saved game: the city may have changed since */ saved?: boolean } = {}) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[2]) || o.valid?.() === false) return;
    const w = this.ctx.world, q = [p[0], p[1], p[2]], far = Math.hypot(p[0] - this.p[0], p[2] - this.p[2]);
    if (!Number.isFinite(q[1])) q[1] = (w?.groundY?.(q[0], q[2]) ?? 0) + .05;
    this.ride.cancel();
    if (this.vehicle) this.ride.drop();
    const puppet = this.state === this.puppetS, move = this.startMove();
    const current = () => this.move === move && this.state === this.hold && o.valid?.() !== false;
    try {
      this.upright();
      this.go(this.hold);
      this.applyWarp(q, yaw);
      if (yaw !== undefined) { this.cam.yaw = yaw; this.cam.pitch = -.08; }
      this.cam.snap();
      if (!o.ready) {
        const here = far < 60 && !!this.ctx.physics?.raycast([q[0], q[1] + 1, q[2]], [0, -1, 0], 4, LAYER.world);
        if (!here) await this.waitForGround(q, 30, move);
        if (!current()) return;
        const I = this.ctx.interiors, at = I?.at?.(q);
        if (at) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([I!.ensure(at.bldg, [at.level]), new Promise<void>(resolve => { timer = setTimeout(resolve, o.saved ? 15000 : 6000); })]);
          } finally { clearTimeout(timer); }
          if (!current()) return;
          I!.prepareLanding?.(q);
        }
      }
      if (!current()) return;
      let landed = false;
      if (o.saved) {
        const s = this.landing(q);
        // Farther away than what has been loaded: wait for the walls there, then look once more.
        if (Math.hypot(s[0] - q[0], s[2] - q[2]) > 24) { await this.waitForGround(s, 20, move); if (!current()) return; }
        const t = this.landing(s); q[0] = t[0]; q[1] = t[1]; q[2] = t[2];
        landed = true;
      }
      const I2: any = this.ctx.interiors;
      if (I2?.inShaft?.([q[0], q[1] + 1, q[2]])) {
        const spot = I2.escapeShaft?.([q[0], q[1] + 1, q[2]]);
        if (spot) { q[0] = spot[0]; q[1] = spot[1]; q[2] = spot[2]; landed = false; }
        else {
          const s = await (this.ctx.game as any)?.travel?.outside?.(q[0], q[2], current, 8);
          if (!current()) return;
          if (s) { q[0] = s.p[0]; q[1] = s.p[1]; q[2] = s.p[2]; if (yaw === undefined) yaw = s.yaw; landed = true; }
        }
      }
      if (!landed) {
        const y = o.air ? q[1] : this.floorAt(q[0], q[1] + 1.2, q[2]);
        if (Math.abs(y - q[1]) < 60) q[1] = y;
      }
      this.applyWarp(q, yaw);
      this.cam.snap();
    } finally { this.finishMove(move, puppet); }
  }

  /** Move out of an unmeshed building shaft into the nearest drawn room, or outside to the pavement. */
  async escapeShaft(valid: () => boolean = () => true): Promise<boolean> {
    const I: any = this.ctx.interiors;
    if (!I?.inShaft || !valid()) return false;
    const head = () => [this.p[0], this.p[1] + 1, this.p[2]];
    if (!I.inShaft(head())) return false;
    let room = I.escapeShaft?.(head());
    if (!room) {
      const at = I.at?.(head());
      if (at?.bldg && I.ensure) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([I.ensure(at.bldg, [at.level]), new Promise<void>(r => { timer = setTimeout(r, 1500); })]);
        } finally { clearTimeout(timer); }
        if (!valid() || !I.inShaft(head())) return false;
        room = I.escapeShaft?.(head());
      }
    }
    if (room && valid()) {
      const y = this.floorAt(room[0], room[1] + 1.2, room[2]);
      if (Math.abs(y - room[1]) < 6) room[1] = y;
      this.warp(room, this.y1);
      this.cam.snap();
      return true;
    }
    const s = await (this.ctx.game as any)?.travel?.outside?.(this.p[0], this.p[2], valid, 10);
    if (s && valid()) {
      this.vitals.invul = Math.max(this.vitals.invul, 3);
      await this.teleport(s.p, s.yaw, { ready: true, air: true, valid });
      return true;
    }
    return false;
  }

  // ---- state machine
  go(s: State, arg?: any) { const old = this.state; if (old === s && arg === undefined) return; old?.end?.(s); this.last = old; this.state = s; this.stateT = 0; s.begin?.(arg); }
  /** animation input of the body, body-relative velocities in m/s */
  gait(speed: number, strafe: number, turn: number, crouch: number, style?: string) { const g = this.ent.gait; g.speed = speed; g.strafe = strafe; g.turn = turn; g.crouch = crouch; g.style = style; }
  play(clips: string | string[], o: PlayOpts = {}): boolean {
    const c = this.clip(clips); if (!c) return false; const d = this.clipDur(c), speed = o.dur && d ? (d - (o.from ?? 0)) / o.dur : o.speed ?? 1; if (!o.upper) this.baseN = null;
    (this.ent as any).play({ clip: c, fade: o.fade ?? .15, speed, loop: o.loop ?? false, upper: o.upper ?? false, mask: o.mask, weight: o.weight, from: o.from, hold: o.hold, next: o.next, root: o.root ?? 'none', onEvent: o.onEvent, onEnd: o.onEnd }); return true;
  }
  private baseN: string | null = null;
  /** full-body loop (falling, swimming, hanging …) that runs as long as a state asks for it every step; one-shot clips finish first unless forced. null lets go */
  base(names: string | string[] | null, o: { fade?: number; speed?: number; from?: number; force?: boolean } = {}) {
    const e: any = this.ent, a = e.act; if (names === null) { const b = this.baseN; this.baseN = null; if (b && a && a.name === b) e.stop(b, o.fade ?? .2); else if (b && e.stub) e.playing = null; return; }
    const c = this.clip(names); if (!c) return; if (this.baseN === c && (e.stub || a?.name === c)) { if (a && o.speed !== undefined) a.speed = o.speed; return; } if (a && !a.loop && !o.force && a.name !== c) return; this.baseN = c; e.play({ clip: c, loop: true, root: 'none', fade: o.fade ?? .2, speed: o.speed ?? 1, from: o.from });
  }
  /** pins the running full-body clip to a time (seconds) that follows the motion we compute ourselves */
  pin(name: string, t: number, rate: number) { const a = (this.ent as any).act; if (a && a.name === name) { a.speed = rate; a.t = Math.max(0, t - this.ctx.time.dt * rate); } }
  /** end a full-body clip that is still running */
  unplay(fade = .2) { const e: any = this.ent; this.baseN = null; if (e.act) e.stop(e.act.name, fade); }
  private trk = new Float32Array(4);
  /** root track of a clip at t seconds: x, y, z, yaw; null without the library */
  rootAt(name: string, t: number): Float32Array | null { const A: any = this.ctx.actors, c = A?.resolve?.(name, this.ent.sex); if (!c || !A.lib?.rootAt) return null; A.lib.rootAt(c, t, this.trk); return this.trk; }
  private spans = new Map<string, { a: number; b: number; end: number[] }>();
  /** the part of a travelling clip in which it really moves (seconds) and where its root ends up (metres of this body, yaw) */
  span(name: string): { a: number; b: number; end: number[] } | null {
    const A: any = this.ctx.actors, c = A?.resolve?.(name, this.ent.sex), k = c?.name ?? name; let s = this.spans.get(k); if (s) return s; const D = this.clipDur(name); if (!D || !this.rootAt(name, 0)) return null; const N = Math.max(8, Math.round(D * 30)), e = [...this.rootAt(name, D)!], st = [...this.rootAt(name, 0)!]; let a = -1, b = -1; const off = (q: ArrayLike<number>, r: number[]) => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]) + Math.abs(q[3] - r[3]) * .3;
    for (let i = 0; i <= N; i++) { const t = i / N * D; if (a < 0 && off(this.rootAt(name, t)!, st) > .03) a = t; const u = D - t; if (b < 0 && off(this.rootAt(name, u)!, e) > .03) b = u; } if (Math.hypot(e[0] - st[0], e[1] - st[1], e[2] - st[2]) + Math.abs(e[3]) < .05) return null; s = { a: Math.max(0, a - .2), b: Math.min(D, b + .12), end: e }; this.spans.set(k, s); return s;
  }
  /** size of this body compared with the one the clips were made on */
  get bodyScale(): number { const e: any = this.ent; return (e.scale ?? 1) * ((e.cls?.leg ?? .79572) / .79572); }
  /** first clip of the list that exists; '$' is replaced by the performer letter (m/f) */
  clip(names: string | string[]): string | null { const A: any = this.ctx.actors, l = typeof names === 'string' ? [names] : names; if (!A || !A.clips?.size) return (this.ent as any).stub ? l[0] : null; const s = this.ent.sex; for (const n of l) { const a = n.includes('$') ? n.replace('$', s) : n; if (A.has ? A.has(a, s) : A.clips.has(a)) return a; } return null; }
  clipDur(name: string): number { const A: any = this.ctx.actors; return A?.duration?.(name, this.ent.sex) || A?.clips?.get(name)?.dur || 0; }

  sample() { const f = this.ctx.time.frame; if (f === this.sampledFrame) return; this.sampledFrame = f; this.cam.look(); this.intent.sample(); }
  fixedUpdate(dt: number) {
    if (!this.ready) return; this.sample(); for (let i = 0; i < 3; i++) this.pp[i] = this.p[i]; this.y0 = this.y1; this.lift0 = this.lift; this.stateT += dt;
    this.surroundings(dt); this.state.fixed(dt); this.vitals.fixed(dt); this.intent.fixed(dt);
    this.turn = wrapAngle(this.y1 - this.y0) / dt; if (this.state !== this.foot || !this.grounded) { this.lift *= Math.exp(-dt * 13); if (Math.abs(this.lift) < .0005) this.lift = 0; } for (let i = 0; i < 3; i++) this.ext[i] *= Math.exp(-dt * 4);
    this.rescue(dt); this.aside.fixed(dt);
  }
  update(dt: number) {
    if (!this.ready) return; if (this.energy > 0) this.energy = Math.max(0, this.energy - dt); this.sample(); this.sync(this.ctx.time.alpha); this.state.frame?.(dt); this.vitals.frame(dt); this.interact.frame(dt); this.leads.frame(dt); this.wardrobe.frame(dt); this.bot.frame(dt); /* on a pad the same button switches the lights of a car */ if (this.tap('heal') && !(this.vehicle && this.ctx.input.lastDevice === 'pad')) this.inventory.quick(); this.inventory.frame(dt); this.where(dt); this.intent.frame(dt);
    this.ctx.gfx?.setPlayer?.(this.pos, this.vehicle ? 2.2 : .85);
  }
  /** interpolated entity pose for this frame */
  sync(a: number) {
    if (this.state === this.puppetS) { for (let i = 0; i < 3; i++) this.pos[i] = this.ent.pos[i]; this.yaw = this.ent.yaw ?? 0; return; }
    const e = this.ent, P = e.pos as number[], limp = this.state === this.vitals?.down && this.vitals.down.limp; if (limp) this.y0 = this.y1 = e.yaw ?? this.y1; for (let i = 0; i < 3; i++) this.pos[i] = this.pp[i] + (this.p[i] - this.pp[i]) * a; this.pos[1] += this.lift0 + (this.lift - this.lift0) * a; if (this.eoT < this.eoF * 3) { const k = rest(this.eoT, this.eoF); this.eoT += this.ctx.time.dt; for (let i = 0; i < 3; i++) this.pos[i] += this.eo[i] * k; } this.yaw = this.y0 + wrapAngle(this.y1 - this.y0) * a;
    P[0] = this.pos[0]; P[1] = this.pos[1]; P[2] = this.pos[2]; if (!limp) e.yaw = this.yaw; rotY(e.quat, this.yaw); if (this.tilt) quat.mul(e.quat as any, e.quat as any, this.tilt as any); const V = e.vel as number[]; for (let i = 0; i < 3; i++) V[i] = this.vel[i] = this.act[i] + this.plat[i]; this.speed = Math.hypot(this.act[0], this.act[2]); this.ctx.ents.moved(e);
  }

  // ---- surroundings shared by all states
  private envT = 0; private sheltered = false;
  private surroundings(dt: number) {
    const c = this.ctx, p = this.p, w = c.world as any, E = c.env as any; let wy = w?.waterY ? w.waterY(p[0], p[2]) : E?.waterY?.(p[0], p[2]); if (!isFinite(wy)) wy = -1e9; this.waterY = wy; this.depth = wy - p[1];
    if ((this.envT -= dt) <= 0) { this.envT = .4; const up = c.physics?.raycast?.([p[0], p[1] + 1.9, p[2]], [0, 1, 0], 30, LAYER.world | LAYER.vehicle); this.sheltered = !!up; }
    const rain = c.env?.state?.rain ?? 0; if (this.depth > .1) this.wet = Math.max(this.wet, sat(this.depth / 1.5)); else if (rain > .02 && !this.sheltered && !this.vehicle) this.wet = Math.min(1, this.wet + dt * rain * .02); else this.wet = Math.max(0, this.wet - dt * (this.vehicle ? .004 : .0055 + .004 * (c.env?.state?.windK ?? .3) + (this.sheltered ? 0 : .006 * sat(1 - (c.env?.state?.cloud ?? 0)))));
    if (this.depth > .8) this.dirt = Math.max(0, this.dirt - dt * .25); const e: any = this.ent; e.wet = this.wet; e.dirt = this.dirt;
  }
  private whereT = 0; private shaftT = 0; private escapingShaft = false;
  private where(dt: number) {
    if ((this.whereT -= dt) > 0) return; this.whereT = .2; const head = [this.pos[0], this.pos[1] + 1, this.pos[2]]; const I: any = this.ctx.interiors; const at = I?.at?.(head) ?? null, b = at?.bldg ?? null; const E = this.ctx.events; (this as any).room = at;
    if (b !== this.inside) { const old = this.inside; this.inside = b; if (!I?.emitsEnter) { if (old) E.emit('leaveBuilding', { bldg: old, level: 0, who: this.ent }); if (b) E.emit('enterBuilding', { bldg: b, level: at!.level, who: this.ent }); } }
    if (this.state === this.foot && !this.vehicle && !this.vitals.dead && !this.moving && !this.escapingShaft && !this.locked && !(this.ctx.game as any)?.cine?.active && I?.inShaft?.(head)) {
      this.shaftT += .2;
      if (this.shaftT >= .4) {
        const spot = I.escapeShaft?.(head);
        if (spot) {
          const y = this.floorAt(spot[0], spot[1] + 1.2, spot[2]);
          if (Math.abs(y - spot[1]) < 6) spot[1] = y;
          console.warn('[player] escaped shaft to drawn room', spot.map((v: number) => +v.toFixed(1)).join(','));
          this.warp(spot, this.y1); this.cam.snap(); this.shaftT = 0;
        } else {
          this.escapingShaft = true;
          void this.escapeShaft().finally(() => { this.escapingShaft = false; this.shaftT = 0; });
        }
      }
    } else this.shaftT = 0;
  }
  /** never fall out of the world: remembers the last good footing */
  private rescue(dt: number) {
    const w = this.ctx.world; if (this.grounded && this.state === this.foot && !(this.ctx.interiors as any)?.inShaft?.([this.p[0], this.p[1] + 1, this.p[2]]) && (this.goodT += dt) > .5) { this.goodT = 0; for (let i = 0; i < 3; i++) this.lastGood[i] = this.p[i]; }
    if (this.state !== this.foot && this.state !== this.swim) { this.lostT = 0; return; } const g = w?.groundY?.(this.p[0], this.p[2]); const under = g !== undefined && isFinite(g) && this.p[1] < g - 2.5 && !this.ctx.interiors?.at?.(this.p) && !this.grounded && this.state === this.foot; this.lostT = under ? this.lostT + dt : 0;
    if (this.lostT > 1.2 || this.p[1] < -80) { const q = this.lastGood.slice(); if (g !== undefined && isFinite(g) && Math.hypot(q[0] - this.p[0], q[2] - this.p[2]) > 30) { q[0] = this.p[0]; q[2] = this.p[2]; q[1] = g + .1; } console.warn('[player] rescued from', this.p.map(v => +v.toFixed(1)).join(',')); this.warp(q, this.y1); }
  }
  /** set the body for a fixed step from a scripted motion (climb, seat, vehicle) */
  place(x: number, y: number, z: number, yaw: number, dt: number) { const p = this.p; for (let i = 0; i < 3; i++) this.act[i] = ((i === 0 ? x : i === 1 ? y : z) - p[i]) / dt; p[0] = x; p[1] = y; p[2] = z; this.y1 = this.y0 + wrapAngle(yaw - this.y0); this.plat[0] = this.plat[1] = this.plat[2] = 0; this.grounded = true; this.air = 0; this.char?.teleport(p); }
  /** slow motion that several features may ask for; the smallest wins */
  private slows = new Map<string, number>(); setSlow(id: string, k: number | null) { if (k === null) this.slows.delete(id); else this.slows.set(id, k); }
  timeScale(raw: number) { const T = this.ctx.time; if (this.ctx.ui?.paused || this.cam.photo.active) return; let k = 1; for (const v of this.slows.values()) k = Math.min(k, v); if (k === 1 && this.slowT <= 0) return; this.slowT = k === 1 ? this.slowT - raw : .6; T.scale = Math.abs(T.scale - k) < .01 ? k : damp(T.scale, k, 9, raw); if (k === 1 && this.slowT <= 0) T.scale = 1; }

  // ---- saves
  save() { return { v: 1, who: this.who, leads: this.leads.save(), stamina: this.stamina }; }
  async load(s: any) { if (!s) return; if (await this.leads.load(s)) await this.aside.settle(); }
  near(kind: Entity['kind'], r: number) { return this.ctx.ents.near(this.p, r, kind); }
}
