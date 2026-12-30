"""Small exterior parts: mirrors, handles, wipers, plates, lettering, badges, antenna, exhaust, roof sign, light bar."""
from fascia import *
from kernel import _nm, _ring_dense, _greedy
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
FD = (os.environ.get('CARS_ROOT') or os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../../..')) + '/assets_src/vehicles/cars/fonts/'
FONTS = dict(cond='ofl_sairacondensed_SairaCondensed-Bold.ttf', condm='ofl_sairacondensed_SairaCondensed-SemiBold.ttf', semi='ofl_sairasemicondensed_SairaSemiCondensed-Medium.ttf', wide='ofl_michroma_Michroma-Regular.ttf')
_F = {}
def text(s, h, font='cond', track=0., slant=0., curve=5):
    """string -> shapely geometry, cap height h, left aligned at x=0 baseline y=0"""
    if font not in _F: f = TTFont(FD + FONTS[font]); _F[font] = (f, f.getGlyphSet(), f.getBestCmap())
    f, gs, cm = _F[font]; cap = getattr(f['OS/2'], 'sCapHeight', 700) or 700; k = h / cap; x = 0; out = Polygon()
    for chx in s:
        g = cm.get(ord(chx), '.notdef'); pen = DecomposingRecordingPen(gs); gs[g].draw(pen); cs, cur = [], []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo':
                pts = [cur[-1]] + list(a); q = [pts[0]]
                for i in range(1, len(pts) - 1): c = pts[i]; e = pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); s0 = cur[-1]; cur += [((1 - t) ** 2 * s0[0] + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * s0[1] + 2 * t * (1 - t) * c[1] + t * t * e[1]) for t in np.linspace(0, 1, curve + 1)[1:]]
            elif op == 'curveTo': p0 = cur[-1]; p1, p2, p3 = a; cur += [tuple((1 - t) ** 3 * np.array(p0) + 3 * t * (1 - t) ** 2 * np.array(p1) + 3 * t * t * (1 - t) * np.array(p2) + t ** 3 * np.array(p3)) for t in np.linspace(0, 1, curve + 2)[1:]]
            elif op in ('closePath', 'endPath'):
                if len(cur) > 2: cs.append(cur)
        g2 = Polygon()
        for c in cs: q = Polygon(c).buffer(0); g2 = g2.symmetric_difference(q)
        out = out.union(affinity.translate(g2, x, 0)); x += gs[g].width + track * cap
    return affinity.affine_transform(out, [k, slant * k, 0, k, 0, 0])
def cen(g): b = g.bounds; return affinity.translate(g, -(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2)
def emboss(r, ch, g, node, mat, h=.0022, base=.0002, step=.03, walls=True, lod=1, flip=False, uvs=1.):
    """raise (or lay) chart polygons on the surface: text, badges, decals"""
    import mapbox_earcut as ec; lk = np.array([1, 1, 1, 1, .5])      # lock: only thinned with the mirror-safe tolerance
    for pg in geoms(g, 1e-7):
        pg = shapely.geometry.polygon.orient(pg.simplify(.00022 * max(1, Q.h))); rings = [np.array(q.coords)[:-1, :2] for q in [pg.exterior] + list(pg.interiors)]; rings = [np.vstack([np.linspace(a, b, max(1, int(np.linalg.norm(b - a) / step)) + 1)[:-1] for a, b in zip(q, np.roll(q, -1, 0))]) for q in rings]; V = np.concatenate(rings); T = ec.triangulate_float64(V, np.cumsum([len(q) for q in rings]).astype(np.uint32)).reshape(-1, 3).astype(int); P = ch.lift(V); ok = ~np.isnan(P[:, 0]); P = np.nan_to_num(P); N = _nm(ch, V, P); T = T[ok[T].all(1)]
        X = P + N * (h + base); r.add(node, mat, X, N, V * uvs, orient(X, N, T), lod, np.tile(lk, (len(X), 1))); o = 0
        if walls and h > .0004:
            for q in rings:
                n = len(q); i = np.arange(o, o + n); o += n; j = np.roll(i, -1); a, b = X[i], X[j]; e = nrm(b - a); nn = nrm(np.cross(e, N[i])); Y = np.concatenate([a, b, b - N[j] * (h + base), a - N[i] * (h + base)]); NN = np.tile(nn, (4, 1)); k = np.arange(n); t = np.concatenate([np.stack([k, k + n, k + 2 * n], 1), np.stack([k, k + 2 * n, k + 3 * n], 1)]); r.add(node, mat, Y, NN, Y[:, :2], orient(Y, NN, t), 0, np.tile(lk, (len(Y), 1)))
def flat_text(m, node, mat, g, frame, lod=1, off=0.):
    for pg in geoms(g, 1e-7): flat_poly(m, node, mat, pg, frame, lod=lod, off=off)
def place(g, u, v, s=1., rotd=0., mirror=False): g = affinity.scale(g, -s if mirror else s, s, origin=(0, 0)); return affinity.translate(affinity.rotate(g, rotd, origin=(0, 0)), u, v)

def firm(r, k, v=.5):
    """mark the chunks of a Rec from index k on: thinned with the mirror-safe tolerance only (see pack.reduce)"""
    for q in r.c[k:]: col = np.ones((len(q[2]), 5)); col[:, 4] = v; q[7] = col
def handle(c, r, node, z, y, L=.185, mat='paint', w=.0125, proud=.020, slope=0.):
    ch = c.B.cS; t = np.linspace(-1, 1, 25 if Q.h < 1.3 else 9); uv = np.stack([z + t * L / 2, y + slope * t * L / 2], 1); P = ch.lift(uv); N = ch.normal(P); k = int(len(t) / 2); base = P[k] + np.array([0, 0, 1.]) * (P[:, 2] - P[k, 2])[:, None]; base[:, 0] = np.interp(t, [-1, 1], [P[0, 0], P[-1, 0]]); base[:, 1] = P[:, 1]; hgt = proud * (1 - np.abs(t) ** 5) - .006 * np.abs(t) ** 5; X = base + np.array([1., 0, 0]) * hgt[:, None]; k0 = len(r.c); tube(r, node, mat, X, w * (1 - .25 * np.abs(t) ** 6), 14, flat=.46, u0=(0, 1, 0), lod=2); firm(r, k0)
def dish(z, y, w=.155, h=.062, d=.013):
    return lambda zz, yy, X: X - d * np.exp(-(((zz - z) / (w / 2)) ** 4 + ((yy - y) / (h / 2)) ** 4))
def mirror(c, r, z, y, x=None, size=(.200, .128, .125), mat='paint', stalk='sail', ind=True, low='plastic_black', drop=.0):
    """door mirror: x = centre of the head"""
    B = c.B; base = B.on(B.cS, [[z, y]])[0]; x = x or base[0] + .115; ce = np.array([x, y + .02, z + .015]); m = c.m; m.node('mirror_l', 'door_fl', base); m.node('mirror_r', 'door_fr', base * [-1, 1, 1]); a, b, dp = size[0] / 2, size[1] / 2, size[2]; n = Q.seg(44, 12); th = np.linspace(0, 2 * pi, n, endpoint=False); cs, sn = np.cos(th), np.sin(th); S = []
    zz = [-.42, -.40, -.30, -.12, .08, .27, .43, .53, .58]; sc = [.955, .985, 1.0, 1.0, .97, .885, .72, .50, .20]
    for q, s in zip(zz, sc):
        pw = 2 / 3.1; X = a * s * np.sign(cs) * np.abs(cs) ** pw; Y = b * s * np.sign(sn) * np.abs(sn) ** pw; Y = Y * (1 - .16 * (X / a)) + .010 * (X / a); S.append(np.stack([ce[0] + X - .012 * max(q, 0) * 4, ce[1] + Y - .02 * max(q, 0), ce[2] + q * dp - .10 * (X + a) * 1.], 1))
    S = np.array(S); up = Rec(); loft(up, 'mirror_l', mat, S, True, False, True, uvs=1.); k0_ = len(r.c)
    for q in up.c:      # lower part in black
        A_, B_ = split_plane(q[2], q[3], q[4], q[5], (.06, 1., 0.), ce[1] + .06 * ce[0] - b * .50); r.add('mirror_l', mat, *A_[:2], A_[2], A_[3], q[6]); r.add('mirror_l', low, *B_[:2], B_[2], B_[3], q[6])
    firm(r, k0_)
    rim_ = S[0]; c0 = rim_.mean(0); inn = c0 + (rim_ - c0) * .93; deep = inn + np.array([0, 0, .012]); loft(r, 'mirror_l', 'plastic_black', np.array([rim_, inn]), True, flip=False, lod=2); loft(r, 'mirror_l', 'plastic_black', np.array([inn, deep]), True, flip=True, lod=1); X = np.vstack([deep.mean(0), deep]); nn = nrm(np.cross(deep[n // 4] - deep[0], deep[n // 2] - deep[0])); nn = nn * -np.sign(nn[2]); T = np.stack([0 * np.arange(n), np.arange(n) + 1, np.roll(np.arange(n), -1) + 1], 1); NN = np.tile(nn, (n + 1, 1)); r.add('mirror_l', 'mirror', X, NN, X[:, :2], orient(X, NN, T), 2)
    f = np.array([[base[0] - .012, y - .030, z], [base[0] + .025, y - .022, z + .004], [ce[0] - a * .72, ce[1] - b * .62, ce[2] - .010]]); f = smooth3(f, .02); sec = superellipse((0, 0), 1, 1, 2.6, 14); K = [np.stack([np.full(14, p[0]), p[1] + sec[:, 1] * h, p[2] + sec[:, 0] * w], 1) for p, h, w in zip(f, np.linspace(.024, .015, len(f)), np.linspace(.050, .034, len(f)))]; loft(r, 'mirror_l', low, np.array(K), True, lod=2)
    if ind and Q.detail > 1:
        i = [k for k in range(n) if cs[k] > -.55 and abs(sn[k]) < .35 and cs[k] > 0]; i = sorted(range(len(th)), key=lambda k: abs(((th[k] + pi) % (2 * pi)) - pi)); A = np.linspace(-.45, .95, 16); sx = ce[0] + a * A * .93; yy = ce[1] - b * .12 + .010 * A; W = []
        for xx, y_ in zip(sx, yy):      # front face point by nearest loft vertex interpolation
            q = S[4:, :, :].reshape(-1, 3); w = np.exp(-(((q[:, 0] - xx) / .016) ** 2 + ((q[:, 1] - y_) / .016) ** 2)) * (q[:, 2] > ce[2] - .02 - .10 * (xx - ce[0] + a)); W.append([xx, y_, (q[:, 2] * w).sum() / max(w.sum(), 1e-9)])
        W = np.array(W); W = W[W[:, 2] > ce[2] - .2]; W[:, 2] = gaussian_filter1d(W[:, 2], 1.6, mode='nearest') + .0004; c.m.node('light_ind_ml', 'mirror_l', ce); c.m.node('light_ind_mr', 'mirror_r', ce * [-1, 1, 1]); k1_ = len(r.c); tube(r, 'light_ind_ml', 'em_ind', smooth3(W, .014 * Q.h), .0042, 7, lod=1); firm(r, k1_)
_mn = mirname
def _ml(n): return {'light_ind_ml': 'light_ind_mr'}.get(n) or _mn(n)
def wipers(c, spec=((.56, 1.0, .60, 'l'), (-.02, 1.0, .50, 'r'))):
    """arms + blades parked along the bottom of the windshield; pivots left of their blade (LHD tandem)"""
    ch = c.cWS; B = c.B
    for x, _, ln, sd in spec:
        lowy = c.polys['ws'].bounds; yb = lambda u: np.interp(abs(u), *(lambda q: q[np.argsort(q[:, 0])].T)(ch.proj(c.L['ws_bot']) * [1, 1])); g = lambda u, dv, off: (lambda uv: (lambda P: P * [1 if u >= 0 else -1, 1, 1] + ch.normal(P) * [1 if u >= 0 else -1, 1, 1] * off)(ch.lift([[max(abs(u), 1e-3), uv]]))[0])(yb(u) + dv)
        piv = g(x, -.012, .010); n = nrm(ch.normal(ch.lift([[max(abs(x), .001), yb(x)]]))[0] * [1 if x >= 0 else -1, 1, 1]); node = 'wiper_' + sd; R = axis_frame(n); c.hinge(node, 'body', piv, (0, 1, 0), 0, -1.62, R, typ='wiper', demo=0); m = c.m
        us = np.linspace(x - .035, x - .035 - ln, 22 if Q.h < 1.3 else 7); bl = np.array([g(u, .036 + .012 * np.sin(np.linspace(0, pi, len(us))[i]), .0085) for i, u in enumerate(us)]); T, S_, U = frames(bl, n); sweep(m, node, 'rubber', bl, S_, U, fixn(rprof([(-.0025, -.0085), (-.008, .002), (-.004, .008), (.004, .008), (.008, .002), (.0025, -.0085)], 0)), lod=2, cap=True)
        mid_ = bl[len(bl) // 2] + n * .012; arm = smooth3(np.array([piv + n * .012, piv + n * .020 + (mid_ - piv) * .22, piv + n * .016 + (mid_ - piv) * .7, mid_]), .03); T, S_, U = frames(arm, n); sweep(m, node, 'plastic_black', arm, S_, U, fixn(rprof([(-.007, -.003), (-.007, .003), (.007, .003), (.007, -.003)], .0015, 1)), lod=2, cap=True); lathe(m, node, 'plastic_black', [(.024, 0), (.024, .010), (.010, .014), (-.02, .015)], 14, piv, n, r=.003, seg=1, lod=1)
def plate(m, node, P, n, u, w=.300, h=.150, frame=True):
    """number plate: quad with material `plate`, uv 0..1 (u to the reader's right, v down)"""
    n, u = nrm(np.array(n, float)), nrm(np.array(u, float)); v = np.cross(n, u); m.node(node, node_parent(m, node), P); R = np.stack([u, v, n], 1)
    if frame: rbox(m, node, 'plastic_black', P + n * .003, (w + .016, h + .016, .008), .003, 1, R, 2)
    flat_poly(m, node, 'plate', rounded(box(-w / 2, -h / 2, w / 2, h / 2), .008), (P + n * .0078, u, v), uv01=(-w / 2, -h / 2, w / 2, h / 2)); rbox(m, node, 'plate', P + n * .0068, (w - .001, h - .001, .0016), .0006, 1, R, 0) if False else None
    for x in (-.105, .105):
        for y in (-1, 1): lathe(m, node, 'steel', [(.0100, 0), (.0100, .0045), (.0078, .0055)], 8, P + u * x * w / .3 + v * y * h * .42, n, lod=0)
def node_parent(m, node): return {'plate_r': m.plate_r_parent if hasattr(m, 'plate_r_parent') else 'body'}.get(node, 'body')
def fin(c, z, mat='paint', s=1.):
    """shark-fin aerial"""
    P = c.B.on(c.B.cT, [[.0005, z]])[0]; S = []
    for t in np.linspace(0, 1, 9 if Q.h < 1.3 else 4):
        h = .062 * s * t; l0, l1 = -.078 * s + .012 * t, .080 * s - .125 * s * t ** 1.4; w = .021 * s * (1 - t) ** .6 + .0035; a = np.linspace(0, 2 * pi, 18, endpoint=False); x = w * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .9; zz = (l0 + l1) / 2 + (l1 - l0) / 2 * np.cos(a); S.append(np.stack([x, 0 * a + h - .004, zz], 1) + P)
    loft(c.m, 'body', mat, np.array(S), True, False, True, lod=2)
def exhaust(c, tips, zmuf=-1.75, y=.235, muf=(.52, .15, .24)):
    """silencer + pipe along the tunnel + tail pipes [(x,y,z,r[,mat])]"""
    m = c.m; tube(m, 'body', 'steel', smooth3([(0, y - .015, 1.0), (.02, y - .02, .5), (.0, y - .02, -.3), (.06, y - .02, -1.0), (.10, y - .01, zmuf + muf[2] / 2)], .12), .026, 10, lod=1); rbox(m, 'body', 'steel', (0, y, zmuf), muf, .05, 2, lod=2); rbox(m, 'body', 'steel', (.02, y, -.25), (.20, .11, .42), .045, 1, lod=1); out = []
    for t in tips:
        x, yy, z, rr = t[:4]; mt = t[4] if len(t) > 4 else 'chrome'; P = smooth3([(x * .7, y, zmuf), (x, (y + yy) / 2, (zmuf + z) / 2), (x, yy, z + .10), (x, yy, z + .05)], .05); tube(m, 'body', 'steel', P, rr * .8, 10, lod=1); lathe(m, 'body', mt, [(-.10, rr * .8), (-.09, rr), (0, rr), (.001, rr - .003), (-.09, rr - .004)], 22, (x, yy, z), (0, 0, -1.), lod=2); lathe(m, 'body', 'under', [(-.045, rr - .003), (-.05, 0)][::-1], 14, (x, yy, z), (0, 0, -1.), lod=2); out.append([x, yy, z])
    c.info['exhaust'] = [[round(q, 3) for q in o] for o in out]
