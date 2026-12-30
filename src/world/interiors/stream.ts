// Which storeys exist right now: decides what is needed around the player, orders worker jobs unit by unit, mounts the results in small steps and hands finished storeys over from the façade generator.
import type { Ctx, V3Like } from '../../core/types'; import type { PlanX } from '../buildings/plan'; import { LevelRT, type Memory, type PartRT } from './runtime'; import type { LevelOut } from './level'; import { cellsOf, type Lay } from './lay2'; import type { PropLib } from '../stream/proplib'; import type { Doors } from './doors'; import { hash32 } from '../../core/rng';
interface Cell { li: number; units: number[]; key: string; st: 0 | 1 | 2 | 3; /** version of the damage it was built with */ ver: number; part: PartRT | null; gen: Generator<void> | null; prio: number; fail: number; u: number; v: number; r: number; sig: number; again: boolean; /** detail it was built with and wanted now: 0 = seen from the street, 1 = people inside or at the door */ q: 0 | 1; wq: 0 | 1; busy: boolean; request?: number; next?: PartRT | null }
interface Front { x: number; y: number; z: number; nx: number; nz: number; glass: boolean; door: boolean; w: number }
export class Site { lays: (Lay | null | undefined)[]; asked = new Set<number>(); cells: (Cell[] | undefined)[]; lv = new Map<number, LevelRT>(); pin = new Map<number, number>(); last = 0; taken = ''; fronts: Front[] = []; wait: (() => void)[] = []; x0 = 1e9; z0 = 1e9; x1 = -1e9; z1 = -1e9; d = 1e9; dead = false; glass = 0;
  constructor(public id: string, public main: string, public rec: any, public plan: PlanX) { const n = plan.levels.length, O = plan.origin; this.lays = new Array(n).fill(undefined); this.cells = new Array(n).fill(undefined); for (const L of plan.levels) for (const w of L.walls) { this.x0 = Math.min(this.x0, O[0] + w.a[0]); this.x1 = Math.max(this.x1, O[0] + w.a[0]); this.z0 = Math.min(this.z0, O[2] + w.a[1]); this.z1 = Math.max(this.z1, O[2] + w.a[1]); } for (const w of plan.levels[0].walls) { const ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len; for (const o of w.openings) { if (o.type === 'vent') continue; const s = (o.s0 + o.s1) / 2; const glass = o.type === 'shopfront' || /glass|curtain|patio|iron_glass/.test(o.style) || o.type === 'passage'; const door = o.type !== 'window'; this.fronts.push({ x: O[0] + w.a[0] + ux * s, y: O[1] + plan.levels[0].y, z: O[2] + w.a[1] + uz * s, nx: w.n[0], nz: w.n[1], glass, door, w: o.s1 - o.s0 }); } } }
  /** storey at a height, −1 below, plan.levels.length above */ levelAt(y: number): number { const h = y - this.plan.origin[1]; const L = this.plan.levels; if (h < L[0].y - .6) return -1; let i = 0; while (i + 1 < L.length && h >= L[i + 1].y - .25) i++; return i; }
  inBox(x: number, z: number, m = 0) { return x > this.x0 - m && x < this.x1 + m && z > this.z0 - m && z < this.z1 + m; } }
const pip = (R: number[][], x: number, z: number) => { let q = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) q = !q; } return q; };
export class IntStream { sites = new Map<string, Site>(); levels = new Map<string, LevelRT>(); mem: Memory = new Map(); private running = 0; private t = 0; private queue: { s: Site; c: Cell }[] = []; private mq: { s: Site; c: Cell }[] = []; private lp = [0, 0, 0]; speed = 0; stat = { jobs: 0, ms: 0, peak: 0, mounts: 0, waitMs: 0 }; private maxJobs: number; /** loaded storeys changed */ rev = 0; viewR: number; private orders = 0; get urgent() { return this.orders > 0; } /** records given by hand (test scenes, no buildings service) */ recs = new Map<string, any>(); plans = new Map<string, PlanX>(); onCommit: ((s: Site, L: LevelRT, p: PartRT) => void) | null = null; auto = true;
  constructor(public ctx: Ctx, public lib: PropLib, public doors: Doors, private mk: (rec: any) => PlanX) { this.maxJobs = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 8) >> 2)); const q = ctx.settings?.q as any; this.viewR = q?.tier === 'low' ? 24 : q?.tier === 'medium' ? 34 : 46; }
  private B(): any { return this.ctx.buildings; }
  planOf(id: string): PlanX | null { let p = this.plans.get(id); if (p) return p; const r = this.recs.get(id); if (r) { p = this.mk(r); this.plans.set(id, p); return p; } return this.B()?.planNow?.(id) ?? null; }
  // A canopy has a roof and posts but no habitable storey. Generating
  // rooms here would put walls and a raised floor across open bus platforms.
  site(id: string): Site | null { let s = this.sites.get(id); if (s) return s; const p = this.planOf(id); if (!p || !p.levels.length || p.roof?.type === 'canopy') return null; const main = id.split('~')[0]; s = new Site(id, main, this.recs.get(main) ?? this.B()?.rec?.(main), p.id === id ? p : p); this.sites.set(id, s); s.last = this.ctx.time.now; return s; }
  /** building whose outline contains the point at that height */
  siteAt(p: V3Like): { s: Site; li: number } | null { for (const s of this.sites.values()) if (s.inBox(p[0], p[2], .3)) { const li = this.inside(s, p); if (li >= 0) return { s, li }; } return null; }
  /** storey of the building at a point or −1 */
  inside(s: Site, p: V3Like): number { const L = s.plan.levels, O = s.plan.origin, li = s.levelAt(p[1]); if (li < 0) return -1; const lv = L[li]; if (li === L.length - 1) { /* the roof is open, except the stair hut */ if (p[1] > O[1] + lv.y + 3.2) return -1; const l = s.lv.get(li); if (l) { const [u, v] = l.uv(p[0], p[2]); return l.roomAt(u, v) >= 0 ? li : -1; } return -1; } const x = p[0] - O[0], z = p[2] - O[2]; if (!lv.rings.length || !pip(lv.rings[0], x, z)) return -1; for (let i = 1; i < lv.rings.length; i++) if (pip(lv.rings[i], x, z)) return -1; return li; }
  // ---------------------------------------------------------------- what is needed
  private want(s: Site, li: number, prio: number, only?: (c: Cell) => number, q1: 0 | 1 = 1) { if (li < 0 || li >= s.lays.length) return; const lay = s.lays[li]; if (lay === undefined) { this.ask(s, li, prio); return; } if (!lay) return; for (const c of s.cells[li]!) { const q = only ? only(c) : 0; if (q < -1e5) continue; c.prio = Math.max(c.prio, prio + q); if (q1) c.wq = 1; } }
  private ask(s: Site, li: number, prio: number) { if (s.asked.has(li)) return; s.asked.add(li); this.ctx.jobs.run<Lay | null>('interiors.layout', { id: s.id, rec: s.rec, li }, { priority: Math.min(90, prio + 6) }).then(l => { s.lays[li] = l ?? null; if (l) { const rooms = l.rooms; s.cells[li] = cellsOf(l).map(units => { let u = 0, v = 0, a = 0; for (const r of rooms) if (units.includes(r.unit)) { u += (r.bb.u0 + r.bb.u1) / 2 * r.area; v += (r.bb.v0 + r.bb.v1) / 2 * r.area; a += r.area; } return { li, units, key: `${s.id}/${li}/${units[0]}`, st: 0, ver: 0, part: null, gen: null, prio: -1, fail: 0, u: u / (a || 1), v: v / (a || 1), r: Math.sqrt(a), sig: 0, again: false, q: 0, wq: 0, busy: false }; }); } this.t = 0; }, e => { s.asked.delete(li); s.lays[li] = null; console.error('[interiors] layout', s.id, li, e?.message ?? e); }); }
  private common(s: Site, li: number) { const U = s.lays[li]?.units; return (c: Cell) => c.units.some(u => u < 0 || U?.[u]?.kind === 'common' || U?.[u]?.kind === 'house') ? 0 : -1e6; }
  private near(s: Site, li: number, p: V3Like) { const L = s.lays[li], f = L?.f; const O = s.plan.origin, x = p[0] - O[0], z = p[2] - O[2], u = f ? x * f.c - z * f.s : 0, v = f ? x * f.s + z * f.c : 0; return (c: Cell) => { let d = 1e9; for (const r of L!.rooms) if (c.units.includes(r.unit)) d = Math.min(d, Math.hypot(Math.max(r.bb.u0 - u, 0, u - r.bb.u1), Math.max(r.bb.v0 - v, 0, v - r.bb.v1))); return -Math.min(20, d); }; }
  private select() { const c = this.ctx, B = this.B(), now = c.time.now, cam = c.view.pos, pl = (c.freeCam ? null : c.player?.pos) ?? null; const F = pl ?? cam; for (const s of this.sites.values()) { for (const L of s.cells) if (L) for (const q of L) { q.prio = -1; q.wq = 0; } s.d = Math.hypot(Math.max(s.x0 - F[0], 0, F[0] - s.x1), Math.max(s.z0 - F[2], 0, F[2] - s.z1)); }
    if (B?.near && this.auto) { let made = 0; const R = B.near(F, this.speed > 9 ? 24 : this.viewR + 4) as any[]; const L = R.map(r => { let d = 1e9; const s = this.sites.get(r.id); if (s) d = s.d; else for (const q of r.poly) d = Math.min(d, Math.hypot(q[0] - F[0], q[1] - F[2])); return { r, d }; }).sort((a, b) => a.d - b.d); for (const { r, d } of L) { if (r.use === 'canopy' || r.roof === 'canopy') continue; if (!this.sites.has(r.id)) { if (made >= 2 && d > 12) continue; made++; const s = this.site(r.id); if (s) { s.d = d; for (const a of (s.plan as any).annex ?? []) this.site(a.id); } } } }
    for (const s of this.sites.values()) { const li = this.inside(s, F); for (const [k, t] of s.pin) { if (t < now) s.pin.delete(k); else this.want(s, k, 88); }
      if (li >= 0) { s.last = now; const n = this.near(s, li, F); const lay = s.lays[li]; let stairs = false; const L = s.lv.get(li); if (lay && L) { const [u, v] = L.uv(F[0], F[2]); const id = L.roomAt(u, v); const r = lay.rooms[id]; stairs = !!r && (r.stairs || r.doors.some(d => { const q = lay.doors[d], o = lay.rooms[q?.a === id ? q.b : q?.a]; return !!o?.stairs; }) && Math.hypot(u - (r.bb.u0 + r.bb.u1) / 2, v - (r.bb.v0 + r.bb.v1) / 2) < 9); } this.want(s, li, 84, n); for (const k of [li - 1, li + 1]) { this.want(s, k, 62, this.common(s, k)); if (stairs && s.lays[k]) this.want(s, k, 48, this.near(s, k, F)); } for (const k of [li - 2, li + 2]) this.want(s, k, 40, this.common(s, k)); }
      else if (s.d < this.viewR + 4 && this.auto) { let best = -1, close = 1e9; for (const f of s.fronts) { const dx = F[0] - f.x, dz = F[2] - f.z, d = Math.hypot(dx, dz), ax = cam[0] - f.x, az = cam[2] - f.z, dc = Math.hypot(ax, az); const facing = dx * f.nx + dz * f.nz > -.2 || ax * f.nx + az * f.nz > -.2; if (Math.abs(F[1] - f.y) > 14) continue; if (facing || f.door) close = Math.min(close, d, dc); if (f.door && d < 13) best = Math.max(best, 58 - d); if (f.glass && facing && Math.min(d, dc) < (this.speed > 9 ? 22 : this.viewR)) best = Math.max(best, 38 - Math.min(d, dc) * .6); if (!f.door && facing && d < 5.5) best = Math.max(best, 40 - d); } if (best > 0) { s.last = now; this.want(s, 0, best, undefined, close < 9.5 ? 1 : 0); } if (s.d < 34) for (const k of this.torn(s)) this.want(s, k, 36 - s.d * .5, undefined, s.d < 12 ? 1 : 0); } }
    this.queue.length = 0; for (const s of this.sites.values()) for (const L of s.cells) if (L) for (const q of L) if (q.prio >= 0 && !q.busy && (q.st === 0 || q.again || q.st === 3 && q.q < q.wq) && q.fail < 3) this.queue.push({ s, c: q }); this.queue.sort((a, b) => b.c.prio - a.c.prio); this.sweep(now, F); }
  /** upper storeys with broken windows or holes in the façade: the real rooms have to be behind them */
  private torn(s: Site): number[] { const st = (this.ctx.destruct as any)?.state?.(s.id); if (!st) return []; const x = s as any; if (x.tornV === st.v) return x.torn; const T = new Set<number>(); const add = (li: number) => { if (li > 0 && li < s.plan.levels.length - 1) T.add(li); }; for (const h of st.holes ?? []) if (h.kind === 'ext') add(h.level); else if (h.kind === 'slab' || h.kind === 'roof') { add(h.level); add(h.level - 1); } for (const L of s.plan.levels) for (const w of L.walls) for (const o of w.openings) if (st.glass?.[o.id] && !/vent/.test(o.type)) add(L.index); x.tornV = st.v; return x.torn = [...T].filter(li => li < (st.top ?? 1e9)); }
  /** things nobody needs any more */
  private sweep(now: number, F: V3Like) { for (const s of this.sites.values()) { let any = false; const li0 = s.levelAt(F[1]); for (let li = 0; li < s.cells.length; li++) { const L = s.cells[li], rt = s.lv.get(li); if (!L || !rt) continue; if (L.some(c => c.prio >= 0 || c.st === 1 || c.st === 2)) { rt.seen = now; any = true; continue; } const far = s.d > 65 ? 6 : s.d > 6 ? 25 : Math.abs(li - li0) > 2 ? 12 : 60; if (now - (rt.seen || (rt.seen = now)) > far) this.dropLevel(s, li); else any = true; } if (!any && s.d > this.viewR + 30 && now - s.last > 20 && !s.pin.size) { this.release(s); this.sites.delete(s.id); } } }
  private dropLevel(s: Site, li: number) { const L = s.lv.get(li); if (!L) return; L.unmount(); s.lv.delete(li); this.levels.delete(L.key); for (const c of s.cells[li] ?? []) { c.st = 0; c.part = null; c.gen = null; c.again = false; c.next = null; c.busy = false; c.request = (c.request ?? 0) + 1; } this.rev++; this.hand(s); this.settle(s); }
  private release(s: Site) { for (const li of [...s.lv.keys()]) this.dropLevel(s, li); if (s.taken) { s.taken = ''; this.B()?.setInterior?.(s.id, []); } s.dead = true; this.settle(s); }
  /** which storeys show real rooms instead of the façade's own */
  private hand(s: Site) { const T: number[] = []; const now = this.ctx.time.now; void now; const cam = this.ctx.view.pos; const ins = this.inside(s, cam); for (const [li, L] of s.lv) { const C = s.cells[li] ?? []; const all = C.length > 0 && C.every(c => c.st === 3 || c.fail >= 3 || c.part?.ready); if (all || L.taken || ins === li && L.rooms.length > 0 && C.some(c => c.part?.ready && this.has(s, L, c, cam))) { L.taken = true; T.push(li); } } T.sort((a, b) => a - b); const k = T.join(); if (k !== s.taken) { s.taken = k; this.B()?.setInterior?.(s.id, T); for (const L of s.lv.values()) if (L.phys) for (const d of L.doors) if (d.exterior) d.physics(L.taken); } }
  private has(s: Site, L: LevelRT, c: Cell, p: V3Like) { void s; const [u, v] = L.uv(p[0], p[2]); const r = L.o.rooms[L.roomAt(u, v)]; return !!r && c.units.includes(r.unit); }
  // ---------------------------------------------------------------- jobs and mounting
  private async start(s: Site, c: Cell) {
    // Damage may replace this request even while waiting for a prop bundle.
    // Its version can be identical on an unload followed by a quick re-entry.
    const request = c.request = (c.request ?? 0) + 1;
    c.st = c.part ? 3 : 1; c.again = false; c.busy = true;
    const q = c.q = c.part ? (Math.max(c.q, c.wq) as 0 | 1) : c.wq;
    const state = (this.ctx.destruct as any)?.state?.(s.id) ?? null;
    const ver = c.ver = state?.v ?? 0; c.sig = this.sigOf(s, c, state);
    const stale = () => s.dead || c.request !== request || c.ver !== ver;
    try {
      const t = performance.now();
      let o: LevelOut | null;
      this.running++;
      try {
        o = await this.ctx.jobs.run<LevelOut | null>('interiors.level',
          { id: s.id, rec: s.rec, li: c.li, units: c.units, state, q }, { priority: Math.min(95, Math.max(1, c.prio)) });
      } finally { this.running--; }
      this.stat.jobs++; this.stat.ms += (performance.now() - t - this.stat.ms) * .1;
      if (stale()) return;
      const lay = s.lays[c.li];
      if (!o || !lay) {
        if (state && c.part) this.dropLevel(s, c.li);
        c.st = 0; c.fail = 9; c.busy = false; this.settle(s); return;
      }
      let L = s.lv.get(c.li);
      if (!L) {
        L = new LevelRT(this.ctx, this.lib, lay, s.plan, this.doors, this.mem);
        s.lv.set(c.li, L); this.levels.set(L.key, L); L.seen = this.ctx.time.now; this.rev++;
      }
      await this.lib.need(L.models(o));
      if (stale() || L.dead) return;
      c.busy = false; c.next = L.add(o, c.units, ver); c.gen = L.steps(c.next); c.st = 2; this.mq.push({ s, c });
    } catch (e) {
      if (stale()) return;
      c.busy = false; c.st = c.part ? 3 : 0; c.fail++; c.again = !!c.part; this.settle(s);
      console.error('[interiors]', s.id, c.li, e instanceof Error ? e.message : e);
    }
  }
  private settle(s: Site) { const w = s.wait; s.wait = []; for (const f of w) f(); }
  private mounting(ms: number) { const t0 = performance.now(); let n = 0; while (this.mq.length) { let k = 0; for (let i = 1; i < this.mq.length; i++) if (this.mq[i].c.prio > this.mq[k].c.prio) k = i; const { s, c } = this.mq[k]; const L = s.lv.get(c.li); if (s.dead || !L || L.dead || !c.gen) { this.mq.splice(k, 1); continue; } let done = false; while (performance.now() - t0 < ms) { n++; if (c.gen.next().done) { done = true; break; } } if (!done) break; this.mq.splice(k, 1); const p = c.next!; c.next = null; c.gen = null; c.st = 3; c.fail = 0; c.part = p; L.commit(p); this.stat.mounts++; this.rev++; this.onCommit?.(s, L, p); this.hand(s); this.settle(s); if (performance.now() - t0 > ms) break; } const d = performance.now() - t0; this.stat.peak = Math.max(this.stat.peak * .99, d); void n; }
  update(dt: number) { const c = this.ctx, F = (c.freeCam ? null : c.player?.pos) ?? c.view.pos; if (dt > 0) { const v = Math.hypot(F[0] - this.lp[0], F[2] - this.lp[2]) / dt; this.speed += ((v > 120 ? 0 : v) - this.speed) * Math.min(1, dt * 4); } this.lp[0] = F[0]; this.lp[1] = F[1]; this.lp[2] = F[2]; this.t -= dt; if (this.t <= 0) { this.t = .2; this.select(); if (this.sites.size) for (const s of this.sites.values()) if (s.lv.size) this.hand(s); } while (this.running < this.maxJobs + (this.urgent ? 2 : 0) && this.queue.length) { const q = this.queue.shift()!; if (q.c.st === 1 || q.c.st === 2 || q.c.busy || q.s.dead) continue; this.start(q.s, q.c); } if (this.mq.length) this.mounting(this.urgent ? 5 : c.time.frame < 60 ? 6 : 1.3); }
  /** Reload changed rooms on a save transition, including props hit before their first physics tick. */
  resetDamage(gone: Iterable<string>) {
    const dirty = new Set<string>(), next: Memory = new Map();
    const mark = (room: string) => dirty.add(room.slice(0, room.lastIndexOf('/')));
    for (const room of this.mem.keys()) mark(room);
    for (const key of gone) {
      if (!key.startsWith('int:')) continue;
      const i = key.lastIndexOf('/'), room = key.slice(4, i), item = Number(key.slice(i + 1));
      if (i < 5 || !Number.isInteger(item) || item < 0) continue;
      mark(room);
      let entries = next.get(room);
      if (!entries) next.set(room, entries = new Map());
      entries.set(item, { gone: true });
    }
    for (const s of this.sites.values()) {
      for (const [li, L] of s.lv) {
        const affected = dirty.has(L.key) ||
          L.doors.some(d => d.broken || d.gone || d.forced || d.leaves.some(l => l.broken)) ||
          L.parts.some(p => p.rooms.some(r => r.things.some(t =>
            t && (t.removed || t.moved || t.falling || t.loose && t.body))));
        if (affected) this.dropLevel(s, li);
      }
      // A room discarded by a collapse is eligible to stream again in a different save.
      for (const cells of s.cells) for (const c of cells ?? []) if (c.fail === 9) c.fail = 0;
    }
    // Unmounting writes the outgoing positions. Only the incoming records belong here.
    this.mem.clear();
    for (const [room, entries] of next) this.mem.set(room, entries);
    this.t = 0;
  }
  // ---------------------------------------------------------------- orders from outside
  pin(s: Site, li: number, secs: number) {
    if (s.dead || li < 0 || li >= s.lays.length) return;
    s.pin.set(li, Math.max(s.pin.get(li) ?? 0, this.ctx.time.now + secs));
  }
  /** resolves when these storeys stand completely */
  async ensure(id: string, levels: number[], secs = 40): Promise<void> { let s = this.site(id); if (!s && this.B()?.fetch) { await this.B().fetch(id); s = this.site(id); } if (!s) return; const t0 = performance.now(); this.orders++; try { for (;;) { if (s.dead) { s = this.site(id); if (!s) return; } let ok = true; for (const li of levels) { if (li < 0 || li >= s.lays.length) continue; this.pin(s, li, secs); const L = s.lays[li]; if (L === null) continue; if (L === undefined || !s.cells[li]!.every(c => c.st === 3 && c.q === 1 && !c.busy && !c.again || c.fail >= 3)) ok = false; } if (ok) { this.hand(s); return; } this.t = 0; if (performance.now() - t0 > 60000) { console.warn('[interiors] ensure timed out', id, levels); return; } await new Promise(r => setTimeout(r, 12)); } } finally { this.orders--; } }
  /** short fingerprint of the damage that touches a unit */
  private sigOf(s: Site, c: Cell, st: any): number { if (!st) return 0; const lay = s.lays[c.li]; if (!lay) return 0; const P = s.plan.levels[c.li]; let h = st.ruin ? 7 : c.li >= st.top ? 9 : 1; const f = lay.f; const R = lay.rooms.filter(r => c.units.includes(r.unit)); const hit = (B: number[]) => R.some(r => B[2] > r.bb.u0 - .35 && B[0] < r.bb.u1 + .35 && B[3] > r.bb.v0 - .35 && B[1] < r.bb.v1 + .35); const bb = (pts: number[][]) => { const o = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of pts) { const u = x * f.c - z * f.s, v = x * f.s + z * f.c; o[0] = Math.min(o[0], u); o[1] = Math.min(o[1], v); o[2] = Math.max(o[2], u); o[3] = Math.max(o[3], v); } return o; }; for (const q of st.holes ?? []) { let B: number[] | null = null; if (q.kind === 'int' && q.level === c.li) { const w = lay.walls[q.wall]; if (!w) continue; let a = 1e9, b = -1e9; for (const p of q.poly) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); } B = w.ax === 0 ? [w.pos, w.from + a, w.pos, w.from + b] : [w.from + a, w.pos, w.from + b, w.pos]; } else if (q.kind === 'ext' && q.level === c.li) { const w = P.walls[q.wall]; if (!w) continue; const L = [0, 0].map((_, k) => { let s1 = k ? -1e9 : 1e9; for (const p of q.poly) s1 = k ? Math.max(s1, p[0]) : Math.min(s1, p[0]); return [w.a[0] + (w.b[0] - w.a[0]) * s1 / w.len, w.a[1] + (w.b[1] - w.a[1]) * s1 / w.len]; }); B = bb(L); } else if ((q.kind === 'slab' || q.kind === 'roof') && (q.level === c.li || q.level === c.li + 1)) B = bb(q.poly); if (!B || !hit(B)) continue; let k = hash32(h, q.poly.length, q.level); for (const p of q.poly) k = hash32(k, Math.round(p[0] * 100), Math.round(p[1] * 100)); h = k; } for (const o in st.doors ?? {}) if (st.doors[o] === 2) h = hash32(h, +o, 3); return h; }
  /** damage: the touched units are built again, old geometry stays until the new one is complete */
  refresh(id: string, levels?: number[]): Promise<void> { const s = this.sites.get(id); if (!s || !s.lv.size) return Promise.resolve(); const st = (this.ctx.destruct as any)?.state?.(id) ?? null; const todo: Cell[] = []; for (const [li, L] of [...s.lv]) { if (levels && !levels.includes(li) && !levels.includes(li + 1)) continue; if (st && (st.ruin || li >= st.top)) { this.dropLevel(s, li); for (const c of s.cells[li] ?? []) c.fail = 9; continue; } void L; for (const c of s.cells[li] ?? []) { if (!c.part && c.st === 0) continue; const g = this.sigOf(s, c, st); if (g === c.sig) continue; c.ver = -1; todo.push(c); } } if (!todo.length) return Promise.resolve(); for (const c of todo) { c.prio = Math.max(c.prio, 92); if (c.st === 2) { this.mq = this.mq.filter(q => q.c !== c); if (c.next) s.lv.get(c.li)?.dropPart(c.next); c.next = null; c.gen = null; c.st = c.part ? 3 : 0; } c.again = true; c.busy = false; this.start(s, c); c.again = false; } return new Promise(res => {
      const done = () => {
        clearTimeout(timer);
        const i = s.wait.indexOf(look); if (i >= 0) s.wait.splice(i, 1);
        res();
      };
      const look = () => {
        if (s.dead || todo.every(c => !c.busy && c.st !== 2 && !c.again || c.fail >= 3)) done();
        else s.wait.push(look);
      };
      const timer = setTimeout(done, 4000);
      look();
    });
  }
}
