"""Percussion: acoustic (membrane / plate / box / shell modal models + contact noise), Afro-Peruvian and Caribbean hand
percussion, orchestral, and analogue-style drum machines. one(name, vel, rng) -> mono array (peak ~1 at vel 1)."""
import math
import numpy as np
from .dsp import *
from . import dsp, hits

MEMB = np.array([1.0, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.600, 3.652, 4.06, 4.15])


def _burst(n, rng, t60, f1, f2, order=1):
    x = bp(rng.standard_normal(n), f1, f2, order)
    return x / (np.abs(x[:max(64, min(n, 2000))]).max() + 1e-9) * decay(n, t60)


def _click(n, rng, ms_=1.2, fc=6000):
    x = np.zeros(n); k = max(3, ms(ms_)); x[:k] = np.hanning(k + 2)[1:-1] * (1 + .35 * rng.standard_normal(k)); return lp(x, fc, 1)


def _sweep(n, f0, f1, t, ph=0.0, curve=1.0):
    f = f1 + (f0 - f1) * np.exp(-np.arange(n) / (t * SR)); return np.sin(TWO_PI * np.cumsum(f) / SR + ph)


def _peak(x, g=1.0):
    return x / (np.abs(x).max() + 1e-9) * g


# ---------------------------------------------------------------- hand drums
def conga(vel, rng, f=196., kind='open'):
    n = sec(.9 if kind == 'open' else .35); t = np.arange(n) / SR; j = lambda s: 1 + s * rng.standard_normal()
    if kind == 'open':
        fr = f * np.array([1, 1.52, 2.03, 2.31, 2.74, 3.12, 3.7, 4.4]) * (1 + .004 * rng.standard_normal(8))
        a = np.array([1, .22, .17, .20, .08, .06, .04, .02]) * (1 + .3 * vel); a[0] = 1
        y = modes(n, fr, a, [.42, .20, .15, .12, .09, .07, .05, .04], phases=rng.uniform(-.4, .4, 8))
        sw = .045 * vel; y = _pitchdrop(y, sw, .018)
        y += _burst(n, rng, .028, 500, 5500) * .30 * vel + _click(n, rng, 1.6, 3500) * .25
    elif kind == 'slap':
        fr = np.array([f * 1.05, 410, 690, 930, 1240, 1710, 2230, 2950, 3800]) * (1 + .02 * rng.standard_normal(9))
        y = modes(n, fr, [.28, .35, .5, .6, .7, .55, .45, .3, .2], [.09, .08, .085, .075, .065, .055, .045, .035, .025], phases=rng.uniform(0, 6.28, 9))
        y += _burst(n, rng, .045, 900, 9000) * .9
    elif kind == 'mute':
        y = modes(n, f * np.array([1.03, 1.6, 2.2, 3.0]), [1, .3, .2, .1], [.085, .05, .04, .03]) + _burst(n, rng, .018, 400, 4000) * .3
    elif kind == 'bass':
        y = modes(n, [f * .47, f * .8, f * 1.3], [1, .4, .15], [.16, .08, .05]) + _burst(n, rng, .022, 150, 1500) * .35
    elif kind == 'tip':
        y = modes(n, [f * 1.0, 520, 860, 1300], [.4, .35, .3, .2], [.05, .04, .03, .025]) + _burst(n, rng, .014, 700, 5000) * .5
    return _peak(fade(y, .0002, .02), vel ** 1.3 * dict(open=1, slap=1, mute=.6, bass=.75, tip=.4)[kind])


def _pitchdrop(y, amt, t):
    n = len(y); tt = np.arange(n) / SR
    d = -amt * t * (1 - np.exp(-tt / t)) * SR
    src = np.arange(n) - d - amt * t * SR
    return np.interp(src, np.arange(n), y, left=0)


def bongo(vel, rng, hi=True, kind='open'):
    f = (430. if hi else 318.) * (1 + .006 * rng.standard_normal()); n = sec(.4)
    if kind == 'open':
        y = modes(n, f * np.array([1, 1.58, 2.13, 2.32, 2.7, 3.3]), [1, .3, .22, .2, .12, .08], [.17, .09, .07, .06, .05, .04], phases=rng.uniform(-.4, .4, 6))
        y = _pitchdrop(y, .05 * vel, .01) + _burst(n, rng, .018, 900, 8000) * .35
    else:
        y = modes(n, f * np.array([1.05, 1.9, 2.9, 4.1, 5.6]), [.4, .4, .4, .3, .2], [.05, .045, .04, .03, .02], phases=rng.uniform(0, 6, 5)) + _burst(n, rng, .022, 1200, 9000) * .6
    return _peak(fade(y, .0002, .02), vel ** 1.3 * (1 if kind == 'open' else .8))


def cajon(vel, rng, kind='bass'):
    """six-sided wooden box with snare strings"""
    n = sec(.6); t = np.arange(n) / SR; q = lambda k, s=.012: 1 + s * rng.standard_normal(k)
    plate = np.array([128, 176, 243, 318, 402, 521, 664, 845, 1090, 1420, 1830, 2400, 3150])
    if kind == 'bass':
        y = modes(n, [67, 82, 104], [.55, 1.0, .45], [.24, .22, .13], phases=[0, .2, .1])
        y += modes(n, plate[:8] * q(8), [.45, .38, .26, .20, .15, .1, .07, .05], [.12, .10, .08, .07, .055, .045, .035, .03], phases=rng.uniform(-.6, .6, 8))
        y = _pitchdrop(y, .05 * vel, .015)
        rat = _burst(n, rng, .075, 1800, 8500) * .10 * vel + _burst(n, rng, .015, 300, 3500) * .30
    elif kind == 'slap':
        y = modes(n, plate * q(13, .015), [.12, .22, .35, .5, .6, .6, .55, .5, .5, .42, .36, .25, .18], np.array([.05, .06, .065, .065, .06, .055, .05, .045, .04, .035, .03, .022, .017]), phases=rng.uniform(0, 6.28, 13))
        rat = _burst(n, rng, .105, 2000, 11000) * .55 + _burst(n, rng, .012, 1500, 12000) * .55
    elif kind == 'tap':     # ghost / finger
        y = modes(n, plate[2:10] * q(8, .02), [.3, .35, .4, .4, .4, .3, .2, .15], [.04, .04, .035, .03, .028, .024, .02, .016], phases=rng.uniform(0, 6.28, 8))
        rat = _burst(n, rng, .045, 2500, 9500) * .35
    elif kind == 'heel':
        y = modes(n, [80, 120, 170, 240], [1, .6, .3, .2], [.09, .07, .05, .04]); rat = _burst(n, rng, .02, 200, 1500) * .3
    y = _peak(y) + rat
    return _peak(fade(y, .0002, .03), vel ** 1.25 * dict(bass=1, slap=.95, tap=.42, heel=.5)[kind])


def timbal(vel, rng, hi=True, kind='open'):
    n = sec(.9); f = 372. if hi else 262.
    if kind == 'open':
        y = modes(n, f * np.array([1, 1.55, 2.08, 2.33, 2.64, 3.0, 3.6, 4.4]) * (1 + .003 * rng.standard_normal(8)), [1, .5, .42, .3, .25, .2, .14, .1], [.34, .28, .24, .18, .15, .12, .10, .08], phases=rng.uniform(-.5, .5, 8))
        y = _pitchdrop(y, .03 * vel, .012) + _burst(n, rng, .02, 1200, 10000) * .5 + modes(n, [1180, 2360, 3710, 5200], [.05, .06, .05, .04], [.25, .2, .15, .1])
    elif kind == 'rim':
        y = modes(n, f * np.array([1, 1.6, 2.2]), [.5, .3, .3], [.18, .12, .1]) + modes(n, [980, 1720, 2550, 3900, 5600, 7400], [.7, .8, .7, .5, .35, .2], [.12, .10, .08, .06, .045, .03], phases=rng.uniform(0, 6, 6)) + _burst(n, rng, .015, 2000, 14000) * .8
    else:  # shell (cascara)
        y = modes(n, np.array([1460, 2280, 3120, 4240, 5480, 6900]) * (1 + .004 * rng.standard_normal(6)), [.6, .8, .7, .6, .4, .3], [.07, .06, .05, .045, .035, .03], phases=rng.uniform(0, 6, 6)) + _burst(n, rng, .008, 2500, 14000) * .5
    return _peak(fade(y, .0002, .03), vel ** 1.3 * dict(open=1, rim=1, shell=.5)[kind])


def cowbell(vel, rng, hi=True, closed=False):
    n = sec(.5); f = 1.0 if hi else .74
    fr = np.array([562, 846, 1390, 1960, 2630, 3570, 4480, 5600, 7100]) * f * (1 + .0015 * rng.standard_normal(9))
    y = modes(n, fr, [1, .9, .5, .45, .35, .28, .18, .12, .08], np.array([.22, .20, .13, .11, .09, .07, .055, .045, .03]) * (.45 if closed else 1), phases=rng.uniform(0, 6, 9))
    y += _burst(n, rng, .008, 1500, 12000) * .8
    return _peak(tanh_sat(y, 1.5), vel ** 1.2)


def guiro(vel, rng, dur=.17, up=False, long=False):
    """ridges scraped with a stick; gourd body"""
    n = sec(dur + .12); y = np.zeros(n); k = int((26 if long else 13) * (dur / .17 if not long else dur / .3))
    p = np.linspace(0, 1, max(4, k)); p = p ** (1.25 if long else .9)
    for i, q in enumerate(p):
        i0 = int((q * dur + rng.normal(0, .0009)) * SR); i0 = max(i0, 0); L = ms(9)
        a = (.45 + .55 * (q if long else math.sin(math.pi * min(q + .15, 1)))) * (1 + .25 * rng.standard_normal())
        g = rng.standard_normal(L) * decay(L, .006); g[:3] += 2.2
        add_at(y, g, i0, a)
    r = svf(y, 2550. if up else 2250., 3.2, 'bp') * 1.0 + svf(y, 4700., 2.6, 'bp') * .8 + svf(y, 1050., 3.0, 'bp') * .5 + hp(y, 6500, 1) * .16
    return _peak(fade(r, .001, .02), vel)


def shaker(vel, rng, dur=.07, fc=6200., kind='egg'):
    n = sec(dur + .05); t = np.arange(n) / SR
    e = np.exp(-((t - dur * .42) / (dur * .30)) ** 2)
    dens = 2600 if kind == 'egg' else 1100
    g = (rng.random(n) < dens * e / SR) * rng.exponential(1.0, n) * rng.choice([-1, 1], n)
    y = svf(g, fc, 1.6, 'bp') + .6 * svf(g, fc * 1.55, 2.0, 'bp') + (.5 * svf(g, 2900., 2.5, 'bp') if kind != 'egg' else 0)
    return _peak(y, vel ** 1.1)


def maraca(vel, rng): return shaker(vel, rng, .045, 5200., 'maraca')


def clave(vel, rng, f=2480.):
    n = sec(.18); return _peak(modes(n, [f, f * 2.71, f * .42], [1, .15, .12], [.075, .02, .03]) + _burst(n, rng, .003, 2000, 12000) * .3, vel)


def castanet(vel, rng):
    n = sec(.12); f = 2100 * (1 + .03 * rng.standard_normal())
    return _peak(modes(n, [f, f * 1.47, f * 2.2, f * 3.1], [1, .7, .5, .3], [.022, .018, .012, .008], phases=rng.uniform(0, 6, 4)) + _burst(n, rng, .006, 2500, 12000) * .6, vel)


def quijada(vel, rng):
    """donkey-jaw rattle: loose teeth chatter that slows down and dies"""
    n = sec(.75); y = np.zeros(n); t = .0; gap = .017
    while t < .62:
        L = ms(14); g = modes(L, np.array([1750, 2620, 3900, 5400]) * (1 + .05 * rng.standard_normal(4)), [1, .9, .7, .5], [.012, .010, .008, .006], phases=rng.uniform(0, 6, 4)) + _burst(L, rng, .004, 1500, 9000) * .8
        add_at(y, g, sec(t), math.exp(-t / .22) * (.7 + .5 * rng.random())); t += gap * (1 + .22 * rng.standard_normal()); gap *= 1.018
    return _peak(y, vel)


def cajita(vel, rng, kind='lid'):
    n = sec(.22)
    f = np.array([610, 980, 1540, 2300, 3300]) if kind == 'lid' else np.array([880, 1430, 2200, 3100, 4300])
    return _peak(modes(n, f * (1 + .01 * rng.standard_normal(5)), [1, .8, .5, .35, .2], [.05, .045, .035, .025, .018], phases=rng.uniform(0, 6, 5)) + _burst(n, rng, .007, 1200, 9000) * .5, vel * (.8 if kind == 'lid' else .7))


def clap(vel, rng, people=1, tight=.006, room=True):
    n = sec(.35); y = np.zeros(n)
    for p in range(people):
        L = sec(.09); f = rng.uniform(950, 1900); g = _burst(L, rng, rng.uniform(.018, .04), f * .55, f * 3.2)
        g += svf(rng.standard_normal(L) * decay(L, .03), f, 3, 'bp') * .8
        add_at(y, g, abs(rng.normal(0, tight)) * SR, rng.uniform(.6, 1))
    return _peak(y, vel)


def tambourine(vel, rng, dur=.12):
    n = sec(.4); y = np.zeros(n)
    fr = rng.uniform(3800, 14500, 46); z = modes(n, fr, rng.uniform(.3, 1, 46), rng.uniform(.05, .22, 46), phases=rng.uniform(0, 6.28, 46))
    for k in range(5): add_at(y, z[:n - 1], max(0, rng.exponential(.010) * SR), rng.uniform(.3, 1))
    return _peak(hp(y, 3000, 2) + _burst(n, rng, .02, 300, 2500) * 2.2 * vel, vel)


# ---------------------------------------------------------------- acoustic kit
def kick(vel, rng, f=52., style='acoustic'):
    n = sec(.7); t = np.arange(n) / SR
    if style == 'acoustic':
        y = _sweep(n, 118, f, .020) * decay(n, .34) + modes(n, np.array([f * 1.72, f * 2.3, 168, 232]), [.22, .14, .08, .05], [.16, .12, .08, .06])
        y += _burst(n, rng, .012, 1400, 5200) * .28 * vel + _burst(n, rng, .06, 90, 420) * .16 + _click(n, rng, 2.2, 2600) * .35
    elif style == 'jazz':
        y = _sweep(n, 105, 64, .018) * decay(n, .42) + modes(n, [101, 148, 212], [.4, .2, .1], [.3, .2, .12]) + _burst(n, rng, .010, 600, 2600) * .15
    elif style == 'lofi':
        y = _sweep(n, 150, 55, .016) * decay(n, .28) + _burst(n, rng, .02, 200, 1800) * .25; y = tanh_sat(y, 2.4)
    return _peak(fade(y, .0003, .05), vel ** 1.1)


def snare(vel, rng, style='acoustic', kind='hit'):
    n = sec(.5); t = np.arange(n) / SR
    f = dict(acoustic=196., tight=228., fat=172., jazz=208., lofi=185.)[style]
    if kind == 'rim':       # cross-stick
        y = modes(n, np.array([478, 830, 1650, 2340, 3480]) * (1 + .006 * rng.standard_normal(5)), [.5, .7, 1, .6, .35], [.05, .045, .04, .028, .018], phases=rng.uniform(0, 6, 5)) + _burst(n, rng, .008, 1800, 9000) * .5
        return _peak(y, vel ** 1.2 * .7)
    v2 = vel ** 1.2
    y = modes(n, f * np.array([1, 1.58, 1.84, 2.31, 2.9, 3.6]) * (1 + .004 * rng.standard_normal(6)), [1, .6, .5, .3, .2, .15], np.array([.17, .13, .12, .09, .07, .05]) * (1.25 if style == 'fat' else 1), phases=rng.uniform(-.4, .4, 6))
    y = _pitchdrop(y, .06 * vel, .012)
    w = shaped_noise(n, [150, 700, 1800, 4000, 7500, 12000, 18000], [-30, -10, -3, 0, -1, -7, -18], rng)
    w *= (1 - np.exp(-t / .0012)) * (decay(n, .21 if style != 'tight' else .14) * .75 + decay(n, .07) * .5)
    y = _peak(y) * (.55 + .3 * vel) + w * (.16 + .16 * vel) + _burst(n, rng, .006, 2500, 14000) * .45 * vel
    if kind == 'ghost': y = lp(y, 5200, 1)
    if style == 'lofi': y = lp(tanh_sat(y, 2), 6500, 1)
    return _peak(fade(y, .0002, .05), v2)


def brush(vel, rng, dur=.25, kind='swirl'):
    n = sec(dur + .08); t = np.arange(n) / SR
    if kind == 'tap':
        e = decay(n, .10) * (1 - np.exp(-t / .002)); y = shaped_noise(n, [200, 800, 2500, 6000, 12000], [-10, -2, 0, -3, -16], rng) * e + modes(n, [205, 330], [.25, .15], [.1, .07])
    else:
        e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.3 * (1 + .3 * smooth_noise(n, 22, rng)); y = shaped_noise(n, [200, 700, 2200, 5000, 12000], [-16, -5, 0, -4, -18], rng) * np.maximum(e, 0)
    return _peak(y, vel)


_MET = {}


def _metal(name, n, count, f1, f2, seed, power=1.0):
    key = (name, n)
    if key not in _MET:
        r = np.random.default_rng(seed); u = r.random(count) ** power
        fr = np.sort(f1 * (f2 / f1) ** u); _MET[key] = (fr, r.uniform(.35, 1, count), r.uniform(0, 6.283, count))
    return _MET[key]


def hat(vel, rng, open_=0.0, style='acoustic'):
    """open_: 0 closed .. 1 open"""
    T = .055 + .75 * open_ ** 1.5; n = sec(T * 1.3 + .06)
    fr, a, ph = _metal('hat', 0, 210, 420, 17500, 11, .62)
    j = 1 + .0015 * rng.standard_normal(len(fr)); g = np.interp(np.log(fr), np.log([400, 1500, 3500, 6500, 10000, 15000, 18000]), [.05, .13, .45, 1, .95, .6, .3])
    tt = T * np.interp(fr, [400, 3000, 9000, 17000], [.7, 1.1, 1.0, .7])
    y = modes(n, fr * j, a * g, tt, phases=ph + rng.uniform(-.8, .8, len(fr))); y = _peak(y)
    y += _burst(n, rng, .007, 4000, 16000) * .5 * (.4 + vel) + shaped_noise(n, [1000, 5000, 9000, 16000], [-40, -8, 0, -4], rng) * .10 * decay(n, T)
    y = hp(y, 1200 if style == 'acoustic' else 400, 1)
    if style == 'lofi': y = lp(y, 7500, 1)
    return _peak(y, vel ** 1.2)


def ride(vel, rng, bell=False, T=2.4):
    n = sec(T); fr, a, ph = _metal('ride', 0, 260, 210, 15500, 23, .72)
    g = np.interp(np.log(fr), np.log([200, 500, 1200, 3000, 6000, 10000, 15000]), [.25, .35, .5, .75, .8, .5, .25])
    tt = np.interp(np.log(fr), np.log([200, 1000, 4000, 9000, 15000]), [3.2, 2.8, 1.7, .9, .45]) * T / 2.4
    y = _peak(modes(n, fr, a * g, tt, phases=ph + rng.uniform(-.5, .5, len(fr)), attack=.002)) * .42
    p = modes(n, np.array([2850, 4120, 5380, 6900] if not bell else [612, 1240, 2110, 3080, 4350]) * (1 + .001 * rng.standard_normal(4 if not bell else 5)), [1, .8, .6, .4] if not bell else [.6, 1, .9, .6, .4], [.11, .09, .07, .05] if not bell else [1.5, 1.2, .9, .6, .4])
    y += _peak(p) * (.62 if not bell else .8) + _burst(n, rng, .004, 3000, 15000) * .35
    return _peak(fade(y, 0, .1), vel ** 1.1)


def crash(vel, rng, T=2.8, dark=False):
    n = sec(T); fr, a, ph = _metal('crash', 0, 340, 260, 17500, 37, .6)
    g = np.interp(np.log(fr), np.log([250, 600, 1500, 4000, 8000, 13000, 17000]), [.3, .5, .7, 1, .9, .6, .3]) * (np.where(fr > 6000, .5, 1) if dark else 1)
    tt = np.interp(np.log(fr), np.log([250, 1000, 4000, 9000, 17000]), [2.6, 2.3, 1.6, .95, .45]) * T / 2.8
    at = np.interp(fr, [250, 2000, 8000, 17000], [.001, .004, .016, .03])
    y = _peak(modes(n, fr * (1 + .001 * rng.standard_normal(len(fr))), a * g, tt, phases=ph, attack=at)) + _burst(n, rng, .03, 1500, 14000) * .3
    y += shaped_noise(n, [400, 2000, 6000, 12000, 18000], [-20, -6, 0, -3, -12], rng) * decay(n, T * .45) * .07
    return _peak(fade(y, .0005, .2), vel)


def swell_cym(vel, rng, dur=2.0):
    n = sec(dur + 1.6); fr, a, ph = _metal('crash', 0, 340, 260, 17500, 37, .6); t = np.arange(n) / SR
    y = shaped_noise(n, [300, 900, 3000, 8000, 14000], [-14, -4, 0, 0, -8], rng); m = _peak(modes(n, fr[:200], a[:200], 9.0, phases=ph[:200]))
    e = np.clip(t / dur, 0, 1) ** 2.6 * np.where(t > dur, np.exp(-(t - dur) / .55), 1); fc = 900 + 11000 * np.clip(t / dur, 0, 1) ** 2
    return _peak(svf(y * .3 + m, fc, .7, 'lp') * e, vel)


def tom(vel, rng, f=120.):
    n = sec(.9); y = modes(n, f * np.array([1, 1.5, 1.98, 2.44, 2.9]) * (1 + .004 * rng.standard_normal(5)), [1, .35, .25, .15, .1], [.5, .3, .2, .14, .1], phases=rng.uniform(-.3, .3, 5))
    return _peak(_pitchdrop(y, .09 * vel, .03) + _burst(n, rng, .015, 800, 5000) * .3 + _burst(n, rng, .09, 100, 900) * .08, vel ** 1.1)


def timpani(vel, rng, f=73.4):
    n = sec(3.2); y = modes(n, f * np.array([.85, 1.0, 1.504, 1.98, 2.44, 2.89, 3.36, 3.8]) * (1 + .001 * rng.standard_normal(8)), [.35, 1, .8, .5, .3, .2, .12, .08], [.35, 2.6, 2.4, 1.6, 1.1, .8, .6, .4], phases=rng.uniform(-.4, .4, 8), attack=.002)
    return _peak(_pitchdrop(y, .02 * vel, .03) + _burst(n, rng, .04, 60, 700) * .35 * vel, vel ** 1.1)


def bombo(vel, rng, f=62.):
    """large Andean/orchestral bass drum"""
    n = sec(1.6); y = _sweep(n, f * 1.35, f, .05) * decay(n, .9) + modes(n, f * np.array([1.6, 2.2, 2.9, 3.6]), [.4, .25, .12, .08], [.5, .35, .2, .15]) + _burst(n, rng, .05, 60, 900) * .3
    return _peak(y, vel)


def taiko(vel, rng, f=78.):
    n = sec(1.5); y = _sweep(n, f * 1.5, f, .035) * decay(n, .75) + modes(n, f * np.array([1.55, 2.1, 2.8, 3.9]), [.5, .35, .2, .12], [.4, .3, .2, .12]) + _burst(n, rng, .02, 400, 3500) * .45 * vel + _burst(n, rng, .12, 80, 600) * .2
    return _peak(tanh_sat(y, 1.6), vel)


def triangle(vel, rng, open_=True):
    n = sec(2.0 if open_ else .12); f = 1190 * np.array([1, 2.62, 4.38, 5.9, 7.6, 9.3, 11.1, 13.0])
    return _peak(modes(n, f, [.3, .8, 1, .8, .7, .5, .4, .3], np.array([1.4, 1.8, 1.7, 1.4, 1.1, .9, .6, .4]) * (1 if open_ else .05), phases=rng.uniform(0, 6, 8)), vel)


def chimes(vel, rng, up=True, dur=1.6):
    n = sec(dur + 2.2); y = np.zeros(n); K = 26
    for i in range(K):
        f = 1500 * 2 ** ((i if up else K - i) / 9.5) * (1 + .004 * rng.standard_normal()); L = sec(1.6)
        add_at(y, modes(L, [f, f * 2.76], [1, .35], [1.3, .5], phases=rng.uniform(0, 6, 2)), (i / K) ** 1.0 * dur * SR + rng.normal(0, 200), .3 + .5 * rng.random())
    return _peak(y, vel)


# ---------------------------------------------------------------- drum machines (own analogue-style circuits)
def ekick(vel, rng, f=48., punch=.5, dec=.45, drive=1.6, click=.4, start=260.):
    n = sec(dec * 1.7 + .1); t = np.arange(n) / SR
    fr = f + (start - f) * np.exp(-t / .0065) * punch + (f * 1.9) * np.exp(-t / .032) * .7
    y = np.sin(TWO_PI * np.cumsum(fr) / SR) * np.exp(-6.9 * (t / dec) ** 1.0 * .62) * np.clip((dec * 1.7 + .1 - t) / .06, 0, 1)
    y += (_click(n, rng, .5, 9000) * .8 + _burst(n, rng, .006, 1800, 9000) * .5) * click
    return _peak(tanh_sat(y, drive), vel)


def sub808(f, dur, vel=1., glide=None, drive=2.2, dec=1.6):
    """tuned long bass drum used as a bass; glide=(target Hz, t0, t1)"""
    n = sec(dur + .03); t = np.arange(n) / SR; fr = np.full(n, float(f))
    if glide: fr = f * (glide[0] / f) ** np.clip((t - glide[1]) / max(1e-3, glide[2] - glide[1]), 0, 1)
    fr = fr + 90 * np.exp(-t / .012)
    y = np.sin(TWO_PI * np.cumsum(fr) / SR) * decay(n, dec); y = tanh_sat(y * vel, drive, .08)
    e = np.ones(n); k = sec(.03); e[-k:] = np.linspace(1, 0, k); e[:ms(1)] = np.linspace(0, 1, ms(1))
    return y * e


def esnare(vel, rng, f=185., tone=.6, dec=.17, bright=1.0, crack=.5):
    n = sec(.45); t = np.arange(n) / SR
    y = (_sweep(n, f * 1.7, f, .010) + .6 * _sweep(n, f * 2.7, f * 1.62, .010)) * decay(n, .12) * tone
    w = shaped_noise(n, [200, 900, 2500, 6000, 12000, 18000], [-22, -6, 0, 1 * bright, -3, -12], rng) * decay(n, dec) * .42
    return _peak(tanh_sat(y + w + _burst(n, rng, .005, 1500, 12000) * crack, 1.5), vel)


def eclap(vel, rng, dec=.16, f=1250.):
    n = sec(.45); t = np.arange(n) / SR; e = np.zeros(n)
    for q in (0, .0105, .0215, .031): i = sec(q); e[i:] = np.maximum(e[i:], np.exp(-np.arange(n - i) / (.0042 * SR)))
    i = sec(.033); e[i:] = np.maximum(e[i:], .75 * decay(n - i, dec * 1.6))
    x = rng.standard_normal(n); y = svf(x, f, 1.5, 'bp') + .45 * svf(x, f * 2.6, 1.2, 'bp') + .15 * hp(x, 6000, 1)
    return _peak(y * e, vel)


def ehat(vel, rng, open_=False, dec=None, tone=1.0):
    T = dec or (.34 if open_ else .045); n = sec(T * 1.4 + .02); t = np.arange(n) / SR
    y = np.zeros(n)
    for f in (263., 400., 421., 474., 587., 845.): y += np.sign(np.sin(TWO_PI * f * 2.05 * tone * t + rng.uniform(0, 6)))
    y = lp(y, 16000, 1); y = hp(y, 7000, 3) * .8 + hp(rng.standard_normal(n), 8500, 2) * .55
    return _peak(y * decay(n, T) * (1 - np.exp(-t / .0004)), vel)


def erim(vel, rng):
    n = sec(.09); return _peak(modes(n, [1667, 455, 2850], [1, .6, .3], [.025, .02, .012]) + _click(n, rng, .3, 9000), vel)


def etom(vel, rng, f=110., dec=.35):
    n = sec(dec * 1.6); return _peak(tanh_sat(_sweep(n, f * 1.9, f, .035) * decay(n, dec) + _burst(n, rng, .02, 500, 4000) * .15, 1.4), vel)


def eshaker(vel, rng, dur=.05):
    n = sec(dur + .03); t = np.arange(n) / SR
    return _peak(bp(rng.standard_normal(n), 6000, 15000, 1) * np.exp(-((t - dur * .4) / (dur * .33)) ** 2), vel)


def perc_blip(vel, rng, f=900., dec=.06):
    n = sec(dec * 2); return _peak(_sweep(n, f * 1.6, f, .006) * decay(n, dec), vel)


REG = {
    'conga': lambda v, r: conga(v, r, 196., 'open'), 'conga_slap': lambda v, r: conga(v, r, 196., 'slap'), 'conga_mute': lambda v, r: conga(v, r, 196., 'mute'),
    'conga_bass': lambda v, r: conga(v, r, 196., 'bass'), 'conga_tip': lambda v, r: conga(v, r, 196., 'tip'), 'tumba': lambda v, r: conga(v, r, 149., 'open'), 'quinto': lambda v, r: conga(v, r, 258., 'open'), 'quinto_slap': lambda v, r: conga(v, r, 258., 'slap'),
    'bongo_hi': lambda v, r: bongo(v, r, True), 'bongo_lo': lambda v, r: bongo(v, r, False), 'bongo_tip': lambda v, r: bongo(v, r, True, 'tip'),
    'cajon': lambda v, r: cajon(v, r, 'bass'), 'cajon_slap': lambda v, r: cajon(v, r, 'slap'), 'cajon_tap': lambda v, r: cajon(v, r, 'tap'), 'cajon_heel': lambda v, r: cajon(v, r, 'heel'),
    'timbal_hi': lambda v, r: timbal(v, r, True), 'timbal_lo': lambda v, r: timbal(v, r, False), 'timbal_rim': lambda v, r: timbal(v, r, True, 'rim'), 'cascara': lambda v, r: timbal(v, r, False, 'shell'),
    'bell': lambda v, r: cowbell(v, r, True), 'bell_lo': lambda v, r: cowbell(v, r, False), 'bell_closed': lambda v, r: cowbell(v, r, True, True),
    'guiro_long': lambda v, r: guiro(v, r, .27, False, True), 'guiro_down': lambda v, r: guiro(v, r, .095), 'guiro_up': lambda v, r: guiro(v, r, .075, True),
    'shaker': lambda v, r: shaker(v, r), 'maraca': lambda v, r: maraca(v, r), 'clave': lambda v, r: clave(v, r), 'castanet': lambda v, r: castanet(v, r), 'quijada': lambda v, r: quijada(v, r),
    'cajita': lambda v, r: cajita(v, r, 'lid'), 'cajita_stick': lambda v, r: cajita(v, r, 'stick'), 'clap': lambda v, r: clap(v, r, 1), 'claps': lambda v, r: clap(v, r, 5, .011), 'tamb': lambda v, r: tambourine(v, r),
    'kick': lambda v, r: kick(v, r), 'kick_jazz': lambda v, r: kick(v, r, style='jazz'), 'kick_lofi': lambda v, r: kick(v, r, style='lofi'),
    'snare': lambda v, r: snare(v, r), 'snare_tight': lambda v, r: snare(v, r, 'tight'), 'snare_fat': lambda v, r: snare(v, r, 'fat'), 'snare_jazz': lambda v, r: snare(v, r, 'jazz'), 'snare_lofi': lambda v, r: snare(v, r, 'lofi'),
    'ghost': lambda v, r: snare(v, r, 'acoustic', 'ghost'), 'rim': lambda v, r: snare(v, r, 'acoustic', 'rim'), 'brush': lambda v, r: brush(v, r, kind='tap'), 'swirl': lambda v, r: brush(v, r, .30), 'swirl_long': lambda v, r: brush(v, r, .55),
    'hat': lambda v, r: hat(v, r), 'hat_half': lambda v, r: hat(v, r, .35), 'hat_open': lambda v, r: hat(v, r, .8), 'hat_lofi': lambda v, r: hat(v, r, 0, 'lofi'), 'hat_open_lofi': lambda v, r: hat(v, r, .6, 'lofi'), 'hat_pedal': lambda v, r: hat(v, r, .10) * .7,
    'ride': lambda v, r: ride(v, r), 'ride_bell': lambda v, r: ride(v, r, True), 'crash': lambda v, r: crash(v, r), 'splash': lambda v, r: crash(v, r, 1.1), 'crash_dark': lambda v, r: crash(v, r, 3.4, True), 'cym_swell': lambda v, r: swell_cym(v, r),
    'tom_hi': lambda v, r: tom(v, r, 172.), 'tom_mid': lambda v, r: tom(v, r, 128.), 'tom_lo': lambda v, r: tom(v, r, 88.), 'bombo': lambda v, r: bombo(v, r), 'taiko': lambda v, r: taiko(v, r), 'taiko_hi': lambda v, r: taiko(v, r, 122.),
    'triangle': lambda v, r: triangle(v, r), 'triangle_mute': lambda v, r: triangle(v, r, False), 'chimes': lambda v, r: chimes(v, r), 'chimes_down': lambda v, r: chimes(v, r, False),
    'k909': lambda v, r: ekick(v, r, 50, .55, .36, 2.0, .5), 'k808': lambda v, r: ekick(v, r, 45, .25, .9, 1.8, .15, 160), 'ktech': lambda v, r: ekick(v, r, 47, .6, .42, 3.4, .45, 320), 'kdeep': lambda v, r: ekick(v, r, 49, .4, .32, 1.5, .25, 200), 'kdem': lambda v, r: ekick(v, r, 56, .5, .26, 2.4, .5, 300),
    's909': lambda v, r: esnare(v, r), 'sdem': lambda v, r: esnare(v, r, 232., .75, .105, 1.0, .9), 'sdem2': lambda v, r: esnare(v, r, 300., .9, .075, .5, 1.0), 'strap': lambda v, r: esnare(v, r, 205., .5, .15, 1.6, .8), 'eclap': lambda v, r: eclap(v, r), 'eclap_short': lambda v, r: eclap(v, r, .07, 1500.),
    'eh': lambda v, r: ehat(v, r), 'eho': lambda v, r: ehat(v, r, True), 'ehs': lambda v, r: ehat(v, r, False, .025), 'erim': lambda v, r: erim(v, r), 'etom': lambda v, r: etom(v, r), 'etom_lo': lambda v, r: etom(v, r, 74.), 'etom_hi': lambda v, r: etom(v, r, 165., .25), 'eshk': lambda v, r: eshaker(v, r), 'blip': lambda v, r: perc_blip(v, r),
}
LEVEL = dict(conga=.62, conga_slap=.55, conga_mute=.4, conga_bass=.5, conga_tip=.35, tumba=.62, quinto=.55, quinto_slap=.5, bongo_hi=.45, bongo_lo=.5, bongo_tip=.32, cajon=.85, cajon_slap=.62, cajon_tap=.55, cajon_heel=.6,
             timbal_hi=.5, timbal_lo=.55, timbal_rim=.45, cascara=.45, bell=.26, bell_lo=.28, bell_closed=.24, guiro_long=.30, guiro_down=.28, guiro_up=.24, shaker=.18, maraca=.2, clave=.3, castanet=.3, quijada=.34, cajita=.4, cajita_stick=.36, clap=.32, claps=.36, tamb=.24,
             kick=.95, kick_jazz=.7, kick_lofi=.95, snare=.62, snare_tight=.6, snare_fat=.65, snare_jazz=.45, snare_lofi=.6, ghost=.5, rim=.42, brush=.36, swirl=.20, swirl_long=.2, hat=.24, hat_half=.24, hat_open=.24, hat_lofi=.26, hat_open_lofi=.24, hat_pedal=.2, ride=.27, ride_bell=.3, crash=.36, splash=.3, crash_dark=.36, cym_swell=.32,
             tom_hi=.6, tom_mid=.65, tom_lo=.7, bombo=.9, taiko=.9, taiko_hi=.75, triangle=.12, triangle_mute=.12, chimes=.14, chimes_down=.14, k909=.95, k808=.95, ktech=.95, kdeep=.92, kdem=.95, s909=.58, sdem=.62, sdem2=.55, strap=.6, eclap=.5, eclap_short=.46, eh=.22, eho=.22, ehs=.2, erim=.36, etom=.6, etom_lo=.65, etom_hi=.5, eshk=.15, blip=.3)
PAN = dict(conga=-.28, conga_slap=-.28, conga_mute=-.28, conga_bass=-.25, conga_tip=-.28, tumba=-.42, quinto=-.12, quinto_slap=-.12, bongo_hi=.34, bongo_lo=.44, bongo_tip=.38, cajon=0, cajon_slap=.05, cajon_tap=.07, timbal_hi=.22, timbal_lo=.32, timbal_rim=.24, cascara=.3, bell=.14, bell_lo=.2, bell_closed=.14,
           guiro_long=-.5, guiro_down=-.5, guiro_up=-.5, shaker=.5, maraca=.48, clave=-.2, castanet=.45, quijada=.42, cajita=-.36, cajita_stick=-.34, claps=.12, tamb=.4, hat=.30, hat_half=.3, hat_open=.3, hat_lofi=.25, hat_open_lofi=.25, hat_pedal=.3, ride=-.36, ride_bell=-.36, crash=-.42, splash=.46, crash_dark=.4, tom_hi=-.25, tom_mid=.08, tom_lo=.36, triangle=.35, triangle_mute=.35,
           eh=.18, ehs=.18, eho=.22, eshk=-.3, erim=-.18, etom=-.2, etom_hi=.24, etom_lo=.1, brush=-.05, swirl=.12, swirl_long=.12)


class Kit:
    """collects hits; every (sound, velocity layer) has several slightly different takes used round-robin"""
    def __init__(s, seed=1, takes=5, gains=None, pans=None, width=1.0):
        s.rng = np.random.default_rng(seed); s.ev = []; s.takes = takes; s.g = dict(LEVEL); s.p = dict(PAN); s.c = {}; s.rr = {}; s.width = width
        if gains: s.g.update(gains)
        if pans: s.p.update(pans)

    def hit(s, name, t, vel=.8, **o):
        s.ev.append((float(t), name, float(np.clip(vel, .03, 1.15)), o)); return s

    def one(s, name, vel):
        if hits.available(name): k = s.rr.get(name, 0); s.rr[name] = k + 1; return hits.one(name, vel, k, s.rng)                 # a recorded stroke, see hits.py
        q = max(1, min(8, int(round(vel * 7)))); k = s.rr.get((name, q), 0); s.rr[(name, q)] = k + 1; key = (name, q, k % s.takes)
        if key not in s.c: s.c[key] = REG[name](q / 7, np.random.default_rng(abs(hash((name, q, k % s.takes))) % 2 ** 32 if False else (sum(map(ord, name)) * 131 + q * 17 + k % s.takes)))
        return s.c[key] * (vel / (q / 7)) ** 1.2

    def render(s, n, only=None, exclude=None):
        out = np.zeros((n, 2)); choke = {}
        E = sorted(s.ev, key=lambda e: e[0])
        opens = [e[0] for e in E if e[1].startswith(('hat', 'eh'))]
        for t, name, v, o in E:
            if only and name not in only: continue
            if exclude and name in exclude: continue
            y = s.one(name, v) * s.g.get(name, .5) * o.get('gain', 1.0)
            if name in ('hat_open', 'eho', 'hat_open_lofi', 'hat_half'):    # choke by the next hat
                nx = [q for q in opens if q > t + .01]
                if nx:
                    L = int((nx[0] - t) * SR)
                    if L < len(y): y = y[:L + ms(12)].copy(); y[L:] *= np.linspace(1, 0, len(y) - L)
            if t * SR < n: add_at(out, dsp.pan(y, float(np.clip(o.get('pan', s.p.get(name, 0.0)) * s.width, -1, 1))), int(round(t * SR)))
        return out
