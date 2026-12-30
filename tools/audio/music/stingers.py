"""Mission and event stingers, all built from the GARUA motif (E F E C D A). stingers.py -> assets_src/audio/master/sfx/stinger_*.wav + reg/stingers.json"""
import json
from lib import *
import soundfile as sf
NB = lambda x: conv(x, body_ir('classical'))[:len(x)]; UB = lambda x: conv(x, body_ir('upright'))[:len(x)]


def base(name, bpm, bars, seed, bpb=4, tail=5.):
    s = M(name, bpm, bpb, seed, tail=tail); s.section(name, bars); s.track('g', nylon(seed, 1.05), lv=-19, pan=-.15, fx=NB, rev=.25); s.track('kal', Mallet(seed + 1, kind='kalimba'), lv=-22, pan=.25, rev=.3); s.track('st', Strings(seed + 2, 6), lv=-20.5, rev=.4); s.track('tp', Line('harmon', seed + 3), lv=-20, pan=.08, rev=.4, dly=.12); s.track('br', Line('flugel', seed + 4), lv=-21, pan=-.1, rev=.35)
    s.track('bass', upright(seed + 5), lv=-19.5, fx=UB, mono=True); s.track('kit', Kit(seed + 6), lv=-21, rev=.3); s.track('pad', preset('airpad', seed + 7), lv=-27, rev=.5); s.track('vc', Line('cello', seed + 8), lv=-21, pan=.2, rev=.4); return s


def fin(s, tgt=-17., curve='film', dly=None): return master(trim_tail(s.render(dict(rev='hall', hp=170), dly or (60 / s.bpm * .75, .3, 'pp')), -56, .4), tgt, 1.1, 0, 1.6, curve=curve, amt=.35)


def passed():
    s = base('passed', 104, 3, 701); s.harm(0, 'Fmaj9 G13 | C69 | C69'); s.play('kal', 0, 'E5:.5 F5:.5 E5:.5 C5:.5 D5:.5 G5:.5 B5:.5 D6:.5 | E6:3', .8); s.play('tp', 0, 'E5^:.5 F5v:1 E5h:.5 D5:.5 G5v:1.5 | E5v:3.5', .75); s.play('br', 0, 'A4:2 B4:2 | G4v:3.5', .7); s.pad('st', 0, 2, 62, 5, .6); s.play('g', 0, '[F2 C3 A3 E4]~:2 [G2 F3 B3 E4]~:2 | [C3 G3 D4 E4 A4]~:4', .75); s.play('bass', 0, 'F2:1.5 F2:.5 G2:1.5 B2:.5 | C2:3.5', .8)
    s.beat('kit', 0, {'cajon': 'x..x..x.x..x..x.', 'cajon_slap': '....x..x....x.xx', 'shaker': 'xoxoxoxoxoxoxoxo'}, .25, 1, .9); s.hits('kit', 1, 'cajon', [0, .5, 1], .95); s.hits('kit', 1, 'splash', [0], .6); s.hits('kit', 1, 'chimes', [.5], .6); return fin(s, -16)


def failed():
    s = base('failed', 72, 2, 711); s.harm(0, 'Dm9 Bm7b5 | E7b9'); s.play('tp', 0, 'E5:.5 F5v:1 E5h:.5 C5:.5 B4h:.5 G#4v:1 | A4:.01', .7); s.play('g', 0, '[D3 A3 C4 F4]~:2 [B2 F3 A3 D4]~:2 | [E2 B2 G#3 D4 F4]~:4', .65); s.pad('st', 0, 2, 58, 4, .5); s.play('vc', 0, 'D3:2 B2:2 | E2v:4', .6); s.play('bass', 0, 'D2:2 B1:2 | E1:3.5', .8); s.hits('kit', 1, 'bombo', [0], .8); s.hits('kit', 1, 'cym_swell', [0], .35); return fin(s, -17)


def wasted():
    s = base('wasted', 60, 2, 721); s.harm(0, 'Am9 | Fmaj7'); s.track('low', preset('warmpad', 729), lv=-22, rev=.5); s.track('sub', MonoSynth('sine', 400, .3, 0, .3, 2., .5, (.02, 1., .7, 1.), seed=728), lv=-22, mono=True); s.play('sub', 0, 'A1:2 G1/:2 | F1/:3', .8); s.pad('low', 0, 2, 52, 4, .6); s.play('g', 0, 'E4~:.5 F4~:1 E4~:.5 C4~:2 | A3~:4', .6); s.play('vc', 0, 'R:2 E3:2 | C3v:4', .5); s.hits('kit', 0, 'bombo', [0, .35], .8); s.hits('kit', 1, 'bombo', [0, .35], .55); return fin(s, -18, 'dark')


def busted():
    s = base('busted', 88, 2, 731); s.harm(0, 'E7b9 | Am9'); s.play('br', 0, 'B4^.:.5 B4^.:.5 D5^:1 C5h:.5 B4:.5 G#4:1 | A4v:3', .85); s.play('tp', 0, 'G#4^.:.5 G#4^.:.5 B4^:1 A4h:.5 G#4:.5 F4:1 | E4v:3', .75); s.play('st', 0, '[E3 G#3 D4 F4]^:.4 R:.1 [E3 G#3 D4 F4]^:.4 R:.1 [E3 G#3 D4 F4]t:3 | [A2 E3 C4 G4]t:3', .8, voice=0); s.play('bass', 0, 'E2:.5 E2:.5 E2:1 F2:1 G#2:1 | A1:3', .9); s.hits('kit', 0, 'taiko', [0, .5, 1], .85); s.hits('kit', 1, 'taiko', [0], .95); s.hits('kit', 1, 'crash_dark', [0], .5); s.hits('kit', 0, 'snare_tight', [2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75], .5); return fin(s, -16)


def start():
    s = base('start', 84, 2, 741); s.harm(0, 'Am9 | E7b9'); s.play('g', 0, 'A2~:.25 E3~:.25 B3~:.25 E4~:.25 F4~:1 E4~:.5 C4~:.5 D4~:1 | [E2 B2 G#3 D4 G#4 B4]~:4', .7); s.play('tp', 0, 'R:1 F5v:1 E5h:.5 C5:.5 D5h:1 | B4v:3', .55); s.pad('st', 0, 2, 60, 4, .42); s.hits('kit', 0, 'cajon', [0, 1.5, 2.5], .7); s.hits('kit', 1, 'bombo', [0], .75); s.play('bass', 0, 'A1:2.5 A1:.5 C2:1 | E1:3.5', .8); return fin(s, -17)


def wanted():
    s = base('wanted', 120, 2, 751); s.harm(0, 'Am | Bbmaj7'); s.play('st', 0, 'A3^.:.25 A3.:.25 A3.:.25 A3.:.25 Bb3^.:.25 A3.:.25 A3.:.25 A3.:.25 A3^.:.25 A3.:.25 C4^.:.25 A3.:.25 Bb3^:1 | [A3 E4 Bb4]^t:2.5', .85, voice=0); s.play('br', 0, 'R:3 Bb4^:1 | A4^v:2.5', .85); s.play('bass', 0, 'A1:.5 A1:.5 Bb1:.5 A1:1.5 C2:1 | A1:3', .95); s.hits('kit', 0, 'taiko', [0, 1, 2, 2.5, 3, 3.5], .8); s.hits('kit', 1, 'taiko', [0], 1.); s.hits('kit', 1, 'crash_dark', [0], .6); return fin(s, -16)


def discovery():
    s = base('discovery', 80, 2, 761); s.harm(0, 'Fmaj9 | Am9'); s.play('kal', 0, 'R:.5 A4:.25 C5:.25 E5:.5 F5:1 E5:.5 G5:.5 A5:.5 | C6:3', .6); s.play('g', 0, '[F2 C3 A3 E4]~:4 | [A2 E3 B3 C4 G4]~:4', .55); s.pad('pad', 0, 2, 66, 5, .5); s.pad('st', 0, 2, 64, 4, .35); s.hits('kit', 0, 'chimes', [0], .6); return fin(s, -19)


def chapter():
    s = base('chapter', 66, 3, 771); s.harm(0, 'Am9 | Fmaj9 | E7b9'); s.track('ch', Choir(779, 'o', 4), lv=-26, rev=.6); s.pad('ch', 0, 3, 60, 4, .55); s.pad('st', 0, 3, 60, 5, .5); s.play('tp', 0, 'E5:.5 F5v:2 E5h:.5 C5:1 | D5h:.5 A4v:3.5 | R:1 G#4:1 B4v:2', .7); s.play('g', 0, 'A2~:.5 E3~:.5 B3~:.5 C4~:.5 E4~:.5 G4~:1.5 | F2~:.5 C3~:.5 A3~:.5 E4~:.5 G4~:2 | [E2 B2 G#3 D4 F4]~:4', .6); s.play('vc', 0, 'A2v:4 | F2v:4 | E2v:4', .6); s.hits('kit', 0, 'bombo', [0, 2.5], .75); s.hits('kit', 1, 'bombo', [0, 2.5], .7); s.hits('kit', 2, 'bombo', [0], .9); s.hits('kit', 1, 'cym_swell', [2], .5); s.play('bass', 0, 'A1:4 | F1:4 | E1:4', .7); return fin(s, -17)


L = dict(stinger_passed=(passed, -20, 'mission passed, 5 s'), stinger_failed=(failed, -21, 'mission failed'), stinger_wasted=(wasted, -21, 'knocked out, hospital'), stinger_busted=(busted, -20, 'arrested'), stinger_start=(start, -23, 'mission begins / title card'), stinger_wanted=(wanted, -21, 'first wanted star'), stinger_discovery=(discovery, -25, 'new place or landmark'), stinger_chapter=(chapter, -20, 'chapter card'))


def one(k):
    f, lvl, note = L[k]; x = f(); pk = np.abs(x).max(); x = x / pk * db(-1.5); P = R + '/assets_src/audio/master'; sf.write(f'{P}/sfx/{k}.wav', x.astype(np.float32), SR, subtype='FLOAT')
    return k, dict(id=k, files=[dict(name='sfx/' + k, dur=round(len(x) / SR, 3), ch=2)], loop=False, gain=round(float(db(lvl - lufs(x))), 4), category='stinger', minDist=1, maxDist=1, kbps=112, note=note)


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as e: d = dict(e.map(one, L))
    json.dump(d, open(R + '/assets_src/audio/master/reg/stingers.json', 'w'), ensure_ascii=False, indent=1)
    for k, v in d.items(): print(k, v['files'][0]['dur'], 's gain', v['gain'])
