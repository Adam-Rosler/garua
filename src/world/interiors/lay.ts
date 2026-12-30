// Working state of one storey while rooms are being painted, then: repair → doors → reachability → faces.
import { alignLiftLandings } from './landings';
import { fillPassages, improved } from './circulation';
import { openNecks } from './necks';
import { type P2, type Rect, R, inter, rarea, segIn, bound, pointIn, overlaps, clipRect, area } from './geo'; import { Mosaic, VOID, type Border } from './mosaic'; import { type LC, type Win, type Side } from './lc'; import type { Door, DoorKind, Face, IWall, Layout, Room, Unit, Zone } from './types'; import { rtype, isHall, isWet, isShop, base } from './rooms'; import { Rng } from '../../core/rng';
export interface RS { id: number; type: string; unit: number; parent: number; core: number; fixed: boolean; zones: Zone[]; tag?: any; dead?: boolean; /** cut off from this room (narrow place in the outline) */ from?: number; /** passage with the width of one person */ slim?: boolean }
export interface Link { a: number; b: number; /** Reserve the leaf swing inside this room. */ swingInto?: number; kind?: DoorKind; role?: Door['role']; w?: number; h?: number; /** preferred position along the wall */ at?: number; open?: number; number?: string }
const DW: Record<string, number> = { main: 1.1, unit: .95, inner: .82, wet: .72, core: .92, shop: .9, service: .82, garage: 2.6, balcony: 1.6 };
export class Lay { rooms: RS[] = []; links: Link[] = []; units: Unit[] = []; notes: string[] = []; doors: Door[] = []; walls: IWall[] = []; glass = new Set<string>(); low = new Set<string>(); /** walls that are built slim, because a room is hardly passable beside them */ lean = new Set<string>(); private sweep: { room: number; r: Rect }[] = []; entry: number[] = []; /** what a unit must have, checked after every repair (key = unit) */ care = new Map<number, () => void>();
  constructor(public L: LC, public M: Mosaic, public rng: Rng) { }
  room(type: string, unit = -1, o: Partial<RS> = {}): number { const id = this.rooms.length; this.rooms.push({ id, type, unit, parent: -1, core: -1, fixed: false, zones: [], ...o }); return id; }
  unit(kind: Unit['kind'], use: string, o: Partial<Unit> = {}): number { const id = this.units.length; this.units.push({ id, kind, use, number: '', rooms: [], entry: -1, area: 0, seed: Math.floor(this.rng.next() * 4294967295), style: '', beds: 0, ...o }); return id; }
  link(a: number, b: number, o: Partial<Link> = {}) { if (a >= 0 && b >= 0 && a !== b) this.links.push({ a, b, ...o }); }
  T(i: number) { return this.rooms[i]?.type ?? 'void'; }
  key(a: number, b: number) { return a < b ? a + ',' + b : b + ',' + a; }
  thick(a: number, b: number): number { if (a < 0 || b < 0) return 0; const A = this.rooms[a], B = this.rooms[b]; if (this.lean.has(this.key(a, b))) return .12; if (this.low.has(this.key(a, b))) return .1; if (this.glass.has(this.key(a, b))) return .07; if (A.core >= 0 || B.core >= 0) return A.core >= 0 && B.core >= 0 ? .16 : this.units[(A.core >= 0 ? B : A).unit]?.kind === 'house' ? .13 : .2; if (A.unit !== B.unit) return .16; return .11; }
  private clipLine(b: Border): Border[] { const p: P2 = b.ax === 0 ? [b.pos, b.from] : [b.from, b.pos], q: P2 = b.ax === 0 ? [b.pos, b.to] : [b.to, b.pos]; const l = b.to - b.from; return segIn(this.L.D.pts, p, q).filter(([x, y]) => (y - x) * l > .02).flatMap(([x, y]) => this.free(b.ax, b.pos, b.from + x * l, b.from + y * l, 0)).map(([f, t]) => ({ ...b, from: f, to: t })); }
  borders(a: number, b: number): Border[] { return this.M.borders(a, b).flatMap(x => this.clipLine(x)); }
  /** stairs and lifts open to one side only */
  coreSide(id: number, B: Border[]): Border[] { const r = this.rooms[id]; if (r.core < 0 || r.type === 'shaft') return B; const c = this.L.cores[r.core], s = c.door, ax = s < 2 ? 0 : 1, pos = s === 0 ? c.r.u0 : s === 1 ? c.r.u1 : s === 2 ? c.r.v0 : c.r.v1; return B.filter(b => b.ax === ax && Math.abs(b.pos - pos) < .06); }
  /** every lift and staircase gets its door in the middle of its landing side */
  private coreLinks() { for (const r of this.rooms) { if (r.dead || r.core < 0 || r.type === 'shaft') continue; if (this.links.some(k => k.a === r.id || k.b === r.id)) continue; const c = this.L.cores[r.core], s = c.door; let bi = -1, bl = .9; for (const [n] of this.M.neighbours(r.id)) { if (n < 0 || this.rooms[n].dead || this.rooms[n].core >= 0) continue; const l = this.coreSide(r.id, this.borders(r.id, n)).reduce((m, b) => Math.max(m, b.to - b.from), 0) + (rtype(this.T(n)).pass < 2 ? 1 : 0) - (isWet(this.T(n)) ? 1.5 : 0); if (l > bl) { bl = l; bi = n; } } if (bi < 0) continue; const mid = s < 2 ? (c.r.v0 + c.r.v1) / 2 : (c.r.u0 + c.r.u1) / 2; if (c.kind === 'elevator') this.links.unshift({ a: r.id, b: bi, kind: 'elevator', role: 'core', w: .95, h: 2.1, at: mid }); else this.links.unshift({ a: r.id, b: bi, role: 'core', at: mid }); } }
  // ---------------------------------------------------------------- repair
  private same = (id: number) => (n: number) => n >= 0 && !this.rooms[n].dead && !this.rooms[n].fixed && this.rooms[n].unit === this.rooms[id].unit;
  private best(id: number, ok: (n: number) => boolean): number { let b = -1, bs = 0; for (const [n, l] of this.M.neighbours(id)) { if (n < 0 || !ok(n)) continue; const T = rtype(this.T(n)); const s = l * (T.fam === 'wet' || T.fam === 'core' ? .3 : 1) * (isHall(this.T(n)) ? .7 : 1); if (s > bs) { bs = s; b = n; } } return b; }
  merge(id: number, into: number) { const A = this.rooms[id], B = this.rooms[into]; if (!B.fixed && A.type !== B.type && !isHall(B.type) && !isHall(A.type) && !isShop(B.type) && (isWet(B.type) || !isWet(A.type)) && this.M.areaOf(id) > this.M.areaOf(into) * 1.3) { B.type = A.type; B.tag = A.tag ?? B.tag; } this.M.replace(id, into); this.rooms[id].dead = true; for (const k of this.links) { if (k.a === id) k.a = into; if (k.b === id) k.b = into; } this.links = this.links.filter(k => k.a !== k.b); }
  /** places too narrow for a room but wide enough to walk through: a short one stays part of the room, a long one becomes a passage */
  private neck(cells: number[], r: RS) { const M = this.M, nu = M.nu, left = new Set(cells); while (left.size) { const st = [left.values().next().value as number], c: number[] = []; left.delete(st[0]); while (st.length) { const k = st.pop()!; c.push(k); const i = k % nu; for (const q of [i > 0 ? k - 1 : -1, i < nu - 1 ? k + 1 : -1, k - nu, k + nu]) if (left.has(q)) { left.delete(q); st.push(q); } } let a = 0, u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; const set = new Set(c); const side = [0, 0, 0, 0], own = [0, 0, 0, 0]; for (const k of c) { const i = k % nu, j = (k / nu) | 0; if (M.cov[k] < .02) continue; const p = clipRect(this.L.D.pts, M.cell(i, j)); a += Math.abs(area(p)); for (const [u, v] of p) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].forEach(([x, y], s) => { if (x < 0 || y < 0 || x >= nu || y >= M.nv || set.has(y * nu + x)) return; const q = M.at(x, y); if (q < 0 || !this.rooms[q] || this.rooms[q].dead || this.rooms[q].core >= 0) return; const l = s < 2 ? M.vs[j + 1] - M.vs[j] : M.us[i + 1] - M.us[i]; side[s] += l; if (q === r.id) own[s] += l; }); }
      const du = u1 - u0, dv = v1 - v0, W = .75; if (a < .12 || a < du * dv * .6) continue; const H = own[0] >= W && own[1] >= W, V = own[2] >= W && own[3] >= W; if (H && du <= 1.4 && dv >= .78 || V && dv <= 1.4 && du >= .78 || r.fixed && side.some(x => x >= W)) { for (const k of c) M.put(k, r.id); continue; } if (Math.min(du, dv) < .6 || a < .5 || !side.some(x => x >= .6)) continue; const key = `${u0.toFixed(1)},${v0.toFixed(1)},${u1.toFixed(1)},${v1.toFixed(1)}`; if (this.tried.has(key)) continue; this.tried.add(key); const id = this.room('hall', r.unit, { slim: Math.min(du, dv) < .95 }); for (const k of c) M.put(k, id); } }
  private tried = new Set<string>();
  /** bits that hang on a room only by a narrow gap: they stay if it is this room they lean on, otherwise the neighbour takes them. Returns how many moved */
  private crumbs(r: RS, cells: number[]): number { const M = this.M, nu = M.nu, left = new Set(cells); let n = 0; while (left.size) { const st = [left.values().next().value as number], c: number[] = []; left.delete(st[0]); while (st.length) { const k = st.pop()!, i = k % nu; c.push(k); for (const q of [i > 0 ? k - 1 : -1, i < nu - 1 ? k + 1 : -1, k - nu, k + nu]) if (left.has(q)) { left.delete(q); st.push(q); } } for (const k of c) M.put(k, 30002); const t = this.best(30002, this.same(r.id)); for (const k of c) M.put(k, t >= 0 ? t : VOID); if (t !== r.id) n++; } return n; }
  clean() { const M = this.M; for (let pass = 0; pass < 3; pass++) { let ch = 0; for (const r of this.rooms.slice()) { if (r.dead) continue; if (r.fixed) { if (r.core < 0 && !pass) M.thin(r.id, .62); continue; } const min = Math.min(1.05, rtype(r.type).min * .72); ch += M.thin(r.id, r.slim ? .56 : isHall(r.type) ? .8 : Math.max(.62, min), this.same(r.id), isHall(r.type) ? undefined : c => this.neck(c, r)); const ps = M.parts(r.id, .62); if (!ps.length) { r.dead = true; continue; } const crumbs: number[] = []; for (const c of ps.slice(1)) { let a = 0; for (const k of c) a += rarea(M.cell(k % M.nu, (k / M.nu) | 0)) * M.cov[k]; if (a > 2.4) { ch++; const n = this.room(a > 5 && r.unit >= 0 && this.units[r.unit]?.kind !== 'common' ? 'study' : 'storage', r.unit, { from: r.from ?? r.id }); for (const k of c) M.put(k, n); } else for (const k of c) crumbs.push(k); } if (crumbs.length) ch += this.crumbs(r, crumbs); } if (!ch) break; }
    for (const r of this.rooms) { if (r.dead || r.fixed) continue; const a = M.areaOf(r.id); if (a < .5) { M.replace(r.id, VOID); r.dead = true; continue; } const bb = M.bounds(r.id); const eff = a / Math.max(bb.u1 - bb.u0, bb.v1 - bb.v0, .1); if (eff < (isHall(r.type) ? .55 : isWet(r.type) ? .85 : .95)) { const t = this.best(r.id, n => this.same(r.id)(n) && !isWet(this.T(n))); if (t >= 0) this.merge(r.id, t); else if (a < 2.5) { M.replace(r.id, VOID); r.dead = true; } continue; } if (a < rtype(r.type).min * rtype(r.type).min * .9) { const t = this.best(r.id, this.same(r.id)); if (t >= 0) this.merge(r.id, t); } } }
  // ---------------------------------------------------------------- doors
  private role(a: number, b: number): Door['role'] { const A = this.rooms[a], B = this.rooms[b]; if (A.core >= 0 || B.core >= 0) return 'core'; if (A.unit !== B.unit) return 'unit'; if (isWet(A.type) || isWet(B.type) || base(A.type) === 'closet' || base(B.type) === 'closet') return 'wet'; if (rtype(A.type).fam === 'service' || rtype(B.type).fam === 'service') return 'service'; return 'inner'; }
  place(k: Link, force = false): Door | null { const { a, b } = k; if (this.rooms[a].dead || this.rooms[b].dead) return null; if (!force && this.doors.some(d => d.a === a && d.b === b || d.a === b && d.b === a)) return null; const role = k.role ?? this.role(a, b); const t = this.thick(a, b); const Bs = this.coreSide(b, this.coreSide(a, this.borders(a, b))); if (!Bs.length) return null; const longest = Math.max(...Bs.map(x => x.to - x.from)); const slim = (this.rooms[a].slim || this.rooms[b].slim) && longest < .95; if (slim) k = { ...k, kind: 'open', w: Math.min(.9, longest - .05) }; let w = k.w ?? Math.max(DW[role], role === 'inner' || role === 'service' || role === 'wet' ? Math.min(rtype(this.T(a)).door, rtype(this.T(b)).door) : 0); const need = slim ? .04 : .28; if (longest < w + need) w = Math.min(w, longest - need); if (w < (force || slim ? .56 : .6)) return null; const wide = k.kind === 'arch' || k.kind === 'open'; if (wide && !k.w) w = Math.min(longest - need, 2.6);
    const pa = rtype(this.T(a)).pass, pb = rtype(this.T(b)).pass; let into = pb >= pa ? b : a; if (role === 'unit') into = this.units[this.rooms[a].unit]?.kind === 'common' || this.rooms[a].core >= 0 ? b : a; if (role === 'core') into = this.rooms[a].core >= 0 ? a : b; if (k.swingInto === a || k.swingInto === b) into = k.swingInto; let best: Door | null = null, bs = 1e9;
    for (const B of Bs) { const lo = B.from + need / 2 + w / 2, hi = B.to - need / 2 - w / 2; if (hi < lo - 1e-6) continue; const aLow = B.dir > 0; const cand = [lo, hi, (lo + hi) / 2, lo + (hi - lo) * .25, lo + (hi - lo) * .75]; if (k.at !== undefined) cand.push(Math.max(lo, Math.min(hi, k.at))); const onWell = this.L.wins.filter(x => x.well !== undefined && (x.side < 2 ? 0 : 1) === B.ax && Math.abs(x.mid[B.ax] - B.pos) < .12); for (const c of cand) { if (onWell.some(x => Math.abs(x.mid[1 - B.ax] - c) < (x.w + w) / 2 + .1)) continue; const corner = Math.min(c - lo, hi - c); const hinge: 1 | -1 = c - lo <= hi - c ? -1 : 1; const inHigh = (into === b) === aLow; const sw: Rect = B.ax === 0 ? R(inHigh ? B.pos : B.pos - w, c - w / 2, inHigh ? B.pos + w : B.pos, c + w / 2) : R(c - w / 2, inHigh ? B.pos : B.pos - w, c + w / 2, inHigh ? B.pos + w : B.pos); const ot: Rect = B.ax === 0 ? R(inHigh ? B.pos - .8 : B.pos, c - w / 2, inHigh ? B.pos : B.pos + .8, c + w / 2) : R(c - w / 2, inHigh ? B.pos - .8 : B.pos, c + w / 2, inHigh ? B.pos : B.pos + .8); const o = into === a ? b : a; let s = this.rng.next() * .15; for (const q of this.sweep) { if (q.room === into && overlaps(q.r, sw)) s += 2.5; if (q.room === o && overlaps(q.r, ot)) s += 1.2; } const ia = this.M.areaIn(sw, into) / rarea(sw); if (ia < .93) {
          // A narrow tower can wrap a flat around two sides of one
          // landing. Prefer a full-width swing over the strip between
          // the landing and the façade, even beside another door.
          const shallow = ia < .75 && role === 'unit' && Bs.length > 1 && this.L.plan.rec.accessCore?.includes(this.L.plan.id);
          s += (1 - ia) * (shallow ? 18 : 6);
        } const io = this.M.areaIn(ot, o) / rarea(ot); if (io < .93) s += (1 - io) * 5; if (k.at !== undefined) s += Math.abs(c - k.at) * 1.5; else if (role === 'unit' || wide || role === 'shop' || role === 'main' || k.kind === 'double') s += corner < .3 && hi - lo > .6 ? .5 : 0; else s += corner * .35; for (const x of this.L.wins) if ((x.kind === 'window' || x.kind === 'balcony') && x.mid[0] > sw.u0 - .1 && x.mid[0] < sw.u1 + .1 && x.mid[1] > sw.v0 - .1 && x.mid[1] < sw.v1 + .1) s += 1; if (s < bs) { bs = s; best = { id: 0, wall: -1, ax: B.ax, pos: B.pos, c, w, h: k.h ?? (role === 'unit' || role === 'main' ? 2.1 : 2.06), t, kind: k.kind ?? (role === 'core' ? 'fire' : 'swing'), a: aLow ? a : b, b: aLow ? b : a, hinge, into: inHigh ? 1 : -1, role, number: k.number, open: k.open ?? 0 }; } } }
    if (!best) return null; best.id = this.doors.length; this.doors.push(best); this.joinUp(best.a, best.b); const hi = best.into > 0; const m = best; const sq = (r: number, d: number, high: boolean) => this.sweep.push({ room: r, r: m.ax === 0 ? R(high ? m.pos : m.pos - d, m.c - m.w / 2, high ? m.pos + d : m.pos, m.c + m.w / 2) : R(m.c - m.w / 2, high ? m.pos : m.pos - d, m.c + m.w / 2, high ? m.pos + d : m.pos) }); sq(best.b, hi ? w : .8, true); sq(best.a, hi ? .8 : w, false); return best; }
  private reach(): Set<number> { const adj = this.adj = new Map<number, number[]>(); for (const d of this.doors) this.joinUp(d.a, d.b); void adj; const s = new Set<number>(); this.flood(s, this.entry.filter(e => !this.rooms[e].dead)); return s; }
  /** rooms by the doors between them */ private adj = new Map<number, number[]>();
  private joinUp(a: number, b: number) { if (a < 0 || b < 0) return; for (const [x, y] of [[a, b], [b, a]]) { const l = this.adj.get(x); if (l) l.push(y); else this.adj.set(x, [y]); } }
  private flood(s: Set<number>, from: number[]) { const st: number[] = []; for (const q of from) if (!s.has(q)) { s.add(q); st.push(q); } while (st.length) for (const n of this.adj.get(st.pop()!) ?? []) if (!s.has(n)) { s.add(n); st.push(n); } }
  /** neither window nor door, and small */
  private blind(id: number): boolean { return this.M.areaOf(id) < 14 && !this.rooms.some(r => !r.dead && r.core >= 0 && base(r.type) !== 'shaft' && this.coreSide(r.id, this.borders(r.id, id)).some(b => b.to - b.from > .8)) && !this.L.wins.some(w => this.M.idAt(w.mid[0] + w.n[0] * .3, w.mid[1] + w.n[1] * .3) === id); }
  /** the room of a separate part of the floor one would enter first */
  private gate(g: RS[]): RS { const w = (r: RS) => (this.L.wins.some(x => (x.kind === 'door' || x.kind === 'passage' || x.kind === 'garage') && this.M.idAt(x.mid[0] + x.n[0] * .4, x.mid[1] + x.n[1] * .4) === r.id) ? 90 : 0) + (r.core >= 0 ? base(r.type) === 'stairs' ? 60 : -40 : 0) + (isHall(r.type) ? 14 : /^(living|studio|lobby|landing|corridor|office|openplan|reception)$/.test(base(r.type)) || isShop(r.type) ? 20 : isWet(r.type) ? -30 : 0) + Math.min(12, this.M.areaOf(r.id) * .15); return g.slice().sort((x, y) => w(y) - w(x))[0]; }
  /** second door of a staircase, at the side of its landing: for parts of the floor the landing itself does not touch */
  private lateral(S: Set<number>): boolean { for (const s of this.rooms) { if (s.dead || s.core < 0 || base(s.type) !== 'stairs') continue; const c = this.L.cores[s.core], ax = c.door < 2 ? 0 : 1, W = (ax === 0 ? c.r.v1 - c.r.v0 : c.r.u1 - c.r.u0) - .2, deep = Math.max(.78, Math.min(1.05, W / 2 - .06)); if (deep < .93) continue; const edge = c.door === 0 ? c.r.u0 : c.door === 1 ? c.r.u1 : c.door === 2 ? c.r.v0 : c.r.v1, z0 = c.door % 2 ? edge - deep - .1 : edge + .1, z1 = c.door % 2 ? edge - .1 : edge + deep + .1; for (const n of this.M.neighbours(s.id).keys()) { if (n < 0 || this.rooms[n].dead || this.rooms[n].core >= 0 || S.has(n) === S.has(s.id) || rtype(this.T(n)).pass >= 50) continue; for (const b of this.borders(s.id, n)) { if (b.ax === ax) continue; const lo = Math.max(b.from, z0), hi = Math.min(b.to, z1); if (hi - lo < .9) continue; const w = Math.min(.85, hi - lo - .1), m = (lo + hi) / 2, low = b.dir > 0; if (isWet(this.T(n)) || /^(closet|storage)$/.test(base(this.T(n)))) this.rooms[n].type = 'hall'; const d: Door = { id: this.doors.length, wall: -1, ax: b.ax, pos: b.pos, c: m, w, h: 2.06, t: this.thick(s.id, n), kind: this.units[this.rooms[n].unit]?.kind === 'house' ? 'swing' : 'fire', a: low ? s.id : n, b: low ? n : s.id, hinge: c.door % 2 ? 1 : -1, into: low ? 1 : -1, role: 'core', number: undefined, open: 0 }; this.doors.push(d); this.joinUp(d.a, d.b); this.sweep.push({ room: n, r: d.ax === 0 ? R(low ? d.pos : d.pos - w, m - w / 2, low ? d.pos + w : d.pos, m + w / 2) : R(m - w / 2, low ? d.pos : d.pos - w, m + w / 2, low ? d.pos + w : d.pos) }); this.flood(S, [s.id, n]); return true; } } } return false; }
  private connect(id: number, R0: Set<number>): boolean { const me = this.rooms[id]; const cand: [number, number][] = []; for (const [n, l] of this.M.neighbours(id)) { if (n < 0 || !R0.has(n) || l < (me.slim || this.rooms[n].slim ? .6 : .85)) continue; const T = rtype(this.T(n)); if (T.pass >= 50 && this.rooms[n].core < 0 || this.rooms[n].core >= 0 && base(this.T(n)) !== 'stairs') continue; let s = T.pass; if (this.rooms[n].unit !== me.unit) s += this.units[this.rooms[n].unit]?.kind === 'common' ? 7 : 60; if (this.rooms[n].core >= 0) s += 5; if ((isWet(me.type) || base(me.type) === 'closet') && (this.T(n) === 'bedroom' || this.T(n) === 'master' || this.T(n) === 'kids')) s -= 3.5; if (base(me.type) === 'laundry' && this.T(n) === 'kitchen') s -= 4; cand.push([s - Math.min(2, l) * .3, n]); } cand.sort((x, y) => x[0] - y[0]); for (const [, n] of cand) if (this.place({ a: n, b: id })) return true; for (const [, n] of cand) if (this.place({ a: n, b: id }, true)) return true; return false; }
  // ---------------------------------------------------------------- finish
  /** grid lines along the façades, so that no cell mixes both sides of an outer wall or two parts of the floor */
  private conform() { const { M } = this, P = this.L.D.pts, n = P.length; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], du = q[0] - p[0], dv = q[1] - p[1], ax = Math.abs(dv) > Math.abs(du) ? 0 : 1, off = Math.abs(ax ? dv : du), len = Math.abs(ax ? du : dv); if (len < .5 || off > len * .16) continue; if (off < .004) { if (ax === 0) M.addU(dv > 0 ? Math.max(p[0], q[0]) : Math.min(p[0], q[0])); else M.addV(du > 0 ? Math.min(p[1], q[1]) : Math.max(p[1], q[1])); continue; } const k = Math.min(5, Math.max(1, Math.ceil(off / .34))); for (let s = 0; s <= k; s++) { const u = p[0] + du * s / k, v = p[1] + dv * s / k; if (ax === 0) M.addU(u); else M.addV(v); if (s && s < k) { if (ax === 0) M.addV(v); else M.addU(u); } } } }
  /** a step of floor in front of every staircase, lift and street door that belongs to one room people can walk through */
  private aprons() { const { M, L } = this; const zone = (r: Rect) => { const ids = new Set<number>(); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const q = M.idAt(r.u0 + (r.u1 - r.u0) * (i + .5) / 5, r.v0 + (r.v1 - r.v0) * (j + .5) / 5); if (q >= 0 && this.rooms[q] && !this.rooms[q].dead && this.rooms[q].core < 0) ids.add(q); } let b = -1, bs = 0; for (const q of ids) { const p = rtype(this.T(q)).pass, s = M.areaIn(r, q) * (p < 1.6 ? 3 : p < 10 ? 1 : .15); if (s > bs) { bs = s; b = q; } } if (b < 0) return; let full = 0; for (let j = 0; j < M.nv; j++) { const h = Math.min(r.v1, M.vs[j + 1]) - Math.max(r.v0, M.vs[j]); if (h <= 0) continue; for (let i = 0; i < M.nu; i++) { const w = Math.min(r.u1, M.us[i + 1]) - Math.max(r.u0, M.us[i]); if (w <= 0) continue; const q = M.id[j * M.nu + i]; if (q >= 0 && this.rooms[q] && this.rooms[q].core >= 0) continue; full += w * h * M.cov[j * M.nu + i]; } } if (M.areaIn(r, b) > full * .94) return; const U = this.rooms[b].unit; M.paint(r, b, o => o < 0 || !this.rooms[o].fixed && this.rooms[o].core < 0 && (this.rooms[o].unit === U || this.units[this.rooms[o].unit]?.kind === 'common' || rtype(this.T(o)).fam === 'service')); };
    for (const r of this.rooms) { if (r.dead || r.core < 0 || base(r.type) === 'shaft') continue; const c = L.cores[r.core], s = c.door, m = s < 2 ? (c.r.v0 + c.r.v1) / 2 : (c.r.u0 + c.r.u1) / 2, h = .56, d = .92; zone(s === 0 ? R(c.r.u0 - d, m - h, c.r.u0, m + h) : s === 1 ? R(c.r.u1, m - h, c.r.u1 + d, m + h) : s === 2 ? R(m - h, c.r.v0 - d, m + h, c.r.v0) : R(m - h, c.r.v1, m + h, c.r.v1 + d)); }
    for (const w of L.wins) { if (w.kind !== 'door' && w.kind !== 'passage') continue; const ax: 0 | 1 = w.side < 2 ? 0 : 1, m = w.mid[1 - ax], h = w.w / 2 + .1, p = w.mid[ax], s = w.n[ax] > 0 ? 1 : -1, a = Math.min(p - s * .05, p + s * .95), b = Math.max(p - s * .05, p + s * .95); zone(ax === 0 ? R(a, m - h, b, m + h) : R(m - h, a, m + h, b)); } }
  finish(): Layout { const { L, M } = this; this.conform(); const again0 = new Set<number>(); let guard = 0; for (; guard < 14; guard++) { this.clean(); if (guard < 5) for (const f of this.care.values()) f(); M.slivers(q => !!this.rooms[q] && !this.rooms[q].dead); this.fringe(); this.aprons(); this.doors = []; this.sweep = []; this.coreLinks(); for (const k of this.links) this.place(k); if (!this.entry.some(e => !this.rooms[e].dead)) { const c = this.rooms.filter(r => !r.dead && r.core >= 0 && base(r.type) === 'stairs').map(r => r.id); const big = this.rooms.filter(r => !r.dead).sort((x, y) => M.areaOf(y.id) - M.areaOf(x.id))[0]; this.entry = c.length ? c : big ? [big.id] : []; }
      let again = false; const S = this.reach(); for (let it = 0; it < 4000; it++) { const miss = this.rooms.filter(r => !r.dead && !S.has(r.id) && !(r.core >= 0 && base(r.type) === 'shaft') && r.type !== 'well'); if (!miss.length) break; miss.sort((x, y) => rtype(x.type).pass - rtype(y.type).pass); let ok = false; for (const r of miss) if (this.connect(r.id, S)) { ok = true; this.flood(S, [r.id]); break; } if (ok) continue;
        const blk = miss.find(r => r.core >= 0 && base(r.type) === 'stairs') ?? this.entry.map(e => this.rooms[e]).find(r => r && !r.dead && r.core >= 0 && !this.doors.some(d => d.a === r.id || d.b === r.id)); if (blk && !again0.has(blk.id)) { again0.add(blk.id); /* something without a way through sits in front of a staircase: make it a hall */ let bi = -1, bl = .5; for (const [n] of M.neighbours(blk.id)) { if (n < 0 || this.rooms[n].fixed) continue; const l = this.coreSide(blk.id, this.borders(blk.id, n)).reduce((q, b) => Math.max(q, b.to - b.from), 0); if (l > bl) { bl = l; bi = n; } } if (bi >= 0) { this.rooms[bi].type = 'hall'; this.links = this.links.filter(k => k.a !== bi && k.b !== bi); again = true; break; } }
        // what is left falls into groups; a group no way leads to is a part of the floor of its own (the staircase fills the whole width of the building …)
        const wide = (a: number, b: number) => this.borders(a, b).some(x => x.to - x.from >= .62), left = new Set(miss.map(r => r.id)), groups: { g: RS[]; rim: RS[] }[] = []; while (left.size) { const q0 = left.values().next().value as number; left.delete(q0); const g = [this.rooms[q0]]; for (let i = 0; i < g.length; i++) for (const n of M.neighbours(g[i].id).keys()) if (n >= 0 && left.has(n) && wide(g[i].id, n)) { left.delete(n); g.push(this.rooms[n]); } groups.push({ g, rim: g.filter(r => [...M.neighbours(r.id).keys()].some(n => n >= 0 && S.has(n) && wide(r.id, n))) }); }
        const cut = groups.find(q => !q.rim.length); if (cut) { if (this.lateral(S)) continue; const g = cut.g; if (g.length === 1 && !g[0].fixed && this.blind(g[0].id)) { M.replace(g[0].id, VOID); g[0].dead = true; this.notes.push(`closed ${g[0].type}`); again = true; break; } const e = this.gate(g); this.entry.push(e.id); this.flood(S, [e.id]); this.notes.push(`isolated ${e.type}${g.length > 1 ? ' +' + (g.length - 1) : ''}`); continue; }
        // otherwise the room at the edge of the reachable part gives way: it becomes a piece of the neighbour one can walk through
        const own = (r: RS) => (n: number) => !this.rooms[n].fixed && !this.rooms[n].dead && (this.rooms[n].unit === r.unit || M.areaOf(r.id) < 4); let any = false; for (const { g, rim } of groups) { const r = rim.find(x => !x.fixed && this.best(x.id, n => S.has(n) && own(x)(n)) >= 0) ?? rim.find(x => !x.fixed) ?? g.find(x => !x.fixed); if (!r) { for (const m of g) if (m.core >= 0) { if (m.type === 'elevator') m.type = 'shaft'; else this.notes.push(`core ${m.type} unreachable`); } continue; } const near = this.best(r.id, n => S.has(n) && own(r)(n)), t = near >= 0 ? near : this.best(r.id, own(r)); if (t >= 0) { this.merge(r.id, t); this.notes.push(`merged ${r.type}`); any = true; } else if (M.areaOf(r.id) > 2.5 && !this.blind(r.id)) { this.entry.push(r.id); this.flood(S, [r.id]); this.notes.push(`isolated ${r.type}`); any = any || false; ok = true; } else { M.replace(r.id, VOID); r.dead = true; this.notes.push(`dropped ${r.type}`); any = true; } }
        if (any) { again = true; break; } if (!ok) break; }
      if (!again) break; }
    if (L.li === 0) this.restoreThresholds();
    if (L.lv.kind !== 'roof') this.restoreLandings();
    if (L.cores.some(c => c.kind === 'elevator')) alignLiftLandings(this);
    return openNecks(this, this.extract()); }

  /** rooms of the finished plan → ids of the mosaic, and the state the plan was read from (a repair makes one of its own) */
  ids: number[] = []; last: Lay = this;
  /** the same storey with other cells and doors, as a trial that leaves this one alone */
  trial(m: Mosaic): Lay {
    const next = new Lay({ ...this.L, wins: this.L.wins.map(w => ({ ...w })) }, m, this.rng);
    next.rooms = this.rooms; next.units = this.units.map(u => ({ ...u })); next.doors = this.doors; next.glass = this.glass; next.low = this.low; next.lean = new Set(this.lean); next.notes = this.notes.slice();
    return next;
  }
  read(): Layout { return this.extract(false); }

  /** Mosaic cleanup can discard a shallow strip of floor between a stair
   * and its hall. Only refill empty cells inside the plate. Never cut a
   * shaft, join two private units, or open the back of the stairs. */
  private restoreLandings() {
    const { M, L } = this;
    for (const c of L.cores) {
      if (c.kind !== 'stairs') continue;
      const r = c.r, s = c.door, nx = s === 0 ? -1 : s === 1 ? 1 : 0, nz = s === 2 ? -1 : s === 3 ? 1 : 0;
      // A coarse cell clipped at the facade can leave a strip of solid
      // plaster through a flight. At final resolution reclaim only empty
      // cells inside this staircase when the entire shaft is on the floor.
      const gap = M.areaIn(r, VOID);
      if (gap > .0001 && M.areaIn(r) + gap >= rarea(r) - .0001) {
        const id = M.idAt((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
        if (id >= 0 && L.cores[this.rooms[id].core] === c) M.paint(r, id, VOID);
      }
      const x = nx > 0 ? r.u1 : nx < 0 ? r.u0 : (r.u0 + r.u1) / 2;
      const z = nz > 0 ? r.v1 : nz < 0 ? r.v0 : (r.v0 + r.v1) / 2;
      if (M.idAt(x + nx * .32, z + nz * .32) !== VOID) continue;
      const pt = (d: number, t: number): P2 => [x + nx * d + nz * t, z + nz * d - nx * t];
      const inside = (d: number, t: number) => pointIn(L.D.pts, ...pt(d, t));
      const pass = (id: number) => id >= 0 && !this.rooms[id].dead && this.rooms[id].core < 0 &&
        this.rooms[id].type !== 'well' && M.areaOf(id) > .2;
      if (![.05, .45, .82].every(d => [-.5, 0, .5].every(t => inside(d, t)))) continue;
      let goal = -1, side = 0, depth = 0;
      for (const t of [-1, 1, -1.4, 1.4, -1.7, 1.7]) {
        const id = M.idAt(...pt(.43, t));
        if (!pass(id) || !isHall(this.rooms[id].type) || !inside(.05, t) || !inside(.82, t)) continue;
        goal = id; side = t; depth = .9; break;
      }
      if (goal < 0) for (const d of [.68, .92, 1.18, 1.42]) {
        if (!inside(d, -.5) || !inside(d, .5)) break;
        const id = M.idAt(...pt(d, 0));
        if (pass(id)) { goal = id; depth = d; break; }
      }
      if (goal < 0) continue;
      const a = pt(0, Math.min(-.61, side)), b = pt(depth, Math.max(.61, side));
      M.paint(R(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])), goal, VOID);
    }
  }

  /** Trimming an awkward footprint may have discarded the last strip of floor
   * behind an actual street door. Keep it as circulation space. Do not carve
   * through a stair core, a light well or a lift. */
  private restoreThresholds() {
    const { L, M } = this;
    const live = (id: number) => id >= 0 && this.rooms[id] && !this.rooms[id].dead && M.areaOf(id) > .2;
    const pass = (id: number) => live(id) && this.rooms[id].core < 0 && this.rooms[id].type !== 'well';
    let hall = -1;
    for (const w of L.wins) {
      if (!/^(door|garage|passage)$/.test(w.kind)) continue;
      const [x, z] = w.mid, [nx, nz] = w.n;
      const behind = (d: number) => M.idAt(x + nx * d, z + nz * d);
      // The diagonal end of a partition can intersect the whole path even
      // when each individual sample maps to a valid room. Keep a continuous
      // capsule-width approach to the main door and each shop threshold.
      const centre = behind(.3);
      if (pass(centre) && (w.main || w.kind === 'passage' || w.shop >= 0 || this.units[this.rooms[centre].unit]?.kind === 'shop')) {
        const u = x + nx * .55, v = z + nz * .55, r = .4;
        const safe = [-.06, .03, .3, .55, .84].every(d => [-.33, 0, .33].every(side => {
          const a = x + nx * d + nz * side, b = z + nz * d - nx * side;
          const id = M.idAt(a, b);
          return id === centre || id < 0 && !pointIn(L.D.pts, a, b);
        }));
        if (!safe || w.shop >= 0 && this.units[this.rooms[centre].unit]?.shop !== w.shop) {
          // Use the room with the largest usable apron. A slim hall between
          // this door and a larger lobby should become part of the lobby.
          const ids = [centre, behind(.6), behind(.9)].filter(pass);
          const score = (id: number) => (w.shop >= 0 && this.units[this.rooms[id].unit]?.shop === w.shop ? 100 : 0) +
            (isHall(this.T(id)) ? 2 : 0) + Math.min(M.areaOf(id), 15);
          const target = ids.sort((a, b) => score(b) - score(a))[0];
          const box = R(Math.min(x, u) - r, Math.min(z, v) - r, Math.max(x, u) + r, Math.max(z, v) + r);
          M.paint(box, target, id => id !== target && (id < 0 || pass(id)));
        }
      }
      if (pass(behind(.3)) && pass(behind(.08)) && pass(behind(.55))) continue;
      const next = [.3, .6, .12, .9, 1.2, 1.6, 2].map(behind).find(pass);
      let target = next ?? -1, depth = 1.55;
      // A door at the narrow end of an irregular garage can sit several
      // empty cells from the first usable bay. Extend that bay to the
      // threshold instead of building a short, detached vestibule.
      if (target < 0 && w.main && L.lv.kind === 'parking' && L.plan.rec.routeCore?.[L.plan.id]) {
        for (let t = .15; t <= 4; t += .15) {
          if (![-.31, 0, .31].every(s => pointIn(L.D.pts, x + nx * t + nz * s, z + nz * t - nx * s))) break;
          const id = behind(t);
          if (!live(id)) continue;
          if (pass(id) && this.rooms[id].type === 'parking') { target = id; depth = t + .2; }
          break;
        }
      }
      if (target < 0) {
        if (hall < 0) hall = this.rooms.find(r => pass(r.id) && isHall(r.type))?.id ?? this.room('hall', 0, { slim: true });
        target = hall;
      }
      if (L.area < 16) {
        // On the smallest plots all non-core remnants may have been culled.
        // Coverage and the final polygon clip retain only the actual footprint.
        for (let k = 0; k < M.id.length; ++k) if (M.cov[k] > 1e-5 && !live(M.id[k])) M.put(k, target);
      } else {
        const ax = w.side < 2 ? 0 : 1, p = w.mid[ax], m = w.mid[1 - ax], h = Math.max(.49, w.w / 2);
        const a = p - w.n[ax] * .08, b = p + w.n[ax] * depth, lo = Math.min(a, b), hi = Math.max(a, b);
        M.paint(ax ? R(m - h, lo, m + h, hi) : R(lo, m - h, hi, m + h), target, id => !live(id));
        // When the lobby was missing, its neighbour can still own a few
        // centimetres along the façade. Its partition blocks the door even
        // after the empty cells behind it have been filled.
        if (w.main && behind(.12) === target && behind(.3) === target) {
          const lip = behind(.03);
          if (lip !== target && pass(lip))
            M.paint(R(x - .48, z - .48, x + .48, z + .48), target, lip);
        }
      }
    }
  }
  /** what lies between a room and a façade less than a hand's breadth away (solid, or a leftover of another room because the façade is not quite parallel to the grid) goes to the room: no second wall before windows and doors */
  private fringe() { const { M } = this, P = this.L.D.pts, n = P.length, todo: { r: Rect; id: number; l: number }[] = []; for (let j = 0; j < M.nv; j++) for (let i = 0; i < M.nu; i++) { const k = j * M.nu + i; if (M.id[k] >= 0 && M.cov[k] * (M.us[i + 1] - M.us[i]) * (M.vs[j + 1] - M.vs[j]) < 1e-5) M.put(k, VOID); } const ed: [number, number, number, number][][] = [[], []]; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], du = Math.abs(q[0] - p[0]), dv = Math.abs(q[1] - p[1]); if (du + dv < 1e-6) continue; const ax = dv > du ? 0 : 1; ed[ax].push(p[1 - ax] < q[1 - ax] ? [p[ax], p[1 - ax], q[ax], q[1 - ax]] : [q[ax], q[1 - ax], p[ax], p[1 - ax]]); }
    for (const r of this.rooms) { if (r.dead || r.core >= 0) continue; for (const nb of M.neighbours(r.id).keys()) for (const b of M.borders(r.id, nb)) { const s = b.dir, max = nb < 0 ? .62 : .34; const E = ed[b.ax].filter(e => e[1] < b.to - .01 && e[3] > b.from + .01 && Math.min(e[0] * s, e[2] * s) < b.pos * s + max + .02 && Math.max(e[0] * s, e[2] * s) > b.pos * s + 1e-6); if (!E.length) continue; const len = b.to - b.from, k = Math.max(2, Math.ceil(len / .15)); let on = -1, dm = 0; for (let i = 0; i <= k; i++) { const c = b.from + len * Math.min(.999, Math.max(.001, i / k)); let d = 9; for (const e of E) { if (c < e[1] || c > e[3]) continue; const x = ((e[0] + (e[2] - e[0]) * (c - e[1]) / Math.max(1e-9, e[3] - e[1])) - b.pos) * s; if (x > 1e-6 && x < d) d = x; } const h = Math.min(3e-4, d / 2), p: P2 = b.ax === 0 ? [b.pos + s * h, c] : [c, b.pos + s * h]; const ok = d <= max && pointIn(P, p[0], p[1]); if (ok) { if (on < 0) on = i; dm = Math.max(dm, d); } if ((!ok || i === k) && on >= 0) { const f = b.from + len * on / k, t = b.from + len * (ok ? i : i - 1) / k; if (t - f > .2) { const x0 = Math.min(b.pos, b.pos + s * (dm + .004)), x1 = Math.max(b.pos, b.pos + s * (dm + .004)); todo.push({ r: b.ax === 0 ? R(x0, f, x1, t) : R(f, x0, t, x1), id: r.id, l: t - f }); } on = -1; dm = 0; } } } }
    todo.sort((a, b) => b.l - a.l); const mine = new Set<number>(); for (const t of todo) { M.paint(t.r, t.id, o => o !== t.id && !(o >= 0 && (this.rooms[o].core >= 0 || mine.has(o * 4096 + t.id)))); mine.add(t.id * 4096 + (t.id)); } }
  /** parts [from, to] of a line inside the floor that are not the line of the façade itself (nothing of the floor behind them: there the inner side of the façade is the wall and no other is needed). side 0 looks at both sides */
  private free(ax: 0 | 1, pos: number, c0: number, c1: number, side: 1 | -1 | 0): [number, number][] { const P = this.L.D.pts, at = (c: number, x: number) => pointIn(P, ax === 0 ? x : c, ax === 0 ? c : x), ok = (c: number) => (side < 0 || at(c, pos + .011)) && (side > 0 || at(c, pos - .011)); const len = c1 - c0; if (len < 1e-4) return []; const n = Math.max(2, Math.ceil(len / .12)), out: [number, number][] = []; let on = NaN, pc = NaN, po = false; for (let i = 0; i <= n; i++) { const c = c0 + len * Math.min(1 - .004 / Math.max(.02, len), Math.max(.004 / Math.max(.02, len), i / n)), o = ok(c); const edge = () => { let a = pc, b = c; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (ok(m) === po) a = m; else b = m; } return (a + b) / 2; }; if (i === 0) { if (o) on = c0; } else if (o !== po) { const e = edge(); if (o) on = e; else { if (e - on > .02) out.push([on, e]); on = NaN; } } if (i === n && o && on === on && c1 - on > .004) out.push([on, c1]); pc = c; po = o; } return out; }
  private extract(retry = true): Layout { const { L, M } = this; M.slivers(q => !!this.rooms[q] && !this.rooms[q].dead); const map = new Map<number, number>(); const live = this.rooms.filter(r => !r.dead && M.areaOf(r.id) > .2); live.forEach((r, i) => map.set(r.id, i)); const nu = M.nu, nv = M.nv; const rid = (k: number) => map.get(k) ?? -1;
    // interior walls: every border between two ids
    const walls: IWall[] = []; const pend: { ax: 0 | 1; pos: number; from: number; to: number; a: number; b: number }[] = []; const scan = (ax: 0 | 1) => { const n1 = ax === 0 ? nu : nv, n2 = ax === 0 ? nv : nu; for (let i = 1; i < n1; i++) { let cur: any = null; for (let j = 0; j < n2; j++) { const kl = ax === 0 ? j * nu + i - 1 : (i - 1) * nu + j, kh = ax === 0 ? j * nu + i : i * nu + j; const a = rid(M.id[kl]), b = rid(M.id[kh]); const in_ = M.cov[kl] > .001 || M.cov[kh] > .001; if (a !== b && in_) { const f = ax === 0 ? M.vs[j] : M.us[j], t = ax === 0 ? M.vs[j + 1] : M.us[j + 1]; if (cur && cur.a === a && cur.b === b) cur.to = t; else pend.push(cur = { ax, pos: ax === 0 ? M.us[i] : M.vs[i], from: f, to: t, a, b }); } else cur = null; } } }; scan(0); scan(1);
    const old = this.ids = live.map(r => r.id); for (const p of pend) { const q: P2 = p.ax === 0 ? [p.pos, p.from] : [p.from, p.pos], e: P2 = p.ax === 0 ? [p.pos, p.to] : [p.to, p.pos]; const inD = segIn(L.D.pts, q, e); if (!inD.length) continue; const oa = p.a >= 0 ? old[p.a] : -1, ob = p.b >= 0 ? old[p.b] : -1;  const t = this.thick(oa, ob); const k = this.key(oa, ob); const A = this.rooms[oa], B = this.rooms[ob]; const kind: IWall['kind'] = this.low.has(k) ? 'low' : this.glass.has(k) ? 'glass' : (A?.core >= 0 || B?.core >= 0) ? 'core' : A && B && A.unit === B.unit ? 'part' : 'party'; const l = p.to - p.from; for (const [x, y] of inD) for (const [f, t1] of this.free(p.ax, p.pos, p.from + x * l, p.from + y * l, 0)) walls.push({ i: walls.length, ...p, from: f, to: t1, t, kind }); }
    const wallAt = (ax: 0 | 1, pos: number, c: number, a: number, b: number) => walls.find(w => w.ax === ax && Math.abs(w.pos - pos) < 1e-3 && c > w.from - .01 && c < w.to + .01 && w.a === a && w.b === b);
    // doors
    const doors: Door[] = []; for (const d of this.doors) { const a = rid(d.a), b = rid(d.b); if (a < 0 || b < 0) continue; const w = wallAt(d.ax, d.pos, d.c, a, b); if (!w) continue; doors.push({ ...d, id: doors.length, a, b, wall: w.i, t: w.t }); }
    // rooms
    const rooms: Room[] = live.map((r, i) => { const loops = this.outline(r.id); /* without the parts outside a slanted façade */ const all = this.clear(loops), trim = all.map(c => { const p = clipRect(L.D.pts, c); if (p.length < 3 || Math.abs(area(p)) < 2e-4) return null; let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const [x, y] of p) { u0 = Math.min(u0, x); v0 = Math.min(v0, y); u1 = Math.max(u1, x); v1 = Math.max(v1, y); } return R(Math.max(c.u0, u0), Math.max(c.v0, v0), Math.min(c.u1, u1), Math.min(c.v1, v1)); }).filter((c): c is Rect => !!c); const clear = trim.length ? trim : all; const bb = clear.length ? bound(clear) : R(0, 0, 0, 0); let ar = 0; for (const c of clear) ar += Math.abs(area(clipRect(L.D.pts, c))); return { id: i, type: r.type, unit: r.unit, parent: rid(r.parent), area: ar, bb, clear, h: L.clear, zones: r.zones.map(z => ({ ...z })), wins: [], doors: [], faces: [], core: r.core, tag: r.tag, _l: loops } as any; });
    for (const rm of rooms) { for (const loop of (rm as any)._l as { p: P2[]; nb: number[] }[]) { const n = loop.p.length; for (let i = 0; i < n; i++) { const p = loop.p[i], q = loop.p[(i + 1) % n]; if (loop.nb[i] === -9) continue; const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 1e-3) continue; const ax: 0 | 1 = Math.abs(q[0] - p[0]) < Math.abs(q[1] - p[1]) ? 0 : 1; const nb = rid(loop.nb[i]); const inside = segIn(L.D.pts, p, q); const o = (1 - ax) as 0 | 1, up = q[o] > p[o]; for (const [s0, e0] of inside) { if ((e0 - s0) * len < .004) continue; const f0 = p[o] + (q[o] - p[o]) * s0, f1 = p[o] + (q[o] - p[o]) * e0; for (const [g0, g1] of this.free(ax, (loop as any).line[i], Math.min(f0, f1), Math.max(f0, f1), (ax === 0 ? up : !up) ? 1 : -1)) { const a: P2 = [p[0], p[1]], b: P2 = [p[0], p[1]]; a[o] = up ? g0 : g1; b[o] = up ? g1 : g0; const line = (loop as any).line[i] as number; const mid = (a[o] + b[o]) / 2; const high = ax === 0 ? q[1] < p[1] : q[0] > p[0]; const lo = high ? nb : rm.id, hi = high ? rm.id : nb; const w = wallAt(ax, line, mid, lo, hi) ?? walls.find(w => w.ax === ax && Math.abs(w.pos - line) < 1e-3 && mid > w.from - .2 && mid < w.to + .2 && (w.a === rm.id || w.b === rm.id)); rm.faces.push({ wall: w ? w.i : 32767, a, b, s0: a[o], s1: b[o] }); } } } } delete (rm as any)._l; }
    // exterior faces: pieces of the inner outline inside each room
    const D = L.D; for (let i = 0; i < D.pts.length; i++) { const tg = D.tag[i]; if (tg < 0) continue; const p = D.pts[i], q = D.pts[(i + 1) % D.pts.length]; const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < .01) continue; const nx = -(q[1] - p[1]) / len * .012, ny = (q[0] - p[0]) / len * .012; const W = L.walls[tg]; for (const rm of rooms) { if (Math.min(p[0], q[0]) > rm.bb.u1 || Math.max(p[0], q[0]) < rm.bb.u0 || Math.min(p[1], q[1]) > rm.bb.v1 || Math.max(p[1], q[1]) < rm.bb.v0) continue; const iv: [number, number][] = []; for (const c of rm.clear) { let t0 = 0, t1 = 1; const cl = (o: number, d: number, lo: number, hi: number) => { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; return; } let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }; cl(p[0] + nx, q[0] - p[0], c.u0, c.u1); cl(p[1] + ny, q[1] - p[1], c.v0, c.v1); if (t1 - t0 > 1e-4) iv.push([t0, t1]); } if (!iv.length) continue; iv.sort((x, y) => x[0] - y[0]); const mg: [number, number][] = [iv[0].slice() as any]; for (const x of iv.slice(1)) { const l = mg[mg.length - 1]; if (x[0] < l[1] + .02 / len) l[1] = Math.max(l[1], x[1]); else mg.push(x.slice() as any); } for (const [s, e] of mg) { const a: P2 = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s], b: P2 = [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e]; const sp = (x: P2) => (x[0] - W.ia[0]) * W.d[0] + (x[1] - W.ia[1]) * W.d[1]; rm.faces.push({ wall: -1 - tg, a, b, s0: sp(a), s1: sp(b) }); } } }
    // windows and façade doors
    const wins = L.wins; for (const w of wins) { let r = -1; for (const d of [.3, .6, .12]) { const k = M.idAt(w.mid[0] + w.n[0] * d, w.mid[1] + w.n[1] * d); r = rid(k); if (r >= 0) break; } if (r < 0) continue; if (w.well !== undefined) { const ax: 0 | 1 = w.side < 2 ? 0 : 1; const iw = walls.find(q => q.ax === ax && Math.abs(q.pos - w.mid[ax]) < .02 && w.mid[1 - ax] > q.from && w.mid[1 - ax] < q.to && (q.a === r || q.b === r)); if (!iw) continue; w.iw = iw.i; w.well = iw.a === r ? iw.b : iw.a; } rooms[r].wins.push(w); if (w.kind === 'door' || w.kind === 'garage' || w.kind === 'passage' || w.kind === 'balcony') { const ax: 0 | 1 = w.side < 2 ? 0 : 1; const role: Door['role'] = w.kind === 'garage' ? 'garage' : w.kind === 'balcony' ? 'balcony' : w.main ? 'main' : 'shop'; const st = w.o.door; doors.push({ id: doors.length, wall: -1 - w.wall, ax, pos: w.mid[ax], c: w.mid[1 - ax], w: w.w, h: w.y1 - Math.max(0, w.y0), t: L.walls[w.wall].t, kind: w.kind === 'passage' || w.o.style === 'shop_roll' ? 'open' : w.kind === 'garage' ? (st?.swing === 'roll' ? 'roll' : 'shutter') : w.kind === 'balcony' ? 'balcony' : (st?.leafs ?? 1) > 1 ? 'glass2' : 'entry', a: w.side % 2 ? r : -1, b: w.side % 2 ? -1 : r, hinge: -1, into: w.side % 2 ? -1 : 1, win: w, role, open: 0 }); } }
    // A room merge late in the repair loop can remove the wall that an earlier
    // link used. Re-check the actual exported doors, never a provisional entrance.
    const incomplete = this.connectFinal(rooms, walls, doors);
    if (retry && incomplete) {
      const filled = fillPassages(M, L.D.pts, rooms, this.units, old, incomplete);
      if (filled) {
        // Use a separate extraction. A partial strip without a real opening
        // must not change room IDs, doors, windows or collision geometry.
        const next = this.trial(filled), alt = next.extract(false);
        if (alt.rooms.length === rooms.length && improved(alt, incomplete, L)) { this.last = next; return alt; }
      }
    }
    for (const d of doors) {
      if (d.a >= 0) rooms[d.a].doors.push(d.id);
      if (d.b >= 0) rooms[d.b].doors.push(d.id);
      if (d.role === 'core' && !d.win) {
        const r = rooms[d.a].type === 'elevator' ? rooms[d.a] : rooms[d.b].type === 'elevator' ? rooms[d.b] : undefined;
        if (r) {
          // The ordinary connectivity repair can supply a fire door.
          // Only the lift controller can guard a floorless opening.
          const b = L.cores[r.core].r, w = walls[d.wall];
          const mid = d.ax ? (b.u0 + b.u1) / 2 : (b.v0 + b.v1) / 2;
          if (d.kind !== 'elevator' || Math.abs(mid - d.c) >= .11) {
            const h = Math.min(.39, (w.to - w.from) / 2);
            d.c = Math.max(w.from + h, Math.min(w.to - h, mid));
            d.w = Math.min(.95, 2 * Math.min(d.c - w.from, w.to - d.c) - .07);
            d.h = 2.1;
            d.kind = 'elevator';
          }
        }
      }
    }
    for (const u of this.units) { u.rooms = rooms.filter(r => r.unit === u.id).map(r => r.id); u.area = u.rooms.reduce((s, r) => s + rooms[r].area, 0); u.beds = u.rooms.filter(r => /^(bedroom|master|kids)$/.test(rooms[r].type)).length; const e = doors.find(d => (d.role === 'unit' || d.role === 'main' || d.role === 'shop') && (rooms[d.a]?.unit === u.id || rooms[d.b]?.unit === u.id)); u.entry = e ? e.id : -1; if (e && e.role === 'unit' && !e.number) e.number = u.number; }
    return { bldg: L.plan.id, level: L.lv.index, kind: L.lv.kind, use: L.lv.use, f: L.f, y: L.lv.y, h: L.lv.h, slab: L.lv.slab, clear: L.clear, D, rooms, walls, doors, units: this.units, notes: this.notes, seed: L.seed, wins, low: L.low, high: L.high }; }
  private connectFinal(rooms: Room[], walls: IWall[], doors: Door[]) {
    if (this.L.lv.kind === 'roof' || rooms.length < 2) return;
    const reached = new Set<number>();
    if (this.L.li === 0) {
      for (const d of doors) if (d.win && d.role !== 'balcony') reached.add(Math.max(d.a, d.b));
    } else {
      // A flight that starts at a setback needs a door from the lower
      // staircase or its hall. Nobody can arrive up that flight yet.
      for (const r of rooms) if (r.type === 'stairs' && this.L.cores[r.core]?.c.from < this.L.li) reached.add(r.id);
    }
    if (!reached.size) return;
    const blocked = (r: Room) => r.type === 'well' || r.type === 'shaft';
    const adj = rooms.map(() => [] as number[]);
    for (const d of doors) if (d.a >= 0 && d.b >= 0) { adj[d.a].push(d.b); adj[d.b].push(d.a); }
    const flood = (i: number) => {
      const stack = [i];
      while (stack.length) for (const n of adj[stack.pop()!]) if (!reached.has(n)) { reached.add(n); stack.push(n); }
    };
    for (const i of reached) flood(i);
    while (rooms.some(r => !blocked(r) && !reached.has(r.id))) {
      let candidate: Door | undefined, score = -Infinity;
      for (const w of walls) {
        if (w.a < 0 || w.b < 0 || reached.has(w.a) === reached.has(w.b) || w.kind === 'low') continue;
        const a = rooms[w.a], b = rooms[w.b], A = this.units[a.unit], B = this.units[b.unit];
        if (blocked(a) || blocked(b) || a.core >= 0 && b.core >= 0) continue;
        const core = a.core >= 0 ? a : b.core >= 0 ? b : null;
        if (core) {
          const c = this.L.cores[core.core];
          if (!c || (c.door < 2 ? 0 : 1) !== w.ax || (c.door % 2 === 1) !== (core === a)) continue;
          if (core.type === 'elevator' && reached.has(core.id)) continue;
        }
        const unit = a.unit !== b.unit && !core;
        if (unit && A?.kind !== 'common' && B?.kind !== 'common' &&
            /^(flat|hotel|house)$/.test(A?.kind) && /^(flat|hotel|house)$/.test(B?.kind)) continue;
        const length = w.to - w.from, lift = core?.type === 'elevator';
        // An open arch within one unit needs no jambs or swinging leaf.
        // Keep a full capsule clear even on the narrowest connection.
        const arch = !unit && !core && length < .76;
        if (length < (lift ? 1.16 : arch ? .66 : .76)) continue;
        const width = lift ? 1.12 : Math.min(.92, length - (arch ? .035 : .10));
        const step = Math.max(0, (length - width) / 2 - .07);
        for (const offset of [0, -.5, .5, -1, 1]) {
          const m = (w.from + w.to) / 2 + step * offset;
          if (doors.some(d => d.wall === w.i && Math.abs(d.c - m) < (d.w + width) / 2 + .05)) continue;
          const clear = (r: Room, side: number) => {
            const at = w.pos + side * (w.t / 2 + .36);
            return [-.28, 0, .28].every(delta => {
              const x = w.ax ? m + delta : at, z = w.ax ? at : m + delta;
              return pointIn(this.L.D.pts, x, z) && r.clear.some(q => x >= q.u0 && x <= q.u1 && z >= q.v0 && z <= q.v1);
            });
          };
          if (!clear(a, -1) || !clear(b, 1)) continue;
          const value = Math.min(3, length) - Math.abs(offset) - (unit ? 5 : 0) -
            (isWet(a.type) || isWet(b.type) ? 8 : 0) + (isHall(a.type) || isHall(b.type) ? 2 : 0);
          if (value <= score) break;
          score = value;
          candidate = { id: doors.length, wall: w.i, ax: w.ax, pos: w.pos, c: m, w: width, h: lift ? 2.2 : 2.08,
            t: w.t, kind: lift ? 'elevator' : unit && length >= 1 ? 'swing' : 'open', a: w.a, b: w.b,
            hinge: -1, into: A?.kind === 'common' ? 1 : -1, role: core ? 'core' : unit ? 'unit' : 'inner', open: 0 };
          break;
        }
      }
      if (!candidate) return reached;
      const id = reached.has(candidate.a) ? candidate.b : candidate.a;
      reached.add(id); flood(id); doors.push(candidate);
    }
  }
  /** contour of a room, inset by half the wall thickness, room on the left. nb[i] = neighbour id behind edge i (-1 solid), line[i] = centre line of that wall */
  private outline(id: number): { p: P2[]; nb: number[]; line: number[] }[] { const M = this.M, nu = M.nu, nv = M.nv; interface E { i0: number; j0: number; i1: number; j1: number; d: number; nb: number; used?: boolean } const es: E[] = []; const from = new Map<number, E[]>(); const ad = (i0: number, j0: number, i1: number, j1: number, d: number, nb: number) => { const e = { i0, j0, i1, j1, d, nb }; es.push(e); const k = j0 * 4096 + i0; let l = from.get(k); if (!l) from.set(k, l = []); l.push(e); }; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (M.id[j * nu + i] !== id) continue; const n = (a: number, b: number) => { const q = M.at(a, b); return q >= 0 && this.rooms[q]?.dead ? VOID : q; }; if (n(i, j - 1) !== id) ad(i, j, i + 1, j, 0, n(i, j - 1)); if (n(i + 1, j) !== id) ad(i + 1, j, i + 1, j + 1, 1, n(i + 1, j)); if (n(i, j + 1) !== id) ad(i + 1, j + 1, i, j + 1, 2, n(i, j + 1)); if (n(i - 1, j) !== id) ad(i, j + 1, i, j, 3, n(i - 1, j)); }
    const out: { p: P2[]; nb: number[]; line: number[] }[] = []; for (const s of es) { if (s.used) continue; const loop: E[] = []; let e: E | undefined = s; while (e && !e.used) { e.used = true; loop.push(e); const c: E[] = (from.get(e.j1 * 4096 + e.i1) ?? []).filter(x => !x.used); const d: number = e.d; e = c.length > 1 ? c.sort((x, y) => ((d - x.d + 5) % 4) - ((d - y.d + 5) % 4))[0] : c[0]; } if (loop.length < 4) continue; const seg: { d: number; nb: number; line: number; off: number; end: number }[] = []; for (const x of loop) { const hor = x.d % 2 === 0; const line = hor ? M.vs[x.j0] : M.us[x.i0]; const end = hor ? M.us[x.i1] : M.vs[x.j1]; const l = seg[seg.length - 1]; if (l && l.d === x.d && l.nb === x.nb && Math.abs(l.line - line) < 1e-6) { l.end = end; continue; } const off = this.thick(id, x.nb) / 2; seg.push({ d: x.d, nb: x.nb, line, off, end }); } if (seg.length > 1) { const f = seg[0], l = seg[seg.length - 1]; if (f.d === l.d && f.nb === l.nb && Math.abs(f.line - l.line) < 1e-6) { seg.shift(); seg[seg.length - 1].end = f.end; } } const sgn = [1, -1, -1, 1]; const ln = (s: typeof seg[0]) => s.line + s.off * sgn[s.d]; const p: P2[] = [], nb: number[] = [], line: number[] = []; const m = seg.length; for (let i = 0; i < m; i++) { const a = seg[(i + m - 1) % m], b = seg[i]; if (a.d % 2 !== b.d % 2) { p.push(b.d % 2 === 0 ? [ln(a), ln(b)] : [ln(b), ln(a)]); nb.push(b.nb); line.push(b.line); } else { const c = a.end; if (Math.abs(ln(a) - ln(b)) > 1e-6) { p.push(b.d % 2 === 0 ? [c, ln(a)] : [ln(a), c]); nb.push(a.nb); line.push(a.line); } p.push(b.d % 2 === 0 ? [c, ln(b)] : [ln(b), c]); nb.push(b.nb); line.push(b.line); } } out.push({ p, nb, line }); } return out; }
  private clear(loops: { p: P2[] }[]): Rect[] { const us = [...new Set(loops.flatMap(l => l.p.map(x => +x[0].toFixed(5))))].sort((a, b) => a - b), vs = [...new Set(loops.flatMap(l => l.p.map(x => +x[1].toFixed(5))))].sort((a, b) => a - b); const nu = us.length - 1, nv = vs.length - 1; if (nu < 1 || nv < 1) return []; const on = new Uint8Array(nu * nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2; let c = false; for (const l of loops) if (pointIn(l.p, u, v)) c = !c; on[j * nu + i] = c ? 1 : 0; } const out: Rect[] = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (!on[j * nu + i]) continue; let i1 = i; while (i1 + 1 < nu && on[j * nu + i1 + 1]) i1++; let j1 = j; grow: while (j1 + 1 < nv) { for (let x = i; x <= i1; x++) if (!on[(j1 + 1) * nu + x]) break grow; j1++; } for (let y = j; y <= j1; y++) for (let x = i; x <= i1; x++) on[y * nu + x] = 0; out.push(R(us[i], vs[j], us[i1 + 1], vs[j1 + 1])); } return out; }
}
export type { Side }; void inter;
