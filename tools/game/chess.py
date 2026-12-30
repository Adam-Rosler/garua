"""python3 -I tools/game/chess.py   The chess set as single pieces: public/data/game/chess.gbin (pos f32, nrm f32, uv f32, idx u16 per piece).
Source: assets_src/props_ph/ph/chess_set (Poly Haven, CC0). Textures are the ones of ph:chess_set in public/tex/props_ph."""
import json, os, sys, numpy as np
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.join(R, 'tools/common')); from gbin import write_gbin
S = os.path.join(R, 'assets_src/props_ph/ph/chess_set'); g = json.load(open(S + '/chess_set.gltf')); B = open(S + '/chess_set.bin', 'rb').read()
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(B, t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
want = {'piece_%s_%s' % (p, c): c[0] + p[0].replace('k', 'n' if p == 'knight' else 'k') for p in ('rook', 'pawn', 'bishop', 'queen', 'king', 'knight') for c in ('white', 'black')}
arr, meta = {}, {}
for n in g['nodes']:
    nm = n['name']; key = 'board' if nm == 'board' else next((v for k, v in want.items() if nm == k or nm.startswith(k + '_0')), None)
    if not key or key in meta: continue
    P, N, U, I, o = [], [], [], [], 0
    for p in g['meshes'][n['mesh']]['primitives']:
        a = p['attributes']; q = acc(a['POSITION']); P.append(q); N.append(acc(a['NORMAL'])); U.append(acc(a['TEXCOORD_0'])); I.append(acc(p['indices']).ravel().astype(np.uint32) + o); o += len(q)
    P = np.concatenate(P).astype(np.float32); I = np.concatenate(I); assert P.shape[0] < 65536
    meta[key] = {'min': P.min(0).round(4).tolist(), 'max': P.max(0).round(4).tolist(), 'mat': 'board' if key == 'board' else ('white' if key[0] == 'w' else 'black')}
    arr[key + '_pos'] = P; arr[key + '_nrm'] = np.concatenate(N).astype(np.float32); arr[key + '_uv'] = np.concatenate(U).astype(np.float32); arr[key + '_idx'] = I.astype(np.uint16)
b = write_gbin(R + '/public/data/game/chess.gbin', {'kind': 'chess', 'pieces': meta, 'pitch': .0578881, 'top': .0173927}, arr, gz=True)
print(b // 1024, 'kB', {k: (len(arr[k + '_idx']) // 3, v['max'][1]) for k, v in meta.items()})
