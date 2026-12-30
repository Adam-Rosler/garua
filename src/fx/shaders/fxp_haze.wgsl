#include "frame.wgsl"
#include "fxp_common.wgsl"
// refraction by hot air and shock fronts: sprites write screen offsets into a small buffer, the resolve pass bends the picture
#if DRAW
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read> P: array<Part>;
@group(1) @binding(2) var<storage, read> LY: array<Layer>;
@group(1) @binding(3) var<storage, read> VI: array<u32>;
@group(1) @binding(4) var gD: texture_depth_2d;
struct HO { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) k: vec4f, @location(2) w: vec3f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> HO { let p = P[VI[U.visBase.w + ii]]; let L = LY[p.layer & 1023u]; let rel = p.pos - F.cam.xyz; let M = sprAxes(p, L.flags, rel); let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0; let s = curSize(p, L.grow); let w = rel + (M[0] * q.x * L.grow.z + M[1] * q.y) * s; var o: HO; o.pos = F.viewProjNJ * vec4f(w, 1.0); o.q = q; let z = max(o.pos.w, 0.1); o.k = vec4f(envl(p, L.fade) * L.fade.z, z, L.look.x, s / z); o.w = w + F.cam.xyz + vec3f(0.0, -F.cam.w * 1.4, 0.0); return o; }
@fragment fn fs(i: HO) -> @location(0) vec4f { let zs = linDepth(textureLoad(gD, vec2i(i.pos.xy * ${DIV}.0 * F.out.zw * F.res.xy), 0)); let r = length(i.q); if (r > 1.0) { discard; } let soft = sat((zs - i.k.y) * 1.2); if (soft <= 0.0) { discard; } if (i.k.z > 0.5) { let f = (r - 0.82) / 0.13; let g = -f * exp(-f * f); return vec4f(normalize(i.q + 1e-5) * vec2f(1.0, -1.0) * g * i.k.x * i.k.w * 0.55 * soft, 0.0, 0.0); }
  // hot air bends a ray by a thousandth or two (radians); the picture moves by that angle times the share of the way that lies behind the hot air
  let e = sq(1.0 - r * r) * i.k.x * soft * (1.0 - i.k.y / max(zs, i.k.y + 0.01)); let p = i.w * 4.4; let n = vec2f(vnoise3(p) - vnoise3(p + 7.3), vnoise3(p + 3.1) - vnoise3(p + 11.7)) + 0.6 * vec2f(vnoise3(p * 2.7 + 1.0) - vnoise3(p * 2.7 + 5.0), vnoise3(p * 2.7 + 9.0) - vnoise3(p * 2.7 + 13.0)); return vec4f(n * e * 0.0036 * U.misc.y * F.res.zw, 0.0, 0.0); }
#else
@group(1) @binding(0) var tC: texture_2d<f32>;
@group(1) @binding(1) var tH: texture_2d<f32>;
@fragment fn fs(i: FSQ) -> @location(0) vec4f { let o = textureSampleLevel(tH, sLinC, i.uv, 0.0).xy; return textureSampleLevel(tC, sLinC, i.uv + o, 0.0); }
#endif
