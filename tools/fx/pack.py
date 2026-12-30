"""assets_src/fx/<name>.npz (bake.py, drops.py) → public/tex/fx/page<i>.gbin + public/tex/fx/flip.json.   Format: docs/formats/fx.md
pack.py [page …]   all pages, or only the given ones (the others stay as they are)"""
import os, sys, json, numpy as np, cv2, etcpak
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../common')); from gbin import write_gbin
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); CACHE = os.path.join(ROOT, 'assets_src/fx'); OUT = os.path.join(ROOT, 'public/tex/fx')
# page → [(flipbook, x, y, columns, frame list or None)]
SHIFT = {'muzzle': .96}  # the gas leaves at the left edge of the box: that edge is the pivot
PAGES = [[('billow', 0, 0, 8, None)], [('wispy', 0, 0, 8, None)], [('burst', 0, 0, 8, None)], [('fireball', 0, 0, 8, None)], [('flame', 0, 0, 8, None)], [('wisp', 0, 0, 16, None), ('muzzle', 0, 1024, 8, list(range(2, 62, 4))[:16]), ('drip', 0, 1536, 8, None)], [('splash', 0, 0, 8, None)], [('spray', 0, 0, 8, None)], [('strand', 0, 0, 8, None), ('strand2', 0, 512, 8, None), ('clump', 0, 1024, 8, None), ('clump2', 0, 1536, 8, None)]]
MIPS = 6
def soft(a, s):
    k = int(np.ceil(s * 3)) * 2 + 1; return cv2.GaussianBlur(a, (k, k), s)
def prep(name, frames=None):
    z = np.load(os.path.join(CACHE, name + '.npz')); d = z['data'].astype(np.float32); rect = z['rect'].astype(np.float32); n = len(d); T = np.arange(n) / max(1, n - 1); c = float(z['curve']) if 'curve' in z else 1.0; dur = float(z['dur']); t = dur * T ** (1 / c); dt = np.append(np.diff(t), t[-1] - t[-2])
    al = np.clip(d[..., 6:7], 0, 1); L = np.maximum(d[..., :6], 0); f = np.zeros_like(L); w = np.zeros_like(al)
    for i in range(n): f[i] = soft(L[i], .9); w[i] = soft(al[i], .9)[..., None] if soft(al[i], .9).ndim == 2 else soft(al[i], .9)
    L = np.where(w > 1e-4, f / np.maximum(w, 1e-4), 0) * al # path tracing noise goes, the silhouette stays
    heat = np.maximum(d[..., 7:8], 0); hw = rect[:, 2]; hh = rect[:, 3]; mv = np.stack([d[..., 8] * (dt / (2 * hw))[:, None, None], -d[..., 9] * (dt / (2 * hh))[:, None, None]], -1) * np.clip(al * 6, 0, 1); 
    for i in range(n): m = np.clip(al[i] * 6, 0, 1)[..., 0]; b = soft(m, 5.0)[..., None]; mv[i] = np.where(b > 1e-3, soft(mv[i], 5.0) / np.maximum(b, 1e-3), 0) * np.clip(b * 4, 0, 1)
    if frames is not None: st = frames[1] - frames[0]; L, al, heat, mv, rect = L[frames], al[frames], heat[frames], mv[frames] * st, rect[frames]
    g = float(np.percentile(L[L > .004], 99.95)) if (L > .004).any() else 1.0; hm = float(np.percentile(heat, 99.9)); hm = hm if hm > 1e-6 else 0.0; mm = float(np.percentile(np.abs(mv), 99.9)) + 1e-6
    A = np.concatenate([np.sqrt(np.clip(L[..., [0, 1, 2]] / g, 0, 1)), al], -1); B = np.concatenate([np.sqrt(np.clip(L[..., [3, 4, 5]] / g, 0, 1)), np.cbrt(np.clip(heat / hm, 0, 1)) if hm else np.zeros_like(heat)], -1)
    return dict(A=A, B=B, M=np.clip(mv / mm, -1, 1) * .5 + .5, rect=rect, gain=g, heat=hm, mv=mm, dur=dur, loop=bool(z['loop']) if 'loop' in z else False, floor=bool(z['floor']) if 'floor' in z else False)
def half(a): return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) * .25
def enc(job):
    a, bc5 = job; h, w = a.shape[:2]; u = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    if bc5: u = np.concatenate([u, np.zeros((h, w, 1), np.uint8), np.full((h, w, 1), 255, np.uint8)], 2)
    b = np.ascontiguousarray(u).tobytes(); return np.frombuffer(etcpak.compress_bc5(b, w, h) if bc5 else etcpak.compress_bc7(b, w, h), np.uint8)
def main():
    from sims import SIMS
    os.makedirs(OUT, exist_ok=True); only = [int(a) for a in sys.argv[1:]]; F = os.path.join(OUT, 'flip.json'); old = json.load(open(F)) if only else None; man = {'v': 1, 'size': 2048, 'mips': MIPS, 'pages': [], 'flip': {}}
    for pi, items in enumerate(PAGES):
        if only and pi not in only: man['pages'] += [q for q in old['pages'] if q['i'] == pi]; man['flip'].update({k: v for k, v in old['flip'].items() if v['page'] == pi}); continue
        PA = np.zeros((2048, 2048, 4), np.float32); PB = PA.copy(); PM = np.full((1024, 1024, 2), .5, np.float32); got = []
        for name, x0, y0, cols, frames in items:
            if not os.path.exists(os.path.join(CACHE, name + '.npz')): print('missing', name); continue
            q = prep(name, frames); n, H, W = q['A'].shape[:3]; got.append(name)
            for i in range(n):
                r, c = divmod(i, cols); y = y0 + r * H; x = x0 + c * W; PA[y:y + H, x:x + W] = q['A'][i]; PB[y:y + H, x:x + W] = q['B'][i]; PM[y // 2:(y + H) // 2, x // 2:(x + W) // 2] = half(q['M'][i])
            S = SIMS.get(name, {}); hf = float(q['rect'][-1, 3]); piv = 0.0 if S.get('floor', q['floor']) else float(S.get('pivot', q['rect'][0, 1])); R = q['rect'].copy(); R[:, 1] -= piv; R /= hf; R[:, 0] += SHIFT.get(name, 0)
            man['flip'][name] = dict(page=pi, x=x0, y=y0, w=W, h=H, cols=cols, frames=n, gain=round(q['gain'], 5), heat=round(q['heat'], 5), mv=round(q['mv'], 6), dur=q['dur'], loop=q['loop'], half=round(hf, 4), rect=[[round(float(v), 4) for v in r] for r in R]); print(name, 'page', pi, 'frames', n, 'gain %.3f heat %.3f mv %.4f half %.2f' % (q['gain'], q['heat'], q['mv'], hf))
        if not got: continue
        jobs = []; keys = []; a, b, m = PA, PB, PM
        for l in range(MIPS):
            jobs += [(a, False), (b, False)]; keys += [f'a.{l}', f'b.{l}']
            if l < MIPS - 1: jobs.append((m, True)); keys.append(f'm.{l}')
            a, b, m = half(a), half(b), half(m)
        with ProcessPoolExecutor(4) as ex: r = list(ex.map(enc, jobs))
        R = dict(zip(keys, r)); meta = {'kind': 'fxpage', 'size': 2048, 'mips': MIPS}; lo = {k: v for k, v in R.items() if not k.endswith('.0')}; hi = {k: v for k, v in R.items() if k.endswith('.0')}  # two files: small mips for the start, full size on demand
        n0 = write_gbin(os.path.join(OUT, f'page{pi}.gbin'), meta, lo, gz=True); n1 = write_gbin(os.path.join(OUT, f'page{pi}h.gbin'), meta, hi, gz=True); man['pages'].append({'i': pi, 'file': f'tex/fx/page{pi}.gbin', 'full': f'tex/fx/page{pi}h.gbin', 'bytes': [n0, n1]}); print('page', pi, got, '%.1f + %.1f MB' % (n0 / 1e6, n1 / 1e6), flush=True)
    json.dump(man, open(F, 'w'), separators=(',', ':'))
if __name__ == '__main__': main()
