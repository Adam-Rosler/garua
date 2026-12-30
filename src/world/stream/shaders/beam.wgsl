// Turning beams of a lighthouse: light scattered by the haze along the axis of a narrow cone, and the flash when a beam looks at the camera.
#include "frame.wgsl"
#include "world_out.wgsl"
struct Beam { p: vec4f /* lens, half angle */, d: vec4f /* direction, reach */, c: vec4f /* colour, candela */ }
@group(1) @binding(0) var<uniform> B: array<Beam, 8>;
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f /* across −1…1, metres along */, @location(1) rel: vec3f, @location(2) @interpolate(flat) id: u32 }
const SEG = 48u;
#if FLASH
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let b = B[ii]; var rel = b.p.xyz - F.cam.xyz; let q = vec2f(select(-1.0, 3.0, vi == 1u), select(-1.0, 3.0, vi == 2u)); let d = length(rel); rel *= max(1.0 - 1.2 / d, 0.2); let c = F.viewProj * vec4f(rel, 1.0); let px = 2.0 * F.camU.w * F.res.w; let r = clamp(0.55 / d / px, 1.4, 60.0); var o: V; o.pos = vec4f(c.xy + q * r * 2.0 * F.res.zw * c.w, c.z, c.w); o.q = q; o.rel = rel; o.id = ii; return o; }
@fragment fn fs(i: V) -> @location(0) vec4f {
  let b = B[i.id]; let r2 = dot(i.q, i.q); if (r2 > 1.0) { discard; } let d = length(i.rel); let a = acos(clamp(dot(b.d.xyz, -i.rel / d), -1.0, 1.0)) / b.p.w; let cd = b.c.w * exp(-a * a * 1.4); let px = 2.0 * F.camU.w * F.res.w; let r = clamp(0.55 / d / px, 1.4, 60.0) * px * d; let L = cd / (3.1416 * r * r * 0.5); return vec4f(min(b.c.rgb * airThrough(i.rel) * L * (1.0 - r2) * EX.cur, vec3f(6000.0)), 0.0); }
#else
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let b = B[ii]; let k = vi / 6u; let u = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u))[vi % 6u]; let t = f32(k + u.x) / f32(SEG); let s = 0.6 + b.d.w * t * t; let P = b.p.xyz + b.d.xyz * s - F.cam.xyz; let R = 0.35 + s * tan(b.p.w) * 1.25; let v = P / max(length(P), 0.01); var x = cross(b.d.xyz, v); let l = length(x); x = select(vec3f(0.0, 1.0, 0.0), x / l, l > 1e-3); let y = cross(v, x);
  let e = f32(u.y) * 2.0 - 1.0; let rel = P + x * R * e + y * 0.0; var o: V; o.pos = F.viewProj * vec4f(rel, 1.0); o.q = vec2f(e, s); o.rel = rel; o.id = ii; return o; }
@fragment fn fs(i: V) -> @location(0) vec4f {
  let b = B[i.id]; let s = max(i.q.y, 0.6); let R = 0.35 + s * tan(b.p.w) * 1.25; let d = length(i.rel); let v = i.rel / max(d, 0.01); let c = dot(b.d.xyz, -v); let sn = max(sqrt(max(1.0 - c * c, 0.0)), 0.06);
  // half width of the cone at this height times two, the longer the flatter the view; what the haze sends to the eye out of the light that arrives there
  let e2 = i.q.x * i.q.x; let path = 2.0 * R * sqrt(max(1.0 - e2, 0.0)) / sn; let lux = b.c.w / (s * s + 0.4) * exp(-e2 * 2.2); let g = 0.72; let ph = (1.0 - g * g) / (12.566 * pow(1.0 + g * g + 2.0 * g * -c, 1.5)) * 0.8 + 0.2 / 12.566; let sc = F.fog.x * exp(-max(F.cam.y + i.rel.y, 0.0) * F.fog.y) + F.fog.z + 1.4e-5;
  let fade = smoothstep(1.0, 0.75, s / b.d.w) * smoothstep(0.5, 6.0, d); return vec4f(b.c.rgb * lux * sc * ph * path * exp(-s * sc) * airThrough(i.rel) * fade * EX.cur, 0.0); }
#endif
