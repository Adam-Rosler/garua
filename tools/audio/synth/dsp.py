"""GARUA synth workstation - DSP core (everything at 48 kHz, float64 mono arrays (n,) or stereo (n,2)).
Everything starts here as an oscillator, a noise source, a delay line or a bank of modes. The only recorded
material in the music are CC0 single notes: measured.py takes the partials of solo winds and strings from them,
ensemble.py layers them into string sections."""
import math
import numpy as np
from numba import njit
from scipy import signal, fft as sfft

SR = 48000
TWO_PI = 2.0 * math.pi


# ------------------------------------------------------------------ helpers
def db(x):
    return 10.0 ** (x / 20.0)


def to_db(x, eps=1e-12):
    return 20.0 * np.log10(np.maximum(np.abs(x), eps))


def ms(x):
    return int(round(x * SR / 1000.0))


def sec(x):
    return int(round(x * SR))


def stereo(x):
    return x if x.ndim == 2 else np.stack([x, x], 1)


def mono(x):
    return x if x.ndim == 1 else x.mean(1)


def pan(x, p):
    """equal-power pan, p in -1..1; accepts mono or stereo (stereo -> balance)"""
    a = (p + 1.0) * math.pi / 4.0
    l, r = math.cos(a), math.sin(a)
    if x.ndim == 1:
        return np.stack([x * l, x * r], 1)
    g = np.array([l, r]) * math.sqrt(2.0)
    return x * np.minimum(g, 1.0 + 0.0 * g)


def add_at(buf, x, i, g=1.0):
    """mix x into buf starting at sample i (clipped to the buffer)"""
    i = int(i)
    if i >= len(buf):
        return
    a = max(0, -i)
    n = min(len(x) - a, len(buf) - max(i, 0))
    if n <= 0:
        return
    s = max(i, 0)
    if buf.ndim == 2 and x.ndim == 1:
        buf[s:s + n] += (x[a:a + n] * g)[:, None]
    else:
        buf[s:s + n] += x[a:a + n] * g


def fade(x, fin=0.002, fout=0.005):
    x = x.copy()
    a, b = min(sec(fin), len(x) // 2), min(sec(fout), len(x) // 2)
    if a > 0:
        w = 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
        x[:a] = (x[:a].T * w).T
    if b > 0:
        w = 0.5 + 0.5 * np.cos(np.pi * np.arange(1, b + 1) / b)
        x[-b:] = (x[-b:].T * w).T
    return x


def lin(points, n):
    """piecewise-linear automation: points=[(sample, value), ...]"""
    p = sorted(points)
    return np.interp(np.arange(n), [q[0] for q in p], [q[1] for q in p])


def expseg(points, n):
    p = sorted(points)
    return np.exp(np.interp(np.arange(n), [q[0] for q in p], [math.log(max(q[1], 1e-9)) for q in p]))


def smooth_noise(n, rate, rng, order=3):
    """band-limited random control signal, ~unit std, `rate` in Hz"""
    m = max(8, int(n / SR * rate) + 8)
    pts = rng.standard_normal(m)
    x = np.linspace(2, m - 3, n)
    i = x.astype(np.int64)
    f = x - i
    a, b, c, d = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
    return ((-0.5 * a + 1.5 * b - 1.5 * c + 0.5 * d) * f ** 3 + (a - 2.5 * b + 2 * c - 0.5 * d) * f ** 2 + (-0.5 * a + 0.5 * c) * f + b)


# ------------------------------------------------------------------ filters
def sos(x, s):
    return signal.sosfilt(s, x, axis=0)


def lp(x, fc, order=2):
    return sos(x, signal.butter(order, min(fc, SR * 0.49), 'low', fs=SR, output='sos'))


def hp(x, fc, order=2):
    return sos(x, signal.butter(order, fc, 'high', fs=SR, output='sos'))


def bp(x, f1, f2, order=2):
    return sos(x, signal.butter(order, [f1, min(f2, SR * 0.49)], 'band', fs=SR, output='sos'))


def _rbj(kind, f, q, g=0.0):
    a = 10 ** (g / 40.0)
    w = TWO_PI * min(f, SR * 0.49) / SR
    c, s = math.cos(w), math.sin(w)
    al = s / (2 * q)
    if kind == 'peak':
        b = [1 + al * a, -2 * c, 1 - al * a]; d = [1 + al / a, -2 * c, 1 - al / a]
    elif kind == 'ls':
        r = 2 * math.sqrt(a) * al
        b = [a * ((a + 1) - (a - 1) * c + r), 2 * a * ((a - 1) - (a + 1) * c), a * ((a + 1) - (a - 1) * c - r)]
        d = [(a + 1) + (a - 1) * c + r, -2 * ((a - 1) + (a + 1) * c), (a + 1) + (a - 1) * c - r]
    elif kind == 'hs':
        r = 2 * math.sqrt(a) * al
        b = [a * ((a + 1) + (a - 1) * c + r), -2 * a * ((a - 1) + (a + 1) * c), a * ((a + 1) + (a - 1) * c - r)]
        d = [(a + 1) - (a - 1) * c + r, 2 * ((a - 1) - (a + 1) * c), (a + 1) - (a - 1) * c - r]
    elif kind == 'bp':
        b = [al, 0, -al]; d = [1 + al, -2 * c, 1 - al]
    elif kind == 'notch':
        b = [1, -2 * c, 1]; d = [1 + al, -2 * c, 1 - al]
    elif kind == 'lp':
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; d = [1 + al, -2 * c, 1 - al]
    elif kind == 'hp':
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; d = [1 + al, -2 * c, 1 - al]
    b = np.array(b) / d[0]; d = np.array(d) / d[0]
    return np.concatenate([b, d])[None, :]


def eq(x, *bands):
    """eq(x, ('peak',400,1.2,-3), ('hs',8000,.7,2), ('hp',80,.7)) - chained RBJ biquads"""
    s = np.concatenate([_rbj(b[0], b[1], b[2], b[3] if len(b) > 3 else 0.0) for b in bands], 0)
    return sos(x, s)


@njit(cache=True, fastmath=True)
def _svf(x, fc, q, mode):
    n = len(x); y = np.empty(n); ic1 = 0.0; ic2 = 0.0
    for i in range(n):
        g = math.tan(math.pi * min(fc[i], 22000.0) / 48000.0); k = 1.0 / q[i]
        a1 = 1.0 / (1.0 + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - ic2; v1 = a1 * ic1 + a2 * v3; v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2
        if mode == 0: y[i] = v2
        elif mode == 1: y[i] = v1 * k
        elif mode == 2: y[i] = x[i] - k * v1 - v2
        else: y[i] = x[i] - k * v1
    return y


def svf(x, fc, q=0.707, mode='lp'):
    n = len(x)
    f = np.broadcast_to(np.asarray(fc, float), (n,)).copy(); qq = np.broadcast_to(np.asarray(q, float), (n,)).copy()
    m = {'lp': 0, 'bp': 1, 'hp': 2, 'notch': 3}[mode]
    if x.ndim == 2:
        return np.stack([_svf(x[:, 0].copy(), f, qq, m), _svf(x[:, 1].copy(), f, qq, m)], 1)
    return _svf(np.ascontiguousarray(x, dtype=np.float64), f, qq, m)


@njit(cache=True, fastmath=True)
def _ladder(x, fc, res, drive):
    """4-pole transistor ladder (TPT, one-sample-delay-free linear solve + tanh input)"""
    n = len(x); y = np.empty(n); s1 = s2 = s3 = s4 = 0.0
    for i in range(n):
        g = math.tan(math.pi * min(fc[i], 20000.0) / 48000.0); G = g / (1 + g); k = 4.0 * res[i]
        S = (G * G * G * s1 + G * G * s2 + G * s3 + s4) / (1 + g)
        u = (x[i] * drive - k * S) / (1 + k * G * G * G * G)
        u = math.tanh(u)
        v = (u - s1) * G; a = v + s1; s1 = a + v
        v = (a - s2) * G; b = v + s2; s2 = b + v
        v = (b - s3) * G; c = v + s3; s3 = c + v
        v = (c - s4) * G; d = v + s4; s4 = d + v
        y[i] = d * (1.0 + 0.5 * k) / drive
    return y


def ladder(x, fc, res=0.3, drive=1.0):
    n = len(x)
    f = np.broadcast_to(np.asarray(fc, float), (n,)).copy(); r = np.broadcast_to(np.asarray(res, float), (n,)).copy()
    if x.ndim == 2:
        return np.stack([_ladder(x[:, 0].copy(), f, r, drive), _ladder(x[:, 1].copy(), f, r, drive)], 1)
    return _ladder(np.ascontiguousarray(x, dtype=np.float64), f, r, float(drive))


def minphase_ir(freqs, gains_db, n=2048):
    """minimum-phase FIR from a magnitude response given as breakpoints (Hz, dB)"""
    N = n * 8
    f = np.fft.rfftfreq(N, 1 / SR)
    lf = np.log10(np.maximum(f, 5.0))
    g = np.interp(lf, np.log10(np.maximum(freqs, 5.0)), gains_db)
    mag = np.log(np.maximum(10 ** (g / 20.0), 1e-6))
    full = np.concatenate([mag, mag[-2:0:-1]])
    c = np.fft.ifft(full).real
    w = np.zeros(N); w[0] = 1; w[1:N // 2] = 2; w[N // 2] = 1
    h = np.fft.ifft(np.exp(np.fft.fft(c * w))).real[:n]
    k = n // 4
    h[-k:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(k) / k)
    return h


def conv(x, h):
    """FFT convolution, same length as x + tail kept"""
    if x.ndim == 1 and h.ndim == 1:
        return signal.oaconvolve(x, h)
    x2, h2 = stereo(x), stereo(h)
    return np.stack([signal.oaconvolve(x2[:, c], h2[:, c]) for c in range(2)], 1)


# ------------------------------------------------------------------ oscillators
def _tables(kind, size=4096, levels=11):
    t = np.zeros((levels, size + 1))
    k0 = np.arange(1, 1025)
    if kind == 'saw': a = 2 / np.pi / k0 * (-1.0) ** (k0 + 1); ph = 0
    elif kind == 'square': a = np.where(k0 % 2 == 1, 4 / np.pi / k0, 0.0); ph = 0
    elif kind == 'tri': a = np.where(k0 % 2 == 1, 8 / np.pi ** 2 / k0 ** 2 * (-1.0) ** ((k0 - 1) // 2), 0.0); ph = 0
    else: a = np.asarray(kind, float); a = np.pad(a, (0, max(0, 1024 - len(a))))[:1024]; ph = 0
    for l in range(levels):
        H = 1024 >> l
        spec = np.zeros(size // 2 + 1, complex)
        spec[1:H + 1] = -1j * a[:H] * size / 2
        w = np.fft.irfft(spec, size)
        t[l, :size] = w; t[l, size] = w[0]
    return t


_TAB = {}


def table(kind):
    key = kind if isinstance(kind, str) else tuple(np.round(kind, 5))
    if key not in _TAB:
        _TAB[key] = _tables(kind)
    return _TAB[key]


@njit(cache=True, fastmath=True)
def _wt(f, tab, ph0):
    n = len(f); out = np.empty(n); size = tab.shape[1] - 1; L = tab.shape[0] - 1; ph = ph0 % 1.0
    for i in range(n):
        fr = abs(f[i])
        x = fr * 1024.0 / 23000.0
        lv = 0.0
        if x > 1.0: lv = math.log2(x)
        l0 = int(math.ceil(lv))
        if l0 > L: l0 = L
        p = ph * size; j = int(p); r = p - j
        out[i] = tab[l0, j] + (tab[l0, j + 1] - tab[l0, j]) * r
        ph += f[i] / 48000.0
        ph -= math.floor(ph)
    return out


def osc(f, kind='saw', n=None, phase=0.0):
    f = np.asarray(f, float)
    if f.ndim == 0:
        f = np.full(n, float(f))
    return _wt(np.ascontiguousarray(f), table(kind), float(phase))


def pulse(f, width=0.5, n=None, phase=0.0):
    """band-limited pulse of (time varying) width = difference of two saws"""
    f = np.asarray(f, float)
    if f.ndim == 0:
        f = np.full(n, float(f))
    a = _wt(np.ascontiguousarray(f), table('saw'), float(phase))
    w = np.broadcast_to(np.asarray(width, float), f.shape)
    ph = (phase + np.concatenate([[0], np.cumsum(f)[:-1]]) / SR + w)
    return a - _wt_phase(ph - np.floor(ph), f.copy(), table('saw')) + 0.0


@njit(cache=True, fastmath=True)
def _wt_phase(ph, f, tab):
    n = len(f); out = np.empty(n); size = tab.shape[1] - 1; L = tab.shape[0] - 1
    for i in range(n):
        x = abs(f[i]) * 1024.0 / 23000.0
        l0 = int(math.ceil(math.log2(x))) if x > 1.0 else 0
        if l0 > L: l0 = L
        p = ph[i] * size; j = int(p); r = p - j
        out[i] = tab[l0, j] + (tab[l0, j + 1] - tab[l0, j]) * r
    return out


def sine(f, n=None, phase=0.0):
    f = np.asarray(f, float)
    if f.ndim == 0:
        return np.sin(TWO_PI * (f * np.arange(n) / SR + phase))
    return np.sin(TWO_PI * (np.concatenate([[0], np.cumsum(f)[:-1]]) / SR + phase))


def phase_of(f):
    return np.concatenate([[0], np.cumsum(f)[:-1]]) / SR


def supersaw(f, n, voices=7, detune=0.012, rng=None, spread=0.9):
    """stereo detuned saw stack; f scalar or (n,)"""
    rng = rng or np.random.default_rng(0)
    f = np.broadcast_to(np.asarray(f, float), (n,))
    out = np.zeros((n, 2))
    d = np.linspace(-1, 1, voices)
    for i, q in enumerate(d):
        g = 1.0 if abs(q) < 1e-6 else 0.75
        w = osc(f * (1 + detune * (abs(q) ** 1.3) * np.sign(q)), 'saw', phase=rng.random())
        p = spread * (q if i % 2 == 0 else -q)
        out += pan(w * g, p)
    return out / math.sqrt(voices)


def noise(n, rng):
    return rng.standard_normal(n)


def pink(n, rng):
    X = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1] if n > 1 else 1
    x = np.fft.irfft(X / np.sqrt(np.maximum(f, 10.0)), n)
    return x / (x.std() + 1e-12)


def shaped_noise(n, freqs, gains_db, rng):
    """gaussian noise with an arbitrary spectrum (log-frequency breakpoints), unit rms"""
    m = sfft.next_fast_len(n)
    X = np.fft.rfft(rng.standard_normal(m))
    f = np.fft.rfftfreq(m, 1 / SR)
    g = np.interp(np.log10(np.maximum(f, 1.0)), np.log10(np.maximum(freqs, 1.0)), gains_db)
    x = np.fft.irfft(X * 10 ** (g / 20.0), m)[:n]
    return x / (x.std() + 1e-12)


# ------------------------------------------------------------------ envelopes
def adsr(n_on, a=0.005, d=0.1, s=0.7, r=0.1, n_total=None, curve=4.0):
    """exponential-ish ADSR: n_on samples gate, then release; returns array of n_on + release"""
    na, nd, nr = max(1, sec(a)), max(1, sec(d)), max(1, sec(r))
    e = np.empty(n_on + nr)
    t = np.arange(n_on)
    att = (1 - np.exp(-curve * np.minimum(t, na) / na)) / (1 - math.exp(-curve))
    dec = s + (1 - s) * np.exp(-curve * np.maximum(t - na, 0) / nd)
    e[:n_on] = np.where(t < na, att, dec)
    last = e[n_on - 1] if n_on > 0 else 0.0
    tr = np.arange(nr)
    k = (np.exp(-curve * tr / nr) - math.exp(-curve)) / (1 - math.exp(-curve))
    e[n_on:] = last * k
    if n_total is not None:
        e = np.pad(e, (0, max(0, n_total - len(e))))[:n_total]
    return e


def decay(n, t60):
    return np.exp(-6.907755 * np.arange(n) / (t60 * SR))


# ------------------------------------------------------------------ modal bank
@njit(cache=True, fastmath=True)
def _modes(n, w, a, ph, d1, d2, mix, att):
    out = np.zeros(n)
    for k in range(len(w)):
        cr = math.cos(w[k]); ci = math.sin(w[k])
        x = math.cos(ph[k]); y = math.sin(ph[k])
        e1 = a[k] * (1 - mix[k]); e2 = a[k] * mix[k]
        g1 = d1[k]; g2 = d2[k]
        at = 1.0 if att[k] <= 0 else 0.0; ag = 1.0 - math.exp(-1.0 / max(att[k], 1.0))
        for i in range(n):
            if at < 0.99999: at += (1.0 - at) * ag
            out[i] += (e1 + e2) * y * at
            t = x * cr - y * ci; y = x * ci + y * cr; x = t
            e1 *= g1; e2 *= g2
            if (i & 1023) == 0 and e1 + e2 < 1e-8: break
    return out


def modes(n, freqs, amps, t60, t60b=None, mix=0.0, phases=None, attack=0.0):
    """sum of exponentially decaying sines. t60 (s) per mode; optional second-stage decay t60b with weight mix"""
    f = np.atleast_1d(np.asarray(freqs, float)); k = len(f)
    a = np.broadcast_to(np.asarray(amps, float), (k,)).copy()
    t1 = np.broadcast_to(np.asarray(t60, float), (k,)).copy()
    t2 = np.broadcast_to(np.asarray(t60 if t60b is None else t60b, float), (k,)).copy()
    mx = np.broadcast_to(np.asarray(mix, float), (k,)).copy()
    ph = np.zeros(k) if phases is None else np.broadcast_to(np.asarray(phases, float), (k,)).copy()
    at = np.broadcast_to(np.asarray(attack, float) * SR, (k,)).copy()
    ok = f < SR * 0.48
    f, a, t1, t2, mx, ph, at = f[ok], a[ok], t1[ok], t2[ok], mx[ok], ph[ok], at[ok]
    g = lambda t: np.exp(-6.907755 / (np.maximum(t, 1e-4) * SR))
    return _modes(int(n), TWO_PI * f / SR, a, ph, g(t1), g(t2), mx, at)


# ------------------------------------------------------------------ dynamics
@njit(cache=True, fastmath=True)
def _comp_gain(level_db, thr, ratio, knee, att, rel):
    n = len(level_db); g = np.empty(n); s = 0.0
    ca = math.exp(-1.0 / (att * 48000.0)); cr = math.exp(-1.0 / (rel * 48000.0))
    for i in range(n):
        o = level_db[i] - thr
        if 2 * o < -knee: r = 0.0
        elif 2 * abs(o) <= knee: r = (1 / ratio - 1) * (o + knee / 2) ** 2 / (2 * knee)
        else: r = (1 / ratio - 1) * o
        c = ca if r < s else cr
        s = c * s + (1 - c) * r
        g[i] = s
    return g


def comp(x, thr=-18.0, ratio=3.0, att=0.01, rel=0.12, knee=6.0, makeup=0.0, side=None, mix=1.0):
    d = side if side is not None else x
    d = np.abs(d) if d.ndim == 1 else np.abs(d).max(1)
    d = _rms_env(np.ascontiguousarray(d), 0.003)
    g = _comp_gain(to_db(d), thr, ratio, knee, att, rel)
    k = 10 ** ((g + makeup) / 20.0)
    y = (x.T * k).T
    return y if mix >= 1 else y * mix + x * (1 - mix)


@njit(cache=True, fastmath=True)
def _rms_env(x, t):
    n = len(x); y = np.empty(n); s = 0.0; c = math.exp(-1.0 / (t * 48000.0))
    for i in range(n):
        s = c * s + (1 - c) * x[i] * x[i]
        y[i] = math.sqrt(s)
    return y


@njit(cache=True, fastmath=True)
def env_follow(x, att, rel):
    n = len(x); y = np.empty(n); s = 0.0
    ca = math.exp(-1.0 / (att * 48000.0)); cr = math.exp(-1.0 / (rel * 48000.0))
    for i in range(n):
        v = abs(x[i]); c = ca if v > s else cr
        s = c * s + (1 - c) * v; y[i] = s
    return y


def true_peak(x, os=4):
    u = signal.resample_poly(x, os, 1, axis=0)
    return float(np.abs(u).max())


def limiter(x, ceiling_db=-1.0, look=0.004, rel=0.12, os=4):
    """look-ahead true-peak limiter (oversampled detector, FIR-smoothed gain, two-stage release)"""
    c = db(ceiling_db)
    pk = np.abs(signal.resample_poly(x, os, 1, axis=0))
    if pk.ndim == 2: pk = pk.max(1)
    m = len(pk) // os
    pk = pk[:m * os].reshape(m, os).max(1)
    pk = np.pad(pk, (0, max(0, len(x) - m)))[:len(x)]
    need = np.minimum(1.0, c * 0.997 / np.maximum(pk, 1e-9))
    L = max(8, sec(look))
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, 2 * L + 1)
    g = _release(g, rel)
    w = np.hanning(2 * L + 3)[1:-1]; w /= w.sum()
    g = np.convolve(np.pad(g, (L, L), mode='edge'), w, 'valid')
    g = np.minimum(g, 1.0)
    return (x.T * g).T


@njit(cache=True, fastmath=True)
def _release(g, rel):
    n = len(g); y = np.empty(n); s = 1.0; c = math.exp(-1.0 / (rel * 48000.0))
    for i in range(n):
        s = g[i] if g[i] < s else 1.0 - (1.0 - s) * c
        if s > g[i]: s = g[i] if g[i] < s and False else min(s, g[i])
        y[i] = s
    return y


def gate_env(n, on, off, a=0.003, r=0.02):
    e = np.zeros(n); e[on:off] = 1
    return np.convolve(e, np.ones(max(1, sec(a))) / max(1, sec(a)), 'same')


# ------------------------------------------------------------------ saturation
def _os(x, fn, os=4):
    u = signal.resample_poly(x, os, 1, axis=0)
    return signal.resample_poly(fn(u), 1, os, axis=0)[:len(x)]


def tanh_sat(x, drive=2.0, bias=0.0, os=4):
    b = math.tanh(bias)
    k = drive * (1 - b * b)
    return _os(x, lambda u: (np.tanh(u * drive + bias) - b) / k, os)


def tube(x, drive=3.0, os=4):
    """asymmetric triode-ish curve: soft on the positive side, harder on the negative"""
    def f(u):
        v = u * drive
        return np.where(v >= 0, 1 - np.exp(-np.abs(v)), -(1 - np.exp(-np.abs(v) * 1.35)) / 1.12) / drive
    y = _os(x, f, os)
    return hp(y, 12, 1)


def tape(x, drive=1.4, hiss=0.0, rng=None):
    """pre-emphasis -> soft saturation -> de-emphasis, head bump"""
    e = eq(x, ('hs', 4000, 0.6, 5.0))
    y = _os(e, lambda u: np.tanh(u * drive) / np.tanh(drive) if drive > 0.01 else u, 4)
    y = eq(y, ('hs', 4000, 0.6, -5.4), ('peak', 65, 0.9, 1.2))
    if hiss and rng is not None:
        y = y + eq(rng.standard_normal(y.shape), ('hs', 5000, .7, 3)) * hiss
    return y


# ------------------------------------------------------------------ delay-based effects
@njit(cache=True, fastmath=True)
def _vdelay(x, d):
    """fractional variable delay read (4-point Lagrange), d in samples"""
    n = len(x); y = np.zeros(n)
    for i in range(n):
        p = i - d[i]; j = int(math.floor(p)); f = p - j
        if j < 1 or j + 2 >= n:
            continue
        a, b, c, e = x[j - 1], x[j], x[j + 1], x[j + 2]
        y[i] = (-f * (f - 1) * (f - 2) / 6) * a + ((f + 1) * (f - 1) * (f - 2) / 2) * b + (-(f + 1) * f * (f - 2) / 2) * c + ((f + 1) * f * (f - 1) / 6) * e
    return y


def vdelay(x, d):
    d = np.asarray(d, float)
    if x.ndim == 2:
        if d.ndim == 1: d = np.stack([d, d], 1)
        return np.stack([_vdelay(x[:, c].copy(), d[:, c].copy()) for c in range(2)], 1)
    return _vdelay(np.ascontiguousarray(x, dtype=np.float64), np.ascontiguousarray(d))


def chorus(x, rate=0.6, depth=2.5, base=12.0, mix=0.4, voices=2, seed=0):
    """stereo chorus; depth/base in ms"""
    x = stereo(x); n = len(x); t = np.arange(n) / SR; out = np.zeros_like(x)
    rng = np.random.default_rng(seed)
    for v in range(voices):
        for c in range(2):
            ph = v / voices + c * 0.25 + rng.random() * 0.1
            r = rate * (1 + 0.17 * v)
            d = (base * (1 + .23 * v) + depth * np.sin(TWO_PI * (r * t + ph))) * SR / 1000
            out[:, c] += _vdelay(x[:, c].copy(), d)
    return x * (1 - mix * 0.5) + out * mix / math.sqrt(voices)


def wow(x, depth_ms=1.2, rate=0.55, flutter=0.08, seed=0):
    """tape/vinyl speed instability"""
    n = len(x); rng = np.random.default_rng(seed); t = np.arange(n) / SR
    d = depth_ms * (0.6 * np.sin(TWO_PI * rate * t) + 0.5 * smooth_noise(n, 0.8, rng)) + flutter * smooth_noise(n, 9, rng)
    d = (d - d.min() + 2.0) * SR / 1000
    return vdelay(x, d)


@njit(cache=True, fastmath=True)
def _echo(x, delay, fb, lpc, hpc, drive, mod):
    n = len(x); m = int(delay.max() + 4000); buf = np.zeros(m); y = np.empty(n); s = 0.0; h = 0.0; w = 0
    for i in range(n):
        d = delay[i] + mod[i]
        p = w - d
        while p < 0: p += m
        j = int(p); f = p - j
        v = buf[j % m] * (1 - f) + buf[(j + 1) % m] * f
        s += lpc * (v - s); h += hpc * (s - h); v = s - h
        y[i] = v
        buf[w] = math.tanh((x[i] + v * fb) * drive) / drive
        w += 1
        if w == m: w = 0
    return y


def echo(x, time, fb=0.4, lpf=3500.0, hpf=180.0, drive=1.0, wow_ms=0.4, seed=0):
    """tape-style feedback echo, returns wet only; time in s"""
    n = len(x); rng = np.random.default_rng(seed)
    d = np.full(n, time * SR)
    mod = smooth_noise(n, 1.1, rng) * wow_ms * SR / 1000 * 0.5
    a = 1 - math.exp(-TWO_PI * lpf / SR); b = 1 - math.exp(-TWO_PI * hpf / SR)
    if x.ndim == 1:
        return _echo(np.ascontiguousarray(x, dtype=np.float64), d, fb, a, b, drive, mod)
    return np.stack([_echo(x[:, c].copy(), d, fb, a, b, drive, mod) for c in range(2)], 1)


def pingpong(x, time, fb=0.45, lpf=4500., hpf=250.):
    """stereo ping-pong, wet only"""
    m = mono(x); n = len(m)
    e = echo(m, time * 2, fb * fb, lpf, hpf)
    l = np.concatenate([np.zeros(0), e])
    d = sec(time)
    first = np.concatenate([np.zeros(d), m])[:n]
    a = lp(hp(first, hpf, 1), lpf, 1)
    left = a + np.concatenate([np.zeros(d), e * 1.0])[:n] * fb
    right = e
    return np.stack([left, right], 1)


@njit(cache=True, fastmath=True)
def _phaser(x, f, fb, stages):
    n = len(x); y = np.empty(n); z = np.zeros(stages); last = 0.0
    for i in range(n):
        t = math.tan(math.pi * f[i] / 48000.0); a = (t - 1) / (t + 1)
        v = x[i] + last * fb
        for k in range(stages):
            o = a * v + z[k]; z[k] = v - a * o; v = o
        last = v; y[i] = v
    return y


def phaser(x, rate=0.3, lo=300., hi=2200., fb=0.4, stages=6, mix=0.5):
    x = stereo(x); n = len(x); t = np.arange(n) / SR; out = np.empty_like(x)
    for c in range(2):
        f = np.exp(np.log(lo) + (np.log(hi) - np.log(lo)) * (0.5 + 0.5 * np.sin(TWO_PI * (rate * t + c * 0.25))))
        out[:, c] = _phaser(x[:, c].copy(), f, fb, stages)
    return x * (1 - mix) + out * mix


def tremolo(x, rate=5.5, depth=0.5, stereo_ph=0.0, shape=1.0):
    n = len(x); t = np.arange(n) / SR
    def lfo(p):
        s = np.sin(TWO_PI * (rate * t + p))
        return 1 - depth * (0.5 - 0.5 * np.tanh(s * shape) / math.tanh(shape))
    if x.ndim == 1 and stereo_ph == 0:
        return x * lfo(0)
    x = stereo(x)
    return np.stack([x[:, 0] * lfo(0), x[:, 1] * lfo(stereo_ph)], 1)


def leslie(x, fast=None, n=None):
    """rotary speaker: crossover 800 Hz, horn doppler+AM, drum AM. fast: (n,) 0..1 speed control"""
    x = mono(x); n = len(x)
    sp = np.full(n, 0.0) if fast is None else np.broadcast_to(np.asarray(fast, float), (n,))
    fh = 0.8 + 5.9 * _slew(sp.copy(), 0.9); fd = 0.67 + 5.0 * _slew(sp.copy(), 2.6)
    ph, pd = phase_of(fh), phase_of(fd)
    lo = lp(x, 800, 2); hi = x - lo
    hi = eq(hi, ('peak', 2200, 0.8, 3), ('hs', 6000, .7, -5))
    out = np.zeros((n, 2))
    for c, a in enumerate((-0.18, 0.18)):
        s = np.sin(TWO_PI * (ph + a)); k = np.cos(TWO_PI * (ph + a))
        d = (0.45 + 0.30 * s) * SR / 1000 + 4
        h = _vdelay(hi, d) * (0.62 + 0.38 * k)
        q = np.cos(TWO_PI * (pd + a * 1.3))
        out[:, c] = h + lo * (0.8 + 0.2 * q)
    return out


@njit(cache=True, fastmath=True)
def _slew(x, t):
    n = len(x); y = np.empty(n); s = x[0]; c = math.exp(-1.0 / (t * 48000.0))
    for i in range(n):
        s = c * s + (1 - c) * x[i]; y[i] = s
    return y


def wah(x, ctrl, lo=380., hi=2100., q=4.5, mix=1.0):
    f = lo * (hi / lo) ** np.clip(ctrl, 0, 1)
    y = svf(x, f, q, 'bp') * 2.2
    return y * mix + x * (1 - mix)


# ------------------------------------------------------------------ reverbs (all impulse responses synthesised)
_IRC = {}


def _band_noise_ir(n, t60s, centers, rng):
    """(n,) noise whose octave bands decay with individual T60s"""
    m = sfft.next_fast_len(n)
    X = np.fft.rfft(rng.standard_normal(m)); f = np.fft.rfftfreq(m, 1 / SR)
    lf = np.log2(np.maximum(f, 10)); lc = np.log2(np.asarray(centers, float))
    out = np.zeros(n); t = np.arange(n) / SR
    for i in range(len(lc)):
        w = np.zeros_like(lf)
        l = lc[i - 1] if i > 0 else -99; r = lc[i + 1] if i + 1 < len(lc) else 99
        up = np.clip((lf - l) / (lc[i] - l), 0, 1) if i > 0 else np.ones_like(lf)
        dn = np.clip((r - lf) / (r - lc[i]), 0, 1) if i + 1 < len(lc) else np.ones_like(lf)
        w = np.sin(np.pi / 2 * np.where(lf < lc[i], up, dn)) ** 2
        b = np.fft.irfft(X * w, m)[:n]
        out += b * 10 ** (-3 * t / t60s[i])
    return out


def _early(room, src, lis, n, absorb=0.25, order=4, hf=6000.):
    """image-source early reflections for two ears in a shoebox (metres)"""
    out = np.zeros((n, 2)); L = np.array(room, float)
    R = range(-order, order + 1)
    for ear in range(2):
        e = np.array(lis, float) + np.array([(-0.12 if ear == 0 else 0.12), 0, 0])
        for ix in R:
            for iy in R:
                for iz in R:
                    k = abs(ix) + abs(iy) + abs(iz)
                    if k == 0 or k > order: continue
                    im = np.array([ix, iy, iz]) * L + np.where(np.array([ix, iy, iz]) % 2 == 0, src, L - src)
                    d = np.linalg.norm(im - e); i = d / 343.0 * SR
                    j = int(i)
                    if j + 1 >= n: continue
                    g = (1 - absorb) ** k / d
                    fr = i - j
                    s = -1 if (k % 2 and False) else 1
                    out[j, ear] += g * (1 - fr) * s; out[j + 1, ear] += g * fr * s
    return lp(out, hf, 1)


def make_ir(kind='hall', seed=1, **kw):
    """synthesised stereo impulse responses, peak-energy normalised (sum of squares = 1)"""
    key = (kind, seed, tuple(sorted(kw.items())))
    if key in _IRC: return _IRC[key]
    rng = np.random.default_rng(seed * 7919 + 13)
    P = dict(
        room=dict(t=.45, room=(5.2, 6.8, 2.8), pre=.004, er=.9, hf=.45, lf=1.0),
        studio=dict(t=.28, room=(4.2, 5.5, 2.7), pre=.002, er=1.1, hf=.5, lf=.9),
        club=dict(t=.75, room=(9, 13, 4.2), pre=.010, er=.7, hf=.5, lf=1.1),
        hall=dict(t=2.1, room=(19, 31, 12), pre=.022, er=.5, hf=.45, lf=1.15),
        chamber=dict(t=1.3, room=(8, 11, 5), pre=.012, er=.6, hf=.55, lf=1.05),
        church=dict(t=5.2, room=(17, 46, 19), pre=.035, er=.35, hf=.33, lf=1.05),
        plate=dict(t=1.7, room=None, pre=.002, er=0, hf=.6, lf=.8),
        bigplate=dict(t=2.9, room=None, pre=.015, er=0, hf=.55, lf=.8),
        street=dict(t=.9, room=(14, 60, 40), pre=.02, er=1.0, hf=.4, lf=.9),
        stairs=dict(t=2.4, room=(3, 6, 14), pre=.005, er=.6, hf=.6, lf=.8),
        carpark=dict(t=2.7, room=(28, 44, 2.9), pre=.008, er=.6, hf=.45, lf=1.0),
        small=dict(t=.32, room=(2.6, 3.1, 2.4), pre=.001, er=1.0, hf=.5, lf=.7),
    )[kind].copy(); P.update(kw)
    T = P['t']; n = sec(T * 1.35 + 0.1)
    c = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
    hf, lf = P['hf'], P['lf']
    t60 = [T * lf * .9, T * lf, T * (0.5 + .5 * lf), T, T, T * (0.35 + 0.65 * hf) + 0, T * hf * 1.05, T * hf * .6, T * hf * .32]
    ir = np.stack([_band_noise_ir(n, t60, c, rng) for _ in range(2)], 1)
    # slight mid correlation so the tail does not vanish in mono
    m = ir.mean(1, keepdims=True); ir = ir * 0.85 + m * 0.35
    on = max(8, sec(0.004 if P['room'] is None else min(0.04, 0.12 * T)))
    ir[:on] *= (np.linspace(0.15 if P['room'] else .7, 1, on) ** 1.2)[:, None]
    ir = ir / np.sqrt((ir ** 2).sum() / 2)
    if P['room'] is not None and P['er'] > 0:
        L = P['room']; src = np.array([L[0] * .42, L[1] * .3, min(1.4, L[2] * .4)]); lis = np.array([L[0] * .55, L[1] * .68, min(1.6, L[2] * .5)])
        e = _early(L, src, lis, n)
        i0 = np.argmax(np.abs(e).sum(1) > 0); e = np.concatenate([e[i0:], np.zeros((i0, 2))])
        e = e / np.sqrt((e ** 2).sum() / 2)
        ir = ir + e * P['er']
    ir = np.concatenate([np.zeros((sec(P['pre']), 2)), ir])
    ir = hp(ir, 60, 1)
    ir /= np.sqrt((ir ** 2).sum() / 2)
    _IRC[key] = ir
    return ir


def spring_ir(seed=1, springs=3, t60=2.2, fc=4300., n=None):
    """dispersive spring-tank reverb built in the frequency domain (chirped echoes = the famous 'drip')"""
    key = ('spring', seed, springs, t60, fc)
    if key in _IRC: return _IRC[key]
    rng = np.random.default_rng(seed + 77)
    n = sec(t60 * 1.3); N = sfft.next_fast_len(n * 2); f = np.fft.rfftfreq(N, 1 / SR); df = f[1]
    out = np.zeros((n, 2))
    for ch in range(2):
        H = np.zeros(len(f), complex)
        for s in range(springs):
            T0 = 0.0335 + 0.0075 * s + 0.0011 * ch + rng.uniform(-.0006, .0006)
            fcs = fc * (1 + 0.07 * (s - 1) + 0.01 * ch)
            x = np.clip(f / fcs, 0, 0.9995)
            tau = T0 / np.sqrt(1 - x ** 2.0)
            ph = -TWO_PI * np.cumsum(tau) * df
            mag = np.where(f < fcs * 0.999, 1.0, 0.0) * 1 / (1 + (90 / np.maximum(f, 1)) ** 4) * 1 / np.sqrt(1 + (f / (fcs * .8)) ** 4)
            r = 10 ** (-3 * 2 * T0 / t60)
            for k in range(1, int(t60 / (2 * T0)) + 2):
                m = 2 * k - 1
                H += mag ** (0.35 * m ** .5 + .65) * (-r) ** (k - 1) * np.exp(1j * ph * m) * (1 + 0.15 * rng.standard_normal())
        h = np.fft.irfft(H, N)[:n]
        dif = _band_noise_ir(n, [t60 * .6] * 5 + [t60 * .5, t60 * .3, .1, .05], [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000], rng)
        dif *= (1 - np.exp(-np.arange(n) / (0.05 * SR)))
        h = h / np.sqrt((h ** 2).sum()) + 0.28 * dif / np.sqrt((dif ** 2).sum())
        out[:, ch] = h
    out *= np.minimum(1, np.linspace(6, 0, n))[:, None]
    out = hp(out, 110, 2)
    out /= np.sqrt((out ** 2).sum() / 2)
    _IRC[key] = out
    return out


def reverb(x, ir, wet=1.0, keep=None):
    """wet-only convolution; keep = output length (default same as input)"""
    y = conv(stereo(x), ir) * wet
    n = len(x) if keep is None else keep
    if len(y) < n: y = np.pad(y, ((0, n - len(y)), (0, 0)))
    return y[:n]


# ------------------------------------------------------------------ loudness (ITU-R BS.1770-4)
_KW = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585],
                [1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]])


def _blocks(x, block=0.4, hop=0.1):
    x = x[:, None] if x.ndim == 1 else x
    y = signal.sosfilt(_KW, x, axis=0) ** 2
    c = np.concatenate([np.zeros((1, y.shape[1])), np.cumsum(y, 0)])
    b, h = sec(block), sec(hop)
    if len(x) < b: return np.array([y.mean(0).sum()])
    i = np.arange(0, len(x) - b + 1, h)
    return ((c[i + b] - c[i]) / b).sum(1)


def lufs(x):
    """integrated loudness (mono files are measured as mono = one channel)"""
    z = _blocks(x); l = -0.691 + 10 * np.log10(np.maximum(z, 1e-12))
    a = z[l > -70]
    if len(a) == 0: return -120.0
    g = -0.691 + 10 * np.log10(a.mean()) - 10
    a = z[(l > -70) & (l > g)]
    return float(-0.691 + 10 * np.log10(a.mean())) if len(a) else -120.0


def lufs_short(x, win=3.0, hop=0.5):
    z = _blocks(x, win, hop)
    return -0.691 + 10 * np.log10(np.maximum(z, 1e-12))


def lra(x):
    l = lufs_short(x, 3.0, 0.1); l = l[l > -70]
    if len(l) < 4: return 0.0
    m = 10 * np.log10(np.mean(10 ** (l / 10))) - 20
    l = l[l > m]
    return float(np.percentile(l, 95) - np.percentile(l, 10)) if len(l) else 0.0


def norm_lufs(x, target=-14.0, ceiling=-1.0):
    return x * db(target - lufs(x))


def width(x, w):
    m = x.mean(1, keepdims=True)
    return m + (x - m) * w


def mono_low(x, fc=120.):
    """keep the low end in the centre"""
    s = (x[:, 0] - x[:, 1]) * 0.5; m = x.mean(1)
    s = hp(s, fc, 2)
    return np.stack([m + s, m - s], 1)
