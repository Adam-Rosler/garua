import sys, ship, pack; from kernel import *
for cid in sys.argv[2:]:
    c = ship.make(cid); P = ship.proxy(c); pack.write_gmdl(sys.argv[1] + cid + '_p.gmdl', cid, [P], dict(joints=c.joints), ao=False, budget=(1500,))
