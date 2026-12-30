// Street lamps, windows and beacons too far away for real geometry: one soft point each, with the right amount of light.
#include "frame.wgsl"
#include "world_out.wgsl"
@group(1) @binding(0) var<storage, read> P: array<f32>;                // x y z class (+ share of blue; + 8 = a lamp of the district, strength in candela towards the horizon; 12 = its globe shines everywhere) strength
struct V { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec3f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let o0 = ii * 5u; let k = P[o0 + 3u]; let near = k >= 8.0; let cls = u32(k) & 7u; var rel = vec3f(P[o0], P[o0 + 1u], P[o0 + 2u]) - F.cam.xyz; let d = length(rel); rel *= max(1.0 - 0.7 / d, 0.1); var o: V; let c = F.viewProj * vec4f(rel, 1.0);
  let h = hash21(vec2f(f32(ii & 1023u), f32(ii >> 10u))); var cd = P[o0 + 4u] * select(120.0, 1.0, near); var col = vec3f(1.0, 0.80, 0.55); let b = fract(k); if (b > 0.005) { col = vec3f(1.0, min(1.0, 0.456 + 0.6 * b), b); } if (cls == 1u) { col = vec3f(1.0, 0.55, 0.20); cd *= 1.4; } if (cls == 2u) { col = vec3f(0.90, 0.95, 1.0); cd *= 0.75; } if (cls == 3u) { col = vec3f(1.0, 0.05, 0.03); cd = 1300.0 * smoothstep(0.35, 0.5, abs(fract(F.cam.w * 0.62 + h * 0.2) - 0.5)); }
  var a = F.misc.w; if (cls == 3u) { a = smoothstep(0.0, 0.3, F.misc.w); } if (near) { a *= smoothstep(70.0, 190.0, d); if (cls != 4u) { cd *= mix(1.0, 0.10, smoothstep(0.02, 0.20, -rel.y / d)); } } else if (cls != 3u) { // between houses: along the horizon only one lamp in seven can be seen, from above and on slopes that face us all of them
    let up = rel.y / d; let seen = mix(0.14, 1.0, smoothstep(0.02, 0.36, abs(up))) + select(0.0, 0.2, up > 0.0); let h2 = hash21(vec2f(f32(ii >> 7u), f32(ii & 127u) + 0.5)); a *= smoothstep(-0.05, 0.05, seen - h2); } cd *= mix(0.7, 1.3, h);
  let px = 2.0 * F.camU.w * F.res.w; let phys = 0.16 / d / px; let r = clamp(phys, 0.75, 4.0); let L = min(cd * a / (d * d) / (r * r * px * px * 1.05) * EX.cur, 30.0); /* brighter than white only means a wider glow, not a bigger disc */ let q = vec2f(select(-1.0, 3.0, vi == 1u), select(-1.0, 3.0, vi == 2u)); o.q = q * 2.2; o.c = col * airThrough(rel) * L;
  if (a <= 0.001 || max(o.c.r, o.c.b) < 0.0015) { o.pos = vec4f(0.0, 0.0, -1.0, 1.0); return o; } o.pos = vec4f(c.xy + q * 2.2 * r * 2.0 * F.res.zw * c.w, c.z, c.w); return o; }
@fragment fn fs(i: V) -> @location(0) vec4f { let r2 = dot(i.q, i.q); if (r2 > 4.84) { discard; } return vec4f(min(i.c * exp(-r2 * 1.0), vec3f(4000.0)), 0.0); }
