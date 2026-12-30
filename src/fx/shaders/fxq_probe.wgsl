#include "frame.wgsl"
#include "fxq_common.wgsl"
// what the camera has to find out by itself: the distance in the middle of the picture (autofocus) and how much of the sun is visible
@group(1) @binding(0) var<uniform> U: QU;
@group(1) @binding(1) var<storage, read_write> R: Probe;
@group(1) @binding(2) var gD: texture_depth_2d;
@group(1) @binding(3) var tC: texture_2d<f32>;
@compute @workgroup_size(1) fn cs() {
  // autofocus: a field in the middle; near things win, like in a real camera
  var s = 0.0; var w = 0.0; let asp = F.out.x / F.out.y; let mx = vec2i(F.res.xy) - 1;
  for (var y = -4; y <= 4; y++) { for (var x = -4; x <= 4; x++) {
    let uv = vec2f(0.5) + vec2f(f32(x) / asp, f32(y)) * 0.011; let d = textureLoad(gD, clamp(vec2i(uv * F.res.xy), vec2i(0), mx), 0); let q = max(d, 1e-5) / F.camF.w; let k = exp(-f32(x * x + y * y) * 0.09) * (0.02 + q); s += q * k; w += k;
  } }
  let want = clamp(w / max(s, 1e-6), 0.12, 900.0); let k = select(U.hit.z, 1.0, U.hit.w > 0.5 || R.focus <= 0.0); R.want = want; R.focus = 1.0 / mix(1.0 / max(R.focus, 0.05), 1.0 / want, k);
  // the sun is the only thing in a picture that is thousands of times brighter than white: count how much of its disc gets through leaves, clouds and haze
  var v = 0.0; if (U.sun.z > 0.0) { for (var i = 0; i < 24; i++) { let a = f32(i) * 2.399963; let r = sqrt((f32(i) + 0.5) / 24.0) * U.sun.w * 0.92; let c = textureSampleLevel(tC, sLinC, U.sun.xy + vec2f(cos(a) / asp, sin(a)) * r, 0.0).rgb; v += smoothstep(3.0, 60.0, lum(c)); } v = v / 24.0 * U.sun.z; }
  R.sun = mix(R.sun, v, select(0.22, 1.0, U.hit.w > 0.5));
}
