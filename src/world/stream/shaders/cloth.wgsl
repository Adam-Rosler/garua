// Cloth that hangs in the wind: flags on poles, banners between two arms. A grid per piece, bent in the vertex shader; the wind of each piece comes from the processor.
#include "frame.wgsl"
#include "scene.wgsl"
#include "world_out.wgsl"
struct Rec { p: vec3f, sc: f32, d: vec4f /* direction the wind blows to, now and in the last frame */, size: vec4f /* length, height, height of the lower edge, distance of the hoist from the axis */, w: vec4f /* wind m/s now, before, phase now, before */, uA: vec4f /* u = x + y * s + z * t */, vA: vec4f, k: vec4u /* material, kind, seed, tint */, lt: vec4f /* day, lamp, sky, yaw */ }
@group(2) @binding(0) var<storage, read> R: array<Rec>;
#if SHADOW
struct PassU { vp: mat4x4f, info: vec4f }
@group(3) @binding(0) var<uniform> PU: PassU;
#endif
/** s 0..1 from the hoist to the fly end, t 0..1 from the lower to the upper edge → metres from the foot of the pole */
fn sheet(r: Rec, s: f32, t: f32, d: vec2f, v: f32, ph: f32) -> vec3f {
  let L = r.size.x; let H = r.size.y; let sd = f32(r.k.z) * 0.61803; let y = r.size.z + H * t;
  if (r.k.y == 1u) { // banner: held above and below, bellies out and trembles
    let c = cos(r.lt.w); let q = sin(r.lt.w); let ax = vec2f(c, -q); let nn = vec2f(q, c); let push = dot(d, nn) * v; let belly = sin(3.14159 * t) * (0.35 + 0.65 * s);
    let z = belly * (clamp(push * 0.028, -0.2, 0.2) + 0.012 * sin(ph * 0.9 + sd + t * 5.0) * min(v, 8.0) * 0.4) + 0.006 * min(v, 9.0) * s * sin(ph * 2.3 + t * 9.0 + s * 4.0); let x = r.size.w + L * s; return vec3f(ax.x * x + nn.x * z, y, ax.y * x + nn.y * z); }
  let x = L * s; let lift = smoothstep(0.7, 6.2, v); let sag = mix(1.30, 0.09, lift); let a = sag * (0.86 + 0.26 * s) + 0.10 * lift * sin(ph * 0.37 + sd) * s;
  let k = 6.2832 / (L * mix(0.50, 0.86, lift)); let amp = L * (0.030 + 0.062 * lift) * pow(s, 0.8) * (1.0 - 0.25 * lift * t);
  var z = amp * (sin(k * x - ph + y * 1.25 + sd) + 0.36 * sin(k * 2.17 * x - ph * 1.71 + y * 2.6 + sd * 5.0) + 0.16 * lift * sin(k * 4.3 * x - ph * 3.1 - y * 4.0 + sd * 9.0));
  z += 0.10 * L * s * lift * sin(ph * 0.29 + sd * 3.0) + 0.05 * L * (1.0 - lift) * s * sin(y * 5.0 + sd * 7.0); let X = r.size.w + x * cos(a) * (1.0 - 0.07 * lift * s); let Y = y - x * sin(a) + 0.035 * L * lift * s * s * sin(ph * 0.61 + t * 2.0 + sd);
  return vec3f(d.x * X - d.y * z, Y, d.y * X + d.x * z); }
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) n: vec3f, @location(2) cur: vec3f, @location(3) prev: vec3f, @location(4) @interpolate(flat) id: u32 }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let r = R[ii]; let c = vi / 6u; let q = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u))[vi % 6u]; let g = vec2f(f32(c % ${NX}u + q.x) / ${NX}.0, f32(c / ${NX}u + q.y) / ${NY}.0);
  let P = sheet(r, g.x, g.y, r.d.xy, r.w.x, r.w.z); let ex = sheet(r, g.x + 0.012, g.y, r.d.xy, r.w.x, r.w.z) - P; let ey = sheet(r, g.x, g.y + 0.012, r.d.xy, r.w.x, r.w.z) - P; var o: V; o.id = ii; o.n = normalize(cross(ex, ey) + vec3f(0.0, 1e-7, 0.0)); let mp = vec2f(r.size.x * g.x, r.size.y * g.y); o.uv = vec2f(r.uA.x + r.uA.y * mp.x + r.uA.z * mp.y, r.vA.x + r.vA.y * mp.x + r.vA.z * mp.y);
  let rel = P * r.sc + r.p - F.cam.xyz;
#if SHADOW
  o.pos = PU.vp * vec4f(rel, 1.0); if (PU.info.x > 0.5) { o.pos.z = min(o.pos.z, 1.0); }
#else
  let B = sheet(r, g.x, g.y, r.d.zw, r.w.y, r.w.w) * r.sc + r.p - F.cam.xyz; o.pos = F.viewProj * vec4f(rel, 1.0); o.cur = clipNow(rel); o.prev = clipPrev(B);
#endif
  return o; }
#if SHADOW
#else
@fragment fn fs(i: V, @builtin(front_facing) front: bool) -> GOut {
  let r = R[i.id]; let M = materials[r.k.x]; let dx = dpdx(i.uv); let dy = dpdy(i.uv); let t = unpack4x8unorm(r.k.w).rgb; let a = texA(M.tA, i.uv, dx, dy); let o = texO(M.tO, i.uv, dx, dy); var n = normalize(i.n); if (!front) { n = -n; }
  // thin cloth against the sun glows in its own colour
  let c = a.rgb * M.base.rgb * t * t; let back = c * c * F.sunLux.rgb * (sat(-dot(n, F.sunDir.xyz)) * 0.30 / PI);
  return packW(c, mix(1.0, o.r, 0.6), n, clamp(o.g * M.rough, 0.45, 1.0), 0.0, SH_CLOTH, GF_THIN, 0.55, r.lt.z, i.cur, i.prev, back, i.pos.xy); }
#endif
