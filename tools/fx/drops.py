"""Lagrangian splash / spray simulation: up to ~1 M water parcels on ballistic paths with size dependent air drag.
Fingers thrown out of the crown stretch into ligaments (every parcel of a finger leaves with its own speed), ligaments bead into drops (Rayleigh–Plateau, exponential growth), the sheet between the fingers tears at a noise threshold that rises with time, small parcels turn into mist that brakes within centimetres and is carried by a divergence-free turbulent field.
Same bake as the gases: drops are splatted into a density volume and path traced (albedo ~1, forward scattering).
drops.py <splash|spray|drip|clump|clump2|strand|strand2|all> [--fast] [--preview dir]"""
import sys, os, time, argparse, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gpu import G, Kernel; from render import SixWay, shade; from look import sheet
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); CACHE = os.path.join(ROOT, 'assets_src/fx'); g0 = 9.81
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Curl:
    """periodic curl noise in a table, trilinear"""
    def __init__(s, seed=1, n=32):
        r = np.random.default_rng(seed); k = np.fft.fftfreq(n) * n; K = np.stack(np.meshgrid(k, k, k, indexing='ij'), 0); m = np.sqrt((K ** 2).sum(0)); A = np.fft.fftn(r.normal(size=(3, n, n, n)), axes=(1, 2, 3)) * np.where((m > .5) & (m < 9), (m + 1e-9) ** (-11 / 6), 0); W = 1j * np.stack([K[1] * A[2] - K[2] * A[1], K[2] * A[0] - K[0] * A[2], K[0] * A[1] - K[1] * A[0]]); v = np.fft.ifftn(W, axes=(1, 2, 3)).real; s.t = (v / v.std()).astype(np.float32); s.n = n
    def __call__(s, p):
        from scipy.ndimage import map_coordinates
        q = (p.T % 1.0) * s.n; return np.stack([map_coordinates(s.t[i], q, order=1, mode='grid-wrap') for i in range(3)], 1)
def noise1(n, m, rng, k=6):
    """n smooth random curves sampled at m points (cubic splines)"""
    from scipy.interpolate import CubicSpline
    return CubicSpline(np.linspace(0, 1, k), np.clip(rng.normal(size=(n, k)), -1.3, 1.3), axis=1)(np.linspace(0, 1, m))
class Splash:
    def __init__(s, N, seed=7, fingers=70, el=(50, 82), V=(2.3, 4.3), r0=.13, sheet=.32, mist=.22, jet=.10, wob=.10, bead=.012, beads=(9, 24), te=.05, big=1.0, asym=.25, mistv=1.0, k=1.0):
        r = s.r = np.random.default_rng(seed); s.k = k; s.shut = None; nf = fingers; ph = (np.arange(nf) + r.uniform(-.42, .42, nf)) / nf * 2 * np.pi; e = np.radians(r.uniform(*el, nf)); lob = 1 + asym * np.cos(ph - 1.1) + asym * .6 * np.cos(2 * ph + 2.0); sp = r.uniform(*V, nf) * lob * r.choice([1, 1, 1, 1.18, .7, .85], nf); s.d = np.stack([np.cos(ph) * np.cos(e), np.sin(e), np.sin(ph) * np.cos(e)], 1); s.sp = sp; s.ph = ph
        nl = int(N * (1 - sheet - mist - jet)); ns = int(N * sheet); nm = int(N * mist); nj = N - nl - ns - nm; P0 = []; V0 = []; T0 = []; D = []; K = []; B = []; BT = []
        # ligaments
        f = r.integers(0, nf, nl); u = r.random(nl) ** .75; M = 256; wx, wy = noise1(nf, M, r, 6), noise1(nf, M, r, 6); iu = np.minimum((u * M).astype(int), M - 1); side = np.stack([-np.sin(ph), np.zeros(nf), np.cos(ph)], 1); up = np.cross(side, s.d); v = s.d[f] * (sp[f] * (.26 + .74 * u))[:, None] + (side[f] * wx[f, iu][:, None] + up[f] * wy[f, iu][:, None]) * wob * (sp[f] * (.25 + u))[:, None]
        nb = r.integers(*beads, nf); ub = [np.sort(r.random(k) ** .8) for k in nb]; bv = np.zeros((nl, 3)); br = np.zeros(nl); tb = np.zeros(nl)
        for i in range(nf):
            q = np.where(f == i)[0]; j = np.abs(u[q][:, None] - ub[i][None]).argmin(1); uu = ub[i][j]; ii = np.minimum((uu * M).astype(int), M - 1); bv[q] = s.d[i] * (sp[i] * (.26 + .74 * uu))[:, None] + (side[i] * wx[i, ii][:, None] + up[i] * wy[i, ii][:, None]) * wob * (sp[i] * (.25 + uu))[:, None] + r.normal(0, .08, (len(ub[i]), 3))[j]; br[q] = (bead * r.lognormal(0, .62, len(ub[i])) * big)[j]; tb[q] = (r.uniform(.09, .34, len(ub[i])) * (1.3 - .75 * ub[i]))[j]
        rr = r.normal(size=(nl, 3)); rr /= np.linalg.norm(rr, axis=1, keepdims=True); s.lig = dict(v=v, bv=bv, br=br, tb=tb, o=rr * (r.random(nl) ** (1 / 3))[:, None], te=r.random(nf)[f] * te, f=f, th=(.0024 * r.lognormal(0, .45, nf))[f] * big * (1.25 - u), p0=np.stack([np.cos(ph[f]) * r0, np.zeros(nl), np.sin(ph[f]) * r0], 1), drag=.10 + .55 * (br < bead * .8) * r.random(nl))
        # sheet between neighbouring fingers
        a = r.random(ns) * nf; i0 = a.astype(int) % nf; i1 = (i0 + 1) % nf; w = a - np.floor(a); w = w * w * (3 - 2 * w); hu = r.random(ns) ** .8; dv = s.d[i0] * (sp[i0] * (1 - w))[:, None] + s.d[i1] * (sp[i1] * w)[:, None]; cat = 1 - .32 * np.sin(np.pi * (a - np.floor(a))); N2 = 96; tx = noise1(N2, N2, r, 24); tear = tx[(a / nf * N2 * 1.0).astype(int) % N2, np.minimum((hu * N2).astype(int), N2 - 1)]; ph2 = a / nf * 2 * np.pi
        s.sh = dict(v=dv * (cat * (.22 + .62 * hu))[:, None] + r.normal(0, .035, (ns, 3)), tear=tear + .25 * r.normal(size=ns), hu=hu, p0=np.stack([np.cos(ph2) * r0, np.zeros(ns), np.sin(ph2) * r0], 1), te=r.random(ns) * te * .5)
        # mist: born from everything, brakes quickly
        q = r.integers(0, nl, nm); s.mi = dict(v=v[q] * r.uniform(.5, 1.05, (nm, 1)) + r.normal(0, .5, (nm, 3)), tau=r.uniform(.05, .30, nm) * mistv, p0=s.lig['p0'][q] + r.normal(0, .02, (nm, 3)), te=r.random(nm) * .10, w=r.random(nm))
        # central column after the cavity closes
        uj = r.random(nj); mb = 9; jb = np.sort(r.random(mb)); jj = np.abs(uj[:, None] - jb).argmin(1); s.je = dict(u=uj, ub=jb[jj], br=(r.lognormal(0, .5, mb) * .011 * big)[jj], o=r.normal(size=(nj, 3)) * .55, t0=.20, v=2.9 * np.mean(V) / 3.3)
        s.curl = Curl(seed + 5)
    def at(s, t):
        """positions, velocities, optical weight of all parcels at time t (scale 1 frame: r0≈.13 m, 1 m high)"""
        P = []; VV = []; W = []; L = s.lig; tt = np.maximum(t - L['te'], 0); k = np.exp(-L['drag'] * tt); T = (1 - k) / L['drag']; c = sm(0, 1, (t - L['tb']) / .10)[:, None]; v = L['v'] * (1 - c) + L['bv'] * c; g = -g0 * (tt - T) / L['drag']; p = L['p0'] + v * T[:, None]; p[:, 1] += g; rad = (L['th'] * (1 - c[:, 0]) + L['br'] * c[:, 0]); vel = v * k[:, None]; vel[:, 1] -= g0 * T; sp = np.linalg.norm(vel, axis=1, keepdims=True) + 1e-3; al = (L['o'] * vel / sp).sum(1, keepdims=True); p += L['o'] * rad[:, None] + vel / sp * al * (rad * (1.4 * np.exp(-np.maximum(t - L['tb'], 0) * 5)))[:, None]; al = (t > L['te']) * 1.0; P.append(p); VV.append(vel); W.append(al)
        S = s.sh; tt = np.maximum(t - S['te'], 0); p = S['p0'] + S['v'] * tt[:, None]; p[:, 1] -= .5 * g0 * tt ** 2; vel = S['v'].copy(); vel[:, 1] -= g0 * tt; th = -1.9 + 9.5 * np.maximum(t - .05, 0) + .9 * S['hu']; P.append(p + s.curl(p * .9 + t * .2) * (.010 + .05 * t)); VV.append(vel); W.append((t > S['te']) * sm(0, .35, S['tear'] - th) * .75)
        M = s.mi; tt = np.maximum(t - M['te'], 0); k = np.exp(-tt / M['tau']); d = M['tau'] * (1 - k); p = M['p0'] + M['v'] * d[:, None]; p[:, 1] -= g0 * M['tau'] * (tt - d) * .55; q = p * .62 + np.array([0, -.15 * t, 0]); cu = s.curl(q) + .6 * s.curl(q * 2.3 + .3); p = p + cu * (.03 + .16 * np.minimum(tt, 1.2) ** .8)[:, None]; vel = M['v'] * k[:, None] + cu * .12; vel[:, 1] -= g0 * M['tau'] * (1 - k) * .55; P.append(p); VV.append(vel); W.append((t > M['te']) * (.10 + .20 * M['w']) * np.exp(-tt * 1.1))
        J = s.je; tj = t - J['t0']; c = sm(.10, .30, tj + .15 * J['u']); u = J['u'] * (1 - c) + J['ub'] * c; h = np.maximum(tj, 0); vy = J['v'] * u; y = vy * h - .5 * g0 * h * h * (.35 + .65 * u) - .10; r = (.050 * (1.1 - J['u']) + .006) * (1 - c) + J['br'] * c; p = np.stack([J['o'][:, 0] * r + .03 * np.sin(u * 5) * h, y + J['o'][:, 1] * r * c, J['o'][:, 2] * r], 1); vel = np.stack([np.zeros_like(y), vy - g0 * h * (.35 + .65 * u), np.zeros_like(y)], 1); P.append(p); VV.append(vel); W.append(np.full(len(u), float(tj > 0) * float(1 - sm(.14, .36, tj))))
        P = np.concatenate(P); VV = np.concatenate(VV); W = np.concatenate(W)
        # shutter of a film camera: drops are short streaks along their path, never beads
        if s.shut is None or len(s.shut) != len(P): s.shut = np.random.default_rng(77).normal(size=len(P)).clip(-1.9, 1.9)
        P = P + VV * (s.shut * .0085)[:, None]; P = P * s.k; VV = VV * s.k; W = W * (P[:, 1] > -.004); return P.astype(np.float32), VV.astype(np.float32), W.astype(np.float32)
def gradnoise(seed, n, k0, k1, p):
    """gradient of a smooth random potential, periodic n³ table, wave numbers k0..k1"""
    r = np.random.default_rng(seed); k = np.fft.fftfreq(n) * n; K = np.stack(np.meshgrid(k, k, k, indexing='ij'), 0); m = np.sqrt((K ** 2).sum(0)) + 1e-9; A = np.fft.fftn(r.normal(size=(n, n, n))) * np.where((m > k0) & (m < k1), m ** (-p), 0); v = np.stack([np.fft.ifftn(1j * q * A).real for q in K]); return (v / v.std()).astype(np.float32)
def tap(t, p):
    from scipy.ndimage import map_coordinates
    q = (p.T % 1.0) * t.shape[1]; return np.stack([map_coordinates(t[i], q, order=1, mode='grid-wrap') for i in range(3)], 1)
class Clump:
    """a lump of water thrown through the air, seen from the frame that flies with it (flight along +x). Every parcel follows a smooth random velocity potential: neighbours run into each other and pile up in sheets and threads, which is what surface tension leaves of a torn sheet; the threads bead into drops of very different size; the air strips a veil of mist that stays behind"""
    def __init__(s, N, seed=5, mist=.24, drops=9000, tail=.85, shape=(.20, .085, .085), amp=(.108, .050), sway=0.0):
        from scipy.spatial import cKDTree
        r = np.random.default_rng(seed); nm = int(N * mist); nc = s.nc = N - nm; s.tail = tail; s.amp = amp; q = r.normal(size=(nc, 3)); x0 = q / np.linalg.norm(q, axis=1, keepdims=True) * (r.random(nc) ** (1 / 3))[:, None] * np.array(shape); x0 += tap(gradnoise(seed + 9, 32, 1, 5, 1.6), x0 * 1.4) * (.020 + sway); s.x0 = x0; s.a = tap(gradnoise(seed + 1, 64, 1.5, 6, 1.7), x0 * 2.2 + .3); s.b = tap(gradnoise(seed + 2, 96, 5, 16, 1.5), x0 * 2.9 + .1)
        p = s.web(.17); s.i = i = r.choice(nc, drops, replace=False); s.j = j = cKDTree(p[i]).query(p, workers=4)[1]; m = np.bincount(j, minlength=drops) / (nc / drops); rad = np.linalg.norm(x0[i] / np.array(shape), axis=1); s.t0 = np.clip(r.uniform(.12, .62, drops) * (1.45 - .8 * rad), .07, .75); s.r = .0036 * np.cbrt(np.minimum(m, 6)) * r.lognormal(0, .38, drops); s.v = r.normal(size=(drops, 3)) * .032 * (.4 + rad[:, None]); q = r.normal(size=(nc, 3)); s.o = q / np.linalg.norm(q, axis=1, keepdims=True) * (r.random(nc) ** (1 / 3))[:, None]
        s.q = r.integers(0, nc, nm); s.m0 = r.random(nm); s.tau = r.uniform(.10, .55, nm); s.mt = r.normal(size=(nm, 3)); s.cur = gradnoise(seed + 4, 48, 1, 7, 1.8); s.sh = r.uniform(-1, 1, N) * .0125; s.last = None
    def web(s, t): D = lambda c: c * (1 - np.exp(-t / c)); return (s.x0 + s.a * s.amp[0] * D(.30) + s.b * s.amp[1] * D(.16)) * np.array([1 + 2.7 * t, 1 + 1.9 * t, 1 + 1.9 * t])
    def pos(s, t):
        p = s.web(t); c = p[s.i] + s.v * max(t - .06, 0); k = sm(0, .22, t - s.t0)[s.j][:, None]; p = p * (1 - k) + (c[s.j] + s.o * s.r[s.j][:, None]) * k
        q = p[s.q] * .97; am = np.maximum(t - s.m0 * .36, 0)[:, None]; m = q + s.mt * (.008 + .075 * am); m[:, 0] += (-s.tail * (am - s.tau[:, None] * (1 - np.exp(-am / s.tau[:, None]))))[:, 0]; m += tap(s.cur, m * .9 + np.array([.31 * t, 0, 0])) * (.05 * am); P = np.concatenate([p, m]); P[:, 0] += s.sh * min(1, t * 5); return P, am[:, 0]
    def at(s, t):
        P, am = s.pos(t); V = (s.pos(t + .012)[0] - P) / .012; return P.astype(np.float32), V.astype(np.float32), np.concatenate([np.ones(s.nc), .16 * np.exp(-am * 1.4) * (am > 0)]).astype(np.float32)
class Strand:
    """a finger of water torn out of a splash, seen from the frame that flies with it (flight along +x): a bundle of threads that lead away from each other, ragged at both ends, stretched by the speed they left with, thin skins between them near the root. Threads bead from the tip backwards, beads are drops of very different size, fine satellites fly between them and a veil of mist stays behind"""
    def __init__(s, N, seed=3, threads=30, L=.52, spread=.34, r0=.0058, beads=(20, 56), wav=.020, tail=.7, sat=.30, skin=.16, mist=.10, drops=12000):
        r = np.random.default_rng(seed); s.tail = tail; ns, nk, nm = int(N * sat), int(N * skin), int(N * mist); nl = N - ns - nk - nm; K = threads; s.nl, s.ns, s.nk, s.nm = nl, ns, nk, nm
        ln = L * r.uniform(.22, .92, K) ** .8; ln[0] = L * .9; an = r.uniform(0, 2 * np.pi, K); sl = spread * np.sqrt(r.random(K)); sl[:3] *= .4; M = 256; s.c = c = dict(ln=ln, x0=-L / 2 + r.uniform(0, .42, K) * L, dy=np.cos(an) * sl, dz=np.sin(an) * sl, oy=r.normal(0, .042, K), oz=r.normal(0, .042, K), wy=noise1(K, M, r, 7) + .30 * noise1(K, M, r, 19), wz=noise1(K, M, r, 7) + .30 * noise1(K, M, r, 19), th=np.exp(noise1(K, M, r, 26) * .55), r=r0 * r.lognormal(0, .48, K) * (.55 + .45 * ln / L)); s.wav = wav; s.M = M
        w = c['r'] ** 1.6 * ln; k = r.choice(K, nl, p=w / w.sum()); u = r.random(nl); q = r.normal(size=(nl, 3)); o = q / np.linalg.norm(q, axis=1, keepdims=True) * (r.random(nl) ** (1 / 3))[:, None]; s.k, s.u, s.o = k, u, o
        nb = r.integers(*beads, K); ub = [np.sort(r.random(n) ** .9) for n in nb]; s.ub = np.zeros(nl); s.rb = np.zeros(nl); s.tb = np.zeros(nl); s.vb = np.zeros((nl, 3))
        for i in range(K):
            j0 = np.where(k == i)[0]; b = ub[i]; j = np.abs(u[j0][:, None] - b[None]).argmin(1); lam = np.gradient(b) if len(b) > 2 else np.full(len(b), .1); th = c['r'][i] * c['th'][i][np.minimum((b * M).astype(int), M - 1)] * (.45 + 2.6 * b * (1 - b)) ** .7; rb = np.cbrt(.75 * th ** 2 * np.maximum(np.abs(lam), .01) * ln[i] * 1.5); s.ub[j0] = b[j]; s.rb[j0] = np.clip(rb, .0030, .018)[j]; s.tb[j0] = (np.clip(.50 - .42 * b + r.normal(0, .06, len(b)), .02, .7))[j]; s.vb[j0] = (r.normal(0, .035, (len(b), 3)) * (.4 + b[:, None]))[j]
        s.ks = r.choice(K, ns, p=w / w.sum()); s.us = r.random(ns) ** .8; s.id = r.integers(0, drops, ns); D = r.normal(size=(drops, 3)); s.sv = D * .10 * r.lognormal(0, .5, (drops, 1)); s.su = r.random(drops) ** .7; s.sk = r.choice(K, drops, p=w / w.sum()); s.st = r.uniform(0, .42, drops) * (1.15 - s.su); s.sr = .0027 * r.lognormal(0, .45, drops); q = r.normal(size=(ns, 3)); s.so = q / np.linalg.norm(q, axis=1, keepdims=True) * (r.random(ns) ** (1 / 3))[:, None]
        s.ka = r.integers(0, K, nk); s.kb = (s.ka + 1 + r.integers(0, 2, nk)) % K; s.kw = r.random(nk); s.ku = r.random(nk) ** 1.5 * .75; tn = noise1(64, 64, r, 18); s.kt = tn[(s.ka * 7 + (s.kw * 12).astype(int)) % 64, np.minimum((s.ku * 64).astype(int), 63)] + .3 * r.normal(size=nk); s.jit = r.normal(size=(nk, 3)) * .0016
        s.mq = r.integers(0, nl, nm); s.m0 = r.random(nm); s.tau = r.uniform(.10, .5, nm); s.mt = r.normal(size=(nm, 3)); s.cur = gradnoise(seed + 4, 48, 1, 7, 1.8); s.sh = r.uniform(-1, 1, N) * .012
    def line(s, k, u, t):
        c = s.c; i = np.minimum((u * s.M).astype(int), s.M - 1); x = c['x0'][k] + u * c['ln'][k] * (1 + 1.9 * t); a = u * c['ln'][k] * (1 + 2.4 * t); w = s.wav * (.3 + u) * (1 + 2.2 * t); return np.stack([x, c['oy'][k] + c['dy'][k] * a + c['wy'][k, i] * w, c['oz'][k] + c['dz'][k] * a + c['wz'][k, i] * w], 1), c['r'][k] * c['th'][k, i] * (.45 + 2.6 * u * (1 - u)) ** .7 / np.sqrt(1 + 1.9 * t)
    def pos(s, t):
        p, r = s.line(s.k, s.u, t); b, _ = s.line(s.k, s.ub, t); b = b + s.vb * np.maximum(t - s.tb, 0)[:, None]; c = sm(0, .16, t - s.tb)[:, None]; P = [p * (1 - c) + b * c + s.o * (r * (1 - c[:, 0]) + s.rb * c[:, 0])[:, None]]
        q, _ = s.line(s.sk, s.su, t); am = np.maximum(t - s.st, 0)[:, None]; k = 1 - np.exp(-am / .5); q = q + s.sv * k * .9; q[:, 0] -= (.10 * s.tail * am[:, 0] ** 1.3); P.append(q[s.id] + s.so * s.sr[s.id][:, None])
        a, _ = s.line(s.ka, s.ku, t); b, _ = s.line(s.kb, s.ku, t); w = (s.kw * s.kw * (3 - 2 * s.kw))[:, None]; m = a * (1 - w) + b * w; m[:, 0] -= .05 * np.sin(np.pi * s.kw) * (1 + t); P.append(m + s.jit)
        am = np.maximum(t - s.m0 * .3, 0)[:, None]; q = P[0][s.mq] + s.mt * (.006 + .07 * am); q[:, 0] += (-s.tail * (am - s.tau[:, None] * (1 - np.exp(-am / s.tau[:, None]))))[:, 0]; q += tap(s.cur, q * .9 + np.array([.31 * t, 0, 0])) * (.05 * am); P.append(q); P = np.concatenate(P); P[:, 0] += s.sh * min(1, t * 6); return P, am[:, 0], (t > s.st)[s.id]
    def at(s, t):
        P, am, on = s.pos(t); V = (s.pos(t + .012)[0] - P) / .012; W = np.concatenate([np.ones(s.nl), .8 * on, sm(0, .4, s.kt - (-1.1 + 7.5 * t)) * .5, .13 * np.exp(-am * 1.4) * (am > 0)]); return P.astype(np.float32), V.astype(np.float32), W.astype(np.float32)
SETS = {
    'clump': dict(make=lambda N: Clump(N, seed=5), t0=.075, dur=.85, curve=.85, box=1.7, dens=.085, frames=32, res=(256, 128), grid=(256, 128, 128), mid=True),
    'clump2': dict(make=lambda N: Clump(N, seed=31, tail=1.05, mist=.30, shape=(.24, .062, .062), amp=(.175, .058), sway=.016), t0=.075, dur=.85, curve=.85, box=1.9, dens=.058, frames=32, res=(256, 128), grid=(256, 128, 128), mid=True),
    'strand': dict(make=lambda N: Strand(N, seed=3, threads=34), t0=.02, dur=.85, curve=.85, box=2.2, dens=.024, frames=32, res=(256, 128), grid=(256, 128, 128), mid=True),
    'strand2': dict(make=lambda N: Strand(N, seed=17, threads=46, spread=.42, L=.46, r0=.0050, wav=.024), t0=.02, dur=.85, curve=.85, box=2.2, dens=.024, frames=32, res=(256, 128), grid=(256, 128, 128), mid=True),
    'splash': dict(make=lambda N: Splash(N, seed=11, fingers=230, bead=.0052, beads=(18, 52), wob=.008, sheet=.40, mist=.24, jet=.05), t0=.018, dur=.90, curve=.78, box=1.9, dens=1.0),
    'spray': dict(make=lambda N: Splash(N, seed=23, fingers=260, el=(28, 86), V=(1.6, 4.6), r0=.16, sheet=.14, mist=.56, jet=0.0, wob=.008, bead=.0040, beads=(24, 70), te=.12, asym=.35, mistv=1.7), t0=.03, dur=1.12, curve=.85, box=2.3, dens=1.0),
    'drip': dict(make=lambda N: Splash(N, seed=5, fingers=30, el=(52, 82), V=(1.2, 2.4), r0=.075, sheet=.30, mist=.03, jet=0.0, wob=.012, bead=.0044, beads=(6, 16), te=.03, asym=.22), t0=.018, dur=.46, curve=.85, box=1.1, dens=.13, frames=32, res=(256, 128)) }
SPLAT = '''@WG fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 4194240u; if (i >= u32(U.cnt)) { return; } let a = P[i * 2u]; if (a.w <= 0.0) { return; } let v = P[i * 2u + 1u].xyz; let x = (a.xyz - vec3f(-0.5 * U.box, -0.012 * U.box, -0.5 * U.rn.z * U.rdx)) / U.rdx; let b = vec3i(floor(x - 0.5)); let f = x - 0.5 - vec3f(b);
  for (var c = 0; c < 8; c++) { let q = vec3i(c & 1, (c >> 1u) & 1, c >> 2u); let p = b + q; if (any(p < vec3i(0)) || any(p >= vec3i(U.rn.xyz))) { continue; } let w3 = mix(1.0 - f, f, vec3f(q)); let w = w3.x * w3.y * w3.z * a.w; let j = u32(p.x + i32(U.rn.x) * (p.y + i32(U.rn.y) * p.z)) * 4u; atomicAdd(&D[j], i32(w * 16384.0)); atomicAdd(&D[j + 1u], i32(w * v.x * 2048.0)); atomicAdd(&D[j + 2u], i32(w * v.y * 2048.0)); atomicAdd(&D[j + 3u], i32(w * v.z * 2048.0)); } }'''
TOTEX = '''@WG fn main(@builtin(global_invocation_id) g: vec3u) { let n = vec3u(U.n.xyz); if (any(g >= n)) { return; } let j = (g.x + n.x * (g.y + n.y * g.z)) * 4u; let d = f32(D[j]) / 16384.0; textureStore(oS, g, vec4f(d * U.sc, 0.0, 0.0, 0.0)); textureStore(oV, g, vec4f(vec3f(f32(D[j + 1u]), f32(D[j + 2u]), f32(D[j + 3u])) / 2048.0 / max(d, 1e-3), 0.0)); for (var k = 0u; k < 4u; k++) { D[j + k] = 0; } }'''
def run(g, name, fast=False, frames=64, spp=320, st=None):
    """st keeps the finished frames, so that a bake can go on after the card ran out of memory"""
    st = {} if st is None else st; S = SETS[name]; N = 260000 if fast else 1100000; X = st['X'] = st.get('X') or S['make'](N); frames = S.get('frames', frames); loop = S.get('loop', False); rn = S.get('grid', (256, 256, 256)); rn = tuple(n // 2 for n in rn) if fast else rn; m = rn[0]; mid = S.get('mid', False); box = S['box']; rdx = box / m; D = g.buf(rn[0] * rn[1] * rn[2] * 16); St = g.tex(rn); Vt = g.tex(rn); kS = Kernel(g, 'dsplat', SPLAT, ['P:rarray<vec4f>', 'D:sarray<atomic<i32>>'], ['rn4', 'rdx', 'box', 'cnt'], wg=(64, 1, 1)); kT = Kernel(g, 'dtex', TOTEX, ['D:sarray<i32>', 'oS:w=rgba32float', 'oV:w=rgba32float'], ['n4', 'sc'])
    q = N / (m / 256) ** 3 / 1.1e6; R = SixWay(g, rn, rdx, sigma=f'min(s.x * {S["dens"] * 16.0 / q / box * 1.9:.5f}, .42 / U.dx)', blur=.06); W, H = S.get('res', (256, 256)); W, H = (W // 2, H // 2) if fast else (W, H); T = np.arange(frames) / (frames if loop else frames - 1); times = S['t0'] + S['dur'] * T ** (1 / S['curve']); out = st.setdefault('out', np.zeros((frames, H, W, 12), np.float32)); rect = st.setdefault('rect', np.zeros((frames, 4), np.float32)); ex, ey = st.get('e', (0, 0)); t0 = time.time(); asp = W / H; PB = g.buf(N * 32)
    for i, t in enumerate(times):
        if i < st.get('i', 0): continue
        p, v, w = X.at(t)
        if loop: ex, ey = asp * .5, 1.0; hh = box * .46; view = (0, hh - .012 * box, hh * asp, hh)
        elif mid:   # no ground: the picture grows around the middle of the lump
            on = w > .1; ex = max(ex, float(np.percentile(np.abs(p[on, 0]), 99.3)) + .02, asp * float(np.percentile(np.abs(p[on, 1]), 99.3)) + .04); hw = min(box / 2, ex); hh = hw / asp; view = (0, hh, hw, hh); w = w * (1 - sm(.88, .985, np.abs(p[:, 1]) / hh)); p[:, 1] += hh
        else:
            on = (w > .12) & (p[:, 1] > 0); 
            if on.any(): ex = max(ex, float(np.percentile(np.abs(p[on, 0]), 99.4)) + .03); ey = max(ey, float(np.percentile(p[on, 1], 99.6)) + .04)
            hw = min(box / 2, max(ex, ey / 2 * asp)); hh = hw / asp; view = (0, hh - .006, hw, hh)
        bi = box if loop else min(box, 2.08 * max(view[2], view[3]) + .02); R.dx = bi / m; w = w * (1 - sm(.90, .985, np.abs(p[:, 0]) / view[2])) * (1 - sm(.92, .99, p[:, 1] / (2 * view[3]))) * (1 - sm(.9, .98, np.abs(p[:, 2]) / (bi / 2 * rn[2] / m)));  # the grid follows the picture: fine ligaments stay sharp while the splash is small
        a = np.zeros((N, 8), np.float32); a[:, :3] = p; a[:, 3] = w; a[:, 4:7] = v; g.flush(); g.q.write_buffer(PB, 0, a); kS([PB, D], (min(N, 4194240), -(-N // 4194240)), rn=[*rn, 0], rdx=bi / m, box=bi, cnt=N); kT([D, St, Vt], rn, n=[*rn, 0], sc=(box / bi) ** 3)
        v2 = (view[0], view[1] + .012 * bi, view[2], view[3]); f = R.frame(St, Vt, v2, W, H, spp=72 if fast else spp, alb=.994, g=.70, gb=.18, seed=i + 1, bounces=110); out[i] = f; rect[i] = (0, 0, view[2], view[3]) if mid else view; st['i'] = i + 1; st['e'] = (ex, ey)
        if i % 8 == 0: print(f'  {name} {i:2d}/{frames} t={t:.3f} view={view[2]:.2f}x{view[3]:.2f} a={f[..., 6].max():.2f} cover={(f[..., 6] > .1).mean():.2f} {time.time() - t0:.0f}s', flush=True)
    return dict(data=out, rect=rect, heat=0.0, dur=S['dur'], loop=loop, curve=S['curve'], floor=not mid)
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('names', nargs='+'); p.add_argument('--fast', action='store_true'); p.add_argument('--preview'); p.add_argument('--spp', type=int, default=320); A = p.parse_args(); g = G(); os.makedirs(CACHE, exist_ok=True)
    for nm in (list(SETS) if A.names == ['all'] else A.names):
        st = {}; R = None
        while R is None:
            try: R = run(g, nm, A.fast, spp=A.spp, st=st)
            except Exception as e:
                print('  card lost at frame', st.get('i', 0), str(e).split('\n')[0][:120], flush=True); time.sleep(20)
                try: g = G()
                except Exception: pass
        if A.preview: sheet([shade(R['data'][i], tint=(.96, .98, 1), bg=(.10, .15, .17)) for i in range(0, len(R['data']), max(1, len(R['data']) // 32))], 8, os.path.join(A.preview, f'sim_{nm}.jpg'))
        if not A.fast: np.savez(os.path.join(CACHE, nm + '.npz'), data=R['data'].astype(np.float16), **{k: v for k, v in R.items() if k != 'data'}); print('saved', nm)
