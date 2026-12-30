import type { DoorRT } from './doors';
// ctx.interiors: real rooms behind every façade. Streaming in stream.ts, one storey in runtime.ts, doors in doors.ts, what is seen in vis.ts, what people can do in use.ts. Contract: docs/runtime/interiors.md
import type { Ctx, Hit, System, V3Like, WallRef } from '../../core/types'; import { ensureMats } from './mats'; import { ownModels } from './own'; import type { LevelRT, RoomRT } from './runtime'; import { volAt } from './runtime'; import { PropLib } from '../stream/proplib'; import { makePlan, type PlanX } from '../buildings/plan'; import { boolean } from '../buildings/poly'; import { IntStream, type Site } from './stream'; import { Doors } from './doors'; import { Vis } from './vis'; import { Power } from './power'; import { Bodies } from './bodies'; import { Lifts } from './lift'; import { NodeLib } from './nodes'; import { Use } from './use'; import { rtype } from './rooms'; import type { Thing } from './things'; import { Cars } from './cars';
export interface SpotRef { type: string; pos: [number, number, number]; yaw: number; room: number; roomType: string; seatY?: number; role?: string; taken?: any; id: string; unit: number }
export class Interiors {
  lib: PropLib; S: IntStream; doors: Doors; vis: Vis; power: Power; bodies: Bodies; lifts: Lifts; nodes: NodeLib; use: Use; cars: Cars; ready = false; /** camera is in this room */ home: { L: LevelRT; room: number } | null = null; indoors = 0; private lastPos = [0, 0, 0]; private bt = 0; stat = { ms: 0, peak: 0 }; private spotC = new WeakMap<LevelRT, { rev: number; list: SpotRef[] }>(); private planC = new WeakMap<object, any>(); frozen = false;
  constructor(public ctx: Ctx) { this.lib = new PropLib(ctx); this.doors = new Doors(ctx); this.S = new IntStream(ctx, this.lib, this.doors, r => makePlan(r) as PlanX); this.vis = new Vis(this.S.levels); this.power = new Power(ctx, this.S); this.bodies = new Bodies(ctx, this.S); this.nodes = new NodeLib(ctx, this.lib); this.lifts = new Lifts(ctx, this.S, this.nodes); this.use = new Use(ctx, this.S, this.doors, this.power, this.lifts, this.nodes); this.cars = new Cars(ctx, this.S, (id, li) => this.spots(id, li));
    this.S.onCommit = (s, L, p) => { for (const r of p.rooms) this.power.settle(L, r); for (const d of L.doors) { d.light(); this.policy(L, d); } this.lifts.mounted(s, L); };
    ctx.events?.on('explosion', (e: any) => { if (!e?.pos) return; this.doors.blast(e.pos, 3 + (e.power ?? 1) * 3, 160 * (e.power ?? 1)); this.shake(e.pos, e.power ?? 1, e.source ?? null); }); }
  /** pressure wave: mirrors, shower screens and glass counters of the rooms around */
  private shake(p: number[], k: number, source: any) { const R = 5 + 7 * Math.sqrt(k), D = this.ctx.destruct as any; if (!D?.breakGlass) return; let n = 24; for (const L of this.S.levels.values()) for (const r of L.rooms) { if (!r.mounted || p[0] < r.mn[0] - R || p[0] > r.mx[0] + R || p[2] < r.mn[2] - R || p[2] > r.mx[2] + R || p[1] < r.mn[1] - 3 || p[1] > r.mx[1] + 3) continue; const inside = p[0] > r.mn[0] && p[0] < r.mx[0] && p[2] > r.mn[2] && p[2] < r.mx[2]; r.o.items.forEach((it, i) => { if (it.k !== 'g' || n <= 0) return; const t = L.thing(r, i); if (!t || t.state === 'gone') return; const d = Math.hypot(t.pos[0] - p[0], t.pos[1] - p[1], t.pos[2] - p[2]); if (d > (inside ? R : R * .45)) return; n--; D.breakGlass(t, t.pos, [(t.pos[0] - p[0]) / (d || 1), 0, (t.pos[2] - p[2]) / (d || 1)], { type: 'explosion', energy: 400 * k / Math.max(.3, d), speed: 2 + 6 * k / Math.max(1, d), source }); }); } }
  get levels() { return this.S.levels; } get recs() { return this.S.recs; }
  async init() { await Promise.all([ensureMats(this.ctx), this.lib.load()]); ownModels(this.ctx, this.lib); this.doors.start(); this.ready = true; }
  plan(id: string): PlanX { return this.S.planOf(id)!; }
  // ---------------------------------------------------------------- opening hours, locks
  /** Story invitations apply only to the relevant doors, even after the
   * player leaves the block and comes back to a freshly streamed floor. */
  private invitations = new Set<(door: DoorRT) => boolean>();
  invite(test: (door: DoorRT) => boolean): () => void {
    const refresh = () => {
      for (const d of this.doors.all) if (test(d)) this.policy(d.L, d);
    };
    // A second objective may reuse the same predicate while the first ends.
    const active = (door: DoorRT) => test(door);
    this.invitations.add(active);
    refresh();
    return () => { if (this.invitations.delete(active)) refresh(); };
  }
  private policy(L: LevelRT, d: any) {
    if (d.forced || d.keep || d.broken || d.manual) return;
    for (const allowed of this.invitations) if (allowed(d)) { d.locked = false; return; }
    const t = this.ctx.env.tod, B: any = this.ctx.buildings, U = L.o.units[d.unit], night = t < 6.2 || t > 22;
    let lock = false;
    if (d.role === 'garage') lock = false;
    else if (d.exterior || d.role === 'main' || d.role === 'unit' || d.role === 'shop') {
      if (U?.kind === 'shop') {
        const open = U.shop !== undefined && B?.isOpen ? B.isOpen(L.o.id.split('~')[0], U.shop) : !night;
        lock = !open;
      } else if (U?.kind === 'office') lock = t < 7.5 || t > 20;
      else if (U?.kind === 'flat' || U?.kind === 'house') lock = d.role === 'unit' || d.role === 'main' || d.exterior && L.o.li === 0 ? night || (d.d.id * 7 + L.o.li * 3) % 5 < 2 : false;
      else if (U?.kind === 'hotel') lock = d.role === 'unit' ? (d.d.id * 5 + L.o.li) % 7 > 1 : false;
      else if (U?.kind === 'public') lock = t < 6.5 || t > 21.5;
    }
    if (d.locked !== lock && !(lock && d.open > .1)) d.locked = lock;
  }
  private pi = 0; private locks() { const A = this.doors.all; for (let n = Math.min(3, A.length); n-- > 0;) { const d = A[this.pi = (this.pi + 1) % A.length]; if (d) this.policy(d.L, d); } }
  // ---------------------------------------------------------------- frame
  fixed(dt: number) { if (!this.ready) return; this.doors.fixed(dt); this.lifts.fixed(dt); }
  update(dt: number) { if (!this.ready) return; const t0 = performance.now(), c = this.ctx, v = c.view; this.S.update(dt);
    // where the camera is (an unmeshed shaft never becomes camera "home": fall back to the nearest drawn room)
    const p = v.pos; let home: { L: LevelRT; room: number } | null = null; const at = this.S.siteAt(p);
    if (at) { const L = at.s.lv.get(at.li); if (L) { let room = this.roomNear(L, p); if (room >= 0 && this.isShaftVoid(L, room, p)) room = this.nearestDrawnRoom(L, p); home = { L, room }; } }
    this.home = home;
    const hr = home && home.room >= 0 ? home.L.o.rooms[home.room] : null;
    const hasMesh = !!home?.L.rooms.some(r => !!r.chunk);
    const inn = home && hasMesh ? hr?.outdoor ? 0 : 1 : 0;
    const jump = Math.hypot(p[0] - this.lastPos[0], p[1] - this.lastPos[1], p[2] - this.lastPos[2]) > 6; this.lastPos[0] = p[0]; this.lastPos[1] = p[1]; this.lastPos[2] = p[2]; this.indoors = jump ? inn : this.indoors + Math.max(-dt / .6, Math.min(dt / .6, inn - this.indoors)); if (!this.frozen) { (c.env as any).indoors = this.indoors; (c.env.state as any).indoors = this.indoors; }
    let pHome: { L: LevelRT; room: number; pos: number[] } | null = null;
    const pp = c.player?.pos;
    if (pp) { const hp = [pp[0], pp[1] + 1.2, pp[2]]; const pat = this.S.siteAt(hp); if (pat) { const pL = pat.s.lv.get(pat.li); if (pL) { let pr = this.roomNear(pL, hp); if (pr >= 0 && this.isShaftVoid(pL, pr, hp)) pr = this.nearestDrawnRoom(pL, hp); pHome = { L: pL, room: pr, pos: hp }; } } }
    this.vis.run(c.gfx, v as any, c.canvas ? c.canvas.width / Math.max(1, c.canvas.height) : 16 / 9, home, c.time.now, pHome); this.power.update(dt); this.bodies.update(dt); this.locks(); this.doors.frame(); if ((this.bt -= dt) <= 0) { this.bt = 1; this.lifts.sweep(); for (const l of this.lifts.all.values()) l.mains(!this.power.isDark(l.s.id)); } this.lifts.frame(); this.use.update(dt); this.cars.update(dt); const ms = performance.now() - t0; this.stat.ms += (ms - this.stat.ms) * .05; this.stat.peak = Math.max(this.stat.peak * .995, ms); }
  // ---------------------------------------------------------------- questions
  /** room number at a point, the nearest one when it lies in a wall */
  private roomNear(L: LevelRT, p: V3Like): number { const [u, v] = L.uv(p[0], p[2]); let r = L.roomAt(u, v); if (r >= 0) return r; for (const e of [.18, .4]) for (let k = 0; k < 8; k++) { r = L.roomAt(u + Math.cos(k * Math.PI / 4) * e, v + Math.sin(k * Math.PI / 4) * e); if (r >= 0) return r; } return -1; }
  /** true when a real moving lift cabin occupies p */
  private inWorkingLift(L: LevelRT, p: V3Like): boolean {
    for (const l of this.lifts.all.values()) if (l.s.id === L.o.id && l.inside(p, .35)) return true;
    return false;
  }
  /** true for an empty service shaft or an elevator shaft with no cabin at p */
  private isShaftVoid(L: LevelRT, room: number, p: V3Like): boolean {
    const o = L.o.rooms[room];
    if (!o) return false;
    if (o.type === 'shaft') return true;
    if (o.type === 'elevator') return !this.inWorkingLift(L, p);
    return false;
  }
  /** nearest drawn habitable room on a storey, or -1 if none is mounted */
  private nearestDrawnRoom(L: LevelRT, p: V3Like): number {
    const [u, v] = L.uv(p[0], p[2]);
    let best = -1, bestD2 = Infinity;
    for (const r of L.rooms) {
      if (!r.chunk || r.o.type === 'shaft' || r.o.type === 'elevator') continue;
      const b = r.o.bb;
      const du = u < b.u0 ? b.u0 - u : u > b.u1 ? u - b.u1 : 0;
      const dv = v < b.v0 ? b.v0 - v : v > b.v1 ? v - b.v1 : 0;
      const d2 = du * du + dv * dv;
      if (d2 < bestD2) { bestD2 = d2; best = r.id; }
    }
    return best;
  }
  /** true when p lies inside an unmeshed shaft void (never true inside a working elevator cabin) */
  inShaft(p: V3Like): boolean {
    if (!p) return false;
    const q = this.S.siteAt(p);
    if (!q) return false;
    const L = q.s.lv.get(q.li);
    if (L) {
      const id = this.roomNear(L, p);
      return id >= 0 && this.isShaftVoid(L, id, p);
    }
    const lay = q.s.lays[q.li];
    if (!lay) return false;
    const O = q.s.plan.origin, f = lay.f, X = p[0] - O[0], Z = p[2] - O[2];
    const u = X * f.c - Z * f.s, v = X * f.s + Z * f.c;
    for (const r of lay.rooms) {
      if (r.type !== 'shaft') continue;
      for (const c of r.clear) if (u >= c.u0 - .08 && u <= c.u1 + .08 && v >= c.v0 - .08 && v <= c.v1 + .08) return true;
    }
    return false;
  }
  /** nearest standable point in a drawn room on the same storey when p is inside a shaft; null if caller should move outdoors */
  escapeShaft(p: V3Like): [number, number, number] | null {
    if (!p || !this.inShaft(p)) return null;
    const q = this.S.siteAt(p);
    if (!q) return null;
    const L = q.s.lv.get(q.li);
    if (!L) return null;
    const [pu, pv] = L.uv(p[0], p[2]);
    const fits = (this.ctx.player as any)?.fits;
    let best: [number, number, number] | null = null, bestScore = Infinity;
    for (const r of L.rooms) {
      if (!r.chunk || r.o.type === 'shaft' || r.o.type === 'elevator' || r.o.type === 'well') continue;
      const uk = L.o.units[r.o.unit]?.kind ?? 'common';
      const pen = (uk === 'common' ? 0 : 8) + (r.lamp < .1 ? 4 : 0) + (L.o.rooms[r.id]?.stairs ? 2.5 : 0) + (r.o.outdoor ? 1.5 : 0);
      for (const c of r.o.clear) {
        const w = c.u1 - c.u0, d = c.v1 - c.v0;
        if (w < .65 || d < .65) continue;
        const mu = Math.min(.45, w * .35), mv = Math.min(.45, d * .35);
        const cu = Math.max(c.u0 + mu, Math.min(c.u1 - mu, pu));
        const cv = Math.max(c.v0 + mv, Math.min(c.v1 - mv, pv));
        const cands: [number, number][] = [[cu, cv], [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2]];
        for (const [u, v] of cands) {
          const score = Math.hypot(u - pu, v - pv) + pen;
          if (score >= bestScore) continue;
          const pos = L.w(u, .05, v);
          if (fits && !fits.call(this.ctx.player, pos[0], pos[1] + .05, pos[2])) continue;
          bestScore = score;
          best = pos;
        }
      }
    }
    return best;
  }
  at(p: V3Like): any | null { if (!p) return null; const q = this.S.siteAt(p); if (q) { const L = q.s.lv.get(q.li); if (L) { const r = this.roomNear(L, p); const rt = L.byId.get(r); if (rt) return rt.at; if (r >= 0) { const o = L.o.rooms[r]; return { bldg: L.o.id, level: L.o.li, room: r, type: o.type, unit: o.unit, use: L.o.units[o.unit]?.use ?? L.o.use }; } } const lv = q.s.plan.levels[q.li]; return { bldg: q.s.id, level: q.li, room: -1, type: lv.kind, use: lv.use }; } const B: any = this.ctx.buildings, rec = B?.at?.(p[0], p[2]); if (!rec || this.S.sites.has(rec.id)) return null; const pl = B.planNow?.(rec.id) as PlanX | null; if (!pl) return null; const h = p[1] - pl.origin[1]; if (h < -.6 || h > pl.deck - .15) return null; let li = 0; while (li + 1 < pl.levels.length && h >= pl.levels[li + 1].y - .25) li++; return li >= pl.levels.length - 1 ? null : { bldg: rec.id, level: li, room: -1, type: pl.levels[li].kind, use: pl.levels[li].use }; }
  private lt: [number, number] = [0, 0];
  /** daylight share, lamp light and sky share at a point; null outdoors */
  light(p: V3Like): { day: number; lamp: number; sky: number } | null {
    const q = this.S.siteAt(p);
    // Bespoke landmarks have a baked light grid in the world streamer.
    // They are absent from the procedural room list, even deep indoors.
    if (!q) return this.ctx.world?.light?.(p) ?? null;
    const L = q.s.lv.get(q.li);
    if (!L) return null;
    const id = this.roomNear(L, p), r = L.byId.get(id);
    if (!r) return null;
    if (r.o.type === 'elevator' && this.inWorkingLift(L, p)) {
      return { day: 0, lamp: this.power.isDark(L.o.id) ? .08 : .55, sky: 0 };
    }
    if (!r.chunk || this.isShaftVoid(L, id, p)) {
      const nr = L.byId.get(this.nearestDrawnRoom(L, p));
      if (!nr) return null;
      L.light(nr, p, this.lt);
      const floor = this.power.isDark(L.o.id) ? .08 : .22;
      return { day: this.lt[0], lamp: Math.max(this.lt[1], floor), sky: 0 };
    }
    if (r.o.outdoor) return { day: 0, lamp: 0, sky: .75 }; L.light(r, p, this.lt); /* the last step before the street */ let sky = 0; const [u, v] = L.uv(p[0], p[2]); for (const wi of L.o.rooms[id].wins) { const w = L.o.wins[wi]; if (w.wall < 0 || w.y0 > .4) continue; const d = (u - w.a[0]) * w.n[0] + (v - w.a[1]) * w.n[1]; if (d > 1.1 || d < -.5) continue; const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), s = ((u - w.a[0]) * (w.b[0] - w.a[0]) + (v - w.a[1]) * (w.b[1] - w.a[1])) / l; if (s > -.3 && s < l + .3) sky = Math.max(sky, .55 * (1 - Math.max(0, d) / 1.1)); } return { day: this.lt[0] * (1 - sky), lamp: this.lt[1], sky }; }
  prepareLanding(p: V3Like) { this.bodies.prepareLanding(p); }
  ensure(id: string, levels: number[], secs?: number) { return this.S.ensure(id, levels, secs); }
  resetDamage(gone: Iterable<string>) {
    this.pn = null;
    this.S.resetDamage(gone);
    this.lifts.sweep();
    if (this.home?.L.dead) this.home = null;
  }
  refresh(id: string, levels?: number[]) { return this.S.refresh(id, levels); }
  doorsNear(p: V3Like, r: number): any[] { return this.doors.near(p, r); }
  addDoor(d: any) { this.doors.addForeign(d); } removeDoor(id: any) { this.doors.removeForeign(typeof id === 'string' ? id : id?.id); }
  door(id: string) { return this.doors.byId.get(id) ?? this.doors.foreign.get(id) ?? null; }
  /** acoustics */
  room(p: V3Like): { type: string; area: number; height: number; absorption: number; openings: number } | null { const q = this.S.siteAt(p); const L = q?.s.lv.get(q.li); if (!L) return null; const r = L.byId.get(this.roomNear(L, p)); if (!r) return null; let open = 0; for (const i of L.o.rooms[r.id].doors) { const d = L.doors.find(x => x.d.id === i); const lo = L.o.doors[i]; if (!lo) continue; const o = d ? d.open : lo.kind === 'open' || lo.kind === 'arch' ? 1 : 0; if (lo.oid >= 0) open += o * lo.w * lo.h; } return { type: r.o.type, area: r.o.area, height: r.o.H, absorption: r.o.abs, openings: open }; }
  levelOf(id: string, y: number): number { const p = this.S.planOf(id); if (!p) return 0; const h = y - p.origin[1]; let i = 0; while (i + 1 < p.levels.length && h >= p.levels[i + 1].y - .25) i++; return i; }
  /** floor height under a point: slab or stair */
  floorY(x: number, y: number, z: number): number | null { const q = this.S.siteAt([x, y + .2, z]); if (!q) return null; const P = this.ctx.physics as any, b = q.s.plan.origin[1] + q.s.plan.levels[q.li].y; const h = P?.raycast?.([x, y + .6, z], [0, -1, 0], 4.5, 1); return h ? h.point[1] : b; }
  /** places people use on a storey */
  spots(id: string, level: number): SpotRef[] { const L = this.S.levels.get(id + '/' + level); if (!L) return []; const c = this.spotC.get(L); if (c && c.rev === L.ver) return c.list; const old = new Map(c?.list.map(s => [s.id, s])); const list: SpotRef[] = []; const f = L.o.f.r; for (const r of L.rooms) r.o.spots.forEach((s, i) => { const k = `${L.key}/${r.id}/${i}`; list.push(old.get(k) ?? { type: s.type, pos: L.w(s.p[0], s.p[1], s.p[2]), yaw: f + s.yaw, room: r.id, roomType: r.o.type, seatY: s.seatY, role: s.role, id: k, unit: r.o.unit }); }); this.spotC.set(L, { rev: L.ver, list }); return list; }
  /** flats, offices, shops of all storeys whose plan is known */
  units(id: string): any[] { const s = this.S.site(id); if (!s) return []; const o: any[] = []; s.lays.forEach((L, li) => { if (!L) return; for (const U of L.units) { if (!U || U.kind === 'common') continue; const d = L.doors.find(x => (x.role === 'unit' || x.role === 'main' || x.role === 'shop') && (L.rooms[x.a]?.unit === U.id || L.rooms[x.b]?.unit === U.id)); let entry = null; if (d) { const O = s.plan.origin, f = L.f, u = d.ax === 0 ? d.pos : d.c, v = d.ax === 0 ? d.c : d.pos; entry = { pos: [O[0] + u * f.c + v * f.s, O[1] + L.y, O[2] - u * f.s + v * f.c], door: `${id}/${li}/${d.id}` }; } o.push({ bldg: id, level: li, id: U.id, number: U.number, kind: U.kind, use: U.use, rooms: U.rooms, area: U.area, beds: U.beds, shop: U.shop, entry }); } }); return o; }
  /** for the map: outline of every room in world metres */
  floorplan(id: string, level: number): any | null { const s = this.S.sites.get(id); const L = s?.lays[level]; if (!s || !L) return null; const c = this.planC.get(L); if (c) return c; const O = s.plan.origin, f = L.f; const W = (p: number[]) => [+(O[0] + p[0] * f.c + p[1] * f.s).toFixed(2), +(O[2] - p[0] * f.s + p[1] * f.c).toFixed(2)]; const NAME: Record<string, string> = { bath: 'bathroom', halfbath: 'bathroom', service_bath: 'bathroom', wc: 'bathroom', wc_m: 'bathroom', wc_f: 'bathroom', roofstair: 'stairs', hall: 'corridor', landing: 'corridor', foyer: 'corridor', well: 'patio', laundry: 'patio', shopkitchen: 'kitchen', pantry: 'kitchen' }; const rooms: any[] = []; for (const r of L.rooms) { let P: number[][][] = r.clear.map(q => [[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]]); if (P.length > 1) { try { let U: any = [P[0]]; const g = .012; for (const q of r.clear.slice(1)) U = boolean(U, [[[q.u0 - g, q.v0 - g], [q.u1 + g, q.v0 - g], [q.u1 + g, q.v1 + g], [q.u0 - g, q.v1 + g]]] as any, 'union' as any, .001); if (U?.length) P = U; } catch { /* rectangles will do */ } } const t = rtype(r.type); P.forEach(q => rooms.push({ id: r.id, type: NAME[r.type] ?? r.type.split(':')[0], es: t.es, en: t.en, poly: q.map(W), outdoor: r.outdoor })); } const doors = L.doors.map(d => { const a = d.ax === 0 ? [d.pos, d.c - d.w / 2] : [d.c - d.w / 2, d.pos], b = d.ax === 0 ? [d.pos, d.c + d.w / 2] : [d.c + d.w / 2, d.pos]; const D = this.doors, key = `${id}/${level}/${d.id}`; return { a: W(a), b: W(b), kind: d.kind, /** leads to the street or a yard */ exit: d.oid >= 0 && level === 0, get locked() { return D.byId.get(key)?.locked ?? false; }, get open() { return D.byId.get(key)?.open ?? (d.kind === 'open' || d.kind === 'arch' ? 1 : 0); } }; }); const p = { bldg: id, level, rooms, doors }; this.planC.set(L, p); return p; }
  // ---------------------------------------------------------------- damage
  wallOf(h: Hit): WallRef | null { const f = (h?.user as any)?.interiorWall; return f ? f(h) : null; }
  wallInfo(ref: WallRef): any | null { if (ref.kind !== 'int') return null; const s = this.S.sites.get(ref.bldg), L = s?.lays[ref.level]; const w = L?.walls[ref.wall]; if (!s || !L || !w) return null; const O = s.plan.origin, f = L.f; const W = (u: number, v: number) => [O[0] + u * f.c + v * f.s, O[1] + L.y, O[2] - u * f.s + v * f.c]; /* side A = high side of the wall */ const p0 = w.ax === 0 ? W(w.pos + w.t / 2, w.from) : W(w.from, w.pos + w.t / 2); const dir = w.ax === 0 ? [f.s, f.c] : [f.c, -f.s], n = w.ax === 0 ? [f.c, -f.s] : [f.s, f.c]; const K = L.units[L.rooms[w.a]?.unit]?.kind; const core = w.kind === 'glass' ? 'glass' : w.kind === 'core' ? 'concrete' : w.kind === 'party' ? 'brick' : w.kind === 'low' || K === 'office' ? 'drywall' : 'pandereta'; const rt = s.lv.get(ref.level), M = this.ctx.gfx.mats; const fin = (id: number) => { const q = rt?.byId.get(id)?.o.fin; return q ? { mat: M.id(q.m), tint: q.t } : undefined; }; const openings = L.doors.filter(d => d.oid < 0 && d.ax === w.ax && Math.abs(d.pos - w.pos) < .02 && d.c > w.from && d.c < w.to).map(d => ({ type: 'door', style: d.glass ? 'glass' : 'inner', s0: d.c - d.w / 2 - w.from, s1: d.c + d.w / 2 - w.from, y0: 0, y1: d.h, panes: [1, 1], curtain: 0, id: -1 - d.id })); return { o: p0, dir, n, len: w.to - w.from, h: Math.max(.5, L.clear > 0 ? L.clear : L.h - L.slab), thick: w.t, core, outer: fin(w.b), inner: fin(w.a), openings }; }
  private pn: { t: number; p: number[]; r: number; L: Thing[] } | null = null;
  /** furniture and loose things around a point */
  propsNear(p: V3Like, r: number): Thing[] { const now = this.ctx.time.now, c = this.pn; if (c && now - c.t < .25 && c.r >= r && Math.hypot(p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]) + r <= c.r + .01) return c.L.filter(t => t.state !== 'gone' && Math.hypot(t.pos[0] - p[0], t.pos[2] - p[2]) < r); const o: Thing[] = []; for (const L of this.S.levels.values()) { if (p[0] < L.mn[0] - r || p[0] > L.mx[0] + r || p[2] < L.mn[2] - r || p[2] > L.mx[2] + r || p[1] < L.mn[1] - r || p[1] > L.mx[1] + r) continue; for (const q of L.rooms) { if (!q.mounted || p[0] < q.mn[0] - r || p[0] > q.mx[0] + r || p[2] < q.mn[2] - r || p[2] > q.mx[2] + r || p[1] < q.mn[1] - r || p[1] > q.mx[1] + r) continue; for (let i = 0; i < q.o.items.length; i++) { const it = q.o.items[i]; if (it.k === 'f' || it.k === 'g' || (it.k === 'c' || it.k === 'w') && (it.h ?? 0) < .12) continue; const t = L.thing(q, i); if (t && t.state !== 'gone' && Math.hypot(t.pos[0] - p[0], t.pos[1] - p[1], t.pos[2] - p[2]) < r + t.radius) o.push(t); } } } this.pn = { t: now, p: [p[0], p[1], p[2]], r, L: o }; return o; }
  /** switches the ceiling light of a room (story, power cuts) */
  setLight(id: string, level: number, room: number, on: boolean | null) { const L = this.S.levels.get(id + '/' + level), r = L?.byId.get(room); if (!L || !r) return; if (on === null) { r.hand = -1; return; } this.power.flip(L, r, on); }
  /** everything about a loaded storey, for tests and tools */
  roomRT(id: string, level: number, room: number): RoomRT | null { return this.S.levels.get(id + '/' + level)?.byId.get(room) ?? null; }
  stats() { let rooms = 0, inst = 0, shown = 0, shownInst = 0; for (const L of this.S.levels.values()) for (const r of L.rooms) { rooms++; inst += r.inst.length; if (r.vis) { shown++; shownInst += r.inst.length; } } return { sites: this.S.sites.size, levels: this.S.levels.size, rooms, shown, inst, shownInst, doors: this.doors.all.length, ...this.S.stat, frame: this.stat.ms, framePeak: this.stat.peak, visits: this.vis.stat.visits }; }
}
export { volAt };
export default (ctx: Ctx): System => { const s = new Interiors(ctx); ctx.interiors = s as any; return { name: 'interiors', init: () => s.init(), fixedUpdate: dt => s.fixed(dt), update: dt => s.update(dt) }; };
