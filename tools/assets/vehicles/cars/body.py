"""Implicit car body: lower tub (side/front/rear/top height maps) + greenhouse (side glass / windshield / backlight / roof), blended.
All surfaces are tabulated as C2 bicubic B-splines; evaluation is a numba kernel (~0.1 us / point)."""
import os, copy; os.environ.setdefault('NUMBA_NUM_THREADS', '4')
from kernel import *

@nb.njit(fastmath=True, inline='always')
def _b3(c, a, b):
    n0, n1 = c.shape; a = min(max(a, 1.), n0 - 2.0001); b = min(max(b, 1.), n1 - 2.0001); i = int(a); j = int(b); t = a - i; s = b - j; t1 = 1 - t; s1 = 1 - s
    w0 = t1 * t1 * t1 / 6; w1 = (4 - 6 * t * t + 3 * t * t * t) / 6; w3 = t * t * t / 6; w2 = 1 - w0 - w1 - w3; v0 = s1 * s1 * s1 / 6; v1 = (4 - 6 * s * s + 3 * s * s * s) / 6; v3 = s * s * s / 6; v2 = 1 - v0 - v1 - v3
    return w0 * (v0 * c[i - 1, j - 1] + v1 * c[i - 1, j] + v2 * c[i - 1, j + 1] + v3 * c[i - 1, j + 2]) + w1 * (v0 * c[i, j - 1] + v1 * c[i, j] + v2 * c[i, j + 1] + v3 * c[i, j + 2]) + w2 * (v0 * c[i + 1, j - 1] + v1 * c[i + 1, j] + v2 * c[i + 1, j + 1] + v3 * c[i + 1, j + 2]) + w3 * (v0 * c[i + 2, j - 1] + v1 * c[i + 2, j] + v2 * c[i + 2, j + 1] + v3 * c[i + 2, j + 2])
@nb.njit(fastmath=True, inline='always')
def _b1(c, a, b):
    n0, n1 = c.shape; a = min(max(a, 0.), n0 - 1.0001); b = min(max(b, 0.), n1 - 1.0001); i = int(a); j = int(b); t = a - i; s = b - j; return (c[i, j] * (1 - s) + c[i, j + 1] * s) * (1 - t) + (c[i + 1, j] * (1 - s) + c[i + 1, j + 1] * s) * t
@nb.njit(fastmath=True, inline='always')
def _t1(c, a):
    n = c.shape[0]; a = min(max(a, 0.), n - 1.0001); i = int(a); t = a - i; return c[i] * (1 - t) + c[i + 1] * t
@nb.njit(fastmath=True, inline='always')
def _smx(a, b, r, p):
    u = a + r; v = b + r
    if u > 0 and v > 0: return (u ** p + v ** p) ** (1 / p) - r
    return max(a, b)
@nb.njit(fastmath=True, inline='always')
def _sst(a, b, x): t = min(max((x - a) / (b - a), 0.), 1.); return t * t * t * (t * (6 * t - 15) + 10)
@nb.njit(parallel=True, fastmath=True, cache=True)
def _evalF(P, out, S, Fr, R, T, GS, WS, BL, RF, wS, wF, wR, wT, wG, wW, wB, wO, x0, y0, z0, d, tz, ty, tx, p, rbot, green, mode):
    """tz rows: bot, r_sh, r_rail, r_u, gfloor ; ty rows: r_cf, r_cr, r_a, r_c ; tx rows: r_fb, r_rb, r_wr, r_br"""
    k = 1 / d
    for q in nb.prange(P.shape[0]):
        x = abs(P[q, 0]); y = P[q, 1]; z = P[q, 2]; a = (x - x0) * k; b = (y - y0) * k; c = (z - z0) * k
        fs = (x - _b3(S, c, b)) * _b1(wS, c, b); ff = (z - _b3(Fr, a, b)) * _b1(wF, a, b); fr = (_b3(R, a, b) - z) * _b1(wR, a, b); ft = (y - _b3(T, a, c)) * _b1(wT, a, c)
        f = _smx(fs, ff, _t1(ty[0], b), p); f = _smx(f, fr, _t1(ty[1], b), p); rs = _t1(tz[1], c)
        rt = rs + (_t1(tx[0], a) - rs) * _sst(-.25, .05, ff - fs) if z > 0 else rs + (_t1(tx[1], a) - rs) * _sst(-.25, .05, fr - fs)
        f = _smx(f, ft, rt, p); f = _smx(f, _t1(tz[0], c) - y, rbot, 2.)
        if green and mode != 1:
            gs = (x - _b3(GS, c, b)) * _b1(wG, c, b); w = (z - _b3(WS, a, b)) * _b1(wW, a, b); bl = (_b3(BL, a, b) - z) * _b1(wB, a, b); r = (y - _b3(RF, a, c)) * _b1(wO, a, c)
            g = _smx(gs, w, _t1(ty[2], b), p); g = _smx(g, bl, _t1(ty[3], b), p); rr = _t1(tz[2], c); rr = rr + (_t1(tx[2], a) - rr) * _sst(-.2, .1, w - gs); rr = rr + (_t1(tx[3], a) - rr) * _sst(-.2, .1, bl - gs)
            g = _smx(g, r, rr, p); u = _t1(tz[4], c) + .05 - y      # below the belt the greenhouse tapers away inside the body (no hard lower edge that could show through)
            if u > 0: g += 10. * u * u
            f = g if mode == 2 else -_smx(-f, -g, _t1(tz[3], c), 2.)
        out[q] = f
@nb.njit(fastmath=True, cache=True)
def _evalS(P, out, S, Fr, R, T, GS, WS, BL, RF, wS, wF, wR, wT, wG, wW, wB, wO, x0, y0, z0, d, tz, ty, tx, p, rbot, green, mode):
    """same kernel on one thread: small batches are faster without waking the pool"""
    k = 1 / d
    for q in range(P.shape[0]):
        x = abs(P[q, 0]); y = P[q, 1]; z = P[q, 2]; a = (x - x0) * k; b = (y - y0) * k; c = (z - z0) * k
        fs = (x - _b3(S, c, b)) * _b1(wS, c, b); ff = (z - _b3(Fr, a, b)) * _b1(wF, a, b); fr = (_b3(R, a, b) - z) * _b1(wR, a, b); ft = (y - _b3(T, a, c)) * _b1(wT, a, c)
        f = _smx(fs, ff, _t1(ty[0], b), p); f = _smx(f, fr, _t1(ty[1], b), p); rs = _t1(tz[1], c)
        rt = rs + (_t1(tx[0], a) - rs) * _sst(-.25, .05, ff - fs) if z > 0 else rs + (_t1(tx[1], a) - rs) * _sst(-.25, .05, fr - fs)
        f = _smx(f, ft, rt, p); f = _smx(f, _t1(tz[0], c) - y, rbot, 2.)
        if green and mode != 1:
            gs = (x - _b3(GS, c, b)) * _b1(wG, c, b); w = (z - _b3(WS, a, b)) * _b1(wW, a, b); bl = (_b3(BL, a, b) - z) * _b1(wB, a, b); r = (y - _b3(RF, a, c)) * _b1(wO, a, c)
            g = _smx(gs, w, _t1(ty[2], b), p); g = _smx(g, bl, _t1(ty[3], b), p); rr = _t1(tz[2], c); rr = rr + (_t1(tx[2], a) - rr) * _sst(-.2, .1, w - gs); rr = rr + (_t1(tx[3], a) - rr) * _sst(-.2, .1, bl - gs)
            g = _smx(g, r, rr, p); u = _t1(tz[4], c) + .05 - y      # below the belt the greenhouse tapers away inside the body (no hard lower edge that could show through)
            if u > 0: g += 10. * u * u
            f = g if mode == 2 else -_smx(-f, -g, _t1(tz[3], c), 2.)
        out[q] = f
class Body:
    """spec functions (metres; ax=|x|): side(z,y)->half width | front(x,y)->z | rear(x,y)->z | top(x,z)->y | bot(z)->y
      gside(z,y) | ws(x,y)->z | bl(x,y)->z | roof(x,z)->y   (greenhouse; gside None = open car)
      radii: r_cf(y) r_cr(y) r_a(y) r_c(y); r_sh(z) r_rail(z) r_u(z) gfloor(z); r_fb(x) r_rb(x) r_wr(x) r_br(x); r_bot const.  extra(f,x,y,z,P) = python post-hook"""
    def __init__(s, **k):
        d = dict(p=2.4, r_cf=.28, r_cr=.24, r_sh=.05, r_fb=.09, r_rb=.05, r_bot=.03, r_a=.09, r_c=.16, r_rail=.1, r_wr=.12, r_br=.14, r_u=.012, sm_side=(.012, .004), sm_f=(.006, .006), sm_t=(.008, .008), zr=(-3., 3.), yr=(-.05, 2.05), extra=None, gfloor=.85, gside=None, d=.005); d.update(k); s.__dict__.update(d)
        z0, z1 = s.zr; y0, y1 = s.yr; D = s.d; xr = (-.12, 1.25); ab = np.abs
        s.S = HMap(s.side, z0, z1, y0, y1, D, s.sm_side); s.Fr = HMap(lambda x, y: s.front(ab(x), y), *xr, y0, y1, D, s.sm_f); s.R = HMap(lambda x, y: s.rear(ab(x), y), *xr, y0, y1, D, s.sm_f); s.T = HMap(lambda x, z: s.top(ab(x), z), *xr, z0, z1, D, s.sm_t); g = s.gside is not None
        if g: s.GS = HMap(s.gside, z0, z1, y0, y1, D, (.01, .006)); s.WS = HMap(lambda x, y: s.ws(ab(x), y), *xr, y0, y1, D, (.006, .006)); s.BL = HMap(lambda x, y: s.bl(ab(x), y), *xr, y0, y1, D, (.006, .006)); s.RF = HMap(lambda x, z: s.roof(ab(x), z), *xr, z0, z1, D, (.006, .006))
        else: s.GS, s.WS, s.BL, s.RF = s.S, s.Fr, s.R, s.T
        Z, Y, X = np.arange(z0, z1 + D, D), np.arange(y0, y1 + D, D), np.arange(xr[0], xr[1] + D, D); tab = lambda ks, A: np.ascontiguousarray(np.stack([val(getattr(s, q), A) for q in ks]))
        H = (s.S, s.Fr, s.R, s.T, s.GS, s.WS, s.BL, s.RF); s.args = [np.ascontiguousarray(h.c) for h in H] + [np.ascontiguousarray(h.w.astype(np.float64)) for h in H] + [xr[0], y0, z0, D, tab(('bot', 'r_sh', 'r_rail', 'r_u', 'gfloor'), Z), tab(('r_cf', 'r_cr', 'r_a', 'r_c'), Y), tab(('r_fb', 'r_rb', 'r_wr', 'r_br'), X), s.p, s.r_bot, g]
    def ev(s, P, mode=0): P = np.ascontiguousarray(P, np.float64); o = np.empty(len(P)); (_evalS if len(P) < 6000 else _evalF)(P, o, *s.args, mode); return o
    def F(s, P):
        f = s.ev(P)
        return f if s.extra is None else s.extra(f, np.abs(P[:, 0]), P[:, 1], P[:, 2], P)
    def Flow(s, P): return s.ev(P, 1)
    def Fgreen(s, P): return s.ev(P, 2)
    def charts(s, yref=.55, yc=.72, zref=-.25, phi=12., H=1.6, L=2.4):
        F = s.F; s.cS = Planar(F, (1, 0, 0), (0, 0, 1), (0, 1, 0), 1.2, 0.); s.cF = Planar(F, (0, 0, 1), (1, 0, 0), (0, 1, 0), L + .2, .2); s.cR = Planar(F, (0, 0, -1), (1, 0, 0), (0, 1, 0), L + .25, .2); s.cT = Planar(F, (0, 1, 0), (1, 0, 0), (0, 0, 1), H + .3, .3)
        s.cP = Polar(F, yc, zref); s.cN = Ring(F, yref, phi); s.cQ = Ring(F, yref, 27.); s.cQ.t1 = 1.5; s.cQ.n = 44; s.cS.prep(-L - .1, L + .1, .02, H + .05); s.cP.prep(-L, L, s.cP.vv[0] + .02, s.cP.vv[-1] - .002); s.cN.prep(0, s.cN.L, .02, 1.3); s.cQ.prep(0, s.cQ.L, .05, 1.75); s.cT.prep(0, 1.02, -L, L); s.cG = copy.copy(s.cP); s.cG.F = s.Fgreen; s.cG.tab = None; s.cG.prep(-L, L, 0., s.cP.vv[-1] - .002); s.cF.prep(0, 1., .1, H); s.cR.prep(0, 1., .1, H); return s
    def on(s, ch, uv): P = ch.lift(np.asarray(uv, float)[:, :2]); return P[~np.isnan(P[:, 0])]
