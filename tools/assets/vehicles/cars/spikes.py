"""debug: spikes.py <id>  -> chunks of body-shell parts that stick out of the theoretical skin (build glitches)"""
import os, sys; os.environ["NUMBA_NUM_THREADS"] = "4"
import numpy as np, ship
from kernel import *
np.set_printoptions(precision=3, suppress=True, linewidth=200)
OK = ('mirror', 'wiper', 'wheel', 'plate', 'seat', 'steering', 'interior', 'sign', 'lightbar', 'light_ind_m', 'antenna')
for cid in sys.argv[1:]:
    c = ship.make(cid, 0); n = 0
    for (node, mat), l in c.m.parts.items():
        if node.startswith(OK) or mat in ('chrome', 'steel', 'alu'): continue
        for k, q in enumerate(l):
            f = c.B.F(q['P'] * [1, 1, 1]); u_ = np.zeros(len(f), bool); u_[q['T'].ravel()] = True; f = np.where(u_, f, -1); m = f > .0065
            if m.any() and q['P'][m][:, 0].min() > -9:
                i = np.argmax(f); 
                if q['P'][i, 0] < 0: continue
                print('%-11s %-14s %-13s max %.1f mm  n=%d/%d  at' % (cid, node, mat, f.max() * 1e3, m.sum(), len(m)), q['P'][i], 'box', q['P'].min(0), q['P'].max(0)); n += 1
    print(cid, 'chunks', n)
