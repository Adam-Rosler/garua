#!/usr/bin/env python3
"""Packs public/anim/human.gbin (raw int16 tracks, ~17 MB) for shipping: core.gbin (what the first seconds need) + rest.gbin (background).
usage: tools/.venv/bin/python tools/actors/pack_anim.py [--check]        --check only decodes the packed pair and compares it with the source
Run it after every rebuild of human.gbin (tools/assets/chars/build_anim.py). src/actors/clips.ts reads the packed pair and falls back to human.gbin.

Every clip is a run of tracks; a track is N values (one per frame) as second-order differences, zigzag coded, low bytes and high bytes in separate arrays:
  joints      54 x 3 or 4 components, 14 bit; the component that stays largest is left out (array `om`: 0-3 = left out, 4 = all stored)
  pelvis      3 x 0.1 mm
  root        x y z in 0.5 mm, yaw in 0.2 mrad       (only clips with bit 1 of `fl`)
  face        10 joints x (4 x 13 bit + 3 x 10 bit)  (only clips with bit 2 of `fl`)
"""
import sys, os, re, json, zlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, os.path.join(ROOT, 'tools', 'common'))
from gbin import read_gbin, write_gbin

# what must be there before the first picture: moving, standing, sitting, driving, one way to talk and to listen, falling
CORE = re.compile(r'''^([mf]_)?(walk_.*|run_.*|sprint.*|crouch.*|stairs_.*|wade|turn_.*|idle_neutral_0[12]|idle_breathe_02|idle_drunk_01|gestic_talk_neutral_01|gestic_listen_neutral_01|cell_phone_talk_01|cell_phone_textmessage
 |sit_chair_idle_neutral_01|sit_down_chair_01|sit_stand_up_chair_01|car_drive|car_steer_[lr]|car_passenger|moto_ride|moto_idle|moto_pillion|bike_ride|bike_idle|bike_coast|heli_fly|boat_steer
 |jump_start|jump_loop|jump_run|jump_run_loop|fall_loop|land_soft|land_hard|pivot_run|fight_idle)$'''.replace('\n', '').replace(' ', ''))

def zigzag(d): d = d.astype(np.int32); return ((d << 1) ^ (d >> 31)).astype(np.uint16)
def track(q):
    q = np.rint(q).astype(np.int32); d = q.copy(); d[1:] = q[1:] - q[:-1]
    if len(q) > 2: e = d.copy(); e[2:] = d[2:] - d[1:-1]; d = e
    if np.abs(d).max(initial=0) > 32767: raise ValueError('track out of range')
    return zigzag(d)

def main():
    src = os.path.join(ROOT, 'public/anim/human.gbin'); m, a = read_gbin(src); nj = len(m['joints']); rot = a['rot'].reshape(-1, nj, 4); pel = a['pelvis'].reshape(-1, 3); total = len(pel); seen = {}
    rs = a['root'].size // total; root = a['root'].reshape(-1, rs); nf = len(m.get('faceJoints', [])); face = a.get('face'); out = {0: [], 1: []}; ofs = {0: 0, 1: 0}; om = np.zeros((len(m['clips']), nj), np.uint8); clips = []
    for ci, c in enumerate(m['clips']):
        n = c['frames']; f0 = c['first']; key = (f0, n, bool(CORE.match(c['name'])))
        if key in seen:  # aliases share their data
            i = seen[key]; om[ci] = om[i]; clips.append({**{x: v for x, v in c.items() if x not in ('first', 'rotOfs', 'faceOfs')}, **{x: clips[i][x] for x in ('p', 'o', 'fl')}}); continue
        seen[key] = ci
        R = rot[f0:f0 + n].astype(np.float64); l = np.linalg.norm(R, axis=2, keepdims=True); l[l == 0] = 1; R = R / l; T = []
        for f in range(1, n): s = (R[f] * R[f - 1]).sum(-1) < 0; R[f][s] *= -1
        q = R * 8191; mn = np.where(np.abs(np.sign(q).sum(0)) == n, np.abs(q).min(0), 0); k = mn.argmax(1); ok = mn[np.arange(nj), k] > .3 * 8191  # the left out component must never change its sign
        for j in range(nj):
            t = q[:, j]
            if ok[j]:
                if t[0, k[j]] < 0: t = -t
                om[ci, j] = k[j]; T += [track(t[:, e]) for e in range(4) if e != k[j]]
            else: om[ci, j] = 4; T += [track(t[:, e]) for e in range(4)]
        T += [track(pel[f0:f0 + n, e] * 1e4) for e in range(3)]; fl = 0; X = root[f0:f0 + n]
        if rs == 3: X = np.stack([X[:, 0], X[:, 0] * 0, X[:, 1], X[:, 2]], 1)
        if np.abs(X).max(initial=0) > 1e-4: fl |= 1; T += [track(X[:, e] * 2000) for e in range(3)] + [track(X[:, 3] * 5000)]
        if c.get('faceOfs', -1) >= 0 and nf:
            fl |= 2; F = face[c['faceOfs']:c['faceOfs'] + n * nf * 7].reshape(n, nf, 7).astype(np.float64)
            for f in range(1, n): s = (F[f, :, :4] * F[f - 1, :, :4]).sum(-1) < 0; F[f, s, :4] *= -1
            for j in range(nf): T += [track(F[:, j, e] / 8) for e in range(4)] + [track(F[:, j, e] / 64) for e in range(4, 7)]
        part = 0 if key[2] else 1; b = np.concatenate(T); k2 = {x: v for x, v in c.items() if x not in ('first', 'rotOfs', 'faceOfs')}; k2.update(p=part, o=ofs[part], fl=fl); clips.append(k2); out[part].append(b); ofs[part] += b.size
    head = {k: v for k, v in m.items() if k != 'clips'}; head['clips'] = clips; head['packed'] = 1; head['src'] = {'bytes': os.path.getsize(src), 'clips': len(clips)}
    for part, name in ((0, 'core'), (1, 'rest')):
        s = np.concatenate(out[part]); arr = {'lo': (s & 255).astype(np.uint8), 'hi': (s >> 8).astype(np.uint8)}
        if part == 0: arr['om'] = om.reshape(-1)
        size = write_gbin(os.path.join(ROOT, f'public/anim/{name}.gbin'), head if part == 0 else {'packed': 1, 'src': head['src']}, arr, gz=True); fr = sum(c['frames'] for c in clips if c['p'] == part)
        print(f"{name}: {sum(1 for c in clips if c['p'] == part)} clips, {fr} frames, {size / 1e6:.2f} MB")

def check():
    m, a = read_gbin(os.path.join(ROOT, 'public/anim/human.gbin')); h, c0 = read_gbin(os.path.join(ROOT, 'public/anim/core.gbin')); _, c1 = read_gbin(os.path.join(ROOT, 'public/anim/rest.gbin')); raw = {c['name']: c for c in m['clips']}; nj = len(m['joints']); nf = len(m.get('faceJoints', [])); om = c0['om'].reshape(-1, nj)
    V = [d['lo'].astype(np.int32) | d['hi'].astype(np.int32) << 8 for d in (c0, c1)]; worst = {}; assert set(raw) == {c['name'] for c in h['clips']}, 'clip lists differ: pack again'
    for i, c in enumerate(h['clips']):
        r = raw[c['name']]; n = c['frames']; p = c['o']; S = V[c['p']]; assert n == r['frames'], c['name']
        def tr():
            nonlocal p; u = S[p:p + n]; p += n; d = u >> 1 ^ -(u & 1); o = np.zeros(n, np.int64); o[0] = d[0]
            if n > 1: o[1:] = d[0] + np.cumsum(np.cumsum(d[1:]))
            return o.astype(np.float64)
        q = np.zeros((n, nj, 4))
        for j in range(nj):
            k = om[i, j]
            for e in range(4):
                if e != k: q[:, j, e] = tr() / 8191
            if k < 4: q[:, j, k] = np.sqrt(np.maximum(0, 1 - (q[:, j] ** 2).sum(1)))
        P = np.stack([tr() * 1e-4 for _ in range(3)], 1); f0 = r['first']; R = a['rot'][r['rotOfs']:r['rotOfs'] + n * nj * 4].reshape(n, nj, 4) / 32767.; dot = np.abs((q * R).sum(2)) / np.linalg.norm(q, axis=2) / np.linalg.norm(R, axis=2); e = {'rot deg': np.degrees(2 * np.arccos(np.minimum(1, dot))).max(), 'pelvis mm': np.abs(P - a['pelvis'][f0 * 3:(f0 + n) * 3].reshape(n, 3)).max() * 1e3}
        X = np.zeros((n, 4)); X0 = a['root'][f0 * 4:(f0 + n) * 4].reshape(n, 4)
        if c['fl'] & 1: X = np.stack([tr() * 5e-4 for _ in range(3)] + [tr() * 2e-4], 1)
        e['root mm'] = np.abs(X - X0)[:, :3].max() * 1e3; e['root mrad'] = np.abs(X - X0)[:, 3].max() * 1e3
        for k, v in e.items():
            if v > worst.get(k, (0, ''))[0]: worst[k] = (v, c['name'])
    print('largest errors:', {k: (round(float(v), 4), n) for k, (v, n) in worst.items()}); assert worst['rot deg'][0] < .2 and worst['pelvis mm'][0] < .5
if '--check' in sys.argv: check()
else: main()
