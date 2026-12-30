// Worker side of the destruction system (names 'destruct.*').
import { PS } from '../core/types';
import { packMeshes, packedTransfer, type PackedMesh } from '../gfx/pack';
import type { Cooked } from '../phys/cook';
import { packSkin, skinTransfer, type SkinMesh, type Poly } from './geom';
import { Wall, type PanelDef, type WallState } from './wall';
import { glass, type GlassJob } from './glassgeo';
import { packInfo, propFracture, type Fam, type PackInfo, type PropJob, type PropPane, type PartFrag } from './propgeo';
import type { Fall, FallJob } from './fall';
import { batch, dress, fragments, litter, type Blow, type Frag, type LightIn, type FragOpt } from './wallgeo';
import type { CliffJob, CliffRaw, Stage, Tris } from './cliffgeo';
import { joinery, type LeafJob } from './leafgeo';

export interface FragOut { com: number[]; pts: Float32Array; mass: number; r: number; kind: Frag['kind']; surface: number; shape?: Cooked | null; tag?: number; hulls?: Float32Array[] }
export interface FragBatch { skin: SkinMesh; frags: FragOut[] }
export interface WallJob { def: PanelDef; state: WallState; core: number[]; fin: number[]; blow: Blow | null; light: LightIn; frag?: FragOpt; /** handfuls of crumbs */ litter?: number; /** skip the dressing (panel falls as a whole) */ bare?: boolean; /** build the physics hulls here */ cook?: boolean }
export interface WallOut { holes: Poly[]; mesh: PackedMesh | null; col: { pos: Float32Array; idx: Uint32Array } | null; batches: FragBatch[]; /** shards and crumbs without bodies */ litter: FragBatch | null; lost: number; ms: number }

const surfaceOf = (k: Frag['kind'], core: string) => k === 'plate' || k === 'board' ? PS.plaster : k === 'plank' ? PS.wood : k === 'sheet' ? PS.metal : core === 'adobe' || core === 'quincha' ? PS.adobe : core === 'brick' || core === 'pandereta' ? PS.brick : PS.concrete;
/** at most 250 joints per batch; pieces sorted by size inside each batch, far away only the first ones are drawn (not with `all`) */
export async function toBatches(list: Frag[], surface: (f: Frag) => number, cook = false, per = 240, all = false): Promise<FragBatch[]> {
  const out: FragBatch[] = [], C = cook ? await import('../phys/cook') : null;
  for (let i = 0; i < list.length; i += per) {
    const L = list.slice(i, i + per), n = L.length, frags: FragOut[] = [];
    for (const f of L) { const hulls = (f as any).hulls as Float32Array[] | undefined, shape = C ? await C.cookShape((hulls ? { type: 'compound', parts: hulls.map(h => ({ shape: { type: 'hull', pts: h.map(v => v * .98) }, pos: [0, 0, 0] })) } : { type: 'hull', pts: f.pts.map(v => v * .965) }) as any) : undefined; frags.push({ com: f.com, pts: f.pts, mass: f.mass, r: f.r, kind: f.kind, surface: surface(f), shape, tag: f.tag, hulls }); }
    out.push({ skin: packSkin(batch(L), all ? [n, n, n] : [n, Math.ceil(n * .7), Math.ceil(n * .35)]), frags });
  }
  return out;
}
export const batchTransfer = (b: FragBatch[]) => b.flatMap(x => [...skinTransfer(x.skin), ...x.frags.flatMap(f => f.shape ? [f.pts.buffer as ArrayBuffer, f.shape.bin.buffer as ArrayBuffer] : [f.pts.buffer as ArrayBuffer])]);

export interface GlassOut { still: PackedMesh | null; falling: FragBatch[]; dust: FragBatch[]; ms: number }

export interface LeafOut { batches: FragBatch[]; /** what stays in the wall */ kept: PackedMesh | null; col: { pos: Float32Array; idx: Uint32Array } | null; ms: number }

export interface PropOut { parts: FragBatch | null; dust: FragBatch | null; /** family of every part */ fam: Fam[]; /** part a crumb comes from */ from: number[]; links: Float32Array; ground: number[]; panes: PropPane[]; bytes: number; ms: number }

/** Fall without its raw pieces; what is thrown out of the dust comes as batches with their own start time */
export interface FallOut extends Omit<Fall, 'list' | 'spill'> { batches: FragBatch[]; spill: { t: number; batch: FragBatch; vel: Float32Array }[]; pieces: number; ms: number }

export interface CliffStage extends Stage { /** rafts first … first + rafts, then the stones: 240 pieces per batch */ raftB: FragBatch[]; stoneB: FragBatch[] }
export interface CliffOut extends Omit<CliffRaw, 'list' | 'stages'> { stages: CliffStage[]; pieces: number }
/** every buffer inside a result, once */
const buffers = (r: any): ArrayBuffer[] => { const o = new Set<ArrayBuffer>(), seen = new Set<any>(), w = (x: any) => { if (!x || typeof x !== 'object' || seen.has(x)) return; seen.add(x); if (ArrayBuffer.isView(x)) { o.add(x.buffer as ArrayBuffer); return; } for (const k in x) w(x[k]); }; w(r); return [...o]; };

export const jobs = {
  /** the whole fall of the cliff at Parque Marea, worked out ahead of time (10 … 25 s) */
  'destruct.cliff': async (a: CliffJob): Promise<{ result: CliffOut; transfer: Transferable[] }> => { const { cliff } = await import('./cliffgeo'), { list, stages, ...r } = await cliff(a), t0 = performance.now(), S: CliffStage[] = []; let k = 0; for (const s of stages) k += s.rafts; for (const s of stages) { const raftB = await toBatches(list.slice(s.first, s.first + s.rafts), f => f.vol > 0 ? PS.soil : PS.concrete, true, 240, true), stoneB = await toBatches(list.slice(k, k + s.stones), () => PS.stone, true, 240, true); k += s.stones; S.push({ ...s, raftB, stoneB }); } r.ms.batches = performance.now() - t0; const o: CliffOut = { ...r, stages: S, pieces: list.length }; return { result: o, transfer: buffers(o) }; },
  'destruct.cliffTile': async (a: { ox: number; oz: number; pos: Float32Array; idx: Uint32Array; ps: Uint8Array; ts: Uint8Array; list: Uint32Array; add: Tris[] }) => { const { mergeTile } = await import('./cliffgeo'), r = mergeTile(a); return { result: r, transfer: buffers(r) }; },
  'destruct.fall': async (a: FallJob): Promise<{ result: FallOut | null; transfer?: Transferable[] }> => {
    const t0 = performance.now(), { fall } = await import('./fall'), f = await fall(a); if (!f) return { result: null }; const { list, spill, ...rest } = f, batches = await toBatches(list, p => p.kind === 'slab' ? PS.concrete : PS.brick, false, 240, true), S: FallOut['spill'] = []; for (const q of spill) for (const batch of await toBatches(q.list, p => p.kind === 'brick' ? PS.brick : PS.concrete, true)) S.push({ t: q.t, batch, vel: q.vel });
    const packed = [f.mound, f.bits, f.crumbs, f.stump].filter(Boolean).flatMap(m => packedTransfer(m!)), cooked = [f.col, f.heap].filter(Boolean).map(c => c!.bin.buffer as ArrayBuffer);
    return { result: { ...rest, batches, spill: S, pieces: list.length, ms: performance.now() - t0 }, transfer: [...batchTransfer(batches), ...S.flatMap(q => batchTransfer([q.batch])), f.keys.buffer as ArrayBuffer, ...packed, ...cooked] };
  },
  'destruct.pack': async (a: { path: string }): Promise<{ result: PackInfo }> => ({ result: await packInfo(a.path) }),
  'destruct.prop': async (a: PropJob): Promise<{ result: PropOut; transfer: Transferable[] }> => {
    const t0 = performance.now(), G = (globalThis as any).__GMATS; if (G && a.cls) a.ids.forEach((id, i) => { if (id) G.cls[id] = a.cls![i]; }); const f = await propFracture(a), P = await toBatches(f.list, p => (p as PartFrag).surface, a.cook), D = await toBatches(f.dust.slice(0, 240), p => (p as PartFrag).surface, a.rec.mode === 'pole' && a.cook); const parts = P[0] ?? null, dust = D[0] ?? null; let bytes = 0; for (const b of [parts, dust]) if (b) for (const s of b.skin.parts) bytes += s.verts.byteLength + s.skin.byteLength + s.idx.byteLength;
    return { result: { parts, dust, fam: f.list.map(p => p.fam), from: f.dust.map(p => p.parent ?? 0), links: new Float32Array(f.links), ground: f.ground, panes: f.panes, bytes, ms: performance.now() - t0 }, transfer: batchTransfer([...P, ...D]) };
  },
  /** doors, shutters, gates, frames */
  'destruct.leaf': async (a: LeafJob): Promise<{ result: LeafOut; transfer: Transferable[] }> => {
    const t0 = performance.now(), r = joinery(a), batches = await toBatches(r.list, f => f.kind === 'plank' ? PS.wood : PS.metal, a.cook), kept = r.kept.ni ? packMeshes(r.kept.meshes()) : null, col = r.col.idx.length ? { pos: new Float32Array(r.col.pos), idx: new Uint32Array(r.col.idx) } : null;
    return { result: { batches, kept, col, ms: performance.now() - t0 }, transfer: [...batchTransfer(batches), ...(kept ? packedTransfer(kept) : []), ...(col ? [col.pos.buffer as ArrayBuffer, col.idx.buffer as ArrayBuffer] : [])] };
  },
  'destruct.glass': async (a: GlassJob): Promise<{ result: GlassOut; transfer: Transferable[] }> => {
    const t0 = performance.now(), g = glass(a), still = g.still.ni ? packMeshes(g.still.meshes()) : null; g.falling.sort((p, q) => q.r - p.r); g.dust.sort((p, q) => q.r - p.r); const falling = await toBatches(g.falling, () => PS.glass, a.cook), dust = await toBatches(g.dust, () => PS.glass, false);
    return { result: { still, falling, dust, ms: performance.now() - t0 }, transfer: [...batchTransfer(falling), ...batchTransfer(dust), ...(still ? packedTransfer(still) : [])] };
  },
  'destruct.wall': async (a: WallJob): Promise<{ result: WallOut; transfer: Transferable[] }> => {
    const t0 = performance.now(), w = new Wall(a.def, a.state), D = a.bare ? null : dress(w, a.light, a.blow), holes = D ? D.holes : w.holes();
    const mesh = D && D.b.ni ? packMeshes(D.b.meshes()) : null, col = D && D.col.idx.length ? { pos: new Float32Array(D.col.pos), idx: new Uint32Array(D.col.idx) } : null;
    const F = a.frag && a.blow && (a.core.length || a.fin.length) ? fragments(w, a.core, a.fin, a.blow, a.frag) : { list: [], lost: 0 }, batches = await toBatches(F.list, f => surfaceOf(f.kind, a.def.core), a.cook), L = a.litter && a.blow ? (await toBatches(litter(w, a.core, a.fin, a.blow, a.litter), () => PS.gravel))[0] ?? null : null;
    const transfer: Transferable[] = batchTransfer(L ? [...batches, L] : batches); if (mesh) transfer.push(...packedTransfer(mesh)); if (col) transfer.push(col.pos.buffer as ArrayBuffer, col.idx.buffer as ArrayBuffer);
    return { result: { holes, mesh, col, batches, litter: L, lost: F.lost, ms: performance.now() - t0 }, transfer };
  },
};
