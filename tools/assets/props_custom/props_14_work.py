from kit import *
from parts import *
from props_10_home import monitor_, keyb, mouse, star5
import goods
OF='office'; RO=['office']; SS='steel_brushed'; BK='plastic#15171a'; LG='plastic#d9dbd8'; WL='wood_light'
AN=dict(anchored=True,lods=4)
def binder(x,y,z,i,h=.30,w=.055,d=.27,ry=0):
    with at(x,y,z,ry=ry): box('paper#ece6d6',-w/2+.004,w/2-.004,.006,h-.008,-d/2+.004,d/2-.006,0); dq(f'a_books:b{i%6}',(0,h/2,d/2),w,h); c=('#1f3f6a','#8a1f1c','#1f5a3a','#2a2c30','#d9a21a','#6a6e72')[i%6]; box('plastic'+c,-w/2,-w/2+.003,0,h,-d/2,d/2-.0004,0); box('plastic'+c,w/2-.003,w/2,0,h,-d/2,d/2-.0004,0)
def books(x0,x1,y,z,d=.20,hmax=.28,seed=0,lean=True,style='s'):
    """row of books between x0..x1, spines at z facing +z"""
    g=np.random.default_rng(seed); x=x0; A=M.atlas('a_books')
    if L()>=2:
        n=max(1,int((x1-x0)/.30)); 
        for i in range(n): a=x0+(x1-x0)*i/n; b=x0+(x1-x0)*(i+1)/n; k=int(g.integers(0,36)); m,_=rect('a_books:s0'); q=A[f's{k}']; r=A[f's{min(43,k+7)}']; dq(f'a_books:s{k}',((a+b)/2,y+hmax*.42,z),b-a,hmax*.84) if False else [dq(f'a_books:s{(k+j)%44}',(a+(b-a)*(j+.5)/7,y+hmax*.41,z),(b-a)/7,hmax*.82) for j in range(7)]
        box('paper#d9cfb8',x0,x1,y,y+hmax*.78,z-d,z-.004,0); return
    while x<x1-.012:
        k=int(g.integers(0,44)); u0,v0,u1,v1=A[f's{k}']; h=hmax*g.uniform(.72,.98); t=max(.014,min(.05,h*(u1-u0)/(v1-v0)*g.uniform(.9,1.3))); dd=d*g.uniform(.82,1.)
        if x+t>x1: break
        with at(x+t/2,y,z,rz=0): dq(f'a_books:s{k}',(0,h/2,0),t,h); m=g.choice(['#6a2420','#1f3a5a','#d8cfb8','#2a2c30','#3a5a40','#8a6a3a']); V=[(t/2,0,0),(t/2,0,-dd),(t/2,h,-dd),(t/2,h,0),(-t/2,0,-dd),(-t/2,0,0),(-t/2,h,0),(-t/2,h,-dd)]; emit('cardboard'+m,V,[(1,0,0)]*4+[(-1,0,0)]*4,[(0,0),(dd,0),(dd,h),(0,h)]*2,[(0,1,2),(0,2,3),(4,5,6),(4,6,7)]); emit('paper#efe7d2',[(-t/2,h-.003,0),(t/2,h-.003,0),(t/2,h-.003,-dd),(-t/2,h-.003,-dd)],[(0,1,0)]*4,[(0,0),(t,0),(t,dd),(0,dd)],[(0,1,2),(0,2,3)])
        x+=t+.0006
def mug_(x,y,z,c='#c9553a',ry=60):
    if L()<2: from props_08_kitchen import mug; mug(x,y,z,c,ry=ry)
def pens(x,y,z):
    if L()<2: lathe('mesh_wire#222' if False else 'metal_dark',[(0,0),(.036,0),(.036,.095),(.034,.095),(.034,.003)],16,x,y,z); [tube('plastic_gloss'+c,[(x+dx*.5,y+.01,z+dz*.5),(x+dx*1.4,y+.15+abs(dx),z+dz*1.4)],.0038,6) for c,dx,dz in(('#1f4fa8',.018,.006),('#c0201a',-.016,.010),('#e8b81a',.004,-.018),('#1a1a1c',-.008,-.012))]
def papers(x,y,z,n=3,ry=0):
    if L()<2: [box('paper#f6f4ee',x-.105+i*.003,x+.105+i*.003,y+i*.0012,y+i*.0012+.001,z-.148,z+.148,0) for i in range(n)]; dq('a_press:clipform',(x+(n-1)*.003,y+n*.0012+.0002,z),.205,.29,'+y',rot=ry)
@prop('desk_office',OF,(1.40,1.22,.72),mass=48,mat='wood',cat='office',rooms=RO+['bank'],breaks=(7,'wood'),tint=dict(material='wood_light',palette=['#ffffff','#8a6644','#e8e4da']),notes='workstation with PC; user side -z; screens em_screen',**AN)
def f():
    box(WL,-.70,.70,.715,.74,-.36,.36,.003,grain='x'); [tube('metal_dark',[(s*.64,.012,-.32),(s*.64,.700,-.32),(s*.64,.700,.32),(s*.64,.012,.32)],sec=rrect(.05,.025,.004,1),up=(1,0,0),fil=.0) if False else (sqtube('metal_dark',[(s*.64,.012,-.31),(s*.64,.700,-.31)],.05,.025),sqtube('metal_dark',[(s*.64,.012,.31),(s*.64,.700,.31)],.05,.025),box('metal_dark',s*.64-.0125,s*.64+.0125,.69,.715,-.335,.335,.002),box('metal_dark',s*.64-.0125,s*.64+.0125,0,.025,-.35,.35,.003)) for s in(-1,1)]; box('metal_dark',-.62,.62,.30,.66,.315,.325,.002); box('metal_dark',-.62,.62,.665,.69,-.01,.01,.001)
    with at(.42,0,-.02): box('paint#c9ccca',-.19,.19,.05,.60,-.26,.26,.004); [box('paint#d4d7d5',-.186,.186,y0,y1,-.278,-.26,.003) for y0,y1 in((.055,.32),(.325,.455),(.46,.595))]; [bar(SS,0,0,0,.1) for _ in()]; [box('metal_dark',-.05,.05,y-.006,y+.006,-.2795,-.278,.001) for y in(.29,.43,.57)]; [castor(sx*.15,sz*.2,.02,.05) for sx in(-1,1) for sz in(-1,1)]
    with at(ry=180): monitor_(.10,.74,-.12); keyb(.10,.7405,.16); mouse(.40,.7405,.18); papers(-.42,.7405,.10,4,ry=0); mug_(-.55,.74,-.16,ry=150); pens(-.38,.74,-.20); 
    cbox(-.70,.70,.70,.74,-.36,.36); [cbox(s*.64-.03,s*.64+.03,0,.7,-.35,.35) for s in(-1,1)]; cbox(.22,.62,0,.62,-.30,.25); sup(.74,-.68,.68,-.34,.34)
@prop('cubicle',OF,(1.64,1.36,1.64),mass=130,mat='fabric',cat='office',rooms=RO,breaks=(10,'wood'),notes='L-desk cubicle, opening at -z/-x corner; chains side by side in x',**AN)
def f():
    P='boucle#6f8590' if False else 'linen#7f97a0'
    def panel(x0,x1,z0,z1):
        if x1-x0>z1-z0: box(P,x0+.02,x1-.02,.10,1.32,z0+.006,z1-.006,.004); box('alu',x0,x1,1.32,1.35,z0,z1,.004); box('alu',x0,x1,.04,.10,z0,z1,.003); [box('alu',x-.012,x+.012,0,1.33,z0,z1,.003) for x in(x0+.012,x1-.012)]
        else: box(P,x0+.006,x1-.006,.10,1.32,z0+.02,z1-.02,.004); box('alu',x0,x1,1.32,1.35,z0,z1,.004); box('alu',x0,x1,.04,.10,z0,z1,.003); [box('alu',x0,x1,0,1.33,z-.012,z+.012,.003) for z in(z0+.012,z1-.012)]
    panel(-.82,.82,.77,.815); panel(.775,.82,-.80,.77); panel(-.82,-.775,.0,.77)
    prism(WL,[(-.77,.17),(.17,.17),(.17,-.78),(.77,-.78),(.77,.765),(-.77,.765)][::-1][::-1],.71,.735,'xz',b=.003); [cyl('metal_dark',.022,0,.71,x,z,s=12) for x,z in((-.70,.24),(.24,-.70),(.24,.24))]; box('paint#c9ccca',.38,.75,.02,.62,-.76,-.24,.004); [box('paint#d4d7d5',.362,.38,y0,y1,-.755,-.245,.003) for y0,y1 in((.03,.30),(.305,.46),(.465,.615))]; [box('metal_dark',.3605,.362,y-.005,y+.005,-.55,-.45,.001) for y in(.27,.43,.59)]
    with at(.44,.735,.44,ry=180+45): monitor_(0,0,0); 
    with at(.44,.735,.44,ry=225): keyb(0,.0005,.33); mouse(.31,.0005,.33)
    with at(0,0,.768,ry=180): dq('a_press:calendar',(.45,1.08,.0),.18,.24); [dq(k,(x,y,.0004),w,h,rot=r) for k,x,y,w,h,r in(('a_press:clipform',.12,1.05,.15,.21,2),('a_press:photo_a',-.10,1.12,.10,.13,-4),('a_press:photo_b',-.22,1.05,.10,.13,5),('a_press:flyers',.30,1.12,.12,.16,-2))]
    if L()<2: [binder(-.68+i*.062,.735,.62,i,ry=180) for i in range(5)]; pens(-.25,.735,.60); mug_(.15,.735,.35,'#2f6f7a'); papers(-.40,.7355,.42,5)
    cbox(-.82,.82,0,1.35,.77,.815); cbox(.775,.82,0,1.35,-.8,.8); cbox(-.82,-.775,0,1.35,0,.77); cbox(-.77,.77,.70,.735,.17,.77); cbox(.17,.77,.70,.735,-.78,.17); sup(.735,-.75,.75,.20,.75)
@prop('meeting_table',OF,(2.60,.90,1.10),mass=85,mat='wood',cat='office',rooms=['meeting','office'],breaks=(8,'wood'),**AN)
def f():
    O=[(1.30*np.sign(math.cos(a))*abs(math.cos(a))**.55,.55*np.sign(math.sin(a))*abs(math.sin(a))**.62) for a in np.arange(seg(44,14))*2*PI/seg(44,14)]; prism('wood_walnut',O,.715,.745,'xz',b=.005,crease=30); 
    for s in(-1,1): box('metal_dark',s*.72-.05,s*.72+.05,.03,.715,-.20,.20,.006); box('metal_dark',s*.72-.09,s*.72+.09,0,.03,-.36,.36,.008)
    box('metal_dark',-.67,.67,.60,.68,-.02,.02,.003); box('plastic#17191b',-.14,.14,.745,.752,-.06,.06,.003); [cyl('plastic#0a0a0b',.018,.752,.7525,x,0,s=14,b=0) for x in(-.09,0,.09)]
    if L()<2: # conference phone, papers, glasses
        star=[(.13*math.cos(a)*(1 if k%2 else .55),.13*math.sin(a)*(1 if k%2 else .55)) for k,a in enumerate(np.arange(6)*PI/3)]; prism('plastic#1c1e21',cr(star,3,closed=True),.745,.775,'xz',b=.010,o=(.38,0,.0)); dq('em_screen:temp_f',(.38,.7756,.02),.05,.025,'+y'); [papers(x,.7455,z,3) for x,z in((-.75,.30),(.85,-.30),(.05,.33))]; [goods.STOCK['drinks']['agua'][0](x,.745,z) for x,z in((-.55,.12),(.62,-.14),(-.2,-.28))]
    cbox(-1.25,1.25,.70,.745,-.53,.53); [cbox(s*.72-.09,s*.72+.09,0,.7,-.25,.25) for s in(-1,1)]; sup(.745,-1.15,1.15,-.48,.48)
@prop('filing_cabinet',OF,(.46,1.34,.62),mass=46,mat='metal',cat='office',rooms=RO+['bank','school'],anchored=True,knock=200,breaks=(4,'metal'),notes='nodes drawer_1..4 slide +z')
def f():
    m='paint#8a9296'; box(m,-.23,.23,.02,1.32,-.31,.29,.004); box('metal_dark',-.215,.215,0,.02,-.29,.27,0)
    for i in range(4):
        y0=.035+i*.32; 
        with node(f'drawer_{i+1}',(0,y0,.29),type='slide',axis='z',range=(0,.48)): box(m,-.222,.222,y0,y0+.312,.29,.310,.004); prism('chrome',[(.310,y0+.20),(.326,y0+.196),(.328,y0+.224),(.310,y0+.232)],-.07,.07,'zy',b=.001); box('metal_dark',-.04,.04,y0+.245,y0+.282,.310,.3118,.001); box('paper#f4f0e2',-.036,.036,y0+.248,y0+.279,.3118,.3122,0); text('plastic#222',('S-Z','M-R','G-L','A-F')[i],.014,.0004,0,y0+.257,.3122) if L()==0 else None
    cyl('chrome',.009,.31,.315,.185,1.285,axis='z',s=12); sup(1.32,-.21,.21,-.29,.27); papers(0,1.3205,0,14) if L()<2 else None
@prop('whiteboard',OF,(1.84,1.24,.10),mount='wall',mass=16,mat='plastic',cat='office',rooms=['meeting','office','school'],breaks=(3,'plastic'),hang=1.45,notes='drawing surface a_press:whiteboard')
def f():
    box('paint#f4f5f3',-.89,.89,-.59,.59,.0,.012,0); frame('alu',-.92,.92,-.62,.62,0,.022,.032,.004); dq('a_press:whiteboard',(0,0,.0122),1.776,1.176); box('alu',-.40,.40,-.625,-.612,.02,.085,.002); box('alu',-.40,.40,-.612,-.595,.079,.085,.001); [cyl('plastic_gloss'+c,.008,-.30+i*.15,-.18+i*.15,-.604,.045+.006*(i%2),axis='x',s=10) for i,c in enumerate(('#1a1a1c','#1f4fa8','#c0201a'))]; box('velvet#3a4a8a',.18,.30,-.612,-.585,.03,.075,.004); [box('plastic#22262a',sx*.905-.014,sx*.905+.014,sy*.605-.014,sy*.605+.014,.001,.026,.005) for sx in(-1,1) for sy in(-1,1)]
@prop('chalkboard',OF,(2.44,1.28,.12),mount='wall',mass=30,mat='wood',cat='school',rooms=['classroom'],breaks=(4,'wood'),hang=1.45)
def f():
    box('paint#23402f',-1.18,1.18,-.60,.60,0,.014,0); frame('wood_oak',-1.22,1.22,-.64,.64,0,.030,.042,.004); dq('a_press:blackboard',(0,0,.0142),2.35,1.19); box('wood_oak',-1.20,1.20,-.64,-.62,.02,.10,.003); [cyl('plastic#f4f4f0' if i%3 else 'plastic#f0c84a',.0055,-.60+i*.16,-.53+i*.16-(i%2)*.02,-.6145,.06+.01*(i%2),axis='x',s=8) for i in range(6)]; box('wood_oak',.50,.64,-.620,-.600,.04,.085,.004); box('velvet#3a3a3a',.50,.64,-.600,-.580,.04,.085,.004)
@prop('printer',OF,(.62,1.12,.66),mass=62,mat='electronic',cat='office',rooms=RO+['bank','copy'],knock=300,breaks=(5,'plastic'),notes='floor multifunction copier; screen em_screen:laptop')
def f():
    W_='plastic#dfe1df'; G_='plastic#4a5055'; [castor(sx*.23,sz*.22,.028,.05) for sx in(-1,1) for sz in(-1,1)]; box(G_,-.28,.28,.05,.10,-.29,.29,.006)
    for i in range(3): y0=.10+i*.145; box(W_,-.28,.28,y0,y0+.139,-.29,.292,.006); box(G_,-.09,.09,y0+.095,y0+.118,.292,.294,.004); text('plastic#555',str(3-i),.018,.0006,-.235,y0+.06,.292) if L()==0 else None
    box(W_,-.28,.28,.54,.74,-.29,.29,.008); box('plastic#1c1f22',-.22,.16,.745,.85,-.20,.20,0); box(W_,-.28,-.22,.74,.86,-.29,.29,.004); box(W_,.16,.28,.74,.86,-.29,.29,.004); box(W_,-.22,.16,.74,.86,-.29,-.20,0); [box('paper#f8f8f4',-.17,.13,.745+i*.003,.7475+i*.003,-.10+i*.012,.22+i*.012,0) for i in range(3)] if L()<2 else None
    box(W_,-.28,.28,.86,.93,-.29,.29,.008); box(G_,-.275,.275,.935,.985,-.285,.27,.010); loft(W_,[[(x-.02,.985,-.02-z) for x,z in rrect(.44,.34,.02,3)],[(x-.02,1.06,-.02-z) for x,z in rrect(.42,.31,.02,3)]],True,True,crease=30); 
    with at(.12,.905,.29,rx=32): box(G_,-.155,.155,-.055,.060,.0,.024,.006); dq('em_screen:laptop',(-.02,.004,.0242),.15,.085); [cyl('em_led_green' if i==0 else 'plastic#e8e8e4',.009,.024,.027,.10+(i%2)*.028,.03-(i//2)*.03,axis='z',s=12,b=0) for i in range(4)]
    dq('a_panel:vent',(.2805,.35,-.05),.24,.12,'+x'); dq('a_panel:serial2',(-.2805,.25,.05),.14,.08,'-x'); cbox(-.28,.28,0,1.0,-.29,.29)
@prop('water_cooler',OF,(.33,1.36,.36),mass=32,mat='plastic',cat='office',rooms=RO+['gym','waiting'],knock=60,breaks=(5,'plastic'))
def f():
    W_='plastic_gloss#eef0ef'; box(W_,-.155,.155,.02,.60,-.16,.15,.010); box(W_,-.155,.155,.60,.94,-.16,-.02,.006); box(W_,-.155,.155,.90,.97,-.16,.15,.010); [box(W_,s*.155-(.02 if s>0 else 0),s*.155+(0 if s>0 else .02),.58,.92,-.16,.13,.006) for s in(-1,1)]; box('plastic#3a4046',-.13,.13,.60,.615,-.02,.13,.004); dq('a_panel:vent',(0,.608+.0075,.055),.22,.11,'+y'); [ (box('plastic_gloss'+c,x-.02,x+.02,.80,.855,-.02,.055,.006),cyl('plastic#e8e8e4',.008,.775,.805,x,.035,s=8)) for x,c in((-.06,'#1f5fc0'),(.06,'#c0201a'))]; cyl('em_led_green',.003,-.02,-.0185,0,.87,axis='z',s=6,b=0); [foot('rubber',sx*.12,sz*.12,.016,.02) for sx in(-1,1) for sz in(-1,1)]; lathe(W_,[(.075,.965),(.090,.97),(.088,.99),(.06,.995)],24,0,0,-.005)
    lathe('glass_bottle#9ad0f0',[(.028,.98),(.030,1.02),(.07,1.055),(.128,1.085),(.134,1.11),(.128,1.14),(.134,1.17),(.134,1.20),(.128,1.225),(.134,1.25),(.134,1.32),(.120,1.345),(0,1.35)],26,0,0,-.005); lathe('water#a8d8f0',[(.066,1.056),(.124,1.088),(.129,1.11),(.124,1.14),(.129,1.17),(.129,1.215),(0,1.216)],22,0,0,-.005,g=False); goods.STOCK and dq('a_drinks:w_agua',(0,1.27,.130),.14,.055,sub=(.2,0,.8,1)) if L()<2 else None
    if L()<2: cyl('plastic#f0f0ee',.032,.62,.80,.185-.001,.02,s=16) if False else None; [lathe('paper#f8f8f4',[(.022,0),(.034,.08)],14,.0,.616+i*.004,.055,g=False) for i in range(2)]
    cbox(-.155,.155,0,.97,-.16,.15); ccyl(.134,.97,1.35,0,-.005)
@prop('reception_desk',OF,(2.44,1.14,.92),mass=160,mat='wood',cat='office',rooms=['lobby','reception','hotel','clinic'],breaks=(12,'wood'),notes='visitor side +z; clerk side -z; logo area textPanel',textPanel=dict(pos=[0,.56,.447],size=[1.4,.26],normal=[0,0,1]),**AN)
def f():
    W_='wood_walnut'; [box(W_,-1.2+i*.04+.002,-1.2+i*.04+.036,.08,1.04,.405,.425,.002,grain='y') for i in range(60)] if L()==0 else box(W_,-1.2,1.2,.08,1.04,.405,.425,0,grain='y'); box('metal_dark',-1.2,1.2,.08,1.04,.38,.405,0); box('plastic#141618',-1.17,1.17,0,.08,-.40,.38,0); box('marble',-1.22,1.22,1.04,1.08,.14,.46,.004); [box('marble',s*1.21-.02,s*1.21+.02,0,1.08,-.42,.46,.004) for s in(-1,1)]; box('wood_light',-1.19,1.19,.70,.73,-.44,.30,.003,grain='x'); box('wood_light',-1.19,1.19,.73,1.04,.29,.31,0); 
    dq('em_warm',(0,1.038,.436),2.3,.012,'-y'); light((0,1.0,.46),(1,.84,.62),300,(0,-1,.2),'point',mat='em_warm')
    for x in(-.9,.9): box('paint#c9ccca',x-.20,x+.20,.05,.68,-.38,.10,.003); [box('paint#d4d7d5',x-.197,x+.197,a,b,-.396,-.38,.002) for a,b in((.055,.36),(.365,.52),(.525,.675))]
    with at(ry=180): monitor_(.38,.73,-.10,key='em_screen:sheet'); keyb(.38,.7305,.20); mouse(.68,.7305,.22); papers(-.25,.7305,.18,5); mug_(.92,.73,-.05,'#e8e2d4'); pens(-.62,.73,-.05); phone_desk(-.55,.73,.18)
    if L()<2: lathe('chrome',[(0,0),(.042,0),(.043,.006),(.040,.012)],20,.55,1.08,.30); lathe('brass',[(.040,.012),(.038,.026),(.022,.040),(.006,.044),(.006,.05),(0,.052)],22,.55,1.08,.30)
    cbox(-1.22,1.22,0,1.08,.14,.46); cbox(-1.22,1.22,0,.73,-.44,.14); sup(1.08,-1.18,1.18,.16,.44); sup(.73,-1.15,1.15,-.42,.25)
def phone_desk(x,y,z,ry=0):
    if L()>1: return
    with at(x,y,z,ry=ry): prism(BK,[(-.10,0),(.10,0),(.10,.018),(-.10,.062)],-.10,.10,'zy',b=.004); [sdf(BK,S.u(S.cap((-.066,.082,-.075),(-.066,.068,.075),.010),S.ell((-.066,.066,-.080),(.022,.024,.026)),S.ell((-.066,.048,.078),(.022,.024,.026)),k=.016),(-.10,.02,-.12),(-.03,.11,.12),.006,300,key='hs')]; 
    with at(x+.025,y+.043,z+.02,ry=ry,rx=12.4): dq('a_panel:keypad',(0,0,.025),.09,.095,'+y'); dq('em_screen:temp',(0,.0,-.065),.09,.035,'+y')
@prop('waiting_chairs',OF,(1.70,.80,.62),mass=38,mat='metal',cat='office',rooms=['waiting','clinic','bank','office'],knock=120,breaks=(4,'metal'),seats=[dict(pos=[round(x,2),.43,.02],yaw=0) for x in(-.56,0,.56)],lods=4)
def f():
    m='chrome'; box('metal_dark',-.80,.80,.30,.345,-.06,-.015,.003); [ (tube(m,[(s*.62,.32,-.04),(s*.62,.04,.24)],sec=rrect(.045,.022,.006,2),up=(1,0,0)),tube(m,[(s*.62,.32,-.04),(s*.62,.04,-.28)],sec=rrect(.045,.022,.006,2),up=(1,0,0)),cyl('rubber',.018,0,.035,s*.62,.245,s=12),cyl('rubber',.018,0,.035,s*.62,-.285,s=12)) for s in(-1,1)]
    P=[(.255,.405),(.235,.422),(.10,.412),(-.10,.395),(-.18,.42),(-.225,.52),(-.265,.68),(-.285,.79)]; C=cr(P,3)
    for x in(-.56,0,.56):
        def fn(u,v): i=v*(len(C)-1); return x+(u-.5)*.50,np.interp(i,range(len(C)),[p[1] for p in C])+.010*(2*np.abs(u-.5))**3,np.interp(i,range(len(C)),[p[0] for p in C])
        surf('steel_perf#c9ced2',fn,4,14,mn=2); [tube(m,[(x+s*.252,p[1]+.008,p[0]) for p in C],.009,8,g=False) for s in(-1,1)]; [box('metal_dark',x+s*.15-.012,x+s*.15+.012,.335,.405,-.08,.05,.002) for s in(-1,1)]
    for x in(-.84,-.28,.28,.84): tube(m,[(x*.985,.33,-.05),(x*.985,.33,.0),(x*.985,.60,.02),(x*.985,.625,.19)],.011,8,fil=.03) if abs(x)>.5 or True else None; box(BK,x*.985-.022,x*.985+.022,.618,.64,-.06,.21,.008,bs=2)
    cbox(-.84,.84,.28,.44,-.24,.26); cbox(-.84,.84,.44,.80,-.29,-.20)
@prop('server_rack',OF,(.62,2.02,.96),mass=280,mat='electronic',cat='office',rooms=['server','security'],breaks=(9,'metal'),notes='mission prop: node door (hinge), node drive_tray slides out; blinking em_led_*',**AN)
def f():
    m='metal_dark'; [box(m,sx*.30-.02,sx*.30+.02,.04,2.0,sz*.46-.02,sz*.46+.02,.003) for sx in(-1,1) for sz in(-1,1)]; box(m,-.31,.31,1.98,2.02,-.48,.46,.003); box(m,-.31,.31,.04,.08,-.48,.46,.003); [box(m,s*.306-.002,s*.306+.002,.08,1.98,-.46,.44,0) for s in(-1,1)]; [castor(sx*.25,sz*.38,.02,.04) for sx in(-1,1) for sz in(-1,1)]; [box('alu',s*.238-.010,s*.238+.010,.09,1.97,.375,.395,.001) for s in(-1,1)]; g=np.random.default_rng(3); y=.10; i=0
    if L()<3:
        while y<1.86:
            u=(2,1,2,2,1,4,2,1,1,2,2,1,2,3,2,1,2,2,1)[i%19]; h=u*.0445; c=('plastic#22262a','plastic#2d3338','paint#3a4046')[i%3]; i+=1
            if i==7:
                with node('drive_tray',(0,y,.39),type='slide',axis='z',range=(0,.30)): box('plastic#30363c',-.225,.225,y+.001,y+h-.002,-.30,.395,.002); [box('plastic#15181a',-.215+k*.054,-.166+k*.054,y+.008,y+h-.010,.395,.402,.002) for k in range(8)]; box('em_led_amber',-.205,-.197,y+.012,y+.018,.402,.4028,0)
            else:
                box(c,-.225,.225,y+.001,y+h-.002,-.30 if L()<2 else .30,.392,.002)
                if u>=2: [box('plastic#121416',-.215+k*(.43/(12 if u<4 else 16)),-.215+(k+.86)*(.43/(12 if u<4 else 16)),y+.008,y+h-.010,.392,.3965,.001) for k in range(12 if u<4 else 16)] if L()==0 else dq('a_panel:ventblack',(0,y+h/2,.3925),.42,h*.7)
                else: dq('a_panel:ventblack',(-.02,y+h/2,.3925),.30,h*.6); 
                if L()<2: [box('em_led_'+('green' if g.random()<.75 else('amber' if g.random()<.6 else 'blue')),x-.0025,x+.0025,y+h/2-.0025,y+h/2+.0025,.392 if u<2 else .3965,.3975,0) for x in ([.15+k*.012 for k in range(5)] if u<2 else [-.205+k*.0358*(1 if u<4 else .75) for k in range(0,12,1 if L()==0 else 3)])]
            if i%5==2 and L()==0: [tube('plastic'+k_,cr([(-.18+j*.055,y+h/2,.393),(-.18+j*.055,y+h/2-.03,.43),(-.10+j*.05,y-.05,.425),(-.21,y-.12-j*.01,.41)],3),.0028,4,g=False) for j,k_ in enumerate(('#1f6fd0','#e0b020','#1f6fd0','#c0201a','#1f6fd0','#4aa050'))]
            y+=h+(.004 if i%6 else .05)
    with node('door',(-.30,.06,.46),type='hinge',axis='y',range=(0,-120)): frame(m,-.305,.305,.06,1.99,.462,.482,.045,.002); dq('steel_perf*0.35',(0,1.025,.470),.53,1.85); dq('steel_perf*0.35',(0,1.025,.469),.53,1.85,'-z'); box('chrome',.262,.282,.95,1.12,.482,.500,.004); cyl('em_led_green',.004,.500,.502,.272,1.09,axis='z',s=8,b=0)
    cbox(-.31,.31,0,2.02,-.48,.48)
@prop('teller_counter','bank',(1.60,2.10,.78),mass=190,mat='wood',cat='office',rooms=['bank','casino'],breaks=(16,'glass'),notes='customer side +z; armoured glass with cash tray; chains in x; number display em_screen:turno',**AN)
def f():
    box('wood_walnut',-.80,.80,.10,1.02,.18,.20,.002,grain='x'); [box('metal_dark',-.8,.8,y,y+.006,.200,.203,0) for y in(.40,.70)] if L()<3 else None; box('plastic#17191b',-.78,.78,0,.10,-.30,.17,0); [box('wood_walnut',s*.80-(.03 if s>0 else 0),s*.80+(0 if s>0 else .03),.10,1.02,-.36,.18,.002,grain='y') for s in(-1,1)]; prism('granite',[(-.80,-.12),(.80,-.12),(.80,.36),(-.80,.36)],1.02,1.06,'xz',b=.004); box('wood_light',-.77,.77,.74,.77,-.40,.17,.003)
    [box('alu',s*.78-.02,s*.78+.02,1.06,2.02,-.02,.02,.002) for s in(-1,1)]; box('alu',-.80,.80,2.0,2.08,-.03,.03,.003); pane(-.76,.76,1.12,2.0,0,t=.018); box('alu',-.76,.76,1.10,1.12,-.012,.012,.001); [box('alu',s*.24-.012,s*.24+.012,1.06,1.12,-.015,.015,.001) for s in(-1,1)]; box('steel_brushed',-.20,.20,1.045,1.0615,-.14,.16,.003) if False else basin_tray(); [cyl('metal_dark',.004,-.012,.012,.07*math.cos(a),1.42+.07*math.sin(a),axis='z',s=6,b=0) for a in np.arange(8)*PI/4] if L()==0 else None; lathe('metal_dark',[(.085,.010),(.088,.012),(.085,.014),(.082,.012),(.085,.010)],24,0,1.42,0,axis='z',g=False) if L()<2 else None
    box('plastic#0c0d0e',-.20,.20,2.08,2.10,-.02,.02,0) if False else None; box(BK,.38,.72,1.83,1.97,.012,.045,.004); dq('em_screen:turno',(.55,1.90,.0455),.30,.11); text('plastic#ffffff','CAJA 3',.045,.002,-.56,1.845,.022) if L()<2 else None
    with at(-.42,.77,-.18,ry=180): monitor_(0,0,0); keyb(0,.0005,.17)
    if L()<2: papers(.35,.7705,-.15,6); [box('a_none' if False else 'paper#9ab88a',.55+i*.0,.70,.7705+i*.0145,.784+i*.0145,-.22,-.15,.001) for i in range(4)]; dq('a_stick:billedge',(.625,.80,-.2205),.15,.055,'-z')
    cbox(-.80,.80,0,1.06,-.38,.36); cbox(-.80,.80,1.06,2.08,-.03,.03); sup(1.06,-.76,.76,.05,.34)
def basin_tray():
    T=lambda k,y: [(x*k,y,-z*k) for x,z in rrect(.36,.26,.03,3)][::-1]; loft('steel_brushed',[T(1.,1.0625),T(.96,1.0615),T(.80,1.0605)],False,True,crease=50)
@prop('atm','bank',(.62,1.62,.62),mass=320,mat='metal',cat='office',rooms=['bank','shop','mall'],breaks=(8,'metal'),notes='indoor ATM; screen em_screen:atm; accent light ring em_blue',**AN)
def f():
    B='paint#e6e8e8'; N='paint#123a5e'; box(N,-.30,.30,0,.10,-.28,.22,.004); box(B,-.31,.31,.10,.74,-.30,.24,.010); box(N,-.27,.27,.16,.68,.24,.246,.006); cyl('chrome',.012,.246,.254,.20,.42,axis='z',s=14); prism(B,[(-.30,.74),(.31,.74),(.31,.80),(.16,.90),(.08,1.30),(.08,1.58),(-.30,1.58)],-.31,.31,'zy',b=.008)
    with at(0,.850,.235,rx=33.7): box('steel_brushed',-.17,.17,-.004,.004,-.070,.070,.002) if False else None
    n=math.degrees(math.atan2(.10,.15)); 
    with at(0,.852,.232,rx=n): box('metal_dark',-.15,.15,0,.004,-.072,.072,.002); dq('a_panel:keypad',(-.02,.004,0),.15,.125,'+y'); box('plastic#22262a',.09,.14,.004,.012,-.06,.06,.003); cyl('em_led_green',.005,.012,.0135,.115,-.03,s=8,b=0)
    a=math.degrees(math.atan2(.08,.40))
    with at(0,1.09,.121,rx=-a): box('plastic_gloss#0b0d0f',-.215,.215,-.150,.185,0,.012,.004); dq('em_screen:atm',(0,.017,.012),.375,.285); [box('steel_brushed',s*.235-.012,s*.235+.012,-.09+i*.062,-.068+i*.062,0,.008,.002) for s in(-1,1) for i in range(4)] if L()<2 else None
    box('steel_brushed',-.17,.17,.752,.795,.309,.318,.003); box('plastic#050606',-.14,.14,.765,.782,.3178,.3186,0); box('plastic#22262a',.19,.28,1.36,1.42,.076,.092,.004); box('em_led_green',.20,.27,1.384,1.392,.0918,.0928,0); box('plastic#22262a',.19,.28,1.45,1.50,.076,.088,.004); box('paper#fff',.21,.26,1.472,1.476,.088,.100,0)
    box(N,-.31,.31,1.44,1.62,.075,.115,.008) if False else (box(N,-.30,.17,1.42,1.55,.080,.086,.004),text('plastic#ffffff','CAJA NEBLINA',.040,.003,-.065,1.462,.086)); dq('em_blue',(0,1.5785,.072),.56,.010,'+z') if False else box('em_blue',-.31,.31,1.58,1.592,-.30,.088,.002); box(B,-.31,.31,1.592,1.62,-.30,.088,.006); light((0,1.5,.3),(.4,.65,1),120,(0,-.4,1),'point',mat='em_blue'); cbox(-.31,.31,0,1.62,-.30,.18)
@prop('queue_barrier','bank',(1.52,1.0,.34),mass=11,mat='metal',cat='office',rooms=['bank','airport','cinema','casino'],knock=16,notes='post with 1.35 m retractable belt towards +x (nodes: belt); chain along x')
def f():
    m='chrome'; X=-.60; lathe('metal_dark',[(0,0),(.160,0),(.162,.004),(.155,.018),(.040,.034),(.032,.045)],30,X,0,0); cyl(m,.031,.035,.93,X,0,s=22); lathe(BK,[(.036,.86),(.040,.865),(.040,.985),(.034,.995),(0,.996)],22,X,0,0)
    with node('belt',(X+.04,.92,0),type='slide',axis='x',range=(-1.35,0)): surf('nylon#a81c22',lambda u,v:(X+.04+1.42*u,.92+(v-.5)*.048-.010*np.sin(u*PI),.0+0*u),8,1,two=True,mn=2); box(BK,X+1.455,X+1.475,.888,.952,-.010,.010,.003)
    ccyl(.16,0,.03,X,0); ccyl(.036,.03,.99,X,0)
@prop('safe_vault','bank',(1.30,1.90,.98),mass=1900,mat='metal',cat='office',rooms=['bank_vault','casino'],breaks=(6,'metal'),notes='walk-up vault safe: node door hinged at -x, node wheel spins z; stacks of cash and gold inside',**AN)
def f():
    P='paint#59636a'; box(P,-.65,-.52,0,1.90,-.45,.30,.008); box(P,.52,.65,0,1.90,-.45,.30,.008); box(P,-.52,.52,1.74,1.90,-.45,.30,.006); box(P,-.52,.52,0,.14,-.45,.30,.006); box('metal_dark',-.52,.52,.14,1.74,-.45,-.40,0); frame(SS,-.54,.54,.12,1.76,.298,.312,.04,.003); [box('steel_brushed*0.7',-.52,.52,y-.012,y,-.40,.20,.001) for y in(.55,.95,1.35)]
    if L()<2: 
        for r,y in enumerate((.142,.552,.952)):
            for i in range(7 if r else 5):
                x=-.42+i*.14*(1 if r else 1.35); n=(3,5,2,4,3,5,2)[(i+r)%7]
                if r==2: [prism('brass',[(-.036,0),(.036,0),(.028,.032),(-.028,.032)],-.09,.09,'xy',b=.002,o=(x,y+q*.033,0)) for q in range(n-1)]
                else: [cash(x,y+q*.018,.04) for q in range(n)]
    with node('door',(-.54,.14,.312),type='hinge',axis='y',range=(0,-115)):
        box(P,-.56,.56,.10,1.78,.312,.44,.010,bs=2); box(SS,-.50,.50,.16,1.72,.26,.312,.004); [cyl('chrome',.022,.50,.545,y,.285,axis='x',s=14) for y in(.40,.68,.95,1.22,1.50)]; lathe(SS,[(.13,.44),(.13,.452),(.10,.462),(.04,.466),(.036,.50),(0,.50)],30,.10,.98,0,axis='z'); [cyl('chrome',.030,y-.10,y+.10,-.575,.375,s=16) for y in(.45,1.45)]
        with node('wheel',(.10,.98,.50),'door',type='spin',axis='z',rpm=0):
            lathe('chrome',[(.030,.49),(.032,.53),(.020,.54),(0,.541)],18,.10,.98,0,axis='z'); t=np.linspace(0,2*PI,28,endpoint=False); tube('chrome',np.c_[.10+.17*np.cos(t),.98+.17*np.sin(t),np.full(28,.525)],.012,8,closed=True,g=False); [tube('chrome',[(.10,.98,.52),(.10+.20*math.cos(a),.98+.20*math.sin(a),.525)],.010,8) for a in np.arange(5)*2*PI/5]; [sphere('plastic#17191b',.018,.10+.21*math.cos(a),.98+.21*math.sin(a),.525,10) for a in np.arange(5)*2*PI/5]
        lathe('chrome',[(.052,.44),(.054,.448),(.050,.470),(.030,.476),(0,.476)],26,-.26,1.12,0,axis='z'); dq('a_panel:gauge_bar',(-.26,1.12,.4765),.075,.075) if False else [box('plastic#111',-.26+.044*math.cos(a)-.0008,-.26+.044*math.cos(a)+.0008,1.12+.044*math.sin(a)-.0008,1.12+.044*math.sin(a)+.0008,.4755,.4768,0) for a in np.arange(20)*PI/10] if L()==0 else None; tube('chrome',[(-.26,.86,.44),(-.26,.86,.49),(-.26,.80,.50),(-.26,.70,.50)],.012,8,fil=.02); box(BK,.32,.46,1.05,1.24,.44,.462,.006); dq('a_panel:keypad',(.39,1.12,.4622),.095,.10); dq('em_screen:temp',(.39,1.205,.4622),.095,.030); text('brass','FARALLON',.045,.003,0,1.56,.44,font='Playfair Display') if L()<2 else None
    cbox(-.65,.65,0,1.9,-.45,.30); cbox(-.56,.56,.10,1.78,.30,.45)
def cash(x,y,z,ry=0):
    """band-wrapped bundle .15 x .016 x .07, long side in x"""
    with at(x,y,z,ry=ry): 
        W,D,H=.0665,.150,.0165; box('paper#c9d6b8',-W/2,W/2,0,H,-D/2,D/2,0); dq('a_stick:bill100',(0,H+.0002,0),D,W,'+y',rot=90,off=.0001); [dq('a_stick:billedge',(s*W/2,H/2,0),D,H,'+x' if s>0 else '-x',off=.0002) for s in(-1,1)]; box('paper#e8a83a',-W/2-.0006,W/2+.0006,-.0002,H+.0008,-.014,.014,0) if L()<2 else None
@prop('locker_row',OF,(1.20,1.86,.50),mass=62,mat='metal',cat='gym',rooms=['gym','school','staff'],knock=400,breaks=(6,'metal'),notes='4 columns x 2; nodes door_0..door_7 (hinge y)',lods=4,anchored=True,tint=dict(material='paint',palette=['#3f7a86','#8a9296','#c4622a','#4a5e8a']))
def f():
    m='paint#3f7a86'; box('metal_dark',-.60,.60,0,.10,-.23,.22,0); box('paint#8a9296',-.60,.60,1.83,1.85,-.25,.235,.002); [box('paint#8a9296',-.60+i*.30-(.0 if i==0 else .008 if i<4 else .016),-.60+i*.30+(.016 if i==0 else .008 if i<4 else 0),.10,1.83,-.25,.22,0) for i in range(5)]; box('paint#8a9296',-.6,.6,.10,1.83,-.25,-.245,0); [box('paint#8a9296',-.59,.59,y-.012,y+.012,-.24,.22,0) for y in(.112,.965,1.818)]
    for i in range(8):
        c,r=i%4,i//4; x0=-.60+c*.30+.004; y0=.106+r*.862
        with node(f'door_{i}',(x0,y0,.22),type='hinge',axis='y',range=(0,-110)):
            box(m,x0,x0+.292,y0,y0+.854,.22,.238,.003); [box('metal_dark',x0+.08,x0+.212,y0+.70+k*.022,y0+.708+k*.022,.238,.2385,0) for k in range(5)] if L()<2 else None; box('chrome',x0+.245,x0+.268,y0+.36,y0+.46,.238,.246,.003); box('plastic#eceade',x0+.11,x0+.18,y0+.62,y0+.65,.238,.2395,.001); text('plastic#222',f'{i+1:02d}',.018,.0005,x0+.145,y0+.626,.2395) if L()==0 else None
            if i in(1,6) and L()<2: tube('brass',[(x0+.250,y0+.36,.247),(x0+.250,y0+.33,.250),(x0+.262,y0+.33,.250),(x0+.262,y0+.36,.247)],.0025,6) if False else (box('brass',x0+.242,x0+.272,y0+.322,y0+.352,.244,.256,.003),tube('chrome',[(x0+.248,y0+.352,.250),(x0+.248,y0+.372,.250),(x0+.266,y0+.372,.250),(x0+.266,y0+.352,.250)],.0025,6,fil=.006))
    cbox(-.6,.6,0,1.85,-.25,.24); sup(1.85,-.58,.58,-.22,.20)
