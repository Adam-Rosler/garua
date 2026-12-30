// Sea state shared by GPU upload, worker and CPU sampler. No GPU code here. The WGSL twins of the functions marked [=wgsl] live in shaders/atmo_sea.wgsl: change both together.
import { hash32 } from '../../../core/rng';
export const G = 9.81, TREP = 1024;
/** FFT patches (m) and wavelength bands (m) */
export const PATCH = [1117, 191, 31, 5.3], BAND: [number, number][] = [[1117, 22], [22, 3.7], [3.7, .6], [.6, .045]];
/** reference wind (m/s) of the stored spectrum; other winds scale the bands, see bandScale() */
export const UREF = 6, WDIR = .358;
/** the breeze has only the few kilometres from the point of Chorrillos to raise waves: short, steep ones (13 m long at 6 m/s); what comes from the open sea is in the two swells */
const kp = (U: number) => { const Tp = 1.1 + .30 * U; const w = 2 * Math.PI / Tp; return w * w / G; };
/** omnidirectional elevation spectrum of the wind sea (m³): saturated tail, JONSWAP-like peak */
export function windS(k: number, U: number) { const p = kp(U), B = .0058 * (U / 6) ** .75, r = p / k, s = k < p ? .07 : .09, g = 2.2 ** Math.exp(-((Math.sqrt(k / p) - 1) ** 2) / (2 * s * s * 4)); return B * k ** -3 * Math.exp(-1.25 * r * r) * g / (1 + (k / 330) ** 2) * (k > 90 ? .85 : 1); }
/** second swell from the south, 9.5 s */
const SW2 = { T: 9.6, Hs: .36, dir: .02, w: .16 };
const swell2 = (k: number) => { const k0 = (2 * Math.PI / SW2.T) ** 2 / G, x = Math.log(k / k0) / SW2.w; return (SW2.Hs / 4) ** 2 * Math.exp(-.5 * x * x) / (k * SW2.w * Math.sqrt(2 * Math.PI)); };
/** variance (m²) and mean square slope of the wind sea in a wavelength band */
export function bandVar(U: number, hi: number, lo: number) { const a = Math.log(2 * Math.PI / hi), b = Math.log(2 * Math.PI / lo), n = 48; let v = 0, s = 0; for (let i = 0; i < n; i++) { const k = Math.exp(a + (b - a) * (i + .5) / n), d = windS(k, U) * k * (b - a) / n; v += d; s += d * k * k; } return [v, s]; }
const REF = BAND.map(b => bandVar(UREF, b[0], b[1])), VSW = (SW2.Hs / 4) ** 2;
/** amplitude factor of every cascade for wind U (reference 1); the long band holds the second swell, which does not care about the local wind */
export function bandScale(U: number, out: number[] = []) { const u = Math.max(.6, U); for (let i = 1; i < 4; i++) out[i] = Math.sqrt(bandVar(u, BAND[i][0], BAND[i][1])[1] / REF[i][1]); out[0] = Math.sqrt((VSW + bandVar(u, BAND[0][0], BAND[0][1])[0]) / (VSW + REF[0][0])); return out; }
const spread = (th: number, s: number) => { const c = Math.cos(th / 2); return c <= 0 ? 0 : c ** (2 * s); };
const norm = new Map<number, number>(); const spreadN = (s: number) => { let v = norm.get(s); if (v === undefined) { v = 0; for (let i = 0; i < 256; i++) v += spread(i / 256 * 2 * Math.PI - Math.PI, s) * 2 * Math.PI / 256; norm.set(s, v); } return v; };
/** h0(k) of cascade c, N×N complex, standard FFT index order (0 … N/2, −N/2 … −1). dir convention: x east, z south */
export function makeH0(c: number, N: number): Float32Array { const L = PATCH[c], dk = 2 * Math.PI / L, o = new Float32Array(N * N * 2), k0 = 2 * Math.PI / BAND[c][0], k1 = 2 * Math.PI / BAND[c][1], P = kp(UREF); const wx = Math.sin(WDIR), wz = -Math.cos(WDIR), sx = Math.sin(SW2.dir), sz = -Math.cos(SW2.dir); const M = 256;
  // the random numbers belong to the wave vector, so a 128² and a 256² transform (or the CPU copy) describe the same sea
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = i < N / 2 ? i : i - N, m = j < N / 2 ? j : j - N; if (n === -N / 2 || m === -N / 2) continue; const kx = n * dk, kz = m * dk, k = Math.hypot(kx, kz); if (k < k0 * (c ? 1 : .5) || k >= k1) continue; const s = Math.max(1, Math.round(k < P * 1.2 ? 9 : 9 * (P * 1.2 / k) ** .62)), a = Math.atan2(kx * wz - kz * wx, kx * wx + kz * wz); let S = windS(k, UREF) * (spread(a, s) / spreadN(s) * .94 + .06 / (2 * Math.PI)) / k; if (c === 0) { const b = Math.atan2(kx * sz - kz * sx, kx * sx + kz * sz); S += swell2(k) * spread(b, 40) / spreadN(40) / k; }
    const h = hash32(n + M, m + M, c, 811), u1 = ((h >>> 8) + .5) / 16777216, u2 = ((hash32(m + M, n + M, c, 977) >>> 8) + .5) / 16777216, r = Math.sqrt(-2 * Math.log(u1)) * .5 * Math.sqrt(S) * dk, t = 2 * Math.PI * u2; const q = (j * N + i) * 2; o[q] = r * Math.cos(t); o[q + 1] = r * Math.sin(t); } return o; }
/** angular frequency, quantised so that the whole sea repeats after TREP seconds without a jump [=wgsl] */
export const omega = (k: number) => { const w = Math.sqrt(G * k * (1 + (k / 370) ** 2)), q = 2 * Math.PI / TREP; return Math.max(1, Math.round(w / q)) * q; };
/** surface choppiness */ export const CHOP = 1.12;

// ---------------------------------------------------------------- the long south-west swell: single crests travelling along the rays of the eikonal field, breaking on the beaches
export const T0 = 13.5;
/** crest speed (m/s) of the long swell over depth h [=wgsl] */
export const speed = (h: number) => Math.sqrt(G * h / (1 + .0098 * h));
/** travel direction of the swell in deep water (x east, z south), crest speed there */
export const SWDIR = [.6198, -.7848], CDEEP = speed(28);

/** repeatable hash of a crest number, exact in 32-bit integers on both sides [=wgsl] */
export const hc = (n: number, s: number) => { let q = (Math.imul(n | 0, 1597334677) ^ Math.imul(s | 0, 3812015801)) >>> 0; q = Math.imul(q ^ (q >>> 15), 2246822519) >>> 0; q = Math.imul(q ^ (q >>> 13), 3266489917) >>> 0; return ((q ^ (q >>> 16)) >>> 8) / 16777216; };
/** smooth noise along a crest [=wgsl] */
export const vn = (x: number, n: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hc(i + 4096, n) * (1 - u) + hc(i + 4097, n) * u; };
/** height factor (sets of 7–9 waves, neighbours) and phase offset (periods) of crest n; the GPU gets them as a table */
export const crestRow = (n: number, o: number[]) => { const set = .5 + .5 * Math.cos(2 * Math.PI * (n / 8.5 + .3 * Math.sin(n * .37))); o[0] = (.55 + .50 * set) * (.80 + .40 * hc(n, 3)); o[1] = .16 * (hc(n, 5) - .5); return o; };
const R0 = [0, 0], rowA = new Float32Array(256), rowS = new Float32Array(256), rowN = new Int32Array(256).fill(-1); const row = (n: number) => { const i = n & 255; if (rowN[i] !== n) { crestRow(n, R0); rowA[i] = R0[0]; rowS[i] = R0[1]; rowN[i] = n; } return i; };
/** height of crest n at ray coordinate q (m) relative to the mean swell: sets, neighbours, sections [=wgsl] */
export const crestAmp = (n: number, q: number) => rowA[row(n)] * (.58 + .58 * vn(q / 150, n * 7 + 1) + .22 * vn(q / 47, n * 7 + 2) + .12 * vn(q / 17, n * 7 + 8));
/** phase shift of crest n (periods) [=wgsl] */
export const crestShift = (n: number, q: number) => rowS[row(n)] + .10 * (vn(q / 260, n * 7 + 3) - .5) + .018 * (vn(q / 61, n * 7 + 4) - .5);
/** crest number and position within the wave −.5 … .5 (negative: crest still to come) [=wgsl] */
export function crest(t: number, tau: number, q: number, out: number[]) { const p = (t - tau) / T0, n0 = Math.floor(p), u = p - n0, w = u * u * (3 - 2 * u), s = p + crestShift(n0, q) * (1 - w) + crestShift(n0 + 1, q) * w, n = Math.floor(s + .5); out[0] = n; out[1] = s - n; return out; }
export interface Prof { /** elevation over still water */ y: number; /** forward throw of the lip (m, along the travel direction) */ dx: number; /** breaking stage: < 0 before, 0…1 lip falling, > 1 bore */ e: number; /** local height of this crest (m) */ H: number; /** crest speed, m/s */ c: number; /** 0…1 how close to the crest */ p: number }
/** local wave height and breaking stage of a crest with offshore height H0 (exposure included) where it has depth h: [H, e] [=wgsl] */
export function breaker(h0: number, H0: number, out: number[]) { const h = Math.max(h0, .25), Hs = H0 * Math.min(1.9, Math.max(1, (14 / h) ** .25)), e = (Hs / (.82 * h) - 1) / .16; let H = Hs; if (e > 0) H = Math.min(Hs, h * (.50 + .32 * Math.exp(-e * .40))); out[0] = H * Math.min(1, Math.max(0, (h0 + .15) / .6)); out[1] = e; return out; }
const ss = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** wave shape at phase f for a crest of height H and stage e over depth h0 [=wgsl] */
export function profile(f: number, h0: number, H: number, e: number, out: Prof): Prof { const h = Math.max(h0, .25), c = speed(h), L = c * T0, ka = Math.sqrt(.75 * Math.max(H, .05) / (h * h * h)), m = Math.min(70, Math.max(1, (.3 * L * ka) ** 2)), sk = ss((e + 2.6) / 2.6), wf = 1 - .62 * sk, wb = 1 + .35 * sk, x = Math.min(.5, Math.max(-.5, f / (f < 0 ? wf : wb))), b = .5 + .5 * Math.cos(2 * Math.PI * x), p = b ** m, mean = .5 * (wf + wb) / Math.sqrt(Math.PI * m + 1), st = Math.min(1, Math.max(0, e)), lip = Math.max(0, (p - .55) / .45), fade = e > 1 ? Math.max(0, 1 - (e - 1) * 1.2) : 1; out.dx = H * (1.15 * st * lip * lip * fade + .25 * sk * p); out.y = H * (p - mean - .70 * st * st * lip * lip * lip * fade); out.e = e; out.H = H; out.c = c; out.p = p; return out; }
/** share of each FFT cascade that survives in depth h [=wgsl] */
export const FADE = [2.2, .6, .15, .03]; export const fftFade = (c: number, h: number) => { const d = Math.max(0, h); return d / (d + FADE[c]); };
/** seconds one swash lasts; elevation (m over still water) of its edge `since` seconds after the bore reached the shoreline, R = run-up height: quick up, slow back [=wgsl] */
export const TSW = 9.5, SWG = .72; export const swashEdge = (since: number, R: number) => { const s = since / TSW; if (s <= 0 || s >= 1) return -1e3; const x = s ** SWG; return R * 4 * x * (1 - x); };
/** run-up height (m) of crest n at ray coordinate q for offshore height H0 and exposure K, with lobes along the beach [=wgsl] */
export const runup = (n: number, q: number, H0: number, K: number) => (.30 + .42 * H0 * crestAmp(n, q) * K) * (.72 + .42 * vn(q / 13, n * 7 + 5) + .16 * vn(q / 3.1, n * 7 + 6));
