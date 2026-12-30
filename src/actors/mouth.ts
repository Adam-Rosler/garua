// What a mouth does while it says a sentence. Spanish is written nearly as it is spoken, so the text of a line gives the
// sounds; loudness and hiss of the recording say when each of them happens. Neighbouring sounds share the lips
// (dominance blending after Cohen & Massaro), so a mouth prepares the next vowel while it still closes for an m.
// Pure functions without the engine: tests/actors/mouth.mjs runs them in Node.

/** channels of a mouth pose */
export const M = { jaw: 0, wide: 1, round: 2, seal: 3, bite: 4, lift: 5 } as const;
export const MOUTH_N = 6;
const enum P { rest, a, e, i, o, u, bil, lab, den, s, r, rr, l, n, pal, ch, vel, stop }

/** per sound: jaw (degrees), spread, rounding, lips sealed, lower lip at the teeth, upper lip up (mm) | grip on: jaw, spread + rounding, seal + bite | length (ms) | loudness, hiss as the ear gets them */
const S: number[][] = [];
S[P.rest] = [.3, 0, 0, 0, 0, 0, .5, .3, .6, 160, .02, .1];
S[P.a] = [9.6, .3, 0, 0, 0, 1.1, 1, .7, 1, 85, .95, .05];
S[P.e] = [6, .72, 0, 0, 0, .8, .9, .9, 1, 80, .88, .06];
S[P.i] = [3.6, 1, 0, 0, 0, .5, .8, 1, 1, 72, .72, .08];
S[P.o] = [6.2, 0, .72, 0, 0, .3, .9, 1, 1, 82, .9, .03];
S[P.u] = [3.6, 0, 1, 0, 0, .1, .8, 1.1, 1, 74, .7, .03];
S[P.bil] = [1.2, .05, .05, 1, 0, 0, 1.1, .2, 3.2, 72, .38, .03]; // m, b, p: the lips meet, always
S[P.lab] = [2.4, .15, 0, 0, 1, .7, 1, .4, 2.6, 85, .25, .5]; // f
S[P.den] = [3.4, .15, 0, 0, 0, .3, .7, .15, .7, 52, .5, .06]; // d
S[P.s] = [1.7, .35, 0, 0, 0, .5, 1.1, .35, .8, 90, .42, 1];
S[P.r] = [4, .1, 0, 0, 0, .2, .4, .12, .5, 36, .6, .08];
S[P.rr] = [3.6, .05, .15, 0, 0, .2, .7, .25, .6, 82, .55, .12];
S[P.l] = [4.6, .15, 0, 0, 0, .3, .5, .15, .6, 52, .66, .05];
S[P.n] = [3, .15, 0, 0, 0, .2, .6, .15, .6, 58, .55, .04];
S[P.pal] = [2.8, .5, .05, 0, 0, .3, .8, .4, .7, 68, .58, .14]; // y, ll, ñ
S[P.ch] = [2, 0, .5, 0, 0, .5, 1.1, .7, .9, 92, .3, .9];
S[P.vel] = [4.4, 0, 0, 0, 0, .2, .3, .08, .4, 60, .4, .2]; // g, j: the back of the tongue, the lips are already elsewhere
S[P.stop] = [3, .1, 0, 0, 0, .2, .55, .1, .6, 66, .12, .25]; // t, k
export const SHAPES: readonly (readonly number[])[] = S;

export interface Track {
  /** sounds in order */ p: Uint8Array;
  /** start of every sound and the end of the last one (s), n + 1 numbers */ t: Float32Array;
  /** 1 = stressed vowel, 2 = of a word called out or asked */ str: Uint8Array;
  n: number; dur: number;
  /** the text was laid over the recording, not only spread over its length */ heard: boolean;
}

const VOW: Record<string, P> = { a: P.a, e: P.e, i: P.i, o: P.o, u: P.u, á: P.a, é: P.e, í: P.i, ó: P.o, ú: P.u, ü: P.u };
const ONE: Record<string, P> = { b: P.bil, v: P.bil, p: P.bil, m: P.bil, f: P.lab, d: P.den, s: P.s, z: P.s, l: P.l, n: P.n, ñ: P.pal, j: P.vel, k: P.stop, t: P.stop, w: P.u };
const PAUSE: Record<string, number> = { ',': 170, ';': 240, ':': 240, '.': 340, '!': 340, '?': 340, '…': 420, '—': 220, '–': 220 };
const isV = (c: string | undefined) => c !== undefined && VOW[c] !== undefined;

/** Spanish spelling → sounds with their usual length in ms */
export function sounds(text: string): { p: number[]; ms: number[]; str: number[] } {
  const p: number[] = [], ms: number[] = [], str: number[] = []; let loud = false;
  const add = (k: P, st = 0, len = 0) => { p.push(k); ms.push(len || S[k][9]); str.push(st); };
  for (const m of text.toLowerCase().normalize('NFC').matchAll(/[a-záéíóúüñ]+|[¡¿,;:.!?…—–]/g)) {
    const w = m[0];
    if (w === '¡' || w === '¿') { loud = true; continue; }
    if (PAUSE[w]) { // lengthened before a pause, as everybody does
      for (let k = p.length - 1, q = 0; k >= 0 && q < 2 && p[k] !== P.rest; k--, q++) ms[k] *= 1.45;
      if (w === '!' || w === '?') loud = false;
      if (p.length && p[p.length - 1] === P.rest) ms[ms.length - 1] = Math.max(ms[ms.length - 1], PAUSE[w]); else if (p.length) add(P.rest, 0, PAUSE[w]); continue;
    }
    // stress: the written accent, else the last syllable but one after a vowel, n or s, else the last
    const nuc: number[] = []; let acc = -1, half = false;
    for (let i = 0; i < w.length; i++) {
      const c = w[i], d = w[i + 1];
      if (isV(c)) {
        if ('áéíóú'.includes(c)) acc = nuc.length;
        const weak = (c === 'i' || c === 'u' || c === 'ü') && (isV(d) || isV(w[i - 1]) && !half); // half of a diphthong
        half = weak; if (weak) { add(VOW[c], 0, 44); continue; } nuc.push(p.length); add(VOW[c]); continue;
      }
      half = false; if (c === 'h') continue;
      if (c === 'c') { if (d === 'h') { add(P.ch); i++; } else add(d !== undefined && 'eiéí'.includes(d) ? P.s : P.stop); continue; }
      if (c === 'q') { add(P.stop); if (d === 'u') i++; continue; }
      if (c === 'g') { if (d !== undefined && 'eiéí'.includes(d)) add(P.vel); else { add(P.vel); if (d === 'u' && 'eiéí'.includes(w[i + 2] ?? '#')) i++; } continue; }
      if (c === 'l' && d === 'l') { add(P.pal); i++; continue; }
      if (c === 'r') { const two = d === 'r'; add(two || i === 0 || 'nls'.includes(w[i - 1] ?? '#') ? P.rr : P.r); if (two) i++; continue; }
      if (c === 'x') { add(P.stop, 0, 45); add(P.s, 0, 70); continue; }
      if (c === 'y') { if (isV(d)) add(P.pal); else if (i && isV(w[i - 1])) add(P.i, 0, 50); else { nuc.push(p.length); add(P.i); } continue; }
      if ((c === 'n') && (d === 'v' || d === 'p' || d === 'b')) { add(P.bil, 0, 50); continue; } // «un vaso» is an m
      const k = ONE[c]; if (k !== undefined) add(k);
    }
    if (nuc.length > 1 || w.length > 3) { const k = acc >= 0 ? acc : /[aeiouns]$/.test(w) ? Math.max(0, nuc.length - 2) : nuc.length - 1, q = nuc[k]; if (q !== undefined) { str[q] = loud ? 2 : 1; ms[q] *= 1.28; } }
  }
  if (p.length && p[p.length - 1] !== P.rest) add(P.rest, 0, 120);
  return { p, ms, str };
}

const HOP = .02, LOG = Float32Array.from({ length: 64 }, (_, d) => Math.log(d + .35));
/** loudness (0..1) and hiss (0..1) of a recording in steps of 20 ms. About 0.3 ms per spoken second */
export function hear(pcm: ArrayLike<number>, ch: number, rate: number): { e: Float32Array; h: Float32Array } {
  const n = Math.floor(pcm.length / ch / (rate * HOP)), e = new Float32Array(n), h = new Float32Array(n), w = Math.floor(rate * HOP); let top = 1;
  for (let f = 0; f < n; f++) { let a = 0, d = 0, k = 0; for (let i = f * w, q = i + w - 1; i < q; i += 3) { const x = pcm[i * ch], y = pcm[(i + 1) * ch] - x; a += x * x; d += y * y; k++; } e[f] = Math.sqrt(a / k); h[f] = Math.sqrt(d / (a + 1)); }
  { const s = Float32Array.from(e).sort(); top = Math.max(30, s[Math.floor(n * .93)] ?? 30); }
  for (let f = 0; f < n; f++) { const x = Math.max(0, 1 + Math.log10(Math.max(1e-4, e[f] / top)) / 1.7); /* 34 dB range */ e[f] = x > 1 ? 1 : x; const z = (h[f] - .28) / .5; h[f] = x < .12 ? 0 : z < 0 ? 0 : z > 1 ? 1 : z; }
  return { e, h };
}

/** the sounds of a text in time. With `au` they are laid over the recording (dynamic programming over sound lengths), otherwise stretched to `dur` seconds */
export function track(text: string, dur: number, au?: { e: Float32Array; h: Float32Array } | null): Track | null {
  const q = sounds(text), n = q.p.length; if (!n) return null; const p = Uint8Array.from(q.p), str = Uint8Array.from(q.str), t = new Float32Array(n + 1), T: Track = { p, t, str, n, dur, heard: false };
  let sum = 0; for (const v of q.ms) sum += v; const k = dur * 1000 / sum; for (let i = 0; i < n; i++) t[i + 1] = t[i] + q.ms[i] * k / 1000;
  if (!au || au.e.length < 6) return T;
  // silence before and after is not part of the sentence
  const E = au.e, H = au.h; let f0 = 0, f1 = E.length; while (f0 < f1 && E[f0] < .22) f0++; while (f1 > f0 && E[f1 - 1] < .22) f1--; f0 = Math.max(0, f0 - 1); f1 = Math.min(E.length, f1 + 1);
  const end = p[n - 1] === P.rest ? n - 1 : n, F = f1 - f0; if (end < 1 || F < end) return T;
  let voiced = 0, len = 0; for (let f = f0; f < f1; f++) if (E[f] > .2) voiced++; for (let i = 0; i < end; i++) if (p[i] !== P.rest) len += q.ms[i];
  const pace = Math.min(2.2, Math.max(.45, voiced * HOP * 1000 / len)), D = 24, INF = 1e9;
  // best cost of having finished i sounds at frame f; only near the straight line through the text
  const at = new Float32Array(end + 1); for (let i = 0; i < end; i++) at[i + 1] = at[i] + (p[i] === P.rest ? q.ms[i] : q.ms[i] * pace); const sc = F / at[end], band = Math.max(18, Math.ceil(F * .2));
  let A = new Float32Array(F + 1).fill(INF), B = new Float32Array(F + 1); A[0] = 0; const from = new Uint8Array(end * (F + 1)), C = new Float32Array(F + 1);
  for (let i = 0; i < end; i++) {
    const s = S[p[i]], rest = p[i] === P.rest, el = s[10], hi = s[11], want = Math.max(1, (rest ? q.ms[i] : q.ms[i] * pace) / 20), mid = at[i + 1] * sc, lo = Math.max(1, Math.floor(mid - band)), up = Math.min(F, Math.ceil(mid + band)), max = rest ? 60 : D, stiff = rest ? .25 : .85, lw = Math.log(want + .35);
    C[0] = 0; for (let f = 0; f < F; f++) { const a = E[f0 + f] - el, b = H[f0 + f] - hi; C[f + 1] = C[f] + a * a * .9 + b * b * (hi > .4 ? 1.5 : .8); }
    B.fill(INF);
    for (let f = lo; f <= up; f++) { let best = INF, bd = 0; for (let d = rest ? 0 : 1; d <= max && d <= f; d++) { const a = A[f - d]; if (a >= INF) continue; const r = LOG[d] - lw, c = a + C[f] - C[f - d] + stiff * r * r; if (c < best) { best = c; bd = d; } } B[f] = best; from[i * (F + 1) + f] = bd; }
    const x = A; A = B; B = x;
  }
  if (A[F] >= INF) return T;
  for (let i = end - 1, f = F; i >= 0; i--) { t[i + 1] = (f0 + f) * HOP; f -= from[i * (F + 1) + f]; t[i] = (f0 + f) * HOP; }
  if (end < n) t[n] = Math.max(t[end] + .05, dur); T.heard = true; return T;
}

/** how far each group of channels reaches into its neighbours (1/s) and to which group a channel belongs */
const REACH = [15, 11, 24], GROUP = [0, 1, 1, 2, 2, 0];
const w3 = new Float32Array(3), acc3 = new Float32Array(3);
/** pose of the mouth at time s of the track → out[MOUTH_N]. `i0` = where to start looking (the return value of the last call) */
export function mouthAt(T: Track, s: number, out: Float32Array, i0 = 0): number {
  const { p, t, n } = T; let i = i0 < n && t[i0] <= s ? i0 : 0; while (i < n - 1 && t[i + 1] <= s) i++;
  out.fill(0); acc3.fill(0);
  for (let k = Math.max(0, i - 3), e = Math.min(n - 1, i + 4); k <= e; k++) {
    const a = t[k], b = t[k + 1], c = (a + b) / 2, half = (b - a) * .32, d = Math.max(0, Math.abs(s - c) - half), q = S[p[k]], len = b - a; if (len <= 0) continue;
    // sealed lips and teeth on the lip are short and complete; a hurried vowel opens less
    for (let g = 0; g < 3; g++) { const w = w3[g] = q[6 + g] * Math.exp(-REACH[g] * d - (g === 2 ? 14 * d : 0)); acc3[g] += w; }
    const hurry = p[k] >= P.a && p[k] <= P.u ? Math.min(1, .55 + len * 6) : 1;
    for (let g = 0; g < MOUTH_N; g++) out[g] += w3[GROUP[g]] * q[g] * (g === 0 ? hurry : 1);
  }
  for (let g = 0; g < MOUTH_N; g++) out[g] /= acc3[GROUP[g]] || 1;
  return i;
}
/** sentence made of nothing, for people who are talking out of earshot */
export function babble(next: () => number, words = 9): string { const C = 'bcdlmnprstv', V = 'aeioaeou'; let s = ''; for (let i = 0; i < words; i++) { const n = 1 + Math.floor(next() * 3); for (let k = 0; k < n; k++) s += C[Math.floor(next() * C.length)] + V[Math.floor(next() * V.length)] + (next() < .2 ? 'sn'[Math.floor(next() * 2)] : ''); s += next() < .22 ? ', ' : ' '; } return s.trim() + '.'; }
