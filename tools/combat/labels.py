#!/usr/bin/env python3
"""Artwork for the gear of combat: engravings (white = cut into the metal) and printed labels. All names are invented (docs/CREATIVE.md). usage: tools/.venv/bin/python tools/combat/labels.py"""
import math, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); F = R + '/assets_src/props_ph/_fonts/'; O = R + '/tools/combat/labels/'
f = lambda n, s: ImageFont.truetype(F + n + '.ttf', s)
def text(d, xy, t, font, fill=255, anchor='mm', track=0):
    if not track: d.text(xy, t, font=font, fill=fill, anchor=anchor); return
    w = sum(d.textlength(c, font=font) + track for c in t) - track; x = xy[0] - (w / 2 if anchor[0] == 'm' else 0)
    for c in t: d.text((x, xy[1]), c, font=font, fill=fill, anchor='l' + anchor[1]); x += d.textlength(c, font=font) + track
def bird(d, x, y, s, fill, kind='kestrel'):
    """tiny flying-bird marks"""
    if kind == 'kestrel': d.polygon([(x - 1.0 * s, y - .32 * s), (x - .25 * s, y - .12 * s), (x, y - .3 * s), (x + .25 * s, y - .12 * s), (x + 1.0 * s, y - .32 * s), (x + .3 * s, y + .1 * s), (x + .12 * s, y + .62 * s), (x - .12 * s, y + .62 * s), (x - .3 * s, y + .1 * s)], fill=fill)
    if kind == 'hummer': d.polygon([(x - .9 * s, y - .1 * s), (x - .2 * s, y - .16 * s), (x + .1 * s, y - .8 * s), (x + .3 * s, y - .1 * s), (x + .55 * s, y + .5 * s), (x + .2 * s, y + .2 * s), (x - .1 * s, y + .12 * s)], fill=fill)
    if kind == 'pelican': d.polygon([(x - 1.0 * s, y - .05 * s), (x - .35 * s, y - .22 * s), (x - .2 * s, y - .42 * s), (x, y - .3 * s), (x + .4 * s, y - .62 * s), (x + .9 * s, y - .3 * s), (x + .35 * s, y + .02 * s), (x + .5 * s, y + .28 * s), (x, y + .16 * s), (x - .3 * s, y + .1 * s)], fill=fill)
def engr(name, w, h, draw): im = Image.new('L', (w, h), 0); draw(ImageDraw.Draw(im)); im.save(O + name + '.png')
engr('pistol_l', 1024, 180, lambda d: (bird(d, 80, 80, 52, 255), text(d, (150, 66), 'CERNÍCALO 9', f('BarlowCondensed-600', 82), anchor='lm', track=5), text(d, (152, 138), 'CAL. 9 mm · TALLERES DEL SUR · LIMA', f('BarlowCondensed-600', 38), anchor='lm', track=3)))
engr('pistol_r', 1024, 180, lambda d: (text(d, (900, 90), 'TS·90417', f('BarlowCondensed-600', 60), anchor='mm', track=6)))
engr('smg', 1024, 200, lambda d: (bird(d, 90, 104, 62, 255, 'hummer'), text(d, (180, 74), 'PICAFLOR', f('BarlowCondensed-800', 96), anchor='lm', track=8), text(d, (182, 154), 'SUBFUSIL 9 mm · Nº 02871 · TALLERES DEL SUR', f('BarlowCondensed-600', 38), anchor='lm', track=3)))
engr('smg_sel', 256, 256, lambda d: (text(d, (128, 40), 'S', f('BarlowCondensed-800', 64)), text(d, (218, 128), '1', f('BarlowCondensed-800', 64)), text(d, (128, 216), 'R', f('BarlowCondensed-800', 64)), d.ellipse((92, 92, 164, 164), outline=255, width=6)))
engr('shotgun', 1024, 200, lambda d: (bird(d, 100, 110, 78, 255, 'pelican'), text(d, (210, 74), 'PELÍCANO', f('PlayfairDisplay-700', 92), anchor='lm', track=4), text(d, (212, 152), 'MODELO 12 · CALIBRE 12-70 · TALLERES DEL SUR', f('BarlowCondensed-600', 38), anchor='lm', track=3)))
def grain(im, a=9, seed=1):
    r = random.Random(seed); n = Image.effect_noise(im.size, a * 2).convert('L'); return Image.composite(Image.blend(im, Image.merge('RGB', (n, n, n)), .06), im, Image.new('L', im.size, 255))
# ---- Cerveza Garza: heron on one leg, cream paper, deep green and gold
W, H = 1536, 760; im = Image.new('RGB', (W, H), (238, 228, 200)); d = ImageDraw.Draw(im); G = (16, 62, 52); A = (190, 142, 52); C = (238, 228, 200); K = (150, 34, 26)
d.rectangle((0, 0, W, 46), fill=G); d.rectangle((0, H - 46, W, H), fill=G); d.rectangle((0, 52, W, 60), fill=A); d.rectangle((0, H - 60, W, H - 52), fill=A)
def heron(d, x, y, s, c, bg):
    d.ellipse((x - .34 * s, y - .16 * s, x + .30 * s, y + .22 * s), fill=c); d.polygon([(x - .30 * s, y + .02 * s), (x - .74 * s, y + .30 * s), (x - .16 * s, y + .2 * s)], fill=c)
    P = [(x + .20 * s, y), (x + .36 * s, y - .16 * s), (x + .24 * s, y - .36 * s), (x + .32 * s, y - .58 * s)]
    pts = []; 
    for i in range(41):
        t = i / 40; b = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]; pts.append((sum(b[k] * P[k][0] for k in range(4)), sum(b[k] * P[k][1] for k in range(4))))
    for i, p in enumerate(pts): r = s * (.075 - .035 * i / 40); d.ellipse((p[0] - r, p[1] - r, p[0] + r, p[1] + r), fill=c)
    hx, hy = pts[-1]; d.ellipse((hx - .07 * s, hy - .06 * s, hx + .09 * s, hy + .06 * s), fill=c); d.polygon([(hx + .05 * s, hy - .035 * s), (hx + .36 * s, hy + .04 * s), (hx + .05 * s, hy + .035 * s)], fill=A); d.line([(hx - .04 * s, hy - .03 * s), (hx - .22 * s, hy - .02 * s)], fill=c, width=max(2, int(.02 * s)))
    d.line([(x - .02 * s, y + .18 * s), (x - .03 * s, y + .78 * s)], fill=A, width=max(3, int(.026 * s))); d.line([(x + .06 * s, y + .18 * s), (x + .16 * s, y + .40 * s), (x - .02 * s, y + .46 * s)], fill=A, width=max(3, int(.026 * s)), joint='curve'); d.line([(x - .13 * s, y + .79 * s), (x + .10 * s, y + .79 * s)], fill=A, width=max(3, int(.026 * s)))
for cx in (W // 4, 3 * W // 4):
    d.ellipse((cx - 330, 90, cx + 330, H - 90), fill=G); d.ellipse((cx - 316, 104, cx + 316, H - 104), outline=A, width=6)
    heron(d, cx - 214, 372, 150, C, G); text(d, (cx + 66, 226), 'CERVEZA', f('BarlowCondensed-600', 74), C, track=10); text(d, (cx + 62, 344), 'Garza', f('Lobster-400', 176), C); d.rectangle((cx - 60, 446, cx + 190, 452), fill=A)
    text(d, (cx + 62, 494), 'LAGER DE LA COSTA', f('BarlowCondensed-600', 46), C, track=5); text(d, (cx, 580), '620 ml · 5 % vol. · LIMA', f('BarlowCondensed-600', 31), A, track=4); 
grain(im).save(O + 'garza.png')
# ---- sprayed and printed marks
W, H = 1536, 512; im = Image.new('RGB', (W, H), (88, 96, 84)); d = ImageDraw.Draw(im); d.rectangle((0, 60, W, 150), fill=(206, 206, 198))
for x in (256, 768, 1280): text(d, (x, 105), 'HUMO BLANCO', f('BarlowCondensed-800', 84), (40, 44, 40), track=3); text(d, (x, 236), 'BOTE FUMÍGENO M-3', f('BarlowCondensed-600', 50), (214, 214, 204), track=3); text(d, (x, 300), 'LOTE 14 · RETARDO 1.5 s', f('BarlowCondensed-600', 38), (214, 214, 204), track=2); text(d, (x, 372), 'NO LANZAR A PERSONAS', f('BarlowCondensed-800', 42), (226, 176, 40), track=2)
im.save(O + 'humo.png')
W, H = 1024, 256; im = Image.new('RGB', (W, H), (18, 34, 66)); d = ImageDraw.Draw(im); text(d, (W // 2, H // 2 + 6), 'POLICÍA', f('BarlowCondensed-800', 236), (238, 238, 232), track=26); im.save(O + 'policia.png')
W, H = 1024, 256; im = Image.new('RGB', (W, H), (236, 176, 28)); d = ImageDraw.Draw(im); text(d, (W // 2, H // 2 + 4), 'POLICÍA · NO PASAR', f('BarlowCondensed-800', 124), (22, 22, 24), track=4); im.save(O + 'nopasar.png')
W, H = 512, 256; im = Image.new('RGB', (W, H), (30, 30, 32)); d = ImageDraw.Draw(im); d.polygon([(84, 40), (156, 176), (12, 176)], fill=(244, 196, 24)); d.polygon([(92, 74), (66, 124), (84, 124), (72, 162), (108, 110), (88, 110), (100, 74)], fill=(24, 24, 24)); text(d, (338, 96), 'ZUMBIDO', f('BarlowCondensed-800', 96), (244, 196, 24), track=4); text(d, (338, 166), '50 kV · NO LETAL', f('BarlowCondensed-600', 44), (230, 230, 226), track=3); im.save(O + 'zumbido.png')
W, H = 512, 512; im = Image.new('RGB', (W, H), (206, 82, 24)); d = ImageDraw.Draw(im); d.rounded_rectangle((36, 36, 476, 476), 40, outline=(240, 238, 232), width=12); d.rectangle((216, 96, 296, 336), fill=(240, 238, 232)); d.rectangle((136, 176, 376, 256), fill=(240, 238, 232)); text(d, (256, 408), 'EMERGENCIA', f('BarlowCondensed-800', 92), (240, 238, 232), track=2); im.save(O + 'emergencia.png')
# ---- fire engine and depot. RED = the same red as the painted sheet metal (material 'red' in gear.py)
RED = (165, 43, 38); WH = (238, 238, 232); GOLD = (222, 170, 46); INK = (24, 24, 26)
def flame(d, x, y, s, c, c2):
    d.polygon([(x, y - 1.0 * s), (x + .34 * s, y - .42 * s), (x + .52 * s, y + .12 * s), (x + .40 * s, y + .62 * s), (x, y + .92 * s), (x - .40 * s, y + .62 * s), (x - .54 * s, y + .10 * s), (x - .34 * s, y - .18 * s), (x - .22 * s, y + .06 * s), (x - .12 * s, y - .40 * s)], fill=c); d.polygon([(x + .02 * s, y - .16 * s), (x + .22 * s, y + .22 * s), (x + .20 * s, y + .56 * s), (x, y + .76 * s), (x - .20 * s, y + .56 * s), (x - .20 * s, y + .26 * s)], fill=c2)
def crest(d, x, y, s):
    """shield with flame, axe and ladder: invented volunteer company"""
    P = [(x - .82 * s, y - .92 * s), (x + .82 * s, y - .92 * s), (x + .82 * s, y + .10 * s), (x + .56 * s, y + .62 * s), (x, y + 1.05 * s), (x - .56 * s, y + .62 * s), (x - .82 * s, y + .10 * s)]; d.polygon(P, fill=GOLD); Q = [(x + (a - x) * .90, y + (b - y) * .91) for a, b in P]; d.polygon(Q, fill=(28, 40, 72))
    for k in (-1, 1): d.line([(x + k * .62 * s, y - .50 * s), (x + k * .10 * s, y + .74 * s)], fill=(206, 206, 200), width=max(3, int(.055 * s)))
    for i in range(6): t = i / 5; w = .56 - .42 * t; yy = y - .38 * s + t * 1.02 * s; [d.line([(x + k * (w + .10) * s, yy), (x + k * (w - .02) * s, yy)], fill=(206, 206, 200), width=max(2, int(.035 * s))) for k in (-1, 1)]
    flame(d, x, y + .04 * s, .62 * s, (222, 74, 34), (246, 196, 60)); d.rectangle((x - .74 * s, y - .84 * s, x + .74 * s, y - .60 * s), fill=GOLD); text(d, (x, y - .715 * s), 'M-28', f('BarlowCondensed-800', max(8, int(.24 * s))), INK, track=2)
W, H = 2560, 256; im = Image.new('RGB', (W, H), RED); d = ImageDraw.Draw(im); crest(d, 130, 122, 104); text(d, (262, 122), 'BOMBEROS', f('BarlowCondensed-800', 262), WH, anchor='lm', track=16); d.rectangle((1424, 26, 1434, 222), fill=GOLD); text(d, (1474, 78), 'VOLUNTARIOS', f('BarlowCondensed-800', 122), WH, anchor='lm', track=8); text(d, (1476, 184), 'COMPAÑÍA MIRAFLORES M-28', f('BarlowCondensed-600', 76), WH, anchor='lm', track=4); im.save(O + 'bomberos.png')
W, H = 1536, 320; im = Image.new('RGB', (W, H), RED); d = ImageDraw.Draw(im); text(d, (W // 2, 160), 'BOMBEROS', f('BarlowCondensed-800', 320), WH, track=30); im.save(O + 'bomberos_front.png')
W, H = 768, 768; im = Image.new('RGB', (W, H), RED); d = ImageDraw.Draw(im); crest(d, W // 2, 300, 250); text(d, (W // 2, 640), 'BOMBEROS', f('BarlowCondensed-800', 132), WH, track=8); text(d, (W // 2, 722), 'VOLUNTARIOS · MIRAFLORES', f('BarlowCondensed-600', 56), WH, track=2); im.save(O + 'bomberos_door.png')
W, H = 1536, 512; im = Image.new('RGB', (W, H), (196, 30, 26)); d = ImageDraw.Draw(im)
for i in range(-6, 16): x = i * 160; [d.polygon([(W / 2 + k * (x), H), (W / 2 + k * (x + 80), H), (W / 2 + k * (x + 80 - H * .8), 0), (W / 2 + k * (x - H * .8), 0)], fill=(236, 200, 40)) for k in (-1, 1)]
m = Image.new('L', (W, H), 0); md = ImageDraw.Draw(m); md.rectangle((W // 2, 0, W, H), fill=255); L = Image.new('RGB', (W, H), (196, 30, 26)); ld = ImageDraw.Draw(L); [ld.polygon([(x, H), (x + 92, H), (x + 92 + 368, 0), (x + 368, 0)], fill=(236, 200, 40)) for x in range(-1200, W + 400, 184)]; Rr = L.transpose(Image.FLIP_LEFT_RIGHT); im = Image.new('RGB', (W, H)); im.paste(L.crop((W // 2, 0, W, H)).resize((W // 2, H)), (0, 0)); im.paste(L.crop((W // 2, 0, W, H)).resize((W // 2, H)).transpose(Image.FLIP_LEFT_RIGHT), (W // 2, 0)); im.save(O + 'chevron.png')
W, H = 1024, 1100; im = Image.new('RGB', (W, H), (150, 152, 152)); d = ImageDraw.Draw(im); rr = random.Random(5)
for i in range(1400): y = rr.randrange(H); x = rr.randrange(W); l = rr.randrange(30, 240); c = rr.randrange(138, 166); d.line([(x, y), (x + l, y)], fill=(c, c, c + 1))
def dial(cx, cy, r, big):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(20, 20, 22)); d.ellipse((cx - r * .9, cy - r * .9, cx + r * .9, cy + r * .9), fill=(232, 231, 222))
    for i in range(31):
        a = math.radians(225 - i * 9); k = .72 if i % 5 == 0 else .80; d.line([(cx + math.cos(a) * r * k, cy - math.sin(a) * r * k), (cx + math.cos(a) * r * .86, cy - math.sin(a) * r * .86)], fill=INK, width=max(1, int(r * (.034 if i % 5 == 0 else .016))))
        if big and i % 5 == 0: d.text((cx + math.cos(a) * r * .55, cy - math.sin(a) * r * .55), str(i // 5 * 5), font=f('BarlowCondensed-600', int(r * .20)), fill=INK, anchor='mm')
    a = math.radians(225 - rr.uniform(4, 15) * 9); d.line([(cx - math.cos(a) * r * .18, cy + math.sin(a) * r * .18), (cx + math.cos(a) * r * .70, cy - math.sin(a) * r * .70)], fill=(190, 28, 22), width=max(2, int(r * .05))); d.ellipse((cx - r * .09, cy - r * .09, cx + r * .09, cy + r * .09), fill=INK)
    if big: d.text((cx, cy + r * .42), 'bar', font=f('BarlowCondensed-600', int(r * .2)), fill=INK, anchor='mm')
for x, t in ((300, 'ASPIRACIÓN'), (724, 'PRESIÓN')): dial(x, 230, 150, True); text(d, (x, 416), t, f('BarlowCondensed-800', 44), INK, track=3)
for i, t in enumerate(('SALIDA 1', 'SALIDA 2', 'SALIDA 3', 'TANQUE')): x = 170 + i * 228; dial(x, 556, 72, False); d.rectangle((x - 84, 642, x + 84, 686), fill=[(178, 32, 28), (232, 190, 34), (30, 74, 140), (24, 110, 62)][i]); text(d, (x, 665), t, f('BarlowCondensed-800', 34), WH if i != 1 else INK, track=2)
d.rectangle((60, 1010, W - 60, 1066), fill=(24, 24, 26)); text(d, (W // 2, 1039), 'BOMBA 4500 l/min · PRESIÓN MÁX. 16 bar', f('BarlowCondensed-600', 42), WH, track=2); im.save(O + 'pump_panel.png')
W, H = 1536, 1024; im = Image.new('RGB', (W, H), (240, 239, 232)); d = ImageDraw.Draw(im); d.rectangle((0, 0, W, 250), fill=(22, 78, 66)); text(d, (W // 2, 92), 'DEPÓSITO MUNICIPAL', f('BarlowCondensed-800', 150), WH, track=8); text(d, (W // 2, 200), 'DE VEHÍCULOS', f('BarlowCondensed-600', 82), WH, track=14)
for i, (a, b) in enumerate((('INTERNAMIENTO', 'S/ 220'), ('SERVICIO DE GRÚA', 'S/ 160'), ('GUARDIANÍA POR DÍA', 'S/ 25'), ('SEGURO MENSUAL', 'S/ 120'))): y = 340 + i * 118; text(d, (90, y), a, f('BarlowCondensed-600', 84), INK, anchor='lm', track=2); text(d, (W - 90, y), b, f('BarlowCondensed-800', 92), (150, 34, 28), anchor='rm'); d.line([(90, y + 58), (W - 90, y + 58)], fill=(170, 168, 158), width=3)
d.rectangle((0, 836, W, H), fill=(242, 169, 0)); text(d, (W // 2, 892), 'ATENCIÓN LAS 24 HORAS', f('BarlowCondensed-800', 92), INK, track=6); text(d, (W // 2, 972), 'PRESENTE SU DNI Y LA TARJETA DE PROPIEDAD', f('BarlowCondensed-600', 58), INK, track=3); grain(im).save(O + 'depot.png')
print(sorted(os.listdir(O)))
