#include "frame.wgsl"
#include "gout.wgsl"
#include "fxp_common.wgsl"
// small debris as real geometry in the G-buffer: chips, splinters, shards, casings, leaves, paper, feathers, confetti
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read> P: array<Part>;
@group(1) @binding(2) var<storage, read> LY: array<Layer>;
@group(1) @binding(3) var<storage, read> VI: array<u32>;
@group(1) @binding(4) var<storage, read> MV: array<vec4f>;
@group(1) @binding(5) var tT: texture_2d<f32>;
struct SV { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) cur: vec3f, @location(4) prev: vec3f, @location(5) @interpolate(flat) col: vec4f, @location(6) @interpolate(flat) mat: vec4f, @location(7) @interpolate(flat) env: vec4f, @location(8) @interpolate(flat) tex: vec4f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SV {
  let b = vi >> 10u; let v = vi & 1023u; let slot = VI[U.visBase.y + b * U.visCap.y + ii]; let p = P[slot]; let L = LY[p.layer & 1023u]; var mb = array<u32, 3>(${MB0}u, ${MB1}u, ${MB2}u); var vc = array<u32, 3>(24u, 60u, 144u); let r = hs(p.seed, 31u); let k = (L.mesh & 255u) + u32(r * f32(max((L.mesh >> 8u) & 255u, 1u))); let m = (mb[b] + k * vc[b] + v) * 2u; let a = MV[m]; let c = MV[m + 1u];
  var q = qaxis(hdir(p.seed, 21u), p.rot); var n0 = vec3f(0.0); let settled = (p.layer & P_SETTLED) != 0u; if (settled && (L.flags & FL_FLAT) != 0u) { let up = normalize(p.vel); let y = qaxis(vec3f(0.0, 1.0, 0.0), hs(p.seed, 23u) * TAU); let f = qmul(normalize(vec4f(cross(vec3f(0.0, 1.0, 0.0), up), 1.0001 + up.y)), y); let t = sat((p.age - bitcast<f32>(p.spin)) * 7.0); q = normalize(mix(q, f * select(-1.0, 1.0, dot(q, f) >= 0.0), t * t * (3.0 - 2.0 * t))); }
  let s = curSize(p, L.grow) * L.look.xyz; let lp = a.xyz * s; let w = p.pos - F.cam.xyz + qrot(q, lp); var o: SV; o.pos = F.viewProj * vec4f(w, 1.0); let cc = F.viewProjNJ * vec4f(w, 1.0); let pv = F.prevViewProjNJ * vec4f(w + F.camDelta.xyz - select(p.vel * U.dt, vec3f(0.0), settled), 1.0); o.cur = cc.xyw; o.prev = pv.xyw; o.uv = vec2f(a.w, c.w); o.n = qrot(q, normalize(c.xyz / max(L.look.xyz, vec3f(0.05)))); o.lp = a.xyz + r * 17.0;
  let cl = unpack4x8unorm(p.color); let h = hs(p.seed, 41u); o.col = vec4f(cl.rgb * cl.rgb * mix(L.col0.rgb, L.col1.rgb, h), envl(p, L.fade) * 1.02); o.mat = vec4f(L.surf.x, L.surf.y, L.surf.z, L.surf.w); o.env = unpack4x8unorm(p.env); o.tex = vec4f(f32(L.tex & 255u) - 1.0 + floor(hs(p.seed, 43u) * f32(max((L.tex >> 8u) & 255u, 1u))), L.fade.w, 0.0, 0.0); return o; }
@fragment fn fs(i: SV, @builtin(front_facing) front: bool) -> GOut {
  if (ign(i.pos.xy) > i.col.a * (1.0 - i.mat.w)) { discard; } var n = normalize(i.n); if (!front) { n = -n; } var al = i.col.rgb; let gx = dpdx(i.uv); let gy = dpdy(i.uv); if (i.tex.x >= 0.0) { let c = vec2f(i.tex.x % 4.0, floor(i.tex.x / 4.0)); let t = textureSampleGrad(tT, sLinC, (c + clamp(i.uv, vec2f(0.01), vec2f(0.99))) * 0.25, gx * 0.25, gy * 0.25); if (t.a < 0.42) { discard; } al *= t.rgb; } else { let g = vnoise3(i.lp * 3.1) * 0.6 + vnoise3(i.lp * 9.7) * 0.4; al *= mix(1.0, 0.55 + 0.9 * g, i.tex.y); }
  var o = packG(al, 1.0, n, i.mat.x, i.mat.y, u32(i.mat.z), GF_MOVING, 0.9922, i.env.x, motion(i.cur, i.prev), al * (F.interior.rgb * i.env.y + F.lampCol.rgb * F.interior.w * i.env.z) / PI * EX.cur, i.pos.xy); o.hdr.a = 0.0; return o; }
