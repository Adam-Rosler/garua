#include "frame.wgsl"
struct Light { pos: vec3f, range: f32, color: vec3f, kind: u32, dir: vec3f, cosO: f32, cosI: f32, radius: f32, box: u32, seed: f32 }
const CX = 24u; const CY = 14u; const CZ = 24u;
struct Cluster { n: u32, id: array<u32, 47> }
@group(1) @binding(0) var<storage, read> lights: array<Light>;
@group(1) @binding(1) var<storage, read_write> clusters: array<Cluster>;
@group(1) @binding(2) var<uniform> CU: vec4u; // light count
/** does a ball (centre v seen from the lamp, radius r) touch the cone of a spot */
fn inCone(v: vec3f, d: vec3f, c: f32, r: f32, R: f32) -> bool { let a = dot(v, d); return c < 0.2 || (c * sqrt(max(dot(v, v) - a * a, 0.0)) - a * sqrt(max(1.0 - c * c, 0.0)) <= r && a <= r + R && a >= -r); }
@compute @workgroup_size(4, 4, 4) fn cs(@builtin(global_invocation_id) g: vec3u) { if (g.x >= CX || g.y >= CY || g.z >= CZ) { return; } let ci = g.x + CX * (g.y + CY * g.z); let z0 = 0.5 * pow(1000.0, f32(g.z) / f32(CZ)); let z1 = 0.5 * pow(1000.0, f32(g.z + 1u) / f32(CZ)); let zn = select(z0, 0.0, g.z == 0u); let a = vec2f(f32(g.x), f32(g.y)) / vec2f(f32(CX), f32(CY)); let b = vec2f(f32(g.x + 1u), f32(g.y + 1u)) / vec2f(f32(CX), f32(CY)); let k = vec2f(F.camR.w, F.camU.w); let na = vec2f(a.x * 2.0 - 1.0, 1.0 - b.y * 2.0) * k; let nb = vec2f(b.x * 2.0 - 1.0, 1.0 - a.y * 2.0) * k; let mn = vec3f(min(na * zn, na * z1), zn); let mx = vec3f(max(nb * zn, nb * z1), z1); let cc = (mn + mx) * 0.5; let cr = length(mx - mn) * 0.5; var n = 0u; for (var i = 0u; i < CU.x && n < 47u; i++) { let l = lights[i]; let r = l.pos - F.cam.xyz; let p = vec3f(dot(r, F.camR.xyz), dot(r, F.camU.xyz), dot(r, F.camF.xyz)); let q = clamp(p, mn, mx) - p; if (dot(q, q) < l.range * l.range && ((l.kind & 15u) != 1u || (l.kind & 192u) != 0u || inCone(cc - p, vec3f(dot(l.dir, F.camR.xyz), dot(l.dir, F.camU.xyz), dot(l.dir, F.camF.xyz)), l.cosO, cr, l.range))) { clusters[ci].id[n] = i; n++; } } clusters[ci].n = n; }
