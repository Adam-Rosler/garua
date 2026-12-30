import { LanePoint, TURN, type RoadGraph } from '../nav/graph';
import type { Agent, Body, Seg } from './agent';
import type { Backout } from './backout';
import type { Sim } from './sim';
import { depth } from './geom';
import { LAYER, type Ctx } from '../../core/types';
import type { Phys } from '../../phys/service';

// Rear-axle arc in local coordinates. The vehicle backs around the
// entrance, stops, changes gear, and steers onto the exit lane.
export class PullOut {
  readonly start: number;
  readonly shift: number;
  readonly end: number;
  readonly rate: number;
  readonly radius: number;
  readonly angle: number;
  readonly direction: number;
  readonly sign: number;
  readonly first: number;
  readonly a: LanePoint;
  readonly b: LanePoint;
  readonly x: number;
  readonly z: number;
  readonly t: number;
  readonly u: number;

  constructor(g: RoadGraph, inbound: number, c: number, readonly length: number, readonly wb: number, readonly of: number, radius = 1.22, fraction = -1, straight?: {station: number, sign: number}) {
    if (straight) {
      const r = this.radius = wb * radius, s = straight.station;
      const p = this.a = g.point(inbound, s, new LanePoint());
      this.b = g.point(inbound, s + 2*r, new LanePoint());
      this.x = p.x; this.z = p.z;
      this.t = this.u = 0;
      this.sign = straight.sign; this.angle = Math.PI; this.first = Math.PI / 2;
      this.direction = Math.atan2(-p.tz, -p.tx);
      this.start = length-wb-of; this.end = 2*r + wb + of;
      this.rate = Math.PI * r / (this.end - this.start);
      this.shift = (this.start + this.end) * .5;
      return;
    }
    const m = g.succ[g.so[c]];
    const A = this.a = g.point(inbound, g.len[inbound], new LanePoint());
    const B = this.b = g.point(m, 0, new LanePoint());
    const X = B.x - A.x, Z = B.z - A.z;
    const r = this.radius = Math.max(2.7, wb * radius);
    const arg = Math.atan2(A.tz * B.tx - A.tx * B.tz, -A.tx * B.tx - A.tz * B.tz);
    const sign = this.sign = arg < 0 ? -1 : 1, angle = this.angle = Math.abs(arg);
    this.direction = Math.atan2(-A.tz, -A.tx);
    // Find a reverse/forward split that fits the length of this junction.
    const cross = A.tx * B.tz - A.tz * B.tx, dot = A.tx * B.tx + A.tz * B.tz;
    const p = X * A.tx + Z * A.tz, q = Z * A.tx - X * A.tz;
    const rear = length - wb - of;
    let best = Infinity, t = 0, u = 0, phi = 0;
    const trial = (f: number) => {
      const x = r * (2 * Math.sin(f) - Math.sin(angle));
      const z = r * sign * (1 - 2 * Math.cos(f) + Math.cos(angle));
      const e = Math.abs(cross) < .015 ? -(p - x) * .5 : (z - q) / cross;
      const d = p + e * dot - x;
      const err = Math.abs(e * cross + q - z);
      const excess = Math.max(0, d - g.len[c] * .5, -g.len[inbound] + length - d - rear, e + wb - g.len[m] * .5);
      const cost = err * 100 + excess * 10 + Math.abs(d) * .75 + Math.abs(e + wb) * .3 + (angle-f) * .4;
      if (cost < best) { best = cost; t = d; u = e; phi = f; }
    };
    if (fraction < 0) for (let i = 0; i <= 48; i++) trial(angle * i / 48);
    // In almost parallel lanes, cancellation of the two arcs determines
    // the lateral offset. Refine the arc split instead of dividing by zero.
    for (let step = fraction < 0 ? angle / 96 : 0; step > 1e-6; step *= .5) {
      const base = phi;
      trial(Math.max(0, base-step)); trial(Math.min(angle, base+step));
    }
    if (fraction >= 0) { best = Infinity; trial(fraction * angle); }
    this.first = phi; this.t = t; this.u = u;
    this.x = A.x + t * A.tx; this.z = A.z + t * A.tz;
    const margin = Math.min(Math.max(0, g.len[m] - of - .15), Math.max(0, u + wb));
    this.end = g.len[c] + margin + of;
    this.start = Math.min(this.end - 1, Math.max(length - g.len[inbound], t + rear));
    const dist = Math.max(.1, r * angle + Math.max(0, margin - u - wb));
    this.rate = dist / (this.end - this.start);
    this.shift = this.start + r * phi / this.rate;
  }

  sample(s: number, p: LanePoint) {
    const A = this.a, B = this.b;
    const d = Math.max(0, Math.min(this.end, s) - this.start) * this.rate;
    const r = this.radius, t = Math.min(this.angle, d / r), f = Math.min(t, this.first);
    const x = r * (2 * Math.sin(f) - Math.sin(t));
    const z = r * this.sign * (1 - 2 * Math.cos(f) + Math.cos(t));
    const yaw = this.direction + t * this.sign;
    p.tx = Math.cos(yaw); p.tz = Math.sin(yaw);
    const ahead = (this.wb + this.of - this.length / 2) + Math.max(0, d - r * this.angle);
    const u = Math.max(0, Math.min(1,(s - this.start)/(this.end - this.start)));
    p.x = this.x + x * A.tx - z * A.tz + p.tx * ahead;
    p.z = this.z + x * A.tz + z * A.tx + p.tz * ahead;
    p.y = A.y + (B.y - A.y) * u;
    p.g = (B.y - A.y) / Math.max(1, this.end - this.start);
    return p;
  }
}


const ground = new LanePoint(), axle = new LanePoint();
const choices = [[1.22,-1],[1.35,-1],[1.10,-1],[1.22,.65],[1.22,.84],[1.22,1],[1.1,.7],[1.1,.9]];

/** A stationary gear change, a low speed reverse, then a pull-out onto
 * the cross street. The route still owns junction priority and occupancy. */
export class Backing {
  private run = false;
  private wait = 0;
  private candidate: Seg | null = null;
  private turnBack: Seg | null = null;
  private arcAt = 0;
  private searchAt = 0;
  private arc: PullOut | null = null;
  private dx = 0;
  private dz = 0;
  private dyaw = 0;
  private from = 0;
  private carry = 0;
  private carryX = 0;
  private carryZ = 0;
  private carryYaw = 0;
  reverse = false;
  constructor(readonly path: Backout, readonly link: Seg) {}
  get active() { return this.run; }

  // A route station is always measured at the leading bumper. Changing
  // gear transfers the station to the opposite lane at the rear bumper.
  control(a: Agent, sim: Sim) {
    if (!this.run) {
      if (!a.segs.includes(this.link)) { a.backing = null; return; }
      if (this.link.o - a.S > .015 || a.v > .22) return;
      if (!this.wait) this.wait = sim.time + .65;
      a.v = a.acc = 0;
      if (sim.time < this.wait) return;
      this.wait = 0;
      this.run = this.reverse = a.reverse = true;
      this.from = this.link.b + Math.min(a.L, Math.max(.1, sim.g.len[this.path.dst] - .1));
      const p = this.path.sample(this.from - this.link.o, a.L, a.wb, a.of, ground);
      this.dx = a.cx - p.x;
      this.dz = a.cz - p.z;
      this.dyaw = Math.atan2(p.tx * a.tz - p.tz * a.tx, -p.tx * a.tx - p.tz * a.tz);
      a.side = null; a.passB = null; a.base = a.lat = 0; a.kn.length = 0;
      sim.seat(a, this.from);
    }
    const q = a.segs[a.cur + 1];
    if (!this.arc && q && !sim.g.kind[a.lane] && this.candidate !== q && q.o - a.S < 22) {
      this.candidate = q;
      if (sim.Z.backout(q.l)) {
        this.turnBack = q;
        return;
      }
      this.arcAt = q.o;
      this.arc = this.exit(a, sim, q);
      if (!this.arc && q.o === this.link.b + sim.g.len[this.path.dst]) {
        const end = this.route(a, q.o, ground, true);
        const px = end.x, pz = end.z, tx = end.tx, tz = end.tz;
        const p = this.along(a, q.o, ground);
        this.carryX = px - p.x; this.carryZ = pz - p.z;
        this.carryYaw = Math.atan2(tx * p.tz - tz * p.tx, tx * p.tx + tz * p.tz);
        this.carry = q.o;
      }
    }
    if (this.turnBack) {
      const n = this.turnBack;
      if (n.o - a.S > .015 || a.v > .22) return;
      if (!this.wait) this.wait = sim.time + .65;
      a.v = a.acc = 0;
      if (sim.time >= this.wait) {
        // Already in reverse when reaching another blind end. Its
        // reciprocal lane is now in front of the car.
        const l = sim.g.succ[sim.g.so[n.l]], point = sim.g.project(l, a.fx, a.fz);
        a.backing = null; a.reverse = false; a.kn.length = 0;
        a.lat = a.base = point.lat - sim.Z.side(l, point.s);
        sim.seat(a, n.b + point.s + a.of);
        a.shift(a.S + .1, a.S + 10, a.home);
      }
      return;
    }
    if (!this.arc && a.S > this.link.b + sim.g.len[this.path.dst] && !sim.g.kind[a.lane] && a.S > this.searchAt) {
      this.turnInStreet(a, sim);
    }
    if (!this.arc) return;
    const s = a.S - this.arcAt;
    if (this.reverse && s >= this.arc.shift - .01 && a.v < .22) {
      if (!this.wait) this.wait = sim.time + .6;
      a.v = a.acc = 0;
      if (sim.time >= this.wait) {
        this.wait = 0;
        this.reverse = a.reverse = false;
      }
    }
  }

  // Release the front axle as soon as it reaches the forward lane,
  // without a one-tick standstill waiting for the next planning update.
  release(a: Agent, sim: Sim) {
    if (this.reverse || !this.arc || a.S < this.arcAt + this.arc.end - 1e-5) return;
    const s = a.s - a.of, p = sim.g.point(a.lane, s, ground);
    const lat = p.tx * (a.fz - p.z) - p.tz * (a.fx - p.x);
    a.backing = null;
    a.kn.length = 0;
    a.lat = a.base = lat - sim.Z.side(a.lane, s);
    a.shift(a.S + .1, a.S + 10, a.home);
  }

  private exit(a: Agent, sim: Sim, q: Seg) {
    const g = sim.g, c = q.l, l = a.lane, dst = g.succ[g.so[c]];
    if (dst === undefined || g.turn[c] === TURN.reverse || g.turn[c] === TURN.uturn) return null;
    for (const [radius, fraction] of choices) {
      const arc = new PullOut(g, l, c, a.L, a.wb, a.of, radius, fraction);
      if (arc.rate > 3.5 || arc.rate < .45 || arc.t > 7 || arc.t < -5 || arc.u < -15 ||
          q.o + arc.start < a.S + .2 || arc.start > arc.shift || arc.shift >= arc.end - .05) continue;
      const p = this.route(a, q.o + arc.start, ground, true);
      const start = arc.sample(arc.start, axle);
      if (Math.hypot(start.x - p.x, start.z - p.z) > .045 || start.tx * p.tx + start.tz * p.tz < .998) continue;
      const end = arc.sample(arc.end, axle);
      const m = g.point(dst, arc.end - g.len[c] - a.of, ground);
      if (Math.hypot(end.x + end.tx * (a.hl-a.of) - m.x, end.z + end.tz * (a.hl-a.of) - m.z) > .06 ||
          m.tx * end.tx + m.tz * end.tz < .995) continue;
      if (a.near && sim.host.clearTurn && !sim.host.clearTurn(a, arc)) continue;
      return arc;
    }
    return null;
  }

  private turnInStreet(a: Agent, sim: Sim) {
    // A short continuation or narrow gate can leave no room at the mouth.
    // Use the next clear stretch, checking both directions of the shunt.
    const seg = a.segs[a.cur];
    this.searchAt = a.S + 4;
    for (const radius of [1.22, 1.1]) for (const sign of [-1,1]) {
      const s = a.S + .4;
      const arc = new PullOut(sim.g, a.lane, -1, a.L, a.wb, a.of, radius, -1, {station:s - seg.o,sign});
      if (s + arc.end > seg.b - .5) continue;
      const p = this.route(a, s+arc.start, ground), u = arc.sample(arc.start, axle);
      if (Math.hypot(p.x-u.x,p.z-u.z) > .065 || p.tx*u.tx+p.tz*u.tz < .998) continue;
      const e = arc.sample(arc.end, axle), t = sim.g.point(a.lane,s-seg.o+arc.end-a.of,ground);
      if (Math.hypot(e.x+e.tx*(a.hl-a.of)-t.x,e.z+e.tz*(a.hl-a.of)-t.z) > .065 || t.tx*e.tx+t.tz*e.tz < .998) continue;
      if (a.near && sim.host.clearTurn && !sim.host.clearTurn(a, arc)) continue;
      this.arc = arc; this.arcAt = s;
      return;
    }
  }

  limit(a: Agent) {
    if (this.wait) return a.S;
    if (!this.run) return this.link.o;
    if (this.turnBack) return this.turnBack.o;
    if (this.arc) return this.arcAt + (this.reverse ? this.arc.shift : this.arc.end);
    return Infinity;
  }

  speed(a: Agent) {
    if (this.wait) return 0;
    const rate = this.arc && a.S > this.arcAt + this.arc.start - 4 ? this.arc.rate : 1;
    const speed = this.run ? Math.min(3, 2.55 / rate) : 20;
    const d = this.run && !this.reverse ? Infinity : this.limit(a) - a.S;
    return Math.min(speed, Math.sqrt(Math.max(.04, d * 2.7)));
  }

  // The normal sweep follows the front wheels. A reversing car leads
  // with its rear bumper and can swing the nose past a different body.
  // Check the same path that will be used to move the physical car.
  scan(a: Agent, sim: Sim, horizon: number, result: { b: Body | null; gap: number; v: number }) {
    const rate = Math.max(1, this.arc?.rate ?? 1);
    const end = Math.min(this.limit(a), a.S + horizon);
    const step = .42 / rate;
    for (let s = a.S; s < end; ) {
      s = Math.min(end, s + step);
      const p = this.sample(a, s, ground);
      const b = sim.hits(a, p.x, p.z, p.tx, p.tz);
      if (!b) continue;
      // A nudge can leave the two bodies touching. As in Sim.advance,
      // allow the driver to separate them by moving away.
      const before = depth(a.cx, a.cz, a.tx, a.tz, a.hl, a.hw, b.x, b.z, b.tx, b.tz, b.hl, b.hw);
      if (before > 0 && depth(p.x, p.z, p.tx, p.tz, a.hl, a.hw,
          b.x, b.z, b.tx, b.tz, b.hl, b.hw) <= before + 1e-5) continue;
      result.b = b;
      result.gap = Math.max(0, s - a.S - step * .5);
      result.v = Math.max(0, (b.vx * p.tx + b.vz * p.tz) * (this.reverse ? -1 : 1));
      a.guard = true;
      return;
    }
  }


  /** Positive steering is to the driver's right. Reversing the
   * direction of travel also reverses the required steering lock. */
  steer(a: Agent, p: LanePoint) {
    const arc = this.arc, s = a.S - this.arcAt;
    let curvature: number;
    if (arc && s >= arc.start) {
      curvature = (s - arc.start) * arc.rate < arc.radius * arc.angle ? arc.sign / arc.radius : 0;
    } else {
      const q = this.route(a, a.S + .2, ground);
      curvature = (p.tx * q.tz - p.tz * q.tx) / .2;
    }
    return Math.sin(Math.atan((this.reverse ? -1 : 1) * curvature * a.wb));
  }

  sample(a: Agent, S: number, out: LanePoint) {
    if (this.arc && S >= this.arcAt + this.arc.start)
      return this.arc.sample(S - this.arcAt, out);
    return this.route(a, S, out);
  }

  private route(a: Agent, S: number, out: LanePoint, extend = false) {
    const g = this.path.g;
    const end = this.link.b + g.len[this.path.dst];
    if (S <= end || (extend || this.arc && this.arcAt === end) && this.candidate?.o === end) {
      this.path.sample(S - this.link.o, a.L, a.wb, a.of, out);
      let k = Math.max(0, 1 - (S - this.from) / 6);
      k = k * k * (3 - 2*k);
      out.x += this.dx * k; out.z += this.dz * k;
      const yaw = Math.atan2(-out.tx, -out.tz) + k * this.dyaw;
      out.tx = Math.sin(yaw); out.tz = Math.cos(yaw);
      out.g = -out.g;
      return out;
    }
    const p = this.along(a, S, out);
    if (this.carry && S < this.carry + 7) {
      let k = Math.max(0, 1-(S-this.carry)/7);
      k = k*k*(3-2*k);
      const yaw = Math.atan2(p.tx, p.tz) + k * this.carryYaw;
      p.tx = Math.sin(yaw); p.tz = Math.cos(yaw);
      p.x += this.carryX * k; p.z += this.carryZ * k;
    }
    return p;
  }

  private along(a: Agent, S: number, out: LanePoint) {
    const g = this.path.g;
    // Another narrow service segment: continue backing to the first
    // junction with room to pull out. Both axles follow the actual path.
    const l = S - a.or, r = l - a.wb, i = a.segAt(l), q = a.segs[i], v = a.segs[a.segAt(r, i)];
    const rear = g.point(q.l, l - q.o, axle);
    const front = g.point(v.l, r - v.o, out);
    const x = front.x - rear.x, z = front.z - rear.z, h = Math.hypot(x,z);
    out.tx = h > .01 ? x / h : -rear.tx; out.tz = h > .01 ? z / h : -rear.tz;
    const d = a.hl - a.of + .5 * (a.wb - h);
    out.x -= out.tx * d; out.z -= out.tz * d;
    out.g = (front.y - rear.y) / a.wb;
    out.y = (front.y + rear.y) / 2;
    return out;
  }
}

/** Check the whole pull-out against loaded building walls and props. */
export function clearTurn(ctx: Ctx, a: Agent, arc: PullOut): boolean {
  const ph = ctx.physics as Phys | undefined;
  if (!ph?.overlapShape || !ph.makeShape || !ph.freeShape) return true;
  const height = Math.max(.25, (a.kind.h - .32) * .5);
  // The outside front corner can move almost twice as far as the
  // rear axle on a tight turn. Pad for its travel between samples.
  const shape = ph.makeShape({ type: 'box', half: [a.hw + .13, height, a.hl + .13] });
  const p = new LanePoint(), hits: number[] = [];
  const steps = Math.ceil((arc.end - arc.start) * arc.rate / .13);
  try {
    for (let i = 0; i <= steps; i++) {
      arc.sample(arc.start + (arc.end - arc.start) * i / steps, p);
      const yaw = Math.atan2(p.tx, p.tz) * .5;
      if (ph.overlapShape(shape, [p.x, p.y + .32 + height, p.z],
          [0, Math.sin(yaw), 0, Math.cos(yaw)], LAYER.world | LAYER.glass | LAYER.dynamic, null, hits).length) return false;
    }
    return true;
  } finally {
    ph.freeShape(shape);
  }
}

