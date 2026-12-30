"""Engine loops from a small physical model: firing order -> exhaust blow-down pulses + flow noise -> runner/pipe/muffler waveguides -> radiation,
plus intake pulses, combustion knock on block modes, valve train and gear orders. Every loop holds a whole number of 4-stroke cycles, so it is exactly periodic.
  engines.py [type ...]   -> masters + registry 'engines'"""
import sys
from lib import *
from numba import njit


@njit(cache=True, fastmath=True)
def _pipe(x, D, r, a, D2, r2, loss):
    """valve(closed)-to-open pipe with low-passed inverting reflection, followed by an expansion chamber (second delay)"""
    n = len(x); y = np.zeros(n); N = 8192; b = np.zeros(N); c = np.zeros(N); l1 = 0.0; l2 = 0.0; w = 0
    i1 = int(D); f1 = D - i1; i2 = int(D2); f2 = D2 - i2
    for i in range(n):
        q = b[(w - i1) % N] * (1 - f1) + b[(w - i1 - 1) % N] * f1; l1 += (q - l1) * a; v = x[i] - r * l1; b[w] = v
        p = c[(w - i2) % N] * (1 - f2) + c[(w - i2 - 1) % N] * f2; l2 += (p - l2) * loss; u = v - r2 * l2; c[w] = u
        y[i] = v * .35 + u * .65; w = (w + 1) % N
    return y


T = {
 # off = firing crank angles (deg of 720), pipe lengths in m, res = (Hz,Q,dB) body/exhaust colour, whine = orders of crank speed
 'i4':     dict(off=[0, 180, 360, 540], rpm=(820, 1900, 3300, 5400), run=.55, pipe=2.6, muf=.42, cut=(420, 1500), jit=(.13, .035), un=[1, .93, 1.05, .97], flow=.42, intake=.55, ihz=165, mech=.075, knock=0., whine=[(21, .010), (31.5, .006)], res=[(120, 1.2, 5), (260, 1.4, 3), (620, 1.2, 2)], ref='269771'),
 'v6':     dict(off=[0, 120, 240, 360, 480, 600], rpm=(700, 1700, 3000, 5200), run=.45, pipe=3.0, muf=.55, cut=(330, 1300), jit=(.09, .03), un=[1, .86, 1.06, .9, 1.08, .84], flow=.36, intake=.6, ihz=120, mech=.08, knock=0., whine=[(27, .006)], res=[(85, 1.1, 6), (190, 1.3, 4), (430, 1.2, 2)], ref='405322'),
 'diesel': dict(off=[0, 180, 360, 540], rpm=(790, 1400, 2300, 3600), run=.5, pipe=3.0, muf=.6, cut=(300, 800), jit=(.12, .05), un=[1, .9, 1.08, .95], flow=.3, intake=.35, ihz=110, mech=.22, knock=1.0, whine=[(17, .010), (44, .010)], res=[(95, 1.1, 5), (300, 1.2, 2), (1500, .9, 3)], ref='401552'),
 'bus':    dict(off=[0, 120, 240, 360, 480, 600], rpm=(620, 1050, 1550, 2150), run=.7, pipe=3.8, muf=.8, cut=(260, 700), jit=(.08, .035), un=[1, .92, 1.06, .95, 1.04, .9], flow=.35, intake=.5, ihz=70, mech=.20, knock=.9, whine=[(23, .012), (39, .009), (62, .006)], res=[(62, 1.0, 6), (150, 1.2, 4), (420, 1.0, 3), (1100, .9, 2)], ref='379381'),
 'moto1':  dict(off=[0], rpm=(1450, 3000, 5200, 8000), run=.0, pipe=.95, muf=.32, cut=(900, 3000), jit=(.12, .05), un=[1], flow=.55, intake=.5, ihz=230, mech=.20, knock=0., whine=[(13, .010)], res=[(140, 1.2, 4), (380, 1.3, 4), (1200, 1.0, 2)], ref=None),
 'moto2':  dict(off=[0, 270], rpm=(1250, 2900, 5200, 8600), run=.3, pipe=1.1, muf=.36, cut=(700, 2800), jit=(.10, .04), un=[1, .92], flow=.5, intake=.6, ihz=190, mech=.16, knock=0., whine=[(19, .009)], res=[(110, 1.1, 5), (310, 1.3, 3), (900, 1.0, 2)], ref='432304'),
}
NOTE = dict(i4='1.4-1.6 l petrol four (hatchbacks, taxis, sedans)', v6='3 l petrol six (SUV, sports)', diesel='2.4 l diesel four (combi, pick-up, van)', bus='7 l diesel six (micro, metropolitano, truck)', moto1='125-150 cc single (delivery, mototaxi)', moto2='650 cc parallel twin', ev='electric car')


def render(kind, rpm, load, seed=0, secs=3.4, lvl=0):
    k = T[kind]; rng = np.random.default_rng(seed + int(rpm) + int(load * 10)); N = max(6, int(math.ceil(secs * rpm / 120))); L = int(round(N * 120 / rpm * SR)); idle = lvl == 0
    # crank phase (cycles) with periodic speed ripple: torque pulses + slow hunting at idle
    t = np.arange(L) / L; ph = N * t; nf = len(k['off']); amp = .0022 if idle else .0006
    ph = ph + amp * np.sin(2 * np.pi * nf * N * t) + (0.018 if idle else .004) * circ_ctl(L, 1.6 if idle else 1.0, rng) / 1.0
    jit = k['jit'][0] if idle else k['jit'][1]; A = 1 + jit * rng.standard_normal((N, nf)); ang = 720.0; ex = np.zeros(L); fl = np.zeros(L); inn = np.zeros(L); kn = np.zeros(L); me = np.zeros(L)
    deg_ms = rpm * 6 / 1000.                                                # crank degrees per ms
    n1 = circ_noise(L, [30, 200, 1500, 8000, 20000], [-6, 0, 0, -8, -30], rng); p_on = .30 + .70 * load
    for c, off in enumerate(k['off']):
        u = ph - off / ang; cyc = np.floor(u).astype(int) % N; th = (u - np.floor(u)) * ang; a = A[cyc, c] * k['un'][c]
        tr = max(9., .55 * deg_ms); td = max(34., 2.2 * deg_ms); z = th / tr                 # blow-down: quick rise, exponential decay, then the piston pushes the rest out
        b = np.where(th < 235, (1 - np.exp(-z ** 1.7)) * np.exp(-th / td), 0); h = np.where(th < 215, np.sin(np.pi * np.clip(th / 215, 0, 1)) ** 2, 0)
        rar = np.where((th > 200) & (th < 330), np.sin(np.pi * (th - 200) / 130) ** 2, 0)
        p = a * (p_on * 1.25 * b + .22 * (.5 + .5 * load) * h - .10 * rar)
        ex += roll(p, k['run'] * (.72 + .22 * c) / 520.); fl += np.abs(p) ** 1.25 * n1 * (.75 + .5 * load)
        ti = (th - 340) % 720; q = np.where(ti < 230, np.sin(np.pi * np.clip(ti / 230, 0, 1)) ** 1.4, 0); inn -= a * q * (.25 + .75 * load)
        if k['knock']:                                                       # combustion rattle: short bursts on block modes, sharper at light load
            tk = ((th + 128) % 720) / deg_ms; e = np.where(tk < 9, np.exp(-tk / .62) * (1 - np.exp(-tk / .035)), 0); kn += a * (1 + .5 * rng.standard_normal(N)[cyc] * .5) * e
        for ofs, g in ((0, 1.), (15, .45), (228, .8), (352, .7), (585, .8)):                       # valves closing, injectors, chain
            tv = ((th - ofs - 7 * c) % 720) / deg_ms; me += g * np.where(tv < 6, np.exp(-tv / .30), 0) * (.7 + .3 * rng.random(N)[cyc])
    c1 = 520.; d1 = max(8, 2 * k['pipe'] / c1 * SR / 2); d2 = max(6, 2 * k['muf'] / c1 * SR)
    src = ex + k['flow'] * fl * (.35 if idle else .8); cut = k['cut'][0] + (k['cut'][1] - k['cut'][0]) * (.18 * lvl + .46 * load * (lvl > 0)); cut = max(200, cut)
    X = circ(lambda x: _pipe(x, d1, .62, .30, d2, .45, .5), src); X = circ(lambda x: lp(hp(x, 24, 1), cut, 1), X); X = circ(lambda x: lp(x, cut * 2.6, 2), X); X = np.diff(X, append=X[0]) * 14 + X * .30
    if load > .5 or idle: X = tanh_loop(X, 1.0 + 1.6 * load)
    I = circ(lambda x: bp(x, k['ihz'] * .62, k['ihz'] * 1.8, 1), inn) + .10 * circ(lambda x: bp(x, 500, 2600, 1), np.abs(inn) * n1); I = I / (np.abs(I).max() + 1e-9) * k['intake'] * (.25 + .9 * load) * (.5 if idle else 1)
    nz = circ_noise(L, [100, 1000, 4000, 9000, 18000], [-20, 0, 2, -4, -26], rng); M = circ(lambda x: bp(x, 1700, 6800, 1), me * nz); M = M / (M.std() * 4 + 1e-9) * k['mech'] * (1.1 if load < .4 else .75) * (.55 + .2 * lvl)
    K = 0
    if k['knock']:
        K = kn * nz * .7 + kn; K = circ(lambda x: sum(g * bp(x, f / 1.12, f * 1.12, 1) for f, g in ((760, .7), (1350, 1.), (1900, .95), (2700, .7), (3900, .45), (5600, .2))), K); K = K / (np.abs(K).max() + 1e-9) * k['knock'] * (.42 if idle else .34 * (1.15 - .35 * load))
    W = sum(g * np.sin(2 * np.pi * o * 2 * ph + rng.uniform(0, 6)) * (1 + .25 * circ_ctl(L, 6, rng)) for o, g in whole(k['whine'], N)) * (.5 + .5 * lvl) * (1.4 if load < .4 else 1)
    air = circ_noise(L, [40, 200, 900, 3000, 12000], [-6, 0, -2, -10, -30], rng) * (.010 + .012 * lvl) * (.6 + .8 * load)                       # fan and flow hiss
    X = X / (np.abs(X).max() + 1e-9); y = X * (.8 if load > .3 or idle else .5) + I * .8 + M + K + W + air
    if not idle and load < .3 and kind not in ('bus', 'diesel') and lvl >= 2:                      # overrun burble
        e = np.zeros(L)
        for _ in range(5 + 3 * lvl):
            i = rng.integers(0, L); m = ms(rng.uniform(14, 40)); e[(i + np.arange(m)) % L] += np.exp(-np.arange(m) / m * 5) * rng.uniform(.2, .7)
        y = y + .8 * circ(lambda x: lp(bp(x, 70, 900, 1), 1400), e * n1)
    y = circ(lambda x: eq(x, *[('peak', f, q, g) for f, q, g in k['res']], ('hp', 32, .7)), y)
    return y / (np.abs(y).max() + 1e-9), N * 120 / (L / SR), N


def whole(w, N): return [(round(o * 2 * N) / (2 * N), g) for o, g in w]


def roll(p, sec_):
    d = sec_ * SR; i = int(d); f = d - i; a = np.roll(p, i); return a * (1 - f) + np.roll(a, 1) * f


def tanh_loop(x, d): m = np.abs(x).max() + 1e-9; return np.tanh(x / m * d) / np.tanh(d) * m


def ev(rpm, load, seed=3, secs=3.4, idle=False):
    """8-pole motor + single reduction gear: electrical orders, inverter side-bands, gear mesh, bearing noise. idle = quiet pedestrian-alert chord (original)"""
    rng = np.random.default_rng(seed + int(rpm)); f = rpm / 60.; N = int(math.ceil(secs * f)); L = int(round(N / f * SR)); f = N * SR / L; ph = N * np.arange(L) / L + .002 * circ_ctl(L, .8, rng); y = np.zeros(L)
    if idle:
        for h, g in ((196, 1.), (294, .7), (392, .35), (588, .16)):
            m = round(h * L / SR); y += g * np.sin(2 * np.pi * m * np.arange(L) / L + rng.uniform(0, 6)) * (1 + .45 * np.sin(2 * np.pi * (2 + (h > 300)) * np.arange(L) / L + h))
        return (y + .25 * circ_noise(L, [60, 300, 1500, 9000], [-8, 0, -14, -40], rng)) / 4, rpm, N
    for o, g in ((8, .30), (16, .20), (24, .24), (48, .15), (72, .05), (11, .16), (33, .10)): y += g * (.22 + .50 * load) * np.sin(2 * np.pi * o * ph + rng.uniform(0, 6)) * (1 + .35 * circ_ctl(L, 14, rng))
    fc = 7200.
    for sb, g in ((-2, .05), (2, .05), (-4, .03), (4, .03)): m = round((fc + sb * 4 * f) * L / SR); y += g * load * np.sin(2 * np.pi * m * np.arange(L) / L)
    y += .42 * circ_noise(L, [40, 250, 1200, 5000, 14000], [-4, 0, -4, -12, -34], rng) * (.6 + .5 * load); y = circ(lambda x: eq(x, ('peak', 700, .8, 4), ('peak', 2200, 1., 3), ('hs', 6000, .7, -6)), y); return y / np.abs(y).max(), rpm, N


NAMES = ['idle', 'low', 'mid', 'high']


def build(kinds=None):
    G = Reg('engines'); G.only = kinds
    for kind in kinds or list(T) + ['ev']:
        rp = T[kind]['rpm'] if kind != 'ev' else (0, 2500, 6000, 11000)
        for j, nm in enumerate(NAMES):
            for load, ld in ((0., 'off'), (1., 'on')):
                if j == 0 and ld == 'on': continue
                if kind == 'ev': y, r, N = ev(rp[j] or 600, .25 if ld == 'off' else 1., idle=j == 0); r = r if j else 0
                else: y, r, N = render(kind, rp[j], .22 if j == 0 else (.10 if ld == 'off' else 1.), lvl=j); 
                if kind != 'ev' and T[kind]['ref'] and j == 0:                              # colour calibrated on a CC0 idle recording (spectrum only, nothing is sampled)
                    z = load_ref(T[kind]['ref']); y = match(y, z, .55)
                loud = {'idle': -27, 'low': -23, 'mid': -20.5, 'high': -18}[nm] + (-4 if ld == 'off' and j else 0) + (-7 if kind == 'ev' else 0) + (1.5 if kind in ('bus', 'moto1') else 0)
                G.put(f'eng_{kind}_{nm}' + (f'_{ld}' if j else ''), y, 'engine', loud, loop=True, min=4, max=160 if kind != 'ev' else 60, kbps=80, rpmRef=round(r, 2), engine=kind, layer=nm, throttle=ld if j else 'any', note=NOTE[kind])
    G.save()


def load_ref(i):
    x, sr = sf.read(fsd.fetch(i), always_2d=True); x = signal.resample_poly(x.mean(1), 160, 147); n = len(x); return x[int(n * .3):int(n * .8)]


def match(y, z, amt):
    f, p = signal.welch(z, SR, nperseg=4096); c = np.geomspace(50, 9000, 18); t = [(q, 10 * np.log10(p[(f > q / 1.25) & (f < q * 1.25)].mean() + 1e-14)) for q in c]
    return circ(lambda x: spec_eq(x, t, 50, 9000, amt, 9), y)


if __name__ == '__main__':
    build(sys.argv[1:] or None)
