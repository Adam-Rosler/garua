// Cables between poles, and lamp posts, poles and masts beyond the distance of their models: ribbons that face the camera, never thinner than a pixel.
// Thick ones are written into the G-buffer (lit, moving and reflected like everything else); below SPLIT of a pixel they are blended over the finished picture with their exact coverage.
#include "frame.wgsl"
struct Stroke { a: vec4f, b: vec4f, q: vec4f, r: vec4f }
const SPLIT = 0.42; const HALF = 0.62; // half width of a ribbon in the G-buffer (pixels)
#if CULL
struct CU { cam: vec4f, planes: array<vec4f, 6>, p: vec4f /* number, distance where models end, size of a pixel at 1 m, zoom */ }
@group(0) @binding(0) var<uniform> U: CU;
@group(0) @binding(1) var<storage, read> S: array<Stroke>;
@group(0) @binding(2) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(3) var<storage, read_write> list: array<u32>;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let id = g.x; let n = u32(U.p.x); if (id >= n) { return; } let s = S[id]; let A = s.a.xyz - U.cam.xyz; let B = s.b.xyz - U.cam.xyz; let ab = B - A; let t = clamp(-dot(A, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); let d = max(0.3, length(A + ab * t) - s.q.x);
  if (s.q.w > 0.5) { if (length(s.r.xyz - U.cam.xyz) - 1.5 < U.p.y) { return; } } if (s.r.w < -1.5) { return; }
  let r = max(s.a.w, s.b.w); let px = U.p.z; if (r / (d * px) < 0.02) { return; }
  let c = (A + B) * 0.5 - vec3f(0.0, s.q.x * 0.5, 0.0); let R = length(ab) * 0.5 + s.q.x + r + 0.2; for (var p = 0u; p < 6u; p++) { let q = U.planes[p]; if (dot(q.xyz, c) + q.w < -R) { return; } }
  var l = 3u; if (s.q.x > 0.001) { let z = d * U.p.w; l = select(select(2u, 1u, z < 170.0), 0u, z < 48.0); }
  if (r > SPLIT * HALF * px * d) { put(l, id); } if (min(s.a.w, s.b.w) < SPLIT * HALF * px * (max(length(A), length(B)) + s.q.x)) { put(l + 4u, id); }
}
fn put(l: u32, id: u32) { let k = atomicAdd(&args[l * 4u + 1u], 1u); list[l * u32(U.cam.w) + k] = id; }
#else
#if FWD
#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "atmo_haze.wgsl"
#else
#include "world_out.wgsl"
#endif
@group(1) @binding(0) var<storage, read> S: array<Stroke>;
@group(1) @binding(1) var<storage, read> list: array<u32>;
#if !FWD
@group(1) @binding(2) var tH: texture_2d<f32>;   // last picture (EX.prev): what is behind a thin line is taken from beside it
#endif
struct V { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) u: f32, @location(2) @interpolate(flat) side: vec3f, @location(3) cov: f32, @location(4) cur: vec3f, @location(5) prev: vec3f, @location(6) @interpolate(flat) kind: u32, @location(7) bg: vec3f, @location(8) off: vec2f }
override SEG: f32 = 1.0;
fn at(s: Stroke, t: f32, time: f32) -> vec3f { let k = 4.0 * t * (1.0 - t); var p = mix(s.a.xyz, s.b.xyz, t); let sag = s.q.x; if (sag > 0.0) { let h = normalize(vec3f(s.b.z - s.a.z, 0.0, s.a.x - s.b.x) + vec3f(1e-5, 0.0, 0.0)); let g = sin(time * 0.31 + s.q.z * 9.0 + s.a.x * 0.02); let w = F.wind.z * (0.35 + 0.65 * g * g); let sw = (sin(time * 1.35 + s.q.z * 40.0) * 0.6 + sin(time * 2.3 + s.q.z * 71.0) * 0.4) * w * 0.32; p.y -= sag * k * (1.0 - 0.12 * abs(sw)); p += h * sag * k * sw; } return p; }
const ALB = array<vec3f, 7>(vec3f(0.022, 0.022, 0.023), vec3f(0.028, 0.027, 0.026), vec3f(0.035, 0.034, 0.033), vec3f(0.30, 0.21, 0.09), vec3f(0.30, 0.285, 0.26), vec3f(0.045, 0.047, 0.05), vec3f(0.27, 0.28, 0.285));
#if FWD
struct W { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) x: f32 /* pixels from the middle */, @location(2) @interpolate(flat) tg: vec3f, @location(3) r: f32 /* half width in pixels */, @location(4) @interpolate(flat) kind: u32 }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> W {
  let s = S[list[ii]]; let t = f32(vi >> 1u) / SEG; let e = f32(vi & 1u) * 2.0 - 1.0; let now = F.cam.w; let rel = at(s, t, now) - F.cam.xyz; let tg = normalize(at(s, min(1.0, t + 0.02), now) - at(s, max(0.0, t - 0.02), now) + vec3f(0.0, 1e-5, 0.0)); let d = max(length(rel), 0.05); let side = normalize(cross(tg, rel / d) + vec3f(1e-6, 0.0, 0.0));
  let px = 2.0 * F.camU.w / F.res.y * d; let r = mix(s.a.w, s.b.w, t) / px; var o: W; o.x = (r + 0.9) * e; o.r = r; o.rel = rel + side * o.x * px; o.pos = F.viewProj * vec4f(o.rel, 1.0); o.tg = tg; o.kind = u32(s.q.y); return o; }
/** light on the visible half of a round line, averaged over its width */
@fragment fn fs(i: W) -> @location(0) vec4f {
  if (i.r >= SPLIT * HALF) { discard; } let c = clamp(i.r + 0.5 - abs(i.x), 0.0, min(1.0, 2.0 * i.r)); if (c < 0.004) { discard; }
  let v = -normalize(i.rel); let f = normalize(v - i.tg * dot(v, i.tg)); let L = F.sunDir.xyz; let lp = L - i.tg * dot(L, i.tg); let sl = max(length(lp), 1e-4); let cp = clamp(dot(f, lp / sl), -1.0, 1.0); let ph = acos(cp); let dif = sl * 0.25 * ((PI - ph) * cp + sin(ph));
  let sun = F.sunLux.rgb * (sunShadow(i.rel, f, 0.5) * cloudShadow(i.rel + F.cam.xyz)); let am = ambient(i.rel, normalize(f + vec3f(0.0, 0.2, 0.0))); let up = ambient(i.rel, vec3f(0.0, 1.0, 0.0)); let e = mix(am.e, up.e, 0.25);
  let a = ALB[i.kind]; var col = a / PI * (e + sun * dif * 1.27); col += (e / PI) * 0.055 + sun * 0.006 * pow(1.0 - 0.5 * ph / PI, 6.0) * sl; // skin of the cable: a little mirror of sky and sun
  return vec4f(aerial(i.rel, i.pos.xy * F.res.zw, col * EX.cur) * c, c); }
#else
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let s = S[list[ii]]; let t = f32(vi >> 1u) / SEG; let e = f32(vi & 1u) * 2.0 - 1.0; let now = F.cam.w; let p = at(s, t, now); let rel = p - F.cam.xyz; let q = at(s, min(1.0, t + 0.02), now) - at(s, max(0.0, t - 0.02), now); let tg = normalize(q + vec3f(0.0, 1e-5, 0.0)); let d = max(length(rel), 0.05); let side = normalize(cross(tg, rel / d) + vec3f(1e-6, 0.0, 0.0));
  let px = 2.0 * F.camU.w / F.res.y * d; let r = mix(s.a.w, s.b.w, t); let w = max(r, px * HALF); let o = side * w * e; var v: V; v.rel = rel + o; v.pos = F.viewProj * vec4f(v.rel, 1.0); v.u = e; v.side = side; v.cov = r / w; v.cur = clipNow(v.rel); let pp = at(s, t, now - F.camDelta.w) - F.cam.xyz; v.prev = clipPrev(pp + o); v.kind = u32(s.q.y);
  let far = rel / d * 4000.0; v.bg = (F.prevViewProjNJ * vec4f(far + F.camDelta.xyz, 1.0)).xyw; let c0 = clipNow(rel); let c1 = clipNow(rel + side * px * 4.0); var n2 = c1.xy / max(c1.z, 1e-3) - c0.xy / max(c0.z, 1e-3); let ar = F.out.x / F.out.y; n2.x *= ar; n2 = normalize(n2 + vec2f(1e-6, 0.0)); v.off = vec2f(n2.x, -n2.y) / F.out.xy; return v; }
fn beside(uv: vec2f) -> vec3f { return textureSampleLevel(tH, sLinC, uv, 0.0).rgb; }
@fragment fn fs(i: V) -> GOut {
  let v = -normalize(i.rel); let f = normalize(v - i.side * dot(v, i.side)); let n = normalize(i.side * i.u * 0.92 + f * sqrt(max(0.05, 1.0 - i.u * i.u * 0.85))); let k = i.kind; let rough = select(select(0.55, 0.85, k == 4u), 0.38, k == 3u || k == 6u); var a = ALB[k]; var metal = select(0.0, 1.0, k == 3u); var em = vec3f(0.0);
  if (i.cov < SPLIT) { discard; }
  if (i.cov < 0.985) { // thinner than a pixel: the pixel shows the line in front of what is next to it. No dither, so depth and motion are steady
    let uv = i.bg.xy / max(i.bg.z, 1e-3) * vec2f(0.5, -0.5) + 0.5; let o = i.off * (1.3 * F.out.y * F.res.w + 2.2); let A = beside(uv + o); let B = beside(uv - o); let H = beside(uv); var b = select(B, A, lum(abs(A - H)) < lum(abs(B - H))) / max(EX.prev, 1e-9); if (F.misc.x < 2.0) { b = F.skyLux.rgb * 0.32; } em = b * (1.0 - i.cov); a *= i.cov; if (k < 3u) { metal = 1.0; a *= 1.4; } }
  return packW(a, 1.0, n, rough, metal, 0u, GF_THIN, 0.0, 1.0, i.cur, i.prev, em, i.pos.xy); }
#endif
#endif
