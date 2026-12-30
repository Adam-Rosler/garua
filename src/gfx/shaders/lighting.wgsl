// Deferred lighting: G-buffer + emission + half-resolution occlusion, bounce and reflections → lit scene (pre-exposed)
#include "frame.wgsl"
#include "gout.wgsl"
#include "brdf.wgsl"
#include "lights.wgsl"
@group(3) @binding(0) var gA: texture_2d<f32>;
@group(3) @binding(1) var gN: texture_2d<f32>;
@group(3) @binding(2) var gM: texture_2d<f32>;
@group(3) @binding(3) var gD: texture_depth_2d;
@group(3) @binding(4) var tAO: texture_2d<f32>;   // half res: bent normal, occlusion, depth
@group(3) @binding(5) var tSS: texture_2d<f32>;   // half res: bounce from things on screen
@group(3) @binding(6) var tRefl: texture_2d<f32>; // half res: reflections
@group(3) @binding(7) var gE: texture_2d<f32>;    // emission + baked indoor light, a = share of the emission
/** short shadows the maps are too coarse for */
fn contact(rel: vec3f, n: vec3f, j: f32, z: f32) -> f32 {
  let len = clamp(z * 0.035, 0.10, 0.8); let N = 9; let o = rel + n * (0.003 + z * 0.0011); let a = F.viewProj * vec4f(o, 1.0); let b = F.viewProj * vec4f(F.sunDir.xyz * len, 0.0);
  for (var i = 0; i < N; i++) { let t = (f32(i) + j) / f32(N); let c = a + b * (t * t); if (c.w <= 0.0) { break; } let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5; if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { break; } let d = linDepth(textureLoad(gD, vec2i(uv * F.res.xy), 0)); let dz = c.w - d; if (dz > 0.004 + z * 0.0016 && dz < 0.10 + z * 0.02) { return smoothstep(0.55, 1.0, t); } }
  return 1.0;
}
#if CONTACT
/** creases the half-resolution occlusion cannot hold: soles on paving, tyres on asphalt, the foot of a wall, a window reveal. Six full-resolution depths inside a
 *  hand's width around the point; the turn of the pattern changes per frame, so the temporal filter sees many more. Fades out where the radius falls below three pixels */
fn crease(q: vec2i, uv: vec2f, n: vec3f, z: f32, r: f32) -> f32 {
  let R = 0.24; let ppm = F.res.y * 0.5 / (F.camU.w * z); let fade = smoothstep(3.0, 7.0, R * ppm); if (fade <= 0.0) { return 1.0; }
  let rad = min(R * ppm, 44.0); let R2 = sq(rad / ppm); let c = ndcRay(uv) * z; let lim = vec2i(F.res.xy) - 1; var o = 0.0;
  for (var i = 0; i < 6; i++) { let k = clamp(q + vec2i(round(vogel(f32(i), 6.0, r) * rad)), vec2i(0), lim); let d = textureLoad(gD, k, 0); if (d <= 0.0) { continue; }
    let v = ndcRay((vec2f(k) + 0.5) * F.res.zw) * linDepth(d) - c; let l2 = dot(v, v); let h = dot(v, n) - 0.0015 * z - 0.003; o += max(h, 0.0) * inverseSqrt(l2 + 1e-5) * sq(sat(1.0 - l2 / (R2 * 1.6))); }
  return mix(1.0, sq(sat(1.0 - o * 0.50)), fade);
}
/** direction through a pixel with depth 1 along the view: position = ndcRay × linear depth */
fn ndcRay(uv: vec2f) -> vec3f { return F.camF.xyz + F.camR.xyz * ((uv.x * 2.0 - 1.0) * F.camR.w) + F.camU.xyz * ((1.0 - uv.y * 2.0) * F.camU.w); }
#endif
struct Half { bent: vec3f, ao: f32, gi: vec3f, refl: vec4f }
/** joint upsampling of the half-resolution light with the full-resolution depth */
fn halfRes(p: vec2f, z: f32, n: vec3f) -> Half {
  let sz = vec2i(textureDimensions(tAO)); if (sz.x <= 1) { return Half(n, 1.0, vec3f(0.0), textureLoad(tRefl, vec2i(0), 0)); }
  let f = p * 0.5 - 0.5; let b = vec2i(floor(f)); let t = f - floor(f); var a = vec4f(0.0); var g = vec3f(0.0); var r = vec4f(0.0); var W = 1e-5; let rs = vec2i(textureDimensions(tRefl));
  for (var i = 0; i < 4; i++) { let o = vec2i(i & 1, i >> 1u); let q = clamp(b + o, vec2i(0), sz - 1); let s = textureLoad(tAO, q, 0); let k = (mix(1.0 - t.x, t.x, f32(o.x)) * mix(1.0 - t.y, t.y, f32(o.y)) + 0.03) * (exp(-abs(s.w - z) / (0.015 * z + 0.01)) + 1e-4); a += vec4f(octDec(s.xy), s.z) * k; g += textureLoad(tSS, min(q, vec2i(textureDimensions(tSS)) - 1), 0).rgb * k; if (rs.x > 1) { r += textureLoad(tRefl, q, 0) * k; } W += k; }
  a /= W; r /= W; if (r.a > 0.0) { r = vec4f(r.rgb / r.a, r.a); } return Half(normalize(a.xyz + n * 0.02), a.w, g / W, r);
}
/** pictures of single leaves are a purer green than any street tree: dust, wax and veins grey it. Blossom (red, violet, yellow) keeps its colour */
fn leafTone(a: vec3f) -> vec3f { return mix(a, mix(vec3f(lum(a)), a, 0.56), sat((a.g - max(a.r, a.b)) / max(a.g, 1e-4) * 4.0)); }
/** ground as bright as in photographs of the same streets: worn asphalt reflects 11-18 % (a sixth of its road paint), trodden concrete about 30 %. Paint keeps its white. kind = sky byte of shading id 13:
 *  254 roadway, 253 paving. By night as it was: the wet night was matched with the brighter ground */
fn groundTone(a: vec3f, kind: u32) -> vec3f {
  let l = lum(a); var k = 1.0; if (kind == 254u) { k = mix(mix(0.62, 0.44, smoothstep(0.20, 0.42, l)), 1.0, smoothstep(0.36, 0.72, max(a.r, a.g))); } else if (kind == 253u) { k = mix(0.84, 0.46, smoothstep(0.26, 0.62, l)); }
  return a * mix(k, 1.0, F.misc.z);
}
@fragment fn fs(i: FSQ) -> @location(0) vec4f {
  let q = vec2i(i.pos.xy); let d = textureLoad(gD, q, 0); let em = textureLoad(gE, q, 0); if (d <= 0.0) { return vec4f(em.rgb, 1.0); }
  let A = textureLoad(gA, q, 0); let N = textureLoad(gN, q, 0); let M = textureLoad(gM, q, 0); let rel = relFromDepth(i.uv, d); let z = linDepth(d);
  var x: Px; x.p = rel; x.n = octDec(N.xy); x.v = -normalize(rel); x.alb = A.rgb; x.rough = N.z; x.metal = M.r; x.shade = unpackShade(M.g); x.p1 = M.b; x.sky = M.a; x.nv = max(dot(x.n, x.v), 0.02);
  if (x.shade == 13u) { x.alb = groundTone(x.alb, u32(M.a * 255.0 + 0.5)); } else if (x.shade == 0u && x.n.y > 0.8 && M.a > 0.5) { x.alb = mix(x.alb, groundTone(x.alb, 253u), smoothstep(0.80, 0.92, x.n.y) * smoothstep(0.5, 0.9, M.a) * (1.0 - x.metal)); } // park paths and steps are models, not ground
  x.f0 = mix(vec3f(select(0.04, 0.04 * (1.0 - x.p1), x.shade == 5u)), x.alb, x.metal);
  let H = halfRes(i.pos.xy, z, x.n); let b = blue(i.pos.xy); let foliage = x.shade == 1u; if (foliage) { x.alb = leafTone(x.alb); } var cr = 1.0;
#if CONTACT
  if (z < 80.0 && !foliage && x.shade != 3u && x.shade != 6u) { cr = mix(crease(q, i.uv, x.n, z, b.w), 1.0, select(0.0, 0.6, x.shade == 2u)); }
#endif
  let mouth = x.shade == 2u && x.p1 > 0.95; let ao = select(A.a * H.ao * cr, max(A.a * H.ao * cr, 0.60), mouth); x.ao = ao; /* wet flesh hands the light on: an open mouth is dark red, not a black hole */ if (!foliage && x.shade != 3u) { x.cone = vec4f(H.bent, min(1.0, 1.4 * sqrt(sat(1.0 - H.ao)))); } // cosine-weighted share of an open cone = sin²; 1.4: the pass sees 1-2 m, a car hides more
  var c = vec3f(0.0); let nl = dot(x.n, F.sunDir.xyz);
  if (F.sunLux.g > 0.0 && (nl > -0.05 || foliage || x.shade == 2u || x.shade == 3u || x.shade == 9u)) { var s = sunShadow(rel + F.sunDir.xyz * select(0.0, 0.03, x.shade == 3u), x.n, b.x); /* locks of hair do not cut hard shadows into each other (actors) */ if (s > 0.0) { s *= cloudShadow(rel + F.cam.xyz);
#if CONTACT
    if (z < select(60.0, 26.0, foliage) && x.shade != 3u) { let k = contact(rel, x.n, b.y, z); s *= select(k, mix(1.0, k, 0.75 * (1.0 - smoothstep(16.0, 26.0, z))), foliage); }
#endif
    if (foliage) { s *= smoothstep(0.10, 0.95, A.a); } /* leaves deep in the crown: finer shade than the shadow map holds */ if (x.shade == 0u || x.shade >= 4u) { s *= smoothstep(0.0, 0.07, nl); } // micro relief shades itself at grazing light
    var E = F.sunLux.rgb * s; if (x.shade == 2u) { E = F.sunLux.rgb * vec3f(pow(s, 0.62), pow(s, 0.90), s); /* edges of shadows on skin bleed red */ } c += shade(x, F.sunDir.xyz, E, 0.0022); } }
  c += localLightsN(x, i.uv, z, b.z) * mix(1.0, cr, 0.6); // most lamps have no map fine enough for a sole or a tyre
  // ambient: diffuse from the volumes in the least occluded direction, plus bounce between things on screen
  let hair = x.shade == 3u; let R = reflect(-x.v, x.n); let Rd = normalize(mix(R, x.n, sq(x.rough) * 0.5)); let bn = normalize(mix(x.n, H.bent, 0.65)); let am = ambientDir(rel, bn, Rd, x.n); let kd = x.alb * (1.0 - x.metal);
  let mb = max(vec3f(ao), ((ao * (2.0404 * kd - 0.3324) - 4.7951 * kd + 0.6417) * ao + 2.7552 * kd + 0.6903) * ao); if (foliage) { c += kd / PI * leafLight(rel, bn, A.a, through(x.alb)) * x.sky * (0.35 + 0.65 * H.ao) * A.a * A.a; } else if (x.shade != 6u) { c += kd / PI * am.e * x.sky * mb * select(1.0, 0.55 + 1.10 * x.p1, hair); }
  // specular: traced reflections, else sky cube where the sky is visible and the volume where it is not
  let ab = envBrdf(x.rough, select(x.nv, max(x.nv, 0.55), hair)); /* a card of hair seen edge-on is still a bundle of round strands, not a mirror */ let so = sat(pow(x.nv + ao, exp2(-16.0 * x.rough - 1.0)) - 1.0 + ao); let ivis = smoothstep(0.1, 0.75, am.vis); let rk = sq(x.rough); let room = em.rgb * (1.0 - em.a) / (max(x.alb * (1.0 - x.metal * 0.6) * A.a, vec3f(0.006)) * max(EX.cur, 1e-9)) * (1.0 - x.sky) * 0.85; // mean radiance in a room, from its baked light at this spot
  let sharp = textureSampleLevel(tEnv, sLinC, Rd, x.rough * 5.0).rgb * 1000.0; var env = (mix(mix(am.r * 0.8, sharp, ivis), am.r, rk * 0.7) * x.sky + room) * so; if (foliage) { env = mix(env, sharp * x.sky, openness(rel + F.cam.xyz) * A.a * (0.30 + 0.60 * H.ao) * smoothstep(-0.1, 0.5, Rd.y)); } // the waxy side of the outer leaves mirrors the open sky, the volume only knows the dark cloud
  let conf = H.refl.a * smoothstep(0.6, 0.45, select(x.rough, 0.05, x.shade == 5u)); let mir = H.refl.rgb / max(EX.cur, 1e-9);
  if (x.shade == 6u) { c += mix(env, mir, conf) * (0.045 + 0.955 * pow(1.0 - x.nv, 5.0)); }
  else if (x.shade == 5u) { let fc = (0.04 + 0.96 * pow(1.0 - x.nv, 5.0)) * x.p1; let ce = mix((mix(am.r, textureSampleLevel(tEnv, sLinC, R, 0.3).rgb * 1000.0, ivis) * x.sky + room) * so, mir, conf); c = (c + env * (x.f0 * ab.x + ab.y * sat(50.0 * x.f0.g))) * (1.0 - fc) + ce * fc; }
  else { let f0 = select(x.f0, vec3f(0.03), foliage); c += mix(env, mir, conf) * (f0 * ab.x + ab.y) * select(select(select(1.0, 0.25, x.shade == 9u), 0.35, x.shade == 4u), mix(0.42, 0.80, (1.0 - smoothstep(0.38, 0.55, x.rough))), x.shade == 11u) * select(select(1.0, select(0.60 * sat(A.a * 1.8), 0.10, mouth), x.shade == 2u), 0.10 + 0.25 * x.p1, hair); }
  let baked = em.rgb * mix(H.ao * cr, 1.0, em.a); return vec4f(min(c * EX.cur + baked + kd * H.gi * cr, vec3f(30000.0)), 1.0);
}
