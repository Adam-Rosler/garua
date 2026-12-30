// Do the damaged buildings still stand? Watches broken walls and blasts, keeps a support graph (frame.ts) per hurt building,
// lets overloaded piers groan and give way one after the other, drops loose floor, and hands real collapses to collapse.ts.
import type { Ctx, V3Like } from '../core/types';
import { LAYER } from '../core/types';
import { blastA } from './explode';
import { Frame, K, type Cell, type Sup } from './frame';
import type { BlowX, Panel, Panels } from './panels';
import { inside, type Collapses } from './collapse';
import { seedOf, type Change } from './wall';

const SCALE: Record<number, number> = { [K.wall]: 60, [K.column]: 45, [K.core]: 200, [K.inner]: 30 };
interface Site { id: string; f: Frame; /** m² of wall lost, per storey */ lost: number[]; /** seconds until the next look */ look: number; /** storeys to look at */ check: Set<number>; /** overloaded supports: storey, index */ weak: { li: number; i: number }[]; groan: number; /** storeys under strain */ strain: Set<number>; doomed: boolean; quiet: number }

export class Structure {
  sites = new Map<string, Site>(); private small = new Map<string, number>(); private waitlist: { id: string; from: number; region: number[][] | null; dir: number[]; lean: number; t: number }[] = []; count = { patch: 0, slice: 0, total: 0 };
  constructor(private ctx: Ctx, private h: { panels: Panels; collapses: Collapses }) { }
  private plan(id: string): any { return (this.ctx as any).buildings?.planNow?.(id) ?? null; }
  /** graph of a building; made only once something serious happened to it */
  site(id: string): Site | null { let s = this.sites.get(id); if (s) return s; const p = this.plan(id); if (!p || p.levels.length < 2) return null; s = { id, f: new Frame(p, seedOf(id) & 0xffff), lost: [], look: .1, check: new Set(), weak: [], groan: 0, strain: new Set(), doomed: false, quiet: 0 }; this.sites.set(id, s); for (const q of this.h.collapses.known(id)) this.lose(s, q.from, q.region); return s; }
  /** what has already come down carries nothing any more */
  private lose(s: Site, from: number, region: number[][] | null) { if (!region) { s.doomed = true; return; } for (let L = from; L < s.f.N; L++) { const S = s.f.at(L); S.cells = S.cells.filter(c => !inside(region, c.x, c.z)); for (const q of S.sup) if (inside(region, q.x, q.z)) { q.dead = true; q.hp = 0; } } }

  // ---------------------------------------------------------------- what hurts
  /** a panel lost material */
  onPanel(p: Panel, ch: Change, blow: BlowX) {
    if (!(ch.area > 0) || p.ref.level < 0 || p.flat || blow.kind === 'collapse' && blow.E > 30) return; const id = p.ref.bldg, sum = (this.small.get(id) ?? 0) + ch.area; this.small.set(id, sum); if (sum < 1.4 && blow.E < 400) return; const s = this.site(id); if (!s || s.doomed || p.ref.level >= s.f.N) return; const li = p.ref.level, S = s.f.at(li), O = s.f.plan.origin;
    if (p.ref.kind === 'ext') S.sup.forEach((q, i) => { if (q.wall !== p.ref.wall || q.dead) return; if (q.kind === K.wall) { let n = 0; for (const y of [.4, 1.1, 1.9]) for (const d of [-.4, 0, .4]) if (this.h.panels.open(p, q.s + d, y)) n++; const left = 1 - n / 9; if (left < q.hp) s.f.hurt(li, i, q.hp - left); } else { const d = Math.abs(q.s - blow.s); if (d < (blow.rx ?? .1) + .45 && blow.kind !== 'explosion') s.f.hurt(li, i, blow.E / 700 * (1.2 - d / ((blow.rx ?? .1) + .45))); } });
    else { const c = p.world(blow.s, blow.y, 0), x = c[0] - O[0], z = c[2] - O[2]; S.sup.forEach((q, i) => { if (q.kind !== K.inner || q.dead) return; const d = Math.hypot(q.x - x, q.z - z); if (d < 2.6) s.f.hurt(li, i, ch.area / 5 * (1 - d / 2.8)); }); }
    s.check.add(li); s.look = Math.min(s.look, .15);
  }
  /** a charge goes off: columns and cores feel it directly */
  blast(p: number[], power: number) {
    if (power < .6) return; const B = (this.ctx as any).buildings, A = blastA(power), reach = Math.min(16, Math.pow(A / 45 / .05, .4)), P = this.ctx.physics as any; for (const r of B?.near?.(p, reach) ?? []) { const id = r.id ?? r.rec?.id; if (!id) continue; const main = this.plan(id); for (const pl of [main, ...(main?.annex ?? [])]) { if (!pl?.levels) continue; const O = pl.origin, s = this.site(pl.id); if (!s || s.doomed) continue; const x = p[0] - O[0], y = p[1] - O[1], z = p[2] - O[2];
      for (let li = 0; li < s.f.N; li++) { const lv = pl.levels[li], dy = Math.max(lv.y + .2 - y, 0, y - lv.y - lv.h + .3); if (dy > reach * .6) continue; const S = s.f.at(li); let any = false; S.sup.forEach((q, i) => { if (q.dead || q.kind === K.wall) return; const d = Math.max(.45, Math.hypot(q.x - x, q.z - z, dy * 1.6)); if (d > reach) return; let k = A / Math.pow(d, 2.5) / SCALE[q.kind]; if (k < .03) return; if (P?.raycast && d > .8) { const t = [O[0] + q.x - p[0], O[1] + Math.min(lv.y + 1.6, Math.max(lv.y + .8, y)) - p[1], O[2] + q.z - p[2]], l = Math.hypot(t[0], t[1], t[2]) || 1; if (P.raycast(p, [t[0] / l, t[1] / l, t[2] / l], Math.max(.05, l - .5), LAYER.world)) k *= .4; } s.f.hurt(li, i, k); any = true; }); if (any) { s.check.add(li); s.look = Math.min(s.look, .25); } } } }
  }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    for (const s of this.sites.values()) { if (s.doomed) continue; if (s.check.size && (s.look -= dt) <= 0) { const li = Math.min(...s.check); s.check.delete(li); s.look = .12; this.judge(s, li); if (s.doomed) continue; }
      for (let k = s.weak.length - 1; k >= 0; k--) { const w = s.weak[k], S = s.f.at(w.li), q = S.sup[w.i]; if (q.dead) { s.weak.splice(k, 1); continue; } if ((q.t -= dt) > 0) continue; s.weak.splice(k, 1); this.giveWay(s, w.li, w.i, q); }
      if (s.weak.length || s.strain.size) this.groan(s, dt); }
    for (let i = this.waitlist.length - 1; i >= 0; i--) { const w = this.waitlist[i]; if ((w.t -= dt) > 0) continue; if ([...this.h.collapses.active].length >= 2) { w.t = .5; continue; } this.waitlist.splice(i, 1); this.h.collapses.start(w.id, { from: w.from, region: w.region, dir: w.dir, lean: w.lean, delay: w.region ? 1.6 : 2.8 }); }
  }
  private judge(s: Site, li: number) {
    const f = s.f, v = f.solve(li), S = f.at(li); if (v.kind === 'none') { s.strain.delete(li); for (const q of S.sup) q.t = -1; return; } s.strain.add(li); s.quiet = 0; const ids = new Set(v.over); s.weak = s.weak.filter(w => w.li !== li || ids.has(w.i)); for (const i of v.over) { const q = S.sup[i]; if (q.t < 0 || !s.weak.some(w => w.li === li && w.i === i)) { q.t = f.wait(i, q.load / f.cap(q)); s.weak.push({ li, i }); } }
    if (v.kind === 'total') { const from = f.reach(li), O = this.lean(f, li, v.where); s.doomed = true; this.count.total++; this.waitlist.push({ id: s.id, from, region: null, dir: O.dir, lean: O.k, t: .4 }); }
    else if (v.kind === 'slice') { const R = f.region(li, v.hang), O = this.lean(f, li, v.where); if (!R) return; this.gone(f, li, v.hang); this.count.slice++; this.waitlist.push({ id: s.id, from: li, region: R, dir: O.dir, lean: Math.max(.35, O.k), t: .3 }); s.check.clear(); s.check.add(li); s.look = 9; }
    else if (v.kind === 'patch') { this.patch(s, li, v.hang); s.look = 1; }
  }
  /** towards the side that lost its supports */
  private lean(f: Frame, li: number, w: number[]) { let x = 0, z = 0, n = 0; for (const c of f.at(li).cells) { x += c.x * c.a; z += c.z * c.a; n += c.a; } const d = [w[0] - x / n, w[1] - z / n], l = Math.hypot(d[0], d[1]); return { dir: l > .3 ? [d[0] / l, d[1] / l] : [0, 1], k: Math.min(.95, .15 + l / Math.sqrt(n) * 1.6) }; }
  /** the graph above storey li forgets these cells */
  private gone(f: Frame, li: number, hang: Cell[]) { const g = f.at(li).g * .72; for (let L = li; L < f.N; L++) { const S = f.at(L); S.cells = S.cells.filter(c => !hang.some(h => Math.abs(h.x - c.x) < g && Math.abs(h.z - c.z) < g)); S.sup.forEach(q => { if (hang.some(h => Math.hypot(h.x - q.x, h.z - q.z) < g)) { q.dead = true; q.hp = 0; } }); } }
  /** a piece of floor comes down into the room below */
  private patch(s: Site, li: number, hang: Cell[]) {
    const f = s.f, N = f.N, L = li + 1, R = f.region(li, hang, -.1), P = this.h.panels; if (!R) return; this.count.patch++; const pn = P.get({ bldg: s.id, level: L, kind: L === N ? 'roof' : 'slab', wall: 0, s: 0, y: 0 }); const S = f.at(li); S.cells = S.cells.filter(c => !hang.includes(c)); if (!pn) return; const O = f.plan.origin, X = pn.info.o[0] - O[0], Z = pn.info.o[2] - O[2]; P.cut(pn.ref, R.map(q => [q[0] - X, Z - q[1]]) as any, { E: 90, kind: 'collapse' }); const c = [O[0] + hang[0].x, O[1] + f.plan.levels[L].y - .3, O[2] + hang[0].z]; (this.ctx as any).fx?.collapse?.([c[0] - 2, c[1] - 2.4, c[2] - 2], [c[0] + 2, c[1], c[2] + 2], { amount: .6 });
  }
  /** a pier, wall piece or column breaks under its load */
  private giveWay(s: Site, li: number, i: number, q: Sup) {
    const f = s.f, O = f.plan.origin, lv = f.plan.levels[li], c = this.ctx as any, p = [O[0] + q.x, O[1] + lv.y + 1.1, O[2] + q.z]; f.hurt(li, i, 9); s.check.add(li); s.look = .25; c.fx?.burst('dust_wall', p, { scale: 2.2, dir: [0, .3, 0], floor: O[1] + lv.y }); c.fx?.burst('concrete_chips', p, { n: 60 }); c.audio?.play?.('concrete_crumble', { pos: p, gain: 1.5, pitch: .7, prio: 2.4 }); c.camera?.shake?.(.35 * Math.max(0, 1 - Math.hypot(p[0] - c.view.pos[0], p[2] - c.view.pos[2]) / 50), .4);
    if (q.wall >= 0) { const w = q.kind === K.column ? .42 : .62; this.h.panels.cut({ bldg: s.id, level: li, kind: 'ext', wall: q.wall, s: q.s, y: 1 }, [[q.s - w, .05], [q.s + w, .05], [q.s + w * 1.25, 1.3], [q.s + w * .8, 2.35], [q.s - w * .9, 2.35], [q.s - w * 1.2, 1.2]], { E: 20, kind: 'collapse' }); }
  }
  /** dust trickles, cracks, noises */
  private groan(s: Site, dt: number) {
    s.quiet += dt; if ((s.groan -= dt) > 0) return; const f = s.f, c = this.ctx as any, busy = s.weak.length; s.groan = busy ? .12 + .5 * Math.random() : 1.5 + 7 * Math.random() + s.quiet * .4; const li = busy ? s.weak[Math.floor(Math.random() * busy)].li : [...s.strain][0]; if (li === undefined) return; const S = f.at(li), L = busy ? s.weak.map(w => S.sup[w.i]).filter(Boolean) : S.sup.filter(q => !q.dead && q.load > .6 * f.cap(q)); const q = L[Math.floor(Math.random() * L.length)]; if (!q) return; const O = f.plan.origin, lv = f.plan.levels[li], p = [O[0] + q.x, O[1] + lv.y + .4 + Math.random() * 2, O[2] + q.z], cam = c.view.pos as V3Like, d = Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]); if (d > 130) return;
    const w = q.wall >= 0 ? lv.walls[q.wall] : null; if (w) { p[0] += w.n[0] * (w.thick / 2 + .03); p[2] += w.n[1] * (w.thick / 2 + .03); c.fx?.decal?.('crack', p, [w.n[0], 0, w.n[1]], .9 + 1.6 * Math.random(), { rot: Math.random() * 6.28, life: 240, depth: .1 }); } c.fx?.burst(Math.random() < .5 ? 'dust_impact' : 'plaster_chips', p, { dir: w ? [w.n[0], -.3, w.n[1]] : [0, -1, 0], scale: .7 + Math.random() * .8 }); c.audio?.play?.(Math.random() < .5 ? 'wood_creak' : 'concrete_crumble', { pos: p, gain: busy ? .8 : .35, pitch: .45 + Math.random() * .25, prio: 1.6 });
  }

  // ---------------------------------------------------------------- memory
  save() { const o = this.later.slice(); for (const s of this.sites.values()) { const L: number[][] = []; for (const [li, S] of s.f.known()) S.sup.forEach((q, i) => { if (q.hp < .995) L.push([li, i, +q.hp.toFixed(2)]); }); if (L.length) o.push([s.id, L]); } return o; }
  load(o: any[]) { for (const q of o ?? []) this.later.push(q); } private later: any[] = [];
  resume() { if (!this.later.length) return; this.later = this.later.filter(([id, L]) => { const s = this.site(id); if (!s) return true; for (const [li, i, hp] of L) { const q = li < s.f.N ? s.f.at(li).sup[i] : null; if (q) { q.hp = hp; q.dead = hp <= 0; } } return false; }); }
  clear() { this.sites.clear(); this.small.clear(); this.waitlist = []; this.later = []; }
}
