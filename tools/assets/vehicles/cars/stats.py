"""debug: triangles per material / node group before and after the LOD0 reduction"""
import os; os.environ["NUMBA_NUM_THREADS"] = "4"
import sys, numpy as np, pack, ship, collections
from kernel import *
cid = sys.argv[1]; c = ship.make(cid, 0); G = pack.grouped(c.m, 0); raw = collections.Counter(); lk = collections.Counter(); nd = collections.Counter()
for (n, m), (P, N, U, T, C) in G.items(): raw[m] += len(T); lk[m] += int((C[T][:, :, 4] > .4).all(1).sum()); nd[n] += len(T)
if len(sys.argv) > 2: pack.MIRROR = tuple(float(q) for q in sys.argv[2].split(","))
R = pack.reduce(G, 89000, keep=True, quiet=False); fin = collections.Counter(); nf = collections.Counter()
for (n, m), g in R.items(): fin[m] += len(g[3]); nf[n] += len(g[3])
print('raw', sum(raw.values()), 'final', sum(fin.values()), 'locked', sum(lk.values()))
for m, k in raw.most_common(): print('%-16s raw %6d  locked %6d  final %6d' % (m, k, lk[m], fin[m]))
print([(n, k, nf[n]) for n, k in nd.most_common(26)])
