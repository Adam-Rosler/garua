#include "frame_struct.wgsl"
struct Exposure { cur: f32, prev: f32, avgLog: f32, target_: f32 }
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> EX: Exposure;
@group(0) @binding(2) var sLinC: sampler;
@group(0) @binding(3) var sLinR: sampler;
@group(0) @binding(4) var sCmp: sampler_comparison;
@group(0) @binding(5) var tNoise: texture_2d<f32>;   // 128² blue noise rgba8, tiled
@group(0) @binding(6) var tGrime: texture_2d<f32>;   // 512² with mips, tiled: r soft blotches, g dirt clouds, b vertical streaks, a fine grain
const PI = 3.14159265359; const TAU = 6.28318530718;
struct FSQ { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
// Guards for everything that is kept from frame to frame. One NaN in a history never goes away and the glow spreads it over the whole picture (black screen).
// Tested on the bits: Metal compiles with fast math, where x != x is always false and max(NaN, 0) may stay NaN (NVIDIA returns 0, so the fault is invisible there).
fn finf(x: f32, e: f32) -> f32 { return select(x, e, (bitcast<u32>(x) & 0x7f800000u) == 0x7f800000u); }
fn fin3(c: vec3f) -> vec3f { return select(clamp(c, vec3f(-60000.0), vec3f(60000.0)), vec3f(0.0), (bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
fn fin4(c: vec4f) -> vec4f { return select(clamp(c, vec4f(-60000.0), vec4f(60000.0)), vec4f(0.0), (bitcast<vec4u>(c) & vec4u(0x7f800000u)) == vec4u(0x7f800000u)); }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.0), vec3f(1.0)); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn sq(x: f32) -> f32 { return x * x; }
fn octEnc(n0: vec3f) -> vec2f { let n = n0 / (abs(n0.x) + abs(n0.y) + abs(n0.z)); var p = n.xz; if (n.y < 0.0) { p = (1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0)); } return p * 0.5 + 0.5; }
fn octDec(e: vec2f) -> vec3f { let f = e * 2.0 - 1.0; var n = vec3f(f.x, 1.0 - abs(f.x) - abs(f.y), f.y); let t = max(-n.y, 0.0); n.x += select(t, -t, n.x >= 0.0); n.z += select(t, -t, n.z >= 0.0); return normalize(n); }
fn ign(p: vec2f) -> f32 { let q = p + 5.588238 * (F.misc.x % 64.0); return fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715)))); }
fn ignS(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
fn blue(p: vec2f) -> vec4f { let o = vec2f(fract(F.misc.x * 0.7548776662), fract(F.misc.x * 0.5698402910)); return fract(textureLoad(tNoise, vec2i(p + floor(o * 128.0)) & vec2i(127), 0) + fract(F.misc.x * 0.61803398875)); }
fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn hash31(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn vnoise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y); }
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = 0.5; var s = 0.0; for (var i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= 0.5; } return s; }
fn vnoise3(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash31(i), hash31(i + vec3f(1, 0, 0)), u.x), mix(hash31(i + vec3f(0, 1, 0)), hash31(i + vec3f(1, 1, 0)), u.x), u.y), mix(mix(hash31(i + vec3f(0, 0, 1)), hash31(i + vec3f(1, 0, 1)), u.x), mix(hash31(i + vec3f(0, 1, 1)), hash31(i + vec3f(1, 1, 1)), u.x), u.y), u.z); }
fn relFromDepth(uv: vec2f, d: f32) -> vec3f { let c = vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, max(d, 1e-7), 1.0); let p = F.invViewProj * c; return p.xyz / p.w; }
fn viewRay(uv: vec2f) -> vec3f { return normalize(F.camF.xyz + F.camR.xyz * ((uv.x * 2.0 - 1.0) * F.camR.w) + F.camU.xyz * ((1.0 - uv.y * 2.0) * F.camU.w)); }
fn linDepth(d: f32) -> f32 { return F.camF.w / max(d, 1e-7); }
fn basis(n: vec3f) -> mat3x3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n); }
fn hg(c: f32, g: f32) -> f32 { let k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (4.0 * PI * k * sqrt(k)); }
