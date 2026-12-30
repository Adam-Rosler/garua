// What the city remembers: wrecked walls, heaps, broken furniture and burnt places are kept while one is away and in the savegame,
// come back when somebody walks up to them, and are cleared by the city crews after a day. Ruins get a fence.
import type { Ctx, V3Like } from '../core/types';
import { inside, type Collapses, type Fallen } from './collapse';
import type { WallOut, WallJob } from './destruct.jobs';
import type { Batch, Debris } from './debris';
import type { Fires } from './fire';
import type { Glass } from './glass';
import type { Joinery } from './joinery';
import type { Panels } from './panels';
import type { Props } from './props';
import type { Structure } from './structure';
import { runs, unruns } from './wall';

/** how a heap of wall pieces can be made again: the job that broke it, and where every piece lies */
export interface WallRec { k: string; s: { g: string; f: string; d: number[][]; x: number[] }; c: string; f: string; b: any; o: any; j: number }
interface Heap { /** minute of the game clock */ t: number; o: number[]; w?: WallRec; /** a broken prop: model, variant, key, scale, tint */ m?: string; v?: number; key?: string; at?: any; tint?: number; st?: string; /** 7 numbers per piece: 5 mm steps from o, quaternion × 120, all zero = lost */ p: number[]; n?: number }
export interface MemoryHost { panels: Panels; debris: Debris; glass: Glass; joinery: Joinery; props: Props; collapses: Collapses; structure: Structure; fires: Fires; cliff?: { save(): any; load(d: any): void } }
const DAY = 1440, KEEP = 90;
const R5 = (v: number) => Math.round(v * 200), K = (v: number) => Math.round(v * 120);

export class Memory {
  /** heaps that are not in the world at the moment */ stash: Heap[] = []; /** broken street furniture: key → minute */ gone = new Map<string, number>(); private t = 0; private fences = new Map<Fallen, any[]>(); cleaned = 0;
  // Keep the records serializable until the worker has actually returned their pieces.
  // Each load owns its own set, even when loading the very same save twice.
  private restoring = new Set<Heap>();
  constructor(private ctx: Ctx, private h: MemoryHost) { h.props.onGone = (key) => { this.gone.set(key, this.now); }; }
  /** minutes of the game clock */
  get now(): number { const c = this.ctx as any, m = c.game?.clock?.minutes; if (typeof m === 'number') return m; const e = c.env; return ((e.hours ?? (e.day - 1) * 24 + e.tod)) * 60; }
  private dist(p: ArrayLike<number>) { const c = this.ctx.view.pos; return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); }
  /** can the player see this place */
  private seen(p: ArrayLike<number>, r = 1.5) { const d = this.dist(p); if (d < 14 + r) return true; if (d > 260) return false; const g = this.ctx.gfx as any, r2 = g.renderer ?? g; try { return r2.visible ? !!r2.visible([p[0] - r, p[1] - r, p[2] - r], [p[0] + r, p[1] + r, p[2] + r]) : d < 120; } catch { return d < 120; } }

  // ---------------------------------------------------------------- once a second
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = .9; const h = this.h; h.structure.resume(); h.collapses.resume(); h.panels.restore(); h.glass.restore(); this.wake(); this.sweep(); const c = this.ctx as any, cam = c.view.pos; h.fires.repaint(c.world?.propsNear?.(cam, 45) ?? []);
    if (this.gone.size && c.interiors?.propsNear) for (const e of c.interiors.propsNear(cam, 26) ?? []) if (e.key !== undefined && e.state !== 'gone' && this.gone.has(String(e.key))) { e.remove?.(); e.state = 'gone'; }
  }
  /** heaps come back when somebody is near */
  private wake() {
    const restoring = this.restoring;
    if (restoring.size >= 2 || !this.stash.length) return;
    let best = -1, bd = 120;
    for (let i = 0; i < this.stash.length; i++) {
      const d = this.dist(this.stash[i].o);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return;
    const s = this.stash.splice(best, 1)[0];
    restoring.add(s);
    const work = s.w ? this.heap(s, restoring) : this.wreck(s);
    void work.catch(e => { console.warn('[destruct] memory', e); return false; }).then(ok => {
      restoring.delete(s);
      if (this.restoring !== restoring || ok) return;
      const n = s.n ?? 0;
      if (n < 3) this.stash.push({ ...s, n: n + 1 });
    });
  }
  private async heap(s: Heap, restoring: Set<Heap>): Promise<boolean> {
    const w = s.w!, [bldg, level, kind, wall] = w.k.split('|'), ref: any = { bldg, level: +level, kind, wall: +wall, s: 0, y: 0 }, p = this.h.panels.get(ref); if (!p) return false; const job: WallJob = { def: p.def, state: { g: unruns(w.s.g), f: unruns(w.s.f), d: w.s.d, x: w.s.x }, core: unruns(w.c), fin: unruns(w.f), blow: w.b, light: { out: p.light[0], inn: p.light[1] }, frag: w.o, bare: true };
    const out = await this.ctx.jobs.run<WallOut>('destruct.wall', job, { priority: 2 }), f = out?.batches[w.j];
    if (this.restoring !== restoring || p.dead || !f || f.frags.length * 7 !== s.p.length) return true;
    this.h.debris.spawn(f, { origin: p.info.o, quat: p.q, poses: unpose(s.p, s.o), light: [Math.max(p.light[0][0], p.light[1][0]), Math.max(p.light[0][1], p.light[1][1]), Math.max(p.light[0][2], p.light[1][2])], tag: { panel: p, rec: w, t: s.t } });
    restoring.delete(s);
    return true;
  }
  private async wreck(s: Heap): Promise<boolean> { return this.h.props.revive(s.m!, s.v ?? 0, s.key ?? '', s.at, unpose(s.p, s.o), s.st ?? '', s.tint, s.t); }

  // ---------------------------------------------------------------- city crews
  /** after a day the small stuff is gone, after three the street furniture stands again; nobody sees them do it */
  private sweep() {
    const now = this.now, D = this.h.debris, old: Batch[] = []; let n = 0, tris = 0; for (const b of D.batches) { b.t0 ??= b.tag?.t ?? now; if (b.t0! > now + 5) b.t0 = now; if (b.o.keep && b.tag?.fall || b.tag?.cliff !== undefined) continue; n++; for (const p of b.parts) tris += p.lod[0] / 3; if (b.live || b.held || b.anim || b.busy) continue; const age = now - b.t0!; if (age > DAY && !this.seen(b.at(0), 2)) { D.remove(b); this.cleaned++; } else old.push(b); }
    // memory: what lies far away is kept as numbers
    if (n > KEEP || tris > 1.1e6) { old.sort((a, b) => this.dist(b.origin) - this.dist(a.origin)); for (const b of old.slice(0, 4)) if (this.dist(b.origin) > 130) { const r = this.record(b); if (r) this.stash.push(r); D.remove(b); } }
    this.stash = this.stash.filter(s => now - s.t < DAY); const W = (this.ctx as any).world; let k = 0; for (const [key, t] of this.gone) { if (now - t < DAY * 3) continue; if (!/^-?\d+_-?\d+#\d+$/.test(key)) { this.gone.delete(key); this.h.props.places.delete(key); continue; } const at = this.h.props.places.get(key); if (at && this.seen(at, 2)) continue; if (k++ > 3) break; W?.restoreProp?.(key); this.gone.delete(key); this.h.fires.charred.delete(key); this.h.props.places.delete(key); }
    for (const L of this.h.collapses.all.values()) for (const f of L) { if (f.phase === 'rest' && !this.fences.has(f) && now - (f.r.t ?? now) > 300 && !this.seen([(f.box[0] + f.box[3]) / 2, f.o[1] + 1, (f.box[2] + f.box[5]) / 2], 9)) this.fence(f); }
    for (const [f, L] of this.fences) if (f.dead || f.phase !== 'rest') { for (const e of L) e?.remove?.(); this.fences.delete(f); }
  }
  /** builders' fence around what has fallen, on the side of the street, with water barriers where cars pass */
  fence(f: Fallen) {
    const c = this.ctx as any, W = c.world, B = c.buildings, list: any[] = []; this.fences.set(f, list); if (!W?.addProp) return; const pts: number[][] = []; for (const b of f.batches) for (let i = 0; i < b.n; i++) if (b.alive(i) && b.r[i] > .25) { const p = b.at(i); if (p[1] > f.o[1] - .4 && p[1] < f.o[1] + 6) for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push([p[0] + a * b.r[i] * .8, p[2] + e * b.r[i] * .8]); }
    const O = f.plan.origin; for (const w of f.plan.levels[0].walls) if (w.cls !== 'P') pts.push([O[0] + w.a[0], O[2] + w.a[1]], [O[0] + w.b[0], O[2] + w.b[1]]); if (pts.length < 3) return; const H = hull(pts), cx = H.reduce((a, p) => a + p[0], 0) / H.length, cz = H.reduce((a, p) => a + p[1], 0) / H.length, near = (B.near?.([cx, f.o[1], cz], 45) ?? []).map((r: any) => ({ id: r.id ?? r.rec?.id, poly: r.poly ?? r.rec?.poly })).filter((r: any) => r.poly); const own = f.r.id; let per = 0; const L: number[] = [0]; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(per); }
    const at = (s: number, off: number) => { let i = 0; while (i < H.length - 1 && L[i + 1] < s) i++; const a = H[i], b = H[(i + 1) % H.length], l = L[i + 1] - L[i] || 1, u = (s - L[i]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; let nx = dz, nz = -dx; const mx = a[0] + dx * l * u, mz = a[1] + dz * l * u; if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; } return [mx + nx * off, mz + nz * off, nx, nz]; };
    const M = 3.62, n = Math.max(3, Math.round(per / M)), step = per / n; for (let i = 0; i < n; i++) { const p = at((i + .5) * step, 1), q = at(i * step, 1), r = at(((i + 1) % n) * step, 1), dx = r[0] - q[0], dz = r[1] - q[1], y = W.groundY(p[0], p[1]); if (!isFinite(y) || Math.abs(y - f.o[1]) > 5) continue; const x = (q[0] + r[0]) / 2, z = (q[1] + r[1]) / 2; let bad = false; for (const o of near) { if (o.id === own && !f.r.region) continue; for (const [a, b] of [[x, z], [q[0], q[1]], [r[0], r[1]]]) if (inside(o.poly, a, b)) { bad = true; break; } if (bad) break; } if (bad) continue; list.push(W.addProp({ model: 'construction_fence', pos: [x, W.groundY(x, z), z], yaw: Math.atan2(-dz, dx), scale: Math.min(1.12, Math.max(.8, Math.hypot(dx, dz) / M)) })); if (i % 3 === 1 && W.surface && W.streets?.at) { const s = at((i + .5) * step, 2.6), st = W.streets.at(s[0], s[1]); if (st && st.dist < 5) list.push(W.addProp({ model: 'barrier_water', pos: [s[0], W.groundY(s[0], s[1]), s[1]], yaw: Math.atan2(-dz, dx) + .1 * (i % 5 - 2), tint: i % 2 ? [.85, .24, .04] : undefined })); } }
    f.r.f = 1;
  }

  // ---------------------------------------------------------------- savegame
  private record(b: Batch): Heap | null {
    const g = b.tag, o = b.origin.map(v => +v.toFixed(2)), t = Math.round(b.t0 ?? this.now), p: number[] = []; if (!g || !g.rec && !g.prop) return null; for (let i = 0; i < b.n; i++) { const k = i * 7, q = b.pose; if (!b.alive(i)) p.push(0, 0, 0, 0, 0, 0, 0); else p.push(R5(q[k] - o[0]), R5(q[k + 1] - o[1]), R5(q[k + 2] - o[2]), K(q[k + 3]), K(q[k + 4]), K(q[k + 5]), K(q[k + 6])); }
    if (g.rec) return { t, o, w: g.rec, p }; const w = this.h.props.of(b); if (!w) return null; let st = ''; for (let i = 0; i < b.n; i++) st += b.stands(i) ? '1' : '0'; return { t, o, m: w.k.id, v: w.k.rec.mode === 'tree' ? w.variant : 0, key: w.key, at: { o: w.at.o.map(v => +v.toFixed(3)), q: w.at.q.map(v => +v.toFixed(5)), s: w.at.s }, tint: b.o.tint, st, p };
  }
  save(): any {
    const h = this.h, L: Heap[] = this.stash.slice();
    for (const b of h.debris.batches) {
      if (b.tag?.fall || b.tag?.cliff !== undefined) continue;
      b.t0 ??= this.now;
      const r = this.record(b);
      if (r) L.push(r);
    }
    // A restored prop can already be live while its promise is finishing.
    for (const pending of this.restoring) {
      if (!pending.key || !L.some(r => r.key === pending.key)) L.push(pending);
    }
    L.sort((a, b) => b.t - a.t);
    return { v: 2, walls: h.panels.save(), glass: h.glass.save(), frame: h.structure.save(), falls: h.collapses.save(), fire: h.fires.save(), heaps: L.slice(0, KEEP), gone: [...this.gone].map(([k, t]) => [k, Math.round(t), ...(h.props.places.get(k) ?? []).map(v => Math.round(v))]), cliff: h.cliff?.save() ?? null };
  }
  /** null = a city without a scratch */
  load(d: any) {
    this.restoring = new Set();
    const h = this.h; for (const L of this.fences.values()) for (const e of L) e?.remove?.(); this.fences.clear(); h.collapses.clear(); h.structure.clear(); h.fires.clear(); h.props.clear(); h.joinery.clear(); h.glass.clear(); h.debris.clear(); const dirty = h.panels.clear(); this.stash = []; this.gone.clear();
    if (d?.v === 2) { h.panels.load(d.walls); h.glass.load(d.glass); h.structure.load(d.frame); h.collapses.load(d.falls); h.fires.load(d.fire); this.stash = (d.heaps ?? []).slice(); for (const [k, t, x, y, z] of d.gone ?? []) { this.gone.set(k, t); if (z !== undefined) h.props.places.set(k, [x, y, z]); } } h.cliff?.load(d?.cliff ?? null);
    for (const id of new Set([...dirty, ...h.panels.b.keys()])) void h.panels.refresh(id, h.panels.levelsOf(id)); this.t = 0;
  }
}
const unpose = (p: number[], o: number[]) => { const q = new Float32Array(p.length); for (let k = 0; k < p.length; k += 7) { const l = Math.hypot(p[k + 3], p[k + 4], p[k + 5], p[k + 6]); if (!l) { q.fill(NaN, k, k + 7); continue; } for (let a = 0; a < 3; a++) q[k + a] = p[k + a] / 200 + o[a]; for (let a = 3; a < 7; a++) q[k + a] = p[k + a] / l; } return q; };
/** convex outline (Andrew) */
export function hull(P: number[][]): number[][] { const L = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (S: number[][]) => { const o: number[][] = []; for (const p of S) { while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; o.pop(); } o.push(p); } o.pop(); return o; }; return [...half(L), ...half(L.slice().reverse())]; }
export type { V3Like };
