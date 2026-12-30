// Movement of people: corridor following, reciprocal avoidance, kerbs and signals, groups, ground height, turning. No rendering, no life model; runs headless in the tests.
import type { Agent, Group } from './agent'; import { pp } from './path'; import * as S from './steer'; import { PT, type PedGraph } from '../nav/ped';
export interface Mover { x: number; z: number; /** feet; missing = any height */ y?: number; vx: number; vz: number; r: number; /** share of the avoidance people take */ share: number; id: any }
export interface Terrain { /** walkable height; hint = height of the path there */ y(x: number, z: number, y: number, hint: number, deck: boolean): number; crossing(e: number): { walk: string; left: number }; /** seconds until something crosses the strip */ hazard(ax: number, az: number, bx: number, bz: number, half: number): number; wants?(a: Agent, ax: number, az: number, bx: number, bz: number): void; /** posts, trees, benches near a point: f(x, z, radius) */ solid(x: number, z: number, r: number, f: (x: number, z: number, r: number) => void): void; /** vehicles near a point */ cars?(x: number, z: number, r: number, f: (m: Mover) => void): void }
const P = pp(), Q = pp(), crossingPoint = pp(), LAT = [0]; const NB = 9; const nbr: any[] = new Array(NB), nd = new Float64Array(NB);
const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export class Sim {
  all: Agent[] = []; grid = new S.Grid<Agent>(3); movers: Mover[] = []; now = 0; frame = 0; g: PedGraph | null = null; private gt = 0; /** strips people are waiting to cross or crossing, for drivers */ stats = { solve: 0, scripts: 0 }; /** rainy: people hurry */ rush = 1;
  constructor(public T: Terrain) { }
  add(a: Agent) { a.born = this.now; this.all.push(a); this.grid.add(a); return a; }
  regrid() { this.grid.clear(); for (const a of this.all) if (!a.dead) this.grid.add(a); }
  step(dt: number) {
    this.now += dt; this.frame++; if ((this.gt -= dt) <= 0) { this.gt = .1; this.regrid(); } const L = this.all; this.stats.solve = 0;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.dead) continue; this.script(a); if (a.slide) { a.slide(this.now); continue; } if (a.lod === 2) { this.glide(a, dt); continue; } /* out of the picture and not close: one longer step instead of three */ let h = dt; if (!a.inView && a.dist > 25 && !a.keep && a.v > .02 && !a.settling) { a.lag += dt; if (a.lag < .1 && (this.frame + a.id) % 3) continue; h = a.lag; a.lag = 0; } else if (a.lag) { h += a.lag; a.lag = 0; } if ((a.think -= h) <= 0) { const T = a.lod === 0 ? a.dist < 25 ? .066 : .1 : .22; a.think = a.think < -T ? T * .5 : a.think + T; this.steer(a, T); } this.move(a, h); }
    let k = 0; for (let i = 0; i < L.length; i++) if (!L[i].dead) L[k++] = L[i]; L.length = k;
  }
  private run(a: Agent, over: boolean) { const c = over ? a.overCond : a.cond; if (c) { if (!c()) return; if (over) a.overCond = null; else a.cond = null; } else if (this.now < (over ? a.overWake : a.wake)) return; const g = over ? a.over! : a.scr!; this.stats.scripts++; let r: IteratorResult<any>; const ex = a.exec; a.exec = g; try { r = g.next(); } catch (e) { a.exec = ex; console.error('[peds] script of', a.card.first, e); if ((over ? a.over : a.scr) === g) { if (over) a.over = null; else a.scr = null; } return; } a.exec = ex; if ((over ? a.over : a.scr) !== g) { /* replaced itself: clean up now, unless it was only laid aside */ if (!r.done && a.parked !== g) try { g.return(undefined); } catch (e) { console.warn('[peds] script', e); } return; } if (r.done) { if (over) a.over = null; else a.scr = null; return; } const v = r.value; if (typeof v === 'function') { if (over) a.overCond = v; else a.cond = v; } else if (over) a.overWake = this.now + (v || 0); else a.wake = this.now + (v || 0); }
  /** conditions are polled about ten times a second near, less often far away */
  private script(a: Agent) { if (a.scr && (a.cond === null || (this.frame + a.id) % (a.lod === 0 ? 5 : 13) === 0)) this.run(a, false); if (a.over && (a.overCond === null || (this.frame + a.id) % 6 === 0)) this.run(a, true); }

  // ---------------------------------------------------------------- far away: slide along the path, no thinking
  private glide(a: Agent, dt: number) { const p = a.path; if (!p || a.done || a.want <= 0) { a.vx = a.vz = 0; return; } a.ps += a.want * dt; const q = p.at(a.ps, P, a.pi); a.pi = q.i; const off = a.lane * Math.max(0, q.hw - .15), x = q.x - q.tz * off, z = q.z + q.tx * off; a.vx = q.tx * a.want; a.vz = q.tz * a.want; a.x += (x - a.x) * Math.min(1, dt * 2); a.z += (z - a.z) * Math.min(1, dt * 2); a.y = q.y; a.yaw = Math.atan2(q.tx, q.tz); if (a.ps >= p.len - .1) { a.done = true; a.want = 0; a.vx = a.vz = 0; } }

  // ---------------------------------------------------------------- one steering decision
  private steer(a: Agent, T: number) {
    if (!a.mobile) { a.wx = a.wz = 0; return; } let wx = 0, wz = 0, wallL = 99, wallR = 99, nx = 0, nz = 0; const p = a.path, gr = a.group, lead = gr && gr.lead !== a && !a.done === false ? gr.lead : gr && gr.lead !== a ? gr.lead : null; let target = a.want * a.haste * (a.haste > 1.5 ? 1 : this.rush) * a.slow; if (a.slow < .4) a.stuck = 0;
    if (lead && !lead.dead && a.follow !== false && lead.want > 0 && !lead.done) { // walk beside or behind the one who leads
      const lv = Math.hypot(lead.vx, lead.vz), tx = lv > .2 ? lead.vx / lv : Math.sin(lead.yaw), tz = lv > .2 ? lead.vz / lv : Math.cos(lead.yaw); const room = lead.path ? lead.path.at(lead.ps, Q, lead.pi).hw : 1; const k = a.gi, n = gr!.list.length, wide = room > .95 ? (room > 1.9 ? n : 2) : 1; const row = Math.floor(k / wide), col = k % wide, cols = Math.min(wide, n - row * wide); const L0 = wide > 1 ? -((cols - 1) / 2 - (wide - 1) / 2) : 0; void L0; const side = (gr!.id & 1 ? 1 : -1) * col * .64, back = row * .85 + (col ? .05 : 0); const gx = lead.x - tx * back - tz * side + lead.vx * .35, gz = lead.z - tz * back + tx * side + lead.vz * .35; const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz); const v = Math.min(2.6, lv + (d > .25 ? (d - .15) * .9 : 0)); wx = lead.vx * .75 + dx * .8; wz = lead.vz * .75 + dz * .8; const l = Math.hypot(wx, wz); if (l > v) { wx *= v / l; wz *= v / l; } if (d > 25) a.lost = true; if (l > .15) a.face = null; a.done = false; target = Math.max(.3, lv);
    } else if (p && !a.done && target > 0) {
      const s = p.project(a.x, a.z, a.pi, 7, LAT); a.lat = LAT[0]; let sp = s; if (s < a.ps - 2) sp = a.ps - 1; if (s > a.ps + .01) a.stuck = 0; else a.stuck += T; a.ps = Math.max(a.ps - .5, sp); const rem = p.len - s, v = a.speed; p.at(s, Q, a.pi); a.pi = Q.i; nx = -Q.tz; nz = Q.tx;
      const ex = p.x[p.n - 1] - a.x, ez = p.z[p.n - 1] - a.z, ed = Math.hypot(ex, ez); if (ed < a.stop || rem < .06 && ed < a.stop + .5) { a.done = true; a.want = 0; a.wx = a.wz = 0; if (a.endYaw !== null) a.face = a.endYaw; return; }
      // kerb: may I cross?
      let hold = -1;
      const c = a.cross ?? (a.cross = p.nextCross(s));
      if (c && c.s0 - s < 2.4) {
        // A crowd can push a waiting walker beyond the kerb between checks.
        // Once on the roadway, finish crossing and clear the wait state.
        if (c.done || s >= c.s0 + .7 || this.mayCross(a, c, T, p)) {
          c.done = true;
          a.clearCrossing();
        } else {
          hold = Math.max(0, c.s0 - .3 - s);
          a.atKerb = true;
        }
      }
      const look = Math.min(rem, Math.max(.8, Math.min(2.6, .65 + .75 * v))); p.at(hold >= 0 ? Math.min(s + look, s + hold) : s + look, P, a.pi); const nearEnd = rem < 3 ? rem / 3 : 1; const m = Math.max(0, P.hw - a.r * .55); let off = a.lane * m * nearEnd;
      if (hold >= 0) off = Math.max(-m, Math.min(m, a.lat * .9 + a.lane * m * .1));
      else if ((P.tx * Q.tz - P.tz * Q.tx) * off < 0) {
        // On the inside of a bend, the next lane can point back along the
        // incoming pavement. Aim nearer the centre until we round the corner.
        off *= Math.max(0, Math.min(1, P.tx * Q.tx + P.tz * Q.tz));
      }
      const gx = P.x - P.tz * off, gz = P.z + P.tx * off; let dx = gx - a.x, dz = gz - a.z; let d = Math.hypot(dx, dz) || 1e-6; let v1 = target; if (rem < 1.4) v1 = Math.min(v1, Math.max(.28, Math.sqrt(1.7 * Math.max(0, ed - a.stop * .5)))); if (hold >= 0) { v1 = hold < .12 ? 0 : Math.min(v1, Math.max(.2, Math.sqrt(2 * hold))); if (v1 === 0) { a.face = Math.atan2(Q.tx, Q.tz); } }
      if (gr && gr.list.length > 1 && gr.lead === a) { let far = 0; for (const b of gr.list) if (b !== a) far = Math.max(far, (b.x - a.x) ** 2 + (b.z - a.z) ** 2); if (far > 9) v1 *= far > 40 ? .25 : .7; } wx = dx / d * v1; wz = dz / d * v1; if (v1 > .1) a.face = null; const slack = .12; wallR = (Q.hw + slack - a.lat) / .9; wallL = (Q.hw + slack + a.lat) / .9; if (Math.abs(a.lat) > Q.hw + .6) wallL = wallR = 99; if (Q.hw > 5) wallL = wallR = 99;
      // way out of a jam: try the other side, after a while squeeze through
      if (a.stuck > 1.6 && hold < 0) { a.lane = -a.lane + a.rng.range(-.5, .5); a.lane = Math.max(-.95, Math.min(.95, a.lane)); a.stuck = .2; a.jam = (a.jam ?? 0) + 1; }
    } else if (a.rooted) { a.wx = a.wz = 0; return; }
    // ---- neighbours
    const moving = wx * wx + wz * wz > 1e-4; let n = 0; const R = moving ? 3.4 + a.speed : 1.1; const G = this.grid; G.near(a.x, a.z, R, b => { if (b === a || b.dead || Math.abs(b.y - a.y) > 1.8) return; const dx = b.x - a.x, dz = b.z - a.z; let d = dx * dx + dz * dz; if (d > R * R) return; /* people behind me matter less */ if (moving && dx * wx + dz * wz < 0) d *= 2.6; if (n < NB) { let i = n++; while (i > 0 && nd[i - 1] > d) { nd[i] = nd[i - 1]; nbr[i] = nbr[i - 1]; i--; } nd[i] = d; nbr[i] = b; } else if (d < nd[NB - 1]) { let i = NB - 1; while (i > 0 && nd[i - 1] > d) { nd[i] = nd[i - 1]; nbr[i] = nbr[i - 1]; i--; } nd[i] = d; nbr[i] = b; } });
    if (!moving) { // standing: only make room when somebody presses in
      let px = 0, pz = 0; for (let i = 0; i < n; i++) { const b = nbr[i] as Agent; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || .01, m = a.r + b.r + .06; if (d < m && (b.mobile || b.lod === 0)) { px += dx / d * (m - d); pz += dz / d * (m - d); } } for (const q of this.movers) { if (q.y !== undefined && Math.abs(q.y - a.y) > 1.7) continue; const dx = a.x - q.x, dz = a.z - q.z, d = Math.hypot(dx, dz) || .01, m = a.r + q.r + .1; if (d < m) { px += dx / d * (m - d) * 2; pz += dz / d * (m - d) * 2; } } const l = Math.hypot(px, pz); if (l > .02) { const v = Math.min(.8, l * 3); a.wx = px / l * v; a.wz = pz / l * v; } else a.wx = a.wz = 0; return; }
    S.begin(); if (wallR < 9) S.wall(nx, nz, Math.max(-.6, wallR)); if (wallL < 9) S.wall(-nx, -nz, Math.max(-.6, wallL)); const v0 = Math.hypot(wx, wz); let oncoming = 0;
    if (!a.inside) this.T.solid(a.x, a.z, 2.6 + a.speed, (x, z, r) => { const dx = x - a.x, dz = z - a.z; if (dx * wx + dz * wz < -.2) return; S.disc(dx, dz, a.vx, a.vz, a.vx, a.vz, Math.min(r + a.r * .85, Math.hypot(dx, dz) - .01), 1, 1.6); });
    for (const q of this.movers) { const dx = q.x - a.x, dz = q.z - a.z; if (dx * dx + dz * dz > 64 || q.id === a.id || q.y !== undefined && Math.abs(q.y - a.y) > 1.7) continue; S.disc(dx, dz, a.vx - q.vx, a.vz - q.vz, a.vx, a.vz, a.r + q.r, q.share, 2.2); }
    if (!a.inside) this.T.cars?.(a.x, a.z, 7, q => { const dx = q.x - a.x, dz = q.z - a.z, v2 = q.vx * q.vx + q.vz * q.vz; if (v2 < .04 && dx * wx + dz * wz < -.2) return; S.disc(dx, dz, a.vx - q.vx, a.vz - q.vz, a.vx, a.vz, Math.min(a.r + q.r, Math.hypot(dx, dz) - .01), 1, v2 > 4 ? 2.6 : 1.5); });
    for (let i = 0; i < n; i++) { const b = nbr[i] as Agent, dx = b.x - a.x, dz = b.z - a.z, mate = gr !== null && b.group === gr; const still = !b.mobile || b.rooted || b.speed < .05 && b.done; if (mate && still) continue; const hd = b.vx * wx + b.vz * wz; if (hd < 0 && !still) oncoming++; const squeeze = a.jam > 1 ? .7 : 1; S.disc(dx, dz, a.vx - b.vx, a.vz - b.vz, a.vx, a.vz, (a.r + b.r + (mate ? -.06 : .07)) * squeeze, still ? 1 : b.atKerb && !a.atKerb ? .9 : a.haste > 1.6 && b.haste < 1.4 ? .65 : .5, mate ? .8 : 2.4); }
    if (oncoming) { const k = .075; const x = wx - wz * k; wz = wz + wx * k; wx = x; } // everybody a little to the right
    const o = S.solve(wx, wz, Math.max(v0 * 1.22, .5)); this.stats.solve++; a.wx = o.x; a.wz = o.z; a.blocked += (o.block - a.blocked) * .2; if (a.jam && a.blocked < .15) a.jam = Math.max(0, a.jam - T * .5);
  }

  /** decision at the kerb. Lima: signals are obeyed by most, gaps are used by everybody */
  private mayCross(a: Agent, c: { s0: number; s1: number; e: number; type: number }, T: number, p: { at(s: number, o: any, i?: number): any }): boolean {
    a.crossT += T; if ((a.crossN += T) < .3 && a.crossT > .1) return false; a.crossN = 0; const len = c.s1 - c.s0, v = Math.max(.7, a.want * 1.08), need = len / v; const A1 = p.at(c.s0, P, a.pi), ax = A1.x, az = A1.z, B1 = p.at(c.s1, crossingPoint, a.pi), bx = B1.x, bz = B1.z; const st = this.T.crossing(c.e), hz = this.T.hazard(ax, az, bx, bz, 1.2); const bold = (1 - a.card.temper.calm) * .5 + a.card.temper.brave * .5; if (a.haste > 1.7) return true;
    if (st.walk === 'walk') return hz > 1.2 || a.crossT > 6; if (st.walk === 'flash') return st.left > need * (.95 - bold * .3) && hz > 1.5; if (st.walk === 'stop') { if (a.group && a.group.kind === 'family') return false; const patience = 26 - bold * 24; return bold > .3 && a.crossT > patience && hz > need + 1.5; }
    // no signal: zebra or plain corner
    this.T.wants?.(a, ax, az, bx, bz); const cautious = need + 1.2 - bold * 1.1 - Math.min(2.2, a.crossT * .1); return hz > cautious || a.crossT > 45 && hz > 1.2;
  }

  // ---------------------------------------------------------------- every frame
  private move(a: Agent, dt: number) {
    if (a.ride) { a.y = a.ride.y; a.vx = a.vz = 0; this.turn(a, dt); return; }
    if (!a.mobile) {
      a.vx = a.vz = 0;
      if (!a.inside && !a.taken && !a.limp && a.seatH === 0 && (this.frame + a.id) % 40 === 0) {
        const g = this.T.y(a.x, a.z, a.y, a.y, false);
        if (Number.isFinite(g) && Math.abs(g - a.y) > .01) {
          const dy = g - a.y;
          a.y = g;
          for (const q of a.gear) if (q.fix && q.bone === 'ground') q.fix[1] += dy;
        }
      }
      this.turn(a, dt);
      return;
    } const actor = a.actor as any;
    // The crowd owns civilian positions, so preserve an incoming shove independently
    // of steering. Combat agents have their own motor once they take over the body.
    const sh: number[] | undefined = actor?.shoved;
    if (!a.taken && !a.limp && actor && !actor.ragdoll) {
      if (sh && (sh[0] || sh[2])) {
        const k = Math.exp(-6.5 * dt);
        a.x += sh[0] * (1 - k) / 6.5; a.z += sh[2] * (1 - k) / 6.5;
        sh[0] *= k; sh[2] *= k;
        if (Math.hypot(sh[0], sh[2]) < .02) sh[0] = sh[2] = 0;
      }
      if (actor.wounds?.stagger > .15) { a.vx = a.vz = 0; this.turn(a, dt); return; }
    }
    const run = a.haste > 1.6 || a.want > 2.1, acc = (run ? 6 : a.want > 0 ? 2.6 : 3.4) * dt; let dx = a.wx - a.vx, dz = a.wz - a.vz; const d = Math.hypot(dx, dz); if (d > acc) { dx *= acc / d; dz *= acc / d; } a.vx += dx; a.vz += dz; const v = Math.hypot(a.vx, a.vz); if (v < .02 && a.wx === 0 && a.wz === 0) { a.vx = a.vz = 0; } else { a.x += a.vx * dt; a.z += a.vz * dt; }
    // Stationary people normally sample once per 40 frames. Once a height
    // change is detected, finish the step at normal speed even after braking.
    if (v > .02 || a.settling || (this.frame + a.id) % 40 === 0) {
      const p = a.path; let hint = a.y, deck = false;
      if (p && !a.done) {
        const s = p.at(a.ps, Q, a.pi);
        hint = s.y;
        const t = p.ty[s.i];
        deck = t === PT.footbridge || t === PT.stairs;
      }
      const g = a.inside ? hint : this.T.y(a.x, a.z, a.y, hint, deck);
      if (Number.isFinite(g)) {
        const e = g - a.y, m = (.35 + v * 1.25) * dt;
        a.settling = Math.abs(e) > m && Math.abs(e) <= 1.5;
        a.y = a.settling ? a.y + Math.sign(e) * m : g;
      } else a.settling = false;
    }
    this.turn(a, dt);
  }
  private turn(a: Agent, dt: number) { const v = Math.hypot(a.vx, a.vz); let t: number | null = null; if (v > .3 && a.mobile && !(a.face !== null && v < .55)) t = Math.atan2(a.vx, a.vz); else if (a.face !== null) t = a.face; if (t === null) return; const e = wrap(t - a.yaw), m = (v > .3 ? 3.6 + v : 2.9) * dt; a.yaw = wrap(a.yaw + (Math.abs(e) < m ? e : Math.sign(e) * m)); }
  remove(a: Agent) { a.dead = true; a.group?.remove(a); for (const g of [a.scr, a.over, a.parked]) if (g && g !== a.exec) try { g.return(undefined); } catch { /* already gone */ } a.scr = a.over = null; a.parked = null; }
  near(x: number, z: number, r: number, out: Agent[]): number { out.length = 0; this.grid.near(x, z, r, b => { if (!b.dead && (b.x - x) ** 2 + (b.z - z) ** 2 <= r * r) out.push(b); }); return out.length; }
}
export type { Group };
