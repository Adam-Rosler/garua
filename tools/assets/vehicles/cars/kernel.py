"""CARS geometry kernel (numpy / scipy / shapely).  Frame = glTF/world: +X = car's LEFT, +Y up, +Z forward.  Metres.

Idea: a car body is an implicit solid F(x,y,z)<0 = blend of gently curved "theoretical" surfaces (spline height maps) with
curvature-continuous super-elliptic fillets.  Every visible panel is a polygon in a projection chart, meshed with an adaptive
conforming Delaunay triangulation, lifted onto F=0, and shaded with the analytic gradient -> perfectly smooth highlights.
Panels get real gaps and rounded, returned edges."""
import numpy as np, math
from numpy import pi
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d, spline_filter, spline_filter1d, map_coordinates
from scipy.spatial import Delaunay, cKDTree
import shapely
from shapely.geometry import Polygon, LineString, MultiPolygon, Point, box
from shapely.ops import polygonize, unary_union
from shapely import affinity
import numba as nb

# ---------------------------------------------------------------- quality switch (LOD rebuilds)
class Q:
    h = 1.0      # spacing multiplier
    a = 1.0      # angular tolerance multiplier
    flange = True
    detail = 3   # 3 = everything, 2 = medium, 1 = coarse
    n = .006     # error of the interpolated normal allowed on lacquer (rad), glass: 1.6 times as much
    nb = 5.      # the same along the outlines, as a multiple of n
    @staticmethod
    def seg(n, lo=3): return max(lo, int(round(n / Q.h ** .8)))

# ---------------------------------------------------------------- small maths
def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def sst(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * t * (t * (6 * t - 15) + 10)
def bmp(x, c, w):
    t = np.clip(1 - ((np.asarray(x, float) - c) / w) ** 2, 0, None); return t ** 3
def lerp(a, b, t): return a + (b - a) * t
def smax(a, b, r, p=2.4):
    """intersection of two (approx. signed-distance) solids with a curvature-continuous fillet of set-back r"""
    u = np.maximum(a + r, 0); v = np.maximum(b + r, 0)
    return np.where((u > 0) & (v > 0), (u ** p + v ** p) ** (1 / p) - r, np.maximum(a, b))
def smin(a, b, r, p=2.4): return -smax(-a, -b, r, p)
def rot(axis, ang):
    x, y, z = nrm(np.asarray(axis, float)); c, s = math.cos(ang), math.sin(ang); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def quat_from_mat(m):
    t = np.trace(m)
    if t > 0: s = math.sqrt(t + 1) * 2; q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, .25 * s]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = math.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
        q = [0, 0, 0, 0]; q[i] = .25 * s; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    q = np.array(q); return (q / np.linalg.norm(q)).tolist()

class Crv:
    """1-D C2 curve through (t,v) points; linear extrapolation; optional gaussian smoothing sm (m)."""
    def __init__(s, *pts, sm=0., kind='c', dz=.004, ext=.9):
        a = np.array(sorted(pts, key=lambda q: q[0]), float); z, v = a[:, 0], a[:, 1]
        s.lo = z[0] - ext; n = int((z[-1] + ext - s.lo) / dz) + 2; s.dz = dz; t = s.lo + np.arange(n) * dz
        if len(z) == 1: r = np.full(n, v[0])
        else:
            if len(z) == 2 or kind == 'l': f = lambda q: np.interp(q, z, v); d0 = (v[1] - v[0]) / (z[1] - z[0]); d1 = (v[-1] - v[-2]) / (z[-1] - z[-2])
            else:
                f = CubicSpline(z, v, bc_type='natural') if kind == 'c' else PchipInterpolator(z, v); d0 = float(f(z[0], 1)); d1 = float(f(z[-1], 1))
            r = f(np.clip(t, z[0], z[-1])) + d0 * np.minimum(t - z[0], 0) + d1 * np.maximum(t - z[-1], 0)
        if sm: r = gaussian_filter1d(r, sm / dz, mode='nearest')
        s.c = spline_filter1d(r, order=3, mode='mirror')
    def __call__(s, z):
        z = np.asarray(z, float); return map_coordinates(s.c, [((z - s.lo) / s.dz).ravel()], order=3, prefilter=False, mode='nearest').reshape(z.shape)
    def d(s, z, h=1e-3): return (s(np.asarray(z) + h) - s(np.asarray(z) - h)) / (2 * h)
def C(*a, **k): return Crv(*a, **k)
def val(c, z): return c(z) if callable(c) else np.full(np.shape(z), float(c))

class HMap:
    """height map h(u,v) sampled on a grid, optionally smoothed, evaluated with C2 cubic B-splines; .w = 1/sqrt(1+|grad|^2)"""
    def __init__(s, f, u0, u1, v0, v1, d=.005, sm=(0, 0), wsm=.03):
        s.u0, s.v0, s.d = u0, v0, d; U = np.arange(u0, u1 + d, d); V = np.arange(v0, v1 + d, d); UU, VV = np.meshgrid(U, V, indexing='ij')
        h = np.asarray(f(UU, VV), float)
        if sm[0] or sm[1]: h = gaussian_filter(h, (sm[0] / d, sm[1] / d), mode='nearest')
        gu, gv = np.gradient(h, d, d); s.w = gaussian_filter(1 / np.sqrt(1 + gu ** 2 + gv ** 2), wsm / d, mode='nearest').astype(np.float32)
        s.c = spline_filter(h, order=3, mode='mirror')
    def _c(s, u, v): return [((u - s.u0) / s.d).ravel(), ((v - s.v0) / s.d).ravel()]
    def __call__(s, u, v): u, v = np.broadcast_arrays(u, v); return map_coordinates(s.c, s._c(u, v), order=3, prefilter=False, mode='nearest').reshape(u.shape)
    def wt(s, u, v): u, v = np.broadcast_arrays(u, v); return map_coordinates(s.w, s._c(u, v), order=1, mode='nearest').reshape(u.shape)

def hermite_loft(guides, Z, Y):
    """section loft: guides = [(yc, xc, slope_below, slope_above)] low->high, each a Crv or a number (functions of Z).  slopes = dx/dy"""
    g = [[val(q, Z) for q in gg] for gg in guides]
    X = g[0][1] + g[0][2] * (Y - g[0][0])
    for a, b in zip(g[:-1], g[1:]):
        h = np.maximum(b[0] - a[0], 1e-4); t = (Y - a[0]) / h; m = (t >= 0); t = np.clip(t, 0, 1); t2, t3 = t * t, t * t * t
        X = np.where(m, a[1] * (2 * t3 - 3 * t2 + 1) + a[3] * h * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + b[2] * h * (t3 - t2), X)
    b = g[-1]; return np.where(Y > b[0], b[1] + b[3] * (Y - b[0]), X)

# ---------------------------------------------------------------- 2-D paths
def fillet(pts, closed=False, seg=.004):
    """pts: [(u,v[,r])]; straight polyline with circular-ish (quadratic) corner rounding"""
    P = [np.array(p[:2], float) for p in pts]; R = [p[2] if len(p) > 2 else 0 for p in pts]; n = len(P); out = []
    for i in range(n):
        if (not closed and i in (0, n - 1)) or R[i] <= 0: out.append(P[i][None]); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; da, dc = a - b, c - b; la, lc = np.linalg.norm(da), np.linalg.norm(dc); da /= la; dc /= lc
        ang = math.acos(np.clip(da @ dc, -1, 1)); t = min(R[i] / max(math.tan(ang / 2), 1e-3), la * .49, lc * .49); r = t * math.tan(ang / 2)
        p0, p1 = b + da * t, b + dc * t; bis = nrm(da + dc) if np.linalg.norm(da + dc) > 1e-9 else np.zeros(2); ctr = b + bis * (r / max(math.sin(ang / 2), 1e-6))
        a0 = math.atan2(*(p0 - ctr)[::-1]); a1 = math.atan2(*(p1 - ctr)[::-1]); d = (a1 - a0 + pi) % (2 * pi) - pi; m = max(4, int(abs(d) * r / seg) + 2); th = a0 + d * np.linspace(0, 1, m)
        out.append(np.stack([ctr[0] + r * np.cos(th), ctr[1] + r * np.sin(th)], 1))
    return np.concatenate(out)
def smooth_path(pts, closed=False, step=.004, tension=None):
    """C2 parametric spline through points (chord-length parametrised)"""
    P = np.array([p[:2] for p in pts], float)
    if closed: P = np.vstack([P, P[:1]])
    t = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(P, axis=0), axis=1), 1e-9) ** .5 if tension == 'centripetal' else np.linalg.norm(np.diff(P, axis=0), axis=1))])
    f = CubicSpline(t, P, bc_type='periodic' if closed else 'natural'); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); n = max(8, int(L / step)); q = f(np.linspace(0, t[-1], n + 1)); return q[:-1] if closed else q
def resample(P, step=None, n=None, closed=False):
    P = np.asarray(P, float); Pc = np.vstack([P, P[:1]]) if closed else P; d = np.linalg.norm(np.diff(Pc, axis=0), axis=1); keep = np.concatenate([[True], d > 1e-9]); Pc = Pc[keep]
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Pc, axis=0), axis=1))]); n = n or max(2, int(round(s[-1] / step)) + (0 if closed else 1))
    q = np.linspace(0, s[-1], n, endpoint=not closed); return np.stack([np.interp(q, s, Pc[:, k]) for k in range(P.shape[1])], 1)
def arc(c, r, a0, a1, n=48):
    """angles in degrees; returns points (u,v)"""
    t = np.radians(np.linspace(a0, a1, n)); r = np.broadcast_to(r, (2,)); return np.stack([c[0] + r[0] * np.cos(t), c[1] + r[1] * np.sin(t)], 1)
def superellipse(c, a, b, p=2.6, n=96):
    t = np.linspace(0, 2 * pi, n, endpoint=False); return np.stack([c[0] + a * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / p), c[1] + b * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / p)], 1)
def extend(P, a=.02, b=.02):
    P = np.asarray(P, float); return np.vstack([P[:1] - nrm(P[1:2] - P[:1]) * a, P, P[-1:] + nrm(P[-1:] - P[-2:-1]) * b])
def big(p):
    if p.is_empty: return Polygon()
    return max(p.geoms, key=lambda g: g.area) if hasattr(p, 'geoms') else p
def rounded(p, r): return p.buffer(-r, quad_segs=6).buffer(2 * r, quad_segs=6).buffer(-r, quad_segs=6)
def poly(P): p = Polygon(P); return p if p.is_valid else big(p.buffer(0))

# ---------------------------------------------------------------- ray lifting
def lift_rays(F, O, D, t0, t1, n=26, it=9):
    """first crossing going from t0 (outside) to t1 along D; F(P)->(N,). returns t (nan if none)"""
    N = len(O); ts = np.linspace(t0, t1, n); prev = F(O + D * ts[0]); a = np.full(N, np.nan); b = a.copy(); fa = a.copy(); fb = a.copy(); done = np.zeros(N, bool)
    for k in range(1, n):
        idx = np.flatnonzero(~done)
        if not len(idx): break
        v = F(O[idx] + D[idx] * ts[k]); hit = (v <= 0) & (prev[idx] > 0); h = idx[hit]
        a[h], b[h], fa[h], fb[h] = ts[k - 1], ts[k], prev[h], v[hit]; done[h] = True; prev[idx] = v
    ok = np.flatnonzero(done); A, B, FA, FB = a[ok], b[ok], fa[ok], fb[ok]; o, d = O[ok], D[ok]
    for _ in range(4):   # bisection first (robust on sharp features) ...
        m = (A + B) / 2; f = F(o + d * m[:, None]); s = f > 0; A = np.where(s, m, A); FA = np.where(s, f, FA); B = np.where(s, B, m); FB = np.where(s, FB, f)
    side = np.zeros(len(ok))
    for _ in range(it):  # ... then Illinois regula falsi
        m = np.where(np.abs(FA - FB) > 1e-15, (A * FB - B * FA) / np.where(np.abs(FA - FB) > 1e-15, FB - FA, 1), (A + B) / 2); m = np.where((m - A) * (m - B) <= 0, m, (A + B) / 2)
        f = F(o + d * m[:, None]); s = f > 0
        FB = np.where(s & (side == 1), FB / 2, FB); FA = np.where(~s & (side == -1), FA / 2, FA)
        A = np.where(s, m, A); FA = np.where(s, f, FA); B = np.where(s, B, m); FB = np.where(s, FB, f); side = np.where(s, 1, -1)
    t = np.full(N, np.nan); t[ok] = m; return t
def grad(F, P, h=4e-4):
    G = np.empty_like(P)
    for k in range(3): e = np.zeros(3); e[k] = h; G[:, k] = F(P + e) - F(P - e)
    return nrm(G)

class Chart:
    """projection chart: lift(uv)->P on F=0, proj(P)->uv.  A cached ray-length table gives fast bracketed lifts."""
    F = None; tab = None
    def prep(s, u0, u1, v0, v1, d=.012):
        nu, nv = int((u1 - u0) / d) + 2, int((v1 - v0) / d) + 2; u, v = np.meshgrid(u0 + np.arange(nu) * d, v0 + np.arange(nv) * d, indexing='ij'); O, D = s.rays(np.stack([u.ravel(), v.ravel()], 1)); s.tab = (u0, v0, d, lift_rays(s.F, O, D, s.t0, s.t1, s.n).reshape(nu, nv)); return s
    def _t(s, uv):
        O, D = s.rays(uv); t = np.full(len(uv), np.nan); rest = np.ones(len(uv), bool)
        if s.tab is not None and len(uv) > 40:
            u0, v0, d, T = s.tab; a, b = (uv[:, 0] - u0) / d, (uv[:, 1] - v0) / d; i, j = np.floor(np.nan_to_num(a, nan=-9)).astype(int), np.floor(np.nan_to_num(b, nan=-9)).astype(int); ok = (i >= 0) & (j >= 0) & (i < T.shape[0] - 1) & (j < T.shape[1] - 1); k = np.flatnonzero(ok); i, j = i[k], j[k]; q = np.stack([T[i, j], T[i + 1, j], T[i, j + 1], T[i + 1, j + 1]], 1); lo, hi = q.min(1), q.max(1); g = (hi - lo) < .03; k, lo, hi = k[g], lo[g], hi[g]; m = .0025 + .35 * (hi - lo); A, B = lo - m, hi + m
            if len(k):
                o, dd = O[k], D[k]; FA, FB = s.F(o + dd * A[:, None]), s.F(o + dd * B[:, None]); g = (FA > 0) & (FB <= 0); k, o, dd, A, B, FA, FB = k[g], o[g], dd[g], A[g], B[g], FA[g], FB[g]; side = np.zeros(len(k)); M = A
                for _ in range(6):
                    den = FB - FA; M = np.where(np.abs(den) > 1e-15, (A * FB - B * FA) / np.where(np.abs(den) > 1e-15, den, 1), (A + B) / 2); f = s.F(o + dd * M[:, None]); p = f > 0
                    FB = np.where(p & (side == 1), FB / 2, FB); FA = np.where(~p & (side == -1), FA / 2, FA); A = np.where(p, M, A); FA = np.where(p, f, FA); B = np.where(p, B, M); FB = np.where(p, FB, f); side = np.where(p, 1, -1)
                t[k] = M; rest[k] = False
        r = np.flatnonzero(rest & ~np.isnan(uv).any(1))
        if len(r): t[r] = lift_rays(s.F, O[r], D[r], s.t0, s.t1, s.n)
        return O + D * t[:, None]
    def lift(s, uv, off=0.):
        P = s._t(np.asarray(uv, float).reshape(-1, 2))
        if np.any(off): P = P + s.normal(P) * (np.reshape(off, (-1, 1)) if np.ndim(off) else off)
        return P
    def normal(s, P): return grad(s.F, P)
class Disp(Chart):
    """displaced copy of a chart: P = base + N*d(uv,P); flip=True gives inward facing normals (linings)"""
    def __init__(s, base, d, flip=False): s.b = base; s.d = d if callable(d) else (lambda uv, P: d); s.flip = flip
    def lift(s, uv, off=0.): uv = np.asarray(uv, float).reshape(-1, 2); P = s.b.lift(uv); n = s.b.normal(np.nan_to_num(P)); return P + n * (np.reshape(np.broadcast_to(s.d(uv, P), (len(P),)), (-1, 1)) + off)
    def nuv(s, uv):
        e = 1.5e-3; a, b, c, d = (s.lift(uv + q) for q in ([e, 0], [-e, 0], [0, e], [0, -e])); n = nrm(np.cross(a - b, c - d)); r = s.b.normal(np.nan_to_num(s.b.lift(uv))); n = np.where(((n * r).sum(1) < 0)[:, None], -n, n); n = np.where(np.isnan(n), r, n); return -n if s.flip else n
    def normal(s, P): return s.nuv(s.proj(P))
    def proj(s, P): return s.b.proj(P)
class Planar(Chart):
    """parallel projection. d = unit vector towards the viewer, u/v = picture axes"""
    n = 40
    def __init__(s, F, d, u, v, t0, t1, org=(0, 0, 0)): s.F = F; s.d, s.u, s.v = (nrm(np.array(q, float)) for q in (d, u, v)); s.t0, s.t1 = -t0, -t1; s.org = np.array(org, float)
    def rays(s, uv): return s.org + uv[:, :1] * s.u + uv[:, 1:2] * s.v, np.broadcast_to(-s.d, (len(uv), 3))
    def proj(s, P): Pp = np.asarray(P) - s.org; return np.stack([Pp @ s.u, Pp @ s.v], 1)
class Polar(Chart):
    """rays from a longitudinal axis (0,yc,z). u = z, v = arc length of the section at zref (v=0 on the horizontal)"""
    n = 30
    def __init__(s, F, yc, zref, rmax=1.7, a0=-75, a1=90.5):
        s.F = F; s.yc = yc; s.t0, s.t1 = 0., rmax - .02; s.rmax = rmax; th = np.radians(np.linspace(a0, a1, 700)); d = np.stack([np.cos(th), np.sin(th), 0 * th], 1); O = np.array([0, yc, zref]) + d * rmax
        t = lift_rays(F, O, -d, 0, rmax - .02, 60); r = gaussian_filter1d(rmax - t, 12, mode='nearest'); ds = np.sqrt(np.gradient(r) ** 2 + (r * np.gradient(th)) ** 2); v = np.cumsum(ds); v -= np.interp(0, th, v); s.th, s.vv = th, v
    def rays(s, uv):
        th = np.interp(uv[:, 1], s.vv, s.th); d = np.stack([np.cos(th), np.sin(th), 0 * th], 1); O = np.stack([0 * th, 0 * th + s.yc, uv[:, 0]], 1) + d * s.rmax; return O, -d
    def proj(s, P): P = np.asarray(P); return np.stack([P[:, 2], np.interp(np.arctan2(P[:, 1] - s.yc, P[:, 0]), s.th, s.vv)], 1)
class Ring(Chart):
    """rays perpendicular to the (smoothed) plan outline at height y0, tilted up by phi. u = arc length from front centre (0) round the +X side to rear centre, v = height on the outline cylinder"""
    n = 30
    def __init__(s, F, y0, phi=0., sm=.05, reach=.35, plan=None):
        s.F = F; s.phi = math.radians(phi); s.reach = reach; s.t0, s.t1 = 0, 2 * reach + .25
        if plan is None:
            th = np.linspace(0, pi, 1801); d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); O = np.array([0, y0, 0]) + d * 3.4; t = lift_rays(F, O, -d, 0, 3.35, 160); P = (O - d * t[:, None])[:, [0, 2]]
        else: P = np.asarray(plan, float)
        P = resample(P, .01); full = np.vstack([P[::-1] * [-1, 1], P[1:], (P[::-1] * [-1, 1])[1:]]); full = gaussian_filter1d(full, sm / .01, axis=0, mode='nearest'); m = len(P); G = full[m - 1:2 * m - 1]
        ds = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=1))]); T = np.gradient(G, ds, axis=0); T = nrm(T); s.G, s.a, s.L = G, ds, ds[-1]; s.Nn = np.stack([-T[:, 1], T[:, 0]], 1)
        s.Nn[0] = [0, 1]; s.Nn[-1] = [0, -1]; s.tree = cKDTree(G)
    def _at(s, a): return np.stack([np.interp(a, s.a, s.G[:, k]) for k in (0, 1)], 1), nrm(np.stack([np.interp(a, s.a, s.Nn[:, k]) for k in (0, 1)], 1))
    def rays(s, uv):
        g, n = s._at(uv[:, 0]); c, si = math.cos(s.phi), math.sin(s.phi); D = np.stack([n[:, 0] * c, np.full(len(n), si), n[:, 1] * c], 1); O = np.stack([g[:, 0], uv[:, 1], g[:, 1]], 1); return O + D * s.reach, -D
    def proj(s, P):
        P = np.asarray(P, float); q = P[:, [0, 2]]; _, i = s.tree.query(q); a = s.a[i]
        for _ in range(12): g, n = s._at(a); t = np.stack([n[:, 1], -n[:, 0]], 1); da = ((q - g) * t).sum(1); a = np.clip(a + np.clip(da, -.05, .05) * .8, 0, s.L)
        g, n = s._at(a); dist = ((q - g) * n).sum(1); return np.stack([a, P[:, 1] - dist * math.tan(s.phi)], 1)

# ---------------------------------------------------------------- region meshing
@nb.njit(cache=True)
def _greedy(P, N, lock, hmax, ctol, cosa, ntol=9.):
    n = len(P); keep = [0]; i = 0
    while i < n - 1:
        j = i + 1; best = i + 1
        while j < n:
            d = P[j] - P[i]; L = math.sqrt((d ** 2).sum())
            if L > hmax: break
            if (N[i] * N[j]).sum() < cosa: break
            ok = True
            if L > 1e-9:
                u = d / L
                for k in range(i + 1, j):
                    e = P[k] - P[i]; t = (e * u).sum(); q = e - t * u
                    if (q ** 2).sum() > ctol * ctol: ok = False; break
                    if ntol < 1.:      # normal between the two ends must follow the straight blend, otherwise reflections kink
                        w = t / L; m = N[k] - (N[i] * (1 - w) + N[j] * w)
                        if (m ** 2).sum() > ntol * ntol: ok = False; break
            if not ok: break
            best = j
            if lock[j]: break
            j += 1
        keep.append(best); i = best
    return np.array(keep)
def _nm(ch, uv, P): return ch.nuv(uv) if isinstance(ch, Disp) else ch.normal(P)
def _ring_dense(r, step):
    r = np.asarray(r, float)
    if np.allclose(r[0], r[-1]): r = r[:-1]
    d = np.linalg.norm(r - np.roll(r, 1, 0), axis=1); r = r[d > 1e-7]; nx = np.roll(r, -1, 0); a, b = r - np.roll(r, 1, 0), nx - r; c = (nrm(a) * nrm(b)).sum(1); out, lk = [], []
    for p, q, cc in zip(r, nx, c):
        n = max(1, int(math.ceil(np.linalg.norm(q - p) / step))); out.append(p + (q - p) * (np.arange(n) / n)[:, None]); l = np.zeros(n, bool); l[0] = cc < .92; lk.append(l)
    return np.concatenate(out), np.concatenate(lk)
def pull_in(ch, uv, P, outer=True, st=.003, n=14):
    """outline points that miss the body (e.g. below the tuck-under of a bumper) move inwards until they hit it; the shift is smoothed along the outline"""
    bad = np.isnan(P[:, 0])
    if not bad.any() or bad.mean() > .5: return uv, P
    t = nrm(np.roll(uv, -1, 0) - np.roll(uv, 1, 0)); inn = np.stack([-t[:, 1], t[:, 0]], 1) * (1 if Polygon(uv).exterior.is_ccw == outer else -1); s = np.zeros(len(uv)); b = np.flatnonzero(bad); lo = np.zeros(len(b)); hi = np.full(len(b), np.nan)
    for k in range(1, n + 1):
        w = np.isnan(hi)
        if not w.any(): break
        ok = ~np.isnan(ch.lift(uv[b[w]] + inn[b[w]] * st * k)[:, 0]); i = np.flatnonzero(w); hi[i[ok]] = st * k; lo[i[~ok]] = st * k
    for _ in range(5): m = (lo + hi) / 2; ok = ~np.isnan(ch.lift(uv[b] + inn[b] * np.nan_to_num(m)[:, None])[:, 0]); hi = np.where(ok & ~np.isnan(hi), m, hi); lo = np.where(ok, lo, np.nan_to_num(m, nan=9.))
    s[b] = np.nan_to_num(hi + .0012); from scipy.ndimage import maximum_filter1d; s = gaussian_filter1d(maximum_filter1d(s, 7, mode='wrap'), 2., mode='wrap'); q = uv + inn * s[:, None]; m = s > 1e-5; P = P.copy(); P[m] = ch.lift(q[m]); return np.where(m[:, None], q, uv), P
def _snap_rows(uv, lk, feats):
    """feature rows flagged with a 5th entry end in a fixed outline vertex: the crossing points are inserted into the dense outline"""
    for f in feats:
        if len(f) < 5 or not f[4]: continue
        l = resample(np.asarray(f[0], float), .004); t = nrm(np.gradient(l, axis=0)); nn = np.stack([-t[:, 1], t[:, 0]], 1); _, k = cKDTree(l).query(uv); e = uv - l[k]; d = (e * nn[k]).sum(1); a = np.abs((e * t[k]).sum(1)); w = max(map(abs, f[1])) + .012; ok = (np.abs(d) < w) & (a < .006); ins = []
        for o in f[1]:
            s = d - o; s2 = np.roll(s, -1)
            for i in np.flatnonzero(ok & np.roll(ok, -1) & ((s < 0) != (s2 < 0))):
                q = s[i] / (s[i] - s2[i]); j = (i + 1) % len(uv); L_ = np.linalg.norm(uv[j] - uv[i])
                if min(q, 1 - q) * L_ < 9e-4: lk[i if q < .5 else j] = True      # an outline vertex is already there
                else: ins.append((i, q, uv[i] + (uv[j] - uv[i]) * q))
        if not ins: continue
        ins.sort(key=lambda x: (x[0], x[1])); i = np.array([x[0] + 1 for x in ins]); uv = np.insert(uv, i, np.array([x[2] for x in ins]), 0); lk = np.insert(lk, i, True)
    return uv, lk
def _stations(ch, l, offs, sp, ctol, ntol, fine=6):
    """positions along a feature line: spacing sp where the skin around it is quiet, down to sp / fine where it bends (handle dishes, wheel arches)"""
    f = resample(l, sp / fine); n = len(f)
    if n < 4: return resample(l, sp)
    t = nrm(np.gradient(f, axis=0)); nn = np.stack([-t[:, 1], t[:, 0]], 1); q = (f[None] + nn[None] * np.asarray(offs, float)[:, None, None]).reshape(-1, 2); P = ch.lift(q); bad = np.isnan(P[:, 0]); N = _nm(ch, q, np.nan_to_num(P)).copy(); N[bad] = np.nan; P, N = P.reshape(-1, n, 3), N.reshape(-1, n, 3); keep = [0]; i = 0
    while i < n - 1:
        best = i + 1
        for j in range(i + 2, min(i + fine, n - 1) + 1):
            w = ((np.arange(i + 1, j) - i) / (j - i))[None, :, None]; e, m = (np.linalg.norm(A[:, i + 1:j] - A[:, i:i + 1] * (1 - w) - A[:, j:j + 1] * w, axis=2) for A in (P, N))
            if np.nan_to_num(e).max() > ctol or np.nan_to_num(m).max() > ntol: break
            best = j
        keep.append(best); i = best
    return f[keep]
def _band(l, offs):
    """how far points lie outside the band covered by a bundle of feature rows along polyline l (each side has its own width)"""
    l = np.asarray(l, float); g = LineString(l); t = nrm(np.gradient(l, axis=0)); nn = np.stack([-t[:, 1], t[:, 0]], 1); kd = cKDTree(l); lo, hi = max(0., -min(offs)), max(0., max(offs))
    def f(p):
        if not len(p): return np.zeros(0)
        i = kd.query(p)[1]; return shapely.distance(shapely.points(p), g) - np.where(((p - l[i]) * nn[i]).sum(1) > 0, hi, lo)
    return f
def mesh_region(ch, pg, h=.045, hmin=.007, atol=7., ctol=.0003, feats=(), hb=None, off=0., step=.004, warp=None, ntol=None):
    """adaptive conforming triangulation of polygon pg (chart coords). feats=[(polyline_uv, [offsets], spacing)] aligned feature rows.
    warp: metric used for the triangulation only (stretches narrow bands so that long thin rows survive)
    ntol: largest error (rad) of the interpolated normal inside a cell: keeps the borders of mirror reflections smooth
    returns uv, P, N, tri, loops[(index array, is_hole)]"""
    h, hb, atol, ctol, hmin = h * Q.h, (hb or h) * Q.h, atol * Q.a, ctol * Q.h ** 2, hmin * Q.h
    pg = big(pg); shapely.prepare(pg); rings = [pg.exterior.coords] + [i.coords for i in pg.interiors if Polygon(i).area > 1e-6]; U, loops, dense = [], [], []; n0 = 0
    for ri, r in enumerate(rings):
        uv, lk = _snap_rows(*_ring_dense(np.array(r)[:, :2], step), feats); P = ch.lift(uv); uv, P = pull_in(ch, uv, P, ri == 0); bad = np.isnan(P[:, 0]); uv, lk, P = uv[~bad], lk[~bad], P[~bad]
        if len(uv) < 3: continue
        N = _nm(ch, uv, P); k0 = int(np.argmax(lk)) if lk.any() else 0; uv, lk, P, N = (np.roll(q, -k0, 0) for q in (uv, lk, P, N))
        uvc, lkc, Pc, Nc = (np.concatenate([q, q[:1]]) for q in (uv, lk, P, N)); k = _greedy(Pc, Nc, lkc, hb, ctol, math.cos(math.radians(atol)), 9. if ntol is None else ntol * Q.nb)[:-1]
        if len(k) < 3: k = np.linspace(0, len(uv), 4)[:-1].astype(int)
        dense.append([uv, k]);
    # --- interior: quadtree on normal deviation
    x0, y0, x1, y1 = pg.bounds; nx, ny = int((x1 - x0) / h) + 2, int((y1 - y0) / h) + 2; ox, oy = (x0 + x1) / 2 - nx * h / 2, (y0 + y1) / 2 - ny * h / 2
    cx, cy = np.meshgrid(ox + (np.arange(nx) + .5) * h, oy + (np.arange(ny) + .5) * h, indexing='ij'); cells = np.stack([cx.ravel(), cy.ravel()], 1); s = h; pts, sz = [], []
    ft = [_band(f[0], f[1]) for f in feats if len(f[0]) > 1]
    while len(cells):
        m = pg.buffer(s * .75).contains(shapely.points(cells)); cells = cells[m]
        if not len(cells): break
        if s / 2 < hmin: pts.append(cells); sz.append(np.full(len(cells), s)); break
        o = np.array([[0, 0], [-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) * s; q = (cells[:, None] + o).reshape(-1, 2); P = ch.lift(q); N = _nm(ch, q, np.nan_to_num(P)).reshape(-1, 5, 3); P = P.reshape(-1, 5, 3)
        miss_ = np.isnan(P[..., 0]).any(1); c = (N[:, None] * N[:, :, None]).sum(-1).reshape(len(cells), -1); c = np.where(miss_[:, None], 1, c).min(1); sp = c < math.cos(math.radians(atol * 1.35))
        if ntol is not None: sp |= ~miss_ & (np.linalg.norm(N[:, 0] - nrm(N[:, 1:].sum(1)), axis=1) > ntol)
        if len(ft) and s < h * .8:
            for bd in ft: sp &= bd(cells) > s * .6
        pts.append(cells[~sp]); sz.append(np.full((~sp).sum(), s)); cells = (cells[sp][:, None] + np.array([[-.25, -.25], [.25, -.25], [.25, .25], [-.25, .25]]) * s).reshape(-1, 2); s /= 2
    I = np.concatenate(pts) if pts else np.zeros((0, 2)); S = np.concatenate(sz) if sz else np.zeros(0)
    if len(I):
        sh = shapely.points(I); m = pg.contains(sh); I, S = I[m], S[m]; m = shapely.distance(shapely.points(I), pg.boundary) > .33 * S; I, S = I[m], S[m]
    R, Rl = [], []
    for f in feats:
        l = np.asarray(f[0], float)
        if len(l) < 2: continue
        sp = (f[2] if len(f) > 2 else h) * (Q.h if len(f) > 2 else 1); l = _stations(ch, l, f[1], sp, max(ctol, 3e-4), .035 * Q.a); t = nrm(np.gradient(l, axis=0)); nn = np.stack([-t[:, 1], t[:, 0]], 1)
        if len(I): m = _band(l, f[1])(I) > .4 * np.minimum(S, sp); I, S = I[m], S[m]
        for o in f[1]:
            q = l + nn * o; m = pg.contains(shapely.points(q)); q = q[m]
            if len(q): q = q[shapely.distance(shapely.points(q), pg.boundary) > min(.22 * sp, .0045)]; R.append(q); Rl.append(np.full(len(q), len(f) < 4 or bool(f[3])))
    R, Rl = (np.concatenate(R), np.concatenate(Rl)) if R else (np.zeros((0, 2)), np.zeros(0, bool))
    W = warp or (lambda q: q)
    for _ in range(9):
        B = [uv[np.sort(k)] for uv, k in dense]; nb_ = [len(b) for b in B]; b = np.concatenate(B); nxt = np.concatenate([np.roll(np.arange(n), -1) + o for n, o in zip(nb_, np.concatenate([[0], np.cumsum(nb_)[:-1]]))])
        bw = W(b); mid = (bw + bw[nxt]) / 2; rad = np.linalg.norm(bw - bw[nxt], axis=1) / 2; J = np.concatenate([R, I]); m = np.ones(len(J), bool)
        if len(J):
            t = cKDTree(W(J))
            for l in t.query_ball_point(mid, rad * 1.03): m[l] = False
        m_ = m; A = np.concatenate([b, J[m]]); tri = Delaunay(W(A)).simplices; e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1); key = np.unique(e[:, 0].astype(np.int64) * len(A) + e[:, 1])
        be = np.sort(np.stack([np.arange(len(b)), nxt], 1), 1); miss = ~np.isin(be[:, 0].astype(np.int64) * len(A) + be[:, 1], key)
        if not miss.any(): break
        o = 0; ch_ = False
        for d in dense:
            k = np.sort(d[1]); n = len(d[0]); add = []
            for q in np.flatnonzero(miss[o:o + len(k)]):
                i, j = k[q], k[(q + 1) % len(k)]; j = j + n if j <= i else j
                if j - i > 1: add.append(((i + j) // 2) % n)
            o += len(k)
            if add: d[1] = np.unique(np.concatenate([k, add])); ch_ = True
        if not ch_: break
    if miss.any(): print('  mesh_region: %d boundary edges not recovered' % miss.sum(), np.round(b[miss][:3], 3).tolist())
    c = A[tri].mean(1); m = pg.contains(shapely.points(c)); a, b2, c2 = A[tri[:, 0]], A[tri[:, 1]], A[tri[:, 2]]; ar = np.cross(np.c_[b2 - a, np.zeros(len(a))], np.c_[c2 - a, np.zeros(len(a))])[:, 2]; tri = tri[m & (np.abs(ar) > 1e-10)]
    P = ch.lift(A); bad = np.isnan(P[:, 0])
    if bad.any(): tri = tri[~bad[tri].any(1)]; P = np.nan_to_num(P)
    N = _nm(ch, A, P)
    if off: P = P + N * off
    o = 0
    for i, n in enumerate(nb_): loops.append((np.arange(o, o + n), i > 0)); o += n
    mesh_region.rows = len(b) + np.flatnonzero(np.concatenate([Rl, np.zeros(len(I), bool)])[m_]) if len(J) else np.zeros(0, int)      # vertices on feature rows (the reducer must not touch them)
    g = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]); fl = (g * N[tri].sum(1)).sum(1) < 0; tri[fl] = tri[fl][:, [0, 2, 1]]
    return A, P, N, tri, loops

def split_plane(P, N, UV, T, n, d):
    """cut a triangle soup by the plane n.x = d -> ((P,N,UV,T) on the positive side, (...) on the negative side)"""
    s = P @ np.asarray(n, float) - d; out = []
    for sg in (1, -1):
        q = s * sg; V = [P, N, UV]; X = [[], [], []]; tri = []; o = len(P); k = (q[T] >= 0).sum(1); tri.append(T[k == 3])
        for t, c in zip(T[(k > 0) & (k < 3)], k[(k > 0) & (k < 3)]):
            pol = []
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]
                if q[a] >= 0: pol.append(a)
                if (q[a] >= 0) != (q[b] >= 0): w = q[a] / (q[a] - q[b]); [X[j].append(V[j][a] * (1 - w) + V[j][b] * w) for j in range(3)]; pol.append(o); o += 1
            tri += [np.array([[pol[0], pol[i], pol[i + 1]]]) for i in range(1, len(pol) - 1)]
        out.append(tuple(np.vstack([V[j]] + ([np.array(X[j])] if X[j] else [])) for j in range(3)) + (np.concatenate(tri) if tri else np.zeros((0, 3), int),))
    return out

# ---------------------------------------------------------------- mesh store
class Mesh:
    def __init__(s): s.parts = {}; s.nodes = {}; s.order = []
    def node(s, name, parent=None, pivot=(0, 0, 0), R=None, **extra):
        if name not in s.nodes: s.order.append(name)
        s.nodes[name] = dict(parent=parent, pivot=np.array(pivot, float), R=np.eye(3) if R is None else np.array(R, float), extra=extra)
    def add(s, node, mat, P, N, UV, T, lod=3, col=None):
        """lod = coarsest LOD in which this chunk is still present (0..2); coordinates are always car-space"""
        P = np.asarray(P, float); T = np.asarray(T, np.int64).reshape(-1, 3)
        if not len(T): return
        N = np.asarray(N, float); UV = np.zeros((len(P), 2)) if UV is None else np.asarray(UV, float); s.parts.setdefault((node, mat), []).append(dict(P=P, N=N, UV=UV, T=T, lod=lod, col=col))
    def tris(s, node=None): return sum(len(c['T']) for k, l in s.parts.items() for c in l if node is None or k[0] == node)
MIR = {'_ml': '_mr', '_mr': '_ml', '_fl': '_fr', '_rl': '_rr', '_l': '_r', '_fr': '_fl', '_rr': '_rl', '_r': '_l'}
def mirname(n):
    if n in ('bumper_r', 'plate_r', 'axle_r'): return n
    for k in ('_fl', '_rl', '_fr', '_rr', '_ml', '_mr', '_l', '_r'):
        if n.endswith(k): return n[:-len(k)] + MIR[k]
        if k + '_' in n: return n.replace(k + '_', MIR[k] + '_', 1)
    return n
class Rec:
    """records add() calls so that a block of geometry can be mirrored / rotated / instanced"""
    def __init__(s): s.c = []
    def add(s, node, mat, P, N, UV, T, lod=3, col=None): s.c.append([node, mat, np.asarray(P, float), np.asarray(N, float), None if UV is None else np.asarray(UV, float), np.asarray(T, np.int64).reshape(-1, 3), lod, col])
    def emit(s, m, R=None, t=(0, 0, 0), scale=1., node=None, name=lambda n: n, mat=lambda q: q):
        for n, mt, P, N, UV, T, lod, col in s.c:
            P = P * scale; det = 1 if np.ndim(scale) == 0 else np.prod(np.sign(scale)); N2 = N if np.ndim(scale) == 0 else nrm(N / np.array(scale))
            if R is not None: P = P @ np.asarray(R).T; N2 = N2 @ np.asarray(R).T; det *= np.sign(np.linalg.det(R))
            m.add(node or name(n), mat(mt), P + np.array(t, float), N2, UV, T if det > 0 else T[:, [0, 2, 1]], lod, col)
    def both(s, m, uvflip=False):
        """emit as is (+X side) and mirrored (-X side, _l -> _r names)"""
        s.emit(m); s.emit(m, scale=np.array([-1., 1, 1]), name=mirname)

# ---------------------------------------------------------------- generic builders (all return through m.add)
def rprof(pts, r=0., seg=2, closed=False):
    """2-D profile polyline -> rows (a,d,na,nd) with rounded corners; normal = (dy,-dx) i.e. right-hand side of travel. r: number or list per vertex. sharp corners give hard edges"""
    p = np.array([q[:2] for q in pts], float); n = len(p); r = np.broadcast_to(r, (n,)).astype(float).copy(); rows = []; seg = max(1, seg if Q.h < 1.3 else 1)
    idx = range(n + 1) if closed else range(n)
    for i in idx:
        i %= n; has_a = closed or i > 0; has_b = closed or i < n - 1; a = nrm(p[i] - p[i - 1]) if has_a else None; b = nrm(p[(i + 1) % n] - p[i]) if has_b else None
        na = np.array([a[1], -a[0]]) if has_a else None; nb2 = np.array([b[1], -b[0]]) if has_b else None
        if not has_a: rows.append((*p[i], *nb2)); continue
        if not has_b: rows.append((*p[i], *na)); continue
        c = float(np.clip(a @ b, -1, 1)); ang = math.acos(c)
        if r[i] <= 0 or ang < .02:
            if ang < .35: q = nrm(na + nb2); rows.append((*p[i], *q))
            else: rows.append((*p[i], *na)); rows.append((*p[i], *nb2))
            continue
        t = min(r[i] * math.tan(ang / 2), .49 * np.linalg.norm(p[i] - p[i - 1]), .49 * np.linalg.norm(p[(i + 1) % n] - p[i])); rr = t / math.tan(ang / 2); sg = np.sign(a[0] * b[1] - a[1] * b[0]) or 1; ctr = p[i] - a * t - na * rr * sg
        for k in range(seg + 1):
            w = ang * k / seg; co, si = math.cos(w), math.sin(w) * sg; nn = np.array([na[0] * co - na[1] * si, na[0] * si + na[1] * co]); rows.append((*(ctr + nn * rr * sg), *nn))
    return np.array(rows)
def grid_tris(nr, nc, closed_c=False, skip=()):
    """rows x cols vertex grid -> triangles (row-major)"""
    j = np.arange(nc if closed_c else nc - 1); j2 = (j + 1) % nc; out = []
    for i in range(nr - 1):
        if i in skip: continue
        a, b, c, d = i * nc + j, i * nc + j2, (i + 1) * nc + j2, (i + 1) * nc + j; out += [np.stack([a, b, c], 1), np.stack([a, c, d], 1)]
    return np.concatenate(out) if out else np.zeros((0, 3), int)
def orient(P, N, T):
    g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); a = np.linalg.norm(g, axis=1); T = T[a > 1e-13]; g = g[a > 1e-13]; fl = (g * N[T].sum(1)).sum(1) < 0; T = T.copy(); T[fl] = T[fl][:, [0, 2, 1]]; return T
def sweep(m, node, mat, P, A, D, prof, closed=False, lod=3, cap=False, uvs=1., col=None, lock=0):
    """sweep 2-D profile rows (a,d,na,nd) along path P with axes A,D"""
    P, A, D = np.asarray(P, float), np.asarray(A, float), np.asarray(D, float); n = len(P); pr = np.asarray(prof, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); V = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr[:, :2], axis=0), axis=1))])
    if closed: P, A, D = (np.concatenate([q, q[:1]]) for q in (P, A, D)); L = np.append(L, L[-1] + np.linalg.norm(P[-1] - P[-2])); n += 1
    X = (P[None] + pr[:, 0, None, None] * A[None] + pr[:, 1, None, None] * D[None]).reshape(-1, 3); N = nrm(pr[:, 2, None, None] * A[None] + pr[:, 3, None, None] * D[None]).reshape(-1, 3)
    skip = [i for i in range(len(pr) - 1) if np.linalg.norm(pr[i + 1, :2] - pr[i, :2]) < 1e-9]; T = grid_tris(len(pr), n, False, skip); uv = np.stack([np.tile(L, len(pr)), np.repeat(V, n)], 1) * uvs
    if lock: col = np.ones((len(X), 5)); col[:, 4] = np.repeat(np.arange(len(pr)) < lock, n)
    m.add(node, mat, X, N, uv, orient(X, N, T), lod, col)
    if cap and not closed:
        q = [i for i in range(len(pr)) if i == 0 or np.linalg.norm(pr[i, :2] - pr[i - 1, :2]) > 1e-9]; pg = pr[q, :2]
        if np.linalg.norm(pg[0] - pg[-1]) < 1e-9: pg = pg[:-1]
        if len(pg) >= 3:
            import mapbox_earcut as ec
            t = ec.triangulate_float64(pg, np.array([len(pg)], np.uint32)).reshape(-1, 3).astype(int)
            for e, sg in ((0, -1), (n - 1, 1)):
                dr = nrm(P[1] - P[0]) if e == 0 else nrm(P[-1] - P[-2]); X = P[e] + pg[:, :1] * A[e] + pg[:, 1:] * D[e]; N = np.tile(dr * sg, (len(pg), 1)); m.add(node, mat, X, N, pg * uvs, orient(X, N, t), lod, col)
def frames(P, up=(0, 1, 0), closed=False):
    """tangent, side, up' along a path with a reference up vector (or (n,3) ups)"""
    P = np.asarray(P, float); T = nrm(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else nrm(np.gradient(P, axis=0)); U = np.broadcast_to(np.asarray(up, float), P.shape); S = nrm(np.cross(T, U)); return T, S, nrm(np.cross(S, T))
def rmf(P, closed=False, u0=None):
    """rotation minimising frames"""
    P = np.asarray(P, float); T = nrm(np.gradient(P, axis=0)); u = np.asarray(u0, float) if u0 is not None else (np.array([0, 1., 0]) if abs(T[0, 1]) < .9 else np.array([1., 0, 0])); u = nrm(u - T[0] * (u @ T[0])); U = [u]
    for i in range(1, len(P)):
        v1 = P[i] - P[i - 1]; c1 = v1 @ v1; rl = U[-1] - (2 / c1) * (v1 @ U[-1]) * v1; tl = T[i - 1] - (2 / c1) * (v1 @ T[i - 1]) * v1; v2 = T[i] - tl; c2 = v2 @ v2; U.append(nrm(rl - (2 / c2) * (v2 @ rl) * v2 if c2 > 1e-15 else rl))
    U = np.array(U); return T, U, np.cross(T, U)
def tube(m, node, mat, P, r, n=10, cap=True, closed=False, lod=3, flat=1., u0=None, uvs=1., smooth=None):
    """round (or elliptic: flat) tube along P; r scalar or per point"""
    P = np.asarray(P, float)
    if smooth: P = smooth3(P, smooth)
    n = Q.seg(n, 4); T, U, V = rmf(P, u0=u0); r = np.broadcast_to(r, (len(P),)); a = np.linspace(0, 2 * pi, n, endpoint=False)
    if closed: P = np.vstack([P, P[:1]]); U = np.vstack([U, U[:1]]); V = np.vstack([V, V[:1]]); r = np.append(r, r[0]); T = np.vstack([T, T[:1]])
    k = len(P); a1 = np.append(a, 2 * pi); c, s = np.cos(a1), np.sin(a1); X = P[:, None] + r[:, None, None] * (c[None, :, None] * U[:, None] + flat * s[None, :, None] * V[:, None]); N = nrm(c[None, :, None] * flat * U[:, None] + s[None, :, None] * V[:, None]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    uv = np.stack([np.repeat(L, n + 1), np.tile(a1 * r.mean(), k)], 1) * uvs; X, N = X.reshape(-1, 3), np.broadcast_to(N, X.shape).reshape(-1, 3); m.add(node, mat, X, N, uv, orient(X, N, grid_tris(k, n + 1)), lod)
    if cap and not closed:
        for e, sg in ((0, -1), (k - 1, 1)):
            X = np.vstack([P[e], P[e] + r[e] * (np.cos(a)[:, None] * U[e] + flat * np.sin(a)[:, None] * V[e])]); N = np.tile(T[e] * sg, (len(X), 1)); t = np.stack([np.zeros(n, int), np.arange(n) + 1, np.roll(np.arange(n), -1) + 1], 1); m.add(node, mat, X, N, X[:, :2], orient(X, N, t), lod)
def smooth3(P, step=.02, closed=False):
    P = np.asarray(P, float); Pc = np.vstack([P, P[:1]]) if closed else P; t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Pc, axis=0), axis=1))]); f = CubicSpline(t, Pc, bc_type='periodic' if closed else 'natural'); n = max(3, int(t[-1] / (step * Q.h)) + 1); return f(np.linspace(0, t[-1], n + (1 if closed else 0)))[:-1 if closed else None]
def lathe(m, node, mat, prof, n=48, c=(0, 0, 0), axis='x', r=0., seg=2, closed=False, lod=3, a0=0., a1=360., uvs=None, rows=None):
    """revolve profile [(axial, radius)] ; outward normal = right-hand side of travel (dy,-dx). axis x: axial = +X"""
    pr = rprof(prof, r, seg, closed) if rows is None else np.asarray(rows, float); n = Q.seg(n, 8); full = abs(a1 - a0) >= 359.99; k = n + 1; a = np.radians(np.linspace(a0, a1, k)); ca, sa = np.cos(a), np.sin(a)
    ax, ra, na, nr = pr.T; X = np.stack([np.repeat(ax, k), np.outer(ra, ca).ravel(), np.outer(ra, sa).ravel()], 1); N = np.stack([np.repeat(na, k), np.outer(nr, ca).ravel(), np.outer(nr, sa).ravel()], 1)
    V = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr[:, :2], axis=0), axis=1))]); su, sv = uvs or (1 / (2 * pi), 1.); uv = np.stack([np.tile(a, len(pr)) * su, np.repeat(V, k) * sv], 1); skip = [i for i in range(len(pr) - 1) if np.linalg.norm(pr[i + 1, :2] - pr[i, :2]) < 1e-9]
    if not isinstance(axis, str): R = basis(axis); X, N = X @ R.T, N @ R.T
    elif axis == 'y': X, N = X[:, [1, 0, 2]], N[:, [1, 0, 2]]
    elif axis == 'z': X, N = X[:, [1, 2, 0]], N[:, [1, 2, 0]]
    T = grid_tris(len(pr), k, False, skip); m.add(node, mat, X + np.array(c, float), nrm(N), uv, orient(X, N, T), lod)
def basis(ax):
    """3x3 with columns (ax, b, c)"""
    ax = nrm(np.asarray(ax, float)); u = np.array([0, 1., 0]) if abs(ax[1]) < .9 else np.array([0, 0, 1.]); b = nrm(np.cross(u, ax)); return np.stack([ax, b, np.cross(ax, b)], 1)
def loft(m, node, mat, S, closed=True, capa=False, capb=False, lod=3, uvs=1., angle=50., flip=None):
    """skin through sections S (k,n,3); smooth normals from finite differences; closed = sections are closed loops"""
    S = np.asarray(S, float); k, n = S.shape[:2]
    if closed: S = np.concatenate([S, S[:, :1]], 1); n += 1
    du = np.gradient(S, axis=0) if k > 1 else np.zeros_like(S); dv = (np.concatenate([S[:, 1:], S[:, 1:2]], 1) - np.concatenate([S[:, -2:-1], S[:, :-1]], 1)) if closed else np.gradient(S, axis=1); N = np.cross(du, dv); ln = np.linalg.norm(N, axis=2, keepdims=True); N = N / np.maximum(ln, 1e-12)
    ctr = S.mean((0, 1))
    if flip is None: flip = ((S - S.mean(1, keepdims=True)) * N).sum() < 0
    if flip: N = -N
    lu = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S.mean(1), axis=0), axis=1))]); lv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S, axis=1), axis=2).mean(0))]); uv = np.stack([np.repeat(lu, n), np.tile(lv, k)], 1) * uvs
    X, N = S.reshape(-1, 3), N.reshape(-1, 3); m.add(node, mat, X, N, uv, orient(X, N, grid_tris(k, n)), lod)
    for on, e, o in ((capa, 0, 1), (capb, k - 1, k - 2)):
        if on:
            q = S[e][:-1] if closed else S[e]; c = q.mean(0); nn = nrm(np.cross(q[1] - q[0], q[len(q) // 3] - q[0])); nn = nn * np.sign((c - S[o].mean(0)) @ nn or 1); X = np.vstack([c, q]); t = np.stack([np.zeros(len(q), int), np.arange(len(q)) + 1, np.roll(np.arange(len(q)), -1) + 1], 1); NN = np.tile(nn, (len(X), 1)); m.add(node, mat, X, NN, X[:, :2] * uvs, orient(X, NN, t), lod)
def rbox(m, node, mat, c, size, r=.004, seg=2, R=None, lod=3, uvs=1.):
    """box with rounded edges (sphere-swept): c centre, size full extents"""
    c = np.asarray(c, float); hs = np.asarray(size, float) / 2; r = min(r, hs.min() * .999); seg = 1 if Q.h > 1.3 else seg; k = 2 * (seg + 1)
    tn = np.concatenate([np.linspace(-1, 0, seg + 1), np.linspace(0, 1, seg + 1)]); X, N, U, T = [], [], [], []; o = 0   # 45 deg of each edge belongs to each face
    for ax in range(3):
        a, b = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            i, j = np.meshgrid(np.arange(k), np.arange(k), indexing='ij'); n = np.zeros((k * k, 3)); n[:, ax] = sg; n[:, a] = tn[i.ravel()]; n[:, b] = tn[j.ravel()]; n = nrm(n); p = np.zeros((k * k, 3)); p[:, ax] = sg * (hs[ax] - r); p[:, a] = np.where(i.ravel() <= seg, -1, 1) * (hs[a] - r); p[:, b] = np.where(j.ravel() <= seg, -1, 1) * (hs[b] - r); p = p + n * r
            X.append(p); N.append(n); U.append(p[:, [a, b]]); T.append(grid_tris(k, k) + o); o += k * k
    X, N, U, T = map(np.concatenate, (X, N, U, T)); T = orient(X, N, T)
    if R is not None: X, N = X @ np.asarray(R).T, N @ np.asarray(R).T
    m.add(node, mat, X + c, N, U * uvs, T, lod)
_SPH = {}
def _sphere_dirs(n):
    if n not in _SPH:
        D, T = [], []; o = 0; t = np.tan(np.linspace(-pi / 4, pi / 4, n + 1))
        for ax in range(3):
            for sg in (-1, 1):
                i, j = np.meshgrid(t, t, indexing='ij'); d = np.zeros(((n + 1) ** 2, 3)); d[:, ax] = sg; d[:, (ax + 1) % 3] = i.ravel(); d[:, (ax + 2) % 3] = j.ravel(); D.append(nrm(d)); T.append(grid_tris(n + 1, n + 1) + o); o += (n + 1) ** 2
        D, T = np.concatenate(D), np.concatenate(T); _, idx, inv = np.unique(np.round(D, 6), axis=0, return_index=True, return_inverse=True); D = D[idx]; T = inv.ravel()[T]; _SPH[n] = D, orient(D, D, T)
    return _SPH[n]
def blob(m, node, mat, F, c, n=14, rmax=.5, lod=3, uvs=1., R=None, t=(0, 0, 0), clip=None, stretch=(1, 1, 1)):
    """star-shaped implicit solid F(P)<0 around c, sampled on a cube-sphere"""
    D, T = _sphere_dirs(Q.seg(n, 3)); D = nrm(D * np.array(stretch, float)); c = np.asarray(c, float); tt = lift_rays(F, c + D * rmax, -D, 0, rmax * .999, 24); P = c + D * (rmax - np.nan_to_num(tt, nan=rmax * .99))[:, None]; N = grad(F, P); T = orient(P, N, T); uv = P[:, [0, 1]] * uvs
    if clip is not None: T = T[clip(P)[T].all(1)]
    if R is not None: P, N = P @ np.asarray(R).T, N @ np.asarray(R).T
    m.add(node, mat, P + np.array(t, float), N, uv, T, lod)
def flat_poly(m, node, mat, pg, frame, h=None, lod=3, off=0., uvs=1., uv01=None):
    """planar polygon (with holes): frame = (origin, u axis, v axis); normal u x v"""
    import mapbox_earcut as ec
    pg = shapely.geometry.polygon.orient(big(pg)); rings = [np.array(pg.exterior.coords)[:-1, :2]] + [np.array(i.coords)[:-1, :2] for i in pg.interiors]; V = np.concatenate(rings); t = ec.triangulate_float64(V, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3).astype(int); o, u, v = (np.asarray(q, float) for q in frame); n = nrm(np.cross(u, v)); X = o + V[:, :1] * u + V[:, 1:] * v + n * off; N = np.tile(n, (len(X), 1))
    uv = V * uvs if uv01 is None else (V - np.array(uv01[:2])) / (np.array(uv01[2:]) - np.array(uv01[:2]));
    if uv01 is not None: uv[:, 1] = 1 - uv[:, 1]
    m.add(node, mat, X, N, uv, orient(X, N, t), lod)
def extrude(m, node, mat, pg, frame, depth, bev=.001, lod=3, uvs=1., seg=1, sidemat=None, top=True, ctol=.0004):
    """prism from polygon with rounded top edge; top face at +0, body goes along -normal by depth"""
    pg = big(pg); q = pg.buffer(-bev, join_style='mitre') if bev else pg; q = big(q)
    if q.is_empty: return
    q = q.simplify(ctol * Q.h); o, u, v = (np.asarray(k, float) for k in frame); n = nrm(np.cross(u, v))
    if top: flat_poly(m, node, mat, q, frame, lod=lod, uvs=uvs)
    q = shapely.geometry.polygon.orient(q)
    for r in [q.exterior] + list(q.interiors):
        V = np.array(r.coords)[:-1, :2]; e0, e1 = nrm(V - np.roll(V, 1, 0)), nrm(np.roll(V, -1, 0) - V); c = (e0 * e1).sum(1); n0, n1 = np.stack([e0[:, 1], -e0[:, 0]], 1), np.stack([e1[:, 1], -e1[:, 0]], 1); W, A = [], []
        for i in range(len(V)):
            if c[i] > .82: b = nrm(n0[i] + n1[i]); W.append(V[i]); A.append(b / max(b @ n1[i], .5))
            else: W += [V[i], V[i]]; A += [n0[i], n1[i]]
        W, A = np.array(W), np.array(A); P3 = o + W[:, :1] * u + W[:, 1:] * v; A3 = A[:, :1] * u + A[:, 1:] * v; pr = rprof([(0, 0), (bev, 0), (bev, depth)], [0, bev, 0], seg)[(1 if bev else 0):] if bev else rprof([(0, 0), (0, depth)]); sweep(m, node, sidemat or mat, P3, A3, np.tile(-n, (len(P3), 1)), pr, True, lod, uvs=uvs)
