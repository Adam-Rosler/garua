diagnostic(off, derivative_uniformity);
// Vehicles: one draw per model, LOD and glass/opaque. Per-vehicle records, part matrices, dent lattices and pane states live in one storage buffer (vec4u words).
#include "frame.wgsl"
#include "scene.wgsl"
@group(3) @binding(0) var<storage, read> VB: array<vec4u>;
#if !FORWARD
@group(3) @binding(1) var tPlate: texture_2d<f32>;
#endif
const REC0 = ${REC0}u; const RECW = 16u; const LX = 9u; const LY = 5u; const LZ = 17u; const PANES = 384u; const DENTS = 400u;
const FL_NODEFORM = 1u;
struct VI { @location(0) q: vec4u, @location(1) n: vec2f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) aux: vec4u, @location(5) rec: u32 }
struct VO { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) lpos: vec4f, @location(5) ln: vec3f, @location(6) cur: vec3f, @location(7) prev: vec3f, @location(8) @interpolate(flat) id: vec4u, @location(9) fold: vec4f }
#if SHADOW
struct PassU { vp: mat4x4f, info: vec4f }
@group(2) @binding(0) var<uniform> PU: PassU;
#endif
fn vf(i: u32) -> vec4f { return bitcast<vec4f>(VB[i]); }
fn m3(o: u32, p: vec3f) -> vec3f { let h = vec4f(p, 1.0); return vec3f(dot(vf(o), h), dot(vf(o + 1u), h), dot(vf(o + 2u), h)); }
fn r3(o: u32, p: vec3f) -> vec3f { return vec3f(dot(vf(o).xyz, p), dot(vf(o + 1u).xyz, p), dot(vf(o + 2u).xyz, p)); }
/** lattice node: displacement (m) and how hard something rubbed there */
fn latN(off: u32, x: u32, y: u32, z: u32) -> vec4f { let k = x + LX * (y + LY * z); let w = VB[off + (k >> 1u)]; let e = select(w.xy, w.zw, (k & 1u) == 1u); return vec4f(unpack2x16snorm(e.x), unpack2x16snorm(e.y)); }
/** crumpled sheet metal: smooth hollows divided by straight sharp ridges (cells around scattered points, drawn out across the direction k in which the metal was shortened). g = slope, h = height, e = distance to the nearest ridge (m) */
struct Fold { g: vec3f, h: f32, e: f32 }
fn hash3u(p: vec3f) -> vec3f { var v = vec3u(vec3i(p) + 8192) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3f(v >> vec3u(8u)) / 16777216.0; }
fn fold1(p: vec3f, k: vec3f, lam: f32, sd: f32) -> Fold {
  let S = 1.0 / (2.6 * lam); let q = (p + k * (dot(p, k) * 1.6)) * S + sd; let b = floor(q - 0.5); var d1 = 9.0; var d2 = 9.0; var r1 = vec3f(0.0); var r2 = vec3f(1.0);
  for (var i = 0u; i < 8u; i++) { let c = b + vec3f(f32(i & 1u), f32((i >> 1u) & 1u), f32(i >> 2u)); let r = q - c - 0.15 - 0.7 * hash3u(c); let d = dot(r, r); if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; } else if (d < d2) { d2 = d; r2 = r; } }
  var o: Fold; let g = 2.0 * r1 * S; o.g = g + k * (dot(g, k) * 1.6); o.h = d1; o.e = (d2 - d1) / max(2.0 * length(r2 - r1), 1e-3) * lam * 1.4; return o; }
/** paint dragged off along the car: long thin parallel lines, k = 0…1 how much */
fn scrapes(p: vec3f, k: f32) -> f32 { let l = p.z + p.x; let w = vnoise(vec2f(l * 1.3, p.y * 6.0)) * 0.05; let a = vnoise(vec2f(l * 1.1, (p.y + w) * 150.0)) * 0.52 + vnoise(vec2f(l * 3.7 + 9.0, (p.y + w) * 54.0)) * 0.30 + vnoise(vec2f(l * 0.8, p.y * 9.0)) * 0.28; return smoothstep(0.93 - k * 0.42, 0.98 - k * 0.38, a); }
/** size of the large hollows, slope of the large and of the small ones; class 0 sheet, 1 lid, 2 plastic */
fn foldK(cls: u32, strain: f32) -> vec4f { let s = smoothstep(0.03, 0.85, strain); if (cls == 1u) { return vec4f(0.44, 0.16, s * 0.42, s * 0.24); } if (cls == 2u) { return vec4f(0.40, 0.15, s * 0.42, s * 0.12); } return vec4f(0.29, 0.105, s * 0.78, s * 0.40); }
// ---- paraglider. Words of its slot: 0 brake left, brake right, collapse, phase 1 · 1 flutter (m), lying on the ground 0..1, side of the collapse, phase 2 · 2-4 ground frame (span, height, distance) · 5-7 harness frame · 8 height of the risers
struct PN { p: vec3f, n: vec3f }
/** span measured along the cloth, height of the arch, its angle */
fn arch(x: f32) -> vec3f { let u = min(abs(x) / 5.5, 1.08); let u2 = u * u; let s = x * (1.0 + 0.018 * u2 + 0.164 * u2 * u2); return vec3f(s, 8.83 - 1.345 * u2 - 1.445 * u2 * u2, 1.107 * pow(min(abs(s) / 6.55, 1.1), 1.3)); }
/** canopy spread out on its back: trailing edge towards the pilot, tips a little closer. t = distance from the middle of the profile, up = the upper skin */
fn lying(x: f32, t: f32, z: f32) -> vec3f { let s = arch(x).x; let u = abs(s) / 6.55; let d = z + 0.30 * u * u * u + 2.35; let k = sat((0.34 - t) / 0.50); let w = vnoise(vec2f(s * 1.3, d * 1.1 + 7.0)); let w2 = vnoise(vec2f(s * 3.9, d * 2.7)); let w3 = vnoise(vec2f(s * 9.0 + d * 2.0, d * 5.0)); return vec3f(s, 0.015 + k * (0.04 + 0.12 * w + 0.07 * smoothstep(2.5, 3.2, d)) + 0.055 * w2 + 0.018 * w3, 6.5 + d - 0.045 * s * s); }
fn sail(p0: vec3f, n0: vec3f, v: VI, O: u32) -> PN {
  let A = vf(O); let B = vf(O + 1u); let ty = (v.aux.w >> 5u) & 3u; var r: PN; r.p = p0; r.n = n0;
  if (ty >= 2u) { var q = p0; if (ty == 2u) { q += vec3f(0.0, -0.62, -0.03) * select(A.y, A.x, p0.x > 0.0); } r.p = m3(O + 5u, q); r.n = normalize(r3(O + 5u, n0)); return r; }
  let wf = f32(v.aux.y) / 255.0; let b = v.col.g * A.x + v.col.b * A.y; let c = A.z * f32(v.aux.z) / 255.0 * sat(1.0 + B.z * sign(p0.x));
  var p = p0 + vec3f(0.0, -0.62, 0.16) * b; p.y -= c * 2.2; p.x *= 1.0 - 0.35 * c; p.z -= c * 0.45;
  let f1 = A.w + 2.3 * p0.x + 5.1 * p0.z; let f2 = B.w - 4.1 * p0.x + 3.3 * p0.z; let am = B.x * wf; p += n0 * am * (sin(f1) + 0.5 * sin(f2));
  var n = n0 - (vec3f(2.3, 0.0, 5.1) * cos(f1) + vec3f(-2.05, 0.0, 1.65) * cos(f2)) * am; n.z -= n0.y * 0.55 * b; n.x += n0.y * sign(p0.x) * c * 0.5; n = normalize(n);
  let L = B.y; if (L > 0.001) { var q: vec3f; var m = n0;
    if (ty == 0u) { let a = arch(p0.x); let t = (p0.y - a.y + p0.z * 0.087) * cos(a.z); q = lying(p0.x, t, p0.z); let h1 = lying(p0.x + 0.05, t, p0.z).y; let h2 = lying(p0.x, t, p0.z + 0.05).y; m = normalize(vec3f((q.y - h1) / 0.05, 1.0, (q.y - h2) / 0.05)) * select(1.0, -1.0, n0.y > 0.0); }
    else { let x0 = sign(p0.x) * 0.262; var w = clamp((p0.y - 1.56) / 7.1, 0.02, 1.0); let xa = clamp(x0 + (p0.x - x0) / w, -5.5, 5.5); w = clamp((p0.y - 1.56) / (arch(xa).y - 1.69), 0.02, 1.0); let xt = clamp(x0 + (p0.x - x0) / w, -5.5, 5.5); let zt = clamp(0.03 + (p0.z - 0.03) / w, -2.35, 0.95); let e = lying(xt, -0.13, zt); let hr = vf(O + 8u).x; let fall = max(0.0, 1.0 - 2.3 * w); q = vec3f(mix(x0, e.x, w), 0.012 + hr * fall * fall + e.y * smoothstep(0.85, 1.0, w), e.z * w); }
    p = mix(p, m3(O + 2u, q), L); n = normalize(mix(n, r3(O + 2u, m), L)); }
  r.p = p; r.n = n; return r; }
fn vs0(v: VI) -> VO {
  var o: VO; let r = REC0 + v.rec * RECW; let R8 = VB[r + 8u]; let mo = R8.x; let H0 = vf(mo); let H1 = vf(mo + 1u); let g = v.aux.x; let vis = VB[r + 9u]; let bit = 1u << (g & 31u);
  if ((select(vis.x, vis.y, g > 31u) & bit) == 0u) { o.pos = vec4f(0.0, 0.0, -9.0, 1.0); return o; }
  // rotor: blades while it is slow, a transparent disc when it is fast
  let cloth = (v.aux.w & 8u) != 0u; if (!cloth && (v.aux.y == 20u || (v.aux.w & 16u) != 0u)) { let k = VB[r + 11u].x >> 24u; if (select((k < 3u), (k > 150u), v.aux.y != 20u)) { o.pos = vec4f(0.0, 0.0, -9.0, 1.0); return o; } }
  let u3 = vec3f(v.q.xyz) / 65535.0; var p = H0.xyz + u3 * H1.xyz; var n = octDecS(v.n); var strain = 0.0; let p0 = p;
  if (R8.z != 0u && (v.aux.w & FL_NODEFORM) == 0u) {
    let cls = (v.aux.w >> 1u) & 3u; let gsz = vec3f(f32(LX - 1u), f32(LY - 1u), f32(LZ - 1u)); let q = clamp(u3, vec3f(0.0), vec3f(0.99999)) * gsz; let i = vec3u(q); let f = fract(q); let O = R8.z;
    let a0 = latN(O, i.x, i.y, i.z); let a1 = latN(O, i.x + 1u, i.y, i.z); let a2 = latN(O, i.x, i.y + 1u, i.z); let a3 = latN(O, i.x + 1u, i.y + 1u, i.z); let b0 = latN(O, i.x, i.y, i.z + 1u); let b1 = latN(O, i.x + 1u, i.y, i.z + 1u); let b2 = latN(O, i.x, i.y + 1u, i.z + 1u); let b3 = latN(O, i.x + 1u, i.y + 1u, i.z + 1u);
    let c0 = mix(mix(a0, a1, f.x), mix(a2, a3, f.x), f.y); let c1 = mix(mix(b0, b1, f.x), mix(b2, b3, f.x), f.y); let d4 = mix(c0, c1, f.z); let d = d4.xyz; o.fold.w = d4.w; let cs = H1.xyz / gsz;
    let gx = (mix(mix(a1 - a0, a3 - a2, f.y), mix(b1 - b0, b3 - b2, f.y), f.z)).xyz / cs.x; let gy = (mix(mix(a2 - a0, a3 - a1, f.x), mix(b2 - b0, b3 - b1, f.x), f.z)).xyz / cs.y; let gz = (c1 - c0).xyz / cs.z; let hd = VB[O + PANES + 15u]; var tx = 0.0; var tz = 0.0;
    strain = min(1.0, sqrt(dot(gx, gx) + dot(gy, gy) + dot(gz, gz)) * 1.35); p += d;
    // bonnet and boot lid fold up along one line instead of being compacted
    if (cls == 1u) { let fr = p0.z > 0.0; let H = bitcast<f32>(select(hd.z, hd.y, fr)); let L = vf(mo + 21u); let z0 = select(L.z, L.x, fr); let z1 = select(L.w, L.y, fr); let sd = vf(r + 14u).x * 6.283; let xr = (p0.x - H0.x) / H1.x * 2.0 - 1.0; let t = clamp((p0.z - z0) / (z1 - z0), 0.0, 1.0); let ri = 0.50 + 0.07 * sin(sd) + xr * 0.10 * cos(sd * 1.7); let ta = t / ri; let tb = (1.0 - t) / (1.0 - ri); let up = t < ri; let X = 1.0 - 0.34 * xr * xr + 0.16 * xr * sin(sd * 2.3); p.y += H * select(tb, ta, up) * X; tz = H * X * select(-1.0 / (1.0 - ri), 1.0 / ri, up) / (z1 - z0); tx = H * select(tb, ta, up) * (-0.68 * xr + 0.16 * sin(sd * 2.3)) * 2.0 / H1.x; strain *= mix(0.45, 1.0, smoothstep(0.72, 1.0, t)); }
    let J = mat3x3f(vec3f(1.0, tx, 0.0) + gx, vec3f(0.0, 1.0, 0.0) + gy, vec3f(0.0, tz, 1.0) + gz);
    // cofactor matrix = inverse transpose × det
    n = normalize(cross(J[1], J[2]) * n.x + cross(J[2], J[0]) * n.y + cross(J[0], J[1]) * n.z + vec3f(1e-9));
    if (cls == 3u) { strain = 0.0; } else if (strain > 0.02) { let k = normalize(max(vec3f(-gx.x, -gy.y, -gz.z), vec3f(0.0)) + 0.18 * vec3f(length(gx), length(gy), length(gz)) + vec3f(1e-4)); o.fold = vec4f(k, o.fold.w); let K = foldK(cls, strain); p += n * (fold1(p0, k, K.x, 3.7).h - 0.16) * K.x * K.z * 1.1; }
    // small dents (bullets, bats, bumps): centre + radius, push + sharpness
    let cnt = VB[O + PANES + 15u].x; for (var k = 0u; k < cnt; k++) { let a = vf(O + DENTS + k * 2u); let b = vf(O + DENTS + k * 2u + 1u); let dv = p0 - a.xyz; let rr = dot(dv, dv) / (a.w * a.w); if (rr < 1.0) { let e = 1.0 - rr; let w = e * e; p += b.xyz * w; let gr = -4.0 * e * dv / (a.w * a.w); n = normalize(n - gr * dot(n, b.xyz) * 1.0); strain = max(strain, w * b.w); } }
  }
  if (cloth && R8.z != 0u) { let w = sail(p0, n, v, R8.z); p = w.p; n = w.n; }
#if !SHADOW
  // lines of the paraglider are 1–2 mm thick: never thinner than a pixel, and as faint as they would be (fold.x = share of the pixel they cover, fold.y = kind)
  if (cloth) { let ty = (v.aux.w >> 5u) & 3u; if (ty == 1u || ty == 2u) { let d = length(m3(r, p) - F.cam.xyz); let px = 2.0 * F.camU.w * d * F.res.w; let want = max(0.0013, px * 0.72); p += n * (want - 0.0013); o.fold = vec4f(clamp(0.0026 / max(px * 1.24, 1e-6) * 2.4, 0.24, 1.0), f32(ty), 0.0, 0.0); } }
#endif
  var pp = p; var nn = n; if (R8.y != 0u) { let G = R8.y + g * 6u; let c = m3(G, p); pp = m3(G + 3u, p); nn = r3(G, n); p = c; }
  let rel = m3(r, p) - F.cam.xyz; let prel = m3(r + 3u, pp) - (F.cam.xyz - F.camDelta.xyz); o.n = normalize(r3(r, nn)); o.rel = rel; o.uv = v.uv; o.col = v.col; o.lpos = vec4f(p0, strain); o.ln = n; var mv = 0u; if (any(vf(r) != vf(r + 3u)) || any(vf(r + 2u) != vf(r + 5u)) || any(vf(r + 1u) != vf(r + 4u))) { mv = 1u << 24u; } o.id = vec4u(v.q.w | (((v.aux.w >> 1u) & 3u) << 16u), v.rec, v.aux.x | select((v.aux.y << 8u) | (v.aux.z << 16u), 0u, cloth) | mv, mo);
#if SHADOW
  o.pos = PU.vp * vec4f(rel, 1.0); if (PU.info.x > 0.5) { o.pos.z = min(o.pos.z, 1.0); }
#else
  o.pos = F.viewProj * vec4f(rel, 1.0); let c = F.viewProjNJ * vec4f(rel, 1.0); let q = F.prevViewProjNJ * vec4f(prel, 1.0); o.cur = c.xyw; o.prev = q.xyw;
#endif
  return o; }
fn octDecS(f: vec2f) -> vec3f { var n = vec3f(f.x, 1.0 - abs(f.x) - abs(f.y), f.y); let t = max(-n.y, 0.0); n.x += select(t, -t, n.x >= 0.0); n.z += select(t, -t, n.z >= 0.0); return normalize(n); }
@vertex fn vs(v: VI) -> VO { return vs0(v); }
#if !SHADOW
const K_PAINT = 1u; const K_PAINT2 = 2u; const K_GLASS = 3u; const K_LENS = 4u; const K_PLATE = 5u; const K_TYRE = 6u; const K_DISC = 7u; const K_METAL = 8u; const K_EM = 9u; const K_TRIM = 10u; const K_LIVERY = 11u; const K_UNDER = 12u; const K_SCREEN = 13u; const K_CLOTH = 14u; const K_MIRROR = 15u; const K_RUST = 16u; const K_BAY = 17u; const K_SAIL = 18u;
/** colours of the engine bay, w = roughness, +1 = metal */
/** colours of the engine bay (bay.ts) and of superstructures (gear.ts): rgb, roughness, +1 = metal. 14 white and 15 red reflecting tape, 16 galvanised, 17 black steel, 18 hose, 19 signal yellow */
const BAY = array<vec4f, 20>(vec4f(0.017, 0.017, 0.018, 0.52), vec4f(0.50, 0.50, 0.49, 1.52), vec4f(0.3, 0.3, 0.3, 0.45), vec4f(0.075, 0.075, 0.08, 1.60), vec4f(0.014, 0.014, 0.014, 0.72), vec4f(0.17, 0.155, 0.145, 1.62), vec4f(0.46, 0.44, 0.38, 1.42), vec4f(0.52, 0.50, 0.42, 0.40), vec4f(0.66, 0.40, 0.02, 0.45), vec4f(0.42, 0.018, 0.012, 0.42), vec4f(0.060, 0.060, 0.064, 0.60), vec4f(0.72, 0.20, 0.012, 0.50), vec4f(0.62, 0.62, 0.60, 1.38), vec4f(0.020, 0.020, 0.022, 0.93), vec4f(0.74, 0.74, 0.72, 0.42), vec4f(0.42, 0.018, 0.016, 0.42), vec4f(0.47, 0.48, 0.49, 1.52), vec4f(0.020, 0.021, 0.023, 0.48), vec4f(0.030, 0.105, 0.26, 0.58), vec4f(0.70, 0.36, 0.012, 0.40));
struct Sf { alb: vec3f, n: vec3f, rough: f32, metal: f32, ao: f32, em: vec3f, shade: u32, p1: f32, alpha: f32, trans: f32, sky: f32, day: f32, lamp: f32 }
fn recf(i: VO, k: u32) -> vec4f { return vf(REC0 + i.id.y * RECW + k); }
fn recu(i: VO, k: u32) -> vec4u { return VB[REC0 + i.id.y * RECW + k]; }
/** what the blades of a turning rotor cover during one exposure (uv = place on the disc, 1 = tip; the three of the main rotor turn with it, the tail rotor makes a full turn) */
fn rotorBlur(uv: vec2f) -> f32 { if (uv.x > 2.5) { return min(0.055 / max(length(uv - vec2f(4.0, 0.0)), 0.05), 0.30); } let r = max(length(uv), 0.05); let d = abs(fract((atan2(uv.y, uv.x) / TAU - 0.75) * 3.0 + 0.5) - 0.5) * TAU / 3.0; let w = 0.053 / r; let dl = 0.30; return 0.022 + min(w / dl, 0.5) * smoothstep(dl * 0.5 + w, dl * 0.5 - w, d); }
fn lampLevel(i: VO, ch: u32, dead: bool) -> f32 { if (ch == 0u || dead) { return 0.0; } let r = REC0 + i.id.y * RECW; let c = ch - 1u; let w = select(VB[r + 10u][(c >> 2u) & 3u], VB[r + 11u].x, c >= 16u); let v = f32((w >> ((c & 3u) * 8u)) & 255u) / 255.0; return v * v; }
fn cotV(n: vec3f, dpx: vec3f, dpy: vec3f, dux: vec2f, duy: vec2f) -> mat3x3f { let a = cross(n, dpy); let b = cross(dpx, n); let T = a * dux.x + b * duy.x; let B = a * dux.y + b * duy.y; let k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return mat3x3f(T * k, B * k, n); }
/** noise gradient as a bump in object space */
fn bump3(p: vec3f, a: f32) -> vec3f { let e = vec3f(0.35, 0.0, 0.0); let c = vnoise3(p); return vec3f(vnoise3(p + e.xyy) - c, vnoise3(p + e.yxy) - c, vnoise3(p + e.yyx) - c) * a; }
/** value noise lives on a lattice; surfaces that lie square to it show its cells. Turned coordinates cut through it at an angle */
fn skew(p: vec3f) -> vec3f { return vec3f(dot(p, vec3f(0.62, 0.55, 0.56)), dot(p, vec3f(-0.67, 0.74, 0.02)), dot(p, vec3f(-0.41, -0.39, 0.83))); }
/** inner skin of a bonnet or boot lid: a frame all round, struts from the lock to the hinges and one across. x across, z from the hinge, hw half width there, L length (m); 1 = pressed towards the engine */
fn lidRib(x: f32, z: f32, hw: f32, L: f32) -> f32 { let ax = abs(x); let e = min(hw - ax, min(z, L - z)); let a = vec2f(hw * 0.74, 0.03); let d = normalize(vec2f(hw * 0.15, L * 0.95) - a); let p = vec2f(ax, z) - a; let st = smoothstep(0.054, 0.026, abs(p.x * d.y - p.y * d.x)); let tr = smoothstep(0.040, 0.016, abs(z - L * 0.45)) * step(0.5, L); return max(smoothstep(0.092, 0.062, e), max(st, tr)); }
/** rain on bodywork: rounded drops in a jittered grid, xy = slope, z = cover */
fn drops(uv: vec2f, amount: f32, seed: f32) -> vec3f { let c = floor(uv); let f = fract(uv) - 0.5; let h = hash22(c + seed); let r = 0.12 + 0.26 * fract(h.x * 7.31); let d = f - (h - 0.5) * (0.9 - 2.0 * r) ; let l = length(d); let on = step(1.0 - amount, fract(h.y * 13.7 + h.x)); let k = smoothstep(r, r * 0.55, l) * on; return vec3f(d / max(r, 1e-3) * k * on, k); }
/** plate: lettering, uv 0..1 (v down), dark = 1 */
#if FORWARD
// plates are never glass, and adapters with 16 textures per stage have none to spare here
fn plateInk(i: VO, uv: vec2f, dx: vec2f, dy: vec2f) -> f32 { return 0.0; }
#else
fn plateInk(i: VO, uv: vec2f, dx: vec2f, dy: vec2f) -> f32 { let r11 = recu(i, 11u); let A = vec2f(640.0, 320.0); let y0 = 0.29; let y1 = 0.93; let x = (uv.x - 0.055) / 0.89;
  if (uv.y > y0 && uv.y < y1 && x > 0.0 && x < 1.0) { let k = min(u32(x * 7.0), 6u); let sh = k * 6u; let code = select((r11.y >> sh) & 63u, (r11.z >> (sh - 30u)) & 63u, k >= 5u); let sz = vec2f(48.0, 80.0); let gu = vec2f(fract(x * 7.0), (uv.y - y0) / (y1 - y0)); let s = vec2f(7.0 / 0.89, 1.0 / (y1 - y0)) * sz / A; return textureSampleGrad(tPlate, sLinC, (vec2f(f32(code % 13u), f32(code / 13u)) + clamp(gu, vec2f(0.02), vec2f(0.98))) * sz / A, dx * s, dy * s).r; }
  if (uv.y > 0.06 && uv.y < 0.26 && uv.x > 0.34 && uv.x < 0.66) { let gu = vec2f((uv.x - 0.34) / 0.32, (uv.y - 0.06) / 0.2); let sz = vec2f(200.0, 72.0); let s = vec2f(1.0 / 0.32, 1.0 / 0.2) * sz / A; return textureSampleGrad(tPlate, sLinC, (vec2f(0.0, 240.0) + gu * sz) / A, dx * s, dy * s).r; }
  return 0.0; }
#endif
fn surface(i: VO, front: bool, frag: vec2f) -> Sf {
  var s: Sf; let lm = i.id.x & 255u; let kind = (i.id.x >> 8u) & 255u; let mo = i.id.w; let mid = VB[mo + 2u + (lm >> 2u)][lm & 3u]; let M = materials[mid]; let part = i.id.z & 255u; let ch = (i.id.z >> 8u) & 255u; let R6 = recf(i, 6u); let R7 = recf(i, 7u); let R12u = recu(i, 12u); let burn = bitcast<f32>(R12u.y); let env = unpack4x8unorm(R12u.z); let R14 = recf(i, 14u); let dl = recu(i, 9u); let dead = (select(dl.z, dl.w, part > 31u) & (1u << (part & 31u))) != 0u;
  let dist = length(i.rel); let dpx = dpdx(i.rel); let dpy = dpdy(i.rel); let v = -i.rel / max(dist, 1e-4); var gn = normalize(i.n); if (!front) { gn = -gn; } var uv = i.uv * M.uvs; let dx = dpdx(uv); let dy = dpdy(uv); let foot = max(length(dpdx(i.lpos.xyz)), length(dpdy(i.lpos.xyz))); let lp = i.lpos.xyz; let ln = normalize(i.ln); let strain = i.lpos.w;
  s.sky = env.x; s.day = env.y * env.y; s.lamp = env.z * env.z; s.p1 = 0.0; s.alpha = M.base.a; s.trans = M.trans; s.em = vec3f(0.0); s.shade = M.flags & 15u; if (s.shade == SH_GLASS) { s.shade = 0u; }
  // an open tail lets daylight into the boot, less the further in
  var lit = 0.0; let tail = recf(i, 15u).y; if (tail > 0.01 && lp.y > 0.3 && kind != K_UNDER) { lit = tail * 0.60 * exp(-max(lp.z - vf(mo).z - 0.1, 0.0)); }
  let ao0 = max(i.col.r * i.col.r, lit); s.ao = ao0; var alb = M.base.rgb; var a = vec4f(M.avg, 1.0); if (M.tA != 0u) { a = texA(M.tA, uv, dx, dy); } alb *= a.rgb; s.alpha *= a.a; var orm = vec4f(1.0); if (M.tO != 0u) { orm = texO(M.tO, uv, dx, dy); } s.ao *= orm.r; s.rough = sat(orm.g * M.rough); s.metal = sat(orm.b * M.metal); if (M.tO == 0u) { s.rough = M.rough; s.metal = M.metal; }
  var n = gn; if (M.tN != 0u && dist < 60.0) { let xy = (texN(M.tN, uv, dx, dy) * 2.0 - 1.0) * M.nrmK * (1.0 - smoothstep(8.0, 60.0, dist)); let tn = vec3f(xy, sqrt(max(0.0, 1.0 - dot(xy, xy)))); let tb = cotV(gn, dpx, dpy, dx, dy); n = normalize(tb[0] * tn.x - tb[1] * tn.y + gn * tn.z); }
  let H18 = vf(mo + 18u); let seed = R14.x; var coat = 0.0; let body = kind == K_PAINT || kind == K_PAINT2 || kind == K_LIVERY; let near = 1.0 - smoothstep(6.0, 22.0, dist);
  // ---- paint: base coat with aluminium flakes under clear coat
  if (body) {
    var c = R6.rgb; var mt = R6.w; if (kind == K_PAINT2) { c = recf(i, 13u).rgb; mt = 0.15; } var cov = 0.0; if (kind == K_LIVERY) { cov = a.a; c = mix(R6.rgb, a.rgb * select(M.base.rgb, vec3f(1.0), M.tA != 0u), cov); mt = R6.w * (1.0 - cov); } let nv = max(dot(gn, v), 0.0);
    // brighter towards the viewer, darker at the edge
    c *= mix(1.0, mix(0.62, 1.22, nv), mt); s.metal = mix(0.0, 0.62, mt); s.rough = mix(0.55, 0.40, mt); if (kind == K_LIVERY) { s.rough = mix(s.rough, orm.g, 0.6); } s.shade = SH_CARPAINT; coat = 1.0; if (M.coat < 0.05 && kind != K_LIVERY) { coat = 0.75; } if (kind == K_LIVERY && M.tO != 0u) { coat = 1.0 - smoothstep(0.42, 0.85, orm.g) * 0.9; }
    if (mt > 0.05 && near > 0.0) { let fs = lp * 1400.0; let cell = floor(fs); let h = hash31(cell); let k = near * mt * (1.0 - smoothstep(0.0006, 0.0028, foot)); let fnm = vec3f(hash31(cell + 7.1), hash31(cell + 13.3), hash31(cell + 29.7)) - 0.5; let sp = pow(sat(dot(normalize(ln + fnm * 0.9), normalize(ln + vec3f(0.0, 0.15, 0.0)))), 24.0); c *= 1.0 + k * ((h - 0.5) * 0.55 + sp * step(0.93, h) * 1.6); }
    // orange peel of the lacquer, only visible in reflections close by
    if (near > 0.0) { n = normalize(n + (vec3f(vnoise3(lp * 260.0), vnoise3(lp * 260.0 + 31.0), vnoise3(lp * 260.0 + 67.0)) - 0.5) * 0.010 * near); }
    // sun-bleached lacquer of old cars
    let old = R7.z; let top = smoothstep(0.35, 0.9, ln.y); if (old > 0.01) { let w = sat(old * 1.5 - 0.35) * top * smoothstep(0.35, 0.65, fbm(lp.xz * 1.7 + seed * 13.0) + old * 0.25); c = mix(c, vec3f(lum(c)) * 0.85 + vec3f(0.05), w * 0.45); s.rough = mix(s.rough, 0.8, w); coat *= 1.0 - w * 0.92; }
    alb = c;
    // the inside of an open bonnet or boot lid: one thin dull coat over pressed ribs, a fibre mat under the bonnet
    if (((i.id.x >> 16u) & 3u) == 1u && ln.y < -0.25) { let fr = lp.z > 0.0; let lid = vf(mo + 21u); let z0 = select(lid.z, lid.x, fr); let L = abs(select(lid.w, lid.y, fr) - z0) + 0.04; let W = select(H18.w, H18.z, fr); if (L > 0.2 && W > 0.0) { let z = select(z0 - lp.z, lp.z - z0, fr) + 0.04; let hw = mix(floor(W) * 0.001, fract(W), sat(z / L)); let k = 1.0 - smoothstep(0.004, 0.02, foot); let h = lidRib(lp.x, z, hw, L); let g = vec2f(lidRib(lp.x + 0.004, z, hw, L) - h, lidRib(lp.x, z + 0.004, hw, L) - h) * 3.0; let r = REC0 + i.id.y * RECW; coat = 0.10; s.rough = 0.52; alb *= 0.86; var up = vec3f(g.x, 0.0, select(-g.y, g.y, fr));
      if (fr && L > 0.5) { let q = vec2f(abs(lp.x) - hw + 0.125, abs(z - L * 0.5) - L * 0.5 + 0.12) + 0.09; let d = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - 0.09; let m = smoothstep(0.0015 + foot, -0.0015 - foot, d); if (m > 0.0) { let pin = vec2f(abs(fract(lp.x / 0.31 + 0.5) - 0.5) * 0.31, abs(abs(z - L * 0.5) - L * 0.5 + 0.155)); let clip = smoothstep(0.0115 + foot, 0.0105 - foot, length(pin)); let rim = smoothstep(-0.020, -0.008, d); let quilt = vec2f(sin(lp.x * 70.0), sin(z * 70.0)) * 0.10 * (1.0 - rim); up = mix(up, vec3f(quilt.x, 0.0, quilt.y), m); s.ao *= mix(1.0, 0.80 + 0.20 * vnoise3(lp * 420.0), m); alb = mix(alb, vec3f(0.032, 0.031, 0.030) * (0.75 + 0.5 * vnoise3(lp * 300.0)) * (1.0 - 0.35 * rim), m); alb = mix(alb, vec3f(0.012), clip * m); s.rough = mix(s.rough, mix(0.97, 0.45, clip), m); s.metal *= 1.0 - m; coat *= 1.0 - m; } else { s.ao *= mix(0.72, 1.0, h); } }
      else { s.ao *= mix(0.72, 1.0, h); } n = normalize(gn - r3(r, up) * k); } } }
  // ---- bent metal: sharp folds, lacquer cracks along them, primer and steel show
  let rub = i.fold.w; if ((strain > 0.025 || rub > 0.03) && kind != K_GLASS && kind != K_LENS && kind != K_CLOTH && kind != K_BAY) { let cls = (i.id.x >> 16u) & 3u; let k = normalize(i.fold.xyz + vec3f(0.0, 0.0, 1e-4)); let K = foldK(cls, strain); let A = fold1(lp, k, K.x, 3.7); let B = fold1(lp, normalize(k + vec3f(0.25, 0.2, -0.22)), K.y, 11.3); var g = A.g * K.x * K.z * 1.1 - B.g * K.y * K.w * 1.1; g -= ln * dot(g, ln); let gl = length(g); g *= min(1.0, 1.0 / max(gl, 1e-3)) * (1.0 - smoothstep(0.03, 0.12, foot)); if (strain > 0.025) { n = normalize(n - r3(REC0 + i.id.y * RECW, g)); s.ao *= 1.0 - sat(strain * 1.3) * 0.35 * smoothstep(0.22, 0.02, A.h); }
    if (body || kind == K_METAL || kind == K_TRIM) { let nn = vnoise3(lp * 23.0 + 4.0) * 0.6 + vnoise3(lp * 83.0) * 0.4; let far = 1.0 - smoothstep(0.004, 0.02, foot); let w0 = 0.0022 + foot * 0.6; let edge = smoothstep(w0 * 2.0, w0 * 0.6, min(A.e, B.e * 1.5)); let dent = smoothstep(0.05, 0.22, strain); let R1 = rub * mix(1.0, mix(0.10, 1.0, smoothstep(0.30, 0.75, abs(dot(ln, k)))), dent); let sc = vnoise3(vec3f(lp.x * 13.0, lp.y * 70.0, lp.z * 13.0)) * 0.42 + nn * 0.33 + sat(A.h * 2.2) * 0.35; let ru = max(smoothstep(0.86 - R1 * 0.34, 0.93 - R1 * 0.32, sc) * dent, scrapes(lp, R1 * (1.0 - dent * 0.5)) * smoothstep(0.75, 0.5, abs(ln.y))) * smoothstep(0.03, 0.2, rub);
      if (cls == 2u) { let tear = smoothstep(w0 * 1.6, w0 * 0.5, A.e) * smoothstep(0.55, 0.85, strain) * smoothstep(0.35, 0.5, nn) * far; alb = mix(alb, vec3f(0.12, 0.12, 0.12), ru * 0.8 * far); alb *= 1.0 - tear * 0.95; coat *= 1.0 - max(ru, tear); s.rough = mix(s.rough, 0.75, ru); }
      else { let line = edge * smoothstep(0.30, 0.75, strain) * smoothstep(0.44, 0.56, nn) * far; let w = max(line * 0.8, ru * mix(0.6, 1.0, far)); if (body) { alb = mix(alb, mix(vec3f(0.30, 0.29, 0.28), vec3f(0.42, 0.42, 0.43), smoothstep(0.5, 0.9, nn)), w * 0.85); s.metal = mix(s.metal, 0.35, w); s.rough = mix(s.rough, 0.55, w); coat *= 1.0 - w; } } } }
  // ---- scuffs along the sides and corners, grow with wear and scraping
  let scuff = R7.z * 0.42 + R14.w; if (body && scuff > 0.02 && near > 0.0) { let zone = smoothstep(0.98, 0.5, abs(lp.y - 0.5) * 1.5) * (1.0 - smoothstep(0.45, 0.8, abs(ln.y))) * (0.45 + 0.55 * smoothstep(0.55, 0.85, abs(lp.z / max(H18.x - H18.y, 0.5)))); let w = scrapes(lp + vec3f(0.0, seed * 3.7, seed * 11.0), min(0.6, scuff) * zone) * near; alb = mix(alb, vec3f(0.46, 0.46, 0.45), w * 0.7); coat *= 1.0 - w * 0.8; s.rough = mix(s.rough, 0.6, w); }
  if (kind == K_RUST) { s.rough = max(s.rough, 0.85); }
  // the felt in the boot is lighter than the carpet in front
  if (kind == K_CLOTH && M.base.r < 0.036) { alb *= 1.0 + 1.1 * smoothstep(H18.y + 0.35, H18.y + 0.15, lp.z); }
  // ---- paraglider cloth: 38 % of the light goes through one skin, about 18 % through both; the ribs stand dark in it
  if (kind == K_SAIL) { s.shade = SH_CLOTH; s.metal = 0.0; s.rough = max(s.rough, 0.62); let O = recu(i, 8u).z; var up = 1.0; if (O != 0u) { up = 1.0 - vf(O + 1u).y; } let sp = arch(lp.x).x / 6.55 * 18.0; let rib = 1.0 - 0.5 * smoothstep(0.10 + foot * 1.5, 0.02, abs(fract(sp + 0.5) - 0.5)) * (1.0 - smoothstep(0.05, 0.3, foot)); let back = sat(dot(-gn, F.sunDir.xyz)); s.em += pow(max(alb, vec3f(0.0)), vec3f(1.25)) * (F.sunLux.rgb * back * 0.19 + F.skyLux.rgb * 0.10 * sat(0.5 - gn.y * 0.5)) / PI * up * rib * s.sky; }
  // ---- engine bay (bay.ts): colour by palette, dusty castings, radiator fins
  if (kind == K_BAY) { let pi = u32(i.col.g * 255.0 + 0.5); let P = BAY[min(pi, 19u)]; alb = P.rgb; s.rough = fract(P.w); s.metal = select(0.0, 1.0, P.w >= 1.0); s.shade = 0u; if (pi == 2u) { alb = R6.rgb * 0.75; s.rough = 0.45; } if (pi == 3u && foot < 0.004) { let k = 1.0 - smoothstep(0.0008, 0.004, foot); let row = abs(fract(lp.y * 100.0) - 0.5) * 2.0; let fin = abs(fract(lp.x * 420.0 + floor(lp.y * 100.0) * 0.5) - 0.5) * 2.0; alb *= mix(1.0, mix(0.35 + 0.9 * fin, 1.5, step(0.78, row)), k); } let gn2 = vnoise3(lp * 31.0) * 0.6 + vnoise3(lp * 97.0) * 0.4; let gr = sat((0.18 + R7.z * 0.5 + R7.x * 0.4) * (0.4 + gn2) * (0.5 + 0.5 * ln.y)); alb = mix(alb, vec3f(0.185, 0.163, 0.135), gr * 0.85); s.rough = mix(s.rough, 0.9, gr); s.metal *= 1.0 - gr; if (pi == 1u || pi == 5u) { n = normalize(n + bump3(lp * 900.0, 0.10) * (1.0 - smoothstep(0.0004, 0.002, foot))); } }
  if (kind == K_METAL || kind == K_MIRROR) { s.metal = 1.0; if (kind == K_MIRROR) { alb = vec3f(0.86); s.rough = 0.02; } }
  if (kind == K_TYRE) { alb *= 0.9; s.rough = max(s.rough, 0.78); let sw = smoothstep(0.75, 0.95, abs(ln.x)); alb = mix(alb, vec3f(0.13, 0.115, 0.095), sat((0.05 + R7.x * 0.34) * (0.35 + 0.65 * vnoise(lp.zy * 14.0)) * mix(1.0, 0.6, sw))); }
  if (kind == K_DISC) { let hq = unpack4x8unorm(R12u.x); let q = select(select(hq.w, hq.z, lp.x > 0.0), select(hq.y, hq.x, lp.x > 0.0), lp.z > 0.0); let t = q * 1.5; let g = sat((t - 0.62) / 0.6); s.em += vec3f(1.0, 0.16 + 0.22 * g, 0.02) * g * g * 5200.0; alb = mix(alb, vec3f(0.20, 0.13, 0.10), 0.25 * R7.x); }
  if (kind == K_PLATE) { let puv = i.uv; let ink = plateInk(i, puv, dpdx(puv), dpdy(puv)); let st = recu(i, 11u).w & 3u; let pc = select(vec3f(0.80, 0.80, 0.77), vec3f(0.82, 0.60, 0.05), st == 1u); alb = mix(pc, vec3f(0.012, 0.012, 0.014), ink); let ed = max(abs(puv.x - 0.5) * 2.0, abs(puv.y - 0.5) * 2.0); alb = mix(alb, vec3f(0.02), smoothstep(0.945, 0.955, ed) * (1.0 - smoothstep(0.975, 0.985, ed))); s.rough = 0.34; s.metal = 0.0; let rl = lampLevel(i, 15u, false); s.em += alb * rl * 6.0 * step(lp.z, 0.0) * (0.6 + 0.5 * puv.y); }
  // ---- road dust: sills, behind the wheels, on top of everything flat; washed streaks on glass and doors
  let dirt = R7.x; let H = H18; if (kind != K_EM && kind != K_SCREEN && kind != K_CLOTH && dirt > 0.004) { let n1 = fbm(lp.zy * 2.6 + vec2f(seed * 37.0, lp.x)); let sd_ = 1.0 - smoothstep(0.4, 0.8, abs(ln.y)); let n2 = mix(vnoise3(lp * 7.0 + seed), vnoise(vec2f((lp.z + lp.x) * 52.0 + seed * 7.0, lp.y * 2.4)) * 0.6 + 0.4 * vnoise(vec2f((lp.z + lp.x) * 21.0, lp.y * 1.3 + seed)), 0.55 * sd_); let low = smoothstep(0.95, 0.12, lp.y + (n1 - 0.5) * 0.45); let wh = max(exp(-sq((lp.z - H.x + 0.42) / 0.40)), exp(-sq((lp.z - H.y + 0.42) / 0.42))) * smoothstep(0.95, 0.2, lp.y); let sk = skew(lp) + seed * 9.0; let spots = vnoise3(sk * 70.0) * 0.40 + vnoise3(sk * 190.0) * 0.35 + vnoise3(sk * 24.0) * 0.25; let flat_ = smoothstep(0.35, 0.95, ln.y) * (0.72 + 0.30 * n1) * (0.90 + 0.20 * spots * near); let back = smoothstep(-0.6, -0.95, ln.z) * smoothstep(1.5, 0.3, lp.y) * 0.7; let crev = (1.0 - ao0) * 0.5; let spat = smoothstep(0.62, 0.80, vnoise3(sk * 120.0) * 0.6 + vnoise3(sk * 47.0) * 0.4) * (wh + low * 0.35) * near * smoothstep(0.006, 0.002, foot); var w = (low * 0.75 + wh * 0.55 + back + crev) * dirt * (0.65 + 0.7 * n2) + spat * sat(dirt * 1.6) * 0.5 + flat_ * R7.y * (0.9 + 0.2 * n2); w = sat(w) * 0.92; let dc = mix(vec3f(0.27, 0.235, 0.19), vec3f(0.17, 0.135, 0.10), low * 0.6); var kd = 1.0; if (kind == K_TYRE) { kd = 0.22; } else if (kind == K_LIVERY) { kd = 0.6; } w *= kd; alb = mix(alb, dc, w); s.rough = mix(s.rough, 0.93, w); s.metal *= 1.0 - w; coat *= 1.0 - w * 0.85; n = normalize(mix(n, gn, w * 0.4)); }
  // ---- heavy-vehicle grime painted by the artists
  let grime = 1.0 - i.col.a; if (grime > 0.02 && kind != K_EM && kind != K_GLASS && kind != K_LENS) { let w = grime * (0.35 + 0.65 * dirt); alb = mix(alb, vec3f(0.10, 0.082, 0.062), w * 0.8); s.rough = mix(s.rough, 0.88, w); coat *= 1.0 - w; s.metal *= 1.0 - w * 0.8; }
  // A primer replacement panel, burnt lacquer and flaking lower seams.
  // Reuse the grime baked into the model. No additional texture samples.
  let finish = recf(i, 15u).w;
  if (body && finish == 1.0) {
    let replacedPanel = (lp.z > H18.x * .71 && ln.y > .5 && lp.y < 1.12) ||
        (lp.x * select(-1.0, 1.0, seed < .5) > .62 && lp.z > -.16 && lp.z < .83 && lp.y < .94);
    let primer = mix(vec3f(.14,.16,.17), vec3f(.32,.195,.117), step(.5,seed));
    let edge = sat((.58 - lp.y) * 2.1 + grime + (1.0-ao0) * .55);
    let rust = smoothstep(.53,.68,edge + (vnoise(lp.zy * vec2f(15.,31.) + seed * 30.)-.5)*.64);
    alb = mix(mix(alb,primer,.81*f32(replacedPanel)),vec3f(.133,.044,.016),rust*.91);
    coat *= .19; s.metal *= .4; s.rough = max(.71,s.rough);
  }
  // Vinyl eyes sit on the small service bonnet below the windscreen.
  // Neon is wired to the tail circuit and follows body damage and hinges.
  if (body && finish >= 2.0 && lp.y > .28) {
    // 3 = the bigger minibus: other heights, eyes under the windscreen, a ring round the rear window.
    let big = finish == 3.0;
    let x = abs(lp.x);
    let hue = select(vec3f(.015,.85,1.),vec3f(1.,.015,.26),seed > .5);
    let light = lampLevel(i, 3u, dead);
    var tube = min(abs(lp.y-select(2.025,2.47,big)),abs(lp.y-select(.309,.36,big)));
    if (big && lp.z < -3.7) {
      let q = abs(vec2f(x,lp.y-1.868))-vec2f(.70,.31);
      tube = min(tube,abs(length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-.10));
    }
    let ey = lp.y-select(0.,.205,big); let ex = x-select(0.,.135,big);
    if (lp.z > select(2.0,2.7,big) && ey > .925 && ey < 1.16) {
      let u = (ex-.373)/.25;
      let h = ey-1.033-.042*u;
      let lid = max(abs(h)-.059*(1.-u*u),abs(u)-1.);
      let iris = length(vec2f(ex-.337,h));
      let ink = select(select(vec3f(.019,.012,.028),hue,iris>.029 && iris<.054),vec3f(.98,.92,.82),(iris>.054 && lid<-.014) || length(vec2f(ex-.324,h-.015))<.009);
      alb = mix(alb,ink,1.-smoothstep(.005,.009+foot,lid));
      tube = min(tube,abs(lid-.017));
    }
    let neon = 1.-smoothstep(.009,.014+min(.012,foot),tube);
    alb = mix(alb,hue*.62,neon);
    s.em += hue * (neon * light * 820.);
  }
  // ---- rain and garúa
  let wet = R7.w * s.sky; if (wet > 0.01 && kind != K_CLOTH && kind != K_SCREEN) { let ax = abs(ln); var pu = lp.xz; if (ax.x > ax.y && ax.x > ax.z) { pu = lp.zy; } else if (ax.z > ax.y) { pu = lp.xy; } let k = 1.0 - smoothstep(0.0012, 0.006, foot); if (body || kind == K_METAL || kind == K_TRIM) { let d1 = drops(pu * 75.0, wet * 0.7, seed); let d2 = drops(pu * 170.0 + 5.0, wet * 0.8, seed + 3.0); let d = (d1.xy * 1.0 + d2.xy * 0.7) * k; var t = vec3f(d.x, 0.0, d.y); if (ax.x > ax.y && ax.x > ax.z) { t = vec3f(0.0, d.y, d.x); } else if (ax.z > ax.y) { t = vec3f(d.x, d.y, 0.0); } let r = REC0 + i.id.y * RECW; n = normalize(n - r3(r, t) * 0.55); s.rough = mix(s.rough, s.rough * 0.7, wet); if (!body) { s.rough = mix(s.rough, 0.25, wet * 0.6); } } else { s.rough = mix(s.rough, 0.3, wet * 0.6); } if (kind == K_TYRE || kind == K_UNDER) { alb *= 1.0 - 0.45 * wet; } coat = mix(coat, max(coat, 0.6), wet); alb *= 1.0 - 0.10 * wet * f32(!body); }
  // ---- lamps
  if (ch != 0u && (kind == K_EM || kind == K_SCREEN)) { let l = lampLevel(i, ch, dead); var nits = 9000.0; let ax = dot(v, normalize(r3(REC0 + i.id.y * RECW, vec3f(0.0, 0.0, 1.0)))); switch (ch) { case 1u: { nits = 26000.0 + 160000.0 * pow(sat(ax), 24.0); } case 2u: { nits = 26000.0 + 900000.0 * pow(sat(ax), 60.0); } case 3u: { nits = 1100.0; } case 4u: { nits = 13000.0; } case 5u, 6u: { nits = 17000.0; } case 7u: { nits = 12000.0; } case 8u: { nits = 30000.0; } case 9u: { nits = 260.0; /* the letters stay dark enough to read */ } case 10u, 11u, 12u: { nits = 60000.0; } case 13u: { nits = 700.0; } case 14u: { nits = 220.0; } case 15u: { nits = 40.0; } case 17u: { nits = 9000.0; } case 18u: { nits = 60000.0; } case 19u: { nits = 6000.0 + 2.0e6 * pow(sat(dot(gn, v)), 300.0); } default: { nits = 5000.0; } }
    var ec = M.emissive; if (M.tA != 0u) { ec *= a.rgb; } s.em += ec * nits * l; if (dead) { alb *= 0.35; } s.ao = max(s.ao, 0.6); s.rough = min(s.rough, 0.25); if (kind == K_SCREEN) { alb *= 0.04; } }
  // ---- burnt out: the fire front eats the lacquer; bare steel turns grey and rusty brown, soot stays low down and in streaks, pale ash lies on everything flat; plastic and rubber only leave soot
  if (burn > 0.001) { let bk = clamp(burn * 1.6 - 0.6 * min(abs(lp.z - recf(i, 15u).z) / vf(mo + 1u).z, 1.0), 0.0, 1.0); let q = skew(lp) + seed * 11.0; let g1 = vnoise3(q * 41.0) * 0.55 + vnoise3(q * 103.0) * 0.45; let nz = vnoise3(q * 2.9) * 0.52 + vnoise3(q * 8.3) * 0.30 + vnoise3(q * 27.0) * 0.18; let nb = nz + 0.12 * g1; let b = smoothstep(1.0 - bk * 1.25, 1.12 - bk, nb); let hot = smoothstep(0.45, 0.95, bk); /* lacquer browns and blisters before it burns */ let singe = smoothstep(0.76 - bk * 1.25, 1.02 - bk * 1.1, nb) * step(0.02, bk); if (kind != K_GLASS) { alb *= mix(vec3f(1.0), vec3f(0.42, 0.33, 0.25), singe * 0.8); coat *= 1.0 - 0.9 * singe; s.rough = mix(s.rough, 0.8, singe); } let up = smoothstep(0.25, 0.85, ln.y); let st = vnoise3(vec3f(lp.x * 15.0, lp.y * 1.9, lp.z * 15.0) + seed * 5.0) - 0.5;
    let ox = vnoise3(q * 4.3 + 3.0) * 0.45 + vnoise3(q * 13.0) * 0.30 + g1 * 0.25 + st * 0.35 * (1.0 - up); var c = mix(vec3f(0.155, 0.142, 0.130), vec3f(0.200, 0.106, 0.058), smoothstep(0.34, 0.68, ox)); c = mix(c, vec3f(0.36, 0.345, 0.325), up * smoothstep(0.38, 0.80, vnoise3(q * 5.1 + 5.0) * 0.55 + vnoise3(q * 14.0 + 9.0) * 0.25 + g1 * 0.20) * 0.75);
    let steel = body || kind == K_METAL || kind == K_RUST || kind == K_DISC || kind == K_UNDER; let soot = 1.0 - hot * smoothstep(0.18, 0.64, nz + up * 0.26 + (lp.y - 0.60) * 0.28 + st * 0.30); c = mix(c, vec3f(0.022, 0.020, 0.019), select(1.0 - 0.22 * g1 * hot, soot, steel)) * (0.80 + 0.40 * vnoise3(lp * 160.0));
    alb = mix(alb, c, b); s.rough = mix(s.rough, 0.90, b); s.metal *= 1.0 - b; coat *= 1.0 - b; s.em *= 1.0 - b; n = normalize(n + bump3(lp * 55.0, 0.35 * b) * (1.0 - smoothstep(0.003, 0.015, foot))); }
  s.p1 = coat; if (kind == K_TRIM || kind == K_CLOTH) { s.p1 = 0.0; if (M.coat > 0.5) { s.shade = SH_CARPAINT; s.p1 = M.coat; } }
  alb *= mix(0.55, 1.0, ao0); s.alb = clamp(alb, vec3f(0.0), vec3f(0.95)); let dnx = dpdx(n); let dny = dpdy(n); let va = min(0.16, 0.5 * (dot(dnx, dnx) + dot(dny, dny))); s.rough = sqrt(sat(s.rough * s.rough + va)); s.n = n; return s; }
#if GBUF
#include "gout.wgsl"
@fragment fn fs(i: VO, @builtin(front_facing) front: bool) -> GOut {

  let s = surface(i, front, i.pos.xy); let room = s.alb * (1.0 - s.metal * 0.6) * (F.interior.rgb * s.day + F.lampCol.rgb * F.interior.w * s.lamp) * s.ao / PI; var o = packG(s.alb, s.ao, s.n, s.rough, s.metal, s.shade, (i.id.z >> 24u) & 1u, s.p1, s.sky, motion(i.cur, i.prev), (s.em + room) * EX.cur, i.pos.xy); o.hdr.a = lum(s.em) / max(lum(s.em + room), 1e-6); return o; }
#endif
#if FORWARD
#include "brdf.wgsl"
#include "lights.wgsl"
/** wiper arcs keep the screen clean. returns 1 where the blades run */
fn swept(i: VO) -> f32 { let mo = i.id.w; var k = 0.0; for (var j = 0u; j < 2u; j++) { let w = vf(mo + 19u + j); if (w.w > 0.05) { let d = i.lpos.xyz - w.xyz; let r = length(d); let up = d.y / max(r, 1e-3); k = max(k, smoothstep(w.w * 0.985, w.w * 0.95, r) * smoothstep(w.w * 0.16, w.w * 0.2, r) * smoothstep(-0.02, 0.05, up)); } } return k; }
/** cracks of laminated glass around the impact: x = line brightness, y = crushed to white */
fn cracks(p: vec2f, lvl: f32, sd: f32) -> vec2f { let r = length(p); let R = 0.14 + lvl * 0.95; if (r > R * 1.25) { return vec2f(0.0); } let an = atan2(p.y, p.x) / TAU + 0.5; let px = max(length(vec2f(dpdx(p.x), dpdy(p.x))), length(vec2f(dpdx(p.y), dpdy(p.y)))); let w = max(px * 0.62, 0.0007); let cov = clamp(0.0021 / px, 0.12, 1.0);
  // rays from the point of impact, each with its own length, bent a little
  let nr = 15.0 + floor(lvl * 14.0); let bend = (vnoise(vec2f(r * 9.0, sd * 9.0 + floor(an * nr + 0.5))) - 0.5) * 0.45; let q = an * nr + bend; let c = floor(q + 0.5); let h = hash21(vec2f(c - floor(c / nr) * nr, sd)); var l = smoothstep(w, w * 0.25, abs(q - c) / nr * TAU * r) * step(r, R * (0.30 + 0.95 * h * h));
  // rings, broken between the rays, dense near the middle
  let k = pow(r / R, 0.55) * (5.0 + lvl * 9.0) + (vnoise(vec2f(an * nr * 0.7, sd + 3.0)) - 0.5) * 0.7; let kc = floor(k + 0.5); let g = max(length(vec2f(dpdx(k), dpdy(k))), 1e-4); let sg = hash21(vec2f(kc * 7.0 + floor(an * nr), sd)); l = max(l, smoothstep(0.75, 0.2, abs(k - kc) / g) * step(0.35 + 0.5 * r / R, sg));
  let cr = smoothstep(0.050 + lvl * 0.035, 0.012, r + (vnoise(p * 90.0) - 0.5) * 0.035); return vec2f(l * cov, cr * 0.85); }
#if LINES
/** lines of a wing: a constant part of every pixel they touch, so they stay thin quiet strokes however far away they are */
@fragment fn fs(i: VO) -> @location(0) vec4f { let n = normalize(i.n); if (dot(n, i.rel) > 0.0) { discard; } let gi = ambientDir(i.rel, n, n, n); let E = gi.e + F.sunLux.rgb * (0.30 * cloudShadow(i.rel + F.cam.xyz)); let alb = select(vec3f(0.050, 0.052, 0.058), vec3f(0.42, 0.12, 0.02), i.fold.y > 1.5); let c = aerial(i.rel, i.pos.xy * F.res.zw, E / PI * alb * EX.cur); return vec4f(c * i.fold.x, i.fold.x); }
#else
@fragment fn fs(i: VO, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let kind = (i.id.x >> 8u) & 255u; var s = surface(i, front, i.pos.xy); let uv = i.pos.xy * F.res.zw; let z = linDepth(i.pos.z); var n = s.n; let v = -normalize(i.rel); if (dot(n, v) < 0.0) { n = -n; } let R7 = recf(i, 7u); let pane = (i.id.z >> 16u) & 255u; let r = REC0 + i.id.y * RECW; let mo = i.id.w; let seed = recf(i, 14u).x; let foot = max(length(dpdx(i.lpos.xyz)), length(dpdy(i.lpos.xyz)));
  var shard = 0.0; if (kind == K_LENS) { let dl = recu(i, 9u); let part = i.id.z & 255u; if ((select(dl.z, dl.w, part > 31u) & (1u << (part & 31u))) != 0u) { let F1 = fold1(i.lpos.xyz + vnoise3(i.lpos.xyz * 40.0) * 0.012, normalize(vec3f(0.5, 0.6, 0.3)), 0.024, seed * 31.0); let h = hash3u(floor(i.lpos.xyz * 26.0 + F1.g * 0.006)); if (F1.e < 0.0012 || h.x < 0.58) { discard; } shard = smoothstep(0.004, 0.001, F1.e); n = normalize(n - r3(r, F1.g * 0.004)); } }
  var body = 1.0 - s.trans; if (s.trans < 0.01) { body = s.alpha; } let disc = ((i.id.z >> 8u) & 255u) == 20u; if (disc) { body = lampLevel(i, 20u, false) * rotorBlur(i.uv); } if (kind == K_GLASS) { body = select(0.10, 0.62, s.alpha > 0.5); } else if (kind == K_LENS) { body = clamp(s.alpha * 0.85, 0.03, 0.7); } var film = vec3f(0.0); var fa = 0.0; var crush = 0.0; var alb = s.alb;
  if (kind == K_GLASS) { alb = materials[VB[mo + 2u + ((i.id.x & 255u) >> 2u)][i.id.x & 3u]].base.rgb * 0.02; let ln = normalize(i.ln); let sw = select(0.0, swept(i), ln.z > 0.2); let n1 = fbm(i.lpos.xy * 3.0 + i.lpos.z * 2.1 + seed * 19.0); let up = smoothstep(0.2, 0.95, ln.y); fa = sat(R7.x * (0.02 + 0.12 * n1) + R7.y * up * 0.16) * mix(1.0, 0.08, sw); film = vec3f(0.36, 0.33, 0.29);
    let wet = R7.w * s.sky; if (wet > 0.01 && foot < 0.01) { let k = 1.0 - smoothstep(0.0015, 0.008, foot); let ax = abs(ln); let pu = select(i.lpos.xy, i.lpos.zy, ax.x > ax.z); let keep = mix(1.0, 0.12, sw * recf(i, 15u).x); let d1 = drops(pu * vec2f(52.0, 40.0), wet * 0.8 * keep, seed); let d2 = drops(pu * 130.0 + 3.0, wet * 0.9 * keep, seed + 5.0); let d = (d1.xy + d2.xy * 0.7) * k; var t = vec3f(d.x, d.y, 0.0); if (ax.x > ax.z) { t = vec3f(0.0, d.y, d.x); } n = normalize(n - r3(r, t) * 0.7); fa = max(fa, (d1.z + d2.z * 0.6) * 0.05 * k); }
    let O = recu(i, 8u).z; if (pane != 0u && O != 0u) { let P = vf(O + PANES + pane - 1u); if (P.w > 0.01) { let d = i.lpos.xyz - P.xyz; let up2 = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(ln.y) > 0.9); let tx = normalize(cross(up2, ln)); let ty = cross(ln, tx); let c = cracks(vec2f(dot(d, tx), dot(d, ty)), P.w, seed * 7.0 + f32(pane)); crush = sat(c.x * 0.9 + c.y); n = normalize(n + (vec3f(hash31(floor(d * 60.0)), hash31(floor(d * 60.0) + 5.0), hash31(floor(d * 60.0) + 9.0)) - 0.5) * (c.x * 0.5 + 0.10 * step(length(d), 0.1 + P.w * 0.6))); } } 
    let burn = bitcast<f32>(recu(i, 12u).y); fa = max(fa, burn * 0.85 * smoothstep(0.2, 0.6, n1 + burn * 0.5)); film = mix(film, vec3f(0.02), sat(burn * 2.0)); }
  var x: Px; x.p = i.rel; x.n = n; x.v = v; x.alb = alb; x.rough = clamp(max(s.rough, crush * 0.35) , 0.015, 1.0); x.metal = 0.0; x.shade = 6u; x.p1 = 1.0; x.ao = 1.0; x.nv = max(dot(n, v), 0.02); x.f0 = vec3f(0.045); x.sky = s.sky; var c = vec3f(0.0); var sun = 0.0; if (F.sunLux.g > 0.0) { sun = sunShadow(i.rel, normalize(i.n) * sign(dot(i.n, v)), blue(i.pos.xy).x) * cloudShadow(i.rel + F.cam.xyz); c += shade(x, F.sunDir.xyz, F.sunLux.rgb * sun, 0.0022); } let bn = blue(i.pos.xy); c += localLightsN(x, uv, z, bn.y);
  let Rr = reflect(-v, n); let gi = ambientDir(i.rel, n, Rr, n); var env = mix(gi.r, textureSampleLevel(tEnv, sLinC, Rr, x.rough * 5.0).rgb * 1000.0, smoothstep(0.1, 0.75, gi.vis)) * s.sky + (F.interior.rgb * 0.05 + F.lampCol.rgb * F.interior.w * 0.09) * (1.0 - s.sky); let f1 = 0.043 + 0.957 * pow(1.0 - x.nv, 5.0); let fr = select(2.0 * f1 / (1.0 + f1), f1, kind == K_LENS); c += env * fr;
  // light scattered by the film of dust, crushed glass and coloured plastic
  let sun2 = abs(dot(n, F.sunDir.xyz)); let E = gi.e * s.sky + F.sunLux.rgb * sun * sun2 + F.interior.rgb * s.day * 0.6; var y = x; y.shade = 0u; y.alb = vec3f(1.0); y.rough = 0.9; let El = localLightsN(y, uv, z, bn.z) * PI; let white = max(film * fa, vec3f(0.62) * crush); c += (E + El) / PI * white; c += (E + El) / PI * alb * body * select(0.0, 1.0, kind == K_LENS || kind != K_GLASS);
  // a lamp behind its lens lights the lens
  if (kind == K_LENS) { let ch = (i.id.z >> 8u) & 255u; if (ch != 0u) { c += alb * lampLevel(i, ch, false) * select(700.0, 6500.0, (ch >= 4u && ch <= 6u) || ch >= 17u); } } 
  if (disc) { return vec4f(clamp(aerial(i.rel, uv, (E + El) / PI * alb * EX.cur), vec3f(0.0), vec3f(30000.0)) * body, body); }
  let T = (1.0 - body) * (1.0 - fr) * (1.0 - fa) * (1.0 - crush * 0.8); let al = sat(1.0 - T); c = aerial(i.rel, uv, c * EX.cur / max(al, 1e-3)) * al; return vec4f(clamp(c, vec3f(0.0), vec3f(30000.0)), al); }
#endif
#endif
#endif
