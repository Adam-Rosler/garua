// The colour of the real ground, laid over the ground materials after the G-buffer: numbers measured in the district (tools/world/tones.py, 4 m; the finer structure is made here).
// Which kind of ground a pixel shows is written in the sky byte: 254 roadway, 253 paving, 252 rock and steep soil, 251 lawn, 250 sand, gravel, bare earth (tint.ts).
#include "frame.wgsl"
#if BACK
@group(1) @binding(0) var tNew: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) vi: u32) -> FSQ { var o: FSQ; let p = vec2f(select(-1.0, 3.0, vi == 1u), select(-1.0, 3.0, vi == 2u)); o.pos = vec4f(p, 0.5, 1.0); o.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); return o; }
/** normals of the cliff back into the G-buffer */
@fragment fn back(i: FSQ) -> @location(0) vec4f { let n = textureLoad(tNew, vec2i(i.pos.xy), 0); if (n.x + n.y <= 0.0) { discard; } return vec4f(n.xyz, 0.0); }
#else
#include "gout.wgsl"
@group(1) @binding(0) var gM: texture_2d<f32>;
@group(1) @binding(1) var gD: texture_depth_2d;
@group(1) @binding(2) var gN: texture_2d<f32>;
@group(1) @binding(3) var tT: texture_2d<f32>;                        // r roadway, g paving, b natural ground (0.5 = as the material, ±1.5 stops), a dry
@group(1) @binding(4) var tS: texture_2d<f32>;                        // metres along the cliff (0 = no cliff), 8 m, exact numbers: interpolated by hand
@group(1) @binding(5) var tC: texture_2d<f32>;                        // r height on the cliff 0 foot … 1 edge, g share covered by plants
@group(1) @binding(6) var sL: sampler;
@vertex fn vs(@builtin(vertex_index) vi: u32) -> FSQ { var o: FSQ; let p = vec2f(select(-1.0, 3.0, vi == 1u), select(-1.0, 3.0, vi == 2u)); o.pos = vec4f(p, 0.5, 1.0); o.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); return o; }
/** smooth noise whose cells meet: 0.1031 of the common hash is rounded differently for a corner seen from the left and from the right cell, and the soil showed hard-edged squares. 211/2048 times a whole number is exact */
fn corner(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * (211.0 / 2048.0)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noise(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f); return mix(mix(corner(i), corner(i + vec2f(1.0, 0.0)), u.x), mix(corner(i + vec2f(0.0, 1.0)), corner(i + vec2f(1.0, 1.0)), u.x), u.y); }
const SIZE = vec2f(7424.0, 5376.0);
fn kind(q: vec2i) -> u32 { let m = textureLoad(gM, q, 0); let s = unpackShade(m.y); if (s != 13u && s != 9u) { return 0u; } let c = u32(m.w * 255.0 + 0.5); if (c < 250u || c > 254u || (s == 9u && c != 251u)) { return 0u; } return c; }
fn stops(x: f32) -> f32 { return exp2((x - 0.50196) * 3.0); }
/** picture × a + add: darker by a factor, brighter by adding the colour the ground has on average */
fn tone(k: f32, avg: vec3f) -> vec4f { return select(vec4f(0.0, 0.0, 0.0, k), vec4f(avg * (k - 1.0), 1.0), k > 1.0); }
/** earth from near: clods, grit, pebbles, bits of straw. Strength per size from the aerial photo (sunlit lawns and soil vary by 10 % at 10 cm, 8 % at 25 cm, 5 % at 50 cm). x brightness factor, y straw, z noise that frays the edge of the grass; px = metres per pixel */
fn earthNear(p: vec2f, px: f32) -> vec3f {
  let k1 = 1.0 - smoothstep(0.07, 0.22, px); if (k1 <= 0.0) { return vec3f(1.0, 0.0, 0.0); } let k2 = 1.0 - smoothstep(0.02, 0.07, px); let k3 = 1.0 - smoothstep(0.007, 0.022, px); let r1 = vec2f(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); let r2 = vec2f(p.x * 0.28 + p.y * 0.96, p.y * 0.28 - p.x * 0.96); let a = noise(r1 * 3.7 + 3.0) - 0.5; let b = noise(r2 * 9.1) - 0.5; var m = 1.0 + (0.42 * a + 0.50 * b) * k1; var st = 0.0; var e = 0.35 * a + 0.75 * b;
  if (k2 > 0.0) { let c = noise(r1 * 27.0 + 11.0) - 0.5; m += 0.44 * c * k2; e += 0.75 * c * k2; let q = p * 15.0; let id = floor(q); let h = hash22(id + 5.0); if (h.x < 0.15) { let r = 0.10 + 0.20 * h.y; let d = length(q - id - 0.3 - 0.4 * hash22(id + 91.0)); m += (h.y * 1.1 - 0.35) * (1.0 - smoothstep(r * 0.7, r, d)) * k2; }
    let u = vec2f(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6); st = max(smoothstep(0.80, 0.90, noise(u * vec2f(12.0, 75.0))), smoothstep(0.82, 0.92, noise(p * vec2f(80.0, 13.0) + 40.0))) * k2; }
  if (k3 > 0.0) { m += 0.36 * (noise(r2 * 83.0) - 0.5) * k3; } return vec3f(max(m, 0.35), st, e * k1); }
@fragment fn flat(i: FSQ) -> @location(0) vec4f {
  let q = vec2i(i.pos.xy); let c = kind(q); if (c == 0u || c == 252u) { discard; } let d = textureLoad(gD, q, 0); if (d <= 0.0) { discard; }
  let rel = relFromDepth(i.uv, d); let p = rel + F.cam.xyz; let uv = (p.xz + vec2f(3712.0, 2688.0)) / SIZE; if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { discard; }
  // one value stands for 4 x 4 m: its border is broken up, and in it the ground varies like the ground around it
  let n1 = noise(p.xz * 0.55); let n2 = noise(p.xz * 2.3 + 7.0); let far = smoothstep(60.0, 260.0, length(rel)); let j = (vec2f(n1, noise(p.xz * 0.55 + 31.0)) - 0.5) * 3.4 / SIZE; let t = textureSampleLevel(tT, sL, uv + j, 0.0); let grain = (n1 * 0.55 + n2 * 0.45 - 0.5) * (1.0 - far);
  if (c == 254u) { return tone(stops(t.r) * (1.0 + grain * 0.10), vec3f(0.210, 0.208, 0.198)); }
  let px = length(rel) * F.camU.w * 2.0 / F.res.y;
  if (c == 253u) { let near = 1.0 - smoothstep(0.10, 0.40, px); let wear = 0.22 * (noise(p.xz * 1.25 + 60.0) - 0.5) + 0.22 * (noise(p.xz * 3.1 + 80.0) - 0.5); return tone(stops(t.g) * (1.0 + grain * 0.14 + wear * near), vec3f(0.350, 0.335, 0.300)); }   // trodden and rained on: 5 % at every size from 25 cm to 2 m in the aerial photo
  let k = stops(t.b) * (1.0 + grain * 0.16); if (c == 250u) { return tone(k, vec3f(0.240, 0.215, 0.175)); }
  // lawns: first straw between the green, then the bare earth shows. On slopes the plants leave gaps
  let sl = textureSampleLevel(tC, sL, uv + j, 0.0); let cv = select(1.0, smoothstep(0.30, 0.66, sl.g + grain * 0.7), textureLoad(tS, vec2i(uv * vec2f(928.0, 672.0)), 0).r > 0.0 && sl.r > 0.04 && sl.r < 0.96);
  let dry0 = max(smoothstep(0.10, 0.92, t.a + grain * 3.6 * t.a * (1.0 - t.a)), 1.0 - cv); let en = earthNear(p.xz, px); let dry = mix(dry0, smoothstep(0.20, 0.80, dry0 + en.z * 3.2 * dry0 * (1.0 - dry0)), 1.0 - smoothstep(0.07, 0.22, px));
  if (unpackShade(textureLoad(gM, q, 0).y) == 9u) { let w = dry * (0.62 + 0.30 * n2); let straw = mix(vec3f(0.150, 0.146, 0.074), vec3f(0.268, 0.228, 0.152), smoothstep(0.50, 0.95, dry + 0.30 * (n1 - 0.5))) * (0.90 + 0.20 * n2); let b = tone(k, vec3f(0.090, 0.122, 0.048) * (1.0 - w)); return vec4f(straw * w * k * mix(1.0, 0.60, F.weather.x) + b.rgb, b.a * (1.0 - w)); }   // the blades themselves turn to straw, not to earth: olive first, pale where it is driest
  var earth = mix(vec3f(0.150, 0.140, 0.080), vec3f(0.262, 0.232, 0.186), smoothstep(0.55, 0.95, dry)) * (0.88 + 0.24 * n2) * en.x; earth = mix(earth, vec3f(0.330, 0.262, 0.150), en.y * 0.55); let w = dry * 0.88;
  let b = tone(k, vec3f(0.090, 0.122, 0.048) * (1.0 - w)); return vec4f(earth * w * k * mix(1.0, mix(0.45, 0.60, en.y), F.weather.x) + b.rgb, b.a * (1.0 - w));   // what is laid over the material must get wet like the material: soil keeps 45 % of its light, straw 60 % (wetMul in tex/world/manifest.json)
}
// ---- cliffs: conglomerate of the river Rímac in beds, cut by gullies that run down to the beach, creepers hanging from the upper edge
/** noise of one coordinate */
fn n1(x: f32, seed: f32) -> f32 { let i = floor(x); let f = x - i; return mix(hash21(vec2f(i, seed)), hash21(vec2f(i + 1.0, seed)), f * f * (3.0 - 2.0 * f)); }
/** cross-section of a slope the rain has cut: broad rounded ribs, sharp creases between them (0) */
fn rib(x: vec2f) -> f32 { return pow(abs(noise(x) * 2.0 - 1.0) + 1e-4, 0.62); }
/** relief of the gullies in metres (0 = in the crease). u metres along the cliff, v height above the sea, px metres per pixel */
fn gully(u: f32, v: f32, px: f32) -> f32 {
  let w = u + 7.0 * (noise(vec2f(u * 0.045, v * 0.034)) - 0.5) + 3.4 * (noise(vec2f(u * 0.15 + 7.0, v * 0.085)) - 0.5) + 1.0 * (noise(vec2f(u * 0.55 + 3.0, v * 0.33)) - 0.5);
  var h = 2.9 * rib(vec2f(w / 10.5, v * 0.017)) + 0.95 * rib(vec2f(w / 3.4 + 31.0, v * 0.040)) * smoothstep(2.4, 0.8, px) + 0.8 * noise(vec2f(u * 0.33, v * 0.38));
  if (px < 0.7) { let k = smoothstep(0.7, 0.2, px); h += k * (0.24 * rib(vec2f(w / 0.95 + 57.0, v * 0.10)) + 0.30 * noise(vec2f(u * 1.15, v * 1.3) + 9.0) + 0.34 * n1(v * 0.80 + 0.5 * noise(vec2f(u * 0.07, 2.0)), 21.0)); } return h; }
struct Two { @location(0) c: vec4f, @location(1) n: vec4f }
@fragment fn cliff(i: FSQ) -> Two {
  let q = vec2i(i.pos.xy); if (kind(q) != 252u) { discard; } let d = textureLoad(gD, q, 0); if (d <= 0.0) { discard; } let rel = relFromDepth(i.uv, d); let p = rel + F.cam.xyz; let uv = (p.xz + vec2f(3712.0, 2688.0)) / SIZE; let N = textureLoad(gN, q, 0); let n = octDec(N.xy); let dist = length(rel); let px = dist * F.camU.w * 2.0 / F.res.y;
  let j = (vec2f(noise(p.xz * 0.55), noise(p.xz * 0.55 + 31.0)) - 0.5) * 3.4 / SIZE; let inside = all(uv > vec2f(0.0)) && all(uv < vec2f(1.0)); let t = select(vec4f(0.5), textureSampleLevel(tT, sL, uv + j, 0.0), inside); let cl = select(vec2f(0.5, 0.0), textureSampleLevel(tC, sL, uv + j, 0.0).rg, inside);
  // length along the edge between four cells, and which way it runs
  let g = uv * vec2f(928.0, 672.0) - 0.5; let g0 = vec2i(floor(g)); let f = g - floor(g); let a = textureLoad(tS, clamp(g0, vec2i(0), vec2i(927, 671)), 0).r; let b = textureLoad(tS, clamp(g0 + vec2i(1, 0), vec2i(0), vec2i(927, 671)), 0).r; let c = textureLoad(tS, clamp(g0 + vec2i(0, 1), vec2i(0), vec2i(927, 671)), 0).r; let e = textureLoad(tS, clamp(g0 + vec2i(1, 1), vec2i(0), vec2i(927, 671)), 0).r;
  let lo = min(min(a, b), min(c, e)); let hi = max(max(a, b), max(c, e)); let ok = select(0.0, 1.0, lo > 0.0 && hi - lo < 26.0); let u = select(p.x * 0.8 + p.z * 0.6, mix(mix(a, b, f.x), mix(c, e, f.x), f.y), ok > 0.0); var T = vec3f(b - a + e - c, 0.0, c - a + e - b); T = T / max(length(T), 1e-3);
  let steep = smoothstep(0.93, 0.70, n.y); let e1 = max(0.07, px * 0.8); let h0 = gully(u, p.y, px); let h1 = gully(u + e1, p.y, px); let h2 = gully(u, p.y + e1, px); let amp = steep * mix(0.35, 1.0, ok); let deep = sat(1.0 - h0 / 1.7); let rise = sat(cl.r * 6.0) * mix(0.45, 1.0, smoothstep(1.0, 0.80, cl.r));   // shallow at the edge and where the scree begins
  // beds: gravel with layers of sand and thin brown clay, nearly level, a little wavy
  let y = p.y + 3.6 * (noise(p.xz * 0.013) - 0.5) + 0.7 * (noise(p.xz * 0.09 + 5.0) - 0.5); var col = mix(vec3f(0.196, 0.172, 0.147), vec3f(0.262, 0.236, 0.200), n1(y * 0.21, 3.0)) * (0.90 + 0.20 * n1(y * 0.83, 7.0));
  col *= 1.0 + (n1(y * 3.1, 11.0) - 0.5) * 0.20 * smoothstep(0.30, 0.08, px); col = mix(col, vec3f(0.330, 0.296, 0.238), 0.55 * smoothstep(0.66, 0.80, noise(vec2f(u * 0.018, y * 0.33)))); col = mix(col, vec3f(0.158, 0.122, 0.096), 0.50 * smoothstep(0.72, 0.84, noise(vec2f(u * 0.011 + 40.0, y * 0.47))));
  col *= 0.90 + 0.20 * noise(vec2f(u * 0.11, p.y * 0.09 + 3.0)); col *= mix(1.0, mix(1.08, 0.50, deep * deep), amp * rise);                                                                       // rills hold the shade and the damp
  col = mix(col, vec3f(0.292, 0.262, 0.216) * (0.9 + 0.2 * noise(p.xz * 0.8)), 0.62 * smoothstep(0.62, 0.90, n.y));                                                                 // dust and scree where it lies flatter
  col = mix(col, vec3f(0.168, 0.134, 0.100), 0.55 * smoothstep(0.90, 0.985, cl.r)); col *= stops(t.b);                                                                              // topsoil below the edge
  // creepers: thick near the edge, thinning out downwards, brown where they end
  let gn = noise(p.xz * 0.31 + vec2f(0.0, p.y * 0.2)) * 0.6 + noise(p.xz * 1.35 + vec2f(p.y * 0.7, 3.0)) * 0.4 - 0.5; let cv = cl.g + gn * 0.62 * smoothstep(0.02, 0.15, cl.g) * smoothstep(1.0, 0.85, cl.g); let green = smoothstep(0.40, 0.58, cv); let rim = smoothstep(0.26, 0.42, cv) * (1.0 - smoothstep(0.50, 0.70, cv));
  col = mix(col, vec3f(0.176, 0.118, 0.056) * (0.8 + 0.4 * noise(p.xz * 2.1)), rim * 0.60); col = mix(col, mix(vec3f(0.060, 0.098, 0.030), vec3f(0.122, 0.168, 0.060), noise(p.xz * 0.9 + 11.0)) * (0.72 + 0.5 * noise(p.xz * 2.7 + vec2f(p.y * 1.3, 5.0))) * stops(mix(0.5, t.b, 0.5)), green);
  var o: Two; let k = min(col / vec3f(0.285, 0.239, 0.181), vec3f(2.0)); let m = min(1.0, min(k.r, min(k.g, k.b)) * 0.5); o.c = vec4f(min(k - m, vec3f(1.0)), m);                // the texture (mean 0.285 0.239 0.181) keeps its stones
  let tuft = vec3f(noise(p.xz * 1.9 + vec2f(p.y * 0.9, 0.0)) - 0.5, 0.0, noise(p.xz * 1.9 + vec2f(17.0, p.y * 0.9)) - 0.5) * smoothstep(0.7, 0.2, px); let B = normalize(cross(T, n)); let up = B * select(-1.0, 1.0, B.y > 0.0);   // clumps of plants have a round top
  let nn = normalize(n - (T * (h1 - h0) + up * (h2 - h0)) / e1 * (amp * rise * (1.0 - 0.75 * green)) + tuft * 1.3 * green); o.n = vec4f(max(octEnc(nn), vec2f(0.002)), N.z, 1.0); return o;
}
#endif
