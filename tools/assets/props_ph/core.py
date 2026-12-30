"""Geometry core of the props_ph pipeline: part selection, transforms, welding, LOD simplification (via simplify.mjs), analysis (supports, seats, colliders)."""
import os, sys, re, json, math, subprocess, tempfile, functools, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(HERE+'/../../..'); SRC=ROOT+'/assets_src/props_ph'; PH=SRC+'/ph'; WORK=SRC+'/_work'
sys.path[:0]=[HERE,ROOT+'/tools/common']
from gbin import write_gbin, read_gbin
from gltfio import load, Part
os.makedirs(WORK,exist_ok=True)
# ---------------------------------------------------------------- transforms
def T(x=0,y=0,z=0): m=np.eye(4); m[:3,3]=(x,y,z); return m
def S(x,y=None,z=None): m=np.eye(4); m[0,0]=x; m[1,1]=x if y is None else y; m[2,2]=x if z is None else z; return m
def R(ax,deg):
    a=math.radians(deg); c,s=math.cos(a),math.sin(a); m=np.eye(4); i,j={'x':(1,2),'y':(2,0),'z':(0,1)}[ax]; m[i,i]=c; m[j,j]=c; m[i,j]=-s; m[j,i]=s; return m
def xf(parts,M):
    """transformed copies"""
    out=[]; N=np.linalg.inv(M[:3,:3]); flip=np.linalg.det(M[:3,:3])<0
    for p in parts:
        q=p.copy(); q.pos=p.pos@M[:3,:3].T+M[:3,3]; q.nrm=p.nrm@N; q.nrm/=np.maximum(np.linalg.norm(q.nrm,axis=1,keepdims=True),1e-12)
        if flip: q.idx=q.idx[:,[0,2,1]]
        out.append(q)
    return out
def bbox(parts): return np.min([p.pos.min(0) for p in parts if len(p.pos)],0),np.max([p.pos.max(0) for p in parts if len(p.pos)],0)
# ---------------------------------------------------------------- sources
@functools.lru_cache(maxsize=6)
def scene(a):
    s=load(f'{PH}/{a}/{a}.gltf')
    for p in s.parts: p.mat=f'{a}/{s.mats[p.mat]["name"]}' if p.mat>=0 else f'{a}/none'
    return s
@functools.lru_cache(maxsize=64)
def srcmats(a): return {m['name']:m for m in load(f'{PH}/{a}/{a}.gltf',verts=False).mats}
def nodeorigin(a,node):
    for nm,pth,W,_ in scene(a).nodes:
        if nm==node or pth==node: return W[:3,3].copy()
def atom(a,sel=None,drop=None):
    """fresh copies of the parts whose node path matches sel (regex, '~' = asset id) and not drop"""
    f=lambda r: re.compile(r.replace('~',re.escape(a))) if r else None
    s,d=f(sel),f(drop); r=[p.copy() for p in scene(a).parts if (not s or s.search(p.path)) and not (d and d.search(p.path))]
    if not r: raise RuntimeError(f'{a}: nothing selected by {sel!r}/{drop!r}')
    return r
def cut(p,keep):
    """part with only the triangles where keep[t]"""
    q=p.copy(); q.idx=p.idx[keep]; u,inv=np.unique(q.idx,return_inverse=True); q.idx=inv.reshape(-1,3); q.pos,q.nrm,q.uv=q.pos[u],q.nrm[u],q.uv[u]; return q
def components(p):
    """connected components (by welded position) -> label per triangle"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    k=np.round(p.pos*2e5).astype(np.int64); _,w=np.unique(k,axis=0,return_inverse=True); w=w.ravel(); i=w[p.idx]; n=w.max()+1
    e=np.concatenate([i[:,[0,1]],i[:,[1,2]]]); _,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False); return l[i[:,0]]
# ---------------------------------------------------------------- mesh with groups
class Geo:
    """merged mesh.  groups[g]=(node,mat);  grp per vertex"""
    def __init__(s,pos,nrm,uv,idx,grp,groups): s.pos,s.nrm,s.uv,s.idx,s.grp,s.groups=pos,nrm,uv,idx,grp,groups
    @property
    def tris(s): return len(s.idx)
    def tmat(s): return s.grp[s.idx[:,0]]
    def bounds(s): return s.pos.min(0),s.pos.max(0)
def geo(parts,q=1e5):
    groups=[]; P,N,U,I,G=[],[],[],[],[]; o=0
    for p in parts:
        if not len(p.idx): continue
        k=(p.tag or 'root',p.mat); g=groups.index(k) if k in groups else (groups.append(k) or len(groups)-1)
        P.append(p.pos); N.append(p.nrm); U.append(p.uv); I.append(p.idx+o); G.append(np.full(len(p.pos),g,np.uint16)); o+=len(p.pos)
    P,N,U,I,G=map(np.concatenate,(P,N,U,I,G)); D=np.ptp(P,axis=0).max(); qq=max(q,2e4/max(D,1e-3)) if D<.3 else q
    key=np.concatenate([np.round(P*qq).astype(np.int64),np.round(N*50).astype(np.int64),np.round(U*16384*4).astype(np.int64),G[:,None].astype(np.int64)],1); key=np.ascontiguousarray(key.astype(np.int32)); v=key.view(np.dtype((np.void,key.shape[1]*4))).ravel(); _,u,inv=np.unique(v,return_index=True,return_inverse=True); inv=inv.ravel(); I=inv[I]; P,N,U,G=P[u],N[u],U[u],G[u]
    I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]; a=np.linalg.norm(np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]),axis=1); I=I[a>1e-14]
    return Geo(P,N,U,I,G,groups)
def mpu(g):
    """metres per uv unit (area weighted)"""
    a,b,c=(g.pos[g.idx[:,k]] for k in range(3)); A=np.linalg.norm(np.cross(b-a,c-a),axis=1).sum(); a,b,c=(g.uv[g.idx[:,k]] for k in range(3)); e,f=b-a,c-a; B=np.abs(e[:,0]*f[:,1]-e[:,1]*f[:,0]).sum(); return float(np.clip(math.sqrt(A/max(B,1e-9)),1e-3,100))
def simplify(g,levels):
    """levels: list of dict(target,err,...) -> list of (Geo, err)"""
    with tempfile.TemporaryDirectory(dir=WORK) as d:
        write_gbin(d+'/i.gbin',dict(levels=levels,mpu=mpu(g)),dict(pos=g.pos.astype(np.float32).ravel(),nrm=g.nrm.astype(np.float32).ravel(),uv=g.uv.astype(np.float32).ravel(),idx=g.idx.astype(np.uint32).ravel(),grp=g.grp.astype(np.uint16)))
        r=subprocess.run(['node','--max-old-space-size=8192',HERE+'/simplify.mjs',d+'/i.gbin',d+'/o.gbin'],capture_output=True,text=True,cwd=ROOT)
        if r.returncode: raise RuntimeError('simplify: '+r.stderr[-1500:])
        m,a=read_gbin(d+'/o.gbin'); out=[]
        for i,l in enumerate(m['levels']): f=lambda k,c: np.array(a[f'L{i}.{k}']).reshape(-1,c); out.append((Geo(f('pos',3).astype(np.float64),f('nrm',3).astype(np.float64),f('uv',2).astype(np.float64),f('idx',3).astype(np.int64),np.array(a[f'L{i}.grp']),g.groups),l['err']))
        return out
def clampn(g,deg=58,skip=()):
    """decimated meshes keep bevel normals on what became a flat face: corners that deviate more than deg from the face get the face normal (vertex is split)"""
    t=g.pos[g.idx]; f=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); f/=np.maximum(np.linalg.norm(f,axis=1,keepdims=True),1e-20); d=(g.nrm[g.idx]*f[:,None]).sum(2); b=(np.abs(d)<math.cos(math.radians(deg)))|(d<0)
    if len(skip): b[np.isin(g.tmat(),list(skip))]=False
    if not b.any(): return g
    c=np.argwhere(b); v=g.idx[c[:,0],c[:,1]]; I=g.idx.copy(); I[c[:,0],c[:,1]]=len(g.pos)+np.arange(len(c)); P,N,U,G=np.r_[g.pos,g.pos[v]],np.r_[g.nrm,f[c[:,0]]],np.r_[g.uv,g.uv[v]],np.r_[g.grp,g.grp[v]]
    k=np.concatenate([np.round(P*1e6).astype(np.int64),np.round(N*60).astype(np.int64),np.round(U*65536).astype(np.int64),G[:,None].astype(np.int64)],1); _,u,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); I=inv.ravel()[I]; q,i2=np.unique(I,return_inverse=True); u=u[q]; return Geo(P[u],N[u],U[u],i2.reshape(-1,3),G[u],g.groups)
_BW=np.array([[1/3,1/3,1/3],[.64,.18,.18],[.18,.64,.18],[.18,.18,.64],[.08,.46,.46],[.46,.08,.46],[.46,.46,.08],[.88,.06,.06],[.06,.88,.06],[.06,.06,.88]])
def cloud(src,n,seed=3):
    """points on a surface: position, interpolated normal, group (for renormal)"""
    t=tri(src); A=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1); r=np.random.default_rng(seed); q=np.r_[r.choice(len(t),n,p=A/A.sum()),np.arange(len(t))]; w=r.random((len(q),2)); f=w.sum(1)>1; w[f]=1-w[f]; w[n:]=1/3; w=np.c_[1-w.sum(1),w]
    N=(src.nrm[src.idx[q]]*w[...,None]).sum(1); return (t[q]*w[...,None]).sum(1),N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9),src.tmat()[q]
def renormal(g,C,weld=9.,skip=()):
    """normals of a decimated mesh fitted to the source: the three corner normals of a face are the least squares solution for the source normals found under it, so a flat face stays flat after its bevel is gone and
    the baked normal map sees the normals it was made for.  Corners at one place that agree within weld degrees share their normal, others split the vertex.  C = cloud(source)"""
    from scipy.spatial import cKDTree
    P,N,G=C; t=tri(g); fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); ar=np.linalg.norm(fn,axis=1); fn/=np.maximum(ar,1e-20)[:,None]; tm=g.tmat(); T=len(t); m=len(_BW); Q=np.zeros((T,m,3)); ok=np.zeros(T,bool); X=np.einsum('jc,tcd->tjd',_BW,t); unit=lambda a: a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
    for k in np.unique(tm):
        f=np.flatnonzero(tm==k); s=np.flatnonzero(G==k)
        if k in skip or len(s)<12: continue
        d,i=cKDTree(P[s]).query(X[f].reshape(-1,3),k=min(12,len(s))); n=N[s][i]; j=(d/max(float(np.median(d[:,0])),1e-7)*.5+3*(1-(n*np.repeat(fn[f],m,0)[:,None]).sum(2))).argmin(1); Q[f]=n[np.arange(len(j)),j].reshape(len(f),m,3); ok[f]=True
    lam=.03; I=np.linalg.inv(_BW.T@_BW+lam*np.eye(3)); c=unit(np.einsum('cj,tjd->tcd',I@_BW.T,Q)+np.einsum('cj,tjd->tcd',I*lam,np.repeat(Q.mean(1,keepdims=True),3,1))); b=(c*fn[:,None]).sum(2); k=b<.12; c[k]+=np.repeat(fn[:,None],3,1)[k]*(.12-b[k])[:,None]; c=unit(c); c[~ok]=g.nrm[g.idx[~ok]]
    pi=np.unique(np.round(g.pos*2e5).astype(np.int64),axis=0,return_inverse=True)[1].ravel(); cp=pi[g.idx].ravel(); cn=c.reshape(-1,3); cw=np.repeat(ar,3); o=np.argsort(cp,kind='stable'); st=np.flatnonzero(np.r_[True,np.diff(cp[o])>0,True]); cs=math.cos(math.radians(weld)); out=cn.copy()
    for a,e in zip(st[:-1],st[1:]):
        if e-a<2: continue
        q=o[a:e]; left=q[np.argsort(-cw[q])]
        while len(left): k=cn[left]@cn[left[0]]>cs; k[0]=True; z=left[k]; v=(cn[z]*cw[z][:,None]).sum(0); out[z]=v/max(np.linalg.norm(v),1e-9); left=left[~k]
    v=g.idx.ravel(); _,u,inv=np.unique(np.c_[v,np.round(out*400).astype(np.int64)],axis=0,return_index=True,return_inverse=True); return Geo(g.pos[v[u]],out[u],g.uv[v[u]],inv.ravel().reshape(-1,3),g.grp[v[u]],g.groups)
def transfer(g,g0,col0):
    """vertex colours of LOD0 -> another level (nearest vertex of the same group with a similar normal)"""
    from scipy.spatial import cKDTree
    D=np.ptp(g0.pos,axis=0).max(); out=np.full((len(g.pos),4),255,np.uint8); w=.12*D
    for k in np.unique(g.grp):
        a,b=np.where(g0.grp==k)[0],np.where(g.grp==k)[0]
        if not len(a): a=np.arange(len(g0.pos))
        out[b]=col0[a[cKDTree(np.c_[g0.pos[a],g0.nrm[a]*w]).query(np.c_[g.pos[b],g.nrm[b]*w])[1]]]
    return out
def geo2parts(g):
    out=[]; tm=g.tmat()
    for k,(node,mat) in enumerate(g.groups):
        t=g.idx[tm==k]
        if not len(t): continue
        u,inv=np.unique(t,return_inverse=True); out.append(Part(node,node,mat,g.pos[u].copy(),g.nrm[u].copy(),g.uv[u].copy(),inv.reshape(-1,3),node if node!='root' else None))
    return out
_LITE={}
def lite(a,sel=None,drop=None,tris=200,err=0,**kw):
    """decimated copy of a source selection used inside composites (memoised)"""
    k=(a,sel,drop,tris,str(sorted(kw.items())))
    if k not in _LITE:
        ps=atom(a,sel,drop);
        for p in ps: p.tag=None
        g=geo(ps); _LITE[k]=geo2parts(simplify(g,[{**dict(target=tris,err=err,wn=.35,perm=True,loose=True),**kw}])[0][0]) if g.tris>tris else ps
    return [p.copy() for p in _LITE[k]]
# ---------------------------------------------------------------- analysis
def tri(g): return g.pos[g.idx]
def sample(g,n,seed=1):
    t=tri(g); a=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2; r=np.random.default_rng(seed); k=r.choice(len(t),n,p=a/a.sum()); u,v=r.random(n),r.random(n); f=u+v>1; u[f],v[f]=1-u[f],1-v[f]; return t[k,0]+(t[k,1]-t[k,0])*u[:,None]+(t[k,2]-t[k,0])*v[:,None]
def deviation(src,lod,n=5000,k=5):
    """one-sided distance source->lod: (95th percentile, max) in metres.  exact point-triangle distance to the k nearest candidate triangles"""
    from scipy.spatial import cKDTree
    a=sample(src,n,1); t=tri(lod); A=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1); r=np.random.default_rng(2); m=min(300000,max(40000,lod.tris*20)); q=np.concatenate([r.choice(len(t),m,p=A/A.sum()),np.arange(len(t))]); w=r.random((len(q),2)); f=w.sum(1)>1; w[f]=1-w[f]; w[m:]=1/3; b=t[q,0]+(t[q,1]-t[q,0])*w[:,:1]+(t[q,2]-t[q,0])*w[:,1:]
    _,i=cKDTree(b).query(a,k=k); c=t[q[i]]; P=np.repeat(a[:,None],k,1); d=_ptri(P.reshape(-1,3),c.reshape(-1,3,3)).reshape(-1,k).min(1); return float(np.percentile(d,95)),float(d.max())
def _ptri(p,t):
    a,b,c=t[:,0],t[:,1],t[:,2]; dot=lambda x,y:(x*y).sum(1); n=np.cross(b-a,c-a); l=np.maximum(dot(n,n),1e-30); s=dot(p-a,n)/l; q=p-n*s[:,None]; ins=(dot(np.cross(b-a,q-a),n)>=0)&(dot(np.cross(c-b,q-b),n)>=0)&(dot(np.cross(a-c,q-c),n)>=0); best=np.full(len(p),np.inf); best[ins]=np.abs(s[ins])*np.sqrt(l[ins])
    for u,v in((a,b),(b,c),(c,a)): e=v-u; h=np.clip(dot(p-u,e)/np.maximum(dot(e,e),1e-30),0,1); best=np.minimum(best,np.linalg.norm(p-u-e*h[:,None],axis=1))
    return best
def supports(g,skip=()):
    """horizontal usable tops: [{y,x0,x1,z0,z1,area,clear}]"""
    t=tri(g); n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); A=np.linalg.norm(n,axis=1); ok=(n[:,1]>.985*A)&(A>0); tm=g.tmat(); bad=np.array([any(s in m[1] for s in skip) for m in g.groups],bool); ok&=~bad[tm]
    if not ok.any(): return []
    t=t[ok]; A=A[ok]/2; y=t[:,:,1].mean(1); o=np.argsort(y); y,A,t=y[o],A[o],t[o]; lo,hi=g.bounds(); foot=max((hi[0]-lo[0])*(hi[2]-lo[2]),1e-6); out=[]; i=0
    while i<len(y):
        j=i
        while j+1<len(y) and y[j+1]-y[i]<max(.006,.01*(hi[1]-lo[1])): j+=1
        a=A[i:j+1].sum()
        if a>max(.10*foot,.006) :
            c=t[i:j+1].reshape(-1,3); w=np.repeat(A[i:j+1],3); f=lambda v,q:(lambda k:v[k][np.searchsorted(np.cumsum(w[k]),q*w.sum())])(np.argsort(v)); x0,x1,z0,z1=c[:,0].min(),c[:,0].max(),c[:,2].min(),c[:,2].max(); fill=a/max((x1-x0)*(z1-z0),1e-9)
            if fill>.45: out.append(dict(y=float(np.average(y[i:j+1],weights=A[i:j+1])),x0=float(x0),x1=float(x1),z0=float(z0),z1=float(z1),area=float(a)))
        i=j+1
    cx=lambda s:((s['x0']+s['x1'])/2,(s['z0']+s['z1'])/2)
    # clearance: first downward/any geometry above the centre region
    tt=tri(g)
    for s in out:
        c=99.;
        for fx in(.3,.5,.7):
            for fz in(.35,.65):
                h=raydown(tt,s['x0']+(s['x1']-s['x0'])*fx,s['z0']+(s['z1']-s['z0'])*fz,s['y']+.01,up=True)
                if h is not None: c=min(c,h-s['y'])
        s['clear']=c
    return [s for s in out if s['clear']>.07 and s['y']>.02*(hi[1]-lo[1])]
def raydown(t,x,z,y,up=False):
    """height of the first surface hit from (x,y,z) downwards (or upwards)"""
    a,b,c=t[:,0],t[:,1],t[:,2]; d=(b[:,0]-a[:,0])*(c[:,2]-a[:,2])-(c[:,0]-a[:,0])*(b[:,2]-a[:,2]); ok=np.abs(d)>1e-14
    with np.errstate(all='ignore'):
      u=((x-a[:,0])*(c[:,2]-a[:,2])-(c[:,0]-a[:,0])*(z-a[:,2]))/d; v=((b[:,0]-a[:,0])*(z-a[:,2])-(x-a[:,0])*(b[:,2]-a[:,2]))/d
      k=ok&(u>=0)&(v>=0)&(u+v<=1); h=(a[:,1]+u*(b[:,1]-a[:,1])+v*(c[:,1]-a[:,1]))[k]; h=h[h>y] if up else h[h<y]; return None if not len(h) else float(h.min() if up else h.max())
def seats(g,n,y0=.25,y1=.62,z=None,inner=.8,pitch=None):
    """pelvis contact points on a seat (faces +Z): sampled surface height"""
    lo,hi=g.bounds(); t=tri(g); w=(hi[0]-lo[0])*inner; xs=[lo[0]+(hi[0]-lo[0])/2+(i-(n-1)/2)*(pitch or w/n) for i in range(n)]; out=[]
    for x in xs:
        best=None
        for zz in ([z] if z is not None else [(lo[2]+hi[2])/2+k*(hi[2]-lo[2]) for k in(0,.05,.1,-.05)]):
            h=[raydown(t,x+dx,zz+dz,y1) for dx in(-.06,0,.06) for dz in(-.05,.05)]; h=[v for v in h if v is not None and v>y0]
            if len(h)>=4: best=(float(np.median(h)),zz); break
        if best: out.append(dict(x=round(x,3),y=round(best[0],3),z=round(best[1],3),yaw=0))
    return out
# ---------------------------------------------------------------- colliders
r3=lambda v:[round(float(x),4) for x in v]
def _hull(pts,n):
    from scipy.spatial import ConvexHull
    try: p=pts[ConvexHull(pts).vertices]
    except Exception: return None
    if len(p)>n: # farthest point subset
        c=p.mean(0); k=[int(np.argmax(np.linalg.norm(p-c,axis=1)))]; d=np.linalg.norm(p-p[k[0]],axis=1)
        for a in(0,1,2):
            for f in(np.argmin,np.argmax): j=int(f(p[:,a])); k.append(j) if j not in k else None; d=np.minimum(d,np.linalg.norm(p-p[j],axis=1))
        while len(k)<n: j=int(np.argmax(d)); k.append(j); d=np.minimum(d,np.linalg.norm(p-p[j],axis=1))
        p=p[k]
    return p
def collider(g,kind='auto',maxparts=8,npts=20,seed=3):
    lo,hi=g.bounds(); c,h=(lo+hi)/2,(hi-lo)/2; D=np.linalg.norm(hi-lo)
    box=lambda a,b:dict(type='box',c=r3((a+b)/2),h=r3(np.maximum((b-a)/2,.004)))
    if kind=='box': return box(lo,hi)
    if kind=='cyl': return dict(type='cyl',c=r3(c),r=round(float((h[0]+h[2])/2),4),hh=round(float(h[1]),4),axis='y')
    if kind=='hull': return dict(type='hull',pts=[r3(p) for p in _hull(g.pos,npts)])
    if kind.startswith('cyl:'): ax='xyz'.index(kind[4]); o=[i for i in range(3) if i!=ax]; return dict(type='cyl',c=r3(c),r=round(float((h[o[0]]+h[o[1]])/2),4),hh=round(float(h[ax]),4),axis=kind[4])
    # occupancy grid (surface samples + solid fill from outside)
    N=26 if D>.35 else 16; cell=max((hi-lo).max()/N,1e-4); n=np.maximum(np.ceil((hi-lo)/cell).astype(int),1)+2; o=lo-cell; s=sample(g,min(160000,60*n[0]*n[1]+60*n[1]*n[2]+60*n[0]*n[2]),seed); occ=np.zeros(n,bool); i=np.clip(((s-o)/cell).astype(int),0,n-1); occ[i[:,0],i[:,1],i[:,2]]=True
    from scipy.ndimage import label; lab,_=label(~occ); fill=lab!=lab[0,0,0]; vol=fill.sum(); inner=fill[1:-1,1:-1,1:-1]
    if vol==0: return box(lo,hi)
    ext=np.prod(np.maximum(n-2,1));
    if kind=='auto':
        fp=fill.any(1); area=fp.sum()*cell*cell; W,DP=hi[0]-lo[0],hi[2]-lo[2]; round_=abs(W-DP)<.06*max(W,DP) and area<.87*W*DP and area>.66*W*DP
        if round_ and vol*cell**3>.62*math.pi*(W/2)*(DP/2)*(hi[1]-lo[1]): return collider(g,'cyl')
        if vol/ext>.80 or D<.12: return box(lo,hi)
        if D<.45: return collider(g,'hull',npts=14)
    # greedy boxes
    left=fill.copy(); parts=[]; r=np.random.default_rng(seed)
    def grow(p):
        a,b=p.copy(),p+1; go=True
        while go:
            go=False
            for ax in np.argsort(a-b): # try long axes first
                for sg in(1,-1):
                    q=(b[ax] if sg>0 else a[ax]-1)
                    if q<0 or q>=n[ax]: continue
                    sl=[slice(a[k],b[k]) for k in range(3)]; sl[ax]=slice(q,q+1); f=fill[tuple(sl)]
                    if f.mean()>=.84:
                        if sg>0: b[ax]+=1
                        else: a[ax]-=1
                        go=True
        return a,b
    while len(parts)<maxparts and left.sum()>.05*vol:
        w=np.argwhere(left); best=None
        for p in w[r.choice(len(w),min(36,len(w)),replace=False)]:
            a,b=grow(p); m=left[a[0]:b[0],a[1]:b[1],a[2]:b[2]].sum()
            if best is None or m>best[0]: best=(m,a,b)
        m,a,b=best
        if m<.012*vol: break
        left[a[0]:b[0],a[1]:b[1],a[2]:b[2]]=False; parts.append((np.maximum(o+a*cell,lo),np.minimum(o+b*cell,hi)))
    if not parts: return box(lo,hi)
    if len(parts)==1: return box(*parts[0])
    return dict(type='compound',parts=[box(a,b) for a,b in parts])
@functools.lru_cache(maxsize=24)
def srcimg(path,size=1024):
    a=cv2.imread(path,cv2.IMREAD_UNCHANGED); a=(a/257).astype(np.uint8) if a.dtype==np.uint16 else a; a=a[...,None].repeat(3,2) if a.ndim==2 else a[...,:3][...,::-1]; return cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA)
def albedo_tri(p,k='albedo',size=1024):
    """mean texture value (0..1 srgb) per triangle"""
    a,m=p.mat.split('/',1); path=srcmats(a)[m]['tex'][k]; im=srcimg(path,size).astype(np.float32)/255; uv=p.uv[p.idx]; r=0
    for w in((1/3,1/3,1/3),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6)): c=(uv*np.array(w)[None,:,None]).sum(1)%1; r=r+im[(c[:,1]*size).astype(int)%size,(c[:,0]*size).astype(int)%size]
    return r/4
def bycomp(p,f):
    """keep components where f(info) with info=dict(tris,lo,hi,rgb,area)"""
    l=components(p); al=albedo_tri(p); t=p.pos[p.idx]; A=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)/2; keep=np.zeros(len(p.idx),bool)
    for c in np.unique(l):
        k=l==c; v=p.pos[p.idx[k]].reshape(-1,3); w=A[k]; i=D_(tris=int(k.sum()),lo=v.min(0),hi=v.max(0),rgb=(al[k]*w[:,None]).sum(0)/max(w.sum(),1e-12),area=float(w.sum()))
        if f(i): keep|=k
    return cut(p,keep)
class D_(dict): __getattr__=dict.get
def samebox(r,q):
    """do the fitted levels q belong to the built geometry r? (guards against a catalog that was edited while lodfit.py was running)"""
    a,b=r['gs'][0][0],q['g0'][0]; lim=max(.02*float(np.linalg.norm(np.ptp(a,axis=0))),.004); return max(float(np.abs(a.min(0)-b.min(0)).max()),float(np.abs(a.max(0)-b.max(0)).max()))<=lim
