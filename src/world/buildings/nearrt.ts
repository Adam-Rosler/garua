// One near façade on the main thread: chunks, props, signs, lamps and collision of a building, mounted in small steps.
import { addressLayer } from '../../core/addressLayer';
import type { Ctx } from '../../core/types'; import { LAYER, PS } from '../../core/types';
import type { Chunk } from '../../gfx/scene'; import type { GeoRange } from '../../gfx/pools'; import type { LightHandle } from '../../gfx/lights'; import type { Sign } from '../../gfx/signs';
import type { CityPass } from './citypass'; import type { Models } from './models'; import type { NearMsg } from './bld.jobs'; import type { NearPart, NLight, NProp, NSign } from './near'; import { signDef } from './signs';
export const yawQ = (y: number): [number, number, number, number] => [0, Math.sin(y / 2), 0, Math.cos(y / 2)];
/** what a building looks like right now; written by the manager, read when ranges are rebuilt */
export interface BState { /** storeys whose real rooms exist, per part id */ rooms: Map<string, Set<number>>; open: (shop: number) => boolean; night: () => boolean; /** gates standing open: group keys */ gates: Set<string>; /** false during a power cut */ power: () => boolean }
/** one part = one own chunk + index ranges */
export class PartRT {
  held?: Set<number>;
  checkExit?: () => void;
  chunk: Chunk; rest: GeoRange | null = null; gl: Chunk | null = null; panes: Chunk | null = null; ci: number; /** [first, count, from rest (1) or main (0)] merged */ draw = new Int32Array(48); nd = 0; near = -1; private full = 0; private base = 0; origin: number[]; topQ: number; h0: number; hq: number;
  constructor(private ctx: Ctx, city: CityPass, public p: NearPart, fade: boolean, tag: any) { const S = ctx.gfx.scene, A = p.mesh.parts.find(q => q.cls === 'opaque')!, G = p.mesh.parts.find(q => q.cls === 'glass'); this.ci = city.index.get(p.id) ?? 0; this.origin = p.origin; const all = A.idx, cast = p.cast; this.chunk = S.addChunk({ ...p.mesh, parts: [{ cls: 'opaque', verts: A.verts, idx: all.subarray(0, cast) }] }, p.origin, { own: true, fadeIn: fade, shadow: true, tag }); S.setBones(this.chunk.slot, this.ci, 0); if (all.length > cast) this.rest = S.geo.upload(new Uint8Array(28), all.subarray(cast)); this.full = cast; this.base = p.op.find(g => g[0] === 'b')?.[2] ?? cast; const f = city.f32, o = this.ci * 16; this.h0 = f[o + 3]; this.hq = f[o + 4] * 4; this.topQ = 0;
    if (G) { const g = p.gl.find(q => q[0] === 'g'); if (g) this.gl = S.addChunk({ ...p.mesh, parts: [{ cls: 'glass', verts: G.verts, idx: G.idx.subarray(g[1], g[1] + g[2]) }] }, p.origin, { fadeIn: fade, shadow: false, tag }); } }
  /** real glass of the storeys whose rooms are resident */
  setPanes(levels: Set<number>) { const S = this.ctx.gfx.scene, G = this.p.mesh.parts.find(q => q.cls === 'glass'); if (this.panes) { S.removeChunk(this.panes); this.panes = null; } if (!G || !levels.size) return; const L = this.p.gl.filter(q => q[0] !== 'g' && levels.has(+q[0].slice(1))); if (!L.length) return; const n = L.reduce((a, q) => a + q[2], 0), idx = new Uint32Array(n); let o = 0; for (const q of L) { idx.set(G.idx.subarray(q[1], q[1] + q[2]), o); o += q[2]; } this.panes = S.addChunk({ ...this.p.mesh, parts: [{ cls: 'glass', verts: G.verts, idx }] }, this.origin, { shadow: false }); }
  /** choose index ranges for the distance to the camera. near = farthest storey block with close-up detail */
  ranges(st: BState, cam: ArrayLike<number>, dist: number) { this.checkExit?.(); const C = this.chunk, dx = Math.max(C.min[0] - cam[0], 0, cam[0] - C.max[0]), dz = Math.max(C.min[2] - cam[2], 0, cam[2] - C.max[2]), dh = dx * dx + dz * dz; const y0 = this.origin[1]; const close = (q: number) => { const a = y0 + (q ? this.h0 + (q * 4 - 1) * this.hq / 4 : -3), b = y0 + this.h0 + (q * 4 + 3) * this.hq / 4; const dy = Math.max(a - cam[1], 0, cam[1] - b); return dh + dy * dy < dist * dist; };
    let key = 0; for (const g of this.p.op) if (g[0][0] === 'x' && close(+g[0].slice(1))) key |= 1 << Math.min(30, +g[0].slice(1)); if (key === this.near) return; this.near = key; this.rebuild(st); }
  rebuild(st: BState) { let D = this.draw; const cast = this.full, inn = st.rooms.get(this.p.id) ?? NONE; let n = 0; const add = (a: number, c: number) => { const r = a >= cast ? 1 : 0; const f = r ? a - cast : a; if (n && D[n * 3 - 1] === r && D[n * 3 - 3] + D[n * 3 - 2] === f) { D[n * 3 - 2] += c; return; } if (n * 3 >= D.length) { const E = new Int32Array(D.length * 2); E.set(D); this.draw = D = E; } D[n * 3] = f; D[n * 3 + 1] = c; D[n * 3 + 2] = r; n++; }; const on = (k: string) => { const v = +k.slice(1), near = (q: number) => (this.near >> Math.min(30, q) & 1) === 1; switch (k[0]) { case 'b': return true; case 'x': return near(v); case 'q': return !st.gates.has(k); case 's': return !st.open(+k.slice(2)) && !this.held?.has(+k.slice(2)); case 'f': return !inn.has(v); case 'l': return !near(v); case 'i': return inn.has(v); } return true; }; for (const g of this.p.op) if (on(g[0])) add(g[1], g[2]); this.nd = n; /* bars and small mouldings throw a shadow only close up */ const geo = C0(this.chunk); if (geo) geo.icount = this.near ? this.full : this.base; }
  /** the allocator needs the full size back */ private restore() { const g = C0(this.chunk); if (g) g.icount = this.full; }
  remove(fade: boolean) { const S = this.ctx.gfx.scene; this.restore(); this.near = -2; S.removeChunk(this.chunk, fade); if (this.gl) S.removeChunk(this.gl, fade); if (this.panes) S.removeChunk(this.panes, fade); }
  /** true when the chunk is gone and the second index range was released */
  gone(): boolean { const S = this.ctx.gfx.scene; if (S.chunks.has(this.chunk)) return false; if (this.rest) { S.geo.free(this.rest); this.rest = null; } return true; } }
const NONE = new Set<number>(); const C0 = (c: Chunk) => c.parts[0]?.geo as GeoRange | undefined;
interface LightRT { h: LightHandle; l: NLight }
export class NearRT { parts: PartRT[]; inst: number[] = []; signs: Sign[][] = []; private sk: number[] = []; lights: LightRT[] = []; bodies: number[] = []; /** boxes of leaves: index in msg.leaves → body */ leaf: number[] = []; solid = 0; glass = 0; private ip = 0; private is = 0; private il = 0; private ready = false; done = false; dying = false;
  constructor(public ctx: Ctx, public city: CityPass, private M: Models, /** true when somebody else draws the big plants */ private trees: () => boolean, public m: NearMsg, public st: BState, public rec: any, fade: boolean) { const tag = { bldg: m.id, near: this }; this.parts = m.parts.filter(p => p.mesh.parts.some(q => q.cls === 'opaque')).map(p => new PartRT(ctx, city, p, fade, tag)); for (const p of this.parts) { (p.chunk as any).bpart = p; p.near = -1; } if (st.rooms.size) for (const p of this.parts) p.setPanes(st.rooms.get(p.p.id) ?? NONE); this.protectExit(); this.collide(); void this.M.need(new Set(m.props.map(p => p.id))).then(() => { this.ready = true; }); }
  // ---- collision
  private collide() { const P: any = this.ctx.physics; if (!P?.addCooked) return; const m = this.m, o = this.m.parts[0]?.origin ?? [0, 0, 0], user = { bldg: m.id, near: this }; if (m.solid) this.solid = P.addCooked(m.solid, { origin: o, user, layer: LAYER.world }); if (m.glass) this.glass = P.addCooked(m.glass, { origin: o, user: { ...user, glass: true }, layer: LAYER.glass }); m.trunks.forEach(t => this.bodies.push(P.add({ motion: 'static', shape: { type: 'cylinder', r: t.r, h: t.h }, pos: [o[0] + t.c[0], o[1] + t.c[1], o[2] + t.c[2]], layer: LAYER.world, surface: PS.wood }))); this.leaves(); }
  /** Timed shutters have both a draw range and a static body. Leave the occupant
   * a way out, including the last step across the threshold. Hours, signage and
   * the shop service itself still follow the normal schedule. */
  private held?: Set<number>;
  private nextExitCheck = 0;
  private protectExit() {
    const { ctx, m, st } = this, p = ctx.player?.pos, prior = this.held;
    let held: Set<number> | undefined;
    if (p && m.leaves.some(l => l.shut && !st.open(l.shop))) {
      const I: any = ctx.interiors, at = I?.at?.([p[0], p[1] + .7, p[2]]);
      const inside = at?.bldg?.split('~')[0] === m.id;
      const floor = inside ? I.levels?.get(at.bldg + '/' + at.level)?.o : undefined;
      const unit = floor?.units[at.unit];
      const o = m.parts[0]?.origin ?? [0, 0, 0];
      for (const l of m.leaves) {
        if (!l.shut || st.open(l.shop)) continue;
        const dx = p[0] - o[0] - l.c[0], dz = p[2] - o[2] - l.c[2];
        const c = Math.cos(l.yaw), s = Math.sin(l.yaw);
        // Positive normal points out onto the street. A passer-by pressed
        // against an already closed shutter must not cause it to open.
        const normal = dx * s + dz * c;
        const crossing = (normal <= .04 || prior?.has(l.shop)) && Math.abs(p[1] + .8 - o[1] - l.c[1]) < l.half[1] + .5 &&
          Math.abs(dx * c - dz * s) < l.half[0] + .45 &&
          Math.abs(normal) < l.half[2] + (prior?.has(l.shop) ? .8 : .32);
        const atExit = inside && at.bldg === m.parts[l.part]?.id && at.level === l.level &&
          (unit?.shop === l.shop || floor?.doors.some((d: { oid: number; a: number; b: number }) =>
            d.oid === l.id && (d.a === at.room || d.b === at.room)));
        if (crossing || atExit)
          (held ??= new Set()).add(l.shop);
      }
    }
    if (!held && !prior) return false;
    if (held && prior && held.size === prior.size && [...held].every(i => prior.has(i))) return false;
    this.held = held;
    for (const part of this.parts) part.held = held;
    // A held shutter needs another check even when no calendar tick is due.
    if (this.parts.length) this.parts[0].checkExit = held ? () => {
      if (this.ctx.time.now < this.nextExitCheck) return;
      this.nextExitCheck = this.ctx.time.now + .2;
      if (this.protectExit()) {
        for (const part of this.parts) if (part.near !== -1) part.rebuild(this.st);
        this.leaves();
      }
    } : undefined;
    return true;
  }
  /** doors, shutters and gates that nobody moves are plain boxes */
  leaves() { const P: any = this.ctx.physics; if (!P?.add) return; const o = this.m.parts[0]?.origin ?? [0, 0, 0], st = this.st; this.m.leaves.forEach((l, i) => { const want = l.shut ? !st.open(l.shop) && !this.held?.has(l.shop) : l.level === -1 ? !st.gates.has('q' + (-100 - l.id)) : !(st.rooms.get(this.m.parts[l.part]?.id ?? '')?.has(l.level)); const has = this.leaf[i] ?? 0; if (want && !has) this.leaf[i] = P.add({ motion: 'static', shape: { type: 'box', half: l.half }, pos: [o[0] + l.c[0], o[1] + l.c[1], o[2] + l.c[2]], quat: yawQ(l.yaw), layer: l.sf === PS.glass ? LAYER.glass : LAYER.world, surface: l.sf, user: { bldg: this.m.id, near: this, leaf: l } }); else if (!want && has) { P.remove(has); this.leaf[i] = 0; } }); }
  // ---- the rest, step by step. Returns true while there is more to do
  step(): boolean { if (this.done || this.dying) return false; const S = this.ctx.gfx.scene, m = this.m; if (!this.ready) return true; let n = 0; const T: any = (this.ctx.world as any)?.props, tc = [1, 1, 1];
    while (this.ip < m.props.length) { const p: NProp = m.props[this.ip++]; if (p.lod === 2 && this.trees() && this.M.isVeg(p.id)) continue; const h = this.M.handle(p.id, p.v ?? 0); if (!h) { this.inst.push(-1); continue; } let tint: number[] | undefined = p.tint; if (this.M.isVeg(p.id)) { const q = T?.treeTint?.(p.id.slice(4), (this.ip * 7919 + (this.rec.seed ?? 0)) & 0xffffff, tc) as number[] | undefined; if (q) tint = tint ? [q[0] * tint[0], q[1] * tint[1], q[2] * tint[2]] : [q[0], q[1], q[2]]; } this.inst.push(S.addInstance(h, { pos: p.p, quat: yawQ(p.yaw), scale: p.s, tint })); if (++n > 40) return true; }
    while (this.is < m.signs.length) { this.sign(this.is++); if (++n > 40) return true; }
    while (this.il < m.lights.length) { const l = m.lights[this.il++]; const d = l.kind === 'roof' ? [0, -1, 0] : [l.n[0] * .45, -1, l.n[2] * .45]; const I = l.lm / (l.kind === 'shop' ? 5.5 : 9); const h = this.ctx.gfx.lights.add({ pos: l.p, color: [l.c[0] * I, l.c[1] * I, l.c[2] * I], range: l.r * 1.25, spot: true, dir: d, inner: l.kind === 'shop' ? .75 : .6, outer: 1.45, radius: l.kind === 'shop' ? .25 : .07, night: true, importance: l.kind === 'shop' ? .75 : .55, shadow: false, on: (l.shop < 0 || this.st.open(l.shop)) && this.st.power() }); this.lights.push({ h, l }); }
    this.done = true; return false; }
  private addressVersion = addressLayer.revision;
  /** Replace only number plates. Geometry, collision, power, doors and shop signs stay intact. */
  refreshNumbers() {
    if (this.dying || this.addressVersion === addressLayer.revision) return;
    this.addressVersion = addressLayer.revision;
    for (let i = 0; i < this.is; i++) {
      if (this.m.signs[i].r.kind !== 'number') continue;
      for (const id of this.signs[i] ?? []) this.ctx.signs.remove(id);
      delete this.signs[i];
      delete this.sk[i];
      this.sign(i);
    }
  }
  private plate(s: NSign) {
    const overlay = addressLayer.active;
    if (!overlay?.coversRecord(this.rec)) return s.r.text ? s : undefined;
    // More than one candidate position is ambiguous. Never distribute a number to all the gates.
    if (!s.r.addressSlot || this.m.signs.some(q => q !== s && q.r.addressSlot)) return;
    const text = overlay.numberFor(this.rec);
    if (text) return { ...s, r: { ...s.r, text } };
  }
  /** neon goes out and lamps in small fascias are switched off when a shop closes */
  private sign(i: number) {
    const source = this.m.signs[i];
    const s = source.r.kind === 'number' ? this.plate(source) : source;
    if (!s) return;
    const pw = this.st.power(), open = pw && (s.r.shop < 0 || this.st.open(s.r.shop)), night = pw && this.st.night(), k = (open ? 1 : 0) | (night ? 2 : 0) | (pw ? 0 : 4); if (this.sk[i] === k) return; const plain = !s.r.lit && s.r.cat !== 'bar' && s.r.cat !== 'club' && s.r.cat !== 'casino'; if (this.signs[i] && plain) { this.sk[i] = k; return; } for (const q of this.signs[i] ?? []) this.ctx.signs.remove(q); this.signs[i] = signDef(s, open, night).map(d => this.ctx.signs.add(pw || d.kind !== 'lit' && d.kind !== 'neon' ? d : { ...d, kind: 'gloss' })); this.sk[i] = k; }
  /** shops opened or closed, gates moved, rooms appeared */
  changed(panes = false) { this.protectExit(); for (const p of this.parts) { if (panes) p.setPanes(this.st.rooms.get(p.p.id) ?? NONE); if (p.near !== -1) p.rebuild(this.st); } this.leaves(); for (let i = 0; i < this.is; i++) this.sign(i); const pw = this.st.power(); for (const l of this.lights) l.h.on = pw && (l.l.shop < 0 || this.st.open(l.l.shop)); }
  /** takes everything away except chunks that still fade out */
  remove(fade: boolean) { this.dying = true; const S = this.ctx.gfx.scene, P: any = this.ctx.physics; for (const p of this.parts) p.remove(fade); for (const i of this.inst) if (i >= 0) S.removeInstance(i); this.inst.length = 0; for (const L of this.signs) for (const s of L ?? []) this.ctx.signs.remove(s); this.signs.length = this.sk.length = 0; for (const l of this.lights) this.ctx.gfx.lights.remove(l.h); this.lights.length = 0; if (P) { for (const b of [this.solid, this.glass, ...this.bodies, ...this.leaf]) if (b) P.remove(b); } this.solid = this.glass = 0; this.bodies.length = this.leaf.length = 0; }
  gone() { let k = true; for (const p of this.parts) if (!p.gone()) k = false; return k; }
  /** share of the picture the near façade has taken over, 0 … 1 */ get fade() { const c = this.parts[0]?.chunk; return !c ? 1 : this.ctx.gfx.scene.chunks.has(c) ? c.fade : 0; }
}
