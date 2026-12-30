// Scene geometry → G-buffer, decals on top of it, and (SHADOW) depth of shadow casters
#include "frame.wgsl"
#include "scene.wgsl"
#include "vertex.wgsl"
#if MASKED
/** cut-out: the edge of leaves and fences is as wide as a pixel and dithered (the temporal filter turns that into real coverage), far away alpha is coverage */
fn cutOut(i: VOut, M: Material, noise: f32) -> bool {
  let mb = select(F.debug.y, 1.0, F.debug.y <= 0.0); let dx = dpdx(i.uv) * mb; let dy = dpdy(i.uv) * mb; var a = M.base.a;
  if ((M.flags & MF_DYN) != 0u) { a *= texDyn(instances[i.inst], i.uv, dx, dy).a; }
  if (M.tA != 0u) { a *= texA(M.tA, i.uv * M.uvs, dx * M.uvs, dy * M.uvs).a; }
  let w = max(fwidth(a), 0.02); return M.cutoff > 0.0 && (a - M.cutoff) / w + 0.5 < noise;
}
#endif
#if SHADOW
#if MASKED
@fragment fn fs(i: VOut) { if (cutOut(i, materials[i.mat], mix(0.3, 0.7, ignS(i.pos.xy)))) { discard; } }
#endif
#else
#include "gout.wgsl"
#include "material.wgsl"
#if DECAL
@fragment fn fs(i: VOut, @builtin(front_facing) front: bool) -> GOut {
  let I = instances[i.inst]; if ((I.flags & IF_FADE) != 0u && fadedOut(i.pos.xy, I.fade)) { discard; }
  let s = evalMaterial(i, front, i.pos.xy); let al = s.alpha * i.col.a; if (al < 0.004) { discard; }
  var o = packG(s.albedo, 1.0, s.n, s.rough, 0.0, 0u, 0u, 0.0, 1.0, vec2f(0.0), (s.emissive + indoorLight(s)) * EX.cur, i.pos.xy);
  o.albedo.a = al; o.nrm.a = al; o.hdr.a = al; return o;
}
#else
@fragment fn fs(i: VOut, @builtin(front_facing) front: bool) -> GOut {
  let I = instances[i.inst];
#if SKIN
  // Keep the local collar and neck away from the eyes as the torso turns.
  if ((I.flags & IF_FIRST_PERSON) != 0u) {
    // lpos is the unskinned bind pose. On both adult rigs the chest ends
    // inside ±0.25 m and the forearms begin beyond ±0.35 m. Let the hands
    // come in close while holding an item without opening up the torso.
    var near = 0.37;
    if ((I.flags & IF_FIRST_PERSON_ARMS) != 0u) {
      near = mix(near, 0.08, smoothstep(0.25, 0.35, abs(i.lpos.x)));
    }
    if (dot(i.rel, i.rel) < near * near) { discard; }
  }
#endif
#if FADE
  if ((I.flags & IF_FADE) != 0u && fadedOut(i.pos.xy, I.fade)) { discard; }
#endif
#if MASKED
  if (cutOut(i, materials[i.mat], mix(0.08, 0.92, ign(i.pos.xy)))) { discard; }
#endif
#if FOLIAGE
  // In the on-foot follow view, thin just the leaves between the lens and
  // the player. Taper toward the lens, leaving bark and shadows intact.
  if (F.wind.w > 0.0 && (materials[i.mat].flags & 15u) == SH_FOLIAGE) {
    let subject = F.player.xyz + vec3f(0.0, 1.19, 0.0) - F.cam.xyz;
    let arm2 = dot(subject, subject);
    if (arm2 > 1.0 && arm2 < 36.0 && dot(i.rel, i.rel) < arm2) {
      let t = clamp(dot(i.rel, subject) / arm2, 0.0, 1.0);
      let off = (i.rel - subject * t) * vec3f(1.0, 0.65, 1.0) / (0.18 + 0.82 * t);
      let coverage = max(smoothstep(0.84, 1.0, t), smoothstep(0.17, 0.78, dot(off, off)));
      if (coverage < ign(i.pos.xy)) { discard; }
    }
  }
#endif
  let s = evalMaterial(i, front, i.pos.xy); var fl = 0u; if ((I.flags & (IF_SKIN | IF_DYNAMIC)) != 0u) { fl |= GF_MOVING; }
#if MASKED
  fl |= GF_THIN;
#endif
  let room = indoorLight(s);
  var o = packG(s.albedo, s.ao, s.n, s.rough, s.metal, s.shade, fl, s.p1, s.sky, motion(i.cur, i.prev), (s.emissive + room) * EX.cur, i.pos.xy);
  o.hdr.a = lum(s.emissive) / max(lum(room + s.emissive), 1e-6); return o;
}
#endif
#endif
