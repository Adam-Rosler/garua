// GARÚA audio core: every voice, reverb, engine and the master chain run here, inside one AudioWorklet (or natively in tests/audio/native.py).
// Freestanding C, 48 kHz, blocks of up to 128 frames, no allocation. The main thread only writes targets into `Ctl` (mixer.h); all smoothing happens in this file.
#include "mixer.h"
#define EXPORT __attribute__((visibility("default"), used))
#define PI 3.14159265358979f
#define TAU 6.28318530717959f
#define DN 1e-18f // keeps recursive filters out of denormals
typedef f32 v4 __attribute__((vector_size(16))); typedef i32 v4i __attribute__((vector_size(16))); typedef i16 v8s __attribute__((vector_size(16)));
typedef f32 v4u __attribute__((vector_size(16), aligned(4), may_alias)); typedef i16 v8su __attribute__((vector_size(16), aligned(2), may_alias));
#define LD(p) (*(const v4u *)(p))
#define ST(p, x) (*(v4u *)(p) = (x))
#define S4(x) ((v4){(x), (x), (x), (x)})
#ifdef __wasm__
#define MEM(p) ((void *)(__UINTPTR_TYPE__)(p))
#else
static u8 *nativeMem; // offline tests: sample memory is one block handed over by the test program
#define MEM(p) ((void *)(nativeMem + (p)))
#endif

// ---------------------------------------------------------------- libc and maths (accuracy ~1e-6, used at control rate unless noted)
void *memset(void *d, int c, __SIZE_TYPE__ n) { u8 *p = d; while (n--) *p++ = (u8)c; return d; }
void *memcpy(void *d, const void *s, __SIZE_TYPE__ n) { u8 *p = d; const u8 *q = s; while (n--) *p++ = *q++; return d; }
static void zero(f32 *p, int n) { for (int i = 0; i < n; i++) p[i] = 0; }
static inline f32 absf(f32 x) { return __builtin_fabsf(x); }
static inline f32 minf(f32 a, f32 b) { return a < b ? a : b; }
static inline f32 maxf(f32 a, f32 b) { return a > b ? a : b; }
static inline f32 clampf(f32 x, f32 a, f32 b) { return x < a ? a : x > b ? b : x; }
static inline f32 lerpf(f32 a, f32 b, f32 t) { return a + (b - a) * t; }
/** finite? By bits: with fast-math the compiler may cancel x - x */ static inline int ok(f32 x) { u32 b; __builtin_memcpy(&b, &x, 4); return (b & 0x7f800000u) != 0x7f800000u; }
static f32 m_sin(f32 x) {
  x -= __builtin_floorf(x * (1 / TAU) + .5f) * TAU; if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  f32 y = x * x; return x * (1 + y * (-1.6666667e-1f + y * (8.3333310e-3f + y * (-1.9840874e-4f + y * 2.7525562e-6f))));
}
static f32 m_cos(f32 x) { return m_sin(x + PI / 2); }
static f32 m_tan(f32 x) { return m_sin(x) / maxf(m_cos(x), 1e-6f); }
static f32 m_exp(f32 x) {
  x = clampf(x, -87, 87) * 1.44269504f; f32 k = __builtin_floorf(x), f = x - k; f32 p = 1 + f * (.693147181f + f * (.240226507f + f * (.0555041087f + f * (.00961812911f + f * (.00133335581f + f * 1.54e-4f)))));
  union { i32 i; f32 f; } u = {((i32)k + 127) << 23}; return p * u.f;
}
static f32 m_log(f32 x) {
  union { f32 f; i32 i; } u = {maxf(x, 1e-30f)}; i32 e = (u.i >> 23) - 127; u.i = (u.i & 0x7fffff) | 0x3f800000; f32 m = u.f; if (m > 1.41421356f) { m *= .5f; e++; }
  f32 t = (m - 1) / (m + 1), y = t * t; return 2 * t * (1 + y * (.333333333f + y * (.2f + y * (.142857143f + y * .111111111f)))) + e * .693147181f;
}
static f32 m_pow(f32 a, f32 b) { return m_exp(b * m_log(a)); }
static f32 dbg(f32 d) { return m_exp(d * .115129255f); }
static f32 m_atan2(f32 y, f32 x) {
  f32 a = absf(x), b = absf(y), t = minf(a, b) / maxf(maxf(a, b), 1e-9f), s = t * t; f32 r = t * (.99997726f + s * (-.33262347f + s * (.19354346f + s * (-.11643287f + s * (.05265332f - s * .01172120f)))));
  if (b > a) r = PI / 2 - r; if (x < 0) r = PI - r; return y < 0 ? -r : r;
}
static inline f32 tanhq(f32 x) { x = clampf(x, -3, 3); f32 y = x * x; return x * (27 + y) / (27 + 9 * y); } // audio rate
static inline u32 rng(u32 *s) { u32 x = *s; x ^= x << 13; x ^= x >> 17; x ^= x << 5; return *s = x; }
static inline f32 rnd(u32 *s) { return (f32)(i32)rng(s) * 4.6566129e-10f; }
static inline f32 rnd01(u32 *s) { return (f32)(rng(s) >> 8) * 5.9604645e-8f; }

// ---------------------------------------------------------------- filters
typedef struct { f32 a, b; } Svf;
typedef struct { f32 a1, a2, a3, k, hz, q; } SvfC;
static f32 fs = 48000, ifs = 1.f / 48000;
static void svfc(SvfC *c, f32 hz, f32 q) {
  if (hz == c->hz && q == c->q) return; c->hz = hz; c->q = q; f32 g = m_tan(PI * clampf(hz * ifs, 1e-5f, .47f)); c->k = 1 / q; c->a1 = 1 / (1 + g * (g + c->k)); c->a2 = g * c->a1; c->a3 = g * c->a2;
}
#define SVF(s, c, x) f32 v3 = (x) - (s)->b, v1 = (c)->a1 * (s)->a + (c)->a2 * v3, v2 = (s)->b + (c)->a2 * (s)->a + (c)->a3 * v3; (s)->a = 2 * v1 - (s)->a + DN; (s)->b = 2 * v2 - (s)->b + DN
static inline f32 svlp(Svf *s, const SvfC *c, f32 x) { SVF(s, c, x); return v2; }
static inline f32 svbp(Svf *s, const SvfC *c, f32 x) { SVF(s, c, x); return v1 * c->k; } // unity at the centre
static inline f32 svhp(Svf *s, const SvfC *c, f32 x) { SVF(s, c, x); return x - c->k * v1 - v2; }
static inline f32 onepole(f32 hz) { return 1 - m_exp(-TAU * clampf(hz * ifs, 0, .49f)); }
static inline f32 kblk(int n, f32 tau) { return 1 - m_exp(-(f32)n * ifs / maxf(tau, 1e-4f)); }

// ---------------------------------------------------------------- state
#define RING 32768
#define RM (RING - 1)
#define ITDH 64
static Ctl C __attribute__((aligned(64)));
static i64 frame; static f32 outL[BLK], outR[BLK]; static f32 busL[NB][BLK], busR[NB][BLK], rin[NRV][BLK];
static f32 ringMem[NV][RING + 16];
#define PH 512
static f32 sinc[5][PH + 1][8] __attribute__((aligned(16))); static f32 lobe[1025];
typedef struct {
  u32 ack, seed; i32 state, src_end, drain; i64 t0; f64 pos; f32 inc, env, envInc;
  f32 g, spr, ht, wd, d[3], sg[NRV], lpHz, airHz, hpHz; SvfC lpc; Svf lps[2]; f32 airS[2], hpS[2];
  u32 w; f32 D, D1, Dg; f32 td[NTAP], td1[NTAP], tg[NTAP], tp[NTAP], tl[NTAP];
  f32 cL[HT] __attribute__((aligned(16))), cR[HT] __attribute__((aligned(16))), hL[HT + BLK], hR[HT + BLK], ib[ITDH + BLK]; f32 dL, dR, shL, shR; i32 hv; f32 hd[3];
  f32 lv; f32 ns[48]; Svf nf[8]; SvfC nc[6]; Svf fx[2][4]; SvfC fc[4]; i32 fxId; f32 fxn;
} VSt;
static VSt V[NV];
typedef struct { u32 ack; i32 on; i64 t0; f64 pos; f32 rate, g; f32 o[2][BLK]; i32 live; } SSt;
static SSt S[NST];
static f32 wG = 1, wG0 = 1, wR = 1; static i32 frozen;

// ---------------------------------------------------------------- resampling: 8-tap Kaiser sinc, 512 phases, four cut-offs so that pitching up does not alias
static f32 bessel0(f32 x) { f32 s = 1, t = 1; for (int k = 1; k < 24; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; } return s; }
static void mkSinc(void) {
  static const f32 cut[5] = {1.f, .74f, .54f, .38f, .26f};
  for (int b = 0; b < 5; b++) for (int p = 0; p <= PH; p++) { f32 f = (f32)p / PH, sum = 0; for (int k = 0; k < 8; k++) { f32 x = k - 3 - f, w = x / 4.f; f32 z = absf(x) < 1e-6f ? cut[b] : m_sin(PI * x * cut[b]) / (PI * x); z *= absf(w) < 1 ? bessel0(6.2f * __builtin_sqrtf(1 - w * w)) / bessel0(6.2f) : 0; sinc[b][p][k] = z; sum += z; } for (int k = 0; k < 8; k++) sinc[b][p][k] /= sum; }
  for (int i = 0; i <= 1024; i++) { f32 s = m_sin(PI * i / 1024.f); lobe[i] = s * s; }
}
static inline int bankOf(f32 r) { return r < 1.04f ? 0 : r < 1.36f ? 1 : r < 1.9f ? 2 : r < 2.8f ? 3 : 4; }
static inline f32 hsum(v4 a) { return a[0] + a[1] + a[2] + a[3]; }
static inline f32 dot8f(const f32 *x, const f32 *h) { return hsum(LD(x) * *(const v4 *)h + LD(x + 4) * *(const v4 *)(h + 4)); }
static inline f32 dot8s(const i16 *x, const f32 *h) {
  v8s s = *(const v8su *)x; v4 a = __builtin_convertvector(__builtin_convertvector(__builtin_shufflevector(s, s, 0, 1, 2, 3), v4i), v4), b = __builtin_convertvector(__builtin_convertvector(__builtin_shufflevector(s, s, 4, 5, 6, 7), v4i), v4);
  return hsum(a * *(const v4 *)h + b * *(const v4 *)(h + 4)) * (1.f / 32768);
}
static inline void dot8s2(const i16 *x, const f32 *h, f32 *l, f32 *r) {
  v8s p = *(const v8su *)x, q = *(const v8su *)(x + 8); v8s L = __builtin_shufflevector(p, q, 0, 2, 4, 6, 8, 10, 12, 14), R = __builtin_shufflevector(p, q, 1, 3, 5, 7, 9, 11, 13, 15);
#define CV(s, a, b, c, d) __builtin_convertvector(__builtin_convertvector(__builtin_shufflevector(s, s, a, b, c, d), v4i), v4)
  v4 h0 = *(const v4 *)h, h1 = *(const v4 *)(h + 4); *l = hsum(CV(L, 0, 1, 2, 3) * h0 + CV(L, 4, 5, 6, 7) * h1) * (1.f / 32768); *r = hsum(CV(R, 0, 1, 2, 3) * h0 + CV(R, 4, 5, 6, 7) * h1) * (1.f / 32768);
}
/** variable-rate read of 16-bit PCM; returns the number of frames produced. Memory must hold 8 valid frames on both sides (loops: wrapped copies). */
static int readPcm(const i16 *d, int ch, f64 *pos, f32 r0, f32 r1, f32 *l, f32 *r, int i, int n, int loop, u32 ls, u32 le, u32 len) {
  f64 p = *pos; f32 q = r0, dq = (r1 - r0) / n; const f32(*tab)[8] = (const f32(*)[8])sinc[bankOf(maxf(r0, r1))]; f64 end = loop ? le : len, span = (f64)le - ls;
  for (; i < n; i++) {
    if (p >= end) { if (!loop) break; do p -= span; while (p >= end); } int ip = (int)p; const f32 *h = tab[(int)((f32)(p - ip) * PH)];
    if (ch == 2) dot8s2(d + 2 * (ip - 3), h, l + i, r + i); else l[i] = dot8s(d + ip - 3, h); p += q; q += dq;
  }
  *pos = p; return i;
}
/** ring[(w+i) - d(i)] with d moving linearly from d0 to d1 */
static void readRing(const f32 *ring, u32 w, f32 d0, f32 d1, f32 *o, int n) {
  f32 d = d0 + 5, dd = (d1 - d0) / n; const f32(*tab)[8] = (const f32(*)[8])sinc[0]; for (int i = 0; i < n; i++, d += dd) { int id = (int)d; f32 f = 1 - (d - id); u32 k = w + i - id - 1; o[i] = dot8f(ring + ((k - 3) & RM), tab[(int)(f * PH)]); }
}

// ---------------------------------------------------------------- head-related transfer functions: minimum-phase FIR pair on a sphere grid (mirror-symmetric head) plus interaural delay
static void hrirAt(f32 az /* deg, + = left */, f32 el, f32 *h, f32 *dly) {
  const f32 *H = (const f32 *)MEM(C.g.hrir), *D = (const f32 *)MEM(C.g.itd); if (az < 0) az += 360; f32 a = az * (HAZ / 360.f), e = clampf((el + 50) * .1f, 0, HEL - 1.001f);
  int a0 = (int)a, e0 = (int)e; f32 fa = a - a0, fe = e - e0; a0 %= HAZ; int a1 = (a0 + 1) % HAZ; f32 w[4] = {(1 - fa) * (1 - fe), fa * (1 - fe), (1 - fa) * fe, fa * fe}; int ix[4] = {e0 * HAZ + a0, e0 * HAZ + a1, (e0 + 1) * HAZ + a0, (e0 + 1) * HAZ + a1};
  const f32 *p0 = H + ix[0] * HT, *p1 = H + ix[1] * HT, *p2 = H + ix[2] * HT, *p3 = H + ix[3] * HT; v4 w0 = S4(w[0]), w1 = S4(w[1]), w2 = S4(w[2]), w3 = S4(w[3]);
  for (int k = 0; k < HT; k += 4) ST(h + k, LD(p0 + k) * w0 + LD(p1 + k) * w1 + LD(p2 + k) * w2 + LD(p3 + k) * w3); *dly = D[ix[0]] * w[0] + D[ix[1]] * w[1] + D[ix[2]] * w[2] + D[ix[3]] * w[3];
}
/** x has HT-1 samples of history in front; h is stored time-reversed */
static void fir(const f32 *x, const f32 *h, f32 *o, int n) {
  int i = 0; for (; i + 4 <= n; i += 4) { v4 a = S4(0), b = a, c = a, d = a; const f32 *q = x + i - HT + 1; for (int k = 0; k < HT; k += 4) { v4 t = *(const v4 *)(h + k); a += LD(q + k) * t; b += LD(q + k + 1) * t; c += LD(q + k + 2) * t; d += LD(q + k + 3) * t; }
    v4 u0 = __builtin_shufflevector(a, b, 0, 4, 1, 5), u1 = __builtin_shufflevector(c, d, 0, 4, 1, 5), u2 = __builtin_shufflevector(a, b, 2, 6, 3, 7), u3 = __builtin_shufflevector(c, d, 2, 6, 3, 7);
    ST(o + i, __builtin_shufflevector(u0, u1, 0, 1, 4, 5) + __builtin_shufflevector(u0, u1, 2, 3, 6, 7) + __builtin_shufflevector(u2, u3, 0, 1, 4, 5) + __builtin_shufflevector(u2, u3, 2, 3, 6, 7)); }
  for (; i < n; i++) { v4 a = S4(0); const f32 *q = x + i - HT + 1; for (int k = 0; k < HT; k += 4) a += LD(q + k) * *(const v4 *)(h + k); o[i] = hsum(a); }
}

// ---------------------------------------------------------------- generators
/** wind in stereo: two independent noises through wandering band-passes, whistle and leaf rustle. p: 0 centre Hz, 1 Q, 2 gust depth, 3 gust rate, 4 whistle, 5 whistle Hz, 6 rustle, 7 rustle rate */
static void genWind(VCtl *c, VSt *s, f32 *l, f32 *r, int n) {
  f32 *m = s->ns; f32 kn = 1 - m_exp(-TAU * maxf(c->p[3], .02f) * n * ifs);
  for (int h = 0; h < 2; h++) { f32 *o = h ? r : l; f32 *q = m + 2 + h * 12;
    for (int j = 0; j < 3; j++) { q[j] += (rnd(&s->seed) * 2.6f - q[j]) * kn * .5f; q[j + 3] += (q[j] - q[j + 3]) * kn; }
    f32 hz = clampf(c->p[0] * m_exp(q[3] * .9f * c->p[2]), 30, 9000), amp = m_exp(q[4] * 1.9f * c->p[2]); svfc(&s->nc[h], hz, maxf(c->p[1], .3f)); svfc(&s->nc[2 + h], clampf(c->p[5] * m_exp(q[3] * .5f), 80, 9000), 14); f32 a0 = q[6], da = (amp - a0) / n; q[6] = amp; f32 wh = c->p[4] * amp * amp;
    f32 ru = c->p[6], kr = 1 - m_exp(-TAU * maxf(c->p[7], 1) * ifs); f32 pk0 = q[7], pk1 = q[8], rs = q[9], rg = q[10], rt = q[11];
    for (int i = 0; i < n; i++) { f32 w = rnd(&s->seed); pk0 += (w - pk0) * .12f; pk1 += (w - pk1) * .012f; f32 x = pk0 * 1.6f + pk1 * 5.f; f32 y = svbp(&s->nf[h], &s->nc[h], x) * 1.6f + x * .10f; if (wh > 1e-5f) y += svbp(&s->nf[2 + h], &s->nc[2 + h], w) * wh * 6; y *= a0; a0 += da;
      if (ru > 1e-5f) { if (rnd01(&s->seed) < kr) rt = rnd01(&s->seed); rt *= .9994f; rg += (rt * rt - rg) * .004f; f32 hp = w - rs; rs += hp * .35f; y += hp * rg * ru * amp; } o[i] = y; }
    q[7] = pk0; q[8] = pk1; q[9] = rs; q[10] = rg; q[11] = rt; }
}
/** droplets. p: 0 impacts per second, 1 centre Hz, 2 hiss, 3 plinks per second (drops into puddles), 4 plink Hz, 5 spread of sizes */
static void genRain(VCtl *c, VSt *s, f32 *l, f32 *r, int n) {
  enum { G = 6 }; static f32 gr[NV][20][8]; f32(*g)[8] = gr[s - V]; f32 *m = s->ns; if (m[0] == 0) { m[0] = 1; for (int k = 0; k < 20; k++) for (int j = 0; j < 8; j++) g[k][j] = 0; }
  f32 pI = c->p[0] * ifs, pP = c->p[3] * ifs; f32 hs = c->p[2]; svfc(&s->nc[0], clampf(c->p[1] * 1.7f, 300, 14000), .6f);
  for (int i = 0; i < n; i++) { f32 w = rnd(&s->seed), w2 = rnd(&s->seed); l[i] = svbp(&s->nf[0], &s->nc[0], w) * hs; r[i] = svbp(&s->nf[1], &s->nc[0], w2) * hs; f32 u = rnd01(&s->seed);
    if (u < pI + pP) { int k = (int)(m[1]); m[1] = k >= 19 ? 0 : k + 1; f32 *q = g[k]; int pl = u >= pI; f32 z = rnd01(&s->seed), hz = pl ? c->p[4] * m_exp(rnd(&s->seed) * .55f) : c->p[1] * m_exp(rnd(&s->seed) * maxf(c->p[5], .1f)); f32 w0 = TAU * minf(hz, 15000) * ifs; q[0] = 0; q[1] = 1; q[2] = w0; q[3] = pl ? 1 + 9e-6f * (1 + z) : 1; q[4] = (pl ? .5f : .28f) * z * z * z + .02f; q[5] = pl ? 1 - ifs * lerpf(22, 60, z) : 1 - ifs * lerpf(700, 2600, z); q[6] = rnd01(&s->seed); } }
  for (int k = 0; k < 20; k++) { f32 *q = g[k]; if (q[4] < 1e-5f) continue; f32 ph = q[0], w = q[2], a = q[4], gl = __builtin_sqrtf(1 - q[6]), gR = __builtin_sqrtf(q[6]); for (int i = 0; i < n; i++) { ph += w; if (ph > PI) ph -= TAU; w *= q[3]; f32 y = ph * (1.27323954f - .405284735f * absf(ph)) * a; a *= q[5]; l[i] += y * gl; r[i] += y * gR; } q[0] = ph; q[2] = w; q[4] = a; }
}
/** air rushing past (car body, helmet, glider). p: 0 cut Hz, 1 buffeting depth, 2 hiss share */
static void genAir(VCtl *c, VSt *s, f32 *l, f32 *r, int n) {
  f32 *m = s->ns; f32 a = onepole(maxf(c->p[0], 60)); f32 kn = kblk(n, .045f); for (int h = 0; h < 2; h++) { f32 *o = h ? r : l, *q = m + h * 6; q[4] += (rnd(&s->seed) * 2.2f - q[4]) * kn; q[5] += (q[4] - q[5]) * kn * .7f; f32 g1 = m_exp(q[5] * c->p[1] * 1.6f), g = q[3] > 0 ? q[3] : g1, dg = (g1 - g) / n; q[3] = g1; for (int i = 0; i < n; i++) { f32 w = rnd(&s->seed); q[0] += (w - q[0]) * a; q[1] += (q[0] - q[1]) * a; q[2] += (w - q[2]) * .3f; o[i] = (q[1] * 2.4f + (w - q[2]) * c->p[2]) * g + DN; g += dg; } }
}
/** beeper (vario, alarms, test tones). p: 0 Hz, 1 odd harmonics, 2 second partial ratio, 3 its level, 4 beeps per second (0 = steady), 5 duty, 6 siren depth, 7 siren rate */
static void genTone(VCtl *c, VSt *s, f32 *l, int n) {
  f32 *m = s->ns; f32 k = kblk(n, .012f); if (m[3] == 0) m[3] = c->p[0]; f32 h1 = m[3] + (c->p[0] - m[3]) * k, hz = m[3], dh = (h1 - hz) / n; m[3] = h1; for (int i = 0; i < n; i++) { hz += dh; f32 f = hz; if (c->p[6] > 0) { m[4] += c->p[7] * ifs; if (m[4] >= 1) m[4] -= 1; f *= 1 + c->p[6] * (absf(m[4] * 4 - 2) - 1); }
    m[0] += TAU * f * ifs; if (m[0] > PI) m[0] -= TAU; m[1] += TAU * f * c->p[2] * ifs; if (m[1] > PI) m[1] -= TAU; f32 y = m[0] * (1.27323954f - .405284735f * absf(m[0])), z = m[1] * (1.27323954f - .405284735f * absf(m[1])); y = y + c->p[1] * tanhq(y * 4) + c->p[3] * z; f32 gt = 1; if (c->p[4] > 0) { m[2] += c->p[4] * ifs; if (m[2] >= 1) m[2] -= 1; gt = m[2] < c->p[5]; } m[5] += (gt - m[5]) * .006f; l[i] = y * m[5]; }
}

// ---------------------------------------------------------------- engines
#include "engine.inc"

// ---------------------------------------------------------------- speech and loudspeaker colours: high-pass, two low-passes, presence, drive, carrier noise
static const f32 FX[7][9] = {{0}, {330, .8f, 3300, .8f, 3600, 1900, .9f, 2.2f, .0025f}, {430, .8f, 2900, .9f, 3300, 1650, 1.6f, 4.5f, .012f}, {480, 1.1f, 4200, .9f, 5200, 2100, 2.2f, 3.5f, .0f}, {70, .7f, 9500, .7f, 12500, 130, .8f, 1.0f, 0}, {210, .9f, 4300, .7f, 6000, 850, 1.1f, 1.7f, 0}, {190, .8f, 5200, .7f, 7000, 1300, .9f, 1.5f, 0}};
static void applyFx(VCtl *c, VSt *s, f32 *b, int h, int n) {
  const f32 *f = FX[c->fx]; if (s->fxId != c->fx) { s->fxId = c->fx; for (int j = 0; j < 4; j++) s->fc[j].hz = -1; } svfc(&s->fc[0], f[0], f[1]); svfc(&s->fc[1], f[2], f[3]); svfc(&s->fc[2], f[4], .6f); svfc(&s->fc[3], f[5], 1.2f); Svf *z = s->fx[h]; f32 dr = f[7], og = 1 / __builtin_sqrtf(dr);
  for (int i = 0; i < n; i++) { f32 x = svhp(z, &s->fc[0], b[i]); x += svbp(z + 3, &s->fc[3], x) * f[6]; if (dr > 1) x = tanhq(x * dr) * og; if (f[8] > 0) { s->fxn += (absf(x) - s->fxn) * .0004f; x += rnd(&s->seed) * f[8] * minf(1, s->fxn * 60); } b[i] = svlp(z + 2, &s->fc[2], svlp(z + 1, &s->fc[1], x)); }
}

// ---------------------------------------------------------------- voices
static void vstart(VCtl *c, VSt *s, int vi) {
  u32 sd = s->seed; __builtin_memset(s, 0, sizeof *s); s->seed = sd ? rng(&sd) : 0x9e3779b9u * (vi + 1) + 77; s->ack = c->seq; s->state = ST_WAIT; s->t0 = (i64)(((unsigned long long)c->t0hi << 32) | c->t0lo); s->pos = c->offset; s->inc = c->rate; s->env = c->fadeIn > 0 ? 0 : 1; s->envInc = c->fadeIn > 0 ? 1 / (c->fadeIn * fs) : 0;
  s->g = c->gain; s->spr = c->spread; s->ht = c->hrtf; s->wd = c->width; for (int k = 0; k < 3; k++) s->d[k] = (&c->dx)[k]; for (int k = 0; k < NRV; k++) s->sg[k] = c->send[k]; s->lpHz = c->lp; s->airHz = c->air; s->hpHz = c->hp; s->D = s->D1 = c->delay; s->Dg = 1; for (int k = 0; k < NTAP; k++) { s->td[k] = s->td1[k] = c->tap[k][0]; s->tp[k] = c->tap[k][2]; }
  if (c->flags & V_RING) zero(ringMem[vi], RING + 16);
}
static void ringPut(f32 *R, u32 w, const f32 *x, int n) { for (int i = 0; i < n; i++) { u32 k = (w + i) & RM; R[k] = x[i]; if (k < 16) R[RING + k] = x[i]; } }

static void voice(int vi, int n) {
  VCtl *c = &C.v[vi]; VSt *s = &V[vi]; u32 seq = *(volatile u32 *)&c->seq; if (seq != s->ack) { vstart(c, s, vi); c->state = ST_WAIT; __asm__ __volatile__("" ::: "memory"); *(volatile u32 *)&c->ack = seq; } if (!s->state) return;
  int fl = c->flags, world = fl & V_WORLD; if (world && frozen) return; int i0 = 0; if (!ok(c->gain + c->rate + c->lp + c->air + c->hp + c->dx + c->dy + c->dz + c->spread + c->hrtf + c->delay + c->send[0] + c->send[1] + c->send[2] + c->width)) return;
  if (s->state == ST_WAIT) { i64 d = s->t0 - frame; if (d >= n) { if (c->rel == seq) { s->state = c->state = ST_FREE; } return; } i0 = d > 0 ? (int)d : 0; s->state = c->state = ST_ON; }
  if (s->state == ST_ON && c->rel == seq) { s->state = c->state = ST_OFF; s->envInc = -1 / (maxf(c->fadeOut, .002f) * fs); if (s->env > 1) s->env = 1; }
  static f32 bl[BLK] __attribute__((aligned(16))), br[BLK] __attribute__((aligned(16))), t[BLK] __attribute__((aligned(16))), dl[BLK], dr[BLK]; int st = 0, m = n; zero(bl, BLK); zero(br, BLK); f32 wr = world ? wR : 1;
  // --- source
  if (!s->src_end) switch (c->type) {
    case T_SAMPLE: { f32 k = kblk(n, .03f), r1 = s->inc + (c->rate - s->inc) * k; st = c->ch == 2; m = readPcm((const i16 *)MEM(c->ptr), c->ch, &s->pos, clampf(s->inc * wr, .01f, 7.5f), clampf(r1 * wr, .01f, 7.5f), bl, br, i0, n, fl & V_LOOP, c->ls, c->le, c->len); s->inc = r1; if (m < n) s->src_end = 1; c->cursor = (f32)s->pos; break; }
    case T_STREAM: { SSt *q = &S[c->src]; if (q->live) { st = 1; for (int i = i0; i < n; i++) { bl[i] = q->o[0][i]; br[i] = q->o[1][i]; } } break; }
    case T_ENGINE: { const f32(*o)[BLK] = engOut[c->src]; f32 a = c->p[0], b = c->p[1], d = c->p[2], a0 = s->ns[0], b0 = s->ns[1], d0 = s->ns[2]; if (!s->ns[3]) { a0 = a; b0 = b; d0 = d; s->ns[3] = 1; } f32 k = kblk(n, .04f) / n; f32 da = (a - a0) * k, db = (b - b0) * k, dd = (d - d0) * k; for (int i = 0; i < n; i++) { bl[i] = o[0][i] * a0 + o[1][i] * b0 + o[2][i] * d0; a0 += da; b0 += db; d0 += dd; } s->ns[0] = a0; s->ns[1] = b0; s->ns[2] = d0; break; }
    case T_NOISE: st = 1; if (c->sub == N_WIND) genWind(c, s, bl, br, n); else if (c->sub == N_RAIN) genRain(c, s, bl, br, n); else genAir(c, s, bl, br, n); break;
    case T_TONE: genTone(c, s, bl, n); break;
    default: s->src_end = 1;
  }
  { f32 q = 0; for (int i = 0; i < n; i++) q += absf(bl[i]) + absf(br[i]); if (!ok(q)) { zero(bl, BLK); zero(br, BLK); zero(s->ns, 48); __builtin_memset(s->nf, 0, sizeof s->nf); } } // one broken source must never silence the rest
  // --- envelope, colour, level
  f32 e = s->env, de = s->envInc; int done = 0; f32 pk = 0; if (de != 0) { for (int i = i0; i < n; i++) { e += de; if (e >= 1) { e = 1; if (de > 0) de = s->envInc = 0; } else if (e <= 0) { e = 0; if (de < 0) done = 1; } bl[i] *= e; br[i] *= e; } s->env = e; }
  if (c->fx > 0 && c->fx < 7) { applyFx(c, s, bl, 0, n); if (st) applyFx(c, s, br, 1, n); }
  for (int i = 0; i < n; i++) pk = maxf(pk, absf(bl[i])); s->lv = maxf(pk, s->lv * m_exp(-n * ifs * 14)); c->level = s->lv;
  if (done) { s->src_end = 1; }
  f32 kt = kblk(n, c->tau > 0 ? c->tau : .02f), kf = kblk(n, .035f); f32 g0 = s->g, g1 = g0 + (c->gain - g0) * kt; s->g = g1; if (world) { g0 *= wG0; g1 *= wG; }
  int b = c->bus < 0 || c->bus >= NB ? 0 : c->bus; f32 *BL = busL[b], *BR = busR[b];
  s->lpHz += (c->lp - s->lpHz) * kf; s->airHz += (c->air - s->airHz) * kf; s->hpHz += (c->hp - s->hpHz) * kf; svfc(&s->lpc, s->lpHz > 19000 ? 20000 : s->lpHz, .68f); f32 ka = s->airHz > 19500 ? 1 : onepole(s->airHz), kh = s->hpHz > 15 ? onepole(s->hpHz) : 0; int useLp = s->lpHz < 19000;

  if (fl & V_FLAT) { // stereo bed, music, interface
    for (int h = 0; h < 2; h++) { f32 *x = h ? (st ? br : bl) : bl, *o = h ? BR : BL; if (h && !st && !useLp && ka == 1 && !kh) { f32 g = g0, d = (g1 - g0) / n; for (int i = 0; i < n; i++, g += d) o[i] += x[i] * g; break; } f32 *y = h ? dr : dl; f32 as = s->airS[h], hs = s->hpS[h];
      for (int i = 0; i < n; i++) { f32 v = x[i]; if (useLp) v = svlp(&s->lps[h], &s->lpc, v); as += (v - as) * ka + DN; v = as; if (kh) { hs += (v - hs) * kh; v -= hs; } y[i] = v; } s->airS[h] = as; s->hpS[h] = hs; f32 g = g0, d = (g1 - g0) / n; for (int i = 0; i < n; i++, g += d) o[i] += y[i] * g; }
    for (int k = 0; k < NRV; k++) { f32 a = s->sg[k], z = a + (c->send[k] - a) * kt; s->sg[k] = z; if (a > 1e-6f || z > 1e-6f) { f32 d = (z - a) / n; for (int i = 0; i < n; i++, a += d) rin[k][i] += (bl[i] + (st ? br[i] : bl[i])) * .5f * a; } }
    if (s->src_end) { s->state = c->state = ST_FREE; } return;
  }
  // --- spatial voices: mono core, stereo sources keep their width as two points
  f32 wd1 = s->wd + (c->width - s->wd) * kf; int two = st && c->width > .01f && !(fl & V_RING); s->wd = wd1; if (st && !two) for (int i = 0; i < n; i++) bl[i] = (bl[i] + br[i]) * .5f;
  f32 *x = bl; f32 *R = ringMem[vi]; int tail = 0;
  if (fl & V_RING) { // propagation: the read head trails by the travel time, so motion gives a true Doppler shift
    ringPut(R, s->w, x, n); f32 kd = kblk(n, .028f); f32 D0 = s->D, tgt = clampf(c->delay, 0, RING - 9000); f32 jump = absf(tgt - s->D); f32 a = s->Dg; if (jump > 2600) { if (a <= .001f) { s->D = s->D1 = D0 = tgt; } else s->Dg = maxf(0, a - n * ifs * 60); } else { s->D1 += (tgt - s->D1) * kd; s->D += (s->D1 - s->D) * kd; s->Dg = minf(1, a + n * ifs * 60); }
    readRing(R, s->w, D0, s->D, t, n); if (a != 1 || s->Dg != 1) { f32 d = (s->Dg - a) / n; for (int i = 0; i < n; i++, a += d) t[i] *= a; } tail = (int)s->D + 64;
    for (int k = 0; k < NTAP; k++) { f32 tg = c->tap[k][1], td = c->tap[k][0], g = s->tg[k]; if (tg < 1e-5f && g < 1e-5f) { s->td[k] = s->td1[k] = td; continue; } f32 d0 = s->td[k], a0 = g, a1; if (absf(td - d0) > 260) { if (g < 2e-4f) { s->td[k] = s->td1[k] = d0 = td; s->tp[k] = c->tap[k][2]; a1 = g; } else a1 = g + (0 - g) * kblk(n, .010f); } else { s->td1[k] += (td - s->td1[k]) * kd; s->td[k] += (s->td1[k] - s->td[k]) * kd; a1 = g + (tg - g) * kblk(n, .03f); s->tp[k] += (c->tap[k][2] - s->tp[k]) * kf; } s->tg[k] = a1; if (world) { a0 *= wG0; a1 *= wG; }
      static f32 q[BLK]; readRing(R, s->w, minf(D0 + d0, RING - 300), minf(s->D + s->td[k], RING - 300), q, n); f32 kl = onepole(c->tap[k][3]), z = s->tl[k], th = (s->tp[k] + 1) * PI / 4, gl = m_cos(th), gr = m_sin(th), d = (a1 - a0) / n; for (int i = 0; i < n; i++, a0 += d) { z += (q[i] - z) * kl + DN; BL[i] += z * a0 * gl; BR[i] += z * a0 * gr; } s->tl[k] = z; int e2 = (int)(s->D + s->td[k]) + 64; if (e2 > tail) tail = e2; }
    s->w += n; x = t;
  }
  for (int h = 0; h < (two ? 2 : 1); h++) { f32 *y = h ? br : x; f32 as = s->airS[h]; for (int i = 0; i < n; i++) { as += (y[i] - as) * ka + DN; y[i] = as; } s->airS[h] = as; }
  for (int k = 0; k < NRV; k++) { f32 a = s->sg[k], z = a + (c->send[k] - a) * kt; s->sg[k] = z; if (world) { a *= wG0; z *= wG; } if (a > 1e-6f || z > 1e-6f) { f32 d = (z - a) / n; f32 *q = rin[k]; if (two) for (int i = 0; i < n; i++, a += d) q[i] += (x[i] + br[i]) * .5f * a; else for (int i = 0; i < n; i++, a += d) q[i] += x[i] * a; } }
  if (g0 > 1e-6f || g1 > 1e-6f) {
    for (int h = 0; h < (two ? 2 : 1); h++) { f32 *y = h ? br : x; f32 hs = s->hpS[h]; if (useLp) for (int i = 0; i < n; i++) y[i] = svlp(&s->lps[h], &s->lpc, y[i]); if (kh) for (int i = 0; i < n; i++) { hs += (y[i] - hs) * kh + DN; y[i] -= hs; } s->hpS[h] = hs; f32 g = g0, d = (g1 - g0) / n; for (int i = 0; i < n; i++, g += d) y[i] *= g; }
    f32 od[3] = {s->d[0], s->d[1], s->d[2]}; f32 L2 = 0; for (int k = 0; k < 3; k++) { s->d[k] += ((&c->dx)[k] - s->d[k]) * kt; L2 += s->d[k] * s->d[k]; } if (L2 < .01f) { for (int k = 0; k < 3; k++) s->d[k] = (&c->dx)[k]; L2 = 1; } else { L2 = 1 / __builtin_sqrtf(L2); for (int k = 0; k < 3; k++) s->d[k] *= L2; }
    f32 sp0 = s->spr, sp1 = sp0 + (c->spread - sp0) * kf; s->spr = sp1; f32 h0 = s->ht, hT = C.g.hrir && C.g.headphones > .5f && !two ? c->hrtf : 0, h1 = h0 + (hT - h0) * kblk(n, .06f); if (hT == 0 && h1 < .004f) h1 = 0; if (hT == 1 && h1 > .996f) h1 = 1; s->ht = h1;
    if (h1 > 0 || h0 > 0) { // binaural
      f32 ddx = absf(s->d[0] - s->hd[0]) + absf(s->d[1] - s->hd[1]) + absf(s->d[2] - s->hd[2]); static f32 nL[HT] __attribute__((aligned(16))), nR[HT] __attribute__((aligned(16))), wL[HT] __attribute__((aligned(16))), wR2[HT] __attribute__((aligned(16))); int mv = !s->hv || ddx > .006f; f32 d0L = s->dL, d0R = s->dR;
      if (mv) { f32 az = m_atan2(-s->d[0], s->d[2]) * (180 / PI), el = m_atan2(s->d[1], __builtin_sqrtf(s->d[0] * s->d[0] + s->d[2] * s->d[2])) * (180 / PI); f32 a, b2; hrirAt(az, el, nL, &a); hrirAt(-az, el, nR, &b2); s->dL = a; s->dR = b2; for (int k = 0; k < 3; k++) s->hd[k] = s->d[k]; if (!s->hv) { d0L = a; d0R = b2; for (int k = 0; k < HT; k++) { s->cL[k] = nL[k]; s->cR[k] = nR[k]; } s->hv = 1; mv = 0; } }
      for (int i = 0; i < n; i++) s->ib[ITDH + i] = x[i]; f32 *yL = s->hL + HT, *yR = s->hR + HT; const f32(*tab)[8] = (const f32(*)[8])sinc[0]; f32 a = d0L, da = (s->dL - d0L) / n, q = d0R, dq = (s->dR - d0R) / n;
      for (int i = 0; i < n; i++, a += da, q += dq) { int ia = (int)a, iq = (int)q; yL[i] = dot8f(s->ib + ITDH + i - ia - 1 - 3 - 4, tab[(int)((1 - (a - ia)) * PH)]); yR[i] = dot8f(s->ib + ITDH + i - iq - 1 - 3 - 4, tab[(int)((1 - (q - iq)) * PH)]); }
      for (int i = 0; i < ITDH; i++) s->ib[i] = s->ib[n + i];
      if (!mv) { fir(yL, s->cL, dl, n); fir(yR, s->cR, dr, n); } else { int q4 = (n + 3) / 4; for (int j = 0; j < n; j += q4) { int z = n - j < q4 ? n - j : q4; f32 u = minf(1, (j + z * .5f) / n); v4 u1 = S4(u), u0 = S4(1 - u); for (int k = 0; k < HT; k += 4) { ST(wL + k, LD(s->cL + k) * u0 + LD(nL + k) * u1); ST(wR2 + k, LD(s->cR + k) * u0 + LD(nR + k) * u1); } fir(yL + j, wL, dl + j, z); fir(yR + j, wR2, dr + j, z); } for (int k = 0; k < HT; k++) { s->cL[k] = nL[k]; s->cR[k] = nR[k]; } }
      for (int i = 0; i < HT; i++) { s->hL[i] = s->hL[n + i]; s->hR[i] = s->hR[n + i]; }
      f32 a0 = h0 * (1 - sp0), a1 = h1 * (1 - sp1), b0 = h0 * sp0 * .7071f, b1 = h1 * sp1 * .7071f, daa = (a1 - a0) / n, dbb = (b1 - b0) / n; for (int i = 0; i < n; i++, a0 += daa, b0 += dbb) { BL[i] += dl[i] * a0 + yL[i] * b0; BR[i] += dr[i] * a0 + yR[i] * b0; }
    } else s->hv = 0;
    if (h1 < 1 || h0 < 1) { // amplitude panning; with headphones the far ear also gets the head's delay and shadow
      f32 hp = C.g.headphones > .5f ? 1 : 0; int two1 = two ? 2 : 1; for (int h = 0; h < two1; h++) { f32 *y = h ? br : x; f32 ox = od[0], nx = s->d[0]; if (two) { f32 w = wd1 * (h ? 1 : -1), cz = s->d[2]; ox = clampf(ox + w * maxf(.3f, absf(cz)), -1, 1); nx = clampf(nx + w * maxf(.3f, absf(cz)), -1, 1); }
        ox *= (1 - sp0); nx *= (1 - sp1); f32 pan0 = (clampf(ox, -1, 1) * (hp ? .8f : .97f) + 1) * PI / 4, pan1 = (clampf(nx, -1, 1) * (hp ? .8f : .97f) + 1) * PI / 4; f32 k0 = 1 - h0, k1 = 1 - h1; f32 gl0 = m_cos(pan0) * k0, gl1 = m_cos(pan1) * k1, gr0 = m_sin(pan0) * k0, gr1 = m_sin(pan1) * k1, a = (gl1 - gl0) / n, q = (gr1 - gr0) / n;
        if (hp && !two && !(h1 > 0)) { f32 d0 = ox * 15, d1 = nx * 15; for (int i = 0; i < n; i++) s->ib[ITDH + i] = y[i]; const f32(*tab)[8] = (const f32(*)[8])sinc[0]; f32 u = 16 + d0, du = (d1 - d0) / n, z = 16 - d0; f32 kL = onepole(nx > 0 ? lerpf(20000, 1900, nx) : 20000), kR = onepole(nx < 0 ? lerpf(20000, 1900, -nx) : 20000); f32 sl = s->shL, sr = s->shR; for (int i = 0; i < n; i++, u += du, z -= du, gl0 += a, gr0 += q) { int iu = (int)u, iz = (int)z; f32 p = dot8f(s->ib + ITDH + i - iu - 8, tab[(int)((1 - (u - iu)) * PH)]), r = dot8f(s->ib + ITDH + i - iz - 8, tab[(int)((1 - (z - iz)) * PH)]); sl += (p - sl) * kL + DN; sr += (r - sr) * kR + DN; BL[i] += sl * gl0; BR[i] += sr * gr0; } s->shL = sl; s->shR = sr; for (int i = 0; i < ITDH; i++) s->ib[i] = s->ib[n + i]; }
        else for (int i = 0; i < n; i++, gl0 += a, gr0 += q) { BL[i] += y[i] * gl0; BR[i] += y[i] * gr0; } }
    }
  }
  if (s->src_end) { if (!s->drain) s->drain = tail + 256; s->drain -= n; if (s->drain <= 0) { s->state = c->state = ST_FREE; } }
}

// ---------------------------------------------------------------- reverb: early reflections + 16-line feedback delay network
#define NL 16
#define DL 16384
#define PRE 65536
typedef struct { u32 ack, w; f32 ln[NL][DL], in[PRE], ap[4][2048], lp[NL], hp, et[NER], o1, o2, wet, er, la, ph; f32 sz, L[NL]; i32 quiet; } RSt;
static RSt RV[NRV];
static const f32 RR[NL] = {.5179f, .5663f, .6151f, .6733f, .7219f, .7841f, .8527f, .9107f, .9851f, 1.0639f, 1.1311f, 1.2163f, 1.3037f, 1.3999f, 1.5031f, 1.6087f};
static void reverb(int ri, int n) {
  RCtl *c = &C.g.rv[ri]; RSt *s = &RV[ri]; if (c->clear != s->ack) { s->ack = c->clear; __builtin_memset(s->ln, 0, sizeof s->ln); __builtin_memset(s->in, 0, sizeof s->in); __builtin_memset(s->ap, 0, sizeof s->ap); zero(s->lp, NL); zero(s->et, NER); s->wet = 0; s->sz = 0; s->quiet = 0; } if (c->size < 1) return; if (frozen) return;
  f32 kw = kblk(n, .06f); f32 w0 = s->wet, w1 = w0 + (c->wet - w0) * kw; s->wet = w1; f32 *x = rin[ri]; f32 pk = 0; for (int i = 0; i < n; i++) pk = maxf(pk, absf(x[i])); s->quiet = pk > 1e-6f ? 0 : s->quiet + n; if ((w1 < 1e-5f && w0 < 1e-5f) || s->quiet > fs * maxf(c->rt, .3f) * 1.6f + PRE) return;
  if (s->sz == 0) s->sz = c->size; s->sz += (c->size - s->sz) * kblk(n, 1.5f); f32 kh = onepole(c->hpIn); static f32 y[NL][BLK], z[BLK], a[BLK], el[BLK], eR[BLK]; u32 w = s->w; f32 h = s->hp; for (int i = 0; i < n; i++) { h += (x[i] - h) * kh + DN; s->in[(w + i) & (PRE - 1)] = x[i] - h; } s->hp = h;
  // early part
  f32 e0 = s->er, e1 = e0 + (c->er - e0) * kw; s->er = e1; zero(el, n); zero(eR, n); for (int k = 0; k < c->ntap && k < NER; k++) { const f32 *t = c->tap[k]; u32 d = (u32)clampf(t[0], 1, PRE - 200); f32 kl = onepole(t[3]), q = s->et[k]; for (int i = 0; i < n; i++) { q += (s->in[(w + i - d) & (PRE - 1)] - q) * kl + DN; el[i] += q * t[1]; eR[i] += q * t[2]; } s->et[k] = q; }
  // diffusion
  u32 pre = (u32)clampf(c->pre, 0, PRE - 200); for (int i = 0; i < n; i++) z[i] = s->in[(w + i - pre) & (PRE - 1)]; static const int AL[4] = {173, 269, 401, 557}; f32 df = c->diff; for (int k = 0; k < 4; k++) { f32 *b = s->ap[k]; for (int i = 0; i < n; i++) { u32 p = (w + i) & 2047; f32 d = b[(p - AL[k]) & 2047]; f32 v = z[i] - d * df; b[p] = v; z[i] = d + v * df; } }
  // network
  f32 rt = maxf(c->rt, .08f), sum = 0; for (int j = 0; j < NL; j++) { f32 len = clampf(s->sz * RR[j], n + 12, DL - 40); int L = (int)len | 1; f32 g = m_exp(-6.9078f * L * ifs / rt), gh = m_exp(-6.9078f * L * ifs / maxf(rt * c->hf, .03f)); /* one-pole whose gain at 5 kHz meets the high-frequency decay */ f32 q = clampf(gh / g, .02f, .9995f), cw = .7933f /* cos(2pi 5k/48k) */; f32 b = (1 - q * q * cw), cc = 1 - q * q; f32 pz = cc <= 1e-6f ? 0 : clampf((b - __builtin_sqrtf(maxf(b * b - cc * cc, 0))) / cc, 0, .97f), al = 1 - pz; sum += L; f32 lp = s->lp[j]; const f32 *b0 = s->ln[j]; f32 *o = y[j];
    if (j < 4 && c->mod > 0) { f32 ph = s->ph * (1 + .31f * j) + j * 1.7f; f32 m0 = (1 + m_sin(ph)) * c->mod, m1 = (1 + m_sin(ph + TAU * .43f * (1 + .31f * j) * n * ifs)) * c->mod, dm = (m1 - m0) / n; for (int i = 0; i < n; i++, m0 += dm) { int im = (int)m0; f32 f = m0 - im; u32 p = w + i - L - im; f32 v = b0[p & (DL - 1)] * (1 - f) + b0[(p - 1) & (DL - 1)] * f; lp += (v - lp) * al + DN; o[i] = lp * g; } }
    else for (int i = 0; i < n; i++) { lp += (b0[(w + i - L) & (DL - 1)] - lp) * al + DN; o[i] = lp * g; } s->lp[j] = lp; }
  s->ph += TAU * .43f * n * ifs; if (s->ph > 6283.18530717959f) s->ph -= 6283.18530717959f;
  // output normalised so that the tail of a unit impulse carries unit energy whatever the size and decay
  f32 en = __builtin_sqrtf(2.f * 13.8f * sum / (NL * fs * rt)); f32 l0 = s->la, l1 = l0 + (c->late - l0) * kw; s->la = l1; f32 ko = onepole(c->lpOut); f32 o1 = s->o1, o2 = s->o2, g = w0, dg = (w1 - w0) / n, wi = c->width;
  static f32 A[BLK], B[BLK]; for (int i = 0; i < n; i++) { A[i] = y[0][i] - y[2][i] + y[4][i] - y[6][i] + y[8][i] - y[10][i] + y[12][i] - y[14][i]; B[i] = y[1][i] - y[3][i] + y[5][i] - y[7][i] + y[9][i] - y[11][i] + y[13][i] - y[15][i]; }
  for (int i = 0; i < n; i++, g += dg) { f32 u = (f32)i / n, la = (l0 + (l1 - l0) * u) * en * .5f, e = e0 + (e1 - e0) * u, M = (A[i] + B[i]) * .5f, D = (A[i] - B[i]) * .5f * wi; f32 p = (M + D) * la + el[i] * e, q = (M - D) * la + eR[i] * e; o1 += (p - o1) * ko + DN; o2 += (q - o2) * ko + DN; a[i] = g; el[i] = o1 * g; eR[i] = o2 * g; } s->o1 = o1; s->o2 = o2;
  for (int st = 1; st < NL; st <<= 1) for (int j = 0; j < NL; j++) if (!(j & st)) { f32 *p = y[j], *q = y[j + st]; for (int i = 0; i < n; i++) { f32 u = p[i], v = q[i]; p[i] = u + v; q[i] = u - v; } }
  for (int j = 0; j < NL; j++) { f32 *b0 = s->ln[j], sg = j & 1 ? -.5f : .5f; for (int i = 0; i < n; i++) b0[(w + i) & (DL - 1)] = y[j][i] * .25f + z[i] * sg; } s->w += n;
  f32 u0 = wG0, du = (wG - wG0) / n; for (int i = 0; i < n; i++, u0 += du) { busL[NB - 1][i] += el[i] * u0; busR[NB - 1][i] += eR[i] * u0; }
}

// ---------------------------------------------------------------- streams
static void stream(int si, int n) {
  SCtl *c = &C.s[si]; SSt *s = &S[si]; u32 seq = *(volatile u32 *)&c->seq; if (seq != s->ack) { s->ack = seq; s->on = 1; s->pos = 0; s->rate = 1; s->t0 = (i64)(((unsigned long long)c->t0hi << 32) | c->t0lo); s->g = 0; c->rd = 0; *(volatile u32 *)&c->ack = seq; } s->live = 0; if (!s->on || !c->ptr || !c->play) return; if (c->play == 2 && frozen) return;
  if (frame + n <= s->t0) return; int i0 = s->t0 > frame ? (int)(s->t0 - frame) : 0; f32 r = c->rate * (c->play == 2 ? wR : 1), r0 = s->rate; s->rate = r; f64 need = (n - i0) * (f64)maxf(r, r0) + 10; u32 wr = *(volatile u32 *)&c->wr; zero(s->o[0], n); zero(s->o[1], n); s->live = 1;
  f64 left = (f64)wr - s->pos - need; if (left < 0) { /* the decoder is late: the tape runs on in silence, so that it stays with the clock and with its sisters */ if (wr) { c->under++; s->pos += (n - i0) * (f64)r; *(volatile u32 *)&c->rd = (u32)s->pos; } s->g = 0; return; } static i16 tmp[2 * (BLK * 8 + 32)]; u32 a = (u32)s->pos; int cnt = (int)need + 12; if (cnt > BLK * 8 + 24) cnt = BLK * 8 + 24; const i16 *d = (const i16 *)MEM(c->ptr); u32 cap = c->cap; int ch = c->ch; for (int i = 0; i < cnt; i++) { i64 f = (i64)a - 4 + i; u32 k = f < 0 ? 0 : (u32)f & (cap - 1); if (ch == 2) { tmp[2 * i] = d[2 * k]; tmp[2 * i + 1] = d[2 * k + 1]; } else tmp[2 * i] = tmp[2 * i + 1] = d[k]; }
  f64 p = s->pos - a; readPcm(tmp + 8, 2, &p, r0, r, s->o[0], s->o[1], i0, n, 0, 0, 0, BLK * 8); s->pos = a + p; *(volatile u32 *)&c->rd = (u32)s->pos;
  // fades in within 4 ms; when the decoder falls behind, the last 25 ms fade out instead of breaking off
  f32 g = s->g, g1 = minf(minf(1, g + n * ifs * 250), clampf((f32)((left - n * (f64)r) * (1. / 1200)), 0, 1)); if (g < 1 || g1 < 1) { f32 dg = (g1 - g) / maxf(1, n - i0); for (int i = i0; i < n; i++) { g += dg; s->o[0][i] *= g; s->o[1][i] *= g; } s->g = g1; }
}

// ---------------------------------------------------------------- master
#define LA 144
static f32 gB[NB], gM = 0, mlp = 20000, mhp = 20; static SvfC mc, hc; static Svf ms[2], hs[2]; static f32 dkEnv, dk = 0; static f32 laL[LA], laR[LA], box[LA], mn[256]; static u32 mi[256], mh, mt, lt; static f32 boxSum = LA, relG = 1; static f32 kw[2][4], lufs = 1e-9f; static f32 ringPh; static u32 capW;
static void master(int n) {
  GCtl *g = &C.g; f32 k = kblk(n, .03f); // dialogue ducking: envelope of the voice bus pushes music, ambience and effects down
  f32 e = 0; for (int i = 0; i < n; i++) e += busL[1][i] * busL[1][i] + busR[1][i] * busR[1][i]; e = __builtin_sqrtf(e / (2 * n)); dkEnv += (e - dkEnv) * (e > dkEnv ? kblk(n, .015f) : kblk(n, maxf(g->duckHold, .1f))); f32 tgt = maxf(clampf((dkEnv * gB[1] - .004f) * 60, 0, 1), g->duckOn); dk += (tgt - dk) * kblk(n, tgt > dk ? .05f : .35f); g->duck = dk; f32 dg[NB] = {dbg(g->duckSfx * dk), 1, dbg(g->duckMusic * dk), dbg(g->duckAmb * dk), 1, dbg(g->duckSfx * dk)};
  zero(outL, n); zero(outR, n); for (int b = 0; b < NB; b++) { f32 a = gB[b], z = a + (g->bus[b] * dg[b] - a) * k, d = (z - a) / n, p = 0, q = 0; gB[b] = z; for (int i = 0; i < n; i++, a += d) { f32 l = busL[b][i] * a, r = busR[b][i] * a; outL[i] += l; outR[i] += r; p = maxf(p, maxf(absf(l), absf(r))); q += l * l + r * r; } g->pk[b] = maxf(p, g->pk[b] * .97f); g->rms[b] += (q / (2 * n) - g->rms[b]) * kblk(n, .3f); if (!ok(g->rms[b])) g->rms[b] = 0; }
  mlp += (g->lp - mlp) * kblk(n, .05f); mhp += (g->hp - mhp) * k; svfc(&mc, mlp > 19000 ? 20000 : mlp, .7f); svfc(&hc, clampf(mhp, 18, 2000), .7f); f32 a = gM, z = a + (g->master - a) * k, d = (z - a) / n; gM = z; f32 lpon = mlp < 19000; f32 pkm = 0, grm = 1, sq = 0;
  static const f32 K[2][5] = {{1.53512486f, -2.69169619f, 1.19839281f, -1.69065929f, .73248077f}, {1, -2, 1, -1.99004745f, .99007225f}};
  for (int i = 0; i < n; i++, a += d) {
    f32 l = outL[i] * a, r = outR[i] * a; if (!(ok(l) && ok(r))) { l = r = 0; ms[0] = ms[1] = hs[0] = hs[1] = (Svf){0, 0}; } if (lpon) { l = svlp(&ms[0], &mc, l); r = svlp(&ms[1], &mc, r); } l = svhp(&hs[0], &hc, l); r = svhp(&hs[1], &hc, r);
    if (g->ring > 1e-5f) { ringPh += TAU * 5230 * ifs; if (ringPh > PI) ringPh -= TAU; f32 y = ringPh * (1.27323954f - .405284735f * absf(ringPh)) * g->ring; l += y; r += y * .8f; }
    // look-ahead limiter: sliding minimum of the needed gain, released slowly, smoothed by a box as long as the look-ahead
    f32 p = maxf(absf(l), absf(r)), need = p > g->ceil ? g->ceil / p : 1; while (mh != mt && mn[(mt - 1) & 255] >= need) mt--; mn[mt & 255] = need; mi[mt & 255] = lt; mt++; while (lt - mi[mh & 255] > LA) mh++; f32 cur = mn[mh & 255]; relG = minf(cur, relG + (1 - relG) * .00018f + 1e-6f); u32 q = lt % LA; boxSum += relG - box[q]; box[q] = relG; f32 gn = minf(1, boxSum / LA); f32 dl = laL[q], dr = laR[q]; laL[q] = l; laR[q] = r; lt++; dl *= gn; dr *= gn; dl = clampf(dl, -.995f, .995f); dr = clampf(dr, -.995f, .995f); outL[i] = dl; outR[i] = dr; grm = minf(grm, gn); pkm = maxf(pkm, maxf(absf(dl), absf(dr)));
    for (int h = 0; h < 2; h++) { f32 x = h ? dr : dl; f32 *w = kw[h]; f32 y = K[0][0] * x + w[0]; w[0] = K[0][1] * x - K[0][3] * y + w[1]; w[1] = K[0][2] * x - K[0][4] * y + DN; f32 v = y + w[2]; w[2] = -2 * y - K[1][3] * v + w[3]; w[3] = y - K[1][4] * v + DN; sq += v * v; }
  }
  if (lt % (LA * 4096) < (u32)n) { boxSum = 0; for (int i = 0; i < LA; i++) boxSum += box[i]; } lufs += (sq / n - lufs) * kblk(n, .4f); g->lufs = -.691f + 4.3429448f * m_log(maxf(lufs, 1e-10f)); g->master_pk = maxf(pkm, g->master_pk * .97f); g->gr = grm;
  if (g->capPtr && g->capLen) { i16 *o = (i16 *)MEM(g->capPtr); for (int i = 0; i < n; i++) { u32 w = capW % g->capLen; o[2 * w] = (i16)(outL[i] * 32767); o[2 * w + 1] = (i16)(outR[i] * 32767); capW++; } g->capPos = capW; } else capW = 0;
}

#ifndef __wasm__
EXPORT void setmem(void *p) { nativeMem = p; }
#endif
EXPORT Ctl *ctl(void) { return &C; }
EXPORT f32 *out(int c) { return c ? outR : outL; }
EXPORT void init(f32 rate) {
  fs = rate; ifs = 1 / rate; mkSinc(); engInit(); for (int i = 0; i < LA; i++) box[i] = 1; for (int b = 0; b < NB; b++) C.g.bus[b] = 1; GCtl *g = &C.g; g->master = 1; g->worldRate = g->worldOn = 1; g->lp = 20000; g->hp = 20; g->headphones = 1; g->ceil = .89f; g->duckMusic = -9; g->duckAmb = -5; g->duckSfx = -3; g->duckHold = .2f;
  for (int i = 0; i < NRV; i++) { RCtl *r = &g->rv[i]; r->rt = 1; r->hf = .6f; r->size = 0; r->diff = .6f; r->late = 1; r->er = 1; r->hpIn = 80; r->lpOut = 12000; r->width = 1; r->mod = 5; }
}
EXPORT void process(int n, f64 fr) {
  frame = (i64)fr; GCtl *g = &C.g; for (int b = 0; b < NB; b++) { zero(busL[b], n); zero(busR[b], n); } for (int k = 0; k < NRV; k++) zero(rin[k], n);
  wG0 = wG; f32 st = n * ifs * 18; wG = g->worldOn > .5f ? minf(1, wG + st) : maxf(0, wG - st); frozen = wG0 <= 0 && wG <= 0; wR += (g->worldRate - wR) * kblk(n, .04f);
  for (int i = 0; i < NST; i++) stream(i, n); for (int i = 0; i < NEN; i++) engUse[i] = 0; int act = 0; for (int i = 0; i < NV; i++) { VCtl *c = &C.v[i]; if ((V[i].state || c->seq != V[i].ack) && c->type == T_ENGINE && c->src >= 0 && c->src < NEN) engUse[c->src] = 1; }
  if (!frozen) for (int i = 0; i < NEN; i++) if (engUse[i]) engineRun(i, n); for (int i = 0; i < NV; i++) { voice(i, n); act += V[i].state != 0; } for (int i = 0; i < NRV; i++) reverb(i, n); master(n); g->active = act; *(volatile u32 *)&g->blocks = g->blocks + 1;
}
