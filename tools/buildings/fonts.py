"""Subsets the open typefaces of the shop signs. usage: python -I tools/buildings/fonts.py <folder with the original ttf files>
Originals: github.com/google/fonts (ofl/*). The subsets carry neutral family names (OFL: reserved font names are not used for modified versions)."""
import sys, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/tex/buildings/fonts')
U = list(range(0x20, 0x7f)) + list(range(0xa0, 0x100)) + [0x131, 0x152, 0x153, 0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x20ac, 0x2116]
F = {'anton': ('poster', None), 'oswald': ('cond', {'wght': 600}), 'pacifico': ('script', None), 'lobster2': ('italic', None), 'alfa': ('slab', None), 'abril': ('didone', None), 'cinzel': ('roman', {'wght': 600}), 'righteous': ('retro', None), 'montserrat': ('sans', {'wght': 600}), 'bungee': ('block', None), 'limelight': ('deco', None), 'tiltneon': ('tube', {'XROT': 0, 'YROT': 0}), 'fredoka': ('round', {'wdth': 100, 'wght': 600}), 'archivoblack': ('heavy', None), 'kaushan': ('brush', None), 'chango': ('fat', None), 'caveatbrush': ('hand', None), 'josefin': ('light', {'wght': 400})}
os.makedirs(out, exist_ok=True)
for f, (name, ax) in F.items():
    t = TTFont(os.path.join(src, f + '.ttf'))
    if ax: t = instancer.instantiateVariableFont(t, ax)
    o = subset.Options(); o.layout_features = ['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl']; o.name_IDs = []; o.notdef_outline = True; o.hinting = False; o.drop_tables += ['GSUB'] if f in ('tiltneon',) else []
    s = subset.Subsetter(o); s.populate(unicodes=U); s.subset(t)
    for i, v in ((1, 'sg-' + name), (2, 'Regular'), (4, 'sg-' + name), (6, 'sg-' + name), (13, 'SIL Open Font License 1.1'), (14, 'https://openfontlicense.org')):
        t['name'].setName(v, i, 3, 1, 0x409)
    t.flavor = 'woff2'; p = os.path.join(out, name + '.woff2'); t.save(p); print(name, os.path.getsize(p))
