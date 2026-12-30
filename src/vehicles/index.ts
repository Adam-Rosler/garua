// Vehicles: service `ctx.vehicles`. Contract: docs/runtime/vehicles.md
import type { Ctx, Entity, System, V3Like, Vehicle, VehicleService } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Phys } from '../phys/service';
import { VehicleRenderer } from './render';
import { Models, has, type Model } from './models';
import { PhysGround } from './ground';
import { Veh, rot } from './vehicle';
import { Crash } from './crash';
import { Drill } from './shell';
import { People } from './people';
import { Lamps } from './lamps';
import { Far } from './far';
import { Parking } from './parked';
import { Craft, Wing, type WingOpt } from './craft';
import type { Cls, Spec, SpawnOpt } from './types';
import { MIX } from './catalog';
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
const T = [0, 0, 0], T2 = [0, 0, 0];
/** grounds that throw up something under a spinning wheel */
const LOOSE: Record<number, string> = { [PS.sand]: 'sand_kick', [PS.soil]: 'soil', [PS.grass]: 'grass_bits', [PS.gravel]: 'dust_impact' };
const STRIP: Record<number, string> = { [PS.sand]: 'sand', [PS.soil]: 'mud', [PS.grass]: 'mud' };

export class Service implements VehicleService {
  R: VehicleRenderer; models: Models; all = new Set<Vehicle>(); /** same as `all`, as an array */ cars: Veh[] = []; P: Phys | null = null; G: PhysGround = null!; people: People; crash: Crash; lamps: Lamps; far: Far; parking: Parking; ready: Promise<void>; wings = new Set<Wing>();
  /** seconds of simulated time */ now = 0; tick = 0; serial = 0; paused = false; /** simulated with full detail wherever it is */ focus: Veh | null = null; /** statistics for tests */ stat = { sim: 0, rail: 0, parked: 0, awake: 0, fixedMs: 0, frameMs: 0 };
  private active: Veh[] = []; private rails: Veh[] = []; private nearLooks = new Map<number, number>(); private n = 0; get frameN() { return this.n; } private glassWet = 0; private soilT = new Map<string, number>();
  constructor(public ctx: Ctx) {
    this.R = new VehicleRenderer(); ctx.gfx.addFeature(this.R); this.models = new Models(ctx, this.R); this.people = new People(this); this.crash = new Crash(this); this.lamps = new Lamps(this); this.far = new Far(this); this.parking = new Parking(this); this.ready = this.start(); }
  get specs(): Map<string, Spec> { return this.models.specs; }
  private async start() { const sheets = this.models.sheets(); const P = this.ctx.physics as unknown as Phys | undefined; if (P) { await P.ready; this.P = P; this.G = new PhysGround(this.ctx, P); P.onContact(c => this.crash.contact(c), 25); P.onScrape(s => this.crash.scrape(s)); } await sheets; this.models.onReady.push(m => { for (const v of this.cars) if (v.model === m) this.arrived(v); }); for (const v of this.cars) if (v.model.state === 'ready') this.arrived(v); if (this.ctx.world) this.parking.init().catch(e => console.warn('[vehicles] parking data', e?.message ?? e)); }
  // ---------------------------------------------------------------- creation
  /** ids of a class, or all that can be spawned */
  list(cls?: Cls): string[] { return [...this.specs.values()].filter(s => !cls || s.cls === cls).map(s => s.id); }
  exists(id: string) { return has(id); }
  spawn(id: string, pos: V3Like, yaw: number, o: SpawnOpt = {}): Vehicle {
    this.serial++; const key = this.models.key(id, o.variant), m = this.models.get(key), v = new Veh(this, id, m, pos, yaw, o); this.ctx.ents.add(v as any); this.ctx.ents.bind(0, null); this.all.add(v as any); this.cars.push(v); if (v.type === 'boat' || v.type === 'heli') v.craft = new Craft(v); if (o.who) v.seats[0] = o.who; if (v.mode === 'rail') { v.engineOn = true; }
    if (m.state === 'ready') this.arrived(v); else { const c = this.ctx.view.pos, d = Math.hypot(pos[0] - c[0], pos[2] - c[2]); this.models.load(key, d < 40 ? 8 : d < 150 ? 5 : 3); } return v as any; }
  /** model and data sheet are there: final numbers, place on the ground, body */
  private arrived(v: Veh) { if (v.removed || v.arrived) return; v.arrived = true; const s = v.spec; while (v.seats.length < s.seats.length) v.seats.push(null); const n = s.wheels.length; if (v.ang.length !== n) { v.ws0 = new Float32Array(n * 3); v.ws1 = new Float32Array(n * 3); v.ang = new Float64Array(n); v.damageState.tyres = s.wheels.map(() => 1); v.dyn = null; } v.radius = Math.hypot(s.dims[0], s.dims[2]) / 2; v.height = s.dims[1]; v.craft?.arrived(v); if (v.saved) { this.restore(v, v.saved); v.saved = null; } if (this.P?.n && !v.body) { const still = v.mode !== 'rail' && !v.placed && v.settle(); v.embody(); if (still && v.mode === 'parked') v.asleep = true; /* stands exactly as the solver would leave it */ } v.calm = 0; }
  despawn(x: Vehicle) { const v = x as unknown as Veh; if (!v || v.removed) return; for (const e of v.seats) if (e && (e as any).seat?.v === v) (e as any).seat = null; v.seats.fill(null); this.lamps.release(v); v.fx.smoke?.stop?.(); v.fx.fire?.stop?.(); v.fx.exhaust?.stop?.(); if (v.fx.light) this.ctx.gfx.lights.remove(v.fx.light); this.crash.forget(v, true); if (v.lat >= 0) { this.R.latFreeSlot(v.rec, v.lat); v.lat = -1; } v.hide(); v.disembody(); if (v.shapeOwn) { (this.P as any)?.freeShape(v.shapeOwn); v.shapeOwn = null; } this.all.delete(x); const i = this.cars.indexOf(v); if (i >= 0) this.cars.splice(i, 1); if (this.focus === v) this.focus = null; this.ctx.ents.remove(v as any); v.removed = true; v.alive = false; this.parking.forgot(v); }
  near(p: V3Like, r: number, out: Vehicle[] = []): Vehicle[] { this.ctx.ents.near(p, r + 6, 'vehicle', out as any); let n = 0; for (const v of out) { const V = v as unknown as Veh; if (V.removed || Math.hypot(V.pos[0] - p[0], V.pos[1] - p[1], V.pos[2] - p[2]) - V.radius * .5 > r) continue; out[n++] = v; } out.length = n; return out; }
  private tmp: Vehicle[] = [];
  /** closest vehicle (by its outline). ok() sees every candidate from near to far */
  nearest(p: V3Like, r: number, ok?: (v: Vehicle) => boolean): Vehicle | null { this.parking.wakeNear(p, r); const L = this.near(p, r, this.tmp).slice().sort((a, b) => this.gap(a as any, p) - this.gap(b as any, p)); for (const v of L) if (!ok || ok(v)) return v; return null; }
  /** distance from a point to the box of the vehicle */
  gap(v: Veh, p: V3Like) { const l = v.toLocal(T, p), d = v.spec.dims; return Math.hypot(Math.max(0, Math.abs(l[0]) - d[0] / 2), Math.max(0, l[1] - d[1], -l[1]), Math.max(0, Math.abs(l[2]) - d[2] / 2)); }
  async preload(ids: string[]): Promise<void> { await Promise.all(ids.map(id => this.models.load(id, 7))); const T0 = this.ctx.gfx.tex; const t = performance.now(); for (const id of ids) for (const s of this.models.get(id).sets) T0.request?.(s.set); while (performance.now() - t < 2500 && ids.some(id => this.models.get(id).sets.some(s => { const q = T0.sets.get(s.set); return q && q.state !== 'ready' && (q.state as string) !== 'failed'; }))) await new Promise(r => setTimeout(r, 60)); }
  explode(v: Vehicle, src?: Entity | null) { (v as unknown as Veh).explode(src); } ignite(v: Vehicle) { (v as unknown as Veh).ignite(); } repair(v: Vehicle, k = 1) { (v as unknown as Veh).repair(k); }
  wing(o: WingOpt): Wing { const w = new Wing(this, o); this.wings.add(w); return w; }
  /** what people like to drive here: weighted model for traffic and parking */
  mix(): Record<string, number> { return MIX; }
  // ---------------------------------------------------------------- questions of vehicle.ts and crash.ts
  /** true where the collision of the ground is not loaded */
  soft(p: V3Like) { const w: any = this.ctx.world; if (!w) return false; const k = (Math.floor(p[0] / 16) + 4096) * 8192 + Math.floor(p[2] / 16) + 4096; const t = this.softMap.get(k); if (t && this.now - t.t < .5) return t.v; const v = !(w.ready?.(p, 6) ?? true); if (this.softMap.size > 400) this.softMap.clear(); this.softMap.set(k, { t: this.now, v }); return v; }
  private softMap = new Map<number, { t: number; v: boolean }>();
  /** a gap in the streamed ground must not swallow a car. 0 = something solid lies below (or the thing flies), 1 = nothing: the wheels run on the height of the terrain, 2 = already fallen through */
  hollow(p: V3Like): number { const w = this.ctx.world; if (!w || !this.P) return 0; const g = w.groundY(p[0], p[2]); if (!isFinite(g) || p[1] > g + 4 || this.P.raycast([p[0], p[1] + 1.2, p[2]], [0, -1, 0], 300, LAYER.world)) return 0; return p[1] < g - 1.2 ? 2 : 1; }
  floor(x: number, y: number, z: number, ignore = 0): number { const P = this.P; if (P) { const h = P.raycast([x, y, z], [0, -1, 0], 4.5, LAYER.world, ignore); if (h) return h.point[1]; } const w = this.ctx.world; if (w) { const f = w.floorY?.(x, y, z); if (isFinite(f)) return f; const g = w.groundY(x, z); if (isFinite(g)) return g; } return y - 1.1; }
  /** stand angle of a two-wheeler nobody sits on */
  leanOf(v: Veh) { return v.type === 'moto' ? -.20 : v.spec.cls === 'scooter' ? -.16 : v.spec.track ? 0 : -.13; }
  private none = [0, 0]; private hid = new Map<string, number[]>();
  /** optional parts that this one does not have */
  hidden(v: Veh): number[] { const m = v.model, d = m.mesh?.data; if (!d) return this.none; const box = v.extra.box !== false && (v.extra.box || /reparto|box|delivery/.test(v.vid) || v.spec.id === 'moto_125' && (v.seed >>> 3) % 5 < 3); const k = m.id + (box ? 1 : 0); let h = this.hid.get(k); if (!h) { h = [0, 0]; d.parts.forEach((p, g) => { if (/^(box|topbox|delivery_box|opt_box)/.test(p.name) && !box) { h![0] |= m.rig!.subLo[g]; h![1] |= m.rig!.subHi[g]; } }); this.hid.set(k, h); } return h; }
  dressed(v: Veh) { v.lampT = 0; v.env.t = 0; v.wetness = -1; }
  lampsDirty(v: Veh) { this.lamps.dirty(v); }
  freeJoint(v: Veh, i: number, dt: number) { return this.crash.freeJoint(v, i, dt); }
  latched(v: Veh, i: number) { this.people.latched(v, i); }
  /** brings a vehicle into this tick: solver state from the body, commit at the end */
  read(v: Veh) { if (v.stepAt === this.tick || !v.body) return; v.stepAt = this.tick; v.engage(); v.asleep = false; v.calm = 0; v.read(v.dyn!); v.dyn!.engineOn = v.engineOn; this.active.push(v); }
  /** traffic around an accident becomes free */
  nearby(p: V3Like, r: number, a: Veh | null, b: Veh | null) { for (const v of this.cars) if (v.mode === 'rail' && v !== a && v !== b && Math.hypot(v.pos[0] - p[0], v.pos[2] - p[2]) < r + v.radius) v.toSim('near'); }
  camDist(body: number) { const c = this.ctx.view.pos; this.P!.pose(body, T, T2); return Math.hypot(T[0] - c[0], T[1] - c[1], T[2] - c[2]); }
  heat(v: Veh) { if (v.rec < 0) return; const h = v.dyn?.heat, n = v.spec.wheels.length; this.R.setHeat(v.rec, h ? h[0] : 0, h && n > 1 ? h[1] : 0, h && n > 2 ? h[2] : 0, h && n > 3 ? h[3] : 0, v.burn, v.spec.enginePos?.[2] ?? 0); }
  fireLight(v: Veh, k: number) { const L = v.fx.light ??= this.ctx.gfx.lights.add({ pos: v.pos, color: [1, 1, 1], range: 18, radius: .35, importance: 3 }, true); const f = .75 + .25 * Math.sin(this.now * 23 + v.id) * Math.sin(this.now * 37.3) + .1 * Math.sin(this.now * 71); v.toWorld(T, 0, v.spec.dims[1] + (v.wreck ? .6 : .25), v.wreck ? 0 : (v.spec.enginePos?.[2] ?? 1)); L.pos[0] = T[0]; L.pos[1] = T[1]; L.pos[2] = T[2]; const I = (v.wreck ? 1500 : 420) * k * f; L.color[0] = I; L.color[1] = I * .42; L.color[2] = I * .10; L.on = v.dist < 220; }
  // ---------------------------------------------------------------- light helpers used by lamps.ts and far.ts
  /** glare sprite. c = candela r g b towards the viewer and the radius of the lamp (m), k = strength */
  glow(p: ArrayLike<number>, c: ArrayLike<number>, k: number) { const R = this.R, o = R.glowN * 8; if (o + 8 > R.glow.length || k <= 0) return; R.glowN++; const G = R.glow, a = c[3], q = k / (Math.PI * a * a * .1734); G[o] = p[0]; G[o + 1] = p[1]; G[o + 2] = p[2]; G[o + 3] = a; G[o + 4] = c[0] * q; G[o + 5] = c[1] * q; G[o + 6] = c[2] * q; G[o + 7] = 1.5; }
  /** light of dipped beams on the road in front of a vehicle that is too far for a real light */
  pool(x: number, y: number, z: number, yaw: number, half: number, slope: number, k: number) { const R = this.R, o = R.poolN * 12; if (o + 12 > R.pool.length) return; R.poolN++; const P = R.pool, L = 9.5, fx = Math.sin(yaw), fz = Math.cos(yaw), d = half + L; P[o] = x + fx * d; P[o + 1] = y + .05 + slope * d; P[o + 2] = z + fz * d; P[o + 3] = yaw; P[o + 4] = 3.6; P[o + 5] = L; P[o + 6] = slope * L; P[o + 7] = 0; P[o + 8] = 1.5 * k; P[o + 9] = 1.35 * k; P[o + 10] = 1.1 * k; P[o + 11] = 0; }
  // ---------------------------------------------------------------- 60 Hz
  fixedUpdate(dt: number) {
    const P = this.P as any; if (!P?.n || this.paused) return; const t0 = performance.now(); this.tick++; this.now += dt; const wet = this.ctx.env.state.wet; P.hv(); this.crash.begin(); const A = this.active; A.length = 0; this.rails.length = 0; const st = this.stat; st.sim = st.rail = st.parked = 0;
    for (let i = 0; i < this.cars.length; i++) { const v = this.cars[i]; if (v.type === 'glider') continue; /* a wing on show; the flying one is wing() */ if (v.poseDirty) v.after();
      if (v.mode === 'rail') { st.rail++; if (!v.body && v.arrived) v.embody(); if ((this.tick + v.id & 1) === 0 && Math.abs(v.speed) > 3.2) this.rails.push(v); this.crash.slow(v, dt); continue; }
      if (v.mode === 'parked') { st.parked++; if (!v.body) { if (v.arrived && v.dist < 160) v.embody(); continue; } if (v.asleep || v.calm > 0) { if (!(P.n.state(v.body) & 1)) { if (!v.asleep) { v.asleep = true; } if (v.ill()) this.crash.slow(v, dt); continue; } } } else st.sim++;
      if (!v.body && (!v.arrived || !v.embody())) continue; if (v.step(dt, wet)) { v.stepAt = this.tick; A.push(v); } if (!v.asleep || v.ill()) this.crash.slow(v, dt); }
    for (const v of A) { const d = v.dyn!; v.vel[0] = d.v[0]; v.vel[1] = d.v[1]; v.vel[2] = d.v[2]; }
    for (let i = 0; i < A.length; i++) this.crash.sweep(A[i], dt); for (const v of this.rails) if (v.mode === 'rail') this.crash.sweep(v, dt * 2); this.crash.shapes();
    for (let i = 0; i < A.length; i++) { const v = A[i], d = v.dyn!, k = Math.min(1, dt * 14); v.acc[0] += ((d.v[0] - v.lastV[0]) / dt - v.acc[0]) * k; v.acc[1] += ((d.v[1] - v.lastV[1]) / dt - v.acc[1]) * k; v.acc[2] += ((d.v[2] - v.lastV[2]) / dt - v.acc[2]) * k; v.lastV[0] = d.v[0]; v.lastV[1] = d.v[1]; v.lastV[2] = d.v[2]; if (v.dvT <= 0) { v.lastVel[0] = d.v[0]; v.lastVel[1] = d.v[1]; v.lastVel[2] = d.v[2]; } v.commit(d); v.poseDirty = true; if (v.dist < 130) this.tracks(v, dt); }
    st.awake = A.length; this.crash.tick(dt); this.people.tick(dt); this.parking.fixed(dt); st.fixedMs = st.fixedMs * .95 + (performance.now() - t0) * .05; }
  /** rubber on the road, smoke, thrown sand and water */
  private tracks(v: Veh, dt: number) {
    const fx = this.ctx.fx as any, d = v.dyn; if (!fx || !d || v.craft) return; const wet = d.wet; const sp = Math.abs(v.speed); for (let i = 0; i < d.n; i++) { if (d.gone[i] && d.N[i] > 0 || !d.hit[i] || d.N[i] <= 0) { continue; } const s = d.rub[i], w = v.spec.wheels[i], sf = d.surf[i], k = i * 3; const loose = LOOSE[sf]; const flat = d.flat[i]; const hard = !loose && sf !== PS.water; const load = clamp(d.N[i] / (v.spec.mass * 9.81 / d.n), .2, 2.5); let e = 0; if (hard) { e = clamp((s - .9) / 3.2, 0, 1) * clamp(load, .3, 1.3) * (1 - wet * .8); if (flat && sp > 1) e = Math.max(e, .35); } else if (loose) e = clamp(.35 + s * .2, 0, 1) * (sp > .3 ? 1 : 0);
      if (e > .04 || v.trail >> i & 1) { T[0] = d.cx[i]; T[1] = d.cy[i] + .004; T[2] = d.cz[i]; T2[0] = d.cn[k]; T2[1] = d.cn[k + 1]; T2[2] = d.cn[k + 2]; const D = this.dirT; D[0] = v.vel[0]; D[1] = v.vel[1]; D[2] = v.vel[2]; const l = Math.hypot(D[0], D[1], D[2]); if (l > .3) { D[0] /= l; D[1] /= l; D[2] /= l; } else { D[0] = v.fwd(0); D[1] = v.fwd(1); D[2] = v.fwd(2); } fx.skid(`v${v.id}/${i}`, T, T2, D, w.w * .92, Math.min(1, e), STRIP[sf] ?? 'tyre'); if (e > .04) v.trail |= 1 << i; else v.trail &= ~(1 << i); }
      v.puff[i] = (v.puff[i] ?? 0) - dt; if (v.puff[i] > 0) continue; T[0] = d.cx[i]; T[1] = d.cy[i] + .05; T[2] = d.cz[i]; if (hard && s > 4.2 && wet < .5 && !d.gone[i]) { const q = clamp((s - 4) / 9, .05, 1) * load; this.plume(v, i, 'smoke_tyre', .3 + 1.35 * q, .5 + .55 * Math.min(1.2, q), .55 + .4 * q, .5); } else if (loose && (s > 1.4 || sp > 6)) { v.puff[i] = .07; const q = clamp(s / 7 + sp / 50, .15, 1.3); fx.burst(loose, T, { scale: .5 + q * .7, dir: [-v.fwd(0) * .8, .7, -v.fwd(2) * .8], vel: [v.vel[0] * .3, .4, v.vel[2] * .3] }); } else if (hard && wet > .45 && sp > 6 && (i >= d.n / 2 || sp > 14)) { const q = clamp((sp - 5) / 18, 0, 1.3); this.plume(v, i, 'spray_tyre', .35 + .9 * q, .7 + .75 * q, .8, .5); } else if (d.gone[i] && sp > 1.5) { v.puff[i] = .05; fx.burst('sparks_metal', T, { n: 5 + sp, scale: .6, dir: [-v.fwd(0), .4, -v.fwd(2)], vel: [v.vel[0] * .6, .5, v.vel[2] * .6] }); } } }
  private dirT = [0, 0, 1];
  /** smoke or spray that streams from a wheel at T for as long as it is fed: one emitter per wheel, so that the cloud has no gaps at speed */
  private plume(v: Veh, i: number, kind: string, rate: number, scale: number, dens: number, up: number) { const key = v.id * 16 + i; let q = this.plumes.get(key); if (q && q.kind !== kind) { q.e.stop(); this.plumes.delete(key); q = undefined; } if (!q) { if (this.plumes.size >= 28) return; q = { e: (this.ctx.fx as any).emitter(kind, { pos: T, rate: 0, scale, vel: [0, 0, 0] }), t: 0, kind }; this.plumes.set(key, q); } q.t = this.now; const E = q.e; for (let k = 0; k < 3; k++) { E.pos[k] = T[k]; E.dir[k] = k === 1 ? up : -v.fwd(k as 0 | 2) * .4; E.vel[k] = v.vel[k]; } E.rate = rate; E.scale = scale; E.dens = Math.min(1, dens); }
  private plumes = new Map<number, { e: any; t: number; kind: string }>();
  // ---------------------------------------------------------------- frame
  update(dt: number) {
    const t0 = performance.now(), ctx = this.ctx, R = this.R, cam = ctx.view.pos, a = ctx.time.alpha; this.n++; R.glowN = 0; R.poolN = 0; const K = this.nearLooks; K.clear(); const env = ctx.env.state; const pl = (ctx.player as any)?.vehicle ?? null; if (pl) this.focus = pl; const sweepWip = env.rain > .02;
    for (let i = this.cars.length - 1; i >= 0; i--) { const v = this.cars[i]; if (v.poseDirty) v.after(); const dx = v.pos[0] - cam[0], dy = v.pos[1] - cam[1], dz = v.pos[2] - cam[2]; v.dist = Math.sqrt(dx * dx + dy * dy + dz * dz); v.present(a); if (v.rec < 0) { if (v.model.state === 'ready' && v.dist < 1200) v.show(); if (v.rec < 0) continue; }
      if (v.calm <= 2) R.setPose(v.rec, v.rpos, v.rquat); else R.rest(v.rec); const lk = R.look[v.rec], kd = K.get(lk); if (kd === undefined || kd > v.dist) K.set(lk, v.dist); if (v.craft) { v.craft.frame(v, dt); R.noAO[v.rec] = v.craft.loose ? 1 : 0; } else if (v.dyn && !v.asleep) R.noAO[v.rec] = v.wheelsOnGround || Math.abs(v.vel[1]) < 1.5 ? 0 : 1;
      if (v.joints.length && (v.dist < 90 || v.calm < 3)) { if (v.jointsMove(dt)) v.calm = 0; } if (v.wiperA > 0 || sweepWip && v.engineOn && v.dist < 60) this.wipers(v, dt, env.rain); v.articulate(a, dt); v.shell?.upload(v); if (v.dist < 45 && v.seats[0]) this.people.frame(v, dt); if ((this.n + v.id) % 12 === 0) this.sense(v, dt * 12); if (v.dist < 40) this.breath(v); else if (v.fx.exhaust) { v.fx.exhaust.stop(); v.fx.exhaust = null; } }
    if (this.drill && this.n % 5 === 0) this.exercise();
    if (this.plumes.size) for (const [k, q] of this.plumes) if (this.now - q.t > .04) { q.e.rate = 0; if (this.now - q.t > 2) { q.e.stop(); this.plumes.delete(k); } }
    this.crash.present(); this.far.update(dt, K); this.parking.update(dt, K); this.lamps.update(dt); this.models.streaming(dt, K); for (const w of this.wings) w.frame(dt); this.stat.frameMs = this.stat.frameMs * .95 + (performance.now() - t0) * .05; }
  private drill: Drill | null = new Drill(); private exercise() { for (const m of this.models.map.values()) if (m.mesh && m.state === 'ready' && m.spec.type === 'car') { if (this.drill!.step(m.mesh.data, this.models.hulls(m), m)) this.drill = null; return; } }
  /** garúa needs a wipe now and then, rain needs them all the time */
  private wipers(v: Veh, dt: number, rain: number) { const on = v.engineOn && rain > .02 && v.env.sky > .3 && v.hp > 0 && !!(v.seats[0] || v.owner || v.mode === 'rail'); const T1 = rain > .5 ? .95 : 1.35, gap = rain > .35 ? 0 : rain > .15 ? 1.6 : 4.2; if (!on && v.wipT <= 0) { v.wiperA = 0; if (v.rec >= 0) this.R.setWiper(v.rec, 0); return; } v.wipT += dt; if (v.wipT < T1) { v.wiperA = .5 - .5 * Math.cos(v.wipT / T1 * Math.PI * 2); v.calm = Math.min(v.calm, 3); } else { v.wiperA = 0; if (!on || v.wipT > T1 + gap) v.wipT = on ? .0001 : 0; } v.extra._wip = Math.min(1, (v.extra._wip ?? 0) + dt * .8); this.R.setWiper(v.rec, v.extra._wip); }
  /** slow things: roof above, wetness, dirt, brake glow */
  private sense(v: Veh, dt: number) {
    const e = this.ctx.env.state, P = this.P as any, R = this.R; if ((!v.asleep || v.env.t === 0) && P?.n && v.dist < 220 && this.now - v.env.t > .9) { v.env.t = this.now + .001; const y = v.pos[1] + v.height * .6; let open = 0; const U = P.U; P.hv(); for (const [x, z] of [[0, 0], [.55, 0], [-.55, 0], [0, .55], [0, -.55]]) { P.U[P.io] = v.body; if (!P.n.ray(v.pos[0], y, v.pos[2], x * 40, 40, z * 40, LAYER.world, 1)) open++; } void U; v.env.sky = open === 5 ? 1 : Math.min(1, open / 5 + .12); let day = 0, lamp = 0; if (v.env.sky < .45) { const q = this.ctx.interiors?.light?.(v.pos); if (q) { day = q.day; lamp = q.lamp; } else day = .25; } R.setEnv(v.rec, v.env.sky, Math.sqrt(day), Math.sqrt(lamp)); }
    const w = clamp(Math.max(e.wet, e.rain), 0, 1) * (v.env.sky > .3 ? 1 : 0); const target = Math.abs(w - v.wetness) < .03 ? v.wetness : v.wetness < 0 ? w : v.wetness + clamp(w - v.wetness, -.02 * dt, .06 * dt); const rain = e.rain > .3 && v.env.sky > .3 ? dt * .0012 : 0, road = v.mode !== 'parked' && Math.abs(v.speed) > 5 ? dt * Math.abs(v.speed) * (e.wet > .3 ? 1.6e-5 : 5e-6) : 0; if (target !== v.wetness || rain || road) { v.wetness = target; v.dirt = v.style.dirt = clamp(v.style.dirt + road - rain * (v.style.dirt > .12 ? 1 : 0), 0, 1); v.style.dust = clamp(v.style.dust - rain, 0, 1); R.setState(v.rec, v.style.dirt, v.style.dust, v.style.wear, Math.max(0, v.wetness)); } if (v.dyn && v.dist < 80 || v.burn > 0) this.heat(v); }
  /** exhaust: a wisp when cold or under load */
  private breath(v: Veh) { const fx = this.ctx.fx, x = v.spec.exhaust; if (!fx || !x.length || v.spec.engine.ev || !v.engineOn || v.hp <= 0) { if (v.fx.exhaust) { v.fx.exhaust.stop(); v.fx.exhaust = null; } return; } const p = v.toWorld(T, x[0][0], x[0][1], x[0][2] - .04); const sooty = v.style.finish === 1 || v.style.finish === 2 && v.style.seed < .36; if (!v.fx.exhaust) v.fx.exhaust = fx.emitter(sooty ? 'sooty_exhaust' : 'exhaust', { pos: p.slice(), dir: [-v.fwd(0), .1, -v.fwd(2)], rate: .3, scale: v.spec.type === 'bus' || v.spec.type === 'truck' ? 1.7 : v.spec.bike ? .5 : 1 }); const E = v.fx.exhaust; E.pos[0] = p[0]; E.pos[1] = p[1]; E.pos[2] = p[2]; E.dir[0] = -v.fwd(0); E.dir[1] = .08; E.dir[2] = -v.fwd(2); E.vel = v.vel; const old = sooty || v.spec.age > 14 || v.spec.type === 'bus' || v.spec.type === 'truck'; E.rate = clamp((old ? .5 : .14) + v.throttle * (old ? 1.5 : .5), 0, 2) * (Math.abs(v.speed) > 12 ? .5 : 1); }
  // ---------------------------------------------------------------- saving
  save() { return { parking: this.parking.save(), cars: this.cars.filter(v => v.touched && !v.extra.volatile && !(v as any).script && !(v as any).owned && v.mode !== 'rail').slice(-60).map(v => this.pack(v)) }; }
  pack(v: Veh) { const r = (x: number, k = 1e3) => Math.round(x * k) / k; return { id: v.vid, gear: v.model.id.split('+')[1], pos: v.pos.map(x => r(x)), quat: v.quat.map(x => r(x, 1e4)), seed: v.seed, paint: v.paint.map(x => r(x)), plate: v.plate, hp: r(v.hp, 10), dirt: r(v.dirt), wear: r(v.wear), locked: v.locked, wreck: v.wreck, burn: r(v.burn), slot: v.slotKey, shell: v.shell ? { d: v.shell.pack(), off: [v.shell.offLo, v.shell.offHi], dead: [v.shell.deadLo, v.shell.deadHi], scuff: r(v.shell.scuff), tw: r(v.shell.twist), zone: v.shell.zone.map(x => r(x)), pane: Array.from(v.shell.pane, x => r(x)), dents: v.shell.dents } : null, wheels: v.wheelGone, tyres: v.damageState.tyres.slice(), dmg: [r(v.damageState.engine), r(v.damageState.cooling)], tune: v.tune ?? undefined }; }
  load(d: any) {
    for (const v of this.cars.slice()) {
      if (!v.touched || v.extra.volatile || (v as any).script || v.mode === 'rail') continue;
      if (this.ctx.player?.vehicle === (v as any)) (this.ctx.player as any).ride?.drop?.();
      this.despawn(v as any);
    }
    this.parking.restore(d?.parking);
    for (const c of d?.cars ?? []) try { this.unpack(c); } catch (e) { console.warn('[vehicles] saved car', e); }
  }
  async unpack(c: any): Promise<Veh> { const v = this.spawn(c.id, c.pos, 0, { quat: c.quat, seed: c.seed, paint: c.paint, plate: c.plate, dirt: c.dirt, wear: c.wear, locked: c.locked, mode: 'parked', variant: c.gear, saved: c }) as unknown as Veh; v.touched = true; v.slotKey = c.slot ?? 0; await this.models.load(v.model.id, 5); return v; }
  /** state of a saved vehicle, before it gets its body: the dented shape has to be there first or it is pushed out of the wall it leans on */
  private restore(v: Veh, c: any) { v.placed = true; v.touched = true; v.hp = c.hp; v.damageState.tyres = c.tyres?.slice() ?? v.damageState.tyres; v.damageState.engine = c.dmg?.[0] ?? 1; v.damageState.cooling = c.dmg?.[1] ?? 1; if (c.tune) v.tune = c.tune; v.wheelGone = c.wheels | 0; v.burn = c.burn ?? 0; v.wreck = !!c.wreck; if (c.shell) { const s = this.crash.shellOf(v); if (s) { s.unpack(c.shell.d); [s.offLo, s.offHi] = c.shell.off; [s.deadLo, s.deadHi] = c.shell.dead; s.scuff = c.shell.scuff; s.twist = c.shell.tw ?? 0; s.zone = c.shell.zone; s.pane.set(c.shell.pane); s.dents = c.shell.dents ?? []; if (s.hulls(0, 0, 0, 0)) v.reshape(s.cells); s.wheels(v); s.dirty = true; if (v.rec >= 0) v.mask(); } } }
  dispose() { for (const v of this.cars.slice()) this.despawn(v as any); }
}
export default (ctx: Ctx): System => { const s = new Service(ctx); ctx.vehicles = s as any; return { name: 'vehicles', fixedUpdate: dt => s.fixedUpdate(dt), update: dt => s.update(dt) }; };
export type { Veh, Model };
void rot;
