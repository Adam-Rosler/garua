// what a block of the near city map contains before chunks are drawn: the whole-city map, or open flat ground when there is none
#include "frame.wgsl"
@group(1) @binding(0) var tH: texture_2d<f32>;
@group(1) @binding(1) var tC: texture_2d_array<f32>;
struct FO { @location(0) top: vec4f, @location(1) wall: vec4f, @builtin(frag_depth) d: f32 }
@fragment fn fs(i: FSQ) -> FO {
  // texel → world: the near map is toroidal, find the copy that lies inside the current window
  let t = i.pos.xy * 0.5; let w = F.near.xy + fract((t - F.near.xy) / F.near.z) * F.near.z;
  var o: FO; o.top = vec4f(0.48, 0.47, 0.45, 1.0); o.wall = vec4f(0.62, 0.6, 0.56, 1.0); o.d = 0.0;
  if (F.far.w > 0.0 || textureDimensions(tH).x > 1u) {
    let c = vec2i(floor((w - F.far.xy) / F.far.z)); let s = vec2i(textureDimensions(tH));
    if (all(c >= vec2i(0)) && all(c < s)) { let h = textureLoad(tH, c, 0).r; o.d = clamp((h + 64.0) / 512.0, 0.0, 1.0); o.top = vec4f(textureLoad(tC, c / 2, 0, 0).rgb, 1.0); o.wall = vec4f(textureLoad(tC, c / 2, 1, 0).rgb, 1.0); }
  }
  return o;
}
