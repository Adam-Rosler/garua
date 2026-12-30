// From dots on lanes to vehicles in the picture: which agents are real vehicles (physics, doors, drivers), which are drawn as light far ones, where exactly they stand on the road,
// what their lamps show, and everything foreign that stands in their way (the player's car, wrecks, cars driven by others).
import type { Ctx, Vehicle } from '../../core/types'; import { LAYER } from '../../core/types'; import { quat, clamp } from '../../core/math'; import { LF, RC } from '../nav/graph'; import { Agent, Mode, type Body } from './agent'; import type { Eye } from './population'; import type { Traffic } from './index';
export interface TierSpec { /** vehicles at the same time */ max: number; /** full simulation up to here */ near: number; /** drawn as vehicles up to here */ far: number; /** real vehicles only within */ real: number }
export const TIERS: Record<string, TierSpec> = { rescue: { max: 220, near: 80, far: 420, real: 70 }, low: { max: 500, near: 120, far: 650, real: 95 }, medium: { max: 900, near: 145, far: 1000, real: 125 }, high: { max: 1600, near: 165, far: 1500, real: 150 }, ultra: { max: 2300, near: 190, far: 2300, real: 180 } };
/** bits of ctx.vehicles.far.set */
const FB = { dipped: 1, brake: 2, left: 4, right: 8, hidden: 16, hazard: 32, blue: 64 };
const P = [0, 0, 0], Q = [0, 0, 0, 1], VEL = [0, 0, 0], DOWN = [0, -1, 0], O = [0, 0, 0], D3 = [0, 0, 0];
/** a vehicle that no agent moves on its lane */
interface Alien { v: any; b: Body | null; x: number; z: number; t: number }

const NA = 11, NI = 4;
export class Bridge {
  readonly eye: Eye = { x: 0, y: 0, z: 0, fx: 0, fz: 1, cos: .5 }; tier: TierSpec = TIERS.high; /** agents with a real vehicle */ real: Agent[] = []; /** drawn as light instances right now */ drawn = 0; /** the camera has just jumped */ get busy() { return this.rush > 0; } /** it turns quickly */ get swings() { return this.swing > 0; } frameN = 0; private ph = 0; private swing = 0; /** everybody with a light instance, and what the picture needs of them in a row: x y z, heading, slope, speed, yaw, turn per metre, time of the last move, pitch · handle, state (1 shown, 0 to be hidden, −1 hidden, 2 to be removed), lamps, something new */ private lit: Agent[] = []; private LA = new Float64Array(NA * 512); private LI = new Int32Array(NI * 512); private pickT = 0; private cand: Agent[] = []; private lx = 1e9; private lz = 1e9; private lfx = 0; private lfz = 0; private rush = 0;
  private lateV: { v: any; n: number }[] = []; private lateF: { h: number; n: number }[] = []; private aliens = new Map<any, Alien>(); private scanT = 0; stat = { promoted: 0, demoted: 0, ms: 0 }; readonly byVeh = new Map<any, Agent>();
  private ctx: Ctx; constructor(readonly T: Traffic) { this.ctx = T.ctx; this.eye.hidden = (x, y, z) => this.blocked(x, y, z); }
  private get V(): any { return this.ctx.vehicles; } private get carMax() { return Math.round(this.ctx.settings.q.carMax); }
  setTier(name: string) { this.tier = TIERS[name] ?? TIERS.high; }

  // ================================================================= who is what
  /** where the picture is taken from; the player's view decides what may appear or vanish */
  look() {
    const w = this.ctx.view, e = this.eye, h = Math.hypot(w.fwd[0], w.fwd[2]) || 1e-3; e.x = w.pos[0]; e.y = w.pos[1]; e.z = w.pos[2]; e.fx = w.fwd[0] / h; e.fz = w.fwd[2] / h; const asp = (this.ctx.canvas?.width || 16) / (this.ctx.canvas?.height || 9), half = Math.atan(Math.tan((w.fov || 1) / 2) * asp); e.cos = h < .35 ? -1 : Math.cos(Math.min(3.1, half + .16)); // looking steeply down: everything around counts
    const jump = Math.hypot(e.x - this.lx, e.z - this.lz) > 45 || e.fx * this.lfx + e.fz * this.lfz < .9; if (e.fx * this.lfx + e.fz * this.lfz < .99996) /* more than half a degree in one frame: the camera swings, distant vehicles come into view quickly */ this.swing = 24; this.lx = e.x; this.lz = e.z; this.lfx = e.fx; this.lfz = e.fz; return jump; }
  /** something solid between the eye and a point (houses, walls); only asked for places where a vehicle may appear or vanish */
  blocked(x: number, y: number, z: number): boolean { const ph = this.ctx.physics; if (!ph) return false; const e = this.eye; D3[0] = x - e.x; D3[1] = y - e.y; D3[2] = z - e.z; const d = Math.hypot(D3[0], D3[1], D3[2]); if (d < 1) return false; D3[0] /= d; D3[1] /= d; D3[2] /= d; O[0] = e.x; O[1] = e.y; O[2] = e.z; const h = ph.raycast(O, D3, Math.min(d - .5, 260), LAYER.world); return !!h && h.dist < d - 2; }
  private judge(a: Agent) { const e = this.eye, dx = a.x - e.x, dz = a.z - e.z, d = Math.sqrt(dx * dx + dz * dz); a.dist = d; a.inView = d < 30 || dx * e.fx + dz * e.fz > d * e.cos; const k = a.veh || a.keep || d < this.tier.near || a.closeT > this.T.sim.time ? 0 : a.inView && d < this.tier.far ? 1 : 2; if (a.lod !== k) { const was = a.lod; this.T.sim.detail(a, k as 0 | 1 | 2); if (k < 2 && was === 2) a.moved = this.T.sim.time; } const c = this.T.sim.g.cls[a.lane]; if (c > a.cmax) a.cmax = c; if (a.lit >= 0) { const R = this.tier.far, o = a.lit * NI + 1, w = a.inView && d < R ? 1 : d > R + 350 ? 2 : 0; if (w || this.LI[o] !== -1) this.LI[o] = w; if (w === 1) a.hidden = false; } }
  /** backwards: whoever changes his list is replaced by the last one */ private judgeAll(L: Agent[]) { for (let i = L.length - 1; i >= 0; i--) if (L[i]) this.judge(L[i]); }
  frame(dt: number) {
    const t0 = performance.now(), S = this.T.sim, A = S.agents, V = this.V; this.frameN++; const jump = this.look(); if (jump) this.rush = 20; else if (this.rush > 0) this.rush--;
    if (jump) for (let i = A.length - 1; i >= 0; i--) this.judge(A[i]); else { const f = ++this.ph, N = S.near; for (let i = N.length - 1 - f % 3; i >= 0; i -= 3) this.judge(N[i]); const m = this.swing > 0 ? 6 : 2; for (let k = 0; k < m; k++) { this.judgeAll(S.mid[(f * m + k) & 15]); this.judgeAll(S.low[(f * m + k) % 24]); } if (this.swing > 0) this.swing--; }
    for (let i = this.lateV.length - 1; i >= 0; i--) if (this.lateV[i].n <= this.frameN) { const v = this.lateV[i].v; this.lateV.splice(i, 1); if (!v.removed) V?.despawn(v); } for (let i = this.lateF.length - 1; i >= 0; i--) if (this.lateF[i].n <= this.frameN) { V?.far.remove(this.lateF[i].h); this.lateF.splice(i, 1); }
    if (V?.far) { if (--this.pickT <= 0 || jump) { this.pickT = 6; this.pick(); } this.exchange(); this.paint(); this.T.streams.frame(); } this.stat.ms += (performance.now() - t0 - this.stat.ms) * .05; void dt;
  }
  /** the nearest ones become real, weighted by the direction of view and of travel */
  private pick() {
    const e = this.eye, C = this.cand; C.length = 0; const pv = (this.ctx.player as any)?.vehicle, vx = pv?.vel?.[0] ?? 0, vz = pv?.vel?.[2] ?? 0, R = this.tier.real; for (const a of this.T.sim.near) { if (a.mode === Mode.dead) { a.real = false; continue; } const d = Math.hypot(a.x - e.x - vx * 1.2, a.z - e.z - vz * 1.2, (a.y - e.y) * 1.5); a.score = d * (a.inView ? 1 : 1.45) * (a.veh ? .88 : 1) - (a.keep || a.mode === Mode.sim || a.man ? 1e4 : 0); a.real = false; if (a.score < R * (a.veh ? 1.12 : 1)) C.push(a); } C.sort(byScore); const n = Math.min(C.length, this.carMax); for (let i = 0; i < n; i++) C[i].real = true; for (let i = n; i < C.length; i++) if (C[i].score < 0) C[i].real = true; }
  private exchange() { const C = this.cand; let up = this.rush ? 10 : 2, down = 4; for (const a of C) if (a.real && !a.veh && up > 0) { if (this.embody(a)) up--; } for (let i = this.real.length - 1; i >= 0 && down > 0; i--) { const a = this.real[i]; if (!a.real && !a.keep && a.mode === Mode.drive && !a.man) { if (a.dist < 26 && a.inView) continue; this.disembody(a); down--; } } }

  // ================================================================= real vehicles
  /** makes an agent a real vehicle; it looks exactly as before */
  embody(a: Agent): Vehicle | null {
    const V = this.V; if (!V || a.veh || a.mode === Mode.dead) return a.veh; const m = V.models?.get?.(a.kind.id); if (m && m.state === 'none') V.models.load(a.kind.id, a.dist < 60 ? 7 : 4); if (m && m.state !== 'ready' && m.state !== 'failed' && a.dist > 25 && a.far >= 0) return null; this.heights(a, 0); this.attitude(a); let v: any; try { v = V.spawn(a.kind.id, P, a.yaw, { mode: 'rail', seed: a.vseed, paint: a.paint ?? undefined, plate: a.plate || undefined, variant: a.variant, speed: a.reverse ? -a.v : a.v, quat: Q }); } catch (err) { console.warn('[traffic] vehicle', a.kind.id, err); return null; }
    this.adopt(a, v); v.engineOn = true; v.extra.volatile = true; if (v.spec.bike) v.tilt = 0; /* a new two-wheeler begins lying on its side otherwise */ a.plate = v.plate ?? a.plate; a.paint = v.paint ?? a.paint; if (a.far >= 0) { this.lateF.push({ h: a.far, n: this.frameN + 1 }); this.unlight(a); a.far = -1; } this.stat.promoted++; this.show(a); this.T.people?.board(a); return v; }
  /** an existing vehicle now belongs to agent a */
  adopt(a: Agent, v: any) { a.veh = v; v.agent = a; this.byVeh.set(v, a); if (!this.real.includes(a)) this.real.push(a); a.px = a.x; a.pz = a.z; const f = this.aliens.get(v); if (f) { if (f.b) this.T.sim.removeBody(f.b); this.aliens.delete(v); } if (a.lod !== 0) this.T.sim.detail(a, 0); }
  /** the agent lets go of the vehicle; it stays where it is and belongs to nobody (or to the player) */
  release(a: Agent) { const v = a.veh; if (!v) return; a.veh = null; if (v.agent === a) v.agent = null; this.byVeh.delete(v); const i = this.real.indexOf(a); if (i >= 0) this.real.splice(i, 1); }
  /** back to a light instance */
  disembody(a: Agent) { const v = a.veh; if (!v) return; this.T.people?.leave(a); this.release(a); this.lateV.push({ v, n: this.frameN + 1 }); this.stat.demoted++; if (a.inView && a.dist < this.tier.far && a.mode !== Mode.dead) this.addFar(a); }
  /** an agent left the simulation */
  gone(a: Agent) { this.T.people?.forget(a); if (a.far >= 0) { this.unlight(a); this.V?.far.remove(a.far); a.far = -1; } if (a.veh) { const v = a.veh; this.release(a); if (!v.removed && a.own) this.V?.despawn(v); } }

  // ================================================================= light instances
  /** one light instance that is not in the list of the simulation (cyclists on their paths) */
  stand(a: Agent) { if (!this.V?.far || a.veh) return; if (a.far < 0) this.instance(a); a.hidden = false; const al = (1 - (this.ctx.time.alpha || 0)) / 60, d = (a.reverse ? a.v : -a.v) * al, x = a.x + a.tx * d, z = a.z + a.tz * d, y = a.dist < 480 ? this.ground(a.x, a.y, a.z, a.lane) : a.y; a.hy = y - a.y; this.V.far.set(a.far, x, y, z, a.yaw, this.T.streams.mine(a, a.dist) ? 0 : this.lamps(a), 0); }
  /** where a light instance is drawn in this picture */
  at(a: Agent, o: number[]) { const al = (1 - (this.ctx.time.alpha || 0)) / 60, d = (a.reverse ? -a.v : a.v) * (a.lod && !a.path ? this.T.sim.time - a.moved - al : -al); o[0] = a.x + a.tx * d; o[1] = a.y + a.hy + a.g * d; o[2] = a.z + a.tz * d; }
  private instance(a: Agent) { a.far = this.V.far.add(a.kind.id, { seed: a.vseed, paint: a.paint ?? undefined, plate: a.plate || undefined, variant: a.variant }); a.hidden = false; }
  private addFar(a: Agent) { this.instance(a); if (a.lit < 0) { a.lit = this.lit.length; this.lit.push(a); if (a.lit >= this.LI.length / NI) { const A = new Float64Array(this.LA.length * 2), I = new Int32Array(this.LI.length * 2); A.set(this.LA); I.set(this.LI); this.LA = A; this.LI = I; } } a.gT = -1; this.LI[a.lit * NI + 1] = 1; this.note(a); }
  private unlight(a: Agent) { const i = a.lit, L = this.lit, e = L.length - 1; if (i < 0) return; if (i !== e) { L[i] = L[e]; L[i].lit = i; this.LA.copyWithin(i * NA, e * NA, e * NA + NA); this.LI.copyWithin(i * NI, e * NI, e * NI + NI); } L.pop(); a.lit = -1; }
  /** an agent with a light instance has moved or shows other lamps (called by the simulation after every move) */
  note(a: Agent) {
    const e = this.eye, i = a.lit, o = i * NA, k = i * NI, A = this.LA, I = this.LI, h = a.y - e.y; if (i < 0) return; if (a.gT !== a.lastMove) { /* where the drawn road is; between two moves the difference stays */ a.gT = a.lastMove; a.hy = a.lod === 2 || a.dist > 480 ? 0 : this.ground(a.x, a.y, a.z, a.lane) - a.y; }
    A[o] = a.x; A[o + 1] = a.y + a.hy; A[o + 2] = a.z; A[o + 3] = a.reverse ? -a.tx : a.tx; A[o + 4] = a.reverse ? -a.tz : a.tz; A[o + 5] = a.reverse ? -a.g : a.g; A[o + 6] = a.v; A[o + 7] = a.yaw; A[o + 8] = a.lod ? a.steer / a.wb : 0; A[o + 9] = a.lod ? a.moved : -1; A[o + 10] = Math.atan(a.g); I[k] = a.far; I[k + 2] = this.T.streams.mine(a, Math.sqrt(a.dist * a.dist + h * h)) ? 0 : this.lamps(a); I[k + 3] = 1; }
  /** whoever has come into view gets a light instance; returns how many more may get one in this frame */
  private want(L: Agent[], make: number): number { const R = this.tier.far; for (const a of L) if (a.far < 0 && !a.veh && a.inView && a.dist < R) { if (make-- <= 0) break; this.addFar(a); } return make; }
  /** Positions in the frame that is being drawn: between two ticks near by, carried on with the last speed further away. Reads only the rows, not the agents: four hundred of them lie all over the memory */
  private paint() {
    const F = this.V.far, S = this.T.sim, now = S.time; for (const a of S.near) if (a.lit >= 0) this.note(a); let make = this.rush ? 200 : 24, n = 0; make = this.want(S.near, make); for (let k = 0, m = this.rush || this.swing ? 16 : 4; k < m && make > 0; k++) make = this.want(S.mid[(this.frameN * 4 + k) & 15], make);
    const A = this.LA, I = this.LI, al = (1 - (this.ctx.time.alpha || 0)) / 60; for (let i = this.lit.length - 1; i >= 0; i--) { const k = i * NI, o = i * NA, st = I[k + 1]; if (st === 1) { n++; const v = A[o + 6]; if (v === 0) { if (!I[k + 3]) continue; I[k + 3] = 0; } const t0 = A[o + 9], d = v * (t0 < 0 ? -al : now - t0 - al); F.set(I[k], A[o] + A[o + 3] * d, A[o + 1] + A[o + 5] * d, A[o + 2] + A[o + 4] * d, A[o + 7] - A[o + 8] * d, I[k + 2], A[o + 10]); } else if (st === 0) { I[k + 1] = -1; I[k + 3] = 1; this.lit[i].hidden = true; F.set(I[k], A[o], A[o + 1], A[o + 2], A[o + 7], FB.hidden, 0); } else if (st === 2) { const a = this.lit[i]; this.unlight(a); F.remove(a.far); a.far = -1; } } this.drawn = n; }
  lamps(a: Agent): number { return (a.lights ? 1 : 0) | (a.braking ? 2 : 0) | (a.ind === -1 ? 4 : a.ind === 1 ? 8 : a.ind === 2 ? 32 : 0) | (a.siren ? 64 : 0); }

  // ================================================================= on the road
  /** height of the drawn road; bridges and tunnels are asked from the collision world */
  ground(x: number, y: number, z: number, l: number): number {
    const W = this.ctx.world;
    if (!W) return y;
    const g = this.T.sim.g;
    // At an abutment the connector can extend several metres onto the deck.
    // The ground beneath its leading axle can still pass the 1.3 m check.
    // Only consult the directly connected lanes, keeping crossings below
    // the bridge on their own grade.
    if (g.flags[l] & (LF.bridge | LF.tunnel) ||
        (g.kind[l] && (g.flags[g.pred[g.po[l]]] | g.flags[g.succ[g.so[l]]]) & LF.bridge) ||
        this.leaving(l, x, z)) {
      return this.deck(x, y, z);
    }
    const h = W.groundY(x, z);
    // The heights of a cycle path are good to a few centimetres. Ground below it may lie under a low deck he rides on.
    return h - y < 1.3 && y - h < (l < 0 ? .1 : 1.3) ? h : this.deck(x, y, z);
  }
  /** A lane belongs to the front bumper. Where the connector off a bridge is
   * short, that is already on the street while the rear axle still rolls over
   * the deck: ends of bridge lanes and how far the deck may go on from there. */
  private ends: Map<number, number[]> | null = null;
  private leaving(l: number, x: number, z: number): boolean {
    const E = (this.ends ??= this.deckEnds()).get(l);
    if (E) for (let i = 0; i < E.length; i += 3) {
      const dx = x - E[i], dz = z - E[i + 1];
      if (dx * dx + dz * dz < E[i + 2]) return true;
    }
    return false;
  }
  private deckEnds() {
    const g = this.T.sim.g, M = new Map<number, number[]>();
    for (let b = 0; b < g.n; b++) {
      if (g.kind[b] || !(g.flags[b] & LF.bridge)) continue;
      const e = 3 * (g.off[b + 1] - 1), x = g.pt[e], z = g.pt[e + 2];
      for (let i = g.so[b]; i < g.so[b + 1]; i++) {
        const c = g.succ[i], r = (g.len[c] + 3) ** 2;
        // As far as the longest bus reaches back from its front bumper.
        const mark = (l: number, left: number) => {
          if (g.flags[l] & LF.bridge) return;
          let E = M.get(l);
          if (!E) M.set(l, E = []);
          E.push(x, z, r);
          if (g.len[l] < left) for (let k = g.so[l]; k < g.so[l + 1]; k++) mark(g.succ[k], left - g.len[l]);
        };
        if (g.len[c] < 20) for (let k = g.so[c]; k < g.so[c + 1]; k++) mark(g.succ[k], 20 - g.len[c]);
      }
    }
    return M;
  }
  private deck(x: number, y: number, z: number): number { const ph = this.ctx.physics; if (!ph) return y; O[0] = x; O[1] = y + 1.6; O[2] = z; const h = ph.raycast(O, DOWN, 3.4, LAYER.world); return h ? h.point[1] : y; }
  /** heights under both axles. ds = metres driven since the last call, 0 = take them as they are */
  heights(a: Agent, ds: number) {
    const w = a.kind.two ? 0 : .72, lx = a.tz * w, lz = -a.tx * w, l = a.lane, yf0 = a.y + a.g * a.wb * .5, yr0 = a.y - a.g * a.wb * .5; let yf: number, yr: number, ro = 0; if (w && a.dist < 75) { const f0 = this.ground(a.fx + lx, yf0, a.fz + lz, l), f1 = this.ground(a.fx - lx, yf0, a.fz - lz, l), r0 = this.ground(a.rx + lx, yr0, a.rz + lz, l), r1 = this.ground(a.rx - lx, yr0, a.rz - lz, l); yf = (f0 + f1) / 2; yr = (r0 + r1) / 2; ro = clamp((f0 - f1 + r0 - r1) / (4 * w), -.14, .14); } else { yf = this.ground(a.fx, yf0, a.fz, l); yr = this.ground(a.rx, yr0, a.rz, l); }
    // Some turns run within half a metre of a kerb. A motorbike there lifts its low frame over the edge, as a bicycle does.
    const edge = !a.path && !w && a.dist < 75 && l >= 0 && !!this.T.sim.g.kind[l] && this.edge(a, yf, yr);
    if (edge) { yf = this.climb(a, a.fx, yf, a.fz); yr = this.climb(a, a.rx, yr, a.rz); const m = this.board(a, yf, yr); yf += m; yr += m; }
    if (a.path && a.dist < 75) { yf = this.climb(a, a.fx, yf, a.fz); yr = this.climb(a, a.rx, yr, a.rz); if (a.kind.role === 'scooter') { const m = this.board(a, yf, yr); yf += m; yr += m; } }
    if (!(ds > 0)) { a.yf = yf; a.yr = yr; a.ro = ro; return; } const k = 1 - Math.exp(-ds / .55), g = (a.yf - a.yr) / a.wb; a.yf += g * ds; a.yr += g * ds; a.yf += (yf - a.yf) * k; a.yr += (yr - a.yr) * k; a.ro += (ro - a.ro) * k;
    if (a.path) { a.yf = Math.max(a.yf, yf); a.yr = Math.max(a.yr, yr); }
    else if (edge) { /* over a hand's breadth of road, not in one leap */ const up = Math.max(.012, ds * .4); a.yf += clamp(yf - a.yf, 0, up); a.yr += clamp(yr - a.yr, 0, up); } }
  /** a kerb within reach of the wheels of a motorbike, on either side */
  private edge(a: Agent, yf: number, yr: number): boolean {
    for (let e = -.3; e < .4; e += .6) {
      const f = this.ground(a.fx + a.tx * .4 - a.tz * e, yf, a.fz + a.tz * .4 + a.tx * e, a.lane) - yf;
      const r = this.ground(a.rx - a.tz * e, yr, a.rz + a.tx * e, a.lane) - yr;
      if (f > .08 && f < .3 || r > .08 && r < .3) return true;
    }
    return false;
  }
  /** A cyclist lifts the wheel on to a kerb or the lip of a ramp before he
   * reaches it. Height the wheel at x, z needs for the steps just ahead and,
   * under the wide axle of a cargo trike, beside it. Walls are not steps. */
  private climb(a: Agent, x: number, y: number, z: number): number {
    const half = a.kind.id === 'bicycle_cargo' ? .5 : .14;
    let top = y;
    for (let d = 0; d < .9; d += .1) {
      const px = x + a.tx * d, pz = z + a.tz * d, slope = Math.max(0, d - .5) * .4;
      for (let e = -half; e <= half; e += half) {
        const h = this.ground(px - a.tz * e, y, pz + a.tx * e, a.lane) - slope;
        if (h > top && h < y + .3) top = h;
      }
    }
    return top;
  }
  /** The board of a scooter hangs low between its small wheels: how much higher it has to be so
   * that it does not come down on the edge of a kerb. */
  private board(a: Agent, yf: number, yr: number): number {
    let up = 0;
    // from the mudguard, which comes off the kerb last, to the front wheel
    for (let k = -2; k <= 1; k++) for (let e = -.16; e < .2; e += .16) {
      const d = k * a.wb * .3, y = (yf + yr) / 2 + (yf - yr) * k * .3;
      const h = this.ground(a.x + a.tx * d - a.tz * e, y, a.z + a.tz * d + a.tx * e, a.lane) - y;
      if (h > up && h < .3) up = h;
    }
    return up;
  }
  /** pose from the axles into P, Q */
  private attitude(a: Agent) { P[0] = a.x; P[1] = (a.yf + a.yr) / 2; P[2] = a.z; quat.euler(Q, a.yaw, Math.atan2(a.yr - a.yf, a.wb), a.ro); }
  /** 60 Hz, after the simulation step */
  fixed(dt: number) {
    const T = this.T; for (let i = this.real.length - 1; i >= 0; i--) { const a = this.real[i]; if (!a) continue; const v = a.veh; if (!v || v.removed) { T.tasks.lost(a, 'lost'); this.release(a); if (a.path) T.cycle.remove(a); else if (a.mode !== Mode.dead) T.sim.remove(a, 'vehicle gone'); continue; } if (a.path && v.mode !== 'rail') { T.cycle.lost(a); continue; }
      if (v.mode === 'rail') { if (a.mode === Mode.sim) v.toSim('driver'); else { this.rail(a, v, dt); continue; } } if (a.mode === Mode.parked) { if (!v.asleep) { T.drivers.pose(a, v); T.sim.moveBody(a); } this.show(a); continue; } if (v.mode === 'sim') { if (a.mode !== Mode.sim) T.drivers.take(a, 'late'); if (a.halting) T.halted(a, v, dt); else T.drivers.tick(a, v, dt); if (a.veh === v) this.show(a); } else T.quit(a); }
    this.outside(dt);
  }
  private rail(a: Agent, v: any, dt: number) {
    // Jolt derives velocity from the entire kinematic step. Never feed it
    // a lane discontinuity as motion (2 m in one tick is 120 m/s).
    if (a.mode === Mode.drive && !a.path && !a.man) {
      const mx = a.x - v.pos[0], mz = a.z - v.pos[2];
      const limit = .1 + 1.65 * Math.max(a.v, Math.abs(v.speed)) * dt;
      if (mx * mx + mz * mz > limit * limit) {
        this.T.drivers.take(a, 'realign');
        this.T.sim.moveBody(a);
        return;
      }
    }
    const dx = a.x - a.px, dz = a.z - a.pz, s = dx * a.tx + dz * a.tz, sp = clamp(s / dt, -30, 70); a.px = a.x; a.pz = a.z; if (Math.abs(s) > 1e-5) this.heights(a, Math.abs(s)); this.attitude(a); VEL[0] = a.tx * sp; VEL[1] = (a.yf - a.yr) / a.wb * sp; VEL[2] = a.tz * sp; v.setRail(P, Q, VEL, clamp(Math.asin(a.steer) / (v.spec?.steerMax || .6), -1, 1)); this.show(a); }
  /** lamps, horn, siren */
  show(a: Agent) { const v = a.veh; if (v.mode === 'rail') v.braking = a.braking; v.indicators = a.ind; v.headlights = a.lights; if (a.task || !a.own) a.siren = !!v.siren; else if (a.siren !== v.siren) { v.siren = a.siren; v.lightbar = a.siren; } }

  // ================================================================= everything else on the road
  /** vehicles nobody of mine moves: the player's car, police, wrecks, cars pushed out of their parking slot */
  private outside(dt: number) {
    const V = this.V; if (!V?.all) return; const S = this.T.sim, e = this.eye; this.scanT -= dt; if (this.scanT <= 0) { this.scanT = .1; for (const v of V.all as Set<any>) { if (v.removed || this.aliens.has(v) || this.byVeh.has(v)) continue; const ty = v.type; if (ty === 'boat' || ty === 'heli' || ty === 'glider') continue; this.aliens.set(v, { v, b: null, x: 1e9, z: 1e9, t: 0 }); } for (const [v, f] of this.aliens) if (v.removed || this.byVeh.has(v) || (v.mode === 'parked' && Math.hypot(v.pos[0] - e.x, v.pos[2] - e.z) > 420)) { if (f.b) S.removeBody(f.b); this.aliens.delete(v); } }
    for (const f of this.aliens.values()) { const v = f.v, p = v.pos; if (v.removed) continue; if (v.mode === 'parked' || v.asleep) { if (Math.abs(p[0] - f.x) + Math.abs(p[2] - f.z) < .02) continue; f.x = p[0]; f.z = p[2]; if (!this.onRoad(v)) { if (f.b) { S.removeBody(f.b); f.b = null; } continue; } } else { f.x = p[0]; f.z = p[2]; } this.put(f.b ??= S.addBody({ a: null, ent: v, hard: true }), v); }
  }
  /** vehicles on the road that are not mine, for behaviours */
  *others(): Iterable<any> { for (const f of this.aliens.values()) if (f.b) yield f.v; }
  /** body of the traffic simulation = outline of a real vehicle */
  put(b: Body, v: any) { const q = v.quat, fx = 2 * (q[0] * q[2] + q[3] * q[1]), fz = 1 - 2 * (q[0] * q[0] + q[1] * q[1]), h = Math.hypot(fx, fz) || 1, p = v.pos, s = v.spec, B = s?.raw?.bounds, d = s?.dims ?? [1.8, 1.5, 4.5]; const zc = B ? (B.max[2] + B.min[2]) / 2 : 0; b.tx = fx / h; b.tz = fz / h; b.x = p[0] + b.tx * zc; b.z = p[2] + b.tz * zc; b.y = p[1]; b.hl = d[2] / 2; b.hw = d[0] / 2; if (h < .8) { b.hl = Math.max(b.hw, b.hl * h); } b.vx = v.vel?.[0] ?? 0; b.vz = v.vel?.[2] ?? 0; this.T.sim.put(b); }
  /** does a standing vehicle reach into a lane? */
  private onRoad(v: any): boolean { const g = this.T.sim.g, d = v.spec?.dims ?? [1.8, 1.5, 4.5], n = g.nearest(v.pos[0], v.pos[2], { r: 9, y: v.pos[1], ok: l => g.cls[l] >= RC.living && !(g.flags[l] & (LF.aisle | LF.private)) }); if (!n) return false; const q = v.quat, fx = 2 * (q[0] * q[2] + q[3] * q[1]), fz = 1 - 2 * (q[0] * q[0] + q[1] * q[1]), c = Math.abs(fx * n.tx + fz * n.tz), w = d[2] / 2 * Math.sqrt(Math.max(0, 1 - c * c)) + d[0] / 2 * c; return Math.abs(n.lat) - w < g.w[n.l] / 2 - .35; }
  /** cars, wrecks and people that are in nobody's list any more */
  clear() { for (const f of this.aliens.values()) if (f.b) this.T.sim.removeBody(f.b); this.aliens.clear(); }
}
const byScore = (a: Agent, b: Agent) => a.score - b.score;
