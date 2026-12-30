// Broken walls and floors of the city: one Panel per damaged wall, the state object the builders read, and the pipeline
// blow → damage model (main thread, < 1 ms) → worker (hole outline, dressing, pieces, collision) → builders cut → pieces fly.
import type { Ctx, Entity, Hit, Hole, V3Like, WallRef } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Chunk } from '../gfx/scene';
import type { Batch, Debris } from './debris';
import type { FragBatch, WallJob, WallOut } from './destruct.jobs';
import type { Blow } from './wallgeo';
import { RECIPES, Wall, runs, unruns, seedOf, type Change, type CoreKind, type Finish, type PanelDef, type WallState } from './wall';
import type { Poly } from './geom';
import type { WallRec } from './memory';
import { first } from './mats';

/** what buildings / interiors answer to wallInfo(ref); `clip`, `h` etc. as in docs/runtime/destruct.md */
export interface WallInfo { o: number[]; dir: number[]; n: number[]; len: number; h: number; thick: number; core?: CoreKind; outer?: Finish; inner?: Finish; openings?: any[]; /** borders without neighbour: 1 left 2 right 4 bottom 8 top */ free?: number; clay?: number[]; clip?: Poly[] }
export interface HoleX extends Hole { full?: boolean }
export interface BldState { v: number; holes: HoleX[]; glass: Record<number, number>; doors: Record<number, number>; top: number; ruin: boolean }
export interface HitOpt { /** radius or half size of the striker, m */ r?: number; ry?: number; type?: 'bullet' | 'melee' | 'impact' | 'explosion' | 'fire' | 'fall'; source?: Entity | null; /** speed of the striker, m/s */ speed?: number; box?: boolean; quiet?: boolean; /** the striker has enough energy to pass */ pass?: boolean; /** the striker is still on its way */ due?: Due }
export interface HitOut { /** kJ the wall took */ used: number; area: number; /** something is open where the blow landed */ through: boolean; broke: boolean; /** dust, sound and events of a blow that was announced */ show?: () => void }
/** a blow that may come: hole, pieces and collision are computed on a copy of the wall. deal() carries it out (from scratch if the wall was hit by something else meanwhile); simply forget it if the blow does not come */
export interface Fore { deal(d: Due): HitOut }
/** a blow that is still on its way: the builders cut the wall already, everything one can see waits for the contact */
export interface Due { hit: Promise<void>; /** contact */ land(): void; landed: boolean }
export const due = (): Due => { let go!: () => void; const d: Due = { hit: new Promise(r => go = r), land: () => { d.landed = true; go(); }, landed: false }; return d; };

export class Panel {
  q: number[]; wall: Wall; chunk: Chunk | null = null; body = 0; holes: HoleX[] = []; busy = false; /** counts the changes of the wall */ turn = 0; /** finished work for the next change */ ready: { turn: number; job: WallJob; out: Promise<WallOut | null> } | null = null; pend: { core: number[]; fin: number[]; blow: BlowX } | null = null; light: number[][] = [[0, 0, 1], [0, 0, .3]]; /** openings of the builder by id */ ops = new Map<number, any>(); shown = 0; far = false; /** the wall it belongs to is gone */ dead = false;
  constructor(public key: string, public ref: WallRef, public info: WallInfo, public def: PanelDef, st?: WallState | null) {
    this.wall = new Wall(def, st); for (const o of info.openings ?? []) this.ops.set(o.id, o);
    this.q = ref.kind === 'slab' || ref.kind === 'roof' ? [-Math.SQRT1_2, 0, 0, Math.SQRT1_2] : (a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)])(Math.atan2(-info.dir[1], info.dir[0]));
  }
  get flat() { return this.ref.kind === 'slab' || this.ref.kind === 'roof'; }
  /** world → panel [s, y, depth along the normal] */
  local(p: V3Like, o: number[] = [0, 0, 0]) { const i = this.info, x = p[0] - i.o[0], y = p[1] - i.o[1], z = p[2] - i.o[2]; if (this.flat) { o[0] = x; o[1] = -z; o[2] = y; } else { o[0] = x * i.dir[0] + z * i.dir[1]; o[1] = y; o[2] = x * i.n[0] + z * i.n[1]; } return o; }
  dirIn(d: V3Like, o: number[] = [0, 0, 0]) { const i = this.info; if (this.flat) { o[0] = d[0]; o[1] = -d[2]; o[2] = d[1]; } else { o[0] = d[0] * i.dir[0] + d[2] * i.dir[1]; o[1] = d[1]; o[2] = d[0] * i.n[0] + d[2] * i.n[1]; } return o; }
  world(s: number, y: number, z: number, o: number[] = [0, 0, 0]) { const i = this.info; if (this.flat) { o[0] = i.o[0] + s; o[1] = i.o[1] + z; o[2] = i.o[2] - y; } else { o[0] = i.o[0] + i.dir[0] * s + i.n[0] * z; o[1] = i.o[1] + y; o[2] = i.o[2] + i.dir[1] * s + i.n[1] * z; } return o; }
  dirOut(x: number, y: number, z: number, o: number[] = [0, 0, 0]) { const i = this.info; if (this.flat) { o[0] = x; o[1] = z; o[2] = -y; } else { o[0] = i.dir[0] * x + i.n[0] * z; o[1] = y; o[2] = i.dir[1] * x + i.n[1] * z; } return o; }
}
export interface BlowX extends Blow { /** half size of the striker */ rx?: number; ry?: number; speed?: number; /** blast scale (kJ/m² at 1 m) and distance of the charge */ A?: number; d?: number; owner?: Entity | null; due?: Due }
export class Bld { v = 0; panels = new Map<string, Panel>(); glass: Record<number, number> = {}; doors: Record<number, number> = {}; top = 1e9; ruin = false; cache: BldState | null = null; levels = new Set<number>(); /** openings lost */ dead = new Set<number>(); /** whole walls that went with a piece of the building */ cuts: HoleX[] = []; /** gates that are gone: where their gap is in the garden wall, s0 s1 y1 */ gaps: Record<number, number[]> = {}; /** fronts that lost only some bays: x0 y0 x1 y1 of what is gone */ fronts: Record<number, number[]> = {}; /** damage from the savegame, until somebody comes near: key, wall state, holes */ later: { k: string; s: WallState; h: HoleX[] }[] = []; constructor(public id: string) { } touch() { this.v++; this.cache = null; } }

const DUST: Partial<Record<CoreKind, number[]>> = { brick: [.60, .51, .43], pandereta: [.61, .50, .41], block: [.60, .59, .56], concrete: [.60, .58, .55], slab: [.60, .58, .54], adobe: [.55, .47, .37], quincha: [.56, .49, .40], drywall: [.84, .83, .80], wood: [.50, .43, .33], steel: [.35, .34, .33] };
export const dustOf = (c: CoreKind) => DUST[c] ?? [.5, .47, .43];
/** ms a builder may take until the pieces go on without it */ const LIMIT = 800; const keyOf0 = (r: { level: number; kind: string; wall: number }) => `${r.level}|${r.kind}|${r.wall}`;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
export const keyOf = (r: { bldg: string; level: number; kind: string; wall: number }) => `${r.bldg}|${r.level}|${r.kind}|${r.wall}`;

export class Panels {
  b = new Map<string, Bld>(); private dirty = new Map<string, Set<number>>(); private waiters = new Map<string, (() => void)[]>(); jobs = 0; /** running means: our worker job, the answer of the builders (ms) */ ms = 100; wait = 60; /** hook of the structure module */ onChange: ((p: Panel, ch: Change, blow: BlowX) => void) | null = null; /** hook of the glass module: an opening lost its wall */ onOpening: ((p: Panel, opening: any, blow: BlowX) => void) | null = null; private t = 0;
  constructor(private ctx: Ctx, private debris: Debris) { }
  bld(id: string): Bld { let b = this.b.get(id); if (!b) this.b.set(id, b = new Bld(id)); return b; }
  state(id: string): BldState | null {
    const b = this.b.get(id); if (!b || !b.v) return null; if (b.cache) return b.cache; const holes: HoleX[] = []; for (const p of b.panels.values()) if (p.ref.level < b.top) for (const h of p.holes) holes.push(h); for (const h of b.cuts) if (h.level < b.top) holes.push(h); for (const q of b.later) for (const h of q.h) if (h.level < b.top) holes.push(h);
    return b.cache = { v: b.v, holes, glass: b.glass, doors: b.doors, top: b.top, ruin: b.ruin };
  }
  /** wall under a physics hit: our own dressing first, then the builders */
  refOf(h: Hit | null | undefined): WallRef | null {
    if (!h) return null; const own = h.user?.dx as Panel | undefined; if (own) { const l = own.local(h.point); return { ...own.ref, s: l[0], y: l[1] }; }
    const c = this.ctx as any; try { return c.interiors?.wallOf?.(h) ?? c.buildings?.wallOf?.(h) ?? null; } catch (e) { console.warn('[destruct] wallOf', e); return null; }
  }
  get(ref: WallRef, make = true): Panel | null {
    const key = keyOf(ref), b = this.b.get(ref.bldg); const ex = b?.panels.get(key); if (ex || !make) return ex ?? null; const i = this.info(ref); if (!i || !(i.len > .05) || !(i.h > .05)) return null;
    const core = (i.core && RECIPES[i.core] ? i.core : ref.kind === 'slab' || ref.kind === 'roof' ? 'slab' : ref.kind === 'int' ? i.thick < .11 ? 'drywall' : 'pandereta' : 'brick') as CoreKind;
    const out = i.outer?.mat ? i.outer : { mat: first('plaster_medium') }, inn = i.inner?.mat ? i.inner : { mat: first('plaster_fine') };
    const def: PanelDef = { key, seed: seedOf(key), len: i.len, h: i.h, thick: Math.max(core === 'steel' ? .001 : .02, i.thick), core, voids: (i.openings ?? []).map((o: any) => [Math.max(0, o.s0), Math.max(0, o.y0), Math.min(i.len, o.s1), Math.min(i.h, o.y1), o.id]), free: i.free ?? (ref.level < 0 ? 8 : 0), out: { mat: out.mat, tint: out.tint ? Array.from(out.tint) : null }, inn: { mat: inn.mat, tint: inn.tint ? Array.from(inn.tint) : null }, clay: i.clay, clip: i.clip ?? null };
    const own = this.bld(ref.bldg), was = own.later.findIndex(q => q.k === key), old = was >= 0 ? own.later.splice(was, 1)[0] : null; const p = new Panel(key, { bldg: ref.bldg, level: ref.level, kind: ref.kind, wall: ref.wall, s: 0, y: 0 }, i, def, old?.s); if (old) { p.holes = old.h; p.far = true; this.lights(p); } own.panels.set(key, p); return p;
  }
  private info(ref: WallRef): WallInfo | null { const i = this.ask(ref); return i && ref.level < 0 && ref.kind === 'ext' ? { ...i, openings: this.gates(ref, i) } : i; }
  /** gates are openings of a garden wall, also when their leaves are gone */
  private gates(ref: WallRef, i: WallInfo): any[] { const o: any[] = [], add = (id: number, s0: number, s1: number, y1: number) => { if (s1 > .05 && s0 < i.len - .05) o.push({ id, type: 'gate', s0: Math.max(0, s0), s1: Math.min(i.len, s1), y0: 0, y1 }); }; for (const g of (this.ctx as any).buildings?.gates?.(ref.bldg) ?? []) { if (-100 - g.id >> 3 !== ref.wall) continue; const q = this.span(g, i); add(g.id, q[0], q[1], q[2]); } const G = this.b.get(ref.bldg)?.gaps; for (const k in G) if (-100 - +k >> 3 === ref.wall && !o.some(q => q.id === +k)) add(+k, G[+k][0], G[+k][1], G[+k][2]); return o; }
  private span(g: any, i: WallInfo): number[] { const s = (g.p[0] - i.o[0]) * i.dir[0] + (g.p[2] - i.o[2]) * i.dir[1], top = g.p[1] + g.h - i.o[1]; return [s - g.w / 2, s + g.w / 2, top < i.h - .12 ? top : i.h].map(v => +v.toFixed(3)); }
  /** a gate is about to go: remembers its gap */
  gap(bldg: string, id: number) { const c = (this.ctx as any).buildings, g = c?.gates?.(bldg).find((q: any) => q.id === id), i = g && c.wallInfo?.({ bldg, level: -1, kind: 'ext', wall: -100 - id >> 3, s: 0, y: 0 }); if (i) this.bld(bldg).gaps[id] = this.span(g, i); }
  /** light for pieces of a wall: the brighter one of its two sides */
  lit(p: Panel | null): [number, number, number] { if (!p) return [0, 0, 1]; this.lights(p); const [a, b] = p.light; return [Math.max(a[0], b[0]) || 0, Math.max(a[1], b[1]) || 0, Math.max(a[2], b[2])]; }
  private ask(ref: WallRef): WallInfo | null { const c = this.ctx as any; const L = ref.kind === 'int' || ref.kind === 'slab' ? [c.interiors, c.buildings] : [c.buildings, c.interiors]; for (const s of L) { try { const i = s?.wallInfo?.(ref); if (i) return i; } catch (e) { console.warn('[destruct] wallInfo', e); } } return this.derive(ref); }
  /** panel geometry from the building plan alone */
  private derive(ref: WallRef): WallInfo | null {
    const c = this.ctx as any, plan = c.buildings?.planNow?.(ref.bldg); if (!plan || ref.level < 0) return null; const L = plan.levels?.find((l: any) => l.index === ref.level) ?? plan.levels?.[ref.level]; if (!L) return null; const O = plan.origin;
    if (ref.kind === 'ext') { const w = L.walls[ref.wall]; if (!w) return null; const tall = plan.levels.length > 7; return { o: [O[0] + w.a[0], O[1] + L.y, O[2] + w.a[1]], dir: [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len], n: [w.n[0], w.n[1]], len: w.len, h: L.h, thick: w.thick, core: tall && !w.openings.length ? 'concrete' : 'brick', openings: w.openings }; }
    if (ref.kind === 'slab' || ref.kind === 'roof') { const R = L.rings as number[][][]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of R[0]) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } const clip = R.map(r => r.map(p => [p[0] - x0, z1 - p[1]])); for (const k of plan.cores ?? []) if (k.from < ref.level && k.to >= ref.level) { const s = Math.sin(k.yaw), q = Math.cos(k.yaw); clip.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const u = a * k.w / 2, v = b * k.d / 2; return [k.x + u * q + v * s - x0, z1 - (k.z - u * s + v * q)]; })); } return { o: [O[0] + x0, O[1] + L.y, O[2] + z1], dir: [1, 0], n: [0, 0], len: x1 - x0, h: z1 - z0, thick: L.slab || .2, core: 'slab', clip }; }
    return null;
  }

  // ---------------------------------------------------------------- blows
  /** a solid striker. point/dir in the world, kJ = energy that reaches the wall */
  hit(ref: WallRef, point: V3Like, dir: V3Like, kJ: number, o: HitOpt = {}): HitOut {
    const p = this.get(ref); if (!p) return { used: 0, area: 0, through: false, broke: false }; const { blow, how } = this.blowOf(p, point, dir, kJ, o), ch = p.wall.strike(how), broke = this.changed(p, ch, blow, o.quiet || !!o.due);
    return { used: ch.used, area: ch.area, through: this.open(p, blow.s, blow.y), broke, ...(o.due ? { show: () => this.show(p, ch, blow) } : {}) };
  }
  private blowOf(p: Panel, point: V3Like, dir: V3Like, kJ: number, o: HitOpt) {
    const l = p.local(point), d = p.dirIn(dir), R = p.wall.R, bullet = o.type === 'bullet', s = Math.min(p.def.len, Math.max(0, l[0])), y = Math.min(p.def.h, Math.max(0, l[1])); if (d[2] === 0) d[2] = l[2] > -p.def.thick / 2 ? -1e-3 : 1e-3;
    const blow: BlowX = { s, y, dir: d, E: kJ, kind: bullet ? 'bullet' : o.type === 'melee' ? 'melee' : 'impact', rx: o.r ?? (bullet ? .012 : .06), ry: o.ry ?? o.r ?? (bullet ? .012 : .06), speed: o.speed, owner: o.source, due: o.due };
    return { blow, how: { s, y, E: kJ * (bullet ? R.bullet : o.type === 'melee' ? .55 : o.type === 'impact' && (o.r ?? 0) > .3 ? .6 : .8), rx: blow.rx!, ry: blow.ry!, box: o.box, grow: o.box ? 1.32 : 1.35, through: o.pass } };
  }
  /** prepares a blow without changing anything (see Fore). null: the wall is busy or would hold */
  foretell(ref: WallRef, point: V3Like, dir: V3Like, kJ: number, o: HitOpt): Fore | null {
    const p = this.get(ref); if (!p || p.busy || p.pend) return null; const { blow, how } = this.blowOf(p, point, dir, kJ, o), w = new Wall(p.def, p.wall.state()), ch = w.strike(how); if (!ch.core.length) return null;
    const turn = p.turn, job = this.jobOf(p, w, ch.core, ch.fin === ch.core ? [] : ch.fin, blow), out = this.send(job); return { deal: due => { if (p.turn === turn && !p.busy && !p.pend) p.ready = { turn: turn + 1, job, out }; return this.hit(ref, point, dir, kJ, { ...o, due }); } };
  }
  /** a pressure wave; point = the charge */
  blast(ref: WallRef, point: V3Like, A: number, occl?: (s: number, y: number) => number, owner?: Entity | null): HitOut {
    const p = this.get(ref); if (!p) return { used: 0, area: 0, through: false, broke: false }; const l = p.local(point), t = p.def.thick, side = l[2] > -t / 2 ? 1 : -1, d = side > 0 ? l[2] : -t - l[2]; const ch = p.wall.blast({ s: l[0], y: l[1], d: Math.max(.05, d), A, occl }); const blow: BlowX = { s: l[0], y: l[1], dir: [0, 0, -side], E: A, kind: 'explosion', A, d: Math.max(.05, d), owner }; const broke = this.changed(p, ch, blow); return { used: ch.used, area: ch.area, through: ch.area > .1, broke };
  }
  /** takes everything inside a polygon out (scripts, collapse) */
  cut(ref: WallRef, poly: Poly, blow?: Partial<BlowX>): boolean { const p = this.get(ref); if (!p) return false; const ch = p.wall.cut(poly); let x = 0, y = 0; for (const q of poly) { x += q[0]; y += q[1]; } return this.changed(p, ch, { s: x / poly.length, y: y / poly.length, dir: [0, 0, -.001], E: 5, kind: 'collapse', ...blow }); }
  /** nothing solid at that point of the panel */
  open(p: Panel, s: number, y: number) { const w = p.wall, x = Math.min(p.def.len - .004, Math.max(.004, s)), v = Math.min(p.def.h - .004, Math.max(.004, y)); return w.gone.has(w.core.idAt(x, v)); }
  changed(p: Panel, ch: Change, blow: BlowX, quiet = false): boolean {
    const any = ch.core.length > 0 || ch.fin.length > 0 || ch.dead.length > 0; if (!any) return false; const b = this.bld(p.ref.bldg); b.v ||= 1; p.turn++;
    for (const id of ch.dead) { if (b.dead.has(id)) continue; b.dead.add(id); const o = p.ops.get(id); if (!o) continue; this.onOpening?.(p, o, blow); if (o.type === 'gate') { this.gap(b.id, id); b.doors[id] = 1; } else { b.glass[id] = -1; b.doors[id] = 2; } }
    if (!quiet) this.show(p, ch, blow); if (p.pend) { p.pend.core.push(...ch.core); p.pend.fin.push(...ch.fin); if (blow.E > p.pend.blow.E) p.pend.blow = blow; if (p.pend.blow.due && !blow.due) p.pend.blow = { ...p.pend.blow, due: undefined }; } else p.pend = { core: ch.core.slice(), fin: ch.fin === ch.core ? [] : ch.fin.slice(), blow }; this.onChange?.(p, ch, blow); if (!p.busy) void this.run(p); return ch.core.length > 0;
  }
  /** dust and events at the moment of the blow */
  private show(p: Panel, ch: Change, blow: BlowX) {
    const fx = this.ctx.fx as any, a = ch.area, c = p.world(Math.min(p.def.len, Math.max(0, blow.s)), Math.min(p.def.h, Math.max(0, blow.y)), -p.def.thick / 2), core = p.def.core, col = dustOf(core); const out = p.dirOut(blow.dir[0], blow.dir[1], blow.dir[2] || -1);
    if (a > .02) {
      this.ctx.events.emit('wallBroken', { ref: { ...p.ref, s: blow.s, y: blow.y }, pos: c, area: a, core, kind: blow.kind, surface: p.wall.R.ps, mass: a * p.def.thick * p.wall.R.dens }); if (core === 'steel' || core === 'glass') { fx?.burst('sparks_metal', c, { dir: out, scale: 1 }); return; }
      const k = Math.min(3.2, .5 + Math.sqrt(a) * .75), w = Math.min(2.4, Math.sqrt(a) * .5); if (core === 'wood') { fx?.burst('wood_splinters', c, { dir: out, scale: k, n: Math.min(80, 14 + a * 40), spread: [w * .5, w * .5, .05] }); fx?.burst('dust_impact', c, { dir: out, scale: k * .6, color: col }); return; }
      const sp = p.dirOut(w * .6, w * .6, .06).map(Math.abs); fx?.burst('dust_wall', c, { dir: out, normal: out, scale: k, color: col, spread: sp, floor: p.info.o[1] }); if (a > .5) fx?.burst('dust_wall', c, { dir: out.map((v: number) => -v * .6), scale: k * .7, color: col, spread: sp, floor: p.info.o[1] }); fx?.burst(core === 'brick' || core === 'pandereta' ? 'brick_chips' : core === 'drywall' ? 'plaster_chips' : 'concrete_chips', c, { dir: out, scale: 1, n: Math.min(120, 20 + a * 50), spread: sp, color: col });
    } else if (ch.fin.length) { fx?.burst('plaster_chips', c, { dir: out.map((v: number) => -v), n: Math.min(60, 8 + ch.fin.length * 5), color: col }); fx?.burst('dust_impact', c, { dir: out.map((v: number) => -v), scale: .5, color: col }); }
  }

  // ---------------------------------------------------------------- whole pieces of a building
  /** everything inside `region` (plan frame) above the floor of storey `from` goes. Computes the torn edges first; nothing changes until the returned function is called, it resolves when the builders are done */
  async carve(id: string, from: number, region: number[][]): Promise<(() => Promise<void>) | null> {
    const c = this.ctx as any, plan = c.buildings?.planNow?.(id); if (!plan) return null; const N = plan.levels.length - 1, inside = (x: number, z: number) => { let k = false; for (let i = 0, j = region.length - 1; i < region.length; j = i++) if ((region[i][1] > z) !== (region[j][1] > z) && x < (region[j][0] - region[i][0]) * (z - region[i][1]) / (region[j][1] - region[i][1]) + region[i][0]) k = !k; return k; };
    const full: HoleX[] = [], cut: { p: Panel; ch: Change }[] = [], dead: number[] = [], b = this.bld(id), O = plan.origin, levels = new Set<number>(); let work = performance.now(); const breathe = async () => { if (performance.now() - work > 3) { await sleep(0); work = performance.now(); } };
    const wall = (ref: WallRef, o: number[], d: number[], n: number[], len: number, h: number, ops: any[]) => { const k = Math.max(2, Math.ceil(len / .25)), runs: number[][] = []; let on = -1; for (let i = 0; i <= k; i++) { const s = len * i / k, q = inside(o[0] + d[0] * s - n[0] * .08, o[1] + d[1] * s - n[1] * .08); if (q && on < 0) on = s; if ((!q || i === k) && on >= 0) { if (s - on > .3) runs.push([on, s]); on = -1; } } if (!runs.length) return; levels.add(ref.level); if (runs.length === 1 && runs[0][0] < .06 && runs[0][1] > len - .06) { full.push({ level: ref.level, kind: ref.kind, wall: ref.wall, poly: [[0, 0], [len, 0], [len, h], [0, h]], full: true }); for (const q of ops) dead.push(q.id); return; } const p = this.get(ref); if (!p) return; for (const r of runs) { const ch = p.wall.cut([[r[0] < .06 ? -1 : r[0], -1], [r[1] > len - .06 ? len + 1 : r[1], -1], [r[1] > len - .06 ? len + 1 : r[1], h + 1], [r[0] < .06 ? -1 : r[0], h + 1]]); if (ch.core.length || ch.dead.length) cut.push({ p, ch }); } };
    for (let L = from; L <= N; L++) { const lv = plan.levels[L]; for (let i = 0; i < lv.walls.length; i++) { const w = lv.walls[i]; wall({ bldg: id, level: L, kind: 'ext', wall: i, s: 0, y: 0 }, w.a, [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len], w.n, w.len, lv.h, w.openings ?? []); await breathe(); }
      if (L < N) for (let i = 0; i < 400; i++) { const ref: WallRef = { bldg: id, level: L, kind: 'int', wall: i, s: 0, y: 0 }; let q: any = null; try { q = c.interiors?.wallInfo?.(ref); } catch { } if (!q) break; wall(ref, [q.o[0] - O[0], q.o[2] - O[2]], q.dir, q.n, q.len, q.h, q.openings ?? []); await breathe(); }
      if (L > from) { const p = this.get({ bldg: id, level: L, kind: L === N ? 'roof' : 'slab', wall: 0, s: 0, y: 0 }); if (p) { const X = p.info.o[0] - O[0], Z = p.info.o[2] - O[2], ch = p.wall.cut(region.map(q => [q[0] - X, Z - q[1]] as [number, number])); levels.add(L); if (ch.core.length) cut.push({ p, ch }); await breathe(); } } }
    const list = [...new Set(cut.map(q => q.p))], outs = new Map<Panel, WallOut>(); for (const p of list) { p.busy = true; this.lights(p); } this.jobs++; await Promise.all(list.map(async p => { try { outs.set(p, await this.ctx.jobs.run<WallOut>('destruct.wall', { def: p.def, state: p.wall.state(), core: [], fin: [], blow: { s: p.def.len / 2, y: p.def.h / 2, dir: [0, 0, -1], E: 40, kind: 'collapse' }, light: { out: p.light[0], inn: p.light[1] }, cook: false } as WallJob, { priority: 12 })); } catch (e) { console.error('[destruct] carve', e); } })); this.jobs--;
    return async () => { for (const [p, o] of outs) p.holes = this.holesOf(p, o); for (const q of cut) dead.push(...q.ch.dead); for (const i of dead) { b.dead.add(i); b.glass[i] = -1; b.doors[i] = 2; delete b.fronts[i]; } const has = new Set(full.map(keyOf0)); b.cuts = b.cuts.filter(h => !has.has(keyOf0(h))).concat(full); for (const [k, p] of b.panels) if (has.has(keyOf0(p.ref))) { this.drop(p); b.panels.delete(k); } b.v ||= 1; b.touch(); await this.refresh(id, [...levels]); for (const [p, o] of outs) this.dressing(p, o); for (const p of list) { p.busy = false; if (p.pend) void this.run(p); } };
  }
  /** storeys from L upwards are gone */
  setTop(id: string, L: number): Promise<void> { const b = this.bld(id); b.top = Math.min(b.top, L); for (const [k, p] of b.panels) if (p.ref.level >= b.top) { this.drop(p); p.pend = null; p.busy = true; b.panels.delete(k); } b.cuts = b.cuts.filter(h => h.level < b.top); b.v ||= 1; b.touch(); const n = (this.ctx as any).buildings?.planNow?.(id)?.levels.length ?? 1; return this.refresh(id, Array.from({ length: Math.max(1, n - Math.max(0, L - 1)) }, (_, i) => Math.max(0, L - 1) + i)); }

  // ---------------------------------------------------------------- pipeline
  private holesOf(p: Panel, out: WallOut): HoleX[] { return out.holes.map(poly => ({ level: p.ref.level, kind: p.ref.kind, wall: p.ref.wall, poly: p.flat ? poly.map(q => [q[0] + this.plx(p), this.plz(p) - q[1]]).reverse() : poly })); }
  private lights(p: Panel) { const c = this.ctx as any, s = p.def.len / 2, y = Math.min(p.def.h - .2, 1.3), t = p.def.thick; const at = (z: number) => { const l = c.interiors?.light?.(p.world(s, p.flat ? p.def.h / 2 : y, z)); return l ? [l.day ?? 0, l.lamp ?? 0, l.sky ?? .1] : null; }; if (p.ref.level < 0) { p.light = [[0, 0, 1], [0, 0, 1]]; return; } const inn = at(-t - .25) ?? [0, 0, .25]; p.light = [p.ref.kind === 'int' || p.ref.kind === 'slab' ? at(.25) ?? inn : [0, 0, 1], inn]; }
  private jobOf(p: Panel, wall: Wall, core: number[], fin: number[], blow: BlowX): WallJob {
    const n = this.debris.max, big = core.length * wall.a0, b: BlowX = { ...blow }; delete b.owner; delete b.due; this.lights(p); // neither can travel to a worker
    return { def: p.def, state: wall.state(), core, fin, blow: b, light: { out: p.light[0], inn: p.light[1] }, frag: { max: Math.max(12, Math.round(Math.min(n * .42, 14 + big * 20))), plates: Math.round(Math.min(n * .16, 6 + fin.length * .8)), fine: b.kind === 'explosion' ? .55 : b.kind === 'collapse' ? .1 : .32, clump: b.kind === 'explosion' ? 4 : b.kind === 'collapse' ? 14 : 7 }, litter: this.crumbs(p, b, big, fin.length), cook: !!(this.ctx.physics as any)?.n };
  }
  private async send(job: WallJob): Promise<WallOut | null> { const t0 = performance.now(); let out: WallOut | null = null; this.jobs++; try { out = await this.ctx.jobs.run<WallOut>('destruct.wall', job, { priority: 9 }); } catch (e) { console.error('[destruct] wall job', e); } this.jobs--; this.ms = this.ms * .8 + (performance.now() - t0) * .2; return out; }
  private async run(p: Panel): Promise<void> {
    if (p.busy || !p.pend || p.dead) return; p.busy = true; const w = p.pend, pre = p.ready?.turn === p.turn && p.ready.job.core.length === w.core.length ? p.ready : null; p.pend = p.ready = null; const job = pre?.job ?? this.jobOf(p, p.wall, w.core, w.fin, w.blow), out = await (pre?.out ?? this.send(job)); if (!out) { p.busy = false; return; }
    const S = job.state, rec: WallRec | null = job.frag ? { k: p.key, s: { g: runs(S.g), f: runs(S.f), d: S.d, x: S.x }, c: runs(w.core), f: runs(w.fin), b: job.blow, o: job.frag, j: 0 } : null;
    try { await this.apply(p, out, w.blow, w.core.length > 0, rec); } catch (e) { console.error('[destruct] apply', e); } p.busy = false; if (p.pend) void this.run(p);
  }
  private async apply(p: Panel, out: WallOut, blow: BlowX, opened: boolean, rec: WallRec | null = null) {
    if (p.dead) return; const D = blow.due, b = this.bld(p.ref.bldg), i = p.info; p.holes = this.holesOf(p, out); b.touch(); const P = this.ctx.physics as any, t0 = performance.now();
    const wait = opened || out.holes.length ? this.refresh(p.ref.bldg, p.ref.level).then(() => { this.wait = this.wait * .8 + (performance.now() - t0) * .2; }) : Promise.resolve(); if (D && !D.landed) { await D.hit; if (p.dead) return; }
    if (opened && P?.ghost) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const h of out.holes) for (const q of h) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } if (x1 > x0) { if (!p.flat) y0 = Math.max(y0, .05); P.ghost(p.world((x0 + x1) / 2, (y0 + y1) / 2, -p.def.thick / 2), [(x1 - x0) / 2, (y1 - y0) / 2, p.def.thick / 2 + .06], p.q, .4); } }
    for (const [j, f] of out.batches.entries()) this.debris.spawn(f, { origin: i.o, quat: p.q, launch: this.launcher(p, f.frags, blow), light: this.lit(p), owner: blow.owner, tag: { panel: p, rec: rec && { ...rec, j } }, tiny: .035 }); if (out.litter) this.scatter(p, out.litter, blow);
    await wait;
    if (p.dead) return;
    this.dressing(p, out); if (opened) this.loosen(p, out.holes);
  }
  /** what lay on the wall or floor that has gone falls */
  private loosen(p: Panel, holes: Poly[]) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], w = [0, 0, 0]; for (const h of holes) for (const q of h) { p.world(q[0], q[1], -p.def.thick / 2, w); for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], w[i]); b[i] = Math.max(b[i], w[i]); } } if (a[0] < 1e8) this.debris.stir([a[0] - .4, a[1] - .1, a[2] - .4], [b[0] + .4, b[1] + 2.5, b[2] + .4]); }
  /** how many handfuls of crumbs a blow is worth (none far away) */
  private crumbs(p: Panel, b: BlowX, area: number, fin: number): number { const c = p.world(b.s, b.y, 0), v = this.ctx.view.pos, d = Math.hypot(c[0] - v[0], c[1] - v[1], c[2] - v[2]); if (d > 60) return 0; const a = area + fin * .012; return Math.round(Math.min(95, 1 + a * 30) * Math.min(1, .35 + this.debris.max / 340) * (d > 30 ? .5 : 1)); }
  /** crumbs fly with the pieces; where they come to rest the ground is dusty */
  private scatter(p: Panel, f: FragBatch, blow: BlowX) {
    const go = this.launcher(p, f.frags.map(q => ({ ...q, r: .05, kind: q.com[2] > -.004 || q.com[2] < -p.def.thick + .004 ? 'plate' : 'brick' })), blow), l = p.light; this.debris.spawn(f, { origin: p.info.o, quat: p.q, tiny: 9, carpet: true, maxDist: 60, light: [Math.max(l[0][0], l[1][0]) || 0, Math.max(l[0][1], l[1][1]) || 0, Math.max(l[0][2], l[1][2])], tag: { crumbs: true }, launch: (i, at, v, w) => { go(i, at, v, w); const k = .55 + .7 * Math.random(); v[0] *= k; v[1] = v[1] * k + (blow.kind === 'bullet' ? .6 : 0); v[2] *= k; for (let a = 0; a < 3; a++) w[a] = (Math.random() - .5) * 2.4; }, onRest: b => this.powder(p, b) });
  }
  /** mortar and plaster dust on the ground under the crumbs, on both sides of the wall */
  private powder(p: Panel, b: Batch) {
    const fx = this.ctx.fx as any; if (!fx?.decal || b.n < 5) return; const c = dustOf(p.def.core), tint = [c[0] * 2.15, c[1] * 2.45, c[2] * 2.95], L: { s: number; z: number; q: number[] }[] = [], at = [0, 0, 0], l = [0, 0, 0]; for (let i = 0; i < b.n; i++) if (b.alive(i)) { b.at(i, at); p.local(at, l); L.push({ s: l[0], z: p.flat ? l[1] : l[2], q: at.slice() }); }
    const cells = new Map<string, { n: number; x: number; y: number; z: number }>(), W = 1.5; for (const q of L) { const k = `${Math.floor(q.s / W)},${Math.floor(q.z / W)},${Math.round(q.q[1])}`; let e = cells.get(k); if (!e) cells.set(k, e = { n: 0, x: 0, y: 0, z: 0 }); e.n++; e.x += q.q[0]; e.y += q.q[1]; e.z += q.q[2]; }
    for (const e of [...cells.values()].sort((a, b) => b.n - a.n).slice(0, 7)) { if (e.n < 2) continue; const P = this.ctx.physics as any, q = [e.x / e.n, e.y / e.n, e.z / e.n], h = P?.raycast?.([q[0], q[1] + .4, q[2]], [0, -1, 0], 1, LAYER.world); if (!h || h.normal[1] < .8 || h.user?.dx) continue; fx.decal('sand', h.point, h.normal, 1.5 + 1.1 * Math.random() + Math.min(1.2, e.n * .06), { rot: Math.random() * 6.283, tint, alpha: Math.min(.8, .22 + e.n * .05), life: 1500, depth: .12, press: .5 }); }
  }
  private plx(p: Panel) { const pl = (this.ctx as any).buildings?.planNow?.(p.ref.bldg); return pl ? p.info.o[0] - pl.origin[0] : p.info.o[0]; } private plz(p: Panel) { const pl = (this.ctx as any).buildings?.planNow?.(p.ref.bldg); return pl ? p.info.o[2] - pl.origin[2] : p.info.o[2]; }
  private dressing(p: Panel, out: WallOut) {
    if (p.dead) return; const S = this.ctx.gfx.scene, P = this.ctx.physics as any, old = p.chunk, ob = p.body; p.chunk = null; p.body = 0; if (out.mesh?.parts.length) { p.chunk = S.addChunk(out.mesh, p.info.o, { quat: p.q, maxDist: 190, tag: 'destruct', priority: 5 }); }
    if (out.col && P?.n) p.body = P.addMesh(out.col.pos, out.col.idx, { origin: p.info.o, quat: p.q, surface: p.wall.R.ps, user: { dx: p }, priority: 8 }); if (old) S.removeChunk(old); if (ob) P?.remove(ob); p.shown = p.wall.gone.size + p.wall.fgone.size;
  }
  /** asks the builders to rebuild; one call per building and frame, resolves when the new mesh stands (or after 200 ms) */
  refresh(id: string, level: number | number[]): Promise<void> { let s = this.dirty.get(id); if (!s) this.dirty.set(id, s = new Set()); for (const l of Array.isArray(level) ? level : [level]) s.add(l); return new Promise(r => { let w = this.waiters.get(id); if (!w) this.waiters.set(id, w = []); w.push(r); }); }
  private flush() { for (const [id, L] of this.dirty) { const w = this.waiters.get(id) ?? []; this.dirty.delete(id); this.waiters.delete(id); const c = this.ctx as any, a: any[] = [], lv = [...L]; for (const s of [c.buildings, c.interiors]) { try { const r = s?.refresh?.(id, lv); if (r?.then) a.push(r); else if (s?.refresh && !s.sync) a.push(sleep(90)); } catch (e) { console.warn('[destruct] refresh', e); } } if (!a.length) w.forEach(f => f()); else void Promise.race([Promise.allSettled(a), sleep(LIMIT)]).then(() => w.forEach(f => f())); } }

  /** start velocity of the pieces of a panel */
  private launcher(p: Panel, frags: { com: number[]; r: number; mass: number; kind: string }[], blow: BlowX) {
    const w = p.wall, T = p.def.thick, sg = Math.sign(blow.dir[2]) || -1, dl = Math.hypot(blow.dir[0], blow.dir[1], blow.dir[2]) || 1, D = blow.dir.map(v => v / dl), dens = w.R.dens; const L = [0, 0, 0], R = () => Math.random() - .5;
    return (i: number, _p: number[], v: number[], om: number[]) => {
      const f = frags[i], x = f.com[0] - blow.s, y = f.com[1] - blow.y, z = f.com[2]; const thin = f.kind === 'plate' || f.kind === 'board'; const front = thin && (sg < 0 ? z > -T / 2 : z < -T / 2); // plaster on the struck side falls towards the striker
      if (blow.kind === 'explosion') { const d = blow.d ?? .5, r = Math.hypot(x, y, d) + .15, A = blow.A ?? 72, area = Math.max(.35, thin ? 2.6 : 1), sp = Math.min(34, Math.sqrt(2 * .16 * (A / Math.pow(r, 2.5)) * 1000 * area / (dens * Math.max(.05, T)))) * (.65 + .7 * Math.random()); const k = 1 / Math.hypot(x, y, d); L[0] = x * k * sp * .9 + R() * sp * .3; L[1] = y * k * sp * .9 + R() * sp * .3 + sp * .10; L[2] = sg * d * k * sp + R() * sp * .2; }
      else if (blow.kind === 'collapse') { L[0] = R() * .5; L[1] = -.2 - Math.random() * .4; L[2] = R() * .7 + D[2] * (blow.speed ?? 0); }
      else { const V = blow.speed ?? Math.min(9, 1.2 + Math.sqrt(blow.E) * .9), q = Math.max(Math.abs(x) / Math.max(.1, blow.rx ?? .1), Math.abs(y) / Math.max(.1, blow.ry ?? .1)); if (q < 1.15) { const k = V * (.95 - .35 * q) * (.75 + .4 * Math.random()); L[0] = D[0] * k + x * V * .28 + R() * V * .14; L[1] = D[1] * k + Math.max(0, y) * V * .16 + V * (.03 + .13 * Math.random()); L[2] = D[2] * k; if (front) { L[0] = x * 2 + R(); L[1] = R() * .8; L[2] = -sg * (.4 + Math.random() * Math.min(3, V * .2)); } } else { const k = Math.min(1.6, V * .12) * Math.exp(1.15 - q); L[0] = R() * .4; L[1] = -.1; L[2] = sg * k * (front ? -1 : 1) + R() * .3; } }
      p.dirOut(L[0], L[1], L[2], v); const sp = Math.hypot(v[0], v[1], v[2]), sw = Math.min(11, sp * .35 / Math.max(.05, f.r)) * (thin ? .8 : .55); om[0] = R() * 2 * sw; om[1] = R() * 2 * sw; om[2] = R() * 2 * sw;
    };
  }

  // ---------------------------------------------------------------- upkeep
  update(dt: number) { if (this.dirty.size) this.flush(); if ((this.t -= dt) < 0) { this.t = .8; this.stream(); } }
  /** dressings of far walls are dropped and made again when somebody comes close */
  private stream() { const cam = this.ctx.view.pos; let n = 0; for (const b of this.b.values()) for (const p of b.panels.values()) { if (p.busy || p.wall.intact) continue; const d = Math.hypot(p.info.o[0] - cam[0], p.info.o[2] - cam[2]); if (d > 320 && (p.chunk || p.body)) { if (p.chunk) this.ctx.gfx.scene.removeChunk(p.chunk); if (p.body) this.ctx.physics?.remove(p.body); p.chunk = null; p.body = 0; p.far = true; } else if (d < 230 && p.far && n < 4 && !(p.ref.level >= b.top) && !b.ruin) { n++; p.far = false; void this.redress(p); } } }
  /** rebuilds holes and dressing from the stored damage, without pieces (loading, streaming) */
  async redress(p: Panel) { if (p.busy) return; p.busy = true; this.lights(p); try { const out = await this.ctx.jobs.run<WallOut>('destruct.wall', { def: p.def, state: p.wall.state(), core: [], fin: [], blow: { s: p.def.len / 2, y: p.def.h / 2, dir: [0, 0, -1], E: 40, kind: 'impact' }, light: { out: p.light[0], inn: p.light[1] } } as WallJob, { priority: 3 }); if (!p.holes.length && out.holes.length) { p.holes = this.holesOf(p, out); this.bld(p.ref.bldg).touch(); await this.refresh(p.ref.bldg, p.ref.level); } this.dressing(p, out); } catch (e) { console.error('[destruct] redress', e); } p.busy = false; if (p.pend) void this.run(p); }
  // ---------------------------------------------------------------- memory
  levelsOf(id: string): number[] { const n = (this.ctx as any).buildings?.planNow?.(id)?.levels.length ?? 1; return [-1, ...Array.from({ length: n }, (_, i) => i)]; }
  /** saved walls near the camera become real panels again; stream() dresses them */
  restore() { const cam = this.ctx.view.pos, B = (this.ctx as any).buildings; let n = 0; for (const b of this.b.values()) { if (!b.later.length || n > 8) continue; const o = B?.planNow?.(b.id.split('~')[0])?.origin; if (!o || Math.hypot(o[0] - cam[0], o[2] - cam[2]) > 230) continue; for (const q of b.later.slice()) { if (n++ > 8) break; const [, level, kind, wall] = q.k.split('|'); this.get({ bldg: b.id, level: +level, kind: kind as any, wall: +wall, s: 0, y: 0 }); } } }
  save(): any[] { const o: any[] = [], mm = (h: HoleX) => [h.level, h.kind, h.wall, h.full ? 1 : 0, h.poly.flatMap(q => [Math.round(q[0] * 500), Math.round(q[1] * 500)])]; for (const b of this.b.values()) { if (!b.v) continue; const W: any[] = []; for (const p of b.panels.values()) if (!p.wall.intact && p.ref.level < b.top) { const s = p.wall.state(); W.push([p.key, runs(s.g), runs(s.f), s.d.flat(), s.x, p.holes.map(mm)]); } for (const q of b.later) W.push([q.k, runs(q.s.g), runs(q.s.f), q.s.d.flat(), q.s.x, q.h.map(mm)]); o.push({ id: b.id, top: b.top < 1e8 ? b.top : -1, ruin: b.ruin ? 1 : 0, g: b.glass, d: b.doors, x: [...b.dead], c: b.cuts.map(mm), w: W, a: b.gaps, f: b.fronts }); } return o; }
  load(L: any[]) { const un = (a: any): HoleX => { const P: number[][] = []; for (let i = 0; i < a[4].length; i += 2) P.push([a[4][i] / 500, a[4][i + 1] / 500]); return { level: a[0], kind: a[1], wall: a[2], poly: P, ...(a[3] ? { full: true } : {}) } as HoleX; }; for (const q of L ?? []) { const b = this.bld(q.id); b.v = 1; b.top = q.top >= 0 ? q.top : 1e9; b.ruin = !!q.ruin; b.glass = { ...q.g }; b.doors = { ...q.d }; b.dead = new Set(q.x); b.gaps = { ...q.a }; b.fronts = { ...q.f }; b.cuts = (q.c ?? []).map(un); b.later = (q.w ?? []).map((w: any) => { const d: number[][] = []; for (let i = 0; i < w[3].length; i += 2) d.push([w[3][i], w[3][i + 1]]); return { k: w[0], s: { g: unruns(w[1]), f: unruns(w[2]), d, x: w[4] }, h: w[5].map(un) }; }); b.touch(); } }
  /** forgets everything; returns the buildings that have to be drawn anew */
  clear(): string[] { const o: string[] = []; for (const b of this.b.values()) { if (b.v) o.push(b.id); for (const p of b.panels.values()) { this.drop(p); p.pend = null; } } this.b.clear(); return o; }
  /** removes dressing and collision of a panel that no longer exists */
  drop(p: Panel) { p.dead = true; if (p.chunk) this.ctx.gfx.scene.removeChunk(p.chunk); if (p.body) this.ctx.physics?.remove(p.body); p.chunk = null; p.body = 0; p.holes = []; }
}
export { LAYER, PS };
