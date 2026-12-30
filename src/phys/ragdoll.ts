// Limp and half-limp bodies of people and animals: 16 parts for humans, 19 for quadrupeds, anything else is built from the joint tree.
// Every part is a body whose frame equals the frame of its joint, so poses go in and out without offsets. Swing-twist joints with anatomical limits, muscles as joint motors.
import type { Entity, V3Like, Q4Like } from '../core/types';
import { LAYER, PS } from '../core/types';
import type { Phys } from './service';
import type { PartX, ShapeX } from './shapes';

export interface RagSkel { names: ArrayLike<string>; par: ArrayLike<number>; /** bind pose in model space (metres, +Y up, +Z front, +X left): xyz and xyzw per joint */ wp: ArrayLike<number>; wq: ArrayLike<number>; /** default: guessed from the joint names */ rig?: 'human' | 'quad' | 'auto'; /** measured bone capsules (skeleton.json) */ capsules?: { joint: string; to: string | null; length?: number; radius: number; center?: number[] }[]; /** skeleton.json twist.foreShare */ foreShare?: number }
/** joints in world space: xyz and xyzw per joint, in skeleton order */
export interface RagPose { p: ArrayLike<number>; q: ArrayLike<number> }
export interface RagOpt { /** size of this individual relative to the skeleton */ scale?: number; /** kg; default from the size */ mass?: number; entity?: Entity | null; /** velocity of everything … */ vel?: V3Like; /** … or the pose `dt` seconds ago: every part starts with the speed it has in the animation (both add up) */ prev?: RagPose; dt?: number; /** 0..1 how alive the muscles are at the start (default 0 = limp) */ tone?: number; /** joints that stay animated (kinematic) with everything below them simulated: `hold()` */ hold?: string[]; layer?: number; /** 0 = no random twist at the start (default 1: no two falls are the same) */ vary?: number }

const D = Math.PI / 180;
type V3 = [number, number, number]; type Q4 = [number, number, number, number];
const mul = (a: ArrayLike<number>, b: ArrayLike<number>): Q4 => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (q: ArrayLike<number>): Q4 => [-q[0], -q[1], -q[2], q[3]];
const rot = (q: ArrayLike<number>, v: ArrayLike<number>): V3 => { const x = q[0], y = q[1], z = q[2], w = q[3], a = v[0], b = v[1], c = v[2], tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const axis = (a: ArrayLike<number>, r: number): Q4 => { const s = Math.sin(r / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(r / 2)]; };
const norm = (v: ArrayLike<number>): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const fromTo = (a: V3, b: V3): Q4 => { const d = dot(a, b); if (d < -.9999) { const n = norm(Math.abs(a[0]) < .8 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); return [n[0], n[1], n[2], 0]; } const c = cross(a, b), w = 1 + d, l = 1 / Math.hypot(c[0], c[1], c[2], w); return [c[0] * l, c[1] * l, c[2] * l, w * l]; };
const at3 = (a: ArrayLike<number>, i: number): V3 => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]; const at4 = (a: ArrayLike<number>, i: number): Q4 => [a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]];
const twistX = (q: ArrayLike<number>) => 2 * Math.atan2(q[3] < 0 ? -q[0] : q[0], Math.abs(q[3]));

// Hands and feet are a little heavier than in anatomy tables (light ends of heavy chains make the solver soft).
/** limits in degrees about the flexion axis, sideways and around the bone, relative to the bind pose (abs: relative to the stretched limb) */
interface Def { n: string; up: string | null; m: number; tip?: string; f?: [number, number]; s?: [number, number]; t?: [number, number]; abs?: boolean; /** ball joint: centre direction in model space + half angle */ cone?: { dir: V3; half: number }; /** N·m a healthy adult can hold */ mus: number; /** passive resistance N·m */ fr: number; /** protective posture when falling to the front / to the back: flexion, sideways, twist in degrees or a direction */ front?: number[] | { dir: V3 }; back?: number[] | { dir: V3 } }
const L = (d: Def[]) => d;
const HUMAN: Def[] = L([
  { n: 'pelvis', up: null, m: 14.2, mus: 0, fr: 0 }, { n: 'spine1', up: 'pelvis', m: 13.9, f: [-14, 34], s: [-14, 14], t: [-12, 12], mus: 230, fr: 7, front: [14, 0, 0], back: [24, 0, 0] }, { n: 'spine3', up: 'spine1', m: 16, f: [-14, 30], s: [-14, 14], t: [-24, 24], mus: 210, fr: 6, front: [6, 0, 0], back: [24, 0, 0] }, { n: 'neck', up: 'spine3', m: 7.1, f: [-46, 42], s: [-32, 32], t: [-58, 58], mus: 45, fr: 1.6, front: [-20, 0, 0], back: [38, 0, 0] },
  ...(['l', 'r'] as const).flatMap(k => { const e = k === 'l' ? 1 : -1; return L([
    { n: 'upperarm_' + k, up: 'spine3', m: 2.8, t: [-72, 72], cone: { dir: [.55 * e, -.42, .72], half: 96 }, mus: 75, fr: 1.8, front: { dir: [.28 * e, .1, .95] }, back: { dir: [.55 * e, -.75, -.35] } }, { n: 'forearm_' + k, up: 'upperarm_' + k, m: 1.8, abs: true, f: [-146, 1], s: [-3, 3], t: [-8, 8], mus: 55, fr: .9, front: [-55, 0, 0], back: [-38, 0, 0] }, { n: 'hand_' + k, up: 'forearm_' + k, m: 1, f: [-62, 62], s: [-20, 24], t: [-78, 78], mus: 12, fr: .35, front: [40, 0, 0], back: [35, 0, 0] },
    { n: 'thigh_' + k, up: 'pelvis', m: 12.6, f: [-24, 112], s: e > 0 ? [-24, 42] : [-42, 24], t: [-34, 34], mus: 230, fr: 5, front: [30, 4 * e, 0], back: [58, 6 * e, 0] }, { n: 'calf_' + k, up: 'thigh_' + k, m: 4.8, abs: true, f: [-140, 1], s: [-3, 3], t: [-8, 8], mus: 190, fr: 3, front: [-55, 0, 0], back: [-62, 0, 0] }, { n: 'foot_' + k, up: 'calf_' + k, m: 2.3, f: [-42, 20], s: [-16, 16], t: [-14, 14], mus: 70, fr: 1, front: [-10, 0, 0], back: [4, 0, 0] }]); })]);
const QUAD: Def[] = L([
  { n: 'pelvis', up: null, m: 18, tip: 'spine1', mus: 0, fr: 0 }, { n: 'spine1', up: 'pelvis', m: 18, tip: 'chest', f: [-22, 34], s: [-24, 24], t: [-16, 16], mus: 60, fr: 2 }, { n: 'chest', up: 'spine1', m: 26, tip: 'neck1', f: [-20, 30], s: [-24, 24], t: [-20, 20], mus: 60, fr: 2 }, { n: 'neck1', up: 'chest', m: 8, tip: 'head', f: [-45, 60], s: [-50, 50], t: [-35, 35], mus: 22, fr: .7 }, { n: 'head', up: 'neck1', m: 8, tip: 'jaw', f: [-45, 50], s: [-40, 40], t: [-45, 45], mus: 12, fr: .4 }, { n: 'tail1', up: 'pelvis', m: .6, tip: 'tail4', f: [-125, 50], s: [-60, 60], t: [-10, 10], mus: 2, fr: .02 }, { n: 'tail4', up: 'tail1', m: .3, tip: 'tail6', f: [-55, 55], s: [-55, 55], t: [-10, 10], mus: 1, fr: .008 },
  ...(['l', 'r'] as const).flatMap(k => L([
    { n: 'upperarm_' + k, up: 'chest', m: 2.2, tip: 'forearm_' + k, f: [-62, 62], s: k === 'l' ? [-20, 34] : [-34, 20], t: [-15, 15], mus: 25, fr: .3 }, { n: 'forearm_' + k, up: 'upperarm_' + k, m: 1.2, tip: 'hand_' + k, f: [-115, 32], s: [-4, 4], t: [-10, 10], mus: 20, fr: .18 }, { n: 'hand_' + k, up: 'forearm_' + k, m: .6, tip: 'paw_' + k, f: [-12, 95], s: [-8, 8], t: [-10, 10], mus: 8, fr: .08 },
    { n: 'thigh_' + k, up: 'pelvis', m: 4, tip: 'shin_' + k, f: [-88, 58], s: k === 'l' ? [-22, 40] : [-40, 22], t: [-15, 15], mus: 35, fr: .35 }, { n: 'shin_' + k, up: 'thigh_' + k, m: 1.3, tip: 'hock_' + k, f: [-38, 102], s: [-4, 4], t: [-8, 8], mus: 28, fr: .18 }, { n: 'hock_' + k, up: 'shin_' + k, m: .6, tip: 'toes_' + k, f: [-98, 36], s: [-5, 5], t: [-8, 8], mus: 12, fr: .1 }]))]);

interface Part { name: string; j: number; up: number; m: number; shape: PartX[]; tw: V3; fl: V3; /** child in parent at the centre of the limits */ ref: Q4; h: [number, number]; t: [number, number]; cone: boolean; mus: number; fr: number; front: Q4; back: Q4; bind: Q4; /** capsule axis for overlap tests */ a: V3; b: V3; r: number; /** reduced moment of inertia (per kg of body mass) that a muscle at this joint moves: limb against the rest */ I: number }
interface Plan { parts: Part[]; /** joint → part (own or nearest ancestor) */ of: Int16Array; own: Int16Array; n: number; human: boolean; height: number; mass: number; lt: Float32Array; lq: Float32Array; ix: Record<string, number>; /** joints that share the bend of their neighbours: a = joint before, b = part after, fwd = bind rotation from a, back = bind rotation from b */ mid: ({ a: number; b: number; fwd: Q4; back: Q4 } | null)[] }

const YX: Q4 = [0, 0, -Math.SQRT1_2, Math.SQRT1_2]; // capsule axis Y → X
const plans = new WeakMap<object, Plan>();
function plan(S: RagSkel): Plan {
  const key = S.wp as any; const old = plans.get(key); if (old) return old; const n = S.names.length, ix: Record<string, number> = {}; for (let i = 0; i < n; i++) ix[S.names[i]] = i;
  const human = S.rig === 'human' || (!S.rig && ix.spine3 !== undefined && ix.calf_l !== undefined), quad = S.rig === 'quad' || (!S.rig && ix.hock_l !== undefined), P = (j: number) => at3(S.wp, j), Q = (j: number) => at4(S.wq, j), dist = (a: number, b: number) => { const p = P(a), q = P(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const lt = new Float32Array(n * 3), lq = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const p = S.par[i]; if (p < 0) { lt.set(P(i), i * 3); lq.set(Q(i), i * 4); continue; } const a = P(p), b = P(i), iq = inv(Q(p)); lt.set(rot(iq, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]), i * 3); lq.set(mul(iq, Q(i)), i * 4); }
  let defs = human ? HUMAN : quad ? QUAD : auto(S, dist); defs = defs.filter(d => ix[d.n] !== undefined); const parts: Part[] = [], pi: Record<string, number> = {}, sum = defs.reduce((a, d) => a + d.m, 0), cap = (k: string, r: number) => S.capsules?.find(c => c.joint === k)?.radius ?? r;
  let low = 1e9, top = -1e9; for (let i = 0; i < n; i++) { low = Math.min(low, S.wp[i * 3 + 1]); top = Math.max(top, S.wp[i * 3 + 1]); } const H = human ? P(ix.pelvis)[1] * 2 : top - low;
  for (const d of defs) {
    const j = ix[d.n]; let up = -1; for (let u = d.up; u;) { if (pi[u] !== undefined) { up = pi[u]; break; } u = (human ? HUMAN : QUAD).find(x => x.n === u)?.up ?? null; } if (up < 0 && parts.length) up = 0; let shape: PartX[], tw: V3 = [1, 0, 0], a: V3 = [0, 0, 0], b: V3, r = .04; const fl: V3 = human ? [0, 0, 1] : [1, 0, 0];
    if (human) { [shape, a, b, r] = humanShape(d.n, S, ix, dist, cap); }
    else {
      const tip = d.tip !== undefined && ix[d.tip] !== undefined ? ix[d.tip] : firstChild(S, j); const e: V3 = tip >= 0 ? rot(inv(Q(j)), [S.wp[tip * 3] - S.wp[j * 3], S.wp[tip * 3 + 1] - S.wp[j * 3 + 1], S.wp[tip * 3 + 2] - S.wp[j * 3 + 2]]) : [0, 0, .04]; const l = Math.hypot(e[0], e[1], e[2]) || .02; tw = norm(e); const body = quad ? dist(ix.pelvis, ix.chest ?? ix.pelvis) || H * .6 : H, rr: Record<string, number> = { pelvis: .27, spine1: .31, chest: .35, neck1: .17, head: .17, tail1: .045, tail4: .035 };
      r = quad ? body * (rr[d.n] ?? (/upperarm/.test(d.n) ? .1 : /thigh/.test(d.n) ? .13 : /forearm|shin/.test(d.n) ? .07 : .055)) : Math.max(.006, Math.min(l * .42, H * .16)); b = [e[0], e[1], e[2]]; if (d.n === 'head') { b = [tw[0] * r * 1.5, tw[1] * r * 1.5, tw[2] * r * 1.5]; } const L2 = Math.hypot(b[0], b[1], b[2]), hh = Math.max(0, L2 / 2 - r * (/pelvis|spine|chest/.test(d.n) ? .1 : .5)); const qy = fromTo([0, 1, 0], tw), one = (R: number, dy: number, dz = 0): PartX => { const u = rot(inv(Q(j)), [0, dy, dz]); return { shape: hh > .002 ? { type: 'capsule', h: hh, r: R } : { type: 'sphere', r: R }, pos: [b[0] / 2 + u[0], b[1] / 2 + u[1], b[2] / 2 + u[2]], quat: qy }; };
      // the trunk of an animal is deeper than wide: back and keel, so a limp one tips over on its side
      if (/pelvis|spine|chest/.test(d.n) && quad) { shape = [one(r * .74, r * .2), one(r * .5, d.n === 'chest' ? -r * .62 : -r * .34)]; if (d.n === 'chest' && ix.scapula_l !== undefined) shape.push(one(r * .6, S.wp[ix.scapula_l * 3 + 1] - S.wp[j * 3 + 1] - r * .5, r * .55)); } else shape = [one(r, 0)];
    }
    let ref: Q4 = [0, 0, 0, 1], h: [number, number] = [0, 0], front: Q4 = [0, 0, 0, 1], back: Q4 = front, bind: Q4 = [0, 0, 0, 1]; const t: [number, number] = d.t ? [d.t[0] * D, d.t[1] * D] : [-.3, .3]; let cone = false;
    if (up >= 0) {
      bind = mul(inv(Q(parts[up].j)), Q(j)); const side = norm(cross(fl, tw)), dirRef = (v: V3) => mul(inv(Q(parts[up].j)), mul(fromTo(norm(rot(Q(j), tw)), norm(v)), Q(j))), z0 = d.abs ? 2 * Math.atan2(bind[2], bind[3]) / D : 0;
      const off = (f: number, s: number, w: number): Q4 => mul(mul(mul(bind, axis(fl, (f - z0) * D)), axis(side, s * D)), axis(tw, w * D)); const want = (x: Def['front']): Q4 => !x ? bind : Array.isArray(x) ? off(d.abs ? x[0] : x[0], x[1], x[2]) : dirRef(x.dir);
      if (d.cone) { ref = dirRef(d.cone.dir); h = [d.cone.half * D, d.cone.half * D]; cone = true; } else { const f = d.f ?? [-35, 35], s = d.s ?? [-35, 35]; ref = off((f[0] + f[1]) / 2, (s[0] + s[1]) / 2, 0); h = [(f[1] - f[0]) / 2 * D, (s[1] - s[0]) / 2 * D]; } front = want(d.front); back = want(d.back);
    }
    pi[d.n] = parts.length; parts.push({ name: d.n, j, up, m: d.m / sum, shape, tw, fl, ref, h, t, cone, mus: d.mus, fr: d.fr, front, back, bind, a, b, r, I: 0 });
  }
  const own = new Int16Array(n).fill(-1), of = new Int16Array(n).fill(0); parts.forEach((p, i) => own[p.j] = i); for (let i = 0; i < n; i++) { let k = i; while (k >= 0 && own[k] < 0) k = S.par[k]; of[i] = k >= 0 ? own[k] : 0; }
  // joints between two parts of a chain share the bend
  const mid: Plan['mid'] = new Array(n).fill(null); const between = (k: string, a: string, b: string) => { if (ix[k] !== undefined && pi[a] !== undefined && pi[b] !== undefined) mid[ix[k]] = { a: ix[a], b: pi[b], fwd: mul(inv(Q(ix[a])), Q(ix[k])), back: mul(inv(Q(ix[b])), Q(ix[k])) }; }; if (human) { between('spine2', 'spine1', 'spine3'); between('neck', 'spine3', 'neck'); } if (quad) { between('spine2', 'spine1', 'chest'); between('neck2', 'neck1', 'head'); between('tail2', 'tail1', 'tail4'); between('tail3', 'tail1', 'tail4'); }
  { // what each joint has to move: everything beyond it against everything before it
    const c = parts.map(p => { const m = rot(Q(p.j), [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2]), o = P(p.j); return [o[0] + m[0], o[1] + m[1], o[2] + m[2]]; }), below = (i: number, a: number) => { while (i >= 0 && i !== a) i = parts[i].up; return i === a; };
    parts.forEach((p, i) => { if (p.up < 0) return; const o = P(p.j); let a = 0, b = 0; parts.forEach((x, k) => { const d = (c[k][0] - o[0]) ** 2 + (c[k][1] - o[1]) ** 2 + (c[k][2] - o[2]) ** 2 + x.r * x.r * .6; if (below(k, i)) a += x.m * d; else b += x.m * d; }); p.I = a * b / (a + b); }); }
  const mass = human ? 23 * H * H * Math.min(1, H / 1.6) : quad ? Math.max(1.5, 216 * (P(ix.pelvis)[1] || H * .7) ** 3) : Math.max(.15, 90 * H ** 3); const r: Plan = { parts, of, own, n, human, height: H, mass, lt, lq, ix, mid }; plans.set(key, r); return r;
}
const firstChild = (S: RagSkel, j: number) => { let b = -1, d = 0; for (let i = 0; i < S.names.length; i++) if (S.par[i] === j) { const l = Math.hypot(S.wp[i * 3] - S.wp[j * 3], S.wp[i * 3 + 1] - S.wp[j * 3 + 1], S.wp[i * 3 + 2] - S.wp[j * 3 + 2]); if (l > d) { d = l; b = i; } } return b; };
/** unknown rigs (birds, props with bones): every long bone becomes a part */
function auto(S: RagSkel, dist: (a: number, b: number) => number): Def[] {
  let ext = 0; for (let i = 0; i < S.names.length; i++) ext = Math.max(ext, dist(0, i)); const out: Def[] = [], has = new Map<number, string>(); const root = S.names[0]; out.push({ n: root, up: null, m: 40, mus: 0, fr: 0 }); has.set(0, root);
  for (let i = 1; i < S.names.length && out.length < 24; i++) { const c = firstChild(S, i), l = c >= 0 ? dist(i, c) : 0; if (l < ext * .11) continue; let u = S.par[i]; while (u > 0 && !has.has(u)) u = S.par[u]; out.push({ n: S.names[i], up: has.get(Math.max(0, u))!, m: 100 * (l / ext) ** 2 + 1, f: [-45, 45], s: [-40, 40], t: [-25, 25], mus: 3, fr: .02 }); has.set(i, S.names[i]); } return out;
}
function humanShape(k: string, S: RagSkel, ix: Record<string, number>, dist: (a: number, b: number) => number, cap: (k: string, r: number) => number): [PartX[], V3, V3, number] {
  const box = (hx: number, hy: number, hz: number, x: number, y = 0, z = 0): PartX => ({ shape: { type: 'box', half: [hx, hy, hz] }, pos: [x, y, z] }), limb = (l: number, r1: number, r2: number, from = 0): PartX => ({ shape: { type: 'taper', h: Math.max(.01, (l - from) / 2 - (r1 + r2) * .22), r1: r2, r2: r1 }, pos: [(l + from) / 2, 0, 0], quat: YX });
  const T = cap('spine1', .154), len = (a: string, b: string) => dist(ix[a], ix[b]); const s = k.slice(-1), K = k.slice(0, -2), hand = len('hand_l', 'middle1_l') / .0956, foot = Math.max(.05, S.wp[ix.foot_l * 3 + 1]) / .1016;
  switch (k) {
    case 'pelvis': { const l = len('pelvis', 'spine1'), g = l * .75; return [[box((l + g) / 2, T * .64, T * 1.06, (l - g) / 2)], [-g * .3, 0, 0], [l, 0, 0], T * .64]; }
    case 'spine1': { const l = len('spine1', 'spine3'); return [[box(l / 2 - .004, T * .62, T * .95, l / 2)], [0, 0, 0], [l, 0, 0], T * .62]; }
    case 'spine3': { const l = len('spine3', 'neck'); return [[box(l / 2 - .004, T * .74, T * 1.06, l * .5)], [0, 0, 0], [l * .9, 0, 0], T * .72]; }
    case 'neck': { const l = len('neck', 'head'), c = S.capsules?.find(c => c.joint === 'head'), o = c?.center ?? [.105, .011, 0], r = (c?.radius ?? .1057) * .9; return [[{ shape: { type: 'capsule', h: l * .5, r: cap('neck', .055) * .95 }, pos: [l * .5, 0, 0], quat: YX }, { shape: { type: 'capsule', h: r * .24, r }, pos: [l + o[0], o[1], o[2]], quat: YX }], [0, 0, 0], [l + o[0], o[1], 0], r]; }
  }
  switch (K) {
    case 'upperarm': { const l = len('upperarm_' + s, 'forearm_' + s), r = cap(k, .064); return [[limb(l, r * .92, r * .74)], [0, 0, 0], [l, 0, 0], r * .8]; }
    case 'forearm': { const l = len('forearm_' + s, 'hand_' + s), r = cap(k, .046); return [[limb(l, r * .98, r * .68)], [0, 0, 0], [l, 0, 0], r * .8]; }
    case 'hand': return [[box(.086 * hand, .015 * hand, .041 * hand, .086 * hand, .003, 0)], [0, 0, 0], [.16 * hand, 0, 0], .03 * hand];
    case 'thigh': { const l = len('thigh_' + s, 'calf_' + s), r = cap(k, .084); return [[limb(l, r * .98, r * .7, .03)], [.05, 0, 0], [l, 0, 0], r * .8]; }
    case 'calf': { const l = len('calf_' + s, 'foot_' + s), r = cap(k, .072); return [[limb(l, r * .8, r * .56)], [0, 0, 0], [l, 0, 0], r * .66]; }
    default: return [[box(.041 * foot, .13 * foot, .043 * foot, .0606 * foot, .066 * foot, 0)], [.06 * foot, -.04 * foot, 0], [.06 * foot, .18 * foot, 0], .04 * foot];
  }
}

/** weight of the water a part displaces against its own: air in the chest, bones in the legs. A limp person hangs face down with the back at the surface */
const FLOAT: Record<string, number> = { spine3: 1.28, spine1: 1.1, pelvis: 1.06, neck: .97, upperarm: .99, forearm: .965, hand: .96, thigh: 1.01, calf: .975, foot: .95 };
const quadLike = (n: string) => /pelvis|spine|chest|neck|head|tail|arm|hand|thigh|shin|hock/.test(n);
let group = 1;
/** a number from outside, or the default when it is none; kept between lo and hi */
const within = (v: number | undefined, d: number, lo: number, hi: number) => v !== undefined && v === v ? Math.max(lo, Math.min(hi, v)) : d;
export class Ragdoll {
  readonly bodies: number[] = []; private joints: number[] = []; private plan: Plan; private tbl = 0; readonly scale: number; readonly mass: number; /** seconds since it was created, and since it (almost) lies still */ time = 0; calm = 0; dead = false; asleep = false; entity: Entity | null; private lq: Float32Array; private damped = false; private driven = 0; private tone: number; private weak: Float32Array; private held = new Set<number>(); private bracing = 0; private ms: number[];
  constructor(private P: Phys, private S: RagSkel, pose: RagPose, o: RagOpt = {}) {
    const pl = this.plan = plan(S), k = this.scale = within(o.scale, 1, .05, 20); this.mass = within(o.mass, pl.mass * k ** 2.6, .01, 1e5); this.entity = o.entity ?? null; this.tone = within(o.tone, 0, 0, 2); const parts = pl.parts, N = parts.length; this.weak = new Float32Array(N).fill(1); this.ms = parts.map(p => p.m * this.mass);
    // local rotations of everything that is not simulated stay as they are in this pose
    this.lq = new Float32Array(pl.n * 4); for (let i = 0; i < pl.n; i++) { const p = S.par[i]; const q = p < 0 ? at4(pose.q, i) : mul(inv(at4(pose.q, p)), at4(pose.q, i)); this.lq.set(q[0] + q[1] + q[2] + q[3] < 9 ? q : at4(pl.lq, i), i * 4); }
    const n = P.n, gid = group++, vary = (o.vary ?? 1) * (o.hold ? 0 : 1), rnd = (i: number) => { const x = Math.sin(gid * 12.9898 + i * 78.233) * 43758.5453; return (x - Math.floor(x) - .5) * 2; }, tilt = pl.human ? .5 : 1.4, layer = o.layer ?? LAYER.ragdoll, dt = within(o.dt, 1 / 60, .001, 1); this.tbl = n.group(N); const V0 = o.vel ?? [0, 0, 0], big = this.mass > 25; const heads = new Set((o.hold ?? []).map(b => pl.of[pl.ix[b]]));
    parts.forEach((p, i) => {
      const pos = at3(pose.p, p.j), q = at4(pose.q, p.j); let vel: V3 = [V0[0], V0[1], V0[2]], w: V3 = [0, 0, 0]; if (o.prev) { const a = at3(o.prev.p, p.j), b = at4(o.prev.q, p.j); let d = mul(q, inv(b)); if (d[3] < 0) d = [-d[0], -d[1], -d[2], -d[3]]; const s = Math.hypot(d[0], d[1], d[2]), g = s > 1e-6 ? 2 * Math.atan2(s, d[3]) / s / dt : 0; w = [d[0] * g, d[1] * g, d[2] * g]; const wl = Math.hypot(w[0], w[1], w[2]); if (wl > 22) w = [w[0] * 22 / wl, w[1] * 22 / wl, w[2] * 22 / wl]; for (let c = 0; c < 3; c++) vel[c] += Math.max(-30, Math.min(30, (pos[c] - a[c]) / dt)); }
      if (vary && p.m > .1) { w[0] += rnd(1) * tilt * vary; w[1] += rnd(2) * .5 * vary; w[2] += rnd(3) * tilt * vary; if (!pl.human) { const l = rot(at4(pose.q, 0), [(rnd(4) < 0 ? -1 : 1) * (.45 + .3 * Math.abs(rnd(5))) * vary * Math.sqrt(k), 0, 0]); vel[0] += l[0]; vel[1] += l[1]; vel[2] += l[2]; } } // animals buckle to one side
      const shape: ShapeX = { type: 'compound', parts: p.shape.map(x => ({ ...x, shape: scaled(x.shape, k), pos: x.pos ? [x.pos[0] * k, x.pos[1] * k, x.pos[2] * k] : undefined })) }; const id = P.add({ shape, pos, quat: q, mass: this.ms[i], layer, surface: PS.flesh, entity: this.entity, vel, angVel: w, linDamp: .05, angDamp: .45, aero: undefined, user: { ragdoll: this, bone: p.name }, collides: undefined, friction: p.name.startsWith('foot') ? .8 : undefined, motion: heads.size && heads.has(i) ? 'kinematic' : 'dynamic' }); if (heads.has(i)) this.held.add(i);
      this.bodies.push(id); if (!id) return;
      if (o.prev && (w[0] || w[1] || w[2])) {
        // Animation samples the joint, but Jolt stores linear velocity at
        // the centre of mass. Keep the moving pivot continuous on release.
        const c = P.com(id, T3), x = c[0] - pos[0], y = c[1] - pos[1], z = c[2] - pos[2];
        vel[0] += w[1] * z - w[2] * y;
        vel[1] += w[2] * x - w[0] * z;
        vel[2] += w[0] * y - w[1] * x;
        P.setVel(id, vel);
      }
      n.group_set(id, this.tbl, gid, i); P.set(id, 'inertia', big ? 1.6 : 2.2); P.set(id, 'maxSpin', 32); P.set(id, 'buoyancy', pl.human ? FLOAT[p.name.replace(/_[lr]$/, '')] ?? 1 : quadLike(p.name) ? (/pelvis|spine|chest/.test(p.name) ? 1.07 : .98) : 1.35);
    });
    // neighbours and parts that overlap in this pose do not collide with each other
    const wa: V3[] = [], wb: V3[] = []; parts.forEach(p => { const x = at3(pose.p, p.j), q = at4(pose.q, p.j), a = rot(q, p.a), b = rot(q, p.b); wa.push([x[0] + a[0] * k, x[1] + a[1] * k, x[2] + a[2] * k]); wb.push([x[0] + b[0] * k, x[1] + b[1] * k, x[2] + b[2] * k]); });
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const a = parts[i], b = parts[j]; if (b.up === i || a.up === j || (b.up >= 0 && b.up === a.up && !(/thigh/.test(a.name) && /thigh/.test(b.name))) || (b.up >= 0 && parts[b.up].up === i && a.m > .1) || seg(wa[i], wb[i], wa[j], wb[j]) < (a.r + b.r) * k * .72) n.group_off(this.tbl, i, j); }
    parts.forEach((p, i) => { if (p.up < 0 || !this.bodies[i] || !this.bodies[p.up]) { this.joints.push(0); return; } const F = P.hv(), U = P.U, b = P.io, x = at3(pose.p, p.j), qc = at4(pose.q, p.j), qp = mul(at4(pose.q, parts[p.up].j), p.ref), f = (o2: number, v: V3) => { F[b + o2] = v[0]; F[b + o2 + 1] = v[1]; F[b + o2 + 2] = v[2]; }; F.fill(0, b, b + 32); f(0, x); f(3, rot(qc, p.tw)); f(6, rot(qc, p.fl)); F[b + 9] = p.t[0]; F[b + 10] = p.t[1]; F[b + 13] = p.fr * this.k(); F[b + 16] = p.h[0]; F[b + 17] = p.h[1]; U[b + 24] = 1 | (p.cone ? 2 : 0); f(25, rot(qp, p.tw)); f(28, rot(qp, p.fl)); const jt = n.joint(5, this.bodies[p.up], this.bodies[i]); n.joint_steps(jt, 20, 8); this.joints.push(jt); }); this.fine = 20;
    P.rags.add(this); if (this.tone > 0) this.brace(this.tone);
  }
  /** strength of this body compared with an adult */
  private k() { return this.plan.human ? Math.pow(this.mass / 73, 1.33) : this.mass / 17; }
  get partNames() { return this.plan.parts.map(p => p.name); }
  /** body that carries a joint (any joint of the skeleton) */
  body(bone: string): number { const j = this.plan.ix[bone]; return j === undefined ? this.bodies[0] : this.bodies[this.plan.of[j]]; }
  private part(bone: string) { const j = this.plan.ix[bone]; return j === undefined ? 0 : this.plan.of[j]; }

  // ---------------------------------------------------------------- muscles
  /** pulls the body towards a pose (world space, same joint order); call it every tick with the animated pose.
   *  strength 0 = limp … 1 = healthy adult at full effort. Only joint angles are followed, the body still falls and gives way to pushes; parts named in hold() move with the pose exactly.
   *  pin 0..1 additionally carries the body along the pose with a limited force (1 ≈ 5 g): stagger, being shoved, hanging on to something. A push stronger than the pin throws it off */
  drive(pose: RagPose, strength: number, dt = 1 / 60, pin = 0) {
    if (this.dead) return; strength = within(strength, 0, 0, 5); pin = within(pin, 0, 0, 5); dt = within(dt, 1 / 60, .001, .25); this.bracing = 0; const P = this.P, parts = this.plan.parts, N = parts.length, n = P.n, k = this.k(); this.wakeUp(strength + pin); this.driven = strength + pin; const old = this.aim, fresh = !old; const aim = this.aim ??= new Float32Array(N * 7);
    for (let i = 0; i < N; i++) {
      const p = parts[i], j3 = p.j * 3, j4 = p.j * 4, o = i * 7, held = this.held.has(i); const x = pose.p[j3], y = pose.p[j3 + 1], z = pose.p[j3 + 2]; if (held) P.moveKinematic(this.bodies[i], at3(pose.p, p.j), at4(pose.q, p.j), dt);
      if (pin > 0 && !held) { // spring towards the animated place, never stronger than the pin
        const b = this.bodies[i]; P.poseNow(b, T3); P.vel(b, TV); const g = 1 / dt; let vx = fresh ? 0 : (x - aim[o + 4]) * g, vy = fresh ? 0 : (y - aim[o + 5]) * g, vz = fresh ? 0 : (z - aim[o + 6]) * g; if (vx * vx + vy * vy + vz * vz > 900) vx = vy = vz = 0; let ax = (x - T3[0]) * 144 + (vx - TV[0]) * 20, ay = (y - T3[1]) * 144 + (vy - TV[1]) * 20 + 9.81, az = (z - T3[2]) * 144 + (vz - TV[2]) * 20; const l = Math.hypot(ax, ay, az), m = 50 * pin; const f = this.ms[i] * (l > m ? m / l : 1); P.force(b, [ax * f, ay * f, az * f]); }
      aim[o + 4] = x; aim[o + 5] = y; aim[o + 6] = z; if (p.up < 0 || !this.joints[i]) continue; const s = strength * this.weak[i]; if (s <= 0) { n.joint_drive(this.joints[i], 0, 0, 0, 1, 0, 0, 0); continue; }
      const q = mul(inv(at4(pose.q, parts[p.up].j)), at4(pose.q, p.j)), w = 6.283 * (2 + 5 * Math.sqrt(s)), I = p.I * this.mass * this.scale * this.scale, c = 1.5 * w * I; let a = q[0], b = q[1], e = q[2], d = q[3];
      if (!fresh) { // aim ahead by the delay of the spring, so a moving animation is met and not trailed
        const sg = aim[o] * a + aim[o + 1] * b + aim[o + 2] * e + aim[o + 3] * d < 0 ? -1 : 1, da = a - aim[o] * sg, db = b - aim[o + 1] * sg, de = e - aim[o + 2] * sg, dd = d - aim[o + 3] * sg, step = da * da + db * db + de * de + dd * dd, f = step < .02 ? 1.5 / w / dt : 0; a += da * f; b += db * f; e += de * f; d += dd * f; const l = 1 / Math.hypot(a, b, e, d); a *= l; b *= l; e *= l; d *= l; }
      aim[o] = q[0]; aim[o + 1] = q[1]; aim[o + 2] = q[2]; aim[o + 3] = q[3]; n.joint_drive(this.joints[i], a, b, e, d, w * w * I, c, p.mus * k * s);
    }
  }
  private aim: Float32Array | null = null;
  /** protective reflex of a living person in a fall: chin and arms towards the ground, knees and hips bent. Runs by itself until relax(), drive() or the body lies still */
  brace(strength = .5) { strength = within(strength, 0, 0, 2); if (this.dead || !this.plan.human) { this.tone = strength; return; } this.bracing = strength; this.wakeUp(strength); this.reflex(); }
  private reflex() {
    const P = this.P, parts = this.plan.parts, n = P.n, c = parts.findIndex(p => p.name === 'spine3'), k = this.k(); if (c < 0) return; P.poseNow(this.bodies[c], T3, T4); const fwd = rot(T4, [0, 1, 0]); P.vel(this.bodies[c], TV); const v = Math.hypot(TV[0], TV[1], TV[2]);
    // which side meets the ground first: chest direction against gravity and velocity
    const g = -fwd[1] * .7 + (v > .6 ? dot(fwd, TV) / v * .6 : 0), front = Math.max(0, Math.min(1, .5 + g * 1.4)), s = this.bracing * Math.max(.12, Math.min(1, (v - .35) / 1.5)); // arms and legs go down again once the body lies
    for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (p.up < 0 || this.held.has(i)) continue; const w = s * this.weak[i]; if (w <= 0) continue; const a = p.back, b = p.front, sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; let x = a[0] * sg + (b[0] - a[0] * sg) * front, y = a[1] * sg + (b[1] - a[1] * sg) * front, z = a[2] * sg + (b[2] - a[2] * sg) * front, q = a[3] * sg + (b[3] - a[3] * sg) * front; const l = 1 / Math.hypot(x, y, z, q); const f = 6.283 * (1.4 + 2.6 * Math.sqrt(w)), I = p.I * this.mass * this.scale * this.scale; n.joint_drive(this.joints[i], x * l, y * l, z * l, q * l, f * f * I, 1.6 * f * I, p.mus * k * w * .55); }
  }
  /** muscles off; friction scales the passive stiffness (1 = fresh, 3 = stiff) */
  relax(friction = 1) { this.bracing = this.driven = 0; this.aim = null; const parts = this.plan.parts, k = this.k(); for (let i = 0; i < parts.length; i++) if (this.joints[i]) { this.P.n.joint_drive(this.joints[i], 0, 0, 0, 1, 0, 0, 0); this.P.n.joint_friction(this.joints[i], parts[i].fr * k * friction); } }
  /** wounded limb: 0 = useless, 1 = normal. Applies to the part of the joint and everything below it */
  weaken(bone: string, k: number) { k = within(k, 1, 0, 5); const a = this.part(bone), P = this.plan.parts; for (let i = 0; i < P.length; i++) { let j = i; while (j >= 0 && j !== a) j = P[j].up; if (j === a) this.weak[i] = k; } }
  /** these joints follow drive() exactly (kinematic), the rest is simulated: limp arm on a walking body, somebody dragged by the hands. null = everything simulated */
  hold(bones: string[] | 'all' | null) { const want = new Set(bones === null ? [] : bones === 'all' ? this.plan.parts.map((_, i) => i) : bones.map(b => this.part(b))); this.plan.parts.forEach((_, i) => { if (want.has(i) === this.held.has(i)) return; this.P.setMotion(this.bodies[i], want.has(i) ? 'kinematic' : 'dynamic'); if (want.has(i)) this.held.add(i); else { this.held.delete(i); } }); this.wakeUp(1); }

  // ---------------------------------------------------------------- pushes
  /** a hit (N·s) on a bone. What a single limb cannot take is passed on to the rest of the body, so a car bumper throws a person and not an arm */
  hit(bone: string | null | undefined, j: V3Like, at?: V3Like) {
    if (this.dead) return; const i = bone ? this.part(bone) : 0, J = Math.hypot(j[0], j[1], j[2]); if (!J) return; this.wakeUp(0); const own = Math.min(J, this.ms[i] * 7), u = own / J, P = this.P; P.impulse(this.bodies[i], [j[0] * u, j[1] * u, j[2] * u], at); const rest = Math.min(J - own, this.mass * 28); if (rest <= 0) return; let W = 0; const c = [0, 0, 0]; P.com(this.bodies[i], c); const o = [0, 0, 0], w = this.bodies.map((b, q) => { P.com(b, o); const d = Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]); const x = this.ms[q] * Math.exp(-d * 1.3); W += x; return x; }); this.bodies.forEach((b, q) => { const f = rest / J * w[q] / W; P.impulse(b, [j[0] * f, j[1] * f, j[2] * f]); });
  }
  /** same change of speed for everything (m/s) */
  push(dv: V3Like) { this.wakeUp(0); this.bodies.forEach((b, i) => this.P.impulse(b, [dv[0] * this.ms[i], dv[1] * this.ms[i], dv[2] * this.ms[i]])); }

  // ---------------------------------------------------------------- state
  /** centre of mass and mean velocity */
  centre(o: number[] = [0, 0, 0]) { const c = [0, 0, 0]; o[0] = o[1] = o[2] = 0; this.bodies.forEach((b, i) => { this.P.com(b, c); const k = this.ms[i] / this.mass; o[0] += c[0] * k; o[1] += c[1] * k; o[2] += c[2] * k; }); return o; }
  velocity(o: number[] = [0, 0, 0]) { const c = [0, 0, 0]; o[0] = o[1] = o[2] = 0; this.bodies.forEach((b, i) => { this.P.vel(b, c); const k = this.ms[i] / this.mass; o[0] += c[0] * k; o[1] += c[1] * k; o[2] += c[2] * k; }); return o; }
  /** in water in which this body cannot stand or lie: swim or drown, do not get up */ afloat = false;
  /** true when it has come to rest on something solid (ready to get up, or to stay) */
  get settled() { return !this.afloat && (this.calm > .45 || this.asleep); }
  private float() {
    const P = this.P, b = this.bodies[0], c = P.com(b, [0, 0, 0]), w = P.waterAt(c[0], c[2]); if (!(w > c[1] - .5)) { this.afloat = false; return; } const deep = this.plan.height * this.scale * .5, h = P.raycast([c[0], w, c[2]], [0, -1, 0], deep, LAYER.world | LAYER.dynamic | LAYER.vehicle, b); this.afloat = !h;
  }
  /** how it lies: yaw from the feet to the head, up = +1 on the back … −1 on the face, side = +1 on the left side */
  lying() { const P = this.P, parts = this.plan.parts, c = parts.findIndex(p => p.name === 'spine3' || p.name === 'chest'), a = this.bodies[Math.max(0, c)]; P.poseNow(a, T3, T4); const h = this.plan.human, f = h ? rot(T4, [0, 1, 0]) : rot(T4, [0, -1, 0]), l = h ? rot(T4, [0, 0, 1]) : rot(T4, [1, 0, 0]), p = [0, 0, 0]; P.poseNow(this.bodies[0], p); return { yaw: Math.atan2(T3[0] - p[0], T3[2] - p[2]), up: f[1], side: -l[1] }; }

  /** joint poses in world space for this frame (n joints of the skeleton; default all). p relative to `origin`, divided by `div` (pass your scale to get model space).
   *  Limbs hang on their parents, so skin never stretches when a joint gives a little in a crash; joints between two parts share the bend; the rest keeps the local rotation it had at the start */
  poseOut(p: Float32Array | number[], q: Float32Array | number[], n = this.plan.n, origin?: V3Like, div = 1) {
    const P = this.P, pl = this.plan, S = this.S, k = this.scale, ox = origin ? origin[0] : 0, oy = origin ? origin[1] : 0, oz = origin ? origin[2] : 0;
    for (let i = 0; i < n; i++) {
      const a = pl.own[i], b = i * 3, c = i * 4, u = S.par[i], own = a >= 0; if (own || u < 0) { P.pose(this.bodies[own ? a : 0], T3, T4); q[c] = T4[0]; q[c + 1] = T4[1]; q[c + 2] = T4[2]; q[c + 3] = T4[3]; if (u < 0 || a === 0) { p[b] = T3[0] - ox; p[b + 1] = T3[1] - oy; p[b + 2] = T3[2] - oz; continue; } }
      const e = u * 4, x = q[e], y = q[e + 1], z = q[e + 2], w = q[e + 3], lx = pl.lt[b] * k, ly = pl.lt[b + 1] * k, lz = pl.lt[b + 2] * k, tx = 2 * (y * lz - z * ly), ty = 2 * (z * lx - x * lz), tz = 2 * (x * ly - y * lx); p[b] = p[u * 3] + lx + w * tx + y * tz - z * ty; p[b + 1] = p[u * 3 + 1] + ly + w * ty + z * tx - x * tz; p[b + 2] = p[u * 3 + 2] + lz + w * tz + x * ty - y * tx;
      const m = pl.mid[i]; if (m) { P.pose(this.bodies[m.b], T3, T4); hmul(TA, 0, T4, 0, m.back, 0); hmul(TB, 0, q, m.a * 4, m.fwd, 0); if (own) mixq(q, c, TB, T4, .5); else mixq(q, c, TB, TA, .5); if (own) { this.head[0] = T4[0]; this.head[1] = T4[1]; this.head[2] = T4[2]; this.head[3] = T4[3]; } continue; } if (own) continue;
      if (pl.mid[u] && pl.own[u] >= 0) hmul(q, c, this.head, 0, this.lq, c); else hmul(q, c, q, e, this.lq, c);
    }
    if (pl.human) this.twist(q, n); if (div !== 1) { const g = 1 / div; for (let i = 0; i < n * 3; i++) p[i] *= g; }
  }
  private head: Q4 = [0, 0, 0, 1];
  /** helper joints that keep the skin of the arms from wringing (rule of skeleton.json) */
  private twist(q: Float32Array | number[], n: number) {
    const ix = this.plan.ix, r = this.plan.lq, share = this.S.foreShare ?? .9; for (const s of SIDES) { const ut = ix['uptwist_' + s], ft = ix['foretwist_' + s], u = ix['upperarm_' + s], f = ix['forearm_' + s], h = ix['hand_' + s], c = ix['clavicle_' + s]; if (ut === undefined || ft === undefined || ut >= n || ft >= n) continue;
      const lu = mul(inv(at4(q, c)), at4(q, u)), a = twistX(mul(inv(at4(r, u)), lu)) * -.5, x = mul(at4(q, u), [Math.sin(a), 0, 0, Math.cos(a)]); q[ut * 4] = x[0]; q[ut * 4 + 1] = x[1]; q[ut * 4 + 2] = x[2]; q[ut * 4 + 3] = x[3];
      const lh = mul(inv(at4(q, f)), at4(q, h)), b = twistX(mul(lh, inv(at4(r, h)))) * share * .5, y = mul(at4(q, f), [Math.sin(b), 0, 0, Math.cos(b)]); q[ft * 4] = y[0]; q[ft * 4 + 1] = y[1]; q[ft * 4 + 2] = y[2]; q[ft * 4 + 3] = y[3]; }
  }

  // ---------------------------------------------------------------- called by the service after every step
  /** @internal solver iterations of its joints: a crowd in one heap gets fewer */ fine = 0;
  /** @internal */ steps(v: number) { if (v === this.fine) return; this.fine = v; for (const j of this.joints) if (j) this.P.n.joint_steps(j, v, v > 12 ? 8 : 5); }
  private wakeUp(k: number) { this.calm = 0; if (this.asleep || k > 0) { this.asleep = false; for (const b of this.bodies) this.P.wake(b); } if (this.damped) this.damp(false); }
  private damp(on: boolean) { this.damped = on; for (const b of this.bodies) { this.P.set(b, 'linDamp', on ? .9 : .05); this.P.set(b, 'angDamp', on ? 3.5 : .45); } }
  /** @internal */ step(dt: number, nap: boolean) {
    if (this.dead) return; const P = this.P; this.time += dt; if ((this.calm > .15 || this.asleep || this.afloat) && (P.tick + this.tbl) % 12 === 0) this.float(); if (this.asleep) { if (!P.awake(this.bodies[0]) && !P.awake(this.bodies[this.bodies.length >> 1])) return; this.asleep = false; } // touched by something: stays damped until it really moves
    if (this.held.size) return; let m = 0; const v = TV; for (let i = 0; i < this.bodies.length; i++) { P.vel(this.bodies[i], v); const s = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; if (s > m) m = s; } const slow = this.afloat ? 6e-4 : this.damped ? .2 : .11; if (m < slow) this.calm += dt; else this.calm = m > slow * 5 ? 0 : Math.max(0, this.calm - dt * 2);
    if (this.bracing > 0) { if (this.calm > .3) { this.relax(1); } else if (P.tick % 3 === 0) this.reflex(); }
    if (this.driven > 0) return; if (this.calm > .3 && !this.damped) this.damp(true); if (this.damped && this.calm === 0) this.damp(false); if (nap && this.calm > 1.1) { this.asleep = true; for (const b of this.bodies) P.sleep(b); }
  }
  remove() { if (this.dead) return; this.dead = true; this.P.rags.delete(this); for (const b of this.bodies) this.P.remove(b); this.P.n.group_free(this.tbl); this.tbl = 0; }
}
const T3 = [0, 0, 0], T4 = [0, 0, 0, 1], TV = [0, 0, 0], SIDES = ['l', 'r'] as const;
const TA = new Float32Array(4), TB = new Float32Array(4); type Num = Float32Array | number[];
/** o[i] = a[j] · b[k] (quaternions; o may be a or b) */
function hmul(o: Num, i: number, a: Num, j: number, b: Num, k: number) { const x = a[j], y = a[j + 1], z = a[j + 2], w = a[j + 3], X = b[k], Y = b[k + 1], Z = b[k + 2], W = b[k + 3]; o[i] = w * X + x * W + y * Z - z * Y; o[i + 1] = w * Y - x * Z + y * W + z * X; o[i + 2] = w * Z + x * Y - y * X + z * W; o[i + 3] = w * W - x * X - y * Y - z * Z; }
function mixq(o: Num, i: number, a: Num, b: Num, t: number) { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, u = 1 - t, x = a[0] * u + b[0] * s, y = a[1] * u + b[1] * s, z = a[2] * u + b[2] * s, w = a[3] * u + b[3] * s, l = 1 / Math.hypot(x, y, z, w); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l; }
function scaled(s: ShapeX, k: number): ShapeX { if (k === 1) return s; switch (s.type) { case 'box': return { type: 'box', half: [s.half[0] * k, s.half[1] * k, s.half[2] * k] }; case 'sphere': return { type: 'sphere', r: s.r * k }; case 'capsule': return { type: 'capsule', h: s.h * k, r: s.r * k }; case 'taper': return { type: 'taper', h: s.h * k, r1: s.r1 * k, r2: s.r2 * k }; default: return s; } }
/** distance between two segments */
function seg(p1: V3, q1: V3, p2: V3, q2: V3): number { const d1: V3 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2: V3 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r: V3 = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]], a = dot(d1, d1) || 1e-9, e = dot(d2, d2) || 1e-9, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b, cl = (x: number) => Math.max(0, Math.min(1, x)); let s = den > 1e-9 ? cl((b * f - c * e) / den) : 0, t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); } return Math.hypot(r[0] + d1[0] * s - d2[0] * t, r[1] + d1[1] * s - d2[1] * t, r[2] + d1[2] * s - d2[2] * t); }

/** pose = joints in world space; vel = velocity of the whole body or null (see RagOpt.prev for per-part speeds) */
export function createRagdoll(P: Phys, skel: RagSkel, pose: RagPose, vel?: V3Like | null, o: RagOpt = {}): Ragdoll { return new Ragdoll(P, skel, pose, vel ? { ...o, vel } : o); }
/** model space joints → world space joints (RagPose): root position, yaw or full rotation, size of the individual */
export function worldPose(mp: ArrayLike<number>, mq: ArrayLike<number>, pos: V3Like, quat: Q4Like, scale = 1, n = mq.length >> 2, out: { p: Float32Array; q: Float32Array } = { p: new Float32Array(n * 3), q: new Float32Array(n * 4) }): { p: Float32Array; q: Float32Array } {
  const x = quat[0], y = quat[1], z = quat[2], w = quat[3]; for (let i = 0; i < n; i++) { const b = i * 3, a = mp[b] * scale, c = mp[b + 1] * scale, d = mp[b + 2] * scale, tx = 2 * (y * d - z * c), ty = 2 * (z * a - x * d), tz = 2 * (x * c - y * a); out.p[b] = pos[0] + a + w * tx + y * tz - z * ty; out.p[b + 1] = pos[1] + c + w * ty + z * tx - x * tz; out.p[b + 2] = pos[2] + d + w * tz + x * ty - y * tx; hmul(out.q, i * 4, quat as number[], 0, mq as number[], i * 4); } return out;
}
/** The new root follows the pelvis and its axes are world-aligned. Rebase
 * the existing pose immediately so a second contact in the same tick
 * still sees each joint where the first impact happened. */
export function rebaseRagPose(pose: RagPose, body: { wp: Float32Array; wq: Float32Array; rx: number; ry: number; rz: number; scale: number; nEval: number }) {
  const { wp, wq, rx, ry, rz, nEval } = body, invScale = 1 / body.scale;
  for (let i = 0; i < nEval * 3; i += 3) {
    wp[i] = (pose.p[i] - rx) * invScale;
    wp[i + 1] = (pose.p[i + 1] - ry) * invScale;
    wp[i + 2] = (pose.p[i + 2] - rz) * invScale;
  }
  for (let i = 0; i < nEval * 4; i++) wq[i] = pose.q[i];
}
/** joints and capsules of the parts, for debugging and hit tests */
export function ragdollParts(skel: RagSkel) { return plan(skel).parts.map(p => ({ name: p.name, joint: p.j, parent: p.up, mass: p.m, shape: p.shape })); }
export type { Q4Like };
