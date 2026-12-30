"""La Combi Sonica 94.5 - chicha / cumbia psicodelica. All themes original."""
from lib import *
ST = 'combi'
TREM = lambda r=5.6, d=.42: (lambda x: tremolo(x, r, d))


def lead_amp(drive=2.6, tr=None, wh=None, cab='combo', treble=3., mid=0., pres=2.):
    def f(x):
        if wh is not None: x = wah(x, wh(len(x)), 420., 2300., 4.2, .9)
        y = amp(x, drive, -2., mid, treble, cab, pres, 3.)
        return tremolo(y, *tr) if tr else y
    return f


def band(s, seed, lead=(2.6, (5.6, .38), None), org='v', orglv=-21.5, gtrlv=-17.5, kitlv=-17.5, basslv=-18.5, spr=.38, dly=.10, rh=-26.5):
    s.track('kit', Kit(seed), lv=kitlv, comp=dict(thr=-20, ratio=2.2, att=.012, rel=.12), rev=.07, stem='kit')
    s.track('bass', bass_e(seed + 1, 2100), lv=basslv, fx=lambda x: amp(x, 1.7, 3., -1., -3., 'bass', 0, 5.), mono=True, eq=[('peak', 90, .9, 2), ('peak', 750, .9, 1.5)])
    s.track('gtr', electric(seed + 2, .16, 9000), lv=gtrlv, pan=-.10, fx=lead_amp(lead[0], lead[1], lead[2]), eq=[('hp', 170, .7), ('peak', 2500, .9, 2)], spr=spr, dly=dly, rev=.04)
    s.track('gr', electric(seed + 3, .28, 7000), lv=rh, pan=.52, fx=lambda x: amp(x, 1.5, -4., -1., 2., 'twin', 1.), eq=[('hp', 260, .7)], spr=.12)
    s.track('org', ComboOrgan(seed + 4), lv=orglv, pan=-.42, fx=lambda x: chorus(tanh_sat(x * 1.4, 1.25) / 1.3, 5.8, .9, 4., .2), eq=[('hp', 200, .7), ('peak', 1500, .8, 1.5), ('hs', 6000, .7, -2)], rev=.10, spr=.10)


CHOP = '.D.D.D.D'; B1 = 'R - - . 3 - 5 -'; B2 = 'R - - 5 3 - 5 8'


def paradero():
    s = M('paradero', 100, 4, 11, tail=3.5); band(s, 11)
    A = 'Em | Em | D | Em | C | D | B7 | Em'; B = 'G | D | Em | Em | C | G | B7 | Em'
    a1 = """R:.5 B4^:.5 E5:.5 G5h:.5 F#5h:.5 E5h:.5 D5:.5 B4:.5 | D5:1 B4:.5 A4h:.5 B4v:2 | R:.5 A4^:.5 D5:.5 F#5h:.5 E5h:.5 D5h:.5 B4:.5 A4:.5 | B4:1 G4:.5 A4h:.5 E4v:2 |
            R:.5 C5^:.5 E5:.5 G5h:.5 A5:.5 G5h:.5 E5:.5 C5:.5 | D5:1 F#5/:.5 E5:.5 D5v:2 | R:.5 D#5^:.5 F#5:.5 A5:.5 G5h:.5 F#5h:.5 D#5:.5 B4:.5 | E5b:1.5 D5:.5 E5v:2"""
    b1 = """G5:1.5 F#5:.5 E5:1 D5:1 | F#5:1.5 E5:.5 D5:1 A4:1 | B4:.5 D5:.5 E5:1 G5:1 E5:1 | D5:.5 E5:.5 B4v:3 | E5:1.5 G5:.5 A5:1 G5:1 | B5:1.5 A5:.5 G5:1 D5:1 | F#5:1 A5:1 G5:.5 F#5:.5 D#5:1 | E5v:4"""
    i0 = s.section('intro', 8); s.harm(i0, 'Em | Em | Em | Em | Em | Em | D | B7')
    kt = s.tr['kit']['inst']; s.beat('kit', i0, {'guiro_long': 'x...x...x...x...', 'guiro_down': '..o...o...o...o.', 'guiro_up': '...o...o...o...o'}, .25, 4, .8); s.cumbia('kit', i0 + 4, 4, full=False, campana=False); s.riff('bass', i0 + 4, 4, B1, .7, step=.5)
    s.play('gtr', i0, 'E4^/:1.5 G4:.5 A4:.5 B4b:1.5 | R:2 D5:.5 B4h:.5 A4:.5 G4h:.5 | E4v:4 | R:1 E5t:3', .72); s.play('gtr', i0 + 4, 'E4^/:1.5 G4:.5 A4:.5 B4b:1.5 | R:2 D5:.5 B4h:.5 A4:.5 G4h:.5 | F#4:1 A4:1 D5:1 A4:1 | B4t:4', .72)
    a = s.section('A', 16); s.harm(a, A, 2); s.cumbia('kit', a, 16, congas=True); s.riff('bass', a, 16, B1, .78, step=.5); s.strum_grid('gr', a, 16, CHOP, .5, 7, .55, .16); s.play('gtr', a, a1, .8); s.play('gtr', a + 8, a1, .82)
    s.play('org', a + 8, diatonic(mel(a1)[0], scale('E', 'harm') if False else scale('E', 'minor'), -2), .55, legato=.7)
    for k in (3, 7): s.play('org', a + k, 'R:2 [E5 G5]:.25 R:.25 [E5 G5]:.25 R:.25 [F#5 A5]:.25 R:.25 [E5 G5]:.5', .6)
    b = s.section('B', 8); s.harm(b, B); s.cumbia('kit', b, 8, bongo=True); s.riff('bass', b, 8, B2, .8, step=.5); s.strum_grid('gr', b, 8, '.D.D.DDu', .5, 3, .55, .16); s.play('gtr', b, b1, .85); s.play('org', b, diatonic(mel(b1)[0], scale('G', 'major'), -2), .7, legato=.85)
    c = s.section('organ solo', 16); s.harm(c, 'Em | Em | A | Em | Em | Em | D | Em', 2); s.cumbia('kit', c, 16); s.riff('bass', c, 16, B1, .78, step=.5); s.strum_grid('gr', c, 16, CHOP, .5, 7, .5, .16)
    s.play('org', c, """B5:.25 A5:.25 G5:.25 E5:.25 G5:.5 E5:.5 D5:.5 E5:.5 B4:1 | R:1 E5:.25 G5:.25 A5:.5 B5:.5 A5:.25 G5:.25 A5:1 | C#6:.5 A5:.5 E5:.5 C#5:.5 E5:1 A5:1 | G5g:.5 F#5:.25 E5:.25 D5:.5 B4:.5 E5:2 |
        E6^:.25 D6:.25 B5:.25 A5:.25 E6:.25 D6:.25 B5:.25 A5:.25 G5:.5 A5:.5 B5:1 | R:.5 B5:.25 D6:.25 E6:.5 D6:.5 B5:.5 A5:.5 G5:.5 E5:.5 | F#5:.5 A5:.5 D6:1 C#6:.5 D6:.5 A5:1 | B5:.5 G5:.5 E5:1 [E5 G5 B5]:2""", .85, legato=.82)
    s.play('org', c + 8, improv(s, c + 8, 8, scale('E', 'dorian'), 71, 91, 5, [[.25] * 4, [.5, .25, .25], [.5, .5], [.25, .25, .5], [1]], .15, .5), .85, legato=.8); s.play('gtr', c + 7, 'R:2.5 B4:.5 D5:.5 E5b:.5', .7)
    d = s.section('B2', 8); s.harm(d, B); s.cumbia('kit', d, 8, bongo=True); s.riff('bass', d, 8, B2, .8, step=.5); s.strum_grid('gr', d, 8, '.D.D.DDu', .5, 3, .55, .16); s.play('gtr', d, b1, .88); s.play('org', d, diatonic(mel(b1)[0], scale('G', 'major'), -2), .7, legato=.85)
    e = s.section('A out', 8); s.harm(e, A); s.cumbia('kit', e, 8); s.riff('bass', e, 8, B1, .8, step=.5); s.strum_grid('gr', e, 8, CHOP, .5, 7, .55, .16); s.play('gtr', e, a1, .88); s.play('org', e, diatonic(mel(a1)[0], scale('E', 'minor'), -2), .62, legato=.75)
    o = s.section('coda', 4); s.harm(o, 'C | D | B7 | Em'); s.cumbia('kit', o, 3, fill=False); s.riff('bass', o, 3, B2, .82, step=.5); s.strum_grid('gr', o, 3, CHOP, .5, 7, .55, .16); s.play('gtr', o, 'E5t:4 | F#5t:4 | A5:.5 G5h:.5 F#5h:.5 D#5:.5 B4:.5 A4:.5 F#4:.5 D#4:.5 | E4~:4', .9); s.play('org', o, '[E5 G5]:4 | [F#5 A5]:4 | [D#5 F#5 A5]:4 | [E5 G5 B5]:3', .7); s.play('bass', o + 3, 'E2:3', .9); s.hits('kit', o + 3, 'crash', [0], .8); s.hits('kit', o + 3, 'timbal_lo', [0], .9)
    x = s.render(dict(rev='plate', hp=250), (60 / 100 * .75, .36, 'echo'))
    return dict(audio=trim_tail(master(x, -14, 1.25, .5, 2.2, air=1.5)), title='Paradero Final', artist='Los Satelites del Paradero', station=ST, bpm=100, key='E minor', form=s.mark, note='Cumbia psicodelica. Pentatonic call-and-answer between spring-reverb guitar and combo organ; relative-major B section in thirds; organ solo over i-IV vamp; tremolo-picked coda.')


def semaforo():
    s = M('semaforo', 108, 4, 23, tail=3.5); W = lambda n: .5 + .5 * np.sin(TWO_PI * 108 / 60 / 2 * np.arange(n) / SR - 1.2); band(s, 23, lead=(3.4, None, W), orglv=-18.5, gtrlv=-19, kitlv=-17.5)
    A = 'Am | G | F | E7 | Am | G | F E7 | Am'; V = 'Dm | Am | E7 | Am | Dm | Am | F | E7'
    th = """A5^:.5 E5:.25 A5:.25 C6:.5 A5:.5 B5:.5 A5:.25 G5:.25 E5:1 | G5:.5 D5:.25 G5:.25 B5:.5 G5:.5 A5:.5 G5:.25 F5:.25 D5:1 | F5:.5 C5:.25 F5:.25 A5:.5 F5:.5 G5:.5 F5:.25 E5:.25 C5:1 | E5g:.5 G#4:.5 B4:.5 D5:.5 C5:.25 B4:.25 A4:.5 B4:1 |
            A5^:.5 E5:.25 A5:.25 C6:.5 A5:.5 E6:.5 D6:.25 C6:.25 A5:1 | B5:.5 G5:.25 B5:.25 D6:.5 B5:.5 C6:.25 B5:.25 A5:.25 G5:.25 D5:1 | F5:.5 A5:.5 C6:1 E5:.5 G#5:.5 B5:1 | A5:1 R:.5 E5:.25 G5:.25 A5:2"""
    i0 = s.section('intro', 8); s.harm(i0, 'Am | Am | Am | Am | Am | G | F | E7'); s.beat('kit', i0, {'bell': 'X.x.X.x.X.x.X.x.', 'kick': 'x...x...x...x...'}, .25, 2, .75); s.cumbia('kit', i0 + 2, 6, full=False); s.riff('bass', i0 + 2, 6, B1, .75, step=.5); s.play('org', i0 + 4, 'A5:.25 R:.25 A5:.25 R:.25 C6:.25 R:.25 A5:.25 R:1.25 E5:.5 | G5:.25 R:.25 G5:.25 R:.25 B5:.25 R:.25 G5:.25 R:1.25 D5:.5 | F5:.25 R:.25 F5:.25 R:.25 A5:.25 R:.25 F5:.25 R:1.25 C5:.5 | E5:.5 D5:.5 C5:.5 B4:.5 G#4:.5 B4:.5 D5:.5 E5:.5', .75, legato=.6); s.play('gtr', i0 + 2, 'R:2 A3:.5 C4:.5 D4:.5 E4b:.5 | R:4 | R:2 A3:.5 C4:.5 D4:.5 E4b:.5', .8)
    a = s.section('A', 16); s.harm(a, A, 2); s.cumbia('kit', a, 16); s.riff('bass', a, 16, B2, .8, step=.5); s.strum_grid('gr', a, 16, CHOP, .5, 5, .55, .15); s.play('org', a, th, .85, legato=.72); s.play('org', a + 8, th, .85, legato=.72); s.play('org', a + 8, transpose(diatonic(mel(th)[0], scale('A', 'minor'), -2), 0), .6, legato=.72)
    for k in (0, 4, 8, 12): s.play('gtr', a + k + 3, 'R:3 E4:.25 G4h:.25 A4b:.5', .7)
    v = s.section('verse', 16); s.harm(v, V, 2); s.cumbia('kit', v, 16, bongo=True); s.riff('bass', v, 16, B1, .78, step=.5); s.strum_grid('gr', v, 16, '.D.D.DDu', .5, 5, .5, .15)
    s.play('gtr', v, """D5:.5 F5:.5 A5b:1 G5:.5 F5h:.5 D5:1 | E5:.5 C5h:.5 A4:1 R:.5 C5:.5 E5:.5 C5:.5 | B4:.5 D5:.5 G#5:1 F5:.5 E5h:.5 D5:.5 B4:.5 | C5:.5 E5:.5 A5v:3 | F5:.5 A5:.5 D6b:1 C6:.5 A5h:.5 F5:1 | E5:.5 A5:.5 C6:1 B5:.5 A5h:.5 E5:1 | F5t:2 A5t:2 | G#5t:2 E5:.5 D5h:.5 B4:.5 G#4:.5""", .85)
    s.play('gtr', v + 8, improv(s, v + 8, 8, lambda c: scale('A', 'harm') if c.sym in ('E7',) else scale('A', 'minor'), 62, 86, 9, [[.5, .5], [.25, .25, .5], [1], [.5, .25, .25]], .2, .5), .85); s.pad('org', v, 16, 67, 3, .4)
    k = s.section('percussion break', 8); s.harm(k, 'Am | Am | Am | Am | Am | G | F | E7'); s.cumbia('kit', k, 8, campana=True, bongo=True, hat=True); s.beat('kit', k, {'timbal_hi': 'x..x..x...x.x...', 'timbal_lo': '.......x.....x.x'}, .25, 4, .7); s.riff('bass', k + 4, 4, B1, .8, step=.5)
    s.info['vox'] = [(s.t(k, 0), 'x_semaforo1'), (s.t(k + 2, 0), 'x_semaforo2'), (s.t(k + 4, 0), 'x_semaforo3')]; s.play('org', k + 4, 'A5t:4 | B5:2 G5:2 | [A5 C6]:4 | [G#5 B5]:3 R:1', .7)
    b = s.section('A2', 16); s.harm(b, A, 2); s.cumbia('kit', b, 16, hat=True); s.riff('bass', b, 16, B2, .83, step=.5); s.strum_grid('gr', b, 16, CHOP, .5, 5, .55, .15); s.play('org', b, th, .88, legato=.72); s.play('org', b, diatonic(mel(th)[0], scale('A', 'minor'), -2), .6, legato=.72); s.play('org', b + 8, th, .88, legato=.72); s.play('gtr', b + 8, transpose(mel(th)[0], -12), .8)
    o = s.section('coda', 4); s.harm(o, 'F | E7 | Am | Am'); s.cumbia('kit', o, 2, fill=False); s.riff('bass', o, 2, B2, .83, step=.5); s.strum_grid('gr', o, 2, CHOP, .5, 5, .55, .15); s.play('org', o, '[F5 A5 C6]:2 [A5 C6 F6]:2 | [G#5 B5 D6]:2 [B5 D6 E6]:2 | [A5 C6 E6]:.5 R:.5 [A5 C6 E6]:.5 R:.5 [A5 C6 E6]:2', .85); s.play('gtr', o + 2, 'A4^:.5 R:.5 A4^:.5 R:.5 A4^:2', .9); s.play('bass', o + 2, 'A1:.5 R:.5 A1:.5 R:.5 A1:2', .9); s.hits('kit', o + 2, 'timbal_lo', [0, 1, 2], .95); s.hits('kit', o + 2, 'crash', [0, 2], .7); s.hits('kit', o + 2, 'kick', [0, 1, 2], .9)
    x = s.render(dict(rev='plate', hp=250), (60 / 108 * .75, .34, 'echo')); x = shout(x, s, -17)
    return dict(audio=trim_tail(master(x, -14, 1.25, .5, 2.2, air=1.5)), title='El Semaforo de Angamos', artist='Conjunto Ambar y Rojo', station=ST, bpm=108, key='A minor', form=s.mark, note='Farfisa-style combo organ carries a two-bar sequence down the Andalusian cadence; auto-wah guitar answers, then takes verse and solo; percussion break with animador shouts.')


def shout(x, s, lv=-17, wet=.5):
    """animador voice (our own TTS) through tape echo, only if the take exists"""
    import soundfile as sf, glob
    for t, i in s.info.get('vox', []):
        p = f'{R}/assets_src/audio/voice_raw/{i}.wav'
        if not os.path.exists(p): continue
        v, sr = sf.read(p); v = v if sr == SR else signal.resample_poly(v, SR, sr); v = hp(v, 160); v = comp(v / np.abs(v).max(), -20, 3, .004, .1, 8); v = dsp.eq(v, ('peak', 2600, .9, 4)); v = tanh_sat(v * 1.6, 1.6); v = v * db(lv + 6 - lufs(v)) ; z = np.zeros((len(x), 2)); add_at(z, stereo(v), sec(t)); e = echo(z, .333, .42, 3200, 260); x = x * (1 - .35 * np.clip(np.interp(np.arange(len(x)), [sec(t) - 2400, sec(t), sec(t) + len(v), sec(t) + len(v) + 9600], [0, 1, 1, 0]), 0, 1))[:, None] + z + e[:len(x)] * wet
    return x


def huayco():
    s = M('huayco', 96, 4, 37, tail=4.0); kt = 37
    s.track('kit', Kit(kt), lv=-17.8, comp=dict(thr=-20, ratio=2.2, att=.012, rel=.12), rev=.10); s.track('bass', bass_e(38, 1900), lv=-18.5, fx=lambda x: amp(x, 1.6, 3., -1., -4., 'bass', 0, 5.), mono=True)
    s.track('g1', electric(39, .2, 9500), lv=-17.5, pan=-.18, fx=lambda x: chorus(amp(x, 1.9, -3., 0., 3.5, 'twin', 2., 4.), .8, 2.2, 9., .4), eq=[('hp', 180, .7), ('peak', 3000, .9, 2)], dly=.22, rev=.10, spr=.15); s.track('g2', electric(40, .24, 8000), lv=-22, pan=.36, fx=lambda x: amp(x, 1.8, -3., 0., 2., 'twin', 1., 3.), dly=.12, spr=.15); s.track('gr', electric(41, .28, 7000), lv=-27, pan=.55, fx=lambda x: amp(x, 1.4, -4., -1., 2., 'twin', 1.), eq=[('hp', 260, .7)])
    s.track('syn', preset('brassy', 42, gain=.12), lv=-22.5, pan=0, rev=.22, width=1.3); s.track('pad', preset('juno', 43), lv=-26, rev=.2)
    A = 'Dm | Dm | F | C | Bb | F | C | Dm'; B = 'Bb | C | F | Dm | Gm | Dm | A7 | Dm'
    m1 = """R:.5 A4:.5 D5:.5 F5:.5 E5h:.5 D5h:.5 C5:.5 A4h:.5 | C5:.5 D5h:.5 A4v:3 | R:.5 C5:.5 F5:.5 A5:.5 G5h:.5 F5h:.5 D5:.5 C5h:.5 | G5:1.5 F5h:.5 G5v:2 | F5:.5 D5h:.5 Bb4:.5 D5:.5 F5:1 A5b:1 | G5:.5 F5h:.5 C5:.5 F5:.5 A5v:2 | G5:.5 E5h:.5 C5:.5 E5:.5 G5:1 F5h:.5 E5h:.5 | D5v:4"""
    m2 = """D5:1 F5:1 Bb5:1.5 A5h:.5 | G5:1 E5:1 C5:2 | A5:1.5 G5h:.5 F5:1 C5:1 | D5:.5 F5:.5 A5v:3 | Bb5:1 A5h:.5 G5h:.5 D5:1 G5:1 | F5:1 E5h:.5 D5h:.5 A4:2 | C#5:.5 E5:.5 G5:.5 Bb5:.5 A5:1 G5h:.5 E5h:.5 | D5v:4"""
    th = lambda m, k=-2: diatonic(mel(m)[0], scale('D', 'minor'), k)
    i0 = s.section('intro', 6); s.harm(i0, 'Dm | C | Bb | C | Dm | Dm'); s.play('syn', i0, '[D4 A4 D5]:3 [C4 G4 C5]:1 | [C4 G4 E5]:4 | [Bb3 F4 D5]:3 [C4 G4 E5]:1 | [C4 G4 E5]:4 | [D4 A4 F5]:4', .7); s.beat('kit', i0, {'kick': 'x...............', 'crash': 'x...............'}, .25, 1, .7); s.fillt('kit', i0 + 3, 'h.h.m.m.l.l.lll.', .25); s.cumbia('kit', i0 + 4, 2, fill=False); s.riff('bass', i0 + 4, 2, B1, .8, step=.5)
    a = s.section('A', 16); s.harm(a, A, 2); s.cumbia('kit', a, 16, hat=True); s.riff('bass', a, 16, B1, .78, step=.5); s.strum_grid('gr', a, 16, CHOP, .5, 5, .5, .15); s.play('g1', a, m1, .82); s.play('g1', a + 8, m1, .84); s.play('g2', a + 8, th(m1), .7); s.pad('pad', a, 16, 62, 4, .4)
    b = s.section('B', 8); s.harm(b, B); s.cumbia('kit', b, 8, hat=True, bongo=True); s.riff('bass', b, 8, B2, .8, step=.5); s.strum_grid('gr', b, 8, '.D.D.DDu', .5, 5, .5, .15); s.play('g1', b, m2, .86); s.play('g2', b, th(m2), .74); s.play('syn', b, 'R:2 [F4 Bb4]:.5 [F4 Bb4]:.5 [G4 C5]:1 | [E4 G4 C5]:3 R:1 | R:2 [A4 C5]:.5 [A4 C5]:.5 [F4 A4]:1 | R:4 | R:2 [G4 Bb4]:.5 [G4 Bb4]:.5 [F4 A4]:1 | R:4 | [E4 A4 C#5]:4 | [F4 A4 D5]:2 R:2', .65)
    c = s.section('synth solo', 8); s.harm(c, 'Dm | Dm | F | C | Bb | C | A7 | Dm'); s.cumbia('kit', c, 8, hat=True); s.riff('bass', c, 8, B1, .8, step=.5); s.strum_grid('gr', c, 8, CHOP, .5, 5, .5, .15); s.track('ld', MonoSynth('saw', 900, 2.2, .35, .3, 1.6, .06, vib=(.14, 5.6), gain=.3), lv=-19, pan=.1, dly=.2, rev=.12)
    s.play('ld', c, """D5:.5 F5:.5 A5:1 C6:.5 A5/:.5 G5:.5 F5/:.5 | A5:2 F5:.5 D5/:.5 C5:1 | C5:.5 F5:.5 A5:1 G5:.25 A5/:.25 G5/:.25 F5/:.25 D5:1 | E5:1 G5:1 C6:1.5 G5:.5 | D6:1 Bb5:.5 F5:.5 D5:1 F5:1 | E5:.5 G5:.5 C6:1 D6:.5 C6/:.5 G5:1 | C#6:.5 A5:.5 E5:.5 G5:.5 Bb5:1 A5/:1 | D5:.5 F5:.5 A5:.5 D6:2.5""", .85); s.pad('pad', c, 8, 62, 4, .4)
    d = s.section('A2', 8); s.harm(d, A); s.cumbia('kit', d, 8, hat=True); s.riff('bass', d, 8, B1, .8, step=.5); s.strum_grid('gr', d, 8, CHOP, .5, 5, .5, .15); s.play('g1', d, m1, .86); s.play('g2', d, th(m1), .74); s.pad('pad', d, 8, 62, 4, .4)
    e = s.section('B2', 8); s.harm(e, B); s.cumbia('kit', e, 8, hat=True, bongo=True); s.riff('bass', e, 8, B2, .82, step=.5); s.strum_grid('gr', e, 8, '.D.D.DDu', .5, 5, .5, .15); s.play('g1', e, m2, .9); s.play('g2', e, th(m2), .78); s.play('syn', e, '[D4 F4 Bb4]:4 | [E4 G4 C5]:4 | [F4 A4 C5]:4 | [F4 A4 D5]:4 | [G4 Bb4 D5]:4 | [F4 A4 D5]:4 | [E4 A4 C#5]:4 | [F4 A4 D5]:4', .6)
    o = s.section('coda', 4); s.harm(o, 'Bb | C | Dm | Dm'); s.cumbia('kit', o, 2, fill=False); s.riff('bass', o, 2, B2, .82, step=.5); s.play('g1', o, 'F5t:2 D5t:2 | G5t:2 E5t:2 | D5~:4', .9); s.play('g2', o, 'D5t:2 Bb4t:2 | E5t:2 C5t:2 | F4~:4', .8); s.play('syn', o, '[Bb3 F4 D5]:4 | [C4 G4 E5]:4 | [D4 A4 F5]:4', .7); s.play('bass', o + 2, 'D2:3', .9); s.fillt('kit', o + 1, '........h.m.l.ll'); s.hits('kit', o + 2, 'crash', [0], .8); s.hits('kit', o + 2, 'kick', [0], .9)
    x = s.render(dict(rev='bigplate', hp=260), (60 / 96 * .75, .38, 'pp'))
    return dict(audio=trim_tail(master(x, -14, 1.2, .6, 2.2, air=2.)), title='Huayco de Amor', artist='Grupo Neblina Roja', station=ST, bpm=96, key='D minor', form=s.mark, note='Eighties chicha colour: chorus-and-delay twin guitars in thirds over i-III-VII moves, tom fills, analogue brass pads, mono-synth solo.')


def ultima():
    s = M('ultima', 88, 4, 51, swing=.05, swing_unit=.25, tail=5.0); band(s, 51, lead=(2.9, (4.7, .62), None), orglv=-22, gtrlv=-17.2, kitlv=-18.5, spr=.55, dly=.24); s.tr['org']['fx'] = lambda x: leslie(tanh_sat(x * 1.5, 1.8), fast=None)
    s.track('fl', Line('quena', 5), lv=-20.5, pan=.28, rev=.30, dly=.15, eq=[('hp', 300, .7)])
    A = 'Gm | Gm | Cm | Gm | Eb | F | D7 | Gm'
    m1 = """D5b:1.5 C5h:.5 Bb4:1 G4:1 | R:.5 G4:.5 Bb4:.5 C5:.5 D5v:2 | Eb5:1.5 D5h:.5 C5:1 G4:1 | Bb4:.5 A4h:.5 G4v:3 | G5b:1.5 F5h:.5 Eb5:1 Bb4:1 | A4:.5 C5:.5 F5:1 Eb5h:.5 C5:.5 A4:1 | D5:.5 F#5:.5 A5b:1 G5h:.5 F#5h:.5 Eb5:.5 D5h:.5 | G4v:4"""
    i0 = s.section('intro', 8); s.harm(i0, 'Gm | Gm | Gm | Gm | Gm | Gm | Eb | D7'); s.play('fl', i0, 'D5:3 Eb5h:.5 D5h:.5 | C5:1 Bb4h:.5 C5h:.5 G4v:2 | R:1 G4:.5 Bb4:.5 D5:1 F5:1 | D5v:4', .7); s.beat('kit', i0 + 2, {'conga': '......x.......xx', 'conga_slap': '....x.......x...', 'shaker': 'x.o.x.o.x.o.x.o.', 'kick': 'x.......x.......'}, .25, 6, .7); s.riff('bass', i0 + 4, 4, 'R - - . 5 - 7 8', .75, step=.5); s.play('gtr', i0 + 4, 'G3/^:2 R:2 | R:1 Bb3:.5 C4:.5 D4b:2 | Eb4t:4 | D4t:4', .75)
    a = s.section('A', 16); s.harm(a, A, 2); s.cumbia('kit', a, 16, campana=False); s.riff('bass', a, 16, 'R - - . 5 - 3 -', .8, step=.5); s.strum_grid('gr', a, 16, CHOP, .5, 3, .5, .2); s.play('gtr', a, m1, .82); s.play('gtr', a + 8, m1, .84); s.pad('org', a + 8, 8, 65, 3, .5)
    b = s.section('drift', 8); s.harm(b, 'Eb | Bb | F | Gm | Eb | Bb | Cm | D7'); s.cumbia('kit', b, 8, bongo=True); s.riff('bass', b, 8, 'R - - 5 3 - 5 8', .8, step=.5); s.strum_grid('gr', b, 8, CHOP, .5, 3, .5, .2); s.play('fl', b, 'G5:2 Bb5:1 G5h:1 | F5:1.5 D5:.5 F5v:2 | A5:1.5 G5h:.5 F5:1 C5:1 | D5v:4 | Bb5:2 G5:1 Eb5:1 | D5:1.5 F5:.5 Bb5v:2 | C6:1 Bb5h:.5 G5h:.5 Eb5:1 C5:1 | D5v:4', .8); s.play('gtr', b, 'R:3 Eb5:.5 D5h:.5 | R:3 D5:.5 C5h:.5 | R:3 C5:.5 A4h:.5 | R:2 G4:.5 Bb4:.5 D5b:1 | R:3 G5:.5 Eb5h:.5 | R:3 F5:.5 D5h:.5 | R:2 Eb5t:2 | D5t:4', .7); s.pad('org', b, 8, 65, 3, .5)
    c = s.section('guitar solo', 16); s.harm(c, 'Gm | Gm | F | Gm | Gm | Gm | Eb | D7', 2); s.cumbia('kit', c, 16, hat=True); s.riff('bass', c, 16, 'R - - . 5 - 7 8', .82, step=.5); s.strum_grid('gr', c, 16, CHOP, .5, 3, .5, .2); s.play('gtr', c, improv(s, c, 16, lambda q: scale('G', 'harm') if q.sym == 'D7' else scale('G', 'pentm'), 58, 86, 14, [[.5, .5], [1], [.25, .25, .5], [1.5, .5], [.5, .25, .25], [2]], .18, .5), .88); s.pad('org', c, 16, 65, 3, .45)
    d = s.section('A2', 8); s.harm(d, A); s.cumbia('kit', d, 8); s.riff('bass', d, 8, 'R - - . 5 - 3 -', .82, step=.5); s.strum_grid('gr', d, 8, CHOP, .5, 3, .5, .2); s.play('gtr', d, m1, .88); s.play('fl', d, transpose(diatonic(mel(m1)[0], scale('G', 'minor'), 2), 0), .6); s.pad('org', d, 8, 65, 3, .5)
    o = s.section('fade', 4); s.harm(o, 'Gm | F | Eb | D7'); s.beat('kit', o, {'conga': '......x.......xx', 'shaker': 'x.o.x.o.x.o.x.o.', 'kick': 'x.......x.......'}, .25, 3, .6); s.play('fl', o, 'D5:3 Eb5h:.5 D5h:.5 | C5:1 Bb4h:.5 C5h:.5 A4:2 | Bb4:2 G4:2 | F#4:1 A4:1 G4v:4', .65); s.play('gtr', o, 'G3/:3 R:1 | F3/:3 R:1 | Eb4t:4 | D4t:2 G3~:4', .7); s.play('bass', o, 'G1:4 | F1:4 | Eb2:4 | D2:2 G1:3', .75)
    x = s.render(dict(rev='bigplate', hp=220), (60 / 88 * .75, .46, 'echo'))
    return dict(audio=trim_tail(master(x, -14, 1.3, .3, 2.0, air=1.5)), title='La Ultima Combi', artist='Los Satelites del Paradero', station=ST, bpm=88, key='G minor', form=s.mark, note='Slow night cumbia: deep tremolo guitar drenched in spring, rotary organ pads and a quena countermelody; long pentatonic solo.')


def aji():
    s = M('aji', 116, 4, 67, tail=3.0)
    s.track('kit', Kit(67), lv=-17.2, comp=dict(thr=-20, ratio=2.2, att=.012, rel=.12), rev=.08); s.track('bass', bass_e(68, 2200), lv=-18.5, fx=lambda x: amp(x, 1.7, 3., -1., -3., 'bass', 0, 5.), mono=True); s.track('acc', Accordion(69), lv=-17.8, pan=-.2, rev=.10, eq=[('hp', 200, .7), ('peak', 2200, .8, 2)]); s.track('gr', electric(70, .28, 7000), lv=-26, pan=.5, fx=lambda x: amp(x, 1.4, -4., -1., 2., 'twin', 1.), eq=[('hp', 260, .7)], spr=.1)
    s.track('tp', lambda n: section('trumpet', s.info['tp'].ev, n, 2, 5, .35, center=.2) * 1.0, lv=-20, rev=.14); s.track('tb', lambda n: section('trombone', s.info['tb'].ev, n, 2, 6, .35, center=.35), lv=-22.5, rev=.14); s.info['tp'] = Line('trumpet', 3); s.info['tb'] = Line('trombone', 4)
    A = 'A | A | E7 | A | D | A | E7 | A'; B = 'D | A | Bm | F#m | D | A | E7 | A'
    m1 = """R:.5 E5:.5 A5:.5 C#6:.5 B5:.5 A5:.5 F#5:.5 E5:.5 | F#5:.5 A5:.5 E5:1.5 C#5:.5 E5:1 | R:.5 E5:.5 G#5:.5 B5:.5 A5:.5 G#5:.5 F#5:.5 D5:.5 | C#5:.5 E5:.5 A5:3 | R:.5 F#5:.5 A5:.5 D6:.5 C#6:.5 B5:.5 A5:.5 F#5:.5 | E5:.5 A5:.5 C#6:1.5 A5:.5 E5:1 | D5:.5 E5:.5 G#5:.5 B5:.5 D6:.5 C#6:.5 B5:.5 G#5:.5 | A5:1 R:.5 E5:.5 A5:2"""
    m2 = """F#5:1.5 G5:.25 F#5:.25 D5:1 A5:1 | E5:1.5 F#5:.25 E5:.25 C#5:1 A4:1 | D5:1 F#5:1 B5:1.5 A5:.5 | A5:.5 G#5:.5 F#5:1 C#5:2 | F#5:.5 A5:.5 D6:1.5 C#6:.5 A5:1 | C#6:.5 B5:.5 A5:1 E5:2 | G#5:.5 B5:.5 D6:1 C#6:.5 B5:.5 G#5:1 | A5:3 R:1"""
    TP = lambda b, x, v=.8: s.play(s.info['tp'], b, x, v, legato=.8); TB = lambda b, x, v=.8: s.play(s.info['tb'], b, x, v, legato=.8)
    i0 = s.section('intro', 8); s.harm(i0, 'A | D | E7 | A', 2); s.cumbia('kit', i0, 8, hat=True); s.riff('bass', i0, 8, B1, .8, step=.5); s.strum_grid('gr', i0, 8, CHOP, .5, 5, .5, .14); TP(i0, 'E5^.:.5 R:.5 E5.:.5 C#5:.5 E5:1 A5^:1 | F#5:1.5 E5:.5 D5:2 | G#5^.:.5 R:.5 G#5.:.5 E5:.5 G#5:1 B5^:1 | A5v:4 | E5^.:.5 R:.5 E5.:.5 C#5:.5 E5:1 A5^:1 | F#5:1.5 E5:.5 D5:2 | B5:.5 G#5:.5 E5:.5 D5:.5 E5:1 G#5:1 | A5^.:.5 R:3.5'); TB(i0, 'C#4^.:.5 R:.5 C#4.:.5 A3:.5 C#4:1 E4^:1 | A3:1.5 A3:.5 F#3:2 | D4^.:.5 R:.5 D4.:.5 B3:.5 D4:1 E4^:1 | C#4v:4 | C#4^.:.5 R:.5 C#4.:.5 A3:.5 C#4:1 E4^:1 | A3:1.5 A3:.5 F#3:2 | G#3:2 E3:2 | A3^.:.5 R:3.5')
    a = s.section('A', 16); s.harm(a, A, 2); s.cumbia('kit', a, 16, hat=True); s.riff('bass', a, 16, B2, .8, step=.5); s.strum_grid('gr', a, 16, CHOP, .5, 5, .5, .14); s.play('acc', a, m1, .8, legato=.9); s.play('acc', a + 8, m1, .84, legato=.9); s.play('acc', a + 8, diatonic(mel(m1)[0], scale('A', 'major'), -2), .7, legato=.9)
    for k in (3, 7, 11): TP(a + k, 'R:2.5 E5^.:.5 A5^:1', .75); TB(a + k, 'R:2.5 C#4^.:.5 E4^:1', .75)
    b = s.section('B', 16); s.harm(b, B, 2); s.cumbia('kit', b, 16, bongo=True); s.riff('bass', b, 16, B1, .8, step=.5); s.strum_grid('gr', b, 16, '.D.D.DDu', .5, 5, .5, .14); TP(b, m2, .82); TB(b, transpose(diatonic(mel(m2)[0], scale('A', 'major'), -2), -12), .8); s.play('acc', b + 8, m2, .84, legato=.92); s.play('acc', b + 8, diatonic(mel(m2)[0], scale('A', 'major'), -2), .74, legato=.92)
    c = s.section('accordion solo', 16); s.harm(c, 'A | A | E7 | E7 | E7 | E7 | A | A', 2); s.cumbia('kit', c, 16, hat=True); s.riff('bass', c, 16, B2, .8, step=.5); s.strum_grid('gr', c, 16, CHOP, .5, 5, .5, .14); s.play('acc', c, improv(s, c, 16, lambda q: scale('A', 'major') if q.sym == 'A' else scale('A', 'major'), 69, 90, 21, [[.25] * 4, [.5, .5], [.5, .25, .25], [.25, .25, .5], [1]], .12, .55), .85, legato=.85)
    for k in (8, 10, 12): TP(c + k, 'A5^.:.5 R:1 A5.:.5 C#6^:1 R:1' if k == 8 else 'B5^.:.5 R:1 G#5.:.5 E5^:1 R:1', .75); TB(c + k, 'E4^.:.5 R:1 E4.:.5 E4^:1 R:1' if k == 8 else 'D4^.:.5 R:1 D4.:.5 B3^:1 R:1', .75)
    d = s.section('A2', 8); s.harm(d, A); s.cumbia('kit', d, 8, hat=True, bongo=True); s.riff('bass', d, 8, B2, .84, step=.5); s.strum_grid('gr', d, 8, CHOP, .5, 5, .55, .14); s.play('acc', d, m1, .88, legato=.9); TP(d, diatonic(mel(m1)[0], scale('A', 'major'), -2), .72)
    o = s.section('coda', 3); s.harm(o, 'D E7 | A | A'); s.cumbia('kit', o, 1, fill=False); s.riff('bass', o, 1, B1, .85, step=.5); s.play('acc', o, '[F#5 A5 D6]:2 [G#5 B5 E6]:2 | [A5 C#6 E6]:.5 R:.5 [A5 C#6 E6]:.5 R:.5 [A5 C#6 E6]:1.5', .9); TP(o, 'A5:2 B5:2 | A5^.:.5 R:.5 A5^.:.5 R:.5 C#6^:1.5', .85); TB(o, 'F#4:2 E4:2 | E4^.:.5 R:.5 E4^.:.5 R:.5 E4^:1.5', .85); s.play('bass', o + 1, 'A1:.5 R:.5 A1:.5 R:.5 A1:1.5', .95)
    for q in (0, 1, 2): s.hits('kit', o + 1, 'timbal_lo', [q], .95); s.hits('kit', o + 1, 'kick', [q], .9)
    s.hits('kit', o + 1, 'crash', [2], .8); x = s.render(dict(rev='studio', hp=250))
    return dict(audio=trim_tail(master(x, -14, 1.2, .5, 2.2, air=1.5)), title='Aji de Domingo', artist='Sonora Doce Asientos', station=ST, bpm=116, key='A major', form=s.mark, note='Bright major-key cumbia for the lunch hour: accordion tune in thirds, trumpet/trombone answers, dominant vamp for the accordion solo.')


TRACKS = dict(combi_paradero=paradero, combi_semaforo=semaforo, combi_huayco=huayco, combi_ultima=ultima, combi_aji=aji)
