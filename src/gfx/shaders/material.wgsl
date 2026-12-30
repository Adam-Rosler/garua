// Material evaluation shared by the G-buffer, glass and other teams' geometry passes. Docs of the texture channels: docs/formats/textures.md
struct Surface { albedo: vec3f, n: vec3f, rough: f32, metal: f32, ao: f32, emissive: vec3f, shade: u32, p1: f32, p2: f32, alpha: f32, day: f32, lamp: f32, sky: f32 }
fn unpackTint(t: u32) -> vec4f { let c = unpack4x8unorm(t); return vec4f(c.rgb * c.rgb, c.a); }
fn cotangent(n: vec3f, p: vec3f, dpx: vec3f, dpy: vec3f, dux: vec2f, duy: vec2f) -> mat3x3f { let a = cross(n, dpy); let b = cross(dpx, n); /* dpdy points down the screen */ let T = a * dux.x + b * duy.x; let B = a * dux.y + b * duy.y; let k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return mat3x3f(T * k, B * k, n); }
/** light of the interior volume baked into the vertices (daylight, lamps), reflected by the surface (nits). Its mirror part is added by the lighting pass */
fn indoorLight(s: Surface) -> vec3f { return s.albedo * (1.0 - s.metal * 0.6) * (F.interior.rgb * s.day + F.lampCol.rgb * F.interior.w * s.lamp) * s.ao / PI; }

struct TexSet { a: vec4f, n: vec2f, o: vec4f }
fn setAt(M: Material, uv: vec2f, dx: vec2f, dy: vec2f) -> TexSet {
  var t = TexSet(vec4f(M.avg, 1.0), vec2f(0.0), vec4f(1.0, 1.0, 1.0, 0.5));
  if (M.tA != 0u) { t.a = texA(M.tA, uv, dx, dy); } if (M.tN != 0u) { t.n = texN(M.tN, uv, dx, dy) * 2.0 - 1.0; } if (M.tO != 0u) { t.o = texO(M.tO, uv, dx, dy); } return t;
}
fn setMix(a: TexSet, b: TexSet, k: f32) -> TexSet { return TexSet(mix(a.a, b.a, k), mix(a.n, b.n, k), mix(a.o, b.o, k)); }
/** Large-scale fields (public/tex/env/noise_macro.gbin): r soft blotches, g dirt clouds, b vertical streaks (v down), a fine grain */
fn macro4(uv: vec2f, dx: vec2f, dy: vec2f) -> vec4f { return textureSampleGrad(tGrime, sLinR, uv, dx, dy); }
/** patterns without joints: two shifted copies chosen by slow noise, so no repeat is visible (after I. Quilez) */
fn setLoose(M: Material, uv: vec2f, dx: vec2f, dy: vec2f, index: f32) -> TexSet {
  let l = index * 7.0; let i = floor(l); let f = smoothstep(0.30, 0.70, l - i); let ua = uv + hash22(vec2f(i, 3.1)); let ub = uv + hash22(vec2f(i + 1.0, 3.1));
  if (f <= 0.0) { return setAt(M, ua, dx, dy); } if (f >= 1.0) { return setAt(M, ub, dx, dy); } let a = setAt(M, ua, dx, dy); let b = setAt(M, ub, dx, dy);
  return setMix(a, b, smoothstep(0.0, 1.0, sat(f + (b.o.a - a.o.a) * 0.9 * (1.0 - abs(f * 2.0 - 1.0))))); // the higher grain wins
}
/** one projection of tri-planar mapping. Returns the change of the normal in world space in n3 */
struct Tri { a: vec4f, d: vec3f, o: vec4f }
fn triAt(M: Material, w: vec3f, gx: vec3f, gy: vec3f, T: vec3f, B: vec3f) -> Tri { let k = M.uvs.x; let s = setAt(M, vec2f(dot(w, T), dot(w, B)) * k, vec2f(dot(gx, T), dot(gx, B)) * k, vec2f(dot(gy, T), dot(gy, B)) * k); return Tri(s.a, (T * s.n.x - B * s.n.y) * M.nrmK, s.o); }
#if POM
/** relief of near ground and masonry: marches the height map, returns the shifted uv */
fn relief(M: Material, uv: vec2f, dx: vec2f, dy: vec2f, V: vec3f, T: vec3f, B: vec3f, N: vec3f, dist: f32, j: f32) -> vec2f {
  let hs = M.height * (1.0 - smoothstep(7.0, 12.0, dist)); if (hs < 0.0035) { return uv; }
  let vn = max(dot(V, N), 0.12); let slope = -vec2f(dot(V, T), dot(V, B)) / vn * M.uvs * hs; // uv shift for the full depth of the relief
  let n = i32(mix(${POM}.0, ${POM}.0 * 0.45, vn)); let st = 1.0 / f32(n); var h = 1.0 - st * j; var u = uv - slope * (1.0 - M.wet.y) + slope * st * j; var pH = texO(M.tO, u, dx, dy).a; var ph = h;
  for (var i = 0; i < n; i++) { let H = pH; if (H >= h) { break; } ph = h; h -= st; u += slope * st; pH = texO(M.tO, u, dx, dy).a; }
  return u;
}
#endif
/** drops on standing water: rings that grow and fade. p in metres */
fn ripples(p: vec2f, t: f32) -> vec2f { var o = vec2f(0.0); for (var k = 0; k < 3; k++) { let f = f32(k); let q = p * (3.3 + 1.9 * f) + f * 7.7; let c = floor(q); let h = hash22(c + f * 31.0); let ph = fract(t * (0.8 + 0.5 * h.x) + h.y); let d = q - (c + 0.5 + (h - 0.5) * 0.4); let r = length(d); let R = ph * 0.42; o += d / max(r, 1e-3) * sin((r - R) * 55.0) * smoothstep(0.09, 0.0, abs(r - R)) * sq(1.0 - ph); } return o; }

/** dirt on upright surfaces 0 freshly painted … 1 neglected. Buildings set it from the state of repair in the survey (grime() in bld_common.wgsl); everything else keeps this value */
var<private> wallWear: f32 = 0.45;
/** Full material evaluation */
fn evalMaterial(i: VOut, front: bool, frag: vec2f) -> Surface {
  let M = materials[i.mat]; let I = instances[i.inst]; var s: Surface; s.shade = M.flags & 15u; s.p1 = 0.0; s.p2 = 0.0; let wpos = i.rel + F.cam.xyz; let dist = length(i.rel); let V = -i.rel / max(dist, 1e-4);
  let dpx = dpdx(i.rel); let dpy = dpdy(i.rel); let mb = F.debug.y; let dux0 = dpdx(i.uv) * mb; let duy0 = dpdy(i.uv) * mb; let gx = dpdx(i.n); let gy = dpdy(i.n);
  var gn = normalize(i.n); if (!front && (M.flags & MF_DOUBLE) != 0u && s.shade != SH_HAIR) { gn = -gn; } // cards of hair carry the normal of the head, whichever side is seen
  // light baked into vertices and instances
  let il = unpack4x8unorm(I.light); let chunk = (I.flags & IF_NOMAIN) != 0u; let vl = i.light.xy * i.light.xy; let ig = il.xy * il.xy; let dl = select(min(vec2f(1.0), vl + ig), vl * ig, chunk); s.day = dl.x; s.lamp = dl.y; s.sky = i.light.w * il.w;
  let tint = unpackTint(I.tint); var uv = i.uv * M.uvs; let dx = dux0 * M.uvs; let dy = duy0 * M.uvs; let world = M.uvs.x < 0.999 || M.uvs.x > 1.001;
  // plane of the surface in metres for everything that must not repeat with the texture
  let flat3 = abs(gn.y) > 0.6; let bent = select(0.0, 0.22, dot(gx, gx) + dot(gy, gy) > 1e-9); let az = round(atan2(gn.z, gn.x) * 1.2732395 + (ign(frag) - 0.5) * bent) * 0.7853982; let side = vec3f(sin(az), 0.0, -cos(az)); /* steps of 45 degrees: with the exact direction the pattern slides by metres along a bend and draws ripples (hitos C). On a bend two steps are mixed over 10 degrees, or a seam shows */ let P = select(vec2f(dot(wpos, side), -wpos.y), wpos.xz, flat3); let Px1 = select(vec2f(dot(dpx, side), -dpx.y), dpx.xz, flat3); let Py1 = select(vec2f(dot(dpy, side), -dpy.y), dpy.xz, flat3);
  var mac = vec4f(0.5); if (world) { mac = macro4(P / 27.0, Px1 / 27.0, Py1 / 27.0); }
  var S: TexSet; var n = gn; let tb = cotangent(gn, i.rel, dpx, dpy, dx, dy);
  if ((M.flags & MF_WORLDUV) != 0u) { // cliffs, retaining walls: projected along the three axes
    var w3 = pow(abs(gn), vec3f(6.0)); w3 /= w3.x + w3.y + w3.z; S = TexSet(vec4f(0.0), vec2f(0.0), vec4f(0.0)); var d = vec3f(0.0); var W = 0.0; let sg = select(vec3f(-1.0), vec3f(1.0), gn >= vec3f(0.0)); let dn = vec3f(0.0, -1.0, 0.0);
    if (w3.x > 0.03) { let t = triAt(M, wpos, dpx, dpy, vec3f(0.0, 0.0, -sg.x), dn); S.a += t.a * w3.x; S.o += t.o * w3.x; d += t.d * w3.x; W += w3.x; }
    if (w3.y > 0.03) { let t = triAt(M, wpos, dpx, dpy, vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, sg.y)); S.a += t.a * w3.y; S.o += t.o * w3.y; d += t.d * w3.y; W += w3.y; }
    if (w3.z > 0.03) { let t = triAt(M, wpos, dpx, dpy, vec3f(sg.z, 0.0, 0.0), dn); S.a += t.a * w3.z; S.o += t.o * w3.z; d += t.d * w3.z; W += w3.z; }
    S.a /= W; S.o /= W; n = normalize(gn + d / W);
  } else {
#if POM
    if (world && M.height > 0.0055 && dist < 12.0 && M.tO != 0u && (M.flags & MF_STOCH) == 0u) { uv = relief(M, uv, dx, dy, V, normalize(tb[0]), normalize(tb[1]), gn, dist, ign(frag)); }
#endif
    if (world && (M.flags & MF_STOCH) != 0u) { S = setLoose(M, uv, dx, dy, macro4(P / 41.0 + 0.31, Px1 / 41.0, Py1 / 41.0).r); } else { S = setAt(M, uv, dx, dy); }
    var bk = 1.0;
#if FOLIAGE
    if (s.shade == SH_DEFAULT) { bk = 1.0 + (2.4 / (1.0 + 1.8 * length(S.n)) - 1.0) * (1.0 - smoothstep(14.0, 40.0, dist)); } // bark: scans of trunks are stored flatter than bark is; shallow slopes gain most, deep furrows hardly
#endif
    let xy = S.n * bk * M.nrmK * select(1.0, mix(1.0, 0.55, smoothstep(20.0, 90.0, dist)), !world) * (1.0 - 0.6 * smoothstep(0.30, 0.75, 1.0 - S.o.r) * f32(M.tO != 0u)); /* the flanks of a deep joint stand in its shadow: they must not catch the lamp */ n = normalize(tb[0] * xy.x - tb[1] * xy.y + gn * sqrt(max(0.0, 1.0 - dot(xy, xy))));
  }
  if ((M.flags & MF_DYN) != 0u) { S.a = texDyn(I, i.uv, dux0, duy0); }
  let a = S.a; let orm = S.o; s.alpha = a.a * M.base.a; var alb = a.rgb * M.base.rgb; s.ao = i.col.a;
  // vertex and instance colours
#if FOLIAGE
  if (s.shade == SH_FOLIAGE) { alb *= mix(vec3f(0.86, 0.94, 0.80), vec3f(1.10, 1.04, 0.92), i.col.g) * tint.rgb * (0.685 + 0.63 * fract(i.col.g * 7.31 + tint.g * 5.0)); /* no two branches alike */ } // bark keeps its own colour
#else
  if ((M.flags & MF_TINT) != 0u) { let t = i.col.rgb * i.col.rgb * tint.rgb; alb *= mix(vec3f(1.0), t, select(1.0, sat(a.a * 2.5 - 1.5), (M.flags & MF_TINTMASK) != 0u)); } else if ((M.flags & MF_REGION) == 0u && s.shade != SH_WINDOW) { alb *= i.col.rgb * i.col.rgb; }
#endif
#if FOLIAGE
  if (s.shade == SH_DEFAULT) { alb *= mix(1.0, 0.52 + 0.56 * sat(orm.r), 1.0 - smoothstep(14.0, 40.0, dist)); } // dust sits in the cracks; the trunk as a whole keeps its brightness
#endif
  s.ao *= orm.r; s.rough = sat(orm.g * M.rough); s.metal = sat(orm.b * M.metal); if (M.tO == 0u && M.tA != 0u) { s.rough = M.rough; s.metal = M.metal; }
  if (world && M.tO != 0u) { // the height map knows more than the colour map shows
    let cells = M.wet.z * M.wet.w;
    if ((M.flags & MF_STOCH) == 0u && M.height < 0.08 && (cells > 8.0 || (cells < 0.5 && M.porosity > 0.6))) { // laid by hand: dirt stays in the joints, feet and sleeves polish what stands out. Not for cast or rendered surfaces, whose slow waves would turn into blotches
      let c = (orm.a - M.wet.y) * smoothstep(0.003, 0.0075, M.height); alb *= clamp(1.0 + c * 1.15, 0.55, 1.25); s.rough = sat(s.rough - sat(c) * 0.45); }
  }
  if (world) { // things no tile can hold: sun-bleaching, grime, salt air, one slab lighter than the next, the grain you only see from near
    let m2 = macro4(P / 4.3 + 0.17, Px1 / 4.3, Py1 / 4.3); let ground = s.shade == 13u && s.sky > 0.99; /* 253 paving, 254 roadway (tint.ts) */ let k = select(select(0.55 * mix(0.30, 1.0, wallWear), 1.0, flat3), 1.55, ground); if (!flat3) { let st = wallWear * smoothstep(0.42, 0.92, mac.b) * (0.4 + 0.6 * smoothstep(0.30, 0.70, m2.g)) * (1.0 - 0.75 * (max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b))) / max(max(alb.r, max(alb.g, alb.b)), 1e-3)); alb *= mix(vec3f(1.0), vec3f(0.78, 0.75, 0.70), st) * (1.0 + (mac.g - 0.5) * 0.18 * wallWear); } /* dust the drizzle has drawn down the wall: raw concrete and white keep it, coloured paint is renewed */ alb *= 1.0 + ((mac.r - 0.5) * 0.30 + (m2.g - 0.5) * 0.13) * k; s.rough = sat(s.rough * (1.0 + (m2.r - 0.5) * 0.24));
    if (M.wet.z > 0.5) { let id = floor(uv * M.wet.zw) + 0.5; let h = (hash22(id) - 0.5) * smoothstep(0.02, 0.6, s.rough); var t = h.x * 0.14;
      if (ground) { // slabs cast in different years: most are close, about one in seven has been replaced or patched. Blocks of a hand's size differ more evenly
        let o = hash22(id + 71.0); let big = smoothstep(0.22, 0.45, 1.0 / (M.uvs.x * M.wet.z)); let px = max(length(dx), length(dy)); let far = 1.0 - smoothstep(0.35, 0.9, px * max(M.wet.z, M.wet.w)); t = mix(h.x * 0.24, h.x * 0.26 + step(0.86, o.x) * (o.y - 0.66) * 0.62, big) * far;
        if (big > 0.0 && s.sky < 0.994) { // paving slabs: the scans are fresh concrete (41 % of the light), footpaths walked on for years lie near 28 %. Sand and dirt fill the joints and creep over their edges
          let f = fract(uv * M.wet.zw); let e = min(f, 1.0 - f) / (M.wet.zw * M.uvs); let d = min(e.x, e.y); let pm = px / M.uvs.x; let line = (1.0 - smoothstep(0.004, 0.009 + pm, d)) * min(1.0, 0.016 / max(pm, 1e-4)) * step(abs(M.wet.z - M.wet.w), 0.5);
          alb *= mix(1.0, 0.70, big) * (1.0 - big * (0.55 * line + 0.16 * exp(-d * 22.0) * far)); alb *= mix(vec3f(1.0), vec3f(1.07, 0.98, 0.86), big * far * step(0.93, o.x)); }
      }
      alb *= 1.0 + t; s.rough = sat(s.rough + h.y * 0.08); }
    if (ground && dist < 16.0) { // trodden gum and drops of oil, about two on a square metre
      let g = P * 2.2; let c = floor(g); let h = hash22(c + 13.0); let r = 0.013 + 0.032 * h.y; if (h.x < 0.40) { let d = length(g - c - 0.15 - 0.7 * hash22(c + 41.0)); alb *= 1.0 - 0.34 * (1.0 - smoothstep(r * 0.55, r, d)) * (1.0 - smoothstep(8.0, 16.0, dist)); }
    }
    if (dist < 3.2 && s.rough > 0.3) { let f = (1.0 - smoothstep(1.2, 3.2, dist)) * smoothstep(0.3, 0.6, s.rough); let q = P * 4.7; let gX = Px1 * 4.7; let gY = Py1 * 4.7; let e = 1.0 / 512.0; let g0 = macro4(q, gX, gY).a; let g1 = macro4(q + vec2f(e, 0.0), gX, gY).a; let g2 = macro4(q + vec2f(0.0, e), gX, gY).a; let u3 = select(side, vec3f(1.0, 0.0, 0.0), flat3); let v3 = select(vec3f(0.0, -1.0, 0.0), vec3f(0.0, 0.0, 1.0), flat3); n = normalize(n + (u3 * (g0 - g1) + v3 * (g0 - g2)) * 0.30 * f); alb *= 1.0 + (g0 - 0.5) * 0.16 * f; }
  }
  var eye = false; var mouth = false;
  var even = 1.0; // how much of the differences between strands is left
  if ((M.flags & MF_REGION) != 0u) { // people: region ids in orm.a (skin 0, upper 64, lower 128, shoes 192, hair 224, other = eyes, teeth, buckles 255); tints at bone+0..3 = upper, lower, shoes, skin and bone-1 = hair
    var r = orm.a; let head = M.coat > 0.5; if (head && r < 0.8) { r = 0.0; /* heads only have skin, hair and eyes; what the filter puts in between is skin */ } var ti = I.bone + 3u; if (r >= 0.94) { ti = 0xffffffffu; } else if (r >= 0.8) { ti = I.bone - 1u; } else if (r >= 0.63) { ti = I.bone + 2u; } else if (r >= 0.37) { ti = I.bone + 1u; } else if (r >= 0.12) { ti = I.bone; }
    if (ti != 0xffffffffu) { let t = bones[ti]; let photo = alb; if (ti != I.bone - 1u || t.a <= 0.0) { alb = mix(alb, lum(alb) * t.rgb * 2.2, t.a) * mix(t.rgb, vec3f(1.0), max(t.a, step(t.r + t.g + t.b, 0.001))); }
#if LITE
      let edge = false; // no region map here
#else
      let edge = head && r < 0.8;
#endif
      let h = bones[I.bone - 1u]; if (h.a > 0.0 && (ti == I.bone - 1u || edge)) { /* dyed hair (wardrobe.ts hairDye): h.rgb = the colour, h.a = three brightnesses of the photograph packed as logarithms: strips of hair (9 bits), hair painted on the scalp (9), face (6) */
        let q = u32(h.a) - 1u; let own = f32(select(q & 511u, (q >> 9u) & 511u, head)) / 46.0; let Y = lum(h.rgb); let far = log2(max(lum(photo), 1e-5) / 0.0005) - own; /* doublings over the mean of this hair */
        var near = 1.0; if (head) { near = texO(M.tO, uv, vec2f(0.03125, 0.0), vec2f(0.0, 0.03125)).a / 0.878; } let lit = min(far, 4.0 * smoothstep(0.95, 1.0, near)); /* share of hair around this pixel in the region map (32 x 32). At the edge skin shines through: that is no light strand, and would draw a pale line */
        // the light that gets lost between dark hairs is thrown on by light ones: the lighter the dye, the less of the photographed gaps is left (they stood out like the spots of a leopard)
        even = clamp(0.9 - 0.9 * sqrt(Y), 0.35, 0.85); var y = Y * exp2(lit * even); let over = max(y - 0.34, 0.0); y = max(y - over + over / (1.0 + over / 0.36), 1e-5);
        // a strand lighter than the rest holds less dye: the colour to a smaller power, paler, not only brighter
        let c = pow(h.rgb, vec3f(clamp(log(y) / log(Y), 0.45, 1.0))); let dyed = min(c * y / lum(c), vec3f(0.8)); var w = 1.0;
        // painted hair ends where the photograph turns from hair to skin; the region map only knows yes or no, its blurred copy says how near the edge is
        if (head) { let skin = f32(q >> 18u) / 5.5 - own; let sk = max(skin, 0.8); w = mix(smoothstep(0.2, 0.8, near), smoothstep(0.0, 0.3, near) * max(1.0 - smoothstep(0.35 * sk, 0.85 * sk, far), smoothstep(0.7, 1.0, near)), smoothstep(0.8, 1.6, skin)); /* grey hair and dark skin: brightness does not tell them apart, only the map does */ }
        alb = mix(select(alb, photo * bones[I.bone + 3u].rgb, head && r >= 0.8), dyed, w); /* skin of the chosen tone lies under the edge */ if (r < 0.8) { even = 1.0; } } }
    if (s.shade == SH_SKIN && r >= 0.12) {
      if (r >= 0.94 && head && orm.g > 0.18) { // inside of the mouth (same region id as the eyes, told apart by the baked roughness: eyes 0.07, mouth 0.28). Baked with the lips closed, 7 % of the light; the occlusion pass darkens what lies behind the teeth
        let tooth = smoothstep(0.09, 0.24, lum(a.rgb)) * (1.0 - smoothstep(0.35, 0.60, (a.r - a.b) / max(a.r, 1e-3)));
        s.ao = max(s.ao, mix(0.42, 0.75, tooth)); alb = mix(alb * 1.5 + vec3f(0.200, 0.055, 0.046), mix(vec3f(lum(alb)), alb, 0.70) * 1.15, tooth); s.sky *= mix(0.80, 0.85, tooth); // no sky mirrored on the palate
        if (tooth > 0.5) { s.shade = SH_DEFAULT; s.rough = 0.32; } else { s.rough = 0.75; mouth = true; } }
      else if (r >= 0.94) { s.shade = SH_DEFAULT; if (head) { eye = true; s.rough = 0.10; alb = mix(vec3f(lum(alb)), alb, 0.72) * mix(0.80, 0.55, smoothstep(0.25, 0.60, (max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b))) / max(max(alb.r, max(alb.g, alb.b)), 1e-3))); s.ao *= 1.0 - 0.45 * smoothstep(-0.25, 0.65, gn.y); /* the upper lid shades the eyeball */ } }
      else if (r >= 0.8) { if (head) { s.shade = SH_HAIR; s.rough = max(s.rough, 0.5); /* hair painted on the scalp: lit like the cards on top of it, or their outline shows */ } else { s.shade = SH_DEFAULT; s.rough = max(s.rough, 0.8); s.ao *= 0.5; } } else { s.shade = SH_CLOTH; } }
    // skin of the scanned people is more orange than any measured skin; p1 = curvature (1 = radius of 10 mm: nose, ears, fingers), how far light bleeds round the bend
    if (s.shade == SH_SKIN && M.tN != 0u) { /* light wanders 2-3 mm under the skin: bumps of that size must not switch the sun on and off (actors) */ let g = select(0.0018, 0.005, head); let fp = max(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y)); if (fp < 2.5 * g) { /* fades out: a plain limit switches from one triangle to the next and draws lines round nose and mouth */ let g2 = max(g, fp); let xy = mix(S.n, texN(M.tN, uv, vec2f(g2, 0.0), vec2f(0.0, g2)) * 2.0 - 1.0, 0.72 * (1.0 - smoothstep(0.8 * g, 2.5 * g, fp))) * M.nrmK; n = normalize(tb[0] * xy.x - tb[1] * xy.y + gn * sqrt(max(0.0, 1.0 - dot(xy, xy)))); } }
    if (s.shade == SH_SKIN) { let pale = smoothstep(0.22, 0.38, lum(alb)); alb = mix(vec3f(lum(alb)), alb, mix(0.62, 0.86, pale)) * vec3f(0.99, 1.0, 1.06) * (1.0 - 0.20 * pale); /* the palest scans turned white in the sun */ s.rough = max(s.rough * 1.06, 0.50); s.p1 = select(sat(sqrt((dot(gx, gx) + dot(gy, gy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-12)) * 0.01) * 0.9, select(0.28, 1.0, mouth), M.coat > 0.5); /* 1 is kept for the inside of the mouth (lighting) */ /* one value for a whole face: measured per triangle it jumps by up to 0.6 between neighbours and draws the mesh on the cheeks */ }
    if (mouth) { alb *= vec3f(1.0, 0.60, 0.40); } // red also under a blue sky
    if (s.shade == SH_CLOTH) { alb = mix(vec3f(lum(alb)), alb, 0.76) * 0.94 + 0.012; n = normalize(gn + (n - gn) * 1.9); s.ao *= orm.r; s.rough = max(s.rough, 0.8); } // fibres always scatter some white light: no black hole, no neon; deeper folds
    if (dist < 2.6 && (s.shade == SH_SKIN || s.shade == SH_CLOTH)) { // pores and fine lines, threads
      let f = 1.0 - smoothstep(0.9, 2.6, dist); let k = select(9.0, 2.3, head); let q = i.uv * k; let qx = dux0 * k; let qy = duy0 * k; let e = 1.0 / 512.0; let g0 = macro4(q, qx, qy).a; let g1 = macro4(q + vec2f(e, 0.0), qx, qy).a; let g2 = macro4(q + vec2f(0.0, e), qx, qy).a;
      let sk = s.shade == SH_SKIN; n = normalize(n + (normalize(tb[0]) * (g0 - g1) + normalize(tb[1]) * (g0 - g2)) * select(0.42, 0.24, sk) * f); alb *= 1.0 + (g0 - 0.5) * select(0.20, 0.07, sk) * f; s.rough = sat(s.rough + (g0 - 0.5) * 0.22 * f); } }
  if (s.shade == SH_CARPAINT) { alb = tint.rgb * M.base.rgb; let fl = vnoise3(i.lpos * 900.0) - 0.5; s.p1 = max(M.coat, 0.9); s.metal = 0.35; s.rough = 0.42 + fl * 0.34 * (1.0 - smoothstep(1.5, 5.0, dist)); /* flakes glitter in the wide highlight of the base coat */ let dirt = smoothstep(0.55, 0.05, i.lpos.y + 0.12 * vnoise(i.lpos.xz * 5.0)) * 0.35 + tint.a * 0.0; alb = mix(alb * (1.0 + fl * 0.05), vec3f(0.20, 0.17, 0.13), dirt); s.p1 *= 1.0 - dirt; }
  // rain & coastal garúa: darker and smoother by porosity, organically varied damp sheen for tasteful wet reflections, calm puddles in fine drizzle
  let wet = F.weather.x * s.sky; if (wet > 0.001 && s.shade != SH_FOLIAGE && s.shade != SH_GLASS && s.shade != SH_EMISSIVE) {
    let up = sat(gn.y); let por = select(0.2, M.porosity, (M.flags & MF_POROUS) != 0u); let wm = select(mix(0.95, 0.58, por), M.wet.x, M.wet.x > 0.0); let drain = mix(0.45, 1.0, smoothstep(0.2, 0.8, up)) * mix(1.0, 0.6 + 0.8 * mac.b, 1.0 - up); let w = sat(wet * drain);
    let sheen = smoothstep(0.26, 0.78, mac.r * 0.55 + mac.g * 0.45) * smoothstep(0.80, 0.96, up);
    let film = smoothstep(0.0, 0.3, w * 1.25 - orm.a - 0.16 + sheen * 0.14) * smoothstep(0.80, 0.97, up); // water stands between the grains; damp patches catch soft reflections without turning the whole street into a mirror
    alb *= mix(1.0, wm, w); let dampR = mix(s.rough * (0.24 + 0.46 * por), mix(0.14, 0.085, sheen), sat(film * 0.8 + sheen * 0.35)); s.rough = mix(s.rough, max(0.085, dampR * mix(1.0 - 0.42 * up, 1.0, smoothstep(0.04, 0.38, dot(V, gn)))), w); n = normalize(mix(n, gn, w * (0.22 + 0.45 * film + 0.14 * sheen)));
    if (up > 0.93 && F.weather.w > 0.01) { let m = macro4(P / 13.0 + 0.7, Px1 / 13.0, Py1 / 13.0); let lv = (m.r * 0.6 + mac.g * 0.4 - (0.79 - 0.43 * F.weather.w)) * 0.035; let h = (orm.a - M.wet.y) * M.height; let pool = smoothstep(-0.0014, 0.0028, lv - h) * smoothstep(0.93, 0.985, up) * sat(wet * 3.0);
      if (pool > 0.0) { alb *= mix(1.0, 0.74, pool); s.rough = mix(s.rough, 0.025, pool); n = normalize(mix(n, gn, pool * 0.97)); s.ao = mix(s.ao, i.col.a, pool); if (F.weather.y > 0.02 && dist < 26.0) { let dropHit = smoothstep(0.18, 0.75, F.weather.y); let rAmp = (0.015 * sat(F.weather.y * 3.0) + 0.145 * dropHit) * pool * (1.0 - smoothstep(12.0, 26.0, dist)); let r = ripples(P, F.cam.w) * rAmp; n = normalize(n + vec3f(r.x, 0.0, r.y)); } } } }
  // directional part of the baked room light on furniture
  if ((I.flags & IF_AMBDIR) != 0u) { let da = unpack4x8snorm(I.bone); let db = unpack4x8snorm(I.bonePrev); s.day *= max(0.0, 1.0 + da.z * dot(n, octDec(da.xy))); s.lamp *= max(0.0, 1.0 + db.z * dot(n, octDec(db.xy))); }
  var em = M.emissive * I.emissive * F.lampCol.w; if ((M.flags & MF_EMTINT) != 0u) { em *= tint.rgb; } if ((M.flags & MF_NIGHT) != 0u) { em *= F.misc.w; } if ((M.flags & MF_FLICKER) != 0u) { em *= 0.75 + 0.25 * step(0.08, fract(sin(floor(F.cam.w * 13.0) * 91.7) * 4371.3)); } if (s.shade == SH_EMISSIVE && (M.tA != 0u || (M.flags & MF_DYN) != 0u)) { em *= a.rgb; } s.emissive = em * i.light.z * il.z;
  if (eye) { s.shade = SH_CARPAINT; s.p1 = 1.0; s.rough = 0.38; s.metal = 0.0; n = normalize(mix(n, gn, 0.8)); } // iris and white lie under a wet clear layer: soft below, a small sharp light on top
  if (s.shade == SH_HAIR) { s.p1 = 0.5; if (M.tA != 0u && dist < 9.0) { /* strands against the lock they belong to */ s.p1 = sat(0.5 + 0.8 * (lum(a.rgb) / max(lum(texA(M.tA, uv, dx * 12.0 + vec2f(0.012, 0.0), dy * 12.0 + vec2f(0.0, 0.012)).rgb), 0.004) - 1.0)); } else if ((M.flags & MF_DYN) != 0u && dist < 9.0) { s.p1 = sat(0.5 + 0.32 * (lum(a.rgb) / max(lum(texDyn(I, i.uv, dux0 * 12.0 + vec2f(0.014, 0.0), duy0 * 12.0 + vec2f(0.0, 0.014)).rgb), 0.002) - 1.0)); } if (M.coat > 0.5) { s.p1 = min(s.p1, 0.55); /* painted hair: a skin-coloured pixel at the hairline is no bright strand */ } if (even < 1.0) { s.p1 = 0.5 + (s.p1 - 0.5) * even; } s.rough = max(s.rough, 0.42); n = normalize(mix(n, gn, 0.25)); if ((M.flags & MF_DYN) == 0u) { s.ao *= 0.5; } /* locks lie in the same shade as the hair painted under them, or their outline shows (cine B) */ } if (s.shade == SH_FOLIAGE) { s.p1 = max(M.trans, 0.55); s.rough = max(s.rough, 0.45); }
  if (s.shade == SH_TERRAIN) { alb = mix(vec3f(lum(alb)), alb, 0.80) * vec3f(1.06, 0.97, 1.0); s.rough = max(s.rough, 0.6); }
  s.albedo = clamp(alb, vec3f(0.0), vec3f(0.95)); if (s.shade == SH_WINDOW) { s.shade = SH_GLASS; s.p1 = 1.0; s.rough = 0.05; s.metal = 0.0; s.albedo = vec3f(0.02); }
  // specular anti-aliasing: curvature inside the pixel widens the lobe (the roughness mips of the world textures already hold the lost bumps)
  let dnx = dpdx(n); let dny = dpdy(n); var va = dot(gx, gx) + dot(gy, gy); if (!world) { va = max(va, 0.7 * (dot(dnx, dnx) + dot(dny, dny))); } s.rough = sqrt(sat(s.rough * s.rough + min(0.18, 0.5 * va))); s.n = n; return s;
}
