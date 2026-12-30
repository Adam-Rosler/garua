import type { MeshData } from '../../gfx/pack';
/** The far copies of the landmarks are reduced so strongly that their points keep the direction of details that are gone:
 *  light then falls on a wall as if it looked into the ground, and the place stands there as a black block. A part of the
 *  faces is also wound inwards and leaves holes. Both are repaired when the copy is loaded. */
const CREASE = Math.cos(38 * Math.PI / 180), GOOD = .9;
/** how well the stored directions agree with the faces: 1 = all of them, weighted by area */
export function agreement(m: MeshData): number {
  const P = m.pos, N = m.nrm!, I = m.idx!; let s = 0, w = 0;
  for (let t = 0; t < I.length; t += 3) {
    const f = face(P, I[t], I[t + 1], I[t + 2]); if (!f) continue;
    for (let k = 0; k < 3; k++) { const v = I[t + k] * 4, l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; s += (N[v] * f[0] + N[v + 1] * f[1] + N[v + 2] * f[2]) / l * f[3]; }
    w += f[3] * 3;
  }
  return w ? s / w : 1;
}
/** direction and double area */
function face(P: ArrayLike<number>, a: number, b: number, c: number): [number, number, number, number] | null {
  a *= 3; b *= 3; c *= 3; const x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2];
  const x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2, l = Math.hypot(x, y, z); return l > 1e-9 ? [x / l, y / l, z / l, l] : null;
}
/** the same shell with directions that follow its own faces (hard edges stay hard) and with both sides drawn. A shell that is fine stays as it is */
export function mendShell(m: MeshData): MeshData {
  if (agreement(m) >= GOOD) return m;
  const P = m.pos, I = m.idx!, nv = P.length / 3, spot = new Uint32Array(nv), at = new Map<string, number>();
  for (let i = 0; i < nv; i++) { const k = Math.round(P[i * 3] * 100) + '_' + Math.round(P[i * 3 + 1] * 100) + '_' + Math.round(P[i * 3 + 2] * 100); let s = at.get(k); if (s === undefined) at.set(k, s = at.size); spot[i] = s; }
  const F: [number, number, number, number][] = [], T: number[] = [], round: number[][] = Array.from({ length: at.size }, () => []);
  for (let t = 0; t < I.length; t += 3) { const f = face(P, I[t], I[t + 1], I[t + 2]); if (!f) continue; for (let k = 0; k < 3; k++) round[spot[I[t + k]]].push(F.length); F.push(f); T.push(t); }
  const src: number[] = [], nrm: number[] = [], idx: number[] = [], back: number[] = [], seen = new Map<string, number>();
  const put = (v: number, x: number, y: number, z: number) => { const k = v + '_' + x + '_' + y + '_' + z; let o = seen.get(k); if (o === undefined) { seen.set(k, o = src.length); src.push(v); nrm.push(x, y, z, 127); } return o; };
  for (let i = 0; i < F.length; i++) {
    const f = F[i], a: number[] = [], b: number[] = [];
    for (let k = 0; k < 3; k++) {
      const v = I[T[i] + k]; let x = 0, y = 0, z = 0;
      for (const j of round[spot[v]]) { const g = F[j]; if (f[0] * g[0] + f[1] * g[1] + f[2] * g[2] < CREASE) continue; x += g[0] * g[3]; y += g[1] * g[3]; z += g[2] * g[3]; }
      const l = Math.hypot(x, y, z) || 1, q = (c: number) => Math.round(c / l * 127) + 0; x = q(x); y = q(y); z = q(z); a.push(put(v, x, y, z)); b.push(put(v, -x + 0, -y + 0, -z + 0));
    }
    idx.push(a[0], a[1], a[2]); back.push(b[0], b[2], b[1]);
  }
  const n = src.length, pick = <A extends Float32Array | Uint8Array | Uint16Array>(q: A, w: number): A => { const o = new (q.constructor as any)(n * w) as A; for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) o[i * w + c] = q[src[i] * w + c]; return o; };
  return { ...m, pos: pick(m.pos as Float32Array, 3), nrm: new Int8Array(nrm), uv: pick(m.uv as Float32Array, 2), idx: new Uint32Array(idx.concat(back)), mat: pick(m.mat as Uint16Array, 1), col: pick(m.col as Uint8Array, 4) };
}
