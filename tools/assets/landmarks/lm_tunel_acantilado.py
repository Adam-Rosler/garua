"""Story place: the storm drain of 1973 inside the cliff, taken over by Grupo Farallon.  Own design (nothing like it exists in reality).
Portal at the foot of the cliff -> 50 m of board-marked concrete tunnel -> right bend -> steel gate -> left bend -> unfinished rock tunnel with steel ribs (cell on the left) -> right bend going
down -> chamber 15 x 30 x 9.5 m with the drilled wall (10 x 4 charges), six blue pumps, sump, control board and purge gate.  A pilot gallery leaves the left bend and ends in a dark balcony over the chamber.
Local frame: origin = floor in the middle of the portal, +Z = out of the cliff, everything lies towards -Z."""
from lm import *; from parts import *; from rooms import *; from market import pr,wax,num
import shapely
CB='concrete_board'; CW='concrete_worn'; RK='w:cliff_conglomerate'; SH='w:concrete_weathered'; ST='metal_rust'; GR='w:gravel'; TM='timber#6B5A48'; BLUE='metal_paint#1E5FA8'; RED='metal_paint#B3231C'; YEL='metal_paint#E3A91C'; GRN='metal_paint#5E7466'
W0,WH,AR=4.8,2.6,2.1                                                       # clear width, height of the straight wall, rise of the arch
def horseshoe(w,h,r,n=12,foot=2,x0=0.):
    a=np.linspace(PI,0,n+1); return np.array([(x0-w/2,h*k/foot) for k in range(foot)]+[(x0+w/2*math.cos(t),h+r*math.sin(t)) for t in a]+[(x0+w/2,h*k/foot) for k in range(foot-1,-1,-1)])
def trace(x,y,z,a,segs,step=1.):
    """stations [x,y,z,heading]; heading a: direction (sin a,-cos a), a grows to the right"""
    o=[(x,y,z,a)]
    for s in segs:
        if s[0]=='s':
            L,dy=s[1:3]; n=max(1,round(L/(s[3] if len(s)>3 else step)))
            for k in range(n): x+=math.sin(a)*L/n; z-=math.cos(a)*L/n; y+=dy/n; o.append((x,y,z,a))
        else:
            g=1 if s[0]=='r' else -1; t=math.radians(s[1]); r,dy=s[2:4]; n=max(4,round(t*r/min(step,1.1))); d=t/n
            for k in range(n): q=a+g*d/2; c=2*r*math.sin(d/2); x+=math.sin(q)*c; z-=math.cos(q)*c; y+=dy/n; a+=g*d; o.append((x,y,z,a))
    return np.array(o)
def through(pts,step=1.):
    """stations along a smooth 3-D polyline"""
    p=np.asarray(smooth_path(pts,step),float); d=np.gradient(p,axis=0); return np.column_stack([p,np.arctan2(d[:,0],-d[:,2])])
def off(S,dx,dy): return np.column_stack([S[:,0]+np.cos(S[:,3])*dx,S[:,1]+dy,S[:,2]+np.sin(S[:,3])*dx])
def arcs(S): return np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(S[:,:3],axis=0),axis=1))])
def sect(S,prof,amp=0.,seed=1,sc=1.7,floor=.6):
    """swept section, rock relief along the outward normal of the section (none at the foot)"""
    P=np.asarray(prof,float); d=np.gradient(P,axis=0); n=np.column_stack([-d[:,1],d[:,0]]); n/=np.maximum(np.hypot(*n.T),1e-9)[:,None]; G=np.zeros((len(S),len(P),3)); r=np.column_stack([np.cos(S[:,3]),np.zeros(len(S)),np.sin(S[:,3])])
    G[:]=S[:,None,:3]+r[:,None,:]*P[None,:,0:1]; G[:,:,1]+=P[None,:,1]
    if amp: q=G.reshape(-1,3); k=(noise(q,sc,seed,3)-.38)*amp*1.6; k=k.reshape(len(S),-1)*np.clip(.35+P[None,:,1]/floor,0,1); G+=r[:,None,:]*(n[None,:,0:1]*k[:,:,None]); G[:,:,1]+=n[None,:,1]*k
    return G
def walkshell(m,S,prof,sf,skip=None,floor=None):
    """collision: floor strip, coarse walls and vault"""
    P=np.asarray(prof,float); keep=[0,2,len(P)//2,len(P)-3,len(P)-1]; P=P[keep]; G=sect(S,P); nv,nu=G.shape[:2]; k=np.arange(nv*nu).reshape(nv,nu); A,B,C,D=k[:-1,:-1],k[:-1,1:],k[1:,1:],k[1:,:-1]; ok=np.ones(A.shape,bool)
    if skip is not None: ok&=~skip(S,P)
    a,b,c,d=[q[ok] for q in(A,B,C,D)]; m.wtri(G.reshape(-1,3),np.concatenate([np.stack([a,c,b],1),np.stack([a,d,c],1)]),'stone')
    F=np.stack([G[:,0],G[:,-1]],1).reshape(-1,3); n=np.arange(nv-1)*2; m.wtri(F,np.concatenate([np.stack([n,n+1,n+3],1),np.stack([n,n+3,n+2],1)]),floor or sf)
def strip(m,S,x0,x1,mat,nx=1,amp=0.,seed=3,dy=0.,c=None):
    """floor band between lateral offsets"""
    X=np.linspace(x0,x1,nx+1); G=np.stack([off(S,x,dy) for x in X],1)
    if amp: q=G.reshape(-1,3); G[:,:,1]+=((noise(q,1.3,seed,2)-.5)*amp).reshape(len(S),-1)
    m.loft(G,mat,uv=np.stack([np.tile(X,(len(S),1)),np.tile(-arcs(S)[:,None],(1,nx+1))],2),c=c)
def ribs(m,S,prof,ss,r=.085,mat='metal_paint#5A4438'):
    """steel arches and timber lagging between them"""
    s=arcs(S); P=np.asarray(prof,float)[1:-1]; P=np.concatenate([[[P[0,0],0]],P,[[P[-1,0],0]]]); at=[np.array([np.interp(q,s,S[:,j]) for j in range(4)]) for q in ss]
    for q in at:
        with m.at(q[0],q[1],q[2],yaw=-q[3]),m.nosolid():
            g=np.column_stack([P[:,0]*.965,P[:,1]*.975]); d=np.gradient(g,axis=0); n=np.column_stack([-d[:,1],d[:,0]]); n/=np.hypot(*n.T)[:,None]
            for w,h0,h1 in((r*1.05,-r,-r*.62),(r*.30,-r*.62,r*.62),(r*1.05,r*.62,r)) if r<.1 else ((r,-r,r),):                             # H section: inner flange, web, outer flange
                q=[(h0,-w),(h0,w),(h1,w),(h1,-w),(h0,-w)]; X=np.stack([np.column_stack([g+n*a,np.full(len(g),b)]) for a,b in q],1); m.loft(X,mat,flat=True) if w>r*.5 else m.loft(X,mat,flat=True)
            with m.lod(L0):
                for x in(-1,1): m.box(x*P[0,0]*.965-.16,x*P[0,0]*.965+.16,0,.035,-.14,.14,mat)
    return at
def lagging(m,at,prof,seed=0,dens=.7):
    rs=np.random.RandomState(seed); P=np.asarray(prof,float); n=len(P)
    with m.nosolid(),m.lod(MID):
        for a,b in zip(at[:-1],at[1:]):
            ha=np.array([math.cos(a[3]),0,math.sin(a[3])]); hb=np.array([math.cos(b[3]),0,math.sin(b[3])])
            for j in range(3,n-3):
                if rs.rand()>dens: continue
                p=P[j]*(.99,.985)*rs.uniform(.985,1.0); d=P[min(j+1,n-1)]-P[max(j-1,0)]; d=d/np.hypot(*d); A,B=a[:3]+ha*p[0]+[0,p[1],0],b[:3]+hb*p[0]+[0,p[1],0]; w=.115; ta,tb=ha*d[0]+[0,d[1],0],hb*d[0]+[0,d[1],0]
                m.quad(A-ta*w,B-tb*w,B+tb*w,A+ta*w,TM); m.quad(A+ta*w,B+tb*w,B+tb*w*1.0+[0,.03,0],A+ta*w+[0,.03,0],TM) if rs.rand()<.3 else None
_LP=None
def bulkhead():
    """caged tunnel lamp, back on z=0"""
    global _LP
    if _LP is None:
        _LP=Mesh('bl'); m=_LP
        with m.nosolid():
            m.prism(Polygon(rrect(-.15,-.09,.15,.09,.085,3)),0,.05,'metal_paint#dgrey')
            with m.at(0,0,.045,pitch=PI/2): m.lathe([(.115,0),(.105,.05),(.06,.085),(0,.095)],10,'em_soft',smooth=80)
            with m.lod(L0):
                for x in(-.07,0,.07): m.tube([(x,-.10,.04),(x,-.085,.13),(x,.085,.13),(x,.10,.04)],.006,'steel_dark',n=4)
                m.tube([(-.13,0,.05),(-.12,0,.12),(.12,0,.12),(.13,0,.05)],.006,'steel_dark',n=4)
    return _LP
def pump():
    """electric centrifugal pump on a steel frame, suction towards +X, delivery upwards"""
    m=Mesh('pump')
    with m.nosolid():
        for z in(-.27,.27): m.box(-1.02,.92,.0,.10,z-.045,z+.045,'metal_paint#dgrey',bevel=.008)
        for x in(-.92,-.35,.30,.82): m.box(x-.05,x+.05,.02,.10,-.27,.27,'metal_paint#dgrey')
        with m.at(0,.52,0,roll=PI/2):                                                                     # axis along -X..: local y -> -x
            m.lathe([(.05,.12),(.22,.14),(.245,.17),(.245,.86),(.225,.90)],18,BLUE); m.lathe([(.225,.90),(.255,.91),(.255,1.05),(.20,1.09),(0,1.095)],18,'metal_paint#dgrey')
            with m.lod(L0):
                for k in range(18): a=k/18*2*PI; c,s=math.cos(a),math.sin(a); m.quad((.243*s,.20,.243*c),(.285*s,.20,.285*c),(.285*s,.84,.285*c),(.243*s,.84,.243*c),BLUE); m.quad((.285*s,.20,.285*c),(.243*s,.20,.243*c),(.243*s,.84,.243*c),(.285*s,.84,.285*c),BLUE)
            m.lathe([(.055,-.10),(.055,.14)],10,'steel'); m.lathe([(.14,-.06),(.14,.08)],14,YEL)                      # shaft guard
            m.lathe([(0,-.62),(.17,-.615),(.17,-.56),(.115,-.55),(.13,-.44),(.30,-.36),(.345,-.31),(.355,-.24),(.345,-.17),(.27,-.12),(.10,-.08),(0,-.08)],22,BLUE)
        m.box(-.62,-.34,.74,.92,-.10,.12,BLUE,bevel=.012); m.box(-.95,-.10,.10,.30,-.16,.16,'metal_paint#dgrey',bevel=.01); m.box(.12,.40,.10,.24,-.14,.14,'metal_paint#dgrey')
        m.cyl(.26,-.20,.10,.52,1.28,BLUE,n=14,cap=False); [m.lathe for _ in()]
        with m.at(.26,0,-.20): [m.lathe([(.10,y),(.17,y),(.17,y+.035),(.10,y+.035)],14,BLUE,smooth=20) for y in(1.06,1.10,1.25)]
        with m.at(.26,1.42,-.20):                                                                         # gate valve with red wheel
            m.lathe([(.10,-.17),(.13,-.12),(.13,.08),(.07,.14),(.05,.22),(.018,.23),(.018,.38),(0,.385)],12,'metal_paint#dgrey'); m.tube([(.13*math.cos(t),.33,.13*math.sin(t)) for t in np.linspace(0,2*PI,13)[:-1]],.014,RED,n=6,closed=True); [m.tube([(0,.33,0),(.13*math.cos(t),.33,.13*math.sin(t))],.009,RED,n=4,cap=False) for t in(0,2.09,4.19)]
        with m.at(-.48,.965,.02): m.lathe([(.05,-.03),(.055,.02),(.05,.03)],10,'brass')
        m.wbox(-1.05,.95,0,1.0,-.33,.33,'metal')
    return m
def handwheel(m,r,mat=RED,n=24,sp=5):
    """wheel in the XY plane"""
    with m.nosolid():
        m.tube([(r*math.cos(t),r*math.sin(t),0) for t in np.linspace(0,2*PI,n+1)[:-1]],r*.075,mat,n=8,closed=True); [m.tube([(0,0,.03),(r*.5*math.cos(t),r*.5*math.sin(t),.035),(r*math.cos(t),r*math.sin(t),0)],r*.045,mat,n=6,cap=False) for t in np.linspace(0,2*PI,sp+1)[:-1]]
        with m.at(0,0,-.06,pitch=PI/2): m.lathe([(r*.16,0),(r*.18,.08),(r*.12,.14),(0,.15)],12,mat)
def blob(cx,cz,r,seed,k=.35,n=18):
    a=np.linspace(0,2*PI,n+1)[:-1]; q=noise(np.column_stack([np.cos(a)*1.4+seed*3.1,np.sin(a)*1.4]),1.,seed,2); return Polygon([(cx+r*(1-k+2*k*v)*math.cos(t)*1.25,cz+r*(1-k+2*k*v)*math.sin(t)*.85) for t,v in zip(a,q)])
def leak(p):
    """water marks: dark streaks running down, pale lime at their edges, dark foot"""
    a=noise(np.column_stack([p[:,0]+p[:,2],p[:,1]*.22,p[:,0]-p[:,2]]),.9,4,2); b=noise(p,3.2,9,2); k=1.02-.62*np.clip((a-.56)*5,0,1)-.22*np.clip((.42-a)*3,0,1)*0-.30*b; k*=np.clip(.70+p[:,1]*.45,.70,1.); return np.clip(np.column_stack([k,k*.975,k*.93]),.22,1.1)
def build():
    B=LM('tunel_acantilado',y0=5.2,lift=0.); m,i=B.m,B.i; rs=np.random.RandomState(11); m._solid='stone'; i._solid='stone'; g=lambda x,z:B.gh(np.atleast_1d(np.asarray(x,float)),np.atleast_1d(np.asarray(z,float))); H1=horseshoe(W0,WH,AR,12,2); R1=horseshoe(5.3,2.4,2.4,16,4)
    # ================================================================= portal (exterior model)
    hw=Polygon([(-9.6,-.8),(9.6,-.8),(9.6,2.7),(4.9,6.35),(-4.9,6.35),(-9.6,2.7)]).difference(Polygon(horseshoe(W0,WH,AR,16,1)).union(sbox(-W0/2,-1,W0/2,.1)))
    m.prism(hw,-.55,0,CB,back=CB,grid=.8,c=lambda p:leak(p*np.array([1,.8,1]))*.86); ring=Polygon(horseshoe(W0+1.0,WH,AR+.5,20,1)).difference(Polygon(horseshoe(W0,WH,AR,20,1)).union(sbox(-9,-9,9,0)))
    with m.nosolid():
        m.prism(ring,0,.13,CW,bevel=.015)
        for a,b in(((-9.75,2.7),(-4.95,6.42)),((-4.95,6.42),(4.95,6.42)),((4.95,6.42),(9.75,2.7))):               # coping
            L=math.dist(a,b)
            with m.at(a[0],a[1],-.275,roll=math.atan2(b[1]-a[1],b[0]-a[0])): m.box(0,L,-.02,.16,-.36,.36,CW,bevel=.02)
        with m.lod(MID): text3d(m,'1973','BebasNeue',0,5.32,.62,.045,CW,0,seg=2)
        for x in(-7.6,-5.9,5.9,7.6): 
            with m.at(x,.62,0,pitch=PI/2): m.lathe([(.07,-.02),(.09,-.02),(.09,.16),(.07,.16),(.065,.0)],10,'terracotta'); m.lathe([(0,.02),(.068,.021)],10,'plaster_hole')
        with m.at(-3.9,2.05,.0): art(m,'st_nopasar',0,0,.02,w=1.25)
        with m.at(3.75,2.05,.0): art(m,'st_peligro',0,0,.02,w=1.15)
        with m.at(6.6,1.62,0): art(m,'aviso_derrumbe',0,0,.03,w=.62,box_=.02)
    m.box(-3.05,3.05,5.05,5.35,-6.4,-.5,CW,skip='zZ',bevel=0)                                             # box round the tunnel where it comes out of the slope
    for s in(-1,1): x=s*3.05; m.quad((x,-.5,-.5) if s>0 else (x,-.5,-6.4),(x,-.5,-6.4) if s>0 else (x,-.5,-.5),(x,5.1,-6.4) if s>0 else (x,5.1,-.5),(x,5.1,-.5) if s>0 else (x,5.1,-6.4),CB)
    X=np.linspace(-3.3,3.3,8); Z=np.linspace(-6.6,-.5,9); GX,GZ=np.meshgrid(X,Z); Y=np.maximum(g(GX.ravel(),GZ.ravel()).reshape(GX.shape)+.03,5.36+.10*noise(np.column_stack([GX.ravel(),GZ.ravel()]),1.1,4,2).reshape(GX.shape)); m.loft(np.stack([GX,Y,GZ],2)[::-1],'w:cliff_dirt',solid=False)
    # apron: concrete lane to the road, gravel yard, retaining walls along the cut
    yf=lambda x,z:np.where(np.asarray(z)<4.5,0.,(np.asarray(z)-4.5)/6.0*(g(x,np.full(np.shape(x),10.6))+.03)); lane=sbox(-3.0,-.2,3.0,10.5); yard=sbox(-9.4,-.2,9.4,10.5).difference(lane)
    m.floor(lane,yf,'w:concrete_road',grid=1.5); 
    with m.solid('gravel'): m.floor(yard,lambda x,z:yf(x,z)-.03+.05*(noise(np.column_stack([x,z]),1.7,3,2)-.5),'dust_gravel',grid=1.2,c=(.74,.70,.66))
    for s in(-1,1):
        zz=np.linspace(0,9.8,12); top=np.maximum(g(np.full(12,s*9.6),zz)+.35,yf(np.full(12,s*9.5),zz)+.12); pa=[(s*9.5,z,) for z in zz]
        P=Polygon([(z,-.9) for z in(0,9.8)][::1]+[(z,t) for z,t in zip(zz[::-1],top[::-1])])
        with m.at(s*9.4,0,0,yaw=-PI/2 if s>0 else PI/2):                                                        # local X runs along the wall
            Q=P if s>0 else shapely.affinity.scale(P,-1,1,origin=(0,0)); m.prism(Q,-.4,0,CB,back=CB,grid=2.) if s>0 else m.prism(Q,-.4,0,CB,back=CB,grid=2.)
    B.cut(sbox(-9.6,-.3,9.6,10.4).union(sbox(-3.25,-6.5,3.25,-.2)))
    # yard clutter
    for id,x,z,yw in(('ph:drum_a',-8.6,1.2,.4),('ph:drum_b',-8.0,.8,1.9),('ph:drum_c',-8.5,2.0,2.7),('ph:cement_pile',8.2,1.3,.3),('ph:generator',-7.6,3.4,PI/2),('ph:pipes_industrial',8.4,4.2,PI/2),('ph:floodlight_tripod',-5.6,1.6,.5),('traffic_cone',3.5,6.6,0),('traffic_cone',-3.5,6.8,1),('traffic_cone',3.4,2.2,2),('ph:tire',-8.8,5.4,.2),('ph:crate_wood_long',7.7,2.8,1.4),('ph:jerrycan_green',-6.8,4.0,.8),('barrier_jersey',-7.4,8.8,.12),('barrier_jersey',7.2,8.9,-.1)): B.prop(id,x,float(yf(np.array([x]),np.array([z]))[0]),z,yw)
    with m.nosolid(): 
        with m.at(-4.35,3.55,.0): m.inst(bulkhead(),[T(0,0,.0)]); 
        with m.at(4.35,3.55,.0): m.inst(bulkhead(),[T(0,0,.0)])
    B.light(-4.35,3.5,.35,800,(1,.80,.52),12,'point','night'); B.light(4.35,3.5,.35,800,(1,.80,.52),12,'point','night')
    # steel gates in the mouth
    zg=-1.5
    with i.nosolid():
        i.box(-2.4,-2.1,0,3.62,zg-.09,zg+.09,'metal_paint#3E4A44'); i.box(2.1,2.4,0,3.62,zg-.09,zg+.09,'metal_paint#3E4A44'); i.box(-2.4,2.4,3.5,3.66,zg-.09,zg+.09,'metal_paint#3E4A44')
        for x in np.linspace(-1.95,1.95,14): i.box(x-.016,x+.016,3.66,WH+AR*math.sqrt(max(0,1-(x/2.4)**2))+.02,zg-.016,zg+.016,'metal_paint#3E4A44')
    i.wbox(-2.45,2.45,3.5,4.8,zg-.08,zg+.08,'metal'); [i.wbox(x-.16,x+.16,0,3.6,zg-.1,zg+.1,'metal') for x in(-2.27,2.27)]
    for s,hn in((1,'left'),(-1,'right')):
        q=Mesh('porton_metal_'+('l' if s>0 else 'r')); w,h=2.08,3.44; X_=lambda a:a*s; bx=lambda a,b,*k,**kk:q.box(min(a*s,b*s),max(a*s,b*s),*k,**kk); FR='metal_paint#3E4A44'
        q._solid=None; [bx(a,b,c,d,-.035,.035,FR) for a,b,c,d in((.0,.08,.04,h),(w-.08,w,.04,h),(.08,w-.08,.04,.12),(.08,w-.08,h-.08,h),(.08,w-.08,1.70,1.78))]
        P=sbox(.08,.12,w-.08,h-.08); P=P if s>0 else sbox(-w+.08,.12,-.08,h-.08); q.panel(P,'corrugated#6F7F78',.012); q.panel(P,'corrugated#6F7F78',-.012,back=True)
        with q.lod(MID): q.tube([(X_(.10),.14,.03),(X_(w-.10),1.70,.03)],.022,FR,n=4); q.tube([(X_(.10),1.80,.03),(X_(w-.10),h-.10,.03)],.022,FR,n=4); [bx(-.03,.05,y,y+.16,-.05,.05,'steel_dark') for y in(.4,1.7,3.0)]; bx(w-.22,w-.10,1.30,1.50,.035,.075,'metal_rust')
        with q.at(X_(1.04),2.55,.016): art(q,'st_nopasar' if s>0 else 'st_peligro',0,0,0.,w=1.35)
        B.door('porton_'+('l' if s>0 else 'r'),-s*2.09,.0,zg,0,w,h,q,hinge=hn,open=1.75*(1 if s>0 else -1),locked=True,note='gate of the drain; meant to be rammed open in the finale')
    # ================================================================= main tunnel
    S1=trace(0,0,0,0.,[('s',50,.35,2.5),('r',62,9,.10),('s',16,.15,2.0)],1.1); e=S1[-1]; S2=trace(e[0],e[1],e[2],e[3],[('l',80,6,.05),('s',12,.0,.85),('r',60,8,-1.3),('s',9.2,-1.7,.85)],.85); s1,s2=arcs(S1),arcs(S2); E=S2[-1]; HC=E[3]; YC=E[1]
    seg=lambda S,s,a,b:S[(s>=a-1e-6)&(s<=b+1e-6)]
    kp=np.ones((len(S1)-1,len(H1)-1),bool)
    with i.nosolid():
        G=sect(S1,H1); i.loft(G,CB,flip=True,keep=kp,c=leak)
        strip(i,S1,-1.95,1.95,CW,3,.012); 
        for s in(-1,1): strip(i,S1,min(s*2.4,s*2.1),max(s*2.4,s*2.1),CB,1,dy=.10); [i.loft(np.stack([off(S1,s*x,ya),off(S1,s*x,yb)],1),CB,flip=fl) for x,ya,yb,fl in((2.1,-.12,.10,s>0),)]; strip(i,S1,min(s*2.1,s*1.95),max(s*2.1,s*1.95),'water',1,dy=-.03); strip(i,S1,min(s*2.1,s*1.95),max(s*2.1,s*1.95),CW,1,dy=-.12,c=(.4,.42,.38))
        # construction joints every 5 m, patches of exposed rock, seepage
        for q in np.arange(5,50,5): 
            with i.at(0,.35*q/50,-q),i.lod(L0|L1): i.tube(np.column_stack([H1*(.9985,.9985),np.zeros(len(H1))]),.014,'metal_paint#dgrey',n=4,cap=False)
    walkshell(i,S1,H1,'stone')
    # rock tunnel after the gate
    dq=np.array([24.1,-68.2]); wd=lambda S,P:None; rc=(R1[:-1,1]+R1[1:,1])/2; lat=R1[:-1,0]
    mid=(S2[:-1]+S2[1:])/2; Qp=np.array([24.0,-68.15]); dp=np.hypot(mid[:,0]-Qp[0],mid[:,2]-Qp[1]); cellc=trace(e[0],e[1],e[2],e[3],[('l',80,6,.05),('s',5.6,0.)],.5)[-1]; dc=np.hypot(mid[:,0]-cellc[0],mid[:,2]-cellc[2]); arc2=arcs(S2)
    kg=np.ones((len(S2)-1,len(R1)-1),bool); jr=(lat>2.0)&(rc<2.35)|(R1[1:,0]>2.4)&(rc<2.35); jl=(R1[1:,0]<-2.0)&(rc<2.3); kg[np.ix_(dp<3.9,jr)]=False; kg[np.ix_(dc<.95,jl)]=False
    with i.nosolid():
        G=sect(S2,R1,.34,7); i.loft(G,RK,flip=True,keep=kg); strip(i,S2,-2.95,2.95,'w:gravel',5,.07,5,c=(.80,.74,.68))
    walkshell(i,S2,R1,'stone',skip=lambda S,P:np.stack([(dp<3.6)&False,(dp<3.6)&False,dp<1e-9,dp<3.4],1)|np.stack([dc<1.0,dc<0,dc<0,dc<0],1),floor='gravel')
    rr=[1.0,2.6,9.6,10.9,15.6,17.0,18.4,19.8,21.2,22.6,24.0,25.4,26.8,28.2,29.4]; rr=[q for q in rr if q<s2[-1]-.2]; A=ribs(i,S2,horseshoe(5.0,2.3,2.25,12,2),rr); lagging(i,[a for a in A if 1],horseshoe(5.05,2.3,2.32,14,3),4,.62)
    # ---- gate: concrete bulkhead with a sliding steel leaf
    gs=62.7+2.6 if False else float(s1[-1]-7.0); gq=np.array([np.interp(gs,s1,S1[:,j]) for j in range(4)])
    with i.at(gq[0],gq[1],gq[2],yaw=-gq[3]):
        bk=Polygon(horseshoe(W0+.1,WH+.05,AR,14,1)).difference(sbox(-1.75,-1,1.75,3.2)); i.prism(bk,-.25,.25,CW,back=CW,grid=1.5)
        with i.nosolid():
            for x in(-1.75,1.75): i.box(x-.06,x+.06,0,3.26,-.29,.29,YEL)
            i.box(-1.81,1.81,3.2,3.32,-.29,.29,YEL); i.box(-2.3,2.35,3.36,3.50,.30,.44,'metal_paint#dgrey'); i.box(1.35,1.95,3.50,3.86,.28,.62,'metal_paint#dgrey',bevel=.02); i.cyl(1.0,.45,.11,3.56,3.78,BLUE,n=12)
            for k in range(6): i.box(-1.81 if k%2 else -1.81,-1.69,.2+k*.5,.45+k*.5,.291,.296,'plastic_black',skip='z'); i.box(1.69,1.81,.2+k*.5,.45+k*.5,.291,.296,'plastic_black',skip='z')
            i.quad((1.86,0,.62),(2.395,0,.62),(2.395,3.3,.62),(1.86,3.3,.62),'plaster_hole') if False else None
            with i.at(2.392,1.62,.37,yaw=-PI/2): i.panel((-.12,-1.62,.12,1.68),'plaster_hole',.004)                 # slot in the lining for the leaf
            for s in(-1,1): i.tube([(s*2.0,3.05,.3),(s*2.0,3.18,.34)],.05,'metal_paint#dgrey',n=8); ellipsoid(i,s*2.0,3.27,.34,.075,.09,.075,'em_red',n=10,k=6)
            i.box(-2.18,-1.92,1.15,1.62,.25,.36,'metal_paint#dgrey',bevel=.01); [i.at for _ in()]; ellipsoid(i,-2.05,1.48,.365,.026,.026,.02,'em_green',n=8,k=5); ellipsoid(i,-2.05,1.30,.365,.03,.03,.02,'em_red',n=8,k=5)
            art(i,'st_gf05',0,3.72,.262,w=1.3)
        lf=Mesh('compuerta_metal'); lf._solid=None
        lf.box(-3.56,0,.02,3.22,-.05,.05,'metal_rust#A9A39A' if False else 'metal_paint#6A6F6C'); [lf.box(-3.56+.02+k*.70,-3.56+.12+k*.70,.02,3.22,.05,.10,'metal_paint#6A6F6C') for k in range(6)]; [lf.box(-3.56,0,y,y+.10,.05,.095,'metal_paint#6A6F6C') for y in(.02,1.08,2.14,3.12)]
        with lf.lod(MID): 
            for k in range(9): x=-3.5+k*.40; lf.panel([(x,.24),(x+.2,.24),(x+.42,.72),(x+.22,.72)] if k<8 else [(x,.24),(x+.06,.24),(x+.06,.40)],YEL,.102)
        with lf.at(-1.78,1.98,.104): art(lf,'st_peligro',0,0,0,w=1.5)
        with lf.at(-1.78,1.98,-.052,yaw=PI): art(lf,'st_peligro',0,0,0,w=1.5)
        p=i.pt((1.78,.0,.37))[0]; B.door('compuerta',p[0],p[1],p[2],-gq[3],3.56,3.22,lf,'slide','right',1.,slide=[3.45,0,0],auto='gate',note='steel gate; closes over 4 s in mission m15; free floor on both sides'); gt={k:i.pt(v)[0] for k,v in dict(gate=(0,0,.37),gate_in=(0,0,-2.6),gate_out=(0,0,3.0)).items()}
    # ---- cell on the left of the rock tunnel
    with i.at(cellc[0],cellc[1],cellc[2],yaw=-cellc[3]):
        x1=-2.55; x0=-6.1; i.floor(sbox(x0,-1.9,x1+.02,1.5),.0,CW,grid=1.); cr=sbox(x0,-1.9,x1,1.5); H=2.55
        for a,b,o in(((x1,-1.9),(x0,-1.9),0),((x0,-1.9),(x0,1.5),0),((x0,1.5),(x1,1.5),0)):                 # rock cut faces, inside on the right hand
            with i.face(b,a): L=math.dist(a,b); i.mapped(sbox(0,0,L,H+.2),lambda u,v,s=1:np.column_stack([u,v,-.10*noise(np.column_stack([u*1.3+a[0]*3,v*1.3]),1.,5,3)]),RK,.45,flip=False); 
        for a,b in(((x1,-1.9),(x0,-1.9)),((x0,-1.9),(x0,1.5)),((x0,1.5),(x1,1.5))):
            with i.face(b,a): i.wtri([(0,0,0),(math.dist(a,b),0,0),(math.dist(a,b),H,0),(0,H,0)],[(0,1,2),(0,2,3)],'stone')
        i.floor(cr,H,CW,down=True,grid=1.); W3=x1+.06
        with i.face((W3,1.75),(W3,-2.15)):                                                                # masonry front with the barred door (faces the tunnel)
            pass
        with i.at(W3,0,-.2,yaw=PI/2): 
            fr=sbox(-2.3,0,2.1,2.75).difference(sbox(-.48,-.1,.48,2.05)).difference(sbox(.95,1.45,1.65,1.95)); i.prism(fr,-.22,.0,'w:concrete_block',back='w:concrete_block',grid=1.3)
            with i.nosolid():
                [i.box(x-.012,x+.012,1.45,1.95,-.13,-.106,'metal_rust') for x in np.linspace(1.03,1.57,5)]; [i.box(a,b,c,d,-.24,.02,'metal_rust') for a,b,c,d in((-.54,-.48,0,2.11),(.48,.54,0,2.11),(-.54,.54,2.05,2.11))]; art(i,'st_polvorin',0,2.36,.012,w=1.25)
            lf=Mesh('reja_metal_celda'); lf._solid=None; w=.94; [lf.box(a,b,c,d,-.02,.02,'metal_rust') for a,b,c,d in((0,.05,.03,2.03),(w-.05,w,.03,2.03),(.05,w-.05,.03,.09),(.05,w-.05,1.97,2.03),(.05,w-.05,1.0,1.07))]; [lf.cyl(x,0,.011,.09,1.97,'metal_rust',n=6,cap=False) for x in np.linspace(.13,w-.13,7)]; lf.box(w-.20,w-.05,.94,1.13,-.035,.035,'metal_rust')
            p=i.pt((-.47,0,-.10))[0]; B.door('celda',p[0],p[1],p[2],PI/2-cellc[3],w,2.05,lf,open=1.7,locked=True)
        with i.nosolid():
            pr(B,i,'bucket_metal' if False else 'ph:bucket_wood',-5.7,0,1.05,.3); pr(B,i,'ph:stool_wood',-3.5,0,1.05,.6); pr(B,i,'cardboard_box',-5.6,0,.55,.4)
            with fab(i,'5C6B58'): i.box(-5.95,-5.05,.02,.17,-1.75,.15,'fabric',bevel=.03)
            with fab(i,'7A2F2A'): i.quad((-5.95,.18,-.55),(-5.02,.18,-.35),(-5.0,.19,-1.70),(-5.95,.19,-1.70),'fabric'); 
            i.inst(bulkhead(),[T(-4.3,2.50,-.2,pitch=PI/2)])
        q=i.pt((-4.3,2.3,-.2))[0]; B.light(*q,260,(1,.72,.42),4.5,'point','always'); cp=i.pt((-4.2,0,-.3))[0]; cq=i.pt((-1.2,0,-.2))[0]; B.zones.append(dict(id='cell',kind='room',poly=[[round(float(v),2) for v in i.pt(q)[0][[0,2]]] for q in((x0,0,-1.9),(x1,0,-1.9),(x1,0,1.5),(x0,0,1.5))],y=round(float(cellc[1]),2),h=2.6))
    # ================================================================= chamber: frame at its entrance, x to the right, -z inwards
    CX,CL=7.5,30.; PC=horseshoe(2*CX,6.2,3.3,22,8)
    with i.at(E[0],YC,E[2],yaw=-HC):
        SC=np.column_stack([np.zeros(44),np.zeros(44),-np.linspace(-.5,CL+.5,44),np.zeros(44)]); GC=sect(SC,PC,.62,13,2.6,1.2); uu=-(SC[:-1,2]+SC[1:,2])/2; yc=(PC[:-1,1]+PC[1:,1])/2; xl=(PC[:-1,0]+PC[1:,0])/2; kc=np.ones((43,len(PC)-1),bool); kc[np.ix_((uu>7.5)&(uu<10.7),(xl>7)&(yc>3.9)&(yc<6.25))]=False; kc[np.ix_((uu>2.0)&(uu<4.6),(xl>7)&(yc<3.2))]=False
        with i.nosolid():
            i.loft(GC,RK,flip=True,keep=kc,c=lambda p:np.clip(.62+.5*noise(p,3.,2,3),0,1)[:,None]*np.array([[1,.95,.88]]))
            i.floor(sbox(-CX-.5,-CL-.5,CX+.5,.5),lambda x,z:.05*(noise(np.column_stack([x,z]),2.2,8,2)-.5),'w:concrete_broken' if False else CW,grid=1.5,c=(.62,.58,.52))
            ends=Polygon([tuple(q) for q in horseshoe(2*CX+2.2,6.4,4.4,22,1)]).union(sbox(-CX-1.1,-.6,CX+1.1,.1)); hole=Polygon(horseshoe(5.1,2.4,2.3,14,1)).union(sbox(-2.55,-1,2.55,.1))
            f=lambda sd:(lambda u,v:np.column_stack([u,v,sd*.42*(noise(np.column_stack([u,v,np.full(np.shape(u),sd*9.)]),2.1,6,3)-.35)]))
            i.mapped(ends.difference(hole),f(1),RK,.8,flip=True,c=(.74,.70,.64))                             # wall round the entrance, seen from inside
            with i.at(0,0,-CL): i.mapped(ends,f(-1),RK,.8,c=(.74,.70,.64))
        walk=SC[[0,10,14,-1]]
        for a,b,c,d in((-CX,0,-CX,-CL),(CX,-CL,CX,-10.7),(CX,-7.5,CX,-4.6),(CX,-2.0,CX,0)): i.wtri([(a,0,b),(c,0,d),(c,9,d),(a,9,b)],[(0,1,2),(0,2,3)],'stone')
        for a,b in((-CX,-2.6),(2.6,CX)): i.wtri([(b,0,0),(a,0,0),(a,9,0),(b,9,0)],[(0,1,2),(0,2,3)],'stone')
        i.wtri([(CX,6.3,-7.5),(CX,6.3,-10.7),(CX,9,-10.7),(CX,9,-7.5),(CX,0,-7.5),(CX,0,-10.7),(CX,4,-10.7),(CX,4,-7.5),(CX,3.2,-2),(CX,3.2,-4.6),(CX,9,-4.6),(CX,9,-2)],[(1,0,3),(1,3,2),(5,4,7),(5,7,6),(9,8,11),(9,11,10)],'stone'); i.wtri([(-2.6,3.6,0),(2.6,3.6,0),(2.6,9,0),(-2.6,9,0)],[(0,2,1),(0,3,2)],'stone')
        i.wtri([(-CX,0,-CL),(CX,0,-CL),(CX,9,-CL),(-CX,9,-CL)],[(0,1,2),(0,2,3)],'stone'); i.wtri([(-CX,0,0),(CX,0,0),(CX,0,-CL),(-CX,0,-CL)],[(0,1,2),(0,2,3)],'stone'); i.wtri([(-CX,9.,0),(CX,9.,0),(CX,9.,-CL),(-CX,9.,-CL)],[(0,2,1),(0,3,2)],'stone')
        ribs(i,SC,horseshoe(2*CX-.25,6.1,3.15,18,2),[1.2+k*3.9 for k in range(8)],.095)
        # ---- drilled wall
        with i.at(-CX+.16,0,0,yaw=PI/2):                                                                  # x of this frame runs towards -z .. i.e. x = u
            us=np.linspace(0,1,40); top=3.55+.35*noise(np.column_stack([us*9,us*0]),1.,3,2); wl=Polygon([(3.2,-.1),(27.6,-.1)]+[(27.6-24.4*u,t) for u,t in zip(us,top[::-1])])
            i.prism(wl,-.35,0,SH,c=(.80,.77,.72),grid=1.6); U0=4.6; 
            ch=Mesh('carga')
            with ch.nosolid():
                ch.panel(Polygon(circle(0,0,.075,12)),'plaster_hole',.003); ch.prism(Polygon(circle(0,0,.105,14)).difference(Polygon(circle(0,0,.075,14))),0,.012,'metal_rust')
                with ch.at(0,0,-.05,pitch=PI/2-.10): ch.lathe([(.052,0),(.052,.27),(.046,.285)],12,YEL); ch.lathe([(.046,.285),(.046,.33),(.02,.345),(0,.345)],12,'plastic_black'); ch.lathe([(.0535,.08),(.0535,.11)],12,'plastic_black'); ch.lathe([(.0535,.19),(.0535,.205)],12,'plastic_black')
            for k in range(10):
                u=U0+k*2.32; pt=[]
                for sx in(-.38,.38):
                    for y in(1.0,1.85): x=u+sx+rs.uniform(-.04,.04); yy=y+rs.uniform(-.05,.05); i.inst(ch,[T(x,yy,0)]); pt.append((x,yy))
                with i.nosolid():
                    i.box(u-.13,u+.13,2.42,2.78,0,.13,'metal_paint#dgrey',bevel=.012); ellipsoid(i,u-.05,2.68,.135,.02,.02,.014,'em_red',n=8,k=5); ellipsoid(i,u+.05,2.68,.135,.02,.02,.014,'em_aji',n=8,k=5)
                    with i.lod(MID):
                        for j,(x,y) in enumerate(pt):
                            for q,mt in((0,'wax'),(1,'wax')):
                                with wax(i,'B5231C' if q==0 else '22242A'): d=.012*(1 if q else -1); i.tube([(x+d,y-.035,.285),(x+d+.05*(1 if x<u else -1),y-.16,.24),(x+.16*(1 if x<u else -1),y-.05,.07),(u+(-.06+.04*j)+d,2.15,.045),(u+(-.06+.04*j)+d,2.43,.06)],.0065,'wax',n=4,cap=False)
                    with wax(i,'D9412B'): num(i,str(k+1),u+.0,2.98,.26,'wax',.004)
            with i.nosolid(): i.tube([(U0-.9,2.60,.05)]+[(U0+k*2.32+dx,2.60-(.0 if abs(dx)<.5 else .16),.05) for k in range(10) for dx in(-.13,.13,1.16) if not(k==9 and dx>1)]+[(27.2,2.60,.05),(27.3,1.2,.05)],.018,'plastic_black',n=6)
            wp=[i.pt((U0+k*2.32,0,1.55))[0] for k in range(10)]; wy=yaw_=math.atan2(-i.M[0,2],-i.M[2,2])
        # ---- pumps, sump, pipes
        PU=pump(); us=[12.4,15.0,17.6,20.2,22.8,25.4]; i.inst(PU,[T(3.9,.16,-u) for u in us])
        for k,u in enumerate(us):
            i.box(2.75,4.95,0,.16,-u-.45,-u+.45,CW,bevel=.02)
            with i.nosolid():
                i.tube([(4.53,.68,-u),(5.35,.68,-u),(5.75,.55,-u),(6.05,.30,-u)],.105,BLUE,n=12); i.tube([(4.16,1.95,-u-.20),(4.16,2.62,-u-.20)],.10,BLUE,n=12)
                with i.at(3.28,1.28,-u+.02): num(i,str(k+1),.0,-.09,.18,'paper',.13)
                with i.lod(L0|L1): i.tube([(3.3,1.0,-u+.1),(3.2,1.5,-u+.3),(3.0,2.6,-u+.3),(3.0,4.4,-u+.2)],.016,'plastic_black',n=5)
        with i.nosolid():
            i.tube([(4.16,2.74,-11.2),(4.16,2.74,-26.8)],.17,BLUE,n=14); [i.box(4.04,4.28,2.40,2.57,-u-.05,-u+.05,'metal_paint#dgrey') for u in(13.7,18.9,24.1)]; [i.box(4.10,4.22,0,2.42,-u-.06,-u+.06,'metal_paint#dgrey') for u in(13.7,18.9,24.1)]
            for u in(13.7,18.9,24.1): i.tube([(4.16,2.74,-u),(4.16,5.2,-u),(3.3,7.2,-u),(1.2,8.7,-u),(1.0,9.6,-u)],.12,BLUE,n=12); i.at; [i.tube([(4.16+a,y,-u),(4.16+b,y,-u)],.0,BLUE) for a,b,y in()]
            i.tube([(4.16,2.74,-26.8),(4.16,2.74,-28.0),(3.2,2.0,-28.9),(3.0,1.2,-29.6)],.17,BLUE,n=14); [i.at(0,0,0) for _ in()]
        sm=sbox(5.75,-27.4,7.45,-11.0); i.prism if False else None; i.extrude(sm.difference(sbox(5.95,-27.2,7.6,-11.2)),0,.55,CW,bevel=.02); i.floor(sbox(5.95,-27.2,7.55,-11.2),.05,'plaster_hole',solid=False); i.floor(sbox(5.95,-27.2,7.55,-11.2),.38,'water',grid=2.,solid=False); i.wtri([(5.75,.5,-11),(7.5,.5,-11),(7.5,.5,-27.4),(5.75,.5,-27.4)],[(0,1,2),(0,2,3)],'water')
        # ---- control board on a grating platform at the far end
        with i.at(-2.6,0,-27.6):
            i.box(-2.4,2.4,0,.20,-1.6,1.9,'metal_plate',top='metal_plate'); i.box(-1.0,1.0,0,.10,1.9,2.25,'metal_plate')
            i.box(-1.7,1.7,.20,.98,-1.0,-.40,GRN,bevel=.012); i.quad((-1.7,.98,-.40),(1.7,.98,-.40),(1.7,1.20,-1.0),(-1.7,1.20,-1.0),GRN); [i.quad((s*1.7,.98,-.40),(s*1.7,.98,-1.0),(s*1.7,1.20,-1.0),(s*1.7,1.20,-1.0),GRN) for s in(1,)]; i.box(-1.7,1.7,1.20,2.25,-1.25,-1.0,GRN,bevel=.012,solid=True)
            with i.nosolid():
                for k in range(6):                                                                       # a gauge, lamp and switch per pump
                    x=-1.42+k*.36; i.at
                    with i.at(x,1.98,-1.0,pitch=PI/2): i.lathe([(.105,0),(.105,.03),(.095,.035)],16,'plastic_black'); i.lathe([(.0,.031),(.093,.032)][::1],16,'paper')
                    with i.at(x,1.98,-.967): i.panel([(-.006,-.01),(.006,-.01),(.05,.055),(.044,.062)],'plastic_black',.002)
                    ellipsoid(i,x,1.72,-.99,.03,.03,.022,'em_green' if k!=4 else 'em_aji',n=10,k=5)
                    with i.at(x,1.09,-.70,pitch=-.35-0.0): i.box(-.06,.06,0,.03,-.08,.08,'plastic_black'); i.box(-.012,.012,.03,.10,-.012,.012,'steel')
                i.box(.86,1.60,1.48,2.10,-1.0,-.96,'plastic_black',bevel=.01); num(i,'98%',1.23,1.68,.27,'em_aji',-.957); 
                with i.at(1.25,1.10,-.70,pitch=-.35): i.box(-.13,.13,0,.05,-.13,.13,YEL,bevel=.01); i.lathe([(.035,.05),(.035,.09),(.075,.10),(.07,.13),(0,.14)],16,RED); [i.box(-.13+.05*k,-.105+.05*k,.0505,.052,-.13,.13,'plastic_black',skip='y') for k in(0,5)]
                i.box(-1.62,-1.02,1.42,1.60,-1.0,-.985,'paper'); art(i,'st_gf07',-1.32,1.51,-.98,w=.55); i.box(-1.70,1.70,2.25,2.31,-1.32,-.70,'metal_paint#dgrey'); i.box(-1.2,1.2,2.225,2.25,-.95,-.85,'em_cool')
                for x in(-2.3,-1.15,1.15,2.3): i.cyl(x,1.82,.022,.2,1.25,YEL,n=8)
                for x0,x1 in((-2.3,-1.15),(1.15,2.3)): i.tube([(x0,1.25,1.82),(x1,1.25,1.82)],.022,YEL,n=8); i.tube([(x0,.75,1.82),(x1,.75,1.82)],.016,YEL,n=6)
                for x in(-2.3,2.3): i.tube([(x,1.25,1.82),(x,1.25,-1.5)],.022,YEL,n=8); i.tube([(x,.75,1.82),(x,.75,-1.5)],.016,YEL,n=6)
            [i.wbox(a,b,.2,1.3,1.79,1.85,'metal') for a,b in((-2.3,-1.15),(1.15,2.3))]; bp=i.pt((.9,.2,.35))[0]
            pr(B,i,'office_chair',-.6,.2,.45,PI+.5); q=i.pt((0,2.0,-.4))[0]; B.light(*q,700,(.86,.94,1),5,'point','always')
        # ---- purge gate with the red wheel
        with i.at(3.1,0,-CL+.55):
            i.box(-1.15,1.15,0,.35,-.6,.25,CW,bevel=.02)
            with i.nosolid():
                for x in(-.95,.95): i.box(x-.11,x+.11,0,3.3,-.12,.12,'metal_rust')
                i.box(-1.06,1.06,3.3,3.55,-.16,.16,'metal_rust'); i.box(-.84,.84,.35,2.0,-.06,.02,RED,bevel=.01); [i.box(-.84,.84,y,y+.09,.02,.09,RED) for y in(.45,.95,1.45,1.88)]; [i.box(x-.045,x+.045,.35,2.0,.02,.08,RED) for x in(-.5,0,.5)]; i.cyl(0,0,.038,2.0,3.75,'steel',n=10); i.box(-.22,.22,3.55,3.85,-.2,.2,'metal_paint#dgrey',bevel=.02)
                art(i,'st_galeria',0,2.62,.02,w=1.15) if False else None
                with i.at(0,2.62,-.02): num(i,'PURGA',0,-.13,.30,'paper',.15); i.box(-.62,.62,-.24,.28,.10,.145,RED)
            i.cyl(0,1.05,.10,0,.95,'metal_paint#dgrey',n=12); 
            with i.at(0,1.18,1.05): i.box(-.16,.16,-.24,.16,-.20,.10,'metal_paint#dgrey',bevel=.02,solid=False); i.at
            with i.at(0,1.18,1.27): handwheel(i,.50)
            with i.nosolid(): i.tube([(0,1.18,.95),(0,1.18,.30),(0,2.2,.15)],.03,'steel',n=8)
            pp=i.pt((0,0,2.15))[0]; q=i.pt((0,3.2,1.4))[0]; B.light(*q,900,(1,.42,.30),6,'point','always')
            with i.nosolid(): i.inst(bulkhead(),[T(1.35,2.4,-.35)]); 
        # ---- shaft recess on the right near the entrance
        with i.at(CX,0,-3.3,yaw=-PI/2):                                                                   # x along the wall, -z into the rock
            cx,cz=0.,-1.45
            with i.nosolid():
                sw=Polygon([(-1.35,0),(1.35,0),(1.35,3.0),(-1.35,3.0)]); i.prism(sbox(-1.75,0,1.75,3.45).difference(sw),-.3,.32,CW,back=None)
                for a,b in(((-1.3,-2.8),(-1.3,0)),((1.3,-2.8),(-1.3,-2.8)),((1.3,0),(1.3,-2.8))): 
                    with i.face(b,a): i.panel((0,0,math.dist(a,b),3.05),CB,0,grid=1.)
                i.floor(sbox(-1.3,-2.8,1.3,.1),.02,CW); i.floor(sbox(-1.3,-2.8,1.3,0).difference(Polygon(circle(cx,cz,1.15,20))),3.0,CB,down=True)
            [i.wtri([(b[0],0,b[1]),(a[0],0,a[1]),(a[0],9,a[1]),(b[0],9,b[1])],[(0,1,2),(0,2,3)],'stone') for a,b in(((-1.3,-2.8),(-1.3,0)),((1.3,-2.8),(-1.3,-2.8)),((1.3,0),(1.3,-2.8)))]; i.wtri([(-1.3,0,0),(1.3,0,0),(1.3,0,-2.8),(-1.3,0,-2.8)],[(0,1,2),(0,2,3)],'stone')
            with i.at(cx,0,cz),i.nosolid():
                TOP=21.; i.lathe([(1.15,TOP),(1.15,2.98)],20,SH,c=(.7,.68,.64)); i.lathe([(0,TOP),(1.16,TOP-.001)][::-1],20,'em_day') if False else i.floor(Polygon(circle(0,0,1.16,20)),TOP,'em_day',down=True)
                for x in np.linspace(-.9,.9,7): L=math.sqrt(1.15**2-x*x); i.box(x-.02,x+.02,TOP-.35,TOP-.29,-L,L,'metal_rust')
                for s in(-1,1): i.tube([(s*.20,0.,-.98),(s*.20,TOP-.5,-.98)],.02,'metal_rust',n=6)
                [i.tube([(-.20,y,-.98),(.20,y,-.98)],.012,'metal_rust',n=4,cap=False) for y in np.arange(.3,TOP-.6,.30)]
                with i.lod(L0|L1): 
                    for y in np.arange(2.5,TOP-.8,1.5): i.tube([(.36*math.sin(t),y,-.98+.62*(1-math.cos(t))/1.0*.62) for t in np.linspace(-2.2,2.2,9)] if False else [(.20,y,-.98),(.38,y,-.70),(.30,y,-.32),(0,y,-.22),(-.30,y,-.32),(-.38,y,-.70),(-.20,y,-.98)],.012,'metal_rust',n=4,cap=False)
            i.wbox(-.24,.24,0,9,-2.5,-2.38,'metal'); q=i.pt((cx,8.,cz))[0]; B.light(*q,2600,(.80,.90,1),16,'spot','always',dir=[0,-1,0],cone=26,note='daylight from the ventilation shaft: scale with the daylight, moonlight at night'); shp=i.pt((0,0,-.4))[0]
            with i.nosolid(): 
                with i.at(0,3.72,.32): art(i,'st_salida',0,0,.012,w=1.25)
        # ---- yard of the chamber
        for id,x,u,yw in(('ph:crate_wood_long',-5.6,2.4,.1),('ph:crate_wood_long',-5.5,3.2,.2),('ph:crate_equipment',-4.3,1.6,1.2),('ph:crate_equipment_open',-4.4,2.9,.3),('ph:drum_a',-6.6,1.2,.2),('ph:drum_b',-6.7,1.95,1.),('ph:floodlight_tripod',-1.6,7.5,-PI/2+.3),('ph:floodlight_tripod',-1.7,17.6,-PI/2),('ph:floodlight_tripod',-1.8,24.2,-PI/2-.25),('ph:generator',1.7,11.0,0),('ph:jerrycan_green',1.0,10.1,.5),('ph:jerrycan_metal',.7,10.3,2.),('ph:toolbox',-2.9,10.4,.4),('ph:ladder_step_a',-5.5,12.9,1.4),('tool_cart',-4.8,21.6,1.8),('ph:cement_bag',6.4,1.0,.3),('ph:cement_bag',6.6,8.6,1.3),('ph:hose_reel',6.6,9.6,-PI/2),('fire_extinguisher',-7.0,2.7,PI/2),('ph:radio_military',1.35,4.3,.4),('ph:wrench_pipe',1.8,13.6,.7)): 
            if id=='ph:radio_military': continue
            pr(B,i,id,x,0 if id!='ph:cement_bag' else 0,-u,yw)
        with i.at(1.9,0,-4.4,yaw=.0):                                                                    # planning table with the drawings
            table(i,0,0,2.2,1.0,.82,top='wood_old',leg='timber'); i.wbox(-1.1,1.1,0,.84,-.5,.5,'wood')
            with i.nosolid():
                with i.at(-.10,.825,.0,pitch=-PI/2): art(i,'plano_malecon',0,0,.004,w=1.35)
                with i.at(.86,.826,.18,pitch=-PI/2,yaw=.2): art(i,'informe',0,0,.006)
            pr(B,i,'table_lamp',.95,.83,-.32,.3); pr(B,i,'ph:radio_military',-.92,.83,-.25,.4); pr(B,i,'ph:stool_metal',-.4,0,.95,.2); pr(B,i,'ph:stool_metal',.7,0,-.95,.9); q=i.pt((.95,1.25,-.32))[0]; B.light(*q,380,(1,.80,.55),4,'point','always')
        with i.at(-5.1,0,-.55,yaw=PI):                                                                        # cork board on the entrance wall
            with i.nosolid(): i.box(-1.5,1.5,.95,2.25,-.06,0,'wood_dark'); i.panel((-1.43,1.02,1.43,2.18),'w:cardboard',.004); art(i,'corte_acantilado',-.62,1.62,.012,w=1.45); [art(i,n,x,y,.014,w=w) for n,x,y,w in(('foto_0',.45,1.90,.36),('foto_2',.95,1.86,.36),('foto_4',.42,1.38,.24),('informe',.86,1.36,.21),('foto_3',1.20,1.36,.34))]; [i.box(x,x+.05,0,.95,-.06,-.01,'wood_dark') for x in(-1.4,1.35)]
        for (a,b),k in zip(((-4.6,7.2),(-3.0,14.6),(1.2,18.4),(4.9,8.6),(-5.0,25.6),(.6,26.0)),range(6)):
            with i.nosolid(): i.floor(blob(a,-b,1.2+.35*(k%3),k),.035,'water',solid=False)
        # hanging lamps in the vault, floodlights on the drilled wall
        LX=[(0,4.),(0,11.5),(0,19.),(0,26.)]
        with i.nosolid():
            for x,u in LX: i.tube([(x,9.5,-u),(x,6.6,-u)],.008,'plastic_black',n=4); 
            for x,u in LX:
                with i.at(x,6.25,-u): i.lathe([(.05,.36),(.07,.30),(.30,.06),(.31,.0)],14,'metal_paint#dgrey',smooth=30); i.lathe([(.30,.0),(.29,.05),(.05,.28)],14,'plastic_white'); ellipsoid(i,0,.08,0,.09,.12,.09,'em_warm',n=10,k=6)
        for x,u in LX: q=i.pt((x,6.15,-u))[0]; B.light(*q,4600,(1,.82,.56),15,'spot','always',dir=[0,-1,0],cone=150)
        for u,a in((7.5,.3),(17.6,0),(24.2,-.25)): q=i.pt((-1.7,1.75,-u))[0]; d=i.M[:3,:3]@np.array([-1,.05,-a]); B.light(*q,4200,(1,.93,.80),12,'spot','always',dir=[round(float(v),3) for v in d/np.linalg.norm(d)],cone=95)
        cz={k:i.pt(v)[0] for k,v in dict(chamber=(0,0,-14.5),pumps=(1.6,0,-18.9),purge=(3.1,0,-CL+2.75),entry=(0,0,-1.2),table=(1.9,0,-3.0)).items()}; inn=math.atan2(-i.M[0,2],-i.M[2,2]); rgt=math.atan2(i.M[0,0],i.M[2,0])
        B.zones.append(dict(id='chamber',kind='room',poly=[[round(float(v),2) for v in i.pt(q)[0][[0,2]]] for q in((-CX,0,0),(CX,0,0),(CX,0,-CL),(-CX,0,-CL))],y=round(float(YC),2),h=9.5))
        # ---- balcony
        with i.at(CX,4.0,-9.1,yaw=-PI/2):                                                                # x along the wall, -z into the rock, opening towards the chamber (+z)
            bw=1.62; bd=3.0
            i.floor(sbox(-bw,-bd,bw,.12),0,CW,grid=1.2); i.floor(sbox(-bw,-bd,bw,.1),2.35,CB,down=True,solid=False)
            with i.nosolid():
                i.prism(sbox(-bw-.45,-.45,bw+.45,2.85).difference(sbox(-bw,0,bw,2.35)),-.25,.30,CW,back=None); i.box(-bw,bw,0,.95,-.05,.14,CW,solid=False); i.tube([(-bw,1.12,.05),(bw,1.12,.05)],.024,'metal_rust',n=8); [i.cyl(x,.05,.018,.95,1.12,'metal_rust',n=6,cap=False) for x in(-1.4,-.5,.5,1.4)]
                for s in(-1,1): 
                    with i.face((s*bw,-bd) if s<0 else (s*bw,0),(s*bw,0) if s<0 else (s*bw,-bd)): i.panel((0,0,bd,2.35),CB,0,grid=1.,back=False)
                i.box(-1.55,-.95,0,.30,-1.0,-.55,'wood_old'); 
            [i.wtri([(s*bw,0,-bd),(s*bw,0,0),(s*bw,2.4,0),(s*bw,2.4,-bd)],[(0,1,2),(0,2,3)] if s<0 else [(0,2,1),(0,3,2)],'stone') for s in(-1,1)]; i.wbox(-bw,bw,0,1.1,-.05,.14,'stone')
            wt=i.pt((-.3,0,-.42))[0]; wyaw=math.atan2(i.M[0,2],i.M[2,2]); bq=i.pt((0,0,-bd))[0]; bb=i.pt((0,0,-bd-2.4))[0]
            B.zones.append(dict(id='watch',kind='room',poly=[[round(float(v),2) for v in i.pt(q)[0][[0,2]]] for q in((-bw,0,-bd),(bw,0,-bd),(bw,0,.1),(-bw,0,.1))],y=round(float(YC+4),2),h=2.4))
    # ================================================================= pilot gallery: left bend -> balcony
    PG=horseshoe(1.7,1.75,.55,8,3); y2=float(np.interp(3.2,arc2,S2[:,1])); SP=through([(22.6,y2+.02,-67.55),(25.6,y2+.08,-68.8),(29.5,y2+.18,-70.9),(33.6,y2+.4,-74.6),(37.2,y2+.6,-80.4),(39.6,y2+.9,-87.),(41.0,YC+3.9,-92.8),(bb[0],YC+4.0,bb[2]),(bq[0],YC+4.0,bq[2])],.7)
    with i.nosolid():
        i.loft(sect(SP,PG,.16,21,1.1,.5),RK,flip=True); strip(i,SP,-.95,.95,'w:gravel',2,.03,9,c=(.55,.51,.47)); sp=arcs(SP); at_=[np.array([np.interp(q,sp,SP[:,j]) for j in range(4)]) for q in np.arange(1.35,sp[-1]-.4,1.9)]
        for q in at_:                                                                                     # timber sets
            with i.at(q[0],q[1],q[2],yaw=-q[3]):
                for s in(-1,1): i.box(s*.74-.06,s*.74+.06,0,2.02,-.07,.07,TM,skip='y')
                i.box(-.90,.90,2.0,2.14,-.08,.08,TM)
        with i.lod(MID):
            for a,b in zip(at_[:-1],at_[1:]):
                ra,rb=[np.array([math.cos(q[3]),0,math.sin(q[3])]) for q in(a,b)]
                for x in(-.62,-.2,.22,.6): i.quad(a[:3]+ra*(x-.17)+[0,2.145,0],b[:3]+rb*(x-.17)+[0,2.145,0],b[:3]+rb*(x+.17)+[0,2.145,0],a[:3]+ra*(x+.17)+[0,2.145,0],TM)
    walkshell(i,SP,PG,'gravel')
    q=at_[0]                                                                                              # timber portal where the pilot gallery leaves the tunnel
    with i.at(*(np.array([22.95,y2,-67.72])),yaw=-SP[2,3]),i.nosolid():
        for s in(-1,1): i.box(s*1.02-.14,s*1.02+.14,0,2.35,-.16,.16,TM)
        i.box(-1.35,1.35,2.35,2.62,-.18,.18,TM); 
        with i.at(0,2.0,.17): i.box(-.70,.70,.02,.30,0,.03,'wood_old'); art(i,'st_gf07',0,.16,.035,w=1.0)
        i.prism(sbox(-1.9,0,1.9,3.3).difference(sbox(-1.02,-.1,1.02,2.40)),-.35,-.12,SH,back=None,c=(.6,.57,.52))
    for id,s_,dx,yw in(('ph:crate_plastic_a',4.2,.45,.3),('ph:rock_e',9.5,-.55,1.),('ph:rock_f',19.,.5,2.)):
        a=np.array([np.interp(s_,sp,SP[:,j]) for j in range(4)]); B.prop(id,a[0]+math.cos(a[3])*dx,a[1],a[2]+math.sin(a[3])*dx,yw)
    # ================================================================= services: hoses, cable, lamps, stencils
    ALL_=np.concatenate([S1,S2[1:]]); sA=arcs(ALL_); lam=[]
    with i.nosolid():
        sel=ALL_[sA>.4]
        for dx,h,r in((2.17,.42,.085),(2.17,.66,.085)): i.tube(np.column_stack([off(sel,dx,h)]),r,BLUE,n=8,cap=True)
        i.tube(off(ALL_[(sA>1.8)],-2.30,2.72),.022,'plastic_black',n=5); i.tube(off(ALL_[(sA>1.8)],-2.30,2.82),.016,'plastic_black',n=5)
        for q in np.arange(3.,sA[-1]-1,3.6):
            a=np.array([np.interp(q,sA,ALL_[:,j]) for j in range(4)])
            with i.at(a[0],a[1],a[2],yaw=-a[3]),i.lod(L0|L1): i.box(2.05,2.4,.30,.335,-.03,.03,'metal_rust'); i.box(2.05,2.4,.545,.575,-.03,.03,'metal_rust'); i.box(-2.4,-2.24,2.66,2.88,-.02,.02,'metal_rust')
        for q in [6.5,15.5,24.5,33.5,42.5,51.,58.5,66.,s1[-1]+7.4,s1[-1]+16.,s1[-1]+24.5]:
            a=np.array([np.interp(q,sA,ALL_[:,j]) for j in range(4)]); dead=q in(24.5,51.)
            with i.at(a[0],a[1],a[2],yaw=-a[3]): 
                i.inst(bulkhead(),[T(-2.385,2.42,0,yaw=PI/2)]); p=i.pt((-1.95,2.4,0))[0]; lam.append(p)
            if not dead: B.light(*p,900,(1,.76,.46),10,'point','always')
        for q,n,w in((4.4,'st_galeria',1.5),(18.,'st_nopasar',1.4),(37.,'st_peligro',1.3),(61.5,'st_gf05',1.3),(47.,'st_salida',1.2)):
            a=np.array([np.interp(q,s1,S1[:,j]) for j in range(4)])
            with i.at(a[0],a[1],a[2],yaw=-a[3]),i.at(-2.385,1.55,0,yaw=PI/2): art(i,n,0,0,.012,w=w)
        for q,dx,r,k in((8.,.7,.9,1),(14.5,-.6,1.2,2),(22.,.4,1.0,3),(31.,-.3,1.5,4),(40.,.8,1.1,5),(47.5,-.5,1.0,6)): i.floor(blob(dx,-q,r,k),.35*q/50+.012,'water',solid=False)
    for id,q,dx,yw,sc in(('ph:cement_bag',9.,-1.5,.3,None),('ph:pipes_industrial',12.5,-1.75,0.,None),('ph:drum_c',21.,-1.7,.4,None),('ph:crate_wood_long',28.,-1.65,0.,None),('ph:cement_pile',45.,-1.55,.2,None),('ph:drum_a',s1[-1]-3.2,-1.6,.3,None),('ph:rock_c',s1[-1]+10.,2.0,.5,None),('ph:rock_g',s1[-1]+17.5,-2.0,1.4,None),('ph:rock_d',s1[-1]+22.,2.05,2.4,None),('ph:floodlight_floor',s1[-1]+20.,-1.9,.6,None)):
        a=np.array([np.interp(q,sA,ALL_[:,j]) for j in range(4)]); B.prop(id,a[0]+math.cos(a[3])*dx,a[1],a[2]+math.sin(a[3])*dx,yw-a[3])
    # ================================================================= story anchors (ids requested by the game)
    st=lambda q:np.array([np.interp(q,sA,ALL_[:,j]) for j in range(4)]); ang=lambda a:math.atan2(math.sin(a),-math.cos(a))                   # yaw of somebody walking inwards
    B.np('mouth',0,0,.6,'gate',0.); B.np('front',0,0,8.5,'path',PI); B.np('straight',0,.17,-25,'path',PI)
    for k,q in((1,54.5),(2,s1[-1]+4.2),(3,s1[-1]+24.)): a=st(q); B.np(f'bend{k}',a[0],a[1],a[2],'path',ang(a[3]))
    B.np('gate',*gt['gate'],kind='gate',yaw=ang(gq[3])); B.np('gate_in',*gt['gate_in'],kind='stand',yaw=ang(gq[3])+PI); B.np('gate_out',*gt['gate_out'],kind='stand',yaw=ang(gq[3]))
    B.np('cell',*cp,kind='stand',yaw=PI/2-cellc[3]); B.np('cell_door',*cq,kind='stand',yaw=-PI/2-cellc[3]); B.np('watch',*wt,kind='hide',yaw=wyaw); B.np('entry',*cz['entry'],kind='path',yaw=inn); B.np('table',*cz['table'],kind='stand',yaw=inn)
    B.np('chamber',*cz['chamber'],kind='stand',yaw=inn); B.np('pumps',*cz['pumps'],kind='stand',yaw=rgt); B.np('board',*bp,kind='stand',yaw=inn); B.np('purge',*pp,kind='stand',yaw=inn); B.np('shaft',*shp,kind='exit',yaw=0.)
    for k,p in enumerate(wp): B.np(f'wall{k+1:02d}',*p,kind='stand',yaw=wy)
    a=SP[3]; B.np('pilot0',*a[:3],kind='path',yaw=ang(a[3])); a=SP[len(SP)//2]; B.np('pilot1',*a[:3],kind='path',yaw=ang(a[3]))
    for k,(q,r) in enumerate(((25.,2.6),(57.,2.6),(s1[-1]+10,2.7),(s1[-1]+22,2.7))): B.fx.append(dict(kind='drip',pos=[round(float(v),2) for v in st(q)[:3]+[0,4.2,0]],rate=.6+.3*k))
    B.fx.append(dict(kind='drip',pos=[round(float(v),2) for v in cz['chamber']+[0,9,0]],rate=2.))
    # zones of the tunnel pieces (boxes for the lamps)
    for n,(a,b) in dict(t1=(0,50),t2=(50,60),t3=(60,s1[-1]),t4=(s1[-1],s1[-1]+9),t5=(s1[-1]+9,s1[-1]+20),t6=(s1[-1]+20,sA[-1])).items():
        q=[st(v) for v in np.linspace(a,b,7)]; L=[p[:3]+np.array([math.cos(p[3]),0,math.sin(p[3])])*(-2.7) for p in q]; R_=[p[:3]+np.array([math.cos(p[3]),0,math.sin(p[3])])*2.7 for p in q]; B.zones.append(dict(id=n,kind='room',poly=[[round(float(p[0]),2),round(float(p[2]),2)] for p in L+R_[::-1]],y=round(float(min(p[1] for p in q)),2),h=5.2))
    B.sun=[34,300]; O=cz['chamber']; h=math.sin(HC),-math.cos(HC)
    B.cam('portal',(5.5,1.7,17),(-.3,2.6,0),58); B.cam('aerial',(14,16,30),(0,3,-2),50); B.cam('mouth_in',(.6,1.65,-3.2),(-.2,1.5,-30),72,int=1,ev=1.8); B.cam('look_out',(-.7,1.65,-34),(0,1.8,0),58,int=1,ev=1.4)
    a=st(s1[-1]-13.); B.cam('gate',(a[0],a[1]+1.65,a[2]),gt['gate']+[0,1.6,0],70,int=1,ev=1.8); a=st(s1[-1]+8.5); b=st(s1[-1]+22.); B.cam('rock',(a[0],a[1]+1.65,a[2]),(b[0],b[1]+1.4,b[2]),74,int=1,ev=1.8)
    B.cam('chamber',cz['entry']+[0,1.7,0],cz['chamber']+[h[0]*8,1.7,h[1]*8],78,int=1,ev=1.3); B.cam('watch',wt+[0,1.6,0],cz['chamber']+[h[0]*3,.6,h[1]*3],84,int=1,ev=1.3); a=np.array(cz['purge']); B.cam('back',a+[h[0]*-1.2-math.cos(HC)*3.2,1.8,h[1]*-1.2-math.sin(HC)*3.2],cz['entry']+[0,2.0,0],80,int=1,ev=1.3)
    B.cam('pumps',cz['pumps']-np.array([h[0]*8,0,h[1]*8])*1.+[0,1.7,0],cz['pumps']+np.array([math.cos(HC)*3.5,.8,math.sin(HC)*3.5])+[h[0]*1.5,0,h[1]*1.5],70,int=1,ev=1.3); B.cam('board',np.array(bp)-np.array([h[0]*4.6,-1.4,h[1]*4.6]),np.array(bp)+np.array([h[0],1.1,h[1]]),70,int=1,ev=1.3); B.cam('charges',wp[2]+[0,1.6,0],wp[0]+np.array([-math.cos(HC)*1.4-h[0]*1.,1.5,-math.sin(HC)*1.4-h[1]*1.]),70,int=1,ev=1.3); B.cam('cell',cq+[0,1.6,0],cp+[0,.6,0],76,int=1,ev=1.6); B.cam('shaft',shp-np.array([math.cos(HC)*4.5,-1.6,math.sin(HC)*4.5]),shp+[0,2.6,0],72,int=1,ev=1.4)
    B.notes='Story place, invented. Only the portal is visible from outside; the rest lies 50 to 70 m under the park. Clear width 4.8 m and height 4.7 m up to the gate (3.5 x 3.2 m), so a car can drive to the gate and on into the chamber. The two gate leaves in the mouth are meant to be rammed. The ventilation shaft ends 21 m above the chamber floor under a grating: it lets daylight in and is not a way out. Red wheel = purge.'
    r=B.finish(rays=48,dirt=.8,lods=((1,None),(2,(.5,.02)),(4,(.25,.10))),maxd=(40,110,None),int_lods=((1,None),(2,(.45,.02)),(4,(.2,.08))),int_maxd=(28,60,None),dist=4.); return r
if __name__=='__main__': build()
