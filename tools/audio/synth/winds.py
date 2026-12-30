"""Sustained melodic instruments. Line and section are what the scores use; behind them are three engines:
  measured.py   additive synthesis from the measured partials of real single notes (trumpet, harmon mute, flugel, horn, trombone, tuba, clarinet, flute, quena, tenor, alto, solo strings)
  ensemble.py   string sections layered from recorded section notes
  _additive     the purely calculated model below: additive synthesis with fixed body/bore resonances (partials move through the formants when vibrato/portamento
                move the pitch), dynamics -> brightness, breath/bow noise. It plays zampona, whistle and choir, and everything else when the measured notes are not there."""
import math
import numpy as np
from numba import njit
from .dsp import *
from . import dsp, measured, ensemble
from .strings import N2F


@njit(cache=True, fastmath=True)
def _addv(f, amp, bright, slope0, slope1, oddness, form, fl0, fdl, K, ph0, hf):
    """f: Hz (n), amp (n), bright 0..1 (n). partial k gain = k^-(slope) * formant(k f); slope from slope0 (soft) to slope1 (loud)"""
    n = len(f); out = np.zeros(n); H = 48; NF = len(form)
    nb = n // H + 1
    ph = ph0
    ga = np.zeros(K + 1); gb = np.zeros(K + 1)
    phase = np.zeros(1); phase[0] = ph0
    def_g = 0.0
    for b in range(nb + 1):
        i = min(b * H, n - 1)
        fr = f[i]; br = bright[i]; sl = slope0 + (slope1 - slope0) * br
        for k in range(1, K + 1):
            fk = fr * k
            if fk > 20500.0: gb[k] = 0.0; continue
            x = (math.log(fk) - fl0) / fdl
            if x < 0: x = 0.0
            if x > NF - 1.001: x = NF - 1.001
            j = int(x); r = x - j
            g = (form[j] * (1 - r) + form[j + 1] * r) * k ** (-sl)
            if k % 2 == 0: g *= oddness
            g *= 1.0 / (1.0 + (fk / (hf[0] + (hf[1] - hf[0]) * br)) ** 2)
            if fk > 18000: g *= (20500.0 - fk) / 2500.0
            gb[k] = g * amp[i]
        if b > 0:
            i0 = (b - 1) * H; i1 = min(b * H, n)
            for i2 in range(i0, i1):
                r = (i2 - i0) / H
                c = math.cos(ph); s = math.sin(ph)
                # Chebyshev recurrence for sin(k ph)
                s0 = 0.0; s1 = s; v = 0.0; c2 = 2 * c
                for k in range(1, K + 1):
                    v += (ga[k] + (gb[k] - ga[k]) * r) * s1
                    t = c2 * s1 - s0; s0 = s1; s1 = t
                out[i2] = v
                ph += 6.283185307179586 * f[i2] / 48000.0
                if ph > 6.283185307179586: ph -= 6.283185307179586
        for k in range(1, K + 1): ga[k] = gb[k]
    return out


def formant(points):
    """[(Hz, dB)...] -> table on a log axis"""
    p = sorted(points); lf = np.log([q[0] for q in p]); g = [q[1] for q in p]
    x = np.linspace(math.log(20.), math.log(22000.), 256)
    return 10 ** (np.interp(x, lf, g) / 20), math.log(20.), (math.log(22000.) - math.log(20.)) / 255


INST = {
    # slope soft, slope loud, even-partial factor, hf corner soft/loud, formants, noise(level, band rel f0 or abs), attack, vib(depth cents, rate, delay), partials, scoop cents
    'trumpet': dict(sl=(1.9, .35), odd=1, hf=(1500, 7000), form=[(80, -10), (300, -3), (1000, 2), (1500, 3), (2600, 0), (5000, -5), (9000, -16), (16000, -34)], nz=(.012, 1500, 7000), at=.035, vib=(16, 5.4, .28), K=44, sc=-38),
    'harmon': dict(sl=(1.2, .3), odd=1, hf=(2500, 8000), form=[(80, -30), (300, -20), (800, -12), (1400, 2), (1900, 6), (3000, 0), (5000, 2), (8000, -8), (16000, -30)], nz=(.02, 1800, 9000), at=.045, vib=(14, 5.0, .3), K=44, sc=-30),
    'flugel': dict(sl=(2.4, 1.0), odd=1, hf=(900, 3600), form=[(80, -6), (300, 1), (800, 2), (1600, -2), (3000, -9), (6000, -22), (16000, -45)], nz=(.02, 600, 4000), at=.05, vib=(15, 5.0, .35), K=36, sc=-35),
    'trombone': dict(sl=(2.0, .45), odd=1, hf=(900, 4600), form=[(40, -8), (150, 0), (500, 3), (900, 2), (1600, -2), (3500, -9), (8000, -24), (16000, -45)], nz=(.012, 500, 4000), at=.05, vib=(10, 4.8, .4), K=60, sc=-45),
    'horn': dict(sl=(2.3, .8), odd=1, hf=(800, 3000), form=[(50, -6), (200, 1), (450, 3), (900, 0), (1800, -5), (4000, -18), (12000, -45)], nz=(.014, 300, 2500), at=.055, vib=(3, 5, .6), K=48, sc=-35),
    'tuba': dict(sl=(2.2, .9), odd=1, hf=(500, 2300), form=[(30, -4), (90, 1), (250, 2), (600, -3), (1500, -14), (5000, -40)], nz=(.012, 200, 1500), at=.05, vib=(0, 5, 1), K=50, sc=-30),
    'tenor': dict(sl=(1.5, .55), odd=.85, hf=(1500, 6200), form=[(60, -8), (180, -1), (420, 3), (800, 1), (1300, 3), (2400, -2), (3300, 1), (6000, -10), (14000, -32)], nz=(.045, 900, 6500), at=.032, vib=(18, 5.1, .30), K=56, sc=-55),
    'alto': dict(sl=(1.4, .5), odd=.9, hf=(1800, 7000), form=[(80, -10), (260, -1), (600, 3), (1100, 2), (1900, 2), (3200, -1), (5000, -5), (9000, -16), (16000, -36)], nz=(.04, 1200, 8000), at=.028, vib=(18, 5.4, .28), K=48, sc=-45),
    'clarinet': dict(sl=(1.7, .8), odd=.10, hf=(1600, 5200), form=[(80, 0), (400, 1), (1200, 0), (2500, -2), (5000, -10), (12000, -34)], nz=(.018, 900, 6000), at=.035, vib=(5, 5, .5), K=40, sc=-12),
    'flute': dict(sl=(2.6, 1.6), odd=.8, hf=(2200, 6500), form=[(200, -3), (600, 1), (1200, 1), (2500, -2), (6000, -12), (14000, -30)], nz=(.075, 1, 5), at=.055, vib=(12, 5.2, .30), K=16, sc=-22),
    'quena': dict(sl=(2.0, 1.15), odd=.75, hf=(2400, 8000), form=[(200, -4), (500, 1), (1200, 3), (2400, 1), (3800, 1), (7000, -9), (14000, -28)], nz=(.13, 1, 6), at=.040, vib=(26, 5.6, .22), K=18, sc=-70),
    'zampona': dict(sl=(2.4, 1.6), odd=.32, hf=(1800, 5500), form=[(100, -2), (400, 1), (1000, 1), (2500, -3), (6000, -14), (14000, -32)], nz=(.30, 1, 5), at=.022, vib=(0, 5, 1), K=16, sc=-25),
    'whistle': dict(sl=(4.5, 3.6), odd=.6, hf=(4000, 9000), form=[(500, 0), (4000, 0), (12000, -10)], nz=(.035, 1, 2.2), at=.03, vib=(28, 5.8, .18), K=5, sc=-60),
    'violin': dict(sl=(1.25, .9), odd=1, hf=(3200, 8200), form=[(180, -9), (270, 2), (300, 0), (440, 3), (550, 3), (700, -2), (1000, -1), (1600, -3), (2500, 2), (3200, 0), (4500, -6), (7000, -14), (12000, -28)], nz=(.020, 1800, 9000), at=.06, vib=(22, 5.7, .16), K=48, sc=-18),
    'viola': dict(sl=(1.3, .95), odd=1, hf=(2400, 6500), form=[(120, -9), (220, 2), (350, 3), (600, 0), (900, 0), (1700, -3), (2600, -2), (5000, -11), (12000, -32)], nz=(.02, 1300, 7000), at=.07, vib=(20, 5.3, .2), K=56, sc=-15),
    'cello': dict(sl=(1.3, .9), odd=1, hf=(1700, 5600), form=[(55, -8), (100, 2), (190, 3), (300, 0), (420, 2), (700, -2), (1200, -3), (2000, -1), (3200, -8), (7000, -22), (14000, -40)], nz=(.018, 700, 5000), at=.075, vib=(20, 5.0, .2), K=64, sc=-15),
    'bassbow': dict(sl=(1.4, 1.0), odd=1, hf=(900, 3200), form=[(35, -4), (70, 2), (120, 2), (300, -1), (700, -4), (1600, -10), (4000, -26), (12000, -50)], nz=(.02, 400, 3000), at=.09, vib=(10, 4.6, .3), K=64, sc=-10),
    'choir_a': dict(sl=(1.5, 1.1), odd=1, hf=(2200, 5200), form=[(100, -4), (450, 2), (800, 6), (1150, 4), (1700, -10), (2600, -4), (2900, 0), (3600, -8), (6000, -22), (12000, -44)], nz=(.03, 1500, 7000), at=.12, vib=(20, 5.4, .25), K=48, sc=-25),
    'choir_o': dict(sl=(1.6, 1.2), odd=1, hf=(1600, 3800), form=[(100, -3), (300, 3), (450, 6), (800, 3), (1300, -14), (2600, -10), (2900, -8), (6000, -30), (12000, -50)], nz=(.02, 900, 4000), at=.13, vib=(18, 5.2, .3), K=48, sc=-25),
}


class Line:
    """monophonic expressive line. note(t, midi, dur, vel, slur=False, slide=secs, vib=mult, fall=semi, scoop=mult, trem=bool, acc=0..1, swell=[(x,g)..])"""
    def __init__(s, inst='trumpet', seed=1, gain=1.0, vib=1.0, noise=1.0, detune=0.0, human=1.0, form_shift=1.0, bright=0.0):
        s.p = INST[inst]; s.name = inst; s.ev = []; s.rng = np.random.default_rng(seed); s.g = gain; s.vibm = vib; s.nzm = noise
        s.det = detune; s.human = human; s.fs = form_shift; s.br = bright

    def note(s, t, m, dur, vel=0.8, **o):
        s.ev.append((float(t), float(m), float(dur), float(vel), o)); return s

    def render(s, n, player=0):
        """player>0 gives a different human (used by sections)"""
        if s.name in ('cello', 'viola') and not player and ensemble.available(s.name): return ensemble.render(s.name, s.ev, n, seed=len(s.ev) + 3, width=.45) * s.g        # the soloist's notes are too short to hold a long line; a small desk of the section sings it
        return measured.render_line(s, n, player) if measured.available(s.name) else s._additive(n, player)

    def _additive(s, n, player=0):
        p = s.p; rng = np.random.default_rng(hash((player, 77)) % 2 ** 31 + int(s.rng.integers(1 << 30)) * 0)
        E = sorted(s.ev, key=lambda e: e[0])
        if not E: return np.zeros(n)
        semi = np.zeros(n); amp = np.zeros(n); br = np.zeros(n)
        cur = E[0][1]; semi[:] = cur; det = s.det + (rng.normal(0, 7) if player else 0)
        vr = p['vib'][1] * (1 + (rng.normal(0, .06) if player else rng.normal(0, .01)))
        vph = rng.uniform(0, 6.28); at0 = p['at'] * (1 + (.25 * rng.standard_normal() if player else 0))
        for k, (t, m, d, v, o) in enumerate(E):
            t2 = t + (rng.normal(0, .011) if player else 0) * s.human
            i0 = max(0, int(t2 * SR)); nx = int(E[k + 1][0] * SR) if k + 1 < len(E) else n
            i1 = min(n, i0 + max(int(d * SR), 200)); tied = k + 1 < len(E) and E[k + 1][4].get('slur') and nx <= i1 + ms(60)
            if i0 >= n: break
            end = min(n, nx if tied else i1 + sec(.12)); L = end - i0
            if L <= 0: continue
            tt = np.arange(L) / SR
            slur = o.get('slur', False)
            q = np.full(L, m)
            if slur:
                gl = o.get('slide', .045); w = np.clip(tt / gl, 0, 1); w = w * w * (3 - 2 * w); q = cur + (m - cur) * w
            else:
                sc = p['sc'] * o.get('scoop', 1.0) * (1.1 - .5 * v); q = q + sc / 100 * np.exp(-tt / (.022 + .02 * o.get('scoop', 1.0)))
                if 'slide' in o: q = q + o.get('from', -2) * np.clip(1 - tt / o['slide'], 0, 1) ** 1.5
            vd = p['vib'][0] * s.vibm * o.get('vib', 1.0) / 100
            on = np.clip((tt - p['vib'][2] * (0.6 if d < .5 else 1)) / .30, 0, 1) if d > .25 else np.zeros(L)
            vb = np.sin(TWO_PI * vr * tt * (1 + .03 * np.sin(1.1 * tt)) + (vph if player else 0.0))
            q = q + vd * on * vb + .02 * smooth_noise(L, 3.0, rng)
            if 'fall' in o:
                ft = min(.35, d * .6); q = q + o['fall'] * np.clip((tt - (d - ft)) / ft, 0, 1.2) ** 1.6
            if 'bend' in o: q = q + np.interp(tt, [z[0] for z in o['bend']], [z[1] for z in o['bend']])
            semi[i0:end] = q; semi[end:] = m if not 'fall' in o else q[-1]; cur = m
            a = v ** 1.25
            sus = 0.80 + .2 * np.exp(-tt / .12) if d > .2 else np.ones(L)
            if 'swell' in o: sus = np.interp(tt / d, [z[0] for z in o['swell']], [z[1] for z in o['swell']])
            elif d > .7: sus = sus * (1 - .12 * np.exp(-((tt - .15) / .1) ** 2)) * (1 + .10 * np.sin(np.pi * np.clip(tt / d, 0, 1)))
            e = a * sus * (1 + .035 * smooth_noise(L, 7, rng)) * (1 + .05 * on * vb)
            at = at0 * (1.35 - .6 * v) * o.get('att', 1.0)
            if not slur: e *= 1 - np.exp(-tt / at * 2.6)
            else:
                pv = amp[i0 - 1] if i0 > 0 else 0; w = np.clip(tt / .05, 0, 1); dip = 1 - .16 * np.exp(-((tt - .015) / .018) ** 2); e = (pv * (1 - w) + e * w) * dip
            if not tied:
                r = int(d * SR); r = min(r, L)
                e[r:] *= np.exp(-np.arange(L - r) / (o.get('rel', .028) * SR))
            if o.get('trem'):   # bowed tremolo
                tr = 1 - .55 * (0.5 + 0.5 * np.sin(TWO_PI * (11.5 + rng.normal(0, .5)) * tt + rng.uniform(0, 6))) ; e *= tr
            amp[i0:end] = e; amp[end:min(n, end + 10)] = 0
            bb = np.clip(v * sus * .95 + o.get('acc', 0) * np.exp(-tt / .05) + s.br, 0, 1.2)
            if not slur: bb = bb * (1 - .75 * np.exp(-tt / (at * .9)))
            br[i0:end] = bb
        br = lp(br, 60, 1); amp = np.maximum(lp(amp, 220, 1), 0)
        f = N2F(semi + det / 100)
        form, f0l, fdl = formant([(a * s.fs, g) for a, g in p['form']])
        y = _addv(f, amp, np.clip(br, 0, 1.2), p['sl'][0], p['sl'][1], p['odd'], form, f0l, fdl, p['K'], float(rng.uniform(0, 6.28)), np.array(p['hf'], float))
        y /= math.sqrt(sum((j ** (-(p['sl'][0] + p['sl'][1]) / 2)) ** 2 for j in range(1, p['K'] + 1)))
        nz = p['nz']; w = rng.standard_normal(n)
        if nz[1] < 20:   # breath resonating with the bore: noise band follows pitch
            fr = np.minimum(f, 5000)
            b = svf(w, fr, 9.0, 'bp') * 1.2 + svf(w, np.minimum(fr * 2, 11000), 7.0, 'bp') * .8 + bp(w, 1500, 9000, 1) * .35
        else: b = bp(w, nz[1], nz[2], 1)
        y = y + b * nz[0] * s.nzm * amp * (1.2 - .5 * np.clip(br, 0, 1)) * 2.0
        return y * s.g * .32


def section(inst, events, n, players=6, seed=1, spread=.8, vib=1.0, center=0.0, human=1.0, gain=1.0, oct_div=None):
    """several independent players on the same part -> stereo"""
    if players >= 3 and ensemble.available(inst):
        y = ensemble.render(inst, events, n, seed=seed, width=.35 + .6 * spread); a = (float(np.clip(center, -1, 1)) + 1) * math.pi / 4; return y * np.array([math.cos(a), math.sin(a)]) * math.sqrt(2) * gain
    out = np.zeros((n, 2))
    for k in range(players):
        ln = Line(inst, seed=seed * 100 + k, vib=vib, human=human, form_shift=1 + .015 * ((k * 37) % 5 - 2))
        ln.ev = list(events)
        y = ln.render(n, player=seed * 50 + k + 1)
        out += pan(y, float(np.clip(center + spread * ((k + .5) / players * 2 - 1), -1, 1)))
    return out * gain / math.sqrt(players)


class Strings:
    """string orchestra: note() events split into violins/violas/cellos/basses by register; polyphonic via voices"""
    def __init__(s, seed=1, size=5, spread=.85): s.ev = []; s.seed = seed; s.size = size; s.spread = spread
    def note(s, t, m, d, v=.7, **o): s.ev.append((t, m, d, v, o)); return s
    def chord(s, t, ms_, d, v=.6, **o):
        for i, m in enumerate(ms_): s.note(t, m, d, v, voice=i, **o)
        return s
    def render(s, n):
        out = np.zeros((n, 2)); V = {}
        for e in s.ev: V.setdefault(e[4].get('voice', 0), []).append(e)
        for vi, E in V.items():
            avg = np.mean([e[1] for e in E])
            inst, c = ('violin', -.35) if avg >= 64 else (('viola', .05) if avg >= 55 else (('cello', .35) if avg >= 40 else ('bassbow', .45)))
            out += section(inst, E, n, s.size if inst != 'bassbow' else max(2, s.size // 2), seed=s.seed * 10 + vi, spread=s.spread * .5, center=c)
        return out


class Choir:
    def __init__(s, seed=1, vowel='a', size=4): s.ev = []; s.seed = seed; s.v = vowel; s.size = size
    note = Strings.note; chord = Strings.chord
    def render(s, n):
        out = np.zeros((n, 2)); V = {}
        for e in s.ev: V.setdefault(e[4].get('voice', 0), []).append(e)
        for vi, E in V.items(): out += section('choir_' + s.v, E, n, s.size, seed=s.seed * 10 + vi, spread=.9, human=1.6)
        return out
