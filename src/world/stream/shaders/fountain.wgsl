diagnostic(off, derivative_uniformity);
// Fountains: ropes of water that wobble and break up, droplets, falling curtains, foam where it lands, the dandelion ball, drips from ceilings.
// Nothing is simulated: every parcel of water is a function of the moment it left the nozzle.
#include "frame.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#include "atmo_haze.wgsl"
/** p = nozzle (world), v = speed there, w = height of the water it falls on, T = seconds in the air, r = radius, e = what the kind needs */
struct Jet { p: vec3f, r: f32, v: vec3f, T: f32, w: f32, seed: f32, k: f32, n: f32, e: vec4f }
@group(1) @binding(0) var<storage, read> J: array<Jet>;
const G = 9.81; const ROPE = 40u; const SA = 72u; const SV = 9u;
struct V { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) q: vec4f, @location(2) @interpolate(flat) id: u32, @location(3) @interpolate(flat) al: f32 }
fn h1(p: f32) -> f32 { return fract(sin(p * 12.9898 + 4.137) * 43758.5453); }
fn h3(a: f32, b: f32) -> vec3f { return vec3f(h1(a + b * 1.31), h1(a * 1.7 + b * 2.17 + 3.1), h1(a * 2.3 + b * 0.73 + 7.7)); }
fn n1(x: f32, s: f32) -> f32 { let i = floor(x); let f = x - i; return mix(h1(i + s * 57.3), h1(i + 1.0 + s * 57.3), f * f * (3.0 - 2.0 * f)) * 2.0 - 1.0; }
fn dead() -> V { var o: V; o.pos = vec4f(0.0, 0.0, -1.0, 1.0); return o; }
/** size of a pixel at distance 1 (m) */
fn px1() -> f32 { return 2.0 * F.camU.w / F.res.y; }
/** the pump is not perfectly even: parcel that left at time s */
fn launch(j: Jet, s: f32) -> vec3f { let a = n1(s * 9.0, j.seed); let l = length(j.v); let q = vec3f(n1(s * 6.0, j.seed + 0.31), 0.0, n1(s * 6.5, j.seed + 0.67)); return j.v * (1.0 + 0.012 * a) + q * l * 0.007; }
#if ROPES
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let j = J[ii]; let u = f32(vi >> 1u) / f32(ROPE); let e = f32(vi & 1u) * 2.0 - 1.0; let t = u * j.T; let s = F.cam.w - t; let v0 = launch(j, s); let p = j.p + v0 * t - vec3f(0.0, 0.5 * G * t * t, 0.0); let rel = p - F.cam.xyz; let tg = normalize(j.v - vec3f(0.0, G * t, 0.0) + vec3f(1e-4)); let d = max(length(rel), 0.1); let side = normalize(cross(tg, rel / d) + vec3f(1e-5, 0.0, 0.0));
  let px = px1() * d; let sp = max(length(v0 - vec3f(0.0, G * t, 0.0)), 0.6); let thin = sqrt(clamp(length(j.v) / sp, 0.35, 1.6)); /* the rope gets thicker where it is slow */ let r = j.r * thin * (1.0 + 0.9 * u * u) ; let w = max(r, px * 0.6);
  var o: V; o.rel = rel + side * w * e; o.pos = F.viewProj * vec4f(o.rel, 1.0); o.q = vec4f(e, u, s, w); o.id = ii; o.al = 1.0; if (px * 0.6 > r) { o.al = r / (px * 0.6); } return o; }
#endif
#if DROPS
/** n droplets of every jet: the first two thirds fly along, the others splash up where it lands */
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let ji = ii / ${DROPN}u; let k = ii % ${DROPN}u; let j = J[ji]; let fk = f32(k) + j.seed * 97.0; if (f32(k) >= j.n) { return dead(); } let fly = f32(k) < j.n * 0.66; var p: vec3f; var v: vec3f; var a = 1.0; var dia = 0.0; let kind = u32(j.k);
  if (kind == 4u) { // dandelion: out of the centre along a ray, slowed down by the air, then down into the basin
    let life = 0.95; let c = F.cam.w / life + h1(fk); let cy = floor(c); let t = fract(c) * life; let i = h3(fk, cy); let z = 1.0 - 2.0 * i.x; let ph = TAU * i.y; let q = sqrt(max(0.0, 1.0 - z * z)); let dir = vec3f(q * cos(ph), z, q * sin(ph)); let R = j.r * (0.86 + 0.24 * i.z); let td = 0.13; let ex = exp(-t / td); p = j.p + dir * R * (1.0 - ex) - vec3f(0.0, 0.5 * G * t * t, 0.0); v = dir * R / td * ex - vec3f(0.0, G * t, 0.0); dia = 0.0016 + 0.0016 * i.z; a = smoothstep(0.0, 0.05, t); }
  else if (kind == 5u) { // one drop after the other from the same spot of a ceiling, every one with a little crown where it bursts
    let per = 1.0 / max(j.e.x, 0.05); let i0 = h1(fk); let c = F.cam.w / per + i0 * f32(k); let cy = floor(c); let t = fract(c) * per; if (fly) { if (k > 1u) { return dead(); } p = j.p - vec3f(0.0, 0.5 * G * t * t, 0.0); v = vec3f(0.0, -G * t - 0.1, 0.0); dia = 0.0045; if (p.y < j.w) { return dead(); } } else { let tf = sqrt(2.0 * max(j.p.y - j.w, 0.1) / G); let c2 = F.cam.w / per + h1(j.seed * 97.0) * 0.0; let t2 = fract(c2) * per - tf; if (t2 < 0.0 || t2 > 0.35) { return dead(); } let i = h3(fk, floor(c2)); let ph = TAU * i.x; v = vec3f(cos(ph) * (0.3 + 0.5 * i.y), 0.7 + 0.9 * i.z, sin(ph) * (0.3 + 0.5 * i.y)); p = vec3f(j.p.x, j.w + 0.01, j.p.z) + v * t2 - vec3f(0.0, 0.5 * G * t2 * t2, 0.0); v.y -= G * t2; dia = 0.0014 + 0.001 * i.y; if (p.y < j.w) { return dead(); } } }
  else { let i0 = h3(fk, 1.0);
    if (fly) { let life = j.T; let c = F.cam.w / life + i0.x; let cy = floor(c); let t = fract(c) * life; let i = h3(fk, cy); let s = F.cam.w - t; let l = length(j.v); let g = (i - 0.5) * vec3f(1.0, 0.7, 1.0) + (h3(fk + 0.5, cy) - 0.5) * vec3f(1.0, 0.7, 1.0); let v0 = launch(j, s) + g * l * j.e.y; p = j.p + v0 * t - vec3f(0.0, 0.5 * G * t * t, 0.0); v = v0 - vec3f(0.0, G * t, 0.0); dia = 0.0016 + 0.0034 * i.z * i.z; a = smoothstep(0.04, 0.22, t / life); if (p.y < j.w) { return dead(); } }
    else { let life = 0.30; let c = F.cam.w / life + i0.x; let cy = floor(c); let t = fract(c) * life; let i = h3(fk, cy); let ph = TAU * i.x; let up = 0.55 + 1.1 * i.y * i.y; v = vec3f(cos(ph) * (0.15 + 0.55 * i.z), up, sin(ph) * (0.15 + 0.55 * i.z)); var q = j.p + j.v * j.T; if (kind == 2u) { let an = j.e.z + (j.e.w - j.e.z) * h1(fk * 1.37 + cy); q = j.p + vec3f(cos(an), 0.0, sin(an)) * (j.r + j.v.x * j.T); } p = vec3f(q.x, j.w + 0.01, q.z) + vec3f(i.z - 0.5, 0.0, i.y - 0.5) * 0.10 + v * t - vec3f(0.0, 0.5 * G * t * t, 0.0); v.y -= G * t; dia = 0.0014 + 0.0022 * i.x; if (p.y < j.w) { return dead(); } } }
  let rel = p - F.cam.xyz; let d = max(length(rel), 0.1); let px = px1() * d; let ha = v * (0.5 / 90.0); let ax = ha + normalize(ha + vec3f(0.0, 1e-5, 0.0)) * max(dia * 0.5, px * 0.5); let side = normalize(cross(ax, rel) + vec3f(1e-6, 0.0, 0.0)); let w = max(dia * 0.5, px * 0.55); let x = f32(vi & 1u) * 2.0 - 1.0; let y = f32(vi >> 1u) * 2.0 - 1.0;
  var o: V; o.rel = rel + side * w * x + ax * y; o.pos = F.viewProj * vec4f(o.rel, 1.0); o.q = vec4f(x, y, 0.0, 0.0); o.id = ji; o.al = a * min(1.0, dia / (2.0 * w)) * min(1.0, (dia + 2.0 * w) / length(ax)) * 1.35; if (o.al < 0.004) { return dead(); } return o; }
#endif
#if SHEETS
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let j = J[ii]; let q = vi / 6u; let c = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u))[vi % 6u]; let ia = q % SA + c.x; let iv = q / SA + c.y; let an = mix(j.e.z, j.e.w, f32(ia) / f32(SA)); let t = j.T * pow(f32(iv) / f32(SV), 0.75); let s = F.cam.w - t; let wob = 0.022 * n1(an * 7.0 + s * 3.0, j.seed) * t / j.T; let dir = vec3f(cos(an), 0.0, sin(an));
  let rel = j.p + dir * (j.r + (j.v.x + wob) * t) - vec3f(0.0, 0.5 * G * t * t, 0.0) - F.cam.xyz; var o: V; o.rel = rel; o.pos = F.viewProj * vec4f(rel, 1.0); o.q = vec4f(an, t / j.T, s, dot(dir, normalize(rel))); o.id = ii; o.al = 1.0; return o; }
#endif
#if FOAMS
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let j = J[ii]; let kind = u32(j.k); let c = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(1.0, -1.0), vec2f(-1.0, -1.0), vec2f(-1.0, 1.0), vec2f(1.0, 1.0))[vi]; var q = j.p + j.v * j.T; var R = 0.20 + j.r * 7.0; if (kind == 2u) { q = j.p; R = j.r + j.v.x * j.T + 0.55; } if (kind == 4u) { q = j.p; R = j.r * 1.9; } if (kind == 5u) { q = j.p; R = 0.16; }
  let rel = vec3f(q.x + c.x * R, j.w + 0.012, q.z + c.y * R) - F.cam.xyz; var o: V; o.rel = rel; o.pos = F.viewProj * vec4f(rel, 1.0); o.q = vec4f(c * R, 0.0, R); o.id = ii; o.al = 1.0; return o; }
#endif
#if BALL
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let j = J[ii]; if (u32(j.k) != 4u) { return dead(); } let c = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0) * 1.12; let rel = j.p - F.cam.xyz; let d = length(rel); let r = normalize(cross(rel, vec3f(0.0, 1.0, 0.0))); let u = cross(r, rel / d); var o: V; o.rel = rel + (r * c.x + u * c.y) * j.r - rel / d * j.r * 0.9; o.pos = F.viewProj * vec4f(o.rel, 1.0); o.q = vec4f(c, 0.0, 0.0); o.id = ii; o.al = 1.0; return o; }
#endif
/** light in moving water: white where it is full of air, clear and glittering against the sun where it is not */
fn lit(rel: vec3f, uv: vec2f, white: f32, r: f32) -> vec3f {
  let v = normalize(rel); let up = ambient(rel, vec3f(0.0, 1.0, 0.0)); let e = mix(ambient(rel, -v).e, up.e, 0.6) / PI; let sh = sunShadow(rel, vec3f(0.0, 1.0, 0.0), r) * cloudShadow(rel + F.cam.xyz); let c = dot(v, F.sunDir.xyz);
  var o = e * mix(0.62, 0.95, white) + F.sunLux.rgb * sh * mix(0.012 + 0.30 * smoothstep(0.55, 0.985, c), 0.125 + 0.085 * smoothstep(-0.2, 0.9, c), white);
  let ci = clusterOf(uv, dot(rel, F.camF.xyz)); let n = min(clusters[ci].n, 24u); for (var k = 0u; k < n; k++) { let l = lights[clusters[ci].id[k]]; let q = rel - (l.pos - F.cam.xyz); let d2 = max(dot(q, q), 0.02); if (d2 >= l.range * l.range) { continue; } let u = q / sqrt(d2); let at = lampAtt(l, rel, -u, -u, d2, up.vis, r); if (at > 0.0) { let f = 0.5 - 0.5 * dot(u, v); o += l.color * at * mix(0.03 + 0.42 * f * f * f, 0.11 + 0.10 * f, white); } }
  return o; }
@fragment fn fs(i: V) -> @location(0) vec4f {
  let j = J[i.id]; let uv = i.pos.xy * F.res.zw; let b = blue(i.pos.xy).x; var a = 0.0; var white = 0.0; let q = i.q; var add = vec3f(0.0);
#if ROPES
  let br = smoothstep(j.e.x, 1.05, q.y); let par = q.z * 55.0; let n = vnoise(vec2f(par, q.x * 1.3 + j.seed * 31.0)) * 0.6 + vnoise(vec2f(par * 2.7, q.x * 2.6 + j.seed * 17.0)) * 0.4; let edge = 1.0 - q.x * q.x; let hole = smoothstep(br * 0.95 - 0.12, br * 0.95 + 0.18, n + 0.18); white = clamp(0.25 + 0.75 * br + 0.5 * (n - 0.5), 0.0, 1.0); a = sat(edge * 1.6) * hole * mix(0.55, 0.80, white) * i.al * smoothstep(1.0, 0.97, q.y);
  let rim = pow(abs(q.x), 3.0); add = ambient(i.rel, vec3f(0.0, 1.0, 0.0)).e / PI * 0.25 * rim * (1.0 - white) * a;
#endif
#if DROPS
  let r2 = dot(q.xy, q.xy); a = sat(1.35 - r2) * i.al; white = 0.22;
#endif
#if SHEETS
  let gap = j.e.x; let h = q.y; let lip = 0.5 + 0.5 * cos(q.x * gap); let par = q.z; let s1 = vnoise(vec2f(q.x * j.r * 26.0, par * 7.0 + j.seed * 9.0)); let s2 = vnoise(vec2f(q.x * j.r * 74.0, par * 19.0)); let n = s1 * 0.62 + s2 * 0.38; let thr = mix(0.10, 0.52, smoothstep(0.0, 1.0, h)) + 0.42 * (1.0 - lip) * mix(0.55, 1.0, h) * step(0.5, gap); let c = smoothstep(thr - 0.10, thr + 0.20, n + 0.08); let graz = 1.0 / max(abs(q.w), 0.25); a = c * sat(mix(0.34, 0.50, h) * min(graz, 2.2)); white = clamp(0.30 + 0.45 * h + 0.6 * (n - 0.5), 0.0, 1.0); add = ambient(i.rel, vec3f(0.0, 1.0, 0.0)).e / PI * 0.10 * smoothstep(0.55, 0.9, s1) * a;
#endif
#if FOAMS
  let kind = u32(j.k); let r = length(q.xy); let R = q.w; let T = F.cam.w; let dir = q.xy / max(r, 1e-3); var ring = 0.0; var rr = r;
  if (kind == 2u) { let land = R - 0.55; let an = atan2(q.y, q.x); let span = j.e.w - j.e.z; var da = an - j.e.z; da = da - TAU * floor(da / TAU); if (da > span + 0.03) { discard; } rr = abs(r - land); ring = smoothstep(0.42, 0.02, rr) * (0.55 + 0.45 * (0.5 + 0.5 * cos(an * j.e.x)) * step(0.5, j.e.x)); } else { ring = smoothstep(R * 0.92, R * 0.10, r); }
  let flow = q.xy - dir * T * 0.35 * select(1.0, sign(r - R + 0.55), kind == 2u); let f = vnoise(flow * 23.0 + T * 1.3) * 0.5 + vnoise(flow * 51.0 - T * 1.9) * 0.32 + vnoise(q.xy * 110.0 + T * 3.1) * 0.18; let bub = smoothstep(1.02 - ring * 0.72, 1.18 - ring * 0.62, f + 0.32); a = bub * 0.85 * smoothstep(0.0, 0.08, ring); white = 0.92;
  if (kind == 5u) { let per = 1.0 / max(j.e.x, 0.05); let tf = sqrt(2.0 * max(j.p.y - j.w, 0.1) / G); let t = fract(T / per) * per - tf; let w = 0.35 * t; a = select(0.0, smoothstep(0.012, 0.0, abs(r - w)) * smoothstep(0.45, 0.0, t) * 0.35, t > 0.0); white = 0.3; }
  // rings that run outwards on the water: they show as moving glints of the sky
  let wave = sin(rr * 95.0 - T * 16.0) * smoothstep(R, R * 0.3, r) * 0.5 + 0.5; add = ambient(i.rel, vec3f(0.0, 1.0, 0.0)).e / PI * 0.045 * pow(wave, 6.0) * smoothstep(0.0, 0.25, ring) * (1.0 - a);
#endif
#if BALL
  let r = length(q.xy); if (r > 1.0) { discard; } let an = atan2(q.y, q.x); let m = 2.0 / max(r, 0.10) * acos(clamp(r, 0.0, 1.0)); let ray = vnoise(vec2f(an * 31.0, floor(F.cam.w * 24.0) * 0.37 + r * 2.0)) * 0.6 + vnoise(vec2f(an * 77.0 + 11.0, r * 5.0 - F.cam.w * 9.0)) * 0.4; let rim = smoothstep(0.70, 0.93, r) * smoothstep(1.0, 0.95, r); a = (1.0 - exp(-m * 0.055)) * mix(0.55, 1.25, ray) + rim * 0.16 * ray; a *= smoothstep(1.0, 0.86, r); white = 0.55;
#endif
  if (a < 0.003) { discard; } a = min(a, 0.96); let col = lit(i.rel, uv, white, b) * a + add; return vec4f(min(aerial(i.rel, uv, col / max(a, 1e-3) * EX.cur) * a, vec3f(30000.0)), a); }
