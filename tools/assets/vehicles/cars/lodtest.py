import sys, time; import sedan_puquio as S; from kernel import Q; import pack, pickle
c = S.make(); S.build(c); g = {k: pack.merge(l) for k, l in c.m.parts.items()}; print(sum(len(q[3]) for q in g.values()))
t = time.time(); r = pack.reduce(g, 88000, quiet=False); print(time.time() - t)
import collections; q = collections.Counter()
for (n, mt), l in r.items(): q[(n if not n.startswith(('door', 'wheel', 'seat_f', 'light_', 'fender', 'mirror', 'wiper')) else n[:-1] + '*', mt)] += len(l[3])
for k, v in q.most_common(40): print(v, *k, end=' | ')
print()
