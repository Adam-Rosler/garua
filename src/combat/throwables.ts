// Things that are thrown: bottles, bricks, stones, fire bottles, smoke. Real bodies in the physics world; the preview arc uses the same numbers, so what you see is what you get.
import { Rng } from '../core/rng'; import { LAYER, PS, type Contact, type Shape } from '../core/types';
import type { Ctx, Entity, V3Like, WeaponDef } from './types'; import type { Gear } from './gear'; import { weapon } from './weapons'; import type { Hazards } from './hazards';
import { castBody, newBodyHit } from './limbs';
const BODIES: Entity['kind'][] = ['player', 'ped', 'animal'];
interface Flying { def: WeaponDef; body: number; inst: number; owner: Entity | null; t: number; fuse: number; hit: boolean; ent: Entity; done: boolean; em: { pos: V3Like; stop(): void } | null; p: number[]; q: number[]; rest: number }
const SHAPES: Record<string, Shape> = { fire_bottle: { type: 'capsule', r: .037, h: .085 }, bottle_glass: { type: 'capsule', r: .037, h: .1 }, smoke: { type: 'cylinder', r: .031, h: .066 }, brick_single: { type: 'box', half: [.06, .045, .12] }, rock: { type: 'sphere', r: .045 } };
const SURF: Record<string, number> = { fire_bottle: PS.glass, bottle_glass: PS.glass, smoke: PS.metal, brick_single: PS.brick, rock: PS.stone };
const G = 9.81;
export class Throwables { live: Flying[] = []; private rng = new Rng(0x7403); readonly arc = new Float32Array(3 * 40); arcN = 0; /** where the previewed throw ends */ end = [0, 0, 0]; endN = [0, 1, 0]; private off: (() => void) | null = null; private byBody = new Map<number, Flying>();
  constructor(private ctx: Ctx, private gear: Gear, private haz: Hazards, private onHit?: (owner: Entity | null, def: WeaponDef, p: number[], victim: Entity | null) => void) { }
  bindContacts() { if (this.off || !this.ctx.physics) return; this.off = this.ctx.physics.onContact(c => this.contact(c), .02); }
  /** launch velocity to reach a point: flat when close, lobbed when far; high = throw over something */
  solve(from: V3Like, to: V3Like, speed: number, high = false): number[] { const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], d = Math.max(.3, Math.hypot(dx, dz)); const v2 = speed * speed, disc = v2 * v2 - G * (G * d * d + 2 * dy * v2); let th: number; if (disc < 0) th = Math.PI / 4 + Math.atan2(dy, d) * .5; else th = Math.atan((v2 + (high ? 1 : -1) * Math.sqrt(disc)) / (G * d)); const h = Math.cos(th) * speed; return [dx / d * h, Math.sin(th) * speed, dz / d * h]; }
  /** throw along a view direction: a little upwards, like an arm does it */
  along(dir: V3Like, speed: number): number[] { const y = dir[1] + .16, l = Math.hypot(dir[0], y, dir[2]) || 1, s = speed * (dir[1] < -.5 ? .6 : 1); return [dir[0] / l * s, y / l * s, dir[2] / l * s]; }
  /** fills the preview; returns the number of points */
  preview(from: V3Like, vel: V3Like, ignore = -1): number { const p = [from[0], from[1], from[2]], v = [vel[0], vel[1], vel[2]], A = this.arc, d = [0, 0, 0]; let n = 0; const dt = 1 / 22; A[0] = p[0]; A[1] = p[1]; A[2] = p[2]; n = 1; for (let i = 1; i < 40; i++) { const vy = v[1] - G * dt * .5, x = v[0] * dt, y = vy * dt, z = v[2] * dt, l = Math.hypot(x, y, z); v[1] -= G * dt; d[0] = x / l; d[1] = y / l; d[2] = z / l; const h = this.ctx.physics?.raycast(p, d, l, LAYER.solid | LAYER.character, ignore) ?? null; if (h) { for (let a = 0; a < 3; a++) { A[n * 3 + a] = h.point[a]; this.end[a] = h.point[a]; this.endN[a] = h.normal[a]; } n++; break; } p[0] += x; p[1] += y; p[2] += z; for (let a = 0; a < 3; a++) { A[n * 3 + a] = p[a]; this.end[a] = p[a]; } n++; if (p[1] < -40) break; } this.arcN = n; return n; }
  launch(owner: Entity | null, id: string, from: V3Like, vel: V3Like): Entity | null { const { ctx } = this, ph = ctx.physics; if (!ph) return null; this.bindContacts(); const def = weapon(id), T = def.throw; if (!T) return null; const h = this.gear.whole.get(def.model!) ?? null, inst = h ? ctx.gfx.scene.addInstance(h, { dynamic: true, pos: from as any }) : -1; const r = this.rng; const ent = ctx.ents.add({ kind: 'projectile', pos: [from[0], from[1], from[2]], radius: .1, height: .1, thrown: id, owner } as any) as Entity; const y = Math.atan2(vel[0], vel[2]); const w = T.spin; const center = h ? [(h.min[0] + h.max[0]) / 2, (h.min[1] + h.max[1]) / 2, (h.min[2] + h.max[2]) / 2] : [0, 0, 0];
    const body = ph.add({ shape: SHAPES[id] ?? { type: 'sphere', r: .05 }, pos: [from[0] + vel[0] * .012, from[1] + vel[1] * .012, from[2] + vel[2] * .012], mass: T.mass, layer: LAYER.debris, surface: SURF[id] ?? PS.stone, friction: .7, restitution: id === 'smoke' ? .42 : id === 'rock' ? .38 : .15, vel: [vel[0], vel[1], vel[2]], angVel: [Math.cos(y) * w, r.range(-2, 2), -Math.sin(y) * w], ccd: true, entity: ent, inst: inst >= 0 ? inst : undefined, instOffset: [-center[0], -center[1], -center[2]], angDamp: .3 }); (ent as any).body = body;
    const f: Flying = { def, body, inst, owner, t: 0, fuse: T.fuse, hit: false, ent, done: false, em: null, p: [from[0], from[1], from[2]], q: [0, 0, 0, 1], rest: 0 }; if (id === 'fire_bottle') f.em = ctx.fx?.emitter('fire_small', { pos: f.p, scale: .35 }) ?? null; this.live.push(f); this.byBody.set(body, f); ctx.audio?.play('whoosh', { pos: from, gain: .4 }); return ent; }
  /** a body in flight met something */
  private contact(c: Contact) { const f = this.byBody.get(c.a) ?? this.byBody.get(c.b); if (!f || f.done) return; const a = this.byBody.get(c.a) === f, other = a ? c.eb : c.ea, surf = a ? c.sb : c.sa; if (f.t < .06 && other === f.owner) return; const T = f.def.throw!; if (!f.hit) { f.hit = true; this.strike(f, other, c.point, [c.normal[0] * (a ? -1 : 1), c.normal[1] * (a ? -1 : 1), c.normal[2] * (a ? -1 : 1)], c.speed, surf); if (T.on === 'impact' && c.speed > 2.2) f.done = true; } else if (T.on === 'impact' && c.speed > 3.2) { this.burst(f, c.point, c.normal); f.done = true; } else if (c.speed > 1) this.ctx.audio?.impact(surf, c.point, T.mass * c.speed * c.speed / 2, SURF[f.def.id]); }
  private bodies: Entity[] = [];
  private bodyHit = newBodyHit();
  /** Crowd members can be animated without physics bodies. Sweep the distance
   * travelled since the last pose against the same hit volumes as projectiles. */
  private sweep(f: Flying) {
    const ph = this.ctx.physics!, o = f.ent.pos;
    const dx = f.p[0] - o[0], dy = f.p[1] - o[1], dz = f.p[2] - o[2];
    const distance = Math.hypot(dx, dy, dz);
    if (distance < .001) return;
    const dir = [dx / distance, dy / distance, dz / distance];
    let best = distance, victim: Entity | null = null;
    const hit = this.bodyHit;
    for (const e of this.ctx.ents.near(o, distance + 1.7, BODIES, this.bodies)) {
      if (e === f.owner || e.removed || e.alive === false || (e as any).seat) continue;
      if (castBody(e, o, dir, best, hit, .05)) { best = hit.t; victim = e; }
    }
    if (!victim || ph.raycast(o, dir, best, LAYER.world | LAYER.glass | LAYER.vehicle | LAYER.dynamic, f.body)) return;
    const speed = Math.hypot(...ph.vel(f.body, [0, 0, 0]));
    if (speed < 1) return;
    f.hit = true;
    const point = [o[0] + dir[0] * best, o[1] + dir[1] * best, o[2] + dir[2] * best];
    this.strike(f, victim, point, [-dir[0], -dir[1], -dir[2]], speed, PS.flesh);
    if (f.def.throw!.on === 'impact' && speed > 2.2) { f.done = true; return; }
    for (let i = 0; i < 3; i++) f.p[i] = point[i] - dir[i] * .06;
    ph.setPose(f.body, f.p, f.q);
    ph.setVel(f.body, [-dir[0] * speed * .18, .45, -dir[2] * speed * .18]);
  }
  private strike(f: Flying, other: Entity | null, p: number[], n: number[], speed: number, surf: number) { const T = f.def.throw!, { ctx } = this; const v: number[] = [0, 0, 0]; ctx.physics?.vel(f.body, v); const l = Math.hypot(v[0], v[1], v[2]) || 1, dir = [v[0] / l, v[1] / l, v[2] / l]; const k = Math.min(1.3, speed / T.speed); this.onHit?.(f.owner, f.def, p, other); if (other && other !== f.owner && (other.kind === 'ped' || other.kind === 'player' || other.kind === 'animal' || other.kind === 'vehicle')) other.damage?.({ amount: T.damage * k, type: 'melee', point: p, dir, impulse: T.mass * speed * 1.4, source: f.owner, weapon: f.def.id }); else if (surf === PS.glass) (ctx.destruct as any)?.breakGlass?.({ point: p, normal: n, body: 0, entity: other } as any, p, dir, { type: 'melee', energy: T.mass * speed * speed / 2, r: .06 }); else if (other?.kind === 'prop') ctx.destruct?.hitProp(other, { amount: T.damage * k * .8, type: 'impact', point: p, dir, impulse: T.mass * speed, source: f.owner, weapon: f.def.id }); if (T.on === 'impact' && speed > 2.2) this.burst(f, p, n); else { ctx.audio?.impact(surf, p, T.mass * speed * speed / 2, SURF[f.def.id]); ctx.fx?.impact(surf, p, n, 30, { dir }); } }
  private burst(f: Flying, p: V3Like, n: V3Like) { const { ctx } = this, T = f.def.throw!; ctx.fx?.burst('glass_shards', p, { dir: n, scale: .5 }); ctx.audio?.play('bottle_break', { pos: p }); if (T.effect === 'fire') this.haz.fireBottle(p, n, f.owner); else ctx.events.emit('noise', { pos: p, r: 14, by: f.owner }); }
  /** stop something in flight (picked up, scene change) */
  private remove(i: number) { const f = this.live[i]; this.live.splice(i, 1); this.byBody.delete(f.body); this.ctx.physics?.remove(f.body); f.em?.stop(); if (f.inst >= 0) this.ctx.gfx.scene.removeInstance(f.inst); this.ctx.ents.remove(f.ent); }
  update(dt: number) { const ph = this.ctx.physics; if (!ph) return; for (let i = this.live.length - 1; i >= 0; i--) { const f = this.live[i]; f.t += dt; if (!f.done && ph.has(f.body)) { ph.pose(f.body, f.p, f.q); if (!f.hit) this.sweep(f); for (let a = 0; a < 3; a++) f.ent.pos[a] = f.p[a]; this.ctx.ents.moved(f.ent); if (f.em) for (let a = 0; a < 3; a++) (f.em.pos as any)[a] = f.p[a]; if (f.def.throw!.on === 'fuse' && f.fuse > 0) { f.fuse -= dt; if (f.fuse <= 0) this.haz.smokeCan(f.p, f.ent, f.owner); } } const wy = this.ctx.world?.waterY?.(f.p[0], f.p[2]); if (wy !== undefined && f.p[1] < wy - 1) f.done = true; if (f.done || f.t > (f.def.throw!.effect === 'smoke' ? 60 : 25) || f.p[1] < -80) this.remove(i); } }
  clear() { while (this.live.length) this.remove(this.live.length - 1); }
}
