from kit import *
from parts import *
from edible import food
import goods
KT='kitchen'; RK=['kitchen']; SS='steel_brushed'; CF='paint#dfe2dc'; CC_='plywood*0.9'; CT='granite'
@prop('fridge',KT,(.70,1.80,.72),mass=72,mat='metal',cat='kitchen',rooms=RK,knock=900,breaks=(5,'metal'),lods=4,notes='nodes door_top, door_bottom; interior shelves lit by em_cool',tint=dict(material='paint',palette=['#e8eaea','#b9bec0','#7a1f1c','#2a2e30']))
def f():
    W_='paint#d3d7d9'; I_='plastic#eef1f2'; x=.35; zb,zf=-.34,.26
    for s in(-1,1): box(W_,s*x-(.035 if s>0 else 0),s*x+(0 if s>0 else .035),.05,1.80,zb,zf,.005)
    box(W_,-x+.03,x-.03,1.76,1.80,zb,zf,.004); box(W_,-x+.03,x-.03,.05,1.76,zb,zb+.03,0); box('plastic#1d2022',-x+.02,x-.02,.0,.09,zb+.02,zf-.03,.004); [foot('plastic#222',sx*.29,.20,.02,.05) for sx in(-1,1)] if L()<2 else None
    box(I_,-.315,.315,1.225,1.265,zb+.03,zf-.005,.004); dq('plastic#eef1f2',(0,.70,zb+.031),.63,1.05); [dq('plastic#eef1f2',(s*.3145,.93,-.04),.58,1.66,'-x' if s>0 else '+x') for s in(-1,1)]; dq('plastic#eef1f2',(0,.13,-.04),.63,.58,'+y'); dq('plastic#eef1f2',(0,1.759,-.04),.63,.58,'-y')
    if L()<2:
        for y in(.42,.68,.94): pane_y(y,-.312,.312,zb+.04,zf-.04,edge='alu')
        box('acrylic',-.30,.30,.13,.33,zf-.06,zf-.055,.002); [food(k,xx,.135,zf-.16-dz,1.0,ry=a,L=1) for k,xx,dz,a in(('apple',-.2,0,0),('avocado',-.08,.02,40),('lime',.05,0,9),('onion',.16,.03,70),('apple',.08,.13,50))]
        goods.row('drinks',['jugo','leche_tp'],-.30,-.02,.425,zf-.10,.1,.24,back=False); goods.row('drinks',['garza_l','agua'],.02,.30,.425-.0,zf-.10,.1,.26,back=False) if False else None; goods.row('food',['merm','atun','leche'],-.29,.10,.685,zf-.10,.1,.2,back=False); lathe('glass_clear',[(0,.942),(.08,.942),(.10,1.0),(.105,1.02)],20,-.12,0,-.02); goods.STOCK['food']['salsa'][0](.18,.942,.05); goods.STOCK['drinks']['yogur'][0](.02,.425,.06)
        box('em_cool',-.06,.06,1.205,1.222,.05,.12,.003); box(I_,-.28,.28,1.28,1.45,zf-.12,zf-.02,.006); goods.STOCK['clean']['deterg'] if False else None
    light((0,1.17,.05),(.95,.98,1),160,(0,-1,.2),'point',mat='em_cool')
    for nm,y0,y1 in(('door_top',1.255,1.795),('door_bottom',.095,1.245)):
        with node(nm,(x,y0,zf),type='hinge',axis='y',range=(0,115)):
            box(W_,-x,x,y0,y1,zf+.012,zf+.075,.014,bs=2); box('rubber',-x+.02,x-.02,y0+.015,y1-.015,zf,zf+.012,0); h=.30 if y1>1.5 else .52; yy=(y0+.05 if y1>1.5 else y1-.05-h); tube('chrome',[(-.295,yy,zf+.075),(-.295,yy,zf+.115),(-.295,yy+h,zf+.115),(-.295,yy+h,zf+.075)],.010,10,fil=.022)
            if L()<2:
                box(I_,-x+.03,x-.03,y0+.03,y1-.03,zf-.004,zf+.004,0); 
                for i in range(1 if y1>1.5 else 3): yb=y0+.10+i*.34; box(I_,-.30,.30,yb,yb+.012,zf-.095,zf-.002,.002); box('acrylic',-.30,.30,yb+.012,yb+.075,zf-.095,zf-.091,.001); 
                if y1<1.5: goods.bottle('wine','a_drinks:vino_b',-.2,y0+.114,zf-.05,.30,'glass_bottle#6a7a3a','lacquer#d9c48a',ry=180); goods.STOCK['drinks']['lucuma_b'][0](-.05,y0+.114,zf-.05,ry=180); goods.STOCK['drinks']['agua'][0](.08,y0+.114,zf-.05,ry=180); goods.STOCK['drinks']['lucuma'][0](-.1,y0+.454,zf-.05,ry=180); goods.STOCK['food']['merm'][0](.05,y0+.454,zf-.05,ry=180)
            if y1>1.5: dq('a_panel:ventisca',(.20,1.72,zf+.0755),.13,.040); dq('a_stick:churros' if False else 'a_press:photo_a',(-.05,1.52,zf+.0755),.07,.09,rot=4); dq('a_press:calendar',(.12,1.48,zf+.0755),.09,.12,rot=-3) if L()<2 else None
    cbox(-.35,.35,0,1.8,-.34,.335); sup(1.80,-.33,.33,-.32,.24)
def burner(x,y,z,r):
    lathe('metal_dark',[(r*1.5,y),(r*1.45,y+.006),(r*.9,y+.008)],22,x,0,z); lathe('alu',[(r*.8,y+.006),(r*.82,y+.020),(r*.7,y+.022)],20,x,0,z); lathe('metal_dark*0.6',[(r*.92,y+.020),(r*.90,y+.028),(r*.5,y+.031),(0,y+.031)],20,x,0,z)
@prop('stove_gas',KT,(.60,.98,.62),mass=46,mat='metal',cat='kitchen',rooms=RK,anchored=True,breaks=(5,'metal'),notes='nodes oven_door; burners at y=.90; flame origins in `burners`',lods=4)
def f():
    W_='paint#e4e6e4'; K().info['burners']=[[round(sx*.145,3),.93,round(z,3)] for sx in(-1,1) for z in(-.13,.13)]; box(W_,-.30,.30,.05,.86,-.30,.27,.004); [foot('plastic#222',sx*.26,sz*.24,.018,.05) for sx in(-1,1) for sz in(-1,1)] if L()<2 else None
    loft(SS,[[(x,.86,-z) for x,z in rrect(.60,.58,.012,2,0,.01)],[(x,.895,-z) for x,z in rrect(.60,.58,.012,2,0,.01)],[(x,.895,-z) for x,z in rrect(.54,.52,.03,2,0,.01)],[(x,.885,-z) for x,z in rrect(.52,.50,.03,2,0,.01)]],False,True,crease=25)
    for sx in(-1,1):
        for z,r in((-.13,.030),(.13,.040)): burner(sx*.145,.886,z,r)
        if L()<3:     # cast-iron grate
            x0,x1=(.012,.262) if sx>0 else (-.262,-.012); G_='metal_dark*0.55'; tube(G_,[(x0,.925,-.24),(x1,.925,-.24),(x1,.925,.22),(x0,.925,.22)],.006,6,closed=True,fil=.02)
            for z in(-.13,.13): [tube(G_,[(sx*.145+dx*.12,.925,z),(sx*.145+dx*.030,.925,z)],.0055,5) for dx in(-1,1)]; [tube(G_,[(sx*.145,.925,z+dz*.105),(sx*.145,.925,z+dz*.030)],.0055,5) for dz in(-1,1)]
            [cyl(G_,.006,.888,.925,x,z,s=6) for x in(x0,x1) for z in(-.24,.22)]; tube(G_,[(x0,.925,0),(x1,.925,0)],.0055,5)
    box(SS,-.30,.30,.765,.86,.27,.300,.006,grain='x'); [ (cyl('metal_dark',.021,.30,.304,-.24+i*.12,.812,axis='z',s=18,b=0),lathe('plastic_gloss#15171a',[(.019,.304),(.018,.325),(.016,.328),(0,.328)],18,-.24+i*.12,.812,0,axis='z'),box('plastic#e8e8e4',-.24+i*.12-.0012,-.24+i*.12+.0012,.815,.829,.3281,.3288,0) if L()==0 else None) for i in range(5)]
    with node('oven_door',(0,.17,.27),type='hinge',axis='x',range=(0,88)):
        box(SS,-.297,.297,.17,.755,.27,.305,.006,grain='x'); box('plastic_gloss#060708',-.215,.215,.30,.64,.305,.3075,.004); tube('chrome',[(-.24,.70,.305),(-.24,.70,.345),(.24,.70,.345),(.24,.70,.305)],.010,10,fil=.018)
    box(W_,-.297,.297,.055,.162,.27,.300,.004); box(SS,-.30,.30,.895,.975,-.30,-.285,.003); dq('a_panel:ventisca',(0,.225,.3056),.12,.038)
    cbox(-.30,.30,0,.90,-.30,.30); sup(.931,-.27,.27,-.24,.22)
@prop('range_hood',KT,(.60,.92,.50),mount='wall',mass=12,mat='metal',cat='kitchen',rooms=RK,breaks=(3,'metal'),notes='origin at hood intake centre; chimney up')
def f():
    loft(SS,[[(x,-.14,.25-z) for x,z in rrect(.60,.50,.004,1)],[(x,-.085,.25-z) for x,z in rrect(.60,.50,.004,1)],[(x,.13,.15-z) for x,z in rrect(.28,.28,.004,1)]],False,True,crease=20); box(SS,-.13,.13,.12,.78,.012,.27,.003,grain='y')
    dq('metal_dark',(0,-.139,.25),.58,.48,'-y'); [box('alu',x-.13,x+.13,-.143,-.137,.07,.43,.004) for x in(-.14,.14)]; dq('a_panel:ventblack',(-.14,-.1435,.25),.22,.32,'-y') if False else None; [ (cyl('em_warm',.024,-.1445,-.140,x,.035+.0,s=14,b=0) if False else lathe('em_warm',[(.025,-.144),(0,-.144)],16,x,0,.455,g=False)) for x in(-.2,.2)]; [box('plastic#1c1f21',-.05+i*.025-.008,-.05+i*.025+.008,-.120,-.106,.4995,.505,.002) for i in range(5)] if L()<2 else None; light((0,-.17,.40),(1,.86,.66),420,(0,-1,-.2),'spot',120,mat='em_warm')
def ctop(x0,x1,z0=-.30,z1=.32,y=.86,hole=None):
    prism(CT,[(x0,z0),(x1,z0),(x1,z1),(x0,z1)],y,y+.04,'xz',b=.004,holes=[hole] if hole else [])
def cbody(x0,x1,back=-.30,front=.28): box(CF,x0,x1,.10,.86,back,front,.001,skip='+y'); box('plastic#2a2d2f',x0,x1,0,.10,back+.03,front-.05,0)
@prop('kitchen_counter',KT,(.60,.90,.62),mass=42,mat='wood',cat='kitchen',rooms=RK,anchored=True,breaks=(6,'wood'),tint=dict(material='paint',palette=['#dfe2dc','#6f8478','#33454f','#b9a88a','#f2f0ea']),notes='0.60 module; node door_l/door_r, drawer slides +z')
def f():
    cbody(-.30,.30); ctop(-.30,.30); 
    with node('drawer',(0,.78,.28),type='slide',axis='z',range=(0,.40)): box(CF,-.298,.298,.70,.856,.28,.298,.002); bar(SS,0,.78,.298,.16)
    doorf(CF,-.30,0,.10,.70,.28,'l',hy=.60,node_='door_l',shaker=.055); doorf(CF,0,.30,.10,.70,.28,'r',hy=.60,node_='door_r',shaker=.055); cbox(-.30,.30,0,.90,-.30,.32); sup(.90,-.30,.30,-.30,.32)
@prop('kitchen_counter_sink',KT,(1.20,1.22,.62),mass=60,mat='wood',cat='kitchen',rooms=RK,anchored=True,breaks=(7,'wood'),lods=4,tint=dict(material='paint',palette=['#dfe2dc','#6f8478','#33454f','#b9a88a','#f2f0ea']),notes='1.20 module; tap water origin in `water`')
def f():
    cbody(-.60,.60); H=rrect(.80,.44,.04,3,.0,.02); ctop(-.60,.60,hole=H); K().info['water']=[-.18,1.05,.0]
    prism(SS,[(p[0]*1.03,(p[1]-.02)*1.04+.02) for p in H],.9001,.904,'xz',b=.001,holes=[H]) 
    for x0,x1 in((-.385,-.01),(.01,.385)):
        c=(x0+x1)/2; w=x1-x0; loft(SS,[[(c+x,y,.02-z) for x,z in rrect(w*k,.41*k,.04*k if k>.5 else .02,3)] for y,k in((.903,1.0),(.90,1.0),(.76,.94),(.735,.80),(.73,.2))][::-1],False,False,crease=60) if False else basin(c,w,.41,.02)
    box(SS,-.012,.012,.893,.904,-.185,.225,.002); tap('chrome',0,.90,-.235,.24,.19); 
    if L()<2: [lathe('chrome',[(.028,.739),(.026,.742),(.012,.740),(0,.739)],16,c,0,.02) for c in(-.1975,.1975)]; goods.STOCK['clean']['lavav'][0](.42,.90,-.20); cb('a_clean' if False else 'plastic#e8c21a',.48,.90,-.08,.11,.035,.07,.006); 
    doorf(CF,-.60,-.20,.10,.855,.28,'l',hy=.74,node_='door_l',shaker=.055); doorf(CF,-.20,.20,.10,.855,.28,'l',hy=.74,node_='door_c',shaker=.055); doorf(CF,.20,.60,.10,.855,.28,'r',hy=.74,node_='door_r',shaker=.055); cbox(-.60,.60,0,.90,-.30,.32); sup(.90,-.60,-.42,-.30,.30); sup(.90,.42,.60,-.30,.30)
def basin(c,w,d,z0,top=.901,depth=.165,mat=SS):
    R=lambda k,y,r: [(c+x,y,z0-z) for x,z in rrect(w*k,d*k,r,4)][::-1]; loft(mat,[R(1.,top,.045),R(.985,top-.01,.045),R(.95,top-depth*.80,.05),R(.86,top-depth*.97,.06),R(.25,top-depth,.03)],False,True,crease=60)
@prop('kitchen_counter_corner',KT,(.92,.90,.92),mass=58,mat='wood',cat='kitchen',rooms=RK,anchored=True,breaks=(6,'wood'),tint=dict(material='paint',palette=['#dfe2dc','#6f8478','#33454f','#b9a88a','#f2f0ea']),notes='L corner; walls at x=-.46 and z=-.46; fronts face +z (right arm) and +x (bottom arm)')
def f():
    P=[(-.46,-.46),(.46,-.46),(.46,.12),(.12,.12),(.12,.46),(-.46,.46)]; prism(CF,P,.10,.86,'xz',b=.001); prism('plastic#2a2d2f',[(-.43,-.43),(.46,-.43),(.46,.07),(.07,.07),(.07,.46),(-.43,.46)],0,.10,'xz',b=0); prism(CT,[(-.46,-.46),(.46,-.46),(.46,.16),(.16,.16),(.16,.46),(-.46,.46)],.86,.90,'xz',b=.004)
    doorf(CF,.138,.46,.10,.855,.12,'r',hy=.74,shaker=.055); 
    with at(.12,0,0,ry=90): doorf(CF,-.46,-.138,.10,.855,0,'l',hy=.74,shaker=.055)
    cbox(-.46,.46,0,.90,-.46,.14); cbox(-.46,.14,0,.90,-.46,.46); sup(.90,-.46,.46,-.46,.16)
@prop('kitchen_wall_cabinet',KT,(.60,.70,.35),mount='wall',mass=18,mat='wood',cat='kitchen',rooms=RK,breaks=(5,'wood'),tint=dict(material='paint',palette=['#dfe2dc','#6f8478','#33454f','#b9a88a','#f2f0ea']),notes='centre at y=0; doors open')
def f():
    [box(CF,s*.30-(.018 if s>0 else 0),s*.30+(0 if s>0 else .018),-.35,.35,0,.33,.001) for s in(-1,1)]; [box(CF,-.282,.282,y,y+.018,0,.33,0) for y in(-.35,-.01,.332)]; box('plywood#f0ede4',-.282,.282,-.335,.335,.0,.006,0)
    if L()==0: [plate_stack(-.12+i*.23,-.332,.17,5,.105) for i in(0,1)]; [mug(-.2+i*.105,.008,.18,c) for i,c in enumerate(('#e8e2d4','#c9553a','#2f6f7a','#e8e2d4'))]
    doorf(CF,-.30,0,-.35,.35,.33,'l',hy=-.22,node_='door_l',shaker=.055); doorf(CF,0,.30,-.35,.35,.33,'r',hy=-.22,node_='door_r',shaker=.055)
def plate_stack(x,y,z,n,r=.13,mat='porcelain'):
    if L()>1: t=(n-1)*.0085; lathe(mat,[(0,0),(r*.58,0),(r*.97,.016),(r,.019),(r,.019+t),(r*.96,.020+t),(r*.60,.008+t),(0,.006+t)],28,x,y,z,crease=50); return
    for i in range(n if L()<2 else 1): lathe(mat,[(0,.0),(r*.58,.0),(r*.62,.003),(r*.97,.016),(r,.019),(r*.96,.020),(r*.60,.008),(0,.006)] if i==n-1 or L()>1 else [(r*.58,.0),(r*.62,.003),(r*.97,.016),(r,.019),(r*.97,.0195)],28,x,y+i*.0085*(1 if L()<2 else n),z,crease=50)
def mug(x,y,z,c,r=.040,h=.095,ry=40):
    m='porcelain'+c; lathe(m,[(0,.002),(r*.82,0),(r*.92,.006),(r,h*.5),(r,h),(r*.95,h+.001),(r*.92,h-.004),(r*.92,.010),(0,.008)],22,x,y,z,crease=45)
    with at(x,y,z,ry=ry): tube(m,cr([(0,h*.82,r*.97),(0,h*.86,r+.022),(0,h*.52,r+.031),(0,h*.22,r+.012),(0,h*.20,r*.95)],4),.0052,8,g=False)
@prop('microwave',KT,(.50,.29,.38),mount='table',mass=12,mat='electronic',cat='kitchen',rooms=RK,knock=30,breaks=(4,'metal'),notes='node door')
def f():
    box('paint#2b2f32',-.25,.25,.012,.29,-.18,.165,.006); [foot('rubber',sx*.21,sz*.14,.014,.014) for sx in(-1,1) for sz in(-1,1)]
    with node('door',(-.25,.02,.165),type='hinge',axis='y',range=(0,-100)): box(SS,-.248,.125,.018,.286,.165,.187,.004,grain='x'); box('plastic_gloss#07080a',-.205,.085,.055,.250,.187,.1885,.003); tube('chrome',[(.104,.05,.187),(.104,.05,.215),(.104,.255,.215),(.104,.255,.187)],.0075,10,fil=.014)
    box('plastic_gloss#0f1113',.128,.248,.018,.286,.165,.187,.004); dq('a_panel:micropanel',(.188,.152,.1872),.105,.215); dq('em_screen:clock',(.188,.232,.1878),.074,.030); [dq('a_panel:ventblack',(s*.2505,.21,-.05),.18,.10,'+x' if s>0 else '-x') for s in(-1,1)] if L()<2 else None; cbox(-.25,.25,0,.29,-.18,.21); sup(.29,-.24,.24,-.17,.16)
@prop('kettle',KT,(.25,.26,.17),mount='table',mass=1.1,mat='metal',cat='kitchen',rooms=RK,knock=2,breaks=(2,'metal'))
def f():
    lathe('plastic#17191b',[(0,0),(.085,0),(.087,.004),(.083,.018),(.055,.022)],28); lathe(SS,[(.078,.022),(.080,.026),(.076,.08),(.062,.16),(.056,.195),(.055,.200)],30); lathe('plastic#17191b',[(.056,.198),(.054,.208),(.035,.218),(.014,.222),(.011,.232),(.016,.240),(0,.243)],26); prism(SS,[(.050,.150),(.105,.192),(.100,.200),(.050,.196)],-.018,.018,'xy',b=.006)
    tube('plastic#17191b',cr([(-.050,.200,0),(-.105,.205,0),(-.128,.150,0),(-.112,.075,0),(-.072,.050,0)],5),sec=rrect(.024,.016,.006,2),up=(0,0,1),g=False); box('em_led_blue',-.098,-.088,.054,.058,-.004,.004,.001) if L()==0 else None; ccyl(.085,0,.24)
@prop('blender_mixer',KT,(.20,.40,.20),mount='table',mass=3.2,mat='electronic',cat='kitchen',rooms=RK,knock=6,breaks=(3,'glass'))
def f():
    loft('plastic_gloss#8f1f1c',[[(x,0,-z) for x,z in rrect(.19,.19,.03,3)],[(x,.02,-z) for x,z in rrect(.195,.195,.035,3)],[(x,.10,-z) for x,z in rrect(.155,.155,.04,3)],[(x,.135,-z) for x,z in rrect(.12,.12,.05,3)]],True,True); lathe('plastic#17191b',[(.055,.133),(.058,.14),(.055,.16),(.045,.162)],24); lathe('glass_clear',[(.040,.160),(.048,.17),(.068,.33),(.070,.345),(.066,.345),(.064,.33),(.045,.172),(0,.168)],22); lathe('plastic_gloss#e8a03a',[(0,.170),(.044,.172),(.054,.245),(0,.246)],18,g=False)
    lathe('plastic#17191b',[(.072,.340),(.072,.352),(.050,.362),(.025,.364),(.024,.380),(.018,.384),(0,.384)],24); tube('glass_clear',cr([(.066,.32,0),(.105,.325,0),(.112,.26,0),(.085,.20,0),(.052,.20,0)],4),.007,8,g=False); lathe('chrome',[(.020,.088),(.022,.092),(.020,.112),(0,.113)],18,0,.052,-.02,axis='z'); [box('plastic#f0f0ec',x-.010,x+.010,.028,.040,.0905,.0975,.002) for x in(-.055,.055)] if L()<2 else None; ccyl(.09,0,.38)
@prop('pan',KT,(.28,.075,.48),mount='table',mass=1.2,cat='kitchen',rooms=RK,knock=2)
def f(): lathe('metal_dark',[(0,0),(.105,0),(.115,.006),(.135,.044),(.138,.045),(.137,.041),(.112,.008),(0,.004)],34,0,0,-.10,crease=45); tube('metal_dark*0.7',cr([(0,.036,.025),(0,.050,.075),(0,.062,.16),(0,.064,.24)],4),sec=rrect(.024,.013,.005,2),up=(0,1,0),g=False); [cyl('chrome',.004,.027,.0335,s*.010,-.0,s=8) for s in(-1,1)] if False else None
@prop('pot',KT,(.32,.19,.24),mount='table',mass=1.8,cat='kitchen',rooms=RK,knock=3)
def f():
    lathe(SS,[(0,0),(.108,0),(.114,.006),(.115,.135),(.119,.138),(.113,.140)],32,crease=40); lathe('glass_clear',[(.113,.141),(.08,.158),(.02,.166)],26); lathe('chrome',[(.116,.138),(.117,.143),(.112,.146),(.110,.141)],32); lathe('plastic#17191b',[(.008,.164),(.007,.172),(.018,.178),(.020,.186),(.012,.191),(0,.192)],18); [tube(SS,[(s*.113,.112,-.030),(s*.142,.116,-.030),(s*.142,.116,.030),(s*.113,.112,.030)],.0055,8,fil=.012) for s in(-1,1)]; ccyl(.115,0,.17)
@prop('plates_stack',KT,(.27,.09,.27),mount='table',mass=3.6,mat='ceramic',cat='kitchen',rooms=RK+['restaurant'],knock=5,breaks=(10,'ceramic'))
def f(): plate_stack(0,0,0,7,.132); ccyl(.13,0,.075)
@prop('cup',KT,(.11,.10,.08),mount='table',mass=.32,mat='ceramic',cat='kitchen',rooms=RK+['office','cafe'],knock=.6,breaks=(5,'ceramic'),tint=dict(material='porcelain',palette=['#e8e2d4','#c9553a','#2f6f7a','#e0b04a','#3a3f44']))
def f():
    with at(-.012,0,0): mug(0,0,0,'#c9553a',ry=90); lathe('plastic_gloss#2a1509',[(.0368,.078),(0,.0782)],18,g=False)
@prop('bottle_a',KT,(.075,.305,.075),mount='table',mass=1.2,mat='glass',cat='kitchen',rooms=RK+['bar'],knock=1.2,breaks=(8,'glass'))
def f(): goods.bottle('wine','a_drinks:vino_a',0,0,0,.305,'glass_bottle#26361c','lacquer#5a1420',liq='#1a0608',s=26); ccyl(.038,0,.30)
@prop('bottle_b',KT,(.085,.285,.085),mount='table',mass=1.1,mat='glass',cat='kitchen',rooms=RK+['bar'],knock=1.2,breaks=(8,'glass'))
def f(): goods.bottle('spirit','a_drinks:pisco_a',0,0,0,.285,'glass_clear','cork',liq='#c9d3cf',fill=.6,s=26); ccyl(.041,0,.28)
@prop('fruit_bowl',KT,(.34,.21,.34),mount='table',mass=1.9,mat='wood',cat='kitchen',rooms=RK+['dining'],knock=4,breaks=(3,'wood'))
def f():
    lathe('wood_walnut',[(0,0),(.075,0),(.085,.008),(.140,.055),(.168,.105),(.172,.108),(.166,.108),(.135,.060),(.075,.018),(0,.014)],36,crease=50)
    for k,x,y,z,a,b in(('apple',-.055,.040,.050,10,12),('apple',.060,.040,.055,130,-20),('pomegranate',.0,.030,-.060,70,10),('lemon',.095,.062,-.045,30,70),('avocado',-.095,.055,-.045,60,75),('lime',-.005,.100,.085,0,40),('apple',.02,.105,.005,220,24)): food(k,x,y,z,.94,ry=a,rx=b)
    food('banana',-.03,.112,-.03,.95,ry=35,rx=-12); ccyl(.165,0,.12)
@prop('cutting_board',KT,(.42,.022,.27),mount='table',mass=1.4,mat='wood',cat='kitchen',rooms=RK,knock=3)
def f(): prism('wood_light',rrect(.42,.27,.03,4),0,.022,'xz',b=.003,holes=[circ(.013,16,.178,0)]); 
@prop('trash_can',KT,(.27,.42,.30),mass=2.2,mat='metal',cat='kitchen',rooms=RK+['bath','office'],knock=6,notes='node lid; pedal')
def f():
    lathe('plastic#17191b',[(.128,0),(.130,.004),(.130,.030),(.126,.034)],30); lathe(SS,[(.125,.032),(.125,.355)],32); lathe('plastic#17191b',[(.127,.350),(.129,.355),(.127,.366),(.118,.366)],32)
    with node('lid',(0,.366,-.120),type='hinge',axis='x',range=(0,-75)): lathe(SS,[(.126,.366),(.127,.372),(.118,.390),(.085,.406),(.03,.413),(0,.414)],32)
    box('plastic#17191b',-.05,.05,.010,.026,.115,.165,.005); box('plastic#17191b',-.03,.03,.352,.378,-.150,-.118,.004); ccyl(.13,0,.41)
