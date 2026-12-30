// Things that run into the city: cars through shopfronts and garden walls, heavy props into partitions, bodies through panes.
// physics asks during the step whether a static thing gives way (breaker); the damage itself is applied after the step.
import type { Ctx, Entity, Hit, V3Like } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Debris, Batch } from './debris';
import { due, type Due, type Fore, type HitOut, type Panel, type Panels } from './panels';

/** something flat to run into: a wall or the closed opening in it. x along it, y up, z outwards */
export interface Flat { local(p: V3Like, o?: number[]): number[]; world(x: number, y: number, z: number, o?: number[]): number[]; dirIn(d: V3Like, o?: number[]): number[] }
/** where the middle of the striker meets it, half size of the striker seen from there */
export interface Foot { s: number; y: number; rx: number; ry: number }
/** what closes an opening: doors, gates, shutters, glazed fronts */
export interface Barrier { key: string; f: Flat; /** its front lies so far behind the face of the wall */ off: number; thick: number; /** mostly glass: below the strength of the frame only panes break */ glazed?: boolean; gone(): boolean; /** kJ it takes to get through, N·s that costs a striker of mass m at speed v */ toll(q: Foot, m: number, v: number): { need: number; dp: number }; strike(q: Foot, dir: number[], E: number, v: number, by: Entity | null, due?: Due): HitOut; foretell(q: Foot, dir: number[], E: number, v: number, by: Entity | null): Fore | null }
export interface RamHost { panels: Panels; debris: Debris; /** doors, gates, shutters, fronts under a hit */ barrier?(h: Hit, m: number): Barrier | null; /** a pane was hit by something solid (J = energy, v = m/s, r = size) */ pane?(h: Hit, dir: number[], J: number, v: number, r: number, by: Entity | null): boolean; /** N·s a pane can take from a mass m, −1 = not a pane */ paneLimit?(h: Hit, m: number): number; /** fixed props: N·s they can take from a mass m at speed v (Infinity = solid). The host remembers the blow and carries it out after the step */ prop?(e: Entity, m: number, v: number, dir: number[], point: number[], by: Entity | null): number; /** the same for a standing piece of a broken prop */ piece?(b: Batch, i: number, m: number, v: number, dir: number[], point: number[], by: Entity | null): number; /** cups, bottles, vases that knock against something */ fragile?(e: Entity, J: number, v: number, dir: number[], point: number[], other: Entity | null): void }
interface Ram { p?: Panel; bar?: Barrier; s: number; y: number; rx: number; ry: number; E: number; v: number; dir: number[]; point: number[]; by: Entity | null; t: number; pass?: boolean }
/** a wall that will be broken in a moment: the car is seen coming */
interface Plan { f: Flat; /** front and back of it, m outwards from the face of the wall */ z0: number; z1: number; gone(): boolean; mov: number; key: string; /** where on the wall */ s: number; /** seconds until contact */ t: number; age: number; /** kJ it takes, N·s it costs */ need: number; dp: number; dir: number[]; /** nose in front of the centre */ half: number; side: number; fore: Fore; /** set as soon as nothing can stop it any more */ due: Due | null; show(): void; e: Entity; hit: boolean }
const V = [0, 0, 0], P0 = [0, 0, 0], Q0 = [0, 0, 0, 1];

export class Rams {
  private due: Ram[] = []; private last = new Map<string, { t: number; r: number }>(); private now = 0; private plans: Plan[] = []; private odd = 0; private near: Entity[] = [];
  constructor(private ctx: Ctx, private h: RamHost) { }
  /** A save load cancels predicted arrivals and their contact callbacks. */
  clear() {
    // Release waiters. Their panels and panes are invalidated by the same load.
    for (const q of this.plans) q.due?.land();
    this.plans.length = 0;
    this.due.length = 0;
    this.near.length = 0;
    this.last.clear();
  }
  init() { const P = this.ctx.physics as any; if (!P?.breaker) return; P.breaker((c: any) => this.ask(c), 90); P.onContact((c: any) => this.after(c), 120); P.onContact((c: any) => { const a = c.sa === PS.glass, b = c.sb === PS.glass; if (a || b || c.sa === PS.ceramic || c.sb === PS.ceramic) this.onGlass(c); }, .5); }
  /** half size of the striker seen from the wall and where its centre meets it */
  private footprint(p: Flat, body: number, e: Entity | null, point: number[], dir: number[]) {
    const l = p.local(point), d = p.dirIn(dir), P = this.ctx.physics as any; const v = e as any; if (e?.kind === 'vehicle' && v.spec?.dims) {
      const [w, hh, len] = v.spec.dims as number[]; P.poseNow(body, P0, Q0); const fx = 2 * (Q0[0] * Q0[2] + Q0[3] * Q0[1]), fz = 1 - 2 * (Q0[0] ** 2 + Q0[1] ** 2); const F = p.dirIn([fx, 0, fz]), S = p.dirIn([fz, 0, -fx]); const wide = Math.abs(S[0]) * w / 2 + Math.abs(F[0]) * Math.min(len, 2.4) / 2; const mid = p.local([e.pos[0], (e.pos[1] as number), e.pos[2]]); const k = Math.abs(d[2]) > .15 ? (l[2] - mid[2]) / d[2] : 0;
      const nose = v.type === 'bus' || v.type === 'truck' || v.type === 'van' ? .86 : v.type === 'moto' || v.type === 'bicycle' ? .8 : .62; return { s: Math.abs(k) < len * 1.2 ? mid[0] + d[0] * k : l[0], y: mid[1] + hh * nose / 2 + .06, rx: Math.max(.35, wide * 1.03), ry: Math.max(.35, hh * nose / 2 + .06) };
    }
    const b = P.bounds(body); const r = b ? Math.max(.08, Math.min(1.2, (b.max[0] - b.min[0] + b.max[1] - b.min[1] + b.max[2] - b.min[2]) / 6)) : .2; return { s: l[0], y: l[1], rx: r, ry: r };
  }
  private who(c: any) { const P = this.ctx.physics as any, sa = P.motionOf(c.a) === 'static'; const fix = sa ? c.a : c.b, mov = sa ? c.b : c.a; const n = c.normal, g = sa ? -1 : 1; return { fix, mov, dir: [n[0] * g, n[1] * g, n[2] * g], user: P.userOf(fix), sub: sa ? c.subA : c.subB, surf: sa ? c.sa : c.sb, e: sa ? c.eb : c.ea, m: sa ? c.mb : c.ma, fe: sa ? c.ea : c.eb }; }
  /** N·s the static partner can take (Infinity = solid) */
  private ask(c: any): number {
    const w = this.who(c), u = w.user, P = this.ctx.physics as any; const v = c.speed, m = isFinite(w.m) ? w.m : 50, J = m * v; if (u?.world) return Infinity;
    if (u?.debris) { const b = u.debris as Batch; if (u.piece !== undefined && b.stands(u.piece)) { if (J < 60) return Infinity; P.vel(w.mov, V); const sp = Math.hypot(V[0], V[1], V[2]); return this.h.piece?.(b, u.piece, m, Math.max(v, sp * .8), sp > 1 ? V.map(x => x / sp) : w.dir, c.point.slice(), w.e) ?? Infinity; } return Math.min(J * .12, 260); } // a frozen heap: it scatters
    if (J > 40 && (u?.near || u?.front || u?.pane || u?.door?.exterior)) { const r = this.closed(c, w, m, v); if (r !== undefined) return r; }
    if (w.surf === PS.glass) { const pl = this.h.paneLimit?.(this.hitOf(c, w), m) ?? -1; if (pl >= 0) return J > pl ? pl : Infinity; }
    if (w.fe?.kind === 'prop') { if (J < 100) return Infinity; P.vel(w.mov, V); const sp = Math.hypot(V[0], V[1], V[2]); return this.h.prop?.(w.fe, m, Math.max(v, sp * .8), sp > 1 ? V.map(x => x / sp) : w.dir, c.point.slice(), w.e) ?? Infinity; }
    if (J < 260) return Infinity;
    if (Math.abs(w.dir[1]) > .72 && !(m > 3000)) return Infinity; // nobody falls through a floor because a car lands on it
    const ref = this.h.panels.refOf(this.hitOf(c, w)); if (!ref) return Infinity; const key = `${ref.bldg}|${ref.level}|${ref.kind}|${ref.wall}`, prev = this.last.get(key + w.mov); for (const q of this.plans) if (q.key === key && q.mov === w.mov && (q.due || q.t < .15)) { q.hit = true; return Math.max(1, q.dp); } if (prev && this.now - prev.t < .25) return prev.r;
    const p = this.h.panels.get(ref); if (!p) return Infinity; P.vel(w.mov, V); const sp = Math.hypot(V[0], V[1], V[2]); const dir = sp > 1 ? V.map(x => x / sp) : w.dir; const f = this.footprint(p, w.mov, w.e, c.point, dir); const cut = Math.max(v, sp * Math.abs(p.dirIn(dir)[2])), E = .5 * m * cut * cut / 1000 * .6; if (E < .15) return Infinity;
    const r = p.wall.resist(f), need = r.E * .82; if (E < need || r.area < f.rx * f.ry * .6) { this.last.set(key + w.mov, { t: this.now, r: Infinity }); if (E > need * .12 || E > 1.5) this.due.push({ p, ...f, E, v: cut, dir, point: c.point.slice(), by: w.e, t: this.now }); return Infinity; }
    const dp = this.toll(p, r.area, need, cut, m); this.due.push({ p, ...f, E: Math.min(E, need * 1.12 + 2), v: cut, dir, point: c.point.slice(), by: w.e, t: this.now, pass: true }); this.last.set(key + w.mov, { t: this.now, r: Math.max(1, dp) }); return Math.max(1, dp);
  }
  /** door, gate, shutter or front in the way. undefined = none, or only its glass is in danger */
  private closed(c: any, w: ReturnType<Rams['who']>, m: number, v: number): number | undefined {
    const P = this.ctx.physics as any, b = this.h.barrier?.(this.hitOf(c, w), m); if (!b) return undefined; const key = b.key + w.mov, prev = this.last.get(key); for (const q of this.plans) if (q.key === b.key && q.mov === w.mov && (q.due || q.t < .15)) { q.hit = true; return Math.max(1, q.dp); } if (prev && this.now - prev.t < .25) return prev.r;
    P.vel(w.mov, V); const sp = Math.hypot(V[0], V[1], V[2]), dir = sp > 1 ? V.map(x => x / sp) : w.dir, f = this.footprint(b.f, w.mov, w.e, c.point, dir), cut = Math.max(v, sp * Math.abs(b.f.dirIn(dir)[2])), E = .5 * m * cut * cut / 1000 * .6, { need, dp } = b.toll(f, m, cut);
    if (E < need) { if (b.glazed) return undefined; this.last.set(key, { t: this.now, r: Infinity }); if (E > need * .1) this.due.push({ bar: b, ...f, E, v: cut, dir, point: c.point.slice(), by: w.e, t: this.now }); return Infinity; }
    this.due.push({ bar: b, ...f, E, v: cut, dir, point: c.point.slice(), by: w.e, t: this.now, pass: true }); this.last.set(key, { t: this.now, r: Math.max(1, dp) }); return Math.max(1, dp);
  }
  /** momentum a wall takes: energy for breaking it, then the masonry that is carried along */
  private toll(p: Panel, area: number, need: number, v: number, m: number) { const left = Math.sqrt(Math.max(0, v * v - 2 * need * 1000 / (.6 * m))), md = area * p.def.thick * p.wall.R.dens; return m * (v - left * m / (m + .55 * md)); }
  /** Fast vehicles on their way into a wall they will go through: hole and pieces are computed on a copy of the wall, for nothing if the driver still turns away. Without that the car would be metres inside before the wall opens */
  private foresee() {
    const P = this.ctx.physics as any, W = this.h.panels, lead = Math.min(.7, (W.ms * 1.4 + W.wait) / 1000 + .06); for (const e of this.ctx.ents.near(this.ctx.view.pos, 70, 'vehicle', this.near) as any[]) {
      const id = e.body as number, D = e.spec?.dims as number[] | undefined; if (!id || !D || !P.has?.(id)) continue; P.vel(id, V); const sp = Math.hypot(V[0], V[2]), m = P.mass(id); if (sp < 6 || !isFinite(m)) continue; const d = [V[0] / sp, 0, V[2] / sp]; P.poseNow(id, P0, Q0); const fx = 2 * (Q0[0] * Q0[2] + Q0[3] * Q0[1]), fz = 1 - 2 * (Q0[0] ** 2 + Q0[1] ** 2), a = Math.abs(d[0] * fx + d[2] * fz), b = Math.sqrt(Math.max(0, 1 - a * a)), half = a * D[2] / 2 + b * D[0] / 2, wide = (a * D[0] + b * D[2]) * .38; const c = [P0[0], e.pos[1] + Math.min(.7, D[1] * .4), P0[2]];
      for (const u of [0, -wide, wide]) {
        const o = [c[0] - d[2] * u, c[1], c[2] + d[0] * u], far = half + sp * lead + .05, h = P.raycast(o, d, far, LAYER.world) as Hit | null, g = this.h.barrier ? P.raycast(o, d, h ? h.dist : far, LAYER.glass) as Hit | null : null;
        const x = g && Math.abs(g.normal[1]) < .5 ? g : h && (h.user?.leaf || h.user?.front) ? h : null, bar = x && this.h.barrier!(x, m); if (x && bar) { this.expect(bar, x, id, e, d, sp, m, half, c); continue; }
        if (!h || Math.abs(h.normal[1]) > .5 || h.user?.world || h.user?.debris || h.surface === PS.glass) continue; const ref = W.refOf(h); if (!ref || ref.kind === 'slab' || ref.kind === 'roof') continue; const key = `${ref.bldg}|${ref.level}|${ref.kind}|${ref.wall}`, prev = this.last.get(key + id); if (prev && this.now - prev.t < .5 || this.plans.some(q => q.key === key && q.mov === id)) continue;
        const p = W.get(ref); if (!p || p.busy) continue; const f = this.footprint(p, id, e, Array.from(h.point), d), n = Math.abs(p.dirIn(d)[2]); if (n < .35) continue; const cut = sp * n, E = .5 * m * cut * cut / 1000 * .6, r = p.wall.resist(f), need = r.E * .82; if (E < need * 1.12 || r.area < f.rx * f.ry * .6) continue;
        const fore = W.foretell({ ...p.ref, s: f.s, y: f.y }, p.world(f.s, f.y, 0), d, Math.min(E, need * 1.12 + 2) / .6, { r: f.rx, ry: f.ry, type: 'impact', speed: cut, box: true, source: e, pass: true }); if (fore) this.plans.push({ f: p, z0: 0, z1: -p.def.thick, gone: () => p.dead, mov: id, key, s: f.s, t: Math.max(0, (h.dist - half) / sp), age: 0, need, dp: this.toll(p, r.area, need, cut, m), dir: d, half, side: p.local(c)[2] > -p.def.thick / 2 ? 1 : -1, fore, due: null, show: () => { }, e, hit: false });
      }
    }
  }
  private expect(b: Barrier, h: Hit, id: number, e: any, d: number[], sp: number, m: number, half: number, c: number[]) {
    const prev = this.last.get(b.key + id); if (prev && this.now - prev.t < .5 || this.plans.some(q => q.key === b.key && q.mov === id) || b.gone()) return; const f = this.footprint(b.f, id, e, Array.from(h.point), d), n = Math.abs(b.f.dirIn(d)[2]); if (n < .35) return; const cut = sp * n, E = .5 * m * cut * cut / 1000 * .6, { need, dp } = b.toll(f, m, cut); if (E < need * 1.12) return;
    const fore = b.foretell(f, d, E, cut, e); if (fore) this.plans.push({ f: b.f, z0: -b.off, z1: -b.off - b.thick, gone: () => b.gone(), mov: id, key: b.key, s: f.s, t: Math.max(0, (h.dist - half) / sp), age: 0, need, dp, dir: d, half, side: b.f.local(c)[2] > -b.off - b.thick / 2 ? 1 : -1, fore, due: null, show: () => { }, e, hit: false });
  }
  /** follows the announced cars: too slow or turned away → forgotten; nothing can stop it any more → the builders cut the wall; contact → everything flies */
  private meet(dt: number) {
    const P = this.ctx.physics as any, W = this.h.panels; for (let i = this.plans.length - 1; i >= 0; i--) {
      const q = this.plans[i], p = q.f, there = !!P.has?.(q.mov); q.t -= dt; q.age += dt; if (there) { P.poseNow(q.mov, P0, Q0); P.vel(q.mov, V); } const l = p.local([P0[0] + q.dir[0] * q.half, P0[1] + .5, P0[2] + q.dir[2] * q.half]), gap = q.side * (l[2] - (q.side > 0 ? q.z0 : q.z1));
      if (!q.due) {
        const d = p.dirIn(V), v = -q.side * d[2]; if (!there || q.gone() || (!q.hit && (v < 3 || q.age > 1.5 || .3 * P.mass(q.mov) * v * v / 1000 < q.need || Math.abs(l[0] + d[0] / v * gap - q.s) > .35))) { this.plans.splice(i, 1); continue; }
        q.t = q.hit ? 0 : gap / v; if (!q.hit && q.t * 1000 > W.wait + 12) continue; q.due = due(); q.show = q.fore.deal(q.due).show ?? q.show; this.last.set(q.key + q.mov, { t: this.now + Math.max(0, q.t), r: Math.max(1, q.dp) });
      }
      if (!q.hit && q.t <= 0) { if (gap < -.05 && there) { P.impulse(q.mov, q.dir.map(v => -v * q.dp)); (q.e as any).damage?.({ amount: Math.min(40, q.dp / 260), type: 'impact', point: p.world(l[0], Math.max(.4, l[1]), l[2]), dir: q.dir.map(v => -v), impulse: q.dp, source: null }); q.hit = true; } else if (q.t < -.15) q.hit = true; }
      if (q.hit) { this.plans.splice(i, 1); q.due.land(); q.show(); }
    }
  }
  private after(c: any) {
    const w = this.who(c), u = w.user; if (u?.debris && (c.broke || c.impulse > 900)) { this.scatter(u.debris, c.point, w.m, c.speed); return; }
  }
  private hitOf(c: any, w: ReturnType<Rams['who']>): Hit { return { point: c.point, normal: c.normal, body: w.fix, sub: w.sub, user: w.user, dist: 0, surface: w.surf, entity: w.fe } as Hit; }
  private onGlass(c: any) { for (const [e, sf, o, g] of [[c.ea, c.sa, c.eb, -1], [c.eb, c.sb, c.ea, 1]]) if (e?.kind === 'prop' && (sf === PS.glass || sf === PS.ceramic)) this.h.fragile?.(e, c.impulse, c.speed, [c.normal[0] * g, c.normal[1] * g, c.normal[2] * g], c.point, o ?? null); if (c.impulse < 1.5) return; const w = this.who(c); if (w.surf !== PS.glass || w.surf === undefined) return; const u = this.ctx.physics as any, m = isFinite(w.m) ? Math.min(w.m, 600) : 1, b = u.bounds?.(w.mov), r = b ? Math.max(.02, Math.min(.9, Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) * .22)) : .05; const own = (w.user as any)?.debris; if (own) return; this.h.pane?.(this.hitOf(c, w), w.dir, .5 * m * c.speed * c.speed, c.speed, r, w.e); }
  private scatter(b: Batch, at: number[], m: number, v: number) { if (b.tag?.cliff !== undefined) return; this.h.debris.thaw(b, at, 1.6 + Math.min(1.5, v * .1), (_i, p, o) => { const k = Math.min(3, v * .25); o[0] = (p[0] - at[0]) * k; o[1] = Math.random() * k * .5; o[2] = (p[2] - at[2]) * k; return true; }); }
  /** after the physics step */
  flush(dt: number) {
    this.now += dt; if (this.plans.length) this.meet(dt); if (this.odd++ & 1) this.foresee(); if (!this.due.length) return; const D = this.due.splice(0); const seen = new Set<Panel | string>(); for (const r of D.sort((a, b) => b.E - a.E)) { const k = r.p ?? r.bar!.key; if (seen.has(k)) continue; seen.add(k); if (r.bar) { r.bar.strike(r, r.dir, r.E, r.v, r.by); continue; } if (r.p) this.h.panels.hit({ ...r.p.ref, s: r.s, y: r.y }, r.p.world(r.s, r.y, 0), r.dir, r.E / .6, { r: r.rx, ry: r.ry, type: 'impact', speed: r.v, box: true, source: r.by, pass: r.pass }); }
    if (this.last.size > 200) this.last.clear();
  }
}
export const GLASS = LAYER.glass;
