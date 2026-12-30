#!/usr/bin/env python
"""Chooses the LODs of every prop by what is VISIBLE.
LOD0: simplifier settings x budgets, with and without normals fitted to the source (core.renormal), are compared with the untouched source mesh: overall at 640 px, and for the largest single spot that differs at 1000 px
from six sides.  The lightest one that passes both wins (12 400 triangles at most; a source that is light enough ships as it is).
Far levels: candidates (simplifier settings x triangle budgets, the levels written by build.py, masked proxies) are rendered with the
shipped textures next to LOD0 at the size they have on screen; a candidate may be used from the nearest distance at which its outline moves < DISP px and its colours stay within ERR (both relaxed up to 2x for things below 64 px).
If the first of them would take over later than 10 diagonals away, all candidates are tried again with normals fitted to LOD0.
Out of all (triangles, distance) pairs the chain with the fewest triangles drawn along a street is taken.   Needs build.py + pack.py + tex.py; pack.py again afterwards.
lodfit.py [--jobs 3] [--force] [--near] [--pack a,b] [id-regex ...]     --near: only choose LOD0 again and keep the far levels that still fit   ->  _work/props/<model>.lod.pkl   (switch distances hold for a 1440 px high image at 60 deg vertical fov)"""
import sys, os, re, math, json, time, pickle, argparse, traceback, numpy as np, cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import core as K, mats as M
from catalog import CAT, IDS
import build as B
from build import OUT, mname
VER='9'; F=1440/2/math.tan(math.radians(30)); BG=(.42,.47,.52); DISP,ERR,P97=.20,.040,.17; ZM=512
BUD=(.50,.36,.25,.17,.115,.078,.053,.036,.024,.016)
VAR=(dict(mode=1,wn=.25,wuv=.6),dict(mode=2,wn=.15,wuv=.5),dict(mode=2,wn=.05,wuv=1.3),dict(mode=2,wn=.10,wuv=.2,prune=True),dict(mode=1,wn=.10,wuv=.3,prune=True))
_R=None
def rr():
    global _R
    if _R is None:
        import sheet, glview as G
        _R=sheet.R.__new__(sheet.R); _R.V=G.View(ZM,ZM,shadow=768); _R.V.c.gc_mode='auto'; _R.keep=[]
    return _R
def items(r,g,col):
    R=rr(); out=[]; tm=g.tmat()
    for k,(node,mat) in enumerate(r['groups']):
        t=g.idx[tm==k]
        if not len(t): continue
        u,inv=np.unique(t,return_inverse=True); m=M.rec(mat); m['doubleSided']=bool(m['doubleSided'] or r['ds'].get((node,mat))); out.append((R.V.mesh(g.pos[u],g.nrm[u],g.uv[u],inv.reshape(-1,3),None if col is None else col[u]/255.),R.mat(m),None))
    return out
def free(it): [rr().V.free(q[0]) for q in it]
class Judge:
    """compares levels with LOD0 at a ladder of distances"""
    def __init__(s,p,r,g0,col0):
        s.r=r; lo,hi=np.array(r['lo']),np.array(r['hi']); s.c=(lo+hi)/2; s.D=float(np.linalg.norm(hi-lo)); m=p.mount or 'floor'
        s.views=((28,14),(-40,8),(5,20)) if m=='wall' else ((28,-20),(115,-12),(205,-35)) if m=='ceiling' else ((28,14),(118,6),(208,24)); s.a=items(r,g0,col0); s.ref={}
        d0=max(.8,2.7*s.D*F/1247); s.lad=[d0*1.22**k for k in range(40) if d0*1.22**k<max(500,d0*4)]
    def z(s,d): return int(np.clip(math.ceil(F/d*s.D*1.12/8)*8,16,ZM))
    def shot(s,it,d,yw,pt):
        y,q=math.radians(yw),math.radians(pt); eye=s.c+d*np.array([math.sin(y)*math.cos(q),math.sin(q),math.cos(y)*math.cos(q)]); z=s.z(d)
        rr().V.ss=1 if z>200 else 2; a=rr().V.render(it,eye,s.c,fov=2*math.degrees(math.atan(s.D*.56/d)),ground=None,radius=s.D*.7,size=(z,z),bg=BG,near=max(d-s.D,d*.02),alpha=True); return np.clip(a,0,1)
    def base(s,k):
        if k not in s.ref:
            o=[]
            for v in s.views:
                a=s.shot(s.a,s.lad[k],*v); w=a[...,3]; gx=np.abs(np.diff(w,axis=1,prepend=0)); gy=np.abs(np.diff(w,axis=0,prepend=0)); tv=float(np.hypot(gx,gy).sum()); o.append((cv2.GaussianBlur(a[...,:3],(0,0),.7),w,max(tv,1.)))
            s.ref[k]=o
        return s.ref[k]
    def score(s,it,k,quick=False):
        """(disp px, err, p97) worst of the views; quick: stop at the first view that fails"""
        o=[0,0,0]
        for (A,w,tv),v in zip(s.base(k),s.views):
            b=s.shot(it,s.lad[k],*v); wb=b[...,3]; df=np.abs(A-cv2.GaussianBlur(b[...,:3],(0,0),.7)).mean(2); u=np.maximum(w,wb); q=cv2.GaussianBlur(df,(0,0),1.)[u>.5]
            o=[max(o[0],float(np.abs(w-wb).sum()/tv)),max(o[1],float((df*u).sum()/max(u.sum(),1.))),max(o[2],float(np.percentile(q,97)) if len(q)>8 else 0.)]
            if quick and not s.ok(o,k): break
        return o
    def tol(s,k):
        """things of a few dozen pixels may differ more: factor 1 from 64 px on, 2 below 24 px"""
        return 1+float(np.clip((64-s.D*F/s.lad[k])/40,0,1))
    def ok(s,o,k): t=s.tol(k); return o[0]<=DISP*t and o[1]<=ERR*t and o[2]<=P97*t
    def cost(s,o,k): return max(o[0]/DISP,o[1]/ERR,o[2]/P97)/s.tol(k)
    def nearest(s,it,kmax):
        """smallest ladder index <= kmax at which the level is indistinguishable, or None"""
        if not s.ok(s.score(it,kmax,True),kmax): return None
        lo,hi=-1,kmax
        while hi-lo>1:
            m=(lo+hi)//2
            if s.ok(s.score(it,m,True),m): hi=m
            else: lo=m
        return hi
def thin(g,fol,keep,seed=4):
    """foliage: keep a share of the leaves and grow them around their base so that the cover stays"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    tm=g.tmat(); f=np.isin(tm,fol); _,w=np.unique(np.round(g.pos*2e4).astype(np.int64),axis=0,return_inverse=True); w=w.ravel(); I=w[g.idx[f]]; n=w.max()+1; e=np.r_[I[:,[0,1]],I[:,[1,2]]]; _,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False); lt=l[I[:,0]]; ids,inv=np.unique(lt,return_inverse=True)
    if len(ids)<24: return None
    t=g.pos[g.idx[f]]; A=np.bincount(inv,np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)); r=np.random.default_rng(seed); k=np.zeros(len(ids),bool); k[np.argsort(-r.random(len(ids))**(1/np.maximum(A/A.max(),1e-4)))[:max(8,int(len(ids)*keep))]]=True
    s=min(1.9,math.sqrt(A.sum()/A[k].sum())); K0=np.ones(len(g.idx),bool); K0[np.where(f)[0][~k[inv]]]=False; pos=g.pos.copy(); fv=np.unique(g.idx[f]); lv=l[w[fv]]; c=np.zeros((n,3)); cn=np.bincount(lv,minlength=n); c=np.stack([np.bincount(lv,g.pos[fv,q],minlength=n) for q in range(3)],1)/np.maximum(cn,1)[:,None]; pos[fv]=c[lv]+(g.pos[fv]-c[lv])*s
    u,i2=np.unique(g.idx[K0],return_inverse=True); return K.Geo(pos[u],g.nrm[u],g.uv[u],i2.reshape(-1,3),g.grp[u],g.groups)
def candidates(p,r,G):
    """[(Geo, label)] from LOD0 and, for composites with their own levels, from those"""
    g0=G[0]; T=g0.tris; fol=[i for i,(_,k) in enumerate(r['groups']) if M.rec(k)['shading']=='foliage']; own=callable(p.src) and len(G)>1 and r.get('gen'); out=[]
    def run(g,tag,buds):
        lv=[dict(v,target=max(8,int(T*b)),err=0) for v in VAR for b in buds if 8<=T*b<g.tris*.92]
        if not lv: return
        for l,(q,_) in zip(lv,K.simplify(g,lv)):
            if 6<=q.tris<=l['target']*1.5: out.append((q,f"{tag} m{l['mode']} wn{l['wn']} uv{l['wuv']}{' prune' if l.get('prune') else ''}"))
    run(g0,'L0',BUD)
    for i,g in enumerate(G[1:]): out.append((g,f'build{i+1}')); r.get('gen') and run(g,f'own{i+1}',BUD[3:])
    if fol:
        for kp in(.55,.32,.18):
            q=thin(g0,fol,kp)
            if q is not None: out.append((q,f'thin{kp}')); run(q,f'thin{kp}',BUD[2:])
    over=np.array(['#' in k for _,k in r['groups']]); res=[]
    for g,t in out:
        g=K.clampn(g,skip=fol)
        if over.any() and t[:5]!='build': v=over[g.grp]; d=float(np.clip(1.3*K.deviation(g0,g,2500)[0],.0002,.006)); g.pos[v]+=g.nrm[v]*d
        res.append((g,t))
    return res
VAR0=(dict(mode=1,wn=.25,wuv=.6),dict(mode=1,wn=.6,wuv=.2),dict(mode=0,wn=.3,wuv=.3),dict(mode=2,wn=.05,wuv=1.3),dict(mode=2,wn=.10,wuv=.2,prune=True),dict(mode=2,wn=.02,wuv=.05),dict(mode=2,wn=.8,wuv=.3))
ZN=1000; SPOT=180.
class Close:
    """the look from close by: ZN px, six sides from where a person can stand"""
    def __init__(s,p,r,src):
        lo,hi=np.array(r['lo']),np.array(r['hi']); s.c=(lo+hi)/2; s.D=float(np.linalg.norm(hi-lo)); s.d=s.D*F*1.12/ZN; m=p.mount or 'floor'
        s.views=((28,14),(-40,8),(0,22),(62,2),(-66,30),(12,-14)) if m=='wall' else ((28,-20),(115,-12),(205,-35),(298,-8),(70,4),(160,-55)) if m=='ceiling' else ((28,14),(118,6),(208,24),(298,10),(66,1 if m=='floor' else -14),(-20,50)); it=items(r,src,None); s.ref=[s.shot(it,v) for v in s.views]; free(it)
    def shot(s,it,v):
        global ZM
        z=ZM; ZM=ZN; y,q=math.radians(v[0]),math.radians(v[1]); eye=s.c+s.d*np.array([math.sin(y)*math.cos(q),math.sin(q),math.cos(y)*math.cos(q)]); rr().V.ss=1; a=rr().V.render(it,eye,s.c,fov=2*math.degrees(math.atan(s.D*.56/s.d)),ground=None,radius=s.D*.7,size=(ZN,ZN),bg=BG,near=max(s.d-s.D,s.d*.02),alpha=True); ZM=z; return np.clip(a,0,1).astype(np.float32,copy=True)
    def spot(s,it,stop=1e9):
        """largest connected patch that differs by more than .16, as the sum of its differences (px)"""
        w=0.
        for A,v in zip(s.ref,s.views):
            b=s.shot(it,v); d=cv2.GaussianBlur(np.abs(A[...,:3]-b[...,:3]).mean(2),(0,0),1.6); m=((d>.16)&(np.maximum(A[...,3],b[...,3])>.5)).astype(np.uint8); n,l=cv2.connectedComponents(m,connectivity=8)
            if n>1: w=max(w,float(np.bincount(l.ravel(),d.ravel(),minlength=n)[1:].max()))
            if w>stop: break
        return w
def soft(p): return p.mat in('stone','organic') or p.cat in('rocks','coast','plants','plant','rock') or p.pack in('rocks','coast')
def cost0(p,o): return max(o[0]/(1.3 if soft(p) else .40),o[1]/.035,o[2]/.15)
def fit0(p,r,g0,old=None):
    """LOD0 picked against the source mesh -> (Geo, info) or None when the source is light enough.  old: LOD0 of an earlier run, kept when it passes"""
    if r.get('gen') or r['src_tris']<=g0.tris: return None
    global ZM
    ps,_,_=B.gather(p); src=b=K.geo(ps); S0=(b.pos.max(0)-b.pos.min(0)).max(); cap=B.budget(p,S0); fol=[i for i,(_,k) in enumerate(b.groups) if M.rec(k)['shading']=='foliage']; assert b.groups==r['groups'],p.id
    top=max(cap,min(cap*1.8,12400)); top=top if fol else max(top,6000); lim=1e9 if fol else SPOT*3 if soft(p) else SPOT
    if b.tris>160000: b=K.simplify(b,[dict(mode=1,wn=.5,wuv=.6,target=90000,err=0)])[0][0]
    ref=src if src.tris<600000 else b; N=Close(p,r,ref); z=ZM; ZM=640; J=Judge(p,r,ref,None); J.lad=[J.D*F*1.12/640]
    def look(g,how,stop=1e9): it=items(r,g,None); o=J.score(it,0); c=cost0(p,o); w=N.spot(it,stop) if c<4 else 1e9; free(it); return dict(g=g,tris=g.tris,cost=c,o=o,spot=w,how=how,bad=max(c,w/lim))
    def done(q,was): free(J.a); info=dict(tris=q['tris'],how=q['how'],cost=round(q['cost'],2),spot=round(q['spot']),disp=round(q['o'][0],3),err=round(q['o'][1],4),p97=round(q['o'][2],3),was=was); return q['g'],info
    res=[look(old if old is not None else g0,'kept' if old is not None else 'build')]; was=[res[0]['tris'],round(res[0]['cost'],2),round(min(res[0]['spot'],1e6))]
    if old is not None and res[0]['bad']<=1.: ZM=z; return done(res[0],was)
    over=np.array(['#' in k for _,k in r['groups']]); C=None if fol else K.cloud(ref,int(min(600000,max(150000,top*40)))); buds=[f for f in(.5,.72,1.,1.35,1.8,2.4,3.2,4.2) if cap*f<=top*1.01]; buds=buds if cap*buds[-1]>top*.9 else buds+[top/cap]
    if old is not None: buds=[f for f in buds if cap*f>=min(old.tris*.95,top*.7)]        # the lighter ones failed last time
    lv=[dict(v,target=int(cap*f),err=0) for f in buds for v in VAR0 if cap*f<b.tris*.97]; ok=None; S=[]
    for (g,_),l in zip(K.simplify(b,lv) if lv else [],lv):
        if g.tris>l['target']*1.25 or g.tris<l['target']*.5 and g.tris<b.tris*.5: continue
        if over.any(): v=over[g.grp]; d=float(np.clip(1.3*K.deviation(b,g,2500)[0],.0002,.006)); g.pos[v]+=g.nrm[v]*d
        it=items(r,g,None); c=cost0(p,J.score(it,0)); free(it); S.append((l['target'],c,g,f"m{l['mode']} wn{l['wn']} uv{l['wuv']}{' prune' if l.get('prune') else ''}"))
    for t in sorted({q[0] for q in S}):
        for _,c,g,h in sorted([q for q in S if q[0]==t],key=lambda q:q[1])[:2 if C is not None else 1]:
            res.append(look(K.clampn(g,skip=fol),h+' clamp')); C is not None and res.append(look(K.renormal(g,C,skip=fol),h+' fitted'))
        if any(q['bad']<=1. for q in res[1:]): break
    if src.tris<=top*1.15: res.append(look(K.Geo(src.pos,src.nrm,src.uv,src.idx,src.grp,src.groups),'source'))
    good=[q for q in res if q['bad']<=1.]; ZM=z; return done(min(good,key=lambda q:(q['tris'],q['bad'])) if good else min(res,key=lambda q:q['bad']*(q['tris']/cap)**.35),was)
def chain(T0,P,Dm,ks):
    """P [(tris, dist, idx)] -> indices of the cheapest chain with k levels, k in ks: integral of drawn triangles over distance"""
    P=sorted(P,key=lambda q:(q[1],-q[0])); best=(1e30,[])
    def rec(i,T,d,acc,left,ch):
        nonlocal best
        if left==0:
            c=acc+T*max(Dm-d,0)
            if c<best[0]: best=(c,ch)
            return
        for j in range(i,len(P)):
            t,e,x=P[j]
            if t<T*.72 and e>=d*1.25: rec(j+1,t,e,acc+T*(e-d),left-1,ch+[j])
    for k in ks: rec(0,T0,0.,0.,k,[])
    return [P[j] for j in best[1]]
def second(one,C,cols,J,r,g0,col0,T0,cull):
    """everything above 500 triangles ships two far levels: add a cheaper one further out, or a heavier one at the same distance and the light one a little later"""
    t1,d1,i1=one; L=J.lad; k1=min(range(len(L)),key=lambda k:abs(L[k]-d1)); out=[]
    def level(i):
        g,t=C[i]
        if cols[i] is None and col0 is not None: cols[i]=np.full((len(g.pos),4),255,np.uint8) if t=='shell' else K.transfer(g,g0,col0)
        return items(r,g,cols[i])
    far=[k for k in range(k1+2,len(L)) if L[k]<max(cull*1.2,d1*4)]
    for i in range(i1-1,-1,-1):
        if C[i][0].tris>t1*.72 or not far: continue
        it=level(i); k=J.nearest(it,far[-1]); free(it)
        if k is not None: out.append((C[i][0].tris*max(cull-L[max(k,far[0])],1)+t1*(L[max(k,far[0])]-d1),C[i][0].tris,L[max(k,far[0])],i))
        if len(out)>=6: break
    if out: _,t,d,i=min(out); return [one,(t,d,i)]
    for i in range(i1+1,len(C)):
        if not t1/.72<C[i][0].tris<T0*.72: continue
        it=level(i); ok=J.ok(J.score(it,k1,True),k1); free(it)
        if ok: return [(C[i][0].tris,d1,i),(t1,L[min(k1+2,len(L)-1)],i1)]
    return [one]
def late(T0,dist,D):
    """the second level takes over far too late"""
    return T0>500 and dist[0]>10*max(D,.3)
def fit(p,force=False,near=False):
    f=f'{OUT}/{mname(p.id)}'; r=pickle.load(open(f+'.pkl','rb')); h=r['hash']+VER+'|'+str(len(r['gs'][0][3])); old=None
    if not force and os.path.exists(f+'.lod.pkl'):
        q=pickle.load(open(f+'.lod.pkl','rb'))
        if q['hash']==h and K.samebox(r,q): return q,True
        if near and q['hash'].split('|')[0][:-1]==r['hash'] and K.samebox(r,q): old=q
    t0=time.time(); geo_=lambda a,b,c,d,e: K.Geo(a.astype(float),b.astype(float),c.astype(float),d.astype(np.int64),e,r['groups']); G=[geo_(*q) for q in r['gs']]; f0=fit0(p,r,G[0],geo_(*old['g0']) if old else None); lo,hi=np.array(r['lo']),np.array(r['hi']); D=float(np.linalg.norm(hi-lo))
    if f0: G[0]=f0[0]; r['ds']=B.dsided(p,G[0],D,r['nodes'])
    g0=G[0]; T0=g0.tris; comp=callable(p.src); fol=any(M.rec(k)['shading']=='foliage' for _,k in g0.groups); col0=(B.vcol(p,g0,g0) if f0 else r['cols'].get(0)) if B.wants_ao(p,g0.groups,comp,fol) else None; pk=lambda g:(g.pos.astype(np.float32),g.nrm.astype(np.float32),g.uv.astype(np.float32),g.idx.astype(np.uint32),g.grp.astype(np.uint16)); base=dict(hash=h,g0=pk(g0),col0=col0,ds=r['ds'],lod0=f0[1] if f0 else None)
    if old:
        if f0 is None or f0[1]['how']=='kept': q=dict(old,hash=h,lod0=f0[1] if f0 else None); pickle.dump(q,open(f+'.lod.pkl','wb')); return q,False
        q=dict(old,**base); rr_=dict(r,groups=old.get('groups',r['groups'])); keep=not late(T0,old['dist'],D)
        if old['gs'] and keep:                                        # far levels stay when the first one still takes over in time
            J=Judge(p,rr_,g0,col0); g1=geo_(*old['gs'][0]); g1.groups=rr_['groups']; it=items(rr_,g1,old['cols'][0]); d=old['dist']; e1=d[1]*.75 if len(d)>1 else 1e9; k1=[k for k,x in enumerate(J.lad) if x<=min(e1,d[0]*1.6)]; k=J.nearest(it,k1[-1]) if k1 else None; free(it); free(J.a); keep=k is not None
            if keep: q['dist']=[round(max(J.lad[k],d[0] if J.lad[k]>d[0]*.8 else J.lad[k]),1)]+list(d[1:])
        if keep: pickle.dump(q,open(f+'.lod.pkl','wb')); return q,False
    far=None
    if p.far:
        ps,_,_=B.gather(p,0 if r.get('gen') else None); far=K.geo(K.xf(p.far(),B.gather.W)); ng=len(r['groups']); r=dict(r,groups=r['groups']+far.groups); far.grp=far.grp+ng; far.groups=r['groups']; base['groups']=r['groups']
    if T0<=160: q=dict(base,gs=[],dist=[r['dist'][-1]],cols=[],info=[]); pickle.dump(q,open(f+'.lod.pkl','wb')); return q,False
    J=Judge(p,r,g0,col0); C=candidates(p,r,G)+([(far,'shell')] if far is not None else []); C.sort(key=lambda c:c[0].tris); L=J.lad; kmax=next((k for k,d in enumerate(L) if d>=max(12,min(320,95*J.D))),len(L)-1); cols=[]; cull=r['dist'][-1]; pick,done=[],False
    while not done:
        best=kmax+1; pool=[]; near=[]; done=True; cols[:]=[None]*len(C)
        for i,(g,t) in enumerate(C):
            if best==0: break
            cols[i]=None if col0 is None else np.full((len(g.pos),4),255,np.uint8) if t=='shell' else K.transfer(g,g0,col0); it=items(r,g,cols[i]); s=J.score(it,best-1,True)
            if J.ok(s,best-1): k=J.nearest(it,best-1); best=k; pool.append((g.tris,L[k],i))
            elif best>kmax: near.append((J.cost(s,best-1),i))
            free(it)
        n=[1] if T0<=500 else ([3] if T0>4500 or J.D>1.6 else [2,3]); pick=[]
        if not pool and near: pool=[(C[i][0].tris,L[kmax],i) for _,i in sorted(near)[:1]]
        while n and not pick:
            pick=chain(T0,pool,min(max(cull,30),140),n); n=[n[0]-1] if n[0]>1 else []
        if late(T0,[q[1] for q in pick] or [1e9],D) and not any('fitted' in t for _,t in C):        # glossy things: try the levels with normals fitted to LOD0 as well
            cl=K.cloud(g0,60000); fo=[i for i,(_,k) in enumerate(r['groups']) if M.rec(k)['shading']=='foliage']; C=sorted(C+[(K.renormal(g,cl,skip=fo),t+' fitted') for g,t in C if t!='shell' and g.tris>80],key=lambda c:c[0].tris); done=False
    if T0>500 and len(pick)==1: pick=second(pick[0],C,cols,J,r,g0,col0,T0,cull)
    dist=[]; e=[]
    for t,d,i in pick: dist.append(round(d,1))
    dist.append(round(max(cull,(dist[-1] if dist else 0)*1.5),1))
    for t,d,i in pick: it=items(r,C[i][0],cols[i]); k=min(range(len(L)),key=lambda k:abs(L[k]-d)); s=J.score(it,k); free(it); e.append(dict(tris=t,at=round(d,1),how=C[i][1],px=round(J.D*F/L[k]),disp=round(s[0],3),err=round(s[1],4),p97=round(s[2],3),cost=round(J.cost(s,k),2)))
    free(J.a); q=dict(base,gs=[pk(C[i][0]) for _,_,i in pick],cols=[cols[i] for _,_,i in pick],dist=dist,info=e,secs=round(time.time()-t0,2),n=len(C)); pickle.dump(q,open(f+'.lod.pkl','wb')); return q,False
def one(a):
    i,force,near=a
    try: q,c=fit(IDS[i],force,near); return i,None,c,q['info'],q['dist'],q.get('secs'),len(q['g0'][3]),q['lod0']
    except Exception: return i,traceback.format_exc()[-1500:],False,None,None,None,0,None
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('ids',nargs='*'); ap.add_argument('--jobs',type=int,default=3); ap.add_argument('--force',action='store_true'); ap.add_argument('--near',action='store_true'); ap.add_argument('--pack'); ap.add_argument('-q',action='store_true'); a=ap.parse_args()
    L=[p for p in CAT if (not a.ids or any(re.fullmatch(x,p.id) for x in a.ids)) and (not a.pack or p.pack in a.pack.split(','))]; import multiprocessing as mp; t=time.time(); bad=0; n=0; W=[]; Z=[]
    def results():
        """a crash of the graphics driver takes its process with it: start a new pool for what is left"""
        import concurrent.futures as cf; left=[p.id for p in L]
        for turn in range(5):
            if not left: return
            with cf.ProcessPoolExecutor(min(a.jobs,len(left)),mp_context=mp.get_context('spawn'),max_tasks_per_child=60) as P:
                for f in cf.as_completed([P.submit(one,(i,a.force,a.near)) for i in left]):
                    try: q=f.result()
                    except cf.process.BrokenProcessPool: continue
                    left.remove(q[0]); yield q
            if left: print(f'a process died, {len(left)} props again',flush=True)
        for i in left: yield i,'process died five times',False,None,None,None,0,None
    if L:
        for i,err,c,info,dist,secs,T,l0 in results():
            n+=1
            if err: bad+=1; print('FAIL',i,err,flush=True); continue
            Z+=[(max(l0['cost'],l0['spot']/SPOT),i,l0)] if l0 else []; W+=[(x.get('cost',max(x['disp']/DISP,x['err']/ERR,x['p97']/P97)/(1+min(1,max(0,(64-x.get('px',64))/40)))),i,k+1,x) for k,x in enumerate(info)]
            if not a.q: print(('= ' if c else '+ ')+i,T,l0 and f"[{l0['how']} cost {l0['cost']} spot {l0['spot']} was {l0['was']}]",dist,' | '.join(f"{x['tris']}@{x['at']} {x['how']} d{x['disp']} e{x['err']} p{x['p97']}" for x in info),secs,flush=True)
            elif n%50==0: print(n,f'{time.time()-t:.0f}s',flush=True)
    print(f'{n} props, {bad} failed, {time.time()-t:.0f}s;  levels that miss the limits:'); [print(round(w,2),i,'LOD',k,x) for w,i,k,x in sorted(W,key=lambda q:-q[0]) if w>1.02]; print('LOD0 with a visible difference:'); [print(c,i,x) for c,i,x in sorted(Z,key=lambda q:-q[0]) if c>1.02]
