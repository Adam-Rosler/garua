#include "frame.wgsl"
// box-projected decals written into the G-buffer before lighting. Pipelines: MUL (stains, soot, skids, damp) and alpha (everything opaque)
struct Dec { pos: vec3f, alpha: f32, q: vec4f, half: vec3f, kind: u32, tint: vec3f, uvm: f32, uv: vec4f, t0: f32, life: f32, grow: f32, far: f32, c0: f32, c1: f32, k0: f32, k1: f32, press: f32, soft: f32, pad: vec2f } // kind: bits 0-7 texture set, 8-9 blend override (1 mul 2 alpha 3 wet), 10 blood, 11 strip, 12 body
struct Kind { layer: f32, wA: f32, wN: f32, wR: f32, hs: f32, h0: f32, tile: f32, blend: f32 }
struct DU { time: f32, rain: f32, aniso: f32, n: f32 }
@group(1) @binding(0) var<uniform> U: DU;
@group(1) @binding(1) var<storage, read> D: array<Dec>;
@group(1) @binding(2) var<storage, read> VI: array<u32>;
@group(1) @binding(3) var<storage, read> K: array<Kind, 128>;
@group(1) @binding(4) var gD: texture_depth_2d;
@group(1) @binding(5) var tN: texture_2d<f32>;
@group(1) @binding(6) var tA: texture_2d<f32>;
@group(1) @binding(7) var dA: texture_2d_array<f32>;
@group(1) @binding(8) var dN: texture_2d_array<f32>;
@group(1) @binding(9) var dO: texture_2d_array<f32>;
@group(1) @binding(10) var sD: sampler;
fn rotI(q: vec4f, v: vec3f) -> vec3f { let u = -q.xyz; return v + 2.0 * cross(u, cross(u, v) + q.w * v); }
fn rot(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
struct DV { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) id: u32, @location(1) @interpolate(flat) f: vec4f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> DV {
  var o: DV; let id = VI[ii]; let d = D[id]; let kd = K[d.kind & 255u]; let age = U.time - d.t0; let w0 = d.pos - F.cam.xyz; let dist = length(w0); var a = d.alpha; if (d.life > 0.0) { a *= sat((d.life - age) / min(12.0, d.life * 0.25)); } else if (d.life < 0.0) { a *= sat(-age / d.life); } a *= 1.0 - smoothstep(d.far * 0.8, d.far, dist); o.id = id; o.pos = vec4f(0.0, 0.0, -1.0, 1.0); if (kd.layer < 0.0 || a <= 0.003) { return o; }
  var h = d.half; if (d.grow > 0.0) { let t = sat(age / d.grow); h = vec3f(h.xy * mix(0.22, 1.0, 1.0 - pow(1.0 - t, 2.4)), h.z); }
  // unit cube, 36 vertices
  let fc = vi / 6u; let c = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0))[vi % 6u]; let s = select(-1.0, 1.0, (fc & 1u) == 0u); var p: vec3f; switch (fc >> 1u) { case 0u: { p = vec3f(s, c.x * s, c.y); } case 1u: { p = vec3f(c.y, s, c.x * s); } default: { p = vec3f(c.x * s, c.y, s); } }
  let e = vec3f(h.x, h.y + max(abs(d.c0), abs(d.c1)) * h.x, h.z); o.pos = F.viewProj * vec4f(w0 + rot(d.q, p * e), 1.0); o.f = vec4f(a, h); return o; }
struct GO { @location(0) a: vec4f, @location(1) n: vec4f, @location(2) m: vec4f, @location(3) h: vec4f }
@fragment fn fs(i: DV) -> GO {
  let px = vec2i(i.pos.xy); let z = textureLoad(gD, px, 0); if (z <= 0.0) { discard; } let d = D[i.id]; let kd = K[d.kind & 255u]; let h = i.f.yzw; let uv = i.pos.xy * F.res.zw; let rel = relFromDepth(uv, z); let o = d.pos - F.cam.xyz; let l = rotI(d.q, rel - o); let strip = (d.kind & 2048u) != 0u;
  if (abs(l.x) > h.x || abs(l.z) > h.z || l.y < -h.y + l.x * d.c0 || l.y > h.y + l.x * d.c1) { discard; }
  let bn = octDec(textureLoad(tN, px, 0).xy); let bx = rot(d.q, vec3f(0.0, 0.0, 1.0)); let nd = dot(bn, bx); var a = i.f.x * smoothstep(0.12, 0.42, nd) * (1.0 - smoothstep(0.65, 1.0, abs(l.z) / h.z)); if (a <= 0.002) { discard; }
  // analytic footprint: neighbouring pixel rays cut with the plane of the decal
  let k = dot(bx, rel); let rx = relFromDepth(uv + vec2f(F.res.z, 0.0), z); let ry = relFromDepth(uv + vec2f(0.0, F.res.w), z); let dnx = dot(bx, rx); let dny = dot(bx, ry); let lx = rotI(d.q, rx * clamp(k / select(dnx, -1e-4, abs(dnx) < 1e-4), 0.5, 2.0) - o).xy; let ly = rotI(d.q, ry * clamp(k / select(dny, -1e-4, abs(dny) < 1e-4), 0.5, 2.0) - o).xy;
  let sc = vec2f(0.5, -0.5) / h.xy * d.uv.xy; var t = (l.xy / h.xy * vec2f(0.5, -0.5) + 0.5) * d.uv.xy + d.uv.zw; if (strip) { t.y = d.uv.w + (l.y + h.y) * d.uv.y; } let gx = (lx - l.xy) * select(sc, vec2f(sc.x, d.uv.y), strip) * 0.72; let gy = (ly - l.xy) * select(sc, vec2f(sc.x, d.uv.y), strip) * 0.72;
  let ly0 = i32(kd.layer); let dist = length(rel); if (kd.hs > 0.0018 && dist < 7.0 && !strip) { let v = rotI(d.q, -rel / dist); let s = v.xy / max(v.z, 0.28) * vec2f(0.5, -0.5) / h.xy * d.uv.xy; let t0 = t; for (var j = 0; j < 4; j++) { let hh = (textureSampleLevel(dO, sD, t, ly0, 0.0).a - kd.h0) * kd.hs * d.press; t = mix(t, t0 + s * hh, 0.7); } }
  if (kd.tile != 1.0) { t.x = clamp(t.x, 0.002, 0.998); } if (kd.tile != 2.0) { t.y = clamp(t.y, 0.002, 0.998); }
  let A = textureSampleGrad(dA, sD, t, ly0, gx, gy); let O = textureSampleGrad(dO, sD, t, ly0, gx, gy); let N = textureSampleGrad(dN, sD, t, ly0, gx, gy).xy * 2.0 - 1.0; var al = A.a; if (strip) { al = sat(al * (1.0 + d.soft)); } else if (d.soft > 0.0) { al = smoothstep(d.soft, min(1.0, d.soft + 0.35), al); }
  if (strip) { let y = (l.y + h.y) / (2.0 * h.y); al *= mix(d.k0, d.k1, sat(y)); } a *= al; if (a <= 0.003) { discard; }
  let ov = (d.kind >> 8u) & 3u; let blend = select(kd.blend, f32(ov) - 1.0, ov != 0u); var c = A.rgb * d.tint; var ro = O.g; var wR = kd.wR; var wN = kd.wN; var wA = kd.wA; if (ov == 2u) { c = d.tint; wA = 1.0; } if (d.uvm > 0.0) { ro = d.uvm; wR = 1.0; }
  // blood: a thin film lets the light through to the plaster and back, so it is bright red; a deep pool is almost black and mirror-smooth. Dries to brown, thin parts first
  if ((d.kind & 1024u) != 0u) { let lying = sat(bx.y); let th = smoothstep(0.5, 0.95, al); let dry = sat((U.time - d.t0 - 10.0 - 60.0 * th * lying) / 180.0); c *= mix(mix(2.6, 0.85, lying), mix(1.25, 0.26, lying), th); c = mix(c, vec3f(dot(c, vec3f(0.62, 0.3, 0.1))) * vec3f(1.0, 0.40, 0.28), dry); ro = mix(mix(mix(0.55, 0.26, lying), mix(0.44, 0.075, lying), th * th), 0.6, dry); }
  else { c *= mix(1.0, O.r, 0.85); }
  var out: GO; let old = textureLoad(tA, px, 0).rgb;
#if MUL
  var kA = a * wA; if (blend > 1.5) { let th = mix(0.95, 0.40, U.rain); var damp = smoothstep(th - 0.28, th - 0.10, a); var pool = smoothstep(th, th + 0.15, a); if (ov == 3u) { damp = sat(a * 1.35); pool = damp * 0.6; wR = 1.0; } c = vec3f(0.55); kA = damp; ro = mix(0.35, 0.05, pool); a = max(damp * 0.8, pool); wN = pool * 0.8; } let fac = 1.0 - kA * (1.0 - min(c, vec3f(1.0)));
  out.a = vec4f(c * kA, kA); out.h = vec4f(fac, 1.0); out.m = vec4f(0.0);
#else
  let kA = a * wA; out.a = vec4f(c, kA); out.h = vec4f(clamp((mix(old, c, kA) + 0.002) / (old + 0.002), vec3f(0.0), vec3f(12.0)), 1.0); out.m = vec4f(O.b * wA, 0.0, 0.0, kA);
#endif
  // normal: relief of the decal on the (mostly flattened) surface; roughness
  let nz = sqrt(max(0.0, 1.0 - dot(N, N))); let nb = normalize(mix(bn, bx, wN * 0.8 * smoothstep(0.7, 0.95, nd))); let T = rot(d.q, vec3f(1.0, 0.0, 0.0)); let B = rot(d.q, vec3f(0.0, 1.0, 0.0)); let nn = normalize(T * N.x * d.press + B * N.y * d.press + nb * nz); let n2 = normalize(mix(bn, nn, wN)); let br = textureLoad(tN, px, 0).z; out.n = vec4f(octEnc(n2), mix(br, ro, wR), a); return out; }
