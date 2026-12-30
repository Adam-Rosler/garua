// How the two cars and the two drivers get from one place to another: cars at 60 Hz, people on their own feet.
import { clamp, wrapAngle } from '../../../core/math';
import type { Actor, V3Like, Vehicle } from '../../../core/types';
import type { Body } from '../../cast';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { d2, floorAt, yawTo } from '../../util';

/** Brings a car to a halt on a straight line. It runs with the physics, not
 * with the picture: a pose given once per picture frame moved the solid body
 * several times as far when the frame rate was low. It then ran past its mark
 * or hit the road, and the car was thrown back. */
export class Braking {
  stopped = false;
  /** false: stands on its starting mark */
  go = false;
  t = 0;
  private rest = 0;
  private readonly q: number[];
  constructor(private g: Game, readonly v: Vehicle, private from: P3, private to: P3, private yaw: number, private secs: number, private steer: (u: number) => number = () => 0) {
    this.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
    g.wheels.add(this as any);
  }
  get u() { return clamp(this.t / this.secs, 0, 1); }
  /** standing on its mark, and the body has been told so */
  get done() { return this.stopped || this.rest > 2; }
  fixed(dt: number) {
    if (this.stopped || this.v.removed) return;
    if (this.go) this.t += dt;
    const { from: a, to: b, u } = this, k = 1 - (1 - u) ** 2.35, speed = !this.go ? 0 : 2.35 * (1 - u) ** 1.35 / this.secs;
    const x = a[0] + (b[0] - a[0]) * k, z = a[2] + (b[2] - a[2]) * k;
    if (u >= 1) this.rest++;
    this.v.setRail([x, floorAt(this.g.ctx, x, z, Math.max(a[1], b[1]) + 1), z], this.q, [(b[0] - a[0]) * speed, 0, (b[2] - a[2]) * speed], this.steer(u));
  }
  stop() { this.stopped = true; this.g.wheels.delete(this as any); }
  /** Lets go of a car at rest: brakes on, and nothing left over from the drive. */
  release() {
    const v = this.v, still = v.mode === 'rail';
    this.stop();
    if (v.removed) return;
    v.ctrl.throttle = 0;
    v.ctrl.brake = v.ctrl.handbrake = 1;
    v.braking = false;
    v.toSim();
    if (still && v.body) this.g.ctx.physics?.setVel?.(v.body, [0, 0, 0], [0, 0, 0]);
  }
}

/** a point beside a car as it stands now: x metres to its left, z metres ahead of its middle */
export function beside(g: Game, v: Vehicle, x: number, z: number): P3 {
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), p: P3 = [v.pos[0] + c * x + s * z, v.pos[1], v.pos[2] - s * x + c * z];
  p[1] = floorAt(g.ctx, p[0], p[2], v.pos[1] + .6);
  return p;
}
/** the same point the other way round: [left, ahead] */
export function within(v: Vehicle, p: V3Like): [number, number] {
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), x = p[0] - v.pos[0], z = p[2] - v.pos[2];
  return [x * c - z * s, x * s + z * c];
}

export function setActorPose(g: Game, a: Actor, p: V3Like, yaw: number) {
  a.pos[0] = p[0];
  a.pos[1] = floorAt(g.ctx, p[0], p[2], p[1] + 0.6);
  a.pos[2] = p[2];
  a.yaw = yaw;
  a.quat[0] = 0;
  a.quat[1] = Math.sin(yaw / 2);
  a.quat[2] = 0;
  a.quat[3] = Math.cos(yaw / 2);
  g.ctx.ents.moved(a);
}

export interface StrideOpt {
  /** m/s once he is under way */ speed?: number;
  /** what he faces: a point, or the way he goes */ face?: V3Like | 'ahead';
  /** what he faces when he gets there */ then?: V3Like;
  /** where his eyes stay */ eyes?: Actor;
}
/** the newest walk of an actor replaces the one before */
const walks = new WeakMap<Actor, object>();

/** Walks somebody through the marks without turning his back: forwards,
 * sideways or backing off. The legs only step when the body says how fast it
 * goes, so the pace is written down with every move. True on arrival. */
export function stride(s: Scr, b: Body, marks: P3[], o: StrideOpt = {}): Promise<boolean> {
  const g = s.g, a = b.a, token = {}, top = o.speed ?? 1.5, acc = 5 + top * 2;
  let i = 0, v = 0;
  walks.set(a, token);
  b.stop();
  b.puppet = true;
  const halt = () => {
    if (walks.get(a) !== token) return;
    walks.delete(a);
    b.puppet = false;
    a.gait.speed = a.gait.strafe = a.gait.turn = 0;
    if (a.vel) a.vel[0] = a.vel[2] = 0;
  };
  s.f.defer(halt);
  return s.f.poll(dt => {
    if (walks.get(a) !== token) return { ok: false };
    if (!b.alive || a.ragdoll || a.seat) { halt(); return { ok: false }; }
    while (i < marks.length - 1 && d2(a.pos, marks[i]) < .3) i++;
    const to = marks[i];
    let left = d2(a.pos, to);
    const dir = yawTo(a.pos, to);
    if (i === marks.length - 1 && left < .012) { halt(); return { ok: true }; }
    for (let k = i; k < marks.length - 1; k++) left += d2(marks[k], marks[k + 1]);
    v = Math.min(top, v + acc * dt, Math.sqrt(2 * acc * left) + .04);
    const step = Math.min(v * dt, d2(a.pos, to)), was = a.yaw ?? dir;
    const at = left < .6 && o.then || o.face, want = at === 'ahead' ? dir : at ? yawTo(a.pos, at) : was;
    const yaw = wrapAngle(was + clamp(wrapAngle(want - was) * 9, -7, 7) * dt), rel = wrapAngle(dir - yaw);
    setActorPose(g, a, [a.pos[0] + Math.sin(dir) * step, a.pos[1], a.pos[2] + Math.cos(dir) * step], yaw);
    a.gait.speed = Math.cos(rel) * v;
    a.gait.strafe = Math.sin(rel) * v;
    a.gait.turn = wrapAngle(yaw - was) / Math.max(dt, 1e-3);
    if (a.vel) { a.vel[0] = Math.sin(dir) * v; a.vel[2] = Math.cos(dir) * v; }
    if (o.eyes) a.lookAt = [o.eyes.pos[0], o.eyes.pos[1] + 1.55, o.eyes.pos[2]];
    return null;
  }, 'stride').then(r => r.ok);
}
/** ducks into a car: standing, the head would pass through the roof while he sits down */
export async function boardLow(s: Scr, b: Body, v: Vehicle): Promise<boolean> {
  const a = b.a;
  // a fighting stance over the whole body would keep him upright
  a.stop?.(undefined, 0.3);
  const off = s.f.every(() => {
    const p = v.doorPos(0, [0, 0, 0]);
    a.gait.crouch = !a.seat && d2(p, a.pos) < 1 ? 1 : 0;
  });
  try { return await b.board(v, 0, () => s.f.alive); } finally { off(); a.gait.crouch = 0; }
}
