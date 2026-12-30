#!/usr/bin/env python
"""public/anim/animals.gbin from the procedural animal clips.  usage: build_an_anim.py [class names…]  (named classes are recomputed, the others come from the cache of the last run; default: recompute all)"""
import os, sys, json, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'../../..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
import an_rig as AR; from gbin import write_gbin; WORK=os.path.join(ROOT,'assets_src/chars/build')
def classes():
    import an_dogs, an_clips; o={}
    for n in an_dogs.SPECS: R=an_dogs.rigs(n); R.name=n; o[n]=(R,lambda R: an_clips.quad_clips(R,'dog'))
    try:
        import an_cat
        for n in an_cat.SPECS: R=an_cat.rigs(n); R.name=n; o[n]=(R,lambda R: an_clips.quad_clips(R,'cat'))
    except ImportError as e: print('no cats',e)
    try:
        import an_birds
        for n in an_birds.SPECS: R=an_birds.rigs(n); R.name=n; o[n]=(R,an_birds.clips)
    except ImportError as e: print('no birds',e)
    return o
def cached(n,R,f,fresh):
    """clips of one class; classes that are not named on the command line come from the last run"""
    import pickle; p=os.path.join(WORK,f'anclips_{n}.pkl')
    if not fresh and os.path.exists(p): return pickle.load(open(p,'rb'))
    c=f(R); pickle.dump(c,open(p,'wb')); return c
def main(names):
    C=classes(); N=AR.STRIDE; rots,pel,root,meta=[],[],[],[]; first=0; sk={}; rep=[]
    for n,(R,f) in C.items():
        m=R.meta(); sk[n]=dict(rig=R.rig,joints=R.n,pelvisHeight=m['pelvisHeight']); 
        for c in cached(n,R,f,not names or n in names):
            F=len(c['rot']); q=np.zeros((F,N,4)); q[...,3]=1; q[:,:R.n]=AR.qnorm(c['rot']); P,_=AR.fk(R,c['rot'],c['pelvis']); feet=[R.ix[j] for j in(('paw_l','paw_r','toes_l','toes_r') if R.rig=='quad' else ('toes_l','toes_r'))]; m=dict(name=c['name'],skeleton=n,action=c['action'],frames=F,fps=c['fps'],dur=round((F if c['loop'] else F-1)/c['fps'],4),loop=bool(c['loop']),speed=round(c['speed'],4),dir=c.get('dir',[0,0]),rootEnd=[round(float(x),4) for x in c['rootEnd']],tags=c['tags'],first=first,rotOfs=first*N*4)
            for k in('additive','events','hold','next','height','steps','stride','note','upperBody','wing'):
                if k in c: m[k]=c[k]
            if 'next' in m and not m['next'].startswith(n+'_'): m['next']=f"{n}_{m['next']}"       # always the full name of a clip
            if '_over' in c: rep.append((c['name'],c['_over']))
            rots.append(np.round(q*32767).astype(np.int16).reshape(-1)); pel.append(c['pelvis']); root.append(c['root']); first+=F; meta.append(m)
    M=dict(kind='anim',version=1,fps=30,joints=[f'j{i}' for i in range(N)],rigs={k:dict(joints=v[0],parents=v[1],mirror=AR.mirror(k)) for k,v in AR.RIGS.items()},skeletons=sk,frames=first,clips=meta)
    n=write_gbin(os.path.join(ROOT,'public/anim/animals.gbin'),M,dict(rot=np.concatenate(rots),pelvis=np.concatenate(pel).astype(np.float32),root=np.concatenate(root).astype(np.float32)),gz=True); print(len(meta),'clips',first,'frames',round(n/1e6,2),'MB'); print('over-reach',rep[:40])
if __name__=='__main__': main(sys.argv[1:])
