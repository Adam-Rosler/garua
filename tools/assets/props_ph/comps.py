"""Composites: props assembled from several Poly Haven parts and a little procedural geometry.  Every function returns a list of Parts (mat = 'asset/material' or 'x/name', tag = movable node)."""
import math, numpy as np
from core import *
RNG=lambda s: np.random.default_rng(s)
# ---------------------------------------------------------------- primitives
def part(mat,pos,nrm,uv,idx,tag=None): return Part('root','root',mat,np.array(pos,float).reshape(-1,3),np.array(nrm,float).reshape(-1,3),np.array(uv,float).reshape(-1,2),np.array(idx,np.int64).reshape(-1,3),tag)
def boxm(w,h,d,mat,bev=.004,uv=None,den=None,tag=None):
    """bevelled box, centred in x,z, y 0..h.  uv=(u0,v0,u1,v1) atlas rect (grain along u, longest edge along u) or den = uv units per metre (tiling)"""
    H=np.array([w,h,d])/2; b=min(bev,H.min()*.45); P,N,U,I=[],[],[],[]
    def quad(pts,ns,uvs): o=len(P); P.extend(pts); N.extend(ns); U.extend(uvs); I.extend([[o,o+1,o+2],[o,o+2,o+3]])
    for ax in range(3):
        a1,a2=[(1,2),(2,0),(0,1)][ax]
        for s in(-1,1):
            n=np.zeros(3); n[ax]=s; q=[]; e=(H[a1]-b,H[a2]-b)
            for x,y in((-1,-1),(1,-1),(1,1),(-1,1)): v=np.zeros(3); v[ax]=s*H[ax]; v[a1]=x*e[0]; v[a2]=y*e[1]; q.append(v)
            L1,L2=2*H[a1],2*H[a2]
            def f(v):
                x,y=v[a1]+H[a1],v[a2]+H[a2]
                if L1<L2: x,y=y,x
                if uv is not None: u0,v0,u1,v1=uv; S=max(L1,L2,1e-6); k=(u1-u0)/max(uvspan,1e-6); return (u0+min(x*k,u1-u0),v0+min(y*k,v1-v0))
                return (x*den,y*den)
            uvspan=max(w,h,d)
            uq=[f(v) for v in q]
            if s<0: q,uq=q[::-1],uq[::-1]
            quad(q,[n]*4,uq)
    # bevel strips
    for ax in range(3):
        a1,a2=[(1,2),(2,0),(0,1)][ax]
        for s1 in(-1,1):
            for s2 in(-1,1):
                n1=np.zeros(3); n1[a1]=s1; n2=np.zeros(3); n2[a2]=s2; q=[]; ns=[]
                for t,(m1,m2,n) in((-1,(0,b,n1)),(1,(0,b,n1)),(1,(b,0,n2)),(-1,(b,0,n2))): v=np.zeros(3); v[ax]=t*(H[ax]-b); v[a1]=s1*(H[a1]-m1); v[a2]=s2*(H[a2]-m2); q.append(v); ns.append(n)
                uq=[((uv[0]+(uv[2]-uv[0])*(v[ax]+H[ax])/max(2*H.max(),1e-6),uv[1]+(uv[3]-uv[1])*.02) if uv is not None else ((v[ax]+H[ax])*den,(v[a1]+v[a2])*den)) for v in q]
                if s1*s2>0: q,ns,uq=q[::-1],ns[::-1],uq[::-1]
                quad(q,ns,uq)
    for s in[(x,y,z) for x in(-1,1) for y in(-1,1) for z in(-1,1)]:
        o=len(P); s=np.array(s);
        for ax in range(3): v=s*(H-b); v[ax]=s[ax]*H[ax]; n=np.zeros(3); n[ax]=s[ax]; P.append(v); N.append(n); U.append((uv[0]+.001,uv[1]+.001) if uv is not None else (0,0))
        I.append([o,o+1,o+2] if s.prod()>0 else [o,o+2,o+1])
    p=part(mat,P,N,U,I,tag); p.pos[:,1]+=H[1]; return p
def lathe(prof,mat,seg=24,vr=(0,1),ur=(0,1),tag=None):
    """profile [(r,y),...] from bottom to top (outside), smooth normals along segments; duplicate points make hard edges"""
    pr=np.array(prof,float); n=len(pr); d=np.zeros((n,2));
    for i in range(n):
        s=[]
        if i>0 and np.linalg.norm(pr[i]-pr[i-1])>1e-7: s.append(pr[i]-pr[i-1])
        if i<n-1 and np.linalg.norm(pr[i+1]-pr[i])>1e-7: s.append(pr[i+1]-pr[i])
        t=sum(v/np.linalg.norm(v) for v in s); t/=max(np.linalg.norm(t),1e-9); d[i]=(t[1],-t[0])
    L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pr,axis=0),axis=1))]; L/=L[-1]; a=np.linspace(0,2*np.pi,seg+1); P=np.array([[r*np.sin(t),y,r*np.cos(t)] for r,y in pr for t in a]); N=np.array([[m*np.sin(t),k,m*np.cos(t)] for m,k in d for t in a]); U=np.array([[ur[0]+(ur[1]-ur[0])*t/(2*np.pi),vr[1]-(vr[1]-vr[0])*l] for l in L for t in a])
    I=[]; w=seg+1
    for i in range(n-1):
        for j in range(seg):
            q=(i*w+j,i*w+j+1,(i+1)*w+j+1,(i+1)*w+j)
            if pr[i,0]>1e-6: I.append((q[0],q[1],q[2]))
            if pr[i+1,0]>1e-6: I.append((q[0],q[2],q[3]))
    return part(mat,P,N,U,I,tag)
def plane(w,d,mat,y=0,den=1.,seg=1,amp=0,seed=0,tag=None):
    n=seg+1; g=np.linspace(-.5,.5,n); X,Z=np.meshgrid(g*w,g*d); r=RNG(seed); Y=np.full_like(X,y)+amp*(r.random(X.shape)-.5)*2; P=np.stack([X,Y,Z],-1).reshape(-1,3); I=[]
    for i in range(seg):
        for j in range(seg): a=i*n+j; I+=[(a,a+n,a+n+1),(a,a+n+1,a+1)]
    return part(mat,P,np.tile([0,1.,0],(n*n,1)),np.stack([(P[:,0]+w/2)*den,(P[:,2]+d/2)*den],1),I,tag)
def place(parts,x=0,y=0,z=0,ry=0,rx=0,rz=0,s=1): return xf(parts,T(x,y,z)@R('y',ry)@R('x',rx)@R('z',rz)@(S(s) if np.isscalar(s) else S(*s)))
def rest(parts,mode='xz'):
    """move so that min y=0 (and centre x,z)"""
    lo,hi=bbox(parts); c=(lo+hi)/2; return xf(parts,T(-c[0] if 'x' in mode else 0,-lo[1],-c[2] if 'z' in mode else 0))
def untag(ps):
    for p in ps: p.tag=None
    return ps
def variant(ps,v,only=None):
    for p in ps:
        if not only or re.search(only,p.mat): p.mat+=v
    return ps
# ---------------------------------------------------------------- furniture
def chair_restaurant(): return variant(untag(atom('dining_chair_02')),'@verde')
def wood_rect(a,node,axis=1,sign=1,at=None):
    """uv bounds of the largest flat face of a source (used as a wood-grain swatch)"""
    p=atom(a,node)[0]; t=p.pos[p.idx]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); A=np.linalg.norm(n,axis=1); k=(sign*n[:,axis]>.99*A)&(A>0); y=t[:,:,axis].mean(1)*sign; k&=y>y[k].max()-.01; uv=p.uv[p.idx[k]].reshape(-1,2); return uv.min(0),uv.max(0)
def _bedding():
    p=atom('GothicBed_01')[0]; return bycomp(p,lambda i:i.rgb.mean()>.45)
WAL='modern_wooden_cabinet/modern_wooden_cabinet'
def clip(p,axis,a,b):
    """exact slab a<=x[axis]<=b of a part (triangles are cut at the planes)"""
    V=np.c_[p.pos,p.nrm,p.uv]; out=[]
    for t in p.idx:
        poly=[V[k] for k in t]
        for lim,sg in((a,1),(b,-1)):
            q=[]; 
            for m in range(len(poly)):
                c,d=poly[m],poly[(m+1)%len(poly)]; e,f=sg*(c[axis]-lim),sg*(d[axis]-lim)
                if e>=0: q.append(c)
                if (e>=0)!=(f>=0): q.append(c+(d-c)*(e/(e-f)))
            poly=q
            if len(poly)<3: break
        for m in range(1,len(poly)-1): out+=[poly[0],poly[m],poly[m+1]]
    A=np.array(out); n=A[:,3:6]; n=n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); return part(p.mat,A[:,:3],n,A[:,6:],np.arange(len(A)).reshape(-1,3),p.tag)
def shell(p,t):
    """offset a cloth along its normals and close its open border down to the original surface"""
    k=np.round(p.pos*2e4).astype(np.int64); _,w=np.unique(k,axis=0,return_inverse=True); w=w.ravel(); n=np.zeros((w.max()+1,3)); np.add.at(n,w,p.nrm); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); q=p.copy(); q.pos=p.pos+n[w]*t; E={}
    for a in p.idx:
        for x,y in((a[0],a[1]),(a[1],a[2]),(a[2],a[0])): e=(w[x],w[y]); E.pop((e[1],e[0])) if (e[1],e[0]) in E else E.__setitem__(e,(x,y))
    P,N,U,I=[],[],[],[]
    for x,y in E.values():
        a,b=q.pos[x],q.pos[y]; c,d=p.pos[y]-n[w[y]]*.004,p.pos[x]-n[w[x]]*.004; m=np.cross(c-b,a-b); m/=max(np.linalg.norm(m),1e-9); o=len(P); P+=[a,d,c,b]; N+=[m]*4; U+=[p.uv[x],p.uv[x],p.uv[y],p.uv[y]]; I+=[(o,o+1,o+2),(o,o+2,o+3)]
    return [q]+([part(p.mat,P,-np.array(N),U,I,p.tag)] if I else [])
def _duvet(mat): d=bycomp(_bedding(),lambda i:i.tris>1500); d.tag=None; d.uv=(d.uv-[.570,.556])/[.43,.444]; d.mat=mat; return d
def _pillow(den=1.6): p=bycomp(_bedding(),lambda i:i.tris==220 and i.lo[0]<-.3); lo,hi=bbox([p]); p=xf([p],T(*(-(lo+hi)/2))@S(1,1,1)); return [boxuv(p[0],den,'x/linen')]
def throw(d,z0,z1,mat,t=.007):
    """blanket laid across the bed: a slab of the duvet surface, lifted; uv in metres across/along"""
    c=clip(d,2,z0,z1); u=c.uv*[.43,.444]+[.570,.556]; c.uv=np.stack([(u[:,1]-.779)/.219,(.789-u[:,0])/.228-z0],1); c.mat=mat; return shell(c,t)
def bed_double():
    lo,hi=wood_rect('modern_wooden_cabinet','_body$'); m=.02*(hi-lo); lo,hi=lo+m,hi-m; r=(lo[0],lo[1],hi[0],hi[1]); W=1.60; z0=-1.03; d=_duvet('x/duvet'); cx=.035
    out=place([d]+throw(d,.33,.86,'x/manta'),0,-.02,.04)
    bd=lambda w,h,d,x,y,z,rx=0: place([boxm(w,h,d,WAL,.006,uv=r)],x,y,z,rx=rx)
    out+=bd(W,.50,.035,cx,.40,z0-.045,-6)+bd(W,.17,.028,cx,.14,.985)
    for s in(-1,1): out+=bd(.028,.17,2.02,cx+s*(W/2-.014),.14,-.02); out+=bd(.05,.42,.05,cx+s*(W/2-.05),0,z0-.01); out+=bd(.05,.16,.05,cx+s*(W/2-.05),0,.95)
    out+=place([boxm(1.19,.225,1.80,'x/linen',.05,den=1.6)],cx+.005,.165,.02)
    p=_pillow(); return out+place(p,cx-.335,.615,z0+.215,rx=-50,ry=2,s=(1.10,1.,1.25))+place(p,cx+.335,.612,z0+.22,rx=-48,ry=-3,s=(1.08,1.02,1.25))
def bed_single():
    f=untag(atom('old_bed_frame')); d=_duvet('x/duvet_azul'); lo,hi=bbox([d]); c=(lo+hi)/2; sx=.90/(hi[0]-lo[0]); M=T(.003,.142,.06)@S(sx,.88,.93)@T(-c[0],0,-c[2]); th=throw(d,.30,.80,'x/manta_gris'); out=f+xf([d],M)+xf(th,M)
    return out+place([boxm(.72,.13,1.84,'x/linen',.045,den=1.6)],.003,.37,.02)+place(_pillow(),.0,.71,-.80,rx=-24,ry=3,s=(1.08,1.02,1.2))
def boxuv(p,den,mat=None):
    """box projected uv, den = uv units per metre"""
    t=p.idx.ravel(); P=p.pos[t]; N=p.nrm[t]; a=np.repeat(np.abs(N.reshape(-1,3,3).sum(1)).argmax(1),3); s=np.sign(np.take_along_axis(N.reshape(-1,3,3).sum(1).repeat(3,0),a[:,None],1))[:,0]; u=np.where(a==0,-P[:,2]*s,P[:,0]*np.where(a==2,s,1)); v=np.where(a==1,P[:,2]*s,-P[:,1]); return part(mat or p.mat,P,N,np.stack([u,v],1)*den,np.arange(len(t)).reshape(-1,3),p.tag)
# ---------------------------------------------------------------- raised lettering (catalog option cut=): foreign words come off, ours go on
def letters(txt,font,h,track=0.,tol=.008):
    """outlines of a word: one list of rings (outer ccw, holes cw) per letter; metres, y up, cap height h, centred on the origin"""
    from matplotlib.textpath import TextPath; from matplotlib.font_manager import FontProperties; from shapely.geometry import Polygon; from shapely.geometry.polygon import orient
    fp=FontProperties(fname=f'{SRC}/_fonts/{font}.ttf'); H=TextPath((0,0),'H',size=100,prop=fp).get_extents(); k=h/(H.y1-H.y0); out=[]; x=0.
    for c in txt:
        t=TextPath((0,0),c,size=100,prop=fp); g=None
        for r in t.to_polygons(closed_only=True): q=Polygon(r).buffer(0); g=q if g is None else g.symmetric_difference(q)
        g=g.simplify(tol*100); b=g.bounds; rs=[]
        for q in getattr(g,'geoms',[g]): q=orient(q,1.); rs+=[np.array(e.coords)[:-1] for e in(q.exterior,*q.interiors)]
        out.append([(r-[b[0],H.y0])*k+[x,-h/2] for r in rs]); x+=(b[2]-b[0])*k+track
    w=x-track; return [[r-[w/2,0] for r in L] for L in out]
def extrude(rings,y0,y1,draft,mat,top,side,tag=None):
    """letter standing on the plane y=y0 (text up = -z): flat top at y1, walls lean in by 2 x draft.  top / side: (x,z) -> uv"""
    import mapbox_earcut as E; P,N,U,I=[],[],[],[]; T=[]; d=y1-y0
    for r in rings:
        e=np.roll(r,-1,0)-r; L=np.maximum(np.linalg.norm(e,axis=1,keepdims=True),1e-9); n=np.c_[e[:,1],-e[:,0]]/L; p=np.roll(n,1,0); m=(n+p)/np.maximum(1+(n*p).sum(1,keepdims=True),.35); a,b=r+m*draft,r-m*draft; T.append(b); f=lambda n:np.array([n[0]*d,2*draft,-n[1]*d])/math.hypot(d,2*draft)
        for i in range(len(r)):
            j=(i+1)%len(r); o=len(P); n0=n[i]+p[i] if (n[i]*p[i]).sum()>.82 else n[i]; n1=n[i]+n[j] if (n[i]*n[j]).sum()>.82 else n[i]; n0,n1=n0/np.linalg.norm(n0),n1/np.linalg.norm(n1)
            for q,y,w in((a[i],y0,n0),(a[j],y0,n1),(b[j],y1,n1),(b[i],y1,n0)): P.append((q[0],y,-q[1])); N.append(f(w)); U.append(side(q[0],-q[1]))
            I+=[(o,o+1,o+2),(o,o+2,o+3)]
    v=np.concatenate(T); o=len(P); t=E.triangulate_float64(v,np.cumsum([len(r) for r in T]).astype(np.uint32)).reshape(-1,3).astype(int); q=v[t]; s=(q[:,1,0]-q[:,0,0])*(q[:,2,1]-q[:,0,1])-(q[:,1,1]-q[:,0,1])*(q[:,2,0]-q[:,0,0]); t[s<0]=t[s<0][:,[0,2,1]]
    P+=[(x,y1,-y) for x,y in v]; N+=[(0,1.,0)]*len(v); U+=[top(x,-y) for x,y in v]; I+=(t+o).tolist(); return part(mat,P,N,U,I,tag)
def planar(p,lo,hi):
    """affine map (x,z) -> uv of the upward faces inside a box (of the uv island of the largest one)"""
    t=p.pos[p.idx]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); a=np.linalg.norm(n,axis=1); k=np.flatnonzero((n[:,1]>.98*a)&(t>=np.array(lo)-1e-5).all((1,2))&(t<=np.array(hi)+1e-5).all((1,2))); f=lambda i:(np.c_[p.pos[p.idx[i]].reshape(-1,3)[:,[0,2]],np.ones(p.idx[i].size)],p.uv[p.idx[i]].reshape(-1,2))
    M=np.linalg.lstsq(*f(k[[a[k].argmax()]]),rcond=None)[0]
    for _ in range(3): A,u=f(k); M=np.linalg.lstsq(*f(k[np.abs(A@M-u).max(1).reshape(-1,3).max(1)<.002]),rcond=None)[0]
    return lambda x,z:(x*M[0]+z*M[1]+M[2])
AGUA=dict(txt='AGUA',font='Overpass-700',h=.084,track=.034)
def agua(ps):
    """water meter cover: WATER -> AGUA, same height and relief"""
    out=[]
    for p in ps:
        q=bycomp(p,lambda i:not(i.lo[1]>.0230 and i.hi[1]<.0392 and i.hi[0]-i.lo[0]<.15 and i.tris<400)); out.append(q)
        if len(q.idx)==len(p.idx): continue
        L=planar(q,(-.2682,.0232,-.0544),(.0001,.0239,.0544)); R_=planar(q,(-.0001,.0232,-.0544),(.2682,.0239,.0544)); a=planar(q,(-.1152,.0387,-.296),(.1152,.039,-.1677)); b=planar(q,(-.1152,.0387,.1677),(.1152,.039,.296))
        for i,r in enumerate(letters(**AGUA)): c=np.concatenate(r); m=(c.min(0)+c.max(0))/2; out.append(extrude(r,.0234,.0388,.0017,p.mat,(lambda x,z,m=m:a(x-m[0],z-.2290)) if i%2==0 else (lambda x,z,m=m:b(x-m[0],z+.2290)),L if m[0]<0 else R_))
    return out
def sin_letras(ps):
    """fire alarm: the raised English words come off, labels.py paints ours"""
    return [bycomp(p,lambda i:not(i.lo[2]>.0214 and i.hi[2]<.0239 and i.hi[0]-i.lo[0]<.012)) for p in ps]
# ---------------------------------------------------------------- light sources the scans lack (catalog option cut=)
def _swap(ps,f,mat):
    """the components chosen by f(part, info) get another material"""
    out=[]
    for p in ps:
        for k in(True,False):
            q=bycomp(p,lambda i:bool(f(p,i))==k)
            if len(q.idx): q.mat=mat if k else p.mat; out.append(q)
    return out
def _filament(mat,x,y,z,l,r): return place([lathe([(0,-l/2),(r,-l/2),(r,-l/2),(r,l/2),(r,l/2),(0,l/2)],mat,6)],x,y,z,rz=90)
def flame(x,y,z,h,w=1.):
    """candle flame h metres high standing on (x,y,z): four crossed cards"""
    f=[bycomp(p,lambda i:-.41<i.lo[0] and i.hi[0]<-.39) for p in atom('brass_candleholders') if p.mat.endswith('_flame')]; s=h/.0238; return xf(untag([p for p in f if len(p.idx)]),T(x,y,z)@S(s*w,s,s*w)@T(.4,-.3422,.0003))
def luz_6v(ps): return _swap(ps,lambda p,i:not p.mat.endswith('_glass') and i.hi[0]<.002 and i.lo[0]>-.002,'pastic_torch_6v/em_filament')
def luz_faro(ps): return ps+_filament('portable_searchlight/em_filament',0,0,.0925,.0046,.0007)
def luz_linterna(ps): return ps+place([lathe([(0,0),(.0021,0),(.0021,.0016),(.0033,.0034),(.0034,.0048),(.0024,.0066),(0,.0073)],'small_plastic_torch/em_bulb',12)],0,0,.0861,rx=90)
def luz_quinque(ps): return ps+flame(0,.0815,0,.027,1.25)
def luz_vela(ps): return ps+flame(-.0006,.1955,-.0014,.029)
def luz_seda(ps): return _swap(ps,lambda p,i:i.tris in(2,16) and i.area>.07,'chinese_chandelier/em_shade')
# ---------------------------------------------------------------- books (original titles, atlas in art.py)
BOOKS=64   # spines in the atlas, see art.books()
def _spine(k): c,r=k%32,k//32; return (c/32,r*.3125,(c+1)/32,(r+1)*.3125)
def _cover(k): c,r=k%8,k//8; return (c/8,.625+r*.17578,(c+1)/8,.625+(r+1)*.17578)
PAGES=(0,.9785,1,.998)
def book(k,t,h,d,lod=0,lying=False):
    """standing book: spine faces +Z, thickness along x, back at z=-d"""
    M='x/books'; e=.0025 if t>.012 else .0015; P,N,U,I=[],[],[],[]
    def q(a,b,c,dd,n,r):
        o=len(P); P.extend([a,b,c,dd]); N.extend([n]*4); u0,v0,u1,v1=r; U.extend([(u0,v1),(u1,v1),(u1,v0),(u0,v0)]); I.extend([[o,o+1,o+2],[o,o+2,o+3]])
    s=_spine(k); cv=_cover(k%16); x0,x1=-t/2,t/2; pg=PAGES
    if lod==0: # rounded spine, 3 facets
        b=min(.004,t*.28); xs=[x0,x0+t*.22,x1-t*.22,x1]; zs=[-b,0,0,-b]; ns=[(-.75,0,.66),(-.25,0,.97),(.25,0,.97),(.75,0,.66)]
        for i in range(3):
            o=len(P); f0,f1=(xs[i]-x0)/t,(xs[i+1]-x0)/t; P.extend([(xs[i],0,zs[i]),(xs[i+1],0,zs[i+1]),(xs[i+1],h,zs[i+1]),(xs[i],h,zs[i])]); N.extend([ns[i],ns[i+1],ns[i+1],ns[i]]); u=lambda f:s[0]+(s[2]-s[0])*f; U.extend([(u(f0),s[3]),(u(f1),s[3]),(u(f1),s[1]),(u(f0),s[1])]); I.extend([[o,o+1,o+2],[o,o+2,o+3]])
        z=-b; q((x1,0,z),(x1,0,-d),(x1,h,-d),(x1,h,z),(1,0,0),cv); q((x0,0,-d),(x0,0,z),(x0,h,z),(x0,h,-d),(-1,0,0),cv)
        hh=h-e*1.6; dd=d-e*1.2; q((x0+e,hh,z),(x1-e,hh,z),(x1-e,hh,-dd),(x0+e,hh,-dd),(0,1,0),pg); q((x1-e,0,-dd),(x0+e,0,-dd),(x0+e,hh,-dd),(x1-e,hh,-dd),(0,0,-1),pg)
        edge=(s[0]+.004,s[1]+.01,s[0]+.006,s[1]+.02)
        for a,b_ in((x0,x0+e),(x1-e,x1)):
            q((a,h,z),(b_,h,z),(b_,h,-d),(a,h,-d),(0,1,0),edge)
            if lying: q((a,0,-d),(b_,0,-d),(b_,0,z),(a,0,z),(0,-1,0),edge); q((b_,0,-d),(a,0,-d),(a,h,-d),(b_,h,-d),(0,0,-1),edge)
        if lying: # inner faces of the boards and the tail of the page block
            q((x0+e,0,z),(x0+e,0,-d),(x0+e,h,-d),(x0+e,h,z),(1,0,0),edge); q((x1-e,0,-d),(x1-e,0,z),(x1-e,h,z),(x1-e,h,-d),(-1,0,0),edge); yb=e*1.6; q((x0+e,yb,-dd),(x1-e,yb,-dd),(x1-e,yb,z),(x0+e,yb,z),(0,-1,0),pg)
    else:
        q((x0,0,0),(x1,0,0),(x1,h,0),(x0,h,0),(0,0,1),s); q((x0,h,0),(x1,h,0),(x1,h,-d),(x0,h,-d),(0,1,0),pg if lod<2 else (s[0]+.004,s[1]+.01,s[0]+.006,s[1]+.02))
        if lod<2: q((x1,0,0),(x1,0,-d),(x1,h,-d),(x1,h,0),(1,0,0),cv); q((x0,0,-d),(x0,0,0),(x0,h,0),(x0,h,-d),(-1,0,0),cv)
    return part(M,P,N,U,I)
def row(x0,x1,hmax,zf,seed,lod,fill=1.,dmax=.24):
    """books standing between x0 and x1; zf = z of the spines"""
    r=RNG(seed); out=[]; x=x0+.004; end=x0+(x1-x0)*fill
    while True:
        t=float(np.clip(r.gamma(5,.0058),.012,.062)); h=float(np.clip(r.normal(.225,.028),.165,min(.30,hmax-.012))); d=float(min(dmax,h*r.uniform(.64,.74)))
        if x+t>end: break
        k=int(r.integers(BOOKS)); same=1+(r.random()<.10)*int(r.integers(1,4))
        for _ in range(same):
            if x+t>end: break
            out+=place([book(k,t,h,d,lod)],x+t/2,0,zf+float(r.normal(-.004,.004)),ry=float(r.normal(0,.35))); x+=t+float(r.uniform(.0003,.0012))
        if r.random()<.045: x+=float(r.uniform(.01,.05))
    # last book leans on the row
    if fill<1 and lod<2: t,h=.022,min(.22,hmax-.02); a=9+6*r.random(); out+=place([book(int(r.integers(BOOKS)),t,h,.15,lod)],x+math.sin(math.radians(a))*h+.012,0.0,zf-.004,rz=a)
    return out
def flat(x,y,z,n,seed,lod):
    """stack of lying books, spines to +Z"""
    r=RNG(seed); out=[]; w=.27
    for i in range(n): t=float(r.uniform(.018,.042)); h=float(r.uniform(.20,.27))-i*.006; d=h*.68; out+=place([book(int(r.integers(BOOKS)),t,h,d,lod,True)],x+h/2+float(r.normal(0,.006)),y+t/2,z+float(r.normal(0,.004)),ry=float(r.normal(0,4)),rz=90); y+=t+.0006
    return out,y
def books_stack(lod=0): return rest(flat(0,0,0,6,11,lod)[0])
def _shelf(src,parts,seed,lod,zf,fills,extra=None,lim=None):
    out=[]; g=geo(parts); sup=[s for s in supports(g) if s['area']>.08 and s['clear']>.12]
    for i,s in enumerate(sup):
        f=fills[i%len(fills)]; c=min(s['clear'],.36); x0,x1=max(s['x0'],lim[0]) if lim else s['x0'],min(s['x1'],lim[1]) if lim else s['x1']; z=zf(s)
        if s['clear']>90: continue
        if f>0: out+=place(row(x0+.01,x1-.01,c,0,seed+i*7,lod,f),0,s['y'],z)
        if f<.8 and lod<2: q,_=flat(x0+(x1-x0)*max(f,.02)+.10,s['y'],z-.01,3+i%2,seed+50+i,lod); out+=q
        if extra: out+=extra(i,s,x0,x1,z)
    return out
def bookshelf_a(lod=0):
    src=untag(atom('wooden_bookshelf_worn')) if lod==0 else untag(lite('wooden_bookshelf_worn',tris=(0,1400,420,140)[min(lod,3)]))
    if lod==0: src=untag(lite('wooden_bookshelf_worn',tris=4200))
    full=untag(atom('wooden_bookshelf_worn')); return src+_shelf('a',full,21,lod,lambda s:min(s['z1']-.03,.20),(1.,.62,1.,.8,1.,.7),lim=(-.62,.62))
def bookshelf_b(lod=0):
    full=untag(atom('Shelf_01')); return full+_shelf('b',full,77,lod,lambda s:s['z1']-.02,(.55,1.,.35,.9,.7,.5),lim=(-.47,.47))
# ---------------------------------------------------------------- table top
TS='tea_set_01'
def coffee_cup(): return rest(untag(atom(TS,'~_saucer_circular_04')))+place(rest(untag(atom(TS,'~_cup_small_02'))),0,.0055,0,ry=35)
def plates_stack():
    a=rest(untag(lite(TS,'~_plate_large_circular',tris=420))); b=rest(untag(lite(TS,'~_saucer_circular_04',tris=360))); r=RNG(4); out=[]; y=0
    for i in range(6): out+=place(a,r.normal(0,.0012),y,r.normal(0,.0012),ry=r.uniform(0,360)); y+=.0088
    for i in range(3): out+=place(b,r.normal(0,.0012),y+.001,r.normal(0,.0012),ry=r.uniform(0,360)); y+=.0085
    return out
def bottle_glass(): return [p for p in untag(atom('wine_bottles_01','champagne')) if 'wine_red' not in p.mat and 'cork' not in p.mat]
FRUIT={'apple':('food_apple_01',.082,1),'lime':('food_lime_01',.054,.72),'lemon':('lemon',.085,1),'onion':('yellow_onion',.080,1),'sweet_potato':('sweet_potato',.11,1.35),'avocado':('food_avocado_01',.115,1),'pear':('food_pears_asian_01',.08,1.3),'kiwi':('food_kiwi_01',.072,1),'pomegranate':('food_pomegranate_01',.105,.95),'banana':('bananas',.20,1)}
FRUIT.update(bun1=('hamburger_buns',.1,1),bun2=('hamburger_buns',.1,1),bun3=('hamburger_buns',.1,1),croissant=('croissant',.1,.8)); FSEL={'pear':'_a$','banana':'_bunch','bun1':'_01$','bun2':'_02$','bun3':'_03$'}
def fruit(k,tris):
    a,D,s=FRUIT[k]; p=untag(lite(a,FSEL.get(k),tris=tris)); lo,hi=bbox(p); return xf(p,S(s)@T(*(-(lo+hi)/2)))
def heap(f,n,box,seed):
    """centres of a pile of n fruits (shape f) inside box=(x0,x1,z0,z1,y0,y1): sphere packing by dropping"""
    r=RNG(seed); lo,hi=bbox(f); h=(hi-lo)/2; rad=float(np.prod(h)**(1/3))*1.02; x0,x1,z0,z1,y0,y1=box; C=[]
    for i in range(n*12):
        if len(C)>=n: break
        best=None
        for _ in range(14):
            x,z=r.uniform(x0+rad,x1-rad),r.uniform(z0+rad,z1-rad); y=y0+rad
            for c in C:
                d2=(x-c[0])**2+(z-c[2])**2; q=(2*rad*.93)**2
                if d2<q: y=max(y,c[1]+math.sqrt(q-d2))
            m=y1+.35*rad-(((x-(x0+x1)/2)/(x1-x0))**2+((z-(z0+z1)/2)/(z1-z0))**2)*rad*1.6      # mounded top
            if y<=m and (best is None or y<best[1]): best=(x,y,z)
        if best: C.append(best)
    return C
def fr(k,lod,n=(1000,(12,8),(6,4))):
    """fruit at a level of detail: the scan, then the baked radial mesh"""
    if lod==0: return fruit(k,n[0])
    if k=='banana': return banana_tubes(*((6,6) if lod==1 else (3,2,2)))
    return ball(k,*n[min(lod,2)])
def fruit_prop(k): return lambda lod=0: fr(k,lod,(1300,(14,9),(7,4)))
def fruit_bowl(lod=0):
    l=min(lod,2); b=rest(untag(lite('wooden_bowl_01',tris=(1300,420,130)[l]))); out=list(b); r=RNG(9); g=lambda k: fr(k,l,(620,(10,7),(5,3)))
    for k,x,y,z,ry,rx in(('apple',-.055,.062,.045,20,10),('apple',.05,.060,.055,160,-14),('lemon',.0,.055,-.06,60,80),('pear',.075,.066,-.03,0,20),('pear',-.075,.066,-.04,120,-15),('lime',.0,.052,.012,0,0),('apple',.0,.112,.012,240,14),('lemon',.055,.106,-.005,20,75),('lime',-.052,.104,.0,20,40)): out+=place(g(k),x,y,z,ry=ry,rx=rx)
    out+=place(g('banana'),-.02,.135,-.045,ry=70,rx=-62,rz=0); return out
def bread_basket(lod=0):
    l=min(lod,2); b=rest(untag(lite('wicker_basket_01',tris=5200,wn=.05,wuv=1.3,mode=2)) if l==0 else openshell('basket_flat')); out=list(b); r=RNG(5); f=lambda k: rest(fr(k,l,(560,(10,6),(6,3)))); cr=f('croissant'); bu=[f(k) for k in('bun1','bun2','bun3')]
    for i in range(6): out+=place(bu[i%3],-.10+.10*(i%3),.030+.002*i,-.05+.095*(i//3),ry=r.uniform(0,360),rx=r.normal(0,8),s=.92)
    for i in range(5): out+=place(cr,-.10+.052*i,.078,.0+.02*(-1)**i,ry=78+r.normal(0,14),rx=r.normal(0,10))
    return out
CRATEC={'apple':'verde','lime':'negro','lemon':'azul','onion':'rojo','sweet_potato':'crema','avocado':'negro','pear':'azul','kiwi':'verde','pomegranate':'crema','banana':'azul'}
def _tub(x,z,y0,y1,yf,mat,den,ch=.05):
    """chamfered box: outward walls y0..y1 (content seen through the slots of a crate) + false floor at yf"""
    c=[(x,-z+ch),(x,z-ch),(x-ch,z),(-x+ch,z),(-x,z-ch),(-x,-z+ch),(-x+ch,-z),(x-ch,-z)]; P,N,U,I=[],[],[],[]
    for i in range(8):
        (a,b),(d,e)=c[i],c[(i+1)%8]; n=np.array([e-b,0,a-d]); n/=np.linalg.norm(n); L=math.hypot(d-a,e-b); o=len(P); u0=(a+b*2)*den; P+=[(a,y0,b),(d,y0,e),(d,y1,e),(a,y1,b)]; N+=[n]*4; U+=[(u0,-y0*den),(u0+L*den,-y0*den),(u0+L*den,-y1*den),(u0,-y1*den)]; I+=[(o,o+2,o+1),(o,o+3,o+2)]
    o=len(P); P+=[(a,yf,b) for a,b in c]; N+=[(0,1,0)]*8; U+=[(a*den,b*den) for a,b in c]; I+=[(o,o+k+1,o+k) for k in range(1,7)]; p=part(mat,P,N,U,I); t=p.pos[p.idx]; g=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); f=(g*p.nrm[p.idx[:,0]]).sum(1)<0; p.idx[f]=p.idx[f][:,[0,2,1]]; return [p]
_FR={}
def _slot(k): i=('apple','lime','lemon','onion','sweet_potato','avocado','pear','kiwi','pomegranate','banana','bun1','bun2','bun3','croissant').index(k); c,r=i%3,i//3; m=3/1024; return (c/3+m,r*.2+m,(c+1)/3-m,(r+1)*.2-m)
def _smooth(P,I,U,mat,seam):
    """part with smooth normals; seam = pairs of vertices that share a position"""
    n=np.zeros_like(P); t=P[I]; g=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); [np.add.at(n,I[:,k],g) for k in range(3)]
    for a,b in seam: n[a]=n[b]=n[a]+n[b]
    return part(mat,P,n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12),U,I)
def ball(k,nu,nv):
    """fruit rebuilt as a low-poly radial mesh with the baked atlas x/fruta (see bake.py)"""
    if not _FR: _FR.update(np.load(SRC+'/_art/fruta.npz'))
    g=_FR[k]; sl=_slot(k); u=np.linspace(0,1,nu+1); v=np.linspace(0,1,nv+1); UU,VV=np.meshgrid(u,v); a=(UU-.5)*2*np.pi; b=VV*np.pi; d=np.stack([np.sin(b)*np.sin(a),np.cos(b),np.sin(b)*np.cos(a)],-1); r=g[np.clip((VV*32).astype(int),0,31),(UU*64).astype(int)%64]; r[0]=g[0].mean(); r[-1]=g[-1].mean(); P=(d*r[...,None]).reshape(-1,3); w=nu+1; I=[]
    for y in range(nv):
        for x in range(nu):
            p=y*w+x
            if y>0: I.append((p,p+w+1,p+1))
            if y<nv-1: I.append((p,p+w,p+w+1))
    U=np.stack([sl[0]+(sl[2]-sl[0])*UU,sl[1]+(sl[3]-sl[1])*VV],-1).reshape(-1,2); q=_smooth(P,np.array(I),U,'x/fruta',[(y*w,y*w+nu) for y in range(nv+1)]); q.nrm[:w]=(0,1,0); q.nrm[-w:]=(0,-1,0); return [q]
def banana_tubes(sides,seg,every=1):
    """bunch rebuilt from bent tubes with the baked atlas"""
    from bake import tube
    p=atom('bananas','_bunch')[0]; l=components(p); lo,hi=bbox([p]); ce=(lo+hi)/2; sl=_slot('banana'); out=[]
    for c in list(np.unique(l))[::every]:
        q=cut(p,l==c); ax,m,a,b,B,cc=tube(q); s=((q.pos-m)@ax-a)/(b-a); C_=lambda t: np.stack([np.interp(t,B,cc[:,k]) for k in range(3)],-1); rr=np.linalg.norm(q.pos-C_(s),axis=1); T_=np.linspace(0,1,seg+1); R_=np.array([np.percentile(rr[np.abs(s-t)<.6/seg+.02],72) for t in T_]); R_[0]*=.55; R_[-1]*=.45; e1=np.cross(ax,[0,1,0]); e1/=np.linalg.norm(e1); e2=np.cross(ax,e1); P,U=[],[]
        for t,r in zip(T_,R_):
            o=C_(t)
            for x in range(sides+1): f=(x/sides-.5)*2*np.pi; P.append(o+r*(e1*math.cos(f)+e2*math.sin(f))); U.append((sl[0]+(sl[2]-sl[0])*x/sides,sl[1]+(sl[3]-sl[1])*t))
        w=sides+1; I=[]
        for y in range(seg):
            for x in range(sides): k=y*w+x; I+=[(k,k+1,k+w+1),(k,k+w+1,k+w)]
        out.append(_smooth(np.array(P)-ce,np.array(I),np.array(U),'x/fruta',[(y*w,y*w+sides) for y in range(seg+1)]))
    t=out[0]; g=t.pos[t.idx]; n=np.cross(g[:,1]-g[:,0],g[:,2]-g[:,0]); f=(n*(g.mean(1)-t.pos.mean(0))).sum()
    if f<0:
        for q in out: q.idx=q.idx[:,[0,2,1]]; q.nrm=-q.nrm
    return out
def crate_box(col):
    """far LOD of plastic_crate_02: four masked walls with the baked orthographic views"""
    M='x/crate_lod@'+col; w,h,d=.253-.004,.254,.203-.004; out=[]
    for ry,a,b,y0,y1 in((0,w,d,0,.5),(180,w,d,0,.5),(90,d,w,.5,1),(270,d,w,.5,1)): out+=xf([part(M,[(-a,0,b),(a,0,b),(a,h,b),(-a,h,b)],[(0,0,1)]*4,[(0,y1-.002),(1,y1-.002),(1,y0+.002),(0,y0+.002)],[(0,1,2),(0,2,3)])],R('y',ry))
    return out
def openshell(name):
    """far LOD of an openwork container: masked wall strip, rim and floor with the atlas baked by bake.shells"""
    import json
    m=json.load(open(SRC+'/_art/shells.json'))[name]; T_,B_=np.array(m['top']),np.array(m['bot']); n=len(T_); W=m['W']; r0,r1=m['row']; px=1.5/1024; P,N,U,I=[],[],[],[]; c=T_.mean(0)
    for i in range(n):
        j=(i+1)%n; t0,t1,b0,b1=[np.array([q[0],y,q[1]]) for q,y in((T_[i],m['h']),(T_[j],m['h']),(B_[i],m['y0']),(B_[j],m['y0']))]; nn=np.cross(b1-b0+t1-t0,t0+t1-b0-b1); nn/=np.linalg.norm(nn); s=1 if nn@[(t0+t1)[0]/2-c[0],0,(t0+t1)[2]/2-c[1]]>0 else -1; L_=np.linalg.norm(t1-t0); k=max(1,int(round(L_/.13))); o=len(P); u0,u1=m['u'][i]*W+px,m['u'][i+1]*W-px
        for r in range(3):
            for q in range(k+1): f,g=q/k,r/2; P.append((b0+(b1-b0)*f)*(1-g)+(t0+(t1-t0)*f)*g); N.append(nn*s); U.append((u0+(u1-u0)*f,r1-px+(r0-r1+2*px)*g))      # small quads keep the affine uv error of the tapered walls invisible
        for r in range(2):
            for q in range(k): x=o+r*(k+1)+q; w=k+1; I+=[(x,x+1,x+w+1),(x,x+w+1,x+w)] if s>0 else [(x,x+w+1,x+1),(x,x+w,x+w+1)]
    uv=lambda p:(W+px+((p[0]-m['c'][0])/m['ex']*.5+.5)*(1-W-2*px),r0+px+((p[1]-m['c'][1])/m['ex']*.5+.5)*(r1-r0-2*px)); up=lambda pts: float(np.cross(np.subtract(pts[1],pts[0]),np.subtract(pts[2],pts[0]))[1])
    ins=c+(T_-c)*(1-m['rim']/np.linalg.norm(T_-c,axis=1))[:,None]; o=len(P); P+=[(p[0],m['h'],p[1]) for p in T_]+[(p[0],m['h'],p[1]) for p in ins]; N+=[(0,1,0)]*2*n; U+=[uv(p) for p in T_]+[uv(p) for p in ins]; f=up([P[o],P[o+1],P[o+n]])>0
    for i in range(n): j=(i+1)%n; t=[(o+i,o+j,o+n+j),(o+i,o+n+j,o+n+i)]; I+=t if f else [(x,z,y) for x,y,z in t]
    o=len(P); P+=[(p[0],m['y0']+.004,p[1]) for p in B_]; N+=[(0,1,0)]*n; U+=[uv(p) for p in B_]; f=up(P[o:o+3])>0; I+=[(o,o+k,o+k+1) if f else (o,o+k+1,o+k) for k in range(1,n-1)]
    return [part('x/shells',P,N,U,I)]
def crate_fruit(k,lod=0):
    """produce crate as stacked on every market stall: two visible layers of fruit on a false floor, mounded over the rim"""
    l=min(lod,2); c=CRATEC[k]; b=crate_box(c) if l==2 else variant(rest(untag(lite('plastic_crate_02',tris=(2600,1300)[l]))),'@'+c); w,rim=.017,.254; x,z=.253-w,.203-w; out=list(b)
    if k=='banana':
        r=RNG(3); f=fruit(k,560) if l==0 else banana_tubes(*((5,4) if l==1 else (3,2,2))); D=.09; fl=rim-.15
        for i in range(12): out+=place(f,-.150+.10*(i%4) if i<8 else -.10+.10*(i-8) if i<11 else 0,fl+.050+(.066 if i>3 else 0)+(.055 if i>7 else 0),((-1)**(i+i//4)*.062 if i<8 else .01*(-1)**i)-.005,ry=(90 if (i+i//4)%2==0 else 270)+r.normal(0,12),rx=r.normal(-66,7),s=.92)
    else:
        q=ball(k,8,5); a,e=bbox(q); h=(e-a)/2; rad=float(np.prod(h)**(1/3))*1.02; D=2*rad; m=max(0,(h.max()-rad)*.8); fl=max(.02,rim-1.45*D); n=int(min(130,1.95*(4*(x-m)*(z-m))/(D*D*.87))); C=heap(q,n,(-x+m,x-m,-z+m,z-m,fl,rim-.10*D),17); top=ball(k,*(((14,8) if D>.085 else (12,7) if D>.065 else (10,6)),(8,5) if D>.06 else (6,4),(5,3) if D>.06 else (4,3))[l]); low=ball(k,*((8,4) if D>.06 else (6,3),(6,3) if D>.06 else (5,3),(4,3))[l]); r=RNG(29)
        for cx,cy,cz in C:
            up=cy>fl+1.25*rad
            if up or l<2: out+=place(top if up else low,cx,cy,cz,ry=r.uniform(0,360),rx=r.uniform(0,360),rz=r.uniform(-40,40),s=r.uniform(.94,1.08))
    t=_tub(x-.004,z-.004,.012,fl+(.05 if k=='banana' else .5*D),fl if l<2 else fl+D*.62,'x/crate_liner',3)
    if l==2: q=t[0]; f=q.nrm[q.idx[:,0],1]>.5; g=cut(q,f); sl=_slot(k); g.mat='x/fruta'; u=(g.pos[:,[0,2]]/[x*2,z*2]+.5)*.6+.2; g.uv=np.stack([sl[0]+(sl[2]-sl[0])*u[:,0],sl[1]+(sl[3]-sl[1])*u[:,1]],1); t=[cut(q,~f),g]      # far away the gaps show more fruit
    return out+t
# ---------------------------------------------------------------- decor / light
def sculpture_plinth():
    m='x/plaster'; b=rest(untag(atom('marble_bust_01'))); return place([boxm(.40,1.05,.40,m,.004,den=1.)],0,0,0)+place([boxm(.44,.05,.44,m,.004,den=1.)],0,0,0)+place(b,0,1.05,0,s=1.05)
def socket_pullchain():
    s=untag(atom('pull_chain_light_socket')); b=untag(atom('lightbulb_01')); return s+place(b,0,-.052,0,rx=180)
def table_lamp():
    ps=untag(atom('desk_lamp_arm_01')); out=[]
    for p in ps: y=p.pos[p.idx][:,:,1].min(1); out.append(cut(p,y>.010)) if (y>.010).any() else None
    v=np.concatenate([q.pos for q in out]); b=v[v[:,1]<.03]; c=(b.min(0)+b.max(0))/2; prof=[(0,0),(.094,0),(.094,0),(.096,.004),(.096,.010),(.092,.0155),(.060,.0185),(.018,.021),(.018,.021),(.016,.030),(.011,.034),(0,.034)]
    return out+place([lathe(prof,'x/iron_black',36,vr=(0,.4),ur=(0,1.5))],c[0],-.012,c[2])
def picture(a,yaw=0): return atom(a)
# ---------------------------------------------------------------- plants
def pot_clay(s=1.): return place(rest(untag(atom('planter_pot_clay'))),s=s)
def soil(r,y,seg=20,den=4.,dome=.012):
    a=np.linspace(0,2*np.pi,seg+1)[:-1]; P=[(0,y+dome,0)]+[(r*.55*np.sin(t),y+dome*.7,r*.55*np.cos(t)) for t in a]+[(r*np.sin(t),y,r*np.cos(t)) for t in a]; I=[(0,1+j,1+(j+1)%seg) for j in range(seg)]
    for j in range(seg): k=(j+1)%seg; I+=[(1+j,1+seg+j,1+seg+k),(1+j,1+seg+k,1+k)]
    return part('x/soil',P,[(0,1,0)]*len(P),[(p[0]*den,p[2]*den) for p in P],I)
def plant(a,sel,tris,**k):
    p=untag(lite(a,sel,tris=tris,**k)); lo,hi=bbox(p); return p
def base0(p,frac=.06):
    """centre the plant on its stem base, roots at y=0"""
    v=np.concatenate([q.pos for q in p]); lo=v[:,1].min(); h=np.ptp(v[:,1]); b=v[v[:,1]<lo+frac*h]; c=np.median(b,0); return xf(p,T(-c[0],-lo,-c[2]))
def pot_big(s=1.): return place(rest(untag(lite('potted_plant_02','_pot$',tris=1600)+lite('potted_plant_02','_dirt',tris=1100))),s=s)
def pot_tall(s=1.): return place(rest(untag(lite('potted_plant_01','_pot$',tris=1500)+lite('potted_plant_01','_pebbles',tris=1500))),s=s)
def plant_pachira(): return pot_big(.92)+place(base0(plant('pachira_aquatica_01','_d$',7000)),0,.27,0,s=.96)
def plant_pachira_s(): return pot_clay(1.15)+[soil(.115*1.15,.205)]+place(base0(plant('pachira_aquatica_01','_a$',6200)),0,.195,0,s=.72)
def plant_calathea(): return pot_clay(1.12)+[soil(.115*1.12,.205)]+place(base0(plant('calathea_orbifolia_01','_a$',4600)),0,.19,0,s=1.0)
def plant_anthurium(): return pot_tall(.62)+place(base0(plant('anthurium_botany_01','~_a$',5600)),0,.295,0,s=.85)
def plant_fern(): return pot_clay(1.0)+[soil(.115,.185)]+place(base0(plant('fern_02','_b$',2384)),0,.185,0,s=.72)
def _planter(a,y,w,d,items,ry=0):
    out=rest(untag(atom(a))); out+=place([plane(w,d,'x/soil',den=2.2,seg=5,amp=.012,seed=3)],0,y,0)
    for sp,sel,n,x,z,r,s in items: out+=place(base0(plant(sp,sel,n)),x,y-.01,z,ry=r,s=s)
    return out
def planter_a(): F='fern_02'; return _planter('planter_box_01',.35,.80,.30,((F,'_b$',1500,-.26,0,0,.62),(F,'_c$',1500,.02,.01,130,.66),(F,'_b$',1500,.28,-.01,220,.58)))
def planter_b(): C_='calathea_orbifolia_01'; return _planter('planter_box_02',.38,1.10,.34,((C_,'_a$',1900,-.38,0,0,.8),(C_,'_b$',1200,-.02,.03,90,.95),(C_,'_a$',1900,.33,-.02,200,.78),(C_,'_d$',600,.13,.09,40,1.),(C_,'_e$',600,-.17,.08,300,1.)))
def planter_c(): A='anthurium_botany_01'; return _planter('planter_box_03',.80,.78,.52,((A,'~_b$',2800,-.17,-.04,0,.8),(A,'~_c$',2200,.19,-.02,110,.85),(A,'_04_d$',1500,.02,.13,220,.9)))
# ---------------------------------------------------------------- office
def pencil_cup():
    A='stationery_supplies'; c=rest(untag(atom(A,'_pencilcup'))); out=list(c); r=RNG(2)
    for i,n in enumerate(('pencil_new_a','pencil_new_b','pencil_used','pen_red','pen_blue','pen_fancy')):
        p=untag(atom(A,n+'$')); lo,hi=bbox(p); L=hi[0]-lo[0]; p=xf(p,T(0,L/2,0)@R('z',90 if n in('pen_blue','pencil_used') else -90)@T(*(-(lo+hi)/2))); a=i*60+r.uniform(-12,12); t=9+4*r.random(); q=xf(p,R('y',a)@T(.012,.004,0)@R('z',-t)); out+=q
    return out+place(rest(untag(atom(A,'_eraser'))),.068,0,.02,ry=25)
def papers_loose():
    A='office_notepads'; out=[]
    for i,(n,x,z,r) in enumerate((('_a4_a',0,0,8),('_a4_b',.10,.035,-14),('_a4_c',-.09,.05,31),('_note_sheet',.03,-.03,52))): out+=place(rest(untag(atom(A,n+'$'))),x,.0008*i,z,ry=r)
    return rest(out)
CH='chemistry_set'
def _c(n): return rest(untag(atom(CH,n)))
def lab_glassware(): return _c('_beaker_large$')+place(_c('_beaker_med$'),.115,0,.03,ry=40)+place(_c('_beaker_small$'),.03,0,.085,ry=200)
def lab_stand():
    p=untag(atom(CH,'_clamp$|_clamp_stand$')); lo,hi=bbox(p); return rest(p)+place(_c('_bunsen_burner$'),-.02,0,.06)
def lab_tubes():
    a=rest(untag(atom(CH,'_test_tube_stand_a$')));  out=list(a); t=rest(untag(atom(CH,'_test_tube_a$'))); lo,hi=bbox(a); w=hi[0]-lo[0]
    c=[rest(untag(atom(CH,f'_test_tube_content_{k}$'))) for k in 'acdf']
    for i in range(4): x=lo[0]+w*(.2+.2*i); out+=place(t,x,.012,0)+place(c[i],x,.014,0)
    return out
def lab_bottles():
    out=[]; r=RNG(8)
    for i,(k,l) in enumerate((('dark_a','dark_a_lid'),('dark_c','dark_c_lid'),('dark_d','dark_d_cork'),('clear_c','clear_c_lid'),('clear_d','clear_d_cork'),('dark_e','dark_e_dropper'),('clear_b','clear_b_cork'))):
        p=rest(untag(atom(CH,f'_bottle_{k}$|_bottle_{l}$'))); out+=place(p,(i%4)*.066-.10,0,(i//4)*.07,ry=r.uniform(-30,30))
    return rest(out)
# ---------------------------------------------------------------- shop / services
def shutter(a,g):
    def f():
        p=atom(a,'_graffiti' if g else '~ ?$'); lo,hi=bbox(p); return xf(untag(p),T(-(lo[0]+hi[0])/2,-lo[1],-lo[2]))
    return f
def cardboard_boxes():
    b=rest(untag(lite('cardboard_box_01',tris=900))); lo,hi=bbox(b); h=hi[1]; q=lambda *a,**k:place(b,*a,**k); return q(-.24,0,.02,4)+q(.22,0,-.03,-7,s=(1.05,1.2,1.0))+q(-.18,h*.995,0,12,s=(.95,.85,.95))+q(.23,h*1.195,-.02,86,s=(.8,.8,.8))+q(.02,0,.50,31,s=(.85,.9,.85))
def cement_pile():
    b=rest(untag(lite('cement_bag',tris=430))); r=RNG(6); out=[]; y=0
    for l in range(4):
        for i in range(2): out+=place(b,(-.24+.48*i)+r.normal(0,.012),y,r.normal(0,.012),ry=(0 if l%2==0 else 180)+r.normal(0,2.5),s=(1,.86,1)) if l<3 or i==0 else []
        y+=.132
    return out
def aircon(i):
    def f(): p=untag(atom('exterior_aircon_unit','_rusted' if i else '~$')); lo,hi=bbox(p); return xf(p,T(-(lo[0]+hi[0])/2,-lo[1],-lo[2]))
    return f
MP='modular_pipes'
def _p(n,m='pvc'): p=untag(atom(MP,f'/{n}_{m}$')); lo,hi=bbox(p); return p,lo,hi
def _pipe(n,x,y,z,m='pvc',**k): p,lo,hi=_p(n,m); return place(xf(p,T(-(lo[0]+hi[0])/2,-lo[1],0)),x,y,z,**k)
def _clamp(x,y,z,m='pvc'): # support ring, arm to the wall
    p,lo,hi=_p('pipe_support',m); return place(xf(p,T(-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,0)),x,y,z)
def drainpipe(): z=.105; return _pipe('pipe_200cm',0,0,z)+_clamp(0,.45,z)+_clamp(0,1.55,z)
def drainpipe_foot(): z=.105; p,lo,hi=_p('pipe_turn_short'); e=xf(p,T(-(hi[0]-.05),-lo[1],0)); lo2,hi2=bbox(e); e=xf(e,R('y',90)); return place(e,0,0,z)+_pipe('pipe_40cm',0,.15,z)+_clamp(0,.38,z)
def pipe_valves():
    m='metal'; z=.11; out=[]
    for x,v in((-.30,'pipe_valve_small_1'),(0,'pipe_valve_large'),(.30,'pipe_valve_small_2')):
        p,lo,hi=_p(v,m); h=hi[1]-lo[1]; out+=_pipe('pipe_60cm',x,0,z,m)+_pipe(v,x,.60,z,m)+_pipe('pipe_60cm',x,.60+h,z,m)+_clamp(x,.30,z,m)+_clamp(x,.90+h,z,m)
    return out
def pipes_industrial():
    """riser pair with a gate valve and a U bend on top"""
    A='modular_industrial_pipes_01'
    def g(n,x,y,sy=1.,cx=None): p=untag(atom(A,f'_{n}$')); lo,hi=bbox(p); return xf(p,T(x,y,0)@S(1,sy,1)@T(-((lo[0]+hi[0])/2 if cx is None else cx),-lo[1],0)),(hi[1]-lo[1])*sy
    a,h=g('pipe02',-.199,0); out=list(a); y=0
    for n,k,cx in(('pipe01',.916,None),('pipe08',1.,None),('pipe01',.916,None)): b,q=g(n,.199,y,k,cx); out+=b; y+=q
    u,_=g('pipe05',0,0); lo,hi=bbox(u); return out+xf(u,T(0,h,0)@R('y',180)@R('x',180)@T(0,-hi[1],0)@S(1,1,1)) if 0 else out+xf(u,T(0,h+hi[1],0)@R('z',180))
GU='modular_metal_gutter'
def _g(n): p=untag(atom(GU,n)); lo,hi=bbox(p); return p,lo,hi
def downspout():
    s,lo,hi=_g('~_section$'); s=xf(s,T(-(lo[0]+hi[0])/2,-lo[1],-(lo[2]+hi[2])/2)); o,l2,h2=_g('~_outlet$'); f,l3,h3=_g('~_funnel$'); z=.12; k,l4,h4=_g('~_coupler$'); k=xf(k,T(-(l4[0]+h4[0])/2,-l4[1],-(l4[2]+h4[2])/2))
    v=np.concatenate([p.pos for p in o]); top=v[v[:,1]>h2[1]-.02]; c=(top.min(0)+top.max(0))/2; o=xf(o,T(-c[0],-l2[1],-c[2])); y=h2[1]-l2[1]; out=place(o,0,0,z)
    out+=place(s,0,y-.03,z)+place(k,0,y+.92,z)+place(s,0,y+.96,z); return out
def gutter():
    g,lo,hi=_g('~$'); return xf(g,T(-(lo[0]+hi[0])/2,-lo[1],-lo[2]))
def conduit():
    A='modular_electric_cables'; q=lambda n:(lambda p:xf(p,T(-(bbox(p)[0][0]+bbox(p)[1][0])/2,-bbox(p)[0][1],0)))(untag(atom(A,f'/{n}$')))
    return place(q('cable_box_double'),0,0,0)+place(q('cable_straight_long'),-.0,.19,0)+place(q('cable_box_4way'),0,.79,0)+place(q('cable_straight_long'),0,.98,0)+place(q('cable_lightswitch'),0,1.58,0)
# ---------------------------------------------------------------- street
def hydrant(aged):
    def f(): return rest(untag(atom('fire_hydrant','_aged')) if aged else untag(atom('fire_hydrant',None,'_aged')))
    return f
def trashcan(i):
    def f():
        s='_rust' if i else ''; A='metal_trash_can'; c=untag(atom(A,f'~{s}(_handle_left|_handle_right)?$')); l=untag(atom(A,f'~{s}_lid$')); lo,hi=bbox(c); cx,cz=(lo[0]+hi[0])/2,(lo[2]+hi[2])/2; c=xf(c,T(-cx,-lo[1],-cz)); top=hi[1]-lo[1]
        # the lid leans on the can: fit its plane and lay it on top
        v=np.concatenate([p.pos for p in l]); m=v.mean(0); u,_,vt=np.linalg.svd(v-m,full_matrices=False); n=vt[2]; n=n if n[0]<0 else -n; y=np.array([0,1.,0]); ax=np.cross(n,y); s_=np.linalg.norm(ax); ax/=max(s_,1e-9); a=math.atan2(s_,n@y); k=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); M=np.eye(4); M[:3,:3]=np.eye(3)+math.sin(a)*k+(1-math.cos(a))*k@k; l=xf(l,M@T(*(-m))); lo,hi=bbox(l); l=xf(l,T(-(lo[0]+hi[0])/2,0,-(lo[2]+hi[2])/2)); v=np.concatenate([p.pos for p in l]); r=np.hypot(v[:,0],v[:,2]); rim=v[r>.93*r.max()][:,1]
        return c+place(l,0,top-rim.min()-.022,0,ry=17,rz=1.2)
    return f
def trash_bags():
    b=rest(untag(lite('trashbag',tris=1500))); c=rest(untag(lite('trashbag',tris=900))); return place(b,-.25,0,.02,20)+place(b,.24,0,-.05,205,s=(1.08,.93,1.05))+place(c,.02,0,.36,110,s=(.86,.80,.9))+place(c,.0,.40,-.02,300,rx=9,s=(.88,.82,.88))
def bench(back):
    """the source is an exploded kit: legs, arms and back supports are brought to the seat (centre x=-1.16)"""
    A='modular_street_seating'; g=lambda n,x=0,y=0: xf(untag(atom(A,f'/{n}$')),T(1.16+x,y,0))
    def f():
        leg=g('legs_single',.15)+(g('arm_rest_01',.15,-.1) if back else []); out=g('seat')+g('crossbar',0,.1)+g('suspended_support_01',0,.1)+leg+xf(leg,S(-1,1,1))
        return out+(g('seat_back')+g('back_support_r',.1)+g('back_support_l',-.1) if back else [])
    return f
CL='modular_chainlink_fence'
def fence():
    p=untag(atom(CL,'~_double$')); lo,hi=bbox(p); p=xf(p,T(-(lo[0]+hi[0])/2,0,0)); q=untag(atom(CL,'~_post$')); a,b=bbox(q); q=xf(q,T(-(a[0]+b[0])/2,0,-(a[2]+b[2])/2)); return p+place(q,-1.0,0,0)
def fence_gate():
    """2 m bay with a 0.9 m wicket gate; the gate (and its latch) is a movable node"""
    f=untag(lite(CL,'~_door_frame$',tris=5200)); g=atom(CL,'~_door_(gate|latch)$')
    for q in g: q.tag='gate'
    return xf(f+g,T(-1.0,0,0))
def patio(k):
    def f():
        p=rest(untag(atom('outdoor_table_chair_set_01','~_'+k+'$')))
        if k.startswith('chair'):
            v=np.concatenate([q.pos for q in p]); b=v[v[:,1]>.7]; a=math.degrees(math.atan2(-b[:,0].mean(),-b[:,2].mean())); p=rest(place(p,ry=-a))
        return p
    return f
def tire_stack():
    t=untag(lite('old_tyre',tris=1400)); r=RNG(12); t=rest(xf(t,R('x',90))); lo,hi=bbox(t); h=hi[1]*.965; out=[]
    for i in range(4): out+=place(t,r.normal(0,.022),i*h,r.normal(0,.022),ry=r.uniform(0,360))
    return out
# ---------------------------------------------------------------- small
def postcards():
    out=[]; r=RNG(3); A='postcard_set_01'
    for i,n in enumerate((1,6,11,16,19)): p=untag(atom(A,f'postcard_{n:02d}$')); lo,hi=bbox(p); p=xf(p,R('x',-90)@T(*(-(lo+hi)/2))); out+=place(p,r.normal(0,.045),.0008+.0007*i,r.normal(0,.03),ry=r.uniform(-50,50))
    return rest(out)
def pistol():
    """muzzle +Z; magazine seated in the grip; slide / hammer / trigger / magazine are movable nodes"""
    A='service_pistol'; p=atom(A,'_(pistol|slide|hammer|trigger)_a$'); m=atom(A,'_magazine_loaded'); g=np.concatenate([q.pos for q in p if 'pistol_a' in q.node]); v=np.concatenate([q.pos for q in m]); y=g[:,1].min(); a=g[g[:,1]<y+.02]; b=v[v[:,1]<v[:,1].min()+.02]; d=(a.min(0)+a.max(0)-b.min(0)-b.max(0))/2; d[1]=y-v[:,1].min()+.0015; m=xf(m,T(*d))
    for q in p+m: q.tag=next((k for k in('slide','hammer','trigger','magazine') if k in q.node),None)
    return xf(p+m,R('y',-90))
def katana():
    s=rest(untag(atom('katana_stand_01'))); k=untag(atom('antique_katana_01')); lo,hi=bbox(k); L=hi[1]-lo[1]; k=xf(k,R('z',90)@T(-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-(lo[2]+hi[2])/2)); a,b=bbox(s); return s+place(k,0,b[1]*.86,(a[2]+b[2])/2+.012)
def cannonballs():
    b=rest(untag(lite('cannon_01','_ball_01',tris=300))); lo,hi=bbox(b); d=(hi[0]-lo[0]); h=d*math.sqrt(3)/2; out=[]
    for x,z in((0,-h*2/3),(-d/2,h/3),(d/2,h/3)): out+=place(b,x,0,z,ry=x*900)
    return out+place(b,0,d*.8165,0,ry=77)

def chandelier_c():
    """Chandelier_03 with its flame bulbs split off as a luminous material (they share the brass texture in the source)"""
    out=[]
    for p in untag(atom('Chandelier_03')):
        if not p.mat.endswith('/Chandelier_03'): out.append(p); continue
        c=bycomp(p,lambda i:i.tris==182); out.append(bycomp(p,lambda i:i.tris!=182)); a=albedo_tri(c); k=(a.max(1)-a.min(1)<.05)&(a.mean(1)>.55); b=cut(c,k); b.mat='Chandelier_03/em_bulb'; out+=[b,cut(c,~k)]
    return out

def coffee_cart():
    """CoffeeCart_01 without the power lead and the wall socket that hang in the air 0.7 m beside it"""
    return [bycomp(p,lambda i:i.lo[0]>-.95) if p.mat.endswith('_props') else p for p in untag(atom('CoffeeCart_01'))]
