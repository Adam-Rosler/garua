"""Mesh (kernel.py) -> GMDL writer with vertex welding, baked AO (vertex colour), 8+16 bit normals.  Format: docs/ARCHITECTURE.md §4 + docs/formats/vehicles_cars.md"""
import sys, os, json, ctypes, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.environ.get('CARS_ROOT') or os.path.abspath(HERE + '/../../../..'); sys.path.insert(0, ROOT + '/tools/common')
from gbin import write_gbin, read_gbin
from mats import MATS
from kernel import quat_from_mat, nrm
import meshoptimizer as mo
GRAIN = dict(plastic_black=4.5, leather=4., fabric=4., carpet=4., interior_light=4.)      # texture repeats per metre
def grain(c, k):
    """bring the uv density of a chunk to k repeats per metre (builders use plain metres unless told otherwise)"""
    P, U, T = c['P'], c['UV'], c['T']; a, b = np.concatenate([T[:, 0], T[:, 1]]), np.concatenate([T[:, 1], T[:, 2]]); l = np.linalg.norm(P[a] - P[b], axis=1); m = l > 1e-4
    if not m.any(): return c
    d = float(np.percentile(np.linalg.norm(U[a] - U[b], axis=1)[m] / l[m], 75)); return c if d < 1e-3 or .7 < d / k < 1.4 else dict(c, UV=U * (k / d))
def tolf(node, mat):
    """relative tolerance of the reduction: loose where nobody looks closely, tight on wheels, lamps and trim"""
    if mat in ('under', 'carpet'): return 4.
    if mat == 'steel': return 1.6
    if node.startswith('steering'): return .45
    if node.startswith('seat'): return .7
    if node == 'interior': return .9
    if node.startswith('wheel'): return .75
    if mat in ('chrome', 'alu') or node.startswith(('light_', 'mirror')): return .8
    return 1.
GLASS = {'glass', 'glass_tint', 'lens_clear', 'lens_red', 'lens_amber', 'lens_blue'}
def merge(chunks, lk=False):
    P, N, U, T, Cc = [], [], [], [], []; o = 0
    for c in chunks: P.append(c['P']); N.append(c['N']); U.append(c['UV']); T.append(c['T'] + o); q = np.ones((len(c['P']), 5)); k = c['col']; q[:, :4] = 1 if k is None else k[:, :4]; q[:, 4] = k[:, 4] if k is not None and k.shape[1] > 4 else lk and c['lod'] == 3; Cc.append(q); o += len(c['P'])
    P, N, U, T, Cc = map(np.concatenate, (P, N, U, T, Cc)); N = nrm(np.nan_to_num(N)); N[np.abs(N).sum(1) < .5] = (0, 1, 0)
    k = np.concatenate([np.round(P * 2e5), np.round(N * 200), np.round(U * 4e3), np.round(Cc[:, :4] * 50)], 1); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); lk = np.zeros(len(i)); np.maximum.at(lk, inv.ravel(), Cc[:, 4]); Cc = Cc.copy(); Cc[i, 4] = lk; T = inv.ravel()[T]; m = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); return P[i], N[i], U[i], T[m], Cc[i]
_L = None
def _simp(T, P, A, w, target, err, opt, lock=None):
    """direct ctypes call (the wheel's wrapper declares no argument types)"""
    global _L
    if _L is None:
        from meshoptimizer._loader import lib as L0
        f = ctypes.CDLL(L0._name).meshopt_simplifyWithAttributes; v, z, fl = ctypes.c_void_p, ctypes.c_size_t, ctypes.c_float; f.argtypes = [v, v, z, v, z, z, v, z, v, z, v, z, fl, ctypes.c_uint, v]; f.restype = z; _L = f
    I = np.ascontiguousarray(T.astype(np.uint32).ravel()); P = np.ascontiguousarray(P, np.float32); A = np.ascontiguousarray(A, np.float32); w = np.ascontiguousarray(w, np.float32); d = np.zeros(I.size, np.uint32); q = lambda a: a.ctypes.data
    n = _L(q(d), q(I), I.size, q(P), len(P), 12, q(A), 4 * A.shape[1], q(w), len(w), None if lock is None else q(lock), int(target) * 3, float(err), opt, None); return d[:n].reshape(-1, 3).astype(np.int64)
NW = dict(paint=.1, paint2=.1, glass=.05, glass_tint=.05, chrome=.10, alu=.10, mirror=.05, plastic_gloss=.10, lens_clear=.05, lens_red=.05, lens_amber=.05, plastic_black=.35, leather=.35, interior_light=.35, fabric=.5, tyre=.25, disc=.3, steel=.6, rubber=1., under=1.6, carpet=1.6)      # normal tolerance per material at LOD0: tight on everything that mirrors
def simplify(P, N, U, T, err, dn=.12, du=.25, target=0, prune=False, lock=None):
    """attribute aware edge collapse; err = metres of surface deviation allowed, dn = normal deviation (rad), du = uv deviation"""
    ext = float((P.max(0) - P.min(0)).max()) or 1; e = err / ext; uvw = e / du
    return _simp(T, P, np.concatenate([N, U], 1), np.array([e / dn] * 3 + [uvw] * 2), target, e, 8 if prune else 0, None if lock is None or not lock.any() else np.ascontiguousarray(lock.astype(np.uint8)))
MIRROR = (.0008, .0002)      # surface (m) and normal (rad) deviation allowed on lacquer and glass at LOD0
UVT = {'tyre': .10, 'screen': .01, 'plate': .01, 'disc': .10}
BUD = (89000, 27000, 7200, 780)
def factors(key, li):
    """(surface factor, normal factor, ratio) of one (node, material) group.  With a ratio r (metres per rad) the normal tolerance follows the surface tolerance: err / r.
    meshopt sums both errors, only a large ratio really protects the reflections (measured: 5 m/rad gives 6 mrad where .05 m/rad gave 25 at the same triangle count).
    From LOD1 on the triangles go where they show: lacquer keeps its highlight flow, the cabin and the underside pay for it"""
    node, mat = key
    if li == 0: return tolf(node, mat), NW.get(mat, .5), 0
    if mat in ('paint', 'paint2') or mat.startswith('livery'): return LT[min(li, 2)][0]
    if node.startswith('steering'): return 1.4, 0, .06
    if node == 'interior' or node.startswith('seat'): return LT[min(li, 2)][2]
    if mat.startswith('glass'): return LT[min(li, 2)][1]
    if mat in ('under', 'rubber', 'steel', 'carpet', 'fabric', 'leather'): return LT[min(li, 2)][3]
    if node.startswith('wheel'): return LT[min(li, 2)][4]
    if mat == 'plastic_gloss': return LT[min(li, 2)][5]
    return LT[min(li, 2)][6]
LT = {1: [(.75, 0, 2.), (1., 0, 1.), (4., 3.5, 0), (4., 3., 0), (1.3, 0, .08), (1., 0, .15), (1.2, 0, .05)], 2: [(.9, 0, 1.5), (1., 0, .6), (4., 3.5, 0), (4., 3., 0), (2., 0, .06), (1.4, 0, .10), (1.4, 0, .04)]}      # lacquer, glass, cabin, dark parts, wheels, gloss black, everything else
def reduce(groups, budget, err0=.00012, dn0=.05, quiet=True, prune=False, step=1.2, keep=False, li=0):
    """groups {(node,mat): (P,N,U,T,C)} -> same with fewer triangles; one global tolerance is raised until the budget fits"""
    err, dn = err0, dn0
    if keep:      # lacquer and glass: thinned once with a mirror-safe tolerance (edges fixed), then left alone
        groups = {k: (P, N, U, simplify(P, N, U, T, MIRROR[0], MIRROR[1], .5, lock=Cc[:, 4] > .9), Cc) if (Cc[:, 4] > .4).any() else (P, N, U, T, Cc) for k, (P, N, U, T, Cc) in groups.items()}
    best = groups
    for k in range(80):
        if sum(len(g[3]) for g in best.values()) <= budget: break
        best = {}
        for key, (P, N, U, T, Cc) in groups.items(): ge, gn, rt = factors(key, li); T2 = simplify(P, N, U, T, err * ge, err * ge / rt if rt else dn * gn, UVT.get(key[1], .5), prune=prune and err > .002, lock=Cc[:, 4] > .4 if keep else None); best[key] = (P, N, U, T2, Cc)
        err *= step; dn = min(dn * (1.13 if step > 1.15 else 1.065), .9)
    if not quiet: print('reduce -> err %.2f mm, dn %.3f, tris %d' % (err / step * 1e3, dn / (1.13 if step > 1.15 else 1.065), sum(len(g[3]) for g in best.values())))
    out = {}
    for key, (P, N, U, T, Cc) in best.items():
        if len(T): i, inv = np.unique(T, return_inverse=True); out[key] = (P[i], N[i], U[i], inv.reshape(-1, 3), Cc[i])
    return out
def ao_scene(mesh):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    P, T = [], []; o = 0
    for (n, m), l in mesh.parts.items():
        if m in GLASS or m == 'rust': continue
        for c in l: P.append(c['P']); T.append(c['T'] + o); o += len(c['P'])
    return RayMeshIntersector(trimesh.Trimesh(np.concatenate(P), np.concatenate(T), process=False), scale_to_box=False)
def _hemi(n):
    i = np.arange(n) + .5; r = np.sqrt(i / n); t = np.pi * (1 + 5 ** .5) * i; return np.stack([r * np.cos(t), r * np.sin(t), np.sqrt(1 - i / n)], 1)
def bake_ao(ri, P, N, rays=56, dist=.7, eps=.0022):
    H = _hemi(rays); u = np.where(np.abs(N[:, 1:2]) < .9, np.array([[0, 1., 0]]), np.array([[1., 0, 0]])); a = nrm(np.cross(u, N)); b = np.cross(N, a); out = np.ones(len(P)); rng = np.random.default_rng(1)
    for s in range(0, len(P), 20000):
        e = slice(s, s + 20000); n = len(P[e]); ph = rng.random(n) * 2 * np.pi; c, si = np.cos(ph)[:, None], np.sin(ph)[:, None]; hx, hy = H[None, :, 0] * c - H[None, :, 1] * si, H[None, :, 0] * si + H[None, :, 1] * c; D = hx[..., None] * a[e][:, None] + hy[..., None] * b[e][:, None] + H[None, :, 2, None] * N[e][:, None]
        O = np.repeat(P[e] + N[e] * eps, rays, 0); d = ri._scene.run(O.astype(np.float32), D.reshape(-1, 3).astype(np.float32), query='DISTANCE').reshape(n, rays); occ = np.clip(1 - d / dist, 0, 1) ** .7; occ[d > 1e6] = 0; out[e] = 1 - occ.mean(1)
    return out
def write_gmdl(path, name, lods, meta=None, ao=True, maxdist=(None, None, None, None), quiet=False, budget=BUD, grime=None):
    """lods: [Mesh,...] sharing the node table of lods[0]; every LOD is reduced to its triangle budget.
    vertex colour: rgb = sqrt(ambient occlusion) (the shader squares it), a = 1 - grime; grime(P, N, ao, node, material) -> 0..1"""
    m0 = lods[0]; order = []; 
    def visit(n):
        if n in order: return
        p = m0.nodes[n]['parent']
        if p: visit(p)
        order.append(n)
    for n in m0.order: visit(n)
    ni = {n: i for i, n in enumerate(order)}; nodes = []
    for n in order:
        d = m0.nodes[n]; pp = m0.nodes[d['parent']] if d['parent'] else dict(pivot=np.zeros(3), R=np.eye(3)); t = pp['R'].T @ (d['pivot'] - pp['pivot']); r = quat_from_mat(pp['R'].T @ d['R']); q = dict(name=n, parent=ni[d['parent']] if d['parent'] else -1, t=[round(float(v), 5) for v in t], r=[round(float(v), 6) for v in r], s=[1, 1, 1])
        if d['extra']: q['extras'] = d['extra']
        nodes.append(q)
    mats, mi, recs = [], {}, []; Ps, Ns, Us, Cs, Is = [], [], [], [], []; vb = ib = 0; ri = ao_scene(m0) if ao else None; bmin, bmax = np.full(3, 1e9), np.full(3, -1e9); L = []
    for li, m in enumerate(lods):
        prims = []; tris = 0; G = reduce(grouped(m, li), budget[li], quiet=quiet, prune=li > 0, keep=li == 0, err0=(.00012, .0006, .002, .004)[li], dn0=(.05, .10, .2, .3)[li], li=li, step=1.1)
        for n in order:
            for (nn, mt), g in G.items():
                if nn != n: continue
                P, N, U, T, Cc = g
                if not len(T): continue
                if mt not in mi: mi[mt] = len(mats); mats.append(mt)
                if mt not in GLASS: Cc = Cc.copy(); q = (np.maximum(bake_ao(ri, P + N * .05, N), .15) if li == 3 else bake_ao(ri, P, N)) if ri is not None else np.ones(len(P)); Cc[:, :3] = np.sqrt(q)[:, None]; Cc[:, 3] = 1 - (grime(P, N, q, n, mt) if grime is not None else 0.)
                T = T.copy(); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); bad = (fn * N[T].sum(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]      # slivers folded over by the reduction
                T = mo_opt(T, len(P)); d = m0.nodes[n]; Pl = (P - d['pivot']) @ d['R']; Nl = N @ d['R']
                if li == 0: bmin, bmax = np.minimum(bmin, P.min(0)), np.maximum(bmax, P.max(0))
                Ps.append(Pl.astype(np.float32)); Ns.append(Nl); Us.append(U.astype(np.float32)); Cs.append(Cc[:, :4]); Is.append(T.ravel().astype(np.uint32)); prims.append(dict(node=ni[n], mat=mi[mt], firstIndex=ib, indexCount=int(T.size), baseVertex=vb, vertexCount=len(P))); vb += len(P); ib += T.size; tris += len(T)
        e = dict(prims=prims, tris=int(tris)); 
        if maxdist[li]: e['maxDist'] = maxdist[li]
        L.append(e)
    N = np.concatenate(Ns); n8 = np.zeros((len(N), 4), np.int8); n8[:, :3] = np.clip(np.round(N * 127), -127, 127); n16 = np.zeros((len(N), 4), np.int16); n16[:, :3] = np.clip(np.round(N * 32767), -32767, 32767)
    M = dict(name=name, bounds=dict(min=[round(float(v), 4) for v in bmin], max=[round(float(v), 4) for v in bmax]), nodes=nodes, lods=L); 
    if meta: M['meta'] = meta
    rec = [dict(name=k, **{kk: vv for kk, vv in MATS[k].items()}) for k in mats]
    b = write_gbin(path, dict(kind='gmdl', models=[M], materials=rec), dict(pos=np.concatenate(Ps), nrm=n8, uv=np.concatenate(Us), idx=np.concatenate(Is), col=np.clip(np.round(np.concatenate(Cs) * 255), 0, 255).astype(np.uint8), nrm16=n16))
    if not quiet: print(json.dumps(dict(out=os.path.basename(path), MB=round(b / 1e6, 2), verts=vb, tris=[l['tris'] for l in L], size=[round(float(v), 3) for v in bmax - bmin], nodes=len(nodes))), flush=True)
    return M
def mo_opt(T, nv):
    d = np.zeros(T.size, np.uint32); mo.optimize_vertex_cache(d, T.astype(np.uint32).ravel(), T.size, nv); return d.reshape(-1, 3)
def grouped(mesh, li=0): return {k: merge([grain(c, GRAIN[k[1]]) if k[1] in GRAIN else c for c in l if c['lod'] >= li], k[1] in ('paint', 'paint2', 'glass', 'glass_tint') or k[1].startswith('livery')) for k, l in mesh.parts.items() if any(c['lod'] >= li for c in l)}
