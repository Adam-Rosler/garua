"""Working-car equipment: taxi (stepped Andean frieze, registration stickers, roof sign, phone with ride app) and police (teal swoosh, lettering, shield, light bar, aerials, partition).
All graphics are own inventions; livery_* materials keep their colour, `paint` is recoloured at runtime."""
from auto import *
DEC = lambda: .0018 if Q.h < 1.3 else .0032 if Q.h < 2.5 else .0060      # decal clearance: more than the surface error of the reduction, which grows with the viewing distance of the LOD
def put(c, g, ch, node, mat, lod=2): emboss(c.m, ch, g, node, mat, DEC(), 0., walls=False, lod=lod)
def side(c, g, node, z, y, mat, lod=2):
    """decal on both flanks, reading correctly on each (left flank: reader's right = -Z)"""
    emboss(c.m, c.B.cS, affinity.translate(affinity.scale(g, -1, 1, origin=(0, 0)), z, y), node, mat, DEC(), 0., walls=False, lod=lod); e = Rec(); emboss(e, c.B.cS, affinity.translate(g, z, y), node, mat, DEC(), 0., walls=False, lod=lod); e.emit(c.m, scale=np.array([-1., 1, 1]), name=mirname)
def top(c, g, node, z, mat, x=0., front=True, lod=2):
    """decal on bonnet / roof / boot lid; front = readable for someone standing in front of the car"""
    s = 1 if front else -1; put(c, affinity.affine_transform(g, [s, 0, 0, -s, x, z]), c.B.cT, node, mat, lod)
def back(c, g, node, x, y, mat, lod=2): put(c, affinity.translate(affinity.scale(g, -1, 1, origin=(0, 0)), x, y), c.B.cR, node, mat, lod)
def patch(c, node, z, y, w, h, mat, uv, lod=2):
    """curved rectangular sticker with its own uv window on both flanks"""
    nu, nv = 9, 4; s, t = np.meshgrid(np.linspace(-.5, .5, nu), np.linspace(-.5, .5, nv), indexing='ij'); ch = c.B.cS
    for sx in (1, -1):
        q = np.stack([z - sx * s.ravel() * w, y + t.ravel() * h], 1); P = ch.lift(q); N = ch.normal(P); X = (P + N * DEC()) * [sx, 1, 1]; N = N * [sx, 1, 1]; U = np.stack([lerp(uv[0], uv[2], s.ravel() + .5), lerp(uv[3], uv[1], t.ravel() + .5)], 1); c.m.add(node if sx > 0 else mirname(node), mat, X, N, U, orient(X, N, grid_tris(nu, nv)), lod, np.tile(np.array([1, 1, 1, 1, .5]), (len(X), 1)))
def cached(f):
    d = {}
    def g(node, ch):
        k = (id(ch), round(Q.h, 3), node in ('roof', 'bonnet', 'boot'))
        if k not in d: d[k] = (f(node, ch), ch)
        return d[k][0]
    return g

# ---------------------------------------------------------------- taxi
STEP = [(-.5, 0), (.5, 0), (.5, 1 / 3), (1 / 3, 1 / 3), (1 / 3, 2 / 3), (1 / 6, 2 / 3), (1 / 6, 1), (-1 / 6, 1), (-1 / 6, 2 / 3), (-1 / 3, 2 / 3), (-1 / 3, 1 / 3), (-.5, 1 / 3)]
def frieze(yb, z0, z1, h=.084, p=.112, clip=None):
    """band of stepped pyramids in side view (z, y) -> (motifs, band)"""
    n = int(round((z0 - z1) / p)); mo = [Polygon([(z0 - (i + .5) * p + a * p * 1.002, float(yb(z0 - (i + .5) * p + a * p)) + .004 + b * (h - .008)) for a, b in STEP]) for i in range(n)]; mo = geoms(unary_union(mo), 1e-6); z = np.linspace(z0 + .012, z0 - n * p - .012, 80); band = Polygon(np.vstack([np.stack([z, yb(z)], 1), np.stack([z, yb(z) + h], 1)[::-1]])); return mo, band
def taxi(c, z0, z1, drop, door=(.36, .555), sticker=('door_rl', -.62, .575), sign_z=-.16, rear=(('TAXI', 'bumper_r', .42, .60, .058, 'livery_black'), ('jaloo', 'bumper_r', -.42, .60, .036, 'livery_teal'))):
    ych = c.sp.creases[0][0]; yb = lambda z: val(ych, np.asarray(z, float)) - drop; mo, band = frieze(yb, z0, z1); c.tx = NS(door=door, sticker=sticker, sign_z=sign_z, rear=rear)
    def f(n, ch):
        if n in ('roof', 'bonnet', 'boot') or n.startswith('bumper'): return None
        return [(xfer(q, c.B.cS, ch), 'livery_black') for q in mo] + [(xfer(band, c.B.cS, ch), 'livery_yellow')]
    c.livery = cached(f); c.proxy_extra = lambda m: signbox(m, c, None, low=True)
def signbox(m, c, r, low=False):
    P = c.B.on(c.B.cT, [[.0005, c.tx.sign_z]])[0]; n = 'sign_taxi'
    if low:
        rbox(m, n, 'em_taxi', P + [0, .085, 0], (.46, .125, .09), .0, 1); return
    m.node(n, 'body', P); rbox(m, n, 'plastic_black', P + [0, .017, 0], (.52, .020, .165), .008, 2, lod=2)
    for x in (-.19, .19):
        for z in (-.055, .055): q = c.B.on(c.B.cT, [[abs(x), P[2] + z]])[0]; h = P[1] + .012 - q[1]; rbox(m, n, 'rubber', (x, q[1] + h / 2, P[2] + z), (.050, h + .002, .036), .003, 1, lod=1)
    S = []; hh = .128; k = 36 if Q.h < 1.3 else 20
    for t in (0, .02, .12, .5, .88, .97, 1.):
        e = .985 if t in (0, 1.) else 1.; a, b = lerp(.238, .222, t) * e, lerp(.066, .034, t) * e * (1 if t < .97 else .93); q = np.array(rounded(box(-a, -b, a, b), .012).exterior.coords)[:-1]; q = resample(q, n=k, closed=True); S.append(np.stack([q[:, 0], 0 * q[:, 0] + .027 + t * hh, q[:, 1]], 1) + P)
    loft(m, n, 'em_taxi', np.array(S), True, True, True, lod=2, angle=35)
    tl = nrm(np.array([0, hh, -.032])); g = cen(text('TAXI', .076, 'wide', .10))
    for s in (1, -1): u = np.array([s * 1., 0, 0]); v = tl * [1, 1, s]; w = np.cross(u, v); flat_text(m, n, 'livery_black', affinity.scale(g, .94, 1, origin=(0, 0)), (P + [0, .027 + hh * .50, s * .0500] + w * DEC(), u, v), lod=2); fr = box(-.213, -.052, .213, .052).difference(box(-.209, -.048, .209, .048)); flat_poly(m, n, 'livery_black', fr, (P + [0, .027 + hh * .50, s * .0500] + w * DEC(), u, v), lod=1)
    # cable to the driver's door
    z = np.linspace(P[2] + .02, P[2] + .10, 5); q = c.B.cT.lift(np.stack([np.linspace(.24, c.polys['roof'].bounds[2] - .005, 5), z], 1)); q = q[~np.isnan(q[:, 0])]; tube(m, n, 'rubber', smooth3(np.vstack([P + [.22, .022, 0], q + [0, .004, 0]]), .03), .0028, 5, lod=0)
def taxi_dress(c):
    m, t = c.m, c.tx; signbox(m, c, None); side(c, cen(text('TAXI', .098, 'wide', .14)), 'door_fl', *t.door, 'livery_black'); patch(c, t.sticker[0], *t.sticker[1:], .315, .094, 'plate', (.035, .275, .965, .945)); side(c, cen(text('N.º 1734', .034, 'cond', .06)), t.sticker[0], t.sticker[1], t.sticker[2] - .078, 'livery_black', 1); [back(c, cen(text(s, h, 'wide', .10 if s.isupper() else .04)), nd, x, y, mt, 1) for s, nd, x, y, h, mt in t.rear]; phone(c); trinket(c)
def phone(c, dx=-.215):
    """phone with the ride app in a dashboard clamp, turned to the driver"""
    m, o = c.m, c.o; P = np.array([o.wx + dx, o.dy + .052, o.dz + .030]); R0 = rot((0, 1, 0), -.32); u = R0 @ np.array([-1., 0, 0]); v = nrm(np.array([0, 1, .22])); v = nrm(v - u * (u @ v)); w = np.cross(u, v); R = np.stack([u, v, w], 1); n = 'interior'; rbox(m, n, 'plastic_gloss', P, (.079, .163, .0090), .004, 1, R, 2); quad(m, n, 'screen', P + w * .0048, u, v, .071, .150, (.68, .345, .98, .80), lod=1); rbox(m, n, 'plastic_black', P - w * .012 - v * .02, (.092, .040, .016), .004, 1, R, 0); tube(m, n, 'plastic_black', smooth3([P - w * .02 - v * .02, P - w * .05 - v * .06, P - w * .06 - v * .115], .02), .0075, 8, lod=0)
    tube(m, n, 'rubber', smooth3([P - v * .083, P - v * .13 - w * .01, P * [.55, 1, 1] - [0, .20, .03], [o.wx * .25, o.dy - .23, o.dz - .02]], .03), .0022, 5, lod=0)
def trinket(c):
    """woven pompoms on a string from the mirror"""
    m = c.m; z = c.L['ws_top'][int(np.argmin(np.abs(c.L['ws_top'][:, 0])))]; P = z + np.array([.012, -.150, -.045]); tube(m, 'interior', 'fabric', [P + [0, .035, 0], P + [.002, -.05, 0], P + [0, -.125, 0]], .0012, 4, lod=0)
    for k, mt in enumerate(('livery_red', 'livery_yellow', 'livery_teal')): q = P + [.001 * k, -.045 - .034 * k, 0]; blob(m, 'interior', mt, lambda X: np.linalg.norm(X, axis=1) - .0155 - .0022 * np.sin(X[:, 0] * 900) * np.sin(X[:, 1] * 870) * np.sin(X[:, 2] * 910), (0, 0, 0), 7, .05, t=q, lod=0)

# ---------------------------------------------------------------- police
def shield(s=1.):
    """own emblem: stepped sun over three waves on a round-bottomed shield (unit height ~1)"""
    o = smooth_path([(0, .50), (.22, .455), (.40, .50), (.42, .10), (.30, -.26), (0, -.50), (-.30, -.26), (-.42, .10), (-.40, .50), (-.22, .455)], closed=True, step=.02); O = poly(o); ring = O.difference(O.buffer(-.045)); inn = O.buffer(-.075); sun = Point(0, .10).buffer(.105, quad_segs=10); rays = unary_union([affinity.rotate(box(-.022, .135, .022, .235), a, origin=(0, 0)) for a in range(-90, 91, 30)]); rays = affinity.translate(rays, 0, .10); steps = unary_union([box(-.30 + .06 * i, -.06 - .0 + .0, .30 - .06 * i, -.03 + .045 * i) for i in range(3)]).difference(sun.buffer(.02)); w = []
    for k in range(3): x = np.linspace(-.4, .4, 40); y = -.15 - .085 * k + .020 * np.sin(x * 22 + k); w.append(Polygon(np.vstack([np.stack([x, y], 1), np.stack([x, y - .038], 1)[::-1]])))
    g = unary_union([ring, unary_union([sun, rays, steps] + w).intersection(inn)]); f = lambda q: affinity.scale(q, s, s, origin=(0, 0)); return f(g), f(O)
def police(c, sw, bar_z=-.22, bar_w=1.20, base=None, line=.030, off=.016, **k):
    """sw(z) = upper edge of the teal area in side view; base(P) = cladding function of the car (stays black)"""
    S = lambda z: val(sw, np.clip(z, -2.6, 2.6)); sl = lambda z: np.sqrt(1 + ((S(z + .01) - S(z - .01)) / .02) ** 2); d = lambda P: (P[:, 1] - S(P[:, 2])) / sl(P[:, 2]); teal = lambda P: d(P); yel = lambda P: np.abs(d(P) - off - line / 2) - line / 2
    def f(n, ch): return ([(region(ch, base), 'plastic_black')] if base is not None and n not in ('roof', 'bonnet', 'boot') else []) + ([(region(ch, teal, .009), 'livery_teal'), (region(ch, yel, .006), 'livery_yellow')] if n not in ('roof', 'bonnet') else [])
    c.livery = cached(f); c.pl = NS(bar_z=bar_z, bar_w=bar_w, d=d, base=base, **k); c.proxy_extra = lambda m: lightbar(m, c, low=True)
def lightbar(m, c, low=False):
    P = c.B.on(c.B.cT, [[.0005, c.pl.bar_z]])[0]; W = c.pl.bar_w; n = 'lightbar'; y0 = P[1] + .030
    if low:
        for s, mt in ((1, 'em_blue'), (-1, 'em_red')): rbox(m, n, mt, P + [s * W * .25, .075, 0], (W * .5, .075, .23), .0, 1)
        return
    m.node(n, 'body', P); dp = .128; O = poly(fillet([(-W / 2, -dp * .62, .05), (-W / 2 + .07, -dp, .06), (W / 2 - .07, -dp, .06), (W / 2, -dp * .62, .05), (W / 2, dp * .55, .05), (W / 2 - .10, dp, .06), (-W / 2 + .10, dp, .06), (-W / 2, dp * .55, .05)], closed=True)); up = np.array([0, 1., 0]); X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])
    def shell(pg, mt, prof, capb=True, lod=2):
        rs = [];  kk = 72 if Q.h < 1.3 else 40
        for ins, y in prof: q = big(pg.buffer(-ins, quad_segs=4)); q = np.array(shapely.geometry.polygon.orient(q).exterior.coords)[:-1]; i = np.argmin(np.abs(np.arctan2(q[:, 1], q[:, 0]))); q = resample(np.roll(q, -i, 0), n=kk, closed=True); rs.append(np.stack([q[:, 0], 0 * q[:, 0] + y0 + y, q[:, 1]], 1) + [P[0], 0, P[2]])
        loft(m, n, mt, np.array(rs), True, prof[0][0] > .004, capb, lod=lod, angle=38)
    shell(O, 'plastic_black', [(.012, -.004), (.002, .002), (.0, .010), (.0, .020), (.004, .0225)], True); H = .066
    for s, lens in ((1, 'lens_blue'), (-1, 'lens_red')): hf = big(O.buffer(-.004).intersection(box(.007, -9, 9, 9) if s > 0 else box(-9, -9, -.007, 9))); shell(hf, lens, [(0, .021), (0, .050), (.003, .061), (.010, H), (.022, H + .003)])
    rbox(m, n, 'plastic_black', P + [0, .030 + .044, 0], (.012, .050, 2 * dp - .010), .003, 1, lod=1)
    # LED modules looking forward, backward and to the corners, on a reflector spine
    rbox(m, n, 'alu', P + [0, .030 + .038, 0], (W * .86, .030, .030), .004, 1, lod=1); k = 5
    for s, em in ((1, 'em_blue'), (-1, 'em_red')):
        for i in range(k):
            x = s * (W * .06 + W * .335 * i / (k - 1) * 1.02)
            for f, z in ((1, dp - .030), (-1, -dp + .030)): q = np.array([x, .030 + .040, z]) + P; rbox(m, n, 'plastic_gloss', q - [0, 0, f * .010], (W * .078, .034, .016), .002, 1, None, 1); rbox(m, n, em, q, (W * .070, .024, .010), .002, 1, None, 2); [rbox(m, n, 'em_head_refl', q + [dx, 0, f * .0052], (.010, .018, .002), .0, 1, None, 0) for dx in (-.026, 0, .026)] if False else None
        for f in (1, -1): q = P + [s * (W / 2 - .062), .070, f * (dp - .068)]; rbox(m, n, em, q, (.012, .024, .075), .002, 1, rot((0, 1, 0), -s * f * .75), 2)
    for s in (1, -1):      # feet clamped at the roof edge
        x = W * .40; q = c.B.on(c.B.cT, [[x, P[2]]])[0]; h = y0 - q[1]; rbox(m, n, 'plastic_black', (s * x, q[1] + h / 2, P[2]), (.060, h + .004, .12), .006, 1, lod=1); e = c.B.on(c.B.cT, [[min(c.polys['roof'].bounds[2] - .010, x + .06), P[2]]])[0]; rbox(m, n, 'steel', (s * (e[0] + .002), e[1] + .010, P[2]), (.045, .006, .06), .002, 1, rot((0, 0, 1), -s * .35), 0)
    c.topbar = y0 + H
def whip(c, x, z, L=.46, ch=None):
    P = c.B.on(ch or c.B.cT, [[abs(x), z]])[0] * [np.sign(x), 1, 1]; m = c.m; lathe(m, 'body', 'plastic_black', [(0, .020), (.006, .020), (.018, .011), (.050, .007), (.055, 0)][::-1], 14, P, (0, 1, 0), r=.002, seg=1, lod=1); tube(m, 'body', 'plastic_black', [P + [0, .05, 0], P + [0, L * .5, -.012], P + [0, L, -.055]], np.array([.0026, .0020, .0014]), 5, lod=1)
def police_dress(c, fender=(1.18, .72), door=(.30, .74), rear=(-.66, .77), quarter=(-1.60, .86), num='107', hood_z=1.62, boot=('bumper_r', .60, .072), roof_z=-.72, h=.085, sh=.20, shz=.62):
    m = c.m; lightbar(m, c); L = cen(text('POLICÍA', h, 'wide', .10)); half_ = 'door_rl' in m.nodes
    g, O = shield(sh); side(c, g, 'door_fl', shz, door[1] - .005, 'livery_navy', 1); side(c, L, 'door_fl', *door, 'livery_navy') if not isinstance(rear, tuple) or True else None; side(c, cen(text('EMERGENCIAS 105', .040, 'cond', .06)), 'door_rl', *rear, 'livery_navy', 1); side(c, cen(text(num, .070, 'wide', .08)), 'fender_fl', *fender, 'livery_navy', 1)
    top(c, cen(text('POLICÍA', .120, 'wide', .10)), 'bonnet', hood_z, 'livery_navy'); top(c, cen(text(num, .34, 'cond', .06)), 'body', roof_z, 'livery_navy', front=False); back(c, cen(text('POLICÍA', boot[2], 'wide', .12)), boot[0], 0, boot[1], 'livery_white')
    whip(c, .30, roof_z - .62); whip(c, -.30, roof_z - .62, .30); partition(c); radio(c)
def partition(c):
    """polycarbonate screen in a tube frame behind the front seats"""
    m, o = c.m, c.o; z = o.fs[1] - .30; y0, y1, w = o.fy + .30, c.sp.belt(np.array(z)) + .32, c.sp.Bp[0][0] * 0 + .60; P = [(-w, y0, z - .02), (-w, y1 - .06, z), (-w + .10, y1, z), (w - .10, y1, z), (w, y1 - .06, z), (w, y0, z - .02)]; tube(m, 'interior', 'plastic_black', smooth3(np.array(P, float), .05), .013, 8, closed=True, lod=1); quad(m, 'interior', 'glass', (0, (y0 + y1) / 2, z), (-1, 0, 0), (0, 1, 0), 2 * w - .03, y1 - y0 - .03, lod=1)
    for k in range(9): x = lerp(-w + .06, w - .06, k / 8); tube(m, 'interior', 'steel', [(x, y0 + .01, z - .012), (x, y0 + .34, z - .010)], .004, 5, lod=0)
def radio(c):
    m, o = c.m, c.o; P = np.array([-.02, o.dy - .175, o.dz - .035]); rbox(m, 'interior', 'plastic_black', P, (.175, .048, .05), .005, 1, None, 1); quad(m, 'interior', 'screen', P + [.03, .004, -.0256], (-1, 0, 0), (0, 1, 0), .085, .022, (0, .82, .49, .92), lod=1); rbox(m, 'interior', 'plastic_black', P + [-.125, -.005, -.010], (.048, .072, .034), .010, 1, None, 0); a = np.linspace(0, 1, 40); tube(m, 'interior', 'rubber', np.stack([P[0] - .125 + .012 * np.cos(a * 60) + a * .10, P[1] - .045 - .14 * np.sin(a * pi), P[2] - .01 + .012 * np.sin(a * 60)], 1), .0028, 5, lod=0)
def pushbar(c, y0=.36, y1=.86, w=.36):
    """tubular guard on the front bumper"""
    B, m = c.B, c.m; zc = B.on(B.cF, [[.001, .5]])[0][2]; z = max(B.on(B.cF, [[.001, y]])[0][2] for y in np.linspace(y0, y1, 9)) + .055; n = 'bumper_f'
    for s in (1, -1): tube(m, n, 'plastic_black', smooth3([(s * w, y0 - .02, z - .16), (s * w, y0, z - .02), (s * w, (y0 + y1) / 2, z), (s * w, y1 - .03, z - .01), (s * w * .96, y1, z - .05)], .04), .024, 12, lod=2); rbox(m, n, 'rubber', (s * w, (y0 + y1) / 2, z + .024), (.028, y1 - y0 - .10, .012), .004, 1, None, 1)
    for y in np.linspace(y0 + .06, y1 - .06, 3): tube(m, n, 'plastic_black', [(-w, y, z), (0, y, z + .012), (w, y, z)], .019, 10, lod=1)

# ---------------------------------------------------------------- variants of the base cars
def _p(*a): from vmeta import P_; return P_(*a)
TAXI_PAINT = lambda w, y: [_p('blanco_taxi', 'E6E6E0', w, 0., 'Blanco taxi', 'Taxi white'), _p('amarillo_taxi', 'E2A613', y, 0., 'Amarillo taxi', 'Taxi yellow')]
def setup_sedan(c, v):
    if v == 'taxi': taxi(c, 1.60, -1.72, .168, door=(.36, .560), sticker=('door_rl', -.66, .585)); c.paints = TAXI_PAINT(72, 28)
    if v == 'police': police(c, C((2.4, .43), (1.7, .47), (.9, .515), (0, .545), (-.55, .575), (-.95, .66), (-1.25, .84), (-1.48, 1.10), (-1.72, 1.70), (-2.4, 3.2)), bar_z=-.30, bar_w=1.10); c.pd = dict(fender=(1.12, .755), door=(.125, .726), rear=(-.62, .752), hood_z=1.62, roof_z=-.74, boot=('bumper_r', .585, .070), shz=.62, h=.077); from vmeta import WHITE; c.paints = WHITE
def setup_hatch(c, v):
    if v == 'taxi': taxi(c, 1.42, -1.42, .176, door=(.34, .560), sticker=('door_rl', -.64, .585), sign_z=-.10); c.paints = TAXI_PAINT(35, 65)
def setup_suv(c, v, clad):
    if v == 'police': police(c, C((2.4, .60), (1.7, .625), (.9, .665), (0, .690), (-.55, .715), (-.95, .79), (-1.25, .96), (-1.50, 1.22), (-1.75, 1.80), (-2.4, 3.4)), bar_z=-.26, bar_w=1.22, base=clad); c.pd = dict(fender=(1.14, .895), door=(.138, .866), rear=(-.62, .885), hood_z=1.62, roof_z=-.86, boot=('bumper_r', .68, .080), shz=.645, h=.082, sh=.21); from vmeta import WHITE; c.paints = WHITE
def finish(c):
    if c.variant == 'taxi': taxi_dress(c)
    if c.variant == 'police':
        police_dress(c, **c.pd)
        if c.id.startswith(('suv', 'police_apu')): pushbar(c)
