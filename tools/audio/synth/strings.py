"""Plucked strings: one continuously running digital waveguide per string (Karplus-Strong family, two polarisations,
frequency dependent loss, optional stiffness dispersion, pick/pickup position combs) + commuted body responses.
Guitar family, charango, bass, upright bass, harp. Events are played like on a real neck: a new note on a string
first damps the old one, hammer-ons and slides keep the string vibrating."""
import math
import numpy as np
from numba import njit
from scipy import signal
from .dsp import *
from . import dsp, plucks, struck

N2F = lambda m: 440.0 * 2.0 ** ((np.asarray(m, float) - 69.0) / 12.0)


@njit(cache=True, fastmath=True)
def _string(per, a, g1, g2, exc, det, pmix, pk, ad, M):
    n = len(per); B = 16384; mask = B - 1
    b1 = np.zeros(B); b2 = np.zeros(B); out = np.empty(n)
    l1 = 0.0; l2 = 0.0; z1 = np.zeros(8); z2 = np.zeros(8)
    for i in range(n):
        for pol in range(2):
            P = per[i] if pol == 0 else per[i] * det
            p = i - P + 1048576.0; j = int(p); f = p - j
            b = b1 if pol == 0 else b2
            y0 = b[(j - 1) & mask]; y1 = b[j & mask]; y2 = b[(j + 1) & mask]; y3 = b[(j + 2) & mask]
            y = (-f * (f - 1) * (f - 2) / 6) * y0 + ((f + 1) * (f - 1) * (f - 2) / 2) * y1 - ((f + 1) * f * (f - 2) / 2) * y2 + ((f + 1) * f * (f - 1) / 6) * y3
            if pol == 0:
                for m in range(M):
                    o = ad * y + z1[m]; z1[m] = y - ad * o; y = o
                l1 += (1 - a[i]) * (y - l1)
                b1[(i + 1048576) & mask] = g1[i] * l1 + exc[i]
            else:
                for m in range(M):
                    o = ad * y + z2[m]; z2[m] = y - ad * o; y = o
                l2 += (1 - a[i]) * (y - l2)
                b2[(i + 1048576) & mask] = g2[i] * l2 + exc[i]
        v = b1[(i + 1048576) & mask] * (1 - pmix) + b2[(i + 1048576) & mask] * pmix
        if pk > 0.0:
            p = i - per[i] * pk + 1048576.0; j = int(p); f = p - j
            q = (b1[j & mask] * (1 - f) + b1[(j + 1) & mask] * f) * (1 - pmix) + (b2[j & mask] * (1 - f) + b2[(j + 1) & mask] * f) * pmix
            v = v - 0.92 * q
        out[i] = v
    return out


def _lp_delay(a, w):
    return np.arctan2(a * np.sin(w), 1 - a * np.cos(w)) / w


def _ap_delay(ad, w):
    """phase delay of (ad + z^-1)/(1 + ad z^-1)"""
    num = np.angle(ad + np.exp(-1j * w)); den = np.angle(1 + ad * np.exp(-1j * w))
    return -(num - den) / w


def _solve_a(f0, t_lo, t_hi, fh=4500.0):
    """one-pole coefficient so that the loop decays with t_lo at f0 and t_hi at fh"""
    glo = 10 ** (-3 / (f0 * t_lo)); ghi = 10 ** (-3 / (f0 * t_hi))
    r = min(ghi / glo, 0.99999); w = 2 * math.pi * fh / SR; w0 = 2 * math.pi * f0 / SR
    A = r * r - 1; Bq = 2 - 2 * r * r * math.cos(w); C = r * r - 1
    D = max(Bq * Bq - 4 * A * C, 0)
    a = (-Bq + math.sqrt(D)) / (2 * A) if abs(A) > 1e-12 else 0.0
    if not (0 <= a < 1): a = (-Bq - math.sqrt(D)) / (2 * A) if abs(A) > 1e-12 else 0.0
    a = min(max(a, 0.0), 0.93)
    # gain correction at f0
    m0 = (1 - a) / math.sqrt(1 + a * a - 2 * a * math.cos(w0))
    return a, min(glo / m0, 0.99999)


class Plucked:
    """params: tuning (midi, low->high), t60 (s at open low string, at 24 semitones above), hi (ratio HF decay time),
    pick (0..0.5 position), pickup (0 = none), width_ms (contact time), nz (noise in the pluck), tone (LP cutoff of pluck),
    disp (allpass coeff, count), det (polarisation detune), pmix, tilt_hz"""
    def __init__(s, tuning, t60=(6.0, 3.0), hi=(0.18, 0.12), pick=0.15, pickup=0.0, width_ms=0.7, nz=0.25, tone=6000.,
                 disp=(0.0, 0), det=1.0006, pmix=0.35, tilt=220., tilt_mix=0.92, damp=0.07, seed=1, frets=20, sharp=0.10, gauge=None, bank=None, btone=1.0):
        s.bank = bank; s.btone = btone
        s.tuning = list(tuning); s.t60 = t60; s.hi = hi; s.pick = pick; s.pickup = pickup; s.width = width_ms; s.nz = nz; s.tone = tone
        s.disp = disp; s.det = det; s.pmix = pmix; s.tilt = tilt; s.tilt_mix = tilt_mix; s.damp = damp; s.frets = frets; s.sharp = sharp
        s.rng = np.random.default_rng(seed)
        s.ev = []

    # ---- playing interface -------------------------------------------------
    def note(s, t, m, dur, vel=0.8, string=None, **o):
        """o: slide=(semitones_from, secs) hammer=True bend=[(sec,semi)..] vib=(semi,rate,delay) mute=0..1 tone=mult pick=pos let=True"""
        s.ev.append(dict(t=t, m=float(m), d=dur, v=vel, s=string, **o)); return s

    def strum(s, t, frets, dur, vel=0.7, up=False, spread=0.018, skip=(), **o):
        """frets: per string (low->high) fret number or None/-1; spread = total strum time in s"""
        idx = [i for i, f in enumerate(frets) if f is not None and f >= 0 and i not in skip]
        if up: idx = idx[::-1]
        k = len(idx)
        for q, i in enumerate(idx):
            x = q / max(1, k - 1)
            v = vel * (1.0 - 0.28 * x if not up else 0.92 - 0.35 * x) * (1 + 0.06 * s.rng.standard_normal())
            s.note(t + spread * x ** 0.9 + abs(s.rng.normal(0, .0008)), s.tuning[i] + frets[i], dur - spread * x, v, string=i, **o)
        return s

    def _assign(s):
        """choose strings for free notes: keep the hand in position, avoid stealing ringing strings"""
        s.ev.sort(key=lambda e: e['t'])
        busy = [-9.0] * len(s.tuning); pos = 3.0
        for e in s.ev:
            if e['s'] is not None:
                busy[e['s']] = max(busy[e['s']], e['t'] + e['d']); continue
            best, bc = None, 1e9
            for i, o in enumerate(s.tuning):
                f = e['m'] - o
                if f < -0.6 or f > s.frets: continue
                c = abs(f - pos) * (0.55 if f > 0.5 else 0.25) + (6.0 if busy[i] > e['t'] + 0.02 else 0) + 0.12 * f
                if e.get('hammer') or e.get('legato'):
                    if i == getattr(s, '_last', -1): c -= 50
                if c < bc: best, bc = i, c
            if best is None: best = 0 if e['m'] < s.tuning[0] else len(s.tuning) - 1
            f = e['m'] - s.tuning[best]
            if f > 0.5: pos = 0.75 * pos + 0.25 * f
            e['s'] = best; busy[best] = e['t'] + e['d']; s._last = best

    def _t60(s, m):
        if s.bank and plucks.bank(s.bank): return plucks.ring(s.bank, m)
        x = min(max((m - s.tuning[0]) / 36.0, 0), 1.3)
        return s.t60[0] * (s.t60[1] / s.t60[0]) ** x, s.hi[0] * (s.hi[1] / s.hi[0]) ** x

    def render(s, n, per_string=False):
        s._assign(); outs = []
        for si, op in enumerate(s.tuning):
            E = [e for e in s.ev if e['s'] == si and e['t'] * SR < n]
            if not E:
                if per_string: outs.append(np.zeros(n))
                continue
            f0 = np.full(n, float(N2F(op))); T1 = np.full(n, 0.12); HR = np.full(n, 0.2); exc = np.zeros(n + 8192)
            for k, e in enumerate(E):
                i0 = max(0, int(e['t'] * SR)); nx = int(E[k + 1]['t'] * SR) if k + 1 < len(E) else n
                nx = min(max(nx, i0 + 1), n)
                L = nx - i0
                if i0 >= n: continue
                t = np.arange(L) / SR
                semi = np.zeros(L)
                if 'slide' in e:
                    ds, st = e['slide']; semi += ds * np.clip(1 - t / max(st, 1e-3), 0, 1) ** 1.2
                if 'bend' in e:
                    b = e['bend']; semi += np.interp(t, [q[0] for q in b], [q[1] for q in b])
                if 'fall' in e:   # slide-off at the end: (semitones, secs)
                    fs, ft = e['fall']; semi += fs * np.clip((t - (e['d'] - ft)) / ft, 0, 1.0)
                if 'vib' in e:
                    dp, rt, dl = e['vib']; on = np.clip((t - dl) / 0.18, 0, 1)
                    semi += dp * on * np.sin(TWO_PI * rt * np.maximum(t - dl, 0) * (1 + 0.03 * np.sin(1.3 * t)))
                # tension: loud plucks start a few cents sharp
                semi += s.sharp * e['v'] ** 2 * np.exp(-t / 0.045)
                f0[i0:nx] = N2F(e['m'] + semi)
                tl, hr = s._t60(e['m'])
                mu = e.get('mute', 0.0)
                tl = tl * (1 - mu) + 0.10 * mu if mu < 1 else 0.05; hr = hr * (1 - 0.5 * mu)
                T1[i0:nx] = tl; HR[i0:nx] = hr
                # note-off damping
                off = i0 + int(e['d'] * SR)
                if off < nx and not e.get('let'):
                    T1[off:nx] = np.maximum(s.damp, 0.02) + (tl - s.damp) * np.exp(-np.arange(nx - off) / (0.008 * SR)); HR[off:nx] = hr
                hm = e.get('hammer', False)
                if k + 1 < len(E) and not E[k + 1].get('hammer') and not E[k + 1].get('legato'):   # finger lands before the next pluck
                    p0 = max(i0, nx - ms(7)); T1[p0:nx] = np.minimum(T1[p0:nx], 0.03)
                # excitation
                fr = float(N2F(e['m'])); P = SR / fr
                v = e['v'] * (0.32 if hm else 1.0) * (0.12 if e.get('legato') else 1.0)
                if s.bank and plucks.bank(s.bank):                                  # a measured pluck (finger + body), see plucks.py
                    y = plucks.pluck(s.bank, e['m'], e['v'], s.rng, si < len(s.tuning) // 2, s.btone * e.get('tone', 1.0)) * v ** 1.35
                    if hm or e.get('legato'): y = lp(y, 1100, 1) * 1.5
                    if e.get('harm'):
                        h = e['harm']; d = int(P / h); z = np.zeros(len(y) + d * (h - 1))
                        for q2 in range(h): z[q2 * d:q2 * d + len(y)] += y / h * 1.5
                        y = z
                    if not e.get('let'): q = np.arange(len(y)) - (off - i0); y = y * np.where(q > 0, np.exp(-np.maximum(q, 0) / (0.030 * SR)), 1.0)      # the wood stops with the string
                    j1 = min(len(exc), i0 + len(y)); exc[i0:j1] += y[:j1 - i0]; continue
                w = s.width * (1.55 - 0.85 * e['v']) * (1.6 if hm else 1.0) / e.get('tone', 1.0)
                nw = max(4, ms(w)); q = np.arange(nw)
                pls = np.sin(np.pi * (q + .5) / nw) ** 2
                nn = nw * 3
                nzv = s.rng.standard_normal(nn) * np.hanning(nn + 2)[1:-1]
                x = np.zeros(nn + 64); x[:nw] += pls / pls.sum() * nw ** 0.5 * 2.0; x[:nn] += s.nz * nzv
                x = lp(x, min(s.tone * e.get('tone', 1.0) * (0.45 + 0.75 * e['v']), 20000), 2)
                pk = e.get('pick', s.pick) * (1 + 0.08 * s.rng.standard_normal())
                cd = max(1, int(pk * P)); y = np.zeros(len(x) + cd); y[:len(x)] += x; y[cd:] -= x * 0.93
                y *= v ** 1.35 * (P / 200.0) ** 0.42
                if e.get('harm'):   # touch harmonic: cancel partials that are not multiples of h
                    h = e['harm']; d = int(P / h); z = np.zeros(len(y) + d * (h - 1))
                    for q2 in range(h): z[q2 * d:q2 * d + len(y)] += y / h * 1.5
                    y = z
                j1 = min(len(exc), i0 + len(y)); exc[i0:j1] += y[:j1 - i0]
            # loop coefficients on a coarse grid (64 samples) then interpolate
            gr = np.arange(0, n + 64, 64); gi = np.minimum(gr, n - 1)
            ff, tt, hh = f0[gi], T1[gi], HR[gi]
            key = np.round(np.stack([np.log2(ff) * 48, np.log2(tt) * 24, np.log2(hh) * 24], 1)).astype(np.int64)
            uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
            cf = np.array([_solve_a(2 ** (u[0] / 48), 2 ** (u[1] / 24), 2 ** (u[1] / 24) * 2 ** (u[2] / 24)) for u in uq])
            a = np.interp(np.arange(n), gr, cf[inv, 0]); g = np.interp(np.arange(n), gr, cf[inv, 1])
            w0 = TWO_PI * f0 / SR
            ad, M = s.disp
            per = SR / f0 - _lp_delay(a, w0) - (M * _ap_delay(ad, w0) if M else 0.0)
            per = np.maximum(per, 4.0)
            g2 = np.minimum(g ** 2.2, .99999)
            o = _string(per, a, g, g2, exc[:n], s.det, s.pmix, s.pickup, ad, M)
            outs.append(o)
        if per_string: return outs
        y = np.sum(outs, 0) if outs else np.zeros(n)
        if s.bank and plucks.bank(s.bank): return hp(y, 45, 2)
        if s.tilt > 0:
            y = y * (1 - s.tilt_mix) + s.tilt_mix * 6.0 * lp(y, s.tilt, 1)
        return hp(y, 45, 2)


# ------------------------------------------------------------------ bodies (synthesised impulse responses)
_BODY = {}


def body_ir(kind='classical', seed=3):
    """sum of low plate/air modes + dense high modes with the average radiation curve of the instrument class. stereo."""
    if kind in ('classical', 'requinto') and plucks.bank('nylon') or kind in ('upright', 'harp') and struck.available(kind): kind = 'pair'
    if (kind, seed) in _BODY: return _BODY[(kind, seed)]
    if kind == 'pair':                                                              # measured plucks already carry the wood: only what a close pair of microphones adds, a few weak early reflections, different left and right
        r = np.random.default_rng(seed + 70); n = sec(.03); o = np.zeros((n, 2)); o[0] = 1.
        for c in range(2):
            for _ in range(26): a = int(ms(r.uniform(1.2, 28))); o[a, c] += r.choice([-1, 1]) * .16 * math.exp(-a / ms(11)) * r.uniform(.3, 1.)
        o[ms(.6):] = lp(o[ms(.6):], 7000, 1); o /= np.sqrt((o ** 2).sum() / 2); _BODY[(kind, seed)] = o; return o
    rng = np.random.default_rng(seed)
    P = dict(
        classical=dict(low=[(98, 14, 1.0), (196, 22, 1.25), (238, 26, .55), (296, 30, .5), (405, 34, .7), (520, 34, .45), (640, 36, .4)],
                       env=([60, 150, 300, 700, 1500, 2600, 4500, 8000, 14000], [-10, 0, 1, -3, -4, -3, -10, -20, -34]), t=(.055, .012), dens=260, direct=.55),
        steel=dict(low=[(102, 16, 1.0), (186, 24, 1.1), (218, 28, .6), (342, 32, .5), (430, 34, .5), (560, 38, .45)],
                   env=([60, 150, 300, 700, 1500, 3000, 6000, 10000, 16000], [-12, 0, 0, -3, -2, 1, -3, -10, -24]), t=(.05, .012), dens=300, direct=.7),
        requinto=dict(low=[(132, 14, .8), (255, 24, 1.1), (330, 28, .6), (470, 32, .6), (610, 34, .5)],
                      env=([80, 200, 400, 900, 2000, 3200, 5000, 9000, 15000], [-14, -2, 1, 0, -1, -1, -7, -17, -32]), t=(.045, .011), dens=260, direct=.6),
        charango=dict(low=[(265, 14, .7), (430, 22, 1.0), (610, 26, .8), (820, 30, .7), (1150, 32, .5)],
                      env=([100, 300, 600, 1200, 2500, 4200, 7000, 11000, 16000], [-22, -5, 0, 1, 2, 0, -5, -13, -26]), t=(.030, .009), dens=260, direct=.7),
        upright=dict(low=[(58, 10, 1.0), (98, 12, 1.2), (113, 16, .7), (165, 18, .8), (232, 20, .5), (320, 24, .4)],
                     env=([35, 70, 150, 300, 700, 1500, 3000, 6000, 12000], [-6, 2, 1, -2, -8, -12, -18, -28, -42]), t=(.075, .014), dens=180, direct=.45),
        harp=dict(low=[(150, 14, .8), (240, 20, .9), (380, 26, .7), (560, 30, .5)],
                  env=([50, 150, 400, 1000, 2500, 5000, 9000, 15000], [-6, 0, 0, -1, -3, -8, -17, -30]), t=(.07, .015), dens=240, direct=.6),
    )[kind]
    n = sec(0.16); out = np.zeros((n, 2)); t = np.arange(n) / SR
    fr = np.exp(rng.uniform(math.log(500), math.log(15000), P['dens'])); fr.sort()
    gd = np.interp(np.log(fr), np.log(P['env'][0]), P['env'][1])
    for c in range(2):
        y = np.zeros(n)
        for f, q, a in P['low']:
            f1 = f * (1 + 0.004 * (c * 2 - 1)); y += a * np.exp(-math.pi * f1 / q * t) * np.sin(TWO_PI * f1 * t + (0.3 if c else 0.0)) * (f / 200) ** .5 * 0.05
        am = 10 ** (gd / 20) * (0.4 + 0.6 * rng.random(len(fr))) * rng.choice([-1, 1], len(fr))
        tt = np.interp(np.log(fr), [math.log(500), math.log(15000)], [math.log(P['t'][0]), math.log(P['t'][1])]); tt = np.exp(tt)
        y += modes(n, fr, am * 0.028, tt * 2.3, phases=rng.uniform(0, TWO_PI, len(fr)))
        d = minphase_ir(P['env'][0], P['env'][1], 512) * P['direct']
        y[:512] += d
        out[:, c] = y
    out = fade(out, 0, .03)
    out /= np.sqrt((out ** 2).sum() / 2)
    _BODY[(kind, seed)] = out
    return out


def cab_ir(kind='combo'):
    """guitar/bass loudspeaker magnitude curves (generic), minimum phase"""
    c = dict(
        combo=([40, 70, 100, 140, 250, 400, 700, 1200, 2000, 2800, 3600, 4600, 5600, 7000, 10000, 20000], [-26, -9, 0, 3, 0, -3, -2, 0, 4, 6, 4, 0, -9, -21, -38, -60]),
        twin=([40, 70, 100, 140, 250, 400, 700, 1200, 2000, 3000, 4200, 5200, 6500, 8000, 11000, 20000], [-22, -7, 0, 2, -1, -4, -3, -1, 3, 5, 3, -2, -12, -22, -38, -60]),
        bass=([25, 40, 60, 90, 160, 300, 600, 1000, 2000, 3000, 4500, 7000, 20000], [-18, -4, 1, 2, 1, -1, -2, -2, 0, -2, -12, -28, -60]),
        radio=([60, 150, 300, 500, 900, 1600, 2600, 3800, 5000, 7000, 20000], [-40, -24, -8, 0, 2, 4, 5, 1, -10, -26, -60]),
        horn=([80, 200, 350, 600, 1000, 1800, 3000, 4500, 6500, 10000, 20000], [-44, -30, -10, 0, 4, 6, 3, -2, -14, -34, -60]),
    )[kind]
    return minphase_ir(c[0], c[1], 1024)


# ------------------------------------------------------------------ instruments
def nylon(seed=1, bright=1.0, bank='nylon'):
    return Plucked([40, 45, 50, 55, 59, 64], t60=(5.2, 2.2), hi=(.085, .16), pick=.17, width_ms=.95 / bright, nz=.18, tone=5200 * bright, det=1.0008, pmix=.35, tilt=330, seed=seed, sharp=.07, bank=bank, btone=bright)


def requinto(seed=1, bright=1.0, bank='nylon'):
    """criollo lead guitar, played near the bridge with nail/pick"""
    return Plucked([40, 45, 50, 55, 59, 64], t60=(5.0, 2.4), hi=(.12, .22), pick=.11, width_ms=.62 / bright, nz=.26, tone=7600 * bright, det=1.0007, pmix=.33, tilt=420, seed=seed, sharp=.08, frets=22, bank=bank, btone=1.45 * bright)


def steel(seed=1):
    return Plucked([40, 45, 50, 55, 59, 64], t60=(9.0, 3.4), hi=(.22, .2), pick=.13, width_ms=.42, nz=.22, tone=11000, disp=(-.62, 2), det=1.0005, pmix=.32, tilt=300, seed=seed, sharp=.06)


def electric(seed=1, pickup=.22, tone=8500):
    return Plucked([40, 45, 50, 55, 59, 64], t60=(9.0, 4.2), hi=(.3, .2), pick=.12, pickup=pickup, width_ms=.45, nz=.16, tone=tone, disp=(-.55, 2), det=1.0004, pmix=.22, tilt=420, tilt_mix=.85, seed=seed, sharp=.10, frets=24)


def bass_e(seed=1, tone=2600, pickup=.24):
    return Plucked([28, 33, 38, 43], t60=(7.5, 3.2), hi=(.12, .09), pick=.19, pickup=pickup, width_ms=2.0, nz=.12, tone=tone, disp=(-.7, 2), det=1.0003, pmix=.2, tilt=150, tilt_mix=.93, seed=seed, sharp=.06, damp=.06, frets=24)


def upright(seed=1):
    if struck.available('upright'): return struck.Notes('upright', [28, 33, 38, 43], seed)
    return Plucked([28, 33, 38, 43], t60=(3.2, 1.3), hi=(.05, .06), pick=.23, width_ms=3.6, nz=.16, tone=1500, disp=(-.6, 1), det=1.0009, pmix=.4, tilt=140, tilt_mix=.95, seed=seed, sharp=.12, damp=.08, frets=26)


def charango(seed=1):
    """five double courses G C E(8ve) A E"""
    return Plucked([67, 72, 64, 69, 76], t60=(1.9, 1.3), hi=(.25, .3), pick=.16, width_ms=.45, nz=.25, tone=9000, det=1.0016, pmix=.45, tilt=700, tilt_mix=.8, seed=seed, sharp=.05, frets=18)


def harp(seed=1):
    if struck.available('harp'): return struck.Notes('harp', range(36, 96, 3), seed)
    return Plucked(list(range(36, 96, 3)), t60=(6.0, 2.0), hi=(.06, .10), pick=.42, width_ms=1.4, nz=.06, tone=4200, det=1.0005, pmix=.3, tilt=300, seed=seed, sharp=.03, frets=4)


def amp(x, drive=3.0, bass=0., mid=0., treble=0., cab='combo', presence=0., comp_db=0.):
    """pickup resonance -> two triode stages -> tone stack -> speaker"""
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * 0.12
    x = svf(x, 4200., 1.6, 'lp')
    if comp_db: x = comp(x, -30, 3.5, .006, .15, 8, comp_db)
    y = tube(hp(x, 90, 1), drive); y = eq(y, ('ls', 180, .7, bass), ('peak', 650, .7, mid), ('hs', 2600, .7, treble))
    y = tube(y, max(1.0, drive * .55))
    y = conv(y, cab_ir(cab))[:len(x)]
    if presence: y = eq(y, ('peak', 3300, 1.1, presence))
    return y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * 0.12
