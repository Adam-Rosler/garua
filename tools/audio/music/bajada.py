"""Bajada FM 101.3 - electronic music for the clifftop: deep house, synthwave, acid techno, festejo-tech, drum & bass, downtempo. All original."""
from lib import *
ST = 'bajada'


def fxs(s, seed):
    c = Clip(); s.track('fx', c, lv=None, gain=-9, rev=.35); r = np.random.default_rng(seed)
    def up(bar, bars=4, tone=None, g=.5): d = s.dur(bar, 0, bars * s.bpb); c.add(s.t(bar + bars) - d, riser(d, r, 300, 8000, tone), g)
    def hit(bar, g=.8, down=True): c.add(s.t(bar), impact(r, 3.), g); (c.add(s.t(bar), downer(2.6, r), g * .22) if down else None)
    return up, hit


def whisper(s, evs, lv=-21):
    """spoken words from the station voice, close and dry, thrown into the delay"""
    import soundfile as sf
    c = Clip()
    for bar, beat, i, g, p in evs:
        f = f'{R}/assets_src/audio/voice_raw/{i}.wav'
        if not os.path.exists(f): continue
        x, sr = sf.read(f); x = x if sr == SR else signal.resample_poly(x, SR, sr); a = np.argmax(np.abs(x) > .05 * np.abs(x).max()); x = hp(fade(x[max(0, a - 300):], .003, .05), 180, 2); c.add(s.t(bar, beat), x / np.abs(x).max() * .7, g, p)
    s.track('voz', c, lv=lv if c.ev else None, fx=lambda x: tanh_sat(dsp.eq(x, ('peak', 3500, .8, 4)) * 2, 1.6) / 2, dly=.55, rev=.3)


def neblina():
    s = M('neblina44', 121, 4, 301, tail=4.); K = Kit(302); kt = lambda: kick_times(K); up, hit = fxs(s, 303)
    s.track('kit', K, lv=-17.5, comp=dict(thr=-14, ratio=2, att=.01, rel=.08), rev=.03); s.track('bass', MonoSynth('sine', 900, .6, .0, .2, 2.6, .03, (.004, .25, .75, .06), sub=0, seed=304), lv=-18.5, mono=True, fx=lambda x: duck(tanh_sat(x * 3, 1.8), kt(), .55, .12), eq=[('hp', 32, .7), ('peak', 180, .8, 2)])
    s.track('ep', TinePiano(305), lv=-20.5, pan=-.12, fx=lambda x: duck(tremolo(chorus(tanh_sat(x * 1.6, 1.3) / 1.4, .5, 2.2, 11, .35), 2.0, .25, .5), kt(), .35, .14), rev=.18, dly=.22, eq=[('hp', 130, .7), ('peak', 1800, .8, 2)]); s.track('pad', preset('warmpad', 306, filt=(900, 1.1, .08, .5)), lv=-23.5, rev=.3, fx=lambda x: duck(x, kt(), .75, .22), eq=[('hp', 160, .7)])
    s.track('hook', preset('glass', 307), lv=-23, pan=.2, rev=.25, dly=.35); s.track('ch', Choir(308, 'a', 3), lv=-25, rev=.4, dly=.25, fx=lambda x: hp(x, 250, 2)); s.track('perc', Kit(309), lv=-24, rev=.12)
    A = 'Cm9 | Cm9 | Abmaj9 | Abmaj9 | Fm9 | Fm9 | Gm7 | G7#9'; DR = {'kdeep': 'x...x...x...x...', 'eclap': '....x.......x...', 'eho': '..x...x...x...x.', 'eh': 'o.oxo.oxo.oxo.ox'}; PC = {'conga': '...x..x....x..x.', 'conga_mute': 'o.....o...o.....', 'eshk': 'xoxoxoxoxoxoxoxo', 'erim': '...x..x...x.....', 'blip': '..........o..o..'}
    cp = ['x..x..x.....x...', 'x..x..x...x.....']; bs = 'R . . R . . 8 . . R . . 5 . 7 .'; b2 = 'R . . R . . 8 . . R . 8 5 . b .'
    def dr(b, n, full=True, clap=True, hats=True, perc=True):
        P = {'kdeep': DR['kdeep']} if full else {}; P.update({'eclap': DR['eclap']} if clap else {}); P.update({'eho': DR['eho'], 'eh': DR['eh']} if hats else {}); s.beat('kit', b, P, .25, n, .95, human=1.2); (s.beat('perc', b, PC, .25, n, .8, human=4) if perc else None)
        for k in range(7, n, 8): s.beat('kit', b + k, {'eclap_short': '..............xx'}, .25, 1, .7)
    hk = """R:.75 G5:.25 Eb5:.5 D5:.25 C5:.25 G4:.5 R:.5 Bb4:.25 C5:.75 | R:4 | R:.75 G5:.25 Eb5:.5 D5:.25 C5:.25 Eb5:.5 R:.5 F5:.25 G5:.75 | R:4 | R:.75 Ab5:.25 G5:.5 F5:.25 Eb5:.25 C5:.5 R:.5 D5:.25 Eb5:.75 | R:4 | R:.75 F5:.25 D5:.5 Bb4:.25 D5:.25 G4:.5 R:.5 A4:.25 B4:.75 | R:2 G5:.25 Ab5:.25 G5:.25 F5:.25 D5:1"""
    vx = 'R:2.5 G4:.25 G4:.25 Bb4:.5 G4:.5 | R:4 | R:2.5 C5:.25 C5:.25 Eb5:.5 C5:.5 | R:4 | R:2.5 Ab4:.25 Ab4:.25 C5:.5 Ab4:.5 | R:4 | R:2.5 Bb4:.25 Bb4:.25 D5:.5 F5:.5 | R:4'
    i = s.section('intro', 8); s.harm(i, A); dr(i, 8, True, False, False, True); s.pad('pad', i, 8, 60, 4, .4); up(i + 4, 4)
    a = s.section('groove', 16); s.harm(a, A, 2); dr(a, 16, True, True, True); s.riff('bass', a, 16, bs, .8, 31, 43); s.comp('ep', a, 16, cp, .25, 62, 4, .55, dur=.3); s.pad('pad', a + 8, 8, 60, 4, .4); hit(a)
    b = s.section('hook', 16); s.harm(b, A, 2); dr(b, 16); s.riff('bass', b, 16, b2, .82, 31, 43); s.comp('ep', b, 16, cp, .25, 62, 4, .55, dur=.3); s.play('hook', b, hk, .7); s.play('hook', b + 8, hk, .7); s.play('ch', b + 8, vx, .7, voice=0); s.pad('pad', b, 16, 62, 4, .42)
    c = s.section('niebla', 12); s.harm(c, 'Abmaj9 | Abmaj9 | Fm9 | Fm9 | Cm9 | Cm9 | Dm7b5 | G7#9 | Abmaj9 | Fm9 | Dm7b5 | G7#9'); s.pad('pad', c, 12, 64, 5, .55); s.comp('ep', c, 8, 'X---------------', .25, 60, 5, .5, dur=3.4); s.play('hook', c, 'C6:1.5 G5:.5 Eb5:2 | R:2 G5:1 Bb5:1 | Ab5:1.5 F5:.5 C5:2 | R:4 | G5:1.5 Eb5:.5 C5:2 | R:2 D5:1 Eb5:1 | F5:1 Ab5:1 C6:2 | B5:1.5 Ab5:.5 F5:1 D5:1', .55); s.beat('perc', c + 4, PC, .25, 8, .6); s.beat('kit', c + 8, {'eclap': '....x.......x...', 'eh': 'x.x.x.x.x.x.x.x.'}, .25, 3, .7); s.beat('kit', c + 11, {'eclap_short': 'x...x...x.x.xxxx'}, .25, 1, .8); up(c + 8, 4, 98.)
    d = s.section('drop', 16); s.harm(d, A, 2); hit(d, 1.); dr(d, 16); s.riff('bass', d, 16, b2, .86, 31, 43); s.comp('ep', d, 16, cp, .25, 62, 4, .58, dur=.3); s.play('hook', d, hk, .75); s.play('hook', d + 8, hk, .75); s.play('ch', d, vx, .75, voice=0); s.play('ch', d + 8, vx, .75, voice=0); s.pad('pad', d, 16, 64, 5, .45)
    o = s.section('out', 6); s.harm(o, 'Cm9 | Cm9 | Abmaj9 | Abmaj9 | Fm9 | Cm9'); dr(o, 4, True, False, True, True); s.comp('ep', o, 6, 'x..x..x.........', .25, 62, 4, .45, dur=.3); s.pad('pad', o, 6, 60, 4, .4)
    x = s.render(dict(rev='bigplate', hp=260), (60 / 121 * .75, .42, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.2, 0, 1.8, curve='club')), title='Neblina Cuatro por Cuatro', artist='Bruma Club', station=ST, bpm=121, key='C minor', form=s.mark, note='Deep house: sine bass with drive, chorused tine-piano ninths, glass hook, choir chops, foggy break over the ii-V, sidechained pads.')


def costa():
    s = M('costa2am', 106, 4, 321, tail=4.); K = Kit(322, gains=dict(snare_fat=.7)); kt = lambda: kick_times(K); up, hit = fxs(s, 323)
    s.track('kit', K, lv=-17.5, comp=dict(thr=-16, ratio=2.5, att=.012, rel=.1), rev=.10); s.track('bass', MonoSynth('saw', 420, 2.4, .25, .16, 2.0, .02, (.003, .2, .7, .04), sub=.5, det=6, seed=324), lv=-19, mono=True, fx=lambda x: duck(x, kt(), .45, .1)); s.track('arp', preset('juno', 325, amp=(.003, .18, .2, .12), filt=(1100, 1.8, .2, .5)), lv=-23.5, pan=.3, dly=.25, rev=.12)
    s.track('pad', preset('super', 326, filt=(1500, 1.0, .05, .5), amp=(.4, 1, .85, .9)), lv=-23.5, rev=.25, fx=lambda x: duck(x, kt(), .5, .18), eq=[('hp', 180, .7)]); s.track('lead', preset('lead', 327), lv=-20.5, pan=-.05, rev=.25, dly=.25); s.track('eg', electric(328, .2, 6500), lv=-20, pan=.1, fx=lambda x: amp(x, 8., 0, 2, 1, 'twin', 2, 6), rev=.22, dly=.22); s.track('bell', FM(329), lv=-26, pan=-.35, rev=.3, dly=.2); s.track('tom', Kit(330), lv=-24, rev=.35)
    A = 'F#m7 | F#m7 | Dmaj7 | Dmaj7 | Bm7 | Bm7 | C#m7 | C#m7'; B = 'Dmaj9 | E6 | F#m7 | A/C# | Dmaj9 | E6 | C#m7 | C#7b9'
    def dr(b, n, v=1., hats=True):
        s.beat('kit', b, {'k909': 'x...x...x...x...', 'snare_fat': '....x.......x...', 'eclap': '....o.......o...', **({'hat': 'x.x.x.x.x.x.x.x.', 'hat_open': '..x...x...x...x.'} if hats else {})}, .25, n, v, human=2)
        for k in range(7, n, 8): s.beat('tom', b + k, {'etom_hi': '........x.x.....', 'etom': '..........x.x...', 'etom_lo': '............x.x.'}, .25, 1, .9)
    ar = lambda b, n, v=.55: [s.tr['arp']['inst'].note(s.t(b + k, i * .25), voicing(s.at(b + k), 66, 4)[[0, 1, 2, 3, 2, 1, 3, 2][i % 8]] + (12 if i in (3, 11) else 0), .13, s.hv(v if i % 4 else v * 1.2)) for k in range(n) for i in range(16)]
    bs = 'R R 8 R R R 8 R R R 8 R R 8 7 b'.replace('R R 8', 'R . 8'); m1 = """C#5:1.5 A4h:.5 F#5v:2 | E5:.5 C#5h:.5 A4:1 B4h:.5 C#5v:1.5 | D5:1.5 A4h:.5 F#5v:2 | A5:.5 F#5h:.5 E5:1 C#5h:.5 D5v:1.5 | D5:1.5 B4h:.5 F#5:1 A5h:1 | G#5:1 F#5h:.5 D5:.5 B4v:2 | C#5:1 E5h:1 G#5v:2 | B5:.5 G#5h:.5 E5:.5 C#5h:.5 G#4v:2"""
    m2 = """F#5:1 A5h:1 C#6v:2 | B5:1.5 G#5h:.5 E5v:2 | A5:1 C#6h:1 E6v:2 | C#6:1.5 A5h:.5 E5v:2 | F#5:1 A5h:1 D6v:2 | B5:1 D6h:.5 C#6:.5 B5v:2 | G#5:1 B5h:1 E6v:2 | D6:1 B5h:.5 G#5:.5 F5v:2"""
    i = s.section('intro', 8); s.harm(i, A); ar(i, 8, .5); s.pad('pad', i, 8, 60, 4, .35); s.beat('kit', i + 4, {'hat': 'x.x.x.x.x.x.x.x.', 'k909': 'x...............'}, .25, 4, .8); up(i + 4, 4)
    a = s.section('A', 16); s.harm(a, A, 2); hit(a); dr(a, 16); s.riff('bass', a, 16, bs, .8, 30, 42); ar(a, 16); s.pad('pad', a, 16, 60, 4, .4); s.play('lead', a + 8, m1, .68)
    b = s.section('B', 8); s.harm(b, B); dr(b, 8); s.riff('bass', b, 8, bs, .82, 30, 42); ar(b, 8); s.pad('pad', b, 8, 64, 5, .5); s.play('lead', b, m2, .72); s.play('bell', b, 'R:2 C#6:.5 A5:.5 E6:1 | R:4 | R:2 A5:.5 C#6:.5 E6:1 | R:4 | R:2 A5:.5 F#5:.5 C#6:1 | R:4 | R:2 E6:.5 B5:.5 G#5:1 | R:4', .5)
    c = s.section('faro', 8); s.harm(c, 'Bm7 | Bm7 | Dmaj9 | Dmaj9 | F#m7 | F#m7 | C#m7 | C#7b9'); s.pad('pad', c, 8, 62, 5, .5); ar(c, 8, .42); s.play('bell', c, 'F#5:.5 A5:.5 D6:1 C#6:1 A5:1 | R:4 | F#5:.5 A5:.5 E6:1 D6:1 C#6:1 | R:4 | E5:.5 A5:.5 C#6:1 B5:1 A5:1 | R:4 | G#5:.5 B5:.5 E6:2 R:1 | F6:1 D6:1 B5:1 G#5:1', .55); s.beat('kit', c + 4, {'k909': 'x...............', 'hat': 'x.x.x.x.x.x.x.x.'}, .25, 3, .8); s.beat('tom', c + 7, {'etom_hi': 'xx..............', 'etom': '....xx..xx......', 'etom_lo': '............xxxx'}, .25, 1, 1.); up(c + 4, 4, 92.5)
    d = s.section('guitarra', 16); s.harm(d, A + ' | ' + B); hit(d, 1.); dr(d, 16, 1.03); s.riff('bass', d, 16, bs, .85, 30, 42); ar(d, 16); s.pad('pad', d, 16, 62, 5, .48); s.play('eg', d, """F#5b:1.5 E5h:.5 C#5:.5 E5h:.5 F#5v:1 | A5:.5 F#5h:.5 E5:.5 C#5h:.5 B4:.5 C#5v:1.5 | D5:.25 E5h:.25 F#5:.5 A5b:1.5 F#5h:.5 E5:1 | C#6bv:2 A5:.5 F#5h:.5 E5:1 | B5b:1 A5h:.5 F#5:.5 D5:.5 F#5h:.5 B5:1 | D6v:2 C#6:.5 B5h:.5 A5:1 | G#5:.5 B5h:.5 C#6b:1.5 B5h:.5 G#5:1 | E5:.25 G#5h:.25 B5:.25 C#6h:.25 E6bv:3""", .85); s.play('eg', d + 8, m2, .85); s.play('lead', d + 8, transpose(mel(m2)[0], -12), .55)
    o = s.section('out', 8); s.harm(o, 'F#m7 | F#m7 | Dmaj7 | Dmaj7 | Bm7 | C#m7 | F#m7 | F#m7'); dr(o, 6, .95); s.riff('bass', o, 6, bs, .78, 30, 42); ar(o, 7, .5); s.pad('pad', o, 8, 60, 4, .42); s.play('lead', o, 'C#5:1.5 A4h:.5 F#5v:2 | R:4 | D5:1.5 A4h:.5 F#5v:2 | R:4 | D5:1.5 B4h:.5 F#5v:2 | E5:1 G#5h:1 B5v:2 | A5v:6', .55)
    x = s.render(dict(rev='plate', hp=240), (60 / 106 * .75, .36, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.25, 0, 1.9, curve='club', amt=.55)), title='Costa Verde 2 A.M.', artist='Tunel Azul', station=ST, bpm=106, key='F# minor', form=s.mark, note='Night-drive synthwave: detuned pulse-saw octave bass, juno arpeggio, singing lead, gated drums, overdriven guitar solo over the last chorus.')


def acido():
    s = M('acido', 132, 4, 341, tail=4.); K = Kit(342); kt = lambda: kick_times(K); up, hit = fxs(s, 343); n0 = [None]
    s.track('kit', K, lv=-16.5, comp=dict(thr=-14, ratio=2, att=.01, rel=.07), rev=.03)
    ac = MonoSynth('saw', 210, 3.0, .78, .14, 3.0, .055, (.002, .18, .7, .03), seed=344, gain=.35); a2 = MonoSynth('square', 260, 2.6, .74, .11, 2.6, .05, (.002, .15, .6, .03), seed=345, gain=.35)
    s.track('acid', ac, lv=-19, pan=-.12, fx=lambda x: duck(tanh_sat(x * 2.5, 2.2), kt(), .25, .08), dly=.16, rev=.06, eq=[('hp', 90, .7)]); s.track('acid2', a2, lv=-22, pan=.35, fx=lambda x: duck(tanh_sat(x * 2, 1.8), kt(), .25, .08), dly=.3, rev=.1, eq=[('hp', 180, .7)])
    s.track('rumble', MonoSynth('sine', 300, .2, 0, .2, 3.5, .02, (.01, .1, .9, .05), seed=346), lv=-20, mono=True, fx=lambda x: duck(lp(mono(reverb(x * 1.2, make_ir('club', 3), .8)) + x, 130, 2), kt(), .9, .14)); s.track('stab', preset('stab', 347), lv=-24, rev=.5, dly=.35, pan=.1); s.track('pad', preset('airpad', 348), lv=-26, rev=.4, fx=lambda x: duck(x, kt(), .6, .2)); s.track('perc', Kit(349), lv=-23, rev=.15)
    P = [(0, 1, 0), (0, 0, 0), (12, 0, 1), (0, 0, 0), (3, 0, 0), None, (0, 1, 0), (10, 0, 1), (0, 0, 0), (12, 1, 0), None, (0, 0, 0), (7, 0, 1), (6, 0, 1), (3, 0, 0), (-2, 1, 0)]; Q = [(0, 1, 0), None, (0, 0, 0), (12, 0, 1), (15, 1, 0), (12, 0, 0), None, (0, 0, 0), (0, 0, 0), (1, 1, 1), (0, 0, 0), None, (10, 0, 0), (12, 0, 1), (7, 1, 0), (5, 0, 0)]; W = [None, None, (12, 1, 0), None, (15, 0, 1), (12, 0, 0), None, None, (19, 1, 0), None, (18, 0, 1), (15, 0, 0), None, (12, 0, 0), None, (10, 0, 1)]
    def seq(tr, b, n, pat, root=33, v=.75):
        g = s.tr[tr]['inst']
        for k in range(n):
            r = root + ({'Am': 0, 'F5': -4, 'G5': -2, 'Bb5': 1}.get(s.at(b + k), 0))
            for i, e in enumerate(pat):
                if e: g.note(s.t(b + k, i * .25), r + e[0], s.dur(b, 0, .25 * (1.02 if e[2] else .55)), v * (1.2 if e[1] else .9), slide=bool(e[2] and i and pat[i - 1]), acc=float(e[1]))
    def dr(b, n, kick=True, hats=2, clap=True, ride=False):
        G = {}; G.update({'ktech': 'x...x...x...x...'} if kick else {}); G.update({'eho': '..x...x...x...x.'} if hats > 0 else {}); G.update({'eh': 'xoxoxoxoxoxoxoxo'} if hats > 1 else {}); G.update({'eclap': '....x.......x...'} if clap else {}); G.update({'ride': 'x.x.x.x.x.x.x.x.'} if ride else {}); s.beat('kit', b, G, .25, n, .95, human=1.)
        for k in range(3, n, 4): s.beat('perc', b + k, {'erim': '..x..x....x..x.x', 'etom_hi': '......x.......x.'}, .25, 1, .8)
        for k in range(n): s.beat('perc', b + k, {'blip': '...x......x.....', 'conga_mute': '..o..o..o..o..o.'}, .25, 1, .55)
        if kick:
            for k in range(n): [s.tr['rumble']['inst'].note(s.t(b + k, q), 33, s.dur(b, 0, .24), .8 if q % 1 == .5 else .6) for q in (.25, .5, .75, 1.25, 1.5, 1.75, 2.25, 2.5, 2.75, 3.25, 3.5, 3.75)]
    i = s.section('intro', 8); s.harm(i, 'Am', 8); dr(i, 4, True, 0, False); dr(i + 4, 4, True, 1, False); seq('acid', i + 4, 4, P); up(i + 4, 4)
    a = s.section('A', 16); s.harm(a, 'Am', 16); dr(a, 16, True, 2, True); seq('acid', a, 8, P); seq('acid', a + 8, 8, Q); hit(a, .8); [s.play('stab', a + k, '[A3 E4 B4]:.4 R:2.6 [A3 E4 C5]:.4', .7) for k in (3, 7, 11, 15)]
    b = s.section('dos lineas', 16); s.harm(b, 'Am', 16); dr(b, 16, True, 2, True, True); seq('acid', b, 16, Q); seq('acid2', b, 16, W, 45); [s.play('stab', b + k, '[A3 E4 C5]:.4 R:1.1 [A3 E4 B4]:.4', .7) for k in range(1, 16, 2)]
    c = s.section('limon', 12); s.harm(c, 'Am | Am | Am | Am | F5 | F5 | G5 | G5 | Am | Am | Bb5 | Bb5'); s.pad('pad', c, 12, 64, 3, .5); seq('acid', c, 12, P); s.beat('kit', c + 4, {'eclap': '....x.......x...', 'eh': 'x.x.x.x.x.x.x.x.'}, .25, 7, .7); s.beat('kit', c + 11, {'eclap_short': 'x.x.x.x.xxxxxxxx', 'ktech': 'x...x...x.x.xxxx'}, .25, 1, .8); up(c + 4, 8, 110.); [s.play('stab', c + k, '[A3 E4 B4]:.5', .6) for k in (0, 2)]
    d = s.section('drop', 16); s.harm(d, 'Am', 16); hit(d, 1.); dr(d, 16, True, 2, True, True); seq('acid', d, 16, P); seq('acid2', d, 16, W, 45); [s.play('stab', d + k, '[A3 E4 C5]:.4 R:1.1 [A3 E4 B4]:.4 R:.6 [G3 D4 A4]:.4', .75) for k in range(1, 16, 2)]
    o = s.section('out', 6); s.harm(o, 'Am', 6); dr(o, 6, True, 1, False); seq('acid', o, 4, P)
    N = s.n(); ac.cutmod = sweep(s, [(0, .7), (i + 4, .7), (a, 1.0), (a + 8, 1.9), (a + 16, 1.2), (b + 8, 3.0), (b + 16, 3.6), (c, 1.0), (c + 4, .6), (c + 12, 4.2), (d, 1.6), (d + 8, 4.6), (d + 16, 3.4), (o + 4, .5), (o + 6, .4)], N); a2.cutmod = sweep(s, [(0, .8), (b, .8), (b + 16, 2.8), (d, 1.2), (d + 12, 3.8), (d + 16, 2.)], N)
    whisper(s, [(8, 2., 'x_acido1', 1., 0.), (16, 2., 'x_acido1', .8, -.4), (24, 2., 'x_acido2', .9, .3), (40, 0., 'x_acido2', 1., 0.), (44, 0., 'x_acido1', .8, -.3), (48, 0., 'x_acido2', .9, .4), (51, 2., 'x_acido1', 1., 0.), (60, 2., 'x_acido2', .8, .2)])
    x = s.render(dict(rev='club', hp=300), (60 / 132 * .75, .45, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.25, 0, 1.7, curve='club')), title='Acido Limon', artist='Exprimidor', station=ST, bpm=132, key='A minor', form=s.mark, note='Acid techno: two accented-slide resonant lines with long cutoff rides, rumble bass from a reverbed sine, Phrygian break.')


def cajonmod():
    s = M('cajonmod', 122, 4, 361, tail=4.); K = Kit(362); kt = lambda: kick_times(K); up, hit = fxs(s, 363); t3 = 1 / 3
    s.track('kit', K, lv=-18, comp=dict(thr=-14, ratio=2, att=.01, rel=.08)); s.track('caj', Kit(364), lv=-18.5, rev=.10, eq=[('peak', 3500, .8, 2)]); s.track('mar', Mallet(365, kind='marimba'), lv=-20, pan=-.2, rev=.18, dly=.15); s.track('kal', Mallet(366, kind='kalimba'), lv=-23, pan=.35, rev=.25, dly=.3)
    s.track('bass', MonoSynth('square', 300, 2.2, .3, .18, 2.2, .04, (.003, .2, .7, .05), sub=.7, seed=367), lv=-18.5, mono=True, fx=lambda x: duck(x, kt(), .5, .1)); s.track('pad', preset('warmpad', 368, filt=(800, 1., .1, .5)), lv=-25, rev=.3, fx=lambda x: duck(x, kt(), .6, .2)); s.track('fl', Line('quena', 369), lv=-21, pan=.05, rev=.35, dly=.3); s.track('g', nylon(370, 1.1), lv=-22, pan=.28, fx=lambda x: conv(x, body_ir('classical'))[:len(x)], rev=.15, dly=.15)
    F1 = {'cajon': 'x..x..x..x..', 'cajon_slap': '..x..xx.x..x', 'cajon_tap': '.o.oo..o.oo.', 'quijada': '......x.....', 'cajita': 'x.x.x.x.x.x.'}; F2 = {'cajon': 'x..x..x.xx..', 'cajon_slap': '..x.xx..x.xx', 'cajon_tap': '.o.o..oo..o.', 'cajita': 'x.x.x.x.x.x.'}
    def fj(b, n, v=1.): [s.beat('caj', b + k, F2 if k % 4 == 3 else F1, t3, 1, v, human=5) for k in range(n)]
    def dr(b, n, clap=True, hats=True): s.beat('kit', b, {'kdeep': 'x...x...x...x...', **({'eclap': '....x.......x...'} if clap else {}), **({'eho': '..x...x...x...x.'} if hats else {})}, .25, n, .95, human=1.2); s.beat('kit', b, {'eshk': 'xooxooxooxoo'}, t3, n, .8, human=2)
    OS = {'Dm9': [62, None, 69, None, 72, 74, None, 69, None, 67, 65, None], 'Bbmaj7': [58, None, 65, None, 69, 70, None, 65, None, 62, 60, None], 'Gm9': [55, None, 62, None, 65, 70, None, 69, None, 65, 62, None], 'A7b9': [57, None, 64, None, 67, 70, None, 69, None, 64, 61, None], 'C9': [60, None, 67, None, 70, 74, None, 72, None, 67, 64, None], 'Fmaj7': [57, None, 60, None, 64, 65, None, 64, None, 60, 57, None]}
    def ost(b, n, tr='mar', v=.65, oc=0):
        for k in range(n): [s.tr[tr]['inst'].note(s.t(b + k, i * t3) + s.h(3), m + oc, .3, s.hv(v if i % 3 else v * 1.15)) for i, m in enumerate(OS[s.at(b + k)]) if m]
    def bs(b, n, v=.8):
        for k in range(n):
            r = near(ch(s.at(b + k)).root, 33); r = r if r >= 28 else r + 12; f = r + (7 if s.at(b + k) != 'A7b9' else 7); [s.tr['bass']['inst'].note(s.t(b + k, q * t3), m, s.dur(b, 0, t3 * d), v) for q, m, d in ((0, r, 1.6), (2, r, .8), (5, f, .9), (6, r + 12, 1.4), (8, r, .8), (10, f, .8), (11, r - 1 if k % 2 else r + 10, .8))]
    A = 'Dm9 | Dm9 | Bbmaj7 | A7b9'; B = 'Gm9 | C9 | Fmaj7 | Bbmaj7 | Gm9 | A7b9 | Dm9 | A7b9'
    fm = """R:.667 A4:.333 D5h:.667 F5:.333 E5h:.667 D5:.333 A4v:1 | R:.667 A4:.333 D5h:.667 F5:.333 A5v:2 | G5:.667 F5h:.333 D5:.667 Bb4:.333 D5v:2 | C#5:.667 E5h:.333 G5:.667 F5:.333 E5v:2"""; fb = """Bb5v:1.333 A5h:.667 G5:.667 F5:.333 D5:1 | E5:.667 G5h:.333 Bb5v:2 A5:1 | A5v:1.333 G5h:.667 F5:.667 E5:.333 C5:1 | D5:.667 F5h:.333 A5v:3 | Bb5v:1.333 A5h:.667 G5:.667 F5:.333 D5:1 | C#5:.667 E5h:.333 G5v:2 Bb5:1 | A5v:3 F5:1 | E5v:4"""
    i = s.section('cajon solo', 8); s.harm(i, A, 2); fj(i, 8, .9); ost(i + 4, 4, 'mar', .5); s.beat('kit', i + 4, {'kdeep': 'x...x...x...x...'}, .25, 4, .9); up(i + 4, 4)
    a = s.section('A', 16); s.harm(a, A, 4); hit(a, .8); fj(a, 16); dr(a, 16); ost(a, 16); bs(a, 16); s.pad('pad', a + 8, 8, 60, 4, .4); s.play('fl', a + 8, fm, .65); s.play('fl', a + 12, fm, .7)
    b = s.section('B', 8); s.harm(b, B); fj(b, 8); dr(b, 8); ost(b, 8); bs(b, 8); s.pad('pad', b, 8, 62, 4, .45); s.play('fl', b, fb, .75); ost(b, 8, 'kal', .5, 12)
    c = s.section('puente', 10); s.harm(c, 'Bbmaj7 | Bbmaj7 | Gm9 | Gm9 | Dm9 | Dm9 | Gm9 | A7b9 | A7b9 | A7b9'); s.pad('pad', c, 10, 64, 4, .5); ost(c, 10, 'kal', .55, 12); s.play('g', c, 'D4:.667 F4h:.333 A4:.667 Bb4:.333 A4:2 | R:2 F4:.667 A4h:.333 D5:1 | Bb4:.667 A4h:.333 G4:.667 F4:.333 D4:2 | R:2 G4:.667 Bb4h:.333 D5:1 | F5:.667 E5h:.333 D5:.667 A4:.333 F4:2 | R:2 A4:.667 D5h:.333 F5:1 | G5:.667 F5h:.333 D5:.667 Bb4:.333 G4:2 | E5:.667 C#5h:.333 Bb4:.667 A4:.333 G4:2', .7); fj(c + 4, 5, .7); s.beat('caj', c + 9, {'cajon': 'x..x..xxxxxx', 'cajon_slap': '......xxxxxx'}, t3, 1, 1.); up(c + 6, 4, 110.)
    d = s.section('A final', 24); s.harm(d, A + ' | ' + A + ' | ' + B + ' | ' + A + ' | ' + A); hit(d, 1.); fj(d, 24, 1.05); dr(d, 24); ost(d, 24); bs(d, 24, .85); s.pad('pad', d, 24, 62, 4, .42); s.play('fl', d + 4, fm, .72); s.play('fl', d + 8, fb, .78); s.play('g', d + 16, improv(s, d + 16, 8, scale('D', 'harm'), 60, 84, 9, [[1 / 3, 1 / 3, 1 / 3], [2 / 3, 1 / 3], [1.], [1 / 3, 2 / 3]], .15, .5), .82); ost(d + 8, 8, 'kal', .5, 12)
    o = s.section('out', 4); s.harm(o, A); fj(o, 4, .85); ost(o, 4, 'mar', .5); s.beat('kit', o, {'kdeep': 'x...x...x...x...'}, .25, 3, .85)
    x = s.render(dict(rev='plate', hp=240), (60 / 122 * 2 / 3, .36, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.2, .1, 1.8, curve='club')), title='Cajon Modular', artist='Patio y Voltaje', station=ST, bpm=122, key='D minor', form=s.mark, note='Festejo-tech: 12/8 cajon, cajita and quijada against a four-on-the-floor kick, marimba ostinato, square bass, breathy quena tune, nylon break.')


def lluvia():
    s = M('lluvia', 172, 4, 381, tail=4.5); K = Kit(382, gains=dict(snare_tight=.72, ghost=.42)); up, hit = fxs(s, 383); kt = lambda: kick_times(K)
    s.track('kit', K, lv=-17, comp=dict(thr=-18, ratio=3, att=.008, rel=.08), rev=.05, fx=lambda x: tanh_sat(x * 1.6, 1.5)); re = MonoSynth('saw', 260, .8, .25, .6, 2.6, .07, (.02, .3, .9, .08), sub=.0, det=17, seed=384); s.track('reese', re, lv=-20.5, fx=lambda x: duck(chorus(hp(x, 90, 2), .4, 3, 9, .4), kt(), .4, .09)); s.track('sub', MonoSynth('sine', 400, 0, 0, .3, 1.6, .07, (.01, .2, .95, .08), seed=385), lv=-19, mono=True, fx=lambda x: duck(x, kt(), .5, .08))
    s.track('pad', preset('airpad', 386), lv=-22, rev=.4); s.track('rh', TinePiano(387), lv=-22, pan=-.2, fx=lambda x: chorus(x, .5, 2, 11, .3), rev=.25, dly=.3); s.track('sx', Line('alto', 388, noise=1.4), lv=-20, pan=.1, rev=.42, dly=.3); s.track('bell', preset('bell', 389), lv=-26, pan=.3, rev=.4, dly=.35)
    A = 'Am9 | Am9 | Fmaj9 | Fmaj9 | Dm9 | Dm9 | Em7 | E7b9'; B = 'Fmaj9 | G6 | Am9 | C/E | Dm9 | Em7 | Fmaj9 | E7b9'
    BK = [{'kick': 'x.........x.....', 'snare_tight': '....X.......X...', 'ghost': '.......o.o.....o', 'hat': 'x.x.x.x.x.x.x.x.', 'ride': '................'}, {'kick': 'x..x......x.....', 'snare_tight': '....X.......X..o', 'ghost': '.......o.o......', 'hat': 'x.x.x.xxx.x.x.x.'}, {'kick': 'x.........x..x..', 'snare_tight': '....X.......X...', 'ghost': '..o....o.o....o.', 'hat': 'x.x.x.x.x.x.x.x.'}, {'kick': 'x.x.......x.....', 'snare_tight': '....X..x..x.X.x.', 'ghost': '.........o......', 'hat': 'x.x.x.x.x...x.x.'}]
    def dr(b, n, v=1., rd=False):
        for k in range(n): s.beat('kit', b + k, {**BK[k % 4], **({'ride': 'x.x.x.x.x.x.x.x.'} if rd else {})}, .25, 1, v, human=3); (s.hits('kit', b + k, 'crash', [0], .6) if k % 16 == 0 else None)
    def low(b, n, v=.8):
        for k in range(n):
            r = near(ch(s.at(b + k)).bass, 33); r = r if r >= 28 else r + 12; pt = ((0, 1.5, 0), (1.5, 1., 0), (2.75, 1.2, 0)) if k % 2 == 0 else ((0, 2., 0), (2.5, .5, 12), (3., .9, 10 if ch(s.at(b + k)).minor else 7))
            for q, d, iv in pt: s.tr['sub']['inst'].note(s.t(b + k, q), r + (iv if iv != 12 else 12), s.dur(b, 0, d * .95), v); s.tr['reese']['inst'].note(s.t(b + k, q), r + iv + 12, s.dur(b, 0, d * .95), v, slide=q > 0)
    m1 = """E5v:3 D5h:.5 C5:.5 | B4:1.5 C5h:.5 A4v:2 | R:4 | C5:1 E5h:1 G5v:2 | F5v:3 E5h:.5 D5:.5 | A4:1.5 C5h:.5 D5v:2 | R:1 G4:1 B4h:1 D5:1 | F5:1.5 E5h:.5 G#4v:2"""; m2 = """A5v:3 G5h:.5 E5:.5 | D5:1.5 E5h:.5 B4v:2 | C5:1 E5h:1 B5v:2 | G5:1.5 E5h:.5 C5v:2 | F5v:3 E5h:.5 D5:.5 | E5:1.5 G5h:.5 B5v:2 | C6v:2 A5h:1 E5:1 | G#5:1.5 F5h:.5 E5v:2"""
    i = s.section('intro', 16); s.harm(i, A, 2); s.pad('pad', i, 16, 64, 4, .45); s.comp('rh', i, 16, ['X-------------x.', '......x.........'], .25, 62, 4, .5, dur=2.); s.beat('kit', i + 8, {'hat': 'x.x.x.x.x.x.x.x.', 'rim': '....x.......x...'}, .25, 8, .7); s.play('bell', i, 'R:2 E6:.5 B5:.5 A5:1 | R:4 | R:2 C6:.5 G5:.5 E5:1 | R:4 | R:2 A5:.5 F5:.5 E5:1 | R:4 | R:2 B5:.5 D6:.5 G5:1 | R:4', .5); up(i + 12, 4)
    a = s.section('drop', 32); s.harm(a, A, 4); hit(a, .9); dr(a, 32); low(a, 32); s.pad('pad', a, 32, 64, 4, .4); s.comp('rh', a, 32, ['x.....x.....x...', '...x......x.....'], .25, 64, 4, .5, dur=.4); s.play('sx', a + 8, m1, .66); s.play('sx', a + 24, m1, .7)
    c = s.section('techo', 16); s.harm(c, B, 2); s.pad('pad', c, 16, 66, 5, .5); s.comp('rh', c, 16, 'X-------x...x...', .25, 62, 4, .5, dur=1.8); s.play('sx', c, m2, .62); s.play('bell', c + 8, 'A5:.5 C6:.5 E6:1 R:2 | R:4 | B5:.5 E6:.5 C6:1 R:2 | R:4 | A5:.5 D6:.5 F6:1 R:2 | R:4 | C6:.5 E6:.5 G5:1 R:2 | R:4', .5); s.beat('kit', c + 8, {'kick': 'x...............', 'snare_tight': '........x.......', 'hat': 'x.x.x.x.x.x.x.x.'}, .25, 7, .8); s.beat('kit', c + 15, {'snare_tight': 'x...x...x.x.xxxx'}, .25, 1, .9); up(c + 12, 4, 110.)
    d = s.section('drop 2', 32); s.harm(d, B, 4); hit(d, 1.); dr(d, 32, 1.03, True); low(d, 32, .85); s.pad('pad', d, 32, 66, 5, .45); s.comp('rh', d, 32, ['x.....x.....x...', '...x......x.....'], .25, 64, 4, .5, dur=.4); s.play('sx', d + 8, m2, .74); s.play('sx', d + 24, m2, .78); s.play('bell', d, 'R:2 E6:.5 C6:.5 A5:1 | R:4 | R:2 B5:.5 E6:.5 C6:1 | R:4 | R:2 A5:.5 D6:.5 F6:1 | R:4 | R:2 G5:.5 C6:.5 E6:1 | R:4', .5)
    o = s.section('out', 8); s.harm(o, A); s.pad('pad', o, 8, 64, 4, .42); s.comp('rh', o, 8, 'X-----------....', .25, 62, 4, .45, dur=2.4); s.beat('kit', o, {'hat': 'x.x.x.x.x.x.x.x.', 'rim': '....x.......x...'}, .25, 6, .6); s.play('sx', o, 'E5v:3 D5h:.5 C5:.5 | B4:1.5 C5h:.5 A4v:6', .5)
    re.cutmod = sweep(s, [(0, .8), (a, .8), (a + 16, 1.8), (a + 32, 1.0), (d, 1.0), (d + 16, 2.4), (d + 32, 1.2)], s.n())
    x = s.render(dict(rev='bigplate', hp=260), (60 / 172 * 1.5, .4, 'pp')); return dict(audio=trim_tail(master(x, -14, 1.2, 0, 1.8, curve='club')), title='Lluvia Horizontal', artist='Paraguas Roto', station=ST, bpm=172, key='A minor', form=s.mark, note='Liquid drum & bass: chopped acoustic break, detuned reese over a sine sub, tine piano and airy pads, alto sax theme.')


TRACKS = dict(bajada_neblina=neblina, bajada_costa=costa, bajada_acido=acido, bajada_cajon=cajonmod, bajada_lluvia=lluvia)
