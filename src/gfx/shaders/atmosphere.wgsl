// Physically based sky (after Hillaire 2020). distances in km, luminance per unit sun illuminance.
const RG = 6360.0; const RT = 6460.0; const SUNE = 125000.0;
const RAY = vec3f(5.9e-3, 13.5e-3, 32.0e-3); // Rayleigh scattering at sea level (1/km), a camera's colour separation (between the sRGB primaries and 680/550/440 nm); twin in world/env.ts
const MIE = vec3f(0.0569, 0.0625, 0.0725); // aerosol extinction (1/km) at sea level for F.fogCol.w = 1: vertical optical depth 0.10, mixed over the first 1.6 km. Amount and height are fitted to the sky and to the veil over Morro Solar in dated photographs
const OZO = vec3f(2.45e-3, 1.88e-3, 0.28e-3);
/** moonlight in the white balance of the night pictures (fitted to lamp-lit streets, warm lamps stay warm): there the moon and its path on the sea are silver, not the yellow that 4100 K would give; twin in world/env.ts */
const MOONC = vec3f(0.86, 1.0, 1.32);
struct Med { sR: vec3f, sM: vec3f, ext: vec3f }
fn medium(h: f32) -> Med { let k = max(F.fogCol.w, 0.2); let r = exp(-h / 8.0); let m = exp(-h / 1.6) * k; let o = max(0.0, 1.0 - abs(h - 25.0) / 15.0); var x: Med; x.sR = RAY * r; x.sM = MIE * (0.93 * m); x.ext = x.sR + MIE * m + OZO * o; return x; }
fn raySphere(r: f32, mu: f32, R: f32) -> f32 { let d = r * r * (mu * mu - 1.0) + R * R; if (d < 0.0) { return -1.0; } let s = sqrt(d); let a = -r * mu - s; let b = -r * mu + s; if (a > 0.0) { return a; } return b; }
fn transUV(r: f32, mu: f32) -> vec2f { let H = sqrt(RT * RT - RG * RG); let rho = sqrt(max(0.0, r * r - RG * RG)); let d = max(0.0, -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + RT * RT))); let dmin = RT - r; let dmax = rho + H; return vec2f((d - dmin) / (dmax - dmin), rho / H); }
// Sky-view LUT 192×144: rows 0..95 = light of the sun, rows 96..143 = light of the moon. x = sqrt(azimuth distance / π), y = sqrt(elevation / 90°), upper hemisphere only.
fn skyAz(v: vec3f, sun: vec3f) -> f32 { let s = normalize(sun.xz + vec2f(1e-5, 0.0)); let h = v.xz / max(length(v.xz), 1e-5); return sqrt(acos(clamp(dot(h, s), -1.0, 1.0)) / PI); }
fn skyEl(v: vec3f) -> f32 { return sqrt(asin(clamp(v.y, 0.0, 1.0)) / (PI * 0.5)); }
fn skyUV(v: vec3f, sun: vec3f) -> vec2f { return vec2f((skyAz(v, sun) * 191.0 + 0.5) / 192.0, (skyEl(v) * 95.0 + 0.5) / 144.0); }
fn skyUVm(v: vec3f, moon: vec3f) -> vec2f { return vec2f((skyAz(v, moon) * 191.0 + 0.5) / 192.0, (96.5 + skyEl(v) * 47.0) / 144.0); }
/** light dome of the city in cloudless air (nits): some 40 mcd/m² overhead on a hazy summer night, ten times that low over the houses, little over the sea. In proportion to the lit streets of the game it is what photographs of the same streets show; it grows with the aerosol that scatters the light back */
fn cityGlow(v: vec3f) -> vec3f { if (F.misc.w <= 0.0) { return vec3f(0.0); } let h = v.xz / max(length(v.xz), 1e-4); let t = 0.5 + 0.5 * dot(h, vec2f(0.74, -0.67)); return F.lampCol.rgb * vec3f(0.93, 1.0, 1.20) /* clean air sends the blue share back better */ * F.skyLux.w * (0.5 + 0.42 * min(F.fogCol.w, 5.0)) * (0.185 * exp(-max(v.y, 0.0) * 5.0) * mix(0.07, 1.0, t * t) + 0.022 * mix(0.45, 1.0, t)); }
/** share of it that comes from the air below h metres */
fn glowShare(h: f32) -> f32 { return 0.8 * (1.0 - exp(-h / 1600.0)) + 0.2 * (1.0 - exp(-h / 8000.0)); }
