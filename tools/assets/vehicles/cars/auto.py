"""Greenhouse helper curves + spec defaults: derives pillar, roof and door-top cut lines from the theoretical edges of a form()"""
from forms import *; from assembly import *
class Green:
    """theoretical (unfilleted) edges of the greenhouse"""
    def __init__(s, B): s.B = B
    def _c(s, f, y):
        y = np.asarray(y, float); x = np.full(y.shape, .7)
        for _ in range(60): x = .5 * x + .5 * s.B.gside(f(x, y), y)
        return x, f(x, y)
    def A(s, y): return s._c(s.B.ws, y)       # windshield / side glass
    def C(s, y): return s._c(s.B.bl, y)       # backlight / side glass
    def rail(s, z):
        z = np.asarray(z, float); y = np.full(z.shape, 1.3)
        for _ in range(80): x = s.B.gside(z, y); y = .5 * y + .5 * s.B.roof(x, z)
        return s.B.gside(z, y), y
    def ws_side(s, ys, dx): x, _ = s.A(ys); return ('f', [(float(a - np.interp(b, *np.array(dx).T)), float(b)) for a, b in zip(x, ys)])
    def bl_side(s, ys, dx): x, _ = s.C(ys); return ('r', [(float(a - np.interp(b, *np.array(dx).T)), float(b)) for a, b in zip(x, ys)])
    def ditch(s, zs, dx): x, _ = s.rail(zs); d = np.array(sorted(dx)); return ('t', [(float(a - np.interp(b, *d.T)), float(b)) for a, b in zip(x, zs)])
    def dtop(s, ya, dz, zs, dy, tail=()):
        """door top line (side view): up the A pillar (dz behind the edge), along the rail (dy below it), then explicit points"""
        _, za = s.A(np.array(ya)); a = [(float(z - np.interp(y, *np.array(dz).T)), y) for z, y in zip(za, ya)]; _, yr = s.rail(np.array(zs)); d = np.array(sorted(dy)); b = [(z, float(y - np.interp(z, *d.T))) for z, y in zip(zs, yr)]; return a + b + list(tail)
def cu(f, zs, dy=0.): return C(*[(float(z), float(val(f, np.array(float(z)))) + dy) for z in zs])
def autospec(o, B, zf, zr, wr, ra, **k):
    """defaults for a unibody five-door; everything can be overridden with **k"""
    g = Green(B); z0, y0, cot = o.wsp[:3]; H = o.H; be = lambda z: float(val(o.belt, np.array(float(z)))); an = math.atan2(1, cot); ch = math.cos(math.radians(6)); ytop = H - .095
    q0, r0, cb = o.blp[:3]; bn = nrm(np.array([cb, 1.])); d = dict(zf=zf, zr=zr, wr=wr, arch_f=(zf, wr + .004, ra), arch_r=(zr, wr + .004, ra), zlim=(zf + .45, zr - .50), belt=o.belt, belt_z=(z0 - .03, zr - .15), door_r=.022, frame_w=.034, glass_r=.022, sail={}, hinge_ax=(-.045, 1, -.03), door_open=66, h_side=.060, belt_f=.011, frame_mat='plastic_gloss', side_glass='glass', privacy=False, belt_mat='plastic_gloss', dlo_trim=None, trim_mat='fabric',
        ws_n=(math.cos(an - .0), math.sin(an)), bl_n=(float(bn[0]), float(bn[1])), rt_n=(.30, .95), bn_n=(.94, .34), screen_r=.045, frit=.045, bl_parent='body', ws_seed=(.1, y0 + .20), bl_seed=(.1, (r0 + H) / 2), roof_seed=-.4, roof_mat='paint', hood_open=48, cowl_panel=True, cowl_w=.735, boot_open=66, fuel_side='r', creases=[], hood_creases=[], hood_cut=True, bump_lip=.012, caliper_mat='steel', boot_cuts=lambda c: [], extra_cuts=lambda c, front: [], bf_seed=('f', .2, .56), br_seed=('r', .2, .45), sill_seed=(0, .24))
    ys = np.linspace(y0 - .015, ytop + .045, 8); L = dict(ws_bot=('f', [(-.1, y0 + .010), (0, y0 + .010), (.3, y0 + .010), (.5, y0 + .008), (.66, y0 + .004), (.76, y0 - .002)]), ws_side=g.ws_side(ys, [(y0, .042), (y0 + .16, .058), (ytop - .06, .055), (H, .035)]))
    zt = z0 - (ytop + .010 - y0) * cot + .012; L['ws_top'] = ('t', [(-.1, zt), (0, zt), (.3, zt - .030), (.5, zt - .085), (.62, zt - .135)]); L['cowl'] = ('t', [(-.1, z0 + .045), (0, z0 + .045), (.3, z0 + .028), (.5, z0 - .002), (.68, z0 - .048), (.80, z0 - .092)]); d['lines'] = L; d['g'] = g; d['zt'] = zt; lk = k.pop('lines', {}); d.update(k); d['lines'] = {**L, **lk}; d.pop('g'); d['bl_parent'] = k.get('bl_parent', 'tailgate' if d.get('rear_kind') == 'gate' else 'body'); return d, g
def lamp_split(c, T, key):
    """cut a lamp polygon at the boot / tailgate shut line -> outer part, inner part"""
    ch = c.B.cN; l = ch.proj(c.L[key]); y0, y1 = T.bounds[1] - .05, T.bounds[3] + .05; l = l[(l[:, 1] > y0) & (l[:, 1] < y1)]; g = split_by(T, l); return (g[0], g[-1]) if len(g) > 1 else (T, None)
