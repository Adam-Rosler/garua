// lowest height inside every 4 m cell of one 64 m block (solid occluders for the CPU horizon test)
@group(0) @binding(0) var tH: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> O: array<f32>;
@group(0) @binding(2) var<uniform> P: vec4i;
@compute @workgroup_size(16, 16) fn cs(@builtin(global_invocation_id) g: vec3u) {
  var m = 1e9;
  for (var y = 0; y < 8; y++) { for (var x = 0; x < 8; x++) { m = min(m, textureLoad(tH, P.xy + vec2i(g.xy) * 8 + vec2i(x, y), 0).r); } }
  O[g.y * 16u + g.x] = m;
}
