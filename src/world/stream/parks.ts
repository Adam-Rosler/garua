import { loadGBin } from '../../core/gbin';
import { LAYER, PS, type Ctx } from '../../core/types';
import type { LightDef, LightHandle } from '../../gfx/lights';
import { MF, type MatDef } from '../../gfx/materials';
import type { PackedMesh } from '../../gfx/pack';
import type { Chunk } from '../../gfx/scene';
import type { Sign } from '../../gfx/signs';
import type { Cooked } from '../../phys/cook';
import type { FloorData, FloorSet, Floors } from './floor';
import { NT, S, TILE, tidx, tidxAt } from './grid';
import type { Ground } from './ground';
import type { Power } from './power';
import { yawQ, type Props } from './props';
import { parkPainter, type ParkSign } from './parkSigns';
import type { Slicer } from './slicer';
import type { Layer, Streamer, Tile } from './stream';

type Box = [number, number, number, number];
interface ParkTile {
  tx: number; tz: number; box: Box;
  model: string; materials: number[]; walk: string | null;
  lights: LightDef[]; signs: ParkSign[];
}
interface Underlay {
  poly: number[][]; x: number; z: number;
  base: number; dx: number; dz: number; top: number;
  deep?: number[][]; drop?: number; surface?: keyof typeof S;
  x0: number; z0: number; step: number; nx: number; nz: number;
}
interface ParkIndex {
  v: number; tiles: ParkTile[]; materials: MatDef[]; cuts: Underlay[];
  cover: [number, number, number, number][];
  propBuild: string; replaced: [number, string, number, number][];
}
interface ImageTile { chunks: Chunk[]; emitters: Chunk[]; lights: LightHandle[]; signs: Sign[] }
interface SolidTile { body: number; floor: FloorSet | null }
interface Piece { box: number[]; lods: { dist: number; pack: PackedMesh }[] }

function inside(poly: number[][], x: number, z: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

const overlaps = (b: Box, x: number, z: number, r: number) =>
  x >= b[0] - r && z >= b[1] - r && x <= b[2] + r && z <= b[3] + r;

/** Offline park sites share the landmark workers, floor index, material
 * registry and draw batches. Only the small inventory is district-wide. */
export class Parks {
  readonly name = 'parks';
  private tiles = new Map<number, ParkTile>();
  private images = new Map<number, ImageTile>();
  private solids = new Map<number, SolidTile>();
  private under = new Map<number, { bounds: Box; cut: Underlay; tile: number; grid: Int16Array }[]>();
  private image!: Layer;
  private collision!: Layer;
  private mats: MatDef[] = [];
  private registered: number[] = [];
  private glow = new Set<number>();
  private suppressed = 0;
  private blackout = false;
  private nextCheck = 0;

  constructor(private ctx: Ctx, private stream: Streamer, private queue: Slicer, private floors: Floors,
              private ground: Ground, private props: Props, private power: Power) {}

  async start() {
    const { meta, arr } = await loadGBin('data/parks/index.gbin', 24);
    const index = meta as ParkIndex;
    if (index.v !== 1) throw new Error('Unsupported park pack');
    const models = new Uint8Array(NT), walks = new Uint8Array(NT);
    for (const tile of index.tiles) {
      const i = tidx(tile.tx, tile.tz);
      if (i < 0 || models[i]) throw new Error('Invalid park tile');
      models[i] = 1;
      if (tile.walk) walks[i] = 1;
      this.tiles.set(i, tile);
    }
    this.mats = index.materials;
    if (index.cover) await this.ctx.jobs.broadcast('world.parkCover', { tiles: index.cover, runs: arr.cover });
    // The published terrain stays immutable. Only three measured depressions
    // need clearance beneath their walkable decks. Install before streaming.
    for (const [j, c] of index.cuts.entries()) {
      const x = c.poly.map(p => p[0]), z = c.poly.map(p => p[1]);
      const bounds: Box = [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)];
      const entry = { bounds, cut: c, tile: tidxAt(c.x, c.z), grid: arr['grade' + j] };
      const height = (u: number, v: number) => c.base + c.dx * (u - c.x) + c.dz * (v - c.z)
        - (c.deep && inside(c.deep, u, v) ? c.drop! : 0);
      await this.ground.carve('park:' + j, c.poly, height);
      for (let b = Math.floor(bounds[1] / TILE); b <= Math.floor(bounds[3] / TILE); b++) {
        for (let a = Math.floor(bounds[0] / TILE); a <= Math.floor(bounds[2] / TILE); a++) {
          const i = tidx(a, b);
          if (!this.under.has(i)) this.under.set(i, []);
          this.under.get(i)!.push(entry);
        }
      }
    }
    this.hideStandIns(index);
    const radius = this.ground.base.rIn + 54;
    this.image = this.stream.add({ name: 'parks', rIn: radius, rOut: radius + 90, max: 2, only: models,
      start: t => this.show(t), stop: t => this.hide(t.i) });
    this.collision = this.stream.add({ name: 'park floors', rIn: 255, rOut: 325, max: 3, only: walks,
      body: true, start: t => this.collide(t), stop: t => this.drop(t.i) });
  }

  private hideStandIns(index: ParkIndex) {
    const p = this.props;
    if (!p.n) return;
    // State 3 is a fixed replacement. State 1 is saved as player damage
    // and state 2 is tidied when the tile unloads. Never consume either.
    const hide = (i: number, kind: string, x: number, z: number) => {
      if (i >= p.n || p.types[p.T[i]] !== kind || Math.abs(p.X[i] - x) > .002 || Math.abs(p.Z[i] - z) > .002) return false;
      if (!p.gone[i]) {
        p.gone[i] = 3;
        for (const notify of p.onGone) notify(i, true);
        this.suppressed++;
      }
      return true;
    };
    for (const [i, kind, x, z] of index.replaced) {
      if (!hide(i, kind, x, z)) p.each(x, z, .005, k => { hide(k, kind, x, z); });
    }
  }

  private material(i: number) {
    if (this.registered[i] !== undefined) return this.registered[i];
    const registry = this.ctx.gfx.mats, src = this.mats[i];
    const d = { ...src, name: 'park:' + i + ':' + src.name };
    if (src.name.startsWith('em_')) {
      const multiplier = src.name === 'em_soft' ? 120 : 150;
      d.emissive = src.emissive!.map(v => v * multiplier);
      d.flags = (d.flags ?? 0) | MF.NIGHT;
    }
    const id = registry.define(d);
    if (src.name.startsWith('em_')) this.glow.add(id);
    return this.registered[i] = id;
  }

  // Distinct sites and their LODs share a tile. Test the centre of each
  // illuminated site so a cut doesn't turn off a whole block at once.
  private powerChunk(chunk: Chunk) {
    const x = (chunk.min[0] + chunk.max[0]) * .5, z = (chunk.min[2] + chunk.max[2]) * .5;
    this.ctx.gfx.scene.setEmissive(chunk.slot, this.power.dark(x, z) ? 0 : 1);
  }

  private async show(t: Tile) {
    const token = this.image.token[t.i], tile = this.tiles.get(t.i)!;
    const ids = tile.materials.map(i => this.material(i)), origin = [t.tx * TILE, 0, t.tz * TILE];
    const priority = 815 - t.pr;
    const result = await this.ctx.jobs.run<{ pieces: Piece[] }>('world.landmark', {
      id: 'park_' + t.i, yaw: 0, ids, cls: ids.map(id => this.ctx.gfx.mats.cls(id)), uvk: ids.map(() => 1),
      raw: { model: tile.model, interior: null, doors: [], nodes: [] },
    }, { priority });
    if (!this.stream.alive(this.image, t, token)) return;
    const entry: ImageTile = { chunks: [], emitters: [], lights: [], signs: [] };
    this.images.set(t.i, entry);
    let j = 0, k = 0;
    // Queue individual GPU uploads, never a whole site in one frame. Equal
    // bounds keep the renderer's distance test complementary for all LODs.
    await new Promise<void>((resolve, reject) => this.queue.push(priority, () => {
      if (!this.stream.alive(this.image, t, token)) return resolve();
      try {
        const piece = result.pieces[j];
        if (piece) {
          const lod = piece.lods[k];
          const chunk = this.ctx.gfx.scene.addChunk(lod.pack, origin, {
            minDist: k ? piece.lods[k - 1].dist : 0, maxDist: lod.dist, priority,
            tag: { park: t.i }, shadow: true,
          });
          chunk.min = origin.map((v, a) => v + piece.box[a]);
          chunk.max = origin.map((v, a) => v + piece.box[a + 3]);
          entry.chunks.push(chunk);
          if (lod.pack.mats.some(id => this.glow.has(id))) {
            entry.emitters.push(chunk);
            if (this.power.cuts.length) this.powerChunk(chunk);
          }
          if (++k === piece.lods.length) { k = 0; j++; }
          return true;
        }
        for (const light of tile.lights) {
          const on = !this.power.dark(light.pos[0], light.pos[2]);
          entry.lights.push(this.ctx.gfx.lights.add({ ...light, radius: .08, on, night: true, shadow: (light.range ?? 0) > 4 }));
        }
        for (const s of tile.signs) {
          entry.signs.push(this.ctx.signs.add({ pos: s.pos, quat: yawQ(s.yaw), w: s.w, h: s.h,
            kind: 'matte', res: s.w < 1 ? 500 : 260, dist: 43, paint: parkPainter(s.kind) }));
        }
        resolve();
      } catch (e) { this.hide(t.i); reject(e); }
    }));
  }

  private hide(i: number) {
    const e = this.images.get(i);
    if (!e) return;
    for (const chunk of e.chunks) this.ctx.gfx.scene.removeChunk(chunk);
    for (const light of e.lights) this.ctx.gfx.lights.remove(light);
    for (const sign of e.signs) this.ctx.signs.remove(sign);
    this.images.delete(i);
  }

  private async collide(t: Tile) {
    const k = this.collision.token[t.i], tile = this.tiles.get(t.i)!;
    const id = 'park_' + t.i, priority = 2400 - t.d2;
    const data = await this.ctx.jobs.run<{ floor: FloorData; col: Cooked }>('world.lmwalk',
      { id, yaw: 0, raw: tile.walk, surf: PS }, { priority });
    if (!this.stream.alive(this.collision, t, k)) return;
    await new Promise<void>((resolve, reject) => this.queue.push(priority, () => {
      if (!this.stream.alive(this.collision, t, k)) return resolve();
      try {
        const origin = [t.tx * TILE, 0, t.tz * TILE];
        const body = (this.ctx.physics as any)?.addCooked(data.col, { origin, user: { world: 'landmark', id } }) ?? 0;
        const floor = this.floors.add(data.floor, origin, 'landmark:' + id);
        this.solids.set(t.i, { body, floor });
        resolve();
      } catch (e) { reject(e); }
    }));
  }

  private drop(i: number) {
    const e = this.solids.get(i);
    if (!e) return;
    this.floors.remove(e.floor);
    if (e.body) this.ctx.physics?.remove(e.body);
    this.solids.delete(i);
  }

  solid(x: number, z: number, r: number) {
    for (const [i, t] of this.tiles) {
      if (t.walk && overlaps(t.box, x, z, r) && !this.solids.has(i)) return false;
    }
    return true;
  }

  /** The lowered clearance plane is not the street. Resolve the walk surface
   * only in cut tiles, keeping the city's ordinary height queries cheap. */
  grade(x: number, z: number, g: number, top = 1e9) {
    const cuts = this.under.get(tidxAt(x, z));
    if (cuts) for (const { bounds, cut, tile, grid } of cuts) {
      if (!overlaps(bounds, x, z, .62)) continue;
      const slope = cut.dx * (x - cut.x) + cut.dz * (z - cut.z);
      const solid = this.solids.get(tile);
      if (solid) {
        const ceiling = Math.min(top, cut.top + slope);
        const y = this.floors.y(x, ceiling, z);
        if (y > -1e8 && this.floors.tag.startsWith('landmark:park_')) return Math.max(g, y);
        // Only the steep lip of the skate bowl has no walkable face above
        // excavated soil. Query its actual collision triangle in that strip.
        if (cut.deep && g < cut.base + slope - .1 && g < ceiling) {
          const hit = this.ctx.physics?.raycast([x, ceiling, z], [0, -1, 0], ceiling - g, LAYER.world);
          if (hit && hit.body === solid.body) return hit.point[1];
        }
      }
      // A teleport can query grade before the first worker response. The
      // baked spawn surface keeps those queries above the buried soil.
      if (grid && inside(cut.poly, x, z)) {
        const i = Math.round((x - cut.x0) / cut.step), j = Math.round((z - cut.z0) / cut.step);
        return Math.max(g, cut.base + slope + grid[j * cut.nx + i] * .001);
      }
    }
    return g;
  }

  surface(x: number, z: number, s: number) {
    if (s !== S.soil) return s;
    const cuts = this.under.get(tidxAt(x, z));
    if (cuts) for (const { bounds, cut } of cuts) {
      if (overlaps(bounds, x, z, .62) && inside(cut.poly, x, z)) return cut.surface ? S[cut.surface] : S.court_hard;
    }
    return s;
  }

  update(dt: number) {
    const active = !!this.power.cuts.length;
    if (!active && !this.blackout) return;
    if (active && this.blackout && (this.nextCheck -= dt) > 0) return;
    this.nextCheck = .115;
    this.blackout = active;
    for (const e of this.images.values()) {
      for (const light of e.lights) light.on = !this.power.dark(light.pos[0], light.pos[2]);
      for (const chunk of e.emitters) this.powerChunk(chunk);
    }
  }

  stats() {
    return { tiles: this.images.size, floors: this.solids.size, replaced: this.suppressed };
  }
}
