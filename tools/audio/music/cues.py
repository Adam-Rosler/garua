"""Score: main-menu theme, mission cues as four bar-aligned loop stems (bed, pulse, drums, lead), shop muzak, church organ, busker guitar.
The GARUA motif (short-LONG-short upper neighbour, then a fall: E F E C D A in A minor) runs through every cue."""
from lib import *
from synth.song import CURVE as CURVE_, TF as TF_, ltas
ST = 'score'; STEMS = ('bed', 'pulse', 'drums', 'lead')


# ---------------------------------------------------------------- seamless loops and stem mastering
def fold(x, L, a=0):
    """one exact period of L samples starting at sample a: what sounds after it (reverb tails) wraps onto the start, what sounds before it (early hands, bows) onto the end"""
    y = x[a:a + L].copy(); k = x[a + L:]
    while len(k): m = min(L, len(k)); y[:m] += k[:m]; k = k[m:]
    if a: y[L - a:] += x[:a]
    return y


def cconv(x, h): X = np.fft.rfft(x, axis=0); H = np.fft.rfft(np.pad(h, (0, len(x) - len(h)))); return np.fft.irfft(X * H[:, None], len(x), axis=0)


def loop_master(st, target=-16., curve='film', amt=.5, ceiling=-1.5, glue=1.6, low=0.):
    """one EQ curve and one gain curve derived from the full mix and applied to every stem: the stems sum exactly to the mastered mix. All processing is circular."""
    names = list(st); L = len(st[names[0]]); mix = sum(st.values())
    d = np.array(CURVE_[curve]) - ltas(mix); w = np.array([.3, .7, 1, 1, 1, 1, 1, 1, 1, 1, 1, .9, .7, .4]); d = d - np.sum(d * w) / w.sum(); g = np.convolve(np.pad(np.clip(d * amt, -5, 5), 1, 'edge'), [.25, .5, .25], 'valid')
    if low: g = g + np.where(TF_ <= 100, low, 0)
    h = minphase_ir(np.concatenate([[15, 24], TF_, [21000]]), np.concatenate([[-24, g[0] - 3], g, [g[-1]]]), 4096); st = {k: cconv(v, h) for k, v in st.items()}; mix = sum(st.values()); k0 = db(-20 - lufs(np.concatenate([mix, mix]))); 
    def curve3(fn, x): y = fn(np.concatenate([x] * 3)); return y[L:2 * L]
    from synth.dsp import _comp_gain, _rms_env
    c = curve3(lambda z: 10 ** (_comp_gain(to_db(_rms_env(np.ascontiguousarray(np.abs(z).max(1)), .003)), -21, glue, 8., .03, .25) / 20), mix * k0) * k0; mix = mix * c[:, None]; k1 = db(target - lufs(np.concatenate([mix, mix])))
    for _ in range(4):
        z = mix * k1; l3 = limiter(np.concatenate([z] * 3), ceiling, .004, .12); den = np.concatenate([z] * 3); a = np.abs(den).max(1); gl = np.where(a > 1e-5, np.abs(l3).max(1) / np.maximum(a, 1e-9), np.nan)[L:2 * L]
        i = np.arange(L); ok = ~np.isnan(gl); gl = np.interp(i, i[ok], gl[ok]); e = target - lufs(np.concatenate([z * gl[:, None]] * 2))
        if abs(e) < .15: break
        k1 *= db(e * 1.05)
    G = (c * k1 * gl)[:, None]; return {k: v * G for k, v in st.items()}



def cue(s, title, key, note, target=-16., curve='film', irs=None, dly=None, amt=.5, low=0.):
    a = sec(s.lead); L = int(round((s.t(s.bars, 0, False) - s.lead) * SR)); st = s.render(irs or dict(rev='hall', hp=160), dly, stems=True); st = {k: fold(st.get(k, np.zeros((L + a, 2))), L, a) for k in STEMS}
    return dict(stems=loop_master(st, target, curve, amt, low=low), loop=True, title=title, artist='Orquesta de la Neblina', station=ST, bpm=s.bpm, bpb=s.bpb, bars=s.bars, key=key, form=s.mark, note=note)


def one_loop(s, title, artist, key, note, station, target=-16., curve='acoustic', irs=None, dly=None, amt=.55, post=None, low=0.):
    a = sec(s.lead); L = int(round((s.t(s.bars, 0, False) - s.lead) * SR)); x = fold(s.render(irs or dict(rev='studio', hp=160), dly), L, a)
    if post: x = post(np.concatenate([x] * 3))[L:2 * L]
    y = loop_master({'': x}, target, curve, amt, low=low)['']; return dict(audio=y, loop=True, title=title, artist=artist, station=station, bpm=s.bpm, bpb=s.bpb, bars=s.bars, key=key, form=s.mark, note=note)


UB = lambda x: conv(x, body_ir('upright'))[:len(x)]
NB = lambda x: conv(x, body_ir('classical'))[:len(x)]


# ---------------------------------------------------------------- main theme
def theme():
    """12/8 lando at dotted-quarter = 70; whole piece loops"""
    s = M('garua', 210, 12, 501, tail=7.)
    s.track('g', nylon(501, 1.05), lv=-18.5, pan=-.10, fx=NB, rev=.24, eq=[('hp', 80, .7), ('peak', 2600, .9, 2.5)]); s.track('g2', nylon(502, .95), lv=-23.5, pan=.38, fx=NB, rev=.24, eq=[('hp', 90, .7), ('peak', 320, .9, -2)])
    s.track('bass', upright(503), lv=-20, fx=UB, mono=True, eq=[('peak', 80, .8, 2), ('peak', 850, .8, 3)], rev=.08); s.track('kit', Kit(504), lv=-23, rev=.26); s.track('big', Kit(505), lv=-28, rev=.5)
    s.track('str', Strings(506, 6), lv=-22, rev=.45); s.track('lowstr', Line('cello', 507), lv=-26, pan=.22, rev=.4); s.track('tp', Line('harmon', 508), lv=-19, pan=.08, rev=.42, dly=.10); s.track('vn', Line('violin', 509), lv=-23, pan=-.3, rev=.45); s.track('hn', Line('horn', 513), lv=-26, pan=-.22, rev=.5); s.track('vib', Mallet(510, kind='vibes'), lv=-26, pan=.3, rev=.4, dly=.15); s.track('ch', Choir(511, 'o', 4), lv=-29, rev=.6); s.track('mist', preset('airpad', 512), lv=-32, rev=.5)
    A = 'Am9 | Fmaj7 | Dm9 | E7b9 | Am9 | Fmaj7 | Bm7b5:6 E7b9:6 | Am9'; B = 'Fmaj9 | G13 | Em7 | A7b9 | Dm9 | G7b9 | Cmaj7 | E7b9'
    m1 = """R:3 E5:1 F5v:4 E5h:1 C5:2 D5h:1 | A4v:9 R:3 | R:3 A4:1 C5v:4 B4h:1 G4:2 A4h:1 | G#4v:9 R:3 | R:3 E5:1 F5v:4 E5h:1 G5:2 A5h:1 | C6v:5 B5h:1 A5:3 E5:3 | D5:2 F5h:1 A5:3 G#5:3 F5:1 D5h:1 B4:1 | C5:2 B4h:1 A4v:9"""
    m2 = """A4:3 C5h:3 E5v:6 | D5:3 F5:2 E5h:1 B4v:6 | B4:3 D5h:3 G5v:6 | C#5:3 Bb5:2 A5h:1 E5v:6 | F5:3 A5h:3 C6v:6 | B5:3 Ab5:2 F5h:1 D5v:6 | E5:3 G5h:3 B5v:6 | G#5:3 F5:2 D5h:1 B4v:6"""
    P = {'cajon': 'x.......xx..', 'cajon_slap': '....x.....x.', 'cajon_tap': '..o..oo....o', 'shaker': 'x.oo.ox.oo.o', 'conga_mute': '.o..o..o..o.', 'tumba': '........x..x'}; Q = {**P, 'cajon': 'x...x...xx.x', 'cajon_slap': '..x...x...x.'}; soft = {'cajon': 'x.......x...', 'cajon_tap': '..o..o....o.', 'shaker': 'x..o..x..o..'}
    dr = lambda b, n, v=1., p=P, q=Q: [s.beat('kit', b + k, q if k % 4 == 3 else p, 1., 1, v, human=8) for k in range(n)]
    ar = lambda b, n, tr='g2', v=.5: s.arp(tr, b, n, 'p . 3 2 1 . P 3 2 . 1 2', 1., 0, v, 4.5, human=9); BS = 'R - - . . 5 - - 8 5 - b'
    i0 = s.section('intro', 4); s.harm(i0, 'Am9 | Fmaj7 | Dm9 | E7b9'); s.pad('mist', i0, 4, 64, 5, .4); s.hits('big', i0, 'bombo', [0, 7], .5); s.hits('big', i0 + 2, 'bombo', [0, 7], .5); s.hits('big', i0 + 3, 'cym_swell', [6], .4)
    s.play('g', i0, 'A2~:1 E3~:1 B3~:1 C4~:1 E4~:1 G4~:1 B4~:6 | F2~:1 C3~:1 A3~:1 C4~:1 E4~:1 A4~:1 E5~:6 | D3~:1 A3~:1 C4~:1 F4~:1 E4~:1 A4~:1 C5~:6 | E2~:1 B2~:1 G#3~:1 D4~:1 F4~:1 G#4~:1 B4~:6', .5, human=10); s.play('vib', i0 + 1, 'R:6 E6:3 C6:3 | R:6 C6:3 A5:3 | R:6 B5:3 F6:3', .4)
    a = s.section('A guitar', 8); s.harm(a, A); ar(a, 8); s.riff('bass', a, 8, BS, .6, step=1.); dr(a, 8, .8, soft, soft); s.play('g', a, m1, .74, human=9, legato=1.05); s.pad('mist', a, 8, 62, 4, .3)
    t = s.section('A trumpet', 8); s.harm(t, A); ar(t, 8, v=.52); s.riff('bass', t, 8, BS, .68, step=1.); dr(t, 8, .92); s.play('tp', t, m1, .66, human=10); s.pad('str', t, 8, 60, 4, .42); s.play('g', t, 'R:12 | R:6 E4:1 A4h:1 C5:1 E5:3 | R:12 | R:6 B4:1 D5h:1 F5:1 G#5:3 | R:12 | R:12 | R:12 | R:3 E5:1 C5h:1 B4:1 A4:1 E4:1 C4:1 A3:3', .5)
    b = s.section('B strings', 8); s.harm(b, B); ar(b, 8, v=.5); s.riff('bass', b, 8, BS, .7, step=1.); dr(b, 8, 1.); s.play('vn', b, m2, .7, human=12); s.play('vn', b, transpose(mel(m2)[0], -12), .55, human=12); s.pad('str', b, 8, 62, 5, .5); s.play('g', b, """R:9 G4:1 A4h:1 C5:1 | B4:3 R:9 | R:9 D4:1 E4h:1 G4:1 | A4:3 R:6 E4:1 G4:1 A4:1 | A4:3 R:9 | R:6 D5:1 B4:1 Ab4:1 F4:3 | G4:3 R:6 G4:1 B4:1 E5:1 | D5:3 R:9""", .52); s.play('lowstr', b, 'F2:6 C3:6 | G2:6 B2:6 | E2:6 B2:6 | A2:6 E3:6 | D3:6 A2:6 | G2:6 F2:6 | C3:6 G2:6 | E2:6 B2:6', .5)
    c = s.section('A tutti', 8); s.harm(c, A); ar(c, 8, v=.55); s.riff('bass', c, 8, BS, .74, step=1.); dr(c, 8, 1.08); [s.hits('big', c + k, 'bombo', [0, 8], .6) for k in range(8)]; s.play('tp', c, m1, .78, human=10); s.play('vn', c, transpose(mel(m1)[0], 0), .6, human=14); s.pad('str', c, 8, 64, 5, .55); s.pad('ch', c, 8, 60, 4, .5); s.play('g', c, 'R:12 | R:3 E5:1 A5h:1 C6:1 B5:3 A5:3 | R:12 | R:3 B4:1 D5h:1 F5:1 G#5:3 B5:3 | R:12 | R:12 | R:12 | R:3 C6:1 B5h:1 A5:1 E5:3 C5:3', .6); s.play('lowstr', c, 'A2:12 | F2:12 | D3:12 | E2:12 | A2:12 | F2:12 | B2:6 E2:6 | A2:12', .55); s.play('hn', c, 'C4v:12 | A3v:12 | D4:6 F4v:6 | E4:6 D4v:6 | C4:6 E4v:6 | F4v:6 C4h:6 | D4:6 B3h:6 | C4v:12', .55, human=12)
    o = s.section('coda', 8); s.harm(o, 'Fmaj9 | E7b9 | Am9 | Dm9 | Fmaj9 | E7b9 | Am9 | E7b9'); ar(o, 8, v=.46); s.riff('bass', o, 6, 'R - - . . . 5 - - . . .', .55, step=1.); dr(o, 5, .7, soft, soft); s.play('g', o, 'R:3 E5:1 F5v:4 E5h:1 C5:3 | B4:3 G#4v:6 R:3 | R:3 E4:1 A4v:5 C5h:1 B4:2 | A4:2 F4h:1 D4v:6 R:3 | R:3 E5:1 F5v:4 E5h:1 G5:3 | F5:3 G#4v:6 R:3 | A4v:12 | R:12', .58, human=11); s.play('vib', o, 'R:12 | R:6 B5:3 F6:3 | R:12 | R:6 C6:3 A5:3 | R:12 | R:6 B5:3 F6:3 | R:3 E6:3 C6:3 B5:3 | R:12', .38); s.pad('str', o, 6, 62, 4, .34); s.pad('mist', o + 4, 4, 64, 5, .4); s.play('tp', o + 2, 'R:12 | R:6 A4:1 C5v:5 | B4h:1 A4:11', .42)
    d = one_loop(s, 'Garua', 'Orquesta de la Neblina', 'A minor', 'Main theme. Lando-noir in 12/8: the motif on solo nylon, then harmon trumpet over strings, a sequence of fifths for violins (B), tutti with choir, horn and bombo, sparse coda leading back into the intro.', ST, -16, 'acoustic', dict(rev='hall', hp=170), (60 / 210 * 3, .3, 'pp'), low=1.)
    n = len(d['audio']); r = np.random.default_rng(5); sea = _sea(n, r); d['audio'] = d['audio'] * .98 + sea * .028; return d


def _sea(n, r):
    """periodic slow surf hiss, stereo, unit-ish"""
    out = []
    for c in range(2):
        f = np.fft.rfftfreq(n, 1 / SR); X = (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) / np.maximum(f, 60) ** .75 * (f < 9000); x = np.fft.irfft(X, n); x /= x.std(); k = np.arange(n) / n; e = sum(np.clip(np.sin(TWO_PI * (round(n / SR / T_) * k + r.random())), 0, 1) ** 2 for T_ in (9.5, 13.2)); out.append(x * (.25 + .75 * e))
    return np.stack(out, 1)


# ---------------------------------------------------------------- mission cues
def tension():
    s = M('tension', 92, 4, 521, tail=5.)
    s.track('db', Line('bassbow', 521), lv=-23, stem='bed', rev=.25); s.track('trem', Strings(522, 5), lv=-25, stem='bed', rev=.45, eq=[('hs', 5000, .7, -2)]); s.track('drone', preset('warmpad', 523, filt=(320, 1.0, .1, .5)), lv=-26, stem='bed', rev=.3); s.track('harm', Line('violin', 524, noise=1.6, bright=-3), lv=-33, stem='bed', rev=.6, pan=-.4)
    s.track('mg', electric(525, .15, 5200), lv=-22.5, stem='pulse', pan=.28, fx=lambda x: amp(x, 1.8, 1, 0, 0, 'twin', 0, 3), rev=.14, dly=.16); s.track('pz', upright(526), lv=-21.5, stem='pulse', fx=UB, mono=True, eq=[('peak', 80, .8, 2), ('peak', 850, .8, 3)], rev=.1); s.track('tick', Kit(527), lv=-31, stem='pulse', rev=.22, pan=-.3)
    s.track('kit', Kit(528), lv=-21, stem='drums', rev=.22); s.track('low', Kit(529), lv=-23, stem='drums', rev=.4)
    s.track('tp', Line('harmon', 530), lv=-20, stem='lead', pan=-.12, rev=.45, dly=.18); s.track('pno', Piano(531), lv=-24, stem='lead', pan=.2, rev=.5, dly=.1)
    a = s.section('A', 8); s.harm(a, 'Dm | Dm | Eb/D | Eb/D | Dm | Dm | Bbmaj7/D | A7b9'); b = s.section('B', 8); s.harm(b, 'Gm9 | Gm9 | Ebmaj7 | Ebmaj7 | Bbmaj7 | Bbmaj7 | A7b9 | A7b9')
    s.play('db', a, 'D2:8 | D2:8 | D2:8 | D2:4 | C#2:4', .6, legato=1.02); s.play('db', b, 'G1:8 | Eb2:8 | Bb1:8 | A1:8', .65, legato=1.02); s.pad('trem', a, 16, 64, 4, .42, trem=True); s.pad('drone', a, 16, 50, 3, .5); s.play('harm', a, 'R:4 | A6:8 | R:4 | R:4 | A6:4 | Bb6:4 | A6:4 | R:4 | D7:8 | R:4 | R:4 | C#7:8', .35)
    for k in range(16):
        c = ch(s.at(a + k)); r = near(c.bass, 38); f = near(c.pcs[2], r + 7); up = {0: 1}.get(k % 4, 1); th = near(c.pcs[1], r + 3)
        pat = [r + 12, r + 12, r + 13, r + 12, f + 12, r + 12, th + 12, r + 13] if k % 2 == 0 else [r + 12, r + 12, th + 12, r + 12, r + 13, r + 12, f + 12, r + 11]
        for i, m in enumerate(pat): s.tr['mg']['inst'].note(s.t(k, i * .5) + s.h(3), m, .18, s.hv(.62 if i % 4 == 0 else .46), mute=.62); s.tr['mg']['inst'].note(s.t(k, i * .5 + .25) + s.h(3), pat[0], .1, s.hv(.26), mute=.85)
        s.play('pz', k, [(0, r, 1.4, ''), (1.5, r, .4, '-'), (2.5, f - 12 if f - 12 >= 28 else f, 1., '')], .7)
        s.beat('tick', k, {'cajita_stick': 'x...x...x...x...', 'clave': '......x.........' if k % 2 else '................', 'triangle_mute': '..o...o...o...o.'}, .25, 1, .7, human=2)
        s.beat('kit', k, {'cajon': 'x.....x...x.....' if k % 4 != 3 else 'x.....x.x.x..x..', 'cajon_slap': '....x.......x..o', 'cajon_tap': '..o..o.o..o..o.o', 'shaker': 'oooooooooooooooo', 'tumba': '..............x.' if k % 2 else '................'}, .25, 1, .9, human=4)
        s.hits('low', k, 'bombo', [0] if k % 2 == 0 else [0, 2.5], .6); 
        if k % 8 == 7: s.fillt('low', k, 'l.l.llll', .5, 0, .7); s.hits('low', k, 'cym_swell', [2], .5)
        if k % 8 == 0: s.hits('low', k, 'taiko', [0], .8)
    s.play('tp', a, 'R:2 A4:.5 Bb4v:1.5 | A4h:.5 F4:.5 G4:.5 D4v:2.5 | R:4 | R:2 G4:.5 Bb4h:.5 A4:1 | R:2 A4:.5 Bb4v:1.5 | A4h:.5 F4:.5 G4:.5 D5v:2.5 | D5:1 Bb4:.5 A4h:.5 F4v:2 | E4:1 G4:.5 Bb4h:.5 C#5v:2', .55); s.play('tp', b, 'Bb4:.5 A4h:.5 F4v:3 | R:2 D5:.5 Eb5v:1.5 | D5h:.5 Bb4:.5 C5:.5 G4v:2.5 | R:4 | R:2 D5:.5 F5v:1.5 | E5:.5 D5h:.5 C5:.5 A4v:2.5 | Bb4:.5 A4h:.5 G4:.5 E4:.5 C#5v:2 | Bb4:.5 A4h:1.5 E4v:2', .62)
    s.play('pno', a, 'D6:1 R:3 | R:4 | [Eb6 G6]:1 R:3 | R:4 | D6:1 R:3 | R:2 A5:.5 Bb5:.5 A5:1 | [D6 F6]:1 R:3 | R:2 E6:.5 F6:.5 C#6:1 | [G5 Bb5]:1 R:3 | R:4 | Eb6:1 R:3 | R:2 D6:.5 Eb6:.5 Bb5:1 | [D6 F6]:1 R:3 | R:4 | [C#6 E6]:1 R:3 | R:1 G6:.5 F6:.5 E6:.5 C#6:.5 Bb5:1', .4)
    return cue(s, 'Bajo el Acantilado', 'D minor', 'Tension / stealth / investigation. D pedal with Phrygian colour, muted-guitar ticking, half-time cajon and bombo, harmon trumpet motif.', -17, 'dark', dict(rev='hall', hp=150), (60 / 92 * .75, .35, 'pp'))


def chase():
    s = M('chase', 148, 4, 541, tail=4.)
    s.track('sp', Strings(541, 6), lv=-20.5, stem='bed', rev=.22); s.track('hi', Strings(542, 5), lv=-26, stem='bed', rev=.4); s.track('sub', MonoSynth('saw', 160, 1.6, .2, .12, 2.2, .03, sub=.6, seed=543), lv=-24, stem='bed', mono=True)
    s.track('bs', bass_e(544), lv=-19, stem='pulse', mono=True, comp=dict(thr=-22, ratio=3, att=.01, rel=.1), eq=[('peak', 90, .8, 2), ('peak', 1200, .8, 3)]); s.track('mg', electric(545, .12, 6500), lv=-22.5, stem='pulse', pan=.32, fx=lambda x: amp(x, 2.4, 0, 1, 2, 'twin', 2, 4), dly=.22, rev=.08, spr=.10)
    s.track('kit', Kit(546), lv=-17.5, stem='drums', rev=.10, comp=dict(thr=-18, ratio=2.5, att=.012, rel=.1)); s.track('perc', Kit(547), lv=-21, stem='drums', rev=.14)
    s.track('br', Line('trumpet', 548), lv=-20, stem='lead', rev=.25, pan=.12); s.track('tb', Line('trombone', 549), lv=-21.5, stem='lead', rev=.22, pan=-.2); s.track('wg', electric(550, .2, 6500), lv=-20.5, stem='lead', pan=-.25, fx=lambda x: amp(wah(x, .5 + .5 * np.sin(TWO_PI * 148 / 60 / 2 * np.arange(len(x)) / SR), 420, 2300, 3.2, .75), 3.2, 0, 2, 2, 'twin', 2, 4), spr=.16, dly=.10)
    a = s.section('A', 16); s.harm(a, 'Em | Em | Em | Em | C | C | D | D | Em | Em | Em | Em | F | F | B7 | B7'); b = s.section('B', 16); s.harm(b, 'Am | Am | Em | Em | F | F | B7 | B7 | C | C | D | D | Em | Em | B7 | B7')
    st = s.tr['sp']['inst']
    for k in range(32):
        c = ch(s.at(k)); r = near(c.root, 52); f = near(c.pcs[2], r + 7); th = near(c.pcs[1], r + 3); L = [r, r, f, r, th, r, f, r + 12] if k % 2 == 0 else [r, r, f, r, r + 12, f, th, r + 1 if c.minor else r - 1]
        for i, m in enumerate(L):
            st.note(s.t(k, i * .5) + s.h(4), m, .13, s.hv(.8 if i in (0, 3, 6) else .55), voice=0); st.note(s.t(k, i * .5) + s.h(4), m + 12, .13, s.hv(.7 if i in (0, 3, 6) else .5), voice=1)
            if i % 2 == 1: st.note(s.t(k, i * .5 + .25) + s.h(4), m, .09, s.hv(.4), voice=0)
        lo = near(c.root, 28); lo = lo if lo >= 24 else lo + 12
        for i in range(8): s.tr['sub']['inst'].note(s.t(k, i * .5), lo + 12, s.dur(k, 0, .36), .8 if i in (0, 3, 6) else .55)
    s.pad('hi', a, 32, 76, 3, .4, trem=True); s.riff('bs', a, 32, 'R - R . 8 . R . R - 5 . 8 . 7 b', .8, 28, 40, .25, .8)
    for k in range(32):
        c = ch(s.at(k)); r = near(c.root, 52); f = near(c.pcs[2], r + 7); L = [r, None, r, r, None, r, r + 12, None, r, r, None, r, f, None, r + 10 if c.minor else r + 11, None]
        for i, m in enumerate(L):
            if m: s.tr['mg']['inst'].note(s.t(k, i * .25) + s.h(3), m, .12, s.hv(.7 if i % 4 == 0 else .5), mute=.55)
        last = k % 8 == 7; s.beat('kit', k, {'kick': 'x..x..x.x..x..x.' if not last else 'x..x..x.x.......', 'snare_fat': '....X.......X...' if not last else '....X...........', 'ghost': '..,..,.,.,.,..,.' if not last else '................', 'hat': 'xoxoxoxoxoxoxoxo' if k % 16 < 8 else '................', 'ride': 'x.x.x.x.x.x.x.x.' if k % 16 >= 8 else '................'}, .25, 1, 1., human=3)
        if last: s.fillt('kit', k, 'sshhmmll', .25, 2., .95)
        if k % 8 == 0: s.hits('kit', k, 'crash', [0], .75)
        s.beat('perc', k, {'cajon_tap': 'oxooxooxoxooxoox', 'cajon': 'x.....x...x.....', 'conga_slap': '....x.......x..x', 'conga': '......x.......x.', 'tumba': '...x.......x....', 'bell': 'x.x.xx.x.xx.x.x.' if k % 16 >= 8 else '................', 'tamb': '..x...x...x...x.'}, .25, 1, .9, human=4)
        if k % 8 == 7: s.fillt('perc', k, 'tttrTTtT', .25, 2., .9)
    w1 = """B4^:.5 E5:.5 G5h:.5 F#5:.5 E5:.5 D5h:.5 B4:1 | R:.5 B4:.5 D5:.5 E5h:.5 D5:.5 B4:.5 A4:.5 G4h:.5 | B4^:.5 E5:.5 G5h:.5 A5:.5 B5:.5 A5h:.5 G5:.5 E5h:.5 | B4:1.5 D5h:.5 E5v:2 | G5^:.5 E5:.5 C5:.5 E5h:.5 G5:.5 A5h:.5 G5:.5 E5:.5 | C5:1 R:.5 C5:.5 E5:.5 G5h:.5 E5:1 | A5^:.5 F#5:.5 D5:.5 F#5h:.5 A5:.5 B5h:.5 A5:.5 F#5:.5 | D5:1.5 E5h:.5 F#5v:2"""
    s.play('wg', a, w1, .8); s.play('wg', a + 8, w1.rsplit('|', 4)[0] + """| F5^:.5 E5:.5 C5:.5 A4h:.5 C5:.5 F5:.5 A5h:.5 G5:.5 | F5:1 E5h:.5 C5:.5 A4:1 C5:1 | B4^:.5 D#5:.5 F#5h:.5 A5:.5 F#5:.5 D#5h:.5 B4:.5 A4:.5 | B4v:3 R:1""", .85)
    br = """E5^.:.5 R:1 E5^.:.5 R:.5 F5v:1.5 | E5h:.5 C5:.5 D5:.5 A4v:2.5 | B4^.:.5 R:1 B4^.:.5 R:.5 C5v:1.5 | B4h:.5 G4:.5 A4:.5 E4v:2.5 | A4^:.5 C5:.5 F5h:.5 A5:1 G5:.5 F5:.5 C5:.5 | F5:1.5 E5h:.5 C5v:2 | D#5^.:.5 R:.5 F#5^.:.5 R:.5 A5^.:.5 R:.5 F#5^.:.5 R:.5 | B5v:2.5 R:1.5 | G5^:1.5 E5:.5 C5:1 E5:1 | G5:.5 A5h:.5 G5:1 E5v:2 | A5^:1.5 F#5:.5 D5:1 F#5:1 | A5:.5 B5h:.5 A5:1 F#5v:2 | E5^.:.5 R:1 E5^.:.5 R:.5 G5v:1.5 | F#5h:.5 E5:.5 D5:.5 B4v:2.5 | D#5^:1 F#5:1 A5:1 B5:1 | A5:.5 F#5:.5 D#5:.5 F#5:.5 B4^v:2"""
    s.play('br', b, br, .85); s.play('tb', b, chordal(transpose(mel(br)[0], -12), lambda q: s.at(b + int(q // 4), q % 4)), .8); s.play('br', a + 7, 'R:2 A4^:.5 D5:.5 F#5^:1', .8); s.play('tb', a + 7, 'R:2 F#3^:.5 A3:.5 D4^:1', .8); s.play('br', a + 14, 'R:1 D#5^.:.5 R:.5 R:1 D#5^.:.5 R:.5 | F#5^v:3 R:1', .85); s.play('tb', a + 14, 'R:1 B3^.:.5 R:.5 R:1 B3^.:.5 R:.5 | D#4^v:3 R:1', .85)
    return cue(s, 'Via Expresa', 'E minor', 'Chase. Spiccato string ostinato and synth bass, electric-bass/muted-guitar drive, rock kit fused with cajon, congas and timbales, wah-guitar hook answered by brass.', -14.5, 'pop', dict(rev='chamber', hp=200), (60 / 148 * .75, .3, 'pp'), amt=.55)


def calm():
    s = M('calm', 84, 4, 561, tail=5.)
    s.track('pad', preset('warmpad', 561), lv=-24, stem='bed', rev=.4); s.track('air', preset('airpad', 562), lv=-30, stem='bed', rev=.5); s.track('str', Strings(563, 5), lv=-28, stem='bed', rev=.5)
    s.track('g', nylon(564, 1.), lv=-19.5, stem='pulse', pan=-.2, fx=NB, rev=.2, eq=[('hp', 80, .7), ('peak', 2600, .9, 2)]); s.track('vib', Mallet(565, kind='vibes'), lv=-26, stem='pulse', pan=.35, rev=.35, dly=.2)
    s.track('kit', Kit(566), lv=-26, stem='drums', rev=.2); s.track('bass', upright(567), lv=-20.5, stem='drums', fx=UB, mono=True, eq=[('peak', 80, .8, 2), ('peak', 850, .8, 3)], rev=.06)
    s.track('fl', Line('flute', 568), lv=-21, stem='lead', pan=.12, rev=.4, dly=.12); s.track('rh', TinePiano(569), lv=-25, stem='lead', pan=-.25, rev=.25, fx=lambda x: tremolo(x, 1.4, .25, .5))
    a = s.section('A', 16); s.harm(a, 'Fmaj9 | G69 | Em7 | Am9 | Fmaj9 | Dm9 | G9sus4 | Cmaj9 | Fmaj9 | G69 | Em7 | A7b13 | Dm9 | G9sus4 | Cmaj9 | Cmaj9')
    s.pad('pad', a, 16, 58, 4, .45); s.pad('air', a, 16, 70, 4, .35); s.pad('str', a + 8, 8, 64, 4, .35); s.arp('g', a, 16, 'p 3 2 1 P 2 3 1 p 2 1 3 P 1 2 3', .25, 0, .5, 1.6, human=7)
    s.play('vib', a, 'R:2 E6:1 B5:1 | R:4 | R:2 D6:1 G5:1 | R:4 | R:2 C6:1 E6:1 | R:4 | R:2 D6:1 C6:1 | R:2 B5:1 E6:1 | R:4 | R:2 A5:1 D6:1 | R:4 | R:2 F6:1 C#6:1 | R:4 | R:2 C6:1 A5:1 | R:2 B5:.5 D6:.5 E6:1 | R:4', .42)
    s.beat('kit', a, {'shaker': 'x.o.x.o.x.o.x.o.', 'cajon': 'x.........x.....', 'cajon_tap': '......o...o..o..', 'rim': '....o.......o...'}, .25, 16, .75, human=7); s.riff('bass', a, 16, 'R - - - - - 5 - 8 - - - 5 - . b', .58)
    s.play('fl', a, """R:2 E5:.5 F5v:1.5 | E5h:.5 D5:.5 B4v:3 | R:2 D5:.5 E5v:1.5 | D5h:.5 C5:.5 A4v:3 | R:1 C5:.5 E5h:.5 G5:1 A5:1 | F5:1.5 E5h:.5 C5v:2 | R:1 A4:.5 C5h:.5 D5:1 F5:1 | E5v:3 R:1 | R:2 E5:.5 F5v:1.5 | E5h:.5 D5:.5 B4v:3 | R:1 G5:1 B5h:1 D6:1 | C#6:1.5 A5h:.5 F5v:2 | E5:1 F5h:1 A5:1 C6:1 | B5:1.5 A5h:.5 F5v:2 | E5v:4 | R:4""", .5)
    s.play('rh', a, 'R:4 | R:2 G5:.5 B5:.5 D6:1 | R:4 | R:2 C6:.5 B5:.5 G5:1 | R:4 | R:2 A5:.5 F5:.5 E5:1 | R:4 | R:2 E5:.5 G5:.5 B5:1 | R:4 | R:2 A5:.5 B5:.5 E6:1 | R:4 | R:4 | R:4 | R:2 C6:.5 A5:.5 F5:1 | R:1 G5:.5 B5:.5 D6:1 E6:1 | R:4', .42)
    return cue(s, 'Malecon a las Seis', 'C major', 'Calm / exploration. Finger-picked nylon with ninth chords, warm pads, brushed shaker-cajon pulse, flute with the motif in the major.', -18, 'acoustic', dict(rev='hall', hp=170), (60 / 84 * .75, .35, 'pp'))


def sad():
    s = M('sad', 60, 4, 581, tail=6.)
    s.track('str', Strings(581, 5), lv=-22, stem='bed', rev=.5); s.track('air', preset('airpad', 582, nz=.008), lv=-32, stem='bed', rev=.5)
    s.track('pno', Piano(583), lv=-20, stem='pulse', rev=.35, pan=-.05, eq=[('hs', 4000, .7, -2)])
    s.track('low', Kit(584), lv=-30, stem='drums', rev=.4); s.track('bass', upright(585), lv=-22, stem='drums', fx=UB, mono=True, rev=.12, eq=[('peak', 80, .8, 2)]); s.track('hp', harp(586), lv=-25, stem='drums', pan=.35, rev=.4)
    s.track('vc', Line('cello', 587), lv=-19, stem='lead', pan=.1, rev=.42); s.track('vn', Line('violin', 588), lv=-24, stem='lead', pan=-.3, rev=.5)
    a = s.section('A', 16); s.harm(a, 'Dm9 | Bbmaj7 | Gm9 | A7b9 | Dm9 | Bbmaj7 | Em7b5 | A7b9 | Fmaj7 | Cadd9 | Gm9 | Dm9 | Bbmaj7 | Gm9 | A7sus4 | A7b9')
    s.pad('str', a, 16, 60, 4, .42); s.pad('air', a, 16, 70, 3, .3)
    for k in range(16):
        c = ch(s.at(k)); r = near(c.root, 40); v = voicing(c, 62, 4, None, True); L = [r, r + 7 if 6 not in c.iv or 7 in c.iv else r + 6, v[0], v[1], v[2], v[3], v[2], v[1]]
        for i, m in enumerate(L): s.tr['pno']['inst'].note(s.t(k, i * .5) + s.h(9), m, s.dur(k, 0, 2.2 if i < 2 else 1.4), s.hv(.40 if i else .46))
        s.play('bass', k, [(0, r - 12 if r - 12 >= 28 else r, 2.6, ''), (3, near(c.pcs[2], r - 6), .9, '-')], .55); s.hits('low', k, 'bombo', [0, .42] if k % 2 == 0 else [0], .42)
        if k % 4 == 3: [s.tr['hp']['inst'].note(s.t(k, 2 + i * .25) + s.h(5), m, 2., s.hv(.4)) for i, m in enumerate(sorted(z for z in range(60, 86) if z % 12 in c.pcs)[:8])]
    s.play('vc', a, """R:1 A3:.5 Bb3v:1.5 A3h:.5 F3:.5 | G3:.5 D3v:3.5 | R:1 D4:.5 F4v:1.5 E4h:.5 D4:.5 | C#4:1 Bb3h:1 A3v:2 | R:1 A3:.5 Bb3v:1.5 A3h:.5 C4:.5 | D4:1 F4h:1 A4v:2 | G4:1.5 F4h:.5 E4:1 Bb3:1 | A3v:3 R:1 | C4:1 A4v:2 G4h:1 | E4:1.5 D4h:.5 G3v:2 | Bb3:1 D4h:1 F4:1 A4h:1 | G4:.5 F4h:.5 E4:1 D4v:2 | F4:1 D4h:1 Bb3:1 A3h:1 | Bb3:1 D4:1 F4v:2 | E4:1 D4h:1 A3v:2 | C#4v:3 R:1""", .62, human=12)
    s.play('vn', a + 8, """R:2 E5:.5 F5v:1.5 | E5h:.5 C5:.5 D5v:3 | R:2 A5:.5 Bb5v:1.5 | A5h:.5 F5:.5 E5v:3 | R:2 D5:.5 F5v:1.5 | E5h:.5 D5:.5 Bb4v:3 | D5v:4 | C#5v:3 R:1""", .48, human=12)
    return cue(s, 'La Silla de Beto', 'D minor', 'Sad / memory. Piano broken chords, string bed, solo cello with the motif inverted into falling sixths, violin descant in the second half.', -19, 'acoustic', dict(rev='hall', hp=140))


def finale():
    s = M('finale', 126, 4, 601, tail=6.)
    s.track('ch', Choir(601, 'a', 5), lv=-23, stem='bed', rev=.5); s.track('str', Strings(602, 7), lv=-21, stem='bed', rev=.35); s.track('org', PipeOrgan(603), lv=-26, stem='bed', rev=.4)
    s.track('ost', Strings(604, 6), lv=-20, stem='pulse', rev=.2); s.track('bs', bass_e(605), lv=-19.5, stem='pulse', mono=True, comp=dict(thr=-22, ratio=3, att=.01, rel=.1)); s.track('sub', MonoSynth('saw', 140, 1.4, .15, .14, 2.4, .03, sub=.7, seed=606), lv=-24, stem='pulse', mono=True)
    s.track('kit', Kit(607), lv=-18, stem='drums', rev=.2); s.track('tk', Kit(608), lv=-19.5, stem='drums', rev=.4)
    s.track('tp', Line('trumpet', 609), lv=-20, stem='lead', pan=.12, rev=.35); s.track('tp2', Line('trumpet', 610, detune=4), lv=-22.5, stem='lead', pan=.3, rev=.35); s.track('tb', Line('trombone', 611), lv=-21, stem='lead', pan=-.25, rev=.35); s.track('hn', Line('horn', 613), lv=-22, stem='lead', pan=-.42, rev=.42); s.track('hn2', Line('horn', 614, detune=5), lv=-23.5, stem='lead', pan=-.55, rev=.42); s.track('eg', electric(612, .25, 6000), lv=-23, stem='lead', pan=-.1, fx=lambda x: amp(x, 9., 0, 2, 1, 'twin', 2, 6), rev=.25, dly=.18)
    a = s.section('A', 16); s.harm(a, 'Am | Am | F | F | Dm | Dm | E | E | Am | Am | F | F | Dm | E | Am | Am'); b = s.section('B', 16); s.harm(b, 'F | G | Am | Am | F | G | C | E7 | Dm | Am | Bb | F | E | E | Am | E7')
    s.pad('ch', a, 32, 64, 4, .55); s.pad('str', a, 32, 66, 5, .55); s.pad('org', a + 8, 24, 58, 4, .5); st = s.tr['ost']['inst']
    for k in range(32):
        c = ch(s.at(k)); r = near(c.root, 48); f = near(c.pcs[2], r + 7); th = near(c.pcs[1], r + 3); L = [r, f, r + 12, f, th + 12, f, r + 12, f, r, f, r + 12, f, th + 12, r + 12, f, th]
        for i, m in enumerate(L): st.note(s.t(k, i * .25) + s.h(3), m, .11, s.hv(.75 if i % 4 == 0 else .5), voice=0); (st.note(s.t(k, i * .25) + s.h(3), m + 12, .11, s.hv(.5), voice=1) if k >= 16 else None)
        lo = near(c.root, 28); lo = lo if lo >= 24 else lo + 12
        for i in (0, .75, 1.5, 2, 2.75, 3.5): s.tr['sub']['inst'].note(s.t(k, i), lo + 12, s.dur(k, 0, .45), .8)
        last = k % 8 == 7; s.beat('kit', k, {'kick': 'x.....x.x.....x.' if k < 16 else 'x..x..x.x..x..x.', 'snare_fat': '....X.......X...' if not last else '....X...........', 'cajon_tap': 'oxooxooxoxooxoox', 'cajon_slap': '...x..x....x..x.', 'hat_half': 'x...x...x...x...' if k >= 16 else '................'}, .25, 1, 1., human=3)
        s.beat('tk', k, {'taiko': 'X..x..x.X..x.x..' if k >= 8 else 'X.......x..x....', 'bombo': 'x.......x.......'}, .25, 1, .95, human=6)
        if last: s.fillt('kit', k, 'shsmhmll', .25, 2., .95); s.fillt('tk', k, 'llllllll', .25, 2., .7)
        if k % 8 == 0: s.hits('kit', k, 'crash', [0], .85)
    s.riff('bs', a, 32, 'R - - R . R - . R - - R . 5 8 b', .82, 28, 40)
    m1 = """E5^:1 F5v:3 | E5h:1 C5:1 D5:1 A4:1 | A4^:1 C5v:3 | B4h:1 G4:1 A4:1 F4:1 | F5^:1 A5v:3 | G5h:1 F5:1 E5:1 D5:1 | G#4^:1 B4:1 E5v:2 | D5:1 B4:1 G#4v:2 | E5^:1 F5v:3 | E5h:1 C5:1 G5:1 A5:1 | C6^v:3 B5h:1 | A5:1 G5:1 F5:1 C5:1 | F5^:1 A5h:1 D6v:2 | B5:1 G#5:1 E5:1 G#5:1 | A5^v:4 | R:4"""
    m2 = """A5^:2 C6:1 A5h:1 | B5:2 D6:1 B5h:1 | C6^v:3 B5h:1 | A5:1 E5:1 A5:1 B5:1 | C6^:2 A5:1 C6h:1 | D6:2 B5:1 D6h:1 | E6^v:3 D6h:1 | B5:1 G#5:1 E5:2 | F5^:1 A5:1 D6v:2 | C6:1 A5h:1 E5v:2 | D6^:1 F6v:2 D6h:1 | C6:1 A5:1 F5:2 | E5^:1 F5v:3 | E5h:1 D5:1 B4:1 G#4:1 | A4^:2 C5:1 E5:1 | G#5^v:3 R:1"""
    m3 = "A4v:4 | B4v:4 | C5:2 B4h:1 A4h:1 | E4v:4 | A4:2 C5v:2 | B4:2 G4v:2 | G4:1 C5h:1 E5v:2 | D5:2 B4h:2 | A4:2 F4v:2 | E4:2 A4v:2 | Bb4:1 D5v:3 | C5:2 A4h:2 | B4^:2 G#4h:2 | E4:2 G#4h:2 | A4^v:4 | B4v:3 R:1"; s.play('hn', b, m3, .8, human=10); s.play('hn2', b, transpose(chordal(mel(m3)[0], lambda q: s.at(b + int(q // 4), q % 4)), 0), .72, human=12)
    s.play('hn', a + 8, transpose(mel('| '.join(m1.split('|')[8:]))[0], -12), .74, human=10)
    s.play('tp', a, m1, .82); s.play('tb', a, transpose(mel(m1)[0], -12), .78); s.play('tp', b, m2, .9); s.play('tp2', b, chordal(mel(m2)[0], lambda q: s.at(b + int(q // 4), q % 4)), .8); s.play('tb', b, transpose(chordal(mel(m2)[0], lambda q: s.at(b + int(q // 4), q % 4), True, 5), -12), .8); s.play('eg', b, transpose(mel(m2)[0], -12), .8, legato=1.0)
    return cue(s, 'La Noche de la Garua', 'A minor', 'Finale. Motif in augmentation for trumpets, trombone and horns, sixteenth string ostinato, choir and organ, taiko-bombo-cajon battery; second half climbs through the Neapolitan.', -14.5, 'pop', dict(rev='hall', hp=170), (60 / 126 * .75, .3, 'pp'), amt=.55)


def race():
    s = M('race', 128, 4, 621, tail=3.)
    s.track('pad', preset('super', 621, filt=(1500, 1.2, .05, .5)), lv=-26, stem='bed', rev=.25); s.track('sub', MonoSynth('saw', 180, 2.2, .3, .16, 2.4, .04, sub=.5, seed=622), lv=-19.5, stem='bed', mono=True)
    s.track('pl', preset('pluck', 623), lv=-23, stem='pulse', pan=.25, dly=.25, rev=.1); s.track('mg', electric(624, .12, 6500), lv=-23, stem='pulse', pan=-.3, fx=lambda x: amp(x, 2.4, 0, 1, 2, 'twin', 2, 4), spr=.12)
    s.track('kit', Kit(625), lv=-16.5, stem='drums', comp=dict(thr=-16, ratio=2.5, att=.01, rel=.1)); s.track('perc', Kit(626), lv=-21, stem='drums', rev=.08)
    s.track('eg', electric(627, .2, 6500), lv=-19.5, stem='lead', pan=.05, fx=lambda x: amp(x, 3.0, 0, 2, 2, 'twin', 2, 4), spr=.2, dly=.14); s.track('org', ComboOrgan(628), lv=-24, stem='lead', pan=-.3, spr=.1)
    a = s.section('A', 16); s.harm(a, 'Am | Am | G | G | F | F | E | E', 2); b = s.section('B', 16); s.harm(b, 'Dm | Dm | Am | Am | F | G | Am | E', 2)
    s.pad('pad', a, 32, 64, 4, .5)
    for k in range(32):
        c = ch(s.at(k)); r = near(c.root, 33); r = r if r >= 28 else r + 12; [s.tr['sub']['inst'].note(s.t(k, q), r + (12 if o else 0), s.dur(k, 0, .3), .85) for q, o in ((.5, 0), (1.5, 0), (2.5, 0), (3.25, 1), (3.5, 0))]
        v = voicing(c, 69, 4); [s.tr['pl']['inst'].note(s.t(k, i * .25), v[z], .1, s.hv(.7 if i % 4 == 2 else .5)) for i, z in enumerate([0, 2, 1, 3, 2, 0, 3, 1, 0, 2, 1, 3, 2, 3, 1, 2])]
        last = k % 8 == 7; s.beat('kit', k, {'k909': 'x...x...x...x...', 'claps': '....x.......x...', 'eho': '..x...x...x...x.', 'eh': 'o.oxo.oxo.oxo.ox'}, .25, 1, 1., human=1.5)
        s.beat('perc', k, {'guiro_long': 'x...x...x...x...', 'guiro_down': '..o...o...o...o.', 'guiro_up': '...o...o...o...o', 'conga': '......x.......xx', 'conga_slap': '....x.......x...', 'bell': 'x...x.x.x...x.x.' if k >= 16 else '................'}, .25, 1, .85, human=4)
        if last: s.fillt('perc', k, 'ttrTttTT', .25, 2., .95)
        if k % 8 == 0: s.hits('kit', k, 'crash', [0], .6)
    s.strum_grid('mg', a, 32, '..x.D...x...D.x.', .25, 5, .6, .12)
    m1 = """A4^:.5 C5h:.5 E5:.5 A5:.5 G5h:.5 E5:.5 C5:.5 E5h:.5 | D5:.5 C5h:.5 A4:1 R:.5 E4:.5 A4:.5 C5:.5 | B4^:.5 D5h:.5 G5:.5 B5:.5 A5h:.5 G5:.5 D5:.5 G5h:.5 | F5:.5 D5h:.5 B4:1 R:.5 G4:.5 B4:.5 D5:.5 | C5^:.5 F5h:.5 A5:.5 C6:.5 B5h:.5 A5:.5 F5:.5 A5h:.5 | G5:.5 F5h:.5 C5:1 R:.5 A4:.5 C5:.5 F5:.5 | E5^:.5 F5h:.5 E5:.5 D5:.5 B4:.5 D5h:.5 B4:.5 G#4:.5 | E4:1 G#4:.5 B4:.5 E5v:2"""
    s.play('eg', a, m1, .8); s.play('eg', a + 8, m1, .85); s.play('org', a + 8, diatonic(mel(m1)[0], scale('A', 'harm'), 2), .6)
    m2 = """[D5 F5]^:.75 [D5 F5]:.75 [F5 A5]:.5 [E5 G5]:1 [D5 F5]:1 | [A4 D5]:1.5 [D5 F5]:.5 [F5 A5]:2 | [C5 E5]^:.75 [C5 E5]:.75 [E5 A5]:.5 [D5 G5]:1 [C5 E5]:1 | [A4 C5]:1.5 [C5 E5]:.5 [E5 A5]:2 | [A4 C5]^:.75 [C5 F5]:.75 [F5 A5]:.5 [A5 C6]:2 | [B4 D5]^:.75 [D5 G5]:.75 [G5 B5]:.5 [B5 D6]:2 | [C6 E6]:1 [A5 C6]:.5 [G5 B5]:.5 [E5 A5]:2 | [G#4 B4]^:.5 [B4 E5]:.5 [E5 G#5]:.5 [G#5 B5]:.5 [E5 G#5]:2"""
    s.play('org', b, m2, .75); s.play('org', b + 8, m2, .8); s.play('eg', b + 8, improv(s, b + 8, 8, scale('A', 'harm'), 64, 84, 5, [[.5] * 4, [.25] * 4, [.5, .25, .25], [1.]], .1, .5), .8)
    return cue(s, 'Pique en la Costa Verde', 'A minor', 'Races and stunts. Electronic cumbia: four-on-the-floor with guiro, congas and bell, off-beat synth bass, surf guitar and combo organ in thirds.', -14, 'club', dict(rev='plate', hp=250), (60 / 128 * .75, .32, 'pp'), amt=.55)


def night():
    s = M('night', 72, 4, 641, tail=6., swing=.2, swing_unit=.5)
    s.track('pad', preset('airpad', 641), lv=-25, stem='bed', rev=.5); s.track('low', preset('warmpad', 642, filt=(300, .8, .05, .5)), lv=-26, stem='bed', rev=.3); s.track('gl', preset('glass', 643), lv=-31, stem='bed', rev=.6, dly=.3)
    s.track('rh', TinePiano(644), lv=-21, stem='pulse', fx=lambda x: tremolo(chorus(x, .6, 2, 11, .25), 1.1, .3, .5), rev=.22, dly=.12)
    s.track('kit', Kit(645), lv=-24, stem='drums', rev=.2); s.track('bass', upright(646), lv=-20.5, stem='drums', fx=UB, mono=True, eq=[('peak', 80, .8, 2), ('peak', 850, .8, 3)], rev=.06)
    s.track('tp', Line('harmon', 647), lv=-21, stem='lead', rev=.5, dly=.2)
    a = s.section('A', 16); s.harm(a, 'Am9 | Am9 | Fmaj9 | Fmaj9 | Dm9 | Dm9 | E7#9 | E7b9 | Am9 | Am9 | Cmaj9 | B7b13 | Fmaj9 | Dm9 | Bm7b5 | E7b9')
    s.pad('pad', a, 16, 66, 4, .4); s.pad('low', a, 16, 48, 3, .45); s.play('gl', a, 'R:3 B5:1 | R:4 | R:3 E6:1 | R:2 C6:2 | R:4 | R:3 A5:1 | R:4 | R:2 G#5:2 | R:3 E6:1 | R:4 | R:3 D6:1 | R:4 | R:2 C6:2 | R:4 | R:3 F6:1 | R:2 B5:2', .4)
    s.comp('rh', a, 16, ['X-----..', '..x..X--', 'X----...', '...x....'], .5, 60, 4, .42, dur=1.4); s.riff('bass', a, 16, 'R - - . 5 - . b', .55, step=.5); s.beat('kit', a, {'brush': '..x...x.', 'swirl_long': 'o...o...', 'kick_jazz': 'x....o..', 'hat_pedal': '..x...x.'}, .5, 16, .7, human=8)
    s.play('tp', a, """R:4 | R:2 E5:.5 F5v:1.5 | E5h:.5 C5:.5 D5:.5 A4v:2.5 | R:4 | R:2 A4:.5 C5v:1.5 | B4h:.5 A4:.5 F4v:3 | R:1 G4:1 G#4v:2 | R:4 | R:2 E5:.5 G5v:1.5 | F#5h:.5 E5:.5 C5v:3 | R:2 B4:.5 D5v:1.5 | D#5:1 B4h:.5 G4:.5 A4v:2 | C5:1.5 B4h:.5 G4v:2 | A4:1 F4h:1 E4v:2 | D4:1 F4h:1 A4:1 D5:1 | G#4v:3 R:1""", .5, human=12)
    return cue(s, 'Tres de la Manana', 'A minor', 'Night exploration. Tine piano in minor ninths, brushes, upright and distant harmon trumpet with long rests.', -19, 'dark', dict(rev='hall', hp=170), (60 / 72 * .75, .4, 'pp'))


# ---------------------------------------------------------------- shop muzak
def muzak1():
    s = M('muzak1', 116, 4, 661, tail=3.); s.track('vib', Mallet(661, kind='vibes'), lv=-19, pan=.15, rev=.2); s.track('rh', TinePiano(662), lv=-22.5, pan=-.3, rev=.12); s.track('g', nylon(663, .9), lv=-22, pan=.35, fx=NB, rev=.1); s.track('bass', upright(664), lv=-20.5, fx=UB, mono=True, eq=[('peak', 850, .8, 3)]); s.track('kit', Kit(665), lv=-24.5, rev=.12); s.track('fl', Line('flute', 666), lv=-21, pan=-.1, rev=.22); s.track('str', Strings(667, 5), lv=-28, rev=.3)
    a = s.section('A', 16); s.harm(a, 'Fmaj7 | Gm7 C9:2 | Am7 | D7b9 | Gm7 | C13 | Fmaj7 | Gm7 C7b9 | Fmaj7 | Gm7 C9:2 | Am7 | D7b9 | Gm7 | C13 | F69 | F69'.replace(' C9:2', ':2 C9:2')); b = s.section('B', 8); s.harm(b, 'Bbmaj7 | Eb9 | Fmaj7 | D7b13 | Gm9 | C13 | Am7 D7b9 | Gm7 C7b9'); c = s.section('A2', 8); s.harm(c, 'Fmaj7 | Gm7 C9 | Am7 | D7b9 | Gm7 | C13 | F69 | Gm7 C7b9')
    s.beat('kit', 0, {'kick_jazz': 'x..xx..xx..xx..x', 'rim': 'x..x..x...x..x..', 'hat': 'o.o.o.o.o.o.o.o.', 'shaker': 'x.o.x.o.x.o.x.o.'}, .25, 32, .85, human=3); s.riff('bass', 0, 32, 'R - - 5 5 - - R', .6, step=.5); s.comp('rh', 0, 32, ['x..x..x.', '..x..x..'], .5, 62, 4, .42, dur=.35); s.strum_grid('g', 0, 32, '..d..d..d...d...', .25, 5, .5, .15)
    m = """C5:.75 A4:.75 C5:.5 E5v:2 | D5:.75 Bb4:.75 D5:.5 F5:1 E5:1 | G5:.75 E5:.75 C5:.5 B4:1 C5:1 | F#5:1.5 Eb5h:.5 C5v:2 | Bb4:.75 D5:.75 F5:.5 A5:1 F5:1 | E5:.75 D5:.75 Bb4:.5 A4v:2 | C5:1 E5:1 G5:1 A5:1 | F5:1 D5:1 Db5:1 E5:1"""; s.play('vib', a, m, .62); s.play('vib', a + 8, mel(m.rsplit('|', 2)[0] + '| F5v:3 R:1 | R:4')[0], .62); s.play('fl', b, 'D5:1 F5h:1 A5v:2 | G5:1.5 F5h:.5 Db5v:2 | C5:1 E5h:1 A5v:2 | Bb5:1.5 A5h:.5 F#5v:2 | A5:1 G5h:1 F5:1 D5:1 | E5:1 A5h:1 D6v:2 | C6:1 G5:1 F#5:1 Eb5:1 | D5:1 F5:1 E5:1 Db5:1', .6); s.pad('str', b, 8, 64, 4, .4); s.play('vib', c, m, .6); s.play('fl', c, diatonic(mel(m)[0], scale('F', 'major'), 2), .42)
    return one_loop(s, 'Pasillo Siete', 'Sexteto Climatizado', 'F major', 'Supermarket bossa: vibraphone and flute, deliberately pleasant and slightly too cheerful.', 'muzak', -18, 'acoustic')


def muzak2():
    s = M('muzak2', 104, 4, 681, tail=3.); s.track('ep', FM(681), lv=-20, pan=-.15, fx=lambda x: chorus(x, .8, 2.5, 12, .4), rev=.18); s.track('bell', preset('bell', 682), lv=-25, pan=.3, dly=.2, rev=.2); s.track('pad', preset('juno', 683), lv=-25, rev=.2); s.track('bass', MonoSynth('square', 260, 1.8, .15, .2, 1.4, .04, sub=.5, seed=684), lv=-20.5, mono=True); s.track('kit', Kit(685), lv=-23, rev=.1); s.track('sx', Line('alto', 686), lv=-21, pan=.1, rev=.28, dly=.12)
    a = s.section('A', 8); s.harm(a, 'Dmaj9 | Bm9 | Gmaj9 | A9sus4 | Dmaj9 | F#m7 | Gmaj9 | A9sus4'); b = s.section('B', 8); s.harm(b, 'Gmaj9 | F#m7 | Em9 | A13 | Gmaj9 | F#m7 B7b9 | Em9 | A9sus4'); c = s.section('A2', 8); s.harm(c, 'Dmaj9 | Bm9 | Gmaj9 | A9sus4 | Dmaj9 | F#m7 | Gmaj9 | A9sus4')
    s.beat('kit', 0, {'k808': 'x.....x.x.......', 'erim': '....x.......x...', 'eh': 'x.o.x.o.x.o.x.o.', 'eshk': '..o...o...o...o.'}, .25, 24, .75, human=1.5); s.riff('bass', 0, 24, 'R - - . . . R - 5 - - . 8 - . .', .7); s.comp('ep', 0, 24, ['X-----x.', '..X---x.'], .5, 62, 4, .5, dur=.4); s.pad('pad', 0, 24, 60, 4, .4)
    s.play('bell', a, 'A5:.5 F#5:.5 E5:.5 C#5:.5 D5:2 | R:4 | B5:.5 A5:.5 F#5:.5 D5:.5 E5:2 | R:4 | A5:.5 F#5:.5 E5:.5 C#5:.5 A5:2 | R:4 | B5:.5 A5:.5 F#5:.5 D5:.5 G5:2 | R:4', .5); s.play('sx', b, 'B4:1 D5h:1 F#5v:2 | E5:1.5 C#5h:.5 A4v:2 | G4:1 B4h:1 F#5:1 E5:1 | C#5:1.5 B4h:.5 F#4v:2 | B4:1 D5h:1 A5v:2 | G5:.5 F#5h:.5 E5:1 D#5:1 C5:1 | B4:1 D5:1 G5:1 F#5:1 | E5v:4', .58); s.play('sx', c, 'R:2 F#5:.5 A5h:1.5 | F#5:.5 E5h:.5 C#5v:3 | R:2 D5:.5 F#5h:1.5 | E5:.5 D5h:.5 B4v:3 | R:2 F#5:.5 A5h:1.5 | G#5:.5 E5h:.5 C#5v:3 | R:2 B4:.5 D5h:1.5 | E5v:4', .55); s.play('bell', c, 'A5:.5 F#5:.5 E5:.5 C#5:.5 D5:2 | R:4 | B5:.5 A5:.5 F#5:.5 D5:.5 E5:2 | R:4 | A5:.5 F#5:.5 E5:.5 C#5:.5 A5:2 | R:4 | B5:.5 A5:.5 F#5:.5 D5:.5 G5:2 | R:4', .42)
    return one_loop(s, 'Oferta Dos por Uno', 'Teclados Miramar', 'D major', 'Mall muzak: FM electric piano, soft drum machine, alto sax with too much chorus.', 'muzak', -18, 'pop', dict(rev='plate', hp=250), (60 / 104 * .75, .3, 'pp'), amt=.45)


# ---------------------------------------------------------------- church organ
def organ1():
    s = M('organ1', 66, 4, 701, tail=7., tempo=[(0, 66), (18, 66), (20, 58), (22, 50)]); s.track('o', PipeOrgan(701), lv=-19); s.track('p', PipeOrgan(702), lv=-22)
    S = 'A4:1 D5:1 C#5:1 D5:1 | E5:1 F5:1 E5:2 | F5:1 G5:1 F5:1 E5:1 | D5:1 C5:1 Bb4:2 | A4:1 C5:1 F5:1 E5:1 | D5:.5 E5:.5 F5:1 G5:2 | A5:1 G5:1 F5:1 E5:1 | D5:1 C#5:1 D5:2 | F5:1 E5:1 D5:1 C5:1 | Bb4:1 A4:1 G4:2 | G5:1 F5:1 E5:1 D5:1 | C#5:1 B4:1 A4:2 | A4:1 Bb4:1 C5:1 D5:1 | E5:1 F5:1 G5:2 | F5:.5 E5:.5 D5:1 D5:1 C#5:1 | D5:4'
    A = 'F4:1 F4:1 G4:1 A4:1 | A4:1 A4:.5 B4:.5 C#5:2 | D5:1 Bb4:1 A4:1 C5:1 | A4:1 A4:1 G4:2 | F4:1 G4:1 A4:1 C5:1 | A4:1 A4:.5 B4:.5 C5:2 | C5:1 C5:1 A4:1 Bb4:1 | A4:1 A4:1 F4:2 | A4:1 A4:1 G4:.5 F4:.5 F4:1 | F4:1 F4:1 E4:2 | Bb4:1 A4:1 A4:1 G#4:1 | A4:1 G#4:1 E4:2 | F4:1 G4:1 G4:.5 A4:.5 A4:1 | G4:.5 A4:.5 B4:1 C5:2 | A4:1 Bb4:1 A4:1.5 G4:.5 | F#4:4'
    Tn = 'D4:1 A3:1 E4:1 F4:1 | E4:1 D4:1 A4:2 | A4:1 D4:1 D4:1 G4:1 | F4:1 F4:1 D4:2 | C4:1 E4:1 F4:1 G4:1 | F4:1 D4:1 E4:2 | F4:1 E4:1 D4:1 G4:1 | F4:.5 D4:.5 E4:1 A3:2 | D4:1 C#4:1 D4:1 A3:1 | D4:1 C4:1 C4:2 | D4:1 D4:1 E4:1 E4:1 | E4:1 E4:.5 D4:.5 C#4:2 | D4:1 D4:1 C4:1 F4:1 | E4:1 D4:1 E4:2 | D4:1 G4:.5 F4:.5 E4:1.5 E4:.5 | A3:4'
    B = 'D3:1 D3:1 A2:1 D3:1 | C#3:1 D3:1 A2:2 | D3:1 G2:1 D3:1 C3:1 | D3:1 F2:1 G2:2 | F2:1 C3:1 D3:1 E3:1 | F3:1 D3:1 C3:2 | F2:1 C3:1 D3:1 G2:1 | A2:1 A2:1 D3:2 | D3:1 A2:1 Bb2:1 F2:1 | Bb2:1 F2:1 C3:2 | G2:1 D3:1 C#3:1 B2:1 | A2:1 E2:1 A2:2 | D3:1 G2:1 E3:1 D3:1 | C3:1 B2:1 C3:2 | D3:1 G2:1 A2:2 | D2:4'
    a = s.section('chorale', 16); s.harm(a, 'Dm |' * 16)
    for t in (S, A, Tn): s.play('o', a, t, .7, legato=1.0, human=3, stops='principal')
    s.play('p', a, B, .7, legato=1.0, human=3, stops='pedal'); r = s.section('repeat', 6); s.harm(r, 'Dm |' * 6)
    cut = lambda t, k0, k1: [(b - k0 * 4, m, d, o) for b, m, d, o in mel(t)[0] if k0 * 4 <= b < k1 * 4]
    for t in (S, A, Tn): s.play('o', r, cut(t, 0, 4), .75, legato=1.0, human=3, stops='plenum'); s.play('o', r + 4, cut(t, 14, 16), .75, legato=1.0, human=3, stops='plenum')
    s.play('p', r, cut(B, 0, 4), .75, legato=1.0, human=3, stops='pedal'); s.play('p', r + 4, cut(B, 14, 16), .75, legato=1.0, human=3, stops='pedal')
    x = s.render(); x = x + reverb(hp(x, 60, 1), make_ir('church', 3), .55); return dict(audio=trim_tail(master(x, -18, 1., 0, 0, curve=None), -62, 1.5), title='Coral de la Bruma', artist='Organo parroquial', station='church', bpm=66, key='D minor', form=s.mark, note='Original four-part chorale in common-practice voice leading, first on principals, opening returned on full plenum; Picardy cadence.')


def organ2():
    s = M('organ2', 84, 3, 721, tail=7., tempo=[(0, 84), (28, 84), (32, 62)]); s.track('o', PipeOrgan(721), lv=-19.5); s.track('p', PipeOrgan(722), lv=-23)
    a = s.section('A', 16); H = 'F | C/E | Dm | Bb | F/A | Bb | Csus4 | C | F | C/E | Dm | Am | Bb | F/A | Gm7 C7:1 | F'.replace('Gm7 C7:1', 'Gm7:2 C7:1'); s.harm(a, H); b = s.section('B', 8); s.harm(b, 'Dm | A7 | Dm | G7 | C | C7 | F Bb:1 | C'.replace('F Bb:1', 'F:2 Bb:1')); c = s.section('A2', 8); s.harm(c, 'F | C/E | Dm | Am | Bb | F/A | Gm7:2 C7:1 | F')
    for k in range(32):                                                                                                                                    # flowing quavers, alto/tenor line under a slow melody
        prev = getattr(s, '_o', None); q = s.at(k); v = voicing(q, 58, 3, prev); s._o = v
        for i, z in enumerate((0, 1, 2, 1, 2, 1)): s.tr['o']['inst'].note(s.t(k, i * .5) + s.h(3), v[z], s.dur(k, 0, .52), .6, stops='flute')
        for q0, qq, cc, d in s.cells(k, 1): s.tr['p']['inst'].note(s.t(k, qq) + s.h(3), near(ch(cc).bass, 38), s.dur(k, 0, d * 1.0), .65, stops='pedal')
    m = """A4:1.5 Bb4:.5 C5:1 | G4:2 C5:1 | F5:1.5 E5:.5 D5:1 | D5:2 F5:1 | C5:1.5 Bb4:.5 A4:1 | Bb4:1 D5:1 F5:1 | G5:2 F5:1 | E5:3 | A5:1.5 G5:.5 F5:1 | E5:2 G5:1 | F5:1.5 E5:.5 D5:1 | C5:2 E5:1 | D5:1 F5:1 Bb5:1 | A5:1.5 G5:.5 F5:1 | G5:1 A5:.5 G5:.5 E5:1 | F5:3"""
    s.play('o', a, m, .72, legato=1.0, human=3, stops='principal'); s.play('o', b, 'F5:1 E5:1 D5:1 | C#5:1 E5:1 G5:1 | F5:1.5 E5:.5 D5:1 | B4:1 D5:1 F5:1 | E5:1 G5:1 C6:1 | Bb5:1.5 A5:.5 G5:1 | A5:1 G5:.5 F5:.5 D5:1 | E5:3', .72, legato=1.0, human=3, stops='principal'); s.play('o', c, mel(m)[0][0:0] + [(z - 24, mm, d, o) for z, mm, d, o in mel(m)[0] if z >= 24], .75, legato=1.0, human=3, stops='principal')
    x = s.render(); x = x + reverb(hp(x, 60, 1), make_ir('church', 4), .5); return dict(audio=trim_tail(master(x, -18, 1., 0, 0, curve=None), -62, 1.5), title='Pastoral de los Faroles', artist='Organo parroquial', station='church', bpm=84, bpb=3, key='F major', form=s.mark, note='Quiet pastorale in 3/4: principal melody over flute quavers, slow pedal.')


# ---------------------------------------------------------------- busker
def busk(name, title, bpm, bpb, seed, key, note, fn, style='classical', tail=4., tempo=None):
    s = M(name, bpm, bpb, seed, tail=tail, tempo=tempo); inst = nylon(seed, 1.1); s.track('g', inst, lv=-18, fx=lambda x: conv(x, body_ir('classical'))[:len(x)], eq=[('hp', 75, .7), ('peak', 2600, .9, 3)], rev=.10); fn(s); x = s.render(dict(rev='street', hp=200)); return dict(audio=trim_tail(master(x, -16, 1.05, 0, 2., curve='acoustic', amt=.45)), title=title, artist='Musico del parque', station='busker', bpm=bpm, bpb=bpb, key=key, form=s.mark, note=note)


def busker1():
    def fn(s):
        A = 'Em | Em | Am | Am | B7 | B7 | Em | Em | Em | E7 | Am | Am | Em | B7 | Em | B7'; B = 'G | D7 | G | B7 | C | G | F#m7b5 | B7'
        m = """B4:.5 E5h:.5 G5:1 F#5:.5 E5h:.5 | B4v:3 | C5:.5 E5h:.5 A5:1 G5:.5 E5h:.5 | C5v:3 | D#5:.5 F#5h:.5 A5:1 G5:.5 F#5h:.5 | D#5:1 B4v:2 | E5:.5 F#5h:.5 G5:1 B4:1 | E5v:3 | B4:.5 E5h:.5 G5:1 F#5:.5 E5h:.5 | G#5:1 F5:.5 E5h:.5 D5:1 | C5:.5 E5h:.5 A5:1 B5:.5 C6h:.5 | A5v:3 | G5:.5 F#5h:.5 E5:1 B4:1 | A4:.5 C5h:.5 D#5:1 F#5:1 | E5v:3 | R:3"""; mb = """D5:1 B5:1 A5:.5 G5h:.5 | F#5:1 A5:1 C6:1 | B5:1.5 A5h:.5 G5:1 | F#5:.5 A5:.5 D#5:1 B4:1 | E5:1 G5:1 C6:1 | B5:1 G5:1 D5:1 | C5:.5 E5h:.5 A5:1 G5:1 | F#5:1 D#5:1 B4:1"""
        def low(b, n, v=.5):
            for k in range(n):
                c = s.at(b + k); fr = frets(c, 0); ix = [j for j, f in enumerate(fr) if f is not None]; g = s.tr['g']['inst']; g.note(s.t(b + k, 0) + s.h(7), T.STD[ix[0]] + fr[ix[0]], s.dur(b + k, 0, 2.8), s.hv(v * 1.2), string=ix[0])
                for q in (1, 2): [g.note(s.t(b + k, q) + s.h(6) + z * .006, T.STD[j] + fr[j], s.dur(b + k, 0, .8), s.hv(v * .75), string=j) for z, j in enumerate([j for j in ix[1:] if j in (2, 3)])]
        for nm, h, t, v in (('A', A, m, .72), ('A2', A, m, .78), ('B', B + ' | ' + B, mb + ' | ' + mb, .8), ('A3', A, m, .72)): n = len([z for z in h.split('|') if z.strip()]); b = s.section(nm, n); s.harm(b, h); low(b, n); s.play('g', b, t, v, human=8, legato=1.1)
        e = s.section('fin', 2); s.harm(e, 'Em | Em'); s.play('g', e, 'E2~:.33 B2~:.33 E3~:.34 G3~:.33 B3~:.33 E4~:.34 G4~:.5 B4~:3', .6)
    return busk('busker1', 'Vals del Ovalo', 138, 3, 741, 'E minor', 'Solo nylon criollo waltz: bass-chord-chord with melody on top.', fn)


def busker2():
    def fn(s):
        H = 'Dm | Dm | Gm | Gm | A7 | A7 | Dm | Dm | Dm | D7 | Gm | Gm | Dm | A7 | Dm | A7'; B = 'F | C7 | F | F | Gm | Dm | E7 | A7 | F | C7 | F | D7 | Gm | Dm | A7 | Dm'
        m = [69, 69, 70, 74, 73, 76, 74, 69, 74, 78, 79, 82, 81, 79, 77, 76]; mb = [81, 82, 84, 81, 82, 81, 80, 79, 81, 82, 84, 78, 82, 81, 76, 74]
        def trem(b, n, L, v=.62):
            g = s.tr['g']['inst']
            for k in range(n):
                c = s.at(b + k); fr = frets(c, 0); ix = [j for j, f in enumerate(fr) if f is not None]; bs = [ix[0], ix[1], ix[2], ix[1]]
                for q in range(4): j = bs[q]; g.note(s.t(b + k, q) + s.h(5), T.STD[j] + fr[j], s.dur(b + k, 0, 1.6), s.hv(v * 1.0), string=j)
                nx = L[k]; tg = L[k + 1] if k + 1 < len(L) else L[k]
                for q in range(4):
                    mm = nx if q < 3 else (nx + (1 if tg > nx else -1 if tg < nx else 0) * (1 if (nx + (1 if tg > nx else -1)) % 12 in scale('D', 'harm') else 2) if tg != nx else nx)
                    for z in (1, 2, 3): g.note(s.t(b + k, q + z * .25) + s.h(3), mm, s.dur(b + k, 0, .27), s.hv(v * (.62 + .1 * (z == 1))), string=5)
        a = s.section('A', 16); s.harm(a, H); trem(a, 16, m); b = s.section('B', 16); s.harm(b, B); trem(b, 16, mb, .68); c = s.section('A2', 16); s.harm(c, H.rsplit('|', 1)[0] + '| Dm'); trem(c, 16, m, .6); e = s.section('fin', 2); s.harm(e, 'Dm | Dm'); s.play('g', e, 'D3~:.3 A3~:.3 D4~:.3 F4~:.3 A4~:.4 D5~:5', .55)
    return busk('busker2', 'Tremolo de la Bajada', 84, 4, 761, 'D minor', 'Tremolo study: walking bass arpeggio under a tremolo melody.', fn, tempo=[(0, 84), (47, 84), (50, 64)])


def busker3():
    def fn(s):
        H = 'Am:6 Dm:6 | G:6 C:6 | F:6 Bm7b5:6 | E7 | Am:6 Dm:6 | G:6 C:6 | F:6 E7:6 | Am'; g = s.tr['g']['inst']
        def gr(b, n, v=.62):                                                                                                                         # festejo in 12/8 with thumb slaps on the body
            for k in range(n):
                for q, z in ((0, 'p'), (2, 'c'), (3, 'P'), (5, 'c'), (6, 'p'), (8, 'c'), (9, 'P'), (10, 'c'), (11, 'c')):
                    c = s.at(b + k, q); fr = frets(c, 0); ix = [j for j, f in enumerate(fr) if f is not None]
                    if z in 'pP': j = ix[0] if z == 'p' else ix[1]; g.note(s.t(b + k, q) + s.h(5), T.STD[j] + fr[j], s.dur(b + k, 0, 2.6), s.hv(v * 1.1), string=j)
                    else: g.strum(s.t(b + k, q) + s.h(5), [f if j >= 2 else None for j, f in enumerate(fr)], s.dur(b + k, 0, .8), s.hv(v * .62), up=q % 3 == 2, spread=.012)
        m = """R:1 E5:1 A5h:1 G5:1 E5h:1 C5:1 D5:1 F5h:1 A5:1 F5:3 | R:1 D5:1 G5h:1 F5:1 D5h:1 B4:1 C5:1 E5h:1 G5:1 E5:3 | R:1 C5:1 F5h:1 E5:1 C5h:1 A4:1 B4:1 D5h:1 F5:1 D5:3 | G#4:1 B4h:1 D5:1 E5:3 F5:1 E5h:1 D5:1 B4:3 | R:1 E5:1 A5h:1 B5:1 C6h:1 A5:1 D6:1 C6h:1 A5:1 F5:3 | B5:1 G5h:1 D5:1 G5:3 C6:1 B5h:1 G5:1 E5:3 | A5:1 F5h:1 C5:1 F5:3 E5:1 D5h:1 B4:1 G#4:3 | A4:9 R:3"""
        i = s.section('intro', 2); s.harm(i, 'Am:6 E7:6 | Am'); gr(i, 2, .55)
        for nm, v in (('A', .72), ('A2', .8)): a = s.section(nm, 8); s.harm(a, H); gr(a, 8); s.play('g', a, m, v, human=6)
        b = s.section('puente', 8); s.harm(b, 'Dm | Am | E7 | Am | Dm | Am | Bm7b5:6 E7:6 | Am'); gr(b, 8, .68); s.play('g', b, 'F5:2 E5h:1 D5:3 A5:6 | E5:2 D5h:1 C5:3 E5:6 | D5:2 C5h:1 B4:3 G#4:3 B4:3 | C5:2 B4h:1 A4:9 | F5:2 E5h:1 D5:3 D6:6 | C6:2 B5h:1 A5:3 E5:6 | D5:2 F5h:1 A5:3 G#5:3 B5:3 | A5:9 R:3', .78, human=6)
        a = s.section('A3', 8); s.harm(a, H); gr(a, 8, .66); s.play('g', a, m, .82, human=6); e = s.section('fin', 1); s.harm(e, 'Am'); s.play('g', e, '[A2 E3 A3 C4 E4 A4]^~:8', .85)
    return busk('busker3', 'Festejo sin Permiso', 372, 12, 781, 'A minor', 'Solo nylon festejo in 12/8: alternating bass, syncopated chords and melody.', fn)


TRACKS = dict(theme_garua=theme, cue_tension=tension, cue_chase=chase, cue_calm=calm, cue_sad=sad, cue_finale=finale, cue_race=race, cue_night=night, muzak_pasillo=muzak1, muzak_oferta=muzak2, organ_coral=organ1, organ_pastoral=organ2, busker_vals=busker1, busker_tremolo=busker2, busker_festejo=busker3)
