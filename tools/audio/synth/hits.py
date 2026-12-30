"""Real single hits (CC0, notes.py) for the acoustic half of the drum kit in perc.py: cajon, congas, bongos, guiro, shakers, bells, snares, cymbals, toms, timpani ...
Every take is cut to its onset, levelled to the loudness of the model it replaces (so mixes keep their balance), sorted by the velocity it stands for and used in turn with a
little varispeed, so that repeated strokes never sound copied. Patterns, ghost notes and dynamics come from the scores. Without the bank the models play.

  hits.py build        -> assets_src/audio/notes/models/kit.npz and a table"""
import glob, json, math, os, re, sys, zlib
import numpy as np
if __package__ in (None, ''): sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))); __package__ = 'synth'
from .dsp import *
from .measured import N, MD, lufs
from .ensemble import mavg
from .struck import load, _play
S2, S3, S4 = 'Snare2_HitSN_v', 'Snare3M_HitSN_v', 'Snare4_HitSN_v'
# sound: g folder, lay [(velocity, file pattern)], r varispeed, dec extra damping (time constant s), hp/lp/hs tone, at: seconds from the start to the peak (swells), thr onset threshold
HIT = {
    'cajon': dict(g='cajon', lay=[(.40, 'hit2_pp|hit3_p_'), (.68, 'hit2_mp|hit3_mp'), (.95, 'hit2_f|hit3_f')]), 'cajon_slap': dict(g='cajon', lay=[(.45, 'hit1_mp'), (.72, 'hit1_f_'), (1., 'hit1_fff')]),
    'cajon_tap': dict(g='cajon', lay=[(.55, 'hit1_mp')], hp=230, dec=.05), 'cajon_heel': dict(g='cajon', lay=[(.6, 'hit3_p_')], dec=.05, lp=900),
    'conga': dict(g='conga', lay=[(.45, 'Conga_HitN_v2'), (.85, 'Conga_HitN_v3')], hs=4.), 'tumba': dict(g='conga', lay=[(.40, 'Tumba_HitN_v3'), (.85, 'Tumba_HitN_v4')], hs=4.), 'quinto': dict(g='conga', lay=[(.45, 'Quinto_HitN_v2'), (.85, 'Quinto_HitN_v3')], hs=4.),
    'conga_mute': dict(g='conga', lay=[(.45, 'Conga_HitN_v2'), (.85, 'Conga_HitN_v3')], dec=.035, r=1.03, hs=3.), 'conga_bass': dict(g='conga', lay=[(.7, 'Conga_HitFM_v2')], dec=.09), 'conga_tip': dict(g='conga', lay=[(.5, 'Conga_HitN_v2')], dec=.018, hp=180, hs=6.),
    'bongo_hi': dict(g='bongo', lay=[(.45, 'BongoH_Hit1_v2'), (.85, 'BongoH_Hit1_v3')], hs=3.), 'bongo_lo': dict(g='bongo', lay=[(.45, 'BongoL_Hit1_v2'), (.85, 'BongoL_Hit1_v3')], hs=3.), 'bongo_tip': dict(g='bongo', lay=[(.4, 'BongoH_HitMuted1_v2'), (.8, 'BongoH_HitMuted1_v3')], dec=.04, hs=4.),
    'timbal_hi': dict(g='snare', lay=[(.45, 'Snare2_HitNS_v4'), (.72, 'Snare2_HitNS_v5'), (.95, 'Snare2_HitNS_v6')], r=1.55, hs=9.), 'timbal_lo': dict(g='snare', lay=[(.5, 'Snare3M_HitNS_v4'), (.9, 'Snare3M_HitNS_v5')], r=1.35, hs=9.),
    'timbal_rim': dict(g='snare', lay=[(.5, 'Snare4_rimshot_v2'), (.9, 'Snare4_rimshot_v4')], r=1.30, dec=.25), 'cascara': dict(g='snare', lay=[(.7, 'Snare[23]M?_stick')], r=.92, dec=.07),
    'bell': dict(g='cowbell', lay=[(.5, 'Cowbell1_Normal_v2'), (.9, 'Cowbell1_Normal_v3')], hs=3.), 'bell_lo': dict(g='cowbell', lay=[(.5, 'Cowbell2_Normal_v2'), (.9, 'Cowbell2_Normal_v3')], hs=5.), 'bell_closed': dict(g='cowbell', lay=[(.5, 'Cowbell1_Muted_v2'), (.9, 'Cowbell1_Muted_v3')]),
    'guiro_long': dict(g='scrapes', lay=[(.7, 'guiro_long|gurio_long4')], thr=.12), 'guiro_down': dict(g='scrapes', lay=[(.7, 'guiro_short')], thr=.12, r=1.12), 'guiro_up': dict(g='scrapes', lay=[(.6, 'guiro_short[1-5]?')], thr=.12, r=1.32),
    'shaker': dict(g='shaker', lay=[(.5, 'LowFaster'), (.85, 'HighFaster')], thr=.10), 'maraca': dict(g='maraca', lay=[(.45, 'maraca[235]'), (.85, 'maraca[14]')], thr=.12), 'tamb': dict(g='tamb', lay=[(.4, 'tambourine_up'), (.8, 'tambourine_[Dd]own')], thr=.10),
    'clave': dict(g='claves', lay=[(.4, 'Claves1_Hit_v1'), (.65, 'Claves1_Hit_v2'), (.9, 'Claves1_Hit_v3')]), 'clap': dict(g='claps', lay=[(.4, 'Solo.*vl2'), (.65, 'Solo.*vl3'), (.9, 'Solo.*vl4')], thr=.2), 'claps': dict(g='claps', lay=[(.8, 'Clap_rr')]),
    'quijada': dict(g='vibraslap', lay=[(.8, '.')]), 'cajita': dict(g='woodblock', lay=[(.5, 'wood_click_mp|wood_click2_mp'), (.85, 'wood_click_f_')], r=.72), 'cajita_stick': dict(g='woodblock', lay=[(.5, 'wood_click_pp'), (.85, 'wood_click_f_')], r=1.),
    'snare': dict(g='snare', lay=[(.32, S2 + '5'), (.52, S2 + '6'), (.72, S2 + '7'), (.95, S2 + '9')], hs=5.), 'snare_tight': dict(g='snare', lay=[(.32, S2 + '5'), (.52, S2 + '6'), (.72, S2 + '7'), (.95, S2 + '9')], r=1.13, dec=.16, hs=6.),
    'snare_fat': dict(g='snare', lay=[(.4, S3 + '3'), (.65, S3 + '4'), (.9, S3 + '5')], hs=6.), 'snare_jazz': dict(g='snare', lay=[(.45, S4 + '4'), (.85, S4 + '5')], hs=4.), 'snare_lofi': dict(g='snare', lay=[(.52, S2 + '6'), (.8, S2 + '7')], r=.94, lp=6500, sat=1.6),
    'ghost': dict(g='snare', lay=[(.35, S2 + '3'), (.6, S2 + '5')], hs=2.), 'rim': dict(g='snare', lay=[(.7, 'Snare[34]M?_Xstick')], hs=2.),
    'hat': dict(g='hihat', lay=[(.38, 'HitC_v2'), (.65, 'HitC_v3'), (.92, 'HitC_v4')], hp=300), 'hat_half': dict(g='hihat', lay=[(.7, 'HitLoose')], hp=300), 'hat_open': dict(g='hihat', lay=[(.7, 'HitO_|HitOC')], hp=300, dec=.9), 'hat_pedal': dict(g='hihat', lay=[(.7, 'Close')], hp=300, thr=.15),
    'hat_lofi': dict(g='hihat', lay=[(.38, 'HitC_v2'), (.75, 'HitC_v3')], hp=500, lp=7500), 'hat_open_lofi': dict(g='hihat', lay=[(.7, 'HitLoose|HitOC')], hp=500, lp=7500),
    'ride': dict(g='cymbals', lay=[(.35, 'hit_stick_pp'), (.62, 'hit_stick_mp'), (.92, 'hit_stick_(mf|f)')], hp=180, L=3., dec=.75), 'ride_bell': dict(g='cymbals', lay=[(.4, 'hit_bell_p'), (.85, 'hit_bell_(mf|f1)')], hp=250, L=3., dec=1.), 'crash': dict(g='cymbals', lay=[(.5, 'Cymb1_hit_mp'), (.75, 'Cymb1_hit_f1'), (1., 'Cymb1_hit_fff')], hp=150, L=5.),
    'crash_dark': dict(g='cymbals', lay=[(.5, 'Cymb2_hit_m[pf]'), (.75, 'Cymb2_hit_f1'), (1., 'Cymb2_hit_fff')], hp=120, L=5.), 'splash': dict(g='cymbals', lay=[(.7, 'Cymb1_hit_f1')], hp=300, r=1.7, dec=.35, L=2.), 'cym_swell': dict(g='cymbals', lay=[(.8, 'cresc_(2s|1.5s|2.5s)')], hp=150, at=2.0, L=6.),
    'tom_hi': dict(g='toms', lay=[(.4, 'TomH_HitS_v2'), (.65, 'TomH_HitS_v3'), (.92, 'TomH_HitS_v4')], r=1.18, hs=4.), 'tom_mid': dict(g='toms', lay=[(.4, 'TomH_HitS_v2'), (.65, 'TomH_HitS_v3'), (.92, 'TomH_HitS_v4')], r=.90, hs=4.), 'tom_lo': dict(g='toms', lay=[(.4, 'TomL_HitS_v2'), (.65, 'TomL_HitS_v3'), (.92, 'TomL_HitS_v4')], hs=4.),
    'bombo': dict(g='bassdrum', lay=[(.3, '_v2'), (.5, '_v3'), (.75, '_v5'), (.98, '_v7')], L=2.5), 'triangle': dict(g='triangle', lay=[(.4, 'Hit_v1'), (.85, 'Hit_v2')], hp=400, L=3.), 'triangle_mute': dict(g='triangle', lay=[(.4, 'HitM_v1'), (.85, 'HitM_v2')], hp=400), 'chimes': dict(g='marktree', lay=[(.8, 'fastAsc|_asc1')], hp=500, L=5., thr=.1), 'chimes_down': dict(g='marktree', lay=[(.8, '_desc1')], hp=500, L=5., thr=.1),
}
_B = {}


def bank():
    if 'b' not in _B:
        p = f'{MD}/kit.npz'; _B['b'] = {}
        if os.path.exists(p) and not os.environ.get('GARUA_NO_MEASURED'):
            z = np.load(p)
            for k, L in json.loads(str(z['meta'])).items(): _B['b'][k] = [(v, z[i].astype(np.float64)) for v, i in L]
    return _B['b']


def available(name): return name in bank()


def cut(p, c):
    x = load(p, c.get('hp', 28)).mean(1); e = np.sqrt(mavg(x ** 2, 96)); pk = e.max(); L = sec(c.get('L', 1.6)); r = c.get('r', 1.)
    a = max(0, int(np.argmax(e > pk * c.get('thr', .05))) - ms(1.5)); fl = np.percentile(np.sqrt(mavg(x ** 2, 2400))[-min(len(x) // 5, SR // 3):], 20)
    if 'at' in c: q = int(np.argmax(np.sqrt(mavg(x ** 2, 4800)))); a = q - sec(c['at']); x = np.concatenate([np.zeros(max(0, -a)), x]); a = max(a, 0)                      # swells: the climax sits where the score expects it
    y = x[a:a + L].copy(); w = np.sqrt(mavg(y ** 2, 2400)); q = np.where(w > max(w.max() * 10 ** (-52 / 20), fl * 1.6))[0]; y = y[:min(len(y), q[-1] + ms(40))]
    if r != 1.: y = _play(np.stack([y, y], 1), 1., r, int(len(y) / r) - 4, 1e12, 1., np.zeros(0))[:, 0]
    if 'dec' in c: y = y * np.exp(-np.arange(len(y)) / (c['dec'] * SR))
    if 'lp' in c: y = lp(y, c['lp'], 1)
    if 'hs' in c: y = eq(y, ('hs', 1800, .7, c['hs']))
    if 'sat' in c: y = tanh_sat(y / np.abs(y).max(), c['sat'])
    k = min(len(y) // 3, ms(60)); y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)); y[:12] *= np.linspace(0, 1, 12); return y


def level(y, w=.15): y = np.concatenate([y, np.zeros(sec(.2))]); n = sec(w); return max(lufs(y[i:i + n], False) for i in range(0, max(1, len(y) - n), ms(20)))


def build():
    from . import perc
    os.makedirs(MD, exist_ok=True); A = {}; meta = {}
    for name, c in HIT.items():
        F = sorted(glob.glob(f"{N}/{c['g']}/*.wav")); ref = level(np.asarray(perc.REG[name](.7, np.random.default_rng(3)))); L = []; pk = []
        for v, rx in c['lay']:
            P = [p for p in F if re.search(rx, os.path.basename(p))]
            if not P: print('  nothing matches', name, rx)
            for p in P:
                y = cut(p, c); y = y * 10 ** ((ref - level(y)) / 20); pk.append(np.abs(y).max()); k = f'{name}_{len(L)}'; A[k] = y.astype(np.float32); L.append((v, k))
        meta[name] = L; print(f"{name:13s} {len(L):2d} takes, loudness {ref:6.1f}, peaks {min(pk):.2f}..{max(pk):.2f}, length {np.median([len(A[k]) for _, k in L]) / SR:.2f} s", flush=True)
    np.savez(f'{MD}/kit.npz', meta=json.dumps(meta), **A); print(len(meta), 'sounds', len(A), 'takes', round(os.path.getsize(f'{MD}/kit.npz') / 1e6), 'MB')


def one(name, vel, k, rng):
    """the k-th stroke of a sound"""
    L = bank()[name]; V = sorted({v for v, _ in L}, key=lambda q: abs(q - vel)); v0 = V[0]; Z = [x for v, x in L if v == v0]
    if len(Z) < 3 and len(V) > 1 and abs(V[1] - vel) < .30: Z = Z + [x for v, x in L if v == V[1]][:1]                                         # borrow a take of the neighbouring dynamic
    x = Z[(k + zlib.crc32(name.encode()) % 3) % len(Z)]; r = 2 ** (rng.normal(0, .16) / 12); y = _play(np.stack([x, x], 1), 0. + 1., r, int(len(x) / r) - 4, 1e12, 1., np.zeros(0))[:, 0]; sh = 8. * (vel - v0)
    if abs(sh) > .8: y = eq(y, ('hs', 2500, .7, float(np.clip(sh, -7, 4))))
    return y * (vel / .7) ** 1.25


if __name__ == '__main__': build()
