// Rolls over the shoulder on a floor that is really there. The capture rolls on a soft mat and with other proportions: on our bodies the crown went 13 cm into the ground, the back passed 17 cm above it and the unbent toes stuck in it.
// The clip is put right once for each body build, when it is first used: chin to the chest while upside down, the lowest part of the body on the ground, toes flat. While it plays this costs nothing.
import { Clip, normalisePose, type ClipLib } from './clips'; import { J, SK, fk, type SkelClass } from './skel'; import { ik2 } from './pose'; import { qMulInvA, qRot, type F32 } from './qmath';
/** parts that can bear on the ground, ellipsoids in the frame of the joint (X along the bone, Y forward): centre, half sizes. Fitted to the skinned bodies (tests/actors/motion/roll.js checks them against the vertices) */
const box = (j: number, x0: number, x1: number, y0: number, y1: number, z: number) => [j, (x0 + x1) / 2, (y0 + y1) / 2, 0, (x1 - x0) / 2, (y1 - y0) / 2, z];
const limbs = (r: number) => [[J.upperarm_l, J.forearm_l, J.hand_l, J.thigh_l, J.calf_l], [J.upperarm_r, J.forearm_r, J.hand_r, J.thigh_r, J.calf_r]].flatMap(([a, b, c, d, e]) => [box(a, -.02, .28, -.055 - r, .06, .055 + r), box(b, 0, .25, -.05 - r, .045, .045 + r), box(c, 0, .18, -.025, .045, .055), box(d, .02, .44, -.12, .11, .095), box(e, 0, .41, -.085 - r, .075, .06 + r)]);
const PARTS: Record<string, number[][]> = {
  f: [box(J.pelvis, -.11, .13, -.15, .11, .17), box(J.spine1, -.03, .11, -.13, .11, .145), box(J.spine2, -.03, .16, -.14, .11, .15), box(J.spine3, .02, .23, -.15, .1, .16), box(J.head, -.03, .22, -.15, .12, .08), box(J.clavicle_l, .01, .13, -.05, .09, .065), box(J.clavicle_r, .01, .13, -.05, .09, .065), ...limbs(0)],
  m: [box(J.pelvis, -.13, .11, -.135, .15, .19), box(J.spine1, -.03, .15, -.13, .16, .18), box(J.spine2, 0, .16, -.12, .16, .18), box(J.spine3, 0, .27, -.12, .155, .15), box(J.head, -.03, .235, -.125, .13, .1), box(J.clavicle_l, .04, .16, -.1, .09, .08), box(J.clavicle_r, .04, .16, -.1, .09, .08), ...limbs(.015)],
};
/** a knot of hair and a hood behind the head */ const BUN: Record<string, number[][]> = { maca: [box(J.head, 0, .2, -.2, .12, .08), box(J.spine3, .02, .23, -.185, .1, .16)] };
const V = new Float32Array(3), Q = new Float32Array(88), L = new Float32Array(66), WP = new Float32Array(66), WQ = new Float32Array(88), FQ = new Float32Array(4), I = 1 / 32767;
/** lowest point of an ellipsoid in model space */
const under = (e: number[], wp: F32, wq: F32) => { const j = e[0], q = j * 4, x = wq[q], y = wq[q + 1], z = wq[q + 2], w = wq[q + 3], a = 2 * (x * y + w * z), b = 1 - 2 * (x * x + z * z), c = 2 * (y * z - w * x); return wp[j * 3 + 1] + a * e[1] + b * e[2] + c * e[3] - Math.hypot(a * e[4], b * e[5], c * e[6]); };
/** turns joint j about its own Z axis (bends it forward) */
const bend = (q: F32, i: number, a: number) => { const s = Math.sin(a / 2), c = Math.cos(a / 2), x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3]; q[i] = x * c + y * s; q[i + 1] = y * c - x * s; q[i + 2] = z * c + w * s; q[i + 3] = w * c - z * s; };
const soft = (A: Float32Array, n: number) => { for (let k = 0; k < n; k++) { let p = A[0]; for (let i = 0; i < A.length; i++) { const v = A[i], x = A[Math.min(A.length - 1, i + 1)]; A[i] = (p + 2 * v + x) / 4; p = v; } } };
const done = new Map<Clip, Record<string, Clip>>();
/** the clip for bodies of this build: rolls come back repaired, everything else as it is. The clip has to be open */
export function grounded(lib: ClipLib, c: Clip, cls: SkelClass, model = ''): Clip {
  if (!c.tags.has('roll') || !c.R) return c; let D = done.get(c); if (!D) done.set(c, D = {}); const bun = BUN[model], key = bun ? model : cls.name, old = D[key]; if (old) return old;
  const o: Clip = D[key] = Object.assign(new Clip(), c), N = c.frames, nj = c.nj, R = o.R = c.R.slice(), P = o.P = c.P.slice(), pk = cls.pelvisH / SK.classes[c.cls].pelvisH, E = bun ? PARTS[cls.sex].map(e => bun.find(b => b[0] === e[0]) ?? e) : PARTS[cls.sex], H = E.findIndex(e => e[0] === J.head), tuck = new Float32Array(N), dy = new Float32Array(N); let up = 0;
  const pose = (f: number, a: number) => { Q.fill(0); for (let i = 0; i < 88; i++) Q[i] = R[f * nj * 4 + i] * I; normalisePose(Q, 22, cls.r); if (a > 0) { bend(Q, J.neck * 4, a * .45); bend(Q, J.head * 4, a * .55); } L.set(cls.t.subarray(0, 66)); L[0] = P[f * 3] * pk; L[1] = P[f * 3 + 1] * pk; L[2] = P[f * 3 + 2] * pk; fk(Q, L, WP, WQ, 22); };
  const body = (skip = -1) => { let y = 9; for (let i = 0; i < E.length; i++) if (i !== skip) y = Math.min(y, under(E[i], WP, WQ)); for (const [F, T] of [[J.foot_l, J.toe_l], [J.foot_r, J.toe_r]]) { qRot(V, 0, WQ, F * 4, cls.heel[0], cls.heel[1], cls.heel[2]); y = Math.min(y, WP[T * 3 + 1] - cls.toeH, WP[F * 3 + 1] + V[1]); } return y; };
  // chin to the chest until the head is no longer the lowest thing
  for (let f = 0; f < N; f++) { pose(f, 0); if (WP[J.head * 3 + 1] > WP[J.spine1 * 3 + 1]) continue; if (under(E[H], WP, WQ) >= body(H)) continue; let lo = 0, hi = 1.15; for (let i = 0; i < 5; i++) { const a = (lo + hi) / 2; pose(f, a); if (under(E[H], WP, WQ) >= body(H)) hi = a; else lo = a; } tuck[f] = hi; } soft(tuck, 6);
  for (let f = 0; f < N; f++) { pose(f, tuck[f]); dy[f] = -body(); if (E.some(e => under(e, WP, WQ) <= -dy[f] + .001)) up = f + 1; }
  /* back on the feet: these tremble in the capture, the hips must not */ while (up < N && dy[up] < -.03) up++; soft(dy.subarray(Math.min(N, up)), 3);
  /* the feet swing under the body faster than the hips can rise: these take their time, the knees fold */ for (let f = 1; f < N; f++) dy[f] = Math.min(dy[f], dy[f - 1] + .045); soft(dy, 2);
  const put = (f: number, j: number) => { const q = j * 4; for (let i = 0; i < 4; i++) R[f * nj * 4 + q + i] = Math.round(Q[q + i] * 32767); };
  for (let f = 0; f < N; f++) {
    pose(f, tuck[f]); if (tuck[f] > 0) { put(f, J.neck); put(f, J.head); } P[f * 3 + 1] += dy[f] / pk;
    for (const t of [J.thigh_l, J.thigh_r]) { const F = t + 2, k = F * 3; qRot(V, 0, WQ, F * 4, cls.heel[0], cls.heel[1], cls.heel[2]); const deep = -dy[f] - Math.min(WP[k + 4] - cls.toeH, WP[k + 1] + V[1]); if (deep < .004) continue; qRot(V, 0, WQ, t * 4, 0, 1, 0); FQ.set(WQ.subarray(F * 4, F * 4 + 4)); const w1 = WP[k + 4] - WP[k + 1]; ik2(WP, WQ, t, t + 1, F, WP[k], WP[k + 1] + deep, WP[k + 2], 1, V[0], V[1], V[2], 1, .012, true); WQ.set(FQ, F * 4); WP[k + 4] = WP[k + 1] + w1; qMulInvA(Q, t * 4, WQ, 0, WQ, t * 4); qMulInvA(Q, t * 4 + 4, WQ, t * 4, WQ, t * 4 + 4); qMulInvA(Q, F * 4, WQ, t * 4 + 4, WQ, F * 4); put(f, t); put(f, t + 1); put(f, F); }
    for (const T of [J.toe_l, J.toe_r]) { const y = WP[T * 3 + 1] + dy[f], q = T * 4; let a = 0; for (; a < 1.4; a += .05) { qRot(V, 0, WQ, q, Math.cos(a), Math.sin(a), 0); if (y - cls.toeH + V[1] * .075 >= -.004) break; } if (a > 0) { bend(Q, q, a); put(f, T); } }
  }
  return o;
}
/** done beforehand, one clip at a time between two frames: the first roll of a lead must not cost a frame where he lands */
export function warm(lib: ClipLib, cls: SkelClass, model: string) { void lib.all.then(() => { const L = lib.list.filter(c => c.tags.has('roll')); const next = () => { const c = L.pop(); if (!c) return; if (lib.open(c)) { lib.analyse(c); grounded(lib, c, cls, model); } setTimeout(next, 120); }; setTimeout(next, 400); }); }
