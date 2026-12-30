"""Tree growth -> mesh LODs.  Tree.wood() skins a skeleton, Tree.leaves() hangs leaf cards on it (3 LODs), finish() adds AO to the wood and collects facts."""
import math, numpy as np; import facts
from geom import *; from atlas import load_cards
UP=np.array([0,1.,0])
def ell(rng,n,c,r,shell=0.,ymin=-1.,top=1.):
    """points in an ellipsoid (shell>0 pushes them to the surface)"""
    d=norm(rng.normal(0,1,(n*3,3))); u=rng.random((n*3,1)); q=(shell+(1-shell)*u)**(1/3)
    p=d*q; p=p[(p[:,1]>ymin)&(p[:,1]<top)][:n]; return p*np.asarray(r)+np.asarray(c)
def lobed(rng,c,r,n=7,lr=(.40,.58),core=.74,ymin=-.62,el=(-12,58),N=5200,shell=.45,push=.62,squash=.82):
    """irregular crown: core ellipsoid + n overlapping boughs pushed outwards"""
    c,r=np.asarray(c,float),np.asarray(r,float); P=[ell(rng,int(N*.42),c,r*core,shell=.2,ymin=ymin)]; az0=rng.uniform(0,6.28)
    for i in range(n):
        a=az0+2*np.pi*(i+rng.uniform(-.32,.32))/n*(1 if i<n-1 or n<5 else 1.7); e=math.radians(rng.uniform(*el)) if i<n-1 else math.radians(rng.uniform(55,85)); k=rng.uniform(*lr); d=np.array([math.cos(a)*math.cos(e),math.sin(e),math.sin(a)*math.cos(e)]); P.append(ell(rng,int(N*.58/n),c+d*r*push*rng.uniform(.85,1.1),r*k*np.array([1,squash,1]),shell=shell,ymin=-.75))
    return np.concatenate(P)
def poisson(rng,P,r,n=None):
    """greedy thinning of a point set to a minimum distance"""
    from scipy.spatial import cKDTree
    o=rng.permutation(len(P)); t=cKDTree(P); dead=np.zeros(len(P),bool); k=[]
    for i in o:
        if dead[i]: continue
        k.append(i); dead[t.query_ball_point(P[i],r)]=True
        if n and len(k)>=n: break
    return P[np.array(k)]
def clump_points(rng,C,R,n,flat=.75):
    """attraction points: n per clump centre C with radius R (scalar or array)"""
    R=np.broadcast_to(np.asarray(R,float),(len(C),)); p=norm(rng.normal(0,1,(len(C),n,3)))*rng.random((len(C),n,1))**(1/3)*R[:,None,None]*np.array([1,flat,1]); return (C[:,None]+p).reshape(-1,3)
def stem(rng,p0,p1,n,wob=.05,bulge=0.):
    """slightly crooked segment p0->p1"""
    p0,p1=np.asarray(p0,float),np.asarray(p1,float); t=np.linspace(0,1,n)[:,None]; L=np.linalg.norm(p1-p0); a=rng.normal(0,wob*L,(3,3)); return p0+(p1-p0)*t+sum(a[k]*np.sin(np.pi*(k+1)*t)/(k+1) for k in range(3))*np.array([1,.2,1])
def solve_radii(sk,base,tip,node=0,grow=0.):
    lo,hi=1.2,6.
    for _ in range(30):
        e=(lo+hi)/2; r=sk.radii(tip,e)[node]
        if r>base: lo=e
        else: hi=e
    return sk.radii(tip,e)
class Tree:
    """collects LOD meshes of one variant"""
    def __init__(s,id,rng,nl=3): s.id=id; s.rng=rng; s.lod=[Mesh() for _ in range(nl)]; s.w3=None; s.flute=(1.,0.); s.bark=id+'_bark'; s.leaf=id+'_leaf'; s.metres=1.; s.meta={}; s.den=None; s.volume=0.; s.leafarea=0.
    # ---- wood
    def wood(s,sk,metres=1.,rsdf=.055,h=.035,k=.05,noise=(.012,2.5,.8),tris=(3200,1000,260),rmin=(.007,.02,.05),sides=((7,5,3),(5,4,3),(3,3,3)),roots=None,aspect=1.0,stepk=(1.,1.8,3.),extra_chains=(),wind_pow=1.25,maxpath=None):
        """thick wood = smooth implicit surface, thin wood = tubes that start inside it"""
        P,r=sk.P,sk.r; pl=sk.pathlen(); mp=maxpath or np.percentile(pl,99); s.mp=mp; rng=s.rng; ch=sk.chains(); s.phase=np.zeros(sk.n)
        s.volume+=float(sum(np.pi*((r[i]+r[sk.par[i]])/2)**2*np.linalg.norm(P[i]-P[sk.par[i]]) for i in range(sk.n) if sk.par[i]>=0))
        for c in sorted(ch,key=lambda c:c['level']):   # phase per limb, inherited by its twigs
            own=c['nodes'] if c['attach']<0 else c['nodes'][1:]; s.phase[own]=rng.random() if c['level']<=1 else (s.phase[c['attach']]+rng.normal(0,.05))%1
        wr=lambda q:np.clip(q/mp,0,1)**wind_pow; thick=[]; s.sk=sk; s.wr=wr
        for c in ch:
            n=c['nodes']; m=r[n]>rsdf
            if c['attach']>=0: m[0]=True
            k_=len(m) if m.all() else int(np.argmin(m))
            if tris[0]>0 and k_>=2 and (c['attach']<0 or m[1]):
                rr=r[n[:k_]].copy()
                for _ in range(3): rr[1:-1]=.25*rr[:-2]+.5*rr[1:-1]+.25*rr[2:]     # no shoulders where a trunk divides
                if c['attach']>=0: rr[0]=min(rr[0],rr[1]*1.25)
                if k_<len(n) and k_>=3: rr[-1]*=.25; rr[-2]*=.72
                thick.append((P[n[:k_]],rr,n[:k_])); c['tk']=k_
            else: c['tk']=0
        if thick and tris[0]>0:
            cs=[q[:2] for q in thick]+[q[:2] for q in roots or []]+list(extra_chains); al=[0 if len(thick)<=i<len(thick)+len(roots or []) and len(roots[i-len(thick)])>2 else i for i in range(len(cs))]; T=implicit_trunk(cs,tris,h=h,k=k,noise=noise,metres=metres,aspect=aspect,alias=al)
            from scipy.spatial import cKDTree; kt=cKDTree(P)
            for L,t in enumerate(T):
                _,i=kt.query(t['pos']); s.lod[L].add(s.bark,t['pos'],t['nrm'],t['uv'],np.stack([wr(pl[i]),s.phase[i],np.zeros(len(i)),np.ones(len(i))],1),t['idx'])
        for L in range(3):
            for c in ch:
                n=c['nodes']; a=max(0,c['tk']-4) if c['tk'] else 0; q=n[a:]; rr=r[q].copy()
                if len(q)<2: continue
                if c['attach']>=0 and a==0: rr[0]=min(rr[0],rr[1]*1.15)
                if c['tk'] and a: rr[0]*=.90
                keep=rr>=rmin[L]; e=len(q) if keep.all() else max(1,int(np.argmin(keep)))
                if e<2: continue
                q=q[:e]; rr=rr[:e]; st=max(1,int(round(stepk[L]*(1.6 if rr.mean()<.02 else 1)))); j=np.unique(np.r_[0,np.arange(0,e,st),e-1]); q=q[j]; rr=rr[j]; sd=sides[L][0] if rr[0]>.05 else (sides[L][1] if rr[0]>.022 else sides[L][2])
                s.lod[L].tube(s.bark,P[q],rr,sd,metres=metres,wind=wr(pl[q]),phase=s.phase[q],ao=1.,rep=max(1,int(round(2*np.pi*rr[0]/(metres*aspect)))),uoff=rng.random() if L==0 else 0.)
        if s.id in facts.IMP and tris[0]>0: s.w3=Mesh(); s.wood3(sk,ch,metres,aspect,rsdf)
    def wood3(s,sk,ch,metres,aspect,rsdf,rmin=None,nlimb=8,ntri=100,k=1.):
        """wood of the far LOD: trunk and the main limbs, straightened, 3-6 sides"""
        P,r=sk.P,sk.r; rmin=rmin or max(rsdf*.9,.10*float(r.max())); C=[]; pl=sk.pathlen()
        for i,c in enumerate(ch):
            n=np.asarray(c['nodes']); m=r[n]>=rmin
            if c['attach']>=0 and len(m)>1: m[0]=m[1]
            e=len(m) if m.all() else int(np.argmin(m)); q=n[:e]
            if len(q)<3: continue
            L=float(np.linalg.norm(np.diff(P[q],axis=0),axis=1).sum()); C.append((float((r[q]**2).mean()*L),c['attach']<0,i,q))
        C.sort(key=lambda x:(-x[1],-x[0])); kept=set(); S=[]
        for vol,root,i,q in C:
            if not root and (ch[i]['attach'] not in kept or len(S)>=nlimb): continue
            S.append((root,q)); kept.update(int(x) for x in q)
        def dp(X,tol):
            keep={0,len(X)-1}; st=[(0,len(X)-1)]
            while st:
                a,b=st.pop()
                if b-a<2: continue
                t=np.linspace(0,1,b-a+1)[1:-1,None]; d=np.linalg.norm(X[a+1:b]-(X[a]*(1-t)+X[b]*t),axis=1); i=int(d.argmax())
                if d[i]>tol: keep.add(a+1+i); st+=[(a,a+1+i),(a+1+i,b)]
            return np.array(sorted(keep))
        tol=.05
        while True:
            J=[dp(np.concatenate([P[q],r[q][:,None]*1.5],1),tol) for _,q in S]; sd=[(6 if r[q[0]]>.32 else 5) if root else (4 if r[q[1]]>.10 else 3) for root,q in S]; tot=sum(2*a*(len(j)-1) for a,j in zip(sd,J))
            if tot<=ntri or tol>.6: break
            tol*=1.2
        for (root,q),j,a in zip(S,J,sd):
            nn=q[j]; rr=r[nn]*(1.10 if a<5 else 1.03)*np.where(P[nn][:,1]<s.flute[1],s.flute[0],1.)
            if not root: rr[0]=min(rr[0],rr[1]*1.2)
            s.w3.tube(s.bark,P[nn],rr,a,metres=metres,wind=s.wr(pl[nn]),phase=s.phase[nn],ao=1.,rep=max(1,int(round(2*np.pi*rr[0]/(metres*aspect)))))
        s.meta['w3']=[int(tot),round(rmin,3),round(tol,3)]
    # ---- foliage
    def density(s,cards,P,D,rid,scale):
        rid=np.asarray(rid); scale=np.broadcast_to(np.asarray(scale,float),(len(P),)); ar=np.array([cards.area(i) for i in range(len(cards.m))])[rid]*scale**2; hh=np.array([m['box'][3] for m in cards.m]); mid=P+norm(D)*(hh[rid]*scale*.5)[:,None]; e=np.ptp(mid,axis=0).max(); return mid,ar,Density(mid,ar,h=.25 if e>4 else e/18+1e-3,pad=min(1.,.25*e+.05))
    def put(s,L,cards,rid,P,D,N,scale,wind=0.,phase=.5,grid=(2,2),curl=0.,fold=0.,mirror=None,crown=.65,sigma=.8,kext=.5,sky=.55,aomin=.12,aogain=1.1,flut=1.,zamp=1.,wx=1.,ctr=None,den=None,mat=None,ntop=.12,nctr=.45,aomul=1.,wtip=.06,aofix=None):
        """append leaf cards to LOD L: normals bent to the foliage volume, AO marched through it, winding agrees with the shading normal"""
        n=len(P); rid=np.asarray(rid); b=lambda a:np.broadcast_to(np.asarray(a,float),(n,)); den=den or s.den; p,nr,uv,t,I=cards.cards(rid,P,D,N,b(scale),*grid,curl=b(curl),fold=b(fold),zamp=zamp,mirror=mirror,wx=wx); K=p.shape[1]; q=p.reshape(-1,3)
        if den is not None and crown>0: cn=norm(den.normals(q,sigma)+norm(q-(q.mean(0) if ctr is None else ctr))*nctr+UP*ntop)
        else: cn=np.broadcast_to(norm(UP+0.),q.shape) if ctr is None else norm(q-ctr+UP*.2)
        sg=np.sign((nr*cn.reshape(p.shape)).sum((1,2))); sg[sg==0]=1; nr=nr*sg[:,None,None]; T=I.reshape(n,-1,3); T=np.where(sg[:,None,None]<0,T[:,:,[0,2,1]],T); vn=norm(nr.reshape(-1,3)*(1-crown)+cn*crown)
        if aofix is not None: ao=np.repeat(b(aofix),K)
        else: ao=np.clip(aomin+(1-aomin)*np.clip(den.ao(q,k=kext,sky=sky)*aogain,0,1),0,1) if den is not None else np.ones(len(q))
        ao=ao*np.repeat(b(aomul),K); w=np.repeat(b(wind),K)+t.reshape(-1)*wtip; c=np.stack([np.clip(w,0,1),np.repeat(b(phase),K),np.clip(t.reshape(-1)*flut,0,1),ao],1); s.lod[L].add(mat or s.leaf,q,vn,uv.reshape(-1,2),c,T.reshape(-1,3)); return ao
    def leaves(s,cards,P,D,N,rid,scale,wind,phase,far=None,centre=None,grid=((2,2),(1,2),(1,1)),frac=(1.,.42),grow=.92,curl=(-.1,.6),fold=0.,mirror=True,farN=380,farS=1.,farcurl=.3,tiers=((.30,.45),(.40,.60)),wx=1.,fill=None,**k):
        """P base, D growth direction, N upper normal of every LOD0 card.  far: region ids of the LOD2 'bough' cards.
        tiers: share of cards (outside first) that get grid, a cheaper grid, the rest a single quad (LOD0, LOD1).  fill: (P,D,N,rid,scale) dark bough cards inside the crown that close see-through holes"""
        rng=s.rng; n=len(P); rid=np.asarray(rid); scale=np.broadcast_to(np.asarray(scale,float),(n,)).copy(); cu=rng.uniform(*curl,n); fo=np.broadcast_to(np.asarray(fold,float),(n,)); mir=rng.random(n)<.5 if mirror else np.zeros(n,bool); wind=np.broadcast_to(wind,(n,)); phase=np.broadcast_to(phase,(n,))
        mid,ar,den=s.density(cards,P,D,rid,scale); s.den=den; s.leafarea+=float(ar.sum()); ctr=np.asarray(centre,float) if centre is not None else mid.mean(0); s.ctr=ctr; k=dict(ctr=ctr,wx=wx,**k)
        # order: outside first (early-z); the inner cards use cheaper grids
        dist=np.linalg.norm((mid-ctr)/np.maximum(np.ptp(mid,axis=0),1e-3),axis=1); o=np.argsort(-dist); rank=np.empty(n,int); rank[o]=np.arange(n); A=[]
        def tier(L,e,sc,g,t,cs):
            m=len(e); c1,c2=int(m*t[0]),int(m*(t[0]+t[1])); lo=(max(1,g[0]-1),g[1]); lo2=(1,max(1,g[1]-1)) if g[1]>1 else (1,1)
            for q,gg in((e[:c1],g),(e[c1:c2],lo if L==0 else lo2),(e[c2:],lo2 if L==0 else (1,1))):
                if len(q): A.append(s.put(L,cards,rid[q],P[q],D[q],N[q],scale[q]*sc,wind[q],phase[q],gg,cu[q]*cs,fo[q],mir[q],**k))
        tier(0,o,1.,grid[0],tiers[0],1.); s.meta['aoMean']=round(float(np.concatenate(A).mean()),3)
        q=((mid-mid.min(0))/(.5 if np.ptp(mid)>3 else np.ptp(mid)/6+1e-3)).astype(int); key=np.lexsort((rng.random(n),q[:,0]*7919%64,q[:,2],q[:,1],q[:,0]))
        def sub(f): e=key[np.floor(np.arange(int(n*f))/f).astype(int)]; return e[np.argsort(rank[e])]
        f=frac[1]; e=sub(f); tier(1,e,grow/math.sqrt(f),grid[1],tiers[1],.8); s.meta['cards']=[int(n),int(len(e)),0]
        if fill is not None:
            fp,fd,fn,fr,fs=fill; m=len(fp); fk={**k,'aomul':.72,'crown':.75}
            for L,ff in((0,1.),(1,.6),(2,.55)): e=rng.permutation(m)[:int(m*ff)]; s.put(L,cards,np.asarray(fr)[e],fp[e],fd[e],fn[e],fs[e]*(1 if L==0 else 1.15),.35,rng.random(len(e)),(1,1),.2,0.,rng.random(len(e))<.5,**fk)
            s.meta['cards'].append(int(m))
        if len(s.lod)<3: return
        if far is None:
            f=frac[2] if len(frac)>2 else frac[1]*.4; e=sub(f); s.put(2,cards,rid[e],P[e],D[e],N[e],scale[e]*(grow*.95/math.sqrt(f)),wind[e],phase[e],grid[2],cu[e]*.6,fo[e],mir[e],**k); s.meta['cards'][2]=int(len(e)); return
        from scipy.cluster.vq import kmeans2
        kk=min(farN,n//3); c,lab=kmeans2(mid,kk,iter=8,seed=3,minit='points'); cnt=np.bincount(lab,minlength=kk); g=lambda a:np.stack([np.bincount(lab,a[:,j],kk) for j in range(a.shape[1])],1)/np.maximum(cnt,1)[:,None]; ND=norm(g(norm(D))+rng.normal(0,.15,(kk,3))); NN=norm(g(norm(N))+.6*norm(c-ctr)+rng.normal(0,.35,(kk,3)))
        if isinstance(far,dict):       # flowering boughs go where the flowering twigs are, as many as there are flowers
            fs=np.bincount(lab,np.isin(rid,far['cards'])*ar,kk)/np.maximum(np.bincount(lab,ar,kk),1e-9); m=int(round(min(1.,fs[cnt>0].sum()/far.get('share',.88)/max((cnt>0).sum(),1))*kk)); r2=np.full(kk,far['leaf']); r2[np.argsort(-(fs+rng.normal(0,.10,kk)))[:m]]=far['flow']
        else: r2=np.asarray(far)[rng.integers(0,len(far),kk)]
        hb=np.array([m['box'][3] for m in cards.m])[r2]*farS
        w=g(wind[:,None])[:,0]; ph=g(phase[:,None])[:,0]; ok=np.nonzero(cnt)[0]; ok=ok[np.argsort(-np.linalg.norm(c[ok]-ctr,axis=1))]; s.put(2,cards,r2[ok],(c-ND*(hb*.5)[:,None])[ok],ND[ok],NN[ok],np.full(len(ok),farS)*rng.uniform(.9,1.12,len(ok)),w[ok],ph[ok],grid[2],np.full(len(ok),farcurl),0.,rng.random(len(ok))<.5,**k); s.meta['cards'][2]=int(len(ok))
    def shade(s,lo=.25,gam=.6):
        """shade inside the crown: the outermost leaves see the open sky (1), the innermost keep `lo`.  One mapping for all LODs, taken from the area-weighted spread in LOD0.  The renderer adds its own
        screen-space occlusion on top, and leaves let light through: raw crown depth alone makes a black tree under a grey sky"""
        q=[c for m,ps in s.lod[0].parts.items() if m==s.leaf for c in ps]
        if s.den is None or not q: return
        W=[]; V=[]
        for p,_,_,c,i in q: t=np.asarray(p)[i]; W.append(np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)); V.append(c[:,3][i].mean(1))
        W,V=np.concatenate(W),np.concatenate(V); o=np.argsort(V); cw=np.cumsum(W[o])/W.sum(); pc=lambda x:float(V[o][min(np.searchsorted(cw,x),len(V)-1)])
        if (V*W).sum()/W.sum()>.75: return
        a0=pc(.01); t1=max((pc(.95)-a0)/(1-a0),.12)
        for L in s.lod+([s.w3] if s.w3 else []):
            for m,ps in L.parts.items():
                if m==s.leaf:
                    for c in ps: c[3][:,3]=lo+(1-lo)*np.clip((c[3][:,3]-a0)/(1-a0)/t1,0,1)**gam
    def finish(s,name,woodk=.32,ground=True,**meta):
        s.shade()
        for L in s.lod+([s.w3] if s.w3 else []):
            for m,ps in L.parts.items():
                if not m.endswith('_bark'): continue
                for p,_,_,c,_ in ps:
                    a=np.ones(len(p)) if s.den is None else .20+.80*np.clip(s.den.ao(p,k=woodk,sky=.45)*1.05,0,1)**.75
                    if L is s.w3: a=np.maximum(a,.62)
                    elif ground: a=a*(.55+.45*np.clip(p[:,1]/.35,0,1)**.6)
                    c[:,3]=np.minimum(c[:,3],a)
        fl=facts.F(s.id)['flex']     # stiffness is baked into the bend weight
        if fl!=1:
            for L in s.lod+([s.w3] if s.w3 else []):
                for ps in L.parts.values():
                    for q in ps: q[3][:,0]*=fl
        lo,hi=s.lod[0].bounds(); s.meta.update(meta); s.meta.setdefault('woodVolume',round(s.volume,3)); s.meta.setdefault('leafArea',round(s.leafarea,1)); return dict(name=name,lods=s.lod,w3=s.w3,meta=s.meta,bounds=(lo,hi))
def tip_cards(rng,sk,rmax=.016,per=1.,ang=(25,60),out=.45,up=.25,droop=0.,ctr=None,nup=.7,nout=.55,nj=.45,tipk=1,every=1,jd=.18,rmin=0.):
    """card frames on thin wood: alternating laterals plus terminals. returns P,D,N,node index,is terminal"""
    P,r=sk.P,sk.r; ids=[i for i in range(sk.n) if rmin<=r[i]<rmax and sk.par[i]>=0]; ctr=P[ids].mean(0) if ctr is None else np.asarray(ctr,float); A=[];B=[];C=[];J=[];K=[]
    for k,i in enumerate(ids):
        d=norm(P[i]-P[sk.par[i]]); o=norm(P[i]-ctr); tip=not sk.ch[i]
        m=(tipk if tip else 0)+(int(per)+(rng.random()<per%1) if k%every==0 else 0)
        for j in range(m):
            if tip and j<tipk: q=norm(d+rng.normal(0,jd,3)+o*out*.6)
            else: a=math.radians(rng.uniform(*ang)); s=norm(np.cross(d,norm(rng.normal(0,1,3)))); q=norm(d*math.cos(a)+s*math.sin(a)+o*out)
            q=norm(q+UP*(up-droop)); n=orth(norm(UP*nup+o*nout+rng.normal(0,nj,3))[None],q[None])[0]; A.append(P[i]-q*.04); B.append(q); C.append(n); J.append(i); K.append(tip and j<tipk)
    return np.array(A),np.array(B),np.array(C),np.array(J),np.array(K)
