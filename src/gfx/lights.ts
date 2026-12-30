import { buffer, BU, device } from './gpu';

/** Local lights. color = luminous intensity in candela (rgb). Lamps that belong to a room carry its box so light never leaks through walls. */
export interface RoomBox { center: number[]; half: number[]; yaw: number }
export interface LightDef {
  pos: ArrayLike<number>; color: ArrayLike<number>; range?: number; spot?: boolean; dir?: ArrayLike<number>; inner?: number; outer?: number; radius?: number; box?: RoomBox; night?: boolean; flicker?: boolean; seed?: number;
  /** higher wins when the budget is full */ importance?: number; on?: boolean;
  /** false: this light never gets a shadow map (fill lights, sparks) */ shadow?: boolean;
  /** beam of a street luminaire: even light on the road from lamp to lamp, cut off near the horizon. Default: wide spots that look down */ road?: boolean;
  /** dipped beam of a vehicle: sharp edge just below the horizon that rises towards the kerb (right). dir = where the lamp points, inner/outer are only used for culling */ beam?: boolean;
  /** half angle (rad) of the shadow map when it shall be narrower than the cone */ shadowHalf?: number;
}
export class LightHandle {
  on = true; pos: Float64Array; color: Float32Array; range: number; spot: boolean; dir: Float32Array; cosO: number; cosI: number; radius: number; box?: RoomBox; night: boolean; flicker: boolean; seed: number; importance: number; shadow: boolean; road: boolean; beam: boolean; shadowHalf: number; dynamic = false;
  cell = -1; score = 0; /** shadow map slot + 1, 0 = none */ slot = 0; /** distance to the camera in the last update */ camDist = 0;
  constructor(d: LightDef) {
    this.pos = Float64Array.from(d.pos as any); this.color = Float32Array.from(d.color as any);
    const I = Math.max(...this.color);
    this.range = d.range ?? Math.min(60, Math.sqrt(I / .35)); this.spot = !!d.spot;
    this.dir = Float32Array.from((d.dir ?? [0, -1, 0]) as any);
    const l = Math.hypot(...this.dir) || 1;
    this.dir.forEach((v, i) => this.dir[i] = v / l);
    this.cosI = Math.cos(d.inner ?? .5); this.cosO = Math.cos(d.outer ?? .9); this.radius = d.radius ?? .06; this.box = d.box; this.night = !!d.night; this.flicker = !!d.flicker; this.seed = d.seed ?? Math.random(); this.importance = d.importance ?? 1; this.shadow = d.shadow ?? true; this.on = d.on ?? true;
    this.beam = this.spot && !!d.beam; this.shadowHalf = d.shadowHalf ?? 0;
    this.road = this.spot && !this.beam && (d.road ?? ((d.outer ?? 0) > 1.2 && this.dir[1] < -.9));
  }
}
const CELL = 64;
export class LightList {
  buf!: GPUBuffer; f!: Float32Array; u!: Uint32Array; count = 0; total = 0;
  /** lights chosen for the current frame, index k lives in record k + 1 */ picked: LightHandle[] = [];
  /** changes whenever a fixed light is added or removed */ version = 0;
  private cells = new Map<number, Set<LightHandle>>(); dyn = new Set<LightHandle>();
  constructor(public max: number) { this.setMax(max); }
  setMax(max: number) { const o = this.buf; this.max = max; const n = max * 2 + 8; this.f = new Float32Array(n * 16); this.u = new Uint32Array(this.f.buffer); this.buf = buffer(n * 64, BU.S, 'lights'); if (o) setTimeout(() => o.destroy(), 400); }
  private key(x: number, z: number) { return (Math.floor(x / CELL) + 2048) * 4096 + Math.floor(z / CELL) + 2048; }
  add(d: LightDef, dynamic = false): LightHandle {
    const h = new LightHandle(d);
    this.total++; h.dynamic = dynamic;
    if (dynamic) { this.dyn.add(h); return h; }
    h.cell = this.key(h.pos[0], h.pos[2]);
    let s = this.cells.get(h.cell);
    if (!s) this.cells.set(h.cell, s = new Set());
    s.add(h); this.version++;
    return h;
  }
  remove(h: LightHandle) {
    this.total--; h.on = false;
    if (h.cell < 0) { this.dyn.delete(h); return; }
    const s = this.cells.get(h.cell);
    s?.delete(h); this.version++;
    if (s && !s.size) this.cells.delete(h.cell);
  }
  /** calls f for every fixed light whose cell is within dist of p */
  near(p: ArrayLike<number>, dist: number, f: (h: LightHandle) => void) {
    const R = Math.ceil(dist / CELL), cx = Math.floor(p[0] / CELL) + 2048, cz = Math.floor(p[2] / CELL) + 2048;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const s = this.cells.get((cx + i) * 4096 + cz + j); if (s) for (const h of s) f(h); }
  }
  /** choose the most important lights around the camera (call before shadow slots are assigned) */
  pick(cam: ArrayLike<number>, fwd: ArrayLike<number>, lamps: number, dist: number): LightHandle[] {
    const pick = this.picked;
    pick.length = 0;
    const consider = (h: LightHandle) => {
      if (!h.on || (h.night && lamps <= .001)) return;
      const dx = h.pos[0] - cam[0], dy = h.pos[1] - cam[1], dz = h.pos[2] - cam[2], d = Math.hypot(dx, dy, dz);
      if (d > dist + h.range || dx * fwd[0] + dy * fwd[1] + dz * fwd[2] < -h.range) return;
      const I = Math.max(h.color[0], h.color[1], h.color[2]);
      if (I <= 0) return;
      h.camDist = d; h.score = h.importance * Math.sqrt(I) * h.range / (4 + Math.max(0, d - h.range * .7));
      pick.push(h);
    };
    this.near(cam, dist, consider);
    for (const h of this.dyn) consider(h);
    if (pick.length > this.max) { pick.sort((a, b) => b.score - a.score); pick.length = this.max; }
    return pick;
  }
  /** write the chosen lights to the GPU */
  upload(): number {
    const f = this.f, u = this.u, n = this.picked.length, boxes = new Map<RoomBox, number>();
    let bi = n + 1;
    f.fill(0, 0, 16);
    this.picked.forEach((h, k) => {
      const o = (k + 1) * 16;
      f[o] = h.pos[0]; f[o + 1] = h.pos[1]; f[o + 2] = h.pos[2]; f[o + 3] = h.range;
      f[o + 4] = h.color[0]; f[o + 5] = h.color[1]; f[o + 6] = h.color[2]; u[o + 7] = (h.spot ? 1 : 0) | (h.night ? 16 : 0) | (h.flicker ? 32 : 0) | (h.road ? 64 : 0) | (h.beam ? 128 : 0) | (h.slot << 8);
      f[o + 8] = h.dir[0]; f[o + 9] = h.dir[1]; f[o + 10] = h.dir[2]; f[o + 11] = h.cosO; f[o + 12] = h.cosI; f[o + 13] = h.radius;
      let b = 0;
      if (h.box) {
        b = boxes.get(h.box) ?? 0;
        if (!b && bi < this.max * 2 + 7) {
          b = bi++; boxes.set(h.box, b);
          const q = b * 16;
          f.set(h.box.center, q); f[q + 3] = 0; f.set(h.box.half, q + 4); u[q + 7] = 0; f[q + 8] = Math.cos(h.box.yaw); f[q + 9] = 0; f[q + 10] = Math.sin(h.box.yaw); f[q + 11] = 0;
        }
      }
      u[o + 14] = b; f[o + 15] = h.seed;
    });
    this.count = n + 1;
    device.queue.writeBuffer(this.buf, 0, f.buffer as ArrayBuffer, 0, bi * 64);
    return n;
  }
}
