// Hemi-octahedral tree impostor (reference implementation, tested by tools/assets/veg/imp_test.py).  No bindings in here.
// One quad per tree.  All maths in MODEL space (instance rotation / scale already removed from the camera position).
const IMP_N = 7.0;                                   // frames per side, frame (i,j) = column, row
struct Imp { c: vec3f, hw: f32, hh: f32, dr: f32, org: vec2f, cell: vec2f, gut: vec2f }   // manifest variants[].imp : centre, halfW, halfH, depthRange, org, cell, gutter (uv units)
struct ImpFrames { a: vec2f, b: vec2f, c: vec2f, w: vec3f }
/** direction object -> camera of frame ij (upper hemisphere) */
fn impDir(ij: vec2f) -> vec3f { let q = ij / (IMP_N - 1.0) * 2.0 - 1.0; let x = (q.x + q.y) * 0.5; let z = (q.x - q.y) * 0.5; return normalize(vec3f(x, max(1.0 - abs(x) - abs(z), 0.0), z)); }
/** continuous grid position of a view direction; cameras below the horizon use the horizon frames */
fn impGrid(d: vec3f) -> vec2f { let e = vec3f(d.x, max(d.y, 0.0), d.z); let s = 1.0 / max(abs(e.x) + abs(e.y) + abs(e.z), 1e-5); return (vec2f(e.x + e.z, e.x - e.z) * s * 0.5 + 0.5) * (IMP_N - 1.0); }
fn impRight(d: vec3f) -> vec3f { let h = vec2f(d.z, -d.x); let l = length(h); return select(vec3f(1.0, 0.0, 0.0), vec3f(h.x / l, 0.0, h.y / l), l > 1e-3); }
/** half height of a frame: cylinder of radius hw and half height hh seen from elevation asin(d.y) */
fn impHalfH(m: Imp, d: vec3f) -> f32 { return m.hh * sqrt(max(1.0 - d.y * d.y, 0.0)) + m.hw * abs(d.y); }
/** the three frames around a view direction and their weights (squared barycentrics, sum 1: one frame dominates, less ghosting).  Evaluate per vertex with the direction from m.c to the camera, pass flat */
fn impFrames(d: vec3f) -> ImpFrames { let g = clamp(impGrid(d), vec2f(0.0), vec2f(IMP_N - 1.0001)); let b = floor(g); let f = g - b; var o: ImpFrames; o.a = b; o.b = b + select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), f.x > f.y); o.c = b + 1.0; let w = vec3f(1.0 - max(f.x, f.y), abs(f.x - f.y), min(f.x, f.y)); o.w = w * w / dot(w, w); return o; }
/** quad corner: q in -1..1, eye = camera in model space */
fn impVertex(m: Imp, eye: vec3f, q: vec2f) -> vec3f { let d = normalize(eye - m.c); let R = impRight(d); let V = cross(d, R); return m.c + R * (q.x * m.hw * 1.02) + V * (q.y * impHalfH(m, d) * 1.02); }
/** texture coordinate of the ray eye->p in frame ij: intersection with the frame plane through the centre.  z = 1 inside the frame, 0 outside */
fn impUV(m: Imp, eye: vec3f, p: vec3f, ij: vec2f, h: f32) -> vec3f { let D = impDir(ij); let R = impRight(D); let V = cross(D, R); let r = p - eye; let k = dot(r, D); let t = (dot(m.c - eye, D) + h * m.dr) / select(k, -1e-4, abs(k) < 1e-4); let s = eye + r * t - m.c; let u = vec2f(dot(s, R) / m.hw, -dot(s, V) / impHalfH(m, D)) * 0.5 + 0.5; let ok = select(0.0, 1.0, all(u > vec2f(0.0)) && all(u < vec2f(1.0))); return vec3f(m.org + ij * m.cell + m.gut + clamp(u, vec2f(0.0), vec2f(1.0)) * (m.cell - 2.0 * m.gut), ok); }
/** frame-space normal (map normal, x right, y up, z to the viewer) -> model space */
fn impNormal(ij: vec2f, xy: vec2f) -> vec3f { let D = impDir(ij); let R = impRight(D); let n = xy * 2.0 - 1.0; return R * n.x + cross(D, R) * n.y + D * sqrt(max(1.0 - dot(n, n), 0.0)); }
