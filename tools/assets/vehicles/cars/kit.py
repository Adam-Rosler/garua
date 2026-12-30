"""Car assembly toolkit: panels with real gaps / returned edges, gutters, view-space lines -> chart polygons."""
from body import *
from types import SimpleNamespace as NS

def third_dir(tri, n, loop):
    """for each loop vertex: mean direction index of the adjacent interior vertex"""
    ed = {}
    for t in tri:
        for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)): ed[(t[a], t[b])] = t[c]; ed[(t[b], t[a])] = t[c]
    return [ed.get((loop[i], loop[(i + 1) % len(loop)]), -1) for i in range(len(loop))]
def loop_frames(P, N, tri, loop):
    """outward in-surface mitred direction for a closed boundary loop"""
    p, n = P[loop], N[loop]; k = len(loop); e = nrm(np.roll(p, -1, 0) - p); ep = np.roll(e, 1, 0); th = third_dir(tri, len(P), loop); bn = np.cross(e, nrm(n + np.roll(n, -1, 0)))
    for i in range(k):
        if th[i] >= 0 and (P[th[i]] - (p[i] + p[(i + 1) % k]) / 2) @ bn[i] > 0: bn[i] = -bn[i]
    bp = np.roll(bn, 1, 0); b = nrm(bn + bp); c = np.clip((b * bn).sum(1), .55, 1); return p, n, nrm(b - n * (b * n).sum(1)[:, None]) / c[:, None]
def inset2(pg, g, sym=None, scale=1.):
    """shapely inset that leaves symmetry lines (u = sym) untouched"""
    if g <= 0: return pg
    if sym is None: return big(pg.buffer(-g * scale, quad_segs=4))
    x0, y0, x1, y1 = pg.bounds; q = unary_union([pg.buffer(1e-6), affinity.scale(pg, -1, 1, origin=(sym, 0))]).buffer(0); q = q.buffer(-g * scale, quad_segs=4); hb = box(sym, y0 - 1, sym + 9, y1 + 1) if (x0 + x1) / 2 > sym else box(sym - 9, y0 - 1, sym, y1 + 1); return big(q.intersection(hb))
def inset3(ch, pg, g, sym=None, step=.006):
    """inset by g metres measured perpendicular to the edge ON THE SURFACE (chart stretch compensated)"""
    if g <= 0: return pg
    two = isinstance(sym, tuple); x0, y0, x1, y1 = pg.bounds; f = pg if sym is None else big(unary_union([pg.buffer(1e-6)] + [affinity.scale(pg, -1, 1, origin=(s, 0)) for s in (sym if two else (sym,))]).buffer(0)); sd = 1 if sym is None or two or (x0 + x1) / 2 > sym else -1
    fold = (lambda uv: uv) if sym is None else (lambda uv: np.stack([sym[1] - np.abs(sym[1] - sym[0] - np.abs(uv[:, 0] - sym[0])), uv[:, 1]], 1)) if two else (lambda uv: np.stack([sym + sd * np.abs(uv[:, 0] - sym), uv[:, 1]], 1)); rings = []
    f = f.simplify(4e-5)
    for i, r in enumerate([f.exterior] + list(f.interiors)):
        uv, lk = _ring_dense(np.array(r.coords)[:, :2], step); uv = uv if Polygon(uv).exterior.is_ccw == (i == 0) else uv[::-1]
        if len(uv) < 4: continue
        e0 = nrm(uv - np.roll(uv, 1, 0)); e1 = np.roll(e0, -1, 0); n0, n1 = np.stack([-e0[:, 1], e0[:, 0]], 1), np.stack([-e1[:, 1], e1[:, 0]], 1); n = nrm(n0 + n1); mit = 1 / np.clip((n * n1).sum(1), .5, 1); t = nrm(e0 + e1); q = uv; h = 1.2e-3; P = ch.lift(fold(q)); Pn, Pt = ch.lift(fold(q + n * h)) - P, ch.lift(fold(q + t * h)) - P; Pt = nrm(Pt); k = np.linalg.norm(Pn - Pt * (Pn * Pt).sum(1)[:, None], axis=1) / h; k = np.where(np.isfinite(k), k, np.nan); k = np.where(np.isnan(k), np.nanmedian(k) if np.isfinite(k).any() else 1., k); w = min(9, len(k) // 3); k = np.convolve(np.concatenate([k[-w:], k, k[:w]]), np.ones(2 * w + 1) / (2 * w + 1), 'valid'); k = np.clip(k, .5, 5)
        rings.append(uv + n * (g / k * mit)[:, None])
    p = Polygon(rings[0], [r for r in rings[1:] if len(r) > 3]); p = big(p if p.is_valid else p.buffer(0))
    if p.is_empty: return p
    if two: return big(p.intersection(box(sym[0], y0 - 1, sym[1], y1 + 1)))
    if sym is not None: p = big(p.intersection(box(sym, y0 - 1, sym + 9, y1 + 1) if sd > 0 else box(sym - 9, y0 - 1, sym, y1 + 1)))
    return p
def panel(m, ch, pg, node, mat, gap=.002, er=.0018, dep=.013, off=0., h=.046, feats=(), sym=None, lod=3, rnd=.003, hb=None, atol=7., fmat=None, uvs=1., noflange=None, ctol=.0003, hmin=.007, flange=True, flod=1, split=None, frows=None, warp=None):
    """surface panel with gap, rounded + returned edge.  m = Rec/Mesh.  split = [(polygon, material)] livery regions (no gap)"""
    if hasattr(pg, 'geoms'): pg = big(pg)
    if pg.is_empty: return None
    if rnd: pg = big(pg if sym is not None else rounded(pg, rnd))
    if flange and any(Polygon(i).area < 6e-4 for i in pg.interiors): pg = Polygon(pg.exterior, [i for i in pg.interiors if Polygon(i).area >= 6e-4])      # pockets where design lines cross
    fl = flange and Q.flange; q = inset3(ch, pg, gap + er if fl else gap * .35, sym)
    if q.is_empty: return None
    parts = [(q, mat)]
    if split:
        parts = []; rest = q
        for sp, mt in split:
            i = rest.intersection(sp); rest = rest.difference(sp); parts += [(g, mt) for g in (i.geoms if hasattr(i, 'geoms') else [i]) if g.area > 2e-5 and g.geom_type == 'Polygon']
        parts += [(g, mat) for g in (rest.geoms if hasattr(rest, 'geoms') else [rest]) if g.area > 2e-5 and g.geom_type == 'Polygon']
    out = None
    for g, mt in parts:
        mir = lod == 3 and (mt in ('paint', 'paint2', 'glass', 'glass_tint') or mt.startswith('livery')); A, P, N, tri, loops = mesh_region(ch, g, h, hmin, atol, ctol, feats, hb, off, warp=warp, ntol=Q.n * (1.6 if mt.startswith('glass') else 1.) if mir and Q.detail == 3 else None); lkc = None
        if mir: lkc = np.ones((len(P), 5)); lkc[:, 4] = .5; lkc[np.concatenate([l for l, _ in loops]), 4] = 1; lkc[mesh_region.rows, 4] = 1
        m.add(node, mt, P, N, A * uvs, tri, lod, lkc); out = out or (A, P, N, tri, loops)
        if not fl: continue
        rows = np.array(frows) if frows is not None else rprof([(-.004, 0), (er, 0), (er, dep)], [0, er, 0], 1)[1:]; lk = 2 if frows is None and mt in ('paint', 'paint2') or mt.startswith('livery') else 0
        qb = q.boundary
        for lp, hole in loops:
            p, n, b = loop_frames(P, N, tri, lp); on = np.zeros(len(lp), bool); far = on.copy()
            for s_ in (() if sym is None else sym if isinstance(sym, tuple) else (sym,)): on |= np.abs(A[lp, 0] - s_) < 1e-5
            if noflange is not None: on |= noflange(p, A[lp])
            if split: far = shapely.distance(shapely.points((A[lp] + np.roll(A[lp], -1, 0)) / 2), qb) > 1.5e-3
            eo = (on & np.roll(on, -1)) | far   # edge i->i+1 skipped (on the symmetry line, under the car, or an inner livery border)
            if not eo.any(): sweep(m, node, fmat or mt, p, b, -n, rows, True, min(lod, flod), lock=lk); continue
            k = len(lp); st = [i for i in range(k) if not eo[i] and eo[i - 1]]
            for i in st:
                r = [i]
                while not eo[r[-1] % k] and len(r) <= k: r.append(r[-1] + 1)
                r = np.array(r) % k
                if len(r) > 1:
                    bb = b[r].copy()
                    for s_ in (() if sym is None else sym if isinstance(sym, tuple) else (sym,)): bb[np.abs(A[lp][r, 0] - s_) < 1e-5, 0] = 0; bb = nrm(bb)
                    sweep(m, node, fmat or mt, p[r], bb, -n[r], rows, False, min(lod, flod), lock=lk)
    return out
def clean(pg, r=.006, q=None):
    """fill notches / pin holes narrower than 2r, then drop slivers narrower than 2q"""
    g = pg.buffer(r, quad_segs=4).buffer(-r, quad_segs=4); q = r if q is None else q; g = g.buffer(-q, quad_segs=4).buffer(q, quad_segs=4); return g.simplify(3e-5)
def cresample(r, step):
    """closed ring resampled to ~step while keeping its sharp corners"""
    t = nrm(np.roll(r, -1, 0) - r); c = (t * np.roll(t, 1, 0)).sum(1); k = np.flatnonzero(c < math.cos(math.radians(33)))
    if len(k) < 1: return resample(r, step, closed=True)
    r = np.roll(r, -k[0], 0); k = np.append(k - k[0], len(r)); q = np.vstack([r, r[:1]]); o = []
    for a, b in zip(k[:-1], k[1:]): s = q[a:b + 1]; l = np.linalg.norm(np.diff(s, axis=0), axis=1).sum(); o.append(resample(s, n=max(2, int(round(l / step)) + 1))[:-1])
    return np.vstack(o)
def ringlift(ch, pg, step=.02, off=0.):
    """dense closed 3-D loop of a polygon outline + normals + outward direction"""
    r = np.array(pg.exterior.coords)[:-1, :2] if pg.exterior.is_ccw else np.array(pg.exterior.coords)[::-1][:-1, :2]; r = cresample(r, step); e = 1e-3; t = nrm(np.roll(r, -1, 0) - np.roll(r, 1, 0)); o = np.stack([t[:, 1], -t[:, 0]], 1); P = ch.lift(r); ok = ~np.isnan(P[:, 0]); r, o, P = r[ok], o[ok], P[ok]; N = _nm(ch, r, P); B = np.nan_to_num(ch.lift(r + o * e) - P); B = nrm(B - N * (B * N).sum(1)[:, None]); return P + N * off, N, B, r
from kernel import _nm, _ring_dense
def linelift(ch, uv, step=.02):
    uv = resample(uv, step * Q.h); P = ch.lift(uv); ok = ~np.isnan(P[:, 0]); uv, P = uv[ok], P[ok]; N = _nm(ch, uv, P); T = nrm(np.gradient(P, axis=0)); return P, N, np.cross(T, N), uv
def calm(N, B):
    """replace single wild frames of a closed ring (outline crossing a ledge of the body) by the mean of their neighbours"""
    for _ in range(2):
        M = nrm(sum(np.roll(N, k, 0) for k in (-3, -2, -1, 1, 2, 3))); bad = (M * N).sum(1) < .84; MB = nrm(sum(np.roll(B, k, 0) for k in (-2, -1, 1, 2))); N = np.where(bad[:, None], M, N); MB = nrm(MB - N * (MB * N).sum(1)[:, None]); B = np.where(bad[:, None], MB, B)
    return N, B
def gutter(m, ch, uv, node='body', mat='rubber', w=.012, d=.0115, step=.03, closed=False, lod=1, cut=()):
    """dark channel behind a shutline.  closed: uv is a panel polygon -> strip from under the panel to 5.5 mm beyond its edge"""
    if Q.detail < 2: return
    if closed: P, N, B, _ = ringlift(ch, uv, step * Q.h); N, B = calm(N, B); return sweep(m, node, mat, P, B, -N, [(-.013, d, 0, -1), (.0055, d, 0, -1)], True, lod)
    uv = resample(uv, .01)
    for c in cut: uv = uv[~shapely.contains_xy(c.buffer(.006), uv)]
    if len(uv) < 4: return
    j = np.flatnonzero(np.linalg.norm(np.diff(uv, axis=0), axis=1) > .05) + 1
    for q in np.split(uv, j):
        if len(q) > 3: P, N, B, _ = linelift(ch, q, step); sweep(m, node, mat, P, B, -N, [(-w * .6, d, 0, -1), (w * .6, d, 0, -1)], False, lod)
def trim(m, ch, uv, node, mat, prof, r=.0015, step=.02, closed=False, lod=2, seg=1, off=0., cap=True):
    """moulding: 2-D profile (a = across, d = height above surface) swept along a chart curve"""
    if closed: P, N, B, _ = ringlift(ch, uv, step * Q.h, off)
    else: P, N, B, _ = linelift(ch, uv, step); P = P + N * off
    if len(P) < 3: return
    pr = np.array(prof, float); rows = rprof(pr, r, seg); rows = rows.copy(); g = np.gradient(rows[:, 0]); sweep(m, node, mat, P, B, N, fixn(rows), closed, lod, cap)
def fixn(rows):
    """make profile normals point away from the profile centroid"""
    r = np.array(rows, float); c = r[:, :2].mean(0) - np.array([0, .004]); s = np.sign(((r[:, :2] - c) * r[:, 2:]).sum(1)); 
    if (s < 0).sum() > (s > 0).sum(): r[:, 2:] *= -1
    return r
def xfer(pg, A, B, step=.006):
    """polygon in chart A -> polygon in chart B"""
    def f(r): uv, _ = _ring_dense(np.array(r)[:, :2], step); P = A.lift(uv); P = P[~np.isnan(P[:, 0])]; return B.proj(P)
    p = Polygon(f(pg.exterior.coords), [f(i.coords) for i in pg.interiors]); return p if p.is_valid else big(p.buffer(0))

_RG = {}
def region(ch, f, d=.012, box_=None):
    """part of a chart where f(P)<0 (P = 3-D points on the body): contour of the lifted field -> polygon(s).  Same f in every chart = stripes run through all panels"""
    import contourpy
    if ch.tab is None: return Polygon()
    key = (id(ch), id(f), round(d * Q.h, 4))
    if key in _RG: return _RG[key][0]
    d = d * Q.h; u0, v0, dt, T = ch.tab; u1, v1 = u0 + dt * (T.shape[0] - 1), v0 + dt * (T.shape[1] - 1); U, V = np.arange(u0, u1, d), np.arange(v0, v1, d); UU, VV = np.meshgrid(U, V, indexing='ij'); P = ch.lift(np.stack([UU.ravel(), VV.ravel()], 1)); bad = np.isnan(P[:, 0]); F = f(np.nan_to_num(P)).reshape(UU.shape); bad = bad.reshape(UU.shape); g = []
    if bad.any() and not bad.all(): from scipy.ndimage import distance_transform_edt; ix = distance_transform_edt(bad, return_distances=False, return_indices=True); F = F[tuple(ix)]      # extrapolate over the parts of the chart that miss the body, so stripes run right to the panel edge
    A = np.pad(np.pad(F, 2, mode='edge'), 1, constant_values=1.); e_ = np.arange(1, 4) * d; Up, Vp = np.concatenate([u0 - e_[::-1], U, U[-1] + e_]), np.concatenate([v0 - e_[::-1], V, V[-1] + e_])
    for l in contourpy.contour_generator(Vp, Up, A).lines(0.): 
        if len(l) > 3: g.append(Polygon(l[:, ::-1]).buffer(0))
    g = sorted([q for q in g if q.area > 1e-5], key=lambda q: -q.area); out = Polygon()
    for q in g: out = out.symmetric_difference(q)
    out = out.simplify(d * .06); _RG[key] = (out, ch, f); return out
def snap(raw, tol):
    """join loose line ends to the nearest other line (within tol), otherwise extend them straight"""
    raw = [r[np.concatenate([[True], np.linalg.norm(np.diff(r, axis=0), axis=1) > 1e-7])] for r in raw]; L = [LineString(r) for r in raw]; out = []
    for i, r in enumerate(raw):
        o = unary_union([l for j, l in enumerate(L) if j != i]); ends = []
        for p, q in ((r[0], r[min(3, len(r) - 1)]), (r[-1], r[max(-4, -len(r))])):
            P = Point(p); d = P.distance(o); dr = nrm(p - q)
            if 1e-9 < d < tol: n = np.array(shapely.ops.nearest_points(P, o)[1].coords[0]); ends.append(n + nrm(n - p) * .0015)
            else: ends.append(p + dr * (.004 if d <= 1e-9 else tol * .5))
        L[i] = LineString(np.vstack([ends[0], r, ends[1]])); out.append(L[i])      # sequential: later ends see the extended line
    return out
class Car:
    def __init__(s, cid, B, **sp):
        s.id = cid; s.B = B; s.m = Mesh(); s.joints = []; s.sp = NS(**sp); s.m.node('body'); s.info = {}; s.livery = None; s.dbg = None; s.ch = dict(s=B.cS, f=B.cF, r=B.cR, t=B.cT, n=B.cN, p=B.cP, q=B.cQ)
    def line(s, view, pts, smooth=False, step=.006, ext=0.):
        """polyline / spline in a view -> 3-D points on the body"""
        q = smooth_path(pts) if smooth else fillet(pts)
        if ext: q = extend(q, ext, ext)
        return s.B.on(s.ch[view], resample(q, step))
    def pt(s, view, u, v): return s.B.on(s.ch[view], [[u, v]])[0]
    def reg(s, ch, lines, seed, dbg=None, ext=.12):
        """face of the arrangement of 3-D lines (projected to chart ch) that contains the 3-D seed"""
        ls = snap([ch.proj(l) if np.shape(l)[1] == 3 else np.asarray(l, float) for l in lines], ext); F = list(polygonize(unary_union(ls))); p = Point(ch.proj(np.asarray(seed)[None])[0] if len(seed) == 3 else seed); r = [f for f in F if f.contains(p)]
        if not r:
            if dbg: dump_lines(dbg, ls, p)
            raise RuntimeError(f'{s.id}: no closed region at seed {np.round(seed,3)} ({len(F)} faces)')
        return min(r, key=lambda f: f.area)
    def anode(s, z=None, x=None, y=.6):
        """ring chart abscissa for a given z (side) or x (front/rear nose)"""
        g = s.B.cN
        if z is not None: k = np.argmax(g.G[:, 0]); P = s.pt('s', z, y); return g.proj(P[None])[0, 0]
        P = s.pt('f', x, y); return g.proj(P[None])[0, 0]
    def hinge(s, node, parent, pivot, axis, closed, opened, R=None, typ='hinge', **k):
        axis = np.asarray(axis, float) if R is None else np.asarray(R) @ np.asarray(axis, float); s.m.node(node, parent, pivot); s.joints.append(dict(node=node, type=typ, axis=[round(float(q), 5) for q in axis], closed=round(float(closed), 4), open=round(float(opened), 4), **k))
    def slide(s, node, parent, hole, ch, piv, R):
        """drop-window node: local translation towards the sill"""
        s.m.node(node, parent, piv); x0, y0, x1, y1 = hole.bounds; u = (x0 + x1) / 2; P = ch.lift([[u, y1 - .03], [u, y0 + .01]]); d = P[1] - P[0]; d[0] *= np.sign(piv[0]); t = float(np.linalg.norm(d)); s.joints.append(dict(node=node, type='slide', axis=[round(float(q), 5) for q in nrm(d)], closed=0., open=round(t * .92, 3)))
def dump_lines(f, ls, p):
    from PIL import Image, ImageDraw
    b = np.array(unary_union(ls).bounds); k = 1100 / max(b[2] - b[0], b[3] - b[1]); im = Image.new('RGB', (1160, int((b[3] - b[1]) * k) + 60), 'white'); d = ImageDraw.Draw(im); X = lambda q: [((a - b[0]) * k + 30, im.height - 30 - (c - b[1]) * k) for a, c in q]
    for i, l in enumerate(ls): c = tuple(int(q) for q in np.random.default_rng(i).integers(0, 200, 3)); d.line(X(l.coords), fill=c, width=2); d.text(X([l.coords[len(l.coords) // 2]])[0], str(i), fill=c)
    from shapely.ops import polygonize_full
    pf, dang, cuts, inv = polygonize_full(unary_union(ls))
    for g in list(dang.geoms) + list(cuts.geoms): d.line(X(g.coords), fill='red', width=5)
    x, y = X([p.coords[0]])[0]; d.ellipse([x - 5, y - 5, x + 5, y + 5], fill='red'); im.save(f)
