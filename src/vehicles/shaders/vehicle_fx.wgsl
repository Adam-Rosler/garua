// Helpers around vehicles: soft shadow under the body, light pools of far headlights on the road, lamp glare.
#include "frame.wgsl"
@group(3) @binding(0) var<storage, read> VB: array<vec4u>;
@group(3) @binding(1) var tPlate: texture_2d<f32>;
const REC0 = ${REC0}u; const RECW = 16u;
fn vf(i: u32) -> vec4f { return bitcast<vec4f>(VB[i]); }
fn corner(v: u32) -> vec2f { return vec2f(f32((v & 1u) ^ ((v >> 2u) & 1u) ^ u32(v == 4u)) , 0.0); }
const Q = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
struct AO { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) k: vec3f }
@vertex fn vsAO(@builtin(vertex_index) vi: u32, @location(0) rec: u32) -> AO { let r = REC0 + rec * RECW; let mo = VB[r + 8u].x; let mn = vf(mo).xyz; let ex = vf(mo + 1u).xyz; let c = mn + ex * 0.5; let q = Q[vi]; let pad = 0.55; let h = vec2f(ex.x * 0.5, ex.z * 0.5) + pad; let r0 = vf(r); let r1 = vf(r + 1u); let r2 = vf(r + 2u); let up = r1.y; let p = vec4f(c.x * 0.0 + q.x * h.x, 0.012, c.z + q.y * h.y, 1.0); let rel = vec3f(dot(r0, p), dot(r1, p), dot(r2, p)) - F.cam.xyz; var o: AO; o.pos = F.viewProj * vec4f(rel, 1.0); o.uv = q * h; o.k = vec3f(ex.x * 0.5 - 0.06, ex.z * 0.5 - 0.10, sat(up * 4.0 - 3.0)); return o; }
struct G { @location(0) a: vec4f, @location(1) n: vec4f, @location(2) m: vec4f, @location(3) v: vec2f, @location(4) h: vec4f }
@fragment fn fsAO(i: AO) -> G { let d = abs(i.uv) - i.k.xy; let out = length(max(d, vec2f(0.0))); let ins = min(max(d.x, d.y), 0.0); let core = 1.0 - 0.90 * smoothstep(0.10, -0.55, ins + out) ; let fall = mix(core, 1.0, smoothstep(0.0, 0.5, out)); let a = mix(1.0, fall, i.k.z); return G(vec4f(0.0, 0.0, 0.0, a), vec4f(0.0), vec4f(0.0), vec2f(0.0), vec4f(0.0)); }
struct PO { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f }
/** a: centre xyz, yaw · b: half width, half length, –, – · c: rgb luminance (nits) */
@vertex fn vsPool(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> PO { let q = Q[vi]; let f = vec2f(sin(a.w), cos(a.w)); let s = vec2f(f.y, -f.x); let w = f * q.y * b.y + s * q.x * b.x; let rel = a.xyz + vec3f(w.x, b.z * q.y, w.y) - F.cam.xyz; var o: PO; o.pos = F.viewProj * vec4f(rel, 1.0); o.uv = q; o.col = c.rgb; return o; }
@fragment fn fsPool(i: PO) -> G { let y = i.uv.y * 0.5 + 0.5; let wx = i.uv.x / mix(0.35, 1.0, smoothstep(0.0, 0.7, y)); let k = exp(-wx * wx * 3.2) * smoothstep(0.0, 0.10, y) * pow(1.0 - y, 1.6) * 2.2 * smoothstep(1.0, 0.75, abs(i.uv.x)); return G(vec4f(0.0), vec4f(0.0), vec4f(0.0), vec2f(0.0), vec4f(i.col * k * EX.cur, 0.0)); }
struct GO { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec4f }
/** a: xyz, radius m · b: rgb nits at the centre, minimum radius in pixels. Smaller than that it grows and dims, so that the light it sends stays the same */
@vertex fn vsGlow(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO { let rel = a.xyz - F.cam.xyz; let d = length(rel); let q = Q[vi]; let px = F.camU.w * 2.0 * d * F.res.w; let s = max(a.w, px * b.w); let pull = -rel / max(d, 0.01) * min(0.35, d * 0.05); let p = rel + pull + (F.camR.xyz * q.x + F.camU.xyz * q.y) * s; var o: GO; o.pos = F.viewProj * vec4f(p, 1.0); o.uv = q; let k = sq(a.w / s); let hz = exp(-d * F.fog.x * 0.8); o.col = vec4f(b.rgb * max(k, 0.0) * hz, 1.0); return o; }
@fragment fn fsGlow(i: GO) -> @location(0) vec4f { let r = length(i.uv); if (r > 1.0) { discard; } return vec4f(i.col.rgb * ((1.0 - r * r) * exp(-r * r * 4.5) * EX.cur), 0.0); }
