"""Pieces of the mall: measured plan access, slab edges, retaining walls, parasols, planters, benches, pergolas, moving walkway, lattice, awnings, stairs along a path."""
import os,json,shapely
from lm import *; from shops import *; from parts import _P
import relief,yard
PLAN=json.load(open(f'{os.path.dirname(os.path.abspath(__file__))}/mall_plan.json'))
YP,YG,YC,YL,YT,YV=0.,-3.8,-7.7,-11.3,-14.3,-17.4
FLW='planks~BEBCBB'; BEI='planks~CDBB98'; CEM='plaster#E9E6DE'; GST='metal_paint~20463A'; BAR='metal_paint~26292C'; DGL='glass_dark'; TIM='wood_deck~8A5A3C'; TRF='w:turf_synthetic~56694F'; COP='concrete_smooth'
def PG(*n):
    R=[]
    for k in n:
        p=PLAN['poly'][k]['p']; p=[p] if isinstance(p[0][0],(int,float)) else p; g=Polygon(p[0],p[1:]); R+=polys(g if g.is_valid else g.buffer(0))
    return unary_union(R)
def close_(P,d=.15): return P.buffer(d,join_style=2).buffer(-d,join_style=2)
def RL(k): return [tuple(p) for p in PLAN['rails'][k]['p']]
def runs(P,keep,seg=1.5):
    """boundary runs (outside on the right) whose segments pass keep(mid_out[n,2], mid_in[n,2]) -> bool[n]"""
    out=[]
    for g in polys(P):
        g=orient(g,-1.)
        for r in [g.exterior]+list(g.interiors):
            q=np.asarray(shapely.segmentize(r,seg).coords)[:,:2]; d=np.diff(q,axis=0); L=np.hypot(d[:,0],d[:,1]); ok=L>1e-6; d=d/np.maximum(L,1e-9)[:,None]; n=np.column_stack([-d[:,1],d[:,0]]); mid=(q[1:]+q[:-1])/2; f=keep(mid+n*.35,mid-n*.35)&ok; N=len(f)
            if not f.any(): continue
            if f.all(): out.append((q[:-1],True)); continue
            s=next(k for k in range(N) if f[k] and not f[k-1]); cur=[]
            for j in range(N):
                k=(s+j)%N
                if f[k]: cur+=[q[k],q[k+1]]
                elif cur: out.append((np.array(cur),False)); cur=[]
            if cur: out.append((np.array(cur),False))
    R=[]
    for q,c in out:
        if not c: keepi=[0]+[k for k in range(1,len(q)) if np.hypot(*(q[k]-q[k-1]))>1e-4]; q=q[keepi]
        l=shapely.simplify(shapely.LineString(np.concatenate([q,q[:1]]) if c else q),.012); q=np.asarray(l.coords); R.append((q[:-1] if c else q,c))
    return [r for r in R if len(r[0])>1 and shapely.length(shapely.LineString(r[0]))>.3]
def inside(P): 
    P=P.buffer(0); shapely.prepare(P); return lambda o,i:shapely.contains_xy(P,o[:,0],o[:,1])
def resamp(q,step=2.5,closed=False):
    q=np.asarray(q,float); l=shapely.segmentize(LineString(np.concatenate([q,q[:1]]) if closed else q),step); return np.asarray(l.coords)
def wall_down(m,P,y,mat,keep,bottom,sf='stone',step=2.5,grid=2.6):
    """retaining wall / building side under the edge of P where keep() holds, from y down to bottom (number or f(x,z))"""
    with m.solid(sf):
        for q,c in runs(P,keep):
            q=resamp(q,step,c); b=np.full(len(q),float(bottom)) if np.isscalar(bottom) else np.minimum(bottom(q[:,0],q[:,1]),y-.1); relief.strip(m,q,b,y,mat,normal=1)
_rail=railing
def railing(m,path,**k):
    """every rail of the mall stops people: parts.railing only writes its collision wall inside solid()"""
    with m.solid('metal'): _rail(m,path,**k)
def edge(m,P,y,keep,d=.42,mat=CEM,lit=True,up=.03):
    """white slab edge with a light line under it"""
    for q,c in runs(P,keep):
        with m.nosolid(): m.sweep([(-.30,-d),(0,-d),(0,up),(-.16,up),(-.16,0)],[(a,y,b) for a,b in q],mat,closed=c)
        if lit:
            with m.nosolid(),m.lod(MID): m.sweep([(-.20,-d-.004),(-.24,-d-.004)],[(a,y,b) for a,b in q],'em_soft',closed=c)
def dashes(m,P,y,ang,du,dv,l,w,mat,seed=0,jit=.35,lod=L0|L1):
    """single darker planks of the floor pattern: rows along the direction ang, every other row shifted"""
    rs=np.random.RandomState(seed); c,s=math.cos(ang),math.sin(ang); x0,z0,x1,z1=P.bounds; cx,cz=(x0+x1)/2,(z0+z1)/2; R=math.hypot(x1-x0,z1-z0)/2; P_=P.buffer(-l*.5); shapely.prepare(P_); q=Mesh('d'); q.quad((-l/2,0,w/2),(l/2,0,w/2),(l/2,0,-w/2),(-l/2,0,-w/2),mat,solid=False); M=[]
    for j in range(-int(R/dv)-1,int(R/dv)+2):
        for i in range(-int(R/du)-1,int(R/du)+2):
            u=(i+.5*(j%2))*du+rs.uniform(-jit,jit)*du*.3; v=j*dv+rs.uniform(-jit,jit)*dv*.25; x,z=cx+c*u-s*v,cz+s*u+c*v
            if shapely.contains_xy(P_,x,z): M.append(T(x,y,z,-ang))
    if M:
        with m.lod(lod),m.nosolid(): m.inst(q,M,solid=False)
def parasol(m,x,z,y,l,h,col,yaw=0.,n=4,mat='w:awning_canvas',pole='metal_paint#white',rise=.55,stripes=None):
    """square or octagonal parasol with a short valance"""
    r=l/2*(math.sqrt(2) if n==4 else 1.06); sub=mat if '~' in col or not col else f'{mat}~{col}'
    with m.at(x,y,z,yaw=yaw+(PI/4 if n==4 else 0.)),m.nosolid():
        m.lathe([(r,h-rise-.14),(r,h-rise),(.05,h),(0,h+.02)],n,sub,flat=True,solid=False); m.lathe([(.05,h-.03),(r-.015,h-rise-.02),(r-.015,h-rise-.14)],n,sub,flat=True,solid=False)
        with m.lod(MID): m.cyl(0,0,.032,0,h+.08,pole,n=8); 
        with m.lod(L0):
            for k in range(n): a=2*PI*k/n; m.tube([(math.sin(a)*(r-.03),h-rise-.03,math.cos(a)*(r-.03)),(math.sin(a)*.05,h-.07,math.cos(a)*.05)],.012,pole,n=4,cap=False)
            m.extrude(circle(0,0,.32,10),0,.07,'granite_dark',bevel=.02)
    m.wbox(x-.05,x+.05,y,y+2.1,z-.05,z+.05,'metal')
def ballpot(m,x,z,y,r=.38,mat='plaster#F3F0EA'):
    with m.at(x,y,z),m.solid('stone'): m.lathe([(r*.62,0),(r*.95,r*.5),(r,r*.9),(r*.86,r*1.42),(r*.72,r*1.50),(r*.66,r*1.36),(0,r*1.36)],14,mat,solid=False); m.floor(circle(0,0,r*.66,12),r*1.37,'w:soil',solid=False)
    m.wbox(x-r*.8,x+r*.8,y,y+r*1.5,z-r*.8,z+r*.8,'stone')
def seatring(B,x,z,y):
    m=B.m
    with m.at(x,y,z):
        with m.solid('stone'): m.lathe([(.44,0),(.47,.06),(.47,.72),(.41,.76),(.38,.66),(0,.66)],20,'plaster#F3F0EA',solid=False)
        with m.nosolid():
            for k in range(6):
                with m.at(yaw=k*PI/3): G=[]; [G.append([(xx,yy,zz) for xx in(-.30,-.15,.15,.30)]) for yy,zz in((.10,.98),(.40,1.02),(.43,.70),(.46,.54),(.86,.46))]; m.loft(np.array(G),'plastic_white'); m.loft(np.array(G)[::-1],'plastic_white')
    m.wbox(x-.85,x+.85,y,y+.45,z-.85,z+.85,'plastic'); B.plant('ficus',x,z,y+.55,scale=.18)                 # crown 1.7 m, 2.4 m above the floor
def bench(m,x,z,y,yaw,l=2.0,w=.55,mat='wood_brown~7A3B2E',leg='metal_paint#white',back=False):
    with m.at(x,y,z,yaw=yaw),m.nosolid():
        n=5
        for k in range(n): zz=-w/2+(k+.5)*w/n; m.box(-l/2,l/2,.42,.47,zz-w/n*.40,zz+w/n*.40,mat,skip='y')
        for s in(-1,1): m.box(s*l*.38-.03,s*l*.38+.03,0,.42,-w*.42,w*.42,leg,skip='yY')
    with m.at(x,y,z,yaw=yaw): m.wbox(-l/2,l/2,0,.47,-w/2,w/2,'wood')
def lampost(m,x,z,y,h=3.0,mat='metal_paint#white'):
    with m.at(x,y,z),m.nosolid(): m.cyl(0,0,.035,0,h,mat,n=8); m.lathe([(.05,h-.06),(.24,h),(.24,h+.05),(0,h+.12)],14,mat,solid=False); m.floor(circle(0,0,.22,12),h-.002,'em_soft',down=True)
def lightcol(m,x,z,y,h=2.5,w=.24,yaw=.7):
    with m.at(x,y,z,yaw=yaw): 
        with m.nosolid(): m.box(-w/2,w/2,.25,h,-w/2,w/2,'em_soft',skip='yY'); m.box(-w/2-.02,w/2+.02,0,.25,-w/2-.02,w/2+.02,'metal_paint#white',skip='y'); m.box(-w/2-.02,w/2+.02,h,h+.06,-w/2-.02,w/2+.02,'metal_paint#white')
        m.wbox(-w/2,w/2,0,h,-w/2,w/2,'metal')
def pergola(m,x,z,y,yaw,l=5.3,w=4.2,h0=4.3,h1=6.05,mat='timber~7A6551'):
    """timber lattice: two curved beams 4 m apart, 16 purlins, dense slats in a lens-shaped field; local +Z = high open end"""
    H=lambda t:h0+(h1-h0)*(1-(1-t)**1.8)
    with m.at(x,y,z,yaw=yaw),m.nosolid():
        t=np.linspace(0,1,7)
        for s in(-1,1): G=[(s*w*.40,H(u),-l/2+l*u) for u in t]; m.tube(G,.10,mat,n=4,twist=PI/4)
        for k in range(16): u=(k+.5)/16; yy=H(u)+.13; zz=-l/2+l*u; m.box(-w/2-.3,w/2+.3,yy-.08,yy+.08,zz-.04,zz+.04,mat,skip='xX')
        with m.lod(L0):
            for k in range(22):
                a=-w*.44+w*.88*(k+.5)/22; e=.46*l*math.sqrt(max(0,1-(a/(w*.46))**2)); us=[(.5-e/l),.5,(.5+e/l)]; m.tube([(a,H(u)+.24,-l/2+l*u) for u in us],.022,mat,n=4,cap=False)
        with m.lod(FAR): P=Polygon(circle(0,0,1,14)); P=shapely.affinity.scale(P,w*.44,l*.44,origin=(0,0)); m.floor(P,lambda X,Z:np.array([H(v) for v in np.clip(Z/l+.5,0,1)])+.24,mat,1.4); m.floor(P,lambda X,Z:np.array([H(v) for v in np.clip(Z/l+.5,0,1)])+.20,mat,1.4,down=True)
def ppost(m,x,z,y,yaw,h=4.35,mat='metal_paint~23383A'):
    with m.at(x,y,z,yaw=yaw):
        with m.nosolid(): 
            G=np.array([[(-a,yy,b),(a,yy,b),(a,yy,-b),(-a,yy,-b),(-a,yy,b)] for yy,a,b in((0,.25,.175),(h*.6,.19,.15),(h,.15,.13))]); m.loft(G,mat,flat=True)
            for s in(-1,1): m.tube([(0,h-.5,0),(s*.85,h+.15,.1)],.05,mat,n=6)
            m.box(-.10,.10,2.95,3.15,.2,.42,'plastic_black'); m.panel((-.08,2.97,.08,3.13),'em_soft',.425)
        m.wbox(-.25,.25,0,h,-.18,.18,'metal')
def awning(m,P,y0,y1,mat,fr='metal_paint#white',posts=True,floor=None):
    """sloping cloth over a quadrilateral: P=[(x,z)*4] with the high edge first (P0,P1) and the low edge (P2,P3)"""
    a,b,c,d=[np.array(p,float) for p in P]
    with m.nosolid():
        m.quad((d[0],y0,d[1]),(c[0],y0,c[1]),(b[0],y1,b[1]),(a[0],y1,a[1]),mat,nu=2); m.parts[-1]; n=m.parts[-1]['n'][:,1].mean(); m.quad((a[0],y1-.03,a[1]),(b[0],y1-.03,b[1]),(c[0],y0-.03,c[1]),(d[0],y0-.03,d[1]),mat)
        for q in m.parts[-2:]:
            pass
        qs=[(d,c)]; [m.quad((p[0],y0-.22,p[1]),(q[0],y0-.22,q[1]),(q[0],y0,q[1]),(p[0],y0,p[1]),mat) or m.quad((q[0],y0-.22,q[1]),(p[0],y0-.22,p[1]),(p[0],y0,p[1]),(q[0],y0,q[1]),mat) for p,q in qs]
        if posts and floor is not None:
            for p in(c,d): m.cyl(p[0],p[1],.03,floor,y0,fr,n=6)
def upright(m,k=1,s=1):
    """make the last k parts face up (s=1) or down"""
    for q in m.parts[-k:]:
        if q['n'][:,1].mean()*s<0: q['n']*=-1; q['i']=q['i'][:,[0,2,1]]
def pstair(m,L,R,y0,y1,n,mat,sf='stone',nose='metal_paint~E3B520',soffit=True):
    """stair between two edge lines (left, right when climbing), n risers from y0 (start) to y1 (end)"""
    def par(q):
        q=np.asarray(q,float); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(q,axis=0).T))]); s/=s[-1]; return lambda t:np.array([np.interp(t,s,q[:,0]),np.interp(t,s,q[:,1])])
    a,b,c=np.asarray(L[0],float),np.asarray(R[0],float),(np.asarray(L[-1],float)+R[-1])/2-(np.asarray(L[0],float)+R[0])/2
    if (b[0]-a[0])*c[1]-(b[1]-a[1])*c[0]>0: L,R=R,L                 # treads and the walk surface must face up whichever edge is given first
    l,r=par(L),par(R); h=(y1-y0)/n
    with m.nosolid():
        for k in range(n):
            a,b=k/n,(k+1)/n; y=y0+h*(k+1); A,B_,C_,D_=l(a),r(a),r(b),l(b); m.quad((A[0],y-h,A[1]),(B_[0],y-h,B_[1]),(B_[0],y,B_[1]),(A[0],y,A[1]),mat); m.quad((A[0],y,A[1]),(B_[0],y,B_[1]),(C_[0],y,C_[1]),(D_[0],y,D_[1]),mat)
            if nose: e=.05/max(.05,np.hypot(*(D_-A))); A2,B2=A+(D_-A)*e,B_+(C_-B_)*e; m.quad((A[0],y+.003,A[1]),(B_[0],y+.003,B_[1]),(B2[0],y+.003,B2[1]),(A2[0],y+.003,A2[1]),nose)
    q=np.linspace(0,1,max(2,n//2)+1)
    for a,b in zip(q[:-1],q[1:]):
        ya,yb=y0+(y1-y0)*a+h,y0+(y1-y0)*b+h; A,B_,C_,D_=l(a),r(a),r(b),l(b); m.wtri([(A[0],ya-h*.5,A[1]),(B_[0],ya-h*.5,B_[1]),(C_[0],yb-h*.5,C_[1]),(D_[0],yb-h*.5,D_[1])],[(0,1,2),(0,2,3)],sf)
def side_wall(m,q,yt,yb,mat,toward,sf='stone'):
    with m.solid(sf): relief.strip(m,resamp(q,2.),yb,yt,mat,toward=toward)
def branches(m,path,y0,y1,mat='plaster#F4F2EC',seed=0,step=.42,r=.055,off=.0):
    """white branch-like lattice standing along a plan path (own pattern): wavy strands leaning both ways"""
    p=np.asarray(path,float); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(p,axis=0).T))]); L=s[-1]; at=lambda u:np.array([np.interp(u,s,p[:,0]),np.interp(u,s,p[:,1])]); rs=np.random.RandomState(seed); H=y1-y0
    with m.nosolid():
        for k in range(int(L/step)):
            u0=(k+rs.uniform(.1,.9))*step; lean=rs.choice([-1,1])*rs.uniform(.25,.95); f=rs.uniform(.6,1.3); ph=rs.uniform(0,6.3); top=y1-(rs.uniform(0,.9) if k%3==0 else 0.); a=rs.uniform(.05,.16)
            q=[]; 
            for t in np.linspace(0,1,7): u=min(L,max(0,u0+lean*t+a*math.sin(ph+f*5*t))); x,z=at(u); q.append((x,y0+(top-y0)*t,z))
            m.tube(q,r*rs.uniform(.6,1.15),mat,n=5 if k%2 else 4,cap=False)
        for y in(y0+.05,y1-.06): m.sweep([(-.07,y-.07),(.07,y-.07),(.07,y+.07),(-.07,y+.07),(-.07,y-.07)],p,mat,solid=False)
def walkway(g,p0,p1,y0,y1,name,lanes=2,w=1.0):
    """sloping moving walkway from the top (p0,y0) down to the foot (p1,y1)"""
    m=g.m; d=np.subtract(p1,p0).astype(float); L=np.hypot(*d); yaw=math.atan2(d[0],d[1]); H=y0-y1; e=1.4; W=lanes*w+(lanes+1)*.32; U=[(0,0),(e,0),(L-e,-H),(L,-H)]
    with m.at(p0[0],y0,p0[1],yaw=yaw):
        for k in range(lanes):
            x=-W/2+.32+w/2+k*(w+.32)
            with m.solid('metal'):
                for (a,ya),(b,yb) in zip(U[:-1],U[1:]): m.quad((x-w/2,yb,b),(x+w/2,yb,b),(x+w/2,ya,a),(x-w/2,ya,a),'metal_plate' if abs(ya-yb)<.01 else 'rubber',nv=max(1,int((b-a)/3)))
            p,q=m.pt((x,0,e*.6))[0],m.pt((x,-H,L-e*.6))[0]; a,b=(p,q) if k%2==0 else (q,p); g.B.zones.append(dict(id=f'{name}{k+1}',kind='escalator',a=[round(float(v),2) for v in a],b=[round(float(v),2) for v in b],w=w,speed=.55))
        for k in range(lanes+1):
            x=-W/2+.16+k*(w+.32)
            with m.nosolid():
                for (a,ya),(b,yb) in zip(U[:-1],U[1:]):
                    m.quad((x-.16,yb+.10,b),(x+.16,yb+.10,b),(x+.16,ya+.10,a),(x-.16,ya+.10,a),'steel',nv=2)
                    for s in(-1,1): q=[(x+s*.16,ya-.04,a),(x+s*.16,yb-.04,b),(x+s*.16,yb+.10,b),(x+s*.16,ya+.10,a)]; m.quad(*(q if s<0 else [q[1],q[0],q[3],q[2]]),'steel')
                with m.lod(MID),m.at(yaw=-PI/2): m.panel(Polygon([(a,ya+.10) for a,ya in U]+[(a,ya+.92) for a,ya in U[::-1]]),'glass',-x)
                m.wtri([(x,ya-(0 if k_%2==0 else -.95),a) for a,ya in U for k_ in(0,1)],[t for q in range(3) for t in((2*q,2*q+1,2*q+3),(2*q,2*q+3,2*q+2),(2*q,2*q+3,2*q+1),(2*q,2*q+2,2*q+3))],'glass')
            m.tube([(x,.12,.05),(x,.55,-.16),(x,.93,.05)]+[(x,ya+.95,a) for a,ya in U[1:3]]+[(x,-H+.93,L-.05),(x,-H+.55,L+.16),(x,-H+.12,L-.05)],.038,'rubber',n=6)
            for (a,ya),(b,yb) in zip(U[:-1],U[1:]): v=[(x,ya,a),(x,yb,b),(x,yb+.95,b),(x,ya+.95,a)]; m.wtri(v,[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'glass')
def pylon(m,x,z,y,yaw,h=4.9):
    with m.at(x,y,z,yaw=yaw):
        with m.solid('stone'): m.box(-.42,.42,-.1,.75,-.36,.36,'concrete_worn~55585A',bevel=.03,skip='y')
        with m.nosolid():
            for k in range(9): y0=.75+k*(h-.75)/9; m.box(-.30,.30,y0+.02,y0+(h-.75)/9-.02,-.24,.24,'metal_paint~59676D',skip='yY')
            m.box(-.27,.27,.75,h,-.21,.21,'metal_paint~414C51',skip='y')
            for s in(-1,1): m.tube([(s*.28,3.3,0),(s*.62,3.45,0)],.022,'steel_dark',n=6); m.box(s*.62-.11,s*.62+.11,3.34,3.50,-.08,.08,'plastic_black'); m.floor((s*.62-.09,-.06,s*.62+.09,.06),3.338,'em_soft',down=True)
        m.wbox(-.42,.42,0,h,-.36,.36,'metal')
def frail(m,path,y,kind='glass',h=1.05,**k):
    """rail along plan points at level y (or 3-D points)"""
    q=[(p[0],y,p[1]) if len(p)==2 else p for p in path]
    if kind=='glass': railing(m,q,h=h,every=1.55,rails=(),glass='glass',mat='steel',top=.026,**k)
    elif kind=='green': railing(m,q,h=h,every=1.5,rails=(.16,.33,.5,.67,.84),mat=GST,top=.03,rail=.011,**k)
    elif kind=='black': railing(m,q,h=h,every=1.6,rails=(.15,.3,.45,.6,.75,.9),mat=BAR,top=.026,rail=.010,**k)
    elif kind=='white': railing(m,q,h=h,every=1.4,rails=(.12,.5),bal=.14,mat='metal_paint#white',top=.03,**k)
def lowwall(m,path,y,h,t=.3,mat=CEM,cop=COP,down=.2,sf='stone',ch=.06,over=.03):
    q=[(p[0],y,p[1]) if len(p)==2 else p for p in path]
    with m.solid(sf): m.sweep([(-t/2,-down),(t/2,-down),(t/2,h-ch),(-t/2,h-ch),(-t/2,-down)],q,mat,solid=True,maxseg=4.)
    with m.nosolid(): m.sweep([(-t/2-over,h-ch),(t/2+over,h-ch),(t/2+over,h),(-t/2-over,h),(-t/2-over,h-ch)],q,cop)
