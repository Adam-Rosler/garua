// The night view: from the malecón the Costa Verde and the expressway are two streams of light, white towards you, red away from you, four kilometres long. Beyond FROM a vehicle is not much more
// than its lamps, so they are drawn here, for every simulated vehicle in sight, at the place where it really drives: brake lights run back through a queue, indicators blink, sirens flash.
import { Mode, type Agent } from './agent'; import type { Traffic } from './index';
const MAX = 6144, RED = [1, .035, .016], AMBER = [1, .36, .02], BLUE = [.033, .09, 1], WARM = [1, .9, .74];
/** lamp of a model: kind 0 head, 1 tail, 2 brake, 3 indicator left, 4 right, 5 blue left, 6 blue right; place in the frame of the vehicle, colour, radius */
interface Lamp { k: number; x: number; y: number; z: number; c: number[]; r: number }
/** strobe pattern: double flash on one side, then on the other */
const strobe = (t: number, right: boolean) => { const p = (t * 1.55 + (right ? .5 : 0)) % 1; return p < .07 || p > .13 && p < .20 || p > .26 && p < .33; };
export class Streams {
  /** metres from the eye where the lamps of light instances are handed over to me (buses, whose cabins shine, later) */ static readonly FROM = 430; static readonly BUS = 990;
  /** x y z radius · r g b (nits) pixels */ readonly D = new Float32Array(8 * MAX); /** sprites and vehicles of this frame */ n = 0; cars = 0; /** whoever shows a lamp in the distance; looked for in an eighth of all vehicles per frame */ private cand: Agent[] = []; private ph = 0; private sets = new Map<string, Lamp[]>(); on = true;
  constructor(private T: Traffic) { }
  async attach() { const g = this.T.ctx.gfx as any; if (!g?.addFeature || !g.frameLayout) { this.on = false; return; } try { g.addFeature(new (await import('./streams.gpu')).StreamPass(this)); } catch (e) { this.on = false; console.error('[traffic] light streams', e); } }
  /** true when the lamps of an agent at this distance (m from the eye) are mine */
  mine(a: Agent, d: number) { const r = a.kind.role; return this.on && d > (r === 'bus' || r === 'brt' || r === 'combi' ? Streams.BUS : Streams.FROM); }
  private set(a: Agent): Lamp[] {
    const id = a.kind.id; let s = this.sets.get(id); if (s) return s; s = []; const sp: any = (this.T.ctx.vehicles as any)?.specs?.get?.(id), L: any[] = sp?.lights ?? []; for (const q of L) { const left = q.side >= 0, k = q.type === 'head' ? 0 : q.type === 'tail' ? 1 : q.type === 'brake' ? 2 : q.type === 'ind' ? left ? 3 : 4 : q.type === 'blue' || q.type === 'lightbar' ? left ? 5 : 6 : -1; if (k < 0) continue; s.push({ k, x: q.pos[0], y: q.pos[1], z: q.pos[2], c: k === 0 ? q.color ?? WARM : k <= 2 ? RED : k <= 4 ? AMBER : q.color?.[0] > .9 && q.color[1] > .2 && q.color[2] < .1 ? AMBER : BLUE, r: k === 1 || k === 3 || k === 4 ? .07 : k > 4 ? .16 : .08 }); }
    // without a data sheet: two lamps in front, two behind, one of each for two-wheelers
    if (!s.some(q => q.k === 0)) for (const x of a.kind.two ? [0] : [a.hw * .72, -a.hw * .72]) s.push({ k: 0, x, y: .68, z: a.hl * .92, c: WARM, r: .08 }); if (!s.some(q => q.k === 1)) for (const x of a.kind.two ? [0] : [a.hw * .76, -a.hw * .76]) s.push({ k: 1, x, y: .8, z: -a.hl * .94, c: RED, r: .07 }); if (!s.some(q => q.k === 2)) for (const q of s.filter(q => q.k === 1)) s.push({ ...q, k: 2, r: .08 });
    if (L.length || !this.T.ctx.vehicles) this.sets.set(id, s); return s; }
  /** once per picture, after the light instances have been placed */
  frame() {
    this.n = this.cars = 0; if (!this.on) return; const T = this.T, S = T.sim, c = T.ctx, e = T.bridge.eye, D = this.D, now = S.time, al = (1 - (c.time.alpha || 0)) / 60, far = 4300; let o = 0;
    const A = S.agents, C = this.cand, all = T.bridge.busy || T.bridge.swings, st = all ? 1 : 8, ok = (a: Agent) => !a.veh && a.inView && a.dist > Streams.FROM - 60 && a.dist < far && (a.lights !== 0 || a.braking || a.ind !== 0 || a.siren) && a.mode !== Mode.dead; for (let i = all ? 0 : this.ph = (this.ph + 1) & 7; i < A.length; i += st) { const a = A[i]; if (!a.beam && ok(a)) { a.beam = true; C.push(a); } }
    for (let j = C.length - 1; j >= 0; j--) {
      const a = C[j]; if (!ok(a)) { a.beam = false; C[j] = C[C.length - 1]; C.pop(); continue; } const u = a.v * (a.lod ? now - a.moved - al : -al), x = a.x + a.tx * u, y = a.y + a.g * u + a.hy, z = a.z + a.tz * u;
      const rx = e.x - x, ry = e.y - y, rz = e.z - z, h = Math.sqrt(rx * rx + rz * rz) || 1, d = Math.sqrt(h * h + ry * ry); if (!this.mine(a, d) && !(a.far < 0 || a.hidden)) continue; const f = (a.tx * rx + a.tz * rz) / h, front = f > 0 ? f : 0, back = f < 0 ? -f : 0, one = d > 1500; if (!a.lights && d > 900) continue; const L = this.sets.get(a.kind.id) ?? this.set(a), blink = a.ind !== 0 && (now * 1.48 + a.vseed * 1e-9) % 1 < .52, up = d > 900 ? Math.min(2.5, (d - 900) * .0012) : 0; if (o + 8 * 12 > D.length) break; this.cars++;
      for (const q of L) {
        let k = 0; switch (q.k) { case 0: if (a.lights && front > 0) { const f2 = front * front, f4 = f2 * f2, f8 = f4 * f4; k = (150 + 750 * f8 * f4 * f2) * Math.min(1, front * 1.6); } break; case 1: k = a.lights ? 34 * back : 0; break; case 2: k = a.braking ? 380 * back : 0; break; case 3: case 4: if (blink && (a.ind === 2 || a.ind === (q.k === 3 ? -1 : 1))) k = (q.z > .5 ? f < -.2 : f > .2) ? 78 : 520; break; default: k = a.siren && strobe(now + (a.vseed & 255) / 255, q.k === 6) ? 3600 : 0; }
        if (k < .5) continue; let qx = q.x; if (one && q.k < 3) { if (q.x < -.05) continue; if (q.x > .05) { qx = 0; k *= 2; } } // two lamps in one pixel
        const w = k / (Math.PI * q.r * q.r * .1734); D[o] = x + a.tz * qx + a.tx * q.z; D[o + 1] = y + q.y + up; D[o + 2] = z - a.tx * qx + a.tz * q.z; D[o + 3] = q.r; D[o + 4] = q.c[0] * w; D[o + 5] = q.c[1] * w; D[o + 6] = q.c[2] * w; D[o + 7] = 1.5; o += 8; } }
    this.n = o >> 3; }
  stats() { return { lamps: this.n, cars: this.cars }; }
}
