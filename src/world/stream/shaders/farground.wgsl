// Ground of the whole district, always resident. Tiles that are present in full detail are left out; while a tile fades in or out both versions share the pixels through the same dither.
#include "frame.wgsl"
#include "scene.wgsl"
#include "vertex.wgsl"
#include "material.wgsl"
#include "world_out.wgsl"
@group(2) @binding(0) var<storage, read> TF: array<f32>;             // per tile: share covered by the detailed tile
@group(2) @binding(1) var<storage, read> MT: array<u32>;             // material ids
@group(2) @binding(2) var<storage, read> CO: array<vec4f>;           // chunk origins: x, z, height step, lowest height
@vertex fn vsFar(@builtin(instance_index) ci: u32, @location(0) q: vec4u, @location(1) nn: vec2f, @location(2) at: vec4f, @location(3) mi: vec2u) -> VOut {
  var o: VOut; let c = CO[ci]; let f = TF[q.w]; let w = vec3f(c.x + f32(q.x) / 63.0, f32(q.z) * c.z + c.w, c.y + f32(q.y) / 63.0); let rel = w - F.cam.xyz; var n = vec3f(nn.x, 1.0 - abs(nn.x) - abs(nn.y), nn.y); if (n.y < 0.0) { let s = select(vec2f(-1.0), vec2f(1.0), n.xz >= vec2f(0.0)); n = vec3f((1.0 - abs(nn.y)) * s.x, n.y, (1.0 - abs(nn.x)) * s.y); }
  o.rel = rel; o.n = normalize(n); o.uv = w.xz; o.col = at; o.light = vec4f(0.0, 0.0, 1.0, f32(mi.y) / 255.0); o.cur = clipNow(rel); o.prev = clipPrev(rel); o.lpos = vec3f(f, 0.0, 0.0); o.mat = MT[mi.x]; o.inst = MT[63]; o.pos = select(F.viewProj * vec4f(rel, 1.0), vec4f(0.0, 0.0, -1.0, 1.0), f >= 0.999); return o; }
@fragment fn fsFar(i: VOut, @builtin(front_facing) front: bool) -> GOut {
  if (i.lpos.x > 0.0 && ign(i.pos.xy) <= i.lpos.x) { discard; } let s = evalMaterial(i, front, i.pos.xy); return packW(s.albedo, s.ao, s.n, s.rough, s.metal, s.shade, 0u, s.p1, s.sky, i.cur, i.prev, s.emissive, i.pos.xy); }
