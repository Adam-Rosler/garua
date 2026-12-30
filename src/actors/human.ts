// One person: state, locomotion graph, layers and the per-frame pose pipeline. API surface = Actor in core/types.ts plus the extensions in docs/runtime/actors.md
import type { Actor, AnimPlay, Ctx, Damage, Q4Like, V3Like, Vehicle } from '../core/types'; import { hash32, Rng } from '../core/rng';
import type { Clip, ClipLib } from './clips'; import { normalisePose } from './clips'; import { J, NBODY, NCORE, NJ, SK, fk, type SkelClass } from './skel'; import { qCopy, qNorm, qPreAxis, qRot, qSet, type F32 } from './qmath';
import { LQ, LT, PEL, PUSH, T0, clamp, hl, refk, sat, smooth, springStep, twist, wrapPi } from './pose'; import { Foot, aimFeet, plainLegs, solveFeet } from './feet'; import { Upper } from './upper'; import { Face } from './face'; import { MASKS, gaitFor, type Gait } from './loco'; import { GLIDE, glide3 } from './inertia'; import { grounded, warm } from './roll'; import { AIR, Mode, special, pitchRoot } from './modes'; import { seatLegs, seatRoot, seatShift } from './seat'; import { followRag, poseRag, type Rag } from './rag'; import type { Service } from './index';
export interface PlayOpt extends AnimPlay { /** what the root motion of the clip does: 'move' = travels with the entity, 'offset' = only the drawn body moves, 'none' */ root?: 'move' | 'offset' | 'none'; /** start time in seconds */ from?: number; /** part of the body for upper: 'upper' | 'arms' | 'armR' | 'armL' | 'head' */ mask?: keyof typeof MASKS; onEvent?(name: string, data?: any): void; /** keep the last frame instead of returning to idle */ hold?: boolean; next?: string; /** model(s) in the hands while the clip runs: true = what belongs to the clip */ prop?: boolean | string; /** left and right exchanged. A one-armed clip that is asked for on the other arm (mask) is mirrored by itself */ mirror?: boolean }
export interface Playing { c: Clip; t: number; speed: number; loop: boolean; hold: boolean; root: 'move' | 'offset' | 'none'; ev: number; onEnd?: () => void; onEvent?: (n: string, d?: any) => void; w: number; wt: number; rate: number; mask: F32; low: number; next?: string; name: string; weight: number; prop?: any; auto?: boolean; flip?: boolean }
interface Mix { c: Clip; t: number; w: number; /** runs on its own clock: time and rate */ own: boolean; t0: number; r: number; flip: boolean }
export interface Hold { space: 'aim' | 'body'; r: ArrayLike<number>; w: number; l?: ArrayLike<number>; wl: number; fingersR?: string; fingersL?: string }
const A0 = new Float32Array(NBODY * 4), A1 = new Float32Array(NBODY * 4), P0 = new Float32Array(3), V = new Float32Array(16), RT = new Float32Array(8), CON = new Float32Array(4); const MIXN = 12;
const FING = Int16Array.from({ length: 28 }, (_, i) => i + 26), TW = Int16Array.from([22, 23, 24, 25]), FACE = Int16Array.from({ length: 10 }, (_, i) => i + 54);
const mixes = (): Mix[] => Array.from({ length: MIXN }, () => ({ c: null as any, t: 0, w: 0, own: false, t0: 0, r: 0, flip: false }));
/** clips during which nothing holds the feet to the ground */ const LOOSE = ['air', 'climb', 'hang', 'ladder', 'swim', 'water', 'dive', 'vehicle', 'surf', 'paraglider', 'jump', 'roll', 'down', 'getup', 'lie', 'ground', 'dead', 'death', 'kneel', 'moto', 'bicycle', 'slide'];
const loose = (c: Clip) => (c as any).loose ??= LOOSE.some(t => c.tags.has(t)); const METAMASK: Record<string, keyof typeof MASKS> = { arm_r: 'armR', arm_l: 'armL', arms: 'arms', upper: 'upper', head: 'head' };
export class Human implements Actor {
  // ---- Entity
  id = 0; kind: any = 'ped'; pos: number[]; vel = [0, 0, 0]; yaw: number; radius = .28; height = 1.72; body?: number; alive = true; removed = false; name?: string; faction: any = 'civil';
  // ---- Actor
  model: string; sex: 'm' | 'f'; age: 'adult' | 'old'; quat = [0, 0, 0, 1]; gait: { speed: number; strafe: number; turn: number; crouch: number; style?: string } = { speed: 0, strafe: 0, turn: 0, crouch: 0 }; playing: string | null = null; lookAt: V3Like | null = null; aimAt: V3Like | null = null; ikL: V3Like | null = null; ikR: V3Like | null = null; /** world point under the ball of a foot that somebody else leads (ball, pedal, foothold), null = the foot is on its own; optional orientation +z toes, +y up */ ikFootL: V3Like | null = null; ikFootR: V3Like | null = null; ikFootLq: ArrayLike<number> | null = null; ikFootRq: ArrayLike<number> | null = null; ragdoll = false; visible = true; hp = 100; armor = 0; seat: { v: Vehicle; i: number } | null = null; expression?: string; speaking = 0; hold: Hold | null = null; stun = 0; brain?: string;
  [k: string]: any;
  // ---- body
  cls: SkelClass; scale: number; seed: number; rng: Rng; inst = -1; g: Gait; av: any;
  /** drawn root */ vis = new Float64Array(3); vyaw: number; vyr = 0; private vv = 0; rootQ = new Float32Array([0, 0, 0, 1]); /** root motion offset of the running clip (x, y, z, yaw) */ off = new Float32Array(4); offV = new Float32Array(4); private offHalf = .09; private offWait = 0; /** seconds a push still carries the body on */ pushT = 0; free = false;
  /** where a clip with root motion has taken the drawn body: x, y, z, yaw (world) */ clipEnd = [0, 0, 0, 0]; /** root of a body that gets up by itself, independent of pos */ anchor: number[] | null = null; gettingUp = false;
  mv = new Float32Array(2); acc = new Float32Array(2); spd = 0; /** acceleration along the way (m/s²), < 0 = braking */ along = 0; /** how far the hips sink to brake, turn and push off (m of the model, speed) */ brace = new Float32Array(2); vyVel = 0; /** mean climbing speed */ climb = 0; moving = false; running = false; airborne = false; hurry = false; phase = 0; /** gait cycles per second */ cad = 0; warp = 1; dir = 0; crouch = 0; private last = [0, 0, 0]; private born = true; exert = 0; /** landing phase, landing place (model metres) and support height of both feet in the running gait mix */ landAt = [0, .5]; landXZ = new Float32Array(4); sup = new Float32Array(2); private so = new Float32Array(4); slope = 0; private stairsT = 0; private lastRise = 0; private fallV = 0;
  idleT = 0; idleC: Clip | null = null; idleFlip = false; private idleLeft = 0; private stanceC: Clip | null = null; act: Playing | null = null; layers: Playing[] = []; private mix = mixes(); private mixN = 0; mode = new Mode(); private playNo = 0;
  /** seats: height of the seat above pos.y (chairs, benches); how far it moves the hips; 0..1 how far sat down */ seatH?: number; seatDy = 0; sitK = 0; private wasSeat = false; sway = new Float32Array(6); autoIk: (number[] | null)[] = [null, null]; /** wounded arms hang: wanted 0..1 left, right */ limp = [0, 0]; /** natural bend of the back (rad) */ slouch = 0; /** finger poses kept by hand (left, right): names of upper.ts FP */ grasp: (string | null)[] = [null, null]; /** led feet: weights and last targets (world) */ fk = new Float32Array(2); fp = new Float32Array(6);
  // pose results (model space of the root)
  wp = new Float32Array(NJ * 3); wq = new Float32Array(NJ * 4); lq = LQ; nEval = 0; con = CON; feet = [new Foot(), new Foot()]; ft = new Float32Array(6); /** pelvis correction y, x, z with speeds */ pelv = new Float32Array(6); stepWait = 0; /** foot the weight moves to before a step, -1 = none */ stepNext = -1; /** has just stopped walking: a foot in the air makes a last step */ halted = false; /** the last moment of braking: what stands on the ground stays there */ settle = false;
  /** the pose shown one frame earlier: joints, root position and rotation, seconds between them (0 = unknown) */ op = new Float32Array(NJ * 3); oq = new Float32Array(NJ * 4); or = new Float32Array(8); odt = 0;
  up = new Upper(); fc = new Face(); look: any; atts: any[] | undefined; mood?: string; shown = false; inView = false; dist = 0; fade = 0; K: Float32Array | null = null; ki = 0; kn = 0; kt = 0; kd = .05; span = .05; /** joints of the last key pose; time without update() (far away), whether that is allowed; frame in which the floor moved */ kj = 0; ua = 0; lazy = false; rode = -9; prevO = -1; prevN = 0; prevF = -9; lightT = 0; rag: Rag | null = null; /** fall made by a clip instead of physics */ fall: { t: number; dur: number; front: boolean; dead: boolean; want: boolean } | null = null; target: number[] | null = null; private attT = 0; private att: number[] | null = null; private attE: any = null;
  /** what the head turns to right now: explicit target, aim target or something of interest nearby */
  seeing(dt: number): number[] | null {
    if (!this.alive || this.rag) return this.target = null; const t: any = this.lookAt ?? this.aimAt; if (t) { this.target = t; return t; } if (this.autoLook === false) return this.target = null; if ((this.ikR || this.ikL) && Math.abs(this.up.lean[0]) + Math.abs(this.up.lean[1]) > .08) return this.target = (this.ikR ?? this.ikL) as any;
    if ((this.attT -= dt) <= 0) { this.attE = null; if (this.rng.bool(.42) && !(this.act && this.act.low > .5)) { const L = this.ctx.ents.near(this.pos, 7), c = Math.cos(this.vyaw), s = Math.sin(this.vyaw); let b: any = null, bs = .25; for (const e of L) { if (e === (this as any) || e.kind === 'building' || e.kind === 'door' || e.kind === 'debris' || e.kind === 'prop') continue; const dx = e.pos[0] - this.pos[0], dz = e.pos[2] - this.pos[2], d = Math.hypot(dx, dz); if (d < .4) continue; const f = (dx * s + dz * c) / d, v = (f + .15) / (1 + d * .35) * (e.kind === 'player' ? 1.4 : 1) * this.rng.range(.6, 1.2); if (v > bs) { bs = v; b = e; } } this.attE = b; } this.attT = this.attE ? this.rng.range(.7, 2.4) : this.rng.range(1.2, 6); }
    const e = this.attE; if (e && !e.removed) { const a = this.att ??= [0, 0, 0]; a[0] = e.pos[0]; a[1] = e.pos[1] + (e.height ?? 1.6) * .92; a[2] = e.pos[2]; return this.target = a; } return this.target = null;
  }
  // inertial blending
  p1 = new Float32Array(NBODY * 4 + 3); p0 = new Float32Array(NBODY * 4 + 3); pdt = 0; pn = 0; private io = new Float32Array(NBODY * 9); private ip = new Float32Array(9); private ihalf = 0; private itime = 0;
  constructor(public svc: Service, public ctx: Ctx, o: { av: any; cls: SkelClass; pos: V3Like; yaw: number; seed: number; scale: number; age: 'adult' | 'old' }) {
    this.pos = [o.pos[0], o.pos[1], o.pos[2]]; this.yaw = this.vyaw = o.yaw; this.seed = o.seed; this.rng = new Rng(hash32(o.seed, 77)); this.av = o.av; this.model = o.av.name; this.sex = o.av.sex; this.age = o.age; this.cls = o.cls; this.scale = o.scale; this.height = (o.av.height ?? 1.72) * o.scale; this.g = gaitFor(svc.lib, this.sex, this.age, this.rng); this.phase = this.rng.next() * 8; this.slouch = o.age === 'old' ? .04 + .1 * this.rng.next() : this.rng.gauss(.012, .022); this.reset(); if (this.model === 'maca' || this.model === 'teo') warm(svc.lib, this.cls, this.model);
  }
  get lib(): ClipLib { return this.svc.lib; }
  /** forget motion history: after teleports */
  reset() { const p = this.pos; this.last[0] = p[0]; this.last[1] = p[1]; this.last[2] = p[2]; this.vis[0] = p[0]; this.vis[1] = p[1]; this.vis[2] = p[2]; this.vv = 0; this.climb = 0; this.vyVel = 0; this.fallV = 0; this.vyaw = this.yaw; this.vyr = 0; this.mv.fill(0); this.acc.fill(0); this.spd = 0; for (const f of this.feet) f.valid = false; this.pelv.fill(0); this.leanS.fill(0); this.brace.fill(0); this.along = 0; this.halting = false; this.off.fill(0); this.offV.fill(0); this.pushT = 0; this.odt = 0; this.born = true; }

  // ================================================================ playing clips
  play(a: PlayOpt | string) {
    const o: PlayOpt = typeof a === 'string' ? { clip: a } : a, c0 = this.svc.resolve(o.clip, this.sex); let c = c0!; if (!c) { this.svc.miss(o.clip); if (o.onEnd) this.svc.later(o.onEnd); return; }
    const no = ++this.playNo; if (!this.lib.open(c)) { /* its file is still loading: starts as soon as it is here */ this.playing = o.clip; void this.lib.all.then(() => { if (this.removed || this.playNo !== no) return; if (c.R || this.lib.ready(c)) this.play(o); else o.onEnd?.(); }); return; } this.lib.analyse(c); c = grounded(this.lib, c, this.cls, this.model);
    const m = c.meta, up = o.upper ?? (m.upperBody === true), loop = o.loop ?? c.loop, fade = o.fade ?? (up ? .22 : .28), e = c.end, moves = Math.hypot(e[0], e[2]) > .12 || Math.abs(e[1]) > .1 || Math.abs(e[3]) > .3, npc = this.kind !== 'player';
    const P: Playing = { c, t: o.from ?? 0, speed: o.speed ?? 1, loop, hold: o.hold ?? (npc && !loop && !m.next && !o.next && m.hold === true), root: o.root ?? (up || c.loop ? 'none' : moves && npc ? 'move' : 'offset'), ev: 0, onEnd: o.onEnd, onEvent: o.onEvent, w: 0, wt: 1, rate: 1 / Math.max(.02, fade), mask: MASKS[o.mask ?? METAMASK[m.mask as string] ?? 'upper'], low: !c.whole && this.moving && (o.root ?? 'none') === 'none' && !this.seat ? 0 : 1, next: o.next ?? (npc && !loop && !o.hold ? m.next ?? AFTER(c.name) : undefined), name: o.clip, weight: o.weight ?? 1, flip: o.mirror ?? (o.mask === 'armL' && this.lib.hand(c) > 0 || o.mask === 'armR' && this.lib.hand(c) < 0) };
    while (P.ev < c.events.length && c.events[P.ev].t < P.t) P.ev++;
    if (up) { for (const l of this.layers) if (l.mask === P.mask || P.mask === MASKS.upper || l.mask === MASKS.upper) l.wt = 0; if (this.layers.length > 4) this.drop(this.layers.shift()!); this.layers.push(P); if (fade <= .02) P.w = 1; } else { this.dropAct(); this.act = P; P.w = 1; /* a roll begins the moment the feet touch: what else ends then (the fall and its slow fade) may not stretch its start */ this.asked = false; if (c.tags.has('roll')) this.ihalf = 0; this.blend(fade); this.asked = c.tags.has('roll'); this.offHalf = .09; if (P.root === 'offset') this.offV.fill(0); }
    if (o.prop) P.prop = this.svc.propFor(this, c, o.prop, P.flip); this.playing = o.clip;
  }
  stop(clip?: string, fade = .25) {
    this.playNo++; if (this.act && (!clip || this.act.name === clip || this.act.c.name === clip)) { this.dropAct(); this.blend(fade); } for (const l of this.layers) if (!l.auto && (!clip || l.name === clip || l.c.name === clip)) { l.wt = 0; l.rate = 1 / Math.max(.02, fade); const e = l.onEnd; l.onEnd = undefined; if (e && !clip) e(); } this.playing = this.act?.name ?? this.layers.find(l => l.wt > 0 && !l.auto)?.name ?? null;
  }
  private drop(p: Playing) { if (p.prop) { p.prop.remove(); p.prop = null; } }
  private dropAct() { const a = this.act; if (!a) return; this.act = null; this.drop(a); }
  /** ends everything that plays, silently (falling down) */
  clear() { this.playNo++; this.dropAct(); for (const l of this.layers) this.drop(l); this.layers.length = 0; this.playing = null; }
  /** layer that belongs to a style (box in the arms …) */
  private autoLayer(name: string | null) { let l = this.layers.find(x => x.auto && x.wt > 0); if ((l?.name ?? null) === name) return; if (l) { l.wt = 0; l.rate = 4; } if (!name) return; const c = this.svc.resolve(name, this.sex); if (!c || !this.lib.open(c)) return; l = { c, t: 0, speed: 1, loop: true, hold: false, root: 'none', ev: 0, w: 0, wt: 1, rate: 4, mask: MASKS[METAMASK[c.meta.mask as string] ?? 'upper'], low: 1, name, weight: 1, auto: true }; this.layers.unshift(l); }
  /** the next evaluated pose starts from the present one and eases over `fade` seconds with the momentum it had */
  private asked = false;
  blend(fade: number) { if (this.asked) return; this.ihalf = Math.max(this.ihalf, Math.max(.02, fade * .3)); }
  private advance(p: Playing, dt: number) {
    const c = p.c, d = c.dur; p.t += dt * p.speed; const E = c.events; while (p.ev < E.length && E[p.ev].t <= p.t) { const e = E[p.ev++]; p.onEvent?.(e.name, e.data); this.svc.onClipEvent(this, p, e.name, e.data); } if (p.loop) { if (p.t >= d || p.t < 0) { p.t -= Math.floor(p.t / d) * d; p.ev = 0; while (p.ev < E.length && E[p.ev].t < p.t) p.ev++; } return false; } return p.speed >= 0 ? p.t >= d - 1 / c.fps : p.t <= 0;
  }

  // ================================================================ per frame state (cheap, always runs)
  update(dt: number) {
    const p = this.pos, L = this.last, q = this.quat; if (this.rag) { if (dt > 0) { if (this.stun > 0) this.stun -= dt; followRag(this, dt); } L[0] = p[0]; L[1] = p[1]; L[2] = p[2]; if (this.rag) return; }
    const F = this.fall; if (F && (F.t += dt) > F.dur + .25 && this.alive && this.hp > 0 && (F.want || this.kind !== 'player' && this.stun <= 0 && !this.stay)) this.svc.rise(this);
    const fl = this.body ? (this.ctx.physics as any)?.characterOf?.(this.body)?.carried?.(CG) : null; if (fl) this.carry(fl[0], fl[1], fl[2], fl[3]);
    const seat = !!this.seat; if (seat) seatRoot(this, dt); if (seat !== this.wasSeat) { this.wasSeat = seat; if (!seat) this.autoIk[0] = this.autoIk[1] = null; for (const f of this.feet) f.valid = false; this.pelv.fill(0); this.mode.key = ''; if (this.shown) this.blend(.3); }
    const A = this.anchor; if (A) { if (this.airborne && AIR.has(this.gait.style ?? '')) { /* fell into the water or off an edge while getting up */ this.anchor = null; this.gettingUp = false; } else if (this.kind !== 'player') { p[0] = A[0]; p[1] = A[1]; p[2] = A[2]; } }
    let dx = p[0] - L[0], dy = p[1] - L[1], dz = p[2] - L[2]; L[0] = p[0]; L[1] = p[1]; L[2] = p[2];
    if (this.offWait > 0) { /* the owner may now move the entity to where the clip has taken the body: nothing to see */ this.offWait -= dt; const O = this.off, s = Math.sin(this.vyaw), c = Math.cos(this.vyaw), wx = O[0] * c + O[2] * s, wz = -O[0] * s + O[2] * c, l = Math.hypot(wx, O[1], wz); if (l > .06 && Math.hypot(dx - wx, dy - O[1], dz - wz) < l * .45) { O[0] = O[1] = O[2] = O[3] = 0; this.offV.fill(0); this.vyaw = this.yaw; this.vis[1] = p[1]; this.vv = 0; dx = dy = dz = 0; this.offWait = 0; for (const f of this.feet) f.valid = f.valid && Math.hypot(f.ox, f.oz) < .2; } }
    if (dx * dx + dz * dz > Math.max(1.4, 45 * dt) ** 2 || Math.abs(dy) > 1.6 || this.born) { if (!this.born) this.reset(); this.born = false; dx = dy = dz = 0; } if (dt <= 0) return;
    const G = this.gait, st = G.style, intent = Math.abs(G.speed) + Math.abs(G.strafe) > .03, tilted = Math.abs(q[0]) + Math.abs(q[2]) > 2e-3, a = this.act; this.free = tilted;
    const ix = dx / dt, iz = dz / dt, k = hl(dt, .045), late = dt * (1 - k) / k, ox = this.mv[0], oz = this.mv[1]; if (A) this.mv[0] = this.mv[1] = 0; else { this.mv[0] += (ix - ox) * k; this.mv[1] += (iz - oz) * k; } const ka = hl(dt, .05); this.acc[0] += ((this.mv[0] - ox) / dt - this.acc[0]) * ka; this.acc[1] += ((this.mv[1] - oz) / dt - this.acc[1]) * ka; this.vyVel += (dy / dt - this.vyVel) * hl(dt, .08);
    const air = AIR.has(st!) || tilted || seat || !!a && a.low > .5 && loose(a.c) && /* the push-off belongs to the ground: the feet let go when the body rises */ !(st === undefined && a.c.tags.has('jump') && a.t < .4 && Math.abs(dy) < .004 && Math.abs(this.vyVel) < .3 && !this.airborne); if (this.airborne && !air && !seat) this.landed(); this.airborne = air; if (st === 'fall' || a?.c.tags.has('jump')) this.fallV = Math.min(this.vyVel, this.fallV * Math.exp(-dt * 3)); { /* the smoothed speed trails by `late` seconds: what it gains or loses in that time belongs to it, so that legs start and stop together with the body */ const v = Math.hypot(this.mv[0], this.mv[1]); this.along = v > .02 ? (this.acc[0] * this.mv[0] + this.acc[1] * this.mv[1]) / v : 0; this.spd = intent ? Math.max(0, v + clamp(this.along, -16, 16) * late) : 0; } const was = this.moving; if (this.halting ? intent && this.along < -1 && this.spd > .1 : was && this.along < -3) { /* the last bit of speed is lost standing: the foot in the air comes down, the arms sink, nobody hangs on one leg until the body has come to rest. Without knowing where somebody is going only when hardly anything is left */ const w = this.want(); this.halting = w === undefined ? this.spd < -.09 * this.along : w < .05 && this.spd < -.19 * this.along || this.halting && w < .05; } else this.halting = false; this.moving = this.spd > (was ? .1 : .16) && !this.halting && !seat && !A;
    // drawn root: tracks the entity without lag on ramps and steady turns, but never jumps on steps
    if (A) { this.vis[0] = A[0]; this.vis[1] = A[1]; this.vis[2] = A[2]; this.vv = 0; this.vyr = 0; } else {
      this.climb += (dy / dt - this.climb) * hl(dt, .22); if (air || Math.abs(p[1] - this.vis[1]) > .55) { this.vis[1] = p[1]; this.vv = dy / dt; } else { const w = this.moving ? 11 : 15, X = Math.exp(-w * dt), G1 = p[1] + (this.moving ? this.climb * 2 / w : 0); if (!this.moving) this.vis[1] += dy; const e = this.vis[1] - G1, j = this.vv + e * w; this.vis[1] = G1 + (e + j * dt) * X; this.vv = (this.vv - j * w * dt) * X; } this.vis[0] = p[0]; this.vis[2] = p[2];
      const ey = wrapPi(this.yaw - this.vyaw); if (seat) { this.vyaw = this.yaw; this.vyr = 0; } else if (this.moving || air || this.kind === 'player') { const w = this.moving ? 15 : 11; this.vyr += ey * w * w * dt; const m = this.kind === 'player' ? 13 : air ? 9 : 3.4 + this.spd * 2.2; this.vyr = clamp(this.vyr, -m, m); this.vyaw = wrapPi(this.vyaw + clamp(this.vyr * dt + ey * (1 - Math.exp(-2 * w * dt)), -m * dt, m * dt)); if (Math.abs(ey) < 1e-3) this.vyr *= .8; } else { const sp = clamp(ey * 4.2, -3.6, 3.6); this.vyr += (sp - this.vyr) * hl(dt, .07); this.vyaw = wrapPi(this.vyaw + this.vyr * dt); } }
    if (!tilted) { q[0] = 0; q[1] = Math.sin(this.yaw / 2); q[2] = 0; q[3] = Math.cos(this.yaw / 2); }
    this.crouch += (sat(G.crouch) - this.crouch) * hl(dt, .085); const ex = st === 'tired' ? 1 : this.spd > 4 ? 1 : this.spd > 2 ? .6 : st === 'swim' ? .5 : 0; this.exert += (ex - this.exert) * hl(dt, this.spd > 2 || st === 'tired' ? 5 : 14); if (this.stun > 0) this.stun -= dt;
    // clips
    if (a) { a.low += ((this.moving && a.root === 'none' && !a.c.whole ? 0 : 1) - a.low) * hl(dt, .07); if (a.root !== 'none') this.rootStep(a, dt); if (this.advance(a, dt) && !a.hold && this.act === a) { if (a.root === 'offset') this.leave(); if (a.next) { const n = a.next; a.onEnd?.(); if (this.act === a) this.play({ clip: n, fade: .12 }); } else { this.dropAct(); this.blend(.34); this.playing = this.layers.find(l => !l.auto)?.name ?? null; a.onEnd?.(); } } }
    this.autoLayer(st === 'carry' ? 'carry_box' : st === 'cuffed' ? 'cuffed_idle' : null);
    for (let i = this.layers.length - 1; i >= 0; i--) { const l = this.layers[i]; if (!l) continue; l.w = l.wt > l.w ? Math.min(l.wt, l.w + dt * l.rate) : Math.max(l.wt, l.w - dt * l.rate); if (l.wt === 0 && l.w <= 0) { this.layers.splice(i, 1); this.drop(l); continue; } if (this.advance(l, dt) && l.wt > 0 && !l.hold) { l.wt = 0; l.rate = 4; const f = l.onEnd, n = l.next; l.onEnd = undefined; f?.(); if (n && this.layers.includes(l)) this.play({ clip: n, upper: true, fade: .2 }); if (this.playing === l.name) this.playing = this.act?.name ?? null; } }
    if (!a || a.root !== 'offset') { const O = this.off, OV = this.offV; if (this.pushT > 0) { /* still carried on by a push; afterwards slowly back to where the owner says the body is */ this.pushT -= dt; this.offHalf = .42; const e = Math.exp(-dt / PUSH); for (let i = 0; i < 4; i += 2) { O[i] += OV[i] * PUSH * (1 - e); OV[i] *= e; } } else for (let i = 0; i < 4; i++) if (O[i] !== 0 || OV[i] !== 0) { const y = 1.3863 / this.offHalf, j = OV[i] + O[i] * y, x = Math.exp(-y * dt); O[i] = x * (O[i] + j * dt); OV[i] = x * (OV[i] - j * y * dt); if (Math.abs(O[i]) < 1e-4 && Math.abs(OV[i]) < 1e-3) O[i] = OV[i] = 0; } }
    this.locomotion(dt, was);
  }
  /** the floor under somebody (lift, bus, raft, plank, turntable) has moved by dx, dy, dz and turned since the last frame: planted feet and the drawn body go with it. Called by itself for everybody who has a physics character */
  carry(dx: number, dy: number, dz: number, turn = 0) {
    const L = this.last, x = L[0], z = L[2], c = Math.cos(turn), s = Math.sin(turn); for (const f of this.feet as any[]) { if (!f.valid) continue; for (const [i, k] of CARRY) { const u = f[i] - x, w = f[k] - z; f[i] = x + dx + u * c + w * s; f[k] = z + dz - u * s + w * c; } f.g += dy; f.gf += dy; f.gt += dy; f.from += dy; f.head += turn; }
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 5e-4) this.rode = this.svc.frame; L[0] += dx; L[1] += dy; L[2] += dz; this.vis[1] += dy; if (turn && Math.abs(wrapPi(this.yaw - this.vyaw)) > Math.abs(turn) * .5) this.vyaw = wrapPi(this.vyaw + turn);
  }
  /** between two thoughts of somebody far away or out of sight (Service.lateUpdate) */
  glide() { this.vis[0] = this.pos[0]; this.vis[2] = this.pos[2]; }
  /** a clip with root motion ends: say where the body is */
  private leave() { this.root(); const E = this.clipEnd; E[0] = this.rx; E[1] = this.ry; E[2] = this.rz; E[3] = wrapPi(this.vyaw + this.off[3]); this.offWait = .3; this.offHalf = .12; }
  /** feet meet the ground after a fall: knees take it up */
  private landed() { const v = -this.fallV; this.fallV = 0; if (v < 1.2) return; const a = this.act; this.pelv[1] -= Math.min(13, v * 2.1) * (a && a.c.tags.has('land') ? .35 : 1); this.up.hit[1] += Math.min(4, v * .5); this.up.hot = 1.2; }
  /** root track of the running clip → entity, anchor or drawn offset */
  private rootStep(a: Playing, dt: number) {
    const L = this.lib, c = a.c, s = this.scale * this.cls.leg / SK.classes[c.cls].leg; L.rootAt(c, a.t + dt * a.speed, V, a.flip); if (a.root === 'offset') { this.off[0] = V[0] * s; this.off[1] = V[1] * s; this.off[2] = V[2] * s; this.off[3] = V[3]; this.offV.fill(0); return; }
    // entity frame at clip start is yaw - r0
    L.rootAt(c, a.t, RT, a.flip); const x0 = RT[0], y0 = RT[1], z0 = RT[2], r0 = RT[3], b = this.yaw - r0, cs = Math.cos(b), sn = Math.sin(b), dx = (V[0] - x0) * s, dz = (V[2] - z0) * s, X = dx * cs + dz * sn, Y = (V[1] - y0) * s, Z = -dx * sn + dz * cs, r = V[3] - r0; this.yaw = wrapPi(this.yaw + r); this.vyaw = wrapPi(this.vyaw + r); this.vis[0] += X; this.vis[1] += Y; this.vis[2] += Z; const A = this.anchor;
    if (A) { A[0] += X; A[1] += Y; A[2] += Z; if (Math.abs(X) + Math.abs(Z) > 1e-4 && this.svc.ground(A[0], A[1], A[2], RT, this) && Math.abs(RT[0] - A[1]) < .35) A[1] += (RT[0] - A[1]) * hl(dt, .12); if (this.kind === 'player') return; }
    this.pos[0] += X; this.pos[1] += Y; this.pos[2] += Z; if (A) { this.pos[0] = A[0]; this.pos[1] = A[1]; this.pos[2] = A[2]; } this.last[0] = this.pos[0]; this.last[1] = this.pos[1]; this.last[2] = this.pos[2]; this.svc.moved(this);
  }
  /** the own root is given back to pos (after getting up) */
  settleAnchor() { const A = this.anchor; if (!A) return; this.anchor = null; const s = Math.sin(this.vyaw), c = Math.cos(this.vyaw), x = A[0] - this.pos[0], z = A[2] - this.pos[2]; if (Math.hypot(x, z) < 1) { this.off[0] = x * c - z * s; this.off[2] = x * s + z * c; this.off[1] = 0; this.off[3] = 0; this.offV.fill(0); this.offHalf = .16; } }

  // ================================================================ which clips move the body
  private put(c: Clip | null | undefined, w: number, flip = false) { if (!c || w < .002 || this.mixN >= MIXN) return; const m = this.mix[this.mixN++]; m.c = c; m.w = w; m.t = 0; m.own = false; m.flip = flip; }
  /** a clip on its own clock (swimming, sitting in a car …) */
  own(c: Clip, w: number, t: number, rate: number) { if (this.mixN >= MIXN) return; const m = this.mix[this.mixN++]; m.c = c; m.w = w; m.t = m.t0 = t; m.own = true; m.r = rate; m.flip = false; }
  // sums of the running gait mix: step length, frequency, weight
  private mS = 0; private mF = 0; private mW = 0;
  private add(c: Clip | null | undefined, w: number) { if (!c || w < .002) return; if (!c.analysed) { this.lib.analyse(c); if (!c.analysed) return; } this.put(c, w); const z = this.scale * this.cls.leg / SK.classes[c.cls].leg; this.mS += c.stride * z * w; this.mF += c.cyc / c.dur / Math.sqrt(z) * w; this.mW += w; }
  private ladder(L: Clip[], w: number, v: number) { if (!L.length || w < .002) return; let i = 0; while (i < L.length - 2 && v > L[i + 1].speed) i++; const a = L[i], b = L[Math.min(i + 1, L.length - 1)], t = b === a ? 0 : sat((v - a.speed) / (b.speed - a.speed)); this.add(a, w * (1 - t)); if (b !== a) this.add(b, w * t); }
  /** one of eight directions */
  private part(i: number, w: number) {
    if (w < .002) return; const g = this.g, cr = this.crouch, run = this.running, st = this.gait.style; if (cr > .02) { const cw = w * cr; if (run) this.add(g.crouch[1] ?? g.crouch[0], cw); else this.add(i === 0 ? g.crouch[0] : (i % 2 ? null : g.dc[i]) ?? g.crouch[0], cw); w *= 1 - cr; } if (w < .002) return;
    if (st === 'fight' && !run && g.fight[0] && this.lib.ready(g.fight[0])) { const F = g.fight; if (i % 2) { this.add(F[(i - 1) / 2], w * .5); this.add(F[((i + 1) / 2) % 4], w * .5); } else this.add(F[i / 2], w); return; }
    if (i) { this.add((run ? g.dr : g.dw)[i] ?? (run ? g.dw : g.dr)[i], w); return; }
    if (st === 'injured' && (run ? g.hurtRun : g.hurtWalk).length) this.ladder(run ? g.hurtRun : g.hurtWalk, w, this.vs); else if (st === 'drunk' && !run && g.drunk.length) this.ladder(g.drunk, w, this.vs); else if (st === 'wade' && g.wade) this.add(g.wade, w);
    else { const sw = this.stairs, u = Math.min(1, Math.abs(sw)); if (u > .02) { this.add(run ? (sw > 0 ? g.upRun : g.downRun) : sw > 0 ? g.up : g.down, w * u); w *= 1 - u; } this.ladder(run ? g.run : g.walk, w, this.vs); }
  }
  /** first-person view: head, hair, hat and glasses are not drawn for the camera, the shadow keeps them */ noHead = false; twin: { inst: number; look: any; prevO: number; prevN: number; prevF: number } | null = null; hideHead(on = true) { this.noHead = on; }
  /** standing pose of a style, null = ordinary idles */
  private stance(): Clip | null {
    const g = this.g, st = this.gait.style, L = this.lib, low = Math.max(this.crouch, this.gait.crouch) > .4, aims = st === 'aim' || !st && !!this.aimAt && !!this.hold && this.hold.w > .3; let c: Clip | null = null; if (st === 'fight') c = g.fightIdle; else if (aims && low) c = g.crouchIdle; else if (aims) c = L.get(this.up.long > 0 ? 'rifle_aim' : 'pistol_aim'); else if (st === 'cover') c = L.get(this.crouch > .4 || this.gait.crouch > .4 ? 'cover_low_idle' : 'cover_high_l'); return c && L.open(c) ? (L.analyse(c), c) : null;
  }
  /** choose clips + weights and advance the common phase */
  private locomotion(dt: number, was: boolean) {
    const g = this.g, mixN = this.mixN; this.mixN = 0; this.idleT += dt; let W = 0; if (special(this, dt)) { this.moving = this.running = false; this.cad = 0; this.warp = 1; this.stairs = 0; this.stanceC = null; return; }
    if (this.moving) {
      const sz = this.cls.leg / SK.classes.m.leg * this.scale, vn = this.spd / Math.sqrt(sz), rel = wrapPi(Math.atan2(this.mv[0], this.mv[1]) - this.vyaw); const goal = this.goal(), rush = goal > 2.4 && this.crouch < .4 && Math.abs(rel) < 1 ? smooth(.3, 1.3, goal - vn) : 0; if (!was) { this.vs = vn; this.dir = rel; this.startPhase(rel); this.blend(.26); this.running = vn > 2.5 || rush > .5; } else { /* sideways steps pass into one another, they do not flick through */ const D = wrapPi(rel - this.dir) * hl(dt, .06), m = 8 * dt; this.dir = wrapPi(this.dir + clamp(D, -m, m)); }
      /* who comes to a halt does it in the gait he has: no tour through all the slower walks in the last tenths of a second */ const halt = this.along < -2 && this.spd < -.62 * this.along && goal < .3; if (!halt || !was) this.vs += (vn - this.vs) * hl(dt, .085); const run = this.running ? vn > 1.9 || rush > 0 || halt && this.along < -3 : vn > 2.25 || rush > .5, sw0 = run !== this.running; if (sw0) { this.beats(BT, was ? mixN : 0); this.running = run; this.blend(.3); } this.mS = this.mF = this.mW = 0; this.stanceC = null;
      const k = ((this.dir / (Math.PI / 4)) % 8 + 8) % 8, i0 = Math.floor(k) % 8, fr = smooth(.08, .92, k - Math.floor(k)); this.part(i0, 1 - fr); this.part((i0 + 1) % 8, fr); if (sw0 && was) this.rephase(); const WS = this.mW;
      if (WS > 0) { const S = this.mS / WS, F = this.mF / WS, r = this.spd / Math.max(.05, S * F); /* cadence takes most of a small mismatch, step length the rest */ /* who starts or brakes makes short quick steps instead of a few slow long ones */ const change = smooth(1.5, 5, Math.abs(this.along)); let cd = r < 1 ? Math.pow(r, .55 - .27 * change) : Math.pow(r, .6); const stop = r < 1 ? this.lastStep(F * cd) : (this.settle = false, -1); if (stop >= 0) cd = stop / F; let wp = clamp(r / cd, change > .1 || stop >= 0 ? .05 : .22, 1.45); if (!was) this.warp = wp; const sw = Math.abs(this.stairs); if (sw > .3) { /* whole treads: two per cycle, or four when in a hurry */ const n = Math.max(1, Math.ceil(this.spd / (this.running ? 2.7 : 1.75) / .58)), w2 = clamp(.58 * n / S, .5, 3); wp = wp + (w2 - wp) * smooth(.3, .8, sw); } const w0 = this.warp; this.warp += (wp - this.warp) * hl(dt, stop >= 0 ? .045 : .05 - .025 * change); this.warpV[1] = was ? clamp((this.warp - w0) / dt, -6, 6) : 0; this.cad = this.spd / Math.max(.05, S * this.warp); this.phase += this.cad * dt; if (this.phase > 27720) this.phase -= 27720; W = WS; }
    } else {
      this.settle = false; if (was) { this.halted = true; this.blend(this.running ? .42 : .34); this.running = false; this.nextIdle(true); } this.cad = 0; { const V = this.warpV; V[0] = this.warp - 1; springStep(V, 0, .085, dt); this.warp = clamp(1 + V[0], .02, 1.6); } this.stairs *= Math.exp(-dt * 6); const s = this.stance(); if (s !== this.stanceC) { this.blend(.36); this.stanceC = s; } if ((this.idleLeft -= dt) <= 0) this.nextIdle(false); const cr = s ? 0 : this.crouch; if (cr > .01) this.put(g.crouchIdle, cr); if (cr < .99) this.put(s ?? this.idleC, 1 - cr, !s && this.idleFlip); W = 1; }
    if (W > 0 && this.mixN) { let s = 0; for (let i = 0; i < this.mixN; i++) s += this.mix[i].w; for (let i = 0; i < this.mixN; i++) this.mix[i].w /= s; } this.times(0);
  }
  stairs = 0; private vs = 0; /** step length still to be given back after a halt, and how fast it changes */ private warpV = new Float32Array(2);
  /** speed somebody is about to reach (m/s), 0 = unknown. Whoever moves the body may say it in `gait.want`: a runner then runs from the first step instead of walking up to it */
  private goal(): number { return this.want() ?? 0; }
  private want(): number | undefined { const w = (this.gait as any).want; if (w !== undefined || this.kind !== 'player') return w; const P = this.ctx.player as any; return P?.sprinting ? 6 : P?.intent?.mag < .02 && !P.intent.scripted ? 0 : undefined; }
  /** comes to rest with the feet already standing */ private halting = false;
  /** touch-down and lift-off (cycle phase) of the left and right foot in the first n clips of the mix */
  private beats(o: F32, n: number) { o.fill(0); let W = 0; for (let i = 0; i < n; i++) { const m = this.mix[i], c = m.c, w = m.w; if (m.own || !c?.analysed || !(c.stride > 0)) continue; W += w; for (let s = 0; s < 2; s++) { const h = s * .5; let a = c.landAt[s] - h, b = c.liftAt[s] - h - .5; a -= Math.round(a); b -= Math.round(b); o[s * 2] += a * w; o[s * 2 + 1] += b * w; } } if (W > 0) for (let s = 0; s < 2; s++) { o[s * 2] = o[s * 2] / W + s * .5; o[s * 2 + 1] = o[s * 2 + 1] / W + s * .5 + .5; } o[4] = W; }
  /** walk ↔ run: the foot that came down last stays down and goes on from the same part of its step */
  private rephase() { const A = BT, B = BU; this.beats(B, this.mixN); if (!(A[4] > 0) || !(B[4] > 0)) return; const p = this.phase - Math.floor(this.phase), f = (x: number) => x - Math.floor(x), s = f(p - A[0]) <= f(p - A[2]) ? 0 : 1, a = A[s * 2], b = B[s * 2], t = f(p - a), la = A[s * 2 + 1] - a, lb = B[s * 2 + 1] - b, q = t < la ? t / la * lb : lb + (t - la) / (1 - la) * (1 - lb); let d = b + q - p; d -= Math.round(d); this.phase = Math.max(0, this.phase + d); }
  /** coming to a halt: cycles per second with which the foot in the air is down when the body stands, or with which nobody takes off again; −1 = goes on as usual */
  private lastStep(cad: number): number {
    this.settle = false; if (this.along > -2) return -1; const ts = this.spd / -this.along, A = this.feet; this.settle = ts < .2; if (ts > .34 || !A[0].valid || !A[1].valid) return -1; const ph = this.phase - Math.floor(this.phase); let c = -1, up = false;
    for (let s = 0; s < 2; s++) if (!A[s].planted && !A[s].step) { up = true; let d = this.landAt[s] - ph; d -= Math.floor(d); if (d < .75) c = Math.max(c, clamp(d / (ts + .012), cad * .8, 2.6)); }
    return c >= 0 ? c : up || ts < .2 ? Math.min(cad, .25) : -1;
  }
  /** sample times of the mix, `back` seconds ago */
  private times(back: number) { for (let i = 0; i < this.mixN; i++) { const m = this.mix[i], c = m.c; if (m.own) { m.t = m.t0 - back * m.r; if (!c.loop) m.t = Math.max(0, m.t); } else if (this.moving) { const x = (this.phase - back * this.cad - c.ph0) / c.cyc; m.t = (x - Math.floor(x)) * c.dur; } else m.t = Math.max(0, this.idleT - back); } }
  private startPhase(rel: number) { const A = this.feet[0], B = this.feet[1]; let left = this.rng.bool(); if (A.valid && B.valid && A.planted !== B.planted) { this.phase = Math.floor(this.phase) + (A.planted ? .27 : .77); return; } if (A.valid && B.valid) { const s = Math.sin(this.vyaw + rel), c = Math.cos(this.vyaw + rel), d = (A.bx - B.bx) * s + (A.bz - B.bz) * c; if (Math.abs(d) > .05) left = d < 0; else if (Math.abs(Math.sin(rel)) > .35) left = Math.sin(rel) > 0; } this.phase = Math.floor(this.phase) + (left ? .75 : .25); }
  nextIdle(first: boolean) { const g = this.g, L = this.lib; let c: Clip | null = null; if (this.gait.style === 'drunk' && g.drunkIdle.length) c = this.rng.pick(g.drunkIdle); else if (!first && g.fidget.length && this.rng.bool(.16)) c = this.rng.pick(g.fidget); if (!c || !L.ready(c)) { const l = g.idle.length; c = l ? g.idle[this.rng.int(0, l - 1)] : null; for (let i = 0; c && !L.ready(c) && i < l; i++) c = g.idle[i]; } if (!c || !L.open(c)) return; L.analyse(c); /* half of all stances are mirrored: twice as many ways to stand */ const flip = !c.tags.has('prop') && !c.tags.has('fidget') && this.rng.bool(); if (c !== this.idleC || flip !== this.idleFlip) { if (!first && this.idleC) this.blend(.7); this.idleFlip = flip; this.idleC = c; this.idleT = c.tags.has('fidget') ? 0 : this.rng.next() * c.dur; } const n = c.tags.has('fidget') ? 1 : Math.max(1, Math.round(this.rng.range(8, 20) / c.dur)); this.idleLeft = c.dur * n - (this.idleT % c.dur); }

  // ================================================================ pose
  /** clips → LQ (local rotations of n joints) and PEL */
  private base(n: number, back: number) {
    A0.fill(0, 0, n * 4); P0[0] = P0[1] = P0[2] = 0; const a = this.act, lib = this.lib, ph = this.cls.pelvisH; const low = a ? a.w * a.low * a.weight : 0;
    if (low < .999) { if (back) this.times(back); for (let i = 0; i < this.mixN; i++) { const m = this.mix[i]; lib.add(m.c, m.t, m.w, A0, n, P0, ph / SK.classes[m.c.cls].pelvisH, null, m.flip); } if (back) this.times(0); normalisePose(A0, n, this.cls.r); }
    if (a) { const pk = ph / SK.classes[a.c.cls].pelvisH, t = a.t - back * a.speed; if (low >= .999) { lib.add(a.c, t, 1, A0, n, P0, pk, null, a.flip); normalisePose(A0, n, this.cls.r); } else { A1.fill(0, 0, n * 4); V[0] = V[1] = V[2] = 0; lib.add(a.c, t, 1, A1, n, V, pk, null, a.flip); normalisePose(A1, n, this.cls.r); const M = a.mask, w = a.w * a.weight; for (let j = 0; j < n; j++) nl(A0, A1, j, Math.max(low, M[j] * w)); for (let i = 0; i < 3; i++) P0[i] += (V[i] - P0[i]) * low; } }
    LQ.set(n === NBODY ? A0 : A0.subarray(0, n * 4)); PEL[0] = P0[0]; PEL[1] = P0[1]; PEL[2] = P0[2];
  }
  private inertia(n: number, dt: number) {
    const X = this.io, P = this.ip; if (this.ihalf > 0 && this.pn >= 1) { // capture the difference to what was on screen
      const D1 = A1, y0 = GLIDE / this.ihalf; D1.set(LQ.subarray(0, NBODY * 4)); const e0 = PEL[0], e1 = PEL[1], e2 = PEL[2]; this.base(n, dt); const p1 = this.p1, p0 = this.p0, idt = dt > 1e-4 ? 1 / dt : 0, pdt = this.pn > 1 && this.pdt > 1e-4 ? 1 / this.pdt : 0;
      for (let j = 0; j < n; j++) { const q = j * 4, o = j * 9; dq(V, 0, p1, q, LQ, q); dq(V, 3, p1, q, p0, q); dq(V, 6, D1, q, LQ, q); for (let a = 0; a < 3; a++) { const v = clamp(V[3 + a] * pdt - V[6 + a] * idt, -9, 9); X[o + a] = V[a]; X[o + 3 + a] = v; X[o + 6 + a] = -v * y0; } } const b = NBODY * 4; E3[0] = e0; E3[1] = e1; E3[2] = e2; for (let a = 0; a < 3; a++) { P[a] = p1[b + a] - PEL[a]; P[a + 3] = clamp((p1[b + a] - p0[b + a]) * pdt - (E3[a] - PEL[a]) * idt, -2.5, 2.5); P[a + 6] = -P[a + 3] * y0; }
      LQ.set(D1.subarray(0, NBODY * 4)); PEL[0] = e0; PEL[1] = e1; PEL[2] = e2; this.itime = this.ihalf * 9; this.ihalfOn = this.ihalf; } this.ihalf = 0;
    if (this.itime > 0) { this.itime -= dt; const y = GLIDE / this.ihalfOn, E = Math.exp(-y * dt); for (let j = 0; j < n; j++) { const o = j * 9; let x = 0, yy = 0, z = 0; for (let a = 0; a < 3; a++) glide3(X, o + a, y, E, dt); x = X[o]; yy = X[o + 1]; z = X[o + 2]; const q = j * 4, a2 = x * x + yy * yy + z * z; if (a2 > 1e-10) { const a = Math.sqrt(a2), s = Math.sin(a * .5) / a, bx = LQ[q], by = LQ[q + 1], bz = LQ[q + 2], bw = LQ[q + 3], ax = x * s, ay = yy * s, az = z * s, aw = Math.cos(a * .5); LQ[q] = aw * bx + ax * bw + ay * bz - az * by; LQ[q + 1] = aw * by - ax * bz + ay * bw + az * bx; LQ[q + 2] = aw * bz + ax * by - ay * bx + az * bw; LQ[q + 3] = aw * bw - ax * bx - ay * by - az * bz; } }
      for (let a = 0; a < 3; a++) { glide3(P, a, y, E, dt); PEL[a] += P[a]; } }
    const t = this.p0; this.p0 = this.p1; this.p1 = t; t.set(LQ.subarray(0, NBODY * 4)); t[NBODY * 4] = PEL[0]; t[NBODY * 4 + 1] = PEL[1]; t[NBODY * 4 + 2] = PEL[2]; this.pdt = dt; this.pn = Math.min(2, this.pn + 1);
  }
  private ihalfOn = .1;
  /** full evaluation. n = joints wanted (26, 54, 64); fine = feet on ground, look-at, face */
  evaluate(dt: number, n: number, fine: boolean, back = 0) {
    if (this.rag) { poseRag(this, n, dt); this.nEval = n; return; } const cls = this.cls, nb = Math.min(n, NBODY), wp = this.wp, wq = this.wq, seat = !!this.seat; this.edt = dt; if (fine && dt > 0) { if (this.nEval >= 22) { this.op.set(wp); this.oq.set(wq); const r = this.or; r[0] = this.rx; r[1] = this.ry; r[2] = this.rz; qCopy(r, 4, this.rootQ, 0); this.odt = dt; } } else if (!fine) this.odt = 0;
    this.base(nb, back); if (fine || this.itime > 0) this.inertia(nb, dt); else { this.pn = 0; this.ihalf = 0; } this.asked = false;
    for (const l of this.layers) { const w = smoothW(l.w) * l.weight; if (w <= 0) continue; A1.fill(0, 0, nb * 4); this.lib.add(l.c, l.t, 1, A1, nb, null, 1, l.mask, l.flip); normalisePose(A1, nb, cls.r); const M = l.mask; for (let j = 0; j < nb; j++) if (M[j] > 0) nl(LQ, A1, j, M[j] * w); }
    LT.set(cls.t); if (seat || this.airborne) this.leaning = false; else this.lean(fine); LT[0] = PEL[0]; LT[1] = PEL[1]; LT[2] = PEL[2]; fk(LQ, LT, wp, wq, 22); this.chair();
    this.root(); this.stride();
    CON.fill(0); if (!this.airborne) { const a = this.act, low = a ? a.w * a.low : 0; if (low < 1) for (let i = 0; i < this.mixN; i++) this.lib.contactAt(this.mix[i].c, this.mix[i].t, this.mix[i].w * (1 - low), CON, this.mix[i].flip); if (a && low > 0) this.lib.contactAt(a.c, a.t, low, CON, a.flip); }
    if (fine && !this.free && !this.airborne && !this.svc.noFeet) { if (this.moving) this.gaitData(); solveFeet(this, dt, CON); this.onStairs(dt); } else { if (this.feet[0].valid) this.feet[0].valid = this.feet[1].valid = false; if (seat) seatLegs(this, fine); else { this.dip(dt); plainLegs(this); } } if (this.ikFootL || this.ikFootR || this.fk[0] + this.fk[1] > 0) { if (fine) aimFeet(this, dt); else this.fk.fill(0); } this.svc.upper?.(this, dt, fine);
    twist(LQ, cls, SK.foreShare); refk(LQ, LT, wp, wq, TW); if (n > NCORE) refk(LQ, LT, wp, wq, FING); if (n > NBODY) { this.svc.face(this, dt); refk(LQ, LT, wp, wq, FACE); } this.nEval = n;
  }
  /** hips at the height of the real seat */
  private chair() {
    this.seatDy = 0; const a = this.act; if (this.seat || !a || a.low < .5 || !a.c.tags.has('sit') || a.c.tags.has('ground')) { this.sitK = 0; return; } const c = a.c, sy = c.meta.seatY ?? c.seat?.[3] ?? .5; if (sy < .3) { this.sitK = 0; return; } const k = this.cls.pelvisH / SK.classes[c.cls].pelvisH, up = SK.classes[c.cls].pelvisH * .95 * k, dn = (c.seat && c.seat[1] > .3 ? c.seat[1] : sy + .09) * k, s = sat((up - PEL[1]) / Math.max(.1, up - dn)); this.sitK = s; const dy = ((this.seatH ?? .45) / this.scale - sy * k) * s * a.w; if (Math.abs(dy) < .002) return; this.seatDy = dy; const wp = this.wp; for (let j = 0; j < 22; j++) wp[j * 3 + 1] += dy;
  }
  /** pelvis spring without a foot solver (falls, far away) */
  private dip(dt: number) { const P = this.pelv; if (P[0] === 0 && P[1] === 0) return; springStep(P, 0, .08, dt); if (Math.abs(P[0]) < 1e-3 && Math.abs(P[1]) < 1e-2) P[0] = P[1] = 0; }
  private pushing = false
  // Input can reach the display between 60 Hz physics steps. Transfer
  // weight towards the first step immediately. Only excite the existing
  // lean spring, never move the capsule, camera, or a scripted performer.
  private pushOff() {
    const p = this.ctx.player as any, input = p?.intent
    const held = p?.ent === this && p.state === p.foot && input?.mag > .08 && !input.scripted
    if (held && !this.pushing && p.grounded && !this.act && !p.locked && !p.aiming && this.spd < .45) {
      const angle = input.yaw - this.vyaw
      this.leanS[1] += .68 * input.mag * Math.cos(angle)
      this.leanS[3] += .56 * input.mag * Math.sin(angle)
    }
    this.pushing = held
  }
  /** whole-body lean from acceleration, turning and slope */
  private lean(fine: boolean) {
    if (this.kind === 'player' && fine && this.edt > 0) this.pushOff()
    const cy = Math.cos(this.vyaw), sy = Math.sin(this.vyaw), ax = this.acc[0], az = this.acc[1], left = ax * cy - az * sy, fwd = ax * sy + az * cy; const L = this.leanS; const sl = this.moving && this.spd > .3 ? clamp(this.climb / this.spd, -.6, .6) : 0; this.slope += (sl - this.slope) * hl(this.edt, .187); const up = this.slope * (1 - Math.abs(this.stairs)); const fast = this.moving ? smooth(1.2, 3.2, this.spd) : 0, wantP = this.moving ? clamp((fwd > 0 ? fwd * .042 : fwd * .02) + (up > 0 ? up * .42 : up * .2), -.16, .36) : clamp(fwd * .018, -.09, .05), wantR = clamp(left * (.028 + .008 * fast), -.2 - .1 * fast, .2 + .1 * fast); const D = this.edt; L[0] -= wantP; springStep(L, 0, .085, D); L[0] += wantP; L[2] -= wantR; springStep(L, 2, .085, D); L[2] += wantR; if (fine) { /* pushing off, braking and turning go from bent knees */ const B = this.brace, w = this.moving ? Math.min(.075, Math.max(0, Math.hypot(fwd > 0 ? fwd * .55 : fwd, left) - 1.5) * .0075) * this.cls.leg / .9 * (1 - this.crouch) : 0; if (w > 0 || B[0] !== 0) { B[0] -= w; springStep(B, 0, w > B[0] + w ? .06 : .13, D); B[0] += w; if (w === 0 && Math.abs(B[0]) < 5e-4) B[0] = B[1] = 0; } } this.leaning = Math.abs(L[0]) + Math.abs(L[2]) >= .002; if (!this.leaning) return;
    // about the ground point: forward = +rotation about X, left = -rotation about Z
    qPreAxis(LQ, 0, 1, 0, 0, L[0]); qPreAxis(LQ, 0, 0, 0, 1, -L[2]); qSet(T0, 0, 0, 0, 0, 1); qPreAxis(T0, 0, 1, 0, 0, L[0]); qPreAxis(T0, 0, 0, 0, 1, -L[2]); qCopy(this.leanQ, 0, T0, 0); qRot(T0, 4, T0, 0, PEL[0], PEL[1], PEL[2]); PEL[0] = T0[4]; PEL[1] = T0[5]; PEL[2] = T0[6];
  }
  leanS = new Float32Array(4); edt = 0; leaning = false; leanQ = new Float32Array(4);
  /** shorten or lengthen the step along the travel direction: ankle shifts, the leg IK follows */
  private stride() { const wp = this.wp, O = this.so, k = this.warp - 1; if (Math.abs(k) < .01) { O[0] = O[1] = O[2] = O[3] = 0; return; } const dx = Math.sin(this.dir), dz = Math.cos(this.dir); for (let s = 0; s < 2; s++) { const F = (s ? J.foot_r : J.foot_l) * 3, a = (wp[F] * dx + wp[F + 2] * dz) * k; O[s * 2] = dx * a; O[s * 2 + 1] = dz * a; } }
  get strideOf() { return this.so; }
  /** what the clips in the mix say about landings */
  private gaitData() {
    const X = this.landXZ, A = this.landAt, U = this.sup; X.fill(0); U[0] = U[1] = 0; let W = 0, a0 = 0, a1 = 0; for (let i = 0; i < this.mixN; i++) { const m = this.mix[i], c = m.c, w = m.w, k = this.cls.leg / SK.classes[c.cls].leg; W += w; for (let s = 0; s < 2; s++) { let d = c.landAt[s] - s * .5; d -= Math.round(d); if (s) a1 += d * w; else a0 += d * w; X[s * 2] += c.landXZ[s * 2] * k * w; X[s * 2 + 1] += c.landXZ[s * 2 + 1] * k * w; if (c.sup) U[s] += this.lib.supAt(c, m.t, s) * k * w; } } if (W <= 0) return; A[0] = a0 / W; A[0] -= Math.floor(A[0]); A[1] = a1 / W + .5; A[1] -= Math.floor(A[1]);
    const dx = Math.sin(this.dir), dz = Math.cos(this.dir); for (let s = 0; s < 2; s++) { const x = X[s * 2] / W, z = X[s * 2 + 1] / W, a = (x * dx + z * dz) * (this.warp - 1); X[s * 2] = x + dx * a; X[s * 2 + 1] = z + dz * a; U[s] /= W; }
  }
  /** looks at the ground ahead: treads that keep rising or falling = a stair */
  private onStairs(dt: number) { if (!this.moving) { this.stairsT = 0; return; } if ((this.lastRise -= dt) <= 0) { this.lastRise = .09; const s = Math.sin(this.vyaw + this.dir), c = Math.cos(this.vyaw + this.dir), y = this.vis[1]; let p = NaN, n = 0, up = 0; for (let i = 0; i < 4; i++) { const d = i * .29 - .1; if (!this.ground(this.rx + s * d, y, this.rz + c * d, V)) { p = NaN; continue; } if (Math.abs(V[1]) + Math.abs(V[2]) > .08) { n = up = 0; break; } if (p === p) { const e = V[0] - p; if (Math.abs(e) > .09 && Math.abs(e) < .5) { n++; up += Math.sign(e); } } p = V[0]; } this.stairsT = n >= 2 && Math.abs(up) === n ? Math.sign(up) : n === 1 && this.stairs * up > .35 ? Math.sign(up) * .8 : 0; } this.stairs += (this.stairsT - this.stairs) * hl(dt, .1); }
  /** drawn root position and orientation */
  root() {
    if (this.rag) return; const q = this.rootQ, o = this.off, r = this.vyaw + o[3] + this.vyr * this.ua; if (this.free || this.seat) { q[0] = this.quat[0]; q[1] = this.quat[1]; q[2] = this.quat[2]; q[3] = this.quat[3]; qNorm(q, 0); } else { q[0] = 0; q[1] = Math.sin(r / 2); q[2] = 0; q[3] = Math.cos(r / 2); }
    this.rx = this.vis[0]; this.ry = this.vis[1] + this.vv * this.ua; this.rz = this.vis[2]; if (o[0] !== 0 || o[1] !== 0 || o[2] !== 0) { const s = Math.sin(this.vyaw), c = Math.cos(this.vyaw); this.rx += o[0] * c + o[2] * s; this.ry += o[1]; this.rz += -o[0] * s + o[2] * c; } if (this.seat) seatShift(this, q); else if (this.mode.pitch > .004 || this.mode.pitch < -.004) pitchRoot(this, q);
  }
  rx = 0; ry = 0; rz = 0;
  /** capsules for rays (hit.ts) */ get caps() { return this.svc.caps(this); }
  /** make sure there is a pose to look at */ posed() { if (!this.nEval) { this.evaluate(0, NCORE, false, 0); this.root(); } }
  /** ground below (x, y, z): out = height, normal x/y, normal z/y */
  ground(x: number, y: number, z: number, out: F32): boolean { return this.svc.ground(x, y, z, out, this); }
  onStep(side: number, f: Foot) { this.svc.footstep(this, side, f); }

  // ================================================================ reactions and service calls
  /** world position (and orientation) of a joint or socket */
  bonePos(name: string, out: number[], q?: number[]): number[] { return this.svc.bone(this, name, out, q); }
  attach(model: any, bone: string, pos?: V3Like, quat?: Q4Like, scale?: number): any { return this.svc.attach(this, model, bone, pos, quat, scale); }
  setVisible(v: boolean) { this.visible = v; }
  setRagdoll(on: boolean, impulse?: V3Like, bone?: string) { this.svc.ragdoll(this, on, impulse, bone); }
  /** falls with this speed (m/s): thrown off, tripped at full speed */
  setRagdollVel(v: V3Like) { this.svc.ragdoll(this, true, undefined, undefined, v); }
  /** alive again, standing where pos is */
  revive() { this.svc.revive(this); }
  damage(d: Damage) { this.svc.damage(this, d); }
  /** short springy reaction of one body part */
  flinch(bone: string | undefined, dir: V3Like, k = .5) { this.svc.flinch(this, bone, dir, k); }
  /** pushed off balance (k 0..1): trunk and arms give way, the body goes on for a moment, quick steps catch it, then it finds back to pos */
  stumble(dir: V3Like, k = .5) {
    if (this.rag || !this.alive || this.seat || this.airborne && !this.moving) return; const l = Math.hypot(dir[0], dir[2]) || 1, x = dir[0] / l, z = dir[2] / l, s = Math.sin(this.vyaw), c = Math.cos(this.vyaw), L = x * c - z * s, F = x * s + z * c, U = this.up; k = clamp(k, 0, 1); this.svc.flinch(this, 'spine2', dir, .25 + .3 * k);
    const T = U.tip, W = U.flail, v = 7 * k, n = () => (this.gait.style === 'carry' ? 0 : 6 * k) * this.rng.range(.8, 1.2); T[1] = clamp(T[1] + F * v, -8, 8); T[3] = clamp(T[3] - L * v, -8, 8); W[1] = Math.min(8, W[1] + n() * (1 - .4 * L)); W[3] = Math.min(8, W[3] + n() * (1 + .4 * L)); U.tipT = 3; this.pelv[1] -= k * 3.2; this.stepWait = 0; if (this.act?.root === 'offset') return;
    const d = this.svc.room(this, x, z, (.04 + .5 * k) * (this.kind === 'player' ? .45 : this.moving ? .7 : 1)) / PUSH; this.offV[0] = L * d; this.offV[1] = 0; this.offV[2] = F * d; this.pushT = .62;
  }
}
/** touch-down and lift-off phases before and after a change of gait */ const BT = new Float32Array(5), BU = new Float32Array(5); const CG = [0, 0, 0, 0], CARRY = [['ax', 'az'], ['bx', 'bz'], ['hx', 'hz'], ['wx', 'wz']] as const; const E3 = new Float32Array(3);
/** what follows a transition when nobody says so */
const AFTER = (n: string): string | undefined => { const m = /^[mf]_sit_down_([a-z]+)/.exec(n); return m ? `sit_${m[1] === 'table' ? 'table' : 'chair'}_idle_neutral_01` : undefined; };
/** nlerp of joint j: o → b */
function nl(o: F32, b: F32, j: number, t: number) { if (t <= 0) return; const q = j * 4; let x = o[q], y = o[q + 1], z = o[q + 2], w = o[q + 3]; const u = 1 - t, d = x * b[q] + y * b[q + 1] + z * b[q + 2] + w * b[q + 3], k = d < 0 ? -t : t; x = x * u + b[q] * k; y = y * u + b[q + 1] * k; z = z * u + b[q + 2] * k; w = w * u + b[q + 3] * k; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[q] = x * l; o[q + 1] = y * l; o[q + 2] = z * l; o[q + 3] = w * l; }
const smoothW = (w: number) => w * w * (3 - 2 * w);
/** rotation vector of a·conj(b), shortest way */
function dq(o: F32, oi: number, a: F32, ai: number, b: F32, bi: number) { const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = -b[bi], by = -b[bi + 1], bz = -b[bi + 2], bw = b[bi + 3]; let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = Math.sqrt(x * x + y * y + z * z), k = s < 1e-5 ? 2 : 2 * Math.atan2(s, w) / s; o[oi] = x * k; o[oi + 1] = y * k; o[oi + 2] = z * k; }
