"""python <car>.py out.gmdl [ao] [variant=..]  -> quick single-LOD build for look-dev"""
import sys, time
def run(M):
    import pack; t0 = time.time(); kw = dict(a.split('=') for a in sys.argv[2:] if '=' in a); c = M.make(**kw); c.dbg = sys.argv[1]+'.debug.png'; M.build(c); t = {}
    for k, l in c.m.parts.items(): t[k[0]] = t.get(k[0], 0) + sum(len(q['T']) for q in l)
    print('built', round(time.time() - t0, 1), c.m.tris(), sorted(t.items(), key=lambda q: -q[1])[:8]); pack.write_gmdl(sys.argv[1], c.id, [c.m], dict(joints=c.joints), ao='ao' in sys.argv, quiet=False); print('ok')
