import { LanePoint, LF, TURN, type RoadGraph } from '../nav/graph';

/**
 * A single-track dead end has a short routing link back to its own street.
 * A front axle cannot follow that loop. Stop at the road end and back out
 * along the street instead. Station is measured at the leading bumper, so
 * changing gear advances the route coordinate by the link and one body
 * length without moving the body.
 */
export class Backout {
  readonly src: number;
  readonly dst: number;
  readonly distance: number;
  private a = new LanePoint();
  private b = new LanePoint();
  private f = new LanePoint();
  private r = new LanePoint();

  static for(g: RoadGraph, c: number): Backout | null {
    if (g.turn[c] !== TURN.reverse && g.turn[c] !== TURN.uturn) return null;
    const a = g.pred[g.po[c]], b = g.succ[g.so[c]];
    if (a === undefined || b === undefined) return null;
    const p = g.point(a, g.len[a], new LanePoint()), q = g.point(b, 0, new LanePoint());
    const gap = Math.hypot(p.x - q.x, p.z - q.z);
    if (g.turn[c] === TURN.uturn && (!(g.flags[a] & LF.deadend) || !(g.flags[a] & (LF.private | LF.shared)) ||
        gap > 2.75 || p.tx * q.tx + p.tz * q.tz > -.96)) return null;
    return new Backout(g, c, a, b, gap);
  }

  private constructor(readonly g: RoadGraph, readonly c: number, a: number, b: number, gap: number) {
    this.src = a; this.dst = b;
    this.distance = Math.max(6, Math.sqrt(36 * gap));
  }

  /** Centre of the body, heading in the direction of travel. */
  sample(s: number, length: number, wheelbase: number, overhang: number, out: LanePoint) {
    const g = this.g, back = Math.max(0, s - g.len[this.c] - length);
    const q = Math.min(1, back / this.distance), blend = q * q * (3 - 2 * q);
    const lead = back + overhang + wheelbase, trail = back + overhang;
    const u = this.along(lead, blend, this.f), v = this.along(trail, blend, this.r);
    const dx = u.x - v.x, dz = u.z - v.z, h = Math.hypot(dx, dz);
    out.tx = h > .01 ? dx / h : u.tx; out.tz = h > .01 ? dz / h : u.tz;
    // A chord on a bend is shorter than the wheelbase. Let the rear
    // wheels lead by half that shortfall instead of pulling the front
    // corner out into the outside wall of the bend.
    const centre = length / 2 - overhang + (wheelbase - h) * .5;
    out.x = v.x + out.tx * centre; out.z = v.z + out.tz * centre;
    out.y = (u.y + v.y) / 2; out.g = h > .01 ? (u.y - v.y) / h : u.g;
    return out;
  }

  private along(d: number, k: number, p: LanePoint) {
    const g = this.g, a = this.src, b = this.dst;
    const u = g.point(a, Math.max(0, g.len[a] - d), this.a);
    const v = g.point(b, Math.min(g.len[b], d), this.b);
    const e = Math.max(0, d - g.len[a]), f = Math.max(0, d - g.len[b]);
    p.x = (u.x - e * u.tx) * (1 - k) + (v.x + f * v.tx) * k;
    p.z = (u.z - e * u.tz) * (1 - k) + (v.z + f * v.tz) * k;
    p.y = u.y * (1 - k) + v.y * k;
    p.tx = v.tx; p.tz = v.tz; p.g = v.g;
    return p;
  }
}

