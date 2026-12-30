"""Volumetric renderer for the simulated clouds: 6-way light maps by path tracing (multiple scattering, HG phase), opacity, black-body heat and motion.
Camera: orthographic, looking along −Z, image right = +X, up = +Y.  Output per frame, float arrays HxWx12:
 0..5  π·radiance per unit irradiance for light arriving from +X, −X, +Y, −Y, −Z (behind the cloud), +Z (from the camera side); 6 opacity; 7 heat (integrated emission); 8,9 mean velocity m/s (x right, y up); 10 mean depth (metres towards the camera from the volume centre); 11 free
Values are premultiplied by nothing: light maps are the radiance the viewer sees, i.e. already weighted by opacity."""
import numpy as np
from gpu import Kernel; from fluid import COMMON
F1 = 'r32float'; F4 = 'rgba32float'
class SixWay:
    def __init__(s, g, n, dx, sigma='s.x * 6.0', emit='0.0', blur=.16):
        s.g = g; s.n = tuple(n); s.dx = dx; s.blur = blur; s.sig = g.tex(n, F1); s.T = [g.tex(n, F1) for _ in range(7)]; m = max(n); s.st = [g.buf(m * m * 4) for _ in range(2)]; s.em = g.tex(n, F1); s.mb = g.buf(16)
        s.kSig = Kernel(g, 'sigma', '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { if (any(g >= vec3u(U.n.xyz))) { return; } let s = textureLoad(S, g, 0); let x = (vec3f(g) + 0.5 - vec3f(U.n.x * 0.5, 0.0, U.n.z * 0.5)) * U.dx; let e = min(vec3f(g), U.n.xyz - 1.0 - vec3f(g)); let edge = clamp(min(e.x, min(U.n.y - 1.0 - f32(g.y), e.z)) / 10.0, 0.0, 1.0); let sg = max(0.0, %s) * edge; textureStore(oS, g, vec4f(sg, 0.0, 0.0, 0.0)); textureStore(oE, g, vec4f(max(0.0, %s) * edge, 0.0, 0.0, 0.0)); atomicMax(&M[0], u32(sg * 1000.0)); }''' % (sigma, emit), ['S:t', 'oS:w=' + F1, 'oE:w=' + F1, 'M:sarray<atomic<u32>>'], ['n4', 'dx'], extra=COMMON)
        s.kSw = Kernel(g, 'sweep', '''
fn at(a: i32, b: i32, na: i32, nb: i32) -> f32 { if (a < 0 || b < 0 || a >= na || b >= nb) { return 1.0; } return A[a + b * na]; }
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let d = u32(U.dir); let ax = d / 2u; var sz = vec3i(U.n.xyz); var na = sz.y; var nb = sz.z; if (ax == 1u) { na = sz.x; nb = sz.z; } if (ax == 2u) { na = sz.x; nb = sz.y; } let a = i32(g.x); let b = i32(g.y); if (a >= na || b >= nb) { return; } let i = i32(U.i); var q = vec3i(i, a, b); if (ax == 1u) { q = vec3i(a, i, b); } if (ax == 2u) { q = vec3i(a, b, i); }
  var t = 1.0; if (U.first < 0.5) { let k = U.blur; t = at(a, b, na, nb); if (k > 0.0) { t = t * (1.0 - k) + k * 0.25 * (at(a - 1, b, na, nb) + at(a + 1, b, na, nb) + at(a, b - 1, na, nb) + at(a, b + 1, na, nb)); } } let e = exp(-0.5 * textureLoad(Sg, q, 0).x * U.dx); textureStore(oT, q, vec4f(t * e, 0.0, 0.0, 0.0)); B[a + b * na] = t * e * e; }''', ['Sg:t', 'A:r', 'B:s', 'oT:w=' + F1], ['n4', 'dir', 'i', 'first', 'blur', 'dx'], wg=(16, 16, 1))
        s.kPT = Kernel(g, 'pt', '''
var<private> sd: vec4u;
fn rnd() -> f32 { sd = sd * 1664525u + 1013904223u; sd.x += sd.y * sd.w; sd.y += sd.z * sd.x; sd.z += sd.x * sd.y; sd.w += sd.y * sd.z; sd ^= (sd >> vec4u(16u)); sd.x += sd.y * sd.w; sd.y += sd.z * sd.x; sd.z += sd.x * sd.y; sd.w += sd.y * sd.z; return f32(sd.x >> 8u) / 16777216.0; }
fn sg(p: vec3f) -> f32 { return textureSampleLevel(Sg, smp, p / U.n.xyz, 0.0).x; }
fn hgp(c: f32, g: f32) -> f32 { let k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.56637 * k * sqrt(k)); }
fn ph(c: f32) -> f32 { return mix(hgp(c, U.g), hgp(c, -0.25), U.gb); }
fn frame(n: vec3f, v: vec3f) -> vec3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x) * v.x + vec3f(b, s + n.y * n.y * a, -n.y) * v.y + n * v.z; }
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let W = u32(U.W); if (g.x >= W || g.y >= u32(U.H)) { return; } let o = (g.x + g.y * W) * 12u; sd = vec4u(g.x + 7u, g.y + 13u, u32(U.seed), g.x * 1973u + g.y * 9277u + u32(U.seed) * 26699u); for (var k = 0; k < 4; k++) { _ = rnd(); }
  var L = array<f32, 6>(); var al = 0.0; var he = 0.0; var mv = vec2f(0.0); var zz = 0.0; let N = u32(U.spp); let ns = U.n.xyz; let smax = max(U.smax, 1e-4); let sh = rnd();
  for (var s = 0u; s < N; s++) { let j = vec2f(rnd(), rnd()); let uv = (vec2f(g.xy) + j) / vec2f(U.W, U.H); let xy = vec2f(U.view.x + (uv.x * 2.0 - 1.0) * U.view.z, U.view.y + (1.0 - uv.y * 2.0) * U.view.w) / U.dx + vec2f(ns.x * 0.5, 0.0); if (any(xy < vec2f(0.0)) || any(xy > ns.xy)) { continue; }
    let tf = textureSampleLevel(Tv, smp, vec3f(xy, 0.5) / ns, 0.0).x; let a = 1.0 - tf; al += a;
    if (s < 4u) { let z0 = rnd(); let M = i32(ns.z / 1.5); for (var i = 0; i < M; i++) { let p = vec3f(xy, (f32(i) + z0) * 1.5) / ns; let T = textureSampleLevel(Tv, smp, p, 0.0).x; he += T * textureSampleLevel(Em, smp, p, 0.0).x * 1.5 * U.dx * f32(N) / 4.0; let k = T * textureSampleLevel(Sg, smp, p, 0.0).x * 1.5 * U.dx * f32(N) / 4.0; mv += k * textureSampleLevel(V, smp, p, 0.0).xy; zz += k * (p.z - 0.5) * ns.z * U.dx; } }
    if (a < 0.002) { continue; } let tt = 1.0 - fract(sh + (f32(s) + rnd()) / f32(N)) * a; var lo = 0.0; var hi = ns.z; for (var i = 0; i < 10; i++) { let m = (lo + hi) * 0.5; if (textureSampleLevel(Tv, smp, vec3f(xy, m) / ns, 0.0).x > tt) { hi = m; } else { lo = m; } } var p = vec3f(xy, (lo + hi) * 0.5); var w = vec3f(0.0, 0.0, -1.0); var th = a * U.alb;
    for (var b = 0; b < i32(U.nb); b++) { let q = p / ns; L[0] += th * ph(w.x) * textureSampleLevel(T0, smp, q, 0.0).x; L[1] += th * ph(-w.x) * textureSampleLevel(T1, smp, q, 0.0).x; L[2] += th * ph(w.y) * textureSampleLevel(T2, smp, q, 0.0).x; L[3] += th * ph(-w.y) * textureSampleLevel(T3, smp, q, 0.0).x; L[4] += th * ph(-w.z) * textureSampleLevel(T5, smp, q, 0.0).x; L[5] += th * ph(w.z) * textureSampleLevel(T4, smp, q, 0.0).x;
      let gg = select(U.g, -0.25, rnd() < U.gb); let r = rnd(); var ct = 1.0 - 2.0 * r; if (abs(gg) > 0.01) { let k = (1.0 - gg * gg) / (1.0 - gg + 2.0 * gg * r); ct = (1.0 + gg * gg - k * k) / (2.0 * gg); } let st = sqrt(max(0.0, 1.0 - ct * ct)); let f = rnd() * 6.2831853; w = normalize(frame(w, vec3f(cos(f) * st, sin(f) * st, ct))); var hit = false; for (var i = 0; i < 512; i++) { p += w * (-log(1.0 - rnd()) / (smax * U.dx)); if (any(p < vec3f(0.0)) || any(p > ns)) { break; } if (sg(p) > rnd() * smax) { hit = true; break; } } if (!hit) { break; } th *= U.alb; if (b > 3) { if (rnd() > U.alb) { break; } th /= U.alb; } } }
  let k = 1.0 / f32(N); for (var i = 0u; i < 6u; i++) { O[o + i] += L[i] * k * 3.14159265; } O[o + 6u] += al * k; O[o + 7u] += he * k; O[o + 8u] += mv.x * k; O[o + 9u] += mv.y * k; O[o + 10u] += zz * k; }''', ['Sg:t', 'Em:t', 'V:t', 'T0:t', 'T1:t', 'T2:t', 'T3:t', 'T4:t', 'T5:t', 'Tv:t', 'O:s'], ['n4', 'view4', 'W', 'H', 'dx', 'g', 'gb', 'alb', 'smax', 'spp', 'seed', 'nb'], wg=(8, 8, 1))
    def sweep(s, d, out, blur):
        n = s.n; ax = d // 2; L = n[ax]; na, nb = (n[1], n[2]) if ax == 0 else (n[0], n[2]) if ax == 1 else (n[0], n[1]); rng = range(L - 1, -1, -1) if d % 2 == 0 else range(L)
        for k, i in enumerate(rng): s.kSw([s.sig, s.st[0], s.st[1], out], (na, nb), n=[*n, 0], dir=d, i=i, first=float(k == 0), blur=blur, dx=s.dx); s.st.reverse()
    def frame(s, S, V, view, W=256, H=256, spp=256, alb=.96, g=.45, gb=.25, seed=1, bounces=48):
        """view = (cx, cy, half width, half height) in metres"""
        G = s.g; G.flush(); G.q.write_buffer(s.mb, 0, np.zeros(4, np.uint32)); s.kSig([S, s.sig, s.em, s.mb], s.n, n=[*s.n, 0], dx=s.dx); smax = float(G.read_buf(s.mb, np.uint32)[0]) / 1000 + 1e-3
        for d in range(6): s.sweep(d, s.T[d], s.blur)
        s.sweep(4, s.T[6], 0.0); O = G.buf(W * H * 12 * 4); k = max(1, int(np.ceil(spp / 24)))
        for i in range(k):
            s.kPT([s.sig, s.em, V, s.T[0], s.T[1], s.T[2], s.T[3], s.T[4], s.T[5], s.T[6], O], (W, H), n=[*s.n, 0], view=view, W=W, H=H, dx=s.dx, g=g, gb=gb, alb=alb, smax=smax, spp=24, seed=seed * 131 + i, nb=bounces); G.flush()
        a = G.read_buf(O).reshape(H, W, 12) / k; a[..., 8:11] /= np.maximum(a[..., 6:7], 1e-3); return a
def shade(a, sun=(.55, .75, .35), sunc=(1.0, .93, .82), sky=(.32, .42, .6), ground=(.22, .19, .16), tint=(1, 1, 1), heat=0.0, bg=(.42, .5, .6), ramp=None):
    """quick look: light a baked frame like the runtime does; returns HxWx3 0..1 sRGB"""
    d = np.array(sun, float); d /= np.linalg.norm(d); w = np.array([max(d[0], 0), max(-d[0], 0), max(d[1], 0), max(-d[1], 0), max(-d[2], 0), max(d[2], 0)]) ** 2
    E = w[:, None] * np.array(sunc) * 3.2; amb = np.stack([np.array(sky) * .75, np.array(sky) * .75, np.array(sky) * 1.25, np.array(ground), np.array(sky) * .7, np.array(sky) * .7]) * .55; E = E + amb
    c = np.einsum('hwd,dc->hwc', a[..., :6], E) * np.array(tint); al = a[..., 6:7]
    if ramp is not None: c = c + ramp(a[..., 7] * heat)
    o = np.array(bg) * (1 - al) + c; o = o / (1 + o * .25) ; return np.clip(np.where(o <= .0031308, o * 12.92, 1.055 * np.maximum(o, 1e-6) ** (1 / 2.4) - .055), 0, 1)
def fire_ramp(h):
    """heat → scene-linear black-body-like colour"""
    h = np.maximum(h, 0)[..., None]; return np.concatenate([h * 1.0, h ** 1.45 * .42, h ** 2.3 * .10], -1) * 3
