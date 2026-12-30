// top-down picture of the chunks for the city height map: colour of the top surface and mean colour of the vertical faces
#include "frame.wgsl"
#include "scene.wgsl"
struct PassU { vp: mat4x4f, info: vec4f }
@group(2) @binding(0) var<uniform> PU: PassU;
struct VO { @builtin(position) pos: vec4f, @location(0) col: vec3f, @location(1) @interpolate(flat) mat: u32, @location(2) @interpolate(flat) tint: u32, @location(3) @interpolate(flat) wall: vec3f }
#if INSTVB
struct VIn { @location(7) iid: u32, @location(0) q: vec4u, @location(3) col: vec4f }
#else
struct VIn { @builtin(instance_index) iid: u32, @location(0) q: vec4u, @location(3) col: vec4f }
#endif
@vertex fn vs(v: VIn) -> VO {
  let I = instances[v.iid]; let q = v.q; let col = v.col; let M = models[I.model];
  let p = vec4f(M.mn + vec3f(q.xyz) / 65535.0 * M.ext, 1.0);
  let rel = vec3f(dot(I.r0, p), dot(I.r1, p), dot(I.r2, p)) - F.cam.xyz;
  var o: VO;
  o.pos = PU.vp * vec4f(rel, 1.0); o.col = col.rgb; o.mat = q.w; o.tint = I.tint; o.wall = M.dist.rgb;
  return o;
}
struct FO { @location(0) top: vec4f, @location(1) wall: vec4f }
@fragment fn fs(i: VO) -> FO {
  let M = materials[i.mat]; let t = unpack4x8unorm(i.tint).rgb;
  var c = M.base.rgb * M.avg;
  if ((M.flags & 15u) == SH_WINDOW || (M.flags & 15u) == SH_GLASS) { c = vec3f(0.06); } else { c *= i.col * i.col; if ((M.flags & MF_TINT) != 0u) { c *= t * t; } }
  return FO(vec4f(sqrt(clamp(c, vec3f(0.0), vec3f(1.0))), 1.0), vec4f(sqrt(clamp(i.wall, vec3f(0.0), vec3f(1.0))), 1.0));
}
