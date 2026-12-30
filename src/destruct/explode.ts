// Explosions: one call does pressure wave, walls, glass, props, fire, light and sound.
import type { Ctx, Entity, V3Like } from '../core/types';
import { LAYER } from '../core/types';
import { dirs3 } from './geom';
import { keyOf, type Panel, type Panels } from './panels';
import type { Debris } from './debris';

export interface BlastHost { panels: Panels; debris: Debris; /** doors, gates, shutters, frames */ joinery?(p: number[], power: number, seen: (q: V3Like) => number, owner: Entity | null): void; glass?(p: number[], power: number, seen: (q: V3Like) => number, owner: Entity | null): void; props?(p: number[], power: number, owner: Entity | null): void; ignite?(p: V3Like, r: number, heat?: number): void }
const DIRS = dirs3(110), RAYS = new Float64Array(DIRS.length * 8), OUT = new Float64Array(DIRS.length * 8);
/** blast scale in kJ/m² at one metre */
export const blastA = (power: number) => 72 * Math.pow(power, 1.5);

export class Blasts {
  private later: { t: number; p: number[]; A: number; owner: Entity | null; skip: Set<string>; depth: number }[] = []; count = 0; /** the structure module listens here */ onBlast: ((p: number[], power: number) => void) | null = null;
  constructor(private ctx: Ctx, private h: BlastHost) { }
  clear() { this.later.length = 0; }
  /** power 0.15 fire bottle · 0.5 gas cylinder · 1 car tank / grenade · 3 tanker, demolition charge · 10 fuel station */
  explode(p0: V3Like, power: number, source: Entity | null = null, o: { fire?: boolean; quiet?: boolean; structure?: boolean } = {}) {
    const c = this.ctx, P = c.physics as any, p = [p0[0], p0[1], p0[2]]; power = Math.max(.02, Math.min(14, power)); this.count++; const R = 5.5 * Math.pow(power, .42) + 1.5;
    if (!o.quiet) { c.fx?.explosion(p, power); c.events.emit('explosion', { pos: p, power, source }); }
    // frozen heaps near the charge come alive before the wave hits them
    for (const b of [...this.h.debris.batches]) if (b.block >= 0 && b.tag?.cliff === undefined) { const m = b.chunk.min, x = b.chunk.max, d = Math.hypot(Math.max(m[0] - p[0], 0, p[0] - x[0]), Math.max(m[1] - p[1], 0, p[1] - x[1]), Math.max(m[2] - p[2], 0, p[2] - x[2])); if (d < R * .45) this.h.debris.thaw(b, p, R * .5); }
    if (P?.n) P.explosion(p, R, 1500 * Math.pow(power, .8), { source, damage: 210 * Math.pow(power, .62) });
    this.walls(p, blastA(power), source, new Set(), 0); const see = (q: V3Like) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], d = Math.hypot(dx, dy, dz) || 1; const hit = P?.n ? P.raycast(p, [dx / d, dy / d, dz / d], Math.max(.05, d - .12), LAYER.world) : null; return hit ? .22 : 1; };
    this.h.joinery?.(p, power, see, source); this.h.glass?.(p, power, see, source); this.h.props?.(p, power, source); if (o.fire !== false && power > .1) this.h.ignite?.(p, .8 + power * .9, Math.min(1, .35 + power * .3)); if (o.structure !== false) this.onBlast?.(p, power);
  }
  /** finds the walls that see the charge and lets the wave work on them; what opens lets the rest of the wave into the next room */
  private walls(p: number[], A: number, owner: Entity | null, skip: Set<string>, depth: number) {
    const P = this.ctx.physics as any; if (!P?.n) return; const reach = Math.pow(A / 1.1, .4); if (reach < .3) return; for (let i = 0; i < DIRS.length; i++) { const d = DIRS[i], k = i * 8; RAYS[k] = p[0]; RAYS[k + 1] = p[1]; RAYS[k + 2] = p[2]; RAYS[k + 3] = d[0] * reach; RAYS[k + 4] = d[1] * reach; RAYS[k + 5] = d[2] * reach; RAYS[k + 6] = LAYER.world; RAYS[k + 7] = 0; }
    P.rays(DIRS.length, RAYS, OUT); const found = new Map<string, { ref: any; d: number; n: number[]; p: number[] }>(); for (let i = 0; i < DIRS.length; i++) { const k = i * 8; if (!OUT[k] || OUT[k + 1] >= 1) continue; const f = OUT[k + 1], id = OUT[k], pt = [p[0] + RAYS[k + 3] * f, p[1] + RAYS[k + 4] * f, p[2] + RAYS[k + 5] * f]; const u = P.userOf(id); if (!u) continue; const ref = this.h.panels.refOf({ point: pt, normal: [OUT[k + 2], OUT[k + 3], OUT[k + 4]], dist: reach * f, body: id, surface: OUT[k + 5], entity: null, sub: P.subOf(id, OUT[k + 6]), user: u } as any); if (!ref) continue; const key = keyOf(ref); if (skip.has(key)) continue; const g = found.get(key); if (!g || reach * f < g.d) found.set(key, { ref, d: reach * f, n: [OUT[k + 2], OUT[k + 3], OUT[k + 4]], p: pt }); }
    if (!depth && !skip.size) this.soot([...found.values()], Math.pow(A / 72, 2 / 9));
    const opened: Panel[] = []; for (const [key, f] of [...found].sort((a, b) => a[1].d - b[1].d)) { skip.add(key); const pn = this.h.panels.get(f.ref); if (!pn) continue; const occl = this.shadow(p, pn); const r = this.h.panels.blast(f.ref, p, A, occl, owner); if (r.area > .25) opened.push(pn); }
    if (opened.length && depth < 2) this.later.push({ t: .07, p, A: A * .42, owner, skip, depth: depth + 1 });
  }
  /** black marks where the fireball licked the walls (s = its size) */
  private soot(L: { d: number; n: number[]; p: number[] }[], s: number) { const fx = (this.ctx as any).fx; if (!fx?.decal) return; for (const q of L.sort((a, b) => a.d - b.d).slice(0, 6)) { const k = 4.4 * s * (1 - q.d / (3.4 * s)); if (k > .7) fx.decal('scorch', q.p, q.n, k, { life: 900, rot: Math.random() * 6.28, depth: .3 }); } }
  /** line of sight from the charge to the panel, on a coarse grid */
  private shadow(p: number[], pn: Panel) { const P = this.ctx.physics as any, G = .7, C = new Map<number, number>(), l = pn.local(p), side = l[2] > -pn.def.thick / 2 ? .06 : -pn.def.thick - .06; return (s: number, y: number) => { const i = Math.floor(s / G), j = Math.floor(y / G), k = i * 512 + j; let v = C.get(k); if (v === undefined) { const q = pn.world((i + .5) * G, (j + .5) * G, side), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], d = Math.hypot(dx, dy, dz) || 1; v = P.raycast(p, [dx / d, dy / d, dz / d], Math.max(.02, d - .1), LAYER.world) ? .18 : 1; C.set(k, v!); } return v!; }; }
  update(dt: number) { for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) > 0) continue; this.later.splice(i, 1); this.walls(l.p, l.A, l.owner, l.skip, l.depth); } }
}
