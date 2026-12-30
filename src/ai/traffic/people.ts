// Who sits in the vehicles of ctx.traffic: drivers and passengers near the camera, riders of two-wheelers as far as one can see them. The crew of a vehicle follows from its seed,
// so the same car carries the same people on every visit; bodies are lent out by distance.
import type { Actor, Ctx } from '../../core/types'; import { quat } from '../../core/math'; import { hash01, hash32 } from '../../core/rng'; import { Agent, Mode } from './agent'; import type { Traffic } from './index'; import { helmet } from './gear'; import { Aisle } from './aisle'; import { gateOf } from './bus';
export interface Rider { i: number; seed: number; role?: string; age?: 'young' | 'adult' | 'old'; sex?: 'm' | 'f'; /** 'full' | 'open' | 'bike' */ hat?: 'full' | 'open' | 'bike'; actor: Actor | null; /** gone for good (thrown off, dragged out, got out) */ off?: boolean; /** the person who got out of this seat last */ body?: any; w: number; a: Agent; /** stands instead of sitting: tout, passengers in the aisle */ spot?: Stand }
const CAP: Record<string, number> = { low: 14, medium: 24, high: 40, ultra: 62 }, FAR: Record<string, number> = { low: 120, medium: 190, high: 270, ultra: 320 };
const SEAT0 = { pos: [0, .84, -.2], yaw: 0, role: 'driver' };
/** seat of a two-wheeler that is only drawn as a light instance */
class Perch {
  removed = false; mode = 'rail'; type: string; speed = 0; vel = [0, 0, 0]; pos: number[]; private q = [0, 0, 0, 1];
  constructor(private a: Agent, readonly spec: any, private T: Traffic) { this.type = spec?.type ?? (/bicycle/.test(a.kind.id) ? 'bicycle' : 'moto'); this.pos = [a.x, a.y, a.z]; }
  seatPose(i: number, p: number[], q: number[]) { const a = this.a, s = this.spec?.seats?.[i] ?? SEAT0; quat.euler(this.q, a.yaw, -Math.atan(a.g), 0); const Q = this.q, x = s.pos[0], y = s.pos[1], z = s.pos[2], tx = 2 * (Q[1] * z - Q[2] * y), ty = 2 * (Q[2] * x - Q[0] * z), tz = 2 * (Q[0] * y - Q[1] * x); const o = this.pos; this.T.bridge.at(a, o); p[0] = o[0] + x + Q[3] * tx + Q[1] * tz - Q[2] * ty; p[1] = o[1] + y + Q[3] * ty + Q[2] * tx - Q[0] * tz; p[2] = o[2] + z + Q[3] * tz + Q[0] * ty - Q[1] * tx; q[0] = Q[0]; q[1] = Q[1]; q[2] = Q[2]; q[3] = Q[3]; this.speed = a.v; this.vel[0] = a.tx * a.v; this.vel[2] = a.tz * a.v; this.vel[1] = a.g * a.v; }
}
/** somebody who stands in, on or beside a vehicle. Place of the feet and direction in the frame of the vehicle (x left, z forward, yaw 0 = forwards); they may be moved every frame */
export class Stand {
  removed = false; mode = 'rail'; type = 'van'; speed = 0; vel: number[] = [0, 0, 0]; pos: number[] = [0, 0, 0]; readonly spec = { type: 'van', seats: [{ pos: [0, 1, 0], role: 'stand', yaw: 0 }] }; x: number; y: number; z: number; /** leans towards where he looks, rad */ lean = 0; /** outside, on the ground */ out = false; private q = [0, 0, 0, 1]; private o = [0, 0, 0];
  constructor(readonly a: Agent, p: ArrayLike<number>, public yaw = 0, /** seat whose door he uses */ readonly door = 1) { this.x = p[0]; this.y = p[1]; this.z = p[2]; }
  seatPose(_: number, p: number[], q: number[]) { const v: any = this.a.veh; if (!v) return; const R = v.rquat ?? v.quat, Q = this.q, o = this.o; if (v.toWorld) v.toWorld(o, this.x, this.y, this.z); else { o[0] = v.pos[0]; o[1] = v.pos[1] + this.y; o[2] = v.pos[2]; } quat.euler(Q, this.yaw, this.lean, 0); quat.mul(q as any, R, Q as any); const x = q[0], y = q[1], z = q[2], w = q[3]; /* the feet stay where they are, the hip leans */ p[0] = o[0] + .5 * 2 * (x * y - w * z); p[1] = o[1] + .5 * (1 - 2 * (x * x + z * z)); p[2] = o[2] + .5 * 2 * (y * z + w * x); this.speed = v.speed ?? 0; const u = v.vel; if (u) { this.vel[0] = u[0]; this.vel[1] = u[1]; this.vel[2] = u[2]; } this.pos[0] = o[0]; this.pos[1] = o[1]; this.pos[2] = o[2]; }
}
export class People {
  private t = 0; private list: Rider[] = []; /** agents that lend a body */ private on = new Set<Rider>(); private ctx: Ctx; private seen: Agent[] = [];
  constructor(readonly T: Traffic) { this.ctx = T.ctx; }
  private get A(): any { return this.ctx.actors; } get count() { return this.on.size; }
  /** the people of a vehicle, seat 0 first */
  crew(a: Agent): Rider[] {
    if (a.crew) return a.crew; const sp = a.veh?.spec ?? this.ctx.vehicles?.specs.get(a.kind.id), S: any[] = sp?.seats ?? [SEAT0], h = this.ctx.env.tod, r = (k: number) => hash01(a.seed, 300 + k), out: Rider[] = [], put = (i: number, o: Partial<Rider> = {}) => { if (i >= 0 && i < S.length && !out.some(x => x.i === i)) out.push({ i, seed: hash32(a.seed, 100 + i) >>> 0, actor: null, w: 0, a, ...o }); }; const role = a.kind.role, rush = (h > 6.7 && h < 9.3) || (h > 17 && h < 20.5), night = h > 22 || h < 5;
    const back = S.map((s, i) => i).filter(i => i > 0 && S[i].role !== 'driver' && S[i].role !== 'stand');
    if (a.line?.people) a.line.people(a, out, put); else switch (role) {
      case 'moto': put(0, { hat: r(1) < .72 ? 'full' : 'open', sex: r(2) < .84 ? 'm' : 'f', age: r(3) < .6 ? 'young' : 'adult' }); if (S.length > 1 && r(4) < .13) put(1, { hat: 'full', age: 'young' }); break;
      case 'courier': put(0, { role: 'delivery', hat: r(1) < .55 ? 'full' : 'open', sex: 'm' }); break;
      case 'bike': put(0, { role: h < 8.5 || h > 18 ? (r(1) < .4 ? 'runner' : undefined) : undefined, hat: r(2) < .62 ? 'bike' : undefined, age: r(3) < .5 ? 'young' : 'adult' }); break;
      case 'scooter': put(0, { hat: r(2) < .35 ? 'bike' : undefined, age: 'young' }); break;
      case 'taxi': put(0, { role: 'driver', sex: r(1) < .93 ? 'm' : 'f', age: 'adult' }); if (a.fare === 5 || a.fare < 0 && r(2) < (rush ? .68 : .5)) { const w = back.filter(i => S[i].pos[0] < 0 && S[i].pos[2] < -.3); put(w.length ? w[w.length - 1] : S.length - 1, { role: r(3) < .4 ? 'office' : undefined }); if (r(4) < .22) put(back.find(i => S[i].pos[0] > .1 && S[i].pos[2] < -.3) ?? 1); } break;
      case 'combi': case 'bus': case 'brt': { put(0, { role: 'driver', sex: 'm', age: 'adult' }); const full = (role === 'combi' ? .5 : .42) * (rush ? 1.7 : night ? .4 : 1) * (.7 + r(1) * .6); for (const i of back) if (hash01(a.seed, 400 + i) < full) put(i, { age: hash01(a.seed, 500 + i) < .12 ? 'old' : undefined }); break; }
      case 'truck': put(0, { role: 'worker', sex: 'm' }); if (r(1) < .5) put(1, { role: 'worker', sex: 'm' }); break;
      case 'delivery': put(0, { role: 'delivery', sex: 'm' }); if (r(1) < .25) put(1, { role: 'worker' }); break;
      case 'garbage': put(0, { role: 'cleaner', sex: 'm' }); put(1, { role: 'cleaner', sex: 'm' }); S.forEach((s, i) => { if (s.role === 'stand') put(i, { role: 'cleaner', sex: 'm' }); }); break;
      case 'ambulance': put(0, { role: 'paramedic' }); put(1, { role: 'paramedic' }); break;
      case 'police': put(0, { role: /van/.test(a.kind.id) ? 'serenazgo' : 'police' }); if (r(1) < .8) put(1, { role: /van/.test(a.kind.id) ? 'serenazgo' : 'police' }); break;
      default: { const we = this.T.weekend; put(0, { role: rush && r(1) < .45 ? 'office' : undefined, age: r(2) < .16 ? 'old' : undefined }); if (r(3) < (we ? .5 : .28)) put(1); if (S.length > 3 && r(4) < (we ? .3 : .12)) { const k = back.filter(i => S[i].pos[2] < -.3 && Math.abs(S[i].pos[0]) > .15); k.forEach((i, n) => { if (hash01(a.seed, 600 + n) < .65) put(i); }); } }
    }
    const T = a.veh?.seats as any[] | undefined; if (T) for (let i = out.length - 1; i >= 0; i--) { const h = T[out[i].i]; if (h && h.brain !== 'traffic') out.splice(i, 1); } return a.crew = out; }
  /** a vehicle became real: riders move over to it */
  board(a: Agent) { const v = a.veh; for (const r of this.crew(a)) { const h: any = r.actor; if (h && r.spot) h.seat = { v: r.spot, i: 0 }; else if (h) { h.seat = { v, i: r.i }; if (v.seats && r.i < v.seats.length) v.seats[r.i] = h; } } }
  /** the vehicle is only drawn from now on: two-wheelers keep their rider */
  leave(a: Agent) { if (!a.crew) return; for (const r of a.crew) { const h: any = r.actor; if (!h) continue; const v = a.veh; if (v?.seats && v.seats[r.i] === h) v.seats[r.i] = null; if (a.kind.two && a.mode !== Mode.dead) h.seat = { v: this.perch(a), i: r.i }; else this.drop(r); } }
  /** the agent is gone */
  forget(a: Agent) { if (a.crew) for (const r of a.crew) this.drop(r); a.crew = null; a.perch = null; }
  private perch(a: Agent) { return a.perch ??= new Perch(a, this.ctx.vehicles?.specs.get(a.kind.id), this.T); }
  /** is the picture of the vehicle there? People must not sit in the air while its model is still being loaded */
  private there(a: Agent): boolean { const m = (this.ctx.vehicles as any)?.models?.get?.(a.kind.id); return !m || m.state === 'ready' || m.state === 'failed'; }
  /** gives a body back */
  drop(r: Rider) { const h: any = r.actor; if (!h) return; r.actor = null; this.on.delete(r); const v = r.a.veh; if (v?.seats?.[r.i] === h) v.seats[r.i] = null; h.seat = null; if (h.brain === 'traffic') this.A?.remove(h); }
  /** somebody left his vehicle for good; the body now belongs to whoever called. Returns the body */
  out(r: Rider): Actor | null { const h: any = r.actor; r.off = true; if (!h) return null; r.actor = null; this.on.delete(r); const v = r.a.veh; if (v?.seats?.[r.i] === h) v.seats[r.i] = null; h.seat = null; return h; }
  /** a body for one seat, now */
  make(r: Rider): Actor | null {
    if (r.actor || r.off) return r.actor; const A = this.A, a = r.a; if (!A?.spawnHuman) return null; const seatV: any = r.spot ? (a.veh ? r.spot : null) : a.veh ?? (a.kind.two ? this.perch(a) : null); if (!seatV || !r.spot && a.veh?.seats?.[r.i] || !this.there(a)) return null; let h: any; try { h = A.spawnHuman({ pos: [a.x, a.y + a.hy + .3, a.z], yaw: a.yaw, seed: r.seed, role: r.role, age: r.age, sex: r.sex }); } catch (e) { return null; }
    h.brain = 'traffic'; h.seat = { v: seatV, i: r.spot ? 0 : r.i }; h.agent0 = a; if (!r.spot && a.veh?.seats && r.i < a.veh.seats.length) a.veh.seats[r.i] = h; r.actor = h; this.on.add(r); if (r.hat && A.attach) { const m = helmet(this.ctx, r.hat, hash32(r.seed, 9) >>> 3); if (m) h.hatRef = A.attach(h, m, 'hat'); } return h; }
  /** who is lent a body: nearest first, two-wheelers count double */
  update(dt: number) {
    for (let i = this.strays.length - 1; i >= 0; i--) { const q = this.strays[i], h = q.h; q.t += dt; if (h.removed) { this.strays.splice(i, 1); continue; } if (h.alive !== false && h.gait && q.t < 9) { h.gait.speed = 1.3; h.pos[0] += Math.sin(h.yaw) * 1.3 * dt; h.pos[2] += Math.cos(h.yaw) * 1.3 * dt; this.ctx.ents.moved(h); } else if (h.gait) h.gait.speed = 0; if (q.t > (h.alive === false ? 60 : 12)) { this.A?.remove(h); this.strays.splice(i, 1); } }
    if ((this.t -= dt) > 0 || !this.A?.spawnHuman) return; this.t = .15; const tier = this.ctx.settings.q.tier, L = this.list, far = FAR[tier] ?? 270; L.length = 0; const e = this.T.bridge.eye; for (const S of [this.T.sim.agents, this.T.cycle.list]) for (const a of S) {
      if (a.mode === Mode.dead || a.lod === 2 && !a.veh) continue; const d = Math.hypot(a.x - e.x, a.z - e.z, a.y - e.y); if (a.kind.two) { if (d > far || (!a.inView && d > 60)) continue; for (const r of this.crew(a)) if (!r.off) { r.w = d * .4 + r.i * 2 + (a.inView ? 0 : 20) - (r.actor ? 6 : 0); L.push(r); } continue; }
      if (!a.veh || d > 40) continue; for (const r of this.crew(a)) if (!r.off) { r.w = d * (r.i ? 1.5 : 1) + (r.i ? 6 + r.i * .6 : 0) + (a.inView ? 0 : 9) - (r.actor ? 5 : 0) - (a.man || a.keep ? 25 : 0); if (r.w < 40) L.push(r); } }
    L.sort(byW); const cap = Math.min(L.length, CAP[tier] ?? 40); for (let i = 0; i < cap; i++) L[i].w = -1; for (const r of this.on) { const h: any = r.actor; if (!h) { this.on.delete(r); continue; } if (h.removed || h.alive === false || h.brain !== 'traffic') { r.actor = null; r.off = true; this.on.delete(r); continue; } if (r.w !== -1 || r.a.mode === Mode.dead) { if (r.a.dist < 45 && r.a.inView && r.w < 60 && r.a.mode !== Mode.dead) continue; this.drop(r); } } let n = this.T.bridge.busy ? 6 : 2; for (let i = 0; i < cap && n > 0; i++) if (!L[i].actor && this.make(L[i])) n--; for (let i = 0; i < L.length; i++) if (L[i].w === -1) L[i].w = 0; }
  /** one rider gets out through his door and goes on as an ordinary person; `then` gets the body as soon as it stands in the street */
  alight(a: Agent, r: Rider, then?: (h: any, ok: boolean) => void, o?: { open?: boolean; speed?: number }): boolean { const v = a.veh, h: any = r.actor ?? (a.dist < 70 ? this.make(r) : null); r.off = true; if (!h || !v) { r.actor = null; then?.(null, false); return false; } r.actor = null; r.body = h; this.on.delete(r); h.brain = 'traffic.out'; if (r.spot) { const p = r.spot.out ? h.pos.slice() : v.doorPos(r.spot.door, [0, 0, 0]); h.seat = null; h.stop?.(undefined, .2); h.ikL = h.ikR = null; for (let i = 0; i < 3; i++) h.pos[i] = p[i]; if (h.quat) quat.yaw(h.quat, h.yaw); this.ctx.ents.moved(h); if (then) then(h, true); else this.free(h, true); return true; } this.T.doors.exit(v, r.i, h, (h, ok) => { if (then) then(h, ok); else this.free(h, ok); }, o); return true; }
  /** out in a hurry, whatever the vehicle: through his own door, or along the aisle of a bus and down as soon as it stands */
  hurry(a: Agent, r: Rider, wait: number, then: (h: any, ok: boolean) => void) { const v: any = a.veh, g = v && r.i && !r.spot?.out && Aisle.fits(v) ? gateOf(v, Math.max(1, r.i)) : null; if (!g) { this.alight(a, r, then, { open: true, speed: 1.35 }); return; } const h: any = r.actor ?? (a.dist < 70 && !r.off ? this.make(r) : null), P = r.spot; r.actor = null; this.lose(r); if (!h) { then(null, false); return; } this.T.aisle.exit(v, r.i, h, g.z, () => Math.abs(v.speed ?? 0) < 1.2 && (v.openDoor?.(g.door, true), true), wait, then, 1.6, P ? [P.x, P.y, P.z, P.yaw] : undefined); }
  /** the person belongs to the city from now on */
  free(h: any, ok = true) { if (!h || h.removed) return; const P: any = this.ctx.peds; if (P?.release && ok && h.alive !== false) { P.release(h); return; } if (h.alive === false) { h.brain = 'dead'; if (P) return; } this.strays.push({ h, t: 0 }); } private strays: { h: any; t: number }[] = [];
  /** the body of this rider is looked after by somebody else now */
  lose(r: Rider) { r.off = true; this.on.delete(r); }
  /** somebody sits in his seat again */
  back(r: Rider) { if (r.actor) this.on.add(r); }
  /** people leave a parked vehicle one after the other; true when it is empty */
  step(a: Agent, q: { t: number; n: number }): boolean { const r = this.crew(a).find(r => !r.off); if (!r) return !this.T.doors.at(a.veh); q.n++; q.t = a.rng.range(.25, 1.1); this.alight(a, r); return false; }
  /** who is a's driver, as a body (null when nobody lent him one) */
  driver(a: Agent): Actor | null { return a.crew?.find(r => r.i === 0)?.actor ?? null; }
}
const byW = (a: Rider, b: Rider) => a.w - b.w;
