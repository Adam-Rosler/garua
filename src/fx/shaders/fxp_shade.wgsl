#include "frame.wgsl"
#include "gout.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "fxp_common.wgsl"
// Clouds of smoke and dust take light from the scene below them. Two steps: `occ` (low resolution) finds the share of sun and sky light that still arrives, `mul` (full resolution) turns it into a factor for the lit picture
@group(3) @binding(0) var<uniform> U: SimU;
@group(3) @binding(1) var tG: texture_3d<f32>;
@group(3) @binding(2) var tZ: texture_depth_2d;   // low resolution depth
#if OCC
@group(3) @binding(3) var<storage, read> BB: array<i32, 8>; // box around all smoke, fxp_grid.wgsl
#endif
#if !OCC
@group(3) @binding(3) var tO: texture_2d<f32>;    // result of `occ`
@group(3) @binding(4) var gD: texture_depth_2d;
@group(3) @binding(5) var gA: texture_2d<f32>;
@group(3) @binding(6) var gN: texture_2d<f32>;
@group(3) @binding(7) var gM: texture_2d<f32>;
@group(3) @binding(8) var tH: texture_2d<f32>;    // lit picture
#endif
#include "fxp_dens.wgsl"
#if !OCC
#include "fxp_up.wgsl"
#endif
#if OCC
/** piece of a ray that runs through the box around all smoke (m = margin); y <= x: misses it */
fn clip(w: vec3f, d0: vec3f, m: f32) -> vec2f { let d = d0 + vec3f(1e-5); let lo = vec3f(f32(BB[0]), f32(BB[1]), f32(BB[2])) * 0.125 + U.org2.xyz - m; let hi = vec3f(f32(BB[3]), f32(BB[4]), f32(BB[5])) * 0.125 + U.org2.xyz + m; if (lo.x >= hi.x) { return vec2f(0.0); } let a = (lo - w) / d; let b = (hi - w) / d; let n = min(a, b); let f = max(a, b); return vec2f(max(n.x, max(n.y, n.z)), min(f.x, min(f.y, f.z))); }
/** optical depth of a ray: short steps where it enters the smoke, longer ones further in. No noise: the grids are smooth, so the result is too */
fn ray(w: vec3f, d: vec3f) -> vec2f { let c = clip(w, d, 0.0); var t = max(c.x, 0.08); if (c.y <= t) { return vec2f(0.0); } let sm = clamp((c.y - t) / 14.0, 1.5, 8.0); var s = 0.35; var od = vec2f(0.0); for (var i = 0; i < 26; i++) { od += dens2(w + d * (t + 0.5 * s), s) * s; t += s; s = min(s * 1.34, sm); if (t > c.y) { break; } } return od; }
/** light that gets through a cloud of optical depth o.x, straight or scattered. Soot swallows it, dust passes on a part, water nearly everything. Clouds are uneven, so more arrives than exp(-x) */
fn thru(o: vec2f) -> f32 { let k = pow(1.0 - min(o.y / max(o.x, 1e-5), 0.98), 1.9); return pow(1.0 + k * o.x * 0.4, -2.5) / (1.0 + 0.15 * o.x * (1.0 - k)); }
/** light of a wide piece of the sky: coarse grids further out */
fn cone(w: vec3f, d: vec3f) -> f32 { let c = clip(w, d, 1.5); var t = max(c.x, 0.25); if (c.y <= t) { return 1.0; } var s = max(0.9, t * 0.3); var od = vec2f(0.0); for (var i = 0; i < 8; i++) { od += dens2(w + d * (t + 0.5 * s), max(s, t * 0.7)) * s; t += s; s = min(s * 1.55, 9.0); if (t > c.y) { break; } } return thru(od); }
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let d = textureLoad(tZ, vec2i(i.pos.xy), 0); if (d <= 0.0) { return vec4f(1.0); } let rel = relFromDepth(i.uv, d); if (dot(rel, rel) > 40000.0) { return vec4f(1.0); }
  let w = rel + F.cam.xyz; var sun = 1.0; if (F.sunLux.g > 0.0) { sun = thru(ray(w, F.sunDir.xyz)); }
  var sky = cone(w, vec3f(0.0, 1.0, 0.0)) * 0.32; for (var k = 0; k < 4; k++) { let a = (f32(k) + 0.5) * TAU / 4.0; sky += cone(w, vec3f(cos(a) * 0.76, 0.65, sin(a) * 0.76)) * 0.17; }
  return vec4f(sun, sky, 0.0, 1.0);
}
#else
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let q = vec2i(i.pos.xy); let d = textureLoad(gD, q, 0); if (d <= 0.0) { return vec4f(1.0); }
  let u = up4(tZ, d, i.pos.xy); var T = vec2f(0.0); for (var k = 0; k < 4; k++) { T += textureLoad(tO, u.q[k], 0).rg * u.w[k]; }
  if (min(T.x, T.y) > 0.985) { return vec4f(1.0); }
  // sun and sky light in this pixel, the way lighting.wgsl adds them
  let rel = relFromDepth(i.uv, d); let w = rel + F.cam.xyz; let A = textureLoad(gA, q, 0); let N = textureLoad(gN, q, 0); let M = textureLoad(gM, q, 0); let sea = abs(w.y - U.misc.x) < 1.0; // below the sea surface the G-buffer still holds the bed
  var x: Px; x.p = rel; x.n = octDec(N.xy); x.v = -normalize(rel); x.alb = A.rgb; x.rough = N.z; x.metal = M.r; x.shade = unpackShade(M.g); x.p1 = M.b; x.sky = M.a; x.ao = A.a; if (sea) { x.n = vec3f(0.0, 1.0, 0.0); x.alb = min(x.alb, vec3f(0.05)); x.rough = 0.9; x.shade = 0u; } x.nv = max(dot(x.n, x.v), 0.02); x.f0 = mix(vec3f(0.04), x.alb, x.metal);
  var lost = ambient(rel, x.n).e * x.sky * x.ao * x.alb * (1.0 - x.metal) / PI * (1.0 - T.y);
  if (F.sunLux.g > 0.0 && T.x < 0.985) { let s = sunShadow(rel, x.n, blue(i.pos.xy).x) * cloudShadow(w); if (s > 0.0) { lost += shade(x, F.sunDir.xyz, F.sunLux.rgb * s, 0.0022) * (1.0 - T.x); } }
  let have = textureLoad(tH, q, 0).rgb / max(EX.cur, 1e-9); return vec4f(1.0 - min(lost * exp(-length(rel) * F.fog.x) / max(have, vec3f(1e-6)), vec3f(0.96)), 1.0);
}
#endif
