// Optics shared by the sea, pools and the view from below: foam, reflection, glitter, water as a medium. Needs frame, brdf, lights, atmo_air, atmo_fog, atmo_sea; group 3 = scene inputs.
// SEA16 = adapters with 16 textures per stage: the fragment stage has only the slope and foam textures of the sea, no light nets, ripples, whitecaps.
@group(3) @binding(0) var tScene: texture_2d<f32>;   // lit scene without haze, pre-exposed
@group(3) @binding(1) var tDepthC: texture_2d<f32>;  // copy of the depth buffer
@group(3) @binding(2) var tDome: texture_2d<f32>;
#include "atmo_skyread.wgsl"
fn erfA(x: f32) -> f32 { let t = 1.0 / (1.0 + 0.47047 * x); return 1.0 - (0.3480242 * t - 0.0958798 * t * t + 0.7478556 * t * t * t) * exp(-x * x); }
/** lace of foam covering the share a of the surface: x coverage, y thickness (0 film of bubbles … 1 dense). scale = metres per repeat. Preserves cellular texture further offshore with a coarser rotated octave before fading smoothly to mean coverage */
fn lace(p: vec2f, a: f32, scale: f32, dx: vec2f, dy: vec2f) -> vec2f { if (a <= 0.004) { return vec2f(0.0); } let r = textureSampleGrad(tFoamT, sAni, p / scale, dx / scale, dy / scale).r; let ax = length(dx); let ay = length(dy); let mj = max(ax, ay) / scale; let px = max(min(ax, ay) / scale, mj / 16.0) * 512.0; let w = mix(0.07, 0.42, sat(log2(max(px / 3.0, 1.0)) / 5.0)); let nearL = vec2f(smoothstep(1.0 - a - w, 1.0 - a + w, r), sat((r - 1.0 + a + 0.05) / max(a, 0.22))); let sc2 = scale * 3.4; let R = mat2x2f(0.829, -0.559, 0.559, 0.829); let r2 = textureSampleGrad(tFoamT, sAni, (R * p) / sc2 + 0.31, (R * dx) / sc2, (R * dy) / sc2).r; let midL = vec2f(smoothstep(1.0 - a - 0.22, 1.0 - a + 0.22, r2), sat((r2 - 1.0 + a + 0.08) / max(a, 0.28)) * 0.75); let farL = vec2f(a * 0.80, 0.42); let l1 = mix(nearL, midL, smoothstep(0.18, 0.52, mj)); return mix(l1, farL, smoothstep(0.55, 1.35, mj)) * vec2f(smoothstep(0.0, 0.10, a), 1.0); }
/** the denser of two foams */
fn over2(a: vec2f, b: vec2f) -> vec2f { return select(a, b, b.x > a.x); }
/** screen-space reflection of the shore, piers, boats. rgb pre-exposed, a = confidence */
fn ssr(rel: vec3f, R: vec3f, j: f32) -> vec4f { var t = 0.25 + length(rel) * 0.004; var pt = 0.0; let N = select(14, 26, S.n.z >= 2); let g = pow(260.0 / t, 1.0 / f32(N)); t *= mix(1.0, g, j); for (var i = 0; i < N; i++) { let q = rel + R * t; let c = F.viewProj * vec4f(q, 1.0); if (c.w <= 0.05) { return vec4f(0.0); } let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5; if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(0.0); } let z = linDepth(textureLoad(tDepthC, vec2i(uv * F.res.xy), 0).r); let dz = c.w - z; if (dz > 0.0 && dz < (t - pt) * 1.3 + 0.6) { var a = pt; var b = t; for (var k = 0; k < 4; k++) { let m = (a + b) * 0.5; let cm = F.viewProj * vec4f(rel + R * m, 1.0); let um = cm.xy / cm.w * vec2f(0.5, -0.5) + 0.5; let zm = linDepth(textureLoad(tDepthC, vec2i(um * F.res.xy), 0).r); if (cm.w > zm) { b = m; } else { a = m; } } let ch = F.viewProj * vec4f(rel + R * b, 1.0); let uh = ch.xy / ch.w * vec2f(0.5, -0.5) + 0.5; let e = min(uh, 1.0 - uh); let zh = textureLoad(tDepthC, vec2i(uh * F.res.xy), 0).r; let wp = relFromDepth(uh, zh); if (wp.y + F.cam.y < A.sea.x + 0.05) { return vec4f(0.0); } return vec4f(textureSampleLevel(tScene, sLinC, uh, 0.0).rgb, sat(min(e.x * 14.0, e.y * 9.0))); } pt = t; t *= g; } return vec4f(0.0); }
/** what a Gaussian rough water surface shows a grazing eye: facets that lean towards it. n mean normal, sg rms slope per axis */
struct Facet { n: vec3f, nv: f32, nrm: f32 }
fn facet(n0: vec3f, v: vec3f, sg: f32) -> Facet { var n = n0; var nv = dot(n, v); if (nv < 0.015) { n = normalize(n + v * (0.02 - nv)); nv = max(dot(n, v), 0.015); } let tn = sqrt(max(0.0, 1.0 - nv * nv)) / nv; let st = sg * tn; let ia = 1.0 / max(st, 1e-3); let Phi = 0.5 + 0.5 * erfA(min(ia, 6.0) * 0.7071); let phi = 0.39894 * exp(-0.5 * min(ia * ia, 60.0)); let nrm = Phi + st * phi; let tilt = sg * st * Phi / nrm; let hv = v - n * nv; return Facet(normalize(n + hv / max(length(hv), 1e-4) * tilt), nv, nrm); }
fn fresnel(c: f32) -> f32 { return 0.0205 + 0.9795 * pow(1.0 - sat(c), 5.0); }
/** sun or moon mirrored by all facets inside the pixel: dual-lobe (broad wave sheen + crisp capillary sparkle) with mild wind anisotropy. Es = illuminance (lux), mss = mean square slope inside the pixel */
fn glitter(n: vec3f, v: vec3f, L: vec3f, Es: vec3f, mss: f32, f: Facet) -> vec3f { if (Es.g <= 0.0 || L.y <= 0.0) { return vec3f(0.0); } let H = normalize(v + L); let ds = -H.xz / max(H.y, 0.05) + n.xz / max(n.y, 0.05); let wd = normalize(S.wind.xy + vec2f(1e-5, 0.0)); let wc = vec2f(-wd.y, wd.x); let du = dot(ds, wd) * 0.90; let dv = dot(ds, wc) * 1.11; let d2 = du * du + dv * dv; let mWide = mss + 0.00009; let mCore = mss * 0.28 + 0.000032; let P = 0.66 * exp(-d2 / mWide) / (PI * mWide) + 0.34 * exp(-d2 / mCore) / (PI * mCore); let hy2 = H.y * H.y; return Es * fresnel(dot(v, H)) * P / (4.0 * hy2 * hy2 * max(f.nv * f.nrm, 0.02)); }
/** rings of falling drops: slope of the surface at p (m), t seconds, amount 0..1 = share of the cells that are hit. Every drop has its own place and moment */
fn rainRings(p: vec2f, t: f32, amount: f32) -> vec2f { var o = vec2f(0.0); for (var k = 0; k < 3; k++) { let f = f32(k); let cs = 0.34 / (1.0 + 0.5 * f); let q = p / cs + f * 7.7; let c = floor(q); let clock = t * (0.9 + 0.35 * f) + hash22(c + f * 31.0).x * 17.0; let n = floor(clock); let ph = clock - n; let h = hash22(c + vec2f(n * 1.7, n * 3.1) + f * 13.0); if (fract(h.x * 91.7 + h.y * 37.3) > amount) { continue; } let d = q - (c + 0.28 + 0.44 * h); let r = length(d); let R = ph * 0.52; let w = (r - R) * 11.0; o += d / max(r, 1e-3) * sin(w * 4.0) * exp(-w * w) * sq(1.0 - ph) * smoothstep(0.0, 0.06, ph) * smoothstep(0.72, 0.5, r); } return o; }
/** light pattern on things under water, mean 1. p world position, dep = depth below the surface */
#if SEA16
fn caustic(p: vec3f, dep: f32, L: vec3f) -> f32 { return 1.0; }
#else
fn caustic(p: vec3f, dep: f32, L: vec3f) -> f32 { let q = p.xz + L.xz / max(L.y, 0.25) * dep * 0.72; let l = S.view.z * 10.0; let i = i32(floor(l)); let lod = 1.0 + log2(1.0 + dep * 0.9); let a = textureSampleLevel(tCaus, sLinR, q / 2.4, (i % 64 + 64) % 64, lod).r; let b = textureSampleLevel(tCaus, sLinR, q / 2.4, ((i + 1) % 64 + 64) % 64, lod).r; let c = mix(a, b, fract(l)); return c * c * 6.0; }
#endif
/** absorption (1/m) and colour of the sea near the coast. turb 1 = murky at the beach, 0 = clear offshore */
fn seaK(turb: f32) -> vec3f { return mix(vec3f(0.49, 0.16, 0.20), vec3f(1.06, 0.58, 0.80), turb); }
/** x murkiness, y nearness of the coast, z plumes of fresh and murky water */
fn placeBy(p: vec2f, shore: f32) -> vec3f { let sd = mix(max(offshoreDist(p), 0.0), shore * 1020.0, inGrid(p)); let q = p - S.drift.zw * 0.6; let p1 = textureSampleLevel(tGrime, sLinR, q / 640.0, 0.0).r; let p2 = textureSampleLevel(tGrime, sLinR, (mat2x2f(0.79, 0.61, -0.61, 0.79) * q) / 210.0 + 0.43, 0.0).g; let plume = sat(p1 * 0.62 + p2 * 0.52 - 0.10); return vec3f(exp(-sd / 155.0), exp(-sd / (520.0 + 950.0 * plume)), plume); }
#if SEA16
fn seaPlace(p: vec2f) -> vec3f { return placeBy(p, max(offshoreDist(p), 0.0) / 1020.0); }
fn ripF(p: vec2f) -> vec4f { return vec4f(0.0); }
#else
fn seaPlace(p: vec2f) -> vec3f { return placeBy(p, textureSampleLevel(tFC, sLinC, ((p - S.grid.xy) * S.grid.z + 0.5) / S.grid2.xy, 0.0).g); }
fn ripF(p: vec2f) -> vec4f { return ripAt(p); }
#endif
/** share of the light that comes back out of deep water */
fn seaTint(coast: f32, turb: f32, plume: f32) -> vec3f { return mix(S.tint0.rgb, S.tint1.rgb, coast) + S.tint2.rgb * turb * (0.4 + plume); }
/** seen from inside the water: scene colour col (nits) at rel through the water. E = light entering the surface (sun, sky), top = depth of the eye below the surface */
fn waterFog(rel: vec3f, col: vec3f, K: vec3f, tint: vec3f, Es: vec3f, Ek: vec3f, top: f32, L: vec3f, jit: f32) -> vec3f { let d = length(rel); let v = rel / max(d, 1e-3); let Tw = exp(-K * 0.62 * min(d, 400.0)); let up = 0.5 + 0.5 * v.y; let dn = exp(-K * 0.42 * max(top, 0.0));
  // shafts: the pattern of the surface drawn through the water
  var sh = 0.0; let reach = min(d, 9.0); for (var i = 0; i < 6; i++) { let t = reach * (f32(i) + jit) / 6.0; let q = v * t + F.cam.xyz; sh += caustic(q, max(top - v.y * t, 0.3) + 1.2, L); } sh = mix(1.0, sh / 6.0, 0.55 * exp(-reach * 0.05)); let Lr = normalize(vec3f(L.x * 0.75, max(L.y, 0.2) + 0.35, L.z * 0.75)); let fw = pow(sat(dot(v, Lr)), 6.0);
  let src = tint * 0.55 / PI * dn * ((Es * L.y * sh + Ek) * mix(0.8, 5.5, up * up) + Es * fw * 6.0 * sh); return col * Tw + src * (1.0 - Tw); }
