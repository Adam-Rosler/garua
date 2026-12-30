"""vk.moto - parts for two/three-wheelers: tyres, cast + wire wheels, forks, shocks, engines, handlebars, chains, saddles"""
from .cab import *
X_=np.array([1.,0,0]); rad=math.radians
def sgnflip(m,c,axis=(1,1,1)):
    """orient an open or closed surface away from the point c"""
    return m if (m.N*((m.V-np.asarray(c,float))*np.asarray(axis,float))).sum()>0 else m.flip()
def flat(o,u,v,nu,nv,n,**k):
    o,u,v=map(lambda q:np.asarray(q,float),(o,u,v)); m=grid(np.array([[o+u*a+v*b for b in np.linspace(0,1,nv+1)] for a in np.linspace(0,1,nu+1)]),**k); return m if (m.N@np.asarray(n,float)).sum()>0 else m.flip()
def loftz(keys,m=32,n=26,caps=(True,True),q=.0010,interp='pchip',ts=None):
    """superellipse loft along z, keys (z,cx,cy,w,hu,hl,nu,nl), simplified"""
    g=sloft(None,sorted(keys),m,n,caps=caps,interp=interp,ts=ts); g=outw(g) if all(caps) else sgnflip(g,(0,np.mean([k[2] for k in keys]),0),(1,1,0)); return simplify(g.smooth(42),0,q,q*5200) if q else g
def tyre2(R,w,Rr,n=44,m=6,sq=1.0):
    """motorcycle / bicycle tyre with a round crown.  atlas: v 0-.25 outer wall, .25-.75 tread, .75-1 inner; u 4x round"""
    h=R-Rr; hw=w/2; a=np.linspace(0,np.pi/2,m+1); top=[(hw*math.sin(t)**sq if t>0 else 0.,R-h*.62*(1-math.cos(t))) for t in a]; bot=[(hw*.985,Rr+h*.24),(hw*.86,Rr+h*.07),(hw*.74,Rr-.001)]; half=top+bot; P=np.array([(x,r) for x,r in half[::-1]]+[(-x,r) for x,r in half[1:]]); k=len(half)
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; iu=[i for i in range(len(P)) if abs(P[i,0])<=hw*.94 and P[i,1]>Rr+h*.5]; s0,s1=d[iu[0]],d[iu[-1]]; v=np.where(d<s0,.25*d/s0,np.where(d<=s1,.25+.5*(d-s0)/(s1-s0),.75+.25*(d-s1)/(d[-1]-s1)))
    th=np.arange(n+1)/n*2*np.pi; G=np.stack([np.repeat(P[:,0][:,None],n+1,1),P[:,1][:,None]*np.cos(th),P[:,1][:,None]*np.sin(th)],-1); uv=np.stack(np.meshgrid(th/(2*np.pi)*4,v),-1); g=grid(G,smooth=60,uv=uv); s=(g.N*(g.V*np.array([0,1,1])))[np.abs(g.V[:,0])<hw*.4].sum(); return g if s>0 else grid(G,smooth=60,uv=uv,flip=True)
def _ax(m): return m if (m.N[:,1:]*m.V[:,1:]).sum()>0 else m.flip()
def rim_ring(Rr,w,n=48,depth=.022,lip=.006):
    """closed tubular rim section"""
    hw=w/2; prof=[(-hw,Rr-.002),(-hw,Rr+lip),(-hw+.004,Rr+lip+.002),(-hw+.006,Rr),(hw-.006,Rr),(hw-.004,Rr+lip+.002),(hw,Rr+lip),(hw,Rr-.002),(hw*.80,Rr-depth*.55),(hw*.45,Rr-depth),(-hw*.45,Rr-depth),(-hw*.80,Rr-depth*.55)]; a=np.arange(n)/n*2*np.pi; P=np.array(prof); G=np.stack([np.repeat(P[:,0][:,None],n,1),P[:,1][:,None]*np.cos(a),P[:,1][:,None]*np.sin(a)],-1); g=grid(G,True,True,smooth=45); return g if (g.N*(g.V-np.stack([0*g.V[:,0],*(g.V[:,1:]*((Rr-.008)/np.linalg.norm(g.V[:,1:],axis=1))[:,None]).T],1))).sum()>0 else g.flip()
def hub2(r=.045,w=.12,flange=.055,n=22):
    m=lathe([(0,w/2+.004),(r*.42,w/2+.004),(r*.5,w/2-.002),(flange,w/2-.010),(flange,w/2-.016),(r,w/2-.022),(r*.92,0),(r,-w/2+.022),(flange,-w/2+.016),(flange,-w/2+.010),(r*.5,-w/2+.002),(0,-w/2+.002)],n,'x',smooth=40); return _ax(m)
def wheel_cast2(R,w,Rr,rw,ns=5,mat='rim_black',split=.13,n=44,hubw=.11,tread='tyre',ft=.018,sq=1.0):
    """cast wheel, ns twin spokes"""
    out=[(tyre2(R,w,Rr,n,sq=sq),tread),(rim_ring(Rr,rw,n),mat),(hub2(.040,hubw,.052),mat)]; sp=[]
    for i in range(ns):
        a=i/ns*2*np.pi
        for q in(-1,1):
            f=lambda r,t: (0.0,r*math.cos(a+q*t),r*math.sin(a+q*t)); sp.append(sweep([f(.036,.10),f(Rr*.45,split*.75),f(Rr*.75,split*.9),f(Rr-.018,split*1.05)],rect(-.011,-ft/2,.011,ft/2,.004,1),up=(1,0,0),scale=[1.25,1.0,.95,1.25],caps=False,smooth=50))
    out.append((merge(sp),mat)); return out
def wheel_wire(R,w,Rr,rw,ns=36,hr=.030,hw=.07,mat='alu',n=44,tread='tyre',sr=.0011,sq=1.0,k=3,depth=.018,hubmat='alu',lod_sp=True):
    """wire wheel: ns crossed spokes"""
    out=[(tyre2(R,w,Rr,n,sq=sq),tread),(rim_ring(Rr,rw,n,depth),mat),(hub2(hr*.8,hw,hr),hubmat)]; sp=[]
    for i in range(ns):
        s=1 if i%2 else -1; q=1 if (i//2)%2 else -1; a=i/ns*2*np.pi; b=a+q*rad(66 if ns>=32 else 45); p0=np.array([s*(hw/2-.013),hr*.90*math.cos(b),hr*.90*math.sin(b)]); p1=np.array([s*.002,(Rr-depth*.9)*math.cos(a),(Rr-depth*.9)*math.sin(a)]); sp.append(cyl(p0,p1,sr,k,caps=False))
    out.append((merge(sp),'chrome')); return out
def disc2(r,x,ri=None,t=.004,n=36,holes=0,mat='disc'):
    """drilled brake disc + carrier arms"""
    ri=ri or r*.70; ring=_ax(lathe([(ri,x+t/2),(r,x+t/2),(r,x-t/2),(ri,x-t/2),(ri,x+t/2)],n,'x',smooth=30)); out=[(ring,mat)]; car=[]
    for a in np.arange(6)/6*2*np.pi: car.append(sweep([(x,.040*math.cos(a),.040*math.sin(a)),(x,(ri+.006)*math.cos(a+.25),(ri+.006)*math.sin(a+.25))],rect(-.009,-.0025,.009,.0025,0,1),up=(1,0,0),scale=[1.4,.8]))
    out.append((merge(car+[_ax(lathe([(0,x+.003),(.044,x+.003),(.044,x-.003),(0,x-.003)],20,'x'))]),'rim_black'))
    if holes: hs=[lathe([(0,x+s*(t/2+.0003)),(.0036,x+s*(t/2+.0003))],6,'x') for s in(1,-1)]; hs=[orient_x(h,s) for h,s in zip(hs,(1,-1))]; out.append((merge([h.tr(0,(ri+(r-ri)*(.3+.4*(i%2)))*math.cos(a),(ri+(r-ri)*(.3+.4*(i%2)))*math.sin(a)) for i,a in enumerate(np.arange(holes)/holes*2*np.pi) for h in hs]),'under'))
    return out
def caliper2(r,x,ang,mat='alu',s=1.0):
    """two-piston caliper at angle ang (0=up, 90=forward)"""
    a=rad(ang); c=np.array([x,r*.90*math.cos(a),r*.90*math.sin(a)]); t=np.array([0,-math.sin(a),math.cos(a)]); o=np.array([0,math.cos(a),math.sin(a)]); M=np.eye(4); M[:3,0]=t; M[:3,1]=o; M[:3,2]=np.cross(t,o); M[:3,3]=c; b=[rbox(.105*s,.062*s,.064*s,.014,2,(0,.004,0))]+[cyl((q*.026*s,-.002,-.036*s),(q*.026*s,-.002,.036*s),.0165*s,14,.003,1) for q in(-1,1)]; return [(merge(b).xf(M),mat)]
def spring(p0,p1,r=.027,wire=.0045,turns=8,k=5,ns=10,mat='plastic_black'):
    p0,p1=np.asarray(p0,float),np.asarray(p1,float); d=p1-p0; L=np.linalg.norm(d); M=frame(p0,d); t=np.linspace(0,1,turns*ns+1); return [(tube(np.stack([np.cos(t*turns*2*np.pi)*r,np.sin(t*turns*2*np.pi)*r,t*L],1),wire,k).xf(M),mat)]
def shock(p0,p1,r=.026,mat='chrome',body='plastic_black',res=False):
    """coil-over from p0 (lower eye) to p1 (upper eye)"""
    p0,p1=np.asarray(p0,float),np.asarray(p1,float); d=unit(p1-p0); L=np.linalg.norm(p1-p0); out=spring(p0+d*.075,p1-d*.055,r,.0046,8,mat=mat); out+= [(cyl(p0+d*.02,p0+d*L*.55,.0165,14),body),(cyl(p0+d*L*.5,p1-d*.02,.0065,10),'chrome')]
    for a,b in((.055,.075),(L-.055,L-.035)): out.append((cyl(p0+d*a,p0+d*b,r*1.22,18,.004,1),body))
    for p in(p0,p1): out.append((cyl(p-X_*.016,p+X_*.016,.017,14,.003,1),'steel'))
    if res: out.append((cyl(p1+np.array([0,-.02,-.05]),p1+np.array([0,-.12,-.05]),.018,14,.004,1),'alu'))
    return out
def grip(p,d,L=.125,r=.0165,mat='rubber',n=14):
    p,d=np.asarray(p,float),unit(np.asarray(d,float)); q=[(0,0)]; prof=[(r*1.38,0),(r*1.38,.006),(r,.010)];
    for i in range(5): z=.018+i*(L-.034)/5; prof+= [(r,z),(r*1.07,z+.004),(r*1.07,z+(L-.034)/5-.006),(r,z+(L-.034)/5-.002)]
    prof+= [(r*1.02,L-.004),(r*.8,L),(0,L)]; m=lathe(prof,n,smooth=35); m=m if (m.N[:,:2]*m.V[:,:2]).sum()>0 else m.flip(); return [(m.xf(frame(p,d)),mat)]
def lever(p,q,mat='alu',r=.006):
    """hand lever from the pivot p to the ball end q"""
    p,q=np.asarray(p,float),np.asarray(q,float); m=(p+q)/2+np.array([0,0,.014]); return [(sweep(spline_path([p,p*.75+q*.25+np.array([0,0,.010]),m,q],9),rect(-.0085,-.0042,.0085,.0042,.0035,2),up=(0,1,0) if 0 else (0,0,1),scale=[1.3,1.1,1.,.95,.9,.85,.8,.8,.9][:9]),mat),(ellipsoid(r*1.25,r*1.25,r*1.25,10,6,tuple(q)),mat)]
def mirror2(p,tip,r=.055,shape='round',mat='plastic_black',yaw=0,aspect=1.0,tilt=6):
    """stalk mirror, glass looking to -Z"""
    p,tip=np.asarray(p,float),np.asarray(tip,float); out=[(tube(spline_path([p,p*.6+tip*.4+np.array([0,.03,0]),tip+np.array([0,0,.012])],8),.0055,8),mat)]; n=6 if shape=='hex' else 24
    a=np.arange(n)/n*2*np.pi+(0 if shape!='hex' else 0); P=np.stack([np.cos(a)*r*aspect,np.sin(a)*r],1); P=fillet_path(P,r*.35,4,closed=True) if shape=='hex' else P; g=[]
    for k,z in((1.0,0),(1.0,.006),(.90,.020),(.55,.030)): g.append(np.stack([P[:,0]*k,P[:,1]*k,np.full(len(P),z)],1))
    s=loft(g,caps=(False,True),smooth=50); s=sgnflip(s,(0,0,0)); M=at(*tip,ry=yaw,rx=tilt); out.append((s.xf(M),mat)); out.append((poly_mesh(P*.95,z=-.0015).xf(np.diag([-1,1,-1,1.])@np.eye(4)).xf(np.eye(4)).xf(M),'mirror')); out.append((poly_mesh(P,z=.0).xf(np.diag([-1,1,-1,1.])).xf(M),mat)); return out
def indicator(p,d=(1,0,0),L=.055,fwd=1,r=.021,em='em_ind',lens='lens_amber',mat='plastic_black'):
    """stalk indicator growing along d, lens facing fwd*Z.  returns body parts, lit parts"""
    p,d=np.asarray(p,float),unit(np.asarray(d,float)); c=p+d*(L+r*.9); b=[(cyl(p,p+d*L,.0062,10),'rubber')]; M=frame(c,(0,0,fwd)); sh=lathe([(0,-.034),(r*.55,-.031),(r*.95,-.018),(r*1.04,0),(r*.98,.001)],18,smooth=50); sh=sgnflip(sh,(0,0,-.012)); b.append((sh.xf(M),mat)); l=[(lathe([(r*.98,0),(r*.82,.009),(r*.45,.014),(0,.0155)],18).xf(M),lens),(lathe([(0,.002),(r*.8,.002)],14).xf(M),em)]; l=[(sgnflip(m,c+np.array([0,0,-.02*fwd])),t) for m,t in l]; return b,l
def hexpoly(r,ar=1.0,rr=.25,ph=0): a=np.arange(6)/6*2*np.pi+rad(ph); return fillet_path(np.stack([np.cos(a)*r*ar,np.sin(a)*r],1),r*rr,5,closed=True)
def headlamp_hex(r=.085,depth=.085,ar=1.08,mat='plastic_black',led=True,ring='chrome',ph=0):
    """hexagonal lamp (maker signature), facing +Z, origin at the lens plane"""
    P=resample(hexpoly(r,ar,.28,ph),30,closed=True); k=lambda q,z: np.stack([P[:,0]*q,P[:,1]*q,np.full(len(P),z)],1); sh=loft([k(1.03,-.002),k(1.05,-.014),k(1.0,-.040),k(.80,-depth),k(.45,-depth-.022)],caps=(False,True),smooth=45); sh=sgnflip(sh,(0,0,-.03)); rg=grid(np.array([k(1.035,-.004),k(1.05,.004),k(1.0,.0075),k(.955,.004),k(.95,-.006)]),False,True,smooth=50); rg=rg if rg.N[:,2].sum()>0 else rg.flip()
    ln=loft([k(.96,.001),k(.80,.0085),k(.45,.0135),k(.1,.0150)],caps=(False,True),smooth=70); ln=ln if ln.N[:,2].sum()>0 else ln.flip(); inn=grid(np.array([k(.95,-.004),k(.86,-.030),k(.62,-.052),k(.25,-.062)]),False,True,smooth=60); inn=inn if inn.N[:,2].sum()>0 else inn.flip(); body=[(sh,mat),(rg,ring)]; lit=[(ln,'lens_clear'),(inn,'chrome')]
    if led:
        lit+= [(m.tr(0,.0,-.018),t) for m,t in projector((0,0,0),r*.40,n=20)]; q=resample(P*.80,30,closed=True); lit.append((sweep(np.stack([q[:,0],q[:,1],np.full(len(q),-.016)],1),rect(-.0035,-.003,.0035,.003,.001,1),closed=True,up=(0,0,1)),'em_head'))
    else: lit.append((cyl((0,0,-.055),(0,0,-.020),.012,12,.004,1),'em_head'))
    return body,lit
def fins(n,w,d,pitch=.0125,t=.0032,r=.02,taper=0.0,mat='alu'):
    """cooling fin stack growing along +Y from the origin; core included"""
    out=[];
    for i in range(n): k=1-taper*abs(i/(n-1)-.5)*2; m=extrude(rect(-w*k/2,-d*k/2,w*k/2,d*k/2,r,3),t,.0008 if t>.003 else 0,1); out.append(outw(m.xf(np.array([[1,0,0,0],[0,0,1,(i+.35)*pitch],[0,-1,0,0],[0,0,0,1.]]))))
    out.append(rbox(w*.76,n*pitch+.004,d*.76,.02,2,(0,n*pitch/2,0))); return [(merge(out),mat)]
def cover(r,t,p,sgn,mat='alu',bolts=6,step=True):
    """round engine side cover on the +/-X side at p"""
    prof=[(0,t),(r*.42,t),(r*.50,t*.90),(r*.55,t*.80),(r*.80,t*.72),(r*.93,t*.55),(r,t*.15),(r,-.03)] if step else [(0,t),(r*.8,t*.96),(r*.94,t*.7),(r,t*.2),(r,-.03)]; m=lathe(prof,28,smooth=40); m=m if m.N[:,2].sum()>0 else m.flip(); out=[(m.xf(frame(p,(sgn,0,0))),mat)]
    if bolts: out.append((merge([lathe([(0,.006),(.0045,.006),(.0055,.004),(.0055,-.004)],6).tr(r*1.02*math.cos(a),r*1.02*math.sin(a),t*.18).xf(frame(p,(sgn,0,0))) for a in np.arange(bolts)/bolts*2*np.pi]),'steel'))
    return out
def chain(c0,r0,c1,r1,x,pitch=.0127,w=.007,mat='steel',n=None):
    """drive chain round two sprockets in the yz plane at x; c=(y,z)"""
    c0,c1=np.asarray(c0,float),np.asarray(c1,float); hull_=shapely.unary_union([sg.Point(c0).buffer(r0,quad_segs=16),sg.Point(c1).buffer(r1,quad_segs=16)]).convex_hull; P=np.asarray(hull_.exterior.coords)[:-1]; L=hull_.exterior.length; n=n or int(L/pitch); P=resample(P,n,closed=True); out=[]
    for i in range(n):
        a,b=P[i],P[(i+1)%n]; c=(a+b)/2; d=unit(b-a); ww=w*(1.0 if i%2 else .62); M=np.eye(4); M[:3,0]=(0,d[0],d[1]); M[:3,1]=(1,0,0); M[:3,2]=np.cross(M[:3,0],M[:3,1]); M[:3,3]=(x,c[0],c[1])
        for q in(-1,1): out.append(Mesh(*_link(pitch*1.42,.0085)).tr(0,q*ww/2+0,0).xf(M))
    return [(merge(out),mat)]
def _link(L,h):
    V=np.array([[-L/2,0,-h*.3],[-L/2,0,h*.3],[-L*.3,0,h/2],[-L*.1,0,h*.32],[L*.1,0,h*.32],[L*.3,0,h/2],[L/2,0,h*.3],[L/2,0,-h*.3],[L*.3,0,-h/2],[L*.1,0,-h*.32],[-L*.1,0,-h*.32],[-L*.3,0,-h/2]],float); F=np.array([[0,i,i+1] for i in range(1,11)]); N=np.tile([0,1.,0],(12,1)); return np.concatenate([V,V]),np.concatenate([F,F[:,[0,2,1]]+12]),np.concatenate([N,-N])
def sprocket(r,x,teeth=14,t=.005,mat='steel',holes=0):
    a=np.arange(teeth*2)/(teeth*2)*2*np.pi; q=np.where(np.arange(teeth*2)%2==0,r*1.03,r*.95); p=sg.Polygon(np.stack([np.cos(a)*q,np.sin(a)*q],1));
    if holes: p=p.difference(shapely.unary_union([sg.Point(r*.62*math.cos(b),r*.62*math.sin(b)).buffer(r*.17,quad_segs=4) for b in np.arange(holes)/holes*2*np.pi]))
    m=extrude(p,t,0,1); return [(m.xf(np.array([[0,0,1,x-t/2],[1,0,0,0],[0,1,0,0],[0,0,0,1.]])),mat)]
def cable(pts,r=.0034,mat='rubber',n=14,k=5): return [(tube(spline_path(pts,n),r,k,caps=False),mat)]
def fender(R,w,a0,a1,mat='paint',crown=.018,lip=.010,n=18,k=7,t=.003,c=(0,0,0),taper=(1,1)):
    """mudguard over a wheel radius R: arc a0..a1 degrees (0 = up, 90 = forward), crowned section with turned lips"""
    A_=np.radians(np.linspace(a0,a1,n)); u=np.linspace(-1,1,k); G=[]
    for i,a in enumerate(A_): q=taper[0]+(taper[1]-taper[0])*i/(n-1); G.append([[x*w/2*q,(R+crown*(1-x*x)-lip*(abs(x)**6))*math.cos(a),(R+crown*(1-x*x)-lip*(abs(x)**6))*math.sin(a)] for x in u])
    m=grid(np.array(G),smooth=60); m=sgnflip(m,(0,0,0),(0,1,1)); return [(thicken(m,t).tr(*c),mat)]
def peg(p,sgn,L=.075,r=.0135,mat='rubber'):
    p=np.asarray(p,float); q=p+np.array([sgn*L,0,0]); return [(cyl(p-np.array([sgn*.02,0,0]),p+np.array([sgn*.006,0,0]),.008,10),'steel'),(rbox(L,r*1.7,r*2.1,.005,2,tuple((p+q)/2)),mat)]
def bolt(p,n,r=.006,h=.005,mat='steel'): return [(lathe([(r,0),(r,h*.7),(r*.8,h),(0,h)],6).xf(frame(p,n)),mat)]
def bike_low(v,node,c,R,w,n=10,mat='tyre',rim='alu',Rr=None,axis=0):
    """LOD3 wheel"""
    m=_ax(lathe([(R*.80,-w/2),(R,-w*.25),(R,w*.25),(R*.80,w/2)],n,'x',smooth=30)); m.UV=m.UV*0+np.array([.1,.12]); v.add_low(m.tr(*c),mat,node); d=lathe([(0,0),(R*.80,0)],n,'x');
def patch_loft(K,segs,nt=40,ts=None,interp='c2',merge_=None,smooth=40):
    """surface family through control lines.  K[i][j] = (x,y,z) of station i on line j; segs[j]=(k,bulge) subdivision and outward bulge between line j and j+1.
    returns one open mesh per segment (or per group of segments in merge_), left side; orientation: outward from the enclosed axis"""
    from scipy.interpolate import CubicSpline, PchipInterpolator
    K=np.asarray(K,float); ns,nl,_=K.shape; t=np.arange(ns) if ts is None else np.asarray(ts,float); f=(CubicSpline if interp=='c2' else PchipInterpolator)(t,K.reshape(ns,-1),axis=0); T=np.linspace(t[0],t[-1],nt); P=f(T).reshape(nt,nl,3); axis=np.array([(P[:,0]+P[:,-1])/2])[0]; cols=[]; 
    for j in range(nl-1):
        k,b=segs[j]; a=np.linspace(0,1,k+1)[None,:,None]; q=P[:,j][:,None]*(1-a)+P[:,j+1][:,None]*a
        if np.any(b): 
            tan=unit(np.gradient(P[:,j],axis=0)+np.gradient(P[:,j+1],axis=0)); d=P[:,j+1]-P[:,j]; n=unit(np.cross(d,tan)); s=np.sign((n*((P[:,j]+P[:,j+1])/2-axis)).sum(1))[:,None]; bb=np.broadcast_to(np.asarray(b if not callable(b) else b(T/ T[-1]),float),(nt,))[:,None]; n=n*np.where(s==0,1,s); q=q+(n*np.linalg.norm(d,axis=1)[:,None]*bb)[:,None]*(4*a*(1-a))
        cols.append(q)
    out=[]
    for g in (merge_ or [[j] for j in range(nl-1)]):
        G=np.concatenate([cols[j] if i==0 else cols[j][:,1:] for i,j in enumerate(g)],1); m=grid(G,smooth=smooth); c=np.repeat(axis[:,None],G.shape[1],1).reshape(-1,3)
        k=(m.N*(m.V-_nearaxis(axis,m.V))).sum(); out.append(m if k>0 else m.flip())
    return out,P,axis
def _nearaxis(ax,V):
    from scipy.spatial import cKDTree; return ax[cKDTree(ax).query(V)[1]]
# ---------------------------------------------------------------- control-cage surfaces (hulls, fairings, mudguards)
def cage(K,nt=40,div=3,crease=(),ts=None,interp='c2',T=None):
    """smooth surface through a cage of points K[i][j]=(x,y,z), station i x line j: C2 along the stations, C2 across the lines except at the crease lines.
    returns (G (nt,M,3), ci) with ci[j] = column of line j"""
    from scipy.interpolate import CubicSpline, PchipInterpolator
    K=np.asarray(K,float); ns,nl,_=K.shape; d=np.linalg.norm(np.diff(K,axis=0),axis=2).mean(1); t=np.r_[0,np.cumsum(d)] if ts is None else np.asarray(ts,float); P=(CubicSpline if interp=='c2' else PchipInterpolator)(t,K.reshape(ns,-1),axis=0)(np.linspace(t[0],t[-1],nt) if T is None else np.asarray(T)).reshape(-1,nl,3); nt=len(P)
    div=[div]*(nl-1) if np.isscalar(div) else list(div); cr=sorted({0,nl-1,*crease}); cols=[]; ci=[0]
    for a,b in zip(cr[:-1],cr[1:]):
        for i in range(nt):
            Q=P[i,a:b+1]; s=np.r_[0,np.cumsum(np.maximum(np.linalg.norm(np.diff(Q,axis=0),axis=1),1e-6))]; f=(lambda q,Q=Q,s=s: Q[0]+(Q[1]-Q[0])*(q/s[1])[:,None]) if b-a==1 else (CubicSpline(s,Q,bc_type='natural') if b-a>2 or 1 else None); q=np.concatenate([np.linspace(s[k],s[k+1],div[a+k]+1)[(0 if k==0 else 1):] for k in range(b-a)]); row=f(q)
            if i==0: cols.append([])
            cols[-1].append(row if a==0 else row[1:])
        for k in range(b-a): ci.append(ci[-1]+div[a+k])
    return np.concatenate([np.array(c) for c in cols],1),ci
def sheet(G,up=(0,1,0),smooth=40,q=0,c=None):
    """grid of points -> oriented open mesh; up = outward direction, or c = a centre to point away from"""
    m=grid(G,smooth=smooth); s=(m.N*(m.V-np.asarray(c,float))).sum() if c is not None else (m.N@np.asarray(up,float)).sum(); m=m if s>0 else m.flip(); return simplify(m,0,q,q*5200) if q else m
def sym(m,eps=2e-4):
    """left half -> whole, seam at x=0 with clean normals"""
    m=m.norm().copy(); k=np.abs(m.V[:,0])<eps; m.V[k,0]=0; m.N[k,0]=0; m.N=unit(m.N); return merge([m,m.mirror()]).weld()
def tyre_lugs(R,w,Rr,n=20,h=.011,b=.022,sq=.75,skew=.16,u=(.05,.98),k=5):
    """chevron tread blocks on a tyre2 carcass"""
    H_=R-Rr; hw=w/2; out=[]
    for i in range(n):
        for s in(-1,1):
            a0=(i+(.5 if s>0 else 0))/n*2*np.pi; P=[]
            for q in np.linspace(*u,k): t=q*np.pi/2; r=R-H_*.62*(1-math.cos(t)); a=a0+skew*q; P.append((s*hw*math.sin(t)**sq,r*math.cos(a),r*math.sin(a)))
            P=np.array(P); N=unit(np.gradient(P,axis=0)); T=unit(np.stack([0*P[:,0],-P[:,2],P[:,1]],1)); O=unit(np.cross(N,T)); O*=np.sign((O*np.stack([P[:,0]*.5,P[:,1],P[:,2]],1)).sum(1))[:,None]; pr=[(-b/2*1.25,-.004),(-b/2,h),(b/2,h),(b/2*1.25,-.004)]; G=np.array([[P[j]+T[j]*x*(1+.35*j/(k-1))+O[j]*y for x,y in pr] for j in range(k)]); m=grid(G,smooth=25); m=m if (m.N*(m.V-P.mean(0)*.95)).sum()>0 else m.flip(); out.append(m)
            for j,sg_ in((0,-1),(k-1,1)): f=Mesh(G[j],[[0,1,2],[0,2,3]]).smooth(20); out.append(f if (f.N@(N[j]*sg_)).sum()>0 else f.flip())
    m=merge(out); th=np.arctan2(m.V[:,2],m.V[:,1]); m.UV=np.stack([th/(2*np.pi)*4,.5+.24*m.V[:,0]/hw],1); return m
def hit(m,O,D):
    """ray cast: first hit points and interpolated normals of rays O + t D on mesh m; misses keep O"""
    from .mesh import _embree
    m=m.norm(); O=np.atleast_2d(np.asarray(O,float)); D=np.broadcast_to(np.asarray(D,float),O.shape); r=_embree(m).run(O.astype(np.float32),np.ascontiguousarray(D,np.float32),output=True); p=np.asarray(r['primID']); ok=p>=0; P=O.copy(); N=np.tile([0,1.,0],(len(O),1)); u,w=np.asarray(r['u'])[ok],np.asarray(r['v'])[ok]; f=m.F[p[ok]]; b=np.stack([1-u-w,u,w],1); P[ok]=(m.V[f]*b[...,None]).sum(1); N[ok]=unit((m.N[f]*b[...,None]).sum(1)); return P,N,ok
def side_strip(m,pts,h=.018,t=.004,proud=.0015,mat='plastic_red',n=30,x0=1.5):
    """trim strip on the +X side of a body following (z,y) points"""
    q=spline_path(pts,n) if len(pts)>2 else resample(np.array(pts,float),n); P,N,ok=hit(m,np.stack([np.full(n,x0),q[:,1],q[:,0]],1),(-1.,0,0)); P,N=P[ok],N[ok]; T=unit(np.gradient(P,axis=0)); E=unit(np.cross(N,T)); G=np.stack([P+E*a*h+N*b for a,b in((-.5,-t),(-.5,proud),(.5,proud),(.5,-t))],1); g=grid(G,smooth=30); g=g if (g.N@np.array([1.,0,0])).sum()>0 else g.flip(); return [(g,mat)]
