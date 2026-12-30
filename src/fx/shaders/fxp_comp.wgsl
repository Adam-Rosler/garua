#include "frame.wgsl"
@group(1) @binding(0) var tC: texture_2d<f32>;
@group(1) @binding(1) var tZ: texture_depth_2d;
@group(1) @binding(2) var gD: texture_depth_2d;
#include "fxp_up.wgsl"
/** Low resolution depth. Flat surfaces, also very slanted ones: the mean of the block, which lies exactly on the surface. Edges: nearest and farthest sample in a checkerboard, so both sides survive */
struct DO { @builtin(frag_depth) d: f32 }
@fragment fn down(i: FSQ) -> DO {
  let s = F.res.xy / vec2f(textureDimensions(tC)); let q = vec2i(i.pos.xy); let b = vec2i(floor(vec2f(q) * s)); let e = max(vec2i(ceil(s)) - 1, vec2i(1)); let m = vec2i(F.res.xy) - 1; let l = b + e;
  let a = textureLoad(gD, min(b, m), 0); let c = textureLoad(gD, min(vec2i(l.x, b.y), m), 0); let d = textureLoad(gD, min(vec2i(b.x, l.y), m), 0); let f = textureLoad(gD, min(l, m), 0); let n = max(max(a, c), max(d, f)); let r = min(min(a, c), min(d, f)); if (n <= 0.0 || r >= n * 0.9995) { return DO(n); } if (n < F.camF.w / FARM) { return DO(0.25 * (a + c + d + f)); }
  // depth is linear in screen space on a flat surface: the block has to continue evenly to one side at least, otherwise it is an edge or something thin
  let x0 = textureLoad(gD, max(b - vec2i(e.x, 0), vec2i(0)), 0); let x1 = textureLoad(gD, min(vec2i(l.x + e.x, b.y), m), 0); let y0 = textureLoad(gD, max(b - vec2i(0, e.y), vec2i(0)), 0); let y1 = textureLoad(gD, min(vec2i(b.x, l.y + e.y), m), 0); let k = 4e-4 * n;
  let even = r > 0.0 && min(abs(x0 - 2.0 * a + c), abs(a - 2.0 * c + x1)) <= 0.2 * abs(c - a) + k && min(abs(y0 - 2.0 * a + d), abs(a - 2.0 * d + y1)) <= 0.2 * abs(d - a) + k && abs(a + f - c - d) <= 0.2 * (n - r) + k;
  return DO(select(select(n, r, ((q.x + q.y) & 1) == 0), 0.25 * (a + c + d + f), even)); }
/** depth aware upsampling, premultiplied */
@fragment fn up(i: FSQ) -> @location(0) vec4f { let u = up4(tZ, textureLoad(gD, vec2i(i.pos.xy), 0), i.pos.xy); var r = vec4f(0.0); for (var k = 0; k < 4; k++) { r += textureLoad(tC, u.q[k], 0) * u.w[k]; } if (r.a <= 0.0 && r.r + r.g + r.b <= 0.0) { discard; } return r; }
/** factor for the picture below (blend mode multiplies) */
@fragment fn mul(i: FSQ) -> @location(0) vec4f { let c = textureLoad(tC, vec2i(i.pos.xy), 0); if (min(c.r, min(c.g, c.b)) >= 0.999) { discard; } return vec4f(c.rgb + (ign(i.pos.xy) - 0.5) / 1023.0, 1.0); }
