"""Numpy mesh kit for the landmarks.  Right-handed, Y up, metres.  Front faces CCW.  UVs are produced in METRES (u right, v DOWN) and divided by the material's
repeat size at export ('abs' materials keep 0..1 atlas uvs).
Plan coordinates are (x,z); a ring that is CCW on a north-up map (sites.ring) has its outside on the right hand when walking it.
Facade space (m.face(p0,p1,y)): local X = along the wall (left->right seen from outside), Y = up, Z = outwards.
Every primitive honours the context: transform stack (m.at / m.face), lod mask (m.lod), node, tint, and 'solid' (adds a simplified twin to the walk mesh)."""
import math, contextlib, numpy as np, shapely
import mapbox_earcut as _ec
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box as sbox
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
import os,sys
PROFILE=os.environ.get('LMPROF')
def _who():
    f=sys._getframe(2); out=[]
    while f and len(out)<2:
        if not f.f_code.co_filename.endswith('kit.py'): out.append(f'{f.f_code.co_name}:{f.f_lineno}')
        f=f.f_back
    return ' < '.join(out)
PI=math.pi; L0,L1,L2=1,2,4; ALL=7; NEAR=1; MID=3; FAR=6     # lod bit masks: NEAR lod0 only, MID lod0+1, FAR lod1+2
def T(x=0,y=0,z=0,yaw=0.,pitch=0.,roll=0.,s=1.):
    """4x4: yaw about Y (forward +Z -> (sin,0,cos)), pitch about X (+ = nose down for +Z), roll about Z"""
    c,k=math.cos(yaw),math.sin(yaw); R=np.array([[c,0,k],[0,1,0],[-k,0,c]])
    if pitch: a,b=math.cos(pitch),math.sin(pitch); R=R@np.array([[1,0,0],[0,a,-b],[0,b,a]])
    if roll: a,b=math.cos(roll),math.sin(roll); R=R@np.array([[a,-b,0],[b,a,0],[0,0,1]])
    M=np.eye(4); M[:3,:3]=R*np.asarray(s if np.ndim(s) else [s,s,s]); M[:3,3]=x,y,z; return M
def polys(P): return [] if P is None or P.is_empty else [P] if isinstance(P,Polygon) else [g for g in getattr(P,'geoms',[]) for g in polys(g)]
def _ear(P):
    P=orient(P,1.0); rings=[np.asarray(P.exterior.coords)[:-1,:2]]+[np.asarray(r.coords)[:-1,:2] for r in P.interiors]; V=np.concatenate(rings)
    I=np.asarray(_ec.triangulate_float64(V,np.cumsum([len(r) for r in rings]).astype(np.uint32))).reshape(-1,3).astype(np.int64)
    a,b,c=V[I[:,0]],V[I[:,1]],V[I[:,2]]; ar=(b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0]); f=ar<0; I[f]=I[f][:,[0,2,1]]; return V,I[np.abs(ar)>1e-10]
def tess(P,grid=None,org=(0,0)):
    """polygon(s) -> (V[n,2], I[m,3]) CCW in the 2-D plane; optional grid (g or (gx,gy)) subdivision"""
    Vs,Is,n=[],[],0
    for p in polys(P):
        if p.area<1e-8: continue
        if not grid: V,I=_ear(p); Vs.append(V); Is.append(I+n); n+=len(V); continue
        gx,gy=(grid,grid) if np.isscalar(grid) else grid; x0,y0,x1,y1=p.bounds; ox,oy=org
        if (x1-x0)<=gx*1.01 and (y1-y0)<=gy*1.01: V,I=_ear(p); Vs.append(V); Is.append(I+n); n+=len(V); continue
        i=np.arange(math.floor((x0-ox)/gx),math.ceil((x1-ox)/gx)); j=np.arange(math.floor((y0-oy)/gy),math.ceil((y1-oy)/gy)); X,Y=[a.ravel() for a in np.meshgrid(i*gx+ox,j*gy+oy)]
        C=shapely.box(X,Y,X+gx,Y+gy); shapely.prepare(p); full=shapely.contains(p,C); part=~full&shapely.intersects(p,C)
        if full.any():
            x,y=X[full],Y[full]; k=len(x); V=np.stack([np.stack([x,y],1),np.stack([x+gx,y],1),np.stack([x+gx,y+gy],1),np.stack([x,y+gy],1)],1).reshape(-1,2); b=np.arange(k)[:,None]*4; I=np.concatenate([b+[0,1,2],b+[0,2,3]]); Vs.append(V); Is.append(I+n); n+=len(V)
        for g in shapely.intersection(p,C[part]):
            for q in polys(g):
                if q.area<1e-7: continue
                V,I=_ear(q); Vs.append(V); Is.append(I+n); n+=len(V)
    if not Vs: return np.zeros((0,2)),np.zeros((0,3),int)
    return np.concatenate(Vs),np.concatenate(Is)
def arch_ring(x0,x1,y0,ys,rise=None,n=10):
    """opening outline: rect up to spring line ys + arc of given rise (None = semicircle); CCW"""
    w=(x1-x0)/2; cx=(x0+x1)/2; rise=w if rise is None else rise
    if rise<=1e-4: return [(x0,y0),(x1,y0),(x1,ys),(x0,ys)]
    if rise>w+1e-6:   # pointed / tall: ellipse
        a=np.linspace(0,PI,n+1); return [(x0,y0),(x1,y0)]+[(cx+w*math.cos(t),ys+rise*math.sin(t)) for t in a]
    R=(w*w+rise*rise)/(2*rise); cy=ys+rise-R; a0=math.asin(min(1,w/R)); a=np.linspace(a0,-a0,n+1); return [(x0,y0),(x1,y0)]+[(cx+R*math.sin(t),cy+R*math.cos(t)) for t in a]
def circle(cx,cy,r,n=24,a0=0,a1=2*PI): a=np.linspace(a0,a1,n,endpoint=abs(a1-a0)<2*PI-1e-6); return [(cx+r*math.cos(t),cy+r*math.sin(t)) for t in a]
def rrect(x0,y0,x1,y1,r,n=4):
    p=[]
    for cx,cy,a in((x1-r,y0+r,-PI/2),(x1-r,y1-r,0),(x0+r,y1-r,PI/2),(x0+r,y0+r,PI)): p+=[(cx+r*math.cos(a+t),cy+r*math.sin(a+t)) for t in np.linspace(0,PI/2,n+1)]
    return p
def smooth_path(pts,step=.5,closed=False):
    """Catmull-Rom resample of a 2-D/3-D polyline"""
    p=np.asarray(pts,float); n=len(p); out=[]
    for i in range(n if closed else n-1):
        a,b,c,d=(p[(i-1)%n],p[i],p[(i+1)%n],p[(i+2)%n]) if closed else (p[max(i-1,0)],p[i],p[i+1],p[min(i+2,n-1)]); k=max(1,int(np.linalg.norm(c-b)/step))
        t=(np.arange(k)/k)[:,None]; out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3))
    if not closed: out.append(p[-1:])
    return np.concatenate(out)
# value noise --------------------------------------------------------------------------------------------------------------------------------
_rs=np.random.RandomState(7); _perm=_rs.permutation(256); _perm=np.concatenate([_perm,_perm,_perm]); _val=_rs.rand(256)
def noise(p,scale=1.,seed=0,oct=1):
    """smooth value noise 0..1, p (n,2|3) metres, scale = feature size"""
    p=np.asarray(p,float);
    if p.shape[1]==2: p=np.concatenate([p,np.zeros((len(p),1))],1)
    r=0; amp=1.; tot=0
    for o in range(oct):
        q=p/scale*(2**o)+seed*17.13+o*5.7; i=np.floor(q).astype(int); f=q-i; f=f*f*(3-2*f); i&=255; v=0
        for dx in(0,1):
            for dy in(0,1):
                for dz in(0,1):
                    h=_val[_perm[_perm[_perm[(i[:,0]+dx)&255]+((i[:,1]+dy)&255)]+((i[:,2]+dz)&255)]]
                    v=v+h*(f[:,0] if dx else 1-f[:,0])*(f[:,1] if dy else 1-f[:,1])*(f[:,2] if dz else 1-f[:,2])
        r=r+v*amp; tot+=amp; amp*=.5
    return r/tot
class Mesh:
    _whole=False
    def __init__(s,name='root'):
        s.name=name; s.parts=[]; s.walk=[]; s._M=[np.eye(4)]; s._lod=ALL; s._node='root'; s._tint=(1.,1.,1.); s._solid=None; s.nodes={'root':np.eye(4)}; s.shade=True
    # context ----------------------------------------------------------------------------------------------------------------
    @property
    def M(s): return s._M[-1]
    @contextlib.contextmanager
    def at(s,x=0,y=0,z=0,yaw=0,pitch=0,roll=0,sc=1.,M=None):
        s._M.append(s.M@(T(x,y,z,yaw,pitch,roll,sc) if M is None else M))
        try: yield s
        finally: s._M.pop()
    def face(s,p0,p1,y=0):
        """context: facade space of the wall p0->p1 (plan points), outside on the right hand side"""
        d=np.subtract(p1,p0).astype(float); L=np.hypot(*d); d/=L; M=np.eye(4); M[:3,0]=d[0],0,d[1]; M[:3,2]=-d[1],0,d[0]; M[:3,3]=p0[0],y,p0[1]; return s.at(M=M)
    @contextlib.contextmanager
    def _ctx(s,k,v):
        o=getattr(s,k); setattr(s,k,v)
        try: yield s
        finally: setattr(s,k,o)
    def lod(s,mask): return s._ctx('_lod',s._lod&mask)
    def whole(s): return s._ctx('_whole',True)   # parts that export.py must not thin out: closed meshes whose pieces would drift apart
    def tint(s,c): return s._ctx('_tint',tuple(np.asarray(c if np.ndim(c) else (c,c,c),float)*s._tint))
    def solid(s,surface='stone'): return s._ctx('_solid',surface)
    def nosolid(s): return s._ctx('_solid',None)
    def on(s,node,M=None):
        if node not in s.nodes: s.nodes[node]=np.eye(4) if M is None else M
        return s._ctx('_node',node)
    def pt(s,p): p=np.atleast_2d(np.asarray(p,float)); return p@s.M[:3,:3].T+s.M[:3,3]
    # raw ---------------------------------------------------------------------------------------------------------------------
    def add(s,p,n,uv,i,mat,c=None,solid=False):
        """local arrays -> transformed part. c: None|(3,)|(n,3)|(n,4)"""
        if not len(i): return
        p=np.asarray(p,float); R=s.M[:3,:3]; P=p@R.T+s.M[:3,3]; Ninv=np.linalg.inv(R).T; N=np.asarray(n,float)@Ninv.T; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); I=np.asarray(i,np.int64)
        if np.linalg.det(R)<0: I=I[:,[0,2,1]]
        C=np.ones((len(P),4)); C[:,:3]*=s._tint
        if c is not None: c=np.asarray(c,float); C[:,:c.shape[-1]]*=c
        if s._lod: s.parts.append(dict(mat=mat,node=s._node,lod=s._lod,p=P,n=N,uv=np.asarray(uv,float),c=C,i=I,**({'whole':True} if s._whole else {}),**({'w':_who()} if PROFILE else {})))
        if solid and s._solid: s.walk.append((s._solid,P,I))
    def wtri(s,p,i,surface=None):
        """explicit walk-mesh triangles (local coords)"""
        P=np.asarray(p,float)@s.M[:3,:3].T+s.M[:3,3]; I=np.asarray(i,np.int64); s.walk.append((surface or s._solid or 'stone',P,I[:,[0,2,1]] if np.linalg.det(s.M[:3,:3])<0 else I))
    def wbox(s,x0,x1,y0,y1,z0,z1,surface=None):
        v=np.array([[x,y,z] for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)],float); f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]; s.wtri(v,[t for a,b,c,d in f for t in((a,b,c),(a,c,d))],surface)
    # planar -------------------------------------------------------------------------------------------------------------------
    def panel(s,P,mat,z=0,grid=None,uo=0,vo=0,back=False,c=None,uv01=None,rot=False,solid=True):
        """polygon in XY facing +Z (or -Z with back=True). P: shapely | ring | (w,h) | (x0,y0,x1,y1)"""
        P=_P(P); V,I=tess(P,grid)
        if not len(I): return
        p=np.column_stack([V,np.full(len(V),z)]); n=np.tile([0,0,-1. if back else 1.],(len(V),1)); I=I[:,[0,2,1]] if back else I
        if uv01: x0,y0,x1,y1=P.bounds; a,b,cc,d=uv01; uv=np.column_stack([a+(V[:,0]-x0)/(x1-x0)*(cc-a),d-(V[:,1]-y0)/(y1-y0)*(d-b)])
        else: uv=np.column_stack([V[:,0]*(-1 if back else 1)+uo,-V[:,1]+vo]); uv=uv[:,::-1]*[1,-1] if rot else uv
        s.add(p,n,uv,I,mat,c(p) if callable(c) else c,solid=solid and not grid)
        if grid and solid and s._solid: V,I=tess(P); s.wtri(np.column_stack([V,np.full(len(V),z)]),I[:,[0,2,1]] if back else I)
    def floor(s,P,y,mat,grid=None,down=False,uvrot=0.,uo=0,vo=0,c=None,solid=True,uv01=None):
        """polygon in XZ facing up (or down = ceiling)"""
        P=_P(P); V,I=tess(P,grid)
        if not len(I): return
        p=np.column_stack([V[:,0],np.full(len(V),y) if np.isscalar(y) else y(V[:,0],V[:,1]),V[:,1]]); I=I if down else I[:,[0,2,1]]
        if np.isscalar(y): n=np.tile([0,-1. if down else 1.,0],(len(V),1))
        else: e=.05; n=np.column_stack([-(y(V[:,0]+e,V[:,1])-y(V[:,0]-e,V[:,1]))/(2*e),np.ones(len(V)),-(y(V[:,0],V[:,1]+e)-y(V[:,0],V[:,1]-e))/(2*e)])*(-1 if down else 1); n/=np.linalg.norm(n,axis=1,keepdims=True)
        if uv01: x0,y0,x1,y1=P.bounds; a,b,cc,d=uv01; uv=np.column_stack([a+(V[:,0]-x0)/(x1-x0)*(cc-a),b+(V[:,1]-y0)/(y1-y0)*(d-b)])
        else: a,b=math.cos(uvrot),math.sin(uvrot); uv=np.column_stack([V[:,0]*a+V[:,1]*b+uo,-V[:,0]*b+V[:,1]*a+vo])
        s.add(p,n,uv,I,mat,c(p) if callable(c) else c,solid=solid and (not grid or not np.isscalar(y)))
        if grid and np.isscalar(y) and solid and s._solid: V,I=tess(P); s.wtri(np.column_stack([V[:,0],np.full(len(V),y),V[:,1]]),I if down else I[:,[0,2,1]])
    def quad(s,a,b,c,d,mat,uv=None,nu=1,nv=1,col=None,solid=True,uo=0,vo=0):
        """a,b,c,d CCW seen from the front (a bottom-left)"""
        a,b,c,d=[np.asarray(q,float) for q in(a,b,c,d)]; U,Vv=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); u,v=U.ravel()[:,None],Vv.ravel()[:,None]; p=(1-u)*(1-v)*a+u*(1-v)*b+u*v*c+(1-u)*v*d
        n=np.cross(c-a,d-b); n/=max(np.linalg.norm(n),1e-12); k=np.arange((nu+1)*(nv+1)).reshape(nv+1,nu+1); A,B,C,D=k[:-1,:-1].ravel(),k[:-1,1:].ravel(),k[1:,1:].ravel(),k[1:,:-1].ravel(); I=np.concatenate([np.stack([A,B,C],1),np.stack([A,C,D],1)])
        if uv is None: lu=(np.linalg.norm(b-a)+np.linalg.norm(c-d))/2; lv=(np.linalg.norm(d-a)+np.linalg.norm(c-b))/2; t=np.column_stack([u[:,0]*lu+uo,-v[:,0]*lv+vo])
        else: q=np.asarray(uv,float); t=(1-u)*(1-v)*q[0]+u*(1-v)*q[1]+u*v*q[2]+(1-u)*v*q[3]
        s.add(p,np.tile(n,(len(p),1)),t,I,mat,col,solid=solid)
    # solids -------------------------------------------------------------------------------------------------------------------
    def box(s,x0,x1,y0,y1,z0,z1,mat,bevel=0.,top=None,skip='',uo=0,vo=0,c=None,solid=True,rot=False):
        """axis aligned box; bevel>0 adds soft chamfers at lod0; skip: letters of faces to omit among x X y Y z Z (lower = min side); top: other material for +Y"""
        if x1<x0: x0,x1=x1,x0
        if y1<y0: y0,y1=y1,y0
        if z1<z0: z0,z1=z1,z0
        if solid and s._solid: s.wbox(x0,x1,y0,y1,z0,z1)
        def raw(b,mask):
            lo,hi=np.array([x0,y0,z0],float),np.array([x1,y1,z1],float); P,N,UV,I=[],[],[],{}; vid={}
            faces=[(0,-1,'x'),(0,1,'X'),(1,-1,'y'),(1,1,'Y'),(2,-1,'z'),(2,1,'Z')]
            for ax,sg,nm in faces:
                u,v=[(2,1),(0,2),(0,1)][ax]; q=[]
                for su,sv in((-1,-1),(1,-1),(1,1),(-1,1)):
                    p=np.zeros(3); p[ax]=hi[ax] if sg>0 else lo[ax]; p[u]=hi[u]-b if su>0 else lo[u]+b; p[v]=hi[v]-b if sv>0 else lo[v]+b
                    n=np.zeros(3); n[ax]=sg; t=[p[u],-p[v]] if ax!=1 else [p[0],p[2]]
                    if ax==0: t[0]*=-sg
                    if ax==2: t[0]*=sg
                    if rot: t=[t[1],-t[0]]
                    vid[(nm,tuple(k for k in((ax,sg),(u,su),(v,sv))))]=len(P); key=(nm,frozenset(((ax,sg),(u,su),(v,sv)))); vid[key]=len(P); q.append(len(P)); P.append(p); N.append(n); UV.append((t[0]+uo,t[1]+vo))
                if nm in skip: continue
                a,b_,c_,d=[P[k] for k in q]; f=np.dot(np.cross(b_-a,c_-a),N[q[0]])>0; tr=[(q[0],q[1],q[2]),(q[0],q[2],q[3])] if f else [(q[0],q[2],q[1]),(q[0],q[3],q[2])]; I.setdefault(top if (top and nm=='Y') else mat,[]).extend(tr)
            if b>0:
                nm={(0,-1):'x',(0,1):'X',(1,-1):'y',(1,1):'Y',(2,-1):'z',(2,1):'Z'}; E=[]
                for a in range(3):
                    for b2 in range(a+1,3):
                        w=3-a-b2
                        for sa in(-1,1):
                            for sb in(-1,1):
                                k=lambda f,sw: vid[(nm[f],frozenset(((a,sa),(b2,sb),(w,sw))))]
                                if nm[(a,sa)] in skip or nm[(b2,sb)] in skip: continue
                                E+= _q(P,k((a,sa),-1),k((a,sa),1),k((b2,sb),1),k((b2,sb),-1),lo,hi)
                for sx in(-1,1):
                    for sy in(-1,1):
                        for sz in(-1,1):
                            if any(nm[q] in skip for q in((0,sx),(1,sy),(2,sz))): continue
                            f=frozenset(((0,sx),(1,sy),(2,sz))); t=[vid[(nm[(0,sx)],f)],vid[(nm[(1,sy)],f)],vid[(nm[(2,sz)],f)]]; o=np.array([sx,sy,sz]); g=np.cross(P[t[1]]-P[t[0]],P[t[2]]-P[t[0]]); E.append(tuple(t) if np.dot(g,o)>0 else (t[0],t[2],t[1]))
                I.setdefault(mat,[]).extend(E)
            for m_,ii in I.items():
                with s.lod(mask): s.add(P,N,UV,ii,m_,c)
        if bevel>0 and min(x1-x0,y1-y0,z1-z0)>2.2*bevel: raw(bevel,L0); raw(0,L1|L2)
        else: raw(0,ALL)
    def extrude(s,P,y0,y1,mat,top=None,bot=None,bevel=0.,grid=None,vgrid=None,uo=0,c=None,cap=True,solid=True,smooth=0,topuvrot=0.):
        """vertical prism of a plan polygon (x,z). top/bot material (top None->mat, bot None->omitted). smooth: angle (deg) under which side normals are averaged"""
        for p in polys(_P(P)):
            p=orient(p,-1.0); rings=[p.exterior]+list(p.interiors)
            for r in rings:
                q=np.asarray(r.coords)[:-1,:2]; s._side(q,y0,y1-bevel if cap else y1,mat,vgrid or grid,uo,c,smooth,solid)
                if bevel>0 and cap: s._chamfer(q,y1-bevel,y1,bevel,mat,c)
            if cap:
                t=p
                if bevel>0: t=Polygon(_inset(np.asarray(p.exterior.coords)[:-1,:2],bevel),[_inset(np.asarray(r.coords)[:-1,:2],bevel) for r in p.interiors]); t=t if t.is_valid else p.buffer(-bevel)
                s.floor(t,y1,top or mat,grid,uvrot=topuvrot,c=c,solid=solid)
            if bot: s.floor(p,y0,bot,grid,down=True,c=c,solid=solid)
    def _side(s,q,y0,y1,mat,grid,uo,c,smooth,solid):
        n=len(q); d=np.roll(q,-1,0)-q; L=np.hypot(d[:,0],d[:,1]); ok=L>1e-6; q,d,L=q[ok],d[ok],L[ok]; n=len(q); d=d/L[:,None]; N=np.column_stack([-d[:,1],np.zeros(n),d[:,0]]); u0=np.concatenate([[0],np.cumsum(L)[:-1]])+uo
        Na=N.copy(); Nb=N.copy()
        if smooth:
            pr=np.roll(N,1,0); nx=np.roll(N,-1,0); ct=math.cos(math.radians(smooth)); m=(N*pr).sum(1)>ct; Na[m]=N[m]+pr[m]; m=(N*nx).sum(1)>ct; Nb[m]=N[m]+nx[m]; Na/=np.linalg.norm(Na,axis=1,keepdims=True); Nb/=np.linalg.norm(Nb,axis=1,keepdims=True)
        P,NN,UV,I=[],[],[],[]; b=0; gv=None if grid is None else (grid if np.isscalar(grid) else grid[1]); gu=None if grid is None else (grid if np.isscalar(grid) else grid[0])
        nv=1 if not gv else max(1,round((y1-y0)/gv)); ys=np.linspace(y0,y1,nv+1)
        for k in range(n):
            nu=1 if not gu else max(1,round(L[k]/gu)); t=np.linspace(0,1,nu+1); a,e=q[k],q[k]+d[k]*L[k]; X=a[0]+(e[0]-a[0])*t; Z=a[1]+(e[1]-a[1])*t
            for y in ys: P.append(np.column_stack([X,np.full(nu+1,y),Z])); NN.append(Na[k]*(1-t)[:,None]+Nb[k]*t[:,None]); UV.append(np.column_stack([u0[k]+t*L[k],np.full(nu+1,-y)]))
            g=np.arange((nu+1)*(nv+1)).reshape(nv+1,nu+1)+b; A,B,C,D=g[:-1,:-1].ravel(),g[:-1,1:].ravel(),g[1:,1:].ravel(),g[1:,:-1].ravel(); I.append(np.stack([A,B,C],1)); I.append(np.stack([A,C,D],1)); b+=(nu+1)*(nv+1)
        p=np.concatenate(P); s.add(p,np.concatenate(NN),np.concatenate(UV),np.concatenate(I),mat,c(p) if callable(c) else c)
        if solid and s._solid:
            v=np.concatenate([np.column_stack([q[:,0],np.full(n,y0),q[:,1]]),np.column_stack([q[:,0],np.full(n,y1),q[:,1]])]); k=np.arange(n); k2=(k+1)%n; s.wtri(v,np.concatenate([np.stack([k,k2,k2+n],1),np.stack([k,k2+n,k+n],1)]))
    def _chamfer(s,q,y0,y1,b,mat,c=None):
        r=_inset(q,b); n=len(q); k2=np.roll(np.arange(n),-1); d=q[k2]-q; L=np.hypot(d[:,0],d[:,1]); d=d/np.maximum(L,1e-9)[:,None]; N=np.column_stack([-d[:,1],np.zeros(n),d[:,0]])
        for k in range(n):
            a,e,f,g=[q[k][0],y0,q[k][1]],[q[k2[k]][0],y0,q[k2[k]][1]],[r[k2[k]][0],y1,r[k2[k]][1]],[r[k][0],y1,r[k][1]]; s.add([a,e,f,g],[N[k],N[k],[0,1,0],[0,1,0]],[[0,-y0],[L[k],-y0],[L[k],-y1-b*.4],[0,-y1-b*.4]],[[0,1,2],[0,2,3]],mat,c if not callable(c) else None)
    def prism(s,P,z0,z1,mat,front=None,back=None,grid=None,bevel=0.,c=None,solid=True,face=True,sides=True,smooth=0):
        """polygon in XY extruded along Z (front face at z1). back: material or None; face=False skips the front, sides=False the rim; smooth: angle under which rim normals are averaged"""
        for p in polys(_P(P)):
            p=orient(p,1.0)
            for r in ([p.exterior]+list(p.interiors) if sides else []):
                q=np.asarray(r.coords)[:-1,:2]; n=len(q); k2=np.roll(np.arange(n),-1); d=q[k2]-q; L=np.hypot(d[:,0],d[:,1]); d=d/np.maximum(L,1e-9)[:,None]; N=np.column_stack([d[:,1],-d[:,0],np.zeros(n)]); u=0; zf=z1-bevel; Na,Nb=N.copy(),N.copy()
                if smooth: ct=math.cos(math.radians(smooth)); pr=np.roll(N,1,0); nx=np.roll(N,-1,0); g=(N*pr).sum(1)>ct; Na[g]=N[g]+pr[g]; g=(N*nx).sum(1)>ct; Nb[g]=N[g]+nx[g]; Na/=np.linalg.norm(Na,axis=1,keepdims=True); Nb/=np.linalg.norm(Nb,axis=1,keepdims=True)
                ri=_inset2(q,bevel) if bevel>0 else q; P_,N_,U_,I_=[],[],[],[]
                for k in range(n):
                    a,b=q[k],q[k2[k]]; o=len(P_); P_+=[[*a,zf],[*a,z0],[*b,z0],[*b,zf]]; N_+=[Na[k],Na[k],Nb[k],Nb[k]]; U_+=[[u,0],[u,zf-z0],[u+L[k],zf-z0],[u+L[k],0]]; I_+=[(o,o+1,o+2),(o,o+2,o+3)]
                    if bevel>0: o=len(P_); P_+=[[*a,zf],[*b,zf],[*ri[k2[k]],z1],[*ri[k],z1]]; N_+=[N[k],N[k],[0,0,1],[0,0,1]]; U_+=[[u,0],[u+L[k],0],[u+L[k],-bevel],[u,-bevel]]; I_+=[(o,o+1,o+2),(o,o+2,o+3)]
                    u+=L[k]
                s.add(P_,N_,U_,I_,mat,c if not callable(c) else None,solid=solid)
            f=p if bevel<=0 else Polygon(_inset2(np.asarray(p.exterior.coords)[:-1,:2],bevel),[_inset2(np.asarray(r.coords)[:-1,:2],bevel) for r in p.interiors])
            if face: s.panel(f if f.is_valid else p,front or mat,z1,grid,c=c,solid=solid)
            if back: s.panel(p,back,z0,grid,back=True,c=c,solid=solid)
    # swept --------------------------------------------------------------------------------------------------------------------
    def sweep(s,prof,path,mat,closed=False,y=0,smooth=35,caps=True,uo=0,c=None,solid=False,maxseg=None):
        """moulding: profile [(out,up)...] bottom->top along plan path [(x,z)] or [(x,y,z)], mitred corners, outside = right hand"""
        q=np.asarray(path,float); ys=np.full(len(q),float(y)) if q.shape[1]==2 else q[:,1]+y; q=q[:,[0,-1]]
        if maxseg:
            Q,Y=[],[]; m=len(q)
            for k in range(m if closed else m-1): e=(k+1)%m; L=np.hypot(*(q[e]-q[k])); t=np.arange(max(1,math.ceil(L/maxseg)))/max(1,math.ceil(L/maxseg)); Q.append(q[k]+(q[e]-q[k])*t[:,None]); Y.append(ys[k]+(ys[e]-ys[k])*t)
            if not closed: Q.append(q[-1:]); Y.append(ys[-1:])
            q=np.concatenate(Q); ys=np.concatenate(Y)
        n=len(q); m=n if closed else n-1; d=(np.roll(q,-1,0)-q)[:m]; L=np.hypot(d[:,0],d[:,1]); d=d/np.maximum(L,1e-9)[:,None]; nr=np.column_stack([-d[:,1],d[:,0]]); mit=np.zeros((n,2))
        for k in range(n):
            a=nr[(k-1)%m] if (closed or k>0) else nr[k]; b=nr[k%m] if (closed or k<n-1) else nr[k-1]; t=a+b; g=np.dot(t,t); mit[k]=t*2/g if g>.25 else b
        pr=np.asarray(prof,float); J=len(pr); dp=np.diff(pr,axis=0); lp=np.hypot(dp[:,0],dp[:,1]); keep=lp>1e-7; pn=np.column_stack([dp[:,1],-dp[:,0]])/np.maximum(lp,1e-9)[:,None]; vl=np.concatenate([[0],np.cumsum(lp)]); u=np.concatenate([[0],np.cumsum(L)])+uo; ct=math.cos(math.radians(smooth))
        na=pn.copy(); nb=pn.copy()
        for j in range(J-1):
            if j>0 and np.dot(pn[j],pn[j-1])>ct: na[j]=pn[j]+pn[j-1]
            if j<J-2 and np.dot(pn[j],pn[j+1])>ct: nb[j]=pn[j]+pn[j+1]
        na/=np.maximum(np.linalg.norm(na,axis=1,keepdims=True),1e-9); nb/=np.maximum(np.linalg.norm(nb,axis=1,keepdims=True),1e-9); P,N,UV,I=[],[],[],[]
        # smooth along path where the turn is gentle
        nd=np.stack([nr,nr],1);
        for k in range(m):
            if (closed or k>0) and np.dot(nr[k],nr[(k-1)%m])>ct: nd[k,0]=nr[k]+nr[(k-1)%m]
            if (closed or k<m-1) and np.dot(nr[k],nr[(k+1)%m])>ct: nd[k,1]=nr[k]+nr[(k+1)%m]
        nd/=np.linalg.norm(nd,axis=2,keepdims=True)
        for j in range(J-1):
            if not keep[j]: continue
            for k in range(m):
                e=(k+1)%n; o=len(P); A=q[k]+mit[k]*pr[j,0]; B=q[e]+mit[e]*pr[j,0]; C=q[e]+mit[e]*pr[j+1,0]; D=q[k]+mit[k]*pr[j+1,0]
                P+=[[A[0],ys[k]+pr[j,1],A[1]],[B[0],ys[e]+pr[j,1],B[1]],[C[0],ys[e]+pr[j+1,1],C[1]],[D[0],ys[k]+pr[j+1,1],D[1]]]
                for f,h in((na[j],nd[k,0]),(na[j],nd[k,1]),(nb[j],nd[k,1]),(nb[j],nd[k,0])): N.append([h[0]*f[0],f[1],h[1]*f[0]])
                UV+=[[u[k],-vl[j]],[u[k+1],-vl[j]],[u[k+1],-vl[j+1]],[u[k],-vl[j+1]]]; I+=[(o,o+1,o+2),(o,o+2,o+3)]
        s.add(P,N,UV,I,mat,c,solid=solid)
        if caps and not closed:
            R=Polygon(pr) if len(pr)>2 else None
            if R is not None and R.area>1e-7:
                R=R if R.is_valid else R.buffer(0); V,Ic=tess(R)
                for k,sg in((0,-1),(n-1,1)):
                    dd=d[0] if k==0 else d[-1]; nn=nr[0] if k==0 else nr[-1]; p=np.column_stack([q[k][0]+nn[0]*V[:,0],ys[k]+V[:,1],q[k][1]+nn[1]*V[:,0]]); nrm=np.tile([dd[0]*sg,0,dd[1]*sg],(len(V),1)); a,b,cc=p[Ic[0]]; g=np.dot(np.cross(b-a,cc-a),nrm[0]); s.add(p,nrm,V,Ic if g>0 else Ic[:,[0,2,1]],mat,c,solid=solid)
    def lathe(s,prof,n,mat,a0=0.,a1=2*PI,smooth=40,uref=None,c=None,solid=True,flat=False):
        """revolve [(r,y)] bottom->top about Y; angle 0 at +Z towards +X. flat=True: faceted (n-gon)"""
        pr=np.asarray(prof,float); d=np.diff(pr,axis=0); L=np.hypot(d[:,0],d[:,1]); vl=np.concatenate([[0],np.cumsum(L)]); pn=np.column_stack([d[:,1],-d[:,0]])/np.maximum(L,1e-9)[:,None]; ct=math.cos(math.radians(smooth)); na,nb=pn.copy(),pn.copy(); J=len(pr)
        for j in range(J-1):
            if j>0 and np.dot(pn[j],pn[j-1])>ct: na[j]=pn[j]+pn[j-1]
            if j<J-2 and np.dot(pn[j],pn[j+1])>ct: nb[j]=pn[j]+pn[j+1]
        na/=np.maximum(np.linalg.norm(na,axis=1,keepdims=True),1e-9); nb/=np.maximum(np.linalg.norm(nb,axis=1,keepdims=True),1e-9); A=np.linspace(a0,a1,n+1); S_,C_=np.sin(A),np.cos(A); rr=uref or max(pr[:,0].max(),1e-3); P,N,UV,I=[],[],[],[]; b=0
        for j in range(J-1):
            if L[j]<1e-7: continue
            for r,y,nn,v in((pr[j,0],pr[j,1],na[j],vl[j]),(pr[j+1,0],pr[j+1,1],nb[j],vl[j+1])):
                if flat:
                    am=(A[:-1]+A[1:])/2; P.append(np.stack([np.column_stack([r*S_[:-1],np.full(n,y),r*C_[:-1]]),np.column_stack([r*S_[1:],np.full(n,y),r*C_[1:]])],1).reshape(-1,3)); q=np.column_stack([nn[0]*np.sin(am),np.full(n,nn[1]),nn[0]*np.cos(am)]); N.append(np.repeat(q,2,0)); UV.append(np.stack([np.column_stack([A[:-1]*rr,np.full(n,-v)]),np.column_stack([A[1:]*rr,np.full(n,-v)])],1).reshape(-1,2))
                else: P.append(np.column_stack([r*S_,np.full(n+1,y),r*C_])); N.append(np.column_stack([nn[0]*S_,np.full(n+1,nn[1]),nn[0]*C_])); UV.append(np.column_stack([A*rr,np.full(n+1,-v)]))
            if flat: k=np.arange(n)*2+b; w=2*n
            else: k=np.arange(n)+b; w=n+1
            if pr[j,0]>1e-6: I.append(np.stack([k,k+1,k+1+w],1))
            if pr[j+1,0]>1e-6: I.append(np.stack([k,k+1+w,k+w],1))
            b+=2*w
        s.add(np.concatenate(P),np.concatenate(N),np.concatenate(UV),np.concatenate(I),mat,c)
        if solid and s._solid:
            m=8 if n>=8 else n; A=np.linspace(a0,a1,m+1); r=pr[:,0].max(); y0,y1=pr[:,1].min(),pr[:,1].max(); rt=pr[pr[:,1]>y1-1e-3][:,0].max(); lo=np.column_stack([r*np.sin(A),np.full(m+1,y0),r*np.cos(A)]); hi=np.column_stack([max(rt,r*.6)*np.sin(A),np.full(m+1,y1),max(rt,r*.6)*np.cos(A)]); k=np.arange(m); s.wtri(np.concatenate([lo,hi,[[0,y1,0]]]),np.concatenate([np.stack([k,k+1,k+m+2],1),np.stack([k,k+m+2,k+m+1],1),np.stack([np.full(m,2*m+2),k+m+1,k+m+2],1)]))
    def cyl(s,x,z,r,y0,y1,mat,n=16,r1=None,cap=True,c=None,solid=True,bevel=0.):
        r1=r if r1 is None else r1; pr=[(r,y0),(r1,y1)] if not bevel else [(r,y0),(r1,y1-bevel),(r1-bevel,y1)]
        if cap: pr.append((0,y1))
        with s.at(x,0,z): s.lathe(pr,n,mat,c=c,solid=solid)
    def tube(s,path,r,mat,n=8,closed=False,cap=True,c=None,solid=False,twist=0):
        """round bar along 3-D polyline; r scalar or per-point"""
        p=np.asarray(path,float); m=len(p); t=np.zeros_like(p)
        for k in range(m):
            a=p[(k-1)%m] if (closed or k>0) else p[k]; b=p[(k+1)%m] if (closed or k<m-1) else p[k]; t[k]=b-a
        t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1e-9); u=np.cross(t[0],[0,1,0] if abs(t[0][1])<.9 else [1,0,0]); u/=np.linalg.norm(u); R=np.broadcast_to(np.asarray(r,float),(m,)); A=np.linspace(0,2*PI,n+1); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]); P,N,UV,U=[],[],[],[]
        for k in range(m):
            u=u-t[k]*np.dot(u,t[k]); u/=np.linalg.norm(u); U.append(u.copy()); v=np.cross(t[k],u);
            # keep circular section at bends (miter scale)
            q=np.cos(A)[:,None]*u+np.sin(A)[:,None]*v; P.append(p[k]+q*R[k]); N.append(q); UV.append(np.column_stack([A*R[k],np.full(n+1,L[k])]))
        rows=list(range(m));
        if closed:
            rows.append(m); u=U[0]; v=np.cross(t[0],u); q=np.cos(A)[:,None]*u+np.sin(A)[:,None]*v; P.append(p[0]+q*R[0]); N.append(q); UV.append(np.column_stack([A*R[0],np.full(n+1,L[-1]+np.linalg.norm(p[0]-p[-1]))]))
        I=[]
        for k in range(len(rows)-1): a=np.arange(n)+k*(n+1); I.append(np.stack([a,a+1,a+n+2],1)); I.append(np.stack([a,a+n+2,a+n+1],1))
        P=np.concatenate(P); N=np.concatenate(N); I=np.concatenate(I); a,b,cc=P[I[0]]; g=np.dot(np.cross(b-a,cc-a),N[I[0][0]]); I=I if g>0 else I[:,[0,2,1]]; s.add(P,N,np.concatenate(UV),I,mat,c,solid=False)
        if cap and not closed:
            for k,sg in((0,-1),(m-1,1)):
                if R[k]<1e-4: continue
                o=k*(n+1); v=np.concatenate([P[o:o+n],[p[k]]]); q=np.stack([np.arange(n),(np.arange(n)+1)%n,np.full(n,n)],1); a,b,cc=v[q[0]]; g=np.dot(np.cross(b-a,cc-a),t[k]*sg); s.add(v,np.tile(t[k]*sg,(n+1,1)),np.concatenate([np.column_stack([np.cos(A[:n]),np.sin(A[:n])])*R[k],[[0,0]]]),q if g>0 else q[:,[0,2,1]],mat,c)
        if solid and s._solid:
            for k in range(m-1):
                a,b=p[k],p[k+1]; w=max(R[k],.03)*2.2; d=b-a; l=np.linalg.norm(d); d/=l; e=np.cross(d,[0,1,0] if abs(d[1])<.9 else [1,0,0]); e/=np.linalg.norm(e); f=np.cross(d,e); q=[a+e*w/2*i+f*w/2*j for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]+[b+e*w/2*i+f*w/2*j for i,j in((-1,-1),(1,-1),(1,1),(-1,1))]; s.wtri(q,[(0,1,5),(0,5,4),(1,2,6),(1,6,5),(2,3,7),(2,7,6),(3,0,4),(3,4,7)])
    def loft(s,G,mat,flip=False,uv=None,c=None,cu=False,cv=False,solid=False,flat=False,keep=None):
        """grid surface G[nv,nu,3]; smooth normals (area weighted); cu/cv = closed in u/v (last row/col duplicates first position-wise allowed)"""
        G=np.asarray(G,float); nv,nu=G.shape[:2]; k=np.arange(nv*nu).reshape(nv,nu); A,B,C,D=k[:-1,:-1].ravel(),k[:-1,1:].ravel(),k[1:,1:].ravel(),k[1:,:-1].ravel(); I=np.concatenate([np.stack([A,B,C],1),np.stack([A,C,D],1)]); P=G.reshape(-1,3)
        if flip: I=I[:,[0,2,1]]
        fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); N=np.zeros_like(P)
        for j in range(3): np.add.at(N,I[:,j],fn)
        N=N.reshape(nv,nu,3)
        if cu: N[:,0]+=N[:,-1]; N[:,-1]=N[:,0]
        if cv: N[0]+=N[-1]; N[-1]=N[0]
        N=N.reshape(-1,3); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
        if uv is None:
            du=np.concatenate([np.zeros((nv,1)),np.cumsum(np.linalg.norm(np.diff(G,axis=1),axis=2),1)],1); dv=np.concatenate([np.zeros((1,nu)),np.cumsum(np.linalg.norm(np.diff(G,axis=0),axis=2),0)],0); mu=du[:,-1:].max(); uv=np.stack([du/np.maximum(du[:,-1:],1e-9)*mu if not flip else du,-dv],2).reshape(-1,2)
        else: uv=np.asarray(uv,float).reshape(-1,2)
        cc=c.reshape(-1,c.shape[-1]) if isinstance(c,np.ndarray) and c.ndim==3 else c(P) if callable(c) else c; a=np.linalg.norm(fn,axis=1)>1e-10
        if keep is not None: a&=np.tile(np.asarray(keep,bool).ravel(),2)           # [nv-1,nu-1] quads that stay
        I=I[a]
        if flat: f=I; P=P[f].reshape(-1,3); N=np.repeat(fn[a]/np.linalg.norm(fn[a],axis=1,keepdims=True),3,0); uv=uv[f].reshape(-1,2); cc=cc[f].reshape(-1,cc.shape[-1]) if isinstance(cc,np.ndarray) and cc.ndim==2 else cc; I=np.arange(len(P)).reshape(-1,3)
        s.add(P,N,uv,I,mat,cc,solid=solid)
    def mapped(s,P,f,mat,grid,flip=False,c=None,solid=False,uvf=None):
        """tessellate a parameter-plane polygon (u,v) and map it with f(u,v)->(n,3) (cylinder walls with openings, vaults, warped slabs). uv = (u,-v) metres unless uvf"""
        P=_P(P); V,I=tess(P,grid)
        if not len(I): return
        u,v=V[:,0],V[:,1]; e=1e-3; p=np.asarray(f(u,v)); n=np.cross(np.asarray(f(u+e,v))-np.asarray(f(u-e,v)),np.asarray(f(u,v+e))-np.asarray(f(u,v-e))); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
        if flip: n=-n; I=I[:,[0,2,1]]
        s.add(p,n,uvf(u,v) if uvf else np.column_stack([u*(-1 if flip else 1),-v]),I,mat,c(p) if callable(c) else c,solid=solid)
    def rim(s,ring,f0,f1,mat,flip=False,smooth=30,solid=False,n=None):
        """reveal strip joining a closed CCW parameter ring on two mapped surfaces f0 (front) and f1 (back); normals point into the opening"""
        q=np.asarray(ring,float); 
        if n: q=np.concatenate([q[k]+(q[(k+1)%len(q)]-q[k])*(np.arange(max(1,math.ceil(np.linalg.norm(q[(k+1)%len(q)]-q[k])/n)))/max(1,math.ceil(np.linalg.norm(q[(k+1)%len(q)]-q[k])/n)))[:,None] for k in range(len(q))])
        a=np.asarray(f0(q[:,0],q[:,1])); b=np.asarray(f1(q[:,0],q[:,1])); m=len(q); e=(np.arange(m)+1)%m; fn=np.cross(a[e]-a,b-a); fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-9); ct=math.cos(math.radians(smooth)); pr=np.roll(fn,1,0); nx=np.roll(fn,-1,0); na=np.where(((fn*pr).sum(1)>ct)[:,None],fn+pr,fn); nb=np.where(((fn*nx).sum(1)>ct)[:,None],fn+nx,fn); na/=np.linalg.norm(na,axis=1,keepdims=True); nb/=np.linalg.norm(nb,axis=1,keepdims=True); L=np.linalg.norm(a[e]-a,axis=1); U=np.concatenate([[0],np.cumsum(L)]); D=np.linalg.norm(b-a,axis=1)
        P=np.stack([a,a[e],b[e],b],1).reshape(-1,3); N=np.stack([na,nb,nb,na],1).reshape(-1,3); T_=np.stack([np.column_stack([U[:-1],0*D]),np.column_stack([U[1:],0*D]),np.column_stack([U[1:],D[e]]),np.column_stack([U[:-1],D])],1).reshape(-1,2); k=np.arange(m)[:,None]*4; I=np.concatenate([k+[0,1,2],k+[0,2,3]])
        if flip: N=-N; I=I[:,[0,2,1]]
        s.add(P,N,T_,I,mat,solid=solid)
    def stairs(s,w,n,rise,run,mat,side=None,nose=0.,x0=None,base=0.,riser=None,solid=True,open_=False,bevel=0.,wsurf=None):
        """straight flight climbing towards -Z from z=0 (facing +Z, i.e. you see the risers from +Z). centred on x unless x0. Walk mesh = ramp."""
        a=-w/2 if x0 is None else x0; b=a+w
        for k in range(n):
            y1=(k+1)*rise; z1=-k*run; s_=s._solid
            with s.nosolid():
                if open_: s.box(a,b,y1-.05,y1,z1-run-.03,z1+nose,mat,bevel=bevel)
                else:
                    s.quad((a,k*rise,z1),(b,k*rise,z1),(b,y1-(.03 if nose else 0),z1),(a,y1-(.03 if nose else 0),z1),riser or mat)
                    if nose: s.box(a,b,y1-.03,y1,z1-run,z1+nose,mat,skip='z',bevel=bevel)
                    else: s.quad((a,y1,z1),(b,y1,z1),(b,y1,z1-run),(a,y1,z1-run),mat)
        if side and not open_:
            r=[(0,base)]+[q for k in range(n) for q in((-k*run,(k+1)*rise),(-(k+1)*run,(k+1)*rise))]+[(-n*run,base)]; P=Polygon([(z,y) for z,y in r]); P=P if P.is_valid else P.buffer(0); V,I=tess(P)
            for x,sg in((a,-1),(b,1)):
                p=np.column_stack([np.full(len(V),x),V[:,1],V[:,0]]); q=p[I[0]]; g=np.cross(q[1]-q[0],q[2]-q[0])[0]*sg; s.add(p,np.tile([sg,0,0],(len(V),1)),np.column_stack([-V[:,0]*sg,-V[:,1]]),I if g>0 else I[:,[0,2,1]],side)
        if solid and s._solid:
            H=n*rise; D=-n*run; sf=wsurf or s._solid; s.wtri([(a,0,run*.6),(b,0,run*.6),(b,H,D+run*.6),(a,H,D+run*.6),(b,H,D),(a,H,D)],[(0,1,2),(0,2,3),(3,2,4),(3,4,5)],sf); s.wtri([(a,base,0),(a,base,D),(a,H,D),(b,base,0),(b,base,D),(b,H,D),(a,0,run*.6),(b,0,run*.6)],[(0,2,1),(3,4,5),(6,2,0),(7,3,5)],sf)
    # instancing ---------------------------------------------------------------------------------------------------------------
    def inst(s,sub,Ms,tints=None,solid=True,uvjit=0.,seed=0):
        """replicate another Mesh with matrices Ms (list of 4x4 or [k,4,4]); tints optional [k,3]; uvjit random uv offset (m)"""
        Ms=np.asarray(Ms,float).reshape(-1,4,4); K=len(Ms)
        if not K: return
        W=s.M@Ms; R=W[:,:3,:3]; t=W[:,:3,3]; Ri=np.linalg.inv(R).transpose(0,2,1); rs=np.random.RandomState(seed); off=rs.rand(K,2)*uvjit
        flip=np.linalg.det(R)<0
        for q in sub.parts:
            lod=q['lod']&s._lod
            if not lod: continue
            n=len(q['p']); P=np.einsum('kij,nj->kni',R,q['p'])+t[:,None]; N=np.einsum('kij,nj->kni',Ri,q['n']); N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-12); C=np.tile(q['c'][None],(K,1,1)); C[...,:3]*=s._tint
            if tints is not None: C[...,:3]*=np.asarray(tints)[:,None,:]
            I=q['i'][None]+(np.arange(K)*n)[:,None,None]
            if flip.any(): I=I.copy(); I[flip]=I[flip][:,:,[0,2,1]]
            s.parts.append(dict(mat=q['mat'],node=s._node,lod=lod,p=P.reshape(-1,3),n=N.reshape(-1,3),uv=(q['uv'][None]+off[:,None]).reshape(-1,2),c=C.reshape(-1,4),i=I.reshape(-1,3),**({'w':_who()} if PROFILE else {})))
        if solid:
            for sf,p,i in sub.walk:
                P=np.einsum('kij,nj->kni',R,p)+t[:,None]; I=(i[None]+(np.arange(K)*len(p))[:,None,None]);
                if flip.any(): I=I.copy(); I[flip]=I[flip][:,:,[0,2,1]]
                s.walk.append((sf,P.reshape(-1,3),I.reshape(-1,3)))
    def prof(s,mask=1,n=14):
        d={}
        for q in s.parts:
            if q['lod']&mask: d[q.get('w','?')]=d.get(q.get('w','?'),0)+len(q['i'])
        for k,v in sorted(d.items(),key=lambda t:-t[1])[:n]: print(f'{v:7d}  {k}')
    def tris(s,mask=1): return sum(len(q['i']) for q in s.parts if q['lod']&mask)
def _P(P):
    if hasattr(P,'geom_type'): return P
    P=list(P)
    if len(P)==2 and np.isscalar(P[0]): return sbox(0,0,P[0],P[1])
    if len(P)==4 and np.isscalar(P[0]): return sbox(*P)
    P=Polygon(P); return P if P.is_valid else P.buffer(0)
def _q(P,a,b,c,d,lo,hi):
    ctr=(lo+hi)/2; g=np.cross(P[b]-P[a],P[c]-P[a]); g2=np.cross(P[c]-P[a],P[d]-P[a]); g=g if np.dot(g,g)>np.dot(g2,g2) else g2; m=(P[a]+P[b]+P[c]+P[d])/4-ctr
    # use outward direction only on the two bevelled axes
    return [(a,b,c),(a,c,d)] if np.dot(g,m)>0 else [(a,c,b),(a,d,c)]
def _inset(q,b):
    """inset ring whose outside is on the right hand (map-CCW)"""
    d=np.roll(q,-1,0)-q; d/=np.maximum(np.hypot(d[:,0],d[:,1]),1e-9)[:,None]; n=np.column_stack([d[:,1],-d[:,0]]); a=np.roll(n,1,0); t=a+n; g=(t*t).sum(1); return q+np.where(g[:,None]>.3,t*2/np.maximum(g,1e-9)[:,None],n)*b
def _inset2(q,b): return _inset(q[:,::1]*[1,-1],b)*[1,-1]
