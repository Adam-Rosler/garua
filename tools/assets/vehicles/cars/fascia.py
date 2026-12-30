"""Bumpers, grilles, lamp units (outer lens + inner bezel, projectors, light guides, reflector cells)."""
from bodywork import *
from kernel import _nm, _ring_dense, _greedy

def rp(c, pts):
    """mixed view points -> ring-chart polygon vertices.  ('f',x,y[,r]) front view, ('s',z,y[,r]) side view, ('r',x,y[,r]) rear view, (a,v[,r]) raw"""
    o = []
    for p in pts:
        if isinstance(p[0], str):
            cl = p[0] != 's' and abs(p[1]) < .0025; P = c.pt(p[0], .0025 if cl else p[1], p[2]); q = c.B.cN.proj(P[None])[0]; o.append(((0. if p[0] == 'f' else c.B.cN.L) if cl else q[0], q[1]) + tuple(p[3:4]))      # x = 0 lands exactly on the symmetry line
        else: o.append(tuple(p))
    return o
def rpoly(c, pts, spline=False): q = rp(c, pts); return poly(smooth_path(q, closed=True) if spline else fillet(q, closed=True))
class LC:
    """lamp-local coordinates (s along u, t between lower and upper outline)"""
    def __init__(s, pg, n=80):
        x0, y0, x1, y1 = pg.bounds; s.u = np.linspace(x0 + 1e-4, x1 - 1e-4, n); lo, hi = [], []
        for u in s.u:
            g = pg.intersection(LineString([(u, y0 - 1), (u, y1 + 1)])); b = g.bounds if not g.is_empty else (u, y0, u, y0); lo.append(b[1]); hi.append(b[3])
        s.lo, s.hi = gaussian_filter1d(np.array(lo), 1.5, mode='nearest'), gaussian_filter1d(np.array(hi), 1.5, mode='nearest'); s.x0, s.x1 = x0, x1
    def __call__(s, a, t): u = s.x0 + np.asarray(a, float) * (s.x1 - s.x0); lo, hi = np.interp(u, s.u, s.lo), np.interp(u, s.u, s.hi); return np.stack([u, lo + np.asarray(t, float) * (hi - lo)], -1)
    def path(s, pts, step=.006): return smooth_path([tuple(s(*p)) for p in pts], step=step) if len(pts) > 2 else resample(np.array([s(*p) for p in pts]), step)
def projector(r, node, P, d, R, lit='em_head', ring='chrome', lod=2):
    n = 26 if Q.detail > 1 else 12; lathe(r, node, ring, [(-.030, R * 1.16), (.002, R * 1.16), (.004, R * 1.08), (-.004, R * 1.0)], n, P, d, r=.0015, seg=1, lod=lod); lathe(r, node, 'plastic_gloss', [(-.004, R), (-.026, R * .82), (-.030, 0)], n, P, d, lod=lod)
    a = np.linspace(0, 1.05, 6 if Q.h < 1.3 else 3); cap = np.stack([-.016 + R * 1.02 * (np.cos(a) - math.cos(1.05)) * .95, R * .97 * np.sin(a) / math.sin(1.05)], 1)[::-1]; nn = np.stack([np.cos(a), np.sin(a)], 1)[::-1]; lathe(r, node, 'lens_clear', None, n, P, d, rows=np.concatenate([cap, nn], 1), lod=0); B = basis(d)
    rbox(r, node, lit, P - B[:, 0] * .020, (.004, R * 1.25, R * .42), .0015, 1, B[:, [0, 1, 2]] if abs(B[1, 2]) > .5 else B[:, [0, 2, 1]] * [1, 1, 1], lod)
def bowl(r, node, P, d, R, lit='em_head', depth=.05, bulb=True, lod=2, mat='em_head_refl'):
    """parabolic reflector with bulb"""
    a = np.linspace(1, .12, 7 if Q.h < 1.3 else 4); rows = np.stack([-depth * (1 - a ** 2), R * a, 2 * depth * a / R * 0 + 1 / np.sqrt(1 + (2 * depth * a / R) ** 2), -(2 * depth * a / R) / np.sqrt(1 + (2 * depth * a / R) ** 2)], 1); lathe(r, node, mat, None, 28, P, d, rows=rows, lod=lod)
    if bulb: lathe(r, node, lit, [(-.010, 0), (-.010, R * .16), (-.016, R * .20), (-depth, R * .20)][::-1], 14, P, d, r=.003, seg=1, lod=2)
def lamp(c, r, pg, ch, node, parent, lens='lens_clear', elems=(), depth=.050, edge=.024, bezel='plastic_gloss', wall='plastic_black', fwd=(0, 0, 1), pivot=None, sym=None, lens_split=None, lodb=2, gapl=.0011, frame=.004):
    """complete lamp unit in opening pg"""
    pg = rounded(pg, .004); cen = ch.lift([[(pg.bounds[0] + pg.bounds[2]) / 2, (pg.bounds[1] + pg.bounds[3]) / 2]])[0]; c.m.node(node, parent, cen if pivot is None else pivot)
    if node != mirname(node) and mirname(node) not in c.m.nodes: c.m.node(mirname(node), mirname(parent), (cen if pivot is None else pivot) * np.array([-1, 1, 1]))
    L = LC(pg); box_ = lambda a, b, c_, d: Polygon([(pg.bounds[0] + x * (pg.bounds[2] - pg.bounds[0]), pg.bounds[1] + y * (pg.bounds[3] - pg.bounds[1])) for x, y in ((a, c_), (b, c_), (b, d), (a, d))])
    if lens == 'lens_red' and lens_split is None:      # clear windows in the red lens over reversing lamp and indicator
        lens_split = []
        for e in elems:
            if e[0] in ('cells', 'plate') and ('em_rev' in e or 'em_ind' in e): s = np.linspace(e[1][0], e[1][1], 24); w = box_(*e[1]) if isinstance(e[-1], dict) and e[-1].get('rect') else Polygon(np.vstack([L(s, 0 * s + e[1][2]), L(s, 0 * s + e[1][3])[::-1]])).buffer(0); lens_split.append((big(w.intersection(pg.buffer(-.0035))).buffer(.0022, join_style=2), 'lens_clear'))
    panel(r, ch, pg, node, lens, gap=gapl, er=.0012, dep=.005, off=-.0004, h=.04, rnd=0, fmat='plastic_black', sym=sym, flod=1, split=lens_split); ringband(r, ch, pg, node, [wall, bezel], [(0, .0045), (.0015, .010), (frame, edge)], .02, 1, flip=-1, sym=sym)
    dist = lambda uv: shapely.distance(shapely.points(uv), pg.boundary); bz = Disp(ch, lambda uv, P: -(edge + (depth - edge) * sst(.002, .022, dist(uv)))); panel(r, bz, pg.buffer(-frame * .9) if sym is None else pg, node, bezel, gap=0, flange=False, h=.022, hmin=.006, atol=12, rnd=0, sym=sym, lod=lodb, ctol=.0006)
    fwd = nrm(np.array(fwd, float))
    if node.startswith('light_head'):      # head lamps: light guides and blades = daytime signature, innermost of several optics = main beam
        op_ = sorted([k for k, e in enumerate(elems) if e[0] in ('proj', 'bowl')], key=lambda k: elems[k][1]); elems = [tuple('em_drl' if q == 'em_head' else q for q in e) if e[0] in ('guide', 'bar') else e for e in elems]
        if len(op_) > 1: hb = op_[:max(1, len(op_) // 2)]; elems = [((*e[:-1], dict(e[-1], lit='em_high')) if isinstance(e[-1], dict) else (*e, dict(lit='em_high'))) if k in hb else e for k, e in enumerate(elems)]
    def sink(P, dep, rad):
        a = np.linspace(0, 2 * pi, 24, endpoint=False); Bf = basis(fwd); R_ = (np.cos(a)[:, None] * Bf[:, 1] + np.sin(a)[:, None] * Bf[:, 2]) * rad
        while dep < .075 and c.B.F(P - fwd * (dep - .004) + R_).max() > -.0045: dep += .0015
        return dep
    for e in elems:
        k = e[0]; o = e[-1] if isinstance(e[-1], dict) else {}; nd = node if parent in ('boot', 'tailgate') else o.get('node', node)      # everything on a lid moves with the lid
        if nd != node and nd not in c.m.nodes:
            c.m.node(nd, node, cen)
            if mirname(nd) != nd: c.m.node(mirname(nd), mirname(node), cen * np.array([-1, 1, 1]))
        if k == 'guide':      # light-guide tube along lamp-local path
            _, pts, dep, rad, mat = e[:5]; uv = L.path(pts); P = ch.lift(uv); N = _nm(ch, uv, P); ok = ~np.isnan(P[:, 0]); P, N = P[ok], N[ok]; X = resample(P - N * dep, .010 * Q.h); tube(r, nd, mat, X, rad, 8, lod=o.get('lod', 2), flat=o.get('flat', 1.), u0=N[0])
        elif k == 'bar':      # flat luminous blade following a path: height h facing outwards
            _, pts, dep, hh, mat = e[:5]; uv = L.path(pts); P, N, Bn, _ = linelift(ch, uv, .012); P = P - N * dep; sweep(r, nd, mat, P, Bn, N, fixn(rprof([(-hh / 2, -.012), (-hh / 2, 0), (hh / 2, 0), (hh / 2, -.012)], [0, .0012, .0012, 0], 1)), lod=o.get('lod', 2), cap=True)
        elif k == 'proj': _, s, t, rad, dep = e[:5]; uv = L(s, t); P = ch.lift([uv])[0]; dep = sink(P, dep, rad * 1.16); projector(r, nd, P - fwd * dep, fwd, rad, o.get('lit', 'em_head'), o.get('ring', 'chrome'))
        elif k == 'bowl': _, s, t, rad, dep = e[:5]; uv = L(s, t); P = ch.lift([uv])[0]; dep = sink(P, dep, rad); bowl(r, nd, P - fwd * dep, fwd, rad, o.get('lit', 'em_head'), o.get('d', .045), mat=o.get('mat', 'em_head_refl' if o.get('lit', 'em_head') == 'em_head' else 'chrome'), bulb=o.get('bulb', True))
        elif k == 'cells':    # faceted reflector mosaic inside lamp-local quad (s0,s1,t0,t1)
            _, (s0, s1, t0, t1), pitch, dep, mat = e[:5]; bx = pg.bounds; G = (lambda s, t: np.stack([bx[0] + np.asarray(s, float) * (bx[2] - bx[0]), bx[1] + np.asarray(t, float) * (bx[3] - bx[1])], -1)) if o.get('rect') else L      # rect: straight block measured in the bounding box of the lamp
            if Q.detail < 3: s = np.linspace(s0, s1, 9); reg = Polygon(np.vstack([G(s, 0 * s + t0), G(s, 0 * s + t1)[::-1]])).buffer(0).intersection(pg.buffer(-.003)); panel(r, Disp(ch, -dep), big(reg), nd, mat, gap=0, flange=False, h=.06, rnd=0, lod=2); continue
            X, NN, T = [], [], []; n = 0; amp = o.get('amp', .003); inn = pg.buffer(-.0035); gp = .05; s = np.linspace(s0, s1, 20); Lm = np.linalg.norm(np.diff(G(s, 0 * s + (t0 + t1) / 2), axis=0), axis=1).sum(); Hm = abs(G((s0 + s1) / 2, t1)[1] - G((s0 + s1) / 2, t0)[1]); nx, ny = max(1, round(Lm / pitch)), max(1, round(Hm / pitch)); ds, dt = (s1 - s0) / nx, (t1 - t0) / ny
            for i in range(nx):
                for j in range(ny):
                    q = G(s0 + (i + np.array([gp, 1 - gp, 1 - gp, gp, .5])) * ds, t0 + (j + np.array([gp, gp, 1 - gp, 1 - gp, .5])) * dt); cell = Polygon(q[:4])
                    if not cell.is_valid: continue
                    cut = big(cell.intersection(inn))
                    if cut.is_empty or cut.area < .22 * cell.area: continue
                    if cut.area < .985 * cell.area: q = np.array(cut.simplify(.0007).exterior.coords)[:-1]; q = np.vstack([q, q.mean(0)])      # trimmed at the lamp outline
                    P = ch.lift(q); Nq = _nm(ch, q, P); P = P - Nq * dep; P[-1] -= Nq[-1] * amp; k_ = len(q) - 1
                    if np.isnan(P).any(): continue
                    for a in range(k_): t = P[[a, (a + 1) % k_, k_]]; nv = nrm(np.cross(t[1] - t[0], t[2] - t[0])); nv = nv if nv @ Nq[-1] > 0 else -nv; X.append(t); NN.append(np.tile(nv, (3, 1))); T.append([n, n + 1, n + 2]); n += 3
            if X: X, NN, T = np.concatenate(X), np.concatenate(NN), np.array(T); r.add(nd, mat, X, NN, X[:, :2], orient(X, NN, T), 1)
        elif k == 'plate':    # smooth inner panel region at given depth (lit surface or trim)
            _, (s0, s1, t0, t1), dep, mat = e[:4]; s = np.linspace(s0, s1, 24); reg = Polygon(np.vstack([L(s, 0 * s + t0), L(s, 0 * s + t1)[::-1]])).buffer(0).intersection(pg.buffer(-.002)); panel(r, Disp(ch, -dep), big(rounded(big(reg), .002)), nd, mat, gap=0, er=.0012, dep=.010, h=.03, rnd=0, lod=2)
    return pg
def opening(c, r, pg, ch, node, depth=.045, back=.060, frame=None, fw=.010, bars=(), mat='plastic_black', bmat='plastic_gloss', sym=None, r0=.004, backmat='under'):
    """air intake: deep walls, dark back plate, optional trim frame and bars.
    bars: ('h', n|[v..], height, thick, setback, mat) | ('v', pitch, width, thick, setback, mat) | ('x', pitch, width, thick, setback, mat, slope) | ('step', pitch, ...)"""
    if Q.detail < 2:      # far LOD: a flat dark patch just below the skin instead of a hollow
        bq = pg.buffer(.001) if sym is None else pg; panel(r, Disp(ch, -.012), bq, node, 'plastic_black', gap=0, flange=False, h=.09, rnd=0, sym=sym, atol=14, lod=2)
        if frame: trim(r, ch, big(pg.buffer(-fw * .3)), node, frame, [(-fw / 2, -.010), (-fw / 2, .0015), (fw / 2, -.0005), (fw / 2, -.012)], .0018, .022, closed=True, seg=1) if sym is None else halftrim(c, r, ch, pg, node, frame, fw)
        return
    out = pg.buffer(.002) if sym is None else (lambda f, x: big(f.intersection(box(sym, -9, sym + 9, 9) if (x[0] + x[2]) / 2 > sym else box(sym - 9, -9, sym, 9))))(big(unary_union([pg, affinity.scale(pg, -1, 1, origin=(sym, 0))]).buffer(1e-5)).buffer(.002, join_style=2), pg.bounds); ringband(r, ch, out, node, mat, [(0, .010), (.003, .016), (.010, depth), (.012, back)], .03, 2, flip=-1, sym=sym); bq = pg.buffer(-.006) if sym is None else pg; panel(r, Disp(ch, -back), bq, node, backmat, gap=0, flange=False, h=.09, rnd=0, sym=sym, atol=14, lod=2)
    if frame: trim(r, ch, big(pg.buffer(-fw * .3)) if sym is None else pg, node, frame, [(-fw / 2, -.010), (-fw / 2, .0015), (fw / 2, -.0005), (fw / 2, -.012)], .0018, .022, closed=sym is None, seg=2) if sym is None else halftrim(c, r, ch, pg, node, frame, fw)
    x0, y0, x1, y1 = pg.bounds; pc = pg.buffer(.003)
    for b in bars:
        k = b[0]; ls = []
        if k == 'h':
            vs = np.linspace(y0, y1, b[1] + 2)[1:-1] if np.ndim(b[1]) == 0 else b[1]; ls = [LineString([(x0 - .01, v), (x1 + .01, v)]) for v in vs]
        elif k == 'z':      # stepped (Andean) meander: ('z', rows, height, thick, setback, mat, pitch, amp)
            vs = np.linspace(y0, y1, b[1] + 2)[1:-1]; us = np.arange(sym if sym is not None else x0, x1 + b[6], b[6]); ls = []
            for i, v in enumerate(vs):
                p = []
                for j, u in enumerate(us): s_ = b[7] * (((j + i) % 2) - .5); p += [(u, v + s_), (u + b[6], v + s_)]
                ls.append(LineString(p))
        elif k == 'v': ls = [LineString([(u, y0 - .01), (u, y1 + .01)]) for u in np.arange((x0 if sym is None else sym) + b[1] * .5, x1, b[1])]
        elif k == 'x': H = y1 - y0; sl = b[6]; ls = [LineString([(u, y0 - .002), (u + H / sl, y1 + .002)]) for u in np.arange(x0 - H / abs(sl) - b[1], x1 + H / abs(sl) + b[1], b[1])]
        hh, th, sb, bm = b[2:6]
        for l in ls:
            g = l.intersection(pc)
            for s in (g.geoms if hasattr(g, 'geoms') else [g]):
                if s.geom_type != 'LineString' or s.length < .008: continue
                q = np.array(s.coords); P, N, Bn, _ = linelift(ch, q, max(.012, s.length / 14 if k == 'h' else s.length / 5) if k != 'z' else .008)
                if len(P) > 1: sweep(r, node, bm, P - N * sb, Bn, N, fixn(rprof([(-hh / 2, -th), (-hh / 2, 0), (hh / 2, 0), (hh / 2, -th)], [0, min(hh, th) * .3, min(hh, th) * .3, 0], 1)), lod=1, cap=False)
def halftrim(c, r, ch, pg, node, mat, fw, prof=None):
    """trim round an opening that is cut by the symmetry line: only the open part of the outline"""
    fu = affinity.scale(pg, -1, 1, origin=(0, 0)).union(pg.buffer(1e-6)).buffer(0); q = np.array(big(fu).exterior.coords)[:-1]; s = q[:, 0] >= -1e-7; k = next(i for i in range(len(s)) if s[i] and not s[i - 1]); idx = np.arange(k, k + s.sum()) % len(s); q = q[idx]; q = np.vstack([[0, q[0, 1]], q[q[:, 0] > 1e-4], [0, q[-1, 1]]]); trim(r, ch, q, node, mat, prof or [(-fw / 2, -.010), (-fw / 2, .0015), (fw / 2, -.0005), (fw / 2, -.012)], .0018, .022, False, seg=2, cap=False)

def lowrow(c, a, dy):
    """ring-chart heights v(a) of the points that lie dy above the lower edge of the body (the chart looks down, so v != y on the tucked-under lip)"""
    B = c.B; ch = B.cN; a = np.asarray(a, float); vb = np.array(val(B.bot, np.interp(a, ch.a, ch.G[:, 1]))); dv = np.linspace(-.03, .13, 65); A, V = np.meshgrid(a, dv, indexing='ij'); V = V + vb[:, None]; P = ch.lift(np.stack([A.ravel(), V.ravel()], 1)); h = (P[:, 1] - np.array(val(B.bot, np.nan_to_num(P[:, 2])))).reshape(A.shape); o = np.full(len(a), np.nan)
    for i in range(len(a)):
        k = np.flatnonzero(~np.isnan(h[i]))
        if len(k) > 3: o[i] = np.interp(dy, np.maximum.accumulate(h[i, k]) + np.arange(len(k)) * 1e-9, V[i, k])
    ok = ~np.isnan(o); o = np.interp(a, a[ok], o[ok]); return gaussian_filter1d(o, 1.2, mode='nearest')
def bumper_poly(c, front=True, dbg=None):
    """bumper skin region in the ring chart (half)"""
    B, sp, L = c.B, c.sp, c.L; ch = B.cN; g = ch.G; a = np.linspace(0, ch.L, 500); bot = np.stack([a, lowrow(c, a, sp.bump_lip)], 1); s0 = 0. if front else ch.L; md = np.array([[s0, -1.], [s0, 2.]])
    ls = [bot, md, L['arch_f' if front else 'arch_r'], L['bump_f' if front else 'bump_r']] + ([L['hood_front'], L['hood_side']] if front else [L[k] for k in sp.bump_r_lines]); seed = sp.bf_seed if front else sp.br_seed
    return c.reg(ch, ls, c.pt(*seed), dbg=dbg or c.dbg), s0
def bumper(c, r, front, cuts=(), holes=()):
    sp = c.sp; ch = c.B.cN; node = 'bumper_f' if front else 'bumper_r'; pg, s0 = bumper_poly(c, front); c.m.node(node, 'body', (0, .5, c.B.on(ch, [[abs(s0 - .002), .5]])[0][2]))
    for p in cuts: pg = pg.difference(p.buffer(2e-5))
    a_ = np.linspace(pg.bounds[0], pg.bounds[2], 120); low_ = [(np.stack([a_, lowrow(c, a_, sp.bump_lip + d)], 1), [0], .04) for d in (.009, .020, .034, .052)]
    for g in geoms(pg, 6e-4):
        near = abs(g.bounds[0] - s0) < 1e-3 or abs(g.bounds[2] - s0) < 1e-3; h2 = []
        for q, rad in holes: g = big(g.difference(q))
        panel(r, ch, g, node, 'paint', h=.040, sym=s0 if near else None, er=.0022, dep=.014, rnd=0 if near else .003, split=c.livery(node, ch) if c.livery else None, noflange=lambda P, uv: P[:, 1] < val(c.B.bot, P[:, 2]) + sp.bump_lip + .003, feats=getattr(c, 'feats_ring', []) + low_)
    c.polys[node] = pg; return pg
