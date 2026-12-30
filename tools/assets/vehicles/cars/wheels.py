"""Wheels: alloy / steel rims as chamfered panels on a surface of revolution, tyres, brake discs, calipers, wheel-well liners."""
from kit import *
from bodywork import geoms, tuck
from kernel import _nm, _ring_dense, _greedy
class Face(Planar):
    def __init__(s, f): Planar.__init__(s, lambda P: (P[:, 0] - f(np.hypot(P[:, 1], P[:, 2]))) * .9, (1, 0, 0), (0, 0, 1), (0, 1, 0), .2, -.2); s.n = 20
def pol(r, a): return np.array([r * math.sin(a), r * math.cos(a)])      # angle from +y towards +z
def spoke(pts, ang=0.):
    """symmetric spoke polygon from [(r, halfwidth[, centre angle offset])]"""
    L, R = [], []
    for p in pts: r, w = p[:2]; a = ang + (p[2] if len(p) > 2 else 0); c = pol(r, a); t = np.array([math.cos(a), -math.sin(a)]); L.append(c - t * w); R.append(c + t * w)
    return Polygon(np.vstack([smooth_path(L, step=.003) if len(L) > 2 else L, (smooth_path(R, step=.003) if len(R) > 2 else np.array(R))[::-1]])).buffer(0)
def rim(m, node, R, W, d):
    """R rim (bead seat) radius, W width.  d: n, hub, ring(inner radius of outer ring), spokes=[fn->polys], face=[(r,x)], mat, depth, holes, cap"""
    f = Crv(*d['face'], dz=.001, ext=.05, sm=.002); ch = Face(f); n = d['n']; Ro = R + .009; hub = Point(0, 0).buffer(d['hub'], quad_segs=24); ring = Point(0, 0).buffer(Ro, quad_segs=48).difference(Point(0, 0).buffer(d['ring'], quad_segs=48)); sp = []
    for k in range(n): sp += [affinity.rotate(p, -360 / n * k, origin=(0, 0)) for p in d['spokes']]
    fu = unary_union([hub, ring] + sp); q = d.get('fil', .007); fu = fu.buffer(q, quad_segs=6).buffer(-2 * q * .7, quad_segs=6).buffer(q * .4, quad_segs=6)
    if d.get('cut'): fu = fu.difference(unary_union([affinity.rotate(p, -360 / n * k, origin=(0, 0)) for k in range(n) for p in d['cut']]))
    ha = pi / n; wedge = Polygon([(0, 0)] + [tuple(pol(.6, a)) for a in np.linspace(-ha, ha, 7)]); sec = fu.intersection(wedge); e = Rec(); nv = [np.array([math.cos(s * ha), -math.sin(s * ha)]) for s in (-1, 1)]
    nof = lambda P, uv: np.minimum(np.abs(uv @ nv[0]), np.abs(uv @ nv[1])) < 6e-5; dep = d.get('depth', .035); ed = d.get('er', .0028)
    for g in geoms(sec, 1e-5): panel(e, ch, g, node, d['mat'], gap=0, er=0, dep=0, h=d.get('h', .024), hmin=.006, atol=9, rnd=0, flange=False, lod=2); pan2(e, ch, g, node, d.get('side', d['mat']), ed, dep, nof)
    for k in range(n): e.emit(m, R=rot((1, 0, 0), 2 * pi / n * k))
    x0 = float(f(np.array(Ro))); xi = x0 - W - .012
    lathe(m, node, d['mat'], [(x0 - .012, Ro - .012), (x0 - .010, Ro + .0005), (x0, Ro + .0005), (x0 + .0008, Ro - .003)][::-1], 56, r=.002, seg=1, lod=2)   # lip return
    lathe(m, node, d.get('barrel', 'alu'), [(xi, R + .006), (xi + .02, R - .010), (xi + W * .45, R - .030), (x0 - .035, R - .014), (x0 - .012, R - .003)][::-1], 44, r=.01, seg=1, lod=1)
    xh = float(f(np.array(.03)))
    if d.get('lugs', 5):
        for k in range(d.get('lugs', 5)):
            a = 2 * pi * (k + .5) / d.get('lugs', 5); p = pol(d.get('pcd', .052), a); xx = float(f(np.array(d.get('pcd', .052)))); lathe(m, node, 'plastic_black', [(xx - .010, .0125), (xx + .0006, .0125), (xx + .0006, .0001)][::-1], 12, (0, p[1], p[0]), lod=0); lathe(m, node, 'chrome', [(xx + .010, 0), (xx + .010, .0085), (xx + .008, .0100), (xx + .0004, .0100)], 6, (0, p[1], p[0]), lod=0)
    cr = d.get('cap', .031); lathe(m, node, d.get('capmat', 'plastic_gloss'), [(xh + .0045, 0), (xh + .004, cr * .7), (xh + .0025, cr), (xh - .006, cr + .001)], 28, r=[0, .02, .002, 0], seg=2, lod=1)
    return xh, f
def pan2(m, ch, g, node, mat, er, dep, nof):
    """chamfer + side walls of a spoke/window outline"""
    from kit import loop_frames
    r = np.array(g.exterior.coords)[:-1]; allr = [np.array(g.exterior.coords)[:-1]] + [np.array(i.coords)[:-1] for i in g.interiors]
    for ri, r in enumerate(allr):
        r = r if (Polygon(r).exterior.is_ccw == (ri == 0)) else r[::-1]; r, lk = _ring_dense(r, .004); P = ch.lift(r); N = ch.normal(P); k = np.arange(len(r)); t0, t1 = nrm(r - np.roll(r, 1, 0)), nrm(np.roll(r, -1, 0) - r); k0 = int(np.argmin((t0 * t1).sum(1))); r, P, N = (np.roll(q, -k0, 0) for q in (r, P, N)); from kernel import _greedy
        idx = _greedy(np.vstack([P, P[:1]]), np.vstack([N, N[:1]]), np.append(np.roll(lk, -k0), True), .03 * Q.h, .0005 * Q.h ** 2, math.cos(math.radians(14 * Q.a)))[:-1]; r, P, N = r[idx], P[idx], N[idx]; n = len(r); e = nrm(np.roll(r, -1, 0) - r); on = np.stack([e[:, 1], -e[:, 0]], 1); mids = (r + np.roll(r, -1, 0)) / 2; ok = ~nof(None, mids)
        ob = nrm(on + np.roll(on, 1, 0)); c = np.clip((ob * on).sum(1), .5, 1); sharp = (on * np.roll(on, 1, 0)).sum(1) < .5
        for i in range(n):
            if not ok[i]: continue
            j = (i + 1) % n; a0 = on[i] if sharp[i] or not ok[i - 1] else ob[i] / c[i]; a1 = on[i] if sharp[j] or not ok[j] else ob[j] / c[j]; A = np.array([a0, a1]); O = np.stack([np.zeros(2), A[:, 1], A[:, 0]], 1); p = P[[i, j]]; q1 = p + O * er - np.array([er * .9, 0, 0]); q2 = q1 + O * dep * .10; q2[:, 0] = q1[:, 0] - dep; no = nrm(O); nn = nrm(no + np.array([1., 0, 0]))
            X = np.vstack([p, q1, q1, q2]); NN = np.vstack([nn, nn, no, no]); T = np.array([[0, 1, 3], [0, 3, 2], [4, 5, 7], [4, 7, 6]]); m.add(node, mat, X, NN, X[:, [2, 1]], orient(X, NN, T), 1)
def tyre(m, node, R, Rr, W, xo=0., grooves=3, mat='tyre', n=50, balloon=1.):
    """R outer radius, Rr rim bead radius, W section width. v coordinate runs outer bead(0) -> inner bead(1); u repeats 4x round (docs)"""
    h = R - Rr; tw = W * .80; pts = [(W * .425, Rr + .002), (W * .468, Rr + .010), (W * .5 * balloon + .001, Rr + h * .36), (W * .5 * balloon + .001, Rr + h * .55), (W * .468, Rr + h * .80), (W * .435, R - .013), (tw / 2, R - .0045)]; s = smooth_path(pts, step=.002); s = resample(s, n=9 if Q.h < 1.3 else 5); top = []
    if grooves and Q.detail > 2:
        for k in range(grooves): x = tw * (.5 - (k + 1) / (grooves + 1)); g = .0045; top += [(x + g, 0), (x + g * .6, .0065), (x - g * .6, .0065), (x - g, 0)]
    crown = lambda x: R - .0045 * (abs(x) / (tw / 2)) ** 2.4; tr = [(x, crown(x) - d) for x, d in top] or [(tw * .25, crown(tw * .25)), (0, R), (-tw * .25, crown(tw * .25))]; prof = np.vstack([s, tr, (s * [-1, 1])[::-1]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([s, [[0, R]]]), axis=0), axis=1))])
    rows = rprof(prof, 0); n = Q.seg(n, 14); a = np.linspace(0, 2 * pi, n + 1); ax, ra, na, nr_ = rows.T; na, nr_ = -na, -nr_
    if (nr_[len(rows) // 2]) < 0: na, nr_ = -na, -nr_
    # v by lateral arc length ignoring grooves
    k = len(s); Ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(s, axis=0), axis=1))]); tot = 2 * Ls[-1] + tw; vv = []
    for x, rr in rows[:, :2]:
        if abs(x) <= tw / 2 + 1e-6 and rr > R - .0125: vv.append(.30 + .40 * (tw / 2 - x) / tw)      # tread always occupies v .30-.70
        else: i = int(np.argmin(np.hypot(s[:, 0] - abs(x), s[:, 1] - rr))); vv.append(.30 * Ls[i] / Ls[-1] if x > 0 else 1 - .30 * Ls[i] / Ls[-1])
    c, si = np.cos(a), np.sin(a); X = np.stack([np.repeat(ax + xo, n + 1), np.outer(ra, c).ravel(), np.outer(ra, si).ravel()], 1); N = np.stack([np.repeat(na, n + 1), np.outer(nr_, c).ravel(), np.outer(nr_, si).ravel()], 1); uv = np.stack([np.tile(a / (2 * pi) * 4, len(rows)), np.repeat(vv, n + 1)], 1); skip = [i for i in range(len(rows) - 1) if np.linalg.norm(rows[i + 1, :2] - rows[i, :2]) < 1e-9]; m.add(node, mat, X, nrm(N), uv, orient(X, N, grid_tris(len(rows), n + 1, False, skip)), 3)
def brake(m, nodew, nodeb, R, xo, hub=.07, cal='alu', fwd=1, drum=False):
    """disc turns with the wheel, caliper stays with the body node"""
    if drum: lathe(m, nodew, 'steel', [(xo + .012, 0), (xo + .012, R * .82), (xo + .004, R), (xo - .045, R)], 32, r=.006, seg=1, lod=1); return
    lathe(m, nodew, 'disc', [(xo + .012, hub), (xo + .012, R), (xo - .012, R), (xo - .012, hub)], 44, lod=1, uvs=(6 / (2 * pi), 8.)); lathe(m, nodew, 'steel', [(xo + .046, 0), (xo + .046, hub * .92), (xo + .010, hub), (xo - .012, hub)], 28, r=.004, seg=1, lod=1)
def caliper(m, node, R, xo, c, ang, mat='alu', w=.05):
    a = np.radians(np.linspace(ang - 24, ang + 24, 7)); S = []
    for t in a:
        e = 1 - .25 * abs((t - math.radians(ang)) / math.radians(24)) ** 3; q = rprof([(-.045, R * .60), (-.045, R * 1.09 * e), (.036, R * 1.09 * e), (.036, R * .60)], [0, .012, .012, 0], 2)[:, :2]; S.append(np.stack([q[:, 0] + xo + c[0], c[1] + q[:, 1] * math.cos(t), c[2] + q[:, 1] * math.sin(t)], 1))
    loft(m, node, mat, np.array(S), False, lod=1)
def well(m, B, za, ya, ra, xin, node='body', depth=None, a0=-28, a1=208):
    """wheel-house liner following the inner face of the fender"""
    a = np.linspace(a0, a1, 237); rr = ra + .012; ok = ya + rr * np.sin(np.radians(a)) > np.array(val(B.bot, za + rr * np.cos(np.radians(a)))) + .002; a0, a1 = a[ok].min(), a[ok].max(); t = np.radians(np.linspace(a0, a1, Q.seg(48, 12))); r = ra + .012; z, y = za + r * np.cos(t), ya + r * np.sin(t); P = B.cS.lift(np.stack([z, y], 1)); xo = np.where(np.isnan(P[:, 0]), np.nanmin(P[:, 0]) - .02, P[:, 0]) - .010; xo = np.minimum(xo, np.nanmedian(xo) + .02); rows = [tuck(B, np.stack([xo, y, z], 1), .008), np.stack([np.minimum(xo * 0 + (xin + .75) / 2, xo - .014), ya + (y - ya) * 1.02, za + (z - za) * 1.02], 1), np.stack([0 * t + xin + .02, ya + (y - ya) * 1.02, za + (z - za) * 1.02], 1), np.stack([0 * t + xin, ya + (y - ya) * .94, za + (z - za) * .94], 1), np.stack([0 * t + xin, 0 * t + ya, 0 * t + za], 1)]
    S = np.array(rows); k, n = S.shape[:2]; c = np.array([0, ya, za]); N = nrm((c - S) * [0, 1, 1]); N[3:] = [1, 0, 0]; X = S.reshape(-1, 3); NN = N.reshape(-1, 3); m.add(node, 'under', X, NN, X[:, [2, 1]], orient(X, NN, grid_tris(k, n)), 2)
RIMS = {}
