// Per instance: frustum, distance, size, level of detail and (main view) occlusion by last frame's depth pyramid. Fills the indirect draws of all views.
struct Instance { r0: vec4f, r1: vec4f, r2: vec4f, p0: vec4f, p1: vec4f, p2: vec4f, fade: f32, emissive: f32, bone: u32, bonePrev: u32, model: u32, tint: u32, light: u32, flags: u32 }
struct Model { mn: vec3f, radius: f32, ext: vec3f, lods: u32, center: vec3f, maxDist: f32, dist: vec4f, first: vec4u, count: vec4u }
struct Cull {
  cam: vec4f, n: vec4u /* instances, buckets per view, views, 1 = draws may start at any instance */, planes: array<vec4f, 30>, view: array<vec4f, 5> /* maxDist, lodScale, isShadow, minSize */,
  pvp: mat4x4f /* last frame, relative to its camera */, dcam: vec4f /* camera movement, w = occlusion on */, hz: vec4f /* render size, levels, near plane */
}
@group(0) @binding(0) var<uniform> U: Cull;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;
@group(0) @binding(2) var<storage, read> models: array<Model>;
@group(0) @binding(3) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> visible: array<u32>;
@group(0) @binding(5) var tHiZ: texture_2d<f32>;
@group(0) @binding(6) var<storage, read> tmpl: array<u32>;
/** sphere (relative to the current camera) hidden behind what was on screen last frame */
fn occluded(c0: vec3f, r: f32) -> bool {
  let c = c0 + U.dcam.xyz; let q = U.pvp * vec4f(c, 1.0); let z = q.w - r; if (z < U.hz.w * 2.0) { return false; }
  // conservative rectangle: project the box around the sphere at its nearest depth
  let sx = length(vec3f(U.pvp[0][0], U.pvp[1][0], U.pvp[2][0])) * r / z; let sy = length(vec3f(U.pvp[0][1], U.pvp[1][1], U.pvp[2][1])) * r / z; let e = abs(q.xy) / q.w * (r / z);
  let m = q.xy / q.w; let lo = m - vec2f(sx, sy) - e; let hi = m + vec2f(sx, sy) + e;
  if (any(lo < vec2f(-1.0)) || any(hi > vec2f(1.0))) { return false; } // partly outside of last frame's picture: unknown
  let a = vec2f(lo.x, -hi.y) * 0.5 + 0.5; let b = vec2f(hi.x, -lo.y) * 0.5 + 0.5; let pa = a * U.hz.xy * 0.5 - 0.5; let pb = b * U.hz.xy * 0.5 + 0.5; let sz = max(pb.x - pa.x, pb.y - pa.y);
  let l = i32(clamp(ceil(log2(max(sz, 1.0) * 0.5)), 0.0, U.hz.z - 1.0)); let k = 1.0 / f32(1u << u32(l)); let i0 = vec2i(floor(pa * k)); let i1 = vec2i(floor(pb * k)); if (any(i1 - i0 > vec2i(3))) { return false; }
  let far = U.hz.w / z; let s = vec2i(textureDimensions(tHiZ, l)) - 1;
  for (var y = i0.y; y <= i1.y; y++) { for (var x = i0.x; x <= i1.x; x++) { if (textureLoad(tHiZ, clamp(vec2i(x, y), vec2i(0), s), l).g <= far) { return false; } } }
  return true;
}
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let id = g.x; if (id >= U.n.x) { return; }
  let I = instances[id]; if (I.model == 0xffffffffu || (I.flags & (32u | 128u)) != 0u) { return; }
  let M = models[I.model]; let c = vec3f(dot(I.r0.xyz, M.center) + I.r0.w, dot(I.r1.xyz, M.center) + I.r1.w, dot(I.r2.xyz, M.center) + I.r2.w) - U.cam.xyz;
  let sc = max(length(vec3f(I.r0.x, I.r1.x, I.r2.x)), max(length(vec3f(I.r0.y, I.r1.y, I.r2.y)), length(vec3f(I.r0.z, I.r1.z, I.r2.z)))); let r = M.radius * sc; let d = max(0.0, length(c) - r * 0.3);
  for (var v = 0u; v < U.n.z; v++) {
    let V = U.view[v]; if (V.z > 0.5 && (I.flags & 8u) != 0u) { continue; } if (d > V.x || r < V.w * d) { continue; }
    var ok = true; for (var p = 0u; p < 6u; p++) { let q = U.planes[v * 6u + p]; if (dot(q.xyz, c) + q.w < -r) { ok = false; break; } } if (!ok) { continue; }
    let ld = d * V.y / max(sc, 0.2); var l = 0u; while (l < M.lods && ld > M.dist[l]) { l++; } if (l >= M.lods) { continue; }
    if (v == 0u && U.dcam.w > 0.5 && d > r * 1.2 && occluded(c, r * 1.05 + 0.05)) { continue; }
    for (var b = 0u; b < M.count[l]; b++) { let a = (v * U.n.y + M.first[l] + b) * 5u; let k = atomicAdd(&args[a + 1u], 1u); visible[tmpl[a + 4u] + k] = id; if (U.n.w == 0u) { atomicStore(&args[a + 4u], 0u); } }
  }
}
