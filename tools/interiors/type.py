"""Letters for everything that is written inside buildings: a distance-field atlas (alpha > .5 = ink, white, tinted by the vertex colour) and its metrics.
tools/.venv/bin/python tools/interiors/type.py      → public/tex/interiors/a_type.gtex, src/world/interiors/type.data.ts
Fonts: SIL Open Font License, assets_src/props_custom/fonts (credits in docs/credits/interiors.json). Icons are drawn here."""
import sys, math, numpy as np; sys.path.insert(0, 'tools/common'); from gtex import save_map
from PIL import Image, ImageDraw, ImageFont; from scipy.ndimage import distance_transform_edt as edt
D = 'assets_src/props_custom/fonts/'; N = 2048; EM = 64; SS = 8; SP = 5
FONTS = [('s', 'BarlowCondensed-700.ttf'), ('n', 'Barlow-600.ttf'), ('a', 'Anton-400.ttf'), ('r', 'PlayfairDisplay-700.ttf'), ('l', 'Lobster-400.ttf'), ('c', 'CaveatBrush-400.ttf'), ('f', 'Baloo2-800.ttf'), ('d', 'ShareTechMono-400.ttf'), ('m', 'PermanentMarker-400.ttf')]
CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÁÉÍÓÚÑÜáéíóúñü.,:;!?¡¿-–+%/()&\'"°#@*$=×·ª'
def field(big):
    a = np.asarray(big) > 127; d = np.where(a, edt(a), -edt(~a)) / SS; h, w = a.shape; h2, w2 = h // SS, w // SS; d = d[:h2 * SS, :w2 * SS].reshape(h2, SS, w2, SS).mean((1, 3)); return np.clip(.5 + d / (2 * SP), 0, 1)
cells = []  # font, char, field, x0, y0 (offset of the cell from the pen, px, y down from the baseline), advance
caps = {}
for k, f in FONTS:
    F = ImageFont.truetype(D + f, EM * SS); b = F.getbbox('H', anchor='ls'); caps[k] = -b[1] / SS
    for c in CH:
        x0, y0, x1, y1 = F.getbbox(c, anchor='ls'); 
        if x1 <= x0 or y1 <= y0: continue
        pad = (SP + 1) * SS; ox = math.floor((x0 - pad) / SS) * SS; oy = math.floor((y0 - pad) / SS) * SS; w = math.ceil((x1 + pad - ox) / SS) * SS; h = math.ceil((y1 + pad - oy) / SS) * SS
        im = Image.new('L', (w, h), 0); ImageDraw.Draw(im).text((-ox, -oy), c, 255, F, anchor='ls'); cells.append((k, c, field(im), ox / SS, oy / SS, F.getlength(c) / SS))
# icons: cap height 1 = 46 px, drawn on a 64 px field with the origin at the lower left
def icon(name, fn, w=64):
    pad = SP + 1; im = Image.new('L', ((w + 2 * pad) * SS, (64 + 2 * pad) * SS), 0); d = ImageDraw.Draw(im); s = SS
    P = lambda *p: [((x + pad) * s, (y + pad) * s) for x, y in p]
    class G:
        def poly(_, *p, v=255): d.polygon(P(*p), v)
        def circ(_, x, y, r, v=255): d.ellipse([*P((x - r, y - r))[0], *P((x + r, y + r))[0]], v)
        def box(_, x0, y0, x1, y1, r=0, v=255): d.rounded_rectangle([*P((x0, y0))[0], *P((x1, y1))[0]], r * s, v)
        def line(_, *p, w=5, v=255):
            q = P(*p); d.line(q, v, int(w * s), 'curve')
            for x, y in q: d.ellipse([x - w * s / 2, y - w * s / 2, x + w * s / 2, y + w * s / 2], v)
        def ring(_, x, y, r, w=5, v=255): d.ellipse([*P((x - r, y - r))[0], *P((x + r, y + r))[0]], outline=v, width=int(w * s))
        def arc(_, x, y, r, a, b, w=5, v=255): d.arc([*P((x - r, y - r))[0], *P((x + r, y + r))[0]], a, b, v, int(w * s))
    fn(G()); cells.append(('i', name, field(im), -pad, -64 - pad, w + 4))
def star(g, cx=32, cy=33, R=30, r=12.5): g.poly(*[(cx + (R if i % 2 == 0 else r) * math.sin(i * math.pi / 5), cy - (R if i % 2 == 0 else r) * math.cos(i * math.pi / 5)) for i in range(10)])
def man(g, x=32): g.circ(x, 8, 7); g.box(x - 11, 17, x + 11, 41, 4); g.box(x - 9, 34, x - 1.5, 63, 3); g.box(x + 1.5, 34, x + 9, 63, 3)
def woman(g, x=32): g.circ(x, 8, 7); g.poly((x - 7, 17), (x + 7, 17), (x + 16, 45), (x - 16, 45)); g.box(x - 7, 40, x - 1.5, 63, 2.5); g.box(x + 1.5, 40, x + 7, 63, 2.5)
def heart(g): g.circ(19, 21, 15.5); g.circ(45, 21, 15.5); g.poly((5.5, 28), (32, 61), (58.5, 28), (32, 16))
def cup(g): g.box(10, 22, 44, 54, 9); g.box(10, 22, 44, 36); g.ring(45, 34, 11, 5); g.line((19, 5), (17, 14), w=4); g.line((28, 3), (26, 14), w=4); g.line((37, 5), (35, 14), w=4)
def fork(g): g.box(14, 30, 20, 62, 3); [g.box(8 + i * 6.7, 3, 12 + i * 6.7, 26, 2) for i in range(3)]; g.box(8, 22, 25.4, 32, 6); g.box(42, 34, 48, 62, 3); g.poly((42, 3), (52, 12), (53, 36), (42, 38))
def fish(g): g.poly((4, 32), (14, 20), (28, 15), (42, 20), (50, 30), (62, 17), (59, 33), (62, 48), (50, 35), (42, 45), (28, 50), (14, 45)); g.circ(15, 29, 2.6, 0)
def paw(g): g.box(17, 32, 47, 60, 13); [g.circ(x, y, 7) for x, y in ((10, 30), (23, 14), (41, 14), (54, 30))]
def key(g): g.ring(18, 32, 14, 8); g.box(29, 28.5, 62, 35.5, 2); g.box(50, 32, 55, 46, 2); g.box(41, 32, 46, 43, 2)
def smoke(g): g.box(6, 38, 42, 47); g.box(45, 38, 50, 47); g.box(53, 38, 58, 47); g.line((47, 32), (47, 26), (56, 22), w=4)
def ext(g): g.box(20, 20, 40, 62, 6); g.box(25, 9, 35, 20, 2); g.line((33, 11), (47, 14), (50, 34), w=4); g.box(16, 6, 34, 11, 2)
def run(g): g.circ(39, 9, 6.5); g.line((34, 20), (24, 36), w=9); g.line((33, 22), (45, 30), (54, 27), w=5); g.line((32, 21), (20, 22), (14, 31), w=5); g.line((24, 37), (36, 46), (33, 60), w=6); g.line((23, 38), (16, 50), (4, 51), w=6)
def wheel(g): g.circ(27, 7, 6.5); g.line((28, 17), (30, 37), (47, 38), (53, 56), w=7); g.line((29, 26), (44, 27), w=5); g.arc(28, 44, 17, 40, 262, 5)
def phone(g): g.box(17, 3, 47, 61, 6); g.box(21, 10, 43, 50, 1, 0); g.circ(32, 55.5, 2.4, 0)
def cig(g): smoke(g)
def wifi(g): g.circ(32, 52, 5.5); [g.arc(32, 54, r, 225, 315, 6.5) for r in (18, 31, 44)]
def wc(g): g.circ(14, 8, 6.5); g.box(5, 16, 23, 40, 4); g.box(6.5, 34, 13, 62, 2.5); g.box(15, 34, 21.5, 62, 2.5); g.box(31, 2, 34, 62); g.circ(50, 8, 6.5); g.poly((44, 16), (56, 16), (63, 43), (37, 43)); g.box(44, 40, 49, 62, 2); g.box(51, 40, 56, 62, 2)
def cart(g): g.line((3, 8), (13, 8), (21, 42), (52, 42), w=5); g.poly((15, 15), (60, 15), (53, 36), (20, 36)); g.circ(25, 53, 5.5); g.circ(48, 53, 5.5)
def scis(g): g.ring(13, 50, 11, 6); g.ring(51, 50, 11, 6); g.line((18, 41), (44, 4), w=6); g.line((46, 41), (20, 4), w=6)
def drop(g): g.circ(32, 41, 20); g.poly((32, 2), (49, 31), (15, 31))
def bolt(g): g.poly((38, 2), (10, 37), (29, 37), (24, 62), (54, 25), (34, 25))
def tooth(g): g.box(10, 5, 54, 38, 15); g.poly((12, 28), (28, 34), (24, 62), (17, 60)); g.poly((52, 28), (36, 34), (40, 62), (47, 60)); g.poly((13, 20), (51, 20), (46, 44), (18, 44))
def cam(g): g.box(4, 16, 60, 54, 7); g.box(20, 9, 42, 20, 4); g.circ(32, 35, 13, 0); g.ring(32, 35, 10, 4)
def tri(g): g.poly((32, 4), (62, 58), (2, 58)); g.poly((32, 14), (53, 53), (11, 53), v=0); g.box(29.5, 24, 34.5, 42, 2); g.circ(32, 47.5, 3)
for nm, fn in {'star': star, 'man': man, 'woman': woman, 'heart': heart, 'cup': cup, 'fork': fork, 'fish': fish, 'paw': paw, 'key': key, 'smoke': smoke, 'ext': ext, 'run': run, 'wheel': wheel, 'phone': phone, 'wifi': wifi, 'wc': wc, 'cart': cart, 'scis': scis, 'drop': drop, 'bolt': bolt, 'tooth': tooth, 'cam': cam, 'warn': tri,
    'cross': lambda g: (g.box(23, 3, 41, 61, 2), g.box(3, 23, 61, 41, 2)), 'right': lambda g: (g.box(3, 26, 40, 38), g.poly((34, 8), (62, 32), (34, 56))), 'left': lambda g: (g.box(24, 26, 61, 38), g.poly((30, 8), (2, 32), (30, 56))), 'up': lambda g: (g.box(26, 24, 38, 61), g.poly((8, 30), (32, 2), (56, 30))), 'down': lambda g: (g.box(26, 3, 38, 40), g.poly((8, 34), (32, 62), (56, 34))),
    'ring': lambda g: g.ring(32, 32, 31, 6), 'ban': lambda g: (g.ring(32, 32, 31, 6), g.line((11, 11), (53, 53), w=6)), 'dot': lambda g: g.circ(32, 32, 30), 'box': lambda g: g.box(2, 2, 62, 62, 6), 'check': lambda g: g.line((8, 34), (25, 51), (57, 14), w=10), 'music': lambda g: (g.circ(16, 51, 10), g.circ(47, 45, 10), g.line((23, 50), (23, 12), (54, 6), (54, 44), w=6)), 'recy': lambda g: (g.arc(32, 32, 24, 200, 300, 9), g.arc(32, 32, 24, 320, 60, 9), g.arc(32, 32, 24, 80, 180, 9), g.poly((40, 2), (56, 16), (38, 22)), g.poly((60, 40), (46, 58), (40, 40)), g.poly((4, 40), (8, 20), (22, 34)))}.items(): icon(nm, fn)
A = np.zeros((N, N, 4), np.uint8); A[..., :3] = 255; order = sorted(range(len(cells)), key=lambda i: (-cells[i][2].shape[0], cells[i][0])); x = y = 0; row = 0; pos = {}
for i in order:
    h, w = cells[i][2].shape
    if x + w > N: x = 0; y += row; row = 0
    if y + h > N: raise SystemExit('atlas full')
    A[y:y + h, x:x + w, 3] = (cells[i][2] * 255 + .5).astype(np.uint8); pos[i] = (x, y); x += w; row = max(row, h)
print(len(cells), 'glyphs, used', y + row, 'of', N)
save_map('public/tex/interiors/a_type.gtex', {'albedo': (A, 'mask')}, cut=.5) if 'cut' in save_map.__code__.co_varnames else save_map('public/tex/interiors/a_type.gtex', {'albedo': (A, 'mask')})
if len(sys.argv) > 1: Image.fromarray(np.dstack([A[..., 3]] * 3)).save(sys.argv[1])
o = {}
for i, (k, c, f, ox, oy, adv) in enumerate(cells): h, w = f.shape; o.setdefault(k, []).append((c, *pos[i], w, h, ox, oy, round(adv, 1)))
caps['i'] = 64; q = lambda v: str(int(v)) if float(v).is_integer() else str(v)
L = ["// Generated by tools/interiors/type.py - metrics of the letter atlas a_type (2048 px): per font the cap height in px and per glyph 'char x y w h offsetX offsetY advance' (px, y down from the baseline).", f'export const TYPE_PX = {N};', 'export const TYPE: Record<string, { cap: number; g: string }> = {']
for k in o: L.append(f"  {k}: {{ cap: {caps[k]:.1f}, g: {chr(96)}" + '\n'.join(' '.join([c, *map(q, v)]) for c, *v in o[k]).replace(chr(92), chr(92) * 2).replace(chr(96), chr(92) + chr(96)) + f'{chr(96)} }},')
open('src/world/interiors/type.data.ts', 'w').write('\n'.join(L) + '\n};\n')
