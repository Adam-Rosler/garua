"""Dembow del Sur 107.1 - reggaeton, dembow, trap, perreo with Lima colours (quena, chicha guitar, cajon). Lyrics and melodies in lyrics.py, voices by tools/audio/vocal.py. All original."""
from lib import *
from bajada import fxs
import soundfile as sf
ST = 'dembow'; VD = R + '/assets_src/audio/vocal'; VR = R + '/assets_src/audio/voice_raw'


def rd(p):
    x, sr = sf.read(p); x = x.mean(1) if x.ndim == 2 else x; return x if sr == SR else signal.resample_poly(x, SR, sr)


class Vox:
    """vocal chains: lead (compressed, bright, centred), doubles (detuned, wide), duet octave, harmony, ad-libs, delay throws"""
    def __init__(s, song, name, lv=-15.5, echo_beats=.75, plate=.16):
        s.s = song; s.n = name; s.lead = Clip(); s.dub = Clip(); s.thr = Clip(); s.has = 0; s.times = []
        song.track('vox', s.lead, lv=lv, fx=s.chain, rev=plate, stem='vox'); song.track('voxd', s.dub, lv=lv - 9, fx=lambda x: s.chain(x, 3.), rev=plate * 1.6, stem='vox'); song.track('voxt', s.thr, lv=lv - 11, fx=lambda x: hp(lp(s.chain(x, 2.), 4200, 2), 420, 2), dly=1.0, rev=.4, stem='vox')
    @staticmethod
    def chain(x, air=1.5):
        if np.abs(x).max() < 1e-6: return x
        x = hp(x, 105, 2); x = dsp.eq(x, ('peak', 260, 1.0, -2.5), ('peak', 480, 1.2, -1.5), ('peak', 3000, .9, 2.5), ('hs', 9000, .7, air)); x = dsp.comp(x, -24, 3.5, .004, .09, 6); x = dsp.comp(x, -16, 2.2, .02, .2, 6); s_ = bp(x, 5200, 9500, 1); e = lp(np.abs(s_).max(1) if x.ndim == 2 else np.abs(s_), 60, 1); g = np.minimum(1, (.05 / (e + 1e-6)) ** .5); return tanh_sat((x - s_ * (1 - (g[:, None] if x.ndim == 2 else g))) * 1.5, 1.25) / 1.4
    def get(s, line, who): p = f'{VD}/v_{s.n}_{line}_{who}.wav'; return rd(p) if os.path.exists(p) else None
    def __call__(s, bar, line, who='m', g=1., pan=0., double=True, throw=False, beat=0., harm=None, late=0.):
        x = s.get(line, who); o = s.get(line, 'f' if who == 'm' else 'm')
        if x is None: return
        s.has += 1; t = s.s.t(bar, beat, False) - .35 + late; s.lead.add(t, x, g, pan); s.times.append((t + .3, t + len(x) / SR)); r = np.random.default_rng(len(s.times))
        if double:
            for sg in (-1, 1): k = 2 ** (sg * r.uniform(7, 12) / 1200); y = np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x); s.dub.add(t + r.uniform(.012, .026), y, .5 * g, .85 * sg)
        if harm:
            for h, (gg, p) in harm.items():
                y = s.get(line + '_' + h, 'f'); y = s.get(line + '_' + h, 'm') if y is None else y
                if y is not None: s.dub.add(t + .008, y, gg, p)
        if throw: a = max(0, len(x) - sec(1.1)); y = x[a:] * np.minimum(1, np.arange(len(x) - a) / ms(30)); s.thr.add(t + a / SR, y, g)
    def duet(s, bar, line, g=1., throw=False, harm=True, **k): s(bar, line, 'f', g, .0, True, throw, harm=dict(h=(.55, -.45)) if harm else None, **k); s(bar, line, 'm', g * .8, .0, False, **k)
    def shout(s, bar, i, g=.6, pan=0., beat=0.):
        p = f'{VR}/{i}.wav'
        if os.path.exists(p): x = rd(p); a = np.argmax(np.abs(x) > .06 * np.abs(x).max()); x = fade(x[max(0, a - 400):], .003, .05); s.thr.add(s.s.t(bar, beat), x / np.abs(x).max() * .8, g, pan); s.lead.add(s.s.t(bar, beat), x / np.abs(x).max() * .6, g, pan)
    def under(s, x, depth=.28):
        """music bed steps back a little while somebody sings"""
        if not s.times: return x
        g = np.zeros(len(x)); [g.__setitem__(slice(sec(max(0, a)), sec(b)), 1.) for a, b in s.times]; g = lp(g, 5, 1); return x * (1 - depth * np.clip(g, 0, 1))[:, None] if x.ndim == 2 else x * (1 - depth * np.clip(g, 0, 1))


class Sub(MonoSynth):
    """long 808-style bass with drive so that it survives small speakers"""
    def __init__(s, seed, drive=2.4, amp=(.004, .5, .7, .09), glide=.07): super().__init__('sine', 1100, .8, 0., .12, 1.4, glide, amp, sub=0, seed=seed); s.dv = drive
    def render(s, n): x = super().render(n); y = tanh_sat(x * 3 * s.dv, 1.6) / 2.2; return .75 * lp(x, 140, 1) * 1.6 + .7 * lp(hp(y, 90, 1), 2600, 1)


RID = {'kdem': 'x...x...x...x...', 'sdem': '...x..x....x..x.', 'sdem2': '...o..x....o..x.'}


def dem(s, kit, b, n, v=1., hats=True, snare=True, kick=True, sh=True, fill=True):
    """the 3-3-2 dembow pattern with small fills every 4 and 8 bars"""
    P = {}
    if kick: P['kdem'] = RID['kdem']
    if snare: P.update(sdem=RID['sdem'], sdem2=RID['sdem2'])
    if hats: P['eh'] = '..x...x...x...x.'
    if sh: P['eshk'] = 'xoxoxoxoxoxoxoxo'
    for k in range(n):
        Q = dict(P)
        if fill and snare and k % 8 == 7: Q['sdem'] = '...x..x.x.xxx.xx'; Q['kdem'] = 'x...x...........' if kick else '................'
        elif fill and snare and k % 4 == 3: Q['sdem'] = '...x..x....x..xx'
        s.beat(kit, b + k, Q, .25, 1, v, human=1.5)


# ------------------------------------------------------------------------------------------------------------------------- 1
def marea():
    s = M('marea', 92, 4, 501, tail=4.); K = Kit(502); kt = lambda: kick_times(K); up, hit = fxs(s, 503); v = Vox(s, 'marea')
    s.track('kit', K, lv=-17, comp=dict(thr=-14, ratio=2.2, att=.01, rel=.08), rev=.04); s.track('bass', Sub(504), lv=-18, mono=True, fx=lambda x: duck(x, kt(), .5, .10), eq=[('hp', 32, .7)])
    s.track('plk', preset('pluck', 505, filt=(620, 2.8, .16, .5)), lv=-21.5, rev=.12, dly=.18, fx=lambda x: v.under(duck(x, kt(), .3, .12)), eq=[('hp', 170, .7), ('peak', 350, 1, -2)]); s.track('mar', Mallet(506, kind='marimba'), lv=-22.5, pan=.3, rev=.18, dly=.12, fx=v.under)
    s.track('pad', preset('airpad', 507), lv=-26, rev=.35, fx=lambda x: v.under(duck(x, kt(), .55, .2)), eq=[('hp', 220, .7)]); s.track('quena', Line('quena', 508), lv=-19.5, pan=-.06, rev=.3, dly=.28, fx=lambda x: hp(x, 260, 2)); s.track('perc', Kit(509), lv=-24.5, rev=.14); s.track('bell', preset('bell', 510), lv=-28, rev=.35, dly=.3, pan=-.3)
    C = 'Fm | Dbmaj7 | Bbm7 | C7 | Fm | Dbmaj7 | Bbm7 C7 | Fm'; V = 'Fm | Fm | Dbmaj7 | Dbmaj7 | Bbm7 | Bbm7 | C7 | C7b9'
    cp = 'x..x..x.x..x..x.'; bs = 'R . . R . . R . R . . R . . 5 .'; b2 = 'R . . . . . R . . . . 8 . . 5 .'
    q1 = 'C5:.75 Ab4h:.25 F4:.5 Ab4:.5 C5v:1.5 R:.5 | Db5:.75 C5h:.25 Ab4:.5 F4:.5 Ab4v:1.5 R:.5 | Bb4:.75 Db5h:.25 F5:.5 Db5:.5 Bb4:.5 C5h:.5 Db5:.5 Bb4:.5 | C5:1 E4:.5 G4h:.5 C5v:1.5 R:.5'
    q2 = 'F5:.75 Eb5h:.25 C5:.5 Ab4:.5 C5v:1.5 R:.5 | F5:.75 Eb5h:.25 Db5:.5 C5:.5 Ab4v:1.5 R:.5 | Bb4:.5 Db5:.5 F5:.5 Ab5:.5 G5:.5 E5:.5 C5:.5 Bb4:.5 | Ab4:1 G4h:.5 E4:.5 F4v:2'
    def coro(b, big=True, lead=True):
        s.harm(b, C); dem(s, 'kit', b, 8); s.riff('bass', b, 8, bs, .85, 29, 41); s.comp('plk', b, 8, cp, .25, 62, 4, .6, dur=.2); s.pad('pad', b, 8, 64, 4, .42); s.beat('perc', b, {'guiro_down': '..o...o...o...o.', 'conga': '......x.......xx', 'conga_slap': '....x.......x...'}, .25, 8, .7)
        if big: s.play('mar', b, 'R:.75 F5:.25 R:.5 C5:.5 R:.75 Ab5:.25 R:.5 F5:.5 | R:.75 F5:.25 R:.5 Db5:.5 R:.75 Ab5:.25 R:.5 F5:.5 | R:.75 Db5:.25 R:.5 Bb4:.5 R:.75 F5:.25 R:.5 Db5:.5 | R:.75 E5:.25 R:.5 C5:.5 R:.75 G5:.25 R:.5 E5:.5 | R:.75 F5:.25 R:.5 C5:.5 R:.75 Ab5:.25 R:.5 F5:.5 | R:.75 F5:.25 R:.5 Db5:.5 R:.75 Ab5:.25 R:.5 F5:.5 | R:.75 Db5:.25 R:.5 Bb4:.5 R:.75 E5:.25 R:.5 C5:.5 | C5:.5 Ab5:.5 F5:3', .6)
        if lead: v.duet(b, 'c1'); v.duet(b + 2, 'c2', throw=True); v.duet(b + 4, 'c3'); v.duet(b + 6, 'c4', throw=True)
    def verse(b, w, who, sp=False):
        s.harm(b, V); dem(s, 'kit', b, 8, .92, hats=not sp, sh=not sp); s.riff('bass', b, 8, b2, .8, 29, 41); s.comp('plk', b, 8, 'x.....x.....x...', .25, 60, 3, .42, dur=.25); 
        for k in range(8): v(b + k, f'{w}{k + 1}', who, throw=k in (3, 7), double=k % 4 == 3)
        s.play('bell', b, 'R:3 C6:.5 Ab5:.5 | R:4 | R:3 Db6:.5 F5:.5 | R:4 | R:3 F6:.5 Db6:.5 | R:4 | R:3 E6:.5 C6:.5 | R:4', .4)
    def pre(b):
        s.harm(b, 'Dbmaj7 | Eb | Bbm7 | C7'); s.pad('pad', b, 4, 64, 5, .55); s.comp('plk', b, 4, 'x..x..x.x..x..x.', .25, 64, 4, .5, dur=.2); s.riff('bass', b, 4, 'R . . . . . . . . . . . . . . .', .75, 29, 41, dur=14.); v.duet(b, 'p1', harm=False); v.duet(b + 2, 'p2', throw=True, harm=False)
        s.beat('kit', b, {'eclap': 'x...x...x...x...', 'eshk': 'xoxoxoxoxoxoxoxo'}, .25, 2, .6); s.beat('kit', b + 2, {'sdem2': 'x.x.x.x.x.x.x.x.'}, .25, 1, .55); s.beat('kit', b + 3, {'sdem2': 'xxxxxxxxxxxx....'}, .25, 1, .7); up(b, 4, 87.3, .45)
    i = s.section('intro', 4); s.harm(i, 'Fm | Dbmaj7 | Bbm7 | C7'); s.play('quena', i, q1, .8); s.pad('pad', i, 4, 62, 4, .45); s.comp('plk', i + 2, 2, cp, .25, 62, 4, .45, dur=.2); v.shout(i + 3, 'x_dembow1', .5, beat=1.); up(i + 2, 2, None, .35)
    a = s.section('coro', 8); hit(a, .7); coro(a)
    b = s.section('verso el', 8); verse(b, 'v', 'm'); p = s.section('pre', 4); pre(p); c = s.section('coro', 8); hit(c, .8); coro(c); s.play('quena', c + 4, 'R:4 | R:4 | R:4 | R:2 C5:.5 Ab4h:.5 F4v:1', .6)
    w = s.section('verso ella', 8); verse(w, 'w', 'f', True); p = s.section('pre', 4); pre(p); d = s.section('coro x2', 16); hit(d, .9); coro(d); coro(d + 8); s.play('quena', d + 8, q1 + ' | ' + q2, .72); v.shout(d + 7, 'x_dembow2', .45, .3, beat=2.)
    o = s.section('salida', 4); s.harm(o, 'Fm | Dbmaj7 | Bbm7 C7 | Fm'); dem(s, 'kit', o, 2, .85, fill=False); s.play('quena', o, 'F5:.75 Eb5h:.25 C5:.5 Ab4:.5 C5v:2 | F5:.75 Eb5h:.25 Db5:.5 C5:.5 Ab4v:2 | Bb4:1 Db5h:1 C5:1 E4:1 | F4v:4', .7); s.pad('pad', o, 4, 60, 4, .45); s.comp('plk', o, 3, cp, .25, 62, 4, .42, dur=.2)
    sea = f'{R}/assets_src/audio/master/amb/amb_ocean_mid.wav'
    if os.path.exists(sea): x, _ = sf.read(sea); z = Clip(); s.track('sea', z, gain=-20); z.add(0, fade(x[:sec(12)], 1., 4.), 1.); z.add(s.t(o), fade(x[sec(4):sec(4 + 14)], 3., 4.), .8)
    x = s.render(dict(rev='plate', hp=280), (60 / 92 * .75, .36, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.25, 0, 1.9, curve='club', amt=.55)), title='Sube la Marea', artist='Nico Bravamar ft. Yuli Neon', station=ST, bpm=92, key='F minor', form=s.mark, note=f'Reggaeton romantico: 3-3-2 dembow, plucked chords on the same grid, quena hook over surf; duet chorus in octaves with a harmony line. {v.has} sung lines.')


# ------------------------------------------------------------------------------------------------------------------------- 2
def avion():
    s = M('avion', 118, 4, 521, tail=3.); K = Kit(522); kt = lambda: kick_times(K); up, hit = fxs(s, 523); v = Vox(s, 'avion', plate=.1)
    s.track('kit', K, lv=-16.5, comp=dict(thr=-13, ratio=2.4, att=.008, rel=.07), rev=.03); s.track('bass', Sub(524, 3.2, (.003, .18, .35, .05), .04), lv=-18, mono=True, fx=lambda x: duck(x, kt(), .45, .08), eq=[('hp', 34, .7)])
    s.track('gtr', electric(525, .22, 4800), lv=-20.5, pan=.16, fx=lambda x: v.under(amp(x, 3.2, 0, 1, 2, 'twin', 2, 4)), rev=.05, dly=.16, spr=.25); s.track('stab', preset('stab', 526), lv=-23, rev=.15, dly=.12, fx=v.under); s.track('org', ComboOrgan(527), lv=-25.5, pan=-.25, rev=.12, fx=v.under)
    s.track('perc', Kit(528), lv=-22.5, rev=.08); s.track('chop', Clip(), lv=-22, rev=.15, dly=.25); s.track('ding', preset('bell', 529), lv=-25, rev=.4)
    H = 'Am | Am | F | E'; bs = 'R . . R . . R . . . . R . . 8 .'; r1 = 'A4:.25 C5h:.25 E5:.5 D5:.25 C5h:.25 A4:.5 R:.5 G4:.25 A4h:.25 C5:.5 A4:.5 | R:.5 E5:.25 D5h:.25 C5:.5 A4:.5 G4:.25 A4:.25 C5:.5 A4:1 | F4:.25 A4h:.25 C5:.5 A4:.25 C5h:.25 F5:.5 R:.5 E5:.25 F5h:.25 E5:.5 C5:.5 | E5:.25 D5h:.25 B4:.5 G#4:.25 B4h:.25 E4:.5 G#4:.25 B4:.25 D5:.5 E5v:1'
    def groove(b, n, full=True, stab=True, gt=False, vv=1.):
        for k in range(n):
            P = {'kdem': 'x...x...x...x...', 'sdem': '...x..x....x..x.'}
            if full: P.update({'eh': 'x.x.x.x.x.x.x.x.', 'eclap_short': '....o.......o...', 'sdem2': '...o..x....o..x.'})
            if k % 4 == 3: P['sdem'] = '...x..x.xx.x..xx'
            if k % 8 == 7: P['kdem'] = 'x...x...x.......'
            s.beat('kit', b + k, P, .25, 1, vv, human=1.2)
        s.beat('perc', b, {'bell': 'x..x..x...x.x...', 'timbal_rim': '..x..x....x..x..', 'erim': '........x.....x.'}, .25, n, .62); s.riff('bass', b, n, bs, .85, 28, 40)
        if stab: s.comp('stab', b, n, ['x..x..x.........', '........x..x..x.'], .25, 64, 3, .55, dur=.14)
        if gt: [s.play('gtr', b + 4 * j, r1, .8) for j in range(n // 4)]
    def chops(b, n, who='f'):
        x = v.get('h1', who)
        if x is None: return
        a = sec(.35); L = sec(60 / 118 * .45); c = fade(x[a:a + L] / np.abs(x[a:a + L]).max() * .7, .003, .02); r = np.random.default_rng(6)
        for k in range(n):
            for i, st in enumerate('x..x..x...x.x...' if k % 2 == 0 else '..x..x..x.x..x..'):
                if st == 'x': q = 2 ** ([0, 3, 0, 7, 5, 3, 0, -2][int(r.integers(8))] / 12); s.tr['chop']['inst'].add(s.t(b + k, i * .25), np.interp(np.arange(0, len(c) - 1, q), np.arange(len(c)), c), .8, r.uniform(-.6, .6))
    def hook(b): [f(b + k, l) for k, l, f in ((0, 'h1', v.duet), (1, 'h2', v.duet), (2, 'h1', v.duet))]; v.duet(b + 3, 'h4', throw=True)
    i = s.section('cabina', 4); s.harm(i, H); s.play('ding', i, 'C6:1.2 A5:2.8 | R:4 | C6:1.2 A5:2.8 | R:4', .6); s.play('gtr', i, r1, .7); s.beat('perc', i, {'bell': 'x..x..x...x.x...'}, .25, 4, .5); v.shout(i + 3, 'x_dembow3', .5, beat=2.); up(i + 2, 2, None, .35)
    a = s.section('coro', 8); s.harm(a, H, 2); hit(a, .7, False); groove(a, 8); hook(a); hook(a + 4); chops(a + 4, 4)
    b = s.section('verso', 8); s.harm(b, H, 2); groove(b, 8, False, False); [v(b + k, l, 'm', throw=k in (3, 7), double=False) for k, l in enumerate(['a1', 'a2', 'a3', 'a4'])]; s.play('gtr', b + 4, r1, .7); chops(b + 4, 4, 'm')
    c = s.section('baja y sube', 8); s.harm(c, H, 2); groove(c, 4, True, False); v(c, 'b1', 'm'); v(c + 1, 'b2', 'm'); v.duet(c + 2, 'b3'); v.duet(c + 3, 'b4', throw=True); s.beat('kit', c + 4, {'kdem': 'x...x...x...x...', 'eclap': 'x...x...x...x...'}, .25, 2, .7); s.beat('kit', c + 6, {'eclap_short': 'x.x.x.x.x.x.x.x.'}, .25, 1, .7); s.beat('kit', c + 7, {'eclap_short': 'xxxxxxxxxxxx....'}, .25, 1, .8); v(c + 4, 'b1', 'm', double=False); v(c + 5, 'b2', 'm', double=False); v.duet(c + 6, 'b3'); s.play('org', c + 4, '[A4 C5 E5]t:4 | [A4 C5 E5]t:4 | [A4 C5 F5]t:4 | [G#4 B4 E5]t:3 R:1', .6); up(c + 4, 4, 110., .5)
    d = s.section('coro', 8); s.harm(d, H, 2); hit(d, .9); groove(d, 8, gt=True); hook(d); hook(d + 4)
    e = s.section('verso ella', 8); s.harm(e, 'F | G | Am | E', 2); groove(e, 8, False, True); [v(e + k, l, 'f', throw=k == 3, double=k == 3) for k, l in enumerate(['f1', 'f2', 'f3', 'f4'])]; s.play('gtr', e + 4, 'A4:.5 C5h:.5 F5v:1.5 E5h:.5 C5:1 | B4:.5 D5h:.5 G5v:1.5 F5h:.5 D5:1 | C5:.5 E5h:.5 A5v:1.5 G5h:.5 E5:1 | G#5:.25 B5h:.25 G#5:.25 E5:.25 D5:.25 B4:.25 G#4:.25 E4:.25 E5v:2', .85)
    g = s.section('turbulencia', 4); s.harm(g, 'Am | Am | F | E'); s.beat('kit', g, {'kdem': 'x.......x.......', 'sdem': '...x..x....x..x.'}, .25, 4, .8); s.riff('bass', g, 4, 'R . . R . . R . . . . R . . b .', .85, 28, 40); chops(g, 4); v.shout(g + 1, 'x_dembow2', .5, -.3); s.play('stab', g, '[A4 C5 E5]:.25 R:.5 [A4 C5 E5]:.25 R:.5 [A4 C5 E5]:.25 R:2.25 | R:2 [A4 C5 E5]:.25 R:.5 [A4 C5 E5]:.25 R:.5 [A4 C5 E5]:.25 R:.25 | [A4 C5 F5]:.25 R:.5 [A4 C5 F5]:.25 R:.5 [A4 C5 F5]:.25 R:2.25 | [G#4 B4 E5]t:4', .7); up(g + 2, 2, 110., .5)
    f = s.section('coro x2', 16); s.harm(f, H, 4); hit(f, 1.); groove(f, 16, gt=True, vv=1.03); [hook(f + 4 * j) for j in range(4)]; chops(f + 8, 8); s.play('org', f + 8, '[A5 C6]:.5 R:1 [A5 C6]:.5 R:2 | R:2 [C6 E6]:.5 R:.5 [A5 C6]:1 | [A5 C6]:.5 R:1 [C6 F6]:.5 R:2 | R:2 [B5 E6]:.5 R:.5 [G#5 B5]:1 | [A5 C6]:.5 R:1 [A5 C6]:.5 R:2 | R:2 [C6 E6]:.5 R:.5 [A5 C6]:1 | [A5 C6]:.5 R:1 [C6 F6]:.5 R:2 | R:2 [B5 E6]:.5 R:.5 [G#5 B5]:1', .6)
    o = s.section('aterrizaje', 8); s.harm(o, H + ' | Am | Am | F E | Am'); groove(o, 6, False, True, vv=.92); [s.play('gtr', o + 4 * j, r1 if j == 0 else 'A4:.25 C5h:.25 E5:.5 D5:.25 C5h:.25 A4:.5 R:.5 G4:.25 A4h:.25 C5:.5 A4:.5 | R:.5 E5:.25 D5h:.25 C5:.5 A4:.5 G4:.25 A4:.25 C5:.5 A4:1 | F4:.25 A4h:.25 C5:.5 A4:1 E5:.25 D5h:.25 B4:.5 G#4:1 | A4v:4', .75) for j in range(2)]; s.play('ding', o + 6, 'C6:1.2 A5:2.8 | R:4', .6)
    x = s.render(dict(rev='room', hp=260), (60 / 118 * .75, .3, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.25, 0, 2., curve='club', amt=.55)), title='Modo Avion', artist='DJ Chifa & La Zoe', station=ST, bpm=118, key='A minor', form=s.mark, note=f'Fast dembow with a chicha guitar riff through spring reverb, cowbell, chopped voices, cabin chime. {v.has} sung lines.')


# ------------------------------------------------------------------------------------------------------------------------- 3
def expresa():
    s = M('expresa', 70, 4, 541, tail=5.); K = Kit(542); kt = lambda: kick_times(K); up, hit = fxs(s, 543); v = Vox(s, 'expresa', lv=-15.8, plate=.24)
    s.track('kit', K, lv=-18, comp=dict(thr=-14, ratio=2, att=.01, rel=.08), rev=.05); s.track('bass', Sub(544, 2.2, (.004, 1.2, .55, .12), .09), lv=-17, mono=True, fx=lambda x: duck(x, kt(), .35, .07), eq=[('hp', 28, .7)])
    s.track('ep', TinePiano(545), lv=-20.5, pan=-.08, fx=lambda x: v.under(chorus(tanh_sat(x * 1.4, 1.2) / 1.2, .4, 2.4, 11, .35), .2), rev=.3, dly=.3, eq=[('hp', 130, .7), ('hs', 5000, .7, -3)]); s.track('pad', preset('warmpad', 546, filt=(700, .9, .08, .5)), lv=-24.5, rev=.4, fx=lambda x: v.under(x, .2), eq=[('hp', 170, .7)])
    s.track('gtr', nylon(547, .9), lv=-22, pan=.28, rev=.35, dly=.3); s.track('vc', Line('cello', 548), lv=-23, pan=-.2, rev=.4); s.track('bell', preset('glass', 549), lv=-26, rev=.4, dly=.35, pan=.2); s.track('perc', Kit(550), lv=-26, rev=.2)
    A = 'Cm9 | Abmaj9 | Fm9 | G7b9'; ar = 'C4:.5 G4:.5 Bb4:.5 D5:.5 Eb5:.5 D5:.5 Bb4:.5 G4:.5 | Ab3:.5 Eb4:.5 G4:.5 C5:.5 Eb5:.5 C5:.5 Bb4:.5 G4:.5 | F3:.5 C4:.5 Eb4:.5 G4:.5 Ab4:.5 G4:.5 Eb4:.5 C4:.5 | G3:.5 D4:.5 F4:.5 Ab4:.5 B4:.5 Ab4:.5 F4:.5 D4:.5'
    HH = ['xoxoxoxoxoxoxoxo', 'xoxoxoxox.xoxoxo', 'xoxoxoxoxoxoxoxo', 'xoxoxo..xoxoxoxo']
    def trap(b, n, vv=1., full=True):
        for k in range(n):
            s.beat('kit', b + k, {'k808': ['x......x..x.....', 'x.........x..x..', 'x......x..x.....', 'x.....x...x.x...'][k % 4], 'eclap': '........x.......', **({'strap': '........x.......', 'eh': HH[k % 4]} if full else {'erim': '........x.......'})}, .25, 1, vv, human=2)
            if full:                                                     # hat rolls: 32nds and triplets into the next hit
                q, m, d = [(3.5, 4, .125), (2.25, 3, .25 / 3), (1.5, 6, .5 / 6), (3., 8, .125)][k % 4]; [s.tr['kit']['inst'].hit('ehs', s.t(b + k, q + j * d), .35 + .4 * j / m) for j in range(m)]
            if k % 2: s.beat('kit', b + k, {'eho': '..............x.'}, .25, 1, .6 * vv)
    def subs(b, n, vv=.85):
        for k in range(n):
            r = [36, 32, 29, 31][k % 4]; I = s.tr['bass']['inst']; pat = [[(0, 1.7, 0), (1.75, .7, 0), (2.5, 1.4, 0)], [(0, 2.4, 0), (2.5, .7, 0), (3.25, .7, 12)], [(0, 1.7, 0), (1.75, .7, 0), (2.5, 1.4, 7)], [(0, 1.4, 0), (1.5, .9, 0), (2.5, .45, 0), (3., .9, -2)]][k % 4]
            for j, (q, d, i) in enumerate(pat): I.note(s.t(b + k, q), r + i, s.dur(b + k, q, d), vv, **({'slide': True} if i and j else {}))
    H = lambda b, th=True: [v(b + k, f'h{k + 1}', 'm', throw=th and k in (1, 3), harm=dict(h=(.4, .4))) for k in range(4)]
    i = s.section('peaje', 4); s.harm(i, A); s.play('ep', i, ar, .5, legato=1.6); s.pad('pad', i, 4, 58, 4, .4); s.play('bell', i, 'R:2 G5:.5 Eb5:.5 D5:1 | R:4 | R:2 Ab5:.5 G5:.5 Eb5:1 | R:2 F5:.5 D5:.5 B4:1', .5); up(i + 2, 2, None, .3)
    a = s.section('coro', 4); s.harm(a, A); trap(a, 4); subs(a, 4); s.play('ep', a, ar, .55, legato=1.6); s.pad('pad', a, 4, 60, 5, .45); H(a); hit(a, .6, False)
    b = s.section('verso', 8); s.harm(b, A, 2); trap(b, 4, .9, False); trap(b + 4, 4, .95); subs(b, 8, .8); [s.play('ep', b + 4 * j, ar, .45, legato=1.4) for j in range(2)]; [v(b + k, f'a{k + 1}', 'm', throw=k in (3, 7), double=k % 2 == 1) for k in range(8)]; s.play('gtr', b + 4, 'R:3 Eb5:.25 D5h:.25 C5:.5 | R:3 G4:.25 C5h:.25 Eb5:.5 | R:3 Ab4:.25 C5h:.25 G5:.5 | R:3 F5:.25 D5h:.25 B4:.5', .7)
    c = s.section('coro', 4); s.harm(c, A); trap(c, 4); subs(c, 4); s.play('ep', c, ar, .55, legato=1.6); s.pad('pad', c, 4, 60, 5, .5); H(c); s.play('vc', c, 'G3v:4 | Eb3v:4 | Ab3v:2 G3h:2 | F3v:2 B2h:2', .6)
    f = s.section('puente ella', 8); s.harm(f, 'Abmaj9 | Fm9 | Cm9 | G7b9', 2); s.pad('pad', f, 8, 62, 5, .55); s.play('gtr', f, 'Ab3:.5 Eb4:.5 G4:.5 C5:.5 G4:.5 Eb4:.5 C5:.5 G4:.5 | F3:.5 C4:.5 Ab4:.5 C5:.5 Ab4:.5 C4:.5 G4:.5 Eb4:.5 | C3:.5 G3:.5 Eb4:.5 G4:.5 D5:.5 G4:.5 Eb4:.5 G3:.5 | G3:.5 D4:.5 F4:.5 B4:.5 Ab4:.5 F4:.5 D4:.5 B3:.5', .7, legato=1.8); [v(f + k, f'f{k + 1}', 'f', throw=k in (1, 3), double=True) for k in range(4)]
    trap(f + 4, 4, .85); subs(f + 4, 4, .8); s.play('vc', f + 4, 'C4:1.5 Eb4h:.5 G4v:2 | F4:1.5 Eb4h:.5 C4v:2 | Eb4:1.5 D4h:.5 Bb3v:2 | Ab3:1 B3h:1 D4v:2', .75); up(f + 6, 2, None, .4)
    d = s.section('coro x2', 8); s.harm(d, A, 2); hit(d, .8); trap(d, 8, 1.03); subs(d, 8, .9); [s.play('ep', d + 4 * j, ar, .58, legato=1.6) for j in range(2)]; s.pad('pad', d, 8, 62, 5, .52); H(d); H(d + 4); s.play('vc', d + 4, 'G4v:4 | Eb4v:4 | C4v:2 Ab4h:2 | G4v:2 F4h:1 D4h:1', .7); [v(d + 4 + k, f'f{k + 1}', 'f', g=.42, pan=.5, double=False, throw=False) for k in (1, 3)]
    o = s.section('ultima salida', 4); s.harm(o, 'Cm9 | Abmaj9 | Fm9 G7b9 | Cm9'); s.play('ep', o, 'C4:.5 G4:.5 Bb4:.5 D5:.5 Eb5:.5 D5:.5 Bb4:.5 G4:.5 | Ab3:.5 Eb4:.5 G4:.5 C5:.5 Eb5:.5 C5:.5 Bb4:.5 G4:.5 | F3:.5 C4:.5 Ab4:.5 G4:.5 G3:.5 D4:.5 Ab4:.5 B4:.5 | [C4 G4 Bb4 D5]:4', .45, legato=1.8); s.pad('pad', o, 4, 58, 4, .42); v(o + 3, 'h4', 'm', g=.6, throw=True, double=False)
    rn = f'{R}/assets_src/audio/master/amb/amb_garua.wav'
    if os.path.exists(rn): x, _ = sf.read(rn); z = Clip(); s.track('rain', z, gain=-24); L = s.n(); y = np.resize(x, (L, 2)) if x.ndim == 2 else np.resize(x, L); z.add(0, fade(y, 1., 4.), 1.)
    x = s.render(dict(rev='bigplate', hp=240), (60 / 70 * .75, .38, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.2, 0, 1.8, curve='club', amt=.55)), title='Via Expresa', artist='Nico Bravamar', station=ST, bpm=70, key='C minor', form=s.mark, note=f'Melancholic trap: gliding 808s, hat rolls, chorused tine piano arpeggio, nylon guitar and cello, drizzle on the windscreen. {v.has} sung lines.')


# ------------------------------------------------------------------------------------------------------------------------- 4
def azotea():
    s = M('azotea', 98, 4, 561, tail=3.); K = Kit(562); kt = lambda: kick_times(K); up, hit = fxs(s, 563); v = Vox(s, 'azotea', plate=.1)
    s.track('kit', K, lv=-16.5, comp=dict(thr=-13, ratio=2.4, att=.008, rel=.08), rev=.05); s.track('bass', MonoSynth('square', 330, 2.0, .2, .14, 2.4, .03, (.003, .25, .6, .05), sub=.8, seed=564), lv=-18, mono=True, fx=lambda x: duck(x, kt(), .45, .09), eq=[('hp', 34, .7)])
    s.track('ld', preset('lead', 565, filt=(1900, 1.5, .25, .6)), lv=-21, pan=-.1, rev=.1, dly=.2, fx=v.under); s.track('str', preset('stab', 566, filt=(1100, 2.2, .15, .4)), lv=-22.5, rev=.14, fx=v.under); s.track('acc', Accordion(567), lv=-20.5, pan=.2, rev=.12, fx=lambda x: hp(x, 200, 2)); s.track('br', preset('brassy', 568), lv=-21.5, rev=.15, fx=v.under)
    s.track('perc', Kit(569), lv=-21.5, rev=.1); s.track('org', ComboOrgan(570), lv=-24, pan=-.3, rev=.12, spr=.15, fx=v.under)
    H = 'Gm | Eb | Cm | D7'; bs = 'R . . R . . 5 . R . . R . . b .'
    l1 = 'D5:.25 D5:.25 R:.25 D5:.25 Eb5:.5 D5:.5 Bb4:.5 G4:.5 A4:.5 Bb4:.5 | G5:.25 G5:.25 R:.25 F5:.25 Eb5:.5 D5:.5 Eb5:.5 Bb4:.5 C5:.5 D5:.5 | Eb5:.25 Eb5:.25 R:.25 D5:.25 C5:.5 Bb4:.5 C5:.5 G4:.5 A4:.5 Bb4:.5 | A4:.25 A4:.25 R:.25 C5:.25 F#5:.5 Eb5:.5 D5:.5 C5:.5 A4:.5 F#4:.5'
    def perreo(b, n, vv=1., hats=True, tim=True, bass=True, org=True):
        for k in range(n):
            P = {'kdem': 'x...x...x...x...', 'sdem': '...x..x....x..x.', 'snare_tight': '...o..x....o..x.', **({'eh': 'x.x.x.x.x.x.x.x.', 'maraca': 'xoxoxoxoxoxoxoxo'} if hats else {})}
            if k % 4 == 3: P['sdem'] = '...x..x....xx.xx'
            s.beat('kit', b + k, P, .25, 1, vv, human=1.6)
            if tim: s.beat('perc', b + k, {'timbal_hi': ['................', '............xxx.', '................', '......x..x..xxxx'][k % 4], 'timbal_lo': '................' if k % 4 != 3 else 'x..x............', 'conga': '......x.......xx', 'conga_slap': '....x.......x...'}, .25, 1, .8 * vv)
        if bass: s.riff('bass', b, n, bs, .85, 31, 43)
        if org: s.comp('str', b, n, 'x..x..x.x..x..x.', .25, 62, 3, .5, dur=.13)
    def hook(b): [v.duet(b + k, f'h{k + 1}', throw=k == 3) for k in range(4)]
    i = s.section('timbre', 4); s.harm(i, H); s.play('ld', i, l1, .7); s.beat('perc', i, {'conga': '......x.......xx', 'conga_slap': '....x.......x...', 'conga_mute': '..o...o...o...o.'}, .25, 4, .7); s.beat('kit', i + 2, {'kdem': 'x...x...x...x...'}, .25, 2, .8); s.beat('perc', i + 3, {'timbal_hi': '........x.xxxxxx'}, .25, 1, .95); v.shout(i + 2, 'x_dembow3', .5, beat=0.)
    a = s.section('coro', 8); s.harm(a, H, 2); hit(a, .8, False); perreo(a, 8); hook(a); hook(a + 4); s.play('ld', a + 4, l1, .5)
    b = s.section('verso el', 8); s.harm(b, 'Gm | Gm | Eb | D7', 2); perreo(b, 8, .94, False, org=False); [v(b + k, f'a{k + 1}', 'm', throw=k == 3, double=k % 2 == 1) for k in range(4)]; s.play('org', b, '[Bb4 D5 G5]:.25 R:3.75 | R:2 [Bb4 D5 G5]:.25 R:.5 [Bb4 D5 G5]:.25 R:1 | [Bb4 Eb5 G5]:.25 R:3.75 | R:2 [A4 C5 F#5]:.25 R:.5 [A4 C5 F#5]:.25 R:1', .6); v(b + 4, 'b1', 'm'); v(b + 5, 'b2', 'm', throw=True); v.duet(b + 6, 'b1', harm=False); v(b + 7, 'b2', 'm', throw=True)
    c = s.section('verso ella', 8); s.harm(c, 'Eb | F | Gm | D7', 2); perreo(c, 8, .96, True, org=False); [v(c + k, f'f{k + 1}', 'f', throw=k == 3, double=k == 3) for k in range(4)]; s.play('br', c + 4, '[G4 Bb4 Eb5]:.25 R:.5 [G4 Bb4 Eb5]:.25 R:3 | R:2 [A4 C5 F5]:.25 R:.5 [A4 C5 F5]:.25 R:.5 [A4 C5 F5]:.5 | [Bb4 D5 G5]:.25 R:.5 [Bb4 D5 G5]:.25 R:3 | [A4 C5 F#5]:.25 [A4 C5 F#5]:.25 R:.5 [A4 C5 F#5]:.25 [A4 C5 F#5]:.25 R:.5 [A4 D5 F#5]:2', .85); up(c + 6, 2, None, .4)
    d = s.section('coro', 8); s.harm(d, H, 2); hit(d, .9); perreo(d, 8, 1.02); hook(d); hook(d + 4); s.play('br', d + 4, 'R:3 [Bb4 D5 G5]:.5 R:.5 | R:3 [Bb4 Eb5 G5]:.5 R:.5 | R:3 [C5 Eb5 G5]:.5 R:.5 | R:2 [A4 C5 F#5]:.5 [C5 D5 F#5 A5]:1.5', .8)
    e = s.section('la vecina baja a la cumbia', 8); s.harm(e, 'Gm | Gm | D7 | Gm | Cm | Gm | D7 | Gm'); s.cumbia('perc', e, 8, True, True, True, False, False, False, .9); s.riff('bass', e, 8, 'R . . . 5 . 8 . R . . . 5 . b .', .85, 31, 43)
    s.play('acc', e, 'D5:.5 G5:.25 A5:.25 Bb5:.5 A5:.25 G5:.25 F#5:.5 G5:.5 D5:1 | Bb4:.5 D5:.25 G5:.25 A5:.5 G5:.25 F#5:.25 G5:1 R:1 | F#5:.5 A5:.25 C6:.25 D6:.5 C6:.25 A5:.25 F#5:.5 A5:.5 D5:1 | Bb5:.5 A5:.25 G5:.25 F#5:.5 G5:.5 D5:1 R:1 | Eb5:.5 G5:.25 C6:.25 D6:.5 C6:.25 Bb5:.25 G5:.5 Eb5:.5 C5:1 | D5:.5 G5:.25 A5:.25 Bb5:.5 A5:.25 G5:.25 A5:.5 Bb5:.5 D6:1 | C6:.5 A5:.25 F#5:.25 D5:.5 F#5:.25 A5:.25 C6:.5 A5:.5 F#5:1 | G5:1 [Bb4 D5 G5]:.5 [Bb4 D5 G5]:.5 [Bb4 D5 G5]:1 R:1', .85); v.shout(e, 'x_cumbia2', .4, .3, beat=2.); v.shout(e + 3, 'x_cumbia3', .4, -.3, beat=2.5)
    g = s.section('subida', 4); s.harm(g, 'Eb | F | Gm | D7'); s.beat('kit', g, {'eclap': 'x...x...x...x...'}, .25, 2, .7); s.beat('kit', g + 2, {'sdem2': 'x.x.x.x.x.x.x.x.'}, .25, 1, .7); s.beat('kit', g + 3, {'sdem2': 'xxxxxxxxxxxx....'}, .25, 1, .8); v(g, 'b1', 'm'); v(g + 1, 'b2', 'm'); v.duet(g + 2, 'b1', harm=False); v(g + 3, 'b2', 'm', throw=True); s.comp('str', g, 4, 'x...x...x...x...', .25, 62, 4, .5, dur=.2); up(g, 4, 98., .5)
    f = s.section('coro final', 16); s.harm(f, H, 4); hit(f, 1.); perreo(f, 16, 1.04); [hook(f + 4 * j) for j in range(4)]; s.play('ld', f + 4, l1, .5); s.play('acc', f + 8, 'D5:.5 G5:.5 Bb5:1 A5:.5 G5:.5 F#5:1 | G5:.5 Bb5:.5 Eb6:1 D6:.5 Bb5:.5 G5:1 | Eb5:.5 G5:.5 C6:1 Bb5:.5 G5:.5 Eb5:1 | F#5:.5 A5:.5 C6:1 D6:2 | D5:.5 G5:.5 Bb5:1 A5:.5 G5:.5 F#5:1 | G5:.5 Bb5:.5 Eb6:1 D6:.5 Bb5:.5 G5:1 | Eb5:.5 G5:.5 C6:1 Bb5:.5 G5:.5 Eb5:1 | F#5:.5 A5:.5 C6:.5 A5:.5 D6:2', .75); s.play('br', f + 12, 'R:3 [Bb4 D5 G5]:.5 R:.5 | R:3 [Bb4 Eb5 G5]:.5 R:.5 | R:3 [C5 Eb5 G5]:.5 R:.5 | R:2 [A4 C5 F#5]:.5 [C5 D5 F#5 A5]:1.5', .85)
    o = s.section('se acabo', 2); s.harm(o, 'Gm | Gm'); s.play('br', o, '[G4 Bb4 D5 G5]^:.5 R:.5 [G4 Bb4 D5 G5]:.25 [G4 Bb4 D5 G5]:.25 R:.5 [G4 Bb4 D5 G5]^:.5 R:1.5 | R:4', .95); s.play('bass', o, 'G1:.5 R:.5 G1:.25 G1:.25 R:.5 G1:.5', .9); s.beat('kit', o, {'kdem': 'x...xx..x.......', 'sdem': 'x...xx..x.......'}, .25, 1, 1.); v.shout(o, 'x_dembow1', .5, beat=2.5)
    x = s.render(dict(rev='room', hp=240), (60 / 98 * .75, .3, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.3, 0, 2., curve='club', amt=.55)), title='Perreo en la Azotea', artist='Los del Septimo Piso', station=ST, bpm=98, key='G minor', form=s.mark, note=f'Old-school perreo with live timbales and congas; the neighbour comes up to complain, takes the microphone and the party turns into an accordion cumbia. {v.has} sung lines.')


TRACKS = dict(dembow_marea=marea, dembow_avion=avion, dembow_expresa=expresa, dembow_azotea=azotea)
