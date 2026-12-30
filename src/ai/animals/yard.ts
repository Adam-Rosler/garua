// What animals know about the world around them: ground, things in the way, people, cars, places to rest, frights. One object for cats, dogs and birds.
import { LAYER, type Ctx } from '../../core/types'; import { drawing, type Peds } from '../peds/hub'; import type { Agent } from '../peds/agent'; import type { Critter, P3 } from './critter';
export interface Fright { x: number; y: number; z: number; /** reach in metres */ r: number; /** 0..1.5 */ k: number; t: number; kind: string }
const FOOD = /sandwich|churro|icecream|anticucho|bread|empanada|picarones|popcorn/;
const MN = [0, 0, 0], MX = [0, 0, 0];
export class Yard {
  now = 0; frame = 0; /** bodies of all animals of this system */ all = new Set<any>(); quads: Critter[] = []; cam = [0, 60, 0]; frights: Fright[] = []; private tmp: Agent[] = []; private said = new Set<string>(); private durs = new Map<string, number>(); private trees = new Map<number, number[]>(); private tp: any[] = [];
  constructor(readonly ctx: Ctx) { }
  /** the people system, once it runs */ get P(): Peds | null { const h = (this.ctx.peds as any)?.hub; return h?.ready ? h : null; }
  get player(): any { const p: any = this.ctx.player?.ent; return p && p.alive !== false && !(this.ctx.player as any).vehicle ? p : null; }
  get tod() { return this.ctx.env?.tod ?? 12; } get day() { return this.ctx.env?.day ?? 28; } get night(): number { return (this.ctx.env?.state as any)?.night ?? 0; } get rain(): number { return (this.ctx.env?.state as any)?.rain ?? 0; } get wind(): number { const w: any = (this.ctx.env?.state as any)?.wind; return typeof w === 'number' ? w : w ? Math.hypot(w[0] ?? 0, w[2] ?? w[1] ?? 0) : 3; }
  private timers: { t: number; f: () => void }[] = [];
  /** once, after so many seconds of play */ later(s: number, f: () => void) { this.timers.push({ t: this.now + s, f }); }
  /** start of a frame */ tick(dt: number) { this.now += dt; this.frame++; const v = this.ctx.view.pos; this.cam[0] = v[0]; this.cam[1] = v[1]; this.cam[2] = v[2]; const T = this.timers; for (let i = T.length - 1; i >= 0; i--) if (this.now >= T[i].t) { const q = T[i]; T[i] = T[T.length - 1]; T.pop(); try { q.f(); } catch (e) { this.warn(e); } } while (this.frights.length && this.now - this.frights[0].t > 26) this.frights.shift(); }
  warn(e: any) { const m = String(e?.message ?? e); if (this.said.has(m) || this.said.size > 40) return; this.said.add(m); console.warn('[animals]', e); }
  /** length of an action in seconds */
  dur(model: string, name: string): number { const k = model + '|' + name; let d = this.durs.get(k); if (d !== undefined) return d; const C: any = this.ctx.actors?.clips, c = C?.get?.(`${model}_${name}`); if (!c?.dur) return 3; this.durs.set(k, d = c.dur); return d; }

  // ---------------------------------------------------------------- ground and obstacles
  /** height of the ground (terraces and steps included) next to a known height */
  ground(x: number, z: number, y: number): number { const W: any = this.ctx.world; let g = W?.floorY?.(x, y + .1, z); if (g === undefined || !isFinite(g) || g < y - 3 || g > y + 1.2) g = W?.groundY?.(x, z); return g !== undefined && isFinite(g) && (!isFinite(y) || Math.abs(g - y) < 4) ? g : isFinite(y) ? y : 60; }
  sea(x: number, z: number): number { const w = this.ctx.world?.waterY?.(x, z); return w !== undefined && isFinite(w) ? w : -1e3; }
  solids(x: number, z: number, r: number, f: (x: number, z: number, r: number) => void) { this.P?.obst.near(x, z, r, f); }
  /** everybody who moves: people, the player, cars, other animals. f(x, z, vx, vz, radius, weight) */
  movers(self: Critter, x: number, z: number, r: number, f: (x: number, z: number, vx: number, vz: number, r: number, w: number) => void) {
    const P = this.P; if (P) { const L = this.tmp; P.sim.near(x, z, r, L); for (const a of L) if (a !== self.boss && a !== self.fan && !a.dead && Math.abs(a.y - self.y) < 1.3) f(a.x, a.z, a.vx, a.vz, a.r, 2); P.obst.carsNear(x, z, r + 1.5, m => { if (m.y == null || Math.abs(m.y - self.y) < 1.8) f(m.x, m.z, m.vx * 2, m.vz * 2, m.r, 5); }); }
    const p = this.player; if (p && p !== self.boss && p !== self.fan && Math.abs(p.pos[1] - self.y) < 1.3) { const dx = p.pos[0] - x, dz = p.pos[2] - z; if (dx * dx + dz * dz < r * r) f(p.pos[0], p.pos[2], p.vel?.[0] ?? 0, p.vel?.[2] ?? 0, .3, 2); }
    for (const q of this.quads) if (q !== self && q !== self.mate && !q.dead && !q.ghost && Math.abs(q.y - self.y) < 1 && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r) f(q.x, q.z, q.vx, q.vz, q.r, 1);
  }
  /** nearest person who moves faster than v; the player counts */
  nearestMover(x: number, z: number, r: number, v: number, y?: number): { x: number; y: number; z: number; v: number; d: number; e: any } | null { let b: any = null, bd = r; const P = this.P; if (P) { const L = this.tmp; P.sim.near(x, z, r, L); for (const a of L) { if (a.dead || y !== undefined && Math.abs(a.y - y) > 2.2) continue; const d = Math.hypot(a.x - x, a.z - z), s = a.speed; if (d < bd && s >= v) { bd = d; b = { x: a.x, y: a.y, z: a.z, v: s, d, e: a }; } } } const p = this.player; if (p && (y === undefined || Math.abs(p.pos[1] - y) <= 2.2)) { const d = Math.hypot(p.pos[0] - x, p.pos[2] - z), s = Math.hypot(p.vel?.[0] ?? 0, p.vel?.[2] ?? 0); if (d < bd && s >= v) b = { x: p.pos[0], y: p.pos[1], z: p.pos[2], v: s, d, e: p }; } return b; }
  people(x: number, z: number, r: number): Agent[] { const L = this.tmp; const P = this.P; if (P) P.sim.near(x, z, r, L); else L.length = 0; return L; }
  /** does this person hold something edible? */
  foodOf(a: Agent): string | null { for (const g of a.gear) if (FOOD.test(g.id)) return g.id; return null; }
  /** could somebody notice a thing of this size here? */
  seen(x: number, y: number, z: number, h = .5): boolean { const dx = x - this.cam[0], dz = z - this.cam[2], d = Math.hypot(dx, dz); if (d > 150) return false; if (d < 6) return true; const G: any = this.ctx.gfx; MN[0] = x - .3; MN[1] = y; MN[2] = z - .3; MX[0] = x + .3; MX[1] = y + h; MX[2] = z + .3; if (!drawing(G)) return !G?.inView; if (!G.inView(0, MN, MX)) return false; return G.visible ? G.visible(MN, MX) : true; }
  /** trunks around a point: x, z, radius, height of the tree … */
  treesNear(x: number, z: number, r: number): number[] { const i = Math.floor(x / 32), j = Math.floor(z / 32), k = (i + 4096) * 8192 + j + 4096; let o = this.trees.get(k); if (!o) { const W: any = this.ctx.world; if (!W?.propsNear || W.inited === false) return []; o = []; for (const p of W.propsNear([(i + .5) * 32, 0, (j + .5) * 32], 24, this.tp)) if (p.tree && p.state !== 'gone' && p.state !== 'down') o.push(p.pos[0], p.pos[2], p.tree.trunkRadius ?? .15, p.tree.height ?? 7, p.pos[1]); if (this.trees.size > 200) this.trees.clear(); this.trees.set(k, o); } const q: number[] = []; for (let n = 0; n < o.length; n += 5) if (Math.hypot(o[n] - x, o[n + 1] - z) < r) q.push(o[n], o[n + 1], o[n + 2], o[n + 3], o[n + 4]); return q; }
  /** first solid thing under a point: height, or null */
  top(x: number, y: number, z: number, down = 40): number | null { const P: any = this.ctx.physics; if (!P?.raycast) return null; try { const h = P.raycast([x, y, z], [0, -1, 0], down, LAYER.world); return h && (h.normal?.[1] ?? 1) > .55 ? h.point[1] : null; } catch (e) { this.warn(e); return null; } }

  // ---------------------------------------------------------------- frights
  fright(p: P3, r: number, k: number, kind: string) { const f = this.frights.find(q => q.kind === kind && this.now - q.t < 2 && Math.hypot(q.x - p[0], q.z - p[2]) < 12); if (f) { f.t = this.now; f.k = Math.max(f.k, k); return; } this.frights.push({ x: p[0], y: p[1], z: p[2], r, k, t: this.now, kind }); if (this.frights.length > 12) this.frights.shift(); this.onFright?.(p, r, k, kind); }
  onFright?: (p: P3, r: number, k: number, kind: string) => void; hurt(_c: Critter, _d: any) { }
  /** danger still in the air at a point */
  danger(x: number, z: number): Fright | null { let b: Fright | null = null, bk = 0; for (const f of this.frights) { const age = this.now - f.t; if (age > 25) continue; const k = f.k * (1 - Math.hypot(f.x - x, f.z - z) / f.r) * (1 - age / 25); if (k > bk) { bk = k; b = f; } } return b; }
}
