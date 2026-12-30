/** Floor plans (ctx.interiors.floorplan) for the minimap and the city map: prepared once per storey as paths in world metres, then a handful of fills per frame. */
import type { Ctx } from '../../core/types';
import type { HudState } from '../state';
import type { L } from '../core/lang';
import { getVar } from '../hud/top';
type P2 = ArrayLike<number>;
const HALL = '#17353a', CORE = '#2b5054', OPEN = '#1f4d3b', ROOM = '#21434a', SHOP = '#3b4531', WORK = '#1b2f33', HERE = '#5d5d38';
const TONE: Record<string, string> = { corridor: HALL, lobby: HALL, reception: HALL, waiting: HALL, gallery: HALL, stairs: CORE, elevator: CORE, shaft: '#0f2529', bathroom: '#1d4c58', kitchen: '#354b3d', patio: OPEN, balcony: OPEN, terrace: OPEN, garden: OPEN, parking: WORK, garage: WORK, warehouse: WORK, service: WORK, storage: WORK, shop: SHOP };
const x_ = (p: P2) => p[0], z_ = (p: P2) => p.length > 2 ? p[2] : p[1];
const trace = (t: Path2D, q: P2[]) => { q.forEach((p, i) => i ? t.lineTo(x_(p), z_(p)) : t.moveTo(x_(p), z_(p))); t.closePath(); };
const within = (q: P2[], x: number, z: number) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = z_(q[i]), b = z_(q[j]); if (a > z !== b > z && x < (x_(q[j]) - x_(q[i])) * (z - a) / (b - a) + x_(q[i])) c = !c; } return c; };
/** treads across the longer side of a stairwell */
function treads(t: Path2D, q: P2[]) { const s = (i: number, j: number) => Math.hypot(x_(q[i]) - x_(q[j]), z_(q[i]) - z_(q[j])), long = s(0, 1) >= s(1, 2), [a, b, c, d] = long ? [0, 1, 3, 2] : [1, 2, 0, 3], n = Math.max(2, Math.round(s(a, b) / .29)); for (let i = 1; i < n; i++) { const k = i / n, p = (m: number, e: number): [number, number] => [x_(q[m]) + (x_(q[e]) - x_(q[m])) * k, z_(q[m]) + (z_(q[e]) - z_(q[m])) * k]; t.moveTo(...p(a, b)); t.lineTo(...p(c, d)); } }
export class Floor {
  private tones = new Map<string, Path2D>(); private walls = new Path2D(); private doors = new Path2D(); private exits = new Path2D(); private signs = new Path2D(); private by = new Map<any, { p: Path2D; name: L }>(); private shell: Path2D | null = null; private yards = new Path2D(); private yard = '';
  /** shell: outline of the storey and its courtyards in world metres, when the building knows them */
  constructor(raw: any, shell?: { out: P2[][]; holes: P2[][]; ground: boolean } | null) {
    const HO = shell?.holes ?? []; if (shell?.out.length) { this.shell = new Path2D(); for (const q of shell.out) trace(this.shell, q); for (const q of HO) { trace(this.yards, q); trace(this.walls, q); } this.yard = shell.ground ? OPEN : '#081719'; }
    const R: { r: any; q: P2[] }[] = (raw?.rooms ?? []).map((r: any) => ({ r, q: r.poly ?? [] })).filter((x: any) => x.q.length > 2);
    for (const { r, q } of R) { const tone = r.outdoor ? OPEN : TONE[r.type] ?? ROOM; let t = this.tones.get(tone); if (!t) this.tones.set(tone, t = new Path2D()); trace(t, q); trace(this.walls, q); let b = this.by.get(r.id); if (!b) this.by.set(r.id, b = { p: new Path2D(), name: { es: r.es ?? '', en: r.en ?? r.es ?? '' } }); trace(b.p, q); if (q.length === 4) { if (r.type === 'stairs') treads(this.signs, q); else if (r.type === 'elevator') { this.signs.moveTo(x_(q[0]), z_(q[0])); this.signs.lineTo(x_(q[2]), z_(q[2])); this.signs.moveTo(x_(q[1]), z_(q[1])); this.signs.lineTo(x_(q[3]), z_(q[3])); } } }
    // a door with no room on one side leads out of the house
    for (const d of raw?.doors ?? []) { if (!d.a || !d.b) continue; const ax = x_(d.a), az = z_(d.a), bx = x_(d.b), bz = z_(d.b), n = Math.hypot(bx - ax, bz - az) || 1, ox = (bz - az) / n * .5, oz = (ax - bx) / n * .5, mx = (ax + bx) / 2, mz = (az + bz) / 2, at = (s: number) => R.some(q => within(q.q, mx + ox * s, mz + oz * s)), court = HO.some(q => within(q, mx + ox, mz + oz) || within(q, mx - ox, mz - oz)); const t = d.kind !== 'balcony' && !court && (d.exit || at(1) !== at(-1)) ? this.exits : this.doors; t.moveTo(ax, az); t.lineTo(bx, bz); }
  }
  name(id: any): L | null { return this.by.get(id)?.name ?? null; }
  /** the context has its origin at the origin of the world and one unit per metre; k = pixels per metre */
  draw(g: CanvasRenderingContext2D, k: number, here?: any) {
    const S = this.shell; if (S) { /* rooms are given as rectangles: the walls of the house cut them */ g.save(); g.clip(S); g.fillStyle = '#0d2226'; g.fill(S); } for (const [c, t] of this.tones) { g.fillStyle = c; g.fill(t); } const h = this.by.get(here); if (h) { g.fillStyle = HERE; g.fill(h.p); } if (this.yard) { g.fillStyle = this.yard; g.fill(this.yards); }
    g.lineCap = 'butt'; g.lineJoin = 'miter'; g.strokeStyle = 'rgba(236,226,204,.34)'; g.lineWidth = Math.max(.05, .8 / k); g.stroke(this.signs); g.strokeStyle = getVar('--sand'); g.lineWidth = Math.max(.16, 1.2 / k); g.stroke(this.walls); g.strokeStyle = '#3a5a5c'; g.lineWidth = Math.max(.42, 2.6 / k); g.stroke(this.doors); if (S) { g.restore(); g.strokeStyle = getVar('--sand'); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = Math.max(.24, 1.8 / k); g.stroke(S); } g.strokeStyle = getVar('--aji'); g.lineWidth = Math.max(.5, 3.4 / k); g.stroke(this.exits);
  }
}
/** the storey the player stands on; asks again while the house is still being built */
class Storey {
  plan: Floor | null = null; id: string | null = null; level = 0; private t = 0;
  follow(c: Ctx, s: HudState, dt: number): Floor | null {
    const I: any = c.interiors; if (!s.inside || !I?.floorplan) { this.plan = null; this.id = null; return null; } const lv = s.room?.level ?? I.levelOf?.(s.inside, s.p[1]) ?? 0; this.t -= dt;
    if (this.id !== s.inside || this.level !== lv || !this.plan && this.t <= 0) { this.id = s.inside; this.level = lv; this.t = .5; let p: any = null; try { p = I.floorplan(s.inside, lv); } catch (e) { console.warn('[ui] floor plan', e); this.t = 9; } this.plan = p?.rooms?.length ? new Floor(p, this.shell(c, s.inside, lv)) : null; } return this.plan;
  }
  /** outline and courtyards of the storey: rings of the building plan, the outline runs the other way round than its holes */
  private shell(c: Ctx, id: string, lv: number) { try { const P: any = (c.buildings as any)?.planNow?.(id), R: P2[][] | undefined = P?.levels?.[lv]?.rings; if (!R?.length) return null; const O = P.origin, W = R.map(q => q.map(v => [v[0] + O[0], v[1] + O[2]])), area = (q: number[][]) => q.reduce((s, v, i) => { const n = q[(i + 1) % q.length]; return s + v[0] * n[1] - n[0] * v[1]; }, 0), first = Math.sign(area(W[0])); return { out: W.filter(q => Math.sign(area(q)) === first), holes: W.filter(q => Math.sign(area(q)) !== first), ground: lv === 0 }; } catch { return null; } }
}
export const storey = new Storey();
