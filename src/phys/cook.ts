// Builds collision shapes off the main thread. Import this from your own *.jobs.ts to ship ready-to-use collision together with your render mesh:
//   const col = await cookMesh(pos, idx, { surface });          // in the worker
//   return { result: { mesh, col }, transfer: [...packedTransfer(mesh), ...cookTransfer(col)] };
//   ctx.physics.addCooked(col, { origin, user })                // on the main thread, ~0.05 ms
// Also runs in Node (offline baking); the bytes belong to this Jolt build: `cookVersion` must match, addCooked checks it.
import initCook from './wasm/cook.js';
import wasmUrl from './wasm/cook.wasm?url';
import { arrivedURL } from '../core/again';
import { encode, words, type ShapeX } from './shapes';

export const cookVersion = 1;
export interface Cooked { v: number; bin: Uint8Array; /** number of source triangles; 0 for convex shapes */ tris: number; surface?: number; sub?: Uint32Array | null }
let mod: Promise<any> | null = null;
const boot = () => mod ??= arrivedURL(wasmUrl).then(at => (initCook as any)({ locateFile: () => at })).then((m: any) => { m._c_init(); return m; });

/** writes positions, whole triangles and per triangle surfaces at byte p (needs nv·12 + nt·13 bytes). Lists that do not end with a full triangle would run over the end of the block */
export function putMesh(H: { HEAPF32: Float32Array; HEAPU32: Uint32Array; HEAPU8: Uint8Array }, p: number, pos: ArrayLike<number>, idx: ArrayLike<number>, surf: Uint8Array | null) {
  const nv = Math.floor(pos.length / 3), nt = Math.floor(idx.length / 3), cut = (a: ArrayLike<number>, n: number) => a.length === n ? a : Array.prototype.slice.call(a, 0, n) as number[]; H.HEAPF32.set(cut(pos, nv * 3), p >> 2); H.HEAPU32.set(cut(idx, nt * 3), (p >> 2) + nv * 3);
  if (surf) { const q = p + nv * 12 + nt * 12; if (surf.length < nt) H.HEAPU8.fill(0, q, q + nt); H.HEAPU8.set(surf.length <= nt ? surf : surf.subarray(0, nt), q); }
}
/** triangles counter-clockwise seen from outside, in metres. Returns null when nothing solid is left (empty or degenerate input) */
export async function cookMesh(pos: Float32Array | ArrayLike<number>, idx: Uint32Array | Uint16Array | ArrayLike<number>, o: { surface?: number | Uint8Array; sub?: Uint32Array | null; fast?: boolean } = {}): Promise<Cooked | null> {
  const M = await boot(), nv = Math.floor(pos.length / 3), nt = Math.floor(idx.length / 3); if (!nt) return null;
  const per = typeof o.surface === 'object' ? o.surface : null, p = M._c_malloc(nv * 12 + nt * 13); putMesh(M, p, pos, idx, per);
  const n = M._c_mesh(p, nv, p + nv * 12, nt, per ? p + nv * 12 + nt * 12 : 0, o.fast ? 0 : 1); M._c_free(p); if (!n) return null; const q = M._c_out();
  return { v: cookVersion, bin: M.HEAPU8.slice(q, q + n), tris: nt, surface: per ? undefined : o.surface as number | undefined, sub: o.sub ?? null };
}
/** convex pieces, compounds (pre-fractured props, furniture): shape → bytes */
export async function cookShape(s: ShapeX): Promise<Cooked | null> {
  const M = await boot(), n = words(s), p = M._c_malloc(n * 4); encode(s, M.HEAPF32, M.HEAPU32, p >> 2); const k = M._c_shape(p); M._c_free(p); if (!k) return null; const q = M._c_out(); return { v: cookVersion, bin: M.HEAPU8.slice(q, q + k), tris: 0 };
}
export const cookTransfer = (...c: (Cooked | null | undefined)[]): Transferable[] => { const t: Transferable[] = []; for (const k of c) if (k) { t.push(k.bin.buffer as ArrayBuffer); if (k.sub && k.sub.byteLength === k.sub.buffer.byteLength) t.push(k.sub.buffer as ArrayBuffer); } return t; };
