"""Arranger, humaniser, mixer and mastering chain."""
import math
import numpy as np
from .dsp import *
from . import dsp
from . import theory as T


class Song:
    """time is addressed as (bar, beat) with bars counted from 0. feel: swing 0..0.33 on `swing_unit` (beats). Bar 0 lies `lead` seconds after the first sample, so that
    a bow, a breath or an early hand is not cut off; loops fold that moment onto their end (cues.fold)."""
    def __init__(s, name, bpm=100., bpb=4, seed=1, swing=0.0, swing_unit=.5, tail=3.0, tempo=None, lead=.09):
        s.name = name; s.bpm = bpm; s.bpb = bpb; s.rng = np.random.default_rng(seed); s.seed = seed; s.swing = swing; s.su = swing_unit; s.tail = tail; s.lead = lead
        s.tempo = sorted(tempo or [(0, bpm)]); s.tr = {}; s.bars = 0; s.mark = []; s._tm = None; s.notes = {}

    # ---- clock
    def _map(s):
        """integrate a piecewise-linear bpm curve on a 1/16 beat grid"""
        N = int((s.bars + 40) * s.bpb * 16) + 1; b = np.arange(N) / 16.0
        q = np.interp(b, [x[0] * s.bpb for x in s.tempo], [x[1] for x in s.tempo]); s._tm = np.concatenate([[0], np.cumsum(60.0 / q[:-1] / 16)]); s._n = N

    def t(s, bar, beat=0.0, swing=True):
        b = bar * s.bpb + beat
        if s.swing and swing:
            u = s.su; k = math.floor(b / u + 1e-6); f = b / u - k
            if k % 2 == 1: b = b + s.swing * u * (1 - f)
        if s._tm is None or b * 16 + 2 > s._n: s._map()
        x = b * 16; i = int(x); return s.lead + (float(s._tm[i] + (s._tm[i + 1] - s._tm[i]) * (x - i)) if b >= 0 else b * 60 / s.tempo[0][1])

    def dur(s, bar, beat, d): return s.t(bar, beat + d, False) - s.t(bar, beat, False)

    def section(s, name, bars):
        a = s.bars; s.bars += bars; s.mark.append((name, a, bars)); s._tm = None; return a

    # ---- humanise
    def h(s, ms_=5.0): return float(np.clip(s.rng.normal(0, ms_), -2.2 * ms_, 2.2 * ms_)) / 1000.0
    def hv(s, v, a=.06): return float(np.clip(v * (1 + s.rng.normal(0, a)), .03, 1.1))

    # ---- tracks
    def track(s, name, inst, gain=0.0, pan=0.0, eq=None, comp=None, fx=None, rev=0.0, dly=0.0, bus='mix', width=None, stem=None, mono=False, auto=None, spr=0.0, lv=None):
        s.tr[name] = dict(lv=lv, inst=inst, gain=gain, pan=pan, eq=eq, comp=comp, fx=fx, rev=rev, dly=dly, bus=bus, width=width, stem=stem or name, mono=mono, auto=auto, spr=spr); return inst

    def play(s, tr, bar, notes, vel=.75, legato=.95, human=5.0, late=0.0, vh=.06, beat=0.0, **common):
        """notes = mel() list or string; writes them to track `tr` translating the articulation letters to instrument options"""
        if isinstance(notes, str): notes = T.mel(notes)[0]
        inst = s.tr[tr]['inst'] if isinstance(tr, str) else tr; nm = tr if isinstance(tr, str) else 'x'; prev_h = False
        for (b, m, d, o) in notes:
            t0 = s.t(bar, beat + b) + s.h(human) + late / 1000; dd = s.dur(bar, beat + b, d) * (0.45 if '.' in o else (1.25 if '~' in o else legato))
            v = vel * (1.22 if '^' in o else 1.0) * (1.4 if '!' in o else 1.0) * (.62 if '-' in o else 1.0) * (.4 if 'p' in o else 1.0); v = s.hv(v, vh); k = dict(common)
            s.notes.setdefault(nm, []).append((bar * s.bpb + beat + b, m, d, v))
            mod = type(inst).__name__
            if mod == 'Plucked':
                if 'h' in o: k['hammer'] = True
                if '/' in o: k['slide'] = (-2, .075)
                if 's' in o: k['slide'] = (-4, .16)
                if 'g' in o: k['slide'] = (2, .05)
                if 'b' in o: k['bend'] = [(0, -2), (.05, -1.8), (min(.22, dd * .5), 0)]
                if 'v' in o or (dd > .55 and 'novib' not in k): k.setdefault('vib', (.22 if 'v' in o else .10, 5.6, .16))
                if 'f' in o: k['fall'] = (-5, min(.18, dd * .5))
                if 't' in o:      # tremolo picking
                    k.pop('vib', None); q = max(2, int(round(dd / .078))); dt = dd / q
                    for i in range(q): inst.note(t0 + i * dt + s.h(2), m, dt * 1.02, s.hv(v * (.72 + .28 * (i == 0) + .10 * math.sin(i * .5)), .08), **k)
                    continue
            elif mod == 'Line':
                if 'h' in o: k['slur'] = True
                if '/' in o: k['slide'] = .09; k['from'] = -2
                if 's' in o: k['slide'] = .2; k['from'] = -4
                if 'v' in o: k['vib'] = 1.8
                if 'f' in o: k['fall'] = -4
                if '^' in o: k['acc'] = .5
                if 'b' in o: k['scoop'] = 3.0
                if 't' in o: k['trem'] = True
            elif mod == 'MonoSynth':
                if 'h' in o or '/' in o: k['slide'] = True
                if '^' in o: k['acc'] = 1.0
            elif 'g' in o and mod in ('Piano', 'Accordion', 'ComboOrgan', 'Drawbar', 'TinePiano'):
                inst.note(t0 - .055, m + 1, .06, v * .7)
            k.pop('novib', None)
            if mod in ('Piano', 'TinePiano', 'Mallet', 'Accordion', 'ComboOrgan', 'Drawbar', 'PipeOrgan', 'Synth', 'FM', 'Line', 'MonoSynth', 'Plucked', 'Strings', 'Choir'): inst.note(max(0, t0), m, max(.03, dd), v, **k)
            if 'o' in o: inst.note(max(0, t0), m + 12, max(.03, dd), v * .8, **k)
        return s

    def beat(s, kit, bar, pats, step=.25, bars=1, vel=1.0, human=4.0, late=None, vmap=None):
        """drum grid: {'kick':'x...x...'}; X accent x normal o soft . rest, digits 1-9 = velocity tenths"""
        kt = s.tr[kit]['inst']; vm = vmap or {'X': .98, 'x': .76, 'o': .48, ',': .28}
        for r in range(bars):
            for nm, p in pats.items():
                p = p.replace(' ', '').replace('|', ''); L = len(p) * step
                for i, c in enumerate(p):
                    if c == '.': continue
                    v = int(c) / 9 if c.isdigit() else vm[c]
                    kt.hit(nm, max(0, s.t(bar, r * L + i * step) + s.h(human) + ((late or {}).get(nm, 0)) / 1000), s.hv(v * vel, .07))
        return s

    # ---- mixing
    def n(s): return sec(s.t(s.bars) + s.tail)

    def render(s, irs=None, dly=None, stems=False, verbose=False):
        """irs: dict(rev=(kind,kw), spr=...), dly=(time_s, fb, kind)"""
        n = s.n(); irs = irs or {}; kind = irs.get('rev', 'chamber'); kw = irs.get('kw', {}); ir = make_ir(kind, s.seed % 7 + 1, **kw)
        dry = {}; rv = {}; dl = {}; sp = {}
        for nm, k in s.tr.items():
            x = k['inst'].render(n) if hasattr(k['inst'], 'render') else k['inst'](n)
            if k['fx']: x = k['fx'](x)
            x = x[:n] if len(x) >= n else np.pad(x, ((0, n - len(x)),) + ((0, 0),) * (x.ndim - 1))
            if k['eq']: x = dsp.eq(x, *k['eq'])
            if k['comp']: x = dsp.comp(x, **k['comp'])
            if k['mono'] and x.ndim == 2: x = x.mean(1)
            x = dsp.pan(x, k['pan']) if x.ndim == 1 else (dsp.pan(x, k['pan']) if k['pan'] else x)
            if k['width'] is not None: x = dsp.width(x, k['width'])
            if k['lv'] is not None: x = x * db(np.clip(k['lv'] - lufs(x), -60, 60)) if np.abs(x).max() > 1e-6 else x        # automatic level: integrated loudness of the part inside the mix
            x = x * db(k['gain'])
            if k['auto'] is not None: x = x * s.curve(k['auto'], n)[:, None]
            g = k['stem']
            dry[g] = dry.get(g, 0) + x
            if k['rev']: rv[g] = rv.get(g, 0) + x * k['rev']
            if k['dly']: dl[g] = dl.get(g, 0) + x * k['dly']
            if k['spr']: sp[g] = sp.get(g, 0) + x * k['spr']
            if verbose: print(f"   {nm:12s} peak {np.abs(x).max():.2f} lufs {lufs(x):.1f}")
        out = {}
        for g in dry:
            y = dry[g]
            if g in dl and dly:
                e = (pingpong(dl[g], *dly[:2]) if len(dly) < 3 or dly[2] == 'pp' else echo(stereo(dl[g]), dly[0], dly[1])); y = y + e; rv[g] = rv.get(g, 0) + e * .25
            if g in rv: y = y + reverb(hp(rv[g], irs.get('hp', 180), 1), ir, 1.0)
            if g in sp: y = y + reverb(sp[g], spring_ir(s.seed % 3 + 1), 1.0)
            out[g] = y
        return out if stems else sum(out.values())

    def curve(s, pts, n):
        """automation [(bar, dB), ...]"""
        return 10 ** (np.interp(np.arange(n), [sec(s.t(b)) for b, _ in pts], [g for _, g in pts]) / 20)


# long-term third-octave levels (dB) of well-balanced records; the mastering EQ moves the mix part of the way towards one of these
TF = np.array([40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000], float)
CURVE = dict(pop=[-7, -1, 0, -2, -4, -5.5, -7, -9, -11, -13, -15.5, -19, -23.5, -32], club=[-2, 1, 0, -3, -6, -7.5, -9, -11, -12.5, -14, -16, -18.5, -22, -30], acoustic=[-20, -9, -2, 0, -1, -2.5, -4.5, -7, -9.5, -12, -15, -19.5, -25, -35],
             dark=[-9, -2, 0, -1, -3, -5, -8, -11, -14.5, -18, -22, -27.5, -34, -46], film=[-7, -3, 0, -1, -2.5, -4, -6.5, -9.5, -12.5, -15.5, -19, -24, -30, -40])


def ltas(x):
    f, p = signal.welch(mono(x), SR, nperseg=16384); return np.array([10 * np.log10(p[(f >= c / 1.122) & (f < c * 1.122)].sum() + 1e-14) for c in TF])


def tone_match(x, curve='pop', amt=.6, lim=5.5):
    d = np.array(CURVE[curve]) - ltas(x); w = np.array([.3, .7, 1, 1, 1, 1, 1, 1, 1, 1, 1, .9, .7, .4]); d = d - np.sum(d * w) / w.sum(); g = np.clip(d * amt, -lim, lim); g = np.convolve(np.pad(g, 1, 'edge'), [.25, .5, .25], 'valid')
    h = minphase_ir(np.concatenate([[15], TF, [21000]]), np.concatenate([[g[0]], g, [g[-1]]]), 2048); return conv(x, h)[:len(x)]


def master(x, target=-14.0, drive=1.15, tilt=0.0, glue=2.0, ceiling=-1.0, low=0.0, air=0.0, wid=None, lofi=None, curve='pop', amt=.6):
    """tonal balance -> tilt eq -> glue compression -> tape -> true-peak limiter at the requested loudness (iterated)"""
    x = hp(x, 26, 2)
    if curve: x = tone_match(x, curve, amt)
    x = x * db(-20 - lufs(x))
    if tilt: x = dsp.eq(x, ('ls', 250, .5, -tilt), ('hs', 2500, .5, tilt))
    if low: x = dsp.eq(x, ('ls', 95, .7, low))
    if air: x = dsp.eq(x, ('hs', 9000, .6, air))
    if glue: x = dsp.comp(x, -21, glue, .025, .20, 8, 1.0)
    if drive > 1: x = tape(x * 2.0, drive) / 2.0
    if wid is not None: x = dsp.width(x, wid)
    x = mono_low(x, 110)
    g = target - lufs(x)
    for _ in range(4):
        y = limiter(x * db(g), ceiling); e = target - lufs(y)
        if abs(e) < .12: break
        g += e * 1.1
    return y


def trim_tail(x, thr=-58., fade_s=.25, minlen=0):
    e = np.sqrt(np.convolve((x ** 2).max(1) if x.ndim == 2 else x ** 2, np.ones(2400) / 2400, 'same')); i = np.where(e > db(thr))[0]
    L = max(minlen, min(len(x), (i[-1] if len(i) else len(x)) + sec(fade_s))); q = np.abs(x[:sec(.2)]); q = q.max(1) if q.ndim == 2 else q; j = np.where(q > db(-46))[0]; a = max(0, int(j[0]) - ms(3)) if len(j) else 0                  # and nothing silent before the first sound
    return fade(x[a:L], 0.0005, fade_s)
