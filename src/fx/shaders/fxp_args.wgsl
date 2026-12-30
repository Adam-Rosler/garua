#include "frame.wgsl"
#include "fxp_common.wgsl"
// counters → indirect arguments; the visible list header (VI[0..7]) keeps the counts for later passes
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read_write> CT: array<u32, 16>;
@group(1) @binding(2) var<storage, read_write> VI: array<u32>;
@group(1) @binding(3) var<storage, read_write> AR: array<u32, 64>;
fn draw(o: u32, v: u32, n: u32, first: u32) { AR[o] = v; AR[o + 1u] = n; AR[o + 2u] = first; AR[o + 3u] = 0u; }
fn disp(o: u32, n: u32) { AR[o] = (n + 63u) / 64u; AR[o + 1u] = 1u; AR[o + 2u] = 1u; }
@compute @workgroup_size(1) fn cs() { let v = min(CT[0], U.visCap.x); let k = min(CT[4], U.visCap.z); let h = min(CT[5], U.visCap.w); draw(0u, 4u, v, 0u); for (var b = 0u; b < 3u; b++) { var vc = array<u32, 3>(24u, 60u, 144u); draw(4u + b * 4u, vc[b], min(CT[1u + b], U.visCap.y), b * 1024u); } draw(16u, 4u, k, 0u); draw(20u, 4u, h, 0u); disp(24u, v); disp(28u, k); disp(32u, select(0u, 1u, v > 0u)); AR[36] = select(0u, 256u, v > 0u); AR[37] = 1u; AR[38] = 1u; VI[0] = v; VI[1] = k; VI[2] = h; VI[3] = CT[1]; VI[4] = CT[2]; VI[5] = CT[3]; }
