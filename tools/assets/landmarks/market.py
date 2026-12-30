"""Market stalls full of goods (covered market, kiosks, food counters).  Every st_*() draws into mesh i inside the current transform:
stall front line at z=0, customers at +Z, body towards -Z, width w along X.  Loose props are listed through B.prop (canonical prop ids)."""
from kit import *; from parts import *; from stalls import C,fab,FAB; import mats
WX=np.array((.82,.78,.66)); PKC='E3342F F6C927 1E66B4 2E9E4F F08A24 F4F1EA 7A2E8C D94F8A 8BC34A 5B3A21 F6F0D0 B01C2E 2BA6B8 F2B8C6'.split()
def wax(m,h,k=1.): return m.tint(tuple(np.array(C(h,k))/WX))
def pk(m,h,k=1.): return m.tint(tuple(np.array(C(h,k))/.72))
def yaw_of(m): return math.atan2(m.M[0,2],m.M[2,2])
def pr(B,m,id,x,y,z,yaw=0.,**k): p=m.pt((x,y,z))[0]; B.prop(id,p[0],p[1],p[2],yaw+yaw_of(m),**k)
_NUM={}
def num(m,t,x,y,h,mat,z,font='BebasNeue'):
    """flat low-poly number"""
    from shapely.affinity import affine_transform
    if t not in _NUM:
        X=0; P=[]
        for ch in t: g,a=glyph(font,ch,1); P.append(affine_transform(g,[1,0,0,1,X,0])); X+=a
        _NUM[t]=affine_transform(unary_union(P).simplify(.02),[1,0,0,1,-X/2,0])
    with m.lod(L0),m.nosolid(): m.panel(affine_transform(_NUM[t],[h,0,0,h,x,y]),mat,z)
def lamp(m,x,y,z,L=1.2,mat='em_cool'):
    with m.nosolid(): m.box(x-L/2,x+L/2,y,y+.05,z-.05,z+.05,'metal_paint#white',skip='y'); m.box(x-L/2+.03,x+L/2-.03,y-.025,y,z-.018,z+.018,mat,skip='Y')
_FR=np.random.RandomState(3); BKC=["wood_paint#white","wood_paint#A9CDB8","wood_paint#E4CF8F","wood_paint#A9C3D6","wood_paint#D9B0A0"]
def frame(m,w,d,h=2.35,sign=None,post='metal_paint#white',back='wood_paint#white',roof='w:metal_corrugated',sides=1.9,deep=None,light=True,bk=True):
    """white steel stall frame: posts, rails, partition panels, sheet roof, sign board, tube lamp"""
    if back=='wood_paint#white': back=BKC[_FR.choice(5,p=[.36,.22,.16,.14,.12])]
    for x in(-w/2,w/2):
        for z in(-.03,-d+.03): m.box(x-.022,x+.022,0,h,z-.022,z+.022,post,skip='yY')
    with m.nosolid():
        m.box(-w/2,w/2,h-.04,h,-.05,-.01,post,skip='xX'); m.quad((-w/2-.05,h+.05,.12),(w/2+.05,h+.05,.12),(w/2+.05,h+.16,-d-.02),(-w/2-.05,h+.16,-d-.02),roof); m.quad((w/2+.05,h+.04,.12),(-w/2-.05,h+.04,.12),(-w/2-.05,h+.15,-d-.02),(w/2+.05,h+.15,-d-.02),'metal_paint#white')
        if light: lamp(m,0,h-.10,-.40)
        if isinstance(sign,tuple):                                    # plain painted board with the stall number
            with pk(m,sign[0]): m.box(-w/2+.04,w/2-.04,h+.05,h+.44,.08,.12,'plastic_white')
            num(m,sign[1],0,h+.13,.24,'paper',.123)
        elif sign:
            with m.lod(MID): art(m,sign,0,h+.27,.10,w=min(2.6,w-.06),box_=.03,boxmat='metal_paint#dgrey')
            with m.lod(FAR&~MID): art(m,sign,0,h+.27,.10,w=min(2.6,w-.06))
    if bk: m.box(-w/2,w/2,0,h,-d-.01,-d+.015,back,skip='yYxX')
    if sides:
        for x in(-w/2,w/2): m.box(x-.012,x+.012,.0,sides,-d+.02,-.30 if deep is None else -deep,back,skip='yzZ')
def counter(m,w,z0,z1,h,front='tile_white',top='stone_white',x0=None,over=.05,toe=.08):
    a=-w/2 if x0 is None else x0; m.box(a,a+w,toe,h-.04,z0,z1,front,skip='yY');
    with m.nosolid(): m.box(a,a+w,0,toe,z0+.05,z1-.05,'metal_paint#dgrey',skip='yY')
    m.box(a-.01,a+w+.01,h-.04,h,z0-.01,z1+over,top)
# ---------------------------------------------------------------- goods
def fruit(m,x,y,z,r,c,sy=1.,n=6,k=4):
    with wax(m,c): ellipsoid(m,x,y+r*sy,z,r,r*sy,r,'wax',n=n,k=k)
def bananas(m,x,y,z,n=7,seed=0,s=1.):
    rs=np.random.RandomState(seed)
    with wax(m,'E8C33A' if seed%4 else '9DB04A'),m.lod(L0),m.nosolid():
        for j in range(n):
            a=j/n*2*PI+rs.uniform(-.2,.2); q=.07*s; ca,sa=math.cos(a),math.sin(a); m.tube([(x+.015*ca,y,z+.015*sa),(x+q*ca,y-.06*s,z+q*sa),(x+q*1.25*ca,y-.14*s,z+q*1.25*sa),(x+q*.9*ca,y-.20*s,z+q*.9*sa)],.017*s,'wax',n=3,cap=False)
def pineapple(m,x,y,z,s=1.):
    with wax(m,'B77B2E'): ellipsoid(m,x,y+.10*s,z,.062*s,.10*s,.062*s,'wax',n=7,k=5)
    with wax(m,'4F7A3A'),m.lod(L0),m.nosolid():
        for j in range(6): a=j*1.05; ca,sa=math.cos(a),math.sin(a); m.quad((x-.018*sa,y+.18*s,z+.018*ca),(x+.018*sa,y+.18*s,z-.018*ca),(x+.075*s*ca+.002,y+.33*s,z+.075*s*sa),(x+.075*s*ca,y+.33*s,z+.075*s*sa),'wax'); m.quad((x+.018*sa,y+.18*s,z-.018*ca),(x-.018*sa,y+.18*s,z+.018*ca),(x+.075*s*ca,y+.33*s,z+.075*s*sa),(x+.075*s*ca+.002,y+.33*s,z+.075*s*sa),'wax')
def packs(m,w,y,z,H,d,seed,dens=.13,lod=MID):
    """row of packaged goods on a shelf"""
    rs=np.random.RandomState(seed); x=-w/2+.03
    with m.nosolid():
        while x<w/2-.10:
            c=PKC[rs.randint(len(PKC))]; n=rs.randint(1,4); bw=rs.uniform(.06,dens); bh=H*rs.uniform(.45,.92); dd=min(d,rs.uniform(.05,.14)); tall=rs.rand()<.25
            for _ in range(n):
                if x+bw>w/2-.02: break
                with pk(m,c),m.lod(lod if not tall else L0):
                    if tall: m.cyl(x+bw/2,z,min(bw,.09)/2,y,y+bh,'plastic_white',n=6)
                    else: m.box(x,x+bw-.006,y,y+bh,z-dd/2,z+dd/2,'plastic_white',skip='yz');
                if not tall:
                    with pk(m,PKC[(rs.randint(len(PKC)))]),m.lod(L0): m.panel((x+.008,y+bh*.30,x+bw-.014,y+bh*.66),'plastic_white',z+dd/2+.0015)
                x+=bw
            x+=rs.uniform(.0,.02)
def shelves(m,w,ys,z,d,seed,H=.30,board='wood_paint#white'):
    for k,y in enumerate(ys):
        with m.nosolid(): m.box(-w/2,w/2,y-.022,y,z-d/2,z+d/2,board)
        packs(m,w,y,z,(ys[k+1]-y-.04) if k+1<len(ys) else H,d,seed*31+k)
def sack(m,x,z,r,h,c,seed=0,y=0.,heap='dust_gravel'):
    """open jute sack with rolled rim and a heap of grain/potatoes tinted c"""
    with m.at(x,y,z),m.nosolid():
        with fab(m,'BFA67A'): m.lathe([(r*.80,0),(r*1.04,h*.25),(r,h*.7),(r*.96,h-.05),(r*1.06,h-.02),(r*1.06,h+.02),(r*.94,h+.03)],8,'fabric')
        with m.tint(tuple(np.array(C(c))*3.4)): m.lathe([(r*.95,h+.0),(r*.5,h+.08),(0,h+.115)],8,heap)
    m.wbox(x-r,x+r,y,y+h,z-r,z+r,'cloth')
def fish(m,x,y,z,L,yaw,c='8FA0AA',seed=0):
    w,h=L*.16,L*.09; t=np.array([0,.12,.35,.62,.85,.93]); f=np.array([.25,.72,1.,.72,.24,.16]); G=[]
    with m.at(x,y,z,yaw=yaw),wax(m,c),m.nosolid():
        for a,b in zip(t,f): G.append([((a-.5)*L,h*.5+h*.5*b*math.sin(q),w*.5*b*math.cos(q)) for q in np.linspace(0,2*PI,7)])
        G=np.array(G); m.loft(G,'wax',cu=True); g=m.parts[-1] if m.parts else None; cen=m.pt((0,h*.5,0))[0]
        if g is not None and ((g['p']-cen)*g['n']).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        with m.lod(L0): [m.quad(*(q if s else q[::-1]),'wax') for s in(0,1) for q in([(.40*L,h*.5,0),(.52*L,h*.45,-w*.62),(.49*L,h*.5,0),(.52*L,h*.55,w*.62)],)]
def carcass(m,x,y,z,h,seed=0,kind='beef'):
    """hanging cut, hook point at y"""
    rs=np.random.RandomState(seed);
    with m.nosolid():
        m.tube([(x,y+.10,z),(x,y+.02,z),(x+.02,y-.02,z),(x,y-.04,z)],.005,'steel',n=4)
        if kind=='beef':
            with wax(m,('9A2B26','A8322B','7F211E')[seed%3]):
                with m.at(x,y-h,z,yaw=rs.uniform(0,6)): m.lathe([(.001,0),(h*.13,h*.06),(h*.20,h*.24),(h*.17,h*.46),(h*.10,h*.72),(h*.05,h*.9),(.012,h)],8,'wax')
            with wax(m,'E9D9C4'),m.lod(L0):
                with m.at(x,y-h,z,yaw=rs.uniform(0,6)): m.lathe([(h*.205,h*.20),(h*.212,h*.26),(h*.19,h*.40)],5,'wax',a0=0,a1=1.6)
        else:
            with wax(m,'E3BE7C'):
                ellipsoid(m,x,y-h*.45,z,h*.23,h*.36,h*.25,'wax',n=8,k=5)
                with m.lod(L0): [ellipsoid(m,x+s*h*.13,y-h*.80,z+h*.05,h*.07,h*.18,h*.07,'wax',n=6,k=4) for s in(-1,1)]
def bucket(m,x,z,r,h,c,y=0.):
    with m.at(x,y,z),m.nosolid(),pk(m,c): m.lathe([(r*.78,0),(r,h)],10,'plastic_white'); m.lathe([(r*.96,h),(r*.80,h*.72)],10,'plastic_white')
def bunch(m,x,y,z,r,h,c,seed=0,n=9):
    """bunch of flowers standing in a bucket"""
    rs=np.random.RandomState(seed)
    with m.nosolid():
        with wax(m,'4C7A3C'),m.at(x,y,z): m.lathe([(r*.35,0),(r*.75,h*.62),(r*.95,h*.80)],7,'wax'); m.lathe([(r*.95,h*.80),(0,h*.86)],7,'wax')
        for j in range(n):
            a=j*2.4; q=r*math.sqrt((j+.4)/n);
            with wax(m,c if j%4 else 'F6EFE2'): ellipsoid(m,x+q*math.cos(a),y+h*(.90+.12*rs.rand()),z+q*math.sin(a),r*.26,r*.20,r*.26,'wax',n=6,k=3)
# ---------------------------------------------------------------- stalls
CR='apples limes lemons onions potatoes avocados pears kiwis pomegranates bananas'.split()
def st_fruit(B,i,w,d,seed,sign='s_pocha',props=1):
    rs=np.random.RandomState(seed); frame(i,w,d,sign=sign,sides=1.5); n=int((w-.10)/.53)
    for k in range(3):
        y,z=.30+.30*k,-.26-.43*k; i.box(-w/2+.05,w/2-.05,y-.03,y,z-.215,z+.215,'wood_old',skip='xX'); i.box(-w/2+.05,w/2-.05,0 if k==0 else y-.30,y-.03,z+.18,z+.20,'wood_old',skip='xXyYz')
        for j in range(n):
            if rs.rand()<(.94 if props else 0): pr(B,i,'ph:crate_'+CR[(j//2+k*3+seed)%len(CR)],(j-(n-1)/2)*.53,y,z,PI if rs.rand()<.5 else 0)
    with i.lod(L0|L1):
        for k in range(4):
            x=-w/2+.35+k*(w-.7)/3; i.tube([(x,2.32,-.22),(x,2.06,-.22)],.004,'steel',n=3,cap=False); bananas(i,x,2.08,-.22,seed=seed+k,s=1.35)
        for k in range(5): pineapple(i,-w/2+.35+k*.30,1.18,-d+.20) if d>1.6 else None
        i.box(-w/2+.05,w/2-.05,1.15,1.18,-d+.05,-d+.36,'wood_old',solid=False)
        for k in range(5): fruit(i,w/2-.25-k*.24,1.18,-d+.20,.105,('3F6B35','6E8F3A','D98E2B')[(k+seed)%3],n=7,k=5)
    if props: pr(B,i,'crate_wood',-w/2+.5,0,.30,0); pr(B,i,'ph:crate_'+CR[(seed*3)%10],-w/2+.45,.35,.30,0); pr(B,i,'ph:crate_'+CR[(seed*7+1)%10],w/2-.45,0,.28,.1)
def greens(m,x,y,z,s,c,seed=0,n=9):
    """leafy bunch: ring of folded leaves"""
    rs=np.random.RandomState(seed)
    with m.nosolid():
        for k in range(n):
            a=k*2.4+rs.uniform(-.2,.2); t=.35+.65*(k/n); ca,sa=math.cos(a),math.sin(a); L=s*(.55+.45*t); w=s*.34; y1=y+s*(.62-.42*t); d=np.array([ca,0,sa]); q=np.array([-sa,0,ca]); o=np.array([x,y+.01,z]); mid=o+d*L*.55+[0,y1-y+.02*s,0]; tip=o+d*L+[0,(y1-y)*.55,0]
            with wax(m,c,.75+.5*rs.rand()): m.loft(np.array([[o-q*w*.12,o+[0,.012*s,0],o+q*w*.12],[mid-q*w*.62+[0,.10*s,0],mid,mid+q*w*.62+[0,.10*s,0]],[tip-q*w*.30,tip,tip+q*w*.30]]),'leaf_ds')
def st_veg(B,i,w,d,seed,sign='s_chacrita',props=1):
    """vegetable stall: two sloping rows of crates, leafy greens and squash in front"""
    rs=np.random.RandomState(seed); frame(i,w,d,sign=sign,sides=1.5); n=int((w-.10)/.53)
    for k,(y,z) in enumerate(((.38,-.55),(.66,-.98),(1.05,-1.42))):
        i.box(-w/2+.05,w/2-.05,y-.03,y,z-.215,z+.215,'wood_old',skip='xX'); i.box(-w/2+.05,w/2-.05,max(0,y-.40),y-.03,z+.18,z+.20,'wood_paint#8FB79F',skip='xXyYz')
        for j in range(n):
            if props: pr(B,i,'ph:crate_'+('onions','potatoes','limes','avocados','lemons','potatoes','kiwis','onions')[(j//2+k*3+seed)%8],(j-(n-1)/2)*.53,y,z,PI if rs.rand()<.5 else 0)
    i.box(-w/2+.05,w/2-.05,0,.20,-.30,.02,'wood_old',skip='yz')
    for k in range(9): x=-w/2+.22+k*(w-.44)/8; (greens(i,x,.20,-.13+.05*(k%2),.24,('5E8F3A','3E7A36','7FA84A','4B6E3A')[(k//2+seed)%4],seed*7+k) if (k//3+seed)%3 else fruit(i,x,.20,-.14,.085,('D98E2B','E8D9A0','8C3B5A')[(k+seed)%3],.95,n=8,k=5))
    with i.lod(L0|L1):
        for k in range(3):
            with wax(i,('C98A3A','6E7F3C','D8A24A')[(k+seed)%3]): ellipsoid(i,w/2-.32-k*.40,.15,.26,.18,.15,.18,'wax',n=11,k=6)
        for k in range(4): x=-w/2+.45+k*(w-.9)/3; i.tube([(x,2.32,-.22),(x,2.10,-.22)],.004,'steel',n=3,cap=False); greens(i,x,1.92,-.22,.17,'8C6B3A' if k%2 else 'B9A16A',seed+k,n=6)
def st_sacks(B,i,w,d,seed,sign='s_batan',spices=True):
    rs=np.random.RandomState(seed); frame(i,w,d,sign=sign,sides=1.5); col='C98A2C 8E2B1E D9B25A 6E4A26 E8DEC2 A85A1E 3E2A1C B8C07A'.split() if spices else '8A6A46 B08A5A 5E3B52 C2A070 7A5438 94703F'.split(); n=int((w-.2)/.46)
    for r_ in range(2):
        for k in range(n): sack(i,(k-(n-1)/2)*.46,-.28-.48*r_,.205,.42+.20*r_,col[(k+r_*3+seed)%len(col)],seed+k,heap='dust_gravel' if spices or k%2 else 'gravel_heap' if False else 'dust_gravel')
    if spices:
        shelves(i,w-.1,(1.15,1.48,1.80),-d+.17,.24,seed)
        with i.lod(L0),i.nosolid():
            for k in range(7):
                with wax(i,PKC[(k*3+seed)%len(PKC)]): ellipsoid(i,-w/2+.25+k*(w-.5)/6,2.02-.05*(k%2),-.16,.06,.11,.05,'wax',n=6,k=4)
        pr(B,i,'ph:scale_kitchen' if False else 'ph:basket_flat',.3,1.00,-1.0,.2) if False else None
    else: [pr(B,i,'ph:crate_potatoes' if k%2 else 'ph:crate_onions',-w/2+.40+k*.54,1.12,-d+.24,0) for k in range(int((w-.2)/.54))]; i.box(-w/2+.05,w/2-.05,1.09,1.12,-d+.04,-d+.44,'wood_old',solid=False)
def st_groc(B,i,w,d,seed,sign='s_lucho'):
    frame(i,w,d,sign=sign,sides=2.1); counter(i,w-.1,-.62,-.10,.92,'wood_paint#D9B25A' if seed%2 else 'wood_paint#2F62A3','wood_oak'); shelves(i,w-.1,(.35,.72,1.08,1.42,1.76),-d+.16,.26,seed); packs(i,w-.3,.92,-.38,.16,.3,seed*7+3)
    with i.nosolid(),i.lod(L0):
        for k in range(9):
            with wax(i,('E8DEC2','C98A2C','8E2B1E','D9B25A')[(k+seed)%4]): ellipsoid(i,-w/2+.22+k*(w-.44)/8,1.98-.09*(k%2),-.14,.055,.10,.05,'wax',n=6,k=4)
            i.box(-w/2+.21+k*(w-.44)/8,-w/2+.23+k*(w-.44)/8,2.08,2.30,-.145,-.135,'plastic_white',skip='yYxXz')
def st_meat(B,i,w,d,seed,sign='s_novillo',kind='beef'):
    frame(i,w,d,sign=sign,back='tile_white',sides=2.2,deep=.0); counter(i,w-.04,-.80,-.06,.86,'tile_white','stone_white')
    with i.nosolid():
        i.box(-w/2+.10,w/2-.10,.86,.90,-.70,-.14,'steel',skip='y'); rs=np.random.RandomState(seed)
        for k in range(8):
            x,z=-w/2+.28+(k%4)*(w-.56)/3,-.28-.26*(k//4)
            if kind=='beef':
                with wax(i,('A8322B','8C2320','C25A4C')[k%3]): ellipsoid(i,x,.93,z,.13,.045,.09,'wax',n=8,k=3)
            else:
                with wax(i,'E6C584'): ellipsoid(i,x,.96,z,.10,.07,.075,'wax',n=7,k=4)
        i.quad((-w/2+.06,.90,-.10),(w/2-.06,.90,-.10),(w/2-.06,1.26,-.22),(-w/2+.06,1.26,-.22),'glass',uv=[(0,0)]*4); i.box(-w/2+.05,w/2-.05,1.25,1.27,-.24,-.20,'steel')
        i.tube([(-w/2+.05,2.08,-.55),(w/2-.05,2.08,-.55)],.014,'steel',n=6)
        for k in range(6 if kind=='beef' else 8): carcass(i,-w/2+.28+k*(w-.56)/(5 if kind=='beef' else 7),1.98,-.55,.62-.16*((k+seed)%3) if kind=='beef' else .40,seed+k,kind)
    if d>1.9: i.cyl(w/2-.55,-d+.42,.24,0,.80,'wood_old',n=12); pr(B,i,'ph:knife_fish' if False else 'cutting_board',-w/2+.5,.86,-.62,.3)
def st_fish(B,i,w,d,seed,sign='s_caballa'):
    frame(i,w,d,sign=sign,back='tile_blue',sides=2.2,deep=.0); rs=np.random.RandomState(seed); i.box(-w/2+.02,w/2-.02,0,.60,-1.02,-.06,'tile_blue',skip='yY'); sl=lambda z:.66+.26*(-.06-z)/.96
    with i.nosolid():
        i.box(-w/2+.02,w/2-.02,.60,.72,-.085,-.05,'steel'); k=11; X=np.linspace(-w/2+.03,w/2-.03,k); Z=np.linspace(-.085,-1.02,5); G=np.array([[(x,sl(z)+.018*noise(np.array([[x*9,z*9,seed]]),1.,seed)[0],z) for x in X] for z in Z]); i.loft(G,'plastic_white'); g=i.parts[-1]
        if g['n'][:,1].mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        for r_,(nf,L,z) in enumerate(((9,.36,-.24),(6,.50,-.50),(8,.40,-.78))):
            for j in range(nf): x=-w/2+.22+j*(w-.44)/(nf-1); zz=z+rs.uniform(-.02,.02); fish(i,x,sl(zz)+.014+.012*(j%2),zz,L*(1+.12*rs.rand()),PI/2+rs.uniform(-.22,.22)+(.55 if r_!=1 else -.5),('7C8E99','A9B4B4','B5604C','5F7078')[(r_+seed)%4],j)
        with wax(i,'C8553D'): [ellipsoid(i,w/2-.22-.05*(j%3),sl(-.95)+.03,-.80-.05*(j//3),.03,.022,.045,'wax',n=5,k=3) for j in range(9)]
        i.tube([(-w/2+.05,2.05,-.35),(w/2-.05,2.05,-.35)],.012,'steel',n=5)
    pr(B,i,'ph:crate_plastic_b',-w/2+.4,0,-d+.35,.1); pr(B,i,'cutting_board',.5,.92,-1.2,.1) if False else None
def st_cheese(B,i,w,d,seed,sign='s_andahua'):
    frame(i,w,d,sign=sign,sides=2.0); counter(i,w-.1,-.70,-.10,.90,'wood_oak','wood_oak'); rs=np.random.RandomState(seed)
    for y in(1.12,1.50,1.86): i.box(-w/2+.05,w/2-.05,y-.03,y,-d+.05,-d+.36,'wood_oak',solid=False)
    with i.nosolid():
        for y in(1.12,1.50):
            for k in range(int((w-.2)/.27)):
                for j in range(1+rs.randint(0,3)):
                    with wax(i,('EBCB74','F0E2B0','D9A03F')[(k+seed)%3]): i.cyl(-w/2+.24+k*.27,-d+.20,.115,y+j*.075,y+j*.075+.07,'wax',n=10)
        for k in range(6):
            with wax(i,('F1E4BE','EBCB74')[k%2]): i.box(-w/2+.20+k*(w-.5)/5,-w/2+.40+k*(w-.5)/5,.90,1.02,-.45,-.25,'wax',bevel=.012)
        for k in range(8):
            with wax(i,'8E3B28'): ellipsoid(i,-w/2+.30+k*(w-.6)/7,2.02-.12,-.30,.035,.17,.035,'wax',n=6,k=4)
    pr(B,i,'ph:cheese_box',.4,.90,-.55,.3)
def st_flowers(B,i,w,d,seed,sign='s_maruja'):
    frame(i,w,d,sign=sign,sides=1.4); cols='E3477A F2C230 F6F2EA B02A4A E88A3C 9A5BB5'.split()
    for r_ in range(3):
        i.box(-w/2+.05,w/2-.05,0,.18+.26*r_,-.62-.40*r_,-.22-.40*r_,'wood_paint#8FB79F',skip='yz') if r_ else None
        for k in range(6): x=-w/2+.26+k*(w-.52)/5; z=-.02-.42*r_; y=0 if r_==0 else .18+.26*r_; bucket(i,x,z,.14,.30,('2F62A3','2E7D6B','F4F1EA')[(k+r_)%3],y); bunch(i,x,y+.22,z,.17,.42,cols[(k*5+r_*2+seed)%6],seed*7+k+r_*11,n=7)
def st_food(B,i,w,d,seed,sign='s_nelly'):
    """food counter with stools, stock pots on a range, hood, menu board"""
    frame(i,w,d,sign=sign,back='w:wall_tile_kitchen',sides=2.2,deep=.0); counter(i,w-.04,-.62,-.16,1.02,('tile_beige','w:wall_tile_blue','w:tile_mosaic_small')[seed%3],'stone_white',over=.16)
    i.box(-w/2+.10,w/2-.70,0,.84,-d+.04,-d+.66,'steel',skip='yz')
    with i.nosolid():
        for k in range(3):
            x=-w/2+.42+k*.52
            with i.at(x,.84,-d+.36): i.lathe([(.17,0),(.175,.26-.05*(k%2)),(.165,.27-.05*(k%2)),(.16,.05)],12,'steel'); i.lathe([(.16,.20-.04*(k%2)),(0,.215-.04*(k%2))],12,'wax')
        i.box(-w/2+.10,w/2-.70,1.86,2.10,-d+.03,-d+.60,'steel',skip='Yz'); shelves(i,w-.3,(1.38,),-d+.12,.18,seed,H=.24)
    i.box(-w/2+.05,w/2-.05,1.02,1.05,-.60,-.50,'wood_oak',solid=False)
    for k in range(int(w/.62)): pr(B,i,('ph:stool_painted','ph:stool_wood','ph:stool_metal')[seed%3],-w/2+.38+k*.62,0,.38,k*.7)
    pr(B,i,'plates_stack',w/2-.35,1.02,-.40,0); pr(B,i,'blender_mixer',-w/2+.30,1.02,-.44,0); pr(B,i,'fruit_bowl',.15,1.02,-.40,.4)
def st_cake(B,i,w,d,seed,sign='s_yolita'):
    frame(i,w,d,sign=sign,sides=2.1,back='wood_paint#F6E1E6'); shelves(i,w-.2,(1.20,1.55),-d+.16,.24,seed); pr(B,i,'bakery_case',-w/2+.76,0,-.45,0); pr(B,i,'counter_glass',w/2-.66,0,-.42,0)
    with i.nosolid():
        for k in range(3):
            with i.at(w/2-1.05+k*.36,.99,-.42):
                with wax(i,('F2C7CF','F6F2EA','7A4326')[(k+seed)%3]): i.lathe([(.13,0),(.13,.09),(.12,.10),(0,.105)],12,'wax')
                with wax(i,'C22F3A'): [ellipsoid(i,.085*math.cos(a),.115,.085*math.sin(a),.016,.016,.016,'wax',n=5,k=3) for a in np.linspace(0,2*PI,7)[:-1]]
def st_house(B,i,w,d,seed,sign='s_perol'):
    """housewares: hanging pans, buckets, baskets, brooms"""
    frame(i,w,d,sign=sign,sides=1.6); rs=np.random.RandomState(seed); i.box(-w/2+.05,w/2-.05,.55,.58,-.95,-.10,'wood_old')
    for z in(-.85,-.2): [i.box(x-.02,x+.02,0,.55,z-.02,z+.02,'wood_old',skip='yY') for x in(-w/2+.12,w/2-.12)]
    with i.nosolid():
        for k in range(6): bucket(i,-w/2+.30+k*(w-.6)/5,-.35-.28*(k%2),.15,.26,PKC[(k*3+seed)%len(PKC)],.58)
        for k in range(7):
            x=-w/2+.25+k*(w-.5)/6
            with i.at(x,1.98,-.18,pitch=PI/2): i.lathe([(.0,.0),(.10,.0),(.115,.05)],10,('steel','copper_green','brass')[k%3]) if False else i.lathe([(.115,.06),(.10,.0),(.0,.0)],10,('steel','bronze','steel_dark')[k%3])
            i.tube([(x,1.99,-.18),(x,2.30,-.18)],.006,'steel',n=3,cap=False)
        for k in range(5): i.tube([(w/2-.10-.06*k,.02,.02),(w/2-.16-.07*k,1.55,-.12)],.012,'wood_old',n=5);
        for k in range(5):
            with fab(i,('C98A2C','D9B25A')[k%2]): i.box(w/2-.16-.06*k,w/2-.04-.06*k,.02,.22,-.0,.05,'fabric')
    shelves(i,w-.1,(1.12,1.45),-d+.16,.24,seed); [pr(B,i,'ph:basket_flat' if k%2 else 'ph:basket_handle',-w/2+.45+k*.6,.0,-.5,k*.4) for k in range(4)]
def st_cloth(B,i,w,d,seed,sign='s_puestito'):
    from stalls import cloth_stack,poncho
    frame(i,w,d,sign=sign,sides=2.1); counter(i,w-.1,-.75,-.12,.80,'wood_brown','wood_brown');
    for k in range(6): cloth_stack(i,-w/2+.30+k*(w-.6)/5,.80,-.42,.34,.36,2+(k*5+seed)%5,seed*9+k)
    with i.lod(L0|L1): [poncho(i,-w/2+.42+k*(w-.84)/3,2.2,-d+.10,.55,1.1,seed*5+k) for k in range(4)]
