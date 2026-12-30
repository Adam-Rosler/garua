// Scripted cameras and dialogue coverage. The game owns the actors, scene
// clock and curtain. The camera only changes the view and lens.
import type { Actor, Entity, V3Like, Vehicle } from '../core/types';
import type { RView } from '../gfx/renderer';
import type { Game } from './game';
import type { Flow } from './flow';
import type { Line } from './dialog';
import { clamp, lerp, smooth } from '../core/math';
import { LensGuard, clearRail, opaque, visible, type RailEnd } from './cineClearance';
import { axisOf, compose, distance, eye, isPerson, rad, sideOf, widen, type Axis, type Composition } from './cineFraming';

export type Pt = ArrayLike<number> | Entity | (() => ArrayLike<number>);
export interface Shot {
  /** Faces to keep visible, even when a table or stall fills the centre. */
  subjects?: Entity[];
  from: Pt;
  to?: Pt;
  look: Pt;
  lookTo?: Pt;
  /** Vertical degrees */
  fov?: number;
  fovTo?: number;
  /** Seconds of motion before the shot holds. */
  dur?: number;
  ease?: 'io' | 'lin' | 'out' | 'in';
  roll?: number;
  /** Handheld amount 0–1. */
  hand?: number;
  /** False permits an insert through a windscreen, for example. */
  clear?: boolean;
  focus?: Pt;
  aperture?: number;
  /** Seconds of blend from the previous view, zero for a cut. */
  blend?: number;
}
type Directed = Shot & { framing?: Composition; listener?: Entity };
type View = { p: number[]; l: number[]; fov: number };
type Reaction = { at: number; subject: Entity; partner: Entity; line: Line; returnAfter?: number };
const isEnt = (p: Pt | undefined): p is Entity => !!p && typeof p === 'object' && 'kind' in p && 'pos' in p;
const finite = (p: number[]) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]);
function mix(p: number[], q: number[], k: number) {
  for (let i = 0; i < 3; i++) p[i] = lerp(p[i], q[i], k);
  return p;
}

/** local exposure (share of the contrast kept above and below the pivot, pivot in stops, limit in stops): in the open, in a room by day */
const GLASS = [[1, .6], [.8, .6], [-2, -2], [2.5, 5]];
export class Cine {
  shotNow: Shot | null = null;
  private t = 0;
  private p = [0, 0, 0];
  private l = [0, 0, 1];
  private fov = 40;
  private from: View | null = null;
  private on = 0;
  private generation = 0;
  private side = 1;
  private seed = 0;
  private coverSet: Entity[] = [];
  private axis: Axis | null = null;
  private lineN = 0;
  private reaction: Reaction | null = null;
  private guard = new LensGuard();
  private target: number[] | null = null;
  private ready = false;
  private incoming = false;
  private held = 0;

  constructor(private g: Game) { }
  get active() { return this.on > 0; }
  private get aspect() {
    const canvas = this.g.ctx.canvas;
    return canvas?.width > 0 && canvas.height > 0 ? canvas.width / canvas.height : 16 / 9;
  }

  /** Take the camera. Releases are nestable and idempotent. A callback
   * retained by an interrupted take must not write into its successor. */
  take(): () => void {
    if (this.on++ === 0) {
      const c = this.g.ctx, v = c.view, id = ++this.generation;
      const p = [...v.pos], f = [...v.fwd], n = Math.hypot(...f);
      this.incoming = finite(p) && finite(f) && n > .01 && v.fov > .01 && v.fov < Math.PI;
      if (this.incoming) {
        this.p = p;
        this.l = p.map((k, i) => k + f[i] * 6 / n);
      }
      this.fov = this.incoming ? v.fov / rad : 40;
      c.camera?.script?.((_t, view) => {
        if (!this.active || id !== this.generation) return false;
        this.write(view);
        return true;
      });
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--this.on) return;
      this.shotNow = null;
      this.coverSet = [];
      this.from = this.reaction = this.target = this.axis = null;
      this.side = 1;
      this.lineN = this.t = this.held = 0;
      this.ready = false;
      this.guard.reset();
      const cam: any = this.g.ctx.camera;
      cam?.script?.(null);
      if (cam) cam.focus = null;
      if (this.eased) { this.eased = false; this.g.ctx.gfx.post.local = null; }
      cam?.snap?.();
      this.cutFx();
    };
  }

  private cutFx() {
    const c = this.g.ctx;
    (c.camera as any)?.cut?.();
    // The rig's own reset is deferred. Reject the previous frame on the
    // very first image of a reverse, even on a sub-metre cut.
    c.gfx?.resetHistory?.();
  }

  /** The script is about to cut to its own first angle once an actor is on
   * the mark. Keep the incoming view for up to `s` seconds until then,
   * instead of covering the wait with an automatic shot of the lead. */
  holdEntry(s = 1.5) { if (this.active && !this.shotNow) this.held = s; }

  /** Eyes for people, cabin for cars. */
  static eye(e: Entity, out?: number[]): number[] { return eye(e, out); }
  private pt(p: Pt): number[] {
    if (isEnt(p)) return eye(p);
    const q = typeof p === 'function' ? p() : p;
    return [q[0], q[1], q[2]];
  }

  /** An explicit cutaway ends automatic dialogue coverage. Dialogue may
   * continue while looking at a different room, the street or the roof. */
  shot(s: Shot) {
    if (!this.active) return;
    this.coverSet = [];
    this.applyShot(s);
  }

  private applyShot(s: Directed) {
    this.from = s.blend && s.blend > 0 ? { p: this.p.slice(), l: this.l.slice(), fov: this.fov } : null;
    if (!this.from) this.cutFx();
    if (s.framing?.axis) this.axis = s.framing.axis;
    this.shotNow = s;
    this.t = this.held = 0;
    this.ready = false;
    this.guard.reset();
    this.seed = (this.seed * 7 + 13) % 97;
    this.reaction = this.target = null;
    const cam: any = this.g.ctx.camera, a = s.aperture ?? .5;
    if (cam) cam.focus = s.focus || s.aperture ? {
      dist: 3, aperture: a > 1 ? a : lerp(7, 2.8, clamp(a, 0, 1))
    } : null;
    this.solve(0);
    // Dialogue can advance in a microtask between two rig ticks. Publish
    // the matching view with its focus immediately, so the listener, UI
    // and live capture cannot observe a new actor through the old angle.
    if (this.ready && !this.g.ctx.freeCam) this.write(this.g.ctx.view);
  }

  private solve(dt: number) {
    const s: Directed | null = this.shotNow;
    if (!s) return;
    this.t += dt;
    const u = s.dur ? clamp(this.t / s.dur, 0, 1) : 1;
    const k = s.ease === 'lin' ? u : s.ease === 'out' ? 1 - (1 - u) ** 2.2 :
      s.ease === 'in' ? u ** 2.2 : u * u * (3 - 2 * u);
    const p = this.pt(s.from), l = this.pt(s.look);
    const to = s.to && this.pt(s.to), lookTo = s.lookTo && this.pt(s.lookTo);
    if (to) mix(p, to, k);
    if (lookTo) mix(l, lookTo, k);
    let fov = lerp(s.fov ?? 38, s.fovTo ?? s.fov ?? 38, k);
    if (!finite(p) || !finite(l) || !Number.isFinite(fov)) return;
    const c = this.g.ctx;
    if (this.from && s.blend) {
      // Avoid an impossible traverse at the source, without showing a
      // black frame or snapping to a different angle halfway through it.
      if (!this.ready && (distance(this.from.p, p) > 25 || !clearRail(c, this.from.p, p))) {
        this.from = null;
        this.cutFx();
      } else {
        const q = smooth(0, 1, clamp(this.t / s.blend, 0, 1));
        mix(p, this.from.p, 1 - q);
        mix(l, this.from.l, 1 - q);
        fov = lerp(this.from.fov, fov, q);
        if (q >= 1) this.from = null;
      }
    }
    if (distance(p, l) < .025) {
      const yaw = c.camera?.yaw ?? 0;
      p[0] = l[0] - Math.sin(yaw) * 1.4;
      p[2] = l[2] - Math.cos(yaw) * 1.4;
    }
    const actor = isEnt(s.focus) ? s.focus : isEnt(s.look) ? s.look : null;
    const cast = s.subjects ?? [];
    const faces = cast.filter(isPerson).map(e => eye(e));
    if (actor && isPerson(actor) && !cast.includes(actor)) faces.push(eye(actor));
    const framing = s.framing ?? (actor && actor === s.look && isPerson(actor) && !s.lookTo && !actor.seat
      ? { height: .405 } : faces.length > 1 && this.aspect < 1.45 ? { height: .40, ensemble: true } : undefined);
    let end: RailEnd | undefined;
    if (!this.from && !this.ready && to && !isEnt(s.to) && typeof s.to !== 'function') end = { p: to, l: lookTo ?? l };
    // The playable viewfinder measures its own ray and zoom for every
    // photograph. Its owner is still visible for the first tick of open().
    // A shoulder correction here would aim the picture beside the reticle.
    const finder = this.g.lens?.on && s.clear === false && s.hand === 0 && !actor && !cast.length;
    const guard = finder ? { changed: false, ratio: 1 }
      : this.guard.solve(c, s, p, l, actor, faces, s.listener ? [s.listener] : this.coverSet, framing?.axis, end);
    if (!guard) return; // Retain the last valid pose while the set streams.
    // Small clearance moves have valid motion history. Discard it only
    // when the lens had to relocate far enough to constitute another cut.
    const relocated = guard.changed && this.ready && distance(p, this.p) > Math.min(.45, distance(l, p) * .08);
    if (relocated) this.cutFx();
    fov = widen(clamp(fov, 1, 110), guard.ratio);
    if (!this.from) fov = compose(p, l, fov, this.aspect, faces, framing);
    if (framing && !this.from) {
      // Follow the performance, without fastening the camera to every
      // head-bob. Always acquire a fresh subject instantly on a cut.
      if (this.target && !relocated) {
        // Limit lag in angular space. A fast runner near the camera must
        // not get a half-frame jump when the tracking error passes a metre.
        const lag = Math.min(.14, distance(l, p) * .032);
        mix(l, this.target, Math.min(Math.exp(-dt * 11), lag / Math.max(.001, distance(this.target, l))));
      }
      this.target = l.slice();
    }
    const motion = (c.settings?.user as any)?.motion;
    const h = motion === false || motion === 0 ? 0 : (s.hand ?? .5) * .008;
    const T = this.t + this.seed, d = distance(l, p);
    l[0] += h * d * (Math.sin(T * .83) + .5 * Math.sin(T * 2.1 + 1));
    l[1] += h * d * .7 * (Math.sin(T * .71 + 2) + .4 * Math.sin(T * 1.9));
    l[2] += h * d * (Math.cos(T * .77 + 1) + .5 * Math.sin(T * 2.3 + 2));
    if (!finite(p) || !finite(l) || !Number.isFinite(fov) || d < .02) return;
    this.p = p; this.l = l; this.fov = fov; this.ready = true;
    const cam: any = c.camera;
    if ((s.focus || s.aperture) && cam?.focus) {
      // The focal plane is perpendicular to the optical axis. A portrait
      // on a third must use axial depth rather than distance to the bone.
      const q = s.focus ? this.pt(s.focus) : l;
      const depth = q.reduce((z, v, i) => z + (v - p[i]) * (l[i] - p[i]), 0) / distance(l, p);
      if (Number.isFinite(depth)) cam.focus.dist = Math.max(.12, depth - (isEnt(s.focus) ? .065 : 0));
    }
  }

  private write(v: RView) {
    const d = this.l.map((k, i) => k - this.p[i]), n = Math.hypot(...d) || 1;
    for (let i = 0; i < 3; i++) { v.pos[i] = this.p[i]; v.fwd[i] = d[i] / n; }
    v.fov = this.fov * rad;
    v.near = .065;
    const r = this.shotNow?.roll;
    if (r) {
      const [x, y, z] = v.fwd, t = Math.hypot(x, z) || 1, sr = Math.sin(r), cr = Math.cos(r);
      v.up = [(-x * y * cr - z * sr) / t, t * cr, (-z * y * cr + x * sr) / t];
    } else v.up = undefined;
  }

  // ------------------------------------------------------------ conversations
  cover(who: Entity[], o: { side?: number; wideFirst?: boolean } = {}) {
    if (!this.active) return;
    const previous = this.coverSet;
    this.coverSet = [...new Set(who.filter(e => e && !e.removed))];
    this.reaction = null;
    this.lineN = o.wideFirst === false ? 1 : 0;
    const [a, b] = this.coverSet;
    if (!a) return;
    const axis = axisOf(a, b, 1);
    const continuity = this.axis && b && previous.includes(a) && previous.includes(b);
    this.side = o.side ? Math.sign(o.side) : continuity
      ? (axis.nx * this.axis!.nx + axis.nz * this.axis!.nz >= 0 ? 1 : -1) : this.pickSide(axis);
    this.axis = axisOf(a, b, this.side);
    if (this.lineN === 0) this.applyShot(this.group());
  }

  /** Pick one side for the master and both reverses. In a tie continue on
   * the side of the preceding shot, including a walk into the scene. */
  private pickSide(axis: Axis) {
    const [a, b] = this.coverSet;
    if (!b) return 1;
    const A = eye(a), B = eye(b), c = this.g.ctx;
    const facing = (e: Entity) => Math.sin(e.yaw ?? 0) * axis.nx + Math.cos(e.yaw ?? 0) * axis.nz;
    const score = (s: number) => {
      const p = [axis.x + axis.nx * 3.25 * s, (A[1] + B[1]) * .5, axis.z + axis.nz * 3.25 * s];
      const clear = Number(visible(c, p, A)) + Number(visible(c, p, B));
      const match = this.shotNow && Math.abs(sideOf(this.p, axis)) > .1 && sideOf(this.p, axis) * s > 0;
      // Two people looking out to sea need the camera on the seaward side.
      const front = (facing(a) + facing(b)) * s;
      return clear + (match ? .5 : 0) + front * .19 - (c.physics?.overlap?.(p, .15, opaque).length ? 3 : 0);
    };
    return score(1) >= score(-1) ? 1 : -1;
  }

  group(o: { dist?: number; h?: number; fov?: number; dur?: number } = {}): Shot {
    const E = this.coverSet.length ? this.coverSet : [this.g.ctx.player!.ent];
    if (E.length === 1) return this.single(E[0], null, { dur: o.dur });
    const P = E.map(e => eye(e)), m = [0, 0, 0];
    // Avoid a master inside the slab between floors, or one with both
    // actors on top of each other while a walk to a mark is finishing.
    const gap = distance(P[0], P[1]);
    if (P.some(h => Math.abs(h[1] - P[0][1]) > 2.3) || E.length === 2 && (gap < .22 || gap > 7))
      return this.single(E[0], null, { dur: o.dur });
    for (const h of P) for (let i = 0; i < 3; i++) m[i] += h[i] / P.length;
    const axis = axisOf(E[0], E[1], this.side);
    const { nx, nz } = axis, dx = nz * this.side, dz = -nx * this.side;
    const span = Math.max(.58, ...P.map(h => Math.hypot(h[0] - m[0], h[2] - m[2])));
    // Reserve space on the outside for elbows and the inward dolly. A
    // narrower display needs a longer arm or a wider lens.
    const fov = o.fov ?? 31, aspect = clamp(this.aspect, 1.2, 2.05);
    const rise = Math.max(...P.map(h => h[1])) - Math.min(...P.map(h => h[1]));
    // On an ultrawide screen, move in a little for a close pair. The
    // height and span limits still protect the taller actor and elbows.
    const minimum = E.length === 2 ? 2.38 * Math.min(1, aspect / this.aspect) : 2.38;
    const D = o.dist ?? Math.max(minimum, rise * 1.58 + .43, span / (.565 * Math.tan(fov * rad * .5) * aspect));
    const f = [m[0] + nx * D - dx * .34, m[1] + (o.h ?? -.045), m[2] + nz * D - dz * .34];
    const to = [f[0] - nx * .29 + dx * .19, f[1] + .045, f[2] - nz * .29 + dz * .19];
    const s: Directed = { subjects: E, from: f, to, look: m, fov, dur: Math.max(3.4, o.dur ?? 6.8),
      ease: 'io', hand: .23, focus: m, aperture: 4.8, framing: { axis, height: .382, ensemble: true } };
    return s;
  }

  /** Establish a sight line over the other actor's outside shoulder. Use a
   * clean three-quarter single for intimate beats or a wide separation. */
  single(e: Entity, to: Entity | null, o: { close?: boolean; dur?: number } = {}): Shot {
    const veh = (e as Actor).seat?.v;
    if (veh) return this.car(veh, e, o.dur);
    const A = eye(e), y = e.yaw ?? 0, B = to ? eye(to) : null;
    if (B && (Math.abs(A[1] - B[1]) > 2.3 || distance(A, B) > 7)) return this.single(e, null, o);
    let dx = B ? B[0] - A[0] : Math.sin(y), dz = B ? B[2] - A[2] : Math.cos(y);
    const n = Math.hypot(dx, dz);
    if (n < .05) { dx = Math.sin(y); dz = Math.cos(y); }
    else { dx /= n; dz /= n; }
    const axis = axisOf(e, to ?? undefined, 1);
    const matching = this.axis && to && Math.hypot(axis.x - this.axis.x, axis.z - this.axis.z) < 4;
    const sign = matching ? (axis.nx * this.axis!.nx + axis.nz * this.axis!.nz >= 0 ? 1 : -1) : this.side;
    const line = axisOf(e, to ?? undefined, sign);
    const sx = -dz * sign, sz = dx * sign;
    const facing = dx * Math.sin(y) + dz * Math.cos(y);
    const across = sx * Math.sin(y) + sz * Math.cos(y);
    const shoulder = B && !o.close && n > 1.2 && n < 3.05 && facing > .42 && Math.abs(A[1] - B[1]) < .58;
    let D = shoulder ? n + clamp(n * .4, .60, .94) : o.close ? 1.60 : 1.94;
    let side = shoulder ? clamp(n * .29, .47, .72) : o.close ? .50 : .64;
    // Side-by-side partners may be looking at the sea, not at one another.
    // Move in front of the performer instead of photographing their back.
    if (to && D * facing + side * across < .25 * Math.hypot(D, side)) {
      // A small component towards the partner preserves the eye line. If
      // both people turn away, a profile takes priority over a rear view.
      const reach = o.close ? 1.57 : 1.87;
      D = reach * facing + .41;
      side = reach * across + .43;
    }
    const height = shoulder ? Math.max(A[1], B![1]) + .035 : A[1] - .025;
    const from = [A[0] + dx * D + sx * side, height, A[2] + dz * D + sz * side];
    const push = o.close ? .106 : .065;
    const end = [lerp(from[0], A[0], push) + sx * .055, height + .025,
      lerp(from[2], A[2], push) + sz * .055];
    const s: Directed = {
      from, to: end, look: e, fov: shoulder ? 25.5 : o.close ? 26.5 : 29,
      dur: Math.max(3.45, o.dur ?? 5), ease: 'io', hand: .235, focus: e,
      aperture: shoulder ? 2.4 : o.close ? 2.65 : 3.2, listener: to ?? undefined,
      framing: { axis: to ? line : undefined, offset: -(shoulder ? .114 : to ? .092 : .060) * sign, height: o.close ? .396 : .382 }
    };
    return s;
  }

  car(v: Vehicle, e: Entity | null, dur = 6): Shot {
    const side = e ? (v.seats.indexOf(e) % 2 === 0 ? 1 : -1) : 0;
    const at = (f: number, r: number, u: number) => () => {
      const y = v.yaw ?? 0;
      return [v.pos[0] + Math.sin(y) * f - Math.cos(y) * r, v.pos[1] + u,
        v.pos[2] + Math.cos(y) * f + Math.sin(y) * r];
    };
    const s: Directed = { from: at(2.15, .62 * (side || 1) * this.side, 1.22),
      look: e ?? at(0, 0, .95), fov: 26, dur, hand: .46, clear: false,
      focus: e ?? undefined, aperture: 3.6, framing: e ? { height: .425, offset: -.06 * side } : undefined };
    return s;
  }

  onLine(l: Line, e: Entity | null, dur: number) {
    if (!this.coverSet.length || !this.active) return;
    const n = this.lineN++;
    this.reaction = null;
    if (!e || e.removed || !this.coverSet.includes(e)) {
      // A disembodied voice is heard on the people listening to it.
      if (n > 0 && !this.shotNow?.subjects) this.applyShot(this.group({ dur }));
      return;
    }
    const others = this.coverSet.filter(x => x !== e && !x.removed);
    const to = others.find(x => x === this.shotNow?.focus) ??
      others.sort((a, b) => distance(e.pos, a.pos) - distance(e.pos, b.pos))[0] ?? null;
    const intimate = /whisper|low|soft|tender|broken|grave|shaken|ashamed|pained|solemn|hurt|cold|hard/.test(l.mood);
    if (n === 0) {
      // A long opening line has room for the location and the speaker.
      if (dur > 7 && to && this.shotNow?.subjects)
        this.reaction = { at: this.t + Math.min(4.5, dur * .43), subject: e, partner: to, line: l };
      return;
    }
    // Let a reaction become the reply. Restarting the same dolly on the
    // first syllable visibly jerks the camera backwards. For a long answer,
    // wait for the thought to land and then show the listener taking it in.
    if (e === this.shotNow?.focus && (this.shotNow as Directed).framing) {
      if (to && !intimate && dur >= 3.3 && this.t + dur > 7.4)
        this.reaction = { at: this.t + Math.min(2.3, dur * .53), subject: to, partner: e, line: l };
      return;
    }
    if (!intimate && n % 7 === 5 && to && distance(e.pos, to.pos) < 5) {
      this.applyShot(this.group({ dur }));
      return;
    }
    this.applyShot(this.single(e, to, { close: intimate || n % 3 === 2, dur }));
    // Give a long disclosure a beat on the listener, then return to the
    // speaker for the last words. A short, quiet line stays uninterrupted.
    if (dur > 10 && to) this.reaction = { at: dur * .52, subject: to, partner: e, line: l, returnAfter: dur * .22 };
    else if (dur > 5.8 && to && !intimate) this.reaction = { at: dur * .6, subject: to, partner: e, line: l };
  }

  /** Dialogue and a landing can take a few ticks to settle. Hold a clear
   * incoming angle through that handoff without flashing an extra reverse.
   * Longer waits need a nearby, visible lead in the incoming angle. */
  private canHoldEntry(brief = this.t <= .16 && !this.coverSet.length) {
    const c = this.g.ctx, me = c.player?.ent;
    if (!this.incoming || !me || !isPerson(me) || c.physics?.overlap?.(this.p, .12, opaque).length) return false;
    const h = eye(me), d = distance(this.p, h);
    const depth = h.reduce((v, x, i) => v + (x - this.p[i]) * (this.l[i] - this.p[i]), 0);
    if (brief) {
      // In a small room a clear gameplay angle can be beside the lead's
      // cheek. Keep it through setup only if the whole head misses the
      // field of view. Otherwise cut directly to a safe tracking angle.
      if (!(d > .55)) {
        if (!(Math.hypot(h[0] - this.p[0], h[2] - this.p[2]) > .35)) return false;
        const corner = Math.atan(Math.tan(this.fov * rad / 2) * Math.hypot(1, this.aspect));
        if (!(depth < 6 * d * Math.cos(corner + Math.asin(.2 / d)))) return false;
      }
      // take() saved a point six metres along the gameplay sight line.
      const front = this.p.map((p, i) => p + (this.l[i] - p) * .08);
      return visible(c, this.p, front, opaque, .02);
    }
    if (me.seat || !(d > .55) || d >= 8) return false;
    return depth > .7 * d * distance(this.l, this.p) && visible(c, this.p, h);
  }

  /** Some scenes start with a walk to a mark or waiting for the lift.
   * Follow that action until the first authored camera takes over. */
  private entrance() {
    const me = this.g.ctx.player?.ent;
    if (!me || !isPerson(me) || !finite([...me.pos])) return;
    if (me.seat) { this.applyShot(this.car(me.seat.v, me)); return; }
    const yaw = me.yaw ?? 0, sx = Math.sin(yaw), sz = Math.cos(yaw);
    const lead = (ahead: number, side: number) => () => [
      me.pos[0] + sx * ahead - sz * side, me.pos[1] + 1.43, me.pos[2] + sz * ahead + sx * side];
    this.applyShot({ from: lead(3.05, 1.48), to: lead(2.63, 1.28), look: me, focus: me, dur: 4.2,
      fov: 36, fovTo: 33, hand: .23, aperture: 4, framing: { offset: -.083, height: .355 } });
  }

  update(dt: number) {
    if (!this.active) return;
    const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    if (!this.shotNow && this.g.hud?.letter) {
      this.t += elapsed;
      // Scr.converse gives the actors .35 s to turn before the first
      // line. On a close opening, keep that turn in the previous view.
      const hold = this.held || (this.coverSet.length ? .45 : .22);
      if (this.t > hold || !this.canHoldEntry(this.held > 0 || undefined)) this.entrance();
    }
    const r = this.reaction;
    if (r && this.t >= r.at) {
      this.reaction = null;
      if (!r.subject.removed && !r.partner.removed && (!this.g.dialog || this.g.dialog.now?.line === r.line)) {
        this.applyShot(this.single(r.subject, r.partner, { close: true, dur: 3.75 }));
        if (r.returnAfter) this.reaction = { at: r.returnAfter, subject: r.partner, partner: r.subject, line: r.line };
      }
    }
    this.solve(elapsed);
    this.windows();
    if (!this.g.ctx.camera?.script) this.write(this.g.ctx.view);
  }
  private eased = false;
  /** In a room by day a window is five stops and more above the faces. For the length of a scene the
   * bright parts of the picture are eased down, as a crew gels the glass: stained glass and doors keep their picture. */
  private windows() {
    const c = this.g.ctx, P = c.gfx?.post;
    if (!P) return;
    // The world writes its halls (market, church) into env.indoors only
    // after the story has had its turn: ask it for the lens itself.
    const k = clamp(Math.max(c.env?.indoors ?? 0, (c.world as any)?.indoors?.(c.view.pos) ?? 0), 0, 1) * (1 - clamp(c.env?.state?.night ?? 0, 0, 1));
    if (k < .02) { if (this.eased) { this.eased = false; P.local = null; } return; }
    this.eased = true;
    P.local = GLASS.map(([plain, soft]) => lerp(plain, soft, k));
  }
  // ------------------------------------------------------------ ready-made moves
  /** slow arc around a point */ orbit(at: Pt, r: number, h: number, a0: number, a1: number, dur: number, fov = 38): Shot { const t0 = this.g.time; return { from: () => { const k = clamp((this.g.time - t0) / dur, 0, 1), a = lerp(a0, a1, k * k * (3 - 2 * k)), q = this.pt(at); return [q[0] + Math.sin(a) * r, q[1] + h, q[2] + Math.cos(a) * r]; }, look: at, fov, dur }; }
  /** camera on a rail next to something that moves */ track(e: Entity, f: number, r: number, u: number, fov = 36, lookUp = .9): Shot { return { from: () => { const y = e.yaw ?? 0; return [e.pos[0] + Math.sin(y) * f - Math.cos(y) * r, e.pos[1] + u, e.pos[2] + Math.cos(y) * f + Math.sin(y) * r]; }, look: () => [e.pos[0], e.pos[1] + lookUp, e.pos[2]], fov, hand: .8 }; }
  /** fixed camera that pans with a moving subject */ pan(from: V3Like, e: Entity, fov = 30, fovTo?: number, dur = 5): Shot { return { from, look: e, fov, fovTo, dur, clear: false, hand: .6 }; }
  async hold(f: Flow, s: number) { await f.sleep(s); }
}
