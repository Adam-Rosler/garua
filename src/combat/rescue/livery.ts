// The engine of the volunteer firefighters: body, roof gear and warning lamps around the ordinary lorry, emblems that swing with its doors.
import { quat, v3 } from '../../core/math'; import type { Gear } from '../gear'; import type { Ctx } from '../types';
/** where the emblem sits on the closed door (frame of the lorry) */
const DOOR = { x: .998, y: 1.21, z: 2.17 }; const HALF = Math.SQRT1_2;
interface Kit { v: any; body: number; lamp: number[]; doors: { inst: number; k: number; s: number }[]; L: any; t: number }
export class FireLivery {
  private kits: Kit[] = []; private p = [0, 0, 0]; private q = [0, 0, 0, 1]; private a = [0, 0, 0, 1]; private o = [0, 0, 0];
  constructor(private ctx: Ctx, private gear: Gear) { }
  /** the lorry gets its body as soon as the models are there */
  dress(v: any) { if (this.kits.some(k => k.v === v)) return; const k: Kit = { v, body: -1, lamp: [], doors: [], L: null, t: 0 }; this.kits.push(k); void this.gear.rescue(); }
  private build(k: Kit): boolean { const W = this.gear.whole, h = W.get('fire_kit'); if (!h) return false; const S = this.ctx.gfx.scene, v = k.v, opt = { dynamic: true, pos: v.rpos ?? v.pos, quat: v.rquat ?? v.quat }; k.body = S.addInstance(h, opt); for (const n of ['beacon_l', 'beacon_r']) { const b = W.get(n); if (b) k.lamp.push(S.addInstance(b, { ...opt, emissive: 0 })); } return true; }
  private emblems(k: Kit) { const h = this.gear.whole.get('fire_door'), J: Map<string, number> | undefined = k.v.model?.rig?.joints; if (!h || !J) return; const S = this.ctx.gfx.scene; for (const [n, s] of [['door_fl', 1], ['door_fr', -1]] as [string, number][]) { const j = J.get(n); k.doors.push({ inst: S.addInstance(h, { dynamic: true, pos: k.v.pos }), k: j ?? -1, s }); } }
  update(dt: number) { const S = this.ctx.gfx.scene;
    for (let i = this.kits.length - 1; i >= 0; i--) { const k = this.kits[i], v = k.v; if (v.removed) { this.drop(k); this.kits.splice(i, 1); continue; } if (k.body < 0 && !this.build(k)) continue; if (!k.doors.length && v.arrived !== false) this.emblems(k);
      const p: number[] = v.rpos ?? v.pos, q: number[] = v.rquat ?? v.quat; S.setTransform(k.body, p, q); for (const l of k.lamp) S.setTransform(l, p, q); for (const d of k.doors) this.door(k, d, p, q);
      // two double flashes, left and right in turn
      const on = !!(v.siren || v.lightbar); if (on) k.t = (k.t + dt * 1.55) % 1; let g = [0, 0]; if (on) { const f = (t: number) => t > 0 && t < .11 || t > .17 && t < .3 ? 1 : 0; g = [f(k.t), f((k.t + .5) % 1)]; } for (let j = 0; j < k.lamp.length; j++) S.setEmissive(k.lamp[j], g[j] * 9000);
      if (on && !k.L) k.L = this.ctx.gfx.lights.add({ pos: p, color: [900, 40, 20], range: 26, importance: 2 }, true); if (k.L) { const L = k.L, b = g[0] + g[1]; L.on = on && b > 0; L.color[0] = 1700 * b; L.color[1] = 60 * b; L.color[2] = 34 * b; const o = this.o; o[0] = (g[0] - g[1]) * .42; o[1] = 3.42; o[2] = 1.85; v3.rot(this.p, o, q); for (let c = 0; c < 3; c++) L.pos[c] = p[c] + this.p[c]; } } }
  private door(k: Kit, d: Kit['doors'][0], p: number[], q: number[]) { const S = this.ctx.gfx.scene, v = k.v, st = v.joints?.[d.k], art = v.model?.rig?.jointArt?.[d.k]; if (st?.gone) { S.setTransform(d.inst, [0, -900, 0], [0, 0, 0, 1]); return; } const o = this.o; o[0] = DOOR.x * d.s; o[1] = DOOR.y; o[2] = DOOR.z; const a = this.a; a[0] = a[1] = a[2] = 0; a[3] = 1; if (art && st && st.v > .002) { const w = st.v * art.open / 2, s = Math.sin(w), A = art.axis; a[0] = A[0] * s; a[1] = A[1] * s; a[2] = A[2] * s; a[3] = Math.cos(w); for (let c = 0; c < 3; c++) o[c] -= art.pivot[c]; v3.rot(o, o, a); for (let c = 0; c < 3; c++) o[c] += art.pivot[c]; } v3.rot(this.p, o, q); for (let c = 0; c < 3; c++) this.p[c] += p[c];
    // the emblem looks along +z of its own model, the door to the side
    const y = [0, HALF * d.s, 0, HALF]; quat.mul(this.q, a, y); quat.mul(this.q, q, this.q); S.setTransform(d.inst, this.p, this.q); }
  private drop(k: Kit) { const S = this.ctx.gfx.scene; if (k.body >= 0) S.removeInstance(k.body); for (const l of k.lamp) S.removeInstance(l); for (const d of k.doors) S.removeInstance(d.inst); if (k.L) this.ctx.gfx.lights.remove(k.L); }
  clear() { for (const k of this.kits) this.drop(k); this.kits.length = 0; }
  get count() { return this.kits.length; }
}
