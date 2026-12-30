"""Build + export one or more vehicles:  python ship.py <id> [<id> ...] [--fast]     (all: build_all.sh)
Rebuilds the parametric car at three quality settings (LOD0-2) + a low-poly hull (LOD3, far.py), bakes AO, writes <id>.gmdl and <id>.json"""
import sys, os, json, time, importlib
import numpy as np
from kernel import *; from bodywork import *; import pack, vmeta, far
OUT = pack.ROOT + '/public/models/vehicles/'
LV = [dict(h=1., a=1., flange=True, detail=3), dict(h=1.75, a=1.6, flange=True, detail=2), dict(h=2.6, a=1.8, flange=False, detail=1)]
VEH = dict(sedan_puquio=('sedan_puquio', {}), hatch_chasca=('hatch_chasca', {}), suv_apu=('suv_apu', {}), pickup_runa=('pickup_runa', {}), sports_relampago=('sports_relampago', {}), city_wawa=('city_wawa', {}), ev_qori=('ev_qori', {}), old_sedan=('old_sedan', {}), beach_buggy=('beach_buggy', {}),
           taxi_puquio=('sedan_puquio', dict(variant='taxi')), taxi_chasca=('hatch_chasca', dict(variant='taxi')), police_puquio=('sedan_puquio', dict(variant='police')), police_apu=('suv_apu', dict(variant='police')))
def qset(d):
    for k, v in d.items(): setattr(Q, k, v)
def make(cid, lv=0):
    mod, kw = VEH[cid]; qset(LV[lv]); M = importlib.import_module(mod); c = M.make(**kw); c.id = cid; M.build(c); return c
DIRT = dict(sedan_puquio=.45, hatch_chasca=.5, suv_apu=.45, pickup_runa=.8, sports_relampago=.18, city_wawa=.5, ev_qori=.25, old_sedan=.95, beach_buggy=.55, taxi_puquio=.6, taxi_chasca=.65, police_puquio=.4, police_apu=.4)
def grimer(cid):
    """baked wear mask: road film on the sills and the tail, dust in the gaps, brake dust, dirty underside (0 clean .. 1)"""
    g = DIRT.get(cid, .5)
    def f(P, N, ao, node, mt):
        x, y, z = P.T; n = .5 + .5 * np.sin(7.1 * x + 3.3 * np.sin(5.3 * z)) * np.sin(9.7 * z + 2.1 * np.sin(6.1 * y) + 1.7 * x); cr = (1 - ao)
        if node.startswith('wheel'): return np.clip(g * (.25 + .75 * cr) * (.7 if mt != 'tyre' else .35), 0, 1)
        if mt in ('under', 'steel') or (mt == 'plastic_black' and node == 'body' and False): return np.clip(.25 + .45 * g * (.5 + n), 0, .9)
        if node in ('interior', 'steering_wheel') or node.startswith('seat'): return (.16 if mt == 'carpet' else .04) * g * (.4 + n)
        low = sst(.60, .10, y + .10 * (n - .5)); back = np.where(N[:, 2] < -.6, sst(1.15, .30, y), 0) * .5; return np.clip(g * (.55 * low * (.55 + .6 * n) + .45 * cr * sst(1.25, .45, y) + .35 * back * (.5 + .5 * n) + .10 * cr), 0, .95)
    return f
def decal(q): k = q['col']; return k is not None and k.shape[1] > 4 and bool((k[:, 4] == .5).all())
def ship(cid, quiet=False, ao=True):
    t0 = time.time(); cars = [make(cid, i) for i in range(3)]; qset(LV[0]); c = cars[0]; P = far.proxy(c)
    for k in list(cars[1].m.parts):      # LOD1 takes its lacquer and glass from the fine mesh, the reduction keeps the highlight flow better that way
        if (k[1] in ('paint', 'paint2', 'glass', 'glass_tint') or k[1].startswith('livery')) and k in c.m.parts: cars[1].m.parts[k] = [dict(q, col=None, P=q['P'] + q['N'] * .0016) if k[1].startswith('livery') and decal(q) else dict(q, col=None) for q in c.m.parts[k] if q['lod'] >= 1]      # decals keep clear of the coarser lacquer
    for c2 in cars[1:]:        # opaque dark glazing from LOD2 on, no interior needed behind it
        if c2 is cars[2]:
            for (n, mt) in list(c2.m.parts):
                if mt == 'lens_clear': c2.m.parts.pop((n, mt)); continue      # the open unit shows its reflectors
                if mt in ('glass', 'glass_tint'): c2.m.parts.setdefault((n, 'plastic_gloss'), []).extend(c2.m.parts.pop((n, mt)))
            if getattr(c, 'closed', True):
                for k in list(c2.m.parts):
                    if k[0] == 'interior' or k[0].startswith(('seat', 'steering')): c2.m.parts.pop(k)
    M = pack.write_gmdl(OUT + cid + '.gmdl', cid, [q.m for q in cars] + [P], dict(joints=c.joints), ao=ao, maxdist=(16, 45, 120, None), quiet=quiet, grime=grimer(cid)); J = vmeta.write(c, M, OUT + cid + '.json', P); print(cid, 'done in %.0f s' % (time.time() - t0), [l['tris'] for l in M['lods']], '%.2f MB' % (os.path.getsize(OUT + cid + '.gmdl') / 1e6), flush=True); return c, M
if __name__ == '__main__':
    for k in [a for a in sys.argv[1:] if not a.startswith('--')]: ship(k)
