// Exposed scene → display: bloom, local exposure, film curve, grade, grain
#include "frame.wgsl"
struct PU { bloom: f32, grain: f32, vignette: f32, ca: f32, sharpen: f32, sat: f32, contrast: f32, temp: f32, lift: vec4f /* w = white balance r */, gain: vec4f /* w = b */, fade: vec4f, loc: vec4f /* highlights, shadows (share of the base contrast that is kept), pivot, limit of the lift */, curve: vec4f /* slope, end of the toe, length of the straight part, power of the toe */ }
@group(1) @binding(0) var tC: texture_2d<f32>;
@group(1) @binding(1) var tB: texture_2d<f32>;
@group(1) @binding(2) var<uniform> U: PU;
@group(1) @binding(3) var tG: texture_3d<f32>;
#if DEBUG
@group(1) @binding(4) var tDbg: texture_2d<f32>;
#endif
fn col(uv: vec2f) -> vec3f { return max(fin3(textureSampleLevel(tC, sLinC, uv, 0.0).rgb), vec3f(0.0)); }
/** film curve per channel: gentle toe, straight middle, long shoulder. 1 = display white */
fn film(x: vec3f) -> vec3f {
  let a = U.curve.x; let m = U.curve.y; let l = U.curve.z; let c = U.curve.w; let l0 = (1.0 - m) * l / a; let S0 = m + l0; let S1 = m + a * l0; let C2 = a / (1.0 - S1);
  let w0 = 1.0 - smoothstep(vec3f(0.0), vec3f(m), x); let w2 = step(vec3f(S0), x); let w1 = 1.0 - w0 - w2;
  let T = m * pow(max(x, vec3f(0.0)) / m, vec3f(c)); let L = m + a * (x - m); let S = 1.0 - (1.0 - S1) * exp(-C2 * (x - S0)); return T * w0 + L * w1 + S * w2;
}
/** the layers of film are not perfectly separated: strong colours run towards white instead of clipping into neon */
fn tone(c0: vec3f) -> vec3f {
  let I = mat3x3f(0.890, 0.040, 0.045, 0.070, 0.915, 0.085, 0.040, 0.045, 0.870); let c = I * max(c0, vec3f(0.0));
  let f = film(c); let l = lum(c); let g = c * (film(vec3f(l)).x / max(l, 1e-6)); var v = mix(f, min(g, vec3f(1.0)), 0.25);
  let O = mat3x3f(1.106, -0.043, -0.046, -0.071, 1.086, -0.088, -0.035, -0.043, 1.134); return max(O * v, vec3f(0.0));
}
fn rs(c: vec3f) -> vec3f { return c / (1.0 + max(c.r, max(c.g, c.b))); } fn rsi(c0: vec3f) -> vec3f { let c = max(c0, vec3f(0.0)); return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
fn srgb(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(1e-6)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let uv = i.uv; let c0 = uv - 0.5; let r2 = dot(c0, c0); let px = F.out.zw; var c = col(uv);
  if (U.ca > 0.0) { let o = c0 * r2 * U.ca; c = vec3f(col(uv + o).r, c.g, col(uv - o).b); }
  // sharpening after the upscaling, limited so that it cannot ring (after AMD FidelityFX RCAS, MIT)
  { let n = rs(col(uv - vec2f(0.0, px.y))); let s = rs(col(uv + vec2f(0.0, px.y))); let w = rs(col(uv - vec2f(px.x, 0.0))); let e = rs(col(uv + vec2f(px.x, 0.0))); let m = rs(c);
    let mn = min(min(n, s), min(w, e)); let mx = max(max(n, s), max(w, e)); let lm = lum(m); let ln = lum(n); let ls = lum(s); let lw = lum(w); let le = lum(e); let nz = 1.0 - 0.5 * sat(abs(0.25 * (ln + ls + lw + le) - lm) / max(max(max(ln, ls), max(max(lw, le), lm)) - min(min(ln, ls), min(min(lw, le), lm)), 1e-4));
    let hn = min(mn, m) / (4.0 * mx + 1e-4); let hx = (1.0 - max(mx, m)) / (4.0 * mn - 4.0 - 1e-4); let l3 = max(-hn, hx); let k = max(-0.1875, min(max(l3.r, max(l3.g, l3.b)), 0.0)) * U.sharpen * nz; c = rsi(clamp((k * (n + s + w + e) + m) / (4.0 * k + 1.0), min(mn, m) * 0.92, min(max(mx, m) * 1.03, vec3f(0.998)))); }
  c = c + fin3(textureSampleLevel(tB, sLinC, uv, 0.0).rgb) * U.bloom; c *= 1.0 - U.vignette * smoothstep(0.10, 0.60, r2);
  // local exposure
  let l = log2(max(lum(c), 1e-6)); let g = textureSampleLevel(tG, sLinC, vec3f((uv * vec2f(39.0, 23.0) + 0.5) / vec2f(40.0, 24.0), (l + 14.0 + 0.5) / 24.0), 0.0).xy; let base = select(l, g.x / max(g.y, 1e-4) - 14.0, g.y > 0.02); let d = max(base - U.loc.z, -U.loc.w); c *= exp2(d * (select(U.loc.y, U.loc.x, d > 0.0) - 1.0));
  c *= vec3f(U.lift.w, 1.0, U.gain.w);
  var v = srgb(tone(c)); let lv = lum(v); v = max(v * U.gain.rgb + U.lift.rgb * (1.0 - v), vec3f(0.0)); v = mix(v, v * v * (3.0 - 2.0 * v), U.contrast - 1.0); v = max(mix(vec3f(lum(v)), v, U.sat), vec3f(0.0));
  let gr = blue(i.pos.xy).rgb - 0.5; v += (gr.x * 0.8 + gr * 0.2) * U.grain * (1.0 - 0.6 * lv) * smoothstep(0.0, 0.08, lv); v = mix(v, U.fade.rgb, U.fade.a); v += (ignS(i.pos.xy) - 0.5) / 255.0;
#if DEBUG
  let m = u32(F.debug.x); let q = textureSampleLevel(tDbg, sLinC, uv, 0.0); if (m == 1u) { v = srgb(q.rgb); } if (m == 2u) { v = octDec(q.xy) * 0.5 + 0.5; } if (m == 3u) { v = vec3f(q.z); } if (m == 4u) { v = q.rgb; } if (m == 5u) { v = vec3f(abs(q.xy) * 40.0, 0.0); } if (m == 6u) { v = vec3f(q.z); } if (m == 7u) { v = vec3f(q.a); } if (m == 8u || m == 9u) { v = srgb(q.rgb / (1.0 + q.rgb)); } if (m == 10u) { v = q.rgb; }
#endif
  return vec4f(v, 1.0);
}
