// Worker side of the near façades: geometry, prop/sign/light lists and ready-cooked collision of one building.
import { cookMesh, cookTransfer, type Cooked } from '../../phys/cook';
import { packedTransfer } from '../../gfx/pack';
import { buildNear, type Damage, type NearOut } from './near';
import type { LeafBox } from './ncol';
import { KERB } from './site';
import { paintAd } from './adart'; import { loadFonts } from './signs';
/** height samples around the building, cut from the terrain grid */ export interface Patch { x0: number; z0: number; step: number; nx: number; nz: number; scale: number; offset: number; h: Uint16Array }
export interface NearArgs { rec: any; H: Patch; damage?: Record<string, Damage>; thin?: number; /** collision wanted */ solid?: boolean }
export interface NearMsg extends Omit<NearOut, 'col' | 'plan'> { /** the plan the façade was built from, without its record: saves the main thread from working it out again */ plan?: NearOut['plan']; solid: Cooked | null; glass: Cooked | null; leaves: LeafBox[]; trunks: { c: number[]; r: number; h: number }[] }
export const patchFn = (P: Patch) => (x: number, z: number) => { let fx = (x - P.x0) / P.step, fz = (z - P.z0) / P.step; fx = fx < 0 ? 0 : fx > P.nx - 1.001 ? P.nx - 1.001 : fx; fz = fz < 0 ? 0 : fz > P.nz - 1.001 ? P.nz - 1.001 : fz; const ix = fx | 0, iz = fz | 0, h = P.h, o = iz * P.nx + ix; fx -= ix; fz -= iz; const a = h[o], b = h[o + 1], c = h[o + P.nx], d = h[o + P.nx + 1]; return (a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz) * P.scale + P.offset + KERB; };
export const jobs = {
  /** the picture of a board or banner, w × h pixels */ 'bld.ad': async (a: { art: number; seed: number; w: number; h: number }) => { if (!(globalThis as any).fonts) return { result: null }; await loadFonts(); const c = new OffscreenCanvas(a.w, a.h); paintAd(c.getContext('2d')!, a.w, a.h, a.art, a.seed); const b = c.transferToImageBitmap(); return { result: b, transfer: [b] }; },
  'bld.near': async (a: NearArgs) => { const t0 = performance.now(); const { col, plan, ...N } = buildNear(a.rec, patchFn(a.H), a.damage ?? {}, a.thin ?? 0, true); const cook = (m: typeof col.solid) => m.idx.length ? cookMesh(Float32Array.from(m.pos), Uint32Array.from(m.idx), { surface: Uint8Array.from(m.sf), sub: Uint32Array.from(m.sub) }) : null; const solid = a.solid === false ? null : await cook(col.solid), glass = a.solid === false ? null : await cook(col.glass); const r: NearMsg = { ...N, plan: { ...plan, rec: null }, solid, glass, leaves: col.leaves, trunks: col.trunks, ms: performance.now() - t0 }; return { result: r, transfer: [...N.parts.flatMap(p => packedTransfer(p.mesh)), ...cookTransfer(solid, glass)] }; } };
