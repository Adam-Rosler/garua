"""python gtex_dump.py file.gtex map out.npy   -> top mip decoded RGBA uint8 (normal: z rebuilt)"""
import sys, os, numpy as np, texture2ddecoder as td
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../common')); from gbin import read_gbin
f, mp, out = sys.argv[1:4]; m, a = read_gbin(f); i = m['maps'][mp]; w, h = i['width'], i['height']; d = a[mp + '.0'].tobytes()
x = np.frombuffer((td.decode_bc5 if 'bc5' in i['format'] else td.decode_bc7)(d, w, h), np.uint8).reshape(h, w, 4)[..., [2, 1, 0, 3]].copy()
if 'bc5' in i['format']: n = x[..., :2] / 127.5 - 1; x[..., 2] = np.clip((np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1)) + 1) * 127.5, 0, 255); x[..., 3] = 255
np.save(out, x)
