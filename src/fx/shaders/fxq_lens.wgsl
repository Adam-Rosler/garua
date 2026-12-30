#include "frame.wgsl"
#include "fxq_common.wgsl"
// what happens in the glass and to the eye: water in front of it, speed, blows and blood loss, reflections of the sun and of lamps between the lenses, looks for photographs
@group(1) @binding(0) var<uniform> U: QU;
@group(1) @binding(1) var tC: texture_2d<f32>;
@group(1) @binding(2) var<storage, read> R: Probe;
@group(1) @binding(3) var tB1: texture_2d<f32>;
@group(1) @binding(4) var tB3: texture_2d<f32>;
fn src(uv: vec2f) -> vec3f { return textureSampleLevel(tC, sLinC, uv, 0.0).rgb; }
/** one broken pixel must not spread over the picture through the bloom */
fn clean(c: vec3f, uv: vec2f) -> vec3f { return select(c, src(uv), any((bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u))); }
fn grad(p: vec2f) -> vec2f { let e = 0.35; let a = vnoise(p); return vec2f(vnoise(p + vec2f(e, 0.0)) - a, vnoise(p + vec2f(0.0, e)) - a) / e; }
/** the blurred copy of the picture that the bloom keeps, with its threshold undone: good enough for things far out of focus */
fn soft(uv: vec2f) -> vec3f { let b = textureSampleLevel(tB3, sLinC, uv, 0.0).rgb / 2.62; /* levels 3 to 5 are added up in there */ let l = max(b.r, max(b.g, b.b)); let o = select(l / 0.16, 0.9 + 2.6 * pow(sat((l - 0.144) / 3.356), 0.62) + max(l - 3.5, 0.0), l > 0.144); return b * (o / max(l, 1e-6)); }
struct Wet { off: vec2f, blur: f32, drop: f32, at: vec2f }
/** water on the front lens. Running sheets bend the picture; drops sit far too close to be in focus: soft blobs that show the scene upside down */
fn wetGlass(uv: vec2f, asp: f32, k: f32, t: f32) -> Wet {
  var o = Wet(vec2f(0.0), 0.0, 0.0, uv); let p = uv * vec2f(asp, 1.0);
  let sheet = sat(k * 2.4 - 1.4); if (sheet > 0.0) { let g = grad(vec2f(p.x * 9.0, p.y * 2.6 - t * 2.1)) * 0.7 + grad(vec2f(p.x * 21.0 + 5.0, p.y * 5.0 - t * 3.4)) * 0.3; o.off = g * 0.055 * sheet; o.blur = 0.6 * sheet; }
  for (var l = 0; l < 3; l++) {
    let s = 2.6 + 2.7 * f32(l); let fall = select(0.0, 0.03, l == 0) * t; let g = (p + vec2f(0.0, -fall)) * s + 13.7 * f32(l); let id = floor(g); let h = hash22(id + 3.1); let h2 = hash22(id + 71.7); let life = h2.x; if (life > k * 0.6) { continue; }
    var d = fract(g) - (0.32 + 0.36 * h); let rad = mix(0.12, 0.30, h2.y * h2.y) * sat((k * 0.6 - life) * 9.0); d.y *= mix(1.0, 0.74, h.y); d += grad(g * 2.0) * 0.045; let m = length(d) / max(rad, 1e-3); if (m >= 1.0) { continue; }
    let b = (1.0 - smoothstep(0.35, 1.0, m)) * mix(0.55, 0.95, h.x); if (b > o.drop) { o.drop = b; o.at = clamp(uv - d / s * vec2f(1.0 / asp, 1.0) * (3.4 + 2.0 * m * m), vec2f(0.02), vec2f(0.98)); }
  }
  return o;
}
fn poly(d: vec2f, r: f32, a0: f32) -> f32 { let a = atan2(d.y, d.x) + a0; let s = TAU / 9.0; let b = a - s * floor(a / s) - s * 0.5; return length(d) * cos(b) / cos(s * 0.5) / r; }
fn ghost(p: vec2f, c: vec2f, r: f32, soft: f32, rim: f32) -> f32 { let q = poly(p - c, r, 0.4); if (q > 1.2) { return 0.0; } return (1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.2, q)) * (1.0 - rim + rim * q * q * q * q); }
fn flare(uv: vec2f, asp: f32) -> vec3f {
  let k = R.sun; if (k < 0.004) { return vec3f(0.0); }
  let p = (uv - 0.5) * vec2f(asp, 1.0); let s = (U.sun.xy - 0.5) * vec2f(asp, 1.0); let d = p - s; let r = length(d); var c = vec3f(0.0);
  c += vec3f(1.0, 0.93, 0.82) * (0.050 / (1.0 + 26.0 * r * r) + 0.014 / (1.0 + 2.2 * r * r)); // light scattered in the glass
  let inn = 1.0 - smoothstep(0.55, 1.05, length(s)); // reflections leave the barrel when the sun is far off the axis
  if (inn > 0.0) {
    var g = vec3f(0.0);
    g += vec3f(0.45, 1.0, 0.62) * 0.0110 * ghost(p, s * -0.27, 0.040, 0.22, 0.45);
    g += vec3f(0.36, 0.52, 1.0) * 0.0060 * ghost(p, s * -0.52, 0.105, 0.12, 0.60);
    g += vec3f(1.0, 0.62, 0.36) * 0.0150 * ghost(p, s * -0.77, 0.021, 0.35, 0.10);
    g += vec3f(0.42, 0.95, 0.80) * 0.0042 * ghost(p, s * -1.10, 0.180, 0.10, 0.70);
    g += vec3f(0.95, 0.50, 0.95) * 0.0070 * ghost(p, s * 0.36, 0.028, 0.30, 0.20);
    g += vec3f(1.0, 0.84, 0.55) * 0.0040 * ghost(p, s * 0.63, 0.070, 0.14, 0.55);
    let q = length(p + s * 1.55); let e = (q - 0.36) / 0.022; g += vec3f(exp(-sq(e + 0.8)), exp(-e * e), exp(-sq(e - 0.8))) * 0.0050 * sat(1.4 - r); // edge of the front element, broken into colours
    c += g * inn * 1.7;
  }
  if (U.sunC.w > 0.0) { let a = atan2(d.y, d.x); let ray = pow(abs(cos(a * 7.0 + 0.35)), 90.0) + 0.45 * pow(abs(cos(a * 7.0 + 0.62)), 220.0); c += vec3f(1.0, 0.95, 0.88) * ray * U.sunC.w * 0.30 * exp(-r * 7.5) / (0.10 + r * 5.0); }
  return c * U.sunC.rgb * k;
}
/** what a small source brighter than `low` at uv leaves for its mirror image. The levels of the bloom hold l / (1 + .02 l); a large bright area is just as strong in the wide level and gives nothing */
fn twin(uv: vec2f, asp: f32, low: f32) -> f32 { let r = length((uv - 0.5) * vec2f(asp, 1.0)); if (r > 0.62) { return 0.0; } let v = lum(textureSampleLevel(tB1, sLinC, uv, 0.0).rgb) / 3.23 - 1.2 * lum(textureSampleLevel(tB3, sLinC, uv, 0.0).rgb) / 2.62; return max(v - low, 0.0) * (1.0 - smoothstep(0.25, 0.62, r)); }
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let asp = F.out.x / F.out.y; let t = U.fx2.w; var uv = i.uv; let e = (uv - 0.5) * vec2f(asp, 1.0); let r = length(e); var lost = 0.0; var drop = vec3f(0.0); let nz = blue(i.pos.xy);
  if (U.fx2.x > 0.0) { let g = grad(uv * vec2f(4.2 * asp, 4.2) + vec2f(t * 0.32, -t * 0.21)) + 0.5 * grad(uv * vec2f(9.5 * asp, 9.5) + vec2f(-t * 0.5, t * 0.37)); uv += g * 0.0062 * U.fx2.x * vec2f(1.0 / asp, 1.0); }
  if (U.fx2.z > 0.0) { uv += vec2f(sin(t * 2.3 + e.y * 5.0), cos(t * 1.9 + e.x * 4.0)) * 0.006 * U.fx2.z; }
  if (U.fx2.y > 0.0) { let w = wetGlass(uv, asp, U.fx2.y, t); uv += w.off; lost = sat(w.blur); drop = vec3f(w.at, w.drop); }
  // smear away from the middle: speed, or a head that rings
  let edge = smoothstep(0.18, 0.95, r); let rad = U.fx.x * 0.055 * edge + U.fx2.z * 0.030 * (0.25 + edge); let hz = U.fx.y * U.fx.y * 0.0022 + U.fx.z * 0.0008 * edge + U.fx2.z * 0.0012; var c = vec3f(0.0);
  if (rad > 0.0008 || lost > 0.01) {
    let n = 9; let dir = -(uv - 0.5) * rad; for (var k = 0; k < n; k++) { let s = (f32(k) + nz.x) / f32(n); let a = (f32(k) + nz.y) * 2.399963; let q = uv + dir * s + vec2f(cos(a) / asp, sin(a)) * sqrt(s) * lost * 0.011; if (hz > 0.0) { let o = normalize(e + 1e-4) * hz; c += vec3f(src(q + o).r, src(q).g, src(q - o).b); } else { c += src(q); } } c /= f32(n);
    c *= 1.0 - 0.10 * lost;
  } else if (hz > 0.0002) { let o = normalize(e + 1e-4) * hz * (0.3 + edge); c = vec3f(src(uv + o).r, src(uv).g, src(uv - o).b); } else { c = src(uv); }
  if (drop.z > 0.0) { c = mix(c, soft(drop.xy) * 1.04, drop.z); }
  c += flare(i.uv, asp);
  if (U.g2.w > 0.0) { // very bright lamps near the axis, mirrored through the middle of the picture as faint green and blue twins
    let L0 = 3000.0 * EX.cur; let low = L0 / (1.0 + 0.02 * L0); let m = 1.0 - i.uv; let a = twin(m, asp, low); let b = twin((m - 0.5) * 0.62 + 0.5, asp, low * 1.1); c += (vec3f(0.34, 1.0, 0.62) * a * 0.0026 + vec3f(0.42, 0.55, 1.0) * b * 0.0014) * U.g2.w; }
  // blood loss: colour goes first, then the edge of the field of view, in the rhythm of the heart
  let low = U.fx.z; let hurt = U.fx.y; if (low > 0.0 || hurt > 0.0 || U.fx2.z > 0.0) {
    let beat = U.fx.w; let l = lum(c); let hd = dot(normalize(e + 1e-4), U.hit.xy); let side = sat(0.35 + 0.9 * hd * step(0.01, length(U.hit.xy)));
    c = mix(c, vec3f(l) * vec3f(1.05, 0.98, 0.95), sat(low * (0.35 + 0.55 * edge) + 0.5 * U.fx2.z)); let dark = low * (0.42 + 0.30 * beat) * smoothstep(0.30, 1.02, r) + hurt * 0.55 * smoothstep(0.25, 0.95, r) * side;
    c *= mix(vec3f(1.0), vec3f(0.50, 0.10, 0.07), sat(dark)) * (1.0 - 0.45 * sat(dark)); }
  // look
  if (U.g3.w > 0.0) {
    var g = c; if (U.g1.w > 0.0) { let h = max(lum(textureSampleLevel(tB1, sLinC, i.uv, 0.0).rgb) - 1.1, 0.0); g += vec3f(1.0, 0.17, 0.04) * (h * 0.16 / (1.0 + 0.05 * h)) * U.g1.w; } // the bloom of the last frame already holds this glow: the factor must stay well below 1 / 3.2 (sum of its levels)
    let l0 = max(dot(g, U.g1.rgb), 0.0); g = mix(g, vec3f(l0), U.g0.x); let l = lum(g); g = max(mix(vec3f(l), g, U.g0.y), vec3f(0.0)); let p = max(lum(g), 1e-5); g *= pow(p / 0.20, U.g0.z - 1.0); // contrast around middle grey
    let hi = smoothstep(0.04, 0.9, p); g *= mix(U.g3.rgb, U.g2.rgb, hi); g += U.g0.w * mix(U.g3.rgb, vec3f(1.0), 0.5) * (1.0 - hi); c = mix(c, g, U.g3.w); }
  return vec4f(clean(max(c, vec3f(0.0)), i.uv), 1.0);
}
