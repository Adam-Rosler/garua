"""Run the simulations of sims.py and bake them.   bake.py <name…|all> [--fast] [--preview dir]
1. solver → frames of 6-way light maps, opacity, heat, motion (render.SixWay), raw result cached as assets_src/fx/<name>.npz (not shipped)
2. pack.py turns the caches into public/tex/fx/*.gbin"""
import sys, os, time, argparse, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gpu import G; from fluid import Fluid; from render import SixWay, shade, fire_ramp; from look import sheet; from sims import SIMS
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); CACHE = os.path.join(ROOT, 'assets_src/fx')
def bbox(al, view, thr=.012):
    """alpha bounding box in metres (x0,x1,y0,y1) of one full view"""
    H, W = al.shape; ys, xs = np.where(al > thr)
    if not len(ys): return None
    cx, cy, hw, hh = view; return (cx + (xs.min() / W * 2 - 1) * hw, cx + ((xs.max() + 1) / W * 2 - 1) * hw, cy + (1 - (ys.max() + 1) / H * 2) * hh, cy + (1 - ys.min() / H * 2) * hh)
def run(g, S, fast=False, res=256, frames=64):
    n = S['n']; dx = S['dx']; loop = S.get('loop')
    if fast: k = .5; n = tuple(int(x * k) // 16 * 16 for x in n); dx = S['dx'] * S['n'][0] / n[0]; res = 128
    f = Fluid(g, n, dx, S['src'], floor=S['floor'], **S['prm']); r = SixWay(g, n, dx, S['sigma'], S.get('emit', '0.0')); W = n[0] * dx; H = n[1] * dx; full = (0, H / 2, max(W, H) / 2, max(W, H) / 2); tall = S.get('frame') == 'tall'
    RW = res // 2 if tall else res; RH = res; nf = frames + (16 if loop else 0); T = np.array([(i / (frames - 1)) for i in range(nf)]); c = S.get('curve', 1.0); times = S['t0'] + S['dur'] * np.where(T <= 1, T ** (1 / c), T); spp = 72 if fast else 384
    out = np.zeros((nf, RH, RW, 12), np.float32); rect = np.zeros((nf, 4), np.float32); t0 = time.time(); hmax = 0.0; f.advance(max(times[0], 1e-6)); ex = 0.0; ey = [1e9, -1e9]
    for i in range(nf):
        if i: f.advance(times[i] - times[i - 1])
        if tall: view = (0, H * .5, H * .25, H * .5); a = r.frame(f.S, f.V, view, RW, RH, spp=spp, alb=S['alb'], g=S['g'], seed=i + 1)
        elif 'crop' in S: cx, cy, hh = S['crop']; view = (cx, cy, hh, hh); a = r.frame(f.S, f.V, view, RW, RH, spp=spp, alb=S['alb'], g=S['g'], seed=i + 1)
        else:
            q = r.frame(f.S, f.V, full, 96, 96, spp=2, alb=.5, g=S['g']); b = bbox(q[..., 6], full)
            if b is None: b = (-.1, .1, full[1] - .1, full[1] + .1)
            # view box only grows, stays centred on the pivot axis; margins hold the soft edge
            ex = max(ex, abs(b[0]), abs(b[1])); ey = [min(ey[0], b[2]), max(ey[1], b[3])]; m = 2 * full[2] / 96 * 1.6
            if S['floor']: h = max(ex + m, (ey[1] + m) / 2); view = (0, h, h, h)
            else: c0 = S.get('cy', None); cy = (ey[0] + ey[1]) / 2; h = max(ex, (ey[1] - ey[0]) / 2) + m; view = (0, cy, h, h)
            a = r.frame(f.S, f.V, view, RW, RH, spp=spp, alb=S['alb'], g=S['g'], seed=i + 1)
        out[i] = a; rect[i] = view; hmax = max(hmax, float(np.percentile(a[..., 7], 99.7)))
        if i % 8 == 0: print(f"  {S['name']} {i:2d}/{nf} t={f.t:.4g} vmax={f.vmax:.2f} s={f.smax:.2f} T={f.tmaxv:.2f} view={view[2]:.2f} heat={hmax:.3f} {time.time() - t0:.0f}s", flush=True)
    if loop: # cross-fade the overlap so frame 63 → 0 is seamless
        o = out[:frames].copy()
        for i in range(16): k = (i + .5) / 16; k = k * k * (3 - 2 * k); o[i] = out[frames + i] * (1 - k) + out[i] * k
        out = o; rect = rect[:frames]
    return dict(data=out[:frames], rect=rect[:frames], heat=hmax, dur=S['dur'], loop=bool(loop), curve=S.get('curve', 1.0))
def preview(R, S, path, step=2, cols=8):
    d = R['data']; im = []; tint = S.get('tint', (1, 1, 1))
    for i in range(0, len(d), step): im.append(shade(d[i], tint=tint, heat=1 / max(R['heat'], 1e-6) * 3.2 if S.get('fire') else 0, ramp=fire_ramp if S.get('fire') else None, bg=(.10, .115, .14) if S.get('fire') else (.30, .37, .46)))
    sheet(im, cols, path)
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('names', nargs='+'); p.add_argument('--fast', action='store_true'); p.add_argument('--preview', default=None); p.add_argument('--nosave', action='store_true'); A = p.parse_args(); g = G(); os.makedirs(CACHE, exist_ok=True)
    for nm in (list(SIMS) if A.names == ['all'] else A.names):
        S = SIMS[nm]; R = run(g, S, A.fast)
        if A.preview: preview(R, S, os.path.join(A.preview, f'sim_{nm}.jpg'))
        if not (A.nosave or A.fast): np.savez(os.path.join(CACHE, nm + '.npz'), data=R['data'].astype(np.float16), **{k: v for k, v in R.items() if k != 'data'}); print('saved', nm, R['data'].shape)
