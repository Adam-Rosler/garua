#if BAKE
@group(0) @binding(0) var<storage, read> Q: array<vec4f>;            // aim point x, height above the street + 1000 × percent of blue, z, candela (negative: a globe that shines to all sides)
struct B { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) l: vec3f }
@vertex fn vsBake(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> B { let L = Q[ii]; let c = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0))[vi]; var o: B; o.q = c * 40.0; let bl = floor(L.y * 0.001 + 0.05); o.l = vec3f(L.y - bl * 1000.0, L.w, bl * 0.01); let p = (L.xz + o.q - vec2f(-3712.0, -2688.0)) / vec2f(7424.0, 5376.0); o.pos = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); return o; }
@fragment fn fsBake(i: B) -> @location(0) vec4f { let h = max(i.l.x, 2.5); let d2 = dot(i.q, i.q) + h * h; let c = h / sqrt(d2); let e = abs(i.l.y) * c / d2; let edge = smoothstep(1.0, 0.7, dot(i.q, i.q) / 1600.0); if (i.l.y < 0.0) { return vec4f(e * edge, e * edge * i.l.z, 0.0, 0.0); } let v = e * edge * 1.7 * min(0.354 / (c * c * c), 1.0) * smoothstep(0.15, 0.38, c); return vec4f(v, v * i.l.z, 0.0, 0.0); } // beam of src/gfx/shaders/lampbeam.wgsl
#else
// Light of the street lamps beyond the reach of the real lights: every lit pixel looks up the illuminance map of the district.
#include "frame.wgsl"
#include "world_out.wgsl"
struct U { org: vec2f, inv: vec2f, d0: f32, d1: f32, cuts: f32, b: f32, cut: array<vec4f, 4> /* x, z, dark from … to (m) */ }
@group(1) @binding(0) var gA: texture_2d<f32>;
@group(1) @binding(1) var gN: texture_2d<f32>;
@group(1) @binding(2) var tL: texture_2d<f32>;
@group(1) @binding(3) var tH: texture_2d<f32>;
@group(1) @binding(4) var gD: texture_depth_2d;
@group(1) @binding(5) var<uniform> C: U;
@group(1) @binding(6) var sL: sampler;
@vertex fn vs(@builtin(vertex_index) vi: u32) -> FSQ { var o: FSQ; let p = vec2f(select(-1.0, 3.0, vi == 1u), select(-1.0, 3.0, vi == 2u)); o.pos = vec4f(p, 0.5, 1.0); o.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); return o; }
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let q = vec2i(i.pos.xy); let d = textureLoad(gD, q, 0); if (d <= 0.0) { discard; } let rel = relFromDepth(i.uv, d); let dist = length(rel); let w = smoothstep(C.d0, C.d1, dist); if (w <= 0.0) { discard; } let p = rel + F.cam.xyz; let uv = (p.xz - C.org) * C.inv; if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { discard; }
  for (var k = 0u; k < u32(C.cuts); k++) { let c = C.cut[k]; let r = distance(p.xz, c.xy); if (r >= c.z && r < c.w) { discard; } } let n = octDec(textureLoad(gN, q, 0).xy); let a = textureLoad(gA, q, 0); let h = p.y - textureSampleLevel(tH, sL, uv, 0.0).r; let off = n.xz * 3.0 * C.inv; let m = textureSampleLevel(tL, sL, uv + off * (1.0 - abs(n.y)), 0.0).rg; var e = m.r; e *= smoothstep(11.0, 4.0, h) * mix(0.42, 1.0, sat(n.y)) * sat(1.0 + min(n.y, 0.0));
  let b = m.g / max(m.r, 1e-4); let col = vec3f(1.0, min(1.0, 0.456 + 0.6 * b), b); return vec4f(a.rgb * a.a / PI * e * col / lum(col) * F.misc.w * w * airThrough(rel) * EX.cur, 0.0); }
#endif
