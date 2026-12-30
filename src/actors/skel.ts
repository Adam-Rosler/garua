// Canonical human rig (public/chars/skeleton.json): joint table, proportion classes, bind data.
import { loadJSON } from '../core/gbin'; import { qMul, qRot, type F32 } from './qmath';
export const NJ = 64, NCORE = 26, NBODY = 54;
/** joint indices (order is part of the data contract) */
export const J = { pelvis: 0, spine1: 1, spine2: 2, spine3: 3, neck: 4, head: 5, clavicle_l: 6, upperarm_l: 7, forearm_l: 8, hand_l: 9, clavicle_r: 10, upperarm_r: 11, forearm_r: 12, hand_r: 13, thigh_l: 14, calf_l: 15, foot_l: 16, toe_l: 17, thigh_r: 18, calf_r: 19, foot_r: 20, toe_r: 21, uptwist_l: 22, foretwist_l: 23, uptwist_r: 24, foretwist_r: 25, thumb1_l: 26, index1_l: 29, middle1_l: 32, ring1_l: 35, pinky1_l: 38, thumb1_r: 40, index1_r: 43, middle1_r: 46, ring1_r: 49, pinky1_r: 52, jaw: 54, lip_lower: 55, lip_upper: 56, mouth_l: 57, mouth_r: 58, eye_l: 59, eye_r: 60, lids: 61, brow_l: 62, brow_r: 63 } as const;
export interface Capsule { joint: string; to: string | null; length?: number; radius: number; center?: number[] }
export interface SkelClass { name: string; sex: 'm' | 'f'; /** local bind */ t: F32; r: F32; /** inverse bind, row-major 3×4 per joint */ ib: F32; /** model-space bind */ wp: F32; wq: F32; pelvisH: number; leg: number; thigh: number; calf: number; arm: number; upper: number; fore: number; eyeH: number; footH: number; toeH: number; capsules: Capsule[]; /** ball and heel in the foot joint frame */ heel: number[]; ball: number[]; toeLen: number }
export interface Skeleton { names: string[]; ix: Record<string, number>; par: Int16Array; mirror: Int16Array; classes: Record<string, SkelClass>; foreShare: number; facePoses: Record<string, any>; sockets: Record<string, any>; raw: any }
export const PAR = new Int16Array(NJ);
export let SK: Skeleton;
export async function loadSkeleton(): Promise<Skeleton> {
  const s = await loadJSON<any>('chars/skeleton.json', 5); const names = s.joints.map((j: any) => j.name), ix: Record<string, number> = {}; names.forEach((n: string, i: number) => { ix[n] = i; PAR[i] = s.joints[i].parent; });
  for (const k in J) if (ix[k] !== (J as any)[k]) throw new Error(`skeleton.json: joint ${k} moved from ${(J as any)[k]} to ${ix[k]}`);
  const classes: Record<string, SkelClass> = {}; const o = new Float32Array(4), dist = (a: F32, i: number) => Math.hypot(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  for (const c in s.classes) {
    const C = s.classes[c], t = new Float32Array(C.t), r = new Float32Array(C.r), ib = new Float32Array(C.invBind), wp = new Float32Array(NJ * 3), wq = new Float32Array(NJ * 4);
    for (let i = 0; i < NJ; i++) { const p = PAR[i]; if (p < 0) { wp.set(t.subarray(0, 3)); wq.set(r.subarray(0, 4)); continue; } qRot(o, 0, wq, p * 4, t[i * 3], t[i * 3 + 1], t[i * 3 + 2]); for (let a = 0; a < 3; a++) wp[i * 3 + a] = wp[p * 3 + a] + o[a]; qMul(wq, i * 4, wq, p * 4, r, i * 4); }
    const thigh = dist(t, J.calf_l), calf = dist(t, J.foot_l), upper = dist(t, J.forearm_l), fore = dist(t, J.hand_l), footH = C.footHeight;
    // foot frame: X down, Y forward. ball = toe joint, heel = 5.5 cm behind the ankle on the ground
    classes[c] = { name: c, sex: C.sex, t, r, ib, wp, wq, pelvisH: C.pelvisHeight, leg: thigh + calf, thigh, calf, arm: upper + fore, upper, fore, eyeH: C.eyeHeight, footH, toeH: C.toeHeight, capsules: C.capsules, heel: [footH, -.055 * footH / .1, 0], ball: [t[J.toe_l * 3], t[J.toe_l * 3 + 1], t[J.toe_l * 3 + 2]], toeLen: .06 * footH / .1 };
  }
  SK = { names, ix, par: PAR, mirror: Int16Array.from(s.joints.map((j: any) => j.mirror)), classes, foreShare: s.twist?.foreShare ?? .9, facePoses: s.facePoses ?? {}, sockets: s.sockets ?? {}, raw: s }; return SK;
}
/** full forward kinematics of the first n joints: local (lq, lt) → model space (wp, wq) */
export function fk(lq: F32, lt: F32, wp: F32, wq: F32, n: number, from = 0) {
  if (from === 0) { wp[0] = lt[0]; wp[1] = lt[1]; wp[2] = lt[2]; wq[0] = lq[0]; wq[1] = lq[1]; wq[2] = lq[2]; wq[3] = lq[3]; from = 1; }
  for (let i = from; i < n; i++) fk1(lq, lt, wp, wq, i);
}
export function fk1(lq: F32, lt: F32, wp: F32, wq: F32, i: number) {
  const p = PAR[i], a = p * 4, b = i * 4, c = i * 3, e = p * 3, ax = wq[a], ay = wq[a + 1], az = wq[a + 2], aw = wq[a + 3], x = lt[c], y = lt[c + 1], z = lt[c + 2];
  const tx = 2 * (ay * z - az * y), ty = 2 * (az * x - ax * z), tz = 2 * (ax * y - ay * x); wp[c] = wp[e] + x + aw * tx + ay * tz - az * ty; wp[c + 1] = wp[e + 1] + y + aw * ty + az * tx - ax * tz; wp[c + 2] = wp[e + 2] + z + aw * tz + ax * ty - ay * tx;
  const bx = lq[b], by = lq[b + 1], bz = lq[b + 2], bw = lq[b + 3]; wq[b] = aw * bx + ax * bw + ay * bz - az * by; wq[b + 1] = aw * by - ax * bz + ay * bw + az * bx; wq[b + 2] = aw * bz + ax * by - ay * bx + az * bw; wq[b + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
