import sys, numpy as np
from pick import load
P, T, tag, meta = load(sys.argv[1]); 
for node, mat in (('fender_fl', 'paint'), ('body', 'under')):
    k = np.array([t == (node, mat) for t in tag]); t = T[k]
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
    X = P[e]; r = np.hypot(X[..., 1] - .33, X[..., 2] - 1.35); m = (np.abs(r - .352) < .018).all(1) & (X[..., 0] > .7).all(1); L = np.linalg.norm(X[:, 0] - X[:, 1], axis=1); tang = L > .004
    a = np.degrees(np.arctan2(X[..., 1] - .33, X[..., 2] - 1.35)).mean(1)
    s = m & tang & (np.abs(r[:, 0] - r[:, 1]) < .004); o = np.argsort(a[s]); print(node, mat, s.sum()); print(np.round(np.stack([a[s][o], L[s][o] * 1000, r[s][o].mean(1) * 1000], 1)[::3], 1)[:60].tolist())
