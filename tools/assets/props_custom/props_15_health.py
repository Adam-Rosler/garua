from kit import *
from parts import *
from wear import folds
import goods
HE='health'; RH=['clinic']; SS='steel_brushed'; BK='plastic#15171a'; WH='paint#eceeec'; LE='leather'; CH='chrome'
AN=dict(anchored=True,lods=4)
def pad(mat,x0,x1,y0,y1,z0,z1,p=9,puff=.12,n=8,**k): cushion(mat,x1-x0,y1-y0,z1-z0,(x0+x1)/2,y0,(z0+z1)/2,p=p,puff=puff,n=n,**k)
@prop('hospital_bed',HE,(1.02,1.12,2.16),mass=125,mat='metal',cat='health',rooms=['hospital','clinic'],breaks=(8,'metal'),seats=[dict(pos=[0,.60,.2],yaw=90)],lods=4,knock=500,notes='head at -z; node backrest (hinge x, raised 28 deg at rest); node rail_l/rail_r slide down; castors allow rolling')
def f():
    m='paint#d9dddc'; PL='plastic#e8ebea'; [castor(sx*.38,sz*.78,.062,.16) for sx in(-1,1) for sz in(-1,1)]; box(m,-.40,.40,.16,.21,-.84,.84,.006); [tube(m,[(s*.30,.21,-.55),(s*.30,.42,-.20)],.022,10) for s in(-1,1)]; [tube(m,[(s*.30,.21,.20),(s*.30,.42,.55)],.022,10) for s in(-1,1)]; [box(m,s*.40-.02,s*.40+.02,.42,.47,-.98,.98,.004) for s in(-1,1)]; [box(m,-.40,.40,.42,.46,z-.02,z+.02,.003) for z in(-.96,-.3,.3,.96)]; cyl(m,.024,.21,.42,0,0,s=12)
    def hb(z,h,t=.035):
        P=[(-.45,.40),(.45,.40),(.47,.46),(.47,h-.08),(.40,h),(-.40,h),(-.47,h-.08),(-.47,.46)]; prism(PL,P,z-t/2,z+t/2,b=.008,holes=[[(p[0],p[1]) for p in rrect(.52,.07,.03,3,0,h-.10)]]); prism('plastic#5f8fa8',rrect(.70,h-.66,.05,3,0,(h-.10+.50)/2-.0),z-t/2-.002,z+t/2+.002,b=.003) if h>.8 else None
    hb(-1.03,1.10); hb(1.03,.92); dq('a_press:clipform',(.0,.70,1.052),.20,.28)
    # mattress in two sections: flat legs, raised back
    box('plastic#e8ebea',-.42,.42,.47,.485,-.02,.98,.002); pad('nylon#4a7a96',-.42,.42,.485,.60,-.02,.99,p=10,puff=.05); 
    with node('backrest',(0,.48,-.03),type='hinge',axis='x',range=(-28,45)):
        with at(0,.48,-.03,rx=28): box('plastic#e8ebea',-.42,.42,-.01,.005,-.94,0,.002); pad('nylon#4a7a96',-.42,.42,.005,.12,-.96,.0,p=10,puff=.05); cushion('cotton#f2f2ee',.56,.12,.36,0,.115,-.72,p=3.2,puff=.5,n=9,wr=.010)
    def sh(u,v): X=np.interp(u,[0,.125,.25,.75,.875,1],[-.53,-.440,-.415,.415,.440,.53]); e=np.clip((np.abs(X)-.42)/.11,0,1); zz=-.02+1.0*(1-v)-.0; return np.clip(X,-.435-.012*np.sin(v*19),.435+.012*np.sin(v*17+1)),.627+.007*np.sin(X*6+v*7)+.005*np.sin(v*21-X*9)-e*.17,zz
    surf('cotton#e9eef0',sh,16,12,two=True,mn=8); surf('cotton#a9c4d0',lambda u,v: tuple(np.array(sh(u,v*.18+.80))+np.array([0,.007,0])[:,None,None]),16,3,two=True,mn=8)
    for s,nm in((-1,'rail_l'),(1,'rail_r')):
        with node(nm,(s*.47,.60,-.30),type='slide',axis='y',range=(0,-.30)): tube(m,[(s*.47,.66,-.72),(s*.47,.92,-.66),(s*.47,.92,.06),(s*.47,.66,.12)],.014,10,closed=True,fil=.06); [cyl(m,.008,.665,.915,s*.47,-.54+i*.13,s=8,b=0) for i in range(5)]; [cyl(m,.012,.45,.70,s*.455,z,s=8) for z in(-.50,-.10)]
    cbox(-.47,.47,.16,.61,-1.03,1.03); cbox(-.47,.47,.4,1.1,-1.05,-1.01); cbox(-.47,.47,.4,.92,1.01,1.05)
@prop('iv_stand',HE,(.58,1.96,.58),mass=5.5,mat='metal',cat='health',rooms=RH+['hospital'],knock=6,breaks=(3,'metal'))
def f():
    for i in range(5): a=math.radians(72*i+90); c,s=math.cos(a),math.sin(a); tube(CH,[(c*.02,.115,s*.02),(c*.16,.10,s*.16),(c*.26,.065,s*.26)],.0115,8,fil=.05); castor(c*.26,s*.26,.024,.065,ry=30*i)
    lathe(CH,[(.030,.085),(.032,.10),(.026,.14),(.014,.15)],16); cyl(CH,.0125,.12,1.10,s=12); cyl(CH,.0085,1.08,1.92,s=10); lathe(BK,[(.018,1.06),(.021,1.07),(.021,1.115),(.014,1.13)],14); cyl(BK,.008,.018,.05,1.09,0,axis='x',s=10)
    [tube(CH,[(0,1.90,0),(c*.07,1.92,s*.07),(c*.11,1.90,s*.11),(c*.125,1.925,s*.125)],.0042,6,fil=.015) for c,s in((1,0),(-1,0),(0,1),(0,-1))]
    def bag_(x,z,c,h=.20,w=.12):
        surf('acrylic',lambda u,v:(x+(u-.5)*w,1.885-h+h*v,z+.018*np.sin(u*PI)*np.sin(np.clip(v*1.05,0,1)*PI)**.5),6,6); surf('acrylic',lambda u,v:(x-(u-.5)*w,1.885-h+h*v,z-.018*np.sin(u*PI)*np.sin(np.clip(v*1.05,0,1)*PI)**.5),6,6); surf('water'+c,lambda u,v:(x+(u-.5)*w*.94,1.89-h+h*.70*v,z+.014*np.sin(u*PI)*np.sin(np.clip(v,.0,1)*PI*.5+.6)),5,4,two=True); dq('a_pharma:w_alcohol' if False else 'a_press:receipt',(x,1.885-h*.45,z+.0195),.05,.07) if L()<2 else None
    bag_(.118,0,'#d8ecf4'); bag_(-.118,0,'#f0d890',.16,.10)
    if L()==2: box('plastic#dfe3e4',-.055,.055,1.18,1.34,.012,.085,0)
    if L()<2: lathe('acrylic',[(.004,1.555),(.010,1.565),(.010,1.62),(.004,1.63)],10,.118,0,0); cyl('plastic#e8eaea',.003,1.62,1.69,.118,0,s=6,b=0); tube('acrylic',cr([(.118,1.555,0),(.12,1.2,.02),(.16,.85,.10),(.10,.72,.16),(.05,.95,.10)],5),.0022,4,g=False); box('plastic#dfe3e4',-.055,.055,1.18,1.34,.012,.085,.006); dq('em_screen:kg' if False else 'em_screen:temp_f',(0,1.30,.0853),.085,.038); [box('plastic#6a8fa0',-.036+i*.026,-.016+i*.026,1.215,1.23,.085,.0875,.001) for i in range(3)]
    ccyl(.27,0,.12); ccyl(.03,.12,1.6); cbox(-.18,.18,1.6,1.93,-.05,.05)
@prop('medical_cabinet',HE,(.80,1.76,.40),mass=48,mat='metal',cat='health',rooms=RH+['pharmacy','hospital'],breaks=(12,'glass'),notes='nodes door_l, door_r; stocked',**AN)
def f():
    [box(WH,s*.40-(.018 if s>0 else 0),s*.40+(0 if s>0 else .018),.10,1.74,-.19,.17,.002) for s in(-1,1)]; [box(WH,-.382,.382,y,y+.018,-.19,.17,.001) for y in(.10,.70,1.722)]; box(WH,-.385,.385,.10,1.74,-.195,-.187,0); [cyl(CH,.016,0,.10,sx*.36,sz*.155,s=12) for sx in(-1,1) for sz in(-1,1)]; [pane_y(y,-.38,.38,-.185,.155,edge='alu') for y in(1.02,1.36)]
    for i,(y,ids) in enumerate(((.72,['alcohol','champu_a','jarabe']),(1.025,['dolorin','resfri','vitac','alerg','gastro']),(1.365,['curas','tosin','calcio','omega','mialg']))): goods.row('pharmacy',ids,-.375,.375,y,.145,.30,.30,1.)
    for s,nm in((-1,'door_l'),(1,'door_r')):
        x0,x1=(-.398,-.002) if s<0 else (.002,.398)
        with node(nm,(s*.398,.72,.17),type='hinge',axis='y',range=(0,-110) if s<0 else (0,110)): frame(WH,x0,x1,.722,1.738,.17,.188,.035); pane(x0+.035,x1-.035,.757,1.703,.179); knob(CH,x1-.018 if s<0 else x0+.018,1.20,.188,.009,.018)
        doorf(WH,x0,x1,.12,.70,.17,'l' if s<0 else 'r',h='knob',hm=CH,hy=.55)
    prism('plastic_gloss#c0201a',[(p[0]*.055,p[1]*.055) for p in((-.33,-1),(.33,-1),(.33,-.33),(1,-.33),(1,.33),(.33,.33),(.33,1),(-.33,1),(-.33,.33),(-1,.33),(-1,-.33),(-.33,-.33))],.188,.190,b=0,o=(-.20,.40,0)); cbox(-.40,.40,0,1.74,-.19,.19); sup(1.74,-.38,.38,-.18,.16)
@prop('exam_table',HE,(.68,.92,1.90),mass=58,mat='metal',cat='health',rooms=RH+['vet'],breaks=(6,'metal'),knock=300,seats=[dict(pos=[0,.80,.6],yaw=0)],lods=4,notes='head at -z; paper roll')
def f():
    box(WH,-.30,.30,.14,.62,-.62,.62,.004); box('plastic#3a4046',-.28,.28,.0,.14,-.58,.58,.002); 
    with at(ry=90): drawers(WH,-.55,.0,[.16,.38,.60],.30,h='bar',hm=CH); [doorf(WH,.005,.55,.16,.60,.30,'r',h='bar',hm=CH) for _ in(0,)]
    box(CH,-.31,.31,.62,.655,-.92,.92,.004); pad(LE+'#2f6a7a',-.335,.335,.655,.755,-.36,.94,p=9,puff=.08); 
    with at(0,.70,-.36,rx=22): pad(LE+'#2f6a7a',-.335,.335,-.045,.055,-.58,.01,p=9,puff=.08)
    surf('paper#f8f8f5',lambda u,v:((u-.5)*.50,.768+.003*np.sin(u*8+v*11)-np.clip(.05-v,0,1)*4*.35,.95-1.28*v),3,14,two=True); surf('paper#f8f8f5',lambda u,v:((u-.5)*.50,.775+.215*v,-.335-.53*v),2,3,two=True); cyl('paper#f8f8f5',.045,-.25,.25,.83,-.98,axis='x',s=18); cyl(CH,.008,-.30,.30,.83,-.98,axis='x',s=8); [tube(CH,[(s*.30,.64,-.90),(s*.30,.83,-.98)],.007,6) for s in(-1,1)]
    cb('metal_dark',0,0,.92,.42,.22,.30,.004) if False else (box(CH,-.20,.20,.20,.225,.64,.92,.004),box('rubber',-.19,.19,.225,.231,.65,.91,.002),[tube(CH,[(s*.18,.21,.90),(s*.18,.0,.90)],.010,8) for s in(-1,1)]); cbox(-.33,.33,0,.76,-.62,.92); cbox(-.33,.33,.6,1.0,-.95,-.36); sup(.77,-.30,.30,-.30,.90)
@prop('dentist_chair',HE,(1.45,2.05,2.05),mass=260,mat='metal',cat='health',rooms=['dentist'],breaks=(10,'metal'),seats=[dict(pos=[-.15,.58,.10],yaw=0)],notes='node lamp (hinge); lamp light em_cool; delivery unit on +x side',**AN)
def f():
    X=-.15; U=LE+'#3d6f80'; box(WH,X-.26,X+.26,0,.05,-.45,.35,.010); loft(WH,[[(X+a,.05,-.05-b) for a,b in rrect(.40,.62,.08,4)],[(X+a,.20,-.05-b) for a,b in rrect(.30,.42,.10,4)],[(X+a,.40,-.05-b) for a,b in rrect(.34,.60,.08,4)]],True,True,crease=40); box('plastic#d9dddc',X-.24,X+.24,.40,.45,-.35,.45,.02,bs=2)
    # seat & back as swept cushion
    P=cr([(.98,.42),(.80,.44),(.55,.52),(.30,.575),(.05,.555),(-.15,.56),(-.35,.70),(-.60,.90),(-.85,1.08)],3); W=np.interp(np.linspace(0,1,len(P)),[0,.2,.45,.65,.85,1],[.36,.40,.54,.56,.46,.34])
    def fn(u,v): i=v*(len(P)-1); z=np.interp(i,range(len(P)),[p[0] for p in P]); y=np.interp(i,range(len(P)),[p[1] for p in P]); w=np.interp(i,range(len(P)),W); q=2*u-1; return X+q*w/2,y+.045*np.abs(q)**2.4-.0*q+.004*np.sin(v*40)*0,z
    surf(U,fn,10,22,thick=.085); T=lambda s:[(X+s*w/2*.93,p[1]-.045,p[0]) for p,w in zip(P,W)]; [tube('plastic#d9dddc',T(s),.022,8,g=False) for s in(-1,1)]; [tube(BK,[(X+a,.46,-.05),(X+a,.50,-.12)],.02,8) for a in()]
    with at(X,1.16,-.93,rx=32): pad(U,-.13,.13,-.03,.05,-.09,.10,p=4,puff=.3); box(CH,-.02,.02,-.055,-.03,-.06,.16,.003)
    [ (tube('plastic#d9dddc',[(X+s*.27,.50,-.15),(X+s*.34,.62,-.10),(X+s*.34,.74,.0)],.018,8,fil=.04),pad(U,X+s*.34-.04,X+s*.34+.04,.735,.775,-.18,.22,p=4,puff=.2,n=6)) for s in(-1,1)]
    # delivery unit with tray, spittoon, monitor and lamp arm
    box(WH,.34,.62,0,.92,-.62,-.30,.020,bs=2); lathe('porcelain#f3f5f4',[(0,.93),(.05,.93),(.11,.965),(.13,1.0),(.124,1.0),(.10,.972),(.045,.942),(0,.940)],26,.48,0,-.42); tube(CH,[(.58,.92,-.50),(.58,1.10,-.50),(.52,1.10,-.46),(.52,1.04,-.45)],.007,8,fil=.02); [lathe('glass_clear',[(.024,0),(.032,.075),(.030,.075),(.022,.004),(0,.004)],14,.40,.92,-.34)]
    tube(WH,[(.55,.60,-.36),(.55,.72,.10),(.42,.80,.30)],.022,10,fil=.05); box(WH,.16,.56,.80,.83,.14,.50,.012); box(SS,.19,.53,.831,.835,.18,.38,.002); [tube(('steel_smooth'),[(.24+i*.045,.838,.20),(.24+i*.045,.838,.34)],.0025,5) for i in range(6)] if L()<2 else None
    for i in range(4): x=.21+i*.085; lathe(SS,[(.008,0),(.011,.03),(.010,.10),(.005,.13)],10,x,.835,.44) ; tube('plastic#8a9296',cr([(x,.835,.44),(x,.62,.52),(x+.01,.52,.45),(x+.02,.66,.36),(x+.02,.80,.34)],4),.006,6,g=False) if L()<2 else None
    tube(WH,[(.50,.92,-.55),(.50,1.72,-.55)],.026,12); 
    with node('lamp',(.50,1.72,-.55),type='hinge',axis='y',range=(-60,60)):
        tube(WH,[(.50,1.70,-.55),(.50,1.86,-.50),(.05,1.98,-.10),(-.10,1.80,.10)],.020,10,fil=.10); 
        with at(-.12,1.74,.12,ry=-30,rx=115): prism(WH,rrect(.26,.14,.05,4),-.03,.03,b=.012); dq('em_cool',(0,0,.0305),.20,.085); [tube(WH,[(s*.13,-.05,.0),(s*.17,-.05,.05),(s*.17,.05,.05),(s*.13,.05,0)],.007,8,fil=.02) for s in(-1,1)]
        light((-.14,1.70,.14),(.95,.98,1),1400,(-.1,-.9,.1),'spot',50,mat='em_cool',node='lamp')
    tube(WH,[(.50,1.42,-.55),(.50,1.42,-.40)],.016,8); 
    with at(.50,1.44,-.38,ry=-28): box(BK,-.22,.22,-.13,.14,-.02,.006,.005); dq('em_screen:vitals',(0,.005,.0062),.41,.235)
    if L()<2: lathe(CH,[(0,0),(.09,0),(.095,.008),(.03,.022)],20,-.70,0,.25) if False else None
    cbox(X-.27,X+.27,0,.62,-.45,.95); cbox(X-.25,X+.25,.6,1.15,-.95,-.35); cbox(.34,.62,0,1.0,-.62,-.3); cbox(.16,.56,.78,.84,.14,.5)
@prop('hair_dryer_salon',HE,(.62,1.62,.66),mass=16,mat='plastic',cat='health',rooms=['salon'],knock=12,breaks=(4,'plastic'))
def f():
    [ (tube(CH,[(0,.10,0),(math.cos(a)*.28,.055,math.sin(a)*.28)],.013,8),castor(math.cos(a)*.28,math.sin(a)*.28,.022,.055,ry=40*i)) for i,a in enumerate(np.arange(5)*2*PI/5+.3)]; lathe(CH,[(.03,.08),(.03,.13),(.018,.14)],14); cyl(CH,.016,.10,1.28,s=12); tube(CH,[(0,1.26,0),(0,1.40,.02),(0,1.42,.14)],.013,10,fil=.05)
    C_='plastic_gloss#e0a8a0'; f_=S.sub(S.u(S.ell((0,1.36,.20),(.180,.190,.200)),S.cyl((0,1.26,.20),.170,.06,rd=.03),k=.05),S.ell((0,1.33,.20),(.158,.170,.176)),S.box((0,1.10,.20),(.30,.12,.30)),S.box((0,1.25,.40),(.13,.09,.14),.03),k=.012)
    sdf(C_,f_,(-.21,1.18,-.03),(.21,1.58,.44),.0095,1500,key='hd'); box('plastic#4a4e52',-.055,.055,1.30,1.42,-.045,.02,.010); [cyl('plastic#eee',.014,-.055,-.045,x,1.36,axis='z',s=14) for x in(-.025,.025)]; ccyl(.28,0,.1); ccyl(.03,.1,1.2); ccyl(.18,1.18,1.55,0,.2)
@prop('salon_mirror',HE,(.90,2.0,.42),mass=52,mat='wood',cat='health',rooms=['salon','barber'],breaks=(14,'glass'),notes='styling station against wall (back z=-.19); bulbs em_warm',**AN)
def f():
    W_='wood_walnut'; box('metal_dark',-.45,.45,0,2.0,-.21,-.17,.003); prism('mirror',rrect(.70,1.10,.05,4,0,1.38),-.17,-.165,b=.002); frame('brass',-.36,.36,.82,1.94,-.171,-.158,.012,.002); box(W_,-.45,.45,.72,.78,-.17,.18,.005,grain='x'); box(W_,-.45,.45,.50,.72,-.17,.16,.003,grain='x'); drawers(W_,-.44,.44,[.51,.71],.16,h='knob',hm='brass'); box(CH,-.25,.25,.16,.18,-.10,.12,.004); [tube(CH,[(s*.24,.17,-.17),(s*.24,.17,.10)],.012,8) for s in(-1,1)]
    for s in(-1,1):
        for i in range(5): y=.95+i*.21; cyl('brass',.020,-.17,-.150,s*.405,y,axis='z',s=14); sphere('em_glow',.028,s*.405,y,-.125,14)
    light((0,1.4,-.05),(1,.82,.60),900,(0,0,1),'point',mat='em_glow')
    if L()<2:
        goods.STOCK['pharmacy']['champu_a'][0](-.36,.781,-.06); goods.STOCK['pharmacy']['champu_b'][0](-.28,.781,-.08); lathe('glass_tint#5fa8c8',[(0,0),(.032,0),(.034,.004),(.034,.13),(.031,.13),(.030,.006),(0,.006)],16,.30,.781,-.06); [prism('plastic#17181a',[(-.010,0),(.010,0),(.010,.17),(-.010,.17)],-.0015,.0015,b=0,o=(.30+d,.80,-.06+d*.4)) for d in(-.012,.010)]
        with at(.10,.781,.04,ry=35): hairdryer()
        tube('steel_smooth',[(-.10,.785,.05),(.0,.785,.02)],.0025,5); tube('steel_smooth',[(-.10,.785,.03),(.0,.787,.04)],.0025,5); [lathe(BK,[(.012,-.002),(.014,0),(.012,.002),(.010,0),(.012,-.002)],12,-.12,.785,.02+i*.036) for i in(0,1)]
    cbox(-.45,.45,0,2.0,-.21,-.16); cbox(-.45,.45,.50,.78,-.17,.18); sup(.78,-.43,.43,-.15,.16)
def hairdryer(col='#17181a'):
    m='plastic_gloss'+col; cyl(m,.038,-.08,.08,.040,0,axis='x',s=18,b=.008); cyl(m,.030,.08,.14,.040,0,axis='x',s=16,r2=.024); tube(m,[(-.03,.034,.0),(-.05,.022,.11)],sec=rrect(.034,.026,.010,2),up=(0,1,0)); lathe('steel_perf',[(.034,-.0815),(0,-.0815)][::-1],16,.040,0,0,axis='x',g=False)
@prop('treadmill','gym',(.86,1.48,1.92),mass=115,mat='metal',cat='gym',rooms=['gym','hotel'],breaks=(7,'metal'),notes='belt node (uv scroll in v); runner faces -z console... user stands at z=+.1 facing -z; screen em_screen:treadmill',**AN)
def f():
    m='metal_dark'; [box(m,s*.36-.055,s*.36+.055,.05,.17,-.62,.94,.010) for s in(-1,1)]; [box('plastic#2a2d30',s*.36-.056,s*.36+.056,.170,.178,-.40,.92,.003) for s in(-1,1)]; sdf('plastic#1c1e21',S.box((0,.15,-.66),(.41,.11,.22),.07),(-.44,.02,-.92),(.44,.28,-.42),.014,700,key='hood') if L()<3 else box('plastic#1c1e21',-.41,.41,.04,.26,-.88,-.44,.01)
    with node('belt',(0,.155,.2),type='belt',axis='z'): box('rubber',-.275,.275,.150,.160,-.50,.92,.0)
    [cyl(m,.045,-.29,.29,.115,z,axis='x',s=16) for z in(.90,)]; [cyl('rubber',.03,s*.38-.015,s*.38+.015,.03,.86,axis='x',s=14) for s in(-1,1)]; [box('rubber',s*.33-.03,s*.33+.03,0,.05,-.80,-.74,.004) for s in(-1,1)]
    for s in(-1,1): tube(m,[(s*.36,.18,-.66),(s*.36,1.15,-.74)],sec=rrect(.075,.045,.012,2),up=(1,0,0)); tube(m,[(s*.36,1.00,-.72),(s*.36,1.04,-.20)],sec=rrect(.045,.045,.018,2),up=(1,0,0)); tube('rubber#222',[(s*.36,1.04,-.38),(s*.36,1.045,-.19)],.026,10)
    with at(0,1.20,-.72,rx=-22): box('plastic#1c1e21',-.40,.40,-.10,.20,-.045,.0,.02,bs=2); box('plastic_gloss#07080a',-.25,.25,-.045,.175,0,.004,.004); dq('em_screen:treadmill',(0,.065,.0042),.46,.20); [cyl('plastic'+c,.013,0,.006,x,-.072,axis='z',s=14) for x,c in((-.22,'#2aa04a'),(-.17,'#d8d8d4'),(.17,'#d8d8d4'),(.22,'#d8d8d4'))]; box('plastic_gloss#d0201a',-.022,.022,-.088,-.056,0,.010,.004); [box('plastic#2a2d30',s*.33-.045,s*.33+.045,-.08,.10,-.03,.004,.012) for s in(-1,1)]
    tube('nylon#d0201a',cr([(0,1.115,-.68),(.02,.98,-.66),(.05,.95,-.655)],3),.002,4,g=False) if L()==0 else None; box('plastic#8a9296',-.12,.12,.262,.268,-.70,-.60,.002) if L()<2 else None
    cbox(-.42,.42,0,.17,-.88,.95); cbox(-.42,.42,.17,.27,-.88,-.44); [cbox(s*.36-.04,s*.36+.04,.17,1.1,-.80,-.62) for s in(-1,1)]; cbox(-.42,.42,1.0,1.42,-.86,-.62)
@prop('spin_bike','gym',(.54,1.22,1.18),mass=48,mat='metal',cat='gym',rooms=['gym'],knock=200,breaks=(6,'metal'),lods=4,seats=[dict(pos=[0,.98,.24],yaw=180)],notes='rider faces -z; node cranks (spin x), node flywheel (spin x)')
def f():
    m='paint#1f2226'; A='paint#c9332a'; [tube(m,[(-.25,.045,z),(.25,.045,z)],sec=rrect(.06,.04,.01,2),up=(0,1,0)) for z in(-.50,.48)]; [ (box('rubber',s*.24-.03,s*.24+.03,0,.03,z-.035,z+.035,.004)) for s in(-1,1) for z in(-.50,.48)]
    R=lambda a,b,w=.07,h=.045: tube(m,[a,b],sec=rrect(h,w,.012,2),up=(1,0,0)); R((0,.07,.48),(0,.46,.06)); R((0,.07,-.50),(0,.42,.0)); R((0,.42,.10),(0,.80,.22)); R((0,.38,.02),(0,.84,-.34)); [tube(m,[(s*.055,.075,-.49),(s*.055,.66,-.34)],sec=rrect(.02,.05,.006,1),up=(1,0,0)) for s in(-1,1)]
    tube(CH,[(0,.74,.20),(0,.93,.262)],sec=rrect(.034,.05,.008,2),up=(1,0,0)); tube(CH,[(0,.80,-.31),(0,1.02,-.375)],sec=rrect(.034,.05,.008,2),up=(1,0,0)); box(m,-.02,.02,.925,.945,.18,.36,.004); [cyl('plastic#17181a',.018,.02,.055,y,z,axis='x',s=12) for y,z in((.77,.21),(.82,-.32))]
    sdf(LE+'#17181a',S.u(S.ell((0,.975,.32),(.085,.030,.085)),S.cap((0,.975,.30),(0,.972,.12),.040,.022),k=.04),(-.11,.92,.06),(.11,1.02,.43),.008,520,key='sad')
    tube(m,[(0,1.02,-.375),(0,1.05,-.40)],.022,8); tube(m,[(-.20,1.09,-.60),(-.20,1.07,-.42),(.20,1.07,-.42),(.20,1.09,-.60)],.014,10,fil=.06); tube('rubber#1a1b1d',[(-.20,1.085,-.60),(-.20,1.072,-.46)],.018,10); tube('rubber#1a1b1d',[(.20,1.085,-.60),(.20,1.072,-.46)],.018,10); tube('rubber#1a1b1d',[(-.12,1.07,-.42),(.12,1.07,-.42)],.018,10)
    with at(0,1.11,-.43,rx=-30): box('plastic#17181a',-.075,.075,-.03,.075,-.012,.012,.008); dq('em_screen:spin',(0,.022,.0122),.13,.085)
    with node('flywheel',(0,.36,-.40),type='spin',axis='x',rpm=0): lathe('steel_smooth',[(.0,-.014),(.10,-.014),(.10,-.006),(.18,-.006),(.18,-.016),(.232,-.016),(.236,-.010),(.236,.010),(.232,.016),(.18,.016),(.18,.006),(.10,.006),(.10,.014),(0,.014)],44,0,.36,-.40,axis='x',crease=30); [box(A,-.0165,-.0150,.36+.206*math.cos(a)-.03,.36+.206*math.cos(a)+.03,-.40+.206*math.sin(a)-.010,-.40+.206*math.sin(a)+.010,0) for a in(0,2.1,4.2)]
    sdf(A,S.u(S.cyl((.052,.36,-.40),.075,.018,0,.01),S.cyl((.052,.40,.06),.115,.018,0,.01),S.box((.052,.385,-.17),(.018,.070,.24),.01),k=.03),(.02,.24,-.50),(.09,.54,.20),.008,520,key='guard')
    with node('cranks',(0,.40,.06),type='spin',axis='x',rpm=0):
        cyl(CH,.016,-.10,.10,.40,.06,axis='x',s=12); 
        for s,a in((-1,35),(1,215)): c_,s_=math.cos(math.radians(a)),math.sin(math.radians(a)); p=(s*.10,.40+.165*s_,.06+.165*c_); tube('steel_smooth',[(s*.10,.40,.06),p],sec=rrect(.014,.028,.004,1),up=(1,0,0)); box('plastic#17181a',s*.155-.045,s*.155+.045,p[1]-.012,p[1]+.012,p[2]-.045,p[2]+.045,.005); tube('nylon#2a2c2e',[(s*.155-.035,p[1]+.01,p[2]-.02),(s*.155-.03,p[1]+.055,p[2]-.025),(s*.155+.03,p[1]+.055,p[2]-.025),(s*.155+.035,p[1]+.01,p[2]-.02)],sec=[(.001,-.014),(.001,.014),(-.001,.014),(-.001,-.014)],up=(0,0,1),fil=.02) if L()<2 else None
    cbox(-.25,.25,0,.08,-.54,.52); cbox(-.10,.10,.08,1.0,-.62,.42)
def plate_w(x,y,z,r,t,col='#17181a',ax='x'):
    lathe('rubber'+col,[(.026,-t/2),(r*.45,-t/2),(r*.50,-t*.25),(r*.80,-t*.25),(r*.84,-t/2),(r*.985,-t/2),(r,-t*.35),(r,t*.35),(r*.985,t/2),(r*.84,t/2),(r*.80,t*.25),(r*.50,t*.25),(r*.45,t/2),(.026,t/2)],36,x if ax=='x' else x,y,z,axis=ax,crease=35); lathe('steel_smooth',[(.026,-t*.52),(.042,-t*.52),(.042,t*.52),(.026,t*.52)],18,x,y,z,axis=ax)
@prop('bench_press','gym',(1.90,1.34,1.72),mass=95,mat='metal',cat='gym',rooms=['gym'],breaks=(5,'metal'),seats=[dict(pos=[0,.44,.35],yaw=0)],notes='head at -z; node barbell',**AN)
def f():
    m='paint#22262a'; U=LE+'#8a1c1a'; s4=lambda pts,w=.06: tube(m,pts,sec=rrect(w,w,.006,1),up=(0,0,1) if abs(pts[0][2]-pts[-1][2])<.01 else (1,0,0))
    [tube(m,[(-.52,.03,z),(.52,.03,z)],sec=rrect(.06,.06,.006,1),up=(0,1,0)) for z in(-.62,)]; tube(m,[(0,.03,-.62),(0,.03,.78)],sec=rrect(.06,.06,.006,1),up=(0,1,0)); tube(m,[(-.24,.03,.78),(.24,.03,.78)],sec=rrect(.06,.06,.006,1),up=(0,1,0)); [tube(m,[(s*.50,.03,-.62),(s*.50,1.18,-.62)],sec=rrect(.06,.06,.006,1),up=(0,0,1)) for s in(-1,1)]; tube(m,[(-.50,.34,-.62),(.50,.34,-.62)],sec=rrect(.05,.05,.006,1),up=(0,1,0)); [tube(m,[(0,.05,z),(0,.37,z)],sec=rrect(.05,.05,.006,1),up=(0,0,1)) for z in(-.40,.55)]; tube(m,[(0,.36,-.62),(0,.36,.62)],sec=rrect(.05,.05,.006,1),up=(0,1,0)); [box('rubber',x-.035,x+.035,0,.004,z-.035,z+.035,0) for x,z in((-.5,-.62),(.5,-.62),(-.22,.78),(.22,.78))]
    pad(U,-.145,.145,.385,.455,-.56,.66,p=8,puff=.10); [ (box('steel_brushed',s*.50-.034,s*.50+.034,y,y+.012,-.59,-.52,.002),box('steel_brushed',s*.50-.034,s*.50+.034,y,y+.075,-.535,-.522,.002)) for s in(-1,1) for y in(.98,1.12)]
    with node('barbell',(0,1.008,-.560),type='free',axis='x'):
        cyl('steel_smooth',.0145,-.66,.66,1.0085,-.560,axis='x',s=12); [cyl('steel_smooth',.025,s*.66 if s>0 else -.95,.95 if s>0 else -.66,1.0085,-.560,axis='x',s=16) for s in(-1,1)]; [plate_w(s*.70,1.0085,-.560,.225,.045) for s in(-1,1)]; [plate_w(s*.745,1.0085,-.560,.170,.034) for s in(-1,1)]; [lathe(CH,[(.026,-.015),(.040,-.012),(.040,.012),(.026,.015)],16,s*.785,1.0085,-.560,axis='x') for s in(-1,1)]
    cbox(-.16,.16,0,.455,-.62,.80); [cbox(s*.5-.035,s*.5+.035,0,1.2,-.66,-.52) for s in(-1,1)]
@prop('dumbbell_rack','gym',(1.62,1.02,.62),mass=360,mat='metal',cat='gym',rooms=['gym'],breaks=(8,'metal'),**AN)
def f():
    m='paint#22262a'; [ (tube(m,[(s*.74,.03,-.28),(s*.74,.03,.28)],sec=rrect(.06,.06,.006,1),up=(0,1,0)),tube(m,[(s*.74,.03,.22),(s*.74,.98,-.24)],sec=rrect(.06,.07,.006,1),up=(1,0,0))) for s in(-1,1)]
    for r,(y,z,sz) in enumerate(((.22,.19,1.),(.52,.045,.80),(.80,-.09,.62))):
        with at(0,y,z,rx=18): [box(m,-.74,.74,-.008,.0,dz-.028,dz+.028,.003) for dz in(-.08,.08)]; [box(m,-.74,.74,-.05,-.008,s*.115-.004,s*.115+.004,.002) for s in(-1,1)]
        n=(5,6,7)[r]
        if L()<3:
            for i in range(n):
                x=-.62+i*1.24/(n-1); R=.066*sz
                with at(x,y,z,rx=18): 
                    cyl('chrome' if False else 'steel_smooth',.014*max(.8,sz),-.10,.10,R*.94,x*0,axis='z',s=10) if False else tube('steel_smooth',[(0,R*.92,-.07),(0,R*.92,.07)],.014,10)
                    for s in(-1,1): prism('rubber#1b1c1e',[(R*math.cos(a+PI/6),R*.92+R*math.sin(a+PI/6)) for a in np.arange(6)*PI/3],s*.115-.047*sz-.005,s*.115+.047*sz+.005,b=.006); (dq('a_panel:disc20' if r==0 else 'a_panel:disc10',(0,R*.92,s*(.12+.047*sz)+.0015),R*.9,R*.9,'+z') if s>0 and L()<2 else None)
        else:
            R=.066*sz; 
            with at(0,y,z,rx=18): [prism('rubber#1b1c1e',[(-.66,R*.1),(.66,R*.1),(.66,R*1.75),(-.66,R*1.75)],s*.115-.047*sz,s*.115+.047*sz,b=0) for s in(-1,1)]
    cbox(-.78,.78,0,.5,-.30,.32); cbox(-.78,.78,.5,1.0,-.30,.12)
@prop('yoga_mat','gym',(.61,.09,1.73),mass=1.3,mat='fabric',cat='gym',rooms=['gym','home','park'],tint=dict(material='plastic_aged',palette=['#7a4a8a','#2f7a7a','#c4622a','#3a5a8a']),notes='unrolled with a curled end')
def f():
    P=[(.86,.0055),(.4,.0055),(0,.0055),(-.55,.0055),(-.68,.006)]+[(-.72-.036*math.sin(a)*(1-a/22),.038-.036*math.cos(a)*(1-a/22)) for a in np.linspace(.4,2*PI*1.55,seg(26,8))]
    n=len(P); surf('plastic_aged#7a4a8a',lambda u,v:((u-.5)*.61,np.interp(v*(n-1),range(n),[p[1] for p in P]),np.interp(v*(n-1),range(n),[p[0] for p in P])),1,n-1,thick=.005,mn=1) if L()==0 else surf('plastic_aged#7a4a8a',lambda u,v:((u-.5)*.61,np.interp(v*(n-1),range(n),[p[1] for p in P]),np.interp(v*(n-1),range(n),[p[0] for p in P])),1,n-1,two=True,mn=1); cbox(-.305,.305,0,.008,-.86,.86)
@prop('punching_bag','gym',(.40,2.02,.40),mount='ceiling',mass=38,mat='fabric',cat='gym',rooms=['gym'],lods=4,breaks=(4,'fabric'),notes='hangs from y=0; node bag swings as pendulum about its pivot (type gimbal)')
def f():
    m='metal_dark'; box(m,-.06,.06,-.010,0,-.06,.06,.002); tube('steel_smooth',[(-.018,-.01,0),(-.018,-.045,0),(.018,-.045,0),(.018,-.01,0)],.006,8,fil=.017)
    with node('bag',(0,-.045,0),type='gimbal',axis='xz',range=(-60,60)):
        cyl('steel_smooth',.007,-.13,-.05,s=8); R_=LE+'#8a1512'; 
        for a in np.arange(4)*PI/2+.4:
            p0=np.array([.012*math.cos(a),-.13,.012*math.sin(a)]);p1=np.array([.155*math.cos(a),-.62,.155*math.sin(a)]); 
            if L()==0: n=13; d=(p1-p0)/n; [tube('steel_smooth',[p0+d*(i+.0)+np.cross(d,[math.cos(a+i*PI/2),0,math.sin(a+i*PI/2)])/np.linalg.norm(d)*w for w in(-.008,.008)] if False else ring_(p0+d*(i+.5),d,.024,.010,i%2),.0026,4,closed=True,g=False) for i in range(n)]
            else: tube('steel_smooth',[p0,p1],.004,4)
        lathe(R_,[(0,-1.98),(.10,-1.985),(.155,-1.965),(.168,-1.92),(.172,-1.6),(.170,-1.2),(.172,-.80),(.168,-.68),(.150,-.645),(0,-.640)],30,crease=60); [lathe('nylon#15171a',[(.1735,y-.022),(.1745,y),(.1735,y+.022)],30,0,0,0) for y in(-.72,-1.86)]; [cyl('steel_smooth',.010,-.66,-.615,.155*math.cos(a),.155*math.sin(a),s=8) for a in np.arange(4)*PI/2+.4]; text_wrap('GOLPE',-1.27,.1735)
    ccyl(.172,-1.98,-.64)
def ring_(c,d,l,w,odd):
    d=np.asarray(d)/np.linalg.norm(d); u=np.cross(d,[.3,.2,.9]); u/=np.linalg.norm(u); v=np.cross(d,u); s=u if odd else v; a=np.linspace(0,2*PI,8,endpoint=False); return np.asarray(c)+np.outer(np.cos(a)*l,d)+np.outer(np.sin(a)*w,s)
def text_wrap(s,y,r,h=.11,mat='paint#f0ead8'):
    if L()>1: return
    import fetch; G,w=glyphs(s,fetch.font('Bebas Neue'),h); 
    for o,hs in G:
        t=np.array(earcut(o,hs)).reshape(-1,3); P=np.array([p for q in(o,*hs) for p in q]); a=(P[:,0]-w/2)/r; V=np.c_[np.sin(a)*(r+.0012),y-h/2+P[:,1],np.cos(a)*(r+.0012)]; N=np.c_[np.sin(a),0*a,np.cos(a)]; c=np.cross(V[t[:,1]]-V[t[:,0]],V[t[:,2]]-V[t[:,0]]); b=(c*N[t[:,0]]).sum(1)<0; t[b]=t[b][:,[0,2,1]]; o_=K().keep; K().keep=True; emit(mat,V,N,P,t); K().keep=o_
