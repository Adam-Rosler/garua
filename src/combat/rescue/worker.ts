// People who help: medics, fire-fighters, the clerk of the depot. Legs from the fighters, seats from the patrol crews, behaviour as small scripts that read like stage directions.
import { damp, wrapAngle } from '../../core/math'; import { Rng } from '../../core/rng'; import type { Actor, Ctx, V3Like, Vehicle } from '../types'; import type { Combat } from '../hub'; import { Mover } from '../ai/mover'; import { Crew } from '../police/crew'; import { wounds } from '../damage'; import { copy7, mix7, type Grasp } from '../holds';
/** a script; every `yield` waits for the next frame and returns its dt */
export type Act = Generator<void, any, number>;
export class Worker {
  readonly m: Mover; readonly crew: Crew; act: Act | null = null; gone = false; readonly rng: Rng; /** things in the hands */ atts: { remove(): void; show(v: boolean): void }[] = [];
  /** both hands on a tool in front of the body, null = arms swing freely */ grasp: Grasp | null = null; private had = false; private hands = { space: 'aim' as const, r: new Float32Array(7), w: 0, l: new Float32Array(7), wl: 0, fingersR: 'open', fingersL: 'open' };
  constructor(readonly a: Actor, readonly ctx: Ctx, readonly hub: Combat) { this.m = new Mover(ctx, hub.roster.nav, a, hub.clips); this.crew = new Crew(a, ctx, hub); this.rng = new Rng(a.id * 53 + 1); (a as any).brain = 'rescue'; (a as any).duty = 'rescue'; hub.rules.install(a); }
  get ok() { return !this.gone && !this.a.removed && this.a.alive !== false && !this.a.ragdoll && wounds(this.a).stun <= 0; }
  dist(p: V3Like) { return Math.hypot(p[0] - this.a.pos[0], p[2] - this.a.pos[2]); }
  yawTo(p: V3Like) { return Math.atan2(p[0] - this.a.pos[0], p[2] - this.a.pos[2]); }
  run(g: Act | null) { this.act = g; }
  update(dt: number) { const a = this.a; if (this.gone) return; if (a.removed) { this.gone = true; return; } if (!this.crew.busy && this.crew.state !== 'seat') this.m.frame(dt); this.crew.update(dt); this.tool(dt); if (!this.ok) { this.m.stop(); return; } const g = this.act; if (g && g.next(dt).done && this.act === g) this.act = null; }
  fixed(dt: number) { if (!this.gone) this.m.fixed(dt); }
  /** arms and knees that go with the tool */
  private tool(dt: number) { const G = this.ok ? this.grasp : null, H = this.hands, a: any = this.a; if (!G && !this.had) return; if (G) { if (!this.had) { copy7(H.r, G.r); if (G.l) copy7(H.l, G.l); } else { const k = 1 - Math.exp(-dt * 7); mix7(H.r, H.r, G.r, k); if (G.l) mix7(H.l, H.l, G.l, k); } H.fingersR = G.fr; H.fingersL = G.fl; } this.had = true; H.w = damp(H.w, G ? 1 : 0, 7, dt); H.wl = damp(H.wl, G?.l ? 1 : 0, 7, dt); if (!G && H.w < .02) { this.had = false; H.w = H.wl = 0; a.hold = null; return; } a.hold = H; if (a.gait && G) a.gait.crouch = Math.max(a.gait.crouch ?? 0, G.low * H.w); }
  say(c: string, p = 1) { return this.hub.roster.barks.say(this.a, c, 'rescue', { p, force: p >= 1 }); }
  hold(model: string, bone: string, pos?: number[], quat?: number[]) { const h = this.hub.gear.whole.get(model); const f = (this.a as any).attach; if (!h || typeof f !== 'function') return null; const t = f.call(this.a, h, bone, pos, quat); this.atts.push(t as any); return t; }
  drop() { for (const t of this.atts) t.remove(); this.atts.length = 0; this.grasp = null; }
  // ---------------------------------------------------------------- stage directions
  *wait(s: number): Act { while (s > 0) s -= yield; }
  /** walks there; false when there is no way */
  *go(p: V3Like | (() => V3Like), speed = 1.5, near = .35, max = 40): Act { let t = 0, bad = 0, d0 = 1e9, still = 0; for (;;) { const q = typeof p === 'function' ? p() : p, d = this.dist(q); if (d < near) { this.m.stop(); return true; } this.m.go([q[0], q[1], q[2]], { speed, near: near * .8, partial: true, face: null }); const dt = yield; t += dt; bad = this.m.failed ? bad + dt : 0; still = d < d0 - .05 ? 0 : still + dt; if (d < d0 - .05) d0 = d; if (bad > 3.5 || t > max || this.m.arrived && this.m.short && still > 1.5 || still > 9) { this.m.stop(); return d < near + .8; } } }
  *turn(yaw: number, max = 1.1): Act { this.m.stop(); this.m.face = yaw; let t = 0; while (t < max && Math.abs(wrapAngle(yaw - (this.a.yaw ?? 0))) > .1) t += yield; }
  /** out of the vehicle */
  *out(): Act { const c = this.crew; if (c.state === 'seat' && !c.exit()) c.release(); while (c.busy) yield; this.m.teleport(this.a.pos, this.a.yaw); this.m.face = null; }
  *into(v: Vehicle, i: number): Act { const c = this.crew; c.board(v, i); let ok = yield* this.go(() => c.doorPoint(), 1.7, .55, 35); if (!ok && this.dist(c.doorPoint()) < 3) ok = true; if (!ok || (v as any).removed) { c.release(); return false; } this.m.stop(); c.enter(); while (c.busy) yield; return (c.state as string) === 'seat'; }
  *clip(key: string, s: number, o: any = {}): Act { this.m.stop(); this.hub.clips.play(this.a, key, { loop: true, fade: .3, ...o }); yield* this.wait(s); if (o.keep !== true) this.a.stop?.(undefined, .35); }
  /** off the map */
  remove() { if (this.gone) return; this.gone = true; this.act = null; this.drop(); this.m.stop(); this.m.release(); this.crew.release(); if (!this.a.removed) { this.hub.all.get(this.a.id)?.remove(); this.hub.all.delete(this.a.id); this.ctx.actors?.remove(this.a); } }
}
