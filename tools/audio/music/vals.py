"""Vals y Mar 99.9 - musica criolla: vals, marinera limena, festejo, lando, polca. All themes original."""
from lib import *
ST = 'vals'


def gtr(s, nm, inst, body='classical', lv=-20, pan=0., eq=(), rev=.12, air=0., comp_=True, dly=0.):
    ir = body_ir(body); s.track(nm, inst, lv=lv, pan=pan, fx=lambda x: conv(x, ir)[:len(x)], comp=dict(thr=-24, ratio=2., att=.012, rel=.12) if comp_ else None, eq=[('hp', 80, .7), *eq] + ([('hs', 5000, .7, air)] if air else []), rev=rev, dly=dly)


def trio(s, seed, lead=-17., room=.14, cajon=-19.5, bass=False):
    gtr(s, 'req', requinto(seed, 1.1), 'requinto', lead, -.22, [('peak', 2800, .9, 3)], room, 2.); gtr(s, 'g2', nylon(seed + 1, 1.05), 'classical', -21.5, .40, [('peak', 240, .9, -2), ('peak', 2400, .9, 2)], room, 1.5); s.track('kit', Kit(seed + 2), lv=cajon, rev=room * 1.1, comp=dict(thr=-18, ratio=2., att=.010, rel=.10), eq=[('peak', 4500, .8, 2)])
    if bass: s.track('bass', upright(seed + 3), lv=-21, fx=lambda x: conv(x, body_ir('upright'))[:len(x)], mono=True, eq=[('peak', 90, .8, 2), ('peak', 900, .8, 2)], rev=.04)


def bordon(s, tr, bar, bars, vel=.72, human=6):
    """second guitar of the vals: bass note on 1, dry chords on 2 and 3, every fourth bar a walking run into the next harmony"""
    g = s.tr[tr]['inst']
    for b in range(bars):
        k = s.at(bar + b, 0); nx = s.at(bar + b + 1, 0) or k; fr = frets(k, 0); idx = [j for j, f in enumerate(fr) if f is not None]
        root = T.STD[idx[0]] + fr[idx[0]]; run = b % 4 == 3 and b < bars - 1; five = near(ch(k).pcs[2], root + (5 if b % 2 else 0)); low = root if b % 2 == 0 else (five if five >= 40 else root)
        g.note(s.t(bar + b, 0) + s.h(human), low, s.dur(bar + b, 0, .95), s.hv(vel * 1.12))
        if run:
            tg = near(ch(nx).bass, root); sc = [m for m in range(38, 66) if m % 12 in (scale('A', 'harm') if s.info.get('sc') is None else s.info['sc'])]; j = min(range(len(sc)), key=lambda z: abs(sc[z] - tg)); d = 1 if root < tg else -1; L = [sc[max(0, min(len(sc) - 1, j - d * z))] for z in (4, 3, 2, 1)]
            for z, m in enumerate(L): g.note(s.t(bar + b, 1 + z * .5) + s.h(human), m, s.dur(bar + b, 1 + z * .5, .5), s.hv(vel * (.9 + .05 * z)))
        else:
            for q in (1, 2): g.strum(s.t(bar + b, q) + s.h(human), fr, s.dur(bar + b, q, .34), s.hv(vel * (.72 if q == 1 else .66)), spread=.013, skip=(0, 1))
            if b % 2: g.strum(s.t(bar + b, 2.5) + s.h(human), fr, s.dur(bar + b, 2.5, .22), s.hv(vel * .42), up=True, spread=.010, skip=(0, 1, 2))


def baranda():
    s = M('baranda', 168, 3, 71, tail=3.0, tempo=[(0, 160), (4, 168), (72, 168), (73, 160), (87, 160), (89, 168), (108, 168), (112, 150)]); trio(s, 71); s.info['sc'] = scale('A', 'harm')
    A = 'Am | Am | E7 | E7 | E7 | E7 | Am | Am | A7 | A7 | Dm | Dm | Am | E7 | Am | Am'; B = 'A | A | E7 | E7 | Bm | E7 | A | A | A7 | A7 | D | Dm | A | E7 | A | A'
    m1 = """R:.5 E5^:.5 A5:.5 B5:.5 C6h:.5 B5h:.5 | A5v:2 E5:1 | R:.5 D5^:.5 E5:.5 G#5:.5 B5:.5 A5h:.5 | G#5v:3 | R:.5 E5:.5 G#5:.5 B5:.5 D6:.5 C6h:.5 | B5:1 G#5:1 E5:1 | R:.5 C5^:.5 E5:.5 A5:.5 C6:.5 B5h:.5 | A5t:3 |
            R:.5 G5^:.5 A5:.5 C#6:.5 E6:.5 D6h:.5 | C#6:1 A5:1 G5:1 | F5:.5 A5:.5 D6v:2 | R:.5 C6:.5 A5:.5 F5:.5 D5:.5 F5:.5 | E5:.5 A5:.5 C6:1 B5:.5 A5h:.5 | G#5:.5 F5h:.5 E5:.5 D5h:.5 C5:.5 B4h:.5 | A4:.5 C5:.5 E5:.5 A5:1.5 | R:3"""
    m2 = """[C#5 E5]^:1 [E5 A5]:1 [C#5 E5]:1 | [A5 C#6]:2 [G#5 B5]:.5 [F#5 A5]:.5 | [E5 G#5]:1 [D5 F#5]:1 [B4 D5]:1 | [G#4 B4]:3 | [B4 D5]^:1 [D5 F#5]:1 [F#5 B5]:1 | [E5 G#5]:1.5 [D5 F#5]:.5 [B4 D5]:1 | [C#5 E5]:1 [E5 A5]:1 [A5 C#6]:1 | [E5 A5]t:3 |
            [G5 C#6]^:1 [G5 B5]:1 [G5 A5]:1 | [E5 G5]:3 | [F#5 A5]:1 [A5 D6]:1 [F#5 A5]:1 | [F5 A5]:2 [D5 F5]:1 | [C#5 E5]:1 [E5 A5]:1 [A5 C#6]:1 | [G#5 B5]:1 [E5 G#5]:1 [D5 E5]:1 | [C#5 E5]:.5 [E5 G#5]:.5 [E5 A5]:2 | R:3"""
    i0 = s.section('intro', 8); s.harm(i0, 'Am | Am | Dm | Dm | Am | E7 | Am | E7'); s.play('req', i0, """A4^:.5 C5:.5 E5:.5 A5:.5 G#5h:.5 A5h:.5 | C6:.5 B5h:.5 A5:.5 E5:.5 C5:.5 E5:.5 | F5^:.5 A5:.5 D6:.5 C6h:.5 A5:.5 F5:.5 | E5:.5 D5h:.5 F5:.5 D5:.5 A4:.5 D5:.5 | C5^:.5 E5:.5 A5:.5 C6:.5 E6:1 | D6:.5 B5:.5 G#5:.5 E5:.5 D5:.5 B4:.5 | A4:.5 C5:.5 E5:.5 A5v:1.5 | R:1 E5:1 G#5:1""", .82); s.play('g2', i0 + 2, 'D3:3 | F3:1 E3:1 D3:1 | C3:3 | E3:3 | A2:1 [E3 A3 C4]:1 [E3 A3 C4]:1 | [E2 D4 G#3]:3', .7); s.vals('kit', i0 + 4, 4, .7, False)
    a = s.section('A menor', 16); s.harm(a, A); s.vals('kit', a, 16); bordon(s, 'g2', a, 16); s.play('req', a, m1, .84)
    a2 = s.section('A repeat', 16); s.harm(a2, A); s.vals('kit', a2, 16); bordon(s, 'g2', a2, 16); s.play('req', a2, m1, .88); s.play('req', a2, diatonic(mel(m1)[0], scale('A', 'harm'), -2), .5)
    b = s.section('B mayor', 16); s.info['sc'] = scale('A', 'major'); s.harm(b, B); s.vals('kit', b, 16, 1.05); bordon(s, 'g2', b, 16, .76); s.play('req', b, m2, .84)
    c = s.section('fuga de bordones', 16); s.info['sc'] = scale('A', 'harm'); s.harm(c, A); s.vals('kit', c, 16, .9); s.strum_grid('g2', c, 16, '..D.Du', .5, 5, .5, .3); s.play('req', c, """A3^:.5 C4:.5 E4:.5 D4:.5 C4:.5 B3:.5 | A3:.5 B3:.5 C4:.5 D4:.5 E4:1 | G#3^:.5 B3:.5 D4:.5 E4:.5 F4h:.5 E4h:.5 | D4:.5 C4:.5 B3:.5 A3:.5 G#3:1 | B3^:.5 D4:.5 G#4:.5 F4h:.5 E4:.5 D4:.5 | C4:.5 B3:.5 D4:.5 C4:.5 B3:.5 G#3:.5 | A3^:.5 E4:.5 A4:.5 C5:.5 B4h:.5 A4h:.5 | E4:.5 C4:.5 A3:2 |
            C#4^:.5 E4:.5 G4:.5 A4:.5 C#5:.5 E5:.5 | G5:.5 E5:.5 C#5:.5 A4:.5 G4:.5 E4:.5 | F4^:.5 A4:.5 D5:.5 F5:.5 A5:.5 F5:.5 | D5:.5 A4:.5 F4:.5 A4:.5 D5:1 | C5:.5 E5:.5 A5:.5 E5:.5 C5:.5 A4:.5 | G#4:.5 B4:.5 D5:.5 F5:.5 E5:.5 D5:.5 | C5:.5 B4h:.5 A4:.5 G#4h:.5 A4:1 | E5:1 G#5:1 B5:1""", .86)
    e = s.section('tremolo', 16); s.harm(e, A); s.vals('kit', e, 16, .72, False); s.arp('g2', e, 16, 'p 3 2 1 2 3', .5, 0, .5, .8); s.play('req', e, 'E5t:2 C5t:1 | A5t:3 | G#5t:2 E5t:1 | B5t:3 | D6t:2 C6t:1 | B5t:1.5 A5t:.5 G#5t:1 | A5t:3 | R:.5 E5:.5 A5:.5 B5:.5 C6:.5 C#6:.5 | E6t:2 D6t:1 | C#6t:1.5 B5t:.5 A5t:1 | D6t:2 A5t:1 | F5t:3 | E5t:1 A5t:1 C6t:1 | B5t:1.5 G#5t:.5 F5t:1 | A5t:3 | R:1 E5^:1 G#5^:1', .74, novib=True)
    d = s.section('B final', 16); s.info['sc'] = scale('A', 'major'); s.harm(d, B); s.vals('kit', d, 16, 1.08); bordon(s, 'g2', d, 16, .8); s.play('req', d, m2, .9)
    o = s.section('coda', 4); s.harm(o, 'A | E7 | A | A'); s.play('req', o, 'E5^:.5 A5:.5 C#6:.5 E6:.5 C#6:.5 A5:.5 | B5:.5 G#5:.5 E5:.5 D5:.5 B4:.5 G#4:.5 | [A4 C#5 E5 A5]^:1 R:1 [E4 G#4 D5]^:1 | [A3 E4 A4 C#5]^~:2', .92); s.play('g2', o, 'A2:1 [E3 A3 C#4]:1 [E3 A3 C#4]:1 | E2:1 [G#3 D4]:1 [G#3 D4]:1 | [A2 E3 A3]^:1 R:1 [E2 B2 G#3]^:1 | [A2 E3 A3 C#4]^~:2', .85); s.vals('kit', o, 2, 1.); s.hits('kit', o + 2, 'cajon', [0], .9); s.hits('kit', o + 2, 'cajon_slap', [2], .9); s.hits('kit', o + 3, 'cajon', [0], 1.)
    x = s.render(dict(rev='studio', hp=200)); return dict(audio=trim_tail(master(x, -14, 1.12, .3, 1.8, curve='acoustic')), title='La Baranda', artist='Trio Malecon Viejo', station=ST, bpm=168, bpb=3, key='A minor / A major', form=s.mark, note='Vals criollo: requinto melody over bordones, castanets and cajon; minor verse, parallel-major estribillo in thirds, a bass-string "fuga", a tremolo verse and a chopped criollo ending.')


def balcon():
    s = M('balcon', 132, 3, 83, tail=4., tempo=[(0, 118), (4, 132), (72, 132), (78, 108)]); trio(s, 83, -20, .18, -23, True); s.info['sc'] = scale('E', 'harm'); s.track('acc', Accordion(9), lv=-17.5, pan=.12, rev=.18, eq=[('hp', 180, .7), ('hs', 5000, .7, -3)])
    A = 'Em | Em | Am | Am | B7 | B7 | Em | Em | E7 | E7 | Am | Am | Em | B7 | Em | B7'; B = 'G | G | D7 | D7 | D7 | D7 | G | G | C | Cm | G | E7 | Am | B7 | Em | Em'
    m1 = """B4:1 E5:1 F#5:1 | G5v:2 F#5:.5 E5:.5 | E5:1.5 D5:.5 C5:1 | A4v:3 | A4:1 B4:1 C5:1 | D#5:1.5 E5:.5 F#5:1 | G5:1 F#5:.5 E5:.5 B4:1 | E5v:3 | G#5:1 A5:1 B5:1 | D6:1.5 C6:.5 B5:1 | C6:1 B5:.5 A5:.5 E5:1 | A5v:3 | G5:1 F#5:1 E5:1 | D#5:1 F#5:1 A5:1 | G5:.5 F#5:.5 E5v:2 | R:3"""
    m2 = """D5:1 G5:1 B5:1 | A5:1.5 G5:.5 D5:1 | C5:1 E5:1 F#5:1 | A5v:3 | F#5:1 A5:1 C6:1 | B5:1.5 A5:.5 F#5:1 | G5:1 A5:.5 G5:.5 F#5:.5 G5:.5 | B5v:3 | E5:1 G5:1 C6:1 | Eb6:1.5 D6:.5 C6:1 | B5:1 G5:1 D5:1 | G#5:1 B5:1 D6:1 | C6:1 A5:1 E5:1 | D#5:1 F#5:1 B5:1 | E5v:3 | R:3"""
    i0 = s.section('intro', 4); s.harm(i0, 'Em | Am | B7 | Em'); s.play('req', i0, '[E4 G4 B4 E5]~:1.5 G5:.5 F#5h:.5 E5h:.5 | C5:.5 E5:.5 A5:.5 G5h:.5 F#5:.5 E5h:.5 | D#5:.5 F#5:.5 A5:.5 C6:.5 B5:1 | [G4 B4 E5]~:3', .8)
    a = s.section('A', 16); s.harm(a, A); s.vals('kit', a, 16, .8, False); bordon(s, 'g2', a, 16, .66); s.walk('bass', a, 16, .6, two=False) if False else s.riff('bass', a, 16, 'R - 5', .62, step=1.); s.play('acc', a, m1, .7, legato=1.); s.arp('req', a, 16, '. 3 2 1 2 3', .5, 5, .4, .9)
    b = s.section('B', 16); s.info['sc'] = scale('G', 'major'); s.harm(b, B); s.vals('kit', b, 16, .9); bordon(s, 'g2', b, 16, .7); s.riff('bass', b, 16, 'R - 5', .66, step=1.); s.play('acc', b, m2, .78, legato=1.); s.play('acc', b, diatonic(mel(m2)[0], scale('G', 'major'), -2), .5, legato=1.); s.play('req', b, 'R:3 | R:1.5 B5:.5 A5h:.5 G5:.5 | R:3 | R:1 F#5:.5 A5:.5 C6:1 | R:3 | R:1.5 C6:.5 B5h:.5 A5:.5 | R:3 | R:.5 D5:.5 G5:.5 B5:.5 D6:1 | R:3 | R:1.5 G5:.5 F5:.5 Eb5:.5 | R:3 | R:.5 B4:.5 D5:.5 G#5:.5 B5:1 | R:3 | R:1 A5:.5 F#5:.5 D#5:1 | R:.5 E5:.5 G5:.5 B5:.5 E6:1 | R:3', .7)
    c = s.section('guitar verse', 16); s.info['sc'] = scale('E', 'harm'); s.harm(c, A); s.vals('kit', c, 16, .85); bordon(s, 'g2', c, 16, .68); s.riff('bass', c, 16, 'R - 5', .64, step=1.); s.play('req', c, transpose(mel(m1)[0], 0), .9); s.play('req', c, diatonic(mel(m1)[0], scale('E', 'harm'), -2), .55); s.pad('acc', c, 16, 58, 3, .32)
    d = s.section('B2', 16); s.info['sc'] = scale('G', 'major'); s.harm(d, B); s.vals('kit', d, 16, .95); bordon(s, 'g2', d, 16, .72); s.riff('bass', d, 16, 'R - 5', .68, step=1.); s.play('acc', d, m2, .84, legato=1.); s.play('req', d, diatonic(mel(m2)[0], scale('G', 'major'), -2), .6)
    o = s.section('coda', 6); s.harm(o, 'Am | B7 | Em | C | B7 | Em'); s.play('acc', o, 'E5:1 C5:1 A4:1 | D#5:1 C5:1 B4:1 | G4:1 B4:1 E5:1 | G5v:3 | F#5v:3 | E5v~:3', .7, legato=1.); s.play('req', o, '[C4 E4 A4]:3 | [A3 D#4 F#4]:3 | [G3 B3 E4]:3 | [G3 C4 E4]:3 | R:.5 B4:.5 D#5:.5 F#5:.5 A5:.5 B5:.5 | [E3 B3 E4 G4 B4 E5]~:3', .7); s.play('bass', o, 'A1:3 | B1:3 | E2:3 | C2:3 | B1:3 | E1~:3', .7); s.play('g2', o, 'A2:3 | B2:3 | E2:3 | C3:3 | B2:3 | E2~:3', .6)
    x = s.render(dict(rev='chamber', hp=200)); return dict(audio=trim_tail(vintage_m(x, 5)), title='Balcon sin Duena', artist='Los Hermanos Quinta Baja', station=ST, bpm=132, bpb=3, key='E minor / G major', form=s.mark, note='Slow vals with accordion, mastered as a 1950s transfer (narrow band, wow, surface noise) - the station plays "old records" at night.')


def vintage_m(x, seed): y = vintage(x * db(-16 - lufs(x)), seed); return master(y, -14.5, 1.0, 0, 1.6, curve=None)


def pal(s, kit, bar, bars, pat, vel=.8): s.beat(kit, bar, {'claps': pat}, 6 / len(pat.replace(' ', '')) if s.bpb == 6 else .5, bars, vel)


def marinera():
    """bpb = 6 eighth notes (6/8 against 3/4)"""
    s = M('marinera', 222, 6, 97, tail=3.); trio(s, 97, -17.5, .13, -18); s.info['sc'] = scale('D', 'major'); s.track('g3', steel(5), lv=-26, pan=.62, fx=lambda x: conv(x, body_ir('steel'))[:len(x)], eq=[('hp', 200, .7)], rev=.1)
    CJ = {'cajon': 'x..x..', 'cajon_slap': '..x.x.', 'cajon_tap': '.o...o'}; C2 = {'cajon': 'x..xo.', 'cajon_slap': '..x..x', 'cajon_tap': '.o..o.'}
    def cj(b, n, v=1.):
        for k in range(n): s.beat('kit', b + k, C2 if k % 4 == 3 else CJ, 1., 1, v, human=5); s.beat('kit', b + k, {'claps': 'x.x.x.' if k % 2 else 'x..x..'}, 1., 1, v * .7) if k % 8 >= 4 else None
    def ras(b, n, v=.55): s.strum_grid('g2', b, n, 'B.Du.Du.DuDu'[0:12], .5, 2, v, .4); s.strum_grid('g3', b, n, 'D..d.uD..d.u'[0:12], .5, 5, v * .8, .4)
    A = 'D | A7 | A7 | D | D | A7 | A7 | D'; B = 'G | D | A7 | D | G | D | A7 | D'; C = 'Bm | F#7 | F#7 | Bm | Em | Bm | F#7 | Bm A7'
    m1 = """F#5^:1 A5:1 D6:1 C#6:1 B5:1 A5:1 | G5:2 E5:1 C#5:3 | E5^:1 G5:1 C#6:1 B5:1 A5:1 G5:1 | F#5:2 A5:1 D5:3 | F#5^:1 A5:1 D6:1 F#6:1 E6h:1 D6h:1 | C#6:2 A5:1 E5:3 | G5^:1 B5:1 A5:1 G5:1 E5:1 C#5:1 | D5:2 F#5:1 D5:3"""
    m2 = """[B4 D5]^:1 [D5 G5]:1 [G5 B5]:2 [F#5 A5]:1 [E5 G5]:1 | [D5 F#5]:2 [F#5 A5]:1 [A4 D5]:3 | [C#5 E5]^:1 [E5 G5]:1 [G5 B5]:2 [E5 A5]:1 [E5 G5]:1 | [D5 F#5]:3 [F#5 A5]:3 | [G5 B5]^:1 [B5 D6]:1 [G5 B5]:2 [F#5 A5]:1 [E5 G5]:1 | [F#5 A5]:2 [D5 F#5]:1 [A4 D5]:3 | [E5 G5]:1 [E5 A5]:1 [C#5 G5]:1 [C#5 E5]:1 [A4 C#5]:1 [G4 B4]:1 | [F#4 A4]:1 [A4 D5]:1 [D5 F#5]:1 [F#5 A5]:3"""
    m3 = """D5^:2 F#5:1 B5:2 A5h:1 | A#5:2 F#5:1 C#5:3 | E5^:2 C#5:1 F#5:2 E5h:1 | D5:2 C#5h:1 B4:3 | G5^:2 B5:1 E5:2 G5:1 | F#5:2 D5:1 B4:3 | C#5:1 E5:1 A#4:1 C#5:1 E5:1 F#5:1 | B4:3 A5:1 G5:1 E5:1"""
    i0 = s.section('llamada', 4); s.harm(i0, 'D | A7 | A7 | D'); s.play('req', i0, 'A4^:1 D5:1 F#5:1 A5:1 F#5:1 D5:1 | C#5:1 E5:1 G5:1 A5:1 G5:1 E5:1 | G5:1 F#5h:1 E5:1 D5:1 C#5:1 B4:1 | A4:1 D5:1 F#5:1 D5:3', .88); s.beat('kit', i0 + 2, {'cajon_slap': 'x.x.x.', 'cajon': 'x.....'}, 1., 2, .8); ras(i0 + 2, 2)
    a = s.section('primera', 16); s.harm(a, A, 2); cj(a, 16); ras(a, 16); s.play('req', a, m1, .86); s.play('req', a + 8, m1, .9); s.play('req', a + 8, diatonic(mel(m1)[0], scale('D', 'major'), -2), .5)
    b = s.section('segunda', 16); s.harm(b, B, 2); cj(b, 16); ras(b, 16); s.play('req', b, m2, .86); s.play('req', b + 8, m2, .9)
    c = s.section('tercera', 16); s.harm(c, C, 2); cj(c, 16, .9); ras(c, 16, .5); s.play('req', c, m3, .84); s.play('req', c + 8, m3, .88); s.play('req', c + 8, diatonic(mel(m3)[0], scale('B', 'harm'), -2), .5)
    d = s.section('resbalosa', 24); s.harm(d, 'D | G | A7 | D', 6); cj(d, 24, 1.05); ras(d, 24, .6); s.beat('kit', d, {'claps': 'x.x.x.'}, 1., 24, .7)
    r1 = """A5^:1 F#5:1 D5:1 F#5:1 A5:1 D6:1 | B5:2 G5:1 D5:3 | C#5^:1 E5:1 G5:1 B5:1 A5:1 G5:1 | F#5:2 D5:1 A4:3"""; r2 = """[F#5 A5]^:1 [F#5 A5]:1 [D5 F#5]:1 [F#5 A5]:3 | [G5 B5]^:1 [G5 B5]:1 [D5 G5]:1 [G5 B5]:3 | [G5 C#6]^:1 [G5 B5]:1 [E5 A5]:1 [E5 G5]:1 [C#5 E5]:1 [A4 C#5]:1 | [A4 D5]:2 [D5 F#5]:1 [D5 F#5]:3"""
    for k, r in enumerate((r1, r1, r2, r2, r1, r2)): s.play('req', d + 4 * k, r, .86 + .02 * k)
    s.tempo = [(0, 222), (d, 222), (d + 4, 232), (d + 23, 240)]; s._tm = None
    o = s.section('remate', 2); s.harm(o, 'D | D'); s.play('req', o, '[D4 A4 D5 F#5]^:1 R:2 [A4 C#5 E5 A5]^:1 R:2 | [D4 A4 D5 F#5 A5]^:2', .95); s.play('g2', o, '[D3 A3 D4]^:1 R:2 [A2 E3 G3]^:1 R:2 | [D3 A3 D4 F#4]^:2', .9); s.hits('kit', o, 'cajon', [0, 3], .95); s.hits('kit', o, 'claps', [0, 3], .9); s.hits('kit', o + 1, 'cajon', [0], 1.); s.hits('kit', o + 1, 'claps', [0], 1.)
    x = s.render(dict(rev='studio', hp=200)); return dict(audio=trim_tail(master(x, -14, 1.12, .3, 1.8, ceiling=-2., curve='acoustic')), title='Marinera de la Garua', artist='Conjunto Farallon Criollo', station=ST, bpm=222, bpb=6, key='D major', form=s.mark, note='Marinera limena in five parts (llamada, primera, segunda, tercera in the relative minor, resbalosa that speeds up); 6/8 rasgueo against 3/4 cajon, palmas.')


def festejo():
    """12/8 written as bpb = 12 eighths"""
    s = M('festejo', 384, 12, 109, tail=3.); gtr(s, 'g1', nylon(110, 1.15), 'classical', -19, -.3, [('peak', 2600, .9, 3)], .10, 2.); gtr(s, 'req', requinto(111, 1.1), 'requinto', -18, .28, [('peak', 2800, .9, 3)], .10, 2.); s.track('kit', Kit(112, gains={'quijada': .5, 'cajita': .5}), lv=-15.5, rev=.10, comp=dict(thr=-18, ratio=2.2, att=.012, rel=.10)); s.track('bass', bass_e(113, 1800), lv=-18.5, fx=lambda x: amp(x, 1.5, 3, -1, -4, 'bass', 0, 5.), mono=True); s.track('vib', Mallet(3, kind='marimba'), lv=-22, pan=.1, rev=.14)
    P = {'cajon': 'x..x..x.x...', 'cajon_slap': '....x.....x.', 'cajon_tap': '.oo..o.o.o.o', 'quijada': 'x.....x.....', 'cajita': '..x..x..x..x', 'cajita_stick': 'o.....o.....', 'conga_mute': '.o..o..o..o.', 'conga': '..x.....x...', 'tumba': '.....x.....x'}; P2 = {**P, 'cajon': 'x..x..x.xx.x', 'cajon_slap': '....x.x...x.', 'quijada': 'X.....X..x..'}
    def dr(b, n, v=1., full=True): [s.beat('kit', b + k, (P2 if k % 4 == 3 else P) if full else {q: P[q] for q in ('cajon', 'cajon_slap', 'cajon_tap', 'cajita')}, 1., 1, v, human=5) for k in range(n)]
    BS = 'R - . 5 - . 8 - 7 5 - .'; A = 'Em | Em | D | Em | Em | Em | D | Em'; B = 'C | D | G | B7 | C | D | Em | B7'
    g1 = 'E3^:1 R:1 [G3 B3 E4]:1 R:1 [G3 B3 E4]:1 R:1 D4:1 E4:1 G4h:1 E4:1 D4:1 B3:1'; gD = 'D3^:1 R:1 [F#3 A3 D4]:1 R:1 [F#3 A3 D4]:1 R:1 A3:1 D4:1 E4h:1 D4:1 A3:1 F#3:1'
    m1 = """E5^:2 G5:1 E5:2 D5:1 B4:2 D5:1 E5:3 | R:3 G5:1 A5h:1 B5:1 A5:2 G5:1 E5:3 | F#5^:2 A5:1 F#5:2 E5:1 D5:2 E5:1 F#5:3 | R:3 E5:1 D5:1 B4:1 E5:6 | E5^:2 G5:1 B5:2 A5h:1 G5:2 A5:1 B5:3 | R:3 D6:1 B5h:1 A5:1 B5:2 G5:1 E5:3 | F#5^:1 A5:1 D6:1 C#6:1 A5:1 F#5:1 E5:1 F#5:1 A5:1 D5:3 | E5:2 B4:1 G4:3 E4:6"""
    m2 = """[E5 G5]^:3 [G5 C6]:3 [E5 G5]:2 [D5 F#5]:1 [C5 E5]:3 | [F#5 A5]^:3 [A5 D6]:3 [F#5 A5]:2 [E5 G5]:1 [D5 F#5]:3 | [G5 B5]^:2 [G5 B5]:1 [B5 D6]:3 [G5 B5]:3 [D5 G5]:3 | [F#5 A5]:3 [D#5 F#5]:3 [B4 D#5]:6 | [E5 G5]^:3 [G5 C6]:3 [E5 G5]:2 [D5 F#5]:1 [C5 E5]:3 | [F#5 A5]^:3 [A5 D6]:3 [F#5 A5]:3 [D5 F#5]:3 | [E5 G5]:2 [G5 B5]:1 [E5 G5]:3 [B4 E5]:6 | [D#5 F#5]:3 [F#5 A5]:3 [D#5 F#5]:3 [B4 D#5]:3"""
    gb = lambda b, n: [s.play('g1', b + k, gD if ch(s.at(b + k, 0)).root == 2 else g1, .72) if ch(s.at(b + k, 0)).root in (4, 2) else s.strum_grid('g1', b + k, 1, 'B.D.Du.D.Du.', 1., 2, .6, .5) for k in range(n)]
    i0 = s.section('intro', 8); s.harm(i0, 'Em | Em | D | Em', 2); s.beat('kit', i0, {k: P[k] for k in ('cajita', 'quijada', 'cajita_stick')}, 1., 2, .9); dr(i0 + 2, 6, .9); gb(i0, 8); s.riff('bass', i0 + 4, 4, BS, .8, step=1., dur=.85)
    a = s.section('A', 8); s.harm(a, A); dr(a, 8); gb(a, 8); s.riff('bass', a, 8, BS, .8, step=1., dur=.85); s.play('req', a, m1, .88)
    b = s.section('B', 8); s.harm(b, B); dr(b, 8); gb(b, 8); s.riff('bass', b, 8, 'R - . R - . 5 - 5 3 - b', .8, step=1., dur=.85); s.play('req', b, m2, .84); s.play('vib', b, [(q, m - 12, d, o) for q, m, d, o in mel(m2)[0]], .6)
    a2 = s.section('A2', 8); s.harm(a2, A); dr(a2, 8); gb(a2, 8); s.riff('bass', a2, 8, BS, .8, step=1., dur=.85); s.play('req', a2, m1, .9); s.play('vib', a2, diatonic(mel(m1)[0], scale('E', 'minor'), -2), .6)
    c = s.section('cajon solo', 8); s.harm(c, 'Em | Em | Em | Em | Em | Em | D | Em'); r = np.random.default_rng(4); dr(c, 8, .7, False)
    for k in range(8):
        pt = ['x.xx.xx.x.xx', 'xxx.xx.xx.x.', 'x..xxx.xxxxx', 'xxxxxxx.x.x.'][k % 4]; s.beat('kit', c + k, {'cajon_slap': pt if k % 2 else pt[::-1], 'cajon': 'x.....x..x..', 'cajon_tap': ''.join('o' if q == '.' else '.' for q in pt)}, 1., 1, .85 + .02 * k, human=4); s.beat('kit', c + k, {'claps': 'x..x..x..x..'}, 1., 1, .6)
    s.riff('bass', c, 8, 'R - . . . . 8 - 7 5 - .', .75, step=1., dur=.8); s.play('g1', c, g1, .6); s.play('g1', c + 4, g1, .6)
    d = s.section('B2', 8); s.harm(d, B); dr(d, 8, 1.05); gb(d, 8); s.riff('bass', d, 8, 'R - . R - . 5 - 5 3 - b', .84, step=1., dur=.85); s.play('req', d, m2, .9); s.play('vib', d, [(q, m - 12, dd, o) for q, m, dd, o in mel(m2)[0]], .66)
    e = s.section('A3', 8); s.harm(e, A); dr(e, 8, 1.05); gb(e, 8); s.riff('bass', e, 8, BS, .84, step=1., dur=.85); s.play('req', e, m1, .94); s.play('vib', e, diatonic(mel(m1)[0], scale('E', 'minor'), -2), .66); s.beat('kit', e, {'claps': 'x..x..x..x..'}, 1., 8, .6)
    o = s.section('cierre', 1); s.harm(o, 'Em'); s.play('req', o, '[E4 B4 E5 G5]^:1 R:2 [E4 B4 E5 G5]^:1 R:2 [E4 B4 E5 G5 B5]^:3', .95); s.play('g1', o, '[E2 B2 E3 G3]^:1 R:2 [E2 B2 E3 G3]^:1 R:2 [E2 B2 E3 G3 B3]^:3', .95); s.play('bass', o, 'E1^:1 R:2 E1^:1 R:2 E1^:3', .95); [s.hits('kit', o, q, [0, 3, 6], .95) for q in ('cajon', 'claps', 'quijada')]
    x = s.render(dict(rev='studio', hp=200)); return dict(audio=trim_tail(master(x, -14, 1.15, .3, 2., ceiling=-1.9, curve='acoustic', low=1.5)), title='Festejo del Espigon', artist='Cajon y Salitre', station=ST, bpm=384, bpb=12, key='E minor', form=s.mark, note='Festejo in 12/8: cajon, quijada, cajita, congas and claps; ostinato guitar, requinto call, marimba shadowing, cajon solo.')


def lando():
    """slow 12/8 : bpb 12"""
    s = M('lando', 236, 12, 127, tail=5.); gtr(s, 'g1', nylon(128, 1.05), 'classical', -19.5, -.24, [('peak', 2500, .9, 2)], .16, 1.5); s.track('bass', upright(129), lv=-18.5, fx=lambda x: conv(x, body_ir('upright'))[:len(x)], mono=True, eq=[('peak', 90, .8, 2), ('peak', 900, .8, 2)], rev=.05); s.track('kit', Kit(130), lv=-20, rev=.16); s.track('tp', Line('flugel', 131), lv=-18, pan=.14, rev=.30, dly=.06); s.track('str', Strings(132, 4), lv=-26, rev=.35)
    P = {'cajon': 'x.......xx..', 'cajon_slap': '....x.....x.', 'cajon_tap': '..o..oo....o', 'shaker': 'x.oo.ox.oo.o', 'conga_mute': '.o..o..o..o.', 'tumba': '........x..x'}; P2 = {**P, 'cajon': 'x...x...xx.x', 'cajon_slap': '..x...x...x.'}
    dr = lambda b, n, v=1.: [s.beat('kit', b + k, P2 if k % 4 == 3 else P, 1., 1, v, human=7) for k in range(n)]
    G = {'Am9': 'A2:1 E3:1 G3:1 C4:1 B3:1 E3:1 G3:2 C4:1 B3h:1 G3:1 E3:1', 'Fmaj7': 'F2:1 C3:1 A3:1 E4:1 C4:1 A3:1 C3:2 E4:1 C4:1 A3:1 C3:1', 'Dm9': 'D3:1 A3:1 C4:1 F4:1 E4:1 C4:1 A3:2 F4:1 E4h:1 C4:1 A3:1', 'E7#9': 'E2:1 B2:1 G#3:1 D4:1 G4:1 D4:1 G#3:2 G4:1 F4h:1 D4:1 G#3:1', 'Bm7b5': 'B2:1 F3:1 A3:1 D4:1 F4:1 D4:1 A3:2 F4:1 D4:1 A3:1 F3:1', 'Cmaj7': 'C3:1 G3:1 B3:1 E4:1 B3:1 G3:1 E3:2 E4:1 D4:1 B3:1 G3:1', 'G13': 'G2:1 F3:1 B3:1 E4:1 B3:1 F3:1 B3:2 E4:1 D4h:1 B3:1 F3:1', 'E7b9': 'E2:1 B2:1 G#3:1 D4:1 F4:1 D4:1 G#3:2 F4:1 E4h:1 D4:1 G#3:1'}
    ga = lambda b, n, v=.62: [s.play('g1', b + k, G[s.at(b + k, 0)], v, legato=1.2) for k in range(n)]
    A = 'Am9 | Am9 | Fmaj7 | E7#9 | Am9 | Dm9 | Bm7b5 | E7b9'; B = 'Dm9 | G13 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am9 | Am9'; BS = 'R - - . . 5 - - 8 5 - b'
    m1 = """R:3 E5:2 D5h:1 C5:2 B4h:1 A4:3 | R:2 G4:1 A4:2 C5h:1 B4v:6 | R:3 A4:2 C5h:1 E5:3 G5:2 E5h:1 | F5:2 E5h:1 D5:2 B4h:1 G#4v:6 | R:3 E5:2 D5h:1 C5:2 E5h:1 A5:3 | G5:2 F5h:1 E5:2 F5h:1 D5v:6 | R:3 D5:2 F5h:1 A5:3 F5:2 D5h:1 | E5:2 F5h:1 E5:1 D5h:1 B4h:1 A4v:6"""
    m2 = """F5v:4 E5h:1 D5h:1 A5:3 F5:3 | E5:3 D5:2 B4h:1 G4:3 R:3 | E5v:4 D5h:1 C5h:1 G5:3 E5:3 | C5:3 B4:2 A4h:1 E4:3 R:3 | D5v:3 F5:2 A5h:1 B5:3 A5h:3 | G#5:3 F5:2 D5h:1 B4:3 D5:3 | C5v:4 B4h:1 A4h:1 E5:6 | R:12"""
    i0 = s.section('intro', 4); s.harm(i0, 'Am9 | Fmaj7 | Am9 | E7#9'); ga(i0, 4); s.beat('kit', i0 + 2, {'shaker': P['shaker'], 'cajon': 'x...........'}, 1., 2, .8); s.riff('bass', i0 + 2, 2, BS, .65, step=1.)
    a = s.section('A', 8); s.harm(a, A); dr(a, 8, .9); ga(a, 8); s.riff('bass', a, 8, BS, .7, step=1.); s.play('tp', a, m1, .62)
    b = s.section('B', 8); s.harm(b, B); dr(b, 8); ga(b, 8, .66); s.riff('bass', b, 8, BS, .72, step=1.); s.play('tp', b, m2, .7); s.pad('str', b, 8, 62, 4, .45)
    c = s.section('guitar solo', 8); s.harm(c, A); dr(c, 8, .95); s.riff('bass', c, 8, BS, .72, step=1.); s.pad('str', c, 8, 60, 4, .38); s.track('req', requinto(133), lv=-19, pan=.3, fx=lambda x: conv(x, body_ir('requinto'))[:len(x)], rev=.18, eq=[('hp', 90, .7), ('hs', 5000, .7, 2)]); s.play('req', c, """E5^:1 A5:1 C6:2 B5h:1 A5h:1 E5:3 D5h:1 C5h:1 A4:1 | R:2 G4:1 A4h:1 C5:1 E5:1 D5v:6 | C5:1 E5:1 A5:1 G5:2 E5h:1 F5:1 A5:1 C6:1 E6:3 | D6:1 B5h:1 G#5:1 F5:1 E5h:1 D5h:1 B4:1 G#4:1 F4:1 E4:3 | A4^:1 B4h:1 C5h:1 E5:1 G5:1 B5:1 A5v:6 | F5:1 A5:1 C6:1 E6:2 D6h:1 C6:1 A5h:1 F5h:1 D5:3 | B4:1 D5:1 F5:1 A5:1 G#5h:1 A5h:1 B5:3 D6:3 | C6:1 B5h:1 G#5:1 F5:1 E5h:1 D5:1 B4:3 G#4:3""", .8)
    d = s.section('B2', 8); s.harm(d, B); dr(d, 8, 1.05); ga(d, 8, .66); s.riff('bass', d, 8, BS, .75, step=1.); s.play('tp', d, m2, .78); s.pad('str', d, 8, 64, 5, .5)
    e = s.section('A out', 4); s.harm(e, 'Am9 | Fmaj7 | E7#9 | Am9'); dr(e, 3, .8); ga(e, 3, .58); s.riff('bass', e, 3, BS, .66, step=1.); s.play('tp', e, 'R:3 E5:2 D5h:1 C5:2 B4h:1 A4:3 | R:3 A4:2 C5h:1 E5v:6 | F5:2 E5h:1 D5:2 B4h:1 G#4v:6 | A4v:10', .56); s.play('g1', e + 3, 'A2~:1 E3~:1 B3~:1 C4~:1 E4~:1 B4~:7', .55); s.play('bass', e + 3, 'A1~:10', .65); s.pad('str', e + 3, 1, 60, 4, .3)
    x = s.render(dict(rev='chamber', hp=180), (.42, .3, 'pp')); return dict(audio=trim_tail(master(x, -14.5, 1.1, 0, 1.7, curve='acoustic', low=1.)), title='Lando de la Quebrada', artist='Cajon y Salitre', station=ST, bpm=236, bpb=12, key='A minor', form=s.mark, note='Slow lando: displaced cajon, arpeggiated nylon ostinato with ninth chords, flugelhorn theme, requinto solo over strings.')


def polca():
    s = M('polca', 142, 2, 139, tail=2.5); trio(s, 139, -17, .12, -19.5, True); s.info['sc'] = scale('C', 'major')
    A = 'C | C | C | G7 | G7 | G7 | G7 | C | C | C | C7 | F | F | C | G7 | C'; B = 'Am | Am | E7 | E7 | E7 | E7 | Am | Am | Dm | Dm | Am | Am | E7 | E7 | Am | G7'
    m1 = """E5^:.25 F5h:.25 E5:.25 D#5h:.25 E5:.5 G5:.5 | C6:.5 G5:.5 E5:1 | E5^:.25 F5h:.25 E5:.25 D#5h:.25 E5:.5 C5:.5 | D5:1.5 R:.5 | D5^:.25 E5h:.25 D5:.25 C#5h:.25 D5:.5 F5:.5 | B5:.5 G5:.5 F5:1 | F5^:.25 G5h:.25 F5:.25 E5h:.25 D5:.5 B4:.5 | C5:1.5 R:.5 |
            E5^:.25 F5h:.25 E5:.25 D#5h:.25 E5:.5 G5:.5 | C6:.5 E6:.5 C6:1 | Bb5:.5 A5:.25 G5:.25 E5:.5 G5:.5 | A5:1.5 R:.5 | A5^:.25 C6:.25 A5:.25 F5:.25 D5:.5 F5:.5 | G5:.25 C6:.25 G5:.25 E5:.25 C5:.5 E5:.5 | D5:.25 F5:.25 B5:.25 A5h:.25 G5:.25 F5:.25 D5:.25 B4:.25 | C5:.5 E5:.5 C5:.5 R:.5"""
    m2 = """[C5 E5]^:.5 [E5 A5]:.5 [C5 E5]:.5 [A4 C5]:.5 | [E5 A5]:1 [C5 E5]:1 | [B4 D5]^:.5 [D5 G#5]:.5 [B4 D5]:.5 [G#4 B4]:.5 | [D5 G#5]:1 [B4 E5]:1 | [D5 F5]:.5 [D5 E5]:.5 [B4 D5]:.5 [G#4 B4]:.5 | [G#4 D5]:.5 [B4 E5]:.5 [D5 G#5]:1 | [C5 E5]:.5 [E5 A5]:.5 [A5 C6]:.5 [G5 B5]:.5 | [E5 A5]:1.5 R:.5 | [D5 F5]^:.5 [F5 A5]:.5 [A5 D6]:.5 [A5 C6]:.5 | [G5 B5]:.5 [F5 A5]:.5 [D5 F5]:1 | [C5 E5]:.5 [E5 A5]:.5 [A5 C6]:.5 [E5 A5]:.5 | [C5 E5]:1.5 R:.5 | [G#4 B4]:.25 [B4 D5]:.25 [D5 E5]:.25 [E5 G#5]:.25 [G#5 B5]:.5 [E5 G#5]:.5 | [D5 F5]:.25 [D5 E5]:.25 [B4 D5]:.25 [G#4 B4]:.25 [D4 G#4]:.5 [G#4 B4]:.5 | [A4 C5]:.5 [C5 E5]:.5 [C5 A5]:.5 R:.5 | [B4 G5]:.5 [B4 F5]:.5 [G4 D5]:.5 [F4 B4]:.5"""
    def rh(b, n, v=1.):
        s.beat('kit', b, {'cajon': 'x...x...', 'cajon_slap': '..x...x.', 'cajon_tap': '...o...o', 'castanet': '..xo..x.'}, .25, n, v); s.strum_grid('g2', b, n, 'B.DuB.Du', .25, 0, .62 * v, .22); s.riff('bass', b, n, 'R - . . 5 - . .', .72 * v, step=.25)
    i0 = s.section('intro', 8); s.harm(i0, 'C | C | G7 | G7 | G7 | G7 | C | C'); rh(i0, 8, .85); s.play('req', i0, 'G4:.25 C5:.25 E5:.25 G5:.25 C6:.5 G5:.5 | E5:.5 C5:.5 G4:1 | G4:.25 B4:.25 D5:.25 F5:.25 B5:.5 A5h:.5 | G5:.5 F5:.5 D5:1 | F5:.25 E5h:.25 D5:.25 C5h:.25 B4:.25 A4:.25 G4:.25 F4:.25 | E4:.25 F4:.25 G4:.25 A4:.25 B4:.25 D5:.25 F5:.25 A5:.25 | G5:.5 E5:.5 C5:1 | R:2', .86)
    a = s.section('A', 32); s.harm(a, A, 2); rh(a, 32); s.play('req', a, m1, .86); s.play('req', a + 16, m1, .9); s.play('req', a + 16, diatonic(mel(m1)[0], scale('C', 'major'), -2), .5)
    b = s.section('B', 32); s.harm(b, B, 2); rh(b, 32); s.play('req', b, m2, .84); s.play('req', b + 16, m2, .9)
    c = s.section('trio', 32); s.harm(c, 'F | F | C7 | C7 | C7 | C7 | F | F | F | F7 | Bb | Bb | F | C7 | F | F', 2); rh(c, 32, .9); s.play('req', c, """A4:1 C5:.5 F5:.5 | A5:1.5 G5h:.25 F5h:.25 | E5:1 G5:.5 Bb5:.5 | D6:1.5 C6h:.5 | Bb5:.5 A5h:.25 G5h:.25 E5:.5 C5:.5 | Bb4:.5 C5:.5 E5:.5 G5:.5 | F5:.5 A5:.5 C6:1 | A5v:2 | A5:1 F5:.5 C5:.5 | Eb5:1.5 F5h:.25 Eb5h:.25 | D5:1 F5:.5 Bb5:.5 | D6v:2 | C6:.5 A5:.5 F5:.5 C5:.5 | E5:.5 G5:.5 Bb5:.5 E5:.5 | F5v:2 | R:2""", .84); s.play('req', c + 16, improv(s, c + 16, 16, scale('F', 'major'), 65, 86, 31, [[.25] * 4, [.5, .5], [.5, .25, .25], [.25, .25, .5]], .1, .5, phr=4), .86)
    d = s.section('A final', 16); s.harm(d, A); rh(d, 16, 1.08); s.play('req', d, m1, .94); s.play('req', d, diatonic(mel(m1)[0], scale('C', 'major'), -2), .55)
    o = s.section('remate', 2); s.harm(o, 'G7 | C'); s.play('req', o, 'G5:.25 F5:.25 D5:.25 B4:.25 G4:.25 A4:.25 B4:.25 D5:.25 | [C5 E5 G5 C6]^:.5 R:.5 [C4 G4 C5 E5]^:.7', .95); s.play('g2', o, '[G2 D3 B3 F4]:2 | [C3 G3 C4 E4]^:.5 R:.5 [C3 G3 C4 E4]^:.7', .9); s.play('bass', o, 'G1:1 B1:1 | C2^:.5 R:.5 C2^:.7', .9); s.hits('kit', o + 1, 'cajon', [0, 1], 1.); s.hits('kit', o + 1, 'cajon_slap', [0, 1], .9)
    x = s.render(dict(rev='studio', hp=200)); return dict(audio=trim_tail(master(x, -14, 1.12, .3, 1.8, curve='acoustic')), title='Polca del Zaguan', artist='Trio Malecon Viejo', station=ST, bpm=142, bpb=2, key='C major', form=s.mark, note='Fast polca criolla with ornamented requinto, relative-minor second part in thirds and a subdominant trio with improvised variation.')


TRACKS = dict(vals_baranda=baranda, vals_balcon=balcon, vals_marinera=marinera, vals_festejo=festejo, vals_lando=lando, vals_polca=polca)
