"""Ground-level helpers for landmarks that are laid out from the aerial survey: surfaces that follow the visible ground, painted lines, walls, fences, masts, courts."""
import numpy as np, shapely
from lm import *; from parts import *
def shp(P): return P if hasattr(P,'geom_type') else Polygon(P)
def surf(B,P,mat,off=0.,grid=2.5,c=None,uvrot=0.,wear=None,solid=None,m=None):
    """paved/planted area following the visible ground (+off). wear=(rgb multiplier, scale, amount): soft patches in the vertex colour"""
    m=m or B.m; P=shp(P)
    for g in polys(P):
        n0=len(m.parts); m.floor(g,(lambda x,z:B.gh(x,z)+off),mat,grid=grid,c=c,uvrot=uvrot,**({} if solid is None else {'solid':solid}))
        if wear:
            col,sc,am=wear
            for q in m.parts[n0:]: k=np.clip((noise(q['p'][:,[0,2]],sc,11,3)-.5)*3.2+am,0,1)[:,None]; q['c'][:,:3]*=(1-k)+k*np.array(col)
def line(B,pts,w,mat='plaster#white',off=.012,grid=2.5,closed=False,m=None):
    """painted stripe along a polyline"""
    m=m or B.m; q=list(pts)+([pts[0]] if closed else [])
    with m.nosolid(),m.lod(MID): surf(B,LineString(q).buffer(w/2,cap_style=2,join_style=2),mat,off,grid,m=m,solid=False)
def seg_(pts,st=2.5,closed=False): q=list(pts)+([pts[0]] if closed else []); return np.asarray(shapely.segmentize(LineString(q),st).coords)[:(-1 if closed else None)]
def wallp(B,pts,h,t,mat,cap=None,st=3.,closed=False,deep=.5,y=None,base=None,m=None):
    """garden/boundary wall along a polyline, follows the ground (or level top at y)"""
    m=m or B.m; q=seg_(pts,st,closed); g=B.gh(q[:,0],q[:,1]); top=g+h if y is None else np.full(len(q),y); P=np.column_stack([q[:,0],top,q[:,1]])
    m.sweep([(-t/2,-h-deep),(-t/2,0),(t/2,0),(t/2,-h-deep)][::-1],P,mat,closed=closed,smooth=20,solid=True)
    if cap: m.sweep([(-t/2-.05,0),(-t/2-.05,.07),(t/2+.05,.07),(t/2+.05,0)][::-1],P,cap,closed=closed,smooth=20)
    if base: m.sweep([(-t/2-.012,-h-.1),(-t/2-.012,-h+base[0]),(t/2+.012,-h+base[0]),(t/2+.012,-h-.1)][::-1],P,base[1],closed=closed,smooth=20)
def fence(B,pts,h=2.2,every=2.6,mat='metal_paint#dgrey',mesh='mesh_grille',r=.03,y0=0.,mid=1,closed=False,m=None,solid=True):
    """posts + wire mesh panels following the ground"""
    m=m or B.m; q=seg_(pts,every,closed); y=B.gh(q[:,0],q[:,1])+y0; n=len(q)
    for (x,z),a in zip(q,y): m.cyl(x,z,r,a-.3,a+h,mat,n=7,solid=False)
    P=np.column_stack([q[:,0],y+h,q[:,1]]); P=np.concatenate([P,P[:1]]) if closed else P
    with m.nosolid(): m.tube(P,r*.8,mat,n=5); [m.tube(P-[0,h*(k+1)/(mid+1),0],r*.6,mat,n=4) for k in range(mid)]
    for a,b in zip(P[:-1],P[1:]):
        with m.nosolid(): m.quad((a[0],a[1]-h,a[2]),(b[0],b[1]-h,b[2]),tuple(b),tuple(a),mesh)
        if solid: m.wtri([(a[0],a[1]-h,a[2]),(b[0],b[1]-h,b[2]),tuple(b),tuple(a)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
def net(B,pts,h,y0=0.,every=7.,mat='metal_paint#dgrey',closed=False,m=None):
    """tall ball-stop net on slim masts (drawn as a very open mesh)"""
    m=m or B.m; q=seg_(pts,every,closed); y=B.gh(q[:,0],q[:,1])+y0; P=np.column_stack([q[:,0],y+h,q[:,1]]); P=np.concatenate([P,P[:1]]) if closed else P
    with m.nosolid():
        for (x,z),a in zip(q,y): m.cyl(x,z,.045,a-.3,a+h+.1,mat,n=7)
        m.tube(P,.012,mat,n=4)
        for a,b in zip(P[:-1],P[1:]):
            L=math.dist(a,b); nx=max(1,round(L/.6)); ny=max(1,round(h/.6))
            with m.lod(NEAR):
                for k in range(1,nx): t=k/nx; p=a+(b-a)*t; m.tube([tuple(p),(p[0],p[1]-h,p[2])],.004,'plastic_white',n=3,cap=False)
                for k in range(1,ny): m.tube([tuple(a-[0,h*k/ny,0]),tuple(b-[0,h*k/ny,0])],.004,'plastic_white',n=3,cap=False)
def mast(B,x,z,h=12.,yaw=0.,n=4,mat='metal_paint#lgrey',lum=26000,rng=34,m=None,cross=2.2):
    """floodlight mast: tapered pole, cross arm, n projectors looking along yaw; returns head position"""
    m=m or B.m; y=float(B.gh(np.array([x]),np.array([z]))[0]); m.box(x-.3,x+.3,y-.4,y+.25,z-.3,z+.3,'concrete_worn'); m.cyl(x,z,.13,y,y+h,mat,n=12,r1=.075)
    with m.nosolid(),m.at(x,y+h-.35,z,yaw=yaw):
        m.box(-cross/2,cross/2,-.05,.05,-.05,.05,mat)
        for k in range(n):
            u=(k-(n-1)/2)*(cross-.4)/max(1,n-1)
            with m.at(u,.02,.12,pitch=.75): m.box(-.24,.24,-.17,.17,-.10,.10,'metal_paint#dgrey',bevel=.02); m.panel((-.21,-.14,.21,.14),'em_cool',.105)
    d=(math.sin(yaw)*.62,-.78,math.cos(yaw)*.62); B.light(x+math.sin(yaw)*.3,y+h-.4,z+math.cos(yaw)*.3,lum,(.92,.96,1),rng,type='spot',dir=[round(v,3) for v in d],cone=112,when='night'); return y+h
def quadxz(B,P,mat,off,m=None): surf(B,P,mat,off,grid=3.,m=m)
def court(B,o,u,W,L,fn):
    """painted court in its own frame: origin o (corner, local plan), u = direction of the length axis; fn(pt) draws with pt(a,b) -> plan point (a along width, b along length)"""
    u=np.array(u,float); u/=np.hypot(*u); v=np.array([u[1],-u[0]]); fn(lambda a,b:tuple(np.array(o)+v*a+u*b))
def tree_pit(B,x,z,s=1.2): m=B.m; surf(B,sbox(x-s/2,z-s/2,x+s/2,z+s/2),'w:soil',.01)
def flight(m,p0,p1,w,y0,y1,mat,n=None,rise=.17,rail=None,side=None,**k):
    """straight stair in plan coordinates: foot of the lowest riser at p0, end of the last tread at p1 (level y1); rail = dict for railing() on both sides"""
    dx,dz=p1[0]-p0[0],p1[1]-p0[1]; L=math.hypot(dx,dz); H=y1-y0; n=n or max(1,round(abs(H)/rise))
    with m.at(p0[0],y0,p0[1],yaw=math.atan2(-dx,-dz)): m.stairs(w,n,H/n,L/n,mat,**({'side':side} if side else {}),**k)
    if rail is not None:
        u=np.array([-dz,dx])/L
        for s in(-1,1): o=u*s*(w/2-.05); railing(m,[(p0[0]+o[0],y0+H/n,p0[1]+o[1]),(p1[0]+o[0],y1,p1[1]+o[1])],**rail)
def pool(B,P,y,mat='w:pool_tile~3FB4CB',cop='stone_white',depth=1.25,wl=.10,cw=.38,m=None,grid=2.,lod=ALL):
    """swimming pool: P = water outline, y = terrace level; coping, tiled basin, water sheet.  Returns the hole that has to be left in the terrace floor"""
    m=m or B.m; P=shp(P); R=P.buffer(cw,join_style=1,quad_segs=5)
    with m.solid('stone'):
        m.floor(R.difference(P),y+.03,cop,grid=grid); m.floor(P,y-depth,mat,grid=grid)
        for r,o in((ring_xz(P),0),(ring_xz(R),1)):
            for a,b,L in edges(r):
                if L<.02: continue
                if o: m.quad((a[0],y-.02,a[1]),(b[0],y-.02,b[1]),(b[0],y+.03,b[1]),(a[0],y+.03,a[1]),cop,solid=False); continue
                m.quad((b[0],y-depth,b[1]),(a[0],y-depth,a[1]),(a[0],y+.03,a[1]),(b[0],y+.03,b[1]),mat,solid=False); m.wtri([(a[0],y-depth,a[1]),(b[0],y-depth,b[1]),(b[0],y+.03,b[1]),(a[0],y+.03,a[1])],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    with m.nosolid(): m.floor(P,y-wl,'water_clear',grid=1.2)
    return R
def hip(m,x0,x1,z0,z1,y,rise,mat,over=.6,t=.14,soffit='plaster#white',ridge=None):
    """hipped roof over the rectangle x0..x1, z0..z1 (eaves at y, overhang over)"""
    X0,X1,Z0,Z1=x0-over,x1+over,z0-over,z1+over; w,d=X1-X0,Z1-Z0; r=min(w,d)/2; cx,cz=(X0+X1)/2,(Z0+Z1)/2; a,b=((X0+r,cz),(X1-r,cz)) if w>=d else ((cx,Z0+r),(cx,Z1-r)); yt=y+rise
    A,Bb,C,D=(X0,y,Z1),(X1,y,Z1),(X1,y,Z0),(X0,y,Z0); Pq,Q=(a[0],yt,a[1]),(b[0],yt,b[1])
    if w>=d: F=[(A,Bb,Q,Pq),(Bb,C,Q),(C,D,Pq,Q),(D,A,Pq)]
    else: F=[(Bb,C,Pq,Q),(C,D,Pq),(D,A,Q,Pq),(A,Bb,Q)]
    for f in F:
        f=[np.array(v,float) for v in f]
        if len(f)==4: m.quad(*f,mat,nu=6,nv=4)
        else: m.quad(f[0],f[1],f[2],f[2],mat,nu=6,nv=4)
    P=Polygon([(X0,Z0),(X1,Z0),(X1,Z1),(X0,Z1)]); m.floor(P,y-t,soffit,down=True,solid=False,grid=2.)
    for p,q,L in edges(ring_xz(P)): m.quad((p[0],y-t,p[1]),(q[0],y-t,q[1]),(q[0],y+.01,q[1]),(p[0],y+.01,p[1]),soffit,solid=False)
    if ridge:
        with m.nosolid(): [m.tube([u,v],.07,ridge,n=6) for u,v in((A,Pq if w>=d else Q),(Bb,Q),(C,Q if w>=d else Pq),(D,Pq),(Pq,Q)) if np.linalg.norm(np.subtract(u,v))>.1]
def palapa(m,x,y,z,r=1.6,h=2.15,rise=.85,seed=0,mat='w:estera_reed~9A8464',post='wood_old',n=18):
    """round thatched parasol on a post"""
    rs=np.random.RandomState(seed+3); a=np.linspace(0,2*PI,n,endpoint=False); G=[]
    for f,yy,j in((0.02,h+rise,0),(.35,h+rise*.70,.03),(.70,h+rise*.36,.05),(1.,h,.09),(1.03,h-.16,.12)): rr=r*f*(1+rs.uniform(-j,j,n)); G.append(np.column_stack([x+rr*np.sin(a),y+yy+rs.uniform(-j,j,n)*.5,z+rr*np.cos(a)]))
    G=np.stack(G[::-1]); G=np.concatenate([G,G[:,:1]],1); m.cyl(x,z,.06,y-.1,y+h+rise*.6,post,n=8)
    with m.nosolid(): m.loft(G,mat); m.loft(G[:4]-[0,.05,0],mat,flip=True)
def boulders(B,pts,mat='rock_cliff',seed=0,y=None,m=None,kinds=4,surface='rock'):
    """pts: (x,z,size[,dy]) angular breakwater stones"""
    m=m or B.m; rs=np.random.RandomState(seed); subs=[]
    for k in range(kinds):
        s=Mesh('b'); ico=_ico(); p=ico[0]*(1+rs.uniform(-.22,.22,(len(ico[0]),1)))*rs.uniform(.72,1.12,3); s.add(*_flat(p,ico[1]),mat); subs.append(s)
    for k in range(kinds):
        q=[p for i,p in enumerate(pts) if i%kinds==k]
        if not q: continue
        Ms=[T(p[0],(float(B.gh(np.array([p[0]]),np.array([p[1]]))[0]) if y is None else y)+(p[3] if len(p)>3 else 0.)+p[2]*.18,p[1],yaw=rs.uniform(0,6.28),pitch=rs.uniform(-.5,.5),roll=rs.uniform(-.5,.5),s=p[2]*.55) for p in q]; m.inst(subs[k],Ms,tints=[(v,v*.985,v*.96) for v in rs.uniform(.55,1.,len(q))],solid=surface,uvjit=1.)
def _ico():
    t=(1+5**.5)/2; v=np.array([(-1,t,0),(1,t,0),(-1,-t,0),(1,-t,0),(0,-1,t),(0,1,t),(0,-1,-t),(0,1,-t),(t,0,-1),(t,0,1),(-t,0,-1),(-t,0,1)],float); v/=np.linalg.norm(v,axis=1,keepdims=True)
    f=np.array([(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]); return v,f
def _flat(p,f):
    t=p[f]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True); P=t.reshape(-1,3); N=np.repeat(n,3,0); ax=np.abs(N).argmax(1); uv=np.where((ax==0)[:,None],P[:,[2,1]],np.where((ax==1)[:,None],P[:,[0,2]],P[:,[0,1]])); return P,N,uv,np.arange(len(P)).reshape(-1,3)
BEDCOL=dict(orange='C9701F',yellow='C9B01E',purple='5A5470',lilac='8A7C74',pink='B0567E',red='A8323A',green='5E7238')
def bed(B,P,kind='yellow',cut=True,edge=None,m=None,seed=0,dy=.02,dens=1.):
    """planting bed read from the photo: soil, plus marigold tiles of the vegetation set (orange/yellow) or own low foliage (purple, lilac, green, pink, red)"""
    m=m or B.m; P=shp(P).buffer(0); rs=np.random.RandomState(seed+int(abs(P.centroid.x*7+P.centroid.y*3))%9999)
    if cut: B.cut(P.buffer(-.05))
    for g in polys(P):
        with m.solid('dirt'): m.floor(g,(lambda x,z:B.gh(x,z)+dy),'w:soil',grid=1.6,c=(.75,.68,.6))
        if edge: q=ring_xz(g); m.sweep([(-.05,-.2),(-.05,.09),(.05,.09),(.05,-.2)],[(x,float(y)+dy,z) for (x,z),y in zip(q,B.gh(np.array(q)[:,0],np.array(q)[:,1]))],edge,closed=True)
        c=mats.hexlin(BEDCOL.get(kind,kind)); c=np.array(c)
        with m.nosolid(),m.lod(L1|L2): surf(B,g.buffer(-.04),'leaf_col',dy+.10,1.2,c=tuple(np.clip(c/np.array([.82,.78,.66])*.85,0,1)),solid=False,m=m)          # far: coloured mat
        if kind in('orange','yellow','pink'):
            x0,z0,x1,z1=g.bounds; a=.86; sp,v={'orange':('flower_patch_a',0),'yellow':('flower_patch_a',1),'pink':('flower_patch_b',2)}[kind]
            for i in range(int((x1-x0)/a)+2):
                for j in range(int((z1-z0)/a)+2):
                    p=(x0+(i+.5*(j%2))*a+rs.uniform(-.06,.06),z0+j*a+rs.uniform(-.06,.06)); t=sbox(p[0]-.45,p[1]-.45,p[0]+.45,p[1]+.45); f=t.intersection(g).area/t.area
                    if f>.52: B.plant(sp,p[0],p[1],None if False else float(B.gh(np.array([p[0]]),np.array([p[1]]))[0])+dy,rs.randint(4)*PI/2+rs.uniform(-.2,.2),round(rs.uniform(.86,1.04) if f>.85 else .78,2),variant=v)
        else:
            n=int(g.area*24*dens); K=[]
            x0,z0,x1,z1=g.bounds; q=np.column_stack([rs.uniform(x0,x1,n*3),rs.uniform(z0,z1,n*3)]); q=q[shapely.contains_xy(g.buffer(-.06),q[:,0],q[:,1])][:n]
            if not len(q): continue
            s=Mesh('tuft')
            for k in range(5): a=k*1.26+.3*(k%2); r=.085; h=.11+.05*(k%3); d=np.array([math.cos(a),math.sin(a)]); e=np.array([-d[1],d[0]])*.036; p=[(0,0,0),tuple([d[0]*r*.6+e[0],h*.75,d[1]*r*.6+e[1]]),tuple([d[0]*r*1.35,h,d[1]*r*1.35]),tuple([d[0]*r*.6-e[0],h*.75,d[1]*r*.6-e[1]])]; s.add(np.array(p),np.tile([d[0]*.35,.94,d[1]*.35],(4,1)),np.zeros((4,2)),np.array([(0,1,2),(0,2,3)]),'leaf_col')
            y=B.gh(q[:,0],q[:,1])+dy; base=np.array([.82,.78,.66]); jit=rs.uniform(.55,1.05,(len(q),1))*np.where(rs.rand(len(q),1)<.16,np.array([[1.35,1.1,1.6]]),1.)
            with m.nosolid(),m.lod(NEAR): m.inst(s,[T(a,b,d,yaw=rs.uniform(0,6.28),s=rs.uniform(.75,1.35)) for (a,d),b in zip(q,y)],tints=np.clip(c/base*jit,0,1),solid=False)
