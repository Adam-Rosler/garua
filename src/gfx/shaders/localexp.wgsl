// Local exposure: a bilateral grid (picture position × log luminance) holds the mean brightness of the area a pixel belongs to. The tone curve compresses
// that base and leaves the detail alone, the way a phone or a good film scan opens shadows and keeps the sky, without halos.
struct Exposure { cur: f32, prev: f32, avgLog: f32, target_: f32 }
struct LU { w: f32, h: f32, k: f32, d: f32 }
@group(0) @binding(0) var<uniform> U: LU;
@group(0) @binding(1) var tC: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> G: array<atomic<u32>>; // sum of log luminance (1/64 stop), count
@group(0) @binding(3) var tP: texture_3d<f32>;
@group(0) @binding(4) var oG: texture_storage_3d<rgba16float, write>;
fn finf(x: f32, e: f32) -> f32 { return select(x, e, (bitcast<u32>(x) & 0x7f800000u) == 0x7f800000u); }
fn fin3(c: vec3f) -> vec3f { return select(clamp(c, vec3f(-60000.0), vec3f(60000.0)), vec3f(0.0), (bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
const N = vec3i(40, 24, 24); // z: 1 stop each, from 2^-14 to 2^10 relative to white
fn at(p: vec3i) -> u32 { return u32(p.x + N.x * (p.y + N.y * p.z)) * 2u; }
#if SPLAT
@compute @workgroup_size(16, 16) fn splat(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2f(g.xy) * 4.0 + 1.5; if (q.x >= U.w || q.y >= U.h) { return; }
  let c = fin3(textureLoad(tC, vec2i(q), 0).rgb); let l = clamp(log2(max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 1e-6)), -13.9, 9.9); let p = vec3f(q / vec2f(U.w, U.h) * vec2f(N.xy - 1), l + 14.0) + vec3f(0.5, 0.5, 0.0); let i = at(clamp(vec3i(p), vec3i(0), N - 1));
  atomicAdd(&G[i], u32((l + 14.0) * 64.0)); atomicAdd(&G[i + 1u], 1u);
}
#else
fn cell(p: vec3i) -> vec2f { if (any(p < vec3i(0)) || any(p >= N)) { return vec2f(0.0); } let i = at(p); return vec2f(f32(atomicLoad(&G[i])) / 64.0, f32(atomicLoad(&G[i + 1u]))); }
/** blur in all three directions, blend with the last frame */
@compute @workgroup_size(4, 4, 4) fn blur(@builtin(global_invocation_id) g: vec3u) {
  let p = vec3i(g); var s = vec2f(0.0); for (var z = -2; z <= 2; z++) { for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { let o = vec3f(f32(x), f32(y), f32(z)); s += cell(p + vec3i(x, y, z)) * exp(-dot(o * vec3f(1.0, 1.0, 1.2), o) * 0.45); } } }
  let old = fin3(vec3f(textureLoad(tP, p, 0).xy, 0.0)).xy; textureStore(oG, p, vec4f(mix(old, s, U.k), 0.0, 1.0));
}
@compute @workgroup_size(256) fn clear(@builtin(global_invocation_id) g: vec3u) { if (g.x < arrayLength(&G)) { atomicStore(&G[g.x], 0u); } }
#endif
