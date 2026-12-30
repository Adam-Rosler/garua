"""Original music of Causa FM: the huayno 'Vuelta al Cerro', the station jingle and the short beds under the breaks.
  music.py    -> assets_src/audio/causa/causa_huayno.wav + previews. Run with assets_src/audio/venv/bin/python"""
import os, sys, json, math
R = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../..'); sys.path[:0] = [R + '/tools/audio', R + '/tools/audio/music']
from lib import *
import soundfile as sf
OUT = R + '/assets_src/audio/causa'; os.makedirs(OUT, exist_ok=True)
# charango, courses G C E A E
SH = {'Am': (2, 0, 0, 0, 0), 'C': (0, 0, 0, 3, 3), 'G': (0, 2, 3, 2, 3), 'Em': (4, 4, 3, 2, 3), 'F': (2, 0, 1, 0, 1), 'Dm': (2, 2, 1, 0, 1)}


def chara(s, bar, bars, pat='D.dud.du', vel=.6):
    """huayno strum: a long stroke and two short ones, twice per bar pair"""
    g = s.tr['ch']['inst']; st = s.bpb / len(pat)
    for b in range(bars):
        for i, c in enumerate(pat):
            if c == '.': continue
            q = i * st; v = vel * (1. if c == 'D' else .66); g.strum(s.t(bar + b, q) + s.h(3), SH[s.at(bar + b, q)], s.dur(bar + b, q, st * 1.6), s.hv(v), up=c in 'uU', spread=.011)


def rig(s, seed):
    s.track('ch', charango(seed), lv=-19.5, pan=.32, fx=lambda x: conv(x, body_ir('requinto'))[:len(x)], eq=[('hp', 220, .7), ('peak', 3200, .9, 2)], rev=.14)
    s.track('q', Line('quena', seed + 1), lv=-17.5, pan=-.08, rev=.26, dly=.12, eq=[('hp', 300, .7)]); s.track('q2', Line('quena', seed + 2), lv=-22.5, pan=-.36, rev=.3, eq=[('hp', 300, .7)])
    s.track('gt', nylon(seed + 3, 1.05), lv=-22, pan=-.34, fx=lambda x: conv(x, body_ir('classical'))[:len(x)], rev=.12); s.track('bass', bass_e(seed + 4, 1700), lv=-19, fx=lambda x: amp(x, 1.5, 3., -1., -4., 'bass', 0, 5.), mono=True); s.track('kit', Kit(seed + 5), lv=-19, rev=.16)


def huayno():
    s = M('huayno', 102, 4, 911, tail=3.5); rig(s, 911)
    A = 'Am:2 C:2 | G:2 Am:2 | C:2 G:2 | Em:2 Am:2'; B = 'F:2 C:2 | C:2 G:2 | F:2 C:2 | Em:2 Am:2'
    a1 = """A4:.5 C5:.25 D5:.25 E5:1 E5:.5 G5h:.25 E5h:.25 D5:1 | D5:.5 E5:.25 D5h:.25 C5:.5 D5h:.5 A4v:2 | C5:.5 D5:.25 E5:.25 G5:1 G5:.5 A5h:.25 G5h:.25 D5:1 | E5:.5 G5:.25 E5h:.25 D5:.5 C5h:.5 A4v:2"""
    b1 = """A5^:.5 A5:.25 G5h:.25 C6:1 A5:.5 G5h:.25 E5h:.25 G5:1 | E5:.5 G5:.25 A5:.25 G5:.5 E5h:.5 D5v:2 | A5^:.5 A5:.25 G5h:.25 F5:.5 A5:.5 G5:.5 E5h:.25 D5h:.25 C5:1 | E5:.5 G5:.25 E5h:.25 D5:.5 C5h:.5 A4v:2"""
    th = lambda m: diatonic(mel(m)[0], scale('A', 'minor'), -2); BB = 'R . . 5 R . 5 .'; P = {'bombo': 'x.....x.x.....x.', 'shaker': 'x.xxx.xxx.xxx.xx'}; P2 = {**P, 'claps': '....x.......x...', 'tamb': '..xx..xx..xx..xx'}
    def low(b, n, v=.75): s.riff('bass', b, n, BB, v, step=.5); s.strum_grid('gt', b, n, 'B.D.B.D.', .5, 0, .5, .25)
    i = s.section('intro', 4); s.harm(i, 'Am | Am | C:2 G:2 | Em:2 Am:2'); chara(s, i, 4, 'D.dud.du', .62); s.beat('kit', i + 2, {'bombo': 'x.......x.....x.'}, .25, 2, .7); low(i + 2, 2, .7); s.play('q', i + 1, 'R:3 E5:.5 G5h:.5 | A5~:3 G5h:.5 E5h:.5 | D5:1 C5h:1 A4v:2', .7)
    a = s.section('A', 8); s.harm(a, A, 2); chara(s, a, 8); low(a, 8); s.beat('kit', a, P, .25, 8, .8); s.play('q', a, a1, .8); s.play('q', a + 4, a1, .84); s.play('q2', a + 4, th(a1), .68)
    b = s.section('B', 8); s.harm(b, B, 2); chara(s, b, 8, 'D.duD.du', .66); low(b, 8, .8); s.beat('kit', b, P2, .25, 8, .82); s.play('q', b, b1, .86); s.play('q2', b, th(b1), .7); s.play('q', b + 4, b1, .88); s.play('q2', b + 4, th(b1), .74)
    f = s.section('fuga', 8); s.harm(f, A + ' | ' + B); chara(s, f, 8, 'D.duD.duD.duD.du', .7); low(f, 8, .85); s.beat('kit', f, {'bombo': 'x...x...x...x.x.', 'claps': '..x...x...x...x.', 'tamb': 'x.xxx.xxx.xxx.xx'}, .25, 8, .85); s.play('q', f, a1, .92); s.play('q2', f, th(a1), .8); s.play('q', f + 4, b1, .94); s.play('q2', f + 4, th(b1), .8)
    o = s.section('coda', 1); s.harm(o, 'Am'); s.play('q', o, 'A5^:.5 G5h:.25 E5h:.25 A5~:2', .9); s.play('q2', o, 'E5^:.5 D5h:.25 C5h:.25 E5~:2', .78); s.play('bass', o, 'A1:1 A1:2', .9); s.hits('kit', o, 'bombo', [0, 1], .95); [s.tr['ch']['inst'].strum(s.t(o, q), SH['Am'], 1.6, .8, up=False, spread=.02) for q in (0, 1)]
    x = s.render(dict(rev='hall', hp=240), (60 / 102 * .75, .28, 'echo')); return trim_tail(master(x, -14.5, 1.1, .2, 1.8, curve='acoustic', amt=.4)), s


def causa(talk, v=0):
    """station jingle: chicha guitar and charango call, cajon and bell under the voice, two hits. -> audio, second of the voice, second of the hit"""
    s = M('jx', 104, 4, 931 + v, tail=2.6); s.track('g', electric(931, .18, 8500), lv=-17.5, pan=-.18, fx=lambda x: tremolo(amp(x, 2.5, -1., 0., 3., 'twin', 2., 4.), 5.8, .3), spr=.3, dly=.12); s.track('ch', charango(932), lv=-20, pan=.32, fx=lambda x: conv(x, body_ir('requinto'))[:len(x)], rev=.12); s.track('bass', bass_e(933), lv=-18.5, mono=True); s.track('kit', Kit(934), lv=-18, rev=.1)
    n = max(0, math.ceil((talk + .1 - .3) / s.dur(0, 0, 4))); i = s.section('hook', 1); m = s.section('vamp', n); o = s.section('hit', 1); H = ['Am', 'C:2 G:2', 'F:2 G:2'][v % 3]; s.harm(i, H); (s.harm(m, 'Am | Am | G | Am', n // 4 + 1) if n else None); s.harm(o, 'Am')
    s.play('g', i, ['A4:.25 C5h:.25 D5:.25 E5h:.25 G5b:.5 E5:.5 D5:.25 E5h:.25 C5:.25 A4h:.25 E5v:1', 'G5^:.5 E5:.25 G5h:.25 A5b:.5 G5:.5 E5:.25 D5h:.25 C5:.25 D5h:.25 B4v:1', 'A5^:.25 G5h:.25 F5:.25 A5:.25 C6b:.5 A5:.5 G5:.25 A5h:.25 G5:.25 E5h:.25 D5v:1'][v % 3], .95); chara(s, i, 1, 'D.dud.du', .6)
    s.beat('kit', i, {'cajon': 'x..x..x.x..x..x.', 'cajon_slap': '....x.......x...', 'bell': 'x...x...x...x...', 'guiro_down': '..o...o...o...o.'}, .25, 1, .85); s.riff('bass', i, 1 + n, 'R - - . 5 - 8 -', .8, step=.5)
    if n: s.beat('kit', m, {'cajon': 'x..x....x..x....', 'cajon_tap': '..o..oo...o..oo.', 'guiro_down': '..o...o...o...o.'}, .25, n, .6); chara(s, m, n, '..d...d.', .34)
    s.play('g', o, 'E5^:.5 G5^:.5 A5^:1.4', 1.); s.play('bass', o, 'E2:.5 G2:.5 A1:1.4', .95); s.hits('kit', o, 'cajon', [0, .5, 1], 1.); s.hits('kit', o, 'crash', [1], .6); s.hits('kit', o, 'bell', [0, .5, 1], .7); [s.tr['ch']['inst'].strum(s.t(o, q), SH[k], .9, .75, up=False, spread=.012) for q, k in ((0, 'Em'), (.5, 'G'), (1, 'Am'))]
    x = master(trim_tail(s.render(dict(rev='plate', hp=240), (60 / 104 * .75, .25, 'echo')), -55, .2), -15, 1.15, 0, 1.8, curve='pop', amt=.35); return x, s.t(1) - .12, s.t(1 + n)


def bed(kind, secs):
    """thin loop-like bed of the wanted length: (audio, second of the voice)"""
    bpm = dict(street=98, market=104, sport=118, spot=92)[kind]; s = M('bd' + kind, bpm, 4, 951, tail=1.2); n = math.ceil((secs + .5) / s.dur(0, 0, 4)); s.track('kit', Kit(952), lv=-19, rev=.1); s.track('bass', bass_e(953, 1900), lv=-20, fx=lambda x: amp(x, 1.5, 3., -1., -4., 'bass', 0, 5.), mono=True); s.track('g', electric(954, .26, 7500), lv=-23, pan=.3, fx=lambda x: amp(x, 1.6, -3., 0., 2., 'twin', 1.), rev=.1, spr=.12); s.track('ch', charango(955), lv=-23, pan=-.3, fx=lambda x: conv(x, body_ir('requinto'))[:len(x)], rev=.12)
    i = s.section('in', 1); m = s.section('bed', n); H = dict(street='Em | Em | D | Em', market='Am | Am | G | Am', sport='Em | D | Em | D', spot='C | Am | F | G')[kind]; s.harm(i, H.split('|')[0]); s.harm(m, H, n // 4 + 1)
    if kind == 'street': s.beat('kit', i, {'cajon': 'x..x..x.x..x.x..', 'cajon_slap': '....x.......x..x', 'cajon_tap': '.oo..o.o.oo..oo.', 'quijada': 'x...............'}, .25, 1 + n, .8); s.riff('bass', i, 1 + n, 'R - . 5 - . 7 8', .78, step=.5); s.play('g', i, 'E4^:.25 G4h:.25 A4:.5 B4b:1 R:2', .8)
    if kind == 'market': s.cumbia('kit', i, 1 + n, full=False, campana=False, congas=True, fill=False); s.riff('bass', i, 1 + n, 'R - - . 5 - 8 -', .78, step=.5); chara(s, i, 1 + n, '..d...du', .5)
    if kind == 'sport': s.beat('kit', i, {'bombo': 'x..x..x.x.x.x...', 'claps': '....x.......x.x.', 'snare_tight': 'x..x..x.x.x.x.xx'}, .25, 1 + n, .8); s.riff('bass', i, 1 + n, 'R R . R R . 5 .', .7, step=.5)
    if kind == 'spot': s.cumbia('kit', i, 1 + n, full=False, campana=False, fill=False, soft=.6); chara(s, i, 1 + n, 'D.dud.du', .45); s.riff('bass', i, 1 + n, 'R - - . 5 - 8 -', .7, step=.5)
    return master(s.render(dict(rev='room', hp=220)), -16, 1.1, 0, 1.6, curve='pop', amt=.3), s.dur(0, 0, 2 if kind != 'street' else 3)


if __name__ == '__main__':
    x, s = huayno(); sf.write(OUT + '/causa_huayno.wav', x.astype(np.float32), SR, subtype='FLOAT')
    json.dump(dict(id='causa_huayno', title='Vuelta al Cerro', artist='Los Hijos del Terminal', dur=round(len(x) / SR, 3), bpm=102, key='A minor', lufs=round(lufs(x), 2), form=[[a, round(s.t(b), 2)] for a, b, c in s.mark]), open(OUT + '/causa_huayno.json', 'w'), ensure_ascii=False); print(open(OUT + '/causa_huayno.json').read())
    for v in range(3): y, a, b = causa(0, v); sf.write(f'{OUT}/logo_{v}.wav', y.astype(np.float32), SR, subtype='FLOAT'); print('logo', v, round(len(y) / SR, 2), round(lufs(y), 1))
    for k in ('street', 'market', 'sport', 'spot'): y, a = bed(k, 8); sf.write(f'{OUT}/bed_{k}.wav', y.astype(np.float32), SR, subtype='FLOAT'); print(k, round(len(y) / SR, 2), round(a, 2))
