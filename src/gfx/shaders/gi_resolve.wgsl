// accumulated probes → display volume: smooth in time, scrolls with the camera, fills probes inside solids from their lit neighbours and new ones from the coarser level
#include "frame.wgsl"
#include "citytrace.wgsl"
#include "gi_sample.wgsl"
@group(2) @binding(0) var<storage, read> probes: array<vec4u>;
@group(2) @binding(1) var<storage, read_write> state: array<u32>;
@group(2) @binding(2) var oT: texture_storage_3d<rgba16float, write>;
@group(2) @binding(3) var tP: texture_3d<f32>;
@group(2) @binding(4) var tC: texture_3d<f32>;
struct U { level: f32, k: f32, a: f32, b: f32, scroll: vec4f }
@group(2) @binding(5) var<uniform> P: U;
@group(2) @binding(6) var<storage, read> SHC: array<vec4f>;
const D = vec3i(64, 24, 64);
fn tagOf(w: vec3i) -> u32 { return (u32(w.x >> 6u) & 31u) | ((u32(floor(f32(w.y) / 24.0)) & 3u) << 5u) | ((u32(w.z >> 6u) & 31u) << 7u); }
fn idx(w: vec3i) -> u32 { let m = ((w % D) + D) % D; return u32(m.x + 64 * (m.y + 24 * m.z)) + u32(P.level) * 98304u; }
fn prev(c: vec3i) -> GiSH { return GiSH(fin4(textureLoad(tP, c, 0)), fin4(textureLoad(tP, c + vec3i(0, 24, 0), 0)), fin4(textureLoad(tP, c + vec3i(0, 48, 0), 0)), fin4(textureLoad(tP, c + vec3i(0, 72, 0), 0))); }
fn unpackP(i: u32) -> GiSH { let A = probes[i * 2u]; let B = probes[i * 2u + 1u]; return GiSH(vec4f(unpack2x16float(A.x), unpack2x16float(A.y)), vec4f(unpack2x16float(A.z), unpack2x16float(A.w)), vec4f(unpack2x16float(B.x), unpack2x16float(B.y)), vec4f(unpack2x16float(B.z), unpack2x16float(B.w))); }
/** SH-L1 of the open sky and lit ground */
fn openSky(o: f32) -> GiSH { let k = 0.001 / PI; var s: GiSH; let a = SHC[0].rgb * 0.282095 * 0.001; let x = SHC[3].rgb * 0.488603 / 3.0 * 0.001; let y = SHC[2].rgb * 0.488603 / 3.0 * 0.001; let z = SHC[1].rgb * 0.488603 / 3.0 * 0.001; s.r = vec4f(a.r, x.r, y.r, z.r) * o; s.g = vec4f(a.g, x.g, y.g, z.g) * o; s.b = vec4f(a.b, x.b, y.b, z.b) * o; s.v = vec4f(0.6, 0.0, 0.3, 0.0) * o; return s; }
@compute @workgroup_size(4, 4, 4) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let coarse = P.level > 0.5; let cell = select(F.gi.w, F.gi1.w, coarse); if (cell <= 0.0) { return; } let org = vec3i(round(select(F.gi.xyz, F.gi1.xyz, coarse) / cell)); let c = vec3i(g); let w = org + c; let i = idx(w); let st = state[i]; let known = (st >> 12u) == tagOf(w) && (st & 255u) > 0u; let solid = (st & 256u) != 0u;
  let pc = c + vec3i(P.scroll.xyz); let had = all(pc >= vec3i(0)) && all(pc < D); var s: GiSH; var k = P.k;
  if (known && !solid) { // a little smoothing with the free neighbours
    s = unpackP(i); var W = 1.0; for (var n = 0; n < 6; n++) { var o = vec3i(0); o[n >> 1u] = select(-1, 1, (n & 1) == 1); let q = c + o; if (any(q < vec3i(0)) || any(q >= D)) { continue; } let j = idx(w + o); let sn = state[j]; if ((sn >> 12u) != tagOf(w + o) || (sn & 255u) < 4u || (sn & 256u) != 0u) { continue; } let v = unpackP(j); s.r += v.r * 0.17; s.g += v.g * 0.17; s.b += v.b * 0.17; s.v += v.v * 0.17; W += 0.17; }
    s.r /= W; s.g /= W; s.b /= W; s.v /= W; }
  else if (known) { // inside a building: continue the light of the nearest open air
    var W = 0.0; s = GiSH(vec4f(0.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
    for (var n = 0; n < 6; n++) { var o = vec3i(0); o[n >> 1u] = select(-1, 1, (n & 1) == 1); let q = c + o; let r = pc + o; if (any(q < vec3i(0)) || any(q >= D) || any(r < vec3i(0)) || any(r >= D)) { continue; } let sn = state[idx(w + o)]; let kn = (sn >> 12u) == tagOf(w + o) && (sn & 255u) > 0u; if (!kn) { continue; } var f = 1.0; if ((sn & 256u) != 0u) { f = 0.04; } else if (n == 3) { f = 0.35; } let v = prev(r); s.r += v.r * f; s.g += v.g * f; s.b += v.b * f; s.v += v.v * f; W += f; }
    if (W > 0.0) { let q = 1.0 / W; s.r *= q; s.g *= q; s.b *= q; s.v *= q; } else if (had) { s = prev(pc); } else { s = openSky(0.3); }
  }
  else { // not traced yet
    k = 1.0; if (coarse) { let o = select(1.0, 0.25, (f32(w.y) + 0.5) * cell < cityTop((vec2f(w.xz) + 0.5) * cell)); s = openSky(o); }
    else { let q = ((vec3f(w) + 0.5) * cell - F.gi1.xyz) / F.gi1.w; s = giTex(tC, q); } }
  if (had && known) { let p = prev(pc); if (p.r.x + p.g.x + p.v.x > 0.0) { s.r = mix(p.r, s.r, k); s.g = mix(p.g, s.g, k); s.b = mix(p.b, s.b, k); s.v = mix(p.v, s.v, k); } }
  textureStore(oT, c, fin4(s.r)); textureStore(oT, c + vec3i(0, 24, 0), fin4(s.g)); textureStore(oT, c + vec3i(0, 48, 0), fin4(s.b)); textureStore(oT, c + vec3i(0, 72, 0), fin4(s.v));
}
