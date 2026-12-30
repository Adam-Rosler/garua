// Cloud model shared by the dome (volumetric and 2.5-D) and the shadow map. Needs frame.wgsl, atmo_struct.wgsl with A, tMap (weather map).
// Low deck: marine stratocumulus (map.r) or cumulus humilis (map.g) between A.cloud.y and + A.cloud.z; altocumulus 4.2 km (map.a); cirrus 9.5 km (map.b).
const LOWT = 34000.0; const ALTH = 4200.0; const CIRH = 9500.0; const SIG = 0.055; const EARTH = 6.36e6;
/** distance along a ray of slope mu to the shell dh metres above the eye (round earth, stable in f32) */
fn shell(mu: f32, dh: f32) -> f32 { let b = EARTH * mu; let c = 2.0 * EARTH * dh + dh * dh; return c / (b + sqrt(max(b * b + c, 0.0))); }
fn eq(f: f32, k: f32) -> f32 { return sat((f - 0.5) / sqrt(k * k + (1.0 - k) * (1.0 - k)) + 0.5); }
struct Low { c: f32, th: f32 } // presence 0..1 (0 none, 1 core), thickness share 0..1.1
/** cover of the low deck at a world position: open sky with cumulus inland and a bank far out at sea, or a closed deck */
fn lowCloud(p: vec2f, lod: f32) -> Low { let q = (p + A.cloudO.xy) / LOWT; let m = textureSampleLevel(tMap, sLinR, q, lod); let oc = A.cloud2.w; let k = A.cloud2.x * (1.0 - oc); var f = eq(mix(m.r, m.g, k), k); let m2 = textureSampleLevel(tMap, sLinR, q.yx * 3.37 + 0.21, lod + 1.7); f = f + ((m2.g - 0.5) * 0.22 + (m2.r - 0.5) * 0.10) * mix(1.0, 0.5, oc);
  let s = (p.x + 700.0) * 0.74 - (p.y - 1030.0) * 0.67; let cv = A.cloud.x + (1.0 - oc) * (0.20 * smoothstep(3000.0, 15000.0, s) + 0.24 * smoothstep(0.05, 0.30, A.cloud.x) * smoothstep(12000.0, 36000.0, -s) - 0.09 * smoothstep(5000.0, 1000.0, abs(s)) - 0.13 * smoothstep(0.20, 0.04, A.cloud.x) /* cloudless days: no lonely puffs */);
  let c = sat((f - (1.0 - cv)) / 0.52); let deck = 0.62 + 0.58 * (f - 0.5) + 0.10 * (m.g - 0.5); return Low(max(c, smoothstep(0.90, 1.0, cv) * (0.80 + 0.18 * smoothstep(1.0, 1.05, cv)) * oc), mix(pow(c, 0.62) * (0.55 + 0.55 * m.g), deck, oc)); }
/** optical depth of the low deck, straight up */
fn lowTau(l: Low) -> f32 { return SIG * A.cloud.w * A.cloud.z * l.th * smoothstep(0.0, 0.5, l.c) * 0.82; }
fn lowBase() -> f32 { return max(A.cloud.y, F.cam.y + 90.0); }
