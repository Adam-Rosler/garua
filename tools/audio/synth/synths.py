"""Subtractive / FM synthesisers for the electronic, urban and film cues."""
import math
import numpy as np
from .dsp import *
from . import dsp
from .strings import N2F
from .keys import Poly


class Synth(Poly):
    """polyphonic virtual analogue. osc=[(kind, semitones, cents, gain)], uni=(voices, cents, spread), filt=(cutoff, env octaves, res, keytrack),
    amp/fenv=(a,d,s,r), mode ladder|svf|none"""
    osc = [('saw', 0, 0, 1.0)]; uni = (1, 0, 0); filt = (2400, 1.5, .2, .4); amp = (.005, .2, .7, .15); fenv = (.005, .25, .2, .2); mode = 'ladder'; drive = 1.0
    gain = .12; spread = .3; sub = 0.0; nz = 0.0; vib = None; hpf = 30; fmod = None

    def voice(s, m, dur, vel, o):
        a, d, su, r = o.get('amp', s.amp); on = max(1, sec(dur)); n = on + sec(r); f0 = float(N2F(m)); rng = s.rng
        f = np.full(n, f0)
        if 'glide' in o: st, tg = o['glide']; f = f * 2 ** (st / 12 * np.clip(1 - np.arange(n) / sec(tg), 0, 1))
        if s.vib: f = f * 2 ** (s.vib[0] / 12 * np.sin(TWO_PI * s.vib[1] * np.arange(n) / SR + rng.uniform(0, 6)) * np.clip(np.arange(n) / sec(max(.01, s.vib[2])), 0, 1))
        nv, dt, sp = s.uni; out = np.zeros((n, 2)); det = np.linspace(-1, 1, nv) if nv > 1 else [0.0]
        for i, q in enumerate(det):
            x = np.zeros(n)
            for k, se, ce, g in s.osc:
                fr = f * 2 ** ((se + (ce + q * dt) / 100) / 12)
                x += g * (pulse(fr, .27, phase=rng.random()) if k == 'pulse' else (np.sin(TWO_PI * (phase_of(fr) + rng.random())) if k == 'sine' else dsp.osc(fr, k, phase=rng.random())))
            out += dsp.pan(x, sp * (q if i % 2 else -q))
        out /= math.sqrt(nv)
        if s.sub: out += (s.sub * np.sin(TWO_PI * phase_of(f / 2)))[:, None]
        if s.nz: out += s.nz * rng.standard_normal((n, 2))
        if s.mode != 'none':
            c, e, q, kt = o.get('filt', s.filt); fa, fd, fs, fr_ = s.fenv; env = adsr(on, fa, fd, fs, fr_, n)
            cut = c * 2 ** (e * env * (.4 + .6 * vel) + kt * (m - 60) / 12)
            if s.fmod is not None: cut = cut * s.fmod(o.get('_t', 0.0), n)
            cut = np.clip(cut, 40, 19000)
            out = ladder(out, cut, q, s.drive) if s.mode == 'ladder' else svf(out, cut, .7 + 6 * q, 'lp')
        return (out.T * adsr(on, a, d, su, r, n)).T * vel ** 1.2

    def render(s, n):
        s.ev = [(t, m, d, v, {**o, '_t': t}) for t, m, d, v, o in s.ev]
        return super().render(n)

    def post(s, y): return hp(y, s.hpf, 2)


def preset(name, seed=1, **kw):
    P = dict(
        pluck=dict(osc=[('saw', 0, -4, .6), ('square', 0, 5, .4)], filt=(700, 3.0, .18, .5), amp=(.002, .35, .0, .2), fenv=(.001, .18, .0, .15), gain=.16),
        glass=dict(osc=[('tri', 0, 0, .8), ('sine', 12, 3, .35), ('sine', 19, 0, .12)], filt=(3000, 1.2, .05, .4), amp=(.004, 1.2, .15, .6), fenv=(.002, .5, .2, .4), gain=.15),
        warmpad=dict(osc=[('saw', 0, 0, .7), ('tri', -12, 4, .4)], uni=(5, 14, .9), filt=(650, 1.1, .08, .5), amp=(.9, 1.5, .85, 1.6), fenv=(1.4, 2.5, .6, 1.5), gain=.085),
        airpad=dict(osc=[('saw', 0, 0, .5), ('saw', 12, 6, .25), ('square', 0, -7, .2)], uni=(7, 20, 1.0), filt=(1300, .8, .05, .4), amp=(1.4, 1.5, .8, 2.4), fenv=(2, 3, .6, 2), gain=.07, nz=.015),
        juno=dict(osc=[('saw', 0, 0, .6), ('pulse', 0, 3, .4)], uni=(3, 9, .7), filt=(900, 1.6, .15, .5), amp=(.02, .8, .75, .45), fenv=(.02, .7, .35, .4), gain=.10, sub=.2),
        stab=dict(osc=[('saw', 0, -6, .5), ('saw', 0, 6, .5), ('square', -12, 0, .25)], uni=(3, 10, .8), filt=(900, 2.6, .22, .4), amp=(.002, .22, .0, .12), fenv=(.001, .16, .0, .1), gain=.14, drive=1.4),
        lead=dict(osc=[('saw', 0, -5, .5), ('square', 0, 5, .4)], filt=(1500, 1.8, .2, .6), amp=(.01, .3, .8, .12), fenv=(.01, .4, .5, .2), vib=(.12, 5.4, .35), gain=.13),
        super=dict(osc=[('saw', 0, 0, 1)], uni=(7, 22, .95), filt=(3800, 1.6, .05, .5), amp=(.01, .6, .75, .3), fenv=(.01, .6, .5, .3), gain=.10),
        organ_house=dict(osc=[('sine', 0, 0, 1), ('sine', 12, 0, .55), ('sine', 19, 0, .30), ('sine', 24, 0, .2)], mode='none', amp=(.002, .25, .25, .08), gain=.20),
        bell=dict(osc=[('sine', 0, 0, .8), ('sine', 24, 4, .3), ('sine', 31, -3, .16), ('sine', 40, 0, .07)], mode='none', amp=(.001, 1.6, .0, .8), gain=.16),
        brassy=dict(osc=[('saw', 0, -5, .5), ('saw', 0, 6, .5)], uni=(3, 8, .6), filt=(500, 2.6, .12, .5), amp=(.03, .3, .8, .15), fenv=(.06, .35, .55, .2), gain=.12, drive=1.2),
        choirpad=dict(osc=[('saw', 0, 0, .5), ('saw', 0, 9, .5)], uni=(5, 18, 1), filt=(1100, .4, .28, .3), mode='svf', amp=(.6, 1, .85, 1.3), gain=.05),
    )[name]
    return Synth(seed, **{**P, **kw})


class MonoSynth:
    """monophonic synth line with glide, accents and continuous phase: basses, acid, leads"""
    def __init__(s, wave='saw', cut=400., env=2.5, res=.5, dec=.18, drive=2., glide=.05, amp=(.003, .2, .8, .05), sub=0., det=0., gain=.35, key=.3, vib=None, seed=1, cutmod=None):
        s.__dict__.update(locals()); del s.__dict__['s']; s.ev = []
    def note(s, t, m, dur, vel=.8, **o): s.ev.append((t, m, dur, vel, o)); return s
    def render(s, n):
        E = sorted(s.ev, key=lambda e: e[0])
        if not E: return np.zeros(n)
        semi = np.full(n, float(E[0][1])); amp = np.zeros(n); fe = np.zeros(n); acc = np.zeros(n); cur = E[0][1]
        for k, (t, m, d, v, o) in enumerate(E):
            i0 = int(t * SR);
            if i0 >= n: break
            nx = int(E[k + 1][0] * SR) if k + 1 < len(E) else n; on = max(1, int(d * SR)); tie = k + 1 < len(E) and E[k + 1][4].get('slide') and nx <= i0 + on + ms(40)
            end = min(n, nx if tie else min(nx, i0 + on + sec(s.amp[3]))); L = end - i0; tt = np.arange(L) / SR
            if L <= 0: continue
            if o.get('slide'): semi[i0:] = m; g = np.clip(tt / s.glide, 0, 1); semi[i0:end] = cur + (m - cur) * (1 - (1 - g) ** 2)
            else: semi[i0:] = m
            if 'bend' in o: semi[i0:end] += np.interp(tt, [q[0] for q in o['bend']], [q[1] for q in o['bend']])
            cur = m; e = adsr(min(on, L) if not tie else L, *s.amp, n_total=L) * v ** 1.1
            if o.get('slide') and i0 > 0: w = np.clip(tt / .01, 0, 1); e = amp[i0 - 1] * (1 - w) + np.maximum(e, v * s.amp[2]) * w
            else:
                k2 = min(L, ms(2)); pr = amp[i0 - 1] if i0 > 0 else 0; e[:k2] = np.maximum(e[:k2], pr * np.linspace(1, 0, k2))
            amp[i0:end] = e; amp[end:] = 0
            ac = o.get('acc', 0.); f = np.exp(-tt / (o.get('dec', s.dec) * (0.55 if ac else 1))) * (.55 + .45 * v + .5 * ac)
            fe[i0:end] = f if not o.get('slide') else np.maximum(fe[i0 - 1] * np.exp(-tt / s.dec), .3 * f); acc[i0:end] = ac
        if s.vib: semi = semi + s.vib[0] * np.sin(TWO_PI * s.vib[1] * np.arange(n) / SR)
        f = N2F(semi); x = np.sin(TWO_PI * phase_of(f)) if s.wave == 'sine' else dsp.osc(f, s.wave) if s.wave != 'pulse' else pulse(f, .3)
        if s.det: x = .6 * x + .6 * dsp.osc(f * 2 ** (s.det / 1200), s.wave if s.wave != 'pulse' else 'square', phase=.3)
        if s.sub: x = x + s.sub * np.sin(TWO_PI * phase_of(f if s.wave == 'sine' else f / 2))
        cm = 1.0 if s.cutmod is None else s.cutmod
        cut = np.clip(s.cut * cm * 2 ** (s.env * fe + s.key * (semi - 48) / 12), 30, 18000)
        y = ladder(x, cut, np.clip(s.res + .12 * acc, 0, .97), s.drive)
        return hp(y * amp * (1 + .35 * acc), 25, 2) * s.gain


class FM(Poly):
    """4-operator FM keys/bells: ratio/index pairs"""
    ops = [(1.0, 1.0, .9, 1.8), (14.0, .35, .35, .15)]; amp = (.002, 1.6, .0, .3); gain = .2; spread = .4
    def voice(s, m, dur, vel, o):
        on = sec(dur); n = on + sec(s.amp[3]); f0 = float(N2F(m)); t = np.arange(n) / SR; md = np.zeros(n)
        for r, ix, k, dc in s.ops[1:]: md += ix * (vel ** k) * np.exp(-t / dc) * np.sin(TWO_PI * f0 * r * t)
        r, ix, k, dc = s.ops[0]; md += ix * vel ** k * np.exp(-t / dc) * np.sin(TWO_PI * f0 * r * t)
        y = np.sin(TWO_PI * f0 * t + md) * adsr(on, *s.amp, n_total=n) * vel ** 1.2
        return y


def riser(dur, rng, f1=300., f2=9000., tone=None):
    n = sec(dur); t = np.linspace(0, 1, n); x = rng.standard_normal((n, 2)); y = svf(x, f1 * (f2 / f1) ** (t ** 1.4), 2.2, 'bp') * (t ** 2)[:, None]
    if tone: y += (np.sin(TWO_PI * phase_of(tone * 2 ** (2 * t ** 1.5))) * t ** 2 * .25)[:, None]
    return fade(y, .01, .01)


def downer(dur, rng):
    n = sec(dur); t = np.linspace(0, 1, n); x = rng.standard_normal((n, 2)); return svf(x, 9000 * (.03 ** t), 1.2, 'lp') * ((1 - t) ** 2)[:, None]


def impact(rng, dur=3.0, f=42.):
    n = sec(dur); t = np.arange(n) / SR; y = np.sin(TWO_PI * np.cumsum(f + 90 * np.exp(-t / .05)) / SR) * np.exp(-t / .55)
    z = lp(rng.standard_normal((n, 2)), 1800, 1) * np.exp(-t / .25)[:, None] * .5; return tanh_sat(stereo(y) + z, 1.6)


def sidechain(n, times, depth=.75, rel=.22, att=.004):
    """gain curve ducked at each trigger time (s)"""
    g = np.zeros(n); L = sec(rel * 3); e = np.exp(-np.arange(L) / (rel * SR * .55)); a = ms(att * 1000); e[:a] *= np.linspace(0, 1, a)
    for t in times:
        i = int(t * SR)
        if i < n: k = min(L, n - i); g[i:i + k] = np.maximum(g[i:i + k], e[:k])
    return 1 - depth * g


def vinyl(n, rng, crackle=1.0, hiss=1.0):
    """surface noise: dust ticks, a few pops, hiss, 33 rpm rumble - stereo"""
    out = np.zeros((n, 2)); k = int(n / SR * 9 * crackle);
    for i in rng.integers(0, max(1, n - 2000), k):
        L = int(rng.uniform(8, 60)); g = rng.standard_normal(L) * np.exp(-np.arange(L) / (L / 4)); a = rng.pareto(2.2) * .012; p = rng.uniform(-.7, .7)
        add_at(out, dsp.pan(g, p), i, min(a, .22))
    out = lp(hp(out, 500, 1), 9000, 1); out += shaped_noise(n, [50, 300, 2000, 7000, 14000, 20000], [-12, -20, -8, 0, -6, -20], rng)[:, None] * .0016 * hiss
    out += (lp(rng.standard_normal(n), 60, 2) * .02)[:, None]
    return out
