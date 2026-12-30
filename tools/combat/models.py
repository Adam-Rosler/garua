"""The gear itself: every function returns the parts of one model. Original designs; sizes in millimetres, frame of the right-hand grip (origin = centre of the closed fist, +z = barrel, +y = up)."""
from bl import *
def pistol():
    """Cernicalo 9: steel slide, polymer frame, 17 rounds. Drawn around the bore at y 36, then moved so that the fist is the origin"""
    S = lambda o: (shift([o], 0, 32, 10), o)[1]
    slide = prism('sl', [(-12.6, 22), (12.6, 22), (12.6, 41.5), (8.4, 48.6), (-8.4, 48.6), (-12.6, 41.5)], 'steel', 'z', -54, 132, 1.0); cuts = [boxz('c', -14, 38.5, 12, 4.5, 60, 54, 'steel')]
    for s in (-1, 1): cuts += [side('c', [(z, 23.5), (z + 2.1, 23.5), (z + 5.6, 47), (z + 3.5, 47)], 2, 'steel', x=s * 13) for z in [-50 + i * 4.6 for i in range(7)]] + [side('c', [(z, 23.5), (z + 2.1, 23.5), (z + 5.6, 47), (z + 3.5, 47)], 2, 'steel', x=s * 13) for z in [98 + i * 4.6 for i in range(4)]]
    cuts += [side('c', [(124, 20), (134, 20), (134, 29)], 40, 'steel')]; cut(slide, *cuts); bevel(slide, .35, 1, 50)
    label(slide, 'eng_pistol_l', lambda c, n: n[0] > .9 and 58 < c[2] < 98 or n[0] > .9 and -14 < c[2] < 98 and c[0] > 12.4, lambda p: ((p[2] + 12) / -106 + 1.0, (p[1] - 24) / 17)); label(slide, 'eng_pistol_r', lambda c, n: n[0] < -.9 and c[0] < -12.4 and 30 < c[2] < 98, lambda p: ((p[2] - 4) / 100, (p[1] - 24) / 16))
    ch = boxz('ch', -9.8, 32, 11, 4.2, 46.6, 54.5, 'bright', .8); ext = boxz('ex', -12.9, 40, 54.5, -10.6, 44, 74, 'steel', .5); fs = side('fs', [(119, 48), (128, 48), (127, 53.4), (121, 53.4)], 3.4, 'steel', .5); fd = cyl('fd', 1.05, 118.7, 119.6, 'white', 0, 51.2, 10); rs = side('rs', [(-50, 48), (-38, 48), (-41, 55), (-50, 55)], 21, 'steel', .6); cut(rs, boxz('c', -1.9, 51, -60, 1.9, 60, -30, 'steel')); rd = [cyl('rd', 1.05, -50.4, -49.6, 'white', x, 52.6, 10) for x in (-5.4, 5.4)]
    bar = lathe('bar', [(0, 120), (4.5, 120), (4.5, 133.4), (5.1, 134.4), (6.6, 134.4), (7.1, 133.6), (7.1, 100)], 'bright', 22, c=(0, 36)); hole = cyl('ho', 4.45, 119, 121.5, 'black', 0, 36, 16); rod = cyl('rod', 3.9, 100, 130.8, 'steel', 0, 26.6, 14, .6)
    A = [S(o) for o in [slide, ch, ext, fs, fd, rs, bar, hole, rod] + rd]
    g = [(118, 22), (118, 13), (113, 9.5), (70, 9), (69.5, -3), (67, -13), (60, -19.5), (33, -21.5), (22, -21), (17.5, -30), (15, -42), (10.5, -52), (9.5, -62), (4.5, -72), (4, -83), (6, -88), (-47, -88), (-49, -83), (-46, -64), (-39.5, -40), (-33, -18), (-31.5, -4), (-35, 6), (-46, 12), (-57, 14.5), (-58, 18), (-53, 22)]
    fr = side('fr', g, 24, 'poly', 0); cut(fr, side('c', [(60, 5), (60.5, -4), (57, -12), (51, -15), (33, -16), (26, -13), (24.5, -4), (27, 4), (34, 6)], 40, 'poly')); bevel(fr, 3.0, 3, 50)
    gr = side('gr', [(13, -24), (9, -44), (4.5, -60), (-1, -80), (-41, -80), (-41, -64), (-35, -42), (-29, -20), (-27, -8), (8, -8)], 27.6, 'grip', 2.4, seg=3); grv = [side('c', [(100 - 13 * i, 5), (106 - 13 * i, 5), (106 - 13 * i, 11.5), (100 - 13 * i, 11.5)], 60, 'poly') for i in range(3)]; cut(fr, *grv)
    st = side('st', [(6, 14), (30, 14), (32, 17.5), (28, 19.5), (4, 19.5)], 27.4, 'steel', .6); rel = cyl('rl', 4.4, -13.6, 13.6, 'steel', 14, -12.5, 14, .7, 'x'); pins = [cyl('p', 2.1, -12.5, 12.5, 'steel', z, y, 10, .3, 'x') for z, y in ((16, 6), (-34, 13))]
    B = [S(o) for o in [fr, gr, st, rel] + pins]
    tr = side('tr', [(44, 7), (37, 7), (37.5, -1), (40.5, -8), (45.5, -12.5), (47.5, -11), (44.5, -5), (43.8, 1)], 7, 'poly', 1.1); ts = side('ts', [(43, 3), (40, 3), (41, -2), (43, -7), (46.6, -10.5), (47.9, -9.4), (45, -4), (44.2, 0)], 2.4, 'steel', .4)
    mg = side('mg', [(6, -90), (-45, -90), (-49.5, -95), (-48.5, -98), (7.5, -98), (9.5, -94)], 27, 'poly', 1.8); mb = side('mb', [(10, -2), (-23, 4), (-45, -90), (4, -90)], 20, 'steel', 1.6); rounds = [cyl('rn', 4.6, -16, 3, 'brass', 0, 5, 12), lathe('bu', [(4.4, 3), (4.2, 7), (2.6, 11.6), (0, 13)], 'copper', 12, c=(0, 5))]
    [S(o) for o in [tr, ts, mg, mb] + rounds]
    return [('slide', A, (0, 68, 10)), ('frame', B, (0, 0, 0)), ('trigger', [tr, ts], (0, 38, 52)), ('mag', [mg, mb] + rounds, (0, -14, -10))]
def smg():
    """Picaflor: stamped receiver, straight magazine ahead of the guard, vented handguard, wire stock"""
    b = 80; R = prism('rc', [(-19, 57), (19, 57), (20.5, 62), (20.5, 90), (13, 101), (-13, 101), (-20.5, 90), (-20.5, 62)], 'steel', 'z', -98, 126, 1.6, 3); cut(R, boxz('c', -24, 72, 34, -12, 92, 82, 'steel'), boxz('c', 12, 84.5, -34, 24, 90, 96, 'steel')); cut(R, *[boxz('c', s * 20.9 - .9, 64, z, s * 20.9 + .9, 67.4, z + 60, 'steel') for s in (-1, 1) for z in (-88,)])
    label(R, 'eng_smg', lambda c, n: n[0] > .9 and c[0] > 19 and -98 < c[2] < 126 and c[1] < 86, lambda p: ((92 - p[2]) / 112, (p[1] - 62) / 22))
    bc = boxz('bc', -18.8, 72, 36, -14.4, 91, 80, 'bright', .6); rail = [boxz('rl', -10.4, 100, -72, 10.4, 104.5, 112, 'steel', .7)]; cut(rail[0], *[boxz('c', -14, 102.4, -64 + i * 12, 14, 106, -58.6 + i * 12, 'steel') for i in range(15)])
    lw = side('lw', [(-72, 58), (118, 58), (118, 40), (106, 36), (62, 36), (58, 38), (-28, 40), (-60, 45), (-72, 50)], 33, 'poly', 3.2, seg=3); well = side('we', [(60, 44), (108, 44), (111.5, 4), (109, 1), (62, 1), (60, 6)], 34.5, 'poly', 2.6, seg=3); cut(well, side('c', [(66, 50), (103, 50), (107, -6), (69, -6)], 26, 'black')); gd = side('gd', [(4, 42), (62, 42), (61.5, 4), (56, -2.5), (26, -3), (18, -3), (13, 6)], 12, 'poly', 2.2); cut(gd, side('c', [(24, 37), (57.5, 37), (57, 8), (53, 3.5), (28, 3), (22, 9), (20, 28)], 40, 'poly'))
    gp = side('gp', [(22, 44), (19, 12), (15, -8), (9, -34), (4, -58), (6, -63), (-40, -63), (-43, -58), (-38, -36), (-31, -8), (-29, 8), (-33, 24), (-44, 36), (-46, 44)], 30, 'grip', 6.5, seg=4); sel = [cyl('sl', 6.4, 16.2, 19.4, 'steel', -14, 50, 18, .7, 'x'), side('sv', [(-16, 47.6), (6, 48.6), (6, 51.4), (-16, 52.4)], 3.4, 'steel', .8, x=19.6)]; plate = boxz('pl', 16.2, 38, -34, 16.9, 62, 8, 'steel'); label(plate, 'eng_smg_sel', lambda c, n: n[0] > .9, lambda p: ((p[2] + 36) / -44 + 1, (p[1] - 37) / 26)); pins = [cyl('pn', 2.9, -17.4, 17.4, 'steel', z, y, 12, .5, 'x') for z, y in ((-62, 52), (12, 52), (110, 48))]
    H = prism('hg', [(-16, 53), (16, 53), (21.5, 61), (21.5, 90), (14, 99), (-14, 99), (-21.5, 90), (-21.5, 61)], 'poly', 'z', 125, 232, 2.4, 3); cut(H, *[side('c', [(z, 72), (z + 3, 68), (z + 13, 68), (z + 16, 72), (z + 16, 82), (z + 13, 86), (z + 3, 86), (z, 82)], 80, 'black') for z in (136, 160, 184, 208)]); cut(H, cyl('c', 13.5, 120, 240, 'black', 0, b, 24)); ribs = [boxz('rb', -13, 51.2, z, 13, 54, z + 5, 'poly', .9) for z in range(134, 226, 10)]
    ba = lathe('ba', [(8.2, 90), (8.2, 300), (12.4, 300), (12.4, 332), (11.2, 335), (5.4, 335), (5.4, 316), (0, 316)], 'steel', 24, c=(0, b)); cut(ba, *[boxz('c', -20, b - 2.2 + 0, z, 20, b + 2.2, z + 4.6, 'steel') for z in (305, 314, 323)]); dk = cyl('dk', 5.3, 312, 317, 'black', 0, b, 14)
    fs = [side('f1', [(205, 98), (226, 98), (221, 118), (211, 118)], 3.2, 'steel', .6, x=s * 7.4) for s in (-1, 1)] + [boxz('f2', -9, 97, 203, 9, 101, 228, 'steel', .8), side('f3', [(214, 100), (218, 100), (217.2, 114), (214.8, 114)], 2.2, 'steel', .3)]; rs = side('rs', [(-62, 104), (-40, 104), (-46, 121), (-56, 121)], 17, 'steel', 1.4); cut(rs, cyl('c', 3.1, -80, -20, 'black', 0, 114, 14))
    end = prism('en', [(-19, 57), (19, 57), (20.5, 62), (20.5, 90), (13, 101), (-13, 101), (-20.5, 90), (-20.5, 62)], 'poly', 'z', -107, -97.5, 1.6); tb = [pipe('t', rounded([(s * 14, 88, -100), (s * 14, 88, -262), (s * 11, 84, -276), (s * 9, 24, -286)], 14), 4.6, 'steel', 12) for s in (-1, 1)]; bt = side('bt', [(-272, 92), (-285, 92), (-299, 14), (-296, 6), (-286, 6), (-281, 16)], 34, 'rubber', 4, seg=3); cut(bt, *[boxz('c', -20, y, -310, 20, y + 3, -290 - (92 - y) * 0 + 1.4 + (92 - y) * -.0, 'rubber') for y in ()]) if False else None
    ring = pipe('rg', [(-13 * math.cos(a) * .8, 74 + 9 * math.sin(a), -110 - 0 * a) for a in [i / 14 * 2 * math.pi for i in range(14)]], 1.6, 'steel', 8, True)
    bolt = [cyl('bh', 4.1, 18, 38, 'steel', 74, 87.2, 16, 1.2, 'x'), cyl('bk', 6.4, 33, 41, 'poly', 74, 87.2, 16, 1.6, 'x')]
    tr = [side('tr', [(44, 40), (36, 40), (36.5, 30), (40, 20), (46, 13), (48.6, 14.6), (44.6, 23), (43.6, 32)], 7, 'steel', 1.2)]
    M = side('mb', [(68, 30), (104.5, 30), (108.5, -40), (113.5, -108), (118.5, -150), (81.5, -153), (76, -108), (71, -40)], 24, 'steel', 2.4, seg=3); cut(M, *[side('c', [(76 + k * 11 + i * 1.0, -8 - i * 28), (81 + k * 11 + i * 1.0, -8 - i * 28), (82.4 + k * 11 + i * 1.6, -27 - i * 28), (77.4 + k * 11 + i * 1.6, -27 - i * 28)], 1.6, 'steel', x=s * 12.2) for i in range(5) for k in range(2) for s in (-1, 1)]); mf = side('mf', [(79, -150), (121, -147), (122.5, -154), (120, -158.5), (80, -161), (77.6, -156)], 28, 'poly', 2); rd = [cyl('rn', 4.6, 74, 92, 'brass', 0, 34, 12), lathe('bu', [(4.4, 92), (4.2, 96), (2.6, 100.6), (0, 102)], 'copper', 12, c=(0, 34))]
    return [('body', [R, bc, *rail, lw, well, gd, gp, *sel, plate, *pins, H, *ribs, ba, dk, *fs, rs, end, *tb, bt, ring], (0, 0, 0)), ('bolt', bolt, (0, 87, 74)), ('trigger', tr, (0, 38, 40)), ('mag', [M, mf, *rd], (0, -60, 94))]
def shotgun():
    """Pelicano 12: long tube, walnut pump and a walnut stock with a full pistol grip"""
    b = 74; R = side('rc', [(-80, 86), (-70, 92), (108, 92), (122, 88), (122, 36), (112, 31), (-54, 31), (-74, 40), (-82, 56)], 39, 'steel', 6, seg=4); cut(R, side('c', [(38, 62), (41, 60), (101, 60), (104, 62), (104, 82), (101, 84), (41, 84), (38, 82)], 20, 'steel', x=-19), boxz('c', -10.5, 26, 8, 10.5, 40, 92, 'black')); label(R, 'eng_shotgun', lambda c, n: n[0] > .9 and c[0] > 18.6, lambda p: ((104 - p[2]) / 176, (p[1] - 44) / 34)); bc = boxz('bc', -15.8, 62, 40, -10, 82, 102, 'bright', .8); lf = side('lf', [(8, 36), (92, 36), (92, 39), (8, 39)], 20, 'bright', .5)
    ba = lathe('ba', [(13.4, 116), (13.4, 130), (11.2, 150), (10.6, 300), (10.2, 640), (9.5, 641.5), (9.25, 641.5), (9.25, 610), (0, 610)], 'steel', 28, c=(0, b)); dk = cyl('dk', 9.2, 606, 611, 'black', 0, b, 20); tube = lathe('tu', [(0, 114), (12.4, 114), (12.4, 566), (13.6, 567), (13.6, 588), (11.8, 592), (5, 594), (0, 594)], 'steel', 26, c=(0, 46.5)); kn = [side('kn', [(z, 30), (z + 1.4, 30), (z + 1.4, 34.4), (z, 34.4)], 8, 'steel') for z in (572, 576, 580)]; cl = side('cl', [(536, 84), (556, 84), (558, 78), (558, 38), (554, 33.4), (538, 33.4), (534, 38), (534, 78)], 15, 'steel', 2.4, seg=3); bead = [lathe('be', [(0, 627.2), (1.4, 627.6), (2, 629), (1.4, 630.4), (0, 630.8)], 'brass', 12, c=(0, 86.3)), side('bs', [(624, 83.4), (634, 83.4), (631, 85.4), (627, 85.4)], 4, 'steel', .4)]
    rib = boxz('ri', -4, 91.4, -58, 4, 94, 108, 'steel', .6); gd = side('gd', [(-34, 36), (78, 36), (78, 31), (70, 27), (66, 8), (59, 1), (30, 0), (19, 4), (11, 14), (4, 24), (-10, 27), (-34, 28)], 13, 'steel', 1.8); cut(gd, side('c', [(22, 27), (61, 27), (60, 11), (55, 6.4), (32, 5.6), (24, 9), (18, 18)], 30, 'steel')); saf = cyl('sa', 4.2, -8.8, 8.8, 'steel', 72, 31, 14, .8, 'x'); pins = [cyl('pn', 2.8, -20, 20, 'steel', z, y, 12, .5, 'x') for z, y in ((-22, 44), (26, 44))]
    tr = [side('tr', [(44, 32), (36, 32), (36.5, 24), (39.6, 16), (44.6, 10), (47.4, 11.6), (44.6, 18), (43.6, 25)], 6.4, 'steel', 1.1)]
    st = side('st', [(-74, 90), (-92, 91), (-130, 86), (-344, 84), (-350, 40), (-352, -22), (-346, -30), (-250, 0), (-160, 17), (-112, 20), (-84, 12), (-66, -6), (-66, -34), (-73, -62), (-70, -72), (-28, -74), (-22, -66), (-17, -40), (-9, -12), (0, 12), (2, 26), (-6, 33), (-40, 34), (-74, 42)], 36, 'wood', 11, seg=5); shift([st], 0, 0, 14); pad = side('pd', [(-330, 85), (-349, 85), (-358, 40), (-358, -24), (-350, -32), (-332, -28)], 37, 'rubber', 6, seg=3); swv = pipe('sw', rounded([(-6, 6, -240), (-6, -9, -240), (6, -9, -240), (6, 6, -240)], 4), 1.6, 'steel', 8); chk = [side('ck', [(-10, -8), (-17, -30), (-24, -56), (-60, -56), (-56, -34), (-52, -10), (-40, 2)], 1.4, 'check', .5, x=s * 18.1) for s in (-1, 1)]; shift(chk, 0, 0, 14)
    pump = prism('pu', [(-9, 24.5), (9, 24.5), (19, 30), (23.2, 42), (23.2, 57), (18.4, 65), (13.6, 65), (13.6, 60), (-13.6, 60), (-13.6, 65), (-18.4, 65), (-23.2, 57), (-23.2, 42), (-19, 30)], 'wood', 'z', 238, 388, 3.2, 3); cut(pump, *[boxz('c', -30, y, z, 30, y + 60, z + 3.2, 'wood') for z in range(262, 366, 9) for y in ()]) if False else None
    grooves = [side('gv', [(z, 28), (z + 3.4, 28), (z + 3.4, 60), (z, 60)], 2.6, 'wood', x=s * 23.6) for z in range(258, 368, 9) for s in (-1, 1)]; cut(pump, *grooves); act = [boxz('ac', s * 16.4 - 1.2, 44, 118, s * 16.4 + 1.2, 53, 242, 'steel', .5) for s in (-1, 1)]; col = lathe('co', [(14.6, 386), (15.4, 387), (15.4, 397), (12.8, 398)], 'steel', 26, c=(0, 46.5))
    return [('body', [R, bc, lf, ba, dk, tube, *kn, cl, *bead, rib, gd, saf, *pins, st, pad, swv, *chk], (0, 0, 0)), ('pump', [pump, *act, col], (0, 46, 312)), ('trigger', tr, (0, 30, 40))]
def stungun():
    """Zumbido: chunky black and yellow, two dart doors"""
    S = side('bd', [(-44, 60), (-38, 72), (66, 74), (92, 68), (96, 60), (96, 36), (90, 30), (62, 28), (30, 28), (-24, 26), (-40, 36)], 38, 'yellow', 5, seg=3); cut(S, *[boxz('c', s * 19 - 1, 40, z, s * 19 + 1, 62, z + 3, 'poly') for s in (-1, 1) for z in (-26, -19, -12, -5)]); lbs = [boxz('lb', s * 19.2 - .5, 34, 8, s * 19.2 + .5, 64, 68, 'poly', .3) for s in (-1, 1)]; [label(q, 'lab_zumbido', lambda c, n: abs(n[0]) > .9, lambda p: ((p[2] - 8) / 60 if p[0] < 0 else (68 - p[2]) / 60, (p[1] - 34) / 30)) for q in lbs]; fr = boxz('fr', -16, 33, 95, 16, 65, 102, 'poly', 2); dr = [boxz('dr', x - 5.6, 42, 101, x + 5.6, 56, 104, 'black', 1) for x in (-7, 7)]; ct = [boxz('ct', x - .8, 36, 101, x + .8, 40, 105, 'bright') for x in (-12, 12)]
    g = side('gp', [(20, 32), (17, 0), (12, -28), (7, -54), (9, -60), (-36, -60), (-39, -55), (-34, -30), (-28, -4), (-26, 14), (-34, 32)], 31, 'grip', 6, seg=4); gd = side('gd', [(14, 32), (62, 32), (60, 4), (54, -3), (26, -4), (16, 2)], 13, 'poly', 2.2); cut(gd, side('c', [(24, 27), (56, 27), (54.6, 7), (50, 2.4), (28, 2), (21, 8)], 40, 'poly')); si = [side('s1', [(76, 72), (84, 72), (82, 78), (78, 78)], 4, 'poly', .6), side('s2', [(-34, 70), (-22, 71), (-25, 78), (-32, 78)], 16, 'poly', .8)]; cut(si[1], boxz('c', -2, 74, -40, 2, 84, -10, 'poly')); las = cyl('ls', 3.2, 94, 103, 'red', 0, 36.8, 12)
    return [('body', [S, *lbs, fr, *dr, *ct, g, gd, *si, las], (0, 0, 0)), ('trigger', [side('tr', [(44, 30), (36, 30), (36.5, 20), (40, 10), (45.5, 5), (48, 7), (44.8, 13), (43.6, 21)], 8, 'black', 1.4)], (0, 28, 40))]
def bottle():
    """620 ml of Garza with a rag; fist around the lower half"""
    z0 = -78; P = [(0, 4), (18, 1), (33, 0), (36, 3), (36.6, 9), (36.6, 146), (35, 158), (30, 172), (22, 187), (16, 202), (14.2, 216), (13.6, 246), (15, 248), (15, 255), (13.2, 257), (13.2, 262), (11.4, 263), (10, 262), (10, 236), (12, 214), (0, 206)]
    g = lathe('gl', [(r, z0 + t) for r, t in P], 'glass_brown', 28, 'y'); lb = lathe('lb', [(36.75, z0 + 40), (36.95, z0 + 41), (36.95, z0 + 124), (36.75, z0 + 125)], 'paper', 48, 'y'); me = lb.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > .5], context='FACES'); bm.to_mesh(me); bm.free()
    def uv(p): return ((math.atan2(p[0], p[2]) / (2 * math.pi)) % 1.0, (p[1] - z0 - 40) / 85)
    label(lb, 'lab_garza', lambda c, n: True, uv); L = me.uv_layers['lab'].data
    for p in me.polygons:
        us = [L[i].uv.x for i in p.loop_indices]
        if max(us) - min(us) > .5:
            for i in p.loop_indices:
                if L[i].uv.x < .5: L[i].uv.x += 1
    rag = lathe('rg', [(8, z0 + 214), (9.4, z0 + 236), (10, z0 + 258), (12.4, z0 + 270), (15, z0 + 284), (14, z0 + 300), (17.4, z0 + 316), (13, z0 + 328), (6, z0 + 334), (0, z0 + 331)], 'cloth', 16, 'y')
    for v in rag.data.vertices:
        q = v.co / MM; h = q.z - z0; k = max(0, h - 262) / 70; a = math.atan2(q.y, q.x); w = 1 + k * .42 * math.sin(a * 3 + h * .05) + k * .2 * math.sin(a * 5 - h * .11); v.co.x *= w; v.co.y *= w; v.co.x += k * k * 13 * MM; v.co.z -= k * k * 7 * MM
    fl = pipe('fl', [(13 + 16 * k, z0 + 324 - 46 * k * k, 4 + 9 * k) for k in [i / 7 for i in range(8)]], 6, 'cloth', 8); ch = lathe('ch', [(6.6, z0 + 325), (9.6, z0 + 329), (6, z0 + 336), (0, z0 + 334)], 'char', 12, 'y'); move(ch, 11, -5, 0)
    return [('glass', [g], (0, 0, 0)), ('body', [lb, rag, fl, ch], (0, 0, 0))]
def smoke():
    z0 = -70; can = lathe('cn', [(0, 2), (25, 0), (28.4, 2.4), (28.4, 5), (27.6, 6), (27.6, 126), (28.4, 127), (28.4, 130), (26, 133), (15, 136), (0, 136)], 'olive', 32, 'y'); shift([can], 0, z0, 0); label(can, 'lab_humo', lambda c, n: abs(n[1]) < .3 and z0 + 10 < c[1] < z0 + 125, lambda p: ((math.atan2(p[0], p[2]) / (2 * math.pi)) % 1.0, (p[1] - z0 - 6) / 120)); L = can.data.uv_layers['lab'].data
    for p in can.data.polygons:
        us = [L[i].uv.x for i in p.loop_indices]
        if max(us) - min(us) > .5:
            for i in p.loop_indices:
                if L[i].uv.x < .5: L[i].uv.x += 1
    hd = lathe('hd', [(13, 134), (13, 142), (9.6, 144), (9.6, 158), (7, 162), (0, 162)], 'steel', 18, 'y'); shift([hd], 0, z0, 0); holes = [cyl('ho', 3.2, z0 + 134.4, z0 + 136.8, 'black', 20 * math.cos(a), 20 * math.sin(a), 10, 0, 'y') for a in (.6, 2.2, 3.8, 5.3)]; lv = side('lv', [(-10, z0 + 161), (12, z0 + 163), (22, z0 + 156), (31, z0 + 132), (32.4, z0 + 58), (30.4, z0 + 58), (29, z0 + 131), (20, z0 + 153), (11, z0 + 159.6), (-10, z0 + 158)], 13, 'steel', .6); pin = [cyl('pn', 1.3, -14, 14, 'bright', 2, z0 + 153, 8, 0, 'x'), pipe('rg', [(14 + 11 * math.cos(a) + 11, z0 + 153 + 11 * math.sin(a), 2 + 2 * math.sin(a)) for a in [i / 18 * 2 * math.pi for i in range(18)]], 1.15, 'bright', 8, True)]
    return [('body', [can, hd, *holes, lv], (0, 0, 0)), ('pin', pin, (0, z0 + 153, 2))]
def baton():
    """club along +y, fist at the origin"""
    s = lathe('bt', [(0, -88), (13, -88), (16.4, -85), (16.4, -80), (14.6, -77), (14.2, 58), (16.2, 60), (17.8, 63), (17.8, 68), (15.6, 72), (14.6, 76), (15.4, 300), (16.2, 452), (14.6, 460), (9, 466), (0, 468)], 'poly', 20, 'y'); gr = [lathe('g', [(14.5, y), (15.9, y + 1.2), (15.9, y + 5), (14.5, y + 6.2)], 'rubber', 20, 'y') for y in range(-72, 54, 9)]; lp = pipe('lp', rounded([(0, -78, 12), (6, -102, 40), (14, -170, 34), (4, -190, 6), (-8, -160, -10), (0, -84, -12)], 30), 1.9, 'cloth_dark', 6)
    return [('body', [s, *gr, lp], (0, 0, 0))]
def brick():
    b = boxz('bk', -65, -45, -120, 65, 45, 120, 'clay', 2.4); hs = [boxz('c', -65 + 11 + i * 36.4, -60, -120 + 12 + j * 36.8, -65 + 11 + i * 36.4 + 24, 60, -120 + 12 + j * 36.8 + 25, 'clay_in') for i in range(3) for j in range(6)]; cut(b, *hs); return [('body', [b], (0, 0, 0))]
def cases():
    c9 = lathe('c9', [(0, -9.5), (4.6, -9.5), (4.95, -9.1), (4.95, -8.3), (4.3, -8), (4.3, -7.2), (4.95, -6.6), (4.85, 9.5), (4.5, 9.5), (4.4, -6), (0, -6)], 'brass', 14, 'y'); pr = cyl('pr', 2.1, -9.62, -9.4, 'copper', 0, 0, 10, 0, 'y'); a = lathe('a', [(0, -35), (11, -35), (11.2, -34.2), (11.2, -33), (10.3, -32.6), (10.3, -19), (10.15, -18.6), (0, -18.6)], 'brass', 18, 'y'); h = lathe('h', [(10.1, -19), (10.15, 33), (9.7, 35), (9.0, 35), (8.8, 20), (0, 18)], 'red', 18, 'y'); return [('c9', [('body', [c9, pr], (0, 0, 0))]), ('c12', [('body', [a, h], (0, 0, 0))])]
# ------------------------------------------------------------------ large gear
def shield():
    """riot shield; origin at the forearm grip, +z = towards the threat"""
    n = 20; W = 250; H0, H1 = -430, 470; bm = bmesh.new(); f = lambda x: 92 - x * x / 640
    def ring(o): return [[bm.verts.new(V(-W + 2 * W * i / n, y, f(-W + 2 * W * i / n) + o)) for i in range(n + 1)] for y in (H0, H0 + 18, H1 - 18, H1)]
    A = ring(4); B = ring(0)
    for j in range(3):
        for i in range(n): bm.faces.new((A[j][i], A[j][i + 1], A[j + 1][i + 1], A[j + 1][i])); bm.faces.new((B[j][i], B[j + 1][i], B[j + 1][i + 1], B[j][i + 1]))
    pl = obj('pl', bm, 'glass_clear'); path = [(x, H1, f(x) + 2) for x in range(-W, W + 1, 25)] + [(W, y, f(W) + 2) for y in range(H1 - 25, H0, -45)] + [(x, H0, f(x) + 2) for x in range(W, -W - 1, -25)] + [(-W, y, f(W) + 2) for y in range(H0 + 25, H1, 45)]; rim = pipe('rm', path, 6.5, 'rubber', 8, True)
    bm = bmesh.new(); q = [[bm.verts.new(V(-W + 26 + (2 * W - 52) * i / n, y, f(-W + 26 + (2 * W - 52) * i / n) + 4.8)) for i in range(n + 1)] for y in (150, 262)]
    for i in range(n): bm.faces.new((q[0][i], q[0][i + 1], q[1][i + 1], q[1][i]))
    band = obj('bn', bm, 'paper'); [p.flip() for p in band.data.polygons if p.normal.y > 0]; label(band, 'lab_policia', lambda c, n: True, lambda p: ((224 + p[0]) / 448, (p[1] - 150) / 112)); bk = copy(band); bk.data.flip_normals(); bk.data.transform(Matrix.Translation(V(0, 0, -6))); bk.data.materials.clear(); bk.data.materials.append(bpy.data.materials['poly'])
    plate = boxz('pt', -90, -70, 78, 90, 70, 86, 'poly', 4); hd = pipe('hd', rounded([(-52, -46, 80), (-52, -46, 30), (-52, 46, 30), (-52, 46, 80)], 14), 11, 'rubber', 12); strap = side('sp', [(80, -44), (40, -40), (14, -22), (8, 0), (14, 22), (40, 40), (80, 44), (80, 40), (42, 36), (18, 20), (12, 0), (18, -20), (42, -36), (80, -40)], 60, 'cloth_dark', 1, x=62); bolts = [cyl('b', 7, 88, 97, 'steel', x, y, 12, 2) for x in (-70, 70) for y in (-50, 50)]
    return [('glass', [pl], (0, 0, 0)), ('body', [rim, band, bk, plate, hd, strap, *bolts], (0, 0, 0))]
def helmet():
    """riot helmet around a head: origin = centre of the skull, +z = face"""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=22, radius=1)
    for v in bm.verts: c = v.co.copy(); y = c.z; z = -c.y; x = c.x; v.co = V(x * 118, (y * 128 if y > 0 else y * 150) + 16, z * 138 - 8 + (12 if y < 0 and z < 0 else 0) * y)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (lambda c: (c.y < -.052 and -.092 < c.z < .072 and abs(c.x) < .105 and c.y < -.05) or c.z < -.096)(f.calc_center_median())], context='FACES'); s = obj('sh', bm, 'helmet'); m = s.modifiers.new('s', 'SOLIDIFY'); m.thickness = .006; m.offset = 0; apply(s)
    a0 = 1.28; n = 20; ro = ((-86, 124, 150), (-40, 127, 152), (20, 127, 150), (62, 117, 134), (84, 106, 121)); bm = bmesh.new(); q = [[bm.verts.new(V(rx * math.sin(-a0 + 2 * a0 * i / n), y, rz * math.cos(-a0 + 2 * a0 * i / n) - 7)) for i in range(n + 1)] for y, rx, rz in ro]
    for j in range(len(ro) - 1):
        for i in range(n): bm.faces.new((q[j][i], q[j][i + 1], q[j + 1][i + 1], q[j + 1][i]))
    vs = obj('vs', bm, 'glass_clear'); m = vs.modifiers.new('s', 'SOLIDIFY'); m.thickness = .003; apply(vs); arc = lambda y, rx, rz, r, d=0: pipe('ed', [((rx + d) * math.sin(-a0 + 2 * a0 * i / n), y, (rz + d) * math.cos(-a0 + 2 * a0 * i / n) - 7) for i in range(n + 1)], r, 'rubber', 8); edge = arc(-86, 124, 150, 3.4); top = arc(84, 106, 121, 4.6, 1); piv = [cyl('pv', 17, s_ * 120 - 7, s_ * 120 + 9, 'poly', 34, 30, 18, 3, 'x') for s_ in (-1, 1)] + [side('ar', [(30, -86), (44, -86), (48, 30), (30, 34)], 4, 'poly', 1.4, x=s_ * 122) for s_ in (-1, 1)]; neck = pipe('nk', [(97 * math.cos(a), -88, -10 - 112 * math.sin(a)) for a in [i / 14 * math.pi for i in range(15)]], 9, 'rubber', 8)
    bm = bmesh.new(); k = 10; q = [[bm.verts.new(V(-62 + 124 * i / k, y, math.sqrt(max(0, 1 - ((-62 + 124 * i / k) / 118) ** 2 - ((y - 16) / 130) ** 2)) * 139.6 - 7)) for i in range(k + 1)] for y in (84, 108)]
    for i in range(k): bm.faces.new((q[0][i], q[0][i + 1], q[1][i + 1], q[1][i]))
    bd = obj('bd', bm, 'paper'); [p.flip() for p in bd.data.polygons if p.normal.y > 0]; label(bd, 'lab_policia', lambda c, n: True, lambda p: ((62 + p[0]) / 124, (p[1] - 84) / 24)); return [('body', [s, edge, top, *piv, neck, bd], (0, 0, 0)), ('glass', [vs], (0, 0, 0))]
def cuffs():
    o = []
    for s in (-1, 1): o += [pipe('r', [(s * 46 + 31 * math.cos(a), 27 * math.sin(a), 0) for a in [i / 24 * 2 * math.pi for i in range(24)]], 3.8, 'bright', 8, True), boxz('b', s * 46 - s * 22 - 11, -13, -6, s * 46 - s * 22 + 11, 13, 6, 'bright', 1.6)]
    o += [pipe('c', [(-10 + 10 * i + 7 * math.cos(a), (4.4 * math.sin(a) if i % 2 else 0), (0 if i % 2 else 4.4 * math.sin(a))) for a in [j / 12 * 2 * math.pi for j in range(12)]], 1.5, 'bright', 6, True) for i in range(3)]; return [('body', o, (0, 0, 0))]
def spikes():
    """one metre of a road spike strip"""
    b = [side('bs', [(-55, 0), (-38, 11), (38, 11), (55, 0)], 98, 'rubber', 1.6, x=-450 + i * 100) for i in range(10)]; sp = [lathe('s', [(4.2, 9), (3.6, 14), (.9, 48), (0, 50)], 'bright', 8, 'y', (-475 + i * 50, (-18 if i % 2 else 18))) for i in range(20)]; j = [cyl('j', 5, -500 + i * 100 - 6, -500 + i * 100 + 6, 'steel', z, 5, 8, 0, 'x') for i in range(11) for z in (-26, 26)]; return [('body', [*b, *sp, *j], (0, 0, 0))]
def barrier():
    """crowd-control fence, 2.2 m, sign towards +z"""
    w, h = 1090, 1080; f = pipe('f', rounded([(-w, 160, 0), (-w, h, 0), (w, h, 0), (w, 160, 0), (-w, 160, 0)], 90, 6), 19, 'galva', 12, True); bars = [pipe('b', [(x, 168, 0), (x, h - 8, 0)], 7, 'galva', 8) for x in [-w + 109 * i for i in range(1, 20)]]; ft = [o for s in (-1, 1) for o in (pipe('t', rounded([(s * 860, 170, 0), (s * 860, 40, 0), (s * 860, 14, 60), (s * 860, 12, 330)], 60, 5), 15, 'galva', 10), pipe('t', rounded([(s * 860, 60, 0), (s * 860, 14, -60), (s * 860, 12, -330)], 50, 5), 15, 'galva', 10))]; sg = boxz('sg', -520, 560, 20, 520, 820, 24, 'paper', .6); label(sg, 'lab_nopasar', lambda c, n: abs(n[2]) > .9, lambda p: ((520 + p[0] * (1 if p[2] > 22 else -1)) / 1040, (p[1] - 560) / 260)); return [('body', [f, *bars, *ft, sg], (0, 0, 0))]
def flare(): return [('body', [cyl('f', 11, 0, 210, 'red', 0, 0, 16, 1.4), cyl('c', 12.4, -4, 26, 'poly', 0, 0, 16, 1.4), cyl('t', 7, 209, 224, 'char', 0, 0, 12, 1.6)], (0, 0, 0))]
def radio(): return [('body', [boxz('b', -29, -62, -16, 29, 62, 16, 'poly', 5, 3), boxz('g', -21, -46, 15, 21, -2, 17.4, 'rubber', 1), boxz('d', -20, 14, 15, 20, 42, 17, 'black', .8), cyl('a', 5.4, 60, 172, 'rubber', -18, 0, 12, 2, 'y'), cyl('k', 6.4, 60, 76, 'poly', 6, 0, 14, 1.4, 'y'), cyl('k', 5.4, 60, 72, 'poly', 20, 0, 14, 1.2, 'y'), boxz('p', 28, 0, -9, 32, 34, 9, 'rubber', 1.4)], (0, 0, 0))]
def medbag():
    """orange backpack of the ambulance crew; stands on the ground, front = +z"""
    b = prism('b', rrect(-170, 0, 170, 430, 60, 5), 'orange', 'z', -95, 95, 22, 4); for_ = [prism('p', rrect(-135, 30, 135, 200, 34, 4), 'orange', 'z', 80, 134, 14, 3), prism('p', rrect(-120, 225, 120, 385, 34, 4), 'orange', 'z', 80, 112, 12, 3)]; label(for_[1], 'lab_emergencia', lambda c, n: n[2] > .95, lambda p: ((80 + p[0]) / 160, (p[1] - 225) / 160)); z = [pipe('z', rounded([(-176, 60, 0), (-176, 380, 0), (-120, 437, 0), (120, 437, 0), (176, 380, 0), (176, 60, 0)], 60, 5), 3.4, 'poly', 6)]; h = pipe('h', rounded([(-45, 424, -20), (-45, 474, -20), (45, 474, -20), (45, 424, -20)], 26, 5), 7, 'cloth_dark', 8); st = [side('s', [(-96, 400), (-150, 330), (-170, 200), (-140, 60), (-96, 40), (-96, 50), (-134, 68), (-161, 200), (-142, 326), (-96, 388)], 58, 'cloth_dark', 2, x=x) for x in (-82, 82)]; rf = [prism('r', rrect(-172, 206, 172, 222, 3, 1), 'reflex', 'z', -96.5, 96.5, 0)]; return [('body', [b, *for_, *z, h, *st, *rf], (0, 0, 0))]
def stretcher():
    """wheeled stretcher, head end at +z; patient lies at y 880"""
    y = 800; L = 960; fr = pipe('f', rounded([(-265, y, -L), (-265, y, L), (265, y, L), (265, y, -L), (-265, y, -L)], 90, 5), 15, 'galva', 10, True); mt = boxz('m', -250, y + 8, -930, 250, y + 78, 300, 'vinyl', 22, 3); hd = boxz('h', -250, y + 8, 300, 250, y + 78, 930, 'vinyl', 22, 3); move(hd, rx=-18, at=(0, y + 8, 300)); base = pipe('b', rounded([(-240, 190, -760), (-240, 190, 760), (240, 190, 760), (240, 190, -760), (-240, 190, -760)], 60, 4), 14, 'galva', 10, True); leg = [pipe('l', [(s * 240, 190, a * 700), (s * 250, y, -a * 480)], 12, 'galva', 8) for s in (-1, 1) for a in (-1, 1)]; ax = [pipe('x', [(-240, 495, z), (240, 495, z)], 9, 'steel', 8) for z in (-20, 20)]
    wh = [cyl('w', 78, s * 240 - 16 + 0, s * 240 + 16, 'rubber', z, 80, 24, 5, 'x') for s in (-1, 1) for z in (-740, 740)] + [cyl('wc', 40, s * 240 - 18, s * 240 + 18, 'steel', z, 80, 16, 2, 'x') for s in (-1, 1) for z in (-740, 740)] + [side('wf', [(z - 16, 80), (z - 12, 196), (z + 12, 196), (z + 16, 80)], 50, 'steel', 3, x=s * 240) for s in (-1, 1) for z in (-740, 740)]; rl = [pipe('r', rounded([(s * 282, y, -220), (s * 288, y + 175, -190), (s * 288, y + 175, 240), (s * 282, y, 270)], 50, 4), 9, 'galva', 8) for s in (-1, 1)] + [pipe('r', [(s * 287, y + 90, -204), (s * 287, y + 90, 254)], 7, 'galva', 8) for s in (-1, 1)]; bl = [boxz('bl', -262, y + 76, z - 24, 262, y + 83, z + 24, 'orange', 2) for z in (-520, -40)]; return [('body', [fr, mt, hd, base, *leg, *ax, *wh, *rl, *bl], (0, 0, 0))]
def sheet():
    """white cloth over a body that lies on its back: head at +z"""
    nx, nz = 44, 96; W, L = 620, 1130; bm = bmesh.new(); G = []
    def body(x, z):
        h = 0
        for cx, cz, rx, rz, y in ((0, 760, 88, 125, 205), (0, 420, 215, 270, 232), (0, 40, 180, 260, 200), (-95, -420, 92, 480, 142), (95, -420, 92, 480, 142), (-95, -880, 66, 84, 205), (95, -880, 66, 84, 205), (-285, 180, 62, 340, 96), (285, 180, 62, 340, 96)):
            d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2; h = max(h, y * math.sqrt(max(0, 1 - d)) if d < 1 else 0)
        return h
    H = [[body(-W + 2 * W * i / nx, -L + 2 * L * j / nz) for i in range(nx + 1)] for j in range(nz + 1)]
    for it in range(60):   # cloth hangs between the high points: relax, never below the body
        H = [[max(body(-W + 2 * W * i / nx, -L + 2 * L * j / nz), 0 if i in (0, nx) or j in (0, nz) else (H[j][i - 1] + H[j][i + 1] + H[j - 1][i] + H[j + 1][i]) / 4 * .985 + H[j][i] * 0) for i in range(nx + 1)] for j in range(nz + 1)]
    for j in range(nz + 1):
        r = []
        for i in range(nx + 1):
            x = -W + 2 * W * i / nx; z = -L + 2 * L * j / nz; n = noise.noise(Vector((x * .006, z * .0021, 3))) * 10 + noise.noise(Vector((x * .016 + z * .004, z * .009, 9))) * 7; e = 1 - min(1, H[j][i] / 60); r.append(bm.verts.new(V(x + noise.noise(Vector((z * .006, 1, x * .001))) * 38 * (abs(x) / W) ** 2, max(3, H[j][i] + 7 + n * (.5 + .5 * e) + (4 * math.sin(z * .045 + x * .01) + 5) * e), z + noise.noise(Vector((x * .007, 5, 0))) * 34 * (abs(z) / L) ** 4)))
        G.append(r)
    for j in range(nz):
        for i in range(nx): bm.faces.new((G[j][i], G[j + 1][i], G[j + 1][i + 1], G[j][i + 1]))
    o = obj('sheet', bm, 'linen')
    if o.data.polygons[0].normal.z < 0: o.data.flip_normals()
    return [('body', [o], (0, 0, 0))]
# ---------------------------------------------------------------- fire engine: a body that goes over the box of the ordinary lorry (truck_carguero), hose, nozzle; sign of the depot
def drop(o, pick):
    """removes faces nobody can see; pick(centre in mm, normal)"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); F = []
    for p in bm.faces:
        c = p.calc_center_median() / MM; n = p.normal
        if pick((c.x, c.z, -c.y), (n.x, n.z, -n.y)): F.append(p)
    bmesh.ops.delete(bm, geom=F, context='FACES'); bm.to_mesh(o.data); bm.free(); return o
def shutter(x, y0, y1, z0, z1, s):
    """aluminium roller shutter: slats along z, seen from the side s"""
    n = round((y1 - y0) / 46); h = (y1 - y0) / n; P = []
    for i in range(n): y = y0 + i * h; P += [(x, y), (x + s * 7, y + h * .16), (x + s * 7, y + h * .74), (x, y + h * .94)]
    P += [(x, y1), (x - s * 12, y1), (x - s * 12, y0)]; o = prism('sh', P, 'galva', 'z', z0, z1); drop(o, lambda c, n: abs(n[2]) > .9 or n[0] * s < -.5)
    return [o, cyl('hb', 11, z0 + 90, z1 - 90, 'bright', x + s * 24, y0 + 60, 10, 0), *[boxz('hk', min(x, x + s * 24), y0 + 52, z - 9, max(x, x + s * 24), y0 + 68, z + 9, 'steel', 0) for z in (z0 + 110, z1 - 110)], boxz('lp', min(x, x + s * 16), y0 + 2, z0 + 4, max(x, x + s * 16), y0 + 34, z1 - 4, 'bright', 3)]
BAYS = ((-3790, -2580), (-2500, -1290), (-1210, -20), (60, 1262)); SY = (1062, 2330)
def fire_kit():
    """shell around the box (x ±1117, y 930…3154, z −3885…1338) and over the wind deflector of the cab"""
    red, shut, top, txt, det = [], [], [], [], []
    for s in (1, -1):
        X = lambda a, b: (min(s * a, s * b), max(s * a, s * b)); x0, x1 = X(1119, 1139); sl = boxz('side', x0, 916, -3890, x1, 3172, 1350, 'red', 0); cs = [boxz('c', *[X(1100, 1160)[0], SY[0], a], X(1100, 1160)[1], SY[1], b, 'red', 0) for a, b in BAYS]; cut(sl, *cs); drop(sl, lambda c, n, s=s: n[0] * s < -.5); bevel(sl, 4, 1); red.append(sl)
        for i, (a, b) in enumerate(BAYS):
            if i == 2:   # pump bay: stainless panel with gauges, valves and outlets
                pn = boxz('pp', *[X(1104, 1112)[0], SY[0], a], X(1104, 1112)[1], SY[1], b, 'galva', 0); drop(pn, lambda c, n, s=s: n[0] * s < .5); label(pn, 'lab_pump_panel', lambda c, n: True, lambda p, a=a, b=b, s=s: ((b - p[2]) / (b - a) if s > 0 else (p[2] - a) / (b - a), (p[1] - SY[0]) / (SY[1] - SY[0]))); txt.append(pn); m = (a + b) / 2; W = b - a; Hh = SY[1] - SY[0]
                at = lambda u, v, a=a, b=b, s=s: ((b - u * W) if s > 0 else (a + u * W), SY[1] - v * Hh)
                for u, v, r in ((300 / 1024, 230 / 1100, 172), (724 / 1024, 230 / 1100, 172), *[((170 + k * 228) / 1024, 556 / 1100, 82) for k in range(4)]): z, y = at(u, v); r *= .5 * W / 512 * 1.02 / 2 * 1.02; det.append(pipe('bz', [(s * 1114, y + r * math.cos(t * math.pi / 9), z + r * math.sin(t * math.pi / 9)) for t in range(18)], 7, 'bright', 6, True))
                for k in range(3):
                    z, y = at((170 + k * 228) / 1024, 806 / 1100); det += [cyl('vb', 22, *X(1108, 1130), 'steel', z, y, 14, 2, 'x'), pipe('vl', [(s * 1130, y, z), (s * 1150, y + 8, z), (s * 1172, y + 92, z)], 9, 'bright', 8), lathe('vk', [(0, -20), (17, -14), (21, 0), (17, 14), (0, 20)], ('red', 'yellow', 'blue')[k], 12, 'y', (0, 0))]; move(det[-1], s * 1174, y + 104, z)
                    z, y = at((170 + k * 228) / 1024, 930 / 1100); det += [cyl('oa', 46, *X(1106, 1136), 'bright', z, y, 20, 2, 'x'), cyl('ob', 38, *X(1136, 1196), 'galva', z, y, 20, 3, 'x'), cyl('oc', 47, *X(1168, 1190), 'bright', z, y, 8, 3, 'x')] + ([cyl('od', 41, *X(1196, 1206), 'black', z, y, 18, 0, 'x')] if k else [])
            else: shut += shutter(s * 1111, SY[0], SY[1], a, b, s)
        T = boxz('tx', *[X(1139, 1142)[0], 2500, -3180], X(1139, 1142)[1], 2836, 180, 'red', 0); drop(T, lambda c, n, s=s: n[0] * s < .5); label(T, 'lab_bomberos', lambda c, n: True, lambda p, s=s: ((180 - p[2]) / 3360 if s > 0 else (p[2] + 3180) / 3360, (p[1] - 2500) / 336)); txt.append(T)
        for y, m, h in ((952, 'reflex', 34), (990, 'yellow', 22), (2392, 'reflex', 40)): r = boxz('rf', *[X(1139, 1141.5)[0], y, -3880], X(1139, 1141.5)[1], y + h, 1340, m, 0); drop(r, lambda c, n, s=s: n[0] * s < .5); det.append(r)
        # lockers between and behind the wheels, step below
        for z0, z1 in ((-1560, 1240), (-3740, -2610)):
            lk = boxz('lk', *[X(700, 1113)[0], 446, z0], X(700, 1113)[1], 918, z1, 'red', 14, 2); drop(lk, lambda c, n, s=s: n[0] * s < -.5 or n[1] > .9); red.append(lk); n = 3 if z1 - z0 > 2000 else 1; L = (z1 - z0) / n
            for k in range(n): a, b = z0 + k * L + 34, z0 + (k + 1) * L - 34; p_ = side('ld', rrect(a, 486, b, 884, 26, 3), 8, 'red', 2, x=s * 1116); drop(p_, lambda c, n, s=s: n[0] * s < -.5); red.append(p_); det += [cyl('lh', 24, *X(1118, 1124), 'bright', (a + b) / 2, 800, 16, 1, 'x'), boxz('lt', *[X(1122, 1130)[0], 792, (a + b) / 2 - 22], X(1122, 1130)[1], 808, (a + b) / 2 + 22, 'steel', 2)]
            det.append(boxz('st', *[X(760, 1150)[0], 424, z0 + 10], X(760, 1150)[1], 446, z1 - 10, 'galva', 3))
        for z in (-3300, -2100, -900, 300): det.append(boxz('sm', *[X(1139, 1150)[0], 3080, z - 38], X(1139, 1150)[1], 3118, z + 38, 'amber', 4))
        # rail along the roof
        top += [pipe('rr', rounded([(s * 1090, 3170, -3840), (s * 1090, 3292, -3840), (s * 1090, 3292, 1240), (s * 1090, 3170, 1240)], 60, 4), 17, 'galva', 8)] + [pipe('rp', [(s * 1090, 3170, z), (s * 1090, 3292, z)], 13, 'galva', 6) for z in (-2820, -1800, -780, 240)]
    # rear: shutter, text, chevrons, ladder to the roof
    rr = boxz('rear', -1139, 916, -3908, 1139, 3172, -3888, 'red', 0); cut(rr, boxz('c', -690, 1190, -3950, 690, 2330, -3860, 'red', 0)); drop(rr, lambda c, n: n[2] > .5); bevel(rr, 4, 1); red.append(rr); sh = shutter(0, 1190, 2330, -690, 690, 1); [move(o, ry=90) for o in sh]; [move(o, z=-3882) for o in sh]
    shut += sh
    rt = boxz('rt', -760, 2520, -3912, 760, 2836, -3909, 'red', 0); drop(rt, lambda c, n: n[2] > -.5); label(rt, 'lab_bomberos_front', lambda c, n: True, lambda p: ((760 - p[0]) / 1520, (p[1] - 2520) / 316)); txt.append(rt)
    for a, b in ((-1130, -730), (730, 1130)): ch = boxz('ch', a, 960, -3912, b, 2300, -3909, 'red', 0); drop(ch, lambda c, n: n[2] > -.5); label(ch, 'lab_chevron', lambda c, n: True, lambda p: ((1130 - p[0]) / 2260, (p[1] - 960) / 1340 * 1.35)); txt.append(ch)
    cb = boxz('cb', -690, 930, -3912, 690, 1150, -3909, 'red', 0); drop(cb, lambda c, n: n[2] > -.5); label(cb, 'lab_chevron', lambda c, n: True, lambda p: ((1130 - p[0]) / 2260, (p[1] - 930) / 760)); txt.append(cb)
    det += [pipe('la', rounded([(x, 1010, -3912), (x, 1010, -3990), (x, 3330, -3990), (x, 3330, -3700)], 60, 4), 15, 'galva', 8) for x in (800, 1060)] + [pipe('lr', [(800, y, -3990), (1060, y, -3990)], 12, 'galva', 6) for y in range(1130, 3260, 290)] + [boxz('rl', x - 90, 2960, -3936, x + 90, 3080, -3909, 'poly', 10) for x in (-900, 560)] + [boxz('rg', x - 74, 2974, -3940, x + 74, 3066, -3935, 'white', 3) for x in (-900, 560)]
    # front of the body, housing above the cab
    fr = boxz('fr', -1139, 2340, 1346, 1139, 3172, 1362, 'red', 6, 1); red.append(fr); hs = side('hs', [(1355, 2290), (1355, 3172), (1840, 3172), (2230, 3010), (2372, 2690), (2364, 2410), (2300, 2330)], 1852, 'red', 34, 0, 3); drop(hs, lambda c, n: n[2] < -.9); red.append(hs)
    P0, P1 = (2372, 2690), (2230, 3010); q = Vector((P1[0] - P0[0], P1[1] - P0[1])); L = q.length; q.normalize(); nn = (q.y, -q.x); f = lambda t, d: (P0[0] + q.x * t + nn[0] * d, P0[1] + q.y * t + nn[1] * d); tb = side('ht', [f(36, 3), f(L - 24, 3), f(L - 24, 1), f(36, 1)], 1340, 'red', 0); H = L - 60; label(tb, 'lab_bomberos_front', lambda c, n: n[2] > .5, lambda p: ((670 + p[0]) / 1340, ((p[2] - P0[0]) * q.x + (p[1] - P0[1]) * q.y - 36) / H)); txt.append(tb); det.append(boxz('gh', -500, 2470, 2352, 500, 2600, 2374, 'poly', 6)); det += [boxz('gs', -486, 2484 + k * 26, 2370, 486, 2494 + k * 26, 2384, 'steel', 1) for k in range(5)]
    # roof: deck, ladder, suction hoses, monitor, base of the light bar
    dk = boxz('dk', -1139, 3158, -3908, 1139, 3174, 1362, 'galva', 0); drop(dk, lambda c, n: n[1] < .5); top.append(dk)
    for y, x in ((3262, 0),): top += [boxz('lr', x + k * 420 - 22, y + j * 92, -3860, x + k * 420 + 22, y + j * 92 + 74, 780, 'bright', 5) for k in (-.5, .5) for j in (0, 1)] + [cyl('lg', 14, x - 200, x + 200, 'bright', z, y + 37 + j * 92, 8, 0, 'x') for j in (0, 1) for z in range(-3720, 760, 300)] + [boxz('lb', -300, 3174, z - 30, 300, y, z + 30, 'steel', 4) for z in (-3200, -1400, 400)]
    top += [cyl('sh', 62, -3600, 900, 'black', x, 3240, 14, 0) for x in (560, 712)] + [cyl('sc', 74, z, z + 90, 'bright', x, 3240, 14, 4) for x in (560, 712) for z in (-3690, 890)] + [boxz('hc', -960, 3174, -3300, -420, 3330, 300, 'red', 26, 2), cyl('mb', 90, 3174, 3260, 'steel', -690, 780, 20, 6, 'y'), *[cyl('mt', 44, 3260, 3420, 'bright', -690, 780, 16, 4, 'y')], pipe('mn', [(-690, 3400, 700), (-690, 3440, 820), (-690, 3560, 1160)], 38, 'red', 12), lathe('mz', [(36, 0), (46, 20), (52, 120), (44, 130), (40, 60)], 'poly', 16, 'z', (0, 0))]; move(top[-1], -690, 3556, 1140, rx=-19)
    bar = [boxz('bb', -640, 3172, 1500, 640, 3196, 1740, 'poly', 8), boxz('bm', -120, 3196, 1512, 120, 3282, 1728, 'poly', 12), *[boxz('be', s * 640 - 9, 3190, 1508, s * 640 + 9, 3276, 1732, 'poly', 6) for s in (-1, 1)], boxz('bt', -640, 3276, 1508, 640, 3288, 1732, 'poly', 5)]; det += bar
    return [('red', red, (0, 0, 0)), ('shut', shut, (0, 0, 0)), ('top', top, (0, 0, 0)), ('text', txt, (0, 0, 0)), ('det', det, (0, 0, 0))]
def beacon():
    """lamps of the bar, one side at a time; same frame as fire_kit"""
    R = []
    for nm, s in (('beacon_l', 1), ('beacon_r', -1)): a, b = sorted((s * 128, s * 628)); R.append((nm, [('body', [boxz('b', a, 3197, 1516, b, 3274, 1724, 'lens_red', 12, 2)], (0, 0, 0))]))
    return R
def fire_door(): o = boxz('d', -230, -230, 0, 230, 230, 2.2, 'red', 0); drop(o, lambda c, n: n[2] < .5); label(o, 'lab_bomberos_door', lambda c, n: True, lambda p: ((230 + p[0]) / 460, (p[1] + 230) / 460)); return [('body', [o], (0, 0, 0))]
def hose():
    """half a metre of filled hose on the ground, along z"""
    return [('body', [cyl('h', 27, -262, 262, 'linen', 0, 25, 12, 0, 'z', 24)], (0, 0, 0))]
def nozzle():
    """pistol-grip branch: origin in the fist, +z = jet. The hose itself is drawn by the game (rescue/hose.ts)"""
    b = [lathe('b', [(24, -70), (27, -60), (27, 30), (33, 44), (33, 86), (29, 96), (29, 118)], 'bright', 22, 'z', (0, 84)), lathe('r', [(38, 118), (45, 124), (45, 146), (41, 152), (45, 158), (45, 182), (39, 190), (30, 190), (26, 170)], 'rubber', 24, 'z', (0, 84)), lathe('t', [(26, 172), (12, 168), (0, 168)], 'black', 16, 'z', (0, 84)), lathe('c', [(33, -122), (37, -116), (37, -78), (31, -70)], 'galva', 22, 'z', (0, 84))]
    g = side('g', [(-20, 62), (26, 62), (22, 10), (16, -40), (10, -62), (-26, -60), (-24, -20), (-26, 30)], 32, 'poly', 9, 0, 3); h = pipe('h', rounded([(-40, 84, 18), (-44, 118, 4), (-40, 158, -22), (40, 158, -22), (44, 118, 4), (40, 84, 18)], 20, 4), 7.5, 'yellow', 8); lg = [boxz('l', s * 38 - 8, 76, -108, s * 38 + 8, 92, -90, 'galva', 3) for s in (-1, 1)]
    return [('body', [*b, g, h, *lg], (0, 0, 0))]
def depot_sign():
    p = [boxz('p', s * 700 - 30, 0, -30, s * 700 + 30, 2260, 30, 'galva', 4) for s in (-1, 1)] + [boxz('f', s * 700 - 95, 0, -95, s * 700 + 95, 12, 95, 'steel', 2) for s in (-1, 1)] + [boxz('c', s * 700 - 32, 2260, -32, s * 700 + 32, 2272, 32, 'poly', 2) for s in (-1, 1)]; b = boxz('b', -760, 1230, 31, 760, 2230, 45, 'galva', 2); label(b, 'lab_depot', lambda c, n: n[2] > .9, lambda q: ((760 + q[0]) / 1520, (q[1] - 1230) / 1000)); return [('body', [*p, b], (0, 0, 0))]
SMALL = {'service_pistol': pistol, 'smg': smg, 'pump_shotgun': shotgun, 'stun_gun': stungun, 'fire_bottle': bottle, 'smoke': smoke, 'baton': baton, 'brick_single': brick, 'flare': flare, 'radio': radio, 'cuffs': cuffs}
LARGE = {'shield': shield, 'helmet_riot': helmet, 'spikes': spikes, 'barrier': barrier, 'medbag': medbag, 'stretcher': stretcher, 'sheet': sheet}
# own texture set, loaded when a fire engine or the depot is near
VEHICLE = {'fire_kit': fire_kit, 'beacon': beacon, 'fire_door': fire_door, 'hose': hose, 'nozzle': nozzle, 'depot_sign': depot_sign}
