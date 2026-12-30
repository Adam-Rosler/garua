"""Commuted plucked strings: the pluck itself (finger, string release, wooden body) is taken out of CC0 single notes by inverse filtering
the string loop (Karjalainen / Valimaki / Smith), and then drives the waveguides of strings.py at any pitch, length and strength.
  plucks.py build        nine notes of a nylon guitar -> assets_src/audio/notes/models/pluck_nylon.npz"""
import os, sys, math
import numpy as np
from numba import njit
from scipy import signal
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); N = R + '/assets_src/audio/notes'; MD = N + '/models'
if __name__ == '__main__': sys.path.insert(0, R + '/tools/audio')
from synth.dsp import *
from synth import dsp
NOTES = {'nylon': {39: '361575', 45: '361576', 48: '361573', 50: '33189', 51: '361580', 54: '361579', 69: '361578', 72: '361584', 81: '361585'}}       # midi note: Freesound id (CC0)
_B = {}
rms = lambda x: float(np.sqrt(np.mean(np.asarray(x) ** 2)))


@njit(cache=True, fastmath=True)
def _inverse(x, P, a, g):
    """residual of the loop y[n] = e[n] + g * LP(y[n - P]), same interpolation as strings._string"""
    n = len(x); e = np.empty(n); l = 0.; j0 = int(P); f = 1 - (P - j0); j0 += 1
    for i in range(n):
        p = i - j0; y0 = x[p - 1] if p >= 1 else 0.; y1 = x[p] if p >= 0 else 0.; y2 = x[p + 1] if p + 1 >= 0 else 0.; y3 = x[p + 2] if p + 2 >= 0 else 0.
        y = (-f * (f - 1) * (f - 2) / 6) * y0 + ((f + 1) * (f - 1) * (f - 2) / 2) * y1 - ((f + 1) * f * (f - 2) / 2) * y2 + ((f + 1) * f * (f - 1) / 6) * y3
        l += (1 - a) * (y - l); e[i] = x[i] - g * l
    return e


def tune(x, m):
    """fundamental from the strongest low partials between .1 and 1.2 s"""
    f0 = 440 * 2 ** ((m - 69) / 12); y = x[sec(.08):sec(1.2)]; Z = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 19)); df = SR / (1 << 19); num = den = 0.
    for k in range(1, 6):
        a, b = int(k * f0 * 2 ** (-.7 / 12) / df), int(k * f0 * 2 ** (.7 / 12) / df); i = a + int(np.argmax(Z[a:b])); num += Z[i] * i * df / k; den += Z[i]
    return num / den


def decays(x, f0, K=24):
    """T60 of each partial, from a line through its level"""
    t = np.arange(len(x)) / SR; out = []
    for k in range(1, K + 1):
        if k * f0 > 9000: break
        h = max(8, int(SR / f0 * 2.5)); z = x * np.exp(-2j * np.pi * k * f0 * t); w = np.hanning(2 * h); q = np.abs(signal.fftconvolve(z, w / w.sum(), 'same'))[::256]; d = 20 * np.log10(q + 1e-9); i0 = int(.05 * SR / 256); s = d[i0:]; e = np.where(s < s[0] - 26)[0]; e = i0 + (e[0] if len(e) else len(s)); e = max(e, i0 + 6)
        if d[i0] < d[:i0 + 1].max() - 45 or d[i0] < -85: out.append(np.nan); continue
        c = np.polyfit(np.arange(i0, min(e, len(d))) * 256 / SR, d[i0:min(e, len(d))], 1)[0]; out.append(-60 / min(c, -1.) if c < 0 else 8.)
    return np.array(out)


def fit_loop(T, f0):
    """one-pole loop filter through the measured decay times: (a, g)"""
    k = np.arange(1, len(T) + 1); ok = np.isfinite(T); w = 2 * np.pi * k * f0 / SR; best = (9e9, 0, 0)
    for a in np.linspace(.0, .7, 141):
        m = (1 - a) / np.sqrt(1 + a * a - 2 * a * np.cos(w))
        for t1 in np.geomspace(1., 9., 60):
            g = 10 ** (-3 / (f0 * t1)) / m[0]; tk = -3 / (f0 * np.log10(np.clip(g * m, 1e-6, .999999))); err = np.nansum((np.log(tk[ok]) - np.log(T[ok])) ** 2 / k[ok] ** .7)
            if err < best[0] and g < .99999: best = (err, a, g)
    return best[1], best[2]


def lp_delay(a, w): return math.atan2(a * math.sin(w), 1 - a * math.cos(w)) / w


def build(kind='nylon'):
    import soundfile as sf
    sys.path.insert(0, R + '/tools/audio/sfx'); import fsd
    D = {}; os.makedirs(MD, exist_ok=True)
    for m, i in NOTES[kind].items():
        x, sr = sf.read(fsd.fetch(i), always_2d=True); x = x.mean(1); x = signal.resample_poly(x, 160, 147) if sr == 44100 else x; x = hp(x - x.mean(), 35, 2); x /= np.abs(x).max(); on = int(np.argmax(np.abs(x) > .03)); x = x[max(0, on - ms(1.5)):]; x[:ms(1)] *= np.linspace(0, 1, ms(1))
        f0 = tune(x, m); T = decays(x, f0); a, g = fit_loop(T, f0); P = SR / f0 - lp_delay(a, 2 * math.pi * f0 / SR); e = _inverse(x, P, a, g); L = min(len(e), sec(.50)); w = np.ones(L); k0 = sec(.16); w[k0:] = .5 + .5 * np.cos(np.pi * np.arange(L - k0) / (L - k0)); r = e[:L] * w
        # check: loop driven by the shortened residual against the recording
        y = np.zeros(len(x)); y[:L] = r; z = _loop(y, P, a, g); er = [20 * np.log10(rms(z[sec(p):sec(p + .1)]) / (rms(x[sec(p):sec(p + .1)]) + 1e-9) + 1e-9) for p in (.0, .1, .3, .7) if sec(p + .1) < len(x)]
        print(f"{m} f0 {f0:.2f} ({1200 * math.log2(f0 / (440 * 2 ** ((m - 69) / 12))):+.0f} cents) T60", np.round(T[:8], 2), f'a {a:.3f} g {g:.4f}  residual {20 * math.log10(rms(r[:sec(.1)]) / rms(x[:sec(.1)])):.1f} dB, resynthesis - original', np.round(er, 1), flush=True)
        D[f'e{m}'] = r.astype(np.float32); D[f'p{m}'] = np.array([f0, a, g, T[0]])
    D['keys'] = np.array(sorted(NOTES[kind])); np.savez(f'{MD}/pluck_{kind}.npz', **D)


def bank(kind='nylon'):
    """{key: (residual, f0, a, g)} or None when it was not built (setup.sh) or is switched off with GARUA_NO_MEASURED=1"""
    if kind not in _B:
        p = f'{MD}/pluck_{kind}.npz'; _B[kind] = None
        if os.path.exists(p) and not os.environ.get('GARUA_NO_MEASURED'):
            z = np.load(p); _B[kind] = {int(k): (z[f'e{k}'].astype(np.float64), *z[f'p{k}'][:3]) for k in z['keys']}; LEVEL[kind] = {(int(m), int(k)): float(v) for m, k, v in z['lev']} if 'lev' in z and z['lev'].shape[1] == 3 else {}
    return _B[kind]


def ring(kind, m):
    """(T60 at the fundamental, ratio of the T60 at 4.5 kHz) for a pitch, read off the measured loops"""
    b = bank(kind); K = sorted(b); lo = []; hi = []
    for k in K:
        _, f0, a, g = b[k]; q = lambda f: -3 / (f0 * math.log10(min(g * (1 - a) / math.sqrt(1 + a * a - 2 * a * math.cos(2 * math.pi * f / SR)), .999999))); lo.append(math.log(min(q(f0), 9.))); hi.append(math.log(q(4500.)))
    sm = lambda v: np.convolve(np.pad(v, 1, 'edge'), [.25, .5, .25], 'valid'); l = np.interp(m, K, sm(lo)); return math.exp(l), min(1., math.exp(np.interp(m, K, sm(hi)) - l))


def _near(kind, m, wound): return sorted(bank(kind), key=lambda k: abs(k - m) + (4 if wound is not None and (k < 60) != wound else 0))[:2]


def pluck(kind, m, v, rng, wound=None, tone=1.):
    """excitation for pitch m at strength v: one of the two nearest measured plucks, its brightness set by the strength, never twice the same"""
    K = _near(kind, m, wound); k = FORCE or (K[0] if rng.random() < .62 or abs(K[1] - m) > 9 else K[1]); e, f0, a, g = bank(kind)[k]
    c = (v - .72) * .95 + .35 * math.log2(tone) + rng.normal(0, .05); y = e[:sec(.24)].copy(); q = sec(.05); y[q:] *= .5 + .5 * np.cos(np.pi * np.arange(len(y) - q) / (len(y) - q))      # c > 0 brighter, c < 0 darker than the recording. Later than .24 s the residual only holds what was special about that one note
    y = y + (y - lp(y, 1500, 1)) * min(c, .6) if c > 0 else y * (1 + max(c, -.85)) - lp(y, 1500, 1) * max(c, -.85)
    d = int(SR / f0 * rng.uniform(.06, .2)); y[d:] -= rng.uniform(-.12, .22) * y[:-d].copy()                                                   # the finger never meets the string at the same place
    return y * LEVEL.get(kind, {}).get((int(round(m)), k), 1.)


LEVEL = {}; FORCE = None


def calibrate(kind='nylon', keep=.2):
    """gain of every pluck at every pitch: body modes inside a residual fall on some pitches and miss others, so the loudness is levelled to a smooth curve (level up to
    E3, then a quarter of a decibel less per semitone, as among the recorded notes); a fifth of the unevenness stays, no guitar is even"""
    global FORCE
    from synth import strings as S
    lv = lambda x: float(np.sqrt(np.mean(signal.sosfilt(dsp._KW, x[:sec(.35)]) ** 2))); bank(kind); LEVEL[kind] = {}; M = list(range(38, 91)); out = {}

    def one(m, b):
        g = S.nylon(3, bank=b)
        for j in range(2): g.note(j * .5, m, .45, .7)
        x = g.render(sec(1.05)); x = conv(x, S.body_ir('classical'))[:len(x)].mean(1); return np.mean([lv(x[sec(j * .5):]) for j in range(2)])
    S._BODY.clear(); ref = [(2.5 - .27 * max(0, m - 52)) / 20 * math.log(10) for m in M]
    for m, r in zip(M, ref):
        for k in sorted(set(_near(kind, m, None) + _near(kind, m, True) + _near(kind, m, False))): FORCE = k; out[m, k] = r - math.log(one(m, kind))
    FORCE = None
    for k in {k for _, k in out}:
        q = np.median([v for (m, j), v in out.items() if j == k])
        for m in M:
            if (m, k) in out: out[m, k] = math.exp(q * keep + out[m, k] * (1 - keep))
    print('gain dB', {k: [round(20 * math.log10(v)) for (m, j), v in sorted(out.items()) if j == k] for k in sorted({k for _, k in out})}, flush=True)
    S._BODY.clear(); p = f'{MD}/pluck_{kind}.npz'; z = dict(np.load(p)); z['lev'] = np.array([[m, k, v] for (m, k), v in out.items()]); np.savez(p, **z); LEVEL[kind] = {(int(m), int(k)): float(v) for m, k, v in z['lev']}


@njit(cache=True, fastmath=True)
def _loop(e, P, a, g):
    n = len(e); x = np.zeros(n); l = 0.; j0 = int(P); f = 1 - (P - j0); j0 += 1
    for i in range(n):
        p = i - j0; y0 = x[p - 1] if p >= 1 else 0.; y1 = x[p] if p >= 0 else 0.; y2 = x[p + 1] if p + 1 >= 0 else 0.; y3 = x[p + 2] if p + 2 >= 0 else 0.
        y = (-f * (f - 1) * (f - 2) / 6) * y0 + ((f + 1) * (f - 1) * (f - 2) / 2) * y1 - ((f + 1) * f * (f - 2) / 2) * y2 + ((f + 1) * f * (f - 1) / 6) * y3
        l += (1 - a) * (y - l); x[i] = e[i] + g * l
    return x


if __name__ == '__main__' and sys.argv[1:2] == ['build']:
    from synth import plucks                                                       # one module object, shared with strings.py
    k = (sys.argv[2:3] or ['nylon'])[0]; plucks.build(k); plucks.calibrate(k)
