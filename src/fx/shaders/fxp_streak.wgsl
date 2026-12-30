#include "frame.wgsl"
#include "fxp_common.wgsl"
// sparks, embers, water drops, dust specks: motion-stretched capsules drawn after temporal AA at output resolution
@group(1) @binding(0) var<uniform> U: SimU;
@group(1) @binding(1) var<storage, read> P: array<Part>;
@group(1) @binding(2) var<storage, read> LY: array<Layer>;
@group(1) @binding(3) var<storage, read> VI: array<u32>;
@group(1) @binding(4) var<storage, read> LO: array<u32>;
@group(1) @binding(5) var gD: texture_depth_2d;
struct KO { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) d: vec4f, @location(2) @interpolate(flat) c: vec4f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> KO {
  let slot = VI[U.visBase.z + ii]; let p = P[slot]; let L = LY[p.layer & 1023u]; let rel = p.pos - F.cam.xyz; var o: KO; o.pos = vec4f(2.0, 2.0, 0.0, 1.0); let t = p.age / p.life; var tau = min(L.grow.w, p.age + 0.004); let a = F.viewProjNJ * vec4f(rel, 1.0); let bb = F.viewProjNJ * vec4f(rel - p.vel * tau, 1.0); if (a.w < 0.06 || bb.w < 0.06) { return o; }
  let hp = F.out.xy * 0.5; let sa = a.xy / a.w * hp; let sb = bb.xy / bb.w * hp; var d = sa - sb; let len = length(d); d = select(vec2f(1.0, 0.0), d / max(len, 1e-4), len > 0.05); let s = curSize(p, L.grow); let wr = s / a.w * hp.y / F.camU.w; let mn = 0.62; let w = max(wr, mn); let e = sq(min(wr / mn, 1.0)); let m = (sa + sb) * 0.5; let hl = len * 0.5; let x = f32(vi & 1u) * 2.0 - 1.0; let y = f32(vi >> 1u) * 2.0 - 1.0; let q = vec2f(x * (hl + w * 1.5), y * w * 1.5); let px = m + d * q.x + vec2f(-d.y, d.x) * q.y; o.pos = vec4f(px / hp, 0.5, 1.0); o.q = q; let en = envl(p, L.fade);
  let cl = unpack4x8unorm(p.color); let hue = mix(L.col0.rgb, L.col1.rgb, sat(t / max(L.col1.w, 1e-3))) * cl.rgb * cl.rgb; var c = hue * mix(L.heat.x, L.heat.y, pow(t, max(L.heat.z, 0.05))) * hotEx(); var al = 0.0; if ((L.flags & FL_LIT) != 0u) { let g = 1.0 + L.surf.x * pow(0.5 + 0.5 * sin(p.age * (30.0 + 50.0 * hs(p.seed, 5u)) + f32(p.seed & 255u)), 12.0) * 6.0; c += roll(hue * e5un(LO[U.cap.x * 8u + slot - U.base.z]) * g, 1.0, 0.9, 1.6); al = L.fade.z; }
  if (L.heat.w > 0.0) { c *= 1.0 - L.heat.w * (0.5 + 0.5 * sin(p.age * (9.0 + 20.0 * hs(p.seed, 8u)) + f32(p.seed & 511u))); } let conc = w * 2.0 / (w * 2.0 + len * 0.55); let near = sat((a.w - 0.10) * 4.0); o.c = vec4f(c, al) * e * en * near * mix(conc, 1.0, select(0.0, 0.45, L.heat.x > 0.0)); if (al > 0.0) { o.c = vec4f(o.c.rgb * L.fade.z, o.c.a); } o.d = vec4f(hl, w, a.w, 0.0); return o; }
@fragment fn fs(i: KO) -> @location(0) vec4f { let x = max(abs(i.q.x) - i.d.x, 0.0); let r = length(vec2f(x, i.q.y)) / i.d.y; if (r > 1.45) { discard; } let zs = linDepth(textureLoad(gD, vec2i(i.pos.xy * F.out.zw * F.res.xy), 0)); if (zs < i.d.z - 0.03) { discard; } let k = exp(-r * r * 2.2) * (1.0 - smoothstep(1.1, 1.45, r)); return min(i.c * k, vec4f(vec3f(30000.0), 1.0)); }
