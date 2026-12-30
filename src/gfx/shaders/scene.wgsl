struct Instance { r0: vec4f, r1: vec4f, r2: vec4f, p0: vec4f, p1: vec4f, p2: vec4f, fade: f32, emissive: f32, bone: u32, bonePrev: u32, model: u32, tint: u32, light: u32, flags: u32 }
struct Model { mn: vec3f, radius: f32, ext: vec3f, lods: u32, center: vec3f, maxDist: f32, dist: vec4f, first: vec4u, count: vec4u }
struct Material { base: vec4f, emissive: vec3f, flags: u32, tA: u32, tN: u32, tO: u32, cutoff: f32, rough: f32, metal: f32, nrmK: f32, height: f32, uvs: vec2f, coat: f32, trans: f32, avg: vec3f, porosity: f32, extra: vec4f, wet: vec4f /* albedo factor when soaked (0 = from porosity), mean height, cells per repeat xy (0 = none) */ }
@group(1) @binding(0) var<storage, read> instances: array<Instance>;
@group(1) @binding(1) var<storage, read> models: array<Model>;
@group(1) @binding(2) var<storage, read> visible: array<u32>;
@group(1) @binding(3) var<storage, read> bones: array<vec4f>;
@group(1) @binding(4) var<storage, read> materials: array<Material>;
#if !T16
@group(1) @binding(5) var tA0: texture_2d_array<f32>;
#endif
@group(1) @binding(6) var tA1: texture_2d_array<f32>;
@group(1) @binding(7) var tA2: texture_2d_array<f32>;
#if !LITE
#if !T16
@group(1) @binding(8) var tN0: texture_2d_array<f32>;
#endif
@group(1) @binding(9) var tN1: texture_2d_array<f32>;
@group(1) @binding(10) var tN2: texture_2d_array<f32>;
#if !T16
@group(1) @binding(11) var tO0: texture_2d_array<f32>;
#endif
@group(1) @binding(12) var tO1: texture_2d_array<f32>;
@group(1) @binding(13) var tO2: texture_2d_array<f32>;
#endif
@group(1) @binding(14) var sAniso: sampler;
@group(1) @binding(15) var tDyn: texture_2d_array<f32>;
const IF_SKIN = 1u; const IF_DEFORM = 2u; const IF_FADE = 4u; const IF_NOSHADOW = 8u; const IF_DYNAMIC = 16u; const IF_HIDDEN = 32u; const IF_NOMAIN = 128u; const IF_DYNUV = 256u; const IF_AMBDIR = 512u; const IF_FIRST_PERSON = 1024u; const IF_FIRST_PERSON_ARMS = 2048u; const MF_DYN = 65536u;
const SH_DEFAULT = 0u; const SH_FOLIAGE = 1u; const SH_SKIN = 2u; const SH_HAIR = 3u; const SH_CLOTH = 4u; const SH_CARPAINT = 5u; const SH_GLASS = 6u; const SH_EMISSIVE = 7u; const SH_WINDOW = 8u; const SH_TERRAIN = 9u; const SH_FUR = 11u; const SH_WATER = 12u;
const MF_MASK = 16u; const MF_DOUBLE = 32u; const MF_TINT = 64u; const MF_WORLDUV = 256u; const MF_EMTINT = 1024u; const MF_NIGHT = 2048u; const MF_FLICKER = 4096u; const MF_POROUS = 8192u; const MF_REGION = 32768u; const MF_STOCH = 131072u; const MF_TINTMASK = 262144u;
@group(1) @binding(16) var tA3: texture_2d_array<f32>;
@group(1) @binding(17) var tA4: texture_2d_array<f32>;
#if !LITE
@group(1) @binding(18) var tN3: texture_2d_array<f32>;
@group(1) @binding(19) var tN4: texture_2d_array<f32>;
@group(1) @binding(20) var tO3: texture_2d_array<f32>;
@group(1) @binding(21) var tO4: texture_2d_array<f32>;
#endif
/** texture reference: layer 0..11, size class 12..14, missing top mips 16..19, valid 31. Only textures smaller than the smallest class have missing mips; for them the gradients are kept so long that the sampler never reaches a mip that does not exist. */
struct TG { a: vec2f, b: vec2f }
fn texGrad(t: u32, half: f32, dx: vec2f, dy: vec2f) -> TG { let lift = (t >> 16u) & 15u; if (lift == 0u) { return TG(dx, dy); } let m = max(max(length(dx), length(dy)), f32(1u << lift) * half / 128.0); return TG(vec2f(m, 0.0), vec2f(0.0, m)); }
fn texA(t: u32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec4f {
  let l = i32(t & 0xfffu); let g = texGrad(t, 1.0, dx, dy);
  switch ((t >> 12u) & 7u) {
#if !T16
    case 0u: { return textureSampleGrad(tA0, sAniso, uv, l, g.a, g.b); }
#endif
    case 1u: { return textureSampleGrad(tA1, sAniso, uv, l, g.a, g.b); }
    case 2u: { return textureSampleGrad(tA2, sAniso, uv, l, g.a, g.b); }
    case 3u: { return textureSampleGrad(tA3, sAniso, uv, l, g.a, g.b); }
    default: { return textureSampleGrad(tA4, sAniso, uv, l, g.a, g.b); }
  }
}
#if LITE
fn texN(t: u32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec2f { return vec2f(0.5); }
fn texO(t: u32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec4f { return vec4f(1.0, 0.5, 1.0, 0.5); }
#else
fn texN(t: u32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec2f {
  let l = i32(t & 0xfffu); let g = texGrad(t, 1.0, dx, dy);
  switch ((t >> 12u) & 7u) {
#if !T16
    case 0u: { return textureSampleGrad(tN0, sAniso, uv, l, g.a, g.b).xy; }
#endif
    case 1u: { return textureSampleGrad(tN1, sAniso, uv, l, g.a, g.b).xy; }
    case 2u: { return textureSampleGrad(tN2, sAniso, uv, l, g.a, g.b).xy; }
    case 3u: { return textureSampleGrad(tN3, sAniso, uv, l, g.a, g.b).xy; }
    default: { return textureSampleGrad(tN4, sAniso, uv, l, g.a, g.b).xy; }
  }
}
fn texO(t: u32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec4f {
  let l = i32(t & 0xfffu); let g = texGrad(t, 2.0, dx, dy);
  switch ((t >> 12u) & 7u) {
#if !T16
    case 0u: { return textureSampleGrad(tO0, sAniso, uv, l, g.a, g.b); }
#endif
    case 1u: { return textureSampleGrad(tO1, sAniso, uv, l, g.a, g.b); }
    case 2u: { return textureSampleGrad(tO2, sAniso, uv, l, g.a, g.b); }
    case 3u: { return textureSampleGrad(tO3, sAniso, uv, l, g.a, g.b); }
    default: { return textureSampleGrad(tO4, sAniso, uv, l, g.a, g.b); }
  }
}
#endif
/** runtime atlas: instance.bone = x|y<<16 (texels), instance.bonePrev = w|h<<13|layer<<26 */
fn texDyn(I: Instance, uv0: vec2f, dx: vec2f, dy: vec2f) -> vec4f { let o = vec2f(f32(I.bone & 0xffffu), f32(I.bone >> 16u)); let s = vec2f(f32(I.bonePrev & 0x1fffu), f32((I.bonePrev >> 13u) & 0x1fffu)); let uv = (o + clamp(uv0, vec2f(0.002), vec2f(0.998)) * s) / 2048.0; return textureSampleGrad(tDyn, sAniso, uv, i32(I.bonePrev >> 26u), dx * s / 2048.0, dy * s / 2048.0); }
