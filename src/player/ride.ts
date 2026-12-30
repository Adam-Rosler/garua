// Getting into, driving and leaving vehicles. The way in and out is a script of steps that runs in the space of the vehicle (it may creep or stand on a slope): walk to the handle, open, step round the door, sit down on the root track of the clip, shut, start.
// Input is shaped here, vehicles use ctrl as it is.
import { LAYER, type Actor, type Vehicle } from '../core/types';
import { clamp, damp, quat, sat, smooth, v3, wrapAngle } from '../core/math';
import { approach, curve, ease, rest, rightX, rightZ, yawOf } from './util';
import { access, around, bodyOf, dimsOf, flat, onDoor, relYaw, seatOf, toLocal, toWorld, type Access } from './board';
import type { Mode, Player, State } from './player';

type Phase = 'break' | 'pull' | 'open' | 'in' | 'shut' | 'start' | 'drive' | 'unbelt' | 'out' | 'after';
type Script = Generator<void, void, void>;
const F = 1 / 30, ID = [0, 0, 0, 1];
// Fractions of the grip-limited rack (or the rider's lean request), speed in m/s.
// The three-wheeler lifts its inside wheel well before an ordinary car slides.
const ROAD_LOCK = [0, 1, 6, .86, 12, .78, 20, .54, 32, .33, 55, .18];
// How far a rider leans on a held key: close to what a car turns, not all of it, so that a tap stays a small correction.
const BIKE_LOCK = [0, 1, 3, .95, 6, .8, 12, .7, 20, .66, 32, .5, 55, .34];
const THREE_LOCK = [0, 1, 3, .88, 6, .48, 10, .36, 15, .28, 23, .19, 34, .12];
// A bike has to fall into a bend before it turns and stand up before it runs straight, so it answered a key twice as late as a car and riders weaved.
// The rider therefore starts every change of lean early: BIKE_LEAD seconds ahead of the key's own ramp.
const BIKE_TIME = [0, .12, 35, .15], BIKE_LEAD = .12;
const KEY_TIME = [0, .23, 8, .24, 20, .30, 35, .33];
/** a door that is still to be pushed shut behind us */
interface Shut { v: Vehicle; i: number; t: number }
export class Ride implements State {
  readonly name = 'vehicle'; readonly mode: Mode = 'vehicle'; v: Vehicle | null = null; seat = 0; phase: Phase = 'drive'; /** on the way to the door */ busy = false; a!: Access; private script: Script | null = null; private dt = 1 / 60; private tok = 0; private enteredSeat = 0; private pulled: Actor | null = null;
  private tapTurn = 0; private tapGas = false; private tapBrake = false;
  keyboardDrive = false; /** seconds S still only holds the car after it has stopped it */ private halt = 0; /** how fast the lean of the keys is changing, per second */ private ahead = 0;
  steer = 0; throttle = 0; brake = 0; focus = 1; focusing = false; idle = 0; private wantOut = 0; /** the gas was already down when we asked to get out */ private gas = false; private indYaw = 0; private headAuto = false; private flipT = 0; private hitT = 0; private tapE = 0;
  private stolen = new WeakSet<object>(); private known = new WeakSet<object>(); private after: (() => void)[] = []; private shuts: Shut[] = []; private vel: number[][] = Array.from({ length: 7 }, () => [0, 0, 0]); private velN = 0;
  private l = [0, 0]; private w = [0, 0, 0]; private s = [0, 0, 0]; private q = [0, 0, 0, 1]; private upv = [0, 1, 0]; private seated = false; private pushT = 0; /** both hands belong on the handlebar */ private hands = false; private held = false; /** how far this body has to sit forward to reach the wheel */ private near = 0; private nearT = 0; /** the lead may still walk away from it */ private free = false;
  /** seat of this very body: tall people sit lower and further forward under a low roof. Nominal root, measured root and attitude in vehicle space */ private goal: { n: number[]; r: number[]; q: number[] } | null = null; private goalK = 0; /** thrown off or out of this one */ off: { v: Vehicle; t: number } | null = null;
  /** hand on a point of the vehicle: which hand, point of the shut vehicle, on the door? */ private grab: { hand: 'ikL' | 'ikR'; l: number[]; door: boolean } | null = null;
  constructor(private P: Player) {
    const E = P.ctx.events; E.on('vehicleCrash', (e: any) => this.crash(e)); E.on('riderThrown', (e: any) => { if (e?.who === P.ent && P.state === this) this.thrown(e.vel ?? [0, 0, 0], e.speed ?? 6); });
    E.on('vehicleDestroyed', (e: any) => { if (e?.v && e.v === this.v && P.state === this) { const v = this.v!; this.eject([0, 3, 0]); P.vitals.damage({ amount: 260, type: 'explosion', point: [...v.pos], dir: [0, 1, 0], impulse: 300 }); } });
  }
  /** at the wheel with everything ready */ get driving() { return this.P.state === this && this.phase === 'drive' && this.seat === 0; }
  /** on something that leans */ get two() { const b = !this.v || this.seat && this.v.spec?.cls === 'trimoto' ? 'car' : bodyOf(this.v); return b === 'moto' && this.v!.type !== 'boat' || b === 'cycle' || b === 'deck'; }
  /** body is in or on the vehicle */ get inside() { return this.P.state === this && (this.seated || this.phase === 'in' || this.phase === 'out'); }
  mine(v: Vehicle) { return this.known.has(v) || !!(this.P.ctx.game as any)?.ownsVehicle?.(v) || (v as any).owner === 'player' || (v as any).owner === this.P.who; }
  own(v: Vehicle) { this.known.add(v); (v as any).locked = false; }

  // ---------------------------------------------------------------- finding a vehicle and walking to it
  private available(v: Vehicle, instant = false) {
    if (v.removed || v.type === 'glider' || (v as any).wreck || v.hp <= 0 || v.onFire) return false;
    const can = (v as any).enterable?.(this.P.ent);
    return can !== 'wreck' && can !== 'flipped' && (instant || can !== 'moving' && Math.abs(v.speed) <= 1.5);
  }
  nearest(): Vehicle | null {
    const P = this.P, V = P.ctx.vehicles;
    if (!V) return null;
    const p = P.p, y = P.intent.mag > .2 ? P.intent.yaw : P.y1;
    const order = P.ctx.traffic?.taxis?.current;
    const pickup = order?.state === 'waiting' && order.who === P.ent ? order.v : null;
    let best: Vehicle | null = null, bs = Infinity;
    V.nearest(p, 7.5, v => {
      if (!this.available(v)) return false;
      const d = this.gap(v, p);
      if (d > (v === pickup ? 6 : 4.2) || Math.abs(v.pos[1] - p[1]) > 3) return false;
      const dx = v.pos[0] - p[0], dz = v.pos[2] - p[2], l = Math.hypot(dx, dz) || 1;
      const f = (dx * Math.sin(y) + dz * Math.cos(y)) / l;
      const c = (dx * Math.sin(P.cam.yaw) + dz * Math.cos(P.cam.yaw)) / l;
      const s = d - f * .55 - c * .8 - (this.mine(v) ? .5 : 0) - (d < .8 ? 1 : 0) - (v === pickup ? 2 : 0);
      if (s < bs) { bs = s; best = v; }
      return false;
    });
    return best;
  }
  /** a light vehicle lying on its side within reach */
  toppled(): Vehicle | null { const p = this.P.p; return this.P.ctx.vehicles?.nearest(p, 3.2, (v: any) => !!v.toppled?.() && !(v.heave > 0) && Math.abs(v.pos[1] - p[1]) < 2) ?? null; }
  /** distance from a point to the outline of the vehicle */
  gap(v: Vehicle, p: ArrayLike<number>) { const l = toLocal(v, p, this.l), d = dimsOf(v); return Math.hypot(Math.max(0, Math.abs(l[0]) - d[0] / 2), Math.max(0, Math.abs(l[1]) - d[2] / 2)); }
  taxi(v: Vehicle) { return /taxi/.test(`${v.spec?.id ?? ''} ${v.spec?.cls ?? ''} ${v.spec?.role ?? ''} ${(v as any).variant ?? ''} ${(v as any).vid ?? ''}`); }
  /** which seat somebody gets when asking for one */
  pick(v: Vehicle, passenger: boolean): number {
    const n = v.seats?.length ?? 1; if (!passenger) return 0; const taxi = this.taxi(v), here = toLocal(v, this.P.p, [0, 0]); let best = -1, bd = 1e9; for (let i = 1; i < n; i++) { const s = seatOf(v, i); if (v.seats[i] || s.role === 'stand') continue; const a = access(v, i, 1), g = Math.hypot(a.stand[0] - here[0], a.stand[1] - here[1]) + (taxi && s.role !== 'rear' && s.pos[2] > -.5 ? 6 : 0) + a.way.length * .4 + (Math.abs(s.pos[0]) < .1 && bodyOf(v) === 'car' ? 2 : 0); if (g < bd) { bd = g; best = i; } } return best;
  }
  /** room for a standing person at a place next to the vehicle (vehicle space)? out = world point on the ground */
  room(v: Vehicle, x: number, z: number, out: number[], from = 0): boolean {
    const P = this.P, ph = P.ctx.physics; flat(v, x, z, out); if (!ph) { out[1] = v.pos[1] as number; return true; } const f = P.floorAt(out[0], (v.pos[1] as number) + 1.2, out[2], 9); out[1] = f; if (f < (v.pos[1] as number) - 2.6 || f > (v.pos[1] as number) + 1.1) return false;
    for (const y of [.62, 1.15, 1.5]) for (const b of ph.overlap([out[0], f + y, out[2]], .23, LAYER.world | LAYER.vehicle | LAYER.glass | LAYER.dynamic)) if (b !== P.char?.body && b !== v.body && ph.mass(b) > 25) return false;
    const a = flat(v, from, z, [0, (v.pos[1] as number) + 1, 0]), dx = out[0] - a[0], dz = out[2] - a[2], d = Math.hypot(dx, dz) || 1; return !ph.raycast(a, [dx / d, 0, dz / d], d, LAYER.world, v.body);
  }
  /** Test the approach at waist and shoulder level, clearing ordinary kerbs.
   * The target car itself is already accounted for by the path outline. */
  private clearLeg(v: Vehicle, p: number[], q: number[]): boolean {
    const ph = this.P.ctx.physics;
    if (!ph?.sphereCast) return true;
    const dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz);
    if (d < .02) return true;
    const dir = [dx / d, 0, dz / d], mask = LAYER.world | LAYER.vehicle | LAYER.glass | LAYER.dynamic;
    for (const y of [.68, 1.25]) if (ph.sphereCast([p[0], p[1] + y, p[2]], dir, d, .24, mask, v.body)) return false;
    return true;
  }
  /** A bollard or the corner of a wall may cover only the default stance.
   * Move toward the handle before sending the player across a traffic lane.
   * Keep enough space for the capsule and the step to the open door. */
  private handleRoom(v: Vehicle, a: Access) {
    const [x, z] = a.stand, from = a.side * dimsOf(v)[0] * .4;
    if (this.room(v, x, z, this.w, from)) return true;
    if (!a.door || a.way.length || a.slide || a.seat > 1) return false;
    const toward = a.handle[2] - z;
    if (Math.abs(toward) < .18 || Math.abs(toward) > .55) return false;
    const step = [0, 0, 0];
    if (!this.room(v, a.start[0], a.start[1], step, from)) return false;
    for (const fraction of [.6, 1]) {
      const at = z + toward * fraction;
      if (this.room(v, x, at, this.w, from) && this.clearLeg(v, this.w, step)) {
        a.stand[1] = at;
        return true;
      }
    }
    return false;
  }
  /** Slide across the front seats if the normal door is blocked. Both must be empty. */
  private otherDoor(v: Vehicle, a: Access): Access | null {
    if (a.body !== 'car' || a.seat > 1 || a.way.length || v.seats.length < 2 || v.seats[0] || v.seats[1]) return null;
    const b = access(v, 1 - a.seat, this.P.bodyScale);
    return b.door && !b.way.length && this.handleRoom(v, b) ? b : null;
  }

  async enter(v: Vehicle, seat = 0, o: { instant?: boolean } = {}): Promise<void> {
    const P = this.P, instant = o.instant || P.state === P.hold || P.state === P.puppetS || P.state === P.glide;
    if (!v || !Number.isInteger(seat) || seat < 0 || seat >= v.seats.length || P.vitals.dead || !this.available(v, instant)) return;
    if (P.state === this && this.v === v) return;
    // Replacing a driver requires the pull-out animation. Never silently
    // overwrite another actor's seat during a scripted placement.
    if ((instant || seat > 0) && v.seats[seat] && v.seats[seat] !== P.ent) return;
    if (P.state === this) this.drop();
    this.cancel();
    const tok = this.tok;
    this.enteredSeat = this.seat = seat;
    if (instant) { this.v = v; this.phase = 'open'; this.a = access(v, seat, P.bodyScale); this.script = null; P.go(this, { now: true }); return; }
    if (P.state === P.seat) await P.seat.stand();
    if (tok !== this.tok) return;
    if (P.state === P.coverS) P.go(P.foot);
    this.busy = true;
    try {
      let a = access(v, seat, P.bodyScale, toLocal(v, P.p, [0, 0]));
      if (a.body === 'car' && !this.handleRoom(v, a)) a = this.otherDoor(v, a) ?? a;
      // Consume the whole path. Replanning at each corner can pick the same
      // corner forever because the walker stops just short of its centre.
      let plans = 0;
      while (P.state === P.foot || P.state === P.swim) {
        const sea = P.state === P.swim;
        if (!this.available(v) || ++plans > (sea ? 40 : 10)) return;
        const here = toLocal(v, P.p, [0, 0]), to = !a.door || this.doorK(v, a.seat) > .6 ? a.start : a.stand;
        const dist = Math.hypot(to[0] - here[0], to[1] - here[1]);
        if (dist < (sea ? 1.4 : .62)) break;
        const way = around(v, P.p, to, sea ? undefined : (p, q) => this.clearLeg(v, p, q)), x0 = v.pos[0], z0 = v.pos[2], yaw = quat.yawOf(v.quat);
        for (let j = 0; j < way.length; j++) {
          const last = j === way.length - 1, run = P.intent.sprint || P.ctx.input.held('sprint');
          // Scripted pickups can start across the park. Give each leg time
          // to cover its distance, leaving the walker's stuck check active.
          const speed = run ? 4.6 : dist > 1.4 ? 2.9 : 1.7;
          const length = Math.hypot(P.p[0] - way[j][0], P.p[2] - way[j][2]);
          const timeout = sea ? 1.1 : Math.max(7, 3 + 1.35 * length / speed);
          const ok = await P.intent.drive(way[j], { stop: last ? .5 : .23, speed, timeout, user: true });
          if (tok !== this.tok || !(P.state === P.foot || P.state === P.swim) || !this.available(v)) return;
          if (sea && !ok || Math.hypot(v.pos[0] - x0, v.pos[2] - z0) > .25 || Math.abs(relYaw(v, yaw)) > .1) break;
          if (!ok) {
            const other = a.seat === seat && this.otherDoor(v, a);
            if (!other) return;
            a = other;
            break;
          }
        }
      }
      if (!(P.state === P.foot || P.state === P.swim)) return;
      if (seat > 0 && v.seats[seat] || a.seat !== seat && (v.seats[seat] || v.seats[a.seat])) return;
      this.v = v; this.a = a; this.phase = 'open'; this.script = this.board(); P.go(this, {});
    } finally {
      if (tok === this.tok) this.busy = false;
    }
  }
  cancel() {
    this.tok++;
    if (this.busy) this.P.intent.cancel();
    this.busy = false;
  }

  // ---------------------------------------------------------------- the state
  begin(o: { now?: boolean }) {
    this.keyboardDrive = this.tapGas = this.tapBrake = false; this.tapTurn = this.ahead = 0;
    const P = this.P, v = this.v!; P.vehicle = null; this.wantOut = 0; this.gas = this.headAuto = false; this.flipT = this.hitT = 0; this.steer = this.throttle = this.brake = 0; P.crouching = false; P.ent.aimAt = null; this.grab = null; this.seated = false; this.free = true; this.hands = false; this.near = this.nearT = 0; this.pushT = 0; this.velN = 0; this.goal = null; if (o.now) { P.vehicle = v; this.sitNow(); this.fit(1); this.toDrive(); if (this.seat === 0 && bodyOf(v) !== 'cycle') v.engineOn = true; this.moved(); } }
  end() {
    const P = this.P, v = this.v; P.setSlow('focus', null); this.focusing = false; this.restoreDriver(); if (v) this.release(); P.vehicle = null; this.v = null; this.script = null; this.grab = null; this.hands = false; this.letGo(); P.tilt = null; (P.char as any)?.enable?.(true); P.char?.setHeight(1.72); P.char?.teleport(P.p); const f = this.after; this.after = []; f.forEach(c => c());
  }
  /** takes the seat: from here on the vehicle carries the body */
  private sitNow() { const P = this.P, v = this.v!; if (this.seated) return; this.seated = true; P.vehicle = v; if (this.enteredSeat === 0) v.toSim?.(); v.seats[this.seat] = P.ent; if (bodyOf(v) === 'deck') { P.ent.seat = null; P.base('scooter_ride', { fade: .3, force: true }); } else P.ent.seat = { v, i: this.seat }; (P.char as any)?.enable?.(false); this.measure(); }
  private measure() { const v: any = this.v, a = this.a; this.goal = null; this.goalK = 0; if (!v.seatPose || this.two || a.seat !== this.seat) return; const w = [0, 0, 0], q = [0, 0, 0, 1]; v.seatPose(this.seat, w, q); const p = v.rpos ?? v.pos, inv = quat.conj([0, 0, 0, 1], v.rquat ?? v.quat), u = v3.rot([0, 0, 0], UP, q); for (let i = 0; i < 3; i++) w[i] += -.5 * u[i] - p[i]; v3.rot(w, w, inv); if (isFinite(w[0]) && Math.hypot(w[0] - a.root[0], w[1] - a.root[1], w[2] - a.root[2]) < .6) this.goal = { n: a.root.slice(), r: w, q: quat.mul([0, 0, 0, 1], inv, q) as number[] }; }
  /** slides the root of the access from the nominal seat to where this body really sits */
  private fit(k: number) { const g = this.goal; if (!g) return; this.goalK = k; k = smooth(0, 1, k); for (let i = 0; i < 3; i++) this.a.root[i] = g.n[i] + (g.r[i] - g.n[i]) * k; }
  private release() {
    const P = this.P, v = this.v!;
    if (!this.seated) return;
    this.seated = false;
    if (v.seats?.[this.seat] === P.ent) v.seats[this.seat] = null;
    P.ent.seat = null;
    const A = (P.ent as any).autoIk;
    if (A) A[0] = A[1] = null;
    if (this.enteredSeat === 0) {
      v.ctrl.throttle = v.ctrl.roll = v.ctrl.pitch = v.ctrl.lift = 0;
      v.ctrl.steer = this.two ? 0 : v.ctrl.steer * .6;
      v.ctrl.handbrake = Math.abs(v.speed) < 2 ? 1 : 0;
      v.ctrl.brake = 0;
      v.horn = false;
    }
    P.ctx.events.emit('vehicleExit', { who: P.ent, v, seat: this.enteredSeat });
  }
  /** A teleport has no impact impulse. Reset both samples used to draw the seated rider. */
  moved() {
    const P = this.P, v = this.v;
    if (P.state !== this || !v || !this.seated) return;
    this.velN = this.hitT = this.flipT = this.idle = this.pushT = this.wantOut = 0;
    this.steer = this.throttle = this.brake = 0;
    this.gas = false;
    if (this.seat === 0) {
      v.ctrl.throttle = v.ctrl.steer = v.ctrl.brake = v.ctrl.handbrake = 0;
      v.ctrl.roll = v.ctrl.pitch = v.ctrl.lift = 0;
      v.horn = false;
    }
    P.act.fill(0);
    P.plat.fill(0);
    this.leanTo(1);
    P.warp(this.root(this.w), quat.yawOf(this.seatQuat(this.q)));
    this.frame(0);
  }
  private toDrive() { const P = this.P, v = this.v!; this.phase = 'drive'; this.script = null; this.idle = 0; this.grab = null; this.free = false; if (bodyOf(v) !== 'deck') P.unplay(.3); this.hands = this.two; if (this.seat === 0) this.stolen.add(v); }
  private doorK(v: Vehicle, i: number): number { const a: any = v; return a.doorOf ? a.doorOf(i) : 0; }

  fixed(dt: number) {
    const P = this.P, v = this.v; this.dt = dt; if (!v || v.removed) { P.go(P.foot); return; } P.grounded = true; const vv: any = v; if (this.seated && vv.calm > 2 && !vv.asleep && Math.abs(v.speed) > .02) vv.wake?.();
    if (!this.seated && this.phase !== 'in' && this.phase !== 'out' && this.phase !== 'after' && Math.abs(v.speed) > (this.phase === 'pull' ? 3.2 : 1.5)) { const u = v.vel ?? [0, 0, 1], fast = Math.abs(v.speed) > 2.5, d = [u[0] as number, 0, u[2] as number]; P.go(P.foot, { speed: 0 }); P.unplay(.2); if (fast) P.foot.stagger(d, .6); return; }
    if (this.free && !this.seated) { // pushing the stick away from the car calls it off
      const I = P.intent, dx = (v.pos[0] as number) - P.p[0], dz = (v.pos[2] as number) - P.p[2]; this.pushT = I.mag > .6 && !I.held && Math.abs(wrapAngle(I.yaw - yawOf(dx, dz))) > 1.6 ? this.pushT + dt : 0; if (this.pushT > .35) { P.go(P.foot, { speed: 1, dir: I.yaw }); P.unplay(.2); return; } }
    if (this.goal && this.seated && this.goalK < 1) this.fit(Math.min(1, this.goalK + dt / .42));
    if (this.script) { const r = this.script.next(); if (r.done && P.state === this) this.script = null; if (P.state !== this) return; } if (!this.script && this.phase === 'drive') { this.follow(dt); this.idle += dt; this.jolt(dt); if (P.state !== this) return; if (this.after.length) { this.go(); return; } if (this.seat === 0) this.controls(dt); else this.passenger(); }
  }
  /** seated root of the last fixed tick */
  private root(o: number[]): number[] { const v = this.v!, r = this.a.root, b = v as any; this.s[0] = r[0] + (this.two ? (b.tilt ?? 0) * .045 : 0); this.s[1] = r[1] + (this.two ? (b.standing ?? 0) * .07 : 0); this.s[2] = r[2]; return toWorld(v, this.s, o); }
  private seatQuat(o: number[]) { const v = this.v!, y = this.a.yaw, g = this.goal; quat.copy(o, v.quat as any); if (y || g && this.goalK > 0) { quat.yaw(TQ, y); if (g) quat.slerp(TQ, TQ, g.q, smooth(0, 1, this.goalK)); quat.mul(o, o, TQ); } return o; }
  /** attitude of the seat as a lean of the body, k 0..1 of it */
  private leanTo(k: number) { const P = this.P; if (k <= .001) { P.tilt = null; return; } const q = this.seatQuat(this.q); quat.yaw(TQ, -quat.yawOf(q)); const t = P.tilt ?? (P.tilt = [0, 0, 0, 1]); quat.mul(t, TQ, q); if (k < 1) quat.slerp(t, ID, t, k); }
  private follow(dt: number) { const P = this.P, w = this.root(this.w); this.leanTo(1); P.place(w[0], w[1], w[2], quat.yawOf(this.seatQuat(this.q)), dt); P.gait(0, 0, 0, 0, 'sit'); }
  /** pose of this very frame, so the body never swims inside the cabin */
  frame(dt: number) {
    // At 144 Hz a whole press can fall between two 60 Hz physics steps.
    // Retain just the edge, for one step, and let a newer direction win.
    const input = this.P.ctx.input;
    if (this.driving && !this.P.intent.steps && !this.P.locked && this.keyboard(input)) {
      if (input.pressed('right') || input.pressed('left')) this.tapTurn = input.axis('left', 'right');
      this.tapGas ||= input.pressed('fwd');
      this.tapBrake ||= input.pressed('back');
    }
    const P = this.P, v = this.v, e = P.ent; if (!v || P.state !== this) return; if (this.seated && this.phase !== 'in' && this.phase !== 'out') { const w = this.w, q = this.q; if (v.seatPose) { v.seatPose(this.seat, w, q); const up = v3.rot(this.upv, UP, q); const k = bodyOf(v) === 'deck' && this.a.root[1] >= seatOf(v, this.seat).pos[1] ? 0 : .5; for (let i = 0; i < 3; i++) w[i] -= up[i] * k; } else { toWorld(v, this.a.root, w, true); this.seatQuat(q); } if (this.near > .001) { const f = v3.rot(this.upv, FW, q), k = this.near; for (let i = 0; i < 3; i++) w[i] += f[i] * k; } for (let i = 0; i < 3; i++) P.pos[i] = (e.pos as number[])[i] = w[i]; quat.copy(e.quat, q); P.yaw = e.yaw = quat.yawOf(q); const vv = v.vel ?? NIL; for (let i = 0; i < 3; i++) P.vel[i] = (e.vel as number[])[i] = vv[i] as number; P.speed = Math.abs(v.speed); P.ctx.ents.moved(e); }
    const g = this.grab; let L: number[] | null = null, R: number[] | null = null; if (g) { const a = this.a, o = this.gw; if (g.door) onDoor(a, g.l, this.doorK(v, a.seat), o); else for (let i = 0; i < 3; i++) o[i] = g.l[i]; toWorld(v, o, o, true); if (Math.hypot(o[0] - (e.pos[0] as number), (o[1] - (e.pos[1] as number) - 1.2) * .8, o[2] - (e.pos[2] as number)) < 1.05) { if (g.hand === 'ikL') L = o; else R = o; } }
    // handlebars are held while climbing on, standing still and on the kick scooter; riding along is the business of the animation
    if (this.hands && this.seat === 0 && (v as any).grip && (this.phase !== 'drive' || bodyOf(v) !== 'moto' && (Math.abs(v.speed) < .45 || bodyOf(v) === 'deck'))) { const l = (v as any).grip(-1, this.gl), r = (v as any).grip(1, this.gr); if (isFinite(l[0]) && Math.hypot(l[0] - (e.pos[0] as number), l[2] - (e.pos[2] as number)) < 1.3) { L = l; R = r; } }
    if (this.driving && v.horn && v.spec?.column && !this.two) { const c = v.spec.column; R = toWorld(v, [c.pos[0], c.pos[1] + .01, c.pos[2] - .03], this.gw, true); } if (L || R) { e.ikL = L; e.ikR = R; const G = (e as any).grasp; if (G) { G[0] = L && (L as any) !== this.gw ? 'wheel' : null; G[1] = R && (R as any) !== this.gw ? 'wheel' : null; } this.held = true; } else if (this.held) this.letGo(); if (this.driving) { this.look(dt); this.reach(dt); } else if (!this.seated) e.lookAt = this.gaze();
  }
  private gl = [0, 0, 0]; private gr = [0, 0, 0];
  private letGo() { const e = this.P.ent, G = (e as any).grasp; this.held = false; e.ikL = e.ikR = null; if (G) G[0] = G[1] = null; }
  /** short arms: the seat is pushed forward until the elbows are a little bent */
  private reach(dt: number) {
    const P = this.P, v = this.v!, e: any = P.ent; if (this.nearT > 2 || !(v as any).grip || bodyOf(v) === 'deck' || e.stub || v.type === 'heli' || v.type === 'boat' && bodyOf(v) !== 'moto') return; this.nearT += dt; if (this.nearT < .15) return; const q = this.q, f = [0, 0, 0], sh = this.s, el = [0, 0, 0], wr = [0, 0, 0]; v3.rot(f, [0, 0, 1], q); let want = 0; for (const [k, n] of [[-1, 'l'], [1, 'r']] as [number, string][]) { const g = (v as any).grip(k, this.w); e.bonePos('upperarm_' + n, sh); e.bonePos('lowerarm_' + n, el); e.bonePos('hand_' + n, wr); if (!isFinite(sh[0]) || !isFinite(g[0])) return; const arm = Math.hypot(sh[0] - el[0], sh[1] - el[1], sh[2] - el[2]) + Math.hypot(el[0] - wr[0], el[1] - wr[1], el[2] - wr[2]) + .075, r = arm * .955; const dx = g[0] - sh[0], dy = g[1] - sh[1], dz = g[2] - sh[2], A = dx * f[0] + dy * f[1] + dz * f[2], D2 = dx * dx + dy * dy + dz * dz, disc = A * A - (D2 - r * r); if (D2 > r * r) want = Math.max(want, disc > 0 ? A - Math.sqrt(disc) : A); } const goal = clamp(this.near + want, 0, this.two ? .12 : .19); this.near = damp(this.near, goal, 7, dt);
  }
  private gw = [0, 0, 0]; private lk = [0, 0, 0];
  private gaze() { const v = this.v!, a = this.a; this.s[0] = a.root[0]; this.s[1] = a.root[1] + .8; this.s[2] = a.root[2] + .3; return toWorld(v, this.s, this.lk, true); }
  /** the driver looks into the corner, over the shoulder when reversing */
  private look(dt: number) { const P = this.P, v = this.v!, e = P.ent, y = quat.yawOf(v.quat as any); const back = v.speed < -.6 || P.cam.back, a = back ? y + Math.PI - .6 : y - this.steer * .5 * sat(1 - Math.abs(v.speed) / 45) - clamp(wrapAngle(P.cam.yaw - y), -.9, .9) * -.35, d = 14, k = this.lk; k[0] = damp(k[0], (e.pos[0] as number) + Math.sin(a) * d, 5, dt); k[1] = (e.pos[1] as number) + 1.1; k[2] = damp(k[2], (e.pos[2] as number) + Math.cos(a) * d, 5, dt); if (Math.hypot(k[0] - (e.pos[0] as number), k[2] - (e.pos[2] as number)) > 60) { k[0] = (e.pos[0] as number) + Math.sin(a) * d; k[2] = (e.pos[2] as number) + Math.cos(a) * d; } e.lookAt = k; }

  // ---------------------------------------------------------------- pieces of the way in and out (all in the space of the vehicle)
  private ground(x: number, z: number): number { const P = this.P, w = flat(this.v!, x, z, this.w); const f = P.floorAt(w[0], P.p[1] + .35, w[2], 3); return Math.abs(f - P.p[1]) < 1.3 ? f : P.p[1]; }
  private put(x: number, y: number, z: number, yaw: number) { const w = flat(this.v!, x, z, this.w); this.P.place(w[0], y, w[2], quat.yawOf(this.v!.quat as any) + yaw, this.dt); }
  private legs(crouch = 0, style?: string) { const P = this.P, s = Math.sin(P.y1), c = Math.cos(P.y1), u = this.v!.vel ?? NIL, x = P.act[0] - (u[0] as number), z = P.act[2] - (u[2] as number); P.gait(x * s + z * c, x * rightX(P.y1) + z * rightZ(P.y1), P.turn, crouch, style); }
  /** a few steps with the ordinary walk */
  private *step(to: ArrayLike<number>, o: { speed?: number; floor?: number; crouch?: number; each?(left: number): boolean | void } = {}): Script {
    const P = this.P, v = this.v!, l = toLocal(v, P.p, [0, 0]), y = quat.yawOf(v.quat as any), s = Math.sin(y), c = Math.cos(y), ax = P.act[0] - ((v.vel?.[0] as number) ?? 0), az = P.act[2] - ((v.vel?.[2] as number) ?? 0); let ux = c * ax - s * az, uz = s * ax + c * az; const y0 = P.p[1], D = Math.max(.05, Math.hypot(to[0] - l[0], to[1] - l[1]));
    for (let t = 0; t < 4; t += this.dt) {
      const dt = this.dt, dx = to[0] - l[0], dz = to[1] - l[1], d = Math.hypot(dx, dz), v1 = Math.min(o.speed ?? 1.6, Math.sqrt(2 * 4.5 * d) + .12), k = Math.min(1, dt * 11); if (d > 1e-4) { ux += (dx / d * v1 - ux) * k; uz += (dz / d * v1 - uz) * k; } const sp = Math.hypot(ux, uz), end = d < Math.max(.025, sp * dt * 1.1); if (end) { l[0] = to[0]; l[1] = to[1]; } else { l[0] += ux * dt; l[1] += uz * dt; }
      const cur = relYaw(v, P.y1), face = d > .6 || to.length < 3 ? d > .1 ? Math.atan2(dx, dz) : cur : to[2], turn = clamp(wrapAngle(face - cur) * 9, -7, 7) * dt; let h: number; if (o.floor !== undefined) { const wy = (v.pos[1] as number) + o.floor; h = y0 + (wy - y0) * smooth(.12, .8, 1 - d / D); if (end) h = wy; } else h = this.ground(l[0], l[1]); this.put(l[0], h, l[1], cur + turn); this.legs(o.crouch ?? 0); if (o.each?.(d) || end) return; yield; }
  }
  /** stands where it is for a moment */
  private *stay(T: number, each?: (t: number) => boolean | void): Script { const P = this.P, v = this.v!, l = toLocal(v, P.p, [0, 0]), y = relYaw(v, P.y1), h = P.p[1] - (v.pos[1] as number); for (let t = 0; t < T; t += this.dt) { this.put(l[0], (v.pos[1] as number) + h, l[1], y); P.gait(0, 0, 0, 0); if (each?.(t)) return; yield; } }

  /** the whole way in */
  private *board(): Script {
    const P = this.P, v = this.v!, a = this.a, i = this.seat;
    let reported = false;
    if (a.door && this.doorK(v, a.seat) < .6) { const who = v.seats[a.seat] as Actor | null, lock = !!(v as any).locked && !this.mine(v) && !who; if ((v as any).locked && this.mine(v)) { (v as any).locked = false; this.blink(v); } if (lock) { yield* this.smash(); reported = true; } yield* this.open(lock); }
    const sitting = v.seats[a.seat] as Actor | null;
    if (sitting && sitting !== P.ent) {
      if (a.seat !== 0 || i !== 0) { P.go(P.foot); return; }
      yield* this.drag(sitting);
    }
    if (!a.door || a.way.length === 0) yield* this.step(a.start, { speed: 1.7, each: d => { if (d < .3) this.grab = null; } }); for (let k = 0; k < a.way.length; k++) { const w = a.way[k], n = k + 1 < a.way.length ? a.way[k + 1] : [a.start[0], 0, a.start[1]]; this.free = k < 1; P.vehicle = v; (P.char as any)?.enable?.(false); yield* this.step([w[0], w[2], Math.atan2(n[0] - w[0], n[2] - w[2])], { speed: 1.35, floor: a.floor, crouch: a.stoop }); } if (a.way.length) yield* this.step(a.start, { speed: 1.2, floor: a.floor, crouch: a.stoop });
    this.grab = null; if (a.body === 'car' && !a.way.length && a.rise > .75) yield* this.scale(a.rise - .42);
    if (v.seats[i] || v.seats[a.seat]) { P.go(P.foot); return; }
    this.seat = a.seat;
    yield* this.down();
    if (a.seat !== i) {
      if (v.seats[i]) { this.drop(); return; }
      v.openDoor?.(a.seat, false);
      yield* this.across(i);
    }
    P.ctx.events.emit('vehicleEnter', { who: P.ent, v, seat: i }); const theft = i === 0 && !reported && !this.mine(v) && !this.stolen.has(v); if (theft) P.ctx.events.emit('crime', { kind: 'vehicleTheft', pos: [...P.p], severity: 3, by: P.ent }); yield* this.ready();
  }
  /** opens the door with the hand on its handle, following the edge round; `inner` = through the broken window */
  private *open(inner: boolean): Script {
    const P = this.P, v = this.v!, a = this.a, left = a.side > 0; this.phase = 'open'; const two = !a.slide && (v.spec?.doors ?? []).filter((d: any) => d.node.startsWith(seatOf(v, a.seat).door ?? '?')).length > 1; let done = false;
    if (!inner) yield* this.step(a.stand, { speed: 1.9, each: d => { if (!done && d < .28 && !two) { done = true; P.play([`car_open_${left ? 'r' : 'l'}`], { upper: true, fade: .14, speed: 1.15 }); } } }); const h = a.handle.slice(); if (inner) h[1] += .12; h[0] += a.side * .03; if (!two) this.grab = { hand: left !== a.slide ? 'ikL' : 'ikR', l: h, door: true }; if (!done && !two) P.play([`car_open_${left ? 'r' : 'l'}`], { upper: true, fade: .12, speed: 1.2 });
    yield* this.stay(.17); v.openDoor?.(a.seat, true); yield* this.stay(1.1, t => t > .14 && this.doorK(v, a.seat) > (a.slide ? .45 : .34));
  }
  /** elbow through the side window */
  private *smash(): Script {
    const P = this.P, v = this.v!, a = this.a; this.phase = 'break'; const side = a.side, z = a.handle[2] + (a.slide ? 0 : .38); yield* this.step([side * (Math.abs(a.handle[0]) + .5), z, -side * 1.45], { speed: 1.6 }); P.play(['car_break_window', 'elbow_strike'], { fade: .14, speed: 1.05 }); let hit = false; yield* this.stay(.98, t => { if (!hit && t > 14 * F / 1.05) { hit = true; (v as any).breakIn?.(a.seat, P.ent); (v as any).locked = false; P.cam.trauma(.06); P.ctx.events.emit('crime', { kind: 'vehicleTheft', pos: [...P.p], severity: 3, by: P.ent }); } }); P.unplay(.2);
  }
  /** up the steps of a truck */
  private *scale(h: number): Script { const P = this.P, v = this.v!, a = this.a, l = toLocal(v, P.p, [0, 0]), y0 = P.p[1], yaw = -a.side * 1.45, e: any = P.ent; this.phase = 'in'; P.vehicle = v; (P.char as any)?.enable?.(false); e.ladderY = y0; const r0 = relYaw(v, P.y1); for (let t = 0, y = 0; y < h; t += this.dt) { y = Math.min(h, y + 1.05 * this.dt * smooth(0, .15, t)); this.put(l[0], y0 + y, l[1], r0 + wrapAngle(yaw - r0) * sat(t / .3)); P.gait(0, 0, 0, 0, 'ladder'); yield; } }
  /** sits down: the body follows the root track of the clip, warped to the real seat */
  private *down(): Script {
    const P = this.P, v = this.v!, a = this.a, S = P.bodyScale; this.phase = 'in'; this.free = false; P.vehicle = v; (P.char as any)?.enable?.(false); const L = a.from > 0 ? 'l' : 'r', hi = a.rise > .2, b = a.body, names = b === 'moto' ? ['moto_mount'] : b === 'cycle' ? ['bike_mount'] : b === 'deck' ? [] : b === 'boat' ? ['$_sit_down_chair_01'] : [`car_enter_${L}${hi ? '_high' : ''}`, `car_enter_${L}`]; const c = P.clip(names), D = c ? P.clipDur(c) : .55, kv = b === 'moto' || b === 'cycle' ? 1.12 : 1.14;
    if (!c || b === 'boat') { yield* this.shift(D * .8); return; } const r0 = [...P.rootAt(c, 0)!], r1 = [...P.rootAt(c, D)!]; P.play(c, { fade: .2, speed: kv, hold: true }); const l = toLocal(v, P.p, [0, 0]), cs = Math.cos(a.yaw), sn = Math.sin(a.yaw), vy = v.pos[1] as number, y0 = P.p[1] - vy, span = Math.abs(a.start[0] - a.root[0]) / Math.max(.2, Math.abs(r0[0])), kx = a.yaw ? S : span; const at = (r: ArrayLike<number>, o: number[]) => { const lx = r[0] * kx, lz = r[2] * S; o[0] = a.root[0] + cs * lx + sn * lz; o[1] = a.root[2] - sn * lx + cs * lz; return o; };
    const o = at(r0, [0, 0]), ex = l[0] - o[0], ez = l[1] - o[1], ew = wrapAngle(relYaw(v, P.y1) - a.yaw - r0[3]), rise = r1[1] - r0[1]; let sat1 = false;
    for (let t = 0; t < D;) {
      t = Math.min(D, t + this.dt * kv); const u = t / D, r = P.rootAt(c, t)!, e = rest(t / kv, .7), h = Math.abs(rise) > .05 ? sat((r[1] - r0[1]) / rise) : smooth(.16, .84, u), yaw = a.yaw + r[3] + ew * e; at(r, o); const w = flat(v, o[0] + ex * e, o[1] + ez * e, [0, 0, 0]), g = this.root([0, 0, 0]), f = flat(v, a.root[0], a.root[2], [0, 0, 0]), k = smooth(.35, 1, u); this.leanTo(k); P.place(w[0] + (g[0] - f[0]) * k, (v.pos[1] as number) + y0 + (g[1] - (v.pos[1] as number) - y0) * h, w[2] + (g[2] - f[2]) * k, quat.yawOf(v.quat as any) + yaw, this.dt); P.gait(0, 0, 0, 0, 'sit');
      if (this.two || b === 'moto') this.hands = u > .16; if (!sat1 && u > .5) { sat1 = true; if (a.seat === this.seat) this.sitNow(); } if (a.door && !a.way.length && u > .8 && !this.two) v.openDoor?.(a.seat, false); if (u < 1) yield; }
    this.sitNow(); P.unplay(.24);
  }
  /** plain glide into the seat, for things without a clip of their own */
  private *shift(T: number): Script { const P = this.P, v = this.v!, a = this.a, l = toLocal(v, P.p, [0, 0]), y0 = P.p[1] - (v.pos[1] as number), r0 = relYaw(v, P.y1); this.sitNow(); for (let t = 0; t < T;) { t += this.dt; const u = ease.soft(sat(t / T)), g = this.root([0, 0, 0]), w = flat(v, l[0], l[1], [0, 0, 0]); this.leanTo(u); P.place(w[0] + (g[0] - w[0]) * u, (v.pos[1] as number) + y0 + (g[1] - (v.pos[1] as number) - y0) * u + Math.sin(u * Math.PI) * .1, w[2] + (g[2] - w[2]) * u, quat.yawOf(v.quat as any) + r0 + wrapAngle(a.yaw - r0) * u, this.dt); P.gait(0, 0, 0, 0, 'sit'); yield; } }
  /** from one front seat to the other */
  private *across(i: number): Script { const P = this.P, v = this.v!, from = this.a.root.slice(); if (v.seats[this.seat] === P.ent) v.seats[this.seat] = null; this.seat = i; this.a = access(v, i, P.bodyScale); this.seated = false; this.sitNow(); this.fit(1); const to = this.a.root.slice(); for (let t = 0; t < .62; t += this.dt) { const u = ease.soft(sat(t / .6)), w = toWorld(v, [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + Math.sin(u * Math.PI) * .07, from[2] + (to[2] - from[2]) * u + Math.sin(u * Math.PI) * .05], this.w); this.leanTo(1); this.phase = 'in'; P.place(w[0], w[1], w[2], quat.yawOf(v.quat as any), this.dt); P.gait(0, 0, 0, 0, 'sit'); yield; } }
  /** seated: door shut, engine on */
  private *ready(): Script {
    const P = this.P, v = this.v!, a = this.a, b = a.body, t0 = this.seat === 0 && !v.engineOn && b !== 'cycle' && !v.spec?.engine?.ev; this.phase = 'shut'; if (a.door) { const own = !a.way.length, s = a.side > 0 ? 'l' : 'r'; if (own) { P.play([`car_close_${s}`], { upper: true, fade: .16, speed: 1.1 }); const h = [a.handle[0] - a.side * .11, a.handle[1] - .12, a.handle[2] + (a.slide ? 0 : .12)]; this.grab = { hand: a.side > 0 ? 'ikL' : 'ikR', l: h, door: true }; } v.openDoor?.(a.seat, false); for (let t = 0; t < (own ? .5 : .2); t += this.dt) { this.follow(this.dt); if (own && this.doorK(v, a.seat) < .06 && t > .3) break; yield; } this.grab = null; }
    if (this.seat !== 0) { this.toDrive(); return; } this.phase = 'start'; const hot = t0 && !this.mine(v) && !this.stolen.has(v); if (v.spec?.engine?.ev || b === 'cycle') { if (b !== 'cycle') v.engineOn = true; } else if (t0) { const T = hot && b === 'car' ? 1.32 : b === 'car' ? .32 : .3; if (b === 'car') P.play(hot ? ['car_hotwire', 'car_reach'] : ['car_start', 'car_reach'], { upper: true, fade: .16, speed: hot ? 1.18 : 1.05 }); for (let t = 0; t < T; t += this.dt) { this.follow(this.dt); yield; } v.engineOn = true; }
    if ((P.ctx.env.state.lamps ?? 0) > .4 && !v.headlights && b !== 'cycle') { v.headlights = 1; this.headAuto = true; } this.toDrive();
  }
  /** the remote key answers with the indicators */
  private blink(v: Vehicle) { if (v.indicators) return; v.indicators = 2; setTimeout(() => { if (v.indicators === 2) v.indicators = 0; }, 700); }

  // ---------------------------------------------------------------- pulling somebody out
  private restoreDriver() {
    const e: any = this.pulled;
    if (!e) return;
    if (e.brain === 'script') e.brain = e.brain0;
    this.pulled = null;
  }
  private *drag(who: Actor): Script {
    const P = this.P, v = this.v!, a = this.a, i = a.seat, bike = this.two, left = a.side > 0; this.phase = 'pull'; this.free = true; yield* this.step(a.pull, { speed: 1.9, each: d => { if (d < .3) this.grab = null; } }); this.grab = null; if (v.seats[i] !== who) return; this.free = false; const c = P.clip(bike ? ['moto_pull', 'shove'] : [`car_pull_${left ? 'r' : 'l'}`, 'shove']), k = 1.12, D = c ? P.clipDur(c) : 1, f0 = bike ? 8 : 13, f1 = bike ? 13 : 25; if (c) P.play(c, { fade: .14, speed: k }); (v as any).toSim?.(); v.ctrl.throttle = 0; v.ctrl.handbrake = 1; (who as any).expression = 'scared'; P.ctx.audio?.bark?.('carjacked', who);
    const e: any = who, l = toLocal(v, P.p, [0, 0]), h = P.p[1] - (v.pos[1] as number), yaw = relYaw(v, P.y1); let gone = false, out = false; const ex = P.clip(`car_exit_${left ? 'l' : 'r'}${a.rise > .2 ? '_high' : ''}`);
    for (let t = 0; t < D * .86;) {
      t += this.dt * k; const f = t / F, back = smooth(f0 + 3, f1, f) * .3; this.put(l[0] + a.side * back, (v.pos[1] as number) + h, l[1], yaw); P.gait(0, 0, 0, 0);
      if (!out && f >= f0 + 2) { out = true; if (v.seats[i] === who) v.seats[i] = null; e.seat = null; this.pulled = who; e.brain0 = e.brain; e.brain = 'script'; e.stun = Math.max(e.stun ?? 0, 1.7); if (ex && !bike && e.play) e.play({ clip: ex, root: 'none', fade: .15, speed: 2, from: .1, hold: true }); this.stolen.add(v); P.ctx.events.emit('carjack', { v, victim: who, by: P.ent }); P.ctx.events.emit('crime', { kind: 'carjack', pos: [...P.p], severity: 4, by: P.ent }); }
      if (out && !gone) { const u = sat((f - f0 - 2) / (f1 - f0 - 2)), x = a.root[0] + a.side * (.12 + .72 * u), z = a.root[2] - .5 * u * u, w = flat(v, x, z, [0, 0, 0]), g = toWorld(v, a.root, [0, 0, 0]), fl = P.p[1], q = e.pos as number[]; q[0] = w[0]; q[2] = w[2]; q[1] = g[1] + (fl + .05 - g[1]) * u; e.yaw = quat.yawOf(v.quat as any) + a.side * 1.1 * u; if (e.vel) { e.vel[0] = e.vel[1] = e.vel[2] = 0; } P.ctx.ents.moved(e);
        if (u >= 1) { gone = true; const y = quat.yawOf(v.quat as any), sx = Math.cos(y) * a.side, sz = -Math.sin(y) * a.side, bx = -Math.sin(y), bz = -Math.cos(y); if (e.setRagdollVel) e.setRagdollVel([sx * 1.1 + bx * 2.3, .5, sz * 1.1 + bz * 2.3]); else e.setRagdoll?.(true, [(sx * 1.1 + bx * 2.3) * 70, 30, (sz * 1.1 + bz * 2.3) * 70], 'spine_03'); this.restoreDriver(); } }
      yield; }
    v.engineOn = v.engineOn || !v.spec?.engine?.ev && this.a.body !== 'cycle';
  }

  // ---------------------------------------------------------------- driving
  private keyboard(I: Player['ctx']['input']) {
    const v = this.v!, a = I.synthetic;
    return I.lastDevice === 'kb' && (v.type === 'car' || v.type === 'bus' || v.type === 'truck' || v.type === 'moto')
      && !(a.left || a.right || a.fwd || a.back || a.handbrake);
  }
  private controls(dt: number) {
    const P = this.P, v = this.v!, c = P.ctx, I = c.input, K = v.ctrl; const on = !P.locked, pad = I.lastDevice === 'pad', get = (a: any) => on ? I.get(a) : 0, tap = (a: any) => on && P.tap(a); let up = pad ? get('fire') : get('fwd'), dn = pad ? get('aim') : get('back'); if (c.input.synthetic.fwd || c.input.synthetic.back) { up = Math.max(up, get('fwd')); dn = Math.max(dn, get('back')); } let sx = on ? I.axis('left', 'right') : 0; const sp = v.speed, as = Math.abs(sp);
    if (!on || !this.keyboard(I)) this.keyboardDrive = false;
    else {
      if (!sx && !I.held('left') && !I.held('right')) sx = this.tapTurn;
      if (!up && !dn) { up = +this.tapGas; dn = +this.tapBrake; }
      if (sx || up || dn) this.keyboardDrive = true;
    }
    this.tapTurn = 0; this.tapGas = this.tapBrake = false;
    if (up + dn + Math.abs(sx) > .1) this.idle = 0;
    // leaving: brake to a stop first, or jump when the key is held at speed
    let stop = false; if (on && P.intent.enterTap) { P.intent.enterTap = false; if (as < 2.4) { this.wantOut = 0; this.go(); return; } this.wantOut = this.wantOut ? 0 : 1; this.gas = up > .3; } const held = on ? P.intent.enterHeld : 0; if (this.wantOut && held > .38 && as > 3.4) { this.bail(); return; } if (up < .1) this.gas = false; if (this.wantOut) { if (up > .3 && !this.gas) /* gas again: he stays */ this.wantOut = 0; else { dn = 0; up = 0; if (held <= 0 || as <= 3.4) { /* a short press; while the key is down the car rolls on, it may become a jump */ stop = true; K.brake = 1; K.throttle = 0; if (as < 1.3) { this.go(); return; } } } }
    // pedals: S brakes, then reverses; W out of reverse brakes first
    let th = 0, br = stop ? 1 : 0; if (up > .02 && dn > .02) { th = up; br = dn * .85; } else if (up > .02) { if (sp < -1.2) br = up; else th = up; } else if (dn > .02) { if (sp > 1.1) { br = dn; this.halt = .5; } else if (this.keyboardDrive && (this.halt -= dt) > 0) /* the key that stopped us is still down: stand for half a second, only then go back */ br = 1; else th = -dn; } else if (as < .35 && !br) br = .4;
    if (dn <= .02) this.halt = 0;
    const keys = this.keyboardDrive; let ahead = 0;
    const tr = pad ? 14 : keys ? (th > this.throttle ? 7 : 13) : th > this.throttle ? 4.2 : 9;
    this.throttle = th * this.throttle < 0 ? 0 : approach(this.throttle, th, tr * dt);
    this.brake = approach(this.brake, br, (br > this.brake ? (pad ? 14 : keys ? 9 : 5.5) : 12) * dt);
    K.throttle = this.throttle; K.brake = this.brake;
    if (keys) {
      const three = v.spec?.cls === 'trimoto', bike = !three && v.type === 'moto';
      const lim = curve(as, three ? THREE_LOCK : bike ? BIKE_LOCK : ROAD_LOCK);
      const target = sx * lim, was = this.steer;
      // Spend only the time needed to unwind at the fast rate. Across zero
      // build the opposite lock at the normal rate, even on a small correction.
      let remaining = dt;
      if (target * this.steer <= 0) {
        const rate = Math.max(lim, Math.abs(this.steer)) / (bike ? .06 : sx ? .085 : .115);
        remaining -= Math.min(dt, Math.abs(this.steer) / rate);
        this.steer = approach(this.steer, 0, rate * dt);
      }
      this.steer = approach(this.steer, target, lim * remaining / (three ? .18 : curve(as, bike ? BIKE_TIME : KEY_TIME)));
      if (bike && dt > 0) ahead = this.ahead + ((this.steer - was) / dt - this.ahead) * Math.min(1, dt / .03);
    } else {
      // Analogue stick, aircraft, boats and scripted drives keep their response.
      const lim = pad ? curve(as, [0, 1, 10, .9, 20, .62, 35, .36, 60, .2]) : curve(as, [0, 1, 6, .92, 12, .66, 20, .43, 32, .27, 55, .15]);
      if (pad) sx = Math.sign(sx) * Math.pow(Math.abs(sx), 1.5);
      const tgt = sx * lim, against = tgt * this.steer < 0 || Math.abs(tgt) < .01;
      const rate = (pad ? 7 : curve(as, [0, 2.6, 15, 2, 35, 1.35])) * (against ? 1.9 : 1) * Math.max(.45, lim);
      this.steer = approach(this.steer, tgt, rate * dt);
    }
    this.ahead = ahead; K.steer = clamp(this.steer + ahead * BIKE_LEAD, -1, 1); K.handbrake = get('handbrake');
    if (v.type === 'heli') { K.lift = (pad ? up - dn : get('jump') - get('crouch')); K.pitch = pad ? I.axis('back', 'fwd') : get('fwd') - get('back'); K.roll = sx; K.steer = pad ? get('radioNext') - get('lights') : get('use') - get('melee'); K.throttle = 0; K.brake = 0; return; } if (this.two || v.spec?.cls === 'jetski') K.roll = this.steer;
    v.horn = on && I.held('horn'); if (tap('lights')) { v.headlights = (v.headlights + 1) % 3; this.headAuto = false; } if (tap('siren') && /police|ambul|bomber|fire|patrul|swat/.test(`${v.spec?.id} ${v.spec?.role} ${v.spec?.cls}`)) v.siren = !v.siren; if (tap('radioNext')) { c.audio?.radio?.next?.(1); if (!this.two && !P.ent.ikR) P.play('car_reach', { upper: true, mask: 'armR', fade: .2 }); }
    if (this.headAuto && (c.env.state.lamps ?? 0) < .1) { v.headlights = 0; this.headAuto = false; }
    if (v.spec?.cls === 'moto') K.pitch = -get('sprint');
    // indicators: Q / E, cancel themselves after the corner
    if (!pad) { const l = tap('melee'), r = P.intent.useTap && !P.interact.current; if (r) P.intent.useTap = false; if (l || r) { const s = l ? -1 : 1; v.indicators = (v.indicators === s ? 0 : v.indicators === -s ? 2 : s) as any; this.indYaw = quat.yawOf(v.quat as any); } } if (v.indicators === 1 || v.indicators === -1) { const turned = wrapAngle(quat.yawOf(v.quat as any) - this.indYaw) * -v.indicators; if (turned > .7 && Math.abs(this.steer) < .12) v.indicators = 0; }
    // Maca's skill: time stretches while she threads the gap
    const f = P.leads.spec(P.who).skill === 'focus' && on && I.held('crouch') && this.focus > .02 && as > 3; if (f !== this.focusing) { this.focusing = f; P.setSlow('focus', f ? .42 : null); c.events.emit('focus', { on: f }); } this.focus = clamp(this.focus + (f ? -dt / .42 / 7 : dt / 24), 0, 1);
    // on the roof or under water: get out
    const u = v3.rot(this.upv, UP, v.quat as any); this.flipT = u[1] < .25 && as < 2 ? this.flipT + dt : 0; if (P.waterY > (P.p[1] as number) + 1.05 && !this.two && v.type !== 'boat') { this.go(); return; }
  }
  private passenger() {
    const P = this.P, v = this.v!, speed = Math.abs(v.speed);
    if (P.waterY > P.p[1] + 1.05 && v.type !== 'boat') { this.go(); return; }
    if (P.locked) return;
    if (P.intent.enterTap) {
      P.intent.enterTap = false;
      if (speed < 2) { this.go(); return; }
      if (!this.wantOut) P.ctx.events.emit('passengerStop', { v, who: P.ent });
      this.wantOut = 1;
    }
    if (this.wantOut && speed < .8) this.go();
    else if (this.wantOut && speed > 3.4 && P.intent.enterHeld > .38) this.bail();
  }

  // ---------------------------------------------------------------- getting out
  private go() {
    if (this.phase !== 'drive' && this.phase !== 'start' && this.phase !== 'shut') return;
    this.phase = 'unbelt';
    this.script = this.alight();
  }
  leave(): Promise<void> {
    const P = this.P;
    if (this.busy) this.cancel();
    if (P.state !== this || !this.v) return Promise.resolve();
    if (!this.seated && this.free) { P.go(P.foot); P.unplay(.2); return Promise.resolve(); }
    // During an entry animation the first driving tick starts the queued exit.
    return new Promise(res => {
      this.after.push(res);
      if (!this.script && this.phase === 'drive') this.go();
    });
  }
  private *alight(): Script {
    const P = this.P, v = this.v!, I = P.intent, S = P.bodyScale, D = dimsOf(v), hot = ((P.ctx.police as any)?.stars ?? (P.ctx.police as any)?.level ?? 0) > 0, hurry = I.sprint || P.ctx.input.held('sprint'); this.phase = 'unbelt'; this.wantOut = 0; this.steer = this.throttle = 0; let a = this.a = access(v, this.seat, S); this.fit(1);
    if (this.seat === 0) { v.ctrl.throttle = 0; v.ctrl.brake = 1; for (let t = 0; t < 2 && Math.abs(v.speed) > .5; t += this.dt) { this.follow(this.dt); yield; } }
    if (P.waterY > (P.p[1] as number) + 1.05) { const x = a.side * (D[0] / 2 + .45), w = flat(v, x, a.root[2], [0, 0, 0]); w[1] = Math.min(P.p[1] + .4, P.waterY - 1.35); v.openDoor?.(this.seat, true); P.warp(w, quat.yawOf(v.quat as any) + a.side * 1.4); P.go(P.swim); return; }
    const up = v3.rot(this.upv, UP, v.quat as any)[1]; if (up < .3 && a.body === 'car') { this.crawl(); return; }
    // which side is free?
    const E = (x: Access): [number, number] => x.body === 'car' && !x.way.length ? [x.root[0] + x.side * Math.max(.98 * S, Math.abs(x.handle[0]) + .34 - x.side * x.root[0]), x.root[2] + .16 * S] : x.way.length ? [x.stand[0], x.stand[1]] : x.body === 'moto' ? [x.root[0] + .55 * S, x.root[2] - .04] : x.body === 'cycle' ? [x.root[0] + .52 * S, x.root[2] - .05] : [x.root[0] + x.side * Math.max(.6, D[0] / 2 + .4), x.root[2]]; const to = [0, 0, 0]; let e = E(a), ok = this.room(v, e[0], e[1], to, a.side * D[0] * .4); if (!ok && a.body === 'car' && !a.way.length) for (const j of this.seat < 2 ? [1 - this.seat] : v.seats.map((_, k) => k).filter(k => k > 1 && k !== this.seat)) { if (j >= v.seats.length || v.seats[j]) continue; const b = access(v, j, S), eb = E(b); if (!b.door || b.way.length || !this.room(v, eb[0], eb[1], to, b.side * D[0] * .4)) continue; yield* this.across(j); this.phase = 'unbelt'; a = this.a; e = eb; ok = true; break; }
    if (!ok) { const w = D[0] / 2 + .5; for (const [x, z] of [[a.side * w, a.root[2] - 1.1], [-a.side * w, a.root[2] - 1.1], [a.side * w, a.root[2] + 1], [0, -D[2] / 2 - .55], [0, D[2] / 2 + .55], [-a.side * w, a.root[2]]]) if (this.room(v, x, z, to)) { P.warp(to, quat.yawOf(v.quat as any) + a.side * 1.4); P.go(P.foot, { speed: 0 }); return; } const h = [v.pos[0] as number, (v.pos[1] as number) + D[1] + .05, v.pos[2] as number]; P.warp(h); P.go(P.foot, { speed: 0 }); return; }
    const own = a.door && !a.way.length, L = a.from > 0 ? 'l' : 'r'; if (this.enteredSeat === 0 && !hurry && !hot && a.body !== 'cycle') { v.engineOn = false; if (this.headAuto || v.headlights) { v.headlights = 0; this.headAuto = false; } } if (this.enteredSeat === 0 && v.indicators && !hot) v.indicators = 0;
    if (a.door) { if (own) { P.play([`car_open_in_${L}`], { upper: true, fade: .12, speed: hurry ? 1.7 : 1.25 }); this.grab = { hand: a.side > 0 ? 'ikL' : 'ikR', l: [a.handle[0] - a.side * .1, a.handle[1] - .06, a.handle[2] + .16], door: true }; } let opened = false; for (let t = 0; t < 1; t += this.dt) { this.follow(this.dt); if (!opened && t > (hurry ? .12 : .2)) { opened = true; v.openDoor?.(a.seat, true); } if (this.doorK(v, a.seat) > (own ? .4 : .6) && t > .22) break; yield; } this.grab = null; }
    // out: the root track of the clip, warped to where the ground really is
    this.phase = 'out'; const b = a.body, hi = a.rise > .2, c = P.clip(b === 'moto' ? ['moto_dismount'] : b === 'cycle' ? ['bike_dismount'] : b === 'deck' ? [] : b === 'boat' ? ['$_sit_stand_up_chair_01'] : [`car_exit_${L}${hi ? '_high' : ''}`, `car_exit_${L}`]), Dn = c ? P.clipDur(c) : .5, kv = hurry ? 1.55 : 1.16, r0 = c ? [...P.rootAt(c, 0)!] : [0, 0, 0, 0], r1 = c ? [...P.rootAt(c, Dn)!] : [.6, 0, 0, a.side * .6]; if (c) P.play(c, { fade: .18, speed: kv, hold: true }); const cs = Math.cos(a.yaw), sn = Math.sin(a.yaw), inside = a.way.length > 0, ex = inside ? a.start[0] : e[0], kx = a.yaw ? S : Math.abs(ex - a.root[0]) / Math.max(.2, Math.abs(r1[0] - r0[0])), y0 = P.p[1], floor = inside ? (v.pos[1] as number) + a.floor : P.floorAt(to[0], y0 + .5, to[2], 5), y1 = Math.max(floor, y0 - .8), drop = r0[1] - r1[1], lean = P.tilt ? P.tilt.slice() : ID; let rel = false; if (this.near > 0) { /* the seat was pushed forward: go on from where the body is drawn */ const y = quat.yawOf(v.quat as any); P.pp[0] = P.p[0] += Math.sin(y) * this.near; P.pp[2] = P.p[2] += Math.cos(y) * this.near; }
    for (let t = 0; t < Dn;) {
      t = Math.min(Dn, t + this.dt * kv); const u = t / Dn, r = c ? P.rootAt(c, t)! : [r1[0] * ease.soft(u), 0, 0, r1[3] * u], lx = (r[0] - r0[0]) * kx * (c ? 1 : a.side), lz = (r[2] - r0[2]) * S, x = a.root[0] + cs * lx + sn * lz, z = a.root[2] - sn * lx + cs * lz, w = flat(v, x, z, [0, 0, 0]), g = toWorld(v, a.root, [0, 0, 0]), f = flat(v, a.root[0], a.root[2], [0, 0, 0]), k = 1 - smooth(.05, .6, u), h = Math.abs(drop) > .05 ? sat((r0[1] - r[1]) / drop) : smooth(.14, .72, u); if (k > .001) { const q = P.tilt ??= [0, 0, 0, 1]; quat.slerp(q, ID, lean, k); } else P.tilt = null;
      const yv = quat.yawOf(v.quat as any), nf = this.near * (1 - smooth(0, .4, u)); P.place(w[0] + (g[0] - f[0]) * k + Math.sin(yv) * nf, y0 + (y1 - y0) * h, w[2] + (g[2] - f[2]) * k + Math.cos(yv) * nf, yv + a.yaw + r[3], this.dt); P.gait(0, 0, 0, 0, 'sit'); this.hands = (b === 'moto' || b === 'cycle' || b === 'deck') && u < .66; if (!rel && u > .16) { rel = true; this.release(); } if (!inside && u > .84 && I.mag > .3) break; if (u < 1) yield; } if (!rel) this.release();
    if (inside) { P.unplay(.2); for (let k = a.way.length - 1; k >= 0; k--) { const w = a.way[k], n = k ? a.way[k - 1] : [a.stand[0], 0, a.stand[1]]; yield* this.step([w[0], w[2], Math.atan2(n[0] - w[0], n[2] - w[2])], { speed: 1.35, floor: a.floor, crouch: a.stoop }); } P.vehicle = null; const g = this.ground(a.stand[0], a.stand[1]); yield* this.step([a.stand[0], a.stand[1], relYaw(v, yawOf(to[0] - (v.pos[0] as number), to[2] - (v.pos[2] as number)))], { speed: 1.3, floor: g - (v.pos[1] as number) }); }
    // done: whoever does not run pushes the door shut
    const fall = P.p[1] - floor > .3; P.tilt = null; if (a.door && !hurry) { this.shuts.push({ v, i: a.seat, t: inside ? .3 : .24 }); } const back = own && !hurry && !fall && I.mag < .25, vx = v; this.phase = 'after'; P.go(P.foot, fall ? { speed: .8, dir: P.y1, vy: 0 } : { speed: I.mag > .3 ? 1.1 : 0, dir: I.mag > .3 ? I.yaw : P.y1 }); P.unplay(.24); if (own && !hurry && !fall) { P.play([`car_shut_${a.side > 0 ? 'l' : 'r'}`], { upper: true, fade: .14, speed: 1.05 }); if (back) { const w = flat(vx, a.side * (Math.abs(a.handle[0]) + .72), a.handle[2] - .5, [0, P.p[1], 0]); void P.intent.drive(w, { speed: 1.1, stop: .12, timeout: 1.6, user: true }); } }
  }
  /** out of a car that lies on its roof or side: on hands and knees through a window */
  private crawl() { const P = this.P, v = this.v!, D = dimsOf(v), to = [0, 0, 0], y = quat.yawOf(v.quat as any); for (const [x, z] of [[D[0] / 2 + .7, 0], [-D[0] / 2 - .7, 0], [0, -D[2] / 2 - .7], [0, D[2] / 2 + .7], [D[0] / 2 + 1.3, 0], [-D[0] / 2 - 1.3, 0]]) if (this.room(v, x, z, to)) { const yaw = y + Math.atan2(x, z); (v as any).smash?.(0); const b = P.ent.bonePos('pelvis', [0, 0, 0]) as number[], from = isFinite(b[0]) && !(P.ent as any).stub ? [b[0] - to[0], b[1] - .5 - to[1], b[2] - to[2]] : [0, 0, 0]; P.warp(to, yaw); P.go(P.foot, { speed: 0 }); P.play(['getup_f', 'getup_b'], { fade: .02, speed: 1.05 }); P.easeFrom(from, .75); return; } this.drop(); }
  /** out at once, no animation (teleports, death) */
  drop() { const P = this.P, v = this.v; if (P.state !== this || !v) return; const D = dimsOf(v), a = access(v, this.seat, 1), w = D[0] / 2 + .5, o = [0, 0, 0]; let ok = false; for (const [x, z] of [[a.side * w, a.root[2]], [-a.side * w, a.root[2]], [0, -D[2] / 2 - .6], [0, D[2] / 2 + .6], [a.side * (w + .8), 0], [-a.side * (w + .8), 0]]) if (this.room(v, x, z, o)) { ok = true; break; } if (!ok) { o[0] = (v.pos[0] as number) + 1.5; o[1] = v.pos[1] as number; o[2] = v.pos[2] as number; } P.warp(o); P.go(P.foot, { speed: 0 }); }
  /** jump out of a moving vehicle */
  bail() { this.phase = 'out'; this.script = this.jump(); }
  private *jump(): Script {
    const P = this.P, v = this.v!, a = this.a = access(v, this.seat, P.bodyScale), y = quat.yawOf(v.quat as any); this.fit(1); this.wantOut = 0; this.phase = 'out'; const two = this.two; let sx = a.side; if (two) sx = this.steer > .1 ? 1 : -1;
    if (!two && a.door) { v.openDoor?.(a.seat, true); const c = P.clip([`car_exit_${a.from > 0 ? 'l' : 'r'}`]); if (c && !a.way.length) { P.play(c, { fade: .12, speed: 1.9, from: .06, hold: true }); for (let t = .06; t < .5;) { t += this.dt * 1.9; const r = P.rootAt(c, t)!; this.leanTo(1); const w = toWorld(v, [a.root[0] + r[0], a.root[1], a.root[2] + r[2]], this.w); P.place(w[0], w[1], w[2], quat.yawOf(v.quat as any) + r[3], this.dt); yield; } } }
    const u = v.vel ?? NIL, k = Math.hypot(u[0] as number, u[2] as number), D = dimsOf(v), o = flat(v, sx * (two && v.spec?.cls !== 'trimoto' ? .75 : D[0] / 2 + .42), a.root[2], [0, 0, 0]); o[1] = (v.pos[1] as number) + (two ? .35 : .22); const out = [(u[0] as number) * .95 + Math.cos(y) * sx * 2.3, 1.1, (u[2] as number) * .95 - Math.sin(y) * sx * 2.3]; for (let i = 0; i < 3; i++) P.p[i] = P.pp[i] = o[i]; P.tilt = null; P.go(P.foot); P.vitals.tumble(out, 1.1 + k * .07); if (k > 6) P.vitals.damage({ amount: (k - 5) * 2.1, type: 'impact', point: o, dir: [0, 1, 0], impulse: 0 }); P.ctx.events.emit('bailOut', { v, speed: k });
  }
  /** thrown off or out by force, m/s on top of the speed of the vehicle */
  eject(up: number[]) { const P = this.P, v = this.v!, vel = v.vel ?? NIL, two = this.two, o = two ? toWorld(v, [this.a.root[0], this.a.root[1] + .1, this.a.root[2]], [0, 0, 0]) : [v.pos[0] as number, (v.pos[1] as number) + dimsOf(v)[1] * .75, v.pos[2] as number]; for (let i = 0; i < 3; i++) P.p[i] = P.pp[i] = o[i]; P.tilt = null; P.go(P.foot); P.vitals.tumble([(vel[0] as number) + up[0], (vel[1] as number ?? 0) + up[1], (vel[2] as number) + up[2]], 1.6); }
  /** the vehicles system says that the machine stopped faster than its rider */
  private thrown(vel: number[], speed: number) { const P = this.P, v = this.v!; this.off = { v, t: P.ctx.time.now }; const u = v.vel ?? NIL, o = toWorld(v, [this.a.root[0], this.a.root[1] + .16, this.a.root[2]], [0, 0, 0]); for (let i = 0; i < 3; i++) P.p[i] = P.pp[i] = o[i]; P.tilt = null; void u; P.go(P.foot); P.vitals.tumble([vel[0] * .92, vel[1] + 1.1 + Math.min(3, speed * .12), vel[2] * .92], 1.4 + speed * .06); if (speed > 5) P.vitals.damage({ amount: (speed - 4.5) * 3.1, type: 'impact', point: o, dir: [0, 1, 0], impulse: 0 }); v.engineOn = false; P.ctx.events.emit('bailOut', { v, speed, thrown: true }); }

  // ---------------------------------------------------------------- blows
  /** what the body feels when the cabin stops: change of velocity within a tenth of a second */
  private jolt(dt: number) { const P = this.P, v = this.v!, u = v.vel ?? NIL, R = this.vel, n = R.length, now = R[this.velN++ % n]; for (let i = 0; i < 3; i++) now[i] = u[i] as number; this.hitT -= dt; if (this.velN <= n || this.two) return; const old = R[this.velN % n], d = Math.hypot(now[0] - old[0], (now[1] - old[1]) * .7, now[2] - old[2]); if (d > 6.9 && this.hitT <= 0) { this.hitT = .7; this.velN = 0; P.vitals.damage({ amount: 100 * (d - 6.9) / 18.1, type: 'impact', point: P.p.slice(), dir: [(old[0] - now[0]) / d, .1, (old[2] - now[2]) / d], impulse: 0, weapon: 'crash' }); if (d > 9) P.play(['hit_f', 'flinch'], { upper: true, fade: .06 }); } }
  private crashT = 0;
  private crash(e: any) { const P = this.P; if (!e || P.state !== this || (e.v !== this.v && e.other !== this.v)) return; const s = Math.abs(e.speed ?? 0), n = P.ctx.time.now; if (s < 2 || n - this.crashT < .25) return; this.crashT = n; P.cam.crash(s, e.pos, this.v!); }
  /** doors that swing shut behind us, also after we walked away */
  tick(dt: number) { for (let i = this.shuts.length - 1; i >= 0; i--) { const s = this.shuts[i]; if ((s.t -= dt) > 0) continue; if (!s.v.removed && !(s.v.seats?.[s.i])) s.v.openDoor?.(s.i, false); this.shuts.splice(i, 1); } }
}
const TQ = [0, 0, 0, 1], UP = [0, 1, 0], FW = [0, 0, 1], NIL = [0, 0, 0];
