#include "frame.wgsl"
#include "fxq_common.wgsl"
// Depth of field from the lens equation: focal length, f-number and focus distance give every depth its circle on the sensor.
//   half  picture and signed circle radius at half size (alpha, half pixels: minus = nearer than the focus, plus = behind it)
//   mip   smaller copies in which blurred parts do not take over colour from sharp ones
//   nearT nearest blur per 16 x 16 tile, spread to the neighbours
//   gather all light whose circle covers this pixel, in two layers: in front of the focus (with coverage) and behind it
//   put   back together at full size
@group(1) @binding(0) var<uniform> U: QU;
@group(1) @binding(1) var tA: texture_2d<f32>;
#if HALF
@group(1) @binding(2) var<storage, read> R: Probe;
@group(1) @binding(3) var gD: texture_depth_2d;
fn focusD() -> f32 { return select(U.dof.y, R.focus, U.dof.y <= 0.0); }
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let D = focusD(); let mx = vec2i(F.res.xy) - 1; let o = F.out.zw * 0.5; var cs: vec4f; var c = vec3f(0.0); var w = 0.0; var lo = 1e9; var hi = -1e9; var col: array<vec3f, 4>;
  for (var k = 0; k < 4; k++) { let uv = i.uv + vec2f(f32(k & 1) * 2.0 - 1.0, f32(k >> 1u) * 2.0 - 1.0) * o; let z = linDepth(textureLoad(gD, clamp(vec2i(uv * F.res.xy), vec2i(0), mx), 0)); let r = coc(z, U, D) * 0.5; cs[k] = r; lo = min(lo, r); hi = max(hi, r); col[k] = textureSampleLevel(tA, sLinC, uv, 0.0).rgb; }
  let r = select(hi, lo, -lo > hi); for (var k = 0; k < 4; k++) { let q = exp(-abs(cs[k] - r) * 0.8) + 1e-3; c += min(col[k], vec3f(600.0)) * q; w += q; }
  return vec4f(c / w, r);
}
#endif
#if MIP
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let o = 0.5 / vec2f(textureDimensions(tA)); var c = vec4f(0.0); var w = 0.0;
  for (var k = 0; k < 4; k++) { let s = textureSampleLevel(tA, sLinC, i.uv + vec2f(f32(k & 1) * 2.0 - 1.0, f32(k >> 1u) * 2.0 - 1.0) * o, 0.0); let q = abs(s.a) + 0.05; c += s * q; w += q; }
  return c / w;
}
#endif
#if NEART
@group(1) @binding(2) var tO: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn tile(@builtin(global_invocation_id) g: vec3u) {
  let mx = vec2i(textureDimensions(tA)) - 1; if (any(vec2i(g.xy) * 16 > mx)) { return; }
  var r = 0.0; for (var y = 0; y < 16; y++) { for (var x = 0; x < 16; x++) { r = max(r, -textureLoad(tA, min(vec2i(g.xy) * 16 + vec2i(x, y), mx), 0).a); } } textureStore(tO, g.xy, vec4f(r, 0.0, 0.0, 0.0));
}
@compute @workgroup_size(8, 8) fn grow(@builtin(global_invocation_id) g: vec3u) {
  let mx = vec2i(textureDimensions(tA)) - 1; if (any(vec2i(g.xy) > mx)) { return; }
  var r = 0.0; for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { let v = textureLoad(tA, clamp(vec2i(g.xy) + vec2i(x, y), vec2i(0), mx), 0).x; let o = max(vec2f(abs(f32(x)), abs(f32(y))) - 1.0, vec2f(0.0)) * 16.0; if (v + 1.0 > length(o)) { r = max(r, v); } } } textureStore(tO, g.xy, vec4f(r, 0.0, 0.0, 0.0));
}
#endif
#if GATHER
@group(1) @binding(2) var tN: texture_2d<f32>;
struct GO { @location(0) far: vec4f, @location(1) near: vec4f }
const RINGS = ${RINGS};
/** distance of the edge of the iris in direction a (1 = circle): blades show when the lens is stopped down */
fn iris(a: f32) -> f32 { let s = TAU / 7.0; let b = a - s * floor(a / s) - s * 0.5; return mix(1.0, cos(s * 0.5) / cos(b), U.dof2.y); }
@fragment fn fs(i: FSQ) -> GO {
  let sz = vec2f(textureDimensions(tA)); let c0 = textureSampleLevel(tA, sLinC, i.uv, 0.0); let own = c0.a; let nr = textureLoad(tN, vec2i(i.pos.xy) / 16, 0).x; let R = max(max(own, 0.0), nr);
  if (R < 0.4) { return GO(vec4f(c0.rgb, abs(own)), vec4f(0.0)); }
  let D = R / (f32(RINGS) + 0.5); let lod = clamp(log2(max(D, 1.0)) - 0.35, 0.0, 2.0); let rot = (ignS(i.pos.xy) - 0.5) * 0.8; let soft = max(D * 0.7, 0.75); let cut = own > 0.0;
  // towards the edge of the picture the barrel hides one side of the iris
  let e = (i.uv - 0.5) * vec2f(sz.x / sz.y, 1.0); let ev = -e * U.dof2.z;
  var fc = vec3f(0.0); var fw = 0.0; var nc = vec3f(0.0); var na = 0.0; let cell = 0.7854 * D * D / PI;
  { let s = textureSampleLevel(tA, sLinC, i.uv, lod); if (own > -0.5) { let w = 1.0 / max(sq(max(own, 0.0)), 0.3 * D * D); fc = s.rgb * w; fw = w; } else { let w = cell / max(own * own, 0.3 * D * D); nc = s.rgb * w; na = w; } }
  for (var r = 1; r <= RINGS; r++) { let n = r * 8; let d0 = f32(r) * D; for (var k = 0; k < n; k++) {
    let a = (f32(k) + rot + 0.5 * f32(r & 1)) / f32(n) * TAU; let dir = vec2f(cos(a), sin(a)); let ed = iris(a); let p = dir * d0 * ed; let s = textureSampleLevel(tA, sLinC, i.uv + p / sz, lod);
    if (length(p / R + ev * f32(r) / f32(RINGS)) > 1.02) { continue; }
    let rs = s.a; // positive: behind the focus
    if (rs >= 0.0 || (!cut && rs > -0.6)) {
      var q = max(rs, 0.0); var w = 1.0;
      if (cut) { q = min(q, own * 1.35 + 0.5); w = sat((q - d0) / soft + 0.5) / max(q * q, 0.3 * D * D); } // light from far behind must not run over a sharper object in front of it
      else { w = 0.02; }                                                                                         // this pixel is in the near blur: fill what lies behind it
      fc += s.rgb * w; fw += w;
    }
    if (rs < -0.3) { let w = sat((-rs - d0) / soft + 0.5) * cell / max(rs * rs, 0.3 * D * D); nc += s.rgb * w; na += w; }
  } }
  let far = select(c0.rgb, fc / max(fw, 1e-9), fw > 1e-9); return GO(vec4f(far, max(abs(own), 0.0)), vec4f(nc / max(na, 1e-6), sat(na * 1.12 - 0.02)));
}
#endif
#if FILL
@group(1) @binding(2) var tN: texture_2d<f32>;
struct GO { @location(0) far: vec4f, @location(1) near: vec4f }
/** the few samples of the gather leave a pattern in bright spots: a small average that grows with the blur closes it */
@fragment fn fs(i: FSQ) -> GO {
  let sz = vec2f(textureDimensions(tA)); let f0 = textureLoad(tA, vec2i(i.pos.xy), 0); let n0 = textureLoad(tN, vec2i(i.pos.xy), 0); let rf = max(f0.a, 0.0) * ${SPREAD}; var f = vec4f(f0.rgb, 1.0); var n = n0; var nw = 1.0; n = vec4f(n0.rgb * n0.a, n0.a);
  for (var k = 0; k < 8; k++) { let a = f32(k) * 0.7854 + 0.3; let o = vec2f(cos(a), sin(a)); let q = textureSampleLevel(tA, sLinC, i.uv + o * rf / sz, 0.0); let w = select(0.0, 1.0, q.a > f0.a * 0.6); f += vec4f(q.rgb * w, w); let m = textureSampleLevel(tN, sLinC, i.uv + o * U.dof.w * 0.5 * ${SPREAD} * 0.6 / sz, 0.0); n += vec4f(m.rgb * m.a, m.a); nw += 1.0; }
  return GO(vec4f(f.rgb / f.w, f0.a), vec4f(n.rgb / max(n.a, 1e-5), n.a / nw));
}
#endif
#if PUT
@group(1) @binding(2) var<storage, read> R: Probe;
@group(1) @binding(3) var gD: texture_depth_2d;
@group(1) @binding(4) var tFar: texture_2d<f32>;
@group(1) @binding(5) var tNear: texture_2d<f32>;
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let c = textureLoad(tA, vec2i(i.pos.xy), 0); let z = linDepth(textureLoad(gD, clamp(vec2i(i.uv * F.res.xy), vec2i(0), vec2i(F.res.xy) - 1), 0)); let r = coc(z, U, select(U.dof.y, R.focus, U.dof.y <= 0.0));
  let sz = vec2f(textureDimensions(tFar)); let n = textureSampleLevel(tNear, sLinC, i.uv, 0.0); var o = c.rgb; let k = smoothstep(0.55, 2.2, abs(r));
  if (k > 0.0) { // four neighbours at half size, sharp ones do not count
    let p = i.uv * sz - 0.5; let b = floor(p); let f = p - b; var s = vec3f(0.0); var w = 1e-5; for (var y = 0; y < 2; y++) { for (var x = 0; x < 2; x++) { let q = textureLoad(tFar, clamp(vec2i(b) + vec2i(x, y), vec2i(0), vec2i(sz) - 1), 0); let g = (select(1.0 - f.x, f.x, x == 1) * select(1.0 - f.y, f.y, y == 1) + 0.002) * (min(q.a * q.a, 4.0) + 0.002); s += q.rgb * g; w += g; } }
    o = mix(o, s / w, k); }
  return vec4f(mix(o, n.rgb, n.a), c.a);
}
#endif
