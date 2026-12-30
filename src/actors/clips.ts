// Clip library: public/anim/core.gbin + rest.gbin (packed by tools/actors/pack_anim.py; human.gbin is the unpacked source) and animals.gbin. A clip is decoded the first time it is used.
import { loadGBin } from '../core/gbin'; import { J, NBODY, SK, fk, type SkelClass } from './skel'; import { qMul, qRot, type F32 } from './qmath';
export interface ClipEvent { t: number; name: string; data?: any }
export class Tags extends Set<string> { includes(t: string) { return this.has(t); } }
/** a full-body clip with one of these tags keeps the whole body even when the entity moves; anything else becomes an upper-body gesture on walking people */
const WHOLE = ['air', 'jump', 'land', 'roll', 'climb', 'hang', 'slide', 'step', 'turn', 'dodge', 'fall', 'death', 'dead', 'getup', 'down', 'vehicle', 'sit', 'lie', 'ground', 'kneel', 'water', 'swim', 'dive', 'surf', 'loco', 'transition', 'cover', 'crouch', 'paraglider', 'ladder', 'strafe', 'moto', 'bicycle', 'start', 'stop'];
export class Clip {
  name = ''; frames = 1; fps = 30; dur = 1; loop = false; speed = 0; dx = 0; dz = 1; cls = 'm'; tags = new Tags(); seat: number[] | null = null; climb = 0; meta: any = {}; events: ClipEvent[] = []; nj = NBODY; nf = 0; whole = false; /** the arm that does something: −1 left, 1 right, 0 both or none (ClipLib.hand) */ side: number | undefined = undefined;
  /** tracks, null until opened: rotations int16 × nj × 4, pelvis xyz, root xyz + yaw (null = stays), face */ R: Int16Array | null = null; P!: Float32Array; X: Float32Array | null = null; F: Int16Array | null = null; /** where the packed data is */ part = 0; ofs = 0; fl = 0; ix = 0; raw: (() => void) | null = null;
  /** gait cycles in the loop, phase offset (cycle phase 0 = left foot furthest ahead along the travel direction), distance per cycle */ cyc = 1; ph0 = 0; stride = 0; analysed = false;
  /** per frame planted weights 0..255: left ball, left heel, right ball, right heel */ contact: Uint8Array | null = null;
  /** gait loops: phase (0..1 of a cycle) where the left / right foot leaves and touches the ground, and where its middle lands relative to the root (x, z) */ liftAt = [.62, .12]; landAt = [.02, .52]; landXZ = [.09, .25, -.09, .25];
  /** climbing loops: height of the support below each foot relative to the root, per frame (left, right) */ sup: Float32Array | null = null;
  /** where the root track ends: x, y, z, yaw */ end = [0, 0, 0, 0];
}
/** height of a foot between two supports: u = progress of the swing. Up: early, over the edge; down: late */
export const riseCurve = (u: number, up: boolean) => { const t = up ? u / .62 : (u - .34) / .66; return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };
const S = 1 / 32767, W3 = new Float32Array(4);
export class ClipLib {
  list: Clip[] = []; map = new Map<string, Clip>(); sets: any = {}; meta: any = {}; private byTag = new Map<string, Clip[]>(); private pk: ({ lo: Uint8Array; hi: Uint8Array } | null)[] = [null, null]; private om!: Uint8Array;
  /** everything is there (also the clips that load in the background) */ all: Promise<void> = Promise.resolve(); opened = 0;
  /** packed pair, or the raw file when there is none (or ?anim=raw) */
  async load(o: { core?: string; rest?: string; raw: string; pr?: number }) {
    const pr = o.pr ?? 4; let g: any = null; if (o.core) try { g = await loadGBin(o.core, pr); if (!g.meta?.packed) g = null; } catch { g = null; }
    if (g) { this.setup(g.meta); this.om = g.arr.om; this.pk[0] = { lo: g.arr.lo, hi: g.arr.hi }; this.fix(0); this.all = (async () => { for (let k = 0; k < 4; k++) { try { const r = await loadGBin(o.rest!, 1); this.pk[1] = { lo: r.arr.lo, hi: r.arr.hi }; this.fix(1); return; } catch (e) { if (k === 3) { console.warn('[actors] ' + o.rest, (e as Error).message); return; } await new Promise(r => setTimeout(r, 1500 << k)); } } })(); return this; }
    g = await loadGBin(o.raw, pr); const m = g.meta, a = g.arr; this.setup(m); const nf = m.faceJoints?.length ?? 0, n = a.pelvis.length / 3, rs = Math.round(a.root.length / n); m.clips.forEach((c: any, i: number) => { const k = this.list[i], nj = k.nj, N = k.frames; k.raw = () => { const o4 = c.rotOfs ?? c.first * nj * 4; k.R = a.rot.subarray(o4, o4 + N * nj * 4); k.P = a.pelvis.slice(c.first * 3, (c.first + N) * 3); if (rs === 4) k.X = a.root.slice(c.first * 4, (c.first + N) * 4); else { const X = k.X = new Float32Array(N * 4); for (let f = 0; f < N; f++) { const q = (c.first + f) * 3; X[f * 4] = a.root[q]; X[f * 4 + 2] = a.root[q + 1]; X[f * 4 + 3] = a.root[q + 2]; } } if (!k.X!.some((v: number) => Math.abs(v) > 1e-5)) k.X = null; if ((c.faceOfs ?? -1) >= 0 && a.face) k.F = a.face.subarray(c.faceOfs, c.faceOfs + N * nf * 7); }; }); this.fix(0); this.fix(1); return this;
  }
  private setup(m: any) {
    this.meta = m; this.sets = m.sets ?? {}; const nf = m.faceJoints?.length ?? 0, base = m.joints?.length ?? NBODY; this.list = m.clips.map((c: any, i: number) => { const k = new Clip(); k.ix = i; k.name = c.name; k.frames = c.frames; k.fps = c.fps ?? 30; k.dur = c.dur ?? c.frames / k.fps; k.loop = !!c.loop; k.speed = c.speed ?? 0; k.dx = c.dir?.[0] ?? 0; k.dz = c.dir?.[1] ?? 1; k.cls = c.skeleton ?? 'm'; k.nj = m.rigs?.[c.rig ?? c.skeleton]?.joints?.length ?? base; k.nf = nf; for (const t of c.tags ?? []) k.tags.add(t); k.part = c.p ?? 0; k.ofs = c.o ?? 0; k.fl = c.fl ?? 0; k.seat = c.seat ?? null; k.climb = c.climb ?? 0; k.meta = c; k.events = normEvents(c.events, k); k.whole = !c.upperBody && WHOLE.some(t => k.tags.has(t)); const e = c.rootEnd; if (e) k.end = e.length === 4 ? e : [e[0], 0, e[1], e[2]]; this.map.set(k.name, k); return k; });
  }
  /** transitions between standing and sitting were captured with a resting root: let the root travel with the hips */
  private fix(part: number) { for (const c of this.list) if (c.part === part && /^[mf]_sit_(down|stand)/.test(c.name) && this.open(c)) this.hips(c); }
  ready(c: Clip) { return !!c.R || !!c.raw || !!this.pk[c.part]; }
  /** decode; false while its file is still on the way */
  open(c: Clip): boolean {
    if (c.R) return true; if (c.raw) { c.raw(); c.raw = null; this.opened++; return true; } const D = this.pk[c.part]; if (!D) return false; const { lo, hi } = D, N = c.frames, nj = c.nj, R = new Int16Array(N * nj * 4), om = this.om, oi = c.ix * nj; let p = c.ofs; this.opened++;
    const tr = (out: { [i: number]: number }, at: number, step: number, k: number) => { let a = 0, b = 0; for (let f = 0, i = at; f < N; f++, i += step, p++) { const u = lo[p] | hi[p] << 8, d = u >>> 1 ^ -(u & 1); if (f === 0) a = d; else { b += d; a += b; } out[i] = a * k; } };
    for (let j = 0; j < nj; j++) { const o = om[oi + j]; for (let e = 0; e < 4; e++) if (e !== o) tr(R, j * 4 + e, nj * 4, 4); if (o < 4) for (let f = 0, i = j * 4; f < N; f++, i += nj * 4) { const x = R[i], y = R[i + 1], z = R[i + 2], w = R[i + 3]; R[i + o] = Math.sqrt(Math.max(0, 32764 * 32764 - x * x - y * y - z * z - w * w)); } }
    const P = new Float32Array(N * 3); for (let e = 0; e < 3; e++) tr(P, e, 3, 1e-4); if (c.fl & 1) { const X = c.X = new Float32Array(N * 4); for (let e = 0; e < 3; e++) tr(X, e, 4, 5e-4); tr(X, 3, 4, 2e-4); } if (c.fl & 2) { const w = c.nf * 7, F = c.F = new Int16Array(N * w); for (let j = 0; j < c.nf; j++) for (let e = 0; e < 7; e++) tr(F, j * 7 + e, w, e < 4 ? 8 : 64); } c.P = P; c.R = R; return true;
  }
  private hips(c: Clip) {
    if (c.X && Math.hypot(c.X[c.frames * 4 - 4], c.X[c.frames * 4 - 2]) > .1) return; const N = c.frames, nj = c.nj, R = c.R = c.R!.slice(), P = c.P, X = c.X = new Float32Array(N * 4), H = new Float32Array(N); let acc = 0;
    for (let f = 0; f < N; f++) { const q = f * nj * 4; W3[0] = R[q] * S; W3[1] = R[q + 1] * S; W3[2] = R[q + 2] * S; W3[3] = R[q + 3] * S; qRot(W, 0, W3, 0, 0, 1, 0); const h = Math.atan2(W[0], W[2]); if (f) { let d = h - H[f - 1]; d -= Math.round(d / 6.2832) * 6.2832; acc += d; H[f] = H[f - 1] + d; } else H[0] = h; } void acc;
    let tot = H[N - 1] - H[0]; const q90 = Math.round(tot / 1.5708) * 1.5708; tot = Math.abs(tot) < .35 ? 0 : Math.abs(tot - q90) < .3 ? q90 : tot; const x0 = P[0], z0 = P[2], real = H[N - 1] - H[0];
    for (let f = 0; f < N; f++) { let y = 0; if (tot) { let s = 0, w = 0; for (let k = -4; k <= 4; k++) { const g = Math.min(N - 1, Math.max(0, f + k)), a = 5 - Math.abs(k); s += H[g] * a; w += a; } const u = f / (N - 1); y = (s / w - H[0]) * (1 + (tot / real - 1) * u); if (f === 0) y = 0; if (f === N - 1) y = tot; } const p = f * 3, dx = P[p] - x0, dz = P[p + 2] - z0, cs = Math.cos(-y), sn = Math.sin(-y); X[f * 4] = dx; X[f * 4 + 2] = dz; X[f * 4 + 3] = y; P[p] = x0 * cs + z0 * sn; P[p + 2] = -x0 * sn + z0 * cs; if (y) { const q = f * nj * 4, by = Math.sin(-y / 2), bw = Math.cos(-y / 2), a = R[q], b = R[q + 1], e = R[q + 2], w = R[q + 3]; R[q] = bw * a + by * e; R[q + 1] = bw * b + by * w; R[q + 2] = bw * e - by * a; R[q + 3] = bw * w - by * b; } }
    const l = N * 4 - 4; c.end = c.meta.rootEnd = [X[l], 0, X[l + 2], X[l + 3]]; c.whole = true;
  }
  get(n: string | undefined | null) { return n ? this.map.get(n) ?? null : null; }
  /** clips carrying every one of the space separated tags; '!x' excludes */
  tagged(q: string, sex?: 'm' | 'f'): Clip[] {
    const key = q + '|' + (sex ?? ''); let r = this.byTag.get(key); if (r) return r; const inc = q.split(' ').filter(t => t && t[0] !== '!'), exc = q.split(' ').filter(t => t[0] === '!').map(t => t.slice(1));
    r = this.list.filter(c => inc.every(t => c.tags.has(t)) && !exc.some(t => c.tags.has(t)) && (!sex || !/^[mf]_/.test(c.name) || c.name[0] === sex)); this.byTag.set(key, r); return r;
  }
  /** add a sampled frame to an accumulator. w = weight; acc must be zeroed (or hold other clips) and normalised afterwards. t in seconds. */
  add(c: Clip, t: number, w: number, acc: F32, n: number, pel: F32 | null, pk: number, mask: F32 | null = null, flip = false) {
    if (flip) { this.flipped(c, t, w, acc, n, pel, pk, mask); return; }
    const R = c.R ?? (this.open(c) ? c.R! : null); if (!R) return; let f = t * c.fps; const N = c.frames; let i0: number, i1: number; if (c.loop) { f -= Math.floor(f / N) * N; i0 = f | 0; if (i0 >= N) i0 = 0; i1 = i0 + 1 === N ? 0 : i0 + 1; } else { if (f < 0) f = 0; if (f > N - 1) f = N - 1; i0 = f | 0; i1 = i0 + 1 < N ? i0 + 1 : i0; }
    const k = f - i0, nj = c.nj, a = i0 * nj * 4, b = i1 * nj * 4, u = (1 - k) * S * w, v = k * S * w, wrap = i1 === 0 && i0 > 0; if (n > nj) n = nj;
    for (let j = 0, q = 0; j < n; j++, q += 4) {
      let v1 = v, u1 = u; if (mask) { const mw = mask[j]; if (mw <= 0) continue; v1 *= mw; u1 *= mw; } const ax = R[a + q], ay = R[a + q + 1], az = R[a + q + 2], aw = R[a + q + 3], bx = R[b + q], by = R[b + q + 1], bz = R[b + q + 2], bw = R[b + q + 3];
      if (wrap && ax * bx + ay * by + az * bz + aw * bw < 0) v1 = -v1; const x = ax * u1 + bx * v1, y = ay * u1 + by * v1, z = az * u1 + bz * v1, W = aw * u1 + bw * v1;
      if (acc[q] * x + acc[q + 1] * y + acc[q + 2] * z + acc[q + 3] * W < 0) { acc[q] -= x; acc[q + 1] -= y; acc[q + 2] -= z; acc[q + 3] -= W; } else { acc[q] += x; acc[q + 1] += y; acc[q + 2] += z; acc[q + 3] += W; }
    }
    if (pel) { const P = c.P, o0 = i0 * 3, o1 = i1 * 3, w0 = (1 - k) * w * pk, w1 = k * w * pk; pel[0] += P[o0] * w0 + P[o1] * w1; pel[1] += P[o0 + 1] * w0 + P[o1 + 1] * w1; pel[2] += P[o0 + 2] * w0 + P[o1 + 2] * w1; }
  }
  /** the same pose with left and right exchanged */
  private flipped(c: Clip, t: number, w: number, acc: F32, n: number, pel: F32 | null, pk: number, mask: F32 | null) {
    const m = SK.mirror, K = mirrorOf(c.cls); if (mask) for (let j = 0; j < NBODY; j++) MM[j] = mask[m[j]] > 0 ? 1 : 0; MQ.fill(0); MP[0] = MP[1] = MP[2] = 0; this.add(c, t, 1, MQ, n, pel ? MP : null, pk, mask ? MM : null);
    for (let j = 0; j < n; j++) { const mw = mask ? mask[j] : 1; if (mw <= 0) continue; const s = m[j] * 4, l = Math.hypot(MQ[s], MQ[s + 1], MQ[s + 2], MQ[s + 3]); if (l < 1e-6) continue; const k = 1 / l; MR[0] = MQ[s] * k; MR[1] = -MQ[s + 1] * k; MR[2] = -MQ[s + 2] * k; MR[3] = MQ[s + 3] * k; qMul(MR, 4, MR, 0, K, j * 4); const p = SK.par[j]; if (p >= 0) { MR[0] = -K[p * 4]; MR[1] = -K[p * 4 + 1]; MR[2] = -K[p * 4 + 2]; MR[3] = K[p * 4 + 3]; qMul(MR, 8, MR, 0, MR, 4); } else for (let i = 0; i < 4; i++) MR[8 + i] = MR[4 + i]; const q = j * 4, g = w * mw * (acc[q] * MR[8] + acc[q + 1] * MR[9] + acc[q + 2] * MR[10] + acc[q + 3] * MR[11] < 0 ? -1 : 1); for (let i = 0; i < 4; i++) acc[q + i] += MR[8 + i] * g; }
    if (pel) { pel[0] -= MP[0] * w; pel[1] += MP[1] * w; pel[2] += MP[2] * w; }
  }
  /** the arm a clip is about (measured once): −1 left, 1 right, 0 both or none */
  hand(c: Clip): number {
    if (c.side !== undefined) return c.side; if (!this.open(c)) return 0; const C = SK.classes[c.cls] ?? SK.classes.m, act = [0, 0]; for (let i = 0; i < 6; i++) { MQ.fill(0); this.add(c, c.dur * (.15 + .14 * i), 1, MQ, 14, null, 1); normalisePose(MQ, 14, C.r); fk(MQ, C.t, HP, HQ, 14); for (let s = 0; s < 2; s++) { const u = (s ? J.upperarm_r : J.upperarm_l) * 3, h = (s ? J.hand_r : J.hand_l) * 3; act[s] += (HP[h + 1] - HP[u + 1] + C.arm + .7 * Math.max(0, HP[h + 2] - HP[u + 2])) / 6; } }
    return c.side = act[1] > act[0] + .1 ? 1 : act[0] > act[1] + .1 ? -1 : 0;
  }
  /** root track at t: out = x, y, z, yaw (metres in clip units) */
  rootAt(c: Clip, t: number, o: { [i: number]: number }, flip = false) { this.track(c, t, o); if (flip) { o[0] = -o[0]; o[3] = -o[3]; } }
  private track(c: Clip, t: number, o: { [i: number]: number }) { if (!c.R) this.open(c); const X = c.X; if (!X) { o[0] = o[1] = o[2] = o[3] = 0; return; } const N = c.frames; let f = t * c.fps; if (f < 0) f = 0; if (f > N - 1) f = N - 1; const i0 = f | 0, i1 = Math.min(N - 1, i0 + 1), k = f - i0; for (let i = 0; i < 4; i++) o[i] = X[i0 * 4 + i] * (1 - k) + X[i1 * 4 + i] * k; }
  /** facial joints: o4 = nf × local rotations, o3 = nf × offsets in metres */
  faceAt(c: Clip, t: number, o4: F32, o3: F32, range = .02): boolean {
    const T = c.F; if (!T) return false; const N = c.frames, nf = c.nf; let f = t * c.fps; if (c.loop) f -= Math.floor(f / N) * N; else f = Math.min(N - 1, Math.max(0, f)); const i0 = Math.min(N - 1, f | 0), i1 = c.loop ? (i0 + 1) % N : Math.min(N - 1, i0 + 1), k = f - i0, a = i0 * nf * 7, b = i1 * nf * 7;
    for (let j = 0; j < nf; j++) { const p = a + j * 7, q = b + j * 7; let d = 0; for (let e = 0; e < 4; e++) d += T[p + e] * T[q + e]; const kk = d < 0 ? -k : k; let l = 0; for (let e = 0; e < 4; e++) { const v = T[p + e] * (1 - k) + T[q + e] * kk; o4[j * 4 + e] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let e = 0; e < 4; e++) o4[j * 4 + e] *= l; for (let e = 0; e < 3; e++) o3[j * 3 + e] = (T[p + 4 + e] * (1 - k) + T[q + 4 + e] * k) * S * range; } return true;
  }
  /** foot contacts and gait phase from the clip itself (once, ~20 µs per frame of the clip) */
  analyse(c: Clip) {
    if (c.analysed || !this.open(c)) return; c.analysed = true; const N = c.frames, cls: SkelClass = SK.classes[c.cls] ?? SK.classes.m, P = new Float32Array(N * 12), v = new Float32Array(3), R = c.R!, pl = c.P, X = c.X;
    // model-space path of ball and heel per foot (only the leg chains)
    const rq = (f: number, j: number) => (f * c.nj + j) * 4; const wq = new Float32Array(16);
    for (let f = 0; f < N; f++) { const pf = f * 3; for (let s = 0; s < 2; s++) { const ch = s ? [J.thigh_r, J.calf_r, J.foot_r] : [J.thigh_l, J.calf_l, J.foot_l]; let px = pl[pf], py = pl[pf + 1], pz = pl[pf + 2]; let a = rq(f, 0); wq[0] = R[a] * S; wq[1] = R[a + 1] * S; wq[2] = R[a + 2] * S; wq[3] = R[a + 3] * S;
        for (const j of ch) { qRot(v, 0, wq, 0, cls.t[j * 3], cls.t[j * 3 + 1], cls.t[j * 3 + 2]); px += v[0]; py += v[1]; pz += v[2]; a = rq(f, j); const bx = R[a] * S, by = R[a + 1] * S, bz = R[a + 2] * S, bw = R[a + 3] * S, ax = wq[0], ay = wq[1], az = wq[2], aw = wq[3]; wq[0] = aw * bx + ax * bw + ay * bz - az * by; wq[1] = aw * by - ax * bz + ay * bw + az * bx; wq[2] = aw * bz + ax * by - ay * bx + az * bw; wq[3] = aw * bw - ax * bx - ay * by - az * bz; }
        const o = f * 12 + s * 6; qRot(v, 0, wq, 0, cls.ball[0], cls.ball[1], cls.ball[2]); P[o] = px + v[0]; P[o + 1] = py + v[1]; P[o + 2] = pz + v[2]; qRot(v, 0, wq, 0, cls.heel[0], cls.heel[1], cls.heel[2]); P[o + 3] = px + v[0]; P[o + 4] = py + v[1]; P[o + 5] = pz + v[2]; } }
    const vx = c.speed * c.dx, vz = c.speed * c.dz, con = new Uint8Array(N * 4), sp = Math.max(.34, .2 * c.speed), W = new Float32Array(3), W2 = new Float32Array(3);
    const world = (f: number, o: number, out: F32) => { let g = f, ex = 0, ez = 0; if (c.loop) { if (f < 0) { g += N; ex = -vx * N / c.fps; ez = -vz * N / c.fps; } if (f >= N) { g -= N; ex = vx * N / c.fps; ez = vz * N / c.fps; } } else g = Math.min(N - 1, Math.max(0, f)); const i = g * 12 + o; if (c.loop || !X) { out[0] = P[i] + ex + (c.loop ? vx * g / c.fps : 0); out[1] = P[i + 1] + (c.loop ? c.climb * f / c.fps : 0); out[2] = P[i + 2] + ez + (c.loop ? vz * g / c.fps : 0); } else { const r = g * 4, y = X[r + 3], s = Math.sin(y), k = Math.cos(y); out[0] = X[r] + P[i] * k + P[i + 2] * s; out[1] = P[i + 1] + X[r + 1]; out[2] = X[r + 2] - P[i] * s + P[i + 2] * k; } };
    for (let s = 0; s < 2; s++) for (let e = 0; e < 2; e++) { const o = s * 6 + e * 3; const hs = new Float32Array(N); for (let f = 0; f < N; f++) hs[f] = P[f * 12 + o + 1]; hs.sort(); let low = hs[Math.floor(N * .08)]; low = Math.max(-.03, Math.min(e ? .03 : cls.toeH + .03, low)); const raw = new Float32Array(N); for (let f = 0; f < N; f++) { world(f - 1, o, W); world(f + 1, o, W2); const d = Math.hypot(W2[0] - W[0], c.climb ? W2[1] - W[1] : 0, W2[2] - W[2]) * c.fps * .5, h = P[f * 12 + o + 1] - low; raw[f] = c.climb ? Math.min(1, Math.max(0, (sp * 1.5 - d) / (sp * .7))) : Math.min(1, Math.max(0, (.031 - h) / .015)) * Math.min(1, Math.max(0, (sp * 1.7 - d) / (sp * .7))); } const g = (i: number) => raw[c.loop ? (i + N) % N : Math.min(N - 1, Math.max(0, i))]; for (let f = 0; f < N; f++) con[f * 4 + s * 2 + e] = Math.round(255 * Math.min(1, Math.max(g(f), (g(f - 1) + g(f + 1)) * .5))); }
    c.contact = con;
    if (c.loop && c.speed > .2) { const st = c.meta.steps?.length ?? 2; c.cyc = Math.max(1, Math.round(st / 2)); let re = 0, im = 0; for (let f = 0; f < N; f++) { const d = ((P[f * 12] + P[f * 12 + 3]) - (P[f * 12 + 6] + P[f * 12 + 9])) * c.dx + ((P[f * 12 + 2] + P[f * 12 + 5]) - (P[f * 12 + 8] + P[f * 12 + 11])) * c.dz, a = 2 * Math.PI * c.cyc * f / N; re += d * Math.cos(a); im += d * Math.sin(a); } c.ph0 = -Math.atan2(im, re) / (2 * Math.PI); c.stride = c.speed * c.dur / c.cyc; this.steps(c, P, con); }
  }
  /** lift-off and landing of each foot in a gait loop */
  private steps(c: Clip, P: Float32Array, con: Uint8Array) {
    const N = c.frames, on = (f: number, s: number) => { f = ((f % N) + N) % N; return Math.max(con[f * 4 + s * 2], con[f * 4 + s * 2 + 1]) > 90; }, ph = (f: number) => { const x = f / N * c.cyc + c.ph0; return x - Math.floor(x); }; if (c.climb) c.sup = new Float32Array(N * 2);
    for (let s = 0; s < 2; s++) {
      const off: number[] = [], land: number[] = [], min = Math.max(2, .17 * N / c.cyc); for (let f = 0; f < N; f++) if (on(f - 1, s) && !on(f, s)) { let k = 1; while (k < N && !on(f + k, s)) k++; if (k >= min && k < N) { off.push(f); land.push((f + k) % N); } } if (!land.length || !off.length) continue;
      const mean = (L: number[], ref: number) => { let a = 0; for (const f of L) { let d = ph(f) - ref; d -= Math.round(d); a += d; } const m = ref + a / L.length; return m - Math.floor(m); }; c.landAt[s] = mean(land, s * .5 + .02); c.liftAt[s] = mean(off, s * .5 + .6);
      let x = 0, z = 0; for (const f of land) { const o = f * 12 + s * 6; x += (P[o] + P[o + 3]) * .5; z += (P[o + 2] + P[o + 5]) * .5; } c.landXZ[s * 2] = x / land.length; c.landXZ[s * 2 + 1] = z / land.length;
      if (c.sup) { const lo = (f: number) => { const o = f * 12 + s * 6; return Math.min(P[o + 1] - .02, P[o + 4]); }, fl = off[0], fa = land.find(f => f > fl) ?? land[0], m = (fa - fl + N) % N, r = c.climb / c.fps, A = lo((fl + N - 1) % N) - r * 1, B = lo((fa + 1) % N) + r * (m + 1); for (let k = 0; k < N; k++) c.sup[((fl + k) % N) * 2 + s] = (k < m ? A + (B - A) * riseCurve(k / m, c.climb > 0) : B) - r * k; }
    }
  }
  /** support height under foot s at t, relative to the root (0 for everything that walks on flat ground) */
  supAt(c: Clip, t: number, s: number): number { if (!c.sup) return 0; const N = c.frames; let f = t * c.fps; f -= Math.floor(f / N) * N; const i = Math.min(N - 1, f | 0), j = (i + 1) % N, k = f - i; return c.sup[i * 2 + s] * (1 - k) + c.sup[j * 2 + s] * k; }
  /** adds w × planted weights (left ball, left heel, right ball, right heel) at t */
  contactAt(c: Clip, t: number, w: number, o: F32, flip = false) { if (!c.contact) { for (let i = 0; i < 4; i++) o[i] += w; return; } const N = c.frames; let f = t * c.fps; if (c.loop) f -= Math.floor(f / N) * N; else f = Math.min(N - 1, Math.max(0, f)); const i = Math.min(N - 1, f | 0), j = c.loop ? (i + 1) % N : Math.min(N - 1, i + 1), k = f - i, C = c.contact, a = w * (1 - k) / 255, b = w * k / 255; for (let e = 0; e < 4; e++) o[flip ? e ^ 2 : e] += C[i * 4 + e] * a + C[j * 4 + e] * b; }
}
const W = new Float32Array(3);
/** scratch for mirrored poses */ const MQ = new Float32Array(NBODY * 4), MM = new Float32Array(NBODY), MP = new Float32Array(3), MR = new Float32Array(12), HP = new Float32Array(NBODY * 3), HQ = new Float32Array(NBODY * 4), MK: Record<string, F32> = {};
/** what is left between the mirrored axes of a joint and those of its partner on the other side (from the bind pose) */
function mirrorOf(cls: string): F32 { let K = MK[cls]; if (K) return K; K = MK[cls] = new Float32Array(NBODY * 4); const B = (SK.classes[cls] ?? SK.classes.m).wq; for (let j = 0; j < NBODY; j++) { const s = SK.mirror[j] * 4; MR[0] = -B[s]; MR[1] = B[s + 1]; MR[2] = B[s + 2]; MR[3] = B[s + 3]; qMul(K, j * 4, MR, 0, B, j * 4); } return K; }
function normEvents(e: any, c: Clip): ClipEvent[] {
  if (!e) return []; const out: ClipEvent[] = []; const T = (f: any) => +f / c.fps; if (Array.isArray(e)) for (const x of e) { if (Array.isArray(x)) (typeof x[0] === 'number' ? out.push({ t: T(x[0]), name: String(x[1]), data: x[2] }) : out.push({ t: T(x[1]), name: String(x[0]), data: x[2] })); else if (x && typeof x === 'object') out.push({ t: x.t ?? T(x.frame ?? x.f ?? 0), name: String(x.name ?? x.id ?? x.type), data: x }); } else for (const k in e) for (const f of [].concat(e[k])) out.push({ t: T(f), name: k }); return out.sort((a, b) => a.t - b.t);
}
export const normalisePose = (acc: F32, n: number, bind: F32) => { for (let q = 0; q < n * 4; q += 4) { const x = acc[q], y = acc[q + 1], z = acc[q + 2], w = acc[q + 3], l = x * x + y * y + z * z + w * w; if (l < 1e-9) { acc[q] = bind[q]; acc[q + 1] = bind[q + 1]; acc[q + 2] = bind[q + 2]; acc[q + 3] = bind[q + 3]; } else { const k = 1 / Math.sqrt(l); acc[q] = x * k; acc[q + 1] = y * k; acc[q + 2] = z * k; acc[q + 3] = w * k; } } };
