// Ocean spectrum → displacement and slopes. Four cascades, eight real fields each packed into four complex transforms; rows then columns, each in one workgroup.
#include "atmo_sea_struct.wgsl"
const PI = 3.14159265359; const TAU = 6.28318530718; const N = ${N}u; const LOG = ${LOG}u;
@group(0) @binding(0) var<uniform> S: Sea;
@group(0) @binding(1) var iD: texture_2d_array<f32>;
@group(0) @binding(2) var iS: texture_2d_array<f32>;
@group(0) @binding(3) var oD: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var oS: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(5) var<storage, read> H0: array<vec4f>;            // h0(k), conj(h0(-k))
@group(0) @binding(6) var<storage, read_write> B: array<vec4f>;
var<workgroup> W0: array<vec4f, ${N}>; var<workgroup> W1: array<vec4f, ${N}>;
fn cm(a: vec4f, w: vec2f) -> vec4f { return vec4f(a.x * w.x - a.y * w.y, a.x * w.y + a.y * w.x, a.z * w.x - a.w * w.y, a.z * w.y + a.w * w.x); }
fn mu(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn fft(l: u32) { for (var s = 0u; s < LOG; s++) { workgroupBarrier(); let h = 1u << s; for (var b = l; b < N / 2u; b += 64u) { let m = b & (h - 1u); let i = ((b >> s) << (s + 1u)) | m; let a = PI * f32(m) / f32(h); let w = vec2f(cos(a), sin(a)); let t0 = cm(W0[i + h], w); let t1 = cm(W1[i + h], w); let u0 = W0[i]; let u1 = W1[i]; W0[i + h] = u0 - t0; W1[i + h] = u1 - t1; W0[i] = u0 + t0; W1[i] = u1 + t1; } } workgroupBarrier(); }
fn rev(i: u32) -> u32 { return reverseBits(i) >> (32u - LOG); }
@compute @workgroup_size(64) fn rows(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) l: u32) { let c = g.y; let dk = TAU / S.patchL[c]; let hn = i32(N / 2u);
  for (var i = l; i < N; i += 64u) { var n = vec2i(i32(i), i32(g.x)); if (n.x >= hn) { n.x -= 2 * hn; } if (n.y >= hn) { n.y -= 2 * hn; } let k = vec2f(n) * dk; let kl = length(k); var a0 = vec4f(0.0); var a1 = vec4f(0.0); let q = H0[(c * N + g.x) * N + i]; if (kl > 0.0 && any(q != vec4f(0.0))) { let w0 = TAU / 1024.0; let om = max(1.0, round(sqrt(9.81 * kl * (1.0 + sq(kl / 370.0))) / w0)); let ph = fract(om * S.time.y / 1024.0) * TAU; let e = vec2f(cos(ph), sin(ph)); let h = (vec2f(q.x * e.x + q.y * e.y, q.y * e.x - q.x * e.y) + vec2f(q.z * e.x - q.w * e.y, q.z * e.y + q.w * e.x)) * S.band[c]; let u = k / kl; let ih = vec2f(-h.y, h.x); a0 = vec4f(mu(ih, u), h + k.x * u.y * -ih); a1 = vec4f(mu(ih, k), -mu(h, k * u)); } let r = rev(i); W0[r] = a0; W1[r] = a1; }
  fft(l); for (var i = l; i < N; i += 64u) { let o = ((c * N + i) * N + g.x) * 2u; B[o] = W0[i]; B[o + 1u] = W1[i]; } }
fn sq(x: f32) -> f32 { return x * x; }
@compute @workgroup_size(64) fn cols(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) l: u32) { let c = g.y; for (var j = l; j < N; j += 64u) { let o = ((c * N + g.x) * N + j) * 2u; let r = rev(j); W0[r] = B[o]; W1[r] = B[o + 1u]; }
  fft(l); let L = S.fft.z; for (var j = l; j < N; j += 64u) { let a = W0[j]; let b = W1[j]; let q = vec2i(vec2u(g.x, j)); let sj = L * sqrt(max(S.mss[c], 4e-4)) /* long low waves never break */; let J = (1.0 + L * b.z) * (1.0 + L * b.w) - sq(L * a.w); let old = textureLoad(iD, q, c, 0).a; let born = sat1((1.0 - S.fft.w * sj - J) / (0.55 * sj)); let foam = max(old * exp(-S.time.z / (1.6 + 2.6 * f32(c == 0u) + 1.6 * f32(c == 1u))), born * f32(c < 3u)); textureStore(oD, q, c, vec4f(a.x * L, a.z, a.y * L, foam)); /* slope of the displaced surface and its square: the mip levels then know how rough a whole pixel is */ let sl = b.xy / max(vec2f(1.0) + b.zw * L, vec2f(0.35)); textureStore(oS, q, c, vec4f(sl, dot(sl, sl), 0.0)); } }
fn sat1(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
@compute @workgroup_size(8, 8) fn mips(@builtin(global_invocation_id) g: vec3u) { let q = vec2i(g.xy) * 2; let c = i32(g.z); var d = vec4f(0.0); var s = vec4f(0.0); for (var i = 0; i < 4; i++) { let p = q + vec2i(i & 1, i >> 1); d += textureLoad(iD, p, c, 0); s += textureLoad(iS, p, c, 0); } textureStore(oD, vec2i(g.xy), c, d * 0.25); textureStore(oS, vec2i(g.xy), c, s * 0.25); }
