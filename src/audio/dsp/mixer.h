// Control blocks shared between the main thread and the DSP. layout.c turns the offsets into layout.ts, so TypeScript never hard-codes them.
#pragma once
typedef float f32; typedef double f64; typedef int i32; typedef unsigned u32; typedef short i16; typedef long long i64; typedef unsigned char u8;
#define NV 64     // voices that really sound
#define NB 6      // buses: sfx voice music ambience ui room (reverb return)
#define NST 28    // decoded long recordings: music, radio, city beds
#define NEN 40    // engine instances
#define NED 16    // engine definitions
#define NRV 3     // reverbs (one outdoors, two indoors that cross-fade)
#define NTAP 5    // discrete reflections per voice
#define NER 24    // early reflections per reverb
#define NP 20     // generator parameters per voice
#define BLK 128
#define HAZ 72    // hrir grid: 5 degrees x 10 degrees, elevation -50..90
#define HEL 15
#define HT 96     // hrir taps

enum { T_NONE, T_SAMPLE, T_STREAM, T_ENGINE, T_NOISE, T_TONE };
enum { N_WIND, N_RAIN, N_AIR };
enum { V_LOOP = 1, V_WORLD = 2 /* obeys pause and slow motion */, V_FLAT = 4 /* no spatialisation, keeps stereo */, V_RING = 8 /* propagation delay line: doppler + reflections */ };
enum { ST_FREE, ST_WAIT, ST_ON, ST_OFF };
enum { FX_NONE, FX_PHONE, FX_RADIO, FX_MEGA, FX_CAR, FX_BOX, FX_PA };

typedef struct {
  // setup: written while the voice is free, then seq is bumped
  u32 seq; i32 type, sub, src; u32 ptr, len, ls, le;
  i32 ch, flags, bus, fx; u32 t0lo, t0hi; f32 offset, fadeIn;
  u32 rel; f32 fadeOut, tau, pre, pad0[4];
  // targets: may change at any time, the DSP smooths them
  f32 rate, gain, lp, air, hp, dx, dy, dz;                 // direction in head space: x right, y up, z ahead
  f32 spread, hrtf, delay, send[NRV], width, pad1;         // delay in samples
  f32 tap[NTAP][4];                                        // delay after the direct sound (samples), gain, pan -1..1, low-pass Hz
  f32 p[NP];
  // status
  u32 ack; i32 state; f32 level, cursor, pad2[12];
} VCtl;

typedef struct { u32 seq, ptr, cap; i32 ch; u32 wr, t0lo, t0hi; i32 play; f32 rate, pad0[3]; u32 ack, rd, under; i32 pad1; } SCtl;

typedef struct {
  u32 seq; i32 def; f32 rpm, load, on, wear, roll, rollHz; f32 wet, gravel, wind, windHz, whine, whineHz, turbo, turboHz;
  f32 pops, cold, brake, brakeHz; i32 lod /* 1 = computed at 24 kHz: enough for anything that is not close */; f32 pad0[7]; u32 ack; f32 level, phase, pad1;
} ECtl;

typedef struct {
  i32 n, kind; f32 idle, red; f32 off[8], un[8], run[8];
  f32 kap, open, dur, pist, base, top;                     // blow-down: outflow rate 1/s, ramp and duration (share of the cycle), piston flow, cylinder pressure at no/full load
  f32 pipeD, pipeR, pipeF, mufD, mufR, mufF, mufMix, cutLo, cutHi, asym, flow, rad, jitIdle, jitRun;
  f32 inHz, inQ, inG, in2Hz, in2Q, in2G, inBase, hiss, mech, mechHz, mechHz2, knock, kHz[5], kG[5], kQ;
  f32 eqHz[3], eqQ[3], eqDb[3], ord[8], ordG[8], pwm, avas, gEx, gIn, gMech, exLp, bayLp, vol[12], pad[1];   // exLp/bayLp: what air and sheet metal swallow; vol: calibrated gain at 6 speeds idle..red, first closed then open throttle
} EDef;

typedef struct { u32 clear; f32 wet, rt, hf, size, pre, diff, late, er, hpIn, lpOut, mod, width; i32 ntap; f32 pad[2]; f32 tap[NER][4]; } RCtl; // tap: delay, left, right, low-pass Hz

typedef struct {
  f32 bus[NB], master, worldRate, worldOn, lp, hp, ring, headphones, ceil, duckMusic, duckAmb, duckSfx, duckOn, duckHold, pad0[5];
  u32 hrir, itd, capPtr, capLen; u32 pad1[4];
  // status
  u32 blocks, capPos; f32 pk[NB], rms[NB], master_pk, gr, lufs, duck; i32 active; f32 cpu /* share of real time the audio thread needs, measured by processor.js */, pad2[2];
  RCtl rv[NRV];
} GCtl;

typedef struct { GCtl g; SCtl s[NST]; ECtl e[NEN]; EDef d[NED]; VCtl v[NV]; } Ctl;
