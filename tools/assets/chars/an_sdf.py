"""Small numba signed-distance sculpting kit for the modelled animals (cats, birds): elliptical tubes, ellipsoids, smooth union / subtraction, marching cubes, part based skin weights."""
import os; os.environ.setdefault('NUMBA_NUM_THREADS','6')
import numpy as np, numba as nb
@nb.njit(parallel=True,fastmath=True,cache=True)
def _tube(P,C,A,B,S,U,out):
    n=len(P); m=len(C)-1
    for i in nb.prange(n):
        x,y,z=P[i]; best=1e9
        for j in range(m):
            dx=C[j+1,0]-C[j,0]; dy=C[j+1,1]-C[j,1]; dz=C[j+1,2]-C[j,2]; l2=dx*dx+dy*dy+dz*dz+1e-12; t=((x-C[j,0])*dx+(y-C[j,1])*dy+(z-C[j,2])*dz)/l2; t=0. if t<0 else 1. if t>1 else t
            ex=x-C[j,0]-t*dx; ey=y-C[j,1]-t*dy; ez=z-C[j,2]-t*dz; a=A[j]+(A[j+1]-A[j])*t; b=B[j]+(B[j+1]-B[j])*t; s=ex*S[j,0]+ey*S[j,1]+ez*S[j,2]; u=ex*U[j,0]+ey*U[j,1]+ez*U[j,2]; L2=ex*ex+ey*ey+ez*ez; w2=max(L2-s*s-u*u,0.); mn=min(a,b); q=np.sqrt(s*s/(a*a)+u*u/(b*b)+w2/(mn*mn)); L=np.sqrt(L2); d=L*(1-1/q) if q>1e-4 else -mn
            if q<.35: d=min(d,-(1-q)*mn)
            if d<best: best=d
        out[i]=best
@nb.njit(parallel=True,fastmath=True,cache=True)
def _ell(P,c,R,r,out):
    for i in nb.prange(len(P)):
        x=P[i,0]-c[0]; y=P[i,1]-c[1]; z=P[i,2]-c[2]; a=(R[0,0]*x+R[1,0]*y+R[2,0]*z)/r[0]; b=(R[0,1]*x+R[1,1]*y+R[2,1]*z)/r[1]; d=(R[0,2]*x+R[1,2]*y+R[2,2]*z)/r[2]; q=np.sqrt(a*a+b*b+d*d); L=np.sqrt(x*x+y*y+z*z); out[i]=L*(1-1/q) if q>.35 else -(1-q)*min(r[0],r[1],r[2])
def rot(pitch=0,yaw=0,roll=0):
    from an_rig import qeul,qrot; q=qeul(float(pitch),float(yaw),float(roll)); return np.stack([qrot(q,e) for e in np.eye(3)],1)
def spline(pts,n):
    from scipy.interpolate import PchipInterpolator; p=np.asarray(pts,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p[:,:3],axis=0),axis=1))]; return PchipInterpolator(d,p,axis=0)(np.linspace(0,d[-1],n))
class Tube:
    """pts rows (x,y,z,a,b): a = half width along the side axis, b = half height"""
    def __init__(s,pts,side=(1,0,0),n=28,k=.010):
        q=spline(pts,n); s.C=q[:,:3].copy(); s.A=np.maximum(q[:,3],2e-4); s.B=np.maximum(q[:,4],2e-4); d=np.gradient(s.C,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True); sd=np.tile(np.asarray(side,float),(n,1)); sd-=(sd*d).sum(1,keepdims=True)*d; sd/=np.linalg.norm(sd,axis=1,keepdims=True); s.S=sd; s.U=np.cross(d,sd); s.k=k; m=max(s.A.max(),s.B.max()); s.lo=s.C.min(0)-m; s.hi=s.C.max(0)+m
    def __call__(s,P): o=np.empty(len(P)); _tube(P,s.C,s.A,s.B,s.S,s.U,o); return o
class Ell:
    def __init__(s,c,r,R=None,k=.010): s.c=np.asarray(c,float); s.r=np.asarray(r,float); s.R=np.eye(3) if R is None else R; s.k=k; m=s.r.max(); s.lo=s.c-m; s.hi=s.c+m
    def __call__(s,P): o=np.empty(len(P)); _ell(P,s.c,s.R,s.r,o); return o
def smin(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k; return np.minimum(a,b)-h*h*k*.25
def union(P,prims,margin=.03):
    d=np.full(len(P),1e3)
    for q in prims:
        m=((P>q.lo-margin)&(P<q.hi+margin)).all(1)
        if not m.any(): continue
        v=q(P[m]); d[m]=smin(np.minimum(d[m],10.),v,q.k)
    return d
def sub(d,e,k=.002): return -smin(-d,e,k)
def mesh(field,lo,hi,h,sym=True,smooth=.7):
    """zero surface of field(P) on a grid of spacing h; sym: evaluate x>=0 only and mirror"""
    from skimage.measure import marching_cubes; from scipy.ndimage import gaussian_filter
    lo=np.asarray(lo,float); hi=np.asarray(hi,float)
    if sym: lo[0]=-2*h
    n=np.ceil((hi-lo)/h).astype(int)+1; ax=[lo[i]+h*np.arange(n[i]) for i in range(3)]; D=np.empty(n)
    for a in range(0,n[0],16): g=np.stack(np.meshgrid(ax[0][a:a+16],ax[1],ax[2],indexing='ij'),-1); D[a:a+16]=field(g.reshape(-1,3)).reshape(g.shape[:3])
    if sym: D=np.concatenate([D[:2:-1],D[2:]],0); lo[0]=-(n[0]-3)*h; 
    D=np.clip(D,-6*h,6*h)
    if smooth: D=gaussian_filter(D,smooth)
    v,f,_,_=marching_cubes(D,0.,spacing=(h,h,h)); v=v+lo; return v,f.astype(np.int64)
def largest(v,f,mintris=2000):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]]]); _,c=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(v),len(v))),directed=False); n=np.bincount(c[f[:,0]],minlength=c.max()+1); ok=n[c[f[:,0]]]>=mintris; f=f[ok]; u,i=np.unique(f,return_inverse=True); return v[u],i.reshape(-1,3)
def decimate(v,f,target,weight=None,err=.02):
    """meshoptimizer simplification on positions + normals; weight (n,) > 1 keeps more triangles"""
    import subprocess,json,tempfile; HERE=os.path.dirname(os.path.abspath(__file__)); N=vnorm(v,f); w=np.ones(len(v)) if weight is None else weight; d=tempfile.mkdtemp(dir=os.environ.get('GARUA_TMP')); fn=os.path.join(d,'m'); at=np.concatenate([N*w[:,None]],1).astype(np.float32)
    with open(fn,'wb') as h: h.write(v.astype(np.float32).tobytes()); h.write(at.tobytes()); h.write(f.astype(np.uint32).tobytes())
    r=subprocess.run(['node',os.path.join(HERE,'lods.mjs')],input=json.dumps(dict(jobs=[dict(file=fn,nv=len(v),na=3,ni=int(f.size),weights=[.02]*3,ratios=[target/len(f)],errs=[err],flags=[[]])])),capture_output=True,text=True,cwd=os.path.join(HERE,'../../..'))
    if r.returncode: raise RuntimeError(r.stderr[-500:])
    q=np.fromfile(fn+'.lod0',np.uint32).reshape(-1,3).astype(np.int64); import shutil; shutil.rmtree(d); u,i=np.unique(q,return_inverse=True); return v[u],i.reshape(-1,3)
def vnorm(v,f):
    n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); a=np.zeros_like(v); [np.add.at(a,f[:,k],n) for k in range(3)]; return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-12)
def project(v,field,it=4,h=4e-4):
    """pull vertices back onto the zero surface"""
    for _ in range(it):
        d=field(v); g=np.stack([(field(v+h*e)-field(v-h*e))/(2*h) for e in np.eye(3)],1); g2=np.maximum((g*g).sum(1),.05); v=v-np.clip(d/g2,-.003,.003)[:,None]*g
    return v
def unwrap(v,f,scale=None,res=1024,pad=6,cost=6.):
    """xatlas -> (vertex map, faces, uv 0..1)"""
    import xatlas; a=xatlas.Atlas(); p=v if scale is None else scale; a.add_mesh(p.astype(np.float32),f.astype(np.uint32),vnorm(p,f).astype(np.float32)); c=xatlas.ChartOptions(); c.max_cost=cost; c.normal_deviation_weight=1.2; c.roundness_weight=.01; c.straightness_weight=3.; c.max_iterations=3; o=xatlas.PackOptions(); o.resolution=res; o.padding=pad; o.bilinear=True; o.rotate_charts=True; a.generate(c,o); m,i,uv=a[0]; return m.astype(np.int64),i.astype(np.int64),uv.astype(float)
