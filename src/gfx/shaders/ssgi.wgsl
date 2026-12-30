// Horizon search with a visibility bitmask (32 sectors per slice): thin things let light pass behind them, and every newly covered sector
// receives the light of the surface that covers it, taken from the last frame.
#include "frame.wgsl"
@group(1) @binding(0) var tHiZ: texture_2d<f32>;
@group(1) @binding(1) var gD: texture_depth_2d;
@group(1) @binding(2) var gN: texture_2d<f32>;
@group(1) @binding(3) var tHist: texture_2d<f32>;
@group(1) @binding(4) var gV: texture_2d<f32>;
@group(1) @binding(5) var oAO: texture_storage_2d<rgba16float, write>;
@group(1) @binding(6) var oGI: texture_storage_2d<rgba16float, write>;
struct U { keep: f32, ox: f32, oy: f32, pad: f32 }
@group(1) @binding(7) var<uniform> P: U;
fn bits(a: f32, b: f32) -> u32 { let i = u32(round(clamp(a, 0.0, 1.0) * 32.0)); let j = u32(round(clamp(b, 0.0, 1.0) * 32.0)); if (j <= i) { return 0u; } let n = j - i; return select((1u << n) - 1u, 0xffffffffu, n >= 32u) << (i & 31u); }
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy); let half = F.res.xy * 0.5; if (f32(q.x) >= half.x || f32(q.y) >= half.y) { return; }
  let px = min(q * 2 + vec2i(i32(P.ox), i32(P.oy)), vec2i(F.res.xy) - 1); let d = textureLoad(gD, px, 0);
  if (d <= 0.0) { textureStore(oAO, q, vec4f(0.5, 0.5, 1.0, 60000.0)); textureStore(oGI, q, vec4f(0.0)); return; }
  let uv = (vec2f(px) + 0.5) * F.res.zw; let p = relFromDepth(uv, d); let z = linDepth(d); let v = -normalize(p); let n = octDec(textureLoad(gN, px, 0).xy);
  let R = mix(1.6, 5.0, smoothstep(3.0, 50.0, z)); let rp = clamp(R / (z * F.camU.w * 2.0) * half.y, 6.0, half.y * 0.42); let thick = clamp(z * 0.05, 0.18, 1.6);
  let o = p + n * (0.002 + z * 0.0012); let b = blue(vec2f(q)); var bent = vec3f(0.0); var ao = 0.0; var wsum = 0.0; var gi = vec3f(0.0); let expo = EX.cur / max(EX.prev, 1e-9);
  for (var s = 0; s < ${SLICES}; s++) {
    let ph = (f32(s) + b.x) / f32(${SLICES}) * PI; let dir = vec2f(cos(ph), sin(ph)); let ax = normalize(F.camR.xyz * dir.x - F.camU.xyz * dir.y); let od = normalize(ax - v * dot(ax, v)); let sn = cross(od, v);
    let pn = n - sn * dot(n, sn); let ln = max(length(pn), 1e-4); let gm = sign(dot(od, pn)) * acos(clamp(dot(pn, v) / ln, -1.0, 1.0)); var occ = 0u;
    for (var e = 0; e < 2; e++) { let sd = f32(e) * 2.0 - 1.0;
      for (var t = 0; t < ${STEPS}; t++) {
        let f = (f32(t) + b.y) / f32(${STEPS}); let sp = vec2f(px) * 0.5 + 0.25 + dir * sd * (rp * f * f + 1.0 + f32(t) * 0.7); if (any(sp < vec2f(0.0)) || any(sp >= half)) { break; }
        let c = vec2i(sp); let sdp = textureLoad(tHiZ, c, 0).r; if (sdp <= 0.0) { continue; }
        let suv = (vec2f(c) + 0.5) / half; let sv = relFromDepth(suv, sdp) * 1.0005; let dl = sv - o; let l2 = dot(dl, dl); if (l2 < 1e-7) { continue; }
        let l = sqrt(l2); if (l > R * 2.5) { continue; } let df = dl / l; let bk = normalize(dl - v * thick);
        let af = acos(clamp(dot(df, v), -1.0, 1.0)); let ab = acos(clamp(dot(bk, v), -1.0, 1.0));
        let x0 = clamp((sd * af - gm) / PI + 0.5, 0.0, 1.0); let x1 = clamp((sd * ab - gm) / PI + 0.5, 0.0, 1.0); let y0 = 0.5 + 0.5 * sin((min(x0, x1) - 0.5) * PI); let y1 = 0.5 + 0.5 * sin((max(x0, x1) - 0.5) * PI);
        let m = bits(y0, y1); let nw = m & ~occ; occ |= m;
#if GI
        if (nw != 0u) { let fp = min(c * 2, vec2i(F.res.xy) - 1); let ns = octDec(textureLoad(gN, fp, 0).xy); let face = sat(dot(ns, -df) * 3.0); if (face > 0.0) { let pu = suv - textureLoad(gV, fp, 0).xy; if (all(pu > vec2f(0.0)) && all(pu < vec2f(1.0))) { gi += clamp(fin3(textureSampleLevel(tHist, sLinC, pu, 0.0).rgb) * expo, vec3f(0.0), vec3f(10.0)) * (f32(countOneBits(nw)) / 32.0 * face * ln); } } }
#endif
      } }
    let fr = ~occ; let nf = f32(countOneBits(fr)); ao += nf / 32.0 * ln; wsum += ln; let tilt = (f32(countOneBits(fr >> 16u)) - f32(countOneBits(fr & 0xffffu))) / max(nf, 1.0) * 0.7; bent += (v * cos(gm + tilt) + od * sin(gm + tilt)) * ln * (nf / 32.0 + 0.05);
  }
  let bn = normalize(bent + n * 0.4); textureStore(oAO, q, vec4f(octEnc(bn), ao / max(wsum, 1e-3), min(z, 60000.0))); textureStore(oGI, q, vec4f(gi / max(wsum, 1e-3) * P.keep, 1.0));
}
