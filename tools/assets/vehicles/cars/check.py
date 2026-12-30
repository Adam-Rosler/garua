"""Contract check of the shipped files:  python check.py [id ...]    exit code 1 when something is wrong
sizes, LOD budgets, node names / hierarchy / pivots, winding vs normals, left-right mirroring, wheels on the ground, joints, JSON keys and value ranges"""
import os, sys, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.environ.get('CARS_ROOT') or os.path.abspath(HERE + '/../../../..'); sys.path.insert(0, ROOT + '/tools/common')
from gbin import read_gbin
from ship import VEH
from mats import MATS
V = os.environ.get('CARS_MODELS') or ROOT + '/public/models/vehicles/'; bad = []      # CARS_MODELS: check trial builds in another folder
NEED = 'body bonnet bumper_f bumper_r mirror_l mirror_r glass_windshield wheel_fl wheel_fr wheel_rl wheel_rr steering_wheel interior seat_fl seat_fr wiper_l light_head_l light_head_r light_tail_l light_tail_r light_brake light_ind_fl light_ind_fr light_ind_rl light_ind_rr light_reverse plate_f plate_r'.split()
CLOSED = 'door_fl door_fr glass_fl glass_fr glass_rear fender_fl fender_fr wiper_r'.split(); KEYS = 'id make model name class role mass dims bounds wheelbase track wheelRadius wheelWidth cg engine gears reverse final drive topSpeed accel brakeTorque steerMax suspension tyre drag frontalArea wheels seats doors windows joints lights exhaust hulls crumple paints sound spawnWeight price plates driver'.split()
def err(i, *m): bad.append(i); print('  !!', i, *m)
for cid in sys.argv[1:] or list(VEH):
    f = V + cid + '.gmdl'; meta, A = read_gbin(f); M = meta['models'][0]; J = json.load(open(V + cid + '.json')); N = M['nodes']; nm = [n['name'] for n in N]; mb = os.path.getsize(f) / 1e6; T = [l['tris'] for l in M['lods']]; pos, nr, nr16, uv, idx, col = (A[k] for k in ('pos', 'nrm', 'nrm16', 'uv', 'idx', 'col')); pos = pos.reshape(-1, 3); nr = nr.reshape(-1, 4)[:, :3] / 127.; n16 = nr16.reshape(-1, 4)[:, :3] / 32767.; uv = uv.reshape(-1, 2)
    if mb > 12: err(cid, 'file too big', mb)
    if not 45000 <= T[0] <= 90000 or T[3] > 800 or len(T) != 4 or sorted(T)[::-1] != T: err(cid, 'triangle budget', T)
    if len(N) > 64: err(cid, 'nodes', len(N))
    if sum(n.startswith('glass') for n in nm) > 15: err(cid, 'panes')
    if len(set(nm)) != len(nm): err(cid, 'double node names')
    miss = [n for n in NEED + ([] if cid == 'beach_buggy' else CLOSED) if n not in nm]
    if miss: err(cid, 'missing nodes', miss)
    if not ({'boot', 'tailgate'} & set(nm)) and cid != 'beach_buggy': err(cid, 'no boot / tailgate')
    W = []
    for k, n in enumerate(N):
        if n['parent'] >= k: err(cid, 'child before parent', n['name'])
        if n['r'] != [0, 0, 0, 1] and max(abs(np.array(n['r']) - [0, 0, 0, 1])) > 1e-6: err(cid, 'rest rotation', n['name'], n['r'])
        W.append(np.array(n['t'], float) + (W[n['parent']] if n['parent'] >= 0 else 0))
    if not all(np.isfinite(a.astype(float)).all() for a in (pos, uv, nr)): err(cid, 'NaN')
    if abs(np.linalg.norm(n16, axis=1) - 1).max() > 2e-3: err(cid, 'nrm16 length')
    names = [m['name'] for m in meta['materials']]
    for m in meta['materials']:
        if m['name'] not in MATS: err(cid, 'material', m['name'])
        if m['set'] and not os.path.exists(ROOT + '/public/' + m['set']): err(cid, 'texture missing', m['set'])
    lo, hi = np.full(3, 9.), np.full(3, -9.); flip = {}; bb = {}
    for li, l in enumerate(M['lods']):
        if li < 3 and 'maxDist' not in l: err(cid, 'maxDist', li)
        for p in l['prims']:
            t = idx[p['firstIndex']:p['firstIndex'] + p['indexCount']].reshape(-1, 3).astype(int)
            if t.max() >= p['vertexCount']: err(cid, 'index range', li, nm[p['node']])
            s = slice(p['baseVertex'], p['baseVertex'] + p['vertexCount']); X = pos[s] + W[p['node']]; n = nr[s]; fn = np.cross(X[t[:, 1]] - X[t[:, 0]], X[t[:, 2]] - X[t[:, 0]]); ar = np.linalg.norm(fn, axis=1); d = (fn * n[t].mean(1)).sum(1); w = float(ar[d < -.05 * ar].sum() / max(ar.sum(), 1e-12))      # normals that cancel out (thin tubes far away) have no side
            if w > .02 and ar.sum() > 2e-4: flip[(li, nm[p['node']], names[p['mat']])] = round(w, 3)
            if li == 0: lo, hi = np.minimum(lo, X.min(0)), np.maximum(hi, X.max(0)); q = bb.setdefault(nm[p['node']], [np.full(3, 9.), np.full(3, -9.)]); q[0] = np.minimum(q[0], X.min(0)); q[1] = np.maximum(q[1], X.max(0))
    if flip: err(cid, 'winding against normals (share of area)', flip)
    if abs(lo[1]) > .004: err(cid, 'does not stand on the ground', lo[1])
    if abs(lo - np.array(J['bounds']['min'])).max() > .002 or abs(hi - np.array(J['bounds']['max'])).max() > .002: err(cid, 'bounds')
    for n in bb:       # left / right: names, sides, mirror symmetry
        for a, b in (('_fl', '_fr'), ('_rl', '_rr'), ('_l', '_r'), ('_ql', '_qr'), ('_ml', '_mr')):
            if n.endswith(a) and n[:-len(a)] + b in bb and not n.startswith('wiper'):
                L, R = bb[n], bb[n[:-len(a)] + b]
                if (L[0] + L[1])[0] < 0: err(cid, n, 'is on the wrong side')
                if max(abs(L[1][0] + R[0][0]), abs(L[0][0] + R[1][0]), abs(L[0][1:] - R[0][1:]).max(), abs(L[1][1:] - R[1][1:]).max()) > .012 and n not in ('seat_fl', 'door_fl', 'door_rl'): err(cid, n, 'left / right differ', np.round(L[0] * [-1, 1, 1] - [R[1][0], *R[0][1:]], 3))
    for w in J['wheels']:
        k = nm.index(w['node']); c = (bb[w['node']][0] + bb[w['node']][1]) / 2
        if abs(W[k] - np.array(w['pos'])).max() > .002: err(cid, w['node'], 'hub', W[k], w['pos'])
        if abs(c[1:] - W[k][1:]).max() > .004: err(cid, w['node'], 'not centred on its axle', c, W[k])
        if (w['pos'][2] > 0) != (w['node'][6] == 'f'): err(cid, 'wheel front / rear')
    for j in J['doors'] + J['joints'] + J['windows']:
        if j['node'] not in nm or abs(W[nm.index(j['node'])] - np.array(j['pivot'])).max() > .002: err(cid, 'joint', j['node'])
        if abs(np.linalg.norm(j['axis']) - 1) > 2e-3: err(cid, 'axis', j['node'])
        if j['type'] == 'hinge' and j['node'].startswith('door'):      # the leaf must swing outwards
            a = math.radians(j['open']) * .3; ax = np.array(j['axis']); r = (bb[j['node']][0] + bb[j['node']][1]) / 2 - np.array(j['pivot']); r2 = r * math.cos(a) + np.cross(ax, r) * math.sin(a) + ax * (ax @ r) * (1 - math.cos(a)); s = 1 if j['node'][-1] == 'l' else -1
            if (r2 - r)[0] * s < .05: err(cid, j['node'], 'opens inwards')
    miss = [k for k in KEYS if k not in J]
    if miss: err(cid, 'JSON keys', miss)
    if len(J['paints']) < 8 and J['role'] == 'civil': err(cid, 'paints', len(J['paints']))
    if not .3 < J['cg'][1] < .9 or not 600 < J['mass'] < 2600: err(cid, 'mass / cg')
    for l in J['lights']:
        if l['node'] not in nm: err(cid, 'light node', l['node'])
    types = {l['type'] for l in J['lights']}; need = {'head', 'tail', 'brake', 'ind', 'reverse'} | ({'taxi'} if J['role'] == 'taxi' else set()) | ({'blue'} if J['role'] == 'police' else set())
    if need - types: err(cid, 'lamps', need - types)
    for h in J['hulls']:
        if not 8 <= len(h['points']) <= 26: err(cid, 'hull', h['name'], len(h['points']))
    print('%-17s %5.2f MB  tris %s  verts %d  nodes %d  mats %d  lamps %d' % (cid, mb, '/'.join(map(str, T)), len(pos), len(N), len(names), len(J['lights'])))
print('FAILED: ' + ', '.join(sorted(set(bad))) if bad else 'all checks passed'); sys.exit(1 if bad else 0)
