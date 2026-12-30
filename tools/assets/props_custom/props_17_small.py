from kit import *
from parts import *
import edible, goods
from props_03_vendors import churro
from props_14_work import cash
from props_16_leisure import carton
SM='small'; ST='steel_brushed'; BL='metal_dark'; BK='plastic#15171a'; PG='plastic_gloss'; HH=dict(mount='handheld',cat='small')
def grip(pos,axis=(0,1,0),fwd=(0,0,1),**k):
    """hand centre, handle axis (little finger -> thumb) and pointing direction, model space"""
    if L()==0: K().info['grip']=dict(pos=list(pos),axis=list(axis),fwd=list(fwd)); K().info.update({a:list(b) for a,b in k.items()})
def lz(mat,P,n=20,x=0,y=0,**k): lathe(mat,P,n,x,y,0,axis='z',**k)
# ---------------------------------------------------------------- weapons: generic original designs, no real make
@prop('pump_shotgun',SM,(.05,.15,1.02),mass=3.3,mat='metal',rooms=['police','armory'],knock=2,notes='muzzle +z; nodes pump (slide z), trigger; `muzzle` and `eject` points in model space',**HH)
def f():
    b=.125; W_='wood_walnut'; lz(BL,[(.0135,.018),(.0135,.030),(.0116,.034),(.0112,.200),(.0110,.497),(.0104,.500),(.0092,.500),(.0090,.440)],22,0,b); cyl('plastic#040404',.0091,.438,.440,0,b,axis='z',s=14,b=0) if L()<2 else None; sphere('brass',.0024,0,b+.0125,.488,8); box(BL,-.0022,.0022,b+.0100,b+.0118,.478,.497,.0004) if L()<2 else None
    lz(BL,[(.0,.015),(.0122,.018),(.0122,.352)],20,0,b-.0265); lz(BL,[(.0122,.350),(.0140,.352),(.0140,.374),(.0125,.380),(.0040,.381),(0,.381)],20,0,b-.0265); [box(BL,-.0143,.0143,b-.0268+0,b-.0262,.353+i*.004,.3548+i*.004,0) for i in()]; prism(BL,[(-.0150,-.040),(.0150,-.040),(.0150,.004),(.0125,.0125),(-.0125,.0125),(-.0150,.004)],.330,.344,b=.002,o=(0,b,0)); screw(ST,.0152,b-.013,.337,.003,'x')
    prism(BL,[(-.205,b-.043),(.020,b-.043),(.020,b+.010),(.006,b+.0165),(-.150,b+.0165),(-.182,b+.0115),(-.205,b-.004)],-.0165,.0165,'zy',b=.0042)
    box('plastic#050506',-.01668,-.01600,b-.0075,b+.0085,-.112,-.050,0); box(ST,-.01685,-.01600,b-.0055,b+.0068,-.108,-.053,.0004); box(BL,-.0170,-.016,b-.002,b+.0015,-.104,-.096,0) if L()==0 else None; dq('plastic#050506',(0,b-.0430,-.060),.020,.075,'-y',off=.0003); box(ST,-.0085,.0085,b-.0440,b-.0432,-.094,-.030,0)
    [cyl(ST,.0021,-.0170,.0170,y,z,axis='x',s=8,b=.0003) for y,z in((b-.034,-.055),(b-.034,-.150))] if L()<2 else None; text('metal_dark*2.2','CAL. 12',.0048,.0002,0,0,0,font='Barlow Condensed') if False else None
    if L()==0:
        with at(.01655,b-.012,-.072,ry=90): text('steel_smooth*0.55','CAL 12 · 76 mm',.0046,.00015,0,0,0,font='Barlow Condensed')
    box(BL,-.0105,.0105,b-.0500,b-.0425,-.166,-.058,.002); tube(BL,fillet([(0,b-.049,-.066),(0,b-.074,-.080),(0,b-.074,-.128),(0,b-.049,-.152)],.012,4),sec=rrect(.0095,.0030,.001,1),up=(1,0,0)); cyl(PG+'#8a1a14',.0030,-.0118,.0118,b-.0462,-.072,axis='x',s=8,b=.0006)
    with node('trigger',(0,b-.049,-.106),type='hinge',axis='x',range=(0,-14)): tube(ST,[(0,b-.048,-.106),(0,b-.058,-.1035),(0,b-.067,-.107)],.0018,6,sec=rrect(.0052,.0030,.0008,1),up=(1,0,0))
    # stock: straight comb, semi pistol wrist
    P=[(-.200,.0290,.0470,-.0170),(-.216,.0310,.0440,-.0215),(-.240,.0305,.0420,-.0290),(-.268,.0310,.0450,-.0375),(-.300,.0330,.0560,-.0430),(-.345,.0355,.0760,-.0485),(-.400,.0378,.0960,-.0545),(-.450,.0392,.1090,-.0600),(-.484,.0395,.1160,-.0640)]
    R=lambda z,w,h,c: [(-px,b+c+py,z) for px,py in rrect(w,h,min(w,h)*.48,5)]; loft(W_,[R(*p) for p in P],True,True); loft('rubber',[R(-.484,.0400,.1165,-.0640),R(-.499,.0400,.1165,-.0640),R(-.505,.0350,.1110,-.0640)],False,True,crease=40); [box('plastic#050505',-.0203,.0203,b-.10+i*.012,b-.096+i*.012,-.497,-.4935,0) for i in range(7)] if False else None
    with node('pump',(0,b-.0265,.19),type='slide',axis='z',range=(0,-.085)):
        F=[(.0125,.098),(.0190,.100),(.0205,.106)]+[(r_,.112+i*.0125+d) for i in range(11) for r_,d in((.0212,0),(.0212,.0065),(.0196,.0085),(.0196,.0110))]+[(.0205,.253),(.0186,.262),(.0125,.264)]
        with at(0,b-.0285,0,s=(1.0,.93,1)): lz(W_,F if L()<2 else [(.0125,.098),(.0205,.106),(.0205,.253),(.0125,.264)],22,0,0,crease=30)
        for s in(-1,1): box(ST,s*.0135-.0012,s*.0135+.0012,b-.0310,b-.0240,.012,.104,.0004)
    grip((0,b-.034,-.245),(0,.42,.91),muzzle=(0,b,.50),eject=(-.0175,b,-.08),support=(0,b-.05,.18)); cbox(-.02,.02,b-.06,b+.017,-.2,.5); cbox(-.02,.02,0,b,-.505,-.2)
@prop('smg',SM,(.06,.29,.56),mass=2.6,mat='metal',rooms=['police','armory'],knock=2,notes='muzzle +z; nodes mag, bolt (slide z), stock (hinge y, folds to the +x side), trigger',**HH)
def f():
    b=.215; PL='plastic_aged#1e2022'; prism(BL,[(-.021,-.020),(.021,-.020),(.021,.012),(.015,.026),(-.015,.026),(-.021,.012)],-.170,.105,b=.0028,o=(0,b,0)); 
    if L()<3: [box(BL,-.0095,.0095,b+.0262,b+.0318,-.150+i*.0105,-.1445+i*.0105,.0005) for i in range(22 if L()<2 else 0)]; box(BL,-.0080,.0080,b+.0255,b+.0285,-.152,.082,.0004)
    # barrel shroud with slots, muzzle device
    lz(BL,[(.0,.100),(.0180,.102),(.0180,.232),(.0165,.236),(.0085,.236)],22,0,b); 
    if L()<2:
        for k in range(6):
            with at(0,b,0,rz=k*60+30): [prism('plastic#040405',rrect(.0062,.024,.0031,3),0,.0004,'xz',b=0,o=(0,.01765,.126+i*.0345),ends='+') if False else dq('plastic#040405',(0,.0180,.124+i*.0345),.0062,.0225,'+y',off=.0002) for i in range(3)]
    lz(BL,[(.0085,.230),(.0110,.236),(.0118,.240),(.0118,.262),(.0105,.265),(.0055,.265),(.0050,.240)],18,0,b); cyl('plastic#040405',.0052,.2395,.2400,0,b,axis='z',s=12,b=0) if L()<2 else None
    # polymer lower: grip + guard + magazine well
    prism(PL,[(-.150,b-.018),(.098,b-.018),(.098,b-.034),(.082,b-.041),(.078,b-.082),(.036,b-.082),(.032,b-.041),(-.060,b-.041),(-.150,b-.036)],-.0195,.0195,'zy',b=.003); g_=S.u(S.box((0,b-.085,-.098),(.0155,.060,.0235),.0135,Rm('x',16)[:3,:3]),S.box((0,b-.036,-.095),(.0165,.014,.040),.010),k=.018); sdf(PL,g_,(-.03,b-.17,-.16),(.03,b-.015,-.04),.0035,620,key='gr') if L()<3 else None
    if L()==0:
        for s in(-1,1): [box(PL+'*0.8',s*.0158-.0006,s*.0158+.0006,b-.0012+0,b,0,0,0) for i in()]
    tube(PL,fillet([(0,b-.040,-.058),(0,b-.074,-.056),(0,b-.074,.010),(0,b-.040,.034)],.014,4),sec=rrect(.0130,.0050,.0015,1),up=(1,0,0))
    with node('trigger',(0,b-.040,-.030),type='hinge',axis='x',range=(0,-15)): tube(BL,[(0,b-.038,-.030),(0,b-.052,-.027),(0,b-.064,-.031)],.002,6,sec=rrect(.0075,.0036,.001,1),up=(1,0,0))
    with node('mag',(0,b-.082,.057),type='free',axis='y'):
        Q=[(.0225*(1-0*t),b-.050-.158*t,.057-.012*t*t) for t in np.linspace(0,1,5)]; loft(BL,[[(px,y,z-pz) for px,pz in rrect(.0205,.0355,.004,2)] for w,y,z in Q[::-1]],True,True); box(PL,-.0130,.0130,b-.215,b-.203,.0235,.0675,.003); [box(BL+'*1.6',s*.0104-.0003,s*.0104+.0003,b-.195,b-.090,.044,.048,0) for s in(-1,1)] if L()<2 else None
    # ejection, bolt handle, selector, sights
    box('plastic#050506',-.0213,-.0205,b-.004,b+.010,-.012,.042,0); box(ST,-.0215,-.0205,b-.002,b+.008,-.008,.039,.0003)
    with node('bolt',(.021,b+.012,.070),type='slide',axis='z',range=(0,-.075)): cyl(BL,.0045,.018,.044,b+.0125,.070,axis='x',s=12,b=.0012); 
    box('plastic#050506',.0204,.0213,b+.010,b+.0148,-.012,.074,0); 
    with at(.0200,b-.029,-.070): cyl(BL,.0065,0,.0030,0,0,axis='x',s=12,b=.0006); box(BL,.0030,.0052,-.0022,.0022,-.004,.018,.0008)
    [box(BL,s*.0072-.0016,s*.0072+.0016,b+.028,b+.047,z-.007,z+.007,.0008) for s in(-1,1) for z in(-.140,.078)]; box(BL,-.0012,.0012,b+.028,b+.044,.076,.080,.0003); box(BL,-.0085,.0085,b+.028,b+.034,-.147,-.133,.0008)
    [cyl(ST,.0024,-.0215,.0215,y,z,axis='x',s=8,b=.0004) for y,z in((b-.026,-.140),(b-.026,.020),(b-.026,.090))] if L()<2 else None
    if L()==0:
        with at(.02110,b-.008,-.060,ry=90): text('steel_smooth*0.55','9 mm  Nº 00417',.0050,.00015,0,0,0,font='Barlow Condensed')
    box(BL,-.0195,.0195,b-.034,b+.022,-.180,-.168,.003)
    with node('stock',(.016,b-.004,-.178),type='hinge',axis='y',range=(0,172)):
        for y in(b+.012,b-.024): tube(BL,fillet([(.012,y,-.172),(.012,y,-.225),(.004,y,-.250),(.004,y,-.352)],.02,3),.0040,8)
        prism('rubber',[(-.352,b+.030),(-.352,b-.082),(-.366,b-.090),(-.372,b-.080),(-.366,b-.020),(-.372,b+.030),(-.364,b+.036)],-.0125,.0125,'zy',b=.003); cyl(BL,.0055,b-.034,b+.022,.014,-.180,s=12)
    grip((0,b-.085,-.098),(0,.96,.28),muzzle=(0,b,.265),eject=(-.022,b+.003,.015),support=(0,b-.03,.165)); cbox(-.022,.022,b-.04,b+.03,-.37,.265); cbox(-.016,.016,0,b-.04,-.12,.08)
@prop('ammo_box',SM,(.19,.13,.12),mount='floor',mass=2.4,mat='metal',cat='small',rooms=['police','armory'],knock=3)
def f():
    m='paint_aged#4a5138'; box(m,-.090,.090,0,.105,-.050,.050,.006); box(m,-.094,.094,.098,.120,-.054,.054,.005); [box(m,-.075,.075,y,y+.004,.050,.0515,.001) for y in(.018,.084)]; tube(ST,[(-.05,.120,0),(-.045,.134,0),(.045,.134,0),(.05,.120,0)],.0032,8,fil=.008); prism(ST,[(.094,.085),(.099,.088),(.100,.112),(.094,.116)],-.016,.016,b=.0008)
    tagtext('9 mm x 200',0,.052,.0503,.0135,'#d8c98a',font=None) if L()<2 else None; cbox(-.094,.094,0,.12,-.054,.054)
# ---------------------------------------------------------------- street objects
@prop('brick_single',SM,(.24,.09,.13),mass=2.7,mat='stone',rooms=['street','construction'],breaks=(5,'stone'),knock=3,notes='18-hole hollow clay brick lying flat',**HH)
def f():
    m='concrete#c0623c'; hs=[[(x_+.0105*math.cos(a),z_+.0105*math.sin(a)) for a in np.arange(seg(10,6))*2*PI/seg(10,6)] for x_ in np.linspace(-.095,.095,6) for z_ in(-.040,0,.040)] if L()<2 else []
    prism(m,rrect(.24,.13,.004,1),0,.09,'xz',b=.0022,holes=hs); [dq('plastic#2a120a',(x_,.0902,z_),.018,.018,'+y') for x_ in np.linspace(-.095,.095,6) for z_ in(-.040,0,.040)] if L()==2 else None
    if L()<1: 
        g=rng(); [box(m+'*0.9',-.12+i*.03-.0012+.015,-.12+i*.03+.0012+.015,.004,.086,s*.0652-.0004,s*.0652+.0004,0) for i in range(8) for s in(-1,1)]
    grip((0,.045,0),(1,0,0)); cbox(-.12,.12,0,.09,-.065,.065)
@prop('phone_hand',SM,(.074,.153,.012),mass=.19,mat='electronic',rooms=['street','home','office'],breaks=(3,'glass'),knock=.3,notes='upright, screen +z (em_screen:phone); map view is em_screen:phone_map',**HH)
def f():
    h=.153; c=h/2; al='alu#4a4e55'; prism(al,rrect(.0735,h,.0105,5),-.0040,.0036,b=.0013,o=(0,c,0)); prism('lacquer#22303c',rrect(.0705,h-.003,.009,5),-.0044,-.0038,b=.0002,o=(0,c,0)); prism(PG+'#040506',rrect(.0712,h-.0024,.0092,5),.0034,.0042,b=.0003,o=(0,c,0)); dq('em_screen:phone',(0,c,.0043),.0665,.1425,off=.00015); cyl('plastic#020203',.0017,.0044,.00465,0,c+.0655,axis='z',s=10,b=0) if L()==0 else None
    with at(.0185,c+.054,0): 
        prism('lacquer#22303c',rrect(.0275,.0290,.007,4),-.0062,-.0040,b=.0007,ends='-') if L()<3 else None
        if L()<2: [(lathe('alu#30343a',[(.0052,.0062),(.0052,.0078),(.0045,.0080)],14,0,0,0,axis='z') if False else cyl('alu#30343a',.0054,-.0078,-.0060,x,y,axis='z',s=16,b=.0004),cyl(PG+'#0a1020',.0040,-.0080,-.0077,x,y,axis='z',s=12,b=0)) for x,y in((-.0062,.0062),(-.0062,-.0062),(.0062,.0062))]; cyl('em_led_white',.0019,-.0066,-.0061,.0062,-.0062,axis='z',s=8,b=0)
    [box(al,s*.0367-.0005,s*.0367+.0006,c+a,c+b_,-.0014,.0011,.0003) for s,a,b_ in((-1,.018,.034),(1,.026,.038),(1,.010,.022))] if L()<2 else None; box('plastic#050505',-.0045,.0045,.0,.0004,-.0014,.0010,0) if L()==0 else None
    grip((0,.055,0),(0,1,0)); cbox(-.037,.037,0,h,-.006,.0045)
@prop('phone_map',SM,(.074,.153,.012),mass=.19,mat='electronic',rooms=['street'],variantOf='phone_hand',breaks=(3,'glass'),knock=.3,seed='phone_hand',**HH)
def f():
    h=.153; c=h/2; al='alu#2c2e32'; prism(al,rrect(.0735,h,.0105,5),-.0040,.0036,b=.0013,o=(0,c,0)); prism('lacquer#7a2a24',rrect(.0705,h-.003,.009,5),-.0044,-.0038,b=.0002,o=(0,c,0)); prism(PG+'#040506',rrect(.0712,h-.0024,.0092,5),.0034,.0042,b=.0003,o=(0,c,0)); dq('em_screen:phone_map',(0,c,.0043),.0665,.1425,off=.00015); prism('lacquer#7a2a24',rrect(.0240,.0380,.007,4),-.0062,-.0040,b=.0007,o=(.0205,c+.050,0),ends='-') if L()<3 else None
    if L()<2: [(cyl('alu#30343a',.0054,-.0078,-.0060,.0205,c+y,axis='z',s=16,b=.0004),cyl(PG+'#0a1020',.0040,-.0080,-.0077,.0205,c+y,axis='z',s=12,b=0)) for y in(.058,.042)]
    grip((0,.055,0),(0,1,0)); cbox(-.037,.037,0,h,-.006,.0045)
@prop('cash_bundle',SM,(.15,.05,.10),mount='table',mass=.5,mat='paper',cat='small',rooms=['bank','home'],knock=.3)
def f():
    for i,(x,y,z,r) in enumerate(((0,0,-.036,90),(0,0,.036,87),(.004,.0172,.002,96))): cash(x,y,z,ry=r)
    cbox(-.076,.076,0,.034,-.07,.07)
@prop('bag_money',SM,(.60,.34,.30),mount='floor',mass=11,mat='fabric',cat='small',rooms=['bank','street'],knock=25,lods=4,breaks=(16,'paper'),notes='open duffel full of cash; carry point in `grip`')
def f():
    m='canvas#4a4a3c'; H,D_=.255,.27
    def xs(t): return .285*(1-.0*t)
    # body: superellipse sections along x, open slit on top
    a=seg(30,12); n=seg(16,7); th=np.linspace(PI/2+.40,PI/2+2*PI-.40,a+1); V=[]
    def pt(u,t):
        k=(1-abs(2*u-1)**5)**.30 if abs(2*u-1)<1 else 0; k=.80+.20*k; e=2/3.6; c,s_=math.cos(t),math.sin(t); x=(u-.5)*.57; y=H/2+np.sign(s_)*abs(s_)**e*H/2*(k if s_>0 else .97+.03*k); z=np.sign(c)*abs(c)**e*D_/2*k; sg=.012*math.sin(x*24+1)*math.sin(t*3)+.005*math.sin(x*60+t*9); return x,max(.002,y+sg*.6*min(1,max(0,(s_+.35)/.6))-.020*math.cos((u-.5)*PI)*min(1,max(0,(s_-.55)/.35))),z+sg*np.sign(c)*min(1,max(0,(abs(c)-.10)/.45))
    fn=lambda u,v: tuple(np.array([[pt(uu,PI/2+.42+(2*PI-.84)*vv) for uu,vv in zip(ur,vr)] for ur,vr in zip(u,v)]).transpose(2,0,1)); surf(m,fn,16,30,two=True,mn=7)
    for u in(0,1): # end panels
        ring=[pt(u,t) for t in np.linspace(0,2*PI,a+1)[:-1]]; c=np.mean(ring,0); s=1 if u else -1; VV=[(c[0]+s*.022,c[1],c[2])]+[(c[0]+s*.016,c[1]+(p[1]-c[1])*.55,c[2]+(p[2]-c[2])*.55) for p in ring]+ring; m_=len(ring); F=[(0,1+i,1+(i+1)%m_) for i in range(m_)]+[(1+i,1+m_+i,1+m_+(i+1)%m_) for i in range(m_)]+[(1+i,1+m_+(i+1)%m_,1+(i+1)%m_) for i in range(m_)]; VV=np.array(VV); F=np.array(F); nr=mnormals(VV,F)
        if nr[0][0]*s<0: F=F[:,[0,2,1]]; nr=-nr
        emit(m,VV,nr,np.c_[VV[:,2],-VV[:,1]],F); tube('nylon#17181a',ring,.0045,5,closed=True,g=False)
    # zipper lips
    for sg in(-1,1): P=[pt(u,PI/2+sg*.42) for u in np.linspace(.02,.98,seg(18,6))]; tube('nylon#17181a',[(x,y+.002,z) for x,y,z in P],sec=rrect(.024,.0025,.0008,1),up=(0,1,0) if False else (0,.3,1),g=False); tube('brass',[(x,y+.004,z-sg*0+(.010 if z<0 else -.010)) for x,y,z in P],.0022,4,g=False) if L()<2 else None
    # straps around the body + carry handles
    for sx in(-1,1):
        u=.5+sx*.215; P=[pt(u,t) for t in np.linspace(PI/2+.55,PI/2+2*PI-.55,seg(26,10))]; c=np.array([0,H/2,0]); P=[(p[0],max(.0018,p[1]+(p[1]-H/2)*.022),p[2]*1.024) for p in P]; tube('nylon#17181a',P,sec=rrect(.0032,.034,.001,1),up=(1,0,0),g=False)
    for sg in(-1,1): q=pt(.285,PI/2+sg*.62); q2=pt(.715,PI/2+sg*.62); tube('nylon#17181a',cr([(q[0],q[1]-.02,q[2]+sg*-.0),(q[0]+.02,q[1]+.035,q[2]+math.copysign(.028,q[2])),(0,q[1]+.050,q[2]+math.copysign(.075,q[2])),(q2[0]-.02,q2[1]+.035,q2[2]+math.copysign(.028,q2[2])),(q2[0],q2[1]-.02,q2[2])],6),sec=rrect(.030,.0040,.001,1),up=(0,.6,1),g=False)
    # cash
    g=rng(); box('canvas#2a2a22',-.24,.24,.14,.188,-.085,.085,.004); N=[(x,z) for x in np.linspace(-.19,.19,6) for z in(-.040,.040)]
    for i,(x,z) in enumerate(N):
        with at(x+g.uniform(-.010,.010),.190+g.uniform(0,.006),z+g.uniform(-.006,.006),ry=g.uniform(-14,14),rx=g.uniform(-7,7),rz=g.uniform(-5,5)): cash(0,0,0,ry=0 if False else 90*(i%2))
    for i in range(14 if L()<2 else 5):
        with at(-.18+(i%8)*(.052 if L()<2 else .09)+(i//8)*.04+g.uniform(-.012,.012),.211+(i//8)*.022+g.uniform(0,.010),g.uniform(-.028,.028),ry=g.uniform(0,180),rx=g.uniform(-16,16),rz=g.uniform(-14,14)): cash(0,0,0)
    if L()==0: K().info['grip']=dict(pos=[0,.315,0],axis=[1,0,0],fwd=[0,0,1])
    cbox(-.29,.29,0,.25,-.135,.135)
@prop('briefcase',SM,(.46,.38,.13),mass=3.1,mat='metal',rooms=['office','bank'],knock=6,breaks=(4,'metal'),notes='stands on its long edge; node lid = front half (hinge x at the bottom)',**HH)
def f():
    w,h,z=.46,.33,.062; al='alu#b9bdc0'; P=rrect(w,h,.022,4,0,h/2+.004)
    def half(s):
        a,b=(0.0015,z) if s>0 else (-z,-.0015); prism(al,P,a,b,b=.010 if L()<2 else .004); prism(ST,rrect(w+.006,h+.006,.025,4,0,h/2+.004),min(a,a+s*.012),max(a,a+s*.012),b=.0012,holes=[rrect(w-.004,h-.004,.020,4,0,h/2+.004)]) if L()<3 else None
        if L()<2: [box(al,x-.0065,x+.0065,.036,h-.028,s*z-.0010,s*z+.0024,.0016) for x in np.linspace(-.180,.180,10)]
        for sx in(-1,1):
            for sy in(0,1): 
                if L()<2: 
                    with at(sx*(w/2-.017),.004+(.017 if not sy else h-.017),s*(z-.017)): sphere('steel_smooth',.0205,0,0,0,14)
    half(-1)
    with node('lid',(0,.004,0),type='hinge',axis='x',range=(0,95)): half(1); dq('velvet#17181b',(0,h/2+.004,.0010),w-.03,h-.03,'-z',off=.0002)
    dq('velvet#17181b',(0,h/2+.004,-.0010),w-.03,h-.03,'+z',off=.0002)
    for s in(-1,1): 
        x=s*.135; box('steel_smooth',x-.020,x+.020,h+.0035,h+.0115,-.016,.022,.002); box('chrome',x-.012,x+.012,h+.0110,h+.0150,-.012,.018,.0015); [cyl('brass',.0048,x-.008+i*.006,x-.004+i*.006,h+.0115,-.004,axis='x',s=10,b=.0004) for i in range(3)] if L()==0 else None; box(BL,s*.062-.010,s*.062+.010,h+.002,h+.014,-.013,-.001+.012,.002)
    tube(BK,cr([(-.062,h+.010,.0),(-.058,h+.034,.0),(-.038,h+.042,.0),(.038,h+.042,.0),(.058,h+.034,.0),(.062,h+.010,.0)],5),.0085,12,g=False); [cyl('rubber',.006,0,.006,sx*.19,sz*.045,s=10) for sx in(-1,1) for sz in(-1,1)]
    dq('a_panel:serial',(.155,.045,-z-.0003),.045,.026,'-z') if L()<2 else None; grip((0,h+.042,0),(1,0,0)); cbox(-.232,.232,0,h+.01,-z-.002,z+.002)
@prop('hard_drive',SM,(.102,.027,.147),mass=.62,mat='electronic',rooms=['office','home'],knock=.6,breaks=(3,'electronic'),notes='3.5 inch disk lying flat, label up, connector -z',**HH)
def f():
    c='alu#a9adb0'; prism(c,rrect(.1016,.147,.003,2),.004,.0215,'xz',b=.0012); prism('steel_brushed*1.05',rrect(.0965,.139,.004,3),.0212,.0246,'xz',b=.0009); prism('steel_brushed',[(.043*math.cos(a),.018+.043*math.sin(a)) for a in np.linspace(0,2*PI,seg(36,12),endpoint=False)],.0240,.0256,'xz',b=.0008) if L()<2 else None
    dq('paper#f2f2ee',(0,.0258,.0),.090,.128,'+y') if False else dq('a_panel:disco',(0,.0258,.004),.124,.083,'+y',rot=90,off=.0002); [ (cyl('steel_smooth',.0028,.0245,.0256,x,z,s=10,b=.0004),cyl('plastic#0a0a0a',.0013,.0256,.02575,x,z,s=6,b=0)) for x in(-.0445,.0445) for z in(-.066,.066)] if L()==0 else None
    box('plastic#123a24',-.044,.044,.0028,.0042,-.070,.025,.0002); [box('plastic#0c0d0e',x-w/2,x+w/2,.0008,.0030,z-d/2,z+d/2,.0003) for x,z,w,d in((-.012,-.030,.018,.018),(.020,-.012,.010,.014),(.022,-.045,.012,.008))] if L()<2 else None; box(BK,-.040,.012,.0045,.0120,-.0745,-.066,.0006); [box('brass',-.037+i*.0021,-.0360+i*.0021,.0078,.0086,-.0750,-.0745,0) for i in range(22)] if L()==0 else None; [cyl('plastic#060606',.0022,s*.0506,s*.0510,.011,z,axis='x',s=8,b=0) for s in(-1,1) for z in(-.03,.03,.0)] if False else None
    box(c,-.0508,.0508,.0,.004,.035,.0735,.001); [box(c,s*.047-.0035,s*.047+.0035,0,.005,-.0735,.036,.0008) for s in(-1,1)]; grip((0,.013,.01),(1,0,0)); cbox(-.051,.051,0,.0258,-.0745,.0735)
# ---------------------------------------------------------------- umbrellas
UP=['#1c2230','#7a1f24','#1f5a4a','#d8a02a','#e8e2d2','#3a3f45','#23508a']
@prop('umbrella_hand',SM,(1.04,.95,1.04),mass=.45,mat='fabric',rooms=['street'],knock=.5,lods=4,tint=dict(material='nylon',palette=UP),notes='open; canopy tinted per instance',**HH)
def f():
    n=8; R=.52; y=.735; ri=.17; c='nylon#1c2230'
    def pt(a0,a1,u,v): a=a0+(a1-a0)*u; hw=PI/n; am=(a0+a1)/2; r=R*v; rc=r*math.cos(hw)/np.cos(a-am)*(1-.045*np.sin(PI*u)*v**3); return rc*np.sin(a),y+ri*(1-v**1.8)-.018*np.sin(PI*u)*np.sin(PI*np.clip(v,0,1))*.8,rc*np.cos(a)
    for i in range(n): a0,a1=2*PI*i/n,2*PI*(i+1)/n; surf(c,lambda u,v,a0=a0,a1=a1:tuple(np.array(pt(a0,a1,u,1-v*.985))),6,8,two=True,mn=2)
    if L()<3:
        for i in range(n):
            a=2*PI*i/n; P=[(math.sin(a)*R*v,y+ri*(1-v**1.8)-.0045,math.cos(a)*R*v) for v in np.linspace(.03,1.0,seg(9,3))]; tube('steel_smooth',P,.0013,4,g=False); rod('steel_smooth',(0,y-.055,0),(math.sin(a)*R*.46,y+ri*(1-.46**1.8)-.006,math.cos(a)*R*.46),.0013,4) if L()<2 else None; sphere('steel_smooth',.0032,math.sin(a)*R*1.004,y-.003,math.cos(a)*R*1.004,6) if L()==0 else None
    cyl('steel_smooth*0.45',.0048,.105,y+ri+.004,s=10); lathe(BK,[(.011,y-.075),(.011,y-.045),(.008,y-.040)],12); lathe('steel_smooth',[(.012,y+ri-.004),(.010,y+ri+.003),(.0045,y+ri+.008),(.0035,y+ri+.040),(.0018,y+ri+.046),(0,y+ri+.047)],12)
    hook(); grip((0,.095,0),(0,1,0)); chull([(math.sin(a)*R,y,math.cos(a)*R) for a in np.arange(8)*PI/4]+[(0,y+ri,0)]); ccyl(.012,0,y)
def hook(z0=0): tube('wood_walnut*0.8',cr([(0,.150,0),(0,.090,0),(0,.045,0),(0,.016,.012),(0,.0085,.036),(0,.020,.060),(0,.042,.066)],5),.0085,12,g=False); lathe('brass',[(.0092,.148),(.0092,.156),(.006,.160)],14)
@prop('umbrella_closed',SM,(.09,.95,.09),mass=.45,mat='fabric',rooms=['street','home','shop'],knock=.5,tint=dict(material='nylon',palette=UP),**HH)
def f():
    n=8; c='nylon#1c2230'; m=seg(24,8)//8*8 if L()<2 else 8
    def ring(y,r,tw): return [((r*(1+.28*math.cos(n*a)))*math.cos(a+tw),y,-(r*(1+.28*math.cos(n*a)))*math.sin(a+tw)) for a in np.arange(max(m,8)*2 if L()==0 else 8)*2*PI/(max(m,8)*2 if L()==0 else 8)]
    loft(c,[ring(.235,.0265,0),ring(.250,.0300,.03),ring(.36,.0290,.12),ring(.47,.0205,.22),ring(.55,.0230,.30),ring(.72,.0165,.42),ring(.87,.0085,.52),ring(.895,.0060,.55)],True,True); lathe(c+'*0.8',[(.0225,.462),(.0232,.466),(.0232,.482),(.0225,.486)],14); sphere('steel_smooth',.004,.0235,.474,0,8)
    if L()<2: [sphere('steel_smooth',.0030,.0300*math.cos(a),.236,-.0300*math.sin(a),6) for a in np.arange(8)*PI/4]
    cyl('steel_smooth*0.45',.0048,.105,.90,s=10); lathe('steel_smooth',[(.0065,.893),(.0045,.900),(.0035,.940),(.0018,.946),(0,.947)],10); hook(); grip((0,.095,0),(0,1,0)); ccyl(.032,0,.947)
@prop('frisbee',SM,(.274,.030,.274),mass=.175,mat='plastic',rooms=['park','beach'],knock=.2,tint=dict(material='plastic_gloss',palette=['#e2562a','#2a7fc0','#e8c020','#2aa05a']),**HH)
def f():
    m=PG+'#e2562a'; lathe(m,[(.1335,.0),(.1365,.004),(.1370,.012),(.1335,.022),(.1240,.0285),(.105,.0300),(.0,.0300)],48,g=False,crease=60); lathe(m,[(0,.0278),(.104,.0278),(.1225,.0260),(.1310,.0200),(.1335,.0110),(.1335,.0)],48,g=False,crease=60); a,(u0,v0,u1,v1)=rect('a_games:frisbee'); n=seg(40,14); t=np.arange(n)*2*PI/n; r=.100
    emit(a,[(0,.0303,0)]+[(r*math.cos(x),.0303,r*math.sin(x)) for x in t],[(0,1,0)]*(n+1),[((u0+u1)/2,(v0+v1)/2)]+[((u0+u1)/2+(u1-u0)*.488*math.cos(x),(v0+v1)/2+(v1-v0)*.488*math.sin(x)) for x in t],[(0,1+(i+1)%n,1+i) for i in range(n)],raw=True); [lathe(m,[(r_-.0010,.0299),(r_,.0308),(r_+.0010,.0299)],40,g=False) for r_ in(.108,.113)] if L()==0 else None
    grip((0,.012,-.118),(1,0,0)); ccyl(.137,0,.03)
@prop('dog_leash_handle',SM,(.036,.130,.165),mass=.28,mat='plastic',rooms=['park','home'],knock=.3,notes='retractable leash; the cord leaves at `cord` towards +z',tint=dict(material='plastic_aged',palette=['#c8281e','#2a6fb0','#2a8a4a','#e07a1a','#8a3a8a']),**HH)
def f():
    y=.066; f1=S.u(S.cyl((0,y,.030),.056,.0155,0,.007),S.box((0,y+.002,-.020),(.0140,.055,.050),.013),k=.014); f_=S.sub(f1,S.box((0,y-.002,-.046),(.05,.0290,.0185),.0165),k=.006); sdf('plastic_aged#c8281e',f_,(-.024,-.004,-.085),(.024,.136,.098),.0035,1500,key='b',vcf=lambda V: np.where((V[:,2]<-.030)[:,None],np.array([.05,.05,.055])/np.maximum(srgb('#c8281e'),1e-3),1.).clip(0,20)) if False else sdf('plastic_aged#c8281e',f_,(-.024,-.004,-.085),(.024,.136,.098),.0035,1500,key='b')
    for s in(-1,1): 
        with at(s*.0156,y,.030,ry=90*s): lathe(BK,[(.0400,0),(.0395,.0016),(.0300,.0022),(0,.0022)],30,axis='z'); tagtext('huella',0,0,.0024,.013,'#f2efe6',font=None) if L()<2 else None
    box(BK,-.0085,.0085,y+.053,y+.063,-.010,.014,.003); lathe(BK,[(.0105,.080),(.0105,.092),(.0070,.0935),(.0030,.0935)],14,0,y-.004,0,axis='z'); tube('nylon#1a1c1e',[(0,y-.004,.090),(0,y-.004,.100)],.0028,6); torus_='chrome'; tube('nylon#1a1c1e',[(0,y-.044,-.066),(0,y+.040,-.066)],.0085,8,sec=rrect(.0200,.0060,.0025,2),up=(1,0,0)) if L()<2 else None
    grip((0,y,-.066),(0,1,0),cord=(0,y-.004,.100)); cbox(-.017,.017,0,.128,-.075,.09)
# ---------------------------------------------------------------- pickups
@prop('pickup_health',SM,(.27,.21,.105),mount='floor',mass=1.3,mat='plastic',cat='small',rooms=['gym','office','street'],knock=2,breaks=(5,'plastic'),notes='first aid case standing on its long edge')
def f():
    m='plastic#c11c18'; P=rrect(.270,.185,.022,5,0,.0945); prism(m,P,.0010,.052,b=.007); prism(m,P,-.052,-.0010,b=.007); prism('plastic#7a100e',rrect(.264,.179,.020,4,0,.0945),-.002,.002,b=0); dq('a_stick:kit',(0,.0965,.0522),.205,.143); dq('a_stick:kit',(0,.0965,-.0522),.205,.143,'-z')
    tube('plastic#f0eee8',cr([(-.050,.184,0),(-.047,.203,0),(-.032,.210,0),(.032,.210,0),(.047,.203,0),(.050,.184,0)],4),.0062,10,g=False); [box('plastic#f0eee8',s*.088-.016,s*.088+.016,.176,.1905,-.013,.013,.002) for s in(-1,1)]; [box(m,s*.105-.012,s*.105+.012,0,.004,-.045,.045,.001) for s in(-1,1)]; [prism('plastic#a31613',rrect(.236,.164,.014,3,0,.0955),z0,z0+.0014,b=.0005,holes=[rrect(.216,.150,.010,3,0,.0955)]) for z0 in(.0515,-.0529)] if L()<2 else None; cbox(-.135,.135,0,.19,-.052,.052)
@prop('pickup_armor',SM,(.52,.60,.32),mount='floor',mass=7.5,mat='fabric',cat='small',rooms=['police','street'],knock=9,lods=4,notes='ballistic vest standing upright')
def f():
    m='nylon#23282d'; e=lambda P,a,c:(np.sqrt((P[:,0]/a)**2+(P[:,2]/c)**2)-1)*min(a,c)*1.12
    def body(P):
        x,y,z=P[:,0],P[:,1],P[:,2]; fr=z>0; tp=np.clip((y-.36)/.22,0,1); a=.205-.030*tp; c=.135-.030*tp; sh=np.abs(e(P/np.array([1,1,1]),1.,1.) if False else (np.sqrt((x/a)**2+(z/c)**2)-1)*c*1.15)-.0145
        arm=.105-np.hypot((np.abs(x)-.245)*.90,(y-.42)*.62); neck=np.where(fr,1-np.sqrt((x/.082)**2+((y-.60)/.150)**2),1-np.sqrt((x/.078)**2+((y-.60)/.080)**2))*.075; side=np.abs(z)*0
        d=np.maximum.reduce([sh,arm,neck,y-.545+.55*np.maximum(np.abs(x)-.10,0),.012-y]); d2=np.maximum.reduce([np.abs(np.abs(x)-.116+.10*np.clip(.50-y,0,1))-.033,np.abs(np.hypot(z/.098,(y-.475)/.118)-1)*.104-.0085,.47-y]); return np.minimum(d,d2)-.004
    sdf(m,body,(-.24,0,-.19),(.24,.61,.19),.0080,(2600,4400,9500,8000)[L()],key='v',thin=True)      # the shoulder straps need their triangles
    # hard plate pockets, MOLLE webbing, straps, label
    def panel(mat,x0,x1,y0,y1,s,off,n=8,k=2,th=.004): 
        def fn(u,v): x=x0+(x1-x0)*u; y=y0+(y1-y0)*v; tp=np.clip((y-.36)/.22,0,1); a=.205-.030*tp+.0185+off; c=.135-.030*tp+.0185+off; return s*x,y,s*c*np.sqrt(np.clip(1-(x/a)**2,0,1))
        surf(mat,fn,n,k,thick=th,mn=2)
    for s in(1,-1):
        panel('nylon#1d2125',-.122,.122,.085,.385,s,.006,8,5,.010); 
        if L()<3: [panel('nylon#30363c',-.116,.116,y,y+.024,s,.0085,8 if L()<2 else 3,1,.002) for y in((.105,.145,.185,.225) if s>0 else (.105,.145,.185,.225,.265))]; [panel('nylon#15181b',x-.0014,x+.0014,.105,.250,s,.0092,1,1,.0006) for x in np.linspace(-.095,.095,6)] if L()==0 else None
    a,rc=rect('a_stick:armor'); 
    def lab(u,v): x=-.095+.19*u; y=.292+.070*v; return x,y,(.135+.0185+.0090)*np.sqrt(1-(x/.232)**2)
    surf(a,lab,6,1,raw=rc); [panel('nylon#15181b',sx*.150-.035,sx*.150+.035,.150,.260,1,.0052,3,2,.004) for sx in(-1,1)]; [box('plastic#0e1012',sx*.118-.030,sx*.118+.030,.572,.596,-.052,.052,.004) for sx in(-1,1)] if False else None
    cbox(-.225,.225,0,.40,-.16,.16); cbox(-.16,.16,.4,.59,-.13,.13)
@prop('parcel_box',SM,(.36,.22,.27),mount='floor',mass=2.6,mat='paper',cat='small',rooms=['street','office','home'],knock=4,breaks=(5,'paper'))
def f():
    box('cardboard',-.18,.18,0,.22,-.135,.135,.003); box('plastic#c9a068',-.026,.026,.2195,.2207,-.1352,.1352,0); [box('plastic#c9a068',-.026,.026,.150,.2203,s*.1354-.0004,s*.1354+.0004,0) for s in(-1,1)]; dq('a_stick:envio',(.070,.2203,.02),.145,.099,'+y',rot=4); dq('a_stick:vuela',(-.105,.115,.1353),.105,.074); dq('a_stick:fragil',(.110,.060,.1353),.095,.050); dq('a_stick:fragil',(-.1803,.11,0),.095,.050,'-x'); box('cardboard*0.45',-.18,-.026,.2198,.2203,-.0008,.0008,0) if L()==0 else None; box('cardboard*0.45',.026,.18,.2198,.2203,-.0008,.0008,0) if L()==0 else None
    grip((0,.11,0),(1,0,0)); cbox(-.18,.18,0,.22,-.135,.135); sup(.22,-.17,.17,-.13,.13)
@prop('thermal_bag',SM,(.44,.48,.44),mount='floor',mass=2.8,mat='fabric',cat='small',rooms=['street','restaurant'],knock=8,lods=4,notes='courier backpack; logo +z, shoulder straps at -z (wearer side); node lid (hinge x)',tint=dict(material='nylon',palette=['#12181e','#c8281e','#1a7a5a','#e07a1a']))
def f():
    m='nylon#12181e'; w,h,d=.42,.40,.36; box(m,-w/2,w/2,.012,h,-d/2,d/2,.016,bs=2); Y='nylon#f2a900'
    for y in(.018,h-.006): tube(Y,[(x,y,z) for x,z in rrect(w+.004,d+.004,.018,3)],.0045,6,closed=True,g=False)
    [tube(Y,[(sx*(w/2-.003),.02,sz*(d/2-.003)),(sx*(w/2-.003),h-.01,sz*(d/2-.003))],.0042,6) for sx in(-1,1) for sz in(-1,1)]; dq('a_stick:jaloo',(0,.215,d/2),.30,.158,off=.0012); [dq('a_stick:jaloo',(s*w/2,.225,0),.26,.137,'+x' if s>0 else '-x',off=.0012) for s in(-1,1)]; [box(PG+'#d9dedf',-w/2-.0012,w/2+.0012,y,y+.022,-d/2-.0012,d/2+.0012,.0004,skip='+y-y') for y in(.062,)]
    box('alu*1.05',-w/2+.02,w/2-.02,h-.0005,h+.0006,-d/2+.02,d/2-.02,0)
    with node('lid',(0,h,-d/2+.01),type='hinge',axis='x',range=(0,-110)):
        box(m,-w/2-.004,w/2+.004,h+.001,h+.034,-d/2-.004,d/2+.004,.012,bs=2); tube(Y,[(x,h+.004,z) for x,z in rrect(w+.012,d+.012,.018,3)],.0040,6,closed=True,g=False); tube('brass',[(x,h+.0005,z) for x,z in rrect(w+.010,d+.010,.018,3)],.0018,4,closed=True,g=False) if L()<2 else None; dq('a_stick:jaloo',(0,h+.034,.02),.26,.137,'+y',off=.0008); tube('nylon#2a3036',cr([(-.07,h+.030,-.09),(-.05,h+.058,-.10),(.05,h+.058,-.10),(.07,h+.030,-.09)],4),sec=rrect(.026,.004,.001,1),up=(0,0,1),g=False)
    for s in(-1,1): tube('nylon#2a3036',cr([(s*.10,h-.03,-d/2-.002),(s*.115,h-.05,-d/2-.045),(s*.125,.24,-d/2-.075),(s*.135,.12,-d/2-.045),(s*.14,.055,-d/2-.002)],5),sec=rrect(.058,.012,.005,2),up=(1,0,0),g=False); box(BK,s*.13-.022,s*.13+.022,.10,.125,-d/2-.047,-d/2-.030,.003) if L()<2 else None
    cushion('mesh_fabric#1c2126',.30,.26,.022,0,.09,-d/2-.008,p=6,puff=.2,n=6) if L()<3 else None; [box(BK,sx*.17-.012,sx*.17+.012,0,.014,sz*.14-.012,sz*.14+.012,.003) for sx in(-1,1) for sz in(-1,1)]; cbox(-w/2,w/2,0,h+.034,-d/2,d/2); sup(h+.034,-.19,.19,-.16,.16)
@prop('camera_drone',SM,(.42,.12,.40),mass=.9,mat='electronic',rooms=['park','shop'],knock=1,breaks=(7,'plastic'),mount='floor',cat='small',notes='nodes rotor_fl/fr/bl/br (spin y, alternate directions), gimbal (gimbal: yaw y, pitch x) with the lens at `lens`')
def f():
    W_=PG+'#d9dcdc'; G_='plastic#2a2d31'; b_=S.u(S.box((0,.066,0),(.040,.022,.088),.020),S.ell((0,.076,-.012),(.034,.020,.066)),k=.02); sdf(W_,b_,(-.06,.03,-.11),(.06,.12,.11),.004,1100,key='b'); [surf(G_,lambda u,v:(s*(.0405-.0008+.0*u),.056+.016*v,(-.05+.10*u)*s*-1),2,1) if False else box(G_,s*.0402-.0010,s*.0402+.0010,.058,.074,-.052,.044,.001) for s in(-1,1)]; box(G_,-.020,.020,.0945,.0965,-.055,-.010,.002) if False else None
    for sx in(-1,1):
        for sz,z in((1,.125),(-1,-.120)):
            x=sx*.140; tube(W_,cr([(sx*.030,.068,sz*.050),(sx*.080,.074,sz*.088),(x,.074,z)],4),.0085,10,g=False,sec=rrect(.020,.013,.005,2),up=(0,1,0)); lathe(G_,[(0,.060),(.0135,.060),(.0145,.064),(.0145,.084),(.0128,.088)],18,x,0,z); lathe('steel_smooth',[(.0128,.088),(.0132,.090),(.0132,.096),(.010,.098),(0,.098)],18,x,0,z); tube(G_,[(x,.062,z),(x+sx*.006,.020,z+sz*.010),(x+sx*.006,.0050,z+sz*.010)],.0042,6); sphere('rubber',.0050,x+sx*.006,.0050,z+sz*.010,8)
            sphere('em_led_green' if sz>0 else 'em_led_red',.0042,x,.0595,z,8,sy=.6); nm=f'rotor_{"f" if sz>0 else "b"}{"l" if sx>0 else "r"}'
            with node(nm,(x,.099,z),type='spin',axis='y',rpm=5200*(1 if sx*sz>0 else -1)):
                lathe(G_,[(0,.098),(.0085,.098),(.0085,.103),(.006,.105),(0,.105)],14,x,0,z); k=1 if sx*sz>0 else -1
                for q in(0,1):
                    with at(x,.1015,z,ry=q*180+35): surf(G_+'*0.8',lambda u,v:(.007+.083*u,k*(v-.5)*-.012*(1-.6*u)+.0,(v-.5)*(.020*np.sin(PI*np.clip(u*.72+.18,0,1)))),8,2,thick=.0009)
    with node('gimbal',(0,.050,.080),type='gimbal',axis='xy',range=(-90,30)):
        cyl(G_,.010,.043,.052,0,.080,s=14); box(G_,-.022,.022,.022,.028,.076,.086,.002) if False else tube(G_,[(0,.046,.080),(.021,.046,.080),(.021,.030,.080)],.0036,6,fil=.006); sphere(G_,.0155,0,.030,.082,20); cyl('alu#3a3d42',.0095,.093,.1000,0,.030,axis='z',s=18,b=.001); cyl(PG+'#0a1226',.0074,.0995,.1004,0,.030,axis='z',s=16,b=0)
    [cyl(PG+'#0a0c10',.0042,.0865,.0890,sx*.020,.070,axis='z',s=12,b=.0006) for sx in(-1,1)] if L()<2 else None
    if L()<2: 
        with at(0,.0955,-.025): dq('a_panel:led' if False else 'plastic#2a2d31',(0,-.0003,0),.030,.0016,'+y') 
    if L()==0: K().info['lens']=[0,.030,.101]
    cbox(-.045,.045,.04,.1,-.09,.1); cbox(-.165,.165,0,.105,-.145,.15)
@prop('walkie_talkie',SM,(.060,.215,.038),mass=.26,mat='electronic',rooms=['police','security'],knock=.3,breaks=(3,'plastic'),**HH)
def f():
    m='plastic#1a1c1f'; prism(m,rrect(.056,.112,.008,4,0,.056),-.015,.015,b=.004); lathe('rubber',[(.0062,.110),(.0065,.120),(.0048,.140),(.0040,.212),(.0025,.215),(0,.215)],12,-.017,0,-.002); [lathe(m,[(.0068,.111),(.0068,.122),(.0055,.1235),(0,.1235)],14,x,0,-.002) for x in(.004,.019)]; box(PG+'#0a0c0c',-.019,.019,.078,.100,.0148,.0158,.001); box('em_led_green',-.0165,.0165,.080,.098,.0157,.0160,0) if False else dq('em_screen:time',(0,.089,.0159),.032,.017) if L()<2 else None
    [box('rubber',x-.0062,x+.0062,y-.0032,y+.0032,.0148,.0170,.001) for x in(-.0155,0,.0155) for y in(.068,.058)] if L()<2 else None; [box('plastic#050505',-.017,.017,.012+i*.0055,.0142+i*.0055,.0148,.0153,0) for i in range(7)] if L()<2 else None; box('rubber',.0275,.0305,.062,.090,-.006,.006,.0015); box(m,-.012,.012,.020,.088,-.0235,-.0150,.002); sphere('em_led_red',.0020,.012,.1125,.006,6); grip((0,.055,0),(0,1,0)); cbox(-.029,.029,0,.115,-.022,.016)
@prop('keys',SM,(.075,.010,.105),mount='table',mass=.06,mat='metal',cat='small',rooms=['home','office'],knock=.1)
def f():
    t=np.linspace(0,2*PI,seg(26,10),endpoint=False); tube('chrome',np.c_[.0150*np.cos(t),np.full(len(t),.0022),-.030+.0150*np.sin(t)],.0010,6,closed=True,g=False)
    def key(a,mat,l,y): 
        with at(0,y,-.030,ry=a): prism(mat,[(.0,0)]*0+[(x,z) for x,z in arc(0,.0255,.0115,120,420,12)]+[(.0040,.034),(.0040,l-.003),(.0,l),(-.0035,l-.002)]+[(-.0035+(.0022 if i%2 else 0),l-.006-i*.0032) for i in range(6)]+[(-.0040,.036)],0,.0021,'xz',b=.0003,holes=[[(x,z) for x,z in circ(.0030,10,0,.0185)]])
    key(8,'brass',.064,.0005); key(-26,'steel_brushed',.060,.0026); key(38,'steel_smooth',.056,.0028)
    with at(0,.0,-.030,ry=196): prism('leather#a8432f',rrect(.026,.040,.006,3,0,.036),.0005,.0045,'xz',b=.001); cyl('brass',.0035,.0045,.0052,0,.022,s=10,b=0)
    cbox(-.03,.03,0,.006,-.075,.035)
@prop('coffee_togo',SM,(.092,.135,.092),mass=.32,mat='paper',rooms=['cafe','street','office'],knock=.3,breaks=(2,'paper'),notes='cup of Cafe Neblina with lid and sleeve',**HH)
def f():
    a=(.0290,.0020); lathe('paper#f3efe6',[(.0,.004),(.0270,.004),(.0285,0),(.0295,.001),(.0408,.118),(.0420,.1195),(.0420,.122),(.0405,.123)],36,mn=10); lathe('cardboard',[(.0325,.034),(.0345,.034),(.0397,.092),(.0378,.092)],36,mn=10,crease=30); c_,rc=rect('a_stick:neblina'); surf(c_,lambda u,v:((.03555+.00345*v)*np.sin((u-.5)*1.72),.0430+.0385*v,(.03555+.00345*v)*np.cos((u-.5)*1.72)),8,1,raw=rc,mn=3)
    lathe('plastic#1c1a19',[(.0428,.1175),(.0436,.1200),(.0430,.1245),(.0405,.1290),(.0385,.1345),(.0365,.1350),(.0350,.1310),(.0,.1305)],36,mn=10); box('plastic#050505',-.005,.005,.1343,.1353,.0355,.0378,.0004) if L()==0 else None; grip((0,.065,0),(0,1,0)); ccyl(.041,0,.135)
@prop('shopping_bag',SM,(.30,.42,.13),mass=1.1,mat='paper',rooms=['street','shop'],knock=1,breaks=(2,'paper'),tint=dict(material='paper',palette=['#f1ead8','#c9a27a','#1f4a44','#c94f3a','#e9c5c0']),**HH)
def f():
    m='paper#f1ead8'; w,h,d=.28,.33,.115; X,Z=w/2,d/2
    def side(s): surf(m,lambda u,v:(s*(u-.5)*w,h*v,s*(Z*(1-.10*np.sin(v*PI*.5)*0)+.0025*np.sin(u*9+v*7)*v)),6,4,two=True)
    side(1); side(-1)
    for s in(-1,1): 
        for a,b_ in((-1,0),(0,1)): surf(m,lambda u,v,a=a,b_=b_:(s*(X-.018*v*(1-abs(a+u*(b_-a)) if True else 0)),h*v,-s*Z*(a+u*(b_-a))),2,4,two=True)
    dq(m,(0,.001,0),w,d,'+y'); dq(m,(0,.0008,0),w,d,'-y'); text('paint#1f4a44','marea',.040,.0008,0,.165,Z+.0032,font='DM Serif Display') if L()<3 else None; text('paint#1f4a44','BAZAR · MIRAFLORES',.0085,.0006,0,.142,Z+.0032,font='Barlow') if L()==0 else None
    for s in(-1,1): tube('rope#f4f0e4',cr([(-.062,h-.022,s*(Z+.004)),(-.060,h+.030,s*(Z*.8)),(-.030,h+.080,s*.020),(.030,h+.080,s*.020),(.060,h+.030,s*(Z*.8)),(.062,h-.022,s*(Z+.004))],4),.0030,6,g=False); [sphere('rope#f4f0e4',.0058,sx*.062,h-.024,s*(Z+.004),8) for sx in(-1,1)]
    if L()<2: cushion('paper#e9c5c0',.20,.10,.08,0,h-.07,0,p=3,puff=.3,n=8,wr=.03); 
    grip((0,h+.08,0),(1,0,0)); cbox(-X,X,0,h,-Z,Z)
@prop('newspaper_folded',SM,(.30,.022,.20),mount='table',mass=.22,mat='paper',cat='small',rooms=['street','home','cafe'],knock=.2)
def f():
    pr=[(-.150,.0),(.146,.0),(.150,.004),(.150,.014),(.146,.018),(-.150,.0165)]; prism('paper#e6e2d4',pr,-.098,.098,b=.001); [box('paper#c9c5b6',-.1502,.146,.0035+i*.0032,.0043+i*.0032,-.0983,.0983,0) for i in range(4)] if L()<2 else None; dq('a_press:np_neblina',(0,.01735,0),.194,.296,(-.0050,1,0),uy=(-1,-.005,0),off=.0006,sub=(0,0,1,1) if False else None) if False else dq('a_press:np_neblina',(-.002,.0174,0),.296,.194,(-.0050,1,0),uy=(0,0,-1),off=.0006,sub=(0,0,1,.48)); cbox(-.15,.15,0,.018,-.098,.098)
# ---------------------------------------------------------------- food
@prop('churro',SM,(.05,.235,.05),mass=.09,mat='organic',rooms=['street','park'],knock=.1,notes='filled churro in a paper sleeve, upright',**HH)
def f():
    P=cr([(0,.045,0),(.002,.10,.002),(-.001,.16,.004),(.003,.215,.002)],4); k=9; n=2*k if L()<2 else 6; sec=[(.0150*(1 if i%2 else .76)*math.cos(2*PI*i/n),.0150*(1 if i%2 else .76)*math.sin(2*PI*i/n)) for i in range(n)]; tube('crust#e8b070',P,sec=sec,crease=20,g=False,up=(0,0,1),twist=50); lathe('crust#e8b070',[(.0125,.2145),(.0110,.2205),(.0070,.2215),(.0060,.2165)],14,.003,0,.002); sphere('plastic_gloss#5a2a10',.0072,.003,.2180,.002,10,sy=.55)
    if L()<2:
        g=np.random.default_rng(4); n=150 if L()==0 else 50; t=g.uniform(0,1,n); a=g.uniform(0,2*PI,n); V=[];N=[];F=[]; Q=np.array([[np.interp(x,np.linspace(0,1,len(P)),P[:,j]) for j in range(3)] for x in t])
        for i in range(n): d=np.array([math.cos(a[i]),0,math.sin(a[i])]); q=Q[i]+d*.0142; b_=len(V); e=np.array([-d[2],0,d[0]])*.0011; V+=[q-e,q+e,q+[0,.0020,0]+d*.0006]; N+=[d]*3; F.append((b_,b_+2,b_+1))
        V=np.array(V);N=np.array(N);F=np.array(F); c=(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])*N[F[:,0]]).sum(1); F[c<0]=F[c<0][:,[0,2,1]]; emit('plastic#fbf6ea',V,N,V[:,:2],F)
    ring=lambda y,r,tw=0:[(r*(1+.05*math.sin(5*a+tw))*math.cos(a),y+.007*math.sin(2*a+tw)*(y>.05),-r*(1+.05*math.sin(5*a+tw))*math.sin(a)) for a in np.arange(seg(20,8))*2*PI/seg(20,8)]; S_=[ring(0,.0085),ring(.0,.0140),ring(.050,.0175,1),ring(.125,.0225,2)]; loft('paper#f4efe2',S_,True,False); loft('paper#e6e0d0',[[(x*.965,y,z*.965) for x,y,z in r_] for r_ in S_[::-1]],False,False) if L()<3 else None; grip((0,.06,0),(0,1,0)); ccyl(.02,0,.222)
def picaron(x,y,z,r,ry,key,rx=0,c='crust#c98a4a'):
    with at(x,y,z,ry=ry,rx=rx): f_=S.disp(S.tor((0,.0135,0),r,.0125),lambda P:.0030*np.sin(np.arctan2(P[:,2],P[:,0])*3+ry)+.0016*np.sin(np.arctan2(P[:,2],P[:,0])*7+ry*2)); sdf(c,f_,(-r-.02,-.004,-r-.02),(r+.02,.032,r+.02),.0036,620,key=key,vcf=lambda V: np.clip(1.25-.75*np.clip((V[:,1]-.010)/.016,0,1),.5,1.3)[:,None]*np.ones(3)) 
@prop('picarones_plate',SM,(.24,.065,.24),mount='table',mass=.62,mat='organic',cat='small',rooms=['street','restaurant'],knock=.5,breaks=(5,'ceramic'),notes='squash fritters in chancaca syrup')
def f():
    lathe('porcelain#f4f1ea',[(0,.0),(.060,0),(.063,.003),(.088,.010),(.116,.021),(.1185,.0235),(.1165,.0250),(.090,.0135),(.064,.0085),(0,.0078)],44,mn=12); n=seg(40,14); a=np.arange(n)*2*PI/n; r=.073+.006*np.sin(3*a+1)+.004*np.sin(7*a); emit('plastic_gloss#3a1404',[(0,.0112,0)]+[(r[i]*math.cos(a[i]),.0112,r[i]*math.sin(a[i])) for i in range(n)],[(0,1,0)]*(n+1),[(0,0)]+[(math.cos(x)*.07,math.sin(x)*.07) for x in a],[(0,1+(i+1)%n,1+i) for i in range(n)])
    if L()<3: picaron(-.030,.0105,-.020,.030,20,'p0'); picaron(.034,.0105,-.014,.029,130,'p1'); picaron(.002,.0105,.036,.030,250,'p2'); picaron(.004,.0320,.000,.031,70,'p3',rx=6)
    else: [lathe('crust#a86a30',[(.018,.012),(.031,.036),(.044,.012)],6,x,0,z,g=False) for x,z in((-.030,-.020),(.034,-.014),(.002,.036))]
    g=rng()
    if L()<2: # syrup drips
        for i in range(9): t=g.uniform(0,2*PI); rr=.031+g.uniform(-.004,.005); x,z=.004+rr*math.cos(t),rr*math.sin(t); sphere('plastic_gloss#4a1a06',.0085,x,.0568,z,8,sy=.28)
        with at(.095,.0225,.030,ry=62,rz=-4): box('steel_smooth',-.075,.010,.000,.0020,-.0030,.0030,.0008); box('steel_smooth',-.105,-.075,0,.0018,-.0085,.0085,.0008) if L()<1 else None
    cbox(-.117,.117,0,.055,-.117,.117)
def skewer(x,y,z,l,key,ry=0,rz=0,cube=True):
    """lies along +x from the handle"""
    with at(x,y,z,ry=ry,rz=rz):
        cyl('wood_light',.0018,0,l,0,0,axis='x',s=6,b=0,r2=.0009); g=np.random.default_rng(abs(hash(key))%1000 if False else sum(map(ord,key)))
        for i in range(4):
            cx=l*.42+i*.031; w=g.uniform(.0165,.0195); h=g.uniform(.0068,.0082); ph=g.uniform(0,6); f_=S.disp(S.box((cx,0,0),(.0145,h,w),.0060,Rm('x',g.uniform(-16,16))[:3,:3]@Rm('y',g.uniform(-9,9))[:3,:3]),lambda P: .0016*np.sin(P[:,0]*260+ph)*np.sin(P[:,2]*210+ph)+.0009*np.sin(P[:,0]*520)*np.sin(P[:,1]*430+P[:,2]*390)); sdf('meat#d8a080',f_,(cx-.020,-.014,-.026),(cx+.020,.014,.026),.0026,230,key=f'{key}{i}',vcf=lambda V: (np.clip(.62+.30*np.sin(V[:,2]*620+ph)+.25*np.sin(V[:,0]*300)*np.sin(V[:,2]*280+ph),.16,1.1))[:,None]*np.ones(3))
@prop('anticucho',SM,(.24,.045,.05),mass=.11,mat='organic',rooms=['street','restaurant'],knock=.1,notes='grilled skewer lying along x, handle at -x',**HH)
def f():
    skewer(-.12,.0105,0,.235,'a')
    if L()<3: potato(.113,.0100,0,.0135,'q')
    grip((-.085,.0105,0),(-1,0,0),(1,0,0)); cbox(-.12,.12,0,.021,-.02,.02)
def potato(x,y,z,r,key): f_=S.disp(S.ell((x,y,z),(r*1.05,r*.86,r)),lambda P:.0010*np.sin(P[:,0]*300)*np.sin(P[:,2]*260)); sdf('crust#f0c868',f_,(x-r*1.4,y-r*1.3,z-r*1.4),(x+r*1.4,y+r*1.3,z+r*1.4),.0026,220,key=key,vcf=lambda V: np.clip(1.15-.5*(np.sin(V[:,0]*210+V[:,2]*170)>.86),.4,1.2)[:,None]*np.ones(3))
@prop('anticucho_plate',SM,(.27,.06,.20),mount='table',mass=.55,mat='organic',cat='small',rooms=['street','restaurant'],knock=.5,breaks=(5,'ceramic'),lods=4,notes='two skewers, potato, corn, aji')
def f():
    loft('porcelain#f4f1ea',[[(x,y,-z) for x,z in rrect(w,d,r,6)] for w,d,r,y in((.165,.105,.04,0),(.172,.112,.043,.002),(.258,.186,.07,.017),(.262,.190,.072,.0205),(.256,.184,.070,.0205),(.172,.112,.043,.0065))],True,True,crease=60); skewer(-.150,.0215,.012,.235,'a',ry=8,rz=2); skewer(-.145,.0215,-.030,.235,'b',ry=-4,rz=2)
    if L()<3: [potato(x,.0190,z,.017,f'q{i}') for i,(x,z) in enumerate(((.060,.055),(.022,.062)))]; edible_corn(-.030,.0200,.060)
    lathe('porcelain#f4f1ea',[(0,.007),(.019,.007),(.026,.022),(.0245,.022),(.018,.0165)],20,.078,0,-.052); lathe('plastic_gloss#d8901a',[(0,.0185),(.0205,.0180)],16,.078,0,-.052,g=False); [box('greens',-.095+i*.012-.004,-.095+i*.012+.004,.0140,.0165,.045+.006*(i%2),.052+.006*(i%2),.001) for i in range(3)] if L()<1 else None; cbox(-.13,.13,0,.035,-.095,.095)
def edible_corn(x,y,z):
    with at(x,y,z,ry=24): 
        cyl('crust#f6e6b0',.0145,-.022,.022,0,0,axis='x',s=16,b=.002) if L()>0 else None
        if L()==0:
            cyl('crust#f6e6b0',.0125,-.0225,.0225,0,0,axis='x',s=12,b=.001)
            for i in range(5):
                for j in range(11): a=2*PI*(j+.5*(i%2))/11; sphere('plastic_gloss#f4e2a0',.0050,-.0175+i*.00875,.0128*math.cos(a),.0128*math.sin(a),6,sx=.95)
@prop('emoliente_cup',SM,(.085,.125,.085),mass=.3,mat='glass',rooms=['street'],knock=.3,breaks=(5,'glass'),notes='hot emoliente in a glass with a napkin; `liquid` top height',**HH)
def f():
    lathe('glass_clear',[(0,.0),(.0270,0),(.0290,.004),(.0360,.112),(.0350,.1130),(.0268,.010),(0,.010)],28,crease=60,mn=10,g=False); lathe('plastic_gloss#8a4210',[(0,.0105),(.0262,.0105),(.0335,.092),(0,.092)],28,crease=50,mn=10,g=False); g=rng(); [sphere('leaf#5a7a2a',.0045,g.uniform(-.018,.018),.0915,g.uniform(-.018,.018),6,sy=.25) for i in range(7)] if L()==0 else None; [edible.food('lime',.010,.094,-.006,.62) for _ in()]
    lathe('paper#f6f2ea',[(.0312,.020),(.0322,.0205),(.0355,.066),(.0345,.0665)],18,crease=30,mn=8); 
    if L()==0: K().info['liquid']=[0,.092,0]
    grip((0,.045,0),(0,1,0)); ccyl(.036,0,.113)
@prop('wallet',SM,(.115,.022,.090),mount='table',mass=.12,mat='fabric',cat='small',rooms=['home','street'],knock=.1)
def f():
    m='leather#5a3420'; prism(m,rrect(.110,.086,.006,3),.0,.0030,'xz',b=.0008); [dq('a_stick:bill50' if i else 'a_stick:bill100',(.002+i*.003,.0052+i*.0004,-.010-i*.004),.100,.044,'+y') for i in(0,1)]; box('paper#c9d6b8',-.050,.052,.0030,.0058,-.040,.0375,0)
    with at(0,.0058,-.043,rx=-1.6): prism(m,rrect(.112,.086,.006,3,0,.043),.0006,.0036,'xz',b=.0008); box(m+'*0.7',-.050,.050,.0036,.0041,.006,.0068,0) if L()==0 else None; box(m+'*0.7',-.050,.050,.0036,.0041,.0790,.0798,0) if L()==0 else None
    cbox(-.055,.055,0,.012,-.043,.043)
