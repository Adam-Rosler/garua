"""Effects that began as synthesis and are now cut from CC0 recordings: handling a weapon, the inside of a car, kitchen machines, breath, tyres on loose ground, small things in a hand, lift doors.
build_real.py [street shop gym guns doors vendors animals ruins combat air car small house body tyres]      cut points were read off spectrograms and onset lists; the ids stay the ones the game already uses"""
import sys
from lib import *
from lib import _CUR
from build_amb import mst
G = Reg('real'); T = lambda n: np.arange(n) / SR
nrm = lambda x: x / (np.abs(x).max() + 1e-12)
rs = lambda x, f: np.interp(np.arange(int((len(x) - 1) / f)) * f, np.arange(len(x)), x)                # f > 1 = shorter and higher


def mix(L, *ev):
    """[(t, x, gain_db)] -> array"""
    y = np.zeros(sec(L)); [add_at(y, mono(np.asarray(x)), sec(t), db(g)) for t, x, g in ev]; return y


_X = {}
def src(i, hz=80, red=12):
    """whole clip, high-passed and denoised once"""
    if (i, hz, red) not in _X: x = hp(load(i), hz); _X[i, hz, red] = denoise(x, red) if red else x
    _CUR['src'].add(str(i)); return _X[i, hz, red]


def c(i, a, b, hz=80, red=12, fin=.002, fout=.05): return fade(src(i, hz, red)[sec(a):sec(b)].copy(), fin, fout)


def loop(i, a, b, xf=.5, hz=60, red=0, ride=1.): return loopify(level_ride(src(i, hz, red)[sec(a):sec(b)], ride), xf)


# ---------------------------------------------------------------- weapons in the hand: a pump gun being loaded and worked (145209, 159710), a blow-back air pistol (325157), a rifle bolt (149177), the hammer of a revolver (34708)
def guns():
    sh = [c('145209', a, b, 100, 14, .002, .08) for a, b in ((1.21, 1.62), (1.74, 2.12), (2.27, 2.66), (2.81, 3.20), (3.34, 3.74), (3.87, 4.27))]
    pu = [c('145209', 6.77, 7.52, 90, 14, .004, .08), c('145209', 10.64, 11.42, 90, 14, .004, .08), c('159710', 1.20, 1.86, 320, 14, .01, .12)]; ck = c('145209', 4.90, 5.18, 90, 14, .003, .08)
    G.put('shotgun_shell', sh, 'gun', -28, min=1.2, max=14); G.put('shotgun_pump', pu, 'gun', -23, min=1.5, max=24); G.put('reload_shotgun', [nrm(pu[0]), nrm(sh[1])], 'gun', -24, min=2, max=30, note='1 = pump, 2 = shell in')
    bk, fw = c('325157', .19, .43, 200, 12, .002, .08), c('325157', .495, .80, 200, 12, .002, .12); sl = lambda q, gap: mix(.62 / q, (0, rs(nrm(bk), q), -4), (gap, rs(nrm(fw), q), 0), (gap, lp(rs(nrm(ck), q * 1.25), 5000), -9))                       # slide back, slide home
    G.put('reload_slide', [sl(1., .16), sl(.94, .19), sl(1.07, .14)], 'gun', -24, min=1.2, max=20)
    a, b = c('149177', 1.015, 1.20, 120, 8, .002, .05), c('149177', 1.34, 1.48, 120, 8, .002, .04); cl = mst('cloth')
    mo = lambda q: mix(.34, (0, rs(nrm(b), 1.12 * q), 0), (.05, hp(nrm(cl[1])[:sec(.25)], 600) * np.linspace(1, 0, sec(.25)), -16)); mi = lambda q: mix(.32, (0, rs(nrm(sh[2])[:sec(.12)], 1.05 * q), -9), (.055, rs(nrm(a), 1.05 * q), 0))
    G.put('reload_mag_out', [mo(1.), mo(.93), mo(1.08)], 'gun', -27, min=1.2, max=16); G.put('reload_mag_in', [mi(1.), mi(.94), mi(1.07)], 'gun', -25, min=1.2, max=18)
    G.put('reload_pistol', [mix(1.75, (0, mo(1.05), -4), (.62, mi(1.05), -1), (1.08, sl(1.02, .15), 0))], 'gun', -25, min=2, max=25); G.put('reload_smg', [mix(1.95, (0, mo(.92), -3), (.72, mi(.9), 0), (1.28, sl(.88, .17), 0)), mix(1.8, (0, mo(.96), -3), (.60, mi(.93), 0), (1.12, rs(nrm(pu[1]), 1.35), -2))], 'gun', -25, min=2, max=25)
    G.put('gun_empty', [c('34708', a_, a_ + .085, 300, 16, .001, .02) for a_ in (1.775, 9.765, 13.385, 15.915)] + [c('94122', .10, .22, 300, 0, .001, .03)], 'gun', -30, min=1.5, max=15, note='hammer falls on an empty chamber')
    G.put('weapon_draw', [mix(.55, (0, cl[k], -6), (.12, rs(nrm(bk), 1.1 + .08 * k), -11), (.24, nrm(c('94122', .10, .22, 300, 0, .001, .03)), -15)) for k in range(3)], 'gun', -32, min=1, max=12); G.put('weapon_holster', [mix(.5, (0, cl[k + 2], -5), (.17, rs(nrm(b), .9), -13)) for k in range(2)], 'gun', -34, min=1, max=10)
    hm = mst('hit_metal'); G.put('pickup_weapon', [mix(.45, (0, nrm(hm[k])[:sec(.22)] * np.linspace(1, 0, min(len(hm[k]), sec(.22))) ** 1.5, -12), (.03, rs(nrm(b), 1. + .1 * k), -3), (.13, nrm(sh[k]), -8)) for k in range(2)], 'gun', -29, min=1, max=12)


# ---------------------------------------------------------------- inside a car
def car():
    G.put('handbrake', [c('126043', .09, .44, 120, 14, .002, .05), c('126043', 2.37, 2.68, 120, 14, .002, .05), c('126043', .09, .30, 120, 14, .002, .04)], 'vehicle', -31, min=1, max=8, note='lever ratchet')
    G.put('gear_shift', [c('377295', a, b, 110, 16, .003, .06) for a, b in ((.74, 1.04), (2.17, 2.32), (3.02, 3.38), (4.47, 4.66), (5.21, 5.50))], 'vehicle', -29, min=1, max=12, note='manual gear lever, car standing')
    G.put('moto_shift', [rs(c('377295', a, a + .13, 200, 16, .002, .04), q) for a, q in ((4.48, 1.32), (5.22, 1.4), (2.18, 1.25))], 'vehicle', -29, min=1, max=14)
    k1, k2 = c('325277', 1.505, 1.56, 400, 0, .001, .02), c('325277', 2.685, 2.74, 400, 0, .001, .02); y = np.zeros(sec(.72)); add_at(y, nrm(k1), 0); add_at(y, rs(nrm(k2), .82), sec(.36), .85); G.put('indicator_loop', y, 'vehicle', -36, loop=True, min=.7, max=5, note='turn signal relay, interior')
    G.put('buckle', [c('379037', 1.29, 1.76, 120, 14, .002, .06), c('379037', 1.42, 1.76, 120, 14, .002, .06), rs(c('379037', 1.29, 1.55, 120, 14, .002, .06), .9)], 'foley', -31, min=.8, max=9, note='seat belt, harness buckle (paraglider)')


# ---------------------------------------------------------------- things in the hand
def small():
    G.put('keys', [c('402298', 1.06, 1.38, 400, 14, .004, .08), c('402298', 2.42, 2.80, 400, 14, .004, .1), c('402298', 4.04, 4.72, 400, 14, .004, .12), c('405698', .20, .66, 900, 14, .004, .1), c('369321', 1.96, 2.33, 300, 10, .003, .08), c('95005', 3.43, 3.76, 300, 14, .004, .1)], 'foley', -33, min=.8, max=10)
    G.put('paper', [c('426224', .16, .84, 200, 10, .01, .1), c('426224', 1.09, 1.76, 200, 10, .01, .1), c('426224', 2.27, 2.92, 200, 10, .01, .1), c('426224', 4.05, 4.60, 200, 10, .01, .1)], 'foley', -36, min=.6, max=6, note='a sheet, a banknote, a page')
    G.put('lighter', [c('430523', .22, 1.6, 150, 14, .003, .4), mix(1.0, (0, nrm(c('325277', 4.66, 4.84, 200, 0, .001, .04)), 0), (.10, nrm(c('430523', .60, 1.35, 300, 14, .05, .4)), -14)), nrm(c('378644', .55, .82, 60, 0, .002, .08))], 'foley', -36, min=.5, max=5, note='1-2 gas lighter, 3 petrol lighter')
    cl = mst('cloth'); rag = [c('93346', .1, 1.2, 200, 12, .004, .1), c('174627', 19.71, 20.14, 200, 14, .004, .08), c('174627', 24.15, 24.60, 200, 14, .004, .08)]; tp = [c('405385', a, a + .75, 200, 10, .01, .1) for a in (.6, 2.6, 4.6)]
    G.put('bandage', [mix(2.3, (0, nrm(tp[k]), -3), (.72, cl[k], -4), (1.12, cl[k + 1], -6), (1.5, nrm(tp[(k + 1) % 3])[:sec(.42)] * np.linspace(1, 0, sec(.42)) ** .5, -7), (1.86, nrm(rag[1 + k % 2]), -13)) for k in range(3)], 'foley', -33, min=.8, max=8, note='tape pulled off the roll, wound around, torn')
    ra = nrm(c('386207', 0, .24, 300, 8, .001, .03)); jg = nrm(c('402298', 1.06, 1.38, 1200, 14, .004, .08)); G.put('cuffs', [mix(1.0, (0, rs(ra, 1.45), -2), (.05, jg, -13), (g, rs(ra, 1.6), 0), (g + .1, rs(jg, 1.1), -14)) for g in (.42, .50)] + [mix(.5, (0, rs(ra, 1.5), 0), (.06, jg, -12))], 'foley', -31, min=1, max=12)
    G.put('lockpick', [c('235661', .1, 1.35, 250, 14, .01, .1), c('235661', 1.3, 2.6, 250, 14, .01, .1), c('181160', 1.0, 2.1, 300, 14, .02, .1)], 'foley', -36, min=.6, max=6, note='metal working in a lock')
    G.put('zip', [trim(c(i, 0, 3.6, 200, 10), -36) for i in ('393455', '393456', '393457')] + [c('388477', 1.7, 2.9, 200, 0, .02, .06)], 'foley', -30, min=1, max=12)
    G.put('leaves_rustle', [fade(x, .02, .15) for x in (c('362253', 1.0, 1.9, 300, 8), c('362253', 4.0, 5.0, 300, 8), c('368453', 2.0, 3.0, 300, 8))], 'foley', -34, min=1, max=10, note='a hand in herbs or a bush')
    b = lambda f: fade(np.sin(2 * np.pi * f * T(ms(95))) + .25 * np.sin(4 * np.pi * f * T(ms(95))), .003, .012); G.put('ui_beep', [mix(.16, (0, nrm(k), -13), (.012, b(f), 0)) for k, f in ((c('94122', .10, .22, 300, 0, .001, .03), 1320.),)], 'ui_world', -31, min=1, max=10, note='button of a lift or a machine')


# ---------------------------------------------------------------- house, bar, lobby
def house():
    G.put('trimmer_loop', loop('421483', 4., 10.8, .8, 70, 0), 'machine', -22, loop=True, min=3, max=110, note='two-stroke strimmer cutting the verge'); hum = weave([c('341609', .8, 7.6, 90, 0, .02, .02)], 6.4, 1, 1.2, 1.2, 0, 3); arc = weave([c('396240', a, b, 300, 0, .02, .02) for a, b in ((.12, 1.18), (1.55, 2.9), (2.2, 3.5), (3.0, 4.3))], 6.4, 1, .85, 1.2, 9, 1261, .12)
    G.put('spark_loop', arc + .25 * hum, 'impact', -24, loop=True, min=2, max=45, note='current leaking from a damaged line')
    G.put('fryer_loop', loop('341937', 2., 8.6, .8, 120, 0, .8), 'foley', -31, loop=True, min=1, max=14, note='anticuchos on the griddle, chifa wok')
    G.put('phone_pickup', [c('422651', 0, .7, 120, 8, .002, .06)], 'phone', -34, min=.5, max=6); G.put('phone_hangup', [c('422649', 0, 1., 120, 8, .002, .06)], 'phone', -33, min=.5, max=7)
    G.put('fridge_hum_loop', loop('200978', 4., 12.5, .8, 45, 0), 'foley', -38, loop=True, min=1, max=9); G.put('aircon_loop', weave([c('151845', .2, 4.8, 45, 0, .02, .02), c('219488', 4.2, 10.6, 50, 0, .02, .02)], 8., 2, .96, 1.04, 2, 1263, .8), 'foley', -34, loop=True, min=1.5, max=20, note='air conditioner and extractor on a wall')
    f = nrm(level_ride(src('218285', 160, 10)[sec(1.):sec(4.4)], .8)); s_ = nrm(hp(src('153290', 1500, 0)[sec(1.1):sec(4.4)], 1500)); n = sec(3.3); e = np.interp(T(n), [0, .12, 2.9, 3.3], [0, 1, .9, 0]); G.put('espresso', [fade(f[:n] * e + db(-13) * np.pad(s_, (0, max(0, n - len(s_))))[:n] * e, .02, .2), fade(rs(f, 1.08)[:sec(2.6)], .03, .3)], 'foley', -27, min=1.5, max=20, note='milk being frothed')
    G.put('doorbell', [trim(c('361564', 0, 2.8, 150, 10), -40, .004, .3, .3), trim(c('371782', 0, 2.3, 150, 10), -36, .004, .2, .2), trim(c('223671', 0, 2.5, 200, 10), -36, .004, .15, .1)], 'ui_world', -21, min=2, max=40, note='1-2 chimes, 3 buzzer bell')
    G.put('elevator_door_open', [fade(trim(c('341187', 0, 6.0, 60, 8), -34), .01, .3), fade(trim(c('155897', 0, 6.0, 60, 8), -34), .01, .3)], 'door', -26, min=2, max=25); G.put('elevator_door_close', [fade(trim(c('257900', 0, 7.2, 60, 8), -34), .01, .3), fade(trim(c('155896', 0, 6.6, 60, 8), -34), .01, .3)], 'door', -26, min=2, max=25)


# ---------------------------------------------------------------- breath
def body():
    m = [c('345464', a, b, 150, 12, .02, .08) for a, b in ((.40, 1.36), (1.31, 2.27), (2.22, 3.18), (3.60, 4.56))]; G.put('breath_run_m', m, 'body', -36, min=.7, max=8, note='two quick breaths')
    f = [c('240357', a, b, 260, 16, .03, .1) for a, b in ((1.55, 2.62), (4.25, 5.35), (.25, 1.35))]; G.put('breath_run_f', f, 'body', -36, min=.7, max=8); G.put('breath_surface', [trim(c('409743', 0, 1.7, 150, 12), -34, .004, .08, .1), trim(rs(c('409743', 0, 1.7, 150, 12), .9), -34, .004, .08, .1)], 'body', -30, min=1, max=12, note='gasp after diving')


# ---------------------------------------------------------------- wheels on loose ground
def tyres():
    a = loop('97605', 6., 14., 1., 60); b = nrm(level_ride(hp(src('118996', 700, 0)[sec(10.):sec(18.8)], 700), .6)); b = loopify(b, .8, len(a) / SR); y = a / a.std() + .8 * b[:len(a)] / b.std(); G.put('tyre_roll_pebble', y, 'tyre', -24, loop=True, min=2.5, max=60, note='gravel, rounded pebbles')
    G.put('tyre_roll_cobble', loop('233689', 5.4, 9.4, .9, 70, 0, .6), 'tyre', -24, loop=True, min=2.5, max=60, note='granite setts')


# ---------------------------------------------------------------- doors of rooms and cars (195849: one interior door opened and shut three times, recorded close)
def doors():
    G.put('door_open', [c('195849', a, b, 50, 12, .008, .15) for a, b in ((1.20, 2.10), (7.43, 8.35), (13.69, 14.62))] + [c('72676', 2.10, 2.62, 60, 12, .008, .1)], 'door', -26, min=1.5, max=28)
    G.put('door_close', [near(c('195849', a, b, 45, 12, .004, .2), .09) for a, b in ((4.12, 5.05), (10.62, 11.5), (16.66, 17.45))] + [near(c('72676', 6.86, 7.42, 50, 12, .004, .12), .09), near(c('324504', 1.2, 2.7, 45, 10, .004, .4), .11)], 'door', -21, min=2, max=40)
    G.put('door_locked', [c('364682', 0, .56, 90, 10, .002, .08), c('364682', 1.07, 1.66, 90, 10, .004, .06), c('370732', .03, 1.0, 90, 10, .004, .2)], 'door', -26, min=1.5, max=26, note='somebody tries a locked door')
    G.put('door_unlock', [c('128178', 1.22, 1.85, 150, 12, .004, .1), c('128178', 3.82, 4.40, 150, 12, .004, .1)], 'door', -28, min=1.5, max=22, note='bolt of a front door')
    G.put('cardoor_open', [c('50697', 0, .62, 60, 8, .001, .1), c('154753', .80, 1.66, 80, 12, .004, .1), c('154753', 3.36, 3.72, 80, 12, .004, .1), c('361823', .18, .56, 60, 12, .003, .08)], 'door', -24, min=2, max=45)


# ---------------------------------------------------------------- street vendors: a mouth-blown reed horn, the bulb horn of the bread tricycle, a pan pipe, a hand bell. Single CC0 notes (VCSL), phrases of our own
def vendors():
    from synth import struck
    r = np.random.default_rng(1231); st = lambda x, w=.3: room(x, 'street', w, 2, 1.2, 200)
    def note(f, hz=70):
        x, sr = sf.read(f'{R}/assets_src/audio/notes/{f}.wav', always_2d=True); g = math.gcd(SR, sr); x = signal.resample_poly(x, SR // g, sr // g, axis=0); return struck.held_of(signal.sosfilt(signal.butter(2, hz, 'hp', fs=SR, output='sos'), x[:sec(6)], axis=0))
    def tone(q, hz, L, rel=.03): d, x = q; return struck.sustain(d, x, hz / (440 * 2 ** ((d['f_midi'] - 69) / 12)), sec(L), rel, r, False, min(d['at'], ms(14)))[:, 0]
    def bend(y, c): u = np.linspace(0, 1, len(y)); p = np.cumsum(2 ** (np.interp(u, *zip(*c)) / 1200)); return np.interp(p - p[0], np.arange(len(y)), y)
    lo, hi = note('reeds/Hohner-Special20_Normal_C4'), note('reeds/Hohner-Special20_Normal_G4')
    def honk(q, f, L, F, dr=2.2): y = nrm(bend(tone(q, f, L), [(0, -90), (.10, 0), (.72, -8), (1, -130)])); y = eq(y, *F); return fade(hp(tanh_sat(nrm(y) * .9, dr), 230, 2), .006, .03)
    A = [('hp', 260, .8), ('peak', 860, 1.3, 11), ('peak', 1750, 1.6, 8), ('hs', 4200, .7, -9)]; B = [('hp', 420, .8), ('peak', 1250, 1.2, 9), ('peak', 2700, 1.5, 8), ('hs', 6500, .7, -7)]; gap = lambda t: np.zeros(sec(t))
    G.put('horn_panadero', [st(np.concatenate([honk(lo, 392, .20, A), gap(.07), honk(lo, 390, .16, A), gap(.05), honk(lo, 440, .42, A)]), .25), st(np.concatenate([honk(lo, 392, .34, A), gap(.10), honk(lo, 389, .5, A)]), .25)], 'vendor', -17, min=5, max=170, note='bread tricycle bulb horn')
    G.put('whistle_heladero', [st(np.concatenate([honk(hi, 587, .17, B), gap(.05), honk(hi, 587, .17, B), gap(.06), honk(hi, 494, .62, B)]), .25), st(np.concatenate([honk(hi, 587, .15, B), gap(.05), honk(hi, 494, .75, B)]), .25)], 'vendor', -18, min=4, max=160, note='ice-cream tricycle: the vendor blows a small reed horn')
    P = {m: note(f'pipes/ocarina_{n}_sustain0', 200) for n, m in (('C5', 72), ('E5', 76), ('G5', 79), ('B5', 83))}
    def pipe(m, L, v):                                                                          # one tube of a pan pipe: ocarina tone plus the odd partials of a stopped pipe, the breath across the rim, a chiff at the start
        f = 440 * 2 ** ((m - 69 + r.normal(0, .10)) / 12); q = P[min(P, key=lambda k: abs(k + 12 - m))]; y = nrm(tone(q, f, L, .02)); n = len(y); t = T(n); e = np.minimum(1, t / .010) * np.clip((n / SR - t) / .03, 0, 1); w = r.standard_normal(n); ph = 2 * np.pi * f * t * (1 + .002 * np.sin(2 * np.pi * 5.2 * t)); y = y + (.12 * np.sin(3 * ph) + .035 * np.sin(5 * ph)) * e
        br = lambda c, Q, g: (lambda z: z / z.std() * g)(svf(w, min(c, 15000.), Q, 'bp')); return (y + (br(f, 3, .24) + br(3 * f, 2.5, .13) + bp(w, 1500, 9000, 1) * (.09 + .5 * np.exp(-t / .013))) * e * (1 + .3 * smooth_noise(n, 25, r))) * v
    def run(M, dt, last): y = np.zeros(sec(len(M) * dt + last + .3)); t = 0.; [(add_at(y, pipe(m, (d := dt * r.uniform(.85, 1.2) if k < len(M) - 1 else last) * 1.25, .55 + .45 * np.sin(np.pi * k / len(M)) ** .7), sec(t)), t := t + d) for k, m in enumerate(M)]; return trim(y, -40)
    up = [83, 84, 86, 88, 89, 91, 93, 95, 96, 98, 100]; G.put('whistle_afilador', [st(np.concatenate([run(up, .036, .10), run(up[::-1][1:] + [83], .042, .34)])), st(np.concatenate([run(up[::-1], .040, .12), gap(.05), run(up, .034, .30)])), st(run(up + up[::-1][1:-3], .038, .42))], 'vendor', -20, min=5, max=160, note='knife grinder: pan pipe slid up and down')
    H = [mono(sf.read(f'{R}/assets_src/audio/notes/handbells/HB_{k}.wav', always_2d=True)[0]) for k in (1, 2, 3)]; print('bells', [round(len(h) / SR, 2) for h in H], [round(struck.yin(h[ms(60):ms(460)], 200, 5000)) for h in H])
    H = [nrm(lead(trim(hp(signal.resample_poly(h, 160, 147), 250), -46), -20)) for h in H]
    def ring(h, n, dt, q=1.): y = np.zeros(sec(n * dt + 1.6)); [add_at(y, rs(h, q * (1 + .012 * (k % 2)))[:sec(1.5)] * np.linspace(1, 0, min(sec(1.5), len(rs(h, q * (1 + .012 * (k % 2)))))) ** .5, sec(k * dt + r.normal(0, .008)), (.75, 1.)[k % 2] * r.uniform(.85, 1.)) for k in range(n)]; return y
    G.put('bell_cart', [st(ring(H[0], 7, .19), .2), st(ring(H[1], 6, .22), .2), st(ring(H[2], 8, .17), .2)], 'vendor', -21, min=4, max=110, note='hand bell of a raspadilla or emoliente cart')


# ---------------------------------------------------------------- street, shop, gym: bells, printers, a cash machine, plates, a clock, drips, a ship
def street():
    G.put('bike_bell', [trim(c('168709', 0, 2.6, 200, 0, .001, .4)), trim(c('364806', 4.36, 6.5, 300, 10, .002, .5)), trim(c('364806', 9.06, 11.1, 300, 10, .002, .4)), trim(load('383594', 0, 2.2), -48, .003, .1, .4)], 'vehicle', -22, min=3, max=60)
    ding = src('192761', 1500, 0); ding = ding / np.abs(ding).max(); y = np.zeros(sec(2.4)); add_at(y, nrm(hp(load('413272', .45, 1.2), 80)), 0, .9); add_at(y, ding[sec(.05):], sec(.16), .34); add_at(y, rs(ding[sec(.12):], .98), sec(.52), .12); G.put('door_shop_open', [fade(y, .003, .4)], 'door', -24, min=2, max=30, note='wooden shop door with a little bell')
    y = np.zeros(sec(2.)); add_at(y, nrm(denoise(hp(load('426734'), 80), 12)), 0, 1.); add_at(y, ding[sec(.12):], sec(.36), .22); G.put('door_shop_close', [fade(trim(y), .003, .3)], 'door', -24, min=2, max=30)
    far = lambda x, k: (lambda m: fade(lp(np.pad(x, (0, sec(3.5))) * .5 + reverb(stereo(np.pad(lp(x, 1400, 1), (0, sec(3.5)))), make_ir('church', k), 1.).mean(1)[:m] * .55, 1500, 1), .05, 1.6))(len(x) + sec(3.5))      # across the bay
    G.put('ship_horn', [far(nrm(c('420716', .02, 5.7, 60, 8, .05, .4)), 5), far(nrm(c('261847', .15, 3.4, 70, 10, .05, .3)), 6), far(nrm(rs(c('420716', .02, 5.7, 60, 8, .05, .4), .84)), 7)], 'ambience', -28, min=120, max=4000, kbps=64, note='ship in the fog outside the bay; play very rarely')
    ev_ = [c('420221', a, a + d, 500, 14, .004, .03) for a, d in ((.838, .085), (1.03, .11), (1.612, .11), (2.31, .10), (4.545, .08))] + [c('399581', a, a + d, 500, 12, .004, .03) for a, d in ((2.165, .11), (2.475, .08), (2.815, .09))] + [c('410335', .52, .98, 250, 14, .004, .08)]
    G.put('drip', [room(x, 'carpark', .30, 40 + k, tail=1.4) for k, x in enumerate(ev_)], 'water', -34, min=1.5, max=25, note='single water drip in a hard space (tunnels, car parks)')


def shop():
    pr = lambda i, a, b: fade(trim(c(i, a, b, 150, 10, .004, .06)), .003, .05); G.put('receipt_print', [pr('345056', 0, 2.75), pr('345054', 3.05, 6.0), pr('345053', 2.5, 5.35)], 'foley', -31, min=1, max=10, note='thermal printer at the till'); G.put('printer', [fade(c('143290', 0, 7.25, 70, 8), .02, .1)], 'foley', -33, min=1.5, max=16)
    tone = lambda f, L, g=.25: g * fade(lp(np.sign(np.sin(2 * np.pi * f * T(sec(L)))) * .5 + .5 * np.sin(2 * np.pi * f * T(sec(L))), 5200, 1), .002, .012); r = np.random.default_rng(1271); clk = nrm(lp(c('386117', 0, .7, 120, 0), 3200, 1)); clk = clk * np.exp(-T(len(clk)) / .028)
    arm = lambda q: mix(.62, (0, rs(nrm(c('386172', .0, .5, 120, 0)), q), -7), (.30, rs(clk, .62), 0), (.335, rs(nrm(c('386173', .02, .5, 120, 0)), q * .9), -13)); G.put('turnstile', [fade(trim(arm(.8)), .002, .06), fade(mix(.9, (0, tone(1760, .09), 0), (.17, arm(.86), 0)), .002, .06)], 'ui_world', -25, min=1.5, max=25, note='2 = card accepted, then the arm turns')
    roll = nrm(c('388610', .02, 1.6, 150, 8, .02, .1)); fl = [nrm(trim(c('426224', a, a + .16, 300, 10, .002, .04))) for a in _flaps('426224')]; y = np.zeros(sec(3.4)); add_at(y, tone(1180, .10), 0, 1.); add_at(y, tone(1570, .16), sec(.14), 1.)      # card read, rollers, notes counted one by one, shutter
    add_at(y, rs(roll, .92), sec(.42), .30); [add_at(y, rs(fl[int(r.integers(len(fl)))], r.uniform(1.5, 1.9)), sec(.72 + k * .092 + r.normal(0, .004)), r.uniform(.3, .55)) for k in range(12)]; add_at(y, rs(nrm(c('386172', 0, .45, 150, 0)), 1.15), sec(2.0), .16); add_at(y, rs(clk, .8), sec(2.42), .55); add_at(y, tone(1570, .08), sec(2.7), 1.); G.put('atm_cash', [fade(trim(y), .003, .1)], 'ui_world', -27, min=1.2, max=14)
    x = src('417593', 200, 14); p = 1.0; n = sec(8 * p); G.put('clock_tick_loop', loopify(x[sec(3.9):sec(3.9) + n + sec(.2)], .2), 'ui_world', -40, loop=True, min=.8, max=8, note='one tick a second')
    G.put('neon_buzz_loop', circ(lambda x: eq(x, ('hp', 100, .7), ('hs', 5000, .7, -9)), weave([c('341609', .8, 7.6, 60, 0, .02, .02)], 6., 1, 1.2, 1.2, 0, 5)), 'foley', -36, loop=True, min=1, max=9, note='sign transformer, 120 Hz')
    b = [c('392340', .69, 1.32, 120, 8, .004, .08), c('392340', 2.76, 3.05, 120, 8, .004, .08), c('334209', .06, .47, 120, 0, .004, .08), c('392340', 1.47, 2.0, 120, 8, .004, .1)]; ch = [c('175279', a, a + 1.1, 120, 10, .05, .2) for a in (2.0, 5.0, 8.2)]
    G.put('eat', [mix(1.9, (0, nrm(b[k]), 0), (.62, nrm(ch[k % 3]), -8)) for k in range(4)], 'foley', -30, min=1, max=9, note='a bite and some chewing')


def _flaps(i, n=5):
    x = src(i, 300, 10); on = sorted(onsets(x, 9, -26, .12), key=lambda a: -np.abs(x[a:a + sec(.1)]).max())[:n]; return [max(0, a / SR - .004) for a in on]


def gym():
    pl = nrm(c('386111', 0, .55, 150, 0, .0005, .2)); bar = nrm(c('386109', 0, .75, 200, 0, .0005, .3)); th = lp(nrm(mst('body_fall')[0]), 260, 2); r = np.random.default_rng(1281)
    stack = lambda q, g=1.: mix(.75, (0, rs(pl, q), 0), (r.uniform(.028, .05), rs(pl, q * r.uniform(1.05, 1.2)), -6), (r.uniform(.09, .13), rs(pl, q * r.uniform(.9, 1.1)), -12), (0, rs(bar, .42), -21), (.004, th, -3))
    G.put('gym_plates', [fade(stack(q), .0005, .1) for q in (.62, .70, .57, .78)], 'foley', -24, min=2, max=35, note='iron plates put down on iron plates')
    pull = lambda k: mix(1.35, *[(t, rs(nrm(c(i, a, a + .11, 150, 0, .002, .03)), .75 * r.uniform(.94, 1.06)), -13 + 4 * np.sin(np.pi * j / 9)) for j, (t, i, a) in enumerate((.02 + .072 * j, ('386172', '386173')[(j + k) % 2], (0, .085, .17, .25)[(j + k) % 4]) for j in range(10))], (.92, stack(.66 + .05 * k), -2)); G.put('gym_machine', [fade(pull(k), .002, .1) for k in range(3)], 'foley', -28, min=2, max=28, note='cable machine: weight goes up, comes down')
    x = src('243654', 60, 6); on = [a / SR for a in onsets(x, 7, -20, .15)]; a = min(on, key=lambda t: abs(t - .39)); b = min(on, key=lambda t: abs(t - 7.34)); G.put('treadmill_loop', loopify(level_ride(x[sec(a - .03):sec(b - .03 + .12)], 1.), .12), 'foley', -28, loop=True, min=2, max=22, note='somebody running on a treadmill')


# ---------------------------------------------------------------- a dog that wants something, a building about to give way, air
def animals():
    G.put('dog_whine', [c('118967', 1.8, 4.2, 180, 14, .02, .2), c('169142', .27, 1.42, 200, 14, .01, .1), c('169142', 2.36, 3.95, 200, 14, .01, .15), c('127111', 2.40, 4.0, 180, 16, .01, .12), c('208031', 14.15, 15.75, 200, 18, .02, .2)], 'animal', -27, min=2, max=30)


def ruins():
    g = lambda a, b, q: rs(c('73257', a, b, 50, 12, .05, .35), q); r = np.random.default_rng(1241); X = []                                                                          # hull of a ship groaning at its berth, slowed; a few heavy knocks from below
    th = [lp(nrm(mst('body_fall')[k]), 220, 2) for k in range(3)]
    for k, (a, b, q) in enumerate(((4.8, 6.0, .5), (8.9, 11.4, .66), (13.6, 15.6, .55), (16.4, 18.2, .5))):
        y = nrm(g(a, b, q)); y = np.pad(y, (0, sec(.4))); [add_at(y, rs(th[j % 3], .6), int(r.integers(0, max(1, len(y) - sec(.7)))), r.uniform(.12, .3)) for j in range(2)]; X.append(room(fade(tanh_sat(y, 1.4), .03, .4), 'carpark', .16, 3 + k, tail=.8))
    G.put('building_groan', X, 'explosion', -21, min=8, max=260, kbps=72, note='steel and beams under load before something gives way')


def combat():
    a, b, d, e = rs(c('389458', .06, .62, 120, 10, .01, .08), .8), rs(c('395357', .03, .55, 120, 10, .01, .08), .8), trim(c('60002', 0, 99, 200, 10)), trim(c('60007', 0, 99, 200, 10))
    G.put('bat_swing', [b, a, rs(b, .9), rs(a, 1.1)], 'combat', -28, min=1.5, max=18); G.put('blade_swing', [d, e, rs(d, 1.15)], 'combat', -31, min=1.5, max=14, note='bamboo cane through the air')


def gusts():
    """wind recorded with a bare microphone (CC0, 420296-420324): the middle half in brightness, neither rumble nor crackle"""
    ids = [str(k) for k in range(420296, 420325) if str(k) in fsd.index()]; fsd.fetch_many(ids); X = [x for x in (hp(load(i), 35) for i in ids) if len(x) > sec(1.1)]
    def cen(x): p = np.abs(np.fft.rfft(x)) ** 2; return np.sum(p * np.fft.rfftfreq(len(x), 1 / SR)) / np.sum(p)
    o = np.argsort([cen(x) for x in X]); return [X[k] for k in o[len(o) // 4:3 * len(o) // 4]]


def air():
    X = gusts(); r = np.random.default_rng(1251); n = sec(7.); hs = circ_noise(n, [200, 700, 1800, 4500, 10000], [-20, -4, 0, -7, -26], r) * np.clip(1 + .2 * circ_ctl(n, .9, r) + .12 * circ_ctl(n, 5, r), .3, 2)
    G.put('paraglider_wind_loop', circ(lambda x: eq(x, ('hp', 50, .7), ('ls', 180, .7, -4), ('hs', 5000, .7, -5)), weave(X, 7., 3, .8, 1.05, 5, 71)) + .30 * hs, 'air', -22, loop=True, min=2, max=60, kbps=80, note='air at the ears of the pilot; rate and volume follow airspeed')
    n = sec(6.); ws = circ_noise(n, [150, 500, 1400, 4000, 9000], [-14, -3, 0, -9, -28], r) * np.clip(1 + .12 * circ_ctl(n, 1.2, r), .5, 1.6)
    G.put('wind_car', circ(lambda x: eq(x, ('hp', 60, .7), ('ls', 180, .7, -5), ('hs', 5000, .7, -8)), weave(X, 6., 3, .72, .95, 3, 72)) + .28 * ws, 'tyre', -26, loop=True, min=2, max=30, kmhRef=100, note='air around the body of a car; volume with the square of the speed')


ALL = dict(street=street, shop=shop, gym=gym, guns=guns, doors=doors, vendors=vendors, animals=animals, ruins=ruins, combat=combat, air=air, car=car, small=small, house=house, body=body, tyres=tyres)
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if x in ALL]; G.only = a or None
    for k in (a or ALL): _CUR['src'] = set(); ALL[k](); print(k, 'ok', flush=True)
    G.save()
