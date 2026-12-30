// depth pyramid: r = nearest surface (largest reverse-z), g = farthest surface (smallest). Level 0 = half resolution; texels outside the picture count as "nothing there"
struct U { size: vec2i, level: i32, pad: i32 }
@group(0) @binding(1) var dst: texture_storage_2d<rg32float, write>;
@group(0) @binding(3) var<uniform> P: U;
#if BASE
@group(0) @binding(0) var gD: texture_depth_2d;
@compute @workgroup_size(8, 8) fn base(@builtin(global_invocation_id) g: vec3u) {
  var mx = 0.0; var mn = 1.0;
  for (var i = 0; i < 4; i++) { let q = vec2i(g.xy) * 2 + vec2i(i & 1, i >> 1u); var d = 0.0; if (all(q < P.size)) { d = textureLoad(gD, q, 0); } mx = max(mx, d); mn = min(mn, d); }
  textureStore(dst, g.xy, vec4f(mx, mn, 0.0, 0.0));
}
#else
@group(0) @binding(2) var src: texture_2d<f32>;
@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy) * 2; let a = textureLoad(src, q, 0).rg; let b = textureLoad(src, q + vec2i(1, 0), 0).rg; let c = textureLoad(src, q + vec2i(0, 1), 0).rg; let d = textureLoad(src, q + vec2i(1, 1), 0).rg;
  textureStore(dst, g.xy, vec4f(max(max(a.r, b.r), max(c.r, d.r)), min(min(a.g, b.g), min(c.g, d.g)), 0.0, 0.0));
}
#endif
