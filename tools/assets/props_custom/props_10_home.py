from kit import *
from parts import *
from wear import *
import goods
HM='home'; LV=['living']; BR=['bedroom']; SS='steel_brushed'; BK='plastic#15171a'; WP='wood_paint'
@prop('tv_flat',HM,(1.23,.77,.26),mount='table',mass=14,mat='electronic',cat='home',rooms=LV+BR,knock=20,breaks=(6,'glass'),notes='on two feet; screen em_screen')
def f():
    [tube(BK,[(s*.42-.0,.006,-.12),(s*.40,.030,-.02),(s*.40,.075,-.015)],.007,8,fil=.02) or tube(BK,[(s*.42,.006,.125),(s*.40,.030,0),(s*.40,.075,-.012)],.007,8,fil=.02) for s in(-1,1)]; tv(.42)
def tv(cy,z=0,key='em_screen:tv_futbol'):
    w,h=1.228,.700; box(BK,-w/2,w/2,cy-h/2,cy+h/2,z-.006,z+.010,.003,bs=2); box('plastic_gloss#050607',-w/2+.004,w/2-.004,cy-h/2+.012,cy+h/2-.004,z+.0095,z+.0112,.0005); dq(key,(0,cy+.004,z+.0112),w-.020,h-.026,off=.0004); box(BK,-.44,.44,cy-.30,cy+.10,z-.042,z-.006,.012); 
    if L()<2: box('alu',-.045,.045,cy-h/2-.006,cy-h/2+.008,z-.004,z+.012,.002); dq('a_panel:vent',(-.2,cy-.03,z-.0425),.30,.10,'-z'); dq('a_panel:serial',(.22,cy-.12,z-.0425),.15,.09,'-z'); cyl('em_led_red',.0018,z+.0112,z+.0122,.0,cy-h/2+.003,axis='z',s=6,b=0) if L()==0 else None
@prop('tv_wall',HM,(1.23,.70,.09),mount='wall',mass=13,mat='electronic',cat='home',rooms=LV+BR+['bar','hotel','gym'],breaks=(6,'glass'),variantOf='tv_flat',hang=1.45)
def f(): box('metal_dark',-.12,.12,-.12,.12,0,.030,.002); tv(0,.074,'em_screen:tv_news')
@prop('floor_lamp',HM,(.46,1.62,.46),mass=5.5,mat='metal',cat='home',rooms=LV+BR+['reception'],knock=12,breaks=(4,'metal'))
def f():
    m='brass'; lathe(m,[(0,0),(.135,0),(.138,.006),(.134,.016),(.030,.024),(.016,.040),(.0125,.07)],30); cyl(m,.0115,.05,1.34,s=14); sphere(m,.018,0,1.05,0,14); shade(0,1.32,0,.17,.225,.26); light((0,1.45,0),(1,.80,.55),700,type='point',mat='em_glow'); 
    if L()<2: tube(m,[(.02,1.34,.0),(.05,1.33,.02),(.05,1.22,.02)],.0012,4,g=False); sphere(m,.006,.05,1.215,.02,8); cable('plastic#1a1a1a',(-.12,.004,-.05),(-.22,.003,-.14),0,.003)
    ccyl(.135,0,.05); ccyl(.02,.05,1.3); ccyl(.21,1.32,1.6)
def shade(x,y,z,r0,r1,h,mat='em_glow',n=30):
    lathe('linen#efe2c6' if mat is None else mat,[(r1,0),(r0,h)],n,x,y,z,crease=30); lathe((mat or 'linen')+'*1.0',[(r1-.003,0),(r0-.003,h)][::-1],n,x,y,z,crease=30); lathe('linen#d9c9a6',[(r1+.001,0),(r1+.0025,.004),(r1+.001,.010)],n,x,y,z) if L()<2 else None; lathe('linen#d9c9a6',[(r0+.001,h-.010),(r0+.0025,h-.004),(r0+.001,h)],n,x,y,z) if L()<2 else None
    if L()<2: [rod('brass',(x,y+h*.55,z),(x+math.cos(a)*(r0+(r1-r0)*.45),y+h*.55,z+math.sin(a)*(r0+(r1-r0)*.45)),.0022,4) for a in(0.3,2.4,4.5)]; bulb(x,y+h*.45,z,.030)
def rug_(key,w,d,fringe=True,mat=None):
    m,rc=rect('a_textile:'+key); g=rng(); P=[]; n,k=seg(12,2),seg(8,2); ph=g.uniform(0,6)
    surf(m,lambda u,v:((u-.5)*w,.007+.0012*np.sin(u*9+ph)*np.sin(v*7),(v-.5)*-d),n,k,raw=rc); prism('boucle#8a7a64',[(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)],0,.0040,'xz',b=0)
    if fringe and L()<2:
        q=int(d/(.012 if L()==0 else .03)); V=[];N=[];U=[];F=[]
        for s in(-1,1):
            for i in range(q): z=-d/2+(i+.5)*d/q; a=z+g.normal(0,.003); l=.05+g.uniform(-.008,.008); o=len(V); t=.0022 if L()==0 else .005; V+=[(s*w/2,.0045,z-t),(s*w/2,.0045,z+t),(s*(w/2+l),.0012,a+t),(s*(w/2+l),.0012,a-t)]; N+=[(0,1,0)]*4; U+=[(0,0),(.004,0),(.004,.05),(0,.05)]; F+=[(o,o+1,o+2),(o,o+2,o+3)] if s>0 else [(o,o+2,o+1),(o,o+3,o+2)]
        o_=K().keep; K().keep=True; emit('cotton#e8dcc0',V,N,U,F); K().keep=o_
@prop('rug',HM,(2.10,.010,1.40),mass=7,mat='fabric',cat='home',rooms=LV+BR,notes='flat; no collider needed',grime=.05)
def f(): rug_('rug_a',2.0,1.4); cbox(-1,1,0,.008,-.7,.7)
@prop('rug_b',HM,(2.40,.010,1.60),mass=9,mat='fabric',cat='home',rooms=LV+BR+['office','hotel'],variantOf='rug',grime=.05)
def f(): rug_('rug_b',2.4,1.6,False); cbox(-1.2,1.2,0,.008,-.8,.8)
@prop('rug_c',HM,(1.70,.010,1.0),mass=5,mat='fabric',cat='home',rooms=LV+BR,variantOf='rug',grime=.05)
def f(): rug_('kilim',1.6,1.0); cbox(-.8,.8,0,.008,-.5,.5)
def bedding(x0,x1,y,z0,z1,key,pillow='cotton#eeeae0',mh=.18,over=.10,seed=0,head=-1):
    """mattress + sheet + cover + pillow; head at -z"""
    cx=(x0+x1)/2; w=x1-x0; d=z1-z0; cushion('cotton#e9e6dc',w,mh,d,cx,y,(z0+z1)/2,p=11,puff=.05,n=9,seam='cotton#cfc9ba'); T=y+mh; m,rc=rect('a_textile:'+key) if key else ('linen#7f97a0',None); zs=z0+d*.30; ph=seed
    def fn(u,v):
        X=(u-.5)*(w+2*over+.06); e=np.clip((np.abs(X)-w/2+.02)/(over+.05),0,1); xx=np.where(np.abs(X)>w/2,np.sign(X)*(w/2+.014+.008*np.sin(v*17+ph)*e),X); yy=T+.018+.007*np.sin(X*7+v*5+ph)+.005*np.sin(v*13-X*4)-np.where(np.abs(X)>w/2-.02,(np.abs(X)-w/2+.02)*1.05,0); Z=zs+(z1+.016-zs)*(1-v)
        q=np.clip((.06-v)/.06,0,1); return xx,yy-q*.12*0-q**1.5*.17*(np.abs(X)<w/2)-q**1.5*.10*(np.abs(X)>=w/2)*0,Z
    surf(m,fn,14,14,raw=rc,two=True) if rc else surf(m,fn,14,14,two=True)
    n=max(1,int(round(w/.75))); [cushion(pillow,min(.66,w/n-.06),.13,.42,x0+(i+.5)*w/n,T-.004,z0+.25,p=3.2,puff=.5,n=9,wr=.012,seed=seed+i) for i in range(n)]
@prop('bed_bunk',HM,(1.02,1.72,2.02),mass=88,mat='wood',cat='home',rooms=BR+['kids','hostel'],anchored=True,breaks=(12,'wood'),lods=4,seats=[dict(pos=[.2,.52,.1],yaw=90)],notes='head at -z, ladder on +x side')
def f():
    W_='wood_pine*0.95'; P=.055
    for sx in(-1,1):
        for sz in(-1,1): box(W_,sx*.48-P/2,sx*.48+P/2,0,1.70,sz*.975-P/2,sz*.975+P/2,.006,bs=2)
        for y in(.26,1.12): box(W_,sx*.48-.014,sx*.48+.014,y,y+.13,-.95,.95,.004,grain='z')
        for y in((1.42,1.58) if sx<0 else (1.42,1.58)): box(W_,sx*.48-.011,sx*.48+.011,y,y+.07,-.95,.95 if sx<0 else .28,.003,grain='z')
    for sz in(-1,1): [box(W_,-.455,.455,y,y+h,sz*.975-.011,sz*.975+.011,.003,grain='x') for y,h in((.26,.13),(.55,.09),(.70,.09),(1.12,.13),(1.40,.09),(1.56,.09))]
    box(W_,.47,.492,1.42,1.65,.26,.33,.003,grain='y')
    for y in(.36,1.22): [box('wood_pine*0.85',-.45,.45,y-.016,y,-.90+i*.20-.035,-.90+i*.20+.035,.001) for i in range(10)] if L()<2 else box('wood_pine*0.85',-.45,.45,y-.016,y,-.94,.94,0)
    bedding(-.45,.45,.362,-.94,.94,'colcha_b',seed=2,over=.0); bedding(-.45,.45,1.222,-.94,.94,'colcha_n',seed=5,over=.0)
    for z in(.42,.80): box(W_,.500,.530,.02,1.68,z-.022,z+.022,.005,grain='y')
    [cyl(W_,.016,.43,.79,.515,.30+i*.26,axis='z',s=12) for i in range(5)]
    cbox(-.51,.51,.26,.56,-1,1); cbox(-.51,.51,1.12,1.42,-1,1); [cbox(sx*.48-.03,sx*.48+.03,0,1.7,sz*.975-.03,sz*.975+.03) for sx in(-1,1) for sz in(-1,1)]; cbox(.50,.53,0,1.68,.40,.82); sup(.545,-.4,.4,-.3,.9); sup(1.405,-.4,.4,-.3,.9)
@prop('wardrobe',HM,(1.20,2.12,.60),mass=96,mat='wood',cat='home',rooms=BR+['hotel'],anchored=True,breaks=(10,'wood'),lods=4,tint=dict(material='wood_oak',palette=['#ffffff','#8a6644','#5a4636','#ece7dc']),notes='nodes door_l, door_r, drawer_a, drawer_b; clothes inside')
def f():
    W_='wood_oak'; t=.02; [box(W_,x0,x1,.06,2.10,-.29,.27,.002,grain='y') for x0,x1 in((-.60,-.58),(.58,.60),(-.01,.01))]; [box(W_,-.58,.58,y,y+t,-.29,.27,0,grain='x') for y in(.06,.42,1.86)]; box(W_,-.61,.61,2.10,2.12,-.295,.30,.003,grain='x'); box('plywood',-.58,.58,.06,2.10,-.292,-.284,0); box('wood_walnut*0.6',-.58,.58,0,.06,-.27,.24,.001)
    for i,x in enumerate((-.29,.29)):
        with node('drawer_'+'ab'[i],(x,.08,.27),type='slide',axis='z',range=(0,.42)): box(W_,x-.293,x+.293,.084,.418,.27,.29,.002,grain='x'); [cyl('metal_dark',.011,.29,.312,x+dx,.30,axis='z',s=12) for dx in(0,)]
    if L()<2:
        cyl('chrome',.012,-.58,.58,1.74,0,axis='x',s=10); C=['#e8e4da','#3a4a66','#a8432f','#8a9a8a','#d9b26a','#2c2f36','#7f97a0']; g=rng()
        for i in range(13): x=-.52+i*.043 if i<9 else .10+(i-9)*.055; hanger(x=x,y=1.752,z=-.01,ry=90+g.uniform(-6,6),w=.34); _sh(x,i,C)
        stack(['linen'+c for c in(C[3],C[0],C[1])],.40,1.882,-.05,.30,.34); stack(['terry'+c for c in('#d9e0dc','#b8a88a')],-.35,1.882,-.05,.36,.34,.05); [box('cardboard',.30,.56,.442,.60,-.22,.10,.002)]; pair(.12,.442,.05,col='#7a3f22',sole='#2a1c14',kind='shoe'); pair(.24,.442,.05,col='#e8e6e0')
    for s,nm in((-1,'door_l'),(1,'door_r')):
        with node(nm,(s*.60,.42,.27),type='hinge',axis='y',range=(0,-105) if s<0 else (0,105)): box(W_,min(s*.598,s*.002),max(s*.598,s*.002),.424,2.096,.27,.29,.002,grain='y'); bar('metal_dark',s*.035,1.15,.29,.28,vert=True,r=.006)
    cbox(-.6,.6,0,2.12,-.29,.29); sup(2.12,-.58,.58,-.28,.28)
def _sh(x,i,C):
    with bias(1): shirt(x,1.752,-.01,ry=90+rnd(-6,6),mat=('linen' if i%3 else 'cotton')+C[i%7],w=.37,l=.74+.1*(i%2),sl=.17,sa=.10,seed=i,thick=.035)
@prop('crib',HM,(.72,1.52,1.30),mass=24,mat='wood',cat='home',rooms=BR+['kids'],knock=60,breaks=(14,'wood'),lods=4,notes='node mobile spins about y')
def f():
    W_='wood_paint#f2efe8'; 
    for sx in(-1,1):
        for sz in(-1,1): box(W_,sx*.335-.02,sx*.335+.02,0,.94,sz*.625-.02,sz*.625+.02,.006,bs=2); sphere(W_,.024,sx*.335,.955,sz*.625,14)
        for y in(.30,.86): box(W_,sx*.335-.012,sx*.335+.012,y,y+.05,-.605,.605,.005,grain='z')
        for i in range(13): cyl(W_,.0075,.35,.86,sx*.335,-.54+i*.09,s=8,b=0)
    for sz in(-1,1): box(W_,-.315,.315,.30,.36,sz*.625-.012,sz*.625+.012,.004,grain='x'); prism(W_,[(-.315,.36),(.315,.36),(.315,.88)]+[(x,.88+.07*math.cos(x/.315*PI/2)) for x in np.linspace(.28,-.28,seg(9,3))]+[(-.315,.88)],sz*.625-.010,sz*.625+.010,b=.003)
    box('plywood',-.32,.32,.38,.395,-.60,.60,0); bedding(-.315,.315,.395,-.60,.60,None,mh=.11,over=0,seed=1); 
    teddy(.12,.52,-.33,.75,ry=35)
    tube(W_,[(-.335,.90,-.625),(-.335,1.45,-.625),(-.30,1.50,-.50),(0,1.50,-.22)],.009,8,fil=.05)
    with node('mobile',(0,1.49,-.22),type='spin',axis='y',rpm=6):
        for a in(0,90): 
            with at(0,1.455,-.22,ry=a): cyl(W_,.004,-.15,.15,0,0,axis='x',s=6,b=0)
        cyl('cotton#ddd',.0012,1.455,1.50,0,-.22,s=4,b=0)
        for i,c in enumerate(('#e9b84a','#6fa8c4','#e07a6a','#8ac08a')):
            a=i*PI/2; x,z=.15*math.cos(a),-.22+.15*math.sin(a); cyl('cotton#ddd',.0010,1.30,1.455,x,z,s=4,b=0) if L()<2 else None; prism('boucle'+c,[(.034*(1 if k%2 else .46)*math.sin(k*PI/5+PI/5),.034*(1 if k%2 else .46)*math.cos(k*PI/5+PI/5)) for k in range(10)][::-1],-.007,.007,b=.003,o=(x,1.27,z)) if i%2==0 else sphere('boucle'+c,.026,x,1.275,z,10)
    cbox(-.36,.36,.30,.52,-.645,.645); [cbox(sx*.335-.02,sx*.335+.02,0,.94,-.645,.645) for sx in(-1,1)]; [cbox(-.33,.33,.30,.94,sz*.625-.02,sz*.625+.02) for sz in(-1,1)]
def teddy(x,y,z,s=1,ry=0,rx=0,col='#a8743f'):
    with at(x,y,z,ry=ry,rx=rx,s=s):
        f=S.u(S.ell((0,.085,0),(.062,.080,.055)),S.ell((0,.190,.008),(.055,.050,.050)),*[S.ell((sx*.046,.232,.0),(.020,.021,.012)) for sx in(-1,1)],*[S.cap((sx*.050,.130,.012),(sx*.092,.080,.050),.022,.020) for sx in(-1,1)],*[S.cap((sx*.040,.035,.030),(sx*.066,.024,.100),.030,.027) for sx in(-1,1)],S.ell((0,.176,.050),(.026,.020,.022)),k=.012)
        sdf('boucle'+col,f,(-.13,-.01,-.08),(.13,.27,.14),.006,900,key='ted')
        if L()<2: sphere('plastic_gloss#0c0a09',.0075,0,.184,.073,8); [sphere('plastic_gloss#0c0a09',.0062,sx*.022,.204,.052,8) for sx in(-1,1)]; [lathe('boucle#d9b98a',[(.018,0),(0,.0035)],10,sx*.0665,.024,.1265,axis='z') for sx in(-1,1)]
def star5(x,z,h0,R,y0,mat,castr=True):
    for i in range(5):
        a=math.radians(90+72*i); c,s=math.cos(a),math.sin(a); tube(mat,[(x+c*.03,h0,z+s*.03),(x+c*R*.6,h0-.012,z+s*R*.6),(x+c*R,y0+.012,z+s*R)],sec=rrect(.034,.026,.009,2),up=(0,1,0),rs=[1,.9,.62])
        if castr:
            with at(x+c*R,0,z+s*R,ry=math.degrees(a)*-1+25*i): [cyl('rubber#1b1c1e',.026,k*.011-.008,k*.011+.008,.026,0,axis='x',s=14,b=.004) for k in(-1,1)]; box(mat,-.004,.004,.026,.062,-.012,.012,.002)
@prop('office_chair',HM,(.66,1.12,.66),mass=14,mat='plastic',cat='office',rooms=['office','study','bank'],knock=30,seats=[dict(pos=[0,.49,.02],yaw=0)],breaks=(6,'plastic'),lods=4,tint=dict(material='mesh_fabric',palette=['#3a4046','#2f5a78','#7a2f2a','#5a6a4a']),notes='node seat swivels about y; castors allow rolling')
def f():
    star5(0,0,.115,.30,.05,'plastic#191b1d'); cyl('plastic#191b1d',.030,.09,.24,s=16); cyl('chrome',.014,.24,.40,s=14)
    with node('seat',(0,.40,0),type='spin',axis='y',rpm=0):
        box('plastic#191b1d',-.09,.09,.385,.42,-.12,.12,.010); cushion('mesh_fabric#3a4046',.50,.075,.49,0,.415,.02,p=4.2,puff=.22,n=10)
        tube('plastic#191b1d',[(0,.40,-.10),(0,.40,-.26),(0,.52,-.31),(0,.86,-.285)],sec=rrect(.018,.05,.006,2),up=(1,0,0),fil=.06,fs=5)
        def bk(u,v): X=(u-.5)*.46*(1-.18*(2*v-1)**2-.06*v); return X,.56+v*.53,-.275+.045*(2*np.abs(u-.5))**2-.035*np.sin(v*PI)*0-.10*np.clip(v-.55,0,1)**1.5+.03*np.exp(-((v-.22)/.16)**2)
        surf('mesh_fabric#3a4046',bk,10,10,two=True); U_=np.linspace(0,1,seg(14,6)); e=[(0,v) for v in U_]+[(u,1) for u in U_[1:]]+[(1,v) for v in U_[::-1][1:]]+[(u,0) for u in U_[::-1][1:-1]]; tube('plastic#191b1d',[tuple(float(q) for q in bk(np.float64(a),np.float64(b))) for a,b in e],.0105,8,closed=True,g=False)
        for s in(-1,1): tube('plastic#191b1d',[(s*.10,.402,0),(s*.285,.41,0),(s*.300,.50,.0),(s*.300,.655,.0)],sec=rrect(.030,.013,.004,2),up=(0,0,1),fil=.05); cushion('plastic#1d1f22',.075,.028,.25,s*.300,.652,.02,p=4,puff=.15,n=6)
        tube('plastic#191b1d',[(.10,.395,.06),(.21,.392,.06)],.005,6)
    ccyl(.30,0,.12); ccyl(.05,.12,.4); cbox(-.26,.26,.40,.50,-.23,.27); cbox(-.24,.24,.52,1.1,-.34,-.24)
@prop('pc_tower',HM,(.20,.45,.44),mass=8,mat='electronic',cat='home',rooms=['study','office'],knock=18,breaks=(5,'metal'))
def f():
    m='metal_dark*0.8'; box(m,-.10,.10,.012,.45,-.22,.205,.003); [foot('rubber',sx*.075,sz*.16,.014,.013) for sx in(-1,1) for sz in(-1,1)]; box('plastic_gloss#0b0c0e',-.0985,.0985,.014,.448,.205,.219,.004); 
    [lathe('em_led_blue',[(.052,.2192),(.055,.2205),(.058,.2192)],24,0,y,0,axis='z',g=False) for y in(.10,.225)]; [lathe('plastic#0a0a0b',[(.050,.2191),(0,.2191)],20,0,y,0,axis='z',g=False) for y in(.10,.225)]; box('plastic#1b1d20',-.075,.075,.395,.410,.219,.2205,.0005); box('plastic#1b1d20',-.075,.075,.372,.387,.219,.2205,.0005); cyl('chrome',.009,.219,.222,.06,.345,axis='z',s=14,b=.001); [box('plastic#050505',x-.006,x+.006,.342,.348,.219,.2196,0) for x in(-.02,.0,.02)]; cyl('em_led_blue',.0022,.219,.2215,.035,.345,axis='z',s=6,b=0)
    dq('a_panel:ventblack',(0,.36,-.2205),.10,.10,'-z'); dq('a_panel:serial2',(0,.08,-.2205),.12,.07,'-z'); [dq('a_panel:ventblack',(s*.1004,.26,-.08),.16,.12,'+x' if s>0 else '-x') for s in(1,)]; sup(.45,-.09,.09,-.2,.2)
@prop('monitor',HM,(.55,.46,.21),mount='table',mass=4.2,mat='electronic',cat='home',rooms=['study','office','bank'],knock=8,breaks=(4,'glass'))
def f(): monitor_(0,0,0)
def monitor_(x,y,z,key='em_screen:sheet',ry=0):
    with at(x,y,z,ry=ry):
        loft(BK,[[(a,0,-b) for a,b in rrect(.24,.19,.03,4)],[(a,.008,-b) for a,b in rrect(.24,.19,.03,4)],[(a,.012,-b) for a,b in rrect(.22,.17,.03,4)]],True,True,crease=30); tube(BK,[(0,.01,-.04),(0,.20,-.055),(0,.30,-.035)],sec=rrect(.05,.016,.005,2),up=(0,0,1),fil=.05)
        with at(0,.29,0,rx=-4): box(BK,-.272,.272,-.16,.17,-.016,.012,.004); box(BK,-.17,.17,-.10,.10,-.040,-.016,.010); dq(key,(0,.008,.0122),.530,.298,off=.0004); box('plastic#24272a',-.03,.03,-.158,-.150,.012,.0128,0) if L()==0 else None; cyl('em_led_green',.0015,.012,.0128,.24,-.154,axis='z',s=6,b=0) if L()==0 else None; dq('a_panel:vent',(0,.05,-.0402),.20,.06,'-z') if L()<2 else None
def keyb(x,y,z,ry=0):
    with at(x,y,z,ry=ry):
        prism(BK,[(-.07,.004),(.07,.004),(.07,.012),(-.07,.024)],-.222,.222,'zy',b=.002)
        with at(0,.0180,0,rx=4.9): 
            if L()==0:
                m,(u0,v0,u1,v1)=rect('a_panel:keyboard'); W,H=.434,.126
                for r,(z0,z1) in enumerate(zip(np.linspace(-.5,.5,7)[:-1],np.linspace(-.5,.5,7)[1:])): 
                    a,b=z0*H+.0016,z1*H-.0016; V=[(-W/2,.0045,b),(W/2,.0045,b),(W/2,.0055,a),(-W/2,.0055,a),(-W/2,0,b+.001),(W/2,0,b+.001),(-W/2,0,a-.001),(W/2,0,a-.001)]; N=[(0,1,.1)]*4; g=lambda p:(u0+(u1-u0)*(p[0]/W+.5),v0+(v1-v0)*(p[2]/H+.5)); P=[V[0],V[1],V[2],V[3],V[4],V[5],V[1],V[0],V[3],V[2],V[7],V[6]]; Nn=[(0,1,0)]*4+[(0,.2,1)]*4+[(0,.2,-1)]*4; emit(m,P,np.array(Nn)/1.0198,[g(p) for p in P],[(0,1,2),(0,2,3),(4,5,6),(4,6,7),(8,9,10),(8,10,11)],raw=True)
            dq('a_panel:keyboard',(0,.0002,0),.434,.126,'+y')
def mouse(x,y,z,ry=0): 
    with at(x,y,z,ry=ry): sdf(BK,S.inter(S.ell((0,.004,0),(.031,.034,.058)),lambda P: -P[:,1]),(-.04,-.002,-.07),(.04,.045,.07),.003,260,key='mouse'); box('rubber#333',-.003,.003,.030,.0375,-.034,-.016,.001) if L()==0 else None
@prop('keyboard',HM,(.45,.03,.15),mount='table',mass=.7,mat='plastic',cat='home',rooms=['study','office'],breaks=(6,'plastic'))
def f(): keyb(0,0,0)
@prop('mouse',HM,(.065,.04,.12),mount='table',mass=.1,mat='plastic',cat='home',rooms=['study','office'])
def f(): mouse(0,0,0)
@prop('speaker',HM,(.20,.36,.25),mount='table',mass=5.5,mat='wood',cat='home',rooms=LV+['bar','study'],knock=10,breaks=(4,'wood'))
def f():
    box('wood_walnut',-.10,.10,0,.36,-.125,.105,.004,grain='y'); box('plastic#17181a',-.094,.094,.006,.354,.105,.113,.004)
    for y,r in((.125,.072),(.275,.030)): lathe('plastic#0d0e0f',[(r*1.12,.113),(r*1.10,.119),(r,.119),(r*.93,.113)],28,0,y,0,axis='z'); lathe('rubber#1a1a1c',[(r*.93,.113),(r*.86,.118),(r*.78,.112)],26,0,y,0,axis='z',g=False); lathe('paper#2c2a28' if r>.05 else 'velvet#22242a',[(r*.78,.112),(r*.30,.092 if r>.05 else .112),(0,.092 if r>.05 else .118)],26,0,y,0,axis='z',g=False); lathe('plastic_gloss#141416',[(r*.30,.093),(r*.2,.102),(0,.105)],16,0,y,0,axis='z',g=False) if r>.05 else None
    cyl('plastic#050505',.019,.1125,.1135,.062,.215,axis='z',s=16,b=0) if L()<2 else None; [screw('metal_dark',sx*.083,sy,.113,.0035) for sx in(-1,1) for sy in(.02,.34)]
