// Temporal anti-aliasing and upscaling: jittered frames at render resolution are collected in a picture at output resolution
#include "frame.wgsl"
@group(1) @binding(0) var tC: texture_2d<f32>;
@group(1) @binding(1) var tH: texture_2d<f32>;   // last output, pre-exposed with EX.prev
@group(1) @binding(2) var tS: texture_2d<f32>;   // state of the last frame: collected samples / 32, life of the lock on a thin line, frames without motion / 16, own speed
@group(1) @binding(3) var tM: texture_2d<f32>;   // see taa_prep.wgsl
struct Out { @location(0) c: vec4f, @location(1) s: vec4f }
const NM = 32.0;
fn tm(c: vec3f) -> vec3f { return c / (1.0 + max(c.r, max(c.g, c.b))); }
fn itm(c: vec3f) -> vec3f { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-4); }
fn ycc(c: vec3f) -> vec3f { return vec3f(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
fn rgb(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
/** the last picture, without what must never be collected */ fn old(uv: vec2f) -> vec3f { return fin3(textureSampleLevel(tH, sLinC, uv, 0.0).rgb); }
/** Catmull-Rom with five bilinear taps */
fn hist(uv: vec2f) -> vec3f {
  let s = F.out.xy; let p = uv * s; let c = floor(p - 0.5) + 0.5; let f = p - c; let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f); let w12 = w1 + w2;
  let t0 = (c - 1.0) / s; let t3 = (c + 2.0) / s; let t12 = (c + w2 / w12) / s; let a = w12.x * w0.y; let b = w0.x * w12.y; let m = w12.x * w12.y; let d = w3.x * w12.y; let e = w12.x * w3.y; let mid = old(t12);
  let r = old(vec2f(t12.x, t0.y)) * a + old(vec2f(t0.x, t12.y)) * b + mid * m + old(vec2f(t3.x, t12.y)) * d + old(vec2f(t12.x, t3.y)) * e;
  return max(r / (a + b + m + d + e), vec3f(0.0));
}
/** Lanczos with two lobes, x2 = squared distance (after AMD FidelityFX Super Resolution, MIT) */
fn lanczos2(x2: f32) -> f32 { let x = min(x2, 4.0); let a = 0.4 * x - 1.0; let b = 0.25 * x - 1.0; return (1.5625 * a * a - 0.5625) * b * b; }
@fragment fn fs(i: FSQ) -> Out {
  let sp = i.uv * F.res.xy + F.jitter.xy * vec2f(0.5, -0.5) * F.res.xy; let mxq = vec2i(F.res.xy) - 1; let ip = clamp(vec2i(floor(sp)), vec2i(0), mxq); let M = fin4(textureLoad(tM, ip, 0)); let vel = M.xy; let hu = i.uv - vel; let spd = length(vel * F.out.xy); let up = F.out.x * F.res.z;
  let left = M.w < 0.0; let pk = u32(select(M.w, -1.0 - M.w, left) + 0.5); let thin = (pk & 1u) == 1u; let cov = f32((pk >> 1u) & 15u) / 15.0; let own = f32(pk >> 5u) / 63.0; let fresh = M.z > 1.5 || any(hu < vec2f(0.0)) || any(hu > vec2f(1.0)) || F.misc.x < 2.0; let change = select(sat(M.z), 1.0, fresh);
  var N = 0.0; var lock = 0.0; var rest = 0.0; if (!fresh) { let s = textureSampleLevel(tS, sLinC, hu, 0.0); N = s.x * NM; lock = s.y; rest = s.z; if (abs(s.w - own) > 0.07) { N = min(N, 4.0); lock = 0.0; rest = 0.0; } if (left) { N = min(N, 6.0); lock = 0.0; rest = 0.0; } } // the history belongs to something that moved differently
  // this frame: kernel as sharp as the collected samples allow
  let kb = mix(1.0, min(up, 1.99), sat(N * 0.2)); var acc = vec3f(0.0); var aw = 0.0; var m1 = vec3f(0.0); var m2 = vec3f(0.0); var mw = 0.0; var mn = vec3f(1e9); var mx = vec3f(-1e9);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let q = clamp(ip + vec2i(x, y), vec2i(0), mxq); let c = ycc(tm(max(fin3(textureLoad(tC, q, 0).rgb), vec3f(0.0)))); let o = vec2f(ip + vec2i(x, y)) + 0.5 - sp; let r2 = dot(o, o); let w = lanczos2(r2 * kb * kb); acc += c * w; aw += w; let g = exp(-1.4 * r2); m1 += c * g; m2 += c * c * g; mw += g; mn = min(mn, c); mx = max(mx, c); } }
  aw = max(aw, 0.0); m1 /= mw; let sd = sqrt(max(m2 / mw - m1 * m1, vec3f(0.0))); let cur = clamp(select(m1, acc / max(aw, 1e-4), aw > 0.02), mn, mx);
  var out: Out; if (fresh) { out.c = vec4f(max(fin3(itm(rgb(mix(m1, cur, 0.75)))), vec3f(0.0)), 1.0); out.s = vec4f(min(aw, 1.0) * 0.5 / NM, 0.0, 0.0, own); return out; }
  // history: limited to the colours around the pixel, except where a thin line was seen lately or nothing moves
  let mv = sat(spd * 0.22); let loose = 1.0 - max(mv, max(cov, change)); let h = ycc(tm(hist(hu) * clamp(EX.cur / max(EX.prev, 1e-9), 0.0, 1e4))); let gam = mix(1.5, 3.2, loose); let lo = max(mn, m1 - sd * gam); let hi = min(mx, m1 + sd * gam); let ctr = (lo + hi) * 0.5; let ex = (hi - lo) * 0.5 + 0.0015; let dv = h - ctr; let u3 = abs(dv / ex); let mu = max(u3.x, max(u3.y, u3.z)); let hc = select(h, ctr + dv / mu, mu > 1.0);
  rest = select(0.0, min(rest + 1.0 / 16.0, 1.0), spd < 0.25); let still = smoothstep(0.25, 0.03, spd) * smoothstep(0.4, 1.0, rest); let trust = max(sat(lock * 2.5), still) * (1.0 - cov) * (1.0 - change); let hh = mix(hc, h, trust);
  let cut = sat((mu - 1.35) * 0.8) * (1.0 - trust); N = mix(N, min(N, 4.0), cut); N = min(min(N, F.debug.z), mix(mix(30.0, 12.0, mv), 4.0, max(cov, change)));
  let al = clamp(aw / (N + aw), 0.004, 1.0); let r = mix(hh, cur, al);
  // lock: renewed when a sample of a line falls into this pixel, gone after about one round of the jitter pattern
  let dq = abs(vec2f(ip) + 0.5 - sp) * up; if (thin && max(dq.x, dq.y) <= 0.75) { lock = 1.0; } else { lock = max(0.0, lock - mix(0.035, 0.07, mv)); } lock *= 1.0 - change;
  out.c = vec4f(max(fin3(itm(rgb(r))), vec3f(0.0)), 1.0); out.s = vec4f(min(N + aw, NM) / NM, lock, rest * (1.0 - change), own); return out;
}
