#include "frame.wgsl"
@group(1) @binding(0) var tR: texture_2d<f32>;
@group(1) @binding(1) var tRaw: texture_2d<f32>;
@group(1) @binding(2) var tH: texture_2d<f32>;
@group(1) @binding(3) var gV: texture_2d<f32>;
@group(1) @binding(4) var gN: texture_2d<f32>;
@group(1) @binding(5) var tA: texture_2d<f32>;
@group(1) @binding(6) var gD: texture_depth_2d;
@group(1) @binding(7) var oR: texture_storage_2d<rgba16float, write>;
struct U { keep: f32, ox: f32, oy: f32, len: f32 }
@group(1) @binding(8) var<uniform> P: U;
fn t1(c: vec3f) -> vec3f { return c / (1.0 + lum(c)); } fn t2(c: vec3f) -> vec3f { return c / max(1.0 - lum(c), 0.01); }
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); let sz = vec2i(textureDimensions(tR)); if (any(q >= sz)) { return; } let c = fin4(textureLoad(tR, q, 0)); if (c.a <= 0.0) { textureStore(oR, q, vec4f(0.0)); return; }
  let px = min(q * 2 + vec2i(i32(P.ox), i32(P.oy)), vec2i(F.res.xy) - 1); let uv = (vec2f(px) + 0.5) * F.res.zw; let N = textureLoad(gN, px, 0); let vel = textureLoad(gV, px, 0).xy;
  // mirror-like surfaces: follow the virtual image behind the surface, rough ones: the surface itself
  let rel = relFromDepth(uv, textureLoad(gD, px, 0)); let im = rel + normalize(rel) * min(c.a, 400.0); let pc = F.prevViewProjNJ * vec4f(im + F.camDelta.xyz, 1.0); let cc = F.viewProjNJ * vec4f(im, 1.0); let vim = (cc.xy / cc.w - pc.xy / pc.w) * vec2f(0.5, -0.5);
  let stat = F.prevViewProjNJ * vec4f(rel + F.camDelta.xyz, 1.0); let cs_ = F.viewProjNJ * vec4f(rel, 1.0); let own = vel - (cs_.xy / cs_.w - stat.xy / stat.w) * vec2f(0.5, -0.5); let pu = uv - mix(vim + own, vel, smoothstep(0.12, 0.45, N.z));
  var m1 = vec3f(0.0); var m2 = vec3f(0.0); var n = 0.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let e = fin4(textureLoad(tR, clamp(q + vec2i(x, y), vec2i(0), sz - 1), 0)); if (e.a > 0.0) { let k = t1(e.rgb); m1 += k; m2 += k * k; n += 1.0; } } } m1 /= n; let sd = sqrt(max(m2 / n - m1 * m1, vec3f(0.0)));
  let cur = t1(c.rgb); var o = cur; var len = 1.0;
  if (P.keep > 0.5 && all(pu > vec2f(0.0)) && all(pu < vec2f(1.0))) { let h = fin4(textureSampleLevel(tH, sLinC, pu, 0.0)); if (h.a > 0.02) { let k = clamp(t1(h.rgb * (EX.cur / max(EX.prev, 1e-9))), m1 - sd * 1.5 - 0.004, m1 + sd * 1.5 + 0.004); let mv = sat(length(vel * F.res.xy) * 0.06); o = mix(k, cur, max(mix(0.07, 0.2, mv), 0.8 / P.len)); } }
  textureStore(oR, q, vec4f(fin3(t2(o)), 1.0));
}
