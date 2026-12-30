"""Arranging helpers shared by all GARUA tracks: harmonic map, genre rhythm sections, walking bass, comping, an improviser, vintage and lo-fi finishing."""
import os, sys, math, random
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); sys.path[:0] = [os.path.join(R, 'tools/audio')] if os.path.join(R, 'tools/audio') not in sys.path else []
for _k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ.setdefault(_k, '2')      # the machine is shared; spinning BLAS threads are slower than two
import numpy as np
from synth.dsp import *
from synth import dsp, theory as T
from synth.theory import mel, midi, transpose, diatonic, chordal, voicing, voicings, frets, bass_note, ch, near, scale
from synth.song import Song, master, trim_tail
from synth.strings import *
from synth.keys import *
from synth.winds import *
from synth.perc import Kit
from synth.synths import *


class M(Song):
    """Song + harmonic map. harm(bar, 'Am:3 | E7:3 | Am G:2') : one chord per bar, or several with beats"""
    def __init__(s, *a, **k): super().__init__(*a, **k); s.hm = []; s.info = {}
    def harm(s, bar, txt, times=1):
        bars = [b.split() for b in txt.replace('\n', ' ').split('|') if b.strip()]
        for r in range(times):
            for i, b in enumerate(bars):
                q = 0.0
                for w in b:
                    c, _, d = w.partition(':'); d = float(d) if d else s.bpb / len(b); s.hm.append((bar + r * len(bars) + i, q, c, d)); q += d
        s.hm.sort(); return bar + times * len(bars)
    def at(s, bar, beat=0.0):
        r = None
        for b, q, c, d in s.hm:
            if (b, q) <= (bar, beat + 1e-6): r = c
            else: break
        return r
    def cells(s, bar, bars):
        """[(bar, beat, chord, beats)] inside a range"""
        return [(b, q, c, d) for b, q, c, d in s.hm if bar <= b < bar + bars]

    # ------------------------------------------------------------ comping
    def strum_grid(s, tr, bar, bars, pat, step=.5, pos=0, vel=.6, dur=.45, spread=.016, mute=None, top=None, human=4, tuning=None, **o):
        """pat per bar: D down U up d/u soft x muted chop B bass only . rest"""
        g = s.tr[tr]['inst']; tn = tuple(tuning or T.STD)
        for b in range(bars):
            for i, c in enumerate(pat):
                if c == '.': continue
                q = i * step; k = s.at(bar + b, q); fr = frets(k, pos, tn, top=top); 
                if fr is None: continue
                t = s.t(bar + b, q) + s.h(human)
                if c == 'B': j = next(j for j, f in enumerate(fr) if f is not None); g.note(t, tn[j] + fr[j], s.dur(bar + b, q, dur * 2), s.hv(vel * 1.05), string=j, **o); continue
                up = c in 'Uu'; v = vel * (.62 if c in 'du' else 1.) * (.9 if up else 1.); ln = s.dur(bar + b, q, dur)
                if c == 'x': g.strum(t, fr, .06, s.hv(v * .8), spread=.010, mute=.9)
                else: g.strum(t, fr, ln, s.hv(v), up=up, spread=spread * s.rng.uniform(.8, 1.3), skip=(0, 1) if up else (), **o)
    def comp(s, tr, bar, bars, pat, step=.5, center=60, n=4, vel=.55, dur=.5, rootless=True, spread=15, **o):
        """keyboard comping: digits/x hits on a grid with voice-led voicings"""
        inst = s.tr[tr]['inst']; prev = getattr(s, '_pv_' + tr, None); last = None
        for b in range(bars):
            P = pat[b % len(pat)] if isinstance(pat, (list, tuple)) else pat
            for i, c in enumerate(P):
                if c == '.': continue
                q = i * step; k = s.at(bar + b, q); 
                if k != last: prev = voicing(k, center, n, prev, rootless, spread); last = k
                L = 1; 
                while c in 'LX' and i + L < len(P) and P[i + L] == '-': L += 1
                if c == '-': continue
                v = vel * (1.15 if c == 'X' else (.7 if c == 'o' else 1.)); d = s.dur(bar + b, q, step * L if c in 'LX' and L > 1 else dur); t = s.t(bar + b, q) + s.h(4)
                for j, m in enumerate(prev): inst.note(max(0, t + abs(s.rng.normal(0, .003))), m, d, s.hv(v * (1.08 if j == len(prev) - 1 else .94)), **o)
        setattr(s, '_pv_' + tr, prev)
    def pad(s, tr, bar, bars, center=60, n=4, vel=.5, rootless=False, over=.15, **o):
        inst = s.tr[tr]['inst']; prev = getattr(s, '_pv_' + tr, None)
        for b, q, c, d in s.cells(bar, bars):
            prev = voicing(c, center, n, prev, rootless)
            for j, m in enumerate(prev): inst.note(s.t(b, q, False) + s.h(6), m, s.dur(b, q, d) + over, s.hv(vel, .04), **({**o, 'voice': j} if type(inst).__name__ in ('Strings', 'Choir') else o))
        setattr(s, '_pv_' + tr, prev)
    def arp(s, tr, bar, bars, order, step=.5, pos=0, vel=.55, dur=1.2, human=5, let=True, **o):
        """finger-picked arpeggio on guitar strings: order like 'p i m a m i' or string indexes 5..0 ; p = bass string of the chord, digits = string from the top (1 = high e)"""
        g = s.tr[tr]['inst']; od = order.split() if isinstance(order, str) else order
        for b in range(bars):
            for i, w in enumerate(od):
                if w == '.': continue
                q = i * step; k = s.at(bar + b, q); fr = frets(k, pos); idx = [j for j, f in enumerate(fr) if f is not None]
                for z in w.split('+'):
                    if z == 'p': j = idx[0]
                    elif z == 'P': j = idx[1]
                    else: j = 6 - int(z)
                    if fr[j] is None: j = min(idx, key=lambda a: abs(a - j))
                    g.note(max(0, s.t(bar + b, q) + s.h(human)), T.STD[j] + fr[j], s.dur(bar + b, q, dur), s.hv(vel * (1.12 if z in 'pP' else 1.)), string=j, **o)

    # ------------------------------------------------------------ basses
    def walk(s, tr, bar, bars, vel=.7, lo=28, hi=48, skip=.12, two=False):
        """walking bass: roots on changes, chord/scale tones between, chromatic or fifth approach on the last beat"""
        inst = s.tr[tr]['inst']; cur = None; C = s.cells(bar, bars + 1) or s.cells(bar, bars)
        for i, (b, q, c, d) in enumerate(C):
            if b >= bar + bars: break
            k = ch(c); nx = ch(C[i + 1][2]) if i + 1 < len(C) else ch(C[0][2]); root = near(k.bass, cur if cur else 36); root = root if lo <= root <= hi else (root + 12 if root < lo else root - 12); tgt = near(nx.bass, root); tgt = tgt if lo <= tgt <= hi else (tgt + 12 if tgt < lo else tgt - 12); n = int(round(d)); L = [root]
            if two: L = [root] + ([near(k.pcs[2], root)] if d >= 2 else []); st = d / max(1, len(L))
            else:
                st = 1.0; tones = sorted({m for m in range(lo, hi + 1) if m % 12 in k.pcs}); scl = sorted({m for m in range(lo, hi + 1) if m % 12 in {(k.root + z) % 12 for z in ([0, 2, 3, 5, 7, 9, 10] if k.minor else ([0, 2, 4, 5, 7, 9, 10] if '7' in k.q and 'maj' not in k.q else [0, 2, 4, 5, 7, 9, 11]))}})
                dirn = 1 if tgt >= root or s.rng.random() < .35 else -1
                for z in range(1, n):
                    p = L[-1]
                    if z == n - 1: a = tgt + s.rng.choice([-1, 1, 7 if tgt + 7 <= hi else -5], p=[.45, .35, .20]); L.append(int(a)); continue
                    pool = tones if s.rng.random() < .6 else scl; cand = [m for m in pool if 0 < (m - p) * dirn <= 5] or [m for m in pool if 0 < abs(m - p) <= 5] or [p]; L.append(int(s.rng.choice(cand)))
                    if L[-1] > hi - 3: dirn = -1
                    if L[-1] < lo + 3: dirn = 1
            for z, m in enumerate(L):
                t = s.t(b, q + z * st) + s.h(5) + .004; inst.note(max(0, t), m, s.dur(b, q + z * st, st * .94), s.hv(vel * (1.06 if z % 2 == 0 else 1.)))
                if not two and s.rng.random() < skip and s.swing: inst.note(s.t(b, q + z * st + .5), m, s.dur(b, 0, .3), vel * .45, mute=.5)
            cur = L[-1]
    def riff(s, tr, bar, bars, pat, vel=.75, lo=28, hi=45, step=.25, dur=.9, **o):
        """bass pattern by degree per bar: tokens deg[@len] on a grid of `step`; R root 3 third 5 fifth 8 octave 7 seventh 6 sixth, b approach from below, . rest, - hold"""
        inst = s.tr[tr]['inst']; tk = pat.split()
        for b in range(bars):
            for i, w in enumerate(tk):
                if w in '.-': continue
                q = i * step; k = ch(s.at(bar + b, q)); r = bass_note(k, lo, hi); L = 1
                while i + L < len(tk) and tk[i + L] == '-': L += 1
                nx = ch(s.at(*((bar + b, q + step * L) if q + step * L < s.bpb - 1e-6 else (bar + b + 1, 0))) or k.sym)
                acc = '^' in w; gh = 'p' in w; w = w.strip('^p')
                iv = {'R': 0, '8': 12, '5': 7 if 7 in [z % 12 for z in k.iv] or 6 not in [z % 12 for z in k.iv] else 6, '3': 3 if k.minor else 4, '7': 10 if 11 not in k.iv else 11, '6': 9, '2': 2, '4': 5, '-5': -5}.get(w)
                m = r + iv if iv is not None else (near(nx.bass, r) - 1 if w == 'b' else near(nx.bass, r) + 1)
                while m > hi + 7: m -= 12
                inst.note(max(0, s.t(bar + b, q) + s.h(4)), m, s.dur(bar + b, q, step * L * dur), s.hv(vel * (1.2 if acc else 1) * (.45 if gh else 1)), **({**o, 'mute': .7} if gh else o))

    # ------------------------------------------------------------ rhythm sections
    def cumbia(s, kit, bar, bars, full=True, campana=True, congas=True, fill=True, bongo=False, hat=False, soft=1.0):
        P = {'guiro_long': 'x...x...x...x...', 'guiro_down': '..o...o...o...o.', 'guiro_up': '...o...o...o...o', 'kick': 'x.......x.......' if full else 'x...............'}
        if congas: P.update({'conga_mute': '..o...o...o...o.', 'conga_slap': '....x.......x...', 'tumba': '..............x.', 'conga': '......x.......xx' if full else '......x.......x.'})
        if campana: P['bell'] = 'X...x...X...x...'
        if bongo: P.update({'bongo_hi': 'x.o.o.o.x.o.o.o.', 'bongo_lo': '......x.......x.'})
        if hat: P['hat'] = '..x...x...x...x.'
        P['cascara'] = '..o.o.o...o.o.o.' if full else '................'
        for b in range(bars):
            last = fill and b % 8 == 7; Q = dict(P)
            if last: Q.update({'cascara': '..o.o.o.........', 'timbal_hi': '........x.xx....', 'timbal_lo': '............x.x.', 'conga_slap': '....x...........'})
            s.beat(kit, bar + b, Q, .25, 1, soft, human=5, late={'guiro_up': 6, 'conga': 4, 'bell': -2})
            if last: s.tr[kit]['inst'].hit('crash', s.t(bar + b + 1, 0), .5 * soft) if b < bars - 1 else None
    def vals(s, kit, bar, bars, vel=1., spoon=True, var=True):
        A = [{'cajon': 'x.....', 'cajon_slap': '..x.x.', 'cajon_tap': '.o.o.o'}, {'cajon': 'x..o..', 'cajon_slap': '..x.x.', 'cajon_tap': '.o...o'}, {'cajon': 'x...x.', 'cajon_slap': '..x..x', 'cajon_tap': '.o.o..'}]
        for b in range(bars):
            k = 0 if not var else (2 if b % 8 == 7 else (1 if b % 4 == 3 else 0)); s.beat(kit, bar + b, A[k], .5, 1, vel, human=6)
            if spoon: s.beat(kit, bar + b, {'castanet': '..x.xo' if b % 4 != 3 else '..xoxo'}, .5, 1, vel * .75, human=6)
    def hits(s, kit, bar, name, beats, vel=.8):
        for q in beats: s.tr[kit]['inst'].hit(name, s.t(bar, q) + s.h(3), s.hv(vel))
    def fillt(s, kit, bar, pat, step=.25, start=0., vel=1.):
        """fill: string of letters h/m/l toms, s snare, k kick, c crash"""
        N = dict(h='tom_hi', m='tom_mid', l='tom_lo', s='snare', k='kick', c='crash', t='timbal_hi', T='timbal_lo', g='ghost', r='timbal_rim')
        for i, c in enumerate(pat):
            if c in N: s.tr[kit]['inst'].hit(N[c], s.t(bar, start + i * step) + s.h(3), s.hv(vel * (.7 + .3 * i / len(pat))))


# ---------------------------------------------------------------- improviser
def improv(song, bar, bars, sc, lo, hi, seed=0, cells=None, rest=.18, motif=.45, leap=.22, start=None, chroma=.08, end_long=True, phr=2):
    """phrase-based solo line: rhythm cells, motif repetition with transposition, chord tones on strong beats, approach notes. sc = pitch classes (list) or function(chord)->pcs"""
    r = random.Random(seed); cells = cells or [[1, .5, .5], [.5, .5, 1], [.5, .5, .5, .5], [1.5, .5], [.75, .25, 1], [2]]; out = []; cur = start or (lo + hi) // 2; mem = None; B = song.bpb; fn = sc if callable(sc) else (lambda c: sc); up = r.random() < .5
    for p in range(0, bars, phr):
        b0 = p * B; L = min(phr, bars - p) * B; q = 0. if r.random() > rest * 1.5 else r.choice([.5, 1.])
        if mem and r.random() < motif: rh, ct = mem; tr_ = r.choice([-2, -1, 1, 2]); use = True
        else:
            rh = []; use = False
            while sum(rh) < L - B * .35: rh += r.choice(cells)
            ct = None
        path = []; i = 0; stop = L - (B * .25 if p + phr < bars else 0)
        for d in rh:
            if q >= stop - .01: break
            c = ch(song.at(bar + int((b0 + q) // B), (b0 + q) % B)); pcs = [x % 12 for x in fn(c)]; strong = abs((q % 1)) < .01 and int(q) % 2 == 0; lad = [m for m in range(lo, hi + 1) if m % 12 in pcs]; tones = [m for m in lad if m % 12 in c.pcs] or lad
            if use and i < len(ct): st = ct[i]
            else:
                if cur > hi - 4: up = False
                elif cur < lo + 4: up = True
                elif r.random() < .22: up = not up
                st = (r.choice([1, 1, 1, 2]) if r.random() > leap else r.choice([3, 4])) * (1 if up else -1)
            j = min(range(len(lad)), key=lambda z: abs(lad[z] - cur)); j2 = max(0, min(len(lad) - 1, j + st)); m = lad[j2]
            if strong: m = min(tones, key=lambda z: abs(z - m) + (.6 if z == cur else 0))
            path.append(m - cur if False else j2 - j); dd = min(d, stop - q); o = ''
            if r.random() < chroma and i > 0 and out: o += 'g'
            if dd >= 1.: o += 'v'
            if i and abs(st) == 1 and dd <= .5 and r.random() < .3: o += 'h'
            if i == 0: o += '^'
            if r.random() > rest * .6 or i == 0: out.append((b0 + q, m, dd, o))
            cur = m; q += d; i += 1
        if out and end_long: b_, m_, d_, o_ = out[-1]; c = ch(song.at(bar + int(b_ // B), b_ % B)); m2 = min([m for m in range(lo, hi + 1) if m % 12 in c.pcs[:3]], key=lambda z: abs(z - m_)); out[-1] = (b_, m2, max(d_, min(1.5, b0 + L - b_)), 'v')
        if not use: mem = (rh, path)
    return out


# ---------------------------------------------------------------- finishing colours
def vintage(x, seed=1, year=1955):
    """old shellac/tape transfer: narrow band, mono, soft saturation, wow, crackle"""
    y = mono(x); y = hp(lp(y, 5200 if year > 1950 else 3800, 2), 130, 2); y = dsp.eq(y, ('peak', 1100, .8, 3), ('peak', 2700, 1.1, 3)); y = tanh_sat(y * 2.2, 2.0) / 2; y = wow(y, 1.1, .62, .05, seed); rng = np.random.default_rng(seed); z = vinyl(len(y), rng, 1.6, 1.6)
    return stereo(y) * .95 + z * .55


def lofi(x, seed=1, amt=1.):
    y = wow(x, 1.6 * amt, .45, .06, seed); y = dsp.eq(y, ('hs', 6500, .7, -6 * amt), ('ls', 120, .7, 1.5), ('peak', 320, .8, 1.5)); y = tape(y * 1.8, 1.5) / 1.6; return y


class Clip:
    """audio placed on the timeline: risers, impacts, vocal lines"""
    def __init__(s): s.ev = []
    def add(s, t, x, g=1., pan=0.): s.ev.append((t, x, g, pan)); return s
    def render(s, n):
        out = np.zeros((n, 2))
        for t, x, g, p in s.ev: add_at(out, dsp.pan(x, p) if x.ndim == 1 else x, int(round(t * SR)), g)
        return out


def sweep(s, pts, n):
    """geometric automation curve from [(bar, value), ...]"""
    return np.exp(np.interp(np.arange(n), [sec(s.t(b)) for b, _ in pts], np.log([v for _, v in pts])))


def duck(x, times, depth=.6, rel=.2): g = sidechain(len(x), times, depth, rel); return x * (g[:, None] if x.ndim == 2 else g)


def kick_times(kit, names=('k909', 'kdeep', 'ktech', 'k808', 'kdem', 'kick', 'kick_lofi')): return sorted(e[0] for e in kit.ev if e[1] in names)
