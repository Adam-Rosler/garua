"""Objects that the official survey of the district lists and PROPS.md did not know: power, lamp and telephone poles, park lamps with several globes,
floodlights, park totems, phone blades, sunken containers, extra signal heads.  Heights and proportions were measured on photographs with known camera
poses (docs/formats/props_custom.md, "Official survey"); artwork is our own (art_muni.py)."""
from kit import *
from parts import *
from props_01_lights import ring4,boot,foot_plate,door,head3,pedhead,POL,HOUS,BLK,globe,octpole,led_head,insul,post,clamps
from props_19_kennedy import flowerbed
UT='street_utility'; SL='street_lights'; SF='street_furniture'
CON='concrete#eceeec*0.80'; OLD='concrete#d9cfc0*0.60'; DKG='paint_aged#23392f'; DKB='paint_aged#1a1c1e'; GALV='galv'; STL='steel_brushed'; IRON='metal_dark'; CAB='rubber#1b1b1c'
# ------------------------------------------------------------------ round poles
def spole(r0,r1,h,mat=CON,band=None,bh=2.4,foot=0,cone=0,s=20):
    """spun-concrete pole in stacked pieces (bare foot, painted base, shaft): nothing coplanar at any distance. returns radius(y)"""
    R=lambda y: r0+(r1-r0)*y/h; top=[(r1,h)]+([(.010,h+cone),(0,h+cone+.002)] if cone else [(r1*.86,h+.012),(0,h+.016)])
    if band:
        if foot: lathe(mat,[(r0+.002,-.05),(r0,0),(R(foot),foot)],s,crease=18)
        lathe(band,[(R(foot)+.0012,foot),(R(bh)+.0012,bh)] if foot else [(r0+.003,-.05),(r0+.0012,0),(R(bh)+.0012,bh)],s,crease=18); lathe(mat,[(R(bh),bh)]+top,s,crease=18)
    else: lathe(mat,[(r0+.002,-.05),(r0,0)]+top,s,crease=18)
    return R
def wrapd(key,R,y,w,h,a=0,rot=0,off=.0011,n=6):
    """sticker or stencil that follows a round pole; a = degrees from +z towards +x"""
    if L()>1: return
    m,r=rect(key); a=math.radians(a); c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot))
    def P(u,v): X=(u-.5)*w; Y=(v-.5)*h; X,Y=X*c-Y*s,X*s+Y*c; q=R(y+Y)+off; t=a+X/q; return q*np.sin(t),y+Y,q*np.cos(t)
    surf(m,P,n,1,raw=r)
def holes(R,y0,y1,step=.36,a=(0,180)):
    """through holes for step bolts that every spun pole has"""
    if L(): return
    for i,y in enumerate(np.arange(y0,y1,step)):
        for b in a:
            with at(0,y,0,ry=b+(90 if i%2 else 0)): prism('plastic#0b0a09',circ(.0115,8),0,R(y)+.0006,'xy',b=0,ends='+',sides=False); lathe('concrete*0.55',[(.0165,R(y)-.002),(.0155,R(y)+.0006),(.0115,R(y)+.0004)],8,axis='z',crease=60,g=False)
def hoop(R,y,h=.019,mat=STL,a=0,buckle=True,t=.003):
    """steel strap round the pole with its buckle"""
    if L()>1: return
    r=R(y+h/2); lathe(mat,[(r+.0004,y),(r+t,y),(r+t,y+h),(r+.0004,y+h)],20,crease=30,g=False)
    if L()==0 and buckle:
        with at(0,y,0,ry=a): box(mat,-.015,.015,-.003,h+.003,r+.002,r+.010,.001); box(mat,.015,.034,.002,h-.002,r-.001,r+.005,0)
def spool(R,y,a=0,mat='porcelain#3d2b22'):
    """low-voltage spool insulator in its strap bracket, axis vertical, on the side a (deg from +z)"""
    r=R(y)
    with at(0,y,0,ry=a):
        if L()<2:
            prism(IRON,[(r-.004,-.058),(r+.098,-.058),(r+.098,-.052),(r+.006,-.052),(r+.006,.052),(r+.098,.052),(r+.098,.058),(r-.004,.058)],-.020,.020,'zy',b=0)
            lathe(mat,[(.010,-.046),(.036,-.046),(.041,-.036),(.031,-.010),(.029,0),(.031,.010),(.041,.036),(.036,.046),(.010,.046)],16,0,0,r+.066,crease=40,g=False)
            if L()==0: cyl(GALV,.007,-.072,.070,0,r+.066,s=8,b=.001); [screw(GALV,0,s_*.030,r+.006,.009,hexa=True) for s_ in(-1,1)]
        elif L()==2: box(IRON,-.034,.034,-.055,.055,r-.01,r+.10,0)
    hoop(R,y-.045,.016,buckle=False); hoop(R,y+.029,.016,buckle=False)
    return [round((r+.066)*math.sin(math.radians(a)),3),round(y,3),round((r+.066)*math.cos(math.radians(a)),3)]
def rack(R,ys,a): [spool(R,y,a) for y in ys]
def coil(R,y,a,r=.23,n=6,off=.03,seed=1,rc=.006):
    """spare cable, wound and tied to the pole"""
    if L()>2: return
    g=np.random.default_rng(seed); m=seg(26,8); k=(n,3,1)[L()]
    with at(0,y,0,ry=a):
        for i in range(k):
            t=np.linspace(0,2*PI,m,endpoint=False); q=r*(1+.07*g.uniform(-1,1)+.03*np.sin(t*3+g.uniform(0,6))); z=R(y)+off+i*rc*1.6+.010*np.sin(t*2+i)
            tube(CAB,np.c_[q*np.cos(t)*.92+g.uniform(-.012,.012),q*1.10*np.sin(t)-.02+g.uniform(-.015,.015),z],rc if L()<2 else .028,5,closed=True,mn=3)
        if L()==0:
            for q in(24,152,262):
                c,s=math.cos(math.radians(q)),math.sin(math.radians(q))
                with at(r*.92*c,r*1.10*s-.02,R(y)+off+n*rc*.8,rz=q): box('plastic#0e0f10',-.026,.026,-.007,.007,-n*rc*.8-.010,n*rc*.8+.012,.004)
            rod(GALV,(0,r*1.06,R(y)-.01),(0,r*1.06,R(y)+.09),.006,6)
def lash(R,y0,y1,n=5,seed=2,rc=.007):
    """the black knot of cables round the head of a telephone pole"""
    if L()>1: return
    g=np.random.default_rng(seed)
    for i in range(n if L()==0 else 3):
        t=np.linspace(0,2*PI,seg(18,8),endpoint=False); k=rc*g.uniform(.7,1.5); y=y0+(y1-y0)*(g.uniform(.05,.95) if L()==0 else (i+.5)/3)+g.uniform(.01,.055)*np.sin(t+g.uniform(0,6))+.010*np.sin(3*t+g.uniform(0,6)); q=np.array([R(v) for v in y])+k+g.uniform(0,.030)*(.5+.5*np.sin(t+g.uniform(0,6)))+.006*np.abs(np.sin(2*t+g.uniform(0,6))); tube(CAB,np.c_[q*np.sin(t),y,q*np.cos(t)],k*(1 if L()==0 else 1.8),5,closed=True,mn=4)
    if L()==0:      # short cut-off ends that stick out of the knot
        for i in range(5): a=g.uniform(0,2*PI); y=g.uniform(y0,y1); q=R(y)+.012; d=np.array([math.sin(a),0,math.cos(a)]); tube(CAB,cr([d*q+[0,y,0],d*(q+.05)+[0,y+.02,0],d*(q+.07)+[.02,y-.05,0],d*(q+.05)+[.03,y-.13,.01]],3),.0042,4,g=False,mn=3)
def drop_(R,y0,y1,a0,a1,rc=.005,seed=3,lift=.0,mat=CAB):
    """cable that runs down the pole surface from (y0,a0) to (y1,a1)"""
    if L()>1: return
    g=np.random.default_rng(seed); n=6; P=[]
    for i in range(n+1): u=i/n; y=y0+(y1-y0)*u; a=math.radians(a0+(a1-a0)*u+(g.uniform(-7,7) if 0<i<n else 0)); q=R(y)+rc+.001+lift*math.sin(PI*u); P.append((q*math.sin(a),y,q*math.cos(a)))
    tube(mat,cr(P,3),rc,6 if rc>.006 else 5,mn=3,g=False)
def tbox(R,y,a,w=.16,h=.25,d=.11,mat='plastic_aged#1d1f20',lab=None,lid=True):
    """terminal box strapped to the pole; y = bottom"""
    if L()>2: return
    r=R(y+h/2)
    with at(0,y,0,ry=a):
        box(mat,-w/2,w/2,0,h,r+.012,r+.012+d,.012 if L()<2 else 0,bs=2)
        if L()<2: box(IRON,-.03,.03,.03,h-.03,r-.006,r+.014,.001)
        if L()==0:
            if lid: box(mat,-w/2-.004,w/2+.004,h*.55,h+.006,r+.012+d*.35,r+.012+d+.005,.006); [cyl('rubber#111',.008,-.022,.002,x,r+.012+d*.5,s=8,b=.001) for x in np.linspace(-w*.32,w*.32,4)]
            if lab: dq(lab,(0,h*.30 if lid else h*.62,r+.012+d),w*.72,w*.72*62/110,off=.0007)
def cabinet(R,y,a,w=.48,h=.62,d=.30,mat='paint_aged#8e9490',lab=None,lock=1):
    """grey steel network cabinet on two bracket arms; y = bottom"""
    r=R(y+h/2)
    with at(0,y,0,ry=a):
        z0=r+.05; box(mat,-w/2,w/2,0,h,z0,z0+d,.006);
        if L()<3: box(mat,-w/2-.018,w/2+.018,h,h+.022,z0-.012,z0+d+.030,.004)
        if L()<2:
            for yy in(h*.16,h*.80): box(GALV,-w*.42,w*.42,yy-.02,yy+.02,r+.004,z0+.001,.002)
            box(mat,-w/2+.02,w/2-.02,.03,h-.03,z0+d,z0+d+.007,.003)
        if L()==0:
            [box('plastic#0f1112',-w*.30,w*.30,.055+i*.018,.062+i*.018,z0+d+.0068,z0+d+.0078,0) for i in range(5)]; cyl('chrome',.011,z0+d+.007,z0+d+.016,w*.38,h*.52,axis='z',s=12); [cyl(mat,.007,yy-.03,yy+.03,-w/2+.012,z0+d+.006,s=8,b=.001) for yy in(h*.2,h*.8)]
            if lab: dq(lab,(-w*.06,h*.70,z0+d+.007),w*.52,w*.52*62/110,off=.0007)
            dq('a_panel:volt',(w*.24,h*.34,z0+d+.007),.075,.068,off=.0007); [tube(CAB,cr([(x,.0,z0+d*.45),(x*.9,-.10-.05*i,z0+d*.3),(x*.35,-.20-.06*i,r+.02),(x*.3,-.42,r+.012)],3),.007,5,g=False) for i,x in enumerate((-.12,-.02,.10))]
def cobra(l=.60,w=.28,h=.145,mat='paint_aged#8b918f',lm=8500,col=(1,.66,.34),em='em_warm',cell=True):
    """cobra-head street luminaire with prismatic drop lens: spigot at the origin, body along +z, light downwards"""
    n=seg(16,7); pro=[(-.02,.20,.34),(.10,.27,.42),(.25,.60,.66),(.42,.90,.92),(.64,1.,1.),(.84,.90,.88),(.96,.60,.58),(1.,.26,.30)]; pro=pro if L()==0 else (pro[::2]+[pro[-1]] if L()==1 else [pro[0],pro[3],pro[5],pro[7]]); Q=[]
    if L()==3: box(mat,-w*.42,w*.42,-h*.20,h*.52,l*.18,l*.97,0); dq(em,(0,-h*.20,l*.62),w*.62,l*.5,'-y',off=.012); light((0,-.12,l*.62),col,lm,(0,-1,.12),'spot',150,mat=em); return
    for t,ww,hh in pro:
        W=w/2*ww; H=h*hh; Q.append([(W*math.copysign(abs(math.cos(a))**.80,math.cos(a)),(H*.62 if math.sin(a)>0 else H*.34)*math.copysign(abs(math.sin(a))**.80,math.sin(a)),t*l) for a in np.arange(n)*2*PI/n])
    loft(mat,np.array(Q),True,True)
    with at(0,-h*.24,l*.635,s=(w*.40,h*.62,l*.30)):
        lathe(em,[(0,-1),(.40,-.93),(.72,-.70),(.93,-.36),(1,0)],18,crease=80,g=False,mn=7)
        if L()<2: lathe('alu',[(1.0,-.12),(1.10,-.06),(1.10,.10),(1.02,.16)],18,crease=30,g=False,mn=7)
    if L()==0:
        cyl(mat,.036,-.06,.075,0,0,axis='z',s=14); [screw('steel_smooth',s_*.024,-.036,.040,.007,'y',hexa=True) for s_ in(-1,1)]; box('steel_smooth',-w*.5-.004,-w*.5+.012,-.012,.012,l*.60,l*.68,.002); dq('a_muni:watt',(0,-h*.25,l*.235),.050,.050,'-y',off=.0012)
        for i in range(5): prism(mat,[(l*.40,h*.50),(l*.86,h*.46),(l*.84,h*.60),(l*.44,h*.66)],(i-2)*.040-.002,(i-2)*.040+.002,'zy',b=0)
        if cell: cyl('plastic#22384a',.036,h*.56,h*.56+.052,0,l*.24,s=16,b=.006); cyl('plastic#0d0f10',.040,h*.40,h*.57,0,l*.24,s=16)
    light((0,-h*.24-h*.62-.02,l*.62),col,lm,(0,-1,.12),'spot',150,mat=em)
def arm(H,R,hy,reach,sag=0,**kw):
    """galvanised lamp pipe: clamped beside the head of the pole, rises above it and bends over the road (+z)"""
    zc=R(H)+.100
    for y in(H-.17,H-.54):
        if L()<2:
            for sx in(-1,1): rod(GALV,(sx*(R(y)+.013),y,-R(y)-.055),(sx*(R(y)+.013),y,zc+.060),.0075,6)
            box(GALV,-R(y)-.035,R(y)+.035,y-.022,y+.022,-R(y)-.022,-R(y)-.010,.002); box(GALV,-R(y)-.035,R(y)+.035,y-.022,y+.022,zc+.030,zc+.042,.002); box(GALV,-R(y)-.030,R(y)+.030,y-.022,y+.022,zc-.042,zc-.030,.002)
        if L()==0: [cyl(GALV,.013,z,z+s_*.011,sx*(R(y)+.013),y,axis='z',s=6,b=.001) if s_>0 else cyl(GALV,.013,z-.011,z,sx*(R(y)+.013),y,axis='z',s=6,b=.001) for sx in(-1,1) for z,s_ in((zc+.042,1),(-R(y)-.022,-1))]
        elif L()==2: box(GALV,-.05,.05,y-.03,y+.03,-R(y)-.05,zc+.05,0)
    d=hy-H; P=[(0,H-.80,zc),(0,H-.30,zc),(0,H+d*.34,zc+.006),(0,H+d*.68,zc+reach*.13),(0,H+d*.90,zc+reach*.42),(0,H+d*.985,zc+reach*.74),(0,hy,zc+reach)]
    P=cr(P,4); tube(GALV,P,.030,10,rs=[.030-.005*i/(len(P)-1) for i in range(len(P))],mn=4)
    if L()==0: lathe(GALV,[(.0305,H+d*.10),(.036,H+d*.10),(.036,H+d*.10+.05),(.0305,H+d*.10+.05)],12,0,0,zc+.002,g=False); tube(CAB,cr([(.02,H-.30,-R(H)-.02),(.05,H-.10,-R(H)-.02),(.07,H-.55,zc*.4),(.03,H-.92,zc-.01),(0,H-.84,zc)],4),.006,5,g=False)
    with at(0,hy,zc+reach-.02,rx=-7): cobra(**kw)
def telering(R,y,a,seed=4,closure=True):
    """telecom hardware of a power pole: straps, hook, splice closure strapped upright, coil"""
    for yy in(y-.01,y-.34): hoop(R,yy,a=a+160)
    if L()<2:
        with at(0,y,0,ry=a): rod(GALV,(0,.0,R(y)-.01),(0,.0,R(y)+.055),.008,6); tube(GALV,[(0,.012,R(y)+.055),(0,.030,R(y)+.075),(0,.0,R(y)+.092),(0,-.026,R(y)+.075)],.006,5,closed=True,mn=4) if L()==0 else None
    if closure and L()<3:
        with at(0,0,0,ry=a+172): lathe('plastic_aged#17191a',[(0,y-.95),(.040,y-.945),(.062,y-.92),(.062,y-.60),(.052,y-.585),(.050,y-.55),(0,y-.545)] if L()<2 else [(.0,y-.95),(.062,y-.93),(.062,y-.56),(0,y-.545)],14,0,0,R(y)+.066,crease=30,mn=5)
        for yy in(y-.90,y-.66): hoop(R,yy,a=a+20,buckle=False)
    coil(R,y-.42,a+88,.20,6,.024,seed); drop_(R,y,y-.55,a+20,a+165,.007,seed+3,.02); drop_(R,y+.02,y-.95,a-30,a+190,.006,seed+5,.02)
def lvring(R,ys,a):
    """points where cables leave: spools and telecom hook on side a"""
    return [[round((R(y)+.066)*math.sin(math.radians(a)),3),round(y,3),round((R(y)+.066)*math.cos(math.radians(a)),3)] for y in ys]
def polebits(R,seed=0,ads=True):
    """number plate, stickers of tradesmen, remains of old straps"""
    wrapd('a_signs:polecode',R,2.55,.10,.11,a=8);
    if ads: s=seed%4; wrapd(('a_stick:gasf1','a_stick:gasf2','a_stick:gasf3','a_stick:fiesta')[s],R,1.62,(.14,.14,.12,.11)[s],(.09,.075,.09,.157)[s],a=18+30*s,rot=(-3,4,2,-5)[s]); wrapd(('a_stick:gato','a_stick:gasf3','a_stick:fiesta','a_stick:gasf1')[s],R,1.36 if s!=1 else 1.86,(.09,.11,.10,.14)[s],(.12,.083,.143,.09)[s],a=-46+22*s,rot=(4,-6,2,5)[s])
    hoop(R,2.96,a=70+40*seed); hoop(R,3.31,a=200)
SPOLE=dict(H=7.40,r0=.137,r1=.076); APOLE=dict(H=8.30,r0=.158,r1=.082)
def Rf(H,r0,r1): return lambda y: r0+(r1-r0)*y/H
def anch(P,ys,tel,a): R=Rf(**P); return lvring(R,ys,a)+[[round((R(tel)+.03)*math.sin(math.radians(a)),3),tel,round((R(tel)+.03)*math.cos(math.radians(a)),3)]]
YS=(7.02,6.78,6.54,6.30); YA=(7.86,7.60,7.34,7.08)
NL='real height above ground (photogrammetry): pole {h} m, lamp {l} m. arm to +z (over the road); cables run along +-x. cableAnchors: 4 low-voltage spools (top one first) on the house side -z, last = telecom hook'
@prop('utility_pole_lamp',UT,(.40,9.05,2.55),mass=620,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),cableAnchors=anch(SPOLE,YS,5.60,180),notes=NL.format(h=7.4,l=8.95))
def f():
    R=spole(SPOLE['r0'],SPOLE['r1'],SPOLE['H'],CON,DKG,2.45,.34); rack(R,YS,180); arm(7.40,R,8.95,1.72); telering(R,5.60,180,4); polebits(R,0); holes(R,3.0,6.1); drop_(R,7.05,5.75,150,196,.007,11,.012)
    ccyl(.137,0,7.4)
@prop('utility_pole_lamp_b',UT,(.42,11.0,2.75),mass=820,mat='stone',anchored=True,lods=4,ld=.42,breaks=(6,'stone'),variantOf='utility_pole_lamp',cableAnchors=anch(APOLE,YA,5.95,180),notes='the taller pole of the avenues (Angamos, Santa Cruz, Pardo, Benavides). '+NL.format(h=8.3,l=10.9))
def f():
    R=spole(APOLE['r0'],APOLE['r1'],APOLE['H'],CON,DKB,2.2); rack(R,YA,180); arm(8.30,R,10.90,1.95,lm=13500); telering(R,5.95,180,7); polebits(R,1); holes(R,2.8,6.9); drop_(R,7.95,6.1,160,200,.008,12,.012)
    if L()<3: tube('plastic_aged#2a2c2d',[((R(y)+.021)*math.sin(math.radians(232)),y,(R(y)+.021)*math.cos(math.radians(232))) for y in(0,2.2,4.4,6.4)],.020,8,mn=4)
    ccyl(.158,0,8.3)
@prop('utility_pole_lamp_2',UT,(.40,9.05,3.95),mass=650,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),cableAnchors=lvring(Rf(**SPOLE),(5.62,5.38,5.14,4.90),270)+[[-.137,4.55,0]],notes='two heads: long arm to +z (road), lower and shorter arm to -z (pavement, service road). cables run along +-x on the -x side of the pole; cableAnchors as utility_pole_lamp')
def f():
    P=SPOLE; R=spole(P['r0'],P['r1'],P['H'],CON,DKG,2.45,.34); arm(7.40,R,8.95,1.72)
    with at(ry=180): arm(6.72,R,7.86,1.05,lm=5500)
    rack(R,(5.62,5.38,5.14,4.90),270); telering(R,4.55,270,9,closure=False); polebits(R,2); holes(R,3.0,4.6)
    ccyl(.137,0,7.4)
NV='low-voltage pole without lamp: cables leave along +-z, spool rack towards -x (= the road when placed like the other utility poles). cableAnchors: spools top first, last = telecom hook'
@prop('utility_pole_lv',UT,(.36,7.95,.40),mass=590,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),cableAnchors=anch(dict(H=7.9,r0=.140,r1=.074),(7.40,7.08,6.76),5.70,270),notes=NV)
def f():
    R=spole(.140,.074,7.9); rack(R,(7.40,7.08,6.76),270); telering(R,5.70,270,14,closure=False); polebits(R,3); holes(R,2.7,6.4); drop_(R,6.72,5.2,262,215,.013,21,.006,'plastic_aged#3a2f28')
    ccyl(.140,0,7.9)
@prop('utility_pole_lv_b',UT,(.42,7.6,.46),mass=600,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),variantOf='utility_pole_lv',cableAnchors=anch(dict(H=7.55,r0=.142,r1=.078),(7.16,6.90,6.64,6.38),5.55,270),notes=NV+'; black base band, riser pipe to underground cable, splice closure')
def f():
    R=spole(.142,.078,7.55,CON,DKB,2.75,.40); rack(R,(7.16,6.90,6.64,6.38),270); telering(R,5.55,270,17); polebits(R,1,False); holes(R,3.0,6.0)
    if L()<3:
        a=math.radians(148); tube(GALV,[((R(y)+.030)*math.sin(a),y,(R(y)+.030)*math.cos(a)) for y in(-.02,1.6,3.1)],.030,10,mn=5); tube(CAB,cr([((R(y)+.024)*math.sin(a),y,(R(y)+.024)*math.cos(a)) for y in(3.05,4.4,5.6)]+[((R(6.3)+.05)*math.sin(math.radians(235)),6.36,(R(6.3)+.05)*math.cos(math.radians(235)))],3),.013,6,g=False,mn=3)
        [hoop(R,y,.018,a=20) for y in(3.02,3.9)]
    wrapd('a_stick:gasf2',R,1.72,.14,.075,a=30,rot=-4)
    ccyl(.142,0,7.55)
@prop('utility_pole_lv_box',UT,(.50,7.6,.62),mass=640,mat='stone',anchored=True,lods=4,ld=.42,breaks=(6,'stone'),variantOf='utility_pole_lv',cableAnchors=anch(dict(H=7.55,r0=.142,r1=.078),(7.16,6.90,6.64),5.75,270),notes=NV+'; grey distribution box on the +x side')
def f():
    R=spole(.142,.078,7.55); rack(R,(7.16,6.90,6.64),270); cabinet(R,3.95,90,.42,.55,.22,lab='a_panel:serial'); cabinet(R,3.12,90,.24,.30,.16) if L()<3 else None; polebits(R,2); holes(R,4.8,6.4); hoop(R,5.74,a=10); drop_(R,6.6,4.5,250,100,.012,31,.008); drop_(R,3.95,3.42,92,88,.010,32,.02)
    ccyl(.142,0,7.55); cbox(.10,.42,3.1,4.5,-.21,.21)
MVA=[[-.70,11.58,.0],[0,11.58,.0],[.70,11.58,.0],[-.176,9.30,0],[-.172,9.02,0],[-.168,8.74,0],[-.17,6.10,0]]
def mv(lamp):
    P=dict(H=11.25,r0=.190,r1=.100); R=spole(.190,.100,11.25,CON,DKB,2.3)
    box('concrete*0.92',-.84,.84,11.26,11.38,-.065,.065,.012); box('concrete*0.92',-.115,.115,11.02,11.262,-.115,.115,.010)
    if L()<2: [rod(GALV,(s_*.52,11.27,.0),(s_*.095,10.72,.0),.012,6) for s_ in(-1,1)]; hoop(R,10.68,.05,GALV,buckle=False,t=.006)
    for x in(-.70,0,.70): insul(x,11.46,0,1.25)
    rack(R,(9.30,9.02,8.74),270); telering(R,6.10,270,23); polebits(R,0); holes(R,3.0,8.5,.42)
    wrapd('a_stick:peligro',R,3.05,.22,.142,a=0); wrapd('a_stick:peligro',R,3.05,.22,.142,a=180)
    if L()<2: # drop-out fuses and jumpers on the pavement side
        for i,x in enumerate((-.42,0,.42)): rod('porcelain#5a2f1c',(x,10.35,.20),(x,10.64,.16),.028,10); rod(GALV,(x,10.34,.235),(x,10.62,.225),.010,6); tube(CAB,cr([(x*1.66,11.46,.02),(x*1.3,11.05,.10),(x,10.66,.16)],4),.006,5,g=False)
        box(IRON,-.52,.52,10.44,10.50,.100,.150,.003)
    if lamp:
        zc=R(8.2)+.02; tarm_=[(0,7.55,zc),(0,7.95,zc+.04),(0,8.42,zc+.45),(0,8.60,zc+1.15),(0,8.63,zc+1.75)]; P_=cr(tarm_,4); tube(GALV,P_,.030,10,rs=[.030-.005*i/(len(P_)-1) for i in range(len(P_))],mn=4); [hoop(R,y,.045,GALV,buckle=False,t=.012) for y in(7.58,7.90)]
        with at(0,8.63,zc+1.73,rx=-7): cobra(lm=11000)
    ccyl(.190,0,11.3); cbox(-.84,.84,11.2,11.7,-.09,.09)
NM='medium-voltage pole (10 kV): concrete cross-arm along x, cables leave along +-z. cableAnchors: 3 conductors at 11.58 m, 3 low-voltage spools towards -x, last = telecom hook'
@prop('utility_pole_mv',UT,(1.7,11.75,.6),mass=1350,mat='stone',anchored=True,lods=4,ld=.42,breaks=(7,'stone'),cableAnchors=MVA,notes=NM)
def f(): mv(False)
@prop('utility_pole_mv_lamp',UT,(1.7,11.75,2.5),mass=1370,mat='stone',anchored=True,lods=4,ld=.42,breaks=(7,'stone'),variantOf='utility_pole_mv',cableAnchors=MVA,notes=NM+'; street lamp towards +z at 8.6 m')
def f(): mv(True)
# ------------------------------------------------------------------ telephone poles
NT='telephone and television pole: cables leave along +-z, terminal box and coil towards +x (pavement). cableAnchors: the two rings of the crown, main bundle last'
def crown(R,y,seed=0):
    """two hook rings with the black knot of cables"""
    for k,yy in enumerate((y,y-.27)):
        hoop(R,yy-.012,.028,GALV,buckle=False,t=.005)
        if L()<2:
            for i in range(6 if L()==0 else 3):
                a=360*i/(6 if L()==0 else 3)+30*k+seed*17
                with at(0,yy,0,ry=a): rod(GALV,(0,0,R(yy)),(0,0,R(yy)+.050),.006,5); tube(GALV,[(0,0,R(yy)+.050),(0,.020,R(yy)+.064),(0,.0,R(yy)+.078),(0,-.022,R(yy)+.066)],.005,5,mn=3) if L()==0 else None
    lash(R,y-.31,y+.03,11,seed+2)
    if L()==2: lathe(CAB,[(R(y)+.01,y-.30),(R(y)+.035,y-.16),(R(y)+.01,y+.03)],8,g=False)
def tel(R,yc,seed,box_=True):
    crown(R,yc,seed)
    if box_: tbox(R,yc-1.02,90,lab='a_muni:caja_onda' if seed%2==0 else 'a_muni:caja_senal'); coil(R,yc-1.62,96,.21,7,.026,seed+40); [drop_(R,yc-.28,yc-.78,a0,84+i*6,.005,seed*7+i,.02) for i,a0 in enumerate((20,70,140))]; drop_(R,yc-.25,yc-1.42,-50,70,.006,seed+61,.03); drop_(R,yc-1.02,yc-1.60,94,120,.006,seed+62,.03)
    [hoop(R,y,a=40*i) for i,y in enumerate((yc-1.05,yc-2.35,yc-3.6))]
TA=[[-.104,7.86,0],[-.106,7.59,0]]
@prop('telephone_pole',UT,(.42,8.42,.46),mass=430,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),cableAnchors=TA,notes=NT)
def f(): R=spole(.108,.063,8.28,OLD,DKB,2.2,cone=.13,s=16); tel(R,7.86,0); holes(R,2.5,7.3,.35); wrapd('a_stick:gasf1',R,1.58,.13,.083,a=60,rot=3); wrapd('a_stick:gato',R,1.72,.09,.12,a=-20,rot=-4); wrapd('a_signs:polecode',R,2.42,.085,.093,a=100); ccyl(.108,0,8.3)
@prop('telephone_pole_b',UT,(.40,8.0,.44),mass=190,mat='metal',anchored=True,lods=4,ld=.42,breaks=(4,'metal'),variantOf='telephone_pole',cableAnchors=[[-.097,7.62,0],[-.097,7.35,0]],notes=NT+'; stepped steel tube, thick dark green foot')
def f():
    lathe(DKG,[(.090,-.05),(.088,0),(.088,2.28),(.060,2.36)],16,crease=20); lathe('paint_aged#b4ada0',[(.060,2.355),(.060,5.2),(.054,5.24),(.054,7.92),(.045,7.945),(0,7.95)],16,crease=20); R=lambda y: .088 if y<2.3 else .060 if y<5.2 else .054
    tel(R,7.62,1); wrapd('a_stick:gasf2',lambda y:.088+0*y,1.55,.13,.07,a=60,rot=-3); wrapd('a_stick:fiesta',lambda y:.088+0*y,1.5,.10,.143,a=-30,rot=4)
    ccyl(.088,0,2.3); ccyl(.06,2.3,7.95)
@prop('telephone_pole_c',UT,(.42,9.42,.46),mass=460,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),variantOf='telephone_pole',cableAnchors=[[-.107,8.80,0],[-.110,8.53,0]],notes=NT+'; taller pole painted black all over (Av. Angamos, Av. Santa Cruz)')
def f(): R=spole(.118,.064,9.26,'paint_aged#24272a',cone=.14,s=16); tel(R,8.80,2); coil(R,6.55,-80,.25,8,.03,77); holes(R,2.5,8.2,.36); wrapd('a_stick:gasf3',R,1.62,.12,.09,a=50,rot=5); wrapd('a_stick:fiesta',R,1.5,.10,.143,a=-60,rot=-3); ccyl(.118,0,9.3)
@prop('telephone_pole_box',UT,(.62,8.42,.72),mass=490,mat='stone',anchored=True,lods=4,ld=.42,breaks=(6,'stone'),variantOf='telephone_pole',cableAnchors=TA,notes=NT+'; grey steel network cabinets at 6.2 and 7 m')
def f():
    R=spole(.108,.063,8.28,'concrete#e9e2d4*0.74',DKB,2.2,cone=.13,s=16); tel(R,7.86,3,False); cabinet(R,5.95,90,.50,.64,.30,lab='a_muni:caja_onda'); cabinet(R,6.90,-90,.30,.38,.20,'paint_aged#6f7675',lab='a_muni:caja_senal'); coil(R,5.35,110,.22,7,.03,51); [drop_(R,7.55,6.65,a0,60+i*25,.006,80+i,.03) for i,a0 in enumerate((10,60,130,200))]; holes(R,2.5,5.6,.35); polebits(R,3)
    ccyl(.108,0,8.3); cbox(.10,.46,5.95,6.6,-.25,.25)
# ------------------------------------------------------------------ park lamps with two and three globes
def opal(x,y,z,R,up=1):
    """opal white globe with its cup; the globe itself is the emitter"""
    with at(x,y,z,s=1 if up>0 else (1,-1,1)):
        with keep(): sphere('em_glow',R,s=26)
        lathe(BLK,[(R*.30,-R*1.22),(R*.36,-R*1.10),(R*.52,-R*.96),(R*.55,-R*.84),(R*.50,-R*.83)],20,crease=30,g=False);
        if L()==0: lathe(BLK,[(0,R*1.04),(R*.05,R*1.03),(R*.05,R*.995)][::-1],10,g=False)
@prop('street_lamp_park_2',SL,(1.12,3.74,.46),mass=120,anchored=True,lods=4,breaks=(4,'metal'),notes='two clear globes along x on a dark green tube with flat cap (Av. Arequipa, La Paz, Schell); globes above the brackets')
def f():
    G='paint_aged#1c3a30'; lathe('concrete*0.92',[(.185,-.05),(.182,0),(.178,.055),(.166,.070),(0,.074)],24,crease=30); lathe(G,[(.098,.070),(.098,.082),(.061,.086)],20,crease=30); cyl(G,.057,.08,3.52,s=18,cap='top',b=.004); lathe(G,[(.057,3.49),(.066,3.494),(.066,3.526),(.050,3.538),(0,3.540)],18,crease=30)
    if L()==0: [screw(GALV,.080*math.cos(a),.082,.080*math.sin(a),.009,'y',hexa=True) for a in np.arange(4)*PI/2+PI/4]; door(.44,.057,.066,.20,G); [lathe(G,[(.057,y),(.0605,y),(.0605,y+.05),(.057,y+.05)],16,g=False) for y in(3.10,3.24)]; wrapd('a_stick:gato',lambda y:.057+0*y,1.55,.08,.107,a=30,rot=3)
    for s in(-1,1):
        tube(G,cr([(s*.052,3.17,0),(s*.13,3.105,0),(s*.24,3.075,0),(s*.32,3.095,0),(s*.335,3.165,0)],4),.0165,8,mn=4)
        if L()==0: tube(G,cr([(s*.055,3.275,0),(s*.12,3.225,0),(s*.17,3.105,0)],3),.008,6)
        lathe(G,[(.024,3.15),(.050,3.160),(.095,3.185),(.112,3.215),(.112,3.232),(.100,3.234)],22,s*.335,crease=40); globe(s*.335,3.425,0,.220)
        light((s*.335,3.43,0),(1,.78,.53),3000,(0,-1,0),'point',360,mat='em_warm')
    ccyl(.18,0,.07); ccyl(.06,.07,3.54); cbox(-.56,.56,3.18,3.65,-.22,.22)
@prop('street_lamp_park_3',SL,(1.36,4.62,.86),mass=160,anchored=True,lods=4,breaks=(4,'metal'),notes='Av. Pardo median: black octagonal pole, one opal globe on top and two hanging from a cross-arm along x, ring basket with yellow flowers at 3.0 m')
def f():
    I_=BLK; n=8 if L()<3 else 6
    lathe(I_,[(.175,-.03),(.175,.05),(.140,.085),(.135,.42),(.148,.45),(.148,.48),(.108,.53)],n,crease=25,mn=6); octpole(I_,.100,.048,.51,4.06,8)
    if L()<2: lathe(I_,[(.060,3.52),(.074,3.53),(.074,3.56),(.060,3.57)],n,crease=25,mn=6); lathe(I_,[(.076,2.62),(.090,2.63),(.090,2.66),(.076,2.67)],n,crease=25,mn=6)
    if L()==0: door(.15,.127,.085,.2,I_); dq('a_stick:emblem',(0,.98,.0925),.11,.11,off=.003)
    for s in(-1,1): prism(I_,[(s*x,y) for x,y in((.0,3.64),(.0,3.90),(.10,3.895),(.42,3.835),(.515,3.83),(.515,3.760),(.42,3.755),(.16,3.69))],-.024,.024,b=.004); opal(s*.47,3.505,0,.200,-1); light((s*.47,3.50,0),(1,.90,.76),2200,(0,-1,0),'point',360,mat='em_glow')
    lathe(I_,[(.050,4.03),(.070,4.045),(.070,4.07),(.052,4.085),(.048,4.12),(.066,4.17),(.104,4.21)],20); opal(0,4.40,0,.212); light((0,4.40,0),(1,.90,.76),2600,(0,-1,0),'point',360,mat='em_glow')
    # basket: two hoops, uprights and coir liner round the pole
    Rb=.36; [tube(IRON,np.c_[r*np.cos(t),np.full(len(t),y),r*np.sin(t)],.007,6,closed=True,mn=3) for r,y in((Rb,3.02),(Rb*.80,2.86)) for t in(np.linspace(0,2*PI,seg(32,10),endpoint=False),)] if L()<3 else None
    if L()<2: [rod(IRON,(.07*math.cos(a),3.02,.07*math.sin(a)),(Rb*math.cos(a),3.02,Rb*math.sin(a)),.007,5) for a in np.arange(4)*PI/2+PI/4]; [tube(IRON,[(Rb*math.cos(a),3.02,Rb*math.sin(a)),(Rb*.80*math.cos(a),2.86,Rb*.80*math.sin(a)),(.30*Rb*math.cos(a),2.78,.30*Rb*math.sin(a))],.0045,4,mn=3) for a in np.arange(12 if L()==0 else 6)*2*PI/(12 if L()==0 else 6)]
    lathe('wicker*0.6',[(.05,2.775),(Rb*.32,2.785),(Rb*.78,2.862),(Rb*.985,3.015),(Rb*.94,3.018)],24,crease=60); lathe('wicker*0.35',[(Rb*.94,2.995),(.06,3.0)],16,g=False)
    flowerbed(.33,2.99,34,('#f2b90c','#f7cf2a','#eaa009','#f6e27a'),31,.038,.17); g=np.random.default_rng(8); a=g.uniform(0,2*PI,150); leaves('leaf',np.c_[np.cos(a)*Rb,3.02-g.uniform(0,.20,150),np.sin(a)*Rb],np.c_[np.cos(a)*.5,-g.uniform(.3,1,150),np.sin(a)*.5],.065,('#6a8f3c','#88a850','#557a30'),w=.7,seed=9)
    ccyl(.165,0,.52); ccyl(.08,.52,4.15); cbox(-.68,.68,3.3,3.92,-.2,.2); ccyl(.38,2.77,3.2); ccyl(.21,4.19,4.62)
# ------------------------------------------------------------------ street lamps with swan-neck pipes
# swan-neck pipes ("pastorales"), outline measured on photographs: (reach, rise), both 0..1 above the head of the pole
NECK=[(0,0),(0,.10),(.012,.24),(.07,.475),(.205,.68),(.415,.83),(.66,.93),(1,1)]; NECKS=[(0,0),(0,.30),(0,.56),(.085,.75),(.30,.87),(.62,.94),(1,1)]
def clampset(R,ys,zc,both):
    """through-bolted clamps that hold one or two lamp pipes beside the head of a pole"""
    for y in ys:
        zb=-zc-.060 if both else -R(y)-.055
        if L()<2:
            for sx in(-1,1): rod(GALV,(sx*(R(y)+.013),y,zb),(sx*(R(y)+.013),y,zc+.060),.0075,6)
            e=R(y)+.035; [box(GALV,-e,e,y-.022,y+.022,a,b,.002) for s_ in((1,-1) if both else (1,)) for a,b in(sorted((s_*(zc+.030),s_*(zc+.042))),sorted((s_*(zc-.042),s_*(zc-.030))))]
            if not both: box(GALV,-e,e,y-.022,y+.022,-R(y)-.022,-R(y)-.010,.002)
        if L()==0: [cyl(GALV,.013,min(z,z+s_*.011),max(z,z+s_*.011),sx*(R(y)+.013),y,axis='z',s=6,b=.001) for sx in(-1,1) for z,s_ in((zc+.042,1),(-zc-.042 if both else -R(y)-.022,-1))]
        elif L()==2: box(GALV,-.05,.05,y-.03,y+.03,zb,zc+.05,0)
def neck(H,z0,rise,reach,shape=NECK,tilt=10,r=.030,mat=GALV,tail=.62,**kw):
    """one pipe towards +z, z0 = distance of its foot from the pole axis; the luminaire goes on in the direction of the end"""
    Q=cr(([(0,H-tail,z0)] if tail else [])+[(0,H+rise*v,z0+reach*u) for u,v in shape],4); n=len(Q)-1; tube(mat,Q,r,10,rs=[r-.005*i/n for i in range(n+1)],mn=4)
    with at(0,H+rise-.004,z0+reach-.02,rx=-tilt): cobra(**kw)
def hook(R,y,a,d):
    """eye bolt that carries a cable at the distance d from the pole axis"""
    hoop(R,y-.010,.020,GALV,buckle=False,t=.004)
    if L()<2:
        with at(0,y,0,ry=a): rod(GALV,(0,0,R(y)-.01),(0,0,d-.014),.006,5); tube(GALV,[(0,.014*math.sin(t),d+.014*math.cos(t)) for t in np.linspace(0,2*PI,7,endpoint=False)],.004,4,closed=True,mn=3) if L()==0 else None
def feeder(R,H,zc,s_=1): 
    """supply cable from the underground riser hole up into the pipe"""
    if L()==0: tube(CAB,cr([(.02,H-.30,-s_*(R(H)+.02)),(.05,H-.10,-s_*(R(H)+.02)),(.07,H-.55,s_*zc*.4),(.03,H-.80,s_*(zc-.01)),(0,H-.66,s_*zc)],4),.006,5,g=False)
def polefoot(R):
    if L()<2: box('paint_aged#3b3f41',-.05,.05,.86,1.12,R(1)-.010,R(1)+.010,.006); [screw(GALV,0,y,R(1)+.010,.008) for y in(.885,1.095)]
def clamplamp(P,seed,necks,band=DKB,bh=1.9,anchors=()):
    R=spole(P['r0'],P['r1'],P['H'],CON,band,bh); H=P['H']; zc=R(H)+.085; clampset(R,(H-.14,H-.48),zc,len(necks)>1)
    for s_,kw in necks:
        with at(ry=0 if s_>0 else 180): neck(H,zc,**kw)
    [hook(R,y,a,d) for y,a,d in anchors]; feeder(R,H,zc); polebits(R,seed); polefoot(R); holes(R,2.7,H-1.2,.36); ccyl(P['r0'],0,H)
LSH=dict(shape=NECKS,rise=2.36,reach=1.18,tilt=24,r=.026,lm=8500); LLO=dict(rise=2.70,reach=3.05,tilt=11,lm=13500,l=.66,w=.30)
@prop('street_lamp_street',SL,(.36,10.0,2.0),mass=600,mat='stone',anchored=True,lods=4,ld=.42,breaks=(5,'stone'),cableAnchors=[[0,6.28,-.13],[0,5.45,-.13]],notes='lamp post of the streets: concrete pole 7.35 m, steep swan-neck pipe to +z, sodium head at 9.8 m. cableAnchors: feeder cable of the lighting, telephone cable')
def f(): clamplamp(dict(H=7.35,r0=.132,r1=.076),0,[(1,LSH)],DKG,2.2,((6.28,180,.13),(5.45,180,.13)))
@prop('street_lamp_avenue',SL,(.40,11.1,4.1),mass=820,mat='stone',anchored=True,lods=4,ld=.42,breaks=(6,'stone'),cableAnchors=[[0,7.5,-.15],[0,6.1,-.16]],notes='lamp post of the avenues and the coast road: concrete pole 8.3 m, long swan-neck pipe to +z (3 m), sodium head at 11 m. cableAnchors as street_lamp_street')
def f(): clamplamp(APOLE,1,[(1,LLO)],anchors=((7.5,180,.15),(6.1,180,.16)))
@prop('street_lamp_double',SL,(.40,11.1,7.8),mass=860,mat='stone',anchored=True,lods=4,ld=.42,breaks=(6,'stone'),cableAnchors=[[.14,7.5,0],[.15,6.1,0]],notes='median post of the avenues and the coast road: concrete pole 8.3 m, long swan-neck pipes to +z and -z, heads at 11 m')
def f(): clamplamp(APOLE,2,[(1,LLO),(-1,LLO)],anchors=((7.5,90,.14),(6.1,90,.15)))
def steelmast(angs,spots=()):
    """dark green stepped steel mast of the roundabouts and squares with a crown of long swan-neck pipes"""
    G='paint_aged#22302b'; H=7.0; R=lambda y: .128 if y<4.4 else .072
    cb('concrete*0.92',0,-.04,0,.62,.10,.62,.012); box(G,-.21,.21,.06,.082,-.21,.21,.003); lathe(G,[(.130,.082),(.128,.10),(.128,4.36),(.118,4.42),(.080,4.48),(.074,4.52),(.072,H-.55)],18,crease=30); lathe(G,[(.072,H-.56),(.094,H-.55),(.094,H+.02),(.060,H+.05),(0,H+.055)],18,crease=30)
    if L()<2:
        for a in range(4):
            with at(0,.082,0,ry=90*a+45): prism(G,[(.124,0),(.225,0),(.225,.015),(.126,.20)],-.005,.005,'xy',b=.001)
        lathe(G,[(.128,2.30),(.134,2.305),(.134,2.345),(.128,2.35)],18,g=False)
    if L()==0: [screw('rust',sx*.165,.082,sz*.165,.016,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]; door(.70,.122,.10,.30,G); wrapd('a_stick:gasf1',lambda y:.128+0*y,1.60,.14,.09,a=24,rot=-3); wrapd('a_stick:fiesta',lambda y:.128+0*y,1.45,.11,.157,a=-40,rot=4)
    for a in angs:
        with at(ry=a): neck(H-.06,.082,3.10,3.05,tilt=11,mat=G,tail=.40,lm=13500,l=.66,w=.30); [box(G,-.030,.030,y-.02,y+.02,.080,.110,.002) for y in(H-.14,H-.40)] if L()<2 else None
    for a in spots:
        with at(0,4.72,0,ry=a): rod(G,(0,.02,.06),(0,.02,.20),.018,8); projector(0,.02,.20,0,42,9000)
    if spots: lathe(G,[(.074,4.66),(.086,4.665),(.086,4.80),(.074,4.805)],16,g=False)
    ccyl(.13,.06,H); cbox(-.31,.31,0,.06,-.31,.31)
@prop('street_lamp_double_b',SL,(.62,10.2,7.7),mass=340,anchored=True,lods=4,ld=.42,breaks=(5,'metal'),variantOf='street_lamp_double',notes='roundabouts (ovalos) and squares: dark green stepped steel mast, long swan-neck pipes to +z and -z, heads at 10 m, two small projectors at 4.9 m')
def f(): steelmast((0,180),(65,-65))
@prop('street_lamp_triple',SL,(6.7,10.2,5.8),mass=370,anchored=True,lods=4,ld=.42,breaks=(5,'metal'),notes='mast of street_lamp_double_b with three pipes: +z and 120 degrees to either side')
def f(): steelmast((0,120,240))
@prop('street_lamp_quad',SL,(7.7,10.2,7.7),mass=400,anchored=True,lods=4,ld=.42,breaks=(5,'metal'),notes='mast of street_lamp_double_b with four pipes: +-z and +-x')
def f(): steelmast((0,90,180,270))
# ------------------------------------------------------------------ floodlights
def projector(x,y,z,yaw=0,tilt=38,lm=24000):
    """LED sports floodlight on a U-bracket; bracket pivot at x,y,z, light to +z and down by tilt degrees"""
    w,h,d=.44,.33,.075
    with at(x,y,z,ry=yaw):
        if L()<2: [box(IRON,s*(w/2+.012)-.004,s*(w/2+.012)+.004,0,.215,-.022,.022,.001) for s in(-1,1)]; box(IRON,-w/2-.016,w/2+.016,-.004,.004,-.022,.022,.001)
        with at(0,.195,0,rx=tilt):
            box('alu#5b6164',-w/2,w/2,-h/2,h/2,-d/2,d/2,.010);
            if L()<2: [box('alu#5b6164',-w/2+.02,w/2-.02,yy-.0022,yy+.0022,-d/2-.030,-d/2,0) for yy in np.linspace(-h*.42,h*.42,11 if L()==0 else 5)]
            dq('em_cool',(0,.0,d/2),w-.05,h-.05,off=.0012)
            if L()==0: frame('alu#3d4245',-w/2+.004,w/2-.004,-h/2+.004,h/2-.004,d/2,d/2+.008,.022,.002); box('alu#454b4e',-.10,.10,-.05,.05,-d/2-.075,-d/2-.028,.006); [cyl('steel_smooth',.013,s*(w/2+.016)-.004,s*(w/2+.016)+.004,0,0,axis='x',s=8) for s in(-1,1)]
            light((0,0,d/2+.03),(.93,.97,1),lm,(0,0,1),'spot',95,mat='em_cool')
def flood(n):
    m='galv'; H=9.0; cb('concrete',0,-.03,0,.56,.09,.56,.012); box(m,-.19,.19,.06,.080,-.19,.19,.003); lathe(m,[(.093,.080),(.091,.09),(.055,H-.30),(.052,H-.02),(.046,H),(0,H+.004)],16,crease=30)
    if L()<2:
        for a in range(4):
            with at(0,.080,0,ry=90*a): prism(m,[(.088,0),(.165,0),(.165,.015),(.090,.17)],-.004,.004,'xy',b=.001)
    if L()==0: [screw('rust',sx*.150,.080,sz*.150,.015,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]; door(.62,.087,.09,.26,m); lathe(m,[(.0745,4.45),(.081,4.45),(.081,4.62),(.074,4.62)],16,g=False)
    rows={1:[(8.72,(0,),(0,))],2:[(8.72,(-.42,.42),(-14,14))],3:[(8.72,(-.62,0,.62),(-20,0,20))],4:[(8.72,(-.42,.42),(-14,14)),(8.02,(-.42,.42),(-16,16))]}[n]
    for y,xs,yw in rows:
        w=max(abs(x) for x in xs)+.26; box(m,-w,w,y-.03,y+.03,.066,.126,.003) if n>1 else box(m,-.05,.05,y-.04,y+.03,.0,.15,.003)
        if L()<2: lathe(m,[(.060,y-.05),(.066,y-.05),(.066,y+.05),(.060,y+.05)],14,g=False); [box(m,s*.074-.004,s*.074+.004,y-.03,y+.03,-.06,.07,.001) for s in(-1,1)]; box('plastic_aged#c7cac6',-.09,.09,y-.62,y-.34,.055,.150,.008)
        for x,q in zip(xs,yw): projector(x,y+.034,.096 if n>1 else .11,q)
        if L()==0: [tube(CAB,cr([(x,y+.18,.05),(x*.75,y+.02,.02),(x*.3,y-.05,.05),(.02,y-.36,.10)],3),.006,5,g=False) for x in xs]
    ccyl(.093,.06,H); cbox(-.28,.28,0,.06,-.28,.28)
NF='sports ground and huaca floodlight mast, 9 m; projectors face +z, tilted 38 degrees down (em_cool). Look of the real masts is not documented: usual galvanised pole with LED projectors'
@prop('floodlight_pole',SL,(1.4,9.15,.6),mass=230,anchored=True,lods=4,ld=.42,breaks=(4,'metal'),notes='two projectors; '+NF)
def f(): flood(2)
for n_ in(1,3,4):
    @prop(f'floodlight_pole_{n_}',SL,((.56,9.15,.6) if n_==1 else (1.8,9.15,.6) if n_==3 else (1.4,9.15,.6)),mass=210+n_*12,anchored=True,lods=4,ld=.42,breaks=(4,'metal'),variantOf='floodlight_pole',notes=f'{n_} projector(s); '+NF)
    def f(n=n_): flood(n)
# ------------------------------------------------------------------ totems, blades, advert panels
TGR='paint#17603a'
@prop('totem_info',SF,(.78,2.12,.16),mass=165,anchored=True,lods=3,breaks=(4,'metal'),notes='dark green slab of the parks, printed on both sides (+z and -z)',
  textPanel=dict(note='optional: paint the real name of the park over the printed heading, opaque in bg colour #17603a, text #f3f3ee: small "Parque", then the name bold in 1-3 lines, left aligned; rects are centre [x,y,z], w,h and facing yaw (rad)',bg='#17603a',fg='#f3f3ee',panels=[dict(c=[0,1.9,.0815],w=.66,h=.33,yaw=0.0,blade='A'),dict(c=[0,1.9,-.0815],w=.66,h=.33,yaw=3.1416,blade='A')]))
def f():
    box('concrete*0.9',-.44,.44,-.03,.012,-.13,.13,.006); box('metal_dark',-.35,.35,.012,.05,-.055,.055,.002); prism(TGR,rrect(.78,.16,.014,3),.05,2.108,'xz',b=.003); prism('alu',rrect(.772,.152,.012,3),2.108,2.120,'xz',b=.003)
    for s in(1,-1):
        with at(ry=0 if s>0 else 180):
            dq('a_muni:totem',(0,2.10-.63,.080),.754,1.257,off=.0009); dq('a_muni:verde',(0,.448,.080),.754,.787,off=.0009)
            if L()==0: box('steel_brushed',.389,.391,.35,.62,-.03,.03,0) if s>0 else None; [cyl('steel_brushed',.0055,.0795,.0825,x,y,axis='z',s=8,b=.0008) for x in(-.366,.366) for y in(.075,2.085)]
    cbox(-.39,.39,0,2.12,-.08,.08)
def blade_(art,col,dark):
    """public telephone in an advertising blade: aluminium frame, logo on both faces, phone pod with side fins on the +z face"""
    W,H,D=.72,2.88,.11
    box('concrete*0.92',-.46,.46,-.04,.02,-.26,.26,.008); box('metal_dark',-W/2+.03,W/2-.03,.02,.10,-D/2+.01,D/2-.01,.003)
    for s in(-1,1): prism('alu',rrect(.045,D+.014,.012,2,s*(W/2-.0225),0),.10,H,'xz',b=.003)
    box('alu',-W/2+.045,W/2-.045,H-.050,H,-D/2-.004,D/2+.004,.003); box('alu',-W/2+.045,W/2-.045,.10,.150,-D/2-.004,D/2+.004,.003); box(dark,-W/2+.045,W/2-.045,.150,H-.050,-D/2+.010,D/2-.010,0)
    for s in(1,-1):
        with at(ry=0 if s>0 else 180):      # the pod face shows icon and tagline, plain colour (a stretched strip of the print) between them
            ya,yb=.151,H-.051; w=W-.092; yy=lambda v: yb+(ya-yb)*v; a,b=(.205,.815) if 'onda' in art else (.235,.70)
            for v0,v1,u0,u1 in(((0,1,0,1),) if s<0 else ((0,a,0,a),(a,.268,a-.006,a-.001),(.665,b,b+.001,b+.004),(b,1,b,1))): dq(art,(0,(yy(v0)+yy(v1))/2,D/2-.010),w,abs(yy(v0)-yy(v1)),off=.0012,sub=(0,u0,1,u1))
    # pod
    y0,y1=1.02,2.06; z=D/2-.008
    for s in(-1,1): prism(col,[(z,y0+.10),(z+.13,y0+.02),(z+.30,y0+.36),(z+.36,y1-.30),(z+.20,y1),(z,y1)],s*.302-.009,s*.302+.009,'zy',b=.004)
    surf(col,lambda u,v:((u-.5)*.588,y1-.02+.05*np.sin(v*PI),z+.21*(1-v)+.002),1,seg(5,2),thick=.010); box('steel_brushed',-.293,.293,y0+.10,y1-.02,z,z+.012,.002)
    box('steel_brushed',-.130,.130,1.20,1.66,z+.012,z+.105,.012); dq('a_panel:payphone',(0,1.43,z+.105),.23,.40,off=.0006); dq('a_stick:ondafon' if 'onda' in art else 'a_stick:senal',(0,1.86,z+.012),.40,.109 if 'onda' in art else .144,off=.0008)
    if L()<2:
        box('plastic#0d0e0f',-.215,-.155,1.32,1.62,z+.012,z+.100,.012); sdf('plastic#101214',S.u(S.cap((-.185,1.35,z+.135),(-.185,1.58,z+.135),.016),S.ell((-.185,1.355,z+.123),(.030,.030,.032)),S.ell((-.185,1.575,z+.123),(.030,.030,.032)),k=.03),(-.24,1.29,z+.06),(-.13,1.63,z+.19),.006,420,key='h')
        t=np.linspace(0,1,16); p=np.c_[-.185+.10*np.sin(PI*t),1.32-.26*np.sin(PI*t)**.8,z+.125-.03*t]; tube('chrome',p,.0055,6,g=False); box('steel_brushed',-.03,.06,1.205,1.255,z+.105,z+.120,.004); box('plastic#0c0d0e',-.02,.05,1.212,1.248,z+.1202,z+.121,0); prism('steel_brushed',[(z+.01,1.09),(z+.20,1.10),(z+.20,1.112),(z+.01,1.135)],-.285,.285,'zy',b=.002)
    if L()==0: [screw('steel_smooth',s*(W/2-.0225),y,D/2+.007,.006) for s in(-1,1) for y in(.22,1.0,2.0,2.76)]; dq('a_stick:gasf2',(.18,.86,D/2-.010),.12,.064,off=.0022,rot=4)
    ccyl(.05,0,.1); cbox(-W/2,W/2,.02,H,-D/2,D/2); cbox(-.31,.31,y0+.05,y1+.03,D/2,D/2+.33)
@prop('payphone',SF,(.92,2.90,.60),mass=145,anchored=True,lods=4,breaks=(7,'metal'),notes='public telephone of the avenues: advertising blade with the phone pod on the +z side (Ondafon)')
def f(): blade_('a_muni:tel_onda','paint_aged#5a2a86','paint_aged#3b1a58')
@prop('payphone_b',SF,(.92,2.90,.60),mass=145,anchored=True,lods=4,breaks=(7,'metal'),variantOf='payphone',notes='same as payphone, other operator (Senal+)')
def f(): blade_('a_muni:tel_senal','paint_aged#0a4f7a','paint_aged#073a5c')
@prop('mupi',SF,(1.36,2.72,.36),mass=260,mat='glass',anchored=True,lods=4,breaks=(9,'glass'),notes='lit pavement advert panel: poster on +z (em_ads), walking map of the district on -z')
def f():
    F_='paint#3a342c'; box('concrete*0.9',-.50,.50,-.04,.015,-.20,.20,.006); prism(F_,rrect(.62,.17,.03,3),.015,.62,'xz',b=.004); prism(F_,rrect(1.34,2.06,.07,5,0,1.68),-.085,.085,'xy',b=.010)
    if L()<2: prism('galv',rrect(.70,.22,.03,3),.015,.030,'xz',b=.002)
    dq('em_ads:sh_neblina',(0,1.70,.085),1.18,1.70,off=.0015); dq('a_muni:mapa',(0,1.70,-.085),1.17,1.70,'-z',off=.0015)
    for s in(1,-1):
        with at(ry=0 if s>0 else 180):
            if L()<2: frame('paint#2b261f',-.622,.622,.805,2.595,.0855,.098,.034,.003); dq('glass_clear',(0,1.70,.094),1.18,1.72)
            if L()==0: [cyl('steel_smooth',.006,.098,.1005,x,y,axis='z',s=8,b=.0008) for x in(-.605,.605) for y in(.83,1.70,2.57)]
    light((0,1.70,.14),(1,.98,.94),900,(0,0,1),'point',mat='em_ads'); cbox(-.67,.67,.64,2.72,-.095,.095); cbox(-.31,.31,0,.64,-.085,.085)
# ------------------------------------------------------------------ sunken recycling containers
@prop('container_underground',SF,(2.05,1.16,.86),mass=330,anchored=True,lods=4,breaks=(6,'metal'),notes='street part of two sunken recycling containers: drop boxes along x with node lid_a / lid_b (hinge x), steel frame and chequer plate flush with the pavement')
def f():
    box('steel_brushed',-1.02,1.02,-.05,.012,-.43,.43,.003); box('metal_dark',-.985,.985,-.045,.0145,-.395,.395,.001)
    if L()==0:
        for i in range(27):
            for j in range(11):
                x,z=-.95+i*.073,-.365+j*.073
                if abs(abs(x)-.51)<.43 and abs(z)<.34: continue
                with at(x,.0145,z,ry=45 if (i+j)%2 else -45): box('steel_brushed*0.55',-.016,.016,0,.0022,-.0045,.0045,0)
        [box('steel_brushed',s*.96-.03,s*.96+.03,.0145,.018,-.05,.05,.001) for s in(-1,1)]
    for k,(x,art,c) in enumerate(((-.51,'a_muni:cont_papel','#1f5fa8'),(.51,'a_muni:cont_env','#c79600'))):
        with at(x):
            B='paint_aged#d9dbd6'; prism(B,rrect(.80,.66,.06,4),.012,1.00,'xz',b=.006); prism('paint_aged'+c,rrect(.812,.672,.064,4),.86,.955,'xz',b=.004); loft(B,[ring4(.80,1.00,.06,3,.66),ring4(.80,1.012,.06,3,.66),ring4(.74,1.075,.06,3,.58),ring4(.52,1.115,.06,3,.36)],False,True,crease=35)
            prism('metal_dark',rrect(.82,.68,.066,4),.012,.075,'xz',b=.002)
            box('plastic#0c0d0e',-.27,.27,.60,.80,.322,.3345,.002)
            with node('lid_a' if k==0 else 'lid_b',(0,.815,.338),type='hinge',axis='x',range=(-70,0)): box('steel_brushed',-.285,.285,.585,.815,.336,.346,.003); tube('steel_brushed',[(-.10,.625,.346),(-.10,.625,.378),(.10,.625,.378),(.10,.625,.346)],.007,8,fil=.012) if L()<2 else None; cyl('steel_brushed',.009,-.29,.29,.815,.341,axis='x',s=8) if L()<2 else None
            dq(art,(0,.30,.33),.40,.47,off=.0012); dq(art,(0,.30,-.33),.40,.47,'-z',off=.0012)
            if L()==0: [screw('steel_smooth',sx*.36,y,.33,.007) for sx in(-1,1) for y in(.14,.82)]; cyl('steel_smooth',.016,.33,.338,.34,.47,axis='z',s=12)
            cbox(-.40,.40,0,1.1,-.33,.33)
# ------------------------------------------------------------------ extra signal heads, information sign
@prop('traffic_light_head','street_signals',(.36,1.34,.80),trim=False,mass=34,anchored=True,lods=4,breaks=(2,'metal'),notes='second or third vehicle head for a standing traffic_light_pole: same origin as the post (ground, pole axis), faces +z on a bracket 0.34 m in front of the pole; nodes red/amber/green. Use it only together with a post; keep at least 55 degrees between two heads')
def f():
    if L()<3: [box(POL,s*.086-.006,s*.086+.006,2.62,2.74,-.090,.090,.002) for s in(-1,1)]; [box(POL,-.092,.092,2.62,2.74,z-.006,z+.006,.002) for z in(-.084,.084)]
    box(POL,-.032,.032,2.648,2.712,.080,.445,.004); box(POL,-.034,.034,2.70,2.822,.375,.443,.004)
    if L()<2: prism(POL,[(.090,2.648),(.090,2.560),(.105,2.560),(.33,2.648)],-.004,.004,'zy',b=.001)
    head3(2.82,.34)
    if L()==0: tube('rubber',cr([(.03,2.70,.09),(.05,2.62,.20),(.04,2.72,.36),(.02,2.86,.345)],4),.008,5); [screw('galv',.092,y,.03,.008,'x',hexa=True) for y in(2.645,2.715)]
    cbox(-.18,.18,2.82,3.9,.32,.75)
@prop('ped_signal_head','street_signals',(.29,.60,.36),trim=False,mass=16,anchored=True,lods=4,breaks=(2,'metal'),notes='pedestrian head for a standing traffic_light_pole: same origin as the post, faces +z; nodes walk/dont')
def f():
    for y in(2.115,2.545):
        if L()<3: prism(POL,[(-.142,.225),(.142,.225),(.142,.170),(.080,.076),(-.080,.076),(-.142,.170)],y-.004,y+.004,'xz',b=.001)
    pedhead(2.050,.095)
    if L()==0: tube('rubber',cr([(.05,2.60,.078),(.07,2.66,.10),(.05,2.60,.15)],4),.007,5)
    cbox(-.14,.14,2.05,2.61,.08,.33)
@prop('sign_info','street_signs',(.62,2.95,.15),mass=23,anchored=True,breaks=(2,'metal'),knock=90,notes='blue information plate "zona residencial, no toque el claxon"')
def f():
    post(2.90); clamps((2.24,2.72)); prism('galv',[(x,y+2.46) for x,y in rrect(.62,.82,.035,4)],.043,.0455,b=0,front='a_muni:info_res')
    if L()==0: [screw('galv',0,y,.0457,.006) for y in(2.24,2.72)]
    ccyl(.05,0,2.05); cbox(-.31,.31,2.05,2.87,0,.06)
# ------------------------------------------------------------------ Parque Kennedy
@prop('seat_cylinder',SF,(.47,.50,.47),mass=175,mat='stone',anchored=True,breaks=(3,'stone'),seats=[dict(pos=[0,.50,0],yaw=0)],notes='grey exposed-aggregate drum of the Parque Kennedy square, stands on a recessed foot')
def f(): lathe('concrete#8f9490*0.5',[(.185,-.01),(.185,.045)],28,crease=30); lathe('granito#a9d6ff*0.62',[(.18,.045),(.226,.047),(.232,.056),(.235,.25),(.235,.478),(.226,.492),(.212,.499),(0,.500)],36,crease=40); sup(.5,-.16,.16,-.16,.16); ccyl(.235,0,.5)
@prop('sign_tree_plaque',SF,(.32,.62,.26),mass=6,anchored=True,breaks=(1,'metal'),knock=30,notes='small plate with the name of the tree, stands in the lawn')
def f():
    cyl('galv',.014,-.02,.50,0,-.02,s=10,b=.002)
    with at(0,.50,-.01,rx=-52): box('alu',-.15,.15,-.104,.104,-.004,0,.0015); dq('a_muni:placa_arbol',(0,0,0),.292,.200,off=.0006); [cyl('steel_smooth',.005,0,.002,sx*.137,sy*.090,axis='z',s=8,b=.0006) for sx in(-1,1) for sy in(-1,1)] if L()==0 else None
    ccyl(.03,0,.5); cbox(-.15,.15,.42,.62,-.10,.10)
