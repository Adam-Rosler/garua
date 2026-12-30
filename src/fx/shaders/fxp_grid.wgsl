#include "frame.wgsl"
#include "fxp_common.wgsl"
// x: optical density, y: the same times the reflectance, of all smoke around the camera in three nested 48³ grids (cells of .5, 2 and 8 m, each contains the finer ones): smoke shadows smoke and the scene, and hides the sky from both
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read> P: array<Part>;
@group(1) @binding(2) var<storage, read> LY: array<Layer>;
@group(1) @binding(3) var<storage, read_write> GD: array<atomic<u32>>;
@group(1) @binding(4) var oG: texture_storage_3d<rgba16float, write>;
@group(1) @binding(5) var<storage, read_write> BB: array<atomic<i32>, 8>; // box around all smoke: min xyz, max xyz in 1/8 m from org2. Rays that miss it cost nothing
const GN = 48; const GC = 110592u; const GA = 331776u;
fn add(i: u32, v: f32, al: f32) { let q = u32(v * 4096.0); if (q > 0u) { atomicAdd(&GD[i], q); atomicAdd(&GD[i + GA], u32(v * al * 4096.0)); } }
@compute @workgroup_size(256) fn clear(@builtin(global_invocation_id) g: vec3u) { if (g.x < 663552u) { atomicStore(&GD[g.x], 0u); } if (g.x < 3u) { atomicStore(&BB[g.x], 1 << 28u); atomicStore(&BB[g.x + 3u], -(1 << 28u)); } }
fn org(l: u32) -> vec4f { if (l == 0u) { return U.org0; } if (l == 1u) { return U.org1; } return U.org2; }
@compute @workgroup_size(64) fn deposit(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= U.cnt.x) { return; } let p = P[U.base.x + (U.tail.x + g.x) % U.cap.x]; if (p.age >= p.life) { return; } let L = LY[p.layer & 1023u]; if ((L.flags & FL_HAZE) != 0u || L.look.y <= 0.0) { return; } let r = curSize(p, L.grow) * 0.62; let a = clamp(envl(p, L.fade) * L.fade.z * L.look.y, 0.0, 0.96); if (a < 0.01) { return; } let sg = -log(1.0 - a) / (1.6 * r); let al = cloudAlb(p, L.col0, L.col1); var c = p.pos; if ((L.flags & FL_UPRIGHT) != 0u) { c += octDec(unpack2x16unorm(p.spin)) * r * 0.8; }
  for (var l = 0u; l < 3u; l++) { let o = org(l); if (l < 2u && r > o.w * 1.9) { continue; } let q = (c - o.xyz) / o.w; let k = r / o.w; if (any(q < vec3f(1.0)) || any(q > vec3f(f32(GN) - 1.0))) { continue; } let bm = r * 1.3 + 0.5 + 0.5 * o.w; let b0 = vec3i(floor((c - bm - U.org2.xyz) * 8.0)); let b1 = vec3i(ceil((c + bm - U.org2.xyz) * 8.0)); for (var i = 0u; i < 3u; i++) { atomicMin(&BB[i], b0[i]); atomicMax(&BB[i + 3u], b1[i]); }
    if (k < 0.75) { let b = vec3i(floor(q - 0.5)); let f = q - 0.5 - vec3f(b); let m = sg * 4.19 * k * k * k; for (var i = 0; i < 8; i++) { let d = vec3i(i & 1, (i >> 1u) & 1, i >> 2u); let h = b + d; if (any(h < vec3i(0)) || any(h >= vec3i(GN))) { continue; } let w = mix(1.0 - f, f, vec3f(d)); add(u32(h.x + GN * (h.y + GN * h.z)) + l * GC, m * w.x * w.y * w.z, al); } }
    else { let lo = max(vec3i(floor(q - k)), vec3i(0)); let hi = min(vec3i(floor(q + k)), vec3i(GN - 1)); for (var z = lo.z; z <= hi.z; z++) { for (var y = lo.y; y <= hi.y; y++) { for (var x = lo.x; x <= hi.x; x++) { let d = length(vec3f(f32(x), f32(y), f32(z)) + 0.5 - q); let w = sat(k + 0.5 - d); if (w > 0.0) { add(u32(x + GN * (y + GN * z)) + l * GC, sg * w, al); } } } } } return; } }
fn own(l: u32, q: vec3i) -> vec2f { let i = u32(q.x + GN * (q.y + GN * q.z)) + l * GC; return vec2f(f32(atomicLoad(&GD[i])), f32(atomicLoad(&GD[i + GA]))) / 4096.0; }
/** first of the 4³ cells of the next finer grid inside cell q of grid l; x < 0: not covered */
fn finer(l: u32, q: vec3i) -> vec3i { let a = org(l); let b = org(l - 1u); let o = vec3i(round((a.xyz + vec3f(q) * a.w - b.xyz) / b.w)); if (any(o < vec3i(0)) || any(o + 3 >= vec3i(GN))) { return vec3i(-1); } return o; }
fn mean4(l: u32, o: vec3i) -> vec2f { var s = vec2f(0.0); for (var i = 0; i < 64; i++) { s += own(l, o + vec3i(i & 3, (i >> 2u) & 3, i >> 4u)); } return s / 64.0; }
@compute @workgroup_size(4, 4, 4) fn resolve(@builtin(global_invocation_id) g: vec3u) {
  let q = vec3i(vec3u(g.xy, g.z % 48u)); let l = g.z / 48u; var v = own(l, q);
  if (l == 1u) { let o = finer(1u, q); if (o.x >= 0) { v += mean4(0u, o); } }
  if (l == 2u) { let o = finer(2u, q); if (o.x >= 0) { v += mean4(1u, o); for (var i = 0; i < 64; i++) { let r = finer(1u, o + vec3i(i & 3, (i >> 2u) & 3, i >> 4u)); if (r.x >= 0) { v += mean4(0u, r) / 64.0; } } } }
  textureStore(oG, g, vec4f(v, 0.0, 0.0)); }
