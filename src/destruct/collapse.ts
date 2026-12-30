// Buildings that come down. A worker simulates the fall of the real façade, slabs and columns ahead of time while the building creaks and cracks;
// the finished motion is played back with dust, sound and danger, and what remains is a heap one can climb, remembered as a recipe of a few numbers.
import type { Ctx, Entity, V3Like } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Chunk } from '../gfx/scene';
import { inTheWay, obstacles, type Smash } from './crush';
import type { Batch, Debris } from './debris';
import type { FallOut } from './destruct.jobs';
import type { FallJob } from './fall';
import type { Glass } from './glass';
import type { Joinery } from './joinery';
import { due, type Due, type Panels } from './panels';
import { seedOf } from './wall';

export interface CollapseOpt { /** first storey that gives way (default: ground floor) */ from?: number; /** only this part of the outline, plan frame [x,z] */ region?: number[][] | null; /** where it leans, world x, z */ dir?: ArrayLike<number>; /** 0 straight down … 1 */ lean?: number; /** seconds of creaking before it goes, default 3.5 */ delay?: number; seed?: number; by?: Entity | null }
/** all that has to be saved */
export interface Recipe { id: string; part: number; from: number; region: number[][] | null; lean: number[]; seed: number; budget: number; /** damage of the building before it went */ dmg?: any; /** minute of the game clock */ t?: number; /** fenced */ f?: number }
export interface CollapseHost { panels: Panels; debris: Debris; glass: Glass; joinery?: Joinery; /** size of a thing in the street, and a blow on it */ size?(e: any): { r: number; h: number } | null; ram?(e: any, m: number, v: number, dir: number[], p: number[], by: Entity | null): void; /** heavy things, people */ things?(): { soup: Float32Array; mats: Uint16Array; mass: number }[]; ignite?(p: V3Like, r: number, heat?: number): void; blast?(p: number[], power: number, by: Entity | null): void }
type Phase = 'creak' | 'swap' | 'fall' | 'rest' | 'far';
const R = (a: number, b: number) => a + (b - a) * Math.random();
/** colour of the clouds as long as the worker has not told a better one */ const DUST = [.76, .71, .64];
const LIMITS = { low: 150, medium: 220, high: 320, ultra: 380 } as Record<string, number>;

export class Fallen {
  phase: Phase = 'creak'; t = 0; warn = 3.5; next = 0; out: FallOut | null = null; failed = false; batches: Batch[] = []; chunks: Chunk[] = []; bodies: number[] = []; kc = 0; kh = 0; ks = 0; by: Entity | null = null; plan: any; o: number[]; quick = false; box: number[] = [0, 0, 0, 0, 0, 0]; hurt = 0; loading = false; rise = 0; cut: (() => Promise<void>) | null = null; dead = false; /** walls that go down: façade points to place creaks on */ face: { p: number[]; n: number[] }[] = []; /** windows of the falling part: middle, normal, half width along the wall, half height, storey */ wins: { p: number[]; n: number[]; w: number; h: number; L: number }[] = []; /** footprint of what falls, world x0 z0 x1 z1 */ foot: number[] = [0, 0, 0, 0]; /** effects that follow in the next moments */ due: { t: number; run(): void }[] = []; /** blows on garden walls and street furniture under the falling pieces */ way: Smash[] = []; kw = 0; kl = 0; sent = new Map<Smash, { due: Due; show?: () => void }>(); dusty = false;
  constructor(public r: Recipe, plan: any, public main: any) { this.plan = plan; this.o = main.origin.slice(); }
  get key() { return this.r.part ? `${this.r.id}~${this.r.part}` : this.r.id; }
}

export class Collapses {
  all = new Map<string, Fallen[]>(); active = new Set<Fallen>(); jobs = 0; count = 0; ms = 0; private t = 0; private tmp: Entity[] = [];
  constructor(private ctx: Ctx, private h: CollapseHost) { }
  private get B(): any { return this.ctx.buildings; }
  /** starts a collapse. null = nothing there to fall */
  start(bldg: string, o: CollapseOpt = {}): Fallen | null {
    const [id, a] = bldg.split('~'), part = +(a ?? 0), main = this.B?.planNow?.(id), plan = part ? this.B?.planNow?.(bldg) ?? main?.annex?.[part - 1] : main; if (!main || !plan) return null; const N = plan.levels.length - 1, from = Math.max(0, Math.min(N - 1, Math.round(o.from ?? 0))), b = this.h.panels.bld(bldg);
    if (b.top <= from || b.ruin) return null; const L = this.all.get(id) ?? []; if (L.some(f => f.phase !== 'rest' && f.phase !== 'far' && f.r.part === part && f.r.from <= from && !f.r.region)) return null;
    const d = o.dir ? [o.dir[0], o.dir[(o.dir as any).length > 2 ? 2 : 1]] : [Math.cos(this.count * 2.4), Math.sin(this.count * 2.4)], l = Math.hypot(d[0], d[1]) || 1, k = Math.min(1, o.lean ?? (o.dir ? .55 : .3)); const cam = this.ctx.view.pos, far = Math.hypot(plan.origin[0] - cam[0], plan.origin[2] - cam[2]); const max = LIMITS[this.ctx.settings.q.tier] ?? 280;
    const r: Recipe = { id, part, from, region: o.region?.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]) ?? null, lean: [+(d[0] / l * k).toFixed(3), +(d[1] / l * k).toFixed(3)], seed: o.seed ?? (seedOf(bldg) + this.count * 77) % 100000, budget: far > 260 ? Math.round(max * .45) : max };
    r.dmg = this.harm(main); r.t = Math.round(this.minutes()); const f = new Fallen(r, plan, main); f.warn = o.delay ?? 3.5; f.by = o.by ?? null; this.faces(f); L.push(f); this.all.set(id, L); this.active.add(f); this.count++; void this.order(f, false); return f;
  }
  /** points on the outer walls that will come down */
  private faces(f: Fallen) { const O = f.plan.origin, N = f.plan.levels.length - 1; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of f.r.region ? [f.r.region] : f.plan.levels[f.r.from].rings) for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } f.foot = [O[0] + x0, O[2] + z0, O[0] + x1, O[2] + z1];
    for (let L = f.r.from; L < N; L++) { const lv = f.plan.levels[L]; for (const w of lv.walls) { if (w.cls === 'P') continue; for (const q of w.openings) { if (!/window|shopfront|balcony_door/.test(q.type)) continue; const s = (q.s0 + q.s1) / 2, x = w.a[0] + (w.b[0] - w.a[0]) * s / w.len, z = w.a[1] + (w.b[1] - w.a[1]) * s / w.len; if (f.r.region && !inside(f.r.region, x, z)) continue; f.wins.push({ p: [O[0] + x, O[1] + lv.y + (q.y0 + q.y1) / 2, O[2] + z], n: [w.n[0], 0, w.n[1]], w: (q.s1 - q.s0) / 2, h: (q.y1 - q.y0) / 2, L }); } for (let s = .5; s < w.len; s += 1.7) { const x = w.a[0] + (w.b[0] - w.a[0]) * s / w.len, z = w.a[1] + (w.b[1] - w.a[1]) * s / w.len; if (f.r.region && !inside(f.r.region, x, z)) continue; if (w.openings.some((q: any) => s > q.s0 - .1 && s < q.s1 + .1)) continue; f.face.push({ p: [O[0] + x + w.n[0] * .02, O[1] + lv.y, O[2] + z + w.n[1] * .02], n: [w.n[0], 0, w.n[1]] }); } } } }
  // ---------------------------------------------------------------- the worker's part
  private job(f: Fallen, end: boolean): FallJob {
    const c = this.ctx as any, P = f.main, O = P.origin, rec = this.B.rec(f.r.id) ?? P.rec, m = 26, W = c.world; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of rec.poly as number[][]) { x0 = Math.min(x0, p[0] - O[0]); x1 = Math.max(x1, p[0] - O[0]); z0 = Math.min(z0, p[1] - O[2]); z1 = Math.max(z1, p[1] - O[2]); } x0 -= m; z0 -= m; x1 += m; z1 += m;
    const step = Math.max(1.5, Math.max(x1 - x0, z1 - z0) / 56), nx = Math.ceil((x1 - x0) / step) + 2, nz = Math.ceil((z1 - z0) / step) + 2, h = new Float32Array(nx * nz); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const y = W?.groundY?.(O[0] + x0 + i * step, O[2] + z0 + k * step); h[k * nx + i] = (isFinite(y) ? y : O[1] - .15) - O[1]; }
    const dmg: Record<string, any> = structuredClone(f.r.dmg ?? this.harm(P)), own = dmg[f.key]; if (own) own.top = 1e9; // the wreck itself is still needed as geometry
    const near: FallJob['near'] = []; for (const q of this.B.near?.([O[0] + (x0 + x1) / 2, O[1], O[2] + (z0 + z1) / 2], Math.hypot(x1 - x0, z1 - z0) / 2) ?? []) { const id = q.id ?? q.rec?.id; if (id === f.r.id || !q.poly) continue; const top = this.h.panels.b.get(id)?.top ?? 1e9, pl = top < 1e8 ? this.B.planNow?.(id) : null, y = q.y ?? O[1]; near.push({ poly: q.poly.map((p: number[]) => [p[0] - O[0], p[1] - O[2]]), y0: y - O[1] - 2, y1: pl ? pl.origin[1] - O[1] + (pl.levels[top]?.y ?? 0) + .3 : y - O[1] + (q.h ?? 6) }); }
    return { rec: { ...rec }, dmg, part: f.r.part, from: f.r.from, region: f.r.region, lean: f.r.lean, seed: f.r.seed, budget: f.r.budget, ground: { x0, z0, step, nx, nz, h }, near, things: end ? undefined : this.h.things?.(), end };
  }
  /** present damage of a building and its towers, small enough for the savegame */
  private harm(P: any): Record<string, any> { const o: Record<string, any> = {}; for (const i of [P.id, ...(P.annex ?? []).map((q: any) => q.id)]) { const s = this.h.panels.state(i); if (s) o[i] = { v: s.v, holes: s.holes.map(h => ({ ...h, poly: h.poly.map(q => [+q[0].toFixed(3), +q[1].toFixed(3)]) })), glass: { ...s.glass }, doors: { ...s.doors }, top: s.top, ruin: false }; } return o; }
  private minutes(): number { const c = this.ctx as any, e = c.env; return c.game?.clock?.minutes ?? (e.hours ?? (e.day - 1) * 24 + e.tod) * 60; }
  /** what has come down of a building (`id~n` = its n-th tower) */
  known(bldg: string): Recipe[] { const [id, a] = bldg.split('~'), part = +(a ?? 0); return [...(this.all.get(id) ?? []).filter(f => f.phase !== 'creak' && !f.failed).map(f => f.r), ...this.later.filter(r => r.id === id)].filter(r => r.part === part); }
  private async order(f: Fallen, end: boolean) { this.jobs++; const t0 = performance.now(); try { const [out, cut] = await Promise.all([this.ctx.jobs.run<FallOut | null>('destruct.fall', this.job(f, end), { priority: 11 }), f.r.region && !end ? this.h.panels.carve(f.key, f.r.from, f.r.region) : null]); f.out = out; f.cut = cut; if (!out) f.failed = true; } catch (e) { console.error('[destruct] fall', e); f.failed = true; } this.ms = performance.now() - t0; this.jobs--; }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    for (const f of [...this.active]) { f.t += dt; if (f.phase === 'creak') { this.creak(f); if (f.failed) this.end(f); else if (f.out && f.t >= f.warn) { f.phase = 'swap'; void this.swap(f); } } else if (f.phase === 'fall') this.fall(f, dt); }
    if ((this.t -= dt) < 0) { this.t = 1.1; this.stream(); }
  }
  private near(f: Fallen) { const c = this.ctx.view.pos, o = f.plan.origin; return Math.hypot(o[0] - c[0], o[2] - c[2]); }
  /** it groans, plaster rains, cracks run over the walls */
  private creak(f: Fallen) {
    if (f.t < f.next || !f.face.length) return; const u = Math.min(1, f.t / f.warn), c = this.ctx as any, d = this.near(f); f.next = f.t + R(.10, .55) * (1.3 - u); const low = f.face.slice(0, Math.max(3, Math.ceil(f.face.length * (.25 + .5 * u)))), q = low[Math.floor(Math.random() * low.length)], y = R(.3, 2.5), p = [q.p[0], q.p[1] + y, q.p[2]];
    if (d < 220) { const col = f.out?.dust ?? DUST; /* dust trickles out of a joint, not in balls */ const m = d < 120 ? 2 + Math.round(u * 3) : 1, w = R(.35, .8), e = [Math.abs(q.n[2]) * w, .08, Math.abs(q.n[0]) * w]; for (let i = 0; i < m; i++) { const a = (i - (m - 1) / 2) * w * 1.7, at = [p[0] - q.n[2] * a, p[1] + R(-.12, .12), p[2] + q.n[0] * a]; c.fx?.burst(d < 120 ? 'dust_impact' : 'dust_wall', at, { dir: [q.n[0] * .25, -.95, q.n[2] * .25], vel: [q.n[0] * R(.15, .5), R(-1.9, -.7), q.n[2] * R(.15, .5)], scale: (d < 120 ? R(.45, .95) : R(.4, .7)) * (.7 + u * .6), color: col, dens: R(.22, .5), spread: e, floor: f.o[1] }); } if (d < 90) c.fx?.burst(Math.random() < .5 ? 'plaster_chips' : 'concrete_chips', p, { dir: q.n, n: Math.round(R(8, 26)), color: col }); if (d < 120) for (let i = 0; i < 1 + u * 2; i++) { const e = low[Math.floor(Math.random() * low.length)]; c.fx?.decal('crack', [e.p[0], e.p[1] + R(.4, 2.4), e.p[2]], e.n, R(1.1, 2.8), { rot: R(0, 6.28), life: 60, depth: .12 }); } }
    c.audio?.play?.(Math.random() < .45 ? 'concrete_crumble' : 'wood_creak', { pos: p, gain: .5 + u * .8, pitch: R(.42, .75), prio: 2, max: 260 }); c.camera?.shake?.((.05 + .12 * u) * Math.max(0, 1 - d / 90), .5);
    if (u > .35 && Math.random() < .4) this.pane(f);
  }
  /** windows crack because their frame is squeezed */
  private pane(f: Fallen) { const lv = f.plan.levels[Math.min(f.plan.levels.length - 2, f.r.from + (Math.random() < .7 ? 0 : 1))], O = f.plan.origin; for (let k = 0; k < 5; k++) { const wi = Math.floor(Math.random() * lv.walls.length), w = lv.walls[wi], q = w.openings[Math.floor(Math.random() * w.openings.length)]; if (!q || w.cls === 'P' || !/window|shopfront|balcony_door/.test(q.type)) continue; const s = (q.s0 + q.s1) / 2, x = w.a[0] + (w.b[0] - w.a[0]) * s / w.len, z = w.a[1] + (w.b[1] - w.a[1]) * s / w.len; if (f.r.region && !inside(f.r.region, x, z)) continue; const nn = (q.panes?.[0] ?? 1) * (q.panes?.[1] ?? 1); this.h.glass.hit({ bldg: f.key, opening: q.id, pane: Math.floor(Math.random() * nn), level: lv.index ?? f.r.from, wall: wi }, [O[0] + x, O[1] + lv.y + R(q.y0, q.y1), O[2] + z], [w.n[0], 0, w.n[1]], { type: 'impact', energy: R(6, 40), r: .04, quiet: false }); return; } }

  /** façade → pieces in the same picture */
  private async swap(f: Fallen) {
    const F = f.out!, D = this.h.debris, S = this.ctx.gfx.scene, O = f.o; const clock = () => f.phase === 'fall' ? f.t / F.dt : 0; let base = 0; f.box = [F.box[0] + O[0], F.box[1] + O[1], F.box[2] + O[2], F.box[3] + O[0], F.box[4] + O[1], F.box[5] + O[2]];
    for (const q of F.batches) { const n0 = base; base += q.frags.length; const b = D.spawn(q, { origin: O, quat: [0, 0, 0, 1], keep: true, maxDist: 1100, tag: { fall: f }, animate: (i, _t, pose, k) => this.pose(f, n0 + i, clock(), pose, k) }); if (b) { b.mute = true; f.batches.push(b); } await new Promise(r => setTimeout(r, 0)); }
    if (f.dead) { this.unload(f); return; }
    if (F.mound) f.chunks.push(S.addChunk(F.mound, [O[0], O[1] - 60, O[2]], { tag: 'destruct', maxDist: 1100, priority: 6 })); if (F.bits) f.chunks.push(S.addChunk(F.bits, [O[0], O[1] - 60, O[2]], { tag: 'destruct', maxDist: 150 })); if (F.crumbs) f.chunks.push(S.addChunk(F.crumbs, [O[0], O[1] - 60, O[2]], { tag: 'destruct', maxDist: 48, shadow: false })); for (const c of f.chunks) { c.min[1] += 60; c.max[1] += 60; }
    // last jolt: dust hides the joint between the drawn façade and its pieces
    const ps = this.ctx as any; for (let i = 0; i < 8 && f.face.length; i++) { const q = f.face[Math.floor(Math.random() * f.face.length)]; ps.fx?.burst('dust_wall', [q.p[0] + q.n[0] * .1, q.p[1] + R(0, 2.6), q.p[2] + q.n[2] * .1], { dir: [q.n[0] * .6, -.5, q.n[2] * .6], vel: [q.n[0] * R(.4, 1.4), R(-1.6, -.5), q.n[2] * R(.4, 1.4)], scale: R(.6, 1.1), dens: R(.4, .75), spread: [Math.abs(q.n[2]) * 1.1, .5, Math.abs(q.n[0]) * 1.1], color: F.dust, floor: O[1] }); }
    const done = f.cut ? f.cut() : this.h.panels.setTop(f.key, f.r.from); const own = this.h.panels.bld(f.key); this.h.glass.dropLevel(f.key, f.r.from, f.r.region ? a => own.glass[a.op] === -1 && !own.fronts[a.op] : undefined); this.h.joinery?.dropLevel(f.key, f.r.from, f.r.region ? a => own.dead.has(a.op) : undefined); await done; if (f.dead) { this.unload(f); return; } D.stir(f.box, f.box.slice(3));
    for (const b of f.batches) b.mute = false; if (F.stump) f.chunks.push(S.addChunk(F.stump, O, { tag: 'destruct', maxDist: 1100 })); f.phase = 'fall'; f.t = 0; void this.paths(f); this.panesOut(f); this.neighbours(f); const lv = f.plan.levels.length - 1 - f.r.from, B = f.box; this.ctx.events.emit('buildingCollapse', { bldg: f.key, levels: Array.from({ length: lv }, (_, i) => f.r.from + i), pos: [(B[0] + B[3]) / 2, O[1] + 1, (B[2] + B[5]) / 2], partial: !!f.r.region, mass: F.hits.length, by: f.by, radius: Math.hypot(B[3] - B[0], B[5] - B[2]) / 2 });
  }
  /** pose of piece i, t in key frames. false = it has come to rest */
  private pose(f: Fallen, i: number, t: number, o: Float32Array, k: number): boolean {
    const F = f.out!, K = F.keys, N = F.pieces * 7, a = Math.min(F.frames - 1, Math.floor(t)), e = Math.min(F.frames - 1, a + 1), u = Math.min(1, t - a), p = a * N + i * 7, q = e * N + i * 7, O = f.o; for (let c = 0; c < 3; c++) o[k + c] = K[p + c] + (K[q + c] - K[p + c]) * u + O[c];
    let d = 0; for (let c = 3; c < 7; c++) d += K[p + c] * K[q + c]; const s = d < 0 ? -1 : 1; let l = 0; for (let c = 3; c < 7; c++) { const v = K[p + c] + (K[q + c] * s - K[p + c]) * u; o[k + c] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let c = 3; c < 7; c++) o[k + c] *= l; return t < F.frames - 1;
  }
  private fall(f: Fallen, dt: number) {
    const F = f.out!, c = this.ctx as any, fx = c.fx, O = f.o, T = f.t, B = f.box, total = (F.frames - 1) * F.dt, d = this.near(f), nc = F.crush.length / 4, end = nc ? F.crush[(nc - 1) * 4] : 1;
    while (f.kc < nc && F.crush[f.kc * 4] <= T) { const [, y, h, v] = F.crush.subarray(f.kc * 4, f.kc * 4 + 4), k = nc < 4 ? 1 : f.kc === 0 || f.kc === nc - 1 ? 1 : .55, A = f.foot; f.kc++; if (!f.r.region || f.kc % 2) fx?.collapse([A[0] - .4, O[1], A[1] - .4], [A[2] + .4, O[1] + Math.max(h, y + h * .8), A[3] + .4], { color: F.dust, amount: k * (d > 150 ? 1.5 : 1) }); if (d < 170) this.jets(f, y, h, v); c.camera?.shake?.(Math.min(1, .25 + v * .06) * Math.max(0, 1 - d / 160), .7); if (d < 150) for (let i = 0; i < 4 && f.face.length; i++) { const q = f.face[Math.floor(Math.random() * f.face.length)]; fx?.burst('dust_wall', [q.p[0], O[1] + Math.max(.3, y + R(0, h)), q.p[2]], { dir: [q.n[0], .05, q.n[2]], vel: [q.n[0] * R(2, 5), -.6, q.n[2] * R(2, 5)], scale: R(1.2, 2.2), color: F.dust, floor: O[1] }); } }
    if (f.due.length) f.due = f.due.filter(q => q.t > T || (q.run(), false)); if (f.way.length) this.smash(f, T);
    let n = 0; while (f.kh < F.hits.length / 6 && F.hits[f.kh * 6] <= T) { const [, x, y, z, m, v] = F.hits.subarray(f.kh * 6, f.kh * 6 + 6); f.kh++; if (n++ > 2 || m * v < 9) continue; const p = [O[0] + x, O[1] + y, O[2] + z]; fx?.burst('dust_wall', p, { dir: [0, 1, 0], scale: Math.min(3.2, .8 + Math.sqrt(m * v) * .12), color: F.dust, spread: [1.2, .2, 1.2], floor: O[1] }); if (m * v > 60) { c.audio?.play?.('concrete_crumble', { pos: p, gain: Math.min(1.6, .5 + m * v * .004), pitch: R(.6, .95), prio: 1.5 }); c.camera?.shake?.(Math.min(.8, m * v * .0025) * Math.max(0, 1 - d / 110), .4); } }
    while (f.ks < F.spill.length && F.spill[f.ks].t <= T) { const s = F.spill[f.ks++]; if (d < 95) this.h.debris.spawn(s.batch, { origin: O, quat: [0, 0, 0, 1], launch: (i, _p, v, w) => { v[0] = s.vel[i * 3]; v[1] = s.vel[i * 3 + 1]; v[2] = s.vel[i * 3 + 2]; w[0] = R(-7, 7); w[1] = R(-5, 5); w[2] = R(-7, 7); }, tag: { fall: f }, tiny: .03 }); }
    if (T > end + .4 && !f.dusty) { f.dusty = true; this.powder(f, false); }
    // the fines pile up under the dust
    const u = Math.min(1, Math.max(0, T - .5) / Math.max(1, end * .9 + 1.6)), k = u * u * (3 - 2 * u); if (k !== f.rise) { f.rise = k; const S = this.ctx.gfx.scene, y = O[1] - (1 - k) * Math.min(14, F.top + 1.5); for (let i = 0; i < Math.min(3, f.chunks.length); i++) { const q = f.chunks[i]; if (q === f.chunks[3]) continue; S.setTransform(q.slot, [O[0], y, O[2]], [0, 0, 0, 1]); S.cutTransform(q.slot); } }
    if ((f.hurt -= dt) < 0) { f.hurt = .1; this.crushes(f, T); } if (T >= total) this.settle(f);
  }
  /** finds what stands under the falling pieces */
  private async paths(f: Fallen) { try { const F = f.out!, m: number[] = [], r: number[] = []; for (const q of F.batches) for (const p of q.frags) { m.push(p.mass); r.push(p.r); } f.way = await inTheWay(obstacles(this.ctx, f.r.id, f.box, e => this.h.size?.(e) ?? null), F, f.o, m, r); } catch (e) { console.error('[destruct] way', e); } }
  /** blows on walls are announced a little earlier so that the opening is ready when the piece arrives */
  private smash(f: Fallen, T: number) {
    const P = this.h.panels, lead = Math.min(.6, (P.ms + P.wait) / 1000 * 1.1); let n = 0; while (f.kl < f.way.length && f.way[f.kl].t - lead <= T && n < 3) { const q = f.way[f.kl++]; if (!q.lot) continue; n++; const D = due(), w = q.lot, v = Math.hypot(q.d[0], q.d[2]); let d = q.d; if (v < .35) { const i = P.get({ bldg: w.bldg, level: -1, kind: 'ext', wall: w.seg, s: 0, y: 0 })?.info; if (!i) continue; const c = [(f.foot[0] + f.foot[2]) / 2 - q.p[0], (f.foot[1] + f.foot[3]) / 2 - q.p[2]], k = c[0] * i.n[0] + c[1] * i.n[1] > 0 ? -1 : 1; d = [i.n[0] * k * .7, -.7, i.n[1] * k * .7]; }
      const o = P.hit({ bldg: w.bldg, level: -1, kind: 'ext', wall: w.seg, s: w.s, y: w.y }, q.p, d, q.E / 1000 / .6, { r: q.r, ry: Math.min(1.4, q.r), type: 'impact', box: true, pass: q.m * q.v > 160, speed: Math.min(9, q.v), source: f.by, due: D }); f.sent.set(q, { due: D, show: o.show }); }
    while (f.kw < f.kl && f.way[f.kw].t <= T) { const q = f.way[f.kw++], s = f.sent.get(q); if (s) { f.sent.delete(q); s.due.land(); s.show?.(); } else if (q.prop && q.prop.state !== 'gone' && !q.prop.removed) this.h.ram?.(q.prop, q.m, q.v, q.d, q.p, f.by); }
  }
  /** air and dust are pressed out of the windows of the storey that is being crushed */
  private jets(f: Fallen, y: number, h: number, v: number) {
    const cam = this.ctx.view.pos, O = f.o, fx = (this.ctx as any).fx; if (!fx) return; const L = f.wins.filter(q => (q.p[0] - cam[0]) * q.n[0] + (q.p[2] - cam[2]) * q.n[2] < 0 || Math.random() < .3); if (!L.length) return; const n = Math.min(6, L.length);
    for (let i = 0; i < n; i++) { const q = L[Math.floor(Math.random() * L.length)], yy = O[1] + y + R(.2, .8) * h, sp = Math.min(13, 3 + v * R(.6, 1.2)); f.due.push({ t: f.t + R(0, .35), run: () => fx.burst('dust_wall', [q.p[0], yy, q.p[2]], { dir: q.n, vel: [q.n[0] * sp, -.4, q.n[2] * sp], scale: R(1, 1.9), color: f.out!.dust, spread: [Math.abs(q.n[2]) * q.w, .4, Math.abs(q.n[0]) * q.w], floor: O[1] }) }); }
  }
  /** the frames are wrenched out of shape: what is still glazed bursts within the first moments */
  private panesOut(f: Fallen) {
    const cam = this.ctx.view.pos, c = this.ctx as any, dist = (q: Fallen['wins'][0]) => Math.hypot(q.p[0] - cam[0], q.p[1] - cam[1], q.p[2] - cam[2]); const L = f.wins.filter(q => dist(q) < 90).sort((p, q) => dist(p) - dist(q)).slice(0, 36);
    L.forEach((q, i) => f.due.push({ t: R(.02, .75), run: () => { const A = q.w * q.h * 4, s: number[] = [Math.abs(q.n[2]) * q.w * .9 + .03, q.h * .9, Math.abs(q.n[0]) * q.w * .9 + .03]; c.fx?.burst('glass_shards', q.p, { dir: [q.n[0], -.3, q.n[2]], vel: [q.n[0] * R(.3, 2), -.6, q.n[2] * R(.3, 2)], n: Math.round(Math.min(90, 16 + A * 22)), spread: s }); if (i < 10) c.fx?.burst('glass_dust', q.p, { dir: q.n, spread: s.map(v => v * .6) }); if (i < 5) c.audio?.play?.(i & 1 ? 'glass_debris' : 'glass_crack', { pos: q.p, gain: R(.6, 1), pitch: R(.75, 1.1), prio: 1 }); } }));
  }
  /** people, animals and cars under moving pieces */
  private crushes(f: Fallen, T: number) {
    const F = f.out!, B = f.box, L = this.ctx.ents.near([(B[0] + B[3]) / 2, B[1], (B[2] + B[5]) / 2], Math.hypot(B[3] - B[0], B[5] - B[2]) / 2 + 4, undefined, this.tmp); if (!L.length) return; const K = F.keys, a = Math.min(F.frames - 1, Math.floor(T / F.dt)), e = Math.min(F.frames - 1, a + 2), N = F.pieces, O = f.o;
    for (const q of L.slice()) { if (!q.alive && q.kind !== 'vehicle' || !(q as any).damage || q.pos[0] < B[0] - 2 || q.pos[0] > B[3] + 2 || q.pos[2] < B[2] - 2 || q.pos[2] > B[5] + 2) continue; const r = Math.min(2, q.radius ?? .4), hi = q.pos[1] + (q.height ?? 1.7); let E = 0, bx = 0, by = 0, bz = 0; let i = 0; for (const b of f.batches) for (let j = 0; j < b.n; j++, i++) { const p = (a * N + i) * 7, w = (e * N + i) * 7, x = K[p] + O[0] - q.pos[0], z = K[p + 2] + O[2] - q.pos[2], rr = b.r[j] * .62 + r; if (x * x + z * z > rr * rr) continue; const y = K[p + 1] + O[1]; if (y - b.r[j] * .6 > hi || y + b.r[j] * .6 < q.pos[1] - .3) continue; const vy = (K[w + 1] - K[p + 1]) / (F.dt * 2), vx = (K[w] - K[p]) / (F.dt * 2), vz = (K[w + 2] - K[p + 2]) / (F.dt * 2), v = Math.hypot(vx, vy, vz); if (v < 1.2) continue; const en = b.mass[j] * v; if (en > E) { E = en; bx = vx; by = vy; bz = vz; } }
      if (E > 60) { const l = Math.hypot(bx, by, bz) || 1; (q as any).damage({ amount: Math.min(400, E * .05), type: 'fall', point: [q.pos[0], hi, q.pos[2]], dir: [bx / l, by / l, bz / l], impulse: Math.min(9000, E * (q.kind === 'vehicle' ? 1 : .12)), source: f.by }); if (q.kind === 'vehicle' && E > 4000) (q as any).smash?.('all'); } }
  }
  private settle(f: Fallen) {
    const F = f.out!, O = f.o; f.phase = 'rest'; this.active.delete(f); this.solid(f); F.keys = F.keys.slice((F.frames - 1) * F.pieces * 7); F.frames = 1; F.spill = []; for (const q of f.due.splice(0)) q.run(); this.land(f); const fx = (this.ctx as any).fx, A = f.foot; for (let i = 0; i < 5; i++) fx?.burst('dust_wall', [R(A[0], A[2]), O[1] + R(.3, F.top * .5), R(A[1], A[3])], { dir: [R(-.4, .4), .5, R(-.4, .4)], scale: R(1.6, 2.6), dens: .6, color: F.dust, floor: O[1] });
  }
  /** collision of the heap */
  private solid(f: Fallen) { const F = f.out!, P = this.ctx.physics as any; if (!P?.addCooked || f.bodies.length) return; const user = { rubble: f }; if (F.heap) f.bodies.push(P.addCooked(F.heap, { origin: f.o, surface: PS.gravel, layer: LAYER.world, user })); if (F.col) f.bodies.push(P.addCooked(F.col, { origin: f.o, surface: PS.concrete, layer: LAYER.world, user })); }
  private end(f: Fallen) { this.active.delete(f); f.phase = 'far'; const L = this.all.get(f.r.id); if (L) this.all.set(f.r.id, L.filter(q => q !== f)); }
  /** party walls come to light, windows across the street break */
  private neighbours(f: Fallen) { const B = f.box, p = [(B[0] + B[3]) / 2, f.o[1] + 2.5, (B[2] + B[5]) / 2], r = Math.hypot(B[3] - B[0], B[5] - B[2]) / 2 + 3, tall = f.plan.levels.length - 1 - f.r.from; for (const q of this.B.near?.(p, r) ?? []) { const id = q.id ?? q.rec?.id; if (id && id !== f.r.id) try { this.B.refresh?.(id); } catch { } } if (!f.r.region || tall > 3) this.h.blast?.(p, Math.min(2.2, .35 + tall * .22), f.by); }

  // ---------------------------------------------------------------- keeping, streaming, saving
  private stream() { let n = 0; for (const L of this.all.values()) for (const f of L) { const d = this.near(f); if (f.phase === 'rest' && d > 760) this.unload(f); else if (f.phase === 'far' && !f.loading && d < 620 && n++ < 1) void this.reload(f); } }
  /** the street around the heap is white with dust: no hard border between rubble and asphalt */
  private powder(f: Fallen, now: boolean) {
    const F = f.out!, fx = (this.ctx as any).fx, O = f.o, P = this.ctx.physics as any; if (!fx?.decal || this.near(f) > 160) return; const L: number[] = [], n = F.foot.length / 5, step = Math.max(1, n / 46), tint = [1.22, 1.25, 1.34].map((v, i) => v * (.7 + .3 * F.dust[i] / .74)); /* the texture is yellow sand */ for (let k = 0; k < n; k += step) L.push(Math.floor(k) * 5);
    L.forEach((k, i) => { const run = () => { const o = R(-.5, 1.3), x = O[0] + F.foot[k] + F.foot[k + 3] * o, z = O[2] + F.foot[k + 2] + F.foot[k + 4] * o, h = P?.raycast?.([x, O[1] + F.foot[k + 1] + .9, z], [0, -1, 0], 2, LAYER.world); if (!h || h.normal[1] < .8) return; fx.decal('sand', h.point, h.normal, R(2.6, 4.4), { rot: R(0, 6.28), tint, alpha: R(.45, .8), life: 3000, grow: now ? 0 : 3, depth: .14, press: .5 }); }; if (now) run(); else f.due.push({ t: f.t + R(0, 2.5), run }); });
  }
  private land(f: Fallen) { for (const s of f.sent.values()) s.due.land(); f.sent.clear(); f.way = []; f.kw = f.kl = 0; }
  private unload(f: Fallen) { this.land(f); for (const b of f.batches) this.h.debris.remove(b); for (const c of f.chunks) this.ctx.gfx.scene.removeChunk(c); for (const b of f.bodies) this.ctx.physics?.remove(b); f.batches = []; f.chunks = []; f.bodies = []; f.out = null; f.phase = 'far'; }
  /** the finished heap again, computed from the recipe */
  async reload(f: Fallen) {
    if (f.loading) return; f.loading = true; await this.order(f, true); f.loading = false; const F = f.out; if (!F || f.dead) { f.loading = !!f.failed; return; } const S = this.ctx.gfx.scene, O = f.o; f.box = [F.box[0] + O[0], F.box[1] + O[1], F.box[2] + O[2], F.box[3] + O[0], F.box[4] + O[1], F.box[5] + O[2]]; let n = 0;
    for (const q of F.batches) { const n0 = n, m = q.frags.length; n += m; const poses = new Float32Array(m * 7); for (let i = 0; i < m; i++) this.pose(f, n0 + i, 1e9, poses, i * 7); const b = this.h.debris.spawn(q, { origin: O, quat: [0, 0, 0, 1], keep: true, maxDist: 1100, tag: { fall: f }, animate: (i, _t, pose, k) => { pose.set(poses.subarray(i * 7, i * 7 + 7), k); return false; } }); if (b) f.batches.push(b); }
    const add = (m: any, o: any) => { if (m) f.chunks.push(S.addChunk(m, O, { tag: 'destruct', ...o })); }; add(F.mound, { maxDist: 1100 }); add(F.bits, { maxDist: 150 }); add(F.crumbs, { maxDist: 48, shadow: false }); add(F.stump, { maxDist: 1100 }); this.solid(f); f.phase = 'rest'; this.powder(f, true);
  }
  save(): Recipe[] { const o: Recipe[] = this.later.slice(); for (const L of this.all.values()) for (const f of L) if (f.phase !== 'creak' && f.phase !== 'swap') o.push(f.r); return o; }
  /** the panels must have been loaded before */
  load(L: Recipe[]) { for (const r of L ?? []) this.later.push(r); }
  private later: Recipe[] = [];
  /** recipes wait until the plan of their building is known */
  resume() { if (!this.later.length || !this.B?.planNow) return; const cam = this.ctx.view.pos; this.later = this.later.filter(r => { const q = this.B.rec?.(r.id); if (!q) return true; const c = q.poly?.[0] ?? [0, 0]; if (Math.hypot(c[0] - cam[0], c[1] - cam[2]) > 700) return true; const main = this.B.planNow(r.id), plan = r.part ? this.B.planNow(`${r.id}~${r.part}`) ?? main?.annex?.[r.part - 1] : main; if (!main || !plan) return true; const f = new Fallen(r, plan, main); f.phase = 'far'; const A = this.all.get(r.id) ?? []; A.push(f); this.all.set(r.id, A); return false; }); }
  clear() { for (const L of this.all.values()) for (const f of L) { f.dead = true; this.unload(f); } this.all.clear(); this.active.clear(); this.later = []; }
  /** something heavy stands or lies on a heap */
  at(p: V3Like, r = 0): Fallen | null { for (const L of this.all.values()) for (const f of L) if (p[0] > f.box[0] - r && p[0] < f.box[3] + r && p[2] > f.box[2] - r && p[2] < f.box[5] + r) return f; return null; }
}
export const inside = (R: number[][], x: number, z: number) => { let k = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < (R[j][0] - R[i][0]) * (z - R[i][1]) / (R[j][1] - R[i][1]) + R[i][0]) k = !k; return k; };
