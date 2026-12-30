// What a house wall of the 2.5-D city maps looks like to a ray: storeys, windows, lit rooms and shop fronts. Needs citytrace.wgsl
/** height of the street in front of a wall; other = answer outside of the city map */
fn streetY(p: vec2f, other: f32) -> f32 { let uv = (p - F.far.xy) / (F.far.z * 2.0) / vec2f(textureDimensions(cFarS)); if (F.far.w <= 0.0 || any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { return other; } return textureSampleLevel(cFarS, sLinC, uv, 0.0).b; }
/** light that falls out of windows and shop fronts after dark, mean of a wall (kilo-nits). Different from house to house, follows the hours of the evening. foot = height of the street */
fn wallGlow(p: vec3f, foot: f32) -> vec3f {
  if (F.misc.w <= 0.0) { return vec3f(0.0); } let t = F.misc.y + select(0.0, 24.0, F.misc.y < 9.0); let h = hash22(floor(p.xz / 13.0) + 71.0);
  let shop = vec3f(1.0, 0.90, 0.76) * step(0.45, h.x) * (3.0 + 9.0 * h.y) * (1.0 - smoothstep(20.5, 23.5, t)); let flat = vec3f(1.0, 0.78, 0.52) * (0.35 + 1.1 * h.x) * (1.0 - 0.85 * smoothstep(21.8, 25.5, t));
  return select(flat, shop, p.y - foot < 4.2) * (0.001 * F.misc.w * smoothstep(17.2, 18.6, t));
}
struct Face { alb: vec3f, glow: vec3f }
/** the same wall as a mirror shows it: rhythm of the windows, some of them lit. n = normal, t = distance along the ray */
fn wallFace(p: vec3f, n: vec3f, alb: vec3f, t: f32) -> Face {
  let foot = streetY(p.xz, cityTop(p.xz + n.xz * 1.5)); let y = p.y - foot; let c = vec2f(select(p.x, p.z, abs(n.x) > 0.5) / 2.7, y / 3.05); let f = fract(c); let k = smoothstep(130.0, 45.0, t);
  let win = step(0.26, f.x) * step(0.30, f.y) * step(f.y, 0.80); var o = Face(mix(alb * mix(1.0, 1.15, k), vec3f(0.045, 0.05, 0.055), win * k), vec3f(0.0));
  if (F.misc.w > 0.0) { // the light of the mean wall comes out of some of its windows
    let h = hash22(floor(c) + 13.0 * floor(p.xz / 26.0)); let front = step(0.08, f.x) * step(0.35, y) * step(y, 2.95) * step(0.25, h.y) / 0.42; o.glow = wallGlow(p, foot) * mix(1.0, select(win * step(0.72, h.x) * 9.6, front, y < 4.2), k); }
  return o;
}
