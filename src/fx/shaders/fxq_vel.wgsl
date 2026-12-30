/** half of the way a pixel moves while the shutter is open, in output pixels, limited. Needs U, tV and gD */
fn velPx(v0: vec2f) -> vec2f { let v = select(vec2f(0.0), v0, abs(v0) < vec2f(8.0)); /* a vertex that was behind the camera can give infinity */ let p = v * F.out.xy * (0.5 * U.mb.x); let l = length(p); return p * min(1.0, U.mb.y / max(l, 1e-4)); }
fn velAt(q: vec2i) -> vec2f {
  if (textureLoad(gD, q, 0) > 0.0) { return velPx(textureLoad(tV, q, 0).xy); }
  let r = viewRay((vec2f(q) + 0.5) * F.res.zw); let c = F.viewProjNJ * vec4f(r * 5000.0, 1.0); let p = F.prevViewProjNJ * vec4f(r * 5000.0, 1.0); return velPx((c.xy / c.w - p.xy / p.w) * vec2f(0.5, -0.5));
}
