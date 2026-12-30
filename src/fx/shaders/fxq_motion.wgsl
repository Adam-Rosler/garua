#include "frame.wgsl"
#include "fxq_common.wgsl"
#include "fxq_vel.wgsl"
// motion blur (after Guertin, McGuire and Nowrouzezahrai): every pixel looks along the strongest motion around it and along its own.
// Something that stays put on the screen, such as the car the camera follows, neither smears nor gets smeared over
@group(1) @binding(0) var<uniform> U: QU;
@group(1) @binding(1) var tC: texture_2d<f32>;
@group(1) @binding(2) var tT: texture_2d<f32>;
@group(1) @binding(3) var tV: texture_2d<f32>;
@group(1) @binding(4) var gD: texture_depth_2d;
const N = ${TAPS};
fn px(uv: vec2f) -> vec2i { return clamp(vec2i(uv * F.res.xy), vec2i(0), vec2i(F.res.xy) - 1); }
fn cone(t: f32, l: f32) -> f32 { return sat(1.0 - t / max(l, 0.5)); }
fn cyl(t: f32, l: f32) -> f32 { return 1.0 - smoothstep(0.95 * l, 1.05 * l + 0.01, t); }
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let c0 = textureLoad(tC, vec2i(i.pos.xy), 0); let nz = blue(i.pos.xy); let tl = clamp(vec2i(i.uv * U.mb.zw + (nz.zw - 0.5) * 0.45), vec2i(0), vec2i(U.mb.zw) - 1);
  let T = textureLoad(tT, tl, 0); let vn = T.xy; let ln = length(vn); if (ln < 0.5) { return c0; }
  let q0 = px(i.uv); let vc = velAt(q0); let lc = length(vc); let d0 = max(textureLoad(gD, q0, 0), 1e-7); let wn = vn / ln; var wp = vec2f(-wn.y, wn.x); if (dot(wp, vc) < 0.0) { wp = -wp; }
  let wc = normalize(mix(wp, vc / max(lc, 1e-4), sat((lc - 0.5) / 1.5)) + 1e-6); let same = T.z > ln * 0.9; // everything here moves alike: no need to sort by depth
  var tot = f32(N) / (40.0 * max(lc, 0.5)); var sum = c0.rgb * tot; let j = nz.x - 0.5;
  for (var k = 0; k < N; k++) {
    let t = mix(-1.0, 1.0, (f32(k) + j * 0.95 + 1.0) / f32(N + 1)); let own = (k & 1) == 1 && lc > 0.5; let d = select(vn, vc, own); let uv = i.uv + t * d * F.out.zw; let c = textureSampleLevel(tC, sLinC, uv, 0.0).rgb;
    if (same) { sum += c; tot += 1.0; continue; }
    let q = px(uv); let vs = velAt(q); let ls = length(vs); let ds = max(textureLoad(gD, q, 0), 1e-7); let r = abs(t) * length(d); let nd = d / max(length(d), 1e-4);
    let f = sat(2.0 - max(d0 / ds, 1.0) * 1.0); let b = sat(2.0 - max(ds / d0, 1.0)); // f: the sample is not behind the pixel, b: not in front of it
    let wa = abs(dot(wc, nd)); let wb = abs(dot(vs / max(ls, 1e-4), nd)); let w = select(f, 1.0, ds >= d0) * cone(r, ls) * wb + select(b, 1.0, ds <= d0) * cone(r, lc) * wa + cyl(r, min(ls, lc)) * max(wa, wb) * 2.0;
    sum += c * w; tot += w;
  }
  let o = sum / tot; return vec4f(select(o, c0.rgb, any((bitcast<vec3u>(o) & vec3u(0x7f800000u)) == vec3u(0x7f800000u))), c0.a);
}
