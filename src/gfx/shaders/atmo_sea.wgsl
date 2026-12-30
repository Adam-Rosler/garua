// The sea, shared by mesh, shading, swash, underwater and spray. WGSL twins of features/ocean/waves.ts (functions marked [=ts]): change both together.
// Group 1 of every pass that includes this file is the layout `sea` of features/ocean.ts.
#include "atmo_struct.wgsl"
#include "atmo_sea_struct.wgsl"
@group(1) @binding(0) var<uniform> A: Atm;
@group(1) @binding(1) var<uniform> S: Sea;
@group(1) @binding(2) var tFA: texture_2d<f32>;        // arrival time of the crest, ray coordinate (unfilterable)
@group(1) @binding(3) var tFB: texture_2d<f32>;        // relative height, depth, travel direction x z
@group(1) @binding(4) var tFC: texture_2d<f32>;        // rocks near, shore distance / 1020 m, pebbles, sea
@group(1) @binding(5) var tDisp: texture_2d_array<f32>; // λDx, η, λDz, whitecap foam
@group(1) @binding(6) var tDisp0: texture_2d_array<f32>; // previous frame
@group(1) @binding(7) var tSlope: texture_2d_array<f32>; // slope x, slope z, their squares summed
@group(1) @binding(8) var tRip: texture_2d<f32>;       // ripples around the camera: height, velocity, foam, -
@group(1) @binding(9) var tFoamT: texture_2d<f32>;     // lace thresholds, churn, bubbles, height
@group(1) @binding(10) var tCaus: texture_2d_array<f32>;
@group(1) @binding(11) var sAni: sampler;
const T0 = 13.5; const SWD = vec2f(0.6198, -0.7848); const SWP = vec2f(0.7848, 0.6198); const TSW = 9.5; const FADE = vec4f(2.2, 0.6, 0.15, 0.03);
fn hc(n: i32, s: i32) -> f32 { var q = (bitcast<u32>(n) * 1597334677u) ^ (bitcast<u32>(s) * 3812015801u); q = (q ^ (q >> 15u)) * 2246822519u; q = (q ^ (q >> 13u)) * 3266489917u; return f32((q ^ (q >> 16u)) >> 8u) / 16777216.0; } // [=ts]
fn vn(x: f32, n: i32) -> f32 { let i = floor(x); let f = x - i; let u = f * f * (3.0 - 2.0 * f); let k = i32(i); return mix(hc(k + 4096, n), hc(k + 4097, n), u); } // [=ts]
fn speedOf(h: f32) -> f32 { return sqrt(9.81 * h / (1.0 + 0.0098 * h)); } // [=ts]
fn crestAmp(n: i32, q: f32) -> f32 { return S.crest[n & 63].x * (0.58 + 0.58 * vn(q / 150.0, n * 7 + 1) + 0.22 * vn(q / 47.0, n * 7 + 2) + 0.12 * vn(q / 17.0, n * 7 + 8)); } // [=ts]
fn crestShift(n: i32, q: f32) -> f32 { return S.crest[n & 63].y + 0.10 * (vn(q / 260.0, n * 7 + 3) - 0.5) + 0.018 * (vn(q / 61.0, n * 7 + 4) - 0.5); } // [=ts]
fn breaker(h0: f32, H0: f32) -> vec2f { let h = max(h0, 0.25); let Hs = H0 * clamp(pow(14.0 / h, 0.25), 1.0, 1.9); let e = (Hs / (0.82 * h) - 1.0) / 0.16; var H = Hs; if (e > 0.0) { H = min(Hs, h * (0.50 + 0.32 * exp(-e * 0.40))); } return vec2f(H * sat((h0 + 0.15) / 0.6), e); } // [=ts]
fn ss1(x: f32) -> f32 { let t = sat(x); return t * t * (3.0 - 2.0 * t); }
/** y elevation, x forward throw, z closeness to the crest [=ts] */
fn profile(f: f32, h0: f32, H: f32, e: f32) -> vec3f { let h = max(h0, 0.25); let L = speedOf(h) * T0; let ka = sqrt(0.75 * max(H, 0.05) / (h * h * h)); let m = clamp(sq(0.3 * L * ka), 1.0, 70.0); let sk = ss1((e + 2.6) / 2.6); let wf = 1.0 - 0.62 * sk; let wb = 1.0 + 0.35 * sk; let x = clamp(f / select(wb, wf, f < 0.0), -0.5, 0.5); let b = 0.5 + 0.5 * cos(TAU * x); let p = pow(max(b, 1e-6), m); let mean = 0.5 * (wf + wb) / sqrt(PI * m + 1.0); let st = sat(e); let lip = max(0.0, (p - 0.55) / 0.45); let fade = select(1.0, max(0.0, 1.0 - (e - 1.0) * 1.2), e > 1.0); return vec3f(H * (1.15 * st * lip * lip * fade + 0.25 * sk * p), H * (p - mean - 0.70 * st * st * lip * lip * lip * fade), p); }
fn fftFade(h: f32) -> vec4f { let d = max(h, 0.0); return vec4f(d) / (vec4f(d) + FADE); } // [=ts]
struct Fld { tau: f32, q: f32, K: f32, h: f32, d: vec2f }
fn offshoreDist(p: vec2f) -> f32 { return (p.y - 1030.0) * 0.67 - (p.x + 700.0) * 0.74; }
fn fldB(p: vec2f) -> vec4f { let g = (p - S.grid.xy) * S.grid.z + 0.5; return textureSampleLevel(tFB, sLinC, g / S.grid2.xy, 0.0); }
/** 0 outside the solved area … 1 inside */
fn inGrid(p: vec2f) -> f32 { let g = (p - S.grid.xy) * S.grid.z; return sat(min(min(g.x, S.grid2.y - 1.0 - g.y), min(S.grid2.x - 1.0 - g.x, g.y) * 9.0) / 12.0); }
fn fld(p: vec2f) -> Fld { let k = inGrid(p); var o: Fld; let pt = dot(p, SWD) / S.grid2.z; let pq = dot(p, SWP); if (k <= 0.0) { let d = max(offshoreDist(p), 0.0); return Fld(pt, pq, 1.0, 10.5 * (1.0 - exp(-d / 340.0)) + 0.0045 * d + 0.3, SWD); }
  let g = (p - S.grid.xy) * S.grid.z; let i = vec2i(floor(g)); let f = g - floor(g); let mx = vec2i(S.grid2.xy) - 1; let a = textureLoad(tFA, clamp(i, vec2i(0), mx), 0).xy; let b = textureLoad(tFA, clamp(i + vec2i(1, 0), vec2i(0), mx), 0).xy; let c = textureLoad(tFA, clamp(i + vec2i(0, 1), vec2i(0), mx), 0).xy; let d = textureLoad(tFA, clamp(i + vec2i(1, 1), vec2i(0), mx), 0).xy; let r = mix(mix(a, b, f.x), mix(c, d, f.x), f.y); let B = fldB(p); return Fld(mix(pt, r.x, k), mix(pq, r.y, k), mix(1.0, B.x, k), B.y, normalize(mix(SWD, B.zw, k) + vec2f(1e-5, 0.0))); }
/** state of the long swell at a point: phase f of crest n, wave length L, depth h, local height H, stage e (both where the crest is), direction d, exposure K */
struct Sw { f: f32, n: i32, L: f32, h: f32, H: f32, e: f32, K: f32, q: f32, d: vec2f }
/** phase and crest number at the clock tau, coordinate q */
fn phaseOf(tau: f32, q: f32, dt: f32) -> vec2f { let ph = (S.time.x + dt - tau) / T0; let n0 = floor(ph); let u = ph - n0; let i0 = S.n.x + i32(n0); let s = ph + mix(crestShift(i0, q), crestShift(i0 + 1, q), u * u * (3.0 - 2.0 * u)); let nn = floor(s + 0.5); return vec2f(s - nn, nn); }
/** C = exposure and depth where the crest is */
fn swellBy(w: Fld, ph: vec2f, C: vec2f) -> Sw { let f = ph.x; let n = S.n.x + i32(ph.y); let h = w.h + A.sea.x; var a = crestAmp(n, w.q); let af = abs(f); if (af > 0.2) { a = mix(a, crestAmp(n + select(-1, 1, f > 0.0), w.q), 0.5 * smoothstep(0.2, 0.5, af)); } let b = breaker(C.y + A.sea.x, S.time.w * a * C.x); return Sw(f, n, speedOf(max(h, 0.25)) * T0, h, b.x, b.y, w.K, w.q, w.d); }
fn crestPlace(p: vec2f, w: Fld, f: f32) -> vec2f { let L = speedOf(max(w.h + A.sea.x, 0.25)) * T0; let C = fldB(p + w.d * clamp(f * L, -40.0, 40.0)); let g = inGrid(p); return vec2f(mix(1.0, C.x, g), mix(w.h, C.y, g)); }
fn swellAt(p: vec2f, dt: f32) -> Sw { let w = fld(p); let ph = phaseOf(w.tau, w.q, dt); return swellBy(w, ph, crestPlace(p, w, ph.x)); }
/** displacement of the long swell */
fn swellDisp(w: Sw) -> vec3f { let o = profile(w.f, w.h, w.H, w.e); return vec3f(w.d.x * o.x, o.y, w.d.y * o.x); }
/** wind waves are lower behind piers and in corners of the bay [=ts] */
fn lee(K: f32) -> f32 { return mix(0.45, 1.0, sat((K - 0.25) / 0.5)); }
/** ripple field around the camera: height, foam */
fn ripUV(p: vec2f) -> vec2f { return (p - S.rip.xy) * S.rip.z; }
fn ripAt(p: vec2f) -> vec4f { let u = ripUV(p); if (S.rip.w <= 0.0 || any(u <= vec2f(0.0)) || any(u >= vec2f(1.0))) { return vec4f(0.0); } return textureSampleLevel(tRip, sLinC, u, 0.0) * S.rip.w; }
fn fftUV(p: vec2f, c: i32) -> vec2f { return p / S.patchL[c] + S.fft.y; }
/** edge of the sheet of water that runs up the beach (m over still water) `a` seconds after the bore came in; R = its reach [=ts] */
fn swashEdge(a: f32, R: f32) -> f32 { let s = a / TSW; if (s <= 0.0 || s >= 1.0) { return -1000.0; } let x = pow(s, 0.72); return R * 4.0 * x * (1.0 - x); }
fn runupOf(n: i32, q: f32, K: f32) -> f32 { return (0.30 + 0.42 * S.time.w * crestAmp(n, q) * K) * (0.72 + 0.42 * vn(q / 13.0, n * 7 + 5) + 0.16 * vn(q / 3.1, n * 7 + 6)); }
/** level of the last swash at the shoreline: the sheet of water that runs up the beach lifts the edge of the sea (m) [=ts] */
fn setup(w: Sw) -> f32 { let k = 1.0 - smoothstep(0.15, 1.1, w.h); if (k <= 0.0) { return 0.0; } let a = (w.f + select(0.0, 1.0, w.f < 0.0)) * T0; return k * 0.20 * (0.3 + 0.42 * S.time.w * w.K) * (sin(min(a / TSW, 1.0) * PI) - 0.45); }
/** churning white water rides with the crest: lumps in crest coordinates (along the crest, way down the front), rolling down. y = elevation of the smooth wave there. 0..1 */
fn rollUV(w: Sw, y: f32) -> vec2f { return vec2f(w.q, -w.f * w.L - y * 1.1 + S.view.z * 0.9) + vec2f(hc(w.n, 31), hc(w.n, 32)) * 37.0; }
fn lumpsAt(u: vec2f, lod9: f32, lod4: f32) -> f32 { return textureSampleLevel(tFoamT, sLinR, u / 9.0, lod9).a * 0.55 + textureSampleLevel(tFoamT, sLinR, u.yx / 3.7 + 0.3, lod4).a * 0.45; }
/** 0..1 how much of the front is a tumbling roller */
fn rollAt(w: Sw) -> f32 { let s = -w.f * w.L; let lr = 0.6 + 1.35 * w.H; return smoothstep(0.35, 1.3, w.e) * smoothstep(lr, 0.35 * lr, s) * smoothstep(-3.4 * lr, -0.3 * lr, s) * sat(w.H * 4.0); }
/** displacement of the surface point p by all waves. cell = vertex spacing (m), picks the mip; prev = where it was one frame ago */
fn seaDisp(p: vec2f, w: Sw, cell: f32, prev: bool) -> vec3f { var o = swellDisp(w); o.y += A.sea.x + setup(w); let k = fftFade(w.h) * lee(w.K); if (cell < 3.0) { let r = rollAt(w); if (r > 0.01) { let n = lumpsAt(rollUV(w, o.y - A.sea.x), 2.5, 3.5); let a = r * w.H * smoothstep(3.0, 1.0, cell); o.y += a * (n * 0.95 - 0.30); o += vec3f(w.d.x, 0.0, w.d.y) * a * (n - 0.35) * 0.9; } } for (var c = 0; c < 3; c++) { let lod = log2(max(cell / (S.patchL[c] * S.fft.x), 1.0)); if (lod > 6.0) { continue; } let u = fftUV(p, c); var d: vec4f; if (prev) { d = textureSampleLevel(tDisp0, sLinR, u, c, lod); } else { d = textureSampleLevel(tDisp, sLinR, u, c, lod); } o += d.xyz * k[c]; } if (cell < 1.5) { o.y += ripAt(p).x; } return o; }
/** seconds since the last crest passed a point, and its number */
fn sinceCrest(w: Sw) -> f32 { return (w.f + select(0.0, 1.0, w.f < 0.0)) * T0; }
fn lastCrest(w: Sw) -> i32 { return w.n - select(0, 1, w.f < 0.0); }
/** foam of the surf: a1, a2 = lace left by the last two crests (0..1), roll = churning white water at the front, milk = air and sand in the water, lip = white edge of the falling lip */
/** share of the surface still covered t seconds after the breaker: dense at first, then a net of lace that lives long */
fn foamAge(t: f32) -> f32 { return min(1.0, 0.72 * exp(-max(t - 0.8, 0.0) / 4.5) + 0.38 * exp(-t / 21.0)); }
struct Surf { a1: f32, a2: f32, n1: i32, roll: f32, milk: f32, lip: f32 }
fn surfOf(w: Sw) -> Surf { var o: Surf; if (w.h > 9.0) { return o; } let t = sinceCrest(w); let n = lastCrest(w); o.n1 = n; let b1 = breaker(w.h, S.time.w * crestAmp(n, w.q) * w.K); let b2 = breaker(w.h, S.time.w * crestAmp(n - 1, w.q) * w.K); let s1 = smoothstep(0.1, 1.5, b1.y) * sat(b1.x * 5.0); let s2 = smoothstep(0.1, 1.5, b2.y) * sat(b2.x * 5.0); let shallow = 1.0 + 0.6 * (1.0 - smoothstep(0.2, 1.2, w.h));
  o.a1 = s1 * foamAge(t / shallow); o.a2 = s2 * foamAge((t + T0) / shallow); o.milk = sat(s1 * exp(-t / 11.0) + s2 * exp(-(t + T0) / 11.0)); let s = -w.f * w.L; o.roll = rollAt(w); o.lip = smoothstep(-0.25, 0.5, w.e) * (1.0 - smoothstep(1.0, 2.5, w.e)) * smoothstep(0.55, 0.05, abs(s) / (0.35 + 0.4 * w.H)); return o; }
