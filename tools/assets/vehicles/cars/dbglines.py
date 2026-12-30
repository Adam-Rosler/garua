"""debug: dbglines.py <car module> <chart letter> line line ... -> pairwise intersections of the snapped design lines ('bot'/'md0'/'md1' = ring chart bottom / centre lines)"""
import sys, importlib; from auto import *; from kit import snap
if __name__ == '__main__':
    M = importlib.import_module(sys.argv[1]); c = M.make(); L = lines(c); ch = dict(n=c.B.cN, q=c.B.cQ, p=c.B.cP, t=c.B.cT, w=c.cWS, b=c.cBL, h=c.cBN, r=c.cRT)[sys.argv[2]]; P = []
    for k in sys.argv[3:]:
        if k == 'nbot': a = np.linspace(0, ch.L, 500); z = np.interp(a, ch.a, ch.G[:, 1]); P.append(np.stack([a, np.array(val(c.B.bot, z)) + .012], 1))
        elif k in ('md0', 'md1'): s0 = 0. if k == 'md0' else ch.L; P.append(np.array([[s0, -1.], [s0, 2.]]))
        elif k == 'mid': P.append(mid())
        else: P.append(ch.proj(L[k]))
    for k, q in zip(sys.argv[3:], P): print(k.ljust(10), 'start', q[0].round(4), 'end', q[-1].round(4), 'nan', int(np.isnan(q).sum()))
    S = snap(P, .12); print('faces', [(round(f.area, 5), np.round(f.representative_point().coords[0], 3)) for f in polygonize(unary_union(S))])
    for i in range(len(S)):
        for j in range(i): x = S[i].intersection(S[j]); print(sys.argv[3 + j], 'x', sys.argv[3 + i], '-' if x.is_empty else [np.round(g.coords[0], 4).tolist() for g in (x.geoms if hasattr(x, 'geoms') else [x])][:4])
