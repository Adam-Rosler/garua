// Transparent surfaces: panes, bottles, car windows, lamp covers. Premultiplied output.
#include "frame.wgsl"
#include "scene.wgsl"
#include "vertex.wgsl"
#include "material.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
#if !LITE
#include "citytrace.wgsl"
#include "wallface.wgsl"
#endif
/** what a pane outside reflects (nits): the houses across the street, else the sky */
fn mirrored(o: vec3f, n: vec3f, d: vec3f, rough: f32, am: Amb) -> vec3f {
  let sky = textureSampleLevel(tEnv, sLinC, d, rough * 5.0).rgb * 1000.0;
#if !LITE
  let w = o + F.cam.xyz + n * 0.9; if (cityTop(w.xz) < w.y) { let h = cityTrace(w, d, 260.0, 40);
    if (h.kind != 0u && h.t > 0.2) { let p = w + d * h.t; let sun = F.sunLux.rgb * max(dot(h.n, F.sunDir.xyz), 0.0) * citySun(p + h.n * 0.8); let e = ambient(p + h.n * 1.2 - F.cam.xyz, h.n).e; var f = Face(h.alb, vec3f(0.0)); if (h.kind == 2u) { f = wallFace(p, h.n, h.alb, h.t); } return f.alb / PI * (sun + e) + f.glow * 1000.0; } return sky; }
#endif
  return mix(am.r, sky, smoothstep(0.1, 0.75, am.vis));
}
@fragment fn fs(i: VOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let I = instances[i.inst]; if ((I.flags & IF_FADE) != 0u && fadedOut(i.pos.xy, I.fade)) { discard; }
  let s = evalMaterial(i, front, i.pos.xy); let M = materials[i.mat]; let uv = i.pos.xy * F.res.zw; let z = linDepth(i.pos.z); let v = -normalize(i.rel); var n = s.n; if (dot(n, v) < 0.0) { n = -n; }
  let inside = !front && (M.flags & MF_DOUBLE) != 0u; let b = blue(i.pos.xy); let sky = s.sky;
  var x: Px; x.p = i.rel; x.n = n; x.v = v; x.alb = s.albedo; x.rough = s.rough; x.metal = s.metal; x.shade = 6u; x.p1 = 1.0; x.ao = 1.0; x.nv = max(dot(n, v), 0.02); x.f0 = vec3f(0.045); x.sky = sky;
  let sun = F.sunLux.rgb * (sunShadow(i.rel, n, b.x) * cloudShadow(i.rel + F.cam.xyz));
  var c = shade(x, F.sunDir.xyz, sun, 0.0022) + localLightsN(x, uv, z, b.y);
  let R = reflect(-v, n); let am = ambientDir(i.rel, n, R, n); var room = (F.interior.rgb * 0.05 + F.lampCol.rgb * F.interior.w * 0.09) * (1.0 - sky); if (sky < 0.004) { room = (F.interior.rgb * s.day + F.lampCol.rgb * F.interior.w * s.lamp) * 0.2; } /* glass that stands in a room mirrors the light of its spot */
  var env = room; if (sky > 0.01 && !inside) { env += mirrored(i.rel, n, R, x.rough, am) * sky; } else { env += am.r * 0.25 * sky; }
  let f1 = 0.04 + 0.96 * pow(1.0 - x.nv, 5.0); let fr = 2.0 * f1 / (1.0 + f1); c += env * fr;
  // body colour of tinted or dirty glass
  let tr = select(M.trans, 1.0 - s.alpha, M.trans < 0.01); let body = 1.0 - tr; var d = s.albedo / PI * (am.e * sky + F.interior.rgb * s.day + F.lampCol.rgb * F.interior.w * s.lamp);
  if (body > 0.02) { x.shade = 0u; x.f0 = vec3f(0.0); d += shade(x, F.sunDir.xyz, sun, 0.0022) * 0.8; }
  let a = sat(body + (1.0 - body) * fr); c = (c + d * body + s.emissive) * EX.cur;
  return vec4f(min(aerial(i.rel, uv, c / max(a, 1e-3)) * a, vec3f(30000.0)), a);
}
