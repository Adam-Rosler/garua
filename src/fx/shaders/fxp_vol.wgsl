#include "frame.wgsl"
#include "fxp_common.wgsl"
// volumetric sprites: six-way light maps of simulated clouds, motion-vector frame blending, soft thickness against the scene.
// Two passes: smoke, dust and big fire at low resolution below temporal AA; layers marked `sharp` (threads and drops of water, small flames, threads of smoke) at output resolution after it (SHARP), unless they fill the picture
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read> P: array<Part>;
@group(1) @binding(2) var<storage, read> LY: array<Layer>;
@group(1) @binding(3) var<storage, read> SO: array<u32>;
@group(1) @binding(4) var<storage, read> LO: array<u32>;
@group(1) @binding(5) var<storage, read> FB: array<vec4f>;   // flipbook records (3 vec4 each), then frame rectangles
@group(1) @binding(6) var tA: texture_2d_array<f32>;
@group(1) @binding(7) var tB: texture_2d_array<f32>;
@group(1) @binding(8) var tV: texture_2d_array<f32>;
@group(1) @binding(9) var tZ: texture_depth_2d;   // SHARP: full depth, else the low resolution one
#if SHARP
@group(1) @binding(10) var tG: texture_3d<f32>;
#include "fxp_dens.wgsl"
/** what the smoke between the lens and a sprite of radius r lets through: this pass is drawn over all smoke, so its sprites are thinned out instead of being covered */
fn clearTo(rel: vec3f, dist: f32, r: f32) -> f32 { let d = -rel / max(dist, 1e-3); var t = 1.15 * r; var s = max(0.45 * r, 0.3); var od = 0.0; for (var i = 0; i < 7; i++) { if (t + 0.5 * s > dist) { break; } od += dens(rel + F.cam.xyz + d * (t + 0.5 * s), s) * s; t += s; s *= 1.8; } return exp(-od); }
#endif
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec3f /* z: distance along the view axis */, @location(1) @interpolate(flat) e0: vec3f, @location(2) @interpolate(flat) e1: vec3f, @location(3) @interpolate(flat) e2: vec3f, @location(4) @interpolate(flat) e3: vec3f, @location(5) @interpolate(flat) e4: vec3f, @location(6) @interpolate(flat) e5: vec3f, @location(7) @interpolate(flat) ft: vec3f, @location(8) @interpolate(flat) fl: vec3f, @location(9) @interpolate(flat) col: vec4f, @location(10) @interpolate(flat) fr: vec4f, @location(11) @interpolate(flat) k: vec4f, @location(12) @interpolate(flat) th: vec4f, @location(13) @interpolate(flat) hot: vec4f, @location(14) @interpolate(flat) bs: vec4f }
fn flip(i: u32) -> Flip { let a = FB[i * 3u]; let b = FB[i * 3u + 1u]; let c = FB[i * 3u + 2u]; return Flip(u32(a.x), u32(a.y), u32(a.z), u32(a.w), b.xy, b.zw, c.x, c.y, c.z, c.w, fract(a.x) * 2.0); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let slot = SO[ii]; let p = P[slot]; let L = LY[p.layer & 1023u]; let rel = p.pos - F.cam.xyz; let M = sprAxes(p, L.flags, rel); let f = flip(L.tex); let s = curSize(p, L.grow); let fp = flipPos(p, L.flip, L.flags, f); let ra = FB[f.rect0 + u32(fp.x)]; let rb = FB[f.rect0 + min(u32(fp.y), f.frames - 1u)]; let lo = min(ra.xy - ra.zw, rb.xy - rb.zw); let hi = max(ra.xy + ra.zw, rb.xy + rb.zw); var foot = 0.0; if ((L.flags & FL_UPRIGHT) != 0u && lo.y > -0.05) { foot = hi.x * 0.8 * sat(dot(M[1], -normalize(rel))); } let q = mix(vec2f(lo.x, lo.y - foot), hi, vec2f(f32(vi & 1u), f32(vi >> 1u)));
  var o: VO; let z0 = dot(rel, F.camF.xyz); let pc = M[0] * q.x * s * L.grow.z + M[1] * q.y * s; var w = rel + pc; let dist = length(rel); let th = s * L.look.x * 0.62; let pull = min(th * 0.8, max(dist - 0.12, 0.0) * 0.7); w *= (dist - pull) / max(dist, 1e-3);
#if SHARP
  o.pos = F.viewProjNJ * vec4f(w, 1.0);
#else
  o.pos = F.viewProj * vec4f(w, 1.0);
#endif
  let b = slot * 8u; o.e0 = e5un(LO[b]); o.e1 = e5un(LO[b + 1u]); o.e2 = e5un(LO[b + 2u]); o.e3 = e5un(LO[b + 3u]); o.e4 = e5un(LO[b + 4u]); o.e5 = e5un(LO[b + 5u]); o.ft = e5un(LO[b + 6u]); o.fl = e5un(LO[b + 7u]); let c = unpack4x8unorm(p.color); let t = p.age / p.life; o.col = vec4f(c.rgb * c.rgb * mix(L.col0.rgb, L.col1.rgb, sat(t / max(L.col1.w, 1e-3))), f.gain);
  let zc = max(z0 + dot(pc, F.camF.xyz), 0.02); o.uv = vec3f(q, zc); var en = envl(p, L.fade); var q2 = 1.0; if ((L.flags & FL_THIN) != 0u) { let x = select(sat(p.age / p.life / max(L.fade.x, 1e-5)), 1.0, L.fade.x <= 0.0); let a = max(x * x * (3.0 - 2.0 * x), 1e-4); let left = sat(en / a); q2 = left * left; en = a * smoothstep(0.0, 0.06, left); } en *= jetFade(p, L.flags, rel); /* smoke spreads: its optical depth falls, not the opacity of the picture */ var near = sat((dist - 0.12) / (0.55 * s + 0.35)); if ((L.flags & (FL_SHARP | FL_VEL)) == (FL_SHARP | FL_VEL)) { near *= 1.0 - smoothstep(3.0, 7.0, s * (hi.x - lo.x) * L.grow.z / (f.cell.x * 2048.0) / max(z0, 0.1) * U.misc.y * F.out.y * F.res.w); } // a bundle of threads flying at the lens: its drops would become snowballs, single drops take over
  var share = select(0.0, 1.0, (L.flags & FL_SHARP) != 0u && U.misc.z > 0.0); if (share > 0.0) { share = U.misc.z - U.misc.z * smoothstep(800.0, 1200.0, (hi.y - lo.y) * s / max(z0, 0.02) * U.misc.y * F.out.y * F.res.w); }   // part of this sprite that the sharp pass draws: none when it is higher than 1200 pixels
#if SHARP
  if (share > 0.0) { share *= clearTo(rel, dist, s * 0.62); }
#else
  share = 1.0 - share;
#endif
  if (share <= 0.0) { o.pos = vec4f(2.0, 2.0, 0.5, 1.0); }
  o.k = vec4f(en * L.fade.z * near * share, L.fade.w * q2, select(0.0, 1.0, (L.flags & FL_UPRIGHT) != 0u), 1.0 - q2); o.bs = vec4f(foot, hi.y, hi.x, s * hi.x * 0.8); o.fr = vec4f(fp.x, fp.y, select(fp.z, step(0.5, fp.z), s / zc * U.misc.y < 10.0), f32(L.tex)); o.th = vec4f(th, 0.62 * (hi - lo).y * 0.5 * s, (lo.y + hi.y) * 0.5, 0.5 * (hi.y - lo.y));
  let hk = mix(L.heat.x, L.heat.y, sat(t / max(L.heat.z, 1e-3))) * near * en * share; o.hot = vec4f(hk * hotEx(), L.heat.w, select(0.0, 1.0, (L.flags & FL_LOOP) != 0u), select(0.0, 1.0, (L.flags & FL_VEL) != 0u)); return o; }
fn cellUV(f: Flip, fr: f32, p: vec2f, e: vec2f) -> vec2f { let i = u32(fr); let u = clamp(p, e, 1.0 - e); return f.org + (vec2f(f32(i % f.cols), f32(i / f.cols)) + u) * f.cell; }
fn local(r: vec4f, q: vec2f) -> vec2f { let c = (q - r.xy) / r.zw; return vec2f(c.x, -c.y) * 0.5 + 0.5; }
struct Smp { a: vec4f, b: vec4f }
/** one frame. `foot` 1 = the picture stands on the ground: its lower border stays, all others thin out */
fn smp(f: Flip, fr: f32, q: vec2f, mvs: f32, gx: vec2f, gy: vec2f, foot: f32) -> Smp { let r = FB[f.rect0 + u32(fr)]; var u = local(r, q); if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { return Smp(vec4f(0.0), vec4f(0.0)); } let win = smoothstep(0.0, 0.045 + 0.11 * foot, min(u.x, 1.0 - u.x)) * smoothstep(0.0, 0.045 + 0.04 * foot, min(u.y, 1.0 - u.y + foot)); let k = vec2f(0.5, -0.5) / r.zw; var dx = gx * k * f.cell; var dy = gy * k * f.cell; if (f.lod > 0.0) { let m = max(1.0, 2.05 / max(2048.0 * max(length(dx), length(dy)), 1e-4)); if (max(length(dx), length(dy)) < 1e-9) { dx = vec2f(0.001, 0.0); } else { dx *= m; dy *= m; } } let sz = f32(textureDimensions(tA).x); let e = (0.5 * exp2(ceil(clamp(log2(sz * max(length(dx), length(dy)) + 1e-6), 0.0, 5.0))) + 0.1) / (sz * f.cell); /* half a texel of the mip in use: the bright foot of the frame above must not shine through */ if (mvs != 0.0) { let m = (textureSampleLevel(tV, sLinC, cellUV(f, fr, u, e * 2.0), f.page, f.lod).xy * 2.0 - 1.0) * f.mv; u += m * mvs; } let c = cellUV(f, fr, u, e); let lw = sqrt(win); /* light is stored as a square root, heat as a cube root */ return Smp(textureSampleGrad(tA, sLinC, c, f.page, dx, dy) * vec4f(lw, lw, lw, win), textureSampleGrad(tB, sLinC, c, f.page, dx, dy) * vec4f(lw, lw, lw, win)); }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let f = flip(u32(i.fr.w)); let gx = dpdx(i.uv.xy); let gy = dpdy(i.uv.xy);
  // clouds standing on the ground have a round footprint: the base line is bent into an ellipse and the front bulges towards the camera
  var uv = i.uv.xy; var zf = i.uv.z; var rim = 1.0;
#if SHARP
  let zs = linDepth(textureLoad(tZ, vec2i(i.pos.xy * F.out.zw * F.res.xy), 0)); if (zs < zf - i.bs.w - 1.3 * i.th.x) { discard; }
#else
  let zs = linDepth(textureLoad(tZ, vec2i(i.pos.xy), 0));
#endif
  if (i.bs.x > 0.0) { let c = sqrt(sat(1.0 - sq(uv.x / i.bs.z))); let b = i.bs.x * c; if (uv.y < -b) { discard; } uv.y = (uv.y + b) * i.bs.y / (i.bs.y + b); let h = sat(uv.y / i.bs.y); zf -= i.bs.w * c * (1.0 - h); rim = smoothstep(0.0, 0.14, h); }
  if (i.hot.z > 0.0) { rim *= (1.0 - smoothstep(0.66, 0.99, (uv.y - i.th.z) / i.th.w)) * (1.0 - smoothstep(0.80, 0.99, abs(uv.x) / i.bs.z)); } // endless sprites (flames, wisps) go on beyond their picture: they must thin out before its border
  if (i.hot.w > 0.0) { rim *= smoothstep(0.10, 0.44, uv.x / i.bs.z * 0.5 + 0.5); } // the film of water that drags behind a bundle of threads ends abruptly: in a jet its edge would be a line across the whole beam
  let t = i.fr.z; let ft = i.k.z; var s: Smp; if (t <= 0.0) { s = smp(f, i.fr.x, uv, 0.0, gx, gy, ft); } else if (t >= 1.0) { s = smp(f, i.fr.y, uv, 0.0, gx, gy, ft); } else { let a = smp(f, i.fr.x, uv, -t, gx, gy, ft); let b = smp(f, i.fr.y, uv, 1.0 - t, gx, gy, ft); s = Smp(mix(a.a, b.a, t), mix(a.b, b.b, t)); }
  let a0 = max(s.a.a - 0.006, 0.0) * 1.00604; let hv = max(s.b.a * s.b.a * s.b.a - 0.0004, 0.0); if (a0 <= 0.0 && hv <= 0.0) { discard; } // soft foot: next to a lamp at night a step of one per cent of haze is a visible edge
  let y = (uv.y - i.th.z) / i.th.w; let rr = sat(1.0 - y * y * 0.8 - i.uv.x * i.uv.x * 0.6); let h = max(i.th.x * sqrt(rr) * sqrt(sat(a0 * 1.5 + 0.15)), 0.02); let soft = sat((zs - zf + h) / (2.0 * h)); if (soft <= 0.0) { discard; } let sf = soft * soft * (3.0 - 2.0 * soft);
  let al = 1.0 - pow(1.0 - min(a0, 0.996), i.k.y * mix(1.0, 1.25 * sq(sat(1.0 - 1.12 * (y * y + sq(uv.x / i.bs.z)))), i.k.w)); /* k.w: how far it has dissolved; a thin ball of smoke is thickest in the middle */ let kr = al / max(s.a.a, 0.004); let L = s.a.rgb * s.a.rgb; let B = s.b.rgb * s.b.rgb; var c = (L.r * i.e0 + L.g * i.e1 + L.b * i.e2 + B.r * i.e3 + B.g * i.e4 + B.b * i.e5) * (i.col.a * kr) * i.col.rgb; let k = min(i.k.x, 1.0) * sf * rim; var o = vec4f(roll(c, al, 0.70, 0.75), al) * k;
  if (i.hot.x > 0.0) { let e = fireCol(hv * i.hot.y); o = vec4f(o.rgb + e * i.hot.x * sf * select(1.0, rim, i.hot.z > 0.0), o.a); } return vec4f(min(o.rgb * i.ft + i.fl * o.a, vec3f(20000.0)), o.a); }
