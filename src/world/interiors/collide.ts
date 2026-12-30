// Collision triangles of the shell (building frame), cooked in the worker. sub indexes a table of wall references.
import { cookMesh, cookTransfer } from '../../phys/cook'; import type { Frame } from './lc'; import type { V3 } from './mesh';
export interface SubRef { kind: 'int' | 'ext' | 'slab' | 'stair' | 'ceil'; wall: number; room: number }
export class ColB { pos: number[] = []; idx: number[] = []; surf: number[] = []; sub: number[] = []; refs: SubRef[] = []; cur = 0; private tx = 0; private ty = 0; private tz = 0; private c = 1; private s = 0; private on = false;
  at(u: number, y: number, v: number, yaw = 0) { this.tx = u; this.ty = y; this.tz = v; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.on = true; return this; } world() { this.on = false; return this; }
  ref(r: SubRef) { this.refs.push(r); this.cur = this.refs.length - 1; return this.cur; }
  private v(p: V3) { const i = this.pos.length / 3; if (this.on) this.pos.push(p[0] * this.c + p[2] * this.s + this.tx, p[1] + this.ty, -p[0] * this.s + p[2] * this.c + this.tz); else this.pos.push(p[0], p[1], p[2]); return i; }
  tri(a: V3, b: V3, c: V3, surf: number, _s = 0) { this.idx.push(this.v(a), this.v(b), this.v(c)); this.surf.push(surf); this.sub.push(this.cur); }
  quad(a: V3, b: V3, c: V3, d: V3, surf: number, _s = 0) { const A = this.v(a), B = this.v(b), C = this.v(c), D = this.v(d); this.idx.push(A, B, C, A, C, D); this.surf.push(surf, surf); this.sub.push(this.cur, this.cur); }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, surf: number) { this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], surf); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], surf); this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], surf); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], surf); this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], surf); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], surf); }
  arrays(f: Frame) { const n = this.pos.length / 3, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = this.pos[i * 3], v = this.pos[i * 3 + 2]; p[i * 3] = u * f.c + v * f.s; p[i * 3 + 1] = this.pos[i * 3 + 1]; p[i * 3 + 2] = -u * f.s + v * f.c; } return { pos: p, idx: Uint32Array.from(this.idx), surface: Uint8Array.from(this.surf), sub: Uint32Array.from(this.sub) }; }
  async cook(f: Frame) {
    if (!this.idx.length) return null;
    const a = this.arrays(f);
    const cooked = await cookMesh(a.pos, a.idx, { surface: a.surface, sub: a.sub });
    if (cooked) return cooked;

    // At the scale of a whole storey a thin triangle along a clipped
    // floor edge can collapse during Jolt's vertex compression. Jolt
    // then rejects the whole mesh, including the floor and stairs.
    // Retry only failed meshes. Keep all three triangle tables aligned.
    const { pos: p, idx, surface, sub } = a;
    let count = idx.length / 3;
    for (const epsilon of [.00001, .0001, .001]) {
      let kept = 0;
      for (let i = 0; i < count; ++i) {
        const j = 3 * i, a = 3 * idx[j], b = 3 * idx[j + 1], c = 3 * idx[j + 2];
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
        const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        const longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
        const twiceArea = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        if (!(twiceArea > epsilon * longest)) continue;
        idx[3 * kept] = idx[j]; idx[3 * kept + 1] = idx[j + 1]; idx[3 * kept + 2] = idx[j + 2];
        surface[kept] = surface[i];
        sub[kept++] = sub[i];
      }
      if (!kept) return null;
      if (kept === count) continue;
      count = kept;
      const retry = await cookMesh(p, idx.subarray(0, 3 * count), { surface: surface.subarray(0, count), sub: sub.slice(0, count) });
      if (retry) return retry;
    }
    return null;
  }
}
export { cookTransfer };
