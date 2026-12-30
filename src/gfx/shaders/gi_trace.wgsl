// One workgroup = one probe, one thread = one or two rays
#include "frame.wgsl"
#include "citytrace.wgsl"
#include "wallface.wgsl"
#include "gi_sample.wgsl"
@group(2) @binding(0) var<storage, read_write> probes: array<vec4u>;  // 2 per probe: 16 half floats r g b v (mean, x, y, z)
@group(2) @binding(1) var<storage, read_write> state: array<u32>;     // age | solid << 8 | tag << 12
@group(2) @binding(2) var<uniform> LIST: array<vec4u, 1024>;
struct Par { n: f32, alpha: f32, rays: f32, frame: f32, lo: vec3f, lc: f32 }
@group(2) @binding(3) var<uniform> P: Par;
@group(2) @binding(4) var tG0: texture_3d<f32>;
@group(2) @binding(5) var tG1: texture_3d<f32>;
@group(2) @binding(6) var tEnv: texture_cube<f32>;
@group(2) @binding(7) var tLamp: texture_3d<f32>;
@group(2) @binding(8) var<storage, read> SHC: array<vec4f>;
const N = 32u;
var<workgroup> wR: array<vec4f, 32>; var<workgroup> wG: array<vec4f, 32>; var<workgroup> wB: array<vec4f, 32>; var<workgroup> wV: array<vec4f, 32>;
fn tagOf(w: vec3i) -> u32 { return (u32(w.x >> 6u) & 31u) | ((u32(floor(f32(w.y) / 24.0)) & 3u) << 5u) | ((u32(w.z >> 6u) & 31u) << 7u); }
/** irradiance (klux) at a hit point: volume of the last frame, or the open sky outside of it */
fn indirect(p: vec3f, n: vec3f) -> vec3f {
  let q0 = (p + n * 1.2 - F.gi.xyz) / F.gi.w; let e0 = min(q0, vec3f(64.0, 24.0, 64.0) - q0); if (F.gi.w > 0.0 && min(e0.x, min(e0.y, e0.z)) > 1.0) { let s = giTex(tG0, q0); return max(vec3f(s.r.x + dot(s.r.yzw, n) * 1.2, s.g.x + dot(s.g.yzw, n) * 1.2, s.b.x + dot(s.b.yzw, n) * 1.2), vec3f(0.0)) * PI; }
  let q1 = (p + n * 4.0 - F.gi1.xyz) / F.gi1.w; let e1 = min(q1, vec3f(64.0, 24.0, 64.0) - q1); if (F.gi1.w > 0.0 && min(e1.x, min(e1.y, e1.z)) > 1.0) { let s = giTex(tG1, q1); return max(vec3f(s.r.x + dot(s.r.yzw, n) * 1.2, s.g.x + dot(s.g.yzw, n) * 1.2, s.b.x + dot(s.b.yzw, n) * 1.2), vec3f(0.0)) * PI; }
  return F.skyLux.rgb * 0.001 * (0.35 + 0.35 * n.y);
}
fn lampE(p: vec3f) -> vec3f { let q = (p - P.lo) / (P.lc * vec3f(64.0, 8.0, 64.0)); if (F.misc.w <= 0.0 || any(q < vec3f(0.0)) || any(q > vec3f(1.0))) { return vec3f(0.0); } return textureSampleLevel(tLamp, sLinC, q, 0.0).rgb * 0.001 * F.misc.w; }
fn radiance(o: vec3f, d: vec3f, j: f32, far: f32) -> vec4f { // kilo-nits, sky visibility
  let h = cityTrace(o, d, far, 56); var L: vec3f; var vis = 0.0;
  if (h.kind == 0u) { L = textureSampleLevel(tEnv, sLinC, d, 3.0).rgb; vis = 1.0; }
  else { let p = o + d * h.t; let sun = F.sunLux.rgb * 0.001 * max(dot(h.n, F.sunDir.xyz), 0.0) * citySun(p + h.n * 0.8); L = h.alb / PI * (sun + indirect(p, h.n) + lampE(p + h.n)); if (h.kind == 2u) { L += wallGlow(p, streetY(p.xz, P.lo.y + 10.0)); } if (h.t < 0.01) { L = vec3f(0.0); } }
  let od = canopyDepth(o, d, h.t, j); if (od > 0.01) { let T = exp(-od); let c = o + d * min(h.t, 12.0); let leaf = vec3f(0.055, 0.085, 0.026) * 1.4 / PI * (F.sunLux.rgb * 0.001 * 0.45 * citySun(c + F.sunDir.xyz * 3.0) + F.skyLux.rgb * 0.001 * 0.45); L = L * T + leaf * (1.0 - T); vis *= T; }
  return vec4f(min(L, vec3f(80.0)), vis);
}
@compute @workgroup_size(32) fn cs(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  let id = LIST[wg.x >> 2u][wg.x & 3u]; let coarse = id >= 98304u; let k = id % 98304u; let cell = select(F.gi.w, F.gi1.w, coarse); let org = vec3i(round(select(F.gi.xyz, F.gi1.xyz, coarse) / cell));
  let m = vec3i(i32(k % 64u), i32((k / 64u) % 24u), i32(k / 1536u)); let N3 = vec3i(64, 24, 64); let w = org + ((m - org) % N3 + N3) % N3;
  var p = (vec3f(w) + 0.5) * cell; let tag = tagOf(w); let st = state[id]; var age = st & 255u; if ((st >> 12u) != tag) { age = 0u; }
  // probes inside solids move to the nearest free spot of their cell or stay unlit (the resolve pass fills them from their neighbours)
  var solid = false; let clear = 0.35 + 0.05 * cell;
  if (p.y < cityTop(p.xz) + clear) { solid = true; let s = cell * 0.42; for (var i = 0; i < 9; i++) { let q = p + offs(i) * s; if (q.y > cityTop(q.xz) + clear) { p = q; solid = false; break; } } }
  let rays = u32(P.rays); let tot = f32(N * rays);
  var r = vec4f(0.0); var g = vec4f(0.0); var b = vec4f(0.0); var v = vec4f(0.0);
  if (!solid) { for (var s = 0u; s < rays; s++) {
    // progressive low-discrepancy directions: every update of a probe adds new ones
    let idx = f32((age % 64u) * N * rays + li * rays + s); let u = fract(vec2f(0.5, 0.37) + idx * vec2f(0.7548776662, 0.5698402910)); // the same for all probes: what is left of the error changes slowly in space instead of making blotches
    let y = 1.0 - 2.0 * u.x; let c = sqrt(max(0.0, 1.0 - y * y)); let d = vec3f(cos(u.y * TAU) * c, y, sin(u.y * TAU) * c);
    let L = radiance(p, d, fract(idx * 0.618034), select(260.0, 700.0, coarse)); r += vec4f(1.0, d) * L.r; g += vec4f(1.0, d) * L.g; b += vec4f(1.0, d) * L.b; v += vec4f(1.0, d) * L.a; } }
  wR[li] = r; wG[li] = g; wB[li] = b; wV[li] = v; workgroupBarrier();
  if (li != 0u) { return; }
  if (solid) { state[id] = 1u | 256u | (tag << 12u); return; }
  r = vec4f(0.0); g = r; b = r; v = r; for (var i = 0u; i < N; i++) { r += wR[i]; g += wG[i]; b += wB[i]; v += wV[i]; } r = fin4(r / tot); g = fin4(g / tot); b = fin4(b / tot); v = fin4(v / tot);
  let a = max(1.0 / (f32(age) + 1.0), P.alpha); if (age > 0u) { let A = probes[id * 2u]; let B = probes[id * 2u + 1u]; r = mix(fin4(vec4f(unpack2x16float(A.x), unpack2x16float(A.y))), r, a); g = mix(fin4(vec4f(unpack2x16float(A.z), unpack2x16float(A.w))), g, a); b = mix(fin4(vec4f(unpack2x16float(B.x), unpack2x16float(B.y))), b, a); v = mix(fin4(vec4f(unpack2x16float(B.z), unpack2x16float(B.w))), v, a); }
  probes[id * 2u] = vec4u(pack2x16float(r.xy), pack2x16float(r.zw), pack2x16float(g.xy), pack2x16float(g.zw)); probes[id * 2u + 1u] = vec4u(pack2x16float(b.xy), pack2x16float(b.zw), pack2x16float(v.xy), pack2x16float(v.zw));
  state[id] = min(age + 1u, 250u) | (tag << 12u);
}
fn offs(i: i32) -> vec3f { switch (i) { case 0: { return vec3f(0.0, 1.0, 0.0); } case 1: { return vec3f(1.0, 0.0, 0.0); } case 2: { return vec3f(-1.0, 0.0, 0.0); } case 3: { return vec3f(0.0, 0.0, 1.0); } case 4: { return vec3f(0.0, 0.0, -1.0); } case 5: { return vec3f(1.0, 0.0, 1.0); } case 6: { return vec3f(-1.0, 0.0, 1.0); } case 7: { return vec3f(1.0, 0.0, -1.0); } default: { return vec3f(-1.0, 0.0, -1.0); } } }
