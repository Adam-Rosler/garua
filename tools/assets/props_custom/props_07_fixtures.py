from kit import *
from parts import *
FX='fixtures'; IN=['corridor','lobby']
SS='steel_brushed'
def liftleaf(node_,x0,x1,z,side):
    with node(node_,(x0 if side<0 else x1,0,z),type='slide',axis='x',range=(0,-.46) if side<0 else (0,.46)):
        box(SS,x0,x1,.012,2.10,z-.02,z+.02,.003,grain='y'); box('rubber',x1-.004 if side<0 else x0,x1 if side<0 else x0+.004,.012,2.10,z-.018,z+.018,.001) if L()<2 else None
@prop('elevator_door',FX,(1.30,2.36,.22),mass=140,anchored=True,cat='fixture',rooms=IN,breaks=(4,'metal'),notes='landing door; clear opening 0.92x2.1; wall plane at z=0 (frame projects to +.03); leaves slide +-0.46 m; floor display em_screen:floor')
def f():
    for s in(-1,1): prism(SS,[(-.10,0),(.03,0),(.03,.0)],0,0) if False else prism(SS,[(s*.46,-.10),(s*.60,-.10),(s*.62,.0),(s*.62,.03),(s*.60,.035),(s*.46,-.045)],0,2.22,'xz',b=.002)
    prism(SS,[(-.10,2.10),(-.045,2.10),(.035,2.22),(.03,2.32),(-.10,2.32)],-.62,.62,'zy',b=.002); box('alu',-.60,.60,0,.012,-.10,.03,.002); [box('metal_dark',-.46,.46,.0121,.0125,z-.004,z+.004,0) for z in(-.075,-.05)] if L()<2 else None
    liftleaf('leaf_l',-.468,0,-.070,-1); liftleaf('leaf_r',0,.468,-.070,1)
    with at(0,2.265,.034,rx=0): box('plastic#0b0d0e',-.09,.09,-.032,.032,-.004,.002,.004); dq('em_screen:floor',(0,0,.0022),.084,.052)
    if L()<2: [screw('chrome',s*.61,y,.031,.004) for s in(-1,1) for y in(.2,1.2,2.1)]
    cbox(-.62,-.46,0,2.3,-.1,.03); cbox(.46,.62,0,2.3,-.1,.03); cbox(-.46,.46,0,2.1,-.09,-.05)
@prop('elevator_panel',FX,(.24,.66,.03),mount='wall',mass=3,mat='electronic',cat='fixture',rooms=['elevator'],breaks=(2,'metal'))
def f(): box(SS,-.12,.12,-.33,.33,0,.014,.003,grain='y'); dq('a_panel:elevpanel',(0,-.01,.014),.226,.62,off=.0008); box('plastic#0b0d0e',-.085,.085,.225,.300,.014,.017,.001); dq('em_screen:floor',(0,.262,.0172),.10,.062); [cyl('em_led_amber',.013,.0148,.0155,.043,-.055,axis='z',s=16,b=0)] if L()==0 else None; [screw('chrome',sx*.108,sy*.318,.014,.0035) for sx in(-1,1) for sy in(-1,1)]
@prop('elevator_call',FX,(.10,.22,.03),mount='wall',mass=.8,mat='electronic',cat='fixture',rooms=IN)
def f():
    box(SS,-.05,.05,-.11,.11,0,.010,.003,grain='y')
    for y,s in((.045,1),(-.045,-1)): lathe('chrome',[(.026,.010),(.026,.014),(.022,.015)],22,0,y,0,axis='z'); cyl('plastic#e8e8e4',.0215,.010,.0165,0,y,axis='z',s=20,b=.002); prism('em_led_amber' if s<0 else 'plastic#333',[(-.009,y-.005*s),(.009,y-.005*s),(0,y+.008*s)],.0165,.0172,b=0)
@prop('elevator_cabin',FX,(1.62,2.42,1.52),mass=680,anchored=True,cat='fixture',rooms=['elevator'],lods=4,ground=False,notes='interior 1.5x1.4 m, opening towards +z; own leaves leaf_l/leaf_r; lights em_cool',breaks=(8,'metal'))
def f():
    W,D,H=.75,.70,2.28; box('granite',-W,W,.0,.03,-D,D,0); box('alu',-W,W,.0,.032,D,D+.05,.002)
    def wall(ry,w,d):
        with at(ry=ry):
            for i in range(3): x0=-w+i*2*w/3; box('wood_walnut' if i==1 or ry!=180 else 'wood_walnut',x0+.006,x0+2*w/3-.006,.16,H,-d-.02,-d+.006,.003,grain='y')
            box(SS,-w,w,.03,.15,-d-.02,-d+.010,.002,grain='x')
    wall(90,D,W); wall(-90,D,W); wall(0,W,D); box('metal_dark',-W-.03,W+.03,.0,H,-D-.04,-D-.02,0,skip='') if L()<3 else None; [box('metal_dark',s*W+s*.02 if s>0 else s*W-.04,s*W+.04 if s>0 else s*W-.02,0,H,-D-.04,D+.04,0) for s in(-1,1)]
    box(SS,-.70,.70,.99,2.12,-D+.006,-D+.012,.002); dq('mirror',(0,1.555,-D+.0125),1.36,1.09); 
    for y in(.92,): tube('chrome',[(-.62,y,-D+.004),(-.62,y,-D+.06),(.62,y,-D+.06),(.62,y,-D+.004)],.016,12,fil=.02); [tube('chrome',[(s*(W-.004),y,-.55),(s*(W-.06),y,-.55),(s*(W-.06),y,.45),(s*(W-.004),y,.45)],.016,12,fil=.02) for s in(-1,1)]
    for s in(-1,1): box(SS,s*.46 if s>0 else -W,W if s>0 else -.46,.03,H,D-.03,D,.002,grain='y')
    box(SS,-.46,.46,2.10,H,D-.03,D,.002); liftleaf('leaf_l',-.468,0,D+.035,-1); liftleaf('leaf_r',0,.468,D+.035,1)
    with at(.605,1.25,D-.03,ry=180): box(SS,-.12,.12,-.36,.36,0,.008,.003); dq('a_panel:elevpanel',(0,0,.008),.226,.62,off=.0008); dq('em_screen:floor',(0,.272,.0095),.10,.062)
    box('paint#e8e8e6',-W,W,H,H+.04,-D,D,.002); 
    for x in(-.36,.36): box('alu',x-.27,x+.27,H-.012,H+.001,-.52,.52,.003); dq('em_cool',(x,H-.0122,0),.48,.98,'-y'); light((x,H-.05,0),(.96,.98,1),900,(0,-1,0),'spot',150,mat='em_cool')
    dq('a_panel:ventblack',(0,H-.0005,0),.14,.9,'-y') if L()<2 else None; dq('a_panel:serial',(-.60,1.7,D-.0305),.14,.09,'-z')
    cbox(-W-.04,-W,0,H,-D,D); cbox(W,W+.04,0,H,-D,D); cbox(-W,W,0,H,-D-.04,-D); cbox(-W,W,-.02,.03,-D,D); cbox(-W,-.46,0,H,D-.03,D); cbox(.46,W,0,H,D-.03,D)
@prop('mailbox_wall',FX,(1.20,.86,.20),mount='wall',mass=22,cat='fixture',rooms=['lobby'],breaks=(5,'metal'))
def f():
    box('paint#3a4246',-.60,.60,-.43,.43,0,.165,.004); 
    for i in range(4):
        for j in range(3):
            x=-.45+i*.30; y=.285-j*.285; box('alu',x-.143,x+.143,y-.136,y+.136,.165,.180,.003,grain='x'); 
            if L()<2: prism('alu',[(.180,y+.052),(.192,y+.056),(.192,y+.092),(.180,y+.100)],x-.105,x+.105,'zy',b=.001); box('plastic#0a0b0c',x-.10,x+.10,y+.046,y+.052,.1800,.1806,0); cyl('chrome',.009,.18,.188,x+.10,y-.09,axis='z',s=12); 
            if L()==0: text('plastic#1a1c1e',f'{(3-j)*100+i+1}',.028,.0012,x-.075,y-.10,.180); box('paper#f2efe4',x-.04,x+.055,y-.105,y-.078,.1800,.1808,0)
    if L()==0: dq('a_press:receipt',(.17,.345,.186),.05,.05,rot=12); box('paper#e8e4d8',-.20,-.10,.345,.40,.183,.187,0)
    sup(.43,-.58,.58,.01,.16)
@prop('fire_hose_cabinet',FX,(.76,.76,.22),mount='wall',mass=26,cat='fixture',rooms=IN+['parking'],anchored=True,breaks=(5,'glass'),notes='node door; glass pane breakable')
def f():
    R_='paint#b8181a'; frame(R_,-.38,.38,-.38,.38,0,.20,.012); box(R_,-.37,.37,-.37,.37,0,.008,0)
    lathe(R_,[(.255,.045),(.262,.05),(.255,.055)],32,0,-.03,0,axis='z'); 
    if L()<3: q=np.linspace(0,14*PI if L()==0 else 8*PI,170 if L()==0 else 60); tube('canvas#d9cfb8',np.c_[(.07+.0245*q/PI*(1 if L()==0 else 1.75)*.5)*np.cos(q),-.03+(.07+.0245*q/PI*(1 if L()==0 else 1.75)*.5)*np.sin(q),np.full(len(q),.095)],sec=[(.006,-.030),(.006,.030),(-.006,.030),(-.006,-.030)][::1],up=None,g=False) if False else [lathe('canvas#d9cfb8',[(r,.062),(r+.007,.066),(r+.007,.124),(r,.128)],30,0,-.03,0,axis='z',g=False) for r in np.arange(.075,.245,.0165)] if L()==0 else lathe('canvas#b9ae98',[(.246,.062),(.246,.124),(.075,.124),(.075,.062)],30,0,-.03,0,axis='z',g=False)
    cyl('brass',.028,.05,.15,.25,.24,axis='z',s=14); cyl(R_,.045,.15,.162,.25,.24,axis='z',s=18); tube('brass',[(-.26,.30,.09),(-.10,.30,.09)],.017,10); cyl('brass',.024,-.28,-.22,.30,.09,axis='x',s=12)
    with node('door',(-.38,0,.20),type='hinge',axis='y',range=(0,-120)): frame(R_,-.378,.378,-.378,.378,.20,.216,.055); pane(-.325,.325,-.325,.325,.207); cyl('chrome',.014,.216,.224,.34,0,axis='z',s=12) if L()<2 else None; dq('a_stick:manguera',(0,.06,.211),.36,.148)
@prop('exit_sign',FX,(.42,.20,.05),mount='wall',mass=1.1,mat='electronic',cat='fixture',rooms=IN+['shop','office'],breaks=(2,'plastic'))
def f(): box('plastic#e8e8e4',-.21,.21,-.10,.10,0,.038,.006); dq('em_sign:salida',(0,0,.0385),.40,.165); [cyl('em_led_green',.003,.0381,.0392,x,-.0925,axis='z',s=6,b=0) for x in(.18,)] if L()==0 else None; light((0,0,.06),(.35,1,.55),60,(0,0,1),'point',mat='em_sign')
@prop('light_switch',FX,(.122,.078,.014),mount='wall',mass=.1,mat='plastic',cat='fixture',rooms=['any'],breaks=(1,'plastic'))
def f(): box('plastic_gloss#f0efe9',-.061,.061,-.039,.039,0,.008,.003); [prism('plastic_gloss#f4f3ee',[(-.019,.006),(.019,.006),(.019,.0125 if i else .0095),(-.019,.0095 if i else .0125)],x-.0105,x+.0105,'zy',b=.0006) if False else box('plastic_gloss#f6f5f0',x-.0105,x+.0105,-.020,.020,.007,.0115,.0015) for i,x in enumerate((-.024,0,.024))]; [box('plastic#c9c8c2',x-.0112,x+.0112,-.0207,.0207,.0079,.0083,0) for x in(-.024,0,.024)] if L()==0 else None
@prop('socket',FX,(.122,.078,.012),mount='wall',mass=.1,mat='plastic',cat='fixture',rooms=['any'],breaks=(1,'plastic'))
def f():
    box('plastic_gloss#f0efe9',-.061,.061,-.039,.039,0,.008,.003)
    for x in(-.024,.024):
        box('plastic_gloss#f6f5f0',x-.021,x+.021,-.021,.021,.007,.0095,.0015)
        if L()==0: [cyl('plastic#0a0a0a',.0026,.0095,.0098,x+dx,dy,axis='z',s=8,b=0) for dx,dy in((-.0095,0),(.0095,0),(0,0))]; [box('plastic#0a0a0a',x+dx-.0008,x+dx+.0008,-.0045,.0045,.0095,.0099,0) for dx in(-.0095,.0095)]
@prop('ceiling_panel_led',FX,(.60,.035,.60),mount='ceiling',mass=2.4,mat='electronic',cat='fixture',rooms=['office','shop','corridor'],breaks=(3,'plastic'))
def f(): box('paint#f0f0ec',-.298,.298,-.034,0,-.298,.298,.003); dq('em_cool',(0,-.034,0),.562,.562,'-y',off=.0006); light((0,-.05,0),(.95,.98,1),3600,(0,-1,0),'spot',160,mat='em_cool')
@prop('ceiling_downlight',FX,(.13,.05,.13),mount='ceiling',mass=.3,mat='electronic',cat='fixture',rooms=['any'],breaks=(1,'plastic'))
def f(): lathe('paint#f0f0ec',[(.064,0),(.065,-.004),(.060,-.007),(.050,-.004),(.046,.012)][::-1],28); lathe('em_warm',[(0,.004),(.047,.004)][::-1],24,g=False); light((0,-.02,0),(1,.84,.64),850,(0,-1,0),'spot',90,mat='em_warm')
@prop('smoke_detector',FX,(.11,.045,.11),mount='ceiling',mass=.2,mat='plastic',cat='fixture',rooms=['any'],breaks=(1,'plastic'))
def f():
    W_='plastic#eeeeea'; lathe(W_,[(.055,0),(.055,-.012),(.050,-.018),(.047,-.018),(.046,-.026)][::-1],30); lathe('plastic#2a2c2e',[(.040,-.018),(.040,-.030)][::-1],26,g=False); lathe(W_,[(.046,-.028),(.044,-.036),(.030,-.043),(0,-.045)][::-1],30); [box(W_,.042*math.cos(a)-.002,.042*math.cos(a)+.002,-.030,-.016,.042*math.sin(a)-.002,.042*math.sin(a)+.002,0) for a in np.arange(10)*PI/5] if L()==0 else None; cyl('em_led_red',.0022,-.0455,-.043,.014,0,s=6,b=0) if L()==0 else None
def srail(rise):
    m='steel_brushed'; dy=lambda x: rise*x
    for x in(-.5,): cyl(m,.021,dy(x),dy(x)+.90,x,0,s=14); lathe(m,[(.045,dy(x)),(.045,dy(x)+.006),(.022,dy(x)+.010)],16,x,0,0)
    tube('wood_oak' if False else m,[(-.5,dy(-.5)+.93,0),(.5,dy(.5)+.93,0)],.0225,14); cyl(m,.008,dy(-.5)+.88,dy(-.5)+.915,-.5,0,s=8)
    for i in range(4): y=.18+i*.17; tube(m,[(-.5,dy(-.5)+y,.0),(.5,dy(.5)+y,.0)],.0065,8)
@prop('stair_rail',FX,(1.04,.96,.09),mass=9,anchored=True,cat='fixture',rooms=['stairs','lobby'],breaks=(3,'metal'),notes='level 1 m module, post at x=-.5, chain along x; use stair_rail_slope on flights')
def f(): srail(0); cbox(-.5,.5,0,.95,-.02,.02)
@prop('stair_rail_slope',FX,(1.04,1.6,.09),mass=9.5,anchored=True,cat='fixture',rooms=['stairs'],breaks=(3,'metal'),variantOf='stair_rail',notes='1 m run rising 0.607 (17/28 stair); origin = step level at x=0 is y=.3035; min corner at x=-.5 y=0')
def f():
    with at(0,.3035,0): srail(.607)
    chull([(x,y+.607*(x+.5),z) for x in(-.5,.5) for y in(0,.95) for z in(-.02,.02)])
@prop('intercom_panel',FX,(.20,.24,.05),mount='wall',mass=.7,mat='electronic',cat='fixture',rooms=['hall','kitchen'],breaks=(2,'plastic'),notes='indoor video door-phone; screen em_screen:cctv')
def f():
    W_='plastic_gloss#f1f1ee'; box(W_,-.10,.10,-.12,.12,0,.018,.006); box('plastic_gloss#0c0e10',-.028,.092,.005,.105,.018,.0205,.002); dq('em_screen:cctv',(.032,.055,.0206),.108,.062); [cyl('plastic#c9ccce',.007,.018,.0205,x,-.045,axis='z',s=14,b=.001) for x in(-.01,.032,.074)]; dq('a_panel:ventblack',(.032,-.085,.018),.05,.022)
    sdf(W_,S.u(S.cap((-.066,-.075,.040),(-.066,.075,.040),.011),S.ell((-.066,-.082,.034),(.021,.024,.018)),S.ell((-.066,.082,.034),(.021,.024,.018)),k=.02),(-.10,-.12,.005),(-.03,.12,.06),.005,420,key='h')
@prop('door_handle',FX,(.15,.055,.065),mount='wall',mass=.5,cat='fixture',rooms=['any'],notes='origin on the spindle axis; lever node rotates about z 0..-45; mirror with scale x=-1 for the other hand')
def f():
    lathe(SS,[(.026,0),(.026,.006),(.024,.008),(0,.008)],26,axis='z')
    with node('lever',(0,0,0),type='hinge',axis='z',range=(0,-45)): tube(SS,[(0,0,.008),(0,0,.050),(.125,0,.050)],.0095,14,fil=.016,fs=5)
    cyl('metal_dark',.004,.008,.0084,0,-.017,axis='z',s=8,b=0) if L()==0 else None
def rod_(w):
    m='metal_dark'; cyl(m,.0125,-w/2,w/2,0,.085,axis='x',s=14); [sphere(m,.024,s*(w/2+.012),0,.085,14) for s in(-1,1)]; [(cyl(m,.022,0,.006,s*(w/2-.10),0,axis='z',s=16),cyl(m,.008,.004,.085,s*(w/2-.10),0,axis='z',s=8)) for s in(-1,1)]
@prop('curtain_rod',FX,(2.06,.05,.11),mount='wall',mass=1.2,cat='fixture',rooms=['living','bedroom'])
def f(): rod_(2.0); [tube('metal_dark',[(x+.018*math.cos(a),.018*math.sin(a)-.006,.085) for a in np.linspace(0,2*PI,10,endpoint=False)],.0022,4,closed=True,g=False) for x in np.linspace(-.85,.85,14)] if L()<2 else None
def drape(x0,x1,h,seed,mat='linen#e4dccb',folds=9):
    r=np.random.default_rng(seed); ph=r.uniform(0,6); w=x1-x0; n=folds
    def fn(u,v): t=1-v; A=.030*(1-.25*t)+.012*t; return x0+w*(u+.012*np.sin(v*3+ph)*t),-.025-h*t,.085+A*np.sin(u*2*PI*n+ph+.35*np.sin(v*4)*t)+.012*np.sin(u*2*PI*n*.5+v*2)*t
    if L()<2: surf(mat,fn,n*(7 if L()==0 else 5),7 if L()==0 else 4,two=True,exact=True)
    else:       # far: creased sheets with flat normals, a smooth curve through so few points would shade like a board
        k=(9,5)[L()-2]; X=np.linspace(x0,x1,2*k+1); Z=.085+(.030,.024)[L()-2]*(-1.)**np.arange(2*k+1); V=[];N=[];U=[];F=[]
        for i in range(2*k):
            nn=np.array([Z[i]-Z[i+1],0,X[i+1]-X[i]]); nn/=np.linalg.norm(nn); o=len(V); l=math.hypot(X[i+1]-X[i],Z[i+1]-Z[i])
            for s in(1,-1): V+=[(X[i],-.025-h,Z[i]),(X[i+1],-.025-h,Z[i+1]),(X[i+1],-.025,Z[i+1]),(X[i],-.025,Z[i])]; N+=[nn*s]*4; U+=[(i*l,h),((i+1)*l,h),((i+1)*l,0),(i*l,0)]
            F+=[(o,o+1,o+2),(o,o+2,o+3),(o+4,o+6,o+5),(o+4,o+7,o+6)]
        emit(mat,V,N,U,F)
@prop('curtain_pair',FX,(2.06,2.4,.16),mount='wall',mass=4,mat='fabric',cat='fixture',rooms=['living','bedroom','hotel'],lods=4,tint=dict(material='linen',palette=['#e4dccb','#8a9a9a','#5a6a72','#b86a4a','#2f3f4a','#c9b48a']),notes='origin at the rod wall plates; cloth hangs to y=-2.35')
def f(): rod_(2.0); drape(-.96,-.44,2.32,1); drape(.44,.96,2.32,2)
@prop('blinds_module',FX,(1.2,1.42,.05),mount='wall',mass=2.2,mat='metal',cat='fixture',rooms=['office','bath','kitchen'],notes='hangs from y=0 down to -1.4',tint=dict(material='paint',palette=['#e9e7e0','#8a9094','#3a3f42','#c9b28a']))
def f():
    W_='paint#e9e7e0'; box(W_,-.60,.60,-.035,0,.008,.045,.002); n=46 if L()==0 else (28 if L()==1 else 12); q_=1 if L()==0 else 46/28
    for i in range(n):
        y=-.05-i*1.31/(n-1)
        if L()<2: surf(W_,lambda u,v:((u-.5)*1.19,y+.0035*q_*np.sin(v*PI)+(v-.5)*.013*q_,.0265+(v-.5)*.024*q_),1,2 if L()==0 else 1,two=True,mn=1)
        else: dq(W_,(0,y,.0265),1.19,.050,'+z')
    box(W_,-.597,.597,-1.40,-1.38,.014,.039,.003); [cyl('cotton#f0eee6',.0011,-1.385,-.03,x,z,s=4,b=0) for x in(-.45,0,.45) for z in(.0135,.0395)] if L()<2 else None; cyl('acrylic',.004,-.85,-.04,-.52,.05,s=6) if L()<2 else None
