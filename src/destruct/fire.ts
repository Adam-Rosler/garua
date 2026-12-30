// Fire: burning places heat what stands around them. Things catch fire, char, fall apart or explode, panes crack in the heat,
// flames come out of windows and leave soot; rain, water and lack of fuel put it out. Flames themselves are drawn by fx.
import type { Ctx, Entity, V3Like } from '../core/types';
import { LAYER } from '../core/types';
import type { Batch, Debris } from './debris';
import type { Glass } from './glass';
import type { Fam } from './propgeo';
import type { Panels } from './panels';
import type { Kind, Props } from './props';

export interface FireOpt { source?: Entity | null; /** seconds a pool of liquid fuel burns */ fuel?: number; /** only a flash of heat (explosions), no pool */ flash?: boolean }
export interface FireHost { props: Props; glass: Glass; debris: Debris; panels: Panels; explode(p: V3Like, power: number, by: Entity | null): void }
/** heat (radiant dose) that sets things on fire · seconds of fuel for √kg */
const NEED: Partial<Record<Fam, [number, number]>> = { paper: [5, 6], fabric: [12, 13], wood: [22, 15], plastic: [16, 11], plant: [20, 7], food: [40, 3] };
const ELEC: [number, number] = [26, 8];
/** things that go off: power of the explosion, dose */
const BOOM: [RegExp, number, number][] = [[/gas_cylinder/, .55, 20], [/jerrycan/, .24, 9], [/torch_gas|oil_tin|spray_can/, .1, 9], [/lamp_oil/, .06, 6], [/fire_extinguisher/, 0, 16]];
const R = (a: number, b: number) => a + (b - a) * Math.random();
const MAX = { low: 14, medium: 22, high: 34, ultra: 46 } as Record<string, number>;

/** one burning place */
export class Flame {
  t = 0; heat = 0; /** seconds left at full heat */ fuel: number; full: number; damp = 0; cover = false; em: any[] = []; next = 0; said = 0; soot = 0; scorch = 0; dead = false; plumes: { em: any[]; key: string }[] = []; room: { id: string; li: number; top: boolean } | null = null; level = -1; tint: number[] | null = null; crown = 0;
  constructor(public pos: number[], /** half size of the burning area */ public half: number[], fuel: number, public grow: number, public gen: number, public by: Entity | null, public ent: any = null, public pile: Batch | null = null, public fam: Fam | 'fuel' = 'fuel') { this.fuel = this.full = fuel; }
  get r() { return Math.sqrt(Math.max(.02, this.half[0] * this.half[2])); }
  /** how much of its fuel is gone */ get burnt() { return 1 - Math.max(0, this.fuel) / this.full; }
}

export class Fires {
  all: Flame[] = []; count = 0; ms = 0; /** props that burnt out but still stand: key → 1 */ charred = new Map<string, number>(); private dose = new WeakMap<object, number>(); private busy = new WeakSet<object>(); private t = 0; private hurtT = 0; private cars = 0; private near: Entity[] = [];
  constructor(private ctx: Ctx, private h: FireHost) { }
  private get rain() { return (this.ctx.env.state as any).rain ?? 0; } private get wet() { return (this.ctx.env.state as any).wet ?? 0; }

  // ---------------------------------------------------------------- lighting it
  /** p on the ground, r in metres, heat 0…1. Petrol: {fuel: seconds}. Returns the fire (null = nothing there to burn) */
  ignite(p: V3Like, r = .5, heat = 1, o: FireOpt = {}): Flame | null {
    const by = o.source ?? null, q = [p[0], p[1], p[2]]; this.radiate(q, Math.max(.4, r), o.flash ? 9 * heat : 14 * heat, 1, by, 0, o.flash ? r * 1.8 + .6 : r + .5, true); if (o.flash && !o.fuel) return null;
    if (!o.fuel) { const g = this.closest(q, Math.max(.6, r)); if (g) { g.fuel = Math.max(g.fuel, 4); return g; } }
    return this.add(new Flame(q, [r * .72, .02, r * .72], o.fuel ?? 5 + 6 * heat, o.fuel ? .5 : 1.5, 0, by));
  }
  /** water, foam, rain, a mission that starts again. k = 1 puts everything within r out */
  extinguish(p: V3Like, r = 1, k = 1): number { let n = 0; for (const f of [...this.all]) if (Math.hypot(f.pos[0] - p[0], (f.pos[1] - p[1]) * .7, f.pos[2] - p[2]) < r + f.r) { f.damp += k; n++; if (f.damp >= 1) this.out(f, true); } return n; }
  /** hottest fire within r */ closest(p: V3Like, r: number): Flame | null { let best: Flame | null = null, d0 = r; for (const f of this.all) { const d = Math.hypot(f.pos[0] - p[0], f.pos[1] - p[1], f.pos[2] - p[2]) - f.r; if (d < d0) { d0 = d; best = f; } } return best; }
  private add(f: Flame, silent = false): Flame { this.all.push(f); this.count++; f.next = R(0, .3); this.shelter(f); this.effects(f); this.say(f, true); if (!silent) (this.ctx.audio as any)?.play?.('fire_ignite', { pos: f.pos, gain: Math.min(1.2, .35 + f.r * .6), prio: 1.4 }); return f; }
  private say(f: Flame, on: boolean) { const e = { pos: f.pos, r: +(Math.max(.4, f.r * 1.15) * (.55 + .45 * f.heat)).toFixed(2), heat: f.heat, on, by: f.by }; f.said = e.r; this.ctx.events.emit('fire', e); }
  /** is there a roof, and which room is it */
  private shelter(f: Flame) { const P = this.ctx.physics as any, B = this.ctx.buildings as any; f.cover = !!P?.raycast?.([f.pos[0], f.pos[1] + f.half[1] + .5, f.pos[2]], [0, 1, 0], 26, LAYER.world); f.room = null; if (!f.cover) return; const b = B?.at?.(f.pos[0], f.pos[2]), id = b?.id ?? b?.rec?.id, pl = id ? B.planNow?.(id) : null; if (!pl) return; const y = f.pos[1] - pl.origin[1] + .3; for (let i = pl.levels.length - 2; i >= 0; i--) if (y >= pl.levels[i].y) { f.room = { id, li: i, top: i >= pl.levels.length - 2 }; break; } }

  // ---------------------------------------------------------------- what burns
  private family(e: any, k: Kind | null): Fam | 'elec' | null { const m = String(k?.rec.elec ? 'electronic' : e.def?.material ?? k?.rec.fam ?? ''); if (e.tree) return 'plant'; switch (m) { case 'electronic': return 'elec'; case 'organic': return /pot|plant|tree|bush|fern/.test(e.model ?? '') ? 'plant' : 'food'; case 'wood': case 'fabric': case 'paper': case 'plastic': case 'plant': case 'food': return m as Fam; } return k && (k.rec.fam === 'wood' || k.rec.fam === 'plastic') ? k.rec.fam : null; }
  private need(e: any, fam: Fam | 'elec', gen: number, open: boolean) { const m = Math.max(.05, e.def?.mass ?? 8), n = (fam === 'elec' ? ELEC : NEED[fam] ?? [60, 3])[0], tree = e.tree ? /palm|washingtonia|phoenix/.test(e.model ?? '') ? 1.6 : 5 : 1; return n * tree * Math.min(1.8, .55 + Math.pow(m, .25) * .28) * (1 + .3 * gen) * (open ? 1 + 1.6 * this.wet + 3 * this.rain : 1); }
  private sizeOf(e: any): { c: number[]; half: number[]; top: number } { const d = e.def, s = (e.scale ?? 1) as number, y = e.yaw ?? 0, c = Math.abs(Math.cos(y)), n = Math.abs(Math.sin(y)); if (e.tree) { const h = (e.tree.height ?? 6) * 1, r = (e.tree.crownRadius ?? 2) * .55; return { c: [e.pos[0], e.pos[1] + h * .5, e.pos[2]], half: [r, h * .16, r], top: h * .5 }; } const mn = d?.min ?? [-.3, 0, -.3], mx = d?.max ?? [.3, .8, .3], hx = (mx[0] - mn[0]) / 2 * s, hz = (mx[2] - mn[2]) / 2 * s, H = (mx[1] - mn[1]) * s, P = this.ctx.physics as any; let p = e.pos; if (e.body && P?.has?.(e.body)) { const q = [0, 0, 0], u = [0, 0, 0, 1]; P.poseNow?.(e.body, q, u); if (q[0] || q[1] || q[2]) p = [q[0], q[1] - H / 2, q[2]]; } return { c: [p[0], p[1] + H * .35, p[2]], half: [Math.max(.12, hx * c + hz * n) * .8, H * .3, Math.max(.12, hx * n + hz * c) * .8], top: H }; }
  /** heat of a burning area works on everything around it. q = heat release, flash = all at once */
  private radiate(p: number[], r: number, q: number, dt: number, by: Entity | null, gen: number, reach: number, flash = false) {
    const D = this.h.props, seen = new Set<any>(); for (const s of D.sources) for (const e0 of s(p as any, reach + 2.5) ?? []) { const e = e0 as any; if (seen.has(e) || e.state === 'gone' || e.removed || this.busy.has(e)) continue; seen.add(e); const k = D.kindOf(e), fam = this.family(e, k), bang = BOOM.find(b => b[0].test(e.model ?? '')); if (!fam && !bang) continue; if (this.charred.has(String(e.key))) continue; const z = this.sizeOf(e), dx = Math.max(0, Math.abs(z.c[0] - p[0]) - z.half[0]), dz = Math.max(0, Math.abs(z.c[2] - p[2]) - z.half[2]), up = z.c[1] - p[1], dy = Math.max(0, Math.abs(up) - z.half[1] - (up > 0 ? .9 + r * 1.2 : .1)), d = Math.max(0, Math.hypot(dx, dz, dy) - r * .5); if (d > reach) continue;
      const flux = flash ? q * Math.max(0, 1 - d / reach) : q / (d * d + .3); if (!flash && flux < .1) continue; const w = (this.dose.get(e) ?? 0) + flux * dt; this.dose.set(e, w); if (bang && w > bang[2]) { this.boom(e, by); continue; } if (fam && w > this.need(e, fam, gen, !this.covered(e))) this.catch(e, k, fam, by, gen + 1); }
    for (const w of D.wrecks) { const B = w.b, k = w.k; if (B.dead || this.busy.has(B) || k.rec.mode === 'pole') continue; const fam = k.rec.elec ? 'elec' : k.rec.fam; if (fam !== 'elec' && !NEED[fam]) continue; const c = this.pile(B); if (!c) continue; const d = Math.max(0, Math.hypot(c.p[0] - p[0], c.p[1] - p[1], c.p[2] - p[2]) - r * .5 - c.half[0] * .7); if (d > reach) continue; const flux = flash ? q * Math.max(0, 1 - d / reach) : q / (d * d + .3), a = (this.dose.get(B) ?? 0) + flux * dt; this.dose.set(B, a); if (a > (fam === 'elec' ? ELEC : NEED[fam as Fam]!)[0] * .8 * (1 + .3 * gen) * (1 + 1.6 * this.wet)) { this.busy.add(B); const m = B.mass.reduce((x, y) => x + y, 0); if (this.all.length < this.max) this.add(new Flame(c.p, c.half, (fam === 'elec' ? ELEC : NEED[fam as Fam]!)[1] * Math.sqrt(Math.max(.1, m)), 3, gen + 1, by, null, B, fam === 'elec' ? 'plastic' : fam as Fam)); } }
    if (!flash) for (const v of this.ctx.ents.near(p as any, reach + 2, 'vehicle', this.near) as any[]) { const d = Math.max(0, Math.hypot(v.pos[0] - p[0], v.pos[2] - p[2]) - r * .5 - (v.spec?.dims?.[0] ?? 1.8) * .6); if (d < reach && Math.abs(v.pos[1] - p[1]) < 2.5 && !v.wreck) v.damage?.({ amount: Math.min(12, q / (d * d + .4) * 3.5) * dt, type: 'fire', point: p, dir: [0, 1, 0], impulse: 0, source: by }); }
  }
  private get max() { return MAX[this.ctx.settings.q.tier] ?? 30; }
  private covered(e: any) { return Array.isArray(e.light) ? (e.light[3] ?? e.light[2] ?? 1) < .5 : !!e.interior; }
  /** middle and extent of what lies there */
  private pile(b: Batch): { p: number[]; half: number[] } | null { let n = 0, x = 0, y = 0, z = 0; for (let i = 0; i < b.n; i++) if (b.alive(i) && b.r[i] > .04) { const k = i * 7; x += b.pose[k]; y += b.pose[k + 1]; z += b.pose[k + 2]; n++; } if (!n) return null; x /= n; y /= n; z /= n; let s = 0, u = 0; for (let i = 0; i < b.n; i++) if (b.alive(i) && b.r[i] > .04) { const k = i * 7; s += Math.min(6, Math.abs(b.pose[k] - x)); u += Math.min(6, Math.abs(b.pose[k + 2] - z)); } return { p: [x, y - .05, z], half: [Math.min(1.3, .15 + s / n * 1.2), .08, Math.min(1.3, .15 + u / n * 1.2)] }; }
  /** a thing starts to burn */
  private catch(e: any, k: Kind | null, fam: Fam | 'elec', by: Entity | null, gen: number) {
    if (this.all.length >= this.max || gen > 7) return; this.busy.add(e); if (k) void this.h.props.need(k, 6); const z = this.sizeOf(e), m = Math.max(.05, e.def?.mass ?? (e.tree ? 60 : 8)), sec = (fam === 'elec' ? ELEC : NEED[fam]!)[1] * Math.sqrt(Math.min(400, m)) * R(.85, 1.2); const f = new Flame([z.c[0], z.c[1], z.c[2]], z.half, Math.max(3.5, sec), Math.min(9, 1.5 + Math.pow(m, .35)), gen, by, e, null, fam === 'elec' ? 'plastic' : fam); const i = typeof e.inst === 'number' ? e.inst : -1; f.crown = e.tree ? 1 : 0; if (i >= 0) { const t = this.ctx.gfx.scene.inst.u32[i * 32 + 29]; f.tint = [((t & 255) / 255) ** 2, ((t >> 8 & 255) / 255) ** 2, ((t >> 16 & 255) / 255) ** 2]; } this.add(f); if (fam === 'elec') this.h.props.spark(z.c, [0, 1, 0], 1);
  }
  /** gas, petrol and pressure vessels. true = it did something */
  boom(e: any, by: Entity | null): boolean {
    const b = BOOM.find(q => q[0].test(e.model ?? '')); if (!b || this.busy.has(e) || e.state === 'gone') return false; this.busy.add(e); const z = this.sizeOf(e), p = [z.c[0], z.c[1] + .1, z.c[2]], fx = this.ctx.fx as any; if (b[1] > 0) { e.remove?.(); e.state = 'gone'; this.h.explode(p, b[1], by); if (/jerrycan|oil/.test(e.model)) this.ignite([p[0], z.c[1] - z.half[1], p[2]], 1.3, 1, { fuel: 11, source: by }); return true; }
    // extinguisher: a white cloud, and the thing hisses across the floor
    fx?.burst('smoke_bomb', p, { scale: .8, n: 12, dir: [0, 1, 0], color: [.92, .92, .9] }); const em = fx?.emitter('smoke_bomb', { pos: p, scale: .7, rate: 1.4, color: [.92, .92, .9] }); (this.ctx.audio as any)?.play?.('smoke_hiss', { pos: p, gain: 1 }); const P = this.ctx.physics as any; if (e.body && P?.has?.(e.body)) { try { P.setMotion?.(e.body, 'dynamic'); P.impulse(e.body, [R(-1, 1) * 22, 14, R(-1, 1) * 22]); } catch { } } setTimeout(() => em?.stop(), 3800); this.extinguish(p, 2.6, 1); return true;
  }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    if (dt <= 0) return; const t0 = performance.now(); if ((this.cars -= dt) < 0) { this.cars = .5; const cam = this.ctx.view.pos; for (const v of this.ctx.ents.near(cam, 90, 'vehicle', this.near).slice() as any[]) if (v.onFire && !v.removed) this.radiate([v.pos[0], v.pos[1] + .5, v.pos[2]], 1.4, (v.wreck ? 3.2 : 1.4) * (1 - this.rain * .5), .5, v.killer ?? null, 1, 4.6); }
    if (!this.all.length) return;
    for (const f of [...this.all]) { f.t += dt; f.next -= dt; if (f.next > 0) continue; const s = .25 - f.next; f.next = .25; this.tick(f, Math.min(.6, s)); }
    if ((this.hurtT -= dt) < 0) { this.hurtT = .4; for (const f of this.all) if (f.heat > .2) this.burn(f, .4); }
    if ((this.t -= dt) < 0) { this.t = 1.3; this.shape(); }
    this.ms = this.ms * .95 + (performance.now() - t0) * .05;
  }
  private tick(f: Flame, dt: number) {
    const e = f.ent; if (e && (e.state === 'gone' || e.removed)) { this.out(f, false); return; } if (f.pile && f.pile.dead) { this.out(f, false); return; }
    // rain falls into it unless there is a roof
    if (!f.cover && this.rain > .01) f.damp += this.rain * dt * .055 / (.6 + f.r) * (f.fam === 'fuel' ? .5 : 1); const up = Math.min(1, f.t / f.grow), left = f.fuel / Math.max(2.5, f.full * .22), want = Math.max(0, Math.min(up, left)) * (1 - Math.min(1, f.damp)); f.heat += (want - f.heat) * Math.min(1, dt * 1.6); f.fuel -= dt * Math.max(.25, f.heat); if (f.damp >= 1 || f.fuel <= 0 && f.heat < .05) { this.out(f, f.damp >= 1); return; }
    const A = Math.PI * f.r * f.r * 1.3; this.radiate(f.pos, f.r, Math.min(7, A) * f.heat, dt, f.by, f.gen, 1.1 + Math.min(2.6, f.r * 1.5));
    if (e || f.pile) this.char(f); for (const m of f.em) { const k = Math.max(.05, f.heat); m.rate = m.r0 * (.35 + .65 * k); m.scale = m.s0 * (.45 + .55 * k); } const r = Math.max(.4, f.r * 1.15) * (.55 + .45 * f.heat); if (Math.abs(r - f.said) > f.said * .3) this.say(f, true);
    if (f.t > 1.2) this.mark(f); if (f.room && f.heat > .55 && f.r > .3) this.windows(f, dt);
    // things on the way: the flame follows a body that moves
    if (e?.body && f.t % 1 < .3) { const z = this.sizeOf(e); if (Math.hypot(z.c[0] - f.pos[0], z.c[2] - f.pos[2]) > .25) { f.pos[0] = z.c[0]; f.pos[1] = z.c[1]; f.pos[2] = z.c[2]; for (const m of f.em) { m.pos[0] = f.pos[0] + m.off[0]; m.pos[1] = f.pos[1] + m.off[1]; m.pos[2] = f.pos[2] + m.off[2]; } } }
  }
  /** black and thinner while it burns */
  private char(f: Flame) {
    const S = this.ctx.gfx.scene, u = Math.min(1, f.burnt * 1.7), k = 1 - .955 * u * u * (3 - 2 * u); if (f.pile) { const b = f.pile; if (!f.tint) { const t = S.inst.u32[b.chunk.slot * 32 + 29]; f.tint = [((t & 255) / 255) ** 2, ((t >> 8 & 255) / 255) ** 2, ((t >> 16 & 255) / 255) ** 2]; } S.setTint(b.chunk.slot, f.tint.map(v => v * k)); if (f.burnt > .7 && Math.random() < .25) { let best = -1; for (let i = 0; i < b.n; i++) if (b.alive(i) && !b.stands(i) && b.state[i] !== 3 && (best < 0 || b.r[i] < b.r[best])) best = i; if (best >= 0 && b.r[best] < .11) this.h.debris.drop(b, best); } return; }
    const i = f.ent.inst; if (typeof i === 'number' && i >= 0 && f.tint) S.setTint(i, f.tint.map(v => v * k));
  }
  /** soot on the floor and on the walls beside it */
  private mark(f: Flame) {
    const fx = this.ctx.fx as any, P = this.ctx.physics as any; if (!fx?.decal || !P?.raycast) return; if (!f.scorch && !f.crown) { f.scorch = 1; const h = P.raycast([f.pos[0], f.pos[1] + .3, f.pos[2]], [0, -1, 0], 2.4, LAYER.world); if (h) fx.decal('scorch_b', h.point, h.normal, Math.max(.6, f.r * 3.1), { rot: R(0, 6.28), life: 1800, grow: 14, depth: .12 }); }
    if (f.soot < 3 && f.t > 4 + f.soot * 5 && f.heat > .5) { f.soot++; for (let i = 0; i < 5; i++) { const a = R(0, 6.28), h = P.raycast([f.pos[0], f.pos[1] + .55, f.pos[2]], [Math.cos(a), 0, Math.sin(a)], f.r + .75, LAYER.world); if (!h || Math.abs(h.normal[1]) > .3) continue; const s = Math.min(2.6, .9 + f.r * 1.5); fx.decal('stain_b', [h.point[0], h.point[1] + s * .55, h.point[2]], h.normal, s, { up: [0, 1, 0], life: 1800, grow: 16, depth: .12 }); break; } }
  }
  /** a room on fire: panes crack, burst, and the flames come out */
  private windows(f: Flame, dt: number) {
    if (f.plumes.length > 2) return; const B = this.ctx.buildings as any, pl = B?.planNow?.(f.room!.id), L = pl?.levels[f.room!.li]; if (!L) return; const O = pl.origin, x = f.pos[0] - O[0], z = f.pos[2] - O[2]; for (let wi = 0; wi < L.walls.length; wi++) { const w = L.walls[wi]; if (w.cls === 'P') continue; const ux = (w.b[0] - w.a[0]) / w.len, uz = (w.b[1] - w.a[1]) / w.len, d = -((x - w.a[0]) * w.n[0] + (z - w.a[1]) * w.n[1]); if (d < 0 || d > 4.2) continue; const s = (x - w.a[0]) * ux + (z - w.a[1]) * uz; for (const o of w.openings) { if (!/window|balcony_door|shopfront/.test(o.type)) continue; const ds = Math.max(o.s0 - s, 0, s - o.s1), q = Math.hypot(ds, d); if (q > 3.6) continue; const key = `${pl.id}/${o.id}`; if (f.plumes.some(p => p.key === key)) continue; const heat = (this.pane.get(key) ?? 0) + f.heat * f.r / (q * q + .6) * dt; this.pane.set(key, heat); const cx = Math.min(o.s1 - .1, Math.max(o.s0 + .1, s)), at = [O[0] + w.a[0] + ux * cx, O[1] + L.y + (o.y0 + o.y1) / 2, O[2] + w.a[1] + uz * cx], n = [w.n[0], 0, w.n[1]], np = (o.panes?.[0] ?? 1) * (o.panes?.[1] ?? 1), ref = { bldg: pl.id, opening: o.id, pane: Math.floor(R(0, np)), level: L.index ?? f.room!.li, wall: wi };
      if (heat > 1.6 && heat - f.heat * dt * f.r / (q * q + .6) <= 1.6) this.h.glass.hit(ref, at, n, { type: 'impact', energy: 30, r: .03, source: f.by, held: 15 }); if (heat > 4.2) { for (let p = 0; p < np; p++) this.h.glass.hit({ ...ref, pane: p }, at, n, { type: 'impact', energy: 200, r: .1, speed: 2.5, force: 'break', source: f.by, held: 15 }); this.plume(f, key, [O[0] + w.a[0] + ux * (o.s0 + o.s1) / 2 + n[0] * .18, O[1] + L.y + o.y1 - .25, O[2] + w.a[1] + uz * (o.s0 + o.s1) / 2 + n[2] * .18], n, o.s1 - o.s0, ux, uz); return; } } }
  }
  private pane = new Map<string, number>();
  private plume(f: Flame, key: string, p: number[], n: number[], w: number, ux: number, uz: number) { const fx = this.ctx.fx as any, em: any[] = []; if (fx?.emitter) { const s = Math.min(1.1, .45 + w * .22); em.push(fx.emitter('fire_large', { pos: p, dir: [n[0] * .5, 1, n[2] * .5], scale: s * .62, rate: .8, spread: [Math.abs(ux) * w * .4, .1, Math.abs(uz) * w * .4] })); for (const m of em) { m.s0 = m.scale; m.r0 = m.rate; } } f.plumes.push({ em, key }); fx?.decal?.('stain_b', [p[0], p[1] + .25 + w * .8, p[2]], n, Math.max(1.4, w * 1.35), { up: [0, 1, 0], life: 3600, grow: 25, depth: .5 }); (this.ctx.audio as any)?.play?.('fire_ignite', { pos: p, gain: 1.2, pitch: .7, prio: 1.8 }); }
  /** people and animals in the flames */
  private burn(f: Flame, dt: number) { if (f.crown) return; const L = this.ctx.ents.near(f.pos, f.r + 1, ['ped', 'player', 'animal'] as any, this.near).slice() as any[], hz = (this.ctx as any).combat?.haz; for (const e of L) { const dy = e.pos[1] - f.pos[1]; if (e.alive === false || dy > f.half[1] + 1 || dy < -1.7) continue; const d = Math.hypot(e.pos[0] - f.pos[0], e.pos[2] - f.pos[2]) - f.r * 1.1; if (d > .45) continue; e.damage?.({ amount: 11 * f.heat * dt * (d < .05 ? 1 : .5), type: 'fire', point: [e.pos[0], e.pos[1] + .5, e.pos[2]], dir: [0, 1, 0], impulse: 0, source: f.by }); if (d < .1 && f.heat > .5 && Math.random() < .35) hz?.torch?.(e, f.by); } }

  // ---------------------------------------------------------------- picture
  /** flames for this fire; few big ones far away, several small ones near */
  private effects(f: Flame) {
    const fx = this.ctx.fx as any; if (!fx?.emitter) return; const r = f.r, y = f.pos[1], H = f.half; const put = (kind: string, off: number[], scale: number, rate: number, o: any = {}) => { const m = fx.emitter(kind, { pos: [f.pos[0] + off[0], y + off[1], f.pos[2] + off[2]], scale, rate: rate * .4, ...o }); m.s0 = scale; m.r0 = rate; m.off = off; f.em.push(m); };
    if (f.crown) { put('fire_large', [0, H[1] * 2.2, 0], Math.min(1, .4 + r * .28), 1, { spread: [H[0] * .8, H[1], H[2] * .8] }); return; }
    if (r > .95) { put('fire_large', [0, 0, 0], Math.min(1.15, r * .52), 1); for (let i = 0; i < 3; i++) { const a = i * 2.1 + r, q = .85; put('fire_small', [Math.cos(a) * H[0] * q, -H[1] * .6, Math.sin(a) * H[2] * q], R(.8, 1.25), 1, { light: false }); } return; }
    const n = r > .55 ? 4 : r > .3 ? 3 : r > .2 ? 2 : 1; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r * 9, q = n > 1 ? .62 : 0; put('fire_small', [Math.cos(a) * H[0] * q, (i % 2 ? .5 : -.7) * H[1], Math.sin(a) * H[2] * q], R(.75, 1.1) * (.55 + r * 1.1), 1, { light: i === 0 }); }
    if (f.fam === 'plastic' && !f.cover) put('smoke_engine_black', [0, H[1] + .5, 0], .7 + r * .7, .7);
  }
  /** the picture follows the budget: far fires keep one emitter */
  private shape() { const c = this.ctx.view.pos; for (const f of this.all) { const d = Math.hypot(f.pos[0] - c[0], f.pos[1] - c[1], f.pos[2] - c[2]), lv = d < 60 ? 0 : d < 220 ? 1 : 2; if (f.level < 0) { f.level = lv; continue; } if (lv === f.level) continue; f.level = lv; for (let i = 0; i < f.em.length; i++) f.em[i].on = lv === 0 || i === 0; if (f.room && f.t > 3 && !f.cover) this.shelter(f); } }

  // ---------------------------------------------------------------- the end
  private out(f: Flame, wet: boolean) {
    if (f.dead) return; f.dead = true; const i = this.all.indexOf(f); if (i >= 0) this.all.splice(i, 1); for (const m of [...f.em, ...f.plumes.flatMap(p => p.em)]) m.stop?.(); this.say(f, false); const fx = this.ctx.fx as any, e = f.ent; if (wet) { fx?.burst('smoke_engine_white', [f.pos[0], f.pos[1] + .2, f.pos[2]], { scale: .8 + f.r, n: 8 }); (this.ctx.audio as any)?.play?.('smoke_hiss', { pos: f.pos, gain: .5, pitch: .8 }); if (e) { this.busy.delete(e); this.dose.set(e, 0); } if (f.pile) this.busy.delete(f.pile); }
    else fx?.burst('embers', [f.pos[0], f.pos[1] + .1, f.pos[2]], { n: 20 }); if (!e || e.state === 'gone' || f.burnt < .75) return;
    // burnt out: thin things are ash, wood falls into charred pieces, the rest stays as a black frame
    const m = e.def?.mass ?? 8, k = this.h.props.kindOf(e); if (e.tree) { this.keep(e); return; } if ((f.fam === 'paper' || f.fam === 'fabric' || f.fam === 'plant') && m < 4 || m < .5) { e.remove?.(); e.state = 'gone'; fx?.burst('dust_impact', f.pos, { scale: .6, color: [.08, .08, .08] }); return; } if (k?.out && k.rec.mode === 'kit') { this.h.props.crumble(e, k, f.by); return; } this.keep(e);
  }
  private keep(e: any) { if (e.key !== undefined) this.charred.set(String(e.key), 1); }
  /** burnt things that stream in again are black */
  repaint(list: Iterable<any>) { if (!this.charred.size) return; const S = this.ctx.gfx.scene; for (const e of list) if (this.charred.has(String(e.key)) && typeof e.inst === 'number' && e.inst >= 0 && !this.busy.has(e)) { this.busy.add(e); S.setTint(e.inst, [.045, .04, .036]); } }
  save() { return { charred: [...this.charred.keys()], fires: this.all.filter(f => f.fuel > 6 && !f.ent && !f.pile).map(f => [f.pos.map(v => +v.toFixed(2)), +f.r.toFixed(2), +f.fuel.toFixed(1)]) }; }
  load(d: any) {
    this.clear();
    for (const k of d?.charred ?? []) this.charred.set(k, 1);
    // Resume each pool at its saved radius, without a second ignition sound or heat pulse.
    for (const [pos, r, fuel] of d?.fires ?? []) {
      if (!Array.isArray(pos) || pos.length !== 3 || !pos.every(Number.isFinite) ||
          !Number.isFinite(r) || r <= 0 || !Number.isFinite(fuel) || fuel <= 0) continue;
      this.add(new Flame(pos.slice(), [r, .02, r], fuel, .5, 0, null), true);
    }
  }
  clear() { for (const f of [...this.all]) { f.ent = null; f.pile = null; f.damp = 1; for (const m of [...f.em, ...f.plumes.flatMap(p => p.em)]) m.stop?.(); this.say(f, false); } this.all.length = 0; this.charred.clear(); this.pane.clear(); this.busy = new WeakSet(); this.dose = new WeakMap(); }
}
