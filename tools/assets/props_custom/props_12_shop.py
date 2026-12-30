from kit import *
from parts import *
from wear import *
import goods
from edible import food
SH='shop'; R=['shop']; SS='steel_brushed'; BK='plastic#15171a'; W_='paint#e6e7e4'
G=goods.STOCK
def pricerail(x0,x1,y,z,n=5,tag_=True):
    """shelf edge strip with price labels"""
    prism('plastic_gloss#f4f4f2',[(z,y-.034),(z+.004,y-.036),(z+.010,y+.002),(z,y+.004)],x0,x1,'zy',b=0) if L()<2 else box('plastic_gloss#f4f4f2',x0,x1,y-.034,y+.002,z,z+.005,0)
    if L()<2 and tag_:
        for i in range(n): x=x0+(i+.5+rnd(-.12,.12))*(x1-x0)/n; dq('em_none' if False else 'a_street:'+('precio2' if i%3 else 'precio2'),(x,y-.017,z+.0075),.052,.030,(0,.13,1),off=.0006,uy=(0,1,0))
def gondola(cat,plan,heads,head,col='#c8102e',both=True,ys=(.16,.52,.85,1.16,1.46),flip=2):
    """double sided 1.0 x 1.8 x 0.9 gondola"""
    m=W_; D=[.44,.38,.36,.34,.32]; top=1.80
    box('paint#3a3f42',-.50,.50,0,.12,-.42,.42,.002); [box('paint#2c3033',-.50,.50,0,.12,s*.42-.001,s*.42+.001,0) for s in()]
    box(m,-.50,.50,.12,top-.02,-.012,.012,.001)                                               # back panel
    for s in(-1,1): box(m,s*.50-(.03 if s>0 else 0),s*.50+(0 if s>0 else .03),.12,top,-.020,.020,.002); 
    for side in((1,-1) if both else (1,)):
        with at(ry=0 if side>0 else 180):
            for i,(y,d) in enumerate(zip(ys,D)):
                box(m,-.498,.498,y-.022,y,.012,d,.002); pricerail(-.498,.498,y,d,5)
                if L()<2: [box(m,sx*.485-.002,sx*.485+.002,y-.085,y-.02,.012,d*.75,0) for sx in(-1,1)]
                ids=plan[(i+(0 if side>0 else flip))%len(plan)]; ids=ids if side>0 else ids[::-1]; nxt=ys[i+1]-.03 if i<4 else top+.05
                goods.row(cat,ids,-.485,.485,y+.0005,d-.012,d-.05,nxt-y-.02,.985,ends=True)
    box('paint'+col,-.50,.50,top-.02,top+.14,-.018,.018,.003); [dq(head,(0,top+.06,s*.018),.96,.13,'+z' if s>0 else '-z') for s in(-1,1)] if head else None
    if L()<3 and heads: [text('plastic#ffffff',heads,.062,.003,0,top+.030,.018,font='Archivo Black')]; 
    if L()<3 and heads:
        with at(ry=180): text('plastic#ffffff',heads,.062,.003,0,top+.030,.018,font='Archivo Black')
    cbox(-.5,.5,0,1.94,-.45,.45)
SG=dict(ld=.33,mass=120,mat='metal',cat='shop',lods=4,anchored=True,breaks=(12,'metal'))
@prop('shelf_gondola',SH,(1.0,1.94,.92),rooms=['shop','minimarket'],**SG,notes='snacks and dry goods, both sides; far LODs use label cards')
def f(): gondola('food',[['papi','chifle','camote','sopa'],['cereal','avena','gall'],['fideos','arroz','harina','azucar','lenteja'],['cafe','leche','duraz','atun'],['te','choco','gelat','gall']],'BODEGA',None,'#c8102e')
@prop('shelf_gondola_food',SH,(1.0,1.94,.92),rooms=['shop','minimarket'],variantOf='shelf_gondola',**SG)
def f(): gondola('food',[['arroz','azucar','harina'],['aceite','salsa'],['fideos','sopa','lenteja'],['atun','leche','duraz','merm'],['cafe','te','avena']],'ABARROTES',None,'#1f6b3a')
@prop('shelf_gondola_pharmacy',SH,(1.0,1.94,.92),rooms=['pharmacy'],variantOf='shelf_gondola',**SG)
def f(): gondola('pharmacy',[['champu_a','champu_b','alcohol'],['dentif','solmar','curas','bebe'],['dolorin','resfri','gastro','vitac','alerg'],['mialg','sueno','omega','tosin','calcio'],['jarabe','vitac','dolorin','calcio']],'FARMACIA',None,'#1a7f5a')
@prop('shelf_gondola_drinks',SH,(1.0,1.94,.92),rooms=['shop','minimarket','liquor'],variantOf='shelf_gondola',**SG)
def f(): gondola('drinks',[['lucuma_b','chicha_b'],['agua','iso','yogur'],['jugo','leche_tp'],['vino_a','pisco_a','vino_b','ron'],['lucuma','chicha','voltaje','tonica','garza']],'BEBIDAS',None,'#0f4f8a',ys=(.16,.545,.83,1.10,1.47),flip=0)
@prop('shelf_gondola_clean',SH,(1.0,1.94,.92),rooms=['shop','minimarket'],variantOf='shelf_gondola',**SG)
def f(): gondola('clean',[['deterg','papelh'],['lejia','piso' if 'piso' in G['clean'] else 'lejia','lavav'],['jabonropa','jabon','esponja','bolsas'],['limpiav' if 'limpiav' in G['clean'] else 'lavav','lejia'],['jabon','bolsas','esponja']],'LIMPIEZA',None,'#e07a1a',ys=(.16,.55,.89,1.10,1.43),flip=0)
@prop('fridge_display',SH,(1.30,2.06,.76),ld=.35,mass=165,mat='metal',cat='shop',rooms=['shop','minimarket','bar'],anchored=True,lods=4,breaks=(16,'glass'),notes='nodes door_l, door_r (hinge y); interior lit by em_cool; header em_sign-free printed panel')
def f():
    B='paint#e9ebea'; [box(B,s*.65-(.04 if s>0 else 0),s*.65+(0 if s>0 else .04),.12,2.05,-.37,.30,.004) for s in(-1,1)]; box(B,-.61,.61,1.80,2.05,-.37,.30,0); box(B,-.61,.61,.12,.30,-.37,.30,0); box('plastic#f2f4f4',-.61,.61,.30,1.80,-.37,-.33,0); box(BK,-.63,.63,.0,.12,-.33,.27,.004); dq('a_panel:ventblack',(0,.21,.3005),1.10,.12); [dq('plastic#eef1f2',(s*.6098,1.05,-.03),.58,1.5,'-x' if s>0 else '+x') for s in(-1,1)]
    box('plastic_gloss#c8102e',-.65,.65,1.82,2.05,.30,.345,.006); text('plastic_gloss#ffffff','BIEN HELADA',.095,.006,0,1.885,.345,font='Lobster') if L()<3 else None; [dq('em_cool',(s*.585,1.05,.255),.016,1.44,(-s*.8,0,-.6),off=0) for s in(-1,1)]; [box('alu',s*.60-.008,s*.60+.008,.32,1.79,.24,.27,.001) for s in(-1,1)]; light((0,1.5,.15),(.94,.98,1),700,(0,-.5,-1),'point',mat='em_cool')
    PL=[['lucuma_b','chicha_b'],['agua','iso'],['lucuma','chicha','garza','tonica'],['garza_l','garza_n','voltaje'],['yogur','jugo','leche_tp']]
    for i,y in enumerate((.32,.66,.95,1.18,1.50)):
        box('mesh_wire' if False else 'galv',-.605,.605,y-.012,y,-.32,.23,.001) if L()<3 else None; pricerail(-.605,.605,y,.23,6) if L()<2 else None; goods.row('drinks',PL[i],-.59,.59,y+.001,.215,.50,(.325,.27,.21,.30,.27)[i],1.)
    for s,nm in((-1,'door_l'),(1,'door_r')):
        x0,x1=(-.648,-.003) if s<0 else (.003,.648)
        with node(nm,(s*.648,.30,.30),type='hinge',axis='y',range=(0,-100) if s<0 else (0,100)):
            frame('alu',x0,x1,.305,1.815,.302,.340,.045,.003); pane(x0+.045,x1-.045,.35,1.77,.321); box('rubber',x0+.01,x1-.01,.315,1.805,.298,.302,0) if False else None; hx=x1-.022 if s<0 else x0+.022; tube(BK,[(hx,.80,.340),(hx,.80,.380),(hx,1.30,.380),(hx,1.30,.340)],sec=rrect(.024,.014,.004,1),up=(1,0,0),fil=.02)
    dq('a_stick:jaloo',(-.33,1.62,.3425),.22,.10) if L()<2 else None; cbox(-.65,.65,0,2.05,-.37,.345); sup(2.05,-.6,.6,-.35,.28)
@prop('freezer_chest',SH,(1.30,.90,.70),mass=70,mat='metal',cat='shop',rooms=['shop','minimarket'],anchored=True,lods=4,breaks=(8,'metal'),notes='ice-cream chest; nodes lid_l, lid_r slide in x')
def f():
    B='paint#f1f2f0'; T=lambda w,d,y,r: [(x,y,-z) for x,z in rrect(w,d,r,4)]
    loft(B,[T(1.28,.68,.08,.04),T(1.30,.70,.12,.04),T(1.30,.70,.84,.04),T(1.29,.69,.865,.04)],True,False,crease=30); prism('alu',rrect(1.30,.70,.04,4),.862,.885,'xz',b=.004,holes=[rrect(1.14,.54,.03,3)]); [castor(sx*.55,sz*.27,.035,.08) for sx in(-1,1) for sz in(-1,1)]
    loft('plastic#e6eef2',[T(1.14,.54,.884,.03),T(1.12,.52,.60,.03),T(1.10,.50,.45,.03)],False,True,crease=40)
    if L()<3:
        [box('galv',-.555+i*.37-.001,-.555+i*.37+.001,.47,.80,-.25,.25,0) for i in(1,2)]; g=rng()
        for bx,ks in((-.37,('choco','camote')),(0,('chifle','sopa')),(.37,('papi','gelat'))):
            for i in range(9 if L()==0 else 4):
                k=ks[i%2]
                with at(bx+g.uniform(-.10,.10),.66+.02*(i//3)+g.uniform(0,.02),g.uniform(-.17,.17),ry=g.uniform(0,360)):
                    with at(rx=-80): 
                        with bias(1): G['food'][k][0](0,0,0)
    for s,nm in((-1,'lid_l'),(1,'lid_r')):
        x0,x1=(-.57,.02) if s<0 else (-.02,.57); y=.890+(.008 if s>0 else 0)
        with node(nm,(0,y,0),type='slide',axis='x',range=(0,.52) if s<0 else (0,-.52)): prism('alu',[(x0,-.275),(x1,-.275),(x1,.275),(x0,.275)],y-.003,y+.005,'xz',b=.001,holes=[[(x0+.018,-.257),(x1-.018,-.257),(x1-.018,.257),(x0+.018,.257)]]); pane_y(y+.001,x0+.018,x1-.018,-.257,.257)
    dq('a_stick:ventisca' if 'ventisca' in M.atlas('a_stick') else 'a_panel:ventisca',(.45,.20,.3505),.18,.055); box('plastic_gloss#1f7fc0',-.62,.62,.34,.74,.3500,.3512,0); text('plastic#ffffff','HELADOS',.15,.004,0,.50,.3512,font='Lobster') if L()<3 else None; dq('a_panel:ventblack',(-.48,.18,.3505),.24,.10) if L()<3 else None; cbox(-.65,.65,0,.90,-.35,.35)
def counter(w,h=.96,d=.60,body='wood_oak',top='granite',kick=True,z0=None):
    z0=-d/2 if z0 is None else z0; box(body,-w/2,w/2,.08,h-.03,z0+d-.022,z0+d,.002,grain='x'); [box(body,s*w/2-(.02 if s>0 else 0),s*w/2+(0 if s>0 else .02),.08,h-.03,z0,z0+d-.022,.002,grain='y') for s in(-1,1)]; box('plastic#24272a',-w/2+.02,w/2-.02,0,.08,z0+.04,z0+d-.05,0); box(top,-w/2-.01,w/2+.01,h-.03,h,z0-.01,z0+d+.02,.004)
@prop('counter_shop',SH,(1.54,1.0,.66),mass=95,mat='wood',cat='shop',rooms=['shop','minimarket','cafe'],anchored=True,lods=4,breaks=(9,'wood'),tint=dict(material='wood_oak',palette=['#ffffff','#7a5a40','#e9e6df','#4a5e58']),notes='customer side +z, clerk side -z; chain in x')
def f():
    counter(1.5); [box('plywood',-.73,.73,y-.018,y,-.30,.27,0) for y in(.45,.10)]; [box('metal_dark',x-.004,x+.004,.12,.90,.300,.304,0) for x in(-.5,0,.5)] if L()<2 else None; box('metal_dark',-.75,.75,.905,.925,.300,.306,.001)
    drawers('wood_oak',-.70,-.20,[.62,.76,.90],-.318,h='') if False else None
    with at(ry=180): drawers('wood_oak',.20,.70,[.64,.77,.90],.29,hl=.12)
    if L()<2: G['food']['choco'][0](.55,.962,.18,ry=8); [G['food']['choco'][0](.55+.02*i,.962,.13-.03*i,ry=8) for i in(1,2)]; dq('a_press:receipt',(.10,.9612,.12),.06,.11,'+y',rot=15); dq('a_stick:zapping',(-.45,.55,.3012),.24,.10) 
    cbox(-.76,.76,0,.96,-.31,.32); sup(.96,-.74,.74,-.30,.30)
@prop('counter_glass',SH,(1.24,1.02,.56),mass=80,mat='glass',cat='shop',rooms=['shop','electronics','jewelry'],anchored=True,lods=4,breaks=(18,'glass'),notes='glass display counter with phones and boxes; clerk side -z')
def f():
    A='alu'; box('wood_walnut',-.60,.60,.08,.40,-.26,.26,.002,grain='x'); box('plastic#24272a',-.58,.58,0,.08,-.22,.22,0); [box(A,sx*.6-.010,sx*.6+.010,.40,1.0,sz*.26-.010,sz*.26+.010,.002) for sx in(-1,1) for sz in(-1,1)]; [box(A,-.6,.6,y-.008,y+.008,sz*.26-.010,sz*.26+.010,.002) for sz in(-1,1) for y in(.408,.992)]; [box(A,sx*.6-.010,sx*.6+.010,y-.008,y+.008,-.26,.26,.002) for sx in(-1,1) for y in(.408,.992)]
    pane(-.59,.59,.416,.984,.262); [pane_x(s*.602,.416,.984,-.25,.25) for s in(-1,1)]; pane_y(.996,-.605,.605,-.265,.265,edge='glass_tint'); pane_y(.70,-.59,.59,-.24,.20,edge='alu'); box('velvet#23262b',-.59,.59,.416,.424,-.25,.25,.001); [dq('em_cool',(0,.982,.238),1.14,.010,(0,-1,-.4),off=0)]; light((0,.95,.2),(.95,.98,1),260,(0,-1,-.3),'point',mat='em_cool')
    if L()<3:
        for i in range(6): x=-.48+i*.19; phone(x,.462,.12,ry=0,tilt=60,case=('#1a1c1e','#d8dadb','#2f4a6a')[i%3]); box('acrylic',x-.03,x+.03,.424,.455,.085,.14,.002) if L()==0 else None; tag('a_street:precio2',x,.440,.185,.05,.028)
        for i in range(5): x=-.46+i*.22; box(('plastic#f2f2f0','plastic#1b1d20')[i%2],x-.045,x+.045,.705,.735,-.03,.13,.003); dq('em_none' if False else 'a_stick:ondafon',(x,.7352,.05),.07,.03,'+y') if L()<2 else None; phone(x,.7355,.05,flat=True,case='#1a1c1e') if i%2 else None
    cbox(-.61,.61,0,1.0,-.27,.27); sup(1.0,-.58,.58,-.25,.25)
def phone(x,y,z,ry=0,tilt=90,flat=False,case='#16181a',key='em_screen:phone',on=True):
    """smartphone .072 x .150 x .008; centre at x,y,z"""
    with at(x,y,z,ry=ry,rx=-90 if flat else -(90-tilt)):
        prism('plastic_gloss'+case,rrect(.072,.150,.010,3),-.004,.003,b=.0012); prism('plastic_gloss#050607',rrect(.069,.147,.009,3),.0028,.0042,b=.0004); dq(key,(0,0,.0043),.065,.140,off=.0002)
        if L()==0: box('plastic_gloss'+case,-.028,-.004,.040,.066,-.0062,-.004,.0015); [cyl('plastic_gloss#07080a',.0055,-.0072,-.0060,-.016,.047+i*.013,axis='z',s=12,b=0) for i in(0,1)]; box('plastic_gloss'+case,.0358,.0368,.020,.045,-.0015,.0015,.0003)
@prop('pos_terminal',SH,(.09,.07,.19),mount='table',mass=.45,mat='electronic',cat='shop',rooms=['shop','restaurant','bank'],knock=1,breaks=(3,'plastic'))
def f():
    prism('plastic#26292c',[(-.092,0),(.092,0),(.092,.022),(.02,.034),(-.06,.058),(-.092,.058)],-.040,.040,'zy',b=.006)
    with at(0,.0455,-.018,rx=17.0): box('plastic_gloss#0a0b0c',-.036,.036,-.001,.0016,-.038,.036,.001); dq('em_screen:pos',(0,.0016,-.001),.060,.066,'+y')
    with at(0,.030,.055,rx=9.5): dq('a_panel:poskeys',(0,.0005,0),.066,.062,'+y'); [box(('plastic#d8dad8' if c<3 else ('plastic#c62a24','plastic#e0ac1c','plastic#d8dad8','plastic#2a9a4a')[r]),-.0315+c*.0158,-.0185+c*.0158,.0005,.0032,-.0285+r*.0150,-.0165+r*.0150,.001) for r in range(4) for c in range(4)] if L()==9 else None
    if L()<2: prism('paper#f6f4ee',[(-.028,0),(.028,0),(.028,.05),(-.028,.045)],-.0003,.0003,b=0,o=(0,.056,-.078)); dq('a_press:receipt',(0,.082,-.0772),.050,.044,sub=(0,.4,1,.7)); box('plastic_gloss#2f6fc0',-.027,.027,.008,.0095,.075,.115,.0005)
def basket(col='#c8202a',h=.24,n=11):
    m='plastic'+col; T=lambda k,y: [(x,y,-z) for x,z in rrect(.44*k,.30*k,.04,3)]
    prism(m,[(a,b) for a,b in rrect(.40,.26,.035,3)],0,.006,'xz',b=0) if L()>1 else [box(m,-.19,.19,.004,.009,z-.006,z+.006,.001) for z in np.linspace(-.115,.115,8)]+[box(m,x-.006,x+.006,.0,.006,-.125,.125,.001) for x in np.linspace(-.18,.18,10)]
    r=rrect(.40,.26,.035,3); q=rrect(.44,.30,.04,3); [tube(m,[(a*(1+k),y,b*(1+k)) for a,b in r],sec=rrect(.006,hh,.002,1),closed=True,up=(0,1,0)) for y,k,hh in((.015,.0,.022),(.105,.045,.014),(.175,.075,.014))]; tube(m,[(a,h-.012,b) for a,b in q],sec=rrect(.016,.026,.005,2),closed=True,up=(0,1,0))
    if L()<2:
        for i in range(-n,n+1): x=i*.40/(2*n+1); [tube(m,[(x,.01,s*.128),(x*1.09,h-.02,s*.148)],.0028,4) for s in(-1,1)]
        for i in range(-6,7): z=i*.26/14; [tube(m,[(s*.198,.01,z),(s*.218,h-.02,z*1.12)],.0028,4) for s in(-1,1)]
    else: loft('steel_perf'+col,[T(.90,.01),T(1.,h)],False,False,crease=40)
@prop('shopping_basket',SH,(.46,.36,.32),mass=1.1,mat='plastic',cat='shop',rooms=['shop','minimarket'],knock=2,breaks=(3,'plastic'),tint=dict(material='plastic',palette=['#c8202a','#1f6b3a','#1f5fa8','#e0861a']))
def f(): basket(); [tube('galv',[(-.10,.225,s*.150),(-.10,.33,s*.045),(.10,.33,s*.045),(.10,.225,s*.150)],.0035,6,fil=.02) for s in(-1,1)]; [cyl('plastic#1c1d1f',.009,-.06,.06,.33,s*.045,axis='x',s=8) for s in(-1,1)]; cbox(-.22,.22,0,.24,-.15,.15)
@prop('shopping_cart',SH,(.60,1.02,.98),mass=18,mat='metal',cat='shop',rooms=['shop','minimarket'],knock=30,lods=4,notes='pushed towards +z; castors allow rolling; handle at -z')
def f():
    m='galv'; W=.25
    for s in(-1,1): tube(m,[(s*.24,.10,-.38),(s*.24,.30,-.36),(s*.24,.48,-.33),(s*.255,.98,-.44)],.012,8,fil=.05); tube(m,[(s*.24,.16,-.40),(s*.20,.16,.38)],.012,8); tube(m,[(s*.235,.22,-.37),(s*.20,.40,.20),(s*.21,.52,.36)],.009,6,fil=.04)
    tube(m,[(-.20,.16,.38),(.20,.16,.38)],.012,8); tube(m,[(-.24,.16,-.40),(.24,.16,-.40)],.012,8) if False else None; cyl('plastic_gloss#1f6b3a',.018,-.25,.25,.98,-.445,axis='x',s=14); [castor(sx*x,z,.055,.13,ry=ry) for sx in(-1,1) for x,z,ry in((.24,-.38,0),(.20,.37,12*sx))]
    # wire basket: loft rings then wires
    A=dict(b=(-.215,-.33,.215,.33,.50),t=(-.265,-.40,.265,.45,.92)); n=(11,16) if L()==0 else (6,9)
    def c(x,z,y): k=(y-.50)/.42; return (x*(.215+.05*k)*1.0,y,((-.33-.07*k)*(1-z)/2+(.33+.12*k)*(1+z)/2))
    if L()<2:
        r=.0021 if L()==0 else .003
        [tube(m,[c(-1,-1,y),c(1,-1,y),c(1,1,y),c(-1,1,y)],r*(2.0 if y>.91 else 1.1),4,closed=True,fil=.02) for y in((.50,.56,.62,.68,.74,.80,.86,.92) if L()==0 else (.50,.62,.74,.92))]
        for i in range(n[0]): u=-1+2*i/(n[0]-1); tube(m,[c(u,-1,.92),c(u,-1,.50),c(u,1,.50),c(u,1,.92)],r,4,fil=.012,fs=2)
        for i in range(1,n[1]-1): z=-1+2*i/(n[1]-1); tube(m,[c(-1,z,.92),c(-1,z,.50),c(1,z,.50),c(1,z,.92)],r,4,fil=.012,fs=2)
    else:
        P=lambda y: [c(-1,1,y),c(1,1,y),c(1,-1,y),c(-1,-1,y)]; loft('mesh_wire',[P(.50),P(.92)],True,False,crease=20)
    prism('plastic_gloss#1f6b3a',[(-.10,-.045),(.10,-.045),(.10,.045),(-.10,.045)],-.003,.003,b=.002,o=(0,.70,.415)) if L()<2 else None; dq('a_stick:zapping',(0,.70,.4185),.17,.075) if L()<2 else None
    box('plastic_gloss#1f6b3a',-.17,.17,.80,.97,-.40,-.394,.004); cbox(-.26,.26,.45,.95,-.42,.45); cbox(-.25,.25,0,.45,-.42,.42)
@prop('clothes_rack',SH,(1.50,1.62,.52),ld=.6,mass=32,mat='metal',cat='shop',rooms=['clothes'],knock=60,lods=4,breaks=(6,'fabric'))
def f():
    m='metal_dark'; [tube(m,[(s*.72,.05,-.24),(s*.72,.05,.24)],.016,10) for s in(-1,1)]; [castor(s*.72,z,.024,.045) for s in(-1,1) for z in(-.22,.22)]; tube(m,[(-.72,.05,0),(-.72,1.55,0),(.72,1.55,0),(.72,.05,0)],.016,10,fil=.06); tube(m,[(-.72,.16,0),(.72,.16,0)],.010,8)
    C=['#e8e4da','#3a4a66','#a8432f','#8a9a8a','#d9b26a','#2c2f36','#7f97a0','#c97f8a','#4a5e3a']; g=rng(); N=22
    for i in range(N): 
        x=-.62+i*1.24/(N-1); k=C[(i//3)%9]; r1,r2=g.uniform(-5,5),g.uniform(-5,5); hanger(x=x,y=1.572,ry=90+r1,w=.40) if L()<2 else None
        with bias(1): shirt(x,1.572,0,ry=90+r2,mat=('linen','cotton','denim')[(i//3)%3]+k,w=.44,l=(.72,.95,.80)[(i//3)%3],sl=(.22,.20,.50)[(i//3)%3],sa=.16,seed=i,thick=.040,dress=.15 if (i//3)%3==1 else 0,buttons='#e8e4da' if (i//3)%3==2 else None)
    cbox(-.75,.75,0,1.6,-.25,.25)
@prop('clothes_table',SH,(1.30,1.02,.80),ld=.6,mass=55,mat='wood',cat='shop',rooms=['clothes'],anchored=True,lods=4,breaks=(8,'wood'))
def f():
    box('wood_light',-.65,.65,.78,.82,-.40,.40,.004,grain='x'); [box('metal_dark',sx*.60-.02,sx*.60+.02,0,.78,sz*.35-.02,sz*.35+.02,.002) for sx in(-1,1) for sz in(-1,1)]; [box('metal_dark',-.58,.58,y,y+.03,sz*.35-.012,sz*.35+.012,.002) for sz in(-1,1) for y in(.74,)]; box('wood_light',-.60,.60,.30,.325,-.34,.34,.003,grain='x')
    Cs=[['#e8e4da']*5,['#3a4a66']*6,['#a8432f']*4,['#8a9a8a']*6,['#d9b26a']*5,['#2c2f36']*4,['#7f97a0']*5,['#5a7aa0']*6]; mt=['cotton','linen','cotton','linen','cotton','cotton','linen','denim']
    for i in range(8): x=-.47+(i%4)*.313; z=-.18+(i//4)*.36; (stack([mt[i]+c for c in Cs[i]],x,.82,z,.25,.30,.030) if L()<2 else box(mt[i]+Cs[i][0],x-.125,x+.125,.82,.82+.031*len(Cs[i]),z-.15,z+.15,0))
    for i in range(4): x=-.45+i*.30; (stack(['denim'+c for c in('#3a4a66','#5a7aa0','#2a3448','#3a4a66')],x,.325,0,.25,.34,.040) if L()<2 else box('denim#3a4a66',x-.125,x+.125,.325,.49,-.17,.17,0))
    if L()<2: tube('acrylic',[(0,.82,0),(0,.95,0)],.004,6); box('plastic#f6f6f2',-.07,.07,.93,1.02,-.0015,.0015,.0005); dq('a_street:precio2',(0,.975,.0018),.13,.082); dq('a_street:precio2',(0,.975,-.0018),.13,.082,'-z')
    cbox(-.65,.65,0,.85,-.40,.40); sup(.82,-.6,.6,-.38,.38)
def mannequin(sex,look):
    B=body(sex); j=B['j']; SK='plastic_gloss#efece6'; H=j['H']; lathe(SS,[(0,0),(.17,0),(.172,.004),(.168,.010),(.02,.012),(0,.012)],32); cyl(SS,.008,.01,.42,.105 if sex=='m' else .12,-.055,s=8); hi=1.84*H if sex=='m' else 1.76
    lo=(-.36,.008,-.20); hi_=(.36,1.86,.26); o=.018; F=folds(.0045,3); T=B['torso']; J=j['shy']
    skin=lambda f,lo,hi,t,k: sdf(SK,f,lo,hi,.010,t,key=k)
    skin(B['head'],(-.12,J-.03,-.13),(.12,J+.36,.14),700,'hd'); skin(S.inter(S.u(B['arms'],B['hands'],k=.012),lambda P: P[:,1]-(j['el'][1]+.10 if look!='m2' else j['wr'][1]+.03)),(-.33,.70,-.12),(.33,1.36,.16),620,'arm')
    sl=lambda sg: S.sub(S.cap((sg*(j['sh']-.022),J-.040,-.012),(sg*(j['sh']+.050),J-.285,-.024),.056,.076),lambda P: P[:,1]-(J-.215)+.25*(sg*P[:,0]-j['sh']))
    sh_top=S.disp(S.inter(S.u(S.disp(T,lambda P: -.013-.013*np.clip((1.0*H-P[:,1])/.10,0,1)),S.box((0,1.16*H,-.002),(.168,.30,.108),.095),S.u(sl(1),sl(-1)),k=.03),lambda P: np.maximum(P[:,1]-(J+.045-.9*np.clip(.075-np.abs(P[:,0]),0,1)*(P[:,2]>-.02)),(.865*H+.012*np.sin(P[:,0]*22))-P[:,1])),F)
    if look=='m':
        sdf('cotton#2f5a78',sh_top,(-.34,.85,-.17),(.34,1.56,.20),.0095,1900,key='top'); leg_(B,'denim#3a4a66',.02,.115,o); [shoe(s*(j['hip']+ (.0 if s>0 else .012)+.012),.010,(.0 if s>0 else .012)+.028,ry=s*6,col='#e8e6e0',tris=420) for s in(-1,1)]; tube('leather#3a2416',[(.158*math.cos(a),.975,.112*math.sin(a)) for a in np.linspace(0,2*PI,28,endpoint=False)],sec=rrect(.005,.030,.001,1),closed=True,up=(0,1,0)) if L()<2 else None
    else:
        # sleeveless dress
        dr=S.disp(S.inter(S.u(S.disp(T,lambda P: np.full(len(P),-.012)),_skirt(H),k=.05),lambda P: np.maximum(np.maximum(P[:,1]-(J+.01-1.1*np.clip(.085-np.abs(P[:,0]),0,1)),.52*H-P[:,1]),np.abs(P[:,0])-.24)),folds(.0045,5,2.5))
        sdf('linen#b8432f',dr,(-.27,.48,-.24),(.27,1.45,.26),.0095,1900,key='dress'); skin(S.inter(S.u(B['arms'],T,k=.045),lambda P: j['el'][1]+.08-P[:,1]),(-.26,1.10,-.12),(.26,1.47,.12),520,'sho'); skin(S.inter(S.u(B['legs'],B['feet'],k=.025),lambda P: P[:,1]-.60*H),(-.20,.004,-.12),(.20,.60,.24),620,'leg'); tube('leather#2a1a12',[(.128*math.cos(a),1.075*1.0,.092*math.sin(a)) for a in np.linspace(0,2*PI,26,endpoint=False)],sec=rrect(.005,.026,.001,1),closed=True,up=(0,1,0)) if L()<2 else None
    ccyl(.17,0,.02); ccyl(.22,.02,hi)
def leg_(B,mat,t,y0,o):
    j=B['j']; H=j['H']; f=S.disp(S.inter(S.disp(B['core'],lambda P: -.003-.013*np.clip((.885*H-P[:,1])/.05,0,1)-.024*np.clip((.85*H-P[:,1])/.7,0,1)),lambda P: np.maximum(P[:,1]-1.005*H,y0-P[:,1])),folds(.0045,9,14)); sdf(mat,f,(-.22,.08,-.17),(.22,1.02,.19),.0095,1700,key='trou')
def _skirt(H):
    def f(P):
        y=np.clip((1.02*H-P[:,1])/(.50*H),0,1); a=np.arctan2(P[:,2],P[:,0]); r=.135+.075*y+.012*y*np.sin(a*9)+.006*y*np.sin(a*17+1); d=(np.sqrt((P[:,0])**2+(P[:,2]*1.18)**2)-r)*.8; return np.maximum(np.maximum(d,P[:,1]-1.02*H),.50*H-P[:,1])
    return f
@prop('mannequin_m',SH,(.62,1.84,.40),mass=12,mat='plastic',cat='shop',rooms=['clothes'],knock=12,lods=4,breaks=(8,'plastic'),tint=dict(material='cotton',palette=['#2f5a78','#a8432f','#e8e4da','#4a5e3a','#2c2f36']))
def f(): mannequin('m','m')
@prop('mannequin_f',SH,(.58,1.78,.40),mass=11,mat='plastic',cat='shop',rooms=['clothes'],knock=11,lods=4,breaks=(8,'plastic'),tint=dict(material='linen',palette=['#b8432f','#e0b85a','#2f6a6a','#3a3f5a','#e8e0d0']))
def f(): mannequin('f','f')
@prop('shoe_wall',SH,(2.0,2.05,.32),ld=.4,mass=70,mat='wood',cat='shop',rooms=['shoes'],anchored=True,lods=4,breaks=(16,'wood'),notes='floor standing against a wall (back at z=-.15)')
def f():
    box('wood_light',-1.0,1.0,0,2.05,-.15,-.13,.002,grain='x'); [box('wood_light',s*1.0-(.02 if s>0 else 0),s*1.0+(0 if s>0 else .02),0,2.05,-.13,.10,.003,grain='y') for s in(-1,1)]; box('wood_light',-.98,.98,1.95,2.05,-.13,.05,.002); dq('em_cool',(0,1.9497,.0),1.9,.03,'-y'); light((0,1.93,0),(.97,.98,1),900,(0,-1,.1),'spot',150,mat='em_cool'); text('metal_dark','PASO FINO',.055,.008,0,1.972,.05,font='Archivo Black') if L()<3 else None
    C=[('#e8e6e0','sneaker'),('#2f4a7a','sneaker'),('#7a3f22','shoe'),('#b83a3a','sneaker'),('#17181a','shoe'),('#a81f3a','heel'),('#d9c39a','sneaker'),('#4a7a5a','sneaker'),('#c9a77a','heel'),('#3a2a22','shoe'),('#e0b03a','sneaker'),('#6a6e72','sneaker')]; n=0
    for r,y in enumerate((.42,.80,1.18,1.56)):
        with at(0,y,-.02,rx=9): box('glass_frost' if False else 'plastic_gloss#f6f6f4',-.97,.97,-.012,0,-.115,.125,.003); 
        for i in range(9):
                x=-.80+i*1.60/8; c,k=C[(n*5+r)%12]; n+=1; ry=78+rnd(-6,6)
                if L()==3:
                    with at(x,y+.0005,-.015,rx=9,ry=ry),keep(): box(('lacquer' if k=='heel' else 'canvas' if k=='sneaker' else 'leather')+c,-.040,.040,0,.075,-.13,.13,0)
                    continue
                with at(x,y+.0005,-.015,rx=9): shoe(0,.0,0,ry=ry,col=c,sole='#f4f3ee' if k=='sneaker' else '#1a1512',kind=k,tris=300 if L()==0 else 260,lite=i%3>0)
                if L()==0: tag('a_street:precio2',x,y-.016,.106,.04,.022,rx=0)
    for i in range(6): [cb('cardboard',-.81+i*.324,.02+k*.115,-.01,.30,.112,.20,.002) for k in range(3)] if L()<2 else box('cardboard',-.96+i*.324,-.66+i*.324,.02,.36,-.11,.09,0); 
    cbox(-1,1,0,2.05,-.15,.12)
