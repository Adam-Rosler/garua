#include "frame.wgsl"
@group(1) @binding(0) var tA: texture_2d<f32>;
@group(1) @binding(1) var tG: texture_2d<f32>;
@group(1) @binding(2) var hA: texture_2d<f32>;
@group(1) @binding(3) var hG: texture_2d<f32>;
@group(1) @binding(4) var gV: texture_2d<f32>;
@group(1) @binding(5) var gD: texture_depth_2d;
@group(1) @binding(6) var oA: texture_storage_2d<rgba16float, write>;
@group(1) @binding(7) var oG: texture_storage_2d<rgba16float, write>;
struct U { keep: f32, ox: f32, oy: f32, len: f32 }
@group(1) @binding(8) var<uniform> P: U;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); let sz = vec2i(textureDimensions(tA)); if (any(q >= sz)) { return; }
  let a = textureLoad(tA, q, 0); let c = fin4(textureLoad(tG, q, 0)); if (a.w >= 59000.0) { textureStore(oA, q, a); textureStore(oG, q, vec4f(0.0)); return; }
  let px = min(q * 2 + vec2i(i32(P.ox), i32(P.oy)), vec2i(F.res.xy) - 1); let uv = (vec2f(px) + 0.5) * F.res.zw; let vel = textureLoad(gV, px, 0).xy; let pu = uv - vel;
  let rel = relFromDepth(uv, textureLoad(gD, px, 0)); let zp = (F.prevViewProjNJ * vec4f(rel + F.camDelta.xyz, 1.0)).w;
  // neighbourhood statistics (also the fallback for new pixels)
  var m1 = vec3f(0.0); var m2 = vec3f(0.0); var a1 = 0.0; var a2 = 0.0; var bn = vec3f(0.0); var w = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let r = clamp(q + vec2i(x, y), vec2i(0), sz - 1); let s = textureLoad(tA, r, 0); let k = exp(-abs(s.w - a.w) / (0.03 * a.w + 0.03)); let e = fin3(textureLoad(tG, r, 0).rgb); m1 += e * k; m2 += e * e * k; a1 += s.z * k; a2 += s.z * s.z * k; bn += octDec(s.xy) * k; w += k; } }
  m1 /= w; m2 /= w; a1 /= w; a2 /= w; let sg = sqrt(max(m2 - m1 * m1, vec3f(0.0))); let sa = sqrt(max(a2 - a1 * a1, 0.0));
  var h = vec4f(0.0); var e = vec4f(0.0); var W = 0.0; let f = pu * vec2f(sz) - 0.5; let b = vec2i(floor(f)); let t = f - floor(f);
  if (P.keep > 0.5) { for (var i = 0; i < 4; i++) { let o = vec2i(i & 1, i >> 1u); let r = b + o; if (any(r < vec2i(0)) || any(r >= sz)) { continue; } let s = fin4(textureLoad(hA, r, 0)); if (abs(s.w - zp) > 0.04 * zp + 0.04) { continue; } let k = mix(1.0 - t.x, t.x, f32(o.x)) * mix(1.0 - t.y, t.y, f32(o.y)) + 1e-4; h += vec4f(octDec(s.xy), s.z) * k; e += fin4(textureLoad(hG, r, 0)) * k; W += k; } }
  if (W < 0.02) { textureStore(oA, q, vec4f(octEnc(normalize(bn + 1e-5)), a1, a.w)); textureStore(oG, q, vec4f(m1, 1.0)); return; }
  h /= W; e /= W; let n = min(e.a, P.len); let al = 1.0 / (n + 1.0); let mv = sat(length(vel * F.res.xy) * 0.15);
  let ha = clamp(h.w, a1 - sa * 1.6 - 0.06, a1 + sa * 1.6 + 0.06); let hg_ = clamp(e.rgb, m1 - sg * mix(2.5, 1.4, mv) - 0.01, m1 + sg * mix(2.5, 1.4, mv) + 0.01);
  let bo = normalize(mix(normalize(h.xyz + 1e-5), octDec(a.xy), max(al, 0.09))); textureStore(oA, q, vec4f(octEnc(bo), mix(ha, a.z, max(al, 0.08)), a.w)); textureStore(oG, q, vec4f(fin3(mix(hg_, c.rgb, max(al, 0.05))), n + 1.0));
}
