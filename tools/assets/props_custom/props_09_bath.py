from kit import *
from parts import *
import goods
BT='bathroom'; RB=['bath']; PC_='porcelain#f3f3f0'; CH='chrome'; TW='terry'
def egg(w,zb,zf,y,zc=0,p=2.35,n=36):
    """egg shaped ring (x,y,z), widest at zc, counter-clockwise from above"""
    n=seg(n,8); a=np.arange(n)*2*PI/n; c,s=np.cos(a),np.sin(a); f=lambda v: np.sign(v)*np.abs(v)**(2/p); return np.c_[w/2*f(c),np.full(n,y),zc-np.where(s>0,(zc-zb)*np.abs(s)**(2/p),-(zf-zc)*np.abs(s)**(2/2.05))]
def towel(mat,x0,x1,y,z,r,l1,l2,th=.007,node_=None,rows=8):
    """towel folded over a horizontal bar (radius r): front length l1, back length l2"""
    n=seg(7,3); a=np.linspace(0,180,n); P=[(z+r+th/2,y-l1)]+[(z+r+th/2,y-l1*(1-k)) for k in np.linspace(.15,.95,seg(rows,2))]+[(z+(r+th/2)*math.cos(math.radians(t)),y+(r+th/2)*math.sin(math.radians(t))) for t in a]+[(z-r-th/2,y-l2*k) for k in np.linspace(.1,1,seg(5,2))]
    P=np.array(P); j=rng(); ph=j.uniform(0,6)
    def fn(u,v):
        i=v*(len(P)-1); k=np.clip(i.astype(int),0,len(P)-2); f=(i-k); q=P[k]*(1-f[...,None])+P[k+1]*f[...,None]; d=np.clip((y-q[...,1])/max(l1,.01),0,1); return x0+(x1-x0)*u+.004*np.sin(q[...,1]*31+ph)*d,q[...,1]+.004*np.sin(u*7+ph)*d,q[...,0]+.006*np.sin(u*9+ph)*d*np.sign(q[...,0]-z)
    surf(mat,fn,6,len(P)-1,thick=th,mn=2 if L()==0 else len(P)-1)
def roll(x,y,z,r=.055,w=.10,axis='x',hang=0):
    lathe('paper#f6f4ee',[(.021,-w/2),(r,-w/2),(r,w/2),(.021,w/2)],22,x if axis=='x' else x,y,z,axis=axis,crease=30); lathe('cardboard',[(.0195,w/2),(.0195,-w/2)],14,x,y,z,axis=axis,g=False)
    if hang: box('paper#f6f4ee',x-w/2,x+w/2,y-hang,y,z+r-.001,z+r+.0004,0)
@prop('toilet',BT,(.40,.80,.68),mass=34,mat='ceramic',cat='bath',rooms=RB,anchored=True,breaks=(6,'ceramic'),seats=[dict(pos=[0,.43,.06],yaw=0)],lods=4,notes='nodes lid, seat (hinge x, open = -95)')
def f():
    R=[(.215,-.24,.15,0,-.03),(.215,-.24,.15,.018,-.03),(.195,-.23,.125,.09,-.03),(.205,-.235,.14,.17,-.02),(.265,-.25,.215,.26,.0),(.335,-.27,.285,.335,.04),(.365,-.28,.315,.375,.05),(.370,-.28,.32,.395,.05),(.362,-.275,.313,.404,.05)]; I=[(.275,-.13,.265,.404,.06),(.262,-.12,.255,.392,.06),(.245,-.11,.235,.33,.06),(.20,-.07,.19,.26,.06),(.12,-.02,.12,.205,.05),(.05,.01,.07,.18,.045)]
    loft(PC_,[egg(w,b,f_,y,c) for w,b,f_,y,c in R+I],False,True,crease=35); lathe('water',[(.075,.232),(0,.232)][::-1] if False else [(.085,.236),(0,.236)],16,0,0,.05,g=False) if L()<2 else None
    # tank
    T=lambda w,d,y,z,r=.03: [(x,y,z-q) for x,q in rrect(w,d,r,4)]
    loft(PC_,[T(.30,.15,.385,-.235,.04),T(.345,.165,.43,-.235),T(.365,.175,.60,-.235),T(.375,.180,.735,-.235)],True,False); loft(PC_,[T(.375,.18,.735,-.235),T(.392,.196,.738,-.235),T(.394,.198,.752,-.235),T(.384,.188,.764,-.235),T(.30,.11,.770,-.235)],True,True,crease=40)
    lathe(CH,[(.024,.768),(.024,.773),(.021,.776),(0,.776)],20,0,0,-.235); box('metal_dark',-.0006,.0006,.776,.7763,-.255,-.215,0) if L()==0 else None
    box(PC_,-.10,.10,.36,.40,-.29,-.20,.012,bs=2)
    # seat + lid
    ST='plastic_gloss#f4f4f1'; O=lambda k,dz=0: [(p[0],p[2]) for p in egg(.372*k,-.155,.325*k+dz,0,.05)][::-1]
    with node('seat',(0,.418,-.165),type='hinge',axis='x',range=(0,-95)): prism(ST,O(1.0),.408,.424,'xz',b=.005,holes=[[(p[0],p[2]) for p in egg(.225,-.075,.245,0,.055)][::-1]]); [cyl('plastic_gloss#f4f4f1',.011,s*.075-.022,s*.075+.022,.418,-.168,axis='x',s=12) for s in(-1,1)]
    with node('lid',(0,.426,-.165),type='hinge',axis='x',range=(0,-100)): loft(ST,[np.array(egg(.376*k,-.165,.33*k2,y,.05)) for k,k2,y in((1,1,.426),(1.01,1.005,.430),(1.01,1.005,.440),(.98,.985,.447),(.6,.7,.4495))],True,True,crease=50)
    [lathe('plastic_gloss#f4f4f1',[(.012,.012),(.012,.024),(.008,.030),(0,.031)],12,s*.118,0,-.05) for s in(-1,1)] if L()<2 else None
    if L()<2: tube('steel_brushed',cr([(-.13,.44,-.24),(-.18,.36,-.25),(-.20,.24,-.28),(-.20,.17,-.31)],4),.005,6,g=False); cyl(CH,.013,-.335,-.29,-.20,.17,axis='z',s=12); cyl(CH,.024,-.338,-.333,-.20,.17,axis='z',s=16); cyl(CH,.008,.17,.195,-.20,-.31,s=8)
    cbox(-.19,.19,0,.41,-.28,.32); cbox(-.19,.19,.40,.77,-.335,-.14); sup(.771,-.17,.17,-.31,-.16)
@prop('urinal',BT,(.36,.62,.33),mount='wall',mass=17,mat='ceramic',cat='bath',rooms=['bath_public'],breaks=(5,'ceramic'),notes='public restrooms; origin at the centre of the back plate')
def f():
    q=lambda w,d,y,r: [(x,y,d/2-z) for x,z in rrect(w,d,r,5)]
    O=[q(.10,.10,-.31,.03),q(.22,.20,-.28,.06),q(.32,.30,-.20,.10),q(.345,.325,-.12,.12)]
    f_=S.sub(S.u(S.ell((0,-.14,.10),(.175,.17,.20)),S.box((0,.09,.05),(.165,.21,.075),.045),S.box((0,-.06,.07),(.165,.10,.09),.05),k=.05),S.ell((0,-.02,.16),(.135,.20,.125)),S.ell((0,.05,.20),(.13,.24,.13)),S.box((0,0,-.10),(.4,.5,.10)),k=.012)
    sdf(PC_,f_,(-.2,-.33,-.01),(.2,.32,.34),.008,1800,key='u'); lathe('metal_dark',[(.022,-.171),(0,-.170)],14,0,0,.12) if L()<2 else None; cyl(CH,.013,.29,.36,0,.06,s=12); lathe(CH,[(.022,.355),(.024,.36),(.024,.385),(.016,.392),(0,.392)],16,0,0,.06); cyl(CH,.012,0,.06,0,.37,axis='z',s=10)
@prop('washbasin',BT,(.56,1.04,.46),mass=24,mat='ceramic',cat='bath',rooms=RB,anchored=True,breaks=(6,'ceramic'),lods=4,notes='pedestal basin, wall behind at z=-.23; water origin in `water`')
def f():
    K().info['water']=[0,.94,-.03]; T=lambda w,d,y,z,r: [(x,y,z-q) for x,q in rrect(w,d,r,7)]
    loft(PC_,[T(.20,.20,.64,-.04,.08),T(.40,.33,.72,-.05,.12),T(.53,.43,.80,-.012,.15),T(.555,.455,.835,-.003,.16),T(.555,.455,.850,-.003,.16),T(.545,.445,.858,-.003,.155),T(.42,.285,.857,.035,.125),T(.40,.265,.845,.035,.12),T(.36,.23,.77,.035,.11),T(.24,.15,.715,.03,.07),T(.08,.06,.700,.03,.028)],True,True,crease=38)
    loft(PC_,[T(.21,.19,0,-.06,.06),T(.21,.19,.02,-.06,.06),T(.165,.15,.09,-.06,.055),T(.15,.14,.35,-.06,.05),T(.175,.16,.58,-.06,.06),T(.22,.20,.68,-.05,.08)],True,False)
    lathe(CH,[(.022,.7015),(.020,.705),(.008,.7035),(0,.7035)],16,0,0,.03)
    with at(0,.856,-.155): # single-lever mixer
        lathe(CH,[(.026,0),(.026,.004),(.021,.008),(.020,.085),(.018,.095)],20); tube(CH,[(0,.055,0),(0,.068,.06),(0,.062,.125)],.0125,12,fil=.02); lathe(CH,[(.020,.094),(.021,.10),(.019,.125),(.010,.132),(0,.133)],20); tube(CH,[(0,.125,-.004),(0,.145,.05)],sec=rrect(.017,.006,.003,2),up=(0,1,0)); cyl('metal_dark',.008,.0445,.0475,0,.122,s=10,b=0) if L()==0 else None
    if L()<2: cb('soap' if False else 'plastic_gloss#d9b8c8',.19,.857,-.13,.07,.022,.045,.010,bs=2); cyl(CH,.006,.42,.62,-.10,-.20,s=8); tube('steel_brushed',cr([(-.10,.62,-.20),(-.07,.68,-.17),(-.03,.72,-.14)],3),.005,6,g=False)
    cbox(-.27,.27,.66,.86,-.23,.225); ccyl(.10,0,.7,0,-.06)
@prop('vanity',BT,(.82,1.08,.50),mass=46,mat='wood',cat='bath',rooms=RB,anchored=True,breaks=(7,'wood'),lods=4,tint=dict(material='wood_oak',palette=['#ffffff','#7a5a3c','#e9e4da','#4a5a5e']),notes='water origin in `water`')
def f():
    W_='wood_oak'; K().info['water']=[0,.98,.05]; box(W_,-.40,.40,.18,.80,-.24,.22,.002,grain='x'); [cyl('metal_dark',.014,0,.18,sx*.36,sz*.19-.01,s=12) for sx in(-1,1) for sz in(-1,1)]
    prism('marble',[(-.41,-.25),(.41,-.25),(.41,.25),(-.41,.25)],.80,.83,'xz',b=.003,holes=[circ(.17,28,0,.02,.135)]); box('marble',-.41,.41,.83,.90,-.25,-.235,.002)
    T=lambda k,y: [(.17*k*math.cos(a),y,.02-.135*k*math.sin(a)) for a in np.arange(seg(28,8))*2*PI/seg(28,8)]
    loft(PC_,[T(1.0,.822),T(.97,.80),T(.85,.735),T(.55,.70),T(.12,.69)],False,True); lathe(CH,[(.020,.692),(.018,.695),(0,.694)],14,0,0,.02); tap(CH,0,.83,-.165,.18,.15)
    with node('door_l',(-.398,.38,.22),type='hinge',axis='y',range=(0,-110)): box(W_,-.398,-.002,.385,.795,.22,.238,.002,grain='y'); bar('metal_dark',-.04,.60,.238,.16,vert=True)
    with node('door_r',(.398,.38,.22),type='hinge',axis='y',range=(0,110)): box(W_,.002,.398,.385,.795,.22,.238,.002,grain='y'); bar('metal_dark',.04,.60,.238,.16,vert=True)
    with node('drawer',(0,.185,.22),type='slide',axis='z',range=(0,.36)): box(W_,-.398,.398,.185,.381,.22,.238,.002,grain='x'); bar('metal_dark',0,.30,.238,.20)
    if L()<2: # toothbrush cup, soap pump, folded towels
        lathe('porcelain#8fb0ae',[(0,0),(.034,0),(.037,.008),(.036,.10),(.033,.10),(.033,.01),(0,.008)],18,-.29,.83,-.12); [(tube('plastic_gloss#'+c,[(-.29+dx,.84,-.12+dz),(-.29+dx*2.4,1.01,-.12+dz*2.2)],.0035,6),cb('plastic#f6f6f6',-.29+dx*2.35,.985,-.12+dz*2.2+.006,.010,.028,.012,.002)) for c,dx,dz in(('2f86c4',.012,.008),('d9486a',-.014,.004))]; goods.STOCK['pharmacy']['champu_a'][0](.27,.83,-.14)
        [cushion(TW+c,.24,.045,.15,.26,.83+i*.046,.10,p=6,puff=.12,n=6) for i,c in enumerate(('#e9e4d8','#8fa8a4'))]
    cbox(-.41,.41,0,.83,-.25,.25); sup(.83,-.41,-.20,-.22,.22); sup(.83,.20,.41,-.22,.22)
@prop('bathtub',BT,(1.62,.62,.74),mass=48,mat='ceramic',cat='bath',rooms=RB,anchored=True,breaks=(7,'ceramic'),lods=4,seats=[dict(pos=[-.25,.18,0],yaw=90)],notes='apron front; faucet end at +x; water plane when filled y=.42')
def f():
    T=lambda w,d,y,x,r,z=0: [(x+a,y,z-q) for a,q in rrect(w,d,r,6)]
    loft(PC_,[T(1.60,.70,0,0,.012),T(1.60,.70,.50,0,.012),T(1.62,.72,.51,0,.014),T(1.62,.72,.545,0,.016),T(1.60,.70,.555,0,.02),T(1.44,.56,.552,0,.14),T(1.42,.54,.53,0,.14),T(1.33,.47,.30,.02,.13),T(1.22,.40,.16,.04,.12),T(1.05,.30,.13,.06,.10),T(.5,.1,.125,.12,.04)],False,True,crease=32)
    lathe(CH,[(.030,.133),(.028,.137),(.012,.135),(0,.135)],18,.50,0,0); 
    with at(.645,.40,0,rz=80): lathe(CH,[(.030,0),(.030,.006),(.024,.012),(0,.012)],20)
    with at(.755,.555,0,ry=-90): cyl(CH,.022,0,.05,-.075,0,s=14); cyl(CH,.022,0,.05,.075,0,s=14); cyl(CH,.024,-.13,.13,.07,0,axis='x',s=18); tube(CH,[(0,.07,.0),(0,.075,.15),(0,.05,.17)],.014,12,fil=.02); [ (cyl(CH,.027,s*.13-.022,s*.13+.022,.07,0,axis='x',s=8,b=.004)) for s in(-1,1)]; tube('steel_brushed',cr([(.05,.06,.02),(.09,.10,.05),(.10,.16,.0),(.02,.17,-.03)],4),.006,6,g=False); tube(CH,[(-.10,.165,-.03),(.06,.175,-.03)],.012,10); lathe(CH,[(.012,0),(.034,.02),(.034,.03),(0,.031)],18,-.10,.145,-.03,axis='z')
    if L()<2: goods.STOCK['pharmacy']['champu_a'][0](-.735,.556,-.24); goods.STOCK['pharmacy']['champu_b'][0](-.735,.556,-.15,ry=20); cb('plastic_gloss#e8d9b0',.72,.556,.24,.07,.022,.045,.010,bs=2)
    with at(-.36,.558,.36): towel(TW+'#6f97a0',-.20,.20,0,-.0,.012,.36,.20)
    cbox(-.81,.81,0,.13,-.36,.36); cbox(-.81,.81,.13,.55,-.36,-.27); cbox(-.81,.81,.13,.55,.27,.36); cbox(-.81,-.70,.13,.55,-.27,.27); cbox(.70,.81,.13,.55,-.27,.27); sup(.555,-.80,.80,.28,.35)
@prop('shower_cabin',BT,(.92,2.12,.92),mass=62,mat='glass',cat='bath',rooms=RB,anchored=True,breaks=(14,'glass'),lods=4,notes='walls at x=-.46 and z=-.46; glass front (+z, hinged door) and right (+x); shower head at `water`')
def f():
    K().info['water']=[-.10,1.98,-.22]; T=lambda w,y,r: [(x,y,-z) for x,z in rrect(w,w,r,4)]; loft(PC_,[T(.90,0,.01),T(.91,.09,.012),T(.90,.10,.012),T(.82,.10,.05),T(.80,.075,.05),T(.12,.060,.03)],False,True,crease=35); lathe(CH,[(.045,.0615),(.043,.066),(.012,.064),(0,.064)],20)
    A='alu'; [box(A,x-.0125,x+.0125,.10,1.95,z-.0125,z+.0125,.002) for x,z in((.445,.445),(.445,-.445),(-.445,.445))]; box(A,-.445,.445,1.935,1.96,.435,.455,.002); box(A,.435,.455,1.935,1.96,-.445,.445,.002); box(A,-.445,.445,.10,.115,.435,.455,.002); box(A,.435,.455,.10,.115,-.445,.445,.002)
    pane_x(.445,.115,1.935,-.43,.43); 
    with node('door',(-.43,.115,.445),type='hinge',axis='y',range=(0,-100)): pane(-.428,.428,.120,1.930,.445); [box(CH,-.436,-.400,y-.03,y+.03,.436,.454,.003) for y in(.40,1.65)]; tube(CH,[(.34,.85,.445),(.34,.85,.488),(.34,1.20,.488),(.34,1.20,.445)],.010,10,fil=.018); tube(CH,[(.34,.85,.445),(.34,.85,.402),(.34,1.20,.402),(.34,1.20,.445)],.010,10,fil=.018)
    x=-.10; box(A,x-.055,x+.055,.80,1.45,-.46,-.425,.008); cyl(CH,.011,1.45,2.02,x,-.44,s=12); tube(CH,[(x,2.02,-.44),(x,2.07,-.44),(x,2.07,-.22),(x,2.02,-.22)],.011,12,fil=.04); lathe(CH,[(0,1.995),(.095,1.995),(.10,2.0),(.098,2.006),(.02,2.018),(.014,2.03)],28,x,0,-.22); dq('a_panel:ventblack',(x,1.9945,-.22),.11,.11,'-y')
    [ (cyl(CH,.024,-.425,-.395,x,y,axis='z',s=18,b=.004),box(CH,x-.004,x+.004,y+.01,y+.045,-.41,-.398,.002)) for y in(1.0,1.18)]; tube('steel_brushed',cr([(x+.04,.86,-.42),(x+.10,.60,-.38),(x+.16,.75,-.40),(x+.085,1.32,-.40)],6),.0065,7,g=False); tube(CH,[(x+.085,1.18,-.405),(x+.085,1.33,-.385)],.011,10); lathe(CH,[(.012,0),(.038,.022),(.038,.030),(0,.031)],20,x+.085,1.36,-.395,axis='z')
    if L()<2: pane_y(1.05,-.44,-.26,-.44,-.26,edge='alu'); goods.STOCK['pharmacy']['champu_a'][0](-.37,1.054,-.35); goods.STOCK['pharmacy']['champu_b'][0](-.31,1.054,-.39)
    cbox(-.46,.46,0,.10,-.46,.46); cbox(.435,.455,.1,1.95,-.45,.45); cbox(-.43,.43,.1,1.95,.435,.455)
@prop('mirror_bath',BT,(.62,.82,.13),mount='wall',mass=9,mat='glass',cat='bath',rooms=RB,breaks=(9,'glass'),hang=1.55)
def f():
    box('plywood',-.29,.29,-.39,.39,0,.012,0); 
    prism('mirror',rrect(.60,.80,.03,5),.012,.018,b=.004); prism('steel_brushed',[(p[0]*1.016,p[1]*1.012) for p in rrect(.60,.80,.03,5)],.0,.0145,b=.001,holes=[[(p[0]*.99,p[1]*.99) for p in rrect(.60,.80,.03,5)]])
    pane_y(-.355,-.26,.26,.018,.125,edge='alu'); [cyl(CH,.008,.018,.040,s*.20,-.366,axis='z',s=10) for s in(-1,1)]; 
    if L()<2: goods.STOCK['pharmacy']['jarabe'][0](-.19,-.352,.07); goods.STOCK['pharmacy']['solmar'][0](-.10,-.352,.07); lathe('porcelain#e6ddd0',[(0,0),(.033,0),(.035,.09),(.032,.09),(.031,.006),(0,.006)],18,.17,-.352,.07); tube('plastic_gloss#3aa06a',[(.165,-.34,.07),(.19,-.175,.075)],.0035,6)
@prop('towel_rail',BT,(.62,.62,.12),mount='wall',mass=1.6,mat='metal',cat='bath',rooms=RB,tint=dict(material='terry',palette=['#6f97a0','#e9e4d8','#b8644a','#3f5a66','#d9b45a']),hang=1.30,notes='origin at the bar')
def f():
    cyl(CH,.009,-.30,.30,0,.075,axis='x',s=14); [(cyl(CH,.023,0,.008,s*.28,0,axis='z',s=18),cyl(CH,.009,.006,.075,s*.28,0,axis='z',s=12)) for s in(-1,1)]; towel(TW+'#6f97a0',-.23,.10,0,.075,.010,.52,.40); towel(TW+'#e9e4d8',.13,.24,0,.075,.010,.30,.24)
@prop('toilet_paper',BT,(.15,.17,.12),mount='wall',mass=.4,mat='paper',cat='bath',rooms=RB,hang=.70)
def f(): cyl(CH,.022,0,.007,.075,.035,axis='z',s=18); tube(CH,[(.075,.035,.005),(.075,.035,.062),(.070,.012,.062),(-.055,.012,.062)],.0055,8,fil=.01); roll(.0,.0,.062,.054,.10,hang=.085)
@prop('hand_dryer',BT,(.28,.32,.18),mount='wall',mass=5,mat='electronic',cat='bath',rooms=['bath_public','restaurant'],breaks=(3,'metal'),hang=1.30)
def f():
    loft('steel_brushed',[[(x,-.10,.085-z) for x,z in rrect(.24,.17,.03,4)],[(x,-.08,.085-z) for x,z in rrect(.27,.17,.035,4)],[(x,.14,.080-z) for x,z in rrect(.27,.16,.035,4)],[(x,.155,.075-z) for x,z in rrect(.24,.13,.03,4)]],True,True,crease=40); lathe('metal_dark',[(.032,-.14),(.036,-.14),(.040,-.10)],18,0,0,.10); lathe('plastic#0c0d0e',[(.031,-.138),(0,-.136)][::-1],16,0,0,.10); dq('a_panel:serial2',(0,.02,.1665),.10,.055) if L()<2 else None; cyl('em_led_red',.0045,.164,.168,.0,-.045,axis='z',s=8,b=0) if L()==0 else None
