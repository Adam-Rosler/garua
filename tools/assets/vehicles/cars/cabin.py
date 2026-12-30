"""Interior: seats, belts, dashboard, screens, steering wheel, console, pedals, linings, floor; and the underbody."""
from extras import *
UVS = 4.   # interior textile uv scale (repeats per metre)
def pad(m, node, Cn, F, w, tf, tb, bol, mat='fabric', matb='leather', ins=.60, p=3.6, n=38, grooves=(), U=(1, 0, 0), caps=(True, True), lod=2, side=0.):
    """upholstered pad: closed super-elliptic sections along centre line Cn with front normals F; bolsters + stitched insert"""
    Cn, F = np.asarray(Cn, float), nrm(np.asarray(F, float)); k = len(Cn); n = Q.seg(n, 14); w, tf, tb, bol = (np.broadcast_to(np.asarray(q, float), (k,)) for q in (w, tf, tb, bol)); a = np.linspace(0, 2 * pi, n, endpoint=False) + pi / n; cs, sn = np.cos(a), np.sin(a); ex = 2 / p
    X = np.sign(cs) * np.abs(cs) ** ex; Dn = np.abs(sn) ** ex; g = np.abs(X); fr = sn > 0; S = []
    for i in range(k):
        d = np.where(fr, tf[i] * Dn + bol[i] * np.exp(-((g - .83) / .17) ** 2) * Dn - .0055 * np.exp(-((g - ins) / .035) ** 2), -tb[i] * Dn)
        for (i0, dep) in grooves: d = d - np.where(fr & (g < ins + .02), dep * math.exp(-((i - i0) / .45) ** 2), 0)
        S.append(Cn[i] + (X * w[i])[:, None] * np.asarray(U, float) + d[:, None] * F[i])
    e = Rec(); loft(e, node, 'x', np.array(S), True, *caps, lod=lod, uvs=UVS)
    for _, _, P, N, uv, T, l, _ in e.c:
        if len(T) > n * 1.5:
            j = (T % (n + 1)).min(1); j2 = (T % (n + 1)).max(1); q = np.append(g, g[0]); f2 = np.append(fr, fr[0]); ic = (q[T % (n + 1)].max(1) < ins + .012) & f2[T % (n + 1)].all(1); m.add(node, mat, P, N, uv, T[ic], l); m.add(node, matb, P, N, uv, T[~ic], l)
        else: m.add(node, matb, P, N, uv, T, l)
def seat(m, node, x, z, y, mats=('fabric', 'leather'), sc=1., recl=21., bucket=0., parent='interior', head=True, belt=True, low=.0, rails=True):
    """front seat; (z,y) = joint of cushion and back (surface of the seat ~ hip point - 9 cm)"""
    m.node(node, parent, (x, y - .20, z + .2)); a, b = mats; k = 11 if Q.h < 1.3 else 6; t = np.linspace(0, 1, k); r3 = lambda q, e0, e1: np.minimum(np.minimum(1, (q / e0 + .02) ** .5), np.minimum(1, ((1 - q) / e1 + .02) ** .5)); L = .52 * sc
    c = np.stack([0 * t + x, y - .058 + .050 * t + .012 * np.sin(t * pi), z - .05 + L * t], 1); f = np.stack([0 * t, 0 * t + 1, -.09 + .25 * t ** 4], 1); rr = r3(t, .06, .12); pad(m, node, c, f, .258 * sc * (.93 + .07 * rr) * (1 - .05 * t), .058 * rr, .055 * rr, (.026 + bucket * .03) * rr * (1 - .35 * t), a, b, grooves=((k * .55, .004), (k * .8, .004)))
    A = math.radians(recl); H = .625 * sc; up = np.array([0, math.cos(A), -math.sin(A)]); fw = np.array([0, math.sin(A), math.cos(A)]); s = np.linspace(0, 1, k + 2); base = np.array([x, y - .035, z - .035]); c = base + (s * H)[:, None] * up + (.020 * np.sin(s * pi * .9) - .045)[:, None] * fw; rr = r3(s, .05, .10); wd = np.interp(s, [0, .3, .62, .85, 1], [.235, .252, .250, .222, .165]) * sc; pad(m, node, c, np.tile(fw, (len(s), 1)), wd * (.90 + .10 * rr), np.interp(s, [0, .4, 1], [.055, .062, .040]) * rr, np.interp(s, [0, .5, 1], [.060, .052, .032]) * rr, np.interp(s, [0, .25, .7, 1], [.02, .048 + bucket * .03, .034 + bucket * .02, .0]) * rr, a, b, grooves=((3, .004), (5, .004), (7, .004)))
    if head:
        top = base + up * (H + .025) - fw * .040; s = np.linspace(0, 1, 7 if Q.h < 1.3 else 4); c = top + (s * .185)[:, None] * up + (.012 * np.sin(s * pi))[:, None] * fw + fw * .012; rr = r3(s, .16, .22); pad(m, node, c, np.tile(fw, (len(s), 1)), .134 * (.86 + .14 * rr), .046 * rr, .040 * rr, 0, b, b, ins=.72, n=26)
        for dx in (-.055, .055): tube(m, node, 'chrome', [top + [dx, 0, 0] - up * .06, top + [dx, 0, 0] + up * .03], .0055, 8, lod=0)
    rbox(m, node, 'plastic_black', (x, y - .150, z + .20), (.42 * sc, .075, .40), .02, 1, lod=1)
    for sx in (-1, 1): rbox(m, node, 'steel', (x + sx * .19, y - .215 - low / 2, z + .21), (.035, .060 + low, .46), .006, 1, lod=0) if rails else None; rbox(m, node, 'plastic_black', (x + sx * .262 * sc, y - .090, z + .08), (.030, .085, .30), .014, 1, lod=1)
    if belt: inn = -np.sign(x); rbox(m, node, 'plastic_black', (x + inn * .275, y - .005, z + .03), (.022, .115, .048), .008, 1, rot((1, 0, 0), -.25), 1); rbox(m, node, 'em_red', (x + inn * .275, y + .049, z + .010), (.014, .006, .026), .002, 1, rot((1, 0, 0), -.25), 0) if False else rbox(m, node, 'lens_red', (x + inn * .275, y + .050, z + .012), (.013, .006, .026), .002, 1, rot((1, 0, 0), -.25), 0)
def bench(m, node, z, y, w=.655, mats=('fabric', 'leather'), recl=24., H=.60, L=.47, heads=(-.36, 0, .36), parent='interior', split=True):
    m.node(node, parent, (0, y, z)); a, b = mats; k = 9 if Q.h < 1.3 else 5; t = np.linspace(0, 1, k); r3 = lambda q, e0, e1: np.minimum(np.minimum(1, (q / e0 + .02) ** .5), np.minimum(1, ((1 - q) / e1 + .02) ** .5)); A = math.radians(recl); up = np.array([0, math.cos(A), -math.sin(A)]); fw = np.array([0, math.sin(A), math.cos(A)]); secs = [(-w * .61, w * .39), (0, w * .21), (w * .61, w * .39)] if split else [(0, w)]
    for x, hw in secs:
        c = np.stack([0 * t + x, y - .055 + .045 * t, z - .04 + L * t], 1); f = np.stack([0 * t, 0 * t + 1, -.08 + .25 * t ** 4], 1); rr = r3(t, .06, .14); pad(m, node, c, f, hw * (.985 + .015 * rr), .055 * rr, .075 * rr, .012 * rr if abs(x) > .01 else 0, a, b, n=30, ins=.70 if abs(x) > .01 else .5, p=5)
        s = np.linspace(0, 1, k + 1); base = np.array([x, y - .03, z - .03]); c = base + (s * H)[:, None] * up - .050 * fw + (.014 * np.sin(s * pi))[:, None] * fw; rr = r3(s, .05, .10); pad(m, node, c, np.tile(fw, (len(s), 1)), hw * (.985 + .015 * rr), .055 * rr, .050 * rr, .016 * rr if abs(x) > .01 else 0, a, b, n=30, ins=.70 if abs(x) > .01 else .5, p=5, grooves=((3, .004), (6, .004)))
    for hx in heads:
        top = np.array([hx, y - .03, z - .03]) + up * (H - .005) - fw * .040; s = np.linspace(0, 1, 6 if Q.h < 1.3 else 4); c = top + (s * .135)[:, None] * up; rr = r3(s, .2, .25); pad(m, node, c, np.tile(fw, (len(s), 1)), .128 * (.88 + .12 * rr), .040 * rr, .036 * rr, 0, b, b, ins=.72, n=22)
def ribbon(m, node, mat, P, nn, w=.047, lod=1, step=.05):
    P = smooth3(P, step); nn = np.broadcast_to(np.asarray(nn, float), P.shape); T = nrm(np.gradient(P, axis=0)); S = nrm(np.cross(T, nn)); X = np.concatenate([P - S * w / 2, P + S * w / 2]); k = len(P); N = np.concatenate([nn, nn]); G = grid_tris(2, k); m.add(node, mat, X, nrm(N), X[:, [2, 1]] * UVS, orient(X, N, G), lod); m.add(node, mat, X - nrm(N) * .0015, -nrm(N), X[:, [2, 1]] * UVS, orient(X, -N, G), lod)
def quad(m, node, mat, c, u, v, w, h, uv=(0, 0, 1, 1), lod=2):
    """rectangle centre c, unit axes u (reader's right), v (up), normal u x v; uv = (u0,v0,u1,v1) with v0 = top"""
    u, v = nrm(np.array(u, float)), nrm(np.array(v, float)); n = np.cross(u, v); X = np.array([c - u * w / 2 - v * h / 2, c + u * w / 2 - v * h / 2, c + u * w / 2 + v * h / 2, c - u * w / 2 + v * h / 2]); u0, v0, u1, v1 = uv; m.add(node, mat, X, np.tile(n, (4, 1)), [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], [[0, 1, 2], [0, 2, 3]], lod)
def dash(c, o):
    """o: z (driver-side face), y (top), zf (front end under the glass), w half width, style, tablet, wheel"""
    m = c.m; n = 'interior'; z, y, zf, w = o.dz, o.dy, o.dzf, o.dw; sty = o.dstyle; base = [(zf, y - .035), (lerp(z, zf, .55), y - .006), (z + .125, y, .10), (z + .045, y - .025, .06), (z + .012, y - .085, .02), (z + .006, y - .118, .006), (z + .024, y - .122, .006), (z + .026, y - .172, .006), (z + .004, y - .178, .010), (z - .008, y - .235, .04), (z + .035, y - .335, .06), (z + .13, y - .42, .05), (z + .30, y - .47)]; bp = resample(fillet(base, seg=.008), n=34 if Q.h < 1.3 else 14); xs = np.linspace(-w, w, 31 if Q.h < 1.3 else 11); S = []
    dx = o.wx
    for x in xs:
        q = bp.copy(); g = math.exp(-((x - dx) / .178) ** 6); f = sst(y - .10, y - .02, q[:, 1]) * sst(z + .30, z + .10, q[:, 0]); q[:, 1] += g * f * o.hood * (1 - .25 * ((x - dx) / .17) ** 2); q[:, 0] -= g * f * .028; q[:, 0] += .055 * (abs(x) / w) ** 6 + (.012 * math.cos(x / w * pi / 2) if sty != 'flat' else 0); q[:, 1] -= .012 * (abs(x) / w) ** 4
        zl = c.B.WS(np.full(len(q), abs(x)), q[:, 1] + .02) - .055; q[:, 0] = np.minimum(q[:, 0], np.maximum(zl, z + .02)); lim = val(c.ws_y, q[:, 0] + .55 * x * x) - .045; q[:, 1] = np.minimum(q[:, 1], np.maximum(lim, y - .10)); S.append(np.stack([0 * q[:, 0] + x, q[:, 1], q[:, 0]], 1))
    S = np.array(S); e = Rec(); loft(e, n, 'x', S, False, flip=False, lod=2, uvs=UVS); _, _, P, N, uv, T, _, _ = e.c[0]
    if (N * (P - np.array([0, y - .25, z + .45]))).sum(1).mean() < 0: N = -N; T = T[:, [0, 2, 1]]
    yc = P[T].mean(1)[:, 1]; kb = T.min(1) % len(bp); band = (bp[np.clip(kb, 0, len(bp) - 1), 1] < y - .120) & (bp[np.clip(kb + 1, 0, len(bp) - 1), 1] > y - .180); top = yc > y - .11; m.add(n, 'plastic_black', P, N, uv, T[~band & ~top], 2); m.add(n, o.dtop, P, N, uv, T[top], 2); m.add(n, o.dtrim, P, N, uv, T[band], 2)
    c0 = lambda x, dy, dz: np.array([x, y + dy, z + dz]); xr = np.array([-1., 0, 0])     # reader (driver) looks towards +Z: his right is -X
    if Q.detail > 1:
        tl = nrm(np.array([0, 1, .30])); nn = np.cross(xr, tl)      # screens lean back
        if o.cluster == 'digital': rbox(m, n, 'plastic_gloss', c0(dx, -.030, .018), (.300, .108, .014), .005, 1, np.stack([xr, tl, nn], 1), 2); quad(m, n, 'screen', c0(dx, -.030, .018) + nn * .0076, xr, tl, .286, .096, (0, 0, 1, .335))
        elif o.cluster == 'old':      # two round analogue instruments + fuel/temperature strip behind one pane, valve radio in the centre
            rbox(m, n, 'plastic_gloss', c0(dx, -.040, .020), (.300, .112, .014), .005, 1, np.stack([xr, tl, nn], 1), 2)
            for q, uc in ((.070, .59), (-.070, .83)): P_ = c0(dx + q, -.040, .020) + nn * .0078; quad(m, n, 'screen', P_, xr, tl, .098, .098, (uc - .08, .82, uc + .08, .98)); lathe(m, n, 'chrome', [(.0, .046), (.005, .047), (.005, .050), (-.003, .052)], 30, P_, nn, lod=1)
            rbox(m, n, 'plastic_gloss', c0(0, -.090, -.004), (.190, .056, .020), .004, 1, None, 1); quad(m, n, 'screen', c0(0, -.090, -.0146), xr, (0, 1, 0), .178, .044, (0, .82, .49, .92)); [lathe(m, n, 'chrome', [(.0, .011), (.016, .010), (.018, .008), (.018, 0)][::-1], 16, c0(x, -.090, -.014), (0, 0, -1), lod=0) for x in (-.078, .078)]
        else:
            quad(m, n, 'screen', c0(dx, -.045, .022), xr, tl, .290, .100, (0, 0, 1, .335))
            for q in (-.075, .075): lathe(m, n, 'chrome', [(.0, .046), (.004, .047), (.004, .050), (-.004, .052)], 30, c0(dx + q, -.045, .020), nn, lod=0)
        if o.tablet: tw, th, ty = o.tablet; cc = c0(0, ty, -.018); rbox(m, n, 'plastic_gloss', cc, (tw, th, .013), .006, 1, np.stack([xr, tl, nn], 1), 2); quad(m, n, 'screen', cc + nn * .0068, xr, tl, tw - .014, th - .014, (0, .345, .66, .80)); rbox(m, n, 'plastic_black', cc - nn * .03 - tl * th * .35, (.10, .05, .06), .01, 1, None, 0)
        for x in (-w * .90, -.128, .128, w * .90):
            vc = c0(x, -.147, .016 + .04 * (abs(x) / w) ** 6 + (0 if abs(x) > .3 else -.006)); rbox(m, n, 'plastic_gloss', vc, (.118, .054, .022), .006, 1, None, 1); rbox(m, n, 'under', vc - [0, 0, .0085], (.106, .042, .008), .003, 1, None, 0)
            for dy in (-.014, 0, .014): rbox(m, n, 'plastic_black', vc + [0, dy, -.0125], (.106, .0035, .010), .001, 1, rot((1, 0, 0), .35), 0)
        rbox(m, n, 'plastic_gloss', c0(0, -.215, .0), (.215, .055, .020), .006, 1, None, 1)
        for x in (-.078, .078): lathe(m, n, 'chrome', [(.0, .021), (.012, .021), (.016, .018)], 22, c0(x, -.215, -.010), (0, 0, -1), lod=1, r=[0, .003, 0]); lathe(m, n, 'plastic_black', [(.0155, 0), (.0155, .018)][::-1], 18, c0(x, -.215, -.010), (0, 0, -1), lod=0)
        for i in range(5): rbox(m, n, 'plastic_black', c0(-.040 + .020 * i, -.215, -.011), (.015, .018, .005), .002, 1, None, 0)
        rbox(m, n, 'plastic_black', c0(-w * .56, -.268, .012), (.36, .010, .010), .004, 1, None, 0)
def steering(c, o, spokes=3, R=.183):
    """node steering_wheel: local +Z = column axis towards the driver, + rotation = steer left"""
    m = c.m; ax = nrm(np.array([0, math.sin(math.radians(o.wtilt)), -math.cos(math.radians(o.wtilt))])); xl = np.array([-1., 0, 0]); yl = np.cross(ax, xl); Rm = np.stack([xl, yl, ax], 1); ce = np.array([o.wx, o.wy, o.wz]); c.hinge('steering_wheel', 'interior', ce, (0, 0, 1), 0, 7.85, Rm, typ='steering'); n = 'steering_wheel'; r = Rec(); a = np.linspace(0, 2 * pi, 40 if Q.h < 1.3 else 16, endpoint=False); rr = R * (1 - .06 * np.exp(-((a - 1.5 * pi) / .5) ** 4) * o.flat); tube(r, n, 'leather', np.stack([rr * np.cos(a), rr * np.sin(a), 0 * a], 1), .0150, 10, closed=True, u0=(1, 0, 0), lod=2, uvs=UVS)
    fr = (np.array([0, 0, -.012]), (1, 0, 0), (0, 1, 0)); hub = Polygon(superellipse((0, -.004), .070, .056, 3.0)); sp = []
    if spokes >= 3 or spokes == 2: sp += [poly([(-R + .006, .018), (-.05, .030), (-.05, -.026), (-R + .008, -.012)]), poly([(R - .006, .018), (.05, .030), (.05, -.026), (R - .008, -.012)])]
    if spokes >= 3: sp += [poly([(-.034, -.04), (.034, -.04), (.022, -R + .008), (-.022, -R + .008)]).difference(poly([(-.016, -.075), (.016, -.075), (.009, -R + .026), (-.009, -R + .026)]))]
    if spokes == 4: sp = [poly([(s * -R * .92, -.050), (s * -.05, .012), (s * -.05, -.030), (s * -R * .86, -.078)]) for s in (1, -1)] + [poly([(s * .012, -.04), (s * .05, -.03), (s * R * .55, -R * .82), (s * R * .42, -R * .89)]) for s in (1, -1)]
    extrude(r, n, 'plastic_black', unary_union(sp + [hub.buffer(-.01)]).buffer(.006).buffer(-.006), fr, .016, .003, lod=1); hp = Rec(); blob(r, n, 'leather', lambda P: ((np.abs(P[:, 0]) / .068) ** 3 + (np.abs(P[:, 1] + .004) / .054) ** 3 + (np.abs(P[:, 2] + .008) / .026) ** 3) ** (1 / 3) - 1, (0, -.004, -.008), 7, .15, lod=1, uvs=UVS)
    if Q.detail > 2:
        for s in (-1, 1): extrude(r, n, 'plastic_gloss', rounded(box(-.018, -.014, .018, .014), .006), (np.array([s * .098, .003, -.0095]), (1, 0, 0), (0, 1, 0)), .004, .001, lod=0)
        extrude(r, n, 'chrome', cen(o.emblem).buffer(0), (np.array([0, -.002, .0185]), (1, 0, 0), (0, 1, 0)), .003, .0006, lod=0)
    r.emit(m, R=Rm, t=ce); q = Rec(); lathe(q, 'interior', 'plastic_black', [(-.028, .030), (-.032, .048), (-.16, .055), (-.24, .05)], 20, (0, 0, 0), (0, 0, 1), r=.01, seg=1, lod=1)
    for s, l in ((1, .125), (-1, .125)): tube(q, 'interior', 'plastic_black', [(s * .03, .018, -.055), (s * l, .034, -.045)], np.array([.0055, .0085]), 8, lod=0)
    q.emit(m, R=Rm, t=ce)
def console(c, o):
    m = c.m; n = 'interior'; z0, z1 = o.dz + .10, o.cz1; prof = o.cprof; zs = np.linspace(z0, z1, 15 if Q.h < 1.3 else 6); h = np.interp(zs, *np.array(sorted(prof)).T); h = gaussian_filter1d(h, 1, mode='nearest'); S = []
    for z, y in zip(zs, h): q = rprof([(-.098, o.fy), (-.092, y), (.092, y), (.098, o.fy)], [0, .022, .022, 0], 3)[:, :2]; S.append(np.stack([q[:, 0], q[:, 1], 0 * q[:, 0] + z], 1))
    loft(m, n, 'plastic_black', np.array(S), False, False, True, lod=2, uvs=UVS); top = lambda z: float(np.interp(z, zs[::-1], h[::-1]))
    g = o.gz; gy = top(g)
    if o.gear == 'manual': lathe(m, n, 'leather', [(.0, .052), (.030, .036), (.058, .012)][::-1], 16, (0, gy - .002, g), (0, 1, 0), lod=1); tube(m, n, 'chrome', [(0, gy + .05, g), (.004, gy + .115, g - .012)], .0065, 8, lod=1); blob(m, n, 'leather', lambda P: np.linalg.norm(P * [1, .8, 1], axis=1) - .023, (0, 0, 0), 5, .06, t=(.005, gy + .135, g - .015), lod=1)
    elif o.gear == 'auto': rbox(m, n, 'plastic_gloss', (0, gy + .001, g), (.115, .008, .17), .003, 1, None, 1); rbox(m, n, 'leather', (0, gy + .050, g + .012), (.046, .070, .062), .018, 2, rot((1, 0, 0), -.2), 1); rbox(m, n, 'chrome', (0, gy + .012, g + .010), (.034, .020, .044), .008, 1, None, 0)
    else: lathe(m, n, 'chrome', [(.0, .034), (.018, .034), (.022, .030)], 28, (0, gy, g), (0, 1, 0), r=[0, .004, 0], lod=1); lathe(m, n, 'plastic_gloss', [(.0215, 0), (.0215, .030)][::-1], 24, (0, gy, g), (0, 1, 0), lod=1)
    for dz in (-.155, -.245): q = top(g + dz); lathe(m, n, 'plastic_gloss', [(.0015, .036), (.0015, .040), (-.002, .043)], 24, (0, q, g + dz), (0, 1, 0), lod=0); lathe(m, n, 'under', [(.0008, 0), (.0008, .037)][::-1], 18, (0, q, g + dz), (0, 1, 0), lod=0)
    if o.arm: a0, a1, ay = o.arm; rbox(m, n, 'leather', (0, ay, (a0 + a1) / 2), (.165, .060, abs(a1 - a0)), .022, 2, None, 1, UVS)
    if o.hbrake: hz = o.hbrake; hy = top(hz); tube(m, n, 'leather', [(-.062, hy + .012, hz - .16), (-.062, hy + .040, hz - .02), (-.062, hy + .055, hz + .055)], np.array([.010, .012, .014]), 10, lod=1)
def pillars(c, r, o):
    """trim of the A pillar + cant rail (one sweep between the windshield / roof seam and the top edge of the doors) and of the B pillar"""
    if Q.detail < 2: return
    B, L = c.B, c.L; yb = lambda P: (lambda q: np.interp(P[:, 2], q[:, 2], q[:, 1]))(L['belt'][np.argsort(L['belt'][:, 2])]); D = L['dtop']; D = D[D[:, 1] > yb(D) + .010]; D = resample(D, .075 * Q.h); W = L['ws_side'][np.argsort(L['ws_side'][:, 1])]; R_ = L['ditch'][np.argsort(-L['ditch'][:, 2])]; W = W[W[:, 2] > R_[0, 2]]; U0 = np.vstack([W, R_]); U0 = resample(U0, .01); k = np.maximum.accumulate(np.argmin(np.linalg.norm(D[:, None] - U0[None], axis=2), axis=1)); U = U0[k]; top = sst(.0, .12, W[-1, 2] - U[:, 2]) if len(W) else np.ones(len(U)); T = nrm(np.gradient(D, axis=0)); e = U - D; e = nrm(e - T * (e * T).sum(1)[:, None]); nu, nd = nrm(grad(B.F, U)), nrm(grad(B.Fgreen, D)); M = nrm(nu + nd); nd = nrm(nd * .7 + M * .3)
    a = U + e * lerp(.020, .034, top)[:, None] - nu * lerp(.011, .040, top)[:, None]; b = U + e * lerp(.006, .010, top)[:, None] - nu * .062; q = D - e * .012 - nd * .074; d = D - e * .036 - nd * .046; t = np.linspace(0, 1, 7 if Q.h < 1.3 else 4)[:, None, None]; S = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * q + t ** 3 * d; S = np.swapaxes(S, 0, 1); S = np.concatenate([S[:1] + (S[:1] - S[1:2]) * 1.2, S]); S[:, :, 0] = np.maximum(S[:, :, 0], .02)
    def add(S, mat): e = Rec(); loft(e, 'interior', mat, S, False, flip=False, lod=2, uvs=UVS); q = e.c[0]; s = 1 if (q[3] * (np.array([0, .95, float(S[:, :, 2].mean())]) - q[2])).sum(1).mean() > 0 else -1; r.add('interior', mat, q[2], q[3] * s, q[4], orient(q[2], q[3] * s, q[5]), 2)
    add(S, o.lining or 'plastic_black')
    if 'B' in L:
        P = L['B'][np.argsort(L['B'][:, 1])]; yt = np.interp(P[-1, 2], *(lambda q: q[np.argsort(q[:, 2])].T[[2, 1]])(L['dtop'])); P = P[(P[:, 1] > float(val(c.sp.sill, np.array(P[0, 2]))) + .02) & (P[:, 1] < yt + .02)]; P = resample(P, .085 * Q.h); up = P[:, 1] > yb(P); G_ = B.cG.lift(B.cP.proj(P)); P = np.where((up & ~np.isnan(G_[:, 0]))[:, None], G_, P); N = nrm(np.where(up[:, None], grad(B.Fgreen, P), grad(B.Flow, P) * [1, .2, .2])); N = nrm(gaussian_filter1d(N, 1.2, axis=0, mode='nearest')); dp = pdepth(c, P); z = np.array([0, 0, 1.]); S = np.stack([P + z * a - N * (dp + h)[:, None] for a, h in ((.043, -.010), (.034, .008), (.012, .014), (-.012, .014), (-.034, .008), (-.043, -.010))], 1); i = int(np.argmax(up)); add(S[:i + 1], 'plastic_black'); add(S[i:], o.lining or 'plastic_black')
def cabin(c, r, **k):
    """complete interior.  positions in metres; see defaults"""
    d = dict(dz=.50, dy=.925, dzf=.95, dw=.725, dstyle='wrap', dtop='leather', dtrim='alu', hood=.040, cluster='digital', tablet=(.255, .150, .012), wx=.365, wy=.800, wz=.335, wtilt=24., flat=1., spokes=3, fy=.235, cz1=-.42, cprof=[(.75, .60), (.55, .585), (.40, .530), (.20, .500), (-.42, .495)], gz=.30, gear='manual', arm=(-.40, -.12, .565), hbrake=.02, fs=(.365, -.33, .485), rs=(-1.10, .520, .655), rrec=25., mats=('fabric', 'leather'), lining='interior_light', emblem=Point(0, 0).buffer(.014), floor=(1.02, -1.75), sillx=.70, shelf=(-1.33, -1.80, 1.035), bench=True, buckets=0., rail=.60, belts=True, pillar_y=1.20, seats=True, second=True, lin_d=.036, lin_back=-.05, bulk=.34, tunnel=.075, rheads=(-.36, 0, .36), rH=.60, rbelt=False); d.update(k); o = NS(**d); c.o = o; m = c.m; m.node('interior', 'body'); zz = np.linspace(-1., 1.6, 60); wy = c.B.on(c.cWS, np.stack([0 * zz + .001, c.cWS.proj(np.stack([0 * zz, 0 * zz + 1.2, zz], 1))[:, 1]], 1)); wy = wy[np.argsort(wy[:, 2])]; wy = wy[np.concatenate([[True], np.diff(wy[:, 2]) > 1e-4])]; c.ws_y = lambda z: np.interp(z, wy[:, 2], wy[:, 1])
    dash(c, o); steering(c, o, o.spokes); console(c, o); x, z, y = o.fs
    if o.seats: seat(m, 'seat_fl', x, z, y, o.mats, bucket=o.buckets); seat(m, 'seat_fr', -x, z, y, o.mats, bucket=o.buckets)
    if o.second and o.bench: bench(m, 'seat_rear', o.rs[0], o.rs[1], o.rs[2], o.mats, o.rrec, heads=o.rheads, H=o.rH)
    # floor tray, firewall, rear bulkhead
    z0, z1 = o.floor; xs = np.linspace(-o.sillx, o.sillx, 25 if Q.h < 1.3 else 9); sec = lambda z, up=0: np.stack([xs, o.fy + o.tunnel * np.exp(-(xs / .13) ** 4) + .10 * sst(o.sillx - .085, o.sillx - .05, np.abs(xs)) + up, 0 * xs + z], 1); rows = [sec(z0, o.dy - o.fy - .20) + [0, 0, .0], sec(z0 - .02, .22), sec(z0 - .22, .02), sec(z0 - .30)] + [sec(q) for q in np.linspace(z0 - .4, z1 + .3, 5)]; S = np.array(rows + ([sec(o.rs[0] + .28), sec(o.rs[0] + .26, .16), sec(o.rs[0] - .20, .20), sec(o.rs[0] - o.bulk, .70)] if o.bench and o.second else [sec(z1), sec(z1 - .02, .5)])); S = S[np.argsort(-S[:, 0, 2], kind='stable')]; e = Rec(); loft(e, 'interior', 'carpet', S, False, flip=False, lod=2, uvs=UVS); q = e.c[0]; s = 1 if q[3][:, 1].mean() > 0 else -1; m.add('interior', 'carpet', q[2], q[3] * s, q[4], orient(q[2], q[3] * s, q[5]), 2)
    for px, w, h, hy in ((o.wx + .085, .055, .080, .16), (o.wx + .005, .075, .060, .17), (o.wx - .085, .050, .115, .14)) if o.gear == 'manual' else ((o.wx + .0, .12, .060, .17), (o.wx - .11, .050, .125, .14)): rbox(m, 'interior', 'rubber', (px, o.fy + hy, z0 - .16), (w, h, .012), .004, 1, rot((1, 0, 0), -.55), 0); rbox(m, 'interior', 'steel', (px, o.fy + hy + .14, z0 - .10), (.012, .24, .010), .003, 1, rot((1, 0, 0), -.30), 0)
    # linings
    if o.lining:
        rf = c.polys['roof']; panel(r, Disp(c.B.cT, -o.lin_d, True), half(rf.buffer(.03).intersection(box(-9, rf.bounds[1] + o.lin_back, 9, 9))), 'interior', o.lining, gap=0, flange=False, h=.10, sym=0, rnd=0, lod=2, uvs=UVS, atol=12); s = c.polys['side']; ch = c.B.cQ; qb = ch.proj(c.L['belt']); qb = qb[np.argsort(qb[:, 0])]; byq = lambda u: np.interp(u, qb[:, 0], qb[:, 1])
        if o.belts is not None:
            uc = float(ch.proj(c.L['C'][np.argsort(-c.L['C'][:, 1])][:1])[0, 0]); pillars(c, r, o)
            for g in geoms(s): up = g.buffer(-.012).intersection(above(byq, 0, 7, .03)).intersection(box(uc - .03, -9, 99, 9)); [panel(r, Disp(ch, -.050, True), big(q), 'interior', o.lining, gap=0, flange=False, h=.09, rnd=0, lod=1, uvs=UVS, atol=14) for q in geoms(up, 2e-3)]
        zv = c.L['ws_top'][int(np.argmin(np.abs(c.L['ws_top'][:, 0] - .32)))][2] - .078; q = c.B.on(c.B.cT, [[.32, zv - .05], [.32, zv + .05]]); av = math.atan2(q[1][1] - q[0][1], .10)
        for sx in (-1, 1): rbox(m, 'interior', o.lining, q.mean(0) * [sx, 1, 1] - [0, o.lin_d + .012, 0], (.36, .013, .125), .006, 1, rot((1, 0, 0), -av), 1, UVS)
    if o.shelf: a, b, yy = o.shelf; S = np.array([[[x_, yy + (0 if zq > b + .02 else .0), zq] for x_ in np.linspace(-.64, .64, 9)] for zq in np.linspace(a, b, 4)]); e = Rec(); loft(e, 'interior', 'carpet', S, False, flip=False, lod=2, uvs=UVS); q = e.c[0]; N = np.tile([0, 1., 0], (len(q[2]), 1)); m.add('interior', 'carpet', q[2], N, q[4], orient(q[2], N, q[5]), 2); S = S.copy(); S[:, :, 1] -= .02; X = S.reshape(-1, 3); N = -N; m.add('interior', 'under', X, N, None, orient(X, N, grid_tris(4, 9)), 1)
    # rear-view mirror
    zt = c.L['ws_top'][int(np.argmin(np.abs(c.L['ws_top'][:, 0])))]; P = zt + np.array([0, -.105, -.030]); e = Rec(); blob(e, 'interior', 'plastic_black', lambda q: ((np.abs(q[:, 0]) / .118) ** 4 + (np.abs(q[:, 1]) / .034) ** 3 + (np.abs(q[:, 2] - .004) / .017) ** 3) ** (1 / 3.4) - 1, (0, 0, .004), 8, .2, lod=1); e.emit(m, R=rot((0, 1, 0), .14) @ rot((1, 0, 0), .10), t=P); Rz = rot((0, 1, 0), .14) @ rot((1, 0, 0), .10); quad(m, 'interior', 'mirror', P + Rz @ np.array([0, 0, -.0135]), Rz @ [-1., 0, 0], Rz @ [0, 1., 0], .215, .054, lod=1); tube(m, 'interior', 'plastic_black', [P + [0, .01, .012], zt + [0, -.035, .055]], .009, 8, lod=0)
    if o.lining:      # dome lamp behind the mirror
        zq = zt[2] - .16; q = c.B.on(c.B.cT, [[.0005, zq]])[0] - [0, o.lin_d + .004, 0]; rbox(m, 'interior', 'plastic_black', q, (.150, .014, .085), .005, 1, None, 1); m.node('light_cabin', 'interior', q)
        for sx in (-1, 1): rbox(m, 'light_cabin', 'em_lamp', q + [sx * .036, -.0075, 0], (.058, .004, .060), .0015, 1, None, 1)
    if o.belts:
        D = c.doors; zb = c.sp.Bp[-1][0] if c.sp.Bp else D['fl'].bounds[0]
        for sx in (1, -1):
            for zq, yy in ((zb + .005, o.pillar_y),) + (((o.rs[0] - .40, o.pillar_y - .02),) if o.second and o.bench and o.rbelt else ()):
                P = c.B.on(c.B.cS, [[zq, yy]]); 
                if not len(P): continue
                p0 = P[0] * [1, 1, 1] - [.084, 0, 0]; b0 = c.B.on(c.B.cS, [[zq - .03, .42]])[0] - [.156, 0, 0]; pts = np.array([p0, p0 * .55 + b0 * .45 + [-.012, 0, .02], b0]) * [sx, 1, 1]; ribbon(m, 'interior', 'fabric', pts, (-sx, 0, 0), lod=1); rbox(m, 'interior', 'plastic_black', p0 * [sx, 1, 1] + [0, .012, 0], (.022, .060, .050), .008, 1, None, 1); rbox(m, 'interior', 'chrome', (p0 * .52 + b0 * .48) * [sx, 1, 1] - [sx * .004, 0, 0], (.004, .060, .026), .0015, 1, None, 0)
def trunk(c, yf=.41, ins=.062, node='body'):
    """carpeted luggage tub of the notchback cars: the walls follow the inside of the skin, the wheel houses bulge in, the front wall is the back of the rear seat; open where the lid is"""
    B, sp, o = c.B, c.sp, c.o; ch = c.cRT; lid = c.boot_open.buffer(.010); W = c.wheel; p = lambda q: q if np.ndim(q) == 0 else q[1]; xi = p(W['x']) - p(W['W']) * .5 - .115; _, ya, ra = (sp.zr, *sp.arch_r[1:3]) if len(sp.arch_r) > 2 else (sp.zr, sp.wr, sp.wr + .05); two = o.second and o.bench
    zw = (lambda y: o.rs[0] - np.interp(y, [.40, .95], [.235, .375])) if two else (lambda y: 0 * y + o.floor[1] - .04); n = Q.seg(64, 26); a = np.linspace(0, 2 * pi, n, endpoint=False); y = np.arange(yf, 1.12, .02); zb = float(B.cR.lift(np.array([[.001, .62]]))[0, 2]); zc = (float(zw(np.array(.6))) + zb) / 2; t = np.arange(.05, 1.25, .008)
    A, Y, T_ = np.meshgrid(a, y, t, indexing='ij'); X, Z = T_ * np.sin(A), zc + T_ * np.cos(A); f = B.F(np.stack([X, Y, Z], -1).reshape(-1, 3)).reshape(X.shape); out = f > 0; bad = (f > -ins) | (Z > zw(Y)) | ((np.abs(X) > xi) & (np.hypot(Z - sp.zr, Y - ya) < ra + .03)); k = np.where(bad.any(2), bad.argmax(2), len(t) - 1); R = t[np.maximum(k - 1, 0)]; ks = np.where(out.any(2), out.argmax(2), len(t) - 1); Rs = t[ks]
    P = np.stack([R * np.sin(a)[:, None], np.broadcast_to(y, R.shape), zc + R * np.cos(a)[:, None]], -1); Sk = np.stack([Rs * np.sin(a)[:, None], np.broadcast_to(y, R.shape), zc + Rs * np.cos(a)[:, None]], -1); up = B.F((P + [0, .045, 0]).reshape(-1, 3)).reshape(R.shape) < 0; hit = shapely.contains_xy(lid, ch.proj(Sk.reshape(-1, 3))).reshape(R.shape) & (Sk[..., 2] < zc); sh = getattr(o, 'shelf', None); low = np.broadcast_to(y, R.shape) < (sh[2] - .025 if sh else .93); ok = up & ~hit & low & (R > .12); e = np.where((~ok).any(1), (~ok).argmax(1), len(y)) - 1; e = np.maximum(e, 1); rows = []
    for q in np.linspace(0, 1, 7 if Q.h < 1.3 else 4): i = q * e; i0 = np.floor(i).astype(int); fr = (i - i0)[:, None]; i1 = np.minimum(i0 + 1, len(y) - 1); j = np.arange(n); rows.append(P[j, i0] * (1 - fr) + P[j, i1] * fr)
    S = np.array(rows); d = np.linalg.norm(S - np.roll(S, 1, 1), axis=2); q = Rec(); loft(q, node, 'carpet', S, True, flip=False, lod=1, uvs=UVS, angle=60.); g = q.c[0]; N = g[3]; s = np.sign((N * (np.array([0, .6, zc]) - g[2])).sum(1).mean()); c.m.add(node, 'carpet', g[2], N * s, g[4], orient(g[2], N * s, g[5]), 1)
    flat_poly(c.m, node, 'carpet', Polygon(S[0][:, [2, 0]]).buffer(0), (np.array([0, yf + .001, 0]), (0, 0, 1), (1, 0, 0)), lod=1, uvs=UVS)
def tray(c, up=.040, zr=(-3., 3.), ins=.008, step=.17):
    """closing panel just above the lower edge of the body: joins the outer skin and the wheel-house liners to the floor, so no light comes through"""
    import mapbox_earcut as ec
    B = c.B; sp = c.sp; h = lambda z: val(B.bot, z) + up; F = lambda x, z: B.F(np.stack([x, h(z), z], 1))
    def edge(a, b, f):      # vectorised bisection, a inside, b outside
        for _ in range(26): m = (a + b) / 2; i = f(m) < 0; a, b = np.where(i, m, a), np.where(i, b, m)
        return a
    o = np.zeros(1); z1 = edge(o + 1., o + 3., lambda z: F(0 * z, z))[0]; z0 = edge(o - 1., o - 3., lambda z: F(0 * z, z))[0]; t = np.linspace(-1, 1, 141); z = (z0 + z1) / 2 + (z1 - z0) / 2 * np.sign(t) * (1 - (1 - np.abs(t)) ** 1.6); z[0] += 1e-4; z[-1] -= 1e-4; x = edge(0 * z, 0 * z + 1.2, lambda q: F(q, z)); pg = Polygon(np.vstack([np.stack([x, z], 1), np.stack([-x, z], 1)[::-1]])).buffer(0); mid_ = box(-3, sp.zr, 3, sp.zf); pg = unary_union([pg.buffer(-ins).intersection(mid_), pg.buffer(-ins * 5).difference(mid_)]).simplify(.0015 * Q.h).intersection(box(-3, zr[0], 3, zr[1])); W = c.wheel
    for i, (ax, zc) in enumerate((('f', sp.zf), ('r', sp.zr))): p = lambda q: q if np.ndim(q) == 0 else q[i]; ra = getattr(sp, 'arch_' + ax)[2]; xi = p(W['x']) - p(W['W']) * .5 - .09; pg = pg.difference(unary_union([box(s * xi, zc - ra, s * 3, zc + ra) if s > 0 else box(-3, zc - ra, -xi, zc + ra) for s in (1, -1)]))
    zs = np.arange(pg.bounds[1], pg.bounds[3] + step, step)
    for a, b in zip(zs[:-1], zs[1:]):
        for q in geoms(pg.intersection(box(-3, a, 3, b)), 1e-5): V = np.array(shapely.geometry.polygon.orient(q).exterior.coords)[:-1, :2]; T = ec.triangulate_float64(V, np.array([len(V)], np.uint32)).reshape(-1, 3).astype(int); P = np.stack([V[:, 0], h(V[:, 1]), V[:, 1]], 1); N = np.tile([0, -1., 0], (len(P), 1)); c.m.add('body', 'under', P, N, V, orient(P, N, T), 2)
def underbody(c, zs=(1.95, -2.05), y=.19, w=.72, tank=True, arms=True):
    """floor pan, side rails, subframes, control arms, springs, engine tray"""
    tray(c); m = c.m; B = c.B; n = 'body'
    if c.sp.rear_kind == 'boot' and Q.detail > 1: trunk(c)
    z = np.linspace(*zs, 17 if Q.h < 1.3 else 7); xs = np.linspace(-1, 1, 11); S = []
    for q in z:
        near = max(math.exp(-((q - c.sp.zf) / .40) ** 6), math.exp(-((q - c.sp.zr) / .40) ** 6)); W = lerp(w, c.wheel_in, near); end = min(1., (zs[0] - q) / .25 + .55, (q - zs[1]) / .25 + .55); yq = max(y, float(val(B.bot, np.array(float(q)))) + .012); S.append(np.stack([xs * W * end, yq + .035 * np.exp(-(xs / .18) ** 4) + (.0 if near < .5 else .04), 0 * xs + q], 1))
    S = np.array(S); N = np.tile([0, -1., 0], (S.shape[0] * 11, 1)); X = S.reshape(-1, 3); m.add(n, 'under', X, N, X[:, [0, 2]], orient(X, N, grid_tris(len(S), 11)), 2)
    for s in (-1, 1):
        rbox(m, n, 'under', (s * .47, y - .012, (zs[0] + zs[1]) / 2 + .1), (.07, .045, (zs[0] - zs[1]) * .62), .01, 1, lod=1)
        if arms:
            for zz, f in ((c.sp.zf, 1), (c.sp.zr, -1)): wr = c.sp.wr; tube(m, n, 'steel', [(s * .34, wr - .10, zz + .16), (s * .52, wr - .115, zz + .05), (s * (c.wheel['x'] if np.ndim(c.wheel['x']) == 0 else c.wheel['x'][0]) - s * .10, wr - .11, zz)], .019, 7, lod=1); tube(m, n, 'steel', [(s * .34, wr - .10, zz - .14), (s * .60, wr - .11, zz)], .017, 7, lod=1); a = np.linspace(0, 5 * 2 * pi, 60); tube(m, n, 'under', np.stack([s * .56 + .052 * np.cos(a), wr - .06 + .24 * a / a[-1], zz + .052 * np.sin(a)], 1), .0065, 5, lod=0); tube(m, n, 'steel', [(s * .60, wr, zz), (s * .30, wr - .01, zz)], .013, 7, lod=1)
    rbox(m, n, 'under', (0, y + .02, c.sp.zf + .05), (.70, .07, .34), .03, 1, lod=1); rbox(m, n, 'under', (0, y + .03, c.sp.zr), (.86, .07, .16), .03, 1, lod=1)
    if tank: rbox(m, n, 'under', (0, y - .005, c.sp.zr + .52), (.98, .10, .42), .04, 1, lod=1)
