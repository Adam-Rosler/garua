"""Bulevar San Ramón (the former Calle de las Pizzas): the sun-and-shade roofs, ball lights, square parasols, terrace tables and the stele in its water basin.
Every canopy is its own model: bays, beams, sails and columns as measured on the municipal aerial photo (straightened crops, +-10 cm); heights from the shadows and from photographs (+-0.5 m).
Local frame: x along the street, z towards the south side, origin on the paving in the middle of the frame."""
from kit import *
from parts import *
from props_02_street import tufts,leafplant
from props_19_kennedy import flowerbed
PK='street_boulevard'; WH='paint#e9e6de'; SAIL='canvas#c3b096'; CANE=('#c9a97a','#b98f5e','#d8bf95','#a8553e','#8d6a45'); H=5.8; TOP=9.9
def prisms(mat,P,Q,r,cols,seed):
    """many thin three-sided rods P->Q in one part"""
    g=np.random.default_rng(seed); P=np.asarray(P,float); Q=np.asarray(Q,float); n=len(P); a=np.array([0,2.0944,4.18879]); d=np.c_[np.cos(a),np.zeros(3),np.sin(a)]
    V=np.concatenate([P[:,None]+d*r,Q[:,None]+d*r*.8],1).reshape(-1,3); N=np.tile(np.r_[d,d],(n,1)); o=np.arange(n)[:,None,None]*6; F=(o+np.array([[0,3,1],[1,3,4],[1,4,2],[2,4,5],[2,5,0],[0,5,3]])).reshape(-1,3)
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); bad=(fn*N[F].sum(1)).sum(1)<0; F[bad]=F[bad][:,[0,2,1]]; l=np.linalg.norm(Q-P,axis=1)
    uv=np.stack([np.tile([0,.02,.04]*2,(n,1)),np.concatenate([np.zeros((n,3)),np.repeat(l[:,None],3,1)],1)],-1).reshape(-1,2); c=np.array([srgb(x) for x in cols])[g.integers(0,len(cols),n)]*g.uniform(.8,1.15,(n,1))
    with keep(): emit(mat,V,N,uv,F,vc=np.clip(np.repeat(c,6,0),0,1))
def vines(x,z,r,y0,y1,seed,n=260):
    """leaf pattern painted on a white column: small flat leaves just above the surface"""
    if L()>1: return
    g=np.random.default_rng(seed); n=n if L()==0 else n//3; a=g.uniform(0,2*PI,n); y=y0+(y1-y0)*g.uniform(0,1,n); t=g.uniform(0,2*PI,n); s=(g.uniform(.022,.05,n)*(1 if L()==0 else 1.7))[:,None]
    N=np.c_[np.cos(a),np.zeros(n),np.sin(a)]; T=np.c_[-np.sin(a),np.zeros(n),np.cos(a)]; U=np.array([0,1.,0]); d=T*np.cos(t)[:,None]+U*np.sin(t)[:,None]; e=-T*np.sin(t)[:,None]+U*np.cos(t)[:,None]; C=np.c_[x+N[:,0]*(r+.0035),y,z+N[:,2]*(r+.0035)]
    V=np.stack([C-d*s,C+e*s*.32,C+d*s,C-e*s*.32],1).reshape(-1,3); o=np.arange(n)[:,None,None]*4; F=(o+np.array([[0,1,2],[0,2,3]])).reshape(-1,3); NN=np.repeat(N,4,0); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); b=(fn*NN[F[:,0]]).sum(1)<0; F[b]=F[b][:,[0,2,1]]
    c=np.array([srgb(q) for q in('#2f6b3c','#4c8a4a','#1f4f3a','#3a3f3c','#b0483a','#5d7f3a')])[g.choice(6,n,p=[.3,.25,.15,.15,.07,.08])]
    with keep(): emit('paint',V,NN,np.tile([(0,0),(.02,.02),(.04,0),(.02,-.02)],(n,1)),F,vc=np.repeat(c,4,0))
def bulbs(P,r=.036):
    P=np.asarray(P,float); k=(1,1,2,4)[L()]; P=P[::k]; q=r*(1,1.15,1.7,2.6)[L()]
    with keep():
        for p in P:
            if L()==0: sphere('em_warm',q,*p,6)
            else: lathe('em_warm',[(0,-q),(q,0),(0,q)],4,*p,crease=180,mn=3,g=False)
def column(x,z,seed,s):
    """mast on a concrete drum: thick painted part up to the frame, thinner white mast above it, flanged collar, climbing plant and two fern baskets"""
    lathe('concrete*0.8',[(.43,-.06),(.43,.17),(.41,.20),(.20,.205)],26,x,0,z,crease=40); cyl(WH,.165,.20,H-.42,x,z,s=22,cap='none'); lathe(WH,[(.21,.20),(.21,.27),(.165,.29)],20,x,0,z,crease=40)
    lathe(WH,[(.165,H-.46),(.245,H-.455),(.245,H-.42),(.17,H-.41)],22,x,0,z,crease=40); cyl(WH,.125,H-.42,TOP,x,z,s=16,cap='top')
    if L()==0: [screw('galv',x+.215*math.cos(a),H-.42,z+.215*math.sin(a),.012,'y',hexa=True) for a in np.arange(8)*PI/4]
    vines(x,z,.165,.4,H-.55,seed); ccyl(.42,0,.2,x,z); ccyl(.17,.2,TOP,x,z)
    g=np.random.default_rng(seed); n=430; y=.25+2.5*g.uniform(0,1,n)**.9; a=g.uniform(0,2*PI,n); R=(.10+.20*(1-y/3.2))*np.sqrt(g.uniform(.2,1,n)); cx,cz=x+.36*s,z+.02
    leaves('leaf',np.c_[cx+R*np.cos(a),y,cz+R*np.sin(a)],np.c_[np.cos(a),g.uniform(.1,.9,n),np.sin(a)],.20,('#3f6a30','#557f3a','#2f5527'),seed=seed,shape='twig')
    for k in(-1,1):
        px,pz=x+k*.33*.5,z-.30*k; 
        with at(px,2.75,pz): leafplant(0,.02,0,18,.62,.028,('#6d9a3c','#86ad4c','#547f30'),up=.35,curl=1.5,r0=.04); lathe('wood_walnut*0.7',[(.05,-.10),(.10,-.05),(.115,.03),(.095,.03)],10,crease=50)
        if L()<2: tube('steel_dark' if 'steel_dark' in mats.MAT else 'paint_aged#17191a',[(px,2.78,pz),(x+k*.12,3.35,z-.10*k)],.004,4,g=False)
import mats
def canopy(X,z0,zi,bot,masts,seed,canes=True):
    """X = beam positions along the street (n+1), z0 outer beam, zi inner beam above the columns, bot = far edge of every bay; z0 may lie on either side"""
    n=len(X)-1; sg=1 if bot[0]>zi else -1; bw,bh=.075,.12; B=lambda a,b,c,d: box(WH,min(a,b)-bw,max(a,b)+bw,H-bh,H+bh,min(c,d)-bw,max(c,d)+bw,.006)
    B(X[0],X[-1],z0,z0); B(X[0],X[-1],zi,zi)
    for i,x in enumerate(X): far=max((bot[j] for j in(i-1,i) if 0<=j<n),key=lambda v:v*sg); B(x,x,z0,far)
    for i in range(n): B(X[i],X[i+1],bot[i],bot[i])
    if L()<3:                                                                                      # slats between the two long beams
        m=int((X[-1]-X[0])/(.24 if L()<2 else .48)); [box(WH,x-.018,x+.018,H-.07,H+.05,min(z0,zi),max(z0,zi),0) for x in np.linspace(X[0],X[-1],m+1)[1:-1]]
    P=[];C0=[];C1=[]; g=np.random.default_rng(seed)
    for i in range(n):
        a,b=X[i]+bw,X[i+1]-bw; c,d=(zi+sg*bw,bot[i]-sg*bw); w,l=b-a,abs(d-c); cut=.055*w; ct=.05*l; sag=.30
        def pos(U,V,k=0.):                                                                       # tight at four corners, edges curved inwards
            e=4*V*(1-V); f=4*U*(1-U); u=.045+U*.91; v=.03+V*.94; x=a+w*(u+(.5-u)*2*.07*e); z=c+(d-c)*(v+(.5-v)*2*.055*f); return x,H-.02-sag*(e*f)**.8*.5-.10*f*(1-e)-k,z
        surf(SAIL,lambda U,V:pos(U,V),12,12,two=True,flip=sg<0,mn=4)
        if L()<2: [cable(WH,(x0,H,z1),q,.0,.006,4,2) for x0,z1,q in[(a,c,[float(t) for t in pos(0.,0.)]),(b,c,[float(t) for t in pos(1.,0.)]),(a,d,[float(t) for t in pos(0.,1.)]),(b,d,[float(t) for t in pos(1.,1.)])]]
        for U in(.02,.26,.5,.74,.98):
            m=max(4,int(l/.46)); V=(np.arange(m)+.5)/m; x,y,z=pos(np.full(m,U),V,.17); P+=list(np.c_[x,y,z])
            if L()<2: tube('rubber' if 'rubber' in mats.MAT else 'plastic_aged#171a1b',np.c_[x,y+.05,z],.004,3,g=False,caps=False)
        if canes:
            m=int(w*l*(17,7,3,0)[L()]); U,V=g.uniform(.01,.99,m),g.uniform(.01,.99,m); U=np.round(U*13)/13; x,y,z=pos(U,V,.03); e=np.maximum(np.abs(2*U-1),np.abs(2*V-1)); q=y-(.45+.75*e**3)*g.uniform(.75,1.2,m); C0+=list(np.c_[x,y,z]); C1+=list(np.c_[x+g.normal(0,.015,m),q,z+g.normal(0,.015,m)])
        light(((a+b)/2,H-.75,(c+d)/2),(1,.80,.56),2600,(0,-1,0),'point',360,mat='em_warm')
    if C0: prisms('wood_light',C0,C1,(.0085,.0125,.022,0)[L()],CANE,seed)
    bulbs(P)
    for j,(x,z) in enumerate(masts):
        column(x,z,seed+j,1 if j%2 else -1)
        if L()<3:
            for (u,v) in{(X[0],z0),(X[-1],z0),(X[0],bot[0]),(X[-1],bot[-1]),*((X[k],bot[min(k,n-1)]) for k in range(1,n))}:
                if len(masts)==1 or abs(u-x)<=abs(u-masts[1-j][0])+.01: rod('galv',(x,TOP-.12,z),(u,H+bh,v),.009 if L()<2 else .014,4,caps=False,mn=3)
    for q in((X[0],X[-1],z0,z0),(X[0],X[-1],zi,zi),*((x,x,z0,bot[min(i,n-1)]) for i,x in enumerate(X))): cbox(min(q[0],q[1])-bw,max(q[0],q[1])+bw,H-bh,H+bh,min(q[2],q[3])-bw,max(q[2],q[3])+bw)
CAN=dict(bellavista=dict(X=(-6.0,-1.95,2.2,6.15),z0=-3.0,zi=-2.35,bot=(3.2,1.8,3.1),masts=((-1.95,-2.35),(2.2,-2.35))),
 patio=dict(X=(-6.1,-2.15,2.1,5.95),z0=-3.1,zi=-2.45,bot=(1.85,3.0,1.85),masts=((-2.15,-2.45),(2.1,-2.45))),
 cruce=dict(X=(-7.15,-2.5,2.4,6.95),z0=-3.55,zi=-2.5,bot=(3.7,3.7,3.7),masts=((-2.5,-2.5),(2.4,-2.5))),
 diagonal=dict(X=(-6.05,-2.2,2.0,5.95),z0=-3.3,zi=-2.35,bot=(4.9,4.9,4.9),masts=((-2.2,-2.35),(2.0,-2.35))),
 figari_n=dict(X=(-4.35,-.45,4.35),z0=2.8,zi=2.1,bot=(-2.1,-2.1),masts=((-.45,2.1),)),
 figari_s=dict(X=(-4.5,.35,4.5),z0=2.7,zi=2.02,bot=(-2.15,-2.15),masts=((.35,2.02),)))
for _i,(_n,_c) in enumerate(CAN.items()):
    _w=_c['X'][-1]-_c['X'][0]; _z=[_c['z0'],*_c['bot']]
    prop('canopy_ramon_'+_n,PK,(_w,10.,max(_z)-min(_z)),mass=4200,anchored=True,lods=4,breaks=(12,'metal'),seed='ramon'+_n,notes='sun roof of the Bulevar San Ramon, frame at 5.8 m, masts 9.9 m; hanging canes as on photographs of Dec 2021 and Feb 2023')(lambda c=_c,i=_i: canopy(**c,seed=70+7*i))
def ball(x,y,z,r):
    if L()<2: sphere('canvas#f1ede2',r,x,y,z,12 if L()==0 else 8); [tube(WH,[(x+r*1.01*math.cos(t)*math.cos(a),y+r*1.01*math.sin(t),z+r*1.01*math.cos(t)*math.sin(a)) for t in np.linspace(0,2*PI,14,endpoint=False)],.006,3,closed=True,g=False) for a in((0,1.05,2.1) if L()==0 else ())]
    else: lathe('canvas#f1ede2',[(0,-r),(r*.95,0),(0,r)],5,x,y,z,crease=180,mn=4,g=False)
def balls(P,ends,seed):
    """wicker balls on wires between two canopies: P measured (x,z), ends = the x of both frames"""
    g=np.random.default_rng(seed); P=sorted(P,key=lambda p:p[1]); rows=[]
    for p in P:
        r=next((q for q in rows if abs(np.mean([t[1] for t in q])-p[1])<.45),None); (r.append(p) if r else rows.append([p]))
    with keep():
        for r in rows:
            r=sorted(r); z=float(np.mean([t[1] for t in r])); W=[(ends[0],H,z),*((x,H-.10,q) for x,q in r),(ends[1],H,z)]
            if L()<3: tube('plastic_aged#171a1b',W,.004 if L()<2 else .008,3,g=False,caps=False)
            for x,q in r: s=.19+.05*g.uniform(-1,1); ball(x,H-.10-s,q,s)
    for x in(np.linspace(*ends,4)[1:-1] if ends[1]-ends[0]>4 else [sum(ends)/2]): light((float(x),H-.4,0),(1,.90,.76),1100,(0,-1,0),'point',360)
import json as _json
for _n,_g in _json.load(open(HERE+'/sanramon_balls.json')).items():
    _xs=[p[0] for p in _g['p']]; _zs=[p[1] for p in _g['p']]
    prop('balls_ramon_'+_n,PK,(_g['ends'][1]-_g['ends'][0],.7,max(_zs)-min(_zs)+.5),mass=30,anchored=True,lods=4,breaks=(6,'fabric'),notes='ball lights on wires at 5.7 m, every ball where the aerial photo shows it; origin on the paving')(lambda g=_g,s=len(_n): balls(g['p'],g['ends'],s))
@prop('parasol_ramon',PK,(3.05,2.95,3.05),mass=95,mat='fabric',anchored=True,lods=4,breaks=(5,'fabric'),notes='square tan terrace parasol, post on the street side (+z), timber arm to the crown')
def f():
    T='canvas#b79c78'; h,e,w=2.88,2.33,1.52
    for k in range(4):
        with at(ry=90*k): surf(T,lambda U,V:((2*U-1)*w*V,h-(h-e)*V-.05*np.sin(PI*V)*(1-.4*np.abs(2*U-1)),w*V),6,5,two=True,mn=2); surf(T,lambda U,V:((2*U-1)*w,e-.20*V-.012*np.cos(U*PI*10),w+.004+.012*V),10,1,two=True,mn=2)
        if L()<3: 
            with at(ry=90*k): rod('alu' if 'alu' in mats.MAT else 'steel_smooth',(0,h-.05,0),(w*.985,e-.012,w*.985),.012,5,caps=False)
    B='paint_aged#1b1c1d'; sqtube(B,[(0,.05,1.60),(0,2.62,1.60)],.075,.075); box('concrete*0.75',-.38,.38,0,.10,1.28,1.92,.01)
    sqtube('wood_cedar',[(0,1.35,1.60),(0,2.72,.02)],.055,.085); sqtube('wood_cedar',[(0,2.60,1.60),(0,2.84,.0)],.05,.07); cyl(B,.05,2.70,2.94,s=10); ccyl(.05,0,2.6,0,1.6); cbox(-.38,.38,0,.1,1.28,1.92)
def chair(x,z,ry):
    """black pressed-steel cafe chair"""
    B='paint_aged#1c1d1f'
    with at(x,0,z,ry=ry):
        box(B,-.18,.18,.435,.455,-.18,.18,.008); [rod(B,(sx*.16,.44,sz*.16),(sx*.215,0,sz*.215),.013,5) for sx in(-1,1) for sz in(-1,1)]
        tube(B,[(-.165,.45,-.17),(-.185,.80,-.24),(-.12,.86,-.255),(.12,.86,-.255),(.185,.80,-.24),(.165,.45,-.17)],.012,5,fil=.05,fs=3)
        if L()<3: box(B,-.045,.045,.45,.85,-.235,-.222,.003); 
@prop('mesa_ramon',PK,(1.75,.88,1.75),mass=64,mat='wood',anchored=True,lods=4,breaks=(6,'wood'),seats=[dict(pos=[0,.45,.66],yaw=180),dict(pos=[0,.45,-.66],yaw=0),dict(pos=[.66,.45,0],yaw=-90),dict(pos=[-.66,.45,0],yaw=90)],notes='terrace table for four: dark timber top, black steel chairs')
def f():
    W='wood_walnut*0.75'; [box(W,-.40+.16*i+.002,-.24+.16*i-.002,.715,.75,-.40,.40,.003) for i in range(5)]; box('paint_aged#1c1d1f',-.035,.035,.03,.715,-.035,.035,.003); [box('paint_aged#1c1d1f',*q,.004) for q in((-.30,.30,0,.03,-.04,.04),(-.04,.04,0,.03,-.30,.30),(-.32,.32,.69,.715,-.03,.03))]
    if L()==0: box('chrome',-.05,.05,.75,.84,-.03,.03,.004); cyl('glass_bottle#7a3a1c',.026,.75,.90,.11,.03,s=10); cyl('ceramic' if 'ceramic' in mats.MAT else WH,.035,.75,.79,-.12,.05,s=12)
    for x,z,r in((0,.66,180),(0,-.66,0),(.66,0,-90),(-.66,0,90)): chair(x,z,r)
    cbox(-.4,.4,0,.75,-.4,.4); [cbox(x-.2,x+.2,0,.46,z-.2,z+.2) for x,z in((0,.66),(0,-.66),(.66,0),(-.66,0))]
@prop('estela_ramon',PK,(2.75,2.95,2.45),mass=3800,mat='metal',anchored=True,lods=4,breaks=(8,'metal'),notes='steel stele of the boulevard in a low basin, planters with red geraniums round it')
def f():
    G='concrete*0.42'; box(G,-.92,.92,-.06,.34,-.76,.76,.015); box('concrete*0.30',-1.0,1.0,.34,.40,-.84,.84,.01); box('water',-.86,.86,.40,.412,-.70,.70,0)
    S='steel_brushed' if 'steel_brushed' in mats.MAT else 'steel_smooth'; box(S,-.45,.45,.40,2.95,-.13,.13,.012); [box('steel_brushed*0.95',-.36,.36,.55,2.80,s*.1305-.002,s*.1305+.002,0) for s in(-1,1)]
    for s in(1,-1):
        with at(ry=0 if s>0 else 180):
            if L()<2: text('paint#2c3034','CALLE',.10,.004,0,2.30,.134); text('paint#2c3034','SAN RAMÓN',.080,.004,0,2.12,.134); [box('paint#4b5054',-.27,.27*(.55 if i%4==3 else 1),1.90-.07*i,1.912-.07*i,.1325,.1345,0) for i in range(11)]
    for x,z,a,b in((0,1.03,.66,.17),(0,-1.03,.66,.17),(1.17,0,.17,.80),(-1.17,0,.17,.80)):
        box('concrete*0.62',x-a-.03,x+a+.03,-.05,.40,z-b-.03,z+b+.03,.012); box('soil' if 'soil' in mats.MAT else 'concrete*0.2',x-a,x+a,.395,.405,z-b,z+b,0)
        with at(x,.38,z): flowerbed(max(a,b),0,26 if L()<1 else 14,('#c8202a','#d8303a','#b01822'),int(50+x*10+z*3),.05,.24,sq=(a*.95,b*.9))
        cbox(x-a-.03,x+a+.03,0,.55,z-b-.03,z+b+.03)
    cbox(-1,1,0,.4,-.84,.84); cbox(-.45,.45,.4,2.95,-.13,.13); light((0,.6,.55),(.80,.92,1),500,(0,1,-.4),'spot',70)
@prop('jardinera_ramon',PK,(2.0,.62,2.0),mass=900,mat='stone',anchored=True,lods=4,breaks=(6,'stone'),notes='low splayed concrete planter round the trunk of a street tree; open middle')
def f():
    n=6; lathe('concrete*0.72',[(.70,.0),(.70,.02),(.98,.36),(.98,.42),(.86,.42),(.84,.36),(.55,.34)],n,crease=20,mn=6); lathe('soil' if 'soil' in mats.MAT else 'concrete*0.2',[(.86,.36),(.16,.40)],n,crease=20,mn=6)
    g=np.random.default_rng(3); m=420; a=g.uniform(0,2*PI,m); r=.25+.55*np.sqrt(g.uniform(0,1,m)); tufts(np.c_[r*np.cos(a),np.full(m,.36),r*np.sin(a)],.27,('#7f9a45','#5f8038','#9aae58'),4,.012,.7); ccyl(.92,0,.42)
@prop('maceta_ramon',PK,(.62,1.35,.62),mass=85,mat='stone',anchored=True,lods=4,breaks=(4,'stone'),notes='square tapered terrace pot, pale concrete with a black rim, variegated plant')
def f():
    loft('concrete*1.05',[[(x*s,y,z*s) for x,z in((-1,1),(1,1),(1,-1),(-1,-1))] for s,y in((.29,0),(.215,.42))]); box('paint_aged#1b1c1d',-.225,.225,.42,.62,-.225,.225,.006); box('soil' if 'soil' in mats.MAT else 'concrete*0.2',-.2,.2,.60,.622,-.2,.2,0)
    leafplant(0,.60,0,26,.62,.085,('#5b7f35','#a7a048','#8f3a34','#6f9440'),up=.96,curl=.7); cbox(-.25,.25,0,.62,-.25,.25)
