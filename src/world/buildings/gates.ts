// Gates of front gardens and driveways: the leaves are cut out of the near façade when they start to move and become own chunks with a kinematic body.
import type { Ctx, Entity, Interaction, V3Like } from '../../core/types'; import { LAYER, PS } from '../../core/types';
import type { Chunk } from '../../gfx/scene'; import type { CityPass } from './citypass'; import type { Bld, Stream } from './stream'; import type { NGate } from './near';
export interface GateRef { bldg: string; id: number; kind: 'ped' | 'garage'; pos: number[]; yaw: number; w: number; h: number; open: boolean }
const ST = 28, ease = (t: number) => t * t * (3 - 2 * t); type Q = [number, number, number, number]; const mulQ = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; const rot = (q: Q, v: number[]): number[] => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
interface Leaf { chunk: Chunk; /** hinge and centre in the frame of the gate: s along, y above its lower edge, d outwards */ hs: number; cs: number; w: number; side: number; body: number }
/** one open or moving gate */
class GateRT { t = 0; want = 0; swing = 1; private still = true; leaves: Leaf[] = []; private yaw: Q; private O: number[];
  constructor(private ctx: Ctx, public b: Bld, public g: NGate, city: CityPass, ci: number) { const n = b.near!, part = n.m.parts[0], P = part.mesh, A = P.parts.find(p => p.cls === 'opaque')!, rg = part.op.find(q => q[0] === g.key); this.yaw = [0, Math.sin(g.yaw / 2), 0, Math.cos(g.yaw / 2)]; this.O = part.origin; if (!rg || !A) return; void city;
    // local axes of the gate: s = to the right seen from outside, matches the wall frame of the generator
    const ux = Math.cos(g.yaw), uz = -Math.sin(g.yaw), c = [g.p[0] - this.O[0], g.p[1] - this.O[1], g.p[2] - this.O[2]]; const u16 = new Uint16Array(A.verts.buffer, A.verts.byteOffset, A.verts.byteLength >> 1), X = (v: number) => { const o = v * (ST >> 1); return [P.min[0] + u16[o] / 65535 * P.ext[0], P.min[1] + u16[o + 1] / 65535 * P.ext[1], P.min[2] + u16[o + 2] / 65535 * P.ext[2]]; }; const sOf = (v: number) => { const q = X(v); return (q[0] - c[0]) * ux + (q[2] - c[2]) * uz; };
    const two = g.leafs === 2, L: number[][] = [[], []]; for (let i = rg[1]; i < rg[1] + rg[2]; i += 3) { const a = A.idx[i], e = A.idx[i + 1], f = A.idx[i + 2]; L[two && sOf(a) + sOf(e) + sOf(f) > 0 ? 1 : 0].push(a, e, f); }
    const S = ctx.gfx.scene; L.forEach((I, k) => { if (!I.length) return; const map = new Map<number, number>(), idx = new Uint32Array(I.length); I.forEach((v, i) => { let m = map.get(v); if (m === undefined) map.set(v, m = map.size); idx[i] = m; }); const verts = new Uint8Array(map.size * ST); for (const [v, m] of map) verts.set(A.verts.subarray(v * ST, v * ST + ST), m * ST);
      const w = two ? g.w / 2 : g.w, chunk = S.addChunk({ min: P.min, ext: P.ext, mats: P.mats, cells: [], parts: [{ cls: 'opaque', verts, idx }] }, this.O, { own: true, shadow: true, tag: { bldg: b.id } }); S.setBones(chunk.slot, ci, 0); const r = g.w + .4; chunk.min = [g.p[0] - r, g.p[1] - .5, g.p[2] - r]; chunk.max = [g.p[0] + r, g.p[1] + g.h + r, g.p[2] + r]; (chunk as any).bpart = { nd: 1, draw: new Int32Array([0, idx.length, 0]), rest: null }; const side = k ? 1 : -1; this.leaves.push({ chunk, hs: side * g.w / 2, cs: two ? side * g.w / 4 : 0, w, side, body: 0 }); });
    const Ph = ctx.physics; if (Ph) for (const l of this.leaves) { const p = this.pose(l); l.body = Ph.add({ shape: { type: 'box', half: [l.w / 2 - .015, g.h / 2 - .01, .03] }, pos: p.c, quat: p.q, motion: 'kinematic', layer: LAYER.world, surface: PS.metal, user: { bldg: b.id, near: n, leaf: { level: -1, id: g.id } } } as any); } }
  /** centre of the leaf, its rotation, and where the chunk origin goes */
  private pose(l: Leaf) { const k = ease(this.t), g = this.g; let q: Q, c: number[]; const W = (s: number, y: number, d: number) => { const v = rot(this.yaw, [s, y, d]); return [g.p[0] + v[0], g.p[1] + v[1], g.p[2] + v[2]]; };
    if (g.move === 'lift') { const a = k * 1.47; /* the lower edge swings out, the leaf ends up under the lintel */ q = mulQ(this.yaw, [Math.sin(-a / 2), 0, 0, Math.cos(-a / 2)]); c = W(l.cs, g.h / 2 + k * (g.h / 2 - .06), -k * g.h * .40); }
    else { const a = -l.side * this.swing * k * 1.62; q = mulQ(this.yaw, [0, Math.sin(a / 2), 0, Math.cos(a / 2)]); const m = l.cs - l.hs; c = W(l.hs + m * Math.cos(a), g.h / 2, -m * Math.sin(a)); }
    // the mesh was built standing in the closed gate: rotate about its closed centre
    const c0 = W(l.cs, g.h / 2, 0), rel: Q = mulQ(q, [-this.yaw[0], -this.yaw[1], -this.yaw[2], this.yaw[3]]), e = rot(rel, [this.O[0] - c0[0], this.O[1] - c0[1], this.O[2] - c0[2]]); return { c, q, at: [c[0] + e[0], c[1] + e[1], c[2] + e[2]], rel }; }
  /** the renderer keeps the last place of props by itself, not of chunks: without the cut a leaf would be blurred along its way for ever */
  place(dt: number) { const S = this.ctx.gfx.scene, P = this.ctx.physics; this.still = !(dt > 0); for (const l of this.leaves) { const p = this.pose(l); if (!this.still) S.cutTransform(l.chunk.slot); S.setTransform(l.chunk.slot, p.at, p.rel); if (this.still) S.cutTransform(l.chunk.slot); if (l.body && P) dt > 0 ? P.moveKinematic(l.body, p.c, p.q, dt) : P.setPose(l.body, p.c, p.q); } }
  rest() { if (this.still) return; this.still = true; for (const l of this.leaves) this.ctx.gfx.scene.cutTransform(l.chunk.slot); }
  remove() { const S = this.ctx.gfx.scene; for (const l of this.leaves) { S.removeChunk(l.chunk); if (l.body) this.ctx.physics?.remove(l.body); } this.leaves.length = 0; } }
export class Gates { private live = new Map<string, GateRT>(); private marks = new Map<string, Interaction>(); private n = 0;
  constructor(private ctx: Ctx, private city: CityPass, private stream: Stream) { }
  private key(b: Bld, g: NGate) { return b.id + '/' + g.id; }
  isOpen(b: Bld, g: NGate) { const r = this.live.get(this.key(b, g)); return r ? r.want > .5 : b.gates.has(g.key); }
  // A pedestrian leaf can swing either way. Pushing it into someone
  // leaving the yard would pin them between the hinge and its own wall.
  // Keep its side through level-of-detail changes until fully shut.
  private outward = new WeakMap<Bld, Set<string>>();
  set(b: Bld, id: number, open: boolean, who?: Entity | null): boolean {
    const g = b.near?.m.gates.find(q => q.id === id);
    if (!g || !b.near) return false;
    if (this.isOpen(b, g) === open) return true;
    const k = this.key(b, g);
    let r = this.live.get(k);
    if (!r) {
      if (!open) return true;
      r = this.make(b, g);
      if (!r.leaves.length) { r.remove(); return false; }
      const p = who?.pos;
      if (g.kind === 'ped' && p && (p[0] - g.p[0]) * Math.sin(g.yaw) + (p[2] - g.p[2]) * Math.cos(g.yaw) < 0) {
        r.swing = -1;
        let set = this.outward.get(b);
        if (!set) this.outward.set(b, set = new Set());
        set.add(g.key);
      }
      this.live.set(k, r);
      b.gates.add(g.key);
      b.near.changed();
    }
    r.want = open ? 1 : 0;
    this.ctx.events?.emit('door', { id: k, pos: g.p, open, kind: g.kind === 'garage' ? 'gate garage metal' : 'gate metal', who: who ?? null });
    return true;
  }
  private make(b: Bld, g: NGate) { return new GateRT(this.ctx, b, g, this.city, b.near!.parts[0]?.ci ?? 0); }
  /** Carry the hinge and the in-flight motion through a rebuilt façade. */
  mounted(b: Bld) {
    const previous = new Map<string, GateRT>();
    for (const [k, r] of this.live) if (r.b === b) {
      previous.set(k, r);
      r.remove();
      this.live.delete(k);
    }
    for (const g of b.near?.m.gates ?? []) if (b.gates.has(g.key)) {
      const k = this.key(b, g), old = previous.get(k);
      const r = this.make(b, g);
      r.swing = this.outward.get(b)?.has(g.key) ? -1 : 1;
      r.t = old?.t ?? 1;
      r.want = old?.want ?? 1;
      r.place(0);
      this.live.set(k, r);
    }
  }
  drop(b: Bld) {
    for (const [k, r] of this.live) if (r.b === b) {
      if (!r.want) {
        b.gates.delete(r.g.key);
        this.outward.get(b)?.delete(r.g.key);
      }
      r.remove();
      this.live.delete(k);
    }
    for (const [k, m] of this.marks) if (k.startsWith(b.id + '/')) {
      this.ctx.ents.removeInteraction(m);
      this.marks.delete(k);
    }
  }
  near(p: V3Like, r: number): GateRef[] { const out: GateRef[] = []; for (const b of this.stream.live) if (b.d < r + 40) for (const g of b.near?.m.gates ?? []) if (Math.hypot(g.p[0] - p[0], g.p[2] - p[2]) <= r) out.push({ bldg: b.id, id: g.id, kind: g.kind, pos: g.p, yaw: g.yaw, w: g.w, h: g.h, open: this.isOpen(b, g) }); return out; }
  fixed(dt: number) { for (const [k, r] of this.live) { if (r.t === r.want) { r.rest(); continue; } const v = dt / (r.g.kind === 'garage' ? 2.6 : 1.1); r.t = r.want > r.t ? Math.min(r.want, r.t + v) : Math.max(r.want, r.t - v); if (r.t === 0) { r.remove(); this.live.delete(k); r.b.gates.delete(r.g.key); this.outward.get(r.b)?.delete(r.g.key); r.b.near?.changed(); } else r.place(dt); } }
  /** 'press E' for the gates around the player */
  update() { if (this.n++ % 12) return; const E = this.ctx.ents, p = this.ctx.player?.pos; if (!E?.addInteraction) return; const seen = new Set<string>(); if (p) for (const b of this.stream.live) { if (b.x0 - 6 > p[0] || b.x1 + 6 < p[0] || b.z0 - 6 > p[2] || b.z1 + 6 < p[2]) continue; for (const g of b.near?.m.gates ?? []) { if (Math.hypot(g.p[0] - p[0], g.p[2] - p[2]) > 7 || Math.abs(g.p[1] - p[1]) > 3 || (this.ctx.destruct as any)?.state?.(b.id)?.doors?.[g.id]) continue; const k = this.key(b, g); seen.add(k); const open = this.isOpen(b, g), T = g.kind === 'garage' ? { es: open ? 'Cerrar el portón' : 'Abrir el portón', en: open ? 'Close the driveway gate' : 'Open the driveway gate' } : { es: open ? 'Cerrar la reja' : 'Abrir la reja', en: open ? 'Close the gate' : 'Open the gate' }; const m = this.marks.get(k); if (m) { m.label = T; continue; } this.marks.set(k, E.addInteraction({ pos: [g.p[0], g.p[1] + 1, g.p[2]], radius: 1.1 + g.w / 2, label: T, key: 'use',
        // Keep a wide driveway operable from the pavement when a passer-by
        // crosses the sightline. A scripted use or conversation still wins.
        priority: g.kind === 'garage' ? .25 : -1, action: () => { this.set(b, g.id, !this.isOpen(b, g), this.ctx.player?.ent ?? null); this.n = 0; } })); } } for (const [k, m] of this.marks) if (!seen.has(k)) { E.removeInteraction(m); this.marks.delete(k); } }
}
