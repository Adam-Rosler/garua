// The camera is in the sea: everything that is seen through water, per pixel, so that the water line crosses the lens. Runs after haze, before the surface is drawn; reads the lit scene without haze.
#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "atmo_air.wgsl"
#include "atmo_fog.wgsl"
#include "atmo_sea.wgsl"
#include "atmo_watercom.wgsl"
/** height of the drawn surface above the point q */
#if SEA16
fn surfaceY(q: vec2f) -> f32 { return S.view.x; }
#else
fn surfaceY(q: vec2f) -> f32 { if (S.view.w > 0.5) { return S.view.x; } let w = swellAt(q, 0.0); var o = seaDisp(q, w, 0.25, false); for (var i = 0; i < 2; i++) { o = seaDisp(q - o.xz, w, 0.25, false); } return o.y; }
#endif
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let ray = viewRay(i.uv); let eye = F.cam.xyz + ray * (F.camF.w * 1.02 / max(dot(ray, F.camF.xyz), 0.2)); let lv = surfaceY(eye.xz); let gap = lv - eye.y; if (gap < -0.0015) { discard; }
  let z = textureLoad(tDepthC, vec2i(i.pos.xy), 0).r; let L = F.sunDir.xyz; let cl = cloudShadow(F.cam.xyz); let Es = F.sunLux.rgb * cl; let Ek = shIrr(vec3f(0.0, 1.0, 0.0)); let C = seaPlace(F.cam.xz); var K = seaK(C.x); var tint = seaTint(C.y, C.x, C.z); if (S.view.w > 0.5) { K = vec3f(0.34, 0.055, 0.040); tint = vec3f(0.006, 0.050, 0.070); } let bn = blue(i.pos.xy); let top = max(lv - F.cam.y, 0.0);
  var rel = ray * 400.0; var col = vec3f(0.0); if (z > 0.0) { rel = relFromDepth(i.uv, z); col = textureLoad(tScene, vec2i(i.pos.xy), 0).rgb / max(EX.cur, 1e-9); let dep = max(lv - rel.y - F.cam.y, 0.0); let k = Es.g * max(L.y, 0.0); let sun = sunShadow(rel, vec3f(0.0, 1.0, 0.0), bn.x); col *= exp(-K * dep * 0.6) * mix(1.0, caustic(rel + F.cam.xyz, dep, L), k * sun / max(k * sun + Ek.g, 1e-6) * sat(dep * 5.0)); }
  var o = waterFog(rel, col, K, tint, Es, Ek, top, L, bn.y); let line = smoothstep(0.004, 0.0, abs(gap - 0.001)); o = mix(o, o * 0.35 + airSource(ray, 400.0) * 0.3, line); return vec4f(min(o * EX.cur, vec3f(30000.0)), 0.35); }
