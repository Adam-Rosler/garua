"""Points of a room's mesh that are stuck into the floor (columns, walls and counters start a hand below it) see the open sky under the building when the light is baked:
the lowest part of a column in a dark hall then shines like a window. fix() gives them the light of the points above them in the same triangles.
Used by landmarks.py after the bake; `python tools/world/buried.py public/data/stream/lm` repairs files that exist (a second run changes nothing)."""
import gzip, json, struct, sys, glob, os, numpy as np
def once(groups, P_all, L_all, I_all, dark=60, deep=.35):
    """one pass. groups: [{kind, v, nv, i, ni}]; P_all metres, y up; L_all bytes (day, lamp, sky), changed in place. Returns the number of points per group"""
    out={}
    for k,q in enumerate(groups):
        if q['kind']!='int' or not q['ni']: continue
        P=P_all(q); L=L_all[q['v']:q['v']+q['nv']]; I=I_all[q['i']:q['i']+q['ni']].astype(int); I=I-q['v'] if I.max()>=q['nv'] else I; t=I.reshape(-1,3)
        E=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]],t[:,[1,0]],t[:,[2,1]],t[:,[0,2]]]); a,b=E[:,0],E[:,1]
        up=(P[b,1]>P[a,1]+.15)&(L[b,2]<=dark); W=np.zeros(len(P)); S=np.zeros((len(P),3)); np.add.at(W,a[up],1); np.add.at(S,a[up],L[b[up]].astype(float))
        c=np.flatnonzero((L[:,2]>dark)&(W>0))
        if not len(c): continue
        A,B,C=P[t[:,0]],P[t[:,1]],P[t[:,2]]; n=np.cross(B-A,C-A); ar=np.linalg.norm(n,axis=1); flat=np.flatnonzero((np.abs(n[:,1])>.95*ar)&(ar>1e-6)); A,B,C=A[flat],B[flat],C[flat]
        lo=np.minimum(np.minimum(A,B),C); hi=np.maximum(np.maximum(A,B),C); bad=[]
        for i in c:
            p=P[i]; w=np.flatnonzero((lo[:,0]<=p[0])&(hi[:,0]>=p[0])&(lo[:,2]<=p[2])&(hi[:,2]>=p[2])&(lo[:,1]>p[1]+.01)&(lo[:,1]<p[1]+deep)); hit=False
            for f in w:
                s=[(Y[0]-X[0])*(p[2]-X[2])-(Y[2]-X[2])*(p[0]-X[0]) for X,Y in((A[f],B[f]),(B[f],C[f]),(C[f],A[f]))]
                if min(s)>=-1e-6 or max(s)<=1e-6: hit=True; break
            if hit: bad.append(i)
        if bad: bad=np.array(bad); L[bad]=np.round(S[bad]/W[bad][:,None]).astype(L.dtype); out[k]=len(bad)
    return out
def fix(groups,P_all,L_all,I_all,**o):
    """until nothing is left: a point can hang on another buried one"""
    out={}
    for _ in range(6):
        r=once(groups,P_all,L_all,I_all,**o)
        if not r: break
        for k,n in r.items(): out[k]=out.get(k,0)+n
    return out
T=dict(f32='<f4',i8='i1',u8='u1',i16='<i2',u16='<u2',u32='<u4',f16='<f2')
def file(src,dst=None):
    raw=open(src,'rb').read(); z=raw[:2]==b'\x1f\x8b'; b=bytearray(gzip.decompress(raw) if z else raw); n=struct.unpack('<I',b[8:12])[0]; j=json.loads(b[16:16+n]); base=16+n
    A={k:np.frombuffer(memoryview(b),T[d['t']],d['n'],base+d['o']) for k,d in j['arrays'].items()}
    if 'light' not in A: return {}
    Q=A['pos'].reshape(-1,3); r=fix(j['meta']['groups'],lambda q:Q[q['v']:q['v']+q['nv']]/65535.*np.array(q['ext'])+np.array(q['min']),A['light'].reshape(-1,3),A['idx'])
    if r:
        d=dst or src; os.makedirs(os.path.dirname(os.path.abspath(d)),exist_ok=True); t=d+'.tmp'
        with open(t,'wb') as h: h.write(gzip.compress(bytes(b),9,mtime=0) if z else bytes(b))
        os.replace(t,d)
    return r
if __name__=='__main__':
    src=sys.argv[1]; dst=sys.argv[2] if len(sys.argv)>2 else None
    for f in sorted(glob.glob(src+'/*.gbin')):
        if f.endswith('_w.gbin'): continue
        r=file(f,dst and os.path.join(dst,os.path.basename(f)))
        if r: print(os.path.basename(f),'points under the floor:',sum(r.values()),r)
