"""The pieces of data/stream/patch.gbin (tools/world/holes.py --fix, mends.py) for the phone: ground in gaps, walls at cut edges, undersides, missing risers.
One place per 128 m cell, so that a street with forty small pieces costs one file and not forty.  tools/mobile/city.mjs names the cells by the same rule."""
import math, numpy as np
def cell(box): return f'patch_{math.floor((box[0]+box[3])/256)}_{math.floor((box[2]+box[5])/256)}'
def cells(meta, A):
    """[(id, box, groups, top, pos, nrm, idx)]; the floors come first in idx, top counts them"""
    by={}
    for d in meta['decks']: by.setdefault(cell(d['box']),[]).append(d)
    out=[]
    for key in sorted(by):
        P,N,floor,rest,nv=[],[],{},{},0
        for d in by[key]:
            v,n=d['v0'],d['vn']; P.append(A['pos'][v*3:(v+n)*3]); N.append(A['nrm'][v*4:(v+n)*4]); at=0
            for g in d['groups']:
                a,b=g['start'],g['start']+g['count']; I=A['idx'][d['i0']+a:d['i0']+b].astype(np.uint32)+nv; k=max(0,min(b,d['top'])-a)      # a group may be part floor, part not
                if k: floor.setdefault(g['surface'],[]).append(I[:k])
                if k<len(I): rest.setdefault(g['surface'],[]).append(I[k:])
            nv+=n
        idx,groups,top=[],[],0
        for part in(floor,rest):
            for s in sorted(part): q=np.concatenate(part[s]); groups.append(dict(surface=s,start=sum(map(len,idx)),count=len(q))); idx.append(q)
            if part is floor: top=sum(map(len,idx))
        pos=np.concatenate(P); q=pos.reshape(-1,3); idx=np.concatenate(idx)
        out.append((key,[round(float(v),2) for v in (*q.min(0),*q.max(0))],groups,top,pos,np.concatenate(N),idx.astype('u2' if nv<65535 else 'u4')))
    return out
