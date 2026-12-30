// Vaulting, climbing on and over things up to about 2.3 m, letting yourself down from edges, and ladders. The obstacle is measured with real collision queries; then the body follows the root track of the clip, warped so that hands and feet meet the real edge (moving boats and cars included).
import { LAYER, type Hit } from '../core/types';
import { clamp, quat, sat, smooth, wrapAngle } from '../core/math';
import { curve, ease, remap, rightX, rightZ, yawOf } from './util';
import type { Mode, Player, State } from './player';

const SOLID = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass, R = .17, F = 1 / 30;
export interface Plan { kind: 'vault' | 'up' | 'over'; /** height above the feet */ h: number; /** point on the edge */ edge: number[]; /** unit direction into the obstacle */ d: number[]; depth: number; body: number; /** distance feet → edge along d */ gap: number; /** floor beyond (vault) relative to the feet */ far: number; crouch: boolean; speed: number; surface: number; air: boolean; warn?: boolean; /** let yourself down instead of up */ down?: boolean; ladder?: Ladder }
/** what the clips say (frames): H, Z = height and distance of the edge from the start, grab = hands have the edge, soon = may already walk on, inv = height of the lower foot → frame (from there on the feet are clear of the ground) */
interface Move { clip: string; H: number; Z: number; grab: number; end: number; soon: number; rate: number; hands: [number, number]; inv: number[]; z: number[]; y: number[] }
const MOVES: Record<'vault' | 'low' | 'high' | 'over', Move> = {
  vault: { clip: 'vault', H: .95, Z: 1.12, grab: 11, end: 29, soon: 25, rate: 1, hands: [9, 17], inv: [0, 11], z: [0, 0, 29, 2.6], y: [0, 0] },
  low: { clip: 'climb_low', H: 1.1, Z: .34, grab: 8, end: 43, soon: 36, rate: 1.38, hands: [8, 25], inv: [0, 8, .02, 10, .07, 12, .15, 14, .21, 16, .27, 18, .34, 20, .41, 22, .5, 24, .64, 26, .93, 28], z: [0, 0, 8, .04, 16, .11, 24, .23, 32, .41, 43, .72], y: [8, 0, 12, .05, 16, .19, 20, .39, 26, .71, 32, .99, 38, 1.1] },
  high: { clip: 'climb_up', H: 2.3, Z: .2, grab: 0, end: 55, soon: 46, rate: 1.45, hands: [0, 24], inv: [.41, 0, .48, 3, .56, 6, .67, 9, .78, 12, .9, 15, 1.04, 18], z: [0, 0, 24, .01, 33, .09, 42, .25, 55, .56], y: [9, 0, 12, .07, 18, .39, 24, .88, 30, 1.42, 36, 1.91, 45, 2.3] },
  over: { clip: 'climb_over', H: 2, Z: .2, grab: 11, end: 53, soon: 47, rate: 1.4, hands: [11, 30], inv: [0, 10, .1, 11, .17, 12, .33, 14, .63, 16, .82, 18], z: [0, 0, 16, .03, 24, .11, 32, .41, 40, .73, 53, .92], y: [11, 0, 16, .25, 22, .7, 28, .95, 32, .99, 36, .88, 40, .63, 44, .11, 46, 0] },
};

export class Climb implements State {
  readonly name = 'climb'; readonly mode: Mode = 'climb'; plan!: Plan; private m: Move = MOVES.low; /** clip time now / one step ago, start of the exact part, seconds of the approach, playback speed there and later */ private tc = 0; private tc0 = 0; private c0 = 0; private T1 = .2; private ra = 1; private k = 1; private t = 0; private S = 1; private from = [0, 0, 0]; private yaw = 0; private s0 = 0; private v0 = 0; private dir = 1; private hang = 0; private fallS = 0;
  private p0 = [0, 0, 0]; private q0 = [0, 0, 0, 1]; private p1 = [0, 0, 0]; private q1 = [0, 0, 0, 1]; private moving = false; private o = [0, 0, 0]; private warnT = 0; private warnP = [0, 0, 0]; private stepped = 0; private pre = false; private edgeT = 0; /** the stick was let go since we went over the edge */ private armed = false;
  constructor(private P: Player) { }
  private cast(x: number, y: number, z: number, d: ArrayLike<number>, l: number, r: number): Hit | null { const P = this.P, ph = P.ctx.physics!; return r > 0 ? ph.sphereCast([x, y, z], d as number[], l, r, SOLID, P.char!.body) : ph.raycast([x, y, z], d as number[], l, SOLID, P.char!.body); }
  private free(x: number, y: number, z: number, r: number, skip = 0): boolean { const P = this.P, ph = P.ctx.physics!; for (const b of ph.overlap([x, y, z], r, LAYER.world | LAYER.vehicle | LAYER.glass)) if (b !== P.char!.body && b !== skip) return false; return true; }

  /** measure what is in front of the feet; null when there is nothing one could climb */
  probe(yaw: number, air: boolean): Plan | null {
    this.taken = false; const plan = this.look(yaw, air, 0); if (plan || !this.taken || air) return plan;
    // a post or a trunk stands right behind a railing: over it a little further along, if there is room to shift that way
    const P = this.P, ph = P.ctx.physics!, p = P.p, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const s of [.3, -.3, .6, -.6]) { const d = [rx * Math.sign(s), 0, rz * Math.sign(s)]; if (ph.sphereCast([p[0], p[1] + .75, p[2]], d, Math.abs(s), .2, SOLID, P.char!.body)) continue; const q = this.look(yaw, air, s); if (q && q.h <= 1.45) { q.gap = Math.max(.05, (q.edge[0] - p[0]) * q.d[0] + (q.edge[2] - p[2]) * q.d[2]); return q; } }
    return null;
  }
  /** the last look failed only because the place to land on is taken */ private taken = false;
  /** side = metres to the right of the feet */
  private look(yaw: number, air: boolean, side: number): Plan | null {
    const P = this.P, ph = P.ctx.physics, C = P.char; if (!ph || !C || P.ctx.time.now < this.stepped) return null; const f = [Math.sin(yaw), 0, Math.cos(yaw)], p = side ? [P.p[0] + Math.cos(yaw) * side, P.p[1], P.p[2] - Math.sin(yaw) * side] : P.p, sp = P.foot.sp, ag = P.leads.spec(P.who).move.agility; const reach = air ? .58 : .7 + clamp(sp * .13, 0, .7), hMax = (air ? 2.02 : 2.24) * (.93 + .07 * ag), hMin = air ? .2 : .4;
    let first: Hit | null = null, top = -1, firstD = 9; const bx = p[0] - f[0] * .1, bz = p[2] - f[2] * .1; for (let y = hMin + R - .02, i = 0; y < hMax + .5; y += .32, i++) { const h = this.cast(bx, p[1] + y, bz, f, reach + .1, R); if (h && (h.dist < firstD - .45 || !first) && h.normal[1] < .72) { first = h; firstD = h.dist; } else if (!h || h.dist > firstD + .28) { if (first) { top = y; break; } } } if (!first || top < 0) return null;
    // the obstacle has to be steady
    const e = first.entity; if (e && (e.kind === 'ped' || e.kind === 'animal' || e.kind === 'player')) return null; const m = ph.mass(first.body); if (m < 45) return null; const mv = ph.velAt(first.body, first.point, this.o); if (Math.hypot(mv[0], mv[2]) > 1.6) return null;
    let nx = first.normal[0], nz = first.normal[2]; const nl = Math.hypot(nx, nz); if (nl > .35) { nx /= nl; nz /= nl; } else { nx = -f[0]; nz = -f[2]; } const face = -(nx * f[0] + nz * f[2]); if (face < .5) return null; const d = [-nx, 0, -nz];
    // height of the edge: feel down just behind the face
    const hx = first.point[0], hz = first.point[2]; let t: Hit | null = null; for (const back of [.13, .05, .24]) { const h = this.cast(hx + d[0] * back, p[1] + top + .06, hz + d[2] * back, [0, -1, 0], top + .1 - hMin, .09); if (h && h.normal[1] > .6 && (!t || h.point[1] > t.point[1] + .05)) { t = h; if (back === .13) break; } } if (!t) return null; const h = t.point[1] - p[1]; if (h < hMin || h > hMax) return null;
    const edge = [hx, t.point[1], hz], gap = Math.max(.05, (hx - p[0]) * d[0] + (hz - p[2]) * d[2]);
    // how deep is it, and is there room above
    let depth = 2, far = 0, warn = false; for (let s = .22; s < 1.25; s += .2) { const g = this.cast(edge[0] + d[0] * s, edge[1] + .35, edge[2] + d[2] * s, [0, -1, 0], .8, 0); if (!g || g.point[1] < edge[1] - .38) { depth = s - .1; break; } }
    if (!this.free(edge[0] + d[0] * Math.min(.3, depth * .5), edge[1] + .5, edge[2] + d[2] * Math.min(.3, depth * .5), .2, 0)) return null; if (!this.free(p[0], p[1] + h * .5 + 1.05, p[2], .2, first.body) && h > 1) return null;
    const plan: Plan = { kind: 'up', h, edge, d, depth, body: first.body, gap, far: 0, crouch: false, speed: sp, surface: t.surface, air };
    if (depth < .98) {
      const lx = edge[0] + d[0] * (depth + .5), lz = edge[2] + d[2] * (depth + .5); if (!this.free(lx, edge[1] + .55, lz, .22, 0)) { if (depth < .42) { this.taken = true; return null; } } else { const g = this.cast(lx, edge[1] + .4, lz, [0, -1, 0], 12, .12); const drop = g ? edge[1] - g.point[1] : 12; far = h - drop; plan.far = far; warn = far < -4.2; plan.kind = h <= 1.45 && !air ? 'vault' : 'over'; plan.warn = warn; if (depth > .42 && (h > 1.45 || (sp < 2.2 && h > .75 && drop > h + .6))) plan.kind = 'up'; }
    }
    if (plan.kind === 'up') { const x = edge[0] + d[0] * Math.min(.45, depth * .6), z = edge[2] + d[2] * Math.min(.45, depth * .6); plan.crouch = !this.free(x, edge[1] + 1.4, z, .24, 0); if (plan.crouch && !this.free(x, edge[1] + .8, z, .22, 0)) return null; }
    if (plan.warn && plan.kind !== 'up') { const n = P.ctx.time.now, same = Math.hypot(edge[0] - this.warnP[0], edge[2] - this.warnP[2]) < 1.5; if (!same || n - this.warnT > 2.2 || n - this.warnT < .2) { if (!same || n - this.warnT > .2) { this.warnT = n; this.warnP = edge.slice(); } P.intent.jumpT = 9; P.play('look_down', { upper: true, fade: .2 }); return null; } }
    return plan;
  }

  /** clip root (scaled to this body) at frame f: distance along the way in, height */
  private track(f: number, axis: 'y' | 'z'): number { const m = this.m, r = this.P.rootAt(m.clip, f * F); return (r ? r[axis === 'y' ? 1 : 2] : curve(f, m[axis])) * this.S; }
  /** body position on the exact path at clip frame f: s = metres past the edge, y = above the start */
  private path(f: number, o: number[]) {
    const m = this.m, pl = this.plan, S = this.S, h = pl.h; let s = this.track(f, 'z') - m.Z * S, y = this.track(f, 'y'); const off = h - m.H * S;
    if (m === MOVES.vault) { s += Math.min(pl.depth * .5, .24); y = off * (off > 0 ? smooth(3, 11, f) : smooth(5, 12, f)) * (1 - smooth(16.5, 23.5, f)) + Math.max(pl.far, -1.2) * smooth(16.5, 24, f); }
    else if (m === MOVES.over) { s += (pl.depth - .2) * smooth(24, 38, f); y += off * (1 - smooth(33, 46, f)) + Math.max(pl.far, -1.4) * smooth(33, 46, f); }
    else { const lim = Math.min(.38, pl.depth * .6); y += off; if (m === MOVES.high) s -= .07 * (1 - smooth(18, 30, f)) /* toes in front of the wall */; if (s > lim - .12) s = lim - .12 * Math.exp(-(s - lim + .12) / .12); }
    o[0] = s; o[1] = y; return o;
  }
  begin(pl: Plan) {
    const P = this.P, ph = P.ctx.physics!; this.plan = pl; this.t = 0; this.hang = 0; this.dir = 1; this.pre = false; this.fallS = 0; for (let i = 0; i < 3; i++) this.from[i] = P.p[i]; this.yaw = P.y1; const ag = P.leads.spec(P.who).move.agility, h = pl.h, S = this.S = P.bodyScale; if (P.crouching) P.crouching = false; P.tilt = null;
    this.moving = false; if (pl.body && ph.has(pl.body)) { ph.pose(pl.body, this.p0, this.q0); const w = ph.velAt(pl.body, pl.edge, this.o); this.moving = isFinite(ph.mass(pl.body)) || Math.hypot(w[0], w[1], w[2]) > .01; }
    if (pl.down) { this.lower(); return; }
    const m = this.m = pl.kind === 'vault' ? MOVES.vault : pl.kind === 'over' ? MOVES.over : h > 1.7 * S ? MOVES.high : MOVES.low; const off = h - m.H * S, v = pl.speed; let k = m.rate * Math.sqrt(ag); this.s0 = -pl.gap; this.v0 = v;
    // skip the part of the clip where the feet would still be below the real ground
    let c0 = off < 0 && m !== MOVES.vault ? Math.max(m.grab, curve(-off / S, m.inv)) : m.grab; let T1: number, ca: number;
    if (m === MOVES.vault) { k = clamp(v / 2.69, .98, 1.7) * (.6 + .4 * Math.sqrt(ag)); const D = this.at(c0) + pl.gap, v1 = 2.69 * k * S; T1 = clamp(2 * D / (Math.max(v, .4) + v1), .1, .42); ca = Math.max(0, c0 - T1 * k * 30); }
    else { const D = Math.abs(this.at(c0) + pl.gap); T1 = clamp(D / Math.max(v * .75, 2.1), m === MOVES.low ? .16 : .24, .42) * (pl.air ? .6 : 1); ca = Math.max(m === MOVES.over ? 3 : m === MOVES.low ? v > 1.5 ? 4 : 1 : 0, c0 - T1 * k * 30); }
    this.c0 = c0; this.T1 = T1; this.k = k; this.ra = Math.max(.35, (c0 - ca) * F / T1); this.tc = this.tc0 = ca;
    if (m === MOVES.high && !pl.air) { this.pre = true; const g = 16.5, a = Math.max(v > 2 ? 9 : 3, g - T1 * 30 * 1.7); P.play('hang_grab', { fade: .12, from: a * F, speed: (g - a) * F / T1, hold: true }); } else P.play(m.clip, { fade: pl.air ? .12 : .14, from: ca * F, speed: this.ra, hold: true });
    P.cam.trauma(.05); P.stamina = Math.max(0, P.stamina - .03 - h * .02); P.ctx.events.emit('climb', { who: P.ent, kind: pl.kind, h }); this.thud = false;
  }
  private thud = false; private at(f: number) { return this.path(f, this.o)[0]; }
  end() { const e = this.P.ent; e.ikL = e.ikR = null; this.stepped = this.P.ctx.time.now + .12; this.hang = 0; }
  /** current edge and direction, following a boat or car */
  private base(): boolean {
    const pl = this.plan, d = pl.d, B = this.b; B[0] = pl.edge[0]; B[1] = pl.edge[1]; B[2] = pl.edge[2]; B[3] = d[0]; B[4] = d[2]; if (!this.moving) return true; const ph = this.P.ctx.physics!; if (!ph.has(pl.body)) return false; ph.pose(pl.body, this.p1, this.q1); const dy = quat.yawOf(this.q1 as any) - quat.yawOf(this.q0 as any), c = Math.cos(dy), s = Math.sin(dy), rx = B[0] - this.p0[0], rz = B[2] - this.p0[2]; B[0] = this.p1[0] + rx * c + rz * s; B[2] = this.p1[2] - rx * s + rz * c; B[1] += this.p1[1] - this.p0[1]; B[3] = d[0] * c + d[2] * s; B[4] = -d[0] * s + d[2] * c; return true;
  }
  private b = [0, 0, 0, 0, 1]; private o2 = [0, 0, 0];
  fixed(dt: number) {
    const P = this.P, pl = this.plan, m = this.m, I = P.intent; this.t += dt; this.tc0 = this.tc; if (!this.base()) { P.unplay(); P.go(P.foot); return; } const [ex, ey, ez, dx, dz] = this.b, ground = ey - pl.h; let s: number, y: number, yawK = 1, latK = 1;
    if (this.hang > 0 || this.dir < 0) { this.lowering(dt); return; }
    const o = this.o2; if (this.t < this.T1) { // approach: from where we are to where the clip has its hands on the edge
      const u = this.t / this.T1; this.tc = this.c0 - (this.T1 - this.t) * this.ra * 30; const a = this.path(this.c0, o), s1 = a[0], y1 = a[1]; const c1 = Math.min(this.c0 + 2, m.end), b = this.path(c1, this.o), w = this.k * 30 / (c1 - this.c0), sv = (b[0] - s1) * w * this.T1, yv = (b[1] - y1) * w * this.T1; const T = this.T1, h00 = 2 * u ** 3 - 3 * u * u + 1, h10 = u ** 3 - 2 * u * u + u, h01 = 1 - h00, h11 = u ** 3 - u * u; s = this.s0 * h00 + Math.min(this.v0 * T, 1.6 * Math.abs(s1 - this.s0)) * h10 + s1 * h01 + sv * h11;
      const up0 = this.pre ? 0 : pl.air ? P.v[1] * T * .5 : 0; const q = Math.min(1, u); y = pl.air ? y1 * h01 + up0 * h10 + yv * h11 : y1 * (y1 > 0 ? q * q * (1.6 - .6 * q) : q ** 3); yawK = ease.soft(u); latK = ease.soft(u);
      if (this.pre && u > .92) { this.pre = false; P.play(m.clip, { fade: .1, from: Math.max(0, this.c0) * F, speed: this.k, hold: true }); }
    } else {
      if (this.pre) { this.pre = false; P.play(m.clip, { fade: .1, from: this.c0 * F, speed: this.k, hold: true }); } this.tc = Math.min(m.end, this.c0 + (this.t - this.T1) * this.k * 30); const a = this.path(this.tc, o); s = a[0]; y = a[1]; if (!this.thud) { this.thud = true; P.ctx.audio?.impact?.(pl.surface, pl.edge, 14); }
    }
    const lat = (this.from[0] - pl.edge[0]) * pl.d[2] - (this.from[2] - pl.edge[2]) * pl.d[0]; P.place(ex + dx * s + dz * lat * (1 - latK), ground + y, ez + dz * s - dx * lat * (1 - latK), this.yaw + wrapAngle(yawOf(dx, dz) - this.yaw) * yawK, dt); P.grounded = false; P.crouchK = pl.crouch ? sat((this.tc - 24) / 8) : P.crouchK * .9; P.gait(0, 0, 0, 0, 'climb');
    this.hands(ex, ey, ez, dx, dz); const f = this.tc;
    // leave: into a walk as soon as both feet stand, into a fall when there is nothing on the far side
    const yaw = yawOf(dx, dz), go = I.mag > .25 && Math.abs(wrapAngle(I.yaw - yaw)) < 2; if (this.t <= this.T1) return; const v = Math.hypot(P.act[0], P.act[2]);
    if (pl.kind !== 'up' && pl.far < -.7 && f > (m === MOVES.vault ? 19 : 38)) { this.leave(m === MOVES.vault ? Math.max(1.4, v * .95) : 1, yaw, Math.min(0, P.act[1]), .25); return; }
    if (pl.crouch && f >= 30) { P.crouching = true; P.char?.setHeight(1.14); P.crouchK = 1; this.leave(go ? .9 : 0, yaw, 0, .25); return; }
    if (f >= m.end || (go && f >= m.soon)) this.leave(m === MOVES.vault ? go ? Math.max(1.7, v) : Math.min(1.6, v) : go ? 1.3 : 0, yaw, 0, m === MOVES.vault ? .16 : .22);
  }
  private leave(speed: number, yaw: number, vy: number, fade: number) { const P = this.P; P.v[1] = 0; P.go(P.foot, { speed, dir: yaw, vy }); P.unplay(fade); if (speed > 0 && this.m !== MOVES.vault) P.foot.slow(.7, .05); }
  /** palms on the edge while the clip has them there */
  private hands(ex: number, ey: number, ez: number, dx: number, dz: number) {
    const P = this.P, e = P.ent, m = this.m, f = this.tc, L = this.hl, Q = this.hr; if (this.pre || f < m.hands[0] || f > m.hands[1] || (this.dir > 0 && this.t < this.T1 * .8)) { e.ikL = e.ikR = null; return; }
    const w = .24 * this.S, i = m === MOVES.vault ? Math.min(this.plan.depth * .5, .24) - .02 : .055; L[0] = ex + dz * w + dx * i; L[1] = ey + .025; L[2] = ez - dx * w + dz * i; Q[0] = ex - dz * w + dx * i; Q[1] = ey + .025; Q[2] = ez + dx * w + dz * i; e.ikL = L; e.ikR = m === MOVES.vault ? null : Q;
  }
  private hl = [0, 0, 0]; private hr = [0, 0, 0];
  /** where the body will stand when this is over, relative to now (the camera makes room in time) */
  ahead(o: number[]): number[] | null { const pl = this.plan, P = this.P, b = this.b; if (pl.down || pl.kind === 'up') return null; const e = this.path(this.m.end, this.o); o[0] = b[0] + b[3] * e[0] - P.p[0]; o[1] = Math.max(-2.6, b[1] - pl.h + e[1] - P.p[1]); o[2] = b[2] + b[4] * e[0] - P.p[2]; return o; }
  /** below an edge the view has to come round to the wall; null = leave it alone */
  get lookTo(): number | null { return this.plan?.down ? yawOf(this.b[3], this.b[4]) : null; }
  frame() { const P = this.P, a = P.ctx.time.alpha, f = this.tc0 + (this.tc - this.tc0) * a; if (!this.pre && this.hang <= 0) P.pin(this.m.clip, f * F, (this.dir < 0 ? -1 : 1) * (this.t < this.T1 ? this.ra : this.k)); }

  // ---- down: turn round, lower yourself until the arms are straight, let go
  /** crouched at an edge and still pushing forward: is this a place to let yourself down? */
  brink(yaw: number, dt: number, want: boolean): boolean {
    const P = this.P, C = P.char, ph = P.ctx.physics; if (!ph || !C) return false; const fx = Math.sin(yaw), fz = Math.cos(yaw), p = P.p; const g = this.cast(p[0] + fx * .42, p[1] + .3, p[2] + fz * .42, [0, -1, 0], 1.6, 0); if (g) { this.edgeT = 0; return false; } if (!want) return true; if ((this.edgeT += dt) < .22) return true;
    const w = this.cast(p[0] + fx * .75, p[1] - .28, p[2] + fz * .75, [-fx, 0, -fz], 1.2, 0); if (!w || Math.abs(w.normal[1]) > .3) return true; const l = Math.hypot(w.normal[0], w.normal[2]), d = [-w.normal[0] / l, 0, -w.normal[2] / l]; const t = this.cast(w.point[0] + d[0] * .06, p[1] + .4, w.point[2] + d[2] * .06, [0, -1, 0], .8, 0); if (!t || t.normal[1] < .7) return true; const far = this.cast(w.point[0] - d[0] * .35, p[1] + .2, w.point[2] - d[2] * .35, [0, -1, 0], 14, 0); const drop = far ? p[1] + .2 - far.dist : -99; void drop;
    if (!this.free(w.point[0] - d[0] * .34, t.point[1] - 1, w.point[2] - d[2] * .34, .25)) return true; this.edgeT = 0; P.go(this, { kind: 'up', h: 2.3 * P.bodyScale, edge: [w.point[0], t.point[1], w.point[2]], d, depth: 2, body: w.body, gap: 0, far: far ? far.point[1] : -1e3, crouch: false, speed: 0, surface: t.surface, air: false, down: true } as Plan); return true;
  }
  /** from the roof edge onto a ladder */
  descend(L: Ladder) { const P = this.P, d = [Math.sin(L.yaw), 0, Math.cos(L.yaw)]; P.go(this, { kind: 'up', h: 1.1 * P.bodyScale, edge: [L.x, L.y1, L.z], d, depth: 2, body: 0, gap: 0, far: L.y0, crouch: false, speed: 0, surface: 8, air: false, down: true, ladder: L } as Plan); }
  private lower() { const P = this.P, L = this.plan.ladder, m = this.m = L ? MOVES.low : MOVES.high; this.dir = -1; this.hang = 0; this.armed = false; this.c0 = L ? 40 : 50; this.tc = this.tc0 = this.c0; this.k = 1.3; this.T1 = .45; this.t = 0; this.s0 = (P.p[0] - this.plan.edge[0]) * this.plan.d[0] + (P.p[2] - this.plan.edge[2]) * this.plan.d[2]; P.play(m.clip, { fade: .3, from: this.c0 * F, speed: .01, hold: true }); P.ctx.events.emit('climb', { who: P.ent, kind: 'down', h: 2 }); }
  private lowering(dt: number) {
    const P = this.P, I = P.intent, [ex, ey, ez, dx, dz] = this.b, o = this.o2, face = yawOf(dx, dz), ground = ey - this.plan.h; let yaw = face, s: number, y: number; if (I.mag < .2) this.armed = true;
    if (this.hang > 0) { // hanging: up again, or let go
      this.hang += dt; const a = this.path(0, o); s = a[0]; y = a[1]; P.base('hang_idle', { fade: .2, force: true }); const feet = ground + y + .38 * this.S, drop = feet - this.plan.far; const back = this.armed && I.mag > .4 && Math.abs(wrapAngle(I.yaw - face)) < 1.1; const off = I.crouchTap || I.take('drop') || this.armed && I.mag > .4 && Math.abs(wrapAngle(I.yaw - face)) > 2; if (I.crouchTap) I.crouchTap = false;
      if (this.hang > .25 && (I.jumpT < .15 || back)) { I.jumpT = 9; this.hang = 0; this.dir = 1; this.c0 = 0; this.t = this.T1 = .001; this.k = 1.45; this.tc = this.tc0 = 0; P.unplay(.1); P.play(this.m.clip, { fade: .12, speed: this.k, hold: true }); return; }
      if (off && this.hang > .2 || drop < .75 || P.stamina <= 0) { P.place(ex + dx * s, ground + y, ez + dz * s, face, dt); this.o2[0] = ex + dx * (s - .12); P.p[0] -= dx * .1; P.p[2] -= dz * .1; P.p[1] += .3 * this.S; P.go(P.foot, { speed: 0, vy: -.2 }); P.base('fall_loop', { fade: .25, force: true }); return; } P.stamina = Math.max(0, P.stamina - dt / 24);
    } else { // turn on the edge, then the clip backwards
      const u = sat(this.t / this.T1); if (u < 1) { const a = this.path(this.c0, o); s = this.s0 + (a[0] - this.s0) * ease.soft(u); y = this.plan.h; yaw = this.yaw + wrapAngle(face - this.yaw) * ease.soft(u); } else { const L = this.plan.ladder, last = L ? 8 : 0; this.tc = Math.max(last, this.c0 - (this.t - this.T1) * this.k * 30); const a = this.path(this.tc, o); s = a[0]; y = a[1]; if (this.tc <= last) { if (L) { P.place(ex + dx * s, ground + y, ez + dz * s, yaw, dt); P.go(P.ladderS, { L, top: true, s: ground + y }); return; } this.hang = .001; } }
    }
    P.place(ex + dx * s, ground + y, ez + dz * s, yaw, dt); P.grounded = false; P.crouchK *= .9; P.gait(0, 0, 0, 0, 'climb'); if (this.hang <= 0) this.hands(ex, ey, ez, dx, dz); else { P.ent.ikL = P.ent.ikR = null; }
  }
}

// ---------------------------------------------------------------- ladders
export interface Ladder { x: number; z: number; /** foot and top edge */ y0: number; y1: number; /** direction the climber faces */ yaw: number; /** height of the first rung above y0, distance between rungs */ first: number; step: number; remove(): void }
export class Ladders {
  list = new Set<Ladder>(); private P: Player | null = null; bind(P: Player) { this.P = P; }
  add(o: { x: number; z: number; y0: number; y1: number; yaw: number; first?: number; step?: number }): Ladder {
    const P = this.P!, E = P.ctx.ents, L: Ladder = { first: .3, step: .3, ...o, remove: () => { this.list.delete(L); E.removeInteraction(a); E.removeInteraction(b); if (P.state === P.ladderS && P.ladderS.L === L) P.go(P.foot); } }; const on = () => P.state === P.foot && !P.locked && P.grounded, fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
    const a = E.addInteraction({ pos: [o.x - fx * .4, o.y0, o.z - fz * .4], radius: 1.1, label: { es: 'Subir la escalera', en: 'Climb the ladder' }, enabled: on, action: () => P.go(P.ladderS, { L, top: false }) }), b = E.addInteraction({ pos: [o.x + fx * .3, o.y1, o.z + fz * .3], radius: 1.2, label: { es: 'Bajar por la escalera', en: 'Climb down the ladder' }, enabled: on, action: () => P.climb.descend(L) }); this.list.add(L); return L;
  }
  near(p: ArrayLike<number>, r = .9): Ladder | null { for (const L of this.list) if (p[1] > L.y0 - .6 && p[1] < L.y1 + .4 && Math.hypot(p[0] - L.x, p[2] - L.z) < r) return L; return null; }
}
/** the rung plane is 36 cm in front of the feet; the clip lifts the body by two rungs per cycle and is driven by the height, so hands and feet stay on their rungs in both directions */
const RUNG = .36;
export class LadderState implements State {
  readonly name = 'ladder'; readonly mode: Mode = 'climb'; L!: Ladder; private s = 0; private v = 0; private tr = 0; private T = .5; private from = [0, 0, 0]; private yaw0 = 0; private ph = 0; private ph0 = 0; private S = 1; private slideK = 0; private hl = [0, 0, 0]; private hr = [0, 0, 0]; private goal = 0; private snd = 0;
  constructor(private P: Player) { }
  /** body height at which the clip starts its cycle */ private zero(L: Ladder) { return L.y0 + L.first - .2 * this.S; }
  begin(a: { L: Ladder; top: boolean; s?: number }) {
    const P = this.P, L = a.L; this.L = L; this.S = P.bodyScale; this.v = 0; this.from = P.p.slice(); this.yaw0 = P.y1; P.crouching = false; P.crouchK = 0; this.slideK = 0; P.tilt = null; const z = this.zero(L), low = Math.max(L.y0, P.p[1]) + .06, n = Math.max(0, Math.ceil((low - z) / L.step - .02)); this.goal = a.s ?? z + n * L.step; this.s = this.goal; this.tr = a.s !== undefined ? 1 : 0; this.T = .55; this.ph = this.ph0 = this.phase(); if (a.s === undefined) P.play('ladder_mount', { fade: .15, speed: 1.45, hold: true }); else P.play('ladder_up', { fade: .15, loop: true, speed: .01 }); P.ctx.events.emit('climb', { who: P.ent, kind: 'ladder', h: L.y1 - L.y0 });
  }
  private phase() { const L = this.L, x = (this.s - this.zero(L)) / (2 * L.step); return x - Math.floor(x); }
  end(n: State) { const P = this.P; P.ent.ikL = P.ent.ikR = null; if (n !== P.climb) P.unplay(.2); }
  fixed(dt: number) {
    const P = this.P, I = P.intent, L = this.L, fx = Math.sin(L.yaw), fz = Math.cos(L.yaw), x = L.x - fx * RUNG * this.S, z = L.z - fz * RUNG * this.S; this.ph0 = this.ph;
    if (this.tr < 1) { this.tr = Math.min(1, this.tr + dt / this.T); const k = ease.soft(this.tr), up = smooth(.35, 1, this.tr); P.place(this.from[0] + (x - this.from[0]) * k, this.from[1] + (this.goal - this.from[1]) * up, this.from[2] + (z - this.from[2]) * k, this.yaw0 + wrapAngle(L.yaw - this.yaw0) * ease.soft(sat(this.tr * 1.4)), dt); if (this.tr >= 1) P.play('ladder_up', { fade: .1, loop: true, speed: .01, from: this.ph * P.clipDur('ladder_up') }); }
    else {
      // up and down whole rungs; with the sprint key down = slide with hands and feet on the rails
      const y = clamp(I.y, -1, 1), slide = y < -.3 && I.sprint; const vt = Math.abs(y) < .1 ? 0 : y > 0 ? y * (I.sprint ? 1.25 : .85) : slide ? -3.6 : y * .95; this.v += clamp(vt - this.v, -9 * dt, 7 * dt); this.slideK = clamp(this.slideK + (slide && this.v < -1.4 ? dt : -dt) * 5, 0, 1); if (vt === 0 && Math.abs(this.v) < .3) { const q = (this.s - this.zero(L)) / L.step, near = this.zero(L) + Math.round(q) * L.step; this.s += clamp(near - this.s, -.5 * dt, .5 * dt); this.v = 0; } else this.s += this.v * dt;
      if (Math.abs(this.v) > .1 && (this.snd -= Math.abs(this.v) * dt) <= 0) { this.snd = L.step; P.ctx.audio?.footstep?.(8, P.p, .7, 0); }
      this.ph = this.phase(); P.place(x, this.s, z, L.yaw, dt);
    }
    P.grounded = false; P.gait(0, 0, 0, 0, 'ladder'); this.rungs(fx, fz);
    if (this.tr >= 1 && I.jumpT < .15) { I.jumpT = 9; P.go(P.foot, { speed: 1.6, dir: wrapAngle(L.yaw + Math.PI), vy: 1.2 }); return; } if (this.tr >= 1 && (I.crouchTap || I.take('drop'))) { I.crouchTap = false; P.go(P.foot, { speed: .5, dir: wrapAngle(L.yaw + Math.PI) }); return; }
    if (this.tr >= 1 && this.s <= L.y0 + .03 && this.v < 0) { P.p[1] = L.y0 + .01; P.go(P.foot, { speed: 0 }); } else if (this.tr >= 1 && this.s >= L.y1 - 1.12 * this.S && this.v > 0) P.go(P.climb, { kind: 'up', h: L.y1 - P.p[1], edge: [L.x, L.y1, L.z], d: [fx, 0, fz], depth: 2, body: 0, gap: RUNG * this.S, far: 0, crouch: false, speed: .8, surface: 8, air: false } as Plan);
  }
  /** each hand holds its rung until the clip lets go */
  private rungs(fx: number, fz: number) {
    const P = this.P, e = P.ent, L = this.L; if (this.tr < 1 || this.slideK > .4) { e.ikL = e.ikR = null; return; } const y1 = L.y1 + .02; for (let k = 0; k < 2; k++) { const u = (this.ph + (k ? 0 : .5)) % 1, on = u < .62 || u > .97, H = k ? this.hr : this.hl; const base = this.s + (1.7 * this.S) - (u > .97 ? u - 1 : u) * 2 * L.step; const n = Math.round((base - L.y0 - L.first) / L.step), y = L.y0 + L.first + n * L.step; if (!on || y > y1) { if (k) e.ikR = null; else e.ikL = null; continue; } const s = (k ? -.2 : .2) * this.S; H[0] = L.x - fx * .035 + fz * s; H[1] = y + .015; H[2] = L.z - fz * .035 - fx * s; if (k) e.ikR = H; else e.ikL = H; }
  }
  frame() { if (this.tr < 1) return; const P = this.P, a = P.ctx.time.alpha; let d = this.ph - this.ph0; d -= Math.round(d); let f = this.ph0 + d * a; f -= Math.floor(f); const D = P.clipDur('ladder_up'), act: any = (P.ent as any).act; if (act && act.name === 'ladder_up') { act.speed = .0001; act.t = (this.slideK > .4 ? 0 : f) * D; } }
}
