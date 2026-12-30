// The row of machines: the slot machine of the prop library in five liveries, each with its own glow. One draw per livery and distance, however many stand there.
import type { Game } from '../../game';
import { loadGBin, loadJSON } from '../../../core/gbin';
import type { V } from './mesh';

/** case colour (factor on the dark red of the model), light of the glass, which of the two reel pictures */
const LOOKS: { coat: V; glow: V; second: boolean }[] = [
  { coat: [1, 1, 1], glow: [1.25, .8, .5], second: false }, { coat: [.12, 8, 3.4], glow: [.45, 1.15, .8], second: true }, { coat: [.2, 3.5, 20], glow: [.5, .75, 1.6], second: true }, { coat: [.6, 1.3, 11], glow: [1.3, .5, 1.35], second: false }, { coat: [.14, 2.2, 1.6], glow: [1.3, 1, .45], second: false },
];
/** nits of a white spot on the glass: José's lit face on the stairs has about 25, and the machines, mostly dark pictures, stay below it */
const GLASS = 46, BULB = 8;
const UP = .73193 - .56494;
const made = new WeakMap<object, Promise<any[]>>();
export function machines(g: Game): Promise<any[]> {
  const sc: any = g.ctx.gfx.scene; let p = made.get(sc); if (p) return p;
  p = (async () => {
    const L = await loadJSON<any>('models/props_custom/manifest.json', 2), e = (Array.isArray(L) ? L : L.models).find((x: any) => x.id === 'slot_machine'), b: any = await loadGBin(e.pack), name = e.model ?? e.id, m = b.meta.models.find((x: any) => x.name === name);
    // the second picture lies beside the first on the same sheet
    const uv = b.arr.uv.slice(), seen = new Set<number>(); for (const l of m.lods) for (const q of l.prims) if (b.meta.materials[q.mat].name === 'em_screen' && !seen.has(q.baseVertex)) { seen.add(q.baseVertex); for (let i = q.baseVertex; i < q.baseVertex + q.vertexCount; i++) uv[i * 2] += UP; }
    return LOOKS.map((k, i) => Object.values(sc.loadPack(k.second ? { ...b, arr: { ...b.arr, uv } } : b, { prefix: `garza:${i}:`, only: new Set([name]), matPatch: (d: any) => {
      const n = d.name.split('/').pop().split('#')[0]; if (n === 'lacquer') d.baseColor = [...k.coat, 1]; else if (n === 'em_screen') d.emissive = k.glow.map(v => v * GLASS); else if (n === 'em_warm') d.emissive = d.emissive.map((v: number) => v * BULB);
      else if (n === 'a_games') Object.assign(d, { shading: 'emissive', emissive: k.glow.map(v => v * GLASS * .8), metalness: 0 });
    } }))[0]);
  })();
  made.set(sc, p); p.catch(() => made.delete(sc)); return p;
}
