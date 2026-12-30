"""Ambience beds: seamless stereo loops woven from CC0 recordings, synthesised layers and our own synthetic speech. build_amb.py [sea wind rain birds city people places]"""
import sys, glob
from lib import *
from lib import _CUR
G = Reg('amb'); DB_ = {}


def mst(id):
    """masters already made by the other builders (list of variants), their sources are credited too"""
    if id not in DB_:
        for f in glob.glob(RG + '/*.json'):
            d = json.load(open(f))
            if id in d: DB_[id] = ([sf.read(f"{MA}/{z['name']}.wav")[0] for z in d[id]['files']], d[id].get('src', [])); break
        else: raise KeyError(id)
    _CUR['src'].update(DB_[id][1]); return DB_[id][0]


def weave(srcs, L, seg=(4., 9.), xf=1.4, seed=0, ride=.6, ste=True, k=.30, lv=None):
    """endless texture: random long excerpts of the sources laid around a circle of L seconds with equal-power crossfades, different excerpts left and right"""
    r = np.random.default_rng(seed); n = sec(L); X = []
    for q in srcs: x = q if isinstance(q, np.ndarray) else load(q); x = level_ride(x, 2.5, ride) if ride else x; X.append(x / (np.sqrt(np.mean(x ** 2)) + 1e-9))
    def ring(rr):
        y = np.zeros(n); t = 0; cuts = []; last = None
        while t < L - seg[0] * .7: cuts.append(t); t += rr.uniform(*seg)
        cuts = np.array(cuts) * (1. if len(cuts) < 2 else 1.); N = len(cuts); w = sec(xf)
        for i in range(N):
            a = sec(cuts[i]); b = sec(cuts[(i + 1) % N]) if i + 1 < N else n; need = b - a + w; c = [z for z in range(len(X)) if len(X[z]) > need + 200 and (len(X) < 2 or z != last)] or [int(np.argmax([len(z) for z in X]))]; z = int(rr.choice(c)); last = z; x = X[z]
            if len(x) < need + 10: x = np.concatenate([x, x[::-1], x])[:max(need + 10, len(x))] if len(x) * 3 > need + 10 else np.tile(x, int(need / len(x)) + 2)
            o = int(rr.integers(0, len(x) - need)); g = np.ones(need); f = np.sin(np.linspace(0, np.pi / 2, w)); g[:w] = f; g[-w:] = f[::-1]; idx = (np.arange(need) + a) % n; np.add.at(y, idx, x[o:o + need] * g)
        return y
    if not ste: return ring(r)
    a, b = ring(np.random.default_rng(seed + 1)), ring(np.random.default_rng(seed + 2)); return np.stack([a + k * b, b + k * a], 1) / math.sqrt(1 + k * k)


def flt(x, fn): return circ(fn, x, 2 if len(x) > 20 * SR else 3)


def put(y, x, t, g=1., pan_=0., dist=0., rv=None, wet=.3):
    """place an event on the circular bed; dist 0..1 dulls it and adds reverb"""
    x = mono(x)
    if dist: x = lp(x, 14000 * (1 - dist) ** 2 + 700, 1 if dist < .5 else 2)
    z = dsp.pan(x, pan_)
    if rv is not None: z = np.pad(z, ((0, len(rv)), (0, 0))); z = z * (1 - .75 * dist) + reverb(hp(z, 200, 1), rv, wet * (1 + 2 * dist))[:len(z)]
    idx = (np.arange(len(z)) + sec(t)) % len(y); np.add.at(y, idx, z * g)


def nrm(x, d): return x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * db(d)


def spread_(n, L, r, jit=.7): return [(i + .5 + r.uniform(-jit, jit) / 1.) * L / n % L for i in range(n)]


# ---------------------------------------------------------------- sea
def sea():
    L = 48.; r = np.random.default_rng(1)
    y = nrm(weave([334690, 372020, 276535, 400660], L, (9, 14), 2.5, 11, .15), -20); y += nrm(weave([391974, 164764], L, (9, 14), 2.5, 12, .1), -25.5); y = flt(y, lambda x: eq(hp(x, 45, 2), ('peak', 280, .7, 1.5), ('hs', 9000, .7, -3))); G.put('amb_ocean_near', y, 'ambience', -22, True, 8, 120, 'Costa Verde shore break at the waterline: sand and pebble wash', bed=True)
    y = nrm(weave([392647, 400660, 380646, 376799], L, (9, 15), 3., 13, .35), -20); y += nrm(weave([82270], L, (9, 15), 3., 14, .5), -23); y = flt(y, lambda x: eq(lp(hp(x, 45, 2), 6500, 1), ('hs', 4000, .7, -4))); G.put('amb_ocean_mid', y, 'ambience', -25, True, 20, 260, 'surf from the beach road or lower stairs', bed=True)
    y = nrm(weave([82270, 380646], 40., (8, 14), 3., 15, .8), -20); y = flt(y, lambda x: lp(hp(x, 40, 2), 850, 2) + .08 * lp(x, 3000, 1)); G.put('amb_ocean_far', y, 'ambience', -31, True, 60, 900, 'low roar of the Pacific heard from the cliff top', bed=True)
    ev = []
    for i, a, b in ((376799, .3, 6.5), (376799, 19., 23.4), (392647, 12.8, 19.), (372020, 15., 21.), (276535, 11.2, 14.4)): x = load(i, a, b); ev.append(fade(x, .5, 1.6))
    G.put('wave_break', ev, 'water', -22, min=8, max=140, note='single breaking wave'); pb = [fade(load(391974, 7.8, 11.4), .5, 1.2), fade(load(164764, .2, 5.2), .15, 2.4), fade(load(333923, 6.2, 9.4), .4, 1.)]; G.put('pebble_drag', pb, 'water', -24, min=6, max=70, note='backwash dragging pebbles')


# ---------------------------------------------------------------- wind
def wind():
    import lib; from build_real import gusts
    L = 40.; n = sec(L); W = [x / (np.std(x) + 1e-9) for x in gusts()]; real = lambda seed, q0, q1: np.stack([lib.weave(W, L, 2, q0, q1, 8, seed + c, .5) for c in (0, 1)], 1)          # short gusts at a bare microphone, a different sequence for each ear
    air = lambda seed, f, g, rate, dep: _air(n, seed, f, g, rate, dep)
    y = nrm(weave([386574, 182919, 192766], L, (4, 8), 2., 21, .5), -26); y += nrm(air(3, [40, 120, 400, 1200, 4000, 12000], [-6, 0, -6, -16, -26, -40], .22, .45), -26); y += nrm(flt(real(61, .55, .8), lambda x: lp(x, 1400, 1)), -24); G.put('amb_wind_light', flt(y, lambda x: hp(x, 50, 2)), 'ambience', -32, True, 10, 200, 'sea breeze on the malecon', bed=True)
    y = nrm(weave([393004, 182919, 423964], L, (4, 8), 2., 22, .3), -21); y += nrm(air(5, [40, 100, 350, 1000, 3000, 12000], [-3, 0, -4, -12, -20, -36], .3, .6), -27); y += nrm(real(65, .7, 1.), -18); G.put('amb_wind_strong', flt(y, lambda x: hp(x, 45, 2)), 'ambience', -24, True, 10, 250, 'gusts at the cliff edge and on roofs', bed=True)
    r = np.random.default_rng(6); y = nrm(air(7, [200, 900, 2200, 4500, 8000, 14000], [-26, -10, -2, 0, -3, -14], .35, .8), -24); cl = np.zeros((n, 2)); gu = np.exp(1.1 * _gust(n, 7, .35)[::4800]); gt = np.arange(len(gu)) * .1
    for t in r.uniform(0, L, 2600): m = int(r.uniform(60, 420)); a = np.interp(t, gt, gu) * r.uniform(.05, .5); idx = (np.arange(m) + sec(t)) % n; p = r.uniform(.1, .9); z = r.standard_normal(m) * np.exp(-np.arange(m) / (m / 4)); cl[idx, 0] += z * a * (1 - p); cl[idx, 1] += z * a * p
    y = y + nrm(flt(cl, lambda x: hp(x, 1800, 1)), -29); G.put('amb_leaves', y, 'ambience', -34, True, 5, 40, 'wind in ficus and palm leaves', bed=True)


def _gust(n, seed, rate): r = np.random.default_rng(seed); return .8 * circ_ctl(n, rate, r) + .35 * circ_ctl(n, rate * 4, r)
def _air(n, seed, f, g, rate, dep): e = np.exp(dep * _gust(n, seed, rate)); return np.stack([circ_noise(n, f, g, np.random.default_rng(seed + c)) * np.roll(e, c * 4000) for c in (1, 2)], 1)


# ---------------------------------------------------------------- garua and rain
def rain():
    L = 40.; n = sec(L); r = np.random.default_rng(31)
    def drops(rate, lo, hi, a0, a1, seed, tone=.7):
        q = np.random.default_rng(seed); y = np.zeros((n, 2))
        for t in q.uniform(0, L, int(rate * L)): f = q.uniform(lo, hi); m = ms(q.uniform(6, 26)); u = np.arange(m) / SR; x = np.sin(2 * np.pi * f * (1 + .25 * u / u[-1]) * u) * np.exp(-u / (m / SR / 5)) * tone + q.standard_normal(m) * np.exp(-u / .0009) * .5; a = q.uniform(a0, a1) * (1200 / f) ** .4; p = q.uniform(0, 1); i = (np.arange(m) + sec(t)) % n; y[i, 0] += x * a * math.sqrt(1 - p); y[i, 1] += x * a * math.sqrt(p)
        return y
    y = nrm(_air(n, 32, [200, 1500, 4000, 8000, 13000, 20000], [-30, -14, -4, 0, -3, -14], .12, .12), -26); y += nrm(drops(6, 900, 4200, .05, .4, 33), -36); y += nrm(weave([137022, 192439], L, (4, 7), 1.5, 34, .6), -31); G.put('amb_garua', flt(y, lambda x: hp(x, 160, 2)), 'ambience', -37, True, 6, 60, 'fine sea drizzle: almost only air, a few drips', bed=True)
    y = nrm(weave([50057, 270918, 134956, 395937], L, (5, 9), 1.8, 35, .5), -20); y += nrm(drops(90, 700, 3800, .05, .5, 36), -27); G.put('amb_rain', flt(y, lambda x: hp(x, 70, 2)), 'ambience', -26, True, 8, 90, 'rare real rain', bed=True)
    y = nrm(weave([79873, 398742, 398741], 30., (4, 6), 1.2, 37, .4), -22); G.put('amb_gutter', flt(y, lambda x: hp(x, 120, 2)), 'ambience', -32, True, 2, 20, 'water dripping from a cornice into a drain', bed=True)
    dr = [];
    for k in range(6): q = np.random.default_rng(300 + k); m = ms(180); u = np.arange(m) / SR; f = q.uniform(700, 1700); x = np.sin(2 * np.pi * f * np.cumsum(1 + .35 * (1 - np.exp(-u / .01))) / SR) * np.exp(-u / .018) + .3 * q.standard_normal(m) * np.exp(-u / .0012); dr.append(room(fade(x, .0003, .03), 'stairs', .22, tail=.8))


# ---------------------------------------------------------------- birds
def birds():
    L = 60.; n = sec(L); rv = make_ir('street', 2)
    def chorus(plan, seed):
        r = np.random.default_rng(seed); y = np.zeros((n, 2))
        for id, cnt, g0, d0, d1 in plan:
            V = mst(id); p0 = r.uniform(-1, 1, 5); D = r.uniform(d0, d1, 5)
            for t in spread_(cnt, L, r, .9): w = int(r.integers(5)); d = D[w]; put(y, V[int(r.integers(len(V)))] * r.uniform(.6, 1.), t, db(g0 - 16 * d), p0[w], d, rv, .2)
        return y
    y = chorus([('bird_sparrow', 46, -7, .05, .6), ('bird_tanager', 26, -8, .1, .7), ('bird_mockingbird', 9, -6, .15, .6), ('dove_cuculi', 11, -5, .1, .6), ('bird_parakeet', 3, -9, .3, .7)], 41); rec = weave([369546, 334520, 431748], L, (5, 9), 2., 42, .5); rec = flt(rec, lambda x: hp(x, 1400, 3)); y = nrm(y, -24) + nrm(rec, -31); G.put('amb_dawn_chorus', y, 'ambience', -31, True, 10, 120, 'parks between 5:15 and 6:45: rufous-collared sparrow and tanager type songs, cuculi doves, mockingbird', bed=True)
    y = chorus([('bird_sparrow', 14, -7, .1, .7), ('bird_tanager', 9, -8, .2, .7), ('bird_mockingbird', 3, -6, .2, .6), ('dove_cuculi', 5, -5, .2, .6), ('bird_parakeet', 1, -8, .4, .7), ('pigeon_flock', 1, -12, .3, .5)], 43); y = nrm(y, -26) + nrm(rec, -38); G.put('amb_birds_day', y, 'ambience', -35, True, 10, 120, 'sparse daytime birds', bed=True)
    y = chorus([('gull_call', 17, -6, .15, .8), ('gull_flock', 2, -9, .4, .7)], 44); G.put('amb_gulls', nrm(y, -24), 'ambience', -32, True, 15, 200, 'gulls working along the pier', bed=True)
    y = np.zeros((sec(40.), 2)); r = np.random.default_rng(45); hum = nrm(_air(sec(40.), 46, [40, 90, 200, 600, 3000], [-4, 0, -8, -24, -50], .1, .1), -40)                                  # night insects are rare in winter Lima: a handful of faint crickets
    for w in range(3):
        f = r.uniform(3900, 4700); p = r.uniform(-1, 1); per_ = r.uniform(1.1, 1.9); t = r.uniform(0, 1)
        while t < 40: q = np.concatenate([np.concatenate([np.sin(2 * np.pi * f * np.arange(ms(22)) / SR) * np.hanning(ms(22)), np.zeros(ms(18))]) for _ in range(int(r.integers(3, 6)))]); put(y, q, t, .05 * r.uniform(.6, 1), p, .45, rv, .15); t += per_ * r.uniform(.9, 1.25)
    G.put('amb_night_quiet', y + hum, 'ambience', -42, True, 10, 80, 'residential street at 3 a.m.', bed=True)
    # Only oscillators and filtered noise here. Reg._src otherwise inherits the earlier bird banks.
    G.d['amb_night_quiet']['src'] = []


# ---------------------------------------------------------------- city
def city():
    L = 60.; n = sec(L); r = np.random.default_rng(51); rv = make_ir('street', 3)
    PS = [(3180, 3., 12.), (3183, 9., 15.), (3183, 16., 23.), (3186, 5., 13.), (237337, 4., 13.), (237338, 6., 15.), (237339, 4., 13.), (233465, 1., 8.), (233470, 4., 14.), (411841, 1.5, 9.5)]; pas = []
    for i, a, b in PS: x = load(i, a, b); pas.append(fade(x / (np.abs(x).max() + 1e-9), 1.6, 2.2))
    def traffic(L_, cnt, seed, d0, d1, g=0.):
        q = np.random.default_rng(seed); y = np.zeros((sec(L_), 2))
        for t in spread_(cnt, L_, q, .9):
            x = pas[int(q.integers(len(pas)))] ; x = np.interp(np.arange(0, len(x) - 1, q.uniform(.88, 1.14)), np.arange(len(x)), x); d = q.uniform(d0, d1); x = lp(x, 9000 * (1 - d) ** 1.6 + 500, 1); u = np.linspace(0, 1, len(x)); s = q.choice([-1, 1]); a = np.clip(.5 + s * .45 * np.tanh((u - .5) * 5), 0, 1); z = np.stack([x * np.sqrt(1 - a), x * np.sqrt(a)], 1); idx = (np.arange(len(z)) + sec(t)) % sec(L_); np.add.at(y, idx, z * db(g - 14 * d))
        return y
    H = [mst('horn_' + k) for k in ('sedan', 'taxi', 'city', 'combi', 'moto', 'bus')]
    def horns(y, cnt, seed, g, dmin=.55):
        q = np.random.default_rng(seed)
        for t in spread_(cnt, len(y) / SR, q, .9): V = H[int(q.choice(6, p=[.25, .27, .15, .15, .13, .05]))]; put(y, V[int(q.integers(len(V)))], t, db(g - 6 * q.random()), q.uniform(-.9, .9), q.uniform(dmin, .92), rv, .35)
    y = nrm(weave([212187, 263523, 212146, 162443], L, (8, 14), 3., 52, .7), -25); y += nrm(traffic(L, 22, 53, .1, .8), -24); horns(y, 13, 54, -17); [put(y, mst('dog_bark_mid')[int(r.integers(5))], t, db(-26), r.uniform(-1, 1), .8, rv, .4) for t in (14., 41.)]; G.put('amb_city_day', flt(y, lambda x: hp(x, 45, 2)), 'ambience', -28, True, 15, 200, 'daytime street canyon: near and far cars, impatient horns', bed=True)
    y = nrm(weave([319184, 425077, 325246], L, (8, 14), 3., 55, .9), -28); y = flt(y, lambda x: lp(x, 1400, 1)); y += nrm(traffic(L, 6, 56, .4, .9), -29); horns(y, 3, 57, -26, .8); [put(y, mst('dog_bark_big')[0], t, db(-27), .6, .85, rv, .5) for t in (22., 22.7, 24.)]; put(y, mst('car_alarm_loop')[0][:sec(5)], 44., db(-38), -.7, .9, rv, .6); G.put('amb_city_night', flt(y, lambda x: hp(x, 40, 2)), 'ambience', -35, True, 15, 250, 'night city: distant arteries, one car now and then, a dog, a forgotten alarm', bed=True)
    y = nrm(weave([425077, 212146, 82270], 40., (8, 13), 3., 58, .9), -24); y = flt(y, lambda x: lp(hp(x, 40, 2), 700, 2)); G.put('amb_traffic_far', y, 'ambience', -34, True, 40, 800, 'traffic roar of the Costa Verde or an avenue two blocks away', bed=True)
    y = traffic(40., 26, 59, .0, .45); y = nrm(y, -21) + nrm(weave([212187, 387991], 40., (7, 11), 3., 60, .8), -25); horns(y, 5, 61, -15, .3); G.put('amb_traffic_near', flt(y, lambda x: hp(x, 45, 2)), 'ambience', -24, True, 8, 120, 'beside a busy avenue', bed=True)
    y = np.zeros((sec(40.), 2)); q = np.random.default_rng(62)
    for t in spread_(17, 40., q, .8): i, a, b = [(387991, 9., 17.), (387991, 15., 22.), (3183, 16., 23.), (237339, 4., 13.), (233470, 4., 14.)][int(q.integers(5))]; x = load(i, a, b); x = fade(x / np.abs(x).max(), 1., 1.5); x = np.interp(np.arange(0, len(x) - 1, q.uniform(1.25, 1.6)), np.arange(len(x)), x); u = np.linspace(0, 1, len(x)); s = q.choice([-1, 1]); a_ = .5 + s * .48 * np.tanh((u - .5) * 8); z = np.stack([x * np.sqrt(1 - a_), x * np.sqrt(a_)], 1); idx = (np.arange(len(z)) + sec(t)) % len(y); np.add.at(y, idx, z * q.uniform(.4, 1.))
    y = nrm(y, -22) + nrm(weave([425077], 40., (8, 13), 3., 63, .9), -28); G.put('amb_expressway', flt(y, lambda x: hp(x, 45, 2)), 'ambience', -22, True, 12, 250, 'fast cars on the Costa Verde highway', bed=True)


# ---------------------------------------------------------------- people: murmur made from our own synthetic voices plus CC0 walla
_V = None
def talk(voices, L, n_talk, seed, rv='room', wet=.35, dist=(.2, .8), pause=(.4, 2.5), ctx=None, gain=(.5, 1.)):
    """n_talk simultaneous speakers, each a random stream of our TTS lines, spread in stereo and distance"""
    global _V
    if _V is None: _V = [l for l in json.load(open(R + '/tools/audio/speech/barks.json'))['lines'] if os.path.exists(f"{R}/assets_src/audio/voice_raw/{l['id']}.wav")]
    r = np.random.default_rng(seed); n = sec(L); y = np.zeros((n, 2)); ir = make_ir(rv, 5); BAD = {'police_radio', 'police_arrest', 'police_chase', 'fear', 'flee', 'driver_angry', 'carjacked', 'shop_robbed', 'vendor_call', 'combi', 'maca_react', 'teo_react', 'near_miss', 'knocked', 'driver_crash'}
    P = [l for l in _V if (l['context'] in ctx if ctx else l['context'] not in BAD) and (not voices or l['voice'] in voices or l['voice'][:2] in voices)]
    if not P: raise SystemExit('no speech available for ' + str(voices))
    vs = sorted({l['voice'] for l in P}); r.shuffle(vs)
    for k in range(n_talk):
        v = vs[k % len(vs)]; Q = [l for l in P if l['voice'] == v]; t = r.uniform(0, 3); p = r.uniform(-1, 1); d = r.uniform(*dist); g = r.uniform(*gain); sp = r.uniform(.95, 1.06)
        while t < L:
            w, sr = sf.read(f"{R}/assets_src/audio/voice_raw/{Q[int(r.integers(len(Q)))]['id']}.wav"); w = w / (np.sqrt(np.mean(w ** 2)) + 1e-9) * .1; w = np.interp(np.arange(0, len(w) - 1, sp), np.arange(len(w)), w); x = np.pad(w[:n], (0, len(ir))); z = dsp.pan(lp(x, 9000 * (1 - d) ** 1.5 + 900, 1), p) * (1 - .8 * d) + reverb(hp(x, 180, 1), ir, wet)[:len(x)] * (.35 + d); idx = (np.arange(len(z)) + sec(t)) % n; np.add.at(y, idx, z * g); t += len(w) / SR + r.uniform(*pause)
    return y


def people():
    L = 40.; r = np.random.default_rng(71)
    y = nrm(talk(None, L, 16, 72, 'street', .25, (.35, .95), (.2, 1.6)), -23); y += nrm(weave([260122, 360702, 128017], L, (5, 9), 2., 73, .8), -30); G.put('amb_crowd', flt(y, lambda x: hp(x, 90, 2)), 'ambience', -28, True, 6, 80, 'open-air murmur of a busy park or crossing', bed=True)
    y = nrm(talk(None, L, 14, 74, 'club', .45, (.3, .95), (.1, 1.2)), -23); y += nrm(weave([424866, 340968, 360702], L, (4, 8), 2., 75, .8), -29); ct, ds = mst('cutlery'), mst('dishes')
    for t in r.uniform(0, L, 46): put(y, ct[int(r.integers(len(ct)))], t, db(r.uniform(-32, -20)), r.uniform(-1, 1), r.uniform(.2, .7), make_ir('club', 5), .3)
    for t in r.uniform(0, L, 7): put(y, ds[int(r.integers(len(ds)))], t, db(r.uniform(-30, -22)), r.uniform(-1, 1), .6, make_ir('club', 5), .4)
    G.put('amb_restaurant', flt(y, lambda x: hp(x, 90, 2)), 'ambience', -28, True, 5, 50, 'full dining room: conversation, cutlery, plates', bed=True)
    y = nrm(talk(None, L, 12, 76, 'hall', .35, (.3, .9), (.2, 1.6)), -23); V = [l['id'] for l in _V if l['context'] == 'vendor_call' or l['voice'] == 'f_mercado']
    for t in spread_(9, L, r, .8): w = sf.read(f"{R}/assets_src/audio/voice_raw/{V[int(r.integers(len(V)))]}.wav")[0]; put(y, w / np.abs(w).max() * .5, t, db(r.uniform(-15, -9)), r.uniform(-1, 1), r.uniform(.3, .8), make_ir('hall', 5), .35)
    y += nrm(weave([399070, 260122], L, (5, 9), 2., 77, .8), -30); G.put('amb_market', flt(y, lambda x: hp(x, 90, 2)), 'ambience', -26, True, 6, 70, 'covered market: stallholders calling over the crowd', bed=True)
    cr = [];
    for i, a, b in ((397434, 1., 9.), (426761, 1.5, 9.5), (189822, .2, 4.5)): cr.append(fade(load(i, a, b), .25, 2.))
    G.put('crowd_cheer', cr, 'crowd', -22, min=10, max=200, note='goal on television / street match'); G.put('applause', [fade(load(397434, 6., 18.), .3, 3.)], 'crowd', -25, min=6, max=80); G.put('crowd_gasp', [fade(load(333412), .05, .4), fade(load(333413), .05, .4), fade(load(403057), .05, .4)], 'crowd', -24, min=5, max=60)


# ---------------------------------------------------------------- rooms
def places():
    L = 40.; r = np.random.default_rng(81); n = sec(L)
    def mains(f0, g, seed, L_=L): m = sec(L_); t = np.arange(m) / SR; q = np.random.default_rng(seed); return sum(a * np.sin(2 * np.pi * round(f0 * k * L_) / L_ * t + q.uniform(0, 6)) for k, a in ((1, 1.), (2, .7), (3, .25), (4, .3), (6, .12), (8, .05))) * db(g)
    def tone(seed, g, c=1200, L_=L): return nrm(_air(sec(L_), seed, [30, 80, 200, 500, c, 4000, 12000], [-3, 0, -5, -11, -17, -30, -44], .15, .08), g)
    def scat(y, id, cnt, g, rv='room', d=(.2, .7), wet=.3, jit=4.):
        V = mst(id) if isinstance(id, str) else id
        for t in spread_(cnt, len(y) / SR, r, .9): put(y, V[int(r.integers(len(V)))], t, db(g + r.uniform(-jit, 0)), r.uniform(-1, 1), r.uniform(*d), make_ir(rv, 5), wet)
    y = nrm(talk({'f_', 'm_', 's_cajera'}, L, 7, 82, 'hall', .3, (.5, .95), (1., 5.)), -31); y += tone(83, -27); y += stereo(mains(60, -40, 84)); scat(y, 'scan_beep', 24, -26, 'hall', (.3, .8)); scat(y, 'coins', 3, -30, 'hall'); scat(y, 'drawer_receipt', 3, -27, 'hall'); G.put('amb_supermarket', y, 'ambience', -34, True, 6, 60, 'refrigeration, tills, few voices', bed=True)
    y = tone(85, -28); y += nrm(weave([364116, 400699, 223101, 326291], L, (4, 8), 1.2, 86, .3), -33); scat(y, 'printer', 1, -30); scat(y, 'phone_ring_npc', 1, -36, 'room', (.6, .8)); y += nrm(talk({'m_oficina', 'f_ejecutiva', 'f_adulta'}, L, 3, 87, 'room', .3, (.6, .9), (3., 9.)), -36); G.put('amb_office', y, 'ambience', -37, True, 5, 40, 'keyboards, air conditioning, a printer, low voices', bed=True)
    y = tone(88, -29); y += nrm(weave([243654], L, (6, 12), 2., 89, .5), -28); scat(y, 'gym_plates', 9, -20, 'club'); scat(y, 'gym_machine', 14, -24, 'club'); y += nrm(np.stack([np.resize(mst('treadmill_loop')[0][ms(100):-ms(100)], n)] * 2, 1) * .5, -31); y += nrm(talk({'f_deporte', 'm_fortachon'}, L, 2, 90, 'club', .3, (.4, .8), (4., 10.)), -33); G.put('amb_gym', y, 'ambience', -30, True, 6, 50, 'treadmills, plates, a trainer', bed=True)
    y = nrm(_air(n, 91, [30, 70, 180, 500, 1500, 5000], [-2, 0, -6, -16, -28, -44], .12, .15), -30); ir = make_ir('church', 5); scat(y, 'foot_tile', 9, -30, 'church', (.5, .8), .8); scat(y, 'wood_creak', 3, -34, 'church', (.5, .8), .8); scat(y, 'cloth', 4, -34, 'church', (.5, .8), .8); G.put('amb_church', y, 'ambience', -42, True, 8, 80, 'large stone nave: air, a distant step, a pew creaking', bed=True)
    y = nrm(talk({'f_uni', 'm_barrio', 'm_oficina'}, L, 5, 92, 'club', .35, (.4, .9), (.8, 4.)), -30); q = np.random.default_rng(93)                                                         # arcade: four imaginary cabinets, tunes generated from chance operations on a pentatonic row
    for cab in range(5):
        wv = ['square', 'tri', 'square', 'saw', 'square'][cab]; root = [57, 62, 64, 55, 69][cab]; st = [.125, .15, .1, .1667, .1364][cab]; p = np.linspace(-.9, .9, 5)[cab]; k = 0; x = np.zeros(n)
        row = [root + v for v in q.choice([0, 3, 5, 7, 10, 12, 15, 17], 16)]; t = q.uniform(0, 1)
        while t < L - .3:
            if q.random() < .82: m = row[k % 16] + (12 if (k // 32) % 2 else 0); u = sec(st * .8); z = osc(np.full(u, 440 * 2 ** ((m - 69) / 12)), wv) * np.exp(-np.arange(u) / (u * .5)); i = sec(t); x[i:i + u] += z[:max(0, min(u, n - i))] * .3
            if q.random() < .03: u = sec(.4); f = np.geomspace(q.uniform(300, 900), q.uniform(900, 3500), u) if q.random() < .6 else np.geomspace(1200, 90, u); z = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-np.arange(u) / (u * .4)); i = sec(t); x[i:i + u] += z[:max(0, min(u, n - i))] * .3
            t += st; k += 1
        x = eq(x, ('hp', 250, .7), ('hs', 5000, .7, -8)); put(y, x, 0., db(-22 - 3 * q.random()), p, .35, make_ir('club', 5), .3)
    scat(y, 'coin_insert', 3, -22, 'club'); y += tone(94, -32); G.put('amb_arcade', y, 'ambience', -28, True, 4, 40, 'arcade: five invented cabinets with aleatoric tunes, players, coins', bed=True)
    y = nrm(weave([68080, 160679, 107274, 337097], L, (6, 11), 2., 95, .4), -25); y = flt(y, lambda x: lp(x, 5000, 1)); scat(y, 'hammering', 6, -14, 'street', (.2, .7), .3); scat(y, 'grinder', 3, -22, 'street', (.4, .8), .3); scat(y, 'hit_metal_ring', 7, -20, 'street', (.3, .8), .35); y += nrm(talk({'m_fortachon', 'm_senor'}, L, 2, 96, 'street', .3, (.4, .8), (4., 10.), {'worker', 'football', 'gossip'}), -30); G.put('amb_construction', flt(y, lambda x: hp(x, 45, 2)), 'ambience', -24, True, 12, 180, 'building site: compressor, hammers, angle grinder, two foremen', bed=True)
    y = nrm(_air(n, 97, [25, 60, 140, 400, 1200, 5000], [0, -1, -7, -18, -30, -50], .1, .25), -28); scat(y, 'drip', 17, -20, 'carpark', (.1, .7), .5); G.put('amb_tunnel', y, 'ambience', -36, True, 5, 60, 'galleries under the cliff: sub-bass air, drips with long echoes', bed=True)
    y = nrm(_air(n, 98, [30, 60, 120, 240, 900, 5000], [-2, 0, -4, -8, -22, -44], .1, .08), -28) + stereo(mains(60, -38, 99)); scat(y, 'tyre_chirp', 2, -34, 'carpark', (.6, .9), .8); scat(y, 'cardoor_close', 2, -30, 'carpark', (.6, .8), .8); scat(y, 'drip', 5, -30, 'carpark', (.3, .7), .5); G.put('amb_carpark', y, 'ambience', -35, True, 6, 60, 'underground car park: extractor fans, a door slam far away', bed=True)
    y = nrm(np.resize(mst('fryer_loop')[0][ms(100):-ms(100)], n), -27)[:, None] * np.array([.8, 1.]); y = y + tone(100, -29); scat(y, 'dishes', 8, -20, 'room', (.1, .5)); scat(y, 'cutlery', 24, -26, 'room', (.1, .5)); y += nrm(talk({'s_cocinero', 's_mozo'}, L, 2, 101, 'room', .3, (.2, .6), (3., 8.)), -30); G.put('amb_kitchen', y, 'ambience', -27, True, 4, 40, 'restaurant kitchen: fryer, pans, cook shouting orders', bed=True)
    y = tone(102, -30, 900); far = sf.read(f'{MA}/amb/amb_city_day.wav')[0][ms(100):][:n] if os.path.exists(f'{MA}/amb/amb_city_day.wav') else 0 * y; k = sec(3.); far = far.copy(); w = np.sin(np.linspace(0, np.pi / 2, k))[:, None]
    z = sf.read(f'{MA}/amb/amb_city_day.wav')[0][ms(100) + n:ms(100) + n + k]; far[:k] = far[:k] * w + z * w[::-1]; y = y + nrm(flt(far, lambda x: lp(x, 420, 2)), -34); G.put('amb_room_day', y, 'ambience', -44, True, 4, 30, 'flat with closed windows by day: room tone and muffled street', bed=True)
    y = tone(103, -30, 700) + stereo(mains(60, -52, 104)); G.put('amb_room_night', y, 'ambience', -48, True, 4, 30, 'quiet room tone at night, refrigerator hum next door', bed=True)
    y = nrm(talk(None, L, 11, 105, 'hall', .5, (.5, .98), (.4, 2.5)), -26); y += tone(106, -28); scat(y, 'foot_tile', 60, -30, 'hall', (.3, .8), .4); y += nrm(np.resize(mst('elevator_move_loop')[0][ms(100):-ms(100)], n), -36)[:, None]; G.put('amb_mall', y, 'ambience', -31, True, 8, 80, 'Farallon Plaza: reverberant atrium, steps, escalators', bed=True)


if __name__ == '__main__':
    A = dict(sea=sea, wind=wind, rain=rain, birds=birds, city=city, people=people, places=places); a = [x for x in sys.argv[1:] if x in A]; G.only = a or None
    for k in (a or A): _CUR['src'] = set(); A[k](); print(k, 'ok', flush=True)
    G.save()
