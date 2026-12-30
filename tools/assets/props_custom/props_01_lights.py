from kit import *
GAL='galv'; DG='paint_aged#2c3330'
def bolts(r,n,y,x=0,z=0,s=.011,mat='galv',a0=45):
    for i in range(n): a=math.radians(a0+360*i/n); screw(mat,x+r*math.cos(a),y,z+r*math.sin(a),s,'y',hexa=True); 
def anchor(w,y=0,mat='galv',r=None,x=0,z=0):
    """square base flange with four anchor bolts"""
    cb(mat,x,y,z,w,.018,w,.003)
    for sx in(-1,1):
        for sz in(-1,1):
            px,pz=x+sx*w*.36,z+sz*w*.36
            if L()==0: cyl('galv',.017,y+.018,y+.024,px,pz,s=10,b=0); screw('galv',px,y+.024,pz,.016,'y',hexa=True); cyl('galv',.008,y+.024,y+.062,px,pz,s=8,b=.002)
def plinth(r,h=.10,sq=True):
    if sq: cb('concrete',0,-.02,0,r*2,h+.02,r*2,.012)
    else: cyl('concrete',r,-.02,h,b=.015,s=24)
def led_head(l=.66,w=.30,h=.085,mat='paint#3a3f42',lm=12000,col=(1,.87,.72),node_=None):
    """cobra LED luminaire: origin at spigot, extends +z, light faces down"""
    n=18; pro=[(.0,.30),(.06,.42),(.14,.62),(.24,.92),(.5,1.),(.86,.98),(.96,.86),(1.,.55)]; S0=[]
    for t,ww in cr(pro,3):
        z=t*l; W=w/2*ww; H=h*(.55+.45*math.sin(PI*min(1,t*.85+.12))); S0.append([(x*W,(y*H*.5+ (H*.18 if y>0 else 0)),z) for x,y in _se(n,3.2)])
    loft(mat,np.array(S0),True,True)
    if L()<2:
        for i in range(9 if L()==0 else 5): x=(i/(8 if L()==0 else 4)-.5)*w*.62; box(mat,x-.003,x+.003,h*.40,h*.40+.028,l*.34,l*.80,.001)
    box('paint#22262a',-w*.40,w*.40,-h*.5-.006,-h*.5+.012,l*.32,l*.92,.004)
    if L()==0:
        for i in range(4):
            for j in range(6): cyl('em_lamp',.0135,-h*.5-.013,-h*.5-.004,(i-1.5)*.052,l*(.385+.094*j),s=8,b=.004,cap='bot')
        dq('paint#d8d4c8',(0,-h*.5-.0062,l*.62),w*.72,l*.55,'-y',off=.0003)
    else: dq('em_lamp',(0,-h*.5-.0062,l*.62),w*.62,l*.52,'-y')
    cyl(mat,.042,-.10,.09,0,0,axis='z',s=14); 
    light((0,-h*.5-.03,l*.62),col,lm,(0,-1,.12),'spot',150,mat='em_lamp')
def _se(n,p): 
    n=seg(n,8); o=[]
    for i in range(n): a=2*PI*i/n+PI/n; c,s=math.cos(a),math.sin(a); o.append((math.copysign(abs(c)**(2/p),c),math.copysign(abs(s)**(2/p),s)))
    return o
def octpole(mat,r0,r1,y0,y1,n=8,sm=True): 
    k=n if L()<2 else 6; loft(mat,[[(r*math.cos(2*PI*(i+.5)/k),y,-r*math.sin(2*PI*(i+.5)/k)) for i in range(k)] for r,y in((r0,y0),(r0+(r1-r0)*.06,y0+(y1-y0)*.06),(r0+(r1-r0)*.25,y0+(y1-y0)*.25),(r0+(r1-r0)*.6,y0+(y1-y0)*.6),(r1,y1))] if L()==0 else [[(r*math.cos(2*PI*(i+.5)/k),y,-r*math.sin(2*PI*(i+.5)/k)) for i in range(k)] for r,y in((r0,y0),(r1,y1))],False,True,crease=180 if sm else 20)
def door(y,z,w=.10,h=.30,mat=GAL): 
    if L()==0: box(mat,-w/2,w/2,y,y+h,z-.012,z+.006,.006); screw('chrome',0,y+h-.03,z+.006,.009); screw('chrome',0,y+.03,z+.006,.009)
def ring4(w,y,r=.02,n=2,d=None): return [(x,y,-z) for x,z in rrect(w,d or w,r,n)]
def boot(w0,w1,h,mat='concrete*0.11',r=.015,b=.014,y0=-.03,x=0,z=0):
    """truncated-pyramid concrete footing with a chamfered top edge"""
    e=w0+(w1-w0)*(1-b/h)
    with at(x,0,z): loft(mat,[ring4(w0,y0,r),ring4(w0,0,r)]+([ring4(w0+(w1-w0)*t,h*t,r) for t in(.25,.6)] if L()==0 else [])+[ring4(e,h-b,r),ring4(e,h-b,r),ring4(w1-b*1.2,h,r)],False,True)
def cpost(r0,r1,h,band=0,seg_=20):
    """tapered spun-concrete pole, optionally with the black municipal base band"""
    lathe('concrete*0.84',[(r0+.002,-.05),(r0,0),(r1,h),(r1*.72,h+.018),(0,h+.024)],seg_)
    if band and L()<3: rb=r0+(r1-r0)*band/h; lathe('paint_aged#1a1b1d',[(r0+.0014,.0),(rb+.0014,band)]+([(rb,band+.004)] if L()==0 else []),seg_,g=False)
def strap(y,r,h=.05,z=1):
    """steel clamp round a pole with the arm shoe"""
    if L()<2:
        lathe('galv',[(r,y),(r+.005,y),(r+.005,y+h),(r,y+h)],18); box('galv',-.026,.026,y+.004,y+h-.004,min(z*r,z*(r+.05)),max(z*r,z*(r+.05)),.002); screw('galv',.026,y+h/2,z*(r+.028),.010,'x',hexa=True); screw('galv',-.036,y+h/2,z*(r+.028),.010,'x',hexa=True)
def tarm(mat,pts,r0,r1,s=10,n=4): 
    P=cr(pts,n); tube(mat,P,r0,s,rs=[r0+(r1-r0)*i/(len(P)-1) for i in range(len(P))])
BLK='paint_aged#191b1d'
def globe(x,y,z,R,up=1):
    """clear polycarbonate globe with equator ring and louvred reflector stack; up=-1 hangs from its cup"""
    with at(x,y,z,s=1 if up>0 else (1,-1,1)):
        sphere('globe_pc',R,s=30); lathe(BLK,[(R-.001,-.012),(R+.011,-.012),(R+.011,.012),(R-.001,.012)],30,g=False)
        k=R/.225
        if L()==0:
            for i in range(7): h=(-.115+i*.036)*k; lathe('plastic#e9e9e3',[(.046*k,h+.020),(.092*k,h),(.092*k,h-.003),(.046*k,h+.016)],20,crease=30,g=False)
            lathe('plastic#e9e9e3',[(0,.150*k),(.080*k,.142*k),(.078*k,.138*k),(0,.140*k)],20,g=False)
        elif L()==1: lathe('plastic#d9d9d2',[(.085*k,-.12*k),(.090*k,.12*k),(0,.15*k)],14,g=False)
        with keep(): lathe('em_warm',[(0,-.12*k),(.030*k,-.11*k),(.034*k,.10*k),(0,.125*k)] if L()<2 else [(0,-.12*k),(.085*k,-.08*k),(.085*k,.10*k),(0,.13*k)],12,mn=6)
@prop('street_lamp_park','street_lights',(.5,3.95,.5),mass=165,anchored=True,lods=4,breaks=(4,'metal'),notes='park globe lamp: black tube on a concrete drum, clear globe with ring')
def f():
    lathe('concrete*0.92',[(.222,-.04),(.220,.0),(.216,.47),(.212,.487),(.200,.497),(0,.50)],28,crease=40)
    if L()<2: box('paint_aged#2b2d2f',-.055,.055,.26,.40,.200,.2215,.004); screw('galv',0,.385,.2215,.006); screw('galv',0,.275,.2215,.006)
    lathe(BLK,[(.105,.498),(.105,.508),(.060,.512)],20); cyl(BLK,.057,.50,3.41,s=18,cap='top')
    if L()==0: [screw('galv',.084*math.cos(a),.508,.084*math.sin(a),.009,'y',hexa=True) for a in np.arange(4)*PI/2+PI/4]; dq('a_stick:gato',(0,1.62,.0575),.088,.118,off=.002,rot=-2)
    lathe(BLK,[(.058,3.34),(.066,3.345),(.066,3.375),(.058,3.38),(.058,3.41),(.070,3.415),(.070,3.435),(.060,3.44),(.075,3.47),(.108,3.50),(.110,3.515),(.100,3.518)],24)
    globe(0,3.715,0,.228); light((0,3.72,0),(1,.78,.53),4200,(0,-1,0),'point',360,mat='em_warm'); ccyl(.22,0,.5); ccyl(.06,.5,3.45); ccyl(.23,3.48,3.95)
@prop('street_lamp_malecon','street_lights',(1.5,4.98,.45),mass=150,anchored=True,lods=4,breaks=(4,'metal'),notes='three-globe farola of the clifftop parks: cross-arm along x with two hanging globes, one globe on top')
def f():
    I=BLK; n=8 if L()<3 else 6
    lathe(I,[(.185,-.02),(.185,.05),(.150,.085),(.145,.44),(.158,.47),(.158,.50),(.118,.55)],n,crease=25,mn=6); octpole(I,.112,.052,.53,4.40,8)
    if L()<2: lathe(I,[(.066,3.86),(.080,3.87),(.080,3.90),(.066,3.91)],n,crease=25,mn=6); door(.16,.137,.09,.2,I) if L()==0 else None
    for s in(-1,1):
        prism(I,[(s*x,y) for x,y in((.0,3.98),(.0,4.24),(.10,4.235),(.46,4.175),(.555,4.17),(.555,4.095),(.46,4.09),(.16,4.03))],-.026,.026,b=.004); lathe(I,[(.105,3.985),(.108,3.998),(.075,4.03),(.045,4.06),(.045,4.10)],20,s*.51)
        globe(s*.51,3.785,0,.205,-1)
    lathe(I,[(.056,4.36),(.078,4.375),(.078,4.40),(.058,4.415),(.055,4.45),(.072,4.49),(.108,4.53),(.110,4.545),(.100,4.548)],22); globe(0,4.745,0,.218)
    light((0,4.75,0),(1,.80,.56),7200,(0,-1,0),'point',360,mat='em_warm'); ccyl(.17,0,.55); ccyl(.085,.55,4.5); cbox(-.72,.72,3.58,4.24,-.2,.2); ccyl(.22,4.52,4.97)
# ------------------------------------------------------------------ signals
HOUS='plastic_aged#171a1b'
def head3(y,z=0,x=0,back=True,plate=True):
    """three 300 mm lenses in bevelled housings, front +z (lens plane z+.16), y = bottom"""
    h=1.06
    if L()<3:
        for i in range(3): prism(HOUS,rrect(.345,.346,.055,4,x,y+.18+i*.35),z+.012,z+.16,'xy',b=.016)
        if plate: prism(POL,rrect(.27,1.03,.03,2,x,y+h/2),z-.010,z+.013,'xy',b=.003)
    else:
        box(HOUS,x-.17,x+.17,y+.005,y+h-.005,z+.012,z+.16,0)
        if plate:
            with keep(): box(POL,x-.135,x+.135,y+.015,y+h-.015,z-.010,z+.013,0)
    for i,(n,m) in enumerate((('green','em_green'),('amber','em_amber'),('red','em_red'))):
        cy=y+.18+i*.35
        with at(x,cy,z+.16),keep():
            lathe(HOUS,[(.158,0),(.158,.014),(.148,.017)],24,axis='z')
            tube_visor(.151,.27)
            with node(n,(0,0,0)): lens(m,.142,n)
    if L()==0:
        for i in range(3):
            for sx in(-1,1): cyl('plastic_aged#0c0e0f',.011,min(x+sx*.168,x+sx*.182),max(x+sx*.168,x+sx*.182),y+.18+i*.35+(.12 if sx>0 else -.12),z+.10,axis='x',s=8)
def lens(m,r,n,item='led'):
    a,(u0,v0,u1,v1)=rect('a_panel:'+item); k=seg(20,8); R_=seg(4,1); V=[];U=[];N_=[]
    for j in range(R_+1):
        t=j/R_
        for i in range(k+1): a_=2*PI*i/k; V.append((t*r*math.cos(a_),t*r*math.sin(a_),.022*(1-t*t)+.004)); U.append((u0+(u1-u0)*(.5+.47*t*math.cos(a_)),v0+(v1-v0)*(.5-.47*t*math.sin(a_)))); q=np.array([.3*t*math.cos(a_),.3*t*math.sin(a_),1]); N_.append(q/np.linalg.norm(q))
    F=grid_f(R_+1,k+1); emit(m,V,N_,U,F,raw=True)
def tube_visor(r,l):
    n=seg(20,6); a=np.radians(np.linspace(-40,220,n+1)); V=[];N_=[]
    for i,t in enumerate(a):
        c,s=math.cos(t),math.sin(t); L_=l*(.42+.58*max(0,s+.35)/1.35); V+=[(r*c,r*s,0),(r*c*1.02,r*s*1.02-.02*0,L_)]; N_+=[(c,s,0),(c,s,0)]
    V=np.array(V);N_=np.array(N_); F=grid_f(n+1,2); emit(HOUS,V,N_,np.c_[np.repeat(a*r,2),V[:,2]],F); emit(HOUS,V-N_*.004,-N_,np.c_[np.repeat(a*r,2),V[:,2]],F[:,[0,2,1]])
def pedhead(y,z,x=0,ry=0):
    """two-aspect pedestrian head, back at z, front z+.13"""
    with at(x,y,z,ry=ry),keep():
        for cy in((.14,.42) if L()<3 else ()): prism(HOUS,rrect(.275,.276,.03,3,0,cy),0,.13,'xy',b=.012)
        if L()==3: box(HOUS,-.137,.137,.002,.558,0,.13,0)
        for n,m,i,cy in(('walk','em_walk','led_walk',.14),('dont','em_dont','led_dont',.42)):
            if L()<3: box('plastic_aged#0b0d0e',-.114,.114,cy-.114,cy+.114,.13,.136,.003)
            with node(n,(0,cy,.136)): dq_node(m,'a_panel:'+i,(0,cy,.1365),.215)
            if L()<3:
                for sx in(-1,1): prism(HOUS,[(.13,cy-.05),(.21,cy+.03),(.24,cy+.126),(.13,cy+.126)],sx*.122-.002,sx*.122+.002,'zy',b=0)
                box(HOUS,-.124,.124,cy+.122,cy+.126,.13,.245,0)
def dq_node(m,key,c,w):
    a,(u0,v0,u1,v1)=rect(key); h=w/2; x,y,z=c; emit(m,[(x-h,y-h,z),(x+h,y-h,z),(x+h,y+h,z),(x-h,y+h,z)],[(0,0,1)]*4,[(u0,v1),(u1,v1),(u1,v0),(u0,v0)],[[0,1,2],[0,2,3]],raw=True)
POL='paint_aged#dc930c'      # municipal signal yellow
def foot_plate(y,w,cw,g=.16):
    """base plate with bolts and four triangular gussets for a square column of width cw"""
    box(POL,-w/2,w/2,y,y+.016,-w/2,w/2,.003)
    if L()<2:
        for a in range(4):
            with at(0,y+.016,0,ry=90*a): prism(POL,[(cw/2-.004,0),(w/2-.012,0),(w/2-.012,.022),(cw/2+.012,g),(cw/2-.004,g)],-.004,.004,'xy',b=.001)
    if L()==0:
        for sx in(-1,1):
            for sz in(-1,1): q=w*.39; cyl('galv',.017,y+.016,y+.021,sx*q,sz*q,s=10,b=0); screw('rust',sx*q,y+.021,sz*q,.015,'y',hexa=True); cyl('rust',.008,y+.021,y+.055,sx*q,sz*q,s=8,b=.002)
def column(w,y0,y1,r=.026): prism(POL,rrect(w,w,r,2),y0,y1,'xz',b=0)
@prop('traffic_light_pole','street_signals',(.5,3.92,.62),trim=False,mass=190,anchored=True,lods=4,breaks=(3,'metal'),notes='yellow folded-steel column on a black concrete footing, head on top; nodes red/amber/green hold the lenses; materials em_red/em_amber/em_green, set emissive 0 when off')
def f():
    boot(.50,.39,.38); foot_plate(.38,.30,.15,.17); column(.15,.396,2.80); box(POL,-.15,.15,2.80,2.816,-.10,.115,.003)
    if L()<2: [prism(POL,[(.075,2.80),(.15,2.80),(.075,2.66)],z0,z0+.006,'zy',b=.001) for z0 in()] ; [prism(POL,[(s*.074,2.80),(s*.145,2.80),(s*.074,2.68)],-.004,.004,'xy',b=.001) for s in(-1,1)]
    head3(2.82,-.07)
    if L()<2: dq('a_stick:gato',(.004,1.52,.0752),.10,.133,off=.0015,rot=2); dq('a_stick:gasf2',(0,1.24,.0752),.115,.061,off=.0015,rot=-3)
    if L()==0: box(POL,-.045,.045,.78,.98,.075,.081,.003); screw('galv',0,.96,.081,.007); screw('galv',0,.80,.081,.007); tube('rubber',cr([(.05,2.70,.08),(.07,2.74,.10),(.09,2.86,.02)],4),.007,5)
    cbox(-.25,.25,0,.38,-.25,.25); cbox(-.085,.085,.38,2.8,-.085,.085); cbox(-.18,.18,2.8,3.9,-.09,.34)
@prop('traffic_light_mast','street_signals',(5.4,5.95,.8),trim=False,mass=420,anchored=True,lods=4,breaks=(4,'metal'),notes='yellow bent-tube mast: pole at origin, arm along +x (over the carriageway), heads face +z; two vehicle heads share nodes red/amber/green')
def f():
    boot(.60,.44,.50); k=5.6487; box(POL,-.19,.19,.50,.518,-.19,.19,.003)
    bend=[(.95-.95*math.cos(math.radians(a)),4.70+.95*math.sin(math.radians(a)),0) for a in np.linspace(0,87,seg(13,4))]; P=[(0,.51,0),(0,1.6,0),(0,3.1,0)]+bend+[(2.2,k+.068,0),(3.7,k+.147,0),(5.15,k+.223,0)]; P=P if L()<2 else [P[0]]+P[3:]
    Lp=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.array(P),axis=0),axis=1))]; tube(POL,P,.07,16,rs=[.074-.030*(l/Lp[-1])**1.2 for l in Lp],mn=6)
    if L()<2:
        lathe(POL,[(.118,.518),(.118,.53),(.082,.60),(.074,.60)],16); lathe(POL,[(.075,2.40),(.080,2.40),(.080,2.46),(.075,2.46)],16); box('galv',4.75-.035,4.75+.035,5.66,5.80,-.052,.0,.003); lathe('galv',[(.050,4.69),(.055,4.69),(.055,4.81),(.050,4.81)],14,0,k+.202,0,axis='x'); box('galv',4.735,4.765,5.60,5.80,-.075,-.045,.002)
        for y in(2.72,3.46): box(POL,-.05,.05,y-.035,y+.035,.06,.128,.004); lathe('galv',[(.071,y-.02),(.0755,y-.02),(.0755,y+.02),(.071,y+.02)],16)
    if L()==0: [cyl('galv',.017,.518,.523,sx*.15,sz*.15,s=10,b=0) for sx in(-1,1) for sz in(-1,1)]; [screw('rust',sx*.15,.523,sz*.15,.015,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]; box(POL,-.05,.05,1.0,1.26,.066,.080,.005); dq('a_signs:trafcontrol',(0,1.62,.0745),.10,.142,off=.002); dq('a_stick:fiesta',(.0,1.98,.0742),.095,.135,off=.003,rot=2); tube('rubber',cr([(4.82,5.80,-.03),(4.88,5.74,-.05),(4.84,5.64,.0)],4),.008,5)
    head3(4.60,-.02,4.75); head3(2.55,.13,0)
    cbox(-.29,.29,0,.5,-.29,.29); ccyl(.085,.5,5.0); cbox(-.20,.20,2.5,3.65,.05,.55); cbox(4.55,4.95,4.55,5.7,-.05,.42); cbox(.3,5.15,5.55,5.95,-.07,.07); cbox(-.05,.45,4.9,5.6,-.07,.07)
def head3h(xc,y,z):
    """horizontal three-aspect head (red - amber - green from the driver's left), centre xc,y ; lens plane z"""
    for i,(n,m) in enumerate((('red','em_red'),('amber','em_amber'),('green','em_green'))):
        cx=xc+(i-1)*.35
        if L()<3: prism(HOUS,rrect(.346,.345,.05,4,cx,y),z-.13,z,'xy',b=.014)
        with at(cx,y,z),keep():
            lathe(HOUS,[(.158,0),(.158,.014),(.148,.017)],24,axis='z')
            tube_visor(.151,.27)
            with node(n,(0,0,0)): lens(m,.142,n)
    if L()==3: box(HOUS,xc-.52,xc+.52,y-.17,y+.17,z-.13,z,0)
@prop('traffic_light_beam','street_signals',(6.3,6.2,.85),trim=False,mass=640,anchored=True,lods=4,breaks=(6,'metal'),notes='avenue signal: yellow square column with a black lattice box beam reaching 6 m to model -x (over the road for right-hand traffic: do NOT mirror), two horizontal heads facing +z that share nodes red/amber/green, blue direction panel; same use as traffic_light_mast on Larco, Pardo, 28 de Julio, Benavides',
  textPanel=dict(note='optional street name over the printed blue panel (white, one line)',panels=[dict(c=[-1.12,5.62,.1235],w=1.10,h=.26,yaw=0.0,blade='A')]))
def f():
    boot(.66,.52,.44); foot_plate(.44,.42,.22,.24); column(.22,.456,6.10,.03); loft(POL,[ring4(.236,6.095,.02),ring4(.236,6.112,.02),ring4(.236,6.112,.02),ring4(.10,6.15,.02)],True,True)
    K_='paint_aged#1d1f20'; y0,y1=5.40,5.84; x0,x1=-6.02,-.11; zb,zf=-.10,.10
    for y in(y0,y1):
        for z in(zb,zf): box(K_,x0,x1,y-.025,y+.025,z-.025,z+.025,.002)
    if L()<3:
        n=9; X=np.linspace(x0,x1,n+1)
        for i,x in enumerate(X): xx=min(max(x,x0+.018),x1-.018); [box(K_,xx-.018,xx+.018,y0,y1,z-.018,z+.018,.001) for z in(zb,zf)]; [box(K_,xx-.015,xx+.015,y-.015,y+.015,zb,zf,0) for y in(y0,y1)] if L()<2 else None
        for i in range(n):
            a,b=(y0,y1) if i%2 else (y1,y0); rod(K_,(X[i],a,zb),(X[i+1],b,zb),.012,5); 
            if L()<2: rod(K_,(X[i],y0,zf if i%2 else zb),(X[i+1],y0,zb if i%2 else zf),.010,5)
        box(K_,x0,x1,y1+.024,y1+.028,zb-.02,zf+.02,0)
    if L()<2: prism(POL,[(-.105,5.36),(-.105,5.12),(-.48,5.36)],-.004,.004,'xy',b=.001); box(POL,-.13,-.10,5.33,5.91,-.135,.135,.003)
    yc=(y0+y1)/2; head3h(-2.58,yc,.150); head3h(-5.44,yc,.150)
    for k,a,b in(('panel_mir',-1.92,-.24),('panel_int',-4.82,-3.20)):
        box('alu',a,b,yc-.215,yc+.215,.118,.123,.001); dq('a_street:'+k,((a+b)/2,yc,.123),b-a-.006,.424)
        if L()<2: dq('alu',((a+b)/2,yc,.118),b-a,.43,'-z')
    if L()==0: box(POL,-.06,.06,.98,1.30,.110,.116,.004); [screw('galv',0,y,.116,.007) for y in(1.01,1.27)]; dq('a_signs:trafcontrol',(.0,1.62,.1105),.12,.17,off=.001); dq('a_stick:gato',(-.03,2.02,.1105),.12,.16,off=.001,rot=-3); dq('a_stick:gasf1',(.03,1.40,.1105),.13,.083,off=.0012,rot=2); [cyl('galv',.012,.123,.127,x,yc+s*.19,axis='z',s=6,b=0) for x in(-1.86,-.30,-4.76,-3.26) for s in(-1,1)]
    cbox(-.33,.33,0,.44,-.33,.33); cbox(-.115,.115,.44,6.12,-.115,.115); cbox(-6.02,-.1,5.36,5.88,-.14,.16)
@prop('ped_signal','street_signals',(.36,2.98,.5),trim=False,mass=120,anchored=True,lods=4,breaks=(3,'metal'),notes='nodes walk/dont; push button on the pole')
def f():
    boot(.36,.29,.28); foot_plate(.28,.22,.11,.12); column(.11,.296,2.92,.020); loft(POL,[ring4(.122,2.915,.02),ring4(.122,2.93,.02),ring4(.122,2.93,.02),ring4(.03,2.965,.01)],True,True)
    for y in(2.212,2.812): prism(POL,[(-.142,.205),(.142,.205),(.142,.150),(.054,.045),(-.054,.045),(-.142,.150)],y,y+.008,'xz',b=.001)
    pedhead(2.224,.075); 
    box('plastic_aged#1b1d1f',-.05,.05,1.02,1.20,.054,.098,.010,bs=2); cyl('chrome',.026,.098,.107,0,1.09,axis='z',s=16,b=.003); cyl('em_led_red',.006,.098,.101,0,1.155,axis='z',s=8,b=0)
    if L()==0: dq('a_signs:peatonal',(0,1.172,.0982),.034,.040,off=.0004); box(POL,-.035,.035,.62,.78,.055,.060,.002); [screw('galv',0,y,.060,.005) for y in(.635,.765)]; dq('a_stick:gasf1',(0,1.55,.0552),.085,.054,off=.0015,rot=-2)
    cbox(-.18,.18,0,.28,-.18,.18); cbox(-.06,.06,.28,2.92,-.06,.06); cbox(-.14,.14,2.22,2.8,.06,.32)
# ------------------------------------------------------------------ signs
def post(h=2.75,r=.030,foot=True):
    """black/white banded tube in a small concrete footing (what every sign of the district stands on)"""
    y0=.13 if foot else 0.
    if foot: boot(.25,.175,.13,'concrete*0.9',.012,.010)
    n=int(round((h-y0)/.30)); ys=np.linspace(y0-.01,h,n+1)
    for i in range(n): lathe('paint_aged#'+('e4e2d8' if i%2 else '1b1c1d'),[(r,ys[i]),(r,ys[i+1])],12,g=False,mn=4)
    lathe('plastic#1c1c1c',[(r+.001,h-.01),(r+.002,h+.004),(r*.6,h+.012),(0,h+.014)],12)
def clamps(ys,z=.03):
    if L()<2:
        for y in ys:
            box('galv',-.055,.055,y-.02,y+.02,z,z+.012,.002)
            if L()==0: lathe('galv',[(.0305,y-.018),(.034,y-.018),(.034,y+.018),(.0305,y+.018)],14); [cyl('galv',.0045,-.036,z,sx*.044,y,axis='z',s=6,b=.001) for sx in(-1,1)]
def signplate(poly,key,z=.043,t=.0025): prism('galv',poly,z,z+t,'xy',b=0,front='a_signs:'+key)
def sign(id,key,w,h,r=.03,yb=2.05,**kw):
    @prop(id,'street_signs',(w,yb+h+.05,.15),mass=22,anchored=True,breaks=(2,'metal'),knock=90,**kw)
    def f():
        post(yb+h+.02); clamps((yb+h*.2,yb+h*.8)); signplate([(x,y+yb+h/2) for x,y in rrect(w,h,r,4)],key)
        if L()==0: [screw('galv',0,yb+h*q,.0457,.006) for q in(.2,.8)]
        ccyl(.05,0,yb); cbox(-w/2,w/2,yb,yb+h,.0,.06)
@prop('sign_pare','street_signs',(.76,2.95,.15),mass=24,anchored=True,breaks=(2,'metal'),knock=90)
def f():
    post(2.88); clamps((2.28,2.70)); o=[(.41*math.cos(math.radians(22.5+45*i)),2.5+.41*math.sin(math.radians(22.5+45*i))) for i in range(8)]; prism('galv',o,.043,.0455,b=0,front=('a_signs:pare',(-.402,2.098,.402,2.902)))
    if L()==0: [screw('galv',0,y,.0457,.006) for y in(2.30,2.70)]
    ccyl(.05,0,2.1); cbox(-.38,.38,2.12,2.88,0,.06)
@prop('sign_ceda','street_signs',(.80,2.95,.15),mass=22,anchored=True,breaks=(2,'metal'),knock=90)
def f():
    post(2.86); clamps((2.45,2.74)); r=.05; pts=[]
    for (cx,cy,a0) in((-.35,2.80,60),(0,2.18,180),(.35,2.80,300)): pts+=[(cx+r*math.cos(math.radians(a0+t)),cy+r*math.sin(math.radians(a0+t))) for t in np.linspace(30,150,seg(5,2))]
    pts=[(cx+r*math.cos(math.radians(t)),cy+r*math.sin(math.radians(t))) for cx,cy,a,b in((.35,2.80,-30,90),(-.35,2.80,90,210),(0,2.19,210,330)) for t in np.linspace(a,b,seg(6,2))]
    prism('galv',pts,.043,.0455,b=0,front=('a_signs:ceda',(-.42,2.11,.42,2.86))); ccyl(.05,0,2.1); cbox(-.4,.4,2.14,2.85,0,.06)
sign('sign_no_parking','noparking',.45,.615); [sign(f'sign_speed_{v}',f'speed{v}',.45,.61) for v in(30,40,60)]
@prop('sign_oneway','street_signs',(.80,2.6,.15),mass=20,anchored=True,breaks=(2,'metal'),knock=90,notes='arrow points to +x (viewer right when facing the plate)')
def f(): post(2.52); clamps((2.36,)); signplate([(x,y+2.36) for x,y in rrect(.80,.263,.03,4)],'oneway'); ccyl(.05,0,2.5); cbox(-.4,.4,2.22,2.5,0,.06)
@prop('sign_school','street_signs',(.86,3.0,.15),mass=22,anchored=True,breaks=(2,'metal'),knock=90)
def f():
    post(2.92); clamps((2.25,2.68)); s=.40; pts=[(x*.7071-y*.7071,2.48+x*.7071+y*.7071) for x,y in rrect(.6,.6,.04,3)]; prism('galv',pts,.043,.0455,b=0,front=('a_signs:school',(-.415,2.065,.415,2.895))); ccyl(.05,0,2.1); cbox(-.38,.38,2.1,2.86,0,.06)
sign('sign_ciclovia','ciclovia',.45,.61); sign('sign_playa','playa',.9,.585,.03,1.7); sign('sign_mascotas','mascotas',.36,.48,.02,1.25)
@prop('sign_peatonal','street_signs',(.85,2.95,.15),mass=22,anchored=True,breaks=(2,'metal'),knock=90,notes='pedestrian-crossing warning, fluorescent yellow-green diamond')
def f():
    post(2.86); clamps((2.22,2.62)); cy=2.42; r_=.0166; pts=[((x-y)*.70711,cy+(x+y)*.70711) for x,y in rrect(.60,.60,.04,3)]; prism('galv',pts,.043,.0455,b=0,front=('a_street:cruce',(-.4243,cy-.4243,.4243,cy+.4243)))
    if L()==0: [screw('galv',0,y,.0457,.006) for y in(2.22,2.62)]
    ccyl(.05,0,2.0); cbox(-.38,.38,2.04,2.8,0,.06)
@prop('sign_bus_stop','street_signs',(.5,2.85,.15),mass=26,anchored=True,breaks=(2,'metal'),knock=100)
def f():
    post(2.82); clamps((2.12,2.68)); signplate([(x,y+2.40) for x,y in rrect(.50,.778,.03,4)],'busstop')
    with at(ry=180): signplate([(x,y+2.40) for x,y in rrect(.50,.778,.03,4)],'busstop')
    ccyl(.05,0,2.0); cbox(-.25,.25,2.0,2.8,-.06,.06)
GCAL='paint_aged#1c8a3e'
NAMES=dict(note='two double-sided blades centred on the pole; white condensed text, one line, max height 0.12 m, above the printed arrow line; rects are centre [x,y,z], w,h and facing yaw (rad). blade A runs along x (names the street parallel to x), blade B along z; the white field at the viewer\'s right carries the emblem. blocks = small second line at the viewer\'s right of the arrow for the block number ("Cuadra 3": names[2] for blade A, names[3] for blade B), text height 0.045 m',
  panels=[dict(c=[-.128,2.888,.0412],w=.62,h=.125,yaw=0.0,blade='A'),dict(c=[.128,2.888,-.0412],w=.62,h=.125,yaw=3.1416,blade='A'),dict(c=[.0412,2.618,.128],w=.62,h=.125,yaw=1.5708,blade='B'),dict(c=[-.0412,2.618,-.128],w=.62,h=.125,yaw=-1.5708,blade='B')],
  blocks=[dict(c=[-.031,2.784,.0412],w=.34,h=.052,yaw=0.0,blade='A'),dict(c=[.031,2.784,-.0412],w=.34,h=.052,yaw=3.1416,blade='A'),dict(c=[.0412,2.514,.031],w=.34,h=.052,yaw=1.5708,blade='B'),dict(c=[-.0412,2.514,-.031],w=.34,h=.052,yaw=-1.5708,blade='B')])
def streetname(ads=None):
    if L()<3: lathe('concrete*0.9',[(.085,-.03),(.085,.004),(.075,.012),(.03,.014)],16)
    cyl(GCAL,.0375,0,2.99,s=16,cap='top',b=.004)
    if L()<2: lathe(GCAL,[(.0375,.02),(.046,.02),(.046,.10),(.0375,.115)],16)
    for y,ry in((2.85,0),(2.58,-90)):
        with at(0,y,0,ry=ry):
            box(GCAL,-.475,.475,-.127,.127,-.040,.040,.004)
            for s in(1,-1): dq('a_street:calle',(0,0,s*.040),.942,.246,'+z' if s>0 else '-z',off=.0006)
            if L()==0:
                for sx in(-1,1): box('paint_aged#12632c',sx*.4752-.001,sx*.4752+.001,-.118,.118,-.034,.034,0)
                for yy in(-.09,.09): screw('galv',.476,yy,0,.005,'x')
    # square frame for a sponsor's picture; on most corners of the district it is empty
    F_='paint_aged#b9bdb8'; a=.36; y0=3.015; t=.0085
    for x in(-a,a): box(F_,x-t,x+t,y0,y0+2*a,-t,t,.002)
    for y in(y0,y0+2*a): box(F_,-a-t,a+t,y-t,y+t,-t,t,.002)
    if L()<2: cyl(F_,.024,2.985,y0+.01,s=12); box(F_,-.09,.09,2.994,3.008,-.022,.022,.002)
    if ads:
        box('alu',-a+t,a-t,y0+t,y0+2*a-t,-.018,.018,.002)
        for s,k in zip((1,-1),ads): dq('a_muni:'+k,(0,y0+a,s*.018),2*a-.05,2*a-.05,'+z' if s>0 else '-z',off=.0008)
    ccyl(.045,0,2.99); cbox(-.475,.475,2.72,2.98,-.045,.045); cbox(-.045,.045,2.45,2.71,-.475,.475); cbox(-.37,.37,3.0,3.74,-.02,.02)
@prop('sign_street_name','street_signs',(.95,3.74,.95),mass=28,anchored=True,breaks=(2,'metal'),knock=90,textPanel=NAMES,notes='green street-name post of the district; the empty wire frame on top is what most corners have')
def f(): streetname()
@prop('sign_street_name_ad','street_signs',(.95,3.74,.95),mass=33,anchored=True,breaks=(3,'metal'),knock=90,variantOf='sign_street_name',textPanel=NAMES,notes='the same post with a double-sided advert (pharmacy / ceviche restaurant) in the frame')
def f(): streetname(('av_botica','av_cevi'))
@prop('sign_street_name_ad2','street_signs',(.95,3.74,.95),mass=33,anchored=True,breaks=(3,'metal'),knock=90,variantOf='sign_street_name',textPanel=NAMES,notes='the same post with a double-sided advert (gym / bookshop) in the frame')
def f(): streetname(('av_gym','av_libros'))
# ------------------------------------------------------------------ utility poles
def cpole(h,r0,r1): lathe('concrete',[(r0,-.05),(r0-.001,0),(r1,h),(r1*.75,h+.015),(0,h+.015)],20); 
def insul(x,y,z,s=1):
    with at(x,y,z,s=s): cyl('galv',.011,-.10,.03,s=8); lathe('porcelain#5a2f1c',[(.028,.0),(.062,.012),(.066,.022),(.040,.036),(.034,.045),(.052,.060),(.054,.068),(.034,.085),(.026,.095),(.034,.108),(.030,.125),(0,.130)],16)
def crossarm(y,w=1.6,n=3,z=.0):
    box('concrete',-w/2,w/2,y-.055,y+.055,.09,.20,.012); 
    if L()<2: lathe('galv',[(.122,y-.03),(.126,y-.03),(.126,y+.03),(.122,y+.03)],18); [rod('galv',(sx*w*.32,y-.05,.145),(sx*.10,y-.42,.10),.011,6) for sx in(-1,1)]
    for i in range(n): insul((i/(n-1)-.5)*w*.88,y+.13,.145)
def loops(y,x=.0,r=.24,n=5,z=.16):
    """coiled spare telecom cable"""
    if L()>1: return
    for i in range(n if L()==0 else 2): 
        a=np.linspace(0,2*PI,seg(18,8),endpoint=False); rr=r*(1+.10*rnd(-1,1)); tube('rubber',np.c_[x+rr*np.cos(a)+rnd(-.02,.02),y+rr*1.18*np.sin(a)+rnd(-.02,.02),np.full(len(a),z+i*.012)],.0065,5,closed=True)
def telecom(y):
    if L()==0:
        for dy in(0,.35): lathe('galv',[(.128,y+dy),(.132,y+dy),(.132,y+dy+.035),(.128,y+dy+.035)],18); box('galv',.12,.17,y+dy+.002,y+dy+.033,-.02,.02,.002)
    if L()<2: box('plastic_aged#2a2d2e',-.09,.09,y-.55,y-.28,.125,.215,.012); box('plastic_aged#8d8f8a',.115,.225,y-.30,y-.05,-.06,.06,.01)
    loops(y-.02,-.03)
def pole_common(h):
    cpole(h,.148,.092); telecom(6.1); 
    if L()==0: dq('a_signs:polecode',(0,2.3,.1345),.15,.165,off=.004); dq('a_stick:gasf1',(.0,1.7,.138),.17,.11,off=.005,rot=4); dq('a_stick:gasf3',(.0,1.45,.1395),.13,.098,off=.005,rot=-3); lathe('paint_aged#e0b020',[(.149,0),(.1485,.0)],20)
    if L()<2: tube('galv',[(-.105,0,-.10),(-.10,3.0,-.095)],.017,8); 
@prop('utility_pole','street_utility',(1.7,9.1,.5),mass=720,mat='stone',anchored=True,lods=4,breaks=(5,'stone'),notes='cable attachment points: [x,y,z] x=-0.70,0,0.70 y=8.79 z=0.145 (MT), telecom bundle at [0,6.12,0.13]; crossarm along x',cableAnchors=[[-.704,8.79,.145],[0,8.79,.145],[.704,8.79,.145],[0,7.62,.12],[0,6.12,.13]])
def f():
    pole_common(9.0); crossarm(8.53)
    if L()<2:
        for i in range(3): y=7.2+i*.21; lathe('galv',[(.118,y-.02),(.122,y-.02),(.122,y+.02),(.118,y+.02)],16) if L()==0 else None; box('galv',-.02,.02,y-.02,y+.02,.10,.155,.002); lathe('porcelain#e8e2d4',[(0,-.035),(.03,-.035),(.036,-.02),(.026,-.008),(.026,.008),(.036,.02),(.03,.035),(0,.035)],14,0,y,.175)
    ccyl(.15,0,9.0)
@prop('utility_pole_transformer','street_utility',(2.6,9.1,1.1),mass=2300,mat='stone',anchored=True,lods=4,breaks=(7,'stone'),notes='two-pole aerial substation',cableAnchors=[[-1.7,8.79,.145],[-1.,8.79,.145],[-.3,8.79,.145],[0,7.62,.12]])
def f():
    for x in(-1.0,1.0):
        with at(x): pole_common(9.0)
    box('concrete',-1.45,1.45,8.42,8.55,.09,.21,.012); [insul(x,8.66,.15) for x in(-1.3,-.65,0,.65,1.3)]
    box('concrete',-1.3,1.3,4.95,5.10,.10,.24,.012); box('concrete',-1.3,1.3,4.95,5.10,-.24,-.10,.012); box('concrete',-1.02,1.02,5.10,5.16,-.36,.36,.01)
    T_='paint_aged#8c9290'
    with at(0,5.16,0):
        box(T_,-.46,.46,.06,.92,-.26,.26,.03,bs=2); box(T_,-.52,.52,.92,.955,-.32,.32,.006); [box('galv',-.4+i*.7,-.3+i*.7,0,.06,-.3,.3,.004) for i in(0,1)]
        for sz in(1,-1):
            for i in range(9 if L()<2 else 4): x=-.40+i*(.10 if L()<2 else .22); box(T_,x-.006,x+.006,.14,.86,sz*.26,sz*.42,.002)
        [insul(-.3+i*.3,1.05,-.12,1.4) for i in range(3)]; [insul(-.33+i*.22,1.03,.16,.8) for i in range(4)]
        if L()==0: dq('a_stick:peligro',(0,.5,.4215),.34,.22); dq('a_panel:volt',(.52*0,.72,.43),.0001,.0001)
        cyl(T_,.12,-.30,.42,1.08,-.05,axis='x',s=16) if L()<3 else None
    if L()<2:
        for i in range(3): x=-.65+i*.65; tube('rubber',cr([(x,8.55,.15),(x*.8,7.7,.05),(x*.45,6.9,-.12),(-.3+i*.3,6.38,-.12)],4),.009,5); box('porcelain#5a2f1c',x*.95-.03,x*.95+.03,7.55,7.90,.0,.06,.01)
    ccyl(.15,0,9,-1.0); ccyl(.15,0,9,1.0); cbox(-.6,.6,5.1,6.4,-.45,.45)
