// Panes: windows, shopfronts, mirrors, shelters, everything that can be described as a flat sheet of glass. Intact panes belong to their owners;
// from the first crack on they are ours: cracked sheet → falling shards → what stays in the frame.
import type { Ctx, Entity, Hit, V3Like, WallRef } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Chunk } from '../gfx/scene';
import { frameDepth } from '../world/buildings/plan';
import type { Debris } from './debris';
import type { GlassOut } from './destruct.jobs';
import type { GlassHit, GlassJob, GlassKind, PaneDef } from './glassgeo';
import { r3, type Poly } from './geom';
import { mat, hasMat } from '../world/mats';
import type { Panel, Panels, BlowX, Due } from './panels';
import { seedOf } from './wall';

/** any sheet of glass in the world, front = local +Z */
export interface PaneSpec { pos: V3Like; quat?: ArrayLike<number>; yaw?: number; w: number; h: number; thick?: number; glass?: GlassKind; tint?: number[]; /** material name or index of the front (mirror, picture, screen) */ mat?: string | number; poly?: Poly; /** edges in a frame: 1 left 2 right 4 bottom 8 top, default all */ held?: number; vel?: V3Like; key?: string; light?: number[]; /** hides the intact pane; called once in the frame in which the shards appear */ remove?(): void }
export interface GlassOpt { /** J that reach the pane */ energy?: number; r?: number; type?: 'bullet' | 'melee' | 'impact' | 'explosion'; source?: Entity | null; /** speed the shards take over, m/s */ speed?: number; force?: 'crack' | 'break'; quiet?: boolean; held?: number; /** the striker is still on its way: shards are cut already, everything one sees and hears waits for him */ due?: Due }
export class Pane {
  hits: GlassHit[] = []; /** 0 intact 1 cracked 2 broken */ state = 0; dmg = 0; chunk: Chunk | null = null; body = 0; busy = false; hidden = false; again: (() => void) | null = null; rim = 0; /** forgotten: a savegame was loaded */ gone = false; /** its frame has gone, nothing stays in it */ bare = false;
  constructor(public key: string, public pos: number[], public q: number[], public def: PaneDef, public light: number[], public at: { bldg: string; level: number; wall: number; opening: number; pane: number } | null, public spec: PaneSpec | null) { }
  local(p: V3Like): number[] { const [x, y, z, w] = this.q, dx = p[0] - this.pos[0], dy = p[1] - this.pos[1], dz = p[2] - this.pos[2]; const tx = 2 * (-y * dz + z * dy), ty = 2 * (-z * dx + x * dz), tz = 2 * (-x * dy + y * dx); return [dx + w * tx - y * tz + z * ty, dy + w * ty - z * tx + x * tz, dz + w * tz - x * ty + y * tx]; }
  get n(): number[] { const [x, y, z, w] = this.q; return [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]; }
}
/** what the panes of an opening are made of */
export function glassOf(o: any, w: number, h: number, seed: number): { kind: GlassKind; t: number } { const s = o?.style ?? '', a = w * h, r = r3(seed, 3, 9); if (/shop|glass_|patio|lobby/.test(s)) return { kind: 'tempered', t: .010 }; if (s === 'curtain') return r < .45 ? { kind: 'laminated', t: .010 } : { kind: 'tempered', t: .008 }; if (o?.type === 'balcony_door' || a > 2.1) return { kind: r < .75 ? 'tempered' : 'float', t: .008 }; if (s === 'french' || s === 'casement' || s === 'jalousie' || s === 'bath') return { kind: 'float', t: .004 }; return { kind: 'float', t: a > 1.2 ? .006 : .0045 }; }
/** J a blunt blow must bring to break it */
export const blunt = (d: PaneDef) => { const a = Math.sqrt(Math.max(.05, d.w * d.h)); return d.kind === 'tempered' ? 85 * Math.pow(d.t / .008, 1.5) * (.7 + .3 * a) : d.kind === 'laminated' ? 1100 * d.t / .008 : 11 * Math.pow(d.t / .005, 1.5) * (.6 + .4 * a); };
const SOLIDSTYLE = /wood|steel|back|slat|roll|panel|garage/;
export const glazed = (o: any) => (o.type === 'window' || o.type === 'shopfront' || o.type === 'balcony_door' || o.type === 'door') && !(o.type === 'door' && !/glass|patio|iron_glass/.test(o.style ?? '')) && !SOLIDSTYLE.test(o.type === 'door' ? '' : o.style ?? '') && o.door?.swing !== 'roll';

export class Glass {
  panes = new Map<string, Pane>(); jobs = 0; ms = 0; broken = 0; private t = 0; private near: Pane[] = [];
  constructor(private ctx: Ctx, private panels: Panels, private debris: Debris) { }

  // ---------------------------------------------------------------- which pane
  /** the pane a target stands for; a function = somebody else handles it */
  resolve(target: any, point: V3Like, dir: V3Like, o: GlassOpt): Pane | (() => boolean) | null {
    if (!target) return null; if (target instanceof Pane) return target; const c = this.ctx as any; const u = target.user; if (u?.pane instanceof Pane) return u.pane; const free = u?.glass ?? target.glassPane; if (free?.pos) return this.free(free);
    const e: Entity | null = target.kind ? target : target.entity ?? null; if (e && e.kind !== 'building') { if (e.kind === 'prop' || e.model) return () => !!c.destruct?.hitProp(e, { amount: o.type === 'bullet' ? 40 : 30, type: o.type ?? 'impact', point, dir, impulse: Math.sqrt((o.energy ?? 60) * 2), source: o.source ?? null }); if (e.kind === 'vehicle' || e.damage) return () => { const v = e as any; if (v.smash && target.kind) { v.smash(this.windowOf(v, point)); return true; } v.damage?.({ amount: 25, type: o.type ?? 'melee', point, dir, impulse: 20, source: o.source ?? null }); return true; }; }
    if (target.pos && target.w > 0 && target.h > 0) return this.free(target); if (target.bldg !== undefined && target.opening !== undefined) return this.ofOpening(target.bldg, target.opening, target.pane ?? 0, target.level, target.wall);
    if (target.body !== undefined && target.point) { const ref = this.panels.refOf(target as Hit); if (ref) return this.atWall(ref); } return null;
  }
  private windowOf(v: any, p: V3Like): any { return v.paneAt?.(p) ?? p; }
  free(s: PaneSpec): Pane { const key = s.key ?? `free:${s.pos[0].toFixed(2)},${s.pos[1].toFixed(2)},${s.pos[2].toFixed(2)}`; let p = this.panes.get(key); if (p) return p; const q = s.quat ? [s.quat[0], s.quat[1], s.quat[2], s.quat[3]] : [0, Math.sin((s.yaw ?? 0) / 2), 0, Math.cos((s.yaw ?? 0) / 2)]; const m = typeof s.mat === 'string' ? hasMat(s.mat) ? mat(s.mat) : 0 : s.mat ?? 0; p = new Pane(key, [s.pos[0], s.pos[1], s.pos[2]], q, { w: s.w, h: s.h, t: s.thick ?? .005, kind: s.glass ?? 'float', poly: s.poly, tint: s.tint, mat: m || undefined, held: s.held ?? 15, seed: seedOf(key) }, s.light ?? this.lightAt(s.pos), null, s); this.panes.set(key, p); return p; }
  private lightAt(p: V3Like): number[] { const l = (this.ctx as any).interiors?.light?.(p); return l ? [l.day ?? 0, l.lamp ?? 0, l.sky ?? .2] : [0, 0, 1]; }
  /** pane under a point of an exterior wall */
  atWall(ref: WallRef): Pane | null { const p = this.panels.get(ref); if (!p) return null; let best: any = null, bd = .12; for (const o of p.info.openings ?? []) { if (!glazed(o)) continue; const dx = Math.max(o.s0 - ref.s, 0, ref.s - o.s1), dy = Math.max(o.y0 - ref.y, 0, ref.y - o.y1), d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = o; } } if (!best) return null; const [nc, nr] = best.panes ?? [1, 1], c = Math.min(nc - 1, Math.max(0, Math.floor((ref.s - best.s0) / (best.s1 - best.s0) * nc))), r = Math.min(nr - 1, Math.max(0, Math.floor((ref.y - best.y0) / (best.y1 - best.y0) * nr))); return this.build(p, best, r * nc + c); }
  ofOpening(bldg: string, id: number, pane: number, level?: number, wall?: number): Pane | null { const plan = (this.ctx as any).buildings?.planNow?.(bldg); if (!plan) return null; for (const L of plan.levels) { if (level !== undefined && L.index !== level) continue; for (let w = 0; w < L.walls.length; w++) { if (wall !== undefined && w !== wall) continue; const o = L.walls[w].openings.find((q: any) => q.id === id); if (o) { const p = this.panels.get({ bldg, level: L.index, kind: 'ext', wall: w, s: 0, y: 0 }); return p ? this.build(p, o, pane) : null; } } } return null; }
  /** pane i of an opening */
  build(p: Panel, o: any, i: number): Pane | null {
    const key = `${p.ref.bldg}|${p.ref.level}|${p.ref.wall}|${o.id}|${i}`, ex = this.panes.get(key); if (ex) return ex; const c = this.ctx as any, b = this.panels.b.get(p.ref.bldg), mask = b?.glass[o.id] ?? 0; if (mask === -1 || mask & 1 << i || b && p.ref.level >= b.top) return null; const at = { bldg: p.ref.bldg, level: p.ref.level, wall: p.ref.wall, opening: o.id, pane: i };
    let s: PaneSpec | null = null; try { s = c.buildings?.pane?.(p.ref.bldg, o.id, i, p.ref.level, p.ref.wall) ?? null; } catch { /* derived below */ }
    if (!s) { const [nc, nr] = o.panes ?? [1, 1], f = o.style === 'curtain' ? .03 : .045, W = (o.s1 - o.s0) / nc, H = (o.y1 - o.y0) / nr, cx = i % nc, cy = Math.floor(i / nc); let fd = [.1, .16]; const pw = c.buildings?.planNow?.(p.ref.bldg)?.levels?.find((l: any) => l.index === p.ref.level)?.walls?.[p.ref.wall]; if (pw) try { fd = frameDepth(pw, o) as any; } catch { /* default */ } s = { pos: p.world(o.s0 + W * (cx + .5), o.y0 + H * (cy + .5), -(fd[0] + fd[1]) / 2), quat: p.q, w: Math.max(.08, W - f * 2), h: Math.max(.08, H - f * 2) }; }
    const seed = seedOf(key), g = glassOf(o, s.w, s.h, seed); const n = new Pane(key, [s.pos[0], s.pos[1], s.pos[2]], Array.from(s.quat ?? p.q), { w: s.w, h: s.h, t: s.thick ?? g.t, kind: s.glass ?? g.kind, poly: s.poly, tint: s.tint, held: 15, seed }, this.lightAt(p.world(o.s0 + .2, o.y0 + .3, .15)), at, s); this.panes.set(key, n); return n;
  }

  // ---------------------------------------------------------------- blows
  hit(target: any, point: V3Like, dir: V3Like, o: GlassOpt = {}): boolean {
    const p = this.resolve(target, point, dir, o); if (!p) return false; if (typeof p === 'function') return p(); return this.strike(p, point, dir, o); }
  strike(p: Pane, point: V3Like, dir: V3Like, o: GlassOpt = {}): boolean {
    if (p.state === 2) return false; if (p.busy) { p.again ??= () => this.strike(p, point, dir, o); return true; } const bullet = o.type === 'bullet', e = o.energy ?? (bullet ? 450 : o.type === 'melee' ? 90 : 80), l = p.local(point), d = p.def; const h: GlassHit = { x: Math.max(-d.w / 2 * .98, Math.min(d.w / 2 * .98, l[0])), y: Math.max(-d.h / 2 * .98, Math.min(d.h / 2 * .98, l[1])), e, r: o.r ?? (bullet ? .005 : .05), bullet }; p.hits.push(h); if (p.hits.length > 9) p.hits.shift(); const lim = blunt(d); p.dmg += bullet ? d.kind === 'laminated' ? lim * .035 : d.kind === 'tempered' ? lim * 2 : lim * (.36 + .5 * r3(p.hits.length, 1, d.seed)) / Math.max(.8, d.w * d.h) : e; let st = 0;
    if (o.force) st = o.force === 'break' ? 2 : 1; else if (p.dmg >= lim) st = 2; else if (bullet || p.dmg > lim * (d.kind === 'laminated' ? .03 : d.kind === 'tempered' ? 9 : .55)) st = 1; if (!st || st < p.state) return false; this.go(p, st, dir, o, h); return true; }
  private go(p: Pane, st: number, dir: V3Like, o: GlassOpt, h: GlassHit) {
    const c = this.ctx, w = this.world(p, h.x, h.y), cam = c.view.pos, dist = Math.hypot(p.pos[0] - cam[0], p.pos[1] - cam[1], p.pos[2] - cam[2]), A = p.def.w * p.def.h; p.state = st; this.broken += st === 2 ? 1 : 0; const D = [dir[0], dir[1], dir[2]], fx: any = c.fx; const show = () => {
    if (p.gone) return;
    if (!o.quiet) c.events.emit('glass', { pos: w, energy: st === 2 ? Math.max(20, 18 * A * (p.def.t / .005) + Math.min(400, h.e) * .1) : 5 + Math.min(20, h.e * .02), area: A, kind: p.def.kind, broken: st === 2, by: o.source ?? null, own: true });
    if (st === 2) { const sp = this.spread(p); fx?.burst('glass_shards', w, { dir: D, n: Math.round(Math.min(70, 14 + A * 16)), scale: 1, vel: [D[0] * (o.speed ?? 1.2), 0, D[2] * (o.speed ?? 1.2)], spread: sp.map(v => v * .7) }); fx?.burst('glass_dust', w, { dir: D, scale: 1, spread: sp.map(v => v * .5) }); } else fx?.burst('glass_dust', w, { dir: D.map(v => -v), scale: .5 }); }; if (o.due && !o.due.landed) void o.due.hit.then(show); else show();
    const detail = dist < 22 ? 1 : dist < 45 ? .55 : dist < 90 ? .3 : 0; if (!detail) { this.hide(p); return; } p.busy = true; const job: GlassJob = { def: p.def, hits: p.hits, mode: st === 2 ? 'break' : 'crack', detail, cook: true, light: p.light }; void this.run(p, job, D, o, h, w); }
  private async run(p: Pane, job: GlassJob, D: number[], o: GlassOpt, h: GlassHit, w: number[]) {
    const t0 = performance.now(); let out: GlassOut | null = null; this.jobs++; if (o.held !== undefined) job.def = { ...p.def, held: o.held }; try { out = await this.ctx.jobs.run<GlassOut>('destruct.glass', job, { priority: 9 }); } catch (e) { console.error('[destruct] glass job', e); } this.jobs--; this.ms = this.ms * .8 + (performance.now() - t0) * .2; if (p.gone) return; if (o.due && !o.due.landed) { await o.due.hit; if (p.gone) return; }
    this.hide(p); this.still(p, out, job.mode !== 'break'); if (out && job.mode === 'break') this.fall(p, out, D, o, h, w); p.busy = false; const a = p.again; p.again = null; a?.(); }
  /** takes the intact pane out of the owner's mesh */
  private hide(p: Pane) { if (p.hidden) return; p.hidden = true; if (p.at) { const b = this.panels.bld(p.at.bldg); if (b.glass[p.at.opening] !== -1) b.glass[p.at.opening] = p.at.pane > 30 ? -1 : (b.glass[p.at.opening] ?? 0) | 1 << p.at.pane; b.touch(); void this.panels.refresh(p.at.bldg, p.at.level); } else p.spec?.remove?.(); const P = this.ctx.physics as any; if (p.state === 2 && p.at) P?.ghost?.(p.pos, [p.def.w / 2, p.def.h / 2, .08], p.q, .5); }
  /** an intact pane whose opening is ours from now on: the builders no longer draw it. Call it when their mesh without it stands */
  async keep(p: Pane) { if (p.state || p.busy) return; p.hidden = true; p.state = 1; p.hits = []; p.busy = true; let o: GlassOut | null = null; try { o = await this.ctx.jobs.run<GlassOut>('destruct.glass', { def: p.def, hits: [], mode: 'pane', detail: 1, light: p.light } as GlassJob, { priority: 9 }); } catch (e) { console.error('[destruct] pane', e); } p.busy = false; if (p.gone || p.state !== 1) return; this.still(p, o, true); const a = p.again; p.again = null; a?.(); }
  /** what stands in the frame */
  private still(p: Pane, out: GlassOut | null, solid: boolean) { const S = this.ctx.gfx.scene, P = this.ctx.physics as any, old = p.chunk; p.chunk = out?.still && !(p.bare && !solid) ? S.addChunk(out.still, p.pos, { quat: p.q as any, maxDist: 85, tag: 'destruct', priority: 5 }) : null; if (old) S.removeChunk(old); if (solid && !p.body && P?.n) p.body = P.add({ shape: { type: 'box', half: [p.def.w / 2, p.def.h / 2, Math.max(.008, p.def.t / 2)] }, pos: p.pos, quat: p.q, motion: 'static', layer: LAYER.glass, surface: PS.glass, user: { pane: p } }); if (!solid && p.body) { P?.remove(p.body); p.body = 0; } }
  private world(p: Pane, x: number, y: number): number[] { const [a, b, c, w] = p.q, tx = 2 * (-c * y), ty = 2 * (c * x), tz = 2 * (a * y - b * x); return [p.pos[0] + x + w * tx + b * tz - c * ty, p.pos[1] + y + w * ty + c * tx - a * tz, p.pos[2] + w * tz + a * ty - b * tx]; }
  private spread(p: Pane) { const n = p.n, w = p.def.w / 2, h = p.def.h / 2; return Math.abs(n[1]) > .7 ? [w, .03, h] : [Math.abs(n[2]) * w + .02, h, Math.abs(n[0]) * w + .02]; }
  private fall(p: Pane, out: GlassOut, D: number[], o: GlassOpt, h: GlassHit, w: number[]) {
    const n = p.n, blast = o.type === 'explosion', dice = p.def.kind === 'tempered', sp = o.speed ?? (h.bullet ? 1.6 : Math.min(5, .4 + Math.sqrt(h.e) * .09)), bv = p.spec?.vel ?? [0, 0, 0], side = Math.sign(D[0] * n[0] + D[1] * n[1] + D[2] * n[2]) || 1, base = p.pos[1] - p.def.h / 2, R = () => Math.random() - .5, reach = h.bullet ? .12 : .16 + (o.r ?? .05) * 1.6;
    const launch = (_i: number, q: number[], v: number[], om: number[]) => { const d = Math.hypot(q[0] - w[0], q[1] - w[1], q[2] - w[2]), k = blast || (o.speed ?? 0) > 3 ? .55 + .45 * Math.random() : Math.exp(-d / reach) * (.7 + .6 * Math.random()), g = dice ? R() + R() + R() : 0, push = blast ? side * .6 : dice ? side * .22 + g * .95 : side * (.10 + .25 * Math.random()), sw = blast ? 1.6 : dice ? .75 : .22; for (let a = 0; a < 3; a++) v[a] = bv[a] + D[a] * sp * k + n[a] * push + R() * sw; v[1] += blast ? R() * 1.4 : 0; const s = blast ? 9 : dice ? 1.4 : 2.2; om[0] = R() * s; om[1] = R() * s; om[2] = R() * s; };
    const hold = (_i: number, q: number[]) => { if (blast) return Math.random() * .02; const d = Math.hypot(q[0] - w[0], q[1] - w[1], q[2] - w[2]), up = Math.max(0, (q[1] - base) / Math.max(.3, p.def.h)); return dice ? .012 + d * .035 + Math.random() * .03 : Math.max(0, d - reach) * .10 + (Math.random() < .14 ? .25 + Math.random() * 1.6 : Math.random() * .10) * (.3 + up) + (d < reach ? 0 : .05); };
    const light: [number, number, number] = [Math.max(.0, p.light[0]), p.light[1], Math.max(.25, p.light[2])], opt = { origin: p.pos, quat: p.q, launch, hold, light, owner: o.source ?? null, surface: PS.glass, friction: .35, brittle: dice ? .7 : 1.6, tag: { glass: p.key } }; const from = new Map<number, { b: any; i: number }>(); for (const f of out.falling) { const b = this.debris.spawn(f, { ...opt, tiny: .045 }); if (b) f.frags.forEach((g, i) => { if (g.tag !== undefined && g.r >= .045) from.set(g.tag, { b, i }); }); } for (const f of out.dust) this.debris.spawn(f, { ...opt, tiny: 9, maxDist: 32, hold: (i, q) => hold(i, q) * .6, parent: i => { const t = f.frags[i].tag; return t === undefined ? null : from.get(t) ?? null; } }); }
  /** a wall lost this opening: frame and glass come down together */
  opening(p: Panel, o: any, blow: BlowX, /** only these panes */ which?: (i: number) => boolean) { if (!glazed(o)) return; const [nc, nr] = o.panes ?? [1, 1], b = this.panels.bld(p.ref.bldg), m = b.glass[o.id] ?? 0; if (m === -1) return; const cam = this.ctx.view.pos; const D = p.dirOut(blow.dir[0], blow.dir[1], blow.dir[2] || -1), l = Math.hypot(D[0], D[1], D[2]) || 1; for (let i = 0; i < Math.min(31, nc * nr); i++) { if (which && !which(i)) continue; const g = i < 12 ? this.build(p, o, i) : this.panes.get(`${p.ref.bldg}|${p.ref.level}|${p.ref.wall}|${o.id}|${i}`); if (!g) continue; g.bare = true; if (g.state === 2) { this.shed(g); continue; } g.hidden = true; if (Math.hypot(g.pos[0] - cam[0], g.pos[2] - cam[2]) > 80) { g.state = 2; continue; } this.strike(g, g.pos, D.map(v => v / l), { force: 'break', type: blow.kind === 'explosion' ? 'explosion' : 'impact', energy: 300, speed: Math.min(9, blow.speed ?? 3), held: 0, quiet: i > 0, source: blow.owner ?? null, due: blow.due }); } }
  /** pressure wave: every pane that sees the charge */
  blast(p: number[], power: number, see: (q: V3Like) => number, owner: Entity | null) {
    const c = this.ctx as any, R = 24 * Math.pow(power, .5) + 2, L: { p: Pane; d: number; k: number }[] = []; const test = (g: Pane) => { if (g.state === 2) return; const dx = g.pos[0] - p[0], dy = g.pos[1] - p[1], dz = g.pos[2] - p[2], d = Math.max(.4, Math.hypot(dx, dy, dz)); if (d > R) return; const n = g.n, f = .5 + .5 * Math.abs((n[0] * dx + n[1] * dy + n[2] * dz) / d), side = (n[0] * dx + n[1] * dy + n[2] * dz) > 0 ? .55 : 1; let k = R * f * side / d * (g.def.kind === 'tempered' ? .62 : g.def.kind === 'laminated' ? .4 : 1) * (.75 + .5 * Math.random()); if (k < .8) return; k *= see([g.pos[0] - dx / d * .3, g.pos[1] - dy / d * .3, g.pos[2] - dz / d * .3]) < .5 ? .42 : 1; if (k > .8) L.push({ p: g, d, k }); };
    for (const g of this.panes.values()) if (!g.at) test(g); if (c.buildings?.near && c.buildings.planNow) for (const rec of c.buildings.near(p, R)) { let plan: any; try { plan = c.buildings.planNow(rec.id); } catch { continue; } if (!plan) continue; const O = plan.origin; const top = this.panels.b.get(rec.id)?.top ?? 1e9; for (const lv of plan.levels) { const y = O[1] + lv.y; if (lv.index >= top || y > p[1] + R || y + lv.h < p[1] - R) continue; for (let w = 0; w < lv.walls.length; w++) { const W = lv.walls[w]; if (!W.openings.length) continue; const mx = O[0] + (W.a[0] + W.b[0]) / 2 - p[0], mz = O[2] + (W.a[1] + W.b[1]) / 2 - p[2]; if (Math.hypot(mx, mz) - W.len / 2 > R) continue; let pn: Panel | null = null; for (const o of W.openings) { if (!glazed(o)) continue; const s = (o.s0 + o.s1) / 2 / W.len, ox = O[0] + W.a[0] + (W.b[0] - W.a[0]) * s, oz = O[2] + W.a[1] + (W.b[1] - W.a[1]) * s; if (Math.hypot(ox - p[0], y + (o.y0 + o.y1) / 2 - p[1], oz - p[2]) > R) continue; pn ??= this.panels.get({ bldg: rec.id, level: lv.index, kind: 'ext', wall: w, s: 0, y: 0 }); if (!pn) break; const [nc, nr] = o.panes ?? [1, 1]; for (let i = 0; i < Math.min(31, nc * nr); i++) { const g = this.build(pn, o, i); if (g) test(g); } } } } }
    if (!L.length) return; const cam = this.ctx.view.pos, dc = (g: Pane) => Math.hypot(g.pos[0] - cam[0], g.pos[1] - cam[1], g.pos[2] - cam[2]); L.sort((a, b) => dc(a.p) - dc(b.p)); const full = Math.round(6 + this.debris.max * .03); let n = 0; for (const { p: g, d, k } of L) { const v = [g.pos[0] - p[0], g.pos[1] - p[1], g.pos[2] - p[2]].map(x => x / d), brk = k > (g.def.kind === 'laminated' ? 1.6 : 1), sp = Math.min(16, 1.2 + 3.2 * k); if (!brk) { if (n++ < full) this.strike(g, this.world(g, (Math.random() - .5) * g.def.w * .5, (Math.random() - .5) * g.def.h * .5), v, { force: 'crack', type: 'explosion', energy: 50, quiet: n > 5, source: owner }); continue; }
      if (n < full) { n++; this.strike(g, this.world(g, (Math.random() - .5) * g.def.w * .4, (Math.random() - .5) * g.def.h * .4), v, { force: 'break', type: 'explosion', energy: 500 * k, speed: sp, quiet: n > 7, source: owner }); } else { g.state = 2; this.broken++; if (n++ < full * 4) this.ctx.fx?.burst('glass_shards', g.pos, { dir: v, vel: v.map(x => x * sp * .6), n: 24, spread: this.spread(g) } as any); this.hide(g); } } }

  // ---------------------------------------------------------------- physics hooks and upkeep
  /** N·s a pane can take from something of mass m, −1 = this is no pane */
  limit(h: Hit, m: number): number { if (h.surface !== PS.glass) return -1; const p = this.resolve(h, h.point, [0, 0, 1], {}); if (!p || typeof p === 'function') return -1; return Math.sqrt(2 * Math.max(3, blunt(p.def) - p.dmg) * Math.min(m, 400)); }
  ram(h: Hit, dir: V3Like, J: number, speed: number, r: number, by: Entity | null): boolean { const p = this.resolve(h, h.point, dir, {}); if (!p || typeof p === 'function') return false; return this.strike(p, h.point, dir, { energy: J, type: 'impact', r, speed: Math.min(9, speed * .6), source: by }); }
  update(dt: number) { if ((this.t -= dt) > 0) return; this.t = .7; const cam = this.ctx.view.pos; let n = 0; for (const p of this.panes.values()) { if (!p.state || p.busy) continue; const d = Math.hypot(p.pos[0] - cam[0], p.pos[1] - cam[1], p.pos[2] - cam[2]); if (d > 110 && (p.chunk || p.body)) { if (p.chunk) this.ctx.gfx.scene.removeChunk(p.chunk); p.chunk = null; if (p.body && d > 180) { this.ctx.physics?.remove(p.body); p.body = 0; } p.rim = 1; } else if (d < 85 && !p.chunk && p.rim && n < 3) { n++; p.rim = 0; p.busy = true; const job: GlassJob = { def: p.def, hits: p.hits, mode: p.state === 2 ? 'rim' : p.hits.length ? 'crack' : 'pane', detail: .6, light: p.light }; void this.ctx.jobs.run<GlassOut>('destruct.glass', job, { priority: 3 }).then(o => { p.busy = false; if (!p.gone) this.still(p, o, p.state === 1); }).catch(() => { p.busy = false; }); } } }
  /** the frame of a broken pane has gone: what was left in it falls out */
  drop(s: PaneSpec) { const p = s.key ? this.panes.get(s.key) : null; if (p) this.shed(p); }
  private shed(p: Pane) { p.bare = true; if (p.state !== 2 || !p.chunk) return; this.ctx.gfx.scene.removeChunk(p.chunk); p.chunk = null; p.rim = 0; this.ctx.fx?.burst('glass_shards', p.pos, { dir: [0, -1, 0], n: 16, spread: this.spread(p) } as any); }
  /** panes of a wall that no longer exists */
  dropLevel(bldg: string, level: number, gone?: (at: { level: number; wall: number; op: number }) => boolean) { for (const [k, p] of this.panes) if (p.at?.bldg === bldg && p.at.level >= level && (!gone || gone(p.at as any))) { p.gone = true; if (p.chunk) this.ctx.gfx.scene.removeChunk(p.chunk); if (p.body) this.ctx.physics?.remove(p.body); p.chunk = null; p.body = 0; this.panes.delete(k); } }
  /** panes in a region, for fire and scripts */
  around(p: V3Like, r: number, out: Pane[] = this.near): Pane[] { out.length = 0; for (const q of this.panes.values()) if (Math.hypot(q.pos[0] - p[0], q.pos[1] - p[1], q.pos[2] - p[2]) < r) out.push(q); return out; }
  save() {
    // The player may save again before a distant building has streamed back in.
    const panes = new Map<string, any[]>();
    for (const s of this.pending) {
      const key = [s.bldg, s.level, s.wall, s.op, s.i].join('|');
      panes.set(key, [key, s.st, s.H]);
    }
    for (const p of this.panes.values()) if (p.state && p.at) {
      panes.set(p.key, [p.key, p.state, p.hits.map(h => [+h.x.toFixed(3), +h.y.toFixed(3), Math.round(h.e), h.r, h.bullet ? 1 : 0])]);
    }
    return [...panes.values()].slice(-600);
  }
  clear() { for (const p of this.panes.values()) { p.state = 2; if (p.chunk) this.ctx.gfx.scene.removeChunk(p.chunk); if (p.body) this.ctx.physics?.remove(p.body); p.chunk = null; p.body = 0; p.gone = true; } this.panes.clear(); this.pending = []; }
  load(L: any[]) { for (const [key, st, H] of L ?? []) { const [bldg, level, wall, op, i] = String(key).split('|'); this.pending.push({ bldg, level: +level, wall: +wall, op: +op, i: +i, st, H }); } }
  pending: { bldg: string; level: number; wall: number; op: number; i: number; st: number; H: number[][] }[] = [];
  /** loaded panes get their shards back when the building is known */
  restore() {
    const B = (this.ctx as any).buildings;
    if (!this.pending.length || !B?.planNow) return;
    const cam = this.ctx.view.pos;
    let n = 0;
    this.pending = this.pending.filter(s => {
      if (n >= 7) return true;
      const origin = B.planNow(s.bldg)?.origin;
      if (!origin || Math.hypot(origin[0] - cam[0], origin[2] - cam[2]) >= 160) return true;
      n++;
      const b = this.panels.bld(s.bldg), keep = b.glass[s.op];
      delete b.glass[s.op];
      const p = this.ofOpening(s.bldg, s.op, s.i, s.level, s.wall);
      if (keep !== undefined) b.glass[s.op] = keep;
      if (p && !p.state) {
        p.state = s.st;
        p.hidden = true;
        p.rim = 1;
        p.hits = s.H.map(h => ({ x: h[0], y: h[1], e: h[2], r: h[3], bullet: !!h[4] }));
      }
      return false;
    });
  }
}
