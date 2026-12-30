// Reflections, one ray per half-resolution pixel: depth pyramid on screen → 2.5-D city → sky cube. rgb pre-exposed, a = distance to what is seen (0 = surface too rough, not traced)
#include "frame.wgsl"
#include "gout.wgsl"
#include "gi_sample.wgsl"
#if CITY
#include "citytrace.wgsl"
#include "wallface.wgsl"
#endif
@group(3) @binding(0) var tHiZ: texture_2d<f32>;
@group(3) @binding(1) var gD: texture_depth_2d;
@group(3) @binding(2) var gN: texture_2d<f32>;
@group(3) @binding(3) var gM: texture_2d<f32>;
@group(3) @binding(4) var tHist: texture_2d<f32>;
@group(3) @binding(5) var gV: texture_2d<f32>;
@group(3) @binding(6) var tEnv: texture_cube<f32>;
@group(3) @binding(7) var tG0: texture_3d<f32>;
@group(3) @binding(8) var tG1: texture_3d<f32>;
@group(3) @binding(9) var oR: texture_storage_2d<rgba16float, write>;
struct U { keep: f32, ox: f32, oy: f32, pad: f32 }
@group(3) @binding(10) var<uniform> P: U;
/** visible-normal GGX sample (Heitz 2018), v in tangent space */
fn vndf(v: vec3f, a: f32, u: vec2f) -> vec3f { let h = normalize(vec3f(a * v.x, a * v.y, v.z)); let l = h.x * h.x + h.y * h.y; var t1 = vec3f(1.0, 0.0, 0.0); if (l > 1e-7) { t1 = vec3f(-h.y, h.x, 0.0) * inverseSqrt(l); } let t2 = cross(h, t1); let r = sqrt(u.x); let ph = TAU * u.y; let x = r * cos(ph); var y = r * sin(ph); let s = 0.5 * (1.0 + h.z); y = (1.0 - s) * sqrt(max(0.0, 1.0 - x * x)) + s * y; let n = x * t1 + y * t2 + sqrt(max(0.0, 1.0 - x * x - y * y)) * h; return normalize(vec3f(a * n.x, a * n.y, max(0.0, n.z))); }
/** screen-space hit: uv, distance, 1 = found */
fn trace(o: vec3f, d: vec3f, z0: f32) -> vec4f {
  let near = F.camF.w; let dw = dot(F.camF.xyz, d); var L = min(z0 * 6.0 + 30.0, 400.0); if (dw < 0.0) { L = min(L, (z0 - near * 3.0) / -dw * 0.96); }
  let a = F.viewProj * vec4f(o, 1.0); let b = F.viewProj * vec4f(o + d * L, 1.0); let half = F.res.xy * 0.5;
  let s0 = vec3f((a.xy / a.w * vec2f(0.5, -0.5) + 0.5) * half, a.z / a.w); let s1 = vec3f((b.xy / b.w * vec2f(0.5, -0.5) + 0.5) * half, b.z / b.w); var ds = s1 - s0; if (dot(ds.xy, ds.xy) < 1.0) { return vec4f(0.0); }
  ds = vec3f(select(ds.xy, vec2f(1e-4), abs(ds.xy) < vec2f(1e-4)), ds.z); let inv = 1.0 / ds.xy; let up = step(vec2f(0.0), ds.xy);
  // stay on screen
  let lim = (up * half - s0.xy) * inv; let smax = min(1.0, min(lim.x, lim.y) * 0.999); var s = 1.6 / max(abs(ds.x), abs(ds.y)); var m = 0; let hs = vec2i(textureDimensions(tHiZ));
  for (var i = 0; i < ${STEPS}; i++) {
    if (s >= smax) { return vec4f(0.0); }
    let k = f32(1u << u32(m)); let p = s0.xy + ds.xy * s; let c = floor((p + sign(ds.xy) * 0.002) / k); let e = ((c + up) * k - s0.xy) * inv; let se = max(min(e.x, e.y), s + 1e-5) + 1e-6;
    let zc = textureLoad(tHiZ, clamp(vec2i(c), vec2i(0), (hs >> vec2u(u32(m))) - 1), m).r; let r0 = s0.z + ds.z * s; let r1 = s0.z + ds.z * min(se, smax);
    if (min(r0, r1) > zc) { s = se; m = min(m + 1, 6); continue; }
    if (r0 > zc && ds.z < 0.0) { let sp = (zc - s0.z) / ds.z; if (m == 0) { s = min(sp, se); } else { s = min(max(sp, s), se); m -= 1; continue; } }
    else if (m > 0) { m -= 1; continue; }
    // level 0 and at or behind the nearest surface of this texel
    let rz = near / max(s0.z + ds.z * s, 1e-7); let sz = near / max(zc, 1e-7); let gap = rz - sz;
    if (gap < 0.05 + sz * 0.02 + abs(near / max(r1, 1e-7) - near / max(r0, 1e-7)) * 1.5) { let uv = (s0.xy + ds.xy * s) / half; let hp = relFromDepth(uv, zc); return vec4f(uv, max(dot(hp - o, d), 0.0), 1.0); }
    s = se; m = 1;
  }
  return vec4f(0.0);
}
fn volume(w: vec3f, n: vec3f) -> vec3f {
  let q0 = (w - F.gi.xyz) / max(F.gi.w, 1e-3); let e0 = min(q0, vec3f(64.0, 24.0, 64.0) - q0); var s: GiSH;
  if (F.gi.w > 0.0 && min(e0.x, min(e0.y, e0.z)) > 1.0) { s = giTex(tG0, q0); } else { let q1 = (w - F.gi1.xyz) / max(F.gi1.w, 1e-3); let e1 = min(q1, vec3f(64.0, 24.0, 64.0) - q1); if (F.gi1.w > 0.0 && min(e1.x, min(e1.y, e1.z)) > 1.0) { s = giTex(tG1, q1); } else { return F.skyLux.rgb * 0.0002; } }
  return vec3f(shEval(s.r, n), shEval(s.g, n), shEval(s.b, n));
}
/** what lies beyond the screen, kilo-nits. j = random numbers: the ray starts anywhere within one cell of the map, so that corners and roof lines come out soft and not as stairs */
fn beyond(o: vec3f, d: vec3f, rough: f32, sky: f32, j: vec2f) -> vec4f {
#if CITY
  let w = o + F.cam.xyz; if (cityTop(w.xz) < w.y + 0.3 || !inNear(w.xz, 1.0)) { var s = w; let e = (j - 0.5) * select(F.far.z, 0.5, inNear(w.xz, 1.0)); if (cityTop(w.xz + e) < w.y + 0.3) { s = w + vec3f(e.x, 0.0, e.y); } let h = cityTrace(s, d, 500.0, 44);
    if (h.kind != 0u && h.t > 0.05) { let p = w + d * h.t; let sun = F.sunLux.rgb * 0.001 * max(dot(h.n, F.sunDir.xyz), 0.0) * citySun(p + h.n * 0.8); var f = Face(h.alb, vec3f(0.0)); if (h.kind == 2u) { f = wallFace(p, h.n, h.alb, h.t); } return vec4f(f.alb * (sun / PI + volume(p + h.n * 1.2, h.n)) + f.glow, h.t); } }
#endif
  return vec4f(textureSampleLevel(tEnv, sLinC, d, rough * 4.0).rgb * sky, 900.0);
}
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); if (any(q * 2 >= vec2i(F.res.xy))) { return; }
  let px = min(q * 2 + vec2i(i32(P.ox), i32(P.oy)), vec2i(F.res.xy) - 1); let dz = textureLoad(gD, px, 0); let N = textureLoad(gN, px, 0); let M = textureLoad(gM, px, 0); let sm = unpackShade(M.g); var rough = N.z; if (sm == 5u && M.b > 0.3) { rough = 0.05; }
  if (dz <= 0.0 || rough > 0.6 || sm == 1u) { textureStore(oR, q, vec4f(0.0)); return; }
  let uv = (vec2f(px) + 0.5) * F.res.zw; let p = relFromDepth(uv, dz); let z = linDepth(dz); let n = octDec(N.xy); let v = -normalize(p); let b = blue(vec2f(q)); let B = basis(n); let tv = transpose(B) * v; var h = vec3f(0.0, 0.0, 1.0);
  if (rough > 0.06) { h = vndf(vec3f(tv.xy, max(tv.z, 0.02)), rough * rough, vec2f(b.x * 0.8, b.y)); } var d = reflect(-v, B * h); if (dot(d, n) < 0.02) { d = normalize(d + n * (0.04 - dot(d, n))); }
  let o = p + n * (0.004 + z * 0.0025); let hit = trace(o, d, z); var c = vec3f(0.0); var k = 0.0; var t = 900.0;
  if (hit.w > 0.0) {
    let fp = clamp(vec2i(hit.xy * F.res.xy), vec2i(0), vec2i(F.res.xy) - 1); let hn = octDec(textureLoad(gN, fp, 0).xy); let pu = hit.xy - textureLoad(gV, fp, 0).xy; let e = min(pu, 1.0 - pu); k = smoothstep(0.0, 0.04, min(e.x, e.y)) * smoothstep(0.25, -0.05, dot(hn, d)) * P.keep;
    if (k > 0.0) { c = clamp(fin3(textureSampleLevel(tHist, sLinC, pu, 0.0).rgb) * clamp(EX.cur / max(EX.prev, 1e-9), 0.0, 1e4), vec3f(0.0), vec3f(40.0)); t = hit.z; }
  }
  if (k < 1.0) { let f = beyond(o, d, rough, M.a, fract(b.yx * 7.0 + b.zz)); c = mix(min(f.rgb * 1000.0 * EX.cur, vec3f(60.0)), c, k); t = mix(f.a, t, step(0.5, k)); }
  textureStore(oR, q, vec4f(c, max(t, 0.01)));
}
