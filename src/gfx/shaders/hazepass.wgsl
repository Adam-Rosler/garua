#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "atmo_air.wgsl"
#include "atmo_fog.wgsl"
@group(3) @binding(0) var tC: texture_2d<f32>;
@group(3) @binding(1) var gD: texture_depth_2d;
/** air between the camera and the opaque scene; the sky pass has its haze beyond the froxel volume already */
@fragment fn fs(i: FSQ) -> @location(0) vec4f { let q = vec2i(i.pos.xy); let c = textureLoad(tC, q, 0).rgb; let d = textureLoad(gD, q, 0); if (d > 0.0) { return vec4f(fogApply(relFromDepth(i.uv, d), i.uv, c, ign(i.pos.xy) - 0.5), 1.0); } return vec4f(fogApplySky(i.uv, c), 1.0); }
