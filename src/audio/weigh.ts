/** Loudness as the ear has it (K-weighting of ITU-R BS.1770, 48 kHz): bass counts less, 2 kHz and up counts more. One object per file, frames in order; the energy is added to windows of `W` frames. */
export class Weigh {
  private a = 0; private b = 0; private c = 0; private d = 0;
  /** x[i0…i1), of which x[0] is frame `at` of the file */
  add(x: Float32Array, i0: number, i1: number, at: number, e: Float32Array, W: number) {
    let { a, b, c, d } = this; for (let i = i0; i < i1; i++) { const v = x[i], y = 1.53512486 * v + a; a = -2.69169619 * v + 1.69065929 * y + b; b = 1.19839281 * v - .73248077 * y; const z = y + c; c = -2 * y + 1.99004745 * z + d; d = y - .99007225 * z; e[(at + i) / W | 0] += z * z; }
    const q = (v: number) => Math.abs(v) < 1e-12 ? 0 : v; this.a = q(a); this.b = q(b); this.c = q(c); this.d = q(d);
  }
}
/** loudest two windows in a row as amplitude, 20 lg of it is about LUFS */ export const loudest = (e: Float32Array, W: number) => { let m = 0; for (let i = 0; i + 1 < e.length; i++) m = Math.max(m, e[i] + e[i + 1]); return Math.sqrt(m / (2 * W)); };
