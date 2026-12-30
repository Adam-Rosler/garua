// Fur near the camera: shells over the skin of an animal, drawn from the tips to the roots so that the depth test saves work. Every strand keeps its root on the skin
// (a cell of a grid in the bind pose) through all shells: it leaves the skin along the normal and bends over towards the comb direction. Strands meet in tufts.
#include "frame.wgsl"
#include "scene.wgsl"
#include "gout.wgsl"
struct FurU { id: u32, mat: u32, n: f32, len: f32, cell: f32, droop: f32, clump: f32, grow: f32, sway: vec3f, wet: f32, lean: f32, seed: f32, up: f32, lay: f32 }
@group(3) @binding(0) var<uniform> U: FurU;
struct VI { @builtin(instance_index) k: u32, @location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) c: vec4f, @location(4) j: vec4u, @location(5) w: vec4f }
struct VO { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) comb: vec3f, @location(4) cur: vec3f, @location(5) prev: vec3f, @location(6) p: vec3f, @location(7) bn: vec3f, @location(8) @interpolate(flat) h: f32 }
fn row(a: vec4f, b: vec4f, c: vec4f, p: vec3f) -> vec3f { return vec3f(dot(a.xyz, p), dot(b.xyz, p), dot(c.xyz, p)); }
@vertex fn vs(v: VI) -> VO {
  let I = instances[U.id]; var a = mat3x4f(); var b = mat3x4f(); var o: VO;
  for (var k = 0; k < 4; k++) { let w = v.w[k]; if (w > 0.0) { let j = v.j[k] * 3u; let c = I.bone + 4u + j; let d = I.bonePrev + j; a += mat3x4f(bones[c], bones[c + 1u], bones[c + 2u]) * w; b += mat3x4f(bones[d], bones[d + 1u], bones[d + 2u]) * w; } }
  // the shells lie closer together near the skin: short coats (face, legs) get their share of them
  let h = pow((U.n - f32(v.k) - 0.55) / U.n, 1.35); let L = U.len * U.grow * step(0.5, v.c.w); let up = U.up * (1.0 - 0.45 * U.wet) * h;
  let q = vec4f(v.p + (v.n.xyz * up + v.c.xyz * ((U.lay + U.droop * h) * h)) * L, 1.0);
  let p = vec3f(dot(a[0], q), dot(a[1], q), dot(a[2], q)); let pp = vec3f(dot(b[0], q), dot(b[1], q), dot(b[2], q));
  let n = vec3f(dot(a[0].xyz, v.n.xyz), dot(a[1].xyz, v.n.xyz), dot(a[2].xyz, v.n.xyz)); let c = vec3f(dot(a[0].xyz, v.c.xyz), dot(a[1].xyz, v.c.xyz), dot(a[2].xyz, v.c.xyz));
  let sw = U.sway * (h * h * L); let rel = row(I.r0, I.r1, I.r2, p) + sw + vec3f(I.r0.w, I.r1.w, I.r2.w) - F.cam.xyz; let prel = row(I.p0, I.p1, I.p2, pp) + sw + (vec3f(I.p0.w, I.p1.w, I.p2.w) - (F.cam.xyz - F.camDelta.xyz));
  o.n = normalize(row(I.r0, I.r1, I.r2, n)); o.comb = row(I.r0, I.r1, I.r2, c) + U.sway * 0.4; o.rel = rel; o.uv = v.uv; o.p = v.p; o.bn = v.n.xyz; o.h = h;
  o.pos = F.viewProj * vec4f(rel, 1.0); let e = F.viewProjNJ * vec4f(rel, 1.0); let g = F.prevViewProjNJ * vec4f(prel, 1.0); o.cur = e.xyw; o.prev = g.xyw; return o; }
/** the skin seen along the main axis of its normal */
fn plane(p: vec3f, n: vec3f) -> vec2f { let a = abs(n); if (a.x >= a.y && a.x >= a.z) { return p.zy; } if (a.y >= a.z) { return p.xz + 7.0; } return p.xy + 13.0; }
/** middle of the nearest tuft (xy) and a random number */
fn tuft(q: vec2f) -> vec3f { let b = floor(q - 0.5); var m = 9.0; var o = vec3f(0.0); for (var i = 0u; i < 4u; i++) { let c = b + vec2f(f32(i & 1u), f32(i >> 1u)); let r = hash22(c + U.seed); let p = c + 0.5 + (r - 0.5) * 0.7; let d = dot(q - p, q - p); if (d < m) { m = d; o = vec3f(p, fract(r.x * 7.3 + r.y)); } } return o; }
fn gone(p: vec2f, f: f32) -> bool { let g = ign(p); return select(g > f, g < 1.0 + f, f < 0.0); }
@fragment fn fs(i: VO) -> GOut {
  let M = materials[U.mat]; let I = instances[U.id]; let mb = F.debug.y; let dx = dpdx(i.uv) * mb; let dy = dpdy(i.uv) * mb; let fx = length(dpdx(i.p)); let fy = length(dpdy(i.p));
  if ((I.flags & IF_FADE) != 0u && gone(i.pos.xy, I.fade)) { discard; }
  let orm = texO(M.tO, i.uv, dx, dy); let mask = orm.a; if (mask < 0.025) { discard; }
  let il = unpack4x8unorm(I.light); let wet = max(U.wet, F.weather.x * il.w * 0.55); let h = i.h; let bn = normalize(i.bn); let noise = ignS(i.pos.xy);
  // strands are never thinner than a pixel: with distance the grid gets coarser, step by step and dithered
  let foot = max(min(fx, fy), max(fx, fy) * 0.35); let cs = U.cell * exp2(floor(max(0.0, log2(foot * 1.25 / U.cell)) + noise));
  let q0 = plane(i.p, bn); let cl = max(U.clump, cs * 2.5); let C = tuft(q0 / cl); let k = 1.0 - min(U.lean + wet * 0.25, 0.8) * h * h; let q = (C.xy + (q0 / cl - C.xy) / k) * cl;
  let g = q / cs; let id = floor(g); let r = hash22(id + U.seed); let d = length(fract(g) - 0.5 - (r - 0.5) * 0.30); let H = mask * (0.45 + 0.55 * r.y) * (0.84 + 0.30 * C.z); let t = h / max(H, 1e-3);
  // where the hair is shorter than a few pixels there is nothing to see between the strands
  let see = U.grow * smoothstep(0.6, 4.5, mask * U.len * U.up / foot);
  if (i.h > 0.03) { if (t > 1.0) { discard; } let rad = max(mix(0.80, 0.66 - 0.44 * t, see), 0.55 * foot / cs); if (d > rad) { discard; } }
  let u = min(t, 1.0); var a = vec3f(M.avg); if (M.tA != 0u) { a = texA(M.tA, i.uv, dx, dy).rgb; }
  // dark roots, light tips; every strand has its own shade
  a *= M.base.rgb * mix(1.0, (0.70 + 0.38 * u) * (0.92 + 0.16 * r.x), see) * mix(1.0, 0.58, wet);
  let n = normalize(i.n); let v = -normalize(i.rel); let cw = i.comb - n * dot(i.comb, n); let T = normalize(n * U.up + cw * (U.lay + 2.0 * U.droop * h) + vec3f(1e-5)); let side = normalize(cross(T, n) + cross(cw + vec3f(1e-4, 0.0, 0.0), n) * 0.5 + vec3f(1e-6));
  let N0 = normalize(n - T * (dot(n, T) * 0.30 * see) + side * ((r.x * 2.0 - 1.0) * 0.32 * see) + v * 0.16);
  // light creeps round a coat through the outer hair: no hard line between day and shade
  let N = normalize(N0 + F.sunDir.xyz * (0.42 * sqrt(u) * see * smoothstep(0.35, -0.55, dot(N0, F.sunDir.xyz)))); let alb = clamp(a, vec3f(0.0), vec3f(0.95)); let rough = mix(clamp(orm.g * M.rough, 0.56, 0.85), 0.36, wet); let ao = orm.r * mix(1.0, 0.58 + 0.42 * sqrt(u), see);
  let room = alb * (F.interior.rgb * (il.x * il.x) + F.lampCol.rgb * (F.interior.w * il.y * il.y)) * ao / PI; // light baked into the room, as in material.wgsl
  return packG(alb, ao, N, rough, 0.0, SH_FUR, GF_MOVING | GF_THIN, u, il.w, motion(i.cur, i.prev), room * EX.cur, i.pos.xy); }
