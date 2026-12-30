"""Effects cut from CC0 recordings (sources.py): denoise, isolate events, repair, layer, level. build_rec.py [group ...]"""
import sys
from lib import *
G = Reg('rec')


def steps(ids, n, hpf=60, red=16, gap=.24, rise=10, maxlen=.42, floor=-26, eqs=(), pick='mid', stop=-34, pre=.006):
    """n clean single steps out of walking recordings; the loudest and quietest are skipped so the set feels like one walker"""
    r = []
    for i in ids:
        x = hp(load(i), hpf, 2); x = denoise(x, red); r += events(x, 60, gap, rise, floor, maxlen, pre=pre, stop=stop, fout=.06)
    if pick == 'mid' and len(r) > n + 3:
        m = [mom(z, .05) for z in r]; o = np.argsort(m)[::-1][max(0, (len(r) - n) // 5):]; r = [r[k] for k in sorted(o[:n])]
    r = r[:n]; return [eq(z, *eqs) if eqs else z for z in r]


def fill(r, n, seed=0):
    """make up missing variants by resampling (+-6 %) and recombining"""
    rng = np.random.default_rng(seed); out = list(r); k = 0
    while len(out) < n:
        x = r[k % len(r)]; f = 1 + (.045 + .02 * (k // len(r))) * (1 if k % 2 else -1); m = int(len(x) / f); out.append(np.interp(np.arange(m) * f, np.arange(len(x)), x)); k += 1
    return out[:n]


def voiced(x, lo=90, hi=1100):
    """0..1 periodicity of the loudest 60 ms: barks are periodic, handling noise is not"""
    e, h = rms_env(x, .06, 480); a = int(np.argmax(e)) * h; y = x[a:a + sec(.06)]; y = y - y.mean(); c = np.correlate(y, y, 'full')[len(y) - 1:]; return float(c[SR // hi:SR // lo].max() / (c[0] + 1e-12))


def grains(n, rate, make, rng, env=None):
    y = np.zeros(n); t = 0
    while True:
        t += rng.exponential(1 / rate) * SR
        if t >= n: return y
        g = 1 if env is None else np.interp(t, np.linspace(0, n, len(env)), env)
        if rng.random() < g: add_at(y, make(), t, g)


def nrm(x): return x / (np.abs(x).max() + 1e-12)
def slow(x, f): return np.interp(np.arange(int(len(x) / f) - 2) * f, np.arange(len(x)), x)


def feet():
    cc = lambda *a, **k: fill(steps(*a, **k), k.get('n') or a[1])
    F = {
     'concrete': steps(['273117'], 8, maxlen=.30, red=20),
     'asphalt': steps(['273109'], 8, maxlen=.30, red=20, eqs=[('hs', 5000, .7, -4), ('peak', 220, 1, 2)]),
     'grass': steps(['166295', '429802'], 8, gap=.3, maxlen=.50, red=14, hpf=90, rise=8, eqs=[('hs', 6000, .7, -3)]),
     'pebble': steps(['419931'], 8, gap=.3, maxlen=.40, red=16, hpf=80), 'wood': steps(['405114', '405112'], 8, gap=.4, maxlen=.45, red=10, floor=-34),
     'tile': steps(['170501'], 8, maxlen=.28, red=20), 'carpet': steps(['388518'], 8, gap=.3, maxlen=.30, red=18, eqs=[('hs', 3500, .7, -5)]),
     'water': steps(['249911', '236293'], 8, gap=.5, maxlen=.65, red=20, hpf=110, rise=8),
    }
    rng = np.random.default_rng(5); sand = []                                                       # sand: two soft presses with thousands of tiny grains, laid over a recorded step on soft earth
    for k in range(8):
        n = sec(.40); e = np.interp(np.arange(n) / SR, [0, .018, .07, .14, .20, .29, .40], [0, 1, .55, .34, .52, .22, 0]) * rng.uniform(.9, 1.1); y = bp(rng.standard_normal(n), 380, 5200, 1) * e * (1 + .35 * smooth_noise(n, 70, rng))
        g = grains(n, 2600, lambda: np.exp(-np.arange(70) / rng.uniform(5, 18)) * rng.standard_normal(70) * rng.exponential(.45), rng, np.interp(np.linspace(0, 1, 50), np.linspace(0, 1, n), e))
        sand.append(fade(y * .55 + bp(g, 900, 8500, 1) * .9, .004, .08))
    F['metal'] = steps(['258140'], 8, gap=.3, maxlen=.5, red=14); F['soil'] = steps(['319224'], 8, gap=.3, maxlen=.32, red=16)                          # metal: a man on steel stairs
    F['sand'] = [(lambda s, g: (lambda m: .9 * np.pad(s, (0, m - len(s))) + .24 * np.pad(g, (0, m - len(g))))(max(len(s), len(g))))(nrm(eq(slow(F['soil'][(k + 3) % 8], .88), ('hp', 110, .7), ('hs', 5200, .7, -5))), nrm(sand[k])) for k in range(8)]          # a soft recorded step with the grains on top
    lv = dict(concrete=-29, asphalt=-31, grass=-31, sand=-32, pebble=-27, wood=-28, tile=-28, metal=-26, water=-26, carpet=-34, soil=-31)
    F = {s: [lead(x, *{'grass': (-7, .03), 'pebble': (-10, .01), 'soil': (-8, .02), 'water': (-10, .01)}.get(s, (-15,))) for x in map(single, xs)] for s, xs in F.items()}
    for s, xs in F.items(): G.put(f'foot_{s}', fill(xs, 8, 3), 'foot', lv[s], min=1.5, max=28, kbps=64, surface=s)
    jl = dict(concrete=(-24, .5, None), wood=(-23, .5, None), sand=(-26, .30, None), grass=(-26, .35, None), metal=(-21, .5, None), water=(-20, .15, '398039')); body = [nrm(lp(trim(hp(load(i), 45), -30), 700, 1)) for i in ('346692', '133282', '389665')]
    for s, (l, bd, i) in jl.items():                                                                                       # landings: two feet, more body
        xs = []
        for k in range(3):
            n = sec(.6); y = np.zeros(n); add_at(y, F[s][k], 0); add_at(y, F[s][(k + 3) % 8], ms(rng.uniform(14, 34)), .9); y = y / np.abs(y).max(); add_at(y, body[k], 0, bd)                                    # weight of the body: recorded falls, low-passed
            if i: z = trim(hp(load(i), 50)); add_at(y, z / np.abs(z).max(), 0, .35)
            xs.append(fade(y, .001, .1))
        G.put(f'land_{s}', xs, 'foot', l, min=2, max=40, surface=s)
    G.put('foot_scuff', fill(events(denoise(hp(load('411540'), 150), 16), 10, .3, 8, -26, .4), 4), 'foot', -31, min=1.5, max=20)
    G.put('jump_effort', fill([trim(eq(load('395339'), ('ls', 200, .7, -8))), trim(eq(load('395341'), ('ls', 200, .7, -8)))], 3), 'foot', -33, min=1.5, max=15, note='clothes and air when jumping')


def short_gull():
    """One call from Snapper4298's Whitby field recording, Freesound 166703 (CC0)."""
    x = rec('166703', 2.10, 2.33, 480, 18, .015, .07)
    # Keep the published cue length of 19,854 samples at 48 kHz, including the reflection.
    return fade(room(lp(x, 1750, 4), 'street', .12, seed=2, tail=(19854 - len(x)) / SR), 0, .05)


def animals():
    big = events(denoise(load('418156'), 16), 20, .18, 10, -22, .5, pre=.012, stop=-32); mid = events(denoise(load('418155'), 16), 30, .16, 10, -22, .4, pre=.012, stop=-32); sm = events(denoise(load('418154'), 16), 40, .16, 10, -22, .35, pre=.012, stop=-32)
    big, mid, sm = [big[k] for k in (16, 6, 3, 2, 12, 8)], [mid[k] for k in (22, 12, 27, 17, 25, 0)], [sm[k] for k in (19, 24, 9, 25, 30, 27)]                    # the barks the tagger is surest about; many others of the recording are howls, clicks or handling
    G.put('dog_bark_big', big[:6], 'animal', -14, min=4, max=140); G.put('dog_bark_mid', mid[:6], 'animal', -16, min=4, max=120); G.put('dog_bark_small', sm[:6], 'animal', -18, min=3, max=100)
    G.put('dog_bark_toy', [trim(denoise(load(i), 14)) for i in ('372521', '372523', '372526', '372527')], 'animal', -19, min=3, max=90)
    x = denoise(load('332173'), 18); e = onsets(x, 9, -26, .16); c = [(sum(a <= b < a + sec(1.9) for b in e), -k, a) for k, a in enumerate(e) if a + sec(2.) < len(x)]; e = []
    for n_, _, a in sorted(c, reverse=True):
        if all(abs(a - b) > sec(1.6) for b in e): e.append(a)
    G.put('dog_bark_angry', [cut(x, a / SR, a / SR + 1.95, .01, .2) for a in e[:3]], 'animal', -14, min=4, max=130)
    G.put('dog_howl', [trim(denoise(hp(load('155315'), 150), 18), -38, .02, .2, .2), trim(denoise(hp(load('155322'), 150), 18), -38, .02, .2, .2)], 'animal', -20, min=5, max=220)
    G.put('dog_pant', loopify(level_ride(denoise(hp(load('429805', .1, 6.2), 120), 14), .35, .75), .12), 'animal', -34, loop=True, min=1, max=12)
    G.put('cat_meow', [trim(denoise(hp(load(i), 250), 18), -38, .02, .12, .1) for i in ('156643', '262312', '262313', '262314', '110010', '220019')], 'animal', -24, min=2, max=45)
    G.put('cat_meow_short', [ev('64014', 0), ev('64018', 0), ev('97892', 3), ev('367196', 4), ev('79689', 2), ev('430508', 1), ev('64010', 0)], 'animal', -26, min=2, max=40)
    G.put('cat_purr', loopify(level_ride(denoise(hp(load('213346', 1.5, 17.5), 25), 8), 2.), .8), 'animal', -34, loop=True, min=.7, max=8, kbps=64)
    G.put('cat_hiss', [trim(denoise(hp(load(i), 300), 20), -34, .02, .1, .12) for i in ('146961', '146962', '146963')], 'animal', -25, min=1.5, max=25)
    x = denoise(hp(load('316916'), 220), 14); G.put('cat_fight', [cut(x, 8.1, 11.0, .05, .2), cut(x, 11.6, 16.6, .05, .3)], 'animal', -19, min=4, max=110)
    g = lambda a, b, i='207131', fo=.12: rec(i, a, b, 480, 18, .02, fo)
    G.put('gull_call', [g(15.75, 16.6), g(16.95, 18.3), g(18.55, 19.85), short_gull(), g(.1, .85, '75195'), g(2.1, 3.5, '73497')], 'animal', -20, min=8, max=260)
    G.put('gull_flock', [g(.8, 7.6, fo=.8), g(9.3, 15.2, fo=.8)], 'animal', -24, min=10, max=220)
    G.put('bird_takeoff', [rec('129355', .1, 1.8, 90, 12, .02, .25), rec('414671', 0, 1.3, 110, 8, .004, .3), rec('120107', 2.95, 4.05, 140, 14, .02, .25), rec('207387', .55, 2.4, 60, 14, .02, .3)], 'animal', -24, min=2, max=45, note='pigeon / cuculi wings'); G.put('pigeon_flock', [rec('138029', .85, 5.4, 110, 14, .1, .8), rec('415019', 5.9, 11.5, 140, 14, .02, 1.2)], 'animal', -22, min=4, max=70, note='many wings at once')


def tape(x, r):
    """varispeed by r (band-limited): another individual of the same species"""
    return signal.resample(np.pad(x, 256), int(round((len(x) + 512) / r)))[int(256 / r):-int(256 / r) or None]


def birds():
    """Small birds. Every note is a CC0 recording; phrases are arranged the way the Lima species sings (which species each recording really shows is written in the notes and credits)."""
    r = np.random.default_rng(61); n1 = lambda y: y / (np.abs(y).max() + 1e-9)
    # rufous-collared sparrow (Zonotrichia capensis), the "gorrion" of Peru: two slurred whistles, a fall, a trill
    z = denoise(hp(load('244458'), 2300, 6), 24, prof=hp(load('244458', 0, .09), 2300, 6)); z = n1(z)
    G1, G2, FALL, TR = (.10, .485), (.50, 1.165), (1.165, 1.372), [1.372 + .0982 * k for k in range(8)]
    def song(rate, g1=True, notes=(0, 1, 2, 3, 4, 5, 6, 7)):
        y = [cut(z, *G1, .01, .02)] if g1 else []; y += [cut(z, G2[0], FALL[1], .012, .001)] + [cut(z, TR[k], TR[k] + .0982, .001, .0015) for k in notes]; y = np.concatenate(y + [cut(z, 2.158, 2.29, .001, .1) * .9]); return tape(y, rate)
    songs = [song(1.), song(.955, True, (0, 1, 2, 3, 4, 5)), song(1.04, True, (0, 1, 2, 3, 2, 3, 4, 5, 6, 7)), song(.985, False, (1, 2, 3, 4, 5))]
    c = [n1(denoise(hp(load(i), 1500, 5), 20)) for i in ('47609', '47605', '47606', '47607')]                                         # canary contact chirps, slowed towards a house sparrow
    ch = [trim(tape(y, q), -34, .008, .04, .04) for y, q in zip(c, (.86, .9, .84, .92))]; sp = denoise(hp(load('369546'), 1600, 4), 14)
    G.put('bird_sparrow', ch + [trim(sp[:sec(.62)], -34, .01, .08, .08), trim(sp[sec(.62):sec(1.5)], -34, .01, .08, .08), trim(sp[sec(2.05):], -34, .01, .1, .1)], 'animal', -29, min=3, max=60, note='sparrow and finch chirps')
    w = n1(denoise(hp(load('427893'), 1800, 4), 26)); G.put('bird_tanager', songs + [trim(w[sec(.55):sec(1.62)], -34, .01, .06, .06), tape(trim(w[sec(.55):sec(1.62)], -34, .01, .06, .06), .92)], 'animal', -29, min=3, max=70, note='1-4 song of the rufous-collared sparrow (Quito recording), 5-6 wren phrase')
    A = lambda i, a, b, q=1., h=1400: n1(tape(cut(denoise(hp(load(i), h, 4), 30), a, b, .008, .03), q))
    M = [A('427893', .93, 1.535), A('47612', .195, .45, .78), A('182529', 6.70, 7.22), A('85401', 3.08, 3.42, .82), A('47603', .09, .40, .8), A('182529', 5.95, 6.32, .9), A('85401', 7.7, 8.4, 1.1), A('184870', .98, 1.28, 1.1), A('47603', .485, .68, .8), A('184870', .42, .70, 1.05)]
    def mock(plan):
        y = np.zeros(sec(9)); u = 0.
        for k, reps, gap in plan:
            for _ in range(reps): v = M[k] * r.uniform(.8, 1.); add_at(y, v, sec(u)); u += len(v) / SR + gap * r.uniform(.8, 1.2)
            u += r.uniform(.22, .42)
        return room(trim(y, -40, .01, .1, .1), 'street', .12, 3, tail=.25)
    G.put('bird_mockingbird', [mock(p) for p in ([(0, 3, .02), (1, 4, .06), (6, 1, 0)], [(7, 3, .1), (4, 3, .08), (2, 2, .1)], [(5, 3, .07), (8, 4, .05), (0, 2, .02)], [(9, 4, .12), (3, 3, .1), (1, 3, .05), (6, 1, 0)], [(2, 3, .08), (7, 4, .07), (5, 2, .1)])], 'animal', -27, min=4, max=90, note='long-tailed mockingbird manner: each borrowed phrase two to four times')
    k = [n1(y) for y in events(denoise(hp(load('86281'), 1100, 4), 14), 12, .1, 9, -26, .2, pre=.006, stop=-30)]
    def flock(birds_, dur, q0):
        y = np.zeros(sec(dur + .6))
        for b in range(birds_):
            q = q0 * r.uniform(.9, 1.12); u = r.uniform(0, .35); g = r.uniform(.5, 1.)
            while u < dur: add_at(y, tape(k[int(r.integers(len(k)))], q * r.uniform(.96, 1.05)) * g * r.uniform(.6, 1.), sec(u)); u += r.choice([r.uniform(.13, .24), r.uniform(.3, .6)])
        return room(trim(y, -36, .01, .1, .1), 'street', .15, 4, tail=.3)
    G.put('bird_parakeet', [flock(2, 1.2, .74), flock(3, 1.5, .8), flock(4, 1.9, .7), flock(5, 2.2, .77)], 'animal', -25, min=4, max=120, note='small flock of parakeets passing (lovebird recording, slowed)')


def glass():
    n1 = lambda i, a=0, b=None, red=16: trim(denoise(hp(load(i, a, b), 70), red), -48, .003, .15, .2)
    G.put('glass_break', [n1('245410'), n1('202093'), n1('371786'), n1('173579'), n1('173591'), n1('173611'), n1('127543'), n1('371091')], 'impact', -13, min=4, max=130, kbps=80, peak=-1)
    G.put('glass_break_small', [n1('401619', 0, 1.2), n1('401619', 1.3, 2.6), n1('378321', 1.0, 3.6), n1('174747'), n1('353626'), n1('115916', 3.8, 5.4)], 'impact', -18, min=3, max=80)
    G.put('bottle_break', [n1('164539', 1.6, 3.8), n1('164541', 1.4, 3.9), n1('164542', 1.4, 3.9)], 'impact', -17, min=3, max=80)
    G.put('glass_crack', [lead(x, -14) for x in (rec('273647', .55, 1.0, 120, 16, .002, .15), rec('378285', 1.05, 1.6, 200, 16, .002, .15), trim(n1('328611', 0, .8)))], 'impact', -21, min=2, max=45)
    G.put('glass_debris', [cut(denoise(hp(load('173619'), 300), 16), .35, 2.2, .08, .4), cut(denoise(hp(load('371786'), 300), 14), .5, 2.5, .08, .4), cut(denoise(hp(load('173595'), 300), 14), 1.0, 3.8, .1, .4)], 'impact', -26, min=2, max=35)


def impacts():
    rng = np.random.default_rng(11)
    G.put('hit_metal', events(hp(load('340493'), 60), 12, .3, 10, -24, .5)[:3] + [trim(load(i)) for i in ('386213', '386214', '386215')], 'impact', -17, min=3, max=90)
    G.put('hit_metal_heavy', events(hp(load('340583'), 40), 6, .4, 10, -26, .9)[:4] + [trim(load('209772')), trim(load('414848'))], 'impact', -13, min=4, max=140)
    G.put('hit_metal_ring', events(denoise(hp(load('434339'), 120), 14), 12, .5, 10, -30, 1.0)[:4], 'impact', -19, min=3, max=90)
    G.put('hit_wood', [trim(load('349267')), trim(load('349268'))] + events(denoise(hp(load('215473'), 60), 12), 8, .3, 9, -24, .5)[:3], 'impact', -20, min=3, max=60)
    G.put('hit_plastic', [trim(load('369106', 0, .9)), *fill([trim(load('369106', 0, .5))], 3)[1:]], 'impact', -20, min=2, max=45)
    G.put('hit_concrete', [trim(load(i, 0, 1.0), -40, .003, .1, .15) for i in ('369109', '369073', '369123', '369138')], 'impact', -20, min=2, max=45)
    w = lambda i, a=0, b=None: trim(denoise(hp(load(i, a, b), 80), 14), -44, .003, .12, .12)
    G.put('wood_crack', [w('386224'), w('164472'), w('144890', .9, 2.2), w('183453', 0, .95), w('183453', .95), w('109359', .9, 2.0)], 'impact', -18, min=3, max=70)
    G.put('wood_splinter', [lead(x) for x in events(denoise(hp(load('400653'), 150), 10), 6, .12, 10, -20, .35)], 'impact', -23, min=2, max=40)
    x = denoise(hp(load('354098'), 60), 14); G.put('wood_creak', [cut(x, 5.6, 7.4, .05, .2), cut(x, 7.4, 9.2, .05, .2)], 'impact', -28, min=2, max=25)
    for nm, l, p in (('scrape_metal', -20, [('340606', .2, 1.9), ('340510', .1, .85), ('340512', .1, .75)]),): G.put(nm, [cut(hp(load(i), 80), a, b, .03, .15) for i, a, b in p], 'impact', l, min=3, max=80)
    z = np.concatenate([hp(load('340606'), 90)[sec(.3):sec(1.8)], hp(load('340512'), 90)[sec(.15):sec(.7)], hp(load('340510'), 90)[sec(.15):sec(.85)]]); k = sec(.12); out = z[:sec(1.5)]
    for a, b in ((1.5, 2.05), (2.05, 2.75)):
        s = z[sec(a):sec(b)]; t = np.linspace(0, np.pi / 2, k); out = np.concatenate([out[:-k], out[-k:] * np.cos(t) + s[:k] * np.sin(t), s[k:]])
    G.put('scrape_metal_loop', loopify(level_ride(out, .4, .9), .3), 'impact', -19, loop=True, min=3, max=90, note='car body along a wall / upside down')
    # punches and kicks: glove, mattress and floor thumps with a short cloth transient
    th = {i: trim(load(i, 0, 1.0), -36, .003, .06, .08) for i in ('346692', '405705', '369073', '133282', '71274', '389665')}; P = []
    for a, b, g, f in (('71274', '369073', .35, 1.), ('405705', '71274', .7, 1.05), ('346692', '71274', .5, .92), ('405705', '369123', .35, 1.1), ('71274', '405705', .8, 1.14), ('133282', '405705', .7, .9)):
        u = lead(th[a], -8); v = lead(th.get(b), -10) if b in th else trim(load(b, 0, .5), -36); n = sec(.32); y = np.zeros(n); add_at(y, u[:n] / np.abs(u).max(), 0); add_at(y, hp(v[:n] / np.abs(v).max(), 250), 0, g); add_at(y, sine(expseg([(0, 150 * f), (sec(.05), 62 * f)], n), n) * np.exp(-np.arange(n) / sec(.035)), 0, .5); P.append(near(fade(tanh_sat(y * .9, 1.8), .0008, .08), .022))
    G.put('punch', P, 'combat', -17, min=2, max=35); G.put('kick', [fade(eq(np.pad(p, (0, 2000)), ('ls', 160, .7, 5), ('hs', 3000, .7, -4)), .001, .08) for p in P[:4]], 'combat', -16, min=2, max=35)
    G.put('punch_whoosh', [trim(hp(load(i), 160), -34, .01, .05, .06) for i in ('395342', '395341', '395339', '394873', '427823')], 'combat', -27, min=1.5, max=20)
    G.put('body_fall', [near(x, .05) for x in (trim(load('346692'), -40, .01, .15, .1), trim(denoise(load('133282'), 14), -36, .01, .1, .1), trim(load('389665'), -36, .01, .1, .1))], 'combat', -20, min=2, max=40)
    G.put('cloth', [cut(denoise(hp(load('381656'), 180), 16), a, a + .55, .05, .15) for a in (1.0, 2.6, 11.0, 17.2)] + [cut(denoise(hp(load('13849'), 200), 10), .05, .7, .04, .2)], 'foley', -33, min=1, max=12)


def crash():
    rng = np.random.default_rng(21); sq = load('426021'); body = [x / np.abs(x).max() for x in events(load('340494'), 6, .2, 10, -24, .7) + events(load('340583'), 6, .4, 10, -24, .9)]; bang = [trim(load(i)) for i in ('414848', '209772')] + events(load('400866'), 5, .5, 10, -30, 1.1); bang = [x / np.abs(x).max() for x in bang]
    gl = [trim(hp(load(i), 200)) for i in ('245410', '202093', '371786', '173579', '173611', '173591')]; gl = [x / np.abs(x).max() for x in gl]; pl = trim(load('369106')); pl = pl / np.abs(pl).max(); im = sq[sec(1.42):]; im = im / np.abs(im).max(); steel = [trim(load(i)) for i in ('386213', '386215', '386218')]; steel = [x / np.abs(x).max() for x in steel]; peb = denoise(hp(load('253610', 9, 13), 150), 14); peb = peb / np.abs(peb).max()
    rs = lambda x, f: np.interp(np.arange(int(len(x) / f)) * f, np.arange(len(x)), x)
    def one(L, thump, nb, nbg, g_gl, g_pl, tail, spread):
        n = sec(L); y = np.zeros(n); t = np.arange(n) / SR; y += thump * sine(expseg([(0, 120), (sec(.12), 38), (n, 30)], n), n) * np.exp(-t / .11) + thump * .5 * lp(rng.standard_normal(n), 220) * np.exp(-t / .16)
        for k in range(nb): add_at(y, rs(body[rng.integers(len(body))], rng.uniform(.62, 1.05)), sec(abs(rng.normal(0, spread))) if k else 0, rng.uniform(.45, .9) * (.9 ** k))
        for k in range(nbg): add_at(y, rs(bang[rng.integers(len(bang))], rng.uniform(.6, 1.)), sec(rng.uniform(0, spread * .8)) if k else ms(3), rng.uniform(.5, .9))
        if g_pl: [add_at(y, rs(pl, rng.uniform(.8, 1.3)), sec(rng.uniform(0, spread)), g_pl * rng.uniform(.5, 1)) for _ in range(2)]
        if g_gl: add_at(y, gl[rng.integers(len(gl))], ms(rng.uniform(15, 60)), g_gl)
        for k in range(tail): add_at(y, rs(steel[rng.integers(3)], rng.uniform(.8, 1.4)), sec(rng.uniform(.25, L * .75)), rng.uniform(.05, .2)); 
        if tail: add_at(y, peb, sec(.35), .12)
        return trim(tanh_sat(hp(y, 28) * .55, 2.4), -44, .003, .3, .35)
    G.put('crash_light', [one(1.0, .35, 1, 0, 0, .5, 1, .05) for _ in range(4)], 'crash', -15, min=5, max=140, kbps=80); G.put('crash_medium', [one(1.7, .8, 2, 1, .35, .5, 3, .09) for _ in range(4)], 'crash', -11, min=7, max=220, kbps=80)
    G.put('crash_heavy', [one(3.0, 1.3, 4, 3, .65, .6, 8, .16) for _ in range(3)] + [trim(tanh_sat(np.pad(im, (0, sec(.5))) * 1.2 + pad_to(one(1.8, 1.2, 2, 2, .5, .4, 5, .12), len(im) + sec(.5)) * .8, 1.6), -44, .003, .3, .3)], 'crash', -8, min=9, max=320, kbps=96)
    G.put('crash_moto', [one(1.5, .4, 2, 0, 0, .8, 7, .2) for _ in range(3)], 'crash', -13, min=5, max=160)
    bd = [nrm(trim(hp(load(i), 45), -30)) for i in ('146977', '133282', '346692', '389665')]; rt = nrm(trim(hp(load('386215'), 500), -30)); K = []                                    # a wheel over a kerb: recorded thuds of heavy things, a little loose metal
    for k, x in enumerate(bd): y = np.zeros(sec(.55)); add_at(y, lp(x, 1100, 1)[:sec(.5)], 0); add_at(y, lp(bd[(k + 1) % 4], 700, 1)[:sec(.35)], ms(70 + 12 * k), .45); add_at(y, rs(rt, 1.2 + .1 * k)[:sec(.25)], ms(18), .05); K.append(fade(y, .0008, .12))
    G.put('bump', K, 'crash', -21, min=3, max=50, note='kerb, pothole, suspension'); G.put('part_fall', [trim(np.concatenate([steel[k], np.zeros(sec(.05)), steel[(k + 1) % 3] * .5, np.zeros(sec(.03)), rs(steel[k], 1.2) * .25]), -40) for k in range(3)], 'crash', -21, min=3, max=60, note='bumper, hubcap hitting the road')


def pad_to(x, n): return x[:n] if len(x) >= n else np.pad(x, (0, n - len(x)))


def vehicles():
    d = denoise(hp(load('387983'), 35), 14); o = events(d, 6, .35, 9, -30, .8); d2 = denoise(hp(load('404300'), 35), 14); ev = events(d2, 14, .3, 9, -26, .8)
    G.put('cardoor_close', [near(x, .07) for x in (trim(load('173009'), -38, .01, .15, .1), trim(load('335092'), -38, .01, .15, .1), trim(denoise(load('32415'), 12), -36, .01, .12, .1), trim(load('157257'), -40, .005, .12, .1))], 'door', -19, min=3, max=70)
    x = denoise(hp(load('398460'), 45), 10); G.put('vandoor_slide_open', [cut(x, .5, 2.7, .01, .5)], 'door', -22, min=3, max=60); G.put('vandoor_slide_close', [cut(x, 4.0, 7.2, .1, .2)], 'door', -20, min=3, max=60)
    x = denoise(hp(load('86233'), 40), 12); G.put('hood', [cut(x, .55, 2.0, .01, .2)], 'door', -21, min=2, max=45)
    G.put('starter_i4', [rec('410135', 3.36, 5.2, 45, 0, .01, .35), rec('410140', 2.2, 4.1, 45, 0, .01, .35), cut(load('425158'), .15, 1.9, .01, .35)], 'engine', -21, min=3, max=70, note='crank and catch; cross-fade into eng_*_idle over the last 0.3 s')
    G.put('starter_v6', [rec('162528', 1.24, 3.5, 45, 0, .01, .4), rec('424743', .95, 3.0, 45, 0, .01, .4)], 'engine', -20, min=3, max=80); G.put('starter_diesel', [cut(load('386800'), 0, 1.9, .01, .35)], 'engine', -20, min=3, max=80)
    G.put('starter_bus', [cut(load('379381'), .3, 3.3, .02, .5)], 'engine', -18, min=4, max=100); G.put('starter_moto', [cut(load('119774'), .45, 2.3, .02, .4)], 'engine', -20, min=3, max=80)
    G.put('starter_fail', [loopify(level_ride(load('32416', .8, 9.4), 1.), .4)], 'engine', -23, loop=True, min=3, max=60); G.put('engine_off', [cut(load('425158'), 9.9, 11.3, .15, .3), cut(load('405322'), 10.6, 12.3, .15, .3)], 'engine', -26, min=3, max=60)
    a = trim(hp(load('379368'), 200)); G.put('air_brake', [a, trim(denoise(hp(load('263116', 2.0, 3.4), 250), 14), -34, .01, .1, .2)], 'engine', -21, min=4, max=90)
    pn = [trim(denoise(hp(load('341198', .6, 2.3), 120), 12), -34, .01, .2, .3)]; G.put('busdoor_open', [mix(pn[0], np.pad(a * .6, (sec(.05), 0)), cut(load('379916'), 2.2, 3.0) * .0)], 'door', -20, min=3, max=60); G.put('busdoor_close', [mix(rev_env(pn[0]), np.pad(trim(load('335092'), -30) * .5, (sec(.85), 0)))], 'door', -20, min=3, max=60)
    w = load('181071'); G.put('heli_near', loopify(level_ride(w[sec(1):sec(19)], 2., .7), 1.), 'engine', -15, loop=True, min=15, max=900, kbps=80)
    s = load('105059'); G.put('skate_roll', loopify(level_ride(s[sec(.05):sec(1.5)], .3), .25), 'vehicle', -24, loop=True, min=2, max=45); G.put('skate_pop', [cut(load('105075'), .32, 1.0, .005, .15), cut(load('105055'), .35, .68, .005, .08)], 'vehicle', -21, min=2, max=45)


def mix(*xs):
    n = max(map(len, xs)); return sum(np.pad(x, (0, n - len(x))) for x in xs)


def rev_env(x): return x * np.interp(np.arange(len(x)), [0, len(x) * .3, len(x) * .75, len(x)], [.35, .6, 1, .1])


def guns():
    rng = np.random.default_rng(31); src = {k: load(i) for k, i in dict(p1='427592', p2='427598', far1='431825', far2='431822').items()}
    def dry(x, L, f=1., hpf=45, body=.6, crack=.5, f0=140):                        # the real transient, tail removed, reinforced with a muzzle crack and chest thump
        x = trim(x, -30, .002, .0); m = sec(L); x = np.interp(np.arange(int(len(x) / f)) * f, np.arange(len(x)), x); y = pad_to(x, m) / np.abs(x).max() * np.exp(-np.maximum(0, np.arange(m) / SR - .018) / (L * .20)); t = np.arange(m) / SR
        y = y + crack * hp(rng.standard_normal(m), 2200) * np.exp(-t / .0035) + body * sine(expseg([(0, f0), (ms(60), f0 * .38), (m, f0 * .33)], m), m) * np.exp(-t / .040); return fade(tanh_sat(hp(y, hpf) * .85, 2.2), .0003, L * .3)
    def shot(i, a, b):                                                              # one real shot with its own decay, from its first sample on: the AudioSet tagger only believes a gunshot whose natural decay is left alone
        x = hp(load(i)[sec(a):sec(b)], 40, 2); e = np.abs(x); k = int(np.argmax(e > .12 * e.max())); x = x[max(0, k - ms(1)):].copy(); x[:ms(.7)] *= np.linspace(0, 1, ms(.7)); return pad_to(x / np.abs(x).max(), sec(1.6))
    def close(x, L, f=1., low=4., drive=1.2):
        m = sec(L); t = np.arange(m) / SR; x = np.interp(np.arange(int(len(x) / f) - 1) * f, np.arange(len(x)), x); y = pad_to(eq(x, ('ls', 140, .7, low)), m) * np.exp(-np.maximum(0, t - .07) / (L * .4)); return fade(tanh_sat(y / np.abs(y).max() * .9, drive), .0002, L * .3)
    P = [shot('427592', .05, 1.66), shot('49512', .03, 1.4), shot('49512', 1.5, 2.95), shot('49512', 3.05, 4.4)]; H = [shot('164646', .04, .45), shot('164667', .04, .5), shot('159706', .15, 1.12)]
    ps = [close(x, .36) for x in P]; G.put('gun_pistol', ps, 'gun', -8, min=6, max=420, kbps=96)
    sh = [close(x, .5, .95, 6., 1.5) for x in H]; G.put('gun_shotgun', sh, 'gun', -5, min=8, max=520, kbps=96)
    sm = [dry(src[k], .17, f, 60, .45, .6, 165) for k, f in (('p2', 1.16), ('p1', 1.2), ('p2', 1.22), ('p1', 1.13), ('p2', 1.1))]; bolt = hp(load('325157'), 1300); bolt = [(lambda q: q / np.abs(q).max())(fade(bolt[sec(t):sec(t + .064)].copy(), .001, .02)) for t in (2.36, 2.43, 2.50, 2.57, 2.81)]; [add_at(x, b, ms(9), .17) for x, b in zip(sm, bolt)]; G.put('gun_smg', sm, 'gun', -10, min=6, max=420, kbps=96, note='one round; fire at 780-900 rpm cycling the variants')
    def tail(x, out, k):                                                            # what follows the shot: its own recorded decay, and the street (diffuse facade returns) or the room around it
        n = sec(2.4 if out else .9); d = np.arange(n) / SR; y = pad_to(x, n) * np.clip((d - .03) / .08, 0, 1); w = reverb(stereo(pad_to(x, n)), make_ir('street' if out else 'room', 3 + k), 1.).mean(1)[:n]
        if not out: return fade(hp(y * .8 * np.exp(-d / .25) + w * np.clip((d - .005) / .03, 0, 1), 70), .001, .4)
        w = lp(w, 4200, 1) * np.clip((d - .02) / .12, 0, 1); r = np.random.default_rng(k + 5); o = w.copy()
        for q in range(7): dl = sec(r.uniform(.10, .75)); o[dl:] += lp(w, 3000 - 300 * q, 1)[:n - dl] * r.uniform(.12, .3) * np.exp(-dl / SR / .5)
        return fade(y + o, .002, .9)
    for nm, base, l in (('pistol', P[:2], -17), ('shotgun', H[:2], -13), ('smg', [pad_to(z, sec(1.6)) for z in sm[:2]], -19)):
        G.put(f'gun_{nm}_tail_out', [tail(x, True, k) for k, x in enumerate(base)], 'gun', l, min=10, max=900, kbps=80, note='layer under the dry shot outdoors'); G.put(f'gun_{nm}_tail_in', [tail(x, False, k) for k, x in enumerate(base)], 'gun', l + 3, min=6, max=160, note='layer under the dry shot indoors')
    G.put('gun_far', [trim(denoise(src['far1'], 16), -36, .01, .3, .4), trim(denoise(src['far2'], 16), -36, .01, .3, .4), fade(lp(np.pad(ps[0], (0, sec(1.)))[:sec(1.2)], 900) + .8 * lp(reverb(stereo(np.pad(ps[0], (0, sec(1.)))), make_ir('street', 9), 1.).mean(1)[:sec(1.2)], 1200), .002, .6)], 'gun', -22, min=60, max=1200, note='distant shots')
    cs = denoise(hp(load('337233'), 700), 18); G.put('casing', events(cs, 14, .5, 10, -26, .9)[:6], 'gun', -33, min=1, max=12)
    ric = []
    for k in range(5):
        L = rng.uniform(.5, .95); n = sec(L); t = np.arange(n) / SR; f = rng.uniform(2300, 4200) * (rng.uniform(.38, .55) + .62 * np.exp(-t / (L * .42))) * (1 + .018 * np.sin(2 * np.pi * rng.uniform(38, 62) * t)); y = (sine(f, n) + .35 * sine(f * 2.01, n) + .25 * bp(rng.standard_normal(n), 2000, 8000) ) * np.minimum(1, t / .012) * np.exp(-t / (L * .32)); add_at(y, hp(rng.standard_normal(ms(9)), 1500) * np.exp(-np.arange(ms(9)) / 70.), 0, 1.6); y = np.pad(y, (0, sec(.35))); y = y + .35 * reverb(stereo(y), make_ir('street', 4), 1.).mean(1)[:len(y)]; ric.append(fade(y, .0003, .3))
    G.put('ricochet', ric, 'gun', -21, min=3, max=90)
    G.put('bullet_hit_concrete', [mix(trim(hp(load('369123', 0, .3), 200)) * .8, grains(sec(.35), 260, lambda: np.exp(-np.arange(200) / rng.uniform(20, 70)) * rng.standard_normal(200) * rng.uniform(.05, .5), rng, np.exp(-np.linspace(0, 5, 40)))) for _ in range(4)], 'gun', -21, min=2, max=60)
    hm = [trim(load(k)) for k in ('386213', '386214', '386215')] + events(hp(load('340493'), 60), 3, .3, 10, -24, .5); BH = []                      # bullet on sheet metal: hard click, dense short-lived plate modes, a little of a real panel, falling scrap
    for k in range(5):
        n = sec(.42); m = 26; f = np.sort(rng.uniform(520, 9000, m)); y = modes(n, f, rng.uniform(.2, 1, m) * (f / 900) ** -.35, rng.uniform(.018, .13, m) * (f / 1500) ** -.3, attack=.0002); y = y / np.abs(y).max(); c = hp(rng.standard_normal(n), 1800, 1) * np.exp(-np.arange(n) / rng.uniform(60, 130)); y = y * .75 + c * .8; w = lead(hm[k % len(hm)]); add_at(y, hp(w / np.abs(w).max(), 250, 1)[:n], 0, .55); BH.append(fade(tanh_sat(y, 1.6), .0002, .1))
    G.put('bullet_hit_metal', BH, 'gun', -21, min=2, max=60)


def boom():
    rng = np.random.default_rng(41); b1, b2, b3 = load('182431'), load('388329'), load('401609'); nrm = lambda x: x / np.abs(x).max(); peb = nrm(denoise(hp(load('391882', 2, 6), 120), 10)); near = []
    for k in range(3):
        n = sec(4.2); t = np.arange(n) / SR; y = np.zeros(n); add_at(y, nrm([b1, b2, b3][k]), 0, .9); add_at(y, nrm([b2, b3, b1][k]), ms(14), .5); y += 1.1 * sine(expseg([(0, 95), (sec(.18), 34), (n, 24)], n), n) * np.exp(-t / .38) + .9 * lp(rng.standard_normal(n), 130) * np.exp(-t / .5) * 2.2 + .5 * bp(rng.standard_normal(n), 200, 2400, 1) * np.exp(-t / .22) + .25 * hp(rng.standard_normal(n), 3000) * np.exp(-t / .012)
        g = grains(n, 60, lambda: rs_(peb, rng), rng, np.interp(np.linspace(0, 1, 60), [0, .1, .25, .6, 1], [0, .3, 1, .4, 0])); y = tanh_sat(y * .5, 3.) + .28 * g / (np.abs(g).max() + 1e-9); z = stereo(y); z = z + .5 * reverb(hp(z, 60), make_ir('street', 6 + k), 1.)[:n]; near.append(fade(z.mean(1), .0005, 1.2))
    G.put('explosion_near', near, 'explosion', -3, min=15, max=900, kbps=96, peak=-1)
    far = []                                                                        # kilometres away: real distant blasts (air has eaten the treble), one layer of our own body underneath
    for k, (i, a, b) in enumerate((('366090', .0, 8.6), ('178264', .1, 3.3), ('430977', 0, 5.3))):
        x = lp(hp(load(i, a, b), 28, 2), 2600, 1); n = len(x) + sec(1.5); y = np.zeros(n); y[:len(x)] = nrm(x) * np.interp(np.arange(len(x)), [0, len(x) * .7, len(x)], [1, 1, 0]); w = reverb(stereo(y), make_ir('street', 9 + k), 1.).mean(1)[:n]; m = min(n, len(near[k])); y += .35 * w / (np.abs(w).max() + 1e-9); y[:m] += .25 * nrm(lp(near[k][:m], 240, 2)); far.append(fade(y, .004, 1.6))
    G.put('explosion_far', far, 'explosion', -20, min=150, max=4000, kbps=64, note='kilometres away, the air has eaten the treble; delay it by distance / 343')
    st = [trim(denoise(hp(load('391882'), 100), 12)[a:a + sec(.33)], -30) for a in range(sec(.3), sec(9.), sec(.41))]; st = [s / np.abs(s).max() for s in st]
    def debris(L, rate, lo, big):
        n = sec(L); e = np.interp(np.linspace(0, 1, 50), [0, .08, .3, 1], [.6, 1, .5, 0]); y = grains(n, rate, lambda: np.interp(np.arange(int(4000 / 1)) * (f := rng.uniform(.45, 1.5)), np.arange(len(s := st[rng.integers(len(st))])), s, right=0) * rng.uniform(.08, .7), rng, e)
        for _ in range(big): t0 = rng.uniform(0, L * .55); m = sec(.3); add_at(y, sine(expseg([(0, rng.uniform(90, 150)), (m, 45)], m), m) * np.exp(-np.arange(m) / sec(.05)), sec(t0), rng.uniform(.3, .7)); add_at(y, st[rng.integers(len(st))], sec(t0), 1.)
        return fade(y + lo * bp(rng.standard_normal(n), 120, 1600, 1) * np.interp(np.arange(n), np.linspace(0, n, 50), e) * .25, .003, .5)
    G.put('debris_fall', [debris(2.4, 45, .3, 3), debris(2.8, 60, .3, 4), debris(2.0, 38, .3, 2)], 'explosion', -20, min=4, max=120); G.put('concrete_crumble', [debris(3.4, 120, 1.2, 9), debris(3.0, 110, 1.3, 8)], 'explosion', -15, min=6, max=220, kbps=80); G.put('stone_hit', [trim(fade(debris(.6, 8, .1, 1), .002, .2), -36) for _ in range(4)], 'impact', -20, min=2, max=50)
    u = lambda x: x / x.std(); f, g = u(hp(load('265034'), 45)), u(hp(load('400407'), 70)); L = sec(9.); m = f[:L] + .5 * g[sec(.5):sec(.5) + L]; m2 = np.roll(f[:L], sec(4.1)) + .5 * g[sec(1.7):sec(1.7) + L]
    G.put('fire_loop', loopify(level_ride(np.stack([m + .35 * m2, m2 + .35 * m], 1), 3., .6), .9), 'fire', -22, loop=True, min=3, max=90, kbps=96, bed=False)
    b = np.interp(np.arange(int(len(f) / .7) - 2) * .7, np.arange(len(f)), f); b = u(b)[:sec(10.5)]; n = len(b); ro = u(lp(rng.standard_normal(n), 260, 2)) * (1 + .35 * np.clip(smooth_noise(n, 3, rng), -2, 2)); G.put('fire_big_loop', loopify(level_ride(b + .7 * ro + .5 * np.tile(f, 2)[:n], 2., .7)[:sec(9.5)], .9), 'fire', -16, loop=True, min=5, max=160, kbps=80)
    G.put('fire_ignite', [fade(load('166550', 13.0, 14.4) * np.interp(np.arange(sec(1.4)), [0, sec(.08), sec(1.4)], [0, 1, .2]), .01, .5)], 'fire', -18, min=3, max=80)


def rs_(x, rng): a = rng.integers(0, len(x) - 6000); f = rng.uniform(.6, 1.4); y = np.interp(np.arange(3600) * f, np.arange(6000), x[a:a + 6000]); return y * np.exp(-np.arange(3600) / rng.uniform(300, 1200)) * rng.uniform(.1, .8)


def water():
    n1 = lambda i, a=0, b=None: trim(denoise(hp(load(i, a, b), 60), 14), -46, .005, .2, .3)
    G.put('splash_small', [n1('398038'), n1('398039'), n1('398032'), n1('406669', 1.0, 2.6)], 'water', -22, min=2, max=50); G.put('splash_big', [n1('320330', 2.2, 5.9), n1('320330', 6.3, 10.0), n1('417752', 0, 3.2), n1('9508')], 'water', -14, min=4, max=140, kbps=80)
    G.put('swim_stroke', [n1(i) for i in ('316579', '316580', '316585', '316589', '316586')], 'water', -24, min=2, max=40)
    rng = np.random.default_rng(3); u = loopify(lp(level_ride(hp(load('189229', .4, 6.9), 40), 1.), 420, 2), 1.); L = len(u); u = u / u.std() * .1; b = np.zeros(L)                          # underwater: dull rumble plus bubbles (each a rising damped sine)
    for _ in range(46): f = rng.uniform(280, 1300); m = sec(rng.uniform(.03, .11)); t = np.arange(m) / SR; z = np.sin(2 * np.pi * (f * t + f * 1.6 * t * t)) * np.exp(-t * f * .045) * np.sin(np.pi / 2 * np.minimum(1, t / .009)) ** 2; a = int(rng.integers(0, L)); b[(a + np.arange(m)) % L] += z * rng.uniform(.02, .10)
    G.put('underwater_loop', u + b, 'water', -24, loop=True, min=1, max=10)
    f = level_ride(hp(load('387955') if False else load('394792', 1, 25), 90), 2.); G.put('fountain_loop', loopify(f[:sec(12)], .8), 'water', -26, loop=True, min=3, max=60)


def doors():
    dn = lambda i, a=0, b=None, r=14: trim(denoise(hp(load(i, a, b), 45), r), -42, .008, .12, .12)
    G.put('door_creak', [cut(denoise(hp(load('389695'), 80), 12), 3.3, 5.6, .05, .2), cut(denoise(hp(load('233292'), 120), 14), 2.4, 5.2, .1, .3)], 'door', -29, min=1.5, max=20); G.put('door_heavy', [trim(load('406197'), -44, .01, .2, .4)], 'door', -17, min=3, max=60); G.put('door_sliding_open', [rec('191950', .45, 2.75, 60, 10, .01, .15)], 'door', -26, min=2, max=30); G.put('door_sliding_close', [rec('191950', 4.2, 6.64, 60, 10, .05, .12)], 'door', -24, min=2, max=30)
    s = load('378865'); bell = lambda f, g, L=1.6: modes(sec(L), f * np.array([1, 2.76, 5.4, 8.93]), np.array([1, .55, .28, .12]) * g, np.array([1.5, .9, .5, .3]), attack=.0006); y = np.zeros(sec(2.4)); add_at(y, hp(load('413272', .45, 1.2), 80), 0, 1.2)
    for t, f, g in ((.18, 2290, .30), (.25, 2610, .24), (.40, 2290, .18), (.58, 2610, .12), (.83, 2290, .07)): add_at(y, bell(f, g), sec(t))
    z = np.zeros(sec(2.0)); add_at(z, dn('426734'), sec(.1), 1.); [add_at(z, bell(f, g, 1.2), sec(t)) for t, f, g in ((.12, 2610, .16), (.2, 2290, .12), (.37, 2610, .06))]
    G.put('door_auto_open', [cut(hp(load('378866'), 60), .8, 3.0, .05, .3)], 'door', -27, min=2, max=30, note='automatic glass doors'); G.put('door_auto_close', [cut(hp(load('378866'), 60), 3.3, 6.0, .05, .3)], 'door', -27, min=2, max=30)
    r = hp(load('414820'), 50); G.put('door_roller_up', [cut(r, .8, 6.2, .05, .4)], 'door', -18, min=4, max=90); r = load('403546'); a = denoise(hp(r, 50), 10); sl = trim(hp(load('153362'), 45), -40); up = hp(load('414820'), 50); down = np.pad(np.interp(np.arange(0, sec(2.9), 1.12), np.arange(sec(2.9)), cut(up, 2.4, 5.3, .15, .25)) * .8, (0, sec(1.6))); add_at(down, sl / np.abs(sl).max() * np.abs(down).max(), sec(2.42), 1.1); add_at(down, np.interp(np.arange(0, len(sl) - 1, .8), np.arange(len(sl)), sl) / np.abs(sl).max() * np.abs(down).max(), sec(2.60), .32); G.put('door_roller_down', [mix(cut(a, 3.0, 5.7, .05, .3)), fade(trim(down), .01, .2)], 'door', -17, min=4, max=90, note='steel shutter pulled down')
    G.put('drawer_receipt', [cut(hp(load('202531'), 100), 0, 2.25, .01, .15)], 'ui_world', -25, min=1.5, max=18); G.put('till', [cut(load('351304'), .55, 3.3, .005, .3)], 'ui_world', -24, min=1.5, max=20)
    G.put('coins', [trim(hp(load(i), 250), -46, .003, .12, .15) for i in ('400115', '400116', '400113', '391150', '235480')], 'ui_world', -27, min=1, max=14); G.put('coin_drop', [trim(hp(load(i), 200), -46, .003, .1, .12) for i in ('423337', '423334', '423331', '423339', '423333')], 'ui_world', -29, min=1, max=14); G.put('coin_insert', [cut(denoise(hp(load('232562'), 250), 16), .5, 2.3, .02, .2)], 'ui_world', -28, min=1, max=12)
    G.put('camera_shutter', [trim(hp(load('404846'), 150), -40), trim(hp(load('403069'), 120), -40), trim(hp(load('398412'), 150), -40)], 'ui_world', -25, min=1, max=14); G.put('camera_burst', [trim(hp(load('404843'), 150), -36, .01, .1, .1)], 'ui_world', -25, min=1, max=14); w = denoise(hp(load('410559' ), 1500), 20) if '410559' in fsd.index() else None
    if w is not None: G.put('camera_flash_charge', [cut(w, 0, min(3., len(w) / SR - .1), .05, .4)], 'ui_world', -36, min=.7, max=6)
    x = hp(load('390334'), 150); G.put('spray_shake', [cut(x, .9, 2.6, .01, .1), cut(x, 7.7, 9.6, .01, .1)], 'ui_world', -26, min=1.5, max=20); sp = hp(load('164685', .12, .5), 500); rng = np.random.default_rng(2); n = sec(2.); L = shaped_noise(n, [300, 1500, 5000, 9000, 14000, 20000], [-30, -14, -2, 0, -4, -22], rng) if True else 0; L = circ_noise(n, [300, 1500, 5000, 9000, 14000, 20000], [-30, -14, -2, 0, -4, -22], rng) * (1 + .10 * circ_ctl(n, 9, rng)); G.put('spray_loop', L, 'ui_world', -29, loop=True, min=1, max=16)
    G.put('spray_start', [trim(hp(load('164685'), 400), -36, .005, .05, .1)], 'ui_world', -28, min=1, max=16)
    c = [trim(hp(load(i), 350), -44, .003, .1, .12) for i in ('406427', '406428', '406431', '406432', '406436', '406438', '406441', '406445')]; G.put('cutlery', c, 'foley', -31, min=1, max=14); G.put('dishes', events(denoise(hp(load('378306'), 200), 12), 10, .25, 9, -22, .7)[:4], 'foley', -29, min=1.5, max=16)
    G.put('typing_loop', loopify(level_ride(denoise(hp(load('223101', 1, 21), 120), 10), 2.), .5), 'foley', -36, loop=True, min=1, max=10); G.put('blender', [cut(hp(load('344652'), 90), .3, 7.9, .03, .3)], 'foley', -21, min=2, max=30, note='juice stand')
    G.put('ball_bounce', events(denoise(hp(load('88499'), 50), 14), 12, .35, 9, -22, .4)[:4], 'foley', -26, min=2, max=45); G.put('bottle_clink', [trim(hp(load('406430'), 400), -44)] + [trim(hp(load('11581'), 300), -40)], 'foley', -31, min=1, max=12)
    G.put('jackhammer_loop', loopify(level_ride(load('42097', 1.5, 7.2), .8), .4), 'machine', -15, loop=True, min=5, max=200, kbps=80); G.put('grinder', [cut(load('386097'), .1, 1.0, .02, .2), cut(load('386080'), .2, 9.0, .05, 1.5)], 'machine', -18, min=4, max=140); G.put('hammering', [trim(denoise(hp(load('180137', a, a + 1.9), 60), 8), -40) for a in (1.0, 4.2, 7.6)], 'machine', -20, min=4, max=130); G.put('hand_saw', [cut(denoise(hp(load('402557'), 100), 10), 2.0, 6.5, .1, .3)], 'machine', -26, min=2, max=45)


ALL = dict(feet=feet, animals=animals, birds=birds, glass=glass, impacts=impacts, crash=crash, vehicles=vehicles, guns=guns, boom=boom, water=water, doors=doors)
if __name__ == '__main__':
    import time; sel = sys.argv[1:] or list(ALL); G.only = sys.argv[1:] or None
    for g in sel: t = time.time(); ALL[g](); print(g, round(time.time() - t, 1), 's', flush=True)
    G.save()
