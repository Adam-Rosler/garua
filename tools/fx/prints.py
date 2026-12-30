"""Decal textures that belong to moving things: a footprint, a dog's paw and a tyre track in sand (real relief, not a dark drawing), a burst of spray paint and a patch of suds.
   → public/tex/fx/{print_sand,track,paint_spray,paw_sand,froth}.gtex + public/tex/fx/decals.json (records like public/tex/decals/manifest.json; ids are given at load time)
   tools/.venv/bin/python tools/fx/prints.py [--preview dir]"""
import os, sys, json, argparse, numpy as np, cv2, etcpak
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '../..')); sys.path.insert(0, os.path.join(HERE, '../common')); from gbin import write_gbin
N = 512; OUT = os.path.join(ROOT, 'public/tex/fx')
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(seed, w, h, lo, hi, p=1.0):
    """periodic noise on a w × h metre tile with wavelengths lo … hi metres, unit variance"""
    r = np.random.default_rng(seed).standard_normal((N, N)); f = np.fft.fft2(r); fy = np.fft.fftfreq(N, h / N)[:, None]; fx = np.fft.fftfreq(N, w / N)[None]; k = np.sqrt(fx * fx + fy * fy) + 1e-6
    m = np.where((k > 1 / hi) & (k < 1 / lo), k ** -p, 0) * np.exp(-(k * lo) ** 2 * .5); n = np.fft.ifft2(f * m).real; return (n / n.std()).astype(np.float32)
def grid(w, h): y, x = np.mgrid[0:N, 0:N]; return (x + .5) / N * w - w / 2, h - (y + .5) / N * h  # x right, y up from the lower edge
def normal(H, w, h, wrap=False):
    P = np.pad(H, 1, mode='wrap' if wrap else 'edge'); dx = (P[1:-1, 2:] - P[1:-1, :-2]) / (2 * w / N); dy = -(P[2:, 1:-1] - P[:-2, 1:-1]) / (2 * h / N); n = np.stack([-dx, -dy, np.ones_like(H)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def srgb(l): return np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 1e-8, 1) ** (1 / 2.4) - .055)
def half(a): return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) * .25
def u8(a): return np.ascontiguousarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def bc(a, five=False):
    n = a.shape[0]
    if n < 4: a = np.tile(a, (4 // n, 4 // n, 1)); n = 4
    return np.frombuffer(etcpak.compress_bc5(a.tobytes(), n, n) if five else etcpak.compress_bc7(a.tobytes(), n, n), np.uint8)
def save(name, alb, al, H, ao, rough, size, blend, tile='', rotate='travel', wn=1.0, preview=None, **kw):
    """alb linear, H height in metres (0 = surface)"""
    z0, z1 = float(H.min()), float(H.max()); hs = max(z1 - z0, 1e-5); arr = {}; n = normal(H, *size, wrap=tile == 'v'); a, q, m = alb.astype(np.float32), al[..., None].astype(np.float32), n.astype(np.float32)
    for l in range(8):
        arr[f'albedo.{l}'] = bc(u8(np.concatenate([srgb(a), q], 2))); k = m / np.linalg.norm(m, axis=-1, keepdims=True); s = k.shape[0]; arr[f'normal.{l}'] = bc(u8(np.concatenate([k[..., :2] * .5 + .5, np.zeros((s, s, 1)), np.ones((s, s, 1))], 2)), True)
        if l < 7: w = q + 1e-4; a = half(a * w) / half(w); q = half(q); m = half(m)
    o = half(np.stack([ao, rough, np.zeros_like(ao), (H - z0) / hs], -1))
    for l in range(7): arr[f'orm.{l}'] = bc(u8(o)); o = half(o) if l < 6 else o
    w = al[..., None]; meta = {'kind': 'gtex', 'maps': {'albedo': {'format': 'bc7-rgba-unorm-srgb', 'width': N, 'height': N, 'mips': 8}, 'normal': {'format': 'bc5-rg-unorm', 'width': N, 'height': N, 'mips': 8}, 'orm': {'format': 'bc7-rgba-unorm', 'width': N // 2, 'height': N // 2, 'mips': 7}}, 'name': name, 'size': list(size), 'heightScale': round(hs, 5)}
    b = write_gbin(os.path.join(OUT, name + '.gtex'), meta, arr, gz=True)
    if preview: L = np.clip((n * np.array([-.55, .45, .7])).sum(-1), 0, None) * ao; g = np.full((N, N, 3), .32, np.float32) * np.array([1, .86, .66]); c = g * (1 - w * (1 - alb)) if blend == 'multiply' else g * (1 - w) + alb * w; r = srgb(np.clip(c * (L[..., None] * 1.1 + .15), 0, 1)); cv2.imwrite(os.path.join(preview, name + '.png'), cv2.resize(u8(r)[..., ::-1], (int(900 * size[0] / size[1]), 900)))
    return dict(name=name, file=f'tex/fx/{name}.gtex', bytes=b, size=list(size), blend=blend, surface='ground', tile=tile, open='', rotate=rotate, wAlbedo=1.0, wNormal=wn, wRough=1.0, heightScale=round(hs, 5), heightZero=round(-z0 / hs, 4), avgAlbedo=[round(float(x), 4) for x in (alb * w).sum((0, 1)) / w.sum()], coverage=round(float(al.mean()), 4), **kw)
def cap(x, y, ax, ay, bx, by, ra, rb):
    """distance to a tapered capsule"""
    dx, dy = bx - ax, by - ay; t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return np.hypot(x - ax - t * dx, y - ay - t * dy) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def sand(pv):
    w, h = .24, .44; x, y = grid(w, h); wob = noise(3, w, h, .02, .12, 1.6); s = smin(cap(x, y, .002, .098, .001, .13, .036, .031), cap(x, y, -.004, .235, -.002, .315, .043, .036), .05); s = smin(s, cap(x, y, .006, .12, .002, .24, .024, .03), .03) + wob * .0032
    prof = sm(.004, -.022, s); deep = .017 + .009 * sm(.24, .33, y) + .006 * sm(.13, .07, y); rim = np.exp(-((s - .010) / .012) ** 2) * (.0045 + .005 * sm(.12, .04, y) + .002 * np.clip(wob, -1, 1)); grain = noise(5, w, h, .0016, .010, .5); lump = noise(8, w, h, .012, .05, 1.2)
    al = (1 - sm(.018, .040, s + lump * .004)) * sm(0, .022, np.minimum(np.minimum(x + w / 2, w / 2 - x), np.minimum(y, h - y))); H = (-deep * prof * (1 + .10 * lump) + rim + grain * .0006 + lump * .0011) * al
    ao = 1 - .42 * prof * sm(0, -.012, s) - .22 * np.clip(-lump, 0, 1) * prof; c = np.ones((N, N, 3), np.float32) * (1 - .20 * prof - .035 * np.clip(grain, -1.5, 1.5))[..., None] * np.array([1, .985, .95]); return save('print_sand', np.clip(c, 0, 1), al, H, ao, np.full((N, N), .95), (w, h), 'multiply', preview=pv, kind='print_sand', desc='footprint pressed into dry sand, raised rim')
def track(pv):
    w, h = .30, .96; x, y = grid(w, h); e = np.abs(x); wob = noise(13, w, h, .03, .3, 1.5); lump = noise(18, w, h, .01, .05, 1.2); grain = noise(15, w, h, .0016, .010, .5); half_w = .098 + wob * .0022; ins = sm(half_w + .004, half_w - .010, e)
    p = .032; v = (y + .55 * e) / p; saw = np.abs((v % 1) - .5) * 2; lug = sm(.18, .42, saw); rib = sm(.0045, .0085, np.abs(e - .028)) * sm(.004, .008, np.abs(e - .064) + (np.floor(v) % 2) * .002); tread = lug * rib
    deep = .010 + .009 * tread; rim = np.exp(-((e - half_w - .010) / .013) ** 2) * (.007 + .0024 * np.clip(lump, -1.5, 1.5)); al = 1 - sm(.018, .036, e - half_w + lump * .004); H = (-deep * ins + rim + grain * .0006 + lump * .0008) * al
    ao = 1 - ins * (.20 + .22 * (1 - tread)); c = np.ones((N, N, 3), np.float32) * (1 - ins * (.14 + .12 * tread) - .03 * np.clip(grain, -1.5, 1.5))[..., None] * np.array([1, .985, .95]); return save('track', np.clip(c, 0, 1), al, H, ao, np.full((N, N), .93), (w, h), 'multiply', tile='v', preview=pv, kind='track', desc='tyre track in sand or soil, lug tread and berms, tiles along v')
def paint(pv):
    w = h = .34; x, y = grid(w, h); y = y - h / 2; r = np.hypot(x, y) + noise(23, w, h, .03, .14, 1.4) * .006; rng = np.random.default_rng(4); d = np.zeros((N, N), np.float32); core = sm(.085, .035, r)
    for k in range(5200):  # droplets: many tiny ones around the core, few big ones far out
        a = rng.uniform(0, 6.283); q = .03 + abs(rng.normal(0, .048)); px, py = (q * np.cos(a) / w + .5) * N, (.5 - q * np.sin(a) / h) * N; s = min(3.4, .45 + rng.pareto(3.2) * .8)
        if 6 < px < N - 6 and 6 < py < N - 6: cv2.circle(d, (int(px * 16), int(py * 16)), int(s * 16), float(rng.uniform(.55, 1)), -1, cv2.LINE_AA, 4)
    al = np.clip(core * (1.05 + .10 * noise(29, w, h, .002, .008, .3)) + sm(.105, .05, r) * .30 + d * (1 - core), 0, 1) * sm(.168, .15, np.hypot(x, y)); H = al * .00012; return save('paint_spray', np.full((N, N, 3), .92, np.float32), al, H, np.ones((N, N)), np.full((N, N), .62), (w, h), 'alpha', rotate='free', wn=.25, preview=pv, kind='paint_spray', desc='one burst of spray paint, white: tint it', tintable=True)
def paw(pv):
    """a dog's paw, 7 cm wide in a tile of 11 cm: the broad pad, four toes, claws"""
    w = h = .11; x, y = grid(w, h); y = y - h / 2; wob = noise(43, w, h, .008, .05, 1.4); el = lambda cx, cy, rx, ry, a=0.: (np.hypot(((x - cx) * np.cos(a) + (y - cy) * np.sin(a)) / rx, ((y - cy) * np.cos(a) - (x - cx) * np.sin(a)) / ry) - 1) * min(rx, ry)
    pad = smin(el(0, -.008, .0135, .0095), smin(el(-.0095, -.0175, .0085, .0068, .5), el(.0095, -.0175, .0085, .0068, -.5), .006), .008); toes = np.minimum.reduce([el(-.0105, .0165, .0068, .0098, .10), el(.0105, .0165, .0068, .0098, -.10), el(-.0245, .0030, .0064, .0092, .38), el(.0245, .0030, .0064, .0092, -.38)]); claw = np.minimum.reduce([el(-.0118, .0305, .0020, .0036), el(.0118, .0305, .0020, .0036), el(-.0302, .0160, .0019, .0034, .4), el(.0302, .0160, .0019, .0034, -.4)])
    s = np.minimum(np.minimum(pad, toes), claw) + wob * .0007; around = smin(smin(pad, toes, .012), claw, .010); prof = sm(.0014, -.0058, s); lump = noise(47, w, h, .005, .025, 1.2); grain = noise(45, w, h, .0009, .005, .5); rim = np.exp(-((around - .004) / .0052) ** 2) * (.0020 + .0008 * np.clip(lump, -1.5, 1.5)) * (1 - prof)
    al = (1 - sm(.008, .017, around + lump * .0016)) * sm(0, .008, np.minimum(np.minimum(x + w / 2, w / 2 - x), np.minimum(y + h / 2, h / 2 - y))); H = (-.0095 * prof * (1 + .1 * lump) + rim + grain * .00035 + lump * .0004) * al; ao = 1 - .45 * prof; c = np.ones((N, N, 3), np.float32) * (1 - .20 * prof - .035 * np.clip(grain, -1.5, 1.5))[..., None] * np.array([1, .985, .95])
    return save('paw_sand', np.clip(c, 0, 1), al, H, ao, np.full((N, N), .95), (w, h), 'multiply', preview=pv, kind='paw_sand', desc="dog's paw pressed into sand")
def froth(pv):
    """suds left on the ground: heaps of fine bubbles, milky and soft where they are thick, at the rim a thin raft of single bubbles through which the ground shows, torn at every scale"""
    from scipy.spatial import cKDTree
    w = h = .60; x, y = grid(w, h); y = y - h / 2; rng = np.random.default_rng(12); body = np.full((N, N), -1, np.float32)
    wx, wy = noise(61, w, h, .03, .30, 1.4) * .016, noise(62, w, h, .03, .30, 1.4) * .016   # the sheet was pushed about while it ran out
    for _ in range(13):
        a, q, r = rng.uniform(0, 6.283), .17 * rng.random() ** .7, rng.uniform(.030, .088); body = np.logaddexp(body * 70, (r - np.hypot(x + wx - q * np.cos(a), (y + wy - q * np.sin(a)) * rng.uniform(.8, 1.4))) * 70) / 70
    big, mid, fine = noise(51, w, h, .03, .20, 1.2), noise(52, w, h, .008, .05, 1.1), noise(53, w, h, .003, .014, .8); S = np.clip((body + .016) / .055, 0, 1.6) + .30 * big + .15 * mid - .14; T = np.clip(S + .07 * fine, 0, 1.5) * sm(-.034, .004, body)
    # bubbles of three sizes: bright where their walls meet, clear in the middle; the big ones sit where the foam is thin
    P = np.stack([x, y], -1).reshape(-1, 2); wall, dome = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
    for n, k in ((1600, .55), (7000, .85), (30000, 1.0)):
        d = cKDTree(rng.uniform(-w / 2, w / 2, (n, 2))).query(P, k=2, workers=4)[0].reshape(N, N, 2); f1, f2 = d[..., 0], d[..., 1]; r = .5 * w / np.sqrt(n); e = np.exp(-(f2 - f1) / (.16 * r + .0005)); keep = noise(70 + n % 7, w, h, .02, .10, 1.0) > (-.2 if n > 9000 else .55); wall = np.maximum(wall, e * k * keep); dome = np.maximum(dome, np.clip(1 - (f1 / r) ** 2, 0, 1) * keep * r)
    thick = 1 - np.exp(-2.3 * np.clip(T - .16, 0, 2) ** 1.5); raft = sm(.0, .22, T) * (.10 + .50 * wall); al = 1 - (1 - thick) * (1 - raft); fleck = np.zeros((N, N), np.float32)
    for _ in range(260):   # loose bubbles around it
        a = rng.uniform(0, 6.283); q = rng.uniform(.10, .285); px, py = (q * np.cos(a) / w + .5) * N, (.5 - q * np.sin(a) / h) * N; cv2.circle(fleck, (int(px * 16), int(py * 16)), int(min(1.9, .5 + .3 * rng.pareto(2.4)) * 16), float(rng.uniform(.12, .5)), -1, cv2.LINE_AA, 4)
    al = np.clip(np.maximum(al, fleck * sm(.02, -.01, body)), 0, .97) * sm(.298, .27, np.maximum(np.abs(x), np.abs(y))); H = .0075 * cv2.GaussianBlur((thick * np.clip(S, 0, 1.5)).astype(np.float32), (0, 0), 1.6) + .22 * dome * sm(0, .3, T); low = cv2.GaussianBlur(H, (0, 0), 7); ao = np.clip(1 - .55 * np.clip((low - H) / .0022, 0, 1), .5, 1) * (1 - .10 * wall * (1 - thick)); c = (.66 + .24 * thick)[..., None] * np.array([.985, .995, 1.0], np.float32)
    return save('froth', np.clip(c, 0, 1), al, H, ao, np.full((N, N), .48), (w, h), 'alpha', rotate='free', wn=.8, preview=pv, kind='froth', desc='patch of suds: soft heaps and thin rafts of bubbles', tintable=True)
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--preview'); A = p.parse_args(); os.makedirs(OUT, exist_ok=True); L = [sand(A.preview), track(A.preview), paint(A.preview), paw(A.preview), froth(A.preview)]; json.dump(L, open(os.path.join(OUT, 'decals.json'), 'w'), indent=1)
    for r in L: print(r['name'], r['bytes'], 'height', r['heightScale'], 'zero', r['heightZero'], 'coverage', r['coverage'])
