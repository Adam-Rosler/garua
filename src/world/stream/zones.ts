import { tryJSON } from '../../core/gbin';
/** Barrios (public/data/map.json `zones`): point → name. */
export class Zones {
  z: { id: string; name: string; district: string; polys: number[][][]; box: number[] }[] = []; areas: { k: string; n?: string; p: number[][]; box: number[] }[] = []; map: any = null;
  async load() { const m = this.map = await tryJSON<any>('data/map.json'); if (!m) return; const box = (rs: number[][]) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of rs) for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; }; this.z = (m.zones ?? []).map((z: any) => ({ ...z, box: box(z.polys.flat()) })); this.areas = (m.areas ?? []).map((a: any) => ({ ...a, box: box(a.p) })); }
  private static inside(p: number[][], x: number, z: number) { let c = false; for (const r of p) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const zi = r[i + 1], zj = r[j + 1]; if (zi > z !== zj > z && x < (r[j] - r[i]) * (z - zi) / (zj - zi) + r[i]) c = !c; } return c; }
  at(x: number, z: number, withDistrict = false): string { for (const q of this.z) { if (x < q.box[0] || z < q.box[1] || x > q.box[2] || z > q.box[3]) continue; for (const p of q.polys) if (Zones.inside(p, x, z)) return withDistrict && q.district && q.district !== q.name ? q.name + ', ' + q.district : q.name; } return ''; }
  /** named or unnamed map area (park, pitch, beach …) under a point */
  area(x: number, z: number): any { let best: any = null, bs = 1e18; for (const a of this.areas) { if (x < a.box[0] || z < a.box[1] || x > a.box[2] || z > a.box[3]) continue; const s = (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]); if (s < bs && Zones.inside(a.p, x, z)) { best = a; bs = s; } } return best; }
}
