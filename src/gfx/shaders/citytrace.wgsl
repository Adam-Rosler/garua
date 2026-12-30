// Ray marching through the 2.5-D city maps (see passes/city.ts). CG = bind group index of the city layout.
@group(${CG}) @binding(0) var cNearH: texture_2d<f32>;
@group(${CG}) @binding(1) var cNearC: texture_2d_array<f32>;
@group(${CG}) @binding(2) var cNearS: texture_2d<f32>;
@group(${CG}) @binding(3) var cCanopy: texture_2d<f32>;
@group(${CG}) @binding(4) var cFarH: texture_2d<f32>;
@group(${CG}) @binding(5) var cFarC: texture_2d_array<f32>;
@group(${CG}) @binding(6) var cFarS: texture_2d<f32>;
struct Hit { t: f32, kind: u32, n: vec3f, alb: vec3f } // kind 0 nothing, 1 top surface, 2 vertical face
fn inNear(p: vec2f, m: f32) -> bool { let q = p - F.near.xy; return F.near.w > 0.0 && all(q > vec2f(m)) && all(q < vec2f(F.near.z - m)); }
/** top height (m) of the city at a world position */
fn cityTop(p: vec2f) -> f32 {
  if (inNear(p, 0.5)) { return textureLoad(cNearH, vec2i(floor(p * 2.0)) & vec2i(1023), 0).r; }
  let c = vec2i(floor((p - F.far.xy) / F.far.z)); let s = vec2i(textureDimensions(cFarH)); if (s.x > 1 && all(c >= vec2i(0)) && all(c < s)) { return textureLoad(cFarH, c, 0).r; }
  return -1000.0;
}
/** share of direct sun at a world position (buildings hard, tree crowns 25 %) */
fn citySun(p: vec3f) -> f32 {
  var s: vec4f;
  if (inNear(p.xz, 2.0)) { s = textureSampleLevel(cNearS, sLinR, p.xz / F.near.z, 0.0); }
  else { let d = vec2f(textureDimensions(cFarS)); let uv = (p.xz - F.far.xy) / (F.far.z * 2.0) / d; if (F.far.w <= 0.0 || any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { return 1.0; } s = textureSampleLevel(cFarS, sLinC, uv, 0.0); }
  return smoothstep(s.r - 0.7, s.r + 0.7, p.y) * mix(0.25, 1.0, smoothstep(s.g - 1.5, s.g + 1.0, p.y));
}
fn march(near: bool, o: vec3f, d: vec3f, t0: f32, tmax: f32, steps: i32) -> vec4f { // t, kind, axis of the crossed wall (1 x, 2 z)
  let dd = select(d.xz, vec2f(1e-5), abs(d.xz) < vec2f(1e-5)); let inv = 1.0 / dd; let up = step(vec2f(0.0), dd);
  let cs = select(F.far.z, 0.5, near); let org = select(F.far.xy, vec2f(0.0), near); let dim = vec2i(textureDimensions(cFarH));
  var t = t0; var L = 2; var ax = 0.0;
  for (var i = 0; i < steps; i++) {
    let s = cs * f32(1u << u32(L)); let p = o + d * t; let e = p.xz + sign(dd) * (0.002 * cs + 1e-4 * abs(p.xz) * 0.01);
    if (near) { if (!inNear(e, 0.25)) { return vec4f(t, 0.0, 0.0, 1.0); } }
    let c = floor((e - org) / s); var h: f32;
    if (near) { h = textureLoad(cNearH, vec2i(c) & vec2i((1024 >> u32(L)) - 1), L).r; }
    else { let q = vec2i(c); if (any(q < vec2i(0)) || any(q >= (dim >> vec2u(u32(L))))) { return vec4f(t, 0.0, 0.0, 1.0); } h = textureLoad(cFarH, q, L).r; }
    let b = ((c + up) * s + org - o.xz) * inv; let te = max(min(b.x, b.y), t + 1e-4); let y1 = o.y + d.y * min(te, tmax);
    if (min(p.y, y1) > h) { if (te >= tmax) { return vec4f(tmax, 0.0, 0.0, 0.0); } t = te; ax = select(2.0, 1.0, b.x < b.y); L = min(L + 1, 6); continue; }
    if (L > 0) { L -= 1; continue; }
    if (p.y > h + 0.02 && d.y < 0.0) { return vec4f(t + (h - p.y) / d.y, 1.0, 0.0, 0.0); }
    return vec4f(t, 2.0, ax, 0.0);
  }
  return vec4f(t, 0.0, 0.0, 0.0);
}
fn topNormal(p: vec2f, s: f32) -> vec3f { let hx = cityTop(p + vec2f(s, 0.0)) - cityTop(p - vec2f(s, 0.0)); let hz = cityTop(p + vec2f(0.0, s)) - cityTop(p - vec2f(0.0, s)); let g = vec2f(hx, hz) / (2.0 * s); if (dot(g, g) > 4.0) { return vec3f(0.0, 1.0, 0.0); } return normalize(vec3f(-g.x, 1.0, -g.y)); }
/** first surface of the city along a ray, up to tmax metres */
fn cityTrace(o: vec3f, d: vec3f, tmax: f32, steps: i32) -> Hit {
  var h = Hit(tmax, 0u, vec3f(0.0, 1.0, 0.0), vec3f(0.0)); var r = vec4f(0.0, 0.0, 0.0, 1.0); var near = inNear(o.xz, 0.5);
  if (near) { r = march(true, o, d, 0.0, tmax, steps); }
  if (r.y == 0.0 && r.w > 0.0 && F.far.w > 0.0) { near = false; r = march(false, o, d, r.x, tmax, steps); }
  if (r.y == 0.0) { return h; }
  h.t = r.x; h.kind = u32(r.y); let p = o + d * r.x; let inner = p.xz + sign(d.xz) * select(1.5, 0.2, near);
  if (h.kind == 2u) { h.n = select(vec3f(0.0, 0.0, -sign(d.z)), vec3f(-sign(d.x), 0.0, 0.0), r.z == 1.0); } else { h.n = topNormal(p.xz, select(4.0, 1.0, near)); }
  let l = select(0, 1, h.kind == 2u); let q = select(p.xz, inner, h.kind == 2u);
  if (near) { h.alb = textureLoad(cNearC, vec2i(floor(q * 2.0)) & vec2i(1023), l, 0).rgb; } else { h.alb = textureLoad(cFarC, vec2i(floor((q - F.far.xy) / (F.far.z * 2.0))), l, 0).rgb; }
  h.alb *= h.alb; return h;
}
/** optical depth of tree crowns between o and o + d t */
fn canopyDepth(o: vec3f, d: vec3f, t: f32, j: f32) -> f32 {
  let L = min(t, 60.0); var s = 0.0; let N = 7;
  for (var i = 0; i < N; i++) { let a = (f32(i) + j) / f32(N); let u = a * a * L; let dt = 2.0 * a / f32(N) * L; let p = o + d * u; if (!inNear(p.xz, 2.0)) { break; } let c = textureLoad(cCanopy, vec2i(floor(p.xz * 0.5)) & vec2i(255), 0); if (p.y < c.r && p.y > c.g) { s += c.b * dt; } }
  return s;
}
