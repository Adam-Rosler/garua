"""GPU smoke / fire / explosion solver (WGSL compute through wgpu-py).
Incompressible Euler on a staggered MAC grid with combustion expansion:
 MacCormack advection (RK2 back-trace, clamped) · buoyancy · vorticity confinement · curl-noise turbulence · fuel → heat → soot with T⁴ cooling · multigrid pressure projection (warm started).
Scalars texture S: x soot/dust density, y temperature (1 ≈ 1900 K), z fuel, w flame coordinate (1 = just burnt, decays).  Velocity V in m/s: x,y,z on the lower faces of every cell.
World frame of a sim: metres, origin at the centre of the floor, y up.  Floor is a solid wall when floor=True, every other side is open."""
import numpy as np
from gpu import G, Kernel
F4 = 'rgba32float'; F1 = 'r32float'
COMMON = '''
fn h31(p0: vec3f) -> f32 { var q = fract(p0 * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn(p: vec3f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(mix(h31(i), h31(i + vec3f(1, 0, 0)), u.x), mix(h31(i + vec3f(0, 1, 0)), h31(i + vec3f(1, 1, 0)), u.x), u.y), mix(mix(h31(i + vec3f(0, 0, 1)), h31(i + vec3f(1, 0, 1)), u.x), mix(h31(i + vec3f(0, 1, 1)), h31(i + vec3f(1, 1, 1)), u.x), u.y), u.z) * 2.0 - 1.0; }
fn fbm3(p0: vec3f) -> f32 { var p = p0; var a = 0.5; var s = 0.0; for (var i = 0; i < 4; i++) { s += a * vn(p); p = p.yzx * 2.03 + 11.7; a *= 0.5; } return s; }
fn pot(p: vec3f) -> vec3f { return vec3f(vn(p), vn(p + vec3f(31.4, 17.9, 5.3)), vn(p + vec3f(71.2, 9.1, 43.7))); }
fn curln(p: vec3f) -> vec3f { let e = 0.11; let dx = pot(p + vec3f(e, 0, 0)) - pot(p - vec3f(e, 0, 0)); let dy = pot(p + vec3f(0, e, 0)) - pot(p - vec3f(0, e, 0)); let dz = pot(p + vec3f(0, 0, e)) - pot(p - vec3f(0, 0, e)); return vec3f(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x) / (2.0 * e); }
'''
VEL = '''
fn vel(p: vec3f) -> vec3f { let n = U.n.xyz; return vec3f(textureSampleLevel(V, smp, (p + vec3f(0.5, 0.0, 0.0)) / n, 0.0).x, textureSampleLevel(V, smp, (p + vec3f(0.0, 0.5, 0.0)) / n, 0.0).y, textureSampleLevel(V, smp, (p + vec3f(0.0, 0.0, 0.5)) / n, 0.0).z); }
fn back(p: vec3f, k: f32) -> vec3f { let a = vel(p); let b = vel(p - a * 0.5 * k); let c = vel(p - b * 0.75 * k); return p - k * (a * 2.0 + b * 3.0 + c * 4.0) / 9.0; }
'''
class Fluid:
    def __init__(s, g, n, dx, src='', floor=True, dbl=False, **prm):
        s.g = g; s.n = tuple(n); s.dx = dx; s.floor = floor; s.t = 0.0
        s.p = dict(confMax=1e9, buoyT=9.0, buoyS=0.6, conf=0.25, turb=0.0, turbScale=1.0, turbRate=0.6, drag=0.0, ign=0.25, burn=6.0, heat=3.0, soot=1.0, expand=0.0, coolR=1.2, coolL=0.15, tmax=1.6, dissS=0.0, flameLife=0.35, vcycles=3, wind=(0, 0, 0), cfl=2.2, dtmax=1 / 60, floorDrag=0.0)
        s.p.update(prm); mk = lambda f=F4: g.tex(s.n, f)
        s.V, s.V1, s.V2 = mk(), mk(), mk(); s.S, s.S1, s.S2 = mk(), mk(), mk(); s.W = mk(); s.D = mk(F1); s.rhs = mk(F1)
        s.lv = []; m = s.n
        while True:
            s.lv.append({'n': m, 'q': g.tex(m, F1), 'q2': g.tex(m, F1), 'r': s.rhs if m == s.n else g.tex(m, F1)})
            if min(m) <= 6 or any(x % 2 for x in m): break
            m = tuple(x // 2 for x in m)
        P4 = ['n4', 'k']; C = COMMON; fl = 'true' if floor else 'false'
        s.kAdv = Kernel(g, 'adv', VEL + '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let c = vec3f(g) + 0.5; let k = U.k; let ns = U.n.xyz;
  let px = back(c - vec3f(0.5, 0.0, 0.0), k); let py = back(c - vec3f(0.0, 0.5, 0.0), k); let pz = back(c - vec3f(0.0, 0.0, 0.5), k); let pc = back(c, k);
  textureStore(oV, g, vec4f(textureSampleLevel(V, smp, (px + vec3f(0.5, 0.0, 0.0)) / ns, 0.0).x, textureSampleLevel(V, smp, (py + vec3f(0.0, 0.5, 0.0)) / ns, 0.0).y, textureSampleLevel(V, smp, (pz + vec3f(0.0, 0.0, 0.5)) / ns, 0.0).z, 0.0));
  let ins = all(pc > vec3f(0.0)) && all(pc < ns); textureStore(oS, g, select(vec4f(0.0), textureSampleLevel(S, smp, pc / ns, 0.0), ins)); }''', ['V:t', 'S:t', 'oV:w=' + F4, 'oS:w=' + F4], P4, extra=C)
        s.kMac = Kernel(g, 'mac', VEL + '''
fn fwd(p: vec3f, k: f32) -> vec3f { return 2.0 * p - back(p, k); }
fn lim(t: texture_3d<f32>, q: vec3f, lo: ptr<function, vec4f>, hi: ptr<function, vec4f>) { let n = vec3i(U.n.xyz) - 1; let b = vec3i(floor(q - 0.5)); (*lo) = vec4f(1e9); (*hi) = vec4f(-1e9); for (var i = 0; i < 8; i++) { let v = textureLoad(t, clamp(b + vec3i(i & 1, (i >> 1u) & 1, i >> 2u), vec3i(0), n), 0); (*lo) = min(*lo, v); (*hi) = max(*hi, v); } }
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let c = vec3f(g) + 0.5; let k = U.k; let ns = U.n.xyz; var o = textureLoad(V1, g, 0); let v0 = textureLoad(V, g, 0); var off = array<vec3f, 3>(vec3f(0.5, 0.0, 0.0), vec3f(0.0, 0.5, 0.0), vec3f(0.0, 0.0, 0.5));
  for (var a = 0; a < 3; a++) { let p = c - off[a]; let pb = back(p, k); let pf = p + (p - pb); let r = textureSampleLevel(V1, smp, (pf + off[a]) / ns, 0.0)[a]; var lo: vec4f; var hi: vec4f; lim(V, pb + off[a], &lo, &hi); o[a] = clamp(o[a] + 0.5 * U.mc * (v0[a] - r), lo[a], hi[a]); }
  textureStore(oV, g, o); let pb = back(c, k); let pf = c + (c - pb); var so = textureLoad(S1, g, 0); let sr = textureSampleLevel(S1, smp, pf / ns, 0.0); var lo: vec4f; var hi: vec4f; lim(S, pb, &lo, &hi); if (all(pb > vec3f(0.5)) && all(pb < ns - 0.5) && all(pf > vec3f(0.5)) && all(pf < ns - 0.5)) { so = clamp(so + 0.5 * U.mc * (textureLoad(S, g, 0) - sr), lo, hi); } textureStore(oS, g, max(so, vec4f(0.0))); }''', ['V:t', 'V1:t', 'S:t', 'S1:t', 'oV:w=' + F4, 'oS:w=' + F4], P4 + ['mc'], extra=C)
        s.kReact = Kernel(g, 'react', src + '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let x = (vec3f(g) + 0.5 - vec3f(U.n.x * 0.5, 0.0, U.n.z * 0.5)) * U.dx; var s = textureLoad(S, g, 0); var d = 0.0; s = source(x, U.t, U.dt, s);
  if (s.y > U.ign && s.z > 1e-5) { let b = min(s.z, U.burn * U.dt * (0.35 + s.y)); s.z -= b; s.y = min(s.y + b * U.heat, U.tmax); s.x += b * U.soot; s.w = min(1.0, s.w + b * 6.0); d += b / U.dt * U.expand; }
  let c0 = s.y; s.y = max(0.0, s.y - U.dt * (U.coolR * s.y * s.y * s.y * s.y + U.coolL * s.y)); s.x *= exp(-U.dissS * U.dt); s.w = max(0.0, s.w - U.dt / U.flameLife); d += sourceD(x, U.t, s); textureStore(oS, g, s); textureStore(oD, g, vec4f(d, 0.0, 0.0, 0.0)); }''', ['S:t', 'oS:w=' + F4, 'oD:w=' + F1], ['n4', 'dx', 'dt', 't', 'ign', 'burn', 'heat', 'soot', 'tmax', 'coolR', 'coolL', 'dissS', 'flameLife', 'expand'], extra=C)
        s.kCurl = Kernel(g, 'curl', VEL + '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let c = vec3f(g) + 0.5; let ex = vel(c + vec3f(1, 0, 0)) - vel(c - vec3f(1, 0, 0)); let ey = vel(c + vec3f(0, 1, 0)) - vel(c - vec3f(0, 1, 0)); let ez = vel(c + vec3f(0, 0, 1)) - vel(c - vec3f(0, 0, 1)); let w = vec3f(ey.z - ez.y, ez.x - ex.z, ex.y - ey.x) * 0.5 / U.k; textureStore(oW, g, vec4f(w, length(w))); }''', ['V:t', 'oW:w=' + F4], P4)
        s.kForce = Kernel(g, 'force', src + '''
fn L(p: vec3i) -> vec4f { return textureLoad(W, clamp(p, vec3i(0), vec3i(U.n.xyz) - 1), 0); }
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let q = vec3i(g); let s = textureLoad(S, g, 0); let x = (vec3f(g) + 0.5 - vec3f(U.n.x * 0.5, 0.0, U.n.z * 0.5)) * U.dx; let w = L(q); let gr = vec3f(L(q + vec3i(1, 0, 0)).w - L(q - vec3i(1, 0, 0)).w, L(q + vec3i(0, 1, 0)).w - L(q - vec3i(0, 1, 0)).w, L(q + vec3i(0, 0, 1)).w - L(q - vec3i(0, 0, 1)).w); let N = gr / (length(gr) + 1e-4);
  var f = U.conf * U.dx * cross(N, w.xyz) * min(1.0, U.confMax / (w.w + 1e-3)); f.y += U.buoyT * s.y - U.buoyS * s.x; let m = clamp(max(s.x, s.y) * 2.0, 0.0, 1.0); f += U.turb * m * (curln(x * U.turbScale + vec3f(0.0, -U.t * U.turbRate, 0.0)) + 0.6 * curln(x * U.turbScale * 2.3 + vec3f(5.0, -U.t * U.turbRate * 1.7, 3.0))); f += sourceF(x, U.t, s); textureStore(oF, g, vec4f(f, m)); }''', ['S:t', 'W:t', 'oF:w=' + F4], ['n4', 'dx', 'dt', 't', 'conf', 'confMax', 'buoyT', 'buoyS', 'turb', 'turbScale', 'turbRate'], extra=C)
        s.kApply = Kernel(g, 'apply', src + '''
fn FF(p: vec3i) -> vec3f { return textureLoad(Fc, clamp(p, vec3i(0), vec3i(U.n.xyz) - 1), 0).xyz; }
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let q = vec3i(g); let c = FF(q); var v = textureLoad(V, g, 0).xyz; v += U.dt * 0.5 * (c + vec3f(FF(q - vec3i(1, 0, 0)).x, FF(q - vec3i(0, 1, 0)).y, FF(q - vec3i(0, 0, 1)).z)); v = U.wind.xyz + (v - U.wind.xyz) * exp(-U.drag * U.dt); let x = (vec3f(g) + 0.5 - vec3f(U.n.x * 0.5, 0.0, U.n.z * 0.5)) * U.dx; v = sourceV(x, U.t, U.dt, v); let e = min(min(f32(q.x), U.n.x - 1.0 - f32(q.x)), min(min(f32(q.z), U.n.z - 1.0 - f32(q.z)), min(U.n.y - 1.0 - f32(q.y), select(f32(q.y), 99.0, %s)))); v *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 12.0, e)); if (%s) { if (g.y == 0u) { v.y = 0.0; } if (g.y < 2u) { v = vec3f(v.x * exp(-U.floorDrag * U.dt), v.y, v.z * exp(-U.floorDrag * U.dt)); } } textureStore(oV, g, vec4f(v, 0.0)); }''' % (fl, fl), ['V:t', 'Fc:t', 'oV:w=' + F4], ['n4', 'wind4', 'dx', 'dt', 't', 'drag', 'floorDrag'], extra=C)
        s.kDiv = Kernel(g, 'div', '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let v = textureLoad(V, g, 0).xyz; let m = n - 1u; let a = textureLoad(V, min(g + vec3u(1, 0, 0), m), 0).x; let b = textureLoad(V, min(g + vec3u(0, 1, 0), m), 0).y; let c = textureLoad(V, min(g + vec3u(0, 0, 1), m), 0).z; textureStore(oR, g, vec4f(a - v.x + b - v.y + c - v.z - textureLoad(D, g, 0).x * U.k, 0.0, 0.0, 0.0)); }''', ['V:t', 'D:t', 'oR:w=' + F1], P4)
        ST = '''
fn st(q: vec3i, n: vec3i, dg: ptr<function, f32>) -> f32 { var s = 0.0; var d = 6.0; // open sides: q = 0 on the face (ghost = -q), floor: dq/dn = 0
  if (q.x > 0) { s += textureLoad(Q, q - vec3i(1, 0, 0), 0).x; } else { d += 1.0; } if (q.x < n.x - 1) { s += textureLoad(Q, q + vec3i(1, 0, 0), 0).x; } else { d += 1.0; } if (q.z > 0) { s += textureLoad(Q, q - vec3i(0, 0, 1), 0).x; } else { d += 1.0; } if (q.z < n.z - 1) { s += textureLoad(Q, q + vec3i(0, 0, 1), 0).x; } else { d += 1.0; } if (q.y < n.y - 1) { s += textureLoad(Q, q + vec3i(0, 1, 0), 0).x; } else { d += 1.0; } if (q.y > 0) { s += textureLoad(Q, q - vec3i(0, 1, 0), 0).x; } else if (%s) { d -= 1.0; } else { d += 1.0; } (*dg) = d; return s; }
''' % fl
        s.kSm = Kernel(g, 'smooth', ST + '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3i(U.n.xyz); let q = vec3i(g); if (any(q >= n)) { return; } var d: f32; let s = st(q, n, &d); let o = textureLoad(Q, q, 0).x; textureStore(oQ, g, vec4f(o + U.k * ((s - textureLoad(R, q, 0).x) / d - o), 0.0, 0.0, 0.0)); }''', ['Q:t', 'R:t', 'oQ:w=' + F1], P4)
        s.kRs = Kernel(g, 'restrict', ST + '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3i(U.n.xyz); let c = vec3i(g); if (any(c * 2 >= n)) { return; } var r = 0.0; for (var i = 0; i < 8; i++) { let q = c * 2 + vec3i(i & 1, (i >> 1u) & 1, i >> 2u); var d: f32; let s = st(q, n, &d); r += textureLoad(R, q, 0).x - (s - d * textureLoad(Q, q, 0).x); } textureStore(oR, g, vec4f(r * 0.5, 0.0, 0.0, 0.0)); }''', ['Q:t', 'R:t', 'oR:w=' + F1], P4)
        s.kPr = Kernel(g, 'prolong', '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3i(U.n.xyz); let q = vec3i(g); if (any(q >= n)) { return; } let e = min(vec3f(g), U.n.xyz - 1.0 - vec3f(g)); var f = select(1.0, 0.5, e.x < 0.5) * select(1.0, 0.5, e.z < 0.5); if (q.y == n.y - 1 || (q.y == 0 && !%s)) { f *= 0.5; } textureStore(oQ, g, vec4f(textureLoad(Q, q, 0).x + f * textureSampleLevel(C, smp, (vec3f(g) + 0.5) / U.n.xyz, 0.0).x, 0.0, 0.0, 0.0)); }''' % fl, ['Q:t', 'C:t', 'oQ:w=' + F1], P4)
        s.kGrad = Kernel(g, 'grad', '''
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3i(U.n.xyz); let q = vec3i(g); if (any(q >= n)) { return; } let c = textureLoad(Q, q, 0).x; var v = textureLoad(V, q, 0).xyz; v.x -= c - select(-c, textureLoad(Q, q - vec3i(1, 0, 0), 0).x, q.x > 0); v.z -= c - select(-c, textureLoad(Q, q - vec3i(0, 0, 1), 0).x, q.z > 0); if (q.y > 0) { v.y -= c - textureLoad(Q, q - vec3i(0, 1, 0), 0).x; } else if (%s) { v.y = 0.0; } else { v.y -= 2.0 * c; } textureStore(oV, g, vec4f(v, 0.0)); }''' % fl, ['V:t', 'Q:t', 'oV:w=' + F4], P4)
        s.kMax = Kernel(g, 'maxv', '''
var<workgroup> wm: atomic<u32>;
@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let v = abs(textureLoad(V, g, 0).xyz); atomicMax(&M[0], u32(max(v.x, max(v.y, v.z)) * 1000.0)); let s = textureLoad(S, g, 0); atomicMax(&M[1], u32(s.x * 1000.0)); atomicMax(&M[2], u32(s.y * 1000.0)); }''', ['V:t', 'S:t', 'M:sarray<atomic<u32>>'], P4)
        s.kClr = Kernel(g, 'clr', '''@WG fn main(@builtin(global_invocation_id) g: vec3u) { if (any(g >= vec3u(U.n.xyz))) { return; } textureStore(oQ, g, vec4f(0.0)); }''', ['oQ:w=' + F1], P4)
        s.mb = g.buf(16); s.vmax = 0.0; s.smax = 0; s.tmaxv = 0
    def N(s, n=None): n = n or s.n; return [*n, 0]
    def step(s, dt):
        n = s.n; p = s.p; k = dt / s.dx; g = s.g
        s.kAdv([s.V, s.S, s.V1, s.S1], n, n=s.N(), k=k); s.kMac([s.V, s.V1, s.S, s.S1, s.V2, s.S2], n, n=s.N(), k=k, mc=p.get('mc', 1.0)); s.V, s.V2 = s.V2, s.V; s.S, s.S2 = s.S2, s.S
        s.kReact([s.S, s.S2, s.D], n, n=s.N(), dx=s.dx, dt=dt, t=s.t, **{q: p[q] for q in ('ign', 'burn', 'heat', 'soot', 'tmax', 'coolR', 'coolL', 'dissS', 'flameLife', 'expand')}); s.S, s.S2 = s.S2, s.S
        s.kCurl([s.V, s.W], n, n=s.N(), k=s.dx); s.kForce([s.S, s.W, s.V1], n, n=s.N(), dx=s.dx, dt=dt, t=s.t, **{q: p[q] for q in ('conf', 'confMax', 'buoyT', 'buoyS', 'turb', 'turbScale', 'turbRate')})
        s.kApply([s.V, s.V1, s.V2], n, n=s.N(), wind=[*p['wind'], 0], dx=s.dx, dt=dt, t=s.t, drag=p['drag'], floorDrag=p['floorDrag']); s.V, s.V2 = s.V2, s.V
        s.kDiv([s.V, s.D, s.rhs], n, n=s.N(), k=s.dx)
        for _ in range(p['vcycles']): s.vcycle(0)
        s.kGrad([s.V, s.lv[0]['q'], s.V2], n, n=s.N(), k=0); s.V, s.V2 = s.V2, s.V; s.t += dt
    def smooth(s, l, it, w=0.86):
        L = s.lv[l]
        for _ in range(it): s.kSm([L['q'], L['r'], L['q2']], L['n'], n=s.N(L['n']), k=w); L['q'], L['q2'] = L['q2'], L['q']
    def vcycle(s, l):
        L = s.lv[l]
        if l == len(s.lv) - 1: s.smooth(l, 24); return
        s.smooth(l, 3); C = s.lv[l + 1]; s.kRs([L['q'], L['r'], C['r']], C['n'], n=s.N(L['n']), k=0); s.kClr([C['q']], C['n'], n=s.N(C['n']), k=0); s.vcycle(l + 1); s.kPr([L['q'], C['q'], L['q2']], L['n'], n=s.N(L['n']), k=0); L['q'], L['q2'] = L['q2'], L['q']; s.smooth(l, 3)
    def measure(s):
        s.g.flush(); s.g.q.write_buffer(s.mb, 0, np.zeros(4, np.uint32)); s.kMax([s.V, s.S, s.mb], s.n, n=s.N(), k=0); m = s.g.read_buf(s.mb, np.uint32) / 1000.0; s.vmax, s.smax, s.tmaxv = float(m[0]), float(m[1]), float(m[2]); return m
    def advance(s, T):
        """integrate T seconds with CFL-limited sub-steps"""
        end = s.t + T; k = 0
        while s.t < end - 1e-6:
            s.measure(); dt = min(s.p['dtmax'], s.p['cfl'] * s.dx / max(s.vmax, 1e-3), end - s.t); rem = end - s.t; ns = max(1, int(np.ceil(rem / dt - 1e-3))); s.step(rem / ns); k += 1
            if not np.isfinite(s.vmax) or k > 6000: raise RuntimeError('time step collapsed, vmax %g' % s.vmax)
        return k
SRC0 = '''
fn source(x: vec3f, t: f32, dt: f32, s0: vec4f) -> vec4f { return s0; }
fn sourceD(x: vec3f, t: f32, s: vec4f) -> f32 { return 0.0; }
fn sourceV(x: vec3f, t: f32, dt: f32, v: vec3f) -> vec3f { return v; }
fn sourceF(x: vec3f, t: f32, s: vec4f) -> vec3f { return vec3f(0.0); }
'''
def src(**kw):
    """override any of source / sourceD / sourceV / sourceF bodies"""
    import re
    o = SRC0
    for k, b in kw.items():
        if k == 'pre': continue
        o = re.sub(r'(fn %s\([^)]*\) -> \w+ )\{.*\}' % k, lambda m: m.group(1) + '{ ' + b + ' }', o)
    return kw.get('pre', '') + o
