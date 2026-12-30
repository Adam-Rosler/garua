#include "frame.wgsl"
#include "fxq_common.wgsl"
#include "fxq_vel.wgsl"
// largest motion per tile, then per tile and its neighbours
@group(1) @binding(0) var<uniform> U: QU;
@group(1) @binding(1) var tV: texture_2d<f32>;
@group(1) @binding(2) var gD: texture_depth_2d;
@group(1) @binding(3) var tI: texture_2d<f32>;
@group(1) @binding(4) var tO: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn tile(@builtin(global_invocation_id) g: vec3u) {
  if (any(vec2f(g.xy) >= U.mb.zw)) { return; }
  let a = vec2f(g.xy) / U.mb.zw * F.res.xy; let s = F.res.xy / U.mb.zw; let mx = vec2i(F.res.xy) - 1; var best = vec2f(0.0); var bl = -1.0; var lo = 1e9;
  for (var y = 0; y < 12; y++) { for (var x = 0; x < 12; x++) { let q = min(vec2i(a + (vec2f(f32(x), f32(y)) + vec2f(0.25 + 0.5 * f32(y & 1), 0.5)) / 12.0 * s), mx); let v = velAt(q); let l = dot(v, v); if (l > bl) { bl = l; best = v; } lo = min(lo, l); } }
  textureStore(tO, g.xy, vec4f(best, sqrt(lo), 0.0));
}
@compute @workgroup_size(8, 8) fn grow(@builtin(global_invocation_id) g: vec3u) {
  if (any(vec2f(g.xy) >= U.mb.zw)) { return; }
  let mx = vec2i(U.mb.zw) - 1; let c = vec2i(g.xy); var best = vec2f(0.0); var bl = -1.0; var lo = 1e9;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let v = textureLoad(tI, clamp(c + vec2i(x, y), vec2i(0), mx), 0); let l = length(v.xy); lo = min(lo, v.z);
    // a diagonal neighbour only matters when its motion points this way
    if (x != 0 && y != 0 && l > 0.0) { let o = normalize(vec2f(f32(x), f32(y))); if (abs(dot(o, v.xy / l)) < 0.38) { continue; } }
    if (l > bl) { bl = l; best = v.xy; } } }
  textureStore(tO, g.xy, vec4f(best, lo, 0.0));
}
