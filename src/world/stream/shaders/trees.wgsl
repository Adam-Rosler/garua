// All trees of the district beyond the reach of their meshes: one camera-facing quad per tree with a hemi-octahedral picture of the real model (docs/formats/veg.md).
struct Rec { p: vec3f, sc: f32, yaw: f32, vi: u32 /* variant, 256 = hidden */, tint: u32, born: f32 /* time its mesh appeared, 1e9 = no mesh */ }
struct Var { c: vec3f, hw: f32, hh: f32, dr: f32, dist: f32, mr: f32, org: vec2f, cell: vec2f, gut: vec2f, mat: u32, my: f32 }
#if CULL
struct Cu { cam: vec4f /* w = time */, n: vec4u /* trees, views, entries per view */, view: array<vec4f, 5> /* max distance, lod scale, shadow, smallest size */, planes: array<vec4f, 30> }
@group(0) @binding(0) var<uniform> U: Cu;
@group(0) @binding(1) var<storage, read> R: array<Rec>;
@group(0) @binding(2) var<storage, read> VT: array<Var>;
@group(0) @binding(3) var<storage, read_write> A: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> L: array<u32>;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let id = g.x; if (id >= U.n.x) { return; } let t = R[id]; if ((t.vi & 256u) != 0u) { return; } let v = VT[t.vi & 255u];
  let c = t.p - U.cam.xyz + vec3f(0.0, v.my * t.sc, 0.0); let r = v.mr * t.sc; let d = max(0.0, length(c) - r * 0.3);
  for (var w = 0u; w < U.n.y; w++) {
    let V = U.view[w]; if (d > V.x || r < V.w * d) { continue; } var ok = true; for (var p = 0u; p < 6u; p++) { let q = U.planes[w * 6u + p]; if (dot(q.xyz, c) + q.w < -r) { ok = false; break; } } if (!ok) { continue; }
    let ld = d * V.y / max(t.sc, 0.2); var s = smoothstep(v.dist * 0.88, v.dist * 0.98, ld); if (t.born > 1e8) { s = 1.0; } else if (w == 0u) { s = max(s, 1.0 - (U.cam.w - t.born) * 2.2); } else if (s < 0.5) { s = 0.0; }
    if (s <= 0.0) { continue; } let k = atomicAdd(&A[w * 4u + 1u], 1u); if (k < U.n.z) { L[w * U.n.z + k] = id | (u32(sat01(s) * 127.0) << 25u); }
  }
}
fn sat01(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
#else
#include "frame.wgsl"
#include "scene.wgsl"
#include "world_out.wgsl"
@group(2) @binding(0) var<storage, read> R: array<Rec>;
@group(2) @binding(1) var<storage, read> VT: array<Var>;
@group(2) @binding(2) var<storage, read> L: array<u32>;
#if SHADOW
struct PassU { vp: mat4x4f, info: vec4f }
@group(3) @binding(0) var<uniform> PU: PassU;
#endif
// ---- impostor maths: tools/assets/veg/impostor.wgsl
const IMP_N = 7.0;
fn impDir(ij: vec2f) -> vec3f { let q = ij / (IMP_N - 1.0) * 2.0 - 1.0; let x = (q.x + q.y) * 0.5; let z = (q.x - q.y) * 0.5; return normalize(vec3f(x, max(1.0 - abs(x) - abs(z), 0.0), z)); }
fn impGrid(d: vec3f) -> vec2f { let e = vec3f(d.x, max(d.y, 0.0), d.z); let s = 1.0 / max(abs(e.x) + abs(e.y) + abs(e.z), 1e-5); return (vec2f(e.x + e.z, e.x - e.z) * s * 0.5 + 0.5) * (IMP_N - 1.0); }
fn impRight(d: vec3f) -> vec3f { let h = vec2f(d.z, -d.x); let l = length(h); return select(vec3f(1.0, 0.0, 0.0), vec3f(h.x / l, 0.0, h.y / l), l > 1e-3); }
fn impHalfH(m: Var, d: vec3f) -> f32 { return m.hh * sqrt(max(1.0 - d.y * d.y, 0.0)) + m.hw * abs(d.y); }
struct Hit { uv: vec2f, ok: f32 }
fn impUV(m: Var, eye: vec3f, p: vec3f, ij: vec2f, h: f32) -> Hit { let D = impDir(ij); let Rr = impRight(D); let V = cross(D, Rr); let r = p - eye; let k = dot(r, D); let t = (dot(m.c - eye, D) + h * m.dr) / select(k, -1e-4, abs(k) < 1e-4); let s = eye + r * t - m.c; let u = vec2f(dot(s, Rr) / m.hw, -dot(s, V) / impHalfH(m, D)) * 0.5 + 0.5; return Hit(m.org + ij * m.cell + m.gut + clamp(u, vec2f(0.0), vec2f(1.0)) * (m.cell - 2.0 * m.gut), select(0.0, 1.0, all(u > vec2f(0.0)) && all(u < vec2f(1.0)))); }
fn impNormal(ij: vec2f, xy: vec2f) -> vec3f { let D = impDir(ij); let Rr = impRight(D); let n = xy * 2.0 - 1.0; return Rr * n.x + cross(D, Rr) * n.y + D * sqrt(max(1.0 - dot(n, n), 0.0)); }
struct V { @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) @interpolate(flat) eye: vec3f, @location(2) @interpolate(flat) fa: vec4f, @location(3) @interpolate(flat) fb: vec4f, @location(4) @interpolate(flat) w: vec4f, @location(5) @interpolate(flat) k: vec2u, @location(6) @interpolate(flat) cs: vec2f, @location(7) cur: vec3f, @location(8) prev: vec3f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let e = L[ii]; let t = R[e & 0x1ffffffu]; let m = VT[t.vi & 255u]; let c = cos(t.yaw); let s = sin(t.yaw); let base = t.p - F.cam.xyz; let q = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0))[vi];
#if SHADOW
  let S = F.sunDir.xyz; let eye = m.c + vec3f(S.x * c - S.z * s, S.y, S.x * s + S.z * c) * 4000.0;
#else
  let b = -base / t.sc; let eye = vec3f(b.x * c - b.z * s, b.y, b.x * s + b.z * c);
#endif
  let d = normalize(eye - m.c); let Rr = impRight(d); let U = cross(d, Rr); var p = m.c + Rr * (q.x * m.hw * 1.02) + U * (q.y * impHalfH(m, d) * 1.02); var o: V; o.p = p; o.eye = eye;
#if SHADOW
  p -= d * m.hw * 0.85; // behind the crown, so that a tree does not lie in its own shadow
#endif
  let g = clamp(impGrid(d), vec2f(0.0), vec2f(IMP_N - 1.0001)); let f0 = floor(g); let f = g - f0; o.fa = vec4f(f0, f0 + select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), f.x > f.y)); let w = vec3f(1.0 - max(f.x, f.y), abs(f.x - f.y), min(f.x, f.y)); let px = m.hh * t.sc * F.res.y / max(length(base) * F.camU.w, 0.1); o.fb = vec4f(f0 + 1.0, px, f32(e >> 25u) / 127.0); o.w = vec4f(w * w / dot(w, w), 0.0); o.k = vec2u(t.vi & 255u, t.tint); o.cs = vec2f(c, s);
  var rel = vec3f(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * t.sc + base;
#if SHADOW
  o.pos = PU.vp * vec4f(rel, 1.0); if (PU.info.x > 0.5) { o.pos.z = min(o.pos.z, 1.0); }
#else
  let k = sat(p.y / max(m.hh * 2.0, 1.0)); let amp = k * k * F.wind.z * 0.32; let gust = 0.5 + 0.5 * sin(F.cam.w * 0.7 + t.p.x * 0.035 + t.p.z * 0.041); rel += vec3f(F.wind.x, 0.0, F.wind.y) * amp * gust;
  o.pos = F.viewProj * vec4f(rel, 1.0); o.cur = clipNow(rel); o.prev = clipPrev(rel);
#endif
  return o; }
#if SHADOW
@fragment fn fs(i: V) { let m = VT[i.k.x]; let M = materials[m.mat]; let u = impUV(m, i.eye, i.p, i.fa.xy, 0.0); let dx = dpdx(u.uv); let dy = dpdy(u.uv); if (texA(M.tA, u.uv, dx, dy).a * u.ok < 0.45) { discard; } }
#else
@fragment fn fs(i: V) -> GOut {
  let m = VT[i.k.x]; let M = materials[m.mat]; let F3 = array<vec2f, 3>(i.fa.xy, i.fa.zw, i.fb.xy); var u: array<Hit, 3>; var dx: array<vec2f, 3>; var dy: array<vec2f, 3>;
  for (var k = 0; k < 3; k++) { u[k] = impUV(m, i.eye, i.p, F3[k], 0.0); } for (var k = 0; k < 3; k++) { dx[k] = dpdx(u[k].uv); dy[k] = dpdy(u[k].uv); }
  if (i.fb.w < 0.995 && ign(i.pos.xy) > i.fb.w) { discard; }
  var a = 0.0; var col = vec3f(0.0); var n = vec3f(0.0); var orm = vec3f(0.0); var W = i.w.xyz;
  if (i.fb.z < 46.0) { let r = ign(i.pos.xy + 31.0); W = select(select(vec3f(0.0, 0.0, 1.0), vec3f(0.0, 1.0, 0.0), r < W.x + W.y), vec3f(1.0, 0.0, 0.0), r < W.x); } // small on screen: one of the three views per pixel, chosen by its weight
  for (var k = 0; k < 3; k++) { if (W[k] < 0.01) { continue; } var h = u[k]; if (i.fb.z >= 46.0) { let z = texO(M.tO, h.uv, dx[k], dy[k]).a * 2.0 - 1.0; h = impUV(m, i.eye, i.p, F3[k], z * 0.8); } let c = texA(M.tA, h.uv, dx[k], dy[k]); let w = W[k] * c.a * h.ok; if (w <= 0.0) { continue; } a += w; col += c.rgb * w; n += impNormal(F3[k], texN(M.tN, h.uv, dx[k], dy[k])) * w; orm += texO(M.tO, h.uv, dx[k], dy[k]).rgb * w; }
  if (a < 0.42) { discard; } col /= a; orm /= a; n = normalize(n + vec3f(0.0, 1e-4, 0.0)); let nw = vec3f(n.x * i.cs.x + n.z * i.cs.y, n.y, -n.x * i.cs.y + n.z * i.cs.x); let tc = unpack4x8unorm(i.k.y).rgb;
  return packW(col * tc * tc * vec3f(0.98, 0.99, 0.86) * (0.685 + 0.63 * vnoise(vec2f(i.p.x - i.p.z, i.p.y) * 0.85 + f32(i.k.y & 255u))), orm.r, nw, max(orm.g, 0.5), 0.0, SH_FOLIAGE, GF_THIN, max(orm.b, 0.3), 1.0, i.cur, i.prev, vec3f(0.0), i.pos.xy); }
#endif
#endif
