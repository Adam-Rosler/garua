"""Additions beyond PROPS.md: what makes a Miraflores pavement read as Miraflores."""
from kit import *
from parts import *
import edible
from props_03_vendors import trike, spoked, paper
from props_16_leisure import blossom, flame
from wear import fold, stack, shirt
from props_13_food import plates_
SV='street_vendors'; SF='street_furniture'; MB='marea'
AN=dict(anchored=True,lods=4)
@prop('cart_icecream',SV,(1.9,2.3,2.8),mass=105,mat='metal',breaks=(9,'metal'),knock=480,lods=4,seed='cart_fruit',notes='ice-cream tricycle of Heladeria Pinguino Timido; insulated box at +z, saddle at -z; nodes lid_a, lid_b (hinge x)')
def f():
    B='paint_aged#f4f1e6'; C_='paint#7cc4d0'; trike('paint_aged#2a6f86',False); m='paint#f2efe2'
    prism(m,rrect(1.06,1.02,.07,4,0,.60),.47,1.00,'xz',b=.012); prism(C_,rrect(1.075,1.035,.075,4,0,.60),.47,.56,'xz',b=.004); prism(C_,rrect(1.075,1.035,.075,4,0,.60),.955,.985,'xz',b=.004); [box('galv',sx*.42-.02,sx*.42+.02,.44,.47,.12,1.08,.002) for sx in(-1,1)]
    for z,nm in((.36,'lid_a'),(.83,'lid_b')):
        with node(nm,(0,1.0,z-.20),type='hinge',axis='x',range=(0,-95)): prism('plastic#e9e6da',rrect(.86,.40,.05,4,0,z),1.0,1.035,'xz',b=.010); bar('chrome',0,1.055,z+.10,.16) if False else tube('chrome',[(-.07,1.035,z+.12),(-.07,1.058,z+.12),(.07,1.058,z+.12),(.07,1.035,z+.12)],.005,6,fil=.01)
    # penguin art on the sides and the front, lettering
    for s in(-1,1): dq('a_ads:sh_pinguino',(s*.5375,.757,.90),.265,.38,'+x' if s>0 else '-x',off=.0015)
    for s in(-1,1):
        with at(s*.531,.80,.43,ry=90*s): text('paint#1d2c3a','Pingüino',.105,.003,0,-.02,0,font='Baloo 2' if False else 'Lobster'); text('paint#c9302a','Tímido',.085,.003,0,-.150,0,font='Lobster')
    dq('a_ads:sh_pinguino',(-.33,.757,1.1115),.265,.38,off=.0015)
    with at(.16,.80,1.1105): text('paint#1d2c3a','Pingüino',.095,.003,0,-.02,0,font='Lobster'); text('paint#c9302a','Tímido',.080,.003,0,-.140,0,font='Lobster')
    # horn, price board, umbrella
    lathe('brass',[(.004,0),(.006,.06),(.014,.12),(.034,.155),(.036,.158),(.033,.156)],16,.30,1.02,.02,axis='z',crease=80) if L()<3 else None; sphere('rubber',.030,.30,1.02,-.01,12)
    box('plastic#ffffff',-.46,-.18,1.03,1.40,.10,.106,.001); paper_=[('#d8443a',),('#7a4a2a',),('#e8b830',),('#5aa04a',)]; [ (box('plastic_gloss'+c,-.43+i%2*.135,-.33+i%2*.135,1.25-i//2*.15,1.35-i//2*.15,.106,.109,.012),box('wood_light',-.385+i%2*.135,-.375+i%2*.135,1.215-i//2*.15,1.25-i//2*.15,.106,.108,.001)) for i,(c,) in enumerate(paper_)] if L()<2 else None; [box('galv',x-.006,x+.006,.98,1.04,.095,.102,0) for x in(-.44,-.20)]
    with at(0,0,.60): umbrella(['canvas#f4f1e6','canvas#4fb0c0'],.95,1.92,8,.34,.13,y0=.98)
    cbox(-.54,.54,.3,1.03,.08,1.12); cbox(-.62,.62,0,.66,.3,.95); cbox(-.1,.1,.2,.98,-1.25,.1)
@prop('cart_anticucho',SV,(1.6,2.2,1.0),mass=120,mat='metal',breaks=(10,'metal'),knock=520,lods=4,notes='grill cart of Anticuchos Tia Pocha; vendor at -z; smoke from [-.28,1.02,0]; coals em_coal')
def f():
    R_='paint_aged#a8231c'; SS='steel_brushed'; box(R_,-.70,.70,.34,.88,-.34,.34,.008); box(SS,-.74,.74,.88,.905,-.38,.38,.004); [box('paint#e3b022',-.705,.705,y,y+.018,-.345,.345,.002,skip='+y-y') for y in(.40,.83)]; dq('paint#f2e6c8',(0,.625,.3405),1.24,.36,off=.001); text('paint#a8231c','Anticuchos',.115,.003,0,.635,.3420,font='Lobster'); text('paint#2a2018','TÍA POCHA',.075,.003,0,.500,.3420,font='Alfa Slab One')
    for s in(-1,1): spoked(.24,s*.76,.24,-.10,n=20); tube('galv',[(s*.70,.40,.24),(s*.70,.02,.26)],.016,8); 
    tube('galv',[(-.76,.24,-.10),(.76,.24,-.10)],.013,8); tube('galv',[(-.55,.80,-.36),(-.55,.86,-.66),(.55,.86,-.66),(.55,.80,-.36)],.015,10,fil=.06)
    # grill: brick-lined trough with coals and skewers
    x0,x1=-.68,.12; frame_=[(x0,x1,.905,1.015,-.30,-.27),(x0,x1,.905,1.015,.27,.30),(x0,x0+.03,.905,1.015,-.27,.27),(x1-.03,x1,.905,1.015,-.27,.27)]; [box('metal_dark',*q,.003) for q in frame_]; box('soil#4a4038',x0+.03,x1-.03,.905,.94,-.27,.27,0)
    if L()<2:
        g=rng(); [sphere('metal_dark*0.35' if i%3 else 'em_coal',g.uniform(.020,.032),g.uniform(x0+.06,x1-.06),.945+g.uniform(0,.018),g.uniform(-.23,.23),6,sy=.7) for i in range(64 if L()==0 else 24)]
    else: box('em_coal*0.4',x0+.05,x1-.05,.94,.955,-.24,.24,0)
    n=21 if L()<2 else 9; [cyl('chrome',.0035*(21/n)**.5,-.30,.30,x0+.02+i*(x1-x0-.04)/(n-1),1.018,axis='z',s=5) for i in range(n)]
    from props_17_small import skewer
    if L()<2:
        for i in range(7):
            with at(-.60+i*.10,1.032,.10,ry=90+rnd(-5,5)):
                with bias(1 if L()==0 else 0): skewer(-.10,0,0,.24,f's{i%3}')
    else: [box('meat#d8a080',-.60+i*.10-.012,-.60+i*.10+.012,1.02,1.036,-.12,.02,0) for i in range(7)]
    # right side: pot of ají, plates, corn, brush, napkins
    lathe('steel_smooth',[(0,.906),(.105,.906),(.115,.915),(.118,1.04),(.122,1.045),(.114,1.045),(.110,.93),(0,.925)],24,.32,0,-.18); lathe('plastic_gloss#c8641a',[(0,1.0),(.111,1.0)],20,.32,0,-.18,g=False); tube(SS,[(.34,.99,-.16),(.40,1.15,-.24)],.005,6); plates_(.58,.905,-.18,9,.10); [lathe('plastic_gloss'+c,[(0,.906),(.024,.906),(.026,.915),(.026,1.03),(.010,1.055),(.004,1.085),(0,1.085)],14,x,0,.20) for x,c in((.26,'#d8a01a'),(.33,'#c9302a'),(.40,'#f0ead8'))]; box('paper#f4f2ec',.50,.64,.905,.98,.10,.24,.002)
    if L()<3: [edible.food('camote',.24+i*.05,.906,.02,.55,ry=80+i*20,tint='#ffe2a0',L=1) for i in range(4)]
    awning(['canvas#a8231c','canvas#f4ecd6'],-.80,.80,2.06,-.46,.98,.16,.13,arms=None,w=.20); [box('galv',s*.70-.011,s*.70+.011,.905,1.98,z-.011,z+.011,.002) for s in(-1,1) for z in(-.34,.34)]; tube('galv',[(-.70,1.97,.34),(.70,1.97,.34)],.011,8); [tube('galv',[(s*.70,1.97,-.34),(s*.70,1.90,.34)],.011,8) for s in(-1,1)]
    if L()<2: tube('plastic#151515',[(.1,1.95,0),(.1,1.66,0)],.003,5); bulb(.1,1.60,0,.032)
    light((.1,1.55,0),(1,.82,.55),700,(0,-1,0),'point',mat='em_warm') if True else None; K().info['smoke']=[-.28,1.02,0]; cbox(-.74,.74,0,.91,-.38,.38); cbox(-.68,.12,.9,1.03,-.3,.3); cbox(-.8,.8,1.9,2.2,-.46,.52)
def llama(x,y,z,s=1.,ry=0,c='#f2ead8',scarf='#c9302a'):
    f_=S.u(S.ell((0,.125,-.01),(.050,.052,.085)),S.cap((0,.15,.055),(0,.255,.085),.034,.024),S.ell((0,.272,.105),(.024,.024,.040)),*[S.cap((sx*.026,.10,sz),(sx*.028,.012,sz),.019,.014) for sx in(-1,1) for sz in(.045,-.060)],S.cap((.014,.290,.085),(.020,.325,.080),.007,.005),S.cap((-.014,.290,.085),(-.020,.325,.080),.007,.005),S.cap((0,.155,-.085),(0,.135,-.115),.016,.010),k=.022)
    with at(x,y,z,ry=ry,s=s):
        sdf('boucle'+c,S.disp(f_,lambda P:.0022*np.sin(P[:,0]*230)*np.sin(P[:,1]*210)*np.sin(P[:,2]*220)),(-.08,-.004,-.15),(.08,.34,.17),.0055,560,key='llama')
        if L()<2: [sphere('plastic_gloss#0a0a0a',.0042,sx*.020,.280,.122,6) for sx in(-1,1)]; sphere('plastic#3a2a22',.006,0,.270,.144,6,sy=.7); lathe('cotton'+scarf,[(.031,.195),(.037,.202),(.036,.216),(.029,.222)],12,0,0,.071)
@prop('craft_stall',SV,(2.6,2.45,1.7),mass=95,mat='fabric',breaks=(10,'fabric'),lods=4,anchored=True,ld=.8,notes='Andean crafts: blankets, jumpers, hats, toy llamas; vendor at -z')
def f():
    G_='galv'; [cyl(G_,.016,0,2.05 if z<0 else 2.25,sx*1.20,z,s=10) for sx in(-1,1) for z in(-.75,.62)]; [tube(G_,[(sx*1.20,2.05,-.75),(sx*1.20,2.25,.62)],.014,8) for sx in(-1,1)]; [tube(G_,[(-1.20,y,z),(1.20,y,z)],.014,8) for y,z in((2.05,-.75),(2.25,.62),(1.0,-.75))]
    surf('canvas#2f5f8f',lambda u,v:((u-.5)*2.56,2.075+.215*v-.045*np.sin(np.pi*v)*np.sin(np.pi*u)**.5,-.80+1.55*v),10,5,two=True,flip=True); [surf('canvas#2f5f8f',lambda u,v:((u-.5)*2.56,2.29-.16*(1-v)+.0*u,.755+.008*np.sin(u*31)*(1-v)),16,1,two=True)]
    # back wall of hanging blankets
    for i,(k,w) in enumerate((('manta_a',.62),('kilim',.30),('manta_b',.62),('manta_a',.60),('kilim',.30))):
        x=(-.86,-.37,.12,.76,1.22)[i] if i<4 else 1.12; x=(-.87,-.40,.08,.72,1.12)[i]; w_=w if i<4 else .16; m,rc=rect('a_textile:'+k); h=1.02 if k!='kilim' else 1.0; surf(m,lambda u,v,x=x,w_=w_,h=h,i=i:(x+(u-.5)*w_,2.03-h*(1-v),-.735+.012*np.sin(u*13+i)*(1-v)),8,2,raw=rc,two=True)
        if L()<2 and k!='kilim': n=22 if L()==0 else 10; [box('cotton'+('#c9302a','#e8c040','#f0ead8')[q%3],x-w_/2+(q+.5)*w_/n-.003,x-w_/2+(q+.5)*w_/n+.003,2.03-h-.05,2.03-h,-.737,-.733,0) for q in range(n)]
    # table with cloth
    T=.80; [box('wood_pine',sx*1.02-.02,sx*1.02+.02,0,T-.03,sz-.02,sz+.02,.003) for sx in(-1,1) for sz in(-.12,.52)]; box('plywood',-1.10,1.10,T-.03,T,-.18,.58,.003); m,rc=rect('a_textile:manta_b'); box('linen#7a1f2a',-1.115,1.115,T,T+.004,-.19,.592,.002)
    for k in range(3): surf(m,lambda u,v,k=k:(-1.12+(k+u)*.7467,T+.003-.52*(1-v),.597+.014*np.sin((k+u)*15)*(1-v)),10,3,raw=(rc[0],rc[1],rc[2],rc[1]+(rc[3]-rc[1])*.70),two=True)
    # goods
    for i,(x,z,c,s_) in enumerate(((-.98,.42,'#f4ecdc',.78),(-.82,.46,'#8a5a3a',.70),(-.67,.42,'#f4ecdc',.62),(-.92,.18,'#c8b89a',.86),(-.70,.20,'#4a3a32',.80))): 
        if L()<3 or i in(0,3): llama(x,T+.005,z,s_,ry=(-20,12,30,-8,24)[i],c=c,scarf=('#c9302a','#2a7fa0','#e8b030')[i%3])
    for i,(x,cs) in enumerate(((-.36,('#c9302a','#e8d8b0','#2f5f8f','#3a3a40','#c9a24a')),(-.04,('#e8e0d0','#7a4a3a','#4a6a4a','#c98a2a')),(.28,('#5a2a5a','#2a6a7a','#c94f3a','#f0e8d8','#2a2c30','#8a3a4a')))): stack(['boucle'+c for c in cs],x,T+.005,.30,w=.27,d=.34,h=.040)
    if L()<3: # chullo hats, bags, necklaces
        for i,(x,z,k) in enumerate(((.55,.42,'manta_a'),(.74,.44,'manta_b'),(.93,.40,'manta_a'))):
            m,rc=rect('a_textile:'+k); lathe(m,[(.095,0),(.098,.02),(.088,.09),(.060,.145),(.020,.170),(0,.172)],20,x,T+.005,z,raw=(rc[0],rc[1],rc[2],rc[1]+(rc[3]-rc[1])*.4),g=False); [surf(m,lambda u,v,s=s:(x+s*(.090+.006*v)+0*u,T+.030-.022*v-.0+.0*u,z+(u-.5)*.09*(1-.8*v)),2,2,raw=rc,two=True) for s in()]; sphere('boucle#f0ead8',.018,x,T+.186,z,10)
        [lathe('soil#b87a4a',[(0,0),(.032,.004),(.052,.045),(.044,.085),(.016,.110),(.014,.128),(0,.128)],16,x,T+.005,z) for x,z in((.58,.12),(.71,.08),(.84,.13),(.98,.10))]
        for i in range(9): x=-1.04+i*.052 if i<0 else .44+i*.066; t=np.linspace(0,2*PI,seg(16,8),endpoint=False); tube('plastic_gloss'+('#c9302a','#2a7fa0','#e8b030','#3a7a4a')[i%4],np.c_[x+.022*np.sin(t),1.90-.11+.11*np.cos(t),np.full(len(t),.628+.004*np.sin(t))],.0036,5,closed=True,g=False)
    # jumpers hanging from the front rail and a price sign
    for i,(x,c) in enumerate(((-1.02,'#c9a98a'),(-.82,'#7a2a30'),(-.62,'#2f4a5a'))): shirt(x,2.14,.60,ry=72,mat='boucle'+c,w=.44,l=.58,sl=.30,collar=False,seed=i) if L()<3 else box('boucle'+c,x-.04,x+.04,1.50,2.12,.40,.80,0)
    box('cardboard',1.02-.09,1.02+.09,T+.004,T+.18,.545,.549,0); tagtext('100% alpaca',1.02,T+.12,.5493,.018,'#1a1c20') if L()<2 else None; tagtext('S/ 45',1.02,T+.055,.5493,.040,'#c0201a') if L()<2 else None
    cbox(-1.12,1.12,0,T+.01,-.19,.62); [ccyl(.02,0,2.1,sx*1.2,z) for sx in(-1,1) for z in(-.75,.62)]; cbox(-1.25,1.25,.9,2.05,-.76,-.72)
def bunch(x,y,z,kind,c,n,seed):
    """cut flowers in a bucket; y = bucket rim"""
    g=np.random.default_rng(seed); a=g.uniform(0,2*PI,n); r=np.sqrt(g.uniform(0,1,n)); Pp=np.c_[x+np.cos(a)*r*.115,y+.16+.09*(1-r*r)+g.uniform(-.025,.025,n),z+np.sin(a)*r*.115]
    q=44; a2=g.uniform(0,2*PI,q); r2=np.sqrt(g.uniform(.1,1,q)); h2=g.uniform(-.02,.17,q); leaves('leaf',np.c_[x+np.cos(a2)*r2*.09,y+h2,z+np.sin(a2)*r2*.09],np.c_[np.cos(a2)*.6,np.full(q,.8),np.sin(a2)*.6],.085,('#4f7a40','#3f6434','#6a9a50'),w=.42,seed=seed)
    m=n if L()==0 else max(5,int(n*(1,.6,.35,.2)[L()]))
    for i in range(m):
        p=Pp[i]; d=np.array([p[0]-x,.20,p[2]-z]); d/=np.linalg.norm(d); cc=c[i%len(c)]; k=(1,1.25,1.7,2.3)[L()]
        if L()==0: tube('leaf#5a8a48',[(x+(p[0]-x)*.35,y-.06,z+(p[2]-z)*.35),p],.0022,3,caps=False,g=False)
        if L()==0: blossom(p,d,dict(rose=.030,daisy=.031).get(kind,.042),cc,kind)
        elif kind=='rose': 
            with at(*p,rx=math.degrees(math.atan2(d[2],d[1])),rz=-math.degrees(math.asin(np.clip(d[0],-1,1)))): lathe('velvet'+cc,[(0,-.008),(.0215*k,.010),(.014*k,.030),(0,.028)],7,crease=35,mn=4,g=False)
        else: sphere('velvet'+cc,.022*k,*p,6,sy=.6)
@prop('flower_stall',SV,(2.0,1.35,1.05),mass=70,mat='metal',breaks=(12,'organic'),knock=260,lods=4,ld=.8,notes='three-tier rack with 15 galvanised buckets of cut flowers; customer side +z')
def f():
    P=[('rose',('#b8121e','#c81a28')),('daisy',('#f6f3ea','#f4f0e0')),('rose',('#f0c8c8','#e8a8b0')),('lily',('#e8902a','#f0a030')),('daisy',('#e8c81e','#f0d840')),('rose',('#f4ead8','#f8f0e0')),('daisy',('#a04a9a','#b868b0')),('lily',('#f4e8ec','#e890b0')),('rose',('#e8b818','#f0c830')),('daisy',('#d83a5a','#e85a78')),('lily',('#f2f0e6','#f6f4ee')),('rose',('#c81a48','#b01038')),('daisy',('#f8f6f0','#e8d8f0')),('rose',('#e86a2a','#e8803a')),('lily',('#c8306a','#d84a80'))]
    for r in range(3):
        y=.06+.26*r; z=.30-.32*r; [tube('galv',[(-.95,y,z+dz),(.95,y,z+dz)],.011,6) for dz in(-.10,.10)]; [box('galv',-.95+i*.38-.012,-.95+i*.38+.012,y-.004,y+.004,z-.10,z+.10,.001) for i in range(6)] if L()<2 else None
        for i in range(5):
            x=-.76+i*.38+(.0 if r%2 else .03); k,c=P[r*5+i]; lathe(('galv','plastic_aged#23282a','plastic_aged#2f5a48','galv','plastic_aged#c9c6bc')[(r*2+i*3)%5],[(0,y+.012),(.087,y+.012),(.112,y+.235),(.118,y+.241),(.106,y+.235),(.098,y+.17),(0,y+.17)],16,x,0,z,mn=8,crease=40); bunch(x,y+.235,z,k,c,19 if k!='lily' else 14,r*5+i+3)
    for sx in(-1,1): tube('galv',[(sx*.95,0,.42),(sx*.95,.06,.40),(sx*.95,.58,-.44),(sx*.95,0,-.44)],.012,8); tube('galv',[(sx*.95,.06,-.44),(sx*.95,.06,.40)],.010,6)
    box('cardboard',.60,.90,.30,.44,.405,.409,0); tagtext('ROSAS S/ 10',.75,.37,.4094,.030,'#7a1420') if L()<2 else None; cbox(-.98,.98,0,.30,.17,.43); cbox(-.98,.98,0,.56,-.15,.17); cbox(-.98,.98,0,.82,-.47,-.15); sup(.0,0,0,0,0) if False else None
@prop('art_stand',SV,(2.3,1.95,.95),mass=38,mat='wood',breaks=(8,'wood'),knock=130,lods=4,notes='pavement picture dealer, folding two-wing panel with original paintings; front +z')
def f():
    W_='wood_ext*0.9'; it=[[('art_b',-.72,1.42,.36,.49),('art_c',-.27,1.46,.36,.36),('art_f',-.50,.93,.56,.42),('art_d',-.50+.0,.47,.30,.40)],[('art_a',.46,1.47,.60,.435),('art_e',.44,1.07,.60,.33),('photo_b',.24,.63,.31,.425),('art_c',.68,.66,.36,.36)]]
    for w,(s,L_) in enumerate(zip((-1,1),it)):
        with at(0,0,0,ry=-16*s if False else 14*s*-1):
            x0,x1=(-1.02,-.02) if s<0 else (.02,1.02); [box(W_,x-.018,x+.018,0,1.90,-.015,.015,.003,grain='y') for x in(x0+.018,x1-.018)]; [box(W_,x0,x1,y-.018,y+.018,-.012,.012,.003,grain='x') for y in(.22,1.88)]; dq('steel_perf#6a6a68' if False else 'canvas#3a3d3a',((x0+x1)/2,1.05,.0),x1-x0-.04,1.62,'+z'); dq('canvas#3a3d3a',((x0+x1)/2,1.05,.0),x1-x0-.04,1.62,'-z'); tube(W_,[(x0+.05 if s<0 else x1-.05,1.70,-.02),(x0+.05 if s<0 else x1-.05,0,-.52)],.012,6)
            for i,(k,x,y,a,b_) in enumerate(L_): fr=('brass','wood_walnut','wood_paint#f2efe6','wood_oak')[(i+w)%4]; frame(fr,x-a/2-.022,x+a/2+.022,y-b_/2-.022,y+b_/2+.022,.004,.030,.026,.004); dq('a_press:'+k,(x,y,.012),a,b_); box('metal_dark',x-.002,x+.002,y+b_/2+.02,y+b_/2+.06,.004,.007,0) if L()==0 else None
    with at(1.05,0,.42,ry=-20): prism('wood_pine',circ(.16,20),.42,.45,'xz',b=.004); [tube('wood_pine',[(.10*math.cos(a),.42,.10*math.sin(a)),(.15*math.cos(a),0,.15*math.sin(a))],.012,6) for a in np.arange(3)*2.094]; [tube(W_,[(x,.455,-.05),(x+.12,.47,.05)],.004,5) for x in(-.05,-.02)] if L()<2 else None; lathe('steel_smooth',[(0,.452),(.032,.452),(.034,.53),(.031,.53),(0,.47)],14,.06,0,-.06)
    cbox(-1.02,1.02,.0,1.9,-.30,.12)
@prop('shoeshine_stand',SV,(.95,2.15,1.35),mass=48,mat='wood',breaks=(8,'wood'),knock=180,lods=4,seats=[dict(pos=[0,.92,-.18],yaw=0)],notes='lustrabotas chair on a plinth; client faces +z, feet on the two rests; stool for the shiner at +z')
def f():
    G_='paint_aged#1f5a44'; box(G_,-.36,.36,.0,.30,-.52,.28,.006); box('rubber',-.35,.35,.30,.306,-.51,.27,0); dq('paint#e3b022',(0,.15,.2805),.60,.17,off=.001); text('paint#1a2420','LUSTRADO S/ 5',.055,.002,0,.125,.282,font='Alfa Slab One')
    for sx in(-1,1): tube('metal_dark',[(sx*.27,.306,.00),(sx*.27,.84,.00)],.013,8); tube('metal_dark',[(sx*.27,.306,-.44),(sx*.27,1.46,-.52)],.013,8); tube('metal_dark',[(sx*.27,1.10,-.485),(sx*.27,1.10,.02),(sx*.27,.84,.00)],.013,8,fil=.05); box('wood_walnut',sx*.27-.025,sx*.27+.025,1.112,1.135,-.42,.02,.006)
    cushion('leather#7a1f1c',.54,.10,.46,0,.84,-.22,p=5,puff=.25,n=8); 
    with at(0,1.0,-.47,rx=-4): cushion('leather#7a1f1c',.52,.44,.075,0,0,0,p=5,puff=.12,n=8)
    for sx in(-1,1): 
        tube('metal_dark',[(sx*.12,.30,.20),(sx*.12,.46,.24)],.012,8)
        with at(sx*.12,.46,.26,rx=14): prism('metal_dark',[(-.038,-.09),(.038,-.09),(.042,.02),(.030,.10),(-.030,.10),(-.042,.02)],0,.012,'xz',b=.002); prism('rubber',[(-.028,-.075),(.028,-.075),(.032,.02),(.022,.085),(-.022,.085),(-.032,.02)],.012,.017,'xz',b=.001)
    with at(0,0,-.50): umbrella(['canvas#1f5a44','canvas#1f5a44','canvas#f1ece0','canvas#1f5a44'],.86,1.86,8,.30,.10,y0=.3)
    # box, tins, brushes, stool
    with at(.30,0,.56,ry=-14): box('wood_oak*0.7',-.17,.17,.0,.24,-.11,.11,.004); prism('wood_oak*0.7',[(-.035,.24),(.035,.24),(.030,.31),(-.030,.31)],-.09,.09,'zy',b=.003) if L()<3 else None; [lathe('plastic_gloss'+c,[(0,0),(.036,0),(.037,.003),(.037,.018),(.034,.021),(0,.021)],18,x,.241,z) for x,z,c in((-.11,.04,'#1a1a1c'),(.10,.05,'#7a2a1a'),(.11,-.05,'#8a5a2a'))]; [ (box('wood_light',-.15,-.04,.262+0*i,.280,-.075+0*i,-.035,.005),box('fur' if False else 'terry#2a2422',-.148,-.042,.241,.263,-.073,-.037,.002)) for i in range(1)]
    with at(-.12,0,.62): prism('wood_pine',rrect(.30,.22,.02,2),.30,.325,'xz',b=.003); [box('wood_pine',sx*.12-.012,sx*.12+.012,0,.30,-.09,.09,.002) for sx in(-1,1)]; box('wood_pine',-.12,.12,.12,.14,-.01,.01,.001); fold('cotton#e8b030',.0,.326,0,w=.14,d=.16,h=.012)
    cbox(-.36,.36,0,.31,-.52,.28); cbox(-.28,.28,.31,1.5,-.55,.02); cbox(-.30,.50,0,.34,.44,.74)
@prop('cctv_pole',SF,(1.5,7.6,.7),mass=310,mat='metal',breaks=(4,'metal'),cat='street',notes='municipal security camera mast: two bullet cameras, dome, help button box, blue beacon (em_blue); front +z',**AN)
def f():
    m='galv'; cb('concrete',0,0,0,.55,.06,.55,.01); box('steel_brushed',-.17,.17,.06,.078,-.17,.17,.002); [screw('steel_smooth',sx*.13,.078,sz*.13,.014,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]; [prism(m,[(.07,.078),(.155,.078),(.07,.24)],-.005,.005,b=0,o=(0,0,0)) if a==0 else None for a in(0,)]
    lathe(m,[(.075,.078),(.072,2.2),(.058,4.6),(.045,7.0),(.045,7.02),(0,7.02)],20,crease=30); tube(m,[(-.62,6.70,0),(.62,6.70,0)],.024,10); [cyl(m,.028,sx*.62-.005,sx*.62+.005,6.70,0,axis='x',s=10) for sx in(-1,1)]
    def cam(x,yaw):
        with at(x,6.62,0,ry=yaw,rx=14): tube(m,[(0,.06,0),(0,.0,.02)],.014,8); prism('plastic#eceeec',[(-.05,-.085),(.05,-.085),(.05,0),(.03,.012),(-.03,.012),(-.05,0)],-.10,.20,b=.004); prism('plastic#d8dcda',[(-.060,.012),(.060,.012),(.060,.018),(-.060,.018)],-.12,.25,b=.001); cyl('plastic_gloss#0a0c10',.032,.200,.206,0,-.040,axis='z',s=16,b=.001); cyl('plastic#1a1c1e',.040,.196,.202,0,-.040,axis='z',s=16,b=.001)
    cam(-.50,-28); cam(.50,24); cyl('plastic#eceeec',.055,6.52,6.66,.0,.16,s=18,b=.006); tube(m,[(0,6.68,.0),(0,6.70,.16),(0,6.66,.16)],.014,8); lathe('plastic_gloss#14181c',[(.052,6.52),(.050,6.49),(.036,6.462),(.016,6.450),(0,6.448)],18,0,0,.16)
    lathe('metal_dark',[(.050,7.02),(.055,7.03),(.055,7.06)],16); lathe('em_blue',[(.048,7.06),(.050,7.10),(.044,7.17),(.025,7.195),(0,7.20)],18); light((0,7.13,0),(.15,.35,1),160,type='point',mat='em_blue')
    box('paint_aged#e9ebe8',-.19,.19,2.35,2.95,.075,.29,.008); box('paint_aged#e9ebe8',-.205,.205,2.95,2.97,.065,.31,.003); [box('metal_dark',-.10,.10,2.42+i*.02,2.428+i*.02,.29,.2915,0) for i in range(5)] if L()<2 else None; dq('a_panel:volt',(0,2.72,.2905),.12,.107); [box('steel_brushed',-.09,.09,y,y+.03,-.08,.08,.002) for y in(2.45,2.82)] if L()<3 else None
    dq('a_stick:vigilancia',(0,3.32,.095),.62,.183); box('plastic#e8e8e4',-.315,.315,3.222,3.418,.082,.0945,.002); [tube(m,[(x,3.32,.06),(x,3.32,.085)],.010,6) for x in(-.05,.05)]
    box('paint#1f4f9a',-.085,.085,1.05,1.40,.06,.155,.008); lathe('plastic_gloss#d01a18',[(.034,.155),(.034,.166),(.026,.174),(0,.176)],20,0,1.19,0,axis='z'); lathe('steel_smooth',[(.044,.154),(.044,.160),(.036,.160)],20,0,1.19,0,axis='z'); [cyl('plastic#0a0a0a',.0035,.1545,.1556,x,1.31+y,axis='z',s=6,b=0) for x in(-.02,-.007,.007,.02) for y in(-.012,0,.012)] if L()==0 else None; text('paint#ffffff','AUXILIO',.024,.001,0,1.355,.155,font='Barlow Condensed') if L()<2 else None; tube('steel_brushed',[(.05,1.42,.03),(.052,2.35,.06)],.012,6)
    ccyl(.08,0,7.0); cbox(-.27,.27,0,.06,-.27,.27); cbox(-.2,.2,2.35,2.97,.06,.31)
@prop('flag_facade',SF,(.12,1.9,1.7),mount='wall',hang=3.4,mass=4,mat='fabric',cat='street',breaks=(2,'fabric'),notes='house flag for Fiestas Patrias on an angled wall bracket; node flag = cloth pinned along the pole',lods=3)
def f():
    a=math.radians(48); d=np.array([0,math.sin(a),math.cos(a)]); box('metal_dark',-.045,.045,-.07,.07,0,.008,.002); [screw('steel_smooth',sx*.028,sy*.05,.008,.006) for sx in(-1,1) for sy in(-1,1)]; rod('metal_dark',(0,-.02,.0),d*.20+[0,-.02,.02],.018,10); p0=np.array([0,-.02,.03]); rod('wood_light',p0,p0+d*1.72,.0125,10); sphere('brass',.022,*(p0+d*1.74),12)
    e0,e1=p0+d*.74,p0+d*1.68
    with node('flag',tuple(float(v) for v in e0),type='cloth',axis='x'):
        m,rc=rect('a_textile:flag')
        # hoist along the pole, fly hangs down under its own weight
        def fn(u,v): t=.02+.96*v; H=e0[None,None,:]+(e1-e0)[None,None,:]*t[...,None]; dr=1.36*u; x=.055*np.sin(u*7.5+v*2.2)*u**.7+.025*np.sin(u*15-v*4)*u; return H[...,0]+x,H[...,1]-dr*(.985-.03*v),H[...,2]+dr*.10-.22*u*u*v*.6
        surf(m,fn,16,6,two=True,raw=rc)
        if L()<2: [rod('rope#f0eee8',e0+(e1-e0)*t-d*.0,e0+(e1-e0)*t+[0,-.03,0],.0025,4) for t in(.03,.97)]
@prop('speed_hump',SF,(1.0,.05,.42),mass=14,mat='stone',cat='street',anchored=True,notes='rubber rompemuelles, chain every 1.0 m along x across the lane; close both ends with speed_hump_end (mirror with yaw 180)',ground=True)
def f(): hump(-.5,.5)
def hump(x0,x1):
    P=[(-.21,0),(-.205,.012)]+[(.205*math.sin(math.radians(a)),.012+.036*math.cos(math.radians(a))**.8 if abs(a)<89 else .012) for a in np.linspace(-72,72,seg(12,5))]+[(.205,.012),(.21,0)]
    n=int(round((x1-x0)/.25)); [prism('rubber*2.2' if i%2 else 'plastic_aged#e8b010',P[::-1] if False else P,x0+i*.25+.002,x0+(i+1)*.25-.002,'zy',b=.0015) for i in range(n)]
    if L()<2:
        for i in range(n): 
            x=x0+(i+.5)*.25; cyl('plastic#0a0a0a',.011,.0478,.0486,x,0,s=10,b=0); [box('em_led_white' if False else 'plastic_gloss#f4f4ec',x-.045,x+.045,.0275,.0335,sz*.168-.012,sz*.168+.012,.002) for sz in(-1,1)] if i%2==1 else None; [box('rubber*1.6' if i%2 else 'plastic_aged#c8960c',x-.09+j*.045-.004,x-.09+j*.045+.004,.012,.0165,sz*.196-.010,sz*.196+.010,.001) for j in range(5) for sz in(-1,1)] if L()==0 else None
    cbox(x0,x1,0,.045,-.17,.17)
@prop('speed_hump_end',SF,(.25,.05,.42),mass=3,mat='stone',cat='street',anchored=True,variantOf='speed_hump',notes='rounded end piece, attaches at x=0 and extends to +x')
def f():
    n=seg(12,5); m='rubber*2.2'; S_=[]; A=np.linspace(-72,72,seg(12,5))
    for k in range(n+1):
        t=k/n*PI/2; c=max(.03,math.cos(t)); x=.21*math.sin(t); q=1 if k==0 else c**.5
        r=[(x,0,-.21*c)]+[(x,(.012+.036*math.cos(math.radians(a))**.8)*q,.205*math.sin(math.radians(a))*c) for a in A]+[(x,0,.21*c)]; S_.append(r+[r[-1],r[0]])   # end points doubled: hard edge to the underside
    loft(m,S_,True,True,crease=180)
    if L()<2: cyl('plastic#0a0a0a',.011,.040,.0478,.085,0,s=10,b=0); [box('rubber*1.6',.02+j*.045,.028+j*.045,.010,.0155,sz*(.196-.030*j)-.010,sz*(.196-.030*j)+.010,.001) for j in range(3) for sz in(-1,1)]
    cbox(0,.2,0,.04,-.16,.16)
def corr(mat,x0,x1,z0,z1,n,h=.012,y=0,up=True):
    """corrugated sheet, n waves along x, ridges run along z; up=False: stands in the xy plane (z0..z1 = bottom..top), bulging to +z"""
    k=(6,4,2,1)[L()]*n; k+=k%2; u=np.linspace(0,1,k+1); a=u*2*PI*n; X=x0+(x1-x0)*u; H=y+h*.5*np.cos(a); sl=h*.5*np.sin(a)*2*PI*n/(x1-x0); N=np.c_[sl,np.ones(k+1),np.zeros(k+1)]; N/=np.linalg.norm(N,axis=1,keepdims=True); m=k+1; V=np.r_[np.c_[X,H,np.full(m,z1)],np.c_[X,H,np.full(m,z0)]]; Nn=np.r_[N,N]; U=np.r_[np.c_[X-x0,np.zeros(m)],np.c_[X-x0,np.full(m,z1-z0)]]; i=np.arange(k); F=np.r_[np.c_[i,i+1,i+m+1],np.c_[i,i+m+1,i+m]]
    if not up: V=V[:,[0,2,1]]; Nn=Nn[:,[0,2,1]]; F=F[:,[0,2,1]]
    c=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); b=(c*Nn[F[:,0]]).sum(1)<0; F[b]=F[b][:,[0,2,1]]; emit(mat,np.r_[V,V-Nn*.0009],np.r_[Nn,-Nn],np.r_[U,U],np.r_[F,F[:,[0,2,1]]+2*m])
@prop('calamina_stack',SF,(.90,.16,1.85),mass=34,mat='metal',cat='street',rooms=['construction','roof','street'],knock=60,notes='stack of corrugated roofing sheets on two battens')
def f():
    g=rng(); [box('wood_ext',-.42,.42,0,.05,z-.03,z+.03,.004,grain='x') for z in(-.62,.62)]; n=9 if L()<2 else 3
    for i in range(n):
        with at(g.uniform(-.018,.018),.060+i*(.0095 if n==9 else .034),g.uniform(-.03,.03),ry=g.uniform(-1.6,1.6)): corr('galv' if i%3 else ('galv*0.8' if i%2 else 'rust#c8a088'),-.42,.42,-.90,.90,11)
    cbox(-.43,.43,0,.15,-.92,.92); sup(.15,-.40,.40,-.88,.88)
@prop('calamina_fence',SF,(2.4,2.1,.12),mass=46,mat='metal',cat='street',rooms=['construction','roof'],breaks=(5,'metal'),notes='corrugated sheet fence module, chain every 2.4 m along x; boards behind (-z)',tint=dict(material='paint_aged',palette=['#5f7f86','#8a8d88','#3f5f4a']),**AN)
def f():
    [box('wood_ext',x-.035,x+.035,0,2.02,-.055,-.010,.004,grain='y') for x in(-1.16,0,1.16)]; [box('wood_ext',-1.2,1.2,y-.035,y+.035,-.045,-.012,.003,grain='x') for y in(.35,1.0,1.75)]
    g=rng(); cs=['paint_aged#5f7f86','galv','paint_aged#5f7f86']; n=11
    for i in range(3):
        x0=-1.2+i*.80; top=2.05+g.uniform(-.03,.03); corr(cs[i],x0-.02,x0+.82,.03,top,n,h=.018,y=.008+(.0025 if i==1 else 0),up=False)
        if L()<2: [cyl('galv',.011,.018,.023,x0+.09+.225*j,y,axis='z',s=8,b=.001) for j in range(4) for y in(.35,1.0,1.75)]
    dq('a_street:obra',(.46,1.32,.0215),.60,.40); cbox(-1.2,1.2,0,2.06,-.05,.025)
@prop('laundry_basket','home',(.46,.52,.34),mass=3.2,mat='fabric',cat='home',rooms=['laundry','bathroom','bedroom','hotel'],knock=5,breaks=(3,'organic'))
def f():
    W_='wicker'; R=lambda w,d,y,r:[(x,y,-z) for x,z in rrect(w,d,r,5)]; loft(W_,[R(.36,.25,.0,.05),R(.38,.27,.02,.06),R(.42,.31,.25,.07),R(.44,.33,.44,.08)],True,False); loft(W_,[R(.43,.32,.44,.078),R(.40,.29,.25,.065),R(.36,.25,.03,.05)],False,True); [tube('wood_light*0.9',[(x,y,z) for x,z in rrect(w,d,r,5)],.0085 if y>.3 else .006,8,closed=True) for w,d,r,y in((.445,.335,.085,.445),(.365,.255,.055,.008))]
    for s in(-1,1): tube('wood_light*0.9',cr([(s*.222,.40,-.07),(s*.245,.43,-.05),(s*.247,.435,0),(s*.245,.43,.05),(s*.222,.40,.07)],4),.007,8,g=False)
    if L()<3: cushion('terry#e8e4da',.38,.14,.27,0,.33,0,p=3.4,puff=.35,n=9,wr=.035,seed=3); cushion('cotton#4a6a8a',.22,.09,.17,-.05,.42,.03,p=2.6,puff=.4,n=8,wr=.04,seed=5); cushion('denim',.20,.08,.13,.09,.415,-.05,p=2.6,puff=.4,n=8,wr=.04,seed=8)
    else: box('terry#e8e4da',-.19,.19,.36,.47,-.14,.14,0)
    cbox(-.22,.22,0,.46,-.165,.165)
@prop('bin_concrete',SF,(.52,.86,.52),mass=165,mat='stone',cat='street',rooms=['park','street','beach'],anchored=True,breaks=(5,'stone'),notes='exposed-aggregate litter bin with steel liner; seafront parks')
def f():
    m='concrete_agg'; lathe(m,[(0,0),(.215,0),(.222,.008),(.238,.10),(.246,.62),(.246,.70),(.236,.712)],32,mn=10); lathe('concrete#d8d4c8',[(.236,.700),(.262,.705),(.264,.755),(.255,.768),(.185,.770),(.178,.762),(.178,.690)],32,crease=35,mn=10); lathe('steel_brushed',[(.178,.755),(.172,.757),(.170,.30),(0,.30)],28,mn=10); [tube('metal_dark',[(.15*math.cos(a),.765,.15*math.sin(a)),(.13*math.cos(a),.845,.13*math.sin(a))],.007,6) for a in np.arange(4)*PI/2+.4]; lathe('paint_aged#2f6b3a',[(0,.862),(.12,.856),(.205,.838),(.208,.832),(.12,.846),(0,.851)],28,mn=10)
    cushion('plastic_gloss#1a1c1e',.28,.12,.28,0,.40,0,p=3,puff=.3,n=8,wr=.04) if L()<2 else None; dq('a_stick:emblem',(0,.42,.2445),.14,.14,off=.002); ccyl(.25,0,.77); 
