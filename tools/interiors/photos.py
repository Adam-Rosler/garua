"""Photographs that hang and stand in homes, shops and offices: portraits, family groups, passport pictures, haircut posters, wanted notices, saints painted in the old manner.
tools/.venv/bin/python tools/interiors/photos.py   -> assets_src/interiors/pics/*.png (used by art.py)
People: preview renders of the Microsoft Rocketbox avatars (MIT), backgrounds: the CC0 photographs of the prop pack. Everything is composed and graded here."""
import cv2, glob, os, numpy as np, json, runpy
RB = 'assets_src/chars/rb/Avatars'; BG = 'assets_src/props_ph/_art'; OUT = 'assets_src/interiors/pics'; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(7)
SRC = {os.path.basename(p)[:-4]: p for p in glob.glob(RB + '/*/*/*.png')}; _c = {}
# All framed photos, ID cards, and hair catalogues use the same adult roster as live actors.
cast = runpy.run_path('tools/assets/chars/cast.py')['A']
approved = {k:v[0] for k,v in cast.items() if v[1] >= 18 and v[2] not in ('teen', 'child')}
def lin(a): return np.power(np.clip(a, 0, 1), 2.2)
def srgb(a): return np.power(np.clip(a, 0, 1), 1 / 2.2)
def fig(n):
    """premultiplied-free BGR + alpha of a whole figure, cropped, and (row of the crown, x of the face, height in px)"""
    if n not in approved:
        raise ValueError('Portrait model is not an adult in the cast: '+n)
    if n in _c: return _c[n]
    a = cv2.imread(SRC[n], cv2.IMREAD_UNCHANGED); a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255); al = a[..., 3]; ys, xs = np.where(al > .15); y0, y1 = ys.min(), ys.max(); H = y1 - y0; cx = xs[ys < y0 + H * .12].mean(); _c[n] = (a, y0, cx, H); return _c[n]
def paste(im, n, x, top, head, flip=False, gain=1., warm=0., sharp=0.):
    """puts a figure into the picture: x = middle of the face, top = crown of the head, head = height of the head in px (about 0.13 of the figure)"""
    a, y0, cx, H = fig(n); s = head / (H * .135); M = np.float32([[(-s if flip else s), 0, x + (cx * s if flip else -cx * s)], [0, s, top - y0 * s]]); h, w = im.shape[:2]; k = max(1, int(np.ceil(1 / s))) if s < .7 else 1; src = cv2.GaussianBlur(a, (0, 0), .42 / s) if s < .8 else a
    pre = src.copy(); pre[..., :3] *= pre[..., 3:]; p = cv2.warpAffine(pre, M, (w, h), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0)); al = np.clip(p[..., 3:], 0, 1); al = np.clip((al - .12) / .88, 0, 1); col = p[..., :3] / np.maximum(p[..., 3:], 1e-3)
    # light from upper left, a little shade to the lower right, soft contact with what stands behind
    yy, xx = np.mgrid[0:h, 0:w]; g = gain * (1.06 - .16 * np.clip((yy - top) / (head * 3.2), 0, 1)); col = np.clip(col, 0, 1) * g[..., None]; col[..., 2] *= 1 + warm; col[..., 0] *= 1 - warm; sh = cv2.GaussianBlur(al, (0, 0), head * .10); sh = cv2.warpAffine(sh, np.float32([[1, 0, head * .06], [0, 1, head * .05]]), (w, h)); im *= (1 - .34 * sh)[..., None]; im[:] = im * (1 - al) + col * al; return im
def backdrop(w, h, c, mott=.10, vig=.35, seed=1):
    r = np.random.default_rng(seed); n = sum(cv2.resize(r.normal(size=(k, max(2, int(k * w / h)))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * a for k, a in ((3, .6), (6, .4), (12, .22))); yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot((xx - w / 2) / w, (yy - h * .42) / h); return np.clip(np.float32(c)[None, None, ::-1] / 255 * (1 + mott * n - vig * d * 1.6 + .12)[..., None], 0, 1).astype(np.float32)
def scene(w, h, n, yaw=0., pitch=-4., fov=62., blur=3., gain=1.):
    """perspective view out of a spherical photograph; yaw in degrees from its middle"""
    a = cv2.imread(f'assets_src/props_ph/_pano/{n}.jpg'); H, W = a.shape[:2]; f = w / 2 / np.tan(np.radians(fov / 2)); y, x = np.mgrid[0:h, 0:w].astype(np.float32); d = np.stack([x - w / 2, h / 2 - y, np.full_like(x, f)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True); p = np.radians(pitch); dy = d[..., 1] * np.cos(p) + d[..., 2] * np.sin(p); dz = d[..., 2] * np.cos(p) - d[..., 1] * np.sin(p); lon = np.arctan2(d[..., 0], dz) + np.radians(yaw); lat = np.arcsin(np.clip(dy, -1, 1)); mx = ((lon / (2 * np.pi) + .5) % 1 * W).astype(np.float32); my = ((.5 - lat / np.pi) * H).astype(np.float32); o = cv2.remap(a, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP).astype(np.float32) / 255; return np.clip((cv2.GaussianBlur(o, (0, 0), blur) if blur else o) * gain, 0, 1)
    a = cv2.imread(f'{BG}/pic_{n}_albedo.png')[..., :3].astype(np.float32) / 255; H, W = a.shape[:2]; k = min(W / w, H / h) / z; cw, ch = w * k, h * k; x = np.clip(cx * W - cw / 2, 0, W - cw); y = np.clip(cy * H - ch / 2, 0, H - ch); a = a[int(y):int(y + ch), int(x):int(x + cw)]; a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA); return np.clip((cv2.GaussianBlur(a, (0, 0), blur) if blur else a) * gain, 0, 1)
def grade(im, kind, seed=1):
    r = np.random.default_rng(seed); h, w = im.shape[:2]; g = im @ np.float32([.11, .59, .30]); n = cv2.GaussianBlur(r.normal(size=(h, w)).astype(np.float32), (0, 0), .7); yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot((xx - w / 2) / w, (yy - h / 2) / h); sm = lambda x: x * x * (3 - 2 * x)
    if kind == 'sepia': q = .10 + .80 * sm(np.clip(g * 1.04, 0, 1)) ** .92 + n * .022; o = np.stack([q * .62 + .05, q * .84 + .05, q * 1.0 + .03], -1); o *= (1 - .55 * np.clip(d - .38, 0, 1) * 1.6)[..., None]
    elif kind == 'bw': q = .05 + .90 * sm(np.clip(g * 1.05, 0, 1)) + n * .02; o = np.stack([q * .95, q * .98, q], -1)
    elif kind == 'old':   # colour print of the seventies: magenta cast, no black, washed out
        o = np.stack([.16 + .62 * im[..., 0], .13 + .66 * im[..., 1], .17 + .80 * im[..., 2]], -1) + n[..., None] * .016; o = o * .92 + cv2.GaussianBlur(o, (0, 0), w * .02) * .08
    elif kind == 'eighty': c = cv2.GaussianBlur(im, (0, 0), .7); o = np.stack([.07 + .78 * c[..., 0], .06 + .84 * c[..., 1], .06 + .93 * c[..., 2]], -1) + n[..., None] * .014
    elif kind == 'flash': o = np.clip(im * 1.12 - .03, 0, 1) * (1 - .8 * np.clip(d - .28, 0, 1))[..., None] + n[..., None] * .012
    else: o = np.clip(sm(np.clip(im, 0, 1)) * .35 + im * .67, 0, 1) + n[..., None] * .006
    return np.clip(o, 0, 1)
def save(n, im): cv2.imwrite(f'{OUT}/{n}.png', (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8))
W, H = 464, 600   # single portraits, drawn at twice their size in the atlas
def single(n, who, bg, g, seed, head=.36, top=.15, flip=False, x=.5, oval=False, **k):
    im = bg if isinstance(bg, np.ndarray) else backdrop(W, H, bg, seed=seed); im = im.copy(); paste(im, who, W * x, H * top, H * head, flip, **k); im = grade(im, g, seed)
    if oval: yy, xx = np.mgrid[0:H, 0:W]; e = np.hypot((xx - W / 2) / (W * .43), (yy - H * .49) / (H * .44)); a = np.clip((1.0 - e) / .16, 0, 1)[..., None]; im = im * a + np.float32([.68, .82, .88]) * (1 - a)
    save(n, im)
def group(n, L, bg, g, seed, w=880, h=640, **k):
    """L = [(figure, x, top, head size, flip)] from back to front, in shares of the height"""
    im = bg.copy() if isinstance(bg, np.ndarray) else backdrop(w, h, bg, seed=seed)
    for who, x, t, s, f in L: paste(im, who, x * w, t * h, s * h, f, **k)
    save(n, grade(im, g, seed))
if __name__ == '__main__':
    A = 'Male_Adult_%02d'; F = 'Female_Adult_%02d'; B = 'Business_Male_%02d'; G = 'Business_Female_%02d'
    single('r1', 'Business_Male_07', (150, 145, 135), 'sepia', 1, .42, .13, oval=True); single('r2', G % 3, (160, 155, 145), 'sepia', 2, .42, .13, oval=True, flip=True); single('r3', 'Pilot_Male_02', (120, 125, 130), 'bw', 3, .42, .12); single('r4', F % 11, (52, 88, 150), 'print', 4, .43, .13); single('r5', A % 13, (96, 134, 176), 'old', 5, .46, .15); single('r6', F % 9, (190, 150, 160), 'old', 6, .46, .15); single('r7', A % 17, (110, 150, 128), 'eighty', 7, .46, .15); single('r8', F % 8, scene(W, H, 'old_tree_in_city_park', 60, -2, 40, 7), 'eighty', 8, .42, .15); single('r9', A % 5, (120, 100, 84), 'print', 9, .43, .14); single('r10', F % 3, scene(W, H, 'fish_hoek_beach', 0, 2, 40, 5), 'eighty', 10, .42, .17, x=.47); single('r11', A % 10, scene(W, H, 'park_bench', -40, 0, 44, 7), 'print', 11, .42, .15, flip=True); single('r12', A % 4, (104, 92, 84), 'bw', 12, .42, .14, flip=True)
    group('g1', [(A % 2, .64, .11, .40, True), (F % 3, .36, .19, .38, False)], scene(880, 640, 'fish_hoek_beach', 10, 3, 56, 4), 'eighty', 21, warm=.03)
    group('g2', [(A % 7, .60, .07, .34, True), (F % 2, .37, .13, .33, False), (A % 3, .83, .14, .30, True), (F % 1, .14, .18, .30, False)], scene(880, 640, 'white_cliff_top', 30, 4, 60, 4), 'old', 22, warm=.04)
    group('g3', [(A % 14, .64, .12, .42, True), (F % 7, .37, .18, .40, False)], (150, 145, 138), 'sepia', 23)
    group('g4', [(A % 12, .15, .16, .34, False), (F % 8, .40, .2, .33, False), (A % 11, .64, .13, .34, True), (F % 17, .87, .22, .33, True)], backdrop(880, 640, (34, 26, 30), .3, .6, 24), 'flash', 24, gain=1.12, warm=.05)
    group('g5', [(B % 3, .63, .11, .40, True), ('Medical_Female_01', .37, .18, .38, False)], scene(880, 640, 'old_tree_in_city_park', 0, 0, 50, 6, 1.05), 'print', 25)
    group('g6', [(B % 1, .15, .15, .31, False), (G % 2, .39, .2, .30, False), (B % 6, .63, .13, .31, True), (G % 4, .86, .19, .30, True)], (196, 200, 204), 'print', 26)
    group('g7', [(F % 17, .28, .11, .36, False), (F % 5, .72, .13, .36, True), (A % 9, .50, .10, .34, False)], scene(880, 640, 'secluded_beach', 20, 0, 58, 4), 'eighty', 27)
    group('g8', [(A % 8, .20, .15, .34, False), (A % 6, .49, .1, .34, False), (A % 1, .78, .16, .34, True)], scene(880, 640, 'park_bench', 30, 0, 58, 4), 'eighty', 28)
    for n, a in (('v1', ('secluded_beach', 24, 2, 74)), ('v2', ('klippad_sunrise_2', -10, 4, 70)), ('v3', ('cape_hill', 40, 4, 74)), ('v4', ('old_tree_in_city_park', 60, 4, 78)), ('v5', ('small_harbour_sunset', 60, 2, 72)), ('v6', ('tucker_wreck', 60, 2, 70)), ('v7', ('white_cliff_top', 20, 2, 80)), ('v8', ('fish_hoek_beach', 0, 6, 80))): save(n, grade(scene(700, 1000, *a, blur=0), 'print', 5))
    save('noche', grade(scene(700, 1000, 'fish_hoek_beach', 0, 8, 60, 2) * np.float32([.62, .34, .22]), 'flash', 6))
    # passport pictures, white ground, four to a card
    ids = [A % 7, F % 11, A % 10, G % 1, A % 13, F % 8, A % 5, F % 14]; im = np.ones((600, 1000, 3), np.float32) * .93
    for i, p in enumerate(ids): t = backdrop(230, 280, (232, 232, 230), .01, .05, i); paste(t, p, 115, 44, 122, i % 3 == 1); im[14 + (i // 4) * 292:294 + (i // 4) * 292, 14 + (i % 4) * 246:244 + (i % 4) * 246] = t
    save('carne', grade(im, 'print', 31))
    def heads(n, L, cols, c, w=230, h=270):   # catalogue of haircuts
        rows = (len(L) + cols - 1) // cols; im = np.ones((rows * h, cols * w, 3), np.float32)
        for i, p in enumerate(L): t = backdrop(w - 8, h - 8, c[i % len(c)], .04, .2, i); paste(t, p, (w - 8) / 2, 34, 134, i % 2 == 1); y, x = (i // cols) * h + 4, (i % cols) * w + 4; im[y:y + h - 8, x:x + w - 8] = t
        save(n, grade(im, 'print', 33))
    heads('cortes_h', [A % 2, A % 1, A % 8, A % 6, A % 7, A % 10, A % 16, B % 1, B % 2, B % 6, A % 4, A % 12], 4, [(70, 78, 88), (96, 60, 52), (52, 74, 92)]); heads('cortes_m', [F % 3, F % 5, F % 13, F % 14, F % 2, F % 15, F % 11, F % 17, G % 3], 3, [(214, 190, 196), (190, 204, 210), (222, 210, 186)])
    for i, (p, s) in enumerate([(A % 20, 41), (A % 12, 42), (A % 11, 43)]): im = backdrop(420, 420, (170, 170, 168), .03, .1, s); paste(im, p, 210, 60, 172, i == 1); save(f'busca{i + 1}', grade(im, 'bw', s))
    for n, p, c in (('mes1', G % 1, (214, 176, 96)), ('mes2', 'Chef_Female_01', (150, 178, 160))): im = backdrop(420, 460, c, .05, .2, 3); paste(im, p, 210, 70, 176); save(n, grade(im, 'print', 5))
    # saints: painted look
    def painted(im, s=22, r=.28): u = (np.clip(im, 0, 1) * 255).astype(np.uint8); u = cv2.bilateralFilter(u, 9, 40, 7); u = cv2.edgePreservingFilter(u, flags=1, sigma_s=s, sigma_r=r); n = cv2.GaussianBlur(np.random.default_rng(3).normal(size=u.shape[:2]).astype(np.float32), (0, 0), 1.1); return np.clip(u.astype(np.float32) / 255 * (1 + n[..., None] * .05), 0, 1)
    F_VEIL = F % 2
    def saint(n, who, cloth, veil, flip):
        a, y0, cx, HH = fig(who); keep = _c[who]; b = a.copy(); hsv = cv2.cvtColor(np.clip(b[..., :3], 0, 1), cv2.COLOR_BGR2HSV); L = b[..., :3].mean(-1); skin = ((hsv[..., 0] < 40) & (hsv[..., 1] > .18) & (L > .16)).astype(np.float32); skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((3, 3))); skin = cv2.GaussianBlur(cv2.morphologyEx(skin, cv2.MORPH_CLOSE, np.ones((15, 15))) if who == F_VEIL else skin, (0, 0), 1.2)[..., None]; lum = np.clip(L * veil[1] + veil[2], 0, 1.1)[..., None]; b[..., :3] = b[..., :3] * skin * np.float32([.86, .96, 1.05]) + (1 - skin) * lum * np.float32(cloth)[::-1] / 255; _c[who] = (b, y0, cx, HH)
        h, w = 1120, 840; yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot(xx - w * .5, yy - h * .34) / h; im = np.float32([.10, .17, .30]) * 1.15 + np.clip(1 - d * 1.75, 0, 1)[..., None] ** 1.5 * np.float32([.22, .58, .80]); an = np.arctan2(yy - h * .34, xx - w * .5); im += (np.clip(np.cos(an * 26) * 2.2 - .7, 0, 1) * np.clip(1 - abs(d - .30) * 5, 0, 1))[..., None] * np.float32([.12, .34, .48]); ring = np.exp(-((d - .262) / .006) ** 2)[..., None]; im = im * (1 - ring) + ring * np.float32([.38, .78, .96]); im = im.astype(np.float32).copy(); paste(im, who, w * .5, h * .155, h * .30, flip, warm=.05); save(n, painted(im)); _c[who] = keep
    saint('santa', F % 7, (236, 230, 214), (0, .86, .06), False); saint('virgen', F % 2, (60, 108, 214), (0, 2.6, .22), True)
    save('morado', painted(backdrop(840, 1120, (70, 34, 84), .3, .8, 9)))
    for n, p in (('beagle', 'Dog_Beagle_01'), ('pastor', 'Dog_GermanShepard_01')):
        a = cv2.imread(f'assets_src/chars/rb/Animals/{p}/{p}.png', cv2.IMREAD_UNCHANGED).astype(np.float32); a /= 65535 if a.max() > 300 else 255; ys, xs = np.where(a[..., 3] > .1); a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; cv2.imwrite(f'{OUT}/{n}.png', (np.clip(a, 0, 1) * 255).astype(np.uint8))
    with open(f'{OUT}/portraits.json','w') as f:
        json.dump(sorted(approved[name] for name in _c), f)
    print(len(os.listdir(OUT)), 'pictures,',len(_c),'adult source models')
