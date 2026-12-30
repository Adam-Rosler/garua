"""A rock band out of CC0 single-note recordings (assets_src/audio/rock, never shipped): real guitar, bass and drum notes, played from a score in causa/rock.py.
  Black And Green Guitars (a Gretsch and a Hofner, dry), Black And Blue Basses: Karoryfer Samples, CC0-1.0, github.com/sfzinstruments/karoryfer.*
  Virtuosity Drums (one kit, five microphone positions): Versilian Studios and Karoryfer Samples, CC0-1.0, github.com/sfzinstruments/virtuosity_drums
  cowbell and tambourine: Versilian Community Sample Library, CC0-1.0 (audio/synth/notes.py)
The amplifiers, the rotary speaker, the rooms and the organ are models of audio/synth."""
import glob, os, re, zlib
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from scipy.ndimage import map_coordinates
from synth.dsp import *
from synth import dsp
R = os.path.abspath(os.path.dirname(__file__) + '/../../..'); B = R + '/assets_src/audio/rock'
G, BS = B + '/black-and-green-guitars/Samples', B + '/black-and-blue-basses/Samples'
PC = dict(c=0, db=1, d=2, eb=3, e=4, f=5, gb=6, g=7, ab=8, a=9, bb=10, b=11); NAME = {v: k for k, v in PC.items()}
fname = lambda m: f'{NAME[m % 12]}{m // 12}'                       # these libraries call the low E of the guitar (midi 40) e3
_C = {}


def wav(p):
    """the recording at 48 kHz and the sample where the note speaks"""
    if p not in _C:
        x, sr = sf.read(p, always_2d=True); x = resample_poly(x, 160, 147, axis=0) if sr == 44100 else x; m = np.abs(x).max(1); _C[p] = (x if x.shape[1] == 2 else x[:, 0], int(np.argmax(m > .25 * m[:sec(.1)].max())))
    return _C[p]


# ---------------------------------------------------------------- score
def midi(s): return PC[s[0].lower() + ('b' if s[1:2] == 'b' else '')] + (1 if s[1:2] == '#' else 0) + 12 * (int(re.search(r'\d', s).group()) + 1)


def line(score, bar, text, vel=.8):
    """tokens in sixteenths: E2:2 | E2+B2:3> | -:1 | arts  m palm mute, x dead, s slide in, b<n> bend up n, r<n> bend up n and back, v vibrato, h hammer or pull, f fall, > accent, . short"""
    p = 0.
    for t in text.replace('|', ' ').split():
        n, d = t.split(':'); q = re.match(r'[\d.]*\d', d); L = float(q.group()); a = d[q.end():]
        if n != '-':
            for k, one in enumerate(n.split('+')): i = re.match(r'[A-G][#b]?\d', one).end(); score.append(dict(p=(bar - 1) * 16 + p, d=L, m=midi(one[:i]), a=a + one[i:], v=min(1., vel + (.16 if '>' in a else 0)), k=k))
        p += L
    assert abs(p % 16) < 1e-6, (bar, p, text)
    return score


# ---------------------------------------------------------------- strings
def tuned(x, i, want):
    """cents this recording is off, measured once"""
    key = ('cents', id(x)); f = 440 * 2 ** ((want - 69) / 12)
    if key not in _C:
        s = x[i + sec(.12):i + sec(.62)]
        if len(s) < sec(.3): _C[key] = 0.; return 0.
        n = 1 << 18; X = np.abs(np.fft.rfft(s * np.hanning(len(s)), n)); w = np.fft.rfftfreq(n, 1 / SR); c = []
        for h in (1, 2, 3):
            j = np.where((w > f * h * 2 ** (-.6 / 12)) & (w < f * h * 2 ** (.6 / 12)))[0]; q = j[np.argmax(X[j])]; c.append((1200 * np.log2(w[q] / f / h), X[q]))
        _C[key] = float(np.clip(max(c, key=lambda u: u[1])[0], -45, 45))
    return _C[key]


def pluck(path, m, want, n, curve=None, off=0):
    """n samples from the attack on; curve (n,) of semitones on top"""
    x, i = wav(path); r = 2 ** ((want - m - tuned(x, i, m) / 100) / 12); i = max(0, i - ms(2) + off)
    pos = i + (np.arange(n) * r if curve is None else np.concatenate([[0], np.cumsum(r * 2 ** (curve[:-1] / 12))])); k = int(np.searchsorted(pos, len(x) - 3)); y = np.zeros(n); y[:k] = map_coordinates(x, [pos[:k]], order=3, mode='nearest'); return y


def bends(e, n, rng):
    """pitch movement of one note, in semitones"""
    a = e['a']; t = np.arange(n) / SR; c = np.zeros(n); go = False; s = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))
    q = re.search(r'b([\d.]+)', a)
    if q: w = min(.13, n / SR * .45) * rng.uniform(.9, 1.15); c += -float(q.group(1)) * (1 - s((t - .02) / w)); go = True
    q = re.search(r'r([\d.]+)', a)
    if q: D = n / SR; c += float(q.group(1)) * (s((t - .03) / (D * .3)) - s((t - D * .55) / (D * .25))); go = True
    if 's' in a: c += -2 * (1 - np.clip(t / .055, 0, 1)); go = True
    if 'f' in a: D = n / SR; c += -9 * np.clip((t - D * .45) / (D * .55), 0, 1) ** 1.4; go = True
    if 'v' in a: c += .24 * np.sin(TWO_PI * 5.5 * (t - .22)) * s((t - .22) / .25); go = True
    return c if go else None


def guitar(score, which, bar, seed, n, tight=.005, late=.0, rel=.5):
    """dry pickup signal of one player. bar: seconds per bar"""
    rng = np.random.default_rng(seed); y = np.zeros(n); rr = {}; six = bar / 16
    for p in sorted({e['p'] for e in score}):
        E = [e for e in score if e['p'] == p]; j = 0. if p == 0 else float(np.clip(rng.normal(late, tight), -.012, .018)); st = rng.uniform(.0015, .0045) if len(E) > 2 else .0008
        for e in E:
            a = e['a']; t = p * six + j + e['k'] * st; d = e['d'] * six * (.55 if '.' in a else 1.); m = e['m']; v = float(np.clip(e['v'] + rng.normal(0, .035), .15, 1)); up = int(round(p)) % 2
            if 'x' in a: d = min(d, .05)
            if 'm' in a or 'x' in a: k, g = f'stac/staccato_{fname(m)}_rr', .62 if 'm' in a else .4
            elif 'h' in a and which == 'green' and os.path.exists(f'{G}/green/hammer/hammer_{fname(m)}_rr1.wav'): k, g = f'hammer/hammer_{fname(m)}_rr', 1.5
            else: L = 'f' if v > .72 else 'mf'; k, g = f'ord/twang_{fname(m)}_{L}_rr', 1. if L == 'f' else 2.2
            F = sorted(glob.glob(f'{G}/{which}/{k}*.wav')); q = rr[k] = rr.get(k, int(rng.integers(9))) + 1; f = F[q % len(F)]
            u = sec(d) + ms(14); w = pluck(f, m, m, u, bends(e, u, rng)); w *= g * (.35 + .65 * v)
            if 'm' in a: w = lp(w, 1500 + 1500 * v, 1) * np.exp(-np.arange(u) / SR / .16)
            if up and not a: w = hp(w, 130, 1)                                                                      # an upstroke is thinner
            w[-ms(14):] *= np.linspace(1, 0, ms(14)) ** 1.5; w[:24] *= np.linspace(0, 1, 24); add_at(y, w, sec(t))
            if rel and not re.search('[mxh]', a) and d > .1:
                z = sorted(glob.glob(f'{G}/{which}/rel/release_{fname(m)}_rr*.wav')); x, _ = wav(z[q % len(z)]); add_at(y, x[:sec(.12)] * np.linspace(1, 0, min(len(x), sec(.12))) * rel, sec(t + d) - ms(8))
    return y


def bass(score, bar, seed, n, tight=.004, late=.004):
    rng = np.random.default_rng(seed); y = np.zeros(n); six = bar / 16; q = 0; D = BS + '/darkblack'
    for e in sorted(score, key=lambda e: e['p']):
        a, m = e['a'], e['m']; t = e['p'] * six + (0 if e['p'] == 0 else float(np.clip(rng.normal(late, tight), -.008, .014))); d = e['d'] * six * (.6 if '.' in a else .97); v = float(np.clip(e['v'] + rng.normal(0, .03), .2, 1)); q += 1
        if 'x' in a: f, g, d = f'{D}/ghost/darkblack_{fname(m)}_ghost_f_rr{q % 4 + 1}.wav', .5, min(d, .06)
        elif 'm' in a: f, g = f'{D}/stac/darkblack_{fname(m)}_stac_rr{q % 4 + 1}.wav', .8
        else: L, g = ('f', 1.) if v > .8 else ('mf', 1.35); f = f'{D}/reg/darkblack_{fname(m)}_{L}_rr{q % 4 + 1}.wav'
        u = sec(d) + ms(16); w = pluck(f, m, m, u, bends(e, u, rng)) * g * (.4 + .6 * v); w[-ms(16):] *= np.linspace(1, 0, ms(16)) ** 1.5; w[:24] *= np.linspace(0, 1, 24); add_at(y, w, sec(t))
    return y


# ---------------------------------------------------------------- amplifiers
CABS = {'4x12': ([40, 65, 90, 120, 180, 280, 420, 700, 1100, 1700, 2400, 3100, 3900, 4700, 5600, 7000, 10000, 20000], [-26, -9, -1, 2.5, 2, 0, -3, -2.5, -1, 1.5, 4, 5, 3.5, -1, -9, -21, -38, -60]),
        'lead': ([40, 80, 110, 160, 250, 400, 650, 1000, 1500, 2100, 2800, 3500, 4300, 5200, 6500, 9000, 20000], [-30, -9, -2, 0, 0, -1, 1, 3, 3.5, 2.5, 1.5, -1, -7, -15, -26, -40, -60]),
        '2x12': ([40, 70, 100, 140, 220, 350, 600, 1000, 1700, 2500, 3400, 4300, 5200, 6300, 8000, 11000, 20000], [-24, -9, -1, 2, 1, -2, -3, -1, 2, 4.5, 5, 2.5, -3, -12, -24, -38, -60])}


def stack(x, gain, bass=0., mid=0., treble=0., cab='4x12', fuzz=0., sag=2.5, seed=1):
    """pickup -> two preamp valves -> tone controls -> power valves that sag -> loudspeaker with a near and a far microphone"""
    a = np.abs(x); a = a[a > 1e-4]; x = x / (np.percentile(a, 97) + 1e-9) * .30; y = svf(hp(x, 95, 1), 4800., 1.2, 'lp')
    if fuzz: y = tanh_sat(hp(y, 160, 1) * (1 + fuzz), 2.4, .12) * .5
    y = tube(y * gain, 1.6); y = hp(lp(y, 9000, 1), 110, 1); y = tube(y * (1 + gain * .16), 1.5, 4)
    y = eq(y, ('ls', 170, .7, bass), ('peak', 620, .7, mid), ('hs', 2300, .6, treble)); y = comp(y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * .2, -18, sag, .012, .11, 8); y = tanh_sat(y * 2.2, 1.25, .04) / 2.2
    c = CABS[cab]; rng = np.random.default_rng(seed); wob = rng.normal(0, 1.1, len(c[0])); near = conv(y, minphase_ir(c[0], np.array(c[1]) + wob, 2048))[:len(x)]
    far = np.concatenate([np.zeros(ms(1.1)), conv(y, minphase_ir(c[0], np.array(c[1]) - wob * 1.3 + np.interp(np.log(c[0]), [4, 7, 9], [2, 0, -4]), 2048))])[:len(x)]
    y = near + .32 * far; return y / (np.sqrt(np.mean(y[np.abs(y) > 1e-4] ** 2)) + 1e-9) * .12


def bass_amp(x):
    x = x / (np.percentile(np.abs(x[np.abs(x) > 1e-4]), 97) + 1e-9) * .3; x = comp(x, -20, 4, .008, .12, 6)
    lo = lp(x, 260, 2); d = conv(tube(tube(hp(x, 60, 1) * 5, 1.5) * 1.6, 1.3), minphase_ir([25, 45, 70, 110, 200, 400, 700, 1100, 1800, 2600, 3600, 5000, 8000, 20000], [-16, -4, 1, 2, 0, -3, -1, 1, 2, 1, -5, -17, -34, -60], 2048))[:len(x)]
    y = lo / (np.std(lo) + 1e-9) * .8 + eq(d, ('ls', 120, .7, -3)) / (np.std(d) + 1e-9) * .62; return y / (np.std(y) + 1e-9) * .12


# ---------------------------------------------------------------- drums
# piece: folder, stroke, layers, takes (0: every layer was struck once), varispeed, decibels between layers
KIT = dict(kick=('kick', 'kick_snon', 4, 4, 1., 4.5), snare=('snare', 'snare_center', 36, 0, 1., .8), rim=('snare', 'snare_rimshot', 12, 0, 1., 1.6), tom1=('htom', 'htom_center', 16, 0, 1., 1.5), tom2=('htom', 'htom_center', 16, 0, .84, 1.5), tom3=('ltom', 'ltom_center', 16, 0, 1., 1.5),
           hat=('hh', 'hh_closed', 4, 4, 1., 4.), hats=('hh', 'hh_34', 4, 4, 1., 3.), hatq=('hh', 'hh_34', 4, 4, 1., 3.), hato=('hh', 'hh_open', 4, 3, 1., 4.), foot=('hh', 'hh_pedal', 3, 4, 1., 4.),
           ride=('ride', 'ride_ride', 3, 4, 1., 5.), bell=('ride', 'ride_bell', 3, 3, 1., 4.), edge=('crash', 'crash_sizzle', 3, 4, 1., 4.), crash=('crash', 'crash_crash', 3, 4, 1., 4.), sizzle=('crash', 'crash_sizzle', 3, 4, 1.05, 4.))
HATS = ('hat', 'hats', 'hatq', 'hato', 'foot'); MICS = ('kickmic', 'snaremic', 'oh', 'mid', 'room'); DR = B + '/virtuosity_drums/Samples'


def drums(hits, bar, seed, n, tight=.0035):
    """hits: (sixteenth, piece, velocity 0..1). Returns the five microphones of the session, stereo: every one of them hears the whole kit"""
    rng = np.random.default_rng(seed); bus = {k: np.zeros((n, 2)) for k in MICS}; six = bar / 16; H = sorted(hits, key=lambda h: h[0]); last = {}
    T = [0. if p == 0 else p * six + float(np.clip(rng.normal(.002 if q in ('snare', 'rim') else 0., tight), -.008, .010)) for p, q, v in H]
    for i, (p, q, v) in enumerate(H):
        d, s, L, K, r, step = KIT[q]; v = float(np.clip(v + rng.normal(0, .025), .04, 1)); x = v * L; l = int(np.clip(np.ceil(x), 1, L)); cut = None
        if not K and l == last.get(q): l += -1 if l > 1 else 1                                                        # never the same stroke twice running
        k = last[q] = l if not K else (last.get(q, int(rng.integers(4))) % K) + 1; g = 10 ** ((x - l + .5) * step / 20)
        if q in HATS: cut = next((T[j] for j in range(i + 1, len(H)) if H[j][1] in HATS and T[j] > T[i] + .01), None)
        for m in MICS:
            f = glob.glob(f'{DR}/{m}/{d}/*_{s}_vl{l}' + (f'_rr{k}' if K else '') + '.flac'); assert f, (m, s, l, k)
            y = wav(f[0])[0]; y = y if y.ndim == 2 else np.stack([y, y], 1)
            if r != 1:
                key = ('v', f[0], r)
                if key not in _C: _C[key] = np.stack([np.interp(np.arange(0, len(y) - 1, r), np.arange(len(y)), c) for c in y.T], 1)
                y = _C[key]
            z = ms(40) if q == 'foot' else ms(4.5); y = y[z:][:min(sec(8), n - sec(T[i]))] * g
            if cut: c = sec(cut - T[i]); w = ms(25); y = y[:c + w].copy(); w = np.linspace(1, 0, min(w, len(y))) ** 2; y[-len(w):] *= w[:, None]
            add_at(bus[m], y, sec(T[i]))
    return bus


def perc(hits, bar, seed, n, folder, pat, p=0., level=1.):
    rng = np.random.default_rng(seed); F = sorted(f for f in glob.glob(f'{R}/assets_src/audio/notes/{folder}/*.wav') if re.search(pat, os.path.basename(f))); assert F, (folder, pat); y = np.zeros(n)
    for k, (s, v) in enumerate(hits): x, i = wav(F[k % len(F)]); x = mono(x)[max(0, i - ms(2)):][:sec(.8)]; add_at(y, x / np.abs(x).max() * v * level, sec(max(0, s * bar / 16 + rng.normal(.001, .004))))
    return pan(y, p)


def drum_mix(b):
    """few microphones, as they did it then: kick, snare, overheads, one in front, and the room pressed hard"""
    kick = comp(eq(b['kickmic'], ('peak', 66, 1.0, 3), ('peak', 360, .9, -5), ('peak', 3000, .9, 4)), -20, 3, .012, .09, 4); sn = comp(eq(hp(b['snaremic'], 90, 2), ('peak', 200, 1.1, 2), ('peak', 4500, .8, 2)), -18, 3, .009, .10, 5)
    oh = eq(hp(b['oh'], 70, 2), ('peak', 380, .8, -2)); mid = hp(b['mid'], 45, 2); room = comp(hp(b['room'], 60, 1), -30, 5, .004, .14, 6, 5)
    return dict(kick=kick, snare=sn, over=oh, front=mid, room=room)
