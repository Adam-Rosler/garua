// Where the sea touches the land: sheet of water running up the beach, its line of foam, the sheen it leaves, damp sand, wet rocks and piers. Edits albedo and normal/roughness of the G-buffer (premultiplied).
#include "frame.wgsl"
#include "gout.wgsl"
#include "atmo_sea.wgsl"
@group(2) @binding(0) var gD: texture_depth_2d;
@group(2) @binding(1) var gM: texture_2d<f32>;
struct O { @location(0) a: vec4f, @location(1) n: vec4f }
fn relAt(q: vec2i) -> vec3f { return relFromDepth((vec2f(q) + 0.5) * F.res.zw, textureLoad(gD, clamp(q, vec2i(0), vec2i(F.res.xy) - 1), 0)); }
/** step to the neighbour pixel on the same surface */
fn stepTo(c: vec3f, a: vec3f, b: vec3f) -> vec3f { let u = a - c; let v = c - b; return select(u, v, dot(v, v) < dot(u, u)); }
fn foamTex(u: vec2f, dx: vec2f, dy: vec2f) -> vec4f { return textureSampleGrad(tFoamT, sAni, u, dx, dy); }
fn cover(r: f32, a: f32) -> f32 { return smoothstep(1.0 - a - 0.10, 1.0 - a + 0.10, r) * smoothstep(0.0, 0.10, a); }
@fragment fn fs(i: FSQ) -> O {
  let q = vec2i(i.pos.xy); let z = textureLoad(gD, q, 0); if (z <= 0.0) { discard; }
  let rel = relFromDepth(i.uv, z); let p = rel.xz + F.cam.xz; let y0 = rel.y + F.cam.y - A.sea.x; if (y0 < -0.7 || y0 > 4.2 || inGrid(p) <= 0.0) { discard; }
  let C = textureSampleLevel(tFC, sLinC, ((p - S.grid.xy) * S.grid.z + 0.5) / S.grid2.xy, 0.0); if (C.g > 0.105) { discard; } if ((unpackFlags(textureLoad(gM, q, 0).g) & GF_MOVING) != 0u) { discard; }
  let ex = stepTo(rel, relAt(q + vec2i(1, 0)), relAt(q - vec2i(1, 0))); let ey = stepTo(rel, relAt(q + vec2i(0, 1)), relAt(q - vec2i(0, 1))); var gn = normalize(cross(ex, ey)); if (dot(gn, rel) > 0.0) { gn = -gn; } let dx = ex.xz; let dy = ey.xz;
  let w = swellAt(p, 0.0); let a = sinceCrest(w); let n = lastCrest(w); let flat_ = smoothstep(0.55, 0.85, gn.y); let ft = foamTex(p / 2.1, dx / 2.1, dy / 2.1); let y = y0 + (ft.a - 0.5) * 0.045 + (textureSampleLevel(tGrime, sLinR, p / 17.0, 0.0).g - 0.5) * 0.10;
  // ---- when was this spot under water last?
  var age = 400.0; var R1 = 0.0; for (var k = 0; k < 4; k++) { let R = runupOf(n - k, w.q, w.K); if (k == 0) { R1 = R; } if (y < R) { let x = 0.5 + 0.5 * sqrt(1.0 - max(y, 0.0) / R); let t = a + f32(k) * T0 - TSW * pow(x, 1.389); if (t > 0.0) { age = min(age, t); } } }
  let E = swashEdge(a, R1); let d = E - y; let sheet = smoothstep(0.0, 0.012, d) * flat_; let film = max(sheet, exp(-age / 4.5) * flat_); let Rm = (0.30 + 0.42 * S.time.w * 1.25 * w.K); let damp = smoothstep(Rm * 1.35, Rm * 0.75, y);
  // ---- rocks, walls, piers: wet as high as the sea splashes
  let hard = max(1.0 - flat_, C.r); let reach = (0.55 + 1.1 * S.time.w * w.K) * (0.7 + 0.6 * textureSampleLevel(tGrime, sLinR, vec2f(p.x + p.y, y0 * 0.7) / 9.0, 0.0).b); let splash = smoothstep(reach, reach * 0.55, y0) * hard; let wet = max(damp * flat_, splash); if (max(wet, film) < 0.004) { discard; }
  // ---- foam: thick line at the edge while it runs up, thin lace inside, a line of bubbles left at the highest point
  let peb = C.b; let g = (fldB(p + vec2f(6.0, 0.0)).y - fldB(p - vec2f(6.0, 0.0)).y) / 12.0; let gz = (fldB(p + vec2f(0.0, 6.0)).y - fldB(p - vec2f(0.0, 6.0)).y) / 12.0; let slope = clamp(length(vec2f(g, gz)), 0.05, 0.35);
  let back = d / slope; let up = 1.0 - smoothstep(0.25, 0.55, a / TSW); let sd = vec2f(-w.d.y, w.d.x); let u = vec2f(w.q, back * 0.7) + vec2f(hc(n, 21), hc(n, 22)) * 64.0; let gu = vec2f(dot(dx, sd), dot(dx, w.d) * 0.7); let gv = vec2f(dot(dy, sd), dot(dy, w.d) * 0.7);
  let big = textureSampleLevel(tGrime, sLinR, u / 23.0, 0.0).g; let l1 = foamTex(u / 1.7, gu / 1.7, gv / 1.7); let l2 = foamTex(u / 5.3 + 0.4, gu / 5.3, gv / 5.3); let lead = exp(-max(back, 0.0) / mix(0.22, 0.75, up)) ; let af = sat(lead * mix(0.55, 1.15, up) + (0.16 + 0.50 * exp(-a / 3.5)) * (0.35 + 1.1 * big) * exp(-max(back, 0.0) / 14.0));
  var fo = cover(mix(l1.r, l2.r, 0.4), af) * sheet; let line = exp(-abs(y - R1 * 0.985) / 0.016) * smoothstep(0.40, 0.50, a / TSW) * exp(-max(a - 0.4 * TSW, 0.0) / 6.0) * flat_; fo = max(fo, cover(l1.r, line * 0.5) * 0.7); let run = splash * exp(-a / 3.0) * smoothstep(reach, 0.0, y0) * 0.55 * (1.0 - flat_ * 0.5); fo = max(fo, cover(foamTex(vec2f(p.x + p.y, y0 + a * 0.5) / 1.9, gu / 1.9, gv / 1.9).r, run));
  // ---- water carries sand and air bubbles: milky where it is deep
  let dep = max(d, 0.0) * 0.35; let turb = sheet * (1.0 - exp(-dep * mix(7.5, 5.2, peb))) * 0.78; let dark = mix(mix(0.44, 0.50, peb), 0.40, splash) * max(wet, film * 0.9); let fcol = vec3f(0.76, 0.78, 0.77) * (0.82 + 0.2 * l1.b); let tcol = mix(vec3f(0.135, 0.165, 0.140), vec3f(0.105, 0.148, 0.142), peb);
  var o: O; o.a = vec4f(mix(tcol * turb, fcol, fo), 1.0 - (1.0 - dark) * (1.0 - turb) * (1.0 - fo));
  let L3 = S.patchL.w; let rp = textureSampleGrad(tSlope, sAni, p / L3 + S.time.x * 0.03, 3, dx / L3, dy / L3).xy * (0.25 + 0.5 * up) + (vec2f(l1.a, l2.a) - 0.5) * 0.05; let bn = normalize(vec3f(g, 1.0, gz) + vec3f(rp.x, 0.0, rp.y) * sheet); let thin = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.05, dep), peb);
  let sm = film * thin; let al = max(sm * 0.95, wet * mix(0.32, 0.46, splash)); let rough = mix(mix(0.28, 0.045, sm), 0.72, fo); let on = mix(octEnc(gn), octEnc(bn), flat_); o.n = vec4f(on * al, rough * al, al); return o; }
