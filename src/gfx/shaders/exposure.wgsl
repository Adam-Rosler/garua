// Metering like a good camera: histogram of the picture (percentiles, centre weighted) held near the exposure that the daylight around the camera asks for,
// so a bright pavement or a dark tree does not pull a sunny street down or up. adapt() also builds the grid for local exposure.
struct Exposure { cur: f32, prev: f32, avgLog: f32, target_: f32 }
struct EU { dt: f32, comp: f32, minEV: f32, maxEV: f32, reset: f32, w: f32, h: f32, lref: f32 /* luminance of a grey card outside (nits), 0 = night */, gi: vec4f /* camera in the fine irradiance volume, w = valid */, ind: vec4f /* x = env.indoors, 1 = the camera is in a room (the volume carries outdoor light into solids and cannot know) */ }
@group(0) @binding(0) var<uniform> U: EU;
@group(0) @binding(1) var<storage, read_write> E: Exposure;
@group(0) @binding(2) var<storage, read_write> H: array<atomic<u32>, 132>; // 128 bins of 1/4 stop from 2^-12, then: smoothed sky visibility at the camera (float bits)
@group(0) @binding(3) var tC: texture_2d<f32>;
@group(0) @binding(4) var tGi: texture_3d<f32>;
@group(0) @binding(5) var sL: sampler;
fn finf(x: f32, e: f32) -> f32 { return select(x, e, (bitcast<u32>(x) & 0x7f800000u) == 0x7f800000u); }
fn fin3(c: vec3f) -> vec3f { return select(clamp(c, vec3f(-60000.0), vec3f(60000.0)), vec3f(0.0), (bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
const LO = -12.0; const BPS = 4.0;
@compute @workgroup_size(16, 16) fn hist(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2f(g.xy) * 4.0 + 1.0; if (q.x >= U.w || q.y >= U.h) { return; }
  let c = max(fin3(textureLoad(tC, vec2i(q), 0).rgb), vec3f(0.0)); let l = clamp(dot(c, vec3f(0.2126, 0.7152, 0.0722)) / max(E.cur, 1e-9), 0.0, 1e9); let uv = q / vec2f(U.w, U.h) - 0.5;
  // centre weighted, the upper third (mostly sky) counts less
  let w = mix(32.0, 9.0, smoothstep(0.1, 0.65, length(uv))) * mix(1.0, 0.6, smoothstep(-0.12, -0.4, uv.y)); atomicAdd(&H[u32(clamp((log2(max(l, 1e-5)) - LO) * BPS, 0.0, 127.0))], u32(w));
}
/** mean log2 luminance between two shares of the histogram */
fn band(tot: f32, a: f32, b: f32) -> f32 { let lo = tot * a; let hi = tot * b; var acc = 0.0; var s = 0.0; var n = 0.0; for (var i = 0; i < 128; i++) { let c = f32(atomicLoad(&H[i])); let k = clamp(acc + c, lo, hi) - clamp(acc, lo, hi); s += k * ((f32(i) + 0.5) / BPS + LO); n += k; acc += c; } return s / max(n, 1.0); }
@compute @workgroup_size(1) fn adapt() {
  var tot = 0.0; for (var i = 0; i < 128; i++) { tot += f32(atomicLoad(&H[i])); }
  let ind = U.ind.x * step(0.001, U.lref); let mid = band(tot, mix(0.25, 0.12, ind), mix(0.97, 0.80, ind)); /* in a room by day the windows do not count */ let top = band(tot, 0.955, 0.985); let pale = band(tot, 0.74, 0.90); for (var i = 0; i < 128; i++) { atomicStore(&H[i], 0u); }
  // share of the sky seen from here: 1 = street, 0 = deep inside a building
  var sky = 1.0; if (U.gi.w > 0.0) { let p = vec3f(U.gi.x / 64.0, (clamp(U.gi.y, 0.5, 23.5) + 72.0) / 96.0, U.gi.z / 64.0); sky = smoothstep(0.02, 0.22, finf(textureSampleLevel(tGi, sL, p, 0.0).x, 0.0)); }
  sky = min(sky, 1.0 - U.ind.x);
  let old = finf(bitcast<f32>(atomicLoad(&H[128])), sky); let reset = U.reset > 0.5 || !(finf(E.cur, 0.0) > 0.0); if (!reset) {
    // At a daylight doorway the sky occlusion changes within a single step.
    // Respond quickly as we enter. Keep the slow outdoor meter for clouds and trees.
    let inside = smoothstep(0.0, 0.65, ind);
    sky = mix(old, sky, 1.0 - exp(-U.dt * mix(1.5, 7.0, inside))); } atomicStore(&H[128], bitcast<u32>(sky));
  let ev = clamp(mid, U.minEV, U.maxEV); let night = max(0.0, 7.5 - ev); let key = 0.215 * exp2(-0.125 * night); var t = log2(key) - ev;
  if (U.lref > 0.0) { let r = log2(0.30 / U.lref); let k = 1.0 - sky; t = clamp(t, r - 0.35 - 14.0 * k, r + 1.15 + 14.0 * k); }
  // Sunlit ground and walls (up to about 3 times a grey card) keep their texture, as in a photograph. What is brighter still is sky or glitter and may burn out; without this test a grey sky would darken the street under it
  let white = select(2.6, mix(0.80, 2.6, smoothstep(1.4, 2.1, top - log2(max(U.lref, 1e-3)))), U.lref > 0.0);
  t = min(t, max(log2(white) - top, t - mix(0.35, 1.4, smoothstep(3.0, 9.0, mid)) * (1.0 - 0.75 * ind))); // do not burn out large bright areas, but never by more than 1.4 stops (at night signs and shop windows may)
  // A pale wall that fills a quarter of the view of a room by day keeps its colour. It is 2 to 3 stops above the rest of the room; a window is 5 or more above it and may burn out
  t -= ind * (1.0 - smoothstep(3.6, 4.8, pale - mid)) * clamp(t + pale - log2(0.80), 0.0, 1.1);
  let tg = clamp(finf(exp2(clamp(finf(t, 0.0) + U.comp, -30.0, 14.0)), 1.0), 1e-9, 1e4); let was = finf(E.cur, 0.0); E.prev = was; // what the last picture (history of every filter) was exposed with, also after a cut
  if (reset) { E.cur = tg; E.prev = select(tg, was, was > 0.0); } else {
    // Only speed adaptation across large brightness differences. Returning to
    // the usual response near the target prevents pumping as windows pass.
    let delta = log2(tg) - log2(E.cur);
    let entering = smoothstep(0.0, 0.6, ind) * smoothstep(0.8, 3.0, delta);
    let r = select(mix(1.25, 7.5, entering), 3.0, delta < 0.0);
    E.cur = exp2(mix(log2(E.cur), log2(tg), 1.0 - exp(-U.dt * r)));
  }
  E.avgLog = mid; E.target_ = tg;
}
