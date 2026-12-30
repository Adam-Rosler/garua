// The full game's block-compressed texture sets, as three.js textures. Ultra only: nothing here is fetched on the other levels.
import { BlockTexture } from '../extra';
import * as T from 'three';
import { openTexture } from '../../../gfx/texheads';
import type { GBin } from '../../../core/gbin';

export type MapName = 'albedo' | 'normal' | 'orm';
export interface TexSet { albedo?: T.CompressedTexture; normal?: T.CompressedTexture; orm?: T.CompressedTexture; tint: T.Color; rough: number }
const FORMAT = { albedo: T.RGBA_BPTC_Format, normal: T.RED_GREEN_RGTC2_Format, orm: T.RGBA_BPTC_Format } as const;

export function supported(r: T.WebGLRenderer) {
  return r.capabilities.isWebGL2 && r.extensions.has('EXT_texture_compression_bptc') && r.extensions.has('EXT_texture_compression_rgtc');
}

export class Textures {
  private sets = new Map<string, Promise<TexSet>>();
  private all: T.Texture[] = [];
  /** bytes of texture data handed to the card */
  bytes = 0;
  constructor(private anisotropy: number) { }
  /** `limit`: longest edge per map (0 = leave the map out). */
  get(path: string, limit: Partial<Record<MapName, number>> = {}, wrap = true): Promise<TexSet> {
    const id = path + JSON.stringify(limit) + wrap;
    let p = this.sets.get(id);
    if (!p) this.sets.set(id, p = this.read(path, limit, wrap));
    return p;
  }
  private async read(path: string, limit: Partial<Record<MapName, number>>, wrap: boolean): Promise<TexSet> {
    const g = await openTexture(path, 6), maps = g.meta.maps, keys: string[] = [];
    const plan: { k: MapName; w: number; h: number; from: number; to: number }[] = [];
    for (const k of ['albedo', 'normal', 'orm'] as MapName[]) {
      const m = maps[k], max = limit[k] ?? 4096;
      if (!m || !max) continue;
      let from = 0;
      while (Math.max(m.width, m.height) >> from > max) from++;
      let to = from;
      while (g.desc[`${k}.${to}`]) keys.push(`${k}.${to++}`);
      if (to > from) plan.push({ k, w: m.width, h: m.height, from, to });
    }
    await g.need(keys, 6);
    const a = g.meta.avgAlbedo ?? [1, 1, 1];
    const set: TexSet = { tint: new T.Color(a[0], a[1], a[2]), rough: g.meta.avgRough ?? 1 };
    for (const { k, w, h, from, to } of plan) {
      const mips: { data: Uint8Array; width: number; height: number }[] = [];
      for (let i = from; i < to; i++) {
        const data = (g.get(`${k}.${i}`) as Uint8Array).slice();
        this.bytes += data.byteLength;
        mips.push({ data, width: Math.max(1, w >> i), height: Math.max(1, h >> i) });
      }
      // The files stop at 4 px or so. WebGL wants a complete chain or a stated end: three sets TEXTURE_MAX_LEVEL from the list.
      const t = new BlockTexture(mips as any, mips[0].width, mips[0].height, FORMAT[k] as any, T.UnsignedByteType);
      t.colorSpace = k === 'albedo' ? T.SRGBColorSpace : T.NoColorSpace;
      t.wrapS = t.wrapT = wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping;
      t.minFilter = mips.length > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter;
      t.magFilter = T.LinearFilter;
      t.anisotropy = this.anisotropy;
      t.generateMipmaps = false;
      t.name = path + ':' + k;
      t.needsUpdate = true;
      this.all.push(t);
      set[k] = t;
    }
    g.free();
    return set;
  }
  dispose() { for (const t of this.all) t.dispose(); this.all = []; this.sets.clear(); }
}

export type { GBin };
