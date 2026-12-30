// The bot at the wheel. Follows the lanes by pure pursuit, slows down for bends, obeys signals and stop signs, keeps its distance, drives round what never moves and turns in three moves before a street that is closed.
import type { Vehicle } from '../core/types';
import { LAYER } from '../core/types';
import { clamp, quat, sat, wrapAngle } from '../core/math';
import type { Player } from './player';

/** place where the route may have to wait */
interface Halt { /** metres along the route */ t: number; /** index of the signal, −1 stop sign, −2 give way */ k: number; g: number; /** −1 left, 1 right */ turn: number; done: boolean }
/** what stands ahead: metres from the bumper, its speed along our way; kind 0 nothing, 1 will move on, 2 stays */
interface View { d: number; v: number; kind: 0 | 1 | 2; foot: boolean }
const SIDE = [-.8, .8, -1.5, 1.5, -2.3, 2.3, -3.1, 3.1, -4, 4, -5.2, 5.2];
const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], Q = [0, 0, 0];

export class Trip {
  pts: number[][] = []; stuck = 0; maxStuck = 0; private cum: number[] = [0]; private halts: Halt[] = []; private i = 0; private base = 0; private lat = 0;
  private still = 0; private plans = 0; private tries = 0; private spot = [1e9, 1e9]; private gear = 1; private turning = false; private free = 0; private eyes = 0; private wait = 0; private shut = 0; private over = 0;
  /** metres beside the lane, wanted and now (+ = right) */ private shift = 0; private side = 0; private sight: View = { d: 99, v: 0, kind: 0, foot: false }; private bend = 40; private keyed = '';
  constructor(private P: Player, private goal: number[], private speed: number, private stop: number, private closed: Set<number>, private log: string[], private key: (k: string, v: number) => void) { }
  get length() { return this.cum[this.cum.length - 1]; }

  /** route over the lanes. `back`: the street ahead is closed, so turn round, or go back to the last corner of a one-way street */
  plan(v: Vehicle, back = false): boolean {
    const N: any = this.P.ctx.nav, R = N?.router, G = N?.graph, y = quat.yawOf(v.quat as any), direct = () => { this.pts = [Array.from(v.pos as number[]), [...this.goal]]; this.measure(); return !back; }; if (!N?.ok || !R || !G || !N.ends) return direct();
    const own = [...this.closed].filter(l => !R.closed.has(l)); for (const l of own) R.closed.add(l);
    try {
      const go = N.ends(this.goal, undefined, 4); if (!go.length) return direct(); let st: any[] = N.ends(v.pos, back ? y + Math.PI : y).filter((e: any) => !this.closed.has(e.l)); const pre: number[][] = [];
      if (back && !st.some(e => Math.cos(N.pose(e.l, e.s).yaw - y) < -.3)) { const h = N.lane(v.pos, y); if (!h) return false; for (let s = h.s; s > 0; s -= 5) pre.push(N.pose(h.id, s).pos); const j = G.jf[h.id]; st = []; for (let e = G.joo[j]; e < G.joo[j + 1]; e++) for (let r = G.jo[e], l = G.r0[r]; l < G.r0[r] + G.rn[r]; l++) if (l !== h.id && !this.closed.has(l)) st.push({ l, s: Math.min(1, G.len[l] * .2), c: 0 }); }
      if (!st.length) return false; const r = R.find(st[0].l, st[0].s, go, { start: st, mode: 0 }); if (!r) return false; const line: number[][] = R.polyline(r); if (!line.length) return false; this.pts = [...pre, ...line.map(q => [q[0], q[1], q[2]])]; this.measure();
      let k = pre.length; for (const c of r.lanes) { if (G.kind[c] !== 1) continue; const p = N.pose(c, 0).pos; let b = 1e9, at = k; for (let i = k; i < this.pts.length && i < k + 400; i++) { const d = Math.hypot(this.pts[i][0] - p[0], this.pts[i][2] - p[2]); if (d < b - .01) { b = d; at = i; } else if (b < 1 && d > 12) break; } k = at; const ctl = G.ctl[c], sig = G.jsig[G.jf[c]], tn = G.turn[c]; this.halts.push({ t: this.cum[at], k: ctl === 1 && sig >= 0 && G.sg[c] >= 0 ? sig : ctl === 2 ? -1 : ctl >= 3 && ctl < 5 ? -2 : -3, g: G.sg[c], turn: tn === 1 || tn === 4 || tn === 3 ? -1 : tn === 2 || tn === 5 ? 1 : 0, done: false }); }
      return true;
    } finally { for (const l of own) R.closed.delete(l); }
  }
  private measure() { this.i = 0; this.halts = []; this.shift = 0; this.side = 0; this.cum = [0]; for (let i = 1; i < this.pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][2] - this.pts[i - 1][2])); }
  /** place on the route `t` metres from its start, `s` metres to the right of it */
  private at(t: number, s: number, o: number[]) { const P = this.pts, c = this.cum; let k = clamp(this.i, 1, P.length - 1); if (P.length < 2) { o[0] = P[0][0]; o[1] = P[0][1]; o[2] = P[0][2]; return o; } while (k > 1 && c[k - 1] > t) k--; while (k < P.length - 1 && c[k] < t) k++; const a = P[k - 1], b = P[k], l = c[k] - c[k - 1] || 1e-3, f = (t - c[k - 1]) / l, x = (b[0] - a[0]) / l, z = (b[2] - a[2]) / l; o[0] = a[0] + (b[0] - a[0]) * f - z * s; o[1] = a[1] + (b[1] - a[1]) * clamp(f, 0, 1); o[2] = a[2] + (b[2] - a[2]) * f + x * s; return o; }
  /** where we are along the route and beside it */
  private locate(x: number, z: number, reach: number) {
    const P = this.pts, c = this.cum, on = (k: number) => { const a = P[k - 1], b = P[k], l = c[k] - c[k - 1] || 1e-3, ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, f = (x - a[0]) * ux + (z - a[2]) * uz; this.lat = -(x - a[0]) * uz + (z - a[2]) * ux; return f / l; };
    if (P.length < 2) { this.base = 0; return; } this.i = Math.max(1, this.i); while (this.i < P.length - 1) { const f = on(this.i); if (f > 1 || Math.hypot(P[this.i][0] - x, P[this.i][2] - z) < reach && on(this.i + 1) > -.05) this.i++; else break; } const f = on(this.i); this.base = c[this.i - 1] + clamp(f, this.i === 1 ? -1 : 0, 1.2) * (c[this.i] - c[this.i - 1]);
  }

  /** free way along the route, `s` metres to its right; the way over there takes a few metres */
  private look(v: Vehicle, D: number, s: number): View {
    const P = this.P, ph = P.ctx.physics!, dim = v.spec?.dims ?? [1.8, 1.5, 4.4], w = clamp(dim[0] * .5 * .96, .32, 1.3), half = dim[2] / 2, as = Math.abs(v.speed), ig = [v.body, P.char?.body ?? 0], ramp = 4 + as * .9; A[0] = v.pos[0]; A[1] = v.pos[1] + w + .14; A[2] = v.pos[2]; let run = 0;
    for (let e = half + 2; ; e += e < 14 ? 3.5 : 6) {
      const t = Math.min(e, D + half); this.at(this.base + t, this.lat + (s - this.lat) * sat((t - half * .6) / ramp), B); B[1] += w + .14; if (Math.abs(B[1] - A[1]) > 3) B[1] = A[1]; let dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2]; const l = Math.hypot(dx, dy, dz); if (l > .05) {
        dx /= l; dy /= l; dz /= l; C[0] = dx; C[1] = dy; C[2] = dz; let h: any = ph.sphereCast(A, C, l, w, LAYER.world | LAYER.dynamic | LAYER.character | LAYER.vehicle | LAYER.debris, ig), dist = h ? h.dist + w : 0; const en: any = h ? P.ctx.ents.ofBody(h.body) : null;
        if (h && !en && h.normal[1] > .5) { /* the road itself */ h = ph.raycast(A, C, l, LAYER.world, ig); dist = h ? h.dist : 0; if (h && h.normal[1] > .5) h = null; } else if (h && (!en || en.kind === 'prop') && (ph as any).layerOf?.(h.body) !== LAYER.world && ((ph as any).mass?.(h.body) ?? 99) < 18) h = null;
        if (h) { const live = !!en && /player|ped|animal/.test(en.kind), car = en?.kind === 'vehicle', u = en?.vel ? en.vel[0] * dx + en.vel[2] * dz : 0; const goes = live || car && (Math.abs(en.speed) > .5 || !!en.seats?.[0] || !!(P.ctx.traffic as any)?.of?.(en)); return { d: Math.max(0, run + dist - half), v: u, kind: goes ? 1 : 2, foot: live }; }
      } run += l; A[0] = B[0]; A[1] = B[1]; A[2] = B[2]; if (t >= D + half) break;
    }
    return { d: 99, v: 0, kind: 0, foot: false };
  }
  /** free metres before (1) or behind (−1) the bumper on the arc the wheels are turned to */
  private feel(v: Vehicle, dir: 1 | -1, steer: number): number {
    const ph = this.P.ctx.physics!, dim = v.spec?.dims ?? [1.8, 1.5, 4.4], half = dim[2] / 2, y = quat.yawOf(v.quat as any), w = Math.max(.1, dim[0] / 2 - .32), a = dir > 0 ? y - steer * .3 : y + Math.PI + steer * .3; let m = 3; for (const s of [-w, w]) { const x = v.pos[0] + Math.sin(y) * (half - .5) * dir - Math.cos(y) * s, z = v.pos[2] + Math.cos(y) * (half - .5) * dir + Math.sin(y) * s; Q[0] = x; Q[1] = v.pos[1] + .75; Q[2] = z; C[0] = Math.sin(a); C[1] = 0; C[2] = Math.cos(a); const h = ph.sphereCast(Q, C, 3.4, .32, LAYER.world | LAYER.dynamic | LAYER.character | LAYER.vehicle, [v.body, this.P.char?.body ?? 0]); if (h && h.normal[1] < .5) m = Math.min(m, h.dist - .15); } return m;
  }
  /** highest speed for the bends that are coming, seen from here */
  private bends(as: number): number {
    let m = 60; const lim = 8 + as * 2.6, alat = 2.5; for (let t = 0; t < lim; t += 3) { this.at(this.base + t - 3, 0, A); this.at(this.base + t, 0, B); this.at(this.base + t + 3, 0, C); const a = Math.abs(wrapAngle(Math.atan2(C[0] - B[0], C[2] - B[2]) - Math.atan2(B[0] - A[0], B[2] - A[2]))); if (a < .02) continue; const c = Math.max(2.5, Math.sqrt(alat * 3 / a)); m = Math.min(m, Math.sqrt(c * c + 4.4 * Math.max(0, t - 2))); } return m;
  }
  /** the lanes here lead nowhere: another way */
  private block(v: Vehicle): boolean {
    const N: any = this.P.ctx.nav, G = N?.graph; this.log.push(`street closed at ${Array.from(v.pos as number[]).map(n => n.toFixed(1)).join(',')}`); if (++this.plans > 8 || !G) return false; const y = quat.yawOf(v.quat as any), t = this.at(this.base + 7, 0, [0, 0, 0]);
    for (const p of [t, v.pos as number[]]) { const h = N.lane(p, y); if (!h || h.dist > 7 || Math.cos(h.yaw - y) < .3) continue; this.closed.add(h.id); for (const D of [G.left, G.right]) for (let l = h.id; (l = D[l]) >= 0 && G.kind[l] === G.kind[h.id];) this.closed.add(l); break; }
    return this.plan(v, true);
  }
  private tap(k: string) { this.keyed = k; this.key(k, 1); }

  /** one frame; the reason when the trip is over */
  step(dt: number): string | null {
    const P = this.P, v = P.vehicle; if (!v || P.state !== P.ride || P.ride.seat !== 0) return 'not driving'; if (this.keyed) { this.key(this.keyed, 0); this.keyed = ''; } const x = v.pos[0], z = v.pos[2], sp = v.speed, as = Math.abs(sp), y = quat.yawOf(v.quat as any), q = v.quat;
    if ((v as any).wreck || (v as any).onFire || v.hp !== undefined && v.hp <= 0) return 'wrecked'; this.over = 1 - 2 * (q[0] * q[0] + q[2] * q[2]) < .35 ? this.over + dt : 0; if (this.over > 2.5) return 'overturned';
    this.locate(x, z, 2.5 + as * .12); const left = this.length - this.base, end = this.pts[this.pts.length - 1], dEnd = Math.hypot(end[0] - x, end[2] - z); if (left < this.stop + .3 && dEnd < this.stop + 3 || this.i >= this.pts.length - 1 && dEnd < this.stop) { this.drive(0, 0, sp, true); return as < .5 ? 'ok' : null; }
    // what the eyes see, ten times a second
    if (P.ctx.physics && (this.eyes -= dt) <= 0) {
      this.eyes = .1; this.bend = this.bends(as); const D = Math.min(clamp(5 + as * 1.35 + as * as * .13, 8, 48), Math.max(3, left + 1)); let s = this.look(v, D, this.shift); if (s.kind === 1 && this.wait > (s.foot ? 9 : 24)) s.kind = 2;
      if (s.kind === 2 && s.d < 24 && !this.turning) { for (const k of SIDE) { if (k === this.shift) continue; const n = this.look(v, s.d + 9, k); if (!n.kind || n.d > s.d + 7) { this.shift = k; s = n; break; } } } else if (this.shift && s.kind !== 2) { const n = this.look(v, 15 + as, 0); if (!n.kind || n.kind === 1 && n.v > 1) this.shift = 0; } this.sight = s;
    }
    const s = this.sight; this.side += clamp(this.shift - this.side, -dt * (.25 + as * .4), dt * (.25 + as * .4)); let want = Math.min(this.speed, this.bend, Math.sqrt(1 + 5 * Math.max(0, left - this.stop * .5)));
    if (s.kind) want = Math.min(want, s.kind === 1 ? Math.sqrt(Math.max(0, Math.max(0, s.v) ** 2 + 6 * (s.d - 2 - as * .3))) : Math.sqrt(5.4 * Math.max(0, s.d - 1.1))); if (Math.abs(this.shift - this.lat) > .9) want = Math.min(want, 5.5);
    // signals, stop signs, indicators
    const half = (v.spec?.dims?.[2] ?? 4.4) / 2, S: any = (P.ctx.nav as any)?.signals; for (const h of this.halts) { const d = h.t - this.base - half; if (d < -2.5 || h.done) continue; if (d > 60) break; if (h.turn && d < 14 + as * 1.6 && v.indicators !== h.turn && !this.keyed && d > 1) this.tap(h.turn < 0 ? 'melee' : 'use'); const line = Math.sqrt(5.2 * Math.max(0, d - .5)); if (h.k >= 0) { const c = S?.group?.(h.k, h.g) ?? 3; if (c === 0) want = Math.min(want, Math.max(4.5, line)); else if (c === 1 && d > -1 || c === 2 && d > as * as / 7) want = Math.min(want, line); } else if (h.k === -1) { want = Math.min(want, line); if (d < 1.6 && as < .5) h.done = true; } else if (h.k === -2) want = Math.min(want, Math.max(4.2, line)); if (d > 0) break; }
    // way of the wheels
    this.at(this.base + 4.2 + as * .55 + half * .4, this.side, A); const off = wrapAngle(Math.atan2(A[0] - x, A[2] - z) - y); let st = clamp(-off * (2.3 - sat(as / 30) * 1.2), -1, 1);
    if (!this.turning && Math.abs(off) > 1.25) { this.turning = true; this.gear = 1; } else if (this.turning && Math.abs(off) < .5) { this.turning = false; this.gear = 1; }
    if (this.turning) { const d = off > 0 ? -1 : 1; if (this.gear > 0 ? this.feel(v, 1, d) < .55 : this.feel(v, -1, d) < .5 || Math.abs(off) < .8) this.gear = -this.gear; st = d * this.gear; want = Math.min(want < .5 && s.kind === 1 && s.d < 2 && this.gear > 0 ? 0 : 2.6, 2.6) * this.gear; }
    // a car does not move without a reason: free it. Somebody in the way hears the horn
    this.wait = s.kind === 1 && s.d < 6 && as < .5 && want < 1 ? this.wait + dt : as > 1 ? 0 : this.wait; this.key('horn', s.foot && this.wait > 2.5 && this.wait % 3.5 < .35 ? 1 : 0);
    this.shut = s.kind === 2 && s.d < 3.4 && as < .5 && !this.turning ? this.shut + dt : 0; if (this.shut > .8) { this.shut = 0; this.stuck++; if (this.block(v)) return null; this.free = 1.5; this.shift = SIDE[(this.stuck * 5) % SIDE.length]; }
    if (this.free > 0) { this.free -= dt; const r = Math.sign(off || 1); if (this.feel(v, -1, r) < .4) this.free = 0; this.drive(-2.4, r * .8, sp); return null; }
    if (as < .35 && Math.abs(want) > 1) { this.still += dt; this.maxStuck = Math.max(this.maxStuck, this.still); if (this.still > 2.4) { this.still = 0; this.stuck++; this.gear = -this.gear; this.free = 1.6; if (Math.hypot(this.spot[0] - x, this.spot[1] - z) < 9) this.tries++; else { this.tries = 1; this.spot = [x, z]; } this.log.push(`car stuck at ${Array.from(v.pos as number[]).map(n => n.toFixed(1)).join(',')}`); if (this.tries >= 3) { this.tries = 0; this.block(v); } } } else if (as > 1.5) this.still = 0;
    if (this.stuck > 24) return 'stuck'; this.drive(want, st, sp); return null;
  }
  /** wanted speed (minus = backwards) and wheel → keys */
  private drive(want: number, st: number, sp: number, park = false) {
    this.key('right', st > .03 ? st : 0); this.key('left', st < -.03 ? -st : 0); const e = want - sp; if (park || Math.abs(want) < .25) { this.key('fwd', 0); this.key('back', sp > .3 ? 1 : 0); this.key('handbrake', Math.abs(sp) < .6 ? 1 : 0); return; } this.key('handbrake', 0);
    if (want > 0) { this.key('fwd', e > .15 ? clamp(e * .4 + .12, .15, 1) : 0); this.key('back', e < -.7 ? clamp(-e * .24, .1, 1) : 0); } else { this.key('back', e < -.1 ? clamp(-e * .5 + .2, .25, .85) : 0); this.key('fwd', e > 1 ? .4 : 0); }
  }
}
