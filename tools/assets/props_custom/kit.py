"""Procedural modelling kit (pure numpy; importable from the venv and from Blender's python).
Everything is metres, Y up, front = +Z, origin = ground contact centre.  Geometry goes to the current Builder `K()`.
Every primitive honours the current LOD (segment counts, bevels, automatic dropping of tiny parts), so LODs are real re-models, not decimations.
Material strings: 'name', 'name#rrggbb' (sRGB tint -> linear vertex colour), 'name*0.8' (brightness), combinable 'paint#2f6b3a*0.9'.
"""
import numpy as np, math, zlib, os
from contextlib import contextmanager
PI=math.pi
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(HERE+'/../../..'); SRC=ROOT+'/assets_src/props_custom'
import mats as M
REG={}; ORDER=[]
_K=None
def K(): return _K
def srgb(h):
    h=h.lstrip('#'); h=''.join(x*2 for x in h) if len(h)==3 else h; c=np.array([int(h[i:i+2],16)/255 for i in(0,2,4)]); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
class Builder:
    def __init__(s,pid,size,lod=0,seed=None):
        s.id=pid; s.lod=lod; s.parts=[]; s.M=np.eye(4); s.node='root'; s.nodes={'root':dict(name='root',parent=None,pivot=(0,0,0))}; s.lights=[]; s.colliders=[]; s.sup=[]; s.info={}
        s.D=float(np.linalg.norm(size)); s.min=(0,min(.05,.010*s.D),min(.16,.035*s.D),min(.6,.09*s.D))[lod]
        s.rng=np.random.default_rng(zlib.crc32((seed or pid).encode())); s.nopart=0; s.keep=False; s.nobev=False; s.ao=True; s.tag=0
def prop(pid,pack,size,mount='floor',mass=1.,mat='metal',cat='street',rooms=(),lods=None,**kw):
    def d(f): REG[pid]=dict(id=pid,pack=pack,size=size,mount=mount,mass=mass,material=mat,category=cat,rooms=list(rooms),fn=f,lods=lods,**kw); ORDER.append(pid); return f
    return d
def build(pid,lod=0):
    global _K; r=REG[pid]; _K=Builder(pid,r['size'],lod,r.get('seed')); r['fn'](); k=_K; _K=None; return k
# ------------------------------------------------------------------ state helpers
def rng(): return _K.rng
def rnd(a=0.,b=1.): return float(_K.rng.uniform(a,b))
def L(): return _K.lod
def lod(*ls): return _K.lod in ls
def seg(n,mn=3): return max(mn,int(round(n*(1,.6,.36,.24)[_K.lod])))
def Tm(x=0,y=0,z=0): m=np.eye(4); m[:3,3]=(x,y,z); return m
def Rm(ax,deg):
    a=math.radians(deg); c,s=math.cos(a),math.sin(a); m=np.eye(4); i,j={'x':(1,2),'y':(2,0),'z':(0,1)}[ax]; m[i,i]=c; m[j,j]=c; m[i,j]=-s; m[j,i]=s; return m
def Sm(x,y=None,z=None): m=np.eye(4); m[0,0]=x; m[1,1]=x if y is None else y; m[2,2]=x if z is None else z; return m
@contextmanager
def at(x=0,y=0,z=0,ry=0,rx=0,rz=0,s=1,m=None):
    """translate, then rotate Y,X,Z, then scale (s scalar or tuple; negative mirrors)"""
    o=_K.M; T=Tm(x,y,z)
    if ry: T=T@Rm('y',ry)
    if rx: T=T@Rm('x',rx)
    if rz: T=T@Rm('z',rz)
    if s!=1: T=T@(Sm(*s) if isinstance(s,(tuple,list)) else Sm(s))
    if m is not None: T=T@m
    _K.M=o@T
    try: yield
    finally: _K.M=o
@contextmanager
def node(name,pivot=(0,0,0),parent='root',**info):
    """geometry inside goes to a separately movable node; pivot in current space.  info e.g. type='hinge',axis='y',range=(0,100)"""
    o=_K.node; p=(_K.M@np.array([*pivot,1.]))[:3]
    if name not in _K.nodes: _K.nodes[name]=dict(name=name,parent=parent,pivot=tuple(float(v) for v in p),**info)
    _K.node=name
    try: yield
    finally: _K.node=o
@contextmanager
def keep():
    o=_K.keep; _K.keep=True
    try: yield
    finally: _K.keep=o
@contextmanager
def bias(n):
    """build the enclosed parts n LOD steps coarser (background stock etc.)"""
    o=(_K.lod,_K.min); _K.lod=min(3,_K.lod+n); _K.min=(0,min(.05,.010*_K.D),min(.16,.035*_K.D),min(.6,.09*_K.D))[_K.lod] if n>1 else _K.min
    try: yield
    finally: _K.lod,_K.min=o
def light(pos,color=(1,.86,.7),lumens=800,dir=(0,-1,0),type='spot',angle=120,node=None,mat=None):
    if _K.lod==0:
        p=(_K.M@np.array([*pos,1.]))[:3]; d=_K.M[:3,:3]@np.array(dir,float); d/=np.linalg.norm(d)+1e-9
        _K.lights.append(dict(type=type,pos=[round(float(v),3) for v in p],dir=[round(float(v),3) for v in d],color=list(color),lumens=lumens,**({'angle':angle} if type=='spot' else {}),**({'node':node} if node else {}),**({'mat':mat} if mat else {})))
def cbox(x0,x1,y0,y1,z0,z1,ry=0):
    if _K.lod==0:
        c=(_K.M@np.array([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,1.]))[:3]; r=ry+math.degrees(math.atan2(_K.M[0,2],_K.M[2,2])); _K.colliders.append(dict(type='box',c=[round(float(v),3) for v in c],h=[round(abs(v)/2,3) for v in (x1-x0,y1-y0,z1-z0)],**({'yaw':round(math.radians(r),4)} if abs(r)>.01 else {})))
def ccyl(r,y0,y1,x=0,z=0,axis='y'):
    if _K.lod==0:
        c=(_K.M@np.array([x,(y0+y1)/2,z,1.] if axis=='y' else ([(y0+y1)/2,x,z,1.] if axis=='x' else [x,z,(y0+y1)/2,1.])))[:3]; _K.colliders.append(dict(type='cyl',c=[round(float(v),3) for v in c],r=round(r,3),hh=round((y1-y0)/2,3),axis=axis))
def chull(pts):
    if _K.lod==0:
        p=(_K.M@np.c_[np.array(pts,float),np.ones(len(pts))].T).T[:,:3]; _K.colliders.append(dict(type='hull',pts=[[round(float(v),3) for v in q] for q in p]))
def sup(y,x0,x1,z0,z1):
    """usable top surface"""
    if _K.lod==0:
        a=(_K.M@np.array([x0,y,z0,1.]))[:3]; b=(_K.M@np.array([x1,y,z1,1.]))[:3]; _K.sup.append([round(float(v),3) for v in (a[1],min(a[0],b[0]),max(a[0],b[0]),min(a[2],b[2]),max(a[2],b[2]))])
def pmat(m):
    b=1.; h=None
    if '*' in m: m,b=m.split('*'); b=float(b)
    if '#' in m: m,h=m.split('#')
    c=srgb(h) if h else np.ones(3); return m,np.clip(c*b,0,1)
def _uvo(*a):
    """texture offset of a part from its name and place: the same in every LOD, so bricks and grain do not jump"""
    h=zlib.crc32(f'{a[0]}/{a[1]}/{np.floor(a[2]/.0437+.5).astype(int).tolist()}'.encode()); return np.array([(h&65535)/65536,(h>>16)/65536])
def emit(mat,v,n,uv,f,bev=None,raw=False,uvo=True,vc=None):
    """uv in metres unless raw (atlas 0..1). bev: per-tri bool (bevel strip)"""
    k=_K; v=np.asarray(v,float); f=np.asarray(f,int).reshape(-1,3)
    if len(f)==0: return
    if isinstance(mat,tuple): mat,rect=mat
    name,col=pmat(mat); md=M.get(name); T=k.M; wv=v@T[:3,:3].T+T[:3,3]
    if not k.keep and k.min>0:
        d=np.linalg.norm(wv.max(0)-wv.min(0))
        if d<k.min: return
    A=T[:3,:3]; det=np.linalg.det(A); wn=np.asarray(n,float)@np.linalg.inv(A)
    wn/=np.maximum(np.linalg.norm(wn,axis=1,keepdims=True),1e-12)
    if det<0: f=f[:,[0,2,1]]
    uv=np.asarray(uv,float)
    if not raw:
        uv=uv*abs(det)**(1/3)/md.get('metres',1.)
        if uvo is True: k.rng.uniform(0,1,2); uv=uv+_uvo(name,k.node,(wv.max(0)+wv.min(0))/2)       # (the draw keeps the random layouts of older builds)
        elif uvo: uv=uv+np.asarray(uvo)
    else: k.rng.uniform(0,1,2)
    k.parts.append(dict(mat=name,node=k.node,v=wv,n=wn,uv=uv,f=f,col=np.tile(col,(len(v),1)) if vc is None else np.asarray(vc)*col,bev=np.zeros(len(f),bool) if bev is None else np.asarray(bev,bool),ao=k.ao,tag=k.tag))
# ------------------------------------------------------------------ 2-D helpers
def rrect(w,h,r,n=4,cx=0,cy=0):
    r=min(r,w/2-1e-5,h/2-1e-5); n=seg(n,1); o=[]
    for (sx,sy,a0) in ((1,-1,-90),(1,1,0),(-1,1,90),(-1,-1,180)):
        for i in range(n+1): a=math.radians(a0+90*i/n); o.append((cx+sx*(w/2-r)+r*math.cos(a),cy+sy*(h/2-r)+r*math.sin(a)))
    return o
def circ(r,n=24,cx=0,cy=0,ry=None,a0=0,mn=5): n=seg(n,mn); return [(cx+r*math.cos(2*PI*i/n+a0),cy+(ry or r)*math.sin(2*PI*i/n+a0)) for i in range(n)]
def arc(cx,cy,r,a0,a1,n=8,ry=None): n=seg(n,1); return [(cx+r*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+(ry or r)*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def cr(pts,n=6,closed=False):
    """Catmull-Rom through points (any dimension); n subdivisions per span at LOD0"""
    n=seg(n,1); P=np.asarray(pts,float); m=len(P); o=[]
    for i in range(m if closed else m-1):
        a,b,c,d=(P[(i-1)%m],P[i],P[(i+1)%m],P[(i+2)%m]) if closed else (P[max(i-1,0)],P[i],P[i+1],P[min(i+2,m-1)])
        for t in np.arange(n)/n: o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    if not closed: o.append(P[-1])
    return np.array(o)
def spl(a,b,g=True,cell=.45):
    d=b-a
    if _K.lod>0 or not g or d<.2: return np.array([a,b])
    e=min(.045,d*.18); n=max(1,int(math.ceil((d-2*e)/cell))); return np.concatenate([[a],np.linspace(a+e,b-e,n+1),[b]])
# ------------------------------------------------------------------ box
_F=[(0,1,(2,-1),(1,1)),(0,-1,(2,1),(1,1)),(1,1,(0,1),(2,-1)),(1,-1,(0,1),(2,1)),(2,1,(0,1),(1,1)),(2,-1,(0,-1),(1,1))]  # axis,sign,(uaxis,usign),(vaxis,vsign)
def box(mat,x0,x1,y0,y1,z0,z1,b=.003,bs=1,grain=None,skip='',g=True,cell=.45,uvo=True):
    """bevelled box by extents. skip: string of omitted faces from '+x-x+y-y+z-z'. grain: 'x|y|z' wood direction (default longest)"""
    lo=np.array([min(x0,x1),min(y0,y1),min(z0,z1)],float); hi=np.array([max(x0,x1),max(y0,y1),max(z0,z1)],float); d=hi-lo; k=_K
    if k.lod and b<(0,.007,.03,.09)[k.lod]: b=0
    if k.lod>1: bs=1
    b=min(b,d.min()*.49); md=M.get(pmat(mat)[0]); gr='xyz'.index(grain) if grain else (int(np.argmax(d)) if md.get('grain') else 1)
    sk={(('xyz'.index(skip[i+1])),1 if skip[i]=='+' else -1) for i in range(0,len(skip),2)}
    V=[];N=[];U=[];F=[];B=[]; nv=0
    S=[spl(lo[a]+b,hi[a]-b,g,cell) for a in range(3)]
    def uvf(P,ua,us,va,vs,ax):
        u=P[:,ua]*us; w=-P[:,va]*vs
        if gr==ua or (gr==ax and md.get('grain') and d[ua]>d[va]): u,w=w,-u
        return np.c_[u,w]
    for ax,s,(ua,us),(va,vs) in _F:
        if (ax,s) in sk: continue
        A,Bv=S[ua][::us],S[va][::vs]; P=np.zeros((len(A)*len(Bv),3)); P[:,ax]=hi[ax] if s>0 else lo[ax]; P[:,ua]=np.repeat(A,len(Bv)); P[:,va]=np.tile(Bv,len(A))
        V.append(P); n=np.zeros((len(P),3)); n[:,ax]=s; N.append(n); U.append(uvf(P,ua,us,va,vs,ax)); m=len(Bv)
        i=(np.arange(len(A)-1)[:,None]*m+np.arange(m-1)).ravel()+nv; q=np.c_[i,i+m,i+m+1,i,i+m+1,i+1].reshape(-1,3); F.append(q); B.append(np.zeros(len(q),bool)); nv+=len(P)
    if b>0:
        for a in range(3):            # 12 edges running along axis a
            p,q=(a+1)%3,(a+2)%3
            for sp in(1,-1):
                for sq in(1,-1):
                    if (p,sp) in sk or (q,sq) in sk: continue
                    T=S[a]; R=[]; Nn=[]
                    for i in range(bs+1):
                        t=i/bs; w=np.zeros(3); w[p]=(1-t)*sp; w[q]=t*sq; w/=np.linalg.norm(w); c=np.zeros(3); c[p]=(hi[p]-b) if sp>0 else lo[p]+b; c[q]=(hi[q]-b) if sq>0 else lo[q]+b
                        X=np.tile(c+b*w,(len(T),1)); X[:,a]=T; R.append(X); Nn.append(np.tile(w,(len(T),1)))
                    X=np.concatenate(R); V.append(X); N.append(np.concatenate(Nn)); f=[x for x in _F if x[0]==p and x[1]==sp][0]; U.append(uvf(X,*f[2],*f[3],p)); m=len(T)
                    i=(np.arange(bs)[:,None]*m+np.arange(m-1)).ravel()+nv; qd=np.c_[i,i+m,i+m+1,i,i+m+1,i+1].reshape(-1,3)
                    if sp*sq<0: qd=qd[:,[0,2,1]]
                    F.append(qd); B.append(np.ones(len(qd),bool)); nv+=len(X)
        if k.lod==0 or b>.02:
            for sx in(1,-1):
                for sy in(1,-1):
                    for sz in(1,-1):
                        if (0,sx) in sk or (1,sy) in sk or (2,sz) in sk: continue
                        s=np.array([sx,sy,sz]); c=np.where(s>0,hi-b,lo+b); pts=[]; ix={}
                        for i in range(bs+1):
                            for j in range(bs+1-i): w=np.array([bs-i-j,i,j],float)*s; ix[i,j]=len(pts); pts.append(w/np.linalg.norm(w))
                        W=np.array(pts); t=[]
                        for i in range(bs):
                            for j in range(bs-i):
                                t.append((ix[i,j],ix[i+1,j],ix[i,j+1]))
                                if i+j<bs-1: t.append((ix[i+1,j],ix[i+1,j+1],ix[i,j+1]))
                        t=np.array(t)+nv
                        if sx*sy*sz<0: t=t[:,[0,2,1]]
                        X=c+b*W; V.append(X); N.append(W); f=_F[0] if sx>0 else _F[1]; U.append(uvf(X,*f[2],*f[3],0)); F.append(t); B.append(np.ones(len(t),bool)); nv+=len(X)
    emit(mat,np.concatenate(V),np.concatenate(N),np.concatenate(U),np.concatenate(F),np.concatenate(B),uvo=uvo)
def cb(mat,cx,cy,cz,w,h,d,b=.003,**kw):
    """box by centre-x, bottom-y, centre-z and size"""
    box(mat,cx-w/2,cx+w/2,cy,cy+h,cz-d/2,cz+d/2,b,**kw)
# ------------------------------------------------------------------ generic strips
def _vn(P,closed,crease):
    """polyline points (n,2) -> list of (index, normal) pairs per segment end: returns per-segment start/end normals. normal=(dy,-dx) (right of travel)"""
    P=np.asarray(P,float); n=len(P); m=n if closed else n-1; d=P[(np.arange(m)+1)%n]-P[np.arange(m)]; l=np.linalg.norm(d,axis=1); sn=np.c_[d[:,1],-d[:,0]]/np.maximum(l,1e-12)[:,None]
    a=sn.copy(); b=sn.copy(); cc=math.cos(math.radians(crease))
    for i in range(m):
        j=(i+1)%m
        if j==0 and not closed: continue
        if l[i]<1e-9 or l[j]<1e-9: continue
        if (sn[i]@sn[j])>=cc:
            w=sn[i]*l[i]**2+sn[j]*l[j]**2; w/=max(np.linalg.norm(w),1e-12); b[i]=w; a[j]=w
    return a,b,l
def fat(n):
    """radius factor that gives an n-gon the mean width of its circle: coarse LODs of poles and rods must not get thinner"""
    return PI/(n*math.sin(PI/n)) if _K.lod and n>2 else 1.
def lathe(mat,prof,seg_=32,x=0,y=0,z=0,axis='y',crease=50,a0=0,a1=360,uvr=None,raw=None,mn=5,g=True,caps=False,uvo=True):
    """revolve profile [(r,h)] bottom->top (outside normals). raw=(u0,v0,u1,v1) maps u around / v along to an atlas rect. axis x|y|z ; starts at back seam"""
    P=np.asarray(prof,float); keep_=[0]+[i for i in range(1,len(P)) if np.abs(P[i]-P[i-1]).max()>1e-7]; P=P[keep_]
    if _K.lod==0 and g and raw is None:   # split long segments for AO
        Q=[P[0]]
        for i in range(1,len(P)):
            q,p=P[i-1],P[i]; l=np.linalg.norm(p-q)
            if l>.2 and max(p[0],q[0])>1e-6:
                t=(spl(0,l)[1:]/l)[:,None]; Q+=list(q+(p-q)*t)
            else: Q.append(p)
        P=np.array(Q)
    s=seg(seg_,mn); a,b,l=_vn(P,False,crease); full=abs(a1-a0)>=359.99; th=np.radians(np.linspace(a0,a1,s+1))-PI/2*(1 if full else 0)*0
    if full: th=th+PI  # seam at -Z (angle 0 = +Z)
    P=P*[fat(s) if full else 1.,1.]; rm=P[:,0].max(); cl=np.concatenate([[0],np.cumsum(l)]); tl=max(cl[-1],1e-9); V=[];N=[];U=[];F=[];nv=0
    md=M.get(pmat(mat)[0]) if not isinstance(mat,tuple) else {}
    ul=2*PI*rm*abs(a1-a0)/360
    if raw is None and full:
        me=md.get('metres',1.); w=ul/me; ul=(max(1,round(w)) if w>.6 else w)*me
    sn,cs=np.sin(th),np.cos(th); tt=np.linspace(0,1,s+1)
    for i in range(len(P)-1):
        if l[i]<1e-9: continue
        r0,h0=P[i]; r1,h1=P[i+1]; na,nb=a[i],b[i]
        X=np.concatenate([np.c_[r0*sn,np.full(s+1,h0),r0*cs],np.c_[r1*sn,np.full(s+1,h1),r1*cs]]); Nn=np.concatenate([np.c_[na[0]*sn,np.full(s+1,na[1]),na[0]*cs],np.c_[nb[0]*sn,np.full(s+1,nb[1]),nb[0]*cs]])
        if raw is not None: u0,v0,u1,v1=raw; Uu=np.concatenate([np.c_[u0+(u1-u0)*tt,np.full(s+1,v1+(v0-v1)*cl[i]/tl)],np.c_[u0+(u1-u0)*tt,np.full(s+1,v1+(v0-v1)*cl[i+1]/tl)]])
        elif abs(h1-h0)<.35*abs(r1-r0): Uu=np.c_[X[:,0],X[:,2]]     # flat-ish: planar map
        else: Uu=np.concatenate([np.c_[ul*tt,np.full(s+1,-cl[i])],np.c_[ul*tt,np.full(s+1,-cl[i+1])]])
        j=np.arange(s)+nv; f=[]
        if r0>1e-7: f.append(np.c_[j,j+1,j+s+2])
        if r1>1e-7: f.append(np.c_[j,j+s+2,j+s+1])
        V.append(X);N.append(Nn);U.append(Uu);F+=f; nv+=2*(s+1)
    V=np.concatenate(V);N=np.concatenate(N);U=np.concatenate(U);F=np.concatenate(F)
    if not full and caps:
        for t,sg in((0,-1),(-1,1)):
            e=np.array([(r*sn[t],h,r*cs[t]) for r,h in P]); nn=np.array([cs[t]*sg,0,-sn[t]*sg]); c=len(V); V=np.r_[V,e]; N=np.r_[N,np.tile(nn,(len(e),1))]; U=np.r_[U,P]; tr=earcut([tuple(p) for p in P]); tr=np.array(tr).reshape(-1,3); 
            pa=np.cross(e[tr[:,1]]-e[tr[:,0]],e[tr[:,2]]-e[tr[:,0]])@nn; tr[pa<0]=tr[pa<0][:,[0,2,1]]; F=np.r_[F,tr+c]
    if axis=='x': R=np.array([[0,1,0],[0,0,1],[1,0,0]],float)  # local y->x, z->y, x->z
    elif axis=='z': R=np.array([[1,0,0],[0,0,-1],[0,1,0]],float).T.T; R=np.array([[1,0,0],[0,0,-1],[0,1,0]],float)  # y->z, z->-y
    else: R=np.eye(3)
    V=V@R.T+np.array([x,y,z]); N=N@R.T
    emit(mat,V,N,U,F,raw=raw is not None,uvo=uvo)
def cyl(mat,r,y0,y1,x=0,z=0,axis='y',s=24,b=.003,r2=None,cap='both',raw=None,mn=5,g=True,crease=50):
    """solid (bevelled) cylinder / cone from y0 to y1 along axis; x,z = the other two coordinates (for axis x: x->y,z->z ; axis z: x->x, z->y)"""
    r2=r if r2 is None else r2; h=y1-y0
    if _K.lod and b<(0,.006,.03,.09)[_K.lod]: b=0
    b=min(b,h*.45,max(min(r,r2)*.6,1e-6)); P=[]
    if cap in('both','bot'): P+=[(0,0),(r-b,0)]
    P+=[(r,b if cap in('both','bot') else 0),(r2,h-(b if cap in('both','top') else 0))]
    if cap in('both','top'): P+=[(r2-b,h),(0,h)]
    o=(x,y0,z) if axis=='y' else ((y0,x,z) if axis=='x' else (x,z,y0))
    lathe(mat,P,s,*o,axis=axis,crease=crease,raw=raw,mn=mn,g=g)
def sphere(mat,r,x=0,y=0,z=0,s=24,sy=1,sx=1,sz=1,a0=-90,a1=90,n=None):
    n=n or max(4,s//2); m=seg(n,3); P=[(max(0,r*math.cos(math.radians(a0+(a1-a0)*i/m))),r*math.sin(math.radians(a0+(a1-a0)*i/m))) for i in range(m+1)]
    with at(x,y,z,s=(sx,sy,sz)): lathe(mat,P,s,crease=80,g=False)
# ------------------------------------------------------------------ sweeps
def fillet(pts,r,n=4,closed=False):
    P=[np.asarray(p,float) for p in pts]; m=len(P); n=seg(n,1); o=[]
    for i in range(m):
        if not closed and i in(0,m-1): o.append(P[i]); continue
        a,b,c=P[(i-1)%m],P[i],P[(i+1)%m]; u=a-b; w=c-b; lu,lw=np.linalg.norm(u),np.linalg.norm(w); u/=lu; w/=lw; ca=np.clip(u@w,-1,1); an=math.acos(ca)
        if an>PI-.02 or r<=0: o.append(b); continue
        t=min(r/math.tan(an/2),lu*.499,lw*.499); rr=t*math.tan(an/2); bis=(u+w); bis/=np.linalg.norm(bis); c0=b+bis*rr/math.sin(an/2); s=b+u*t-c0; e=b+w*t-c0; om=PI-an
        for j in range(n+1): q=j/n; o.append(c0+(s*math.sin((1-q)*om)+e*math.sin(q*om))/math.sin(om))
    return np.array(o)
def tube(mat,pts,r=.01,s=8,fil=0,fs=4,closed=False,caps=True,sec=None,up=None,crease=50,rs=None,mn=3,g=True,uvo=True,twist=0,raw=None,ruv=False):
    """sweep a circle (radius r, or rs = radius multiplier per point) or 2-D section `sec` [(a,b)] along a 3-D path, with filleted corners"""
    P=fillet(pts,fil,fs,closed) if fil else np.asarray(pts,float)
    if _K.lod==0 and g and not closed and rs is None and raw is None:
        Q=[P[0]]
        for i in range(1,len(P)):
            l=np.linalg.norm(P[i]-P[i-1])
            if l>.25: Q+=list(P[i-1]+(P[i]-P[i-1])*((spl(0,l)[1:]/l)[:,None]))
            else: Q.append(P[i])
        P=np.array(Q)
    n=len(P)
    if closed: D=np.roll(P,-1,0)-np.roll(P,1,0)
    else: D=np.gradient(P,axis=0)
    # mitre: use bisector direction from unit segment dirs
    sd=np.diff(np.r_[P,P[:1]] if closed else P,axis=0); sd/=np.maximum(np.linalg.norm(sd,axis=1,keepdims=True),1e-12)
    if closed: D=sd+np.roll(sd,1,0)
    else: D=np.r_[sd[:1],sd[1:]+sd[:-1],sd[-1:]]
    D/=np.maximum(np.linalg.norm(D,axis=1,keepdims=True),1e-12)
    u=np.array(up,float) if up is not None else (np.array([0,1.,0]) if abs(D[0][1])<.9 else np.array([0,0,1.]))
    A=np.zeros((n,3)); a=u-D[0]*(u@D[0]); a/=np.linalg.norm(a); A[0]=a
    for i in range(1,n):
        if up is not None: a=u-D[i]*(u@D[i]); 
        else:
            v=np.cross(D[i-1],D[i]); c=D[i-1]@D[i]; a=A[i-1]; a=a+np.cross(v,a)+np.cross(v,np.cross(v,a))/(1+c) if c>-.999 else a; a=a-D[i]*(a@D[i])
        A[i]=a/max(np.linalg.norm(a),1e-12)
    Bn=np.cross(A,D)     # (Bn, A, D) right-handed: Bn x A = D
    if twist:
        t=np.radians(np.linspace(0,twist,n)); A,Bn=A*np.cos(t)[:,None]+Bn*np.sin(t)[:,None],Bn*np.cos(t)[:,None]-A*np.sin(t)[:,None]
    if sec is None: k=seg(s,mn); S=np.array([(math.cos(2*PI*i/k),math.sin(2*PI*i/k)) for i in range(k)]); S=S*(r if rs is None else 1)*fat(k); cre=180
    else: S=np.asarray(sec,float); k=len(S); cre=crease
    # outward normals for CCW section
    na,nb,sl=_vn(S,True,cre); cs=np.concatenate([[0],np.cumsum(sl)]); lp=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(np.r_[P,P[:1]] if closed else P,axis=0),axis=1))])
    m=n+1 if closed else n; ii=np.arange(m)%n; V=[];N=[];U=[];F=[];nv=0
    # mitre scale: keep section size at corners
    msc=np.ones(n)
    for i in range(n):
        q=sd[i%len(sd)] if (closed or i<n-1) else sd[-1]; msc[i]=1/max(.35,abs(D[i]@q))
    R=np.ones(n) if rs is None else np.asarray(rs,float)
    if rs is not None and sec is None: S=S; 
    for j in range(k):
        p0,p1=S[j],S[(j+1)%k]
        def pt(p):
            return P[ii]+(Bn[ii]*p[0]+A[ii]*p[1])*R[ii][:,None]
        X0,X1=pt(p0),pt(p1); n0=Bn[ii]*na[j][0]+A[ii]*na[j][1]; n1=Bn[ii]*nb[j][0]+A[ii]*nb[j][1]
        V+=[X0,X1];N+=[n0,n1]
        if raw is None: U+=[np.c_[np.full(m,cs[j]),-lp[:m]],np.c_[np.full(m,cs[j+1]),-lp[:m]]]
        else:
            u0,v0,u1,v1=raw; U+=[np.c_[np.full(m,u0+(u1-u0)*cs[j]/cs[-1]),v1+(v0-v1)*lp[:m]/lp[-1]],np.c_[np.full(m,u0+(u1-u0)*cs[j+1]/cs[-1]),v1+(v0-v1)*lp[:m]/lp[-1]]]
        i=np.arange(m-1)+nv; F+=[np.c_[i,i+m,i+m+1],np.c_[i,i+m+1,i+1]]; nv+=2*m
    # corner widening for mitred (unfilleted) sharp bends is skipped: use fil for visible bends
    if caps and not closed:
        t=np.array(earcut([tuple(p) for p in S])).reshape(-1,3)
        for e,sg in((0,-1),(n-1,1)):
            X=P[e]+(Bn[e]*S[:,:1]+A[e]*S[:,1:])*R[e]; V.append(X); N.append(np.tile(D[e]*sg,(k,1))); U.append(S if raw is None else np.tile([raw[0],raw[1]],(k,1))); F.append((t if sg>0 else t[:,[0,2,1]])+nv); nv+=k
    V=np.concatenate(V);N=np.concatenate(N);F=np.concatenate(F)
    # make sure faces agree with normals
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); bad=(fn*N[F].sum(1)).sum(1)<0; F[bad]=F[bad][:,[0,2,1]]
    U=np.concatenate(U)
    if ruv: U=np.c_[-U[:,1],U[:,0]]
    emit(mat,V,N,U,F,raw=raw is not None,uvo=uvo)
def rod(mat,p0,p1,r,s=8,b=0,r2=None,mn=3,caps=True):
    p0=np.asarray(p0,float);p1=np.asarray(p1,float); tube(mat,[p0,p1],r,s,mn=mn,caps=caps,rs=None if r2 is None else [r,r2]) if r2 is None else _cone(mat,p0,p1,r,r2,s,caps,mn)
def _cone(mat,p0,p1,r,r2,s,caps,mn):
    d=p1-p0; h=np.linalg.norm(d); d/=h; a=np.array([0,1.,0]); v=np.cross(a,d); c=a@d
    R=np.eye(3) if c>.99999 else (np.diag([1.,-1.,-1.]) if c<-.99999 else np.eye(3)+_sk(v)+_sk(v)@_sk(v)/(1+c)); m=np.eye(4); m[:3,:3]=R; m[:3,3]=p0
    with at(m=m): lathe(mat,([(0,0)] if caps else [])+[(r,0),(r2,h)]+([(0,h)] if caps else []),s,mn=mn)
def _sk(v): return np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]])
def sqtube(mat,pts,w,h=None,r=.002,fil=0,fs=3,up=None,closed=False,caps=True,**kw):
    """rectangular hollow-section style tube"""
    h=h or w; tube(mat,pts,sec=rrect(w,h,r,1) if _K.lod==0 and r>0 else [(w/2,-h/2),(w/2,h/2),(-w/2,h/2),(-w/2,-h/2)],fil=fil,fs=fs,up=up,closed=closed,caps=caps,**kw)
# ------------------------------------------------------------------ prism
def earcut(poly,holes=()):
    P=np.array([p for r in (poly,*holes) for p in r],np.float64); ends=np.cumsum([len(r) for r in (poly,*holes)]).astype(np.uint32)
    try:
        import mapbox_earcut as me; return me.triangulate_float64(P,ends)
    except ImportError:
        from mathutils.geometry import tessellate_polygon; from mathutils import Vector
        return np.array(tessellate_polygon([[Vector((*p,0)) for p in r] for r in (poly,*holes)])).ravel()
def _area(P): P=np.asarray(P,float); return .5*float(np.sum(P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]))
def _inset(P,b):
    """mitre offset inwards for a CCW polygon (outwards for CW = holes)"""
    P=np.asarray(P,float); d1=P-np.roll(P,1,0); d2=np.roll(P,-1,0)-P; d1/=np.maximum(np.linalg.norm(d1,axis=1,keepdims=True),1e-12); d2/=np.maximum(np.linalg.norm(d2,axis=1,keepdims=True),1e-12)
    n1=np.c_[-d1[:,1],d1[:,0]]; n2=np.c_[-d2[:,1],d2[:,0]]; m=n1+n2; q=np.maximum((m*n1).sum(1),.35); return P+m/q[:,None]*b
_PL={'xy':np.eye(3),'xz':np.array([[1,0,0],[0,0,1],[0,1,0]],float),'zy':np.array([[0,0,1],[0,1,0],[1,0,0]],float)}
def prism(mat,poly,t0,t1,plane='xy',b=.002,holes=(),crease=40,o=(0,0,0),sides=True,capmat=None,front=None,ends='both'):
    """extrude polygon. plane 'xy' -> along z, 'xz' (a=x,b=z) -> along y, 'zy' (a=z,b=y) -> along x.  front='atlas:item' maps the +t cap to an atlas picture (over the polygon's bounding box; ('key',(a0,b0,a1,b1)) for an explicit box). capmat = other tile material for the caps"""
    poly=[tuple(map(float,p)) for p in poly]
    if _area(poly)<0: poly=poly[::-1]
    hs=[[tuple(map(float,p)) for p in h] for h in holes]; hs=[h[::-1] if _area(h)>0 else h for h in hs]
    if _K.lod and b<(0,.008,.03,.09)[_K.lod]: b=0
    b=min(b,(t1-t0)*.45); V=[];N=[];U=[];F=[];Bv=[];nv=0; rings=[np.array(poly)]+[np.array(h) for h in hs]; ins=[_inset(r,b) for r in rings] if b>0 else rings
    tri=np.array(earcut([tuple(p) for p in ins[0]],[[tuple(p) for p in r] for r in ins[1:]])).reshape(-1,3); C=np.concatenate(ins)
    a=C[tri]; ar=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,2,0]-a[:,0,0])*(a[:,1,1]-a[:,0,1]); tri[ar<0]=tri[ar<0][:,[0,2,1]]
    caps=[]
    for t,sg in((t0,-1),(t1,1)):
        if ends!='both' and ((ends=='+')!=(sg>0)): continue
        X=np.c_[C,np.full(len(C),t)]; n=np.tile([0,0,sg],(len(C),1)); f=(tri if sg>0 else tri[:,[0,2,1]])
        if capmat or front:
            if front and sg>0:
                key,bb=front if isinstance(front,tuple) else (front,(*np.min(poly,0),*np.max(poly,0))); (a0,b0,a1,b1)=bb; fm,(u0,v0,u1,v1)=rect(key); uv=np.c_[u0+(C[:,0]-a0)/(a1-a0)*(u1-u0),v1+(C[:,1]-b0)/(b1-b0)*(v0-v1)]; caps.append((fm,X,n,uv,f,True)); continue
            if capmat: caps.append((capmat,X,n,np.c_[C[:,0]*sg,-C[:,1]],f,False)); continue
        V.append(X);N.append(n);U.append(np.c_[C[:,0]*sg,-C[:,1]]);F.append(f+nv);Bv.append(np.zeros(len(f),bool));nv+=len(C)
    if sides:
        T=spl(t0+b,t1-b); mt=len(T)
        for r,rin in zip(rings,ins):
            na,nb,l=_vn(r,True,crease); cl=np.concatenate([[0],np.cumsum(l)]); m=len(r)
            for i in range(m):
                p,q=r[i],r[(i+1)%m]
                if l[i]<1e-9: continue
                X=np.r_[np.c_[np.tile(p,(mt,1)),T],np.c_[np.tile(q,(mt,1)),T]]; n=np.r_[np.tile([*na[i],0],(mt,1)),np.tile([*nb[i],0],(mt,1))]; V.append(X);N.append(n);U.append(np.r_[np.c_[np.full(mt,cl[i]),-T],np.c_[np.full(mt,cl[i+1]),-T]])
                j=np.arange(mt-1)+nv; f=np.r_[np.c_[j,j+mt,j+mt+1],np.c_[j,j+mt+1,j+1]]; F.append(f);Bv.append(np.zeros(len(f),bool));nv+=2*mt
                if b>0:
                    for tt,cc,sg in((t0+b,t0,-1),(t1-b,t1,1)):
                        if ends!='both' and ((ends=='+')!=(sg>0)): continue
                        X=np.array([[*p,tt],[*q,tt],[*rin[(i+1)%m],cc],[*rin[i],cc]]); V.append(X); N.append(np.array([[*na[i],0],[*nb[i],0],[0,0,sg],[0,0,sg]],float)); U.append(np.array([[cl[i],-tt],[cl[i+1],-tt],[cl[i+1],-cc-sg*b*.4],[cl[i],-cc-sg*b*.4]])); f=np.array([[0,1,2],[0,2,3]]) if sg>0 else np.array([[0,2,1],[0,3,2]]); F.append(f+nv);Bv.append(np.ones(2,bool));nv+=4
    R=_PL[plane]; o=np.asarray(o,float); P=np.eye(4); P[:3,:3]=R; P[:3,3]=o
    with at(m=P):
        if V: emit(mat,np.concatenate(V),np.concatenate(N),np.concatenate(U),np.concatenate(F),np.concatenate(Bv))
        for c in caps: emit(c[0],c[1],c[2],c[3],c[4],raw=c[5])
# ------------------------------------------------------------------ surfaces
def mnormals(V,F):
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); n=np.zeros_like(V)
    for i in range(3): np.add.at(n,F[:,i],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def grid_f(a,b,o=0): i=(np.arange(a-1)[:,None]*b+np.arange(b-1)).ravel()+o; return np.r_[np.c_[i,i+b,i+b+1],np.c_[i,i+b+1,i+1]]
def surf(mat,fn,nu,nv,thick=0,uvs=None,raw=None,closed_u=False,flip=False,vc=None,mn=2,two=False,rim=True,exact=False):
    """parametric surface fn(U,V)->(x,y,z) arrays, U,V in 0..1. thick>0 -> closed shell offset inwards. front normal = dP/du x dP/dv"""
    if not exact: nu,nv=seg(nu,mn),seg(nv,mn)
    uu,vv=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1),indexing='ij'); X=np.stack(np.broadcast_arrays(*fn(uu,vv)),-1).astype(float); a,b=nu+1,nv+1
    e=1e-3; du=np.stack(np.broadcast_arrays(*fn(np.clip(uu+e,0,1),vv)),-1)-np.stack(np.broadcast_arrays(*fn(np.clip(uu-e,0,1),vv)),-1); dv=np.stack(np.broadcast_arrays(*fn(uu,np.clip(vv+e,0,1))),-1)-np.stack(np.broadcast_arrays(*fn(uu,np.clip(vv-e,0,1))),-1)
    n=np.cross(du,dv).reshape(-1,3); ln=np.linalg.norm(n,axis=1); V=X.reshape(-1,3); F=grid_f(a,b); mn_=mnormals(V,F); n=np.where((ln>1e-10)[:,None],n/np.maximum(ln,1e-12)[:,None],mn_)
    if flip: n=-n; F=F[:,[0,2,1]]
    if raw is not None: u0,v0,u1,v1=raw; uv=np.c_[u0+(u1-u0)*uu.ravel(),v1+(v0-v1)*vv.ravel()]
    elif uvs: uv=np.c_[uu.ravel()*uvs[0],-vv.ravel()*uvs[1]]
    else:
        lu=np.linalg.norm(np.diff(X,axis=0),axis=2).sum(0).mean(); lv=np.linalg.norm(np.diff(X,axis=1),axis=2).sum(1).mean(); uv=np.c_[uu.ravel()*lu,-vv.ravel()*lv]
    c=None if vc is None else np.asarray(vc(uu,vv)).reshape(-1,3)
    if thick or two:
        V2=V-n*max(thick,.0008); m=len(V); Vs=[V,V2];Ns=[n,-n];Us=[uv,uv];Fs=[F,F[:,[0,2,1]]+m];o=2*m
        if thick and rim:
            I=np.arange(a*b).reshape(a,b); loop=np.r_[I[:,0],I[-1,1:],I[::-1,-1][1:],I[0,::-1][1:]] if not closed_u else None
            loops=[loop] if loop is not None else [I[:,0],I[::-1,-1]]
            for lp in loops:
                p=V[lp];q=V2[lp];d=np.gradient(p,axis=0);rn=np.cross(d,n[lp]); rn/=np.maximum(np.linalg.norm(rn,axis=1,keepdims=True),1e-12)
                if flip: rn=-rn
                k=len(lp);Vs+=[p,q];Ns+=[rn,rn];Us+=[uv[lp],uv[lp]];j=np.arange(k-1)+o;f=np.r_[np.c_[j,j+k,j+k+1],np.c_[j,j+k+1,j+1]];Fs.append(f);o+=2*k
        V=np.concatenate(Vs);n=np.concatenate(Ns);uv=np.concatenate(Us);F=np.concatenate(Fs)
        fnn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);bad=(fnn*n[F].sum(1)).sum(1)<0;F[bad]=F[bad][:,[0,2,1]]
        if c is not None: c=np.r_[c,c,*([c[lp] for lp in loops for _ in(0,1)] if thick and rim else [])]
    emit(mat,V,n,uv,F,raw=raw is not None,vc=c)
def loft(mat,secs,cap0=True,cap1=True,crease=180,raw=None,g=False,uvm=None):
    """skin closed rings: secs (m,n,3), rings counter-clockwise seen from the end (last ring) side"""
    S=np.asarray(secs,float); m,n=S.shape[:2]; 
    V=np.concatenate([S,S[:,:1]],1); a,b=m,n+1; X=V.reshape(-1,3); F=grid_f(a,b); F=F[:,[0,2,1]]
    if crease>=180:
        N=np.zeros_like(X); fn=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]])
        for i in range(3): np.add.at(N,F[:,i],fn)
        N=N.reshape(a,b,3); s=N[:,0]+N[:,-1]; N[:,0]=s;N[:,-1]=s
        for e in(0,-1):
            if np.ptp(S[e],axis=0).max()<1e-6: N[e]=N[e].sum(0)
        N=N.reshape(-1,3); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
    lu=np.concatenate([np.zeros((m,1)),np.cumsum(np.linalg.norm(np.diff(V,axis=1),axis=2),1)],1); lv=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(S,axis=0),axis=2).mean(1))]); mu=lu[:,-1].max()
    if raw is None: uv=np.c_[(lu/np.maximum(lu[:,-1:],1e-9)*mu).ravel(),-np.repeat(lv,b)]
    else: u0,v0,u1,v1=raw; uv=np.c_[(u0+(u1-u0)*lu/np.maximum(lu[:,-1:],1e-9)).ravel(),v1+(v0-v1)*np.repeat(lv,b)/lv[-1]]
    if crease<180:
        tri=X[F]; fn=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]); X=tri.reshape(-1,3); uv=uv[F].reshape(-1,2); N=np.repeat(fn/np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-12),3,0); F=np.arange(len(X)).reshape(-1,3)
    emit(mat,X,N,uv,F,raw=raw is not None)
    for e,on,sg in((0,cap0,-1),(-1,cap1,1)):
        if on and np.ptp(S[e],axis=0).max()>1e-6:
            r=S[e]; c=r.mean(0); nn=np.zeros(3)
            for i in range(n): nn+=np.cross(r[i]-c,r[(i+1)%n]-c)
            nn/=np.linalg.norm(nn); 
            d=(S[-1].mean(0)-S[0].mean(0))*sg
            if nn@d<0: nn=-nn
            ax=np.cross(nn,[0,1,0] if abs(nn[1])<.9 else [1,0,0]); ax/=np.linalg.norm(ax); ay=np.cross(nn,ax); p2=np.c_[r@ax,r@ay]; t=np.array(earcut([tuple(p) for p in p2])).reshape(-1,3)
            fn=np.cross(r[t[:,1]]-r[t[:,0]],r[t[:,2]]-r[t[:,0]])@nn; t[fn<0]=t[fn<0][:,[0,2,1]]; emit(mat,r,np.tile(nn,(n,1)),p2 if raw is None else np.tile([[raw[0],raw[1]]],(n,1)),t,raw=raw is not None)
def cushion(mat,w,h,d,x=0,y=0,z=0,p=5,puff=.12,n=10,wr=.0,seam=None,sag=0,seed=0,pz=None):
    """soft box: width x, height y, depth z, centre-bottom at x,y,z. p = squareness, puff = crown on top/bottom, wr = wrinkle amplitude (m), seam=mat for piping"""
    n=seg(n,3); V=[];F=[];o=0; t=np.linspace(-1,1,n+1); t=np.sign(t)*np.abs(t)**.8; a,b=np.meshgrid(t,t,indexing='ij'); a=a.ravel();b=b.ravel(); one=np.ones_like(a); fs=grid_f(n+1,n+1)
    C=[np.c_[one,a,b],np.c_[-one,b,a],np.c_[a,one,-b],np.c_[a,-one,b],np.c_[a,b,one],np.c_[b,a,-one]]
    X=np.concatenate(C); F=np.concatenate([fs+i*(n+1)**2 for i in range(6)]); q=np.sum(np.abs(X)**p,1)**(1/p); Y=X/q[:,None]
    cx=np.clip(1-Y[:,0]**2,0,1);cz=np.clip(1-Y[:,2]**2,0,1); H=np.sign(Y[:,1])*np.abs(Y[:,1])*(1+puff*2*(cx*cz)**.7)
    V=np.c_[Y[:,0]*w/2,H*h/2/(1+puff*2)*(1+puff*.7),Y[:,2]*d/2]
    if wr and _K.lod<2:
        r=np.random.default_rng(seed+7); D=np.zeros(len(V))
        for i in range(7): k=r.normal(size=3)*r.uniform(6,22)/max(w,d); D+=np.sin(V@k+r.uniform(0,6))**2*r.uniform(.3,1)
        V+=(Y/np.linalg.norm(Y,axis=1,keepdims=True))*((D/4-.5)*wr)[:,None]
    if sag: V[:,1]-=sag*cx*cz*(Y[:,1]>0)
    # weld for normals
    key=np.round(V/1e-5).astype(np.int64); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); Fw=inv[F]; Nw=mnormals(V[ix],Fw)
    if (np.einsum('ij,ij->i',Nw,V[ix]-V.mean(0))).mean()<0: F=F[:,[0,2,1]]; Nw=-Nw
    N=Nw[inv]; ab=np.repeat([0,0,1,1,2,2],(n+1)**2); uv=np.where((ab==0)[:,None],np.c_[V[:,2],-V[:,1]],np.where((ab==1)[:,None],np.c_[V[:,0],V[:,2]],np.c_[V[:,0],-V[:,1]]))
    emit(mat,V+np.array([x,y+h/2,z]),N,uv,F)
    if seam and _K.lod<2:
        th=np.linspace(0,2*PI,seg(40,12),endpoint=False); c,s=np.cos(th),np.sin(th); q=(np.abs(c)**p+np.abs(s)**p)**(1/p); 
        for sg in (1,-1): tube(seam,np.c_[x+c/q*w/2*.985,np.full(len(th),y+h/2+sg*h*.36),z+s/q*d/2*.985],.004,5,closed=True)
# ------------------------------------------------------------------ implicit surfaces
class S:
    """tiny SDF library: functions take P (n,3)"""
    @staticmethod
    def sph(c,r): c=np.array(c,float); return lambda P: np.linalg.norm(P-c,axis=1)-r
    @staticmethod
    def ell(c,r,R=None):
        c=np.array(c,float); r=np.array(r,float)
        def f(P): q=P-c; q=q if R is None else q@R; k0=np.linalg.norm(q/r,axis=1); k1=np.linalg.norm(q/r**2,axis=1); return k0*(k0-1)/np.maximum(k1,1e-9)
        return f
    @staticmethod
    def cap(a,b,r1,r2=None):
        a=np.array(a,float);b=np.array(b,float);r2=r1 if r2 is None else r2; ba=b-a; l=ba@ba
        def f(P): pa=P-a; h=np.clip(pa@ba/l,0,1); return np.linalg.norm(pa-h[:,None]*ba,axis=1)-(r1+(r2-r1)*h)
        return f
    @staticmethod
    def box(c,h,r=0,R=None):
        c=np.array(c,float);h=np.array(h,float)-r
        def f(P): q=P-c; q=q if R is None else q@R; q=np.abs(q)-h; return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
        return f
    @staticmethod
    def cyl(c,r,h,ax=1,rd=0):
        c=np.array(c,float); o=[i for i in range(3) if i!=ax]
        def f(P): q=P-c; d=np.c_[np.linalg.norm(q[:,o],axis=1)-r+rd,np.abs(q[:,ax])-h+rd]; return np.linalg.norm(np.maximum(d,0),axis=1)+np.minimum(d.max(1),0)-rd
        return f
    @staticmethod
    def tor(c,R,r,ax=1):
        c=np.array(c,float); o=[i for i in range(3) if i!=ax]
        def f(P): q=P-c; return np.hypot(np.linalg.norm(q[:,o],axis=1)-R,q[:,ax])-r
        return f
    @staticmethod
    def path(pts,rs):
        pts=[np.array(p,float) for p in pts]; rs=rs if hasattr(rs,'__len__') else [rs]*len(pts); fs=[S.cap(pts[i],pts[i+1],rs[i],rs[i+1]) for i in range(len(pts)-1)]
        return lambda P: np.min([f(P) for f in fs],0)
    @staticmethod
    def u(*fs,k=0):
        def f(P):
            d=fs[0](P)
            for g in fs[1:]:
                e=g(P)
                if k: h=np.maximum(k-np.abs(d-e),0)/k; d=np.minimum(d,e)-h*h*k*.25
                else: d=np.minimum(d,e)
            return d
        return f
    @staticmethod
    def sub(a,*bs,k=0):
        def f(P):
            d=a(P)
            for g in bs:
                e=-g(P)
                if k: h=np.maximum(k-np.abs(d-e),0)/k; d=np.maximum(d,e)+h*h*k*.25
                else: d=np.maximum(d,e)
            return d
        return f
    @staticmethod
    def inter(a,b): return lambda P: np.maximum(a(P),b(P))
    @staticmethod
    def shell(a,t): return lambda P: np.abs(a(P)+t/2)-t/2
    @staticmethod
    def disp(a,fn): return lambda P: a(P)+fn(P)
_SDF={}
def sdf(mat,f,lo,hi,res=.01,tris=1500,key=None,uv='tri',vcf=None,thin=False):
    """polygonise implicit surface; tris = LOD0 target (scaled for other LODs). normals from the field gradient. key caches the dense mesh between LODs"""
    from skimage.measure import marching_cubes; import fast_simplification as fsm
    lo=np.array(lo,float);hi=np.array(hi,float); ck=(_K.id,key)
    if key and ck in _SDF: V,F=_SDF[ck]
    else:
        n=np.ceil((hi-lo)/res).astype(int)+1; ax=[lo[i]+np.arange(n[i])*res for i in range(3)]; D=np.empty(n,np.float32)
        for i,xv in enumerate(ax[0]): yy,zz=np.meshgrid(ax[1],ax[2],indexing='ij'); D[i]=f(np.c_[np.full(yy.size,xv),yy.ravel(),zz.ravel()]).reshape(yy.shape)
        V,F,_,_=marching_cubes(D,0,spacing=(res,)*3); V=V+lo
        for _ in range(2): d=f(V); g=_grad(f,V,res*.5); V=V-g*np.clip(d,-res,res)[:,None]
        if key: _SDF[ck]=(V,F)
    t=int(tris*(1,.38,.13,.05)[_K.lod]); t=max(t,40)
    if len(F)>t and _K.lod and thin:       # quadrics with an error limit keep thin straps that the fast reducer folds away
        import meshoptimizer as mo; o=np.zeros(F.size,np.uint32); k_=mo.simplify(o,F.astype(np.uint32).ravel(),V.astype(np.float32),target_index_count=3*t,target_error=.08); F=o[:k_].reshape(-1,3).astype(int); u,inv=np.unique(F,return_inverse=True); V=V[u].astype(float); F=inv.reshape(-1,3)
    elif len(F)>t: V,F=fsm.simplify(V.astype(np.float32),F.astype(np.uint32),target_reduction=1-t/len(F),agg=4); V=V.astype(float); F=F.astype(int)
    N=_grad(f,V,res*.6); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); 
    if (np.einsum('ij,ij->i',fn,N[F].sum(1))).sum()<0: F=F[:,[0,2,1]]; fn=-fn
    lf=np.linalg.norm(fn,axis=1); ok=lf>1e-14; F=F[ok]; fn=fn[ok]/lf[ok][:,None]
    a=np.argmax(np.abs(fn)*np.array([1,1.0,1.02]),1); V2=V[F].reshape(-1,3);N2=N[F].reshape(-1,3);A=np.repeat(a,3); U=np.where((A==0)[:,None],np.c_[V2[:,2],-V2[:,1]],np.where((A==1)[:,None],np.c_[V2[:,0],V2[:,2]],np.c_[V2[:,0],-V2[:,1]]))
    # weld per chart axis
    kk=np.c_[np.round(V2/1e-6).astype(np.int64),A]; _,ix,inv=np.unique(kk,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); V=V2[ix]; emit(mat,V,N2[ix],U[ix],inv.reshape(-1,3),vc=None if vcf is None else vcf(V))
def _grad(f,V,e):
    g=np.c_[f(V+[e,0,0])-f(V-[e,0,0]),f(V+[0,e,0])-f(V-[0,e,0]),f(V+[0,0,e])-f(V-[0,0,e])]; return g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-12)
# ------------------------------------------------------------------ atlas pictures, text
def rect(key):
    """'atlas:item' -> (material name, (u0,v0,u1,v1))"""
    a,i=key.split(':',1); return a,M.atlas(a)[i]
def dq(key,c,w,h,n='+z',rot=0,off=.0008,sub=None,tint='',ux=None,uy=None,mirror=False,grid=1):
    """flat picture quad centred at c facing axis n (or vector n with uy up vector). key 'atlas:item' or a tile material"""
    if n in('+z','-z','+x','-x','+y','-y'): nn={'+z':(0,0,1),'-z':(0,0,-1),'+x':(1,0,0),'-x':(-1,0,0),'+y':(0,1,0),'-y':(0,-1,0)}[n]; up=(0,1,0) if n[1]!='y' else ((0,0,-1) if n=='+y' else (0,0,1))
    else: nn=n; up=uy or (0,1,0)
    nn=np.array(nn,float); nn/=np.linalg.norm(nn); up=np.array(uy if uy is not None else up,float); r=np.cross(up,nn); r/=np.linalg.norm(r); up=np.cross(nn,r)
    if rot: a=math.radians(rot); r,up=r*math.cos(a)+up*math.sin(a),up*math.cos(a)-r*math.sin(a)
    c=np.array(c,float)+nn*off
    if ':' in key: m,(u0,v0,u1,v1)=rect(key); raw=True
    else: m=key; u0,v0,u1,v1=0,0,w,h; raw=False
    if sub: a,b,cc,d=sub; u0,v0,u1,v1=u0+(u1-u0)*a,v0+(v1-v0)*b,u0+(u1-u0)*cc,v0+(v1-v0)*d
    if mirror: u0,u1=u1,u0
    if key.startswith(('em_screen:','em_ads:')) and _K.lod==0:
        T=_K.M; q=lambda v: [round(float(x),4) for x in v]; _K.info.setdefault('screens',[]).append(dict(key=key,c=q(T[:3,:3]@c+T[:3,3]),right=q(T[:3,:3]@(r*w/2)),up=q(T[:3,:3]@(up*h/2)),node=_K.node,uv=q((u0,v0,u1,v1))))
    V=np.array([c-r*w/2-up*h/2,c+r*w/2-up*h/2,c+r*w/2+up*h/2,c-r*w/2+up*h/2]); emit(m+tint,V,np.tile(nn,(4,1)),np.array([(u0,v1),(u1,v1),(u1,v0),(u0,v0)]),[[0,1,2],[0,2,3]],raw=raw)
def pbox(key,w,h,d,x=0,y=0,z=0,ry=0,b=0,side=None,top=None,back=None):
    """printed carton: atlas item holds front | side strip: items `key`, optional `key.s` (side) `key.t` (top)"""
    a,i=key.split(':',1); A=M.atlas(a); f=A[i]; sd=A.get(i+'.s',f); tp=A.get(i+'.t'); X=w/2;Z=d/2
    if tp is None: tp=(f[0],f[1],f[2],f[1]+(f[3]-f[1])*.12)
    c=[((X,0,1),[(-X,0,Z),(X,0,Z),(X,h,Z),(-X,h,Z)],(0,0,1),f),(0,[(X,0,-Z),(-X,0,-Z),(-X,h,-Z),(X,h,-Z)],(0,0,-1),f),(0,[(X,0,Z),(X,0,-Z),(X,h,-Z),(X,h,Z)],(1,0,0),sd),(0,[(-X,0,-Z),(-X,0,Z),(-X,h,Z),(-X,h,-Z)],(-1,0,0),sd),(0,[(-X,h,Z),(X,h,Z),(X,h,-Z),(-X,h,-Z)],(0,1,0),tp)]
    V=[];N=[];U=[];F=[]
    for j,(_,q,n,(u0,v0,u1,v1)) in enumerate(c): V+=q;N+=[n]*4;U+=[(u0,v1),(u1,v1),(u1,v0),(u0,v0)];F+=[(j*4,j*4+1,j*4+2),(j*4,j*4+2,j*4+3)]
    with at(x,y,z,ry=ry): emit(a,V,N,U,F,raw=True)
_FONT={}
def glyphs(s,font,h):
    """text -> list of (outer,holes) polygons, width ; cap height = h"""
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen
    if font not in _FONT: _FONT[font]=TTFont(font)
    T=_FONT[font]; gs=T.getGlyphSet(); cm=T.getBestCmap(); ch=getattr(T['OS/2'],'sCapHeight',0) or T['head'].unitsPerEm*.7; k=h/ch; X=0; out=[]; n=seg(4 if h>.16 else 3 if h>.09 else 2 if h>.012 else 1,1)
    for c in s:
        g=cm.get(ord(c))
        if g is None: X+=T['head'].unitsPerEm*.3; continue
        p=DecomposingRecordingPen(gs); gs[g].draw(p); cs=[]; cur=[]
        for op,a in p.value:
            if op=='moveTo': cur=[a[0]]
            elif op=='lineTo': cur.append(a[0])
            elif op=='qCurveTo':
                if a[-1] is None: a=a[:-1]; m0=((a[-1][0]+a[0][0])/2,(a[-1][1]+a[0][1])/2); cur=[m0]; a=(*a,m0)      # contour without on-curve points
                pts=[cur[-1],*a]
                ctr=pts[1:-1]; end=pts[-1]; st=pts[0]
                for i,q in enumerate(ctr):
                    e=end if i==len(ctr)-1 else ((q[0]+ctr[i+1][0])/2,(q[1]+ctr[i+1][1])/2)
                    for t in np.arange(1,n+1)/n: cur.append(((1-t)**2*st[0]+2*t*(1-t)*q[0]+t*t*e[0],(1-t)**2*st[1]+2*t*(1-t)*q[1]+t*t*e[1]))
                    st=e
            elif op=='curveTo':
                s0=cur[-1]; q1,q2,e=a
                for t in np.arange(1,n+1)/n: cur.append(tuple((1-t)**3*s0[i]+3*t*(1-t)**2*q1[i]+3*t*t*(1-t)*q2[i]+t**3*e[i] for i in(0,1)))
            elif op in('closePath','endPath'):
                if len(cur)>2:
                    if np.hypot(cur[0][0]-cur[-1][0],cur[0][1]-cur[-1][1])<1e-6: cur=cur[:-1]
                    cs.append([((x+X)*k,y*k) for x,y in cur])
        X+=gs[g].width
        if cs:
            ar=[_area(c) for c in cs]; so=np.sign(ar[int(np.argmax(np.abs(ar)))])
            outs=[c for c,a in zip(cs,ar) if np.sign(a)==so]; hs=[c for c,a in zip(cs,ar) if np.sign(a)!=so]
            from shapely.geometry import Polygon,Point
            for o in outs: P=Polygon(o); out.append((o,[h for h in hs if P.contains(Point(h[0]))]))
    return out,X*k
def tagtext(s,x,y,z,h,col='#6a1f8a',font=None,n='+z',rot=0,mat='paint',sx=1):
    """flat painted lettering (graffiti / stencil) lying on a surface"""
    if _K.lod>1: return
    import fetch; G,w=glyphs(s,font or fetch.font('Permanent Marker'),h)
    with at(x,y,z,ry={'+z':0,'-z':180,'+x':90,'-x':-90}[n],rz=rot):
        for o,hs in G: prism(mat+col,[(p[0]*sx-w*sx/2,p[1]-h/2) for p in o],0,.0012,b=0,holes=[[(p[0]*sx-w*sx/2,p[1]-h/2) for p in h_] for h_ in hs],ends='+',sides=False)
def text(mat,s,h,depth=.01,x=0,y=0,z=0,font=None,align='c',b=0,plane='xy',sx=1):
    """raised letters on a plane facing +z; x,y = anchor (baseline), z = back"""
    import fetch; font=(font if '/' in font else fetch.font(font)) if font else fetch.font('Archivo Black'); G,w=glyphs(s,font,h); ox={'c':-w/2,'l':0,'r':-w}[align]
    with at(x,y,z,s=(sx,1,1)):
        far=_K.lod>=2; n0=len(_K.parts)      # far: painted letters, only the faces
        old=_K.keep; _K.keep=old or far
        for o,hs in G: prism(mat,[(p[0]+ox,p[1]) for p in o],0,depth,b=0 if far else b,holes=[[(p[0]+ox,p[1]) for p in h_] for h_ in hs],ends='+',sides=not far)
        _K.keep=old
        if far:
            for p in _K.parts[n0:]: p['fix']=True
# ------------------------------------------------------------------ small hardware & common shapes
def screw(mat,x,y,z,r=.004,n='z',s=1,hexa=False):
    """bolt/screw head protruding along axis n"""
    if _K.lod>0: return
    h=r*.6
    with at(x,y,z,rx=90 if n=='z' else 0,rz=-90 if n=='x' else 0):
        with at(s=(1,s,1)):
            if hexa: prism(mat,[(r*math.cos(i*PI/3),r*math.sin(i*PI/3)) for i in range(6)],0,h*1.4,'xz',b=r*.12)
            else: lathe(mat,[(r,0),(r*.92,h*.55),(r*.55,h*.95),(0,h)],10,crease=80)
def cable(mat,a,b,sag=.1,r=.005,s=5,n=10):
    a=np.asarray(a,float);b=np.asarray(b,float); t=np.linspace(0,1,seg(n,3)+1)[:,None]; p=a+(b-a)*t; p[:,1]-=(4*sag*t*(1-t))[:,0]; tube(mat,p,r,s,mn=3,g=False)
def wheel(tyre,rim,r,w,x,y,z,axis='x',hub=.35,spokes=0,s=28,tread=True):
    """simple wheel centred at x,y,z"""
    with at(x,y,z,ry=0 if axis=='x' else 90):
        t=r*.28; lathe(tyre,[(r-t,-w/2),(r-t*.25,-w/2),(r-t*.06,-w*.36),(r,-w*.2),(r,w*.2),(r-t*.06,w*.36),(r-t*.25,w/2),(r-t,w/2),(r-t,-w/2)],s,axis='x',crease=60,g=False)
        lathe(rim,[(r*.1,-w*.3),(r-t*1.1,-w*.42),(r-t,-w*.44),(r-t,w*.44),(r-t*1.1,w*.42),(r*hub,w*.25),(r*.1,w*.3),(0,w*.3)],s,axis='x',crease=35,g=False)
        lathe(rim,[(0,-w*.3),(r*.1,-w*.3)],s//2,axis='x',g=False)
def blade(mat,p0,dirv,l,w,curl=.3,n=7,up=(0,1,0),fold=.35):
    """strap leaf (agave, dracaena, flax): gutter section, smooth taper to a point, pale base and dry tip. One sheet, the leaf material is double-sided"""
    p0=np.asarray(p0,float);d=np.asarray(dirv,float);d/=np.linalg.norm(d); u=np.array(up,float); n=seg(n,2); r=np.cross(d,u); r/=np.linalg.norm(r)+1e-9; nn=np.cross(r,d); V=[];U=[];C=[]; J=np.linspace(-1,1,5 if _K.lod==0 and w>.045 else 3)
    P=p0.copy(); dd=d.copy()
    for i in range(n+1):
        t=i/n; ww=w*min(1,.60+1.3*t)*max(.02,1-t**2.6)**.8
        for q in J: V.append(P+r*ww/2*q+nn*fold*ww*.5*q*q); U.append(((q+1)/2*w,t*l)); k=.80+.28*t+.10*abs(q); C.append(np.array([1.30,1.25,.95])*k if t<.08 else (np.array([1.15,.92,.60])*k if t>.94 else np.array([1,1,1.])*k))
        dd=dd-u*curl/n; dd/=np.linalg.norm(dd); P=P+dd*l/n; nn=np.cross(r,dd)
    V=np.array(V); F=grid_f(n+1,len(J)); N=mnormals(V,F)
    if N[:,1].mean()<0: F=F[:,[0,2,1]];N=-N
    emit(mat,V,N,np.array(U),F,vc=np.array(C))
CUT=dict(bougain=('bo',2,.0),bract=('br',2,.0),twig=('sp',6,.0),oval=('ov',4,.12),heart=('he',3,.0),round=('ro',2,.0),dry=('dr',4,.0))
def leaves(mat,P,D,size,cols,w=.6,fold=.22,seed=0,jit=.25,shape='oval',thin=(1,.5,.2,.07)):
    """foliage, 4 tris per card (folded on the midrib). shape twig|bougain|bract|oval|heart|round|dry = alpha-cut scans of a_leaves (whole boxwood twigs for 'twig', bougainvillea shoots and bract sprays); 'diamond' = plain kite in material `mat`.
    P (n,3) base points, D (n,3) directions; LOD thins the count and enlarges the rest. Single leaves use the cheap kites from LOD2 on, twigs and sprays stay cut-outs"""
    if shape!='diamond' and mat=='leaf' and (_K.lod<2 or shape in('twig','bougain','bract')): return _cut(P,D,size,cols,w,fold,seed,jit,shape,thin)
    P=np.asarray(P,float);D=np.asarray(D,float); r=np.random.default_rng(seed); k=thin[_K.lod]; n=len(P); ix=r.permutation(n)[:max(4,int(n*k))]; P,D=P[ix],D[ix]; n=len(P); s=size*(1/ k)**.42*r.uniform(1-jit,1+jit,n)
    D=D/np.maximum(np.linalg.norm(D,axis=1,keepdims=True),1e-9); u=np.tile([0,1.,0],(n,1))+r.normal(0,.35,(n,3)); R=np.cross(D,u); R/=np.maximum(np.linalg.norm(R,axis=1,keepdims=True),1e-9); N=np.cross(R,D); s=s[:,None]
    a=P; m=P+D*s*.45-N*s*w*fold*.35; t=P+D*s-N*s*.10; l=P+D*s*.42-R*s*w*.5+N*s*w*fold*.5; q=P+D*s*.42+R*s*w*.5+N*s*w*fold*.5
    V=np.stack([a,l,m,q,t],1).reshape(-1,3); nl=np.cross(m-a,l-a); nl/=np.maximum(np.linalg.norm(nl,axis=1,keepdims=True),1e-12); nr=np.cross(q-a,m-a); nr/=np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-12); fl=np.where((nl*N).sum(1,keepdims=True)<0,-1,1); NN=N*.75+np.array([0,.25,0]); NN/=np.linalg.norm(NN,axis=1,keepdims=True); Ns=np.stack([NN,NN-R*.45,NN,NN+R*.45,NN],1).reshape(-1,3); Ns/=np.linalg.norm(Ns,axis=1,keepdims=True)
    o=np.arange(n)[:,None]*5; F=np.concatenate([o+np.array([[0,2,1]]),o+np.array([[0,3,2]]),o+np.array([[1,2,4]]),o+np.array([[2,3,4]])]); T=V[F]; g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); bad=(g*Ns[F].sum(1)).sum(1)<0; F[bad]=F[bad][:,[0,2,1]]
    c=np.array([srgb(x) for x in cols])[r.integers(0,len(cols),n)]*r.uniform(.8,1.15,(n,1)); uv=np.tile(np.array([(.5,1),(0,.55),(.5,.55),(1,.55),(.5,0)]),(n,1))*np.repeat(s,5,0)*np.array([w,1]); o_=_K.keep; _K.keep=True; emit(mat,V,Ns,uv,F,vc=np.clip(np.repeat(c,5,0),0,1)); _K.keep=o_
def _cut(P,D,size,cols,w,fold,seed,jit,shape,thin):
    flat=_K.lod>1; P=np.asarray(P,float);D=np.asarray(D,float); r=np.random.default_rng(seed); k=min(1.,thin[_K.lod]*(2 if flat else 1)); n=len(P); ix=r.permutation(n)[:max(4,int(n*k))]; P,D=P[ix],D[ix]; n=len(P); s=(size*min((1/k)**.42,2.1)*r.uniform(1-jit,1+jit,n))[:,None]      # far cards are flat (2 triangles), so twice as many fit
    key,m,_=CUT[shape]; R_=np.array([rect(f'a_leaves:{key}{i}')[1] for i in range(m)]); q=R_[r.integers(0,m,n)]; asp=((q[:,2]-q[:,0])/(q[:,3]-q[:,1]))[:,None]*(1 if shape in('twig','dry','bougain','bract') else w/.45); fl=r.random(n)<.5; u0,u1=np.where(fl,q[:,2],q[:,0]),np.where(fl,q[:,0],q[:,2]); um=(u0+u1)/2; v0,v1=q[:,1],q[:,3]
    D=D/np.maximum(np.linalg.norm(D,axis=1,keepdims=True),1e-9); u=np.tile([0,1.,0],(n,1))+r.normal(0,.35,(n,3)); R=np.cross(D,u); R/=np.maximum(np.linalg.norm(R,axis=1,keepdims=True),1e-9); N=np.cross(R,D); h=R*s*asp*.5; e=N*s*asp*fold*.9; T=P+D*s-N*s*.10; NN=N*.75+np.array([0,.25,0]); NN/=np.linalg.norm(NN,axis=1,keepdims=True)
    if flat: V,Ns,m,Q=[P-h,P+h,T-h,T+h],[NN-R*.3,NN+R*.3]*2,4,((0,1,3),(0,3,2)); uv=[np.c_[u0,v1],np.c_[u1,v1],np.c_[u0,v0],np.c_[u1,v0]]
    else: V,Ns,m,Q=[P-h+e,P,P+h+e,T-h+e,T,T+h+e],[NN-R*.40,NN,NN+R*.40]*2,6,((0,1,4),(0,4,3),(1,2,5),(1,5,4)); uv=[np.c_[u0,v1],np.c_[um,v1],np.c_[u1,v1],np.c_[u0,v0],np.c_[um,v0],np.c_[u1,v0]]
    V=np.stack(V,1).reshape(-1,3); Ns=np.stack(Ns,1).reshape(-1,3); Ns/=np.linalg.norm(Ns,axis=1,keepdims=True); uv=np.stack(uv,1).reshape(-1,2); o=np.arange(n)[:,None]*m; F=np.concatenate([o+np.array([t]) for t in Q]); t=V[F]; g=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); bad=(g*Ns[F].sum(1)).sum(1)<0; F[bad]=F[bad][:,[0,2,1]]
    c=np.array([srgb(x) for x in cols])[r.integers(0,len(cols),n)]*r.uniform(.8,1.15,(n,1))/.60; o_=_K.keep; _K.keep=True; emit('a_leaves',V,Ns,uv,F,raw=True,vc=np.clip(np.repeat(c,m,0),0,1)); _K.keep=o_
