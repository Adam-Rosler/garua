"""Interface fonts: limit the variable axes to what the UI uses, subset to Latin, write WOFF2 + licence texts to public/fonts.
tools/.venv/bin/python tools/ui/fonts_build.py"""
import os, shutil
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); S = R + '/assets_src/ui/fonts/'; O = R + '/public/fonts/'; os.makedirs(O, exist_ok=True)
U = list(range(0x20, 0x7f)) + list(range(0xa0, 0x180)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2022, 0x2026, 0x2030, 0x2032, 0x2033, 0x2039, 0x203a, 0x2044, 0x20ac, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2196, 0x2197, 0x2198, 0x2199, 0x2212, 0x2215, 0x2248, 0x2260, 0x2264, 0x2265, 0x25cf, 0x2713, 0x2205, 0x00d7, 0x2009, 0x202f, 0x2007, 0x2070, 0x00b9, 0x00b2, 0x00b3]
JOBS = [('Archivo-VF.ttf', 'garua-text.woff2', {'wdth': (62, 100), 'wght': (300, 900)}, ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'case', 'tnum', 'pnum', 'lnum', 'frac', 'ordn', 'sups', 'zero', 'rvrn']),
        ('Anybody-VF.ttf', 'garua-poster.woff2', {'wdth': (50, 100), 'wght': (500, 900)}, ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'case', 'tnum', 'pnum']),
        ('Newsreader-VF.ttf', 'garua-press.woff2', {'opsz': (12, 60), 'wght': (400, 700)}, ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'case', 'tnum', 'pnum', 'rvrn']),
        ('Newsreader-Italic-VF.ttf', 'garua-press-italic.woff2', {'opsz': 16, 'wght': (400, 600)}, ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'case', 'rvrn'])]
for src, dst, lim, feats in JOBS:
    f = TTFont(S + src); f = instancer.instantiateVariableFont(f, lim)
    for g in f.getGlyphOrder():
        if g not in f['gvar'].variations: f['gvar'].variations[g] = []
    o = subset.Options(); o.layout_features = feats; o.flavor = 'woff2'; o.hinting = False; o.name_IDs = ['*']; o.notdef_outline = True; o.glyph_names = False
    s = subset.Subsetter(o); s.populate(unicodes=U); s.subset(f); f.flavor = 'woff2'; f.save(O + dst)
    print(dst, os.path.getsize(O + dst) // 1024, 'KB', [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in f['fvar'].axes])
for n in ('Archivo', 'Anybody', 'Newsreader'): shutil.copy(S + n + '-OFL.txt', O + n + '-OFL.txt')
