"""Geometry kernel of the vegetation pipeline (numpy + numba).
Bake meshes   : dict(v (N,16) f32 [pos3 nrm3 uv2 layer tint3 trans rough under id], idx (M,3))
Model meshes  : class Mesh -> pos nrm uv col(r wind, g phase, b flutter, a AO) idx per material
World axes here are the game's: +Y up."""
import math, numpy as np, numba as nb
from numba import njit, prange
nb.set_num_threads(min(6,nb.get_num_threads()))
def norm(a,ax=-1): a=np.asarray(a,float); return a/np.maximum(np.linalg.norm(a,axis=ax,keepdims=True),1e-12)
def orth(n,d):
    """component of n perpendicular to d, unit"""
    n=np.asarray(n,float); d=np.asarray(d,float); o=n-(n*d).sum(-1,keepdims=True)*d; bad=np.linalg.norm(o,axis=-1)<1e-4
    if np.any(bad): alt=np.where(np.abs(d[...,:1])<.8,np.array([1.,0,0]),np.array([0,0,1.])); alt=alt-(alt*d).sum(-1,keepdims=True)*d; o=np.where(bad[...,None],alt,o)
    return norm(o)
def rot(axis,ang):
    """rotation matrices, axis (N,3) ang (N,)"""
    a=norm(np.atleast_2d(axis)); ang=np.broadcast_to(np.asarray(ang,float),(len(a),)); c,s=np.cos(ang),np.sin(ang); x,y,z=a.T; C=1-c
    return np.stack([c+x*x*C,x*y*C-z*s,x*z*C+y*s,y*x*C+z*s,c+y*y*C,y*z*C-x*s,z*x*C-y*s,z*y*C+x*s,c+z*z*C],1).reshape(-1,3,3)
def rotv(v,axis,ang): return np.einsum('nij,nj->ni',rot(np.broadcast_to(axis,np.shape(v)),ang),np.broadcast_to(v,np.shape(v)))
def merge(ms):
    ms=[m for m in ms if m is not None and len(m['v'])]; o=0; V=[]; I=[]
    for m in ms: V.append(m['v']); I.append(m['idx'].reshape(-1,3)+o); o+=len(m['v'])
    return dict(v=np.concatenate(V).astype(np.float32),idx=np.concatenate(I).astype(np.uint32))
def xform(m,R=None,t=(0,0,0),s=1.0):
    v=m['v'].copy(); R=np.eye(3) if R is None else np.asarray(R); v[:,:3]=v[:,:3]@R.T*s+np.asarray(t); v[:,3:6]=v[:,3:6]@R.T; return dict(v=v,idx=m['idx'])

def ribbon_grid(base,d,n,L,W,nu,nv,curl=0.,fold=0.,twist=0.,wave=0.,wavef=3.,profile=None,sweep=0.,phase=0.):
    """(N,nv+1,nu+1,3) positions + normals of bent blades. curl: total bend (rad, + = tip drops away from n), fold: V angle (rad, + = edges up),
    twist about the axis, sweep: sideways bend, profile: callable t->half-width factor"""
    base,d,n=[np.atleast_2d(np.asarray(a,float)) for a in(base,d,n)]; N=max(len(base),len(d),len(n)); b=lambda a:np.broadcast_to(np.asarray(a,float),(N,)).copy()
    base,d=np.broadcast_to(base,(N,3)),norm(np.broadcast_to(d,(N,3))); n=orth(np.broadcast_to(n,(N,3)),d); s=np.cross(d,n)
    L,W,curl,fold,twist,wave,sweep,phase=[b(a) for a in(L,W,curl,fold,twist,wave,sweep,phase)]
    M=24; tt=np.linspace(0,1,M+1); cu=curl[:,None]*tt; sw=sweep[:,None]*tt; dx=np.sin(sw)*np.cos(cu); dy=np.cos(sw)*np.cos(cu); dz=-np.sin(cu)
    ci=lambda a:np.concatenate([np.zeros((N,1)),np.cumsum((a[:,1:]+a[:,:-1])/2,1)/M],1); cx,cy,cz=ci(dx),ci(dy),ci(dz)
    t=np.linspace(0,1,nv+1); at=lambda a:np.stack([np.interp(t,tt,r) for r in a]) if N<4000 else a[:,np.round(t*M).astype(int)]
    X,Y,Z=at(cx)*L[:,None],at(cy)*L[:,None],at(cz)*L[:,None]; cc=curl[:,None]*t
    C=base[:,None]+X[...,None]*s[:,None]+Y[...,None]*d[:,None]+Z[...,None]*n[:,None]
    nn=np.cos(cc)[...,None]*n[:,None]+np.sin(cc)[...,None]*d[:,None]; tw=twist[:,None]*t; dd=np.cos(cc)[...,None]*d[:,None]-np.sin(cc)[...,None]*n[:,None]; ss0=np.cross(dd,nn)
    ss=np.cos(tw)[...,None]*ss0+np.sin(tw)[...,None]*nn; nn=np.cos(tw)[...,None]*nn-np.sin(tw)[...,None]*ss0
    hw=(W[:,None]/2)*(np.ones_like(t) if profile is None else np.asarray([profile(q) for q in t])); u=np.linspace(-1,1,nu+1)
    f=fold[:,None,None]; off=hw[:,:,None]*u; up=np.abs(off)*np.sin(f)+wave[:,None,None]*np.sin(t[None,:,None]*wavef*2*np.pi+phase[:,None,None]+np.sign(u)*1.3)*np.abs(u)
    P=C[:,:,None]+(off*np.cos(f))[...,None]*ss[:,:,None]+up[...,None]*nn[:,:,None]
    du=np.gradient(P,axis=2) if nu>0 else 0; dv=np.gradient(P,axis=1); nr=np.cross(du,dv); nr=norm(nr); ok=np.isfinite(nr).all(-1); nr[~ok]=np.broadcast_to(nn[:,:,None],nr.shape)[~ok]
    return P,nr
def grid_idx(N,nu,nv,start=0):
    a=np.arange(nv)[:,None]*(nu+1)+np.arange(nu); q=np.stack([a,a+1,a+nu+2,a,a+nu+2,a+nu+1],-1).reshape(-1,3); return (q[None]+(np.arange(N)*(nu+1)*(nv+1))[:,None,None]).reshape(-1,3)+start
def ribbons(base,d,n,L,W,layer=0,tint=(1,1,1),trans=1.,rough=.5,under=1.35,nu=2,nv=4,uv=(0,0,1,1),id=0,**k):
    """textured leaves for baking; uv=(u0,vTop,u1,vBottom) or (N,4); v runs bottom->top along the blade"""
    P,nr=ribbon_grid(base,d,n,L,W,nu,nv,**k); N=len(P); uv=np.broadcast_to(np.asarray(uv,float),(N,4)); t=np.linspace(0,1,nv+1); u=np.linspace(0,1,nu+1)
    U=uv[:,0,None,None]+(uv[:,2]-uv[:,0])[:,None,None]*u[None,None,:]; V=uv[:,3,None,None]+(uv[:,1]-uv[:,3])[:,None,None]*t[None,:,None]; U,V=np.broadcast_arrays(U,V)
    ex=lambda a,c:np.broadcast_to(np.asarray(a,float).reshape((-1,1,1,c) if np.ndim(a)>(c>1) else (1,1,1,c)),P.shape[:3]+(c,))
    v=np.concatenate([P,nr,U[...,None],V[...,None],ex(layer,1),ex(tint,3),ex(trans,1),ex(rough,1),ex(under,1),ex(id,1)],-1).reshape(-1,16)
    return dict(v=v.astype(np.float32),idx=grid_idx(N,nu,nv).astype(np.uint32))
def frames(P):
    """parallel transport frames along a polyline -> tangents, normal, binormal"""
    P=np.asarray(P,float); T=np.gradient(P,axis=0) if len(P)>2 else np.repeat(P[1:]-P[:1],2,0); T=norm(T); n=orth(np.array([[1.,0,0]]) if abs(T[0,0])<.8 else np.array([[0,0,1.]]),T[:1])[0]; Ns=[n]
    for i in range(1,len(P)): n=n-T[i]*(n@T[i]); n=n/max(np.linalg.norm(n),1e-9); Ns.append(n)
    Ns=np.array(Ns); return T,Ns,np.cross(T,Ns)
def tube(P,r,sides=5,layer=-1,tint=(.12,.08,.05),trans=0.,rough=.8,id=1,cap=True,metres=.2):
    P=np.asarray(P,float); r=np.broadcast_to(np.asarray(r,float),(len(P),)); T,N,B=frames(P); a=np.linspace(0,2*np.pi,sides+1); c,s=np.cos(a),np.sin(a)
    nr=c[None,:,None]*N[:,None]+s[None,:,None]*B[:,None]; Q=P[:,None]+r[:,None,None]*nr; L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); k=len(P)
    U,V=np.meshgrid(np.linspace(0,1,sides+1),L/metres); v=np.concatenate([Q,nr,U[...,None],V[...,None],np.broadcast_to(np.array([layer,*tint,trans,rough,1.,id],float),Q.shape[:2]+(8,))],-1).reshape(-1,16)
    return dict(v=v.astype(np.float32),idx=grid_idx(1,sides,k-1).astype(np.uint32))
def curve(p0,d0,L,n=8,droop=0.,wob=0.,rng=None,up=(0,1,0)):
    """gently bending polyline starting at p0 along d0; droop>0 bends towards -up"""
    rng=rng or np.random.default_rng(0); P=[np.asarray(p0,float)]; d=norm(d0); h=L/n
    for i in range(n): d=norm(d-np.asarray(up)*droop/n+rng.normal(0,1,3)*wob/math.sqrt(n)); P.append(P[-1]+d*h)
    return np.array(P)
def interp_path(P,t):
    P=np.asarray(P,float); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); q=np.asarray(t,float)*L[-1]; X=np.stack([np.interp(q,L,P[:,i]) for i in range(3)],-1); i=np.clip(np.searchsorted(L,q,side='right')-1,0,len(P)-2); return X,norm(P[i+1]-P[i])

# ------------------------------------------------------------------ growth
@njit(cache=True)
def _nearest(A,N,i0,i1,best,bd):
    for a in range(len(A)):
        for i in range(i0,i1):
            d=(A[a,0]-N[i,0])**2+(A[a,1]-N[i,1])**2+(A[a,2]-N[i,2])**2
            if d<bd[a]: bd[a]=d; best[a]=i
def colonize(P0,par0,A,D=.2,di=2.5,dk=.45,trop=(0,.0,0),inertia=.35,jit=.12,maxit=220,rng=None,maxn=9000,seedable=None):
    """space colonisation from an initial skeleton (P0,par0). returns positions, parents"""
    rng=rng or np.random.default_rng(0); N=np.zeros((maxn,3)); n=len(P0); N[:n]=P0; par=np.full(maxn,-1,np.int64); par[:n]=par0; A=np.asarray(A,float); best=np.zeros(len(A),np.int64); bd=np.full(len(A),1e18); start=0 if seedable is None else seedable
    _nearest(A,N,start,n,best,bd); trop=np.asarray(trop,float); alive=np.ones(len(A),bool); made=set()
    for it in range(maxit):
        ok=alive&(bd<di*di)
        if not ok.any():
            if alive.any() and it<maxit-1 and di<12: di*=1.35; continue
            break
        b=best[ok]; v=norm(A[ok]-N[b]); S=np.zeros((n,3)); np.add.at(S,b,v); act=np.unique(b); d=norm(S[act]); pr=par[act]; pd=np.where(pr[:,None]>=0,norm(N[act]-N[np.maximum(pr,0)]),0.)
        d=norm(d+inertia*pd+trop+rng.normal(0,jit,d.shape)); Q=N[act]+D*d; new=[]
        for i,a in enumerate(act):
            key=(int(a),int(round(d[i,0]*6)),int(round(d[i,1]*6)),int(round(d[i,2]*6)))
            if key in made: continue
            made.add(key); new.append(i)
        if not new: alive[ok]=rng.random(ok.sum())>.5; continue
        k=len(new)
        if n+k>=maxn: break
        N[n:n+k]=Q[new]; par[n:n+k]=act[new]; _nearest(A,N,n,n+k,best,bd); n+=k; alive&=bd>dk*dk
    return N[:n].copy(),par[:n].copy()
class Skel:
    """rooted node graph. chains = branches following the thickest child"""
    def __init__(s,P,par): s.P=np.asarray(P,float).copy(); s.par=np.asarray(par,np.int64).copy(); s.n=len(P); s.order=s._topo()
    def _topo(s):
        ch=[[] for _ in range(s.n)]
        for i,p in enumerate(s.par):
            if p>=0: ch[p].append(i)
        s.ch=ch; o=[]; st=[i for i in range(s.n) if s.par[i]<0]
        while st: i=st.pop(); o.append(i); st.extend(ch[i])
        return o
    def radii(s,tip=.006,e=2.4,grow=.0):
        r=np.zeros(s.n)
        for i in reversed(s.order): r[i]=tip if not s.ch[i] else (sum(r[c]**e for c in s.ch[i]))**(1/e)+grow
        s.r=r; return r
    def smooth(s,it=4,k=.5,keep=None):
        for _ in range(it):
            Q=s.P.copy();
            for i in range(s.n):
                p=s.par[i]
                if p<0 or not s.ch[i] or (keep is not None and keep[i]): continue
                c=max(s.ch[i],key=lambda j:s.r[j]); Q[i]=(1-k)*s.P[i]+k*(s.P[p]+s.P[c])/2
            s.P=Q
    def prune(s,mask):
        """drop nodes where mask False (children of dropped nodes are dropped too)"""
        keep=np.zeros(s.n,bool)
        for i in s.order: keep[i]=mask[i] and (s.par[i]<0 or keep[s.par[i]])
        m=np.cumsum(keep)-1; r=s.r[keep] if hasattr(s,'r') else None; q=Skel(s.P[keep],np.where(s.par[keep]>=0,m[np.maximum(s.par[keep],0)],-1));
        if r is not None: q.r=r
        return q
    def chains(s):
        """list of dict(nodes, parentnode, level). first node of a non-root chain is the parent's node (attachment)"""
        out=[]; st=[(i,-1,0) for i in range(s.n) if s.par[i]<0]
        while st:
            i,p,l=st.pop(0); c=[p] if p>=0 else []; j=i
            while True:
                c.append(j)
                if not s.ch[j]: break
                k=max(s.ch[j],key=lambda q:s.r[q]+1e-4*float(norm(s.P[q]-s.P[j])@norm(s.P[j]-s.P[max(s.par[j],0)])) if s.par[j]>=0 else s.r[q])
                for q in s.ch[j]:
                    if q!=k: st.append((q,j,l+1))
                j=k
            out.append(dict(nodes=np.array(c),attach=p,level=l))
        return out
    def pathlen(s):
        d=np.zeros(s.n)
        for i in s.order:
            if s.par[i]>=0: d[i]=d[s.par[i]]+np.linalg.norm(s.P[i]-s.P[s.par[i]])
        return d

# ------------------------------------------------------------------ smooth implicit trunks
@njit(cache=True)
def _hash(ix,iy,iz):
    h=(ix*374761393+iy*668265263+iz*1274126177)&0xffffffff; h=((h^(h>>13))*1274126177)&0xffffffff; return ((h^(h>>16))&0xffff)/65535.0
@njit(cache=True)
def vnoise(x,y,z):
    ix,iy,iz=math.floor(x),math.floor(y),math.floor(z); fx,fy,fz=x-ix,y-iy,z-iz; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy); fz=fz*fz*(3-2*fz); ix,iy,iz=int(ix),int(iy),int(iz); s=0.
    for a in range(2):
        for b in range(2):
            for c in range(2): s+=_hash(ix+a,iy+b,iz+c)*(fx if a else 1-fx)*(fy if b else 1-fy)*(fz if c else 1-fz)
    return s*2-1
@njit(cache=True)
def warp_pts(P,amp,wl,ox):
    """coherent low-frequency displacement field: straight colonisation runs become crooked wood, connectivity is untouched"""
    Q=P.copy()
    for i in range(len(P)):
        x,y,z=P[i,0]/wl+ox,P[i,1]/wl,P[i,2]/wl
        for k in range(3): o=31.7*k; Q[i,k]+=amp*(vnoise(x+o,y+o*.7,z-o)+.45*vnoise(x*2.3+o,y*2.3-o,z*2.3+o*.3))*(.5 if k==1 else 1.)
    return Q
@njit(cache=True)
def _sd(px,py,pz,S,C0,C1,nc,k,na,nf,ny,lab):
    """smooth union of chains; S rows: ax ay az ra bx by bz rb. returns distance, nearest chain.  Close to the ground the union is softer: roots grow out of the trunk as rounded ridges"""
    acc=0.; bd=1e9; bl=0; k=k*(1.+1.1*math.exp(-max(py,0.)/.22))
    for c in range(nc):
        m=1e9
        for i in range(C0[c],C1[c]):
            ax,ay,az,ra,bx,by,bz,rb=S[i,0],S[i,1],S[i,2],S[i,3],S[i,4],S[i,5],S[i,6],S[i,7]; dx,dy,dz=bx-ax,by-ay,bz-az; q=dx*dx+dy*dy+dz*dz
            t=((px-ax)*dx+(py-ay)*dy+(pz-az)*dz)/max(q,1e-12); t=0. if t<0 else (1. if t>1 else t); ex,ey,ez=px-ax-dx*t,py-ay-dy*t,pz-az-dz*t; d=math.sqrt(ex*ex+ey*ey+ez*ez)-(ra+(rb-ra)*t)
            if d<m: m=d
        if m<bd: bd=m; bl=c
        if m<k*12: acc+=math.exp(-m/k)
    d=bd if acc<=0 else -k*math.log(acc)
    if na>0 and d<.4: d+=na*(vnoise(px*nf,py*ny,pz*nf)+.5*vnoise(px*nf*2.3+7,py*ny*2.3,pz*nf*2.3))
    if lab: return d,bl
    return d,0
@njit(parallel=True,cache=True)
def sdf_grid(x0,y0,z0,h,nx,ny_,nz,S,C0,C1,k,na,nf,ny):
    G=np.empty((nx,ny_,nz),np.float32)
    for i in prange(nx):
        for j in range(ny_):
            for l in range(nz): G[i,j,l]=_sd(x0+i*h,y0+j*h,z0+l*h,S,C0,C1,len(C0),k,na,nf,ny,False)[0]
    return G
@njit(parallel=True,cache=True)
def sdf_pts(P,S,C0,C1,k,na,nf,ny):
    n=len(P); d=np.empty(n); l=np.empty(n,np.int64); g=np.empty((n,3)); e=.006
    for i in prange(n):
        x,y,z=P[i,0],P[i,1],P[i,2]; d[i],l[i]=_sd(x,y,z,S,C0,C1,len(C0),k,na,nf,ny,True)
        g[i,0]=_sd(x+e,y,z,S,C0,C1,len(C0),k,na,nf,ny,False)[0]-_sd(x-e,y,z,S,C0,C1,len(C0),k,na,nf,ny,False)[0]; g[i,1]=_sd(x,y+e,z,S,C0,C1,len(C0),k,na,nf,ny,False)[0]-_sd(x,y-e,z,S,C0,C1,len(C0),k,na,nf,ny,False)[0]; g[i,2]=_sd(x,y,z+e,S,C0,C1,len(C0),k,na,nf,ny,False)[0]-_sd(x,y,z-e,S,C0,C1,len(C0),k,na,nf,ny,False)[0]
    return d,l,g
def smooth_labels(f,l,it=4):
    """majority filter over neighbouring triangles: texture seams between trunk and root run in lines instead of single shards"""
    e=np.sort(np.stack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]],1).reshape(-1,2),1); k=e[:,0]*(int(f.max())+1)+e[:,1]; o=np.argsort(k,kind='stable'); m=np.nonzero(k[o][1:]==k[o][:-1])[0]; a,b=o[m],o[m+1]; nb=np.repeat(np.arange(len(f)),3); nb[a]=b//3; nb[b]=a//3; nb=nb.reshape(-1,3); l=l.copy()
    for _ in range(it): q=l[nb]; two=np.where(q[:,0]==q[:,1],q[:,0],np.where(q[:,1]==q[:,2],q[:,1],np.where(q[:,0]==q[:,2],q[:,0],l))); l=two
    return l
def implicit_trunk(chains,targets,h=.035,k=.05,noise=(.0,3.,1.),metres=1.0,ground=-.12,aspect=1.0,alias=None):
    """chains: list of (P (n,3), r (n,)); alias[i] = chain whose texture mapping chain i uses (ridges on a trunk). returns [ (pos,nrm,uv,idx,label,arclen) for each target triangle count ].
    u repeats an integer number of times round every chain, v = arc length / metres."""
    from skimage.measure import marching_cubes; import fast_simplification as fs
    S=[];C0=[];C1=[]
    for P,r in chains:
        C0.append(len(S))
        for i in range(len(P)-1): S.append([*P[i],r[i],*P[i+1],r[i+1]])
        C1.append(len(S))
    S=np.array(S,float); C0,C1=np.array(C0),np.array(C1); m=S[:,[3,7]].max()+.12; lo=np.minimum(S[:,:3],S[:,4:7]).min(0)-m; hi=np.maximum(S[:,:3],S[:,4:7]).max(0)+m; lo[1]=max(lo[1],ground-.15); n=np.ceil((hi-lo)/h).astype(int)+1
    while np.prod(n.astype(float))>4.5e7: h*=1.15; n=np.ceil((hi-lo)/h).astype(int)+1
    G=sdf_grid(*lo,h,*n,S,C0,C1,k,*noise); yy=lo[1]+np.arange(n[1])*h; G=np.maximum(G,(ground-yy)[None,:,None]).astype(np.float32); G=np.pad(G,1,constant_values=1.)
    V,F,_,_=marching_cubes(G,0.,spacing=(h,h,h)); V=V+lo-h; F=F[:,::-1] if _signvol(V,F)<0 else F
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
    nc,cl=connected_components(sp.coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(V),)*2)); big=np.bincount(cl).argmax(); F=F[cl[F[:,0]]==big]; u=np.unique(F); mp=np.zeros(len(V),np.int64); mp[u]=np.arange(len(u)); V=V[u]; F=mp[F]
    fr=[frames(P) for P,_ in chains]; al=[np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]) for P,_ in chains]; rep=[max(1,int(round(2*np.pi*float(np.median(r[:max(2,len(r)//2)]))/(metres*aspect)))) for _,r in chains]; out=[]
    for tgt in targets:
        v,f=(V,F) if tgt>=len(F) else fs.simplify(V.astype(np.float32),F.astype(np.int64),target_reduction=1-tgt/len(F),agg=4); v=np.asarray(v,float); f=np.asarray(f)
        d,lab,g=sdf_pts(v,S,C0,C1,k,*noise); nr=norm(g); a=v[f[:,1]]-v[f[:,0]]; b=v[f[:,2]]-v[f[:,0]]; fn=np.cross(a,b); f=f[np.linalg.norm(fn,axis=1)>1e-9]; fn=fn[np.linalg.norm(fn,axis=1)>1e-9]
        f=f[(v[f][:,:,1]>ground+.02).any(1)]
        L=lab[f]; fl=np.where(L[:,1]==L[:,2],L[:,1],L[:,0]); fl=smooth_labels(f,fl if alias is None else np.asarray(alias)[fl]); corner=v[f].reshape(-1,3); cl_=np.repeat(fl,3); uv=np.zeros((len(corner),2)); arc=np.zeros(len(corner))
        for c in np.unique(fl):
            m_=cl_==c; q=corner[m_]; P=np.asarray(chains[c][0],float); T,N,B=fr[c]; A=P[:-1]; D=P[1:]-P[:-1]; qq=(D*D).sum(1); ln=np.maximum(np.sqrt(qq),1e-6); t=np.clip(((q[:,None]-A[None])*D[None]).sum(-1)/np.maximum(qq,1e-12),0,1); X=A[None]+t[...,None]*D[None]; s=((q[:,None]-X)**2).sum(-1).argmin(1); I=np.arange(len(q)); t1=t[I,s]; last=len(A)-1
            for _ in range(5): d0=((q-P[s])*T[s]).sum(1); d1=((P[s+1]-q)*T[s+1]).sum(1); s=np.clip(s+((d1<0)&(d0>=0))*1-((d0<0)&(d1>=0))*1,0,last)      # v runs evenly between the mitre planes of the nodes: no stretched wedge outside a bend, and it goes on below a slanted foot
            d0=((q-P[s])*T[s]).sum(1); d1=((P[s+1]-q)*T[s+1]).sum(1); tt=np.where((d0>=0)&(d1>=0),d0/np.maximum(d0+d1,1e-6),np.where(d0<0,np.where(s==0,np.maximum(d0/ln[s],-6.),0.),np.where(s==last,np.minimum(1-d1/ln[s],3.),1.))); tc=np.clip(tt,0,1)
            n_=N[s]*(1-tc)[:,None]+N[s+1]*tc[:,None]; b_=B[s]*(1-tc)[:,None]+B[s+1]*tc[:,None]; e=q-A[s]-tt[:,None]*D[s]; th=np.arctan2((e*b_).sum(1),(e*n_).sum(1))/(2*np.pi); uv[m_,0]=th; uv[m_,1]=(al[c][s]+tt*ln[s]); arc[m_]=uv[m_,1]
        u=uv[:,0].reshape(-1,3); mx=u.max(1,keepdims=True); u=np.where(mx-u>.5,u+1,u); uv[:,0]=u.ravel()*np.array(rep)[cl_]; uv[:,1]=-uv[:,1]/metres
        key=np.concatenate([np.repeat(np.arange(0),0)[:,None]*0,]) if False else None
        ids=f.ravel(); q=np.round(np.stack([ids,cl_,uv[:,0]*4096],1)).astype(np.int64); _,first,inv=np.unique(q,axis=0,return_index=True,return_inverse=True); out.append(dict(pos=v[ids[first]],nrm=nr[ids[first]],uv=uv[first],idx=inv.reshape(-1,3),label=cl_[first],arc=arc[first]))
    return out
def _signvol(V,F): a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; return float((a*np.cross(b,c)).sum())

# ------------------------------------------------------------------ foliage light transport
@njit(parallel=True,cache=True)
def _march(P,G,lo,h,dirs,w,k,maxd):
    n=len(P); out=np.zeros(n); nx,ny,nz=G.shape; st=h*.9
    for i in prange(n):
        a=0.; ws=0.
        for j in range(len(dirs)):
            t=st*.8; od=0.
            while t<maxd:
                x=(P[i,0]+dirs[j,0]*t-lo[0])/h; y=(P[i,1]+dirs[j,1]*t-lo[1])/h; z=(P[i,2]+dirs[j,2]*t-lo[2])/h; ix,iy,iz=int(math.floor(x)),int(math.floor(y)),int(math.floor(z))
                if ix<0 or iy<0 or iz<0 or ix>=nx-1 or iy>=ny-1 or iz>=nz-1: break
                fx,fy,fz=x-ix,y-iy,z-iz
                od+=st*((G[ix,iy,iz]*(1-fx)+G[ix+1,iy,iz]*fx)*(1-fy)*(1-fz)+(G[ix,iy+1,iz]*(1-fx)+G[ix+1,iy+1,iz]*fx)*fy*(1-fz)+(G[ix,iy,iz+1]*(1-fx)+G[ix+1,iy,iz+1]*fx)*(1-fy)*fz+(G[ix,iy+1,iz+1]*(1-fx)+G[ix+1,iy+1,iz+1]*fx)*fy*fz)
                t+=st
            a+=w[j]*math.exp(-k*od); ws+=w[j]
        out[i]=a/ws
    return out
class Density:
    """leaf-area density volume: ambient occlusion and soft crown normals"""
    def __init__(s,P,area,h=.25,pad=1.0):
        from scipy.ndimage import gaussian_filter
        P=np.asarray(P,float); s.h=h; s.lo=P.min(0)-pad; n=np.ceil((P.max(0)+pad-s.lo)/h).astype(int)+2; G=np.zeros(n); q=(P-s.lo)/h; i=np.floor(q).astype(int); f=q-i; area=np.broadcast_to(np.asarray(area,float),(len(P),))
        for a in(0,1):
            for b in(0,1):
                for c in(0,1): np.add.at(G,(i[:,0]+a,i[:,1]+b,i[:,2]+c),area*(f[:,0] if a else 1-f[:,0])*(f[:,1] if b else 1-f[:,1])*(f[:,2] if c else 1-f[:,2]))
        s.G=G/h**3; s.S=gaussian_filter(s.G,.7); s._g=gaussian_filter
    def ao(s,P,k=.5,maxd=6.,ndir=48,sky=.5,ground=0.0):
        from gpu import sphere_dirs
        d=sphere_dirs(ndir); w=np.clip((1-sky)+sky*d[:,1],.05,None); return _march(np.asarray(P,float),s.S,s.lo,s.h,d,w,k,maxd)
    def normals(s,P,sigma=.8):
        """- gradient of the blurred density: every bough shades like a soft volume"""
        B=s._g(s.G,sigma/s.h); g=np.gradient(B); q=(np.asarray(P,float)-s.lo)/s.h; from scipy.ndimage import map_coordinates
        return norm(-np.stack([map_coordinates(c,q.T,order=1,mode='nearest') for c in g],1)+1e-12)
class Mesh:
    """model-space mesh parts keyed by material name; packs to GMDL arrays"""
    def __init__(s): s.parts={}
    def add(s,mat,pos,nrm,uv,col,idx):
        pos=np.asarray(pos,np.float32).reshape(-1,3);
        if len(pos)==0: return
        s.parts.setdefault(mat,[]).append((pos,np.asarray(nrm,np.float32).reshape(-1,3),np.asarray(uv,np.float32).reshape(-1,2),np.clip(np.asarray(col,np.float32).reshape(-1,4),0,1),np.asarray(idx,np.int64).reshape(-1,3)))
    def merged(s):
        o={}
        for m,ps in s.parts.items():
            k=0; I=[]
            for p in ps: I.append(p[4]+k); k+=len(p[0])
            o[m]=tuple(np.concatenate([p[i] for p in ps]) for i in range(4))+(np.concatenate(I),)
        return o
    def tris(s): return sum(len(p[4]) for ps in s.parts.values() for p in ps)
    def bounds(s): P=np.concatenate([p[0] for ps in s.parts.values() for p in ps]); return P.min(0),P.max(0)
    def tube(s,mat,P,r,sides,metres=1.,wind=0.,phase=0.,ao=1.,rep=None,flat=False,uoff=0.):
        """bark tube; wind/ao scalars or per-node arrays"""
        P=np.asarray(P,float); n=len(P); r=np.broadcast_to(np.asarray(r,float),(n,)); T,N,B=frames(P); a=np.linspace(0,2*np.pi,sides+1); c,q=np.cos(a),np.sin(a); nr=c[None,:,None]*N[:,None]+q[None,:,None]*B[:,None]; Q=P[:,None]+r[:,None,None]*nr
        dr=np.gradient(r,np.concatenate([[0],np.cumsum(np.maximum(np.linalg.norm(np.diff(P,axis=0),axis=1),1e-6))])) if n>1 else np.zeros(n); nn=norm(nr-dr[:,None,None]*T[:,None]); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); rep=rep or max(1,int(round(2*np.pi*float(np.median(r))/metres)))
        U,V=np.meshgrid(np.linspace(0,rep,sides+1)+uoff,-L/metres+uoff); f=lambda x:np.broadcast_to(np.broadcast_to(np.asarray(x,float),(n,))[:,None],(n,sides+1)); s.add(mat,Q,nn,np.stack([U,V],-1),np.stack([f(wind),f(phase),np.zeros((n,sides+1)),f(ao)],-1),grid_idx(1,sides,n-1))
def comps(I,nv):
    """connected components of an index list -> label per triangle"""
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
    g=sp.coo_matrix((np.ones(len(I)*2,np.int8),(np.r_[I[:,0],I[:,1]],np.r_[I[:,1],I[:,2]])),shape=(nv,nv)); _,l=connected_components(g,directed=False); _,l=np.unique(l[I[:,0]],return_inverse=True); return l
