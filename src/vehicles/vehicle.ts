// One vehicle: state for everybody else, coupling of the dynamics to the physics body, modes sim / rail / parked, joints, articulation, drawing record.
// Damage lives in crash.ts, lamps in lamps.ts, people in people.ts, boats and helicopters in craft.ts.
import type { Entity, V3Like, Q4Like, Damage } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Service } from './index';
import type { Model } from './models';
import type { Spec, SpawnOpt } from './types';
import { Dyn, type DynCtrl } from './dyn';
import { Stunt } from './street';
import { styleOf, dress, type Style } from './look';
import { hinge, copyM, armM, hang, type Rig } from './art';
import { Shell } from './shell';
import { hash32 } from '../core/rng';
export type Mode = 'sim' | 'rail' | 'parked';
/** a person can put these back on their wheels */
const LIGHT = new Set<string>(['trimoto', 'atv']); /** longest time for it */ const HEAVE = 3.2;
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, TAU = Math.PI * 2;
/** o = q · (x, y, z) */
const HX = [1, 0, 0], HQ = [0, 0, 0, 1], HF = [0, 0, 0], HW = [0, 0, 0], ZERO = [0, 0, 0];
export function rot(o: number[] | Float64Array, q: ArrayLike<number>, x: number, y: number, z: number) { const a = q[0], b = q[1], c = q[2], w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o; }
export function qmul(o: number[], a: ArrayLike<number>, b: ArrayLike<number>) { const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; o[0] = ax * bw + aw * bx + ay * bz - az * by; o[1] = ay * bw + aw * by + az * bx - ax * bz; o[2] = az * bw + aw * bz + ax * by - ay * bx; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; }
/** hinge, sliding panel */
export interface JointState { /** 0..1 of the travel */ v: number; w: number; /** wanted by somebody */ target: number; /** held by the lock or by a hand */ latched: boolean; /** hinges torn off */ gone: boolean; /** jammed by the crash */ jam: boolean; /** the lock is torn, it never holds again */ broken: boolean; moving: boolean; prev: number }
/** what an explosion or a hit does later */
const T1 = [0, 0, 0], T2 = [0, 0, 0], TQ = [0, 0, 0, 1], TQ2 = [0, 0, 0, 1];
export class Veh {
  // ---- entity
  readonly kind = 'vehicle' as const; id = 0; pos = [0, 0, 0]; vel = [0, 0, 0]; yaw = 0; radius = 2.4; height = 1.5; body = 0; alive = true; removed = false; faction: any = 'neutral'; name = '';
  // ---- contract
  spec: Spec; type: Spec['type']; mode: Mode = 'sim'; quat = [0, 0, 0, 1]; speed = 0; ctrl = { throttle: 0, brake: 0, steer: 0, handbrake: 0, pitch: 0, roll: 0, lift: 0 }; horn = false; siren = false; lightbar = false; headlights = 0; indicators: -1 | 0 | 1 | 2 = 0; braking = false; engineOn = false; rpm = 0; gear = 1; hp = 100; onFire = false; seats: (Entity | null)[]; wreck = false; locked = false; alarm = false; throttle = 0; load = 0; slip = 0; slipSurface = 0; ground = 1; wheelsOnGround = 4; steer = 0; odo = 0; g = 0; airspeed = 0; turbo = 0; assist = 1; extra: any = {}; radio = -1; wiper = false; rpos = [0, 0, 0]; rquat = [0, 0, 0, 1]; plate = ''; paint: number[]; dirt = 0; wear = 0;
  damageState = { engine: 1, steering: 1, cooling: 1, tyres: [] as number[] }; /** parts of the workshop, factors on the standard value: engine torque, brake torque, tyre friction, spring rate, resistance to damage */ tune: { power?: number; brake?: number; grip?: number; soft?: number; armor?: number } | null = null;
  // ---- inside
  model: Model; style: Style; seed: number; rec = -1; mat = -1; lat = -1; dyn: Dyn | null = null; joints: JointState[] = []; shell: Shell | null = null; /** wheels: suspension, steering angle, spin; previous tick and now */ ws0: Float32Array; ws1: Float32Array; ang: Float64Array; wheelGone = 0; /** > 0: stands over a gap in the ground data */ private gapT = 0; /** distance to the camera */ dist = 1e9; asleep = false; /** frames since anything moved */ calm = 0; quietT = 0; owner: any = null; /** from a parking slot */ slot = -1; touched = false; lampT = 0; startT = 0; alarmT = 0; fireT = 0; fire = 0; burn = 0; born = 0; shapeOwn: { type: 'ref'; ptr: number } | null = null; fx: any = {}; lights: any[] = []; craft: any = null; coolT = 0; dv = [0, 0, 0]; dvT = 0; lastCrash = -9; lastOther = 0; hush = 0; env = { sky: 1, day: 0, lamp: 0, t: 0 }; pullT = 0; tilt = 0; wetness = 0; standing = 0; /** what hangs loose: angles and their speeds, see art.hang */ private swing: Float32Array | null = null; private swings = false; /** 0..1: the driver of a trimoto is out of the saddle, hips back, chest over the tank */ rise = 0; /** 0..1: the passengers throw up their arms */ whee = 0; /** seconds it has been flying (trimoto only) */ aloft = 0; /** films: rise before the jump (true) or not at all (false); undefined = whenever it flies */ stand: boolean | undefined = undefined; sirenT = 0; lamp = new Float32Array(20); hands = 0; wiperA = 0; wipT = 0; /** model and numbers are final */ arrived = false; /** position was given exactly, do not settle */ placed = false; /** saved state that waits for the model */ saved: any = null; stepAt = -1; /** pose of the body changed since after() */ poseDirty = false; /** ticks left of a crush in progress */ crushing = 0; dying = false; killer: Entity | null = null; /** seconds from fire to explosion */ fuse = 9; hot = 0; leak = 0; /** acceleration, smoothed */ acc = [0, 0, 0]; lastV = [0, 0, 0]; /** velocity just before the last blow */ lastVel = [0, 0, 0]; /** per matrix: frames since it changed, value it was made from */ private still = new Uint8Array(0); private sval = new Float32Array(0); /** velocity handed to the physics engine and when */ cv = [0, 0, 0]; cvAt = -9; /** share of the last blow the contacts reported (m/s), hardest contact of the last step */ told = 0; blow = { at: -9, k: 0, p: [0, 0, 0], n: [0, 0, 0], o: null as Entity | null, ps: 0 }; trail = 0; puff: number[] = []; alarmQuiet = 0; /** parking slot it came from (position hash), 0 = none */ slotKey = 0; /** handbrake left on by the last driver */ held = false; /** aircraft with a searchlight: on, what it is pointed at (the camera ball looks there too), and what it does: place and direction of the beam */ searchlight = false; aim: V3Like | null = null; beam = { pos: [0, -900, 0], dir: [0, -1, 0] };
  private rp = [0, 0, 0]; private rq = [0, 0, 0, 1]; private rv = [0, 0, 0]; private rs = 0; private railNew = false; private pit = 0; private pitV = 0; private rol = 0; private rolV = 0; private hea = 0; private heaV = 0; private aL = 0; private aT = 0; private spd0 = 0; private railT = 9; private yaw0 = 0; private parts0: Uint32Array | null = null; private fresh = true; potholeHits = 0; private lastPitId = -1; private pitCool = 0;
  constructor(public S: Service, public vid: string, model: Model, pos: V3Like, yaw: number, o: SpawnOpt) {
    this.model = model; const s = this.spec = model.spec; this.type = s.type; this.name = s.name; this.seed = o.seed ?? hash32(Math.round(pos[0] * 10), Math.round(pos[2] * 10), S.serial); this.style = styleOf(model, { ...o, seed: this.seed }); this.paint = this.style.paint; this.plate = this.style.plate; this.dirt = this.style.dirt; this.wear = this.style.wear; this.seats = s.seats.map(() => null); this.locked = o.locked ?? false; this.saved = o.saved ?? null; this.radius = Math.hypot(s.dims[0], s.dims[2]) / 2; this.height = s.dims[1]; const n = s.wheels.length; this.ws0 = new Float32Array(n * 3); this.ws1 = new Float32Array(n * 3); this.ang = new Float64Array(n); this.damageState.tyres = s.wheels.map(() => 1);
    this.pos = [pos[0], pos[1], pos[2]]; this.yaw = yaw; if (o.quat) this.quat = [o.quat[0], o.quat[1], o.quat[2], o.quat[3]]; else this.settleQuat(yaw); this.rpos = this.pos.slice(); this.rquat = this.quat.slice(); this.mode = o.mode ?? 'sim'; const v = o.speed ?? 0; rot(this.vel, this.quat, 0, 0, v); this.speed = v; this.born = S.now; this.tilt = this.mode === 'sim' ? 0 : 1; }
  /** seat 0 is the driver, by definition */
  get driver() { return this.seats[0] ?? null; } set driver(e: Entity | null) { this.seats[0] = e; }
  get handle() { return this.body; }
  /** something is wrong that needs time to develop (smoke, fire, heat, a blow being digested) */
  ill() { return this.crushing > 0 || this.dvT > 0 || this.onFire || this.hp < 45 || this.hot > 0 || !!this.fx.kind || !!this.fx.fire; }
  // ---------------------------------------------------------------- placement
  /** upright on the slope of the ground */
  private settleQuat(yaw: number) { const w: any = this.S.ctx.world; let nx = 0, ny = 1, nz = 0; if (w?.normal && this.type !== 'boat') { const n = w.normal(this.pos[0], this.pos[2]); if (n && n[1] > .6) { nx = n[0]; ny = n[1]; nz = n[2]; } } const fx = Math.sin(yaw), fz = Math.cos(yaw); // forward projected onto the plane
    const d = (fx * nx + fz * nz) / Math.max(.3, ny); basisQ(this.quat, fx, -d, fz, nx, ny, nz); }
  /** puts the model on the ground with rays under the wheels; only used when it appears or is parked. true: every wheel stands on something, the pose is the one at rest */
  settle(): boolean { const S = this.S, P = S.P, G = S.G; if (!P || this.type === 'boat' || this.type === 'heli' || this.spec.bike) return !!this.spec.bike && !!P && this.settleBike(); const s = this.spec; let zf = 0, zr = 0, nf = 0, nr = 0, xl = 0, xr = 0, nl = 0, nx = 0; P.hv(); G.self = this.body; G.soft = true; for (const w of s.wheels) { rot(T1, this.quat, w.pos[0], 0, w.pos[2]); const d = G.cast(this.pos[0] + T1[0], this.pos[1] + T1[1] + .8, this.pos[2] + T1[2], 0, -1, 0, 2.2); if (d < 0) return false; const y = this.pos[1] + T1[1] + .8 - d; if (w.pos[2] > 0) { zf += y; nf++; } else { zr += y; nr++; } if (w.pos[0] > .05) { xl += y; nl++; } else if (w.pos[0] < -.05) { xr += y; nx++; } }
    if (!nf || !nr) return false; const L = s.wheelbase, W = Math.max(.4, s.track), pitch = Math.atan2(zf / nf - zr / nr, L), roll = nl && nx ? Math.atan2(xl / nl - xr / nx, W) : 0; if (Math.abs(pitch) > .5 || Math.abs(roll) > .5) return false; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = fz, lz = -fx; // left = (cos, 0, −sin)
    const F = [fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch)], Lx = [lx * Math.cos(roll), Math.sin(roll), lz * Math.cos(roll)]; const u = [F[1] * Lx[2] - F[2] * Lx[1], F[2] * Lx[0] - F[0] * Lx[2], F[0] * Lx[1] - F[1] * Lx[0]]; basisQ(this.quat, F[0], F[1], F[2], u[0], u[1], u[2]); this.pos[1] = (zf / nf + zr / nr) / 2; return true; }
  private settleBike(): boolean { const S = this.S, G = S.G, w = this.spec.wheels, y: number[] = []; S.P!.hv(); G.self = this.body; G.soft = true; for (const k of [w[0], w[w.length - 1]]) { const d = G.cast(this.pos[0] + Math.sin(this.yaw) * k.pos[2], this.pos[1] + .8, this.pos[2] + Math.cos(this.yaw) * k.pos[2], 0, -1, 0, 2.2); if (d < 0) return false; y.push(this.pos[1] + .8 - d); } const p = Math.atan2(y[0] - y[1], this.spec.wheelbase), lean = this.mode === 'sim' && this.driver ? 0 : this.S.leanOf(this); this.pos[1] = (y[0] + y[1]) / 2; const cy = Math.cos(this.yaw / 2), sy = Math.sin(this.yaw / 2); TQ[0] = 0; TQ[1] = sy; TQ[2] = 0; TQ[3] = cy; const cx = Math.cos(-p / 2), sx = Math.sin(-p / 2), cz = Math.cos(lean / 2), sz = Math.sin(lean / 2); TQ2[0] = sx * cz; TQ2[1] = -sx * sz; TQ2[2] = cx * sz; TQ2[3] = cx * cz; qmul(this.quat, TQ, TQ2); return true; }
  // ---------------------------------------------------------------- physics body
  /** creates the rigid body (once collision shapes exist) */
  embody(): boolean { if (this.body) return true; const S = this.S, P: any = S.P; if (!P?.n) return false; const m = this.model, sh = S.models.ensureShape(m); if (!sh) return false; const s = this.spec; const id = P.add({ shape: this.shapeOwn ?? sh, pos: this.pos, quat: this.quat, mass: s.mass, layer: LAYER.vehicle, surface: PS.metal, gravity: 0, linDamp: 0, angDamp: 0, aero: 0, friction: .32, restitution: .12, entity: this as any, vel: this.vel, ccd: false, sleep: this.mode === 'parked' ? true : undefined }); if (!id) return false; this.body = id; P.set(id, 'canSleep', false); P.set(id, 'maxSpin', 25); if (this.type === 'boat') P.set(id, 'buoyancy', 0); /* craft.ts knows the hull better */ this.writeInertia(); return true; }
  /** a two-wheeler with nobody on it is light: whoever hits it hardly feels it */
  private ridden() { return this.spec.empty > .95 || !!this.seats[0] || !!this.owner; } private wasRidden = true;
  private weigh() { const r = this.ridden(); if (r === this.wasRidden) return; this.wasRidden = r; this.S.P!.setMass(this.body, this.spec.mass * (r ? 1 : this.spec.empty)); this.writeInertia(); }
  /** the solver and the collision response use the same mass properties */
  writeInertia() { const P: any = this.S.P, id = this.body; if (!id) return; const F = P.hv(), b = P.n.body(id); if (!b) return; const m = P.U[(b + 68) >> 2] >> 2; if (!m) return; const I = this.spec.inertia, k = this.ridden() ? 1 : this.spec.empty; F[m + 8] = 1 / I[0] / k; F[m + 9] = 1 / I[1] / k; F[m + 10] = 1 / I[2] / k; F[m + 12] = F[m + 13] = F[m + 14] = 0; F[m + 15] = 1; }
  disembody() { if (this.body) { this.S.P?.remove(this.body); this.body = 0; } }
  /** new collision shape after a crash */
  reshape(hulls: number[][]) { const S = this.S, P: any = S.P; if (!P?.n) return; const sh = S.models.shapeOf(this.model, hulls, P); if (!sh) return; const old = this.shapeOwn; this.shapeOwn = sh; if (this.body) { P.n.set_shape(this.body, sh.ptr, 0); this.writeInertia(); } if (old) P.freeShape(old); }
  /** solver on top of the body */
  engage(): Dyn { let d = this.dyn; if (d) return d; d = this.dyn = new Dyn(this.spec); d.engineOn = this.engineOn; for (let i = 0; i < d.n; i++) { if (this.wheelGone >> i & 1) d.gone[i] = 1; if (this.damageState.tyres[i] <= 0) d.flat[i] = 1; d.ang[i] = this.ang[i]; d.steer = 0; } d.engineK = this.damageState.engine; d.reset(); const sp = this.vel[0] * this.fwd(0) + this.vel[1] * this.fwd(1) + this.vel[2] * this.fwd(2); if (Math.abs(sp) > .5) d.roll(sp); this.shell?.toDyn(d, this); return d; }
  fwd(k: number) { const q = this.quat; return k === 0 ? 2 * (q[0] * q[2] + q[3] * q[1]) : k === 1 ? 2 * (q[1] * q[2] - q[3] * q[0]) : 1 - 2 * (q[0] * q[0] + q[1] * q[1]); }
  upY() { const q = this.quat; return 1 - 2 * (q[0] * q[0] + q[2] * q[2]); }
  // ---------------------------------------------------------------- modes
  setMode(m: Mode, why: string) { if (this.mode === m) return; const was = this.mode; this.mode = m; this.S.ctx.events.emit('vehicleMode', { v: this, mode: m, why, was }); }
  toSim(why = 'call') { if (this.mode === 'sim' || this.removed) return; const was = this.mode; this.setMode('sim', why); if (was === 'parked') this.held = true; if (this.embody()) { const d = this.engage(); if (was === 'rail') { d.v.set(this.vel); d.roll(this.speed); d.steer = -this.rs * this.spec.steerMax; this.S.P!.setVel(this.body, this.vel, [0, (this.yaw0) / 1, 0]); for (let i = 0; i < d.n; i++) { d.s[i] = this.ws1[i * 3]; d.ang[i] = this.ang[i]; } } this.wake(); } }
  toRail() { if (this.mode === 'rail') return; this.setMode('rail', 'call'); this.rp = this.pos.slice(); this.rq = this.quat.slice(); this.rv = this.vel.slice(); this.spd0 = this.speed; this.railT = 0; }
  /** stands still from now on: handbrake, engine off */
  park(why = 'call') { this.setMode('parked', why); this.held = true; this.engineOn = false; this.ctrl.throttle = this.ctrl.brake = this.ctrl.steer = 0; this.headlights = 0; this.indicators = 0; }
  wake() { this.calm = 0; this.standing = 0; if (this.asleep) { this.asleep = false; if (this.body) this.S.P!.wake(this.body); } }
  /** rail mode, every fixed tick: the pose this vehicle shall have after the step. steer −1…1 of full lock, + = right */
  setRail(p: V3Like, q: Q4Like, vel: V3Like, steer: number) { if (this.mode !== 'rail' || this.removed) return; const r = this.rp, u = this.rq, w = this.rv; r[0] = p[0]; r[1] = p[1]; r[2] = p[2]; u[0] = q[0]; u[1] = q[1]; u[2] = q[2]; u[3] = q[3]; w[0] = vel[0]; w[1] = vel[1]; w[2] = vel[2]; this.rs = steer; this.railNew = true; this.railT = 0; if (this.craft) this.railCraft(1 / 60); else this.rail(1 / 60);
    // Kinematic traffic bypasses the physics pose readback. Keep proximity
    // queries (especially F at a taxi pickup) on the current street.
    this.S.ctx.ents.moved(this);
  }
  /** boats and aircraft on a given path: no springs, no wheels */
  private railCraft(dt: number) { const p = this.pos, q = this.quat, v = this.rv; for (let i = 0; i < 3; i++) { p[i] = this.rp[i]; this.vel[i] = v[i]; } for (let i = 0; i < 4; i++) q[i] = this.rq[i]; const f0 = this.fwd(0), f1 = this.fwd(1), f2 = this.fwd(2); this.speed = v[0] * f0 + v[1] * f1 + v[2] * f2; this.yaw = Math.atan2(f0, f2); this.airspeed = Math.hypot(v[0], v[1], v[2]); this.steer = this.rs; this.calm = 0; this.craft.rail(this, dt); if (this.body) { this.S.P!.moveKinematic(this.body, p, q, dt); this.asleep = false; } }
  /** attitude on the springs, wheels on the road, engine speed; moves the body */
  private stunt?: Stunt;
  private rail(dt: number) {
    const s = this.spec, q = this.rq, S = this.S; const f0 = 2 * (q[0] * q[2] + q[3] * q[1]), f1 = 2 * (q[1] * q[2] - q[3] * q[0]), f2 = 1 - 2 * (q[0] * q[0] + q[1] * q[1]); const sp = this.rv[0] * f0 + this.rv[1] * f1 + this.rv[2] * f2; const yaw = Math.atan2(f0, f2); let dy = yaw - this.yaw; if (dy > Math.PI) dy -= TAU; else if (dy < -Math.PI) dy += TAU; const yr = clamp(dy / dt, -3, 3); this.yaw0 = yr; const al = clamp((sp - this.spd0) / dt, -12, 9), at = clamp(sp * yr, -9, 9); this.spd0 = sp; this.aL += (al - this.aL) * .25; this.aT += (at - this.aT) * .3;
    // body attitude: dive, squat and roll as second-order springs, a little heave from the road
    const L = s.wheelbase, h = s.cg[1], stiff = (TAU * s.susp.f) ** 2, dam = 2 * .42 * TAU * s.susp.f; const pt = -this.aL * h / (L * L * stiff) * 2.3, rt = this.aT * Math.min(.022, s.susp.roll / 9.81); const near = this.dist < 60;
    this.pitV += (stiff * (pt - this.pit) - dam * this.pitV) * dt; this.pit += this.pitV * dt; this.rolV += (stiff * (-rt - this.rol) - dam * this.rolV) * dt; this.rol += this.rolV * dt; if (near) { const px = this.rp[0], pz = this.rp[2], av = Math.min(1, Math.abs(sp) / 9); const road = (Math.sin(px * .83 + pz * 1.31 + this.style.seed * 9) + Math.sin(px * 2.1 - pz * 1.7) * .6 + Math.sin(px * 4.7 + pz * 3.9) * .25) * .0065 * av; this.heaV += (stiff * (road - this.hea) - dam * this.heaV) * dt; this.hea += this.heaV * dt; const n2 = (Math.sin(px * 1.9 + pz * 2.7) + Math.sin(px * 3.3 - pz * 1.1)) * .0016 * av; this.rolV += n2 * stiff * dt; const pits = (S.ctx.world as any)?.potholes; if (pits?.active && Math.abs(sp) > 2.5) { const tr = Math.max(.35, s.track * .5); for (const sd of [-1, 1]) { const h = pits.sample(px + f2 * sd * tr, this.rp[1], pz - f0 * sd * tr); if (h && h.depth > .012) { this.heaV -= clamp(h.depth * 11, 0, .8) * dt * 18; this.rolV += sd * clamp(h.depth * 8, 0, .6) * dt * 16; } } } } else this.hea *= .9;
    const n = s.wheels.length, bike = s.bike; let lean = 0; if (bike) { lean = Math.atan(clamp(this.aT, -7, 7) / 9.81); this.tilt += (lean - this.tilt) * Math.min(1, dt * 6); lean = -this.tilt; }
    this.ws0.set(this.ws1); const del = -this.rs * s.steerMax; for (let i = 0; i < n; i++) { const w = s.wheels[i], k = i * 3; this.ws1[k] = bike ? -(this.hea - w.pos[2] * this.pit) * .5 : clamp(-(this.hea + w.pos[0] * this.rol - w.pos[2] * this.pit), -s.susp.dn, s.susp.up); this.ws1[k + 1] += clamp(del * w.steer - this.ws1[k + 1], -.05, .05); this.ang[i] += sp / w.r * dt; this.ws1[k + 2] = 0; }
    const lift = s.cls === 'moto' && this.engineOn && this.driver && !this.extra.box && !/delivery|box/.test(this.vid)
      ? (this.stunt ??= new Stunt()).step(dt, sp, this.rs, this.aL < -1.5 || Math.abs(this.aT) > 1.6, this.style.seed) : 0;
    const cp = Math.cos((this.pit - lift) / 2), spn = Math.sin((this.pit - lift) / 2), a = bike ? lean : this.rol, cr = Math.cos(a / 2), sr = Math.sin(a / 2); TQ[0] = spn * cr; TQ[1] = -spn * sr; TQ[2] = cp * sr; TQ[3] = cp * cr; qmul(this.quat, q, TQ); const p = this.pos; p[0] = this.rp[0]; p[1] = this.rp[1] + this.hea; p[2] = this.rp[2]; this.vel[0] = this.rv[0]; this.vel[1] = this.rv[1]; this.vel[2] = this.rv[2]; this.yaw = yaw; this.speed = sp; this.steer = clamp(this.rs, -1, 1); this.odo += Math.abs(sp) * dt; this.g = this.aL; this.calm = Math.abs(sp) < .02 && Math.abs(this.pitV) < .002 && Math.abs(this.rolV) < .002 ? this.calm + 1 : 0;
    if (lift) {
      const rear = s.wheels[1], sn = Math.sin(lift), d = 1 - Math.cos(lift);
      const dz = rear.r * sn + rear.pos[2] * d;
      p[0] += f0 * dz;
      p[1] += rear.r * d - rear.pos[2] * sn + f1 * dz;
      p[2] += f2 * dz;
    }
    // engine as heard: automatic gearbox by speed and load
    const av = Math.abs(sp), E = s.engine; const F = s.mass * (Math.max(-2, this.aL) + .14) + .6 * s.cdA * av * av, Fm = s.mass * Math.max(1.2, 27 / Math.max(4, s.accel)); this.throttle += (clamp(this.engineOn ? (av < .1 && this.aL < .1 ? 0 : F / Fm) : 0, 0, 1) - this.throttle) * .15; this.load = this.throttle; const rd = s.wheels[0].r; let g = this.gear < 1 ? 1 : this.gear; const up = E.idle + (E.redline - E.idle) * (.30 + .5 * this.throttle), dn = E.idle + (E.redline - E.idle) * (.09 + .28 * this.throttle); const R = (k: number) => av / rd * s.gears[k - 1] * s.final * 9.5493; if (g < s.gears.length && R(g) > up) g++; else if (g > 1 && R(g) < dn) g--; this.gear = sp < -.3 ? -1 : g; const want = this.engineOn ? Math.max(E.idle, sp < -.3 ? av / rd * s.reverse * s.final * 9.5493 : R(g)) : 0; this.rpm += (want - this.rpm) * .2; this.slip = 0; this.wheelsOnGround = lift > .06 ? 1 : n; this.ground = PS.asphalt; this.airspeed = av;
    if (this.body) { S.P!.moveKinematic(this.body, p, this.quat, dt); this.asleep = false; } }
  // ---------------------------------------------------------------- fixed tick
  /** brings the state of the body into the solver and the public fields */
  read(d: Dyn) { const P: any = this.S.P, F = P.F, b = P.n.body(this.body), o = b >> 2, m = P.U[(b + 68) >> 2] >> 2; d.p[0] = F[o]; d.p[1] = F[o + 1]; d.p[2] = F[o + 2]; d.q[0] = F[o + 4]; d.q[1] = F[o + 5]; d.q[2] = F[o + 6]; d.q[3] = F[o + 7]; d.v[0] = F[m]; d.v[1] = F[m + 1]; d.v[2] = F[m + 2]; d.w[0] = F[m + 4]; d.w[1] = F[m + 5]; d.w[2] = F[m + 6]; }
  write(d: Dyn) { this.S.P!.n.vel_set(this.body, d.v[0], d.v[1], d.v[2], 1, d.w[0], d.w[1], d.w[2]); this.cv[0] = d.v[0]; this.cv[1] = d.v[1]; this.cv[2] = d.v[2]; this.cvAt = this.S.tick; }
  private c: DynCtrl = { throttle: 0, brake: 0, steer: 0, handbrake: 0, roll: 0 };
  /** what the pedals really do: people, nobody, dead engine */
  private pedals(dt: number): DynCtrl {
    const c = this.c, u = this.ctrl, dr = this.seats[0]; const can = this.hp > 0 && !this.wreck; c.throttle = u.throttle; c.brake = u.brake; c.steer = u.steer; c.handbrake = u.handbrake; c.roll = u.roll; c.pull = dr && can && this.mode === "sim" ? -u.pitch : 0;
    if (this.mode === 'parked') { c.throttle = c.steer = 0; c.brake = 0; c.handbrake = 1; this.held = true; if (this.spec.bike) c.brake = 1; return c; } if (dr || this.owner) { if (Math.abs(u.throttle) > .02) this.held = false; }
    if (!dr && !this.owner) { c.throttle = 0; c.steer = 0; c.brake = this.held ? 0 : Math.abs(this.speed) < 1.5 ? 1 : .12; c.handbrake = this.held || u.handbrake > .5 || Math.abs(this.speed) < .6 ? 1 : 0; if (this.spec.bike && this.held) c.brake = 1; }
    else if (dr && !this.engineOn && Math.abs(c.throttle) > .05 && can && !this.spec.engine.ev && this.type !== 'bicycle') { this.startT += dt; if (this.startT > (this.damageState.engine < .5 ? 1.6 : .55)) { this.engineOn = true; this.startT = 0; } } else this.startT = 0;
    if (this.type === 'bicycle' && this.spec.engine.ev === false) this.engineOn = !!dr; else if (this.spec.engine.ev && dr && can && Math.abs(c.throttle) > .02) this.engineOn = true;
    if (!can) { this.engineOn = false; c.throttle = 0; } return c; }
  /** simulation up to the new velocity; crash.ts may change it before commit() */
  step(dt: number, wet: number): boolean {
    const S = this.S, P: any = S.P; if (!this.body && !this.embody()) return false; const c = this.pedals(dt); const act = P.n.state(this.body) & 1; if (this.asleep) { if (!act && !this.wants(c)) return false; this.asleep = false; this.standing = 0; this.calm = 0; if (!act) { this.dyn?.rouse(); P.n.wake(this.body); } }
    if (this.spec.empty < .95) this.weigh(); const d = this.engage(); this.read(d); if (this.cvAt === S.tick - 1) S.crash.felt(this, d.v[0] - this.cv[0], d.v[1] - this.cv[1], d.v[2] - this.cv[2]); else this.told = 0; d.engineOn = this.engineOn; d.assist = this.assist; d.wet = wet * this.env.sky; d.rider = !this.spec.bike || !!this.seats[0] || !!this.owner; if (!d.rider) d.prop = S.leanOf(this); const U = this.tune; d.brakeK = (this.damageState.steering > .1 ? 1 : .6) * (U ? U.brake ?? 1 : 1); d.engineK = this.damageState.engine * (U ? U.power ?? 1 : 1); d.gripK = U ? U.grip ?? 1 : 1; if (U && d.springK !== (U.soft ?? 1)) { d.springK = U.soft ?? 1; d.setup(); } const main = this.seats[0]?.kind === 'player' || S.focus === this; d.quality = main ? 5 : this.dist < 60 ? 3 : 1; d.sub = main ? 8 : this.dist < 30 || Math.abs(this.speed) > 22 || this.spec.bike ? 6 : 4;
    const G = S.G; P.hv(); G.self = this.body; G.soft = this.gapT > 0 || S.soft(this.pos); G.beginVehicle(); d.maxLoad = 0; if (this.craft) this.craft.step(this, d, dt, c); else d.step(dt, G, c); this.ws0.set(this.ws1); let any = 0; for (let i = 0; i < d.n; i++) { const k = i * 3; this.ws1[k] = d.gone[i] ? 0 : d.s[i]; this.ws1[k + 1] = d.delta[i]; this.ang[i] = d.ang[i]; if (d.hit[i] && d.N[i] > 0) any++; }
    this.potholeReaction(d, G, dt, wet, main);
    if (d.fallen) { d.fallen = false; if (this.spec.bike && this.seats[0]) S.people.throwRiders(this, Math.max(2.5, Math.abs(d.speed) * .32)); }
    if (this.heave > 0) this.heaved(d, dt); else if (this.spec.cls === 'trimoto') { /* the saddle is open: whoever drives falls off, the bench stays full */ if (this.upY() > .7) this.spilt = false; else if (!this.spilt && this.upY() < .42 && this.seats[0]) { this.spilt = true; S.people.throwRiders(this, Math.max(2.5, Math.abs(d.speed) * .32), 1); } }
    if (this.gapT > 0) this.gapT -= dt; if ((any < d.n || this.gapT > 0) && (S.tick + this.id) % 6 === 0 && this.gap(d)) return false;
    // what the car stands on feels the load
    for (let i = 0; i < d.n; i++) { const id = d.gb[i]; if (!d.hit[i] || !id || d.N[i] <= 0 || P.layerOf(id) === LAYER.world || P.layerOf(id) === LAYER.vehicle && !act) continue; const m = P.mass(id); if (!(m < 1e5)) continue; const N = Math.min(d.N[i] * dt, m * 3), fx = d.Fx[i] * dt, k = i * 3, lim = Math.min(1, N / Math.max(1, d.N[i] * dt)); T1[0] = -d.cn[k] * N - d.R[2] * fx * lim; T1[1] = -d.cn[k + 1] * N - d.R[5] * fx * lim; T1[2] = -d.cn[k + 2] * N - d.R[8] * fx * lim; T2[0] = d.cx[i]; T2[1] = d.cy[i]; T2[2] = d.cz[i]; P.impulse(id, T1, T2); }
    this.telemetry(d, dt, any); return true; }
  private potholeReaction(d: Dyn, G: any, dt: number, wet: number, main: boolean) {
    if (this.pitCool > 0) this.pitCool -= dt;
    if (this.craft || G.hitPitId < 0 || G.hitPitDepth <= .012 || Math.abs(d.speed) < 2.5) return;
    if (this.pitCool > 0 && G.hitPitId === this.lastPitId) return;
    this.lastPitId = G.hitPitId; this.pitCool = .28; this.potholeHits++;
    const k = clamp((Math.abs(d.speed) / 18) * (G.hitPitDepth / .055), .22, 1), ctx = this.S.ctx;
    ctx.audio?.play?.('bump', { pos: G.hitPitPos, gain: .35 + k * .45, pitch: .78 + (1 - k) * .22 });
    if (k > .55) ctx.audio?.play?.('hit_concrete', { pos: G.hitPitPos, gain: .18 * k, pitch: .84 });
    if (main) ctx.camera?.shake?.(.06 + k * .14, .2);
    if (wet < .2 && Math.abs(d.speed) > 7) ctx.fx?.burst?.('dust_impact', G.hitPitPos, { n: 4, scale: .45 + k * .35 });
    ctx.events?.emit?.('vehiclePothole', { v: this, pitId: G.hitPitId, depth: G.hitPitDepth, speed: d.speed, pos: G.hitPitPos.slice() });
  }
  /** Give unsupported tyres a temporary surface over gaps in the streamed
   * terrain. In a tunnel one wheel may miss the mesh beside a wall while the
   * cabin is fully supported, dozens of metres below the height map. */
  private gap(d: Dyn) {
    const S = this.S, p = this.pos;
    let fallen = false, supported = false;
    for (let i = 0; i < d.n; i++) {
      if (d.gone[i]) continue;
      if (d.hit[i] && d.gb[i]) { supported = true; continue; }
      const w = this.spec.wheels[i];
      rot(T1, this.quat, w.pos[0], 0, w.pos[2]);
      T1[0] += p[0]; T1[1] += p[1]; T1[2] += p[2];
      const h = S.hollow(T1);
      if (!h) supported = true;
      else if (h === 1) this.gapT = 1;
      else fallen = true;
    }
    if (!fallen || supported || S.hollow(p) !== 2) return false;
    this.gapT = 1;
    this.teleport([p[0], S.ctx.world!.groundY(p[0], p[2]) + .1, p[2]], this.yaw);
    return true;
  }
  /** lies on its side and is light enough for a person to put back on its wheels */
  toppled() { return LIGHT.has(this.spec.cls) && !this.wreck && !this.onFire && this.upY() < .6 && Math.abs(this.vel[1]) < .6 && Math.hypot(this.vel[0], this.vel[2]) < 1; }
  /** seconds left for the heave */ heave = 0; /** the driver has already fallen off */ private spilt = false;
  /** somebody heaves it back on its wheels, over the wheels it lies next to. false: nothing to do */
  upright(): boolean { if (this.heave > 0 || !this.toppled() || !this.body && !this.embody()) return false; this.toSim('upright'); this.heave = HEAVE; this.asleep = false; this.standing = 0; this.calm = 0; this.touched = true; this.dyn?.rouse(); this.S.P!.wake(this.body); return true; }
  /** turns about the lower wheels at a pace a person could manage, then leaves the rest to the springs */
  private heaved(d: Dyn, dt: number) {
    this.heave -= dt; const R = d.R, uy = R[4], a = Math.atan2(Math.hypot(R[1], R[7]), uy); if (a < .16 || this.heave <= 0) { this.heave = 0; for (let i = 0; i < 3; i++) { d.v[i] *= .3; d.w[i] *= .3; } return; }
    let x = -R[7], z = R[1], l = Math.hypot(x, z); if (l < .12) { x = R[2]; z = R[8]; l = Math.hypot(x, z) || 1; } x /= l; z /= l; /* axis: up of the vehicle towards the sky */
    /* over the edge it lies on: first the edge of the roof if it is upside down, then the wheels. Of the edges near the ground that is the one going down */
    const D = this.spec.dims, tw = Math.abs(this.spec.wheels[this.spec.wheels.length - 1].pos[0]) + .04; let lo = 1e9, best = 1e9; for (let i = 0; i < 4; i++) { rot(T1, this.quat, i & 1 ? tw : -tw, i & 2 ? D[1] : 0, 0); lo = Math.min(lo, T1[1]); } for (let i = 0; i < 4; i++) { rot(T1, this.quat, i & 1 ? tw : -tw, i & 2 ? D[1] : 0, 0); const dn = z * T1[0] - x * T1[2]; if (T1[1] < lo + .35 && dn < best) { best = dn; T2[0] = T1[0]; T2[1] = T1[1]; T2[2] = T1[2]; } }
    for (let i = 0; i < 3; i++) T2[i] += this.pos[i]; const h = this.S.P!.raycast([T2[0], T2[1] + .45, T2[2]], [0, -1, 0], 1.6, LAYER.world, this.body), gap = h ? h.dist - .45 : 0;
    const w = Math.min(2.3, .5 + (HEAVE - this.heave) * 3.2) * clamp(a / .6, .35, 1), rx = d.p[0] - T2[0], ry = d.p[1] - T2[1], rz = d.p[2] - T2[2]; d.w[0] = x * w; d.w[1] = 0; d.w[2] = z * w; d.v[0] = -z * w * ry; d.v[1] = z * w * rx - x * w * rz - clamp(gap * 3, -1.2, 1.2); d.v[2] = x * w * ry; }
  /** somebody wants to move or something about the vehicle still moves */
  private wants(c: DynCtrl) { return this.mode === 'sim' && (this.spec.bike && this.ridden() !== this.wasRidden /* somebody got off: down on the side stand */ || Math.abs(c.throttle) > .02 && this.engineOn || Math.abs(c.steer - this.steer) > .05 && !!this.seats[0]) || this.spec.type === 'heli' && this.engineOn || this.type === 'boat' && this.dist < 160; }
  /** velocities back to the body, sleep when nothing moves */
  commit(d: Dyn) {
    if (!this.craft && d.still(this.c) && !this.onFire && (d.contacts || !this.S.ctx.env.inWater(this.pos))) { this.asleep = true; const P: any = this.S.P; P.n.vel_set(this.body, 0, 0, 0, 1, 0, 0, 0); P.n.sleep(this.body); this.vel[0] = this.vel[1] = this.vel[2] = 0; this.speed = 0; this.ws0.set(this.ws1); return; } this.write(d); }
  private telemetry(d: Dyn, dt: number, any: number) { this.speed = d.speed; this.rpm = d.rpm; this.gear = d.shift > 0 ? 0 : d.gear; this.throttle = d.thr; this.load = d.load; this.slip = d.slip; this.slipSurface = d.slipSurf; this.ground = d.ground; this.wheelsOnGround = any; this.steer = -d.steer / this.spec.steerMax; this.odo += Math.abs(d.speed) * dt; this.g = d.ax; this.airspeed = Math.hypot(d.v[0], d.v[1], d.v[2]); this.turbo += (d.thr * (d.rpm > this.spec.engine.redline * .3 ? 1 : .3) * this.spec.engine.turbo - this.turbo) * Math.min(1, dt * 3); this.braking = this.mode === 'sim' && (d.brk > .06 && (this.ctrl.brake > .05 || this.ctrl.throttle < 0 && d.speed > .8 || this.ctrl.throttle > 0 && d.speed < -.5)); }
  /** state after the physics step */
  after() { const P = this.S.P; if (!P || !this.body || this.asleep && this.calm > 3) return; if (this.mode !== 'rail') { P.poseNow(this.body, this.pos, this.quat); P.vel(this.body, this.vel); const f0 = this.fwd(0), f2 = this.fwd(2); if (f0 * f0 + f2 * f2 > 1e-4) this.yaw = Math.atan2(f0, f2); } this.S.ctx.ents.moved(this as any); }
  // ---------------------------------------------------------------- frame
  /** pose for the frame being drawn */
  present(alpha: number) { const P = this.S.P; if (P && this.body) { if (this.asleep && this.calm > 2) { this.calm++; return; } P.pose(this.body, this.rpos, this.rquat); if (this.asleep || this.mode === 'parked' && this.asleep) this.calm++; } else { this.rpos[0] = this.pos[0]; this.rpos[1] = this.pos[1]; this.rpos[2] = this.pos[2]; this.rquat[0] = this.quat[0]; this.rquat[1] = this.quat[1]; this.rquat[2] = this.quat[2]; this.rquat[3] = this.quat[3]; this.calm++; } void alpha; }
  /** puts the vehicle somewhere else, at rest */
  teleport(p: V3Like, yaw?: number, q?: Q4Like) { this.pos = [p[0], p[1], p[2]]; if (yaw !== undefined) this.yaw = yaw; if (q) this.quat = [q[0], q[1], q[2], q[3]]; else { this.settleQuat(this.yaw); this.settle(); } this.vel = [0, 0, 0]; this.speed = 0; if (this.body) { const P = this.S.P!; P.setPose(this.body, this.pos, this.quat); P.setVel(this.body, [0, 0, 0], [0, 0, 0]); } if (this.dyn) { this.dyn.engineOn = this.engineOn; this.dyn.reset(); }
    this.cvAt = -9; this.told = this.g = 0; this.acc.fill(0); this.lastVel.fill(0);
    this.gear = 1; this.rpm = this.engineOn ? this.spec.engine.idle : 0;
    this.steer = this.throttle = this.load = this.airspeed = 0;
    this.braking = false;
    if (this.mode === 'rail') {
      this.rp = this.pos.slice(); this.rq = this.quat.slice(); this.rv.fill(0);
      this.rs = this.railT = this.spd0 = this.aL = this.aT = 0;
      this.yaw0 = 0;
      this.pit = this.pitV = this.rol = this.rolV = this.hea = this.heaV = 0;
    }
    this.calm = 0; this.asleep = false; this.poseDirty = true; this.rpos = this.pos.slice(); this.rquat = this.quat.slice(); this.lastV = [0, 0, 0]; this.dvT = 0; if (this.rec >= 0) this.S.R.setPose(this.rec, this.rpos, this.rquat, true); this.S.ctx.ents.moved(this as any); }
  /** creates the drawing record as soon as the model is there */
  show() { const R = this.S.R, m = this.model; if (this.rec >= 0 || !m.mesh || !m.looks.length) return; const look = m.looks[Math.min(m.looks.length - 1, this.style.livery)]; const i = R.add(look, false); if (i < 0) return; this.rec = i; dress(R, i, this.style); R.setPose(i, this.rpos, this.rquat, true); if (!this.joints.length) this.joints = m.rig!.jointArt.map(() => ({ v: 0, w: 0, target: 0, latched: true, gone: false, jam: false, broken: false, moving: false, prev: 0 })); this.calm = 0; this.fresh = true; if (this.shell) this.shell.restore(this); this.mask(); this.S.dressed(this); }
  hide() { const R = this.S.R; if (this.mat >= 0) { R.matFreeSlot(this.rec, this.mat); this.mat = -1; } if (this.rec >= 0) { R.remove(this.rec); this.rec = -1; } }
  /** which parts are still on the vehicle */
  mask() { if (this.rec < 0) return; const s = this.shell; let lo = 0xffffffff, hi = 0xffffffff; if (s) { lo &= ~s.offLo; hi &= ~s.offHi; } const h = this.S.hidden(this); lo &= ~h[0]; hi &= ~h[1]; this.tail(); this.S.R.setMask(this.rec, lo >>> 0, hi >>> 0, s ? s.deadLo : 0, s ? s.deadHi : 0); }
  jointsMove(dt: number) { let any = false; const J = this.joints; for (let i = 0; i < J.length; i++) { const j = J[i]; j.prev = j.v; if (j.gone) { j.moving = false; continue; } if (j.latched && j.v > .05 && !j.moving && !this.asleep && Math.abs(this.acc[0]) + Math.abs(this.acc[2]) > 2.6 && this.model.rig!.jointArt[i].kind === 'hinge') /* an open door swings when the car pulls away */ j.latched = false; if (!j.latched) { if (this.S.freeJoint(this, i, dt)) { any = true; j.moving = true; } else if (j.moving) { j.moving = false; any = true; } continue; } const e = j.target - j.v; if (Math.abs(e) < 1e-4 && Math.abs(j.w) < 1e-3) { if (j.moving) { j.moving = false; j.v = j.target; j.w = 0; if (!j.target) j.latched = true; any = true; } continue; } j.moving = true; any = true;
      // a hand opens it briskly and slows down before the stop; closing ends in the lock
      const k = j.target > j.v ? 26 : 30, dmp = j.target > j.v ? 9.5 : 8.2; j.w += (k * e - dmp * j.w) * dt; j.w = clamp(j.w, -3.4, 2.6); j.v += j.w * dt; if (j.target === 0 && j.v <= .004) { j.v = 0; j.w = 0; j.latched = true; j.moving = false; this.S.latched(this, i); } if (j.v > 1) { j.v = 1; j.w = -j.w * .15; } } return any; }
  /** daylight that falls in through the open tail */
  private tail() { const B = this.model.rig?.rear; if (!B || !B.length || this.rec < 0) return; let o = 0; for (let i = 0; i < B.length; i++) { const j = this.joints[B[i]]; if (j) o = Math.max(o, j.gone ? 1 : j.v); } this.S.R.setOpen(this.rec, o); }
  /** joint matrices of everything that moves */
  articulate(alpha: number, dt: number) {
    const R = this.S.R, rig = this.model.rig; if (!rig || this.rec < 0) return; let open = false; for (const j of this.joints) if (j.v > .001 || j.moving) { open = true; break; } this.tail(); const spin = Math.abs(this.speed) > .05 || !this.asleep && this.mode === 'sim', near = this.dist < 95; const turned = Math.abs(this.ws1[1]) > .01; const need = near && (spin || open || turned || this.wheelGone > 0 || this.wiperA > 0 || this.swings || !!this.craft || this.shell !== null && this.shell.bent) || this.dist < 190 && this.type === 'heli';
    if (!need) { if (this.mat >= 0 && (this.dist > 115 || !open && !turned && !spin && this.calm > 40)) { R.matFreeSlot(this.rec, this.mat); this.mat = -1; } if (this.mat < 0) return; } let first = false; if (this.mat < 0) { this.mat = R.matAlloc(this.rec); if (this.mat < 0) return; first = true; } else if (this.calm > 6 && !open && !this.swings) return;
    if (rig.hangs && dt > 0) this.dangle(rig, dt);
    /* wheels of cars further away turn in bigger steps */ if (!first && !open && !this.craft && this.dist > 38 && (this.S.frameN + this.id & (this.dist > 66 ? 3 : 1))) return;
    const f = R.f, s = this.spec, W = this.ws1, W0 = this.ws0; const lerpK = this.mode === 'rail' || this.mode === 'sim' ? alpha : 1; const lock = s.column?.lock ?? 7.85; const L = rig.list; let K = this.still, X = this.sval; if (first || K.length !== L.length) { K = this.still = new Uint8Array(L.length); X = this.sval = new Float32Array(L.length); }
    const turn = this.barA(); for (let n = 0; n < L.length; n++) { const a = L[n];
      // what has not moved for two frames keeps its matrices
      let x = 1e9; switch (a.kind) { case 'hinge': case 'slide': x = this.joints[a.ref]?.v ?? 0; break; case 'wiper': x = this.wiperA; break; case 'fork': case 'column': case 'rudder': x = turn; break; case 'kick': x = this.seats[0] || Math.abs(this.speed) > .5 ? 0 : 1; break; case 'none': x = 0; } if (x !== 1e9) { x = Math.fround(x); if (!first && x === X[n] && (a.up! < 0 || K[a.up!] > 1)) { if (K[n] > 1) continue; K[n]++; } else { X[n] = x; K[n] = 0; } }
      const o = R.matAt(this.mat, a.g); if (!first) f.copyWithin(o + 12, o, o + 12); const par = a.parent >= 0 && rig.moves[a.parent] ? R.matAt(this.mat, a.parent) : -1;
      switch (a.kind) {
        case 'wheel': { const i = a.ref, k = i * 3, w = s.wheels[i]; let sz = W0[k] + (W[k] - W0[k]) * lerpK, de = W0[k + 1] + (W[k + 1] - W0[k + 1]) * lerpK; const an = this.ang[i] - (1 - lerpK) * this.speed / w.r / 60; let hx = 0, hz = 0, cam = 0; if (this.shell) { const h = this.shell.hub; hx = h[i * 4]; hz = h[i * 4 + 1]; cam = h[i * 4 + 2]; } if (rig.forked[a.g]) { de = 0; sz *= .9; } wheelM(f, o, par, w.pos, de, an % TAU, cam, hx, sz, hz); break; }
        case 'fork': hinge(f, o, par, a.axis, a.pivot, a.axis[1] >= 0 ? turn : -turn, 0, 0, 0); break;
        case 'column': hinge(f, o, par, a.axis, a.pivot, (a.axis[2] > 0 ? -1 : 1) * turn / s.steerMax * lock, 0, 0, 0); break;
        case 'hinge': case 'slide': { const j = this.joints[a.ref]; if (!j) { copyM(f, o, par); break; } const v = j.v; if (a.kind === 'hinge') hinge(f, o, par, a.axis, a.pivot, v * a.open, 0, 0, 0); else { const p = a.pop, e = p ? Math.min(1, v * 5) : 0, t = a.open * (p ? Math.max(0, v * 1.12 - .12) : v); hinge(f, o, par, a.axis, a.pivot, 0, a.axis[0] * t + (p ? p[0] * e : 0), a.axis[1] * t + (p ? p[1] * e : 0), a.axis[2] * t + (p ? p[2] * e : 0)); } break; }
        case 'wiper': hinge(f, o, par, a.axis, a.pivot, a.open * this.wiperA, 0, 0, 0); break;
        case 'rotor': case 'tail': { const sp = this.craft?.rotor ?? 0; hinge(f, o, par, a.axis, a.pivot, a.kind === 'tail' ? sp * -5.66 % TAU : sp % TAU, 0, 0, 0); break; } case 'aim': hinge(f, o, par, a.axis, a.pivot, this.craft?.look[a.ref] ?? 0, 0, 0, 0); break;
        case 'rudder': hinge(f, o, par, a.axis, a.pivot, this.steer * a.open * (a.axis[1] >= 0 ? 1 : -1), 0, 0, 0); break; case 'bucket': hinge(f, o, par, a.axis, a.pivot, a.open * (this.craft?.bucket ?? 0), 0, 0, 0); break; case 'crank': hinge(f, o, par, a.axis, a.pivot, this.crankA(), 0, 0, 0); break; case 'pedal': hinge(f, o, par, a.axis, a.pivot, -this.crankA(), 0, 0, 0); break;
        case 'kick': hinge(f, o, par, a.axis, a.pivot, this.seats[0] || Math.abs(this.speed) > .5 ? 0 : a.open, 0, 0, 0); break;
        case 'arm': { const i = a.on![0], j = a.on![a.on!.length - 1], z = (q: number) => W0[q * 3] + (W[q * 3] - W0[q * 3]) * lerpK; armM(f, o, par, a, z(i), z(j), Math.max(.2, Math.abs(s.wheels[i].pos[0] - s.wheels[j].pos[0]))); break; }
        case 'sway': { const q = a.hang!, S = this.swing; if (!S) { copyM(f, o, par); break; } const x = S[q.i * 4], z = q.free ? S[q.i * 4 + 2] : 0; if (!q.free) { hinge(f, o, par, a.axis, a.pivot, x, 0, 0, 0); break; } const l = Math.hypot(x, z); HX[0] = l > 1e-5 ? x / l : 1; HX[2] = l > 1e-5 ? z / l : 0; hinge(f, o, par, HX, a.pivot, l, 0, 0, 0); break; }
        default: copyM(f, o, par); } if (first) f.copyWithin(o + 12, o, o + 12); }
    void dt; R.matTouch(this.mat, rig.top); }
  /** tassels and the charm at the mirror: pulled by gravity, the movement of the vehicle and the headwind */
  private dangle(rig: Rig, dt: number) {
    const S = this.swing ??= new Float32Array(rig.hangs * 4), q = this.rquat, i = HQ; i[0] = -q[0]; i[1] = -q[1]; i[2] = -q[2]; i[3] = q[3]; const a = this.asleep || this.mode === 'parked' ? ZERO : this.acc, v = this.asleep ? ZERO : this.vel; rot(HF, i, -a[0], -9.81 - a[1], -a[2]); rot(HW, i, -v[0], -v[1], -v[2]); this.swings = hang(S, rig.list, HF, HW, this.S.now, dt, this.id % 97);
  }
  /** angle of fork and handlebar in the frame being drawn (rad, + = left); boats have no wheels, their bar follows the helm */
  barA() { const a = this.ws0, b = this.ws1; return b.length > 1 ? a[1] + (b[1] - a[1]) * (this.mode === 'parked' ? 1 : this.S.ctx.time.alpha) : -this.steer * .42; }
  crankA() { const w = this.spec.wheels; return this.ang[w.length - 1] / 2.6 % TAU; }
  // ---------------------------------------------------------------- geometry helpers
  /** world point (current frame) of a point of the model */
  toWorld(o: number[], x: number, y: number, z: number) { rot(o, this.rquat, x, y, z); o[0] += this.rpos[0]; o[1] += this.rpos[1]; o[2] += this.rpos[2]; return o; }
  /** same at the last fixed tick */
  toWorldNow(o: number[], x: number, y: number, z: number) { rot(o, this.quat, x, y, z); o[0] += this.pos[0]; o[1] += this.pos[1]; o[2] += this.pos[2]; return o; }
  toLocal(o: number[], p: ArrayLike<number>) { const q = this.quat; TQ[0] = -q[0]; TQ[1] = -q[1]; TQ[2] = -q[2]; TQ[3] = q[3]; return rot(o, TQ, p[0] - this.pos[0], p[1] - this.pos[1], p[2] - this.pos[2]) as number[]; }
  dirLocal(o: number[], d: ArrayLike<number>) { const q = this.quat; TQ[0] = -q[0]; TQ[1] = -q[1]; TQ[2] = -q[2]; TQ[3] = q[3]; return rot(o, TQ, d[0], d[1], d[2]) as number[]; }
  // ---------------------------------------------------------------- contract calls that belong to other files
  seatPose(i: number, p: number[], q: number[]) { this.S.people.seatPose(this, i, p, q); } doorPos(i: number, o: number[]) { return this.S.people.doorPos(this, i, o); } doorYaw(i: number) { return this.S.people.doorYaw(this, i); } openDoor(i: number, open: boolean, slam = false) { this.S.people.openDoor(this, i, open, slam); } doorOf(i: number) { return this.S.people.doorOf(this, i); } grip(side: number, o: number[]) { return this.S.people.grip(this, side, o); } enterable(who?: Entity | null) { return this.S.people.enterable(this, who); } breakIn(i: number, who?: Entity | null) { this.S.people.breakIn(this, i, who); }
  damage(d: Damage) { /* somebody may only know how much, not where */ this.S.crash.damage(this, typeof d === 'number' || !d.point || !d.dir ? { type: 'melee', dir: [0, -1, 0], impulse: 0, ...(typeof d === 'number' ? { amount: d } : d as any), point: (d as any).point ?? this.pos.slice() } : d); } burst(w: number) { this.S.crash.burst(this, w); } ignite() { this.S.crash.ignite(this); } explode(src?: Entity | null) { this.S.crash.explode(this, src); } detach(part: string) { this.S.crash.detach(this, part); } smash(p: string | number, d?: V3Like) { this.S.crash.smash(this, p, d); } repair(k = 1) { this.S.crash.repair(this, k); }
  setPaint(c: V3Like) { this.style.paint = this.paint = [c[0], c[1], c[2]]; if (this.rec >= 0) this.S.R.setPaint(this.rec, this.paint, this.style.metallic); this.touched = true; } setPlate(t: string) { this.plate = this.style.plate = t; if (this.rec >= 0) this.S.R.setPlate(this.rec, t, this.style.plateStyle); this.touched = true; }
  setDirt(k: number) { this.dirt = this.style.dirt = clamp(k, 0, 1); this.style.dust = this.dirt * .55; this.touched = true; if (this.rec >= 0) this.S.R.setState(this.rec, this.dirt, this.style.dust, this.style.wear, this.wetness); } clean() { this.setDirt(.01); }
}
/** quaternion of a frame with forward f and approximate up u */
export function basisQ(o: number[], fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) { let l = 1 / (Math.hypot(fx, fy, fz) || 1); fx *= l; fy *= l; fz *= l; let xx = uy * fz - uz * fy, xy = uz * fx - ux * fz, xz = ux * fy - uy * fx; l = 1 / (Math.hypot(xx, xy, xz) || 1); xx *= l; xy *= l; xz *= l; const yx = fy * xz - fz * xy, yy = fz * xx - fx * xz, yz = fx * xy - fy * xx; const t = xx + yy + fz; if (t > 0) { const s = Math.sqrt(t + 1) * 2; o[3] = s / 4; o[0] = (yz - fy) / s; o[1] = (fx - xz) / s; o[2] = (xy - yx) / s; } else if (xx > yy && xx > fz) { const s = Math.sqrt(1 + xx - yy - fz) * 2; o[3] = (yz - fy) / s; o[0] = s / 4; o[1] = (yx + xy) / s; o[2] = (fx + xz) / s; } else if (yy > fz) { const s = Math.sqrt(1 + yy - xx - fz) * 2; o[3] = (fx - xz) / s; o[0] = (yx + xy) / s; o[1] = s / 4; o[2] = (fy + yz) / s; } else { const s = Math.sqrt(1 + fz - xx - yy) * 2; o[3] = (xy - yx) / s; o[0] = (fx + xz) / s; o[1] = (fy + yz) / s; o[2] = s / 4; } return o; }
/** wheel: T(hub + offsets) · Rz(camber) · Ry(steer) · Rx(spin) · T(−hub), in front of it the parent */
function wheelM(f: Float32Array, o: number, p: number, h: number[], d: number, a: number, cam: number, hx: number, up: number, hz: number) {
  const c = Math.cos(d), s = Math.sin(d), ca = Math.cos(a), sa = Math.sin(a); let m0 = c, m1 = s * sa, m2 = s * ca, m4 = 0, m5 = ca, m6 = -sa; const m8 = -s, m9 = c * sa, m10 = c * ca; if (cam) { const g = Math.cos(cam), t = Math.sin(cam), n0 = g * m0 - t * m4, n1 = g * m1 - t * m5, n2 = g * m2 - t * m6; m4 = t * m0 + g * m4; m5 = t * m1 + g * m5; m6 = t * m2 + g * m6; m0 = n0; m1 = n1; m2 = n2; }
  const t0 = h[0] + hx - (m0 * h[0] + m1 * h[1] + m2 * h[2]), t1 = h[1] + up - (m4 * h[0] + m5 * h[1] + m6 * h[2]), t2 = h[2] + hz - (m8 * h[0] + m9 * h[1] + m10 * h[2]);
  if (p < 0) { f[o] = m0; f[o + 1] = m1; f[o + 2] = m2; f[o + 3] = t0; f[o + 4] = m4; f[o + 5] = m5; f[o + 6] = m6; f[o + 7] = t1; f[o + 8] = m8; f[o + 9] = m9; f[o + 10] = m10; f[o + 11] = t2; return; }
  for (let r = 0; r < 3; r++) { const q = p + r * 4, a0 = f[q], a1 = f[q + 1], a2 = f[q + 2], a3 = f[q + 3], w = o + r * 4; f[w] = a0 * m0 + a1 * m4 + a2 * m8; f[w + 1] = a0 * m1 + a1 * m5 + a2 * m9; f[w + 2] = a0 * m2 + a1 * m6 + a2 * m10; f[w + 3] = a0 * t0 + a1 * t1 + a2 * t2 + a3; } }
