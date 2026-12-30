"""Station signatures for the six stations. logo(station, talk, variant) composes one jingle around `talk` seconds of speech: opening hook, thin vamp that waits for the voice, closing hit.
  jingles.py            renders the wordless sweepers logo_<station>_a|b (hook + hit)
Used by radio_mix.py with the real length of every spoken station id."""
import math
from lib import *
import soundfile as sf


def bars_for(talk, bar, extra=.15): return max(0, math.ceil((talk + extra) / bar))


def _end(s, x, curve='pop', amt=.35, drive=1.15): return master(trim_tail(x, -55, .2), -15, drive, 0, 1.8, curve=curve, amt=amt)


def neblina(talk, v):
    s = M('jn', 126, 4, 601 + v, tail=3.); s.track('mar', Mallet(601, kind='marimba'), lv=-21, pan=-.25, rev=.18); s.track('st', Strings(602, 6), lv=-22, rev=.25); s.track('tp', Line('trumpet', 603), lv=-19, pan=.1, rev=.25); s.track('tb', Line('trombone', 604), lv=-20, pan=-.15, rev=.25); s.track('fog', Line('tuba', 605), lv=-19, rev=.5); s.track('kit', Kit(606), lv=-20, rev=.25); s.track('gl', Mallet(607, kind='glock'), lv=-28, pan=.3, rev=.3)
    n = bars_for(talk, 4 * 60 / 126); i = s.section('hook', 2); m = s.section('vamp', n); o = s.section('hit', 2); s.harm(i, 'Dm | A7' if v % 2 == 0 else 'Bb | A7'); s.harm(m, 'Dm | Dm | Bb | A7', max(1, n // 4 + 1)) if n else None; s.harm(o, 'Dm | Dm')
    s.play('fog', i, ['D2:1.5 A1:2.5', 'A1:1.5 D2:2.5'][v % 2], .8); s.play('tp', i, ['D5^.:.5 D5.:.25 D5.:.25 A5^:1 G5h:.5 F5:.5 E5:.5 D5:.5 | C#5:.5 E5:.5 G5:1 A5^:1.5 R:.5', 'F5^.:.5 F5.:.25 F5.:.25 Bb5^:1 A5h:.5 G5:.5 F5:.5 D5:.5 | E5:.5 G5:.5 C#6:1 A5^:1.5 R:.5'][v % 2], .85); s.play('tb', i, ['D4^.:.5 D4.:.25 D4.:.25 F4^:1 E4h:.5 D4:.5 C4:.5 A3:.5 | A3:.5 C#4:.5 E4:1 G4^:1.5 R:.5', 'D4^.:.5 D4.:.25 D4.:.25 F4^:1 F4h:.5 E4:.5 D4:.5 Bb3:.5 | C#4:.5 E4:.5 G4:1 E4^:1.5 R:.5'][v % 2], .8)
    for k in range(i, o + 1):
        c = ch(s.at(k)); r = near(c.root, 62); f = near(c.pcs[2], r + 7); t = near(c.pcs[1], r + 3); vv = .7 if k < m or k >= o else .42; L = [r, r, f, r, None, r, t, r, f, None, r, r, t, r, f, None]
        [s.tr['mar']['inst'].note(s.t(k, j * .25) + s.h(2), q, .15, s.hv(vv if j % 4 else vv * 1.2)) for j, q in enumerate(L) if q and (k < o or j < 1)]
    if n: s.pad('st', m, n, 58, 3, .3)
    s.hits('kit', i, 'taiko', [0, 2, 3], .7); s.hits('kit', i, 'crash', [0], .5); s.play('tp', o, 'D5^.:.5 F5.:.5 D6^v:2.5', .9); s.play('tb', o, 'D4^.:.5 A3.:.5 F4^v:2.5', .85); s.hits('kit', o, 'taiko', [0, .5, 1], .95); s.hits('kit', o, 'crash', [1], .7); s.play('gl', o, 'R:1 D6:.5 A6:.5 D7:2', .5); s.play('fog', o, 'R:1 D2v:3', .8)
    return s, _end(s, s.render(dict(rev='hall', hp=200)), 'pop')


def combi(talk, v):
    s = M('jc', 108, 4, 611 + v, tail=2.5); s.track('org', ComboOrgan(611), lv=-20, pan=.2, spr=.25, rev=.05); s.track('gtr', electric(612, .2, 5200), lv=-19.5, pan=-.2, fx=lambda x: amp(x, 3, 0, 2, 2, 'twin', 2, 4), spr=.3, dly=.1); s.track('bass', bass_e(613), lv=-19, mono=True); s.track('kit', Kit(614), lv=-19, rev=.1)
    n = bars_for(talk, 4 * 60 / 108); i = s.section('hook', 2); m = s.section('vamp', n); o = s.section('hit', 1); s.harm(i, 'Am | E7' if v % 2 == 0 else 'F | E7'); s.harm(m, 'Am | Am | G | E7', n // 4 + 1) if n else None; s.harm(o, 'Am'); s.hits('kit', i, 'timbal_hi', [0, .25, .5, .75], .8)
    s.play('gtr', i, ['A4:.25 C5h:.25 E5:.5 D5:.25 E5h:.25 C5:.5 A4:.5 B4h:.5 C5:.5 D5:.5 | E5:.25 F5h:.25 E5:.5 D5:.25 B4h:.25 G#4:.5 E4v:1.5 R:.5', 'C5:.5 A4h:.5 F5:.75 E5h:.25 D5:.5 C5h:.5 A4:1 | B4:.5 G#4h:.5 E5:.75 D5h:.25 B4v:1.5 R:.5'][v % 2], .95); s.play('org', i, 'R:2 [A4 C5 E5]:.25 R:.5 [A4 C5 E5]:.25 R:1 | R:2 [G#4 B4 E5]:.25 R:.5 [G#4 B4 E5]:.25 R:1' if v % 2 == 0 else 'R:2 [A4 C5 F5]:.25 R:.5 [A4 C5 F5]:.25 R:1 | R:2 [G#4 B4 E5]:.25 R:.5 [G#4 B4 E5]:.25 R:1', .75)
    s.cumbia('kit', i, 2, fill=False); s.riff('bass', i, 2 + n, 'R - - . 5 . 8 . R - - . 5 . b .', .8, 28, 42)
    if n: s.cumbia('kit', m, n, full=False, campana=False, congas=True, fill=False, soft=.6); s.strum_grid('gtr', m, n, '..U...U.', .5, 5, .35, .15)
    s.play('gtr', o, 'A4^:.5 E5^:.5 A5^:1', .95); s.play('org', o, '[A4 C5 E5]^:.5 [G#4 B4 E5]^:.5 [A4 C5 E5 A5]^:1', .9); s.play('bass', o, 'A1:.5 E2:.5 A1:1', .95); s.hits('kit', o, 'timbal_lo', [0, .5, 1], .95); s.hits('kit', o, 'crash', [1], .7); s.hits('kit', o, 'bell', [0, .5, 1, 1.5, 1.75], .7)
    return s, _end(s, s.render(dict(rev='plate', hp=240), (60 / 108 * .75, .25, 'echo')), 'pop')


def vals(talk, v):
    s = M('jv', 138, 3, 621 + v, tail=3.); BI = body_ir('classical'); RI = body_ir('requinto'); s.track('g1', requinto(621), lv=-19, pan=.18, fx=lambda x: conv(x, RI)[:len(x)], rev=.16); s.track('g2', nylon(622, .95), lv=-21, pan=-.25, fx=lambda x: conv(x, BI)[:len(x)], rev=.14); s.track('kit', Kit(623), lv=-22, rev=.14)
    n = bars_for(talk, 3 * 60 / 138); i = s.section('hook', 4); m = s.section('vamp', n); o = s.section('hit', 2); s.harm(i, 'Am | Dm | E7 | Am' if v % 2 == 0 else 'C | G7 | E7 | Am'); s.harm(m, 'Am | Am | E7 | E7 | E7 | E7 | Am | Am', n // 8 + 1) if n else None; s.harm(o, 'E7 | Am')
    s.play('g1', i, ['E5:.5 A5:.5 C6:.5 B5h:.5 A5:.5 E5:.5 | F5:.5 A5:.5 D6:1 C6h:.5 A5:.5 | G#5:.5 B5:.5 E6:1 D6h:.5 B5:.5 | C6:.5 B5h:.5 A5v:2', 'G5:.5 C6:.5 E6:1 D6h:.5 C6:.5 | B5:.5 G5:.5 F5:1 D5h:.5 G5:.5 | G#5:.5 B5:.5 D6:.5 C6h:.5 B5:.5 G#5:.5 | A5:.5 E5h:.5 A5v:2'][v % 2], .8)
    s.arp('g2', i, 4 + n, 'p . 3+2+1 . 3+2+1 .', .5, 0, .5, .5); s.vals('kit', i, 4 + n, .65, spoon=False); s.play('g1', o, '[G#5 B5]:.5 [B5 D6]:.5 [D6 F6]:.5 [B5 D6]:.5 [G#5 B5]:.5 [E5 G#5]:.5 | [A5 C6]:1 [E5 A5 C6]:2', .85); s.play('g2', o, 'E2:1 [G#3 D4 E4]:1 B2:1 | A2:1 [A2 E3 A3 C4 E4]:2', .75); s.hits('kit', o + 1, 'cajon', [0, 1], .8)
    return s, _end(s, s.render(dict(rev='room', hp=170)), 'acoustic', .3, 1.1)


def bajada(talk, v):
    s = M('jb', 121, 4, 631 + v, tail=3.5); K = Kit(632); s.track('kit', K, lv=-18, rev=.08); s.track('bass', MonoSynth('sine', 900, .6, 0, .2, 2.6, .05, (.004, .3, .8, .2), sub=0, seed=633), lv=-18, mono=True, fx=lambda x: tanh_sat(x * 3, 1.8)); s.track('arp', preset('glass', 634), lv=-22, pan=.2, rev=.3, dly=.35); s.track('pad', preset('airpad', 635), lv=-22, rev=.35, fx=lambda x: duck(x, kick_times(K), .6, .2)); c = Clip(); s.track('fx', c, gain=-10, rev=.4); r = np.random.default_rng(636 + v)
    n = bars_for(talk, 4 * 60 / 121); i = s.section('hook', 2); m = s.section('vamp', n); o = s.section('hit', 1); s.harm(i, 'Cm9 | Cm9' if v % 2 == 0 else 'Abmaj9 | G7#9'); s.harm(m, 'Cm9 | Cm9 | Abmaj9 | G7#9', n // 4 + 1) if n else None; s.harm(o, 'Cm9')
    s.play('arp', i, ['C5:.25 Eb5:.25 G5:.25 Bb5:.25 D6:.5 Bb5:.5 G5:.5 Eb5:.5 D5:.5 G5:.5 | C6:2 R:2', 'Eb5:.25 G5:.25 C6:.25 Eb6:.25 G6:.5 Eb6:.5 C6:.5 Bb5:.5 G5:.5 F5:.5 | Eb5:1 B4:1 D5:2'][v % 2], .8); s.pad('pad', i, 2 + n, 62, 5, .5); s.beat('kit', i, {'kdeep': 'x...x...x...x...', 'eho': '..x...x...x...x.', 'eclap': '....x.......x...'}, .25, 1, .85); s.beat('kit', i + 1, {'kdeep': 'x...............', 'eclap': '............x...'}, .25, 1, .8); s.play('bass', i, 'C2:.75 C2:.75 G1:.5 C2:2 | C2:4' if v % 2 == 0 else 'Ab1:.75 Ab1:.75 Eb2:.5 Ab1:2 | G1:4', .85)
    if n: s.beat('kit', m, {'erim': '...x..x...x.....', 'eshk': 'xoxoxoxoxoxoxoxo'}, .25, n, .45)
    c.add(s.t(o) - 1.4, riser(1.4, r, 300, 9000, 98.), .6); c.add(s.t(o), impact(r, 3.), .9); s.play('bass', o, 'C1:3', .95); s.play('pad', o, '[C4 Eb4 G4 Bb4 D5]:3', .7); s.play('arp', o, 'G6:.25 D6:.25 Bb5:.25 G5:.25 D5:2', .6)
    return s, _end(s, s.render(dict(rev='bigplate', hp=220), (60 / 121 * .75, .42, 'pp')), 'club', .35)


def farol(talk, v):
    s = M('jf', 74, 4, 641 + v, swing=.16, swing_unit=.5, tail=4.); UB = lambda x: conv(x, body_ir('upright'))[:len(x)]; s.track('ep', TinePiano(641), lv=-19.5, fx=lambda x: tremolo(x, 4.2, .25, .4), rev=.2); s.track('vib', Mallet(642, kind='vibes'), lv=-22, pan=.25, rev=.28); s.track('bass', upright(643), lv=-19, fx=UB, mono=True); s.track('kit', Kit(644), lv=-25, rev=.12)
    n = bars_for(talk, 4 * 60 / 74, -.9); i = s.section('hook', 1); m = s.section('vamp', n); o = s.section('hit', 1); s.harm(i, 'Dm9 G13' if v % 2 == 0 else 'Ebmaj9 Db9'); s.harm(m, 'Cmaj9 | Am9 | Dm9 | G13', n // 4 + 1) if n else None; s.harm(o, 'Cmaj9')
    s.comp('ep', i, 1 + n, ['X-------x-------', '..x.....x-------'], .25, 60, 4, .5, dur=1.4); s.walk('bass', i, 1 + n, .6, 28, 45, two=True); s.beat('kit', i, {'swirl_long': 'x...x...x...x...', 'hat_pedal': '....x.......x...'}, .25, 1 + n, .7)
    s.play('vib', i, ['A4:.5 C5:.5 E5:.5 D5:.5 B4:1 R:1', 'G5:.5 F5:.5 D5:.5 Bb4:.5 Ab4:1 R:1'][v % 2], .6); s.play('vib', o, 'G5:.5 E5:.5 B4:.5 D5:2.5', .55); s.play('ep', o, '[C3 E4 G4 B4 D5]~:3', .5); s.play('bass', o, 'C2:3', .6)
    x = s.render(dict(rev='chamber', hp=200)); x = lofi(x, 645, .8) + vinyl(len(x), np.random.default_rng(645), .8, .8) * .5; return s, _end(s, x, 'dark', .3, 1.1)


def dembow(talk, v):
    s = M('jd', 98, 4, 651 + v, tail=2.5); K = Kit(652); s.track('kit', K, lv=-17, rev=.05); s.track('bass', MonoSynth('sine', 1000, .6, 0, .2, 2.4, .05, (.004, .3, .7, .08), seed=653), lv=-18, mono=True, fx=lambda x: tanh_sat(x * 3, 2.)); s.track('q', Line('quena', 654), lv=-19, rev=.25, dly=.25); s.track('st', preset('stab', 655), lv=-21, rev=.2); s.track('br', preset('brassy', 656), lv=-21, rev=.2); c = Clip(); s.track('fx', c, gain=-10, rev=.3); r = np.random.default_rng(657 + v)
    n = bars_for(talk, 4 * 60 / 98); i = s.section('hook', 2); m = s.section('vamp', n); o = s.section('hit', 1); s.harm(i, 'Gm | D7' if v % 2 == 0 else 'Eb | D7'); s.harm(m, 'Gm | Eb | Cm | D7', n // 4 + 1) if n else None; s.harm(o, 'Gm'); R_ = {'kdem': 'x...x...x...x...', 'sdem': '...x..x....x..x.', 'eh': 'x.x.x.x.x.x.x.x.'}
    s.beat('kit', i, R_, .25, 1); s.beat('kit', i + 1, {**R_, 'sdem': '...x..x..xxxxxxx'}, .25, 1); s.riff('bass', i, 2 + n, 'R . . R . . R . R . . R . . b .', .85, 31, 43); s.play('q', i, ['G5:.75 Bb5h:.25 D6:.5 Bb5:.5 G5v:1.5 R:.5 | A5:.75 C6h:.25 F#5:.5 A5:.5 D5v:1.5 R:.5', 'Bb5:.75 G5h:.25 Eb6:.5 D6:.5 Bb5v:1.5 R:.5 | C6:.75 A5h:.25 F#5:.5 Eb5:.5 D5v:1.5 R:.5'][v % 2], .9); s.comp('st', i, 2, 'x..x..x.x..x..x.', .25, 62, 3, .55, dur=.14)
    if n: s.beat('kit', m, {'kdem': 'x...x...x...x...', 'erim': '...x..x....x..x.'}, .25, n, .6)
    c.add(s.t(o) - .9, riser(.9, r, 400, 9000), .6); c.add(s.t(o), impact(r, 2.4), .8); s.play('br', o, '[G4 Bb4 D5 G5]^:.75 [G4 Bb4 D5 G5]^:.25 R:.5 [G4 Bb4 D5 G5]^:1', .95); s.play('bass', o, 'G1:.75 G1:.25 R:.5 G1:1.2', .95); s.beat('kit', o, {'kdem': 'x..x..x.........', 'sdem': 'x..x..x.........'}, .25, 1)
    return s, _end(s, s.render(dict(rev='room', hp=230), (60 / 98 * .75, .3, 'pp')), 'club', .35)


LOGO = dict(neblina=neblina, combi=combi, vals=vals, bajada=bajada, farol=farol, dembow=dembow)


def logo(st, talk, v=0):
    """returns (audio, second where the voice may start, second where the closing hit falls)"""
    s, x = LOGO[st](talk, v); m = {a: b for a, b, c in s.mark}; return x, s.t(m['vamp']) - {'neblina': .35, 'combi': .45, 'vals': .3, 'bajada': 1.2, 'farol': .5, 'dembow': .4}[st], s.t(m['hit'])


def one(a):
    st, v = a; s, x = LOGO[st](0., v); i = f"logo_{st}_{'ab'[v]}"; P = R + '/assets_src/audio/master'; os.makedirs(P + '/music', exist_ok=True); sf.write(f'{P}/music/{i}.wav', x.astype(np.float32), SR, subtype='FLOAT'); return i, round(len(x) / SR, 2), round(lufs(x), 1), round(float(np.abs(x).max()), 2)


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(3) as e:
        for q in e.map(one, [(s, v) for s in LOGO for v in (0, 1)]): print(*q, flush=True)
