// mean illuminance (lux) of the fixed lamps in a coarse grid around the camera; light that bounces off streets and façades at night
#include "frame.wgsl"
#include "citytrace.wgsl"
#include "lampbeam.wgsl"
struct Light { pos: vec3f, range: f32, color: vec3f, kind: u32, dir: vec3f, cosO: f32, cosI: f32, radius: f32, box: u32, seed: f32 }
@group(2) @binding(0) var<storage, read> L: array<Light>;
@group(2) @binding(1) var oT: texture_storage_3d<rgba16float, write>;
struct U { o: vec3f, cell: f32, n: f32, a: f32, b: f32, c: f32 }
@group(2) @binding(2) var<uniform> P: U;
@compute @workgroup_size(4, 4, 4) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let p = P.o + (vec3f(g) + 0.5) * P.cell; var e = vec3f(0.0);
  for (var i = 0u; i < u32(P.n); i++) { let l = L[i]; let d = l.pos - p; let q = dot(d, d); if (q > l.range * l.range) { continue; } let r = sqrt(q); var a = sq(sat(1.0 - sq(q / (l.range * l.range)))) / max(q, 6.0); if ((l.kind & 1u) != 0u) { a *= spotBeam(l.kind, -d / max(r, 1e-3), l.dir, l.cosO - 0.12, l.cosI); } if (a <= 0.0) { continue; }
    var vis = 1.0; for (var s = 1; s < 5; s++) { let c = p + d * (f32(s) / 5.0); if (c.y < cityTop(c.xz) - 0.3) { vis = 0.0; } } e += l.color * a * vis; }
  textureStore(oT, g, vec4f(e * 0.5, 1.0));
}
