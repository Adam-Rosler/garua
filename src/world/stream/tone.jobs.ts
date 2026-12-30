import { loadGBin } from '../../core/gbin'; import { NTX, TX0, TZ0 } from './grid'; import { TNX, TNZ } from './tint';
/** measured ground colours, unpacked: four planes and the same as pixels, plant cover, metres along the cliff, height on it + cover, tiles with cliffs (tx tz …) */
export interface ToneData { t: Uint8Array[]; px: Uint8Array; c: Uint8Array; along: Float32Array; rc: Uint8Array; cliffs: number[] }
export const jobs = {
  'world.tone': async (): Promise<{ result: ToneData; transfer: Transferable[] }> => {
    const g = await loadGBin('data/stream/tone.gbin', 42), M = g.meta; if (M.v !== 3 || M.nx !== TNX || M.nz !== TNZ) throw new Error('tone.gbin has another layout'); const D = g.arr.t as Uint8Array, n = TNX * TNZ, px = new Uint8Array(n * 4), t: Uint8Array[] = [];
    for (let k = 0; k < 4; k++) { const v = new Uint8Array(n), o = k * n; for (let z = 0, i = 0; z < TNZ; z++) for (let x = 0; x < TNX; x++, i++) v[i] = D[o + i] + (x ? v[i - 1] : 0) + (z ? v[i - TNX] : 0) - (x && z ? v[i - TNX - 1] : 0); for (let i = 0; i < n; i++) { v[i] = v[i] * 4 + 2; px[i * 4 + k] = v[i]; } t.push(v); }
    const c = (g.arr.c as Uint8Array).slice(), s = g.arr.s as Uint16Array, r = g.arr.r as Uint8Array, SX = TNX / 2, SZ = TNZ / 2, along = new Float32Array(SX * SZ), rc = new Uint8Array(SX * SZ * 2), box = new Map<number, number>();
    for (let j = 0, i = 0; j < SZ; j++) for (let k = 0; k < SX; k++, i++) { along[i] = s[i] / 8; rc[i * 2] = r[i]; const a = j * 2 * TNX + k * 2; rc[i * 2 + 1] = (c[a] + c[a + 1] + c[a + TNX] + c[a + TNX + 1]) / 4; if (s[i]) { const q = (j / 16 | 0) * NTX + (k / 16 | 0); box.set(q, (box.get(q) ?? 0) + 1); } }
    const cliffs: number[] = []; for (const [q, m] of box) if (m > 3) cliffs.push(q % NTX + TX0, Math.floor(q / NTX) + TZ0); return { result: { t, px, c, along, rc, cliffs }, transfer: [...t.map(v => v.buffer as ArrayBuffer), px.buffer, c.buffer as ArrayBuffer, along.buffer, rc.buffer] };
  },
};
