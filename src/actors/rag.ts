// Falling, lying and getting up. The limp body is simulated by src/phys/ragdoll.ts; here is everything around it: handing the moving pose over, following it, gathering the limbs and standing up from the back or the front.
import type { V3Like } from '../core/types'; import type { Human } from './human'; import type { Clip } from './clips'; import { normalisePose } from './clips'; import { NBODY, NJ, PAR, SK, fk, type SkelClass } from './skel'; import { rebaseRagPose, worldPose, type RagSkel, type Ragdoll } from '../phys/ragdoll'; import { LQ, LT, clamp, refk, sat, wrapPi } from './pose'; import { qMulInvA, qRot, qSet, type F32 } from './qmath';
const skels = new Map<SkelClass, RagSkel>(); export const skelOf = (c: SkelClass): RagSkel => { let s = skels.get(c); if (!s) skels.set(c, s = { names: SK.names, par: SK.par, wp: c.wp, wq: c.wq, rig: 'human', capsules: c.capsules, foreShare: SK.foreShare }); return s; };
const pose = () => ({ p: new Float32Array(NJ * 3), q: new Float32Array(NJ * 4) }), N0 = pose(), N1 = pose(), T = new Float32Array(16), A = new Float32Array(NBODY * 4), FACE = Int16Array.from({ length: 10 }, (_, i) => i + 54), B = [0, 0, 0], O = [0, 0, 0], QI = [0, 0, 0, 1];
/** fall: simulated · gather: muscles pull the limbs into the first pose of the get-up clip */
export class Rag { t = 0; state: 'fall' | 'gather' = 'fall'; gt = 0; clip: Clip | null = null; aim: { p: Float32Array; q: Float32Array } | null = null; /** somebody asked for getting up */ want = false; wt = 0; yaw = 0; done = false; still = 0; /** how often a dead body was tipped over */ tip = 0; /** pose of the frame before (while the limbs are gathered), for the speed at the hand-over */ pp = new Float32Array(NBODY * 3); pq = new Float32Array(NBODY * 4); pr = [0, 0, 0]; pdt = 0; /** origin of the shown pose */ at = [0, 0, 0]; constructor(public R: Ragdoll) { } }
/** starts (or pushes) the limp body. false = no physics */
export function startRag(h: Human, j?: V3Like, bone?: string, vel?: V3Like): boolean {
  const P: any = h.ctx.physics, dead = !h.alive || h.hp <= 0;
  if (h.rag) {
    const G = h.rag;
    // A second knock during get-up must release the joint motors. Otherwise
    // the last target keeps pulling against the hit and prevents settling.
    if (dead || G.state === 'gather') G.R.relax(1);
    G.state = 'fall'; G.want = false; G.done = false;
    G.gt = G.wt = G.pdt = 0;
    if (vel) { const v = G.R.velocity(O); G.R.push([vel[0] - v[0], vel[1] - v[1], vel[2] - v[2]]); }
    if (j) G.R.hit(bone, j);
    return true;
  }
  if (!P?.ragdoll || !P.J) return false; if (h.nEval < NJ) h.evaluate(0, NJ, false, 0); h.root(); const S = h.scale, now = worldPose(h.wp, h.wq, [h.rx, h.ry, h.rz], h.rootQ as any, S, NJ, N0), o = h.or, hist = h.odt > .003 && h.odt < .07, prev = hist ? worldPose(h.op, h.oq, [o[0], o[1], o[2]], [o[4], o[5], o[6], o[7]], S, NJ, N1) : undefined;
  if (h.body !== undefined && h.kind !== 'player') P.enable?.(h.body, false);
  const R: Ragdoll = P.ragdoll(skelOf(h.cls), now, { prev, dt: h.odt, vel: hist ? undefined : [h.mv[0], h.vyVel, h.mv[1]], scale: S, entity: h, tone: dead ? 0 : h.stun > 3 ? .12 : .5 }); h.rag = new Rag(R); h.ragdoll = true; h.gettingUp = false; h.anchor = null; h.clear(); h.off.fill(0); h.offV.fill(0); h.moving = h.running = false; h.mode.key = ''; h.mode.sOn = false; h.mode.pitch = 0;
  if (vel) { const v = R.velocity(O); R.push([vel[0] - v[0], vel[1] - v[1], vel[2] - v[2]]); }
  if (j) { // somebody thrown off a bike already has the speed that the impulse describes
    const dv = Math.hypot(j[0], j[1], j[2]) / R.mass; let k = 1; if (dv > 2.5) { const v = R.velocity(O), al = (v[0] * j[0] + v[1] * j[1] + v[2] * j[2]) / (dv * R.mass); if (al > 0) k = clamp(1 - al / dv, 0, 1); } if (k > .02) R.hit(bone, k < 1 ? [j[0] * k, j[1] * k, j[2] * k] : j); }
  followRag(h, 0);
  rebaseRagPose(now, h);
  return true;
}
/** per frame: where the body is, when it gets up */
export function followRag(h: Human, dt: number) {
  const G = h.rag!, R = G.R, P: any = h.ctx.physics; G.t += dt; P.pose(R.body('pelvis'), B, QI); if (!isFinite(B[0])) return; const p = h.pos, g = h.svc.ground(B[0], B[1], B[2], T, h) ? T[0] : B[1] - .2; h.rx = B[0]; h.ry = B[1] - .1; h.rz = B[2]; qSet(h.rootQ, 0, 0, 0, 0, 1);
  if (h.kind !== 'player') { const moved = Math.abs(p[0] - B[0]) + Math.abs(p[2] - B[2]) + Math.abs(p[1] - g) > .002; p[0] = B[0]; p[1] = g; p[2] = B[2]; if (moved) h.svc.moved(h); } h.vis[0] = p[0]; h.vis[1] = p[1]; h.vis[2] = p[2]; const v = R.velocity(O); for (let i = 0; i < 3; i++) h.vel[i] = v[i];
  if (dt <= 0) return; if (!h.alive || h.hp <= 0) { G.want = false; if (G.state === 'gather') { G.state = 'fall'; R.relax(1); } if (G.tip < 5 && R.calm > .08 && B[1] - g > .24 * h.scale) { /* nobody dead stays up in a bridge over folded legs: the hips tip over to one side */ const y = R.lying().yaw, k = (h.seed & 1 ? 1 : -1) * R.mass * (.45 + .2 * G.tip++); R.hit('pelvis', [Math.cos(y) * k, 0, -Math.sin(y) * k]); } return; }
  if (G.state === 'fall') { const auto = h.kind !== 'player' && h.stun <= 0 && !h.stay && R.settled; if (G.want) G.wt += dt; const sp = Math.hypot(v[0], v[1], v[2]); if (auto || G.want && (R.calm > .1 || sp < .5 && G.t > .5 || G.wt > 2.5 && sp < 2)) gather(h, G); }
  else { G.gt += dt; if (G.gt > .6) rise(h, G); }
}
/** choose the clip and its first pose */
function gather(h: Human, G: Rag) {
  const L = G.R.lying(), back = L.up >= 0, c = h.svc.resolve(back ? 'getup_b' : 'getup_f', h.sex); if (!c || !h.lib.open(c)) { release(h, .5); return; } h.lib.analyse(c); G.clip = c; G.yaw = back ? L.yaw + Math.PI : L.yaw; G.state = 'gather'; G.gt = 0;
  A.fill(0); T[0] = T[1] = T[2] = 0; h.lib.add(c, 0, 1, A, NBODY, T, 1); normalisePose(A, NBODY, h.cls.r); LQ.set(h.cls.r); LQ.set(A); LT.set(h.cls.t); LT[0] = T[0]; LT[1] = T[1]; LT[2] = T[2]; const wp = G.aim?.p ?? new Float32Array(NJ * 3), wq = G.aim?.q ?? new Float32Array(NJ * 4); fk(LQ, LT, wp, wq, NJ); const y = [0, Math.sin(G.yaw / 2), 0, Math.cos(G.yaw / 2)]; G.aim = worldPose(wp.slice(), wq.slice(), h.pos, y, h.scale, NJ, { p: wp, q: wq });
}
/** every physics step */
export function driveRag(h: Human, dt: number) { const G = h.rag; if (!G || G.state !== 'gather' || !G.aim) return; const u = sat(G.gt / .5); G.R.drive(G.aim, .03 + .4 * u * u * (3 - 2 * u), dt); }
/** from the simulated pose into the clip, without a jump: the clip's root is put under the hips as they are */
function rise(h: Human, G: Rag) {
  const c = G.clip!, k = h.cls.pelvisH / SK.classes[c.cls].pelvisH * h.scale, y = G.yaw, s = Math.sin(y), cs = Math.cos(y), px = c.P[0] * k, pz = c.P[2] * k, x = h.rx + h.wp[0] * h.scale - (px * cs + pz * s), z = h.rz + h.wp[2] * h.scale - (-px * s + pz * cs), py = h.ry + h.wp[1] * h.scale, g = h.svc.ground(x, py, z, T, h) ? T[0] : h.pos[1];
  if (G.pdt > 0) { history(h, x, g, z, y, G.pp, G.pq, G.pr); const t = h.p0; h.p0 = h.p1; h.p1 = t; } history(h, x, g, z, y); if (G.pdt > 0) { h.pn = 2; h.pdt = G.pdt; } end(h); h.ragdoll = false; h.gettingUp = true; h.anchor = [x, g, z]; h.yaw = h.vyaw = wrapPi(y); h.vyr = 0; h.quat[0] = h.quat[2] = 0; h.vis[0] = x; h.vis[1] = g; h.vis[2] = z; for (const f of h.feet) f.valid = false; h.pelv.fill(0); h.odt = 0;
  h.play({ clip: c.name, root: 'move', fade: .55, hold: false, speed: h.hp < 35 ? .82 : h.hurry ? 1.25 : 1.05, onEnd: () => { h.gettingUp = false; h.settleAnchor(); } });
}
function end(h: Human) { h.rag!.R.remove(); h.rag = null; h.svc.limpEnd(h); if (h.body !== undefined && h.kind !== 'player') (h.ctx.physics as any)?.enable?.(h.body, true); }
/** a fall without simulation (no physics yet, too many at once, far away): the clip that fits the push */
export function fallClip(h: Human, j?: V3Like) {
  const dead = !h.alive || h.hp <= 0, s = Math.sin(h.vyaw), c = Math.cos(h.vyaw), x = j ? j[0] * c - j[2] * s : 0, z = j ? j[0] * s + j[2] * c : -1, front = z > 0 && z > Math.abs(x) * .4, n = dead ? Math.abs(x) > Math.abs(z) * 1.3 ? 'death_side' : front ? 'death_f' : 'death_b' : front ? 'death_f' : 'knockdown_b';
  h.clear(); h.ragdoll = true; h.gettingUp = false; h.anchor = null; const d = h.svc.duration(n, h.sex); h.fall = { t: 0, dur: d || .5, front, dead, want: false }; if (d) h.play({ clip: n, hold: true, fade: .16, root: h.kind === 'player' ? 'offset' : 'move' });
}
/** … and the way up again */
export function riseClip(h: Human) { const F = h.fall; if (!F) return; h.fall = null; h.ragdoll = false; h.gettingUp = true; h.play({ clip: F.front ? 'getup_f' : 'getup_b', root: h.kind === 'player' ? 'offset' : 'move', fade: .3, onEnd: () => { h.gettingUp = false; } }); }
/** the shown pose becomes the past of a body whose root is at (x, y, z) with heading r */
export function history(h: Human, x: number, y: number, z: number, r: number, wp = h.wp, wq = h.wq, at: ArrayLike<number> = [h.rx, h.ry, h.rz]) {
  const q = T, S = h.scale, p = h.p1, rq = h.rootQ; qSet(q, 0, 0, Math.sin(r / 2), 0, Math.cos(r / 2)); if (h.nEval < NBODY) { h.evaluate(0, NBODY, false, 0); }
  // root → world of the shown pose, then into the new root
  W4[0] = rq[0]; W4[1] = rq[1]; W4[2] = rq[2]; W4[3] = rq[3]; qMulInvA(q, 4, q, 0, W4, 0); mul(p, 0, q, 4, wq, 0); for (let j = 1; j < NBODY; j++) qMulInvA(p, j * 4, wq, PAR[j] * 4, wq, j * 4);
  qRot(q, 8, W4, 0, wp[0] * S, wp[1] * S, wp[2] * S); const dx = at[0] + q[8] - x, dy = at[1] + q[9] - y, dz = at[2] + q[10] - z, s = Math.sin(-r), c = Math.cos(-r), b = NBODY * 4; p[b] = (dx * c + dz * s) / S; p[b + 1] = dy / S; p[b + 2] = (-dx * s + dz * c) / S; h.pn = 1;
}
const W4 = new Float32Array(4); const mul = (o: F32, oi: number, a: F32, ai: number, b: F32, bi: number) => { const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3]; o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz; };
/** ends the simulation at once: the body eases into whatever comes next where pos is */
export function release(h: Human, fade = .5) { const G = h.rag; if (!G) return; poseRag(h, NJ, 0); history(h, h.pos[0], h.pos[1], h.pos[2], h.yaw); end(h); h.ragdoll = false; h.gettingUp = false; h.anchor = null; h.vyaw = h.yaw; h.vyr = 0; h.vis[0] = h.pos[0]; h.vis[1] = h.pos[1]; h.vis[2] = h.pos[2]; for (const f of h.feet) f.valid = false; h.odt = 0; h.nextIdle(true); h.blend(fade); }
/** simulated joints → pose of the frame */
export function poseRag(h: Human, n: number, dt: number) {
  const G = h.rag!, R = G.R, o = h.rx + h.ry * 7 + h.rz * 13; if (R.asleep && G.still === o && h.nEval >= n) { if (n > NBODY && h.alive) face(h, dt); return; } if (G.state === 'gather' && dt > 0 && h.nEval >= NBODY) { G.pp.set(h.wp.subarray(0, NBODY * 3)); G.pq.set(h.wq.subarray(0, NBODY * 4)); G.pr[0] = G.at[0]; G.pr[1] = G.at[1]; G.pr[2] = G.at[2]; G.pdt = dt; } G.at[0] = B[0] = h.rx; G.at[1] = B[1] = h.ry; G.at[2] = B[2] = h.rz; R.poseOut(h.wp, h.wq, n, B, h.scale); if (n > NBODY) face(h, dt); G.still = R.asleep ? o : NaN;
}
function face(h: Human, dt: number) { LT.set(h.cls.t); h.svc.face(h, dt); refk(LQ, LT, h.wp, h.wq, FACE); }
