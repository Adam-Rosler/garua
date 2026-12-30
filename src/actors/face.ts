// Life in the face: eyes that jump and rest, lids that go with them, blinks, speech out of the text of the line, expressions.
import type { Human } from './human'; import { J } from './skel'; import { qAxis, qMul, qRot, qSet, type F32 } from './qmath'; import { LQ, LT, clamp, hl, sat } from './pose'; import { toModel, toWorld } from './upper'; import { Rng, hash32 } from '../core/rng';
import { M, MOUTH_N, babble, hear, mouthAt, track, type Track } from './mouth';
const S = new Float32Array(16), fq = new Float32Array(40), fo = new Float32Array(30), D2R = Math.PI / 180;
/** channels: jaw open (deg), corner up, corner out, corner back, lower lip down, lower lip out, upper lip up, brows up, brows in, lids (0 open … 1 shut) — millimetres */
const N = 10; const EX: Record<string, number[]> = {
  neutral: [0, 0, 0, 0, 0, 0, 0, 0, 0, .02],
  smile: [.5, 5.6, 5.8, 3.4, -.2, 0, 1, .8, 0, .2], // a smile that is meant narrows the eyes
  laugh: [6.5, 6.4, 6.8, 3.4, .5, 0, 2, 1.4, 0, .34],
  happy: [.3, 3.8, 4.2, 2.4, -.2, 0, .5, .8, 0, .13],
  sad: [.2, -4.2, -.8, 0, -.9, .9, 0, 2, 2.2, .14],
  angry: [.2, -2.4, -1, 0, -1, -.4, -.3, -5, 2.6, .15], // lips pressed together
  scared: [4.5, -1.4, 1.6, 0, .8, 0, .6, 5.6, 1, -.12],
  surprised: [6, 0, -1.4, 0, .3, 0, .4, 6.4, 0, -.13],
  pain: [3.6, 1.4, 4.4, 1, .6, 0, 1.8, -4.4, 2.2, .46],
  disgust: [.3, -1.6, .4, 0, -.7, .8, 2.6, -2.8, 1.4, .2],
  tired: [.4, -1, 0, 0, 0, 0, 0, -.8, 0, .24], drunk: [1.6, .8, 0, 0, .4, 0, 0, .5, 0, .28], dead: [3.4, -.8, -.4, 0, .4, 0, 0, 0, 0, .36], asleep: [1, -.4, 0, 0, 0, 0, 0, 0, 0, 1], focus: [0, -.3, -.6, 0, -.2, 0, 0, -2.6, 1, .13],
};
/** degrees of the lid joint from open to shut, how much further in the last part, how far forward (mm), and how far the eyeball goes back under it (mm): on 13 heads it came through the shut lid */ export const LID: { shut: number; over: number; lift: number; back: number } = { shut: 46, over: 10, lift: 2.2, back: 2 };
/** the lower lip sinks this much per degree of the jaw (mm): what closing the lips has to win back */ const DROP = 1.8;
/** seconds the lips are ahead of the sound */ const LEAD = .02;

export class Face {
  /** expression in two steps, so that it sets in softly */ pre = new Float32Array(N); cur = new Float32Array(N);
  // blinks
  blink = 0; next = 1; dbl = false; deep = 1;
  // gaze: seconds to the next jump, offset on the target (right, up), eyes now (rad), jump under way: from, time, length
  sac = 0; tx = 0; ty = 0; ey = 0; ep = 0; sy = 0; sp = 0; st = 1; sd = .04; fix = new Float32Array(3); has = false; /** looks past the other person for a moment */ away = 0; ay = 0; ap = 0; wy = 0; wp = 0;
  // speech
  lvl = 0; hold = 0; key: any = null; tk: Track | null = null; ti = 0; tt = 0; mouth = new Float32Array(MOUTH_N); /** brows go up with a stressed word */ beat = 0; beatV = 0; beatT = 0;
  /** clock of the small movements, one half of the face stronger than the other */ clock = 0; lop = 0; ph = -1;
}

// ------------------------------------------------------------------ speech
const tracks = new Map<string, Track | null>();
function laid(id: string, text: string, dur: number, pcm: any, core: any): Track | null {
  const k = id + '|' + text; let t = tracks.get(k); if (t !== undefined) return t;
  let au = null; if (pcm?.state === 2 && core?.shared && core.mem) try { au = hear(new Int16Array(core.mem.buffer, pcm.ptr, pcm.len * pcm.ch), pcm.ch, pcm.len / Math.max(.05, pcm.dur)); } catch { /* spread evenly */ }
  t = track(text, dur, au); if (tracks.size > 40) tracks.delete(tracks.keys().next().value!); tracks.set(k, t); return t;
}
/** which sentence comes out of this mouth, and where in it are we → f.tk, f.tt; false = the mouth is closed */
function speech(h: Human, f: Face, dt: number): boolean {
  const c = h.ctx as any, sp = h.speaking; if (sp > .02) f.hold = .22; else f.hold -= dt; if (f.hold <= 0) { f.key = null; f.tk = null; return false; }
  const L = c.audio?.speech?.active; let talk: any = null; if (L) for (let i = 0; i < L.length; i++) if (L[i].e === h && L[i].lips) { talk = L[i]; break; }
  const now = talk?.s ? null : c.game?.dialog?.now, line = now && now.ent === h ? now : null, key = talk?.s ? talk : line ?? h;
  if (key !== f.key) { f.key = key; f.tk = null; f.ti = 0; f.tt = 0; }
  if (talk?.s) { // a recording: its own clock
    const s = talk.s, r = talk.r; if (!r) return false; if (s.loading) return false;
    f.tk ??= laid(r.id, r.es, s.pcm?.dur || s.dur || r.dur, s.pcm, c.audio.core); f.tt = (s.start || 0) + s.age * (s.rate || 1);
  } else if (line) { f.tk ??= laid(line.line.id, line.line.es, line.dur, null, null); f.tt = line.t; }
  else { f.tt += dt; if (!f.tk || f.tt > f.tk.dur) { const s = babble(() => h.rng.next()); f.tk = track(s, s.length * .067); f.tt = 0; f.ti = 0; } }
  return !!f.tk;
}
/** raised brows on the words that matter, a blink where a sentence ends */
function accents(h: Human, f: Face, i: number) {
  const T = f.tk!; if (i === f.ti) return; f.ti = i; const s = T.str[i];
  if (s && (s === 2 ? h.rng.bool(.55) : h.rng.bool(.16))) f.beatT = Math.max(f.beatT, s === 2 ? .2 : .14);
  if (T.p[i] === 0 && T.t[i + 1] - T.t[i] > .12 && f.blink <= 0 && f.next > .3 && h.rng.bool(.4)) f.next = .05;
}

// ------------------------------------------------------------------ gaze
/** the next resting point. A listener is looked at eye by eye with a glance at the mouth; whoever speaks looks past the other one now and then */
function pickFix(h: Human, f: Face, hd: number, ex: number, ey: number, ez: number, talks: boolean) {
  const r = h.rng, tgt = h.target;
  if (tgt) {
    const free = !!h.lookAt && !h.aimAt && h.kind !== 'vehicle'; if (f.away > 0) f.away = 0; else if (free && r.bool(talks ? .3 : .09)) { f.away = 1; f.ay = (r.bool() ? 1 : -1) * r.range(.12, .26); f.ap = r.range(-.12, .1); f.sac = r.range(.45, 1.3); return; }
    f.sac = r.range(.5, 1.9); const w = r.next(); f.tx = w < .4 ? -.032 : w < .8 ? .032 : 0; f.ty = w < .8 ? 0 : -.06; return;
  }
  f.away = 0; f.sac = r.range(.35, 2.6); const s = h.moving ? .5 : 1, d = h.moving ? 9 : 3.4; qRot(S, 0, h.wq, hd, r.gauss(-.05, .07) * s, 1, r.gauss(0, .15) * s); toWorld(h, ex + S[0] * d, ey + S[1] * d, ez + S[2] * d, f.fix); f.has = true;
  if (r.bool(.18) && f.blink <= 0 && f.next > .4) f.next = 0;
}
/** eyes → f.ey, f.ep (radians in the head); returns how far they turn towards each other */
function gaze(h: Human, f: Face, dt: number, talks: boolean): number {
  const r = h.rng, wp = h.wp, wq = h.wq, t = h.cls.t, hd = J.head * 4, e0 = J.eye_l * 3; qRot(S, 0, wq, hd, t[e0], t[e0 + 1], 0); const ex = wp[J.head * 3] + S[0], ey = wp[J.head * 3 + 1] + S[1], ez = wp[J.head * 3 + 2] + S[2];
  f.sac -= dt; const tgt = h.target; let pick = f.sac <= 0 || !f.has || !tgt && f.away > 0;
  if (!pick && !tgt) { toModel(h, f.fix[0], f.fix[1], f.fix[2], S, 4); headDir(wq, hd, S[4] - ex, S[5] - ey, S[6] - ez); pick = Math.abs(S[8]) > .42 || S[9] > .34 || S[9] < -.44; }
  if (pick) pickFix(h, f, hd, ex, ey, ez, talks);
  let dist = 3; if (tgt) { f.fix[0] = tgt[0]; f.fix[1] = tgt[1]; f.fix[2] = tgt[2]; f.has = true; }
  toModel(h, f.fix[0], f.fix[1], f.fix[2], S, 4); headDir(wq, hd, S[4] - ex, S[5] - ey, S[6] - ez); dist = Math.max(.25, Math.hypot(S[4] - ex, S[5] - ey, S[6] - ez)); let yaw = S[8], pit = S[9];
  if (tgt) { const k = 1 / dist; yaw += f.tx * k; pit += f.ty * k; if (f.away > 0) { yaw += f.ay; pit += f.ap; } } yaw = clamp(yaw, -.6, .6); pit = clamp(pit, -.46, .38); const G = h.up.gaze; G[0] = f.fix[0]; G[1] = f.fix[1]; G[2] = f.fix[2];
  // a jump starts when the wanted direction leaps, not when it glides; 21 ms + 2.2 ms per degree
  const leap = Math.abs(yaw - f.wy) + Math.abs(pit - f.wp); f.wy = yaw; f.wp = pit;
  if (leap > .02 && leap > dt * 6) { const a = Math.hypot(yaw - f.ey, pit - f.ep) / D2R; f.sy = f.ey; f.sp = f.ep; f.st = 0; f.sd = .021 + .0022 * a; if (a > 18 && f.blink <= 0 && r.bool(.45)) f.next = 0; }
  if (f.st < 1) { f.st = Math.min(1, f.st + dt / f.sd); const u = f.st, k = u * u * u * (u * (u * 6 - 15) + 10); f.ey = f.sy + (yaw - f.sy) * k; f.ep = f.sp + (pit - f.sp) * k; } else { f.ey = yaw; f.ep = pit; }
  return Math.min(.09, .031 / dist);
}

// ------------------------------------------------------------------ one frame
export function face(h: Human, dt: number) {
  const f = h.fc, r: Rng = h.rng, t = h.cls.t, b = h.cls.r, dead = !h.alive;
  if (f.ph < 0) { const q = new Rng(hash32(h.seed, 401)); f.ph = q.next() * 40; f.lop = clamp(q.gauss(0, .1), -.18, .18); f.deep = q.range(.94, 1.06); }
  if (!dead) f.clock += dt;
  // ---- expression
  const E = EX[dead ? 'dead' : h.expression ?? h.mood ?? 'neutral'] ?? EX.neutral, k1 = hl(dt, .05), k2 = hl(dt, .055), c = f.cur; for (let i = 0; i < N; i++) { f.pre[i] += (E[i] - f.pre[i]) * k1; c[i] += (f.pre[i] - c[i]) * k2; }
  // ---- clip face (laughter, talk gestures carry their own lips and brows)
  const lib = h.lib; let have = false; const a = h.act, m = h.idleC; if (a && a.low > .5) have = lib.faceAt(a.c, a.t, fq, fo); else if (!h.moving && m) have = lib.faceAt(m, h.idleT, fq, fo);
  // ---- speech
  const on = !dead && speech(h, f, dt), o = f.mouth; f.lvl += ((on ? 1 : 0) - f.lvl) * hl(dt, on ? .03 : .07); if (f.lvl < .004) f.lvl = 0;
  if (on) accents(h, f, mouthAt(f.tk!, f.tt + LEAD, o, f.ti));
  else if (!dead && h.speaking > .02) { /* a cry without words */ o.fill(0); o[M.jaw] = 13 * sat(h.speaking); o[M.lift] = 1; f.lvl = Math.max(f.lvl, .5); }
  else if (f.lvl > 0) { const k = hl(dt, .06); for (let i = 0; i < MOUTH_N; i++) o[i] -= o[i] * k; }
  const L = f.lvl, force = .82 + .3 * sat(h.speaking) + (h.expression === 'angry' || h.expression === 'scared' || h.expression === 'laugh' ? .12 : 0), seal = sat((o[M.seal] - .12) / .6) * L, bite = sat((o[M.bite] - .15) / .6) * L * (1 - seal), wide = o[M.wide] * L, rnd = o[M.round] * L;
  // the open mouth of an expression gives way to the words
  const jaw = Math.max(0, c[0] * (1 - .75 * L) + o[M.jaw] * L * force), shut = Math.max(seal, bite * .72);
  const n1 = L > 0 || dead ? 0 : 1, q = f.clock + f.ph, w0 = Math.sin(q * .83) + Math.sin(q * 1.37 + 2), w1 = Math.sin(q * .61 + 4) + Math.sin(q * 1.09), w2 = Math.sin(q * .47 + 1) + Math.sin(q * 1.71 + 5), live = dead ? 0 : .16;
  const cu = c[1] * (1 - rnd * .4) + w0 * live * n1, co = c[2] * (1 - rnd * .6) + wide * 2.6 - rnd * 4.4 - seal * .5, cb = c[3] + wide * .8 - rnd * 2.4;
  const down = c[4] * (1 - shut) - jaw * DROP * shut - seal * 1.5, lo = c[5] * (1 - .5 * L) + rnd * 3.4 - seal * .5 - bite * 2.6, uu = c[6] * (1 - seal) + (o[M.lift] * (1 - shut) + bite * .5) * L - seal * .9;
  if (f.beatT > 0) f.beatT -= dt; { /* spring of the brows */ const x = (f.beatT > 0 ? 1 : 0) - f.beat, n = Math.max(1, Math.ceil(dt / .02)), s = dt / n; f.beatV += (x * 190 - f.beatV * 24) * s; f.beat += f.beatV * s; if (n > 1) { f.beatV *= .6; f.beat = clamp(f.beat, 0, 1); } }
  const br = c[7] + f.beat * 2.4 + w1 * live, bi = c[8] + w2 * live * .4;
  // ---- eyes
  let yaw = f.ey, pit = f.ep, conv = .012; if (!dead) { conv = gaze(h, f, dt, on); yaw = f.ey; pit = f.ep; }
  // ---- blink: the lid falls in 70 ms and opens slowly; the eyes dip with it
  let lid = c[9], dip = 0; if (!dead) {
    f.next -= dt * (h.expression === 'scared' ? 1.6 : 1); if (f.next <= 0 && f.blink <= 0) { f.blink = .24; f.next = f.dbl ? r.range(2, 7) : r.bool(.12) ? .28 : r.range(1.4, 6.5); f.dbl = !f.dbl && f.next < .3; }
    // the upper lid rides on the eyeball
    lid += clamp(-pit, -.16, .5) * .62 * (1 - lid) + w2 * .006; if (f.blink > 0) { f.blink -= dt; const u = .24 - f.blink, x = u < .07 ? u / .07 : u < .085 ? 1 : 1 - (u - .085) / .155, s = u < .07 ? x * x * (3 - 2 * x) : x > 0 ? x * x * (1.6 - .6 * x) : 0; lid = Math.max(lid, lid + (1.06 - lid) * sat(s)); dip = sat(s) * .03; }
  }
  // ---- write joints: head frame is X up, Y forward, Z left; the jaw frame is X forward, Y down, Z left
  if (have) for (let i = 0; i < 10; i++) { // while somebody speaks the lips belong to the words, the rest of the clip's face stays
    const j = 54 + i, q = j * 4, g = i * 4, z = i < 5 ? L : 0; let d = 0, l = 0; for (let e = 0; e < 4; e++) d += fq[g + e] * b[q + e]; const w = d < 0 ? z - 1 : 1 - z; for (let e = 0; e < 4; e++) { const x = fq[g + e] * w + b[q + e] * z; LQ[q + e] = x; l += x * x; } l = 1 / Math.sqrt(l || 1); for (let e = 0; e < 4; e++) LQ[q + e] *= l; for (let e = 0; e < 3; e++) LT[j * 3 + e] = t[j * 3 + e] + fo[i * 3 + e] * (1 - z);
  } else for (let j = 54; j < 64; j++) { const q = j * 4; LQ[q] = b[q]; LQ[q + 1] = b[q + 1]; LQ[q + 2] = b[q + 2]; LQ[q + 3] = b[q + 3]; LT[j * 3] = t[j * 3]; LT[j * 3 + 1] = t[j * 3 + 1]; LT[j * 3 + 2] = t[j * 3 + 2]; }
  if (jaw > 1e-3) { qAxis(S, 0, 0, 0, 1, jaw * D2R); qMul(S, 4, LQ, J.jaw * 4, S, 0); qSet(LQ, J.jaw * 4, S[4], S[5], S[6], S[7]); }
  const gl = 1 + f.lop, gr = 1 - f.lop, pull = jaw * .12 * (1 - shut); add(J.lip_lower, lo, down, 0); add(J.lip_upper, uu, rnd * 2.8, 0); add(J.mouth_l, cu * gl - pull, -cb, co * gl); add(J.mouth_r, cu * gr - pull, -cb, -co * gr); add(J.brow_l, br * gl, 0, -bi); add(J.brow_r, br * gr, 0, bi);
  for (let s = 0; s < 2; s++) { const j = s ? J.eye_r : J.eye_l, q = j * 4; qAxis(S, 0, 1, 0, 0, yaw + (s ? conv : -conv)); qAxis(S, 4, 0, 0, 1, -pit + dip); qMul(S, 8, S, 0, S, 4); qMul(S, 12, S, 8, b, q); qSet(LQ, q, S[12], S[13], S[14], S[15]); }
  { // the lids weigh ¾ at most: a bare rotation cuts through the eyeball and stops short, so the last part goes further and over it
    const j = J.lids, q = j * 4, k = sat((lid - .25) / .75), s = k * k * (3 - 2 * k); qAxis(S, 0, 0, 0, 1, (lid * LID.shut * f.deep + s * LID.over) * D2R); qMul(S, 4, S, 0, b, q); qSet(LQ, q, S[4], S[5], S[6], S[7]); add(j, 0, s * LID.lift, 0); add(J.eye_l, 0, -s * LID.back, 0); add(J.eye_r, 0, -s * LID.back, 0); }
}
function add(j: number, x: number, y: number, z: number) { LT[j * 3] += x * .001; LT[j * 3 + 1] += y * .001; LT[j * 3 + 2] += z * .001; }
/** direction in the head frame → yaw (S[8], + left) and pitch (S[9], + up) */
function headDir(wq: F32, hd: number, x: number, y: number, z: number) { const qx = -wq[hd], qy = -wq[hd + 1], qz = -wq[hd + 2], w = wq[hd + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x), X = x + w * tx + qy * tz - qz * ty, Y = y + w * ty + qz * tx - qx * tz, Z = z + w * tz + qx * ty - qy * tx; S[8] = Math.atan2(Z, Y); S[9] = Math.atan2(X, Math.hypot(Y, Z)); }
