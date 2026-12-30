// The city around the play area: one box per real building, three visible faces built in the vertex shader, façade drawn procedurally.
#include "frame.wgsl"
#include "world_out.wgsl"
struct Cell { o: vec4f }                                             // xy = world x,z of the cell
@group(1) @binding(0) var<storage, read> B: array<u32>;
@group(1) @binding(1) var<uniform> C: Cell;
#if SHADOW
struct PassU { vp: mat4x4f, info: vec4f }
@group(2) @binding(0) var<uniform> PU: PassU;
#endif
struct V { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) @interpolate(flat) n: vec3f, @location(2) uv: vec2f, @location(3) cur: vec3f, @location(4) prev: vec3f, @location(5) @interpolate(flat) q: vec4f, @location(6) @interpolate(flat) k: vec2u }
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
fn s16(v: u32) -> f32 { return f32(i32(v << 16u) >> 16u); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let a = B[ii * 3u]; let b = B[ii * 3u + 1u]; let c = B[ii * 3u + 2u]; let ctr = vec2f(s16(a), s16(a >> 16u)) * 0.25; let y0 = s16(b) * 0.125; let h = f32((b >> 16u) & 255u) * 0.5; let yaw = f32(b >> 24u) * PI / 256.0; let w = f32(c & 255u) * 0.25; let d = f32((c >> 8u) & 255u) * 0.25;
  let ux = vec3f(cos(yaw), 0.0, -sin(yaw)); let uz = vec3f(sin(yaw), 0.0, cos(yaw)); let base = vec3f(ctr.x, y0, ctr.y) - F.cam.xyz; let face = vi / 6u; let q = CORNER[vi % 6u]; var p: vec3f; var n: vec3f; var uv: vec2f; var len = 0.0;
#if SHADOW
  let eye = F.sunDir.xyz * 1e5;
#else
  let eye = -base;
#endif
  let sx = select(-1.0, 1.0, dot(eye, ux) >= 0.0); let sz = select(-1.0, 1.0, dot(eye, uz) >= 0.0);
  if (face == 0u) { p = base + ux * (q.x * 2.0 - 1.0) * w + uz * (q.y * 2.0 - 1.0) * d + vec3f(0.0, h, 0.0); n = vec3f(0.0, 1.0, 0.0); uv = vec2f((q.x * 2.0 - 1.0) * w, (q.y * 2.0 - 1.0) * d); }
  else if (face == 1u) { p = base + ux * sx * w + uz * (q.x * 2.0 - 1.0) * d + vec3f(0.0, q.y * h, 0.0); n = ux * sx; uv = vec2f(q.x * 2.0 * d, q.y * h); len = 2.0 * d; }
  else { p = base + uz * sz * d + ux * (q.x * 2.0 - 1.0) * w + vec3f(0.0, q.y * h, 0.0); n = uz * sz; uv = vec2f(q.x * 2.0 * w, q.y * h); len = 2.0 * w; }
  var o: V; o.rel = p; o.n = n; o.uv = uv; o.q = vec4f(w, d, h, len); o.k = vec2u(c >> 16u, face * 2u + select(0u, 1u, select(sz, sx, face == 1u) > 0.0));
#if SHADOW
  o.pos = PU.vp * vec4f(p, 1.0); o.pos.z = min(o.pos.z, 1.0);
#else
  o.pos = F.viewProj * vec4f(p, 1.0); o.cur = clipNow(p); o.prev = clipPrev(p);
#endif
  return o; }
#if !SHADOW
/** wall colours of ordinary Lima buildings (linear): cream, white, sand, grey plaster, bare brick, faded ochre, salmon, pale green */
const PAL = array<vec3f, 12>(vec3f(0.56, 0.50, 0.39), vec3f(0.62, 0.60, 0.55), vec3f(0.48, 0.40, 0.29), vec3f(0.36, 0.35, 0.33), vec3f(0.30, 0.165, 0.105), vec3f(0.50, 0.36, 0.17), vec3f(0.46, 0.27, 0.19), vec3f(0.37, 0.42, 0.34), vec3f(0.42, 0.40, 0.36), vec3f(0.55, 0.53, 0.50), vec3f(0.31, 0.29, 0.26), vec3f(0.33, 0.38, 0.43));
@fragment fn fs(i: V) -> GOut {
  let seed = f32(i.k.x & 255u); let hue = i.k.x >> 8u; let face = i.k.y >> 1u; let r = fract(vec4f(seed, seed, seed, seed) * vec4f(0.6180, 0.7548, 0.5698, 0.8191) + vec4f(0.1, 0.4, 0.7, 0.2)); let dist = length(i.rel); let dux = vec2f(dpdx(i.uv.x), dpdy(i.uv.x)); let duy = vec2f(dpdx(i.uv.y), dpdy(i.uv.y));
  var wall = PAL[(hue * 12u) >> 8u] * mix(0.78, 1.08, r.x); let wp = i.rel + F.cam.xyz; var alb = wall; var rough = 0.88; var em = vec3f(0.0); var ao = 1.0; var sky = 1.0;
  if (hue == 255u && i.q.x < 1.0) { alb = select(vec3f(0.62), vec3f(0.55, 0.05, 0.03), fract(i.uv.y / 9.0) < 0.5); return packW(alb, 1.0, i.n, 0.6, 0.0, 0u, 0u, 0.0, 1.0, i.cur, i.prev, em, i.pos.xy); } // mast
  if (face == 0u) { // roof: dusty screed, patches, tanks, washing lines, parapet
    let n1 = vnoise(wp.xz * 0.9 + seed); let n2 = vnoise(wp.xz * 0.23); alb = mix(vec3f(0.30, 0.275, 0.24), vec3f(0.40, 0.375, 0.335), n1) * mix(0.72, 1.1, n2); alb = mix(alb, vec3f(0.27, 0.14, 0.09), step(0.84, r.y) * 0.75);
    let g = floor(wp.xz / 2.6); let hs = hash21(g + seed); let f = abs(fract(wp.xz / 2.6) - 0.5); let near = 1.0 - smoothstep(500.0, 1500.0, dist); if (max(f.x, f.y) < 0.27 && hs > 0.90) { alb = mix(alb, select(vec3f(0.06, 0.06, 0.065), vec3f(0.5, 0.5, 0.5), hs > 0.955), near); }
    let e = min(i.q.x - abs(i.uv.x), i.q.y - abs(i.uv.y)); alb = mix(alb, wall * 0.9, (1.0 - smoothstep(0.16, 0.22 + dist * 0.0012, e)) * near);
  } else {
    let fl = mix(2.75, 3.2, r.y); let nf = max(1.0, floor(i.q.z / fl)); let fh = i.q.z / nf; let bay = mix(2.5, 4.2, r.z); let nb = max(1.0, floor(i.q.w / bay)); let bw = i.q.w / nb; let c = vec2f(i.uv.x / bw, i.uv.y / fh); let id = floor(c); let f = fract(c); let hb = hash21(id + vec2f(seed * 1.7, f32(i.k.y) * 13.0));
    let blank = (face == 1u && r.w < 0.62) || (nb < 1.5 && r.w < 0.3); let fw = max(length(dux) / bw, length(duy) / fh); let lod = smoothstep(0.35, 1.1, fw);
    let sz = vec2f(mix(0.24, 0.40, r.x), mix(0.22, 0.33, r.z)); let e = (sz - abs(f - vec2f(0.5, 0.53))) / max(fw, 0.02); let m = sat(min(e.x, e.y) * 1.2 + 0.5); let cover = 4.0 * sz.x * sz.y; let win = mix(m, cover, lod) * select(1.0, 0.0, blank);
    if (blank) { alb = mix(wall, vec3f(0.33, 0.21, 0.15), step(0.5, r.y) * 0.8) * (0.86 + 0.2 * vnoise(vec2f(i.uv.x * 0.7, i.uv.y * 0.25) + seed)); }
    alb *= 1.0 - 0.22 * vnoise(vec2f(i.uv.x * 1.3 + seed, i.uv.y * 0.12)) * smoothstep(0.2, 1.0, i.uv.y / i.q.z); alb *= mix(0.82, 1.0, smoothstep(0.0, 0.03 + fw, abs(f.y - 0.02)));
    if (id.y < 0.5 && r.y > 0.55 && !blank) { alb = mix(alb, vec3f(0.16, 0.15, 0.145), 0.6); }
    alb = mix(alb, vec3f(0.028, 0.032, 0.036), win * 0.94); rough = mix(0.88, 0.12, win * (1.0 - lod)); ao = mix(0.5, 1.0, sat(i.uv.y / 7.0)); sky = mix(0.55, 1.0, sat(i.uv.y / 9.0));
    let lampsOn = F.misc.w; if (lampsOn > 0.001) { let t = F.misc.y; let late = select(1.0, 0.35, t > 0.5 && t < 5.5); let lit = step(1.0 - 0.30 * late, hb); let col = mix(vec3f(1.0, 0.70, 0.40), vec3f(0.92, 0.96, 1.0), step(0.72, fract(hb * 7.3))); em += col * 26.0 * mix(lit * m, 0.30 * late * cover, lod) * select(1.0, 0.0, blank) * lampsOn; em += alb * F.lampCol.rgb * (3.6 * exp(-i.uv.y / 5.5)) * lampsOn; } }
  return packW(alb, ao, i.n, rough, 0.0, 0u, 0u, 0.0, sky, i.cur, i.prev, em, i.pos.xy); }
#endif
