#include "frame.wgsl"
#include "fxp_common.wgsl"
// one-pass counting sort over 65536 logarithmic depth bins: far → near
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read> VI: array<u32>;
@group(1) @binding(2) var<storage, read_write> BN: array<atomic<u32>>;
@group(1) @binding(3) var<storage, read_write> BS: array<u32>;
@group(1) @binding(4) var<storage, read_write> SO: array<u32>;
@compute @workgroup_size(64) fn count(@builtin(global_invocation_id) g: vec3u) { if (g.x < VI[0]) { atomicAdd(&BN[VI[U.visBase.x + U.visCap.x + g.x]], 1u); } }
@compute @workgroup_size(1) fn sums(@builtin(workgroup_id) w: vec3u) { var s = 0u; for (var i = 0u; i < 256u; i++) { s += atomicLoad(&BN[w.x * 256u + i]); } BS[w.x] = s; }
@compute @workgroup_size(1) fn scan() { var s = 0u; for (var i = 0u; i < 256u; i++) { let v = BS[i]; BS[i] = s; s += v; } }
@compute @workgroup_size(1) fn spread(@builtin(workgroup_id) w: vec3u) { var s = BS[w.x]; for (var i = 0u; i < 256u; i++) { let b = w.x * 256u + i; let v = atomicLoad(&BN[b]); atomicStore(&BN[b], s); s += v; } }
@compute @workgroup_size(64) fn scatter(@builtin(global_invocation_id) g: vec3u) { if (g.x < VI[0]) { let i = atomicAdd(&BN[VI[U.visBase.x + U.visCap.x + g.x]], 1u); SO[i] = VI[U.visBase.x + g.x]; } }
@compute @workgroup_size(256) fn clear(@builtin(global_invocation_id) g: vec3u) { atomicStore(&BN[g.x], 0u); }
