#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "fxp_common.wgsl"
// light for particles: six irradiances per cloud sprite (sun with shadow maps and smoke shadows, sky and bounce from the volumes, every lamp), one colour per lit streak, air between them and the camera
@group(3) @binding(0) var<uniform> U: SimU;
@group(3) @binding(1) var<storage, read> P: array<Part>;
@group(3) @binding(2) var<storage, read> LY: array<Layer>;
@group(3) @binding(3) var<storage, read> VI: array<u32>;
@group(3) @binding(4) var<storage, read_write> LO: array<u32>;
@group(3) @binding(5) var tG: texture_3d<f32>;
#include "fxp_dens.wgsl"
/** share of a ball of radius r that the sun reaches */
fn sunVis(rel: vec3f, r: f32, seed: u32, n: u32) -> f32 {
  let d = length(rel); let cnt = u32(SU.info.x); var s = 0.0;
  for (var i = 0u; i < n; i++) {
    let q = rel + hdir(seed + U.frame * 7u + i * 31u, 11u) * r * hs(seed + U.frame + i, 13u); var c = cnt;
    for (var k = 0u; k < cnt; k++) { if (d < SU.far[k] * 0.94) { c = k; break; } }
    if (c >= cnt) { s += farSun(q + F.cam.xyz); continue; }
    let h = SU.vp[c] * vec4f(q, 1.0); let uv = h.xy * vec2f(0.5, -0.5) + 0.5;
    if (any(uv < vec2f(0.002)) || any(uv > vec2f(0.998))) { s += farSun(q + F.cam.xyz); continue; }
    s += textureSampleCompareLevel(tShadow, sCmp, uv, c, h.z + (0.03 + SU.texel[c] * 0.5) / SU.depthR[c]);
  }
  return s / f32(n);
}
/** what the smoke between a puff and a lamp lets through */
fn toLamp(w: vec3f, d: vec3f, r: f32, dl: f32, big: f32, al: f32) -> f32 { let a = r * 1.1; let s = (dl - a) * 0.25; if (s < 0.05 || big <= 0.0) { return 1.0; } var od = 0.0; for (var i = 0; i < 4; i++) { od += dens(w + d * (a + s * (f32(i) + 0.5)), s) * s; } return exp(-od * big * mix(0.8, 0.3, al)); }
/** transmittance of the air and the light it adds (pre-exposed) */
fn airTo(rel: vec3f, uv: vec2f, L: ptr<function, vec3f>) -> vec3f { let a = aerial(rel, uv, vec3f(0.0)); (*L) = a; return max(aerial(rel, uv, vec3f(1.0)) - a, vec3f(0.0)); }
fn put(a: ptr<function, array<vec3f, 6>>, d: vec3f, c: vec3f) { let w = d * d; (*a)[select(1, 0, d.x >= 0.0)] += c * w.x; (*a)[select(3, 2, d.y >= 0.0)] += c * w.y; (*a)[select(4, 5, d.z >= 0.0)] += c * w.z; }
fn screenOf(rel: vec3f) -> vec3f { let c = F.viewProjNJ * vec4f(rel, 1.0); return vec3f(clamp(c.xy / max(c.w, 0.05) * vec2f(0.5, -0.5) + 0.5, vec2f(0.0), vec2f(0.9999)), max(c.w, 0.05)); }
@compute @workgroup_size(64) fn vol(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= VI[0]) { return; }
  let slot = VI[U.visBase.x + g.x]; let p = P[slot]; let L = LY[p.layer & 1023u]; let rel0 = p.pos - F.cam.xyz; let M = sprAxes(p, L.flags, rel0); let R = curSize(p, L.grow) * 0.62;
  var rel = rel0; if ((L.flags & FL_UPRIGHT) != 0u) { rel += M[1] * R * 0.7; }
  let w = rel + F.cam.xyz; let env = unpack4x8unorm(p.env); let T = transpose(M); let big = smoothstep(0.10, 0.45, R); let al = cloudAlb(p, L.col0, L.col1); // puffs smaller than a grid cell must not shade themselves. Bright clouds pass on much more light inside than soot
  var E = array<vec3f, 6>(); let S = F.sunDir.xyz;
  if (F.sunLux.g > 0.0) { var v = sunVis(rel, R, p.seed, 6u) * cloudShadow(w); if (v > 0.001) { let od = march(w, S, R, 7) * big; v *= mix(exp(-od * 1.1), exp(-od * mix(0.34, 0.14, al)), mix(0.18, 0.62, sqrt(al))); put(&E, T * S, F.sunLux.rgb * v); } }
  // sky and bounce: one look-up in the volumes per axis, dimmed by the smoke around
  let base = F.interior.rgb * env.y + F.lampCol.rgb * F.interior.w * env.z;
  for (var i = 0; i < 6; i++) { let a = M[i >> 1u] * select(1.0, -1.0, (i & 1) == 1); let k = select(i, 9 - i, i > 3); let occ = exp(-march(w, a, R, 3) * 0.55 * big); E[k] += (ambient(rel, a).e * env.x + base) * 0.6667 * mix(mix(0.08, 0.30, al), 1.0, occ); }
  // lamps. a big puff next to a lamp is lit from all sides
  let sc = screenOf(rel); let ci = clusterOf(sc.xy, sc.z); let n = min(clusters[ci].n, CMAX);
  for (var k = 0u; k < n; k++) {
    let l = lights[clusters[ci].id[k]]; let d = l.pos - F.cam.xyz - rel; let d2 = dot(d, d); if (d2 >= l.range * l.range) { continue; }
    let dl = sqrt(d2); let dir = d / max(dl, 1e-4); var q = l.color * (lampAtt(l, rel, vec3f(0.0), dir, d2, env.x, 0.5) * max(d2, 0.0004) / (d2 + 0.02 + sq(0.5 * R)));
    if (q.r + q.g + q.b <= 0.0) { continue; } q *= toLamp(w, dir, R, dl, big, al); let sp = sat(1.6 * R / max(dl, 1e-3)); put(&E, T * dir, q * (1.0 - 0.6 * sp)); for (var i = 0; i < 6; i++) { E[i] += q * sp * 0.10; }
  }
  var fl: vec3f; let ft = airTo(rel, sc.xy, &fl); let o = slot * 8u; let kk = select(1.0 - exp(-max(U.dt, 0.004) * 11.0), 1.0, p.age < 0.06 || F.misc.x < 2.0);
  for (var i = 0; i < 6; i++) { let v = E[i] * EX.cur / PI; LO[o + u32(i)] = e5pack(mix(e5un(LO[o + u32(i)]) * (EX.cur / max(EX.prev, 1e-9)), v, kk)); }
  LO[o + 6u] = e5pack(ft); LO[o + 7u] = e5pack(fl);
}
/** lit streaks (water drops, dust specks): one colour each */
@compute @workgroup_size(64) fn str(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= VI[1]) { return; }
  let slot = VI[U.visBase.z + g.x]; let p = P[slot]; let L = LY[p.layer & 1023u]; var c = vec3f(0.0);
  if ((L.flags & FL_LIT) != 0u) {
    let rel = p.pos - F.cam.xyz; let env = unpack4x8unorm(p.env); let v = normalize(rel); let sc = L.surf.w; // sc: 0 opaque speck, 1 clear drop that shines against the light
    c = (ambient(rel, -v).e * 0.5 + ambient(rel, v).e * 0.5) * env.x + F.interior.rgb * env.y + F.lampCol.rgb * F.interior.w * env.z;
    if (F.sunLux.g > 0.0) { let s = sunVis(rel, 0.01, p.seed, 1u); if (s > 0.0) { c += F.sunLux.rgb * s * cloudShadow(p.pos) * mix(0.35, 0.18 + 3.2 * hg(dot(v, F.sunDir.xyz), 0.78), sc); } }
    let su = screenOf(rel); let ci = clusterOf(su.xy, su.z); let n = min(clusters[ci].n, 12u);
    for (var k = 0u; k < n; k++) { let l = lights[clusters[ci].id[k]]; let d = l.pos - p.pos; let d2 = dot(d, d); if (d2 >= l.range * l.range) { continue; } let dir = d / sqrt(max(d2, 1e-6)); c += l.color * lampAtt(l, rel, vec3f(0.0), dir, max(d2, 0.04), env.x, 0.5) * mix(0.5, 0.25 + 3.0 * hg(dot(v, dir), 0.7), sc); }
    c *= EX.cur / PI;
  }
  LO[U.cap.x * 8u + (slot - U.base.z)] = e5pack(c);
}
