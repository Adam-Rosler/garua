from kit import *
from parts import *
from wear import *
from props_10_home import teddy, star5, SS, BK, HM, LV, BR
import goods
LQ='lacquer'
def guitar(node_=True):
    """acoustic guitar, body bottom at y=0, front +z, centred on x"""
    H=[(0,0),(.075,.004),(.140,.032),(.178,.085),(.188,.145),(.172,.205),(.140,.250),(.123,.285),(.122,.315),(.134,.352),(.140,.392),(.130,.435),(.098,.470),(.055,.483),(0,.485)]; O=cr(H,2 if L()==0 else 1)
    if L()>1: O=H[::2]
    out=[tuple(p) for p in O]+[(-p[0],p[1]) for p in O[::-1][1:-1]]
    prism('wood_walnut*0.75',out,-.048,.048,b=.0015,sides=True,front=None,ends='-'if False else 'both',capmat=None); prism('wood_light#e8b878',out,.0478,.0515,b=.0015,holes=[circ(.048,22,0,.315)]); prism('metal_dark*0.2',circ(.052,16,0,.315),.0470,.0482,b=0) if L()<2 else None
    if L()<2: prism('wood_oak*0.35',circ(.060,24,0,.315),.0515,.0520,b=0,holes=[circ(.051,24,0,.315)][::1]); prism('plastic#2a120c',[(.052,.30),(.06,.255),(.085,.20),(.110,.215),(.100,.262),(.080,.30),(.066,.325)],.0515,.0525,b=0)
    box('wood_walnut*0.45',-.062,.062,.135,.158,.0515,.060,.003); box('plastic_gloss#f0ead8',-.038,.038,.147,.150,.060,.0635,.001)
    prism('wood_walnut*0.9',[(-.028,.400),(.028,.400),(.0225,.845),(-.0225,.845)],.030,.0535,b=.004); prism('wood_walnut*0.35',[(-.027,.375),(.027,.375),(.0215,.843),(-.0215,.843)],.0535,.0595,b=.001)
    if L()==0: [box('brass',-.0265+.0052*i/19,.0265-.0052*i/19,y-.0007,y+.0007,.0595,.0606,0) for i,y in enumerate(.843-.694*(1-2**(-np.arange(1,20)/12)))]; [cyl('plastic#eee',.003,.0596,.0600,0,.843-.694*(1-2**(-n/12))+.012,axis='z',s=8,b=0) for n in(3,5,7,9,12)]
    with at(0,.845,.045,rx=-14): prism('wood_walnut*0.8',[(-.022,0),(.022,0),(.036,.035),(.034,.165),(-.034,.165),(-.036,.035)],-.008,.008,b=.002); box('plastic_gloss#f0ead8',-.0215,.0215,-.004,.002,.006,.015,.0005); [ (cyl('chrome',.0032,.008,.020,sx*.022,.05+i*.045,axis='z',s=8),cyl('chrome',.0028,sx*.036 if sx>0 else -.052,.052 if sx>0 else -.036,.05+i*.045,0,axis='x',s=6),box('plastic_gloss#f0ead8',sx*.055-.004,sx*.055+.004,.05+i*.045-.007,.05+i*.045+.007,-.003,.003,.001)) for sx in(-1,1) for i in range(3)] if L()<2 else None
    if L()<2: [tube('steel_smooth',[((i-2.5)*.0104,.150,.0632),((i-2.5)*.0072,.845,.0625)],.0006 if L()==0 else .0009,3,g=False) for i in range(6)]
@prop('guitar',HM,(.40,1.08,.40),mass=2.6,mat='wood',cat='home',rooms=LV+BR,knock=3,breaks=(5,'wood'),notes='on a floor stand; node guitar can be detached')
def f():
    m='metal_dark'; [tube(m,[(0,.42,-.09),(s*.13,.01,.16)],.008,8) for s in(-1,1)]; tube(m,[(0,.42,-.09),(0,.01,-.24)],.008,8); [tube(m,[(s*.10,.105,.10),(s*.11,.10,.045),(s*.11,.10,.17),(s*.11,.135,.18)],.007,8,fil=.012) for s in(-1,1)]; [cyl('rubber',.010,.0,.016,s*.13,.165,s=8) for s in(-1,1)]; cyl('rubber',.010,0,.016,0,-.24,s=8); tube(m,[(0,.42,-.09),(0,.70,-.105)],.008,8); tube(m,[(-.045,.70,-.055),(-.045,.70,-.105),(.045,.70,-.105),(.045,.70,-.055)],.007,8,fil=.02)
    with node('guitar',(0,.115,.10)):
        with at(0,.115,.10,rx=-9): guitar()
    cbox(-.19,.19,.1,.6,-.05,.16); cbox(-.04,.04,.6,1.08,-.12,.0)
@prop('toy_box',HM,(.70,.62,.44),mass=9,mat='wood',cat='home',rooms=['kids','bedroom'],knock=20,breaks=(6,'wood'),lods=4,notes='node lid; open box full of toys')
def f():
    W_='wood_paint#e9c04a'; t=.016; box(W_,-.32,.32,.03,.36,.19-t,.19,.004); box('wood_paint#3f86a8',-.32,.32,.03,.36,-.19,-.19+t,.004); [box('wood_paint#d9604a',s*.32-(t if s>0 else 0),s*.32+(0 if s>0 else t),.03,.36,-.19+t,.19-t,.003) for s in(-1,1)]; box('plywood',-.31,.31,.03,.045,-.18,.18,0); [cyl('wood_paint#f0ece0',.018,0,.03,sx*.27,sz*.14,s=12) for sx in(-1,1) for sz in(-1,1)]
    text('wood_paint#f7f3e6','JUGUETES',.055,.005,0,.175,.19,font='Fredoka') if L()<2 else None
    with node('lid',(0,.362,-.185),type='hinge',axis='x',range=(0,103)):
        with at(0,.362,-.185,rx=-103): box('wood_paint#3f86a8',-.33,.33,0,.016,0,.385,.005)
    with at(-.17,.32,.02,rx=-10): teddy(0,0,0,.95,ry=20)
    m='plastic_gloss'; sphere(m+'#d9332a',.085,.06,.34,-.07,20); 
    if L()<2: lathe(m+'#f4f2ea',[(.0855,-.012),(.0855,.012)],22,.06,.34,-.07,g=False)
    for i,(x,z,r,a,c,ch) in enumerate(((.03,.085,.0,20,'#4a90b8','A'),(.115,.10,.0,-25,'#8ab84a','B'),(.075,.09,.062,50,'#e08a3a','C'))):
        with at(x,.27+r,z,ry=a): box('wood_paint'+c,-.029,.029,0,.058,-.029,.029,.004); text('wood_paint#f7f3e6',ch,.034,.002,0,.012,.029,font='Fredoka') if L()==0 else None
    with at(.22,.30,.03,ry=65,rx=-35,rz=8): toycar()
    [cyl(m+c,.028,.0,.03,.20+dx,-.09+dz,s=14,b=.004) for c,dx,dz in()]
    lathe(m+'#8a4ab0',[(.045,0),(.04,.02),(.02,.026)],16,.23,.33,-.10); [tube(m+c,[(.23+.03*math.cos(a),.34,-.10+.03*math.sin(a)),(.23+.055*math.cos(a),.42,-.10+.05*math.sin(a))],.008,6) for a,c in((0,'#e9c04a'),(2,'#4ab08a'),(4,'#e0604a'))]; cbox(-.33,.33,0,.38,-.2,.2)
def toycar():
    m='plastic_gloss#1f6fb0'; prism(m,[(-.085,.018),(.085,.018),(.088,.04),(.045,.047),(.028,.075),(-.040,.075),(-.060,.047),(-.088,.044)],-.036,.036,'xy',b=.006); prism('plastic_gloss#0c1014',[(-.050,.050),(.034,.050),(.022,.071),(-.036,.071)],-.0368,.0368,'xy',b=.001); [cyl('rubber',.019,sz*.036-.008,sz*.036+.008,sx*.052,.019,axis='z',s=14) for sx in(-1,1) for sz in(-1,1)]; [cyl('plastic#ddd',.009,sz*.0445-.001,sz*.0445+.001,sx*.052,.019,axis='z',s=10,b=0) for sx in(-1,1) for sz in(-1,1)] if L()==0 else None
@prop('washing_machine',HM,(.60,.86,.62),mass=64,mat='metal',cat='home',rooms=['laundry','kitchen','bath'],anchored=True,breaks=(5,'metal'),notes='node door; screen em_screen:time; laundry inside')
def f():
    W_='paint#eceeed'; prism(W_,[(-.30,.02),(.30,.02),(.30,.70),(-.30,.70)],.262,.290,b=.006,holes=[circ(.178,32,0,.40)][::1]); box(W_,-.30,.30,.02,.838,-.30,.264,.006,skip='+z'); box(W_,-.30,.30,.838,.86,-.30,.292,.005); [foot('rubber',sx*.25,sz*.24,.02,.022) for sx in(-1,1) for sz in(-1,1)]; prism(W_,[(.262,.70),(.290,.702),(.283,.838),(.262,.838)],-.30,.30,'zy',b=.004)
    with at(0,.770,.2865,rx=-3): dq('a_panel:washpanel',(0,0,.0004),.565,.092); dq('em_screen:time',(.132,-.0015,.0008),.086,.038); lathe('chrome',[(.034,0),(.034,.020),(.030,.024),(0,.024)],26,-.0467,0,0,axis='z'); box('plastic#3a3f42',-.0467-.001,-.0467+.001,.008,.030,.0238,.0246,0)
    lathe('steel_brushed',[(.178,.290),(.172,.24),(.180,.20)][::-1] if False else [(.170,.20),(.170,.285)][::-1],30,0,.40,0,axis='z',g=False); lathe('steel_perf' if False else 'steel_brushed*0.7',[(0,-.16),(.195,-.16),(.195,.20),(.165,.215)][::-1],30,0,.40,0,axis='z',g=False); lathe('rubber#6a6e70',[(.180,.262),(.160,.272),(.158,.255),(.170,.23)],30,0,.40,0,axis='z',g=False)
    if L()<2: [cushion('terry'+c,w,.10,.20,x,.225+dy,z,p=2.4,puff=.45,n=12,wr=.030,seed=i) for i,(c,w,x,z,dy) in enumerate((('#d9e0dc',.22,-.03,.06,0),('#7f97a0',.17,.06,.11,.02),('#b8644a',.14,-.04,.14,.055)))]
    with node('door',(-.215,.40,.290),type='hinge',axis='y',range=(0,-130)): lathe('plastic_gloss#d8dcde',[(.158,.290),(.215,.290),(.217,.298),(.205,.316),(.170,.322),(.160,.312)],36,0,.40,0,axis='z'); lathe('glass_tint#5a6468',[(0,.225),(.10,.235),(.145,.270),(.160,.312)],28,0,.40,0,axis='z',g=False); cb('plastic#7a7f82',.196,.37,.312,.020,.06,.010,.003)
    box('plastic#c9ccce',.15,.26,.05,.11,.289,.2925,.001); cbox(-.30,.30,0,.86,-.30,.30); sup(.86,-.29,.29,-.29,.28)
@prop('laundry_sink',HM,(.86,1.18,.56),mass=70,mat='stone',cat='home',rooms=['laundry','roof','patio'],anchored=True,breaks=(7,'stone'),notes='Peruvian granite laundry sink with washboard; wall behind; water origin in `water`',grime=.35)
def f():
    K().info['water']=[-.17,1.06,-.06]; T='terrazzo_fine'; 
    prism(T,[(-.43,-.28),(.43,-.28),(.43,.28),(-.43,.28)],.80,.86,'xz',b=.008,holes=[rrect(.40,.42,.05,4,-.19,.01),rrect(.33,.42,.04,3,.225,.01)][:1]); prism(T,[(-.42,-.27),(.42,-.27),(.42,.27),(-.42,.27)],.50,.80,'xz',b=.004,holes=[rrect(.40,.42,.05,4,-.19,.01)]); prism(T,rrect(.42,.44,.05,3,-.19,.01),.50,.53,'xz',b=0); box(T,-.43,.43,.86,.96,-.28,-.245,.006)
    # washboard ridges, sloping to the basin
    n=11 if L()==0 else 6
    if L()<3: [tube(T+'*0.96',[(.045+i*.36/(n-1),.862,-.20),(.045+i*.36/(n-1),.862,.23)],.010,6) for i in range(n)]
    [box('brick',s*.33-.06,s*.33+.06,0,.50,-.24,.24,.004) for s in(-1,1)]; tube('galv',[(-.17,.94,-.26),(-.17,1.10,-.26)],.011,10); 
    with at(-.17,1.08,-.262): cyl('brass',.013,0,.05,0,0,axis='z',s=12); lathe('brass',[(.016,-.02),(.018,-.01),(.018,.012),(.012,.02)],14,0,0,.055); tube('brass',[(0,0,.05),(0,.005,.13),(0,-.02,.155)],.0095,10,fil=.02); cyl('brass',.006,.018,.045,0,.055,s=8); tube('brass',[(-.03,.046,.055),(.03,.046,.055)],.0055,8)
    tube('plastic#6a6e72',[(-.19,.51,.01),(-.19,.16,.01),(-.19,.13,-.10),(-.19,.13,-.28)],.024,12,fil=.05); lathe('chrome',[(.026,.532),(.022,.535),(0,.533)],14,-.19,0,.01)
    if L()<2: goods.STOCK['clean']['jabonropa'][0](.38,.862,-.20,ry=14); cushion('cotton#c9d6d9',.24,.05,.20,.22,.872,.06,p=2.4,puff=.5,n=9,wr=.07,seed=4); lathe('plastic#3f8fb8',[(0,.0),(.10,0),(.125,.14),(.130,.142),(.126,.142),(.098,.006),(0,.006)],22,0,.0,.12) if False else None
    cbox(-.43,.43,.5,.86,-.28,.28); [cbox(s*.33-.06,s*.33+.06,0,.5,-.24,.24) for s in(-1,1)]; sup(.86,.03,.42,-.24,.27)
@prop('ironing_board',HM,(.36,1.10,1.34),mass=6.5,mat='metal',cat='home',rooms=['laundry','bedroom'],knock=10,notes='with iron',breaks=(4,'metal'))
def f():
    O=[(-.17,-.62),(-.17,.28),(-.135,.46),(-.075,.60),(0,.655),(.075,.60),(.135,.46),(.17,.28),(.17,-.62)]; O=cr(O[1:8],3)+[(.17,-.60),(.15,-.64),(-.15,-.64),(-.17,-.60)] if False else [(-.17,-.60)]+[tuple(p) for p in cr(O[1:8],3)]+[(.17,-.60),(.15,-.63),(-.15,-.63)]
    O=O[::-1]; prism('cotton#7fa8b8',O,.895,.918,'xz',b=.007); prism('metal_dark',[(a*.93,b*.96) for a,b in O],.885,.896,'xz',b=.001)
    m='paint#d8dadb'; [tube(m,[(s*.10,.885,.42),(s*.16,.015,-.42)],.011,8) for s in(-1,1)]; [tube(m,[(s*.08,.885,-.30),(s*.14,.015,.48)],.011,8) for s in(-1,1)]; tube(m,[(-.22,.012,-.425),(.22,.012,-.425)],.012,8) if False else tube(m,[(-.17,.014,-.43),(.17,.014,-.43)],.012,8); tube(m,[(-.15,.014,.485),(.15,.014,.485)],.012,8); [cyl('rubber',.015,s*.17-.015,s*.17+.015,.015,-.43,axis='x',s=10) for s in(-1,1)]; [cyl('rubber',.015,s*.15-.015,s*.15+.015,.015,.485,axis='x',s=10) for s in(-1,1)]; tube(m,[(-.13,.45,.05),(.13,.45,.05)],.008,8)
    tube('steel_brushed',[(-.13,.90,-.63),(-.13,.90,-.70),(.13,.90,-.70),(.13,.90,-.63)],.005,8,fil=.02); [tube('steel_brushed',[(x,.90,-.63),(x,.90,-.70)],.003,5) for x in(-.06,0,.06)] if L()<2 else None
    with at(.02,.919,-.36,ry=160): # iron
        q=[(-.055,-.11),(.055,-.11),(.058,.0),(.035,.09),(0,.135),(-.035,.09),(-.058,.0)]; prism('steel_smooth',[tuple(p) for p in q][::1],0,.008,'xz',b=.002); loft('plastic_gloss#2a6f8f',[[(a*k,y,b*k2-.0) for a,b in q[::-1]][::1] for k,k2,y in((.96,.97,.008),(.94,.95,.030),(.72,.80,.055))],False,True,crease=60); tube('plastic_gloss#e8ecee',cr([(0,.05,.075),(0,.10,.055),(0,.115,-.02),(0,.10,-.08),(0,.045,-.085)],4),sec=rrect(.022,.024,.008,2),up=(1,0,0),g=False); cable('plastic#1a1a1a',(0,.09,-.085),(.10,.002,-.24),.0,.003)
    [chull([(sx*.17,y,z) for sx in(-1,1) for y in(.0,.918) for z in(-.64,.65)])] if False else (cbox(-.17,.17,.88,.92,-.70,.65),cbox(-.15,.15,0,.88,-.45,.5)); sup(.918,-.15,.15,-.15,.40)
@prop('shoe_rack',HM,(.80,.62,.32),mass=6,mat='wood',cat='home',rooms=['hall','bedroom'],knock=20,breaks=(6,'wood'),lods=4)
def f():
    W_='wood_light'; [box(W_,s*.39-.01,s*.39+.01,0,.50,-.14,.14,.003,grain='y') for s in(-1,1)]; ys=(.09,.27,.46)
    for y in ys: [box(W_,-.38,.38,y+i*0,y+.014,z-.018,z+.018,.002,grain='x') for i,z in enumerate((-.11,-.055,0,.055,.11))] if L()<3 else box(W_,-.38,.38,y,y+.014,-.13,.13,0)
    P=[(-.27,0,'#e8e6e0','#f4f3ee','sneaker'),(-.08,0,'#2f4a7a','#f4f3ee','sneaker'),(.11,0,'#7a3f22','#1a1512','shoe'),(.29,0,'#b83a3a','#f4f3ee','sneaker'),(-.26,1,'#17181a','#1a1512','shoe'),(-.06,1,'#a81f3a','#1a1215','heel'),(.13,1,'#d9c39a','#f4f3ee','sneaker'),(-.24,2,'#4a7a5a','#f4f3ee','sneaker'),(.02,2,'#c9a77a','#6a4a30','heel')]
    if L()<3: 
        for x,r,c,so,k in P: pair(x,ys[r]+.015,.0,ry=rnd(-5,5),col=c,sole=so,kind=k,tris=420)
    box('cardboard',.18,.36,.475,.575,-.12,.13,.002); cbox(-.40,.40,0,.5,-.14,.14); sup(.475,-.38,.38,-.13,.13)
@prop('coat_hanger',HM,(.62,1.78,.62),mass=5.5,mat='wood',cat='home',rooms=['hall','office','restaurant'],knock=9,breaks=(5,'wood'),lods=4)
def f():
    W_='wood_walnut'; lathe(W_,[(.022,.10),(.026,.14),(.018,.20),(.020,.9),(.022,1.52),(.028,1.56),(.018,1.62),(.024,1.68),(.022,1.73),(0,1.755)],18); 
    for i in range(4):
        a=math.radians(90*i+20); c,s=math.cos(a),math.sin(a); tube(W_,cr([(c*.018,.20,s*.018),(c*.12,.17,s*.12),(c*.24,.05,s*.24),(c*.29,.014,s*.29)],5),.014,10,rs=None); tube(W_,cr([(c*.018,1.50,s*.018),(c*.11,1.54,s*.11),(c*.165,1.62,s*.165),(c*.20,1.70,s*.20)],5),.010,8); sphere(W_,.015,c*.20,1.70,s*.20,10)
    a=math.radians(20); 
    with at(math.cos(a)*.15,1.60,math.sin(a)*.15,ry=70): shirt(0,.09,0,mat='denim#5a7aa0',w=.46,l=.68,sl=.54,seed=3,thick=.10,buttons='#c9a24a',pocket=True,sa=.30)
    a=math.radians(200); lathe('linen#c9b48a',[(.155,.0),(.15,.004),(.085,.010),(.080,.05),(.070,.095),(.03,.105),(0,.103)],26,math.cos(a)*.16,1.70,math.sin(a)*.16); lathe('velvet#2a1c18',[(.0855,.012),(.083,.035)],26,math.cos(a)*.16,1.70,math.sin(a)*.16) if L()<2 else None
    ccyl(.29,0,.10); ccyl(.03,.1,1.75); ccyl(.2,1.0,1.75)
@prop('router',HM,(.22,.19,.15),mount='table',mass=.35,mat='electronic',cat='home',rooms=['living','study','office'],knock=.6,breaks=(3,'plastic'))
def f():
    W_='plastic_gloss#f1f1ef'; loft(W_,[[(a,0,-b) for a,b in rrect(.20,.13,.02,4)],[(a,.012,-b) for a,b in rrect(.205,.135,.02,4)],[(a,.030,-b) for a,b in rrect(.18,.11,.02,4)]],True,True,crease=35); [cyl('em_led_green',.0016,.0305,.0312,-.05+i*.014,.03,s=6,b=0) for i in range(6)]; dq('a_panel:ventblack',(0,.0302,-.02),.12,.04,'+y') if L()<2 else None
    for x,r in((-.08,-8),(0,0),(.08,8)):
        with at(x,.016,-.062,rz=-r): cyl('plastic#e8e8e6',.007,-.008,.008,.0,.0,axis='x',s=10); prism(W_,[(-.008,.0),(.008,.0),(.0065,.165),(-.0065,.165)],-.004,.004,b=.002)
@prop('fan_standing',HM,(.44,1.30,.40),mass=4.2,mat='plastic',cat='home',rooms=LV+BR+['office','shop'],knock=8,breaks=(5,'plastic'),lods=4,notes='node head (yaw +-40) with child rotor (spin z)')
def f():
    W_='plastic_gloss#f0f1f0'; lathe(W_,[(0,0),(.19,0),(.195,.010),(.185,.022),(.05,.040),(.030,.06),(.026,.09)],34); cyl('chrome',.012,.08,1.02,s=14); lathe(W_,[(.020,.62),(.024,.64),(.022,.70),(.016,.72)],16); lathe(W_,[(.026,.94),(.030,.96),(.030,1.02),(.020,1.05)],16)
    with node('head',(0,1.06,0),type='hinge',axis='y',range=(-40,40)):
        y=1.10; lathe(W_,[(0,-.165),(.045,-.160),(.062,-.12),(.064,-.04),(.050,-.005),(.020,0)],24,0,y,0,axis='z'); box(W_,-.025,.025,1.03,1.075,-.10,-.04,.006); cyl(W_,.006,1.155,1.175,0,-.09,s=10); [cyl('plastic#c9ccce',.007,.985+0*i,.0,0,0) for i in()]
        R=.205; W2='galv'
        if L()<2:
            for sg,z0,z1 in((1,.075,.115),(-1,.02,-.02)):
                nW=40 if L()==0 else 18
                for i in range(nW): a=2*PI*i/nW; c,s=math.cos(a),math.sin(a); tube(W2,[(c*.045,y+s*.045,z1),(c*.12,y+s*.12,z1-(z1-z0)*.12),(c*R,y+s*R,.052)],.0011 if L()==0 else .0018,3,g=False)
                [lathe(W2,[(r+.0016,z),(r,z+.0016),(r-.0016,z),(r,z-.0016),(r+.0016,z)][::-1],36,0,y,0,axis='z',g=False,mn=16) for r,z in((.12,z1-(z1-z0)*.12),)]
        lathe(W2,[(R+.004,.046),(R+.006,.052),(R+.004,.058),(R-.002,.058),(R-.002,.046),(R+.004,.046)],36,0,y,0,axis='z',g=False,mn=14); lathe(W_,[(.048,.108),(.046,.120),(0,.124)],22,0,y,0,axis='z')
        with node('rotor',(0,y,.05),'head',type='spin',axis='z',rpm=900):
            lathe('plastic#8fb8c4',[(.032,.030),(.034,.075),(.026,.085),(0,.088)],18,0,y,0,axis='z')
            for k in range(3):
                with at(0,y,.052,rz=120*k): surf('acrylic#7fb0c0',lambda u,v:((.03+.155*v)*np.sin((u-.5)*1.75*(1-.12*v)+.35*v),(.03+.155*v)*np.cos((u-.5)*1.75*(1-.12*v)+.35*v),.034*(u-.5)*(1.1-.4*v)),6,4,two=True)
    ccyl(.19,0,.04); ccyl(.03,.04,.95); ccyl(.2,-.02,.11,0,1.1,axis='z')
@prop('heater',HM,(.52,.64,.26),mass=11,mat='metal',cat='home',rooms=BR+LV,knock=24,breaks=(3,'metal'))
def f():
    W_='paint#eeece6'; n=9
    for i in range(n): x=-.20+i*.044; prism(W_,rrect(.14,.50,.05,4,0,.33),x-.006,x+.006,'zy',b=.004) if L()<2 else box(W_,x-.012,x+.012,.08,.58,-.07,.07,0); [cyl(W_,.022,x-.022,x+.022,y,0,axis='x',s=10,b=0) for y in(.13,.53)] if L()<2 else None
    prism(W_,rrect(.16,.52,.03,3,0,.33),.185,.245,'zy',b=.006); [lathe('plastic#2a2c2e',[(.020,0),(.019,.016),(0,.017)],16,.215,y,.080,axis='z') for y in(.50,.42)]; box('em_led_amber',.209,.221,.36,.372,.0795,.082,.001); [tube('metal_dark',[(x,.10,-.11),(x,.05,-.09),(x,.05,.09),(x,.10,.11)] if False else [(x,.075,-.10),(x,.075,.10)],.008,8) for x in(-.16,.14)]; [cyl('rubber',.024,x+dx-.009,x+dx+.009,.024,z,axis='x',s=14) for x in(-.16,.14) for z in(-.10,.10) for dx in(0,)]; [box('metal_dark',x-.012,x+.012,.024,.08,z-.006,z+.006,.002) for x in(-.16,.14) for z in(-.10,.10)]
    cbox(-.23,.25,0,.6,-.08,.08)
@prop('vacuum',HM,(.40,.98,.62),mass=5.2,mat='plastic',cat='home',rooms=['laundry','hall'],knock=9,breaks=(4,'plastic'))
def f():
    R_='plastic_gloss#b0281f'; sdf(R_,S.u(S.ell((0,.135,-.10),(.125,.105,.20)),S.box((0,.09,-.10),(.10,.05,.15),.04),k=.05),(-.16,.02,-.34),(.16,.28,.14),.011,900,key='body'); [cyl('rubber',.075,s*.125-.014,s*.125+.014,.075,-.20,axis='x',s=22,b=.004) for s in(-1,1)]; [cyl(R_,.045,s*.140-.002,s*.140+.003,.075,-.20,axis='x',s=18) for s in(-1,1)]; sphere('rubber',.022,0,.022,.04,10)
    tube('plastic#17181a',cr([(0,.225,-.24),(0,.285,-.18),(0,.285,-.08),(0,.235,-.02)],4),sec=rrect(.028,.014,.005,2),up=(1,0,0),g=False); box('plastic#17181a',-.03,.03,.225,.245,-.13,-.09,.005); [cyl('plastic#eee',.010,.236,.244,s*.045,-.16,s=10) for s in(-1,1)]
    H=cr([(0,.14,.09),(0,.16,.17),(-.10,.30,.22),(-.16,.55,.16),(-.10,.78,.12),(.02,.90,.14),(.11,.90,.18)],7); tube('plastic#26282a',H,.018,10,g=False); tube('chrome',[(.11,.90,.18),(.14,.70,.20),(.17,.09,.24)],.016,12); lathe('plastic#17181a',[(.022,0),(.022,.06)],12,0,.12,.10,axis='z') if L()<2 else None
    with at(.17,0,.25): prism('plastic#17181a',[(-.06,.0),(.045,.0),(.045,.018),(.0,.045),(-.045,.03)],-.13,.13,'zy',b=.006); cyl('plastic#17181a',.022,.03,.12,0,0,s=12)
    cbox(-.14,.14,0,.26,-.3,.1); cbox(.04,.30,0,.06,.18,.31)
