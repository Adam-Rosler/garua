import { loadGBin } from '../../core/gbin'; import { packMeshes, packedTransfer, type PackedMesh } from '../../gfx/pack'; import { mat } from '../mats';
/** Terrain and coast outside the play area (tools/world/horizon.py) as ready render chunks, nearest ring first. */
export const jobs = {
  'world.horizon': async () => {
    const g = await loadGBin('data/stream/horizon.gbin', 5), A = g.arr, out: { pack: PackedMesh; o: number[]; ring: number }[] = [], tr: Transferable[] = []; const C = g.meta.chunks as any[]; for (const c of C) { const a = c.v0, n = c.vn; const m = { pos: A.pos.subarray(a * 3, (a + n) * 3) as Float32Array, nrm: A.nrm.subarray(a * 4, (a + n) * 4) as Int8Array, uv: A.uv.subarray(a * 2, (a + n) * 2) as Float32Array, idx: A.idx.slice(c.i0, c.i0 + c.in) as Uint32Array, mat: mat(c.mat) }; const pack = packMeshes([{ cls: 'opaque', m }]); out.push({ pack, o: c.o, ring: c.ring }); tr.push(...packedTransfer(pack)); }
    return { result: out, transfer: tr };
  },
};
