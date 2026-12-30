"""Standard assembly sequence shared by all closed cars."""
from cabin import *; from wheels import *
from fascia import *
from shapely.ops import split as shsplit

def split_by(pg, line):
    g = shsplit(pg, LineString(extend(line, .1, .1))); g = sorted([q for q in g.geoms if q.area > 1e-5], key=lambda q: q.centroid.x); return g
def exterior(c, r):
    B, sp, L = c.B, c.sp, lines(c); cN, cP = B.cN, B.cP; H = sp.head_poly(c); T = sp.tail_poly(c); c.polys['head'], c.polys['tail'] = H, T
    
    if sp.rear_kind in ('boot', 'gate'):
        f = lipline(c)
        if f is not None: c.boot_feats = [(f, LIP)]; c.feats_q.append((B.cQ.proj(f), LIP, .04))
        if sp.rear_kind == 'gate':
            f = lipline(c, corner=True)
            if f is not None: c.boot_feats = getattr(c, 'boot_feats', []) + [(f, CORNER)]
    D = c.doors = doors(c, r); qg = quarter(c, r, sp.quarter) if getattr(sp, 'quarter', None) else None; body_side(c, r, D, [xfer(q, cN, B.cQ).buffer(2e-5) for q in (H, T) if q is not None] + ([xfer(qg, B.cG, B.cQ)] if qg is not None else [])); glazing(c, r); bonnet(c, r, [xfer(H, cN, c.cBN).buffer(2e-5)] if sp.hood_cut else [])
    if sp.rear_kind == 'boot': deckstrip(c, r); boot(c, r, [xfer(T, cN, c.cRT).buffer(2e-5)] + [q for q in sp.boot_cuts(c)])
    elif sp.rear_kind == 'bed': bed(c, r, [xfer(q, cN, B.cQ).buffer(2e-5) for q in (H, T) if q is not None], xfer(T, cN, c.cRT).buffer(2e-5))
    elif sp.rear_kind == 'gate': tailgate(c, r, [xfer(T, cN, c.cRT).buffer(2e-5)] + [q for q in sp.boot_cuts(c)])
    for front in (True, False):
        op = sp.front_open(c) if front else sp.rear_open(c); node = 'bumper_f' if front else 'bumper_r'; s0 = 0. if front else cN.L; holes = []
        for o in op:
            pg = rounded(o['poly'], .006) if not o.get('sym') else inset_sym_round(o['poly'], s0, .010); o['pg'] = pg; holes.append((pg, .004))
        bumper(c, r, front, [q for q in (H, T) if q is not None] + sp.extra_cuts(c, front), holes)
        c.openings = getattr(c, 'openings', []) + [(node, o['pg'], s0 if o.get('sym') else None, o.get('backmat', 'under')) for o in op]
        for o in op: opening(c, r, o['pg'], cN, node, o.get('depth', .045), o.get('back', .07), o.get('frame'), o.get('fw', .010), o.get('bars', ()), sym=s0 if o.get('sym') else None, bmat=o.get('bmat', 'plastic_gloss'), backmat=o.get('backmat', 'under'))
        for o in op:
            if o.get('fog'): fog(c, r, cN.lift([[o['pg'].centroid.x, o['pg'].centroid.y]])[0] + np.array([*o.get('foff', (0, 0)), 0]), R=o['fog'])
            if 'blade' in o: blade(c, r, o['pg'], cN, 'light_drl', node, *o['blade'])
    sp.lamps(c, r, H, T); c.m.node('light_brake', 'body', (0, .9, sp.zr)); c.m.node('light_reverse', 'body', (0, .8, sp.zr))
    for n, k in (('light_ind_rl', 'light_tail_l'), ('light_ind_rr', 'light_tail_r')):      # rear indicators built into the lid lamp: the node still exists (empty) at that lamp
        k = k + '_2' if k + '_2' in c.m.nodes else k
        if n not in c.m.nodes and k in c.m.nodes: c.m.node(n, k, c.m.nodes[k]['pivot'])
    return D
def quarter(c, r, pts):
    """fixed quarter glass behind the rear door, polygon in side view [(z,y[,r])]; returns the opening (chart cG)"""
    B = c.B; ch = B.cG; q = fillet(pts, closed=True); P = B.cS.lift(resample(q, .01, closed=True)); P = P[~np.isnan(P[:, 0])]; pg = poly(ch.proj(P)); c.m.node('glass_ql', 'body', P.mean(0)); c.m.node('glass_qr', 'body', P.mean(0) * [-1, 1, 1]); c.glass['ql'] = pg; panel(r, ch, pg.buffer(-.003), 'glass_ql', 'glass_tint' if c.sp.privacy else 'glass', gap=0, er=.0015, dep=.006, off=-.0022, h=.06, rnd=0, flod=0, fmat='plastic_gloss'); inn = pg.buffer(-.020); panel(r, ch, big(pg.buffer(-.003).difference(inn)), 'glass_ql', 'plastic_gloss', gap=0, off=-.0045, h=.08, flange=False, rnd=0, lod=2); gutter(r, ch, pg, closed=True, mat='rubber'); return pg
def rails(c, r, z0, z1, dx=.012, h=.045, mat='alu', rad=.013):
    """roof rails standing on three feet along the cant rail"""
    B = c.B; g = c.sp.lines['ditch'][1]; g = np.array(sorted([(q[1], q[0]) for q in g])); z = np.linspace(z0, z1, 26 if Q.h < 1.3 else 9); x = np.interp(z, *g.T) + dx; P = B.cT.lift(np.stack([x, z], 1)); N = B.cT.normal(P); t = np.linspace(-1, 1, len(z)); X = P + np.array([0, 1., 0]) * (h * (1 - np.abs(t) ** 7))[:, None]; tube(r, 'body', mat, X, rad, 10, lod=2, flat=.75, u0=(1, 0, 0))
    for k in (0, len(z) // 2, len(z) - 1): q = P[k]; rbox(r, 'body', 'plastic_black', q + [0, h * .28, 0], (.026, h * .75, .11), .010, 1, None, 1)
def inset_sym_round(pg, s0, rad):
    f = big(unary_union([pg, affinity.scale(pg, -1, 1, origin=(s0, 0))]).buffer(1e-5)); f = rounded(f, rad); x = pg.bounds; return big(f.intersection(box(s0, -9, s0 + 9, 9) if (x[0] + x[2]) / 2 > s0 else box(s0 - 9, -9, s0, 9)))
def tailgate(c, r, cuts=()):
    """hatchback / SUV rear door: metal below and around the glass (chart cRT), glass itself is parented to it"""
    sp, L = c.sp, c.L; ch = c.cRT; P = ch.proj(np.vstack([L['gate_side'], L['gate_bot'], L['gate_top']])); ch.prep(0, 1.0, P[:, 1].min() - .06, P[:, 1].max() + .06); pg = c.reg(ch, [L['gate_side'], L['gate_bot'], L['gate_top'], mid()], c.pt('r', .1, sp.gate_seed), dbg=c.dbg); gl = xfer(c.polys['bl'], c.cBL, ch); gl = full(gl).buffer(.0005)
    f = rounded(full(pg), .012); c.polys['gate'] = half(f); cu_ = [unary_union([p, affinity.scale(p, -1, 1, origin=(0, 0))]) for p in cuts]; Z = L['gate_top'][int(np.argmin(np.abs(L['gate_top'][:, 0])))]; c.hinge('tailgate', 'body', (0, Z[1] - .015, Z[2] + .03), (1, 0, 0), 0, math.radians(sp.boot_open)); m = f.difference(gl)
    for p in cu_: m = m.difference(p)
    m = rounded(m, .003).intersection(H0())
    for g_ in geoms(m, 6e-4): panel(r, ch, g_, 'tailgate', 'paint', h=.05, sym=0 if g_.bounds[0] < 1e-4 else None, dep=.016, split=c.livery('boot', ch) if c.livery else None, rnd=0, feats=[(ch.proj(q), o, .04) for q, o in getattr(c, 'boot_feats', [])])
    if Q.detail > 1:
        low = big(f.difference(gl.buffer(.01))); panel(r, Disp(ch, -.045, True), half(big(low.buffer(-.022))), 'tailgate', 'plastic_black', gap=0, flange=False, h=.10, hmin=.03, atol=20, sym=0, rnd=0, lod=1); ringband(c.m, ch, f.buffer(-.004), 'tailgate', 'paint', [(0, .015), (.014, .017), (.018, .045)], .06, 1)      # f spans both sides: straight into the centre mesh
        ringband(c.m, ch, f, 'body', ['paint', 'rubber', 'paint', 'plastic_black'], [(-.004, .0165), (.014, .018), (.022, .030), (.034, .09), (.045, .14)], .05, 1, flip=-1)
    gutter(c.m, ch, f, closed=True)
def onwall(f, ch, side):
    """trim a rear wall polygon where the view ray misses the wall and runs along the side of the cab instead; side = corner line of the wall"""
    q = side[np.argsort(side[:, 1])]; ys = np.linspace(f.bounds[1] - .002, f.bounds[3] + .002, 90); xs = np.linspace(0, 1, 601); w = []
    for y in ys: P = ch.lift(np.stack([xs, 0 * xs + y], 1)); bad = np.isnan(P[:, 2]) | (np.nan_to_num(P[:, 2]) > np.interp(np.nan_to_num(P[:, 1]), q[:, 1], q[:, 2]) + .015); w.append(xs[max(int(np.argmax(bad)) - 1, 1)] - .002 if bad.any() else 1.)
    from scipy.ndimage import minimum_filter1d; w = np.minimum(gaussian_filter1d(minimum_filter1d(np.array(w), 5), 1.5), w); return big(f.intersection(Polygon(np.vstack([np.stack([w, ys], 1), [[-.1, ys[-1]], [-.1, ys[0]]]]))))
def bed(c, r, cuts, tcut):
    """pickup: cab back panel, outer bed sides with rail caps, inner tub with ribs and wheel boxes, drop-down tailgate.  sp.bed = NS(x inner half width, z0, z1, y0 floor, y1 rail, tub (half length, inner x, height))"""
    B, sp, L = c.B, c.sp, c.L; b = sp.bed; ch = B.cQ; low = lambda P, uv: P[:, 1] < val(B.bot, P[:, 2]) + .0165; pg = c.reg(ch, [L[k] for k in sp.bed_lines], c.pt('s', *sp.bed_seed), dbg=c.dbg)
    for p in cuts: pg = pg.difference(p)
    pg = clean(pg, .008, .004); c.polys['bed'] = pg
    for g in geoms(pg): panel(r, ch, g, 'body', 'paint', feats=c.feats_q, h=sp.h_side, split=c.livery('body', ch) if c.livery else None, noflange=low)
    for k in ('cab_r', 'bed_f'): gutter(r, ch, ch.proj(L[k]), w=.03, d=.03)
    # cab back wall (greenhouse surface only, so it continues below the bed rail)
    bk = Planar(B.Fgreen, c.cBL.d, c.cBL.u, c.cBL.v, 2.9, .05); q = bk.proj(np.vstack([L['cab_r'], L['roof_r']])); bk.prep(0, 1., b.y0 - .10, q[:, 1].max() + .06); e = np.array([[-.1, b.y0 - .02], [1.2, b.y0 - .02]]); f = c.reg(bk, [L['cab_r'], L['roof_r'], mid(), e], [.1, (c.polys['bl'].bounds[1] + b.y0) / 2], dbg=c.dbg); f = onwall(f, bk, L['cab_r']); win = xfer(full(c.polys['bl']), c.cBL, bk); panel(r, bk, half(full(f).difference(win)), 'body', 'paint', h=.07, sym=0, rnd=0, dep=.02); panel(r, Disp(bk, -.034, True), half(full(f).buffer(-.03).difference(win.buffer(-.004))), 'interior', 'plastic_black', gap=0, flange=False, h=.12, sym=0, rnd=0, lod=1, uvs=4., atol=14)
    for k, s_, d_ in (('cab_r', 1, .004), ('bed_f', -1, .004)):      # returned rear wall of the cab side / front wall of the bed side below the rail
        q = L[k]; q = q[(q[:, 1] > .38) & (q[:, 0] > .86)]; q = q[np.argsort(q[:, 1])]; q = resample(q, .08 * Q.h); X = np.concatenate([q - [.004, 0, 0], q * [0, 1, 1] + [.70, 0, 0]]); X[:, 2] += s_ * .003; N_ = np.tile([0, 0, -float(s_)], (len(X), 1)); r.add('body', 'paint', X, N_, X[:, :2], orient(X, N_, grid_tris(2, len(q))), 2)
    # inner tub
    x, z0, z1, y0, y1 = b.x, b.z0, b.z1, b.y0, b.y1; lm = b.mat; dt = .0
    prof = rprof([(x + .012, y1 + .004), (x, y1 - .012), (x - .012, y0 + .03), (x - .05, y0), (0, y0)], [0, .010, .03, .03, 0], 3); zs = np.linspace(z0, z1, 9 if Q.h < 1.3 else 4); S = np.array([np.stack([prof[:, 0], prof[:, 1], 0 * prof[:, 0] + z], 1) for z in zs]); e = Rec(); loft(e, 'body', lm, S, False, flip=False, lod=2, uvs=2.); a = e.c[0]; n = a[3]; n = n if (n * (np.array([0, y0 + .4, (z0 + z1) / 2]) - a[2])).sum(1).mean() > 0 else -n; r.add('body', lm, a[2], n, a[4], orient(a[2], n, a[5]), 2)
    if Q.detail > 1:
        for k in range(b.ribs): xx = (k + .5) / b.ribs * (x - .06); rbox(r, 'body', lm, (xx, y0 + .004, (z0 + z1) / 2), (.045, .020, abs(z1 - z0) - .05), .006, 1, lod=1 if k % 2 else 0)
        for k in range(6): zz = lerp(z0, z1, (k + .5) / 6); rbox(r, 'body', lm, (x - .004, (y0 + y1) / 2 + .02, zz), (.020, y1 - y0 - .14, .050), .006, 1, lod=0)
    hl, xi, hh = b.tub; rbox(r, 'body', lm, ((xi + x) / 2 + .02, y0 + hh / 2 - .02, sp.zr), (x - xi + .04, hh + .04, 2 * hl), .045, 2, lod=1); quad(r, 'body', lm, (x / 2, (y0 + y1) / 2, z0 - .001), (-1, 0, 0), (0, 1, 0), x + .02, y1 - y0, lod=2); quad(r, 'body', 'paint', (x / 2 + .03, (y0 + y1) / 2, z0 + .028), (1, 0, 0), (0, 1, 0), x + .11, y1 - y0 + .01, lod=2); rbox(r, 'body', lm, (x / 2, y1 - .006, z0 + .012), (x + .10, .026, .050), .008, 1, lod=1); quad(r, 'body', 'under', (x / 2, y0 - .035, (z0 + z1) / 2), (1, 0, 0), (0, 0, 1), x + .02, abs(z1 - z0), lod=1)
    rbox(r, 'body', 'paint', (x / 2 + .02, y0 - .058, z1 + .014), (x + .04, .118, .050), .008, 1, lod=2)      # sill between tailgate and bumper
    # rail cap
    Z = np.linspace(z0 + .02, z1 + .055, 60); X = np.interp(Z, *np.array(sorted((q[1], q[0]) for q in b.cap)).T); uv = np.stack([X, Z], 1); w = b.cw / 2; trim(r, B.cT, uv, 'body', lm, [(-w, -.004), (-w, .005), (w, .005), (w, -.012)], .004, .05, seg=2)
    # tailgate
    ch = c.cRT; P = ch.proj(np.vstack([L['tg_side'], L['tg_bot'], L['tg_top']])); ch.prep(0, 1.05, P[:, 1].min() - .06, P[:, 1].max() + .06); g = c.reg(ch, [L['tg_side'], L['tg_bot'], L['tg_top'], mid()], c.pt('r', .1, sp.gate_seed), dbg=c.dbg); g = big(g.difference(tcut)); f = rounded(full(g), .010); c.polys['gate'] = half(f); Zb = L['tg_bot'][int(np.argmin(np.abs(L['tg_bot'][:, 0])))]; c.hinge('tailgate', 'body', (0, Zb[1] + .012, Zb[2] + .035), (1, 0, 0), 0, -math.radians(sp.boot_open)); panel(r, ch, half(f), 'tailgate', 'paint', h=.05, sym=0, dep=.030, split=c.livery('boot', ch) if c.livery else None, rnd=0, feats=[(ch.proj(q), o, .04) for q, o in getattr(c, 'boot_feats', [])])
    if Q.detail > 1: zi = z1 + .022; wg = f.bounds[2] - .010; yt = float(c.pt('t', .3, z1 - .014)[1]); quad(r, 'tailgate', lm, (wg / 2, (y0 + y1) / 2 + .01, zi), (1, 0, 0), (0, 1, 0), wg, y1 - y0 - .01, lod=2); [rbox(r, 'tailgate', lm, (xx, (y0 + y1) / 2, zi + .002), (.05, y1 - y0 - .14, .014), .005, 1, lod=0) for xx in np.linspace(.06, x - .08, 5)]; rbox(c.m, 'tailgate', lm, (0, yt + .0035, z1 - .016), (2 * wg, .017, .070), .006, 2, lod=2)
    q = resample(np.array(f.exterior.coords)[:-1, :2], .01, closed=True); k = q[:, 1] < f.bounds[3] - .035; i = int(np.flatnonzero(k & ~np.roll(k, 1))[0]); gutter(c.m, ch, np.roll(q, -i, 0)[np.roll(k, -i)], w=.018)      # open at the top: nothing spans the load opening when the gate is down
def fog(c, r, P, R=.027, depth=.014, node='light_fog_l', parent='bumper_f'):
    """round fog lamp standing in a bumper recess; P = point on the theoretical skin in front of it"""
    n_ = nrm(c.B.cS.normal(P[None])[0] * [1, 0, 1]); d = nrm(n_ * .6 + np.array([0, 0, .4])); B_ = basis(d); a = np.linspace(0, 2 * pi, 24, endpoint=False); ring_ = (np.cos(a)[:, None] * B_[:, 1] + np.sin(a)[:, None] * B_[:, 2]) * R * 1.2
    while depth < .07 and c.B.F(P - d * (depth - .004) + ring_).max() > -.003: depth += .0015
    c.m.node(node, parent, P); c.m.node(mirname(node), parent, P * [-1, 1, 1]); projector(r, node, P - d * depth, d, R, lit='em_fog', ring='plastic_gloss', lod=1); lathe(r, node, 'chrome', [(-.004, R * 1.00), (.0005, R * 1.03), (-.004, R * 1.09)], 26, P - d * depth, d, lod=1); lathe(r, node, 'plastic_gloss', [(-.034, 0), (-.034, R * 1.16), (-.010, R * 1.16)][::-1], 18, P - d * depth, d, lod=1)
def blade(c, r, pg, ch, node, parent, mat='em_drl', dep=.012, hh=.011, trim_=.86):
    """slim light blade along the long axis of a bumper slot, behind its own clear cover"""
    q = np.array(pg.minimum_rotated_rectangle.exterior.coords)[:4]; e = [np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[2] - q[1])]; a, b = ((q[0] + q[3]) / 2, (q[1] + q[2]) / 2) if e[0] > e[1] else ((q[0] + q[1]) / 2, (q[2] + q[3]) / 2); m_ = (a + b) / 2; ln = np.stack([m_ + (a - m_) * trim_, m_ + (b - m_) * trim_]); P, N, Bn, _ = linelift(ch, resample(ln, .01), .016); cen = P.mean(0)
    if node not in c.m.nodes: c.m.node(node, parent, cen)
    if mirname(node) == node: pass
    sweep(r, node, mat, P - N * dep, Bn, N, fixn(rprof([(-hh / 2, -.010), (-hh / 2, 0), (hh / 2, 0), (hh / 2, -.010)], [0, .0014, .0014, 0], 1)), lod=2, cap=True); sweep(r, node, 'plastic_gloss', P - N * (dep + .002), Bn, N, fixn(rprof([(-hh * 1.1, -.014), (-hh * .8, 0), (hh * .8, 0), (hh * 1.1, -.014)], [0, .001, .001, 0], 1)), lod=1, cap=True)
def reflector(c, r, pts, node='bumper_r'):
    """passive red reflector in a slim black tray on the bumper; polygon from mixed view points (see rp)"""
    ch = c.B.cN; pg = rpoly(c, [(*p[:3], .004) for p in pts]); k0 = len(r.c); panel(r, ch, pg.buffer(.0028), node, 'plastic_black', gap=0, er=.0008, dep=.004, off=.0007, h=.03, rnd=0, lod=1, flod=0, ctol=.0001); panel(r, ch, pg, node, 'livery_red', gap=0, er=.0010, dep=.003, off=.0022, h=.03, rnd=0, lod=2, flod=1, ctol=.0001)
def sensors(c, r, pts, node='bumper_r', mat='paint'):
    """parking sensors: flush discs with a dark seam"""
    for v, u, y in pts: P = c.pt(v, u, y); n = c.B.cS.normal(P[None])[0]; lathe(r, node, 'plastic_black', [(-.001, .0125), (.0006, .0118), (.0006, .0104)][::-1], 14, P, n, lod=0); lathe(r, node, mat, [(.0004, .0104), (.0009, .0095), (.0012, 0)][::-1], 14, P, n, lod=0); firm(r, len(r.c) - 2, 1.)
def towcap(c, v, u, y, w=.056, h=.056, node='bumper_f', side=-1):
    """square cover of the towing eye (one side of the car only), drawn as a fine seam"""
    ch = c.B.cN; P = c.pt(v, abs(u), y); q = c.B.cN.proj(P[None])[0]; sq = rounded(box(q[0] - w / 2, q[1] - h / 2, q[0] + w / 2, q[1] + h / 2), .007); e = Rec(); trim(e, ch, sq, node, 'rubber', [(-.0014, -.004), (-.0010, .0006), (.0010, .0006), (.0014, -.004)], 0., .009, True, lod=0); firm(e, 0, 1.); e.emit(c.m, scale=np.array([1. if side > 0 else -1., 1, 1]))
def hi_brake(c, y=None, w=.20, h=.0125, parent='tailgate', node='light_brake_c'):
    """third brake lamp let into the metal above the rear window (rear view height y)"""
    ch = c.B.cR; m = c.m; y0_ = lambda k: c.L[k][int(np.argmin(np.abs(c.L[k][:, 0])))][1]; y = lerp(y0_('bl_top'), y0_('gate_top'), .45) if y is None else y; m.node(node, parent, c.pt('r', .001, y)); bx = lambda e, rad: rounded(box(-w / 2 - e, y - h / 2 - e, w / 2 + e, y + h / 2 + e), rad); panel(m, ch, bx(.0045, .006), node, 'plastic_gloss', gap=0, er=.0010, dep=.006, off=.0006, h=.04, rnd=0, lod=2, flod=1); panel(m, ch, bx(-.001, .003), node, 'em_brake', gap=0, flange=False, off=.0012, h=.03, rnd=0, lod=2); panel(m, ch, bx(.0012, .004), node, 'lens_red', gap=0, er=.0010, dep=.003, off=.0030, h=.04, rnd=0, lod=1, flod=1, fmat='lens_red')
def hi_brake_in(c, dv=.060, w=.22, parent='body', node='light_brake_c'):
    """third brake lamp hanging behind the top edge of the backlight"""
    ch = c.cBL; v1 = c.polys['bl'].bounds[3]; P = ch.lift([[.001, v1 - dv]])[0]; n = nrm(ch.normal(P[None]))[0]; u = np.array([-1., 0, 0]); v = np.cross(n, u); R = np.stack([u, v, n], 1); m = c.m; m.node(node, parent, P); rbox(m, node, 'plastic_black', P - n * .032, (w, .030, .044), .006, 1, R, 2); quad(m, node, 'em_brake', P - n * .0095, u, v, w - .024, .013, lod=2); [quad(m, node, 'plastic_gloss', P - n * .0092 + v * s_ * .0105, u, v, w - .012, .005, lod=1) for s_ in (-1, 1)]
def rear_wiper(c, L=.33, x=-.02, dv=.028, sd=1, parent='tailgate', sweep_=2.05):
    """parked along the lower edge of the tailgate glass"""
    ch = c.cBL; lo = ch.proj(c.L['bl_bot']); lo = lo[np.argsort(lo[:, 0])]; yb = lambda u: float(np.interp(abs(u), lo[:, 0], lo[:, 1])); m = c.m; node = 'wiper_rear'
    def g(u, d, off): P = ch.lift([[max(abs(u), 1e-3), yb(u) + d]])[0]; s_ = np.array([1. if u >= 0 else -1., 1, 1]); N = nrm(ch.normal(P[None]))[0]; return P * s_ + N * s_ * off
    piv = g(x, dv, .002); n = nrm(ch.normal(piv[None]))[0]; R = axis_frame(n); c.hinge(node, parent, piv, (0, 1, 0), 0, -sd * sweep_, R, typ='wiper', demo=0); us = np.linspace(x + sd * .045, x + sd * (.045 + L), 12 if Q.h < 1.3 else 5); bl = np.array([g(u, dv + .014, .0085) for u in us]); T, S_, U = frames(bl, n); sweep(m, node, 'rubber', bl, S_, U, fixn(rprof([(-.0022, -.0085), (-.006, .001), (-.003, .007), (.003, .007), (.006, .001), (.0022, -.0085)], 0)), lod=2, cap=True)
    q = bl[int(len(bl) * .52)] + n * .010; arm = smooth3(np.array([piv + n * .013, piv + n * .020 + (q - piv) * .3, piv + n * .015 + (q - piv) * .7, q]), .03); T, S_, U = frames(arm, n); sweep(m, node, 'plastic_black', arm, S_, U, fixn(rprof([(-.009, -.004), (-.008, .004), (.008, .004), (.009, -.004)], .002, 1)), lod=2, cap=True); lathe(m, node, 'plastic_black', [(.021, 0), (.021, .012), (.008, .0185), (-.004, .020)], 18, piv, n, r=.004, seg=1, lod=2)
def running(c, r, rimd, tyre_dim, xw, brakes, front_only=False):
    """four wheels.  tyre_dim=(R, rim R, width) (or a pair front/rear), xw = lateral position of the wheel centre plane"""
    sp = c.sp; m = c.m
    for ax, z in (('f', sp.zf), ('r', sp.zr)):
        td = tyre_dim if np.ndim(tyre_dim[0]) == 0 else tyre_dim[0 if ax == 'f' else 1]; R, Rr, W = td; x = xw if np.ndim(xw) == 0 else xw[0 if ax == 'f' else 1]; w = Rec(); dd = dict(rimd if isinstance(rimd, dict) else rimd[0 if ax == 'f' else 1]); off = dd.get('off', .0); xf = W * .43 + off; dd['face'] = [(a, b + xf) for a, b in dd['face']]
        rim(w, 'W', Rr, W * .86, dd); tyre(w, 'W', R, Rr, W); bR, drum = brakes[0 if ax == 'f' else 1]; brake(w, 'W', None, bR, dd.get('disc', .010), drum=drum)
        for s, sd in ((1, 'l'), (-1, 'r')):
            n = f'wheel_{ax}{sd}'; m.node(n, 'body', (s * x, R, z)); [q.__setitem__(4, q[4] * [-1, 1]) for q in w.c if q[1] == 'tyre' and s < 0]; w.emit(m, scale=np.array([s, 1., 1.]), t=(s * x, R, z), node=n); c.joints.append(dict(node=n, type='spin', axis=[1, 0, 0], steer=ax == 'f'))
        if not drum: caliper(r, 'body', bR, dd.get('disc', .010) + x, (0, R, z), 20 if ax == 'f' else 160, sp.caliper_mat)
        well(r, c.B, z, sp.__dict__['arch_' + ax][1], sp.__dict__['arch_' + ax][2], x - W * .5 - .10)
    c.wheel_in = (xw if np.ndim(xw) == 0 else min(xw)) - (tyre_dim[2] if np.ndim(tyre_dim[0]) == 0 else tyre_dim[1][2]) * .5 - .10; c.wheel = dict(R=tyre_dim[0] if np.ndim(tyre_dim[0]) == 0 else [t[0] for t in tyre_dim], W=tyre_dim[2] if np.ndim(tyre_dim[0]) == 0 else [t[2] for t in tyre_dim], x=xw)

def badge(name):
    """original make emblems, unit width ~1"""
    if name == 'condor':      # two swept wings with stepped feathers
        h = [(0, -.30), (.10, -.12), (.30, .02), (.62, .13), (1.0, .34), (.90, .10), (.66, .03), (.70, -.07), (.46, -.09), (.49, -.18), (.27, -.21), (0, -.52)]; g = poly(h); return affinity.scale(g.union(affinity.scale(g, -1, 1, origin=(0, 0))), .5, .5, origin=(0, 0)).buffer(.006)
    if name == 'wanka':       # stepped mountain drawn in one stroke with the sun inside it
        l = LineString([(-.5, -.215), (-.335, -.215), (-.335, -.005), (-.175, -.005), (-.175, .205), (.175, .205), (.175, -.005), (.335, -.005), (.335, -.215), (.5, -.215)]); return l.buffer(.037, cap_style=2, join_style=2).union(Point(0, -.115).buffer(.088, quad_segs=14))
    if name == 'nandu':       # rhea feather: split vane with two open barbs on a bare quill
        x = np.linspace(0, 1, 44); w = np.sin(pi * x ** .74) ** .8; v = Polygon(np.vstack([np.stack([x, .185 * w], 1), np.stack([x, -.145 * w], 1)[::-1][1:-1]])).buffer(0); v = v.difference(poly([(-.02, -.016), (.80, -.007), (.80, .007), (-.02, .016)]))
        for q in ([(.30, .012), (.35, .012), (.27, .25), (.17, .25)], [(.55, .012), (.59, .012), (.53, .25), (.44, .25)], [(.43, -.012), (.47, -.012), (.39, -.25), (.30, -.25)]): v = v.difference(poly(q))
        return affinity.rotate(affinity.translate(unary_union([v, poly([(-.30, -.017), (.06, -.024), (.06, .024), (-.30, .010)])]).buffer(-.004).buffer(.004), -.36, -.01), 27, origin=(0, 0))
    if name == 'killa':       # crescent + dot
        return Point(0, 0).buffer(.42, quad_segs=24).difference(Point(.17, .05).buffer(.35, quad_segs=24)).union(Point(.22, .02).buffer(.10, quad_segs=16))
def dress(c, r, o):
    """handles, mirrors, wipers, plates, aerial, badges from a compact dict"""
    B = c.B
    for node, z, y in o['handles']: handle(c, r, node, z, y, mat=o.get('hmat', 'paint'), slope=o.get('hslope', -.03), L=o.get('hlen', .185))
    if 'mirror' in o: mirror(c, r, *o['mirror'], **o.get('mirror_k', {}))
    if 'wipers' in o: wipers(c, o['wipers'])
    if 'fin' in o: fin(c, o['fin'])
    for nm, ch, u, v, g, mat, h in o.get('embl', []): emboss(c.m if not o.get('sym_emb') else r, ch, affinity.translate(g, u, v), nm, mat, h)
    for nm, sg in (('plate_f', 1), ('plate_r', -1)):
        if nm not in o: continue
        q = o[nm]; y = q[0]; ch = B.cF if sg > 0 else B.cR; w, h = .150, .075; xs, ys = np.meshgrid(np.linspace(0.001, w, 7), y + np.linspace(-h, h, 9), indexing='ij'); P = ch.lift(np.stack([xs.ravel(), ys.ravel()], 1)); P = P[~np.isnan(P[:, 0])]; Z = P[:, 2] * sg; k = np.polyfit(P[:, 1] - y, Z, 1)[0] if len(q) < 3 else -math.tan(math.radians(q[2])); k = float(np.clip(k, -.45, .45)); z0 = (Z - k * (P[:, 1] - y)).max() + (q[3] if len(q) > 3 else .003)      # tangent plane resting on the panel
        n = nrm(np.array([0, -k, 1.])) * [1, 1, sg]
        if nm == 'plate_r': c.m.plate_r_parent = o.get('plate_r_parent', 'body')
        plate(c.m, nm, np.array([0, y, z0 * sg]), n, (sg, 0, 0))
