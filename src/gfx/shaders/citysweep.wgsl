// height below which a point lies in the shadow of the city: S(p) = max over t of H(p + t dir) - t tan(elevation), built in log2 steps.
// r = solid (buildings, terrain), g = tree crowns, b = ground / own height, a = openness (far map only)
#include "frame.wgsl"
@group(1) @binding(0) var dst: texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var src: texture_2d<f32>;
@group(1) @binding(2) var tH: texture_2d<f32>;
@group(1) @binding(3) var tB: texture_2d<f32>;
struct U { step: f32, k: f32, n: f32, pad: f32, dir: vec4f }
@group(1) @binding(4) var<uniform> P: U;
fn slope(d: vec3f) -> vec3f { let h = max(length(d.xz), 0.02); return vec3f(d.xz / h, max(d.y, 0.0) / h); }
@compute @workgroup_size(8, 8) fn near(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); let size = F.near.z; let w = F.near.xy + fract((vec2f(g.xy) + 0.5 - F.near.xy) / size) * size; // world position of this 1 m texel
  if (P.k < 0.5) { let own = textureLoad(tH, q, 1).r; let c = textureLoad(tB, q / 2, 0); // first step: heights themselves + neighbour one texel away
    let s = slope(F.sunDir.xyz); let w2 = w + s.xy; var a = own; var b = c.r;
    if (all(w2 > F.near.xy) && all(w2 < F.near.xy + size)) { let q2 = vec2i(floor(w2)) & vec2i(511); a = max(a, textureLoad(tH, q2, 1).r - s.z); b = max(b, textureLoad(tB, q2 / 2, 0).r - s.z); }
    textureStore(dst, q, vec4f(a, b, own, 0.0)); return; }
  let c = textureLoad(src, q, 0); let s = slope(F.sunDir.xyz); let w2 = w + s.xy * P.step; var o = c;
  if (all(w2 > F.near.xy + 1.0) && all(w2 < F.near.xy + size - 1.0)) { let v = textureSampleLevel(src, sLinR, w2 / size, 0.0); o.r = max(o.r, v.r - s.z * P.step); o.g = max(o.g, v.g - s.z * P.step); }
  textureStore(dst, q, o);
}
@compute @workgroup_size(8, 8) fn far(@builtin(global_invocation_id) g: vec3u) {
  let d = vec2f(textureDimensions(src)); let c = textureLoad(src, vec2i(g.xy), 0); let s = slope(P.dir.xyz); let t = P.step * 8.0;
  let uv = (vec2f(g.xy) + 0.5 + s.xy * P.step) / d; var o = c;
  if (all(uv > vec2f(0.0)) && all(uv < vec2f(1.0))) { let v = textureSampleLevel(src, sLinC, uv, 0.0); o.r = max(o.r, v.r - s.z * t); o.g = max(o.g, v.g - s.z * t); }
  textureStore(dst, vec2i(g.xy), o);
}
