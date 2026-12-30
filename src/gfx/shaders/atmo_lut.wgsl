#include "frame.wgsl"
#include "atmosphere.wgsl"
@group(1) @binding(0) var oT: texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var iT: texture_2d<f32>;
@group(1) @binding(2) var iM: texture_2d<f32>;
#if ATM
#include "atmo_struct.wgsl"
@group(1) @binding(3) var<uniform> A: Atm;
#endif
@compute @workgroup_size(8, 8) fn trans(@builtin(global_invocation_id) g: vec3u) { let d = vec2f(textureDimensions(oT)); let uv = (vec2f(g.xy) + 0.5) / d; let H = sqrt(RT * RT - RG * RG); let rho = H * uv.y; let r = sqrt(rho * rho + RG * RG); let dmin = RT - r; let dmax = rho + H; let dd = dmin + uv.x * (dmax - dmin); let mu = select((H * H - rho * rho - dd * dd) / (2.0 * r * dd), 1.0, dd == 0.0); let L = raySphere(r, clamp(mu, -1.0, 1.0), RT); var od = vec3f(0.0); let N = 40.0; for (var i = 0.0; i < N; i += 1.0) { let t = (i + 0.5) / N * L; let h = sqrt(r * r + t * t + 2.0 * r * mu * t) - RG; od += medium(max(h, 0.0)).ext * L / N; } textureStore(oT, g.xy, vec4f(exp(-od), 1.0)); }
fn T(r: f32, mu: f32) -> vec3f { return textureSampleLevel(iT, sLinC, transUV(r, mu), 0.0).rgb; }
/** soft shadow of the earth: share of the sun disc above the local horizon */
fn lit(r: f32, mu: f32) -> f32 { let h = -sqrt(max(0.0, 1.0 - sq(RG / max(r, RG)))); return smoothstep(-0.0047, 0.0047, mu - h); }
/** share of the aerosol extinction that takes light out of a ray of sight. By day the bright thing is the sun and all of it counts; at dusk it is the broad glow over the horizon, and what aerosol scatters forward out of one ray comes back from its neighbours (delta scaling, g² of the scattered light) */
fn seen(sunY: f32) -> f32 { return mix(1.0, 0.42, smoothstep(0.035, -0.035, sunY)); }
fn scatter(r0: f32, v: vec3f, sun: vec3f, N: f32, ms: bool, iso: bool) -> array<vec3f, 2> { let o = vec3f(0.0, r0, 0.0); let mu = v.y; let tg = raySphere(r0, mu, RG); let ground = mu < 0.0 && r0 * r0 * (mu * mu - 1.0) + RG * RG >= 0.0 && tg > 0.0; let L = select(raySphere(r0, mu, RT), tg, ground); var th = vec3f(1.0); var lum_ = vec3f(0.0); var fms = vec3f(0.0); let c = dot(v, sun); let pR = 3.0 / (16.0 * PI) * (1.0 + c * c); let g = 0.80; let kk = 3.0 / (8.0 * PI) * (1.0 - g * g) / (2.0 + g * g); let pM = kk * (1.0 + c * c) / pow(max(1e-4, 1.0 + g * g - 2.0 * g * c), 1.5); let kv = select(1.0, seen(sun.y), ms);
  for (var i = 0.0; i < N; i += 1.0) { let tn = sq((i + 0.6) / N) * L; let dt = sq((i + 1.0) / N) * L - sq(i / N) * L; let p = o + v * tn; let r = length(p); let h = r - RG; let m = medium(max(h, 0.0)); let ext = m.ext - m.sM * ((1.0 - kv) / 0.93); let st = exp(-ext * dt); let ms_ = dot(p, sun) / r; var S = vec3f(0.0); let ts = T(r, ms_) * lit(r, ms_); if (iso) { S = (m.sR + m.sM) * ts / (4.0 * PI); let f = (m.sR + m.sM); fms += th * (f - f * st) / m.ext; } else { S = ts * (m.sR * pR + m.sM * pM); if (ms) { let q = textureSampleLevel(iM, sLinC, vec2f(ms_ * 0.5 + 0.5, sat(h / (RT - RG))), 0.0).rgb; S += q * (m.sR + m.sM * kv); } } lum_ += th * (S - S * st) / ext; th *= st; }
  if (ground && iso) { let p = o + v * L; let n = normalize(p); let nl = sat(dot(n, sun)); lum_ += th * T(RG, dot(n, sun)) * nl * 0.12 / PI; } return array<vec3f, 2>(lum_, fms); }
@compute @workgroup_size(8, 8) fn multi(@builtin(global_invocation_id) g: vec3u) { let d = vec2f(textureDimensions(oT)); let uv = (vec2f(g.xy) + 0.5) / d; let mu = uv.x * 2.0 - 1.0; let sun = vec3f(sqrt(max(0.0, 1.0 - mu * mu)), mu, 0.0); let r = RG + max(uv.y, 0.005) * (RT - RG); var L = vec3f(0.0); var f = vec3f(0.0); for (var i = 0; i < 8; i++) { for (var j = 0; j < 8; j++) { let th = (f32(i) + 0.5) / 8.0 * TAU; let c = 1.0 - 2.0 * (f32(j) + 0.5) / 8.0; let s = sqrt(1.0 - c * c); let q = scatter(r, vec3f(cos(th) * s, c, sin(th) * s), sun, 16.0, false, true); L += q[0] / 64.0; f += q[1] / 64.0; } } textureStore(oT, g.xy, vec4f(L / (1.0 - f), 1.0)); }
@compute @workgroup_size(8, 8) fn sky(@builtin(global_invocation_id) g: vec3u) { let moon = g.y >= 96u;
#if ATM
  let y = select(A.sun.y, A.moon.y, moon); let on = select(y > -0.36, y > -0.12 && A.star2.w > 0.0, moon);
#else
  let y = F.sunDir.y; let on = moon == (F.sunDir.w > 0.5);
#endif
  if (!on) { textureStore(oT, g.xy, vec4f(0.0, 0.0, 0.0, 1.0)); return; } let u = f32(g.x) / 191.0; let t = select(f32(g.y) / 95.0, f32(g.y - 96u) / 47.0, moon); let az = u * u * PI; let lat = t * t * PI * 0.5; let sun = vec3f(sqrt(max(0.0, 1.0 - y * y)), y, 0.0); let v = vec3f(cos(lat) * cos(az), sin(lat), cos(lat) * sin(az)); let r = RG + max(F.cam.y, 2.0) * 0.001; let q = scatter(r, v, sun, select(30.0, 14.0, moon), true, false); textureStore(oT, g.xy, vec4f(q[0] * select(vec3f(1.0), MOONC, moon), 1.0)); }
