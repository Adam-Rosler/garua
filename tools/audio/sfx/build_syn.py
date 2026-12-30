"""Effects that are synthesised from scratch: horns, tyres, sirens, warning beeps, phones, machines, tools, weather whistles, vendor whistles. build_syn.py [group ...]"""
import sys, zlib
from lib import *
from synth.strings import cab_ir
from synth import struck
G = Reg('syn')
S = lambda f, n, ph=0.: np.sin(2 * np.pi * (np.cumsum(np.broadcast_to(np.asarray(f, float), (n,))) / SR) + ph)


def per(f, L): return round(f * L / SR) * SR / L                                  # nearest frequency that is periodic in L samples


# ---------------------------------------------------------------- horns: an electro-magnetic diaphragm (clipped, asymmetric) into a small horn
def horn(freqs, n, kind='disc', worn=0., rng=None, loop=False, seed=0):
    rng = rng or np.random.default_rng(seed); y = np.zeros(n); t = np.arange(n) / SR
    for i, f in enumerate(freqs):
        f = per(f, n) if loop else f; w = f * (1 - (0 if loop else .035 * np.exp(-t / .018))) ; ph = 2 * np.pi * np.cumsum(np.broadcast_to(w, (n,))) / SR + rng.uniform(0, 6)
        if not loop: ph += .02 * np.cumsum(smooth_noise(n, 30, rng)) / 60
        x = np.sin(ph) + .42 * np.sin(2 * ph + .6) + .18 * np.sin(3 * ph + 1.1); x = np.tanh(3.2 * x + .9) if kind != 'air' else np.tanh(1.9 * x + .35)
        if worn: x *= 1 + worn * np.sin(ph / 2 + .4)
        y += x * (1 - .12 * i)
    d = np.diff(y, append=y[0] if loop else 0) * 5 + y * .22
    R = dict(disc=[(1750, 2.2, 9), (2900, 3, 8), (4100, 3, 5), (420, .8, -5), ('hs', 6500, .7, -10)], trumpet=[(620, 1.4, 6), (1250, 1.8, 6), (2400, 2, 4), ('hs', 4200, .7, -12)], air=[(480, 1.2, 6), (980, 1.5, 7), (1900, 2, 6), (3100, 2, 3), ('hs', 4800, .7, -11)], moto=[(2300, 2.4, 10), (3500, 3, 8), (600, .8, -8), ('hs', 7000, .7, -8)])[kind]
    B = [('peak', *r) if not isinstance(r[0], str) else r for r in R]; f = lambda x: eq(x, *B, ('hp', 180, .7)); y = circ(f, d) if loop else f(d)
    if not loop: a = .012 if kind != 'air' else .035; r = .045 if kind != 'air' else .09; y = y * np.minimum(1, t / a) ** .7 * np.clip((n / SR - t) / r, 0, 1) ** .8
    return y / np.abs(y).max()


# eight horns out of five recorded ones (CC0): (clip, from, to), varispeed and level of every trumpet, tone. Held for any length by struck.sustain, the end of a honk is the recorded one
HORNS = {
    'city': ([('431841', 5.10, 7.6, 1.07, 0)], [('hp', 520, .7), ('peak', 2600, 1., 3)], -12, 'small hatchback, thin'), 'sedan': ([('331540', 10.8, 13.2, 1.12, 0)], [('hp', 250, .7)], -12, 'family sedan'),
    'suv': ([('331542', 4.28, 5.6, .90, 0)], [('hp', 180, .7), ('ls', 700, .7, 2)], -12, 'SUV / pick-up'), 'taxi': ([('125520', 1.80, 4.4, 1.015, 0), ('125520', 1.80, 4.4, .992, -7)], [('hp', 300, .7), ('peak', 1500, 1., 2)], -12, 'tired taxi horn, slightly out of tune'),
    'combi': ([('331540', 10.8, 13.2, .88, 0), ('164627', .25, 2.0, 1.17, -5)], [('hp', 220, .7), ('peak', 900, 1., 2)], -11, 'combi / micro'), 'moto': ([('164627', .25, 2.0, 1.28, 0)], [('hp', 700, .7), ('peak', 3000, 1., 4)], -15, 'delivery motorcycle'),
    'bus': ([('331540', 10.8, 13.2, .60, 0), ('331540', 10.8, 13.2, .74, -3)], [('hp', 110, .7), ('hs', 3500, .7, -3)], -9, 'city bus, two low trumpets'), 'truck': ([('331542', 4.28, 5.6, .55, 0), ('331542', 4.28, 5.6, .70, -2)], [('hp', 90, .7), ('hs', 3500, .7, -3)], -8, 'lorry'),
}


def horns():
    B = {}
    def tone(k): i, a, b = k; B.setdefault(k, struck.held_of(np.repeat(denoise(hp(load(i), 70), 14)[sec(a):sec(b), None], 2, 1))); return B[k]
    for nm, (T, tone_eq, lv, note) in HORNS.items():
        r = np.random.default_rng(zlib.crc32(nm.encode()))
        def honk(L, tail=True):
            P = []
            for i, a, b, rate, g in T: q, x = tone((i, a, b)); P.append(struck.sustain(q, x, rate * 2 ** (r.normal(0, 2) / 1200), sec(L), .012, r, tail, min(q['at'], ms(25)))[:, 0] * db(g))
            y = np.zeros(max(map(len, P))); [add_at(y, p, 0) for p in P]; return eq(y, *tone_eq)
        xs = [trim(honk(L), -38, .004, .02, .05) for L in (.16, .42, 1.05)]
        for L, k in ((.13, 2), (.10, 3)):
            y = np.zeros(sec(1.6)); [add_at(y, honk(L * r.uniform(.92, 1.1)), sec(j * (L + .085))) for j in range(k)]; xs.append(trim(y, -38, .004, .02, .05))
        y = honk(3.2, False)[sec(.5):sec(3.1)]; W = ms(90); a = y[:W]; c = signal.fftconvolve(y[sec(1.):sec(1.8)], a[::-1], 'valid') / np.sqrt(signal.fftconvolve(y[sec(1.):sec(1.8)] ** 2, np.ones(W), 'valid') + 1e-9); n = sec(1.) + int(np.argmax(c))                    # one period of the held horn: where the wave repeats best
        G.put(f'horn_{nm}', xs, 'horn', lv, min=6, max=300, note=note + '; variants: tap, short, long, double tap, triple tap'); G.put(f'horn_{nm}_loop', loopify(y[:n + W], W / SR), 'horn', lv, loop=True, min=6, max=300, note=note + '; held horn')
    x = np.zeros(sec(2.6)); t = 0                                                            # original five-note show-off air horn for party combis
    for m, d in ((67, .16), (74, .16), (72, .16), (77, .32), (76, .16), (69, .62)): y = horn((midi_hz(m), midi_hz(m - 5)), sec(d * .93), 'air', seed=m); add_at(x, y, sec(t)); t += d
    G.put('horn_musical', trim(x), 'horn', -11, min=8, max=320, note='original five-note novelty horn')


def midi_hz(m): return 440 * 2 ** ((m - 69) / 12)


# ---------------------------------------------------------------- tyres
def tyres():
    rng = np.random.default_rng(7)
    def squeal(L, base, spread, noise, hard, seed):
        r = np.random.default_rng(seed); n = sec(L); y = np.zeros(n)
        for k in range(4):                                                            # four contact patches: stick-slip oscillators with wandering pitch
            f0 = per(base * r.uniform(1 - spread, 1 + spread), n); dev = f0 * (.030 * circ_ctl(n, 3.5, r) + .012 * circ_ctl(n, 18, r)); dev -= dev.mean(); ph = 2 * np.pi * (f0 * np.arange(n) / SR + np.cumsum(dev) / SR); amp = np.clip(.55 + .38 * circ_ctl(n, 2.4, r) + .22 * circ_ctl(n, 25, r), .04, 1.6)
            x = np.tanh(hard * (np.sin(ph) + .5 * np.sin(2 * ph + .8))) ; y += x * amp * r.uniform(.6, 1)
        y = circ(lambda x: eq(x, ('peak', base, 1.0, 4), ('peak', base * 2.4, 1.5, 5), ('hs', 6500, .7, -9), ('hp', 350, .7)), y); y /= y.std()
        nz = circ_noise(n, [120, 500, 1200, 3500, 9000, 16000], [-14, -4, 0, -4, -16, -34], r) * (1 + .25 * circ_ctl(n, 6, r)); y = y * (1 - noise) + nz * noise; return y
    def ring(srcs, L, seed, seg=(.55, .95), voices=2, jit=.05):                        # endless squeal woven from a real skid (CC0, car-park ramp): overlapping grains at slightly different speeds, laid around a circle
        r = np.random.default_rng(seed); n = sec(L); y = np.zeros(n)
        for v in range(voices):
            t = r.integers(0, n); end = t + n
            while t < end:
                x, rate = srcs[r.integers(len(srcs))]; q = rate * (1 + r.normal(0, jit)); m = sec(r.uniform(*seg)); need = int(m * q) + 4
                if need >= len(x): m = int((len(x) - 6) / q); need = int(m * q) + 4
                a = r.integers(0, max(1, len(x) - need)); z = np.interp(np.arange(m) * q, np.arange(need), x[a:a + need]) * np.hanning(m) ** .5; y[(t + np.arange(m)) % n] += z * r.uniform(.7, 1.15); t += int(m * .5)
        return y / y.std()
    x = load('178889'); u = lambda y: y / y.std(); A, B, M = u(hp(x[sec(.5):sec(1.95)], 650, 4)), u(hp(x[sec(4.25):sec(6.35)], 600, 4)), u(hp(x[sec(2.0):sec(4.0)], 350, 3))
    G.put('tyre_squeal_asphalt', [ring([(A, .80), (B, .98)], 3.2, 1)], 'tyre', -18, loop=True, min=4, max=180, kbps=80, surface='asphalt', note='lateral slip; scale volume and +-15 % rate with slip'); G.put('tyre_squeal_concrete', [ring([(A, .92), (B, 1.15)], 3.2, 3)], 'tyre', -18, loop=True, min=4, max=160, kbps=80, surface='concrete', note='car park, polished floor'); G.put('tyre_skid_asphalt', [ring([(A, .66), (B, .80)], 3.0, 7) + .10 * ring([(M, .9)], 3.0, 16, (.5, .9))], 'tyre', -16, loop=True, min=4, max=200, kbps=80, surface='asphalt', note='locked wheels')
    def bed(L, f, g, mod, seed, rate=9.): r = np.random.default_rng(seed); n = sec(L); return circ_noise(n, f, g, r) * np.clip(1 + mod * circ_ctl(n, rate, r), .1, 3)
    def grit(L, rate, lo, hi, dmin, dmax, seed, heavy=0.):
        r = np.random.default_rng(seed); n = sec(L); y = np.zeros(n)
        for _ in range(int(rate * L)):
            m = int(r.uniform(dmin, dmax) * 6); a = r.integers(0, n); w = np.exp(-np.arange(m) / (m / 6)); f = np.exp(r.uniform(np.log(lo), np.log(hi))); z = np.sin(2 * np.pi * f / SR * np.arange(m) + r.uniform(0, 6)) * w * r.pareto(2.2) * .3; y[(a + np.arange(m)) % n] += np.clip(z, -2, 2)
        return y / (y.std() + 1e-9)
    cl = lambda i, a, b, hz=70, rd=1.: (lambda x: level_ride(x, rd) if rd else x)(hp(load(i), hz, 2)[sec(a):sec(b)])             # loose ground: a car spinning on gravel (152657, engine taken out), a braking bicycle (267903), wheels on sandy grit (17923), all slowed to the weight of a car
    gr = [cl('152657', .9, 2.15, 480), cl('267903', 1.35, 2.5, 160), cl('267903', 11.2, 12.15, 160)]; sd = [cl('17923', 1.6, 3.7, 90), cl('17923', 2.4, 4.4, 90)]
    G.put('tyre_skid_gravel', [weave(gr, 4., 3, .62, .95, 4, 11, .3) + .22 * bed(4., [80, 300, 1500, 5000, 14000], [-2, 0, -4, -10, -26], .30, 11, 14)], 'tyre', -18, loop=True, min=4, max=140, kbps=80, surface='pebble'); G.put('tyre_skid_grass', [bed(3.2, [60, 200, 900, 4000, 12000], [-3, 0, -5, -8, -26], .35, 13, 11)], 'tyre', -21, loop=True, min=4, max=110, surface='grass')
    G.put('tyre_skid_sand', [circ(lambda x: lp(x, 4200, 1), weave(sd, 4., 3, .5, .8, 4, 14, .35)) + .35 * bed(4., [60, 180, 700, 3000, 9000], [-1, 0, -5, -12, -28], .30, 14, 8)], 'tyre', -21, loop=True, min=4, max=110, surface='sand')
    # rolling, reference 50 km/h; the tread hum sits around 900 Hz, coarse surfaces add slaps and stones
    R = {'asphalt': ([40, 120, 400, 900, 2200, 6000, 14000], [-10, -5, -3, 0, -9, -20, -40], .10), 'concrete': ([40, 120, 400, 1100, 2600, 7000, 14000], [-12, -7, -4, 0, -6, -18, -38], .08), 'wet': ([40, 150, 600, 2500, 6500, 11000, 18000], [-14, -9, -6, -2, 0, -3, -18], .12), 'grass': ([40, 110, 400, 1500, 5000, 12000], [-1, 0, -6, -10, -16, -34], .25), 'sand': ([40, 110, 500, 2500, 8000], [-2, 0, -7, -10, -26], .2)}
    road = [cl('233470', 8.4, 10.7), cl('233465', 3.4, 5.0), cl('244407', .95, 2.6), cl('411841', 3.9, 5.7)]                  # the closest second of four cars passing a microphone: real rubber on real asphalt, levelled and woven into an endless road
    mixr = dict(asphalt=lambda x: weave(road, 6., 2, .9, 1.1, 3, 21, .35) + .3 * x, concrete=lambda x: circ(lambda y: eq(y, ('peak', 1300, .8, 3.), ('ls', 160, .7, -2)), weave(road[:3], 6., 2, 1.12, 1.35, 3, 22, .3)) + .3 * x, wet=lambda x: .75 * weave(road, 6., 2, .95, 1.15, 3, 23, .35) + x, grass=lambda x: x + .35 * circ(lambda y: lp(y, 2600, 1), weave(sd, 6., 2, .6, .8, 4, 24, .35)), sand=lambda x: .6 * x + .8 * circ(lambda y: lp(y, 3600, 1), weave(sd, 6., 2, .6, .85, 4, 25, .35)))
    for s, (f, g, m) in R.items(): G.put(f'tyre_roll_{s}', mixr[s](bed(6., f, g, m, 20 + len(s))), 'tyre', -28 if s != 'wet' else -26, loop=True, min=4, max=90, surface=s, kmhRef=50, note='volume and rate follow speed')
    n = sec(3.6); r = np.random.default_rng(33); y = bed(3.6, [40, 110, 400, 1200, 4000, 12000], [0, 0, -4, -6, -14, -36], .2, 34)
    for k in range(75): m = sec(.05); a = int((k + r.normal(0, .12)) * n / 75); z = S(r.uniform(75, 140), m) * np.exp(-np.arange(m) / sec(.010)) * r.uniform(1.5, 3.2) + bp(r.standard_normal(m), 400, 2200, 1) * np.exp(-np.arange(m) / sec(.005)) * r.uniform(1, 2.6); y[(a + np.arange(m)) % n] += z
    G.put('tyre_chirp', [fade(squeal(.35, f, .1, .3, 1.8, 50 + i) * np.exp(-np.arange(sec(.35)) / sec(.10)), .004, .1) for i, f in enumerate((760, 900, 1050, 680))], 'tyre', -20, min=4, max=110, note='short chirp when pulling off or landing'); w = bed(4.0, [30, 100, 400, 1500, 5000, 12000], [-3, 0, -4, -10, -20, -40], .22, 41, 3.)


# ---------------------------------------------------------------- sirens: three original contours through a 100 W horn speaker
def sirens():
    h = cab_ir('horn')
    def voice(f, n, edge=2.2): x = np.tanh(edge * S(f, n)) + .25 * S(f * 2, n); y = circ(lambda z: conv(tanh_sat(z, 1.6), h)[:len(z)], x); return y / np.abs(y).max()
    def closed(f): f = np.asarray(f, float); n = len(f); c = f.sum() / SR; return f * (round(c) / c)                                       # whole number of periods -> click-free loop
    t = np.linspace(0, 1, sec(5.2), endpoint=False); k = (t * 5) % 1; seg = np.floor(t * 5); f = np.where(seg < 3, 640 + 820 * np.sin(np.pi * k / 2) ** .8 * np.where(k > .82, (1 - k) / .18, 1), np.where(seg == 3, 1180, 880) + 0 * k); f = lp2(f, 9); G.put('siren_police', voice(closed(f), len(f)), 'siren', -9, loop=True, min=12, max=900, kbps=80, note='three rising whoops, then a high-low pair')
    def path(p): t = [q[0] for q in p]; return lp2(np.exp(np.interp(np.arange(sec(t[-1])), np.array(t) * SR, np.log([q[1] for q in p]))), 9)
    f = closed(path([(0, 620), (1.5, 1380), (1.9, 1400), (3.3, 620), (3.55, 1300), (3.85, 700), (4.1, 1300), (4.4, 700), (4.65, 1300), (5., 620)])); G.put('siren_ambulance', voice(f, len(f), 2.4), 'siren', -9, loop=True, min=12, max=900, kbps=80, note='one long wail, then three quick yelps')
    f = closed(path([(0, 520), (2.2, 1250), (2.6, 1250), (2.75, 900), (3.0, 1250), (3.15, 900), (3.4, 1250), (5.8, 520)])); G.put('siren_serenazgo', voice(f, len(f), 3.) + .45 * voice(closed(f * 1.006), len(f), 3.), 'siren', -9, loop=True, min=12, max=900, kbps=80, note='slow wail with two dips at the top, two detuned horns (fire engine / serenazgo)')
    xs = []
    for a, b, d in ((600, 1500, .32), (1300, 500, .42)): n = sec(d); xs.append(fade(np.tanh(2.4 * S(np.linspace(a, b, n), n)), .006, .04))
    G.put('siren_blip', [conv(tanh_sat(x, 1.6), h)[:len(x) + 400] for x in xs], 'siren', -11, min=10, max=400, note='traffic stop');
    x = denoise(hp(load('392881'), 500, 3), 26, 1.8); k = sec(.02); x = level_ride(x, .6, .6); a, b = sec(1.071), sec(20.06); y = x[a:b].copy(); y[:k] = y[:k] * np.linspace(0, 1, k) + x[b:b + k] * np.linspace(1, 0, k); G.put('car_alarm_loop', y, 'siren', -14, loop=True, min=8, max=260, note='electronic car alarm running through its patterns (real recording, whole cycle)')



def lp2(f, fc): return circ(lambda x: signal.sosfilt(signal.butter(2, fc, fs=SR, output='sos'), x - f[0]) + f[0], f)


def beeps():
    rng = np.random.default_rng(3); n = sec(1.0); x = S(per(1240, n), n) + .3 * S(per(2480, n), n); g = np.clip(np.minimum(np.arange(n) / ms(4), (sec(.48) - np.arange(n)) / ms(8)), 0, 1); G.put('reverse_beep', x * g, 'vehicle', -17, loop=True, min=5, max=120, note='truck reversing')
    def tick(f, g=1.): n = ms(26); return (S(f, n) * np.exp(-np.arange(n) / ms(2.2)) + .7 * hp(rng.standard_normal(n), 2500) * np.exp(-np.arange(n) / ms(.9))) * g
    G.put('seatbelt_chime', [np.concatenate([bell(f, .9) for f in (880, 880)])[:sec(1.6)]], 'vehicle', -34, min=.7, max=5)
    G.put('gear_grind', [fade(shaped_noise(sec(.55), [200, 900, 2300, 5000, 12000], [-14, 0, 2, -4, -26], rng) * (1 + .9 * np.sign(S(82, sec(.55)))), .01, .1)], 'vehicle', -24, min=2, max=25)
    x = trim(rec('385935', .17, .5, 60, 8, .001, .12), -40, .001, .1, .1); vs = lambda q: np.interp(np.arange(int((len(x) - 1) / q)) * q, np.arange(len(x)), x)
    def bf(q, g=1.): y = vs(q) / np.abs(x).max(); n = len(y); return fade(tanh_sat(np.pad(y, (0, ms(120))) * 1.3 + .45 * lp(np.pad(vs(q * .5)[:n], (0, ms(120))) / np.abs(x).max(), 320, 2), 2.), .0004, .08) * g      # a recorded engine backfire, with its own octave below for weight
    G.put('backfire', [bf(1.), bf(1.13), bf(.88), mix_([(0, bf(1.2), .7), (.10, bf(1.08), .55), (.23, bf(.94), 1.)])], 'engine', -15, min=5, max=160); n = sec(.6); t = np.arange(n) / SR; G.put('turbo_blowoff', [fade(bp(rng.standard_normal(n), 1800 * q, 9000, 1) * np.exp(-t / .16) * (1 + .5 * S(33, n)) * np.minimum(1, t / .015), .002, .1) for q in (1., 1.2)], 'engine', -26, min=3, max=45)
    n = sec(2.4); w = circ_ctl(n, 1.2, rng); G.put('brake_squeak', [fade((S(2700 * (1 + .01 * np.sin(np.linspace(0, 9, n))) - np.linspace(0, 260, n), n) + .5 * S(4050, n) + .15 * bp(rng.standard_normal(n), 2000, 6000)) * np.clip(.6 + .3 * w, 0, 1.2), .12, .5)], 'vehicle', -26, min=4, max=90, note='bus or old combi stopping')


def bell(f, L, a=(1, .5, .22, .1), r=(1, 2.0, 3.01, 4.2)): return modes(sec(L), f * np.array(r), np.array(a), np.array([L * .9, L * .6, L * .4, L * .25]), attack=.002)
def clunk(f, L, rng): n = sec(L); return modes(n, f * np.array([1, 1.62, 2.7, 4.3]), np.array([1, .7, .45, .3]), np.array([.05, .04, .03, .02]), attack=.0006) + .6 * lp(rng.standard_normal(n), 2200) * np.exp(-np.arange(n) / ms(4))
def mix_(ev): n = max(sec(t) + len(x) for t, x, _ in ev); y = np.zeros(n); [add_at(y, x, sec(t), g) for t, x, g in ev]; return y


def phones():
    rng = np.random.default_rng(4); ph = lambda x: bp(x, 380, 7000, 2)
    from synth.keys import Mallet
    def tune(notes, kind, bpm, L):
        m = Mallet(1, kind=kind); b = 60 / bpm; [m.note(t * b, p, d * b, v) for t, p, d, v in notes]; return mono(m.render(sec(L)))
    a = tune([(0, 74, .5, .8), (.5, 81, .5, .7), (1, 79, .5, .75), (1.5, 86, .5, .8), (2.25, 81, .25, .5), (2.5, 78, 1, .8), (4, 74, .5, .7), (4.5, 79, .5, .7), (5, 83, .5, .8), (5.5, 81, 1.2, .8)], 'marimba', 132, 4.0); G.put('phone_ring', [ph(a)], 'phone', -22, min=1.5, max=25, note='player phone, one cycle of 4 s; repeat until answered'); b = tune([(0, 69, .5, .8), (.33, 76, .5, .7), (.66, 72, .5, .7), (1.5, 69, .5, .8), (1.83, 76, .5, .7), (2.16, 79, .8, .8)], 'kalimba', 120, 3.2); G.put('phone_ring_npc', [ph(b), ph(tune([(k * .25, 84 if k % 2 else 88, .2, .7) for k in range(6)] + [(2 + k * .25, 86 if k % 2 else 91, .2, .7) for k in range(6)], 'glock', 120, 3.0))], 'phone', -28, min=1.5, max=20)
    v = denoise(hp(load('369720'), 90), 22); G.put('phone_vibrate', [np.concatenate([cut(v, .78, 1.9, .01, .05), np.zeros(sec(.16)), cut(v, 2.78, 3.9, .01, .05)])], 'phone', -32, min=.8, max=8, note='two buzzes on a table'); G.put('phone_notify', [ph(tune([(0, 79, .3, .8), (.18, 86, .8, .8)], 'kalimba', 60, 1.3)), ph(tune([(0, 83, .3, .7), (.14, 78, .3, .7), (.28, 90, .6, .8)], 'glock', 60, 1.3))], 'phone', -25, min=1, max=14)
    # ringback / busy / end are heard in the earpiece: Peruvian network cadence is 1 s on, 4 s off at 425 Hz
    t = np.arange(sec(5.)) / SR; G.put('phone_ringback_loop', S(425, len(t)) * np.clip(np.minimum(t / .008, (1.0 - t) / .008), 0, 1), 'phone', -30, loop=True, min=1, max=4); t = np.arange(sec(.6)) / SR; G.put('phone_busy_loop', S(per(425, len(t)), len(t)) * np.clip(np.minimum(t / .006, (.3 - t) / .006), 0, 1), 'phone', -30, loop=True, min=1, max=4); G.put('phone_key', [fade(S(a_, ms(90)) + S(b_, ms(90)), .004, .01) for a_, b_ in ((697, 1209), (770, 1336), (852, 1477), (941, 1336), (697, 1477), (770, 1209))], 'phone', -34, min=1, max=5)
    G.put('phone_static', [circ_noise(sec(2.), [100, 400, 1500, 3200, 5000], [-30, -2, 0, -2, -40], rng) * (1 + .5 * circ_ctl(sec(2.), 7, rng))], 'phone', -38, loop=True, min=1, max=4)
    rb = lambda f, L: fade(np.sign(S(f, sec(L))) * .5 + .5 * S(f, sec(L)), .002, .01); G.put('atm_key', [rb(1480, .07), rb(1320, .07)], 'ui_world', -33, min=1, max=10); y = np.zeros(sec(3.0)); add_at(y, rb(1180, .10), 0, .4); add_at(y, rb(1570, .16), sec(.14), .4); mo = shaped_noise(sec(1.5), [100, 400, 1200, 3500, 9000], [-6, 0, -4, -10, -30], rng) * (1 + .5 * np.sign(S(27, sec(1.5)))) * .22; add_at(y, fade(mo, .05, .1), sec(.55)); [add_at(y, fade(bp(rng.standard_normal(ms(34)), 900, 6000, 1), .002, .015) * .5, sec(.75 + k * .105)) for k in range(11)]; add_at(y, clunk(300, .12, rng), sec(2.15), .9); G.put('scan_beep', [rb(1960, .11), rb(1960, .10)], 'ui_world', -29, min=1.5, max=20)
    G.put('elevator_ding', [conv(mix_([(0, bell(987, 1.8), 1.)]), cab_ir('radio'))[:sec(1.8)], mix_([(0, bell(1174, 1.4), 1.), (.38, bell(932, 1.8), .9)])], 'ui_world', -25, min=2, max=25, note='1 = up, 2 = down'); n = sec(6.); m = sum(g * S(per(f, n), n) * (1 + .1 * circ_ctl(n, 2, rng)) for f, g in ((60, 1.), (120, .8), (180, .3), (240, .35), (478, .12))) + .5 * circ_noise(n, [40, 200, 900, 4000], [0, -3, -14, -34], rng); G.put('elevator_move_loop', m, 'ui_world', -29, loop=True, min=1.5, max=12); y = np.zeros(sec(.9)); add_at(y, clunk(520, .1, rng), 0, 1.); [add_at(y, clunk(700 + 30 * k, .05, rng), sec(.07 + k * .055), .5) for k in range(5)]; add_at(y, clunk(260, .14, rng), sec(.38), 1.); G.put('card_reject', [mix_([(0, rb(310, .16), .6), (.2, rb(310, .22), .6)])], 'ui_world', -28, min=1.5, max=18)
    n = sec(.5); G.put('intercom_buzz', [fade(lp(np.sign(S(118, sec(.9))), 2600), .005, .03)], 'ui_world', -26, min=1.5, max=18); G.put('crosswalk_loop', np.concatenate([fade(S(980, ms(70)), .003, .02), np.zeros(sec(.5) - ms(70))]), 'ui_world', -30, loop=True, min=2, max=30, note='audible pedestrian signal')
    x = np.zeros(sec(1.25)); [add_at(x, tick2(rng), sec(k * .5 + (.0 if k % 2 == 0 else .02))) for k in range(2)]


def tick2(rng): n = ms(40); return (S(1900, n) + .6 * S(3300, n)) * np.exp(-np.arange(n) / ms(3)) + .4 * hp(rng.standard_normal(n), 3000) * np.exp(-np.arange(n) / ms(.8))


def nature():
    rng = np.random.default_rng(5)
    # West Peruvian dove (Zenaida meloda), the "cu-cu-LI" of every Lima morning. No free recording of the species exists, so its rhythm and pitch are rebuilt from the single coos of a CC0 wood-pigeon recording (varispeed)
    X = denoise(hp(load('319512'), 200, 3), 18); X = X / np.abs(X).max(); S1 = [(3.14, 3.33), (6.16, 6.38), (9.22, 9.47), (6.82, 7.07)]; LG = [(.67, 1.15), (10.31, 10.74), (7.22, 7.61), (8.43, 8.94)]
    def coo(a, b, rate, g=1.): y = X[sec(a) - ms(15):sec(b) + ms(25)]; n = int(len(y) / rate); y = np.interp(np.arange(n) * rate, np.arange(len(y)), y); return fade(y / np.abs(y).max() * g, .015, .04)
    def cuculi(seed, reps, end, base, li):
        r = np.random.default_rng(seed); y = np.zeros(sec(1.35 * reps + 1.6)); t = 0.
        for k in range(reps):
            q = base * r.uniform(.985, 1.015)
            for z, gap in ((coo(*S1[int(r.integers(4))], q, .62), .045), (coo(*S1[int(r.integers(4))], q * 1.03, .72), .04), (coo(*LG[k % 2], li * q / base, 1.), r.uniform(.22, .30))): add_at(y, z, sec(t)); t += len(z) / SR + gap
        if end: z = coo(*LG[3], base * 1.02, .8); add_at(y, z, sec(t)); t += len(z) / SR
        return y[:sec(t + .06)]
    G.put('dove_cuculi', [cuculi(31, 3, 1, 1.22, 1.5), cuculi(32, 2, 1, 1.27, 1.58), cuculi(33, 1, 1, 1.18, 1.42), cuculi(34, 4, 0, 1.24, 1.52), cuculi(35, 2, 0, 1.20, 1.47)], 'animal', -24, min=4, max=140, note='cuculi, the Lima morning sound: "cu-cu-LI", 1 to 4 times')
    n = sec(11.); y = np.zeros(n)                                                                                    # wind whistling in window frames and cables: three real howls (CC0) overlapping around a circle
    for i, t, q, g in (('422866', 0., 1., 1.), ('422865', 5.6, .84, .8), ('422864', 8.3, 1.22, .55)):
        x = hp(load(i), 200, 2); x = np.interp(np.arange(int(len(x) / q) - 1) * q, np.arange(len(x)), x); x = fade(x / x.std(), .6, 1.2) * g; np.add.at(y, (np.arange(len(x)) + sec(t)) % n, x)
    G.put('wind_whistle_loop', y / y.std() + .10 * circ_noise(n, [80, 300, 1000, 5000], [0, 0, -6, -30], rng), 'weather', -33, loop=True, min=2, max=60, note='wind howling in a window frame; for gusty roofs and corridors')


def vendors():
    rng = np.random.default_rng(6)
    def whistle(seq, n, br=.10, vib=6.):                                                                            # human whistle / panpipe whistles: sine with breath and tiny vibrato
        y = np.zeros(n)
        for t, d, a, b, g in seq: m = sec(d); u = np.linspace(0, 1, m); f = (a + (b - a) * u ** .8) * (1 + .006 * np.sin(2 * np.pi * vib * u * d)); e = np.minimum(1, np.minimum(u * d / .03, (1 - u) * d / .05)); z = S(f, m) + .05 * S(2 * f, m) + br * svf(rng.standard_normal(m), f, 9, 'bp'); add_at(y, z * e * g, sec(t))
        return y
    st = lambda x, w=.35: room(x, 'street', w, 2, 1.2, 200)
    G.put('whistle_call', [st(whistle([(0, .16, 1500, 2500, 1), (.20, .34, 2550, 1500, 1)], sec(.8), .12), .2), st(whistle([(0, .28, 1900, 2700, 1)], sec(.6), .12), .2)], 'vendor', -20, min=4, max=120, note='someone whistling for a taxi')
    def pea(nm, f=1.):                                                                                             # pea whistle: two CC0 notes (VCSL), other lengths and speeds
        x, sr = sf.read(f'{R}/assets_src/audio/notes/whistle/Main_BallWhistle_{nm}-001.wav', always_2d=True); x = trim(hp(signal.resample_poly(x.mean(1), SR // math.gcd(SR, sr), sr // math.gcd(SR, sr)), 500), -36, .003, .06, .05); m = int((len(x) - 1) / f); return np.interp(np.arange(m) * f, np.arange(len(x)), x)
    l, k = pea('Long'), pea('Short'); G.put('whistle_police', [l, k, np.concatenate([k, np.zeros(sec(.09)), pea('Long', 1.012)[:sec(.95)] * np.minimum(1, np.arange(sec(.95))[::-1] / ms(40))]), np.concatenate([k, np.zeros(sec(.07)), pea('Short', 1.01), np.zeros(sec(.08)), pea('Short', .99)])], 'vendor', -15, min=5, max=220, note='traffic police pea whistle: long, short, short-long, three short')
    def bulb(f, d): n = sec(d); u = np.linspace(0, 1, n); fr = f * (1 + .06 * np.sin(np.pi * u) - .10 * u); x = np.tanh(3 * S(fr, n) + 1.); return fade(eq(x, ('peak', 900, 1.6, 9), ('peak', 1900, 2, 6), ('hs', 4000, .7, -10), ('hp', 200, .7)), .012, .05)
    # paraglider: airflow loop and an audio variometer (beep rate and pitch follow climb)
    L = sec(7); g = np.clip(1 + .22 * circ_ctl(L, .8, rng) + .10 * circ_ctl(L, 6, rng), .3, 2); w = circ_noise(L, [30, 120, 500, 1600, 4000, 10000], [-6, 0, -3, -8, -18, -38], rng) * g; fl = np.clip(circ_ctl(L, 11, rng) - 1.2, 0, 2) * circ_noise(L, [100, 500, 2500, 8000], [-10, 0, -4, -20], rng); 
    vr = lambda f, d, gap, k: np.concatenate([np.concatenate([fade(np.sign(S(f * (1 + .03 * i), sec(d))) * .4 + .6 * S(f * (1 + .03 * i), sec(d)), .003, .006), np.zeros(sec(gap))]) for i in range(k)]); G.put('vario_climb', [vr(f, .5 / r, .35 / r, 3) for f, r in ((620, 1.6), (760, 2.6), (930, 4.), (1130, 6.))], 'air', -31, min=1, max=8, note='variants = climb 0.5, 1.5, 3, 5 m/s'); n = sec(1.0); G.put('vario_sink', [fade(np.sign(S(np.linspace(300, 235, n), n)) * .35 + .6 * S(np.linspace(300, 235, n), n), .01, .05)], 'air', -32, min=1, max=8); m = sec(1.1); u = np.arange(m) / m; G.put('canopy_open', [fade(hp(rng.standard_normal(m), 150) * np.interp(u, [0, .12, .2, .24, .5, 1], [0, .3, .5, 1.6, .3, 0]), .01, .2)], 'air', -19, min=3, max=60); G.put('canopy_flap', [fade(bp(rng.standard_normal(sec(.3)), 120, 3500, 1) * np.interp(np.arange(sec(.3)) / sec(.3), [0, .1, .25, .5, 1], [0, 1, .3, .5, 0]), .003, .06) for _ in range(4)], 'air', -25, min=2, max=40)
    h = loopify(level_ride(load('162367')[sec(.15):sec(9.6)], 2., .7), .8); G.put('heli_loop', h, 'engine', -14, loop=True, min=18, max=1400, kbps=80, note='police helicopter exterior'); G.put('heli_far_loop', circ(lambda x: lp(x, 420, 2), h), 'engine', -27, loop=True, min=200, max=3500, note='far away, over the city')


def gym_etc():
    rng = np.random.default_rng(12); plate = lambda: modes(sec(.6), rng.uniform(480, 720) * np.array([1, 2.3, 3.9, 5.8, 8.2]), [1, .7, .5, .35, .2], [.28, .2, .14, .1, .06], attack=.0004) * .7 + .5 * bp(rng.standard_normal(sec(.6)), 200, 3000, 1) * np.exp(-np.arange(sec(.6)) / ms(9))
    n = sec(4); n = sec(5); n = sec(5); n = sec(3)
    n = sec(4); x = circ_noise(n, [60, 250, 900, 3000, 9000], [-6, 0, -2, -4, -20], rng)
    def tkt(): n = ms(16); return hp(rng.standard_normal(n), 900) * np.exp(-np.arange(n) / ms(3))
    G.put('slot_drop', [mix_([(0, clunk(700, .06, rng), .6), (.05, tkt(), .5)])], 'ui_world', -30, min=1, max=10); G.put('dice_click', [clunk(rng.uniform(1100, 1500), .05, rng) for _ in range(4)], 'foley', -33, min=1, max=10, note='chess / domino pieces in the park'); G.put('garage_beep', [np.concatenate([fade(S(1480, ms(90)), .003, .01), np.zeros(ms(60)), fade(S(1480, ms(90)), .003, .01)])], 'vehicle', -22, min=2, max=50, note='car alarm remote: 1 = arm'); G.put('garage_unbeep', [fade(S(1760, ms(110)), .003, .01)], 'vehicle', -22, min=2, max=50)


def sum_grains(n, rate, rng):
    y = np.zeros(n)
    for _ in range(int(rate * n / SR)): m = int(rng.uniform(20, 160)); a = rng.integers(0, n); y[(a + np.arange(m)) % n] += np.exp(-np.arange(m) / (m / 5)) * rng.standard_normal(m) * rng.pareto(2.5) * .4
    y = np.clip(y, -6, 6); return y / y.std()


ALL = dict(horns=horns, tyres=tyres, sirens=sirens, beeps=beeps, phones=phones, nature=nature, vendors=vendors, gym=gym_etc)
if __name__ == '__main__':
    import time; sel = sys.argv[1:] or list(ALL); G.only = sys.argv[1:] or None
    for g in sel: t = time.time(); ALL[g](); print(g, round(time.time() - t, 1), 's', flush=True)
    G.save()
