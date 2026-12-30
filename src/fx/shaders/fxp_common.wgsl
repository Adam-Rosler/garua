// Shared by all particle shaders. Layouts mirror src/fx/particles.ts (PART, LAYER_F, CMD_F, SIMU).
struct Part { pos: vec3f, age: f32, vel: vec3f, life: f32, size: f32, rot: f32, spin: u32, layer: u32, color: u32, env: u32, floorY: f32, seed: u32 } // spin: f32 bits (rad/s) or packed axis; layer: 0-9 id, 10 settled, 16-31 opacity unorm; env: sky day lamp free
struct Layer { cls: u32, tex: u32, flags: u32, mesh: u32, life: vec2f, size: vec2f, speed: vec2f, cone: f32, inherit: f32, grow: vec4f, dyn: vec4f, tur: vec4f, fade: vec4f, col0: vec4f, col1: vec4f, heat: vec4f, flip: vec4f, spin: vec4f, look: vec4f, surf: vec4f }
struct Flip { page: u32, cols: u32, frames: u32, rect0: u32, org: vec2f, cell: vec2f, gain: f32, heat: f32, mv: f32, dur: f32, lod: f32 } // lod: smallest mip that is loaded
struct SimU { dt: f32, time: f32, frame: u32, grid: f32, base: vec4u, cap: vec4u, tail: vec4u, cnt: vec4u, visBase: vec4u, visCap: vec4u, wind: vec4f, misc: vec4f, org0: vec4f, org1: vec4f, org2: vec4f }
const FL_DEPTH = 1u; const FL_FLOOR = 2u; const FL_FLAT = 4u; const FL_UPRIGHT = 8u; const FL_ALIGN = 16u; const FL_RING = 32u; const FL_KILL = 64u; const FL_LOOP = 128u; const FL_FLUTTER = 256u; const FL_LIT = 512u; const FL_WATER = 1024u; const FL_GROUND = 2048u; const FL_HAZE = 4096u; const FL_SHELL = 8192u; const FL_CLUMP = 16384u; const FL_LINE = 32768u; const FL_JET = 65536u; const FL_VEL = 131072u; const FL_SHARP = 262144u; const FL_THIN = 524288u;
const P_SETTLED = 1024u;
fn h11(n: u32) -> f32 { var x = n * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return f32(((x >> 22u) ^ x) >> 8u) / 16777216.0; }
fn hs(seed: u32, k: u32) -> f32 { return h11(seed ^ (k * 2654435769u)); }
fn hdir(seed: u32, k: u32) -> vec3f { let z = hs(seed, k) * 2.0 - 1.0; let a = hs(seed, k + 1u) * TAU; let r = sqrt(max(0.0, 1.0 - z * z)); return vec3f(cos(a) * r, z, sin(a) * r); }
fn e5pack(c0: vec3f) -> u32 { let c = clamp(c0, vec3f(0.0), vec3f(65000.0)); let m = max(c.r, max(c.g, c.b)); var e = clamp(floor(log2(max(m, 1e-9))) + 16.0, 0.0, 31.0); if (floor(m / exp2(e - 24.0) + 0.5) > 511.0) { e += 1.0; } let v = vec3u(min(c / exp2(e - 24.0) + 0.5, vec3f(511.0))); return v.r | (v.g << 9u) | (v.b << 18u) | (u32(e) << 27u); }
fn e5un(v: u32) -> vec3f { return vec3f(f32(v & 511u), f32((v >> 9u) & 511u), f32((v >> 18u) & 511u)) * exp2(f32(v >> 27u) - 24.0); }
fn qaxis(a: vec3f, t: f32) -> vec4f { return vec4f(a * sin(t * 0.5), cos(t * 0.5)); }
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
fn qmul(a: vec4f, b: vec4f) -> vec4f { return vec4f(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
/** sprite axes in world space: x right, y up (texture directions), z towards the viewer */
fn sprAxes(p: Part, fl: u32, rel: vec3f) -> mat3x3f { let n = -normalize(rel); let m = select(-1.0, 1.0, (p.seed & 1u) == 0u);
  if ((fl & FL_UPRIGHT) != 0u) { var a = octDec(unpack2x16unorm(p.spin)); let an = dot(a, n); if (abs(an) > 0.72) { a = normalize((a - n * an) + F.camU.xyz * 1e-3) * 0.694 + n * 0.72 * sign(an); } let r = normalize(cross(a, n) + vec3f(1e-4, 0.0, 0.0)); return mat3x3f(r * m, a, cross(r, a)); }
  if ((fl & FL_ALIGN) != 0u) { var a = octDec(unpack2x16unorm(p.spin)); let an = dot(a, n); if (abs(an) > 0.8) { a = normalize((a - n * an) + F.camR.xyz * 1e-3) * 0.6 + n * 0.8 * sign(an); } let u = normalize(cross(n, a) + vec3f(0.0, 1e-4, 0.0)); return mat3x3f(a, u * m, cross(a, u)); }
  let r0 = normalize(cross(F.camU.xyz, n)); let u0 = cross(n, r0); let c = cos(p.rot); let s = sin(p.rot); return mat3x3f((r0 * c + u0 * s) * m, u0 * c - r0 * s, n); }
/** jets are invisible from the front: only round puffs remain */
fn jetFade(p: Part, fl: u32, rel: vec3f) -> f32 { if ((fl & FL_JET) == 0u) { return 1.0; } return 1.0 - smoothstep(0.70, 0.93, abs(dot(octDec(unpack2x16unorm(p.spin)), normalize(rel)))); }
/** current size (metres) */
fn curSize(p: Part, g: vec4f) -> f32 { let t = sat(p.age / p.life); return p.size * mix(1.0, g.x, 1.0 - pow(1.0 - t, g.y)); }
/** opacity envelope */
fn envl(p: Part, f: vec4f) -> f32 { let t = p.age / p.life; let a = select(sat(t / max(f.x, 1e-5)), 1.0, f.x <= 0.0); let b = sat((1.0 - t) / max(1.0 - f.y, 1e-5)); return a * a * (3.0 - 2.0 * a) * b * b * (3.0 - 2.0 * b) * f32(p.layer >> 16u) / 65535.0; }
/** flipbook position: frame a, frame b, blend */
fn flipPos(p: Part, L: vec4f, fl: u32, f: Flip) -> vec3f { let r = hs(p.seed, 77u); if ((fl & FL_LOOP) != 0u) { let x = fract(L.x + r * L.y + p.age * L.z / f.dur) * f32(f.frames); let a = floor(x); return vec3f(a, f32((u32(a) + 1u) % f.frames), x - a); } let x = clamp((L.x + r * L.y + pow(sat(p.age / p.life), L.w) * L.z), 0.0, 1.0) * (f32(f.frames) - 1.001); let a = floor(x); return vec3f(a, a + 1.0, x - a); }
/** reflectance of the cloud a sprite belongs to: soot .05, dust .5, water .95 */
fn cloudAlb(p: Part, a: vec4f, b: vec4f) -> f32 { let c = unpack4x8unorm(p.color); return sat(dot(c.rgb * c.rgb * mix(a.rgb, b.rgb, sat(p.age / p.life / max(b.w, 1e-3))), vec3f(0.30, 0.55, 0.15))); }
/** lit clouds and drops roll off like film from `a` towards a + b (display white is about 1): spray against the sun keeps its folds instead of being a white hole. c premultiplied by al */
fn roll(c: vec3f, al: f32, a: f32, b: f32) -> vec3f { let m = max(c.r, max(c.g, c.b)) / max(al, 1e-3); if (m <= a) { return c; } return c * ((a + b * (1.0 - exp((a - m) / b))) / m); }
/** exposure for things that glow. By day the real one; in the dark a photographer exposes for the flames, not for the street: the gain of the camera counts only logarithmically, so fire keeps its colour and its tongues */
fn hotEx() -> f32 { let r = EX.cur * 25000.0; return select(r, 1.0 + 0.62 * log(max(r, 1.0)), r > 1.0) / 25000.0; }
fn fireCol(h0: f32) -> vec3f { let h = max(h0, 0.0); return vec3f(h, 0.42 * pow(h, 1.20), 0.09 * pow(h, 1.95)); }
