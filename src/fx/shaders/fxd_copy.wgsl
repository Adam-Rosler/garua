#include "frame.wgsl"
@group(0) @binding(0) var tA: texture_2d<f32>;
@group(0) @binding(1) var tN: texture_2d<f32>;
struct O { @location(0) a: vec4f, @location(1) n: vec4f }
@fragment fn fs(i: FSQ) -> O { let p = vec2i(i.pos.xy); return O(textureLoad(tA, p, 0), textureLoad(tN, p, 0)); }
