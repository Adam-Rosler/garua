import { device, gone } from './gpu'; import { IF, INST, type Scene, type ModelHandle } from './scene'; import { MF, type Materials } from './materials';
/** Runtime-painted surfaces: shop signs, street plates, licence plates, posters, paintings, menus, TV screens.
 *  add() places a panel; the picture is painted with Canvas2D the first time the camera comes within `dist` and evicted (LRU) when space is needed. */
export type Painter = (g: OffscreenCanvasRenderingContext2D, w: number, h: number) => void;
export type SignKind = 'matte' | 'gloss' | 'lit' /* back-lit, bright at night */ | 'neon' /* only the drawn strokes glow */ | 'cut' /* cut-out by alpha */ | 'screen' /* emissive always */ | 'decal' /* blended on the wall behind */;
export interface SignDef { pos: ArrayLike<number>; quat: ArrayLike<number>; w: number; h: number; paint: Painter; kind?: SignKind; /** texels per metre (default 180) */ res?: number; dist?: number; dynamic?: boolean; light?: [number, number, number, number]; depth?: number }
export class Sign { inst = -1; rect: { x: number; y: number; w: number; h: number; l: number; shelf: Shelf } | null = null; last = 0; dirty = true; /** painted at half the size: too far away to tell, and the space was needed */ small = false; /** no room was found: do not ask again before this frame */ wait = 0; constructor(public d: SignDef) { } }
/** a strip of one layer. Empty strips (live = 0) join their empty neighbours, so that the space can take signs of any height again */
export interface Shelf { l: number; y: number; h: number; live: number; /** free stretches [from, to], left to right */ free: [number, number][] }
const S = 2048, MIPS = 4;
const half8 = (n: number) => Math.max(16, Math.round(n / 16) * 8);
export class Shelves {
  layers: Shelf[][];
  constructor(n: number) { this.layers = Array.from({ length: n }, (_, l) => [{ l, y: 0, h: S, live: 0, free: [[0, S]] }]); }
  /** loose: also in a strip that is much too high */ place(w: number, h: number, loose = false): { x: number; y: number; w: number; h: number; l: number; shelf: Shelf } | null {
    const W = Math.ceil(w / 16) * 16, H = Math.ceil(h / 16) * 16; let q: Shelf | null = null, blank: Shelf | null = null;
    for (const L of this.layers) for (const c of L) {
      if (!c.live) { if (c.h >= H && (!blank || c.h < blank.h)) blank = c; }
      else if (c.h >= H && (loose || c.h <= H * 1.5) && (!q || c.h < q.h) && c.free.some(f => f[1] - f[0] >= W)) q = c;
    }
    if (!q) {
      if (!blank) return null; q = blank;
      if (q.h > H) { const L = this.layers[q.l]; L.splice(L.indexOf(q) + 1, 0, { l: q.l, y: q.y + H, h: q.h - H, live: 0, free: [[0, S]] }); q.h = H; }
    }
    let i = -1; for (let k = 0; k < q.free.length; k++) { const n = q.free[k][1] - q.free[k][0]; if (n >= W && (i < 0 || n < q.free[i][1] - q.free[i][0])) i = k; }
    const x = q.free[i][0]; if ((q.free[i][0] += W) >= q.free[i][1]) q.free.splice(i, 1);
    q.live++; return { x, y: q.y, w, h, l: q.l, shelf: q };
  }
  release(r: { x: number; w: number; shelf: Shelf }) {
    const q = r.shelf, F = q.free, a = r.x, b = r.x + Math.ceil(r.w / 16) * 16; let i = 0; while (i < F.length && F[i][0] < a) i++;
    F.splice(i, 0, [a, b]); if (i + 1 < F.length && F[i + 1][0] === b) { F[i][1] = F[i + 1][1]; F.splice(i + 1, 1); } if (i && F[i - 1][1] === a) { F[i - 1][1] = F[i][1]; F.splice(i, 1); }
    if (--q.live) return; const L = this.layers[q.l], k = L.indexOf(q), next = L[k + 1], prev = L[k - 1];
    if (next && !next.live) { q.h += next.h; L.splice(k + 1, 1); } if (prev && !prev.live) { prev.h += q.h; L.splice(k, 1); }
  }
}
/** picture of half the size; colours count as much as they cover, so that the edges of cut-out letters stay clean */
function half(a: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const W = w >> 1, H = h >> 1, o = new Uint8ClampedArray(W * H * 4); let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0, i = y * 2 * w * 4; x < W; x++, i += 8, n += 4) {
    const j = i + 4, k = i + w * 4, l = k + 4, p = a[i + 3], q = a[j + 3], r = a[k + 3], s = a[l + 3], t = p + q + r + s;
    if (t === 1020 || !t) for (let c = 0; c < 3; c++) o[n + c] = (a[i + c] + a[j + c] + a[k + c] + a[l + c] + 2) >> 2; else for (let c = 0; c < 3; c++) o[n + c] = (a[i + c] * p + a[j + c] * q + a[k + c] * r + a[l + c] * s) / t;
    o[n + 3] = (t + 2) >> 2;
  }
  return o;
}
export class SignAtlas { all = new Set<Sign>(); private shelves: Shelves; private quad: Record<string, ModelHandle> = {}; private frame = 0; private it: Iterator<Sign> | null = null; private cv = new OffscreenCanvas(8, 8); painted = 0;
  constructor(private scene: Scene, mats: Materials) { this.shelves = new Shelves(scene.dyn2.depthOrArrayLayers); const mk = (name: string, d: any) => { const id = mats.define({ name: 'sign/' + name, roughness: .55, ...d, flags: MF.DYN | (d.flags ?? 0) }); const P = new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), N = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), U = new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]); this.quad[name] = scene.registerModel('sign/' + name, [[{ pos: P, nrm: N, uv: U, idx: new Uint32Array([0, 1, 2, 0, 2, 3]), mat: id }]], [400]); }; mk('matte', { roughness: .75 }); mk('gloss', { roughness: .22 }); mk('lit', { roughness: .35, shading: 'emissive', emissive: [420, 420, 420], flags: MF.NIGHT }); mk('neon', { roughness: .5, shading: 'emissive', emissive: [2600, 2600, 2600], alphaMode: 'mask', alphaCutoff: .4 }); mk('cut', { roughness: .6, alphaMode: 'mask', alphaCutoff: .5 }); mk('screen', { roughness: .15, shading: 'emissive', emissive: [260, 260, 260] }); mk('decal', { roughness: .8, flags: MF.DECAL }); }
  add(d: SignDef): Sign { const s = new Sign(d); this.all.add(s); return s; }
  /** repaint (e.g. animated screen, changed text) */ touch(s: Sign) { s.dirty = true; }
  move(s: Sign, pos: ArrayLike<number>, quat: ArrayLike<number>) { s.d.pos = pos; s.d.quat = quat; if (s.inst >= 0) this.scene.setTransform(s.inst, pos, quat, [s.d.w, s.d.h, 1]); }
  remove(s: Sign) { this.evict(s); this.all.delete(s); }
  private evict(s: Sign) { if (s.inst >= 0) { this.scene.removeInstance(s.inst); s.inst = -1; } if (s.rect) { this.shelves.release(s.rect); s.rect = null; } s.dirty = true; }
  private cam: ArrayLike<number> = [0, 0, 0];
  private range(s: Sign) { return s.d.dist ?? 60 + Math.max(s.d.w, s.d.h) * 25; }
  /** pictures without a place in the city (jackets of the heroes): never thrown out, never shrunk */ private fixed(s: Sign) { return this.range(s) >= 1e8; }
  private away(s: Sign) { const p = s.d.pos, c = this.cam; return Math.sqrt((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2); }
  /** so far away that half the texels are still two for every pixel of a 1080 lines high picture */
  private tiny(s: Sign, k = 1) { return this.away(s) * (s.d.res ?? 180) > 3800 * k; }
  /** Makes space for s: first whoever is out of range goes, then far signs make do with half the size, and last those that look smaller than s.
   *  Nobody in range is thrown out for a sign that looks no bigger, so a standing camera always comes to rest. */
  private room(s: Sign, w: number, h: number) {
    let r = this.shelves.place(w, h); if (r) return r;
    const held: { o: Sign; d: number }[] = []; for (const o of this.all) if (o.rect && o !== s && !this.fixed(o)) held.push({ o, d: this.away(o) });
    for (const { o } of held.filter(q => q.d > this.range(q.o)).sort((a, b) => a.o.last - b.o.last)) { this.evict(o); if (r = this.shelves.place(w, h)) return r; }
    if (!s.rect && !s.small && !this.fixed(s) && this.tiny(s)) { s.small = true; if (r = this.shelves.place(half8(w), half8(h))) return r; }
    const far = held.filter(q => q.o.rect && !q.o.small && this.tiny(q.o)).sort((a, b) => b.o.rect!.w * b.o.rect!.h - a.o.rect!.w * a.o.rect!.h).slice(0, 3);
    for (const { o } of far) { this.evict(o); o.small = true; o.last = this.frame; this.paint(o); if (r = this.shelves.place(w, h)) return r; }
    if (far.length) return null;
    const size = (o: Sign, d: number) => Math.max(o.d.w, o.d.h) / Math.max(1, d), own = this.fixed(s) ? Infinity : size(s, this.away(s)) * .7;
    // only where it is certain to help: a stretch of one strip that holds nothing but smaller looking signs. Otherwise they would be painted again and again for nothing
    if (r = this.shelves.place(w, h, true)) return r;
    const strips = new Map<Shelf, { o: Sign; d: number }[]>(); for (const q of held) if (q.o.rect && q.o.rect.shelf.h >= h) { const l = strips.get(q.o.rect.shelf); if (l) l.push(q); else strips.set(q.o.rect.shelf, [q]); }
    let best: { o: Sign }[] | null = null, cost = Infinity; const W = Math.ceil(w / 16) * 16;
    for (const l of strips.values()) { l.sort((a, b) => a.o.rect!.x - b.o.rect!.x); const q = l[0].o.rect!.shelf; if (q.live !== l.length) continue; /* somebody who must stay */
      for (let a = 0; a < l.length; a++) { let sum = 0; const from = a ? l[a - 1].o.rect!.x + Math.ceil(l[a - 1].o.rect!.w / 16) * 16 : 0;
        for (let b = a; b < l.length; b++) { const z = size(l[b].o, l[b].d); if (z >= own) break; sum += z; if ((b + 1 < l.length ? l[b + 1].o.rect!.x : S) - from >= W) { if (sum < cost) { cost = sum; best = l.slice(a, b + 1); } break; } } } }
    if (best) { for (const { o } of best) { this.evict(o); o.wait = this.frame + 2; } if (r = this.shelves.place(w, h, true)) return r; }
    s.wait = this.frame + 300; if (s.rect || this.fixed(s)) return null; s.small = true; return this.shelves.place(half8(w), half8(h), true); // coarse is better than blank
  }
  /** a coarse sign that is now near enough to tell: it changes over once there is room */
  private grows(s: Sign) { return s.small && !!s.rect && this.frame >= s.wait && !this.tiny(s, .85); }
  private paint(s: Sign): boolean { const d = s.d; let w = Math.round(d.w * (d.res ?? 180) / 8) * 8, h = Math.round(d.h * (d.res ?? 180) / 8) * 8; const k = Math.min(1, 1024 / Math.max(w, h)); w = Math.max(16, Math.round(w * k / 8) * 8); h = Math.max(16, Math.round(h * k / 8) * 8); if (this.grows(s)) { const r = this.room(s, w, h); if (r) { this.shelves.release(s.rect!); s.rect = r; s.small = false; } else if (!s.dirty) return true; } if (s.small) { w = half8(w); h = half8(h); } if (!s.rect) { const r = this.room(s, w, h); if (!r) return false; s.rect = r; w = r.w; h = r.h; } this.cv.width = w; this.cv.height = h; const g = this.cv.getContext('2d', { willReadFrequently: true })!; g.clearRect(0, 0, w, h); try { d.paint(g, w, h); } catch (e) { console.warn('[sign]', e); } const r = s.rect!;
    // painted and shrunk by the processor: handing a canvas over to the graphics card waits for the card, up to 0.1 s for every single mip level when it is busy
    let px: Uint8ClampedArray = g.getImageData(0, 0, w, h).data; for (let m = 0; m < MIPS; m++) { const mw = w >> m, mh = h >> m; if (m) px = half(px, mw * 2, mh * 2); device.queue.writeTexture({ texture: this.scene.dyn2, mipLevel: m, origin: [r.x >> m, r.y >> m, r.l] }, px as any, { bytesPerRow: mw * 4 }, [mw, mh]); } s.dirty = false; this.painted++;
    if (s.inst < 0) { s.inst = this.scene.addInstance(this.quad[d.kind ?? 'matte'], { pos: d.pos, quat: d.quat, scale: [d.w, d.h, 1], flags: IF.DYNUV | IF.NOSHADOW, dynamic: d.dynamic, light: d.light }); } const o = s.inst * INST.W; this.scene.inst.u32[o + 26] = r.x | (r.y << 16); this.scene.inst.u32[o + 27] = (r.w | (r.h << 13) | (r.l << 26)) >>> 0; this.scene.inst.touch(s.inst); return true; }
  update(cam: ArrayLike<number>) { if (gone) return; this.frame++; this.cam = cam; const t0 = performance.now(); let n = Math.min(400, this.all.size); while (n-- > 0) { if (!this.it) this.it = this.all.values(); const q = this.it.next(); if (q.done) { this.it = null; continue; } const s = q.value, d = s.d; const x = d.pos[0] - cam[0], y = d.pos[1] - cam[1], z = d.pos[2] - cam[2], r = d.dist ?? 60 + Math.max(d.w, d.h) * 25; if (x * x + y * y + z * z < r * r) { s.last = this.frame; if (s.dirty ? s.rect || this.frame >= s.wait : this.grows(s)) { this.paint(s); if (performance.now() - t0 > 2.5) break; } } else if (s.rect && this.frame - s.last > 900) { this.evict(s); s.small = false; } } } }
/** shared lettering helper: fits text into a box; returns the font size used */
export function fitText(g: OffscreenCanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, font: (px: number) => string, align: CanvasTextAlign = 'center'): number { let px = h; g.textBaseline = 'middle'; g.textAlign = align; g.font = font(px); const m = g.measureText(text).width; if (m > w) px *= w / m; g.font = font(px); g.fillText(text, align === 'left' ? x : align === 'right' ? x + w : x + w / 2, y + h / 2); return px; }
