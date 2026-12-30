// Names of places on a body: joints, the sockets of skeleton.json, and the words other areas and other rigs use for them.
import { J, SK, type SkelClass } from './skel';
/** joint, offset and rotation in the frame of the joint */ export interface Spot { j: number; off: number[] | null; q: Float32Array | null }
const WORDS: [RegExp, string][] = [[/^(lower_?arm|fore_?arm)/, 'forearm'], [/^(upper_?arm|arm)(?=_|$)/, 'upperarm'], [/^(shoulder|clavicle)/, 'clavicle'], [/^(up_?leg|upper_?leg|thigh)/, 'thigh'], [/^(leg|shin|calf|lower_?leg|knee)(?=_|$)/, 'calf'], [/^(ball|toes?)(?=_|$)/, 'toe'], [/^(foot|ankle)/, 'foot'], [/^(hand|wrist)/, 'hand'], [/^(hips?|pelvis|root|body)$/, 'pelvis'], [/^(torso|belly|stomach)$/, 'spine2']];
const names = new Map<string, string>();
/** any spelling → joint name of the rig (spine_03 → spine3, lowerarm_l → forearm_l, LeftHand → hand_l). Unknown names stay as they are */
export function boneName(n: string): string {
  let r = names.get(n); if (r !== undefined) return r; r = n; if (SK.ix[n] === undefined) {
    let s = n.replace(/^mixamorig:?/i, '').replace(/^(left|right)(.*)$/i, (_, a, b) => `${b}_${a[0].toLowerCase()}`).replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[.\s-]/g, '_').replace(/^_|_$/g, ''); const sp = /^spine_?0?(\d)?$/.exec(s); if (sp) s = 'spine' + Math.min(3, Math.max(1, +(sp[1] ?? 2))); else if (/^neck/.test(s)) s = 'neck'; else if (s === 'chest') s = 'spine3'; else for (const [re, w] of WORDS) if (re.test(s)) { s = s.replace(re, w); break; }
    if (SK.ix[s] === undefined && SK.ix[s + '_l'] !== undefined) s += '_l'; if (SK.ix[s] !== undefined) r = s; } names.set(n, r); return r;
}
const cache = new Map<string, Spot>();
/** sockets whose name is also a joint are reached by another word */ const OTHER: Record<string, string> = { sole_l: 'foot_l', sole_r: 'foot_r', throat: 'neck', wrist_grip_l: 'grip_l', wrist_grip_r: 'grip_r' };
/** place on a body of these proportions */
export function spot(name: string, cls: SkelClass): Spot {
  const key = cls.name + '|' + name; let s = cache.get(key); if (s) return s; const k = OTHER[name] ?? (SK.ix[name] === undefined ? name : ''), S = k ? SK.sockets[k] : undefined;
  if (S?.joint) { const h = S.classPos?.[cls.name] ?? S.pos.map((v: number) => v * (SK.sockets.handScale?.[cls.name] ?? 1)); s = { j: SK.ix[S.joint], off: h, q: Float32Array.from(S.quat) }; }
  else if (name === 'eyes') { const a = J.eye_l * 3, b = J.eye_r * 3, t = cls.t; s = { j: J.head, off: [(t[a] + t[b]) / 2, (t[a + 1] + t[b + 1]) / 2, 0], q: Float32Array.from(SK.sockets.glasses?.quat ?? [0, 0, 0, 1]) }; }
  else s = { j: SK.ix[boneName(name)] ?? J.head, off: null, q: null }; cache.set(key, s); return s;
}
