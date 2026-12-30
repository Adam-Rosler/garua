"""debug: pick.py file.gmdl x,y,z,tx,ty,tz,f  px,py [px,py ...]   (pixel coords as fractions 0..1 of a 16:9 frame) -> node / material hit by the camera ray"""
import sys, os, numpy as np, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../common')); from gbin import read_gbin
from kernel import nrm
import trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector
def world(M):
    W = []
    for n in M['nodes']:
        x, y, z, w = n['r']; R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]); T = np.eye(4); T[:3, :3] = R; T[:3, 3] = n['t']; W.append(W[n['parent']] @ T if n['parent'] >= 0 else T)
    return W
def load(f, lod=0):
    meta, a = read_gbin(f); M = meta['models'][0]; W = world(M); pos = a['pos'].reshape(-1, 3); P, T, tag = [], [], []; o = 0
    for p in M['lods'][lod]['prims']: X = pos[p['baseVertex']:p['baseVertex'] + p['vertexCount']]; w = W[p['node']]; P.append(X @ w[:3, :3].T + w[:3, 3]); t = a['idx'][p['firstIndex']:p['firstIndex'] + p['indexCount']].reshape(-1, 3).astype(int); T.append(t + o); o += len(X); tag += [(M['nodes'][p['node']]['name'], meta['materials'][p['mat']]['name'])] * len(t)
    return np.concatenate(P), np.concatenate(T), tag, meta
if __name__ == '__main__':
    P, T, tag, _ = load(sys.argv[1]); ri = RayMeshIntersector(trimesh.Trimesh(P, T, process=False), scale_to_box=False); q = [float(v) for v in sys.argv[2].split(',')]; e, g, f = np.array(q[:3]), np.array(q[3:6]), q[6]; fw = nrm(g - e); r = nrm(np.cross(fw, [0, 1, 0])); u = np.cross(r, fw)
    for s in sys.argv[3:]:
        x, y = map(float, s.split(',')); d = nrm(fw + r * (x - .5) * 36 / f - u * (y - .5) * 36 / f / (16 / 9)); o = e; out = []
        for _ in range(4):
            i = ri.intersects_first(o[None], d[None])[0]
            if i < 0: break
            loc = P[T[i]]; n = np.cross(loc[1] - loc[0], loc[2] - loc[0]); t = ((loc[0] - o) @ n) / (d @ n); h = o + d * t; out.append((*tag[i], [round(float(v), 3) for v in h])); o = h + d * 1e-4
        print(s, out)
