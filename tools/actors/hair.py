"""Hair of the two leads: calmer cards, softer hairline. Works on the textures they already have, no outside pictures.
Cards: every lock had its own brightness, so where one ends on another it looked like a plate; all of them move towards the tone of the hair painted
on the scalp and keep their strands. The straight roots of the locks over the forehead become uneven strands. Loose hairs that were as thick as string get thinner.
Head: short fine hairs across the hard edge between the painted hair and the skin.
Only changed 4x4 blocks are encoded again; the old ones go to an undo file (to undo everything: this tool first, then eyes.py).
  tools/.venv/bin/python tools/actors/hair.py [names … = maca teo] [--out DIR = public/tex/chars] [--undo DIR] [--restore]"""
import os, argparse, numpy as np, cv2, etcpak, texture2ddecoder as td
from eyes import ROOT, lin, srgb, sm, down, lum, read_gbin, write_gbin
VERSION = 1; FACE = 54  # first joint of the face: lashes hang on those
def decode(A, m): S = m['maps']['albedo']['width']; return np.frombuffer(td.decode_bc7(A['albedo.0'].tobytes(), S, S), np.uint8).reshape(S, S, 4)[..., [2, 1, 0, 3]] / np.float32(255)
def level(A, m, k): S = m['maps']['albedo']['width'] >> k; return np.frombuffer(td.decode_bc7(A[f'albedo.{k}'].tobytes(), S, S), np.uint8).reshape(S, S, 4)[..., 3] / np.float32(255)
def encode(A, m, f, d, cut=None, key='albedo'):
    """f: linear rgb + alpha (orm: as it is), d: changed texels; cut: alpha threshold whose coverage every level keeps"""
    keep = {}; tot = 0; base = None
    if cut: base = [(level(A, m, k) > cut).mean() for k in range(m['maps']['albedo']['mips']) if m['maps']['albedo']['width'] >> k >= 4]; new0 = (f[..., 3] > cut).mean()
    for k in range(m['maps'][key]['mips']):
        s = f.shape[0]
        if s < 4: break
        al = f[..., 3]
        if cut and k and base[0] > 0:
            want = min(1., new0 * base[k] / base[0]); lo, hi = .3, 4.
            for _ in range(14): g = (lo + hi) / 2; lo, hi = (g, hi) if (np.clip(al * g, 0, 1) > cut).mean() < want else (lo, g)
            al = np.clip(al * g, 0, 1)
        bw = s // 4; ys, xs = np.nonzero(d.reshape(bw, 4, bw, 4).any((1, 3))); i = ys * bw + xs; E = A[f'{key}.{k}'].reshape(-1, 16)
        if len(i):
            px = np.concatenate([np.clip((srgb(f[..., :3]) if key == 'albedo' else f[..., :3]) * 255 + .5, 0, 255), np.clip(al[..., None] * 255 + .5, 0, 255)], 2).astype(np.uint8).reshape(bw, 4, bw, 4, 4).transpose(0, 2, 1, 3, 4)[ys, xs]; strip = px.transpose(1, 0, 2, 3).reshape(4, -1, 4)
            keep[f'{key}.{k}.i'] = i.astype(np.int32); keep[f'{key}.{k}.b'] = E[i].copy(); E[i] = np.frombuffer(etcpak.compress_bc7(np.ascontiguousarray(strip).tobytes(), strip.shape[1], 4), np.uint8).reshape(-1, 16); tot += len(i)
        f = down(f); d = d[0::2, 0::2] | d[1::2, 0::2] | d[0::2, 1::2] | d[1::2, 1::2]
    return keep, tot

def islands(name, S):
    """cards of hair in the texture: their area, the lashes, and how far forward every triangle lies (m)"""
    m, A = read_gbin(os.path.join(ROOT, 'public/chars', name + '.gmdl')); mi = next(i for i, x in enumerate(m['materials']) if 'hair' in x['name']); area = np.zeros((S, S), np.uint8); lash = area.copy(); at = np.full((S, S), -9., np.float32)
    for p in m['models'][0]['lods'][0]['prims']:
        if p['mat'] != mi: continue
        s = slice(p['baseVertex'], p['baseVertex'] + p['vertexCount']); uv = A['uv'].reshape(-1, 2)[s] * S; f = np.where(A['jnt'].reshape(-1, 4)[s] >= FACE, A['wgt'].reshape(-1, 4)[s], 0).sum(1) > 40; o = p.get('firstIndex', p.get('indexOffset', p.get('baseIndex', 0))); I = A['idx'][o:o + p['indexCount']].astype(int).reshape(-1, 3)
        if I.max() >= p['vertexCount']: I = I - p['baseVertex']
        _, w = np.unique(np.round(uv * 4).astype(int), axis=0, return_inverse=True); w = w.reshape(-1); seen = set()
        for t in I:
            k = tuple(sorted(w[t]))
            if k in seen: continue
            seen.add(k); cv2.fillConvexPoly(lash if f[t].any() else area, np.round((uv[t] - .5) * 16).astype(np.int32), 1, cv2.LINE_8, 4)
            if not f[t].any(): cv2.fillConvexPoly(at, np.round((uv[t] - .5) * 16).astype(np.int32), float(A['pos'].reshape(-1, 3)[s][t][:, 2].mean()), cv2.LINE_8, 4)
    return area > 0, cv2.dilate(lash, np.ones((9, 9))) > 0, at

def cards(name, a, scalp):
    S = a.shape[0]; area, lash, at = islands(name, S); al = a[..., 3]; solid = (al > .4) & ~lash
    n, lab, st, _ = cv2.connectedComponentsWithStats((cv2.dilate(area.astype(np.uint8), np.ones((3, 3))) > 0).astype(np.uint8)); ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)); core = cv2.morphologyEx(solid.astype(np.uint8), cv2.MORPH_OPEN, ker) > 0
    ok = np.zeros(n, bool)
    for i in range(1, n): q = lab == i; ok[i] = core[q].sum() > .25 * max(1, solid[q].sum())  # rings, straps and lashes are thin all over: not touched
    on = ok[lab] & ~lash; hair = solid & on
    # tone: the wide differences go, the strands stay
    l = np.log(np.maximum(lin(a[..., :3]), 1e-4)); w = hair.astype(np.float32); g = lambda x, s: cv2.GaussianBlur(x, (0, 0), s); sg = 20 * S / 1024; wide = g(l * w[..., None], sg) / np.maximum(g(w, sg), 1e-3)[..., None]; goal = .5 * np.median(l[hair], 0) + .5 * np.log(np.maximum(scalp, 1e-4))
    near = sm(.02, .2, g(w, sg)) * on; o = np.exp(l + (goal - wide) * (.72 * near)[..., None])
    na = al.copy(); u = S / 1024
    # locks over the forehead stand clear of the head: their root was a straight cut with a bright edge. It ends in uneven strands now, darker towards the skin
    fringe = np.zeros((S, S), bool)
    for i in range(1, n):
        q = (lab == i) & area
        if ok[i] and q.any() and np.median(at[q]) > .06: fringe |= q
    if fringe.any():
        rng = np.random.default_rng(sum(map(ord, name))); dist = cv2.distanceTransform(fringe.astype(np.uint8), cv2.DIST_L2, 5); z = [g(rng.normal(0, 1, (S, S)).astype(np.float32), v * u) for v in (1.3, 5)]; deep = (1 + 15 * sm(-1.2, 2., .7 * z[0] / z[0].std() + .6 * z[1] / z[1].std())) * u; zone = cv2.dilate(fringe.astype(np.uint8), np.ones((9, 9))) > 0
        na = np.where(zone, na * sm(deep - 1.2 * u, deep + 1.2 * u, dist), na); o = np.where((zone & hair)[..., None], o * (.55 + .45 * sm(3 * u, 34 * u, dist))[..., None], o)
    # loose hairs
    Q = 4; big = cv2.resize(al, None, fx=Q, fy=Q, interpolation=cv2.INTER_CUBIC); inside = (big > .4).astype(np.uint8); di = cv2.distanceTransform(inside, cv2.DIST_L2, 5) / Q; loose = cv2.resize((hair & ~(cv2.dilate(core.astype(np.uint8), np.ones((5, 5))) > 0)).astype(np.uint8), None, fx=Q, fy=Q, interpolation=cv2.INTER_NEAREST) > 0
    mx = cv2.dilate(np.where(loose, di, 0).astype(np.float32), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(9 * u) * Q | 1,) * 2)); shave = cv2.GaussianBlur(np.clip(mx - .95 * u, 0, 2.2 * u), (0, 0), 1.5 * Q * u) * .42; thin = cv2.resize(sm(-.3, .3, di - shave).astype(np.float32), (S, S), interpolation=cv2.INTER_AREA); lo = cv2.resize(loose.astype(np.float32), (S, S), interpolation=cv2.INTER_AREA) > 0
    na = np.where(lo & hair, np.minimum(na, thin), na); out = np.concatenate([o, na[..., None]], 2).astype(np.float32); d = (np.abs(srgb(o) - a[..., :3]).max(-1) > .003) & (cv2.dilate(solid.astype(np.uint8), np.ones((5, 5))) > 0) | (np.abs(na - al) > .004)
    return out, d, f'cards {int(ok.sum())} of {n - 1}, tone spread {np.std(lum(np.exp(wide[hair]))) / np.mean(lum(np.exp(wide[hair]))):.2f} -> {(lambda z: np.std(z) / np.mean(z))(lum(np.exp((g(np.log(o) * w[..., None], sg) / np.maximum(g(w, sg), 1e-3)[..., None])[hair]))):.2f}, forehead {fringe.mean() * 100:.1f} %, cover {(al[on] > .4).mean():.3f} -> {(na[on] > .4).mean():.3f}'

def hairline(name, a, reg):
    """reg: painted hair in the head texture"""
    S = a.shape[0]; u = S / 2048; rng = np.random.default_rng(sum(map(ord, name)) + 3); l = lin(a[..., :3]); r = cv2.GaussianBlur(reg.astype(np.float32), (0, 0), 5 * u); gx, gy = cv2.Sobel(r, cv2.CV_32F, 1, 0), cv2.Sobel(r, cv2.CV_32F, 0, 1)
    L = cv2.GaussianBlur(lum(l), (0, 0), 1.2 * u); X, Y = cv2.Sobel(L, cv2.CV_32F, 1, 0), cv2.Sobel(L, cv2.CV_32F, 0, 1); b = lambda q: cv2.GaussianBlur(q * reg, (0, 0), 9 * u); an = .5 * np.arctan2(2 * b(X * Y), b(X * X) - b(Y * Y)) + np.pi / 2  # the way the painted strands lie
    e = reg & ~(cv2.erode(reg.astype(np.uint8), np.ones((3, 3))) > 0); ys, xs = np.nonzero(e); ok = (ys < .235 * S) & (xs > .13 * S) & (xs < .37 * S) | (ys < .235 * S) & (xs > .13 * S) & (xs < .87 * S) & (ys > .02 * S); ys, xs = ys[ok], xs[ok]
    if not len(ys): return a, np.zeros((S, S), bool), 'no hairline'
    dark = np.median(l[reg & (L < np.percentile(L[reg], 45))], 0); Q = 4; y0, y1 = max(0, ys.min() - 60), min(S, ys.max() + 60); v = np.zeros(((y1 - y0) * Q, S * Q), np.uint8); n = int(len(ys) * 1.1)
    for i in rng.integers(0, len(ys), n):
        x, y = float(xs[i]), float(ys[i]); g = np.array([gx[ys[i], xs[i]], gy[ys[i], xs[i]]]); q = np.hypot(*g)
        if q < 1e-4: continue
        g /= q; t = np.array([np.cos(an[ys[i], xs[i]]), np.sin(an[ys[i], xs[i]])]); t = t if t @ g > 0 else -t; h = g * .55 + t * .6; h /= np.hypot(*h); th = np.arctan2(h[1], h[0]) + rng.normal(0, .22); out = abs(rng.normal(0, 8.5)) * u; p = np.array([x, y]) - g * out; k = rng.normal(0, .03); P = []; ln = (out + rng.uniform(8, 20) * u)
        for s in np.arange(0, ln, 1.5 * u): P.append(((p[0] + .5) * Q, (p[1] + .5 - y0) * Q)); p = p + np.array([np.cos(th), np.sin(th)]) * 1.5 * u; th += k
        if len(P) < 3: continue
        z = np.round(np.array(P) * 16).astype(np.int32); c = rng.uniform(90, 215)
        for j in range(len(z) - 1): cv2.line(v, tuple(map(int, z[j])), tuple(map(int, z[j + 1])), float(c * min(1, (j + 1) / (len(z) * .35))), 1 + int(rng.random() < .8) * 2 + (j > len(z) * .5), cv2.LINE_AA, 4)
    m = np.zeros((S, S), np.float32); m[y0:y1] = cv2.resize(v, (S, y1 - y0), interpolation=cv2.INTER_AREA) / 255.; m *= 1 - .7 * cv2.GaussianBlur((cv2.erode(reg.astype(np.uint8), np.ones((int(9 * u) | 1,) * 2))).astype(np.float32), (0, 0), 3 * u)
    o = a.copy(); o[..., :3] = l * (1 - m[..., None]) + np.minimum(dark, l) * m[..., None]; return o, m > .012, f'hairs {n}'

def skin_mask(a, orm, reg):
    """skin along the hairline was marked as hair: a light hair colour of the character creator made a glowing rim of it"""
    S, T = a.shape[0], orm.shape[0]; l = cv2.resize(lum(lin(a[..., :3])), (T, T), interpolation=cv2.INTER_AREA); r = cv2.resize(reg.astype(np.uint8), (T, T), interpolation=cv2.INTER_NEAREST) > 0; h = np.median(l[r]); sk = np.median(l[~r & (orm[..., 3] < 20)]); edge = cv2.distanceTransform(r.astype(np.uint8), cv2.DIST_L2, 5) < 26 * T / 1024
    y = np.arange(T)[:, None] < .45 * T; w = r & edge & y & (l > np.sqrt(h * sk) * .8); f = orm[..., [2, 1, 0, 3]] / np.float32(255); f[..., 3][w] = 0
    # the shader makes hair matt and half shaded; what is skin from now on has to bring that along. Next to it the painted fine hairs do the same, fading out
    k = np.maximum(w, cv2.GaussianBlur((r | w).astype(np.float32), (0, 0), 5 * T / 1024) * 1.1 * (~r)).clip(0, 1) * y; f[..., 1] = f[..., 1] * (1 - k) + np.maximum(f[..., 1], .82) * k; f[..., 0] *= 1 - .45 * k
    # skin of the face: less oily, the lips stay as they are
    X, Y = np.meshgrid(np.arange(T) / T, np.arange(T) / T); lips = np.exp(-(((X - .5) / .055) ** 2 + ((Y - .407) / .028) ** 2) ** 2); face = (f[..., 3] < .08) & (Y < .56) & ~w; f[..., 1] = np.where(face, np.minimum(.86, f[..., 1] + .10 * (1 - lips) * (1 - k)), f[..., 1]); inner = (X < .235) & (Y > .62) & (np.hypot(X - .2625, Y - .932) > .062); f[..., 0] = np.where(inner, f[..., 0] * .3, f[..., 0]); return f, w | face | inner  # teeth, gums and tongue: in the shade of the mouth, they mirrored the sky

def one(name, out, undo, restore):
    r = []
    for part in ('hair', 'head'):
        A = None
        for d in (out, os.path.join(ROOT, 'public/tex/chars')):
            f = os.path.join(d, f'{name}_{part}.gtex')
            if os.path.exists(f): m, A = read_gbin(f); break
        A = {k: v.copy() for k, v in A.items()}; uf = os.path.join(undo, f'{name}_{part}line.npz'); dst = os.path.join(out, f'{name}_{part}.gtex')
        def save(): os.makedirs(out, exist_ok=True); write_gbin(dst + '.tmp', m, A); os.replace(dst + '.tmp', dst)
        if restore:
            if not os.path.exists(uf): r.append('nothing to undo'); continue
            z = np.load(uf)
            for k in z.files:
                if k.endswith('.i'): A[k[:-2]].reshape(-1, 16)[z[k]] = z[k[:-2] + '.b']
            m.pop('strands', None); save(); r.append('restored'); continue
        if m.get('strands') == VERSION: r.append('already done'); continue
        a = decode(A, m)
        hm, hA = read_gbin(os.path.join(ROOT, 'public/tex/chars', name + '_head.gtex')); q = hm['maps']['orm']; T = q['width']; orm = np.frombuffer(td.decode_bc7(hA['orm.0'].tobytes(), T, T), np.uint8).reshape(T, T, 4); ha = decode(hA, hm); H = ha.shape[0]; reg = cv2.resize(((orm[..., 3] > 205) & (orm[..., 3] < 240)).astype(np.uint8), (H, H), interpolation=cv2.INTER_NEAREST) > 0
        if part == 'hair':
            box = np.zeros_like(reg); box[int(.06 * H):int(.2 * H), int(.08 * H):int(.92 * H)] = 1; scalp = np.exp(np.log(np.maximum(lin(ha[..., :3][reg & box]), 1e-4)).mean(0)); f, d, t = cards(name, a, scalp); keep, n = encode(A, m, f, d, .4)
        else:
            f, d, t = hairline(name, a, reg); keep, n = encode(A, m, f if d.any() else np.concatenate([lin(a[..., :3]), a[..., 3:]], 2), d); f, d = skin_mask(a, orm, reg); k2, n2 = encode(A, m, f, d, None, 'orm'); keep.update(k2); n += n2; t += f', skin made less oily, {int(((orm[..., 3] > 205) & (f[..., 3] == 0)).sum())} texels no longer marked as hair'
        os.makedirs(undo, exist_ok=True)
        if not os.path.exists(uf): np.savez_compressed(uf, **keep)
        m['strands'] = VERSION; save(); r.append(f'{t}, blocks {n}')
    return f'{name}: ' + ' | '.join(r)

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('names', nargs='*', default=['maca', 'teo']); p.add_argument('--out', default=os.path.join(ROOT, 'public/tex/chars')); p.add_argument('--undo', default=os.path.join(ROOT, 'assets_src/chars/build/eyes_undo')); p.add_argument('--restore', action='store_true'); o = p.parse_args()
    for x in o.names: print(one(x, o.out, o.undo, o.restore), flush=True)
