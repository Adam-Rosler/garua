import { graphFile } from '../../ai/nav/files'; import { TILE } from './grid';
/** Read-only view of the lane network (public/data/net/roads.gbin): names, nearest lane, lane geometry per tile. */
export const SEG = 12; // x0 z0 x1 z1 s0 len lane width road class flags name
export interface LaneHit { lane: number; dist: number; name: string; cls: string; clsId: number; x: number; z: number; y: number; yaw: number; width: number; s: number; flags: number }
const ABBR: [RegExp, string][] = [[/^Avenida /, 'Av. '], [/^Calle /, 'Ca. '], [/^Jirón /, 'Jr. '], [/^Pasaje /, 'Psje. '], [/^Alameda /, 'Al. '], [/^Boulevard /, 'Blvr. ']];
export const shortName = (n: string) => { for (const [r, s] of ABBR) if (r.test(n)) return n.replace(r, s); return n; };
export class Roads {
  a: any = null; meta: any = null; private tiles = new Map<number, number>(); ok = false; private key = (tx: number, tz: number) => (tx + 512) * 1024 + tz + 512;
  async load() { const g = await graphFile('roads', 20); this.a = g.arr; this.meta = g.meta; const k = g.arr.t_key; for (let i = 0; i < k.length / 2; i++) this.tiles.set(this.key(k[i * 2], k[i * 2 + 1]), i); this.ok = true; }
  /** visit every lane piece that touches a tile: f(lane, firstPoint, lastPoint) with point numbers inside the lane */
  each(tx: number, tz: number, f: (l: number, a: number, b: number) => void) { const i = this.tiles.get(this.key(tx, tz)); if (i === undefined) return; const A = this.a; for (let j = A.t_off[i]; j < A.t_off[i + 1]; j++) f(A.t_id[j], A.t_a[j], A.t_b[j]); }
  /** lane segments within `margin` metres of a tile, SEG floats each, lanes contiguous */
  segs(tx: number, tz: number, margin = 40, connectors = false): Float32Array {
    if (!this.ok) return new Float32Array(0); const A = this.a, x0 = tx * TILE - margin, z0 = tz * TILE - margin, x1 = x0 + TILE + 2 * margin, z1 = z0 + TILE + 2 * margin; const rng = new Map<number, [number, number]>();
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.each(tx + dx, tz + dz, (l, a, b) => { if (!connectors && A.l_kind[l] !== 0) return; const r = rng.get(l); if (r) { r[0] = Math.min(r[0], a); r[1] = Math.max(r[1], b); } else rng.set(l, [a, b]); });
    const out: number[] = []; for (const [l, [a, b]] of rng) { const o = A.l_off[l], n = A.l_off[l + 1] - o; let s = 0; for (let i = 0; i < Math.min(n - 1, b + 1); i++) { const p = (o + i) * 3, q = p + 3, ax = A.pt[p], az = A.pt[p + 2], bx = A.pt[q], bz = A.pt[q + 2], L = Math.hypot(bx - ax, bz - az); if (L > 1e-3 && i >= a - 1 && Math.max(ax, bx) > x0 && Math.min(ax, bx) < x1 && Math.max(az, bz) > z0 && Math.min(az, bz) < z1) out.push(ax, az, bx, bz, s, L, l, A.l_w[l], A.l_road[l], A.l_cls[l], A.l_flags[l] | (A.l_kind[l] << 20) | ((A.l_level[l] + 4) << 24), A.l_name[l]); s += L; } }
    return new Float32Array(out);
  }
  /** nearest lane (drivable lanes only) */
  nearest(x: number, z: number, max = 60, ok?: (l: number) => boolean): LaneHit | null {
    if (!this.ok) return null; const A = this.a, tx = Math.floor(x / TILE), tz = Math.floor(z / TILE); let bd = max * max, bl = -1, bi = 0, bt = 0; const R = Math.ceil(max / TILE); const seen = new Set<number>();
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const cx = Math.max((tx + dx) * TILE - x, 0, x - (tx + dx + 1) * TILE), cz = Math.max((tz + dz) * TILE - z, 0, z - (tz + dz + 1) * TILE); if (cx * cx + cz * cz > bd) continue;
      this.each(tx + dx, tz + dz, (l, a, b) => { if (A.l_kind[l] !== 0 || seen.has(l) || (ok && !ok(l))) return; if (a === 0 && b >= A.l_off[l + 1] - A.l_off[l] - 1) seen.add(l); const o = A.l_off[l], n = A.l_off[l + 1] - o; for (let i = Math.max(0, a - 1); i < Math.min(n - 1, b + 1); i++) { const p = (o + i) * 3, ax = A.pt[p], az = A.pt[p + 2], ex = A.pt[p + 3] - ax, ez = A.pt[p + 5] - az, L2 = ex * ex + ez * ez; if (L2 < 1e-6) continue; let t = ((x - ax) * ex + (z - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + ex * t - x, qz = az + ez * t - z, d = qx * qx + qz * qz; if (d < bd) { bd = d; bl = l; bi = i; bt = t; } } }); }
    if (bl < 0) return null; const p = (A.l_off[bl] + bi) * 3, P = A.pt, ex = P[p + 3] - P[p], ez = P[p + 5] - P[p + 2]; let s = 0; for (let i = 0; i < bi; i++) { const q = (A.l_off[bl] + i) * 3; s += Math.hypot(P[q + 3] - P[q], P[q + 5] - P[q + 2]); } s += bt * Math.hypot(ex, ez);
    return { lane: bl, dist: Math.sqrt(bd), name: this.meta.names[A.l_name[bl]] ?? '', cls: this.meta.classes[A.l_cls[bl]], clsId: A.l_cls[bl], x: P[p] + ex * bt, y: P[p + 1] + (P[p + 4] - P[p + 1]) * bt, z: P[p + 2] + ez * bt, yaw: Math.atan2(ex, ez), width: A.l_w[bl], s, flags: A.l_flags[bl] };
  }
  nameAt(x: number, z: number): string { const A = this.a; return this.nearest(x, z, 90, l => A.l_name[l] !== 0)?.name ?? ''; }
  /** 'Av. José Larco con Ca. Schell' (street and nearest crossing street) */
  corner(x: number, z: number): string { const A = this.a; if (!A) return ''; const a = this.nearest(x, z, 90, l => A.l_name[l] !== 0); if (!a) return ''; const n = A.l_name[a.lane]; const b = this.nearest(x, z, 110, l => A.l_name[l] !== 0 && A.l_name[l] !== n); return shortName(a.name) + (b ? ' con ' + shortName(b.name) : ''); }
}
