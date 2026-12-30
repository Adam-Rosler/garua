from kit import *
from parts import *
from edible import food
import goods
from props_01_lights import anchor
from props_02_street import slat
DK='paint#2a3033'; GRN='paint_aged#1f5a3a'
SF='street_furniture'; SV='street_vendors'
@prop('bus_shelter',SF,(4.0,2.6,1.6),mass=780,anchored=True,breaks=(14,'glass'),lods=4,seats=[dict(pos=[x,.46,-.38],yaw=0) for x in(-1.1,-.5,.1)],notes='open towards +z (kerb side); ad light-box on the +x end')
def f():
    zb=-.62
    for x in(-1.9,-.62,.66,1.9): box(DK,x-.04,x+.04,0,2.36,zb-.04,zb+.04,.006); cb('galv',x,0,zb,.16,.012,.16,.002); [screw('galv',x+a*.058,.012,zb+b*.058,.010,'y',hexa=True) for a in(-1,1) for b in(-1,1)]
    # roof: cantilever ribs + bowed sheet
    pr=lambda t: (2.40+.16*math.sin(t*1.9),zb-.10+t*1.55)
    for x in(-1.9,-.62,.66,1.9): P=[pr(t) for t in np.linspace(0,1,9)]; prism(DK,[(z,y) for y,z in P]+[(z,y-.10*(1-.62*i/8)) for i,(y,z) in reversed(list(enumerate(P)))],x-.028,x+.028,'zy',b=.004)
    surf('glass_tint',lambda u,v:((u-.5)*4.0,2.415+.16*np.sin(v*1.9),zb-.10+v*1.55),1,10,two=True,flip=True,mn=1)
    for t in(.02,.52,1.0): y,z=pr(t); box(DK,-2.0,2.0,y+.002,y+.030,z-.022,z+.022,.004)
    if L()<2: box('alu',-1.95,1.95,2.33,2.36,zb-.02,zb+.02,.002)
    # rear glass with frit band
    for a,b in((-1.86,-.66),(-.58,.62),(.70,1.86)):
        pane(a+.03,b-.03,.22,2.20,zb); dq('a_signs:bandwhite',((a+b)/2,1.25,zb),b-a-.06,.09,off=.0045) if False else None
        if L()<2:
            for i in range(9): dq('plastic#eceff0',(a+.10+i*(b-a-.2)/8,1.42,zb),.055,.055,rot=45,off=.0042)
        for y in(.20,2.20): box('alu',a+.02,b-.02,y-.02,y+.02,zb-.018,zb+.018,.003)
    # bench
    for i in range(4): slat('wood_cedar',-1.55,.45,(.445,-.50+i*.092),.078,.03,0)
    for x in(-1.35,.25): prism(DK,[(-.54,0),(-.48,0),(-.46,.40),(-.14,.40),(-.14,.43),(-.54,.43)],x-.02,x+.02,'zy',b=.003)
    # light box (double sided) at +x end
    with at(1.90,0,.10,ry=90):
        box(DK,-.64,.64,.18,2.12,-.09,.09,.012); box('alu',-.60,.60,.24,2.06,-.096,.096,.003)
        for s,k in((1,'em_ads:sh_neblina'),(-1,'em_ads:sh_jaloo')):
            with at(ry=0 if s>0 else 180): dq(k,(0,1.15,.0965),1.14,1.74); dq('glass_clear',(0,1.15,.102),1.18,1.80) if L()<2 else None
        for x in(-.5,.5): box(DK,x-.03,x+.03,0,.18,-.05,.05,.003)
        light((0,1.2,.2),(.95,.97,1),900,(0,0,1),'point',mat='em_ads')
    # header + route info
    box('paint#14603f',-1.0,1.0,2.43,2.62,.80,.835,.005) if False else None
    with at(-.62,0,zb+.05): sign('a_street:guia',0,1.55,0,.52,.64)
    sign('a_signs:busstop',-1.62,1.62,zb+.05,.34,.34)
    if L()<2: box('alu',-1.4,.3,2.325,2.345,-.12,-.04,.002); dq('em_cool',(-.55,2.3245,-.08),1.66,.05,'-y',off=.0006); light((-.55,2.28,-.08),(.93,.97,1),1400,(0,-1,0),'spot',140,mat='em_cool')
    cbox(-1.95,1.95,0,2.36,zb-.05,zb+.05); cbox(1.80,2.0,0,2.12,-.55,.75); cbox(-1.55,.45,0,.46,-.55,-.15); cbox(-2,2,2.34,2.6,zb-.1,.85); sup(.46,-1.5,.4,-.5,-.2)
def paper(k,x,y,z,w=.27,h=.37,rx=-10,ry=0): 
    with at(x,y,z,rx=rx,ry=ry): 
        if L()<2: box('paper#e9e6da',-w/2,w/2,-h/2,h/2,-.004,0,0)
        dq(k,(0,0,0),w,h,off=.0006)
PAP=['np_neblina','np_ole','np_dep','np_sol']; MAG=['mg_olas','mg_cocina','mg_casa','mg_tech','mg_farra','mg_moto']
def kshell(W,D,H,mat,trim):
    """municipal steel kiosk body (without front): base, posts, sides, back, hipped roof"""
    x,z=W/2,D/2; box('concrete',-x-.03,x+.03,-.02,.10,-z-.03,z+.03,.01); box('diamond_plate#8a8f90',-x+.03,x-.03,.10,.106,-z+.03,z-.03,0)
    for sx in(-1,1):
        for sz in(-1,1): box(trim,sx*x-(.07 if sx>0 else 0),sx*x+(0 if sx>0 else .07),.10,H,sz*z-(.07 if sz>0 else 0),sz*z+(0 if sz>0 else .07),.006)
        box(mat,sx*(x-.02)-.012,sx*(x-.02)+.012,.10,H,-z+.06,z-.06,.002); frame(trim,-z+.06,z-.06,.12,H-.04,-.004,.02,.05) if False else None
        with at(sx*(x-.008),0,0,ry=90*sx): frame(trim,-z+.06,z-.06,.12,H-.04,0,.022,.05); box(trim,-z+.10,z-.10,1.02,1.08,0,.022,.003)
    box(mat,-x+.05,x-.05,.10,H,-z+.008,-z+.032,.002)
    with at(0,0,-z+.008,ry=180): frame(trim,-x+.06,x-.06,.12,H-.04,0,.02,.05); box(trim,-.03,.03,.12,H-.05,0,.02,.003); dq('a_panel:vent',(-.5,H-.35,.0),.36,.16); tagtext('KUY!',.42,1.2,.0,.24,'#20222c',rot=5); dq('a_stick:fiesta',(-.55,1.35,0),.26,.37,off=.0012,rot=-3); dq('a_stick:gato',(.62,.75,0),.22,.29,off=.0014,rot=4)
    box(trim,-x-.02,x+.02,H-.02,H+.08,-z-.02,z+.02,.006); X=x+.17; Zz=z+.17; y0=H+.08; y1=H+.40
    loft(mat,[[(sx*X,y0,-sz*Zz) for sx,sz in((1,1),(1,-1),(-1,-1),(-1,1))][::-1],[(sx*X,y0+.05,-sz*Zz) for sx,sz in((1,1),(1,-1),(-1,-1),(-1,1))][::-1],[(sx*(X*.52),y1,-sz*Zz*.42) for sx,sz in((1,1),(1,-1),(-1,-1),(-1,1))][::-1]],True,True,crease=20)
    if L()<3: box(trim,-X*.52-.03,X*.52+.03,y1-.01,y1+.03,-Zz*.42-.03,Zz*.42+.03,.006)
def newsfront():
    # interior shelf + counter
    box('wood_paint#d9d2bf',-1.10,1.10,.90,.94,.30,.86,.006); box('paint_aged#1f5a3a',-1.10,1.10,.12,.90,.80,.83,.004); sup(.94,-1.05,1.05,.32,.84)
    if L()<2: 
        for s in(-1,1): frame('paint_aged#184a30',min(s*.03,s*1.08),max(s*.03,s*1.08),.16,.86,.83,.842,.045)
    for i in range(6): paper('a_press:'+MAG[i],-.90+i*.36,.52,.85,.25,.34,rx=0)
    for i in range(7): # stacks of newspapers on the counter
        k='a_press:'+PAP[i%4]; x=-.90+i*.30; h=.02+.05*rnd(); 
        if i in(3,4): continue
        box('paper#ded9c8',x-.13,x+.13,.94,.94+h,.48,.83,.001); dq(k,(x,.94+h,.655),.26,.35,'+y')
    # candy trays
    if L()<2:
        for i in range(8): x=-.16+.055*(i%4)*1.9; z=.50+.15*(i//4); goods.STOCK['food'][('choco','gelat','gall','te')[i%4]][0](x,.94,z,ry=0) if i%4<2 else cb('a_food' if False else 'plastic_gloss'+('#e2572a','#f2c21a','#2a8f5a','#c22a6a')[i%4],x,.94,z,.08,.05,.11,.004)
    # back shelves
    for y in(1.18,1.46,1.74): box('wood_paint#cfc8b4',-1.1,1.1,y-.02,y,-.80,-.52,.002); goods.row('food',['cereal','papi','choco','chifle','te','gall','camote','avena'],-1.06,1.06,y,-.53,.22,.25,back=False)
    # hanging strings with papers under the lintel
    cyl('galv',.006,-1.08,1.08,2.03,.80,axis='x',s=6)
    for i in range(7):
        x=-.92+i*.307; paper('a_press:'+(PAP+MAG)[(i*3)%10],x,1.83,.80,.24,.33,rx=0); 
        if L()==0: [box('plastic#d8343a' if (i+j)%2 else 'plastic#2f7fd0',x+j*.08-.006,x+j*.08+.006,1.985,2.04,.792,.812,.002) for j in(-1,1)]
    # chips strip
    if L()<2:
        for i in range(5): goods.pouch('a_food:'+('papi','chifle','camote')[i%3],-1.0,1.70-i*.165,.62,.13,.17,.045,ry=62)
def kiosk(pid,closed=False,**kw):
    @prop(pid,SV,(2.4,2.6,1.8),mass=900,anchored=True,breaks=(16,'metal'),lods=4,**kw)
    def f():
        kshell(2.4,1.8,2.18,GRN,'paint_aged#17452d'); 
        with at(0,2.27,.925): dq('a_stick:kiosko',(0,0,0),2.0,.20) if False else None
        with at(0,2.135,.915): box('paint_aged#17452d',-1.1,1.1,-.11,.11,0,.03,.004); dq('a_stick:kiosko',(0,0,.03),1.62,.20)
        if closed:
            box(GRN,-1.13,1.13,.12,2.04,.82,.835,.002)
            n=(38,20,1,1)[L()]
            for i in range(n):
                y=1.0+i*1.03/n; 
                if L()<2: prism(GRN,[(.835,y),(.835+.012,y+.006),(.835+.012,y+1.03/n-.006),(.835,y+1.03/n)],-1.10,1.10,'zy',b=0)
            for i in range(3): frame(GRN,-1.10+i*.735,-1.10+i*.735+.73,.14,.98,.835,.855,.05)
            for x in(-.5,.5): 
                if L()<2: box('brass',x-.025,x+.025,1.03,1.075,.85,.872,.004); tube('chrome',[(x-.014,1.075,.861),(x-.014,1.10,.861),(x+.014,1.10,.861),(x+.014,1.075,.861)],.004,6,fil=.012)
            tagtext('NBLNA',.45,1.42,.848,.26,'#8a2aa0',rot=-4); dq('a_stick:fiesta',(-.72,1.45,.85),.30,.43,rot=3); dq('a_stick:gasf1',(-.3,.62,.856),.24,.155,rot=-4); dq('a_stick:gasf2',(.62,.50,.856),.24,.13,rot=3)
            cbox(-1.2,1.2,0,2.58,-.9,.9)
        else:
            newsfront()
            for s in(-1,1):   # folded-out doors with magazine racks
                with node('door_'+('l' if s<0 else 'r'),(s*1.15,.12,.88),type='hinge',axis='y',range=(-150,0) if s>0 else (0,150)):
                    with at(s*1.17,0,.90,ry=s*28):
                        x0,x1=(0,.62) if s>0 else (-.62,0); box(GRN,x0,x1,.14,2.02,-.014,.0,.002); frame('paint_aged#17452d',x0,x1,.14,2.02,0,.018,.04)
                        for r in range(4):
                            y=1.72-r*.42
                            for c in range(2): paper('a_press:'+(MAG+PAP)[(r*2+c+(0 if s>0 else 5))%10],(x0+x1)/2+(-.145+c*.29),y,.03,.25,.345,rx=-5)
                            if L()<2: cyl('galv',.004,x0+.05,x1-.05,y-.15,.05,axis='x',s=5)
            cbox(-1.2,1.2,0,2.58,-.9,.88); light((0,2.0,.3),(1,.9,.72),900,(0,-1,.2),'spot',150,mat='em_warm'); bulb(0,2.0,.35,.03) if L()<2 else None
kiosk('kiosk_newspaper',notes='open; doors folded outwards'); kiosk('kiosk_newspaper_closed',True,variantOf='kiosk_newspaper',notes='shutter down (night)')
@prop('kiosk_snack',SV,(2.4,2.6,1.8),mass=900,anchored=True,breaks=(16,'metal'),lods=4)
def f():
    Y='paint_aged#e3a81d'; R_='paint_aged#8c1f18'; kshell(2.4,1.8,2.18,Y,R_); box('paint_aged#e9e2cf',-1.10,1.10,.12,1.0,.80,.83,.004); box('steel_brushed',-1.13,1.13,1.0,1.04,.28,.94,.006); sup(1.04,-1.1,1.1,.3,.92)
    with at(0,2.135,.915): box(R_,-1.1,1.1,-.11,.11,0,.03,.004); dq('a_stick:snack',(0,0,.03),1.62,.20)
    awning(['canvas#c9302a','canvas#f4f0e4'],-1.16,1.16,2.02,.93,.62,.24)
    for x,k in((-.70,'v0'),(.0,'v1'),(.70,'v2')): pass
    dq('a_drinks:w_lucuma' if False else 'a_street:sombrilla',(-.62,.56,.83),.84,.26,off=.001); dq('a_street:menu_emol',(.55,.56,.83),.44,.56,off=.001)
    for y in(1.30,1.58,1.86): box('wood_paint#e8e2d0',-1.1,.35,y-.02,y,-.80,-.50,.002)
    goods.row('food',['papi','chifle','camote','papi'],-1.06,.33,1.30,-.52,.22,.25,back=False); goods.row('food',['cereal','choco','gall','te','sopa'],-1.06,.33,1.58,-.52,.22,.25,back=False); goods.row('drinks',['lucuma_b','chicha_b','jugo','agua'],-1.06,.33,1.86,-.52,.22,.33,back=False)
    # small fridge at the back right
    box('paint#c22a1c',.45,1.08,.12,1.92,-.82,-.30,.01); frame('plastic#1c1f20',.50,1.03,.30,1.74,-.30,-.275,.03); dq('em_cool',(.765,1.02,-.298),.48,1.36,off=-.03) if False else None
    if L()<2: 
        for i,y in enumerate((.42,.74,1.06,1.38)): goods.row('drinks',[('agua','iso'),('lucuma_b','chicha_b'),('lucuma','chicha','voltaje'),('garza_l','garza_n')][i],.54,1.0,y,-.297,.1,.32,back=False)
    pane(.53,1.0,.33,1.71,-.27)
    # counter: glass candy box, napkins, fruit
    pbox_=lambda *a: None; frame('alu',-1.02,-.42,1.04,1.30,.80,.815,.012); pane(-1.01,-.43,1.05,1.29,.807); pane_y(1.30,-1.02,-.42,.42,.815,edge='alu'); pane_x(-1.02,1.05,1.30,.42,.80); pane_x(-.42,1.05,1.30,.42,.80)
    if L()<2: 
        for i in range(10): cb('plastic_gloss'+('#c22a6a','#f2c21a','#2a8f5a','#e2572a','#2a5fb0')[i%5],-.96+(i%5)*.12,1.04,.52+(i//5)*.17,.10,.05,.13,.005)
    [food('croissant',.0+i*.10,1.055,.62+(i%2)*.1,.8,ry=30+i*40) for i in range(4)] if L()<2 else None; box('steel_brushed',-.10,.42,1.04,1.055,.50,.84,.004)
    heap('orange' if False else 'lemon',.62,1.02,.50,.84,1.05,1.05,2.0,tint='#ffb04a',sc=(1.1,.85,1.1)); 
    if L()<2: crate(.82,1.04,.67,.46,.07,.38,n=1)
    bulb(-.2,1.96,.30,.03) if L()<2 else None; light((-.2,1.9,.3),(1,.88,.68),900,(0,-1,.2),'spot',150,mat='em_warm'); cbox(-1.2,1.2,0,2.58,-.9,.94)
def spoked(r,x,y,z,axis='x',tyre='rubber',n=24,w=.035):
    with at(x,y,z,ry=0 if axis=='x' else 90):
        k=seg(34,10); th=np.linspace(0,2*PI,k,endpoint=False); tube(tyre,np.c_[np.zeros(k),(r-w/2)*np.cos(th),(r-w/2)*np.sin(th)],w/2,8,closed=True,g=False); tube('galv',np.c_[np.zeros(k),(r-w*1.15)*np.cos(th),(r-w*1.15)*np.sin(th)],w*.30,5,closed=True,g=False); cyl('galv',.022,-.035,.035,0,0,axis='x',s=10)
        if L()<2:
            for i in range(n if L()==0 else n//2): a=2*PI*i/(n if L()==0 else n//2); s=1 if i%2 else -1; rod('chrome',(s*.026,.02*math.cos(a+.6*s),.02*math.sin(a+.6*s)),(0,(r-w*1.15)*math.cos(a),(r-w*1.15)*math.sin(a)),.0013,3,caps=False)

def jar(x,y,z,h,r,col): lathe('glass_clear',[(0,0),(r,0),(r,h*.72),(r*.55,h*.86),(r*.55,h*.95)],16,x,y,z); lathe('plastic_gloss'+col,[(0,.004),(r*.93,.004),(r*.93,h*.66),(0,h*.66)],14,x,y,z,g=False); cyl('metal_dark',r*.60,y+h*.94,y+h,x,z,s=12)
@prop('cart_emoliente',SV,(1.55,2.15,.85),mass=140,mat='metal',breaks=(9,'metal'),knock=600,lods=4,notes='push cart; vendor stands at -z')
def f():
    Y='paint_aged#e9b21f'; S_='steel_brushed'
    box(Y,-.66,.66,.36,.92,-.32,.32,.008); box(S_,-.70,.70,.92,.955,-.37,.37,.006); sup(.955,-.68,.68,-.35,.35); dq('a_stick:emoliente',(0,.64,.32),1.02,.34); frame('paint_aged#8c1f18',-.655,.655,.365,.915,.32,.332,.03)
    with at(ry=180): doorf(Y,-.60,0,.40,.88,.32,'l',.014,h='knob'); doorf(Y,.0,.60,.40,.88,.32,'r',.014,h='knob')
    for s in(-1,1): 
        with at(s*.66,.64,0,ry=s*90): dq('a_street:menu_emol' if s>0 else 'a_stick:fruta',(0,0,0),.42 if s>0 else .56,.50 if s>0 else .17,off=.001)
    for s in(-1,1): spoked(.30,s*.73,.30,.06,n=20); 
    cyl('galv',.012,-.76,.76,.30,.06,axis='x',s=8); tube('galv',[(-.60,.36,-.28),(-.60,.02,-.28)],.014,8); tube('galv',[(.60,.36,-.28),(.60,.02,-.28)],.014,8)
    tube('galv',[(-.62,.80,-.32),(-.62,.86,-.62),(.62,.86,-.62),(.62,.80,-.32)],.014,10,fil=.08)
    for sx in(-1,1):
        for sz in(-1,1): box('galv',sx*.66-.012,sx*.66+.012,.955,1.90,sz*.32-.012,sz*.32+.012,.002)
    prism(Y,[(-.46,1.90),(.46,1.90),(.46,1.93),(0,2.13),(-.46,1.93)],-.78,.78,'zy',b=.004)
    for s in(-1,1): 
        with at(0,1.86,s*.46,ry=0 if s>0 else 180): box('paint_aged#8c1f18',-.78,.78,-.09,.07,-.012,0,.002); dq('a_stick:emoliente',(0,-.01,0),.40,.135)
    # hot plate box with big pots
    for x,r,h in((-.40,.135,.30),(-.08,.12,.26)):
        lathe(S_,[(0,0),(r,0),(r+.004,.006),(r+.004,h),(r+.010,h+.004),(r+.004,h+.008)],24,x,.955,-.10); lathe(S_,[(r+.006,h+.006),(r*.7,h+.030),(.02,h+.040),(.018,h+.055),(.024,h+.066),(0,h+.070)],24,x,.955,-.10)
        for s in(-1,1): tube(S_,[(x+s*r,.955+h*.75,-.13),(x+s*(r+.035),.955+h*.75,-.13),(x+s*(r+.035),.955+h*.75,-.07),(x+s*r,.955+h*.75,-.07)],.005,6,fil=.012) if L()<2 else None
        cyl('brass',.010,.0,.05,x,1.00,axis='z',s=8) if False else None
        if L()<2: cyl('brass',.009,.03,.09,x,.995,axis='z',s=8); cyl('plastic#111',.012,.075,.085,x,1.015,axis='z',s=8)
    for i,c in enumerate(('#8a3a12','#b5651d','#3a7a2a','#c22a3a','#d9b24a','#6a2a4a','#e0862a')): jar(.16+(i%4)*.135,.955,-.22+(i//4)*.17,.25,.045,c)
    if L()<2:
        for i in range(3):    # stacked glasses / cups
            for j in range(4 if L()==0 else 1): lathe('plastic#f2f0e8' if i else 'glass_clear',[(.024,0),(.034,.085),(.032,.085),(.022,.004),(0,.004)],12,.20+i*.095,.955+j*(.024 if i else .088),.20)
        heap('lime',-.60,-.30,.12,.30,.965,.8,1.9); box('wood_oak',-.24,.06,.955,.972,.12,.32,.004); food('avocado',-.14,.972,.21,.95,rx=80); food('bun',-.02,.972,.24,.9)
        tube('plastic#151515',[(.0,1.90,0),(0,1.66,0)],.003,5); bulb(0,1.60,0,.032)
    light((0,1.55,0),(1,.82,.55),700,(0,-1,0),'point',mat='em_warm'); cbox(-.72,.72,0,1.0,-.38,.38); cbox(-.75,.75,1.88,2.12,-.46,.46)
def trike(B,tub=True):
    """cargo tricycle: load area z .08..1.12, saddle at -z"""
    z0,z1=.08,1.12
    if tub:
        box(B,-.52,.52,.50,.52,z0,z1,.002)
        for s in(-1,1): box(B,s*.52-.012,s*.52+.012,.50,.82,z0,z1,.003); box('wood_paint#e3b022',s*.535-.008,s*.535+.008,.60,.72,z0+.03,z1-.03,.002)
        for z in(z0,z1): box(B,-.52,.52,.50,.82,z-.012,z+.012,.003)
    for s in(-1,1): spoked(.33,s*.60,.33,.62,n=28); 
    tube('galv',[(-.62,.33,.62),(.62,.33,.62)],.013,8); [tube(B,[(s*.40,.50,.62),(s*.40,.33,.62)],.014,6) for s in(-1,1)]
    spoked(.33,0,.33,-.92,n=28); F_=B; seat=(0,.92,-.66); bb=(0,.33,-.42)
    for s in(-1,1): tube(F_,[(s*.045,.33,-.92),(s*.04,.33,-.45)],.009,8); tube(F_,[(s*.045,.33,-.92),(s*.02,.80,-.63)],.008,8)
    tube(F_,[bb,(0,.80,-.63)],.015,10); tube(F_,[bb,(0,.52,.10)],.017,10); tube(F_,[(0,.76,-.60),(0,.58,.10)],.015,10); cyl('chrome',.012,.78,.93,0,-.645,s=10); 
    sdf('leather#2a2018',S.u(S.ell((0,.945,-.70),(.10,.035,.12)),S.cap((0,.95,-.66),(0,.945,-.50),.05,.022),k=.05),(-.15,.88,-.86),(.15,1.02,-.44),.012,500,key='sad')
    cyl('steel_brushed',.085,-.012,-.004,.33,-.42,axis='x',s=20) if L()<2 else None; cyl('steel_brushed',.035,-.012,-.004,.33,-.92,axis='x',s=14) if L()<2 else None
    if L()<2: 
        for s in(-1,1): d=s*.15; tube('chrome',[(s*.02,.33,-.42),(s*.055,.33,-.42),(s*.055,.33+d,-.42+.05*s)],.008,6); box('rubber',s*.055,s*.055+s*.09,.33+d-.012,.33+d+.012,-.42+.05*s-.035,-.42+.05*s+.035,.004)
        for y in(.415,.245): rod('metal_dark',(-.008,.33+(y-.33)*.41,-.92),(-.008,y,-.42),.004,4)
    tube('chrome',[(-.44,.98,-.02),(-.40,1.0,.08),(.40,1.0,.08),(.44,.98,-.02)],.013,10,fil=.06); [cyl('rubber',.017,-.10,.02,s*.44,.98,axis='z',s=8) for s in(-1,1)]; [tube(B,[(s*.30,.82,.08),(s*.30,1.0,.08)],.012,8) for s in(-1,1)]
@prop('cart_fruit',SV,(1.35,2.35,2.45),mass=120,mat='metal',breaks=(10,'wood'),knock=520,lods=4,notes='cargo tricycle (triciclo) loaded with fruit; handlebar box at +z, saddle at -z')
def f():
    B='paint_aged#1f5f9a'; trike(B); dq('a_stick:fruta',(0,.66,1.132),.92,.276,off=.001)
    # umbrella
    with at(.0,0,.60): umbrella(['canvas#c9302a','canvas#f1ece0','canvas#1f7a4a','canvas#f1ece0'],1.02,1.95,8,.36,.12,y0=.52)
    # crates of fruit in 2 x 3
    fr=[('orange','lemon'),('banana','avocado'),('apple','lime')]
    for r in range(3):
        for c in range(2):
            x=-.25+c*.50; z=.25+r*.335; y=.62+.06*(2-r); crate(x,y,z,.48,.13,.32,n=2); box('wood_ext',x-.20,x+.20,.52,y,z-.13,z+.13,0) if L()<2 else None; k=fr[r][c]; a=(x-.215,x+.215,z-.135,z+.135)
            if k=='orange': heap('lemon',*a,y+.085,1.12,1.7,tint='#ffa23a',sc=(1.12,.82,1.12))
            elif k=='banana':
                for i in range(6 if L()<2 else 2): food('banana',x-.15+(i%3)*.15,y+.03+(i//3)*.05,z-.03+(i//3)*.05,.95 if L()<2 else 1.4,ry=180+rnd(-15,15),rx=-32,L=1)
            elif k=='avocado': heap(k,*a,y+.07,1.0,1.8)
            else: heap(k,*a,y+.085,1.0 if k=='apple' else .95,1.8)
    for (x,z,k) in((-.25,1.09,'precio2'),(.25,1.09,'precios_fruta')): 
        rod('wood_pine',(x,.76,z),(x,1.02,z+.03),.004,4) if L()<2 else None
        with at(x,1.02,z+.035,rx=-10): box('cardboard',-.09,.09,-.06,.06,-.003,0,0); dq('a_street:'+k,(0,0,0),.18,.12)
    cbox(-.55,.55,0,.95,.05,1.15); cbox(-.12,.12,0,1.0,-1.25,.05)
@prop('cart_churros',SV,(1.35,2.1,.75),mass=110,mat='metal',breaks=(9,'glass'),knock=480,lods=4)
def f():
    R_='paint_aged#b3211b'; S_='steel_brushed'; box(R_,-.60,.60,.34,.90,-.32,.32,.008); box(S_,-.64,.64,.90,.93,-.35,.35,.005); sup(.93,-.62,.62,-.33,.33); dq('a_stick:churros',(0,.62,.32),1.02,.34); frame('paint_aged#f0ddb0',-.595,.595,.345,.895,.32,.332,.028)
    for s in(-1,1): spoked(.27,s*.68,.27,.0,n=18); tube('galv',[(s*.54,.34,.26),(s*.54,.0,.26)],.014,8)
    cyl('galv',.012,-.71,.71,.27,0,axis='x',s=8); tube('galv',[(-.56,.80,-.32),(-.56,.88,-.56),(.56,.88,-.56),(.56,.80,-.32)],.014,10,fil=.08)
    # glass display
    for x in(-.62,.10): 
        for z in(-.30,.30): box('alu',x-.012,x+.012,.93,1.50,z-.012,z+.012,.002)
    for y in(.945,1.49): 
        for z in(-.30,.30): box('alu',-.62,.10,y-.012,y+.012,z-.012,z+.012,.002)
        for x in(-.62,.10): box('alu',x-.012,x+.012,y-.012,y+.012,-.30,.30,.002)
    pane(-.61,.09,.96,1.48,.30); pane_x(-.62,.96,1.48,-.29,.29); pane_x(.10,.96,1.48,-.29,.29); pane_y(1.505,-.63,.11,-.31,.31)
    pane_y(1.22,-.60,.08,-.26,.22,edge='alu')
    n=12 if L()<2 else 5
    for lv,y in((0,.955),(1,1.228)):
        box(S_,-.56,.04,y-.004,y+.004,-.22,.20,.003)
        for r in range(2 if lv==0 else 1):
            for i in range(n):
                x=-.53+i*.55/(n-1); a=rnd(-4,4)
                with at(x,y+.020+r*.030,-.01,ry=a): churro((0,0,-.17),(0,0,.17),.0145*(12/n if L()>1 else 1))
    # fryer + dough press
    lathe(S_,[(0,0),(.17,0),(.18,.01),(.19,.11),(.205,.115),(.20,.12),(.185,.118)],26,.38,.93,.02); cyl('plastic_gloss#8a5a10',.18,1.02,1.024,.38,.02,s=22,b=0) if False else lathe('lacquer#7a4a0a',[(.184,1.03),(0,1.031)],22,.38,0,.02)
    cyl(S_,.045,1.32,1.62,.38,.02,s=18); cyl(S_,.018,1.25,1.32,.38,.02,s=10); tube(S_,[(.38,1.62,.02),(.38,1.76,.02)],.009,8); tube(S_,[(.28,1.76,.02),(.48,1.76,.02)],.008,8); [cyl('plastic#111',.012,min(x,x+.03),max(x,x+.03),1.76,.02,axis='x',s=8) for x in(.26,.47)]; tube('galv',[(.60,.93,-.20),(.60,1.46,-.20),(.38,1.46,-.03)],.011,8,fil=.05)
    if L()<2: [jar(.20+i*.11,.93,-.24,.17,.042,c) for i,c in enumerate(('#f1e3b0','#5a2a10','#c9862a','#f0ece4'))]
    for s in(-1,1): 
        for z in(-.32,.32): box('galv',s*.62-.010,s*.62+.010,.93,1.86,z-.010,z+.010,.002) if L()<3 else None
    awning(['canvas#b3211b','canvas#f4ecd6'],-.68,.68,1.98,-.36,.74,.14,.12,arms=None,w=.17); box('galv',-.64,.64,1.85,1.87,.30,.32,.002); box('galv',-.64,.64,1.96,1.98,-.33,-.31,.002); bulb(-.25,1.62,.0,.03) if L()<2 else None; light((-.25,1.56,0),(1,.84,.58),700,(0,-1,0),'point',mat='em_warm')
    cbox(-.64,.64,0,.93,-.35,.35); cbox(-.63,.11,.93,1.51,-.31,.31)
def churro(p0,p1,r,mat='crust#ffd9a8'):
    p0=np.array(p0,float);p1=np.array(p1,float); k=8 if L()==0 else 4; n=10; sec=[(r*(1 if i%2 else .74)*math.cos(2*PI*i/(2*k)),r*(1 if i%2 else .74)*math.sin(2*PI*i/(2*k))) for i in range(2*k)] if L()<2 else None; tube(mat,[p0,p1],r,5,sec=sec,crease=20,g=False)
@prop('guard_booth',SF,(1.1,2.3,1.1),mass=190,mat='plastic',anchored=True,breaks=(9,'plastic'),lods=4)
def f():
    W='paint_aged#e9ebe8'; B='paint_aged#1f4f86'; h=.50; box('concrete',-.57,.57,-.03,.06,-.57,.57,.01)
    prism(W,rrect(1.06,1.06,.10,4),.06,.70,'xz',b=.004,holes=[rrect(1.0,1.0,.08,3)]); box('diamond_plate*0.6',-.50,.50,.06,.066,-.50,.50,0)      # hollow: floor, stool and shelf are seen through the panes
    for sx in(-1,1):
        for sz in(-1,1): prism(W,rrect(.10,.10,.045,3,sx*.48,sz*.48),.98,2.06,'xz',b=0)
    prism(B,rrect(1.075,1.075,.105,4),.70,.98,'xz',b=.006,holes=[rrect(1.0,1.0,.08,3)]); box('plastic#24282a',-.46,.46,.965,.985,-.46,.46,0) if False else None
    for ry in(0,90,180,270):
        with at(ry=ry): 
            frame('alu',-.44,.44,1.0,1.98,.505,.525,.028); pane(-.42,.42,1.02,1.96,.515,mat='glass_tint' if ry==180 else 'glass_clear')
            if ry in(0,180): box('alu',-.012,.012,1.0,1.98,.508,.528,.002)
            dq('a_stick:vigilancia',(0,.84,.5376),.56,.17)
    loft(W,[[(x,2.06,-z) for x,z in rrect(1.16,1.16,.12,4)],[(x,2.11,-z) for x,z in rrect(1.24,1.24,.14,4)],[(x,2.15,-z) for x,z in rrect(1.22,1.22,.14,4)],[(x,2.27,-z) for x,z in rrect(.5,.5,.12,4)]],True,True,crease=35); 
    with node('door',(-.44,.08,-.53),type='hinge',axis='y',range=(0,100)): 
        with at(0,0,0,ry=180): box(W,-.42,.42,.09,.68,.525,.54,.004); box('chrome',.32,.36,.86,.90,.54,.56,.003); bar('chrome',.34,.80,.545,.12,True)
    # stool + shelf inside
    if L()<3: box('wood_paint#c8c0ae',-.45,.45,.99,1.01,.20,.47,.002); cyl('metal_dark',.02,.06,.70,0,-.10,s=10); cyl('leather#1a1a1a',.17,.70,.75,0,-.10,s=20,b=.015)
    if L()<2: can('a_food:w_cafe',.30,1.01,.33) if False else goods.STOCK['drinks']['agua'][0](.30,1.01,.33); box('plastic#17191a',-.28,-.22,1.01,1.13,.30,.34,.006); tube('plastic#17191a',[(-.265,1.13,.32),(-.265,1.24,.32)],.004,5)
    light((0,1.98,0),(1,.95,.86),500,(0,-1,0),'point',mat='em_cool'); 
    if L()<2: box('em_cool',-.20,.20,2.045,2.058,-.03,.03,.002)
    cbox(-.55,.55,0,2.27,-.55,.55)
@prop('atm_outdoor',SF,(.95,2.35,.85),mass=780,anchored=True,breaks=(8,'metal'),lods=4,cat='street')
def f():
    T_='paint#0e4a4a'; G_='paint#d8dbd9'; box('concrete',-.50,.50,-.02,.05,-.42,.42,.01); box(T_,-.46,.46,.05,2.20,-.40,.12,.02); 
    prism(T_,[(.12,2.02),(.42,2.06),(.42,2.18),(.12,2.20)],-.46,.46,'zy',b=.008); prism(T_,[(.12,.05),(.36,.05),(.36,.80),(.12,.80)],-.46,.46,'zy',b=.01)
    for s in(-1,1): prism(T_,[(.10,.80),(.36,.80),(.30,1.05),(.18,1.60),(.30,2.04),(.10,2.04)],s*.45-.012,s*.45+.012,'zy',b=.004)
    # fascia
    prism(G_,[(.10,.98),(.33,.80),(.33,.98),(.19,1.05),(.14,1.55),(.10,1.55)],-.42,.42,'zy',b=.006)
    with at(0,1.30,.166,rx=-5.7): frame('plastic#1b1e20',-.21,.21,-.165,.165,-.004,.016,.03); dq('em_screen:atm',(0,0,.004),.37,.28); [box('steel_brushed',s*.245-.022,s*.245+.022,-.10+i*.065-.015,-.10+i*.065+.015,0,.012,.003) for s in(-1,1) for i in range(4)] if L()<2 else None
    with at(0,1.018,.268,rx=-63): box('plastic#2a2e30',-.15,.15,-.075,.075,-.01,.006,.004); dq('a_panel:keypad',(-.02,0,.0062),.13,.15); 
    if L()<2:
        with at(.30,1.12,.185,rx=-8): box('plastic#1b1e20',-.05,.05,-.03,.03,0,.025,.006); box('em_led_green',-.032,.032,-.004,.004,.024,.0262,.001)
        with at(-.30,1.12,.185,rx=-8): box('plastic#1b1e20',-.05,.05,-.02,.02,0,.018,.004)
        box('steel_brushed',-.19,.19,.90,.935,.325,.345,.004); box('plastic#0c0d0e',-.17,.17,.908,.927,.34,.3465,0)
        with at(.34,1.40,.150,rx=-5.7): dq('a_panel:serial',(0,-.2,0),.09,.045)
        cyl('glass_tint',.03,1.985,2.0,.32,.30,s=12)
    with at(0,2.12,.421): dq('em_sign:tumi',(0,0,0),.62,.115,off=.002)
    dq('a_stick:tumi',(0,.45,.36),.66,.18,off=.0014); box('em_cool',-.34,.34,2.045,2.058,.22,.30,.003); light((0,2.02,.28),(.95,.98,1),900,(0,-1,.2),'spot',130,mat='em_cool'); light((0,1.3,.3),(.6,.95,.95),80,(0,0,1),'point',mat='em_screen')
    with at(ry=180): frame('paint#0b3d3d',-.40,.40,.20,2.0,.40,.415,.02); cyl('chrome',.018,.415,.43,.30,1.1,axis='z',s=12); dq('a_panel:vent',(0,.42,.401),.5,.16)
    cbox(-.46,.46,0,2.2,-.40,.34)
@prop('parking_meter',SF,(.32,1.55,.24),mass=42,anchored=True,breaks=(3,'metal'))
def f():
    cb('galv',0,0,0,.24,.012,.20,.002); [screw('galv',sx*.09,.012,sz*.07,.010,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]; box('paint#33424c',-.055,.055,.012,.86,-.05,.05,.012); prism('paint#1f3f66',rrect(.30,.70,.06,4,0,1.19),-.10,.10,b=.012); dq('a_panel:meterface',(0,1.21,.10),.225,.33,off=.0006)
    frame('plastic#101214',-.092,.092,1.365,1.445,.099,.108,.008); box('steel_brushed',-.075,-.005,1.135,1.175,.10,.110,.003) if L()<2 else None; box('steel_brushed',-.07,.07,.89,.965,.10,.112,.005); box('plastic#0c0d0e',-.055,.055,.90,.955,.1122,.113,0)
    prism('paint#1f3f66',[(-.11,1.53),(.11,1.53),(.11,1.545),(-.11,1.56)],-.14,.14,'zy',b=.003); dq('glass_tint' if False else 'plastic_gloss#0a1020',(0,1.5605,.0),.22,.18,(0,1,.07),uy=(0,.0,-1),off=.0004)
    dq('a_signs:noparking' if False else 'a_panel:serial',(0,.70,.05),.07,.05,off=.0006); ccyl(.10,0,1.0); cbox(-.15,.15,.84,1.54,-.1,.1)
@prop('parking_barrier',SF,(3.6,1.15,.42),mass=95,anchored=True,breaks=(4,'metal'),lods=4,notes='cabinet at -x end; arm node rotates about z (0 = closed, 85 = open)')
def f():
    X=-1.62; O='paint#e8871a'; box('concrete',X-.22,X+.22,-.02,.05,-.21,.21,.008); box(O,X-.17,X+.17,.05,1.02,-.15,.15,.016); prism('paint#e6e6e2',rrect(.38,.34,.03,2),1.02,1.06,'xz',b=.008,o=(X,0,0)); 
    with at(X,0,0): 
        dq('a_panel:serial',(0,.80,.15),.14,.09,off=.0006); frame('paint#b8640c',-.14,.14,.12,.70,.15,.158,.012) if L()<2 else None; cyl('chrome',.012,.158,.166,.10,.45,axis='z',s=10) if L()<2 else None; dq('a_panel:volt',(0,.55,.15),.12,.11,off=.0008); cyl('em_led_amber',.032,1.06,1.10,0,-.05,s=14,b=.012)
    with node('arm',(X,.90,.18),type='hinge',axis='z',range=(0,85)):
        cyl('metal_dark',.05,.13,.20,X,.90,axis='z',s=18); box('metal_dark',X-.20,X+.16,.86,.94,.185,.215,.005); box('iron_cast',X-.34,X-.16,.835,.965,.175,.225,.008)
        prism('paint#f2f2ee',rrect(.075,.10,.018,2,.20+0,.90),X+.1,1.80,'zy',b=.004); n=8
        for i in range(n):
            a=X+.16+i*(1.80-X-.16)/n; w=(1.80-X-.16)/n*.5
            for s in(1,-1): dq('paint#c8201a',(a+w/2,.90,.20+s*.0375),w,.098,'+z' if s>0 else '-z',off=.0008)
        if L()<2: box('rubber',X+.16,1.79,.838,.852,.185,.215,.003); [box('em_led_red',a_-.012,a_+.012,.948,.958,.19,.21,.002) for a_ in(-.6,.6,1.7)]; cyl('reflect' if False else 'plastic_gloss#c8201a',.03,.236,.242,1.70,.90,axis='z',s=16)
    cbox(X-.19,X+.19,0,1.06,-.17,.17); cbox(X+.1,1.8,.84,.96,.15,.25)
    # rest post
    box('paint#33383a',1.70,1.76,.05,.80,.165,.235,.004); prism('paint#33383a',[(.13,.94),(.13,.80),(.27,.80),(.27,.94),(.255,.94),(.255,.835),(.145,.835),(.145,.94)],1.69,1.77,'zy',b=.002); box('paint#33383a',1.64,1.82,0,.05,.11,.29,.005)
@prop('traffic_cone','street_small',(.38,.72,.38),mass=3.4,mat='plastic',knock=9,breaks=(3,'plastic'))
def f():
    O='plastic_aged#f0571a'; prism('rubber*1.6',rrect(.38,.38,.05,3),0,.028,'xz',b=.008); lathe(O,[(.165,.026),(.158,.040),(.138,.048),(.135,.06),(.034,.70),(.030,.715),(.022,.717),(.020,.70),(.10,.10)],28)
    for a,b in((.27,.40),(.48,.56)): r=lambda y:.135-.101*(y-.06)/.64; lathe('plastic_gloss#f4f4f0',[(r(a)+.0015,a),(r(b)+.0015,b)],28,g=False)
    ccyl(.12,0,.70)
@prop('barrier_water','street_small',(1.2,.8,.46),mass=14,mat='plastic',knock=30,breaks=(4,'plastic'),tint=dict(material='plastic_aged',palette=['#e8561a','#f2f2ee']))
def f():
    O='plastic_aged#e8561a'; P=[(-.22,.06),(-.22,.17),(-.13,.29),(-.10,.72),(-.075,.78),(.075,.78),(.10,.72),(.13,.29),(.22,.17),(.22,.06)]
    prism(O,P,-.56,.56,'zy',b=.02,crease=50); 
    for x in(-.40,.40): box(O,x-.13,x+.13,0,.075,-.21,.21,.012)
    for x in(-.30,0,.30): [prism('plastic_aged#b8400f' if False else O,[(s*.10,.70),(s*.128,.66),(s*.15,.32),(s*.125,.29)],x-.045,x+.045,'zy',b=.006) for s in(-1,1)] if L()<2 else None
    cyl(O,.05,.12,.70,.565,0,s=14); [box(O,-.60,-.55,y,y+.09,-.06,.06,.008) for y in(.18,.42,.62)]; cyl('plastic#1a1a1a',.032,.78,.80,.30,0,s=14); [dq('a_signs:hazard',(0,.50,s*.119),.62,.10,(0,.06,s),off=.004) for s in(-1,1)]; cbox(-.6,.6,0,.79,-.2,.2)
@prop('construction_fence','street_small',(3.4,2.0,.6),mass=38,knock=150,breaks=(4,'metal'),lods=4,notes='chainable: posts at x=+-1.7')
def f():
    G_='galv'; [tube(G_,[(x,.02,0),(x,1.98,0)],.020,10) for x in(-1.68,1.68)]; [tube(G_,[(-1.68,y,0),(1.68,y,0)],.014,8) for y in(.14,1.96)]; tube(G_,[(0,.14,0),(0,1.96,0)],.012,8)
    w=3.34; h=1.80; 
    for s in(1,-1): emit('mesh_wire',[(-w/2,.15,.0),(w/2,.15,0),(w/2,.15+h,0),(-w/2,.15+h,0)] if s>0 else [(w/2,.15,0),(-w/2,.15,0),(-w/2,.15+h,0),(w/2,.15+h,0)],[(0,0,s)]*4,np.array([(0,0),(w,0),(w,-h),(0,-h)])*.5,[(0,1,2),(0,2,3)]) if s>0 else None
    for x in(-1.68,1.68): prism('concrete',[(-.30,0),(.30,0),(.27,.12),(-.27,.12)],x-.11,x+.11,'zy',b=.012)
    box('plastic#e8e8e4',.35,1.15,.92,1.46,.012,.018,.001); dq('a_street:obra',(.75,1.19,.018),.78,.52); 
    dq('a_street:cinta',(-.9,1.02,.012),1.5,.075,rot=-2,off=.004) if L()<3 else None; cbox(-1.7,1.7,0,2,-.03,.03); [cbox(x-.11,x+.11,0,.12,-.3,.3) for x in(-1.68,1.68)]
@prop('scaffold_module','street_small',(2.4,2.05,1.0),mass=78,anchored=True,breaks=(8,'metal'),lods=4,notes='stackable in y every 2.0 m, in x every 2.4 m; plank deck at y=1.98')
def f():
    G_='galv'; r=.024
    for x in(-1.18,1.18):
        for z in(-.45,.45): tube(G_,[(x,.10,z),(x,2.0,z)],r,12); cyl('galv',.017,.02,.12,x,z,s=10); box('galv',x-.07,x+.07,0,.008,z-.07,z+.07,.001); cyl('paint_aged#c8571a',.035,.10,.125,x,z,s=12); cyl('galv',.018,2.0,2.05,x,z,s=10); [cyl('paint_aged#c8571a',.034,y,y+.035,x,z,s=12) for y in(.55,1.55)] if L()<2 else None
        for y in(.30,.95,1.93): tube(G_,[(x,y,-.45),(x,y,.45)],.018,10)
        tube(G_,[(x,1.5,-.45),(x,1.5,.45)],.014,8) if L()<2 else None
    for z in(-.47,.47): tube(G_,[(-1.18,.42,z),(1.18,1.78,z)],.012,8); tube(G_,[(-1.18,1.78,z*1.02),(1.18,.42,z*1.02)],.012,8); tube(G_,[(-1.18,1.93,z*.96),(1.18,1.93,z*.96)],.018,8)
    for i in range(4): box('wood_ext',-1.20,1.20,1.950,1.985,-.44+i*.222,-.44+i*.222+.212,.003,grain='x')
    if L()<2: [box('galv',sx*1.17-.02,sx*1.17+.02,1.946,1.989,-.44+i*.222,-.44+i*.222+.212,.0005) for sx in(-1,1) for i in range(4)]
    for x in(-1.18,1.18):
        for z in(-.45,.45): cbox(x-.03,x+.03,0,2.0,z-.03,z+.03)
    cbox(-1.2,1.2,1.95,1.985,-.45,.45); sup(1.985,-1.2,1.2,-.45,.45)
