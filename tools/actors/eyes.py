"""Better eyes for the people, painted into the head textures they already have. No outside pictures.
The photographed eye of the avatars carries its own window, lash and lamp reflections (they turned with the eyeball) and patches where an
older pass had removed some of them. This draws a clean eyeball instead: iris fibres in the person's own iris colour, limbal ring, pupil, sclera
with a few fine vessels; reflections come from the renderer, but for one small light. It also gives the band of the upper lid that unfolds when the
eye closes the colour of the lid (it was one texel of crease shadow, stretched over the whole lid).
Only the 4x4 blocks that change are encoded again, everything else of the file stays bit for bit; the old blocks go to an undo file.
  tools/.venv/bin/python tools/actors/eyes.py [names … | --all] [--out DIR = public/tex/chars] [--undo DIR] [--restore] [--part i/n]"""
import sys, os, json, argparse, numpy as np, cv2, etcpak, texture2ddecoder as td
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); sys.path.insert(0, os.path.join(ROOT, 'tools/common')); from gbin import read_gbin, write_gbin
C = (.2625, .932); R_IRIS = .0176; R_PUPIL = .0068; R_BALL = .0535; LIDS = 61; VERSION = 1
W3 = np.array([.2126, .7152, .0722], np.float32)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)
def srgb(l): return np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055)
def lum(c): return c @ W3
def ring(r, n, seed, k=1):
    """noise around the circle: n random values on the ring, periodic"""
    v = np.random.default_rng(seed).normal(0, 1, n * k).astype(np.float32); x = (r / (2 * np.pi) % 1) * len(v); i = x.astype(int) % len(v); f = x - np.floor(x); f = f * f * (3 - 2 * f); return v[i] * (1 - f) + v[(i + 1) % len(v)] * f

def has_eye(a):
    """heads under a helmet or with another layout keep something else at this place: a dark pupil in a bright ball, or hands off"""
    S = a.shape[0]; y, x = np.mgrid[0:S, 0:S]; r = np.hypot(x - C[0] * S + .5, y - C[1] * S + .5) / S; l = lum(a); ball = np.median(l[(r > .021) & (r < .034)]); return ball > .10 and np.median(l[r < .004]) < .3 * ball and l[(r > .0095) & (r < .0150)].mean() < .75 * ball

def eyeball(a, seed):
    """a: linear rgb of the whole head texture → the same with a new eye, and the iris colour that was found"""
    S = a.shape[0]; h = int(np.ceil(R_BALL * S * 1.12)); cx, cy = C[0] * S - .5, C[1] * S - .5; x0, y0 = int(cx) - h, int(cy) - h; Q = 4  # painted four times finer
    g = (np.arange(2 * h * Q) + .5) / Q - .5; X, Y = np.meshgrid(g + x0 - cx, g + y0 - cy); r = np.hypot(X, Y) / S; t = np.arctan2(Y, X)
    old = a[y0:y0 + 2 * h, x0:x0 + 2 * h]; rr = np.hypot(*np.meshgrid(np.arange(2 * h) + x0 - cx, np.arange(2 * h) + y0 - cy)) / S
    q = old[(rr > .0095) & (rr < .0150)]; l = lum(q); col = np.median(q[(l > np.percentile(l, 25)) & (l < np.percentile(l, 75))], 0)  # the person's own iris, without its highlights
    wl = np.clip(float(np.percentile(lum(old[(rr > .021) & (rr < .034)]), 80)), .34, .60) * .98
    # iris: fibres that run outwards, a paler frill round the pupil, darker rim, a little light gathered at the bottom
    u = np.clip((r - R_PUPIL) / (R_IRIS - R_PUPIL), 0, 1); wob = t + .05 * np.sin(u * 7 + ring(t, 9, seed + 5) * 2)
    f = .50 * ring(wob, 46, seed) + .36 * ring(wob + u * .10, 90, seed + 1) + .26 * ring(wob - u * .07, 170, seed + 2); frill = .30 + .05 * ring(t, 24, seed + 3); inner = 1 - sm(frill - .06, frill + .10, u)
    k = np.exp(.46 * f * sm(0, .15, u) * (1 - .4 * inner)) * (1 + .38 * inner) * (1.10 - .62 * sm(.50, 1., u)) * (1 + .20 * sm(-.2, 1., np.sin(t)) * sm(.15, .6, u))
    iris = .90 * col * k[..., None] * (1 + inner[..., None] * np.array([.14, .03, -.10], np.float32)); crypt = sm(1.15, 1.9, ring(t, 30, seed + 7)) * np.exp(-((u - frill - .18) / .10) ** 2); iris = iris * (1 - .38 * crypt[..., None])
    # sclera: never pure white, warmer and redder towards the corners; the vessels come from there
    e = np.clip((r - R_IRIS) / (R_BALL - R_IRIS), 0, 1); side = np.abs(np.cos(t)); w = np.array([1.0, .945, .885], np.float32) * wl; red = np.array([1.0, .66, .57], np.float32) * wl * .80; m = (sm(.06, .72, e) * (.50 + .42 * side))[..., None]; ball = w * (1 - m) + red * m
    v = np.zeros(r.shape, np.float32); rg = np.random.default_rng(seed + 11); ox, oy = (cx - x0) * Q, (cy - y0) * Q
    for i in range(44):
        an = rg.choice([0, np.pi]) + rg.normal(0, .62) if i < 34 else rg.uniform(0, 6.283); rad = R_BALL * S * Q * rg.uniform(.80, 1.); end = R_IRIS * S * Q * rg.uniform(1.45, 2.3); p = []; da = 0
        while rad > end: p.append((ox + np.cos(an) * rad, oy + np.sin(an) * rad)); da = da * .8 + rg.normal(0, .014); an += da; rad -= S * Q * .0011
        if len(p) > 3: z = np.zeros_like(v); cv2.polylines(z, [np.round(np.array(p) * 16).astype(np.int32)], False, 1., max(1, S // 1024), cv2.LINE_AA, 4); v = np.maximum(v, z * rg.uniform(.2, .7))
    v = cv2.GaussianBlur(v, (0, 0), .35 * Q) * sm(.10, .5, e); ball = ball * (1 - v[..., None] * np.array([.10, .42, .44], np.float32))
    edge = sm(R_IRIS * .955, R_IRIS * 1.075, r)[..., None]; o = iris * (1 - edge) + ball * edge; limb = np.exp(-((r - R_IRIS * .985) / (R_IRIS * .085)) ** 2); o = o * (1 - .62 * limb[..., None]); o = o * sm(R_PUPIL * .86, R_PUPIL * 1.10, r)[..., None] + .0035
    glint = np.exp(-(((X / S + .0060) ** 2 + (Y / S + .0070) ** 2) / .0021 ** 2) ** 2); o = o + (.60 - o) * (.85 * glint)[..., None]  # one small light in both eyes, as in any portrait; the sun is seldom where it would be seen in them
    o = cv2.resize(o.astype(np.float32), (2 * h, 2 * h), interpolation=cv2.INTER_AREA); al = (1 - sm(R_BALL * .80, R_BALL * .97, rr))[..., None]; b = a.copy(); b[y0:y0 + 2 * h, x0:x0 + 2 * h] = old * (1 - al) + o * al; return b, col

def lidband(a, name, over=57.):
    """texels of the triangles that grow when the eye shuts → colour of the lid"""
    m, A = read_gbin(os.path.join(ROOT, 'public/chars', name + '.gmdl')); mi = next((i for i, x in enumerate(m['materials']) if 'head' in x['name']), None)
    if mi is None: return a, 0
    S = a.shape[0]; sk = json.load(open(os.path.join(ROOT, 'public/chars/skeleton.json'))); ib = np.array(sk['classes'][m['models'][0]['meta']['class']]['invBind'], np.float32).reshape(-1, 3, 4)[LIDS]; c = -ib[:, :3].T @ ib[:, 3]; w = np.zeros((S, S), np.float32); px = []
    for p in m['models'][0]['lods'][0]['prims']:
        if p['mat'] != mi: continue
        s = slice(p['baseVertex'], p['baseVertex'] + p['vertexCount']); P = A['pos'].reshape(-1, 3)[s].astype(np.float32); uv = A['uv'].reshape(-1, 2)[s]; g = np.where(A['jnt'].reshape(-1, 4)[s] == LIDS, A['wgt'].reshape(-1, 4)[s], 0).sum(1) / 255.; I = A['idx'][p['firstIndex']:p['firstIndex'] + p['indexCount']].reshape(-1, 3).astype(int)
        if not (g > .3).any(): continue
        an = np.radians(over); D = P - c; q = np.stack([D[:, 0], D[:, 1] * np.cos(an) - D[:, 2] * np.sin(an), D[:, 1] * np.sin(an) + D[:, 2] * np.cos(an)], 1) + c; q = P + (q - P) * g[:, None]
        def area(V): return np.linalg.norm(np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]]), axis=1)
        k = area(q) / np.maximum(area(P), 1e-10); gm = g[I].mean(1); socket = P[I][:, :, 2].min(1) < np.percentile(P[g > .3][:, 2], 12) - .002
        for t in np.nonzero((gm > .04) & (k > 1.5) & ~socket)[0]: cv2.fillConvexPoly(w, np.round((uv[I[t]] * S - .5) * 16).astype(np.int32), float(sm(1.5, 3., k[t])), cv2.LINE_8, 4)
        ref = np.nonzero((g > .004) & (g < .10) & (P[:, 1] > np.median(P[g > .3][:, 1])))[0]; px.append(a[np.clip((uv[ref, 1] * S).astype(int) - S // 512, 0, S - 1), np.clip((uv[ref, 0] * S).astype(int), 0, S - 1)])
    if w.max() <= 0 or not px or not len(px[0]): return a, 0
    px = np.concatenate(px); l = lum(px); tone = np.median(px[l >= np.percentile(l, 45)], 0) * np.array([.90, .85, .83], np.float32); f = cv2.GaussianBlur(w, (0, 0), .55 * S / 1024) * .86
    f = f * sm(.0, .25, 1 - lum(a) / max(float(lum(tone)), 1e-3)); return a * (1 - f[..., None]) + tone * f[..., None], int((f > .3).sum())

def down(f): return (f[0::2, 0::2] + f[1::2, 0::2] + f[0::2, 1::2] + f[1::2, 1::2]) * .25
def one(name, out, undo, restore):
    src = os.path.join(ROOT, 'public/tex/chars', name + '_head.gtex'); src = os.path.join(out, name + '_head.gtex') if restore else src; m, A = read_gbin(src); A = {k: v.copy() for k, v in A.items()}; uf = os.path.join(undo, name + '_head.npz'); dst = os.path.join(out, name + '_head.gtex')
    def save(): os.makedirs(out, exist_ok=True); write_gbin(dst + '.tmp', m, A); os.replace(dst + '.tmp', dst)
    if restore:
        if not os.path.exists(uf): return f'{name}: nothing to undo'
        z = np.load(uf)
        for k in z.files:
            if k.endswith('.i'): A[k[:-2]].reshape(-1, 16)[z[k]] = z[k[:-2] + '.b']
        m.pop('eyes', None); save(); return f'{name}: restored'
    if m.get('eyes') == VERSION: return f'{name}: already done'
    q = m['maps']['albedo']; assert 'bc7' in q['format']; S = q['width']; rgba = np.frombuffer(td.decode_bc7(A['albedo.0'].tobytes(), S, S), np.uint8).reshape(S, S, 4)[..., [2, 1, 0, 3]]; a = lin(rgba[..., :3] / 255.)
    if not has_eye(a): return f'{name}: no eye at its usual place, left alone'
    b, col = eyeball(a, sum(map(ord, name)) * 131); b, n = lidband(b, name); d = np.abs(b - a).max(-1) > 1e-4; keep = {}; tot = 0; f = np.concatenate([b, rgba[..., 3:4] / 255.], 2).astype(np.float32)
    for k in range(q['mips']):
        s = f.shape[0]; bw = s // 4; ys, xs = np.nonzero(d.reshape(bw, 4, bw, 4).any((1, 3))); i = ys * bw + xs; E = A[f'albedo.{k}'].reshape(-1, 16)
        if len(i):
            px = np.concatenate([np.clip(srgb(f[..., :3]) * 255 + .5, 0, 255), np.clip(f[..., 3:4] * 255 + .5, 0, 255)], 2).astype(np.uint8).reshape(bw, 4, bw, 4, 4).transpose(0, 2, 1, 3, 4)[ys, xs]; strip = px.transpose(1, 0, 2, 3).reshape(4, -1, 4)
            keep[f'albedo.{k}.i'] = i.astype(np.int32); keep[f'albedo.{k}.b'] = E[i].copy(); E[i] = np.frombuffer(etcpak.compress_bc7(np.ascontiguousarray(strip).tobytes(), strip.shape[1], 4), np.uint8).reshape(-1, 16); tot += len(i)
        if s <= 4: break
        f = down(f); d = d[0::2, 0::2] | d[1::2, 0::2] | d[0::2, 1::2] | d[1::2, 1::2]
    os.makedirs(undo, exist_ok=True)
    if not os.path.exists(uf): np.savez_compressed(uf, **keep)
    m['eyes'] = VERSION; save(); return f'{name}: {S}px, iris {np.round(col, 3).tolist()}, lid texels {n}, blocks {tot} of {sum(v.size // 16 for k, v in A.items() if k[:6] == "albedo")}'

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('names', nargs='*'); p.add_argument('--all', action='store_true'); p.add_argument('--out', default=os.path.join(ROOT, 'public/tex/chars')); p.add_argument('--undo', default=os.path.join(ROOT, 'assets_src/chars/build/eyes_undo')); p.add_argument('--restore', action='store_true'); p.add_argument('--part', default='0/1'); o = p.parse_args(); cv2.setNumThreads(1)
    man = json.load(open(os.path.join(ROOT, 'public/chars/manifest.json'))); L = [a['name'] for a in man['avatars'] if a['years'] >= 18 and os.path.exists(os.path.join(ROOT, 'public/tex/chars', a['name'] + '_head.gtex'))] if o.all else o.names or ['maca', 'teo']; i, n = map(int, o.part.split('/'))
    for x in L[i::n]: print(one(x, o.out, o.undo, o.restore), flush=True)
