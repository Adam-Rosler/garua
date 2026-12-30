// Opt-in gameplay potholes in the streamed desktop Miraflores world.
// Built lazily only when enabled; removes all decals immediately when turned off.
import { hash01 } from '../../core/rng';
import type { Ctx } from '../../core/types';
import { packMeshes } from '../../gfx/pack';
import type { Chunk } from '../../gfx/scene';
import { hasMat, mat } from '../mats';
import { NT, TILE } from './grid';
import type { GTile, Ground } from './ground';
import { MB } from './mb';
import {
  PotholeField,
  loadPotholes, unpackPotholes,
  potholeModeEnabled,
  type Pothole,
  type PotholeHit,
} from '../potholes';

const RING_VERTS = 16;
/** corners of the broken edge */
const EDGE = 56;
/** Looks only: every fourth hole holds water (burst pipe, street washing), it hardly ever rains in Lima. */
export const pitHasWater = (id: number): boolean => id % 4 === 2;
/** lumps of about a hand's width, 0..1, the same in every direction */
const lump = (x: number, z: number, id: number): number => {
  const u = x / .11 + 64, v = z / .11 + 64, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = (p: number, q: number) => hash01(p * 131 + id, q);
  return (n(i, j) * (1 - a) + n(i + 1, j) * a) * (1 - b) + (n(i, j + 1) * (1 - a) + n(i + 1, j + 1) * a) * b;
};
type RGB = readonly [number, number, number];
interface Look { crack: number; crumbs: number; road: number; stones: number; water: number }
interface Row { /** share of the way from the middle to the broken edge */ f: number; c: RGB; a: number; /** how far the surface leans towards the middle (0 flat … 1 upright) */ lean: number; /** lumps: how unevenly it is lit and tilted */ rough?: number }

export class RoadPits {
  name = 'potholes';
  enabled = false;
  field: PotholeField | null = null;
  private building = false;
  private drawn = false;
  private retry = 0;
  private chunks: (Chunk | null)[] = new Array(NT).fill(null);
  private tris = 0;
  private nrm = [0, 1, 0];
  private look: Look | null = null;

  constructor(private ctx: Ctx, private G: Ground) {
    this.enabled = potholeModeEnabled(ctx.settings?.user);
    this.G.onTile.push((i, g) => this.onGroundTile(i, g));
    ctx.events?.on?.('settings' as any, ((e: any) => {
      if (e?.key === 'potholes') this.setEnabled(e.value === true);
    }) as any);
  }

  /** True when pothole mode is on, built, and no timed mission/race is currently active. */
  get active(): boolean {
    if (!this.enabled || !this.field) return false;
    const g: any = this.ctx.game;
    if (g) {
      if (g.acts?.active?.def?.kind === 'race' || g.acts?.active?.id === 'celular') return false;
      if (g.story?.active?.def?.id === 'm18') return false;
      if (g.delivery?.phase === 'carry') return false;
      if (g.taxi?.state === 'ride' && (g.taxi?.trip?.twist === 'rush' || g.taxi?.trip?.ep?.rush)) return false;
      if (g.online?.racing) return false;
    }
    return true;
  }

  get list(): readonly Pothole[] {
    return this.field?.list ?? [];
  }

  setEnabled(on: boolean) {
    const next = on === true;
    if (next === this.enabled) return;
    this.enabled = next;
    this.update();
  }

  update() {
    if (this.enabled && !this.field && !this.building && performance.now() >= this.retry) void this.ensureBuilt();
    // Entering and leaving a timed drive must change the decals as well
    // as wheel contacts, including for tiles already in memory.
    if (this.drawn === this.active) return;
    this.drawn = this.active;
    if (this.drawn) this.rebuildResident();
    else this.clearAllChunks();
  }

  sample(x: number, y: number, z: number, out?: PotholeHit): PotholeHit | null {
    if (!this.active) return null;
    return this.field!.sample(x, y, z, out);
  }

  onLane(lane: number): readonly Pothole[] | undefined {
    if (!this.active) return undefined;
    return this.field!.onLane(lane);
  }

  private async ensureBuilt() {
    this.building = true;
    try {
      this.field = new PotholeField(unpackPotholes(await loadPotholes()));
      this.update();
    } catch (e) {
      this.retry = performance.now() + 15000;
      console.warn('[world] pothole mode init failed', e);
    } finally {
      this.building = false;
    }
  }

  private onGroundTile(i: number, g: GTile | null) {
    this.dropTile(i);
    if (g && this.drawn) this.buildTile(i, g);
  }

  private rebuildResident() {
    for (let i = 0; i < NT; i++) {
      const g = this.G.t[i];
      this.dropTile(i);
      if (g && this.drawn) this.buildTile(i, g);
    }
  }

  private clearAllChunks() {
    for (let i = 0; i < NT; i++) this.dropTile(i);
  }

  private dropTile(i: number) {
    const c = this.chunks[i];
    if (!c) return;
    for (const p of c.parts) this.tris -= p.geo.icount / 3;
    this.ctx.gfx?.scene?.removeChunk?.(c);
    this.chunks[i] = null;
  }

  private buildTile(i: number, g: GTile) {
    if (!this.field || !this.ctx.gfx?.scene?.addChunk) return;
    const pits = this.field.inBox(g.ox, g.oz, g.ox + TILE - 1e-3, g.oz + TILE - 1e-3);
    if (!pits.length) return;
    const L = this.look ??= this.materials();
    const mb = new MB(Math.max(1024, pits.length * 1024));
    for (const p of pits) this.addPit(mb, g, p, L);
    if (!mb.ni) return;
    const pack = packMeshes([{ cls: 'decal', m: mb.data() }]);
    const chunk = this.ctx.gfx.scene.addChunk(pack, [g.ox, 0, g.oz], {
      shadow: false,
      tag: 'pothole',
      fadeIn: false,
      priority: 260,
    });
    this.chunks[i] = chunk;
    for (const p of chunk?.parts ?? []) this.tris += p.geo.icount / 3;
  }

  /** the photographed ground of the city as decals: nothing new to download */
  private materials() {
    const M = this.ctx.gfx.mats, crack = mat(hasMat('d:asphalt_crack_b') ? 'd:asphalt_crack_b' : 'w:grime'), crumbs = mat(hasMat('d:asphalt_patch_c') ? 'd:asphalt_patch_c' : 'w:grime');
    if (!M?.define) return { crack, crumbs, road: crumbs, stones: crumbs, water: crumbs };
    const base = (n: string) => M.defs[M.world[n]] ?? {}, flags = M.defs[crumbs]?.flags ?? 0;   // drawn like every other mark on the road
    const decal = (name: string, from: string, x: object = {}) => M.define({ roughness: .92, ...base(from), alphaMode: 'blend', flags, porosity: .4, ...x, name });
    return {
      crack, crumbs,
      road: decal('pit:road', 'asphalt_worn'),
      stones: decal('pit:stones', 'gravel', { normalScale: 1.3 }),
      water: M.define({ name: 'pit:water', baseColor: [.017, .0145, .011, 1], roughness: .05, alphaMode: 'blend', flags }),
    };
  }

  /**
   * One hole as painted relief: cracks, crumbled lip, the cut through the asphalt, a shallow bowl of gravel and earth, loose
   * stones and in some of them water. The road stays closed underneath, so walls and bowl carry the normals of a real
   * hollow and take sun and street lamps from the right side. Drawn from the bottom up inside one index list.
   */
  private addPit(mb: MB, g: GTile, p: Pothole, L: Look) {
    const h = (k: number, c: number) => hash01(p.id * 31 + k, c), w1 = h(1, 7) * 6.283, w2 = h(2, 7) * 6.283, w3 = h(3, 7) * 6.283;
    // outline: a slow bend, corners where slabs of asphalt broke off, crumbs. Mean radius 1 = the size the wheels feel
    const edge: number[] = [], lip: number[] = [], pool: number[] = []; let slab = 0, from = 0, len = 0, next = 0;
    for (let k = 0; k < EDGE; k++) {
      const a = k / EDGE * Math.PI * 2; if (k >= from + len) { from = k; len = 3 + Math.floor(h(k, 10) * 6); slab = next + (h(k, 14) - .5) * .12; next = (h(k, 11) - .5) * .24; } const u = (k - from) / len;
      edge.push(1 + .08 * Math.sin(2 * a + w1) + .06 * Math.sin(3 * a + w2) + slab + (next - slab) * u + (h(k, 12) - .5) * .05);
      lip.push(edge[k] * 1.02 + .02 + .13 * h(k, 13) ** 2);
      pool.push(.50 + .11 * Math.sin(2 * a + w3) + .07 * Math.sin(3 * a + w1) + .03 * Math.sin(7 * a + w2) + (h(k, 17) - .5) * .05);
    }
    const water = pitHasWater(p.id), dust: RGB = [205, 194, 178], dirt: RGB = [168, 154, 136], shade: RGB = [118, 108, 97], cut: RGB = [82, 78, 74], worn: RGB = [226, 222, 214], mud: RGB = [66, 60, 53];
    this.addDisc(mb, g, p, 1.9, 1.75, .003, L.crack, 190, 186, 180, 230, 150);
    this.addDisc(mb, g, p, 1.42, 1.38, .003, L.crumbs, 176, 170, 162, 215, 190);
    this.addRows(mb, g, p, edge, .004, L.stones, [{ f: 0, c: dirt, a: 255, lean: 0 }, { f: .24, c: dirt, a: 255, lean: .05, rough: .5 }, { f: .46, c: dust, a: 255, lean: .10, rough: .6 }, { f: .66, c: dust, a: 255, lean: .18, rough: .6 }, { f: .84, c: dirt, a: 255, lean: .30, rough: .5 }, { f: .97, c: shade, a: 255, lean: .42 }]);
    // the cut through the asphalt: a thin wall, wider where slabs slid in
    const foot = edge.map((r, k) => r * (.93 - .10 * h(k >> 2, 47) - .04 * h(k, 48)));
    this.addRows(mb, g, p, foot, .005, L.road, [{ f: .95, c: cut, a: 0, lean: .5 }, { f: 1, c: cut, a: 235, lean: .72, rough: .4 }, { f: 0, c: [178, 171, 162], a: 255, lean: .70, rough: .5 }], edge);
    this.addRows(mb, g, p, edge, .006, L.road, [{ f: 1, c: worn, a: 235, lean: .34, rough: .4 }, { f: 0, c: worn, a: 0, lean: .04 }], lip);
    if (water) {
      this.addRows(mb, g, p, pool, .006, L.road, [{ f: 0, c: mud, a: 215, lean: 0 }, { f: 1.05, c: mud, a: 215, lean: .06 }, { f: 1.45, c: mud, a: 0, lean: .16 }]);
      this.addRows(mb, g, p, pool, .007, L.water, [{ f: 0, c: [255, 255, 255], a: 250, lean: 0 }, { f: .95, c: [255, 255, 255], a: 244, lean: 0, rough: 0 }, { f: 1.05, c: [255, 255, 255], a: 0, lean: 0, rough: 0 }]);
    }
    // broken lumps in the hole, crumbs that the wheels threw out
    const n = 26 + Math.floor(h(5, 19) * 14);
    for (let i = 0; i < n; i++) {
      const a = h(i, 23) * 6.283, inside = i % 5 < 3, r = inside ? (water ? .62 : .12) + (water ? .24 : .72) * h(i, 29) : 1.08 + .75 * h(i, 29) ** 1.7, q = inside ? .018 + .058 * h(i, 37) ** 2 : .007 + .020 * h(i, 37) ** 2, k = Math.floor((a / 6.283) * EDGE) % EDGE, w = inside ? edge[k] : 1;
      this.addStone(mb, g, p, Math.cos(a) * p.rx * r * w, Math.sin(a) * p.rz * r * w, q, h(i, 41) * 6.283, i % 3 ? L.road : L.stones, 175 + 80 * h(i, 43));
    }
  }

  /** vertex on the road at a place given across and along the lane (m); lean tips its normal towards the middle of the hole */
  private at(mb: MB, g: GTile, p: Pothole, lat: number, lon: number, lift: number, lean: number, m: number, c: RGB, a: number) {
    const ox = -p.tz * lat + p.tx * lon, oz = p.tx * lat + p.tz * lon, x = p.x + ox, z = p.z + oz, l = Math.hypot(ox, oz) || 1, N = this.G.normal(x, z, this.nrm), up = Math.sqrt(1 - lean * lean);
    let nx = N[0] * up - ox / l * lean, ny = N[1] * up, nz = N[2] * up - oz / l * lean; const s = 1 / Math.hypot(nx, ny, nz); nx *= s; ny *= s; nz *= s;
    return mb.v(x - g.ox, this.G.y(x, z) + lift, z - g.oz, nx, ny, nz, lat + p.seed * 7, lon + p.seed * 3, m, c[0], c[1], c[2], a);
  }

  /** closed bands between rows; a first row with f = 0 is the middle. `to`: outline of the last row instead of f */
  private addRows(mb: MB, g: GTile, p: Pothole, edge: number[], lift: number, m: number, rows: Row[], to?: number[]) {
    const n = edge.length; let before = -1, mid = -1;
    rows.forEach((R, i) => {
      if (R.f === 0 && !(to && i === rows.length - 1)) { mid = this.at(mb, g, p, 0, 0, lift, 0, m, R.c, R.a); return; }
      const first = mb.n;
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, r = to && i === rows.length - 1 ? to[k] : edge[k] * R.f, w = R.rough ?? .15, x = Math.cos(a) * p.rx * r, z = Math.sin(a) * p.rz * r, t = 1 + .9 * w * (lump(x, z, p.id) - .5), l = Math.max(-.2, Math.min(.92, R.lean + w * .6 * (lump(x + 9, z, p.id) - .5))); this.at(mb, g, p, x, z, lift, l, m, [Math.min(255, R.c[0] * t), Math.min(255, R.c[1] * t), Math.min(255, R.c[2] * t)], R.a); }
      for (let k = 0; k < n; k++) { const q = (k + 1) % n; if (before >= 0) { mb.t(before + k, first + k, first + q); mb.t(before + k, first + q, before + q); } else if (mid >= 0) mb.t(mid, first + k, first + q); }
      before = first;
    });
  }

  /** a loose lump: its shadow on the ground, then a broken face, light on top and dark round the foot */
  private addStone(mb: MB, g: GTile, p: Pothole, lat: number, lon: number, r: number, turn: number, m: number, tone: number) {
    const fan = (k: number, x: number, z: number, lift: number, c: number, rim: number, a0: number, a1: number, lean: number) => {
      const mid = mb.n, n = 6, col = (v: number): RGB => [v, v * .97, v * .92]; this.at(mb, g, p, x, z, lift, 0, m, col(c), a0);
      for (let i = 0; i < n; i++) { const a = turn + i / n * 6.283, q = r * k * (.62 + .6 * hash01(p.id + i, Math.round(turn * 100))); this.at(mb, g, p, x + Math.cos(a) * q, z + Math.sin(a) * q * .8, lift, lean, m, col(rim), a1); }
      for (let i = 0; i < n; i++) mb.t(mid, mid + 1 + i, mid + 1 + (i + 1) % n);
    };
    fan(1.5, lat, lon, .007, 26, 26, 255, 0, 0); fan(1, lat, lon, .008, 255, tone, 255, 255, -.62);
  }

  private addDisc(
    mb: MB,
    g: GTile,
    p: Pothole,
    sx: number,
    sz: number,
    lift: number,
    m: number,
    r: number,
    gr: number,
    b: number,
    a: number,
    rim = Math.round(a * 0.72)
  ) {
    const nx = -p.tz, nz = p.tx;
    const cy = this.G.y(p.x, p.z) + lift;
    const cn = this.G.normal(p.x, p.z, this.nrm);
    const base = mb.v(p.x - g.ox, cy, p.z - g.oz, cn[0], cn[1], cn[2], 0.5, 0.5, m, r, gr, b, a);
    for (let k = 0; k < RING_VERTS; k++) {
      const ang = (k / RING_VERTS) * Math.PI * 2;
      const jitter = 0.84 + hash01(p.id * 31 + k, Math.round(sx * 100)) * 0.28;
      const lat = Math.cos(ang) * p.rx * sx * jitter;
      const lon = Math.sin(ang) * p.rz * sz * jitter;
      const wx = p.x + nx * lat + p.tx * lon;
      const wz = p.z + nz * lat + p.tz * lon;
      const wy = this.G.y(wx, wz) + lift;
      const vn = this.G.normal(wx, wz, this.nrm);
      const u = 0.5 + 0.48 * Math.cos(ang);
      const v = 0.5 + 0.48 * Math.sin(ang);
      mb.v(wx - g.ox, wy, wz - g.oz, vn[0], vn[1], vn[2], u, v, m, r, gr, b, rim);
    }
    for (let k = 0; k < RING_VERTS; k++) {
      const next = (k + 1) % RING_VERTS;
      mb.t(base, base + 1 + k, base + 1 + next);
    }
  }

  stats() {
    return { enabled: this.enabled, active: this.active, count: this.field?.list.length ?? 0, tris: this.tris };
  }
}
