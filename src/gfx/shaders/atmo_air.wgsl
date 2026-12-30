// The air between the camera and things: humid marine haze (exponential layer over the sea) + Rayleigh/Mie of the big atmosphere.
// Needs frame.wgsl and the light group (tTrans, tSkyV) of lights.wgsl. Reads only the frame uniform, so any pass may call it.
#include "atmosphere.wgsl"
fn bodyOther() -> vec3f { return octDec(F.spare.xy); }
fn bodySun() -> vec3f { return select(F.sunDir.xyz, bodyOther(), F.sunDir.w > 0.5); }
fn bodyMoon() -> vec3f { return select(bodyOther(), F.sunDir.xyz, F.sunDir.w > 0.5); }
fn skyLut(v: vec3f) -> vec3f { var c = vec3f(0.0); if (F.misc.z < 1.0) { c += textureSampleLevel(tSkyV, sLinC, skyUV(v, bodySun()), 0.0).rgb * SUNE; } if (F.misc.z > 0.0) { c += textureSampleLevel(tSkyV, sLinC, skyUVm(v, bodyMoon()), 0.0).rgb * max(F.spare.w, 0.02) + vec3f(0.9, 1.1, 1.5) * 1.6e-4 * F.misc.z; } return c; }
/** luminance (nits) of the cloudless sky: scattered light of sun and moon. Near the horizon aerosol scatters the glow above it forward once more, which the LUT (single + isotropic multiple scattering) misses */
fn skyClear(v: vec3f) -> vec3f { let c = skyLut(v); let k = 0.42 * exp(-max(v.y, 0.0) * 17.0); if (k < 0.01) { return c; } return max(c, mix(c, skyLut(normalize(vec3f(v.x, max(v.y, 0.0) + 0.105, v.z))), k)); }
/** 1 over the lit city, 0 out at sea */
fn cityShare(p: vec2f) -> f32 { return smoothstep(-500.0, 500.0, (p.x + 700.0) * 0.74 - (p.y - 1030.0) * 0.67); }
const HTINT = vec3f(0.91, 1.0, 1.13);
/** colour of the haze extinction: small droplets of clear days scatter blue more, grown ones under a closed deck are neutral */
fn htint() -> vec3f { return mix(vec3f(1.0, 1.0, 1.01), HTINT, F.spare.z); }
fn airBeta() -> vec3f { return (RAY * 0.98 + MIE * (0.94 * max(F.fogCol.w, 0.2))) * 0.001; }
/** optical depth of the haze layer along d metres from height y0 with slope vy */
fn hazeOD(y0: f32, vy: f32, d: f32) -> f32 { let k = F.fog.y; let b = F.fog.x * exp(-max(y0, 0.0) * k); let s = max(vy, -max(y0, 0.0) / max(d, 1.0)); let x = s * d * k; return (b * select((1.0 - exp(-x)) / (s * k), d * (1.0 - 0.5 * x), abs(x) < 0.02) + F.fog.z * d); }
/** … to space, for a round earth (also for rays that dip towards the horizon from a height) */
fn hazeSky(y0: f32, vy: f32) -> f32 { let k = F.fog.y; let c = sqrt(1.0e-7 / k); let b = F.fog.x * exp(-max(y0, 0.0) * k); let up = b / (k * (abs(vy) + c)); if (vy >= 0.0) { return up + F.fog.z * 300.0; } let yt = max(y0 - 3.18e6 * vy * vy, 0.0); return 2.0 * F.fog.x * exp(-yt * k) / (k * c) - up + F.fog.z * 300.0; }
// ---- light scattered towards the camera per unit of optical depth (nits)
/** mean radiance of the whole sky */
fn srcIso() -> vec3f { return (F.skyLux.rgb * mix(1.34, 1.10, F.spare.z) + F.sunLux.rgb * max(F.sunDir.y, 0.0) * 0.10) * (0.96 / TAU); }
fn flat3(v: vec3f) -> vec3f { return normalize(vec3f(v.x, 0.0, v.z) + vec3f(1e-5, 0.0, 0.0)); }
/** thin blue air */
fn srcAir(v: vec3f, iso: vec3f) -> vec3f { return mix(iso, skyClear(flat3(v)), F.spare.z); }
/** sky light in the haze */
fn srcHaze(v: vec3f, iso: vec3f) -> vec3f { return iso * 0.5 + 0.5 * mix(iso, skyClear(normalize(flat3(v) + vec3f(0.0, 0.17, 0.0))), F.spare.z); }
/** share of sun or moon light the haze sends towards the camera, c = cosine between view ray and light */
fn hazePhase(c: f32) -> f32 { return mix(hg(c, F.fog.w), 0.0796, 0.35) * 0.93; }
/** street lights reflected by the ground into the air above the city */
fn srcCity(p: vec2f) -> vec3f { return F.lampCol.rgb * F.skyLux.w * 0.022 * cityShare(p); }
/** light scattered towards the camera by dense air in direction v (nits). far = horizontal reach, picks the share of city light */
fn airSource(v: vec3f, reach: f32) -> vec3f { let iso = srcIso(); let j = F.sunLux.rgb * hazePhase(dot(v, F.sunDir.xyz)) + srcHaze(v, iso); let br = airBeta(); let w = br / (br + F.fog.x * exp(-F.fog.y * clamp(F.cam.y, 0.0, 60.0)) * htint());
  var o = mix(j, srcAir(v, iso), w); if (F.misc.w > 0.0) { o += srcCity(F.cam.xz + v.xz * min(reach, 1600.0) * 0.5); } return o; }
fn airT(rel: vec3f, d: f32) -> vec3f { return exp(-(hazeOD(F.cam.y, rel.y / max(d, 1e-3), d) * htint() + airBeta() * d * exp(-max(F.cam.y + rel.y * 0.5, 0.0) * 5.6e-4))); }
/** share of the way to d metres that runs through open air: all of it from the street; from inside a room (F.debug.w = env.indoors) nothing within the largest hall, all of it for what is seen far off through a door or window */
fn openAir(d: f32) -> f32 { return mix(1.0, smoothstep(30.0, 160.0, d), F.debug.w); }
/** col (pre-exposed) of something at rel seen through the air */
fn air(rel: vec3f, col: vec3f) -> vec3f {
  let d = length(rel);
  // Match the volumetric pass in enclosed rooms. The sky can brighten
  // distant haze seen through a window, while the air indoors stays clear.
  let outside = openAir(d);
  let T = mix(vec3f(1.0), airT(rel, d), outside);
  return col * T + airSource(rel / max(d, 1e-3), d) * (1.0 - T) * EX.cur;
}
/** same for the part of the way beyond d0 metres (the froxel volume covers the first part) */
fn airFar(rel: vec3f, col: vec3f, d0: f32) -> vec3f { let d = length(rel); if (d <= d0) { return col; } let v = rel / d; let T = airT(rel, d) / max(airT(v * d0, d0), vec3f(1e-5)); return col * T + airSource(v, d) * (1.0 - T) * EX.cur; }
/** only the thin blue air of the first d metres in direction v; the haze of that stretch is in the froxel volume */
fn airThin(v: vec3f, d: f32, col: vec3f) -> vec3f { if (d < 20.0) { return col; } let T = exp(-airBeta() * d * smoothstep(20.0, 70.0, d) * openAir(d) * exp(-max(F.cam.y + v.y * d * 0.5, 0.0) * 5.6e-4)); return col * T + srcAir(v, srcIso()) * (1.0 - T) * EX.cur; }
/** col (nits) of the sky seen through the haze layer; d0 = metres that the froxel volume covers already */
fn airSkyFrom(v: vec3f, col: vec3f, d0: f32) -> vec3f { var od = hazeSky(F.cam.y, v.y); if (d0 > 0.0) { od = max(od - hazeOD(F.cam.y, v.y, d0), 0.0); } let T = exp(-od * htint()); return col * T + airSource(v, 3000.0) * (1.0 - T); }
fn airSky(v: vec3f, col: vec3f) -> vec3f { return airSkyFrom(v, col, 0.0); }
