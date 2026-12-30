"""Furniture that belongs to Parque Kennedy, Av. Larco and the Pardo median (ids beyond PROPS.md, modelled after looking at photographs of the place)."""
from kit import *
from parts import *
from props_01_lights import ring4,boot,strap,led_head,tarm,BLK
from props_02_street import tufts,leafplant
from props_16_leisure import blossom
SF='street_furniture'; BP='paint_aged#17191a'
def flowerbed(R,y,n,cols,seed,size=.045,h=.16,sq=None,leafc=('#5f8a3a','#7a9a48','#4a7430'),k=1.):
    """low bedding plants: leaf cards and blossoms on a dome (radius R, or box half-sizes sq)"""
    g=np.random.default_rng(seed); q=n*11; a=g.uniform(0,2*PI,q); r=np.sqrt(g.uniform(0,1,q)); 
    X,Z=(np.cos(a)*r*R,np.sin(a)*r*R) if sq is None else (g.uniform(-sq[0],sq[0],q),g.uniform(-sq[1],sq[1],q)); e=r if sq is None else np.maximum(np.abs(X)/sq[0],np.abs(Z)/sq[1]); Y=y+h*(1-e**3)*g.uniform(.30,1,q)+.015
    leaves('leaf',np.c_[X,Y-.02,Z],np.c_[X/max(R,.1)*.8+g.normal(0,.45,q),g.uniform(.0,.8,q),Z/max(R,.1)*.8+g.normal(0,.45,q)],.068,leafc,w=.62,seed=seed,shape='round')
    m=int(n*(1,.55,.25,0)[L()])
    for i in range(m):
        d=np.array([X[i]*.8/max(R,.1),.9,Z[i]*.8/max(R,.1)])+g.normal(0,.18,3); d/=np.linalg.norm(d); p=np.array([X[i],y+h*(1-e[i]**3)+.035+g.uniform(0,.03),Z[i]]); c=cols[i%len(cols)]
        blossom(p,d,size,c) if L()==0 else sphere('leaf'+c,size*(.8,.95,1.4)[L()],*p,6,sy=.55)
@prop('fence_park',SF,(2.0,1.02,.07),mass=38,anchored=True,lods=4,breaks=(4,'metal'),notes='2.0 m module along x of the low park fence: 16 planted bars with ball tips, one rail, one round post at x=-1.0; chain modules every 2.0 m and close a run with post_park')
def f():
    cyl(BP,.030,-.05,1.00,-1.0,0,s=14,cap='top',b=.003); lathe(BP,[(.030,.985),(.036,.988),(.036,1.004),(0,1.012)],14,-1.0)
    box(BP,-.972,.972,.868,.880,-.016,.016,.001)
    n=16; st=1 if L()<3 else 2
    for i in range(0,n,st):
        x=-1+2*(i+.62)/n; tube(BP,[(x,-.06,0),(x,.965,0)],.0062*(1 if st==1 else 2.),6 if L()<2 else 3,caps=False,g=False)
        if L()<2: sphere(BP,.0125,x,.972,0,8 if L()==0 else 5)
        elif L()==2: box(BP,x-.011,x+.011,.962,.984,-.011,.011,0)
    if L()<2: cyl('concrete*0.9',.075,-.03,.008,-1.0,0,s=14,b=.003)
    cbox(-1.03,1.0,0,.98,-.02,.02)
@prop('post_park',SF,(.07,1.02,.07),mass=9,anchored=True,breaks=(1,'metal'),notes='end post for fence_park runs')
def f(): cyl(BP,.030,-.05,1.00,0,0,s=14,cap='top',b=.003); lathe(BP,[(.030,.985),(.036,.988),(.036,1.004),(0,1.012)],14); cyl('concrete*0.9',.075,-.03,.008,0,0,s=14,b=.003); ccyl(.032,0,1.01)
@prop('chain_post',SF,(2.0,1.02,.14),mass=42,anchored=True,breaks=(2,'metal'),notes='2.0 m module along x: median post at x=-1.0 with copper ball finial and a hanging chain to the next post at x=+1.0')
def f():
    lathe(BP,[(.066,-.03),(.066,.03),(.044,.06),(.036,.09),(.036,.86),(.046,.875),(.046,.905),(.030,.915),(.026,.93)],16,-1.0,crease=40); sphere('brass*0.55',.045,-1.0,.968,0,16)
    if L()<2: lathe('concrete*0.9',[(.105,-.03),(.102,.006),(.05,.010)],16,-1.0)
    A=np.array([-.955,.84,0]); B=np.array([.955,.84,0]); sag=.24; n=46; P=lambda t: A+(B-A)*t-np.array([0,4*sag*t*(1-t),0])
    if L()==0:
        for i in range(n):
            t=(i+.5)/n; c=P(t); d=P(t+.01)-P(t-.01); d/=np.linalg.norm(d); w=np.array([0,0,1.]) if i%2 else np.cross(d,[0,0,1.]); l=.027; r=.0125
            Q=[c+d*l*math.cos(a)*(1.0)+w*r*math.sin(a) for a in np.linspace(0,2*PI,8,endpoint=False)]; tube(BP,Q,.0042,4,closed=True,g=False)
    else: tube(BP,[P(t) for t in np.linspace(0,1,seg(24,7))],.010,4,g=False)
    for sx in(-1,1): 
        if L()<2: tube(BP,[(sx*.962,.84,.0)]+[(sx*(.962-.016*math.sin(a)) if False else sx*.958+.014*math.cos(a),.842+.014*math.sin(a),0) for a in np.linspace(0,2*PI,8)],.0045,5) if sx<0 else None
    ccyl(.045,0,1.0,-1.0); cbox(-.96,.96,.55,.86,-.015,.015)
from shapely.geometry import LineString,Point,Polygon
from shapely.ops import unary_union
def pict(mat,geo,x,y,z,s,n='+z',t=.0012):
    """flat painted pictogram from shapely shapes (unit = s metres)"""
    if L()>2: return
    g=geo if hasattr(geo,'geoms') else unary_union([geo]); g=g.simplify((.004,.010,.022)[min(L(),2)])
    with at(x,y,z,ry={'+z':0,'-z':180,'+x':90,'-x':-90}[n]):
        for q in (g.geoms if hasattr(g,'geoms') else [g]): prism(mat,[(a*s,b*s) for a,b in q.exterior.coords[:-1]],0,t,b=0,holes=[[(a*s,b*s) for a,b in r.coords[:-1]] for r in q.interiors],ends='+',sides=False)
def litterman():
    st=lambda pts,w: LineString(pts).buffer(w/2); ring=Point(0,0).buffer(1.).difference(Point(0,0).buffer(.90))
    man=unary_union([Point(.24,.60).buffer(.115),st([(.24,.38),(.27,-.08)],.23),st([(.22,.36),(.02,.22),(-.17,.17)],.09),st([(.30,.36),(.42,.14),(.34,-.06)],.08),st([(.23,-.05),(.18,-.38),(.16,-.70)],.12),st([(.32,-.05),(.36,-.38),(.38,-.70)],.12),st([(.14,-.72),(.08,-.72)],.06),st([(.37,-.72),(.30,-.72)],.06)])
    can=Polygon([(-.52,-.08),(-.10,-.08),(-.16,-.74),(-.46,-.74)]).difference(unary_union([LineString([(-.40,-.16),(-.38,-.68)]).buffer(.022),LineString([(-.31,-.16),(-.31,-.68)]).buffer(.022),LineString([(-.22,-.16),(-.24,-.68)]).buffer(.022)])); lit=Polygon([(-.30,.13),(-.19,.10),(-.17,.0),(-.27,.02)])
    return unary_union([ring,man,can,lit])
@prop('bin_park',SF,(.76,1.10,.74),mass=390,mat='stone',anchored=True,breaks=(5,'stone'),notes='Parque Kennedy litter bin: two polished grey slabs with a black steel basket between them; open sides face +x/-x, pictogram on +z and -z')
def f():
    S_='concrete*0.55'
    for s in(-1,1):
        prism(S_,[(-.375,-.02),(.375,-.02),(.375,1.045),(.330,1.09),(-.330,1.09),(-.375,1.045)] if False else [(-.375,-.02),(.375,-.02),(.375,1.09),(-.375,1.09)],min(s*.25,s*.33),max(s*.25,s*.33),b=.006); pict('paint#ecebe6',litterman(),0,.66,s*.3302,.135,'+z' if s>0 else '-z')
        if L()==0: [screw('chrome',sx*.30,y,s*.33,.009,'z',s=s) for sx in(-1,1) for y in(.12,.98)]
    m='paint_aged#1a1c1e'; lathe(m,[(0,.20),(.195,.20),(.200,.205),(.200,.93),(.206,.935),(.206,.950),(.196,.952)],26); lathe('plastic#0b0c0c',[(.194,.95),(.190,.62),(0,.62)],22,g=False)
    if L()<2: [cyl('galv',.014,min(s*.196,s*.252),max(s*.196,s*.252),0,y,axis='z',s=8) for s in(-1,1) for y in(.42,.80)]
    if L()==0:
        t=np.linspace(0,2*PI,30,endpoint=False); w=.016*np.sin(t*6+.5)+.010*np.sin(t*11); loft('plastic_gloss#121314',[[((.2065+d)*math.sin(a),y+k*q,(.2065+d)*math.cos(a)) for a,q in zip(t,w)] for y,d,k in((.872,.004,1.),(.905,.007,.6),(.948,.004,.1),(.957,-.006,0),(.92,-.020,0))],False,False); lathe('paper#e6e0d2',[(0,.62),(.03,.62),(.041,.745)],14,.05,0,.03); dq('paper#cfc8b4',(-.06,.655,-.03),.16,.13,(.25,1,.15),rot=25)
    if L()<2: box('concrete*0.9',-.40,.40,-.03,.006,-.36,.36,.003)
    for s in(-1,1): cbox(-.375,.375,0,1.09,min(s*.25,s*.33),max(s*.25,s*.33))
    ccyl(.205,.2,.95)
@prop('bin_wheelie',SF,(.58,1.08,.72),mass=14,mat='plastic',knock=60,breaks=(4,'plastic'),notes='lime municipal wheelie bin with black lid; handle and wheels at -z; node lid (hinge x)')
def f():
    B='plastic_aged#b9c926'; K_='plastic_aged#191b1b'; r=lambda w,d,y,dz=0,q=.045: [(x,y,z+dz) for x,y,z in ring4(w,y,q,3,d)]
    loft(B,[r(.40,.42,.06,.02,.05),r(.42,.45,.075,.02,.05),r(.47,.54,.55,.01),r(.50,.60,.93,.0),r(.50,.60,.93,.0),r(.55,.65,.935,.0),r(.555,.655,.95,.0),r(.555,.655,.975,.0),r(.54,.64,.98,.0)],True,True,crease=35)
    if L()<2:
        for x in(-.13,.13): box(B,x-.012,x+.012,.16,.90,.245,.312,.004)
        box(B,-.20,.20,.86,.90,.26,.325,.005); tube(K_,[(-.20,.985,-.345),(-.20,.985,-.385),(.20,.985,-.385),(.20,.985,-.345)],.014,8,fil=.02); cyl('galv',.012,-.27,.27,.095,-.23,axis='x',s=8)
    for x in(-.262,.262): wheel('rubber',K_,.098,.05,x,.098,-.235,s=22)
    with node('lid',(0,.985,-.33),type='hinge',axis='x',range=(0,-270)):
        surf(K_,lambda u,v:((u-.5)*.565,.982+.075*(1-np.abs(2*u-1)**4)*np.sin(np.clip(v*.96+.04,0,1)*PI)**.6,-.335+.68*v),12,10,thick=.010,flip=True); box(K_,-.10,.10,.972,.990,.335,.372,.005) if L()<2 else None; cyl(K_,.013,-.24,.24,.988,-.335,axis='x',s=8)
    dq('a_stick:emblem',(0,.62,.2885),.20,.20,(0,-.09,1),off=.004)
    if L()<3: dq('a_stick:tag1',(-.2555,.60,.02),.18,.088,(-1,-.06,0),off=.002,rot=-4)
    if L()<2: text('paint#f2f1ec','07',.055,.0012,.0,.80,.2965,font='Barlow Condensed' if False else None)
    cbox(-.28,.28,0,1.05,-.33,.33)
@prop('block_kennedy',SF,(.95,.86,.95),mass=1650,mat='stone',anchored=True,breaks=(8,'stone'),seats=[dict(pos=[0,.86,.18],yaw=0),dict(pos=[0,.86,-.18],yaw=3.1416)],notes='washed salmon terrazzo cube that keeps cars out of the park paths; people sit on it')
def f():
    prism('granito',rrect(.93,.93,.022,2),-.02,.10,'xz',b=0); prism('granito',rrect(.95,.95,.028,2),.10,.86,'xz',b=.022)
    if L()<2: box('concrete*0.4',-.466,.466,.098,.104,-.466,.466,0)
    cbox(-.475,.475,0,.86,-.475,.475); sup(.86,-.42,.42,-.42,.42)
@prop('planter_terracotta',SF,(1.18,.95,1.18),mass=420,mat='ceramic',anchored=True,breaks=(9,'ceramic'),lods=4,notes='big rolled-rim terracotta bowl with bedding flowers')
def f():
    T_='concrete#ff9a55'; lathe(T_,[(0,-.01),(.40,-.01),(.415,.01),(.430,.06),(.470,.20),(.476,.205),(.476,.225),(.480,.235),(.515,.37),(.522,.375),(.522,.395),(.527,.405),(.545,.47),(.560,.475),(.585,.495),(.592,.525),(.585,.560),(.560,.582),(.530,.585),(.505,.565),(.500,.50)],40,crease=45)
    k=seg(28,8); V=[(0,.545,0)]+[(.505*math.sin(2*PI*i/k),.52,.505*math.cos(2*PI*i/k)) for i in range(k+1)]; emit('soil',V,[(0,1,0)]*len(V),[(x,z) for x,_,z in V],[(0,i,i+1) for i in range(1,k+1)])
    flowerbed(.50,.53,46,('#c8202e','#e8e4dc','#d83a6a'),7,.040,.20)
    ccyl(.56,0,.585)
def expo(front,back):
    W,H=1.25,1.003; y0=.92; F_='paint_aged#141516'
    for sx in(-1,1): box(F_,sx*.655-.02,sx*.655+.02,-.03,2.06,-.02,.02,.003); box('paint_aged#2c4a38',sx*.655-.027,sx*.655+.027,-.03,.42,-.027,.027,.003); box(F_,sx*.655-.02,sx*.655+.02,.0,.012,-.22,.22,.002); [rod(F_,(sx*.655,.30,0),(sx*.655,.012,q*.20),.008,6) for q in(-1,1)] if L()<2 else None
    box(F_,-.64,.64,y0-.03,y0,-.016,.016,.002); box(F_,-.64,.64,y0+H,y0+H+.03,-.016,.016,.002); prism(F_,[(-.12,2.035),(0,2.085),(.12,2.035),(.12,2.045),(0,2.097),(-.12,2.045)],-.70,.70,'zy',b=0)
    box('plastic#dcdad2',-.632,.632,y0,y0+H,-.006,.006,0)
    for s,k in((1,front),(-1,back)): dq('a_expo:'+k,(0,y0+H/2,s*.006),W,H,'+z' if s>0 else '-z',off=.0008)
    if L()==0:
        for sx in(-1,1):
            for y in(y0+.02,y0+H-.02):
                for s in(-1,1): screw('chrome',sx*.60,y,s*.0068,.008,'z',s=s)
    cbox(-.68,.68,.88,2.1,-.03,.03); cbox(-.68,-.63,0,.9,-.2,.2); cbox(.63,.68,0,.9,-.2,.2)
EX=dict(mass=46,mat='metal',knock=180,breaks=(4,'metal'))
@prop('expo_panel_a',SF,(1.42,2.10,.46),notes='outdoor photo exhibition panel: beach at sunrise (+z), sea cliff (-z)',**EX)
def f(): expo('orilla','acantilado')
@prop('expo_panel_b',SF,(1.42,2.10,.46),notes='outdoor photo exhibition panel: market still life (+z), title panel (-z)',**EX)
def f(): expo('mercado','titulo')
@prop('street_lamp_larco','street_lights',(1.5,8.4,2.6),mass=780,mat='stone',anchored=True,lods=4,breaks=(5,'metal'),notes='Av. Larco lamp: steel pole on a tall concrete pyramid, solar panel, LED head towards +z, two hanging flower baskets along x at 3.9 m')
def f():
    m='paint_aged#4a4f52'; loft('concrete*0.95',[ring4(.56,-.04,.02),ring4(.55,.12,.02),ring4(.47,.13,.02),ring4(.23,1.58,.015),ring4(.23,1.58,.015),ring4(.20,1.60,.01)],False,True,crease=30)
    octpole(m,.070,.046,1.59,8.15) if False else tube(m,[(0,1.59,0),(0,4.8,0),(0,8.10,0)],.07,16,rs=[.070,.058,.046],mn=6)
    if L()<2: lathe(m,[(.105,1.60),(.105,1.615),(.075,1.65)],16); lathe(m,[(.060,7.22),(.066,7.22),(.066,7.42),(.060,7.42)],16)
    tarm(m,[(0,7.30,.05),(0,7.46,.45),(0,7.56,.95),(0,7.60,1.45)],.030,.026)
    with at(0,7.60,1.42,rx=-3): led_head(.62,.28,.08,'paint#3a3f42',11000,(1,.90,.78))
    with at(0,8.10,0,rx=18): box('paint#2b2f33',-.34,.34,0,.034,-.50,.50,.004); box('glass_tint' if False else 'plastic_gloss#0c1220',-.325,.325,.034,.0362,-.485,.485,0); [box('alu',-.325,.325,.0362,.0366,z-.0015,z+.0015,0) for z in np.linspace(-.40,.40,9)] if L()==0 else None; [box('alu',x-.0015,x+.0015,.0362,.0366,-.485,.485,0) for x in(-.162,0,.162)] if L()==0 else None
    if L()<2: box('plastic_aged#c9cbc6',-.10,.10,6.55,6.95,-.20,-.055,.008)
    for s in(-1,1):
        tube(m,[(0,4.22,0),(s*.30,4.30,0),(s*.52,4.24,0)],.016,8,fil=.12); [rod(m,(s*.50,4.24,0),(s*.50+.20*math.cos(a),3.90,.20*math.sin(a)),.0035,4) for a in(.5,2.6,4.7)] if L()<2 else None
        lathe('wicker*0.7',[(0,3.68),(.10,3.69),(.18,3.76),(.225,3.90),(.232,3.905),(.222,3.905)],20,s*.50); 
        with at(s*.50): flowerbed(.21,3.88,26,(('#c8206a','#e23a86','#f2eee4') if s>0 else ('#d8242e','#f0c02a','#f2eee4')),9+s,.034,.17)
        with at(s*.50):
            g=np.random.default_rng(20+s); a=g.uniform(0,2*PI,90); leaves('leaf',np.c_[np.cos(a)*.225,3.90-g.uniform(0,.24,90),np.sin(a)*.225],np.c_[np.cos(a)*.5,-g.uniform(.4,1,90),np.sin(a)*.5],.060,('#6a8f3c','#88a850','#557a30'),w=.7,seed=3)
    if L()==0: dq('a_stick:emblem',(0,1.05,.166),.17,.17,(0,.082,1),off=.003)
    cbox(-.28,.28,0,.13,-.28,.28); cbox(-.20,.20,.13,1.0,-.20,.20); cbox(-.14,.14,1.0,1.6,-.14,.14); ccyl(.07,1.6,8.15); cbox(-.74,.74,3.66,4.2,-.24,.24)
