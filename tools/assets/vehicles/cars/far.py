"""LOD3 (<= 800 triangles, drawn beyond 120 m).
1. closed skin of one half of the car: marching cubes on the implicit body
2. every triangle gets the material seen there on the fine car (ray cast from outside), small things are voted away
3. hollows (wheel arches, load bed, open cockpit) are pushed in to the surface that is really there
4. edge collapse with the material borders kept as seams, mirrored to the other side
5. simple wheels, mirrors, plates, lamp quads with the light-emitting area of the real lamps; whatever stands outside the skin (old bumpers, bull bar, roll bar) as small hulls"""
from kernel import *
from bodywork import *
import pack
SKIP = ('wheel', 'steering', 'seat', 'interior', 'wiper', 'mirror', 'sign', 'lightbar', 'antenna', 'plate', 'light_ind_m', 'light_cabin')
DARK = {'rubber', 'steel', 'carpet', 'leather', 'fabric', 'interior_light', 'under', 'plastic_black', 'disc', 'screen', 'tyre'}
def lab(mt):
    if mt in ('glass', 'glass_tint', 'plastic_gloss', 'mirror', 'lens_clear') or mt.startswith('em_'): return 'plastic_gloss'
    if mt in ('lens_red', 'lens_amber'): return 'livery_red'
    if mt in DARK: return 'plastic_black'
    if mt == 'chrome': return 'alu'
    return mt
def soup(m, skip=SKIP):
    P, T, M, K = [], [], [], []; o = 0; names = []
    for (n, mt), l in m.parts.items():
        if n.startswith(skip) or mt == 'rust': continue
        k = len(names); names.append((n, mt))
        for c in l: P.append(c['P']); T.append(c['T'] + o); K.append(np.full(len(c['T']), k)); o += len(c['P'])
    return np.concatenate(P), np.concatenate(T), np.concatenate(K), names
def rays(P, T):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    return RayMeshIntersector(trimesh.Trimesh(P, T, process=False), scale_to_box=False)._scene
def cast(sc, O, D, far=2.):
    r = sc.run(O.astype(np.float32), D.astype(np.float32), dists=np.full(len(O), far, np.float32), output=1); return r['primID'].astype(int), r['tfar'].astype(float)
def skin(c, h=.026):
    """half skin (x >= 0): vertices, triangles (outward), normals"""
    from skimage.measure import marching_cubes
    B = c.B; P = soup(c.m)[0]; lo, hi = P.min(0), P.max(0); x = np.arange(0, hi[0] + .06, h); y = np.arange(.05, hi[1] + .10, h); z = np.arange(lo[2] - .06, hi[2] + .06, h); G = np.stack(np.meshgrid(x, y, z, indexing='ij'), -1).reshape(-1, 3); F = B.F(G).reshape(len(x), len(y), len(z)); F = np.clip(np.nan_to_num(F, nan=1.), -1, 1)
    V, T, _, _ = marching_cubes(F, 0., spacing=(h, h, h)); V = V + [x[0], y[0], z[0]]; V[V[:, 0] < 1e-5, 0] = 0
    for _ in range(3): g = grad(B.F, V); f = B.F(V); st = np.clip(f / np.maximum((g * g).sum(1), .2), -.012, .012)[:, None] * g; st[V[:, 0] == 0, 0] = 0; V = V - st      # onto the exact surface
    V[:, 0] = np.maximum(V[:, 0], 0); k = np.round(V * 1e5).astype(np.int64); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); V = V[i]; T = inv.ravel()[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; N = nrm(np.nan_to_num(grad(B.F, V)))
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); b = (fn * N[T].sum(1)).sum(1) < 0; T[b] = T[b][:, ::-1]; return V, T, N
def neighbours(T):
    """triangles across the three edges (-1 = border)"""
    n = len(T); e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); k = e[:, 0].astype(np.int64) * (T.max() + 1) + e[:, 1]; o = np.argsort(k, kind='stable'); ks = k[o]; same = np.nonzero(ks[1:] == ks[:-1])[0]; nb = np.full(3 * n, -1); a, b = o[same], o[same + 1]; nb[a] = b % n; nb[b] = a % n; return nb.reshape(3, n).T
def labels(c, V, T, N, it=9, lift=.05, hollow=.055):
    P, TT, K, names = soup(c.m); sc = rays(P, TT); C = V[T].mean(1); n = nrm(N[T].mean(1)); C[:, 0] = np.maximum(C[:, 0], .002); tri, d = cast(sc, C + n * lift, -n); d = d - lift; L = [lab(mt) for _, mt in names] + ['?']; L = np.array(L); l = L[np.where(tri >= 0, K[np.maximum(tri, 0)], len(names))].astype(object); hol = (tri < 0) | (d > hollow); l[hol] = 'hollow'; l[(n[:, 1] < -.45) & (C[:, 1] < .5)] = 'under'
    ids = sorted(set(l)); S = np.stack([l == k for k in ids], 1).astype(float); nb = neighbours(T); ok = nb >= 0; w = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1)
    for _ in range(it): S = (S * w[:, None] + ((S * w[:, None])[nb] * ok[..., None]).sum(1)) / (w + (w[nb] * ok).sum(1))[:, None]
    return np.array(ids, object)[np.argmax(S, 1)], np.where(tri < 0, .5, np.maximum(d, 0))
def islands(l, T, V, amin=.006):
    """regions smaller than amin (m2) take the label of their surroundings"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nb = neighbours(T); w = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) / 2
    for _ in range(3):
        i = np.repeat(np.arange(len(T)), 3); j = nb.ravel(); k = (j >= 0) & (l[i] == l[np.maximum(j, 0)]); n, cc = connected_components(coo_matrix((np.ones(k.sum()), (i[k], j[k])), shape=(len(T),) * 2), directed=False); a = np.bincount(cc, w, n); ch = 0
        for q in np.nonzero(a < amin)[0]:
            m = np.nonzero(cc == q)[0]; o = nb[m].ravel(); o = o[(o >= 0)]; o = o[cc[o] != q]
            if len(o): v, cn = np.unique(l[o].astype(str), return_counts=True); l[m] = v[np.argmax(cn)]; ch += 1
        if not ch: break
    return l
def sink(V, T, N, l, d):
    """push the inside of hollow regions down to what is behind them"""
    h = l == 'hollow'
    if not h.any(): return V
    inner = np.ones(len(V), bool); np.logical_and.at(inner, T[~h].ravel(), False); D = np.zeros(len(V)); W = np.zeros(len(V)); np.add.at(D, T[h].ravel(), np.repeat(d[h], 3)); np.add.at(W, T[h].ravel(), 1.); D = D / np.maximum(W, 1); up = sst(.35, .75, N[:, 1]); D = np.minimum(D, lerp(.09, .46, up)); D[~inner] = 0
    e = np.concatenate([T[h][:, [0, 1]], T[h][:, [1, 2]], T[h][:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    for _ in range(6): s = np.zeros(len(V)); q = np.zeros(len(V)); np.add.at(s, e[:, 0], D[e[:, 1]]); np.add.at(q, e[:, 0], 1.); D = np.where(inner, .5 * D + .5 * s / np.maximum(q, 1), 0)
    dr = -N * [1, 1, 0.] * np.stack([1 - up, np.ones(len(V)), 0 * up], 1); return V + nrm(dr + [0, 0, 1e-9]) * D[:, None]
def floor(m, V, T, l):
    """underside: the skin there is dropped, a flat plate of a few triangles takes its place"""
    u = l == 'under'
    if not u.any(): return T, l
    X = V[np.unique(T[u])]; y = float(np.median(X[:, 1])) + .012; z = np.linspace(X[:, 2].min() + .07, X[:, 2].max() - .07, 6); w = np.array([np.max(X[np.abs(X[:, 2] - q) < (.05 if k in (0, 5) else .14), 0], initial=.1) * (.90 if k in (0, 5) else .95) for k, q in enumerate(z)]); P = np.concatenate([np.stack([w, 0 * z + y, z], 1), np.stack([-w, 0 * z + y, z], 1)]); n = np.tile([0., -1, 0], (12, 1)); q = np.arange(5); m.add('body', 'under', P, n, None, orient(P, n, np.concatenate([np.stack([q, q + 1, q + 7], 1), np.stack([q, q + 7, q + 6], 1)]))); return T[~u], l[~u]
def arches(c, m, V, T, N, l):
    """wheel arches: the hollow skin goes, a dark liner (arc + back wall) closes the view past the tyre"""
    B, sp = c.B, c.sp; C = V[T].mean(1); keep = np.ones(len(T), bool); pr = lambda q, i: q if np.ndim(q) == 0 else q[i]
    for i, z0 in enumerate((sp.zf, sp.zr)):
        R, W, xw = pr(c.wheel['R'], i), pr(c.wheel['W'], i), pr(c.wheel['x'], i); g = (l == 'hollow') & (np.hypot(C[:, 2] - z0, C[:, 1] - R) < R * 1.45) & (np.abs(N[T].mean(1)[:, 0]) > .35); keep &= ~g
        if not g.any(): continue
        rr = float(np.percentile(np.hypot(C[g][:, 2] - z0, C[g][:, 1] - R), 97)); a = np.linspace(-.25, pi + .25, 7); z, y = z0 + rr * np.cos(a), np.maximum(R + rr * np.sin(a), .19); xo = B.cS.lift(np.stack([z, np.clip(y, .30, None)], 1))[:, 0]; xo = np.where(np.isnan(xo), xw + W * .4, xo) - .012; xi = np.full(7, xw - W / 2 - .03); X = np.concatenate([np.stack([xo, y, z], 1), np.stack([xi, y, z], 1)]); n = -nrm(np.concatenate([np.stack([0 * a, np.sin(a), np.cos(a)], 1)] * 2)); q = np.arange(6); t = np.concatenate([np.stack([q, q + 1, q + 8], 1), np.stack([q, q + 8, q + 7], 1)]); bk = np.stack([xi, y, z], 1); nb = np.tile([1., 0, 0], (7, 1)); tb = np.array([[0, k, k + 1] for k in range(1, 6)])
        for s in (np.ones(3), np.array([-1., 1, 1])): m.add('body', 'under', X * s, n * s, None, orient(X * s, n * s, t)); m.add('body', 'under', bk * s, nb * s, None, orient(bk * s, nb * s, tb))
    return T[keep], l[keep]
def clear(B, P, n, d0=.010, gap=.010):
    """move a small quad out along n until it stands clear of the body everywhere"""
    d = d0; Q = np.vstack([P, P.mean(0), (P + np.roll(P, 1, 0)) / 2])
    while d < .12 and B.F(Q + n * d).min() < gap: d += .003
    return P + n * d
def thin(P, T, N, target):
    """real geometry of a slender part with a handful of triangles"""
    k = np.round(P * 2e4).astype(np.int64); _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); T = inv.ravel()[T]; P, N = P[i], N[i]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; best = None
    for t in (target, target * 2 // 3, target // 2, target // 3):
        q = pack._simp(T, P, N, np.array([.001] * 3), t, 1., 0)
        if len(q) and (best is None or len(q) < len(best)): best = q
        if len(q) <= target: break
    i, inv = np.unique(best, return_inverse=True); return P[i], N[i], inv.reshape(-1, 3)
def collapse(V, T, N, l, target, dn=.45, err=.03):
    """material borders become seams (same position, one vertex per material); returns {material: (P, N, T)}"""
    ids, li = np.unique(l.astype(str), return_inverse=True); key = T.astype(np.int64) * len(ids) + li[:, None]; u, inv = np.unique(key, return_inverse=True); T2 = inv.reshape(-1, 3); v = u // len(ids); m = u % len(ids); P, Nn = V[v], N[v]; ext = float((P.max(0) - P.min(0)).max()); w = err / ext / dn; A = np.concatenate([Nn, (m[:, None] == np.arange(len(ids))).astype(float)], 1)
    T3 = pack._simp(T2, P, A, np.array([w] * 3 + [.004] * len(ids)), target, 1., 0); out = {}
    for k, nme in enumerate(ids):
        t = T3[m[T3[:, 0]] == k]
        if len(t): i, inv = np.unique(t, return_inverse=True); out[str(nme)] = (P[i], Nn[i], inv.reshape(-1, 3))
    return out
def hull8(P, dirs=None, n=8):
    """convex hull of the support points of a cloud in a few directions"""
    from scipy.spatial import ConvexHull
    D = np.array([[a, b, q] for a in (-1, 1) for b in (-1, 1) for q in (-1, 1)], float) / 3 ** .5 if dirs is None else dirs; S = P[np.unique(np.argmax(P @ D.T, 0))]
    if len(S) < 4: return None
    try: H = ConvexHull(S, qhull_options='QJ')
    except Exception: return None
    T = H.simplices; ce = S.mean(0); fn = np.cross(S[T[:, 1]] - S[T[:, 0]], S[T[:, 2]] - S[T[:, 0]]); b = (fn * (S[T].mean(1) - ce)).sum(1) < 0; T = T.copy(); T[b] = T[b][:, ::-1]; return S, nrm(S - ce), T
def wheels(c, m, k=8):
    """tyre tread, side wall, rim disc with a dark ring: 38 triangles each"""
    for j in c.joints:
        if j['type'] != 'spin': continue
        p = c.m.nodes[j['node']]['pivot']; ax = 0 if j['node'][6] == 'f' else 1; pr = lambda q: q if np.ndim(q) == 0 else q[ax]; R, W = pr(c.wheel['R']) * 1.02, pr(c.wheel['W']); s = np.sign(p[0]); a = np.linspace(0, 2 * pi, k, endpoint=False) + pi / k; cr = lambda x, rr: np.stack([0 * a + p[0] + s * x, p[1] + rr * np.sin(a), p[2] + rr * np.cos(a)], 1); i = np.arange(k); i2 = (i + 1) % k; xo = W / 2; rr = R * .60
        A, D, E = cr(xo, R), cr(-W / 2, R), cr(xo, rr); Nr = nrm((A - p) * [0, 1, 1]); q = lambda a_, b_: np.concatenate([np.stack([i + a_, i2 + a_, i2 + b_], 1), np.stack([i + a_, i2 + b_, i + b_], 1)]); X = np.vstack([A, D]); NN = np.vstack([Nr, Nr]); m.add(j['node'], 'tyre', X, NN, np.stack([np.tile(i / k * 6, 2), np.repeat([.45, .55], k)], 1), orient(X, NN, q(0, k)))
        X = np.vstack([A, E]); NN = np.tile([s, 0., 0], (2 * k, 1)); m.add(j['node'], 'tyre', X, NN, np.stack([np.tile(i / k * 6, 2), np.repeat([.10, .02], k)], 1), orient(X, NN, q(0, k))); X = np.vstack([E, (cr(xo - .02, 0) * 1.)[:1]]); NN = np.tile([s, 0., 0], (k + 1, 1)); m.add(j['node'], 'steel', X, NN, None, orient(X, NN, np.stack([i, i2, 0 * i + k], 1)))
def lamps(c, m):
    """one strip per lamp function and side that follows the skin: extent, height and area of the real emitters"""
    ch = c.B.cN
    for mt, lo in (('em_drl', .004), ('em_head', .003), ('em_tail', .005), ('em_brake', .004)):
        for fr in (1, -1):
            Q, Ar, nd = [], [], {}
            for (n, k), l in c.m.parts.items():
                if k != mt or n in ('light_brake_c', 'light_drl', 'light_tail_c'): continue
                for q in l:
                    X = q['P'][q['T']]; C = X.mean(1); a = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) / 2; g = (C[:, 0] > 0) & (C[:, 2] * fr > 0)
                    if g.any(): Q.append(C[g]); Ar.append(a[g]); nd[n] = nd.get(n, 0) + a[g].sum()
            if not Q: continue
            Q, Ar = np.concatenate(Q), np.concatenate(Ar); uv = ch.proj(Q); ok = np.isfinite(uv).all(1); uv, Ar, Q = uv[ok], Ar[ok], Q[ok]
            if not len(uv): continue
            node = max(nd, key=nd.get); w0, w1 = np.percentile(uv[:, 0], [1.5, 98.5]); y0, y1 = np.percentile(uv[:, 1], [2, 98]); yc = float((uv[:, 1] * Ar).sum() / Ar.sum()); w = max(w1 - w0, .045); um = (w0 + w1) / 2; h = float(np.clip(Ar.sum() * .5 / w, .020, max(y1 - y0, .045))); yc = float(np.clip(yc, y0 + h / 2, max(y1 - h / 2, y0 + h / 2))); k = 3 if w > .16 else 2; u = np.linspace(um - w / 2, um + w / 2, k); X = np.stack([np.tile(u, 2), np.repeat([yc - h / 2, yc + h / 2], k)], 1); P = ch.lift(X)
            if np.isnan(P).any(): continue
            n = nrm(np.nan_to_num(ch.normal(P)) + 1e-9); P = P + n * .012; q = np.arange(k - 1); t = np.concatenate([np.stack([q, q + 1, q + k + 1], 1), np.stack([q, q + k + 1, q + k], 1)])
            for s in (np.ones(3), np.array([-1., 1, 1])): m.add(node if s[0] > 0 else mirname(node), mt, P * s, n * s, None, orient(P * s, n * s, t))
def outside(c, m, room, tol=.045, amin=.05):
    """parts that stand clear of the skin: clustered, one small hull each (only what is large enough to be seen)"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    P, T, K, names = soup(c.m, SKIP + ('light_',)); C = P[T].mean(1); f = c.B.F(C); g = (f > tol) & (C[:, 1] > .16) & (C[:, 0] > -.001); mt = np.array([n[1] for n in names])[K]; g &= ~np.isin(mt, ['under', 'carpet', 'glass', 'glass_tint'])
    if getattr(c, 'far_drop', None): g &= ~c.far_drop(C)      # built by hand in proxy_extra
    if not g.any(): return []
    c._soup = P
    T, K, C = T[g], K[g], C[g]; cell = np.round(C / .07).astype(np.int64); u, inv = np.unique(cell, axis=0, return_inverse=True); inv = inv.ravel(); from_ = {tuple(q): i for i, q in enumerate(u)}; I, J = [], []
    for i, q in enumerate(u):
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for d in (-1, 0, 1):
                    j = from_.get((q[0] + a, q[1] + b, q[2] + d))
                    if j is not None: I.append(i); J.append(j)
    n, cc = connected_components(coo_matrix((np.ones(len(I)), (I, J)), shape=(len(u),) * 2), directed=False); cc = cc[inv]; out = []
    for q in range(n):
        k = cc == q; X = P[T[k]].reshape(-1, 3); a = np.linalg.norm(np.cross(P[T[k][:, 1]] - P[T[k][:, 0]], P[T[k][:, 2]] - P[T[k][:, 0]]), axis=1) / 2
        if a.sum() < amin or np.ptp(X, 0).max() < .16 or (np.ptp(X, 0).max() < .30 and a.sum() < .08): continue
        ks, inv2 = np.unique(K[k], return_inverse=True); out.append((names[ks[np.argmax(np.bincount(inv2, a))]], X, float(a.sum()), T[k]))
    return sorted(out, key=lambda o: -o[2])
def proxy(c, budget=780, quiet=True):
    m = Mesh(); m0 = c.m; m.nodes, m.order = m0.nodes, m0.order; wheels(c, m); lamps(c, m); sg = np.array([-1., 1, 1])
    for nd in ('plate_f', 'plate_r'):
        if nd in m0.nodes: s = 1. if nd[-1] == 'f' else -1.; q = m0.parts.get((nd, 'plate')); Y = np.concatenate([k['P'] for k in q]) if q else m0.nodes[nd]['pivot'] + np.array([[-.15, -.075, 0], [.15, .075, 0]]); a, b = Y.min(0), Y.max(0); tilt = (np.mean(Y[Y[:, 1] > b[1] - .02, 2]) - np.mean(Y[Y[:, 1] < a[1] + .02, 2])) / 2; zc = (np.mean(Y[Y[:, 1] > b[1] - .02, 2]) + np.mean(Y[Y[:, 1] < a[1] + .02, 2])) / 2; X = np.array([[a[0], a[1], zc - tilt], [b[0], a[1], zc - tilt], [b[0], b[1], zc + tilt], [a[0], b[1], zc + tilt]]); nn = nrm(np.array([0, -tilt * 2 / (b[1] - a[1]) * s * s, s])); nn = nn if nn[2] * s > 0 else -nn; X = clear(c.B, X, np.array([0, 0, s]), .004, .012); n = np.tile(nn, (4, 1)); m.add(nd, 'plate', X, n, (np.array([[0, 1], [1, 1], [1, 0], [0, 0.]]) if s > 0 else np.array([[1, 1], [0, 1], [0, 0], [1, 0.]])), orient(X, n, np.array([[0, 1, 2], [0, 2, 3]])))
    for s in ('l', 'r'):
        Q = [(k[1], q) for k, l in m0.parts.items() if k[0] == 'mirror_' + s for q in l]
        if not Q: continue
        a = {}; [a.__setitem__(mt, a.get(mt, 0) + len(q['T'])) for mt, q in Q]; h = hull8(np.concatenate([q['P'] for _, q in Q])); mt = lab(max(a, key=a.get)); mt = 'paint' if any(k == 'paint' for k in a) else mt
        if h is not None: m.add('mirror_' + s, mt, h[0], h[1], None, orient(*h))
    for (nd, mt), X, a, t in outside(c, m, 0):
        h = hull8(X)
        if h is None: continue
        ha = np.linalg.norm(np.cross(h[0][h[2][:, 1]] - h[0][h[2][:, 0]], h[0][h[2][:, 2]] - h[0][h[2][:, 0]]), axis=1).sum() / 2; slim = a < ha * .55
        if not quiet: print('  outside', nd, mt, 'area %.3f hull %.3f' % (a, ha), 'size', np.round(np.ptp(X, 0), 2), 'at', np.round(X.mean(0), 2), 'slim' if slim else '', flush=True)
        if slim:
            i, inv = np.unique(t, return_inverse=True); Y = c._soup[i]; t = inv.reshape(-1, 3); fn = np.cross(Y[t[:, 1]] - Y[t[:, 0]], Y[t[:, 2]] - Y[t[:, 0]]); n = np.zeros_like(Y); [np.add.at(n, t[:, k], fn) for k in range(3)]; Y, n, t = thin(Y, t, nrm(n + 1e-12), int(np.clip(a * 90, 12, 40))); m.add(nd, lab(mt), Y, n, None, t); Y, n = Y * sg, n * sg; m.add(mirname(nd), lab(mt), Y, n, None, t[:, ::-1]); continue
        ctr = X[:, 0].min() < .02 and nd in ('body', 'bumper_f', 'bumper_r', 'tailgate', 'boot', 'bonnet')
        if ctr: h = hull8(np.vstack([X, X * sg]))
        m.add(nd, lab(mt), h[0], h[1], None, orient(*h))
        if not ctr: P = h[0] * sg; n = h[1] * sg; m.add(mirname(nd), lab(mt), P, n, None, orient(P, n, h[2]))
    if getattr(c, 'proxy_extra', None): c.proxy_extra(m)
    V, T, N = skin(c); l, d = labels(c, V, T, N); l = islands(l, T, V); V = sink(V, T, N, l, d); T, l = arches(c, m, V, T, N, l); T, l = floor(m, V, T, l); l[l == 'hollow'] = 'plastic_black'; free = (budget - m.tris()) // 2; lo, hi = max(60, free - 60), free + 40; best = None
    for t in (free, free - 12, free - 24, free - 40, free - 60, free - 90):      # the collapse may stop a little above its target
        out = collapse(V, T, N, l, max(t, 60)); n = sum(len(q[2]) for q in out.values())
        if n <= free: best = out; break
    out = best or out
    for mt, (P, n, t) in out.items():
        for s in (np.ones(3), sg): Q, nn = P * s, n * s; m.add('body', mt, Q, nn, None, t if s[0] > 0 else t[:, ::-1])
    if not quiet: print('far', {k: 2 * len(q[2]) for k, q in out.items()}, 'total', m.tris(), flush=True)
    return m
