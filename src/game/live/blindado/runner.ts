// One vehicle of the convoy, driven along the measured carriageway by how far
// it is and how far to the right. In a shot it is on exact rails. In play it is
// an ordinary car with pedals and a steering wheel, so it can be rammed.
import { clamp, damp, wrapAngle } from '../../../core/math';
import type { Vehicle } from '../../../core/types';
import type { Wheel } from '../../drive';
import type { Game } from '../../game';
import { d2, floorAt, yawTo } from '../../util';
import type { Coast } from './road';

type Pilot = Vehicle & { toRail?(): void; teleport?(p: number[], yaw?: number): void; wreck?: boolean };
/** What the driver would like right now: metres per second, metres to the right. */
export interface Wish { speed: number; r: number; /** m/s² */ push?: number; brake?: number }

export class Runner {
  stopped = false;
  s: number; r: number;
  speed = 0;
  /** seconds without getting on */
  stuck = 0;
  /** set by the vehicle in front; 1e9 = free */
  ahead = 1e9;
  private slide = 0;
  private yaw: number;
  private pitch = 0;
  private back = 0;

  constructor(private g: Game, private C: Coast, readonly v: Pilot, public wish: (dt: number) => Wish, private peers: Set<Runner>) {
    const q = C.find(v.pos);
    this.s = q.s; this.r = q.r; this.yaw = v.yaw ?? 0;
    v.engineOn = true;
    peers.add(this);
    // The game steps everything in this set at 60 Hz before the physics.
    g.wheels.add(this as unknown as Wheel);
  }
  /** The game calls this through its list of scripted drivers. */
  set() { }
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.peers.delete(this);
    this.g.wheels.delete(this as unknown as Wheel);
    const v = this.v;
    if (v.removed) return;
    if (v.mode === 'rail') v.toSim?.();
    if (v.seats?.[0] === this.g.ctx.player?.ent) return;
    v.ctrl.throttle = 0; v.ctrl.steer = 0; v.ctrl.brake = 1;
  }

  /** Put it on the road, already rolling. Exact rails until `loose`. */
  place(s: number, r: number, speed: number) {
    const v = this.v, o = this.C.ground(this.g, s, r);
    this.s = s; this.r = r; this.speed = speed;
    this.slide = this.stuck = this.back = 0;
    this.yaw = o.yaw;
    v.toRail?.();
    if (v.teleport) v.teleport(o.p, o.yaw);
    else { for (let i = 0; i < 3; i++) (v.pos as number[])[i] = o.p[i]; v.yaw = o.yaw; }
    v.engineOn = true;
    this.pose(0);
  }
  /** From rails to springs, tyres and pedals, at the speed it has. */
  loose() { if (this.v.mode === 'rail') this.v.toSim(); }

  fixed(dt: number) {
    const v = this.v;
    if (this.stopped || v.removed || v.wreck || v.hp <= 0) return;
    const w = this.wish(dt);
    this.look();
    let top = w.speed;
    if (this.ahead < 1e8) top = Math.min(top, Math.max(0, this.leader + (this.ahead - 5) * .7));
    if (v.mode === 'rail') {
      this.speed += clamp(top - this.speed, -(w.brake ?? 6) * dt, (w.push ?? 3.4) * dt);
      this.s = clamp(this.s + this.speed * dt, 0, this.C.len);
      // A steering wheel cannot move a car that stands still.
      const reach = clamp(this.speed * .2, 0, 2.6), want = clamp((w.r - this.r) * 1.5, -reach, reach);
      this.slide = damp(this.slide, want, 4.5, dt);
      this.r += this.slide * dt;
      this.pose(dt);
      v.braking = top < this.speed - .6;
    } else if (v.mode === 'sim') this.pedals(dt, top, w.r);
  }

  private pose(dt: number) {
    const v = this.v, o = this.C.at(this.s, this.r), long = (v.spec?.wheelbase ?? 2.8) / 2;
    const aim = o.yaw - Math.atan2(this.slide, Math.max(3, this.speed));
    this.yaw = dt ? wrapAngle(this.yaw + clamp(wrapAngle(aim - this.yaw), -1.8 * dt, 1.8 * dt)) : o.yaw;
    const f = [Math.sin(this.yaw), Math.cos(this.yaw)], c = this.g.ctx, h = o.p[1] + .6;
    const y1 = floorAt(c, o.p[0] + f[0] * long, o.p[2] + f[1] * long, h);
    const y0 = floorAt(c, o.p[0] - f[0] * long, o.p[2] - f[1] * long, h);
    const tilt = -Math.atan2(clamp(y1 - y0, -.9, .9), long * 2);
    this.pitch = dt ? damp(this.pitch, tilt, 9, dt) : tilt;
    const sy = Math.sin(this.yaw / 2), cy = Math.cos(this.yaw / 2), sp = Math.sin(this.pitch / 2), cp = Math.cos(this.pitch / 2);
    v.setRail([o.p[0], (y0 + y1) / 2, o.p[2]], [cy * sp, sy * cp, -sy * sp, cy * cp],
      [f[0] * this.speed, 0, f[1] * this.speed], clamp(this.slide * .22 - wrapAngle(aim - this.yaw) * 2, -1, 1));
  }

  private pedals(dt: number, top: number, r: number) {
    const v = this.v, q = this.C.find(v.pos, this.s), sp = Math.hypot(v.vel[0], v.vel[2]);
    this.s = q.s; this.r = q.r; this.speed = sp;
    const t = this.C.at(this.s + clamp(5 + sp * .62, 7, 20), r).p, e = wrapAngle((v.yaw ?? 0) - yawTo(v.pos, t));
    // Turned round or pressed against something: back off first.
    if (this.back > 0) this.back -= dt;
    else if (top > 3 && sp < 1.2) { this.stuck += dt; if (this.stuck > 1.6) { this.back = 1.5; this.stuck = .4; } }
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    const rear = this.back > 0, miss = top - sp;
    // Full lock at speed only makes the tyres scream.
    const lock = clamp(16 / Math.max(6, sp), .4, 1);
    v.ctrl.steer = clamp(e * (rear ? -1.6 : 2.3), -lock, lock);
    v.ctrl.throttle = rear ? -.7 : top < .3 ? 0 : clamp(miss * .5 + sp * .02, 0, 1);
    v.ctrl.brake = top < .3 ? 1 : !rear && miss < -1.2 ? clamp(-miss * .18, 0, .9) : 0;
    v.ctrl.handbrake = top < .3 && sp < 1 ? 1 : 0;
  }

  private leader = 0;
  /** The next vehicle in the same lane, bumper to bumper. */
  private look() {
    this.ahead = 1e9;
    const half = (this.v.spec?.dims?.[2] ?? 4.4) / 2;
    for (const o of this.peers) {
      if (o === this || o.v.removed || Math.abs(o.r - this.r) > 1.75) continue;
      const gap = o.s - this.s - half - (o.v.spec?.dims?.[2] ?? 4.4) / 2;
      if (gap > -2 && gap < Math.min(this.ahead, 8 + this.speed * 1.6)) { this.ahead = gap; this.leader = o.speed; }
    }
  }
  /** metres between the two, nose to nose */
  from(o: { pos: ArrayLike<number> }) { return d2(this.v.pos, o.pos as number[]); }
}
