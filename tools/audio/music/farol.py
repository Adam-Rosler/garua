"""Farol 104.7 - lo-fi, jazz and bossa for the small hours. All themes original."""
from lib import *
ST = 'farol'


def rhythm(s, seed, piano=-21., bass=-19.5, kit=-21., rev=.12, pn=-.05):
    s.track('pno', Piano(seed), lv=piano, rev=rev, eq=[('hp', 70, .7), ('peak', 350, .9, -2), ('peak', 3000, .8, 1.5)], pan=pn); s.track('bass', upright(seed + 1), lv=bass, fx=lambda x: conv(x, body_ir('upright'))[:len(x)], mono=True, eq=[('peak', 85, .8, 1.5), ('peak', 850, .8, 3)], rev=.05, comp=dict(thr=-24, ratio=2.2, att=.015, rel=.15)); s.track('kit', Kit(seed + 2), lv=kit, rev=rev, eq=[('hs', 7000, .7, 1.5)])


def ride(s, b, n, v=1., brushes=False, hat=True, feather=.5):
    for k in range(n):
        if brushes: s.beat('kit', b + k, {'swirl_long': 'x.x.x.x.', 'brush': '..x...xo', 'hat_pedal': '..x...x.', 'kick_jazz': 'o...o...'}, .5, 1, v, human=7)
        else:
            c = k % 4; s.beat('kit', b + k, {'ride': 'x.xox.xo' if c != 3 else 'x.xox.xx', 'hat_pedal': '..x...x.' if hat else '........', 'kick_jazz': ',.,.,.,.' if feather else '........', 'ghost': ['.......,', '...,....', '.....,..', '...,..,x'][c]}, .5, 1, v, human=5)


def cafe():
    s = M('cafe', 76, 4, 151, swing=.16, swing_unit=.25, tail=3.5)
    s.track('rh', TinePiano(152), lv=-19., fx=lambda x: tremolo(chorus(tanh_sat(x * 2, 1.4) / 1.6, .7, 2., 10, .3), 1.27, .28, .5), rev=.14, eq=[('hp', 90, .7), ('hs', 5000, .7, -2)]); s.track('bass', upright(153), lv=-19, fx=lambda x: conv(x, body_ir('upright'))[:len(x)], mono=True, eq=[('peak', 80, .8, 2), ('hs', 2500, .7, -3)]); s.track('kit', Kit(154), lv=-18.5, rev=.05, comp=dict(thr=-20, ratio=3, att=.01, rel=.12), fx=lambda x: tape(x * 2, 1.8) / 1.8); s.track('g', electric(155, .3, 5000), lv=-22, pan=.3, fx=lambda x: amp(x, 1.4, 0, 0, -3, 'twin', 0, 3), dly=.18, rev=.16); s.track('pad', preset('warmpad', 156), lv=-29, rev=.2); s.track('fl', Line('flute', 7), lv=-23, pan=-.25, rev=.28, dly=.12)
    A = 'Fm9 | Bb13 | Ebmaj9 | Abmaj7#11 | Dbmaj9 | C7b13 | Fm9 | C7alt'; D = {'kick_lofi': 'x..x......x..x..', 'snare_lofi': '....x.......x...', 'hat_lofi': 'x.xxx.xxx.xxx.xx'}; D2 = {'kick_lofi': 'x..x......xx....', 'snare_lofi': '....x.......x..o', 'hat_lofi': 'x.xxx.xxx.xxx...', 'hat_open_lofi': '..............x.'}
    dr = lambda b, n, v=1.: [s.beat('kit', b + k, D2 if k % 4 == 3 else D, .25, 1, v, human=6, late={'snare_lofi': 14, 'hat_lofi': 5}) for k in range(n)]
    cp = ['X-------..x.....', '..X-----....x...', 'X-------..x..x..', '...X----........']; bs = 'R - - . . . 5 - . 8 - . 7 - b .'
    m1 = """R:.5 C5:.5 Eb5:.5 G5h:.5 F5:1 Eb5h:.5 C5:.5 | D5:1.5 C5h:.5 G4:2 | R:.5 Bb4:.5 D5:.5 F5h:.5 G5:1 F5h:.5 D5:.5 | C5:.5 D5h:.5 Bb4v:3 | R:.5 F5:.5 Ab5:.5 C6h:.5 Bb5:.5 Ab5h:.5 F5:.5 Eb5h:.5 | E5:1 C5:.5 Ab4h:.5 G4:2 | C5:.5 Eb5h:.5 F5:.5 Ab5h:.5 G5v:2 | R:2 Ab4:.5 Bb4h:.5 Db5:.5 E5h:.5"""
    i0 = s.section('intro', 4); s.harm(i0, 'Fm9 | Bb13 | Dbmaj9 | C7b13'); s.comp('rh', i0, 4, 'X---------------', .25, 60, 5, .5, dur=3.4); s.play('g', i0 + 2, 'R:2 C5:.5 Eb5h:.5 F5:.5 G5h:.5 | Ab5b:1 G5:.5 E5h:.5 C5v:2', .5)
    a = s.section('A', 8); s.harm(a, A); dr(a, 8); s.comp('rh', a, 8, cp, .25, 60, 4, .5, dur=.5); s.riff('bass', a, 8, bs, .7)
    b = s.section('guitar', 8); s.harm(b, A); dr(b, 8); s.comp('rh', b, 8, cp, .25, 60, 4, .5, dur=.5); s.riff('bass', b, 8, bs, .72); s.play('g', b, m1, .7, late=12); s.pad('pad', b, 8, 58, 4, .4)
    c = s.section('B', 8); s.harm(c, 'Dbmaj9 | Dbmaj9 | Cm9 | F7b9 | Bbm9 | Eb13 | Abmaj9 | Gm7b5 C7b13'); dr(c, 8); s.comp('rh', c, 8, ['X-------..x..x..', '..X---..x.......'], .25, 62, 4, .52, dur=.5); s.riff('bass', c, 8, 'R - - - . . 5 - 8 - . R - . b .', .72); s.pad('pad', c, 8, 60, 4, .45); s.play('fl', c, 'F5:2 Ab5h:1 C6h:1 | Bb5:1.5 Ab5h:.5 F5v:2 | Eb5:1.5 G5h:.5 Bb5:1 G5:1 | A5:1 Gb5:1 Eb5v:2 | Db5:1 F5h:1 Ab5:1.5 C6h:.5 | Bb5:1 G5:1 C5v:2 | Eb5:1 G5h:1 Bb5:2 | Db6:1 Bb5:1 Ab5:1 E5:1', .6, late=10)
    d = s.section('rhodes solo', 8); s.harm(d, A); dr(d, 8); s.comp('rh', d, 8, ['X-------........', '..X-----........'], .25, 55, 3, .42, dur=.5); s.riff('bass', d, 8, bs, .74); s.play('rh', d, improv(s, d, 8, lambda c: scale('F', 'harm') if c.root == 0 else scale('F', 'dorian') if c.root in (5, 10) else scale('F', 'minor'), 67, 87, 12, [[.25] * 4, [.5, .5], [.5, .25, .25], [.25, .25, .5], [1.]], .22, .5), .62, late=10); s.pad('pad', d, 8, 58, 4, .35)
    e = s.section('A2', 8); s.harm(e, A); dr(e, 8); s.comp('rh', e, 8, cp, .25, 60, 4, .52, dur=.5); s.riff('bass', e, 8, bs, .74); s.play('g', e, m1, .72, late=12); s.play('fl', e, diatonic(mel(m1)[0], scale('F', 'minor'), 2), .42, late=8); s.pad('pad', e, 8, 60, 4, .42)
    o = s.section('out', 4); s.harm(o, 'Fm9 | Bb13 | Dbmaj9 | Fm9'); s.beat('kit', o, D, .25, 2, .8, late={'snare_lofi': 14}); s.comp('rh', o, 4, 'X---------------', .25, 60, 5, .45, dur=3.4); s.play('g', o + 2, 'R:1 F5:.5 Eb5h:.5 C5:.5 Ab4h:.5 F4:1 | C5~v:4', .5)
    x = s.render(dict(rev='room', hp=200), (60 / 76 * .75, .38, 'pp')); n = len(x); y = lofi(x, 3, 1.) + vinyl(n, np.random.default_rng(8), 1.1, .9) * .5 * db(-14 - -14); return dict(audio=trim_tail(master(y, -15, 1.25, -.3, 2.2, curve='dark', low=1.)), title='Cafe de Domingo', artist='Pasaje Ocharan', station=ST, bpm=76, key='F minor', form=s.mark, note='Lo-fi hip hop: tine piano ninths, swung dusty kit, upright, clean guitar theme, flute shadow; wow, tape and vinyl surface.')


def faro():
    s = M('faro', 58, 4, 163, swing=.33, swing_unit=.5, tail=5.5, tempo=[(0, 56), (4, 58), (30, 58), (36, 50)]); rhythm(s, 163, -20.5, -20, -25, .20); s.track('tp', Line('harmon', 166), lv=-17.5, pan=.05, rev=.30, dly=.05); s.track('str', Strings(167, 5), lv=-27, rev=.35)
    A = 'Cm9 | Abmaj7 | Dm7b5 | G7alt | Cm9 | Fm9 | Bb13 | Ebmaj9 | Abmaj7 | Dm7b5 | G7b9 | Cm9 | Abmaj7 | G7alt | Cm9 | G7alt'
    m1 = """R:1 G4:.5 C5h:.5 Eb5v:1.5 D5h:.5 | C5v:3 Eb5:.5 F5h:.5 | Ab5v:2 G5h:.5 F5:.5 D5:1 | Eb5:1 Db5h:.5 B4:.5 Ab4v:2 | R:.5 G4:.5 Bb4:.5 D5h:.5 G5v:2 | F5:1 Eb5h:.5 C5:.5 Ab4:1 C5:1 | D5:1.5 C5h:.5 G4v:2 | F5:1 D5h:.5 Bb4:.5 G4v:2 |
            R:.5 C5:.5 Eb5:.5 G5h:.5 C6v:2 | Bb5:.5 Ab5h:.5 F5:1 D5v:2 | Ab5:1 F5h:.5 D5:.5 B4:1 F5:1 | Eb5:1.5 D5h:.5 C5v:2 | R:1 C5:.5 Eb5h:.5 G5:1 Ab5:1 | F5:.5 Eb5h:.5 Db5:.5 B4:.5 Eb5v:2 | D5:1 C5v:3 | R:4"""
    i0 = s.section('intro', 4); s.harm(i0, 'Cm9 | Abmaj7 | Dm7b5 | G7alt'); s.comp('pno', i0, 4, 'X-------', .5, 60, 5, .42, dur=3.2, spread=19); s.play('pno', i0, 'R:2 G5:.5 Eb5:.5 D5:.5 C5:.5 | R:1 Eb6:.5 C6:.5 G5:2 | R:2 F5:.5 Ab5:.5 C6:1 | B5:1 Eb6:1 Db6:.5 B5:.5 Ab5:1', .42); s.play('bass', i0, 'C2:4 | Ab1:4 | D2:4 | G1:4', .55)
    a = s.section('tema', 16); s.harm(a, A); ride(s, a, 16, .8, True); s.walk('bass', a, 16, .6, two=True); s.comp('pno', a, 16, ['X-----x.', '..X---..', 'X-----x.', '...X----'], .5, 60, 4, .42, dur=1.2, spread=17); s.play('tp', a, m1, .62)
    b = s.section('piano', 8); s.harm(b, 'Cm9 | Abmaj7 | Dm7b5 | G7alt | Cm9 | Fm9 | Bb13 | Ebmaj9'); ride(s, b, 8, .85, True); s.walk('bass', b, 8, .62, two=False); s.comp('pno', b, 8, ['X---....', '..X-....'], .5, 53, 3, .36, dur=1.0); s.play('pno', b, improv(s, b, 8, lambda c: scale('C', 'harm') if c.root in (7, 2) else scale('C', 'minor'), 68, 91, 17, [[.5, .5], [.5, 1 / 3, 1 / 3, 1 / 3] if False else [.5, .25, .25], [.25] * 4, [1.], [1.5, .5]], .28, .4), .6); s.pad('str', b, 8, 60, 4, .3)
    c = s.section('tema 2', 8); s.harm(c, 'Abmaj7 | Dm7b5 | G7b9 | Cm9 | Abmaj7 | G7alt | Cm9 | Cm9'); ride(s, c, 7, .85, True); s.walk('bass', c, 7, .6, two=True); s.comp('pno', c, 7, ['X-----x.', '..X---..'], .5, 60, 4, .42, dur=1.2); q = mel(m1)[0]; s.play('tp', c, [(z - 32, m, d, o) for z, m, d, o in q if z >= 32], .68); s.pad('str', c, 8, 62, 5, .42)
    x = s.render(dict(rev='chamber', hp=160), (60 / 58 * .5, .25, 'pp')); return dict(audio=trim_tail(master(x, -16, 1.08, 0, 1.6, curve='acoustic', low=1.), -62, 1.), title='Faro Apagado', artist='Cuarteto Baja Policia', station=ST, bpm=58, key='C minor', form=s.mark, note='Noir ballad: harmon-muted trumpet, brushes, two-beat bass, altered dominants; piano half-chorus with string bed.')


def gato():
    s = M('gato', 150, 3, 173, swing=.28, swing_unit=.5, tail=4.); rhythm(s, 173, -19.5, -19.5, -21.5, .12, -.2); s.track('vib', Mallet(176, kind='vibes'), lv=-19, pan=.25, rev=.18)
    A1 = 'Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7b9 | Gm7 | C7'; A2 = 'Fmaj7 | Fmaj7 | Gm7 | C7 | Am7 | D7b9 | Gm7 C7:1 | F6'; B = 'Bbmaj7 | Bbm6 | Am7 | Abdim7 | Gm7 | C7 | F69 | F7'
    m1 = """C5:1 E5:.5 G5h:.5 A5:1 | G5:2 E5:1 | F5:1 D5:.5 Bb4h:.5 D5:1 | E5v:3 | C5:1 E5:.5 G5h:.5 C6:1 | A5:1.5 F#5:.5 Eb5:1 | D5:.5 F5h:.5 A5:1 Bb5:1 | G5v:3"""; m2 = """C5:1 E5:.5 G5h:.5 A5:1 | G5:2 E5:1 | F5:1 D5:.5 Bb4h:.5 D5:1 | E5v:3 | C5:1 E5:.5 G5h:.5 C6:1 | A5:.5 F#5h:.5 Eb5:.5 C5h:.5 A4:1 | Bb4:.5 D5h:.5 F5:1 E5:1 | F5v:3"""; mb = """D5:1 F5:.5 A5h:.5 D6:1 | Db6:1.5 Bb5:.5 G5:1 | C6:1 G5:.5 E5h:.5 C5:1 | B4:1 D5:1 F5:1 | Bb5:1.5 A5h:.5 F5:1 | G5:.5 E5h:.5 D5:1 Bb4:1 | A4:1 D5:.5 G5h:.5 C6:1 | A5:1 Eb5:1 C5:1"""
    def w(b, n, v=1., stick=True): 
        for k in range(n): s.beat('kit', b + k, {'ride' if stick else 'brush': 'x.x.xo' if k % 2 else 'x...xo', 'hat_pedal': '..x...', 'kick_jazz': 'o.....' if k % 4 else 'x.....', 'ghost': '...,..' if k % 4 == 2 else '......'}, .5, 1, v, human=6)
    cw = ['x..x..', '..x...', 'x....x', '...x..']
    i0 = s.section('intro', 8); s.harm(i0, 'Gm7 | C7 | Gm7 | C7', 2); s.riff('bass', i0, 8, 'R - 5', .6, step=1.); w(i0 + 4, 4, .7, False); s.comp('pno', i0, 8, ['x..x..', '..x..x'], .5, 60, 4, .45, dur=.3)
    p = i0 + 8
    for nm, txt, m in (('A1', A1, m1), ('A2', A2, m2), ('B', B, mb), ('A3', A2, m2)): b = s.section(nm, 8); s.harm(b, txt); w(b, 8, .85, False); s.riff('bass', b, 8, 'R - 5', .66, step=1.) if nm != 'B' else s.walk('bass', b, 8, .66); s.comp('pno', b, 8, cw, .5, 60, 4, .45, dur=.35); s.play('vib', b, m, .72)
    c = s.section('piano solo', 32); [s.harm(c + 8 * k, t) for k, t in enumerate((A1, A2, B, A2))]; w(c, 32, .95); s.walk('bass', c, 32, .72); s.comp('pno', c, 32, ['x.....', '...x..', '.....x', '..x...'], .5, 53, 3, .38, dur=.3); s.play('pno', c, improv(s, c, 32, lambda k: scale('F', 'major') if k.sym not in ('D7b9', 'Bbm6', 'Abdim7', 'F7') else ([(k.root + i) % 12 for i in ([0, 1, 4, 5, 7, 8, 10] if k.sym == 'D7b9' else [0, 2, 3, 5, 7, 9, 11] if k.sym == 'Bbm6' else [0, 2, 3, 5, 6, 8, 9, 11] if 'dim' in k.sym else [0, 2, 4, 5, 7, 9, 10])]), 65, 91, 29, [[.5] * 2, [.5, .5, .5, .5], [1.], [1.5], [.5, 1.]], .16, .5), .74)
    p = 0
    for nm, txt, m in (('B2', B, mb), ('A4', A2, m2)): b = s.section(nm, 8); s.harm(b, txt); w(b, 8, .95); s.walk('bass', b, 8, .7); s.comp('pno', b, 8, cw, .5, 60, 4, .48, dur=.35); s.play('vib', b, m, .8); s.play('pno', b, transpose(mel(m)[0], 12), .4)
    o = s.section('tag', 6); s.harm(o, 'Gm7 | C7 | Am7 | D7b9 | Gm7 C7:1 | Fmaj9'); w(o, 5, .8, False); s.riff('bass', o, 5, 'R - 5', .62, step=1.); s.comp('pno', o, 5, cw, .5, 60, 4, .42, dur=.35); s.play('vib', o, 'Bb4:.5 D5h:.5 F5:1 E5:1 | R:3 | C5:.5 E5h:.5 G5:1 F#5:1 | R:3 | Bb4:.5 D5h:.5 F5:1 E5:1 | [A4 C5 E5 G5]~:3', .6); s.play('bass', o + 5, 'F1~:3', .6); s.play('pno', o + 5, '[F3 E4 A4]:3', .4)
    x = s.render(dict(rev='studio', hp=160)); return dict(audio=trim_tail(master(x, -15, 1.08, .2, 1.6, curve='acoustic', low=1.)), title='Vals para una Gata', artist='Trio Kennedy', station=ST, bpm=150, bpb=3, key='F major', form=s.mark, note='Jazz waltz for the park cats: vibraphone theme (AABA), full piano chorus, walking bass, tag ending.')


def bossa():
    s = M('bossa', 132, 4, 181, tail=4.); ir = body_ir('classical'); s.track('g', nylon(182, 1.), lv=-20, pan=-.28, fx=lambda x: conv(x, ir)[:len(x)], rev=.12, eq=[('hp', 90, .7), ('peak', 2500, .9, 2)]); s.track('bass', upright(183), lv=-20, fx=lambda x: conv(x, body_ir('upright'))[:len(x)], mono=True, eq=[('peak', 85, .8, 1.5), ('peak', 850, .8, 3)]); s.track('kit', Kit(184), lv=-24, rev=.12); s.track('fl', Line('flute', 185), lv=-18, pan=.1, rev=.24); s.track('rh', TinePiano(186), lv=-25, pan=.35, rev=.15, fx=lambda x: tremolo(x, 1.6, .25, .5)); s.track('str', Strings(187, 5), lv=-27, rev=.3)
    A = 'Dm9 | G13 | Cmaj9 | A7b13 | Dm9 | G13 | Em7b5 | A7b9 | Dm9 | G13 | Cmaj9 | A7b13 | Dm9 | G7b9 | C69 | C69'; B = 'Fm9 | Bb13 | Ebmaj9 | Ebmaj9 | Dm7b5 | G7b9 | Cmaj9 | A7b13'
    m1 = """R:.5 E5:1 F5h:.5 A5:1.5 C6h:.5 | B5:1.5 A5h:.5 E5v:2 | R:.5 G5:1 B4:.5 D5:1.5 E5h:.5 | C#5:1.5 F5h:.5 E5v:2 | R:.5 F5:1 E5h:.5 D5:1 A4:1 | B4:.5 D5:1 F5h:.5 E5v:2 | R:.5 G5:1 Bb5h:.5 D6:1 Bb5:1 | A5:.5 G5h:.5 Bb4:.5 C#5h:.5 E5v:2 |
            R:.5 E5:1 F5h:.5 A5:1.5 C6h:.5 | B5:1.5 A5h:.5 E5v:2 | R:.5 G5:1 B5h:.5 D6:1.5 E6h:.5 | C#6:1 A5:1 F5v:2 | R:.5 F5:1 A5h:.5 C6:1 A5:1 | Ab5:1.5 F5h:.5 D5:1 B4:1 | C5:.5 E5h:.5 G5v:3 | R:4"""
    m2 = """C6v:2 Ab5:1 G5h:1 | F5:1.5 D5h:.5 G5v:2 | G5v:2 F5:1 D5h:1 | Bb4v:3 R:1 | F5:1 Ab5h:1 C6:1 D6h:1 | B5:1.5 Ab5h:.5 F5v:2 | E5:1 G5h:1 B5:1 D6h:1 | C#6:1.5 Bb5h:.5 F5v:2"""
    def bs(b, n, v=.55):
        g = s.tr['g']['inst']
        for k in range(n):
            for q, w_ in ((0, 'p'), (.5, 'c'), (1.5, 'c'), (2, 'P'), (2.5, 'c'), (3, 'c')) if k % 2 == 0 else ((0, 'p'), (0, 'c'), (1, 'c'), (2, 'P'), (2.5, 'c'), (3.5, 'c')):
                c = s.at(b + k, q); fr = frets(c, 3 if ch(c).root in (7, 9, 0, 10) else 4); idx = [j for j, f in enumerate(fr) if f is not None]
                if w_ in 'pP': j = idx[0] if w_ == 'p' else (idx[1] if len(idx) > 4 else idx[0]); g.note(s.t(b + k, q) + s.h(4), T.STD[j] + fr[j], s.dur(b + k, q, 1.8), s.hv(v * 1.05), string=j)
                else: [g.note(s.t(b + k, q) + s.h(3), T.STD[j] + fr[j], s.dur(b + k, q, .42 if q % 1 else .8), s.hv(v * .85), string=j) for j in idx[-4:]]
    P = {'kick_jazz': 'x..xx..xx..xx..x'[0:16], 'rim': 'x..x..x...x..x..', 'hat': 'oooooooooooooooo', 'shaker': 'x.o.x.o.x.o.x.o.'}; dr = lambda b, n, v=1.: s.beat('kit', b, P, .25, n, v, human=4)
    i0 = s.section('intro', 8); s.harm(i0, 'Dm9 | G13 | Dm9 | G13 | Em7b5 | A7b9 | Dm9 | G13'); bs(i0, 8); s.beat('kit', i0 + 4, {'shaker': P['shaker'], 'rim': P['rim']}, .25, 4, .8); s.play('fl', i0 + 4, 'R:2 G5:1 Bb5h:1 | A5v:3 R:1 | R:2 F5:1 A5h:1 | E5v:4', .5)
    a = s.section('A', 16); s.harm(a, A); bs(a, 16); dr(a, 16); s.riff('bass', a, 16, 'R - - 5 5 - - R', .62, step=.5); s.play('fl', a, m1, .62)
    b = s.section('B', 8); s.harm(b, B); bs(b, 8); dr(b, 8); s.riff('bass', b, 8, 'R - - 5 5 - - R', .64, step=.5); s.play('fl', b, m2, .7); s.pad('str', b, 8, 62, 4, .4)
    a2 = s.section('A2', 16); s.harm(a2, A); bs(a2, 16); dr(a2, 16); s.riff('bass', a2, 16, 'R - - 5 5 - - R', .64, step=.5); s.track('g3', nylon(188, 1.1), lv=-18.5, pan=.18, fx=lambda x: conv(x, ir)[:len(x)], rev=.16, eq=[('hp', 100, .7), ('peak', 2700, .9, 3)]); s.play('g3', a2, improv(s, a2, 16, lambda c: scale('C', 'major') if c.root in (2, 7, 0) and 'b' not in c.q else [(c.root + z) % 12 for z in ([0, 1, 4, 5, 7, 8, 10] if c.q[0] == '7' else [0, 1, 3, 5, 6, 8, 10])], 60, 84, 41, [[.5, .5], [.5, 1., .5], [1.], [.5] * 4, [1.5, .5], [.25, .25, .5]], .2, .45), .74); s.comp('rh', a2, 16, ['x..x..x.', '..x..x..'], .5, 62, 4, .4, dur=.4)
    c = s.section('B2', 8); s.harm(c, B); bs(c, 8); dr(c, 8, 1.05); s.riff('bass', c, 8, 'R - - 5 5 - - R', .66, step=.5); s.play('fl', c, m2, .74); s.pad('str', c, 8, 64, 5, .45); s.comp('rh', c, 8, ['x..x..x.', '..x..x..'], .5, 62, 4, .4, dur=.4)
    o = s.section('out', 10); s.harm(o, 'Dm9 | G13 | Em7b5 | A7b9 | Dm9 | G7b9 | C69 | A7b13 | Dm9 | Cmaj9'); bs(o, 9, .5); dr(o, 8, .85); s.riff('bass', o, 9, 'R - - 5 5 - - R', .6, step=.5); s.play('fl', o, 'R:.5 E5:1 F5h:.5 A5:1.5 C6h:.5 | B5:1.5 A5h:.5 E5v:2 | R:.5 G5:1 Bb5h:.5 D6:1 Bb5:1 | A5:1 G5h:1 E5v:2 | R:.5 F5:1 A5h:.5 C6:1 A5:1 | Ab5:1.5 F5h:.5 D5:1 B4:1 | C5:.5 E5h:.5 G5v:3 | F5:1 E5h:1 C#5v:2 | A4:1 C5h:1 E5v:2 | D5v:4', .56); s.play('g', o + 9, '[C3 G3 B3 E4 G4 D5]~:4', .5); s.play('bass', o + 9, 'C2~:4', .55)
    x = s.render(dict(rev='studio', hp=170)); return dict(audio=trim_tail(master(x, -15, 1.08, .2, 1.6, curve='acoustic')), title='Bossa Nublada', artist='Marina Quiet Club', station=ST, bpm=132, key='D minor / C major', form=s.mark, note='Bossa nova with nylon comping, cross-stick, flute melody over ii-V chains, nylon solo, string pads on the bridge.')


def cuadra():
    s = M('cuadra', 118, 4, 191, swing=.31, swing_unit=.5, tail=4.5); rhythm(s, 191, -21., -19, -20.5, .13, -.25); s.track('ts', Line('tenor', 194, noise=1.1), lv=-17.5, pan=.1, rev=.18)
    BL = 'Dm9 | Gm9 | Dm9 | D7alt | Gm9 | Gm9 | Dm9 | Bm7b5 | Bb13 | A7alt | Dm9 | Em7b5 A7alt'
    hd = """R:.5 A4^:.5 D5:.5 E5h:.5 F5:1 E5h:.5 D5:.5 | Bb4:.5 D5h:.5 F5v:3 | R:.5 A4^:.5 D5:.5 E5h:.5 F5:1 E5h:.5 C5:.5 | Eb5:.5 C5h:.5 Bb4:.5 F#4h:.5 F4v:2 | R:.5 D5^:.5 G5:.5 A5h:.5 Bb5:1 A5h:.5 G5:.5 | F5:.5 G5h:.5 D5v:3 | R:.5 A4^:.5 D5:.5 E5h:.5 F5:1 A5:1 | F5:.5 E5h:.5 D5:.5 B4:.5 A4v:2 | Ab5^:1.5 G5h:.5 F5:.5 D5h:.5 Bb4:1 | C5:.5 Bb4h:.5 G4:.5 C#5:.5 F5v:2 | E5:.5 D5h:.5 A4:.5 F4h:.5 D4v:2 | R:4"""
    sc = lambda c: scale('D', 'dorian') if c.root == 2 and c.minor else [(c.root + z) % 12 for z in ([0, 1, 3, 4, 6, 8, 10] if 'alt' in c.q else [0, 2, 3, 5, 7, 9, 10] if c.minor and 'b5' not in c.q else [0, 1, 3, 5, 6, 8, 10] if 'b5' in c.q else [0, 2, 4, 6, 7, 9, 10])]
    CL = [[.5, .5], [.5] * 4, [1., .5, .5], [1.5, .5], [2.], [.5, 1., .5], [1 / 3] * 3]
    i0 = s.section('intro', 4); s.harm(i0, 'Dm9 | Em7b5 A7alt | Dm9 | A7alt'); s.walk('bass', i0, 4, .72); s.beat('kit', i0, {'hat_pedal': '..x...x.'}, .5, 4, .9); ride(s, i0 + 2, 2, .7)
    h1 = s.section('head', 12); s.harm(h1, BL); ride(s, h1, 12, .9); s.walk('bass', h1, 12, .74); s.comp('pno', h1, 12, ['...x....', '.....x..', '..x..x..', '.......x'], .5, 60, 4, .5, dur=.4); s.play('ts', h1, hd, .72)
    t = s.section('tenor solo', 24); s.harm(t, BL, 2); ride(s, t, 24, 1.); s.walk('bass', t, 24, .78); s.comp('pno', t, 24, ['..x....x', '...x....', '.x...x..', '......x.'], .5, 60, 4, .5, dur=.35); s.play('ts', t, improv(s, t, 24, sc, 50, 77, 53, CL, .2, .45, .24), .78)
    p = s.section('piano solo', 12); s.harm(p, BL); ride(s, p, 12, .95); s.walk('bass', p, 12, .76); s.comp('pno', p, 12, ['x.......', '...x....'], .5, 52, 3, .4, dur=.3); s.play('pno', p, improv(s, p, 12, sc, 64, 91, 77, CL, .16, .5, .22), .74)
    h2 = s.section('head out', 12); s.harm(h2, BL); ride(s, h2, 12, 1.); s.walk('bass', h2, 12, .76); s.comp('pno', h2, 12, ['...x....', '.....x..', '..x..x..', '.......x'], .5, 60, 4, .52, dur=.4); s.play('ts', h2, hd, .8)
    o = s.section('tag', 3); s.harm(o, 'Bb13 A7alt | Dm9 | Dm9'); ride(s, o, 1, .9); s.walk('bass', o, 1, .74); s.comp('pno', o, 2, ['x...x...', 'X-------'], .5, 60, 5, .5, dur=.6); s.play('ts', o, 'Ab5:1 F5h:1 C#5:1 F4h:1 | E4v~:6', .66); s.play('bass', o + 1, 'D2~:6', .7); s.hits('kit', o + 1, 'crash_dark', [0], .5); s.hits('kit', o + 1, 'kick_jazz', [0], .7)
    x = s.render(dict(rev='studio', hp=160)); return dict(audio=trim_tail(master(x, -15, 1.1, .1, 1.7, curve='acoustic', low=1.)), title='Cuadra Siete', artist='Cuarteto Baja Policia', station=ST, bpm=118, key='D minor', form=s.mark, note='Medium swing minor blues with altered turnarounds: tenor head, two tenor choruses, piano chorus, walking bass and ride.')


TRACKS = dict(farol_cafe=cafe, farol_faro=faro, farol_gato=gato, farol_bossa=bossa, farol_cuadra=cuadra)
