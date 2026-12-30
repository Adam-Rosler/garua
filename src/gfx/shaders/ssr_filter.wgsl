// spatial reuse: neighbours with a similar surface share their rays; radius grows with roughness and distance of the reflected thing
#include "frame.wgsl"
#include "gout.wgsl"
@group(1) @binding(0) var tR: texture_2d<f32>;
@group(1) @binding(1) var gN: texture_2d<f32>;
@group(1) @binding(2) var gM: texture_2d<f32>;
@group(1) @binding(3) var tA: texture_2d<f32>;
@group(1) @binding(4) var oR: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); let sz = vec2i(textureDimensions(tR)); if (any(q >= sz)) { return; } let fm = vec2i(F.res.xy) - 1; let c = textureLoad(tR, q, 0); let N = textureLoad(gN, min(q * 2, fm), 0); let M = textureLoad(gM, min(q * 2, fm), 0);
  if (c.a <= 0.0) { textureStore(oR, q, c); return; } var rough = N.z; if (unpackShade(M.g) == 5u && M.b > 0.3) { rough = 0.05; } let z = textureLoad(tA, q, 0).w; let n = octDec(N.xy);
  let rad = clamp(rough * rough * 60.0 * sat(c.a / (z * 0.4 + 0.2) + 0.25) * F.res.y / 1000.0, 0.0, 14.0); if (rad < 0.6) { textureStore(oR, q, c); return; }
  let b = blue(vec2f(q) + 37.0); var s = c.rgb / (1.0 + lum(c.rgb)); var W = 1.0; var t = c.a;
  for (var i = 0; i < 8; i++) { let a = (f32(i) + b.x) * 2.39996; let r = q + vec2i(round(vec2f(cos(a), sin(a)) * sqrt((f32(i) + b.y) / 8.0) * rad)); if (any(r < vec2i(0)) || any(r >= sz)) { continue; } let e = textureLoad(tR, r, 0); if (e.a <= 0.0) { continue; } let m = textureLoad(gN, min(r * 2, fm), 0); let zz = textureLoad(tA, r, 0).w; let w = pow(sat(dot(octDec(m.xy), n)), 48.0) * exp(-abs(zz - z) / (0.03 * z + 0.02)) * exp(-abs(m.z - N.z) * 12.0); s += e.rgb / (1.0 + lum(e.rgb)) * w; t += e.a * w; W += w; }
  s /= W; textureStore(oR, q, vec4f(s / max(1.0 - lum(s), 0.02), t / W));
}
