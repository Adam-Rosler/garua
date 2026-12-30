// Bright stars from Wikidata (CC0) as small Gaussian points; brightness in lux spread over the sprite, dimmed by air, haze and clouds
#include "frame.wgsl"
#include "atmosphere.wgsl"
#include "atmo_struct.wgsl"
@group(1) @binding(0) var<uniform> A: Atm;
@group(1) @binding(1) var<storage, read> S: array<vec4f>; // xyz J2000 direction, w = magnitude + 2 + 16 * round((B-V + 0.5) * 32)
@group(1) @binding(2) var tDome: texture_2d<f32>;
@group(1) @binding(3) var tTr: texture_2d<f32>;
@group(1) @binding(4) var tDepth: texture_depth_2d;
struct SV { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec3f }
@vertex fn vs(@builtin(vertex_index) k: u32, @builtin(instance_index) i: u32) -> SV { var o: SV; let s = S[i]; let v = vec3f(dot(A.star0.xyz, s.xyz), dot(A.star1.xyz, s.xyz), dot(A.star2.xyz, s.xyz)); let mg = s.w % 16.0 - 2.0; let bv = floor(s.w / 16.0) / 32.0 - 0.5; o.pos = vec4f(0.0, 0.0, -1.0, 1.0); let cp = F.viewProj * vec4f(v, 0.0); if (v.y < 0.01 || cp.w <= 0.0 || abs(cp.x) > cp.w * 1.05 || abs(cp.y) > cp.w * 1.05) { return o; }
  let e = asin(v.y) / (PI * 0.5); let du = vec2f(fract(atan2(v.z, v.x) / TAU + 1.0), (sqrt(0.1225 + 2.6 * e) - 0.35) / 1.3); let a = textureSampleLevel(tDome, sLinR, du, 0.0).a; let kh = F.fog.y; let T = textureSampleLevel(tTr, sLinC, transUV(RG + 0.05, v.y), 0.0).rgb * exp(-F.fog.x / (kh * (v.y + sqrt(1.0e-7 / kh)))) * a; let px = 2.0 * F.camU.w * F.res.w; let sg = 0.72; let om = TAU * sq(sg * px); let tw = 1.0 + 0.32 * (1.0 - v.y) * sin(A.star1.w * (9.0 + 5.0 * fract(s.x * 91.7)) + s.y * 311.0) * sin(A.star1.w * 3.7 + s.z * 97.0);
  let col = mix(vec3f(0.72, 0.82, 1.15), vec3f(1.18, 0.95, 0.66), smoothstep(-0.25, 1.35, bv)); let L = 2.54e-6 * pow(10.0, -0.4 * mg) / om * 1.6; o.c = col * T * L * tw * A.star2.w * EX.cur; if (max(o.c.r, o.c.g) < 0.0015) { return o; } let q = vec2f(f32(k & 1u), f32((k >> 1u) & 1u)) * 2.0 - 1.0; o.q = q * 3.0; o.pos = vec4f(cp.xy / cp.w + q * 3.0 * sg * 2.0 * F.res.zw, 0.5, 1.0); return o; }
@fragment fn fs(i: SV) -> @location(0) vec4f { if (textureLoad(tDepth, vec2i(i.pos.xy), 0) > 0.0) { discard; } return vec4f(min(i.c * exp(-0.5 * dot(i.q, i.q)), vec3f(60.0)), 0.0); }
