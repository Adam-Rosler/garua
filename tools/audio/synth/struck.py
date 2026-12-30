"""Struck, plucked and wind-fed keyboard instruments played from single notes of real ones (CC0, fetched by notes.py): upright piano, concert harp, pizzicato double
bass, vibraphone, marimba, glockenspiel, kalimba; accordion and pipe organ, held for as long as the score asks. Every recorded note is trimmed to its onset, tuned,
levelled to equal loudness and sorted by dynamic; a score note takes the nearest one (varispeed, cubic), the dynamic layer that fits its velocity, an own damper or
bellows. What is played - every line, voicing, rhythm and dynamic - comes from the scores in tools/audio/music. Without the notes the models in keys.py / strings.py play.

  struck.py build [kind ...]        -> assets_src/audio/notes/models/hit_<kind>.npz and a table"""
import glob, json, math, os, re, sys
import numpy as np
from numba import njit
if __package__ in (None, ''): sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))); __package__ = 'synth'
from .dsp import *
from . import dsp
from .measured import N, MD, NAMES, yin, lufs
from .ensemble import mavg, _play

# g: folder, hp: high-pass Hz, lay: dynamic mark in the file name -> velocity it stands for, L: longest note kept (s), rel: damper time constant (None: rings), cal: dB so that the level equals the synthetic model it replaces, ve: loudness exponent of velocity
SET = {
    'piano': dict(g='piano', hp=24, lay=dict(vl1=.42, vl2=.88), L=8., rel=.10, top=90, cal=10.5, ve=1.5, width=.8),
    'harp': dict(g='harp', hp=30, lay=dict(p=.35, mp=.42, mf=.55, f=.88), L=6., rel=.22, top=200, cal=18.5, ve=1.4, width=1.),
    'upright': dict(g='pizz', hp=33, lay=dict(v1=.62, v3=1.0), L=3.5, rel=.045, top=200, cal=15.2, ve=1.3, width=.5),
    'vibes': dict(g='vibes', hp=90, lay=dict(v1=.50, v2=.90), L=7., rel=.25, top=200, cal=4.5, ve=1.3, width=.9),
    'marimba': dict(g='marimba', hp=45, lay=dict(soft=.40, med=.65, loud=.92), L=3.5, rel=None, top=200, cal=0.1, ve=1.3, width=.9),
    'glock': dict(g='glock', hp=300, lay=dict(soft=.40, medium=.65, loud=.92), L=4., rel=None, top=200, cal=5.6, ve=1.3, width=.9),
    'kalimba': dict(g='kalimba', hp=60, lay={}, L=3.5, rel=None, top=200, cal=3.0, ve=1.3, width=.9),
}
HELD = {
    'tonewheel': dict(g='tonewheel', hp=40, cal=0., rel=.012, tail=False), 'accordion_master': dict(g='accordion_master', hp=70, cal=0., rel=.022, tail=False),
    'accordion': dict(g='accordion', hp=70, cal=5.3, rel=.022, tail=False), 'organ': dict(g='organ', hp=28, cal=-11.4, rel=.05, tail=True), 'organ_soft': dict(g='organ_soft', hp=28, cal=-16.1, rel=.05, tail=True), 'organ_pedal': dict(g='organ_pedal', hp=24, cal=-13.6, rel=.06, tail=True),
}
_C = {}


def available(kind): return os.path.exists(f'{MD}/hit_{kind}.npz') and not os.environ.get('GARUA_NO_MEASURED')


# ---------------------------------------------------------------- preparation
def load(path, hpf):
    import soundfile as sf
    x, sr = sf.read(path, always_2d=True); x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1)
    if sr != SR: g = math.gcd(sr, SR); x = signal.resample_poly(x, SR // g, sr // g, axis=0)
    return np.stack([hp(x[:, 0], hpf, 2), hp(x[:, 1], hpf, 2)], 1)


def name_pc(p):
    """pitch class and octave number written in a file name, e.g. ..._Cs2_v1..., ..._A-1.wav"""
    m = re.search(r'_([A-G])([#s]?)(-?\d)(?=[_.])', os.path.basename(p)); return None if not m else (NAMES[m[1]] + (1 if m[2] else 0), int(m[3]))


def peak_near(y, f, cents=90):
    """frequency of the strongest partial close to f (parabola on a zero-padded spectrum)"""
    n = 1 << 18; S = np.abs(np.fft.rfft(y * np.hanning(len(y)), n)); a, b = (int(f * 2 ** (c / 1200) * n / SR) for c in (-cents, cents)); i = a + int(np.argmax(S[a:b + 2])); l = np.log(S[i - 1:i + 2] + 1e-12); return (i + .5 * (l[0] - l[2]) / (l[0] - 2 * l[1] + l[2] + 1e-12)) * SR / n


def loud(x):
    """K-weighted level of the loudest 150 ms"""
    m = x.mean(1); w = ms(150); return max(lufs(m[i:i + w], False) for i in range(0, max(1, min(len(m), sec(1.2)) - w), ms(25)))


def trim_note(x, L):
    m = x.mean(1); e = np.sqrt(mavg(m ** 2, 240)); pk = e.max(); i = int(np.argmax(e > pk * .035)); a = max(0, i - ms(3)); at = int(np.argmax(e[a:] > .5 * pk)); fl = np.percentile(e[-min(len(e) // 6, SR // 2):], 20); w = np.sqrt(mavg(m ** 2, 4800))
    q = np.where(w > max(pk * 10 ** (-60 / 20), fl * 1.7))[0]; b = min(len(x), q[-1] + ms(120), a + sec(L)); y = x[a:b].copy(); k = min(len(y) // 3, ms(260)); y[-k:] *= (np.cos(np.linspace(0, np.pi, k)) * .5 + .5)[:, None]; y[:ms(1)] *= np.linspace(0, 1, ms(1))[:, None]; return y, at


def octave(P, X, mel):
    """libraries number their octaves differently: which offset fits what is heard"""
    d = []
    for p, (y, at) in zip(P, X):
        q = name_pc(p); f = yin(y[at + ms(40):at + sec(1.3)].mean(1), 30., 2500.) if q else 0
        if f > 0: d.append((69 + 12 * math.log2(f / 440) - q[0]) / 12 - q[1])
    return int(round(np.median(d))) if d and not mel else 2


def build(kinds=None):
    os.makedirs(MD, exist_ok=True)
    for k, c in SET.items():
        if kinds and k not in kinds: continue
        P = sorted(glob.glob(f"{N}/{c['g']}/*.wav")); X = [trim_note(load(p, c['hp']), c['L']) for p in P]
        if not P: print(k, 'no notes'); continue
        of = octave(P, X, k in ('glock', 'marimba', 'vibes')); M = []; A = {}; dev = []
        for i, (p, (y, at)) in enumerate(zip(P, X)):
            pc, o = name_pc(p); nom = 12 * (o + of) + pc; f = 440 * 2 ** ((nom - 69) / 12); z = y[at + ms(30):at + sec(1.5)].mean(1); g = peak_near(z, f) if nom > 40 else yin(z, 26., 400.); mi = 69 + 12 * math.log2(g / 440) if g > 0 else nom; mi = mi if abs(mi - nom) < .7 else float(nom); dev.append(mi - nom)
            v = next((w for tk, w in c['lay'].items() if re.search(rf'_{tk}\d?(?=[_.])', os.path.basename(p))), .7); ld = loud(y); M.append(dict(midi=float(mi), v=v, at=int(at), n=len(y), file=os.path.basename(p))); A[str(i)] = (y * 10 ** ((-20 - ld) / 20)).astype(np.float32)
        np.savez(f'{MD}/hit_{k}.npz', meta=json.dumps(M), **A); ms_ = [m['midi'] for m in M]
        print(f"{k:12s} {len(M):3d} notes, octave offset {of}, midi {min(ms_):.1f}..{max(ms_):.1f}, widest gap {max(np.diff(sorted(set(round(m) for m in ms_)))):.0f}, tuning {np.mean(dev) * 100:+.0f} +- {np.std(dev) * 100:.0f} cents (corrected), onset {np.median([m['at'] for m in M]) / 48:.1f} ms, length {np.median([m['n'] for m in M]) / SR:.1f} s", flush=True)
    for k, c in HELD.items():
        if kinds and k not in kinds: continue
        P = sorted(glob.glob(f"{N}/{c['g']}/*.wav")); M = []; A = {}; dev = []; Q = [prepare_held(p, c) for p in P]
        if not P: print(k, 'no notes'); continue
        for i, (p, (m, y)) in enumerate(zip(P, Q)):
            q = name_pc(p); nom = 12 * (q[1] + 2) + q[0] if q else round(m['f_midi']); d = m['f_midi'] - nom
            if q: f = 440 * 2 ** ((nom - 69) / 12); z = y[m['la']:m['lb']].mean(1); g, h = max((np.abs(np.sum(z[:SR] * np.hanning(SR) * np.exp(-2j * np.pi * w * np.arange(SR) / SR))), w / f) for w in (peak_near(z, f * h, 60) for h in (1, 2, 3, 4))); d = 12 * math.log2(h / round(h))                      # named after the key: tuned by its strongest partial
            m['midi'] = float(nom + (d if abs(d) < .5 else 0)); dev.append(d); M.append(m); A[str(i)] = y
        np.savez(f'{MD}/hit_{k}.npz', meta=json.dumps(M), **A); ms_ = [m['midi'] for m in M]
        print(f"{k:12s} {len(M):3d} notes, midi {min(ms_):.1f}..{max(ms_):.1f}, widest gap {max(np.diff(sorted(set(round(m) for m in ms_)))):.0f}, tuning {np.mean(dev) * 100:+.0f} +- {np.std(dev) * 100:.0f} cents (corrected), body {np.median([(m['lb'] - m['la']) / SR for m in M]):.1f} s, loop match {np.median([m['C'][0] for m in M]):.2f}, worst {min(m['C'][0] for m in M):.2f}", flush=True)


def prepare_held(p, c): return held_of(load(p, c['hp']), os.path.basename(p))


def held_of(x, file=''):
    """a steady tone made ready to be held: trimmed, slow level changes taken out, entries into its body from where the wave runs on -> (data, samples)"""
    m = x.mean(1); e = np.sqrt(mavg(m ** 2, 960)); pk = np.percentile(e, 95); a = max(0, int(np.argmax(e > pk * .03)) - ms(4)); q = np.where(np.sqrt(mavg(m ** 2, 4800)) > pk * 10 ** (-56 / 20))[0]; x = x[a:min(len(x), q[-1] + ms(80))]; m = x.mean(1); e = np.sqrt(mavg(m ** 2, 2400)); n = len(x)
    med = np.median(e[e > .3 * e.max()]); at = int(np.argmax(e > .6 * med)); rl = n - int(np.argmax(e[::-1] > .5 * med)); la = max(at + ms(50), min(at + ms(220), rl - ms(700))); lb = rl - ms(90)
    w = 48; ee = np.sqrt(mavg(m ** 2, sec(.25)))[::w]; tgt = np.median(ee[la // w:lb // w]); g = np.clip((tgt / (ee + 1e-9)) ** .92, .35, 3.2); g[:la // w] = g[la // w]; g[lb // w:] = g[min(lb // w, len(g) - 1)]; x = x * np.interp(np.arange(n), np.arange(len(g)) * w, np.convolve(np.pad(g, 60, 'edge'), np.hanning(121) / np.hanning(121).sum(), 'same')[60:-60])[:, None]; m = x.mean(1)
    ld = lufs(m[la:lb], False); f = yin(m[la:lb], 26., 2500.); xf = min(sec(.30), (lb - la) // 4); s0 = lb - xf; h = np.hanning(xf); r = m[s0:s0 + xf]; z = m[la:s0 - xf // 2]                                 # entries into the body that continue the wave where the end of the body leaves it
    k_ = signal.fftconvolve(z, (h * r)[::-1], 'valid') / np.sqrt(np.maximum(signal.fftconvolve(z ** 2, h[::-1], 'valid'), 1e-12) * np.sum(h * r ** 2)); J, C = [], []; kk = k_.copy()
    for _ in range(6):
        i = int(np.argmax(kk))
        if len(C) and kk[i] < C[0] - .12: break
        J.append(int(la + i)); C.append(float(k_[i])); kk[max(0, i - ms(60)):i + ms(60)] = -1
    y = (x * 10 ** ((-20 - ld) / 20)).astype(np.float32); return dict(f_midi=69 + 12 * math.log2(max(f, 20) / 440), at=int(at), la=int(la), lb=int(lb), rl=int(rl), xf=int(xf), n=n, J=J, C=C, file=file), y


def bank(kind):
    if kind not in _C: z = np.load(f'{MD}/hit_{kind}.npz'); L = json.loads(str(z['meta'])); [m.update(i=i, z=z) for i, m in enumerate(L)]; _C[kind] = L
    return _C[kind]


def wave(m):
    if 'x' not in m: m['x'] = m['z'][str(m['i'])].astype(np.float64)
    return m['x']


# ---------------------------------------------------------------- playing
@njit(cache=True, fastmath=True)
def _glide(x, pos):
    n = len(pos); N_ = len(x); y = np.zeros((n, 2))
    for i in range(n):
        s = pos[i]; c = int(s)
        if c < 1 or c >= N_ - 3: continue
        r = s - c
        for ch in range(2): a, b, d, e = x[c - 1, ch], x[c, ch], x[c + 1, ch], x[c + 2, ch]; y[i, ch] = b + .5 * r * (d - a + r * (2 * a - 5 * b + 4 * d - e + r * (3 * (b - d) + e - a)))
    return y


@njit(cache=True, fastmath=True)
def _held(x, p, rate, n, s0, xf, J, C):
    """varispeed; at s0 a second head enters at the next entry of J and takes over within xf samples. C: how alike both are -> gains that keep the level"""
    y = np.zeros((n, 2)); N_ = len(x); q = -1.; k = 0; c0 = 0.
    for i in range(n):
        if q < 0 and p >= s0 and k < len(J): q = J[k] + (p - s0); c0 = C[k]; k += 1
        w = 0. if q < 0 else (p - s0) / xf
        if w >= 1.: p = q; q = -1.; w = 0.
        a_, b_ = 1. - w, w; g_ = 1. / math.sqrt(a_ * a_ + b_ * b_ + 2 * c0 * a_ * b_)
        for h in range(2):
            if h == 1 and q < 0: break
            s = p if h == 0 else q; g = (a_ if h == 0 else b_) * g_; c = int(s)
            if c < 1 or c >= N_ - 3: continue
            r = s - c
            for ch in range(2): a, b, d, e = x[c - 1, ch], x[c, ch], x[c + 1, ch], x[c + 2, ch]; y[i, ch] += g * (b + .5 * r * (d - a + r * (2 * a - 5 * b + 4 * d - e + r * (3 * (b - d) + e - a))))
        p += rate
        if q >= 0: q += rate
    return y


def pick(L, m, v, k):
    """nearest recorded pitch of the dynamic layer that fits; two takes of one note alternate"""
    layers = sorted({q['v'] for q in L}, key=lambda c: abs(c - v)); best = None
    for c in layers:
        C = [q for q in L if q['v'] == c]; d = min(abs(q['midi'] - m) for q in C)
        if best is None or d < best[0] - 2.5: Z = [q for q in C if abs(q['midi'] - m) < d + .3]; best = (d, Z[k % len(Z)])
    return best[1]


def widen(y, w): mid, side = y.mean(1), (y[:, 0] - y[:, 1]) / 2 * w; return np.stack([mid + side, mid - side], 1)


def render(kind, ev, n, rng, ped=0., tone=.5, width=1., pan=None):
    """ev: (t, midi, dur, vel, options) as in keys.Poly / strings.Plucked -> stereo. options: ped, let, mute, slide, bend, vib, fall, hammer, legato"""
    c = SET[kind]; L = bank(kind); out = np.zeros((n, 2)); E = sorted(ev, key=lambda e: e[0]); cal = 10 ** (c['cal'] / 20); nxt = {}
    ends = [1e9] * len(E)
    for i in range(len(E) - 1, -1, -1): key = 0 if kind == 'upright' else round(E[i][1]); ends[i] = nxt.get(key, 1e9); nxt[key] = E[i][0]                       # a key (or the hand of the bassist) can only sound one note
    for k, (t, m, d, v, o) in enumerate(E):
        if t * SR >= n: continue
        q = pick(L, m, v, k); x = wave(q); hm = bool(o.get('hammer') or o.get('legato')); r0 = 2 ** ((m - q['midi']) / 12); off = 1e9 if (o.get('let') or c['rel'] is None or m >= c['top']) else d + o.get('ped', ped); off = min(off, max(ends[k] - t, .02)) if (kind in ('upright', 'piano', 'vibes') or c['rel'] is None) else off
        rel = c['rel'] or .06; l = int(min(q['n'] / r0 * 1.02, (off + rel * 7) * SR, n - int(t * SR) + q['at']))
        if l < 64: continue
        a0 = min(q['at'], ms(28 if kind == 'upright' else 12)) if not hm else 0; p0 = 1. + (q['at'] + ms(14) if hm else max(0, q['at'] - a0)) * 1.
        if any(z in o for z in ('slide', 'bend', 'vib', 'fall')) and not isinstance(o.get('slide'), bool):
            tt = np.arange(l) / SR; s = np.zeros(l)
            if 'slide' in o: ds, st = o['slide']; s += ds * np.clip(1 - tt / max(st, 1e-3), 0, 1) ** 1.2
            if 'bend' in o: s += np.interp(tt, [z[0] for z in o['bend']], [z[1] for z in o['bend']])
            if 'fall' in o: fs, ft = o['fall']; s += fs * np.clip((tt - (d - ft)) / ft, 0, 1)
            if 'vib' in o: dp, rt, dl = o['vib']; s += dp * np.clip((tt - dl) / .18, 0, 1) * np.sin(TWO_PI * rt * np.maximum(tt - dl, 0))
            y = _glide(x, p0 + np.concatenate([[0.], np.cumsum(r0 * 2 ** (s / 12))[:-1]]))
        else: y = _play(x, float(p0), r0, l, 1e12, 1., np.zeros(0))
        gv = (v * (1 + .03 * rng.standard_normal())) ** c['ve'] * cal * (.55 if hm else 1.) * (1 if kind != 'piano' else 10 ** (-.12 * max(0, m - 84) / 20)); sh = 9. * (v - q['v']) + (tone - .5) * 6
        if abs(sh) > .6: y = np.stack([eq(y[:, h], ('hs', 2300 if kind != 'upright' else 900, .7, float(np.clip(sh, -9, 5)))) for h in (0, 1)], 1)
        mu = o.get('mute', 0.)
        if mu: tt = np.arange(l) / SR; y = np.stack([lp(y[:, h], 700 + 2500 * (1 - mu), 1) for h in (0, 1)], 1) * np.exp(-tt / (.045 + .35 * (1 - mu)))[:, None]
        i1 = int(off * SR) + a0
        if i1 < l: y[i1:] *= np.exp(-np.arange(l - i1) / (rel * SR))[:, None]
        if hm: h = min(l, ms(7)); y[:h] *= np.linspace(0, 1, h)[:, None]
        k2 = min(l, ms(8)); y[-k2:] *= np.linspace(1, 0, k2)[:, None]; y = widen(y, c['width'] * width) * gv
        if pan: y = y * np.array([math.cos((pan(m) + 1) * math.pi / 4), math.sin((pan(m) + 1) * math.pi / 4)]) * math.sqrt(2)
        add_at(out, y, int(round(t * SR)) - a0 if t * SR >= a0 else 0)
    return out


def sustain(q, x, r0, nd, rel, rng, tail=False, a0=0, l=None, e=None):
    """a tone from held_of(), nd samples long, r0 times as fast; e: envelope; tail: the recorded end takes over (pipe, horn and room)"""
    l = l or nd + int(rel * 7 * SR); o = rng.integers(0, len(q['J']), 200); y = _held(x, 1. + max(0, q['at'] - a0) * 1., r0, l, float(q['lb'] - q['xf']), float(q['xf']), np.array(q['J'], float)[o], np.array(q['C'], float)[o]); e = np.ones(l) if e is None else e.copy()
    i1 = min(l, nd + a0); e[i1:] *= np.exp(-np.arange(l - i1) / (rel * SR)); y *= e[:, None]
    if tail: z = x[max(1, q['rl'] - ms(70)):]; w = _play(z, 1., r0, max(8, int(len(z) / r0) - 4), 1e12, 1., np.zeros(0)); h = min(len(w), ms(35)); w[:h] *= np.sin(np.linspace(0, np.pi / 2, h))[:, None]; f = np.zeros((max(l, i1 + len(w)), 2)); f[:l] = y; f[i1:i1 + len(w)] += w; y = f
    return y


def held(kind, ev, n, rng, swell=False, width=.9, pan=None, mute_hf=None):
    """long notes with loops that continue the wave; the end of an organ note is the recorded one (pipe and room)"""
    c = HELD[kind]; L = bank(kind); out = np.zeros((n, 2)); cal = 10 ** (c['cal'] / 20)
    for k, (t, m, d, v, o) in enumerate(sorted(ev, key=lambda e: e[0])):
        if t * SR >= n: continue
        q = min(L, key=lambda z: abs(z['midi'] - m)); r0 = 2 ** ((m - q['midi']) / 12) * 2 ** (rng.normal(0, .6) / 1200); a0 = min(q['at'], ms(18)); sh = (v - .7) * 12; l = min(sec(d) + int(c['rel'] * 7 * SR), n - int(t * SR) + ms(40)); e = None
        if swell: tt = np.arange(l) / SR; e = (.80 + .28 * np.sin(np.pi * np.clip(tt / max(d, .05), 0, 1)) ** .8) * (1 + .025 * smooth_noise(l, 4, rng))
        y = sustain(q, wave(q), r0, sec(d), c['rel'], rng, c['tail'], a0, l, e)
        if abs(sh) > .8: y = np.stack([eq(y[:, h], ('hs', 1800, .7, float(np.clip(sh, -8, 5)))) for h in (0, 1)], 1)
        y = widen(y, width) * v ** 1.2 * cal
        if pan: y = y * np.array([math.cos((pan(m) + 1) * math.pi / 4), math.sin((pan(m) + 1) * math.pi / 4)]) * math.sqrt(2)
        i = int(round(t * SR)) - a0; add_at(out, y if i >= 0 else y[-i:], max(0, i))
    return out


class Notes:
    """a plucked instrument with the playing interface of strings.Plucked"""
    def __init__(s, kind, tuning, seed=1, width=1., pan=None): s.kind = kind; s.tuning = list(tuning); s.rng = np.random.default_rng(seed); s.ev = []; s.width = width; s.pan = pan
    def note(s, t, m, dur, vel=.8, string=None, **o): s.ev.append((float(t), float(m), float(dur), float(vel), o)); return s
    def chord(s, t, M, dur, vel=.7, roll=0., **o): [s.note(t + roll * i, m, dur - roll * i, vel, **o) for i, m in enumerate(M)]; return s
    def strum(s, t, frets, dur, vel=.7, up=False, spread=.018, skip=(), **o):
        I = [i for i, f in enumerate(frets) if f is not None and f >= 0 and i not in skip]; I = I[::-1] if up else I
        for q, i in enumerate(I): s.note(t + spread * q / max(1, len(I) - 1), s.tuning[i] + frets[i], dur, vel * (1 + .05 * s.rng.standard_normal()), **o)
        return s
    def render(s, n): return render(s.kind, s.ev, n, s.rng, width=s.width, pan=s.pan)


if __name__ == '__main__': build(set(sys.argv[2:]))
