"""Bowed and blown instruments as *measured* additive synthesis (spectral modelling): single notes of real instruments (CC0, synth/notes.py) are taken
apart into the level of every partial over time, the wandering of the pitch (vibrato, attack scoop) and the noise that is left over (bow, breath, tongue).
A phrase is then synthesised from those curves with one continuous phase, so slurs, slides, swells and vibrato depth are free and nothing is tied to the
recorded pitch or length. String sections cannot be split into partials (many players per partial); they are layered from the notes themselves.

  measured.py build [group ...]        analyse -> assets_src/audio/notes/models/<group>.npz + a table (partials kept, noise level, reconstruction error)
"""
import math, os, re, sys, glob, json
import numpy as np
from numba import njit
if __package__ in (None, ''): sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))); __package__ = 'synth'
from .dsp import *
from . import dsp
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); N = R + '/assets_src/audio/notes'; MD = N + '/models'; HOP = 240; FR = SR / HOP
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


# ---------------------------------------------------------------- analysis
def yin(x, fmin=36., fmax=2400.):
    """median pitch of the loud middle of a note"""
    q = 4; y = signal.resample_poly(x, 1, q); sr = SR // q; W = int(sr * .09); L = int(sr / fmin); out = []; e = np.sqrt(np.convolve(y ** 2, np.ones(W) / W, 'same')); th = np.percentile(e, 90) * .35
    for c in np.linspace(W, len(y) - W - L - 1, 28).astype(int):
        if e[c] < th: continue
        a = y[c - W // 2:c + W // 2]; b = y[c - W // 2:c + W // 2 + L]; r = signal.fftconvolve(b, a[::-1], 'valid'); p = np.concatenate([[0], np.cumsum(b ** 2)]); E = p[W // 2 * 2:W // 2 * 2 + L] - p[:L]; d = np.sum(a ** 2) + E[:L] - 2 * r[:L]; d[0] = 0; c2 = np.cumsum(d) + 1e-12; m = d * np.arange(L) / c2; m[0] = 1
        i0 = max(2, int(sr / fmax)); k = np.where(m[i0:] < .16)[0]
        if len(k): i = i0 + k[0];
        else: i = i0 + int(np.argmin(m[i0:]))
        while i + 1 < L - 1 and m[i + 1] < m[i]: i += 1
        if 1 < i < L - 1: s = m[i - 1] - 2 * m[i] + m[i + 1]; i = i + (.5 * (m[i - 1] - m[i + 1]) / s if abs(s) > 1e-9 else 0)
        out.append(sr / i)
    return float(np.median(out)) if out else 0.


@njit(cache=True, fastmath=True)
def _demod(x, ph, H, L, nf):
    """complex level of partial h around every frame (Hann window of L samples, normalised)"""
    out = np.zeros((nf, H), np.complex128); w = np.empty(L); s = 0.
    for i in range(L): w[i] = .5 - .5 * math.cos(2 * math.pi * (i + .5) / L); s += w[i]
    for f in range(nf):
        c = f * HOP - L // 2; acc = np.zeros(H, np.complex128)
        for i in range(L):
            j = c + i
            if j < 0 or j >= len(x): continue
            v = x[j] * w[i]
            if v == 0.: continue
            z = complex(math.cos(ph[j]), -math.sin(ph[j])); p = z
            for h in range(H): acc[h] += v * p; p *= z
        for h in range(H): out[f, h] = acc[h] * 2. / s
    return out


@njit(cache=True, fastmath=True)
def _resyn(A, ph, n):
    """exact inverse for the recorded pitch: complex levels interpolated linearly"""
    nf, H = A.shape; y = np.zeros(n)
    for i in range(n):
        q = i / HOP; f = int(q)
        if f >= nf - 1: break
        r = q - f; z = complex(math.cos(ph[i]), math.sin(ph[i])); p = z; s = 0.
        for h in range(H): a = A[f, h] * (1 - r) + A[f + 1, h] * r; s += a.real * p.real - a.imag * p.imag; p *= z
        y[i] = s
    return y


def smooth(x, k):
    if k < 2: return x
    w = np.hanning(k + 2)[1:-1]; w /= w.sum(); return np.convolve(np.pad(x, (k, k), 'edge'), w, 'same')[k:-k]


def analyse(path, name_oct=None):
    import soundfile as sf
    x, sr = sf.read(path); x = x if x.ndim == 1 else x.mean(1) if np.corrcoef(x[:, 0], x[:, 1])[0, 1] > .55 else x[:, 0]
    if sr != SR: g = math.gcd(sr, SR); x = signal.resample_poly(x, SR // g, sr // g)
    x = hp(x, 28, 2); e = np.sqrt(np.convolve(x ** 2, np.ones(960) / 960, 'same')); pk = np.percentile(e, 98); i0 = max(0, int(np.argmax(e > pk * .012)) - ms(30)); i1 = min(len(x), len(e) - int(np.argmax(e[::-1] > pk * .004)) + ms(40)); x = x[i0:i1]
    m = re.search(r'[_ ]([A-G])([#s]?)(-?\d)[_.]', os.path.basename(path)); f0 = yin(x)
    if m and f0 > 0:                                                                       # the pitch class in the file name corrects the octave and rough errors
        pc = NAMES[m[1]] + (1 if m[2] else 0); mi = 69 + 12 * math.log2(f0 / 440); d = (mi - pc + 6) % 12 - 6
        if abs(d) > 1.2: return None
    if f0 <= 0: return None
    n = len(x); nf = n // HOP + 1; f = np.full(nf, f0); t = np.arange(n) / HOP
    for it in range(5):                                                                    # refine the pitch curve from the phase drift of the strong partials
        fs = np.interp(t, np.arange(nf), f); ph = np.cumsum(2 * np.pi * fs / SR); H = min(int([4, 8, 14, 20, 24][it]), int(16000 / f0)); A = _demod(x, ph, max(1, H), int(max(3.2 / f0, .010 if it < 2 else .016) * SR), nf)
        d = np.angle(A[1:] * np.conj(A[:-1])) * FR / (2 * np.pi) / np.arange(1, A.shape[1] + 1); w = (np.abs(A[1:]) * np.abs(A[:-1])) * np.arange(1, A.shape[1] + 1) ** 1.0; dv = (d * w).sum(1) / (w.sum(1) + 1e-12); lv = np.abs(A).sum(1); ok = lv[1:] > .10 * np.percentile(lv, 90)
        if ok.sum() < 20: return None
        dv = np.interp(np.arange(nf - 1), np.where(ok)[0], np.clip(dv[ok], -.06 * f0, .06 * f0)); f = f + np.concatenate([[dv[0]], .5 * (dv[1:] + dv[:-1]), [dv[-1]]]) * .9; f = smooth(f, 5)
    a, b = np.where(ok)[0][[0, -1]]; f[:a + 1] = f[a + 1]; f[b:] = f[b]
    fs = np.interp(t, np.arange(nf), f); ph = np.cumsum(2 * np.pi * fs / SR); H = min(160, int(19500 / f0)); A = _demod(x, ph, H, int(max(3.0 / f0, .020) * SR), nf); y = _resyn(A, ph, n); r = hp(x - y, float(np.clip(.65 * f0, 45, 500)), 3)
    M = np.abs(A); lv = np.sqrt((M ** 2).sum(1)); s = smooth(lv, 21); on = int(np.argmax(s > .02 * s.max())); med = np.median(s[s > .25 * s.max()]); at = int(np.argmax(s > .80 * med)); en = nf - 1 - int(np.argmax(s[::-1] > .45 * med)); ls = min(at + int(.10 * FR), en - 8); le = max(ls + 8, en - int(.06 * FR))
    keep = np.where(M[at:en].max(0) > M[at:en].max() * 10 ** (-78 / 20))[0]; H = int(keep.max()) + 1 if len(keep) else 1; M = M[:, :H]
    g = np.ones(nf); q = smooth(lv, int(.45 * FR)); g[ls:] = np.clip(np.median(q[ls:le]) / (q[ls:] + 1e-9), .3, 3.3); g[:ls] = np.interp(np.arange(ls), [0, at, ls], [g[ls], g[ls], g[ls]]) if ls > 0 else 1; g[le:] = g[min(le, nf - 1)]          # a steady body: the player's slow swell goes away, vibrato stays
    M = M * g[:, None]; r = r * np.interp(t, np.arange(nf), g); base = float(np.median(f[at:en])); dev = 1200 * np.log2(np.maximum(f, 20) / base); y2 = y * np.interp(t, np.arange(nf), g); body = slice(ls * HOP, max(le * HOP, ls * HOP + 9600)); ld = lufs(y2[body] + r[body], gate=False) if len(y2[body]) > 4800 else lufs(y2 + r, gate=False)
    dv = dev[ls:le] - smooth(dev[ls:le], int(.5 * FR)) if le - ls > 120 else np.zeros(4); vib = float(np.std(dv) * 1.414)
    return dict(midi=69 + 12 * math.log2(base / 440), M=M.astype(np.float32), dev=dev.astype(np.float32), res=r.astype(np.float32), ph0=np.angle(A[min(at + 20, nf - 1), :H]).astype(np.float32), on=on, at=at, ls=ls, le=le, ld=ld, vib=vib, noise=float(to_db(np.sqrt(np.mean(r[body] ** 2)) / (np.sqrt(np.mean(y2[body] ** 2)) + 1e-9))), file=os.path.basename(path), n=n)


def lufs(x, gate=True):
    y = signal.sosfilt(dsp._KW, np.repeat(x[:, None], 2, 1), axis=0); return -.691 + 10 * math.log10((y ** 2).mean(0).sum() + 1e-14)


def layer(group, fn):
    """dynamic of a recorded note 0..1 and whether it is played with vibrato, from its file name"""
    b = fn.lower(); vib = any(k in b for k in ('susvib', '_vib_', 'arcovib', 'expvib', 'vib_main')); m = re.search(r'_v(?:l)?(\d)', b); k = int(m[1]) if m else 0
    if group == 'violin': return (.9 if fn.endswith('_f.wav') else .35), True
    if group == 'tenor': return ({2: .35, 3: .95}.get(k, .6)), vib
    if group == 'saxello': return ({2: .35, 3: .95}.get(k, .6)), vib
    if group == 'trumpet': return ({1: .3, 2: .8, 3: 1.}[k]), vib
    if group in ('flute',): return ({1: .45, 2: .7, 3: .95}[k]), vib
    if group in ('vc',): return .7, True
    if group in ('accordion', 'cello', 'recorder', 'ocarina'): return .6, vib
    return {0: .6, 1: .3, 2: .65, 3: .95, 4: 1.}[k], vib


def _one(a):
    g, p = a
    try: m = analyse(p)
    except Exception as e: return p, None, repr(e)[:120]
    if m is None: return p, None, 'no stable pitch'
    m['dyn'], m['nv'] = layer(g, m['file']); return p, m, ''


def build(groups, jobs=4):
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(MD, exist_ok=True)
    for g in groups:
        F = sorted(glob.glob(f'{N}/{g}/*.wav')); out = {}; K = 0; rows = []
        with ProcessPoolExecutor(jobs) as ex:
            for p, m, err in ex.map(_one, [(g, p) for p in F]):
                if m is None: print('  skip', os.path.basename(p), err); continue
                for k in ('M', 'dev', 'res', 'ph0'): out[f'{K}_{k}'] = m.pop(k) if k != 'M' else m.pop(k).astype(np.float16)
                rows.append(m); K += 1
        rows_ = [{k: (float(v) if isinstance(v, (float, np.floating)) else int(v) if isinstance(v, (int, np.integer)) and not isinstance(v, bool) else v) for k, v in r.items()} for r in rows]
        np.savez(f'{MD}/{g}.npz', meta=json.dumps(rows_), **out)
        print(f"{g}: {K}/{len(F)} notes, midi {min(r['midi'] for r in rows):.1f}..{max(r['midi'] for r in rows):.1f}, noise {np.median([r['noise'] for r in rows]):.0f} dB, vibrato {np.median([r['vib'] for r in rows]):.0f} cents, body {np.median([(r['le'] - r['ls']) / FR for r in rows]):.1f} s, attack {np.median([(r['at'] - r['on']) / FR * 1000 for r in rows]):.0f} ms", flush=True)


# ---------------------------------------------------------------- synthesis
_C = {}


def models(g):
    if g not in _C:
        z = np.load(f'{MD}/{g}.npz'); L = json.loads(str(z['meta']))
        for k, m in enumerate(L):
            for q in ('M', 'dev', 'res', 'ph0'): m[q] = z[f'{k}_{q}'].astype(np.float32)
            c = 28. if g in ('contrabass', 'violin', 'cello', 'vc') else 60.; m['dev'][:m['at'] + 6] = np.clip(m['dev'][:m['at'] + 6], -c, c)                              # before the string has settled the analysis follows the bow noise, not a pitch
            m['g'] = 10 ** ((-20 - m['ld']) / 20); m['M'] = m['M'] * m['g']; m['res'] = m['res'] * m['g']
        _C[g] = L
    return _C[g]


# instrument: g group, cal level against the other instruments (dB at velocity .7), gam velocity -> level exponent (brass opens up more than strings), hi top of the dynamic range used, dark corner (Hz) and order,
# vib added where the recording has none (cents, Hz, delay), vibx vibrato depth factor, breath gain, scoop (cents), shift: play note m with the curves of note m + shift, i.e. an instrument scaled in size
# (a viola as a violin with a body 5 semitones larger), att bow attack for notes that were cut out of a legato line (s)
MAP = {
    'violin': dict(g='violin', cal=6.6, gam=1.35), 'trumpet': dict(g='trumpet', cal=6.2, gam=1.85), 'harmon': dict(g='harmon', cal=5.3, gam=1.9, vib=(13, 5.0, .38)), 'flugel': dict(g='trumpet', cal=8.2, gam=1.8, dark=(1900, .55), hi=.62, vib=(10, 4.9, .4)),
    'horn': dict(g='horn', cal=5.9, gam=1.65), 'trombone': dict(g='trombone', cal=6.1, gam=1.7, vib=(8, 4.8, .45)), 'tuba': dict(g='tuba', cal=4.3, gam=1.45),
    'clarinet': dict(g='clarinet', cal=4.7, gam=1.35, vib=(4, 5., .5)), 'flute': dict(g='flute', cal=6.0, gam=1.3), 'tenor': dict(g='tenor', cal=5.7, gam=1.6, vib=(13, 5.1, .35), vibx=1.6), 'alto': dict(g='saxello', cal=6.8, gam=1.6, vib=(12, 5.3, .32)),
    'bassbow': dict(g='contrabass', cal=5.0, gam=1.35), 'quena': dict(g='flute', cal=7.2, gam=1.35, breath=9., vibx=1.5, scoop=-60), 'cello': dict(g='vc', cal=5.0, gam=1.35, att=.075), 'viola': dict(g='violin', cal=6.4, gam=1.35, shift=5),
}


def available(inst): return inst in MAP and os.path.exists(f"{MD}/{MAP[inst]['g']}.npz") and not os.environ.get('GARUA_NO_MEASURED')


@njit(cache=True, fastmath=True)
def _bank(M, ph0, f, n, H, dark_f, dark_p):
    """sum of partials with one running phase; M[frame, h] levels, f[n] Hz"""
    y = np.zeros(n); nf = M.shape[0]; ph = 0.; cs = np.empty(H); sn = np.empty(H); G0 = np.zeros(H); G1 = np.zeros(H)
    for h in range(H): cs[h] = math.cos(ph0[h]); sn[h] = math.sin(ph0[h])
    last = -1; hh = 0
    for i in range(n):
        q = i // HOP; r = (i - q * HOP) / HOP
        if q != last:
            last = q; fr = f[i]; hh = 0
            for h in range(H):
                fk = fr * (h + 1); a = 1.
                if fk > 20500.: a = 0.
                elif fk > 17500.: a = (20500. - fk) / 3000.
                if dark_f > 0: a *= (1. + (fk / dark_f) ** 2) ** (-dark_p)
                G0[h] = M[q, h] * a if q < nf else 0.; G1[h] = M[q + 1, h] * a if q + 1 < nf else 0.
                if G0[h] > 1e-7 or G1[h] > 1e-7: hh = h + 1
        if hh:
            c = math.cos(ph); s = math.sin(ph); pr = c; pi = s; v = 0.
            for h in range(hh):
                a = G0[h] + (G1[h] - G0[h]) * r; v += a * (pr * cs[h] - pi * sn[h]); t = pr * c - pi * s; pi = pr * s + pi * c; pr = t
            y[i] = v
        ph += 6.283185307179586 * f[i] / 48000.
        if ph > 6.283185307179586: ph -= 6.283185307179586
    return y


@njit(cache=True, fastmath=True)
def _vari(x, start, rate, n):
    """varispeed playback with cubic interpolation"""
    y = np.zeros(n); p = start; N = len(x)
    for i in range(n):
        k = int(p)
        if k >= N - 3: break
        if k >= 1: r = p - k; a, b, c, d = x[k - 1], x[k], x[k + 1], x[k + 2]; y[i] = b + .5 * r * (c - a + r * (2 * a - 5 * b + 4 * c - d + r * (3 * (b - c) + d - a)))
        p += rate
    return y


def _unroll(m, a, nf, rng, xf=34):
    """frame positions that play the note from frame `a` for nf frames: runs into the body and keeps going round it, each pass starting where the vibrato fits. -> [(source frame, output frame, length)]"""
    seg = []; o = 0; p = a; ls, le = m['ls'], m['le']
    if le - ls < 2 * xf + 10: xf = max(2, (le - ls) // 4)
    while True:
        L = max(1, le - p)
        if o + L >= nf + 2: seg.append((p, o, nf + 2 - o)); return seg, xf
        seg.append((p, o, L)); hi = max(ls + 1, ls + int((le - ls) * .45)); C = np.arange(ls, hi, 2); ref = m['dev'][le - xf:le]; sc = np.array([-np.mean((m['dev'][c:c + xf] - ref) ** 2) if c + xf < le else -1e9 for c in C]) + rng.random(len(C)) * 4.; p = int(C[int(np.argmax(sc))]); o += L - xf


def _curves(m, a, nf, rng, rate=1.):
    if rate != 1.:                                                                              # time runs a little faster or slower for this player: vibrato and swells drift apart
        M, D, seg, xf = _curves(m, a, int(nf * rate) + 3, rng); q = np.minimum(np.arange(nf + 2) * rate, len(M) - 1.001); i = q.astype(int); r = q - i; return M[i] * (1 - r[:, None]).astype(np.float32) + M[i + 1] * r[:, None].astype(np.float32), D[i] * (1 - r) + D[i + 1] * r, seg, xf
    seg, xf = _unroll(m, a, nf, rng); H = m['M'].shape[1]; M = np.zeros((nf + 2, H), np.float32); D = np.zeros(nf + 2); W = np.zeros(nf + 2)
    for k, (p, o, L) in enumerate(seg):
        w = np.ones(L); x = min(xf, L)
        if k: w[:x] = np.linspace(0, 1, x + 2)[1:-1]
        if k + 1 < len(seg): w[-x:] *= np.linspace(1, 0, x + 2)[1:-1]
        e = min(L, nf + 2 - o); q = np.minimum(np.arange(p, p + e), len(m['M']) - 1); M[o:o + e] += m['M'][q] * w[:e, None]; D[o:o + e] += m['dev'][q] * w[:e]; W[o:o + e] += w[:e]
    W = np.maximum(W, 1e-3); return M / W[:, None], D / W, seg, xf


def _noise(m, seg, xf, rate, n):
    y = np.zeros(n + 8)
    for k, (p, o, L) in enumerate(seg):
        s = int(o * HOP); l = min(int(L * HOP), n - s)
        if l <= 0: break
        z = _vari(m['res'], p * HOP + 0., rate, l); x = min(xf * HOP, l)                    # (rate != 1 drifts against the frames by a few per cent: irrelevant for noise)
        if k: z[:x] *= np.sin(np.linspace(0, np.pi / 2, x))
        if k + 1 < len(seg): z[-x:] *= np.cos(np.linspace(0, np.pi / 2, x))
        y[s:s + l] += z
    return y[:n]


def pick(L, m, vel, long, last, rng, player=0):
    """two dynamic layers around `vel` at the nearest recorded pitch -> (lower, upper, weight of upper)"""
    P = sorted({round(q['midi'], 0) for q in L}, key=lambda p: abs(p - m)); near = P[0]
    if long: Q = sorted({round(q['midi'], 0) for q in L if q['nv']}, key=lambda p: abs(p - m)); P = Q if Q and abs(Q[0] - m) < 2.3 else P; near = P[0]
    if player: Z = [p for p in P if abs(p - m) < 2.6]; near = Z[(player * 7 + int(m)) % len(Z)] if Z else near                                             # everybody in a section on another recording
    if last == (round(m), near) and len(P) > 1 and abs(P[1] - m) < 3.2 and rng.random() < .5: near = P[1]                               # repeated note: another recording
    C = [q for q in L if abs(q['midi'] - near) < .75]; V = C if long else [q for q in C if not q['nv']] or C
    V = sorted(V, key=lambda q: q['dyn'] + rng.random() * 1e-3); d = [q['dyn'] for q in V]
    if vel <= d[0] or len(V) == 1: return V[0], V[0], 0., near
    if vel >= d[-1]: return V[-1], V[-1], 0., near
    k = int(np.searchsorted(d, vel)) - 1; return V[k], V[k + 1], (vel - d[k]) / (d[k + 1] - d[k] + 1e-9), near


def render_line(s, n, player=0):
    """drop-in for winds.Line.render"""
    cf = MAP[s.name]; L = models(cf['g']); rng = np.random.default_rng(int(sum(map(ord, s.name))) * 131 + player * 7 + len(s.ev)); E = sorted(s.ev, key=lambda e: e[0]); nf = n // HOP + 2; HM = max(q['M'].shape[1] for q in L)
    if not E: return np.zeros(n)
    Mx = np.zeros((nf + 4, HM), np.float32); semi = np.full(nf + 4, float(E[0][1])); air = np.zeros(n); last = None; T0 = []; ref = min(L, key=lambda q: abs(q['midi'] - cf.get('shift', 0.) - np.median([e[1] for e in E])) - .5 * q['dyn']); ph0 = np.zeros(HM); ph0[:len(ref['ph0'])] = ref['ph0']; prev_end = 0; br = 10 ** ((cf.get('breath', 0.) + 20 * math.log10(max(s.nzm, .05))) / 20); hi = cf.get('hi', 1.); sh = cf.get('shift', 0.); gam = cf.get('gam', 1.25); lvl = .7 ** 1.25 * 10 ** (cf.get('cal', 0.) / 20); rate = float(np.clip(1 + rng.normal(0, .055), .88, 1.13)) if player else 1.; pdet = rng.normal(0, 5.) if player else 0.
    for k, (t, m, d, v, o) in enumerate(E):
        slur = bool(o.get('slur')) and k > 0 and t - (E[k - 1][0] + E[k - 1][2]) < .12; nx = E[k + 1][0] if k + 1 < len(E) else 1e9; tied = k + 1 < len(E) and bool(E[k + 1][4].get('slur')) and nx <= t + d + .12; t = t + (rng.normal(0, .012) if player else 0) * s.human
        long = d > .42 and o.get('vib', 1.) > .15 and s.vibm > .15; vv = float(np.clip(v * (.92 if d < .16 else 1.), .02, 1.15)); A, B, w, near = pick(L, m + sh, min(1., vv * hi + s.br * .05), long, last, rng, player); last = (round(m), near); at = (A['at'] - A['on']) / FR
        pre = 0. if slur else min(at * .55, .055); a0 = A['on']; skip = 0
        if not slur and at > .45 * d: skip = int(min(at - .45 * d, at * .7) * FR)                                               # quick notes start inside the attack
        f0 = max(0, int(round((t - pre) * FR))); end = (nx + .0) if tied else t + d; rel = o.get('rel', .05 if d > .15 else .03); tail = .07 if tied else rel * 6; f1 = min(nf, int(round((end + tail) * FR)))
        if f1 - f0 < 3: continue
        cnt = f1 - f0; sa = (A['ls'] + int(rng.integers(0, max(1, (A['le'] - A['ls']) // 4)))) if slur else a0 + skip; M, D, seg, xf = _curves(A, sa, cnt, rng, rate)
        if B is not A and w > .02:
            sb = min(B['ls'] + (sa - A['ls']), max(B['ls'], B['le'] - 40)) if slur else B['on'] + max(0, int(skip + (B['at'] - B['on']) - (A['at'] - A['on']))); M2, D2, _, _ = _curves(B, max(0, sb), cnt, rng, rate); H = min(M.shape[1], M2.shape[1]); X = np.zeros((len(M), max(M.shape[1], M2.shape[1])), np.float32); fl = 3e-6
            X[:, :H] = np.exp(np.log(M[:, :H] + fl) * (1 - w) + np.log(M2[:, :H] + fl) * w); X[:, H:] = (M2[:, H:] * w ** 1.5 if M2.shape[1] > H else M[:, H:] * (1 - w) ** 1.5); M = X; D = D if (A['nv'] and not B['nv'] and long) or (w < .5 and not (B['nv'] and not A['nv'] and long)) else D2
        tt = np.arange(cnt + 2) / FR - (0. if slur else pre); amp = lvl * (v / .7) ** gam * np.ones(cnt + 2)
        if 'swell' in o: amp *= np.interp(tt / max(d, .01), [q[0] for q in o['swell']], [q[1] for q in o['swell']])
        elif d > .7: amp *= 1 + .10 * np.sin(np.pi * np.clip(tt / d, 0, 1)) - .04
        amp *= 1 + .018 * np.interp(np.arange(cnt + 2), np.arange(0, cnt + 40, 24), rng.standard_normal(len(np.arange(0, cnt + 40, 24))))
        if o.get('acc'): amp *= 1 + .35 * o['acc'] * np.exp(-np.maximum(tt, 0) / .07)
        if o.get('trem'): amp *= .62 + .38 * np.sin(TWO_PI * (11.5 + rng.normal(0, .4)) * tt + rng.uniform(0, 6))
        if skip: amp *= np.clip((np.arange(cnt + 2) + 1) / 3., 0, 1)
        if cf.get('att') and not slur: at_ = min(cf['att'] * (1.4 - .6 * v), .3 * d); amp *= np.sin(np.clip((np.arange(cnt + 2) + .5) / (FR * at_), 0, 1) * np.pi / 2) ** 1.3; dv0 = -14 * np.exp(-np.maximum(tt, 0) / .04)
        else: dv0 = 0.
        e0 = end - (0 if slur else 0); q = np.clip((np.arange(cnt + 2) / FR + f0 / FR - e0), 0, None)
        if tied: amp *= np.clip(1 - q / .055, 0, 1)
        else: amp *= np.exp(-q / rel) * np.clip((f1 - f0 - np.arange(cnt + 2)) / 6., 0, 1)
        if slur: amp *= np.clip(np.arange(cnt + 2) / (FR * .055), 0, 1)
        dv = D * (o.get('vib', 1.) ** .6 if long else .55) * s.vibm * cf.get('vibx', 1.)
        dv = dv + dv0 + 3.2 * np.interp(np.arange(cnt + 2), np.arange(0, cnt + 120, 80), rng.standard_normal(len(np.arange(0, cnt + 120, 80))))                                                          # nobody holds a pitch exactly
        if long and not A['nv'] and not (w > .02 and B['nv']) and 'vib' in cf: c, hz, dl = cf['vib']; on = np.clip((tt - dl) / .4, 0, 1); lfo = np.sin(TWO_PI * hz * (1 + rng.normal(0, .02)) * tt); dv = dv + c * o.get('vib', 1.) * s.vibm * on * lfo; amp *= 1 + .05 * on * lfo
        pc = m + dv / 100 + rng.normal(0, .02) + (s.det + pdet) / 100
        if not slur and cf.get('scoop'): pc = pc + cf['scoop'] / 100 * np.exp(-np.maximum(tt, 0) / .035) * o.get('scoop', 1.)
        elif not slur and o.get('scoop', 1.) > 1.5: pc = pc - .5 * (o['scoop'] - 1) * np.exp(-np.maximum(tt, 0) / .06)
        if 'slide' in o and not slur: pc = pc + o.get('from', -2) * np.clip(1 - np.maximum(tt, 0) / o['slide'], 0, 1) ** 1.5
        if 'fall' in o: ft = min(.35, d * .6); pc = pc + o['fall'] * np.clip((tt - (d - ft)) / ft, 0, 1.2) ** 1.6
        if 'bend' in o: pc = pc + np.interp(tt, [z[0] for z in o['bend']], [z[1] for z in o['bend']])
        if slur:                                                                             # glide from where the last note is now
            gl = int(max(3, o.get('slide', .045) * FR)); c0 = semi[f0 - 1] if f0 else m; u = np.clip(np.arange(cnt + 2) / gl, 0, 1); u = u * u * (3 - 2 * u); pc = c0 + (pc - c0) * u
        l = min(cnt + 2, nf + 4 - f0); H = M.shape[1]; Mx[f0:f0 + l, :H] += M[:l] * amp[:l, None]
        if not slur and f0 < prev_end: g = 4; semi[f0 + g:f0 + l] = pc[g:l]; semi[f0:f0 + g] = np.linspace(semi[f0], pc[g], g)                      # the old note still rings a little: move over quickly
        else: semi[f0:f0 + l] = pc[:l]
        semi[f0 + l:] = pc[l - 1]; prev_end = f0 + l
        ln = min(cnt * HOP, n - f0 * HOP)
        if ln > 0: z = _noise(A, seg, xf, 2 ** (float(np.clip(m - A['midi'], -9, 9)) / 12), ln); air[f0 * HOP:f0 * HOP + ln] += z * np.interp(np.arange(ln) / HOP, np.arange(cnt + 2), amp) * br
    f = np.interp(np.arange(n) / HOP, np.arange(nf + 4), semi); f = 440 * 2 ** ((f - 69) / 12); dk = cf.get('dark', (0, 0)); y = _bank(Mx.astype(np.float64), ph0, f, n, HM, float(dk[0]), float(dk[1]))
    return (y + air) * s.g * 1.35


if __name__ == '__main__':
    if sys.argv[1:2] == ['build']: build(sys.argv[2:] or [os.path.basename(p) for p in sorted(glob.glob(N + '/*')) if os.path.isdir(p) and os.path.basename(p) not in ('models', 'index') and glob.glob(p + '/*.wav')])
