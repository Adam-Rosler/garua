"""vk.mesh - small geometry kernel for scripted hard-surface vehicles (numpy + numba).
Frame: X = left(+)/right(-), Y up, Z forward.  Triangles CCW = front.  UV origin top-left (glTF)."""
import numpy as np, math
from numba import njit
import mapbox_earcut as earcut
import shapely, shapely.geometry as sg

def A(*x): return np.asarray(x if len(x)>1 else x[0],float)
def unit(v): v=np.asarray(v,float); return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)

@njit(cache=True)
def _corner_normals(nf,FN,FA,CA,start,items,cosT):
    out=np.zeros((nf*3,3))
    for v in range(len(start)-1):
        s,e=start[v],start[v+1]
        for a in range(s,e):
            ca=items[a]; fa=ca//3; x=y=z=0.0
            for b in range(s,e):
                cb=items[b]; fb=cb//3
                if FN[fa,0]*FN[fb,0]+FN[fa,1]*FN[fb,1]+FN[fa,2]*FN[fb,2]>=cosT:
                    w=FA[fb]*CA[cb]; x+=w*FN[fb,0]; y+=w*FN[fb,1]; z+=w*FN[fb,2]
            l=math.sqrt(x*x+y*y+z*z)
            if l<1e-20: x,y,z=FN[fa,0],FN[fa,1],FN[fa,2]; l=1.0
            out[ca,0]=x/l; out[ca,1]=y/l; out[ca,2]=z/l
    return out

def _uniq_rows(K):
    K=np.ascontiguousarray(K); v=K.view(np.dtype((np.void,K.dtype.itemsize*K.shape[1]))).ravel()
    _,i,inv=np.unique(v,return_index=True,return_inverse=True); return i,inv.ravel()

class Mesh:
    __slots__=('V','F','N','UV')
    def __init__(s,V=None,F=None,N=None,UV=None):
        s.V=np.zeros((0,3)) if V is None else np.asarray(V,float).reshape(-1,3)
        s.F=np.zeros((0,3),np.int64) if F is None else np.asarray(F,np.int64).reshape(-1,3)
        s.N=None if N is None else np.asarray(N,float).reshape(-1,3)
        s.UV=np.zeros((len(s.V),2)) if UV is None else np.asarray(UV,float).reshape(-1,2)
    def copy(s): return Mesh(s.V.copy(),s.F.copy(),None if s.N is None else s.N.copy(),s.UV.copy())
    def norm(s):
        if s.N is None: return s.smooth(35)
        return s
    @property
    def tris(s): return len(s.F)
    def bounds(s): return s.V.min(0),s.V.max(0)
    # ---- transforms
    def xf(s,M):
        M=np.asarray(M,float); m=s.copy(); R=M[:3,:3]; m.V=s.V@R.T+M[:3,3]
        if m.N is not None: m.N=unit(s.N@np.linalg.inv(R))
        if np.linalg.det(R)<0: m.F=m.F[:,[0,2,1]]
        return m
    def tr(s,x=0,y=0,z=0): m=s.copy(); m.V=m.V+np.array([x,y,z],float); return m
    def rot(s,axis,deg,pivot=(0,0,0)): return s.xf(rotm(axis,deg,pivot))
    def scale(s,x,y=None,z=None):
        y=x if y is None else y; z=x if z is None else z
        return s.xf(np.diag([x,y,z,1.0]))
    def mirror(s,axis=0): d=np.ones(4); d[axis]=-1; return s.xf(np.diag(d))
    def flip(s): return Mesh(s.V.copy(),s.F[:,[0,2,1]],None if s.N is None else -s.N,s.UV.copy())
    def __add__(s,o): return merge([s,o])
    def both(s): return merge([s,s.mirror()])
    # ---- normals / topology
    def smooth(s,angle=35,uv=True):
        """weld by position, area*angle weighted normals split at dihedral > angle"""
        if not len(s.F): return s
        K=np.round(s.V*2e5).astype(np.int64); i0,inv=_uniq_rows(K); F=inv[s.F]
        ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0]); F=F[ok]; Fo=s.F[ok]; P=s.V[i0]
        T=P[F]; cr=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); l=np.linalg.norm(cr,axis=1); g=l>1e-16; F,Fo,T,cr,l=F[g],Fo[g],T[g],cr[g],l[g]
        FN=cr/l[:,None]; CA=np.zeros((len(F),3))
        for k in range(3):
            a=unit(T[:,(k+1)%3]-T[:,k]); b=unit(T[:,(k+2)%3]-T[:,k]); CA[:,k]=np.arccos(np.clip((a*b).sum(1),-1,1))
        c=F.ravel(); o=np.argsort(c,kind='stable'); st=np.searchsorted(c[o],np.arange(len(P)+1))
        cn=_corner_normals(len(F),FN,l*0.5,CA.ravel(),st,o,math.cos(math.radians(angle)))
        uvc=s.UV[Fo.ravel()]
        key=np.concatenate([c[:,None],np.round(cn*2000).astype(np.int64),np.round(uvc*1e5).astype(np.int64)],1)
        i,inv=_uniq_rows(key); return Mesh(P[c[i]],inv.reshape(-1,3),cn[i],uvc[i])
    def flat(s): return s.smooth(1)
    def weld(s):
        s=s.norm(); key=np.concatenate([np.round(s.V*1e5),np.round(s.N*500),np.round(s.UV*1e4)],1).astype(np.int64)
        i,inv=_uniq_rows(key); F=inv[s.F]; ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0]); return Mesh(s.V[i],F[ok],s.N[i],s.UV[i]).compact()
    def compact(s):
        u=np.unique(s.F); r=np.full(len(s.V),-1,np.int64); r[u]=np.arange(len(u)); return Mesh(s.V[u],r[s.F],None if s.N is None else s.N[u],s.UV[u])
    def select(s,fmask): return Mesh(s.V,s.F[fmask],s.N,s.UV).compact()
    def centroids(s): return s.V[s.F].mean(1)
    def fnormals(s): T=s.V[s.F]; return unit(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]))
    def area(s): T=s.V[s.F]; return np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1).sum()*.5
    # ---- uv
    def box_uv(s,scale=1.0,offset=(0,0)):
        """triplanar mapping in METRES (Vehicle.add divides by the texture's repeat length; the scale argument is kept for readability)"""
        s=s.norm(); fn=s.fnormals(); ax=np.argmax(np.abs(fn)+np.array([1e-4,2e-4,0]),1); c=s.F.ravel(); P=s.V[c]; a=np.repeat(ax,3); sg_=np.sign(np.repeat(fn[np.arange(len(fn)),ax],3)); uv=np.zeros((len(c),2))
        for k,(i,j) in enumerate([(2,1),(0,2),(0,1)]):
            m=a==k; uv[m,0]=P[m,i]*np.where(k==1,1,sg_[m]); uv[m,1]=-P[m,j]
        uv=uv+np.asarray(offset); key=np.concatenate([c[:,None],np.round(uv*1e5).astype(np.int64)],1); i,inv=_uniq_rows(key)
        return Mesh(s.V[c[i]],inv.reshape(-1,3),s.N[c[i]],uv[i])
    def plane_uv(s,o,ux,vy,w,h):
        """planar mapping: u=(p-o).ux/w, v=(p-o).vy/h"""
        m=s.copy(); d=m.V-np.asarray(o,float); m.UV=np.stack([d@np.asarray(ux,float)/w,d@np.asarray(vy,float)/h],1); return m
    def set_uv(s,u,v): m=s.copy(); m.UV=np.tile([u,v],(len(m.V),1)).astype(float); return m

def merge(ms):
    ms=[m.norm() for m in ms if m is not None and len(m.F)]
    if not ms: return Mesh(N=np.zeros((0,3)))
    o=0; F=[]
    for m in ms: F.append(m.F+o); o+=len(m.V)
    return Mesh(np.concatenate([m.V for m in ms]),np.concatenate(F),np.concatenate([m.N for m in ms]),np.concatenate([m.UV for m in ms]))

# ---------------------------------------------------------------- transforms
def rotm(axis,deg,pivot=(0,0,0)):
    if isinstance(axis,str): axis={'x':(1,0,0),'y':(0,1,0),'z':(0,0,1)}[axis]
    a=unit(np.asarray(axis,float)); t=math.radians(deg); c,s=math.cos(t),math.sin(t); x,y,z=a
    R=np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
    M=np.eye(4); M[:3,:3]=R; p=np.asarray(pivot,float); M[:3,3]=p-R@p; return M
def frame(o,z,up=(0,1,0)):
    """matrix placing local +Z along z, local +Y close to up, origin at o"""
    z=unit(z); x=np.cross(up,z)
    if np.linalg.norm(x)<1e-6: x=np.cross((1,0,0) if abs(z[0])<.9 else (0,0,1),z)
    x=unit(x); y=np.cross(z,x); M=np.eye(4); M[:3,0]=x; M[:3,1]=y; M[:3,2]=z; M[:3,3]=o; return M
def frame_xy(o,x,y): x=unit(x); z=unit(np.cross(x,y)); y=np.cross(z,x); M=np.eye(4); M[:3,0]=x; M[:3,1]=y; M[:3,2]=z; M[:3,3]=o; return M
SIDE_L=frame_xy((0,0,0),(0,0,1),(0,1,0))      # local (x,y) -> (z,y), extrude dir = z cross y = -x
def side_frame(x0,sgn):
    """2-D coords (z,y) drawn as seen; extrusion local +Z goes outward (sgn*X). returns matrix; for sgn>0 the polygon is mirrored-safe"""
    M=np.eye(4); M[:3,0]=(0,0,1); M[:3,1]=(0,1,0); M[:3,2]=(sgn,0,0); M[:3,3]=(x0,0,0); return M

# ---------------------------------------------------------------- 1-D helpers
def pchip(xs,ys):
    from scipy.interpolate import PchipInterpolator
    f=PchipInterpolator(np.asarray(xs,float),np.asarray(ys,float),axis=0,extrapolate=False); a,b=xs[0],xs[-1]
    return lambda x: f(np.clip(x,a,b))
def cspline(xs,ys):
    from scipy.interpolate import CubicSpline
    f=CubicSpline(np.asarray(xs,float),np.asarray(ys,float),axis=0,bc_type='natural'); a,b=xs[0],xs[-1]; return lambda x: f(np.clip(x,a,b))
def smoothstep(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
def smoother(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*t*(t*(6*t-15)+10)
def smax(a,b,k): h=np.clip(.5+.5*(a-b)/k,0,1); return b+(a-b)*h+k*h*(1-h)
def smin(a,b,k): return -smax(-a,-b,k)
def bump(x,c,w): t=np.clip(np.abs(np.asarray(x,float)-c)/w,0,1); return (1-t*t)**2*(1-t*t)

def fillet_path(pts,r,seg=6,closed=False):
    """polyline (n,d) with rounded corners. r scalar or list. pts may be 2-D or 3-D"""
    P=[np.asarray(p,float) for p in pts]; n=len(P); R=[r]*n if np.isscalar(r) else list(r); out=[]
    for i in range(n):
        if not closed and i in(0,n-1): out.append(P[i]); continue
        a,b,c=P[i-1],P[i],P[(i+1)%n]; u,v=a-b,c-b; lu,lv=np.linalg.norm(u),np.linalg.norm(v); u,v=u/max(lu,1e-12),v/max(lv,1e-12)
        ang=math.acos(np.clip(u@v,-1,1)); rr=R[i]
        if rr<=1e-7 or ang>math.pi-1e-3: out.append(b); continue
        t=rr/math.tan(ang/2); m=min(lu,lv)*.499
        if t>m: t=m; rr=t*math.tan(ang/2)
        bis=unit(u+v); ce=b+bis*(rr/math.sin(ang/2)); s0=b+u*t-ce; s1=b+v*t-ce; th=math.pi-ang; k=max(2,int(math.ceil(seg*th/(math.pi/2)))) if seg>1 else 1
        for j in range(k+1): q=j/k; out.append(ce+(math.sin((1-q)*th)*s0+math.sin(q*th)*s1)/math.sin(th))
    return np.array(out)
def spline_path(pts,n=32,closed=False):
    from scipy.interpolate import CubicSpline
    P=np.asarray(pts,float)
    if closed: P=np.vstack([P,P[:1]])
    d=np.r_[0,np.cumsum(np.sqrt(np.maximum(np.linalg.norm(np.diff(P,axis=0),axis=1),1e-9)))]
    cs=CubicSpline(d,P,axis=0,bc_type='periodic' if closed else 'natural'); t=np.linspace(0,d[-1],n+(1 if closed else 0)); q=cs(t); return q[:-1] if closed else q
def resample(P,n=None,step=None,closed=False):
    P=np.asarray(P,float); Q=np.vstack([P,P[:1]]) if closed else P; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]
    if n is None: n=max(2,int(round(d[-1]/step))+(0 if closed else 1))
    t=np.linspace(0,d[-1],n+(1 if closed else 0)); t=t[:-1] if closed else t; return np.stack([np.interp(t,d,Q[:,k]) for k in range(Q.shape[1])],1)

# ---------------------------------------------------------------- grids, sweeps, lathes
def grid(P,cu=False,cv=False,flip=False,smooth=None,N=None,uv=None):
    """P (nu,nv,3) -> mesh. cu/cv closed flags. smooth=angle -> split normals, else analytic central differences"""
    P=np.asarray(P,float); nu,nv=P.shape[:2]
    du=np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1); dv=np.linalg.norm(np.diff(P,axis=1),axis=2).mean(0)
    U=np.r_[0,np.cumsum(du)]; W=np.r_[0,np.cumsum(dv)]
    if cu: P=np.concatenate([P,P[:1]],0); U=np.r_[U,U[-1]+np.linalg.norm(P[-1]-P[-2],axis=1).mean()]; nu+=1
    if cv: P=np.concatenate([P,P[:,:1]],1); W=np.r_[W,W[-1]+np.linalg.norm(P[:,-1]-P[:,-2],axis=1).mean()]; nv+=1
    i=np.arange(nu-1)[:,None]*nv+np.arange(nv-1)[None]; a,b,c,d=i.ravel(),(i+nv).ravel(),(i+nv+1).ravel(),(i+1).ravel()
    F=np.concatenate([np.stack([a,b,c],1),np.stack([a,c,d],1)])
    UV=np.stack(np.meshgrid(U,W,indexing='ij'),-1).reshape(-1,2) if uv is None else np.asarray(uv,float).reshape(-1,2)
    comp=N is None
    if smooth is None and N is None:
        def dif(Q,ax,cl):
            g=np.gradient(Q,axis=ax)
            if cl:
                s=[slice(None)]*3; s0=list(s); s0[ax]=0; s1=list(s); s1[ax]=-1; a_=list(s); a_[ax]=1; b_=list(s); b_[ax]=-2; w=(Q[tuple(a_)]-Q[tuple(b_)])/2; g[tuple(s0)]=w; g[tuple(s1)]=w
            return g
        n=np.cross(dif(P,0,cu),dif(P,1,cv)); l=np.linalg.norm(n,axis=2,keepdims=True); bad=l[...,0]<1e-12
        n=n/np.maximum(l,1e-20)
        if bad.any():   # poles: borrow neighbour ring mean
            for r in (0,nu-1):
                if bad[r].mean()>.5: q=n[1 if r==0 else nu-2]; n[r]=unit(q.mean(0))
            for r in (0,nv-1):
                if bad[:,r].mean()>.5: q=n[:,1 if r==0 else nv-2]; n[:,r]=unit(q.mean(0))
        N=n.reshape(-1,3)
    elif N is not None:
        N=np.asarray(N,float)
        if cu: N=np.concatenate([N,N[:1]],0)
        if cv: N=np.concatenate([N,N[:,:1]],1)
        N=N.reshape(-1,3)
    m=Mesh(P.reshape(-1,3),F,N,UV)     # a given N is final; computed N follows the winding
    if flip:
        m.F=m.F[:,[0,2,1]]
        if comp and m.N is not None: m.N=-m.N
    if smooth is not None: m.N=None; m=m.smooth(smooth)
    else:   # drop degenerate triangles at poles
        T=m.V[m.F]; ar=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1); m.F=m.F[ar>1e-13]
    return m
def frames(path,up=None,closed=False):
    P=np.asarray(path,float); n=len(P); T=np.gradient(P,axis=0)
    if closed: T=np.roll(P,-1,0)-np.roll(P,1,0)
    T=unit(T); u=np.asarray(up if up is not None else (0,1,0),float)
    if abs(T[0]@unit(u))>.95: u=np.array([1.0,0,0]) if abs(T[0][0])<.9 else np.array([0,0,1.0])
    X=np.zeros((n,3)); x=unit(np.cross(u,T[0])); X[0]=x
    for i in range(1,n):   # double reflection
        v1=P[i]-P[i-1]; c1=v1@v1
        if c1<1e-18: X[i]=X[i-1]; continue
        rL=X[i-1]-(2/c1)*(v1@X[i-1])*v1; tL=T[i-1]-(2/c1)*(v1@T[i-1])*v1; v2=T[i]-tL; c2=v2@v2
        X[i]=rL if c2<1e-18 else rL-(2/c2)*(v2@rL)*v2
    if closed:
        e=X[-1]; v1=P[0]-P[-1]; c1=v1@v1; rL=e-(2/c1)*(v1@e)*v1; tL=T[-1]-(2/c1)*(v1@T[-1])*v1; v2=T[0]-tL; c2=v2@v2; e=rL if c2<1e-18 else rL-(2/c2)*(v2@rL)*v2
        Y0=np.cross(T[0],X[0]); tw=math.atan2(e@Y0,e@X[0]); a=-tw*np.arange(n)/n; Y=np.cross(T,X); X=X*np.cos(a)[:,None]+Y*np.sin(a)[:,None]
    return T,X,np.cross(T,X)
def sweep(path,prof,closed=False,prof_closed=True,up=None,scale=None,caps=True,smooth=40,twist=None,fixed_up=False):
    """sweep 2-D profile (x along frame X, y along frame Y) along path"""
    P=np.asarray(path,float); C=np.asarray(prof,float); n=len(P)
    if fixed_up:
        T=np.gradient(P,axis=0) if not closed else np.roll(P,-1,0)-np.roll(P,1,0); T=unit(T); X=unit(np.cross(np.asarray(up if up is not None else (0,1,0),float),T)); Y=np.cross(T,X)
    else: T,X,Y=frames(P,up,closed)
    s=np.ones(n) if scale is None else np.asarray(scale,float); s=np.stack([s,s],1) if s.ndim==1 else s
    px=C[None,:,0]*s[:,None,0]; py=C[None,:,1]*s[:,None,1]
    if twist is not None: a=np.radians(np.asarray(twist,float))[:,None]; px,py=px*np.cos(a)-py*np.sin(a),px*np.sin(a)+py*np.cos(a)
    G=P[:,None]+px[...,None]*X[:,None]+py[...,None]*Y[:,None]
    ar=0.5*np.sum(C[:,0]*np.roll(C[:,1],-1)-np.roll(C[:,0],-1)*C[:,1]) if prof_closed else 1
    m=grid(G,closed,prof_closed,flip=ar>0,smooth=smooth)
    if caps and not closed and prof_closed:
        idx=earcut_poly([C if ar>0 else C[::-1]])
        for k,(sgn) in ((0,-1),(n-1,1)):
            V=G[k] if ar>0 else G[k][::-1]; f=idx if sgn>0 else idx[:,[0,2,1]]
            m=merge([m,Mesh(V,f,np.tile(T[k]*sgn,(len(V),1)),C if ar>0 else C[::-1])])
    return m
def circ(r,n=12,ph=0.0): a=np.arange(n)/n*2*np.pi+ph; return np.stack([np.cos(a)*r,np.sin(a)*r],1)
def tube(path,r,n=10,closed=False,caps=True,round_caps=False,up=None):
    P=np.asarray(path,float); T,X,Y=frames(P,up,closed); a=np.arange(n)/n*2*np.pi; R=np.broadcast_to(np.asarray(r,float),(len(P),)).copy()
    D=np.cos(a)[None,:,None]*X[:,None]+np.sin(a)[None,:,None]*Y[:,None]; G=P[:,None]+R[:,None,None]*D; m=grid(G,closed,True,flip=True,N=D)
    out=[m]
    if caps and not closed:
        for k,s in ((0,-1),(-1,1)):
            if round_caps:
                st=[];
                for j in range(4): q=j/3*np.pi/2; st.append(P[k]+R[k]*(math.cos(q)*D[k]+math.sin(q)*s*T[k]))
                out.append(grid(np.array(st),False,True,flip=s>0,smooth=80))
            else:
                V=np.vstack([P[k][None],G[k]]); i=np.arange(n); f=np.stack([np.zeros(n,int),1+i,1+(i+1)%n],1); f=f if s>0 else f[:,[0,2,1]]
                out.append(Mesh(V,f,np.tile(T[k]*s,(n+1,1))))
    return merge(out)
def cyl(p0,p1,r,n=16,bevel=0.0,seg=1,caps=True,r1=None):
    """cylinder/cone between two points with bevelled rims"""
    p0,p1=np.asarray(p0,float),np.asarray(p1,float); h=np.linalg.norm(p1-p0); r1=r if r1 is None else r1
    if bevel>0:
        q=[(r-bevel+bevel*math.sin(t),bevel-bevel*math.cos(t)) for t in np.linspace(0,np.pi/2,seg+1)]+[(r1-bevel+bevel*math.cos(t),h-bevel+bevel*math.sin(t)) for t in np.linspace(0,np.pi/2,seg+1)]
    else: q=[(r,0),(r1,h)]
    if caps: q=[(0,0)]+q+[(0,h)]
    return lathe(q,n).xf(frame(p0,p1-p0))
def lathe(prof,n=32,axis='z',smooth=35,arc=360.0,uvr=None):
    """revolve (r,h) profile about axis. profile going +h with material inside -> outward normals"""
    C=np.asarray(prof,float); full=arc>=359.99; a=np.arange(n)/n*2*np.pi if full else np.radians(np.linspace(0,arc,n+1))
    G=np.stack([C[:,0][:,None]*np.cos(a)[None],C[:,0][:,None]*np.sin(a)[None],np.repeat(C[:,1][:,None],len(a),1)],-1)
    L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; ua=np.r_[a,2*np.pi] if full else a
    uv=np.stack(np.meshgrid(ua/(2*np.pi)*(uvr or 2*np.pi*max(C[:,0].max(),1e-6)),L,indexing='xy'),-1)   # (nprof, nang, 2) -> u around
    m=grid(G,False,full,flip=True,smooth=smooth,uv=uv)
    if axis=='x': m=m.xf(np.array([[0,0,1,0],[1,0,0,0],[0,1,0,0],[0,0,0,1.]]))
    elif axis=='y': m=m.xf(np.array([[0,1,0,0],[0,0,1,0],[1,0,0,0],[0,0,0,1.]]))
    return m

# ---------------------------------------------------------------- polygons / extrusion
def earcut_poly(rings):
    V=np.concatenate(rings).astype(np.float64); e=np.cumsum([len(r) for r in rings]).astype(np.uint32); return earcut.triangulate_float64(V,e).reshape(-1,3).astype(np.int64)
def _ring(r,ccw=True):
    r=np.asarray(r,float);
    if len(r)>1 and np.allclose(r[0],r[-1]): r=r[:-1]
    k=np.linalg.norm(r-np.roll(r,1,0),axis=1)>1e-7; r=r[k]; a=.5*np.sum(r[:,0]*np.roll(r[:,1],-1)-np.roll(r[:,0],-1)*r[:,1]); return r if (a>0)==ccw else r[::-1]
def _miter(r,d):
    """inward offset of a CCW ring by d (vertex-preserving)"""
    e=unit(np.roll(r,-1,0)-r); n=np.stack([-e[:,1],e[:,0]],1); n0=np.roll(n,1,0); b=n+n0; k=np.maximum((b*n).sum(1),.35); return r+b/k[:,None]*d, unit(-(n+n0))
def rings_of(poly):
    if isinstance(poly,sg.base.BaseGeometry):
        ps=[poly] if poly.geom_type=='Polygon' else list(poly.geoms); return [[_ring(p.exterior.coords)]+[_ring(h.coords,False) for h in p.interiors] for p in ps if not p.is_empty]
    return [[_ring(poly)]]
def extrude(poly,h,bevel=0.0,seg=1,smooth=32,back=True,back_bevel=False):
    """polygon (shapely or points, XY) -> solid z 0..h, bevel on the z=h face (and z=0 face if back_bevel)"""
    out=[]
    for rings in rings_of(poly):
        top=[];
        for r in rings:
            lev=[]   # list of (ring, z, nz, nr)
            bb=bevel if back_bevel else 0
            if bb>0:
                for j in range(seg+1): t=j/seg*np.pi/2; lev.append((_miter(r,bb*(1-math.sin(t)))[0],bb*(1-math.cos(t)),-math.cos(t),math.sin(t)))
            else: lev.append((r,0.0,0.0,1.0))
            if bevel>0:
                for j in range(seg+1): t=j/seg*np.pi/2; lev.append((_miter(r,bevel*(1-math.cos(t)))[0],h-bevel+bevel*math.sin(t),math.sin(t),math.cos(t)))
            else: lev.append((r,h,0.0,1.0))
            n=len(r); e=unit(np.roll(r,-1,0)-r); en=np.stack([e[:,1],-e[:,0]],1); pn=np.roll(en,1,0); c=(en*pn).sum(1); sm=c>math.cos(math.radians(smooth)); vn=unit(en+pn)
            # two normals per vertex: start-of-edge i, end-of-edge i-1
            nA=np.where(sm[:,None],vn,en); nB=np.where(sm[:,None],vn,pn); V=[];N=[];UV=[];L=np.r_[0,np.cumsum(np.linalg.norm(np.roll(r,-1,0)-r,axis=1))]
            for q,z,nz,nr in lev:
                a=np.concatenate([q,np.full((n,1),z)],1); V.append(np.concatenate([a,np.roll(a,-1,0)])); nn=np.concatenate([nA*nr,np.full((n,1),nz)],1); nm=np.concatenate([np.roll(nB,-1,0)*nr,np.full((n,1),nz)],1); N.append(np.concatenate([nn,nm])); UV.append(np.concatenate([np.stack([L[:-1],np.full(n,z)],1),np.stack([L[1:],np.full(n,z)],1)]))
            F=[]; i=np.arange(n)
            for k in range(len(lev)-1): o=k*2*n; p=o+2*n; F+= [np.stack([o+i,o+n+i,p+n+i],1),np.stack([o+i,p+n+i,p+i],1)]
            out.append(Mesh(np.concatenate(V),np.concatenate(F),unit(np.concatenate(N)),np.concatenate(UV))); top.append((lev[0][0],lev[-1][0]))
        for side,zv,s in ((1,h,1),(0,0.0,-1)):
            if s<0 and not back: continue
            rr=[t[side] for t in top]; f=earcut_poly(rr); W=np.concatenate(rr); T=W[f]; ar=(T[:,1,0]-T[:,0,0])*(T[:,2,1]-T[:,0,1])-(T[:,2,0]-T[:,0,0])*(T[:,1,1]-T[:,0,1]); f=np.where((ar>0)[:,None],f,f[:,[0,2,1]]); f=f if s>0 else f[:,[0,2,1]]
            out.append(Mesh(np.concatenate([W,np.full((len(W),1),zv)],1),f,np.tile([0,0,s],(len(W),1)),W))
    return merge(out)
def poly_mesh(poly,z=0.0,flip=False):
    out=[]
    for rr in rings_of(poly):
        f=earcut_poly(rr); W=np.concatenate(rr); T=W[f]; ar=(T[:,1,0]-T[:,0,0])*(T[:,2,1]-T[:,0,1])-(T[:,2,0]-T[:,0,0])*(T[:,1,1]-T[:,0,1]); f=np.where((ar>0)[:,None],f,f[:,[0,2,1]]); m=Mesh(np.concatenate([W,np.full((len(W),1),z)],1),f,np.tile([0,0,1.],(len(W),1)),W); out.append(m.flip() if flip else m)
    return merge(out)
def rpoly(pts,seg=6):
    """[(x,y,r)...] -> rounded polygon points"""
    return fillet_path([p[:2] for p in pts],[p[2] if len(p)>2 else 0 for p in pts],seg,closed=True)
def rect(x0,y0,x1,y1,r=0.0,seg=6): return rpoly([(x0,y0,r),(x1,y0,r),(x1,y1,r),(x0,y1,r)],seg)
def P2(pts): return sg.Polygon(np.asarray(pts)).buffer(0)
def rbox(sx,sy,sz,r=0.01,seg=1,c=(0,0,0)):
    """rounded box centred at c with exact normals; sizes are full extents"""
    h=np.array([sx,sy,sz],float)/2; r=min(r,h.min()*.999)
    if r<=1e-6: seg=0
    if seg==2 and max(sx,sy,sz)<.42: seg=1
    if seg==1: return _chbox(h,r).tr(*c)
    q=np.tan(np.linspace(0,np.pi/4,seg+1)) if seg>0 else np.array([0.0]); ms=[]
    # per face grid of params in [-1..1] with corner arcs
    for ax in range(3):
        i,j=(ax+1)%3,(ax+2)%3
        def line(e):
            if seg==0: return np.array([-e,e]),np.zeros(2)
            k=np.r_[-q[::-1],q]; b=np.r_[np.full(seg+1,-(e-r)),np.full(seg+1,e-r)]; return b,k
        bi,ki=line(h[i]); bj,kj=line(h[j]); n1,n2=len(bi),len(bj); BI,BJ=np.meshgrid(bi,bj,indexing='ij'); KI,KJ=np.meshgrid(ki,kj,indexing='ij')
        for s in (1,-1):
            D=np.zeros((n1,n2,3)); D[...,i]=KI; D[...,j]=KJ; D[...,ax]=s; D=unit(D); C=np.zeros((n1,n2,3)); C[...,i]=BI; C[...,j]=BJ; C[...,ax]=s*(h[ax]-(r if seg else 0))
            ms.append(grid(C+(r*D if seg else 0),flip=s<0,N=D))
    m=merge(ms)
    return m.tr(*c)
def _chbox(h,r):
    """44-triangle bevelled box: flat faces keep axis normals, the chamfers blend between them"""
    V=[];N=[];idx={}
    for sx in(-1,1):
        for sy in(-1,1):
            for sz in(-1,1):
                s=np.array([sx,sy,sz],float)
                for a in range(3): p=s*(h-r); p[a]=s[a]*h[a]; n=np.zeros(3); n[a]=s[a]; idx[(sx,sy,sz,a)]=len(V); V.append(p); N.append(n)
    F=[]; V=np.array(V); N=np.array(N)
    def add(f):
        f=np.array(f); a,b,c=V[f[0]],V[f[1]],V[f[2]]; q=np.cross(b-a,c-a); f=f if q@(N[f].sum(0))>0 else f[::-1]; F.append(f[[0,1,2]]); 
        if len(f)==4: F.append(f[[0,2,3]])
    for a in range(3):
        b,c=(a+1)%3,(a+2)%3
        for s in(-1,1):
            k=lambda u,v:(lambda t: idx[(t[0],t[1],t[2],a)])([{a:s,b:u,c:v}[i] for i in range(3)]); add([k(-1,-1),k(1,-1),k(1,1),k(-1,1)])
        for u in(-1,1):       # edges parallel to a, between faces b and c
            for v in(-1,1): g=lambda t,ax:(lambda q: idx[(q[0],q[1],q[2],ax)])([{a:t,b:u,c:v}[i] for i in range(3)]); add([g(-1,b),g(1,b),g(1,c),g(-1,c)])
    for sx in(-1,1):
        for sy in(-1,1):
            for sz in(-1,1): add([idx[(sx,sy,sz,a)] for a in range(3)])
    return Mesh(V,np.array(F),N)
def ellipsoid(rx,ry,rz,n=20,m=12,c=(0,0,0),e1=1.0,e2=1.0):
    u=np.linspace(-np.pi/2,np.pi/2,m+1); v=np.arange(n)/n*2*np.pi; f=lambda w,e: np.sign(w)*np.abs(w)**e
    X=f(np.cos(u),e1)[:,None]*f(np.cos(v),e2)[None]; Z=f(np.cos(u),e1)[:,None]*f(np.sin(v),e2)[None]; Y=np.repeat(f(np.sin(u),e1)[:,None],n,1)
    return grid(np.stack([X*rx,Y*ry,Z*rz],-1),False,True,smooth=None if e1==1 and e2==1 else 60,flip=False).tr(*c)
def torus(R,r,n=32,m=10,arc=360):
    a=np.radians(np.linspace(0,arc,n+1)); full=arc>=359.9; a=a[:-1] if full else a
    return tube(np.stack([np.cos(a)*R,np.sin(a)*R,0*a],1),r,m,closed=full,up=(0,0,1))
def mound(poly,h,r,seg=4): return extrude(poly,h,bevel=min(r,h),seg=seg)

# ---------------------------------------------------------------- lofts
def superring(w,hu,hl,nu,nl,m,dense=360,start=0.0):
    """superellipse ring resampled by arc length, CCW starting at +x. upper/lower half heights + exponents"""
    t=np.arange(dense)/dense*2*np.pi; c,s=np.cos(t),np.sin(t); n=np.where(s>=0,nu,nl); h=np.where(s>=0,hu,hl)
    x=w*np.sign(c)*np.abs(c)**(2/n); y=h*np.sign(s)*np.abs(s)**(2/n); return resample(np.stack([x,y],1),n=m,closed=True)
def loft(rings,closed_ring=True,closed_path=False,caps=(False,False),flip=False,smooth=None):
    G=np.asarray(rings,float); m=grid(G,closed_path,closed_ring,flip=flip,smooth=smooth); out=[m]
    for k,c in ((0,caps[0]),(-1,caps[1])):
        if not c: continue
        R=G[k]; ce=R.mean(0); nrm=np.zeros(3)
        for i in range(len(R)): nrm+=np.cross(R[i]-ce,R[(i+1)%len(R)]-ce)
        nrm=unit(nrm); other=G[1 if k==0 else -2].mean(0); s=np.sign((ce-other)@nrm) or 1; ax=np.argmax(np.abs(nrm)); ii=[i for i in range(3) if i!=ax]; ri=R[:,ii]; a=.5*np.sum(ri[:,0]*np.roll(ri[:,1],-1)-np.roll(ri[:,0],-1)*ri[:,1]); f=earcut_poly([ri]);
        T=R[f]; fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); f=np.where((fn@(nrm*s)>0)[:,None],f,f[:,[0,2,1]]); out.append(Mesh(R,f,np.tile(nrm*s,(len(R),1)),ri))
    return merge(out)
def sloft(t,keys,m=40,n=None,axis='z',interp='pchip',caps=(False,False),ts=None):
    """superellipse loft along axis. keys rows: (t,cx,cy,w,hu,hl,nu,nl)"""
    K=np.asarray(keys,float); f=(pchip if interp=='pchip' else cspline)(K[:,0],K[:,1:]); ts=np.linspace(K[0,0],K[-1,0],n) if ts is None else np.asarray(ts,float); rings=[]
    for z in ts:
        cx,cy,w,hu,hl,nu,nl=f(z); r=superring(max(w,1e-5),max(hu,1e-5),max(hl,1e-5),nu,nl,m); rings.append(np.stack([cx+r[:,0],cy+r[:,1],np.full(m,z)],1))
    M=loft(np.array(rings),caps=caps,flip=True)
    if axis=='x': M=M.xf(np.array([[0,0,1,0],[0,1,0,0],[-1,0,0,0],[0,0,0,1.]]))
    if axis=='y': M=M.xf(np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1.]]))
    return M
def thicken(m,t,rim_smooth=30):
    """open surface -> shell of thickness t inward (along -N) with rim"""
    m=m.norm(); inn=Mesh(m.V-m.N*t,m.F[:,[0,2,1]],-m.N,m.UV); return merge([m,inn,rim(m,t)])
def boundary_edges(m):
    K=np.round(m.V*1e5).astype(np.int64); i0,inv=_uniq_rows(K); F=inv[m.F]; E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); O=np.concatenate([m.F[:,[0,1]],m.F[:,[1,2]],m.F[:,[2,0]]])
    k=np.minimum(E[:,0],E[:,1])*(len(i0)+1)+np.maximum(E[:,0],E[:,1]); u,ix,ct=np.unique(k,return_index=True,return_counts=True); b=ix[ct==1]; b=b[E[b,0]!=E[b,1]]; return O[b],E[b],m.V[i0]
def rim(m,t,smooth=40,sel=None,dirn=None):
    """side walls from boundary edges going to V-N*t"""
    O,E,P=boundary_edges(m)
    if sel is not None: k=sel(m.V[O].mean(1)); O,E=O[k],E[k]
    if not len(O): return Mesh(N=np.zeros((0,3)))
    a,b=m.V[O[:,0]],m.V[O[:,1]]; d=-m.N if dirn is None else np.broadcast_to(np.asarray(dirn,float),m.N.shape); a2,b2=a+d[O[:,0]]*t,b+d[O[:,1]]*t
    n=len(O); V=np.concatenate([a,b,b2,a2]); i=np.arange(n); F=np.concatenate([np.stack([i,i+3*n,i+2*n],1),np.stack([i,i+2*n,i+n],1)]); return Mesh(V,F).smooth(smooth)

# ---------------------------------------------------------------- booleans
def to_manifold(m):
    import manifold3d as mf
    K=np.round(m.V*1e6).astype(np.int64); i,inv=_uniq_rows(K); F=inv[m.F]; ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])
    return mf.Manifold(mf.Mesh(vert_properties=m.V[i].astype(np.float32),tri_verts=F[ok].astype(np.uint32)))
def from_manifold(M,angle=30):
    q=M.to_mesh(); return Mesh(np.asarray(q.vert_properties)[:,:3],np.asarray(q.tri_verts)).smooth(angle)
def boolean(a,b,op='-',angle=30):
    x=to_manifold(a);
    for q in (b if isinstance(b,(list,tuple)) else [b]):
        y=to_manifold(q); x=x-y if op=='-' else x+y if op=='+' else x^y
    return from_manifold(x,angle)

# ---------------------------------------------------------------- simplification
def simplify(m,ratio=0.0,pos_tol=0.0004,ang_tol=0.6,uv_tol=None,lock_border=False,min_tris=0,prune=False,target=None,lock=None):
    """meshopt quadric simplification keeping original vertices. pos_tol metres, ang_tol degrees of interpolated normal error"""
    from .mopt import simp,LOCK,PRUNE
    m=m.norm()
    if len(m.F)<8: return m
    ext=float((m.V.max(0)-m.V.min(0)).max()) or 1.0; w=(pos_tol/ext)/math.radians(ang_tol); at=m.N; ws=[w]*3
    if uv_tol: at=np.concatenate([at,m.UV],1); ws=ws+[pos_tol/ext/uv_tol]*2
    tgt=target if target else max(min_tris,int(len(m.F)*ratio)); F,_=simp(m.F,m.V,at,ws,tgt,pos_tol/ext,(LOCK if lock_border else 0)|(PRUNE if prune else 0),lock)
    return Mesh(m.V,F,m.N,m.UV).compact()
def _embree(m):
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc=rs.EmbreeScene(); TriangleMesh(sc,m.V[m.F].astype(np.float32)); return sc
def interp_normal(m,P,N,eps=.03):
    """normal interpolated on mesh m at the points P (projected along +-N); returns (normals, hit mask)"""
    sc=_embree(m); r=sc.run((P+N*eps).astype(np.float32),(-N).astype(np.float32),output=True); t=np.asarray(r['primID']); ok=t>=0; u,v=np.asarray(r['u'])[ok],np.asarray(r['v'])[ok]; f=m.F[t[ok]]; q=np.zeros_like(P); q[ok]=unit(m.N[f[:,0]]*(1-u-v)[:,None]+m.N[f[:,1]]*u[:,None]+m.N[f[:,2]]*v[:,None]); return q,ok
def simplify2(m,pos=.0004,ang=.6,maxang=1.2,iters=4):
    """simplify, then lock original vertices whose reproduced normal is off by > maxang and retry (guarantees clean reflections)"""
    m=m.norm(); lock=np.zeros(len(m.V),np.uint8); out=simplify(m,0,pos,ang)
    if maxang<=0 or len(m.F)<200: return out
    from scipy.spatial import cKDTree
    for _ in range(iters):
        q,ok=interp_normal(out,m.V,m.N); e=np.degrees(np.arccos(np.clip((q*m.N).sum(1),-1,1))); bad=ok&(e>maxang)
        if bad.sum()<max(2,len(m.V)*2e-5): break
        lock[bad]=1; out=simplify(m,0,pos,ang,lock=lock)
    return out
def loops(m):
    """ordered boundary loops (closed) of an open mesh as arrays of vertex indices into m"""
    O,E,P=boundary_edges(m); nxt={}; 
    for (a,b),(oa,ob) in zip(E,O): nxt.setdefault(int(a),[]).append((int(b),int(oa)))
    out=[]
    while nxt:
        s=next(iter(nxt)); cur=s; L=[]
        while cur in nxt:
            b,oa=nxt[cur].pop(); 
            if not nxt[cur]: del nxt[cur]
            L.append(oa); cur=b
            if cur==s: break
        if len(L)>2: out.append(np.array(L))
    return sorted(out,key=lambda l:-len(l))
def rbox_div(sx,sy,sz,r=.01,seg=2,div=(1,1,1),c=(0,0,0)):
    """rounded box with subdivided flats (for deformation)"""
    h=np.array([sx,sy,sz],float)/2; r=min(r,h.min()*.98); q=np.tan(np.linspace(0,np.pi/4,seg+1)); ms=[]
    for ax in range(3):
        i,j=(ax+1)%3,(ax+2)%3
        def line(e,n): return np.r_[np.full(seg,-(e-r)),np.linspace(-(e-r),e-r,n+1),np.full(seg,e-r)],np.r_[-q[:0:-1],np.zeros(n+1),q[1:]]
        bi,ki=line(h[i],div[i]); bj,kj=line(h[j],div[j]); BI,BJ=np.meshgrid(bi,bj,indexing='ij'); KI,KJ=np.meshgrid(ki,kj,indexing='ij'); n1,n2=BI.shape
        for s in (1,-1):
            D=np.zeros((n1,n2,3)); D[...,i]=KI; D[...,j]=KJ; D[...,ax]=s; D=unit(D); C=np.zeros((n1,n2,3)); C[...,i]=BI; C[...,j]=BJ; C[...,ax]=s*(h[ax]-r); ms.append(grid(C+r*D,flip=s<0,N=D))
    return merge(ms).tr(*c)
def deform(m,f,smooth=60):
    """V->f(V,N) then recomputed smooth normals (uv kept)"""
    m=m.norm(); V=f(m.V.copy(),m.N); K=Mesh(V,m.F,None,m.UV); 
    # recompute normals across uv seams, keep uv
    q=Mesh(V,m.F).smooth(smooth); 
    from scipy.spatial import cKDTree
    t=cKDTree(np.concatenate([q.V*50,q.N],1)); fn=np.zeros((len(V),3)); T=V[m.F]; cr=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
    for k in range(3): np.add.at(fn,m.F[:,k],cr)
    _,i=t.query(np.concatenate([V*50,unit(fn)],1)); K.N=q.N[i]; return K
def pad(w,h,t,r=.03,seg=3,nx=10,ny=12,crown=.015,bolster=0.0,bw=.09,ch=(),chd=.008,chw=.012,vch=(),taper=0.0,back=False,q=.0018):
    """upholstered cushion facing +Z, base plane z=0, thickness t; crown bulge, side bolsters, stitched channels at y in ch / x in vch"""
    m=rbox_div(w,h,t,r,seg,(nx,ny,1),(0,0,t/2))
    def f(V,N):
        x,y,z=V.T; u,v=2*x/w,2*y/h; k=np.clip((z-t*.35)/(t*.65),0,1); d=crown*(1-np.clip(u,-1,1)**2)*(1-np.clip(v,-1,1)**4)
        if bolster: b=np.exp(-((np.abs(x)-(w/2-bw*.5))/(bw*.42))**2); d=d+bolster*b*(1-np.clip(np.abs(v),0,1)**6)
        for c in ch: d=d-chd*np.exp(-((y-c)/chw)**2)*(np.abs(u)<(1-2*bw/w if bolster else .97))
        for c in vch: d=d-chd*np.exp(-((x-c)/chw)**2)*(1-np.clip(np.abs(v),0,1)**8)
        V[:,2]=z+d*k; V[:,0]=x*(1-taper*(v+1)/2); return V
    m=deform(m,f,70)
    if not back: m=m.select(m.V[m.F].mean(1)[:,2]>t*.02)
    return simplify(m,0,q,q*4500) if q else m
def rimmed(m,depth=.02,r=.004,seg=2,only=None,parts=False):
    """open sheet -> add a filleted rim along its whole boundary going to -N by depth. only(P midpoints)->mask limits it"""
    m=m.norm(); O,E,P=boundary_edges(m)
    if only is not None: k=only(m.V[O].mean(1)); O,E=O[k],E[k]
    if not len(O): return m
    a,b=m.V[O[:,0]],m.V[O[:,1]]; na=unit(m.N[O[:,0]]+m.N[O[:,1]]); e=unit(np.cross(unit(b-a),na)); L=np.linalg.norm(b-a,axis=1)[:,None]
    D=np.zeros((len(P),3)); W=np.zeros((len(P),3)); C=np.zeros(len(P)); 
    for k in(0,1): np.add.at(D,E[:,k],e); np.add.at(W,E[:,k],m.N[O[:,k]]); np.add.at(C,E[:,k],1)
    u=np.unique(E); rr=np.full(len(P),-1); rr[u]=np.arange(len(u)); l=np.linalg.norm(D[u],axis=1)/np.maximum(C[u],1); d=unit(D[u]); f=(1/np.clip(l,.5,1))[:,None]; n=unit(W[u]); p=P[u]; lv=[]
    for t in np.linspace(0,np.pi/2,seg+1): lv.append((p+d*r*f*math.sin(t)-n*r*(1-math.cos(t)),unit(n*math.cos(t)+d*math.sin(t))))
    if depth>r: lv.append((lv[-1][0]-n*(depth-r),d))
    k=len(u); A_,B_=rr[E[:,0]],rr[E[:,1]]; F=[]
    for j in range(len(lv)-1): o,q=j*k,(j+1)*k; F+= [np.stack([o+A_,q+A_,q+B_],1),np.stack([o+A_,q+B_,o+B_],1)]
    s=Mesh(np.concatenate([x[0] for x in lv]),np.concatenate(F),np.concatenate([x[1] for x in lv])); return [m,s] if parts else merge([m,s])
def loop_strip(m,w=.012,h=.006,li=0,offset=0.0,r=.003):
    """seal strip: sweeps a small rounded profile along boundary loop li of an open mesh, lying on its surface"""
    L=loops(m)[li]; P=m.V[L]; N=m.N[L]; P=P+N*offset; T=unit(np.roll(P,-1,0)-np.roll(P,1,0)); E=unit(np.cross(T,N)); pr=rect(-w/2,-h/2,w/2,h/2,r,2); G=P[:,None]+pr[None,:,0,None]*E[:,None]+pr[None,:,1,None]*N[:,None]; g=grid(G,True,True,smooth=45); c=np.repeat(np.concatenate([P,P[:1]]),1,0)
    s=(g.N*(g.V-np.asarray([P[i] for i in _near(P,g.V)]))).sum(); return g if s>0 else g.flip()
def _near(P,V):
    from scipy.spatial import cKDTree; return cKDTree(P).query(V)[1]
