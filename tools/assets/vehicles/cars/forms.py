"""Parametric body forms: turns a compact set of design curves into the height maps of body.Body."""
from body import *
def softplus(x, k): return .5 * (x + np.sqrt(x * x + k * k))
def flare(za, ya, ra, amp=.010, w=.05, amp2=.010, w2=.20, top=1.):
    """wheel-arch muscle: crisp lip + broad swelling, faded towards the sill"""
    def f(z, y, X): d = np.maximum(np.hypot(z - za, y - ya) - ra, 0); up = sst(ya - ra * .9, ya + ra * .15, y); return X + (amp * np.exp(-(d / w) ** 2) * (.35 + .65 * up) + amp2 * np.exp(-(d / w2) ** 2) * up * top)
    return f
def form(o):
    """o: NS(W, G, nose, nplan, tail, tplan, hood, hcrown, belt, deck|None, dcrown, Wg, tum, wsp=(z0,y0,cot,bulge,a2,a4), blp=(...), roofc, rcrown, side_mods, front_mods, rear_mods, top_mods, zc=(z_cowl0,z_cowl1), zd=(z_deck0,z_deck1), body={...})"""
    W = o.W
    def side(z, y):
        X = hermite_loft([(g[0], (lambda q, d=g[1]: W(q) + val(d, q)), g[2], g[3]) for g in o.G], z, y)
        for f in getattr(o, 'side_mods', []): X = f(z, y, X)
        return X
    def front(x, y):
        a2, a4 = (val(q, y) for q in o.nplan[:2]); Z = o.nose(y) - (a2 * x ** 2 + a4 * x ** 4)
        for f in getattr(o, 'front_mods', []): Z = f(x, y, Z)
        return Z
    def rear(x, y):
        a2, a4 = (val(q, y) for q in o.tplan[:2]); Z = o.tail(y) + (a2 * x ** 2 + a4 * x ** 4)
        for f in getattr(o, 'rear_mods', []): Z = f(x, y, Z)
        return Z
    def top(x, z):
        hc = o.hcrown; Y = o.hood(z) - val(hc[0], z) * x ** 2 - val(hc[1], z) * x ** 4
        for f in getattr(o, 'hood_mods', []): Y = f(x, z, Y)
        m = o.belt(z) + .004 - .03 * (x - .8); Y = lerp(m, Y, sst(*o.zc, z))
        if o.deck is not None:
            D = o.deck(z) - o.dcrown[0] * x ** 2 - o.dcrown[1] * x ** 4
            for f in getattr(o, 'deck_mods', []): D = f(x, z, D)
            Y = lerp(D, Y, sst(*o.zd, z))
        return Y
    k = dict(o.body)
    if o.Wg is not None:
        t1, t2 = o.tum; bl = o.belt
        def gside(z, y): d = y - bl(z); e = np.maximum(d, 0); X = o.Wg(z) - val(t1, z) * e - val(t2, z) * e * e + np.minimum(d, 0) * -.10; return X
        z0, y0, cot, bulge, a2, a4 = o.wsp; ws = lambda x, y: z0 - (y - y0) * cot + bulge * 4 * np.clip((y - y0) / (o.H - y0), -.3, 1.3) * (1 - np.clip((y - y0) / (o.H - y0), -.3, 1.3)) - a2 * x ** 2 - a4 * x ** 4
        q0, r0, cb, bb, b2, b4 = o.blp; bk = lambda x, y: q0 + (y - r0) * cb - bb * 4 * np.clip((y - r0) / (o.H - r0), -.3, 1.3) * (1 - np.clip((y - r0) / (o.H - r0), -.3, 1.3)) + b2 * x ** 2 + b4 * x ** 4
        def roof(x, z):
            Y = o.roofc(z) - o.rcrown[0] * x ** 2 - o.rcrown[1] * x ** 4
            for f in getattr(o, 'roof_mods', []): Y = f(x, z, Y)
            return Y
        k.setdefault('gfloor', lambda z: bl(z) - .06); k.update(gside=gside, ws=ws, bl=bk, roof=roof)
    return Body(side=side, front=front, rear=rear, top=top, **k)
