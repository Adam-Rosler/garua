from kit import *
from props_01_lights import anchor,plinth,bolts,ring4,boot
GR='paint_aged#1f5a3a'; YE='paint_aged#e0ad1f'; IR='paint_aged#1a2320'
def slat(mat,x0,x1,p,w,t,ang,b=.004):
    """board along x at p=(y,z), width w along direction ang (deg from +z towards +y), thickness t"""
    with at(0,p[0],p[1],rx=-ang): box(mat,x0,x1,-t/2,t/2,-w/2,w/2,b)
def leafplant(x,y,z,n,l,w,col=('#4f7d34','#6b9440','#35602a'),up=.9,curl=.5,mat='leaf',r0=.03):
    m=n if L()==0 else (n*2//3 if L()==1 else max(4,n//3))
    for i in range(m):
        a=i*2.39996+rnd(-.3,.3); t=(i+.5)/m; e=min(.995,up*(1-t*t*.45)+rnd(-.04,.04)); d=(math.sin(a)*math.sqrt(max(.02,1-e*e)),e,math.cos(a)*math.sqrt(max(.02,1-e*e))); blade(mat+col[i%len(col)],(x+math.sin(a)*r0*t*2,y,z+math.cos(a)*r0*t*2),d,l*rnd(.75,1.1),w*rnd(.8,1.15),curl*(.4+t),7 if l>.4 else 4)
def tufts(P,h,cols,seed,w=.005,lean=.55):
    """grass: P (n,3) roots; bent blades of 3 triangles, coarser LODs thin and widen them"""
    if L()>1: return
    g=np.random.default_rng(seed); P=np.asarray(P,float); 
    if L()==1: P=P[::5]; w=w*3.
    n=len(P); a=g.uniform(0,2*PI,n); d=np.c_[np.cos(a),np.zeros(n),np.sin(a)]; r=np.c_[-np.sin(a),np.zeros(n),np.cos(a)]; hh=(h*g.uniform(.45,1.15,n))[:,None]; e=(lean*g.uniform(.2,1.2,n))[:,None]; up=np.array([0,1.,0])
    V=np.stack([P-r*w/2,P+r*w/2,P+up*hh*.55+d*hh*e*.35-r*w*.42,P+up*hh*.55+d*hh*e*.35+r*w*.42,P+up*hh*(1-.25*e)+d*hh*e],1).reshape(-1,3); o=np.arange(n)[:,None]*5
    F=np.concatenate([o+np.array([[0,1,3]]),o+np.array([[0,3,2]]),o+np.array([[2,3,4]])]); N=np.repeat(up*.8+d*.45,5,0); N/=np.linalg.norm(N,axis=1,keepdims=True); c=np.array([srgb(x) for x in cols])[g.integers(0,len(cols),n)]*g.uniform(.75,1.2,(n,1)); c=np.repeat(c,5,0)*np.tile([.55,.55,.9,.9,1.1],n)[:,None]
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); bad=(fn*N[F[:,0]]).sum(1)<0; F[bad]=F[bad][:,[0,2,1]]
    with keep(): emit('leaf',V,N,np.tile([(0,1),(1,1),(0,.5),(1,.5),(.5,0)],(n,1))*np.array([w,h]),F,vc=np.clip(c,0,1))
@prop('bench_wood','street_furniture',(1.8,.85,.70),mass=74,mat='wood',anchored=True,breaks=(7,'wood'),seats=[dict(pos=[-.5,.44,.02],yaw=0),dict(pos=[.0,.44,.02],yaw=0),dict(pos=[.5,.44,.02],yaw=0)],notes='avenue bench: black cast-iron ends with ring ornaments, dark timber slats')
def f():
    W='wood_walnut*0.85'; I='paint_aged#151718'
    for x in(-.70,.70):      # cast-iron end frames: two arched legs, scroll arm, ring infill
        with at(x):
            arch=[(.335,0),(.245,0),(.240,.025)]+[tuple(p) for p in cr([(.205,.12),(.12,.235),(.0,.275),(-.12,.235),(-.225,.12)],4)]+[(-.265,.025),(-.270,0),(-.375,0),(-.375,.025)]+[tuple(p) for p in cr([(-.315,.13),(-.262,.28),(-.250,.42),(-.292,.62),(-.352,.83)],4)]+[(-.335,.855),(-.308,.845)]+[tuple(p) for p in cr([(-.248,.63),(-.205,.475),(-.170,.418)],3)]+[(.21,.418)]+[tuple(p) for p in cr([(.262,.395),(.275,.27),(.300,.12)],3)]+[(.335,.025)]
            prism(I,arch,-.019,.019,'zy',b=.004,crease=50)
            tube(I,[(0,.415,.235),(0,.545,.262),(0,.640,.205),(0,.652,-.02),(0,.632,-.285)],.0145,8,fil=.07)
            for z,y,r in((.150,.532,.082),(-.040,.532,.082)):
                if L()<2: P=[(0,y+r*math.sin(t),z+r*math.cos(t)) for t in np.linspace(0,2*PI,seg(24,9),endpoint=False)]; tube(I,P,.0095,7,closed=True)
            if L()==0: lathe(I,[(0,-.026),(.022,-.024),(.030,-.018),(.030,.018),(.022,.024),(0,.026)],14,0,.345,0,axis='x'); [cyl('rust',.008,.004,.026,0,z,s=8) for z in(.30,-.33)]
    for i in range(6): slat(W,-.9,.9,(.437+(.012 if i==5 else (.004 if i==4 else 0)),-.13+i*.078),.064,.032,(0,0,0,2,-6,-14)[i],.006)
    for y,z,a in((.53,-.228,-72),(.62,-.262,-70),(.71,-.297,-68),(.80,-.333,-67)): slat(W,-.9,.9,(y,z),.068,.030,a,.006)
    if L()==0:
        for x in(-.70,.70):
            for i in range(6): screw('rust',x,.4535,-.13+i*.078,.0075,'y')
        dq('a_stick:emblem',(.0,.71,-.281),.055,.055,(0,.38,1),off=.0004); tagtext('KUY!',.42,.80,-.314,.045,'#d8d4c8',rot=3)
    cbox(-.9,.9,0,.45,-.18,.30); cbox(-.9,.9,.45,.86,-.37,-.2); sup(.452,-.88,.88,-.12,.28)
@prop('bench_concrete','street_furniture',(2.0,.80,.54),mass=520,mat='stone',anchored=True,breaks=(6,'stone'),seats=[dict(pos=[x,.46,0],yaw=0) for x in(-.6,0,.6)],notes='park bench: washed salmon terrazzo end blocks and seat slab, black steel back rails')
def f():
    G='granito'
    for sx in(-1,1): prism(G,[(-.275,-.02),(.255,-.02),(.255,.53),(.165,.775),(.145,.79),(-.255,.79),(-.275,.77)],min(sx*.835,sx),max(sx*.835,sx),'zy',b=.014)
    prism(G,[(-.215,.345),(.235,.345),(.250,.36),(.250,.448),(.238,.460),(-.205,.460),(-.215,.450)],-.836,.836,'zy',b=0)
    if L()<2:
        for x in(-.28,.28): box('concrete*0.45',x-.0016,x+.0016,.35,.4604,-.2155,.2504,0)
    for y in(.605,.735): tube('paint_aged#17191b',[(-.836,y,-.195),(.836,y,-.195)],.024,10)
    if L()==0:
        for sx in(-1,1):
            for y in(.605,.735): lathe('paint_aged#17191b',[(.024,.808),(.040,.812),(.040,.8345)],14,0,y,-.195,axis='x') if sx>0 else lathe('paint_aged#17191b',[(.040,-.8345),(.040,-.812),(.024,-.808)],14,0,y,-.195,axis='x')
        dq('soil*2.2',(.32,.4601,.02),.20,.13,'+y',rot=20,off=.0002) if False else None
    for sx in(-1,1): cbox(min(sx*.835,sx),max(sx*.835,sx),0,.79,-.275,.255)
    cbox(-.835,.835,.345,.46,-.215,.25); cbox(-.835,.835,.58,.76,-.22,-.17); sup(.46,-.83,.83,-.16,.25)
@prop('bench_malecon','street_furniture',(3.4,.95,1.0),mass=1900,mat='stone',anchored=True,breaks=(8,'stone'),notes='serpentine mosaic bench segment, original pattern; ends meet at x=+-1.7 z=0 so segments chain',seats=[dict(pos=[x,.45,z],yaw=y) for x,z,y in((-1.15,-.01,.35),(-.4,.08,.1),(.4,.25,-.1),(1.15,.28,.2))])
def f():
    n=seg(30,6); xs=np.linspace(-1.7,1.7,n+1); zc=.17*np.sin(xs*PI/1.7); pts=np.c_[xs,np.zeros(n+1),zc]
    sec=[(.36,0),(.37,.30),(.40,.40),(.385,.435),(.35,.45),(-.02,.435),(-.10,.455),(-.155,.52),(-.20,.70),(-.235,.86),(-.27,.92),(-.325,.945),(-.38,.92),(-.405,.86),(-.40,.70),(-.36,.30),(-.35,0)]
    sec=[(-a,b) for a,b in sec][::-1]
    tube('mosaic',pts,sec=sec,up=(0,1,0),crease=42,g=False,ruv=True)
    if L()<2: tube('concrete',pts,sec=[(.375,0),(.385,.03),(.375,.06),(-.375,.06),(-.385,.03),(-.375,0)],up=(0,1,0),g=False)
    for a,b in((-1.7,-.57),(-.57,.57),(.57,1.7)): m=(a+b)/2; z=.17*math.sin(m*PI/1.7); s=.17*PI/1.7*math.cos(m*PI/1.7); cbox(a,b,0,.45,z-.38,z+.38); cbox(a,b,.45,.94,z-.40,z-.18)
    sup(.45,-1.65,1.65,.0,.35)
_PR=np.array([(0,.267),(.030,.2705),(.060,.279),(.098,.300),(.140,.335),(.168,.366),(.187,.402),(.199,.44),(.208,.50),(.214,.57),(.2175,.66),(.218,.73),(.2155,.80),(.2035,.87),(.181,.915),(.150,.947),(.112,.973),(.072,.990),(.036,.9975),(0,1.0)])
def _podd(q):
    """signed distance of points (r,y) to the revolved outline of the municipal bin"""
    a=_PC[:-1];b=_PC[1:]; e=b-a; l=(e*e).sum(1); d=np.full(len(q),9e9)
    for i in range(len(a)): w=q-a[i]; h=np.clip(w@e[i]/l[i],0,1)[:,None]; d=np.minimum(d,((w-e[i]*h)**2).sum(1))
    return np.sqrt(d)*np.where(q[:,0]<np.interp(q[:,1],_PC[:,1],_PC[:,0],left=-1,right=-1),-1,1)
def _crs(P,n):
    """Catmull-Rom without the per-LOD thinning of kit.cr"""
    Q=np.r_[2*P[:1]-P[1:2],P,2*P[-1:]-P[-2:-1]]; t=np.linspace(0,1,n,endpoint=False)[:,None]; o=[.5*(2*Q[i]+(Q[i+1]-Q[i-1])*t+(2*Q[i-1]-5*Q[i]+4*Q[i+1]-Q[i+2])*t*t+(3*Q[i]-Q[i-1]-3*Q[i+1]+Q[i+2])*t**3) for i in range(1,len(P))]; return np.concatenate(o+[P[-1:]])
_PC=_crs(_PR,3); _PC[:,0]=np.maximum(_PC[:,0],0); _PC=_PC[np.r_[True,np.diff(_PC[:,1])>1e-6]]
def _pod(P): return _podd(np.c_[np.hypot(P[:,0],P[:,2]),P[:,1]])
def stencil(mat,geom,fn,off=.0009,c=(0,0)):
    """flat shapely shapes laid on a front surface z=fn(x,y): crisp painted pictograms without a texture"""
    import kit; from kit import _area
    for g in (geom if isinstance(geom,(list,tuple)) else [geom]):
        for q in getattr(g,'geoms',[g]):
            o=[tuple(p) for p in q.exterior.coords[:-1]]; o=o if _area(o)>0 else o[::-1]; H=[[tuple(p) for p in h.coords[:-1]] for h in q.interiors]; H=[h if _area(h)<0 else h[::-1] for h in H]; X=np.array(o+[p for h in H for p in h])+c; F=np.array(earcut(o,H)).reshape(-1,3); a=X[F]; u,w=a[:,1]-a[:,0],a[:,2]-a[:,0]; bad=u[:,0]*w[:,1]-u[:,1]*w[:,0]<0; F[bad]=F[bad][:,[0,2,1]]
            z=fn(X[:,0],X[:,1]); e=1e-3; N=np.c_[-(fn(X[:,0]+e,X[:,1])-fn(X[:,0]-e,X[:,1]))/2/e,-(fn(X[:,0],X[:,1]+e)-fn(X[:,0],X[:,1]-e))/2/e,np.ones(len(X))]; N/=np.linalg.norm(N,axis=1,keepdims=True); emit(mat,np.c_[X,z]+N*off,N,X,F); kit._K.parts[-1]['fix']=True
def _tidy():
    """own pictogram: somebody throws a ball of paper into a basket; stencilled ring with bridges"""
    from shapely.geometry import LineString as W,Point as O,Polygon as G; from shapely import affinity as A; from shapely.ops import unary_union as U
    n=16 if L()==0 else 8; ring=O(0,0).buffer(.0935,n).difference(O(0,0).buffer(.0842,n)); ring=ring.difference(U([W([(.07*math.cos(a),.07*math.sin(a)),(.11*math.cos(a),.11*math.sin(a))]).buffer(.0022,cap_style=2) for a in np.radians([20,80,140,200,260,320])]))
    k=lambda pts,w: W(pts).buffer(w/2,3 if L()<2 else 1,cap_style=1); body=U([k([(-.034,.030),(-.039,-.006)],.0165),k([(-.033,.034),(-.008,.017),(.008,.030)],.0068),k([(-.037,.032),(-.056,.012),(-.050,-.006)],.0064),k([(-.0355,-.010),(-.022,-.034),(-.021,-.061)],.0082),k([(-.0415,-.010),(-.049,-.036),(-.063,-.058)],.0082)])
    b=G([(.020,-.013),(.056,-.013),(.050,-.062),(.026,-.062)]).difference(U([W([(x,-.020),(x+dx,-.056)]).buffer(.0013,cap_style=2) for x,dx in((.0300,.0018),(.038,0),(.0460,-.0018))]))
    return [ring,O(-.029,.055).buffer(.0108,5 if L()<2 else 2),body,b,k([(.017,-.0065),(.059,-.0065)],.0042),A.rotate(G([(.013,.022),(.024,.024),(.026,.033),(.015,.034)]),12)]
@prop('bin_street','street_furniture',(.66,1.0,.44),mass=34,mat='plastic',knock=150,breaks=(5,'plastic'),notes='municipal litter bin of the district: dark green capsule hung on an axle between two posts; round mouth faces +z')
def f():
    P='paint_aged#28483d'; B='plastic_gloss#20483b'
    for x in(-.297,.297):
        cyl(P,.0275,-.03,.780,x,0,s=16,cap='top',b=.004); a,b=sorted((math.copysign(.206,x),x)); cyl(P,.0172,a,b,.715,0,axis='x',s=12,b=0,cap='none')
        if L()<2: lathe('concrete*0.8',[(.052,-.02),(.049,.004),(.029,.009)],14,x)
        if L()==0: screw('galv',x+math.copysign(.0275,x),.715,0,.010,'x',s=1 if x>0 else -1,hexa=True); tube(P,[(math.copysign(.2135,x),.715+.030*math.sin(t),.030*math.cos(t)) for t in np.linspace(0,2*PI,14,endpoint=False)],.0042,5,closed=True)
    n=np.array([0,.264,.9645]); q0=np.array([0,.82,.1825]); mouth=S.cyl((0,.819,.20),.0955,.165,ax=2); face=lambda P:(P-q0)@n
    def body(P): a=_pod(P); b=face(P); h=np.maximum(.030-np.abs(a-b),0)/.030; return np.maximum(a,b)+h*h*.0075
    inner=S.ell((0,.625,-.005),(.176,.325,.176)); hollow=S.u(mouth,inner,k=.02); F_=S.sub(body,hollow,k=.004)
    def dark(V): t=np.clip((-np.maximum(_pod(V),face(V))-.004)/.018,0,1)[:,None]; return np.ones((len(V),3))*(1-t)+t*.05
    sdf(B,F_,(-.235,.255,-.235),(.235,1.012,.235),.0075,3300,key='pod',vcf=dark)
    if L()<3:        # rolled lip round the mouth (the mouth plane leans back 15 degrees)
        t=np.linspace(0,2*PI,seg(36,12),endpoint=False); X=.0965*np.cos(t); Y=.819+.0965*np.sin(t); Z=q0[2]-(Y-.82)*n[1]/n[2]; Zp=np.sqrt(np.maximum(np.interp(Y,_PC[:,1],_PC[:,0])**2-X*X,0)); tube(B,np.c_[X,Y,np.minimum(Z,Zp)-.001],.0062,6,closed=True)
    zf=lambda x,y: np.sqrt(np.maximum(np.interp(y,_PC[:,1],_PC[:,0])**2-x*x,1e-6))
    stencil('paint_aged#e4e6e0',_tidy(),zf,(.0011,.0016,.004,.004)[L()],(0,.540))
    if L()<2:
        with at(.030,.700,.10,rz=24,rx=-35),keep(): lathe('paper#cfc8b8',[(0,0),(.024,0),(.031,.075),(.033,.077),(.030,.072),(.0,.070)],14)
        with at(-.045,.700,.085,ry=30,rz=20): box('paper#b9ad97',-.032,.032,-.012,.014,-.026,.026,.006)
    ccyl(.215,.27,1.0); ccyl(.03,0,.78,-.297); ccyl(.03,0,.78,.297)
@prop('bin_recycling','street_furniture',(1.44,1.38,.52),mass=78,mat='metal',knock=320,breaks=(6,'metal'))
def f():
    F_='paint_aged#4a5250'
    for x in(-.70,-.235,.235,.70): box(F_,x-.018,x+.018,0,1.30,-.23,-.19,.003); box(F_,x-.018,x+.018,0,1.02,.19,.23,.003); box(F_,x-.018,x+.018,1.0,1.04,-.19,.23,.003) if False else None; rod(F_,(x,1.02,.21),(x,1.30,-.05),.014,6)
    box(F_,-.72,.72,.08,.12,-.23,.23,.003); prism(F_,[(-.27,1.30),(-.27,1.325),(.02,1.385),(.27,1.31),(.27,1.29),(.02,1.36)],-.72,.72,'zy',b=.002)
    for i,(k,c) in enumerate((('bin_papel','#1f5ea8'),('bin_plast','#d7a81a'),('bin_vidrio','#2f7d42'))):
        x=(i-1)*.467; P='paint_aged'+c; box(P,x-.212,x+.212,.13,1.0,-.18,.20,.012); box(P,x-.205,x+.205,.16,.985,.20,.212,.005)
        if i==0: box('plastic#0a0a0a',x-.15,x+.15,.86,.90,.2125,.2135,0); box('galv',x-.158,x+.158,.90,.912,.212,.224,.002)
        else: cyl('plastic#0a0a0a',.075,.2125,.2135,x,.87,axis='z',s=24,b=0); lathe('galv',[(.075,.0),(.086,.0),(.086,.012),(.075,.012)],24,x,.87,.2125,axis='z')
        dq('a_stick:'+k,(x,.52,.2125),.30,.375); 
        if L()==0: cyl('chrome',.010,.212,.220,x+.16,.62,axis='z',s=10); [box(F_,x-.205,x-.185,y,y+.06,.205,.222,.002) for y in(.22,.76)]
    cbox(-.72,.72,0,1.38,-.25,.25)
@prop('dumpster','street_furniture',(1.6,1.32,1.06),mass=110,mat='plastic',knock=420,breaks=(6,'plastic'),nodes_doc='lid hinge')
def f():
    B='plastic_aged#2a5e3d'; ring=lambda w,d,y,r=.09: [(x,y,-z) for x,z in rrect(w,d,r,3)][::-1] if False else [(x,y,-z) for x,z in rrect(w,d,r,3)]
    loft(B,[ring(1.12,.78,.20,.06),ring(1.16,.82,.24,.08),ring(1.28,.92,.80,.10),ring(1.34,.97,1.10,.10)],True,False)
    loft(B,[ring(1.34,.97,1.10,.10),ring(1.45,1.05,1.10,.10),ring(1.46,1.06,1.13,.10),ring(1.45,1.05,1.155,.10),ring(1.30,.93,1.155,.09),ring(1.24,.88,.75,.08)],False,False,crease=30)
    if L()<2:
        for x in(-.42,-.14,.14,.42): box(B,x-.03,x+.03,.30,1.10,.40,.475,.012); box(B,x-.03,x+.03,.30,1.10,-.475,-.40,.012)
        for sx in(-1,1): tube('galv',[(sx*.66,1.02,.25),(sx*.76,1.02,.25),(sx*.76,1.02,-.25),(sx*.66,1.02,-.25)],.014,8,fil=.05); cyl('galv',.022,min(sx*.62,sx*.80),max(sx*.62,sx*.80),.86,0,axis='x',s=10)
    with node('lid',(0,1.16,-.50),type='hinge',axis='x',range=(0,100)):
        surf(B,lambda u,v:((u-.5)*1.46,1.165+.15*np.sin(np.clip(v,0,1)*PI)**.7*(1-.25*np.abs(2*u-1)**4),-.52+1.06*v),14,10,thick=.012,flip=True)
        if L()<2: [box(B,x-.02,x+.02,1.155,1.175,.52,.60,.006) for x in(-.4,.4)]; tube(B,[(-.4,1.165,.59),(.4,1.165,.59)],.014,8); [box(B,x-.012,x+.012,1.24,1.325,-.32,.30,.01) for x in(-.35,0,.35)] if False else None
        cyl('galv',.012,-.6,.6,1.165,-.525,axis='x',s=8)
    for x in(-.44,.44):
        for z in(-.28,.28): wheel('rubber','plastic#8a8d8c',.095,.045,x,.095,z,s=18); box('galv',x-.035,x+.035,.19,.215,z-.05,z+.05,.003); [box('galv',x+s*.03-.003,x+s*.03+.003,.09,.20,z-.02,z+.02,.001) for s in(-1,1)]
    if L()<2: dq('a_stick:emblem',(-.0,.68,.4605),.26,.26,(0,-.15,1),off=.006); tagtext('KUY!',-.278,.52,.4585,.085,'#e8e4da',rot=6)
    cbox(-.72,.72,0,1.3,-.52,.52)
@prop('trash_bags','street_furniture',(1.3,.62,.95),mass=26,mat='plastic',knock=60,breaks=(4,'plastic'))
def f():
    def bag(c,r,seed,col='#1c1d1f',tw=.0):
        rg=np.random.default_rng(seed); ks=rg.normal(size=(10,3))*rg.uniform(5,15,(10,1)); ph=rg.uniform(0,6.3,10); c=np.array(c,float); r=np.array(r,float); kn=c+[tw*.03,r[1]*1.02,.01]
        def wr(P):
            q=P-c; t=np.clip((q[:,1]+r[1]*.2)/(r[1]*1.2),0,1); a=np.arctan2(q[:,0]-tw*.02,q[:,2]); fold=np.abs(np.sin(a*4.5+2.2*np.sin(P@ks[0]*.35+ph[0])))**.6*.030*t**1.5+np.abs(np.sin(a*9+ph[1]+1.5*np.sin(q[:,1]*14)))*.012*t; cr_=sum((1-np.abs(np.sin(P@k+p)))**5*.011 for k,p in zip(ks,ph)); return fold+cr_-.012
        lumps=[S.ell(c+rg.uniform(-.35,.35,3)*r*[1,.5,1],r*rg.uniform(.62,.80)) for _ in range(4)]
        neck=S.cap(kn-[0,r[1]*.32,0],kn,.085,.022); ear=S.u(S.ell(kn+[.035,.055,.0],(.045,.055,.016)),S.ell(kn+[-.040,.045,.01],(.045,.045,.016)),k=.02)
        body=S.u(S.ell(c,r*[1,.94,1]),*lumps,neck,k=.09); f_=S.u(S.disp(S.sub(body,S.box((0,-.2,0),(3,.2,3)),k=.02),wr),ear,S.tor(kn,.024,.010),k=.012)
        sdf('plastic_gloss'+col,f_,c-r-[.1,.02,.1],c+np.array([r[0],r[1]*1.6,r[2]])+.1,.011,3000,key=f'b{seed}')
    bag((-.32,.23,.05),(.30,.26,.28),1); bag((.24,.22,-.08),(.28,.25,.30),2,'#18191c',1); bag((.02,.20,.34),(.25,.21,.22),3,'#1f3a63',-1); 
    box('cardboard',.38,.62,.0,.20,.10,.42,.003); dq('a_stick:fragil',(.50,.10,.4205),.13,.07) if L()<3 else None
    ccyl(.5,0,.5)
@prop('bollard_steel','street_furniture',(.205,.935,.205),mass=38,anchored=True,breaks=(2,'metal'),notes='municipal bollard: wide green steel tube with a groove below the rounded head, paint worn grey')
def f():
    m='paint_aged#53715f'; lathe(m,[(.0965,-.03),(.0965,.755),(.0885,.763),(.0885,.785),(.0965,.793),(.0965,.850),(.0945,.876),(.0875,.899),(.074,.917),(.053,.929),(.027,.9345),(0,.936)],28,crease=40)
    if L()<2: lathe('concrete*0.85',[(.142,-.02),(.138,.005),(.100,.013)],22); lathe('rust*0.8',[(.0972,.004),(.0972,.026)],28,g=False)
    ccyl(.098,0,.935)
@prop('bollard_concrete','street_furniture',(.36,.62,.36),mass=95,mat='stone',anchored=True,breaks=(4,'stone'))
def f(): lathe('concrete',[(.18,0),(.18,.05),(.165,.07),(.14,.09),(.135,.24),(.15,.27),(.15,.29),(.11,.315),(.105,.33)],28,crease=40); sphere('concrete',.165,0,.455,0,28); ccyl(.17,0,.62)
@prop('bike_rack','street_furniture',(1.9,.84,.62),mass=46,anchored=True,breaks=(4,'metal'))
def f():
    m='steel_brushed'
    for i in range(3):
        x=-.8+i*.8; tube(m,[(x,0,-.25),(x,.82,-.25),(x,.82,.25),(x,0,.25)],.024,12,fil=.16,fs=6); tube(m,[(x,.36,-.25),(x,.36,.25)],.012,8)
        for z in(-.25,.25): lathe('galv',[(.065,0),(.065,.008),(.026,.012)],16,x,0,z); [screw('galv',x+.046*math.cos(a),.008,z+.046*math.sin(a),.007,'y',hexa=True) for a in(0.6,2.2,3.7,5.3)]
        cbox(x-.03,x+.03,0,.84,-.28,.28)
@prop('bike_share_dock','street_furniture',(3.6,2.15,.85),mass=260,anchored=True,breaks=(7,'metal'),notes='totem + 4 docks along +x; dock heads at x=-0.55+0.75*i, wheel slot faces +z')
def f():
    T_='paint#0f8a7a'; box('paint#5a6062',-1.75,1.78,0,.05,-.25,.35,.008)
    box(T_,-1.72,-1.22,.05,2.12,-.12,.12,.02); dq('a_stick:bici',(-1.47,1.80,.1205),.42,.42); box('plastic#101214',-1.64,-1.30,1.02,1.40,.12,.135,.008); dq('em_screen:kiosk',(-1.47,1.21,.1355),.29,.33); dq('a_panel:poskeys',(-1.47,.90,.1205),.16,.15); box('plastic#222',-1.60,-1.34,.60,.72,.12,.15,.01); dq('a_street:guia',(-1.47,1.21,-.1205),.40,.49,'-z')
    for i in range(4):
        x=-.55+i*.75; prism(T_,[(-.10,.05),(.16,.05),(.22,.66),(.17,.80),(.02,.82),(-.06,.70)],x-.075,x+.075,'zy',b=.012); box('plastic#17191a',x-.022,x+.022,.38,.72,.16,.232,.006); cyl('em_led_green',.012,.80,.822,x+.03,.10,s=10,b=.002) if L()<2 else None
        if L()<2: tube('galv',[(x-.045,.05,.30),(x-.045,.30,.42),(x-.045,.05,.55)],.009,6,fil=.04); tube('galv',[(x+.045,.05,.30),(x+.045,.30,.42),(x+.045,.05,.55)],.009,6,fil=.04)
        cbox(x-.08,x+.08,0,.82,-.1,.24)
    cbox(-1.72,-1.22,0,2.12,-.12,.12); light((-1.47,1.21,.2),(.8,.95,1),120,(0,0,1),'point',mat='em_screen')
@prop('hydrant','street_furniture',(.42,.82,.36),mass=78,anchored=True,breaks=(3,'metal'),notes='burst -> water jet at [0,0.45,0]')
def f():
    m='paint_aged#b01f18'; y_='paint_aged#dfa519'
    lathe(m,[(0,0),(.17,0),(.17,.03),(.115,.035),(.105,.06),(.105,.10),(.15,.105),(.15,.13),(.10,.14),(.098,.52),(.13,.53),(.135,.555),(.12,.57)],28,crease=40); lathe(y_,[(.12,.57),(.122,.60),(.10,.68),(.05,.735),(.035,.74)],28); prism(y_,[(.034*math.cos(i*2*PI/5),.034*math.sin(i*2*PI/5)) for i in range(5)],.735,.80,'xz',b=.004)
    if L()==0: [screw('rust',.152*math.cos(a),.03,.152*math.sin(a),.012,'y',hexa=True) for a in np.arange(8)*PI/4]; [screw('rust',.134*math.cos(a),.13,.134*math.sin(a),.010,'y',hexa=True) for a in np.arange(8)*PI/4+.3]
    for ax,sg,r,y in(('z',1,.070,.40),('x',1,.052,.43),('x',-1,.052,.43)):
        with at(0,y,0,ry=0 if ax=='z' else sg*90):
            cyl(m,r*.9,.08,.15,axis='z',s=20); lathe(y_,[(r,.145),(r*1.1,.15),(r*1.1,.185),(r*.95,.20),(0,.20)],20,axis='z'); prism(y_,[(.018*math.cos(i*2*PI/5),.018*math.sin(i*2*PI/5)) for i in range(5)],.20,.225,'xy',b=.003)
            if L()==0: tube('rust',cr([(0,-r*1.1,.17),(.03,-r*1.6,.14),(.06,-r*1.3,.10)],4),.004,5)
    ccyl(.16,0,.78)
def lidprop(id,key,w,round_,fr='iron_cast'):
    @prop(id,'street_ground',(w+.12,.03,w+.12),mass=95,anchored=True,ground=False,notes='sits flush: top of frame at y=0.012; place at road height')
    def f():
        if round_:
            lathe(fr,[(w/2+.06,-.03),(w/2+.06,.008),(w/2+.055,.012),(w/2+.008,.012),(w/2+.004,.006),(w/2+.004,-.03)],40); a,(u0,v0,u1,v1)=rect('a_street:'+key); k=seg(40,12); V=[(0,.009,0)]+[(w/2*math.sin(2*PI*i/k),.009,w/2*math.cos(2*PI*i/k)) for i in range(k+1)]; emit(a,V,[(0,1,0)]*len(V),[(u0+(u1-u0)*(.5+x/w),v0+(v1-v0)*(.5+z/w)) for x,_,z in V],[(0,i,i+1) for i in range(1,k+1)],raw=True); 
            if L()<2: lathe('iron_cast*0.3',[(w/2+.0045,-.03),(w/2-.001,-.03),(w/2-.001,.0088)],k,g=False)
        else:
            h=w/2+.05; prism(fr,[(-h,-h),(h,-h),(h,h),(-h,h)],-.03,.012,'xz',b=.003,holes=[[(-w/2-.004,-w/2-.004),(w/2+.004,-w/2-.004),(w/2+.004,w/2+.004),(-w/2-.004,w/2+.004)]]); dq('a_street:'+key,(0,.0085,0),w,w,'+y',off=0); box('iron_cast*0.3',-w/2,w/2,-.03,.008,-w/2,w/2,0,skip='+y-y')
lidprop('manhole_round','manhole_r',.62,True); lidprop('manhole_square','manhole_s',.60,False)
@prop('storm_drain','street_ground',(.98,.10,.52),mass=70,anchored=True,ground=False,notes='kerb-side grate; frame top y=0.012, dark pit below to y=-0.10')
def f():
    prism('galv*0.7',[(-.49,-.26),(.49,-.26),(.49,.26),(-.49,.26)],-.05,.012,'xz',b=.003,holes=[[(-.44,-.21),(.44,-.21),(.44,.21),(-.44,.21)]])
    n=17 if L()<2 else 9
    for i in range(n): x=-.42+i*.84/(n-1); box('galv*0.7',x-.006*(17/n),x+.006*(17/n),-.035,.008,-.21,.21,.001)
    for z in(-.09,.09): box('galv*0.7',-.44,.44,-.03,.004,z-.006,z+.006,.001)
    box('soil*0.35',-.44,.44,-.10,-.10,-.21,.21,0,skip='-y+x-x+z-z') if False else dq('soil*0.35',(0,-.099,0),.88,.42,'+y'); [dq('concrete*0.35',c,w,.10,n_) for c,w,n_ in(((0,-.05,-.21),.88,'+z'),((0,-.05,.21),.88,'-z'),((-.44,-.05,0),.42,'+x'),((.44,-.05,0),.42,'-x'))]
@prop('telecom_cabinet','street_furniture',(1.25,1.45,.45),mass=150,anchored=True,breaks=(5,'metal'))
def f():
    m='paint_aged#a9b0a6'; box('concrete',-.66,.66,-.02,.12,-.25,.25,.01); box(m,-.60,.60,.12,1.34,-.20,.20,.008); prism(m,[(-.225,1.34),(.225,1.34),(.225,1.375),(0,1.425),(-.225,1.375)],-.625,.625,'zy',b=.004)
    for sx in(-1,1):
        x0,x1=(.006,.585) if sx>0 else (-.585,-.006); box(m,x0,x1,.16,1.31,.20,.216,.004)
        if L()<2: dq('a_panel:vent',((x0+x1)/2,1.18,.2165),.30,.12); dq('a_panel:vent',((x0+x1)/2,.27,.2165),.30,.12); [box(m,sx*.592-.008,sx*.592+.008,y,y+.09,.205,.226,.003) for y in(.28,.70,1.12)]
    if L()<2: box('chrome',.03,.055,.68,.82,.216,.240,.004); box('plastic#151515',.034,.051,.71,.80,.24,.252,.003)
    dq('a_stick:ondafon',(-.30,1.02,.2168),.34,.093); dq('a_panel:volt',(.42,1.03,.2168),.11,.10)
    if L()<2: tagtext('NBLNA',-.22,.60,.2166,.13,'#7a1f8a',rot=4); dq('a_stick:gasf1',(.30,.58,.2172),.17,.11,rot=-3); dq('a_stick:gasf2',(.42,.42,.2175),.16,.085,rot=5); dq('a_stick:gasf3',(-.46,.40,.2172),.12,.09,rot=-6); tagtext('KUY!',.6005,.8,0,.12,'#1a1c22',n='+x',rot=-5); dq('a_stick:fiesta',(-.6005,.80,.02),.20,.28,'-x')
    cbox(-.62,.62,0,1.42,-.22,.23)
@prop('electric_cabinet','street_furniture',(.8,1.75,.42),mass=130,anchored=True,breaks=(4,'metal'))
def f():
    m='paint_aged#7d8b86'; box('concrete',-.44,.44,-.02,.18,-.24,.24,.01); box(m,-.38,.38,.18,1.66,-.18,.18,.008); box(m,-.41,.41,1.66,1.70,-.21,.22,.006); box(m,-.36,.36,.22,1.62,.18,.198,.004)
    if L()<2: [cyl(m,.012,y,y+.10,-.366,.19,s=8) for y in(.35,.9,1.45)]; box('chrome',.27,.30,.86,1.02,.198,.222,.004); dq('a_panel:vent',(0,1.50,.1985),.40,.10); dq('a_panel:vent',(0,.33,.1985),.40,.10)
    dq('a_stick:peligro',(0,1.18,.1985),.30,.195); 
    if L()<2: dq('a_panel:serial',(-.18,.92,.1988),.12,.07); dq('a_stick:gasf2',(.05,.68,.199),.19,.10,rot=6); tagtext('NBLNA',-.3805,.9,0,.09,'#b3241c',n='-x',rot=7); dq('a_stick:gasf3',(-.16,.56,.199),.13,.10,rot=-8)
    cbox(-.41,.41,0,1.7,-.21,.22)
def shrub(w,h,d,y,n,size,cols,seed,x=0,z=0,p=3.4,core='#1d2b13',wild=.07):
    """loosely clipped shrub: cut-out twigs growing out of a lumpy rounded box, a second layer lying flat below them, dark inside"""
    g=np.random.default_rng(seed); A=np.array([d*h,d*h,w*d*1.25,w*h,w*h]); H=np.array([w/2,h/2,d/2])
    def skin(n):
        f=g.choice(5,n,p=A/A.sum()); ax=np.array([0,0,1,2,2])[f]; sg=np.array([1,-1,1,1,-1])[f]; q=g.uniform(-1,1,(n,3)); q[np.arange(n),ax]=sg; e=np.sum(np.abs(q)**p,1)**(1/p); U_=q/e[:,None]; b=1+wild*(np.sin(U_[:,0]*7.3+seed)*np.cos(U_[:,1]*5.1+U_[:,2]*4.+1.)+.6*np.sin(U_[:,0]*13+U_[:,2]*9-1.7*U_[:,1]*4)); N=np.sign(U_)*np.abs(U_)**(p-1)/H; return U_*H*b[:,None],N/np.linalg.norm(N,axis=1,keepdims=True)
    o=np.array([x,y+h/2,z]); cushion('leaf'+core,w*.70,h*.80,d*.66,x,y+h*.08,z,p=p,puff=.02,n=8)
    m=n*2//5; Q,N=skin(m); T=np.cross(N,g.normal(size=(m,3))); leaves('leaf',o+Q*.80-N*.01,T+N*.25+[0,.2,0],size*1.25,[c+'' for c in cols[1:4]],seed=seed+1,shape='twig')
    Q,N=skin(n); D=N*.75+g.normal(0,.40,(n,3))+[0,.42,0]; leaves('leaf',o+Q*(1-.13*g.uniform(0,1,n)**2)[:,None]-N*size*.72,D,size,cols,seed=seed,jit=.3,shape='twig')
@prop('planter_concrete','street_furniture',(1.20,1.06,.50),mass=310,mat='stone',anchored=True,lods=4,breaks=(6,'stone'),notes='cast concrete trough of the traffic-calmed streets: flange, two ribs, tapered body on two block feet, loosely clipped shrub')
def f():
    C_='concrete#dcdacd'; R_=lambda w,d,y,r=.012: ring4(w,y,r,1,d)
    loft(C_,[R_(1.060,.350,.052),R_(1.072,.360,.058),R_(1.133,.419,.318),R_(1.145,.431,.322),R_(1.151,.436,.334),R_(1.149,.434,.356),R_(1.141,.427,.361),R_(1.141,.427,.365),R_(1.157,.442,.369),R_(1.163,.447,.381),R_(1.161,.445,.403),R_(1.152,.438,.408),R_(1.152,.438,.413),R_(1.190,.474,.417),R_(1.200,.484,.424),R_(1.200,.484,.474),R_(1.192,.476,.482),R_(1.112,.396,.482),R_(1.104,.388,.474),R_(1.090,.376,.42)],True,False,crease=26) if L()<2 else loft(C_,[R_(1.06,.35,.052),R_(1.133,.419,.318),R_(1.155,.44,.41),R_(1.20,.484,.42),R_(1.20,.484,.482),R_(1.11,.394,.482),R_(1.09,.376,.42)],True,False,crease=26)
    for sx in(-1,1): prism('concrete#b9b4a6',[(-.135,-.01),(.135,-.01),(.150,.056),(-.150,.056)],sx*.385-.075,sx*.385+.075,'zy',b=.006)
    dq('soil',(0,.446,0),1.10,.385,'+y',off=0); g=np.random.default_rng(8)
    if L()<2: k=26; leaves('leaf',np.c_[g.uniform(-.52,.52,k),np.full(k,.452),g.uniform(-.17,.17,k)],np.c_[g.normal(size=k),g.uniform(0,.15,k),g.normal(size=k)],.050,('#8a7a3a','#6a5226','#a89a5a'),seed=2,shape='dry')
    for x,z in((-.34,.03),(-.10,-.04),(.16,.03),(.38,-.02)): tube('wood_ext#7a6c50',[(x,.42,z),(x+.03,.56,z+.02),(x-.02,.72,z)],.011,5)
    shrub(1.10,.585,.50,.452,880,.135,('#5b7f3c','#456b31','#77964a','#3a5a2a','#668a42'),5)
    cbox(-.60,.60,0,.482,-.242,.242); cbox(-.50,.50,.482,1.02,-.22,.22)
@prop('planter_round','street_furniture',(.95,1.35,.95),mass=280,mat='stone',anchored=True,breaks=(6,'stone'))
def f():
    lathe('concrete',[(0,0),(.26,0),(.28,.02),(.30,.06),(.40,.22),(.455,.42),(.475,.44),(.475,.50),(.46,.515),(.41,.515),(.40,.50),(.39,.45)],36,crease=40); lathe('soil',[(.395,.452),(.2,.47),(0,.475)][::1],24,g=False) if False else dq('soil',(0,.455,0),.70,.70,'+y')
    k=seg(24,8); V=[(0,.46,0)]+[(.40*math.sin(2*PI*i/k),.452,.40*math.cos(2*PI*i/k)) for i in range(k+1)]; emit('soil',V,[(0,1,0)]*len(V),[(x,z) for x,_,z in V],[(0,i,i+1) for i in range(1,k+1)])
    leafplant(0,.46,0,54,.80,.052,('#8aad84','#a3bf97','#73986f','#7fa877'),.985,.50,r0=.06); [leafplant(.27*math.cos(a),.455,.27*math.sin(a),9,.22,.05,('#66984a','#97b85f'),.5,.7) for a in np.arange(7)*2*PI/7]; ccyl(.46,0,.52)
def _pit(x,z):
    """0..1 grass density of the tree pit (smooth, deterministic)"""
    return np.clip(.48+.42*np.sin(x*6.1+1.3)*np.cos(z*5.3-.4)+.22*np.sin(x*13+z*11)+.35*(np.hypot(x,z)-.32),0,1)
@prop('tree_grate','street_ground',(1.2,.09,1.2),mass=85,mat='stone',anchored=True,ground=False,breaks=(3,'stone'),notes='tree pit of the sidewalks: flush concrete edging (top y=0.014), bare soil with grass tufts and fallen leaves; the trunk stands in the middle, any diameter up to 0.8 m')
def f():
    h=.6; i_=.495; q=[(-h,-h),(h,-h),(h,h),(-h,h)]; prism('concrete*0.92',q,-.06,.014,'xz',b=.006,holes=[[(-i_,-i_),(i_,-i_),(i_,i_),(-i_,i_)]])
    if L()<2:
        for a in range(4):
            with at(ry=90*a): box('concrete*0.45',-.0015,.0015,-.02,.0143,-h-.0003,-i_+.0003,0)
    Y=lambda x,z: -.012+.034*np.exp(-(x*x+z*z)/.11)+.007*np.sin(x*17+z*9)*np.cos(z*15-x*4)+.004*np.sin(x*41)*np.sin(z*37)
    f_=lambda u,v:((u-.5)*2*i_,Y((u-.5)*2*i_,(v-.5)*2*i_),(v-.5)*2*i_); vc=lambda u,v: (1-_pit((u-.5)*2*i_,(v-.5)*2*i_)[...,None]*.75)*np.array([1,1,1.])+_pit((u-.5)*2*i_,(v-.5)*2*i_)[...,None]*.75*np.array([1.,1.,.42])*(1.6 if L()>1 else 1.)
    surf('soil',f_,13,13,flip=True,vc=lambda u,v: np.clip(vc(u,v),0,1),mn=4)
    g=np.random.default_rng(11); n=620; c=g.uniform(-i_*.985,i_*.985,(n,2)); d=_pit(c[:,0],c[:,1]); c=c[(g.uniform(0,1,n)<d**1.1)&(np.hypot(c[:,0],c[:,1])>.15+.05*np.sin(np.arctan2(c[:,1],c[:,0])*3))]; m=5
    X=np.repeat(c,m,0)+g.normal(0,.020,(len(c)*m,2)); X=np.clip(X,-i_*.99,i_*.99); tufts(np.c_[X[:,0],Y(X[:,0],X[:,1])-.004,X[:,1]],.070,('#6f8f3a','#7f9c44','#5a7a30','#94984e','#6a8a3c'),4,w=.0046,lean=.95)
    if L()<2:       # clover and fallen leaves
        q=c[::3]+g.normal(0,.02,(len(c[::3]),2)); k=len(q); leaves('leaf',np.c_[q[:,0],Y(q[:,0],q[:,1])+.012,q[:,1]],np.c_[g.normal(size=k),g.uniform(.15,.8,k),g.normal(size=k)],.034,('#5f8a35','#4a742a','#7a9a45'),seed=5,shape='round')
        k=26; a=g.uniform(-.56,.56,(k,2)); on=np.maximum(np.abs(a[:,0]),np.abs(a[:,1]))>i_; y=np.where(on,.0165,Y(a[:,0],a[:,1])+.010); leaves('leaf',np.c_[a[:,0],y,a[:,1]],np.c_[g.normal(size=k),g.uniform(.0,.12,k),g.normal(size=k)],.060,('#9a7a3a','#7a5226','#b89a4a','#6a4a24','#8a8a3c'),seed=9,shape='dry')
@prop('tree_guard','street_furniture',(.62,1.7,.62),mass=28,anchored=True,breaks=(4,'metal'))
def f():
    n=12 if L()<3 else 8
    for y in(.06,.62,1.18,1.62): lathe(IR,[(.27,y),(.276,y),(.276,y+.03),(.27,y+.03),(.27,y)],24,crease=20,g=False)
    for i in range(n): a=2*PI*i/n; c,s=math.sin(a),math.cos(a); tube(IR,[(c*.273,0,s*.273),(c*.273,1.60,s*.273),(c*.31,1.70,s*.31)],.007,6,fil=.05)
    for i in range(4): a=PI/4+PI/2*i; box(IR,.27*math.sin(a)-.01,.27*math.sin(a)+.01,-.02,1.62,.27*math.cos(a)-.01,.27*math.cos(a)+.01,.001)
    ccyl(.28,0,1.65)
