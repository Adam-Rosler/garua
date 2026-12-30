"""Struck / keyed instruments: piano (modal, hammer model, 3 strings), Rhodes-like tine piano, vibraphone/marimba/celesta,
drawbar organ, combo (transistor) organ, accordion, pipe organ. Each class: .note(t, midi, dur, vel) ... .render(n) -> stereo"""
import math
import numpy as np
from numba import njit
from .dsp import *
from . import dsp
from .strings import N2F, body_ir, cab_ir
from . import struck                          # single notes of real instruments; without them the models below play


class Poly:
    """base: collects notes, renders each through .voice(midi, dur, vel, opts) -> mono/stereo, mixes with pan law by pitch"""
    spread = 0.5; gain = 1.0; tail = 0.0
    def __init__(s, seed=1, **kw):
        s.ev = []; s.rng = np.random.default_rng(seed); s.cache = {}
        for k, v in kw.items(): setattr(s, k, v)

    def note(s, t, m, dur, vel=0.8, **o):
        s.ev.append((float(t), float(m), float(dur), float(vel), o)); return s

    def chord(s, t, ms_, dur, vel=0.7, roll=0.0, **o):
        for i, m in enumerate(ms_):
            s.note(t + roll * i, m, dur - roll * i, vel * (1 + 0.05 * s.rng.standard_normal()), **o)
        return s

    def panpos(s, m):
        return float(np.clip((m - 62) / 36.0, -1, 1) * s.spread)

    def post(s, y):
        return y

    def render(s, n):
        out = np.zeros((n, 2))
        for (t, m, d, v, o) in sorted(s.ev, key=lambda e: e[0]):
            if t * SR >= n: continue
            s._t0 = t; y = s.voice(m, d, v, o)
            if y is None: continue
            if y.ndim == 1: y = dsp.pan(y, s.panpos(m))
            add_at(out, y, int(round(t * SR)), s.gain)
        return s.post(out)


# ------------------------------------------------------------------ piano
class Piano(Poly):
    """modal piano: stiff-string partials, velocity dependent hammer low-pass, strike-point comb, 3 slightly detuned strings,
    double decay, soundboard knock. pedal=True lets notes ring. tone: 0 felt/upright .. 1 bright grand"""
    spread = 0.55; tone = 0.5; pedal = 0.0; gain = 0.22

    def render(s, n): return struck.render('piano', s.ev, n, s.rng, ped=s.pedal, tone=s.tone, width=s.spread / .55) if struck.available('piano') else super().render(n)

    def voice(s, m, dur, vel, o):
        vb = round(vel * 12) / 12; f0 = float(N2F(m)); key = (m, vb, s.tone)
        if key not in s.cache:
            rng = np.random.default_rng(int(m * 131 + vb * 1000))
            B = 10 ** (-3.55 + 0.028 * (m - 50) if m > 50 else -3.55 + 0.012 * (50 - m))
            K = int(min(70, max(6, 11000 / f0)))
            k = np.arange(1, K + 1); f = f0 * k * np.sqrt(1 + B * k * k) / math.sqrt(1 + B)
            strike = 0.122
            fc = (520 + 2600 * vb ** 1.7) * (0.55 + 0.9 * s.tone) * (1 + 0.010 * (m - 60))   # hammer felt hardness
            A = np.abs(np.sin(np.pi * k * strike)) / k ** 0.65 / (1 + (f / fc) ** 2) ** 0.9
            A *= np.interp(np.log(f), np.log([30, 70, 140, 300, 900, 2500, 6000, 12000]), [.12, .4, .9, 1.0, .95, .9, .6, .25])
            t1 = 13.0 * 2 ** (-(m - 30) / 17.0); t1 = max(t1, .35)
            ta = t1 / (1 + 0.10 * k + (f / 5200) ** 1.5)
            tb = np.minimum(t1 * 2.6 / (1 + .06 * k + (f / 5200) ** 1.5), 18)
            L = sec(min(9.0, max(1.2, t1 * 1.2)))
            det = [(-0.55, .33), (0.12, .36), (0.62, .31)] if m > 44 else ([(-.3, .5), (.35, .5)] if m > 33 else [(0, 1.0)])
            y = np.zeros(L)
            for c, w in det:
                fk = f * 2 ** (c * (1 + .3 * rng.standard_normal()) / 1200)
                y += modes(L, fk, A * w * (1 + 0.10 * rng.standard_normal(K)), ta, tb, 0.14, rng.uniform(-.25, .25, K), attack=0.0006)
            # hammer + key-bed knock through soundboard modes
            L2 = sec(.12); nz = rng.standard_normal(L2) * np.exp(-np.arange(L2) / (0.0035 * SR))
            kn = modes(L2, [82, 118, 171, 236, 312, 455, 660, 910], [1, .9, .8, .7, .5, .4, .3, .2], [.12, .11, .10, .09, .07, .05, .04, .03], phases=rng.uniform(0, 6.28, 8))
            y[:L2] += (kn * 0.05 + bp(nz, 180, 2600 + 2500 * vb, 1) * 0.10) * (0.25 + vb)
            y *= vb ** 1.55 * 1.9 * (1.0 if m < 84 else 1.0 - (m - 84) * .02)
            s.cache[key] = y
        y = s.cache[key]
        ped = o.get('ped', s.pedal)
        L = min(len(y), sec(dur + ped) + sec(.35))
        z = y[:L].copy(); off = min(L, sec(dur + ped))
        rel = 0.10 if m < 76 else 0.35
        z[off:] *= decay(L - off, rel * 1.6) if L > off else 1
        return fade(z, 0, .01)

    def post(s, y):
        ir = _soundboard()
        n = len(y)
        w = conv(y, ir)[:n]
        return y * 0.72 + w * 0.55


_SB = {}


def _soundboard():
    if 'sb' in _SB: return _SB['sb']
    rng = np.random.default_rng(5); n = sec(.32); out = np.zeros((n, 2))
    for c in range(2):
        fr = np.exp(rng.uniform(math.log(65), math.log(9000), 420))
        a = np.interp(np.log(fr), np.log([60, 120, 300, 1000, 3000, 9000]), [.7, 1, 1, .8, .5, .15]) * rng.standard_normal(420)
        tt = np.interp(np.log(fr), np.log([60, 300, 1500, 9000]), [.34, .26, .14, .05])
        out[:, c] = modes(n, fr, a, tt, phases=rng.uniform(0, 6.28, 420))
    out /= np.sqrt((out ** 2).sum() / 2); _SB['sb'] = out
    return out


# ------------------------------------------------------------------ electric tine piano (invented model)
class TinePiano(Poly):
    """tine + tone-bar modes through an offset magnetic pickup (even harmonics grow with velocity), stereo vibrato optional"""
    spread = 0.25; trem = (4.6, 0.35); drive = 1.2; gain = 0.30

    def voice(s, m, dur, vel, o):
        f0 = float(N2F(m)); vb = round(vel * 14) / 14; key = (m, vb)
        if key not in s.cache:
            t1 = 7.5 * 2 ** (-(m - 40) / 20.0); L = sec(min(7, t1 * 1.1 + .3))
            e = modes(L, [f0, f0 * 1.0007], [.86, .14], [t1, t1 * 1.4], attack=.0012)
            bell = modes(L, [f0 * 6.267, f0 * 17.55], [.18 * vb ** 1.4, .05 * vb ** 2], [.55 * 2 ** (-(m - 60) / 30), .16])
            x = (e + bell) * vb ** 1.2
            off = 0.32 + 0.10 * math.sin(m * 1.7)           # pickup alignment differs per key
            g = 1.0 + 1.1 * vb
            y = 1 / (1 + (x * g + off) ** 2 * 1.6); y = np.concatenate([[0], np.diff(y)]) * SR / (TWO_PI * f0) * 0.95
            th = modes(sec(.05), [140, 310, 900, 2300], [.5, .4, .25, .12], [.04, .03, .015, .008]) * .06 * vb
            y[:len(th)] += th
            s.cache[key] = fade(lp(y, 7000, 1), .0004, .02)
        y = s.cache[key]; ped = o.get('ped', 0.0)
        L = min(len(y), sec(dur + ped) + sec(.25)); z = y[:L].copy(); off = min(L, sec(dur + ped))
        z[off:] *= decay(L - off, .16)
        return z

    def post(s, y):
        y = tanh_sat(y * 1.6, s.drive, .12) / 1.6
        y = eq(y, ('ls', 160, .7, -2), ('peak', 420, .8, -1.5), ('hs', 3000, .7, 2.0))
        if s.trem: y = tremolo(y, s.trem[0], s.trem[1], 0.5, 1.0)
        return y


# ------------------------------------------------------------------ mallets
class Mallet(Poly):
    """kind: vibes | marimba | glock | celesta | musicbox | kalimba"""
    kind = 'vibes'; motor = 4.8; gain = 0.28; spread = .7

    def render(s, n): return s.post(struck.render(s.kind, s.ev, n, s.rng, pan=lambda m: .6 * s.panpos(m))) if struck.available(s.kind) else super().render(n)

    def voice(s, m, dur, vel, o):
        f0 = float(N2F(m)); vb = round(vel * 12) / 12; key = (m, vb, s.kind)
        if key not in s.cache:
            R = dict(vibes=([1, 4.0, 10.1, 17.6], [1, .16, .05, .02], [6.5, 2.2, .5, .2], .0010, 3200),
                     marimba=([1, 3.93, 9.8, 16.5], [1, .22, .07, .03], [1.1, .28, .08, .05], .0007, 2600),
                     glock=([1, 2.76, 5.40, 8.93], [1, .5, .28, .12], [3.6, 2.0, .9, .4], .0002, 9000),
                     celesta=([1, 2.02, 4.1, 6.3], [1, .22, .12, .05], [2.4, 1.2, .5, .2], .0005, 5200),
                     musicbox=([1, 2.0, 5.95, 11.2], [1, .1, .32, .10], [2.2, 1.0, .7, .25], .0002, 9000),
                     kalimba=([1, 5.4, 12.1, 2.0], [1, .22, .10, .05], [1.5, .18, .06, .4], .0004, 4200))[s.kind]
            sc = 2 ** (-(m - 60) / 26.0); L = sec(min(8, R[2][0] * sc * 1.1 + .1))
            fr = np.array(R[0]) * f0
            a = np.array(R[1]) / (1 + (fr / (R[4] * (0.4 + 1.3 * vb))) ** 2) ** .5
            y = modes(L, np.concatenate([fr, fr[:1] * 1.0009]), np.concatenate([a, a[:1] * .25]), np.concatenate([np.array(R[2]) * sc, [R[2][0] * sc * 1.2]]), attack=R[3])
            nL = sec(.03); rng = np.random.default_rng(int(m))
            y[:nL] += bp(rng.standard_normal(nL), 300, 4000, 1) * np.exp(-np.arange(nL) / (.002 * SR)) * .10 * vb
            s.cache[key] = y * vb ** 1.3
        y = s.cache[key]; ped = o.get('ped', 0.0)
        if s.kind in ('marimba', 'glock', 'musicbox', 'kalimba') or o.get('let'): return fade(y.copy(), 0, .02)
        L = min(len(y), sec(dur + ped) + sec(.4)); z = y[:L].copy(); off = min(L, sec(dur + ped)); z[off:] *= decay(L - off, .30)
        return z

    def post(s, y):
        if s.kind == 'vibes' and s.motor:
            t = np.arange(len(y)) / SR
            a = 1 - .32 * (0.5 - 0.5 * np.cos(TWO_PI * s.motor * t)); y = (y.T * a).T
        return y


# ------------------------------------------------------------------ organs
@njit(cache=True, fastmath=True)
def _addsyn(ph0, inc, amp, env, out):
    n = len(env)
    for k in range(len(inc)):
        c = math.cos(inc[k]); s = math.sin(inc[k]); x = math.cos(ph0[k]); y = math.sin(ph0[k]); a = amp[k]
        for i in range(n):
            out[i] += a * y * env[i]
            t = x * c - y * s; y = x * s + y * c; x = t


class Drawbar(Poly):
    """tonewheel-style organ: 9 drawbars, key click, percussion, rotary speaker. speed: function/array 0..1"""
    bars = (8, 8, 8, 0, 0, 0, 0, 0, 0); perc = .5; speed = None; gain = .10; spread = 0; drive = 2.0; rot = True

    def voice(s, m, dur, vel, o):
        f0 = float(N2F(m)); n = sec(dur) + sec(.03)
        r = np.array([.5, 1.5, 1, 2, 3, 4, 5, 6, 8]); f = r * f0
        f = np.where(f > 5600, f / 2, f); b = np.array(o.get('bars', s.bars), float); a = np.where(b > 0, 10 ** ((b - 8) * 3 / 20), 0)
        e = np.ones(n); na = ms(2.5); e[:na] = np.linspace(0, 1, na); e[-ms(8):] = np.linspace(1, 0, ms(8)); e[sec(dur):] *= np.linspace(1, 0, n - sec(dur))
        y = np.zeros(n); _addsyn(s.rng.uniform(0, 6.28, 9), TWO_PI * f / SR, a, e, y)
        L = min(n, ms(5)); y[:L] += hp(s.rng.standard_normal(L), 1500, 1) * np.linspace(1, 0, L) * .35
        if s.perc:
            L = min(n, sec(.4)); y[:L] += s.perc * np.sin(TWO_PI * f0 * 2 * np.arange(L) / SR) * decay(L, .45)
        return y * (0.75 + .25 * vel)

    def post(s, y):
        x = mono(y); x = tube(x * 1.3, s.drive) / 1.3
        if not s.rot: return stereo(eq(x, ('hs', 5000, .7, -6)))
        return leslie(x, s.speed)


@njit(cache=True, fastmath=True)
def _harm(ph, a, env, out):
    """sum of a[k] sin((k+1) ph) for a moving phase (Chebyshev recursion)"""
    for i in range(len(ph)):
        s1 = math.sin(ph[i]); c = 2 * math.cos(ph[i]); p = 0.; q = s1; r = 0.
        for k in range(len(a)): r += a[k] * q; p, q = q, c * q - p
        out[i] += r * env[i]


class ComboOrgan(Poly):
    """1960s transistor combo organ (generic). Twelve master oscillators with one shared vibrato; dividers below them, so octaves are locked in phase; square waves turned into
    flute, reed and string tabs by filters that sit at fixed frequencies; contacts that close one after the other; a small tube amplifier and its loudspeaker"""
    tab = 'flute+reed'; vib = (6.1, .10); gain = .055; spread = 0; edge = -9.

    def render(s, n):
        """body: notes of a real electric organ through a slow rotary speaker; on top, `edge` dB below, the transistor model with its reeds and key clicks"""
        y = super().render(n)
        if not struck.available('tonewheel') or not s.ev: return y
        x = struck.held('tonewheel', s.ev, n, s.rng, width=.8); r = lambda z: float(np.sqrt(np.mean(z ** 2)) + 1e-12); return x * (r(y) / r(x)) + y * 10 ** (s.edge / 20)

    def voice(s, m, dur, vel, o):
        n = sec(dur) + ms(6); t = s._t0 + np.arange(n) / SR; pc = int(round(m)) % 12; f0 = float(N2F(m)) * 2 ** (2.6 * math.sin(pc * 5.1 + .7) / 1200); w = TWO_PI * s.vib[0]
        ph = TWO_PI * f0 * (t - s.vib[1] * .0578 / w * np.cos(w * t)); y = np.zeros(n); reed = 'reed' in s.tab
        T = [(1., 1.0, 'f'), (2., .50, 'f')] + ([(1., .85, 'r'), (2., .30, 's')] if reed else [(3., .22, 'f')]) + ([(.5, .55, 'f')] if 'bass' in s.tab else [])
        for mult, g, kind in T:
            f = f0 * mult; K = int(min(60, 11000 / f)); k = np.arange(1, K + 1); fk = f * k; sq = np.where(k % 2 == 1, 1. / k, 0.)
            if kind == 'f': a = sq / (1 + (fk / (1.5 * max(f, 330.))) ** 2) ** .9 + .012 / k                                      # flute: square behind a two-pole low-pass
            elif kind == 'r': a = 1. / k * (.35 + 1.3 / (1 + ((fk - 1250) / 620) ** 2) + .55 / (1 + ((fk - 2900) / 800) ** 2)) / (1 + (fk / 4600) ** 4)            # reed: stair-step saw through two resonances
            else: a = 1. / k * (fk / 1800) / (1 + (fk / 1800) ** 2) ** .5 / (1 + (fk / 6000) ** 4)
            d = int(abs(s.rng.normal(0, .0016)) * SR); e = np.zeros(n); r = max(8, n - ms(6) - sec(dur) + int(abs(s.rng.normal(0, .0016)) * SR)); e[d:] = 1.; b = ms(.35); e[d:d + b] = np.linspace(0, 1, b)[:len(e[d:d + b])]
            e1 = min(n, sec(dur) + r); e[e1:] = 0; e[max(0, e1 - b):e1] *= np.linspace(1, 0, len(e[max(0, e1 - b):e1])); _harm(ph * mult, a * g, e, y)
        return y * (.82 + .18 * vel)

    def post(s, y):
        x = mono(y); pk = np.sqrt(np.mean(x[np.abs(x) > 1e-5] ** 2)) if np.any(np.abs(x) > 1e-5) else 1.; x = hp(x / pk * .22, 110, 1); x = tube(x * 1.8, 1.9) / 1.8; x = conv(x, cab_ir('twin'))[:len(x)]
        return stereo(eq(x, ('peak', 420, .8, -2.), ('peak', 1300, .8, 2.), ('hs', 4500, .7, -3)) / .22 * pk)


# ------------------------------------------------------------------ accordion
class Accordion(Poly):
    """free reeds: narrow pulses, 2-3 ranks with musette detune, cassotto-like formants, bellows swell + noise"""
    musette = (-9.0, 0.0, 11.0); octave = 0.35; gain = .085; spread = .35; bass = False; swell = True

    def render(s, n):
        if not struck.available('accordion') or s.bass: return super().render(n)
        E = s.ev; s.ev = [e for e in E if e[1] < 52]; y = super().render(n) if s.ev else np.zeros((n, 2)); s.ev = E                      # below the range of the recorded reeds the model plays
        return y + struck.held('accordion', [e for e in E if e[1] >= 52], n, s.rng, swell=s.swell, pan=s.panpos)

    def voice(s, m, dur, vel, o):
        n = sec(dur) + sec(.05); f0 = float(N2F(m)); t = np.arange(n) / SR
        at = .028 if m > 60 else .045
        e = (1 - np.exp(-t / at * 2.2)); e[sec(dur):] *= np.exp(-np.arange(n - sec(dur)) / (0.012 * SR))
        if s.swell: e *= (0.82 + 0.25 * np.sin(np.pi * np.clip(t / max(dur, .05), 0, 1)) ** .8)
        e *= 1 + .03 * smooth_noise(n, 5, s.rng)
        y = np.zeros(n); drift = 2 ** ((-10 * np.exp(-t / .02)) / 1200)
        ranks = [(c, 1.0) for c in (s.musette if not s.bass else (0.0,))] + [(0.7, s.octave, .5 if not s.bass else 2.0)]
        for r in ranks:
            mult = r[2] if len(r) > 2 else 1.0
            f = f0 * mult * 2 ** ((r[0] + s.rng.normal(0, .8)) / 1200) * drift
            w = .16 + .05 * e
            y += pulse(f, w, phase=s.rng.random()) * r[1]
        y *= e * (.45 + .6 * vel)
        y += bp(s.rng.standard_normal(n), 900, 5000, 1) * e * .010
        fc = 2300 + 2600 * vel * e
        return svf(y, fc, .7, 'lp')

    def post(s, y):
        y = eq(y, ('hp', 90, .7), ('peak', 520, .9, 3), ('peak', 1150, 1.2, 2.5), ('peak', 2500, 1.4, 2.0), ('hs', 6000, .7, -6))
        return y


# ------------------------------------------------------------------ pipe organ
class PipeOrgan(Poly):
    """principal chorus + flutes + mixture + pedal reed; per-pipe random tuning, chiff, wind noise"""
    stops = 'principal'; gain = .035; spread = .5
    RANK = dict(principal='organ', plenum='organ', reed='organ', flute='organ_soft', celeste='organ_soft', pedal='organ_pedal')

    def render(s, n):
        if not all(struck.available(k) for k in set(s.RANK.values())): return super().render(n)
        y = np.zeros((n, 2))
        for k in sorted(set(s.RANK.values())):
            E = [e for e in s.ev if s.RANK[e[4].get('stops', s.stops)] == k]
            if E: y += struck.held(k, E, n, s.rng, width=1.)
        return y

    def voice(s, m, dur, vel, o):
        st = o.get('stops', s.stops); n = sec(dur) + sec(.12); t = np.arange(n) / SR; f0 = float(N2F(m))
        P = dict(principal=[(1, 1.0, 'p'), (2, .7, 'p'), (4, .4, 'p')], plenum=[(1, 1, 'p'), (2, .8, 'p'), (3, .45, 'p'), (4, .55, 'p'), (6, .33, 'p'), (8, .3, 'p'), (12, .16, 'p')],
                 flute=[(1, 1, 'f'), (2, .35, 'f')], pedal=[(.5, 1.2, 'f'), (1, .8, 'p'), (.5, .5, 'p')], celeste=[(1, .8, 's'), (1.0045, .8, 's')], reed=[(1, .7, 'r'), (2, .4, 'p')])[st]
        y = np.zeros(n); rng = s.rng
        for mult, g, kind in P:
            f = f0 * mult * 2 ** (rng.normal(0, 1.6) / 1200)
            if f > 9000: continue
            K = int(min(24 if kind in 'rs' else 14, 14000 / f)); k = np.arange(1, K + 1)
            a = {'p': 1 / k ** 1.35, 'f': np.where(k % 2 == 1, 1 / k ** 2.4, .12 / k ** 2), 's': np.exp(-((k - 2.5) / 4.) ** 2) / k ** .4, 'r': 1 / k ** .7 * np.exp(-k / 14)}[kind].copy()
            a *= 1 + .12 * rng.standard_normal(K)
            at = np.clip(.10 * (200 / f) ** .5, .018, .14)
            e = 1 - np.exp(-t / at * 2.5); off = sec(dur); e[off:] *= np.exp(-np.arange(n - off) / (.03 * SR))
            sp = np.zeros(n); _addsyn(rng.uniform(0, 6.28, K), TWO_PI * f * k / SR, a, e, sp)
            ch = np.zeros(n); L = min(n, sec(.09)); ch[:L] = bp(rng.standard_normal(L), max(80, f * 1.6), min(f * 5, 15000), 1) * np.sin(np.pi * np.arange(L) / L) ** 2
            wn = bp(rng.standard_normal(n), min(f * .9, 9000), min(f * 4, 16000), 1) * e
            y += g * (sp * .5 + ch * .10 + wn * .006)
        return y

    def post(s, y):
        return hp(y, 25, 1)
