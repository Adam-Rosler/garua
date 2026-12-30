"""Shared helpers for the sound-effect builders: loading CC0 clips, denoising, cutting events, seamless loops, registry of masters."""
import os, sys, json, math, re
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
for p in (HERE, os.path.join(R, 'tools/audio')):
    if p not in sys.path: sys.path.insert(0, p)
for _k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ.setdefault(_k, '2')      # the machine is shared; spinning BLAS threads are slower than two
import numpy as np, soundfile as sf
from scipy import signal
from synth.dsp import *
from synth import dsp
import fsd
MA = R + '/assets_src/audio/master'; RG = MA + '/reg'
os.makedirs(MA + '/sfx', exist_ok=True); os.makedirs(MA + '/amb', exist_ok=True); os.makedirs(RG, exist_ok=True)
USED = {}                                           # freesound ids used -> set of sound ids (feeds the credits)
_CUR = {'src': set()}


def load(i, a=0.0, b=None):
    """CC0 clip -> 48 kHz mono float, optional seconds range"""
    x, sr = sf.read(fsd.fetch(i), always_2d=True); x = x.mean(1); x = signal.resample_poly(x, 160, 147) if sr == 44100 else (x if sr == SR else signal.resample_poly(x, SR, sr))
    _CUR['src'].add(str(i)); x = x - np.mean(x); return x[sec(a):sec(b) if b else None]


def rms_env(x, t=.005, hop=None):
    n = sec(t); hop = hop or n; c = np.concatenate([[0], np.cumsum(mono(x) ** 2)]); i = np.arange(0, max(1, len(x) - n), hop); return np.sqrt(np.maximum((c[i + n] - c[i]) / n, 1e-14)), hop


def denoise(x, reduce=20.0, over=1.6, q=15, prof=None, win=2048, tonal=False):
    """spectral gate; noise floor per bin = q-th percentile of the frames, or of `prof` (a noise-only excerpt)"""
    if x.ndim == 2: return np.stack([denoise(x[:, 0], reduce, over, q, prof, win), denoise(x[:, 1], reduce, over, q, prof, win)], 1)
    hop = win // 4; w = signal.windows.hann(win, sym=False); P = np.pad(x, (win, win)); n = (len(P) - win) // hop + 1
    F = np.lib.stride_tricks.sliding_window_view(P, win)[::hop][:n] * w; X = np.fft.rfft(F, axis=1); A = np.abs(X)
    if prof is not None:
        G = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(np.pad(prof, (0, max(0, win - len(prof)))), win)[::hop] * w, axis=1)); N = G.mean(0) * 1.05
    else: N = np.percentile(A, q, axis=0) * 1.25
    N = signal.savgol_filter(N, 9, 2); g = np.clip(1 - (over * np.maximum(N, 1e-9) / np.maximum(A, 1e-12)) ** 2, 0, 1); g = np.sqrt(g)
    k = np.ones(3) / 3; g = signal.convolve(g, np.outer(np.array([.25, .5, .25]), k), mode='same'); g = np.maximum(g, db(-reduce))
    for i in range(1, len(g)): g[i] = np.maximum(g[i], g[i - 1] * .62)
    Y = np.fft.irfft(X * g, win, axis=1) * w; o = np.zeros(len(P) + win)
    for i in range(n): o[i * hop:i * hop + win] += Y[i]
    return (o / 1.5)[win:win + len(x)]


def onsets(x, rise=9.0, floor=-45.0, gap=.12, t=.003):
    """sample positions of attacks: fast energy rising `rise` dB over the recent past"""
    e, h = rms_env(x, t); d = 20 * np.log10(e + 1e-9); pk = np.percentile(d, 99.7); out = []; last = -1e9; k = max(1, int(.03 / t)); g = gap / t
    past = np.array([np.min(d[max(0, i - k):i]) if i else -120 for i in range(len(d))])
    i = 0
    while i < len(d):
        if d[i] > past[i] + rise and d[i] > pk + floor and i - last > g:
            j = min(len(d) - 1, i); out.append(max(0, j * h - ms(3))); last = i
        i += 1
    return out


def events(x, n=8, gap=.15, rise=9., floor=-30., maxlen=.6, pre=.004, stop=-38., minlen=.03, fout=.03, pick='loud'):
    """cut separate hits out of a recording; returns up to n arrays"""
    o = onsets(x, rise, floor, gap); r = []
    for k, a in enumerate(o):
        b = min(len(x), a + sec(maxlen)); 
        if k + 1 < len(o): b = min(b, o[k + 1] - ms(4))
        y = x[max(0, a - sec(pre)):b]
        if len(y) < sec(minlen): continue
        e, h = rms_env(y, .008); d = 20 * np.log10(e / (e.max() + 1e-12) + 1e-9); z = np.where(d > stop)[0]
        y = y[:min(len(y), (z[-1] + 2) * h + ms(12))]
        if len(y) < sec(minlen): continue
        r.append((float(e.max()), k, fade(y, .0015, min(fout, len(y) / SR * .4))))
    if pick == 'loud': r = sorted(r, key=lambda z: -z[0])[:n]; r.sort(key=lambda z: z[1])
    return [z[2] for z in r[:n]]


def ev(i, k, n=6, gap=.25, ml=1.4):
    """the k-th sound of a recording, cut exactly as it was when the AudioSet tagger recognised it best (the candidates were compared that way, see the note in docs/formats/audio.md)"""
    return events(denoise(hp(load(i, 0, 40), 80), 14), n, gap, 9, -24, ml, pre=.015, stop=-34, fout=.06)[k]


def rec(i, a=0., b=None, hz=60, red=12, fin=.003, fout=.12):
    """part of a CC0 clip, high-passed, denoised as a whole (the noise floor is learnt from all of it), then cut"""
    x = hp(load(i), hz); x = denoise(x, red) if red else x; return fade(x[sec(a):sec(b) if b else None].copy(), fin, fout)


def pieces(x, L=2.8):
    """a long laugh cut at its quietest moments, about L seconds each"""
    x = trim(x, -30, .02, .1, .1); e, h = rms_env(x, .06, ms(10)); c = [0]; n = max(1, round(len(x) / SR / L))
    for k in range(1, n): a = int((k * len(x) / n - sec(.6)) / h); b = int((k * len(x) / n + sec(.6)) / h); c.append((a + int(np.argmin(e[a:b]))) * h + ms(30))
    c.append(len(x)); return [fade(x[p:q].copy(), .01, .08) for p, q in zip(c, c[1:])]


def cut(x, a, b, fin=.002, fout=.03): return fade(x[sec(a):sec(b)].copy(), fin, fout)


def trim(x, thr=-46., pre=.004, post=.05, fout=.04):
    e, h = rms_env(x, .005); d = 20 * np.log10(e / (e.max() + 1e-12) + 1e-9); z = np.where(d > thr)[0]
    return fade(x[max(0, z[0] * h - sec(pre)):min(len(x), (z[-1] + 1) * h + sec(post))].copy(), .0015, fout)


def lead(x, thr=-15., pre=.004):
    """start right before the attack: a footstep or a blow must sound on the frame it is triggered"""
    e, h = rms_env(x, .002); d = 20 * np.log10(e / (e.max() + 1e-12) + 1e-9); i = np.where(d > thr)[0]; a = max(0, i[0] * h - sec(pre)) if len(i) else 0
    if a == 0: return x
    y = x[a:].copy(); k = min(len(y), ms(1.5)); y[:k] *= np.linspace(0, 1, k); return y


def near(x, pre=.10):
    """start at most `pre` seconds before the loudest moment: a door that is told to shut must bang now, not after half a second of handle noise"""
    e, h = rms_env(x, .015, ms(3)); a = int(np.argmax(e)) * h - sec(pre); return x if a <= 0 else fade(x[a:].copy(), min(.015, pre * .4), 0)


def single(x, rise=9., after=.09, t=.03):
    """keep one event: end where a second one begins (envelope climbs `rise` dB again after the first peak)"""
    e, h = rms_env(x, t, ms(4)); d = 20 * np.log10(e + 1e-9); p = int(np.argmax(d[:max(1, int(sec(.17) / h))])); lo = p
    for j in range(p, len(d)):
        if d[j] < d[lo]: lo = j
        elif j > p + int(sec(after) / h) and d[j] > d[lo] + rise and d[j] > d[p] - 24: k = lo * h + sec(t * .5); return fade(x[:k].copy(), 0, min(.04, k / SR * .3))
    return x


def loopify(x, xf=.5, L=None):
    """turn x into one period of a seamless loop: the last xf seconds are equal-power mixed into the head"""
    k = sec(xf); x = x[:sec(L) + k] if L else x; n = len(x) - k; y = x[:n].copy(); t = np.linspace(0, np.pi / 2, k); a, b = np.sin(t), np.cos(t)
    if x.ndim == 2: a, b = a[:, None], b[:, None]
    h, q = x[:k], x[n:n + k]; c = float(np.sum(h * q) / (np.sqrt(np.sum(h ** 2) * np.sum(q ** 2)) + 1e-12)); g = 1 / np.sqrt(1 + 2 * np.abs(a * b) * max(-.9, c))
    y[:k] = (h * a + q * b) * g; return y


def level_ride(x, t=1.5, amount=.8):
    """slow gain riding so that a loop has no obvious loud spot"""
    e, h = rms_env(x, .05); from_ = signal.sosfiltfilt(signal.butter(1, min(.99, 1 / t / (SR / h / 2)), output='sos'), np.log(e + 1e-6)); g = np.exp(-(from_ - from_.mean()) * amount); g = np.interp(np.arange(len(x)), np.arange(len(g)) * h + h / 2, g)
    return x * (g if x.ndim == 1 else g[:, None])


def weave(X, L, layers=2, q0=.9, q1=1.1, depth=3., seed=1, xf=.4):
    """endless bed out of short recordings: pieces at slightly different speeds follow each other around a circle of L seconds with equal-power joints, several layers deep. Every circle closes exactly."""
    r = np.random.default_rng(seed); n = sec(L); y = np.zeros(n); X = [x / (np.std(x) + 1e-9) for x in X]; f = sec(xf); h = np.sin(np.linspace(0, np.pi / 2, f))
    for _ in range(layers):
        P = []; t = 0; O = []
        while t < n:
            O = O or list(r.permutation(len(X))); x = X[O.pop()]; q = r.uniform(q0, q1); P.append((x, q)); t += int(len(x) / q) - f
        k = sum(len(x) / q for x, q in P) / (n + len(P) * f); i = int(r.integers(0, n))        # a common speed factor closes the circle
        for x, q in P:
            z = np.interp(np.arange(m := int(len(x) / (q * k))) * q * k, np.arange(len(x)), x); w = np.ones(m); w[:f] = h; w[-f:] = h[::-1]; np.add.at(y, (i + np.arange(m)) % n, z * w * db(r.uniform(-depth, 0))); i += m - f
    return y / y.std()


def circ(fn, x, reps=3):
    """run a time-invariant processor over a periodic signal and return one steady-state period"""
    n = len(x); y = fn(np.concatenate([x] * reps)); return y[(reps - 1) * n:reps * n]


def circ_noise(n, freqs, gains, rng):
    """periodic coloured noise of exactly n samples"""
    f = np.fft.rfftfreq(n, 1 / SR); g = np.interp(np.log(np.maximum(f, 1)), np.log(np.maximum(freqs, 1)), gains); X = (rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))) * 10 ** (g / 20); X[0] = 0; x = np.fft.irfft(X, n); return x / (x.std() + 1e-12)


def circ_ctl(n, rate, rng):
    """periodic slow random control, unit std"""
    f = np.fft.rfftfreq(n, 1 / SR); X = (rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))) * np.exp(-(f / rate) ** 2); X[0] = 0; x = np.fft.irfft(X, n); return x / (x.std() + 1e-12)


def wide(x, split=.5, k=.35, seed=0):
    """mono bed -> stereo from two different moments of the same recording"""
    n = len(x) // 2; a, b = x[:n], x[n:2 * n]; return np.stack([a + k * b, b + k * a], 1) / math.sqrt(1 + k * k)


def room(x, kind='room', wet=.25, seed=1, tail=None, hpf=150, **kw):
    ir = make_ir(kind, seed, **kw); m = x.ndim == 1; n = len(x) + (sec(tail) if tail else min(len(ir), sec(1.5))); y = np.pad(stereo(x), ((0, n - len(x)), (0, 0))); w = reverb(hp(y, hpf, 1), ir, 1.0); w = w[:n]; z = y + wet * w; return z.mean(1) if m else z


def spec_eq(x, target, lo=60, hi=14000, amt=.8, lim=12):
    """match the smoothed long-term spectrum of x to `target` = [(Hz,dB),...] (relative)"""
    f, p = signal.welch(mono(x), SR, nperseg=4096); d = 10 * np.log10(p + 1e-14); c = np.geomspace(lo, hi, 24); m = np.array([d[(f > q / 1.2) & (f < q * 1.2)].mean() for q in c]); t = np.interp(np.log(c), np.log([z[0] for z in target]), [z[1] for z in target]); g = (t - t.mean()) - (m - m.mean()); g = np.clip(g * amt, -lim, lim)
    h = minphase_ir(np.concatenate([[20], c, [20000]]), np.concatenate([[g[0]], g, [g[-1]]]), 1024); return conv(x, h)[:len(x)]


# ------------------------------------------------------------------ loudness of short sounds and the registry
def mom(x, win=.10):
    """maximum K-weighted level in a short window (dB) - perceived loudness of an effect"""
    y = signal.sosfilt(dsp._KW, stereo(x), axis=0); p = (y ** 2).sum(1); n = min(sec(win), len(p)); c = np.concatenate([[0], np.cumsum(p)]); return -0.691 + 10 * math.log10(max((c[n:] - c[:-n]).max() / n, 1e-12))


class Reg:
    """masters + metadata. lvl = wanted loudness in the game mix (100 ms K-weighted dB at minDist); the manifest gain is derived from it."""
    def __init__(s, name): s.name = name; s.d = {}; s.only = None
    @staticmethod
    def _src():
        """clips read since the last sound; when nothing new was read, everything the same recipe function has read so far (banks are shared)"""
        f = sys._getframe(2)
        while f.f_code.co_name.startswith('<'): f = f.f_back
        g = _CUR.setdefault('by', {}).setdefault(f.f_code.co_name, set()); new = set(_CUR['src']); g |= new; _CUR['src'] = set(); return sorted(new or g)

    def put(s, id, xs, cat, lvl=-20., loop=False, min=2., max=60., note='', bed=False, kbps=None, peak=-1.5, eqv=True, tight=None, **extra):
        xs = xs if isinstance(xs, (list, tuple)) else [xs]; xs = [np.asarray(x, float) for x in xs]; fs = []
        if not loop and (tight if tight is not None else cat in ('foot', 'impact', 'combat', 'gun')): xs = [lead(x, -21., .006) if x.ndim == 1 else x for x in xs]                 # no silence before the attack
        m = [mom(x) for x in xs]; tgt = float(np.median(m)); src = s._src()
        if eqv and len(xs) > 1: xs = [x * db(np.clip(tgt - q, -36, 36)) for x, q in zip(xs, m)]
        pk = np.max([np.abs(x).max() for x in xs]) if len(xs) else 1; g = db(peak) / (pk + 1e-12)
        if not loop and tgt + 20 * math.log10(g) < -24:                     # very spiky material: soften peaks a little so that it uses the codec range
            xs = [limiter(x * g * db(5), peak) for x in xs]; g = 1.0
        xs = [x * g for x in xs]; lv = float(np.median([mom(x) for x in xs])); gain = db(lvl - lv); sub = 'amb' if bed else 'sfx'
        for k, x in enumerate(xs):
            nm = id if len(xs) == 1 else f'{id}_{k + 1}'; n = len(x); e = {}
            if loop:                                                       # 100 ms of the period before and after, so encoder/decoder edges never matter
                p = ms(100); reps = int(math.ceil(p / n)); T = np.concatenate([x] * (2 * reps + 1)); x2 = T[reps * n - p:(reps + 1) * n + p]; e = dict(loopStart=round(p / SR, 6), loopEnd=round((p + n) / SR, 6))
            else: x2 = x
            sf.write(f'{MA}/{sub}/{nm}.wav', x2.astype(np.float32), SR, subtype='FLOAT'); fs.append(dict(name=f'{sub}/{nm}', dur=round(len(x2) / SR, 4), ch=1 if x.ndim == 1 else 2, **e))
        s.d[id] = dict(id=id, files=fs, loop=loop, gain=round(float(gain), 4), category=cat, minDist=min, maxDist=max, note=note, kbps=kbps, src=src, lvl=lvl, **extra); return s
    def save(s):
        for q in os.listdir(RG):                                             # an id has one owner: the builder that made it last
            if q.endswith('.json') and q != s.name + '.json':
                d = json.load(open(f'{RG}/{q}')); k = [i for i in d if i in s.d]
                if k: [d.pop(i) for i in k]; json.dump(d, open(f'{RG}/{q}', 'w'), ensure_ascii=False, indent=0); print('taken over from', q[:-5], *k)
        p = f'{RG}/{s.name}.json'; old = json.load(open(p)) if os.path.exists(p) and s.only else {}; old.update(s.d); json.dump(old, open(p, 'w'), ensure_ascii=False, indent=0); print(s.name, len(s.d), 'sounds,', sum(len(v['files']) for v in s.d.values()), 'files')


def sheet(items, path, cols=6, fmax=16000, size=(300, 150)):
    """contact sheet of spectrograms: items = [(title, x)]"""
    from PIL import Image, ImageDraw
    import matplotlib; cm = matplotlib.colormaps['magma']; rows = (len(items) + cols - 1) // cols; W, H = size; im = Image.new('RGB', (cols * W, rows * (H + 14)), (20, 20, 24)); dr = ImageDraw.Draw(im)
    for k, (t, x) in enumerate(items):
        x = mono(x); n = 1024; hop = max(64, len(x) // (W * 2)); x = np.pad(x, (0, n)); f, tt, S = signal.stft(x, SR, nperseg=n, noverlap=max(0, n - hop) if hop < n else 0, boundary=None); S = 20 * np.log10(np.abs(S) + 1e-7); y = np.geomspace(50, fmax, H - 26)[::-1]; ix = np.clip((y / (SR / 2) * (n / 2)).astype(int), 0, n // 2); S = S[ix]; S = S[:, np.linspace(0, S.shape[1] - 1, W - 6).astype(int)]; v = np.clip((S - S.max() + 78) / 78, 0, 1); px = (cm(v)[..., :3] * 255).astype(np.uint8)
        X, Y = (k % cols) * W + 3, (k // cols) * (H + 14) + 12; im.paste(Image.fromarray(px), (X, Y)); e = np.array([np.abs(q).max() if len(q) else 0 for q in np.array_split(x, W - 6)]); e = e / (e.max() + 1e-9)
        for i, q in enumerate(e): dr.line([(X + i, Y + H - 14 - 11 * q), (X + i, Y + H - 14 + 11 * q)], fill=(120, 200, 255))
        dr.text((X, Y - 12), f'{t} {len(x) / SR:.1f}s'[:52], fill=(255, 255, 255))
    im.save(path)
