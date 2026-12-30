from kit import *
from parts import *
from props_01_lights import anchor
from props_02_street import leafplant
RF='rooftop'
def tank(mat,D,H,ribs,label,lidm):
    R=D/2; P=[(0,0),(R*.94,0),(R*.985,.02)]
    for i in range(ribs): y=.10+i*(H*.68)/ribs; P+=[(R*.985,y),(R,y+.015),(R,y+H*.68/ribs*.52),(R*.985,y+H*.68/ribs*.52+.015)]
    y=.10+H*.68; P+=[(R*.985,y),(R,y+.02),(R*.985,y+.05),(R*.93,y+.10),(R*.70,H*.90),(R*.46,H*.945),(R*.44,H*.95),(R*.44,H*.975)]; lathe(mat,P,40,crease=38); lathe(lidm,[(R*.47,H*.965),(R*.49,H*.97),(R*.49,H*1.0),(R*.46,H*1.012),(R*.40,H*1.018),(0,H*1.03)],32); 
    if L()<2:
        for i in range(20 if L()==0 else 10): a=2*PI*i/(20 if L()==0 else 10); box(lidm,R*.49*math.sin(a)-.006,R*.49*math.sin(a)+.006,H*.972,H*1.0,R*.49*math.cos(a)-.006,R*.49*math.cos(a)+.006,.002)
        for i in range(8): 
            with at(ry=i*45+22): prism(mat,[(R*.50,H*.94),(R*.50,H*.925),(R*.93,H*.10+.10+H*.60),(R*.95,H*.10+.12+H*.60)],-.018,.018,'zy',b=.006)
    # wrap label
    y0,y1=.10+H*.68*.30,.10+H*.68*.30+D*.24; a=np.radians(np.linspace(-34,34,seg(10,4)+1)); m,(u0,v0,u1,v1)=rect(label); r=R*1.004; V=[(r*math.sin(q),y,r*math.cos(q)) for q in a for y in(y0,y1)]; U=[(u0+(u1-u0)*i/(len(a)-1),v) for i in range(len(a)) for v in(v1,v0)]; emit(m,V,[(math.sin(q),0,math.cos(q)) for q in a for _ in(0,1)],U,grid_f(len(a),2),raw=True)
def plumbing(R,H,mat='plastic#d9dcda'):
    if L()>2: return
    tube(mat,[(R*.5,H*.93,-R*.1),(R*.5,H*1.02,-R*.1),(R+.07,H*1.02,-R*.1),(R+.07,-.0,-R*.1)],.0135,8,fil=.03); tube(mat,[(0,.09,-R*.95),(0,.09,-R-.10),(0,.0,-R-.10)],.017,8,fil=.03)
    if L()<2: cyl('brass',.020,.52,.58,R+.07,-R*.1,s=10); box('paint#c8201a',R+.05,R+.13,.545,.555,-R*.1-.008,-R*.1+.008,.002); [lathe(mat,[(.018,y-.02),(.021,y-.015),(.021,y+.015),(.018,y+.02)],10,R+.07,0,-R*.1) for y in(.25,.95)]
@prop('water_tank_black',RF,(1.15,1.45,1.25),mass=1130,mat='plastic',anchored=True,breaks=(4,'plastic'),cat='rooftop',notes='1100 L; burst -> water')
def f(): tank('plastic_aged#1f2122',1.10,1.40,5,'a_stick:tank','plastic_aged#1a1c1d'); plumbing(.55,1.40); ccyl(.55,0,1.42)
@prop('water_tank_blue',RF,(1.0,1.2,1.1),mass=630,mat='plastic',anchored=True,breaks=(4,'plastic'),cat='rooftop',notes='600 L')
def f(): tank('plastic_aged#2a62a8',.96,1.16,4,'a_street:waterlogo','plastic_aged#234f88'); plumbing(.48,1.16); ccyl(.48,0,1.18)
@prop('water_tank_concrete',RF,(2.1,2.3,2.1),mass=9000,mat='stone',anchored=True,breaks=(10,'stone'),cat='rooftop',lods=4)
def f():
    C_='concrete'; [box(C_,sx*.86-.12,sx*.86+.12,0,.40,sz*.86-.12,sz*.86+.12,.01) for sx in(-1,1) for sz in(-1,1)]; box(C_,-1.0,1.0,.40,2.02,-1.0,1.0,.02); box(C_,-1.05,1.05,2.02,2.12,-1.05,1.05,.015); box('galv',-.32,.32,2.12,2.20,.15,.79,.006); box('paint_aged#5a6468',-.35,.35,2.20,2.225,.12,.82,.004); 
    if L()<2: box('brass',-.03,.03,2.13,2.18,.79,.81,.004); [tube('galv',[(x,.42,1.0),(x,.42,1.10),(x,2.45,1.10),(x,2.45,.90),(x,2.12,.90)],.012,8,fil=.05) for x in(-.75,-.40)]; [tube('galv',[(-.75,y,1.10),(-.40,y,1.10)],.010,6) for y in np.arange(.62,2.3,.28)]; tube('plastic#d9dcda',[(1.0,1.92,-.4),(1.08,1.92,-.4),(1.08,.0,-.4)],.0135,8,fil=.03); tube('plastic#d9dcda',[(1.0,.50,.2),(1.12,.50,.2),(1.12,0,.2)],.024,8,fil=.04); cyl('brass',.03,.24,.32,1.12,.2,s=10)
    cbox(-1.05,1.05,0,2.12,-1.05,1.05)
def grille_fan(x,y,z,r,rot='rotor',ax='y'):
    """round fan with guard on top face; rotor node"""
    lathe('paint_aged#6f7a7c',[(r*1.08,y-.05),(r*1.10,y),(r*1.03,y+.035),(r*1.0,y+.03),(r*.98,y-.05)],30,x,0,z); 
    with node(rot,(x,y-.02,z),type='spin',axis='y'):
        cyl('metal_dark',r*.22,y-.06,y,x,z,s=14)
        for i in range(5):
            a=2*PI*i/5; 
            with at(x,y-.03,z,ry=math.degrees(a)): surf('metal_dark',lambda u,v:((v-.5)*r*(.34+.30*u),.03*(v-.5)*2*(1-.3*u),r*(.18+.76*u)),3,3,two=True)
    if L()<2:
        for k in range(1,6 if L()==0 else 4): q=np.linspace(0,2*PI,seg(28,12),endpoint=False); rr=r*(.17*k+.12) if L()==0 else r*.29*k; tube('galv',np.c_[x+rr*np.cos(q),np.full(len(q),y+.035+.02*(1-(rr/r)**2)),z+rr*np.sin(q)],.0028,4,closed=True,g=False)
        for i in range(6): a=PI/6*i; c,s=math.cos(a)*r,math.sin(a)*r; tube('galv',[(x-c,y+.030,z-s),(x,y+.055,z),(x+c,y+.030,z+s)],.003,4,g=False)
def finblock(mat,x0,x1,y0,y1,z,n='+z',key='a_panel:fins'): 
    w=x1-x0; k=max(1,int(round(w/(y1-y0)))); [dq(key,(x0+w*(i+.5)/k,(y0+y1)/2,z),w/k,y1-y0,n) for i in range(k)]
@prop('ac_roof',RF,(1.7,1.45,1.1),mass=240,anchored=True,breaks=(6,'metal'),cat='rooftop',lods=4,notes='nodes rotor_a, rotor_b spin about y')
def f():
    G_='paint_aged#cfd3cd'; [box('galv',-.80,.80,0,.08,z-.04,z+.04,.004) for z in(-.38,.38)]; box(G_,-.80,.80,.08,1.32,-.48,.48,.012)
    for s in(-1,1): 
        with at(ry=0 if s>0 else 180): finblock(None,-.72,.12,.22,1.12,.4805); frame('paint_aged#a9aea8',-.74,.14,.20,1.14,.478,.492,.03); box(G_,.20,.76,.16,1.24,.48,.492,.004) if L()<3 else None
        if L()<2 and s>0: dq('a_panel:serial',(.48,1.08,.4925),.22,.14); dq('a_panel:volt',(.34,.90,.4925),.10,.10); [screw('galv',.20+sx*.53,.20+sy*1.0,.492,.008) for sx in(.04,1) for sy in(0,1)]; dq('a_stick:gasf3' if False else 'a_panel:cruz' if False else 'a_panel:ventisca',(.48,.60,.4925),.34,.11)
    grille_fan(-.40,1.33,0,.34,'rotor_a'); grille_fan(.40,1.33,0,.34,'rotor_b')
    if L()<2: tube('rubber',[(.80,.42,.20),(.93,.42,.20),(.93,.05,.20),(.93,.05,.55)],.028,8,fil=.07); tube('brass',[(.80,.32,.05),(.88,.32,.05),(.88,.05,.05),(.88,.05,.55)],.010,8,fil=.05)
    cbox(-.80,.80,0,1.36,-.48,.48); sup(1.33,-.78,-.76,-.4,.4)
@prop('vent_turbine',RF,(.56,.78,.56),mass=9,anchored=True,breaks=(3,'metal'),cat='rooftop',notes='node rotor spins about y')
def f():
    A_='alu'; lathe('galv',[(.27,0),(.27,.012),(.165,.05),(.160,.26),(.172,.265),(.172,.29),(.160,.295)],28); 
    with node('rotor',(0,.30,0),type='spin',axis='y'):
        lathe(A_,[(.175,.30),(.180,.32)],24); n=22 if L()<2 else 12
        for i in range(n):
            a0=2*PI*i/n; surf(A_,lambda u,v:((.175+.085*np.sin(v*PI)**.8)*np.sin(a0+u*.42+v*.55)*(1-.05*u),.31+.36*v,(.175+.085*np.sin(v*PI)**.8)*np.cos(a0+u*.42+v*.55)*(1-.05*u)),2,6,two=True)
        lathe(A_,[(.185,.665),(.19,.675),(.16,.70),(.08,.725),(.02,.735),(.02,.755),(0,.76)],26)
    ccyl(.2,0,.74)
@prop('vent_pipe',RF,(.26,.95,.26),mass=5,mat='plastic',anchored=True,breaks=(2,'plastic'),cat='rooftop')
def f(): lathe('concrete',[(.13,0),(.12,.03),(.062,.06)],18); cyl('plastic_aged#c9c7bd',.055,.02,.80,s=20); lathe('plastic_aged#c9c7bd',[(.060,.60),(.064,.605),(.064,.67),(.060,.675)],20); [box('plastic_aged#c9c7bd',.052*math.cos(a)-.005,.052*math.cos(a)+.005,.79,.87,.052*math.sin(a)-.005,.052*math.sin(a)+.005,.001) for a in np.arange(4)*PI/2]; lathe('plastic_aged#c9c7bd',[(.105,.845),(.108,.85),(.095,.88),(.05,.915),(0,.925)],22); lathe('plastic_aged#8f8d85',[(0,.90),(.09,.86),(.105,.845)],22); ccyl(.06,0,.92)
@prop('satellite_dish',RF,(.72,.98,.62),mass=8,anchored=True,breaks=(3,'metal'),cat='rooftop',notes='faces +z, elevation 40 deg')
def f():
    cb('galv',0,0,-.05,.22,.006,.22,.001); [screw('galv',sx*.08,.006,-.05+sz*.08,.009,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]; tube('galv',[(0,0,-.05),(0,.42,-.05),(0,.56,-.02)],.020,12,fil=.08); [tube('galv',[(s*.09,.005,.04),(0,.30,-.045)],.007,6) for s in(-1,1)]
    with at(0,.60,.02,rx=-32):
        r=.33; lathe('paint_aged#c4c7c2',[(0,0),(r*.35,.010),(r*.7,.042),(r,.088),(r+.010,.090),(r+.012,.082),(r,.076),(r*.7,.030),(r*.35,-.004),(0,-.014)][::-1] if False else [(0,-.012),(r*.35,-.002),(r*.7,.032),(r,.078),(r+.012,.084),(r+.010,.092),(r,.090),(r*.7,.044),(r*.35,.012),(0,.002)],36,axis='z',crease=30); box('galv',-.05,.05,-.10,.10,-.06,-.012,.006); tube('galv',[(0,-.31,.065),(0,-.27,.30),(0,-.03,.40)],.009,8,fil=.05); cyl('plastic#e6e6e0',.030,.33,.40,0,-.02,axis='z',s=16); cyl('plastic#e6e6e0',.022,.40,.49,0,-.02,axis='z',s=12); dq('a_stick:senal',(0,.12,.043),.18,.062,off=.004)
    if L()<2: tube('plastic#151515',[(0,.46,.42),(.02,.34,.30),(.02,.28,.05),(.022,.05,-.03),(.10,.004,.04)],.0035,5,fil=.05)
    ccyl(.05,0,.5,0,-.04); cbox(-.3,.3,.3,.95,-.1,.3)
@prop('antenna_tv',RF,(1.15,2.6,1.3),mass=6,anchored=True,breaks=(3,'metal'),cat='rooftop')
def f():
    cb('concrete',0,0,0,.22,.12,.22,.01); cyl('galv',.016,.0,2.42,s=10); y=2.30; box('alu',-.011,.011,y-.011,y+.011,-.62,.62,.001)
    for i,z in enumerate(np.linspace(-.52,.60,9)): l=.52-.032*i; cyl('alu',.0055,-l,l,y,z,axis='x',s=6)
    y2=1.95; box('alu',-.009,.009,y2-.009,y2+.009,-.30,.40,.001); [cyl('alu',.0045,-.17+.008*i,.17-.008*i,y2,z,axis='x',s=5) for i,z in enumerate(np.linspace(-.24,.38,9))]; [rod('alu',(s*.19,y2-.16+j*.05,-.30),(s*.02,y2-.02+j*.013,-.28),.003,4) for s in(-1,1) for j in range(4)] if L()<2 else None
    if L()<2: box('plastic#17191a',-.03,.03,y-.05,y-.011,-.18,-.10,.004); tube('plastic#151515',[(0,y-.05,-.14),(.02,y-.18,-.02),(.018,1.2,.0),(.018,.16,.0),(.10,.01,.06)],.0035,5,fil=.05); [cable('galv',(0,1.8,0),(1.1*math.cos(a)*.5,.01,1.1*math.sin(a)*.5),0,.0018,3,2) for a in(.5,2.6,4.7)]
    ccyl(.03,0,2.4)
@prop('antenna_cell',RF,(1.7,6.1,1.7),mass=260,anchored=True,breaks=(5,'metal'),cat='rooftop',lods=4,notes='red obstruction light em_led_red at top')
def f():
    G_='galv'; cb('concrete',0,-.02,0,.6,.14,.6,.012); anchor(.34,.12); cyl(G_,.057,.138,5.9,s=18)
    for a in np.arange(3)*2*PI/3+.5: c,s=math.cos(a),math.sin(a); tube(G_,[(c*.80,.05,s*.80),(c*.055,2.6,s*.055)],.024,8); cb('concrete',c*.80,-.02,s*.80,.24,.10,.24,.01)
    for y in(3.95,5.45): q=np.linspace(0,2*PI,7)[:-1]; [tube(G_,[(0,y,0),(.42*math.sin(a),y,.42*math.cos(a))],.022,8) for a in np.arange(3)*2*PI/3]
    for i in range(3):
        with at(0,0,0,ry=i*120):
            cyl(G_,.030,3.75,5.65,0,.44,s=12); box('plastic_aged#dfe2df',-.145,.145,3.80,5.60,.50,.62,.035,bs=3); [box(G_,-.05,.05,y-.03,y+.03,.45,.51,.004) for y in(4.0,5.4)]; box('paint_aged#c9cdca',.10,.36,3.98,4.42,.10,.26,.01) if i<2 else None; box('paint_aged#c9cdca',-.36,-.12,4.6,5.0,.10,.24,.01)
            if L()<2: [tube('plastic#141414',[(-.08+.05*j,3.80,.56),(-.08+.05*j,3.62,.50),(.02*j-.03,3.52,.10),(.02*j-.03,3.3,.075),(.02*j-.03,.4,.075)],.008,5,fil=.08) for j in range(4 if L()==0 else 2)]; [box('paint_aged#a9aeab',.10+k*.04,.112+k*.04,3.99,4.41,.26,.285,.001) for k in range(6)] if i<2 else None
    with at(0,3.1,0,ry=70): lathe('plastic_aged#dfe2df',[(0,.10),(.26,.10),(.30,.13),(.30,.27),(.28,.30),(0,.33)],28,axis='z'); cyl(G_,.05,.04,.12,0,0,axis='z',s=12)
    sphere('em_led_red',.045,0,6.02,0,12); cyl('plastic#22262a',.04,5.9,5.98,s=12); box('paint_aged#c9cdca',-.30,.30,.42,1.30,-.36,-.10,.01); dq('a_stick:peligro',(0,1.0,-.36),.26,.17,'-z'); dq('a_stick:ondafon',(0,.66,-.36),.32,.09,'-z'); ccyl(.07,0,6.0); cbox(-.3,.3,0,1.3,-.36,-.1)
def garment(kind,x,y,w,col,seed):
    r=np.random.default_rng(seed); a,b=r.uniform(3,6),r.uniform(0,6); wv=lambda X,V: .035*V**.8*np.sin(X*a*3+b+V*2)+.018*np.sin(X*9+b)
    if kind=='sheet': h=.95; surf(col,lambda u,v:(x+(u-.5)*w,y-h*(1-v)+.012*np.sin(u*9+b)*(1-v),wv((u-.5)*w,1-v)),10,8,two=True)
    elif kind=='towel': h=.72; surf('a_textile',lambda u,v:(x+(u-.5)*w,y-h*(1-v),wv((u-.5)*w,1-v)),6,6,two=True,raw=rect('a_textile:toalla')[1])
    elif kind in('shirt','plain'):
        h=.62; S_=[(-.16,0),(-.24,-.02),(-.40,-.17),(-.33,-.26),(-.235,-.20),(-.24,-h),(.24,-h),(.235,-.20),(.33,-.26),(.40,-.17),(.24,-.02),(.16,0),(.07,-.035),(-.07,-.035)]; S_=[(p[0]*w,p[1]) for p in S_[::-1]]; 
        n=4 if L()==0 else 1; tri=np.array(earcut(S_)).reshape(-1,3); V=np.array(S_); 
        for _ in range(2 if L()==0 else 0):   # subdivide for folds
            e={}; T=[]; V=list(map(tuple,V))
            def mid(i,j):
                k=(min(i,j),max(i,j)); 
                if k not in e: e[k]=len(V); V.append(((V[i][0]+V[j][0])/2,(V[i][1]+V[j][1])/2))
                return e[k]
            for i,j,k in tri: p,q,s=mid(i,j),mid(j,k),mid(k,i); T+=[(i,p,s),(p,j,q),(s,q,k),(p,q,s)]
            tri=np.array(T); V=np.array(V)
        V=np.array(V); _a,_b=V[tri[:,1]]-V[tri[:,0]],V[tri[:,2]]-V[tri[:,0]]; ar=_a[:,0]*_b[:,1]-_a[:,1]*_b[:,0]; tri[ar<0]=tri[ar<0][:,[0,2,1]]; m,(u0,v0,u1,v1)=rect('a_textile:'+col) if kind=='shirt' else (col,(0,0,1,1))
        for s,dz in((1,.016),(-1,-.016)):
            P=np.c_[x+V[:,0],y+V[:,1],wv(V[:,0],-V[:,1]/h)+dz*np.clip(-V[:,1]/.1,0,1)]; F=tri if s>0 else tri[:,[0,2,1]]; N=mnormals(P,F); uv=np.c_[u0+(u1-u0)*np.clip(V[:,0]/(.62*w)+.5,0,1),v0+(v1-v0)*np.clip(-V[:,1]/h*1.02-.05,0,1)] if kind=='shirt' and s>0 else (np.tile([[u0+(u1-u0)*.04,v0+(v1-v0)*.04]],(len(V),1))+V*.01 if kind=='shirt' else np.c_[V[:,0],-V[:,1]]); emit(m,P,N,uv,F,raw=kind=='shirt')
    elif kind=='jeans':
        for s in(-1,1): surf(col,lambda u,v:(x+s*(.105)+(u-.5)*.21*(1-.10*(1-v)),y-.98*(1-v),wv((u-.5)*.2+s*.1,1-v)+.02*np.sin(u*PI)),4,8,two=True)
        box('denim#1f2f48',x-.21,x+.21,y-.05,y,-.02,.02,.004) if L()<2 else None
    elif kind=='sock': [tube(col,[(x+j*.09,y,0),(x+j*.09,y-.22,0),(x+j*.09+.10,y-.30,.01)],.032,8,fil=.04,rs=None) for j in(0,1)]
    if L()==0:
        for s in(-1,1): xx=x+s*w*(.40 if kind in('sheet','towel') else .17); box('plastic#e2a41a' if seed%2 else 'plastic#2f8fc0',xx-.006,xx+.006,y-.035,y+.03,-.012,.012,.002)
@prop('clothesline',RF,(3.1,1.95,.9),mass=18,anchored=True,breaks=(5,'fabric'),cat='rooftop',lods=4,notes='node `laundry` is cloth pinned at the line height (y 1.86); wave by (1.86-y)')
def f():
    for s in(-1,1): cyl('galv',.022,0,1.90,s*1.5,0,s=12); tube('galv',[(s*1.5,1.86,-.42),(s*1.5,1.86,.42)],.016,8); lathe('concrete',[(.16,0),(.15,.05),(.03,.07)],16,s*1.5,0,0); [rod('galv',(s*1.5,1.55,0),(s*1.5,1.84,q*.32),.008,6) for q in(-1,1)]
    for z in(-.38,-.13,.13,.38): cable('plastic#d8d8d0',(-1.5,1.87,z),(1.5,1.87,z),.03,.002,4,10)
    with node('laundry',(0,1.86,0),type='cloth',axis='x'):
        Y=lambda x: 1.865-.03*(1-(x/1.5)**2)
        with at(0,0,.38): [garment(k,x,Y(x),w,c,i) for i,(k,x,w,c) in enumerate((('shirt',-1.05,.95,'t_ola'),('jeans',-.42,.42,'denim#35507a'),('shirt',.18,.95,'t_lima'),('towel',.95,.72,'')))]
        with at(0,0,.13): [garment(k,x,Y(x),w,c,i+7) for i,(k,x,w,c) in enumerate((('sheet',-.62,1.45,'cotton#e6e9ea'),('plain',.55,.95,'cotton#c9574a'),('sock',1.05,.2,'cotton#333a44')))]
        with at(0,0,-.13): [garment(k,x,Y(x),w,c,i+11) for i,(k,x,w,c) in enumerate((('plain',-1.0,.95,'cotton#e9e2cf'),('towel',-.2,.7,''),('sheet',.78,1.1,'cotton#9fb8c4')))]
        with at(0,0,-.38): [garment(k,x,Y(x),w,c,i+17) for i,(k,x,w,c) in enumerate((('shirt',-.7,.9,'t_llama'),('jeans',.1,.42,'denim#1f2a3c'),('plain',.8,.95,'cotton#6a7a5a')))]
    [ccyl(.03,0,1.9,s*1.5,0) for s in(-1,1)]
@prop('skylight',RF,(1.3,.52,1.3),mass=62,mat='glass',anchored=True,breaks=(8,'glass'),cat='rooftop')
def f():
    prism('concrete',[(-.65,-.65),(.65,-.65),(.65,.65),(-.65,.65)],0,.20,'xz',b=.012,holes=[[(-.52,-.52),(.52,-.52),(.52,.52),(-.52,.52)]]); prism('alu',[(-.60,-.60),(.60,-.60),(.60,.60),(-.60,.60)],.20,.235,'xz',b=.004,holes=[[(-.53,-.53),(.53,-.53),(.53,.53),(-.53,.53)]]); h=.50
    for i in range(4):
        with at(ry=i*90): V=[(-.57,.235,.57),(.57,.235,.57),(0,h,0)]; n=np.array([0,.57,h-.235]); n/=np.linalg.norm(n); [emit('glass_frost',V,[n*s]*3,[(v[0],-v[1]) for v in V],[(0,1,2)] if s>0 else [(0,2,1)]) for s in(1,-1)]; rod('alu',(-.57,.235,.57),(0,h,0),.014,6); box('alu',-.57,.57,.232,.25,.555,.575,.003)
    sphere('alu',.03,0,h,0,10); dq('plastic#0c1012',(0,.02,0),1.03,1.03,'+y'); cbox(-.65,.65,0,.4,-.65,.65)
@prop('intercom',RF.replace('rooftop','fixtures'),(.17,.34,.05),mount='wall',mass=1.6,mat='electronic',cat='fixture',breaks=(2,'metal'),notes='street door panel; lens at y=+.09')
def f():
    box('steel_brushed',-.082,.082,-.165,.165,0,.016,.005); dq('a_panel:intercom',(0,0,.016),.152,.318,off=.0006); lathe('chrome',[(.012,.016),(.014,.020),(.009,.022)],16,0,.077,0,axis='z') if L()<2 else None; sphere('plastic_gloss#05070a',.009,0,.077,.018,12) if L()<2 else None; [screw('chrome',sx*.074,sy*.157,.016,.0035) for sx in(-1,1) for sy in(-1,1)]; box('em_led_blue',-.004,.004,.112,.116,.0165,.018,0) if L()==0 else None
@prop('meter_box','fixtures',(1.05,1.0,.22),mount='wall',mass=34,cat='rooftop',anchored=True,breaks=(5,'metal'),grime=.35)
def f():
    m='paint_aged#8d9992'; box(m,-.52,.52,-.50,.48,0,.17,.006); prism(m,[(0,.48),(.21,.48),(.21,.495),(0,.52)],-.54,.54,'zy',b=.003)
    for i in range(3):
        for j in range(2):
            x=-.34+i*.34; y=.20-j*.44; frame('paint_aged#6f7c76',x-.15,x+.15,y-.20,y+.20,.17,.182,.03); box('plastic#c8ccc6',x-.10,x+.10,y-.12,y+.14,.10,.168,.01) if L()<1 else None; dq('a_street:medidor',(x,y+.02,.1705),.20,.25,off=.0003); pane(x-.12,x+.12,y-.17,y+.17,.178); 
            if L()<2: cyl('chrome',.010,.182,.190,x+.135,y,axis='z',s=8); dq('a_stick:gasf3' if False else 'a_panel:serial',(x,y-.145,.1712),.09,.03,off=.0002)
    [tube('plastic_aged#b9bdb6',[(x,-.50,.08),(x,-.72,.08)],.021,8) for x in(-.3,0,.3)] if L()<2 else None; dq('a_panel:volt',(0,-.0,.1715),.06,.055) if False else None; cbox(-.52,.52,-.5,.5,0,.2)
@prop('electric_fence',RF,(2.05,.72,.36),mass=7,anchored=True,breaks=(3,'metal'),cat='rooftop',notes='chain every 2 m along x; bracket at x=-1; stands on a wall top, leaning outwards +z')
def f():
    G_='galv'; box(G_,-1.045,-.955,0,.008,-.06,.10,.001); tube(G_,[(-1,.0,.0),(-1,.30,.0),(-1,.70,.26)],sec=[(.012,-.012),(.012,.012),(-.012,.012),(-.012,-.012)],fil=.02,up=(1,0,0)); P=[(.10,0),(.21,0),(.34,.022),(.45,.092),(.56,.163),(.67,.236)]
    for y,z in P: cyl('plastic#e9e9e2',.013,-1.03,-.97,y,z+.024,axis='x',s=10); lathe('plastic#e9e9e2',[(.013,-.012),(.018,-.006),(.018,.006),(.013,.012)],10,-1,y,z+.024,axis='x') if L()<2 else None; rod('steel_smooth',(-1,y,z+.024),(1,y,z+.024),(.0014,.0018,.0030,.0045)[L()],4,caps=False)
    with at(0,.51,.150,rx=-32): dq('a_stick:peligro',(0,0,.003),.20,.13); dq('paint#e8c21a',(0,0,.001),.20,.13,'-z')
    cbox(-1,1,0,.7,0,.27)
@prop('drainpipe','fixtures',(.16,3.0,.15),mount='wall',mass=5,mat='plastic',anchored=True,breaks=(2,'plastic'),cat='rooftop',notes='3 m module, y -1.5..1.5; stack vertically; pipe axis at z=.075')
def f():
    m='plastic_aged#c9c6bb'; cyl(m,.050,-1.5,1.5,0,.075,s=18,b=.001); lathe(m,[(.0505,1.36),(.057,1.37),(.057,1.5)],18,0,0,.075)
    for y in(-1.0,.35): lathe('galv',[(.0515,y-.014),(.053,y-.012),(.053,y+.012),(.0515,y+.014)],18,0,0,.075); box('galv',-.075,.075,y-.012,y+.012,.0,.004,.001); [box('galv',s*.054,s*.057,y-.012,y+.012,.003,.075,.0005) for s in(-1,1)]; [screw('galv',s*.066,y,.004,.006) for s in(-1,1)]
@prop('roof_hatch',RF,(1.0,.42,1.05),mass=48,anchored=True,cat='rooftop',notes='node lid opens about x at the back; dark shaft below')
def f():
    m='paint_aged#8b9396'; prism(m,[(-.48,-.48),(.48,-.48),(.48,.48),(-.48,.48)],0,.30,'xz',b=.006,holes=[[(-.42,-.42),(.42,-.42),(.42,.42),(-.42,.42)]]); dq('plastic#0a0c0d',(0,.01,0),.84,.84,'+y'); prism('galv',[(-.56,-.56),(.56,-.56),(.56,.56),(-.56,.56)],0,.012,'xz',b=.002,holes=[[(-.47,-.47),(.47,-.47),(.47,.47),(-.47,.47)]])
    with node('lid',(0,.31,-.50),type='hinge',axis='x',range=(0,-85)): 
        loft(m,[[(x,.305,-z) for x,z in rrect(1.02,1.02,.02,1)],[(x,.355,-z) for x,z in rrect(1.02,1.02,.02,1)],[(x,.385,-z) for x,z in rrect(.90,.90,.05,1)]],True,True,crease=25); tube('galv',[(-.10,.33,.51),(-.10,.33,.56),(.10,.33,.56),(.10,.33,.51)],.008,8,fil=.02); box('brass',.20,.25,.29,.34,.512,.535,.004) if L()<2 else None; dq('a_panel:serial',(-.25,.385,.2),.12,.075,'+y',off=.001)
    [cyl('galv',.014,x-.06,x+.06,.31,-.505,axis='x',s=8) for x in(-.3,.3)]; cbox(-.52,.52,0,.38,-.52,.52)
@prop('pergola',RF,(3.2,2.55,3.2),mass=260,mat='wood',anchored=True,breaks=(12,'wood'),cat='rooftop',lods=4)
def f():
    W_='wood_cedar*0.85'
    for sx in(-1,1):
        for sz in(-1,1): box(W_,sx*1.40-.055,sx*1.40+.055,.03,2.22,sz*1.40-.055,sz*1.40+.055,.006); cb('galv',sx*1.40,0,sz*1.40,.17,.03,.17,.002); [tube(W_,[(sx*1.40,1.78,sz*1.35),(sx*1.40,2.20,sz*.93)],sec=rrect(.05,.07,.004,1),up=(1,0,0)),tube(W_,[(sx*1.35,1.78,sz*1.40),(sx*.93,2.20,sz*1.40)],sec=rrect(.05,.07,.004,1),up=(0,0,1))]
    for x in(-1.40,1.40): [prism(W_,[(-1.6,2.31),(-1.5,2.22),(1.5,2.22),(1.6,2.31),(1.6,2.38),(-1.6,2.38)],x+s*.075-.02,x+s*.075+.02,'zy',b=.003) for s in(-1,1)]
    n=11 if L()<3 else 6
    for i in range(n): z=-1.5+i*3.0/(n-1); box(W_,-1.6,1.6,2.38,2.48,z-.022,z+.022,.003,grain='x')
    for i in range(16 if L()<2 else 0): x=-1.5+i*.2; box(W_,x-.012,x+.012,2.48,2.505,-1.6,1.6,.001,grain='z')
    # bougainvillea: trunk at the +x+z post, shoots that run over the slats, some that hang over the edges
    g=np.random.default_rng(5); st=np.array(cr([(1.47,0,1.47),(1.50,.7,1.45),(1.44,1.5,1.50),(1.42,2.3,1.42),(1.34,2.52,1.30)],4)); tube('wood_ext',st,.02,6,rs=np.linspace(1,.55,len(st))*.024,g=False); Q=[(st[2:],150,.075,.25)]; t=np.linspace(0,1,15)
    for k in range(12):
        h=np.radians(172+106*k/11+g.normal(0,4)); l=g.uniform(1.5,2.9) if 1<k<10 else 2.3; w=.13*np.sin(t*g.uniform(5,8)+k)*t; q=np.c_[1.30+math.cos(h)*t*l-math.sin(h)*w,2.52+.035*np.abs(np.sin(t*9+k)),1.30+math.sin(h)*t*l+math.cos(h)*w]; q[:,[0,2]]=np.clip(q[:,[0,2]],-1.5,1.60); Q.append((q,60,.070,.40))
    for k,(x,l) in enumerate(((1.10,.62),(.62,.95),(.10,.45),(1.30,.80),(.78,.50))):
        q=np.array(cr([(x,2.52,1.20),(x+.04,2.545,1.50),(x+.03,2.47,1.67),(x,2.47-l*.5,1.72),(x-.03,2.47-l,1.70)],4)); Q.append((q if k<3 else q[:,[2,1,0]],70,.045,-.15))
    [tube('wood_ext',q,.006,4,rs=np.linspace(.0085,.003,len(q)),caps=False,g=False) for q,*_ in Q[1:]] if L()<2 else None
    A=[];E=[]; nz=lambda P: np.sin(P[:,0]*4.1+1)*np.cos(P[:,2]*3.7-.6)+.6*np.sin(P[:,0]*7.3-P[:,1]*5+P[:,2]*6.1)
    for q,m,sg,u in Q:
        ln=np.linalg.norm(np.diff(q,axis=0),axis=1).sum(); T=np.gradient(q,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True)
        def on(n,s,up): i_=g.uniform(0,len(q)-1.001,n); a=i_.astype(int); f_=(i_-a)[:,None]; return q[a]*(1-f_)+q[a+1]*f_+g.normal(0,s,(n,3)).clip(-1.5*s,1.5*s),T[a]*.55+g.normal(0,.55,(n,3))+[0,up,0]
        A.append(on(int(ln*m*.27),sg*.75,u)); P,D=on(int(ln*m*1.1),sg*1.15,u); k=nz(P)>-.12; P[:,1]+=.045 if u>.3 else 0; E.append((P[k],D[k]))
    A,E=[(np.concatenate([a for a,_ in X]),np.concatenate([b for _,b in X])) for X in(A,E)]; A[0][:,1]=np.maximum(A[0][:,1],.10)
    leaves('leaf',*A,.33,('#5f8a45','#79a357','#4d7838','#6d9a4c'),shape='bougain',seed=2,fold=.30); leaves('leaf',*E,.125,('#c2206a','#d93a86','#b81e62','#e0569a','#cf2c78'),seed=1,shape='bract',fold=.35)
    [cbox(sx*1.4-.06,sx*1.4+.06,0,2.3,sz*1.4-.06,sz*1.4+.06) for sx in(-1,1) for sz in(-1,1)]; cbox(-1.6,1.6,2.22,2.5,-1.6,1.6)
@prop('grill_parrilla',RF,(1.35,1.18,.62),mass=46,knock=160,breaks=(5,'metal'),cat='rooftop',light_note='coals em_glow')
def f():
    B='metal_dark'; loft(B,[[(x,.72,-z) for x,z in rrect(.72,.42,.05,3)],[(x,.90,-z) for x,z in rrect(.80,.50,.05,3)]],True,False); loft(B,[[(x,.90,-z) for x,z in rrect(.80,.50,.05,3)],[(x,.90,-z) for x,z in rrect(.76,.46,.05,3)],[(x,.76,-z) for x,z in rrect(.70,.40,.05,3)]],False,True,crease=30)
    for sx in(-1,1):
        for sz in(-1,1): tube(B,[(sx*.32,.74,sz*.17),(sx*.36,.0 if sx<0 else .09,sz*.21)],.014,8)
    [tube(B,[(-.35,.22,z),(.35,.22,z)],.009,6) for z in(-.20,.20)]; [box('steel_brushed',-.34,.34,.225,.235,-.19+i*.05,-.165+i*.05,.001) for i in range(8)] if L()<2 else None; [cyl('rubber',.09,z-.02,z+.02,.36,.09,axis='z',s=18) if False else wheel('rubber','plastic#8a8d8c',.09,.035,.365,.09,z,axis='z',s=18) for z in(-.25,.25)]
    if L()<2:
        g=rng(); [sphere('metal_dark*0.35' if i%3 else 'em_glow',g.uniform(.022,.034),g.uniform(-.30,.30),.785+g.uniform(0,.02),g.uniform(-.16,.16),6,sy=.7) for i in range(60 if L()==0 else 20)]
    n=17 if L()<2 else 8
    for i in range(n): x=-.35+i*.70/(n-1); cyl('chrome',.0035*(17/n)**.5,-.225,.225,x,.885,axis='z',s=5)
    [cyl('chrome',.005,-.36,.36,.879,z,axis='x',s=6) for z in(-.2,0,.2)]
    if L()<2: [sdf('meat',S.disp(S.ell((-.18+i*.18,.905,.02*(-1)**i),(.075,.014,.10)),lambda P:.004*np.sin(P[:,0]*60)*np.sin(P[:,2]*50)),(-.18+i*.18-.09,.88,-.14),(-.18+i*.18+.09,.93,.14),.008,260,key=f'm{i}') for i in range(3)]; [sphere('crust#c8502a',.017,.29,.905,-.15+j*.06,8,sz=2.2) for j in range(5)]
    for s in(-1,1): box('wood_oak',s*.55-.13,s*.55+.13,.875,.895,-.20,.20,.004); [tube(B,[(s*.40,.86,z),(s*.66,.86,z)],.008,6) for z in(-.16,.16)]; sup(.895,s*.55-.12,s*.55+.12,-.19,.19)
    with node('lid',(0,.905,-.25),type='hinge',axis='x',range=(0,-95)):
        with at(0,.905,-.25,rx=-92): surf(B,lambda u,v:((u-.5)*.80,.20*np.sin(v*PI)**.62*(1-.06*(2*u-1)**6),.50*v),10,10,thick=.008,flip=True); [prism(B,[(0,0)]+[(.50*v,.195*math.sin(v*PI)**.62) for v in np.linspace(0,1,seg(12,4)+1)[1:-1]]+[(.50,0)],s*.392-.004,s*.392+.004,'zy',b=0) for s in(-1,1)]; tube('wood_oak',[(-.14,.10,.56),(.14,.10,.56)],.013,8); [tube('chrome',[(s*.12,.10,.49),(s*.12,.10,.56)],.006,6) for s in(-1,1)]; cyl('steel_brushed',.03,.0,.0,0,0,s=3) if False else None
    cbox(-.68,.68,0,.90,-.26,.26)
@prop('umbrella_patio',RF,(2.9,2.6,2.9),mass=42,mat='fabric',anchored=False,knock=170,breaks=(4,'fabric'),cat='rooftop',lods=4,tint=dict(material='canvas',palette=['#e3d9c2','#7a2a24','#1f4a44','#c98a2a','#2a2e32']))
def f():
    umbrella(['canvas#e3d9c2'],1.45,2.12,8,.42,.14,pole=.022,polemat='wood_cedar',ribs='wood_cedar',y0=.0,top='wood_cedar'); lathe('concrete',[(.27,0),(.28,.01),(.28,.05),(.24,.07),(.06,.085),(.05,.09),(.05,.30),(.028,.31)],28,crease=40); ccyl(.27,0,.09); ccyl(.03,0,2.5)
    if L()<2: cyl('brass',.034,1.05,1.10,s=12); tube('chrome',[(.03,1.075,0),(.07,1.075,0),(.07,1.02,0)],.005,6)
