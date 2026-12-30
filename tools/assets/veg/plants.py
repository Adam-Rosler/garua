"""Palms, conifers, climbers, hedges, beds, grasses, litter and potted plants."""
import math, numpy as np
import species as S
from species import species, leafmat, barkmat, coremat, broadleaf, flower_rid
from geom import *; from trees import *; from model import material
Z3=np.array([0,0,1.]); GA=2.399963
def azd(a,e): return np.stack([np.cos(a)*np.sin(e),np.cos(e),np.sin(a)*np.sin(e)],-1)     # e = angle from vertical
def upper(d): return orth(np.broadcast_to(UP,d.shape)+1e-6*Z3-0*d,norm(d))
def tube_uv(M,mat,P,r,sides,rect,wind=0.,phase=.5,ao=1.,reps=2):
    """tube textured with one atlas region (mirrored round the girth, stretched along the length)"""
    P=np.asarray(P,float); n=len(P); r=np.broadcast_to(np.asarray(r,float),(n,)); T,N,B=frames(P); a=np.linspace(0,2*np.pi,sides+1); nr=np.cos(a)[None,:,None]*N[:,None]+np.sin(a)[None,:,None]*B[:,None]; Q=P[:,None]+r[:,None,None]*nr; L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); t=L/L[-1]; u=np.abs(((np.linspace(0,1,sides+1)*reps)%2)-1); u=1-u; e=.02
    U=rect[0]+(rect[2]-rect[0])*(e+(1-2*e)*u); V=rect[3]+(rect[1]-rect[3])*(e+(1-2*e)*t); U,V=np.meshgrid(U,V); f=lambda x:np.broadcast_to(np.broadcast_to(np.asarray(x,float),(n,))[:,None],(n,sides+1)); M.add(mat,Q,nr,np.stack([U,V],-1),np.stack([f(wind),f(phase),np.zeros((n,sides+1)),f(ao)],-1),grid_idx(1,sides,n-1)[:,[0,2,1]])
def lathe(M,mat,prof,seg,uv=(1.,1.),ao=None,wind=0.,squash=1.):
    """surface of revolution; prof [(r,y)...] ordered so that the outside faces out"""
    pr=np.asarray(prof,float); n=len(pr); a=np.linspace(0,2*np.pi,seg+1); X=pr[:,0][:,None]*np.cos(a); Zz=pr[:,0][:,None]*np.sin(a)*squash; Y=np.repeat(pr[:,1][:,None],seg+1,1); d=np.gradient(pr,axis=0); nn=np.stack([d[:,1][:,None]*np.cos(a),-np.repeat(d[:,0][:,None],seg+1,1),d[:,1][:,None]*np.sin(a)],-1); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pr,axis=0),axis=1))]); U,V=np.meshgrid(np.linspace(0,uv[0],seg+1),-L*uv[1]); c=np.zeros((n,seg+1,4)); c[...,0]=wind; c[...,1]=.5; c[...,3]=1. if ao is None else np.asarray(ao,float)[:,None]
    M.add(mat,np.stack([X,Y,Zz],-1),norm(nn),np.stack([U,V],-1),c,grid_idx(1,seg,n-1)[:,[0,2,1]])
def quilt(T,L,cards,ids,nx,ny,cell,O,ex,ey,height,div=2,ao=1.,wind=0.,mat=None,seed=0,rots=True,mask=None,crown=0.,lift=0.,part=1,disp=None):
    """continuous displaced sheet of square atlas cells. height(u,v)->offset along ez=ex x ey. cells rotated/mirrored at random; disp: lattice displacement from outline()"""
    rng=np.random.default_rng(seed); O,ex,ey=[np.asarray(a,float) for a in(O,ex,ey)]; ez=np.cross(ex,ey); g=np.linspace(0,1,div+1); 
    H=lambda u,v:height(u,v)+lift; e=1e-2
    for i in range(nx):
        for j in range(ny):
            if mask is not None and not mask(i,j): continue
            u,v=np.meshgrid((i+g)*cell,(j+g)*cell)
            if disp is not None: a_,b_=np.meshgrid(g,g); w_=sum(q[...,None]*np.array(disp.get(k_,(0.,0.))) for q,k_ in(((1-a_)*(1-b_),(i,j)),(a_*(1-b_),(i+1,j)),((1-a_)*b_,(i,j+1)),(a_*b_,(i+1,j+1)))); u,v=u+w_[...,0]*cell,v+w_[...,1]*cell
            h=H(u,v); P=O+u[...,None]*ex+v[...,None]*ey+h[...,None]*ez; du=(H(u+e,v)-H(u-e,v))/(2*e); dv=(H(u,v+e)-H(u,v-e))/(2*e); n=norm(ez-du[...,None]*ex-dv[...,None]*ey); r=cards.m[ids[rng.integers(0,len(ids))]]['uv']; s,t=np.meshgrid(g,g)
            if rots:
                for _ in range(rng.integers(0,4)): s,t=1-t,s
            if rng.random()<.5: s=1-s
            if part>1: s=(s+rng.integers(0,part))/part; t=(t+rng.integers(0,part))/part      # small cells show a random part of the mat
            s=.012+.976*s; t=.012+.976*t; U=r[0]+(r[2]-r[0])*s; V=r[3]+(r[1]-r[3])*t; w=wind(P) if callable(wind) else np.full(u.shape,wind); a=ao(P) if callable(ao) else np.full(u.shape,ao); I=grid_idx(1,div,div)
            T.lod[L].add(mat or T.leaf,P,n,np.stack([U,V],-1),np.stack([w,np.full(u.shape,(i*.37+j*.61)%1),np.full(u.shape,.15),a],-1),I)
def outline(nx,ny,mask,seed=0,jitter=.16,floor=True,smooth=2):
    """free border of a cell mask as smoothed chains -> (disp {lattice point:(du,dv) in cells}, [chain (n,2) in cells], ...). the cover is on the left; floor: cells may stand on the lower side without a border there"""
    has=lambda i,j:0<=i<nx and 0<=j<ny and bool(mask(i,j)); E={}; rng=np.random.default_rng(seed*7919+5)
    for i in range(nx):
        for j in range(ny):
            if not has(i,j): continue
            for a,b,di,dj in(((i,j),(i+1,j),0,-1),((i+1,j),(i+1,j+1),1,0),((i+1,j+1),(i,j+1),0,1),((i,j+1),(i,j),-1,0)):
                if not has(i+di,j+dj) and not(floor and j+dj<0): E.setdefault(a,[]).append(b)
    inn={}; disp={}; out=[]
    for a in E:
        for b in E[a]: inn[b]=inn.get(b,0)+1
    starts=[a for a in E if len(E[a])>inn.get(a,0)]
    while any(E.values()):
        a=next((q for q in starts if E.get(q)),None) or next(q for q in E if E[q]); c=[a]
        while E.get(c[-1]): c.append(E[c[-1]].pop())
        P=np.array(c,float); loop=c[0]==c[-1] and len(c)>3; Q=P.copy()
        for _ in range(smooth):
            if loop: q=Q[:-1]; q=.25*np.roll(q,1,0)+.5*q+.25*np.roll(q,-1,0); Q=np.concatenate([q,q[:1]])
            else: Q[1:-1]=.25*Q[:-2]+.5*Q[1:-1]+.25*Q[2:]
        w=rng.uniform(-jitter,jitter,Q.shape); w[-1]=w[0] if loop else w[-1]
        if floor: w[(P[:,1]==0),1]=0.
        Q+=w
        for k,p in enumerate(c): disp[p]=tuple(Q[k]-P[k])
        out.append(Q)
    return disp,out
def garland(T,L,cards,ids,chains,cell,O,ex,ey,height,div=1,wide=(.11,.16),lift=.02,rows=2,ao=.9,wind=.05,mat=None,seed=0):
    """leafy strip along the border chains (atlas region: x along the border, y=0 on it, y>0 outside); half a region per cell, running back and forth, so that the texture never jumps and turns at a vertex"""
    O,ex,ey=[np.asarray(a,float) for a in(O,ex,ey)]; ez=np.cross(ex,ey); rng=np.random.default_rng(seed+31)
    for c in chains:
        rid=ids[rng.integers(0,len(ids))]; r=cards.m[rid]['uv']; bx=cards.m[rid]['box']; loop=np.allclose(c[0],c[-1]); k0=rng.integers(0,2)
        t=np.arange(0,len(c)-1+1e-6,1/div); C=np.stack([np.interp(t,np.arange(len(c)),c[:,q]) for q in(0,1)],1)*cell; D=np.gradient(C,axis=0) if len(C)>2 else np.repeat(C[1:]-C[:1],2,0)
        if loop: D[0]=D[-1]=C[1]-C[-2]
        o=norm(np.stack([D[:,1],-D[:,0]],1)); q=(t+k0)*.5; q=1-np.abs((q%2)-1); ys=np.array([-wide[0],0.,wide[1]] if rows==2 else [-wide[0],wide[1]])
        UV=C[:,None]+o[:,None]*ys[None,:,None]; h=height(UV[...,0],UV[...,1])+lift*np.where(ys>0,.4,1.)[None]; h=np.maximum(h,.006); P=O+UV[...,:1]*ex+UV[...,1:]*ey+h[...,None]*ez; n=norm(ez+(o[:,None,0:1]*ex+o[:,None,1:2]*ey)*(ys[None,:,None]/wide[1])*.55)
        U=r[0]+(r[2]-r[0])*(.012+.976*q); V=r[3]+(r[1]-r[3])*np.clip((ys-bx[2])/(bx[3]-bx[2]),.01,.99); U,V=np.broadcast_arrays(U[:,None],V[None]); f=lambda x:np.broadcast_to(x,U.shape)
        T.lod[L].add(mat or T.leaf,P,n,np.stack([U,V],-1),np.stack([f(wind),f((t[:,None]*.37)%1),f(np.array([.1,.2,.5] if rows==2 else [.1,.5])),f(ao)],-1),grid_idx(1,len(ys)-1,len(t)-1))
def pnoise(seed,period=(1.,1.),n=9,fmax=4):
    """smooth noise periodic in u and v (for modules that tile)"""
    r=np.random.default_rng(seed); f=r.integers(-fmax,fmax+1,(n,2)); ph=r.uniform(0,6.28,n); a=1/(1+np.abs(f).sum(1)); a/=np.sqrt((a*a).sum()/2)
    return lambda u,v:sum(a[k]*np.sin(2*np.pi*(f[k,0]*np.asarray(u)/period[0]+f[k,1]*np.asarray(v)/period[1])+ph[k]) for k in range(n))
def box_core(T,L,lo,hi,mat):
    lo,hi=np.asarray(lo,float),np.asarray(hi,float)
    for ax in range(3):
        for sg in(-1,1):
            u,v=[(1,2),(2,0),(0,1)][ax]; n=np.zeros(3); n[ax]=sg; P=[]
            for a,b in((0,0),(1,0),(1,1),(0,1)): p=np.zeros(3); p[ax]=hi[ax] if sg>0 else lo[ax]; p[u]=lo[u]+(hi[u]-lo[u])*a; p[v]=lo[v]+(hi[v]-lo[v])*b; P.append(p)
            T.lod[L].add(mat,P,[n]*4,[[0,0]]*4,[[0,.5,0,.25]]*4,[[0,1,2],[0,2,3]] if sg>0 else [[0,2,1],[0,3,2]])
# ------------------------------------------------------------------ palms
def palm_trunk(T,P,r,metres,sides=(18,10,5),steps=(1,2,4),wind=.10,noise=.0,ao=1.,rep=None):
    n=len(P); w=np.linspace(0,1,n)**1.8*wind
    for L in range(3):
        j=np.unique(np.r_[np.arange(0,n,steps[L]),n-1]); T.lod[L].tube(T.bark,P[j],r[j],sides[L],metres=metres,wind=w[j],phase=.5,ao=ao,rep=rep)
    T.volume+=float((np.pi*r[:-1]**2*np.linalg.norm(np.diff(P,axis=0),axis=1)).sum())
def crown_cards(T,cards,sets,wcrown,H,lods=(0,1,2)):
    """sets: list per LOD of dict(rid,P,D,N,scale,curl,fold,phase,grid,wind)"""
    pass
def frond_frames(rng,n,top,R0,e=(6,118),epow=.85,jit=6,rise=.5,r_in=.12):
    """n fronds in phyllotaxis: youngest upright at the top, oldest hanging. returns base,dir,normal,age 0..1,azimuth"""
    k=(np.arange(n)+.5)/n; a=np.arange(n)*GA+rng.normal(0,.10,n); el=np.radians(e[0]+(e[1]-e[0])*k**epow+rng.normal(0,jit,n)*np.clip(k*3,.2,1)); d=azd(a,el); o=azd(a,np.full(n,np.pi/2)); b=np.asarray(top)+o*(r_in+R0*k)[:,None]-UP*(rise*k)[:,None]; return b,d,upper(d),k,a
@species('palm_phoenix',3,mats=lambda:[barkmat('palm_phoenix','palmrough'),leafmat('palm_phoenix')])
def palm_phoenix(v):
    c=S.load_cards('palm_phoenix'); rng=np.random.default_rng(2001+v*7); T=Tree('palm_phoenix',rng); H=[7.6,9.6,5.4][v]; n=[96,108,84][v]; A,B,F,D,Fr=[c.names[q] for q in('frondA','frondB','frondF','frondD','fruit')]
    m=26; y=np.linspace(-.15,1,m)*H; P=stem(rng,(0,-.15*0,0),(rng.normal(0,.15),H,rng.normal(0,.15)),m,.006); t=np.linspace(0,1,m); r=.46+.12*np.exp(-t/.05)-.05*t+.17*np.exp(-((t-.965)/.075)**2)+rng.normal(0,.006,m); r[-1]*=.55; palm_trunk(T,P,r,1.6,(20,11,6),(1,2,5),.05,rep=2); top=P[-2]
    b,d,N,k,a=frond_frames(rng,n,top+UP*.15,.30,(4,132),.80,rise=.75,r_in=.10); sc=rng.uniform(.92,1.08,n)*(.80+.30*np.sin(np.pi*np.clip(k*.9+.1,0,1)))*[1.,1.08,.88][v]; cu=(1.05-.55*k)*rng.uniform(.75,1.2,n); w=.35+.25*(1-k); ph=rng.random(n)
    mid,ar,den=T.density(c,b,d,np.full(n,F),sc); T.den=den; T.ctr=top; T.leafarea+=float(ar.sum()); o=np.argsort(k)[::-1]; kw=dict(ctr=top-UP*.6,crown=.45,sigma=.9,kext=.55,aomin=.16,wtip=.55,flut=.8)
    ao_age=np.clip(1.05-.35*k,.5,1)
    T.put(0,c,np.full(n,A)[o],b[o],d[o],N[o],sc[o],w[o]*0+.12,ph[o],(2,8),cu[o],.62,None,aomul=ao_age[o],**kw); T.put(0,c,np.full(n,B)[o],b[o],d[o],N[o],sc[o],.12,ph[o],(2,8),cu[o]*.97,.18,rng.random(n)<.5,aomul=ao_age[o],**kw)
    T.put(1,c,np.full(n,A)[o],b[o],d[o],N[o],sc[o],.12,ph[o],(2,4),cu[o],.60,None,aomul=ao_age[o],**kw); q=o[::2]; T.put(1,c,np.full(n,B)[q],b[q],d[q],N[q],sc[q],.12,ph[q],(2,4),cu[q],.18,None,aomul=ao_age[q],wx=1.15,**kw)
    q=o[rng.permutation(n)[:int(n*.72)]]; T.put(2,c,np.full(n,F)[q],b[q],d[q],N[q],sc[q],.12,ph[q],(2,2),cu[q],.42,None,wx=1.32,aomul=ao_age[q],**kw)
    # dead fronds hanging against the trunk, fruit bunches
    nd=[7,4,9][v]; a=rng.uniform(0,6.28,nd); bd=top+azd(a,np.full(nd,np.pi/2))*.50-UP*rng.uniform(.5,1.0,(nd,1)); dd=azd(a,np.radians(rng.uniform(150,172,nd))); nn=orth(azd(a,np.full(nd,np.pi/2)),dd)
    for L,g in((0,(2,5)),(1,(2,3)),(2,(1,1))): T.put(L,c,np.full(nd,D),bd,dd,nn,rng.uniform(.55,.85,nd),.10,.5,g,-.25,.35,None,aomul=.8,**{**kw,'crown':.3})
    nf=[5,0,3][v]
    if nf:
        a=rng.uniform(0,6.28,nf); bf=top+azd(a,np.full(nf,np.pi/2))*.38-UP*.35; df=azd(a,np.radians(rng.uniform(55,80,nf))); q=np.repeat(np.arange(nf),2); nn=upper(df)[q]; sd=np.cross(df[q],nn); alt=np.arange(2*nf)%2; nn=np.where(alt[:,None]>0,sd,nn)
        for L,g in((0,(2,3)),(1,(1,2))): T.put(L,c,np.full(2*nf,Fr),bf[q],df[q],nn,1.05,.15,.4,g,np.where(alt>0,0,1.7),0.,None,aomul=.8,**{**kw,'crown':.3})
    stubs(T,rng,top-UP*.55,.60,[70,30][0],.9,.16)
    return T.finish(f'palm_phoenix_v{v}',trunkRadius=.50,trunkHeight=round(H-.9,2),crownCentre=[round(float(q),2) for q in top],crownRadius=round(float(4.0*sc.max()*.92),2))
def stubs(T,rng,c,R,n,h,L0,mat=None,lods=((0,1.),(1,.5))):
    """cut petiole bases spiralling below the crown"""
    for L,f in lods:
        m=int(n*f); k=(np.arange(m)+.5)/m; a=np.arange(m)*GA; y=(k-.5)*h; V=[];N=[];U=[];C=[];I=[]
        for i in range(m):
            o=azd(a[i],np.pi/2); d=norm(o*.75+UP*.9); s=np.cross(d,o); s/=np.linalg.norm(s); u=np.cross(s,d); b=np.asarray(c)+UP*y[i]+o*(R*(.86+.05*rng.normal())); l=L0*rng.uniform(.8,1.5); w0,w1=.085,.05; o0=len(V)
            for t,w in((0,w0),(l,w1)):
                for x,z in((-1,-.4),(1,-.4),(1,.4),(-1,.4)): V.append(b+d*t+s*x*w+u*z*w); N.append(norm(s*x+u*z*2)); U.append((x*.05+.3,t*.6+i*.13)); C.append((0,.5,0,.55 if t==0 else .95))
            for q in range(4): p,r_=o0+q,o0+(q+1)%4; I+=[[p,r_,r_+4],[p,r_+4,p+4]]
            I+=[[o0+4,o0+5,o0+6],[o0+4,o0+6,o0+7]]
        V=np.array(V);N=np.array(N);I=np.array(I); fn=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]); bad=(fn*N[I].sum(1)).sum(1)<0; I[bad]=I[bad][:,[0,2,1]]; T.lod[L].add(mat or T.bark,V,N,U,C,I)
@species('palm_washingtonia',4,mats=lambda:[barkmat('palm_washingtonia','palm'),leafmat('palm_washingtonia')])
def palm_washingtonia(v):
    c=S.load_cards('palm_washingtonia'); rng=np.random.default_rng(2101+v*7); T=Tree('palm_washingtonia',rng); H=[17.5,14.6,20.5,8.6][v]; sk=[3.6,.7,1.9,1.6][v]; n=[58,56,54,60][v]; m=30; t=np.linspace(0,1,m); P=stem(rng,(0,0,0),(rng.normal(0,.22),H,rng.normal(0,.22)),m,.0045); r=.165+.045*(1-t)+.21*np.exp(-t*H/.75)+.03*np.exp(-t*H/3.); r[-1]*=.6; palm_trunk(T,P,r,1.25,(16,9,5),(1,2,5),.16,rep=1); top=P[-1]
    # petiole + blade per leaf
    def leaf(L,b,d,k,ph,names,gfan,sides,lp,sc,cu,fo,aom,dry=False,wn=.18):
        nn=len(b); N=upper(d); dr=np.clip(.05+.45*k,.05,.6); rect=c.m[c.names['petiole']]['uv']; E=np.zeros((nn,3)); ED=np.zeros((nn,3))
        for i in range(nn):
            Pp=curve(b[i],d[i],lp[i],4 if L==0 else 2,droop=dr[i],rng=rng,wob=.02); E[i]=Pp[-1]; ED[i]=norm(Pp[-1]-Pp[-2])
            if sides: tube_uv(T.lod[L],T.leaf,Pp,np.linspace(.022,.012,len(Pp)),sides,rect,np.linspace(.17,.17+wn*.5,len(Pp)),ph[i],.55 if not dry else .4,reps=1)
        ids=np.array([c.names[q] for q in names])[rng.integers(0,len(names),nn)]; T.put(L,c,ids,E-ED*.015,ED,orth(UP+rng.normal(0,.50,(nn,3)),ED) if not dry else orth(d*[1,0,1]+rng.normal(0,.25,(nn,3)),ED),sc,.17+wn*.5,ph,gfan,cu,fo,rng.random(nn)<.5,ctr=top-UP*.3,crown=.42,sigma=.45,kext=.9,aomin=.18,wtip=.30,aomul=aom,flut=1.); return E
    b,d,N,k,a=frond_frames(rng,n,top+UP*.10,.10,(2,132),.62,jit=11,rise=.62,r_in=.05); lp=rng.uniform(.82,1.36,n)*(.55+.5*np.clip(k*2.5,0,1)); sc=rng.uniform(.90,1.22,n)*(.66+.40*np.clip(k*4,0,1)); ph=rng.random(n); cu=rng.uniform(.10,.60,n)*(.2+.8*np.clip(k*2.2,0,1))+.55*k**2; fo=-rng.uniform(.10,.34,n); en=np.where(k<.12,.45,fo)
    mid=b+d*(lp+.35)[:,None]; T.den=Density(mid,np.full(n,.55),h=.2,pad=.8); T.ctr=top; T.leafarea+=n*.75; old=k>.8
    for L,g,s in((0,(4,4),5),(1,(2,3),0),(2,(2,2),0)):
        q=np.arange(n)[::-1]
        if L==2: q=q[rng.permutation(n)[:int(n*.75)]]
        for sel,nm in((~old,('fan0','fan1')),(old,('fan1','fan2'))): z=q[sel[q]]; leaf(L,b[z],d[z],k[z],ph[z],nm,g,s,lp[z],sc[z]*(1.08 if L==2 else 1),cu[z],en[z],np.clip(1.05-.4*k[z],.5,1))
    # skirt of dead leaves
    nl=max(3,int(sk/.28)); rows=[]
    for j in range(nl):
        y=top[1]-.35-sk*(j/nl); q=int(9 if sk>1 else 7); aa=np.arange(q)*2*np.pi/q+j*.45+rng.normal(0,.12,q); i=np.clip(y/H,0,1); cc_=np.array([np.interp(y,P[:,1],P[:,0]),y,np.interp(y,P[:,1],P[:,2])]); o=azd(aa,np.full(q,np.pi/2)); rows.append((cc_+o*(.20+.12*(1-j/nl)),norm(-UP+o*(rng.uniform(.10,.42,(q,1))*(1-.5*j/nl))+rng.normal(0,.07,(q,3))),o,j/nl))
    bb=np.concatenate([x[0] for x in rows]); dd=np.concatenate([x[1] for x in rows]); oo=np.concatenate([x[2] for x in rows]); jj=np.concatenate([np.full(len(x[0]),x[3]) for x in rows]); ns=len(bb); ds=np.array([c.names['dry0'],c.names['dry1'],c.names['skirt']])[rng.choice(3,ns,p=[.34,.30,.36])]; isk=ds==c.names['skirt']; aoS=np.clip(.62+.38*rng.random(ns)-.25*(jj<.12),.3,1)
    for L,g,f in((0,(3,3),1.),(1,(2,2),.6),(2,(1,1),.34)):
        q=np.sort(rng.permutation(ns)[:int(ns*f)]); kw=dict(ctr=None,crown=.0,aofix=aoS[q],wtip=.05); T.put(L,c,ds[q],bb[q],dd[q],orth(oo+rng.normal(0,.25,(ns,3)),dd)[q],(rng.uniform(.85,1.2,ns)*np.where(isk,.95,1.15))[q]*f**-.35,.16,rng.random(len(q)),g,(rng.uniform(-.3,.15,ns))[q],(rng.uniform(-.55,-.15,ns))[q],None,**kw)
    return T.finish(f'palm_washingtonia_v{v}',trunkRadius=.26,trunkHeight=round(H-.6,2),crownCentre=[round(float(q),2) for q in top],crownRadius=1.95,skirt=sk)
@species('palm_royal',3,mats=lambda:[barkmat('palm_royal','palm',base=(1.35,1.38,1.42,1)),leafmat('palm_royal')])
def palm_royal(v):
    c=S.load_cards('palm_royal'); rng=np.random.default_rng(2201+v*7); T=Tree('palm_royal',rng); H=[11.5,14.5,8.6][v]; n=[21,22,19][v]; m=30; t=np.linspace(0,1,m); P=stem(rng,(0,0,0),(rng.normal(0,.10),H,rng.normal(0,.10)),m,.0025); r=.185+.055*np.exp(-((t-.42)/.26)**2)+.10*np.exp(-t*H/.5)-.02*t; palm_trunk(T,P,r,1.5,(18,10,6),(1,2,5),.10,rep=1); top=P[-1]
    sh=1.75; Q=top+np.outer(np.linspace(0,1,8),UP)*sh; rs=np.interp(np.linspace(0,1,8),[0,.10,.5,1],[.165,.205,.165,.085]); rect=c.m[c.names['shaft']]['uv']
    for L,sd in((0,16),(1,9),(2,5)): j=[range(8),(0,1,4,7),(0,7)][L]; tube_uv(T.lod[L],T.leaf,Q[list(j)],rs[list(j)],sd,rect,np.linspace(.10,.14,len(j)),.5,1.,reps=2)
    top=Q[-1]; k=(np.arange(n)+.5)/n; a=np.arange(n)*GA; el=np.radians(4+116*k**.78+rng.normal(0,7,n)); d=azd(a,el); o=azd(a,np.full(n,np.pi/2)); b=top+o*(.03+.05*k)[:,None]-UP*(.10*k)[:,None]; N=upper(d); sc=rng.uniform(.92,1.08,n)*(.78+.28*np.clip(k*2.5,0,1)); cu=rng.uniform(1.10,1.60,n)*(1-.35*k); ph=rng.random(n); A,B,F,W=[c.names[q] for q in('frondA','frondB','frondF','flower')]
    mid,ar,den=T.density(c,b,d,np.full(n,F),sc); T.den=den; T.ctr=top; T.leafarea+=float(ar.sum()); kw=dict(ctr=top-UP*.6,crown=.42,sigma=.9,kext=.6,aomin=.2,wtip=.7,flut=1.)
    for rid,fo,mi in((A,.65,False),(B,-.10,True),(F,.22,False)): T.put(0,c,np.full(n,rid),b,d,N,sc,.14,ph,(2,10),cu*(1 if mi else .97),fo,np.full(n,mi),**kw)
    for rid,fo in((A,.60),(B,.05)): T.put(1,c,np.full(n,rid),b,d,N,sc,.14,ph,(2,5),cu,fo,None,**kw)
    T.put(2,c,np.full(n,F),b,d,N,sc,.14,ph,(2,3),cu,.35,None,wx=1.15,**kw); sp=top[None]; T.put(0,c,np.array([F]),sp,norm(np.array([[.05,1,.03]])),Z3[None],.62,.14,.5,(1,4),.1,1.25,None,wx=.35,**kw)
    nf=[3,2,0][v]
    if nf:
        a=rng.uniform(0,6.28,nf); bf=P[-1]+azd(a,np.full(nf,np.pi/2))*.18-UP*.05; df=azd(a,np.radians(rng.uniform(50,75,nf))); q=np.repeat(np.arange(nf),2); alt=np.arange(2*nf)%2; nn=np.where(alt[:,None]>0,np.cross(df[q],upper(df)[q]),upper(df)[q])
        for L,g in((0,(2,3)),(1,(1,2))): T.put(L,c,np.full(2*nf,W),bf[q],df[q],nn,.95,.12,.4,g,np.where(alt>0,0,1.5),0.,None,**{**kw,'crown':.3})
    return T.finish(f'palm_royal_v{v}',trunkRadius=.24,trunkHeight=round(H+1.5,2),crownCentre=[round(float(q),2) for q in top],crownRadius=3.3)
# ------------------------------------------------------------------ conifers
@species('araucaria',3,mats=lambda:[barkmat('araucaria','araucaria'),leafmat('araucaria')])
def araucaria(v):
    c=S.load_cards('araucaria'); rng=np.random.default_rng(2301+v*7); T=Tree('araucaria',rng); H=[17.,23.,10.5][v]; Lm=[3.3,4.0,2.5][v]; y0=[2.2,3.4,.9][v]; dbh=[.42,.56,.26][v]; m=30; t=np.linspace(0,1,m); P=stem(rng,(0,0,0),(0,H,0),m,.004); r=dbh/2*(1.08-t)**.92+.10*dbh*np.exp(-t*H/.35)*2; r[-1]=.012; palm_trunk(T,P,r,1.0,(12,7,4),(1,3,7),.18); W=[];y=y0; 
    while y<H-.75: W.append(y); y+=(.44+.40*(1-(y/H)))*[1,1.08,.80][v]*rng.uniform(.9,1.1)
    B=[];D=[];N=[];Sx=[];Q=[];C=[];K=[]
    for j,y in enumerate(W):
        u=(y-y0)/(H-y0); nb=7 if u<.75 else 5; l=Lm*((1-u)**.86*.96+.10)*(.72+.28*min(1,u*6+.4))*rng.uniform(.92,1.05); a0=rng.uniform(0,6.28)
        for i in range(nb):
            a=a0+2*np.pi*(i+rng.uniform(-.13,.13))/nb; e=math.radians(np.interp(u,[0,.35,.8,1],[95,86,74,58])+rng.normal(0,3)); d=azd(np.array([a]),np.array([e]))[0]; B.append(np.array([np.interp(y,P[:,1],P[:,0]),y+rng.normal(0,.05),np.interp(y,P[:,1],P[:,2])])+d*.03); D.append(d); Sx.append(l*rng.uniform(.86,1.1)); C.append(-rng.uniform(.18,.42)); Q.append(a/6.283%1); K.append(u)
    B,D,Sx,C,Q,K=[np.array(x) for x in(B,D,Sx,C,Q,K)]; n=len(B); N=upper(D); s3=[c.names[f'spray{i}'] for i in range(3)]; ln=np.array([c.m[i]['box'][3] for i in s3]); rid=np.where(Sx<1.5,s3[2],np.array(s3[:2])[rng.integers(0,2,n)]); sc=Sx/np.where(rid==s3[2],ln[2],ln[0]); mid,ar,den=T.density(c,B,D,rid,sc); T.den=den; T.leafarea+=float(ar.sum()*2.2); kw=dict(ctr=np.array([0,H*.35,0]),crown=.35,sigma=.35,kext=.8,aomin=.18,ntop=.5,flut=.35,wtip=.30); w=.05+.22*K; X=np.cross(D,N); ord_=np.argsort(-Sx)
    rotn=lambda g:norm(N*math.cos(g)+X*math.sin(g))
    for g_,wx in((.0,1.05),(1.05,.80),(-1.05,.80)): T.put(0,c,rid[ord_],B[ord_],D[ord_],rotn(g_)[ord_],sc[ord_]*(1 if g_==0 else .97),w[ord_],Q[ord_],(2,4),C[ord_],.30 if g_==0 else 0.,rng.random(n)<.5,wx=wx,**kw)
    for g_,wx in((.5,1.0),(-.75,.85)): T.put(1,c,rid,B,D,rotn(g_),sc,w,Q,(2,2),C,.2,rng.random(n)<.5,wx=wx,**kw)
    T.put(2,c,rid,B,D,N,sc,w,Q,(2,2),C,.62,None,wx=1.12,**kw); tp=c.names['top']
    for L,k,g in((0,4,(2,3)),(1,3,(1,2)),(2,2,(1,1))): a=np.arange(k)*np.pi/k; T.put(L,c,np.full(k,tp),np.repeat((P[-1]-UP*.52)[None],k,0),np.repeat(UP[None],k,0),azd(a,np.full(k,np.pi/2)),.80,.28,.5,g,0.,0.,None,**kw)
    return T.finish(f'araucaria_v{v}',trunkRadius=round(dbh/2,3),trunkHeight=y0,crownCentre=[0,round(H*.45,2),0],crownRadius=round(Lm*.98,2))
@species('cypress',3,mats=lambda:[barkmat('cypress','cypress'),leafmat('cypress'),coremat('cypress')])
def cypress(v):
    c=S.load_cards('cypress'); rng=np.random.default_rng(2401+v*7); T=Tree('cypress',rng); H=[10.5,13.5,7.][v]; R=[1.05,1.25,.85][v]; y0=.35; m=18; t=np.linspace(0,1,m); P=stem(rng,(0,0,0),(0,H*.96,0),m,.004); r=(.05+.018*H)*(1.02-t)**.9; r[-1]=.01; palm_trunk(T,P,r,.9,(9,6,4),(1,3,7),.35)
    lob=pnoise(5+v,(2*np.pi,H),12,3); pf=lambda y:np.interp(y/H,[0,.04,.12,.30,.55,.80,.93,1.],[.42,.66,.88,1.,.90,.58,.28,.03])*R
    def pts(n,rad,jit): 
        y=rng.random(n*4)*(H-y0)+y0; k=rng.random(n*4)<pf(y)/R+.10; y=y[k][:n]; a=rng.uniform(0,6.28,len(y)); q=pf(y)*(rad+.13*lob(a,y))+rng.normal(0,jit,len(y)); return azd(a,np.full(len(y),np.pi/2))*q[:,None]+UP*y[:,None],a,y
    n=[2100,2500,1500][v]; p,a,y=pts(n,.86,.045); n=len(p); o=azd(a,np.full(n,np.pi/2)); D=norm(UP*1.+o*rng.uniform(.12,.55,(n,1))+rng.normal(0,.14,(n,3))); N=orth(o+rng.normal(0,.35,(n,3)),D); ph=(np.floor(y*1.1)*.37+a/6.283)%1
    T.leaves(c,p-D*.18,D,N,np.array(c.ids('twig'))[rng.integers(0,3,n)],rng.uniform(.95,1.45,n),.10+.30*(y/H)**1.5,ph,far=c.ids('bough'),centre=(0,H*.4,0),farN=190,farS=1.05,frac=(1,.42),curl=(-.35,.25),crown=.62,sigma=.28,kext=1.6,aomin=.14,ntop=.25,wtip=.05,flut=.5,tiers=((1.,0),(1.,0)),grid=((2,2),(1,2),(1,2)))
    for L,sd in((0,14),(1,9),(2,6)): yy=np.linspace(.6,H*.90,9); lathe(T.lod[L],'cypress_core',np.stack([pf(yy)*.66,yy],1),sd,ao=np.full(9,.35))
    return T.finish(f'cypress_v{v}',trunkRadius=round(float(r[2]),3),trunkHeight=1.2,crownCentre=[0,round(H*.42,2),0],crownRadius=round(R*1.1,2))
# ------------------------------------------------------------------ banana, agave, papyrus
@species('banana',3,mats=lambda:[leafmat('banana')])
def banana(v):
    c=S.load_cards('banana'); rng=np.random.default_rng(2501+v*7); T=Tree('banana',rng); st=[4,3,5][v]; HH=[2.9,3.6,2.1][v]; rect=c.m[c.names['stem']]['uv']; LV=[]
    for q in range(st):
        a=q*2.1+rng.uniform(0,1); off=np.array([math.cos(a),0,math.sin(a)])*(.0 if q==0 else rng.uniform(.28,.62)); H=HH*(1 if q==0 else rng.uniform(.45,.9)); P=stem(rng,off,off*1.25+np.array([rng.normal(0,.08),H,rng.normal(0,.08)]),9,.02); r=np.linspace(.115,.055,9)*(H/HH)**.5; 
        for L,sd in((0,12),(1,7),(2,4)): j=[range(9),(0,3,6,8),(0,8)][L]; tube_uv(T.lod[L],T.leaf,P[list(j)],r[list(j)],sd,rect,np.linspace(0,.16,len(j)),.5,np.linspace(.5,.8,len(j)),reps=2)
        T.volume+=float(np.pi*.09**2*H); nl=[9,9,8][v] if q==0 else 6
        for i in range(nl): k=(i+.5)/nl; LV.append((P[-1]-UP*.10*k,i*GA+rng.normal(0,.2),math.radians(6+92*k**.85+rng.normal(0,6)),k,H/HH,q))
    b=np.array([x[0] for x in LV]); a=np.array([x[1] for x in LV]); e=np.array([x[2] for x in LV]); k=np.array([x[3] for x in LV]); hs=np.array([x[4] for x in LV]); n=len(b); d=azd(a,e); rid=np.array([c.names[f'leaf{i}'] for i in range(3)])[np.clip((k*2.6+rng.uniform(-.3,.5,n)).astype(int),0,2)]; sc=(.72+.32*hs)*rng.uniform(.9,1.1,n)*(.75+.3*np.clip(k*3,0,1)); mid,ar,den=T.density(c,b,d,rid,sc); T.den=den; T.leafarea+=float(ar.sum()); N=orth(UP+rng.normal(0,.18,(n,3)),d); cu=.35+1.15*k*rng.uniform(.7,1.25,n); fo=np.where(k<.12,.95,rng.uniform(-.30,.28,n)); kw=dict(ctr=np.array([0,HH*.8,0]),crown=.30,sigma=.5,kext=.55,aomin=.25,wtip=.55,flut=.8,ntop=.5); ph=rng.random(n)
    for L,g in((0,(4,9)),(1,(2,5)),(2,(2,2))): T.put(L,c,rid,b,d,N,sc,.16,ph,g,cu,fo,rng.random(n)<.5,**kw)
    nd=[7,5,6][v]; a=rng.uniform(0,6.28,nd); bd=np.stack([np.cos(a)*.08,HH*rng.uniform(.62,.95,nd),np.sin(a)*.08],1); dd=azd(a,np.radians(rng.uniform(155,176,nd)))
    for L,g in((0,(3,4)),(1,(1,2)),(2,(1,1))): T.put(L,c,np.full(nd,c.names['dead']),bd,dd,orth(azd(a,np.full(nd,np.pi/2)),dd),rng.uniform(.75,1.05,nd),.12,.5,g,-.15,rng.uniform(.3,.9,nd),None,**kw)
    return T.finish(f'banana_v{v}',trunkRadius=.12,trunkHeight=round(HH*.9,2),crownCentre=[0,round(HH,2),0],crownRadius=1.9)
def blade(M,mat,rect,b,d,n,L,W,curl,nu,nv,chan=.35,thick=.0,wind=0.,phase=.5,ao0=.35,twist=0.,ao1=1.,wmul=None):
    """thick succulent blade: channelled upper face + keeled lower face sharing the region texture. all args arrays (N,)"""
    N=len(b); P,nr=ribbon_grid(b,d,n,L,W,nu,nv,curl=curl,fold=chan,twist=twist); t=np.linspace(0,1,nv+1); u=np.linspace(0,1,nu+1); U=rect[0]+(rect[2]-rect[0])*u; V=rect[3]+(rect[1]-rect[3])*t; U,V=np.meshgrid(U,V); uv=np.broadcast_to(np.stack([U,V],-1),(N,)+U.shape+(2,)); a=np.broadcast_to((ao0+(ao1-ao0)*np.clip(t*2.2,0,1)**.7)[None,:,None],P.shape[:3]); w=np.broadcast_to((np.asarray(wind)*np.ones(N))[:,None,None]*(t**2)[None,:,None],P.shape[:3]); ph=np.broadcast_to((np.asarray(phase)*np.ones(N))[:,None,None],P.shape[:3]); C=np.stack([w,ph,np.zeros_like(w),a],-1); I=grid_idx(N,nu,nv)
    M.add(mat,P,nr,uv,C,I)
    if thick:
        q=(1-np.abs(u*2-1))[None,None,:]*thick*(np.clip(1-t,0,1)**.6)[None,:,None]*np.asarray(W).reshape(-1,1,1); P2=P-nr*q[...,None]-nr*.0015; sl=np.gradient(P2,axis=2); nn=norm(np.cross(np.gradient(P2,axis=1),sl)); M.add(mat,P2,nn,uv,np.stack([w,ph,np.zeros_like(w),a*.8],-1),I[:,[0,2,1]])
@species('agave',4,mats=lambda:[leafmat('agave',cut=.5,shading='foliage')])
def agave(v):
    c=S.load_cards('agave'); rng=np.random.default_rng(2601+v*7); T=Tree('agave',rng); kind=['americana','marginata','attenuata','americana'][v]; L0=[1.35,1.0,.62,.75][v]; W0=[.23,.17,.155,.15][v]; n=[34,32,30,26][v]; k=(np.arange(n)+.5)/n; a=np.arange(n)*GA+rng.normal(0,.06,n); el=np.radians(5+82*k**.80+rng.normal(0,3,n)); d=azd(a,el); o=azd(a,np.full(n,np.pi/2)); base=.0 if v!=2 else .22; b=o*(.015+.09*L0*k)[:,None]+UP*(base+.16*L0*(1-k)**1.2)[:,None]-UP*.02; L=L0*rng.uniform(.88,1.08,n)*(.62+.42*np.clip(k*2.4,0,1)); W=W0*(.62+.42*np.clip(k*2.6,0,1)); cu=(rng.uniform(-.35,.55,n) if v!=2 else rng.uniform(.1,.9,n)); rect=c.m[c.names[kind]]['uv']; N=orth(UP*1.-o*.6,d); ph=rng.random(n)
    if v==0: j=rng.choice(np.nonzero(k>.45)[0],3,replace=False); cu[j]+=rng.uniform(.9,1.5,3)   # some folded blades
    for lod,(nu,nv,th) in enumerate(((4,8,.32),(2,5,.28),(2,3,0.))):
        M=T.lod[lod]; q=np.arange(n)[::-1] if lod<2 else np.arange(n)[::-1][rng.permutation(n)[:int(n*.8)]]; blade(M,T.leaf,rect,b[q],d[q],N[q],L[q],W[q]*(1.1 if lod==2 else 1),cu[q],nu,nv,.42 if v!=2 else .30,th,.10,ph[q],.30)
    dr=c.m[c.names['dry']]['uv']; m=[7,4,3,0][v]
    if m: aa=rng.uniform(0,6.28,m); dd=azd(aa,np.radians(rng.uniform(88,99,m))); [blade(T.lod[l],T.leaf,dr,azd(aa,np.full(m,np.pi/2))*.05+UP*.05,dd,upper(dd),np.full(m,L0*.72),np.full(m,W0*.7),rng.uniform(-.1,.4,m),nu,nv,.5,0.,.0,.5,.4) for l,(nu,nv) in enumerate(((3,6),(2,4),(1,2)))]
    if v==2:
        for l,sd in((0,10),(1,6),(2,4)): T.lod[l].tube(T.leaf,np.array([[0,-.03,0],[0,.12,0],[0,.30,0]]),[.05,.045,.035],sd) if False else tube_uv(T.lod[l],T.leaf,np.array([[0,-.03,0],[0,.12,0],[0,.30,0]]),[.05,.045,.035],sd,dr,0.,.5,.5)
    T.volume=float((L*W*W*.10).sum()); return T.finish(f'agave_v{v}',form=['americana','marginata','attenuata','americana_young'][v],trunkRadius=.12,trunkHeight=.3,crownCentre=[0,round(L0*.42,2),0],crownRadius=round(L0*.98,2))
@species('papyrus',3,mats=lambda:[leafmat('papyrus')])
def papyrus(v):
    c=S.load_cards('papyrus'); rng=np.random.default_rng(2701+v*7); T=Tree('papyrus',rng); n=[46,62,26][v]; H=[1.75,2.2,1.25][v]; R=[.42,.55,.28][v]; a=rng.uniform(0,6.28,n); q=np.sqrt(rng.random(n))*R; b=azd(a,np.full(n,np.pi/2))*q[:,None]; e=np.radians(4+34*(q/R)+rng.normal(0,5,n)); d=azd(a+rng.normal(0,.4,n),e); l=H*rng.uniform(.55,1.08,n); rect=c.m[c.names['culm']]['uv']; E=[];ED=[]
    cr=[curve(b[i],d[i],l[i],5,droop=.28*(q[i]/R),wob=.03,rng=rng) for i in range(n)]
    for L,sd,f in((0,4,1.),(1,3,.6),(2,3,.35)):
        for i in range(int(n*f)): j=[range(6),(0,3,5),(0,5)][L]; tube_uv(T.lod[L],T.leaf,cr[i][list(j)],np.linspace(.0095,.0062,len(j))*(1/f)**.4,sd,rect,np.linspace(0,.5,len(j))**1.5,(i*.37)%1,np.linspace(.35,.85,len(j)),reps=1)
    E=np.array([x[-1] for x in cr]); ED=norm(np.array([x[-1]-x[-2] for x in cr])); T.den=Density(E,np.full(n,.05),h=.09,pad=.4); kw=dict(ctr=np.array([0,H*.5,0]),crown=.55,sigma=.16,kext=2.2,aomin=.3,wtip=.12,flut=1.); U=[c.names[k] for k in('umbel0','umbel1','young','top')]; yg=l<H*.68; sc=rng.uniform(.85,1.15,n)
    for L,k,g,f in((0,3,(2,2),1.),(1,3,(1,1),.72),(2,2,(1,1),.62)):
        m=int(n*f); 
        for j in range(k): ang=j*np.pi/k+rng.uniform(0,3,m); s=orth(azd(ang,np.full(m,np.pi/2)),ED[:m]); T.put(L,c,np.where(yg[:m],U[2],np.array(U[:2])[rng.integers(0,2,m)]),E[:m],ED[:m],s,sc[:m]*(1/f)**.4,.5,rng.random(m),g,0.,0.,None,**kw)
        if L<2: T.put(L,c,np.full(m,U[3]),E[:m]+ED[:m]*.03,orth(azd(rng.uniform(0,6.28,m),np.full(m,np.pi/2)),ED[:m]),ED[:m],sc[:m]*(1/f)**.4*.95,.5,rng.random(m),(2,2),0.,-.25,None,**kw)
    m=[12,16,8][v]; aa=np.arange(m)*GA; T.put(0,c,np.full(m,c.names['base']),azd(aa,np.full(m,np.pi/2))*R*rng.uniform(.3,1,(m,1)),norm(azd(aa,np.radians(rng.uniform(5,28,m)))),azd(aa,np.full(m,np.pi/2)),rng.uniform(.8,1.2,m),.05,.5,(1,2),.3,0.,None,**kw); q=np.arange(0,m,2); T.put(1,c,np.full(len(q),c.names['base']),azd(aa[q],np.full(len(q),np.pi/2))*R*.6,np.repeat(UP[None],len(q),0),azd(aa[q],np.full(len(q),np.pi/2)),1.2,.05,.5,(1,1),0.,0.,None,**kw)
    return T.finish(f'papyrus_v{v}',trunkRadius=0.,trunkHeight=0.,crownCentre=[0,round(H*.9,2),0],crownRadius=round(R+H*.33,2))
# ------------------------------------------------------------------ clipped trees, saplings
class Body:
    """surface of a clipped body (ball, box, cylinder, cone) cut into quads of about `cell` metres.  patches: [(f(s,t) -> point, outward normal), area, kind side|top|under]"""
    def __init__(s,kind,c,r,cell=.48,rho=.16,seed=0,amp=.022):
        s.c=c=np.asarray(c,float); s.r=r=np.asarray(r,float); s.kind=kind; s.p=[]; rho=min(rho,r.min()*.35); g=np.random.default_rng(seed); s.K=norm(g.normal(0,1,(7,3)))*(2*np.pi/g.uniform(.55,1.9,7))[:,None]; s.F=g.uniform(0,6.28,7); s.A=amp*g.uniform(.5,1.,7)/1.6
        X,Y,Z=np.eye(3); E=[(X,Y,Z,'side'),(-Z,Y,X,'side'),(-X,Y,-Z,'side'),(Z,Y,-X,'side'),(X,-Z,Y,'top'),(X,Z,-Y,'under')]      # right, up, outward of the six faces of a cube
        if kind in('box','ball'):
            for ex,ey,ez,k in E:
                a,b,h=[float(np.abs(q)@r) for q in(ex,ey,ez)]; L=(2*a,2*b) if kind=='box' else (a*1.5708,b*1.5708); nx,ny=[max(1,int(round(q/cell))) for q in L]
                for i in range(nx):
                    for j in range(ny):
                        def f(u,v,i=i,j=j,nx=nx,ny=ny,ex=ex,ey=ey,ez=ez,a=a,b=b,h=h):
                            u,v=(i+u)/nx*2-1,(j+v)/ny*2-1
                            if kind=='ball': d=norm(np.tan(u*np.pi/4)[...,None]*ex+np.tan(v*np.pi/4)[...,None]*ey+ez); return d*r,norm(d/r)
                            p=(u*a)[...,None]*ex+(v*b)[...,None]*ey+h*ez; q=np.clip(p,-(r-rho),r-rho); n=norm(p-q); return q+rho*n,n
                        s.p.append((f,L[0]*L[1]/nx/ny*(1 if kind=='box' else .85),k))
        else:
            R,h=float(r[0]),float(r[1]); wd=(lambda y:R) if kind=='cyl' else (lambda y:R*(.09+.91*np.clip((1-y/h)/2,0,1))); sl=0. if kind=='cyl' else R/(2*h); ln=2*h*math.sqrt(1+sl*sl); m=max(2,int(round(ln/cell)))
            for j in range(m):
                ym=-h+2*h*(j+.5)/m; na=max(3,int(round(2*np.pi*wd(ym)/cell)))
                for i in range(na):
                    def f(u,v,i=i,j=j,na=na):
                        a=2*np.pi*(i+u)/na; y=-h+2*h*(j+v)/m; w=wd(y); o=np.stack([np.sin(a),0*a,np.cos(a)],-1)
                        if kind=='cone': return o*w[...,None]+y[...,None]*UP,norm(o+UP*sl)
                        q=o*(R-rho)+np.clip(y,-(h-rho),h-rho)[...,None]*UP; n=norm(o*R+y[...,None]*UP-q); return q+rho*n,n
                    s.p.append((f,2*np.pi*wd(ym)/na*ln/m,'side'))
            for ey,ez,k in((-Z,Y,'top'),(Z,-Y,'under')):
                if kind=='cone' and k=='top': continue
                nx=max(1,int(round(1.8*R/cell)))
                for i in range(nx):
                    for j in range(nx):
                        def f(u,v,i=i,j=j,ey=ey,ez=ez,nx=nx):
                            u,v=(i+u)/nx*2-1,(j+v)/nx*2-1; x,z=u*np.sqrt(1-v*v/2)*R,v*np.sqrt(1-u*u/2)*R; p=x[...,None]*X+z[...,None]*ey; w=np.maximum(np.hypot(x,z),1e-6)[...,None]; q=p*np.minimum(1,(R-rho)/w)+(h-rho)*ez; n=norm(p+h*ez-q); return q+rho*n,n
                        s.p.append((f,np.pi*R*R/nx/nx,k))
        s.area=np.array([q[1] for q in s.p])
    def at(s,k,u,v,lift=0.):
        """point and normal of patch k with the bulges of a hand-cut plant"""
        p,n=s.p[k][0](np.asarray(u,float),np.asarray(v,float)); x=p@s.K.T+s.F; h=(np.sin(x)*s.A).sum(-1); g=(np.cos(x)*s.A)@s.K; g=g-n*(g*n).sum(-1,keepdims=True); return s.c+p+n*(h+lift)[...,None],norm(n-g)
def leaf_skin(T,L,cards,ids,B,div,lift=0.,ao=1.,seed=0,wind=.03,inset=0.):
    """closed cover of leaf mats on a Body"""
    rng=np.random.default_rng(seed); g=np.linspace(0,1,div+1); u,v=np.meshgrid(g,g); k0=B.kind=='ball' and len(B.p)==6
    for k,(f,a,w) in enumerate(B.p):
        P,n=B.at(k,u,v,lift); r=cards.m[ids[rng.integers(0,len(ids))]]['uv']; s,t=(u,v) if rng.random()<.5 else (1-u,v)
        if w!='side':
            for _ in range(rng.integers(0,4)): s,t=1-t,s
        s=.012+.976*s; t=.012+.976*t; y=P[...,1]; A=ao*(.72+.28*np.clip(n[...,1]+1,0,1))*(.45+.55*np.clip(y/.35,0,1)**.7); T.lod[L].add(T.leaf,P,n,np.stack([r[0]+(r[2]-r[0])*s,r[3]+(r[1]-r[3])*t],-1),np.stack([np.full(u.shape,wind),np.full(u.shape,rng.random()),np.full(u.shape,.12),A],-1),grid_idx(1,div,div))
def fringe(T,L,cards,ids,B,dens,scale,grid,seed=0,sink=.055,wind=.04):
    """short shoots that stand out of the cut surface"""
    rng=np.random.default_rng(seed); m=int(round(B.area.sum()*dens)); k=rng.choice(len(B.p),m,p=B.area/B.area.sum()); u,v=rng.random((2,m)); P=np.zeros((m,3)); n=np.zeros((m,3))
    for q in np.unique(k): j=k==q; P[j],n[j]=B.at(q,u[j],v[j])
    D=norm(n+UP*rng.uniform(.0,.9,(m,1))*(n[:,1:2]>-.7)+rng.normal(0,.42,(m,3))); N=orth(n*.6+UP*.7*(n[:,1:2]>-.7)+rng.normal(0,.35,(m,3)),D); a=(.72+.28*np.clip(n[:,1]+1,0,1))*(.5+.5*np.clip(P[:,1]/.35,0,1))*rng.uniform(.78,1.,m); T.put(L,cards,np.asarray(ids)[rng.integers(0,len(ids),m)],P-n*sink*scale,D,N,rng.uniform(.62,.98,m)*scale,wind,rng.random(m),grid,rng.uniform(-.1,.5,m),0.,rng.random(m)<.5,ctr=None,crown=0.,aofix=a,wtip=.03); T.leafarea+=.012*m if L==0 else 0.
def core_mesh(T,kind,c,r,mats,k=.86,ao=.30,inset=None):
    c=np.asarray(c,float); r=np.asarray(r,float); e=r*k if inset is None else np.maximum(r-inset,r*.55)
    for L,sg in((0,16),(1,10),(2,8)):
        mat=mats if isinstance(mats,str) else mats[min(L,1)]
        if kind=='box': box_core(T,L,c-e,c+e,mat); continue
        if kind=='ball': a=np.linspace(0,np.pi,max(5,sg//2)+1); pr=np.stack([np.maximum(np.sin(a),1e-3)*e[0],c[1]-np.cos(a)*e[1]],1)
        elif kind=='cone': pr=np.array([[.01,c[1]-e[1]],[e[0],c[1]-e[1]],[e[0]*.5,c[1]],[.01,c[1]+e[1]]])
        else: pr=np.array([[.01,c[1]-e[1]],[e[0],c[1]-e[1]],[e[0],c[1]+e[1]],[.01,c[1]+e[1]]])
        lathe(T.lod[L],mat,pr,sg,ao=np.full(len(pr),ao)); m=T.lod[L].parts[mat][-1]; m[0][:,0]+=c[0]; m[0][:,2]+=c[2]
FIG=['ball','cube','cone','three_balls','ball_small','ball_large','cube_small','cube_large','column','drum']
@species('ficus_topiary',10,mats=lambda:[barkmat('ficus_topiary','ficus'),leafmat('ficus_topiary'),coremat('ficus_topiary'),material('ficus_topiary_core_far',None,'bark',rough=1.,base=(.026,.040,.012,1.))])
def ficus_topiary(v):
    """clipped figs: two closed layers of leaf mats over a dark core, short shoots standing out of the cut surface; limbs of the big ones enter the crown from below"""
    c=S.load_cards('ficus_topiary'); rng=np.random.default_rng(3001+v*7); T=Tree('ficus_topiary',rng); big=v in(5,7,8,9); sh=[[('ball',(0,2.35,0),(.95,.92,.95))],[('box',(0,2.55,0),(1.05,1.05,1.05))],[('cone',(0,1.75,0),(.80,1.55,.80))],[('ball',(0,1.05,0),(.72,.68,.72)),('ball',(0,2.15,0),(.55,.52,.55)),('ball',(0,2.98,0),(.36,.35,.36))],
        [('ball',(0,.98,0),(.56,.54,.56))],[('ball',(0,3.70,0),(1.85,1.72,1.85))],[('box',(0,1.05,0),(.60,.60,.60))],[('box',(0,3.45,0),(1.60,1.50,1.60))],[('cyl',(0,2.45,0),(.80,1.95,.80))],[('cyl',(0,3.60,0),(1.90,1.60,1.90))]][v]; H=max(q[1][1]+q[2][1] for q in sh); th=min(q[1][1]-q[2][1] for q in sh); P=stem(rng,(0,-.05,0),(0,H*.85,0),12,.012); r=np.linspace([.095,.12,.06,.07,.045,.15,.05,.16,.10,.13][v],.03,12)+.03*np.exp(-np.linspace(0,1,12)*H/.2); palm_trunk(T,P,r,.8,(12,7,4),(1,2,5),.06)
    if th>.7:      # limbs: the trunk forks below the leaves
        R=sh[0][2][0]; nl=[4,5,0,0,0,7,0,7,5,8][v]; a0=rng.uniform(0,6.28); y0=th-(.12 if not big else .30)
        for i in range(nl):
            a=a0+2*np.pi*(i+rng.uniform(-.25,.25))/nl; o=azd(np.array([a]),np.array([np.pi/2]))[0]; b=np.array([np.interp(y0,P[:,1],P[:,0]),y0-rng.uniform(0,.22 if big else .08),np.interp(y0,P[:,1],P[:,2])]); f=rng.uniform(.30,.48) if sh[0][0]=='ball' else rng.uniform(.55,.8); e=np.array([0,sh[0][1][1]-sh[0][2][1]*.45 if sh[0][0]=='ball' else th+.22,0])+o*R*f; q=np.stack([b,b+(e-b)*([.30,.60,.30] if sh[0][0]=='ball' else [.42,.62,.42])+rng.normal(0,.02,3),e]); q=np.array([(1-t)**2*q[0]+2*t*(1-t)*q[1]+t*t*q[2] for t in np.linspace(0,1,6)]); rr=np.linspace(.042,.020,6) if big else np.linspace(.024,.012,6)
            for L,sd in((0,7),(1,5),(2,3)): j=[range(6),(0,2,5),(0,5)][L]; T.lod[L].tube(T.bark,q[list(j)],rr[list(j)]*[1,1,1.15][L],sd,metres=.8,wind=.03,rep=1)
    mt,tw=c.ids('mat'),c.ids('twig')
    for q,(k,cc,rr) in enumerate(sh):
        sd=v*31+q; B=Body(k,cc,rr,seed=sd,amp=.022 if big else .014,rho=.20 if big else .12); one=min(rr)<.5; core_mesh(T,k,cc,rr,('ficus_topiary_core','ficus_topiary_core_far'),inset=.13); hi=int(len(B.p)<30)
        leaf_skin(T,0,c,mt,B,3+hi,0.,.86,sd); leaf_skin(T,0,c,mt,B,2+hi,-.05,.52,sd+1); fringe(T,0,c,tw,B,(62 if big else 92),1.,(1,2),sd+2)
        leaf_skin(T,1,c,mt,B,2,0.,.90,sd); fringe(T,1,c,tw,B,20 if big else 30,1.15,(1,1),sd+3)
        leaf_skin(T,2,c,mt,B,1+hi,0.,.94,sd); fringe(T,2,c,tw,B,6 if big else 14,1.35,(1,1),sd+4)
    T.den=None; return T.finish(f'ficus_topiary_v{v}',form=FIG[v],trunkRadius=round(float(r[2]),3),trunkHeight=round(th,2),crownCentre=[0,round((H+th)/2,2),0],crownRadius=round(max(q[2][0] for q in sh),2))
STK=lambda:material('young_tree_stake','tex/veg/bark_palmrough.gtex','bark',base=(1.5,1.25,.95,1))
@species('young_tree',3,mats=lambda:[material('young_tree_bark','tex/veg/bark_smooth.gtex','bark'),material('young_ficus_leaf','tex/veg/ficus.gtex','leaf'),material('young_molle_leaf','tex/veg/molle_costeno.gtex','leaf'),material('young_tipa_leaf','tex/veg/tipa.gtex','leaf'),STK()])
def young_tree(v):
    sp=['ficus','molle_costeno','tipa'][v]; c=S.load_cards(sp); H=[3.3,2.9,3.8][v]
    def stakes(T,sk,cards,rng,cc,cr):
        for i in range([2,3,2][v]):
            a=2*np.pi*i/[2,3,2][v]+.4; b=np.array([math.cos(a)*.27,-.05,math.sin(a)*.27]); P=np.array([b,b*[.92,0,.92]+[0,.95,0],b*[.84,0,.84]+[0,1.75,0]])
            for L,sd in((0,7),(1,5),(2,3)): T.lod[L].tube('young_tree_stake',P[[0,2]] if L else P,.024,sd,metres=.6,rep=1); 
            for L in(0,1): lathe(T.lod[L],'young_tree_stake',[(1e-3,1.75),(.024,1.75)][::-1],7 if L==0 else 5); q=T.lod[L].parts['young_tree_stake'][-1]; q[0][:,0]+=P[2,0]; q[0][:,2]+=P[2,2]
            for y in(1.25,): T.lod[0].tube('young_tree_stake',np.array([[P[1,0]*.95,y,P[1,2]*.95],[0,y+.02,0]]),.006,4,metres=.3)
    return broadleaf('young_tree',v,3101+v*7,c,trunk_h=[1.55,1.35,1.8][v],dbh=[.062,.055,.070][v],crown_c=(0,[2.45,2.1,2.9][v],0),crown_r=([.72,.75,.85][v],[.82,.70,.80][v],[.70,.72,.80][v]),nclump=[30,28,26][v],mats=('young_tree_bark',['young_ficus_leaf','young_molle_leaf','young_tipa_leaf'][v]),scaffold=5,scaf_len=.38,D=.10,di=1.5,dk=.2,tip=.0026,clumpR=.30,npt=16,metres=.45,roots=0,rsdf=9.,tris=(0,0,0),card_rmax=.0075,per=2.6,rid=c.ids('twig'),scale=(.55,.80),far=c.ids('bough'),fill=1.2,fillS=(.42,.6),N0=[620,620,560][v],leaf=dict(kext=1.0,sigma=.3,frac=(1,.44),farN=60,farS=.62),wob=.05,rmin=(.002,.005,.012),flare=1.2,extra=stakes,minh=.8,meta={'species':sp})
# ------------------------------------------------------------------ bougainvillea: wall climber (v0-2) and bush (v3-5), magenta / orange / white
@species('bougainvillea',7,mats=lambda:[barkmat('bougainvillea','shrub'),leafmat('bougainvillea')])
def bougainvillea(v):
    c=S.load_cards('bougainvillea'); col=('mag','org','wht','mag','mag','org','wht')[v]; fl=c.ids(col); lf=c.ids('leaf'); far=[c.names['bough_'+col]]; rid=lambda P,J,tip,rng,cc,cr:np.where(rng.random(len(P))<np.clip(.30+.62*np.clip((np.linalg.norm((P-cc)/cr,axis=1)-.45)/.4,0,1),0,.9),np.array(fl)[rng.integers(0,len(fl),len(P))],np.array(lf)[rng.integers(0,len(lf),len(P))])
    if v<4: return S.bush('bougainvillea',v,3201+v*7,c,[1.9,2.2,1.6,2.9][v],[1.25,1.4,1.1,1.65][v],[62,76,52,96][v],rid=rid,far=far,N0=[1800,2100,1500,2700][v],per=2.5,scale=(.62,.95),D=.11,dbh=.13,farS=.85,farN=140,kext=1.3,sig=.30,clump=.34,card=dict(out=.6),meta={'form':'bush','colour':col})
    W,H=[(1.75,2.9),(1.55,3.1),(1.85,2.7)][v-4]
    def env(rng):
        P=[]
        for i in range(9): x=W*(-.92+1.84*(i+.5)/9)+rng.normal(0,.08); y=H-.28+rng.normal(0,.10)-.14*(x/W)**2; P.append(ell(rng,420,(x,y,.30+rng.normal(0,.05)),(.36,.33+rng.uniform(0,.08),.30),shell=.3))
        for i in range(12): x=W*(-.9+1.8*(i+rng.uniform(.2,.8))/12); l=rng.uniform(.45,1.55); P.append(ell(rng,330,(x,H-.45-l*.5,.28+rng.uniform(-.05,.10)),(.24,l*.56,.20),shell=.3))
        P.append(ell(rng,360,(rng.normal(0,.2),H*.52,.20),(.62,H*.24,.15),shell=.3)); P=np.concatenate(P); return P[P[:,2]>.05]
    return broadleaf('bougainvillea',v,3201+v*7,c,trunk_h=.9,dbh=.11,crown_c=(0,H-.75,.28),crown_r=(W,1.15,.42),nclump=150,envelope=env,stems=3,stem_spread=.09,trunk_path=lambda rng:stem(rng,(rng.normal(0,.10),-.02,.15+rng.uniform(0,.05)),(rng.normal(0,.22),1.0,.10),7,.05),scaffold=6,scaf_len=.42,scaf_ang=(8,42),D=.12,di=2.2,dk=.24,tip=.0024,trop=(0,.05,0),clumpR=.30,npt=16,metres=.5,roots=0,rsdf=9.,tris=(0,0,0),card_rmax=.0060,per=2.9,rid=rid,scale=(.62,.92),far=far,N0=2900,fill=1.5,fillS=(.55,.8),ctr=np.array([0,H-1.0,-.5]),keep=lambda P,D:(P[:,2]+D[:,2]*.3>.03),card=dict(droop=.12,out=.55),leaf=dict(kext=1.2,crown=.5,sigma=.28,frac=(1,.42),farS=.85,farN=150,aomin=.14),wob=.10,lean=0.,rmin=(.0015,.004,.012),flare=1.,minh=.05,smooth_it=2,meta={'form':'wall','colour':col,'attach':'back plane z=0 against the wall, faces +Z'})
# ------------------------------------------------------------------ hedge module (1 m along X)
@species('hedge',5,mats=lambda:[leafmat('hedge'),coremat('hedge'),material('hedge_core_far',None,'bark',rough=1.,base=(.030,.050,.012,1.))])
def hedge(v):
    c=S.load_cards('hedge'); rng=np.random.default_rng(3301+v*7); T=Tree('hedge',rng); H=[1.0,1.0,1.0,1.0,.45][v]; W=[.60,.60,.60,.60,.40][v]; ends=(1,1); mats_=c.ids('mat'); tw=c.ids('twig'); q=[pnoise(77+k,(1.,1.),10,3) for k in range(3)]; amp=.016; hh=H/2; cell=.5 if H>.6 else .25 if False else .5
    F=[]  # (origin, ex, ey, width, height, noise)
    F.append(((-.5,0,W/2),(1,0,0),(0,1,0),1.,H,q[0])); F.append(((.5,0,-W/2),(-1,0,0),(0,1,0),1.,H,q[1])); F.append(((-.5,H,W/2),(1,0,0),(0,0,-1),1.,W,q[2]))
    if ends[1]: F.append(((.5,0,W/2),(0,0,-1),(0,1,0),W,H,q[0])); F.append(((-.5,0,-W/2),(0,0,1),(0,1,0),W,H,q[1]))
    def face(L,f,div,lift,seed):
        O,ex,ey,w,h,nz=f; O,ex,ey=[np.asarray(a,float) for a in(O,ex,ey)]; ez=np.cross(ex,ey); r2=np.random.default_rng(seed); nx,ny=max(1,int(round(w/.5))),max(1,int(round(h/.5))); cw,ch=w/nx,h/ny; g=np.linspace(0,1,div+1)
        edge=lambda u,v_:-.035*(np.clip(1-(h-v_)/.09,0,1)**2)*(ez[1]<.5)-(.035*(np.clip(1-v_/.09,0,1)**2+np.clip(1-(h-v_)/.09,0,1)**2) if ez[1]>.5 else 0)
        Hf=lambda u,v_:amp*nz(u,v_)+edge(u,v_)+lift; e=.01
        for i in range(nx):
            for j in range(ny):
                u,w_=np.meshgrid((i+g)*cw,(j+g)*ch); P=O+u[...,None]*ex+w_[...,None]*ey+Hf(u,w_)[...,None]*ez; du=(Hf(u+e,w_)-Hf(u-e,w_))/(2*e); dv=(Hf(u,w_+e)-Hf(u,w_-e))/(2*e); n=norm(ez-du[...,None]*ex-dv[...,None]*ey+UP*.12); R=c.m[mats_[r2.integers(0,len(mats_))]]['uv']; s,t=np.meshgrid(g,g); 
                if r2.random()<.5: s=1-s
                s=.012+.976*s; t=.012+.976*t; y=P[...,1]; ao=np.clip(.45+.55*np.clip(y/.30,0,1)**.7,0,1)*(.80 if lift<0 else 1.); T.lod[L].add(T.leaf,P,n,np.stack([R[0]+(R[2]-R[0])*s,R[3]+(R[1]-R[3])*t],-1),np.stack([.03+.05*y/H,np.full(u.shape,.5),np.full(u.shape,.12),ao],-1),grid_idx(1,div,div))
    for L,dv in((0,5),(1,2),(2,1)):
        for k,f in enumerate(F):
            face(L,f,dv,.0,k+v*11)
            if L==0: face(L,f,3,-.035,k+50+v*11)
        x=.5-.03; box_core(T,L,(-x,0,-W/2+.075),(x,H-.075,W/2-.075),'hedge_core' if L==0 else 'hedge_core_far')
    T.den=None
    # the leafy fringe: everywhere on LOD0, mostly along the upper rim on LOD1, only there on LOD2; evenly spaced, tufts would repeat every metre
    for L,dens,rim,sc,g in((0,95,0,1.,(1,2)),(1,16,20,1.12,(1,1)),(2,0,15,1.25,(1,1))):
        for f in F:
            O,ex,ey,w,h,nz=f; ex,ey=np.asarray(ex,float),np.asarray(ey,float); ez=np.cross(ex,ey); m=int(w*h*dens); u,w_=rng.random(m)*w,rng.random(m)*h; e=int(w*rim)
            if e and ez[1]<.5: m+=e; u=np.r_[u,(np.arange(e)+rng.uniform(.15,.85,e))/e*w]; w_=np.r_[w_,h-rng.uniform(.005,.05,e)]
            if not m: continue
            p=np.asarray(O)+u[:,None]*ex+w_[:,None]*ey+(amp*nz(u,w_)-.055*sc)[:,None]*ez; d=norm(ez+UP*rng.uniform(.0,.9,(m,1))+rng.normal(0,.42,(m,3))); d[m-e if ez[1]<.5 else m:]=norm(ez*.45+UP+rng.normal(0,.28,(m,3)))[m-e if ez[1]<.5 else m:]; n=orth(ez*.6+UP*.7+rng.normal(0,.35,(m,3)),d); T.put(L,c,np.array(tw)[rng.integers(0,len(tw),m)],p,d,n,rng.uniform(.62,.95,m)*sc,.06,rng.random(m),g,rng.uniform(-.1,.5,m),0.,rng.random(m)<.5,ctr=None,crown=0.,aofix=np.clip(.5+.5*np.clip(p[:,1]/.3,0,1),0,1)*rng.uniform(.75,1.,m),wtip=.03)
    T.volume=H*W*.02; return T.finish(f'hedge_v{v}',form=['box','box','box','box','low_box'][v],length=1.0,depth=W,trunkRadius=0.,trunkHeight=0.,crownCentre=[0,H/2,0],crownRadius=.5,box=[-.5,0,-W/2,.5,H,W/2])
# ------------------------------------------------------------------ ivy on a wall, 2 x 2 m
@species('ivy_wall',4,mats=lambda:[leafmat('ivy_wall')])
def ivy_wall(v):
    """back plane z=0, faces +Z, nominal piece x -1..1, y 0..2; the cover is ragged on all sides and reaches 10-15 cm further, so that pieces placed every 2 m close.  v0 v1 fill a wall, v2 hangs from its top edge, v3 climbs from its lower edge"""
    c=S.load_cards('ivy_wall'); rng=np.random.default_rng(3401+v*7); T=Tree('ivy_wall',rng); cell=.28; n=9; X0,Y0=-1.26,-.24; nz=pnoise(90+v,(2.52,2.52),12,4); dn=pnoise(190+v,(2.52,2.52),12,5)
    side=lambda x,y:1.10+.10*dn(x,y)-np.abs(x); top=lambda x,y:2.08+.09*dn(x+.6,.4)-y; low=lambda x,y:y+.10+.05*dn(x,1.9); m3=lambda *a:np.minimum.reduce(a)      # metres inside the border
    dist={0:lambda x,y:m3(side(x,y),top(x,y),low(x,y)),1:lambda x,y:m3(side(x,y),top(x,y),low(x,y)),2:lambda x,y:m3(side(x,y),2.02+.05*dn(x+.6,.4)-y,y-.62-.62*dn(x*1.3,.3)),3:lambda x,y:m3(side(x,y),low(x,y),1.22+.62*dn(x*1.3,.7)-.45*np.abs(x)-y)}[v]; cov=lambda x,y:np.clip(.5+dist(x,y)*4,0,1)
    hf=lambda u,w:.014+(.045+.022*nz(u,w))*(1-np.exp(-np.maximum(dist(u+X0,w+Y0)+.06,0.)/.12)); msk=lambda i,j:dist(X0+cell*(i+.5),Y0+cell*(j+.5))>0; disp,rim=outline(n,n,msk,v,floor=False); fr=((X0,Y0,0),(1,0,0),(0,1,0))
    for L,dv in((0,2),(1,1),(2,1)): garland(T,L,c,c.ids('edge'),rim,cell,*fr,hf,(2,1,1)[L],rows=(2,2,1)[L],seed=v); quilt(T,L,c,c.ids('mat'),n,n,cell,*fr,hf,dv,ao=(.66,.78,.9)[L],wind=.04,seed=v,mask=msk,part=2,disp=disp)
    def pts(n_,edge=0.):      # edge>0: prefer the ragged border of the cover
        x=rng.uniform(-1.25,1.25,n_*9); y=rng.uniform(-.05,2.2,n_*9); q=cov(x,y); k=rng.random(n_*9)<(q*(1-edge)+edge*np.clip(1-np.abs(q-.45)*2.2,0,1)); return x[k][:n_],y[k][:n_]
    tf,st=c.ids('tuft'),c.ids('strand'); full=v<2
    for L,nb,ne,ns,sc in((0,330,110,34,1.),(1,110,40,16,1.3),(2,36,12,6,1.5)):
        for n_,eg in((nb,0.),(ne,1.)):
            x,y=pts(n_,eg); m=len(x); lift=rng.uniform(0,.05,m); a=np.pi+rng.normal(0,1.15,m); d=norm(np.stack([np.sin(a),np.cos(a),rng.uniform(.15,1.1,m)],1)); T.put(L,c,np.array(tf)[rng.integers(0,len(tf),m)],np.stack([x,y,hf(x-X0,y-Y0)+lift],1),d,orth(Z3+UP*.4+rng.normal(0,.3,(m,3)),d),rng.uniform(.75,1.2,m)*sc,.07,rng.random(m),(1,2) if L<2 else (1,1),rng.uniform(-.1,.5,m),0.,rng.random(m)<.5,crown=0.,aofix=np.clip(.72+lift*6,0,1),wtip=.03)
        m0=ns if full else int(ns*2.2); x,y=pts(m0,0. if full else .85); m=len(x); hang=np.ones(m,bool) if full else (rng.random(m)<(.9 if v==2 else .12)); ln=np.array([q['box'][3] for q in c.m])[st[0]]
        if full: ok=y>ln*.95; x,y,hang=x[ok],y[ok],hang[ok]; m=len(x)
        a=np.where(hang,np.pi,0)+rng.normal(0,.35,m); d=norm(np.stack([np.sin(a),np.cos(a),np.where(hang,.08,.02)+rng.uniform(0,.10,m)],1)); T.put(L,c,np.array(st)[rng.integers(0,len(st),m)],np.stack([x,y,hf(x-X0,y-Y0)+.01],1),d,orth(Z3+rng.normal(0,.2,(m,3)),d),rng.uniform(.75,1.1,m),.08,rng.random(m),(1,3) if L==0 else ((1,2) if L==1 else (1,1)),np.where(hang,-.30,.08),0.,None,crown=0.,aofix=.95,wtip=.10)
    return T.finish(f'ivy_wall_v{v}',form=['full','full_b','hanging_from_top','climbing_edge'][v],attach='back plane z=0 against the wall, faces +Z',trunkRadius=0.,trunkHeight=0.,crownCentre=[0,1.,.1],crownRadius=1.1)
# ------------------------------------------------------------------ mats, reeds, grasses, beds
def flat_ao(y,h): return np.clip(.40+.60*np.clip(y/h,0,1)**.7,0,1)
@species('iceplant_mat',4,mats=lambda:[leafmat('iceplant_mat')])
def iceplant_mat(v):
    """v0 v1 cushions about 2.2 m across with a ragged border (closed cover when placed every 1.7 m), v2 round patch, v3 curtain that hangs over an edge at y=0"""
    c=S.load_cards('iceplant_mat'); rng=np.random.default_rng(3501+v*7); T=Tree('iceplant_mat',rng); hang=v==3; cell=[.25,.25,.2,.2][v]; nx,ny=[(10,10),(10,10),(8,8),(10,9)][v]; X0,Y0=-nx*cell/2,(-ny*cell/2 if not hang else .1-ny*cell); per=(nx*cell,)*2; nz=pnoise(60+v,per,12,5); dn=pnoise(160+v,per,12,5)
    dist={0:lambda x,y:1.06+.11*dn(x,y)-(x**4+y**4)**.25,2:lambda x,y:.55+.10*dn(x,y)-np.hypot(x,y),3:lambda x,y:np.minimum(np.minimum(.78+.10*dn(x,y)-np.abs(x),y+1.02+.42*dn(x*1.7,.3)),.06-y)}[0 if v<2 else v]      # metres inside the border
    hf=lambda u,w:(.105+.035*nz(u,w))*(1-np.exp(-np.maximum(dist(u+X0,w+Y0)+.05,.012)/.13)); O,ex,ey=((X0,0,-Y0),(1,0,0),(0,0,-1)) if not hang else ((X0,Y0,0),(1,0,0),(0,1,0)); ex_,ey_=np.asarray(ex,float),np.asarray(ey,float); ez_=np.cross(ex_,ey_); ids=[c.names['mat0']]*3+[c.names['mat1']]*(3 if v!=0 else 0)
    msk=lambda i,j:dist((i+.5)*cell+X0,(j+.5)*cell+Y0)>0; disp,rim=outline(nx,ny,msk,v+11,jitter=.14,floor=False)
    for L,dv in((0,2),(1,1),(2,1)):
        quilt(T,L,c,ids,nx,ny,cell,O,ex,ey,hf,dv,ao=.78 if L<2 else .9,wind=.02,seed=v+3,mask=msk,part=2,disp=disp); garland(T,L,c,c.ids('edge'),rim,cell,O,ex,ey,hf,(2,1,1)[L],wide=(.10,.15),rows=(2,2,1)[L],lift=.012,ao=.85,wind=.02,seed=v)
    A=np.mean([[msk(i,j) for i in range(nx)] for j in range(ny)])*nx*ny*cell**2; sh,cl=c.ids('shoot'),c.ids('clump'); fl=[c.names['flower_mag']]*[1,4,4,3][v]+[c.names['flower_yel']]*[1,1,0,2][v]
    def pts(m,lo=.0): x,y=rng.uniform(0,nx*cell,m*6),rng.uniform(0,ny*cell,m*6); k=dist(x+X0,y+Y0)>lo; return x[k][:m],y[k][:m]
    for L,nc,ns,nf,s in((0,44,40,[2,8,9,6][v],1.),(1,15,0,[1.5,5,6,4][v],1.45),(2,4,0,[0,2.5,3,2][v],2.)):
        for q,ids_,m in((0,cl,int(nc*A)),(1,sh,int(ns*A)),(2,fl,int(nf*A))):
            if m<1: continue
            u,w=pts(m,.0 if q else .04); m=len(u); p=np.asarray(O,float)+u[:,None]*ex_+w[:,None]*ey_+(hf(u,w)-(.035,.04,-.022)[q])[:,None]*ez_
            if q<2: d=norm(ez_*rng.uniform(.7,1.4,(m,1))+(UP*-.45 if hang else 0)+rng.normal(0,.36,(m,3))); N_=orth(rng.normal(0,1,(m,3)),d); T.put(L,c,np.array(ids_)[rng.integers(0,len(ids_),m)],p,d,N_,rng.uniform(.75,1.15,m)*s,.03,rng.random(m),((2,2) if q==0 else (1,2)) if L==0 else (1,1),rng.uniform(-.2,.4,m),.12,rng.random(m)<.5,crown=0.,aofix=rng.uniform(.8,1.,m),wtip=.03,flut=.15)
            else: N_=norm(ez_+rng.normal(0,.28,(m,3))+(UP*.6 if hang else 0)); d=orth(rng.normal(0,1,(m,3)),N_); T.put(L,c,np.array(ids_)[rng.integers(0,len(ids_),m)],p+N_*.01,d,N_,rng.uniform(.8,1.1,m)*(1,1.2,1.5)[L],.04,rng.random(m),(2,2) if L==0 else (1,1),0.,.25,None,crown=0.,aofix=1.,wtip=0.)
    return T.finish(f'iceplant_mat_v{v}',form=['green_cushion','flowering_cushion','round_patch','hanging_curtain'][v],attach='ground, +Y = surface normal' if not hang else 'hangs down from y=0 against z=0, faces +Z',trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.1 if not hang else -.6,0],crownRadius=[1.1,1.1,.6,.8][v])
@species('reed_cliff',3,mats=lambda:[leafmat('reed_cliff')])
def reed_cliff(v):
    c=S.load_cards('reed_cliff'); rng=np.random.default_rng(3601+v*7); T=Tree('reed_cliff',rng); n=[30,40,20][v]; H=[3.0,4.1,2.1][v]; R=[.75,1.0,.55][v]; a=rng.uniform(0,6.28,n); q=np.sqrt(rng.random(n))*R; b=azd(a,np.full(n,np.pi/2))*q[:,None]; e=np.radians(3+22*(q/R)+rng.normal(0,4,n)); d=azd(a+rng.normal(0,.5,n),e); l=H*rng.uniform(.62,1.05,n); ls=np.minimum(1.85,l*.72); rect=c.m[c.names['culm']]['uv']; cr=[curve(b[i],d[i],max(.25,l[i]-ls[i]*.86),4,droop=.10,wob=.02,rng=rng) for i in range(n)]
    for L,sd,f in((0,5,1.),(1,3,.62),(2,3,.34)):
        for i in range(int(n*f)): j=[range(5),(0,2,4),(0,4)][L]; tube_uv(T.lod[L],T.leaf,cr[i][list(j)],np.linspace(.0135,.0115,len(j))*(1/f)**.4,sd,rect,np.linspace(0,.30,len(j))**1.4,(i*.37)%1,np.linspace(.35,.8,len(j)),reps=1)
    E=np.array([x[-1] for x in cr]); ED=norm(np.array([x[-1]-x[-2] for x in cr])+rng.normal(0,.01,(n,3))); st=np.array([c.names[k] for k in('stalk0','stalk1','stalk2','dry')]); dead=rng.random(n)<.16; rid=np.where(dead,st[3],st[rng.integers(0,3,n)]); hs=np.array([m['box'][3] for m in c.m])[rid]; sc=ls/hs; T.den=Density(E+ED*(ls*.45)[:,None],np.full(n,.32),h=.18,pad=.6); kw=dict(ctr=np.array([0,H*.4,0]),crown=.45,sigma=.35,kext=.8,aomin=.25,wtip=.45,flut=1.)
    for L,k,g,f in((0,3,(2,5),1.),(1,2,(2,3),.62),(2,1,(1,2),.34)):
        m=int(n*f)
        for j in range(k): ang=j*np.pi/k+rng.uniform(0,3,m); T.put(L,c,rid[:m],E[:m]-ED[:m]*.05,ED[:m],orth(azd(ang,np.full(m,np.pi/2)),ED[:m]),sc[:m],.30,rng.random(m),g,rng.uniform(.05,.4,m),0.,rng.random(m)<.5,wx=1.1*(1/f)**.7,**kw)
        pl=np.nonzero(~dead[:m]&(rng.random(m)<.34))[0]; r2=[c.names['plume0'],c.names['plume1']]
        if len(pl): 
            for j in range(min(k,2)): T.put(L,c,np.array(r2)[pl%2],(E+ED*(ls*.93)[:,None])[pl],norm(ED[pl]+rng.normal(0,.10,(len(pl),3))),orth(azd(np.full(len(pl),j*1.57+.3),np.full(len(pl),np.pi/2)),ED[pl]),rng.uniform(.95,1.3,len(pl)),.62,rng.random(len(pl)),(1,2),.35,0.,None,**kw)
    m=int(16*R/.75); aa=np.arange(m)*GA; T.put(0,c,np.full(m,c.names['dry']),azd(aa,np.full(m,np.pi/2))*R*rng.uniform(.2,1.05,(m,1)),norm(azd(aa,np.radians(rng.uniform(15,70,m)))),azd(aa,np.full(m,np.pi/2)),rng.uniform(.5,.9,m),.08,.5,(1,2),.4,0.,None,**kw)
    return T.finish(f'reed_cliff_v{v}',trunkRadius=0.,trunkHeight=0.,crownCentre=[0,round(H*.6,2),0],crownRadius=round(R+.6,2))
def tuft_plant(id,v,seed,c,regs,R,n,scale,H,extra=(),lean=(0,22),mat=None):
    """grass clump: crossing curved cards; regs: region ids of the leafy tufts, extra=[(ids,count,scale)] plumes"""
    rng=np.random.default_rng(seed); T=Tree(id,rng)
    def frames_(m,le): a=np.arange(m)*GA+rng.uniform(0,6.28); q=np.sqrt((np.arange(m)+.5)/m)*R; f=rng.uniform(0,6.28,m); e=np.radians(rng.uniform(*le,m)); d=azd(a,e); return azd(a,np.full(m,np.pi/2))*q[:,None]*.8,d,orth(azd(f,np.full(m,np.pi/2)),d)
    b,d,N=frames_(n,lean); h=max(c.m[i]['box'][3] for i in regs)*scale; T.den=Density(b+UP*h*.35,np.full(n,.02*scale**2),h=max(.02,h/9),pad=h*.5); kw=dict(ctr=np.array([0,-h*.4,0]),crown=.72,sigma=h*.28,kext=5.,aomin=.35,wtip=.75,flut=.6,ntop=1.1,nctr=.5)
    for L,f,g,s in((0,1.,(2,4),1.),(1,.5,(1,3),1.18),(2,.25,(1,1),1.45)):
        m=max(2,int(round(n*f))); T.put(L,c,np.array(regs)[np.arange(m)%len(regs)],b[:m],d[:m],N[:m],rng.uniform(.82,1.12,m)*scale*s,.04,rng.random(m),g,rng.uniform(.0,.5,m),0.,rng.random(m)<.5,**kw)
        for ids,cnt,s2 in extra: m=max(1,int(round(cnt*f))); b2,d2,N2=frames_(m,(0,16)); T.put(L,c,np.array(ids)[np.arange(m)%len(ids)],b2*.7,d2,N2,rng.uniform(.85,1.1,m)*s2*(1.1 if L else 1),.05,rng.random(m),g,rng.uniform(.0,.35,m),0.,rng.random(m)<.5,**kw)
    return T.finish(f'{id}_v{v}',trunkRadius=0.,trunkHeight=0.,crownCentre=[0,round(h*.5,2),0],crownRadius=round(R+h*.45,2))
@species('grass_clump_a',3,mats=lambda:[leafmat('grass_clump_a')])
def grass_clump_a(v): c=S.load_cards('grass_clump_a'); return tuft_plant('grass_clump_a',v,3701+v,c,c.ids('tuft'),[.11,.16,.08][v],[8,12,6][v],[1.,1.2,.75][v],.4,[(c.ids('seed'),[2,4,1][v],[1.,1.15,.8][v])]+([(c.ids('blades'),4,1.1)] if v==1 else []))
@species('grass_clump_b',3,mats=lambda:[leafmat('grass_clump_b')])
def grass_clump_b(v): c=S.load_cards('grass_clump_b'); return tuft_plant('grass_clump_b',v,3711+v,c,c.ids('tuft'),[.14,.20,.10][v],[9,13,7][v],[1.05,1.25,.8][v],.6,[(c.ids('plume'),[7,10,4][v],[1.05,1.2,.85][v])],(0,26))
@species('grass_clump_c',3,mats=lambda:[leafmat('grass_clump_c')])
def grass_clump_c(v): c=S.load_cards('grass_clump_c'); return tuft_plant('grass_clump_c',v,3721+v,c,c.ids('tuft'),[.12,.18,.08][v],[8,13,6][v],[1.,1.25,.75][v],.45,[(c.ids('seed'),[4,7,2][v],[1.,1.15,.8][v])],(0,28))
@species('grass_blade_patch',4,mats=lambda:[leafmat('grass_blade_patch')])
def grass_blade_patch(v):
    """1 m2 of lawn: v0 mown, v1 mown b, v2 rough, v3 dry and patchy. tiles in x and z (blue-noise rows wrap round)"""
    c=S.load_cards('grass_blade_patch'); rng=np.random.default_rng(3801+v*7); T=Tree('grass_blade_patch',rng); L_=[c.names[f'lawn{i}'] for i in range(4)]; Rg=c.ids('rough'); Dr=c.ids('dry'); Cl=c.names['clover']; n=[560,560,430,330][v]; g=int(math.ceil(math.sqrt(n))); ij=np.stack(np.meshgrid(np.arange(g),np.arange(g)),-1).reshape(-1,2); p=(ij+rng.uniform(.0,1.,(len(ij),2)))/g-.5; p=p[rng.permutation(len(p))][:n]; dn=pnoise(20+v,(1.,1.),8,3)
    if v==3: p=p[rng.random(len(p))<np.clip(.62+.5*dn(p[:,0]+.5,p[:,1]+.5),.1,1)]
    m=len(p); r=rng.random(m); rid=np.array(L_)[rng.integers(0,4,m)] if v<2 else (np.array(Rg)[rng.integers(0,3,m)] if v==2 else np.where(r<.62,np.array(Dr)[rng.integers(0,2,m)],np.array(L_)[rng.integers(0,4,m)])); 
    if v in(1,2): rid=np.where(r<.10,Cl,rid)
    a=rng.uniform(0,6.28,m); e=np.radians(rng.uniform(0,26,m)); d=azd(rng.uniform(0,6.28,m),e); N=orth(azd(a,np.full(m,np.pi/2)),d); b=np.stack([p[:,0],np.full(m,-.006),p[:,1]],1); H=[.075,.075,.14,.085][v]; hv=np.clip(1+.22*dn(p[:,0]+.5,p[:,1]+.5),.6,1.4); T.den=None
    for L,f,s,wx in((0,1.,1.,1.),(1,.48,1.10,1.45),(2,.18,1.2,2.1)): k=int(m*f); T.put(L,c,rid[:k],b[:k],d[:k],N[:k],rng.uniform(.80,1.12,k)*hv[:k]*s,.02,rng.random(k),(1,2) if L==0 else (1,1),rng.uniform(-.2,.5,k),0.,rng.random(k)<.5,wx=wx,crown=.80,ctr=np.array([0,-30.,0]),aomul=1.,wtip=.30,flut=.5)
    for L in range(3):   # dark at the soil
        for q in T.lod[L].parts[T.leaf]: q[3][:,3]=flat_ao(q[0][:,1],H*.8)
    return T.finish(f'grass_blade_patch_v{v}',form=['mown','mown_b','rough','dry'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,round(H/2,3),0],crownRadius=.7)
def bed(id,v,seed,c,W,sides,leafy,tops,blooms,sp,H,bn=26,umb=None,tilt_=.5,leafcards=None,rims=None):
    """square flower-bed module: leaning side cards in every plant + flower discs facing the sky; far LODs = displaced top mat"""
    rng=np.random.default_rng(seed); T=Tree(id,rng); g=int(round(W/sp)); ij=np.stack(np.meshgrid(np.arange(g),np.arange(g)),-1).reshape(-1,2); p=((ij+.5+rng.uniform(-.28,.28,ij.shape))/g-.5)*W; n=len(p); nz=pnoise(seed%97,(W,W),9,3); hs=lambda x,z:1+.14*nz(x,z); h0=max(c.m[i]['box'][3] for i in sides+leafy); s0=H/h0; b=np.stack([p[:,0],np.zeros(n),p[:,1]],1)
    T.den=Density(b+UP*H*.45,np.full(n,.03),h=max(.03,H/6),pad=H); kw=dict(ctr=np.array([0,-W*2.,0]),crown=.45,sigma=H*.3,kext=3.2,aomin=.30,wtip=.22,flut=.6,ntop=.6)
    for L,k,gr,f in((0,3,(2,3),1.),(1,2,(1,2),.55),(2,1,(1,1),.30)):
        m=int(n*f); q=rng.permutation(n)[:m]
        for j in range(k):
            ang=rng.uniform(0,6.28,m)+j*np.pi/k; e=np.radians(rng.uniform(0,24,m)); d=azd(ang,e); reg=np.array(sides if j==0 or L==2 else (leafy+sides if j==1 else leafy))[rng.integers(0,len(sides) if j==0 or L==2 else (len(leafy+sides) if j==1 else len(leafy)),m)]; T.put(L,c,reg,b[q]+rng.normal(0,.02,(m,3))*[1,0,1],d,orth(azd(ang+1.57,np.full(m,np.pi/2)),d),rng.uniform(.85,1.12,m)*s0*hs(p[q,0],p[q,1])*(1 if L==0 else 1.12),.04,rng.random(m),gr,rng.uniform(-.1,.3,m),0.,rng.random(m)<.5,**kw)
    if tops:
        tl=tops if isinstance(tops,dict) else {q:tops for q in(0,1,2)}; cell=c.m[tl[0][0]]['box'][1]-c.m[tl[0][0]]['box'][0]; k=max(1,int(round(W/cell)))      # dict: other pictures for every LOD
        for L,dv,y,dr in((0,2,.52,.42),(1,3,.72 if tl[1]==tl[2] else .56,.72),(2,2,.84,.72)): quilt(T,L,c,tl[L],k,k,W/k,(-W/2,0,W/2),(1,0,0),(0,0,-1),lambda u,w:H*y*hs(u-W/2,w-W/2)*(1-dr*np.clip(1-np.minimum(np.minimum(u,W-u),np.minimum(w,W-w))/.16,0,1)**1.6),dv,ao=.60 if L==0 else .88,wind=.05,seed=seed+L)
    OU=np.array([[0,0,1.],[1,0,0],[0,0,-1],[-1,0,0]]); TA=np.array([[1.,0,0],[0,0,-1],[-1,0,0],[0,0,1]])
    def rim(m,inset): t=(np.arange(m)+rng.uniform(.05,.95,m))/m*4; q=np.minimum(t.astype(int),3); return OU[q],TA[q],OU[q]*(W/2-inset)+TA[q]*((t-q-.5)*W*.98)[:,None]
    for L,m,s,gr in((0,int(60*W),1.,(1,3)),(1,int(40*W),1.2,(1,1)),(2,int(24*W),1.35,(1,1))):
        o,ta,p0=rim(m,.10); e=np.radians(rng.uniform(26,60,m)); d=norm(o*np.sin(e)[:,None]+UP*np.cos(e)[:,None]+ta*rng.normal(0,.35,(m,1))); rs=np.array(rims or leafy+sides); T.put(L,c,rs[rng.integers(0,len(rs),m)],p0+rng.normal(0,.02,(m,3))*[1,0,1],d,orth(UP*.75+o*.75+rng.normal(0,.2,(m,3)),d),rng.uniform(.62,.95,m)*s0*s,.04,rng.random(m),gr,rng.uniform(.1,.6,m),0.,rng.random(m)<.5,**kw)
        if leafcards and L<2: k=m*2; o,ta,p0=rim(k,.05); h_=rng.uniform(.05,.62,k); N_=norm(o*(1-h_)[:,None]*1.1+UP*(.35+h_)[:,None]+rng.normal(0,.25,(k,3))); d=orth(rng.normal(0,1,(k,3)),N_); T.put(L,c,np.array(leafcards[0])[rng.integers(0,len(leafcards[0]),k)],p0+o*(.10*(1-h_)*rng.uniform(.2,1,k))[:,None]+UP*(H*h_)[:,None],d,N_,rng.uniform(.8,1.15,k)*(1 if L==0 else 1.4),.08,rng.random(k),(2,2) if L==0 else (1,1),rng.uniform(-.2,.4,k),.08,None,crown=0.,aofix=np.clip(.45+.6*h_,0,1),wtip=0.)
    for L,f,s,gr in((0,1.,1.,(2,2)),(1,.55,1.25,(1,1)),(2,.25,1.5,(1,1))):
        m=int(bn*W*W*f)
        if not m or not blooms: continue
        x,z=rng.uniform(-W/2,W/2,m),rng.uniform(-W/2,W/2,m); N_=norm(UP+rng.normal(0,.38,(m,3))); d=orth(rng.normal(0,1,(m,3)),N_); T.put(L,c,np.array(blooms)[rng.integers(0,len(blooms),m)],np.stack([x,H*rng.uniform(.80,1.04,m)*hs(x,z),z],1),d,N_,rng.uniform(.8,1.15,m)*s,.20,rng.random(m),gr,0.,.12,None,crown=0.,aofix=1.,wtip=0.)
    if umb:
        for L,f in((0,1.),(1,.6),(2,.45)):
            m=int(umb[1]*W*W*f); x,z=rng.uniform(-W/2,W/2,m),rng.uniform(-W/2,W/2,m); 
            sp_=rng.integers(0,len(umb[0]),m); y0=H*.80*hs(x,z)-.02; ax=norm(UP+rng.normal(0,.16,(m,3)))
            if len(umb)>2 and L<2:      # spikes seen from above: one or two whorls lying across the axis
                for t in((.042,.092) if L==0 else (.066,)): N_=norm(ax+rng.normal(0,.12,(m,3))); T.put(L,c,np.array(umb[2])[sp_],np.stack([x,y0,z],1)+ax*t,orth(rng.normal(0,1,(m,3)),N_),N_,rng.uniform(.85,1.1,m)*(1.1-2.2*t),.14,(np.arange(m)*.37)%1,(1,1),0.,0.,None,crown=.3,ctr=np.array([0,-1.,0]),aofix=1.,wtip=.1)
            for j in range(3-L): ang=rng.uniform(0,6.28,m)+j*1.05; d=ax if len(umb)>2 else norm(UP+rng.normal(0,.16,(m,3))); T.put(L,c,np.array(umb[0])[sp_ if len(umb)>2 else rng.integers(0,len(umb[0]),m)],np.stack([x,y0,z],1),d,orth(azd(ang,np.full(m,np.pi/2)),d),rng.uniform(.9,1.15,m)*(1,1.2,1.4)[L],.14,(np.arange(m)*.37)%1,(1,2) if L<2 else (1,1),0.,0.,None,crown=.3,ctr=np.array([0,-1.,0]),aofix=1.,wtip=.1)
    if leafcards:
        for L,f in((0,1.),(1,.4)): m=int(leafcards[1]*W*W*f); x,z=rng.uniform(-W/2,W/2,m),rng.uniform(-W/2,W/2,m); N_=norm(UP+rng.normal(0,.34,(m,3))); d=orth(rng.normal(0,1,(m,3)),N_); T.put(L,c,np.array(leafcards[0])[rng.integers(0,len(leafcards[0]),m)],np.stack([x,H*rng.uniform(.45,.88,m)*hs(x,z),z],1),d,N_,rng.uniform(.85,1.25,m)*(1 if L==0 else 1.5),.10,rng.random(m),(2,2) if L==0 else (1,1),rng.uniform(-.2,.4,m),.08,None,crown=0.,aofix=rng.uniform(.7,1.,m),wtip=0.)
    return T,rng
@species('geranium_bed',4,mats=lambda:[leafmat('geranium_bed')])
def geranium_bed(v):
    c=S.load_cards('geranium_bed'); col=[['red'],['pink'],['wht'],['red','pink','wht']][v]; T,_=bed('geranium_bed',v,3901+v*7,c,1.,[c.names['side_'+k] for k in col],c.ids('leafy'),c.ids('top'),[],.24,[.36,.38,.35,.36][v],0,umb=([c.names['umbel_'+k] for k in col],22),leafcards=(c.ids('gface'),90)); return T.finish(f'geranium_bed_v{v}',form=['red','pink','white','mixed'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.18,0],crownRadius=.7)
@species('flower_patch_a',3,mats=lambda:[leafmat('flower_patch_a')])
def flower_patch_a(v):
    c=S.load_cards('flower_patch_a'); col=[['or'],['ye'],['or','ye']][v]; T,_=bed('flower_patch_a',v,3921+v*7,c,1.,[c.names['side_'+k] for k in col],c.ids('leafy'),[c.names['top_'+k] for k in col],[c.names['bloom_'+k] for k in col],.18,.25,46); return T.finish(f'flower_patch_a_v{v}',form=['marigold_orange','marigold_yellow','marigold_mixed'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.12,0],crownRadius=.7)
@species('flower_patch_b',3,mats=lambda:[leafmat('flower_patch_b')])
def flower_patch_b(v):
    c=S.load_cards('flower_patch_b'); col=[['pk'],['wh'],['pk','wh']][v]; T,_=bed('flower_patch_b',v,3941+v*7,c,1.,[c.names['side_'+k] for k in col],c.ids('leafy'),[c.names['top_'+k] for k in col],[c.names['bloom_'+k] for k in col],.18,.27,44); return T.finish(f'flower_patch_b_v{v}',form=['vinca_pink','vinca_white','vinca_mixed'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.13,0],crownRadius=.7)
@species('salvia_red',4,mats=lambda:[leafmat('salvia_red')])
def salvia_red(v):
    c=S.load_cards('salvia_red'); col=[['red'],['pur'],['wht'],['red','wht']][v]; T,_=bed('salvia_red',v,3951+v*7,c,1.,[c.names['side_'+k] for k in col],c.ids('leafy'),{0:c.ids('mat'),1:c.ids('mat'),2:[c.names['top_'+k] for k in col]},[],.18,[.33,.34,.31,.32][v],0,umb=([c.names['spike_'+k] for k in col],30,[c.names['whorl_'+k] for k in col]),rims=c.ids('leafy')); return T.finish(f'salvia_red_v{v}',form=['salvia_red_orange','salvia_purple_pink','salvia_white','salvia_mixed_red_white'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.17,0],crownRadius=.7)
@species('alternanthera',7,mats=lambda:[leafmat('alternanthera')])
def alternanthera(v):
    c=S.load_cards('alternanthera'); k=['p','v','l','p','r','m','s'][v]; T,_=bed('alternanthera',v,3971+v*7,c,1.,c.ids('side_'+k),c.ids('side_'+k),c.ids('top_'+k),[],.14,[.16,.15,.15,.24,.18,.15,.22][v],0); return T.finish(f'alternanthera_v{v}',form=['purple_dark','white_green','golden_yellow','purple_tall','brick_red_orange','mauve_pink_brown','silver_white'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.09,0],crownRadius=.7)
@species('lantana',5,mats=lambda:[leafmat('lantana')])
def lantana(v):
    c=S.load_cards('lantana'); k='oykwu'[v]; H=[.36,.34,.37,.33,.26][v]; T,_=bed('lantana',v,3991+v*7,c,1.,[c.names['side_'+k]],c.ids('leafy'),[c.names['top_'+k]],[c.names['head_'+k]],.19,H,64); return T.finish(f'lantana_v{v}',form=['orange_red','yellow','pink_yellow','white','purple_trailing'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,round(H*.5,2),0],crownRadius=.7)
@species('agapanthus',5,mats=lambda:[leafmat('agapanthus')])
def agapanthus(v):
    """1 m bed (v0-3) and a single clump (v4): strap leaves, scapes with globes of flowers"""
    c=S.load_cards('agapanthus'); col=['bl','wh','bl','bl','bl'][v]; ns=[11,11,4,0,5][v]; H=[.46,.46,.44,.42,.44][v]; one=v==4; W=.40 if one else 1.
    if one:
        rng=np.random.default_rng(3999); T=Tree('agapanthus',rng); tf=c.ids('tuft'); T.den=Density(np.array([[0,.15,0.]]),np.array([.25]),h=.08,pad=.5); kw=dict(ctr=np.array([0,-.3,0]),crown=.4,wtip=.25,flut=.4,sigma=.2,kext=1.2,aomin=.35)
        for L,m,g in((0,9,(2,3)),(1,6,(1,2)),(2,4,(1,1))): a=np.arange(m)*GA; e=np.radians(4+26*np.arange(m)/m); T.put(L,c,np.array(tf)[np.arange(m)%3],azd(a,np.full(m,np.pi/2))*.05,azd(a,e),azd(a+1.57,np.full(m,np.pi/2)),rng.uniform(.9,1.1,m)*(1,1.08,1.15)[L],.05,rng.random(m),g,rng.uniform(.1,.5,m),0.,rng.random(m)<.5,**kw)
    else: T,rng=bed('agapanthus',v,3991+v*7,c,1.,c.ids('tuft'),c.ids('tuft'),c.ids('top'),[],.22,H,0)
    if ns:
        g=rng.uniform(-W/2+.06,W/2-.06,(900,2)); k=[0]
        for i in range(1,900):
            if len(k)<ns and np.min(np.linalg.norm(g[k]-g[i],axis=1))>(.10 if one else .22): k.append(i)
        q=g[k]; n=len(q); b=np.stack([q[:,0],np.full(n,.02),q[:,1]],1); d=norm(UP+np.stack([q[:,0]*.35,0*q[:,0],q[:,1]*.35],1)/W*.6+rng.normal(0,.05,(n,3))*[1,0,1]); l=rng.uniform(.62,.92,n); cr=[curve(b[i],d[i],l[i],4,droop=-.05,wob=.03,rng=rng) for i in range(n)]; E=np.array([x[-1] for x in cr]); ED=norm(np.array([x[-1]-x[-2] for x in cr])); rect=c.m[c.names['culm']]['uv']; um=c.ids('umb_'+col); ut=c.names['umt_'+col]; sc=rng.uniform(.85,1.12,n)
        for L,sd in((0,5),(1,3),(2,3)):
            for i in range(n): j=[range(5),(0,2,4),(0,4)][L]; tube_uv(T.lod[L],T.leaf,cr[i][list(j)],np.linspace(.0062,.0050,len(j)),sd,rect,np.linspace(.02,.35,len(j)),(i*.37)%1,np.linspace(.4,1.,len(j)),reps=1)
            kw=dict(ctr=None,crown=0.,aofix=1.,wtip=.05,flut=.5); a0=rng.uniform(0,3,n)
            for j in range((3,2,2)[L]): a=a0+j*np.pi/(3,2,2)[L]; T.put(L,c,np.array(um)[(np.arange(n)+j)%2],E-ED*.012,ED,orth(azd(a,np.full(n,np.pi/2)),ED),sc*(1,1.03,1.08)[L],.38,(np.arange(n)*.37)%1,((2,2),(1,1),(1,1))[L],0.,0.,None,**kw)
            T.put(L,c,np.full(n,ut),E+ED*(.085*sc)[:,None],orth(azd(a0,np.full(n,np.pi/2)),ED),ED,sc*.95,.40,(np.arange(n)*.37)%1,(2,2) if L==0 else (1,1),0.,-.55,None,**kw)
    return T.finish(f'agapanthus_v{v}',form=['blue_purple_mixed','white','blue_few','leaves','clump_blue'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.3,0],crownRadius=.35 if one else .7)
@species('weeds',5,mats=lambda:[leafmat('weeds')])
def weeds(v):
    c=S.load_cards('weeds'); rng=np.random.default_rng(3961+v*7); T=Tree('weeds',rng); kw=dict(crown=.5,ctr=np.array([0,-.5,0]),wtip=.4,flut=.6)
    spec=[([('dandtop',1,.02,90,1.),('dand0',2,0,0,1.),('dand1',2,0,0,1.)]),([('sow0',3,0,0,1.),('dandtop',1,.015,90,.8)]),([('cuttop',1,.03,90,1.),('cut0',3,0,0,1.)]),([('grass0',4,0,0,1.),('dand1',2,0,0,.8)]),([('grass1',4,0,0,1.),('sow1',2,0,0,.85),('grass0',2,0,0,.8)])][v]
    for L,g,f in((0,(2,3),1.),(1,(1,2),.7),(2,(1,1),.5)):
        for nm,k,y,flat,s in spec:
            if flat: a=rng.uniform(0,6.28); d=azd(np.array([a]),np.array([np.pi/2])); T.put(L,c,np.array([c.names[nm]]),UP[None]*y,d,UP[None],s,.02,.5,(2,2) if L==0 else (1,1),0.,.15,None,**{**kw,'wtip':.02}); continue
            m=max(1,int(round(k*f))); a=rng.uniform(0,3)+np.arange(m)*np.pi/m; d=norm(UP+rng.normal(0,.10,(m,3))); T.put(L,c,np.full(m,c.names[nm]),rng.normal(0,.012,(m,3))*[1,0,1],d,orth(azd(a,np.full(m,np.pi/2)),d),rng.uniform(.9,1.1,m)*s,.03,rng.random(m),g,.1,0.,rng.random(m)<.5,**kw)
        for q in T.lod[L].parts[T.leaf]: q[3][:,3]=flat_ao(q[0][:,1]+.01,.10)
    return T.finish(f'weeds_v{v}',form=['dandelion','sow_thistle','cranesbill','grass_tuft','dry_mix'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,.12,0],crownRadius=.2)
@species('fallen_leaves',4,mats=lambda:[leafmat('fallen_leaves')])
def fallen_leaves(v):
    """1 m2 of litter lying on y=0"""
    c=S.load_cards('fallen_leaves'); rng=np.random.default_rng(3981+v*7); T=Tree('fallen_leaves',rng); mix=[dict(leaf0=.05,leaf1=.03,leaf2=.08,leaf3=.06,leaf4=.08,leaf5=.06,ficus_yel=.14,ficus_dry=.16,tipa_yel=.12,tipa_dry=.14,molle_dry=.08),dict(jaca=.86,tipa_dry=.08,leaf4=.06),dict(bract_mag=.70,petal_red=.18,leaf2=.06,ficus_dry=.06),dict(tipa_yel=.46,tipa_dry=.40,molle_dry=.14)][v]; nm=list(mix); n=[170,230,210,300][v]; ids=np.array([c.names[k] for k in nm]); pr=np.array(list(mix.values())); pr/=pr.sum(); dn=pnoise(30+v,(1.,1.),8,3); q=rng.uniform(-.5,.5,(n*3,2)); q=q[rng.random(len(q))<np.clip(.5+.45*dn(q[:,0]+.5,q[:,1]+.5),.05,1)][:n]; m=len(q); N=norm(UP+rng.normal(0,.20,(m,3))); d=orth(azd(rng.uniform(0,6.28,m),np.full(m,np.pi/2)),N); rid=ids[rng.choice(len(ids),m,p=pr)]; sc=rng.uniform(.75,1.2,m); b=np.stack([q[:,0],rng.uniform(.004,.020,m),q[:,1]],1)
    T.put(0,c,rid,b,d,N,sc,0.,rng.random(m),(2,2),rng.uniform(-.5,.7,m),rng.uniform(-.15,.35,m),rng.random(m)<.5,crown=0.,ctr=None,aofix=rng.uniform(.8,1.,m),wtip=0.,flut=.25)
    P=T.lod[0].parts[T.leaf][0][0]; P[:,1]=np.maximum(P[:,1],.002)
    lt=c.names[['litter_mix','litter_jaca','litter_petal','litter_mix'][v]]; r=c.m[lt]['uv']
    for L,k in((1,2),(2,1)):
        g=np.linspace(0,1,k+1); u,w=np.meshgrid(g,g); T.lod[L].add(T.leaf,np.stack([u-.5,np.full(u.shape,.008),.5-w],-1),np.broadcast_to(UP,u.shape+(3,)),np.stack([r[0]+(r[2]-r[0])*u,r[3]+(r[1]-r[3])*w],-1),np.broadcast_to([0,.5,0,1.],u.shape+(4,)),grid_idx(1,k,k))
    return T.finish(f'fallen_leaves_v{v}',ground=False,form=['mixed','jacaranda_petals','bougainvillea_bracts','tipa_leaflets'][v],trunkRadius=0.,trunkHeight=0.,crownCentre=[0,0,0],crownRadius=.7)
# ------------------------------------------------------------------ potted plants
def pot(T,mat,prof,seg=(28,14,7),soil=None,cards=None,inner=.85,square=False):
    pr=np.asarray(prof,float); top=pr[-1]; h=top[1]; ys=soil if soil is not None else h*.90
    for L,sg in enumerate(seg):
        p=pr if L==0 else pr[np.unique(np.linspace(0,len(pr)-1,[len(pr),6,3][L]).astype(int))]; rim=np.array([[top[0]*.93,h],[top[0]*.90,ys]]); ao=np.r_[np.clip(.55+.45*np.clip(p[:,1]/(h*.35),0,1),0,1),1.,.45]; lathe(T.lod[L],mat,np.concatenate([p,rim]),sg,(max(1,round(2*np.pi*pr[:,0].max()/.5)),2.),ao=ao)
        r=cards.m[cards.names['soil']]['uv']; a=np.linspace(0,2*np.pi,sg+1)[:-1]; R=top[0]*.91; V=np.concatenate([[[0,ys+.012,0]],np.stack([np.cos(a)*R,np.full(sg,ys),np.sin(a)*R],1)]); uc,vc=(r[0]+r[2])/2,(r[1]+r[3])/2; U=np.concatenate([[[uc,vc]],np.stack([uc+np.cos(a)*(r[2]-r[0])*.48,vc+np.sin(a)*(r[3]-r[1])*.48],1)]); I=[[0,1+(i+1)%sg,1+i] for i in range(sg)]; T.lod[L].add(T.leafp,V,[[0,1,0]]*len(V),U,[[0,.5,0,.55]]*len(V),I)
def potmat(n,b=(1,1,1)): return material(f'pot_{n}',f'tex/veg/pot_{n}.gtex','bark',base=(*b,1))
def potted(id,v,seed,kind):
    c=S.load_cards('potted'); rng=np.random.default_rng(seed+v*7); T=Tree(id,rng); T.leafp='potted_leaf'; T.leaf='potted_leaf'; ph=lambda m:rng.random(m)
    if kind=='geranium':
        g=S.load_cards('geranium_bed'); col=['red','pink','wht'][v]; k=[1.,.85,1.1][v]; pot(T,'pot_clay',np.array([[.078,0],[.085,.006],[.118,.175],[.120,.178],[.138,.180],[.142,.215],[.138,.222]])*[k,k],soil=.195*k,cards=c); y=.19*k; T.leaf='geranium_leaf'; T.den=Density(np.array([[0,y+.16,0]]),[.05],h=.05,pad=.3); kw=dict(ctr=np.array([0,y,0]),crown=.35,sigma=.10,kext=3.,aomin=.4,wtip=.25,flut=.6)
        for L,m,gr in((0,7,(2,3)),(1,4,(1,2)),(2,2,(1,1))): a=np.arange(m)*np.pi/m+rng.uniform(0,3); d=azd(a+1.57,np.radians(rng.uniform(0,20,m))); reg=np.array([g.names['side_'+col]]*max(1,m//2)+g.ids('leafy')*4)[:m]; T.put(L,g,reg,np.repeat((UP*y)[None],m,0)+rng.normal(0,.02,(m,3))*[1,0,1],d,orth(azd(a,np.full(m,np.pi/2)),d),rng.uniform(.9,1.1,m)*k,.05,ph(m),gr,rng.uniform(-.1,.3,m),0.,rng.random(m)<.5,**kw)
        m=46; q=np.sqrt(rng.random(m))*.17*k; a=rng.uniform(0,6.28,m); N_=norm(UP+azd(a,np.full(m,np.pi/2))*(q/.17)[:,None]*.9+rng.normal(0,.25,(m,3))); d=orth(rng.normal(0,1,(m,3)),N_); gf=np.array(g.ids('gface')); 
        for L,f in((0,1.),(1,.4)): e=int(m*f); T.put(L,g,gf[rng.integers(0,len(gf),e)],(azd(a,np.full(m,np.pi/2))*q[:,None]+UP*(y+.17*k-.55*q)[:,None])[:e],d[:e],N_[:e],rng.uniform(.9,1.2,e)*(1 if L==0 else 1.5),.10,ph(e),(2,2) if L==0 else (1,1),rng.uniform(-.2,.4,e),.06,None,crown=0.,aofix=rng.uniform(.7,1,e),wtip=0.)
        u=np.array([g.names['umbel_'+col]]); m=5
        for L in(0,1):
            for j in range(3 if L==0 else 2): a=np.arange(m)*GA; d=azd(a,np.radians(rng.uniform(5,30,m))); T.put(L,g,np.repeat(u,m),azd(a,np.full(m,np.pi/2))*.07+UP*(y+.14*k),d,orth(azd(np.full(m,j*1.05),np.full(m,np.pi/2)),d),rng.uniform(.95,1.2,m),.12,a%1,(1,2),0.,0.,None,crown=.2,ctr=np.array([0,0,0]),aofix=1.,wtip=.08)
        R,H=.30,.62*k
    elif kind=='sansevieria':
        k=[1.,.8,1.2][v]; pm=['pot_white','pot_clay','pot_grey'][v]; pot(T,pm,np.array([[.135,0],[.145,.01],[.158,.26],[.165,.31],[.165,.32]])*k,soil=.285*k,cards=c); n=[17,13,22][v]; a=np.arange(n)*GA; q=np.sqrt((np.arange(n)+.5)/n)*.095*k; b=azd(a,np.full(n,np.pi/2))*q[:,None]+UP*.275*k; d=azd(a+rng.normal(0,.5,n),np.radians(2+15*q/(.095*k)+rng.normal(0,3,n))); L_=rng.uniform(.38,.78,n)*k; r=[c.m[i]['uv'] for i in c.ids('sans')]; f=rng.uniform(0,6.28,n); N_=orth(azd(f,np.full(n,np.pi/2)),d)
        for L,(nu,nv,th) in enumerate(((2,6,.10),(2,3,0.),(1,2,0.))):
            for h in(0,1): e=np.arange(n)%2==h; blade(T.lod[L],T.leaf,r[h],b[e],d[e],N_[e],L_[e],np.full(e.sum(),.060*k),rng.uniform(-.12,.16,e.sum()),nu,nv,.38,th,.10,.5,.45,twist=rng.uniform(-.7,.7,e.sum()))
        R,H=.25*k,1.05*k
    elif kind=='areca':
        k=[1.,1.25,.8][v]; pm=['pot_white','pot_clay','pot_grey'][v]; pot(T,pm,np.array([[.15,0],[.17,.01],[.215,.36],[.225,.42],[.225,.435]])*k,soil=.39*k,cards=c); n=[17,22,13][v]; y=.38*k; a=np.arange(n)*GA; kk=(np.arange(n)+.5)/n; b=azd(a,np.full(n,np.pi/2))*(.075*np.sqrt(kk)*k)[:,None]+UP*y; e=np.radians(4+44*kk+rng.normal(0,4,n)); d=azd(a,e); N_=upper(d); sc=rng.uniform(.70,1.0,n)*k*(.95 if v!=1 else .98); cu=.55+.75*kk*rng.uniform(.8,1.2,n); A,B,F=[c.names[q] for q in('arecaA','arecaB','arecaF')]; mid,ar,den=T.density(c,b,d,np.full(n,F),sc); T.den=den; kw=dict(ctr=UP*(y+.3),crown=.40,sigma=.25,kext=1.3,aomin=.28,wtip=.6,flut=1.)
        for rid,fo,mi in((A,.62,False),(B,.10,True)): T.put(0,c,np.full(n,rid),b,d,N_,sc,.02,ph(n),(2,8),cu,fo,np.full(n,mi),**kw)
        T.put(1,c,np.full(n,A),b,d,N_,sc,.02,ph(n),(2,4),cu,.5,None,**kw); T.put(1,c,np.full(n//2,B),b[::2][:n//2],d[::2][:n//2],N_[::2][:n//2],sc[::2][:n//2],.02,ph(n//2),(2,3),cu[::2][:n//2],.1,None,**kw); T.put(2,c,np.full(n,F),b,d,N_,sc,.02,ph(n),(2,2),cu,.4,None,wx=1.1,**kw); R,H=.95*k,1.9*k
    else:
        k=[1.,1.2,.85][v]; pm=['pot_grey','pot_clay','pot_white'][v]
        if v==1:   # rubber plant
            pot(T,pm,np.array([[.13,0],[.14,.01],[.175,.29],[.18,.33],[.18,.34]]),soil=.31,cards=c); n=9; a=np.arange(n)*GA; d=azd(a,np.radians(rng.uniform(4,34,n))); b=azd(a,np.full(n,np.pi/2))*.05+UP*rng.uniform(.34,.85,(n,1)); st=[curve(np.array([math.cos(i*2.1)*.03,.29,math.sin(i*2.1)*.03]),azd(np.array([i*2.1]),np.array([.12]))[0],.95-.2*i,6,wob=.05,rng=rng) for i in range(3)]
            for L,sd in((0,6),(1,4),(2,3)): [T.lod[L].tube('pot_stem',q,np.linspace(.011,.006,len(q)),sd,metres=.4,ao=.7) for q in st]
            m=26; q=rng.integers(0,3,m); t=rng.uniform(.25,1,m); b=np.array([interp_path(st[i],[u])[0][0] for i,u in zip(q,t)]); aa=np.arange(m)*GA; d=norm(azd(aa,np.radians(rng.uniform(15,70,m)))); r_=np.array(c.ids('rubber'))[rng.integers(0,2,m)]; mid,ar,den=T.density(c,b,d,r_,.8); T.den=den; kw=dict(ctr=UP*.6,crown=.35,sigma=.2,kext=1.6,aomin=.3,wtip=.10,flut=.5)
            for L,f,g in((0,1.,(2,3)),(1,.6,(1,2)),(2,.35,(1,1))): e=int(m*f); T.put(L,c,r_[:e],b[:e],d[:e],orth(UP+rng.normal(0,.3,(e,3)),d[:e]),rng.uniform(.62,.90,e)*(1/f)**.35,.03,ph(e),g,rng.uniform(.1,.6,e),0.,rng.random(e)<.5,**kw)
            R,H=.55,1.55
        else:      # aloe bowl
            pot(T,pm,np.array([[.12,0],[.15,.01],[.225,.10],[.25,.165],[.255,.18]])*k,soil=.155*k,cards=c); r=c.m[c.names['aloe']]['uv']
            for i in range([3,0,2][v]):
                n=[24,18,14][i]; s=[1.,.7,.55][i]*k; o=np.array([[0,0,0],[.13,0,.05],[-.11,0,.09]][i])*k+UP*.15*k; kk=(np.arange(n)+.5)/n; a=np.arange(n)*GA; d=azd(a,np.radians(6+70*kk**.85+rng.normal(0,4,n))); b=o+azd(a,np.full(n,np.pi/2))*(.028*kk*s)[:,None]
                for L,(nu,nv,th) in enumerate(((2,6,.38),(2,3,.3),(1,2,0.))): blade(T.lod[L],T.leaf,r,b,d,orth(UP-azd(a,np.full(n,np.pi/2))*.6,d),.36*s*rng.uniform(.85,1.1,n)*(.6+.45*np.clip(kk*2,0,1)),np.full(n,.052*s),rng.uniform(-.5,.25,n),nu,nv,.45,th,.03,.5,.4)
            R,H=.38*k,.55*k
    return T.finish(f'{id}_v{v}',form=kind if not(kind=='aloe' and v==1) else 'rubber_plant',ground=False,trunkRadius=round(R*.5,2),trunkHeight=.3,crownCentre=[0,round(H*.6,2),0],crownRadius=round(R,2))
PM=lambda *m:[material('potted_leaf','tex/veg/potted.gtex','leaf')]+[potmat(q) for q in m]
@species('potted_a',3,mats=lambda:PM('clay')+[material('geranium_leaf','tex/veg/geranium_bed.gtex','leaf')])
def potted_a(v): return potted('potted_a',v,4001,'geranium')
@species('potted_b',3,mats=lambda:PM('white','clay','grey'))
def potted_b(v): return potted('potted_b',v,4021,'sansevieria')
@species('potted_c',3,mats=lambda:PM('white','clay','grey'))
def potted_c(v): return potted('potted_c',v,4041,'areca')
@species('potted_d',3,mats=lambda:PM('grey','clay','white')+[material('pot_stem','tex/veg/bark_shrub.gtex','bark')])
def potted_d(v): return potted('potted_d',v,4061,'aloe')
