"""Whole-city height map for light bounce, far sun shadows, sky openness and horizon culling (src/gfx/passes/city.ts).
In : geo/build/dtm.npz, public/data/bldg/*_*.json, public/data/stream/{surf,props,landmarks}.gbin, public/models/veg/manifest.json, geo/build/ground/way_profiles.pkl
Out: public/data/city_height.gbin (gzip). Format: docs/runtime/gfx-light.md, section "city_height.gbin".
Run: tools/.venv/bin/python tools/gfx/cityheight.py [--png preview.png]   (about 80 s, 3 GB)"""
import glob, json, math, os, pickle, re, sys
import numpy as np
from scipy import ndimage as nd
from rasterio.features import rasterize
from rasterio.transform import from_origin
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT + '/tools/common')
from gbin import read_gbin, write_gbin
X0, Z0, W, H, CELL = -3712, -2688, 7424, 5376, 4   # metres; same square as the lamp map and the surface map
YS, Y0 = 4.0, -60.0                                # stored value = (y - Y0) * YS → 0.25 m steps
P = lambda *a: os.path.join(ROOT, *a)

def ground():
    d = np.load(P('geo/build/dtm.npz')); h, x0, z0, st = d['h'], float(d['x0']), float(d['z0']), float(d['step'])
    zz = ((np.arange(H) + .5 + Z0) - z0) / st; xx = ((np.arange(W) + .5 + X0) - x0) / st
    i = np.clip(zz.astype(int), 0, h.shape[0] - 2); j = np.clip(xx.astype(int), 0, h.shape[1] - 2)
    fz = (zz - i)[:, None].astype('f4'); fx = (xx - j)[None, :].astype('f4')
    a = h[i][:, j] * (1 - fx) + h[i][:, j + 1] * fx; b = h[i + 1][:, j] * (1 - fx) + h[i + 1][:, j + 1] * fx
    return (a * (1 - fz) + b * fz).astype('f4')

def buildings(G):
    """1 m rasters: top of the solids (−1e4 = none), canopy roofs on posts are left out; wall colour index and roof colour index per building"""
    T = from_origin(X0, -Z0, 1, 1)  # rasterio looks north up: use y = −z
    shapes, ids, cols, roofs, n = [], [], [], [], 0
    for f in sorted(glob.glob(P('public/data/bldg/*_*.json'))):
        for b in json.load(open(f)):
            if b.get('lm') or b.get('roof') == 'canopy' or len(b['poly']) < 3: continue
            p = np.array(b['poly']); c = np.clip(np.floor(p - [X0, Z0]).astype(int), 0, [W - 1, H - 1]); base = float(np.median(G[c[:, 1], c[:, 0]])) + .15
            n += 1; glass = {'modern_glass': .6, 'office_curtainwall': .75, 'glass_retail': .6, 'office_70s': .4, 'hotel_tower': .38, 'modern_balcony': .36}.get(b['style'], .2)
            w = np.array(b.get('col', [.6, .56, .5])[:3], 'f4') * (1 - glass) + np.array([.05, .06, .065]) * glass
            cols.append(w * .92); r = b.get('roof', 'flat'); roofs.append([.30, .13, .085] if r in ('pitched', 'mansard') else [.34, .32, .29] if b['seed'] & 3 else [.36, .23, .17])
            for q in b.get('parts') or [{'h0': 0, 'h': b['h']}]:
                ring = q.get('poly') or b['poly']; holes = b.get('holes', []) if 'poly' not in q else q.get('holes', [])
                hh = q['h'] + (.9 if r == 'flat' else 0)
                if r in ('pitched', 'mansard'): hh = q['h'] + .8
                g = {'type': 'Polygon', 'coordinates': [[[x, -z] for x, z in k + k[:1]] for k in [ring] + holes]}
                shapes.append((g, base + hh)); ids.append((g, n))
    o = sorted(range(len(shapes)), key=lambda i: shapes[i][1])
    top = rasterize([shapes[i] for i in o], (H, W), fill=-1e4, transform=T, dtype='float32')
    idx = rasterize([ids[i] for i in o], (H, W), fill=0, transform=T, dtype='int32')
    # party walls leave hairlines of one pixel between neighbours: close them, passages (≥ 1.7 m) stay open
    m = idx > 0; c = nd.binary_closing(m, np.ones((2, 2), bool)) & ~m; j = nd.distance_transform_edt(~m, return_distances=False, return_indices=True) if c.any() else None
    if j is not None: k = np.where(c); top[k] = top[j[0][k], j[1][k]]; idx[k] = idx[j[0][k], j[1][k]]
    return top, idx, np.array([[0, 0, 0]] + cols, 'f4'), np.array([[0, 0, 0]] + roofs, 'f4'), n

def landmarks(top, idx, cols, roofs):
    """far meshes of the landmarks, drawn from above"""
    m, a = read_gbin(P('public/data/stream/landmarks.gbin')); pos = a['pos'].reshape(-1, 3); col = a['col'].reshape(-1, 4)[:, :3].astype('f4') / 255; ix = a['idx']
    cols, roofs = list(cols), list(roofs)
    for l in m['list']:
        v0, vn, i0, ii = l['far']; c, s = math.cos(l['yaw']), math.sin(l['yaw']); v = pos[v0:v0 + vn]
        w = np.stack([v[:, 0] * c + v[:, 2] * s + l['pos'][0], v[:, 1] + l['pos'][1], -v[:, 0] * s + v[:, 2] * c + l['pos'][2]], 1); t = ix[i0:i0 + ii].reshape(-1, 3)
        if t.max(initial=0) >= vn: t = t - v0
        k = len(cols); cc = col[v0:v0 + vn].mean(0) ** 2.2 if vn else np.array([.5, .5, .5]); cols.append(cc); roofs.append(cc)
        for tri in w[t]:
            x0, z0 = np.floor(tri[:, [0, 2]].min(0) - [X0, Z0]).astype(int); x1, z1 = np.ceil(tri[:, [0, 2]].max(0) - [X0, Z0]).astype(int)
            x0, z0, x1, z1 = max(x0, 0), max(z0, 0), min(x1, W - 1), min(z1, H - 1)
            if x1 < x0 or z1 < z0: continue
            A, B, C = tri; den = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2])
            if abs(den) < 1e-4: continue
            zz, xx = np.mgrid[z0:z1 + 1, x0:x1 + 1]; px, pz = xx + .5 + X0, zz + .5 + Z0
            u = ((B[2] - C[2]) * (px - C[0]) + (C[0] - B[0]) * (pz - C[2])) / den; q = ((C[2] - A[2]) * (px - C[0]) + (A[0] - C[0]) * (pz - C[2])) / den; e = -.02
            ok = (u >= e) & (q >= e) & (1 - u - q >= e); y = (u * A[1] + q * B[1] + (1 - u - q) * C[1]).astype('f4')
            r = top[z0:z1 + 1, x0:x1 + 1]; hit = ok & (y > r); r[hit] = y[hit]; idx[z0:z1 + 1, x0:x1 + 1][hit] = k
    return np.array(cols, 'f4'), np.array(roofs, 'f4'), [l['footprint'] for l in m['list'] if l.get('footprint')]

SURF = {1: (.085, .083, .080), 2: (.115, .110, .103), 3: (.30, .29, .27), 4: (.33, .315, .29), 5: (.26, .235, .21), 6: (.33, .32, .30), 7: (.45, .32, .07), 8: (.075, .115, .032), 9: (.070, .115, .030), 10: (.28, .20, .16), 11: (.33, .30, .26),
        12: (.19, .14, .095), 13: (.36, .30, .21), 14: (.21, .20, .185), 15: (.27, .22, .165), 16: (.085, .11, .040), 17: (.12, .16, .13), 18: (.08, .11, .035), 19: (.065, .13, .035), 20: (.12, .20, .15), 21: (.28, .13, .09), 22: (.13, .125, .12),
        23: (.29, .27, .245), 24: (.10, .125, .045), 25: (.36, .28, .19), 26: (.12, .30, .33), 27: (.05, .08, .09), 28: (.20, .125, .07), 29: (.42, .33, .08), 30: (.31, .30, .28), 31: (.33, .315, .29), 32: (.030, .050, .055), 33: (.14, .09, .045), 34: (.27, .25, .22)}

def reduce(a, k, f): return f(a.reshape(a.shape[0] // k, k, a.shape[1] // k, k), axis=(1, 3))
def r565(c):
    c = np.sqrt(np.clip(c, 0, 1)); return (np.round(c[..., 0] * 31).astype('u2') << 11) | (np.round(c[..., 1] * 63).astype('u2') << 5) | np.round(c[..., 2] * 31).astype('u2')
def store(y): return np.clip(np.round((y - Y0) * YS), 1, 65535).astype('u2')

def trees(G):
    """top of the crowns (m above ground) and share of the 8 m cell they cover"""
    m, a = read_gbin(P('public/data/stream/props.gbin')); M = json.load(open(P('public/models/veg/manifest.json'))); L = M if isinstance(M, list) else M.get('models', M)
    by = {(x.get('id') or x.get('name') or '').split(':')[-1]: x for x in L} if isinstance(L, list) else {k.split(':')[-1]: v for k, v in L.items()}
    top = np.zeros((H // 2, W // 2), 'f4'); cov = np.zeros((H // 2, W // 2), 'f4'); n = 0 # 2 m
    for ti, t in enumerate(m['types']):
        v = by.get(t); vs = v and v.get('variants')
        if not vs or vs[0]['bounds'][1][1] < 3: continue
        k = np.where(a['type'] == ti)[0]
        for i in k:
            b = vs[a['var'][i] % len(vs)]['bounds']; s = a['scale'][i]; hh = b[1][1] * s; r = max(b[1][0] - b[0][0], b[1][2] - b[0][2]) * .46 * s; x, z = (a['x'][i] - X0) / 2, (a['z'][i] - Z0) / 2; q = r / 2
            x0, x1, z0, z1 = max(0, int(x - q)), min(W // 2, int(x + q) + 1), max(0, int(z - q)), min(H // 2, int(z + q) + 1)
            if x1 <= x0 or z1 <= z0: continue
            zz, xx = np.mgrid[z0:z1, x0:x1]; d = ((xx + .5 - x) ** 2 + (zz + .5 - z) ** 2) / max(q * q, .2); u = np.sqrt(np.clip(1 - d, 0, 1)); w = d < 1
            top[z0:z1, x0:x1][w] = np.maximum(top[z0:z1, x0:x1][w], (hh * (.62 + .38 * u))[w]); cov[z0:z1, x0:x1][w] = 1; n += 1
    return top, cov, n

def openness(S, g8):
    """cosine weighted share of the sky seen from street level, 16 directions up to 160 m"""
    h, w = S.shape; o = np.zeros((h // 2, w // 2), 'f4'); zz, xx = np.mgrid[0:h // 2, 0:w // 2]; y = g8 + 1.5
    for k in range(16):
        a = (k + .5) / 16 * 2 * math.pi; dx, dz = math.sin(a), math.cos(a); t = np.zeros_like(o); d = 4.
        while d < 160:
            i = np.clip((zz * 2 + 1 + dz * d / CELL).astype(int), 0, h - 1); j = np.clip((xx * 2 + 1 + dx * d / CELL).astype(int), 0, w - 1); t = np.maximum(t, (S[i, j] - y) / d); d *= 1.22
        o += 1 / (1 + t * t)  # cos² of the horizon
    return o / 16

def main():
    G = ground(); print('ground', G.min(), G.max()); top, idx, cols, roofs, n = buildings(G); print('buildings', n); cols, roofs, foot = landmarks(top, idx, cols, roofs)
    m = idx > 0; S = np.where(m, np.maximum(top, G), G)
    cov = reduce(m.astype('f4'), CELL, np.mean); th = reduce(np.where(m, S, 0), CELL, np.sum) / np.maximum(cov * CELL * CELL, 1); gh = reduce(np.where(m, 0, G), CELL, np.sum) / np.maximum((1 - cov) * CELL * CELL, 1)
    T4 = np.where(cov >= .5, th, np.where(cov < 1, gh, th)); print('cells with buildings', (cov >= .5).mean())
    # lowest solid height in 8 m: nothing in this column can be seen through. Tunnels and landmark interiors are left open
    occ = reduce(S, 8, np.min) - .35; g8 = reduce(G, 8, np.mean); void = np.zeros(occ.shape, bool)
    for w in pickle.load(open(P('geo/build/ground/way_profiles.pkl'), 'rb')).values():
        for r in w:
            if r['kind'] == 2: q = ((r['pts'] - [X0, Z0]) / 8).astype(int); q = q[(q[:, 0] >= 0) & (q[:, 1] >= 0) & (q[:, 0] < W // 8) & (q[:, 1] < H // 8)]; void[q[:, 1], q[:, 0]] = True
    void = nd.binary_dilation(void, iterations=2)
    for l in json.load(open(P('public/data/landmarks.json')))['landmarks']:
        for c in l.get('groundCut') or []:
            if c.get('mode') == 'flat': continue
            p = (np.array(c['poly']) - [X0, Z0]) / 8; a, b = np.floor(p.min(0)).astype(int) - 1, np.ceil(p.max(0)).astype(int) + 1; void[max(0, a[1]):b[1], max(0, a[0]):b[0]] = True
    occ8 = store(occ); occ8[void] = 0
    # colours at 8 m: what lies on top, what the walls look like
    ms, sa = read_gbin(P('public/data/stream/surf.gbin')); sf = sa['s'].reshape(ms['nz'], ms['nx']); lut = np.full((256, 3), .28, 'f4')
    for k, v in SURF.items(): lut[k] = v
    gc = np.stack([reduce(lut[sf][..., c], 4, np.mean) for c in range(3)], -1); c8 = reduce(m.astype('f4'), 8, np.mean)
    rc = np.stack([reduce(np.where(m, roofs[idx][..., c], 0), 8, np.sum) for c in range(3)], -1) / np.maximum(c8 * 64, 1)[..., None]; ct = gc * (1 - c8[..., None]) + rc * c8[..., None]
    wc = np.stack([reduce(np.where(m, cols[idx][..., c], 0), 8, np.sum) for c in range(3)], -1); wn = c8 * 64
    # cells without a wall of their own take the mean of their neighbourhood
    for _ in range(3): bl = [nd.uniform_filter(wc[..., c], 3) for c in range(3)]; bn = nd.uniform_filter(wn, 3); e = wn < 4; wc[e] = np.stack(bl, -1)[e]; wn[e] = bn[e]
    cw = np.where(wn[..., None] > .5, wc / np.maximum(wn, .5)[..., None], np.array([.33, .30, .26]))
    tt, tc, nt = trees(G); print('trees', nt); t8 = reduce(tt, 4, np.max); d8 = reduce(tc, 4, np.mean); can = np.stack([np.clip(np.round(t8 * 4), 0, 255), np.clip(np.round(d8 * 255), 0, 255)], -1).astype('u1'); can[can[..., 1] < 20] = 0
    op = openness(T4, g8); inside = c8 > .6; j = nd.distance_transform_edt(inside, return_distances=False, return_indices=True); op = op[j[0], j[1]]; op = nd.gaussian_filter(op, .7)
    print('openness street median', float(np.median(op[~inside & (g8 > 40)])))
    out = P('public/data/city_height.gbin')
    size = write_gbin(out, dict(v=1, x0=X0, z0=Z0, cell=CELL, nx=W // 4, nz=H // 4, cnx=W // 8, cnz=H // 8, yScale=YS, y0=Y0), dict(top=store(T4), occ=occ8, ctop=r565(ct), cwall=r565(cw), ground=store(g8), canopy=can, open=np.clip(np.round(op * 255 / 5) * 5, 0, 255).astype('u1')), gz=True)
    print(out, size / 1e6, 'MB')
    if '--png' in sys.argv:
        from PIL import Image
        a = np.clip((T4 - 55) / 90, 0, 1); b = np.kron(op, np.ones((2, 2))); c = np.kron(np.sqrt(ct), np.ones((2, 2, 1))); im = np.concatenate([np.stack([a] * 3, -1), np.stack([b] * 3, -1), c, np.kron(np.sqrt(cw), np.ones((2, 2, 1)))], 0)
        Image.fromarray((np.clip(im, 0, 1) * 255).astype('u1')).save(sys.argv[sys.argv.index('--png') + 1])
main()
