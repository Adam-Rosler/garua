#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "atmo_air.wgsl"
#include "clouds.wgsl"
/** sky luminance (nits) in direction v */
fn skyRadiance(v: vec3f, disk: bool, withClouds: bool) -> vec3f { let night = F.sunDir.w; var c = skyClear(v); let glow = F.skyLux.w * F.lampCol.rgb * (0.045 * exp(-max(v.y, 0.0) * 6.0) + 0.006); c += glow;
  if (F.misc.z > 0.02 && v.y > 0.0) { let q = v * 190.0; let ip = floor(q); let h = hash31(ip); if (h > 0.9965) { let f = length(fract(q) - 0.5); c += vec3f(0.9, 0.95, 1.1) * smoothstep(0.35, 0.0, f) * (h - 0.9965) * 60.0 * F.misc.z * smoothstep(0.02, 0.35, v.y) * (0.7 + 0.3 * sin(F.cam.w * 3.0 + h * 9000.0)); } }
  let mu = dot(v, F.sunDir.xyz); if (disk) { let ca = cos(F.sunLux.w); if (mu > ca) { let r = sqrt(1.0 - mu * mu) / sin(F.sunLux.w); let limb = 1.0 - 0.55 * (1.0 - sqrt(max(0.0, 1.0 - r * r))); if (night > 0.5) { c += vec3f(2600.0, 2500.0, 2300.0) * (0.55 + 0.45 * fbm(vec2f(dot(v, F.camR.xyz), v.y) * 420.0)) * limb; } else { c += F.sunLux.rgb / (PI * sq(F.sunLux.w)) * limb * 0.12; } } }
  if (withClouds) { let cl = clouds(v, F.sunDir.xyz, F.sunLux.rgb * 1.15, F.skyLux.rgb / PI * 1.25 + glow * 6.0); c = c * (1.0 - cl.a) + cl.rgb; } return c; }
#if ENV
@group(3) @binding(0) var oE: texture_storage_2d_array<rgba16float, write>;
struct EU { face: u32, rough: f32, size: f32, mip: f32 }
@group(3) @binding(1) var<uniform> U: EU;
@group(3) @binding(2) var iE: texture_cube<f32>;
@group(3) @binding(3) var<storage, read_write> OSH: array<vec4f>;
fn faceDir(f: u32, uv: vec2f) -> vec3f { let p = uv * 2.0 - 1.0; switch (f) { case 0u: { return normalize(vec3f(1.0, -p.y, -p.x)); } case 1u: { return normalize(vec3f(-1.0, -p.y, p.x)); } case 2u: { return normalize(vec3f(p.x, 1.0, p.y)); } case 3u: { return normalize(vec3f(p.x, -1.0, -p.y)); } case 4u: { return normalize(vec3f(p.x, -p.y, 1.0)); } default: { return normalize(vec3f(-p.x, -p.y, -1.0)); } } }
fn envRad(d: vec3f) -> vec3f { let up = skyRadiance(normalize(vec3f(d.x, abs(d.y) + 0.004, d.z)), false, true); if (d.y >= 0.0) { return up; } let g = (F.sunLux.rgb * sat(F.sunDir.y) * 0.55 + F.skyLux.rgb) * vec3f(0.20, 0.19, 0.17) / PI + F.lampCol.rgb * F.misc.w * 0.5; return mix(up * 0.5, g, sat(-d.y * 7.0)); }
@compute @workgroup_size(8, 8) fn capture(@builtin(global_invocation_id) g: vec3u) { let uv = (vec2f(g.xy) + 0.5) / U.size; textureStore(oE, g.xy, U.face, vec4f(envRad(faceDir(U.face, uv)) * 0.001, 1.0)); }
@compute @workgroup_size(8, 8) fn filterEnv(@builtin(global_invocation_id) g: vec3u) { let uv = (vec2f(g.xy) + 0.5) / U.size; let n = faceDir(U.face, uv); let b = basis(n); let a = U.rough * U.rough; var s = vec3f(0.0); var w = 0.0; for (var i = 0u; i < 72u; i++) { let u = vec2f((f32(i) + 0.5) / 72.0, fract(f32(i) * 0.61803398875 + 0.13)); let ct = sqrt((1.0 - u.x) / (1.0 + (a * a - 1.0) * u.x)); let st = sqrt(max(0.0, 1.0 - ct * ct)); let ph = u.y * TAU; let h = b * vec3f(cos(ph) * st, sin(ph) * st, ct); let l = reflect(-n, h); let nl = dot(n, l); if (nl > 0.0) { s += min(textureSampleLevel(iE, sLinC, l, 0.0).rgb, vec3f(400.0)) * nl; w += nl; } } textureStore(oE, g.xy, U.face, vec4f(s / max(w, 1e-4), 1.0)); }
@compute @workgroup_size(1) fn sh() { var c: array<vec3f, 9>; let N = 256.0; for (var i = 0.0; i < N; i += 1.0) { let y = 1.0 - 2.0 * (i + 0.5) / N; let r = sqrt(1.0 - y * y); let p = i * 2.39996323; let d = vec3f(cos(p) * r, y, sin(p) * r); let L = envRad(d) * 4.0 * PI / N; c[0] += L * 0.282095; c[1] += L * 0.488603 * d.z; c[2] += L * 0.488603 * d.y; c[3] += L * 0.488603 * d.x; c[4] += L * 1.092548 * d.x * d.z; c[5] += L * 1.092548 * d.z * d.y; c[6] += L * 0.315392 * (3.0 * d.y * d.y - 1.0); c[7] += L * 1.092548 * d.x * d.y; c[8] += L * 0.546274 * (d.x * d.x - d.z * d.z); } for (var i = 0; i < 9; i++) { OSH[i] = vec4f(c[i], 0.0); } }
#else
@group(3) @binding(0) var tDepth: texture_depth_2d;
@fragment fn fs(i: FSQ) -> @location(0) vec4f { if (textureLoad(tDepth, vec2i(i.pos.xy), 0) > 0.0) { discard; } let v = viewRay(i.uv); var c = airSky(v, skyRadiance(v, true, true)) * EX.cur; return vec4f(min(c, vec3f(60000.0)), 1.0); }
#endif
