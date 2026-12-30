const FARM = 1500.0; // metres: from here on, and in the sky, everything counts as equally far (else the horizon would be a comb)
/** the four low resolution texels around a full resolution pixel and their weights. The depth value is linear in screen space on every flat surface, so where the four agree with the pixel plain interpolation is exact; elsewhere an edge runs through and only texels of the same depth count */
struct Up4 { q: array<vec2i, 4>, w: array<f32, 4> }
fn up4(lo: texture_depth_2d, d: f32, pos: vec2f) -> Up4 {
  let n = vec2f(textureDimensions(lo)); let p = pos * F.res.zw * n - 0.5; let b = floor(p); let f = p - b; let m = vec2i(n) - 1; var o: Up4; var g: vec4f; var z: vec4f;
  for (var k = 0; k < 4; k++) { let c = vec2i(k & 1, k >> 1u); o.q[k] = clamp(vec2i(b) + c, vec2i(0), m); let e = mix(1.0 - f, f, vec2f(c)); g[k] = e.x * e.y; z[k] = textureLoad(lo, o.q[k], 0); }
  let far = F.camF.w / FARM; let hi = max(max(z.x, z.y), max(z.z, z.w)); let li = min(min(z.x, z.y), min(z.z, z.w)); let even = abs(dot(g, z) - d) < 0.006 * d + select(0.0, 0.10 * (hi - li), li > 0.0) + 0.5 * far; var s = 0.0;
  for (var k = 0; k < 4; k++) { let v = select((g[k] + 0.002) / (0.012 + abs(d - z[k]) / max(min(d, z[k]), far)), g[k] + 1e-4, even); o.w[k] = v; s += v; }
  for (var k = 0; k < 4; k++) { o.w[k] /= s; } return o;
}
