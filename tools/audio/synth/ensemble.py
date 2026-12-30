"""String sections. When eight people bow one note their partials beat against each other and cannot be taken apart the way measured.py does it for a soloist, so a
section is layered from single notes recorded by a section (CC0, VSCO 2 CE, fetched by notes.py): two dynamics that cross-fade with velocity and swell, minor-third
spacing (varispeed of 1.5 semitones at most inside the range), own legato, spiccato notes for short strokes, tremolo notes, and long notes that go round without an
audible repeat. What is played - every line, voicing, bowing and dynamic - comes from the scores in tools/audio/music.

  ensemble.py build          trims, tunes and levels the notes -> assets_src/audio/notes/models/sec_<group>.npz"""
import glob, json, math, os, re, sys
import numpy as np
from numba import njit
if __package__ in (None, ''): sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))); __package__ = 'synth'
from .dsp import *
from . import dsp
from .measured import N, MD, NAMES, yin, lufs, smooth
SEC = {
    'violin': dict(sus='violins', spic='violins_spic', trem='violins_trem', hp=150, cal=4.2), 'viola': dict(sus='violas', spic='violas_spic', hp=95, cal=4.2),
    'cello': dict(sus='celli', spic='celli_spic', hp=48, cal=4.2), 'bassbow': dict(sus='contrabass', hp=30, cal=4.2),
}
_C = {}


def available(inst): return inst in SEC and os.path.exists(f"{MD}/sec_{SEC[inst]['sus']}.npz") and not os.environ.get('GARUA_NO_MEASURED')


# ---------------------------------------------------------------- preparation of the notes
def mavg(x, k):
    """centred moving average"""
    c = np.concatenate([[0.], np.cumsum(x)]); i = np.arange(len(x)); a = np.clip(i - k // 2, 0, len(x)); b = np.clip(i + k - k // 2, 0, len(x)); return np.maximum(c[b] - c[a], 0) / k


def prepare(path, kind, hpf):
    import soundfile as sf
    x, sr = sf.read(path, always_2d=True); x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1)
    if sr != SR: g = math.gcd(sr, SR); x = signal.resample_poly(x, SR // g, sr // g, axis=0)
    x = np.stack([hp(x[:, 0], hpf, 2), hp(x[:, 1], hpf, 2)], 1); m = x.mean(1); e = np.sqrt(mavg(m ** 2, 1440)); pk = np.percentile(e, 97)
    a = max(0, int(np.argmax(e > pk * .03)) - ms(12)); b = min(len(x), len(e) - int(np.argmax(e[::-1] > pk * .02)) + ms(60)); x = x[a:b]; e = e[a:b]; n = len(x)
    q = re.search(r'_([A-G])(s?)(-?\d)_', os.path.basename(path)); nominal = 12 * (int(q[3]) + 2) + NAMES[q[1]] + (1 if q[2] else 0)          # the library counts octaves from C3 = 60
    f = yin(x.mean(1), 36., 1500.) if kind != 'spic' or n > SR // 3 else 0.; mi = 69 + 12 * math.log2(f / 440) if f > 0 else nominal; mi = mi - 12 * round((mi - nominal) / 12); mi = nominal if abs(mi - nominal) > .6 else mi
    if kind == 'spic': ld = max(lufs(x[i:i + ms(120)].mean(1), False) for i in range(0, max(1, n - ms(120)), ms(20))); at = int(np.argmax(e > .7 * e.max())); la, lb = 0, n
    else:
        med = np.median(e[e > .3 * e.max()]); at = int(np.argmax(e > .72 * med)); en = n - int(np.argmax(e[::-1] > .55 * med)); la = min(at + ms(260), en - ms(900)); lb = max(la + ms(700), en - ms(120)); lb = min(lb, n - 64)
        w = 48; ee = np.sqrt(mavg(m[a:b] ** 2, sec(.4)))[::w]; tgt = np.median(ee[la // w:lb // w]); g = np.clip((tgt / (ee + 1e-9)) ** .85, .4, 2.5); g[:la // w] = g[la // w]; g[lb // w:] = g[min(lb // w, len(g) - 1)]; g = smooth(g, 301)[:len(ee)]
        x = x * np.interp(np.arange(n), np.arange(len(g)) * w, g)[:, None]; ld = lufs(x[la:lb].mean(1), False)
    v = re.search(r'_v(\d)', os.path.basename(path)); hi = int(v[1]) > 1
    return dict(midi=float(mi), hi=hi, at=int(at), la=int(la), lb=int(lb), n=int(n), file=os.path.basename(path)), (x * 10 ** ((-20 - ld) / 20)).astype(np.float32)


def build():
    os.makedirs(MD, exist_ok=True)
    for inst, c in SEC.items():
        for kind in ('sus', 'spic', 'trem'):
            if kind not in c: continue
            g = c[kind]; F = sorted(glob.glob(f'{N}/{g}/*.wav')); R = [prepare(p, kind, c['hp']) for p in F]
            np.savez(f'{MD}/sec_{g}.npz', meta=json.dumps([r[0] for r in R]), **{str(i): r[1] for i, r in enumerate(R)}); M = [r[0] for r in R]
            print(f"{g:13s} {len(R)} notes, midi {min(m['midi'] for m in M):.1f}..{max(m['midi'] for m in M):.1f}, off pitch {np.std([m['midi'] - round(m['midi']) for m in M]) * 100:.0f} cents (corrected), reaches level after {np.median([m['at'] for m in M]) / 48:.0f} ms, body {np.median([(m['lb'] - m['la']) / SR for m in M]):.1f} s", flush=True)


def bank(g):
    if g not in _C:
        z = np.load(f'{MD}/sec_{g}.npz'); L = json.loads(str(z['meta']))
        for i, m in enumerate(L): m['x'] = z[str(i)].astype(np.float64)
        _C[g] = L
    return _C[g]


# ---------------------------------------------------------------- playing
@njit(cache=True, fastmath=True)
def _play(x, p, rate, n, lb, xf, J):
    """varispeed with cubic interpolation; whenever the end of the body comes near, a second head enters at the next entry of J and takes over (equal power)"""
    y = np.zeros((n, 2)); N_ = len(x); q = -1.; k = 0
    for i in range(n):
        if q < 0 and p >= lb - xf and k < len(J): q = J[k]; k += 1
        w = 0. if q < 0 else (p - (lb - xf)) / xf
        if w >= 1.: p = q; q = -1.; w = 0.
        for h in range(2):
            if h == 1 and q < 0: break
            s = p if h == 0 else q; g = math.cos(w * 1.5707963) if h == 0 else math.sin(w * 1.5707963); c = int(s)
            if c < 1 or c >= N_ - 3: continue
            r = s - c
            for ch in range(2): a, b, d, e = x[c - 1, ch], x[c, ch], x[c + 1, ch], x[c + 2, ch]; y[i, ch] += g * (b + .5 * r * (d - a + r * (2 * a - 5 * b + 4 * d - e + r * (3 * (b - d) + e - a))))
        p += rate
        if q >= 0: q += rate
    return y


def _voice(s, m, start, n, rng):
    rate = 2 ** ((m - s['midi']) / 12); xf = min(sec(.45), (s['lb'] - s['la']) // 4); J = s['la'] + rng.random(40) * max(1, (s['lb'] - s['la']) * .55 - xf); return _play(s['x'], float(start), rate, n, float(s['lb']), float(xf), J)


def near(L, m, hi, rng, alt=0):
    C = [q for q in L if q['hi'] == hi] or L; d = min(abs(q['midi'] - m) for q in C); Z = [q for q in C if abs(q['midi'] - m) < d + .4]; return Z[alt % len(Z)]


def render(inst, events, n, seed=1, width=.8):
    """events as in winds.Line: (t, midi, dur, vel, options) -> stereo"""
    c = SEC[inst]; rng = np.random.default_rng(seed * 977 + 13); E = sorted(events, key=lambda e: e[0]); out = np.zeros((n, 2)); cal = 10 ** (c['cal'] / 20)
    for k, (t, m, d, v, o) in enumerate(E):
        slur = bool(o.get('slur')) and k > 0 and t - (E[k - 1][0] + E[k - 1][2]) < .12; nx = E[k + 1][0] if k + 1 < len(E) else 1e9; tied = k + 1 < len(E) and bool(E[k + 1][4].get('slur')) and nx <= t + d + .12
        tr = bool(o.get('trem')); short = 'spic' in c and d < .27 and not (slur or tied or tr); amp0 = .7 ** 1.25 * (v / .7) ** 1.35 * cal; t = max(0., t + rng.normal(0, .004)); end = nx if tied else t + d
        if short:
            y = None; w = float(np.clip((v - .30) / .5, 0, 1))
            for hi, g in ((False, math.cos(w * 1.5708)), (True, math.sin(w * 1.5708))):
                if g < .02: continue
                s = near(bank(c['spic']), m, hi, rng, k); rate = 2 ** ((m - s['midi']) / 12); l = int(min(s['n'] / rate, sec(d + .45))); z = _play(s['x'], 1., rate, l, 1e12, 1., np.zeros(0)) * g; y = z if y is None else y[:min(len(y), l)] + z[:min(len(y), l)]; at = s['at'] / rate
            a = int(t * SR) - int(min(at, ms(45))); q = np.arange(len(y)) / SR - (d + .06); y *= (np.exp(-np.clip(q, 0, None) / .10) * amp0 * 1.2)[:, None]
        else:
            L = bank(c['trem'] if tr and 'trem' in c else c['sus']); s0, s1 = near(L, m, False, rng), near(L, m, True, rng); at = max(s0['at'], s1['at']); rel = .13 if tied else o.get('rel', .13)
            want = float(np.clip(.32 * d, .05, .10 if tr else .20)); skip = 0 if slur else max(0, at - int(want * SR)); pre = .035 if slur else min(want, at / SR) * .55                    # the notes swell in over half a second: enter later in the recording
            a = int((t - pre) * SR); l = min(int((end - t + pre + rel * 5) * SR), n - a)
            if l < 200: continue
            tt = np.arange(l) / SR - pre; e = amp0 * np.ones(l); sw = np.interp(tt / max(d, .01), [z[0] for z in o['swell']], [z[1] for z in o['swell']]) if 'swell' in o else 1 + (.10 * np.sin(np.pi * np.clip(tt / d, 0, 1)) - .04 if d > .7 else 0) * np.ones(l)
            w = np.clip((v * np.minimum(sw, 1.6) - .30) / .55, 0, 1) * np.pi / 2; e = e * sw; e *= 1 + .02 * np.interp(np.arange(l), np.arange(0, l + 48000, 24000), rng.standard_normal(len(np.arange(0, l + 48000, 24000))))
            if o.get('acc'): e *= 1 + .4 * o['acc'] * np.exp(-np.maximum(tt, 0) / .09)
            e *= np.exp(-np.clip(tt - (end - t), 0, None) / (.055 if tied else rel)) * np.clip((l - np.arange(l)) / 480., 0, 1)
            if slur: e *= np.sin(np.clip(np.arange(l) / sec(.085), 0, 1) * np.pi / 2)
            elif skip: e *= np.sin(np.clip(np.arange(l) / sec(want * .8), 0, 1) * np.pi / 2)
            y = np.zeros((l, 2)); reps = 3 if tr and 'trem' not in c else 1
            for r_ in range(reps):
                E_ = e if reps == 1 else e / math.sqrt(reps) * (.35 + 1.1 * np.abs(np.sin(np.pi * (12.2 + .7 * r_) * np.arange(l) / SR + rng.uniform(0, 6))) ** .8)                 # no tremolo recorded for this section: strokes of three desks
                for s, g in ((s0, np.cos(w)), (s1, np.sin(w))):
                    if g.max() < .02: continue
                    st = s['la'] + rng.random() * (s['lb'] - s['la']) * .4 if slur or r_ else max(1, (s['at'] - at) + skip + 1); y += _voice(s, m, st, l, rng) * (g * E_)[:, None]
        b = max(0, a); z = y[b - a:]; z = z[:n - b]
        if a < 0: z[:ms(4)] *= np.linspace(0, 1, ms(4))[:len(z[:ms(4)]), None]
        out[b:b + len(z)] += z
    mid, side = out.mean(1), (out[:, 0] - out[:, 1]) / 2 * width; return np.stack([mid + side, mid - side], 1)


if __name__ == '__main__': build()
