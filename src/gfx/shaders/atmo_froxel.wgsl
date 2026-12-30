// Froxel volume from the camera to FOGF metres: haze, fog banks from the sea and drizzle mist, lit by sun or moon with shadows, by the sky and by lamps. Result = r.slots.fog, read by atmo_fog.wgsl.
// tile: farthest surface and sky light per column · light: density and light per froxel, accumulated over time · sum: front to back, adds lamps (exact along the ray, so no noise and no lag)
#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "atmo_air.wgsl"
#include "atmo_fog.wgsl"
#include "atmo_struct.wgsl"
struct Vol { n: vec4f /* grid x y z, 1/z */, j: vec4f /* shift inside the froxel x y z, weight of a new sample */, o: vec4f /* history valid, lamps, haze noise 0..1, seconds */, k: vec4f /* lamps in the list, camera in a room 0..1, scale of the stored light now, now / last frame (own scale: independent of the exposure, which jumps at cuts) */ }
@group(3) @binding(0) var<uniform> A: Atm;
@group(3) @binding(1) var<uniform> U: Vol;
/** ray through uv with view depth 1 */
fn rayZ(uv: vec2f) -> vec3f { return F.camF.xyz + F.camR.xyz * ((uv.x * 2.0 - 1.0) * F.camR.w) + F.camU.xyz * ((1.0 - uv.y * 2.0) * F.camU.w); }
const UNLIT = vec4f(0.0, 0.0, 0.0, -1.0);
#if TILE
@group(3) @binding(2) var tD: texture_depth_2d;
@group(3) @binding(3) var oT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn tile(@builtin(global_invocation_id) g: vec3u) { let s = F.res.xy / U.n.xy; let p = (vec2f(g.xy) - 1.0) * s; let st = s * 0.375; let hi = vec2i(F.res.xy) - 1; var m = 1.0; for (var y = 0; y < 8; y++) { for (var x = 0; x < 8; x++) { m = min(m, textureLoad(tD, clamp(vec2i(p + (vec2f(f32(x), f32(y)) + 0.5) * st), vec2i(0), hi), 0)); } } let v = normalize(rayZ((vec2f(g.xy) + 0.5) / U.n.xy)); textureStore(oT, g.xy, vec4f(min(srcHaze(v, srcIso()), vec3f(60000.0)), min(linDepth(m), 60000.0))); }
#endif
#if LIGHT
@group(3) @binding(2) var tCol: texture_2d<f32>;
@group(3) @binding(3) var tHist: texture_3d<f32>;
@group(3) @binding(4) var tN3: texture_3d<f32>;
@group(3) @binding(5) var oM: texture_storage_3d<rgba16float, write>;
fn n3(p: vec3f, lod: f32) -> vec4f { return textureSampleLevel(tN3, sLinR, p, lod); }
/** fog that the sea wind pushes over the cliff: x extinction (1/m), y metres below its top. The top billows, tongues reach into the streets and dissolve over the warm ground */
fn bank(p: vec3f, far: f32) -> vec2f { let b = A.fogB; if (b.x <= 0.01) { return vec2f(0.0); } let q = p.xz + b.zw; let inl = (p.x + 700.0) * 0.741 - (p.z - 1030.0) * 0.671; if (inl > 1500.0) { return vec2f(0.0); }
  let big = n3(vec3f(q.x / 2048.0, U.o.w * 0.0006, q.y / 2048.0), 0.0).r; let mid = n3(vec3f(q.x / 512.0, p.y / 420.0 - U.o.w * 0.0022, q.y / 512.0), 0.0).r; let top = b.y + (big - 0.5) * 90.0 + (mid - 0.5) * 46.0 + 8.0 * smoothstep(-160.0, 40.0, inl) - max(inl, 0.0) * 0.022; let under = top - p.y; if (under < 0.0) { return vec2f(0.0); }
  let fine = n3(vec3f(q.x / 128.0, p.y / 96.0 - U.o.w * 0.006, q.y / 128.0), far).g; let c = 1.0 - b.x; let cover = smoothstep(c * 0.80, c * 0.80 + 0.24, big * 0.62 + mid * 0.38 + 0.06 * b.x); let edge = smoothstep(0.0, mix(26.0, 7.0, fine), under - (1.0 - fine) * 9.0); let reach = 1.0 - smoothstep(60.0, 1050.0, inl + (mid - 0.5) * 700.0);
  return vec2f(0.017 * min(b.x * 1.7, 1.0) * cover * edge * reach * (0.45 + 1.1 * fine), under); }
fn sunVis(rel: vec3f) -> f32 { let d = length(rel); for (var c = 0u; c < u32(SU.info.x); c++) { if (d < SU.far[c]) { let q = SU.vp[c] * vec4f(rel, 1.0); let uv = q.xy * vec2f(0.5, -0.5) + 0.5; if (all(uv > vec2f(0.002)) && all(uv < vec2f(0.998))) { return textureSampleCompareLevel(tShadow, sCmp, uv, c, q.z + 0.03 / SU.depthR[c]); } } } return farSun(rel + F.cam.xyz); }
/** share of the sky a point in the air sees: irradiance volume near the camera (rooms, passages), city map beyond */
fn skyVis(w: vec3f) -> f32 { let o = mix(0.30, 1.0, openness(w)); if (F.gi.w > 0.0) { let q = (w - F.gi.xyz) / F.gi.w; let k = giEdge(q, 5.0); if (k > 0.0) { let v = textureSampleLevel(tGi0, sLinC, vec3f(q.x / 64.0, clamp(q.y, 0.5, 23.5) / 96.0 + 0.75, q.z / 64.0), 0.0).x; return mix(o, sat(v * 2.0), k); } } return o; }
fn airAt(rel: vec3f, haze: vec3f, iso: vec3f) -> vec4f { let w = rel + F.cam.xyz; let d = length(rel); let v = rel / max(d, 1e-3); let y = max(w.y, 0.0); var s = F.fog.x * exp(-y * F.fog.y);
  if (U.o.z > 0.0 && d < 1500.0) { let q = vec3f(w.x + A.fogB.z, y, w.z + A.fogB.w); let a = n3(q / vec3f(512.0, 260.0, 512.0) + vec3f(0.0, U.o.w * 0.002, 0.0), 0.0).r; let b = n3(q / vec3f(85.33, 60.0, 85.33) + vec3f(0.0, U.o.w * 0.009, 0.0), 0.0).g; s *= max(0.0, 1.0 + U.o.z * smoothstep(1500.0, 700.0, d) * ((a - 0.5) * 2.2 + (b - 0.45) * 1.3)); }
  let bk = bank(w, sat(d / 1500.0) * 2.0); let L = F.sunDir.xyz; let sh = sunVis(rel) * cloudShadow(w); let sv = skyVis(w); let hall = U.k.y < 0.0; let rm = mix(1.0, smoothstep(select(8.0, 46.0, hall), select(15.0, 80.0, hall), d), abs(U.k.y)); /* k.y = env.indoors, below 0 in the halls of landmarks: no sky light in the air of the room around the camera */ let ph = hazePhase(dot(v, L)); let amb = mix(iso * 0.6, haze, sv) * mix(0.12, 1.0, sv) * rm;
  var S = s * htint() * (F.sunLux.rgb * (ph * sh) + amb); if (bk.x > 0.0) { let od = bk.y * 0.010; let ts = exp(-0.42 * od / max(L.y, 0.10)); S += bk.x * (F.sunLux.rgb * (sh * ts * mix(ph, 0.105, 0.45)) + amb * (0.55 + 0.45 * exp(-0.5 * od)) * 1.06); }
  let cl = F.fog.z; S += cl * iso * rm; let g = s + bk.x + cl; if (F.misc.w > 0.0) { S += g * srcCity(w.xz) * (mix(0.4, 1.0, sv) * rm); } return vec4f(S * (1000.0 * U.k.z), g * 1000.0); }
@compute @workgroup_size(4, 4, 4) fn light(@builtin(global_invocation_id) g: vec3u) { let c = textureLoad(tCol, g.xy, 0); let N = U.n.xyz; if (any(vec3f(g) >= N)) { return; } if (f32(g.z) > 0.0 && fogZ(f32(g.z) * U.n.w) > c.a * 1.02) { textureStore(oM, g, UNLIT); return; }
  let iso = srcIso(); let bz = textureLoad(tNoise, vec2i(g.xy) & vec2i(127), 0).x; let p = vec3f(g); let m = p + 0.5; let rm = rayZ(m.xy / N.xy) * fogZ(m.z / N.z); let pp = F.prevViewProjNJ * vec4f(rm + F.camDelta.xyz, 1.0); var h = UNLIT; if (U.o.x > 0.5 && pp.w > 0.05) { let uvw = vec3f(pp.xy / pp.w * vec2f(0.5, -0.5) + 0.5, fogSlice(pp.w)); if (all(uvw.xy > vec2f(0.0)) && all(uvw.xy < vec2f(1.0)) && uvw.z <= 1.0) { h = fin4(textureSampleLevel(tHist, sLinC, uvw, 0.0)); } }
  let fresh = h.a < 0.0; var o = vec4f(0.0); let K = select(1, 3, fresh); for (var k = 0; k < K; k++) { let j = fract(vec3f(U.j.xy + f32(k) * vec2f(0.33, 0.67), bz + U.j.z + f32(k) / f32(K))); o += airAt(rayZ((p.xy + j.xy * 2.2 - 0.6) / N.xy) * fogZ((p.z + j.z) / N.z), c.rgb, iso); } o /= f32(K);
  if (!fresh) { h = vec4f(h.rgb * U.k.w, h.a); o = mix(h, o, U.j.w); } textureStore(oM, g, clamp(fin4(o), vec4f(0.0), vec4f(60000.0))); }
#endif
#if SUM
@group(3) @binding(2) var tCol: texture_2d<f32>;
@group(3) @binding(3) var tM: texture_3d<f32>;
@group(3) @binding(4) var oV: texture_storage_3d<rgba16float, write>;
/** one hard shadow sample of a lamp */
fn lampLit(s: u32, x: vec3f) -> f32 { let S = SU.loc[s]; if (S.par.w <= 0.0) { return 1.0; } let q = S.vp * vec4f(x, 1.0); if (q.w <= S.par.x) { return 1.0; } let c = q.xy / q.w; if (any(abs(c) > vec2f(0.99))) { return 1.0; } return mix(1.0, textureSampleCompareLevel(tShadow, sCmp, S.rect.xy + (c * vec2f(0.5, -0.5) + 0.5) * S.rect.z, u32(S.rect.w), q.z / q.w * 1.004 + 2e-6), S.par.w); }
/** part of the ray v (metres) inside the cone of spot l, x > y = none. P lamp, tc nearest point of the ray */
fn coneSpan(l: Light, P: vec3f, v: vec3f, tc: f32) -> vec2f { let co = select(l.cosO, 0.15, (l.kind & 64u) != 0u); if (co < 0.05) { return vec2f(-1e6, 1e6); } let m = dot(v, l.dir); let n = dot(P, l.dir); let c2 = co * co; let a0 = m * m - c2; let a = select(a0, 1e-5, abs(a0) < 1e-5); let b = m * n - c2 * tc; let D = b * b - a * (n * n - c2 * dot(P, P)); if (D <= 0.0) { return vec2f(1.0, 0.0); } let s = sqrt(D) / abs(a); let k = b / a; let lo = k - s; let hi = k + s; if (a < 0.0) { return select(vec2f(1.0, 0.0), vec2f(lo, hi), m * k > n); } /* looking along the beam or into it: open towards its far end */ return select(vec2f(-1e6, lo), vec2f(hi, 1e6), m > 0.0); }
/** light that lamp l scatters towards the camera per unit of optical depth, averaged over the piece t0…t1 of the ray v (inverse square law integrated exactly: soft round halos without sparkle; the profile of narrow beams averaged over the piece c of the ray inside the cone, so that a beacon stays one clean beam however thick the slices are). P lamp, tc nearest point, e2 its squared distance */
fn lampAir(l: Light, P: vec3f, v: vec3f, tc: f32, e2: f32, t0: f32, t1: f32, c: vec2f, foot: f32) -> vec3f { let s0 = max(t0, c.x); let s1 = min(t1, c.y); if (s1 <= s0) { return vec3f(0.0); } let x = v * clamp(tc, s0, s1); let q = x - P; let d2 = max(dot(q, q), 1e-4); let r2 = l.range * l.range; if (d2 >= r2) { return vec3f(0.0); } let u = q / sqrt(d2);
  var at = sq(sat(1.0 - sq(d2 / r2))); if ((l.kind & 15u) == 1u) { var k = 0.0; for (var i = 0; i < 3; i++) { let y = v * mix(s0, s1, (f32(i) + 0.5) / 3.0) - P; let ca = dot(y, l.dir) / max(length(y), 1e-4); k += select(sq(smoothstep(l.cosO, l.cosI, ca)), roadBeam(ca), (l.kind & 64u) != 0u); } at *= k / 3.0; } if (at <= 0.0) { return vec3f(0.0); } if (l.box != 0u) { let b = lights[l.box]; let bq = x + F.cam.xyz - b.pos; let be = b.color - abs(vec3f(bq.x * b.dir.x - bq.z * b.dir.z, bq.y, bq.x * b.dir.z + bq.z * b.dir.x)); at *= smoothstep(-0.02, 0.05, min(be.x, min(be.y, be.z))); } if ((l.kind & 16u) != 0u) { at *= F.misc.w; } if ((l.kind & 32u) != 0u) { at *= 0.7 + 0.3 * step(0.1, fract(sin(floor(F.cam.w * 14.0 + l.seed * 50.0) * 91.7) * 4371.3)); }
  let s = (l.kind >> 8u) & 255u; if (s != 0u && at > 0.0) { at *= lampLit(s - 1u, v * (s0 + s1) * 0.5); } if (at <= 0.0) { return vec3f(0.0); } let h = sqrt(e2 + foot * foot + l.radius * l.radius); let a = (atan((s1 - tc) / h) - atan((s0 - tc) / h)) / (h * (t1 - t0)); let g = -dot(u, v); return l.color * (at * a * (hg(g, 0.78) * 0.45 + hg(g, 0.15) * 0.55)); }
var<private> acc: array<vec3f, 96>; var<private> zb: array<f32, 97>;
/** lamps whose reach touches the cone of these 8 × 8 columns: each of the 64 threads tests its share of the list */
var<workgroup> gN: atomic<u32>; var<workgroup> gL: array<u32, 320>;
fn listLamps(wg: vec2u, li: u32) { let c0 = vec2f(wg) * 8.0; let ax = normalize(rayZ((c0 + 4.0) / U.n.xy)); let ca = min(min(dot(ax, normalize(rayZ(c0 / U.n.xy))), dot(ax, normalize(rayZ((c0 + 8.0) / U.n.xy)))), min(dot(ax, normalize(rayZ((c0 + vec2f(8.0, 0.0)) / U.n.xy))), dot(ax, normalize(rayZ((c0 + vec2f(0.0, 8.0)) / U.n.xy))))); let sa = sqrt(max(0.0, 1.0 - ca * ca)); for (var i = 1u + li; i <= u32(U.k.x); i += 64u) { let l = lights[i]; let P = l.pos - F.cam.xyz; let d = dot(P, ax); if (d < -l.range || ((l.kind & 16u) != 0u && F.misc.w <= 0.0)) { continue; } if (sqrt(max(dot(P, P) - d * d, 0.0)) * ca - d * sa > l.range) { continue; } let k = atomicAdd(&gN, 1u); if (k < 320u) { gL[k] = i; } } }
@compute @workgroup_size(8, 8) fn sum(@builtin(global_invocation_id) g: vec3u, @builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) { if (U.o.y > 0.0) { listLamps(wg.xy, li); } workgroupBarrier(); let nl = min(atomicLoad(&gN), 320u); if (any(vec2f(g.xy) >= U.n.xy)) { return; } let N = u32(U.n.z); let uv = (vec2f(g.xy) + 0.5) / U.n.xy; let ray = rayZ(uv); let len = length(ray); let v = ray / len; let far = textureLoad(tCol, g.xy, 0).a * 1.02; let foot = F.camR.w / U.n.x; for (var k = 0u; k <= N; k++) { zb[k] = select(fogZ(f32(k) * U.n.w), 0.0, k == 0u); }
  // every lamp visits only the slices it reaches
  { for (var i = 0u; i < nl; i++) { let l = lights[gL[i]]; let P = l.pos - F.cam.xyz; let tc = dot(P, v); let e2 = max(dot(P, P) - tc * tc, 0.0); let w2 = l.range * l.range - e2; if (w2 <= 0.0) { continue; } let hw = sqrt(w2); var cs = vec2f(-1e6, 1e6); if ((l.kind & 15u) == 1u) { cs = coneSpan(l, P, v, tc); if (cs.x >= cs.y) { continue; } } let a1 = min(min(tc + hw, cs.y) / len, far); let a0 = max(tc - hw, cs.x) / len; if (a1 <= 0.0 || a0 >= a1) { continue; } let k0 = u32(fogSlice(max(a0, FOGN)) * U.n.z); let k1 = min(u32(fogSlice(a1) * U.n.z), N - 1u); for (var k = k0; k <= k1; k++) { acc[k] += lampAir(l, P, v, tc, e2, zb[k] * len, zb[k + 1u] * len, cs, foot * 0.5 * (zb[k] + zb[k + 1u])); } } }
  var T = 1.0; var L = vec3f(0.0); var last = vec4f(0.0); let ek = 0.001 / U.k.z;
  for (var k = 0u; k < N; k++) { var m = textureLoad(tM, vec3u(g.xy, k), 0); if (m.a < 0.0) { m = last; } last = m; let s = m.a * 0.001; let ds = (zb[k + 1u] - zb[k]) * len; let q = m.rgb * ek / max(s, 1e-9) + acc[k] * U.o.y; let t = exp(-s * ds); let th = sqrt(t); var o = vec4f(L + T * q * (1.0 - th), T * th); L += T * q * (1.0 - t); T *= t; if (k + 1u == N) { o = vec4f(L, T); } textureStore(oV, vec3u(g.xy, k), vec4f(min(o.rgb, vec3f(60000.0)), o.a)); } }
#endif
