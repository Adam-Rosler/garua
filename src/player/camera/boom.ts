// Camera arm that never lets the lens into anything: sphere casts for certainty, side feelers so it starts moving in before a wall arrives; it walks round poles and young trees instead of hopping in front of them.
import { LAYER, type Ctx, type Hit } from '../../core/types';
import { clamp, sat, smooth, wrapAngle } from '../../core/math';
import { Spring, rightX, rightZ } from '../util';
import { dirOf } from './pose';
// Rolling garage doors and sliding gates stay on the dynamic layer even
// when closed. The lens must stay on the same side as the subject.
const HARD = LAYER.world | LAYER.dynamic | LAYER.vehicle | LAYER.glass, R = .19, UP = [0, 1, 0], LIFTS = [.18, .34, .55, .85];
export class Boom {
  private d = new Spring(2.5); private side = new Spring(1); private hold = 0; private feel = [9, 9, 9, 9, 9, 9]; private k = 0; private t3 = [0, 0, 0]; private s1 = [0, 0, 0]; private s2 = [0, 0, 0]; private ig: number[] = []; /** current arm length */ len = 2.5; /** how squeezed the arm is, 0 = free */ tight = 0; private first = true;
  constructor(private ctx: Ctx) { }
  reset() { this.first = true; }
  /** radius of a thing the lens can walk round (poles, signs, lamps, young trees), else 0 */
  private slim(e: any): number { if (e?.kind !== 'prop') return 0; const t = e.tree?.trunkRadius; if (t) return t < .34 ? t : 0; const z = e.def?.size; if (!(z?.[0] > 0)) return 0; const m = Math.min(z[0], z[2]); return m < .28 || (z[1] > 1.8 && m < 1 && z[1] / m > 3) ? clamp(m / 2, .04, .14) : 0; }
  private skip(h: Hit): boolean { const e: any = h.entity; if (!e) return false; if (e.kind === 'ped' || e.kind === 'animal' || e.kind === 'player' || e.kind === 'pickup' || e.kind === 'projectile') return true; return !this.strict && this.slim(e) > 0; }
  private strict = false; private posts: { x: number; z: number; r: number; b: number }[] = []; private postT = 0; private sides = new Map<number, number>(); private sw = new Spring(); /** radians the picture turns to keep the lead in place while the lens steps aside */ sway = 0;
  private dodge(o: number[], yaw: number, want: number, fresh: boolean, speed: number, dt: number) {
    const ph = this.ctx.physics!, L = this.posts, reach = .78 + Math.min(32, speed) * .1; if ((this.postT -= dt) <= 0 || L.length || fresh) { this.postT = .04; L.length = 0; for (const b of ph.overlap(o, reach + .57, LAYER.world | LAYER.dynamic)) { const e = this.ctx.ents.ofBody(b), r = e ? this.slim(e) : 0; if (r) L.push({ x: e!.pos[0], z: e!.pos[2], r, b }); } if (this.sides.size > 32 && !L.length) this.sides.clear(); }
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = rightX(yaw), rz = rightZ(yaw); let t = 0; for (const q of L) { const dx = o[0] - q.x, dz = o[2] - q.z, al = dx * fx + dz * fz, la = dx * rx + dz * rz, need = q.r + R + .03, len = need + reach; if (Math.abs(al) > len) continue; let s = this.sides.get(q.b); if (!s || Math.abs(la) > need) this.sides.set(q.b, s = la >= 0 ? 1 : -1); const push = need * (.5 + .5 * Math.cos(Math.PI * al / len)) - la * s; if (push > 0) { const v = s * push; if (Math.abs(v) > Math.abs(t)) t = v; } }
    const x = fresh ? this.sw.set(t) : this.sw.to(t, .03, dt); this.sway = Math.atan2(x, Math.max(1, want)) * .75; if (Math.abs(x) < .002) return; const u = x > 0 ? 1 : -1, w = Math.abs(x), n = this.ig.length; for (const q of L) this.ig.push(q.b); const h = ph.sphereCast(o, [rx * u, 0, rz * u], w, R * .9, HARD, this.ig); this.ig.length = n; const g = h ? h.dist : w; if (h && g < w * .7) for (const q of L) this.sides.set(q.b, -u); o[0] += rx * u * g; o[2] += rz * u * g;
  }
  private f2 = [0, 0, 0];
  private cast(from: number[], dir: number[], len: number, r: number): number {
    const ph = this.ctx.physics; if (!ph?.sphereCast) return len; const n = this.ig.length, F = this.f2; let d = len, off = 0; F[0] = from[0]; F[1] = from[1]; F[2] = from[2]; for (let i = 0; i < 5; i++) { const h = ph.sphereCast(F, dir, len - off, r, HARD, this.ig); if (!h) break; if (this.skip(h)) { this.ig.push(h.body); continue; } if (h.dist < .012 && off < .2 && h.normal[0] * dir[0] + h.normal[1] * dir[1] + h.normal[2] * dir[2] > -.02 && off + .06 < len) { /* only grazing what we move away from */ off += .06; F[0] += dir[0] * .06; F[1] += dir[1] * .06; F[2] += dir[2] * .06; continue; } d = off + h.dist; break; } this.ig.length = n; return d;
  }
  // ---- the start of the arm must be free, even with the body flat against a wall
  private nx = new Spring(); private ny = new Spring(); private nz = new Spring(); private nd = 0; private anchor = [0, 0, 0]; private c = [0, 0, 0];
  private open(p: number[], r: number): boolean { const l = this.ctx.physics!.overlap(p, r, HARD); for (const b of l) if (!this.ig.includes(b)) return false; return true; }
  private clear(head: number[], yaw: number, dt: number): number[] {
    const A = this.anchor, C = this.c; let ox = 0, oy = 0, oz = 0; if (!this.open(head, R + .02)) { let found = false; for (const r of [.07, .14, .23, .33]) { for (let i = 0; i < 10 && !found; i++) { const k = (this.nd + i) % 10, a = yaw + Math.PI + (k < 8 ? (k & 1 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 4 : 0), up = k === 8 ? 1 : k === 9 ? -1 : 0; const dx = up ? 0 : Math.sin(a) * r, dy = up * r, dz = up ? 0 : Math.cos(a) * r; C[0] = head[0] + dx; C[1] = head[1] + dy; C[2] = head[2] + dz; if (!this.open(C, R + (r < .3 ? .035 : .005))) continue; const l = r, h = this.ctx.physics!.raycast(head, [dx / l, dy / l, dz / l], l, HARD, this.ig); if (h) continue; ox = dx; oy = dy; oz = dz; this.nd = k; found = true; } if (found) break; } }
    if (this.first) { this.nx.set(ox); this.ny.set(oy); this.nz.set(oz); } else { const t = ox || oy || oz ? .05 : .2; this.nx.to(ox, t, dt); this.ny.to(oy, t, dt); this.nz.to(oz, t, dt); } A[0] = head[0] + this.nx.x; A[1] = head[1] + this.ny.x; A[2] = head[2] + this.nz.x; if ((ox || oy || oz) && !this.open(A, R)) { this.nx.set(ox); this.ny.set(oy); this.nz.set(oz); A[0] = head[0] + ox; A[1] = head[1] + oy; A[2] = head[2] + oz; } return A;
  }
  private sv = [0, 0, 0]; private near = false; private x1 = [0, 0, 0];
  /** pivot k of the way from the head to the shoulder, for a view turned by `turn` */
  private at(head: number[], k: number, turn: number, o: number[]) { const s = this.sv, c = turn ? Math.cos(turn) : 1, n = turn ? Math.sin(turn) : 0; o[0] = head[0] + (s[0] * c + s[2] * n) * k; o[1] = head[1] + s[1] * k; o[2] = head[2] + (s[2] * c - s[0] * n) * k; return o; }
  /** how far out the shoulder may be so that the arm keeps four fifths of the length it has from the middle (exact for a flat wall) */
  private middle(head: number[], k: number, yaw: number, turn: number, pitch: number, want: number): number { const u = dirOf(yaw + turn, pitch, [0, 0, 0]); u[0] = -u[0]; u[1] = -u[1]; u[2] = -u[2]; const a = this.cast(this.at(head, k, turn, this.x1), u, want, R); if (a > want * .97) return k; const b = this.cast(this.at(head, 0, 0, this.x1), u, want, R), w = smooth(.15, .4, b - a); /* with the back to a wall beside the head is the better place */ return a >= b * .8 || !w ? k : k * (1 + (sat(.2 * b / (b - a)) - 1) * w); }
  /** A corner has come between lens and body: the lens does not hop, for a tenth of a second it runs in along the arm on its own side of the thing and passes only the thing itself in one step. */
  private late = 0; private x2 = [0, 0, 0]; private x3 = [0, 0, 0];
  private runIn(S: number[], back: number[], lim: number, dt: number): number {
    const now = this.d.x, gap = now - lim; if (gap < .28 || (this.late += dt) > .15) return lim; const X = this.x2, u = this.x3; for (let i = 0; i < 3; i++) { X[i] = S[i] + back[i] * now; u[i] = -back[i]; } if (!this.open(X, R * .9)) return lim; const free = this.cast(X, u, gap, R * .9), step = Math.max(8, gap / .1) * dt; return free > step + .01 ? now - step : lim;
  }
  private yaw0 = 0; private rate = 0; private feelP = 9; private up = new Spring(); private upT = 0; private upK = 0;
  /** head: safe point inside the body · shoulder: wished pivot · yaw/pitch: view · want: arm length. Writes the lens position. */
  solve(head0: number[], shoulder: number[], yaw: number, pitch: number, want: number, ignore: number[], dt: number, out: number[], speed = 0, /** where the body will be in a moment, relative to now */ ahead: number[] | null = null, /** velocity of the head, m/s */ vel: number[] | null = null): number {
    const ph = this.ctx.physics, S = this.t3; this.ig.length = 0; for (const b of ignore) if (b) this.ig.push(b); const head = ph?.overlap ? this.clear(head0, yaw, dt) : head0; const sv = this.sv, s0 = sv[0] = shoulder[0] - head[0], s1 = sv[1] = shoulder[1] - head[1], s2 = sv[2] = shoulder[2] - head[2], sl = Math.hypot(s0, s1, s2); if (this.first || dt <= 0) this.rate = 0; else this.rate += (clamp(wrapAngle(yaw - this.yaw0) / dt, -8, 8) - this.rate) * (1 - Math.exp(-dt * 18)); this.yaw0 = yaw;
    // the shoulder keeps a hand's breadth from a wall beside us; when the arm behind it is cut short, going back to the middle gives more room
    let k = 1, soft0 = 1; if (ph && sl > .02) { const u = [s0 / sl, s1 / sl, s2 / sl], l = this.cast(head, u, sl + .14, R); k = soft0 = sat((l - .13) / sl); if (k > .02 && !this.first && (this.len < want * .85 || this.near)) { const turn = Math.abs(this.rate) > .5 ? clamp(this.rate * .17, -.9, .9) : 0; soft0 = this.middle(head, k, yaw, 0, pitch, want); if (turn) soft0 = Math.min(soft0, this.middle(head, k, yaw, turn, pitch, want)); } }
    if (this.first) this.side.set(k); const sk = Math.min(k, this.side.to(soft0, soft0 < this.side.x ? .08 : .34, dt)); if (sk < this.side.x - .002) this.side.x = sk; this.at(head, sk, 0, S);
    const back = dirOf(yaw, pitch, [0, 0, 0]); back[0] = -back[0]; back[1] = -back[1]; back[2] = -back[2];
    // something low right behind us (a wall just climbed, a parapet): look over it instead of creeping into the neck
    if (ph) {
      if ((this.upT -= dt) <= 0 || this.first) {
        this.upT = ahead ? .05 : .08; const S1 = this.s1, X = this.s2; X[0] = S[0]; X[1] = S[1]; X[2] = S[2]; if (ahead) { for (let i = 0; i < 3; i++) X[i] += ahead[i]; } let best = 0; const now = this.cast(X, back, want, R); if (now < want * .62 && now < 1.6) { let bl = now + .45; for (const u of LIFTS) { const free = this.cast(X, UP, u, R); if (free < u - .02) break; S1[0] = X[0]; S1[1] = X[1] + u; S1[2] = X[2]; const l = this.cast(S1, back, want, R); if (l > bl) { bl = l + .3; best = u; } } } else if (this.upK > 0 && now < want * .9) best = this.upK; this.upK = best;
      }
      const v = this.first ? this.up.set(this.upK) : this.up.to(this.upK, this.upK > this.up.x ? ahead ? .2 : .1 : .32, dt); if (v > .01) S[1] += Math.min(v, this.cast(S, UP, v + .05, R));
    }
    const lim = this.cast(S, back, want, R), fresh = this.first;
    // feelers: two per frame, round robin; while turning one more looks where the arm will be in a moment
    const OFF = [.2, -.2, .42, -.42, .75, -.75], W = [.45, .45, .2, .2, .06, .06]; const feel = (o: number, r: number, from = S) => { const u = dirOf(yaw + o, pitch, [0, 0, 0]); u[0] = -u[0]; u[1] = -u[1]; u[2] = -u[2]; return this.cast(from, u, want, r); };
    if (ph) for (let n = 0; n < 2; n++) { const i = this.k++ % 6; this.feel[i] = feel(OFF[i], R * .8); } let soft = want; for (let i = 0; i < 6; i++) if (this.feel[i] < want - .02) soft = Math.min(soft, want + (this.feel[i] - want) * W[i]); if (ph && Math.abs(this.rate) > .7) { const t = clamp(this.rate * (this.k & 2 ? .12 : .26), -1.1, 1.1), X = this.at(head, Math.min(sk, soft0), t, this.s2); X[1] += S[1] - (head[1] + s1 * sk); this.feelP = feel(t, R * .9, X); if (this.feelP < want - .02) soft = Math.min(soft, want + (this.feelP - want) * .94); } let feelM = want; if (ph && vel) { // walking on for a fifth of a second: a corner or a door frame is about to come between
      const m = Math.hypot(vel[0], vel[2]) * .22; if (m > .12) { const X = this.s2, u = this.x1, t = clamp(this.rate * .2, -.8, .8); u[0] = vel[0] * .22 / m; u[1] = 0; u[2] = vel[2] * .22 / m; const f = Math.max(0, this.cast(S, u, m, R) - .03); for (let i = 0; i < 3; i++) X[i] = S[i] + u[i] * f; feelM = feel(t, R * .95, X); if (feelM < want - .02) soft = Math.min(soft, want + (feelM - want) * .94); } }
    this.near = lim < want * .9 || soft < want * .8; soft = Math.max(soft, Math.min(.55, want)); const goal = Math.min(lim, soft);
    if (this.first) { this.d.set(goal); this.first = false; } if (goal < this.d.x - .004) { this.hold = .16; this.d.to(goal, lim < this.d.x ? .05 : this.feelP < this.d.x * .5 && Math.abs(this.rate) > .7 || feelM < this.d.x * .6 ? .075 : .13, dt); } else if ((this.hold -= dt) <= 0) this.d.to(goal, speed > 5 ? .26 : .36, dt); else this.d.v *= .5; if (this.d.x > lim) { this.d.x = this.runIn(S, back, lim, dt); if (this.d.v > 0) this.d.v = 0; } else this.late = 0; this.len = Math.max(0, this.d.x); this.tight = sat(1 - this.len / Math.max(.1, want)); for (let i = 0; i < 3; i++) out[i] = S[i] + back[i] * this.len;
    if (ph) { this.dodge(out, yaw, want, fresh, speed, dt); if (!this.open(out, .1)) { /* still something there (a sign plate, two poles side by side): in front of it, as with a wall */ this.strict = true; const l = Math.min(this.len, this.cast(S, back, want, R)); this.strict = false; for (let i = 0; i < 3; i++) out[i] = S[i] + back[i] * l; this.sw.set(0); this.sway = 0; } } return this.len;
  }
}
