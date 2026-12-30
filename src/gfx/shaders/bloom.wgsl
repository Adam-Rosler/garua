// Light that the lens scatters: a chain of half-size pictures, 13-tap down, 9-tap up. The first step keeps a faint veil of everything and adds the full
// strength of what is brighter than white, so lamps, signs and glints glow while a bright sky does not turn the blacks grey.
struct FSQ { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@group(0) @binding(0) var tI: texture_2d<f32>;
@group(0) @binding(1) var sL: sampler;
fn finf(x: f32, e: f32) -> f32 { return select(x, e, (bitcast<u32>(x) & 0x7f800000u) == 0x7f800000u); }
fn fin3(c: vec3f) -> vec3f { return select(clamp(c, vec3f(-60000.0), vec3f(60000.0)), vec3f(0.0), (bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
fn s(uv: vec2f) -> vec3f { let c = clamp(fin3(textureSampleLevel(tI, sL, uv, 0.0).rgb), vec3f(0.0), vec3f(900.0));
#if FIRST
  let l = max(c.r, max(c.g, c.b)); return c * (0.16 + 0.84 * smoothstep(0.9, 3.5, l)) / (1.0 + l * 0.02);
#else
  return c;
#endif
}
@fragment fn down(i: FSQ) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(tI)); let u = i.uv; let e = s(u);
  let a = s(u + t * vec2f(-2, -2)); let b = s(u + t * vec2f(0, -2)); let c = s(u + t * vec2f(2, -2)); let d = s(u + t * vec2f(-2, 0)); let f = s(u + t * vec2f(2, 0)); let g = s(u + t * vec2f(-2, 2)); let h = s(u + t * vec2f(0, 2)); let k = s(u + t * vec2f(2, 2));
  let j = s(u + t * vec2f(-1, -1)); let l = s(u + t * vec2f(1, -1)); let m = s(u + t * vec2f(-1, 1)); let n = s(u + t * vec2f(1, 1));
  return vec4f(e * 0.125 + (a + c + g + k) * 0.03125 + (b + d + f + h) * 0.0625 + (j + l + m + n) * 0.125, 1.0);
}
@fragment fn up(i: FSQ) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(tI)); let u = i.uv; var c = s(u) * 4.0;
  c += (s(u + t * vec2f(-1, 0)) + s(u + t * vec2f(1, 0)) + s(u + t * vec2f(0, -1)) + s(u + t * vec2f(0, 1))) * 2.0;
  c += s(u + t * vec2f(-1, -1)) + s(u + t * vec2f(1, -1)) + s(u + t * vec2f(-1, 1)) + s(u + t * vec2f(1, 1)); return vec4f(c / 16.0, 1.0);
}
