// Reading the irradiance volumes: every texture stacks four slabs in y (r, g, b, sky visibility), each texel = SH-L1 (mean, x, y, z) in kilo-nits
struct Gi { e: vec3f, vis: f32 }
struct GiSH { r: vec4f, g: vec4f, b: vec4f, v: vec4f }
fn giTex(t: texture_3d<f32>, q: vec3f) -> GiSH {
  let u = q.xz / 64.0; let y = clamp(q.y, 0.5, 23.5) / 96.0;
  return GiSH(textureSampleLevel(t, sLinC, vec3f(u.x, y, u.y), 0.0), textureSampleLevel(t, sLinC, vec3f(u.x, y + 0.25, u.y), 0.0), textureSampleLevel(t, sLinC, vec3f(u.x, y + 0.5, u.y), 0.0), textureSampleLevel(t, sLinC, vec3f(u.x, y + 0.75, u.y), 0.0));
}
/** irradiance / pi from a radiance SH-L1 (Hazel's non-linear reconstruction: no negative lobes, right contrast for a single direction) */
fn shEval(s: vec4f, n: vec3f) -> f32 {
  let l = length(s.yzw); if (s.x <= 1e-9) { return 0.0; }
  let k = min(l / s.x, 0.985); let q = 0.5 * (1.0 + dot(s.yzw, n) / max(l, 1e-9)); let p = 1.0 + 2.0 * k; let a = (1.0 - k) / (1.0 + k);
  return s.x * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 1e-4), p));
}
/** weight of a volume at a position in probe units: 1 inside, 0 at the border */
fn giEdge(q: vec3f, w: f32) -> f32 { let a = min(q, vec3f(64.0, 24.0, 64.0) - q) - vec3f(0.5); return sat(min(a.x, min(a.y * 1.5, a.z)) / w); }
