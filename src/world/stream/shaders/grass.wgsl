// Real blades of grass around the camera: a compute pass plants them from the growing map (positions never change), the vertex shader bends them in wind and under feet.
#include "frame.wgsl"
struct GU { o: vec4f /* window corner x z, reach, blades per m² */, n: vec4u /* cells per level, moving things */, base: vec4u /* first cell per level */, cap: vec4u /* blade limit per level */, first: vec4u, push: array<vec4f, 16> /* x z radius, y */ }
struct Blade { xz: u32, y: f32, a: u32, b: u32 } // a: facing, height, lean, hue  b: push x z, dryness, random
// Both the plant and draw pipelines specialise the same blade range.
override LEVEL: u32 = 0u;
#if PLANT
@group(1) @binding(0) var<uniform> U: GU;
@group(1) @binding(1) var<storage, read> CE: array<vec4f>;            // x z of the 4 m cell, texture layer, -
@group(1) @binding(2) var<storage, read_write> BL: array<Blade>;
@group(1) @binding(3) var<storage, read_write> AR: array<atomic<u32>>;
@group(1) @binding(4) var tM: texture_2d_array<f32>;
@group(1) @binding(5) var tH: texture_2d_array<f32>;
fn h2(a: u32, b: u32) -> vec2f { var h = (a * 0x27d4eb2du) ^ (b * 0x165667b1u); h = (h ^ (h >> 15u)) * 0x2c1b3c6du; h = (h ^ (h >> 12u)) * 0x297a2d39u; h ^= h >> 15u; let k = (h * 0x9e3779b1u) ^ (h >> 11u); return vec2f(f32(h & 0xffffu), f32(k >> 16u)) / 65536.0; }
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u, @builtin(workgroup_id) wg: vec3u) {
  if (g.y >= U.n[LEVEL]) { return; } let c = CE[U.base[LEVEL] + g.y]; let i = g.x; let seed = u32(i32(c.x) + 65536) * 2654435u + u32(i32(c.y) + 65536); let r = h2(seed, i); let r2 = h2(i + 977u, seed ^ 0x5bd1e995u);
  let xz = c.xy + fract(vec2f(f32(i) * 0.7548776662, f32(i) * 0.5698402910) + r * 0.31 + h2(seed, 7u)) * 4.0; let loc = xz - floor(c.xy / 128.0) * 128.0; let lay = i32(c.z);
  let m = u32(textureLoad(tM, vec2i(loc * 4.0), lay, 0).r * 255.0 + 0.5); let kind = m & 7u; if (kind == 0u) { return; } let edge = f32((m >> 3u) & 15u);
  let hp = loc * 2.0; let ip = vec2i(floor(hp)); let f = hp - floor(hp); let hc = vec4f(textureLoad(tH, ip, lay, 0).r, textureLoad(tH, ip + vec2i(1, 0), lay, 0).r, textureLoad(tH, ip + vec2i(0, 1), lay, 0).r, textureLoad(tH, ip + vec2i(1, 1), lay, 0).r); let y = mix(mix(hc.x, hc.y, f.x), mix(hc.z, hc.w, f.x), f.y);
  let rel = vec3f(xz.x, y, xz.y) - F.cam.xyz; let d = length(rel); let R = U.o.z; if (d > R) { return; }
  let n1 = vnoise(xz * 0.33); let n2 = vnoise(xz * 1.7 + 9.0); var dens = U.o.w / (1.0 + pow(d / 7.0, 1.6)); var h = 0.05; var dry = 0.05; var lean = 0.45; var wild = 0.0;
  if (kind == 1u) { h = mix(0.038, 0.075, n2 * 0.6 + n1 * 0.4); dry = 0.05 + 0.16 * smoothstep(0.62, 0.9, n1); dens *= mix(0.72, 1.0, n2); }
  else if (kind == 2u) { h = mix(0.035, 0.085, n2); dry = 0.10 + 0.40 * smoothstep(0.45, 0.85, n1); dens *= mix(0.45, 1.0, smoothstep(0.15, 0.55, n2 + n1 * 0.3)); }
  else if (kind == 3u) { h = mix(0.05, 0.11, n2); dry = 0.06; }
  else if (kind == 4u) { wild = 1.0; let t = smoothstep(0.42, 0.75, vnoise(xz * 1.1 + 3.0)); h = mix(0.06, 0.34, t * (0.4 + 0.6 * r2.x)); dry = 0.45 + 0.35 * n1; dens *= 0.10 + 0.40 * t; lean = 0.6; }
  else { h = 0.03; dry = 0.0; dens *= 0.8; lean = 0.25; }
  dens *= smoothstep(-0.5, 3.0, edge + r2.y - 0.5) * 0.75 + 0.25; h *= mix(0.62, 1.0, smoothstep(0.0, 4.0, edge)) * mix(0.72, 1.18, r.x); if (f32(i) >= dens * 16.0) { return; }
  h *= 1.0 - smoothstep(R * 0.72, R, d); let clip = F.viewProj * vec4f(rel + vec3f(0.0, h * 0.5, 0.0), 1.0); let mg = clip.w * 1.02 + 0.35; if (clip.w < -0.3 || abs(clip.x) > mg || abs(clip.y) > mg) { return; }
  var ps = vec2f(0.0); for (var k = 0u; k < U.n.w; k++) { let q = U.push[k]; let e = xz - q.xy; let l = length(e); let w = 1.0 - smoothstep(q.z * 0.55, q.z, l); if (w > 0.0 && abs(q.w - y) < 0.7) { ps += e / max(l, 0.02) * w; } } let pl = length(ps); if (pl > 1.0) { ps /= pl; }
  // The allocator doubles as the indirect draw count. Return an overflow
  // reservation so the draw cannot run into the next level's blade records.
  let count = LEVEL * 5u + 1u;
  let slot = atomicAdd(&AR[count], 1u);
  if (slot >= U.cap[LEVEL]) { atomicSub(&AR[count], 1u); return; }
  let width = min(5.8, sqrt(U.o.w / max(dens, 1.0))) * select(1.0, 0.8, kind == 5u) * mix(1.0, 0.75, wild); let q = (xz - U.o.xy) / 256.0;
  BL[U.first[LEVEL] + slot] = Blade(pack2x16unorm(q), y, pack4x8unorm(vec4f(r2.x, h / 0.5, lean * (0.45 + 0.9 * r2.y), width / 6.0)), pack4x8unorm(vec4f(ps * 0.5 + 0.5, dry, r.y))); }
#else
#include "scene.wgsl"
#include "world_out.wgsl"
const SEG = ${SEG}u; const BN = ${BN}u; const VB = 2u * SEG + 1u;    // segments of a blade, blades per record
@group(2) @binding(0) var<uniform> U: GU;
@group(2) @binding(1) var<storage, read> BL: array<Blade>;
@group(2) @binding(2) var<uniform> MU: vec4u;                         // lawn and wild material
struct V { @builtin(position) pos: vec4f, @location(0) t: f32, @location(1) n: vec3f, @location(2) @interpolate(flat) col: vec4f /* tint, share of straw */, @location(3) cur: vec3f, @location(4) prev: vec3f, @location(5) @interpolate(flat) mat: u32, @location(6) @interpolate(flat) at: vec2f }
fn gust(p: vec2f, t: f32) -> vec2f { let d = F.wind.xy; let w = dot(p, d) * 0.55 - t * (1.6 + F.wind.z * 2.2); let a = 0.5 + 0.5 * sin(w + 1.7 * vnoise(p * 0.22)); let b = vnoise(p * 0.45 - d * t * 1.9); return d * F.wind.z * (0.35 * a + 0.75 * b * b) + vec2f(sin(t * 5.1 + p.x * 7.0), cos(t * 4.3 + p.y * 9.0)) * 0.03 * (0.4 + F.wind.z); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  // firstInstance is zero even on devices without indirect-first-instance.
  let b = BL[U.first[LEVEL] + ii]; let xz0 = unpack2x16unorm(b.xz) * 256.0 + U.o.xy; let a = unpack4x8unorm(b.a); let e = unpack4x8unorm(b.b); let bi = f32(vi / VB); let v = vi % VB; let r3 = fract(vec3f(e.w * 13.73 + bi * 0.618, e.w * 7.91 + bi * 0.377, e.w * 23.17 + bi * 0.713));
  let wide = a.w * 6.0; let h = a.y * 0.5 * mix(0.72, 1.12, r3.y); let ang = a.x * TAU + bi * (TAU / f32(BN)) + r3.x * 1.3; let fa = vec3f(sin(ang), 0.0, cos(ang)); let xz = xz0 + fa.xz * (0.006 + 0.026 * r3.z) * (0.5 + 0.5 * wide); let tip = v == 2u * SEG; let t = f32(v / 2u) / f32(SEG); let sd = select(f32(v & 1u) * 2.0 - 1.0, 0.0, tip);
  let root = vec3f(xz.x, b.y - 0.006, xz.y) - F.cam.xyz; let push = (e.xy * 2.0 - 1.0) * step(0.02, length(e.xy * 2.0 - 1.0)); let pk = min(length(push), 1.0); let lean = a.z * mix(0.5, 1.35, r3.z) * (1.0 - pk); let t2 = t * t;
  let w0 = gust(xz0, F.cam.w) * h * 3.4 * t2; let w1 = gust(xz0, F.cam.w - F.camDelta.w) * h * 3.4 * t2; let c = fa * (h * lean * t2) + vec3f(0.0, h * (t - 0.30 * lean * t2) * (1.0 - 0.80 * pk), 0.0) + vec3f(push.x, 0.0, push.y) * h * t * 0.9;
  var side = vec3f(fa.z, 0.0, -fa.x); side = normalize(mix(side, F.camR.xyz * select(-1.0, 1.0, dot(side, F.camR.xyz) >= 0.0), 0.45)); let wd = 0.0021 * wide * (1.0 - t * 0.5) * (1.0 + h * 3.0) * mix(0.8, 1.2, r3.x); let rel = root + c + side * (sd * wd);
  var o: V; let q0 = rel + vec3f(w0.x, -length(w0) * 0.35, w0.y); let q1 = rel + vec3f(w1.x, -length(w1) * 0.35, w1.y); o.pos = F.viewProj * vec4f(q0, 1.0); o.cur = clipNow(q0); o.prev = clipPrev(q1); o.t = t; o.at = xz0;
  let tan = normalize(fa * (2.0 * lean * t) + vec3f(0.0, 1.0 - 0.6 * lean * t, 0.0)); var n = cross(side, tan); if (dot(n, -rel) < 0.0) { n = -n; } o.n = normalize(n * 0.42 + vec3f(0.0, 1.0, 0.0) + side * (sd * 0.3));
  o.mat = select(MU.x, MU.y, e.z > 0.42); let k = fract(e.w * 7.31 + bi * 0.37); o.col = vec4f(mix(vec3f(0.80, 0.88, 0.74), vec3f(1.20, 1.14, 1.04), k) * 1.06, select(0.0, 0.50 + 0.4 * k, fract(e.w + bi * 0.29) < e.z)); return o; }
@fragment fn fs(i: V) -> GOut { let mac = textureSampleLevel(tGrime, sLinR, i.at / 27.0, 0.0).r; let m2 = textureSampleLevel(tGrime, sLinR, i.at / 4.3 + 0.17, 1.0).g; let base = materials[i.mat].avg * materials[i.mat].base.rgb; var c = mix(base * i.col.rgb, vec3f(0.27, 0.215, 0.10), i.col.a) * (1.0 + (mac - 0.5) * 0.30 + (m2 - 0.5) * 0.13);
  c = mix(vec3f(lum(c)), c, 0.86) * vec3f(1.05, 0.98, 1.0); return packW(c * mix(0.60, 1.20, i.t), mix(0.45, 1.0, sqrt(i.t)), normalize(i.n), 0.85, 0.0, SH_TERRAIN, GF_THIN, 0.0, 251.0 / 255.0 /* lawn: gets its colour from the tone pass */, i.cur, i.prev, vec3f(0.0), i.pos.xy); }
#endif
