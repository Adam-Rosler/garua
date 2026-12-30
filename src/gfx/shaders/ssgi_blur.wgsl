#include "frame.wgsl"
@group(1) @binding(0) var tA: texture_2d<f32>;
@group(1) @binding(1) var tG: texture_2d<f32>;
@group(1) @binding(2) var gN: texture_2d<f32>;
@group(1) @binding(3) var oA: texture_storage_2d<rgba16float, write>;
@group(1) @binding(4) var oG: texture_storage_2d<rgba16float, write>;
@group(1) @binding(5) var<uniform> P: vec4f;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); let sz = vec2i(textureDimensions(tA)); if (any(q >= sz)) { return; }
  let a = textureLoad(tA, q, 0); let c = textureLoad(tG, q, 0); if (a.w >= 59000.0) { textureStore(oA, q, a); textureStore(oG, q, c); return; }
  let fm = vec2i(F.res.xy) - 1; let n = octDec(textureLoad(gN, min(q * 2, fm), 0).xy); let st = i32(P.x) * select(1, 2, c.a < 6.0); var s = vec4f(octDec(a.xy), a.z) * 4.0; var e = c.rgb * 4.0; var W = 4.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { if (x == 0 && y == 0) { continue; } let r = q + vec2i(x, y) * st; if (any(r < vec2i(0)) || any(r >= sz)) { continue; } let t = textureLoad(tA, r, 0); let m = octDec(textureLoad(gN, min(r * 2, fm), 0).xy); let k = select(1.0, 2.0, x == 0 || y == 0) * exp(-abs(t.w - a.w) / (0.012 * a.w * f32(st) + 0.02)) * pow(sat(dot(n, m)), 24.0); s += vec4f(octDec(t.xy), t.z) * k; e += textureLoad(tG, r, 0).rgb * k; W += k; } }
  textureStore(oA, q, vec4f(octEnc(normalize(s.xyz + 1e-5)), s.w / W, a.w)); textureStore(oG, q, vec4f(e / W, c.a));
}
