import type { Ctx, Entity, V3Like } from '../../core/types'; import { LAYER, PS } from '../../core/types'; import type { ModelHandle } from '../../gfx/scene';
/** Door leaves of landmarks: a model instance with a moving collision body. Objects of this class have the same shape as the doors of ctx.interiors (docs/runtime/interiors.md). */
export interface DoorDef { id: string; pos: number[]; yaw: number; w: number; h: number; kind: 'swing' | 'slide'; hinge: 'left' | 'right'; open: number; locked?: boolean; model?: string; auto?: string; slide?: number[] }
const yq = (a: number) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], ease = (t: number) => t * t * (3 - 2 * t);
export class Door {
  id: string; kind: string; /** middle of the opening this leaf closes, at floor level */ pos: number[]; locked: boolean; open = 0; auto?: string; w: number; h: number; yaw: number; hinge: number[]; body = 0; broken = false; private t = 0; private want = 0; private s: number; private dir = 1; private hold = 0; private inst = -1; private side: number; mat: string; keep = false;
  constructor(private ctx: Ctx, public place: string, public def: DoorDef, w: (p: V3Like) => number[], yaw: number, h: ModelHandle | null, L: number[], public mate: Door | null) {
    this.id = place + '/' + def.id; this.kind = def.kind === 'slide' ? 'sliding' : 'swing'; this.locked = !!def.locked; this.auto = def.auto; this.w = def.w; this.h = def.h; this.yaw = yaw + def.yaw; this.hinge = w(def.pos); this.side = def.hinge === 'right' ? -1 : 1; this.mat = /vidrio|glass|kiosk|slide/.test(def.model ?? '') ? 'shop glass' : /servicio|metal/.test(def.model ?? '') ? 'metal' : 'wood';
    let a = def.open; if (def.kind === 'swing' && def.hinge === 'right' && mate && Math.sign(mate.def.open) === Math.sign(a)) a = -a; this.s = a; const c = Math.cos(this.yaw), n = Math.sin(this.yaw), m = this.side * this.w / 2; this.pos = [this.hinge[0] + m * c, this.hinge[1], this.hinge[2] - m * n]; const S = ctx.gfx.scene; if (h) this.inst = S.addInstance(h, { pos: this.hinge, quat: yq(this.yaw), light: [L[0], L[1], 1, L[2]] });
    const P = ctx.physics; if (P) { const wood = this.mat === 'wood'; this.body = P.add({ shape: { type: 'box', half: [this.w / 2 - .01, this.h / 2 - .01, .024] }, pos: this.mid(), quat: yq(this.yaw), motion: 'kinematic', layer: this.mat === 'shop glass' ? LAYER.glass : LAYER.world, surface: this.mat === 'shop glass' ? PS.glass : wood ? PS.wood : PS.metal, user: { door: this } } as any); if (this.inst >= 0) P.bindInst?.(this.body, this.inst, 1, [-this.side * this.w / 2, -this.h / 2, 0]); }
  }
  private angle() { return this.def.kind === 'slide' ? 0 : this.s * this.dir * this.open; }
  private shift(): number[] { if (this.def.kind !== 'slide') return [0, 0, 0]; const d = this.def.slide ?? [-this.side * this.def.open, 0, 0], c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.open; return [(d[0] * c + d[2] * s) * k, d[1] * k, (-d[0] * s + d[2] * c) * k]; }
  private mid() { const a = this.yaw + this.angle(), o = this.shift(), m = this.side * this.w / 2; return [this.hinge[0] + o[0] + m * Math.cos(a), this.hinge[1] + this.h / 2, this.hinge[2] + o[2] - m * Math.sin(a)]; }
  get moving() { return this.t !== this.want; }
  /** 0 closed … 1 open. A swing door opens away from the person who pushes it */
  set(v: number, who?: Entity | { pos: V3Like } | null) {
    if (this.broken || v > 0 && this.locked) return; v = v > .5 ? 1 : 0; this.hold = 3.6; if (v === this.want) return; if (v && this.t < .02 && this.def.kind === 'swing' && who) { const dx = who.pos[0] - this.hinge[0], dz = who.pos[2] - this.hinge[2], front = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) > 0; /* a leaf with its hinge at the left turns to the front with a negative angle */ const toFront = this.s * this.side < 0; this.dir = toFront === front ? -1 : 1; }
    this.want = v; this.ctx.events?.emit?.('door', { id: this.id, pos: this.pos, open: !!v, kind: this.auto ? 'auto' : this.kind + ' ' + this.mat, who: who ?? null });
  }
  /** keeps an open leaf open */
  stay(s: number) { this.hold = Math.max(this.hold, s); }
  /** closes even when people stand near (lifts look for themselves) */
  shut() { this.hold = 0; if (this.want) this.set(0); }
  kick(who?: any) { if (this.def.kind !== 'swing') return; const l = this.locked; this.locked = false; this.set(1, who); this.t = Math.max(this.t, .35); this.hold = 20; if (l) this.ctx.events?.emit?.('door', { id: this.id, pos: this.pos, open: true, kick: true, kind: this.mat, who: who ?? null }); }
  /** one physics tick */
  fixed(dt: number) {
    if (this.want && !this.keep && (this.hold -= dt) <= 0) { if (this.someone(1.35)) this.hold = .8; else this.set(0); } if (this.t === this.want) return; const r = dt / (this.def.kind === 'slide' ? .75 : this.h > 4 ? 2.2 : .62); this.t = this.want > this.t ? Math.min(this.want, this.t + r) : Math.max(this.want, this.t - r * (this.def.kind === 'slide' ? 1 : .62)); this.open = ease(this.t); this.pose(dt);
  }
  private pose(dt: number) { const q = yq(this.yaw + this.angle()); if (this.body) this.ctx.physics!.moveKinematic(this.body, this.mid(), q, dt); else if (this.inst >= 0) { const o = this.shift(); this.ctx.gfx.scene.setTransform(this.inst, [this.hinge[0] + o[0], this.hinge[1] + o[1], this.hinge[2] + o[2]], q, 1); } }
  someone(r: number): any { const c = this.ctx, p = c.player?.pos; if (p && Math.hypot(p[0] - this.pos[0], p[2] - this.pos[2]) < r && Math.abs(p[1] - this.pos[1]) < 1.6) return c.player!.ent ?? { pos: p }; const l = c.ents?.near?.(this.pos, r, ['ped', 'player']); return l?.find(e => e.alive !== false && Math.abs(e.pos[1] - this.pos[1]) < 1.6) ?? null; }
  snap(v: number) { this.t = this.want = v; this.open = v; const P = this.ctx.physics; if (this.body && P) P.setPose(this.body, this.mid(), yq(this.yaw + this.angle())); if (this.inst >= 0) { const o = this.shift(); this.ctx.gfx.scene.setTransform(this.inst, [this.hinge[0] + o[0], this.hinge[1], this.hinge[2] + o[2]], yq(this.yaw + this.angle()), 1); } }
  remove() { if (this.body) this.ctx.physics?.remove(this.body); if (this.inst >= 0) this.ctx.gfx.scene.removeInstance(this.inst); this.body = 0; this.inst = -1; }
}
/** All resident landmark doors: opening for people who walk at them, platform doors for docked buses, closing behind everybody */
export class Doors {
  all: Door[] = []; private k = 0; constructor(private ctx: Ctx) { }
  add(d: Door) { this.all.push(d); (this.ctx.interiors as any)?.addDoor?.(d); } drop(place: string) { this.all = this.all.filter(d => { if (d.place !== place) return true; (this.ctx.interiors as any)?.removeDoor?.(d.id); d.remove(); return false; }); }
  near(p: V3Like, r: number, o: Door[] = []): Door[] { for (const d of this.all) if (Math.hypot(d.pos[0] - p[0], d.pos[2] - p[2]) < r && Math.abs(d.pos[1] - p[1]) < 3) o.push(d); return o; }
  fixed(dt: number) {
    for (const d of this.all) d.fixed(dt); const n = this.all.length; if (!n) return; /* a few checks per tick */ for (let j = 0; j < 3; j++) { const d = this.all[this.k = (this.k + 1) % n]; if (d.locked || d.keep && d.open > .5 || d.auto === 'lift') continue; if (d.auto === 'bus') { d.set(this.bus(d) ? 1 : 0); continue; } if (d.open > .5) continue; const w = d.someone(1.25 + (d.h > 4 ? .8 : 0)); if (!w) continue; const v = w.vel, dx = d.pos[0] - w.pos[0], dz = d.pos[2] - w.pos[2], l = Math.hypot(dx, dz) || 1; if (v && (v[0] * dx + v[2] * dz) / l > .25) d.set(1, w); }
  }
  /** platform doors open while a bus stands in front of them */
  private bus(d: Door): boolean { const V = this.ctx.vehicles?.all; if (!V) return false; for (const v of V) if (v.type === 'bus' && Math.abs(v.speed) < .3) { const dx = d.pos[0] - v.pos[0], dz = d.pos[2] - v.pos[2]; if (dx * dx + dz * dz < 90) { const s = Math.sin(v.yaw ?? 0), c = Math.cos(v.yaw ?? 0), along = Math.abs(dx * s + dz * c), side = Math.abs(dx * c - dz * s); if (side < 2.9 && along < 6.5) return true; } } return false; }
}
