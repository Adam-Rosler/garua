"""Species definitions: SPECIES[id] = dict(build=fn(variant)->model dict, variants=n, mats=fn, ...manifest facts)   python species.py id[:variants] ..."""
import sys, math, os, numpy as np; import facts
from geom import *; from trees import *; from atlas import load_cards; from model import material, write, ROOT
SPECIES={}
def species(id,variants,**kw):
    def w(f): SPECIES[id]=dict(id=id,build=f,variants=variants,**kw); return f
    return w
def leafmat(id,set=None,**k): return material(id+'_leaf',f'tex/veg/{set or id}.gtex','leaf',**k)
def barkmat(id,b,**k): return material(id+'_bark',f'tex/veg/bark_{b}.gtex','bark',**k)
def coremat(id,c=(.012,.020,.007)): return material(id+'_core',None,'bark',rough=1.,base=(*c,1.))
def flower_rid(cards,leaf,flow,pf=.6,ymid=None,top=1.,o0=.55):
    """leaf cards inside / low, flower cards at the lit tips"""
    L,F=cards.ids(leaf),cards.ids(flow)
    def f(P,J,tip,rng,cc,cr): o=np.linalg.norm((P-cc)/cr,axis=1); h=(P[:,1]-cc[1])/cr[1]; p=pf*np.clip((o-o0)/.35,0,1)*np.clip(.65+top*h,0,1); q=rng.random(len(P))<p; return np.where(q,np.array(F)[rng.integers(0,len(F),len(P))],np.array(L)[rng.integers(0,len(L),len(P))])
    return f
def boughs(cards,fl,share=.88):
    """bough cards of flowering plants for the far LODs and the heart of the crown: bough0 flowers, bough1 leaves only"""
    b=cards.ids('bough'); return dict(flow=b[0],leaf=b[1],cards=cards.ids('flow'),fl=fl,share=share)
def root(rng,c,rb,a,L,r,h,fork=.55):
    """surface root: leaves the trunk as a rounded ridge, wanders half buried, sometimes forks, and dives into the ground while it still has a body. c trunk foot, rb trunk radius, a heading, h height on the trunk"""
    l=L+rb*.5; n=max(8,int(l/.09)); t=np.linspace(0,1,n); g=a+np.cumsum(np.r_[0,rng.normal(0,.13,n-1)])*np.clip(t*3,0,1); st=np.stack([np.cos(g),0*g,np.sin(g)],1)*l/(n-1); p=np.asarray(c)+np.array([math.cos(a),0,math.sin(a)])*rb*.5+np.cumsum(st,0)-st[0]
    rr=r*(1.12-.62*t)*(1+.10*np.sin(t*rng.uniform(6,11)+rng.uniform(0,6))); p[:,1]=h*(1-t)**2.7-.42*rr-(rr+.05)*t**3.2+.012*np.sin(t*rng.uniform(7,12)); o=[(p,rr)]
    if fork and rng.random()<fork: i=int(n*rng.uniform(.30,.5)); o+=[(np.r_[p[i:i+1],q[0][1:]],q[1]) for q in root(rng,p[i]*np.array([1,0,1]),0.,g[i]+rng.choice([-1,1])*rng.uniform(.5,.95),L*rng.uniform(.4,.65),float(rr[i])*.80,max(float(p[i,1]+.42*rr[i]),0.),0)]
    return o
def broadleaf(id,v,seed,cards,trunk_h,dbh,crown_c,crown_r,nclump,clumpR=1.1,npt=34,stems=1,stem_spread=.35,scaffold=5,scaf_len=.45,scaf_ang=(28,50),D=.22,di=3.2,dk=.42,tip=.0055,trop=(0,.04,0),jit=.14,inertia=.4,lobes=None,ymin=-.62,shell=.45,cl_min=None,metres=1.2,noise=(.014,2.2,.7),roots=6,root_len=1.0,root_r=.16,root_h=.30,wob=.05,rsdf=.055,h=.035,k=.05,tris=(3000,950,260),card_rmax=.014,per=1.0,rid=None,scale=(.9,1.2),far=None,N0=2600,card=None,leaf=None,envelope=None,lean=.03,rmin=(.007,.022,.05),flare=1.35,extra=None,wood=None,smooth_it=3,name=None,ctr=None,keep=None,mats=None,fill=None,fillS=(1.15,1.6),flutes=0,trunk_path=None,rprof=None,flat=.75,scaf_droop=(-.1,.45),scaf_fork=0.,sway=.05,warp=(.14,1.25),minh=.75,meta=None):
    """generic tree: lobed crown of foliage clumps -> space colonisation -> pipe-model radii -> implicit trunk + tubes + leaf cards"""
    rng=np.random.default_rng(seed); T=Tree(id,rng); T.metres=metres; T.bark,T.leaf=mats or (T.bark,T.leaf); cc=np.asarray(crown_c,float); cr=np.asarray(crown_r,float)
    E=envelope(rng) if envelope else lobed(rng,cc,cr,**{'n':7,'ymin':ymin,'shell':shell,**(lobes or {})}); C=poisson(rng,E,cl_min or clumpR*1.15,nclump); A=clump_points(rng,C,clumpR*rng.uniform(.8,1.2,len(C)),npt,flat); A=A[A[:,1]>trunk_h*minh]
    P=[];par=[];sc=[]; le=rng.normal(0,lean,2)*trunk_h
    for q in range(stems):
        a=2*np.pi*(q/stems)+rng.uniform(0,1); o=np.array([math.cos(a),0,math.sin(a)])*(stem_spread if stems>1 else 0); top=np.array([le[0],trunk_h*rng.uniform(.92,1.08),le[1]])+o*rng.uniform(1.2,2.0); s_=trunk_path(rng) if trunk_path else stem(rng,o*.9,top,max(4,int(trunk_h/.25)),wob)
        for i,p in enumerate(s_): par.append(len(P)-1 if i else -1); P.append(p)
        tn=len(P)-1; ns=max(1,int(round(scaffold/stems)))
        for j in range(ns if scaffold else 0):
            b=a+2*np.pi*((j+rng.uniform(-.25,.25))/ns if stems==1 else rng.uniform(-.16,.16)*(1+j)); e=math.radians(rng.uniform(*scaf_ang)); d=np.array([math.cos(b)*math.sin(e),math.cos(e),math.sin(b)*math.sin(e)]); L=scaf_len*float(np.linalg.norm(cr))*rng.uniform(.75,1.1); att=tn-int(rng.integers(0,3)) if len(s_)>3 else tn; g=curve(P[att],d,L,max(3,int(L/D)),droop=rng.uniform(*scaf_droop),wob=wob*4,rng=rng); pr=att
            t_=np.linspace(0,1,len(g))[:,None]; g=g+sum(rng.normal(0,sway*L,3)*np.sin(np.pi*(k_+1)*t_)/(k_+1) for k_ in range(2))*np.array([1,.5,1]); g[:,1]=np.maximum.accumulate(g[:,1]+np.linspace(0,.10*L,len(g))); st_=len(P)
            for p in g[1:]: par.append(pr); P.append(p); pr=len(P)-1
            sc.append((st_,len(P)))
            if rng.random()<scaf_fork and len(P)-st_>5:   # early fork: limbs divide like real street trees, not like spokes
                i_=st_+int((len(P)-st_)*rng.uniform(.30,.6)); d_=norm(P[i_]-P[par[i_]]); sd=norm(np.cross(d_,norm(rng.normal(0,1,3)*np.array([1,.4,1])))); d_=norm(d_+sd*rng.uniform(.55,.95)+UP*.20); d_[1]=max(d_[1],.22); g=curve(P[i_],norm(d_),L*rng.uniform(.45,.7),max(3,int(L*.55/D)),droop=rng.uniform(*scaf_droop),wob=wob*4,rng=rng); pr=i_; st_=len(P)
                for p in g[1:]: par.append(pr); P.append(p); pr=len(P)-1
                sc.append((st_,len(P)))
    P0,p0=np.array(P),np.array(par); gen=lambda P,par,r:colonize(P,par,A,D=D,di=di,dk=dk,trop=trop,inertia=inertia,jit=jit,rng=r,seedable=max(1,int(trunk_h/.25)-1) if trunk_h>.6 else 0)
    if len(sc)>2:      # scaffolds that would carry almost nothing become thin hoops: drop them and grow again
        X,pa=gen(P0,p0,np.random.default_rng(seed+1)); w=np.ones(len(X)); 
        for i in range(len(X)-1,-1,-1):
            if pa[i]>=0: w[pa[i]]+=w[i]
        L=np.array([w[q[1]-1] for q in sc]); keep_=np.argsort(-L)[:max(2,int((L>.50*L.max()).sum()))]; dead=np.zeros(len(P0),bool)
        for j,q in enumerate(sc):
            if j not in keep_: dead[q[0]:q[1]]=True
        for i in range(len(p0)): dead[i]|=p0[i]>=0 and dead[p0[i]]
        if dead.any(): m=np.cumsum(~dead)-1; P0,p0=P0[~dead],np.array([m[q] if q>=0 else -1 for q in p0[~dead]])
    X,pa=gen(P0,p0,rng)
    if stems>1:        # a stem that lost the race for light would stay behind as a stump
        w=np.ones(len(X))
        for i in range(len(X)-1,-1,-1):
            if pa[i]>=0: w[pa[i]]+=w[i]
        rt=np.nonzero(pa<0)[0]; bad=set(rt[w[rt]<.18*w[rt].max()].tolist())
        if bad:
            ro=np.arange(len(X))
            for i in range(len(X)):
                if pa[i]>=0: ro[i]=ro[pa[i]]
            ok=~np.isin(ro,list(bad)); m=np.cumsum(ok)-1; X,pa=X[ok],np.array([m[q] if q>=0 else -1 for q in pa[ok]])
    if warp: X=X+(warp_pts(X,warp[0],warp[1],float(rng.uniform(0,99)))-X)*np.clip(X[:,1:2]/max(trunk_h,.3)-.15,0,1)
    sk=Skel(X,pa); roots_=[i for i in range(sk.n) if sk.par[i]<0]; bs=dbh/2/(len(roots_)**.42)
    sk.radii(tip,2.4); sk.smooth(smooth_it); r=solve_radii(sk,bs,tip,roots_[0]); y=sk.P[:,1]
    if rprof: r=rprof(sk,r)
    f=1+(flare-1)*np.exp(-np.maximum(y,0)/.35)*(y<max(trunk_h,.3)); sk.r=r*f; R=[]
    if roots:
        az=rng.uniform(0,6.28)
        for q in range(roots): c0=roots_[q%len(roots_)]; R+=root(rng,sk.P[c0]*np.array([1,0,1]),float(sk.r[c0]),az+2*np.pi*(q+rng.uniform(-.34,.34))/roots,root_len*rng.uniform(.45,1.3),root_r*rng.uniform(.75,1.3),root_h*rng.uniform(.65,1.3))
    if flutes:
        i0=roots_[0]; tr=[i0]
        while sk.ch[tr[-1]] and sk.P[tr[-1],1]<trunk_h*1.05: tr.append(max(sk.ch[tr[-1]],key=lambda j:sk.r[j]))
        TP,Tr=sk.P[tr],sk.r[tr]
        for q in range(flutes):
            a=2*np.pi*(q+rng.uniform(-.3,.3))/flutes; o=np.array([math.cos(a),0,math.sin(a)]); y1=trunk_h*rng.uniform(.55,1.0); y=np.linspace(-.12,y1,9); tw=rng.normal(0,.25); X_=np.stack([np.interp(y,TP[:,1],TP[:,k]) for k in range(3)],1); rr=np.interp(y,TP[:,1],Tr); oo=np.stack([np.array([math.cos(a+tw*t),0,math.sin(a+tw*t)]) for t in y/max(y1,.1)]); X_[:,1]=y; out=rr*(.80+.10*np.sin(y*3+q))+.16*np.exp(-np.maximum(y,0)/.16); R.append((X_+oo*out[:,None],(dbh*.105)*rng.uniform(.7,1.25)*(1-.55*np.clip(y/y1,0,1)**2),True))
    if flutes: T.flute=(1.22,trunk_h*.95)
    T.wood(sk,metres=metres,rsdf=rsdf,h=h,k=k,noise=noise,tris=tris,rmin=rmin,roots=R,**(wood or {}))
    pl=sk.pathlen(); P_,D_,N_,J,tp=tip_cards(rng,sk,rmax=card_rmax,per=per,ctr=cc-UP*cr[1]*.25 if ctr is None else ctr,**(card or {}))
    q=P_[:,1]>trunk_h*minh*.92; P_,D_,N_,J,tp=P_[q],D_[q],N_[q],J[q],tp[q]
    from scipy.spatial import cKDTree as KD
    if len(P_)>60:      # sprigs that hang alone in the air (on twigs too thin to be drawn) are dropped
        t=KD(P_); rr_=2.6*D; q=np.array([len(e) for e in t.query_ball_point(P_,rr_)])>=max(4,int(per*3)); P_,D_,N_,J,tp=P_[q],D_[q],N_[q],J[q],tp[q]
    if keep: q=keep(P_,D_); P_,D_,N_,J,tp=P_[q],D_[q],N_[q],J[q],tp[q]
    if len(P_)>N0: q=rng.permutation(len(P_))[:N0]; P_,D_,N_,J,tp=P_[q],D_[q],N_[q],J[q],tp[q]
    if callable(rid): rr=rid(P_,J,tp,rng,cc,cr)
    else: ids=np.asarray(rid if rid is not None else cards.ids('twig')); rr=ids[rng.integers(0,len(ids),len(P_))]
    FL=None
    if fill:       # dark boughs in the heart of every foliage clump
        q=np.repeat(C,2,0)[:int(fill*len(C))] if fill>1 else C[rng.random(len(C))<fill]; o=norm(q-(cc-UP*cr[1]*.35)); fd=norm(o*.5+UP*.45+rng.normal(0,.5,q.shape)); fr=np.where(rng.random(len(q))<far['fl']*.55,far['flow'],far['leaf']) if isinstance(far,dict) else np.asarray(far if far is not None else cards.ids('bough'))[rng.integers(0,len(far if far is not None else cards.ids('bough')),len(q))]; fs=rng.uniform(*fillS,len(q)); hb=np.array([m['box'][3] for m in cards.m])[fr]*fs; q=q-o*(np.linalg.norm((q-cc)/cr,axis=1)*clumpR*.45)[:,None]+rng.normal(0,.15*clumpR,q.shape); FL=(q-fd*(hb*.5)[:,None],fd,orth(o+rng.normal(0,.35,q.shape),fd),fr,fs)
    T.leaves(cards,P_,D_,N_,rr,rng.uniform(*scale,len(P_)),T.wr(pl[J]),T.phase[J],far=far if far is not None else cards.ids('bough'),centre=cc-UP*cr[1]*.2 if ctr is None else ctr,fill=FL,**(leaf or {}))
    if extra: extra(T,sk,cards,rng,cc,cr)
    return T.finish(f'{name or id}_v{v}',nodes=int(sk.n),trunkRadius=round(float(bs*(1.15 if stems==1 else 1.9)),3),trunkHeight=round(float(trunk_h),2),crownCentre=[round(float(q),2) for q in cc],crownRadius=round(float(max(cr[0],cr[2])),2),**(meta or {}))
# ------------------------------------------------------------------ street trees
@species('ficus',4,mats=lambda:[barkmat('ficus','ficus'),leafmat('ficus')])
def ficus(v):
    c=load_cards('ficus'); p=[dict(trunk_h=2.3,dbh=.78,crown_c=(0,6.4,0),crown_r=(4.5,4.0,4.3),nclump=120),dict(trunk_h=2.5,dbh=1.0,crown_c=(.2,7.4,0),crown_r=(5.5,4.7,5.1),nclump=150,stems=3),dict(trunk_h=2.1,dbh=.62,crown_c=(0,5.5,.1),crown_r=(3.8,3.5,4.0),nclump=96),dict(trunk_h=2.3,dbh=.90,crown_c=(-.2,6.4,0),crown_r=(5.1,3.9,4.7),nclump=130,stems=2)][v]
    return broadleaf('ficus',v,101+v*7,c,rid=c.ids('twig')+c.ids('tip'),card=dict(droop=.10),leaf=dict(kext=.55,crown=.6,frac=(1,.42)),N0=[4100,4300,3700,4200][v],per=2.6,scale=(.86,1.20),lobes=dict(n=[8,9,7,8][v],lr=(.42,.60)),ymin=-.78,clumpR=1.0,npt=26,fill=1.7,flutes=[7,0,6,0][v],roots=[9,10,8,9][v],root_len=.80,root_r=.10,root_h=.42,flare=1.30,wob=.085,sway=.10,scaf_fork=.85,scaf_ang=(20,44),noise=(.020,2.0,.45),tris=(4200,1250,300),**p)
@species('molle_costeno',4,mats=lambda:[barkmat('molle_costeno','molle'),leafmat('molle_costeno')])
def molle(v):
    c=load_cards('molle_costeno'); p=[dict(trunk_h=1.7,dbh=.42,crown_c=(0,3.9,0),crown_r=(3.2,2.3,3.0),nclump=92),dict(trunk_h=1.5,dbh=.46,crown_c=(.2,4.4,0),crown_r=(3.8,2.6,3.5),nclump=112,stems=2,stem_spread=.22),dict(trunk_h=2.0,dbh=.32,crown_c=(0,4.0,.1),crown_r=(2.6,2.0,2.7),nclump=70),dict(trunk_h=1.7,dbh=.50,crown_c=(-.2,4.9,0),crown_r=(4.0,2.9,3.8),nclump=126,stems=3,stem_spread=.26)][v]
    rid=(lambda P,J,tip,rng,cc,cr:np.array(c.ids('twig'))[rng.choice(len(c.ids('twig')),len(P),p=[.3,.27,.23,.10,.10])]); return broadleaf('molle_costeno',v,201+v*7,c,rid=rid,D=.19,clumpR=.82,npt=26,card=dict(droop=.18),leaf=dict(kext=.6,crown=.6,frac=(1,.42)),N0=[3900,4500,3000,4700][v],per=3.0,scale=(.82,1.16),lobes=dict(n=[7,8,6,9][v],lr=(.44,.62),el=(-24,52)),ymin=-.85,fill=1.6,fillS=(.95,1.35),wob=.11,sway=.11,scaf_fork=.7,lean=.10,roots=6,root_len=.45,root_r=.07,root_h=.18,h=.026,k=.035,rsdf=.04,scaf_ang=(32,58),metres=.9,**p)
@species('tipa',4,mats=lambda:[barkmat('tipa','tipa'),leafmat('tipa')])
def tipa(v):
    c=load_cards('tipa'); p=[dict(trunk_h=3.6,dbh=.78,crown_c=(0,9.6,0),crown_r=(6.6,3.9,6.2),nclump=130),dict(trunk_h=4.0,dbh=.62,crown_c=(.3,10.2,.2),crown_r=(5.4,4.2,5.6),nclump=112),dict(trunk_h=3.2,dbh=.95,crown_c=(0,10.4,0),crown_r=(7.6,4.6,7.0),nclump=160),dict(trunk_h=3.4,dbh=.55,crown_c=(-.2,8.4,.1),crown_r=(5.0,3.3,4.8),nclump=96)][v]
    rid=(lambda P,J,tip,rng,cc,cr:np.array(c.ids('twig'))[rng.choice(4,len(P),p=[.32,.30,.32,.06])]); return broadleaf('tipa',v,301+v*7,c,warp=(.26,1.3),rid=rid,D=.27,di=3.8,dk=.52,clumpR=1.35,npt=26,ymin=-.40,card=dict(droop=.22),leaf=dict(kext=.5,crown=.6,frac=(1,.42)),N0=[4300,3900,4900,3400][v],per=2.6,scale=(.98,1.36),fill=1.15,fillS=(1.2,1.7),lobes=dict(n=[8,7,9,7][v],lr=(.36,.54),el=(-10,40),core=.70),scaf_ang=(26,48),scaf_len=.50,scaffold=4,sway=.08,scaf_fork=.8,metres=1.1,wob=.06,lean=.06,noise=(.022,3.,.8),roots=7,root_len=.55,root_r=.13,root_h=.30,**p)
@species('jacaranda',4,mats=lambda:[barkmat('jacaranda','jacaranda'),leafmat('jacaranda')])
def jacaranda(v):
    c=load_cards('jacaranda'); p=[dict(trunk_h=2.6,dbh=.42,crown_c=(0,6.9,0),crown_r=(4.4,3.3,4.2),nclump=84),dict(trunk_h=2.9,dbh=.50,crown_c=(.2,7.8,0),crown_r=(5.0,3.8,4.6),nclump=100),dict(trunk_h=2.4,dbh=.36,crown_c=(0,6.2,0),crown_r=(3.7,2.9,3.9),nclump=70),dict(trunk_h=2.8,dbh=.46,crown_c=(0,7.3,0),crown_r=(4.6,3.5,4.4),nclump=90)][v]; fl=[1.1,1.7,.65,.30][v]     # v1 = full bloom, nearly leafless
    far=boughs(c,min(fl,1.15))
    return broadleaf('jacaranda',v,401+v*7,c,rid=flower_rid(c,'twig','flow',fl,top=.6,o0=[.32,.02,.50,.50][v]),far=far,D=.24,di=3.4,dk=.5,clumpR=1.05,npt=26,ymin=-.6,card=dict(droop=.10,out=.5),leaf=dict(kext=.55,crown=.55,frac=(1,.44)),N0=[3700,4200,3000,3500][v],per=2.7,scale=(.82,1.18),fill=.9,fillS=(1.0,1.45),lobes=dict(n=[8,8,6,7][v],lr=(.34,.52),el=(-15,50),core=.62),scaf_ang=(28,52),scaffold=4,sway=.09,scaf_fork=.6,wob=.08,lean=.07,metres=1.0,roots=6,root_len=.40,root_r=.08,root_h=.20,rsdf=.045,h=.03,meta={'flowering':fl},**p)
@species('ponciana',3,mats=lambda:[barkmat('ponciana','smooth'),leafmat('ponciana')])
def ponciana(v):
    c=load_cards('ponciana'); p=[dict(trunk_h=2.2,dbh=.46,crown_c=(0,5.2,0),crown_r=(5.2,1.9,5.0),nclump=96),dict(trunk_h=2.5,dbh=.56,crown_c=(.3,5.8,0),crown_r=(6.0,2.1,5.6),nclump=114),dict(trunk_h=2.0,dbh=.38,crown_c=(0,4.6,.2),crown_r=(4.2,1.7,4.4),nclump=78)][v]; fl=[.9,.75,.35][v]
    far=boughs(c,fl)
    return broadleaf('ponciana',v,[501,508,519][v],c,warp=(.24,1.2),rid=flower_rid(c,'twig','flow',fl,top=1.3),far=far,D=.24,di=3.6,dk=.5,clumpR=1.1,npt=22,ymin=-.25,flat=.45,card=dict(droop=.04,out=.55,up=.15,nup=1.1),leaf=dict(kext=.55,crown=.5,frac=(1,.44)),N0=[3300,3800,2600][v],per=2.6,scale=(.78,1.10),fill=1.0,fillS=(.85,1.2),lobes=dict(n=9,lr=(.30,.46),el=(0,28),core=.72,squash=.9),scaf_ang=(40,62),scaf_len=.50,scaf_droop=(-.25,.15),scaffold=5,sway=.07,scaf_fork=.5,wob=.10,lean=.08,trop=(0,.10,0),metres=1.2,roots=8,root_len=.95,root_r=.10,root_h=.34,meta={'flowering':fl},**p)
def spines(T,sk,cards,rng,cc,cr):
    """conical trunk prickles of the ceibo"""
    P,r=sk.P,sk.r; ids=[i for i in range(sk.n) if r[i]>.10 and sk.par[i]>=0]; w=np.array([r[i] for i in ids]); w/=w.sum()
    for L,n in((0,420),(1,130)):
        V=[];N=[];U=[];C=[];I=[]
        for q in range(n):
            i=ids[rng.choice(len(ids),p=w)]; t=rng.random(); a=P[i]*(1-t)+P[sk.par[i]]*t; R=r[i]*(1-t)+r[sk.par[i]]*t; ax=norm(P[i]-P[sk.par[i]]); s=norm(np.cross(ax,norm(rng.normal(0,1,3)))); s2=np.cross(ax,s); b=a+s*(R-.006); h=rng.uniform(.018,.042); w_=h*.62; k=4; o=len(V); ring=[b+(ax*math.cos(x)+s2*math.sin(x))*w_ for x in np.arange(k)*2*np.pi/k]
            for x in ring: V.append(x); N.append(norm(norm(x-b)*.8+s*.5)); U.append((.02,.02)); C.append((0,.5,0,.9))
            V.append(b+s*h); N.append(s); U.append((.03,.03)); C.append((0,.5,0,1.)); I+=[[o+j,o+(j+1)%k,o+k] for j in range(k)]
        V=np.array(V);N=np.array(N);I=np.array(I); fn=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]); bad=(fn*N[I].sum(1)).sum(1)<0; I[bad]=I[bad][:,[0,2,1]]; T.lod[L].add(T.bark,V,N,U,C,I)
@species('ceibo',3,mats=lambda:[barkmat('ceibo','ceibo',base=(1.06,.98,1.22,1)),leafmat('ceibo')])
def ceibo(v):
    c=load_cards('ceibo'); p=[dict(trunk_h=3.6,dbh=.98,crown_c=(0,8.2,0),crown_r=(4.7,3.6,4.5),nclump=86),dict(trunk_h=4.2,dbh=1.15,crown_c=(.2,9.4,0),crown_r=(5.3,4.0,5.0),nclump=100),dict(trunk_h=3.0,dbh=.80,crown_c=(0,7.0,0),crown_r=(4.0,3.2,4.1),nclump=72)][v]; fl=[.75,.5,.2][v]; H=p['trunk_h']
    def bottle(sk,r): y=sk.P[:,1]; t=np.clip(y/H,0,1.4); k=1+.38*np.exp(-((t-.42)/.30)**2)-.10*np.exp(-(t/.10)**2); return r*np.where(r>p['dbh']*.28,k,1)
    return broadleaf('ceibo',v,601+v*7,c,rid=flower_rid(c,'twig','flow',fl,top=.6),far=boughs(c,fl),D=.25,di=3.4,dk=.5,clumpR=1.1,npt=24,ymin=-.5,rprof=bottle,extra=spines,card=dict(droop=.06),leaf=dict(kext=.55,crown=.55,frac=(1,.44)),N0=[3300,3900,2700][v],per=2.4,scale=(.80,1.12),fill=.9,fillS=(.95,1.35),lobes=dict(n=8,lr=(.40,.56),el=(-20,50),core=.72),scaf_ang=(34,58),scaffold=5,scaf_droop=(-.15,.25),sway=.07,scaf_fork=.5,wob=.05,lean=.05,noise=(.018,2.2,.4),metres=1.6,roots=7,root_len=.60,root_r=.15,root_h=.30,h=.045,k=.075,flare=1.12,meta={'flowering':fl},**p)
@species('grevillea',3,mats=lambda:[barkmat('grevillea','grevillea'),leafmat('grevillea')])
def grevillea(v):
    c=load_cards('grevillea'); H=[15.5,18,12.5][v]; R=[3.0,3.4,2.5][v]; dbh=[.48,.60,.36][v]
    def env(rng):
        P=[]; n=[20,23,17][v]
        for i in range(n): t=(i+.5)/n; y=H*(.20+.76*t); w=R*(1.0-.72*t**1.3)*(.55+.45*math.sin(math.pi*min(1,t*3+.25)) if t<.2 else 1); a=i*2.4+rng.normal(0,.4); d=np.array([math.cos(a),0,math.sin(a)])*w*.62*rng.uniform(.7,1.15); P.append(ell(rng,260,np.array([0,y,0])+d,np.array([w*.52,H*.055,w*.52])*rng.uniform(.85,1.2),shell=.3))
        P.append(ell(rng,220,(0,H*.965,0),(.6,.7,.6))); return np.concatenate(P)
    path=lambda rng:stem(rng,(0,0,0),(rng.normal(0,.25),H*.93,rng.normal(0,.25)),int(H/.28),.012)
    rp=lambda sk,r:np.maximum(r,np.where(np.arange(sk.n)<int(H/.28),dbh/2*np.clip(1-sk.P[:,1]/(H*1.02),.02,1)**.8,0))
    return broadleaf('grevillea',v,701+v*7,c,trunk_h=H*.2,dbh=dbh,crown_c=(0,H*.60,0),crown_r=(R,H*.40,R),nclump=[120,140,96][v],envelope=env,trunk_path=path,rprof=rp,scaffold=0,warp=(.10,1.4),rid=flower_rid(c,'twig','flow',[.35,.12,.3][v],top=.3),far=boughs(c,.2),D=.26,di=2.6,dk=.45,clumpR=.95,npt=20,trop=(0,.12,0),card=dict(droop=.05),leaf=dict(kext=.55,crown=.5,frac=(1,.44)),N0=[3900,4600,3000][v],per=2.6,scale=(.80,1.10),fill=1.5,fillS=(.85,1.2),metres=1.1,noise=(.012,3.,.8),roots=6,root_len=.35,root_r=.08,root_h=.18,lean=.0)
@species('tecoma',3,mats=lambda:[barkmat('tecoma','smooth'),leafmat('tecoma')])
def tecoma(v):
    c=load_cards('tecoma'); p=[dict(trunk_h=1.2,dbh=.20,crown_c=(0,3.1,0),crown_r=(1.9,1.6,1.8),nclump=52,stems=3),dict(trunk_h=1.5,dbh=.18,crown_c=(.1,3.6,0),crown_r=(1.7,1.7,1.7),nclump=50,stems=1),dict(trunk_h=.9,dbh=.22,crown_c=(0,2.7,0),crown_r=(2.1,1.5,1.9),nclump=56,stems=4)][v]
    return broadleaf('tecoma',v,801+v*7,c,rid=flower_rid(c,'twig','flow',[.7,.6,.45][v],top=.6),far=boughs(c,.5),D=.15,di=2.,dk=.32,clumpR=.60,npt=22,stem_spread=.12,card=dict(droop=.08),leaf=dict(kext=.8,crown=.55,sigma=.45,frac=(1,.44),farN=240,farS=.72),N0=[2300,2300,2500][v],per=2.8,scale=(.72,1.0),fill=1.6,fillS=(.55,.80),lobes=dict(n=7,lr=(.40,.60)),wob=.09,lean=.12,metres=.7,warp=(.08,.7),roots=0,rsdf=.03,h=.018,k=.02,tris=(1300,480,160),noise=(.006,4.,1.),rmin=(.004,.010,.025),flare=1.2,meta={'flowering':.6},**p)
@species('olive',3,mats=lambda:[barkmat('olive','olive'),leafmat('olive')])
def olive(v):
    c=load_cards('olive'); p=[dict(trunk_h=1.5,dbh=.62,crown_c=(0,3.9,0),crown_r=(2.8,2.1,2.6),nclump=76),dict(trunk_h=1.2,dbh=.90,crown_c=(.2,4.4,0),crown_r=(3.2,2.4,3.0),nclump=92,stems=2,stem_spread=.30),dict(trunk_h=1.7,dbh=.42,crown_c=(0,3.7,0),crown_r=(2.2,1.9,2.3),nclump=60)][v]
    return broadleaf('olive',v,901+v*7,c,rid=c.ids('twig'),D=.17,di=2.4,dk=.36,clumpR=.75,npt=22,card=dict(droop=.12),leaf=dict(kext=.6,crown=.5,sigma=.6,frac=(1,.42),farS=.95),N0=[3700,4400,2900][v],per=3.2,scale=(.80,1.12),fill=1.0,fillS=(.75,1.05),lobes=dict(n=7,lr=(.38,.58),core=.66),wob=.16,sway=.13,scaf_fork=.7,lean=.16,smooth_it=2,metres=.8,noise=(.045,2.6,.9),roots=8,root_len=.45,root_r=.12,root_h=.28,h=.028,k=.055,rsdf=.04,scaf_ang=(28,60),flare=1.5,tris=(3600,1100,280),**p)
@species('eucalyptus',3,mats=lambda:[barkmat('eucalyptus','eucalyptus'),leafmat('eucalyptus')])
def eucalyptus(v):
    c=load_cards('eucalyptus'); H=[21,25,17][v]; R=[4.0,4.6,3.4][v]; dbh=[.62,.78,.48][v]
    def env(rng):
        P=[]; n=[11,13,9][v]
        for i in range(n): t=(i+.4)/n; y=H*(.42+.50*t+rng.uniform(-.03,.03)); w=R*(1.02-.55*t)*rng.uniform(.65,1.1); a=i*2.4+rng.normal(0,.6); k=rng.uniform(.85,1.35)*(1.15-.35*t); P.append(ell(rng,420,np.array([math.cos(a)*w*.80,y,math.sin(a)*w*.80]),np.array([1.55,1.25,1.55])*k*(R/4),shell=.35))
        P.append(ell(rng,380,(rng.normal(0,.4),H*.95,rng.normal(0,.4)),(1.5,1.15,1.5),shell=.3)); return np.concatenate(P)
    path=lambda rng:stem(rng,(0,0,0),(rng.normal(0,.55),H*.90,rng.normal(0,.55)),int(H/.35),.012)
    rp=lambda sk,r:np.maximum(r,np.where(np.arange(sk.n)<int(H/.35),dbh/2*np.clip(1-sk.P[:,1]/(H*1.0),.02,1)**.75,0))
    return broadleaf('eucalyptus',v,1001+v*7,c,trunk_h=H*.34,dbh=dbh,crown_c=(0,H*.68,0),crown_r=(R,H*.33,R),nclump=[92,112,76][v],envelope=env,trunk_path=path,rprof=rp,scaffold=0,warp=(.20,1.9),rid=c.ids('twig'),D=.32,di=3.4,dk=.55,clumpR=1.15,npt=20,trop=(0,.22,0),inertia=.55,card=dict(droop=.85,up=.0,out=.35,nup=.35,nout=.9),leaf=dict(kext=.5,crown=.5,frac=(1,.42),curl=(-.1,.5)),N0=[4000,4600,3100][v],per=2.8,scale=(.88,1.22),fill=1.1,fillS=(1.0,1.4),metres=1.8,noise=(.010,1.6,.5),roots=6,root_len=.40,root_r=.10,root_h=.20,lean=.0,minh=1.0)
# ------------------------------------------------------------------ shrubs (no implicit trunk)
def bush(id,v,seed,cards,H,R,nclump,cid=None,stems=5,D=.09,scale=(.8,1.15),N0=1300,per=1.6,rid=None,far=None,farS=.8,farN=130,sig=.28,lobes=None,ymin=-.95,dbh=.10,tip=.0022,name=None,clump=.30,card=None,fill=1.6,crown=.55,kext=1.5,frac=(1.,.42),meta=None,spread=None,cy=.48,rm=.0055,leafkw=None):
    return broadleaf(id,v,seed,cards,trunk_h=.16*min(1,H),dbh=dbh,crown_c=(0,H*cy,0),crown_r=(R,H*(1-cy),R*.95),nclump=nclump,stems=stems,stem_spread=spread or .10*R,scaffold=stems,scaf_len=.32,scaf_ang=(22,66),D=D,di=1.6,dk=D*2.0,tip=tip,trop=(0,.06,0),lobes=lobes or dict(n=7,lr=(.44,.62),el=(-38,45),core=.80),fill=fill,fillS=(farS*.70,farS*1.0),ymin=ymin,clumpR=clump,npt=18,metres=.5,roots=0,rsdf=9.,tris=(0,0,0),card_rmax=rm,per=per,rid=rid,scale=scale,far=far,N0=N0,card={'droop':.05,**(card or {})},leaf=dict(kext=kext,crown=crown,sigma=sig,frac=frac,farS=farS*.72,farN=int(farN*1.95),aomin=.14,**(leafkw or {})),wob=.08,warp=(.035,.30),lean=0.,rmin=(.0015,.004,.012),flare=1.,name=name,minh=.1,smooth_it=2,meta=meta)
@species('hibiscus',3,mats=lambda:[barkmat('hibiscus','shrub'),leafmat('hibiscus')])
def hibiscus(v):
    c=load_cards('hibiscus'); return bush('hibiscus',v,1101+v*5,c,[2.0,2.6,1.4][v],[1.0,1.15,.85][v],[46,60,34][v],rid=flower_rid(c,'twig','flow',.42,top=.3),far=boughs(c,.3,.8),N0=[1700,2100,1300][v],per=2.6,scale=(.70,1.0),D=.10,dbh=.12)
@species('shrub_a',4,mats=lambda:[barkmat('shrub_a','shrub'),leafmat('shrub_a')])
def shrub_a(v):
    c=load_cards('shrub_a'); g=v in(1,3); L=c.ids('gold') if g else c.ids('green'); p=None if g else [.62,.24,.14]; rid=lambda P,J,tip,rng,cc,cr:np.array(L)[rng.choice(len(L),len(P),p=p)]
    H=[1.35,.80,2.1,.50][v]; R=[.85,.52,1.1,.48][v]; return bush('shrub_a',v,1201+v*5,c,H,R,[50,34,70,24][v],rid=rid,far=c.ids('bough_gold' if g else 'bough_green'),N0=[1900,1200,2400,800][v],per=2.7,scale=(.62,.90),D=[.08,.055,.10,.05][v],clump=[.26,.17,.32,.15][v],sig=[.24,.16,.3,.14][v],farS=[.85,.55,1.0,.45][v],farN=[120,80,150,60][v],lobes=dict(n=5,lr=(.5,.7),el=(-20,45),core=.86) if g else None,kext=1.9,rm=.005,meta={'form':['green','gold_ball','flowering_tall','gold_low'][v]})
@species('shrub_b',3,mats=lambda:[barkmat('shrub_b','shrub'),leafmat('shrub_b')])
def shrub_b(v):
    c=load_cards('shrub_b'); return bush('shrub_b',v,1301+v*5,c,[1.5,1.9,1.0][v],[1.05,1.2,.95][v],[56,70,40][v],rid=flower_rid(c,'twig','flow',.40,top=.7),far=boughs(c,.25,.8),N0=[2100,2500,1500][v],per=2.7,scale=(.68,1.0),D=.09,clump=.27,sig=.26,farS=.95,kext=1.7,card=dict(out=.6),rm=.005)
def build(id,only=None):
    S=SPECIES[id]; ms=[S['build'](v) for v in range(S['variants']) if only is None or v in only]; f=os.path.join(ROOT,'public/models/veg',id+'.gmdl')
    for m in ms: m['maxDist']=facts.lod_dist(id,dict(bounds=dict(max=m['bounds'][1])))[:3]
    sz,out=write(f,ms,S['mats']())
    for m in out: print(m['name'],'tris',[l['tris'] for l in m['lods']],'bounds',m['bounds']['min'],m['bounds']['max'],{k:v for k,v in m['meta'].items() if k in('cards','aoMean','nodes','woodVolume','leafArea')},flush=True)
    print(id,round(sz/1e6,2),'MB',flush=True); return out
if __name__=='__main__':
    import plants
    for a in sys.argv[1:]: i,_,v=a.partition(':'); plants.S.build(i,[int(q) for q in v.split(',')] if v else None)
