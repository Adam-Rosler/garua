// Cut flowers as they stand in the buckets of Lima's street sellers: roses, carnations, gladioli and daisies.
// Every petal is a small curved sheet. Colour and shade are stored per vertex, so a full bucket is one draw.
import type { MeshData } from '../../../gfx/scene';

type V3 = [number, number, number];
/** 0 = in the hand, 1 = across the street and on phones, 2 = far away */
export type Level = 0 | 1 | 2;

/** the same small irregularities every time */
export function dice(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number[], b: number[], t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sub = (a: number[], b: number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: number[], b: number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: number[]): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Place and direction of a flower: `y` is the way it faces. */
export interface Frame { o: V3; x: V3; y: V3; z: V3 }
export function frame(o: number[], dir: number[], spin = 0): Frame {
  const y = unit(dir), h: V3 = Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], x = unit(cross(h, y)), z = cross(x, y), c = Math.cos(spin), s = Math.sin(spin);
  return { o: [o[0], o[1], o[2]], x: [x[0] * c + z[0] * s, x[1] * c + z[1] * s, x[2] * c + z[2] * s], y, z: [z[0] * c - x[0] * s, z[1] * c - x[1] * s, z[2] * c - x[2] * s] };
}
const at = (f: Frame, p: number[]): V3 => [0, 1, 2].map(i => f.o[i] + f.x[i] * p[0] + f.y[i] * p[1] + f.z[i] * p[2]) as V3;

/** Collects sheets and tubes with a colour per vertex into one mesh. */
export class Posy {
  private pos: number[] = [];
  private nrm: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private mat: number[] = [];
  get tris() { return this.idx.length / 3; }

  /** Surface over a grid. `f` returns place, colour and how much sky reaches it (0..1). */
  sheet(nu: number, nv: number, mat: number, f: (u: number, v: number) => { p: V3; c: number[]; sky?: number }, closed = false) {
    const b = this.pos.length / 3, w = nu + 1, P: V3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = f(i / nu, j / nv);
      P.push(q.p); this.pos.push(...q.p); this.uv.push(i / nu, j / nv); this.mat.push(mat);
      // the renderer squares these
      this.col.push(...q.c.map(v => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))))), Math.round(255 * (q.sky ?? 1)));
    }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const across = (r: number) => sub(P[r * w + (i < nu ? i + 1 : closed ? 1 : nu)], P[r * w + (i ? i - 1 : closed ? nu - 1 : 0)]), along = sub(P[Math.min(nv, j + 1) * w + i], P[Math.max(0, j - 1) * w + i]);
      // a petal that starts in one point has no width there: it faces the way its next row does
      let q = across(j); if (Math.hypot(...q) < 1e-7) q = across(j ? j - 1 : 1);
      this.nrm.push(...unit(cross(along, q)));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = b + j * w + i, q = [a, a + w, a + 1, a + 1, a + w, a + w + 1];
      for (let k = 0; k < 6; k += 3) {
        const [r, s, t] = [q[k], q[k + 1], q[k + 2]].map(n => P[n - b]), n = cross(sub(s, r), sub(t, r));
        if (Math.hypot(...n) > 1e-10) this.idx.push(q[k], q[k + 1], q[k + 2]);
      }
    }
  }
  /** round bent stem through the points */
  tube(pts: V3[], r0: number, r1: number, sides: number, mat: number, c0: number[], c1 = c0, sky0 = 1, sky1 = 1) {
    const n = pts.length - 1;
    this.sheet(sides, n, mat, (u, v) => {
      const i = Math.round(v * n), d = unit(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])), f = frame(pts[i], d), a = -u * Math.PI * 2, r = r0 + (r1 - r0) * v;
      return { p: at(f, [Math.cos(a) * r, 0, Math.sin(a) * r]), c: mix(c0, c1, v), sky: sky0 + (sky1 - sky0) * v };
    }, true);
  }
  /** turned body: profile of [radius, height] */
  turn(f: Frame, prof: [number, number][], sides: number, mat: number, c: (i: number) => number[], sky: (i: number) => number = () => 1) {
    const n = prof.length - 1;
    this.sheet(sides, n, mat, (u, v) => {
      const i = Math.round(v * n), a = -u * Math.PI * 2;
      return { p: at(f, [Math.cos(a) * prof[i][0], prof[i][1], Math.sin(a) * prof[i][0]]), c: c(i), sky: sky(i) };
    }, true);
  }
  mesh(): MeshData {
    return { pos: new Float32Array(this.pos), nrm: new Float32Array(this.nrm), uv: new Float32Array(this.uv), idx: new Uint32Array(this.idx), mat: Uint16Array.from(this.mat), col: Uint8Array.from(this.col) };
  }
}

/** linear colours */
export const INK = {
  red: [0.47, 0.006, 0.016], deep: [0.15, 0.002, 0.008], pink: [0.78, 0.2, 0.3], blush: [0.86, 0.5, 0.47], white: [0.84, 0.83, 0.76], cream: [0.82, 0.72, 0.47],
  salmon: [0.83, 0.23, 0.13], magenta: [0.55, 0.025, 0.2], yellow: [0.85, 0.5, 0.02], disc: [0.62, 0.31, 0.008],
  stem: [0.085, 0.16, 0.035], leaf: [0.035, 0.1, 0.022], young: [0.14, 0.25, 0.05], grey: [0.16, 0.24, 0.16],
} satisfies Record<string, number[]>;

/** Half open florist's rose, `r` = its radius. Petals wind round the bud and roll outwards at the lip. */
export function rose(b: Posy, f: Frame, r: number, mat: number, green: number, col: number[], k: Level, rnd: () => number) {
  const H = r * 1.42, dark = mix(col, [0, 0, 0], 0.62), lip = mix(col, [1, 1, 1], 0.1);
  if (k === 2) {
    b.turn(f, [[r * 0.2, 0], [r * 0.8, H * 0.4], [r * 0.85, H * 0.8], [r * 0.3, H * 0.86]], 5, mat, i => i === 3 ? dark : col, i => [0.6, 0.85, 1, 0.8][i]);
    return;
  }
  // petals from the bud to the outside: [how far out, how many]
  const rings: [number, number][] = k ? [[0.12, 2], [0.62, 3], [1, 4]] : [[0, 2], [0.2, 3], [0.48, 4], [0.78, 5], [1, 5]];
  let spin = rnd() * 6;
  for (const [q, n] of rings) {
    const nu = k ? 2 : q < 0.3 ? 3 : 4, nv = k ? 2 : 3;
    spin += 0.7;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.2, tall = 1 + (rnd() - 0.5) * 0.1, roll = q * q * (0.85 + rnd() * 0.5), half = (q < 0.1 ? 1.75 : 1.02 - 0.1 * q) * (k ? 1.1 : 1), tip = (rnd() - 0.5) * 0.16;
      const R = r * (0.1 + 0.58 * q);
      b.sheet(nu, nv, mat, (u, v) => {
        const s = u * 2 - 1, t = v, wide = half * (0.5 + 0.5 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI * 0.62)) * (1 - 0.2 * smooth(0.72, 1, t));
        const curl = smooth(0.58, 1, t) * roll, edge = s * s;
        const rad = R * (0.3 + 0.7 * Math.sin(Math.min(1, t * 1.35) * Math.PI / 2)) + r * 0.36 * curl * (1 - 0.25 * edge) + s * r * 0.045 + edge * t * q * r * 0.07;
        const y = H * tall * (t * (1 - 0.2 * q) - 0.12 * curl * curl - (0.13 + 0.05 * q) * edge * smooth(0.45, 1, t)) + s * tip * r * t, g = a + s * wide;
        const c = mix(mix(dark, col, smooth(0.05, 0.75, t)), lip, smooth(0.8, 1, t) * (0.35 + 0.65 * q));
        return { p: at(f, [Math.cos(g) * rad, y, Math.sin(g) * rad]), c, sky: Math.min(1, 0.32 + 0.3 * q + 0.55 * t * t) };
      });
    }
  }
  // hip and sepals
  if (!k) {
    b.turn(f, [[r * 0.07, -r * 0.34], [r * 0.2, -r * 0.2], [r * 0.24, -r * 0.02], [r * 0.3, r * 0.08]], 6, green, () => INK.stem);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + spin;
      b.sheet(2, 2, green, (u, v) => { const s = (u - 0.5) * (1 - v) * r * 0.42, d = r * (0.2 + 0.5 * v), y = r * (0.02 - 0.42 * v * v + 0.1 * v); return { p: at(f, [Math.cos(a) * d - Math.sin(a) * s, y, Math.sin(a) * d + Math.cos(a) * s]), c: mix(INK.stem, INK.young, v) }; });
    }
  }
}

/** Carnation: a tight ball of fringed petals over a long green cup. */
export function carnation(b: Posy, f: Frame, r: number, mat: number, green: number, col: number[], k: Level, rnd: () => number) {
  const dark = mix(col, [0, 0, 0], 0.5), pale = mix(col, [1, 1, 1], 0.22);
  if (k === 2) { b.turn(f, [[r * 0.2, 0], [r * 0.95, r * 0.35], [r * 0.7, r * 0.8], [0.001, r * 0.95]], 5, mat, i => i ? col : dark, i => [0.6, 0.9, 1, 1][i]); return; }
  const rings: [number, number][] = k ? [[0.35, 3], [1, 5]] : [[0.1, 3], [0.36, 4], [0.66, 6], [1, 7]];
  const nu = k ? 2 : 6, nv = k ? 1 : 2;
  let spin = rnd() * 6;
  for (const [q, n] of rings) {
    spin += 0.45;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2, lean = q * 1.5 + (rnd() - 0.5) * 0.25, wave = rnd() * 6, len = r * (0.98 + rnd() * 0.12);
      b.sheet(nu, nv, mat, (u, v) => {
        const s = u * 2 - 1, j = Math.round(u * nu), notch = k ? 0 : (j % 2 ? 0.09 : -0.04) * v, d = len * (v + notch), w = r * 0.56 * v * s * (0.75 + 0.35 * q);
        const bend = lean * (0.35 + 0.65 * v), out = Math.sin(bend) * d, y = r * 0.12 + Math.cos(bend) * d * (0.92 - 0.1 * q) + Math.sin(s * 5 + wave) * r * 0.1 * v - s * s * r * 0.1 * v;
        return { p: at(f, [Math.cos(a) * out - Math.sin(a) * w, y, Math.sin(a) * out + Math.cos(a) * w]), c: mix(dark, mix(col, pale, k ? 0.2 : j % 2 ? 0.75 : 0.1), 0.2 + 0.8 * v), sky: 0.45 + 0.55 * v };
      });
    }
  }
  b.turn(f, k ? [[r * 0.12, -r * 0.7], [r * 0.3, r * 0.15]] : [[r * 0.1, -r * 0.8], [r * 0.24, -r * 0.7], [r * 0.27, -r * 0.1], [r * 0.38, r * 0.16]], k ? 3 : 7, green, () => INK.grey);
}

/** Daisy with a raised yellow heart. */
export function daisy(b: Posy, f: Frame, r: number, mat: number, green: number, col: number[], k: Level, rnd: () => number) {
  const n = k === 2 ? 0 : k ? 9 : 15, droop = 0.1 + rnd() * 0.25;
  if (k === 2) { b.turn(f, [[r, r * 0.1], [r * 0.32, r * 0.16], [0.0005, r * 0.3]], 5, mat, i => i ? INK.disc : col); return; }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.12, L = r * (0.92 + rnd() * 0.12), w = r * (k ? 0.36 : 0.19), lift = (rnd() - 0.5) * 0.14;
    b.sheet(1, k ? 1 : 2, mat, (u, v) => {
      const s = u * 2 - 1, d = r * 0.2 + (L - r * 0.2) * v, ww = w * (k ? 0.6 + 0.4 * v : [0.6, 1.05, 0.62][Math.round(v * 2)]), y = r * (0.12 + lift * v - droop * v * v * 0.8); 
      return { p: at(f, [Math.cos(a) * d - Math.sin(a) * s * ww, y, Math.sin(a) * d + Math.cos(a) * s * ww]), c: mix(mix(col, INK.young, 0.25), col, smooth(0, 0.4, v)), sky: 0.75 + 0.25 * v };
    });
  }
  b.turn(f, k ? [[r * 0.3, r * 0.1], [0.0005, r * 0.3]] : [[r * 0.29, r * 0.08], [r * 0.3, r * 0.17], [r * 0.2, r * 0.27], [0.0005, r * 0.27]], k ? 5 : 8, mat, i => mix(INK.disc, INK.yellow, i / 3), i => i ? 1 : 0.6);
  if (!k) b.turn(f, [[r * 0.06, -r * 0.14], [r * 0.24, 0], [r * 0.3, r * 0.09]], 5, green, () => INK.stem, () => 0.8);
}

/** Open funnel with six petals: one floret of a gladiolus. */
function funnel(b: Posy, f: Frame, r: number, mat: number, col: number[], k: Level, open: number, rnd: () => number) {
  const throat = mix(col, INK.cream, 0.6), rim = mix(col, [1, 1, 1], 0.12);
  if (k === 2) { b.turn(f, [[r * 0.1, 0], [r * 0.75, r * 0.95]], 3, mat, i => i ? col : throat); return; }
  const n = k ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2, inner = i % 2, o = open * (inner ? 0.85 : 1) * (0.9 + rnd() * 0.2);
    b.sheet(2, k ? 1 : 3, mat, (u, v) => {
      const s = u * 2 - 1, w = (k ? 0.95 : 0.62) * r * Math.sin(Math.min(1, v * 0.86 + 0.09) * Math.PI) ** 0.75, d = r * (0.07 + 0.95 * o * v * v), y = r * (1.15 * v - 0.42 * o * v * v * v - 0.1 * s * s * v) + (inner ? r * 0.02 : 0), wave = k ? 0 : Math.sin(s * 3 + v * 7 + i) * r * 0.05 * v;
      return { p: at(f, [Math.cos(a) * d - Math.sin(a) * s * w, y + wave, Math.sin(a) * d + Math.cos(a) * s * w]), c: mix(throat, mix(col, rim, Math.abs(s) * 0.8), smooth(0.05, 0.6, v)), sky: 0.5 + 0.5 * v };
    });
  }
}
/** Flower spike: open below, buds with coloured tips above. All florets look the same way, as in life. */
export function gladiolus(b: Posy, P: (t: number) => V3, face: number, mat: number, green: number, col: number[], k: Level, rnd: () => number) {
  const n = k === 2 ? 4 : k ? 7 : 13;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), o = P(0.45 + 0.55 * t), side = i % 2 ? 1 : -1, up = 0.35 + 1.5 * t, g = face + side * 0.55, dir: V3 = [Math.sin(g), up, Math.cos(g)], size = 0.048 * (1 - 0.35 * t), f = frame(o, dir, rnd());
    if (t < 0.62) funnel(b, f, size, mat, col, k, 1.05 - 0.75 * t, rnd);
    else if (k < 2) b.turn(f, [[0.002, 0], [0.0085 * (1.5 - t), 0.014], [0.0005, 0.044 * (1.6 - t)]], k ? 3 : 5, green, j => j === 2 ? col : mix(INK.young, col, 0.75 * (1 - t)));
    if (!k) b.sheet(2, 2, green, (u, v) => { const s = (u - 0.5) * 0.02 * (1 - v * v); return { p: at(f, [s, v * 0.034, -0.006 - 0.002 * v + Math.abs(u - 0.5) * 0.012]), c: mix(INK.stem, INK.young, v) }; });
  }
}

/** Leaf folded along its rib, `w` = half its width. */
export function leaf(b: Posy, o: V3, dir: V3, L: number, w: number, green: number, col: number[], k: Level, sag = 0.3, sky = 1) {
  const f = frame(o, dir);
  b.sheet(2, k ? 1 : 3, green, (u, v) => {
    const s = u * 2 - 1, W = k ? w * (v ? 0.15 : 0.8) : w * [0.12, 0.95, 0.75, 0.02][Math.round(v * 3)], p = at(f, [s * W, L * v, Math.abs(s) * W * 0.35]);
    p[1] -= sag * L * v * v;
    return { p, c: mix(col, INK.young, 0.35 * v + (s ? 0 : 0.2)), sky };
  });
}
/** Spray of three leaflets, as on a rose stem. */
export function spray(b: Posy, o: V3, a: number, L: number, green: number, k: Level, rnd: () => number, sky = 1) {
  const d: V3 = [Math.cos(a), 0.55, Math.sin(a)], u = unit(d), e: V3 = [o[0] + u[0] * L * 0.5, o[1] + u[1] * L * 0.5, o[2] + u[2] * L * 0.5];
  leaf(b, e, d, L * 0.8, L * 0.24, green, INK.leaf, k, 0.45, sky);
  if (k) return;
  b.tube([o, e], 0.0011, 0.0009, 3, green, INK.stem);
  for (const s of [-1, 1]) { const g = a + s * (1 + rnd() * 0.3), m: V3 = [o[0] + u[0] * L * 0.34, o[1] + u[1] * L * 0.34, o[2] + u[2] * L * 0.34]; leaf(b, m, [Math.cos(g), 0.4, Math.sin(g)], L * 0.58, L * 0.18, green, INK.leaf, k, 0.4, sky); }
}
