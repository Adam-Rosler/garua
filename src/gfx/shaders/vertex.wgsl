struct VIn {
#if INSTVB
  @location(7) iid: u32,
#else
  @builtin(instance_index) ii: u32,
#endif
  @location(0) q: vec4u, @location(1) nrm: vec4f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) light: vec4f,
#if SKIN
  @location(5) jnt: vec4u, @location(6) wgt: vec4f,
#endif
}
struct VOut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) light: vec4f, @location(5) cur: vec3f, @location(6) prev: vec3f, @location(7) lpos: vec3f, @location(8) @interpolate(flat) mat: u32, @location(9) @interpolate(flat) inst: u32 }
#if SHADOW
struct PassU { vp: mat4x4f, info: vec4f }
@group(2) @binding(0) var<uniform> PU: PassU;
#endif
/** dithered cross-fade: 0..1 fades in, -1..0 fades out with the complementary pattern */
fn fadedOut(p: vec2f, f: f32) -> bool { let g = ign(p); return select(g > f, g < 1.0 + f, f < 0.0); }
fn rowmul(a: vec4f, b: vec4f, c: vec4f, p: vec3f) -> vec3f { return vec3f(dot(a.xyz, p), dot(b.xyz, p), dot(c.xyz, p)); }
fn windOffset(wp: vec3f, w: vec4f, t: f32) -> vec3f { // w: bend, phase, flutter, ao
  let ph = w.y * TAU; let s = F.wind.z; let g = 0.5 + 0.5 * sin(t * 0.7 + wp.x * 0.035 + wp.z * 0.041); let sway = (sin(t * 1.3 + ph) * 0.6 + sin(t * 2.9 + ph * 2.0) * 0.25 + 0.55 * g) * s;
  let fl = vec3f(sin(t * 9.0 + ph * 5.0 + wp.x * 3.0), sin(t * 11.0 + ph * 3.0 + wp.z * 3.0), sin(t * 8.0 + ph * 7.0)) * w.z * 0.030 * (0.04 + s * (0.35 + 1.1 * s));
  return vec3f(F.wind.x, -0.12, F.wind.y) * (w.x * w.x * sway * 0.55) + fl; }
@vertex fn vs(v: VIn) -> VOut {
#if INSTVB
  let id = v.iid;
#else
  let id = visible[v.ii];
#endif
  let I = instances[id]; let M = models[I.model]; var p = M.mn + vec3f(v.q.xyz) / 65535.0 * M.ext; var n = v.nrm.xyz; var pp = p; var o: VOut; o.lpos = p;
#if SKIN
  var a = mat3x4f(); var b = mat3x4f(); for (var k = 0; k < 4; k++) { let w = v.wgt[k]; if (w > 0.0) { let j = v.jnt[k] * 3u; let c = I.bone + 4u + j; let d = I.bonePrev + j; a += mat3x4f(bones[c], bones[c + 1u], bones[c + 2u]) * w; b += mat3x4f(bones[d], bones[d + 1u], bones[d + 2u]) * w; } }
  let h = vec4f(p, 1.0); pp = vec3f(dot(b[0], h), dot(b[1], h), dot(b[2], h)); n = vec3f(dot(a[0].xyz, n), dot(a[1].xyz, n), dot(a[2].xyz, n)); p = vec3f(dot(a[0], h), dot(a[1], h), dot(a[2], h));
#else
  if ((I.flags & IF_DEFORM) != 0u) { let head = bones[I.bone]; let cnt = u32(head.w); for (var k = 0u; k < cnt; k++) { let c = bones[I.bone + 1u + k * 2u]; let d = bones[I.bone + 2u + k * 2u]; let r = distance(p, c.xyz) / c.w; if (r < 1.0) { let f = (1.0 - r * r) * (1.0 - r * r); let cr = (vnoise3(p * 9.0 + c.xyz * 3.0) - 0.5) * d.w; p += d.xyz * f * (1.0 + cr); n = normalize(n + (vec3f(vnoise3(p * 7.0), vnoise3(p * 7.0 + 9.0), vnoise3(p * 7.0 + 21.0)) - 0.5) * f * d.w * 1.6); } } pp = p; }
#endif
  let t0 = vec3f(I.r0.w, I.r1.w, I.r2.w) - F.cam.xyz; var rel = rowmul(I.r0, I.r1, I.r2, p) + t0; var prel = rowmul(I.p0, I.p1, I.p2, pp) + (vec3f(I.p0.w, I.p1.w, I.p2.w) - (F.cam.xyz - F.camDelta.xyz));
  o.n = normalize(rowmul(I.r0, I.r1, I.r2, n));
#if FOLIAGE
  let base = vec3f(I.r0.w, I.r1.w, I.r2.w); rel += windOffset(base + p * 0.5, v.col, F.cam.w); prel += windOffset(base + p * 0.5, v.col, F.cam.w - F.camDelta.w); let pd = (rel + F.cam.xyz) - F.player.xyz; let dd = length(pd); if (dd < F.player.w && v.col.x < 0.5) { rel += vec3f(pd.x, -0.3, pd.z) * (1.0 - dd / F.player.w) * 0.35 * sat(p.y * 2.0); }
#endif
  let m = v.q.w; o.mat = m; o.inst = id; o.rel = rel; o.uv = v.uv; o.col = v.col; o.light = v.light;
#if SHADOW
  o.pos = PU.vp * vec4f(rel, 1.0); if (PU.info.x > 0.5) { o.pos.z = min(o.pos.z, 1.0); }
#else
  o.pos = F.viewProj * vec4f(rel, 1.0); let c = F.viewProjNJ * vec4f(rel, 1.0); let q = F.prevViewProjNJ * vec4f(prel, 1.0); o.cur = c.xyw; o.prev = q.xyw;
#endif
  return o; }
