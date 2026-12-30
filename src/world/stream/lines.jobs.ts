import { loadGBin, tryJSON } from '../../core/gbin'; import { figure } from './poles';
/** Thin things of the whole district as strokes of 16 floats: a.xyz ra | b.xyz rb | sag, kind, phase, 1 = stands in for a model far away | reference point xyz, prop number.
 *  kinds: 0 power line, 1 telecom bundle, 2 service drop, 3 chandelier rod, 4 concrete, 5 dark paint, 6 galvanised steel */
export const jobs = {
  'world.lines': async () => {
    const [g, M] = await Promise.all([loadGBin('data/stream/props.gbin', 30), tryJSON<any>('models/props_custom/manifest.json')]), man = new Map<string, any>((Array.isArray(M) ? M : M?.models ?? []).map((e: any) => [e.id, e])), a = g.arr, types: string[] = g.meta.types, out: number[] = [], T = types.map(t => figure(t, man.get(t))), C = a.cab as Float32Array; const R = [.0085, .021, .0065, .009];
    for (let i = 0; i < C.length; i += 8) { const k = C[i + 7] | 0, r = R[k] ?? .008; out.push(C[i], C[i + 2], C[i + 1], r, C[i + 3], C[i + 5], C[i + 4], r, C[i + 6], k, (i * .6180339) % 1, 0, C[i], C[i + 2], C[i + 1], -1); } const cables = out.length / 16;
    for (let i = 0; i < g.meta.count; i++) { const P = T[a.type[i]]; if (!P) continue; const c = Math.cos(a.yaw[i]), s = Math.sin(a.yaw[i]), k = a.scale[i], x = a.x[i], y = a.y[i], z = a.z[i], h = Math.max(...P.map(p => p[5])) * k; for (const p of P) out.push(x + (p[0] * c + p[2] * s) * k, y + p[1] * k, z + (-p[0] * s + p[2] * c) * k, p[3] * k, x + (p[4] * c + p[6] * s) * k, y + p[5] * k, z + (-p[4] * s + p[6] * c) * k, p[7] * k, 0, p[8], 0, 1, x, y + h / 2, z, i); }
    const f = new Float32Array(out); return { result: { f, cables }, transfer: [f.buffer] };
  }
};
