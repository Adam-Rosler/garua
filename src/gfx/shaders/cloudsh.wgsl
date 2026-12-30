// Sunlight (or moonlight) that passes the clouds: 12 km map around the camera, referenced at 1400 m along the light direction (see cloudShadow() in lights.wgsl)
#include "frame.wgsl"
@group(1) @binding(0) var oT: texture_storage_2d<rgba16float, write>;
#if ATM
#include "atmo_struct.wgsl"
@group(1) @binding(1) var<uniform> A: Atm;
@group(1) @binding(2) var tMap: texture_2d<f32>;
#include "atmo_clouds.wgsl"
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) { let L = F.sunDir.xyz; let sl = L.xz / max(L.y, 0.08); let u = (vec2f(g.xy) + 0.5) / vec2f(textureDimensions(oT)); var p = (u - 0.5) * 12000.0; let c = F.cam.xz + sl * (1400.0 - F.cam.y); p += 12000.0 * round((c - p) / 12000.0); let q = p + sl * (A.cloud.y + A.cloud.z * 0.4 - 1400.0); let l = lowCloud(q, 0.0); let t = lowTau(l) / max(L.y, 0.25); let ac = textureSampleLevel(tMap, sLinR, (p + sl * (ALTH - 1400.0) + A.cloudO.zw) / 21000.0, 0.0).a * A.cloud2.y; let ci = textureSampleLevel(tMap, sLinR, (p + sl * (CIRH - 1400.0) + A.cloudO.zw) / 62000.0, 0.0).b * A.cloud2.z; textureStore(oT, g.xy, vec4f(exp(-t * 0.8) * (1.0 - 0.72 * ac) * (1.0 - 0.28 * ci), t, 0.0, 1.0)); }
#else
#include "clouds.wgsl"
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) { let uv = (vec2f(g.xy) + 0.5) / vec2f(textureDimensions(oT)); let p = (uv - 0.5) * 12000.0; let d = cloudDensity(p, F.weather.z); textureStore(oT, g.xy, vec4f(mix(1.0, 0.06, 1.0 - exp(-d * 4.2)), d, 0.0, 1.0)); }
#endif
