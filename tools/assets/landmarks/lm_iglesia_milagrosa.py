"""Parish church beside the park, on the official survey outline; front measured from three photographs solved as cameras (+-0.15 m), flank from a fourth.
Grey rendered neo-baroque front with twin octagonal belfries; full basilica interior (interior proportions follow the shell, furnishing is a free reconstruction)."""
from lm import *; from parts import *
G,O='w:plaster_medium~A19D92','w:plaster_fine~9F9A8E'; WS,WS2='plaster~A1A09B','plaster~AEAAA1'; YW='w:plaster_fine~DEC68A'; ST='stone_ashlar#F2E8D2'; PL='plaster#EDE0C4'; AU='gold_leaf'; MB='marble_white'
F0=.45; VL=3.15; NB=5; BAY=5.3; ZA=-6.3; ZE=ZA-NB*BAY; CX=6.35; VS=10.9; VR=5.0     # floor, bays, first column line, end of arcade, half nave, vault spring, vault rise
DW,DS=1.64,4.58; XO,XA,XN=12.0,11.45,7.2; ZT,ZP,ZC,ZR=-6.0,-37.3,-35.6,-36.05; ZS,ZQ,ZL=-31.1,-35.3,-5.6        # door half width/spring; aisle outer/inner face, clerestory; tower back, apse centre, side chapels, end of the aisles; chancel step, altar, choir loft
ZW,BW,ZH,YE,YR=-6.13,4.78,-34.8,16.22,18.60; NET='w:plaster_fine~453C36'; RB='w:plaster_fine~EBD9A6'     # west flank measured on a drone photograph: first bay line, bay, first apse corner, eave, ridge; dark window net; ribs
TX=8.52; BX=8.63       # axis of the belfries, axis of the windows below them
# heights of the centre composition: first drawn -> measured on two photographs of the same visit in January 2017 (one camera solve, 0.54 px; both agree within about 0.1 m)
YMID=((-9,-9),(.45,.45),(4.24,4.58),(5.88,6.22),(6.84,7.20),(7.18,7.48),(7.94,8.07),(9.47,9.95),(10.40,10.78),(12.79,13.38),(13.60,14.06),(13.98,14.40),(15.0,15.22),(15.46,15.57),(16.79,17.32),(17.85,18.25),(18.52,18.75),(30,30.23))
YSID=((-9,-9),(.93,.95),(1.92,1.98),(3.73,4.04),(3.98,4.25),(4.98,5.30),(5.94,6.25),(7.18,7.52),(7.66,8.05),(8.28,8.78),(9.34,9.80),(30,30.4))
def ym(x,y):
    a,b=np.interp(y,*np.array(YMID).T),np.interp(y,*np.array(YSID).T); w=np.clip((np.abs(x)-2.3)/.3,0,1)*np.clip((10.2-np.asarray(y))/.4,0,1); return a*(1-w)+b*w
def niche(m,x,y,w,h,z=0.,stat=None,pose='pray',depth=.55,seed=1,sh=None,mat=G,res=.62):
    """half-round niche (the wall must have the opening), statue"""
    r=w/2; f=lambda a,v:np.column_stack([x-r*np.cos(a),np.asarray(v,float),z-depth*np.sin(a)]); m.mapped(sbox(0,y,PI,y+h),f,mat,(PI/8,1.),flip=False,uvf=lambda a,v:np.column_stack([a*r,-v]))
    G_=np.zeros((5,9,3)); 
    for i,p in enumerate(np.linspace(0,PI/2,5)): a=np.linspace(0,PI,9); G_[i]=np.column_stack([x-r*np.cos(a)*math.cos(p),y+h+r*math.sin(p)+0*a,z-depth*np.sin(a)*math.cos(p)])
    m.loft(G_,mat); m.floor(Polygon([(x-r*math.cos(a),z-depth*math.sin(a)) for a in np.linspace(0,PI,9)]),y,mat)
    if stat: statue(m,x,y+.03+.045*stat,z-depth*.42,stat,WS2 if res<.5 else WS,pose=pose,seed=seed,res=res)

def face8(Rc,wc):
    """eight faces of a belfry tier: cardinal faces of width wc at distance Rc, diagonal faces close the corners: (yaw, distance, width)"""
    a=wc/2; return [(k*PI/4,Rc if k%2==0 else (a+Rc)/math.sqrt(2),wc if k%2==0 else math.sqrt(2)*(Rc-a)) for k in range(8)]
def ring8(Rc,wc,d=0.): a=wc/2; q=Polygon([(a,Rc),(Rc,a),(Rc,-a),(a,-Rc),(-a,-Rc),(-Rc,-a),(-Rc,a),(-a,Rc)]); return q.buffer(d,join_style=2) if d else q
def twin(m,aw,ys,sill,z=-.19):
    """twin arches with colonnette and roundel inside a belfry opening"""
    q=Polygon(arch_ring(-aw/2,aw/2,ys-.05,ys,aw/2,14)); s=aw/4; q=q.difference(unary_union([Polygon(arch_ring(-aw/2+.05,-.05,ys-1.,ys-.12,s-.05,10)),Polygon(arch_ring(.05,aw/2-.05,ys-1.,ys-.12,s-.05,10)),Point(0,ys+s*1.05).buffer(s*.44,quad_segs=3)])); m.prism(q,z-.07,z+.07,O,back=O,solid=False,smooth=30)
    column(m,0,z,sill,ys-.12-sill,.075,O,'tuscan',n=8,solid=False); [m.box(s_*(aw/2-.05)-.05,s_*(aw/2-.05)+.05,sill,ys-.12,z-.06,z+.06,O,solid=False) for s_ in(-1,1)]
def slim(m,x,z,y,h,r,mat):
    """light turned column for places seen from far: base rings, swelling shaft, leafy bell and square abacus"""
    with m.at(x,y,z): m.lathe([(r*1.45,0),(r*1.45,r*.5),(r*1.1,r*.8),(r*1.05,r*1.1),(r,h*.35),(r*.86,h-r*2.9),(r*1.02,h-r*2.8),(r*.9,h-r*2.6),(r*1.12,h-r*1.7),(r*1.05,h-r*1.5),(r*1.5,h-r*.5),(r*1.2,h-r*.45)],9,mat,solid=False); m.box(-r*1.45,r*1.45,h-r*.45,h,-r*1.45,r*1.45,mat,solid=False)
def belfry(m,cx,cz):
    """two octagonal tiers, dome and lantern; heights measured on two photographs of January 2017: sill 15.77, first cornice 19.68, second 23.68, lantern cornice 27.75, top 29.8"""
    y0=15.46
    with m.at(cx,0,cz):
        def tier(Rc,wc,y,yc,aw,sill,ys,cr,hood,medal):
            """y base, yc cornice top, opening half width aw/2 from sill to spring ys"""
            for k,(ya,R,w) in enumerate(face8(Rc,wc)):
                card=k%2==0
                with m.at(yaw=ya):
                    with m.at(0,0,R):
                        P=sbox(-w/2,y,w/2,yc-.05); r=min(.36,w*.24)
                        if card: m.prism(P.difference(Polygon(arch_ring(-aw/2,aw/2,sill,ys,aw/2,10))),-.36,0,G,back=G,smooth=25); architrave(m,-aw/2,aw/2,sill,ys,.13,.09,O,aw/2,n=10); twin(m,aw,ys,sill)
                        elif not medal: m.prism(P.difference(Polygon(arch_ring(-r,r,sill+.35,sill+1.75,r,10))),-.34,0,G,back=G,smooth=25); niche(m,0,sill+.35,2*r,1.40,0,1.66,'open' if k%4==1 else 'hold',.32,seed=k+3,res=.2); m.lathe([(.03,sill-.34),(.09,sill-.28),(.06,sill-.18),(.20,sill-.06),(.30,sill+.08),(.47,sill+.22),(.50,sill+.30),(.47,sill+.35),(0,sill+.35)],14,O,a0=-PI/2,a1=PI/2,solid=False)
                        else:
                            m.prism(P,-.34,0,G,back=G)
                            with m.nosolid(): # ringed scroll consoles
                                for j,(u,p) in enumerate(((.35,.62),(.82,.52),(1.24,.44),(1.62,.36),(1.96,.28))): m.tube([(-w*.27,sill-.55+u,p*.42),(w*.27,sill-.55+u,p*.42)],p*.40,O,n=8)
                                m.box(-w*.30,w*.30,sill+1.55,sill+1.75,0,.24,O,bevel=.02,skip='z'); m.box(-w*.33,w*.33,sill-.62,sill-.42,0,.56,O,bevel=.03,skip='z')
                    # corner column pairs with projecting entablature blocks
                    a_=wc/2
                if card:
                    for s in(-1,1):
                        x,z=s*wc/2,Rc; v=np.array([x,z])/math.hypot(x,z); aa=math.atan2(v[0],v[1]); rr=math.hypot(x,z)+.04
                        with m.at(yaw=ya+aa),m.nosolid():
                            hp=(sill-y)+.30; m.box(-.30,.30,y,y+hp,rr-.34,rr+.24,O,bevel=.02); (m.box(-.27,.27,y+hp,yc-.62,rr-.34,rr+.05,O,bevel=.02),m.box(-.12,.12,yc-1.40,yc-.62,rr+.04,rr+.16,O,bevel=.03),m.box(-.16,.16,yc-.80,yc-.62,rr+.04,rr+.22,O,bevel=.03),rosette(m,0,yc-1.46,rr+.05,.13,.09,O,6)) if medal else slim(m,0,rr+.04,y+hp,yc-.80-y-hp,cr,O); m.box(-.32,.32,yc-(.62 if medal else .80),yc-.34,rr-.34,rr+.25,O,bevel=.02); m.sweep(prof('cornice',.34,.24),[(-.32,rr-.3),(-.32,rr+.25),(.32,rr+.25),(.32,rr-.3)],O,y=yc-.36); m.floor(sbox(-.5,rr-.4,.5,rr+.46),yc-.03,O)
                    # curved hood over the bay
                    with m.at(yaw=ya),m.at(0,0,Rc),m.nosolid():
                        hw=wc/2-.12; q=[(u*hw,yc-.42+hood*math.cos(u*PI/2)) for u in np.linspace(-1,1,11)]; m.prism(Polygon(q+[(hw,yc-.62),(-hw,yc-.62)]),-.3,.07,O,smooth=40); L_=[q[:4],q[7:]] if medal else [q]; [(m.prism(LineString(g).buffer(.11,cap_style=2),-.34,.36,O,smooth=40,back=O),m.prism(LineString([(a,b-.17) for a,b in g]).buffer(.06,cap_style=2),0,.22,O,smooth=40)) for g in L_]; medal and urn(m,0,yc-.42+hood*.98,.02,.52,O,n=7,lite=True)
                        if medal: m.prism(Point(0,yc-.16).buffer(.46,quad_segs=8).difference(Point(0,yc-.16).buffer(.37,quad_segs=8)),.0,.16,O,bevel=.02,smooth=40); m.prism(Point(0,yc-.16).buffer(.37,quad_segs=8),.0,.09,O,smooth=40); m.prism([(-.13,yc-1.12),(.13,yc-1.12),(.21,yc-.66),(-.21,yc-.66)],0,.24,O,bevel=.03); [volute(m,s*.36,yc-1.06,.05,.13,.08,O,hand=s) for s in(-1,1)]
                        else: rosette(m,0,yc-.62,.08,.27,.08,O,6); [volute(m,s*.50,yc-.72,.06,.18,.08,O,hand=s) for s in(-1,1)]
            m.sweep(prof('cornice',.30,.20),[tuple(p) for p in ring_xz(ring8(Rc,wc))],O,closed=True,y=yc-.36); m.floor(ring8(Rc,wc,.12),yc-.05,O); m.floor(ring8(Rc,wc,-.05),sill-.02,O); m.floor(ring8(Rc,wc,-.3),yc-.3,G,down=True)
        with m.nosolid(): m.sweep([(0,0),(.05,.02),(.05,.10),(.14,.18),(.14,.27),(0,.29)],[tuple(p) for p in ring_xz(ring8(2.78,3.0))],O,closed=True,y=y0-.02)
        m.extrude(ring8(2.78,3.0),14.9,y0+.26,O); tier(2.62,2.90,y0+.1,19.68,1.95,15.77,17.62,.165,1.06,False)
        for s in range(4): # low scrolls between the tiers
            with m.at(yaw=s*PI/2+PI/4),m.nosolid(),m.lod(MID): m.box(-.30,.30,19.61,20.35,1.95,2.62,O,bevel=.04)
        m.extrude(ring8(2.22,2.4),19.56,20.42,O,bevel=.04); tier(1.98,2.16,20.30,23.68,1.56,20.42,21.93,.085,1.36,True)
        m.lathe([(1.92,23.58),(1.88,24.00),(1.80,24.62),(1.60,25.40),(1.28,25.98),(.92,26.36),(.70,26.52)],20,G,smooth=60,solid=False)
        with m.nosolid():
            m.lathe([(.80,26.46),(.84,26.60),(.70,26.66)],8,O,flat=True)
            for k in range(8):
                a=k*PI/4
                with m.at(yaw=a+PI/8): m.box(-.10,.10,26.6,27.72,.50,.66,O,bevel=.02); m.box(-.13,.13,27.52,27.74,.48,.74,O,bevel=.02)
                with m.at(yaw=a),m.at(0,0,.56): m.prism(sbox(-.24,26.62,.24,27.74).difference(Polygon(arch_ring(-.17,.17,26.72,27.36,.17,8))),-.10,0,G,back=G,smooth=25)
                if k%2==0:
                    with m.at(yaw=a),m.at(0,0,.60): q=[(u*.30,27.84+.40*math.cos(u*PI/2)) for u in np.linspace(-1,1,9)]; m.prism(LineString(q).buffer(.05,cap_style=2),-.1,.20,O,smooth=40)
                else: urn(m,.72*math.sin(a),28.00,.72*math.cos(a),.42,O,n=6,lite=True)
            m.lathe([(.70,27.70),(.84,27.80),(.84,27.92),(.66,28.00),(.56,28.38),(.34,28.76),(.12,28.94),(.10,29.16),(.17,29.24),(.15,29.38),(.05,29.52),(.03,29.80)],10,O)
            m.lathe([(.62,16.9),(.64,16.98),(.50,17.2),(.40,17.60),(.33,17.84),(.14,18.0),(0,18.02)],16,'bronze'); m.box(-2.4,2.4,18.02,18.24,-.10,.10,'wood_dark')
def cap(m,x0,x1):
    """head of a buttress strip: moulding, horizontal scroll, layered cornice"""
    c=(x0+x1)/2; w=x1-x0
    with m.nosolid():
        for y,h,e in((12.66,.12,.05),(12.78,.12,.10),(12.90,.12,.06)): m.box(x0-e,x1+e,y,y+h,-.05,.30+e,O,bevel=.02,skip='z')
        m.tube([(x0-.02,13.38,.30),(x1+.02,13.38,.30)],.33,O,n=12); m.box(x0+.02,x1-.02,13.0,14.4,-.05,.30,O,skip='z')
        with m.lod(MID):
            for y,p,r in((13.80,.40,.125),(14.04,.36,.115),(14.27,.33,.105)):
                for t0,t1,k in((-.47,-.18,.92),(-.18,.18,1.12),(.18,.47,.92)): m.tube([(c+t0*w,y,p),(c+t1*w,y,p)],r*k,O,n=9)
            for t in(-.17,.17): m.tube([(c+t*w,13.06,.46),(c+t*w,13.24,.62),(c+t*w,13.46,.62),(c+t*w,13.66,.47)],.035,O,n=5)
        for y,h,e in((14.40,.18,.10),(14.58,.22,.18),(14.80,.29,.28)): m.box(x0-e,x1+e,y,y+h,-.05,.30+e,O,bevel=.03)
def strip(m,x0,x1,z=0.):
    with m.at(0,0,z):
        m.box(x0-.14,x1+.14,-1.2,12.7,-.05,.17,G,skip='z',solid=False); ys=[2.42+1.719*k for k in range(7)]
        m.box(x0-.16,x1+.16,-1.2,1.15,-.05,.40,G,bevel=.03,skip='z'); m.box(x0-.05,x1+.05,1.15,2.35,-.05,.34,G,bevel=.05,skip='z')
        for a,b in zip(ys,ys[1:]): m.box(x0,x1,a+.03,b-.03,-.05,.28,G,bevel=.02,skip='z')
        cap(m,x0-.08,x1+.08)
def bwin(m,x):
    """belfry-room window: half-round shell balcony on a pendant, surround, shell hood"""
    architrave(m,x-.52,x+.52,12.27,13.76,.14,.10,O,.52)
    with m.nosolid():
        with m.at(x,11.25-11.42*.615,0,sc=(.78,.615,.78)): m.lathe([(.02,11.42),(.12,11.50),(.15,11.62),(.07,11.70),(.20,11.80),(.34,11.96),(.38,12.10),(.30,12.16),(.52,12.30),(.70,12.50),(.72,12.62),(.64,12.66),(.90,12.74),(1.02,12.84),(1.02,12.97),(.94,13.03),(.01,13.03)],16,O,a0=-PI/2,a1=PI/2)
        m.prism(Polygon(arch_ring(x-.62,x+.62,14.50,14.58,.60,14)),0,.10,O); f=[LineString([(x,14.52),(x+.58*math.cos(a),14.52+.60*math.sin(a))]).buffer(.045,quad_segs=2) for a in np.linspace(.15,PI-.15,8)]; m.prism(unary_union(f),.10,.20,O,smooth=30); m.prism(Polygon(arch_ring(x-.74,x+.74,14.50,14.58,.72,14)).difference(Polygon(arch_ring(x-.60,x+.60,14.4,14.58,.58,14))),0,.26,O,bevel=.02,smooth=30)
        for s in(-1,1): volute(m,x+s*.84,14.02,.0,.20,.12,O,hand=s); volute(m,x+s*.70,13.10,.0,.14,.10,O,hand=-s); [m.box(x+s*1.49-q,x+s*1.49+q,y0,y1,0,p,O,bevel=.02,skip='z') for q,y0,y1,p in((.42,14.66,14.90,.32),(.38,14.54,14.66,.28))]
        for s in(-1,1):
            with m.at(x+s*1.49,0,0): m.prism([(-.34,14.54),(.34,14.54),(.24,14.10),(.12,13.86),(-.12,13.86),(-.24,14.10)],0,.20,O,bevel=.05); m.lathe([(0,13.62),(.08,13.66),(.115,13.75),(.08,13.84),(.05,13.90)],8,O); rosette(m,0,14.30,.19,.15,.05,O,6)
def tower(m,s):
    x0,x1=5.53,11.72; a,b=sorted((s*x0,s*x1)); wn=[W_(s*8.61,.40,5.72,6.96,.20,nx=1,ny=1),W_(s*8.60,.96,1.92,3.62,.48,nx=1,ny=1),W_(s*BX,1.04,12.27,13.76,.52,void=True)]
    with m.at(0,0,-.28):
        facade(m,0,0,G,wn,t=.55,trim=O,outline=(a,-1.2,b,14.95),frame='iron',glass='glass_win',lit=0,arw=.12,ard=.06); m.panel((s*BX-.6,12.2,s*BX+.6,14.35),'plaster_hole',-.30); bwin(m,s*BX)
        with m.nosolid(): m.box(s*8.60-.73,s*8.60+.73,1.72,1.88,0,.18,O,bevel=.03,skip='z'); obelisk(m,s*8.60,4.22,.08,.55,.16,O); [volute(m,s*8.60+q*.50,1.56,.0,.14,.08,O,hand=q) for q in(-1,1)]
        for u0,u1 in((5.58,6.39),(10.93,11.74)): strip(m,*sorted((s*u0,s*u1)))
        m.box(a,b,-1.2,1.0,0,.10,G,bevel=.02,skip='z')
    m.extrude(sbox(a+.01,-5.98,b-.01,-.80),-1.2,14.95,G,top=O,grid=1.7)
    with m.face((11.72,0),(11.72,-6.)) if s>0 else m.face((-11.72,-6.),(-11.72,0)):
        for u0,u1 in((.24,1.22),(4.72,5.74)): strip(m,*((u0,u1) if s>0 else (6-u1,6-u0)))
        c=2.92 if s>0 else 3.08; bwin(m,c); m.panel(Polygon(arch_ring(c-.52,c+.52,12.27,13.76,.52,14)),'plaster_hole',.012); m.box(0,6.,-1.2,1.0,0,.10,G,bevel=.02,skip='z')
    with m.nosolid():
        q=[(p[0],p[1]) for p in ring_xz(sbox(a,-5.98,b,-.28))]; m.sweep([(0,0),(.05,.02),(.06,.10),(.13,.16),(.14,.26),(0,.28)],q,O,closed=True,y=14.72); m.floor(sbox(a-.1,-6.08,b+.1,-.18),14.985,O,grid=2.)
    m.wbox(a,b,14.4,14.98,-6,-.28); belfry(m,s*TX,-3.05)
PLANTS=(('shrub_b',13.5,-21.7,1.35),('shrub_b',13.4,-23.3,1.2),('hibiscus',13.1,-24.6,1.45),('geranium_bed',14.3,-25.6,1.),('shrub_a',13.6,-26.3,.8),('shrub_a',16.9,-29.5,.8),('shrub_b',17.9,-29.7,1.1))
def wing(m):
    """parish wing on the same plot: outline from the survey; street front and roof line measured on the drone photograph of 12 Dec 2016 (+-0.06 m), windows after the bend placed on the aerial photograph (+-0.3 m).
    Heights of the blocks behind it (8 m, 5 m) are estimates: no photograph shows them."""
    H=11.60; BR='wood_dark#8A4A38'; FR='wood_dark#6A3C30'; PL_='w:plaster_medium~82807A'; CR='w:roof_concrete_dusty~C9BBAA'; GR='w:gravel~D9D6D0'
    N,K,S_=(18.71,-30.54),(20.75,-45.2),(21.05,-57.69); T_=Polygon([N,K,S_,(12.6,-57.86),(12.6,-30.55)])
    up=lambda a,b:dict(W_((a+b)/2,b-a,8.75,10.33,nx=1,ny=2,surround=False,sill=False,fr=FR,fw=.05)); tall=lambda a,b,y:dict(W_((a+b)/2,b-a,y,7.46,nx=1,ny=1,surround=False,sill=False,fr=FR,fw=.05)); low=lambda a,b:dict(W_((a+b)/2,b-a,-.76,1.36,nx=1,ny=2,surround=False,sill=False,fr=FR,fw=.05))
    g1=[(10.20,11.10),(11.50,12.38),(13.05,13.93)]; g2=[(.15,1.02)]+[(c-.43,c+.43) for c in(5.2,6.5,7.9,9.05,10.15,11.25)]
    s1=[up(*q) for q in((1.45,2.32),(2.62,3.52),(4.78,5.64),(5.95,6.80))+tuple(g1)]+[tall(1.45,2.32,-.18),tall(2.60,3.50,-.18),tall(4.80,5.62,2.80),tall(5.98,6.82,2.80)]+[tall(a,b,2.95) for a,b in g1]+[low(*q) for q in((7.48,8.37),(8.80,9.70),(10.42,11.24),(11.55,12.44),(13.13,14.0))]+[W_(5.81,2.02,-.90,1.34,void=True,surround=False,sill=False)]
    s2=[up(*q) for q in g2]+[tall(a,b,2.95) for a,b in g2]+[low(*q) for q in((.10,.90),(1.25,2.10))]
    for a,b,o in((N,K,s1),(K,S_,s2)):
        l=math.dist(a,b)
        with m.face(a,b):
            facade(m,l,H,YW,o,y0=-1.6,t=.35,trim=YW,glass='glass_dark',lit=0,reveal=YW,grid=3.4)
            with m.nosolid():
                for q in o:
                    if q.get('void') or q['y1']!=7.46: continue
                    x0,x1=q['x0'],q['x1']; lo=q['y0']<0
                    for ya,yb in(((3.03,5.79),(-.10,.55)) if lo else ((4.74,5.76),)): m.box(x0,x1,ya,yb,-.24,-.17,BR,skip='z')
                    [m.box(x0,x1,y-.025,y+.025,-.24,-.16,FR,skip='z') for y in((1.4,2.2) if lo else (3.75,6.6))]
            # grey plinth to the sill line, cut by the openings below it
            cut=unary_union([sbox(q['x0'],q['y0'],q['x1'],3) for q in o if q['y0']<.8]); P=sbox(0,-1.6,l,.78 if a is N else .92).difference(cut); m.prism(P,0,.05,PL_,solid=False)
            if a is N:
                m.box(4.80,6.82,-.92,1.34,-.30,-.20,'wood_oak#8C4A33'); m.box(5.06,6.56,1.50,1.76,0,.42,'iron',solid=False)
                with m.nosolid(): m.box(5.80,5.82,-.9,1.34,-.2,-.18,'iron'); [m.box(4.88+.49*i+(.04 if i>1 else 0),5.27+.49*i+(.04 if i>1 else 0),y,y+.40,-.2,-.165,'wood_oak#8C4A33',bevel=.02) for i in range(4) for y in(-.78,-.28,.22,.76)]
    for a,b in(((12.6,-30.55),N),(S_,(12.6,-57.86)),((12.6,-57.86),(12.6,-38.16))):
        with m.face(a,b): facade(m,math.dist(a,b),H,YW,[W_(3.4,.16,9.86,10.92,nx=1,ny=1,surround=False,sill=False,fr=FR,fw=.02)] if b is N else [],y0=-1.6,t=.35,glass='glass_dark',lit=0,grid=3.)
    m.floor(T_.buffer(-.3,join_style=2),H-.35,CR,grid=3.); m.extrude(T_.buffer(-.05,join_style=2).difference(T_.buffer(-.32,join_style=2)),H-.5,H+.03,CR,grid=4.)
    # stair boxes on the roof (aerial photograph; height from the drone photograph)
    m.box(13.1,15.9,H-.4,14.15,-38.2,-35.5,CR,top=CR); m.box(15.88,15.95,H-.3,13.4,-37.6,-36.6,'iron',solid=False); m.box(13.0,16.4,H-.4,13.9,-54.4,-50.6,CR,top=CR)
    # lower blocks, heights estimated
    def block(P,h,top,wall=YW,par=.35):
        for a,b,l in edges(ring_xz(orient(P,-1))):
            if l<.05: continue
            with m.face(a,b): facade(m,l,h,wall,[],y0=-1.7,t=.3,grid=5.)
        m.floor(P.buffer(-.28,join_style=2),h-par,top,grid=3.); m.extrude(P.buffer(-.04,join_style=2).difference(P.buffer(-.3,join_style=2)),h-par-.1,h+.02,wall,grid=4.)
    block(Polygon([(9.3,-38.16),(12.58,-38.16),(12.58,-46.5),(9.3,-46.5)]),5.,'corrugated~A9ACAB')
    block(Polygon([(-2.69,-46.5),(12.58,-46.5),(12.58,-57.9),(7.6,-58.04),(7.65,-53.78),(3.06,-53.9),(3.01,-58.16),(-2.81,-58.32)]),5.,CR)
    SE=Polygon([(-2.73,-50.99),(-6.31,-51.0),(-6.31,-45.49),(-9.31,-45.49),(-9.31,-43.19),(-17.3,-43.18),(-17.32,-58.7),(-6.32,-58.41),(-6.32,-54.0),(-2.77,-53.94)])
    block(SE,8.,CR); block(Polygon([(-17.3,-43.17),(-9.31,-43.17),(-9.31,-36.07),(-13.33,-36.07),(-13.33,-30.55),(-17.3,-30.54)]),5.,GR,'w:plaster_fine~D3A07C',.9)
def grotto(m):
    """rock grotto with a white Virgin in the bed between the side steps and the wing (drone photograph 12 Dec 2016: in the corner against the wing, top about 3.7 m)"""
    n,k=19,11; th=np.linspace(0,PI/2,n); G_=np.zeros((k,n,3)); R_=np.random.RandomState(4); f=R_.uniform(.88,1.10,(k,n)); f[:,8:11]*=.86
    for j,p in enumerate(np.linspace(0,PI/2,k)):
        c=math.cos(p)**.75; G_[j]=np.column_stack([12.02+4.4*np.sin(th)*c*f[j],-1.+4.7*math.sin(p)*(.94+.06*f[j]),-30.5+3.7*np.cos(th)*c*f[j]])
    G_[-1]=G_[-1].mean(0); m.loft(G_,'rock_cliff~6B665A')
    with m.nosolid(): m.box(14.7,15.5,-.6,.42,-28.3,-27.5,'rock_cliff~6B665A',bevel=.12); statue(m,15.08,.42,-27.92,1.2,'plaster~EFECE4',yaw=PI/4,pose='pray',seed=5,res=.5)
def build():
    B=LM('iglesia_milagrosa'); m,i=B.m,B.i
    with m.solid('stone'),i.solid('stone'):
        # ------------------------------------------------------------------------------------------------ centre of the front, plane z=-0.5
        q=[(5.60,15.30),(4.05,15.30),(4.05,17.48),(2.70,17.48),(2.60,17.72),(2.40,17.94),(2.14,18.10),(1.92,18.16),(1.92,18.90),(1.15,18.90)]; ar=[(1.342*math.sin(t),18.208+1.342*math.cos(t)) for t in np.linspace(.99,-.99,15)]; gb=q+ar+[(-a,b) for a,b in q[::-1]]
        yo=lambda c,w,a,b,r:opening(c-w,c+w,float(ym(c,a)),float(ym(c,b+w))-w,r,'v')
        cen=Polygon([(-5.60,-1.2),(5.60,-1.2)]+gb).buffer(0); ops=[opening(-DW,DW,F0,DS,DW,'v',n=22),yo(0,.43,7.94,9.04,.43),yo(0,.40,15.46,16.39,.40)]+[yo(x,.37,10.44,12.42+(.10 if x==0 else 0),.37) for x in(-.98,0,.98)]+[yo(s*3.80,.40,1.92,3.33,.40) for s in(-1,1)]+[yo(s*3.80,.32,5.94,6.86,.32) for s in(-1,1)]
        with m.at(0,0,-.50): wall(m,0,0,.65,G,ops,outline=cen); m.panel(cen.intersection(sbox(-9,13.8,9,30)),G,-.65,back=True); k0,k1=len(m.parts),len(m.walk); portal(m)
        for a in m.parts[k0:]: a['p'][:,1]=ym(a['p'][:,0],a['p'][:,1])
        for k in range(k1,len(m.walk)): w_=m.walk[k]; w_[1][:,1]=ym(w_[1][:,0],w_[1][:,1])
        with m.at(0,0,-.50): gable(m)
        m.box(-5.60,-5.50,-1.2,15.30,-.62,-.26,G,skip='yY'); m.box(5.50,5.60,-1.2,15.30,-.62,-.26,G,skip='yY')
        for s in(-1,1): tower(m,s)
        # ------------------------------------------------------------------------------------------------ flanks (survey: z -6 ... -30.55 at 12.0 m). West side measured on the drone photograph of 12 Dec 2016 (camera solved on the church, +-0.1 m): bays 4.78 m,
        # windows 3.95-8.05, parapet 11.1, eave 16.2, ridge 18.6. The east side follows the west one.
        zw=[ZW-BW*(k+.5) for k in range(5)]; zr=[ZW-BW*k for k in range(1,7)]; Ls=30.55-6.0; HP=11.1
        for s in(-1,1):
            X=s*XO; p0,p1=((X,-6.),(X,-30.55)) if s>0 else ((X,-30.55),(X,-6.)); mir=lambda u:u if s>0 else Ls-u; ops=[W_(mir(-z-6.),2.04,3.95,7.03,1.02,void=True) for z in zw]; cd=mir(-zw[2]-6.)
            with m.face(p0,p1):
                facade(m,Ls,HP,G,ops+[W_(cd,2.08,F0,3.26,void=True,surround=False)],y0=-1.3,t=.55,trim=O,arw=.13,ard=.05,reveal=G,sill=False); m.box(0,Ls,-1.3,.25,0,.09,G,bevel=.02,skip='z')
                for z in zr[:4]+[-30.18]: # buttress strips in blocks, layered head with a roll, thin strip on the parapet
                    u=mir(-z-6.); w=.46 if z>-30 else .36; ys=[.55+1.43*k for k in range(6)]; m.box(u-w-.08,u+w+.08,-1.3,.55,0,.40,G,bevel=.03,skip='z')
                    for a,b in zip(ys,ys[1:]): m.box(u-w,u+w,a+.02,b-.02,0,.28,G,bevel=.02,skip='z')
                    m.box(u-w,u+w,7.66,9.22,0,.24,O,skip='z')
                    with m.nosolid(): m.box(u-w-.06,u+w+.06,7.62,7.78,0,.36,O,bevel=.02,skip='z'); m.tube([(u-w+.04,8.32,.30),(u+w-.04,8.32,.30)],.20,O,n=9); m.box(u-w-.05,u+w+.05,8.62,8.80,0,.42,O,bevel=.02,skip='z'); m.box(u-w+.12,u+w-.12,HP-1.62,HP,0,.09,G,skip='z')
                for k,o in enumerate(ops):
                    c=(o['x0']+o['x1'])/2; m.panel(Polygon(arch_ring(c-1.03,c+1.03,3.94,7.03,1.03,16)),NET,-.20)
                    with m.nosolid():
                        with m.lod(MID): [m.box(c+q-.02,c+q+.02,3.95,7.95 if q==0 else 7.7,-.2,-.17,'iron',solid=False) for q in(-.5,0,.5)]
                        m.box(c-1.16,c+1.16,3.80,3.95,0,.12,O,bevel=.02,skip='z'); m.prism([(c-.16,7.98),(c+.16,7.98),(c+.22,8.42),(c-.22,8.42)],0,.17,O,bevel=.03); [volute(m,c+q*.42,8.26,.02,.15,.09,O,hand=q) for q in(-1,1)]
                for k in range(10): u=mir(-(ZW-BW*(k+.5)/2)-6.); .3<u<Ls-.3 and m.tube([(u,9.95,-.05),(u,9.90,.26)],.05,G,n=6)
                # side door: two oak leaves, pilasters with brackets and urns, low entablature
                m.box(cd-1.04,cd+1.04,F0,3.26,-.32,-.24,'wood_oak#A8623F'); [m.box(cd+q*.52-.42,cd+q*.52+.42,a,b,-.24,-.20,'wood_oak#A8623F',bevel=.02,solid=False) for q in(-1,1) for a,b in((F0+.10,F0+.92),(F0+1.02,F0+1.84),(F0+1.94,F0+2.70))]
                with m.nosolid():
                    m.box(cd-1.55,cd+1.55,3.36,3.58,0,.20,O,bevel=.02,skip='z'); m.box(cd-1.35,cd+1.35,3.58,3.76,0,.12,O,skip='z')
                    for q in(-1,1): x=cd+q*1.50; m.box(x-.24,x+.24,-.2,1.05,0,.34,O,bevel=.03,skip='z'); slim(m,x,.17,1.05,2.35,.13,O); m.box(x-.30,x+.30,3.40,3.74,0,.44,O,bevel=.03,skip='z'); m.box(x-.36,x+.36,3.74,3.88,0,.50,O,bevel=.02,skip='z'); urn(m,x,3.88,.24,1.35,O,n=8,lite=True)
            m.sweep(prof('cornice',.30,.26),[p0,p1],O,y=9.22,maxseg=8); m.box(*sorted((X-s*.45,X+s*.05)),HP,HP+.10,-30.55,-6.,O,solid=False)
            # landing with four steps, red risers (west side as photographed; the east side only has a stone at the door)
            zc=zw[2]
            if s>0:
                CT='w:concrete_smooth~8E8780'; m.box(XO,14.9,-1.3,F0,-20.75,-15.3,CT,top=CT,skip='yx',solid=False)
                for k in range(1,5): m.box(14.9,14.9+.32*k,-1.3 if k==4 else F0-.19*(k+1),F0-.19*k,-20.75,-15.3,'plaster~9A5E48',top='plaster~A9725C',skip='yx',solid=False)
                RP=[(12.3,-.36,-12.1),(13.95,-.36,-12.1),(13.95,F0,-15.3),(12.3,F0,-15.3)]; m.quad(*RP,'plaster~B98F66',solid=False); [m.add(np.array([(x,-.9,-12.1),(x,-.9,-15.3),(x,F0,-15.3),(x,-.36,-12.1)],float),np.tile([q,0.,0.],(4,1)),np.array([(0,0),(3.2,0),(3.2,1.3),(0,.5)],float),np.array([(0,1,2),(0,2,3)] if q>0 else [(0,2,1),(0,3,2)]),'plaster~9A5E48') for x,q in((13.95,1.),(12.3,-1.))]
                m.wtri([(XO,F0,-20.75),(14.9,F0,-20.75),(14.9,F0,-15.3),(XO,F0,-15.3),(16.18,-.40,-20.75),(16.18,-.40,-15.3)]+RP,[(0,2,1),(0,3,2),(1,2,5),(1,5,4),(6,7,8),(6,8,9)],'stone')
            else: m.box(-13.0,-XO,-1.3,F0,zc-1.3,zc+1.3,'granite',bevel=.02)
            # aisle roof slab, clerestory (yellow): paired windows, a wide twin window behind the last rib, pier strips with urns, yellow ribs over the aisle
            m.floor(sbox(*sorted((s*XN,X-s*.42))[:1],-30.55,sorted((s*XN,X-s*.42))[1],-6.),10.25,'w:roof_concrete_dusty~A79F8C',grid=2.5)
            Lc=-ZH-6.; p0,p1=((s*XN,-6.),(s*XN,ZH)) if s>0 else ((s*XN,ZH),(s*XN,-6.)); mr=lambda u:u if s>0 else Lc-u; ops=[W_(mr(-z-6.)+t*.51,.88,11.45,13.02,.44,void=True) for z in zw for t in(-1,1)]; tw=mr(-(ZW-BW*5.5)-6.)
            with m.face(p0,p1):
                ops+=[W_(tw+t*.48,.90,11.42,13.35,.45,void=True) for t in(-1,1)]
                facade(m,Lc,YE,YW,ops,y0=9.0,t=.5,trim='plaster~EFECE4',arw=.09,ard=.05,sill=False)
                for o in ops:
                    c=(o['x0']+o['x1'])/2; yb,yt=o['y0'],o['y1']; r=(o['x1']-o['x0'])/2; m.panel(Polygon(arch_ring(c-r,c+r,yb,yt,r,12)),'glass_dark',-.20)
                    with m.nosolid(),m.lod(MID): m.box(c-.02,c+.02,yb,yt+r,-.2,-.16,'iron'); [m.box(c-r,c+r,y-.015,y+.015,-.2,-.16,'iron') for y in(yb+.5,yb+1.05,yt)]
                with m.nosolid(): m.prism(Polygon(arch_ring(tw-1.08,tw+1.08,13.2,13.5,1.0,18)).difference(unary_union([Polygon(arch_ring(tw+t*.48-.45,tw+t*.48+.45,12,13.35,.45,12)) for t in(-1,1)]+[Polygon(arch_ring(tw-.92,tw+.92,13.9,13.95,.38,12))])),0,.06,'plaster~EFECE4')
                for j,z in enumerate(zr):
                    u=mr(-z-6.)
                    if not .3<u<Lc-.05: continue
                    m.box(u-.33,u+.33,9.6,13.2,0,.16,YW,skip='z',solid=False); W8='plaster~EFECE4' if j<4 else 'plaster~CDBE9C'
                    with m.nosolid(): m.box(u-.52,u+.52,13.18,13.32,0,.50,W8,bevel=.02,skip='z'); m.box(u-.42,u+.42,13.32,13.48,0,.42,W8,bevel=.02,skip='z')
                    with m.nosolid(),m.at(u,0,.16): m.lathe([(.34,13.48),(.36,13.62),(.27,13.80),(.30,14.02),(.19,14.34),(.10,14.45),(.13,14.58),(.02,14.76)],8,W8)
                    if j<4:
                        with m.at(M=np.array([[0,0,1.,u],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])): t=np.linspace(0,1,13); m.prism([(0,10.2),(.55,10.2),(.55,11.6),(.75,12.0),(1.1,11.95),(1.75,11.3),(2.5,10.75),(3.3,10.45),(3.6,10.2),(4.42,10.2),(4.42,11.12)]+[(4.35*(1-x),11.12+2.06*(.5-.5*math.cos(PI*min(1,x*1.02)))**.95) for x in t],-.31,.31,RB,back=RB,smooth=30)
            m.box(*sorted((s*(XN-.1),s*(XN+.36))),YE-.16,YE-.03,ZH,-6.,YW,solid=False)
        # nave roof: low pitch, brown-grey corrugated sheets, faceted over the apse; separate lower roof behind the gable
        RF='corrugated~847469'; e=XN+.45; yr=YR; ye=YE
        for s in(-1,1): m.quad(*(((e,ye,-5.2),(e,ye,ZH),(0,yr,ZP),(0,yr,-5.2)) if s>0 else ((-e,ye,ZH),(-e,ye,-5.2),(0,yr,-5.2),(0,yr,ZP))),RF,nu=14,nv=3)
        m.box(-.16,.16,yr-.06,yr+.06,ZP,-5.2,'corrugated~8E7468',solid=False); ap=[(e,ZH),(6.95,-39.55),(2.9,-44.45),(-2.9,-44.45),(-6.95,-39.55),(-e,ZH)]; wa=[(XN,ZH),(6.6,-39.4),(2.65,-44.1),(-2.65,-44.1),(-6.6,-39.4),(-XN,ZH)]
        for a,b in zip(ap,ap[1:]): m.add(np.array([(a[0],ye,a[1]),(b[0],ye,b[1]),(0,yr,ZP)],float),np.tile(np.cross(np.subtract((b[0],ye,b[1]),(a[0],ye,a[1])),np.subtract((0,yr,ZP),(a[0],ye,a[1])))/np.linalg.norm(np.cross(np.subtract((b[0],ye,b[1]),(a[0],ye,a[1])),np.subtract((0,yr,ZP),(a[0],ye,a[1])))),(3,1)),np.array([(0,0),(math.dist(a,b),0),(math.dist(a,b)/2,-7.5)],float),np.array([(0,1,2)]),RF,solid=True); m.tube([(a[0],ye+.04,a[1]),(0,yr+.04,ZP)],.10,'corrugated~8E7468',n=6)
        m.floor(Polygon(ap).difference(Polygon(wa+[(-XN,ZH+1),(XN,ZH+1)])).buffer(0),ye-.10,'plaster~B8AE98',down=True); [m.quad((a[0],ye-.12,a[1]),(b[0],ye-.12,b[1]),(b[0],ye+.02,b[1]),(a[0],ye+.02,a[1]),RF) for a,b in zip(ap,ap[1:])]
        for a,b in zip(wa,wa[1:]):
            with m.face(a,b): facade(m,math.dist(a,b),YE,YW,[],y0=7.5,t=.4)
        with m.at(0,0,-5.33): m.prism(Polygon([(-e,14.4),(e,14.4),(e,ye),(0,yr),(-e,ye)]),-.25,0,YW,back=YW)
        m.floor(sbox(-5.6,-5.7,5.6,-1.1),lambda x,z:14.45+.35*(1-np.abs(np.asarray(x))/5.6),RF,grid=2.)
        # sacristy blocks and low ring around the apse
        E_=Polygon([(-13.31,-30.55),(-XN,-30.55),(-XN,-36.05),(-13.31,-36.05)]); W2=Polygon([(XN,-30.55),(12.6,-30.55),(12.6,-38.16),(XN,-38.16)]); RG=Point(-.1,-37.29).buffer(8.45,quad_segs=14).intersection(sbox(-9,-47,9,-36.05))
        for P,h,n_ in((E_,HP,3),(W2,HP,3),(RG,8.4,0)):
            P=orient(P,-1); zb=P.bounds[1]
            for a,b,l in edges(ring_xz(P)):
                if max(abs(a[0]),abs(b[0]))<XN+.05 and n_: continue
                if P is not RG and n_ and P.bounds[2]>0 and min(a[0],b[0])>12.5: continue        # against the parish wing
                if abs(a[1]-b[1])<.02 and (abs(a[1]+36.05)<.02 and not n_): continue          # inside the building
                if abs(a[1]-b[1])<.02 and abs(a[1]+30.55)<.02:                                  # only the part that stands out beyond the aisle
                    u=[q if abs(q[0])>12.05 else (math.copysign(12.0,q[0]),q[1]) for q in(a,b)]; a,b=u; l=math.dist(a,b)
                k_=max(1,int(l/2.4)) if n_ and l>4.5 and P.bounds[0]<0 else 0
                with m.face(a,b): facade(m,l,h,G,[W_(l*(k+.5)/k_,1.05,y,y+1.55,ny=2,arw=.12,ard=.05) for k in range(k_) for y in(1.6,5.6)],y0=-1.4,t=.35,trim=O,lit=.2,seed=int(l*3))
            IN_=unary_union([Polygon(wa+[(-XN,-20),(XN,-20)]).buffer(.02),sbox(-XN,ZH-.5,XN,0)]); m.floor(P.buffer(-.3).difference(IN_),h-(.85 if n_ else .12),'w:roof_concrete_dusty~A79F8C',grid=2.5); m.extrude(P.difference(P.buffer(-.32)).difference(IN_),h-(.9 if n_ else .3),h+(0 if n_ else .25),G if n_ else O,grid=3.)
        wing(m)
        grotto(m)
        # platform and marble steps between the towers
        for k in range(3): m.box(-5.5-.3*k,5.5+.3*k,-1.2,F0-.15*k,-.6,1.72+.31*k,'w:concrete_smooth~8F8C88',top='w:concrete_smooth~8F8C88',bevel=.015,solid=False)
        m.wtri([(-6.4,-.02,2.65),(6.4,-.02,2.65),(5.5,F0,1.72),(-5.5,F0,1.72),(5.5,F0,-1.2),(-5.5,F0,-1.2),(6.4,-.02,-.3),(-6.4,-.02,-.3)],[(0,1,2),(0,2,3),(3,2,4),(3,4,5),(1,6,4),(1,4,2),(7,0,3),(7,3,5)],'stone')
        interior(B,i); organ2(B,i); porch(i)
    # main door: two studded leaves standing open inwards
    WD='wood_oak#D99A78'
    for s,hg in((-1,'left'),(1,'right')):
        ar=Polygon(arch_ring(-DW,DW,.004,DS-F0,DW,20)).intersection(sbox(-DW if s<0 else .001,0,-.001 if s<0 else DW,9)); lf=leaf(f'door_iglesia_{hg[0]}',DW-.002,DS-F0+DW-.05,WD,t=.10,hinge=hg,rows=(1,1.,1.,1.,1.2),cols=2,fr=.11,arch=[(q[0]-DW*s,q[1]) for q in ar.exterior.coords[:-1]])
        with lf.lod(L0),lf.nosolid():
            for y in np.arange(.35,4.0,.62): [lf.box(-s*(q-.03),-s*(q+.03),y-.03,y+.03,.05,.075,'iron',bevel=.01) for q in(.16,.82,1.48)] if s<0 else [lf.box(-(q+.03),-(q-.03),y-.03,y+.03,.05,.075,'iron',bevel=.01) for q in(.16,.82,1.48)]
        (lf.box(DW-.04,DW+.04,.02,DS-F0+1.4,.05,.085,WD,bevel=.01) if s<0 else None); B.door('main_'+hg,s*DW,F0,-.90,0,DW-.002,DS-F0+DW-.05,lf,hinge=hg,open=1.75*(1 if hg=='left' else -1),angle=1.45*(1 if hg=='left' else -1))
    props(B); g=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0])
    for s in(-1,1):
        for x in(6.1,11.2): B.light(s*x,.5,1.6,1500,(1,.80,.50),17,'spot',dir=[0,1,-.13],cone=45)
        B.light(s*2.9,.6,2.2,1400,(1,.82,.55),14,'spot',dir=[-s*.1,1,-.22],cone=60)
        for a in range(4): B.light(s*TX+3.3*math.sin(a*PI/2+.78),15.8,-3.05+3.3*math.cos(a*PI/2+.78),900,(.74,.88,1.),9,'spot',dir=[-.18*math.sin(a*PI/2+.78),1,-.18*math.cos(a*PI/2+.78)],cone=60)
        B.light(s*TX,16.6,-3.05,700,(1,.76,.40),5); B.light(s*TX,21.6,-3.05,350,(1,.76,.40),4)
    B.np('atrio',0,g(0,7),7,'path',links=['puerta']); B.np('puerta',0,F0,.6,'entrance',yaw=PI,links=['atrio','nave0']); B.np('nave6',0,F0,ZS+1.0,'path',links=['nave5','altar','organ']); B.np('altar',1.9,F0+.45,ZQ+2.3,'spot',yaw=PI,links=['nave6']); B.np('organ',-4.55,F0,ZS+2.05,'spot',yaw=-PI/2,links=['nave6'])
    B.cam('front',(3.5,1.7,27),(0,11.5,0),70); B.cam('portal',(1.2,1.7,10.),(0,6.0,0),82); B.cam('threeq',(-27.4,2.,19),(-4.5,11.5,-3),62); B.cam('aerial',(30,34,24),(0,8,-17),56); B.cam('tower',(18,20,14),(8.8,20,-3),46); B.cam('rear',(-30,22,-62),(0,7,-28),56)
    B.cam('nave',(0,2.1,-3.6),(0,5.6,-30),74,int=1,ev=1.0); B.cam('altar',(1.6,2.0,-26.0),(0,6.4,-41),72,int=1,ev=.8); B.cam('aisle',(-10.0,1.9,-7.5),(-8.2,4.6,-30),76,int=1,ev=1.2); B.cam('choir',(2.5,9.0,-4.0),(0,7.0,-34),78,int=1,ev=.8); B.cam('back',(2.2,3.,-31),(-1.4,7.4,-5),80,int=1,ev=1.); B.cam('organ',(.6,2.0,-26.6),(-4.8,1.4,-30.4),66,int=1,ev=1.)
    for sp,x,z,sc in PLANTS: B.plant(sp,x,z,None,scale=sc)       # bushes by the side door, the grotto and the corner of the wing (drone photograph 12 Dec 2016)
    B.notes='Outline from the official survey; front and west side measured from photographs (+-0.15 m; top of the lanterns 29.8 m); parish wing: street front measured, blocks behind it estimated. Interior: free reconstruction with the bay rhythm of the roof ribs (5.3 m); choir loft and sacristies not enterable.'
    return B
def porch(i):
    """timber screen with glazed doors behind the main door, open to the choir loft above. Measured on the photograph of 3 Jan 2017 (screen at the tips of the open door leaves, z -2.75): top 3.61, transom 2.43-2.62, middle doors
    2.32 wide between 0.21 posts, side passages 2.56 high. Not in the picture, estimated: their outer jambs and the cheeks back to the wall. The middle doors were shut that day; here they stand open so that people can walk in."""
    W='wood_oak#7A4630'; GL='glass_dark'; Z0,Z1=-2.80,-2.70; X0,X1,X2,X3=1.16,1.37,2.28,2.46; T=3.61; q=lambda a,b,y0,y1,z0=Z0,z1=Z1,m=W,**k: i.box(min(a,b),max(a,b),y0,y1,z0,z1,m,**k)
    for s in(-1,1):
        q(s*X0,s*X1,F0,T); q(s*X2,s*X3,F0,T); q(s*X1,s*X2,2.56,2.68); q(s*X1,s*X2,T-.12,T)
        with i.nosolid(): q(s*X1,s*X2,2.68,T-.12,-2.765,-2.735,GL); [q(s*(x-.015),s*(x+.015),2.68,T-.12,-2.78,-2.72) for x in(1.67,1.98)]
        q(s*(X3-.09),s*X3,F0,1.30,Z1,-1.22); q(s*(X3-.09),s*X3,T-.12,T,Z1,-1.22); q(s*(X3-.09),s*X3,F0,T,-1.32,-1.22)          # cheek: panel, rail, post at the wall
        with i.nosolid(): q(s*(X3-.06),s*(X3-.03),1.30,T-.12,Z1,-1.32,GL)
        # middle leaf, turned inwards by a right angle
        a,b=X0-.055,X0-.005; zz=lambda u:-2.80-u
        q(s*a,s*b,F0+.01,1.07,zz(1.15),zz(0)); q(s*a,s*b,2.29,2.42,zz(1.15),zz(0)); q(s*a,s*b,1.07,2.29,zz(.12),zz(0)); q(s*a,s*b,1.07,2.29,zz(1.15),zz(1.03))
        with i.nosolid(): q(s*(a+.02),s*(b-.02),1.07,2.29,zz(1.03),zz(.12),GL); [q(s*(a+.01),s*(b-.01),1.07,2.29,zz(u+.012),zz(u-.012)) for u in(.40,.70)]; [q(s*(a-.012),s*a,.60,.95,zz(v+.42),zz(v)) for v in(.12,.61)]
    q(-X0,X0,2.43,2.62); q(-X0,X0,3.42,T); q(-.07,.07,2.62,3.42)
    with i.nosolid():
        q(-X0,X0,2.62,3.42,-2.765,-2.735,GL); [q(x-.012,x+.012,2.62,3.42,-2.78,-2.72) for x in(-.86,-.60,-.34,.34,.60,.86)]
        t=np.linspace(0,PI,17); [i.tube([(R*math.cos(a),2.62+R*math.sin(a),-2.722) for a in t],.012,W,n=4) for R in(.47,)]
        i.tube([(-2.4,3.80,-2.74),(2.4,3.80,-2.74)],.015,'iron',n=5)
def organ2(B,i):
    """small console organ with stool beside the chancel steps, seen from the nave"""
    W='wood_oak#C58A62'
    with i.at(-5.55,F0,ZS+2.05,yaw=PI/2):
        i.box(-.78,.78,0,.72,-.30,.30,W,bevel=.02); i.box(-.78,.78,.72,1.22,-.30,.02,W,bevel=.02); i.box(-.82,.82,1.22,1.27,-.34,.08,W,bevel=.015); [i.box(s*.75-.03,s*.75+.03,.0,.80,.28,.52,W,bevel=.01) for s in(-1,1)]
        with i.nosolid():
            i.box(-.72,.72,.70,.74,.24,.54,W,bevel=.01); i.box(-.66,.66,.74,.765,.32,.50,'plaster#F2EEE2'); i.box(-.66,.66,.86,.885,.14,.30,'plaster#F2EEE2'); i.box(-.70,.70,.80,.86,.04,.32,W,bevel=.01)
            with i.lod(L0):
                for k in range(37):
                    if k%7 not in(2,6): [i.box(-.64+k*.0355,-.625+k*.0355,y,y+.012,z0,z0+.10,'granite_dark') for y,z0 in((.765,.32),(.885,.14))]
                for k in range(8): [i.cyl(s*(.38+.07*(k%4)),.06+.0*k,.018,1.02+.09*(k//4),1.05+.09*(k//4),'plaster#F2EEE2',n=8) for s in(-1,1)]
                for k in range(13): i.box(-.60+k*.1,-.55+k*.1,.04,.09,.32,.86,'wood_dark')
            with i.at(0,1.27,-.06,pitch=-.25): i.box(-.34,.34,0,.30,-.01,.01,W); i.box(-.21,.21,.02,.28,.012,.018,'paper')
        i.box(-.36,.36,.50,.56,.78,1.10,W,bevel=.015); [i.box(s*.32-.025,s*.32+.025,0,.50,.82,1.06,W) for s in(-1,1)]
    B.light(-5.0,F0+2.4,ZS+2.0,260,(1,.80,.52),4,when='always',note='organ lamp')
def dark(m,*a,**k):
    """stained glass from outside: nearly black by day, the pattern only just shows"""
    with m.tint((.085,.08,.09)): art(m,*a,**k)
def gable(m):
    """stepped cornice with quarter arches and the arched crown, read off two photographs (January 2017, +-0.1 m); z = 0 is the centre plane"""
    with m.nosolid():
        ln=lambda q,w,d,z0=-.78:m.prism(LineString(q).buffer(w,cap_style=2,join_style=1),z0,d,O,back=O,bevel=.02,smooth=40); B4=lambda s,a,b,y0,y1,d,z0=-.72,e=.02:m.box(min(s*a,s*b),max(s*a,s*b),y0,y1,z0,d,O,bevel=e)
        arc=lambda R,n=17,c=18.208,h=.99:[(R*math.sin(t),c+R*math.cos(t)) for t in np.linspace(-h,h,n)]
        ln(arc(1.27),.09,.36); ln(arc(1.10),.07,.26,-.1); ln(arc(.97),.05,.18,-.1)
        for s in(-1,1):
            for y0,y1,x,d in((18.28,18.42,1.92,.14),(18.42,18.60,1.97,.22),(18.60,18.76,2.02,.29),(18.76,18.93,2.07,.36)): B4(s,1.00 if y1>18.7 else 1.12,x,y0,y1,d)
            B4(s,1.50,1.78,17.30,18.28,.12,-.05); B4(s,1.44,1.84,17.16,17.30,.18,-.05); m.prism(Point(s*1.64,17.02).buffer(.13,quad_segs=4),0,.16,O,bevel=.05,smooth=60)
            for y0,y1,x,d in((17.09,17.20,4.05,.12),(17.20,17.32,4.12,.21),(17.32,17.40,4.18,.28),(17.40,17.50,4.25,.35)): B4(s,2.60,x,y0,y1,d)
            q=[(2.72,17.46),(2.62,17.70),(2.42,17.92),(2.16,18.07),(1.92,18.12)]; ln([(s*a,b) for a,b in q],.09,.36); ln([(s*(a-.10),b-.14) for a,b in q],.06,.24,-.1); volute(m,s*1.86,17.95,.04,.24,.32,O,hand=-s)
            B4(s,2.78,3.34,17.48,17.94,.02,-.45); volute(m,s*3.50,17.74,-.02,.24,.22,O,hand=s)
            for x in(2.53,3.57): [m.box(s*x-w,s*x+w,y0,y1,0,p,O,bevel=.02,skip='z') for w,y0,y1,p in((.27,16.86,16.98,.24),(.22,16.74,16.86,.20),(.17,15.72,16.74,.15),(.22,15.60,15.72,.17))]; m.prism(Point(s*x,15.46).buffer(.14,quad_segs=4),0,.15,O,bevel=.05,smooth=60)
            B4(s,3.93,5.62,15.18,15.33,.16); m.prism([(s*a,b) for a,b in((4.05,15.33),(5.42,15.33),(5.36,15.75),(5.02,16.32),(4.62,16.52),(4.34,16.72),(4.24,17.10),(4.05,17.10))],-.40,-.02,O,back=O)
            volute(m,s*4.64,15.90,-.06,.52,.26,O,hand=-s,a0=-PI/2); volute(m,s*4.12,16.88,-.06,.24,.22,O,hand=s); volute(m,s*5.25,15.52,-.06,.20,.18,O,hand=s)
def portal(m):
    """centre composition, z = 0 is the recessed centre plane; first heights, moved to the measured ones by ym()"""
    DS=4.24
    for r0,r1,d in((DW,1.86,.10),(1.86,2.12,.24),(2.12,2.36,.16),(2.36,2.60,.34)): m.prism(Polygon(arch_ring(-r1,r1,F0,DS,r1,26)).difference(Polygon(arch_ring(-r0,r0,F0-1,DS,r0,26))),0,d,O,bevel=.03,smooth=30)
    with m.lod(L0|L1),m.nosolid():
        for k in range(23): a=PI*(k+.5)/23; ellipsoid(m,2.24*math.cos(a),DS+2.24*math.sin(a),.18,.10,.10,.06,O,n=7,k=4)
    m.prism([(-.20,5.72),(.20,5.72),(.30,6.95),(-.30,6.95)],0,.46,O,bevel=.03,solid=False); volute(m,0,6.55,.46,.16,.08,O)
    with m.nosolid():
        # stepped entablature over the arch, volutes beside it
        m.box(-2.10,2.10,6.88,7.02,0,.50,O,bevel=.03); m.sweep(prof('cornice',.18,.16),[(-2.12,0),(-2.12,.50),(2.12,.50),(2.12,0)],O,y=7.0)
        for s in(-1,1):
            volute(m,s*2.02,6.52,.0,.33,.24,O,hand=s); m.box(min(s*2.30,s*2.85),max(s*2.30,s*2.85),6.30,6.44,0,.34,O,bevel=.03); m.box(min(s*2.62,s*3.05),max(s*2.62,s*3.05),6.04,6.16,0,.30,O,bevel=.03); m.box(min(s*.72,s*1.20),max(s*.72,s*1.20),7.16,7.80,0,.40,O,bevel=.03); m.box(min(s*.68,s*1.24),max(s*.68,s*1.24),7.80,7.94,0,.44,O,bevel=.03); volute(m,s*1.62,7.42,.0,.24,.20,O,hand=s)
            # colonnettes beside the central niche
            column(m,s*1.0,.20,7.94,1.42,.075,O,'corinthian',n=10); m.box(s*1.0-.14,s*1.0+.14,9.36,9.62,0,.36,O,bevel=.02); obelisk(m,s*1.0,9.72,.20,.62,.20,O)
        with m.at(0,7.16,0): m.lathe([(.05,.0),(.16,.06),(.22,.20),(.42,.40),(.58,.62),(.62,.70),(.62,.78),(0,.78)],14,O,a0=-PI/2,a1=PI/2)
        niche(m,0,7.94,.86,1.10,0,1.30,'open',.46,seed=21,res=1); architrave(m,-.43,.43,7.94,9.04,.14,.12,O,.43); m.box(-1.16,1.16,9.62,9.76,0,.40,O,bevel=.02); m.prism([(-.95,9.76),(.95,9.76),(.50,9.98),(.22,10.22),(-.22,10.22),(-.50,9.98)],0,.30,O,bevel=.02); obelisk(m,0,10.20,.26,1.05,.24,O)
        # frame of the triple window
        m.box(-2.60,2.60,10.02,10.18,0,.44,O,bevel=.03); m.sweep(prof('cornice',.22,.18),[(-2.45,0),(-2.45,.36),(2.45,.36),(2.45,0)],O,y=10.18)
        for s in(-1,1):
            [m.box(s*2.06-q,s*2.06+q,y0,y1,0,p,O,bevel=.02,skip='z') for q,y0,y1,p in((.36,9.74,10.02,.40),(.30,9.40,9.74,.32),(.22,9.06,9.40,.24),(.12,8.80,9.06,.15),(.06,8.60,8.80,.08))]
            m.box(min(s*2.40,s*3.06),max(s*2.40,s*3.06),13.36,13.60,0,.40,O,bevel=.03); m.box(min(s*2.46,s*2.94),max(s*2.46,s*2.94),13.20,13.36,0,.28,O,bevel=.02)
            column(m,s*2.0,.26,10.42,2.92,.150,O,'corinthian',n=16)
            m.box(s*2.0-.36,s*2.0+.36,10.42,13.34,0,.12,O,skip='z'); m.box(s*2.02-.42,s*2.02+.42,13.34,13.60,0,.46,O,bevel=.02); m.sweep(prof('cornice',.20,.18),[(s*2.02-.44,0),(s*2.02-.44,.46),(s*2.02+.44,.46),(s*2.02+.44,0)],O,y=13.58); obelisk(m,s*2.05,13.78,.26,1.15,.26,O)
            with m.lod(L0|L1):
                for k in range(5): volute(m,s*(2.58+.07*(k%2)),10.55+k*.56,.0,.22,.14,O,hand=s*(1 if k%2 else -1)); rosette(m,s*2.82,10.82+k*.56,0,.085,.06,O,5)
            m.box(min(s*1.42,s*1.54),max(s*1.42,s*1.54),10.42,12.40,0,.14,O,skip='z')
        for x in(-.98,0,.98):
            top=12.42+(.10 if x==0 else 0); architrave(m,x-.37,x+.37,10.44,top,.08,.10,O,.37,n=10); dark(m,f'vitral_{int(x*2+2)%8}',x,(10.44+top+.37)/2,-.36,w=.74,h=top+.37-10.44,ring=arch_ring(x-.37,x+.37,10.44,top,.37,10))
        for x in(-.50,.50): column(m,x,.14,10.42,2.0,.065,O,'corinthian',n=10)
        m.prism(Polygon(arch_ring(-1.56,1.56,12.36,12.36,1.48,20)).difference(unary_union([Polygon(arch_ring(x-.43,x+.43,12,12.42+(.10 if x==0 else 0),.43,10)) for x in(-.98,0,.98)])),0,.07,O); [volute(m,s*.62,13.05,.06,.20,.08,O,hand=s) for s in(-1,1)]; shield(m,0,12.98,.06,.34,.52,.10,O)
        m.prism(Polygon(arch_ring(-1.70,1.70,12.36,12.36,1.62,22)).difference(Polygon(arch_ring(-1.48,1.48,12.2,12.36,1.40,20))),0,.26,O,bevel=.03,smooth=30); m.prism(Polygon(arch_ring(-1.98,1.98,13.62,13.62,1.36,20)).difference(Polygon(arch_ring(-1.72,1.72,13.5,13.62,1.12,20))),0,.42,O,bevel=.03,smooth=30); m.prism([(-.16,14.4),(.16,14.4),(.26,15.1),(-.26,15.1)],0,.44,O,bevel=.02)
        # niche in the gable with strapwork
        niche(m,0,15.46,.80,.93,0,.98,'pray',.42,seed=31); architrave(m,-.40,.40,15.46,16.39,.12,.12,O,.40); m.box(-.95,.95,15.28,15.46,0,.34,O,bevel=.02); [m.box(s*.66-.07,s*.66+.07,15.46,16.70,0,.16,O,skip='z') for s in(-1,1)]; m.box(-.90,.90,16.90,17.06,0,.24,O,bevel=.02)
        with m.lod(L0|L1):
            for s in(-1,1): [volute(m,s*(.98+.12*(k%2)),15.62+k*.42,.0,.19,.10,O,hand=s*(1 if k%2 else -1)) for k in range(3)]; volute(m,s*.52,17.55,.0,.30,.12,O,hand=s); volute(m,s*1.18,17.50,.0,.26,.12,O,hand=-s); volute(m,s*1.42,14.9,.0,.26,.12,O,hand=s)
            rosette(m,0,17.85,.0,.28,.10,O,8); swag(m,.3,1.3,18.28,.05,O,.16,.05); swag(m,-1.3,-.3,18.28,.05,O,.16,.05)
        for s in(-1,1):
            # side tabernacles: pedestal, columned niche, second niche above
            x=s*3.81; m.box(x-1.33,x+1.33,-1.2,.78,0,.62,O,bevel=.03,skip='z'); m.box(x-1.38,x+1.38,.78,.93,0,.67,O,bevel=.03,skip='z')
            for q in(-1,1):
                m.box(x+q*.87-.17,x+q*.87+.17,.93,1.16,.12,.48,O,bevel=.02); column(m,x+q*.87,.30,1.16,2.44,.105,O,'corinthian',n=12); m.box(x+q*.87-.15,x+q*.87+.15,1.16,3.6,0,.12,O,skip='z'); m.box(x+q*.87-.19,x+q*.87+.19,3.60,3.88,0,.50,O,bevel=.02); obelisk(m,x+q*.87,3.98,.30,1.10,.22,O); volute(m,x+q*.55,4.40,.08,.24,.16,O,hand=q); volute(m,x+q*1.16,4.72,.0,.20,.12,O,hand=q)
            m.box(x-1.08,x+1.08,3.84,3.98,0,.54,O,bevel=.03); m.prism(Polygon(arch_ring(x-.62,x+.62,3.98,3.98,.62,12)),0,.24,O,bevel=.02,smooth=30); rosette(m,x,4.22,.24,.15,.06,O,6); m.prism([(x-.42,4.58),(x+.42,4.58),(x+.30,4.98),(x-.30,4.98)],0,.22,O,bevel=.02)
            niche(m,s*3.80,1.92,.80,1.41,0,1.55 if s<0 else None,'bless',.42,seed=3+s,res=1); architrave(m,s*3.80-.40,s*3.80+.40,1.92,3.33,.10,.09,O,.40)      # the right-hand niche stood empty on 3 Jan 2017
            with m.at(x-s*.02,1.12,0): m.lathe([(.03,0),(.12,.08),(.10,.22),(.30,.48),(.46,.66),(.50,.72),(.50,.80),(0,.80)],12,O,a0=-PI/2,a1=PI/2)
            x=s*3.80; m.box(x-.80,x+.80,5.72,5.94,0,.38,O,bevel=.03); [m.box(x+q*.56-w,x+q*.56+w,y0,y1,0,p,O,bevel=.02,skip='z') for q in(-1,1) for w,y0,y1,p in((.15,5.38,5.72,.28),(.11,5.10,5.38,.20),(.05,4.92,5.10,.10))]
            with m.at(x,5.10,0): m.lathe([(.03,0),(.10,.10),(.26,.34),(.40,.52),(.42,.62),(0,.62)],10,O,a0=-PI/2,a1=PI/2)
            for q in(-1,1): column(m,x+q*.54,.18,5.94,1.40,.065,O,'corinthian',n=10); m.box(x+q*.54-.12,x+q*.54+.12,7.34,7.52,0,.32,O,bevel=.02); urn(m,x+q*.54,7.66,.18,.42,O,n=7,lite=True)
            m.box(x-.74,x+.74,7.52,7.66,0,.36,O,bevel=.02); niche(m,x,5.94,.64,.92,0,1.0,'pray' if s<0 else 'open',.36,seed=8+s); architrave(m,x-.32,x+.32,5.94,6.86,.09,.08,O,.32); m.prism([(x-.46,7.66),(x+.46,7.66),(x+.34,7.98),(x+.14,8.28),(x-.14,8.28),(x-.34,7.98)],0,.28,O,bevel=.02,smooth=30); obelisk(m,x,8.26,.14,1.08,.22,O)
def shell(i,P,T):
    """thin closed skin seen from inside: every triangle turned towards the axis of the nave"""
    c=np.array([0,VS+1.,ZP/2]); T=np.array(T); A,B_,C=(P[T[:,k]] for k in range(3)); n=np.cross(B_-A,C-A); T=T[np.linalg.norm(n,axis=1)>1e-6]; A,B_,C=(P[T[:,k]] for k in range(3)); n=np.cross(B_-A,C-A); q=((c-(A+B_+C)/3)*n).sum(1)<0; T[q]=T[q][:,::-1]; N=c-P; i.add(P,N/np.linalg.norm(N,axis=1)[:,None],np.column_stack([P[:,2],P[:,0]]),T,PL)
def interior(B,i):
    zf=-1.15; col=lambda k:ZA-BAY*k
    # floor: beige slabs, dark inlay down the main aisle
    nave=unary_union([sbox(-XA,ZC,XA,zf),sbox(-CX-.3,ZP,CX+.3,ZC+.1)]); inlay=unary_union([sbox(-1.12,z-.055,1.12,z+.055) for z in np.arange(-2.2,ZS+.3,-.9)]+[sbox(x-.055,ZS,x+.055,-1.6) for x in(-1.1,-.0,1.1)]+[Polygon([(x,z-.17),(x+.17,z),(x,z+.17),(x-.17,z)]) for z in np.arange(-2.2,ZS+.3,-.9) for x in(-1.1,0,1.1)]); fl=nave.difference(inlay); i.floor(fl,F0,'church_floor',grid=2.4,solid=False); i.floor(inlay,F0,'granite_dark',grid=4.,solid=False); i.wtri([(-XA,F0,0),(XA,F0,0),(XA,F0,ZP),(-XA,F0,ZP)],[(0,1,2),(0,2,3)],'stone')
    # front wall (inside) + narthex cheeks
    with i.at(0,0,zf,yaw=PI): i.panel(unary_union([sbox(-CX,F0,CX,VS),Polygon([(-CX,VS-.01)]+[(-CX*math.cos(t),VS+VL*math.sin(t)) for t in np.linspace(0,PI,40)]+[(CX,VS-.01)])]).difference(Polygon(arch_ring(-DW,DW,0,DS,DW,20))),ST,0,grid=1.6)
    i.rim(arch_ring(-DW,DW,F0,DS,DW,20),lambda u,v:np.column_stack([u,v,np.full(len(u),-.80)]),lambda u,v:np.column_stack([u,v,np.full(len(u),zf)]),ST)
    for s in(-1,1):
        xc=5.49; p0,p1=((s*xc,zf),(s*xc,-6.0)) if s<0 else ((s*xc,-6.0),(s*xc,zf)); L=abs(zf+6.0)
        with i.face(p0,p1): i.panel(sbox(0,F0,L,12.6),ST,0,grid=1.6); i.box(0,L,F0,F0+1.1,0,.05,'wood_dark',bevel=.01)
        with i.at(0,0,-6.0,yaw=PI): q_=Polygon([(-CX*math.cos(t),VS+VR*math.sin(t)) for t in np.linspace(0,PI,41)]+[(CX,F0),(-CX,F0)]).intersection(sbox(*sorted((-s*xc,-s*(CX+.02)))[:1],F0,sorted((-s*xc,-s*(CX+.02)))[1],17)); i.panel(q_.intersection(sbox(-9,F0,9,VS-.92)),ST,0,grid=1.6); i.panel(q_.intersection(sbox(-9,VS-.92,9,17)),PL,0,grid=1.6)
        # arcade
        za,zb=ZA+.45,ZE-.45-0; L=za-zb; p0,p1=((s*CX,za),(s*CX,zb)) if s<0 else ((s*CX,zb),(s*CX,za)); ops=[opening(.45+BAY*k+.50,.45+BAY*(k+1)-.50,6.2,7.0,(BAY-1.)/2,'v',n=18) for k in range(NB)]
        with i.face(p0,p1):
            wall(i,L,VS,.70,ST,ops,mat_in=ST,y0=6.6,grid=1.6,reveal=ST,gin=2.)
            for o in ops: architrave(i,o['x0'],o['x1'],6.98,7.0,.32,.09,PL,o['rise'],n=20,key=.36)
            for k in range(1,NB): shield(i,.45+BAY*k,8.55,0,.62,.8,.10,PL)
        for k in range(NB+1):
            z=col(k)
            if k in(0,NB): i.box(s*(CX+.42)-.50,s*(CX+.42)+.50,F0,6.6,z-.5,z+.5,ST,bevel=.03); i.box(s*(CX+.42)-.62,s*(CX+.42)+.62,6.2,6.62,z-.6,z+.6,AU,bevel=.05,solid=False)
            else: column(i,s*(CX+.42),z,F0,6.17,.40,MB,'corinthian',cap=AU,n=20)
        # entablature + vault spring
        i.sweep([(0,0),(.06,.03),(.06,.22),(.12,.26),(.12,.50),(.20,.56),(.34,.66),(.36,.78),(.42,.84),(0,.84)],[(s*CX,zf),(s*CX,ZP)] if s<0 else [(s*CX,ZP),(s*CX,zf)],PL,y=VS-.92,maxseg=6)
        with i.lod(L0):
            for z in np.arange(zf-.3,ZP+.4,-.36): i.box(*sorted((s*CX,s*(CX-.27))),VS-.40,VS-.28,z-.07,z+.07,AU,solid=False)
        # aisle outer wall with stained glass
        X=s*XA; za,zb=ZT-.3,ZC; L=za-zb; p0,p1=((X,za),(X,zb)) if s<0 else ((X,zb),(X,za)); mr=lambda z:(za-z) if s<0 else (z-zb); ops=[W_(mr(col(k)-BAY/2),1.5,3.3,6.05,.75) for k in range(NB)]
        with i.face(p0,p1):
            holes=[Polygon(o['ring']) for o in ops]; i.panel(sbox(0,F0,L,9.2).difference(unary_union(holes)),ST,0,grid=1.7); i.box(0,L,F0,F0+1.05,0,.05,'wood_dark',bevel=.01,solid=False); i.box(0,L,F0+1.05,F0+1.13,0,.08,'wood_dark',bevel=.01,solid=False)
            for k,o in enumerate(ops):
                c=(o['x0']+o['x1'])/2; i.rim(o['ring'],lambda u,v:np.column_stack([u,v,0*u]),lambda u,v:np.column_stack([u,v,0*u-.27]),ST); art(i,f'vitral_{(k+(3 if s>0 else 0))%8}',c,(3.3+6.8)/2,-.27,w=1.5,h=3.5,ring=arch_ring(c-.75,c+.75,3.3,6.05,.75,16),em=True); architrave(i,o['x0'],o['x1'],3.3,6.05,.20,.06,PL,.75); i.box(c-1.05,c+1.05,3.1,3.3,0,.14,PL,bevel=.02,solid=False)
            for k in range(NB+1): u=mr(col(k)); pilaster(i,u-.32,u+.32,F0,8.3,.12,PL); [art(i,f'via_{1+(k if s<0 else k+7)}',u+1.02,2.75,.05,frame='wood_dark',fw=.05,fd=.04) if k<NB else None]
            for k in range(2): u=mr(col(k*3+1)-1.02); art(i,f'via_{6+k if s<0 else 13+k}',u,2.75,.05,frame='wood_dark',fw=.05,fd=.04)
        a,b=sorted((s*(CX+.70),X)); i.floor(sbox(a,ZC,b,ZT-.3),9.2,'wood_dark',down=True,grid=3.,solid=False)
        for z in np.arange(ZT-1.1,ZC,-1.8): i.box(a,b,8.92,9.2,z-.11,z+.11,'wood_dark',solid=False,skip='Y')
        with i.at(0,0,ZT-.3,yaw=PI): i.panel((-b,F0,-a,9.2),ST,.0,grid=1.7)
        # presbytery flank wall closing arcade to apse
        p0,p1=((s*CX,ZE-.45),(s*CX,ZP-.02)) if s<0 else ((s*CX,ZP-.02),(s*CX,ZE-.45)); L2_=math.dist(p0,p1)
        with i.face(p0,p1): wall(i,L2_,VS,.70,ST,(),mat_in=ST,y0=F0,grid=1.6)
        # side chapel closing the aisle
        with i.at((a+b)/2,0,ZC): 
            w=(b-a)/2; i.panel((-w,F0,w,9.2),PL,0,grid=1.7); i.box(-1.9,1.9,F0,F0+.18,0,1.9,MB,bevel=.02); i.box(-1.15,1.15,F0+.18,F0+1.18,.15,.75,MB,bevel=.03); i.box(-1.3,1.3,F0+1.18,F0+1.28,.10,.82,MB,bevel=.02)
            for q in(-1,1): column(i,q*1.35,.42,F0+.18,4.3,.15,MB,'corinthian',cap=AU,n=16); i.box(q*1.35-.22,q*1.35+.22,F0+.18,F0+1.2,.2,.64,MB,bevel=.02)
            i.box(-1.75,1.75,F0+4.48,F0+4.9,0,.72,MB,bevel=.03,solid=False); pediment(i,-1.8,1.8,F0+4.95,.95,.72,MB,seg=s>0); architrave(i,-.85,.85,F0+1.6,F0+3.4,.16,.08,AU,.85,n=16); 
            with i.nosolid(): i.panel(Polygon(arch_ring(-.85,.85,F0+1.6,F0+3.4,.85,16)),'velvet#navy' if s<0 else 'velvet#oxblood',.012); statue(i,0,F0+1.65,.42,1.85,'plaster#EADFCB' if s<0 else 'plaster#C9B08A',pose='pray' if s<0 else 'bless',seed=40+s); i.box(-.4,.4,F0+1.28,F0+1.62,.18,.66,MB,bevel=.03)
    # vault with lunettes and coffers
    a=CX; Rq=5.8; f=lambda u,z:np.column_stack([-a*np.cos(np.asarray(u)/Rq),VS+VR*np.sin(np.asarray(u)/Rq),np.asarray(z,float)]); fo=lambda u,z:np.column_stack([-(a+.13)*np.cos(np.asarray(u)/Rq),VS+(VR+.13)*np.sin(np.asarray(u)/Rq),np.asarray(z,float)]); U=PI*Rq; z0,z1=ZP,ZL; lun=[]
    for s in(-1,1):
        for k in range(NB):
            zc=col(k)-BAY/2; r=[(z,y) for z,y in arch_ring(zc-1.35,zc+1.35,VS+.02,12.55,1.35,16)]; seg=[]
            for z,y in r: th=math.asin(min(1,(y-VS)/VR)); seg.append((Rq*(th if s<0 else PI-th),z))
            lun.append((s,zc,r,seg))
    H=[Polygon(q[3]).buffer(0) for q in lun]; cof=[]; nu=13; nz=int((z1-z0)/1.08); du=(U-.5)/nu; dz=(z1-z0)/nz; HU=unary_union(H).buffer(.10); full=sbox(0,z0,U,z1)
    for j in range(nz):
        for k in range(nu):
            c=sbox(.25+k*du+.12,z0+j*dz+.12,.25+(k+1)*du-.12,z0+(j+1)*dz-.12)
            if not c.intersects(HU): cof.append(c)
    CU=unary_union(cof); i.mapped(full.difference(CU).difference(unary_union(H)),f,PL,(du,dz),flip=True); i.mapped(CU,fo,'plaster#E3D2AE',(du,dz),flip=True)
    with i.lod(L0|L1):
        for c in cof: i.rim(np.array(c.exterior.coords)[:-1][::-1],f,fo,PL,flip=False)
    with i.lod(L0):
        ro=Mesh('r'); ro.lathe([(.12,0),(.10,.03),(.05,.035),(0,.06)],8,AU); Ms=[]
        for c in cof:
            u,z=c.centroid.x,c.centroid.y; p=fo(np.array([u]),np.array([z]))[0]; t=u/Rq; n=np.array([a*math.cos(t)/a,-math.sin(t),0]); n=np.array([math.cos(t),-math.sin(t),0]); y_=n; x_=np.array([0,0,1.]); z_=np.cross(x_,y_); M=np.eye(4); M[:3,0]=x_; M[:3,1]=y_; M[:3,2]=z_; M[:3,3]=p; Ms.append(M)
        i.inst(ro,Ms,solid=False)
    for s,zc,r,seg in lun:
        Xw=s*(a+.45); y_of=lambda u:VS+VR*np.sin(np.asarray(u)/Rq); i.rim(seg,f,lambda u,z:np.column_stack([np.full(len(np.atleast_1d(u)),Xw),y_of(u),z]),PL,flip=s<0)
        with i.face((Xw,zc+1.4),(Xw,zc-1.4)) if s<0 else i.face((Xw,zc-1.4),(Xw,zc+1.4)):
            W_ops=[Polygon(arch_ring(1.4+t*.52-.37,1.4+t*.52+.37,11.75,13.1,.37,10)) for t in(-1,1)]; i.panel(Polygon(arch_ring(.05,2.75,VS,12.55,1.35,16)).difference(unary_union(W_ops)),PL,0); [art(i,f'vitral_{(int(-zc)+k)%8}',1.4+t*.52,12.6,-.08,w=.74,h=1.72,ring=arch_ring(1.4+t*.52-.37,1.4+t*.52+.37,11.75,13.1,.37,10),em=True) for k,t in enumerate((-1,1))]; [architrave(i,1.4+t*.52-.37,1.4+t*.52+.37,11.75,13.1,.09,.05,AU,.37,n=10) for t in(-1,1)]; rosette(i,1.4,13.55,0,.22,.06,AU,6)
    # closed plaster shell 0.6 m behind vault and half dome: the straight coffer edges and the finer vault panels leave hairline gaps, which must show plaster and not the sky
    bx,by=a+.6,VS+VR+.6; ba=[PI*k/12 for k in range(13)]; ring=lambda z:[(-bx*math.cos(t),VS-.1+(by-VS+.1)*math.sin(t),z) for t in ba]; dm=[(-bx*math.cos(t)*math.cos(p),VS-.1+(by-VS+.1)*math.sin(p),ZP-bx*math.sin(t)*math.cos(p)) for p in np.linspace(0,PI/2,5) for t in ba]; quad=lambda o,n,rows:[t for j in range(rows) for k in range(n) for q in [o+j*(n+1)+k] for t in((q,q+n+1,q+1),(q+1,q+n+1,q+n+2))]
    P_=np.array(ring(zf+.02)+ring(ZP)+dm); shell(i,P_,quad(0,12,1)+quad(26,12,4)+[(k,k+1,0) for k in range(1,12)])
    # transverse ribs
    for z in [ZL-.34]+[col(k) for k in range(1,NB+1)]:
        A=np.linspace(0,PI,25); 
        for dr,hw in((.16,.32),): G1=np.array([[(-(a-dr)*math.cos(t),VS+(VR-dr)*math.sin(t),z+q) for t in A] for q in(-hw,hw)]); i.loft(G1,PL,flip=False); [i.loft(np.array([[(-(a-dr+e)*math.cos(t),VS+(VR-dr+e)*math.sin(t),z+q) for t in A] for e in((0,.2) if q>0 else (.2,0))]),PL,flip=False) for q in(-hw,hw)]
    # lower vault over the choir loft (its roof lies 2 m below the ridge of the nave)
    el=lambda vr,n=40:[(-CX*math.cos(t),VS+vr*math.sin(t)) for t in np.linspace(0,PI,n)]; f1=lambda u,z:np.column_stack([-CX*np.cos(np.asarray(u)/Rq),VS+VL*np.sin(np.asarray(u)/Rq),np.asarray(z,float)]); i.mapped(sbox(0,ZL,U,zf),f1,PL,(du,1.1),flip=True)
    with i.at(0,0,ZL,yaw=PI): i.panel(Polygon(el(VR)).difference(Polygon(el(VL)).buffer(1e-4)),PL,0,grid=1.6); i.prism(Polygon(el(VL)).buffer(.30).difference(Polygon(el(VL)).buffer(.001)).intersection(sbox(-CX,VS,CX,17)),0,.10,PL,bevel=.02,solid=False,smooth=30); i.prism(Polygon(el(VL)).buffer(.16).difference(Polygon(el(VL)).buffer(.10)).intersection(sbox(-CX,VS,CX,17)),.10,.13,AU,solid=False,smooth=30); rosette(i,0,VS+VL+.95,0,.42,.10,AU,8)
    # choir loft and organ
    i.box(-CX,CX,6.95,7.25,ZL,zf,'wood_dark',bevel=.03); balustrade(i,[(-CX,7.25,ZL+.1),(CX,7.25,ZL+.1)],h=.95,mat='plaster#EDE0C4',pier=4.1); [i.box(x-.18,x+.18,6.45,6.95,ZL+.1,zf,'wood_dark',bevel=.03,solid=False) for x in(-4.2,-1.4,1.4,4.2)]
    for s in(-1,1): i.box(s*3.35-1.35,s*3.35+1.35,7.25,9.0,-2.25,-1.3,'wood_dark',bevel=.03); organ(i,s*3.35,9.0,-1.75,2.5,s)
    # presbytery: steps, balustrade, apse
    for k in range(3): i.box(-CX-.2,CX+.2,F0+.15*k,F0+.15*(k+1),ZP-.2,ZS-.36*k,MB,bevel=.015,solid=False)
    i.wtri([(-6.6,F0,ZS+.2),(6.6,F0,ZS+.2),(6.6,F0+.45,ZS-.9),(-6.6,F0+.45,ZS-.9),(6.6,F0+.45,ZP-6.2),(-6.6,F0+.45,ZP-6.2)],[(0,1,2),(0,2,3),(3,2,4),(3,4,5)],'stone')
    y=F0+.45; zc=ZP; R=6.30; i.floor(Polygon([(-6.35,zc),(6.35,zc)]+[(R*math.cos(t),zc-R*math.sin(t)) for t in np.linspace(0,PI,24)]),y,'church_floor_b',grid=2.,solid=False)
    with i.at(0,0,zc):
        fa=lambda u,v:np.column_stack([-R*np.cos(np.asarray(u)/R),np.asarray(v,float),-R*np.sin(np.asarray(u)/R)]); fb=lambda u,v:np.column_stack([-(R+.55)*np.cos(np.asarray(u)/R),np.asarray(v,float),-(R+.55)*np.sin(np.asarray(u)/R)]); UA=PI*R; n=5; w=UA/n; hs=[Polygon(arch_ring(w*k+.62,w*(k+1)-.62,y+1.0,y+5.6,(w-1.24)/2,14)) for k in range(n)]
        i.mapped(sbox(0,y,UA,VS).difference(unary_union(hs)),fa,ST,(.8,1.6),flip=True,solid=False)
        i.wtri(np.array([[-R*math.cos(t),q,-R*math.sin(t)] for t in np.linspace(0,PI,13) for q in(y,VS)]),[t for k in range(12) for t in((2*k,2*k+3,2*k+2),(2*k,2*k+1,2*k+3),(2*k,2*k+2,2*k+3),(2*k,2*k+3,2*k+1))],'stone')
        for h in hs: r=np.array(h.exterior.coords)[:-1]; r=r[::-1] if not Polygon(r).exterior.is_ccw else r; i.rim(r,fa,fb,'plaster#E6BE62',n=.5,flip=False); i.mapped(h,fb,'plaster#E9C268',(.7,1.4),flip=True); i.mapped(h.buffer(.24).difference(h).intersection(sbox(0,y+1.0,UA,VS)),lambda u,v:np.column_stack([-(R-.07)*np.cos(np.asarray(u)/R),np.asarray(v,float),-(R-.07)*np.sin(np.asarray(u)/R)]),AU,.6,flip=True)
        for k in range(n+1): t=(w*k)/R; t=min(max(t,.055),PI-.055); column(i,-(R-.36)*math.cos(t),-(R-.36)*math.sin(t),y,7.2,.24,MB,'corinthian',cap=AU,n=18)
        i.sweep([(0,0),(.10,.04),(.10,.40),(.26,.50),(.42,.70),(.46,.86),(0,.86)],[(-(R)*math.cos(t),-(R)*math.sin(t)) for t in np.linspace(0,PI,25)],PL,y=8.1,smooth=30); i.sweep([(0,0),(.12,.04),(.12,.40),(.30,.54),(.46,.72),(.48,.84),(0,.84)],[(-(R)*math.cos(t),-(R)*math.sin(t)) for t in np.linspace(0,PI,25)],PL,y=VS-.92,smooth=30)
        with i.lod(L0|L1):
            for t in np.linspace(.12,PI-.12,17): d=np.array([math.cos(t),math.sin(t)]); rosette_at(i,-(R-.02)*d[0],9.5,-(R-.02)*d[1],math.atan2(d[0],d[1]),.20)
        # half dome with coffers
        nu,nv=14,6; Gd=lambda th,ph,r=0:np.column_stack([-(R+r)*np.cos(th)*np.cos(ph),VS+(VR+r)*np.sin(ph),-(R+r)*np.sin(th)*np.cos(ph)]); cc=unary_union([sbox(PI*k/nu+.028+.012*j,PI/2*j/nv*.93+.05,PI*(k+1)/nu-.028-.012*j,PI/2*(j+1)/nv*.93+.02) for k in range(nu) for j in range(nv-1)]); fd=lambda th,ph:Gd(np.asarray(th),np.asarray(ph)); fe=lambda th,ph:Gd(np.asarray(th),np.asarray(ph),.14); uvd=lambda th,ph:np.column_stack([np.asarray(th)*R,-np.asarray(ph)*R]); dom=sbox(0,0,PI,PI/2-.01); i.mapped(dom.difference(cc),fd,PL,(PI/28,PI/2/12),flip=True,uvf=uvd); i.mapped(cc,fe,'plaster#E9C268',(PI/28,PI/2/12),flip=True,uvf=uvd)
        with i.lod(L0|L1): [i.rim(np.array(c.exterior.coords)[:-1][::-1],fd,fe,PL) for c in polys(cc)]
        retablo(i,y,-R+.9)
    # triumphal arch
    with i.at(0,0,ZP): 
        for s in(-1,1): i.box(*sorted((s*CX,s*(CX-.55))),y-.45,VS-.05,-.45,.45,ST,bevel=.03); column(i,s*(CX-.62),.55,F0+.45,7.2,.24,MB,'corinthian',cap=AU,n=18)
    # high altar table, ambo, sanctuary lamp, seats
    i.box(-1.5,1.5,y,y+.15,ZQ-.5,ZQ+1.7,MB,bevel=.02); y2=y+.15; i.box(-1.25,1.25,y2+.86,y2+.98,ZQ+.25,ZQ+1.15,MB,bevel=.03); [i.box(s*.86-.2,s*.86+.2,y2,y2+.86,ZQ+.4,ZQ+1.0,MB,bevel=.03) for s in(-1,1)]; i.box(-.66,.66,y2,y2+.86,ZQ+.5,ZQ+.9,'gold_leaf',bevel=.02,solid=False); i.panel((-1.05,y2+.35,1.05,y2+.99),'fabric#white',ZQ+1.165,solid=False); i.floor(sbox(-1.05,ZQ+.4,1.05,ZQ+1.17),y2+.985,'fabric#white',solid=False)
    with i.at(-3.6,y,ZQ+1.8,yaw=.35): i.prism([(-.34,0),(.34,0),(.24,.35),(.24,.85),(.40,1.05),(-.40,1.05),(-.24,.85),(-.24,.35)],-.22,.22,MB,back=MB,bevel=.02); 
    with i.at(-3.6,y+1.12,ZQ+1.8,yaw=.35,pitch=-.5): i.box(-.36,.36,-.02,.02,-.26,.26,'wood_dark'); i.box(-.24,.24,.02,.06,-.17,.17,'paper',solid=False)
    for x in(2.6,3.6,4.6): 
        with i.at(x,y,ZP+.8): i.box(-.38,.38,0,.45,-.32,.30,'wood_dark',bevel=.02); i.box(-.38,.38,.45,1.7 if x==3.6 else 1.35,-.32,-.24,'wood_dark',bevel=.02); i.box(-.32,.32,.45,.52,-.24,.28,'velvet#oxblood',bevel=.02,solid=False)
    i.tube([(0,15.3,ZP-1.1),(0,6.6,ZP-1.1)],.008,'brass',n=4); 
    with i.at(0,6.3,ZP-1.1),i.nosolid(): i.lathe([(.02,-.32),(.12,-.24),(.16,-.05),(.13,.05)],10,'brass'); i.lathe([(.07,.0),(.075,.16),(.04,.20)],8,'em_red')
    for s in(-1,1):
        for k in range(NB): z=col(k)-BAY/2; i.tube([(s*3.1,8.55,z),(s*3.1,VS+VR*math.sqrt(1-(3.1/CX)**2),z)],.010,'brass',n=4,cap=False)
    # holy-water stoups
    for s in(-1,1): 
        with i.at(s*4.9,F0,-3.4): i.lathe([(.26,0),(.26,.06),(.12,.12),(.10,.70),(.16,.80),(.34,.92),(.36,1.0),(.30,1.0),(.26,.92),(0,.88)],18,MB); i.floor(Polygon(circle(0,0,.29,14)),.975,'water',solid=False)
def rosette_at(i,x,y,z,yaw,r):
    with i.at(x,y,z,yaw=yaw): rosette(i,0,0,0,r,.07,AU,6)
def organ(i,x,y,z,w,s):
    n=11; p=Mesh('p'); p.lathe([(.03,0),(.055,.18),(.055,1.)],8,'steel',solid=False)
    with i.lod(L0|L1),i.nosolid():
        for k in range(n):
            t=(k-(n-1)/2)/(n/2); h=1.5+1.7*(1-abs(t))+.25*(k%2); i.box(x+t*w*.5-.004,x+t*w*.5+.004,y,y+.01,z,z+.01,'steel'); i.lathe_=0
            with i.at(x+t*w*.5,y,z,sc=(1,h,1)): i.lathe([(.03,0),(.085,.10),(.085,1.)],8,'steel'); 
            with i.at(x+t*w*.5,y+h*.13,z-.086,yaw=PI): i.panel((-.045,0,.045,.09),'plaster_hole',.002)
        for t in(-1,1): i.box(x+t*w*.55-.09,x+t*w*.55+.09,y,y+2.5,z-.3,z+.3,'wood_dark',bevel=.02); urn(i,x+t*w*.55,y+2.5,z,.5,AU,n=10)
        q=[(x+u*w*.55,y+2.45+.9*math.cos(u*PI/2)) for u in np.linspace(-1,1,13)]; i.prism(LineString(q).buffer(.10,cap_style=2),z-.2,z+.2,'wood_dark',back='wood_dark',smooth=40)
def retablo(i,y,z):
    """marble high altar with canopy and statue"""
    with i.at(0,y,z),i.nosolid():
        i.box(-2.3,2.3,0,.35,-.9,1.35,MB,bevel=.02); i.box(-1.9,1.9,.35,1.45,-.8,.7,MB,bevel=.03); i.box(-2.0,2.0,1.45,1.58,-.85,.8,MB,bevel=.02); i.box(-1.7,1.7,1.58,2.0,-.8,.30,MB,bevel=.02); i.box(-.42,.42,1.58,2.45,-.6,.50,MB,bevel=.03); i.panel((-.28,1.68,.28,2.32),AU,.505)
        for s in(-1,1):
            i.prism(sbox(s*1.15-.55,.5,s*1.15+.55,1.3),.70,.74,AU,bevel=.015); [column(i,s*(.95+.42*k),.0-.18*k,2.0,2.5,.10,MB,'corinthian',cap=AU,n=14) for k in range(2)]; i.box(s*1.16-.42,s*1.16+.42,4.5,4.82,-.45,.24,MB,bevel=.02); obelisk(i,s*1.42,4.82,-.12,1.1,.26,MB); urn(i,s*.95,4.82,0,.6,AU)
            for k in range(3): 
                with i.at(s*(.62+.34*k),2.0,.12): i.lathe([(.07,0),(.07,.03),(.02,.06),(.025,.30),(.05,.34),(.05,.36)],8,'brass'); i.lathe([(.018,.36),(.018,.66)],6,'wax'); ellipsoid(i,0,.70,0,.011,.03,.011,'em_warm',n=6,k=4)
        i.prism(Polygon(arch_ring(-1.05,1.05,4.6,4.75,1.05,18)).difference(Polygon(arch_ring(-.78,.78,4.0,4.75,.78,18))),-.4,.22,MB,bevel=.03,smooth=30,back=MB); f=lambda a,v:np.column_stack([-.78*np.cos(a),np.asarray(v,float),-.62*np.sin(a)]); i.mapped(sbox(0,2.45,PI,4.75),f,'velvet#2F62A3',(PI/8,1.2),uvf=lambda a,v:np.column_stack([a*.78,-v]))
        statue(i,0,2.52,-.05,1.95,'plaster#E9E4D8',pose='open',seed=77); i.lathe([(.55,2.45),(.40,2.52),(0,2.53)],16,AU); 
        t=np.linspace(0,2*PI,33); i.tube(np.column_stack([.26*np.sin(t),4.36+.26*np.cos(t),np.full(33,-.02)]),.012,'em_soft',n=5,closed=False); shield(i,0,5.55,-.1,.6,.75,.14,AU)
        with i.lod(L0|L1): [i.prism([(math.sin(a-.05)*1.0,5.95+math.cos(a-.05)*1.0),(math.sin(a+.05)*1.0,5.95+math.cos(a+.05)*1.0),(math.sin(a)*(1.65 if k%2 else 1.35),5.95+math.cos(a)*(1.65 if k%2 else 1.35))],-.12,-.06,AU,back=AU) for k,a in enumerate(np.linspace(-1.5,1.5,15))]
def props(B):
    R_=np.random.RandomState(2)
    for r in range(23):
        z=-6.7-r*.98
        for s in(-1,1):
            for q in(0,1): B.prop('pew',s*(1.35+1.2+q*2.42),F0,z,PI)
    for s in(-1,1):
        for k in(0,2): B.prop('confessional',s*(XA-.72),F0,ZA-BAY*(k+1)+0.,-s*PI/2)
        for r in range(9): B.prop('pew',s*9.25,F0,-10.4-r*2.2,PI)
        for x in(-1.4,1.4): B.prop('candle_stand',s*9.33+x,F0,ZC+2.2,PI)
        for k in range(NB): z=ZA-BAY*(k+.5); B.prop('chandelier',s*(CX+.42)*0+s*3.1,8.6,z,0,drop=5.6); B.light(s*3.1,8.0,z,1500,(1,.80,.52),13,when='always'); B.light(s*9.33,8.2,z,650,(1,.82,.56),8,when='always')
        for x in(3.3,5.2): B.prop('plant_pot_c',s*x,F0+.45,ZS-1.3,0)
    for x in(-2.4,2.4): B.prop('candle_stand',x,F0+.45,ZQ+1.8,0)
    B.prop('table_restaurant_2',4.9,F0,-2.2,PI/2)
    B.light(0,F0+2.2,ZQ+.1,1400,(1,.86,.62),10,when='always',note='altar'); [B.light(5.0*math.cos(t),F0+1.2,ZP-5.0*math.sin(t),1300,(1,.72,.30),9,when='always',note='apse uplight') for t in(.4,1.2,1.94,2.74)]; B.light(0,F0+7.4,ZP-4.0,900,(1,.84,.55),7,when='always')
    for s in(-1,1): B.light(s*9.33,F0+3.2,ZC+1.8,500,(1,.78,.45),6,when='always',note='side chapel')
    for z in(-12.,-23.): B.light(0,VS+.4,z,900,(1,.84,.60),12,when='always',note='vault wash')
    for k in range(6): B.np(f'nave{k}',0,F0,-3.5-5.3*k,'path',links=[f'nave{k-1}'] if k else ['puerta'])
    for s,n in((-1,'l'),(1,'r')):
        for k in range(5): B.np(f'aisle_{n}{k}',s*8.2,F0,-10.5-6.2*k,'path',links=[f'aisle_{n}{k-1}'] if k else ['nave1'])
        B.np(f'chapel_{n}',s*10.1,F0,-34.9,'pray',yaw=PI,links=[f'aisle_{n}4'])
    for r in range(0,22,2):
        for s in(-1,1): B.np(f'pew{r}{"r" if s>0 else "l"}',s*(1.8+1.3*R_.randint(0,3)),F0+.45,-8.75-r*.98,'seat',yaw=PI)
    B.np('priest',0,F0+.6,-36.7,'priest',yaw=0,links=['nave5'])

if __name__=='__main__': build().finish(int_maxd=(32,75,150),dirt=.45)
