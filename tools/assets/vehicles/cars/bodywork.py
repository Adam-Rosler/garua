"""Exterior sheet metal + glazing, driven by a handful of design lines (c.sp).  The +X side is built into a Rec, then mirrored."""
from kit import *
H0 = lambda: box(0, -99, 99, 99); LIP = [-.058, -.040, -.026, -.013, -.006, -.002, .002, .006, .013, .026]      # vertex rows along a sharp lip (boot lid, ducktail); the wide side is the rear face below it
CORNER = [-.0075, -.0030, .0005, .0040, .0085, .018]      # .. along the tight inner corner between tailgate window and shelf
def geoms(g, a=3e-4): return [q for q in (g.geoms if hasattr(g, 'geoms') else [g]) if q.geom_type == 'Polygon' and q.area > a]
def full(pg): return big(unary_union([pg, affinity.scale(pg, -1, 1, origin=(0, 0))]).buffer(1e-5))
def half(pg): return big(pg.intersection(H0()))
def axis_frame(ax): ax = nrm(np.array(ax, float)); x = nrm(np.cross(ax, [0, 0, 1.])); return np.stack([x, ax, np.cross(x, ax)], 1)
def above(f, x0, x1, off=0., top=9., n=90): u = np.linspace(x0 - .3, x1 + .3, n); return Polygon(np.vstack([np.stack([u, f(u) + off], 1), [[x1 + .3, top], [x0 - .3, top]]]))
def below(f, x0, x1, off=0., n=90): return above(f, x0, x1, off, -9., n)
def mid(v0=-4., v1=4.): return np.array([[0., v0], [0., v1]])
def sline(c, view, P): return c.line(view, smooth_path(P) if len(P) > 2 else P)

def onskin(B, P, it=8, lim=.02):
    """pull points onto the body surface"""
    for _ in range(it): N = nrm(grad(B.F, P)); h = 1e-3; f = B.F(P); s = (B.F(P + N * h) - f) / h; P = P - N * np.clip(f / np.maximum(s, .3), -lim, lim)[:, None]
    return P
def tuck(B, P, d=.012, it=4, ax=None):
    """push points that come closer than d to the skin back inside (ax: only along this axis)"""
    P = np.array(P, float); sh = P.shape; P = P.reshape(-1, 3)
    for _ in range(it): f = B.F(P); m = f > -d; N = nrm(grad(B.F, P)); N = N if ax is None else np.sign((N * np.array(ax, float)).sum(1))[:, None] * np.array(ax, float); P = P - np.where(m, np.clip(f + d, 0, .05), 0)[:, None] * N
    return P.reshape(sh)
def joinline(B, parts, step=.006, soft=.045):
    """pieces drawn in different views -> one curve; the jumps between the pieces are filled with points pulled onto the body, the junctions are smoothed over +-soft metres"""
    o = [parts[0]]
    for q in parts[1:]:
        a, b = o[-1][-1], q[0]; n = int(np.linalg.norm(b - a) / step)
        if n > 1:
            P = a + (b - a) * np.linspace(0, 1, n + 1)[1:-1, None]
            for _ in range(8): N = nrm(grad(B.F, P)); h = 1e-3; f = B.F(P); s = (B.F(P + N * h) - f) / h; P = P - N * np.clip(f / np.maximum(s, .3), -.02, .02)[:, None]
            o.append(P)
        o.append(q)
    P = np.vstack(o)
    if soft and len(parts) > 1:
        J = [q[0] for q in parts[1:]] + [q[-1] for q in parts[:-1]]; P = resample(P, .005); e0, e1 = P[0].copy(), P[-1].copy()
        for _ in range(7): D = np.min([np.linalg.norm(P - j, axis=1) for j in J], axis=0); w = np.exp(-(D / soft) ** 2)[:, None]; S = gaussian_filter1d(P, 5., axis=0, mode='nearest'); P = P + (S - P) * w; P[0], P[-1] = e0, e1
        P = onskin(B, P, 4)
    return P
def turnover(B, a, b, r=.045):
    """a seam drawn in top view (a) goes on in rear view (b): the last r metres on both sides are replaced by one arc over the edge, projected along the mean normal"""
    s = lambda P: np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); sa, sb = s(a), s(b); a, b = a[sa < sa[-1] - r], b[sb > r]; p, q = a[-1], b[0]; k = min(6, len(a) - 1, len(b) - 1); ta, tb = nrm(a[-1] - a[-1 - k]), nrm(b[k] - b[0]); l = np.linalg.norm(q - p); t = np.linspace(0, 1, int(l / .004) + 3)[1:-1, None]; h = (2 * t ** 3 - 3 * t ** 2 + 1) * p + (t ** 3 - 2 * t ** 2 + t) * l * ta + (3 * t ** 2 - 2 * t ** 3) * q + (t ** 3 - t ** 2) * l * tb; d = nrm(nrm(grad(B.F, p[None])) + nrm(grad(B.F, q[None])))
    for _ in range(25): f0 = B.F(h); g = (B.F(h + d * 1e-3) - f0) / 1e-3; h = h - d * np.clip(f0 / np.maximum(g, .3), -.02, .02)[:, None]
    return np.vstack([a, h, b])
def lines(c):
    """design lines of the spec -> 3-D curves on the body"""
    B, sp = c.B, c.sp; L = c.L = {}; F = B.F; c.polys = {}; c.glass = {}
    def y_of(cv, z0, z1, n=70): z = np.linspace(z0, z1, n); return np.stack([z, val(cv, z)], 1)
    def arch(a): p = superellipse((a[0], a[1]), a[2], a[2] * (a[3] if len(a) > 3 else 1), a[4] if len(a) > 4 else 2.12, 240); t = np.arctan2(p[:, 1] - a[1], p[:, 0] - a[0]); p = p[np.argsort((t + pi / 2 + .02) % (2 * pi))]; return p[p[:, 1] > val(B.bot, p[:, 0]) + .004]
    for k in ('arch_f', 'arch_r'):
        p = arch(getattr(sp, k)); q = c.line('s', p); e = lambda i, s: np.array([[q[i, 0] - .10, q[i, 1] - .06, q[i, 2] + s * .004]]); L[k] = np.vstack([e(0, 1), q, e(-1, -1)])
    zf, zr = sp.zlim; z = np.linspace(zf, zr, 160); L['bot'] = c.line('s', np.stack([z, val(B.bot, z) + .011], 1))
    L['sill'] = c.line('s', y_of(sp.sill, sp.zf + .1, sp.zr - .1)); L['belt'] = c.line('s', y_of(sp.belt, *sp.belt_z)); L['A'] = c.line('s', fillet(sp.A)); L['A'] = np.vstack([[[.70, float(val(B.bot, np.array(sp.A[0][0]))) - .03, sp.A[0][0]]], L['A']]); L['dtop'] = c.line('s', smooth_path(sp.dtop)); L['C'] = c.line('s', sp.Cd if len(sp.Cd) > 30 else fillet(sp.Cd))
    if sp.Bp: L['B'] = c.line('s', fillet(sp.Bp))
    pl = lambda n, t0: Planar(F, (0, n[0], n[1]), (1, 0, 0), (0, abs(n[1]), -n[0] * np.sign(n[1])), t0, .05)
    c.cWS, c.cBL, c.cRT, c.cBN = pl(sp.ws_n, 2.9), pl((sp.bl_n[0], -sp.bl_n[1]), 2.9), pl((sp.rt_n[0], -sp.rt_n[1]), 3.4), pl(sp.bn_n, 3.4); rng = lambda ch, P, m=.05: (lambda q: ch.prep(0, min(q[:, 0].max() + m, 1.05), q[:, 1].min() - m, q[:, 1].max() + m))(ch.proj(P))
    for k, v in sp.lines.items(): L[k] = sline(c, *v) if not isinstance(v, list) else turnover(B, *[sline(c, *q) for q in v]) if k == 'boot_side' else joinline(B, [sline(c, *q) for q in v])
    for k in ('ditch', 'ws_top', 'gate_top', 'bl_top', 'roof_r'):      # top-view lines must not run over the cant rail and down the side
        if k in L and B.gside is not None:
            P = L[k]; ok = np.abs(B.cT.normal(P)[:, 0]) < .60; i = np.flatnonzero(ok)
            if len(i) > 3: L[k] = P[i[0]:i[-1] + 1]
    near = lambda P, Q: np.unravel_index(np.argmin(np.linalg.norm(P[:, None] - Q[None], axis=2)), (len(P), len(Q)))
    if 'gate_side' in L and 'ditch' in L and getattr(sp, 'meet_g', True):      # roof ditch, gate top and gate side meet in one point
        i, j = near(L['ditch'], L['gate_top']); X = L['gate_top'][j]; G_ = L['gate_side']; k = next(q for q in range(len(G_)) if G_[q, 2] < X[2] - .02 and np.linalg.norm(G_[q] - X) > .10); L['ditch'] = np.vstack([L['ditch'][:i], X]); L['gate_top'] = L['gate_top'][:j + 1]; L['gate_side'] = joinline(B, [X[None], G_[k:]], soft=0)
    if getattr(sp, 'meet_f', False):      # bonnet corner, bumper line and fender meet in one point
        i, j = near(L['hood_side'], L['hood_front']); X = L['hood_front'][j]; k = near(L['bump_f'], X[None])[0]; L['hood_side'] = joinline(B, [L['hood_side'][:max(i - 6, 1)], X[None]], soft=0); L['hood_front'] = L['hood_front'][:j + 1]; L['bump_f'] = joinline(B, [L['bump_f'][:max(k - 6, 2)], X[None]], soft=0)
    if B.gside is not None and getattr(sp, 'meet_w', True):
        i, j = near(L['ws_side'], L['ws_top']); X = L['ws_top'][j]; L['ws_side'] = np.vstack([L['ws_side'][:max(i, 1)], X]); L['ws_top'] = L['ws_top'][:j + 1]; D_ = L['ditch']; k = next(q for q in range(len(D_)) if D_[q, 2] < X[2] - .07); L['ditch'] = joinline(B, [X[None], D_[k:]], soft=0)
        if getattr(sp, 'rear_kind', 'boot') == 'boot' and 'bl_top' in L:
            S_ = L['bl_side']; S_ = S_ if S_[0, 2] < S_[-1, 2] else S_[::-1]; i, j = near(S_, L['bl_top']); X = L['bl_top'][j]; L['bl_side'] = np.vstack([S_[:max(i, 1)], X]); L['bl_top'] = L['bl_top'][:j + 1]; D_ = L['ditch']; k = max(q for q in range(len(D_)) if D_[q, 2] > X[2] + .07); L['ditch'] = joinline(B, [D_[:k + 1], X[None]], soft=0)
    if 'boot_side' in L and 'boot_top' in L: i, j = near(L['boot_side'], L['boot_top']); X = L['boot_top'][j]; L['boot_side'] = np.vstack([X, L['boot_side'][i + 1:]]); L['boot_top'] = L['boot_top'][:j + 1]
    if 'Aext' not in L:      # pillar foot: seam from the door corner to the windshield corner; the bonnet gap runs to the windshield corner, so the wing tapers to a point there
        i, j = near(L['A'], L['dtop']); Dc = c.corner_d = L['A'][i]; L['A'] = np.vstack([L['A'][:max(i, 1)], Dc]); S_ = L['ws_side'] if L['ws_side'][0, 1] < L['ws_side'][-1, 1] else L['ws_side'][::-1]; i, j = near(S_, L['ws_bot']); Wc = c.corner_w = L['ws_bot'][j]; L['ws_side'] = np.vstack([Wc, S_[i + 1:]]); L['ws_bot'] = L['ws_bot'][:j + 1]; H_ = L['hood_side']; H_ = H_ if H_[0, 2] < H_[-1, 2] else H_[::-1]
        L['Aext'] = joinline(B, [Dc[None], Wc[None]], soft=0); L['hood_side'] = joinline(B, [Wc[None], H_[(H_[:, 2] > Wc[2] + .05) & (np.linalg.norm(H_ - Wc, axis=1) > .07)]], soft=.03)
    rng(c.cWS, np.vstack([L['ws_bot'], L['ws_top'], L['ws_side']])); rng(c.cBN, np.vstack([L['hood_side'], L['hood_front'], L['cowl']]))
    if 'bl_bot' in L: rng(c.cBL, np.vstack([L['bl_bot'], L['bl_top'], L['bl_side']]))
    c.feats_side = []; c.feats_hood = []; c.feats_q = []; c.feats_ring = []
    for f, z0, z1, w in sp.creases: P = c.line('s', y_of(f, z0, z1, 120)); ro = [-w * 2.3, -w, -w * .5, 0, w * .5, w, w * 2.3]; c.feats_side.append((B.cP.proj(P), ro, .04)); c.feats_ring.append((B.cN.proj(P), ro, .04)); c.feats_q.append((B.cQ.proj(P), ro, .04))
    for f, z0, z1, w in sp.hood_creases: zz = np.linspace(z0, z1, 80); P = c.line('t', np.stack([f(zz), zz], 1)); c.feats_hood.append((c.cBN.proj(P), [-w, -w * .35, w * .35, w], .04))
    return L

def belt_warp(by, k=9., w0=.026):
    """triangulation metric of a door skin: the rolled edge under the window line is stretched about ten times"""
    from scipy.special import erf
    return lambda q: np.stack([q[:, 0], q[:, 1] - k * w0 * math.sqrt(pi) / 2 * erf((by(q[:, 0]) - q[:, 1]) / w0)], 1)
def doors(c, r):
    """side doors: skin, frame, glass, mouldings, inner shell. polygons live in the polar chart"""
    B, sp, L, m = c.B, c.sp, c.L, c.m; ch = B.cP; out = {}; four = 'B' in L
    out['fl'] = c.reg(ch, [L['A'], L['dtop'], L['B'] if four else L['C'], L['sill']], c.pt('s', *sp.door_seed[0]), dbg=c.dbg)
    if four: out['rl'] = c.reg(ch, [L['B'], L['dtop'], L['C'], L['sill']], c.pt('s', *sp.door_seed[1]), dbg=c.dbg)
    q = ch.proj(L['belt']); q = q[np.argsort(q[:, 0])]; by = c.by = lambda u: np.interp(u, q[:, 0], q[:, 1])
    for k, D in out.items():
        D = big(D.buffer(-sp.door_r, quad_segs=10).buffer(sp.door_r, quad_segs=10)); out[k] = D; x0, y0, x1, y1 = D.bounds; node = 'door_' + k; hz, hy = sp.hinges[k]; P = c.pt('s', hz, hy); piv = P + [-.045, 0, 0]; R = axis_frame(sp.hinge_ax); MX = np.array([-1., 1, 1]); Rm = axis_frame(np.array(sp.hinge_ax) * MX); op = math.radians(sp.door_open)
        c.hinge(node, 'body', piv, (0, 1, 0), 0, -op, R); c.hinge(mirname(node), 'body', piv * MX, (0, 1, 0), 0, op, Rm); lv = c.livery(node, ch) if c.livery else None
        skin = D.intersection(below(by, x0, x1)); ub = np.linspace(x0, x1, 40); panel(r, ch, skin, node, 'paint', feats=c.feats_side + [(np.stack([ub, by(ub) - sp.belt_f * 1.75], 1), [-.052, -.031, -.0145, -.0070, 0, .0065, .0125], .045, 1, 1)], h=sp.h_side, split=lv, warp=belt_warp(by))
        fw = sp.frame_w; hole = big(D.buffer(-fw, quad_segs=8).intersection(above(by, x0, x1, .0065)))
        if k in sp.sail: hole = big(hole.intersection(box(-9, -9, sp.sail[k], 9)) if sp.sail[k] > 0 else hole.intersection(box(-sp.sail[k] - 3, -9, 9, 9)))
        hole = rounded(hole, sp.glass_r); c.glass[k] = hole; frame = D.intersection(above(by, x0, x1, .0045)).difference(hole)
        for g in geoms(frame, 1e-4): panel(r, B.cG, g, node, sp.frame_mat, gap=.0018, er=.0014, dep=.012, off=-.0008, h=.05, rnd=0)
        gn = 'glass_' + k; c.slide(gn, node, hole, ch, piv, R); c.slide(mirname(gn), mirname(node), hole, ch, piv * MX, Rm)
        panel(r, B.cG, hole.buffer(.004), gn, sp.side_glass if k == 'fl' or not sp.privacy else 'glass_tint', gap=0, er=.0008, dep=.004, off=-.0048, h=.06, rnd=0, flod=0, fmat='glass_tint')
        uu = np.linspace(x0, x1, 500); uu = uu[shapely.contains_xy(D.buffer(-.0035), uu, by(uu))]; u = np.linspace(uu[0], uu[-1] if four and k == 'fl' else min(uu[-1], hole.bounds[2] + .012), 60); trim(r, ch, np.stack([u, by(u) + .001], 1), node, sp.belt_mat, [(-.0075, -.006), (-.0075, .0028), (.0060, .0034), (.0080, -.007)], .0022, .035, seg=2)
        if sp.dlo_trim: trim(r, B.cG, big(hole.buffer(.0032)), node, sp.dlo_trim, [(-.0032, -.006), (-.0032, .0012), (.0032, .0012), (.0032, -.002)], .001, .03, True)
        door_inner(c, r, k, D, hole, node); door_jamb(c, r, D)
        if Q.detail > 1: P_, N_, B_, _ = beltring(c, D, .03 * Q.h); sweep(r, 'body', 'rubber', P_, B_, -N_, [(-.013, .0115, 0, -1), (.0055, .0115, 0, -1)], True, 1)
    return out
def beltring(c, pg, step):
    """outline of a door in 3-D: lower body surface below the belt, greenhouse surface above it (no fillet in between)"""
    B = c.B; r = np.array(pg.exterior.coords)[:-1, :2]; r = r if pg.exterior.is_ccw else r[::-1]; r = resample(r, .004, closed=True); d = r[:, 1] - c.by(r[:, 0]); r = r[(d > .004) | (d < -.036)]; up = r[:, 1] > c.by(r[:, 0]); st = np.flatnonzero(up != np.roll(up, 1))
    if len(st):      # keep the points on both sides of the belt step, thin the runs in between
        r = np.roll(r, -st[0], 0); st = np.append(st - st[0], len(r)); r = r[np.concatenate([np.unique(np.round(np.linspace(a, b_ - 1, max(2, int(math.ceil((b_ - a) * .004 / step)) + 1))).astype(int)) for a, b_ in zip(st[:-1], st[1:])])]
    else: r = resample(r, step, closed=True)
    up = r[:, 1] > c.by(r[:, 0]); e = 1e-3; t = nrm(np.roll(r, -1, 0) - np.roll(r, 1, 0)); o = np.stack([t[:, 1], -t[:, 0]], 1); P = np.where(up[:, None], B.cG.lift(r), B.cP.lift(r)); P2 = np.where(up[:, None], B.cG.lift(r + o * e), B.cP.lift(r + o * e)); ok = ~(np.isnan(P[:, 0]) | np.isnan(P2[:, 0])); r, P, P2, up = r[ok], P[ok], P2[ok], up[ok]; N = np.where(up[:, None], grad(B.Fgreen, P), grad(B.Flow, P)); k = np.array([.25, .5, .25]); N[~up, 1] = np.minimum(N[~up, 1], .25); N = nrm(N); b = P2 - P; b = nrm(b - N * (b * N).sum(1)[:, None]); return P, N, b, r
def ringband(m, ch, pg, node, mat, prof, step=.035, lod=2, flip=1, sym=False, pre=None, alt=None, dlim=None):
    """hard-edged bands parallel to a polygon outline; prof rows (inset, depth below the surface).  alt = (mask per ring point, material) for part of the ring"""
    P0, N0, B0, uv = pre or ringlift(ch, pg, step * Q.h); n = len(P0); N0, B0 = calm(N0, B0); X = [P0 - B0 * i - N0 * (d if dlim is None else np.minimum(d, dlim)[:, None]) for i, d in prof]; t = np.roll(P0, -1, 0) - np.roll(P0, 1, 0); La = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([P0, P0[:1]]), axis=0), axis=1))]); Ld = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.array(prof, float)[:, :2], axis=0), axis=1))]); skip = (np.abs(uv[:, 0] - (0. if sym is True else sym)) < 1e-4) if sym is not False and sym is not None else np.zeros(n, bool); sk = skip & np.roll(skip, -1)
    for j in range(len(X) - 1):
        nn = nrm(np.cross(t, X[j + 1] - X[j])) * flip; Y = np.concatenate([X[j], X[j][:1], X[j + 1], X[j + 1][:1]]); NN = np.concatenate([nn, nn[:1], nn, nn[:1]]); T = grid_tris(2, n + 1); keep = ~np.concatenate([sk, sk]); mt = mat if isinstance(mat, str) else mat[j]; UV_ = np.stack([np.tile(La, 2), np.repeat(Ld[j:j + 2], n + 1)], 1)
        if alt is None or mt != 'paint': m.add(node, mt, Y, NN, UV_, orient(Y, NN, T[keep]), lod); continue
        am = alt[0] & np.roll(alt[0], -1); am = np.concatenate([am, am]); m.add(node, mt, Y, NN, UV_, orient(Y, NN, T[keep & ~am]), lod); m.add(node, alt[1], Y, NN, UV_, orient(Y, NN, T[keep & am]), lod)
def pdepth(c, P):
    """thickness of the pillars and rails between the outer skin and the cabin trim: slim above the belt, deep below it"""
    L = c.L['belt']; o = np.argsort(L[:, 2]); yb = np.interp(P[:, 2], L[o, 2], L[o, 1]); return lerp(.129, .054, sst(yb - .02, yb + .06, P[:, 1]))
def door_jamb(c, r, D):
    """body side of the aperture: seal seat + painted jamb going inboard (faces into the opening)"""
    if Q.detail >= 2: pre = beltring(c, D, .045 * Q.h); ringband(r, c.B.cP, D, 'body', ['paint', 'rubber', 'rubber', 'paint', 'plastic_black'], [(-.004, .0135), (.014, .0145), (.016, .026), (.026, .026), (.034, .085), (.040, .125)], .045, 1, flip=-1, pre=pre, alt=(pre[3][:, 1] > c.by(pre[3][:, 0]), 'plastic_black'), dlim=pdepth(c, pre[0]) - .004)
def door_inner(c, r, k, D, hole, node):
    """hem, painted inner frame, window reveal, trim card with armrest, pocket, handle, speaker"""
    if Q.detail < 2: return
    B, sp, by = c.B, c.sp, c.by; ch = B.cP; x0, y0, x1, y1 = D.bounds; pre = beltring(c, D.buffer(-.004), .05 * Q.h); ringband(r, ch, None, node, ['plastic_black', 'paint', 'paint'], [(0, .012), (.016, .0135), (.020, .045), (.028, .050)], .05, 1, flip=1, pre=pre, alt=(pre[3][:, 1] > by(pre[3][:, 0]), 'plastic_black')); ringband(r, B.cG, hole.buffer(.001), node, ['rubber', 'plastic_black'], [(0, .0035), (.002, .016), (-.002, .036)], .05, 1, flip=-1)
    lin = Disp(B.cG, -.047, True)
    for g in geoms(D.buffer(-.026).intersection(above(by, x0, x1)).difference(hole)): panel(r, lin, g, node, 'plastic_black', gap=0, er=0, h=.09, flange=False, rnd=0, lod=1)
    pz, py = ch.lift(np.stack([np.linspace(x0, x1, 40), by(np.linspace(x0, x1, 40)) - .16], 1)), None; ok = ~np.isnan(pz[:, 0]); o_ = np.argsort(pz[ok, 2]); Wz = np.poly1d(np.polyfit(pz[ok, 2], pz[ok, 0], 3)); belt3 = lambda zz: np.interp(zz, *(lambda q: q[np.argsort(q[:, 2])].T[[2, 1]])(c.L['belt']))
    card3 = xfer(big(D.buffer(-.030).intersection(below(by, x0, x1, -.004))), ch, B.cS); cx0, _, cx1, _ = card3.bounds; W = cx1 - cx0; T = lambda u: (u - cx0) / W
    def cx(zz, yy):
        t = T(zz); vb = yy - belt3(zz); base = .086 + .10 * np.clip(-vb - .30, 0, None) ** 1.5 * .6 + .016 * sst(-.075, .0, vb) * -1; arm = .052 * np.exp(-((vb + .235) / .036) ** 4) * sst(.02, .18, t) * sst(.98, .70, t); pull = -.024 * np.exp(-((vb + .222) / .017) ** 4 - ((t - .50) / .13) ** 4); pocket = .030 * sst(-.41, -.435, vb) * sst(-.62, -.58, vb) * sst(.04, .10, t) * sst(.84, .76, t); ins = -.006 * sst(-.055, -.075, vb) * sst(-.205, -.185, vb) * sst(.03, .06, t) * sst(.97, .94, t); return Wz(zz) - (base + arm + pull + pocket + ins)
    cd = Planar(lambda P: P[:, 0] - cx(P[:, 2], P[:, 1]), (1, 0, 0), (0, 0, 1), (0, 1, 0), 1.2, .3); fl_ = Disp(cd, 0., True); lo = Polygon(np.vstack([np.stack([(u_ := np.linspace(cx0 - .1, cx1 + .1, 40)), belt3(u_) - .066], 1), np.stack([u_, belt3(u_) - .194], 1)[::-1]])); ins = card3.buffer(-.028).intersection(lo); i_ = len(r.c); panel(r, fl_, card3, node, 'plastic_black', gap=0, er=0, h=.055, hmin=.014, atol=15, ctol=.0012, flange=False, rnd=0, lod=1, split=[(ins, sp.trim_mat)], uvs=4)
    for q in r.c[i_:]: q[2] = tuck(B, q[2], .012)
    # window-sill pad between card and glass
    u = np.linspace(cx0 + .004, cx1 - .004, 14 if Q.h < 1.3 else 6); yb = belt3(u); X = np.stack([cx(u, yb - .005), yb, u], 1); g = B.cG.lift(np.stack([u, by(u) + .02], 1)); gx = np.where(np.isnan(g[:, 0]), X[:, 0] + .05, g[:, 0]) - .012; wd = np.clip(gx - X[:, 0], .01, .12); S = np.array([X + [0, -.012, 0], X + [.004, .003, 0] , X + np.stack([wd * .5, 0 * wd + .009, 0 * wd], 1), X + np.stack([wd, 0 * wd + .004, 0 * wd], 1), X + np.stack([wd, 0 * wd - .03, 0 * wd], 1)]); S = tuck(B, S, .010); loft(r, node, 'plastic_black', S, False, flip=False, lod=1, uvs=4); q = r.c[-1]
    if q[3][:, 1].mean() < 0: q[3] = -q[3]; q[5] = q[5][:, [0, 2, 1]]
    if Q.detail < 3: return
    def at(t, dv): u = cx0 + W * t; v = float(belt3(u)) + dv; P = cd.lift([[u, v]]); return None if np.isnan(P).any() or not card3.contains(Point(u, v)) else (P[0], fl_.nuv(np.array([[u, v]]))[0])
    z = np.array([0, 0, 1.])
    q = at(.76, -.118)
    if q: P, N = q; U = nrm(np.cross(N, z)); R = np.stack([N, U, nrm(np.cross(N, U))], 1); rbox(r, node, 'chrome', P + N * .010, (.011, .018, .085), .005, 1, R, 1); rbox(r, node, 'plastic_gloss', P + N * .002, (.010, .040, .125), .004, 1, R, 1)
    q = at(.88 if k == 'fl' else .84, -.45)
    if q: lathe(r, node, 'plastic_black', [(.004, .0), (.004, .062), (.009, .066), (.009, .074), (-.002, .080)], 24, q[0], q[1], lod=0)
    q = at(.80, -.208)
    if q: rbox(r, node, 'plastic_gloss', q[0], (.030, .012, .11 if k == 'fl' else .05), .003, 1, None, 0)

def sidepanel(c, r, ch, g, node, **k):
    """outer panel; the one with the filler flap is built twice: plain for one side of the car, with the cut-out for the other"""
    fp = c._flap
    if fp is None or not g.contains(fp.buffer(.012)): panel(r, ch, g, node, 'paint', **k); return
    s = 1. if c.sp.fuel_side == 'l' else -1.; S = np.array([s, 1, 1.]); same = lambda n: n; here, there = (same, mirname) if s > 0 else (mirname, same); e = Rec(); panel(e, ch, g, node, 'paint', **k); e.emit(c.m, scale=S * [-1, 1, 1], name=there); e = Rec(); panel(e, ch, g.difference(fp), node, 'paint', **k)
    P = ch.lift(np.array(fp.exterior.coords)[:, :2]); P = P[~np.isnan(P[:, 0])]; zf, yc = P[:, 2].max(), (P[:, 1].min() + P[:, 1].max()) / 2; x = P[np.argmin(np.abs(P[:, 2] - zf) + np.abs(P[:, 1] - yc)), 0]; c.hinge('fuel_flap', here(node), np.array([x - .010, yc, zf - .004]) * S, (0, 1, 0), 0, -s * math.radians(108), axis_frame((0, 1, 0))); panel(e, ch, fp, 'fuel_flap', 'paint', **dict(k, feats=(), noflange=None)); d = .042
    ringband(e, ch, fp, node, ['rubber', 'plastic_black'], [(-.004, .0135), (.005, .0145), (.010, d)], .03, 1, flip=-1); panel(e, Disp(ch, -d, True), fp.buffer(-.0095), node, 'plastic_black', gap=0, flange=False, h=.08, rnd=0, lod=1); o = np.array(fp.centroid.coords); X = ch.lift(o)[0]; n = nrm(ch.normal(X[None])[0]); up = nrm(np.array([0, 1., 0]) - n * n[1]); R = np.stack([n, up, nrm(np.cross(n, up))], 1); w = min(c.sp.fuel[2:]) * .5
    if getattr(c.sp, 'plug', False):      # charging socket: bezel, contact plate, pins
        lathe(e, node, 'plastic_gloss', [(-d, w * .62), (-d + .012, w * .60), (-d + .012, w * .50), (-d + .004, w * .48), (-d + .004, 0)][::-1], 28, X, n, lod=0)
        for a, b, q in [(0, 0, .10), (-.24, .02, .085), (.24, .02, .085), (-.13, -.22, .075), (.13, -.22, .075), (-.13, .22, .055), (.13, .22, .055)]: lathe(e, node, 'alu', [(-d + .010, 0), (-d + .009, w * q), (-d + .004, w * q)], 8, X + R @ np.array([0, b * w, a * w]), n, lod=0)
    else: lathe(e, node, 'plastic_black', [(-d + .015, 0), (-d + .015, w * .58), (-d + .012, w * .64), (-d, w * .66)], 28, X, n, r=.0015, seg=1, lod=0); rbox(e, node, 'plastic_gloss', X - n * (d - .020), (.012, .011, w * 1.05), .002, 1, R, 0)
    e.emit(c.m, scale=S, name=here)
def body_side(c, r, D, cuts=()):
    """body side outer (A pillar, cant rail, C pillar, quarter, sill) + front fender"""
    B, sp, L = c.B, c.sp, c.L; ch = B.cQ; low = lambda P, uv: P[:, 1] < val(B.bot, P[:, 2]) + .0165; lv = lambda n: c.livery(n, ch) if c.livery else None
    side = c.reg(ch, [L[k] for k in sp.side_lines], c.pt('s', *sp.sill_seed), dbg=c.dbg); D = {k: xfer(d, B.cP, ch) for k, d in D.items()}; q = side.difference(unary_union([d.buffer(2e-5) for d in D.values()]))
    for p in cuts: q = q.difference(p)
    if B.gside is not None:      # rounded corners of the screens are filled by the pillar
        ro_, kc = screen_poly(c, c.cWS, 'ws'); vm = (ro_.bounds[1] + ro_.bounds[3]) / 2; kc = [k for k in kc if k.centroid.y > vm]; cn = [xfer(k, c.cWS, ch) for k in kc] + ([xfer(k, c.cBL, ch) for k in screen_poly(c, c.cBL, 'bl')[1]] if getattr(sp, 'rear_kind', '') == 'boot' else []); q = unary_union([q] + [k.buffer(.0012) for k in cn])
    foot = Point(ch.proj(L['Aext'][len(L['Aext']) // 2][None])[0]).buffer(.10); q = unary_union([clean(q, .008, .004), clean(q.intersection(foot), .0015, .0010)]).buffer(1e-5)      # fill pin holes at line crossings, drop slivers between the doors (not at the narrow pillar foot)
    c._flap = xfer(rounded(Polygon(superellipse((sp.fuel[0], sp.fuel[1]), sp.fuel[2] / 2, sp.fuel[3] / 2, 3.6)), .012), B.cS, ch) if sp.fuel and Q.detail > 1 else None
    for g in geoms(q): sidepanel(c, r, ch, g, 'body', feats=c.feats_q, h=sp.h_side, split=lv('body'), noflange=low)
    fen = c.reg(ch, [L[k] for k in sp.fender_lines if k != 'cowl'], c.pt('s', *sp.fender_seed), dbg=c.dbg)
    for p in cuts: fen = big(fen.difference(p))
    fen = big(clean(fen, .008, .004))
    c.m.node('fender_fl', 'body', (.85, sp.wr, sp.zf)); c.m.node('fender_fr', 'body', (-.85, sp.wr, sp.zf)); sidepanel(c, r, ch, fen, 'fender_fl', feats=c.feats_q, h=sp.h_side, split=lv('fender'), noflange=low); c.polys['side'], c.polys['fender'] = q, fen
    for k in ('A', 'bump_f', 'bump_r'): gutter(r, ch, ch.proj(L[k]), cut=cuts)
def screen_poly(c, ch, key):
    """glass outline with rounded corners (full width) + the corner pieces that stay sheet metal"""
    sp, L = c.sp, c.L; pg = c.reg(ch, [L[key + '_bot'], L[key + '_side'], L[key + '_top'], mid()], getattr(sp, key + '_seed') if len(getattr(sp, key + '_seed')) == 3 else c.pt('f' if key == 'ws' else 'r', *getattr(sp, key + '_seed')), dbg=c.dbg); fu = full(pg); ro = rounded(fu, sp.screen_r); return ro, geoms(fu.difference(ro).intersection(H0()), 2e-5)
def screen(c, r, ch, key, node, parent, frit, mat, low=0.):
    """bonded glass with black ceramic frit and gasket"""
    sp, L = c.sp, c.L; fu, _ = screen_poly(c, ch, key); h = half(fu); c.polys[key] = h; c.m.node(node, parent, c.B.on(ch, [[.001, (h.bounds[1] + h.bounds[3]) / 2]])[0])
    panel(r, ch, h, node, mat, gap=.0035, er=.0015, dep=.005, off=-.0035, h=.075, sym=0, rnd=0, flod=0, fmat='plastic_gloss'); inn = big(fu.buffer(-frit)); inn = rounded(big(affinity.translate(inn, 0, low).intersection(inn)), .05); band = half(fu.buffer(-.004).difference(inn)); panel(r, ch, band, node, 'plastic_gloss', gap=0, off=-.0050, h=.08, flange=False, sym=0, rnd=0, lod=2); panel(r, Disp(ch, -.0062, True), band, node, 'plastic_black', gap=0, h=.12, flange=False, sym=0, rnd=0, lod=1)
    P, N, Bo, uv = ringlift(ch, fu, .03 * Q.h); s = uv[:, 0] >= 0; k = next(i for i in range(len(s)) if s[i] and not s[i - 1]); idx = np.arange(k, k + s.sum()) % len(s); P, N, Bo = P[idx], N[idx], Bo[idx]; P[0, 0] = P[-1, 0] = 0.; sweep(r, node if parent != 'body' else 'body', 'rubber', P, Bo, N, fixn(rprof([(-.006, -.010), (-.005, -.0022), (.002, -.0012), (.004, -.012)], .0008, 1)), False, 1); return h
def glazing(c, r):
    B, sp, L = c.B, c.sp, c.L; lv = c.livery('roof', B.cT) if c.livery else None; screen(c, r, c.cWS, 'ws', 'glass_windshield', 'body', sp.frit, 'glass', .02)
    if 'bl_bot' in L: screen(c, r, c.cBL, 'bl', 'glass_rear', sp.bl_parent, sp.frit * .8, 'glass_tint' if sp.privacy else 'glass', .0)
    rf = c.reg(B.cT, [L[k] for k in sp.roof_lines] + [mid()], c.pt('t', .1, sp.roof_seed), dbg=c.dbg); c.polys['roof'] = rf; panel(r, B.cT, rf, 'body', sp.roof_mat, h=.07, sym=0, gap=.004, er=.003, dep=.012, split=lv, hb=.05)
    P, N, Bo, uv = linelift(B.cT, B.cT.proj(L['ditch']), .05); k = shapely.distance(shapely.points(uv), rf) < .010; P, N, Bo = P[k] - N[k] * .0085, N[k], Bo[k]; sweep(r, 'body', 'rubber', P, Bo, N, [(-.012, 0, 0, 1), (.012, 0, 0, 1)], lod=1)
def bonnet(c, r, cuts=()):
    B, sp, L = c.B, c.sp, c.L; ch = c.cBN; pg = c.reg(ch, [L['hood_side'], L['hood_front'], L['cowl'], mid()], c.pt('t', *sp.hood_seed), dbg=c.dbg)
    for p in cuts: pg = big(pg.difference(p))
    pg = half(rounded(full(pg), .012)); c.polys['bonnet'] = pg; Z = L['cowl'][0]; c.hinge('bonnet', 'body', (0, Z[1] - .03, Z[2] + .02), (1, 0, 0), 0, -math.radians(sp.hood_open)); panel(r, ch, pg, 'bonnet', 'paint', h=.055, sym=0, feats=c.feats_hood, hb=.045, dep=.018, split=c.livery('bonnet', ch) if c.livery else None)
    if Q.detail > 1: inner = Disp(ch, lambda uv, P: -.022 - .016 * np.cos(uv[:, 0] * 12) ** 2 * sst(.0, .10, shapely.distance(shapely.points(uv), pg.exterior)), True); panel(r, inner, half(full(pg).buffer(-.02)), 'bonnet', 'paint', gap=0, flange=False, h=.10, hmin=.04, atol=20, sym=0, rnd=0, lod=0)
    if Q.detail > 2 and getattr(sp, 'hood_pad', True):      # sound insulation mat clipped to the inner frame
        x0, y0, x1, y1 = pg.bounds; f = full(pg).buffer(-.10); q = big(f.difference(unary_union([Polygon([(s * x1, e), (s * x1, e + d * .34), (s * (x1 - .30), e)]) for s in (1, -1) for e, d in ((y0, 1), (y1, -1))]))); panel(r, Disp(ch, -.045, True), half(rounded(q, .04)), 'bonnet', 'carpet', gap=0, er=.005, dep=.009, h=.16, hmin=.06, atol=20, sym=0, rnd=0, lod=0)
        for u, v in ((.0, .22), (.0, .80), (.55, .30), (.55, .72)): p = ch.lift(np.array([[x1 * u + .002, y0 + (y1 - y0) * v]]))[0]; n = ch.normal(p[None])[0]; lathe(r if u else c.m, 'bonnet', 'plastic_black', [(-.044, .011), (-.049, .007), (-.049, 0)], 10, p, n, lod=0) if not np.isnan(p[0]) else None
    P, N, Bo, uv = ringlift(ch, full(pg), .03 * Q.h); s_ = uv[:, 0] >= 0; k = next(i for i in range(len(s_)) if s_[i] and not s_[i - 1]); i_ = np.arange(k, k + s_.sum()) % len(s_); sweep(r, 'body', 'rubber', P[i_], Bo[i_], -N[i_], [(-.013, .0165, 0, -1), (.0055, .0165, 0, -1)], False, 1)
    if sp.cowl_panel: cowl(c, r)
def cowl(c, r):
    """scuttle: grained plastic panel between bonnet, windshield, pillar foot and wing; a dark layer below closes the gaps around it"""
    B, L = c.B, c.L; ch = B.cT; z_ = lambda l: l[int(np.argmin(np.abs(l[:, 0] - .1)))][2]; pg = c.reg(ch, [L['cowl'], L['hood_side'], L['Aext'], L['ws_bot'], mid()], c.pt('t', .1, (z_(L['cowl']) + z_(L['ws_bot'])) / 2), dbg=c.dbg); ro_, kc = screen_poly(c, c.cWS, 'ws'); vm = (ro_.bounds[1] + ro_.bounds[3]) / 2; pg = big(unary_union([pg.buffer(1e-5)] + [xfer(k, c.cWS, ch).buffer(.0014) for k in kc if k.centroid.y < vm])); pg = half(rounded(full(pg), .005)); c.polys['cowl'] = pg      # incl. the rounded lower corners of the glass
    panel(r, ch, pg, 'body', 'plastic_black', gap=.0022, er=.0016, dep=.012, off=-.0030, h=.055, sym=0, rnd=0, uvs=4., lod=2, flod=1); panel(r, Disp(ch, -.017, True), half(big(full(pg).buffer(.014))), 'body', 'rubber', gap=0, flange=False, h=.09, sym=0, rnd=0, lod=2, atol=14)
def lipline(c, x1=.66, drop=.16, corner=False):
    """edge of a boot lid / ducktail / shelf below a tailgate window: where the skin turns from top to rear (45 degrees).  corner: the concave line above that shelf instead"""
    B = c.B; xs = np.linspace(.001, x1, 34); yt = c.L['boot_top'][:, 1].max() + .06 if 'boot_top' in c.L else c.L['bl_bot'][:, 1].max() + .03; ys = np.linspace(yt, yt - drop - .06, 170); o = []
    for x in xs:
        P = B.cR.lift(np.stack([0 * ys + x, ys], 1)); ok = ~np.isnan(P[:, 0]); P = P[ok]
        if len(P) < 9: continue
        N = B.cR.normal(P); s = N[:, 1] + N[:, 2]; k = np.flatnonzero((s[:-1] < 0) & (s[1:] >= 0) if corner else (s[:-1] >= 0) & (s[1:] < 0))
        if len(k): i = k[0]; t = s[i] / (s[i] - s[i + 1]); o.append(P[i] * (1 - t) + P[i + 1] * t)
    if len(o) < 4: return None
    o = np.array(o); o = o[np.concatenate([[True], np.cumprod(np.linalg.norm(np.diff(o, axis=0), axis=1) < .035).astype(bool)])]
    if len(o) > 11:      # even polynomial through the samples: the rows laid along this line must not carry its sampling noise
        A = np.stack([o[:, 0] ** e for e in (0, 2, 4, 6)], 1) / .66 ** np.array([0, 2, 4, 6]); f = A @ np.linalg.lstsq(A, o[:, 1:], rcond=None)[0]; d = float(np.abs(f - o[:, 1:]).max()); print('  lip line: %d points, fit within %.2f mm' % (len(o), d * 1e3)) if Q.h < 1.3 else None
        o[:, 1:] = f if d < 2.5e-3 else gaussian_filter1d(o[:, 1:], 1.5, axis=0, mode='nearest')
    return o if len(o) > 3 else None
def deckstrip(c, r):
    """black weather strip in the gutter between rear window and boot lid"""
    L = c.L; f = lambda l: resample(np.vstack([[np.array([0, *l[np.argmin(np.abs(l[:, 0]))][1:]])], l[l[:, 0] > .004]]), n=15 if Q.h < 1.3 else 6); a, b = f(L['bl_bot'][np.argsort(L['bl_bot'][:, 0])]), f(L['boot_top'][np.argsort(L['boot_top'][:, 0])]); m_ = min(a[-1, 0], b[-1, 0]); d = nrm((b - a) * [0, 1, 1]); S = np.array([a - d * .010 - [0, .010, 0], a + d * .004 - [0, .0085, 0], (a + b) / 2 - [0, .010, 0], b - d * .004 - [0, .0085, 0], b + d * .016 - [0, .012, 0]]); e = Rec(); loft(e, 'body', 'rubber', S, False, flip=False, lod=2); q = e.c[0]; s_ = 1 if q[3][:, 1].mean() > 0 else -1; r.add('body', 'rubber', q[2], q[3] * s_, q[4], orient(q[2], q[3] * s_, q[5]), 2)
def boot(c, r, cuts=()):
    """notchback boot lid seen from the oblique rear-top chart"""
    sp, L = c.sp, c.L; ch = c.cRT; ch.prep(0, 1.0, *(lambda q: (q[:, 1].min() - .05, q[:, 1].max() + .05))(ch.proj(np.vstack([L['boot_side'], L['boot_bot']])))); pg = c.reg(ch, [L['boot_side'], L['boot_bot'], L['boot_top'], mid()], c.pt('t', .1, sp.boot_seed), dbg=c.dbg); fo = rounded(full(pg), .010); c.boot_open = fo
    for p in cuts: pg = big(pg.difference(p))
    pg = half(rounded(full(pg), .010)); c.polys['boot'] = pg; Z = L['boot_top'][len(L['boot_top']) // 2 if L['boot_top'][0, 0] < 0 else 0]; c.hinge('boot', 'body', (0, Z[1] - .02, Z[2] + .03), (1, 0, 0), 0, math.radians(sp.boot_open)); panel(r, ch, pg, 'boot', 'paint', h=.05, sym=0, dep=.016, split=c.livery('boot', ch) if c.livery else None, feats=[(ch.proj(f), o, .04) for f, o in getattr(c, 'boot_feats', [])])
    if Q.detail > 1: panel(r, Disp(ch, -.03, True), half(full(pg).buffer(-.02)), 'boot', 'plastic_black', gap=0, flange=False, h=.12, hmin=.04, atol=22, sym=0, rnd=0, lod=0)
    if Q.detail > 1: ringband(c.m, ch, fo, 'body', ['paint', 'rubber', 'paint', 'plastic_black'], [(-.004, .0165), (.014, .018), (.022, .030), (.030, .07), (.036, .10)], .05, 1, flip=-1)
    P, N, Bo, uv = ringlift(ch, fo, .03 * Q.h); s_ = uv[:, 0] >= 0; k = next(i for i in range(len(s_)) if s_[i] and not s_[i - 1]); i_ = np.arange(k, k + s_.sum()) % len(s_); sweep(r, 'body', 'rubber', P[i_], Bo[i_], -N[i_], [(-.013, .015, 0, -1), (.0055, .015, 0, -1)], False, 1)
