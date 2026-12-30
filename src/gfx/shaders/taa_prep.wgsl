// Preparation of the temporal filter at render resolution: motion of the nearest surface around each pixel, places that were hidden a frame ago,
// slow changes of the light, thin lines (wires, railings, window bars) that only some of the jittered samples hit
#include "frame.wgsl"
@group(1) @binding(0) var tC: texture_2d<f32>;   // scene, a = coverage of glass, smoke, spray
@group(1) @binding(1) var gD: texture_depth_2d;
@group(1) @binding(2) var gV: texture_2d<f32>;
@group(1) @binding(3) var tP: texture_2d<f32>;   // last frame: linear depth, slow brightness
@group(1) @binding(4) var oM: texture_storage_2d<rgba16float, write>; // motion (uv), change of light 0..1 or 2 = nothing to reuse, packed: 1 thin, 2 x coverage (0..15), 32 x own speed (0..63); negative (−1 − value): something in front has just left this place
@group(1) @binding(5) var oP: texture_storage_2d<rgba16float, write>;
@group(1) @binding(6) var<uniform> P: vec4f;     // keep
const S = 12u; var<workgroup> gL: array<f32, 144>; var<workgroup> gZ: array<f32, 144>;
fn at(p: vec2i) -> u32 { return u32(p.y + 2) * S + u32(p.x + 2); }
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_id) l: vec3u, @builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  let mx = vec2i(F.res.xy) - 1; let o0 = vec2i(wg.xy * 8u) - 2;
  for (var i = li; i < 144u; i += 64u) { let q = clamp(o0 + vec2i(i32(i % S), i32(i / S)), vec2i(0), mx); let c = fin3(textureLoad(tC, q, 0).rgb); let y = max(lum(c), 0.0); gL[i] = sqrt(y / (1.0 + y)); gZ[i] = textureLoad(gD, q, 0); }
  workgroupBarrier();
  let q = vec2i(g.xy); if (any(q > mx)) { return; } let p = vec2i(l.xy);
  // nearest surface in the 3 x 3 neighbourhood: silhouettes take their background with them
  var d = -1.0; var b = vec2i(0); var m5 = 0.0; var v5 = 0.0; for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { let k = at(p + vec2i(x, y)); let e = gL[k] * gL[k]; m5 += e; v5 += e * e; if (abs(x) <= 1 && abs(y) <= 1 && gZ[k] > d) { d = gZ[k]; b = vec2i(x, y); } } } m5 /= 25.0; v5 = sqrt(max(v5 / 25.0 - m5 * m5, 0.0));
  let bq = clamp(q + b, vec2i(0), mx); let buv = (vec2f(bq) + 0.5) * F.res.zw; var vel = textureLoad(gV, bq, 0).xy; var z = 60000.0; var zp = 60000.0; var own = 0.0;
  if (d <= 0.0) { let r = viewRay((vec2f(q) + 0.5) * F.res.zw); let c = F.viewProjNJ * vec4f(r * 5000.0, 1.0); let e = F.prevViewProjNJ * vec4f(r * 5000.0, 1.0); vel = (c.xy / c.w - e.xy / e.w) * vec2f(0.5, -0.5); }
  else { z = linDepth(d); let r = relFromDepth(buv, d); let c = F.viewProjNJ * vec4f(r, 1.0); let e = F.prevViewProjNJ * vec4f(r + F.camDelta.xyz, 1.0); zp = e.w; own = length((vel - (c.xy / c.w - e.xy / e.w) * vec2f(0.5, -0.5)) * F.res.xy); if (own < 0.03) { own = 0.0; } }
  // was this surface hidden in the last frame?
  let pu = (vec2f(q) + 0.5) * F.res.zw - vel; var slow = m5; var change = 0.0; var left = false; var fresh = any(pu < vec2f(0.0)) || any(pu > vec2f(1.0));
  if (P.x > 0.5 && !fresh) { let f = pu * F.res.xy - 0.5; let c = vec2i(floor(f)); let t = f - floor(f); var W = 0.0; var s = 0.0; let vr = viewRay((vec2f(q) + 0.5) * F.res.zw); let wp = select(relFromDepth(buv, d) + F.camDelta.xyz, vr * (zp / max(dot(vr, F.camF.xyz), 0.05)), d <= 0.0);
    for (var i = 0; i < 4; i++) { let o = vec2i(i & 1, i >> 1u); let e = fin4(textureLoad(tP, clamp(c + o, vec2i(0), mx), 0)); if (e.x < zp * 0.965 - 0.06) { // a wire, a twig, a post was here: where is it now? A line that moved on must not stay in the picture
        let n = F.viewProjNJ * vec4f(wp * (e.x / zp) - F.camDelta.xyz, 1.0); if (n.w > 0.0) { let at2 = (n.xy / n.w * vec2f(0.5, -0.5) + 0.5) * F.res.xy; if (distance(at2, vec2f(q) + 0.5) > 0.9) { left = true; } } else { left = true; } continue; } let k = mix(1.0 - t.x, t.x, f32(o.x)) * mix(1.0 - t.y, t.y, f32(o.y)) + 1e-3; s += e.y * k; W += k; }
    if (W <= 0.0) { fresh = true; } else { s /= W; change = smoothstep(0.05, 0.28, max(abs(m5 - s) - 0.55 * v5, 0.0) / (max(m5, s) + 0.03)); slow = mix(s, m5, max(0.14, change * 0.6)); } }
  // a line: brighter or darker than everything different around it, and nothing like it fills a 2 x 2 block
  let l0 = gL[at(p)]; var lo = 9.0; var hi = -1.0; var same = 0u; var k = 0u; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let v = gL[at(p + vec2i(x, y))]; if (abs(v - l0) < 0.035 + 0.05 * l0) { same |= 1u << k; } else { lo = min(lo, v); hi = max(hi, v); } k++; } }
  let block = (same & 0x1bu) == 0x1bu || (same & 0x36u) == 0x36u || (same & 0xd8u) == 0xd8u || (same & 0x1b0u) == 0x1b0u; let thin = !block && ((hi >= 0.0 && l0 > hi) || (lo < 9.0 && l0 < lo));
  let cov = sat(textureLoad(tC, q, 0).a); let pk = select(0.0, 1.0, thin) + 2.0 * round(cov * 15.0) + 32.0 * min(63.0, round(sqrt(own) * 8.0)); textureStore(oM, q, vec4f(fin3(vec3f(vel, 0.0)).xy, select(change, 2.0, fresh), select(pk, -1.0 - pk, left))); textureStore(oP, q, vec4f(z, finf(slow, 0.0), 0.0, 0.0));
}
