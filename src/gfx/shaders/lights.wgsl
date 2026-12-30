// Everything that lights a surface: sun cascades, lamps with shadow maps, irradiance volumes, sky. Bind group 2 (r.lightLayout / r.liteLayout)
struct Light { pos: vec3f, range: f32, color: vec3f, kind: u32, dir: vec3f, cosO: f32, cosI: f32, radius: f32, box: u32, seed: f32 } // kind: 0 point 1 spot, |16 night only, |32 flicker, |64 street luminaire, |128 dipped beam, bits 8-15 shadow slot + 1
const CX = 24u; const CY = 14u; const CZ = 24u; const CMAX = 47u;
struct Cluster { n: u32, id: array<u32, 47> }
struct Local { vp: mat4x4f, rect: vec4f /* atlas uv x y size, layer */, par: vec4f /* near, 2 tan(half angle), lamp radius, strength */ }
struct ShadowU { vp: array<mat4x4f, 4>, far: vec4f, texel: vec4f, info: vec4f /* cascades, resolution, tile size, quality 0..2 */, depthR: vec4f, loc: array<Local, 32> }
@group(2) @binding(0) var<storage, read> lights: array<Light>;
@group(2) @binding(1) var<storage, read> clusters: array<Cluster>;
@group(2) @binding(2) var<uniform> SU: ShadowU;
@group(2) @binding(3) var tShadow: texture_depth_2d_array;
@group(2) @binding(4) var tEnv: texture_cube<f32>;
@group(2) @binding(5) var<storage, read> SHC: array<vec4f>;
@group(2) @binding(6) var tGi0: texture_3d<f32>;
@group(2) @binding(7) var tGi1: texture_3d<f32>;
@group(2) @binding(8) var tFar: texture_2d<f32>;      // whole city: sun shadow height (solid, trees), ground height, openness
#if !NOSKY
@group(2) @binding(9) var tTrans: texture_2d<f32>;
@group(2) @binding(10) var tSkyV: texture_2d<f32>;
#endif
@group(2) @binding(11) var tCloudSh: texture_2d<f32>;
@group(2) @binding(12) var tFog: texture_3d<f32>;
#include "gi_sample.wgsl"
fn clusterOf(uv: vec2f, z: f32) -> u32 { let s = u32(clamp(log2(max(z, 0.5) / 0.5) / log2(500.0 / 0.5) * f32(CZ), 0.0, f32(CZ) - 1.0)); let xy = min(vec2u(uv * vec2f(f32(CX), f32(CY))), vec2u(CX - 1u, CY - 1u)); return xy.x + CX * (xy.y + CY * s); }
fn vogel(i: f32, n: f32, r: f32) -> vec2f { let a = i * 2.39996323 + r * TAU; return vec2f(cos(a), sin(a)) * sqrt((i + 0.5) / n); }

// ------------------------------------------------------------------ sun
fn cascadeSample(rel: vec3f, n: vec3f, c: u32, r: f32, soft: bool) -> f32 {
  let tx = SU.texel[c]; let sl = sqrt(max(0.0, 1.0 - sq(dot(n, F.sunDir.xyz)))); let q = SU.vp[c] * vec4f(rel + n * tx * (0.6 + 1.3 * sl), 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
  if (any(uv < vec2f(0.002)) || any(uv > vec2f(0.998))) { return 1.0; }
  let z = q.z + (0.012 + tx * 0.35) / SU.depthR[c]; let px = 1.0 / SU.info.y; var rad = 1.3;
  if (soft) { // width of the half shadow from the distance to whatever is in the way (the sun is 0.53 degrees wide)
    var bs = 0.0; var bn = 0.0; let sr = min(0.35 / (tx * SU.info.y), 0.02);
    for (var i = 0; i < 9; i++) { let d = textureLoad(tShadow, vec2i((uv + vogel(f32(i), 9.0, r) * sr) * SU.info.y), c, 0); if (d > z) { bs += d; bn += 1.0; } }
    if (bn < 0.5) { return 1.0; } let gap = (bs / bn - z) * SU.depthR[c]; rad = clamp(gap * 0.0095 / tx, 1.0, 26.0); }
  var s = 0.0; let N = select(6, 14, soft && SU.info.w > 0.5); for (var i = 0; i < N; i++) { s += textureSampleCompareLevel(tShadow, sCmp, uv + vogel(f32(i), f32(N), r) * rad * px, c, z); } return s / f32(N);
}
/** beyond the cascades: swept shadow heights of the whole city */
fn farSun(w: vec3f) -> f32 { if (F.far.w <= 0.0) { return 1.0; } let uv = (w.xz - F.far.xy) / (F.far.z * 2.0) / vec2f(textureDimensions(tFar)); if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { return 1.0; } let s = textureSampleLevel(tFar, sLinC, uv, 0.0); return smoothstep(s.r - 2.0, s.r + 2.5, w.y) * mix(0.35, 1.0, smoothstep(s.g - 2.0, s.g + 1.0, w.y)); }
/** direct sun 0..1 at a camera-relative position. r = noise 0..1 */
fn sunShadow(rel: vec3f, n: vec3f, r: f32) -> f32 {
  let d = length(rel); let cnt = u32(SU.info.x); if (cnt == 0u) { return 1.0; }
  for (var c = 0u; c < cnt; c++) { let e = SU.far[c]; if (d < e) {
    let f = smoothstep(e * 0.84, e, d); let last = c + 1u == cnt; let j = fract(r * 7.13 + 0.37); // dithered change to the next cascade
    if (last) { let s = cascadeSample(rel, n, c, r, false); if (f <= 0.0) { return s; } return mix(s, farSun(rel + F.cam.xyz), f); }
    let k = select(c, c + 1u, f > j); return cascadeSample(rel, n, k, r, k < 3u); } }
  return farSun(rel + F.cam.xyz);
}
fn cloudShadow(w: vec3f) -> f32 { let p = w.xz + F.sunDir.xz / max(F.sunDir.y, 0.08) * (1400.0 - w.y); return textureSampleLevel(tCloudSh, sLinR, p / 12000.0 + 0.5, 0.0).r; }

// ------------------------------------------------------------------ sky and bounced light
fn shIrr(n: vec3f) -> vec3f { let c1 = 0.429043; let c2 = 0.511664; let c3 = 0.743125; let c4 = 0.886227; let c5 = 0.247708; return max(vec3f(0.0), c1 * SHC[8].rgb * (n.x * n.x - n.z * n.z) + c3 * SHC[6].rgb * n.y * n.y + c4 * SHC[0].rgb - c5 * SHC[6].rgb + 2.0 * c1 * (SHC[4].rgb * n.x * n.z + SHC[7].rgb * n.x * n.y + SHC[5].rgb * n.z * n.y) + 2.0 * c2 * (SHC[3].rgb * n.x + SHC[1].rgb * n.z + SHC[2].rgb * n.y)); }
/** sky view factor at a world position from the coarse city map */
fn openness(w: vec3f) -> f32 { if (F.far.w <= 0.0) { return 1.0; } let uv = (w.xz - F.far.xy) / (F.far.z * 2.0) / vec2f(textureDimensions(tFar)); if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { return 1.0; } let s = textureSampleLevel(tFar, sLinC, uv, 0.0); return mix(s.a, 1.0, sat((w.y - s.b - 1.0) / 24.0)); }
struct Amb { e: vec3f, vis: f32, r: vec3f } // irradiance (lux), sky share towards r, mean radiance (nits) towards r
fn giBlend(s: GiSH, n: vec3f, r: vec3f, k: f32, a: Amb) -> Amb { var o = a; o.e += vec3f(shEval(s.r, n), shEval(s.g, n), shEval(s.b, n)) * (PI * 1000.0 * k); o.r += vec3f(shEval(s.r, r), shEval(s.g, r), shEval(s.b, r)) * (1000.0 * k); o.vis += sat(shEval(s.v, r)) * k; return o; }
/** ambient light for a normal n and a reflection direction r. off = shift along the geometric normal in probe cells */
fn ambientDir(rel: vec3f, n: vec3f, r: vec3f, gn: vec3f) -> Amb {
  let w = rel + F.cam.xyz; var a = Amb(vec3f(0.0), 0.0, vec3f(0.0)); var left = 1.0;
  if (F.gi.w > 0.0) { let q = (w + gn * F.gi.w * 0.5 - F.gi.xyz) / F.gi.w; let k = giEdge(q, 5.0); if (k > 0.0) { a = giBlend(giTex(tGi0, q), n, r, k, a); left -= k; } }
  if (left > 0.002 && F.gi1.w > 0.0) { let q = (w + gn * F.gi1.w * 0.35 - F.gi1.xyz) / F.gi1.w; let k = giEdge(q, 6.0) * left; if (k > 0.0) { a = giBlend(giTex(tGi1, q), n, r, k, a); left -= k; } }
  if (left > 0.002) { let o = openness(w); let b = (F.sunLux.rgb * sat(F.sunDir.y) * 0.22 + F.skyLux.rgb * 0.3) * 0.3 * (1.0 - o); a.e += (shIrr(n) * o + b) * left; a.r += (shIrr(r) * o + b) / PI * left; a.vis += o * left; }
  return a;
}
/** irradiance (lux) reaching a surface from sky + bounced light; vis = how much of the sky it sees */
fn ambient(rel: vec3f, n: vec3f) -> Gi { let a = ambientDir(rel, n, n, n); return Gi(a.e, a.vis); }
/** both sides of a leaf together (lux). The volume sees a crown as a dark cloud; but the leaves one sees are the outer ones: as far as they look out (o = baked openness of the plant)
 *  they get the light of the open street, and from behind what their neighbours let through */
fn leafLight(rel: vec3f, n: vec3f, o: f32, th: vec3f) -> vec3f {
  let s = openness(rel + F.cam.xyz); let b = (F.sunLux.rgb * sat(F.sunDir.y) * 0.22 + F.skyLux.rgb * 0.3) * 0.3 * (1.0 - s); let v0 = ambient(rel, n).e; let v1 = ambient(rel, -n).e;
  return mix(v0, max(v0, shIrr(n) * s + b), o) + mix(v1, max(v1, shIrr(-n) * s + b), o * 0.8) * vec3f(th.rg, max(th.b, 0.30));
}

// ------------------------------------------------------------------ lamps
/** shadow of local light slot s at x (camera-relative), 1 = lit */
fn lampShadow(s: u32, x: vec3f, n: vec3f, r: f32) -> f32 {
  let S = SU.loc[s]; if (S.par.w <= 0.0) { return 1.0; }
  let tp = SU.info.z * SU.info.y; let w0 = dot(vec3f(S.vp[0][3], S.vp[1][3], S.vp[2][3]), x) + S.vp[3][3]; let q = S.vp * vec4f(x + n * (S.par.y * max(w0, 0.1) / tp * 1.6 + 0.004), 1.0); if (q.w <= S.par.x) { return 1.0; }
  let c = q.xy / q.w; if (any(abs(c) > vec2f(0.99))) { return 1.0; }
  let uv = S.rect.xy + (c * vec2f(0.5, -0.5) + 0.5) * S.rect.z; let lo = S.rect.xy + 1.5 / SU.info.y; let hi = S.rect.xy + S.rect.z - 1.5 / SU.info.y; let z = q.z / q.w * 1.004 + 2e-6; let l = u32(S.rect.w); var rad = 1.4;
  if (SU.info.w > 1.5) { var bs = 0.0; var bn = 0.0; for (var i = 0; i < 5; i++) { let u = clamp(uv + vogel(f32(i), 5.0, r) * 7.0 / SU.info.y, lo, hi); let d = textureLoad(tShadow, vec2i(u * SU.info.y), l, 0); if (d > z) { bs += S.par.x / d; bn += 1.0; } } if (bn < 0.5) { return 1.0; } let wb = bs / bn; rad = clamp(S.par.z * max(q.w - wb, 0.0) / max(wb, 0.05) / (S.par.y * q.w) * tp, 1.0, 9.0); }
  var o = 0.0; let N = select(5, 8, SU.info.w > 1.5); for (var i = 0; i < N; i++) { o += textureSampleCompareLevel(tShadow, sCmp, clamp(uv + vogel(f32(i), f32(N), r) * rad / SU.info.y, lo, hi), l, z); }
  let e = max(abs(c.x), abs(c.y)); return mix(1.0, o / f32(N), S.par.w * smoothstep(0.99, 0.94, e));
}
#include "lampbeam.wgsl"
/** illuminance factor (1/m²) of a light at x: distance, cone, room box, switches, shadow */
fn lampAtt(l: Light, x: vec3f, n: vec3f, L: vec3f, d2: f32, sky: f32, r: f32) -> f32 {
  var at = sq(sat(1.0 - sq(d2 / (l.range * l.range)))) / max(d2, 0.01 + l.radius * l.radius); if (at <= 0.0) { return 0.0; }
  if ((l.kind & 15u) == 1u) { at *= spotBeam(l.kind, -L, l.dir, l.cosO, l.cosI); if (at <= 0.0) { return 0.0; } }
  if (l.box != 0u) { let b = lights[l.box]; let q = x + F.cam.xyz + n * 0.04 - b.pos; let e = b.color - abs(vec3f(q.x * b.dir.x - q.z * b.dir.z, q.y, q.x * b.dir.z + q.z * b.dir.x)); at *= smoothstep(-0.02, 0.05, min(e.x, min(e.y, e.z))); }
  if ((l.kind & 16u) != 0u) { at *= F.misc.w; }
  if ((l.kind & 32u) != 0u) { at *= 0.7 + 0.3 * step(0.1, fract(sin(floor(F.cam.w * 14.0 + l.seed * 50.0) * 91.7) * 4371.3)); }
  let s = (l.kind >> 8u) & 255u; if (at <= 0.0) { return 0.0; }
  if (s != 0u) { at *= lampShadow(s - 1u, x, n, r); } else if (l.box == 0u && (l.kind & 16u) != 0u) { at *= smoothstep(0.0, 0.12, sky); } // street lamps without a shadow map do not shine through walls into rooms
  return at;
}
/** share of a small light that gets through to a crevice, from the open cone the occlusion pass measured: a lamp without a shadow map must not shine under a car or through a pair of shoes */
fn coneVis(c: vec4f, L: vec3f) -> f32 { return mix(1.0, smoothstep(c.w - 0.42, c.w + 0.18, dot(c.xyz, L)), smoothstep(0.24, 0.52, c.w)); }
/** light of all lamps around x (nits). r = noise 0..1 for soft shadows */
fn localLightsN(x: Px, uv: vec2f, z: f32, r: f32) -> vec3f {
  var o = vec3f(0.0); let ci = clusterOf(uv, z); let n = min(clusters[ci].n, CMAX);
  for (var k = 0u; k < n; k++) { let l = lights[clusters[ci].id[k]]; let d = l.pos - F.cam.xyz - x.p; let d2 = dot(d, d); if (d2 >= l.range * l.range) { continue; } let dl = sqrt(d2); let L = d / max(dl, 1e-4); if (dot(x.n, L) < -0.35) { continue; } var at = lampAtt(l, x.p, x.n, L, d2, x.sky, r); if (at > 0.0) { if (x.cone.w > 0.24) { at *= mix(coneVis(x.cone, L), 1.0, select(0.0, 0.5, ((l.kind >> 8u) & 255u) != 0u)); } o += shade(x, L, l.color * at, sat(l.radius / (2.0 * dl))); } }
  return o;
}
fn localLights(x: Px, uv: vec2f, z: f32) -> vec3f { return localLightsN(x, uv, z, blue(uv * F.res.xy).y); }
#if !NOSKY
#include "atmo_haze.wgsl"
#endif
