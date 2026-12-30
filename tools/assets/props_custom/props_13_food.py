from kit import *
from parts import *
import goods
from edible import food
RT='restaurant'; RR=['restaurant']; SS='steel_brushed'; ST='steel_smooth'; BK='plastic#15171a'; G=goods.STOCK
CK=dict(mat='metal',cat='restaurant',anchored=True,lods=4)
def leg4(x,z,h,m=SS,r=.019,cast=False): [ (cyl(m,r,.03 if not cast else .13,h,sx*x,sz*z,s=12),(foot('metal_dark',sx*x,sz*z,.022,.035) if not cast else castor(sx*x,sz*z,.045,.13))) for sx in(-1,1) for sz in(-1,1)]
def steeltop(w,d,h,sb=.10): loft(SS,[[(x,h-.04,-z) for x,z in rrect(w,d,.006,2)],[(x,h-.004,-z) for x,z in rrect(w,d,.006,2)],[(x,h,-z) for x,z in rrect(w-.006,d-.006,.005,2)]],False,True,crease=30); box(SS,-w/2,w/2,h,h+sb,-d/2,-d/2+.018,.004) if sb else None
def ticket(x,y,z,rx=0): box('paper#f4f0e2',x-.03,x+.03,y-.09,y,z,z+.0006,0)
@prop('prep_table_steel',RT,(1.40,1.02,.70),mass=48,rooms=['kitchen_pro','restaurant'],breaks=(5,'metal'),**CK)
def f():
    steeltop(1.40,.70,.90); leg4(.64,.29,.87); box(SS,-.66,.66,.24,.262,-.31,.31,.003); 
    if L()<2:
        with at(.30,.901,.05,ry=8): prism('plastic#f0f2ee',rrect(.46,.30,.02,3),0,.014,'xz',b=.003); [food('onion',-.10+i*.06,.014,.05,.8,ry=i*50,L=1) for i in range(2)]; blade_(.10,.015,0,ry=70); [food('lime',.02+i*.05,.014,-.08,1,ry=i*70,L=1) for i in range(3)]
        steelpan(-.42,.901,.05,.325,.265,.065,'greens'); steelpan(-.42,.901,-.22,.325,.176,.065,'meat'); [pot_(-.40+i*.33,.262,0,.13,.20+.03*i) for i in range(3)]
    cbox(-.7,.7,0,.90,-.35,.35); sup(.90,-.68,.68,-.32,.34); sup(.262,-.64,.64,-.30,.30)
def blade_(x,y,z,ry=0,l=.20):
    with at(x,y,z,ry=ry): prism(ST,[(0,-.0),(l*.62,.0),(l,.030),(l*.7,.040),(0,.042)],0,.002,'xz',b=.0006); prism('plastic#121314',[(-.12,.012),(0,.010),(0,.040),(-.12,.038)],-.006,.009,'xz',b=.004)
def steelpan(x,y,z,w,d,h,fill=None,lvl=.75,top=None):
    """gastronorm pan"""
    T=lambda k,yy,r=.03: [(x+a*k,yy,z-b*k) for a,b in rrect(w,d,r,3)]; loft(ST,[T(1,y+h),T(.93,y+h-.004),T(.90,y+.01),T(.86,y+.004)],False,True,crease=45); loft(ST,[T(.92,y),T(.93,y+h-.006),T(1.0,y+h-.002),T(1,y+h)],True,False,crease=45)
    if fill: surf(fill,lambda u,v:(x+(u-.5)*w*.90,y+h*lvl+.012*np.sin(u*9+x*7)*np.sin(v*8+1)+.008*np.sin(u*21+v*17),z-(v-.5)*d*.90),9,8,mn=2)
def pot_(x,y,z,r,h,lid=True):
    lathe(SS,[(0,0),(r-.004,0),(r,.006),(r,h-.004),(r+.004,h)],26,x,y,z,crease=40); lathe(SS,[(r+.004,h),(r-.006,h),(r-.006,h-.02)],26,x,y,z,g=False) if not lid else lathe(SS,[(r+.005,h),(r+.004,h+.006),(r*.5,h+.018),(0,h+.020)],26,x,y,z)
    if lid: tube(SS,[(x-.035,y+h+.016,z),(x-.03,y+h+.04,z),(x+.03,y+h+.04,z),(x+.035,y+h+.016,z)],.005,6,fil=.01)
    if L()<2: [tube(SS,[(x+s*(r-.002),y+h*.8,z-.04),(x+s*(r+.03),y+h*.8,z-.04),(x+s*(r+.03),y+h*.8,z+.04),(x+s*(r-.002),y+h*.8,z+.04)],.005,6,fil=.01) for s in(-1,1)]
@prop('sink_industrial',RT,(1.40,1.42,.70),mass=52,rooms=['kitchen_pro','restaurant'],breaks=(5,'metal'),**CK,notes='water origin in `water`')
def f():
    K().info['water']=[-.30,1.16,-.02]; H=[rrect(.52,.46,.05,3,-.36,.02),rrect(.52,.46,.05,3,.22,.02)]; prism(SS,[(-.70,-.35),(.70,-.35),(.70,.35),(-.70,.35)],.87,.90,'xz',b=.005,holes=H); box(SS,-.70,.70,.90,1.02,-.35,-.332,.004); leg4(.64,.29,.87); 
    for c in(-.36,.22): bas(c,.02,.52,.46); box(SS,c-.265,c+.265,.58,.87,-.215,.255,0,skip='+y') if False else loft(SS,[[(c+a,.575,.02-b) for a,b in rrect(.50,.44,.05,3)],[(c+a,.87,.02-b) for a,b in rrect(.535,.475,.05,3)]],True,False,crease=40)
    [tube(SS,[(-.64,.20,sz*.29),(.64,.20,sz*.29)],.012,8) for sz in(-1,1)]; [tube(SS,[(-.62+i*.10,.20,-.29),(-.62+i*.10,.20,.29)],.007,6) for i in range(13)] if L()<2 else None
    # pre-rinse spray faucet
    m='chrome'; [cyl(m,.022,.90,.94,-.07+s*.075-.23,-.29,s=14) for s in(-1,1)]; tube(m,[(-.375,.955,-.29),(-.225,.955,-.29)],.017,10); tube(m,[(-.30,.955,-.29),(-.30,1.36,-.29)],.011,10); tube(m,[(-.30,1.02,-.29),(-.30,1.13,-.29),(-.30,1.13,-.02),(-.30,1.10,-.02)],.011,10,fil=.03); t=np.linspace(0,1,60 if L()==0 else 24); tube(ST,np.c_[-.30+.0*t,1.36+.07*np.sin(t*PI)-.18*t,-.29+.20*np.sin(t*PI*.62)],.013,8,g=False); lathe('plastic#1c3a5a',[(.012,0),(.026,.05),(.024,.085),(0,.09)],14,-.30,1.10,-.105) if L()<2 else None; [tube(m,[(-.375+.15*i,.94,-.27),(-.375+.15*i-.0,.955,-.20)],.006,6) for i in(0,1)]
    if L()<2: plates_(.58,.901,.05,6); goods.STOCK['clean']['lavav'][0](.58,.901,-.20)
    cbox(-.70,.70,.55,.90,-.35,.35); [cbox(sx*.64-.03,sx*.64+.03,0,.55,sz*.29-.03,sz*.29+.03) for sx in(-1,1) for sz in(-1,1)]
def bas(c,z0,w,d,top=.899,depth=.30):
    R=lambda k,y,r: [(c+x,y,z0-z) for x,z in rrect(w*k,d*k,r,4)][::-1]; loft(SS,[R(1.,top,.05),R(.985,top-.01,.05),R(.95,top-depth*.85,.05),R(.88,top-depth*.98,.05),R(.25,top-depth,.03)],False,True,crease=60); lathe('chrome',[(.040,.002),(.038,.006),(.012,.003),(0,.003)],18,c,top-depth,z0) if L()<2 else None
def plates_(x,y,z,n,r=.13): 
    for i in range(n if L()<2 else 1): lathe('porcelain',[(r*.58,0),(r*.62,.003),(r*.97,.016),(r,.019),(r*.96,.020),(r*.60,.008),(0,.006)] if i==n-1 or L()>1 else [(r*.62,.003),(r*.97,.016),(r,.019),(r*.97,.0195)],24,x,y+i*.0085,z,crease=50)
@prop('stove_industrial',RT,(1.20,1.42,.82),mass=165,rooms=['kitchen_pro','restaurant'],breaks=(8,'metal'),**CK,notes='6 burners, two ovens; flame origins in `burners`')
def f():
    K().info['burners']=[[round(x,3),.93,z] for x in(-.40,0,.40) for z in(-.17,.17)]; box(SS,-.60,.60,.15,.88,-.38,.36,.004); leg4(.55,.32,.15,m=SS); box('metal_dark',-.585,.585,.88,.895,-.34,.35,0); [box(SS,-.60,.60,.88,.905,a,b,.003) for a,b in((-.40,-.345),(.352,.385))]; [box(SS,s*.6-(.012 if s>0 else 0),s*.6+(0 if s>0 else .012),.88,.905,-.345,.352,.002) for s in(-1,1)]; box(SS,-.60,.60,.88,1.22,-.40,-.37,.004); box(SS,-.60,.60,1.20,1.22,-.40,-.14,.004); [tube(SS,[(s*.57,1.05,-.37),(s*.57,1.20,-.18)],.007,6) for s in(-1,1)]
    for x in(-.40,0,.40):
        for z in(-.17,.17):
            lathe('iron_cast*0.6',[(.062,.895),(.060,.912),(.045,.920),(.040,.912),(.028,.912),(.024,.922),(0,.923)],20,x,0,z)
            if L()<3: Gm='iron_cast*0.5'; tube(Gm,[(x-.185,.935,z-.16),(x+.185,.935,z-.16),(x+.185,.935,z+.16),(x-.185,.935,z+.16)],.0095,4 if L() else 6,closed=True,fil=.01); [tube(Gm,[(x+math.cos(a)*.215*(.86 if i%2==0 else 1.0),.935,z+math.sin(a)*(.16 if i%2==0 else .22)*(1 if i%2 else 1)),(x+math.cos(a)*.040,.935,z+math.sin(a)*.040)],.008,4 if L() else 6) for i,a in enumerate(np.arange(4)*PI/2)]
    box(SS,-.60,.60,.76,.88,.36,.395,.006); 
    for i in range(6): x=-.50+i*.20; lathe('metal_dark',[(.024,.395),(.026,.398),(.022,.424),(.019,.428),(0,.428)],18,x,.82,0,axis='z'); box('plastic#d8201a',x-.0012,x+.0012,.826,.842,.4278,.4288,0) if L()==0 else None
    for s in(-1,1):
        with node('oven_'+('l' if s<0 else 'r'),(s*.30,.20,.36),type='hinge',axis='x',range=(0,85)): box(SS,s*.30-.285,s*.30+.285,.20,.74,.36,.395,.006,grain='x'); tube('chrome',[(s*.30-.22,.69,.395),(s*.30-.22,.69,.44),(s*.30+.22,.69,.44),(s*.30+.22,.69,.395)],.011,10,fil=.02); dq('a_panel:fierro' if False else 'a_panel:ventisca',(s*.30,.27,.3955),.12,.036) if s<0 else None
    if L()<2: pot_(-.40,.945,-.17,.15,.26); pot_(0,.945,.17,.11,.14); wok(.40,.945,.17); [bottle_sq(-.50+i*.09,1.22,-.26,c) for i,c in enumerate(('#a8140f','#e0b020','#e8e4d0'))]
    cbox(-.60,.60,0,.94,-.40,.395); cbox(-.6,.6,.94,1.22,-.40,-.36); sup(.945,-.58,.58,-.33,.34)
def bottle_sq(x,y,z,c): lathe('plastic_gloss'+c,[(0,0),(.028,0),(.030,.006),(.030,.13),(.018,.155),(.006,.20),(.003,.205),(0,.205)],14,x,y,z)
def wok(x,y,z): lathe('metal_dark',[(0,0),(.06,.006),(.13,.045),(.175,.10),(.178,.10),(.13,.040),(.055,.002),(0,-.004)][::-1],28,x,y+.0,z); lathe('metal_dark*0.6',[(0,.001),(.06,.007),(.13,.046),(.176,.10)][::-1],28,x,y,z,g=False); surf('greens',lambda u,v:(x+.115*np.sqrt(v)*np.cos(u*2*PI),y+.045+.012*np.sin(u*25)*v+.018*(1-v),z-.115*np.sqrt(v)*np.sin(u*2*PI)),14,4,closed_u=True); tube('wood_walnut',[(x,y+.095,z+.17),(x,y+.13,z+.42)],.012,8)
@prop('hood_industrial',RT,(1.60,.62,1.0),mount='ceiling',mass=70,rooms=['kitchen_pro','restaurant'],breaks=(5,'metal'),**CK,notes='top at y=0; hang so the lower rim is ~2.0 m above the floor')
def f():
    T=lambda w,d,y,dz=0: [(x,y,dz-z) for x,z in rrect(w,d,.004,1)]; loft(SS,[T(1.60,1.0,-.60),T(1.60,1.0,-.42),T(1.15,.55,-.16,-.18),T(1.15,.55,-.0,-.18)],False,True,crease=20); loft(SS+'*0.6',[T(1.57,.97,-.60)[::-1],T(1.57,.97,-.42)[::-1],T(1.13,.53,-.18,-.18)[::-1]],False,True,crease=20); prism(SS,[(-.80,-.50),(.80,-.50),(.80,.50),(-.80,.50)],-.62,-.595,'xz',b=.003,holes=[[(-.76,-.46),(.76,-.46),(.76,.46),(-.76,.46)]])
    for i in range(4):
        x=-.57+i*.38
        with at(x,-.42,-.10,rx=-28): box('alu',-.185,.185,-.014,.014,-.24,.24,.003); [box('metal_dark',-.17,.17,-.0148,-.0139,-.22+k*.055,-.20+k*.055,0) for k in range(9)] if L()<2 else None
    for x in(-.4,.4): lathe('glass_frost',[(.06,-.33),(.055,-.37),(.03,-.40),(0,-.405)][::-1],16,x,0,.30,g=False); lathe('em_warm',[(0,-.385),(.03,-.37),(.04,-.34)],12,x,0,.30,g=False); light((x,-.45,.30),(1,.88,.7),900,(0,-1,-.2),'spot',130,mat='em_warm')
@prop('fryer',RT,(.42,1.12,.72),mass=48,rooms=['kitchen_pro','restaurant'],breaks=(5,'metal'),**CK,notes='two baskets on nodes basket_l/basket_r (slide y)')
def f():
    box(SS,-.20,.20,.12,.80,-.34,.32,.004); leg4(.16,.28,.13); prism(SS,[(-.21,-.35),(.21,-.35),(.21,.34),(-.21,.34)],.80,.90,'xz',b=.005,holes=[rrect(.34,.46,.03,3,0,-.02)]); box(SS,-.21,.21,.90,1.10,-.35,-.31,.004); R=lambda k,y: [(x*k,y,-.02-z*k) for x,z in rrect(.34,.46,.03,3)][::-1]; loft(SS+'*0.7',[R(1,.898),R(.99,.80)],False,False,crease=40); lathe('water' if False else 'plastic_gloss#7a4a0c',[(0,.848),(.0001,.848)],3) if False else dq('plastic_gloss#8a5a12',(0,.848,-.02),.335,.455,'+y')
    for i,s in enumerate((-1,1)):
        with node('basket_'+('l' if s<0 else 'r'),(s*.085,.90,-.02),type='slide',axis='y',range=(0,.18)):
            T=lambda k,y: [(s*.085+x*k,y,-.02-z*k) for x,z in rrect(.150,.38,.015,2)]; loft('mesh_wire*0.9',[T(.94,.80),T(1.,.895)],True,False,crease=30); tube(ST,T(1.0,.895),.003,5,closed=True); tube(ST,[(s*.085,.895,.17),(s*.085,.94,.23),(s*.085,.955,.42)],.006,8,fil=.03); cyl('plastic#15171a',.013,.36,.48,s*.085,.955,axis='z',s=10)
            fries(s*.085,.835,-.02,.13,.34,70 if L()==0 else 24)
    box(SS,-.195,.195,.62,.78,.32,.345,.004); [lathe('metal_dark',[(.024,.345),(.022,.370),(0,.371)],16,x,.70,0,axis='z') for x in(-.09,.09)]; cyl('em_led_red',.006,.345,.350,0,.70,axis='z',s=10,b=0); box(SS,-.19,.19,.15,.60,.32,.335,.003); bar(SS,.14,.42,.335,.14,vert=True); cbox(-.21,.21,0,.90,-.35,.35)
def fries(x,y,z,w,d,n,c='#e8b04a'):
    if L()>1: return
    g=rng(); [ (lambda a,l,p: box_(p,a,l,c))(g.uniform(0,PI),g.uniform(.05,.075),(x+g.uniform(-w/2+.03,w/2-.03),y+g.uniform(0,.05),z+g.uniform(-d/2+.03,d/2-.03))) for _ in range(n)]
def box_(p,a,l,c):
    with at(*p,ry=math.degrees(a),rx=rnd(-25,25),rz=rnd(-20,20)): box('crust'+c,-l/2,l/2,-.0045,.0045,-.0045,.0045,0)
@prop('chicken_rotisserie',RT,(1.25,1.95,.72),mass=190,rooms=['restaurant','polleria','kitchen_pro'],breaks=(14,'glass'),**CK,notes='pollo a la brasa oven; node spit (spin x); glowing coals em_glow; doors door_l/door_r')
def f():
    box(SS,-.60,.60,.62,.70,-.34,.32,.004); [box(SS,s*.60-(.05 if s>0 else 0),s*.60+(0 if s>0 else .05),.70,1.72,-.34,.32,.004) for s in(-1,1)]; box(SS,-.62,.62,1.72,1.90,-.35,.35,.006); box('brick*0.7',-.55,.55,.70,1.72,-.34,-.29,0); [box('brick*0.7',s*.549-.004,s*.549+.004,.70,1.72,-.30,.26,0) for s in(-1,1)]; cyl(SS,.10,1.90,1.95,-.30,-.10,s=20); leg4(.55,.28,.62,r=.022); box(SS,-.55,.55,.22,.245,-.30,.30,.003); text('metal_dark','POLLOS A LA BRASA',.062,.006,0,1.782,.35,font='Lobster') if L()<3 else None
    # coals
    box('metal_dark',-.54,.54,.70,.76,-.28,.24,0); g=np.random.default_rng(4)
    if L()<2: [sphere('metal_dark*0.35' if i%3 else 'em_coal',g.uniform(.018,.034),g.uniform(-.50,.50),.765+g.uniform(0,.015),g.uniform(-.25,.18),7) for i in range(90 if L()==0 else 34)]
    else: dq('em_coal',(0,.765,-.03),1.0,.40,'+y',off=0)
    with node('spit',(0,1.27,-.02),type='spin',axis='x',rpm=4):
        cyl(ST,.012,-.56,.56,1.27,-.02,axis='x',s=8); [lathe(ST,[(.265,-.004),(.27,-.004),(.27,.004),(.265,.004)],24,s*.52,1.27,-.02,axis='x') for s in(-1,1)] if L()<2 else None
        for a in range(4):
            y,z=1.27+.235*math.sin(a*PI/2+.4),-.02+.235*math.cos(a*PI/2+.4); cyl(ST,.006,-.54,.54,y,z,axis='x',s=6)
            for i in range(4):
                with at(-.375+i*.25,y,z,rx=-math.degrees(a*PI/2+.4)+90): chicken(0,0,0)
        [tube(ST,[(s*.52,1.27+.26*math.sin(a),-.02+.26*math.cos(a)),(s*.52,1.27-.26*math.sin(a),-.02-.26*math.cos(a))],.006,5) for s in(-1,1) for a in(.4,.4+PI/2)] if L()<2 else None
    for s,nm in((-1,'door_l'),(1,'door_r')):
        x0,x1=(-.55,-.003) if s<0 else (.003,.55)
        with node(nm,(s*.55,.72,.32),type='hinge',axis='y',range=(0,-110) if s<0 else (0,110)): frame(SS,x0,x1,.72,1.70,.32,.345,.035); pane(x0+.035,x1-.035,.755,1.665,.333); hx=x1-.018 if s<0 else x0+.018; tube(BK,[(hx,1.10,.345),(hx,1.10,.385),(hx,1.34,.385),(hx,1.34,.345)],.009,8,fil=.015)
    light((0,1.66,.1),(1,.72,.42),500,(0,-1,-.2),'point',mat='em_warm'); cyl('em_warm',.012,-.45,.45,1.69,.20,axis='x',s=8); [cb('wood_ext*0.6',-.42+i*.14,.245+(i%2)*.0,0,.12,.10,.40,.01) for i in range(7)] if L()<2 else None; cbox(-.62,.62,0,1.92,-.35,.35)
def chicken(x,y,z,s=1.,c='#c8762a'):
    f=S.u(S.ell((0,0,0),(.055,.052,.082)),S.ell((0,.014,.030),(.048,.048,.055)),*[S.cap((sx*.042,-.004,-.040),(sx*.060,-.030,-.008),.030,.020) for sx in(-1,1)],*[S.cap((sx*.060,-.030,-.008),(sx*.040,-.018,-.075),.016,.010) for sx in(-1,1)],*[S.cap((sx*.050,.010,.040),(sx*.074,-.010,.010),.016,.012) for sx in(-1,1)],k=.012)
    with at(x,y,z,s=s): sdf('crust'+c,f,(-.10,-.07,-.11),(.10,.08,.11),.0055,330,key='ck',vcf=lambda V: np.clip(1.05-.55*np.clip((np.abs(V[:,0])-.03)/.05,0,1)[:,None]*np.array([.6,.8,1.])-.25*np.clip(np.sin(V[:,2]*70+V[:,0]*50),0,1)[:,None],0,1))
@prop('salad_bar',RT,(1.60,1.42,.80),mass=120,rooms=['restaurant','buffet'],breaks=(10,'glass'),**CK)
def f():
    box('wood_oak',-.80,.80,.10,.80,-.38,.38,.004,grain='x'); box('plastic#1d2022',-.76,.76,0,.10,-.34,.34,0); prism(SS,[(-.80,-.40),(.80,-.40),(.80,.40),(-.80,.40)],.80,.88,'xz',b=.005,holes=[[(-.74,-.30),(.74,-.30),(.74,.30),(-.74,.30)]]); box('metal_dark',-.74,.74,.795,.80,-.30,.30,0)
    F=['greens','meat','greens#ff6a40','leaf','greens#f0c030','greens#ffffff','crust','meat#a03020']
    for i in range(4):
        for j in range(2): 
            k=(i+j*4); x=-.555+i*.37; z=.148-j*.296; f_=('greens','greens#ff7a50','greens#f0d040','crust#d9a050','greens#c2d890','meat','greens#e8e0d0','greens#b04060')[k]; steelpan(x,.81,z,.355,.285,.072,f_,.72)
            if L()<2: tube(ST,[(x+.06,.86,z+.02),(x+.16,.935,z+.10)],.004,5); sphere(ST,.022,x+.06,.862,z+.02,8,sy=.5)
    [tube(SS,[(s*.77,.88,0),(s*.77,1.28,0)],.012,10) for s in(-1,1)]; tube(SS,[(-.77,1.28,0),(.77,1.28,0)],.012,10); 
    for s in(-1,1):
        n_=np.array([0,.90,s*.43]); quad_glass([(-.79,1.40,s*.05),(.79,1.40,s*.05),(.79,1.16,s*.37),(-.79,1.16,s*.37)])
    [tube(SS,[(x,1.28,0),(x,1.385,s*.055)],.006,6) for x in(-.6,.6) for s in(-1,1)] if L()<2 else None; tube(SS,[(-.80,.72,.44),(.80,.72,.44)],.012,8); [tube(SS,[(x,.72,.38),(x,.72,.44)],.008,6) for x in(-.7,0,.7)] if L()<2 else None; plates_(-.0,1.0,0,1) if False else None
    dq('em_cool',(0,1.262,0),1.40,.02,'-y'); light((0,1.25,0),(1,.95,.86),500,(0,-1,0),'spot',160,mat='em_cool'); cbox(-.80,.80,0,.90,-.40,.40); cbox(-.8,.8,1.1,1.42,-.38,.38)
def quad_glass(P,mat='glass_clear'):
    P=np.array(P,float); n=np.cross(P[1]-P[0],P[3]-P[0]); n/=np.linalg.norm(n); emit(mat,P+n*.003,[n]*4,[(0,0),(1,0),(1,1),(0,1)],[(0,1,2),(0,2,3)]); emit(mat,P-n*.003,[-n]*4,[(0,0),(1,0),(1,1),(0,1)],[(0,2,1),(0,3,2)])
def pastry(kind,x,y,z,ry=0,s=1.):
    with at(x,y,z,ry=ry,s=s):
        if kind=='empanada': sdf('crust#e8a850',S.inter(S.ell((0,.012,0),(.068,.026,.048)),lambda P: np.maximum(-P[:,1],-P[:,2]-.020)),(-.08,-.002,-.03),(.08,.045,.06),.004,220,key='emp'); [box('crust#d9963a',.062*math.cos(a)-.007,.062*math.cos(a)+.007,.002,.014,-.0+.046*math.sin(a)-.005,.046*math.sin(a)+.006,.001) for a in np.linspace(.15,PI-.15,9)] if L()==0 else None
        elif kind=='alfajor': lathe('crust#e8c890',[(0,0),(.032,0),(.034,.003),(.033,.010)],16); lathe('plastic_gloss#6a3410',[(.0325,.010),(.0335,.014),(.0325,.018)],16); lathe('crust#f4e6c8',[(.033,.018),(.034,.024),(.031,.028),(0,.029)],16)
        elif kind=='cupcake': lathe('paper#7a4a2a',[(0,0),(.022,0),(.031,.034)],14); lathe('cotton#f4d8d8',[(.034,.034),(.036,.042),(.030,.054),(.024,.060),(.026,.064),(.014,.076),(.006,.084),(0,.086)],14); sphere('plastic_gloss#b8101a',.007,0,.088,0,8)
        elif kind=='roll': food('bun',0,0,0,1,L=1)
        elif kind=='tart': lathe('crust#d9a050',[(0,0),(.036,0),(.044,.020),(.041,.021),(.037,.014)],16); lathe('plastic_gloss#f0c030',[(.038,.016),(0,.019)],14); [sphere('plastic_gloss#a81028',.009,.02*math.cos(a),.024,.02*math.sin(a),8) for a in(0,1.6,3.1,4.7)] if L()<2 else None
@prop('bakery_case',RT,(1.40,1.34,.76),mass=150,rooms=['bakery','cafe'],breaks=(16,'glass'),**CK,notes='curved front glass; clerk side -z')
def f():
    box('wood_walnut',-.70,.70,.10,.52,-.36,.36,.003,grain='x'); box('plastic#1c1f21',-.66,.66,0,.10,-.32,.30,0); box(SS,-.70,.70,.52,.56,-.37,.38,.004); [prism('glass_clear' if False else SS,[(-.36,.56),(-.33,.56),(-.33,1.30),(-.36,1.30)],s*.70-.012,s*.70+.012,'zy',b=.002) for s in(-1,1)]; box(SS,-.70,.70,1.28,1.31,-.37,.02,.004)
    C=[(.365,.56),(.37,.80),(.35,.98),(.29,1.13),(.19,1.24),(.02,1.30)]; Cc=cr(C,4); 
    def gl(u,v): i=v*(len(Cc)-1); return (u-.5)*1.39,np.interp(i,range(len(Cc)),[p[1] for p in Cc]),np.interp(i,range(len(Cc)),[p[0] for p in Cc])
    surf('glass_clear',gl,1,14,two=True,mn=1); [prism_glass(s*.70,[(-.33,.56)]+C+[(-.33,1.30)]) for s in(-1,1)]
    for y,d in((.80,.30),(1.03,.20)): pane_y(y,-.68,.68,-.33,d,edge='alu'); pricerail_(y,d)
    dq('em_warm',(0,1.279,-.10),1.30,.02,'-y'); light((0,1.25,-.05),(1,.86,.66),500,(0,-1,.2),'point',mat='em_warm'); box('marble',-.68,.68,.56,.575,-.33,.34,0)
    P=[(.576,(-.20,.0,.20),(('empanada',.155),('roll',.12),('tart',.10))),(.804,(-.22,-.05,.13),(('alfajor',.078),('cupcake',.085),('empanada',.155))),(1.034,(-.24,-.10,.06),(('cupcake',.085),('alfajor',.078),('tart',.10)))]
    FAR=dict(empanada=('#dc9a42',.034),roll=('#cf9448',.042),tart=('#bd7a36',.020),alfajor=('#d4b27a',.026),cupcake=('#dcb4ae',.072))
    for y,zs,ks in P:
        x=-.64
        for k,w in ks:
            q=int(.40/w); cp,hp=FAR[k]
            if L()<2: box('steel_smooth',x,x+.40,y,y+.004,zs[0]-.06,zs[-1]+.07,.001)
            else:       # far: the rows behind as one mass
                with keep(): box('crust'+cp,x+.01,x+.39,y,y+hp,zs[0]-.05,zs[L()-1]+(-.05 if L()==2 else .05),0)
            for z in (zs if L()<2 else zs[-1:] if L()==2 else ()):
                with bias(1): [pastry(k,x+(i+.5)*.40/q,y+.004,z+rnd(-.006,.006),ry=rnd(-12,12) if k=='empanada' else rnd(0,360)) for i in range(q)]
            x+=.44
    if L()<2: food('carrotcake',.42,1.314,-.18,1.0); lathe('glass_clear',[(.15,0),(.15,.10),(.10,.16),(.02,.185)],22,.42,1.314,-.18); sphere('chrome',.013,.42,1.505,-.18,10); lathe('porcelain',[(0,0),(.155,0),(.165,.006),(0,.008)],24,.42,1.308,-.18)
    cbox(-.70,.70,0,1.0,-.36,.37); cbox(-.70,.70,1.0,1.31,-.36,.25); sup(1.31,-.66,.24,-.35,.0)
def prism_glass(x,poly): 
    P=[(x,b,a) for a,b in poly]; t=np.array(earcut([(a,b) for a,b in poly])).reshape(-1,3); 
    for n in(1,-1):
        V=np.array(P)+[n*.003,0,0]; f=t.copy(); c=np.cross(V[f[:,1]]-V[f[:,0]],V[f[:,2]]-V[f[:,0]])[:,0]; f[c*n<0]=f[c*n<0][:,[0,2,1]]; emit('glass_clear',V,[(n,0,0)]*len(V),[(a,b) for a,b in poly],f)
def pricerail_(y,d):
    if L()<2: box('plastic_gloss#f4f4f2',-.68,.68,y-.022,y+.002,d,d+.003,0); [tag('a_street:precio2',-.5+i*.25,y-.010,d+.004,.05,.022,rx=0) for i in range(5)]
@prop('coffee_machine',RT,(.78,.56,.56),mount='table',mass=52,rooms=['cafe','bakery','restaurant'],mat='metal',cat='restaurant',breaks=(5,'metal'),lods=4,notes='two-group espresso machine')
def f():
    [cyl(ST,.022,0,.07,sx*.33,sz*.20,s=12) for sx in(-1,1) for sz in(-1,1)]; box(ST,-.38,.38,.07,.13,-.25,.25,.006); dq('steel_perf',(0,.1305,.10),.66,.26,'+y'); box('metal_dark',-.35,.35,.115,.1295,-.03,.235,0) if False else None; box('lacquer#8a1c18',-.38,.38,.13,.36,-.25,-.06,.006); prism('lacquer#8a1c18',[(-.25,.36),(.10,.36),(.125,.395),(.125,.44),(-.25,.44)],-.38,.38,'zy',b=.006); [box(ST,s*.385-.008,s*.385+.008,.07,.47,-.26,.14,.004) for s in(-1,1)]; box(ST,-.38,.38,.44,.455,-.25,.12,.003); [tube(ST,[(-.37,.50,z),(.37,.50,z)],.006,8) for z in(-.24,.11)]; [tube(ST,[(s*.37,.50,-.24),(s*.37,.50,.11)],.006,8) for s in(-1,1)]; [cyl(ST,.005,.455,.50,sx*.37,z,s=6) for sx in(-1,1) for z in(-.24,.11)]
    text('chrome','FARALLON',.030,.003,0,.402,.1255,font='Playfair Display') if L()<2 else None
    for s in(-1,1):
        x=s*.17; lathe('chrome',[(.036,.27),(.040,.275),(.040,.315),(.036,.33),(.036,.37)],22,x,0,.055); cyl(ST,.033,.245,.272,x,.055,s=20); tube('chrome',[(x,.256,.085),(x,.250,.15)],.009,8); tube(BK,[(x,.250,.145),(x,.236,.245)],.0135,10); [tube('chrome',[(x+d*.012,.245,.055),(x+d*.012,.222,.060)],.005,6) for d in(-1,1)]; box('plastic_gloss#0b0c0d',x-.055,x+.055,.375,.425,.1255,.1275,.001) if False else None; [cyl('em_led_white',.005,.1255,.1275,x-.04+i*.02,.372+.0,axis='z',s=8,b=0) for i in range(5)] if L()==0 else None
        tube('chrome',[(s*.33,.33,.10),(s*.34,.30,.16),(s*.345,.17,.17)],.0055,8,fil=.03); sphere(BK,.015,s*.33,.345,.13,10); cup_(x+.0,.133,.06) if L()<2 else None
    lathe('plastic#f2f0e8',[(.026,0),(.027,.004),(.022,.006)],20,0,.32,.126,axis='z'); dq('a_panel:gauge_bar',(0,.32,.131),.046,.046) if L()<2 else None
    if L()<2: [cup_(-.28+i*.08,.456,-.05+j*.085) for i in range(8) for j in(-1,0,1) if (i*3+j)%5!=2]
    cbox(-.39,.39,0,.50,-.26,.16); sup(.456,-.36,.36,-.23,.10)
def cup_(x,y,z,c='#f3f1ea',s=1.):
    if L()>1: return
    with bias(1): lathe('porcelain'+c,[(0,0),(.019*s,0),(.030*s,.030*s),(.034*s,.052*s),(.032*s,.0525*s),(.027*s,.030*s),(.016*s,.006*s),(0,.005*s)],16,x,y,z,crease=50)
@prop('coffee_grinder',RT,(.20,.58,.36),mount='table',mass=11,rooms=['cafe','bakery'],mat='metal',cat='restaurant',breaks=(4,'plastic'))
def f():
    loft('lacquer#1c1e20',[[(x,0,-z) for x,z in rrect(.18,.30,.03,3)],[(x,.03,-z) for x,z in rrect(.19,.31,.035,3)],[(x,.05,-z-.02+.02) for x,z in rrect(.16,.22,.04,3)],[(x,.30,.03-z) for x,z in rrect(.15,.20,.04,3)],[(x,.335,.03-z) for x,z in rrect(.13,.15,.05,3)]],True,True,crease=40); lathe('metal_dark',[(.055,.33),(.058,.345),(.045,.352)],20,0,0,.02); lathe('glass_tint#c9b8a0',[(.040,.35),(.050,.37),(.085,.45),(.088,.54),(.084,.54)],24,0,0,.02); lathe('soil#6a3c1c',[(0,.36),(.045,.37),(.078,.445),(.076,.47),(.02,.485),(0,.486)],20,0,0,.02,g=False); lathe('plastic#141516',[(.088,.538),(.090,.548),(.06,.556),(0,.557)],22,0,0,.02); box('chrome',-.03,.03,.22,.255,.11,.165,.006); [tube(ST,[(s*.026,.17,.09),(s*.026,.165,.17)],.004,6) for s in(-1,1)]; box('chrome',-.05,.05,.028,.033,.04,.15,.002)
    ccyl(.09,0,.55)
@prop('bar_counter',RT,(2.0,1.12,.72),mass=140,mat='wood',rooms=['bar','cafe','restaurant'],breaks=(10,'wood'),cat='restaurant',anchored=True,lods=4,notes='2 m module chains in x; customers at +z; brass foot rail')
def f():
    W_='wood_walnut'; box(W_,-1,1,.08,1.06,.17,.20,.001,grain='x'); [frame(W_,-1+i*.5+.02,-1+i*.5+.48,.16,.98,.20,.216,.06,.004) for i in range(4)]; box('plastic#17191b',-1,1,0,.08,-.26,.15,0); prism('marble#3a3f42',[(-1,-.30),(1,-.30),(1,.36),(-1,.36)],1.06,1.10,'xz',b=.005) if False else box('wood_walnut*0.8',-1,1,1.06,1.10,-.10,.36,.006,bs=2,grain='x'); [box(W_,s*1-(.02 if s>0 else 0),s*1+(0 if s>0 else .02),.08,1.06,-.28,.17,.001,grain='y') for s in(-1,1)]; box(SS,-1,1,.86,.90,-.32,.16,.003); box(SS,-.98,.98,.40,.42,-.28,.16,.002)
    tube('brass',[(-1,.20,.33),(1,.20,.33)],.022,14); [ (tube('brass',[(x,.20,.33),(x,.20,.21)],.010,8),cyl('brass',.028,.20,.208,x,.20,axis='z',s=14)) for x in(-.75,.25)]
    if L()<2: [G['drinks'][k][0](-.85+i*.10,.421,.02,ry=180) for i,k in enumerate(('ron','gin','vodka','pisco_a','whisky','licor'))]; [glass_(-.2+i*.085,.421,-.05+j*.09) for i in range(8) for j in(0,1)]; lathe('steel_smooth',[(0,0),(.10,0),(.105,.14),(.108,.14),(.103,-.002),(0,-.002)][::-1],20,.6,.90,-.10) if False else None
    cbox(-1,1,0,1.10,-.30,.36); sup(1.10,-.98,.98,-.08,.34); sup(.90,-.98,.98,-.30,-.02)
def glass_(x,y,z,h=.12,r=.034,fill=None): 
    if L()<2: lathe('glass_clear',[(0,.004),(r*.80,0),(r*.86,.004),(r,h),(r*.96,h),(r*.80,.010),(0,.012)],14,x,y,z,crease=60,g=False)
def wine_(x,y,z,hang=False):
    if L()<2: 
        with at(x,y,z,rx=180 if hang else 0): lathe('glass_clear',[(0,0),(.032,0),(.030,.003),(.005,.007),(.004,.075),(.012,.082),(.034,.105),(.038,.130),(.030,.175)],14,crease=60,g=False)
@prop('bar_shelf',RT,(1.80,2.20,.40),ld=.5,mass=120,mat='wood',rooms=['bar','restaurant'],breaks=(24,'glass'),cat='restaurant',anchored=True,lods=4,notes='back bar with ~70 bottles; warm strip lights em_warm; stands against a wall')
def f():
    W_='wood_walnut'; box(W_,-.90,.90,0,.90,-.18,.18,.003,grain='x'); [frame(W_,-.90+i*.45+.01,-.90+i*.45+.44,.06,.86,.18,.196,.05,.003) for i in range(4)]; [knob('brass',-.90+i*.45+(.39 if i%2==0 else .06),.50,.196) for i in range(4)]; box('granite',-.92,.92,.90,.93,-.20,.20,.004); [box(W_,x-.02,x+.02,.93,2.14,-.18,.06,.003,grain='y') for x in(-.88,0,.88)]; box(W_,-.92,.92,2.14,2.20,-.20,.10,.006,bs=2,grain='x'); dq('mirror',(0,1.53,-.170),1.76,1.20); box(W_,-.88,.88,.93,2.14,-.19,-.172,0)
    ids=['pisco_a','ron','whisky','gin','vodka','licor','pisco_b','vino_a','vino_b']; 
    for i,y in enumerate((1.30,1.70)): 
        for s in(-1,1): x0,x1=(-.86,-.02) if s<0 else (.02,.86); box('glass_frost' if False else W_,x0,x1,y-.022,y,-.17,.05,.002,grain='x'); dq('em_warm',((x0+x1)/2,y-.0222,-.14),.80,.012,'-y'); goods.row('drinks',ids[i*2+(s>0):]+ids[:i*2+(s>0)],x0+.01,x1-.01,y,.035,.17,.36)
    for s in(-1,1): x0,x1=(-.86,-.02) if s<0 else (.02,.86); goods.row('drinks',ids[3+(s>0):]+ids[:3+(s>0)],x0+.01,x1-.01,.931,.03,.17,.34)
    [wine_(-.80+i*.10,2.12,-.02,hang=True) for i in range(17) if abs(-.80+i*.10)>.05]; [tube('brass',[(-.86,2.115,z),(.86,2.115,z)],.003,5) for z in(-.05,.01)] if L()<2 else None
    [light((s*.45,1.66,-.10),(1,.74,.45),180,(0,-1,.3),'point',mat='em_warm') for s in(-1,1)]; cbox(-.92,.92,0,.93,-.2,.2); cbox(-.9,.9,.93,2.2,-.2,.07); sup(.93,-.88,.88,.07,.19)
@prop('beer_tap',RT,(.46,.50,.30),mount='table',mass=14,mat='metal',cat='restaurant',rooms=['bar'],breaks=(3,'metal'))
def f():
    m='brass'; lathe(m,[(.055,0),(.058,.006),(.030,.016),(.026,.03),(.026,.24)],22); cyl(m,.040,-.20,.20,.275,0,axis='x',s=24,b=.006); [sphere(m,.040,s*.205,.275,0,16,sx=.5) for s in(-1,1)]
    for i,(c,t) in enumerate((('#c9971a','Garza'),('#7a1c14','Roja'),('#1a1c1e','Negra'))):
        x=-.13+i*.13; tube('chrome',[(x,.275,.03),(x,.275,.085),(x,.255,.105),(x,.205,.108)],.009,10,fil=.015); cyl('chrome',.012,.262,.292,x,.085,s=12); tube('chrome',[(x,.290,.085),(x,.318,.092)],.005,6); 
        with at(x,.315,.092,rx=8): prism('lacquer'+c,[(-.014,0),(.014,0),(.024,.05),(.022,.13),(0,.15),(-.022,.13),(-.024,.05)],-.010,.010,b=.004); text('plastic#f4ead0',t,.016,.001,0,.075,.010,font='Lobster') if L()<2 else None
    box(ST,-.21,.21,0,.018,.03,.16,.003); dq('steel_perf',(0,.0185,.095),.40,.115,'+y'); cbox(-.21,.21,0,.36,-.06,.16)
def neckform(x,y,z,h=.235):
    T_=lambda q: [tuple(p) for p in q]; P=[(-.058,0),(.058,0)]+T_(cr([(.066,.02),(.076,.10),(.066,.150),(.036,.172),(.029,.200),(.027,h)],3))+T_(cr([(-.027,h),(-.029,.200),(-.036,.172),(-.066,.150),(-.076,.10),(-.066,.02)],3))
    with at(x,y,z,rx=-12): prism('velvet#e8e2d6',P,0,.012,b=.004)
    box('velvet#e8e2d6',x-.05,x+.05,y,y+.10,z-.045,z-.035,.002) if L()<2 else None
@prop('display_jewelry',RT.replace('restaurant','shop'),(1.0,1.18,.52),mass=68,mat='glass',cat='shop',rooms=['jewelry'],anchored=True,lods=4,breaks=(16,'glass'),notes='velvet busts, rings and watches; clerk side -z')
def f():
    box('wood_walnut',-.50,.50,.08,.80,-.25,.25,.003,grain='x'); [frame('wood_walnut',-.5+i*.333+.01,-.5+i*.333+.323,.14,.74,.25,.262,.03,.003) for i in range(3)]; box('plastic#17191b',-.47,.47,0,.08,-.22,.22,0); box('brass',-.505,.505,.80,.812,-.255,.255,.002); box('velvet#20242c',-.485,.485,.812,.822,-.235,.235,.001); [box('brass',sx*.497-.006,sx*.497+.006,.812,1.15,sz*.247-.006,sz*.247+.006,.001) for sx in(-1,1) for sz in(-1,1)]; [box('brass',-.5,.5,1.144,1.156,sz*.247-.006,sz*.247+.006,.001) for sz in(-1,1)]; [box('brass',sx*.497-.006,sx*.497+.006,1.144,1.156,-.247,.247,.001) for sx in(-1,1)]; pane(-.49,.49,.815,1.145,.249); [pane_x(s*.499,.815,1.145,-.24,.24) for s in(-1,1)]; pane_y(1.158,-.50,.50,-.25,.25); dq('em_warm',(0,1.143,.225),.96,.008,(0,-1,-.5)); light((0,1.12,.18),(1,.9,.72),220,(0,-1,-.3),'point',mat='em_warm')
    if L()<3:
        for i,x in enumerate((-.34,0,.34)):
            neckform(x,.822,-.045)
            if L()<2: t=np.linspace(0,2*PI,36 if L()==0 else 16,endpoint=False); tube(('brass','chrome','brass')[i],np.c_[x+.040*np.sin(t)*(1-.25*(np.cos(t)<0)*np.cos(t)**2),.965+(.075*np.cos(t)),-.045+.0145-(.965+.075*np.cos(t)-.822)*.21],.0015,4,closed=True,g=False); sphere(('lacquer#1a6a4a','lacquer#a81028','lacquer#1f4fa8')[i],.0070,x,.884,-.040,8)
        for i in range(10): x=-.40+i*.089; box('velvet#e8e2d6',x-.022,x+.022,.822,.846,.045,.085,.004); lathe('brass' if i%2 else 'chrome',[(.0085,-.0014),(.0100,0),(.0085,.0014),(.0080,0),(.0085,-.0014)],14,x,.853,.065,axis='z') if L()==0 else None; sphere('glass_bottle#d9ecff' if i%3 else 'lacquer#a81028',.0035,x,.8645,.065,6) if L()==0 else None
        for i in range(5): x=-.36+i*.18; lathe('velvet#3a2a30',[(.024,-.03),(.024,.03)],12,x,.846,.155,axis='x',g=False,caps=True); lathe(('brass','chrome')[i%2],[(.0265,-.012),(.0275,0),(.0265,.012)],14,x,.846,.155,axis='x') if L()<2 else None; cyl('plastic#f4f2ea',.014,.872,.8745,x,.158,s=14,b=0) if L()==0 else None
    cbox(-.50,.50,0,1.16,-.25,.25); sup(1.16,-.48,.48,-.23,.23)
@prop('book_display',RT.replace('restaurant','shop'),(1.20,1.50,.62),ld=.6,mass=70,mat='wood',cat='shop',rooms=['bookshop','library'],anchored=True,lods=4,breaks=(8,'wood'),notes='tiered book table')
def f():
    W_='wood_oak'; box(W_,-.60,.60,.06,.62,-.30,.30,.003,grain='x'); box('plastic#17191b',-.57,.57,0,.06,-.27,.27,0); box(W_,-.60,.60,.62,1.0,-.30,-.02,.003,grain='x'); box(W_,-.60,.60,1.0,1.46,-.30,-.28,.002); [box(W_,s*.59-.01,s*.59+.01,1.0,1.46,-.30,-.10,.002,grain='y') for s in(-1,1)]; g=rng()
    def bk(x,y,z,k,w=.15,h=.22,t=.022,ry=0,flat=True,lean=0):
        with at(x,y,z,ry=ry,rx=-90 if flat else -lean):
            box('paper#efe8d6',-w/2+.003,w/2-.004,-h/2+.003,h/2-.003,0,t,0); dq(f'a_books:c{k%8}',(0,0,t+.0005),w,h); dq(f'a_books:c{k%8}',(0,0,-.0005),w,h,'-z'); dq(f'a_books:s{k%40}',(-w/2,0,t/2),t+.001,h,'-x')
    for i in range(6): 
        x=-.49+i*.196
        for q in range(5 if L()<2 else 1): bk(x+g.uniform(-.004,.004),.621+q*.0225+(0 if L()<2 else .09),.14,i,ry=g.uniform(-3,3)) if L()<2 else bk(x,.621,.14,i,t=.11)
        for q in range(4 if L()<2 else 1): bk(x+g.uniform(-.004,.004),1.001+q*.0225,-.17,i+3,ry=g.uniform(-3,3)) if L()<2 else bk(x,1.001,-.17,i+3,t=.09)
        bk(x,1.215,-.255,i+5,flat=False,lean=8,h=.24,w=.165,t=.018)
    text('metal_dark','NOVEDADES',.05,.004,0,.30,.30,font='Abril Fatface') if L()<2 else None; cbox(-.6,.6,0,.72,-.3,.3); cbox(-.6,.6,.72,1.46,-.3,-.02)
