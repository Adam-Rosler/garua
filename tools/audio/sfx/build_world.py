"""Things of the street, the house and the body that came after the first list: church bells, ruins, trees, sparks, bicycles, gates, gardens, bathrooms, human voices without words.
CC0 recordings (fsd.py checks every licence) plus synthesis.   build_world.py [church ruins trees electric bikes street garden house people hits radio]"""
import sys
from lib import *
from lib import _CUR
from build_amb import mst
G = Reg('world'); T = lambda n: np.arange(n) / SR
S = lambda f, n, ph=0.: np.sin(2 * np.pi * (np.cumsum(np.broadcast_to(np.asarray(f, float), (n,))) / SR) + ph)
nrm = lambda x: x / (np.abs(x).max() + 1e-12)
rs = lambda x, f: np.interp(np.arange(int((len(x) - 1) / f)) * f, np.arange(len(x)), x)                # f > 1 = shorter and higher


def mix(L, *ev):
    """[(t, x, gain_db)] -> array"""
    y = np.zeros(sec(L)); [add_at(y, mono(np.asarray(x)), sec(t), db(g)) for t, x, g in ev]; return y


def cln(i, a=0, b=None, hz=70, red=14, thr=-44, post=.15, fout=.12): return trim(denoise(hp(load(i, a, b), hz), red), thr, .004, post, fout)


def phrases(x, gap=.35, thr=-30., minl=.25, maxl=3., pre=.02, post=.06):
    """cut a recording at its silences; one laugh, one scream, one cough each"""
    e, h = rms_env(x, .02); d = 20 * np.log10(e / (e.max() + 1e-12) + 1e-9); on = d > thr; i = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]]))); S_ = [list(q) for q in zip(i[::2], i[1::2])]; M = []
    for a, b in S_:
        if M and (a - M[-1][1]) * h / SR < gap: M[-1][1] = b
        else: M.append([a, b])
    r = []
    for a, b in M:
        if minl < (b - a) * h / SR < maxl: y = x[max(0, a * h - sec(pre)):min(len(x), b * h + sec(post))].copy(); r.append(fade(y, .003, min(.08, len(y) / SR * .3)))
    return r


def church():
    a = denoise(hp(load('219048'), 120), 12); w = [lead(cut(a, t, t + d, .001, 1.2), -14) for t, d in ((2.55, 2.5), (5.1, 2.5), (10.3, 3.8))]                         # one bell, three strokes; the tail is prolonged by its own partials
    out = []
    for x in w:
        n = sec(6.); f, p = signal.welch(x[sec(.5):sec(2.2)], SR, nperseg=32768); pk = signal.find_peaks(p * (f > 150) * (f < 4200), distance=25)[0]; pk = pk[np.argsort(p[pk])[::-1][:9]]; y = np.zeros(n); y[:len(x)] = x * np.interp(np.arange(len(x)), [0, len(x) * .5, len(x)], [1, 1, 0]); r = np.zeros(n); t = T(n)
        for q in pk: r += math.sqrt(p[q]) * np.sin(2 * np.pi * f[q] * t + q) * np.exp(-t * (.45 + f[q] / 2600.))
        r = r / (np.sqrt(np.mean(r[sec(1.):sec(1.8)] ** 2)) + 1e-12) * np.sqrt(np.mean(x[sec(1.):sec(1.8)] ** 2)); out.append(fade(y + r * np.minimum(1, t / 1.2) ** 1.5 * .9, .001, 1.5))
    G.put('church_bell', out, 'church', -14, min=18, max=900, kbps=80, note='one stroke of the tower clock; count the hour with 2.6 s between strokes')
    x = denoise(hp(load('405029'), 250), 10); G.put('church_bells', [cut(x, .1, 16.9, .02, 3.5)], 'church', -16, min=18, max=900, kbps=80, note='two small bells ringing for mass')


def ruins():
    r = np.random.default_rng(1101); a = [denoise(hp(load(i), 90), 14) for i in ('172407', '399453', '274085')]; big = []
    for x, a0, b0, f in ((a[0], .3, 5.2, .36), (a[1], .1, 3.2, .42), (a[2], .45, 1.5, .33), (a[0], 1.5, 4.8, .27)):
        y = rs(x[sec(a0):sec(b0)], f); y = y[:sec(4.2)]; e = np.interp(np.arange(len(y)), np.linspace(0, len(y), 7), np.concatenate([[0], r.uniform(.4, 1., 5), [0]])); y = tanh_sat(nrm(y * e), 2.2); th = np.zeros(len(y)); [add_at(th, S(np.linspace(r.uniform(60, 90), 38, sec(.4)), sec(.4)) * np.exp(-T(sec(.4)) / .1), int(r.integers(0, max(1, len(y) - sec(.5)))), r.uniform(.3, .8)) for _ in range(4)]; big.append(room(fade(y + th * .7, .05, .5), 'carpark', .35, 3, tail=1.2))
    st = mst('stone_hit'); cr = mst('concrete_crumble'); P = []
    for k in range(3):
        L = (3.6, 4.2, 3.2)[k]; n = sec(L); e = np.interp(T(n), [0, .25, L * .35, L * .8, L], [.1, 1, .8, .25, 0]); y = bp(r.standard_normal(n), 90, 900, 1) * e * (.6 + .4 * np.clip(smooth_noise(n, 14, r), -1, 1)) * .8 + bp(r.standard_normal(n), 900, 7000, 1) * e * .22; t = 0
        while t < L * .92: g = np.interp(t, np.linspace(0, L, 60), np.interp(np.linspace(0, L, 60), T(n), e)); add_at(y, rs(st[int(r.integers(len(st)))], r.uniform(.5, 1.6)), sec(t), g * r.uniform(.15, .9)); t += r.exponential(.028)
        y = y + .5 * np.pad(cr[k % len(cr)], (0, n))[:n]; P.append(fade(y, .02, .6))
    G.put('rubble_slide', P, 'explosion', -17, min=6, max=220, kbps=80, note='a heap of bricks and earth sliding down'); br = []
    for k in range(5): y = np.zeros(sec(.7)); [add_at(y, rs(st[int(r.integers(len(st)))], r.uniform(.8, 1.35)), sec(t), g) for t, g in ((0, 1.), (r.uniform(.12, .2), .45), (r.uniform(.24, .34), .22))]; f0 = r.uniform(900, 1500); y[:sec(.1)] += modes(sec(.1), f0 * np.array([1, 1.63, 2.4]), [.5, .35, .2], [.02, .014, .01]) * np.abs(y).max() * .8; br.append(y)
    G.put('brick_drop', br, 'impact', -21, min=2, max=60, note='a brick or roof tile hitting the ground')


def trees():
    r = np.random.default_rng(1111); cracks = [cln('378292', .5, 4.2, 120), cln('354104', 2.0, 3.6, 60), cln('164472', 0, None, 60)]; sn = events(denoise(hp(load('378292'), 120), 14), 8, .1, 10, -24, .3) + events(denoise(hp(load('354104'), 100), 14), 2, .1, 12, -18, .4); lv = denoise(hp(load('422963'), 200), 10); rs1 = hp(load('390849'), 250); rs1 = level_ride(rs1, .6, .8)
    G.put('branch_snap', [lead(x) for x in sn[:6]], 'impact', -21, min=2, max=60)
    # leaves: rustle bed with a burst envelope plus hundreds of tiny ticks
    def leaves(L, up=.06, seed=0):
        q = np.random.default_rng(seed); n = sec(L); a = int(q.integers(0, len(rs1) - n - 1)); e = np.interp(T(n), [0, up, up + L * .25, L], [0, 1, .42, 0]) ** 1.2; x = nrm(rs1[a:a + n]) * e; g = np.zeros(n)
        for t in q.beta(1.3, 3.2, int(230 * L)) * (L - .02): m = ms(q.uniform(1.5, 7)); add_at(g, bp(q.standard_normal(m), q.uniform(1400, 3000), q.uniform(5000, 11000), 1) * np.exp(-np.arange(m) / (m / 4)), sec(t), q.uniform(.1, 1.))
        return fade(x * .7 + nrm(g) * .8 * np.maximum(e, .15), .003, L * .3)
    G.put('leaves_burst', [leaves(.8, .03, k) for k in range(4)], 'foley', -25, min=2, max=45, note='something hits a crown or a hedge'); G.put('leaves_falling', [leaves(2.2, .5, 20 + k) for k in range(2)], 'foley', -31, min=2, max=30)
    F = []
    for k in range(3):
        c = [rs(x, f) for x, f in ((cracks[k % 3], .72), (cracks[(k + 1) % 3], .6), (cracks[(k + 2) % 3], .85))]; T0 = (2.0, 2.3, 1.8)[k]; n = sec(T0 + 2.6); cre = rs(denoise(hp(load('354098'), 60), 14)[sec(5.6):sec(9.)], .7)[:sec(T0)]; w = leaves(T0, T0 * .93, 40 + k)[:sec(T0)]; th = S(expseg([(0, 85), (sec(.25), 34), (sec(1.), 28)], sec(1.)), sec(1.)) * np.exp(-T(sec(1.)) / .18) + lp(r.standard_normal(sec(1.)), 260) * np.exp(-T(sec(1.)) / .16) * .7
        F.append(fade(mix(T0 + 2.6, (0, nrm(c[0]), -3), (.35, nrm(c[1]), -5), (.2, nrm(cre) * np.linspace(.3, 1, len(cre)), -9), (.9, nrm(c[2]), -6), (.15, nrm(w), -8), (T0, nrm(th), 0), (T0 - .02, nrm(leaves(2.2, .03, 60 + k)), -2), (T0 + .05, nrm(c[1]), -6), (T0 + .22, nrm(c[2]), -11)), .002, .7))
    G.put('tree_fall', F, 'impact', -13, min=6, max=220, kbps=88, note='trunk cracks, crown rushes down, hits the ground after about 2 s')


def electric():
    r = np.random.default_rng(1121); w = hp(load('396240'), 300)
    def arc(L, rate, dec):
        n = sec(L); y = np.zeros(n); t = 0.
        while t < L * .85: m = ms(r.uniform(.3, 3.5)); add_at(y, r.standard_normal(m) * np.exp(-np.arange(m) / (m / 3)) * np.sign(r.uniform(-1, 1)), sec(t), r.uniform(.3, 1.) * math.exp(-t / dec)); t += r.exponential(1 / rate)
        return eq(y, ('hp', 700, .7), ('peak', 2700, 1.1, 6), ('peak', 6200, 1.3, 4), ('hs', 11000, .7, -5))
    ev = events(w, 6, .12, 9, -20, .35); G.put('spark', [fade(mix(.6, (0, nrm(ev[k % len(ev)]), -3), (0, nrm(arc(.5, 260, .09)), 0), (0, hp(r.standard_normal(ms(3)), 1500, 1), -3), (.0, S(np.linspace(180, 90, ms(60)), ms(60)) * np.exp(-T(ms(60)) / .012), -6)), .0003, .15) for k in range(6)], 'impact', -20, min=2, max=60, note='short circuit, broken cable or sign')
    L = sec(4.); t = T(L); y = np.zeros(L); hit = np.abs(np.sin(2 * np.pi * 60 * t)) ** 7                                                # an arc strikes again on every half-wave of the 60 Hz mains: a rasp, not a tone
    for _ in range(15):
        m = sec(r.uniform(.05, .55)); a = int(r.integers(0, L)); k = (a + np.arange(m)) % L; z = r.standard_normal(m) * (hit[k] * r.uniform(.6, 1.) + .06) * np.clip(1 + .9 * smooth_noise(m, 30, r), 0, 2.5) * np.interp(np.arange(m), [0, ms(2), m * .7, m], [0, 1, .5, 0]); np.add.at(y, k, z * r.uniform(.2, 1.))
        q = nrm(ev[int(r.integers(len(ev)))]); np.add.at(y, (a + np.arange(len(q))) % L, q * r.uniform(.5, 2.))
    y = circ(lambda x: eq(x, ('hp', 500, .7), ('peak', 2600, 1.1, 6), ('peak', 6000, 1.2, 4), ('hs', 11000, .7, -5)), y); hum = sum(g * S(120 * k, L) for k, g in ((1, .5), (2, .35), (3, .3), (5, .16)))
    n = sec(3.4); t = T(n); q = lead(events(hp(load('415333'), 40), 3, .8, 12, -20, 2.4, fout=.6)[0], -14); z = np.zeros(n); add_at(z, nrm(q), 0, 1.5); z += S(expseg([(0, 140), (sec(.2), 45), (n, 38)], n), n) * np.exp(-t / .22) * .8; hu = sum(g * S(120 * k * (1 - .35 * np.clip((t - .8) / 1.6, 0, 1)), n) for k, g in ((1, .5), (2, .4), (3, .35), (5, .2), (9, .1))) * np.interp(t, [0, .05, .8, 2.6, 3.4], [0, 1, .7, 0, 0]); G.put('transformer_blow', [room(fade(tanh_sat(z + hu * .5 + np.pad(nrm(arc(2.2, 230, .6)), (0, n))[:n] * .6, 1.8), .0005, .6), 'street', .3, 7, tail=1.2)], 'explosion', -9, min=9, max=420, kbps=88, note='power-pole transformer: bang, arc, hum dying away')


def bikes():
    x = denoise(hp(load('433861', 2.4, 10.8), 700), 14); G.put('bike_freewheel_loop', loopify(level_ride(x, 1.), .35), 'vehicle', -30, loop=True, min=1.5, max=28, note='hub ratchet while rolling; playbackRate 0.6..1.6 with speed'); x = denoise(hp(load('426731', 8., 13.), 180), 8); G.put('bike_pedal_loop', loopify(level_ride(x, 1.), .4), 'vehicle', -31, loop=True, min=1.5, max=24, note='chain and pedals under load')
    r = np.random.default_rng(1131)
    def br(k): n = sec(.75); u = np.linspace(0, 1, n); f = (1180 + 90 * k) * (1 + .02 * S(6.5, n)) * (1 - .06 * u); y = (S(f, n) + .5 * S(2.01 * f, n) + .35 * S(3.02 * f, n)) * (1 + .4 * S(37, n)) * np.sin(np.pi * u ** .6) ** 1.2 + .5 * bp(r.standard_normal(n), 900, 5000, 1) * np.sin(np.pi * u ** .5); return fade(y, .02, .15)
    G.put('bike_brake', [br(k) for k in range(3)], 'vehicle', -29, min=2, max=40, note='rim brake squeal')


def street():
    r = np.random.default_rng(1141); op = [cln('344602', .2, 1.6, 60), cln('35115', .4, 1.7, 60)]; cl = [lead(cln('322923', 1.5, 3.4, 40)), lead(cln('433591', 3.6, 5.2, 40)), lead(cln('35115', 6.9, 8.6, 40))]
    G.put('trunk_open', op, 'door', -26, min=2, max=40, note='boot lid'); G.put('trunk_close', cl, 'door', -20, min=3, max=60); bx = mst('box_drop'); G.put('car_boot', [mix(3.0, (0, nrm(op[0]), -8), (1.15, nrm(bx[0]), -9), (1.9, nrm(cl[k]), 0)) for k in (0, 1)], 'door', -20, min=3, max=60, note='boot opens, something heavy goes in, boot closes')
    G.put('gate_open', [rec('399453', .05, 2.3, 80, 14, .02, .5), rec('83507', .45, 4.75, 60, 10, .02, .3)], 'door', -24, min=2.5, max=60, note='1 wrought iron, 2 steel door'); G.put('gate_close', [rec('399449', .30, 2.3, 60, 14, .01, .5), rec('83507', 5.15, 6.7, 60, 10, .003, .5)], 'door', -20, min=3, max=80)
    G.put('door_knock', [trim(denoise(hp(load('413270'), 60), 12), -34, .01, .2, .15), trim(hp(load('389798'), 60), -36, .005, .1, .08), trim(hp(load('265003'), 60), -36, .005, .1, .08), trim(denoise(hp(load('144946'), 60), 12), -34, .01, .15, .12)], 'door', -23, min=2, max=40); G.put('door_bang', [trim(denoise(hp(load('412857'), 50), 12), -32, .01, .2, .2)], 'door', -17, min=3, max=70, note='somebody hammering on the door')
    ck = nrm(trim(hp(load('244757'), 500), -24)); th = [nrm(trim(hp(load(i), 45), -30)) for i in ('146977', '133282', '389665')]; K = []                                               # foot on a ball: recorded thumps, faster, with a skin-like click on top
    for k, (i, f) in enumerate(((0, 1.40), (1, 1.35), (2, 1.30), (0, 1.25), (1, 1.5))): y = np.zeros(sec(.45)); add_at(y, rs(th[i], f)[:sec(.42)], 0); add_at(y, rs(ck, r.uniform(.9, 1.15))[:ms(90)], 0, .35); K.append(fade(eq(y, ('peak', 140, 1., 4), ('hs', 5000, .7, -3)), .0006, .12))
    G.put('ball_kick', K, 'foley', -20, min=2.5, max=70, note='football'); ch = [x for x in events(denoise(hp(load('188204'), 90), 14), 8, .5, 8, -22, .7, fout=.12) if len(x) > sec(.25)]; z = denoise(hp(load('188204'), 90), 14); G.put('chair_scrape', (ch + [cut(z, t, t + .6, .05, .15) for t in (1.0, 4.0, 15.5, 20.)])[:4], 'foley', -26, min=1.5, max=28)
    G.put('bag_rustle', [fade(x, .01, .1) for x in events(denoise(hp(load('278122'), 250), 12), 5, .3, 9, -26, .6)], 'foley', -32, min=1, max=12, note='shopping bag'); n = sec(4.)                      # fog horn far out in the bay
    def ship(f, L): m = sec(L); t = T(m); y = sum((1. / k ** .85) * S(f * k * (1 + .0012 * np.sin(2 * np.pi * .7 * t + k)), m, k) for k in range(1, 14)); y = tanh_sat(nrm(y), 1.6) * np.interp(t, [0, .18, L - .45, L], [0, 1, 1, 0]); w = reverb(stereo(np.pad(lp(y, 900, 1), (0, sec(4.)))), make_ir('church', 5), 1.).mean(1)[:m + sec(4.)]; return fade(lp(np.pad(y, (0, sec(4.))) * .35 + w * .9, 620, 1), .05, 1.5)


def garden():
    r = np.random.default_rng(1151); x = load('431478'); e, h = rms_env(x, .25); i = int(np.argmax(np.convolve(e, np.ones(20), 'same'))) * h; x = hp(x, 40); a = max(0, i - sec(2.6)); G.put('mower_loop', loopify(level_ride(x[a:a + sec(5.6)], 1.), .6), 'machine', -20, loop=True, min=4, max=130, kbps=72, note='petrol lawn mower')
    f = 128.; L = int(round(round(f * 3.2) / f * SR)); N = round(f * 3.2); ph = N * np.arange(L) / L + .01 * circ_ctl(L, 3, r); u = ph % 1; y = np.where(u < .3, np.exp(-u * 16) * (1 - np.exp(-u * 160)), 0) * (1 + .14 * circ_ctl(L, 60, r)) + .25 * circ_noise(L, [200, 1200, 4000, 9000, 16000], [-10, 0, 0, -6, -24], r) * (.4 + .8 * np.exp(-u * 5)); y = circ(lambda q: eq(tanh_loopish(q, 2.), ('hp', 110, .7), ('peak', 480, 1.2, 6), ('peak', 1250, 1.4, 5), ('peak', 3300, 1., 4), ('hs', 8000, .7, -5)), y - y.mean())
    sh = events(denoise(hp(load('412865'), 300), 14), 8, .18, 9, -24, .3); G.put('shears', [lead(rs(x, .62)) for x in sh[:5]], 'foley', -29, min=1.5, max=30, note='hedge shears')
    def broom(k): n = sec(.62); u = np.linspace(0, 1, n); e = np.sin(np.pi * u ** (.8 + .1 * k)) ** 1.4; y = bp(r.standard_normal(n), 1300, 7200, 1) * e; [add_at(y, bp(r.standard_normal(m := ms(r.uniform(1, 5))), 2000, 9000, 1) * np.exp(-np.arange(m) / (m / 3)), sec(t), .9 * r.uniform(.2, 1)) for t in r.beta(2, 2, 60) * .58]; return fade(y, .02, .12)
    G.put('broom_sweep', [broom(k) for k in range(4)], 'foley', -31, min=1.5, max=26, note='sweeping the pavement'); n = sec(3.); L = sec(3.); y = circ_noise(L, [100, 500, 1500, 5000, 9000, 16000], [-14, -4, 0, 1, -3, -20], r) * (1 + .22 * circ_ctl(L, 18, r)) + .25 * circ_noise(L, [40, 120, 300, 900], [-6, 0, -4, -26], r); G.put('water_jet_loop', y, 'water', -20, loop=True, min=3, max=90, note='broken hydrant, fire hose')
    b = circ_noise(L, [300, 1500, 4000, 9000, 15000], [-20, -4, 0, -2, -18], r); k = np.arange(L) / L; b = b * (.35 + .65 * np.abs(np.sin(np.pi * k * 12)) ** 6); G.put('sprinkler_loop', b, 'water', -32, loop=True, min=2, max=35, note='park sprinkler')


def tanh_loopish(x, d): m = np.abs(x).max() + 1e-9; return np.tanh(x / m * d) / np.tanh(d) * m


def house():
    G.put('toilet_flush', [cut(denoise(hp(load('404438'), 60), 8), .1, min(7.5, len(load('404438')) / SR - .1), .02, 1.2)], 'water', -25, min=1.5, max=20); x = hp(load('372546'), 120); n = len(x); a = int(n * .4); G.put('tap_loop', loopify(level_ride(x[a:a + min(sec(5.), n - a - 100)], 1.), .6), 'water', -30, loop=True, min=1.2, max=14, note='kitchen tap running'); x = hp(load('119145'), 100); n = len(x); a = int(n * .4); G.put('shower_loop', loopify(level_ride(x[a:a + min(sec(6.), n - a - 100)], 1.), .6), 'water', -29, loop=True, min=1.5, max=18)
    x = hp(load('405525'), 80); n = len(x); G.put('hairdryer_loop', loopify(level_ride(x[int(n * .3):int(n * .3) + sec(4.6)], 1.), .5), 'machine', -27, loop=True, min=1.5, max=24, note='hairdresser'); x = hp(load('424677'), 60); n = len(x); G.put('vacuum_loop', loopify(level_ride(x[int(n * .35):int(n * .35) + sec(5.)], 1.), .5), 'machine', -25, loop=True, min=2, max=35); x = hp(load('388549'), 120); n = len(x); G.put('kettle_loop', loopify(level_ride(x[int(n * .3):int(n * .3) + sec(5.)], 1.), .6), 'machine', -33, loop=True, min=1, max=12, note='coffee pot bubbling')


def people():
    g = lambda i, a=0, b=None, hz=90, red=14, thr=-32: trim(denoise(hp(load(i, a, b), hz), red), thr, .008, .06, .06)
    ph = lambda i, gap=.3, thr=-28., hz=90, lo=.15, hi=1.2: phrases(denoise(hp(load(i), hz), 14), gap, thr, lo, hi)
    m = lambda i, k: lead(ev(i, k, 8, .18, 1.2), -16, .01); G.put('pain_m', [m(*q) for q in (('396799', 0), ('329908', 5), ('218895', 1), ('238820', 2), ('256603', 4), ('128227', 0), ('329908', 7), ('218895', 3), ('256603', 2), ('218894', 6), ('128227', 2))], 'voice_fx', -19, min=2, max=45, kbps=72, note='men hurt, six people')
    G.put('effort_m', [m(*q) for q in (('329908', 6), ('218895', 2), ('427972', 3), ('329908', 1), ('128227', 1), ('171758', 1))], 'voice_fx', -24, min=1.5, max=25, note='blow, climb, lift')
    f = [lead(x, -14, .01) for x in (g('242622'), g('242623'), g('344028', 0, .9), g('252231'), g('343954'))]; ga = ph('232472', .2, -26, 120, .12, .8); G.put('pain_f', f + [rs(f[0], .93), rs(f[1], 1.06), rs(f[2], .94), rs(f[4], .93)], 'voice_fx', -19, min=2, max=45, kbps=72, note='women hurt'); G.put('effort_f', [rs(f[0], 1.04)[:sec(.4)], rs(f[1], .97), rs(f[3], 1.05), *ga[:3]], 'voice_fx', -25, min=1.5, max=25)
    G.put('gasp_f', [g('343878')] + ga[3:7], 'voice_fx', -26, min=1.5, max=20)
    s = denoise(hp(load('391362'), 90), 14); G.put('scream_m', [cut(denoise(hp(load('249791'), 90), 14), .38, 1.62, .008, .12), cut(s, .08, .98, .01, .1), cut(s, 1.38, 2.35, .01, .1), cut(s, 2.68, 3.7, .01, .1), g('243380'), lead(g('243376'), -10, .02)], 'voice_fx', -13, min=4, max=140, kbps=72)
    s = denoise(hp(load('169810'), 150), 14); q = sorted(ph('384213', .12, -24, 150, .5, 2.4), key=lambda x: -len(x)); print('screams', [round(len(x) / SR, 2) for x in q]); G.put('scream_f', [cut(s, .28, 1.95, .01, .15), cut(s, 5.75, 6.9, .01, .15), g('169811', 0, None, 150), *q[:5]], 'voice_fx', -13, min=4, max=150, kbps=72)
    G.put('cough_m', [g('399624', .9, 2.6), g('432380', .8, 2.1), g('432380', 2.4, 4.2)], 'voice_fx', -25, min=1.5, max=22); G.put('cough_f', [g('426271', .9, 2.6), g('343880')], 'voice_fx', -26, min=1.5, max=22); G.put('sneeze_m', [g('254884', 1.2, 3.2)], 'voice_fx', -23, min=1.5, max=28); G.put('sneeze_f', [rec('142601', .30, 1.45, 90, 14, .02, .1), rec('142605', 3.10, 3.95, 90, 14, .02, .1), rec('156844', 3.15, 4.10, 90, 12, .02, .1)], 'voice_fx', -24, min=1.5, max=28)
    l = [x for x in ph('238638', .55, -30, 150, .6, 3.4)]; print('laughs', [round(len(x) / SR, 2) for x in l]); G.put('laugh_f', ([g('343991')] + l)[:5], 'voice_fx', -25, min=1.5, max=28); L = lambda i: pieces(denoise(hp(load(i, 0, 40), 90), 12)); G.put('laugh_m', [*L('148915')[:2], L('401214')[2], L('203719')[0], L('190627')[0], L('119459')[0]], 'voice_fx', -25, min=1.5, max=28)
    G.put('laugh_group', [g('399089')], 'voice_fx', -24, min=2, max=40); G.put('sigh', [g(i, 0, 6) for i in ('318089', '363587', '334061', '318088', '275055')], 'voice_fx', -33, min=1, max=9, note='1-2 women, 3-5 men')
    G.put('cheer_small', [g('274510'), g('333420')], 'voice_fx', -20, min=3, max=80, kbps=72, note='a few friends')


def hits():
    r = np.random.default_rng(1171); sp = cln('361030', 0, None, 100, 10) if '361030' in fsd.index() else None; kk = mst('kick'); hm = mst('hit_metal')
    def flesh(k):
        n = sec(.34); t = T(n); y = nrm(lp(np.pad(kk[k % len(kk)], (0, n))[:n], 1500)) + .55 * bp(r.standard_normal(n), 500, 3600, 1) * np.exp(-t / .011); w = nrm(rs(sp, r.uniform(1.1, 1.6))) if sp is not None else y * 0; add_at(y, w[:n], ms(4), .45); return fade(tanh_sat(y, 1.5), .0003, .1)
    G.put('bullet_hit_flesh', [flesh(k) for k in range(5)], 'gun', -22, min=1.5, max=30); G.put('bullet_hit_vest', [fade(mix(.32, (0, nrm(lp(kk[k], 900)), 0), (0, hp(r.standard_normal(ms(14)), 1800, 1) * np.exp(-T(ms(14)) / .003), -6), (0, nrm(hp(hm[k], 900)[:sec(.12)]) * np.linspace(1, 0, sec(.12)), -13)), .0003, .08) for k in range(4)], 'gun', -21, min=1.5, max=35)
    G.put('block_hit', [fade(mix(.3, (0, nrm(lp(mst('punch')[k][:sec(.26)], 1300)), 0), (0, nrm(mst('cloth')[k][:sec(.26)]), -10)), .0005, .08) for k in range(3)], 'combat', -25, min=1.5, max=22)


def radio():
    r = np.random.default_rng(1181)
    def nz(n): return bp(r.standard_normal(n), 250, 5200, 1) * (1 + .35 * np.clip(smooth_noise(n, 25, r), -1.5, 1.5))
    def tune(k):
        L = (.55, .7, .62, .8, .5)[k]; n = sec(L); u = np.linspace(-1, 1, n); f = (2600 - 300 * k) * np.abs(u + (.2 - .1 * k)) ** 1.2 + 60; y = .55 * nz(n) + .5 * S(f, n) * np.exp(-np.abs(u) * 1.2) * (np.abs(u) < .8); m = sec(.10)
        for _ in range(2): a = int(r.integers(sec(.05), n - m - 10)); f0 = r.uniform(180, 420); y[a:a + m] += (S(f0, m) + .6 * S(f0 * 2.5, m) + .4 * S(f0 * 4.1, m)) * np.hanning(m) * .5        # half a syllable of some other station
        return fade(bp(y, 300, 4600, 1), .004, .05)
    G.put('radio_tune', [tune(k) for k in range(5)], 'phone', -28, min=1, max=10, note='between two stations of an old car radio'); L = sec(4.); G.put('radio_static_loop', circ(lambda x: bp(x, 280, 4800, 1), circ_noise(L, [100, 600, 2500, 6000, 12000], [-10, 0, -2, -8, -30], r) * (1 + .3 * circ_ctl(L, 12, r)) + .12 * np.sin(2 * np.pi * round(1430 * 4) * np.arange(L) / L) * (1 + circ_ctl(L, 1.5, r))), 'phone', -34, loop=True, min=1, max=10)
    ck = lambda f, d: (lambda n: fade((S(f, n) + .8 * r.standard_normal(n)) * np.exp(-T(n) / d), 0, .004))(ms(30)); G.put('radio_on', [mix(.55, (0, ck(1500, .004), 0), (.03, fade(nz(sec(.4)), .01, .3), -11))], 'phone', -31, min=1, max=8); G.put('radio_off', [mix(.2, (0, ck(1100, .005), 0), (.0, fade(nz(sec(.05)), .001, .04), -10))], 'phone', -32, min=1, max=8)


def fireworks():
    X = [lead(rec(i, a, b, 36, 10, .001, fo), -16, .01) for i, a, b, fo in (('14742', 4.86, 6.2, .5), ('14742', 6.55, 8.65, .8), ('14742', 9.28, 10.55, .5), ('14742', 10.6, 12.7, .6), ('198351', 0, 1.9, .8), ('212678', 0, 2.1, .6))]
    G.put('firework_burst', [room(x, 'street', .18, 11 + k, tail=1.) for k, x in enumerate(X)], 'explosion', -14, min=40, max=2500, kbps=80, note='shell high above; delay it by distance / 343')
    G.put('firework_launch', [rec('140721', .06, 1.0, 300, 14, .005, .3), rec('140723', .09, 1.42, 300, 14, .005, .3), rec('404435', 8.55, 9.4, 200, 14, .01, .3)], 'explosion', -20, min=8, max=400, note='1-2 whistling rocket, 3 whoosh')
    G.put('firecrackers', [rec('198354', 3.0, 5.8, 60, 8, .003, .4), rec('198354', 12.2, 15., 60, 8, .003, .4), rec('349804', 3.28, 5.35, 90, 8, .003, .3)], 'explosion', -15, min=5, max=300, kbps=80, note='string of small bangers (Christmas, New Year)')


ALL = dict(church=church, ruins=ruins, trees=trees, electric=electric, bikes=bikes, street=street, garden=garden, house=house, people=people, hits=hits, radio=radio, fireworks=fireworks)
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if x in ALL]; G.only = a or None
    for k in (a or ALL): _CUR['src'] = set(); ALL[k](); print(k, 'ok', flush=True)
    G.save()
