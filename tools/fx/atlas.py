"""Pictures for flat debris (leaves, petals, paper, feathers, grass, wrappers) → public/tex/fx/atlas.gtex.  Everything is drawn here, nothing is taken from anywhere.
4 × 4 cells of 256 px: 0-2 green leaves, 3-4 dry leaves, 5-7 bougainvillea bracts, 8-10 paper, 11-12 feathers, 13 grass blade, 14 snack wrapper, 15 ticket. The long axis of a thing runs along u and fills the cell; the mesh layer sets the real proportions.
atlas.py [--preview file.png]"""
import os, sys, argparse, numpy as np, cv2, etcpak
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../common')); from gbin import write_gbin
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); C, SS = 256, 4; N = C * SS
V, U = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij'); rng = np.random.default_rng(77)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(f, seed, oct=5, ax=1.0):
    """smooth fractal noise, about ±1"""
    r = np.random.default_rng(seed); o = np.zeros((N, N), np.float32); a = 1.0; s = 0
    for _ in range(oct):
        h, w = max(2, int(f * ax) + 2), max(2, int(f) + 2); o += a * cv2.resize(r.normal(size=(h, w)).astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC); s += a * a; a *= .55; f *= 2
        if f > N / 2: break
    return (o / np.sqrt(s)).astype(np.float32)
def col(*c): return np.array(c, np.float32) / 255.0
def mix(a, b, k): return a * (1 - k[..., None]) + b * k[..., None]
def leaf(seed, base, vein, L=(.30, 1.15), tip=.16, edge=.0, pairs=9, ang=.62, dry=0.0, lob=.0):
    """L: exponents of the outline, tip: length of the drip tip, edge: tooth depth, pairs: side veins"""
    u = (U - .02) / .96; s = (V - .5) * 2; a, b = L; w = np.clip(u, 1e-4, 1) ** a * np.clip(1 - u, 0, 1) ** b; w = w / w.max(); w = np.maximum(w, .05 * sm(1.0, .9, u) * sm(1 - tip * 1.6, 1 - tip * .4, u)); w = w * (1 + edge * (np.abs(((u * pairs * 3.0) % 1.0) - .5) * 2 - .5)) + lob * np.sin(u * 23 + seed) * w; w = w * .95 + noise(4, seed + 5, 2) * .012 * w
    stem = (np.abs(s) < .030) * (u < .10) * (u > 0); d = w - np.abs(s); al = np.maximum(sm(-.012, .012, d) * (u > .01) * (u < 1), stem * 1.0)
    mid = np.exp(-(np.abs(s) / (.030 * (1.15 - u) + .008)) ** 2); ph = u * pairs - np.abs(s) * ang * pairs * .52; q = np.abs((ph % 1.0) - .5) * 2; side = sm(.93, 1.0, 1 - np.minimum(1 - q, 1) * 1.0) * 0 + np.exp(-((1 - q) / .085) ** 2) * sm(0, .06, d) * sm(0.02, .1, u); net = noise(90, seed + 9, 2); mott = noise(7, seed + 2); fine = noise(40, seed + 3)
    c = base * (1 + .16 * mott + .10 * fine + .05 * net)[..., None]; c = mix(c, vein, np.clip(mid * .85 + side * .42, 0, 1)); cup = np.cos((ph % 1.0) * 2 * np.pi); c = c * (1 + .07 * cup * sm(0, .2, d))[..., None]; rim = sm(.10, 0, d); c = c * (1 - .16 * rim)[..., None]
    if dry: k = np.clip(sm(-.2, 1.1, noise(5, seed + 21) + rim * 1.2) * dry, 0, 1); c = mix(c, c * col(150, 96, 60)[None, None] / .55, k * .7); hole = noise(9, seed + 40, 3); al = al * (1 - sm(2.05, 2.15, hole) * dry); tear = sm(1.35, 1.45, noise(11, seed + 41, 3) + sm(.18, 0, d) * .9); al = al * (1 - tear * dry * (u > .1)); c = c * (1 - .5 * sm(1.7, 2.05, hole))[..., None]
    else: sp = sm(2.1, 2.4, noise(26, seed + 50, 2)); c = mix(c, c * col(150, 110, 60) * 1.2, sp * .8)
    return c, al
def bract(seed, base):
    u = (U - .03) / .94; s = (V - .5) * 2; w = np.clip(u, 1e-4, 1) ** .52 * np.clip(1 - u, 0, 1) ** .62; w = w / w.max() * .95 * (1 + .03 * np.sin(u * 31 + seed)); d = w - np.abs(s); al = sm(-.012, .012, d) * (u > 0) * (u < 1); ph = u * 5 - np.abs(s) * 1.7; q = np.abs((ph % 1.0) - .5) * 2; vein = np.clip(np.exp(-(np.abs(s) / .028) ** 2) + .7 * np.exp(-((1 - q) / .07) ** 2) + .28 * sm(1.1, 1.8, np.abs(noise(24, seed, 2))), 0, 1)
    c = base * (1 + .13 * noise(5, seed + 1) + .05 * noise(60, seed + 2, 2))[..., None]; c = mix(c, base * .62, vein * .75); c = mix(c, col(236, 196, 208), np.clip(.35 * sm(.25, 0, u) + .10 * noise(3, seed + 7), 0, 1)); return c, al
def paper(seed, kind):
    r = np.random.default_rng(seed); g = np.full((N, N, 3), 1.0, np.float32) * (col(222, 216, 200) if kind == 'news' else col(240, 238, 232)); ink = np.ones((N, N, 3), np.float32); rag = noise(30, seed, 4)
    def bar(x0, x1, y0, y1, c): ink[int(y0 * N):int(y1 * N), int(x0 * N):int(x1 * N)] = c
    def text(x0, x1, y0, y1, h, c):
        y = y0
        while y + h < y1:
            x = x0; end = x1 if r.random() > .16 else x0 + (x1 - x0) * r.uniform(.3, .8)
            while x < end - .01: w = r.uniform(.012, .05) * h / .011; bar(x, min(end, x + w), y + h * .22, y + h * .72, c * (.9 + .2 * r.random())); x += w + h * .55
            y += h
    if kind == 'news':
        bar(.05, .95, .045, .049, col(60, 60, 62)); text(.06, .80, .06, .155, .085, col(40, 40, 44)); text(.06, .66, .165, .215, .034, col(70, 70, 72)); xs = [.05, .355, .66]; pic = (.36, .95, .25, .55)
        for i, x in enumerate(xs): text(x, x + .28, .25 if i == 0 else .60, .95, .0165, col(92, 92, 94))
        a, b, c0, d = pic; y0, y1, x0, x1 = int(c0 * N), int(d * N), int(a * N), int(b * N); im = .5 + .25 * noise(5, seed + 3, 6)[y0:y1, x0:x1] + .35 * (np.linspace(1, 0, y1 - y0)[:, None] - .5); dot = .5 + .5 * np.sin(np.arange(x1 - x0) * .8)[None] * np.sin(np.arange(y1 - y0) * .8)[:, None]; ink[y0:y1, x0:x1] = np.clip(im * .8 + .15 * dot, .12, 1)[..., None] * col(236, 232, 224)
    elif kind == 'flyer':
        ink[:, :] = col(238, 236, 230); bar(0, 1, 0, .33, col(214, 60, 38)); bar(0, 1, .33, .352, col(250, 200, 40)); text(.08, .9, .06, .27, .10, col(250, 246, 236)); cv2.circle(ink, (int(.74 * N), int(.62 * N)), int(.17 * N), [float(x) for x in col(40, 110, 160)], -1); cv2.circle(ink, (int(.70 * N), int(.60 * N)), int(.10 * N), [float(x) for x in col(250, 210, 70)], -1); text(.08, .50, .42, .80, .035, col(50, 52, 60)); bar(.08, .92, .86, .93, col(40, 110, 160))
    elif kind == 'plain': text(.10, .9, .10, .20, .03, col(60, 62, 80)); text(.10, .9, .26, .84, .026, col(110, 112, 122))
    elif kind == 'ticket': ink[:, :] = col(236, 230, 206); bar(.0, .16, 0, 1, col(70, 120, 90)); text(.22, .92, .12, .36, .11, col(50, 60, 60)); text(.22, .92, .46, .90, .075, col(100, 100, 100)); [bar(.22 + k * .018, .22 + k * .018 + r.uniform(.004, .013), .80, .96, col(30, 30, 34)) for k in range(36)]
    c = g * ink if kind == 'news' or kind == 'plain' else ink.copy(); fold = np.exp(-(np.abs(U - .5) / .006) ** 2) * .14 + np.exp(-(np.abs(V - .5) / .006) ** 2) * .12; cr = np.abs(noise(5, seed + 8, 3)); crease = np.exp(-(cr / .05) ** 2) * .10; c = c * (1 - fold - crease + .05 * noise(4, seed + 9, 2) + .025 * rag)[..., None]; c = mix(c, c * col(205, 178, 130) * 1.15, np.clip(.30 * sm(.7, 1.9, noise(3, seed + 12)) + .12, 0, 1)); e = np.minimum(np.minimum(U, 1 - U), np.minimum(V, 1 - V)) + .0016 * noise(16, seed + 13, 4) - .008; al = sm(-.003, .003, e); return c, al
def feather(seed, base, dark, down=.25):
    u = (U - .02) / .96; s = (V - .5) * 2; ax = .10 * np.sin(u * 2.2) - .03; t = s - ax; w = np.where(t > 0, .78, .92) * np.clip(u / .16, 0, 1) ** .6 * np.clip((1 - u) / .30, 0, 1) ** .55; d = w - np.abs(t); br = u * 1.0 - np.abs(t) * .62; barb = noise(1, 1, 1) * 0 + np.interp((br * 130) % 512, np.arange(512), np.random.default_rng(seed).normal(size=512)); split = np.interp((br * 14) % 64, np.arange(64), np.random.default_rng(seed + 1).uniform(size=64)); gap = sm(.90, .97, split) * sm(.18, .7, np.abs(t)); fr = d + .030 * barb - gap * .30 - .02
    al = sm(-.015, .02, fr) * (u > .10) * (u < 1); dn = sm(.30, .12, u) * (u > .06); fz = noise(70, seed + 4, 2); al = np.maximum(al * (1 - dn * .5 * (fz > .2)), sm(.5, .9, fz + 1.2 - np.abs(t) * 2.4 / (dn + .02)) * dn * .75); rach = np.abs(t) < (.034 * (1.05 - u) + .006); al = np.maximum(al, rach * (u > 0) * (u < .985)); line = .5 + .5 * np.sin(br * 2 * np.pi * 95); c = base * (1 + .07 * (line - .5) + .06 * barb * .5 + .05 * noise(6, seed + 2))[..., None]; k = np.clip(sm(.62, .70, br + .1) * sm(.96, .86, br + .1), 0, 1); c = mix(c, dark * np.ones((1, 1, 3), np.float32), k * .8); c = mix(c, col(236, 234, 228), dn * .6); c = np.where(rach[..., None], col(214, 206, 188) * (.75 + .25 * (1 - u))[..., None], c); return c.astype(np.float32), al
def blade(seed):
    u = (U - .01) / .98; s = (V - .5) * 2; w = np.clip(u / .05, 0, 1) ** .5 * np.clip((1 - u), 0, 1) ** .62; d = w * .96 - np.abs(s); al = sm(-.02, .02, d) * (u > 0); l = .5 + .5 * np.sin(s / np.maximum(w, .05) * 19); c = mix(np.ones((N, N, 3), np.float32) * col(150, 176, 86), col(96, 132, 44) * np.ones((1, 1, 3), np.float32), sm(0, .5, u)); c = c * (1 + .13 * (l - .5) + .10 * noise(5, seed, 4, ax=.3))[..., None]; c = mix(c, col(190, 168, 104) * np.ones((1, 1, 3), np.float32), sm(.82, 1.0, u) * .8); mid = np.exp(-(s / .07) ** 2); return mix(c, c * 1.25, mid * .5), al
def wrapper(seed):
    c = np.ones((N, N, 3), np.float32) * col(196, 34, 30); c[:, int(.18 * N):int(.82 * N)] = col(246, 190, 30); yy = (V - .5) * 2; k = sm(.52, .50, np.abs(yy + .15 * np.sin(U * 9))); c = mix(c, col(202, 40, 34) * np.ones((1, 1, 3), np.float32), k * (U > .24) * (U < .76)); t = (np.abs(yy) < .18) * (np.sin(U * 95) > -.35) * (U > .30) * (U < .70); c = np.where(t[..., None], col(250, 244, 230), c); cr = noise(7, seed, 5); sh = cv2.Sobel(cv2.GaussianBlur(cr, (0, 0), 3), cv2.CV_32F, 1, 1, ksize=5); sh = sh / (np.abs(sh).max() + 1e-6); c = c * (1 + .9 * sh + .10 * cr)[..., None]; e = np.minimum(np.minimum(U, 1 - U), np.minimum(V, 1 - V)); al = sm(-.003, .003, e - .010 - .006 * (np.sin(V * 150) > 0) * ((U < .05) | (U > .95)) + .004 * noise(14, seed + 2, 3)); return c, al
def srgb_down(c, al):
    lin = np.clip(c, 0, 1) ** 2.2; a = np.clip(al, 0, 1)[..., None]; p = (lin * a).reshape(C, SS, C, SS, 3).mean((1, 3)); q = a.reshape(C, SS, C, SS, 1).mean((1, 3)); return p, q
def main():
    p = argparse.ArgumentParser(); p.add_argument('--preview'); A = p.parse_args(); cells = [
        leaf(3, col(74, 104, 42), col(168, 182, 104), L=(.55, .95), tip=.22, pairs=11), leaf(11, col(98, 122, 50), col(178, 190, 116), L=(.62, .62), tip=.05, pairs=8, ang=.5), leaf(23, col(60, 88, 40), col(140, 156, 88), L=(.42, 1.25), tip=.12, edge=.05, pairs=10),
        leaf(31, col(150, 108, 58), col(104, 72, 42), L=(.55, .95), tip=.2, pairs=10, dry=1.0), leaf(47, col(176, 140, 72), col(128, 92, 50), L=(.6, .75), tip=.1, pairs=8, dry=.8, lob=.02),
        bract(5, col(196, 34, 112)), bract(17, col(214, 58, 134)), bract(29, col(176, 24, 96)), paper(2, 'news'), paper(9, 'flyer'), paper(14, 'plain'), feather(4, col(148, 152, 162), col(52, 54, 62)), feather(8, col(232, 230, 226), col(196, 194, 190)), blade(6), wrapper(12), paper(21, 'ticket')]
    P = np.zeros((1024, 1024, 3), np.float32); Q = np.zeros((1024, 1024, 1), np.float32)
    for i, (c, a) in enumerate(cells): y, x = divmod(i, 4); P[y * C:(y + 1) * C, x * C:(x + 1) * C], Q[y * C:(y + 1) * C, x * C:(x + 1) * C] = srgb_down(c, a)
    # colour bleeds into the empty part, so that filtering never picks up black
    B, W = P.copy(), Q.copy()
    for s in (1.5, 4, 12, 40):
        b = np.zeros_like(P); w = np.zeros_like(Q)
        for i in range(16): y, x = divmod(i, 4); sl = (slice(y * C, (y + 1) * C), slice(x * C, (x + 1) * C)); b[sl] = cv2.GaussianBlur(P[sl], (0, 0), s); w[sl] = cv2.GaussianBlur(Q[sl][..., 0], (0, 0), s)[..., None]
        k = np.clip(1 - W * 50, 0, 1); B = B + b * k; W = W + w * k
    L = B / np.maximum(W, 1e-5); arrays = {}; a = Q; l = L
    for m in range(9):
        g = np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 1e-8, 1) ** (1 / 2.4) - .055); cov = a if m == 0 else np.clip(a * (1 + .12 * m), 0, 1); im = (np.clip(np.concatenate([g, cov], 2), 0, 1) * 255 + .5).astype(np.uint8); n = im.shape[0]
        if n < 4: im = np.tile(im, (4 // n, 4 // n, 1))
        arrays[f'albedo.{m}'] = np.frombuffer(etcpak.compress_bc7(np.ascontiguousarray(im).tobytes(), im.shape[1], im.shape[0]), np.uint8)
        if m == 0 and A.preview: bg = np.full((1024, 1024, 3), 128, np.float32); f = im[..., :3] * (im[..., 3:] / 255.0) + bg * (1 - im[..., 3:] / 255.0); cv2.imwrite(A.preview, f[..., ::-1].astype(np.uint8))
        w = a * 1.0 + 1e-5; l = ((l * w)[0::2, 0::2] + (l * w)[1::2, 0::2] + (l * w)[0::2, 1::2] + (l * w)[1::2, 1::2]) / (w[0::2, 0::2] + w[1::2, 0::2] + w[0::2, 1::2] + w[1::2, 1::2]) if n > 1 else l; a = (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4 if n > 1 else a
    n = write_gbin(os.path.join(ROOT, 'public/tex/fx/atlas.gtex'), {'kind': 'gtex', 'size': 1024, 'mips': 9, 'cells': 4, 'formats': {'albedo': 'bc7-rgba-unorm-srgb'}}, arrays, gz=True); print('atlas', n)
if __name__ == '__main__': main()
