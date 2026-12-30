"""Interface sounds and small foley made from our own instruments plus a few CC0 textures. build_extra.py [ui combat hands runtime]"""
import sys, glob
from lib import *
from lib import _CUR
from build_amb import mst
from synth.keys import Mallet
from synth.strings import nylon, body_ir
from synth.synths import FM
from synth import perc
G = Reg('extra'); T = lambda n: np.arange(n) / SR
S = lambda f, n, ph=0.: np.sin(2 * np.pi * (np.cumsum(np.broadcast_to(np.asarray(f, float), (n,))) / SR) + ph)


def mix(L, *ev):
    """[(t, x, gain_db)] -> array"""
    y = np.zeros(sec(L)); [add_at(y, mono(np.asarray(x)), sec(t), db(g)) for t, x, g in ev]; return y


def hd(x, L):
    """head of a sound with a natural fade instead of a hard cut"""
    y = x[:sec(L)].copy(); k = max(8, int(len(y) * .55)); y[-k:] *= np.linspace(1, 0, k) ** 1.6; return y


# ---------------------------------------------------------------- interface: thumb-piano, nylon string and little wooden box (cajita), all in A minor / C major so that any two sounds agree
def ui():
    r = np.random.default_rng(901); _k = {}
    def kal(m, L=.7, v=.7): i = Mallet(m, kind='kalimba'); i.note(0., m, L * .7, v); x = mono(i.render(sec(L))); return fade(x / (np.abs(x).max() + 1e-9) * v, .0005, .05)
    def nyl(m, L=1.2, v=.7, harm=False): i = nylon(m, 1.1); i.note(0., m, L * .8, v); x = mono(i.render(sec(L))); x = conv(x, body_ir('classical'))[:len(x)]; return fade(x / (np.abs(x).max() + 1e-9) * v, .0005, .08)
    def bel(m, L=.9, v=.6): i = FM(m, ops=[(1.0, .5, .9, .6), (3.0, .25, .5, .2)]); i.note(0., m, L * .5, v); x = mono(i.render(sec(L))); return fade(x / (np.abs(x).max() + 1e-9) * v, .001, .1)
    def box(v=.7, hi=True): x = mono(perc.REG['cajita_stick' if hi else 'cajita'](v, r)); return x
    def tick(f=2400, d=.006, v=1.): n = ms(24); return (S(f, n) * .6 + S(f * 1.52, n) * .3 + .25 * r.standard_normal(n)) * np.exp(-T(n) / d) * v
    def air(L, f1, f2, up=True): n = sec(L); u = np.linspace(0, 1, n); x = svf(r.standard_normal(n), f1 * (f2 / f1) ** u, 1.3, 'bp'); return x / np.abs(x).max() * np.sin(np.pi * u ** (1.6 if up else .6)) ** 1.5
    P = lambda id, x, lvl, **k: G.put(id, x, 'ui', lvl, min=1, max=1, **k); rm = lambda x, w=.12: room(x, 'small', w, tail=.25)
    P('ui_hover', [mix(.06, (0, tick(f, .0035), -6)) for f in (2300, 2450, 2200)], -40)
    P('ui_confirm', rm(mix(.9, (0, box(.6), -10), (0, kal(76, .5), -3), (.065, kal(81, .8), 0))), -30); P('ui_back', rm(mix(.8, (0, box(.5, False), -12), (0, kal(69, .5), -3), (.065, kal(64, .7), -1))), -32)
    P('ui_tab', rm(mix(.4, (0, tick(1700, .005), -6), (0, kal(76, .35), -6))), -36); P('ui_open', rm(mix(1.3, (0, air(.35, 500, 3200), -18), (.02, nyl(57), -5), (.08, nyl(64), -4), (.14, nyl(71), -3)), .2), -31); P('ui_close', rm(mix(1.1, (0, air(.3, 2800, 450, False), -18), (0, nyl(71, .6), -4), (.06, nyl(64, .7), -4), (.12, nyl(57, .9), -3)), .2), -33)
    P('ui_error', rm(mix(.5, (0, box(.8, False), -4), (0, kal(52, .4), -5), (0, kal(53, .4), -5), (.11, box(.8, False), -6), (.11, kal(52, .35), -7), (.11, kal(53, .35), -7))), -30)
    P('ui_toggle_on', rm(mix(.3, (0, tick(1500, .004), -6), (.045, kal(81, .25), -4))), -35); P('ui_toggle_off', rm(mix(.3, (0, tick(1500, .004), -6), (.045, kal(74, .25), -4))), -35); P('ui_slider', [mix(.05, (0, tick(f, .0025), -4)) for f in (1800, 1900)], -42)
    pap = [cut(load(371717), a, a + .5, .02, .15) for a in (1.6, 3.0)] if '371717' in fsd.index() else [air(.4, 3000, 6000)]; pap = [hp(p / (np.abs(p).max() + 1e-9), 600, 2) for p in pap]
    P('ui_map_open', rm(mix(1.3, (0, pap[0], -12), (.05, nyl(64, .8), -8), (.12, nyl(69, .8), -7), (.19, nyl(76, 1.), -6)), .15), -32); P('ui_map_close', rm(mix(.9, (0, pap[1 % len(pap)], -12), (.05, nyl(69, .6), -8), (.12, nyl(64, .7), -8)), .15), -34); P('ui_waypoint', rm(mix(1.2, (0, kal(81, .6), 0), (.09, kal(88, .9), -2), (.32, kal(88, .7), -14)), .2), -31)
    P('ui_notify', rm(mix(1.2, (0, bel(84), -2), (.11, bel(79), 0)), .2), -30); P('ui_message_in', rm(mix(.5, (0, kal(79, .3), -3), (.05, kal(84, .4), 0))), -31); P('ui_message_out', rm(mix(.5, (0, air(.18, 900, 4200), -14), (.03, kal(84, .3), -4), (.08, kal(79, .3), -5))), -34)
    c = mst('coins'); P('ui_cash_in', [mix(1.1, (0, c[k], -6), (.05, kal(81, .5), -4), (.12, kal(85, .5), -4), (.19, kal(88, .8), -3)) for k in (0, 2)], -30); P('ui_cash_out', mix(1.0, (0, c[1], -6), (.05, kal(76, .5), -5), (.14, kal(69, .7), -5)), -31)
    P('ui_pickup', rm(mix(.6, (0, box(.7), -6), (.02, kal(76, .3), -4), (.07, kal(83, .5), -2))), -31); P('ui_wheel_open', rm(mix(.5, (0, air(.25, 400, 1800), -12), (.02, box(.6, False), -5))), -35); P('ui_wheel_close', rm(mix(.45, (0, air(.2, 1600, 400, False), -12), (.03, box(.5, False), -8))), -36); P('ui_wheel_tick', [mix(.08, (0, box(.5), -3)) for _ in range(3)], -38)
    bom = lambda v=.8: mono(perc.REG['bombo'](v, r)); P('ui_objective', rm(mix(2.2, (0, bom(.6), -8), (0, nyl(64, 1.6), -5), (.16, nyl(71, 1.6), -4), (.32, nyl(76, 1.8), -3)), .3), -29); P('ui_checkpoint', rm(mix(1.1, (0, kal(79, .5), -2), (.10, kal(84, .9), 0), (0, box(.8), -8)), .15), -28)
    P('ui_count', rm(mix(.6, (0, kal(69, .5), 0), (0, box(.9, False), -6))), -26); P('ui_go', rm(mix(1.5, (0, kal(81, 1.2), 0), (0, kal(76, 1.2), -3), (0, kal(69, 1.2), -3), (0, bom(.9), -4)), .2), -24)
    n = sec(2.2); u = np.linspace(0, 1, n); w = (S(110 * 2 ** (1 / 12 * np.minimum(1, u * 2)), n) + .5 * S(220.5, n) + .35 * S(116.5, n)); w = tanh_sat(lp(w, 1500, 1), 1.8) * np.sin(np.pi * u ** .5) ** 1.2; P('ui_wanted_up', rm(mix(2.3, (0, w, -8), (0, bom(1.), -2), (.24, bom(.8), -5)), .35), -25); P('ui_wanted_down', rm(mix(2.2, (0, bom(.5), -8), (0, nyl(64, 1.8), -4), (.22, nyl(60, 1.8), -4), (.44, nyl(57, 1.6), -3)), .3), -30)
    hb = np.zeros(sec(60 / 66.)); [add_at(hb, fade(S(52 * np.exp(-T(sec(.22)) * 1.5), sec(.22)) * np.exp(-T(sec(.22)) / .06) * (1 - np.exp(-T(sec(.22)) / .004)), 0, .05), sec(t), g) for t, g in ((.03, 1.), (.27, .7))]; P('ui_heartbeat_loop', lp(tanh_sat(hb * 2, 1.4), 240, 1), -28, loop=True, note='66 bpm; raise playbackRate up to 1.6 with danger')
    P('ui_save', rm(mix(1.2, (0, kal(72, .5), -4), (.12, kal(79, .5), -4), (.24, kal(76, .9), -4)), .2), -33); a = air(1.0, 250, 5200); nr = nyl(64, 1.0)[::-1]; P('ui_switch', rm(mix(1.9, (0, a, -6), (.05, nr[:sec(.9)], -8), (.95, nyl(57, .9), -5), (.95, nyl(69, .9), -6), (.95, bom(.6), -8)), .25), -28, note='change between Maca and Teo')
    m = sec(1.1); u = np.linspace(0, 1, m); lo = S(330 * (.12 ** u), m) * (1 - u) ** .5 + .5 * svf(r.standard_normal(m), 3000 * (.05 ** u), 1.5, 'bp') * (1 - u); P('ui_slowmo_in', rm(lo, .2), -28); P('ui_slowmo_out', rm(fade(lo[::-1], .02, .05), .2), -29)
    P('ui_good', rm(mix(1.0, (0, box(.5), -12), (0, kal(72, .5), -4), (.075, kal(76, .5), -3), (.15, kal(79, .8), -1)), .15), -30, note='small success'); P('ui_bad', rm(mix(1.0, (0, box(.7, False), -6), (0, kal(64, .5), -3), (.11, kal(60, .5), -3), (.22, kal(57, .7), -2)), .15), -30, note='small failure')
    P('gate_pass', [rm(mix(.9, (0, air(.32, 700, 5200), -9), (.10, kal(q, .5), -3), (.16, kal(q + 7, .7), -1), (.10, box(.7), -9)), .2) for q in (76, 79, 81)], -27, note='through a race gate; variants rise')
    P('ui_unlock', rm(mix(2.0, *[(i * .075, kal(q, 1.0), -4 + i * .4) for i, q in enumerate((69, 72, 76, 79, 84, 88))]), .25), -28); P('ui_skill', rm(mix(1.6, *[(i * .09, nyl(q, 1.2), -5) for i, q in enumerate((57, 64, 69, 76))]), .2), -31)


# ---------------------------------------------------------------- combat details asked for by the runtime
def combat():
    r = np.random.default_rng(921)
    def whiz(k): n = sec(r.uniform(.16, .30)); u = np.linspace(-1, 1, n); f = r.uniform(1500, 2600) * 2 ** (-1.1 * np.tanh(u * 4)); x = svf(r.standard_normal(n), f, 5., 'bp') + .25 * S(f * 1.3, n); return fade(x * np.exp(-(u * 2.6) ** 2), .004, .02)
    G.put('bullet_whiz', [whiz(k) for k in range(6)], 'gun', -22, min=2, max=20, note='near miss, subsonic or ricochet fragment')
    def crack(k): n = ms(26); w = ms(r.uniform(.35, .6)); x = np.zeros(n); x[:w] = np.linspace(1, -1, w); x += r.standard_normal(n) * np.exp(-T(n) / .0016) * .35; y = room(hp(x, 700, 1), 'street', .22, 3 + k, tail=.28); return fade(y, 0, .06)
    G.put('bullet_crack', [crack(k) for k in range(4)], 'gun', -14, min=3, max=60, note='supersonic crack of a passing round')
    ca = mst('casing'); pl = mst('hit_plastic'); G.put('shell_drop', [mix(.7, (0, np.interp(np.arange(0, len(ca[k]) - 1, .62), np.arange(len(ca[k])), ca[k]), -4), (0, lp(hd(pl[k % len(pl)], .14), 3500), -8)) for k in range(4)], 'gun', -30, min=1, max=14, note='12 gauge hull')
    hm = mst('hit_metal'); G.put('mag_drop', [mix(.45, (0, lp(hd(hm[k], .32), 6000), -6), (0, hd(pl[k % len(pl)], .18), -3), (.11, hd(pl[(k + 1) % len(pl)], .16), -11)) for k in range(3)], 'gun', -29, min=1, max=16)
    clk = lambda f, d=.005: (lambda n: fade((S(f, n) + .6 * S(f * 1.71, n) + .7 * r.standard_normal(n)) * np.exp(-T(n) / d), 0, .004))(ms(40)); cl = mst('cloth')
    wc, kk, pw = mst('wood_crack'), mst('kick'), mst('punch_whoosh'); G.put('bat_hit', [mix(.5, (0, kk[k % len(kk)], -2), (0, hd(near(wc[k], .012), .2), -7), (0, modes(sec(.25), [410 * (1 + .04 * k), 980, 1730], [1, .6, .3], [.09, .05, .03]), -8)) for k in range(4)], 'combat', -20, min=2, max=40)
    G.put('blade_hit', [mix(.35, (0, lp(hd(kk[k], .28), 1800), -4), (0, hp(r.standard_normal(ms(30)), 2500, 1) * np.exp(-T(ms(30)) / .005), -14)) for k in range(3)], 'combat', -24, min=1.5, max=18)
    gb, fi = mst('glass_break_small'), mst('fire_ignite')[0]; G.put('molotov_ignite', [mix(2.4, (0, gb[k], -6), (.03, fi, -1), (.05, lp(r.standard_normal(sec(1.4)), 420, 1) * np.exp(-T(sec(1.4)) / .35) * .8, -4)) for k in range(2)], 'fire', -18, min=3, max=70)
    n = sec(5.); G.put('smoke_hiss', fade(eq(r.standard_normal(n), ('hp', 1500, .7), ('peak', 5200, 1., 6), ('hs', 11000, .7, -6)) * np.interp(np.arange(n) / SR, [0, .05, .4, 3., 5.], [0, 1, .8, .5, 0]), .01, .3), 'combat', -26, min=2, max=40)
    L = sec(1.); im = np.zeros(L); t = 0.
    while t < 1.: k = ms(r.uniform(.2, 1.1)); i = sec(t); m = min(k, L - i); im[i:i + m] += r.standard_normal(m) * r.uniform(.4, 1.); t += r.choice([1 / 60., 1 / 120.]) * r.uniform(.8, 1.2)
    G.put('stun_gun_loop', circ(lambda x: eq(x, ('hp', 900, .7), ('peak', 3200, 1., 6)), im), 'combat', -22, True, min=2, max=30, note='electric crackle')
    G.put('armor_hit', [mix(.3, (0, lp(hd(kk[k], .24), 900), 0), (0, hd(pl[k], .14), -9)) for k in range(3)], 'combat', -22, min=2, max=30)


def hands():
    r = np.random.default_rng(941); cl = mst('cloth')
    def crunch(k, L=.5, f=1700): n = sec(L); y = np.zeros(n); [add_at(y, bp(r.standard_normal(m := ms(r.uniform(3, 14))), f * r.uniform(.5, .9), f * r.uniform(1.8, 3.4), 1) * np.exp(-np.arange(m) / (m / 4)), sec(t), r.uniform(.3, 1.)) for t in np.sort(r.beta(1.4, 3., 46)) * (L - .05)]; return y
    def gulp(f): n = sec(.16); u = np.linspace(0, 1, n); return S(f * (1 + .9 * u ** 2), n) * np.sin(np.pi * u) ** 2 + .15 * lp(r.standard_normal(n), 900) * np.sin(np.pi * u)
    bc = mst('bottle_clink'); G.put('drink', [mix(1.8, (0, bc[k % 2][:sec(.2)], -16), (.25, gulp(190), -2), (.62, gulp(205), -2), (1.0, gulp(180), -3), (1.35, bp(r.standard_normal(sec(.35)), 700, 2800, 1) * np.hanning(sec(.35)), -18)) for k in range(2)], 'foley', -33, min=.8, max=7)
    clk = lambda f, d=.005: (lambda n: fade((S(f, n) + .6 * S(f * 1.71, n) + .7 * r.standard_normal(n)) * np.exp(-T(n) / d), 0, .004))(ms(40))
    G.put('phone_tap', [mix(.05, (0, clk(f, .002), 0)) for f in (900, 1050, 980)], 'phone', -42, min=.4, max=3); G.put('box_drop', [mix(.5, (0, lp(mst('hit_wood')[k], 1600), -2), (0, lp(r.standard_normal(sec(.12)), 300) * np.exp(-T(sec(.12)) / .03), 0), (.03, crunch(k, .2, 2400), -12)) for k in range(3)], 'foley', -25, min=1.5, max=25, note='cardboard parcel')


def runtime():
    """names that game code calls and that are made of parts of other recordings"""
    r = np.random.default_rng(981)
    sp = lambda x, q: np.interp(np.arange(0, len(x) - 1, q), np.arange(len(x)), x)
    def wh(L, f1, f2, q=1.1, pk=.5): n = sec(L); u = np.linspace(0, 1, n); x = svf(r.standard_normal(n), f1 * (f2 / f1) ** u, q, 'bp'); e = np.where(u < pk, (u / pk) ** 1.8, ((1 - u) / (1 - pk)) ** 1.4); return x / np.abs(x).max() * e
    G.put('whoosh', [wh(.28, 500, 1500), wh(.32, 650, 1200), wh(.25, 420, 1700)], 'foley', -30, min=1.2, max=18); G.put('whoosh_up', [wh(.55, 260, 2600, 1., .7), wh(.5, 300, 2200, 1., .7)], 'foley', -27, min=2, max=30); G.put('whoosh_down', [wh(.6, 2300, 220, 1., .35), wh(.55, 1900, 240, 1., .35)], 'foley', -27, min=2, max=30)
    co, cf = mst('canopy_open'), mst('canopy_flap'); fl = [cf[k % len(cf)] for k in range(8)]; y = np.zeros(sec(2.4)); add_at(y, co[0][::-1][:sec(.8)] * np.linspace(.3, 1, min(len(co[0]), sec(.8))), 0, .8); t = .35
    while t < 2.1: add_at(y, sp(fl[int(r.integers(8))], r.uniform(.8, 1.3)), sec(t), r.uniform(.4, 1.)); t += r.uniform(.07, .16)
    G.put('wing_collapse', fade(y[:sec(2.4)], .01, .3), 'air', -20, min=3, max=60, note='paraglider wing folding: loss of tension, fabric thrash')
    def dt(k): R_, C_ = (697, 770, 852, 941), (1209, 1336, 1477); return S(R_[k // 3], ms(90)) + S(C_[k % 3], ms(90))
    y = np.zeros(sec(1.25)); [add_at(y, fade(dt(k), .003, .006), sec(.02 + i * .135)) for i, k in enumerate((8, 2, 6, 1, 4, 7, 0, 5, 3))]; G.put('phone_dial', bp(y, 330, 3400, 2), 'phone', -36, min=.6, max=5, note='nine-digit number typed fast')
    k = [Mallet(9, kind='kalimba')]; [k[0].note(.09 * i, m, .8, .7 - .05 * i) for i, m in enumerate((69, 76, 81, 84, 88))]; x = mono(k[0].render(sec(2.2))); tw = room(x / np.abs(x).max(), 'chamber', .35, tail=.6); sh = mst('camera_shutter')[0]; G.put('ui_postal', mix(2.6, (0, hp(sh, 500, 1), -8), (.12, tw, 0)), 'ui', -28, min=1, max=1, note='collectible postcard found')
    st = mst('whistle_call'); G.put('whistle', st, 'foley', -20, min=4, max=90, note='two-finger whistle of the player (hailing taxis, calling)')
    G.put('melee_block', [mix(.3, (0, lp(hd(p, .28), 1400), -2), (0, hd(mst('cloth')[i], .28), -10)) for i, p in enumerate(mst('punch')[:3])], 'combat', -25, min=1.5, max=20); G.put('shove', [mix(.4, (0, mst('cloth')[i + 2][:sec(.35)], -4), (.03, lp(mst('body_fall')[i % 3][:sec(.18)], 900), -8)) for i in range(3)], 'combat', -27, min=1.5, max=18)


if __name__ == '__main__':
    A = dict(ui=ui, combat=combat, hands=hands, runtime=runtime); a = [x for x in sys.argv[1:] if x in A]; G.only = a or None
    for k in (a or A): _CUR['src'] = set(); A[k](); print(k, 'ok', flush=True)
    G.save()
