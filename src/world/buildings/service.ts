// ctx.buildings: what the rest of the game asks about buildings (docs/runtime/buildings.md §3).
import type { Ctx, Hit, V3Like, WallRef } from '../../core/types';
import { inStreet } from '../../core/firstpack'; import type { CityPass } from './citypass'; import type { NearPass } from './nearpass'; import type { Bld, Stream } from './stream'; import type { NearRT } from './nearrt'; import type { Sign } from '../../gfx/signs'; import { CK } from './ncol'; import { frameDepth, type PlanX } from './plan'; import { openAt } from './shops'; import type { LotWall } from './nlot'; import { strOf } from './zones'; import { pip } from './poly'; import type { GateRef } from './gates';
export interface Entrance { kind: 'main' | 'shop' | 'garage' | 'back' | 'gate'; pos: number[]; /** looking in */ yaw: number; width: number; shop?: number; opening: number; level: number; wall: number }
type Op = PlanX['levels'][0]['walls'][0]['openings'][0]; interface OpAt { li: number; wi: number; o: Op }
export class Buildings { private ops = new WeakMap<PlanX, Map<number, OpAt>>(); private waits = new Map<string, { ver: number; res: () => void }[]>();
  constructor(public ctx: Ctx, public city: CityPass, public stream: Stream, public pass: NearPass | null) { stream.onMount = b => { const w = this.waits.get(b.id); if (!w) return; const k = w.filter(q => { if (q.ver > b.built) return true; q.res(); return false; }); k.length ? this.waits.set(b.id, k) : this.waits.delete(b.id); }; }
  private b(id: string): Bld | null { return this.stream.byId.get(id) ?? this.stream.byId.get(id.split('~')[0]) ?? null; }
  /** record of the building standing on that point */ at(x: number, z: number): any | null { return this.stream.at(x, z)?.rec ?? null; }
  /** record of the building whose body encloses this point: under its roof and inside its outline, with or without rooms in there */
  within(p: V3Like): any | null {
    for (const { rec } of this.stream.around(p, 1)) {
      if (!rec.h || !rec.poly || rec.roof === 'canopy' || rec.use === 'canopy') continue;
      const y = p[1] - (rec.y ?? 0), parts: any[] = rec.parts?.length ? rec.parts : [{ h0: 0, h: rec.h }];
      for (const q of parts) if (y > (q.h0 ?? 0) - .3 && y < (q.h ?? rec.h) - .5 && pip(p[0], p[2], q.poly ? [q.poly] : [rec.poly, ...(rec.holes ?? [])])) return rec;
    }
    return null;
  }
  near(p: V3Like, r: number): any[] { return this.stream.around(p, r).filter(b => !b.rec.site).map(b => b.rec); }
  rec(id: string): any | null { return this.b(id)?.rec ?? null; }
  /** loads the tile when the building is far away */ async fetch(id: string): Promise<any | null> { return (await this.stream.fetch(id))?.rec ?? null; }
  planNow(id: string): PlanX | null { const b = this.b(id); return b ? this.stream.plan(b, id) : null; }
  async plan(id: string): Promise<PlanX | null> { const b = this.b(id) ?? await this.stream.fetch(id); return b ? this.stream.plan(b, id) : null; }
  setInterior(id: string, levels: number[]) { const b = this.b(id); if (b) this.stream.setInterior(b, id, levels); }
  setHidden(id: string, hidden: boolean) { const b = this.b(id); if (b) this.stream.setHidden(b, hidden); else void this.stream.fetch(id).then(q => { if (q) this.stream.setHidden(q, hidden); }); }
  /** new render + collision mesh from ctx.destruct.state(id). Resolves in the frame in which it is mounted */ refresh(id: string, _levels?: number[]): Promise<void> { const b = this.b(id); if (!b) return Promise.resolve(); const st = this.stream; if (!st.rebuild(b)) return Promise.resolve(); return new Promise(res => { const w = this.waits.get(b.id) ?? []; w.push({ ver: b.ver, res }); this.waits.set(b.id, w); setTimeout(res, 2500); }); }
  ready(p: V3Like, r = 40) { return this.stream.ready(p, r); }
  retain(p: V3Like) {
    const point = [p[0], p[1], p[2]];
    this.stream.requests.add(point);
    return () => { this.stream.requests.delete(point); };
  }
  async whenReady(p: V3Like, r = 40, signal?: AbortSignal): Promise<void> {
    const s = this.stream, t = performance.now(), point = [p[0], p[1], p[2]];
    const release = this.retain(point);
    // From the first street nobody sees the far parts of the city. Anywhere else they belong to the picture.
    let f = -1, far = !this.city.left || await inStreet(p); if (!far) this.city.more().then(() => { far = true; }, () => { });
    try {
      while (!signal?.aborted && !(far && s.ready(point, r)) && performance.now() - t < 40000) {
        const n = this.ctx.time.frame;
        if (n === f) s.update(0);
        f = n;
        await new Promise(q => setTimeout(q, 16));
      }
    } finally { release(); }
  }
  /** lettering on the leaves of a door (opening hours). p: the door, because parts of one house may count their openings alike */
  doorSigns(id: string, opening: number, p: V3Like): Sign[] {
    const n = this.b(id)?.near, o: Sign[] = []; if (!n) return o;
    n.m.signs.forEach((s, i) => { if (s.r.door === opening) for (const q of n.signs[i] ?? []) if (Math.hypot(s.p[0] - p[0], s.p[2] - p[2]) < 2.5) o.push(q); });
    return o;
  }
  holdShop(id: string, shop: number) { return this.stream.holdShop(id, shop); }
  isOpen(id: string, shop: number): boolean { const q = this.rec(id)?.shops?.[shop]; return q ? this.stream.waitingFor(id, shop) || openAt(q, this.ctx.env.tod, this.stream.day) : false; }
  lotWalls(id: string): LotWall[] { return this.b(id)?.near?.m.lots ?? []; }
  gates(id: string) { return this.b(id)?.near?.m.gates ?? []; }
  /** garden and driveway gates around a point */ gatesNear(p: V3Like, r = 6): GateRef[] { return this.stream.gates.near(p, r); }
  /** opens or closes a gate (id of gates() / gatesNear()). Without `open` only asks */ gate(id: string, gate: number, open?: boolean, who?: any): boolean { const b = this.b(id), g = b?.near?.m.gates.find(q => q.id === gate); if (!b || !g) return false; if (open !== undefined) this.stream.gates.set(b, gate, open, who); return this.stream.gates.isOpen(b, g); }
  stats() { return { ...this.stream.stats(), chunks: this.pass?.stats.chunks ?? 0, draws: this.pass?.stats.draws ?? 0, drawn: Math.round(this.pass?.stats.tris ?? 0), city: { ...this.city.stats, tris: Math.round(this.city.stats.tris) } }; }
  // ---------------------------------------------------------------- walls
  private op(p: PlanX, id: number): OpAt | null { let m = this.ops.get(p); if (!m) { m = new Map(); for (let li = 0; li < p.levels.length; li++) p.levels[li].walls.forEach((w, wi) => { for (const o of w.openings) m!.set(o.id, { li: p.levels[li].index, wi, o }); }); this.ops.set(p, m); } return m.get(id) ?? null; }
  /** metres along the wall and above its floor */ private sy(p: PlanX, li: number, wi: number, q: ArrayLike<number>): [number, number] { const L = p.levels.find(l => l.index === li) ?? p.levels[li], w = L?.walls[wi]; if (!w) return [0, 0]; const O = p.origin, ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len; return [Math.max(0, Math.min(w.len, (q[0] - O[0] - w.a[0]) * ux + (q[2] - O[2] - w.a[1]) * uz)), q[1] - O[1] - L.y]; }
  wallOf(h: Hit): WallRef & { opening?: number; pane?: number; leaf?: boolean } | null { const u: any = h.user; if (!u) return null; if (u.interiorWall) return u.interiorWall(h); const n = u.near as NearRT | undefined; if (!n?.m || !u.bldg) return null; const pt = h.point; const at = (id: string, li: number, wi: number, kind: WallRef['kind']) => { const p = this.planNow(id); if (!p) return null; const [s, y] = li >= 0 && kind === 'ext' ? this.sy(p, li, wi, pt) : [0, 0]; return { bldg: id, level: li, kind, wall: wi, s, y }; };
    if (u.leaf) { const l = u.leaf; if (l.level < 0) { const r = this.lot(n, (-100 - l.id) >> 3, pt); return r ? { ...r, opening: l.id, leaf: true } : null; } /* a tower on a podium has its own numbers */ const id = n.m.parts[l.part]?.id ?? u.bldg, p = this.planNow(id), a = p && this.op(p, l.id); if (!a) return null; const r = at(id, a.li, a.wi, 'ext'); return r ? { ...r, opening: l.id, leaf: true } : null; }
    const sub = h.sub >>> 0, id = n.m.parts[sub >>> 28]?.id ?? u.bldg; if (u.glass) { const oid = sub & 0xfffff, pane = sub >>> 20 & 255, p = this.planNow(id); if (!p || oid === 0xfffff) return null; const a = this.op(p, oid); if (!a) return null; const r = at(id, a.li, a.wi, 'ext'); return r ? { ...r, opening: oid, pane } : null; }
    const li = (sub >>> 20 & 255) - 1, kind = sub >>> 16 & 15, wi = sub & 65535; switch (kind) { case CK.ext: return at(id, li, wi, 'ext'); case CK.lot: return this.lot(n, wi, pt); case CK.roof: return at(id, li, 0, 'roof'); case CK.ground: return at(id, 0, 0, 'slab'); } return null; }
  private lot(n: NearRT, seg: number, q: ArrayLike<number>): WallRef | null { const w = n.m.lots.find(l => l.seg === seg); if (!w) return null; const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1; return { bldg: n.m.id, level: -1, kind: 'ext', wall: seg, s: Math.max(0, Math.min(len, ((q[0] - w.a[0]) * (w.b[0] - w.a[0]) + (q[2] - w.a[1]) * (w.b[1] - w.a[1])) / len)), y: q[1] - w.y }; }
  wallInfo(ref: WallRef): any | null { if (ref.level < 0) { const w = this.lotWalls(ref.bldg).find(l => l.seg === ref.wall); if (!w) return null; const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), dx = (w.b[0] - w.a[0]) / len, dz = (w.b[1] - w.a[1]) / len; const c = coreOf(w.mat, true); return { o: [w.a[0], w.y, w.a[1]], dir: [dx, dz], n: [-dz, dx], len, h: w.h, thick: w.thick, core: c, outer: { mat: this.ctx.gfx.mats.id(w.mat) }, inner: { mat: this.ctx.gfx.mats.id(w.mat) }, openings: [], fence: w.type }; }
    if (ref.kind !== 'ext') return null; const p = this.planNow(ref.bldg), L = p?.levels.find(l => l.index === ref.level), w = L?.walls[ref.wall]; if (!p || !L || !w) return null; const O = p.origin, dx = (w.b[0] - w.a[0]) / w.len, dz = (w.b[1] - w.a[1]) / w.len, zi = strOf(w)?.find(q => ref.s <= q[1])?.[2] ?? -1, st = (zi < 0 ? p.st : p.zones![zi].st) as any, fin = w.cls === 'P' ? st.party ?? st.wall : ref.level === 0 && zi < 0 ? st.base ?? st.wall : st.wall; const mat = fin?.mat ?? 'plaster_painted', c = fin?.c; return { o: [O[0] + w.a[0], O[1] + L.y, O[2] + w.a[1]], dir: [dx, dz], n: [-dz, dx], len: w.len, h: L.h, thick: w.thick, core: st.fam === 'glass' ? 'concrete' : coreOf(mat, false, st), outer: { mat: this.ctx.gfx.mats.id(mat), tint: c ? [c[0], c[1], c[2]] : undefined }, inner: undefined, openings: w.openings }; }
  /** one pane of glass in the world: centre, orientation (front = local +Z = outside) and size */
  pane(id: string, opening: number, i: number): any | null { const p = this.planNow(id), a = p && this.op(p, opening); if (!p || !a) return null; const L = p.levels.find(l => l.index === a.li)!, w = L.walls[a.wi], o = a.o, [nc, nr] = o.panes ?? [1, 1], f = o.style === 'curtain' ? .03 : o.style === 'shop_glass' ? .025 : .045, W = (o.s1 - o.s0) / nc, H = (o.y1 - o.y0) / nr, cx = i % nc, cy = Math.floor(i / nc); if (cy >= nr) return null; const [d0, d1] = frameDepth(w, o), d = (d0 + d1) / 2, ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len, nx = -uz, nz = ux, s = o.s0 + (cx + .5) * W, y = L.y + o.y0 + (cy + .5) * H, yaw = Math.atan2(nx, nz); const big = W * H > 2.2, st: any = p.st; return { pos: [p.origin[0] + w.a[0] + ux * s - nx * d, p.origin[1] + y, p.origin[2] + w.a[1] + uz * s - nz * d], quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], w: Math.max(.05, W - f * 2), h: Math.max(.05, H - f * 2), thick: big ? .01 : .005, glass: o.type === 'shopfront' || o.style === 'curtain' ? 'tempered' : big ? 'laminated' : 'float', tint: st.glass?.c ?? undefined }; }
  /** where people get in. Positions stand 0.6 m in front of the opening at floor height */
  async entrances(id: string): Promise<Entrance[]> { const p = await this.plan(id); return p ? this.entrancesNow(p) : []; }
  entrancesNow(p: PlanX): Entrance[] { const out: Entrance[] = [], O = p.origin; const L = p.levels[0]; L.walls.forEach((w, wi) => { const ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len, nx = -uz, nz = ux; for (const o of w.openings) { const door = o.type === 'door' || o.type === 'garage' || o.type === 'shopfront' && o.door || o.type === 'passage'; if (!door) continue; const s = (o.s0 + o.s1) / 2; const kind: Entrance['kind'] = o.type === 'garage' ? 'garage' : o.shop !== undefined && o.shop >= 0 ? 'shop' : o.door?.main ? 'main' : 'back'; out.push({ kind, pos: [O[0] + w.a[0] + ux * s + nx * .6, O[1] + L.y, O[2] + w.a[1] + uz * s + nz * .6], yaw: Math.atan2(-nx, -nz), width: o.s1 - o.s0, shop: kind === 'shop' ? o.shop : undefined, opening: o.id, level: L.index, wall: wi }); } }); for (const g of this.gates(p.id)) out.push({ kind: 'gate', pos: [g.p[0] + Math.sin(g.yaw) * .6, g.p[1], g.p[2] + Math.cos(g.yaw) * .6], yaw: g.yaw + Math.PI, width: g.w, opening: g.id, level: -1, wall: (-100 - g.id) >> 3 }); const r = { main: 0, shop: 1, gate: 2, garage: 3, back: 4 }; return out.sort((a, b) => r[a.kind] - r[b.kind]); }
}
const coreOf = (mat: string, lot: boolean, st?: any): string => /adobe/.test(mat) || st?.id === 'quinta' ? 'adobe' : /quincha/.test(mat) ? 'quincha' : /wood|timber|estera/.test(mat) ? 'wood' : /iron|steel|alu|metal/.test(mat) ? 'steel' : /pandereta/.test(mat) ? 'pandereta' : /brick/.test(mat) ? 'brick' : /concrete/.test(mat) ? 'concrete' : lot ? 'brick' : 'brick';
