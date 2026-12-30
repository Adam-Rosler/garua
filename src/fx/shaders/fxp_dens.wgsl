// density of the smoke around the camera: three nested grids, every coarser one contains the finer ones (fxp_grid.wgsl). Needs U: SimU and tG: texture_3d<f32>
fn gridTap(w: vec3f, o: vec4f, l: f32) -> vec2f { let q = (w - o.xyz) / (o.w * 48.0); return textureSampleLevel(tG, sLinC, vec3f(q.xy, (clamp(q.z * 48.0, 0.5, 47.5) + 48.0 * l) / 144.0), 0.0).xy; }
/** 0 outside of a grid, 1 two cells or more inside */
fn gridIn(w: vec3f, o: vec4f) -> f32 { let q = abs((w - o.xyz) / (o.w * 24.0) - 1.0); return sat((1.0 - max(q.x, max(q.y, q.z))) * 12.0 - 0.5); }
/** optical density (1/m) at w for a step of s metres and the same times the reflectance: one look-up, two where grids meet */
fn dens2(w: vec3f, s: f32) -> vec2f {
  if (s < 1.2) { let k = gridIn(w, U.org0); if (k >= 1.0) { return gridTap(w, U.org0, 0.0); } if (k > 0.0) { return mix(gridTap(w, U.org1, 1.0), gridTap(w, U.org0, 0.0), k); } }
  if (s < 5.0) { let k = gridIn(w, U.org1); if (k >= 1.0) { return gridTap(w, U.org1, 1.0); } if (k > 0.0) { return mix(gridTap(w, U.org2, 2.0), gridTap(w, U.org1, 1.0), k); } }
  let k = gridIn(w, U.org2); if (k <= 0.0) { return vec2f(0.0); } return gridTap(w, U.org2, 2.0) * k;
}
fn dens(w: vec3f, s: f32) -> f32 { return dens2(w, s).x; }
/** optical depth from w in direction d: n steps that grow by g, the first one s long, after a gap of t metres */
fn odepth(w: vec3f, d: vec3f, t0: f32, s0: f32, g: f32, n: i32, j: f32) -> f32 { var t = t0; var s = s0; var od = 0.0; for (var i = 0; i < n; i++) { od += dens(w + d * (t + s * j), s) * s; t += s; s *= g; } return od; }
/** the same around a puff of radius r, which must not shade itself */
fn march(w: vec3f, d: vec3f, r: f32, n: i32) -> f32 { return odepth(w, d, r * 1.15, max(r * 0.45, 0.25), 1.55, n, 0.5); }
