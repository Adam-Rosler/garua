"""debug: leak.py file.gmdl  -> spots where sun light passes through gaps of the body to the ground (rays from the ground towards several sun directions)"""
import sys, numpy as np, trimesh
from pick import load, nrm
from trimesh.ray.ray_pyembree import RayMeshIntersector
P, T, tag, meta = load(sys.argv[1]); gl = np.array([t[1] in ('glass', 'glass_tint', 'lens_clear', 'lens_red') for t in tag]); keep = ~gl; T = T[keep]; tag = [t for t, k in zip(tag, keep) if k]; ri = RayMeshIntersector(trimesh.Trimesh(P, T, process=False), scale_to_box=False)
lo, hi = P.min(0), P.max(0); gx, gz = np.meshgrid(np.arange(-2.2, 2.2, .012), np.arange(lo[2] - 1, hi[2] + 1, .012), indexing='ij'); tot = {}
dirs = [nrm(np.array(v, float)) for v in ((.6, .8, .2), (.6, .8, -.3), (.3, .95, .35), (.0, .8, .6), (.0, .8, -.6), (.8, .6, .1), (.05, 1, .05))] if len(sys.argv) < 3 else [nrm(np.array([float(q) for q in sys.argv[2].split(',')]))]
for d in dirs:
    O = np.stack([gx.ravel(), 0 * gx.ravel() + .001, gz.ravel()], 1); D = np.tile(d, (len(O), 1)); hit = ri.intersects_any(O, D).reshape(gx.shape)
    from scipy import ndimage as ni
    out, n = ni.label(~hit); big = np.argmax(np.bincount(out.ravel())[1:]) + 1; lab, n = ni.label((~hit) & (out != big))
    for k in range(1, n + 1):
        m = lab == k
        if m.sum() < 4: continue
        o = O[np.flatnonzero(m.ravel())]; c = o.mean(0); print('sun', np.round(d, 2), 'spot', np.round(c, 2), 'cm2 %.0f' % (m.sum() * 1.44), end='  | ')
        for y in (.18, .24, .30, .40, .60, .90, 1.2): q = c + d * (y / d[1]); print('y%.2f:(%.2f,%.2f)' % (y, q[0], q[2]), end=' ')
        print()
