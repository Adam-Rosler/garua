// height pyramid of the city maps: level 0 from the top-down depth buffer, every further level = maximum of 2×2
struct U { o: vec2i, n: vec2i, level: i32, a: i32, b: i32, c: i32 }
@group(0) @binding(0) var dst: texture_storage_2d<r32float, write>;
@group(0) @binding(3) var<uniform> P: U;
#if COPY
@group(0) @binding(2) var tD: texture_depth_2d;
@compute @workgroup_size(8, 8) fn copy(@builtin(global_invocation_id) g: vec3u) { let q = vec2i(g.xy); if (any(q >= P.n)) { return; } textureStore(dst, P.o + q, vec4f(textureLoad(tD, P.o + q, 0) * 512.0 - 64.0)); }
#else
@group(0) @binding(1) var src: texture_2d<f32>;
@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); if (any(q >= P.n)) { return; }
  let s = (P.o + q) * 2;
  textureStore(dst, P.o + q, vec4f(max(max(textureLoad(src, s, 0).r, textureLoad(src, s + vec2i(1, 0), 0).r), max(textureLoad(src, s + vec2i(0, 1), 0).r, textureLoad(src, s + vec2i(1, 1), 0).r))));
}
#endif
