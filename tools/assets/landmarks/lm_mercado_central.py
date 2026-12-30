"""Mercado N.° 1 de Surquillo: neighbourhood market, reinforced concrete c. 1960.  Perimeter ring of street shops under a slab canopy, corner tower with the big sign,
hall with stalls under a low roof and an oval concrete shell on clerestory glazing carried by raking legs; mezzanine with food counters.  Facts looked up: OSM footprint
and oval roof outline, oval shell + raking legs + mint balconies, corner sign with tower, painted steel stalls.  Shops and stalls carry generic signs."""
from lm import *; from parts import *; from stalls import *; from rooms import *; from market import *
import shapely
from shapely import affinity
MINT='plaster#93C7B0'; CRM='plaster#EFE6D2'; RED='plaster#B8382A'; WHT='plaster#white'; CON='concrete_smooth#C9C6BE'; T5=5.6; HS=4.0; HR=6.55; HC=6.4; HP=7.0; MZY=3.5
SKY='plaster~A9CFE3'; BLU='plaster~4A7BA6'; HU=7.45      # newest paint seen (news photographs 2023-24): pale sky blue walls, steel blue drum, stripes and letters; HU = upper roof
SHOPC='2F62A3 B8382A E3B23C 2E7D6B D8752B 7A3E8C 3F6B4F C2456B 1E3A4C'.split()
def fixn(m,ref,n=1):
    for g in m.parts[-n:]:
        r=np.asarray(ref(g['p']) if callable(ref) else np.tile(ref,(len(g['p']),1)),float)
        if (g['n']*r).sum(1).mean()<0: g['n']=-g['n']; g['i']=g['i'][:,[0,2,1]]
def build():
    B=LM('mercado_central'); m,i=B.m,B.i; gs=lambda x,z:float(B.gh(np.array([x],float),np.array([z],float))[0]); m._solid='stone'; i._solid='stone'; rs=np.random.RandomState(7)
    F=Polygon([(-31.59,31.45),(8.64,31.62),(18.91,24.05),(34.89,-30.64),(8.89,-35.69),(-16.28,-37.43)]); HL=F.buffer(-T5,join_style=2); psi=-.2527; C0=np.array([-1.36,-2.73]); hw,hl=12.6,19.5; SP=np.array([(-4.37,3.66),(.64,-12.87)]); cs,sn=math.cos(psi),math.sin(psi)
    W=lambda X,Z:(C0[0]+X*cs+Z*sn,C0[1]-X*sn+Z*cs)                                                     # hall frame -> local plan (Z' to the front)
    def ov(s,n=48,a0=0.,close=True):
        t=np.linspace(0,2*PI,n+1)[:None if close else -1]+a0; e=.86; f=lambda v:np.sign(v)*np.abs(v)**e; X,Z=s*hw*f(np.cos(t)),s*hl*f(np.sin(t)); x,z=W(X,Z); return np.column_stack([x,z])
    OV=lambda s:Polygon(ov(s,48,close=False)); spine=lambda p:SP[0]+np.clip(((np.asarray(p,float)-SP[0])@(SP[1]-SP[0]))/((SP[1]-SP[0])@(SP[1]-SP[0])),0,1)[...,None]*(SP[1]-SP[0])
    def yp(p):
        """height of the shell above a plan point: ridge 13.7 m (+-0.8, three photographs), rim 8.9 m"""
        p=np.atleast_2d(np.asarray(p,float)); a=spine(p); d=np.linalg.norm(p-a,axis=1); u=(p-a)/np.maximum(d,1e-6)[:,None]; bd=OV(1.).exterior; e=np.array([LineString([tuple(q),tuple(q+w*30)]).intersection(bd).distance(Point(*q)) if OV(1.).contains(Point(*q)) else 0. for q,w in zip(p,u)]); t=np.where(d<1e-4,0,d/np.maximum(d+e,1e-6)); return 8.9+4.8*(1-np.clip(t,0,1)**1.9)
    hall_ref=lambda p:np.column_stack([C0[0]-p[:,0],0*p[:,1],C0[1]-p[:,2]])
    ca_,sa_=math.cos(-1.369479),math.sin(-1.369479)
    def A(*P): return [(ca_*(345+(x-537)/20.08-361.86)-sa_*(-385.9+(y-585)/19.84+371.45),sa_*(345+(x-537)/20.08-361.86)+ca_*(-385.9+(y-585)/19.84+371.45)) for x,y in P]
    AW=unary_union([Polygon(A(*q)).buffer(.6) for q in(((549,1335),(720,1340),(720,1382),(549,1372)),((818,1360),(1078,1375),(1078,1418),(818,1400)),((1095,1385),(1232,1395),(1232,1432),(1095,1425)),((1351,1415),(1413,1417),(1413,1448),(1351,1446)),((165,597),(195,597),(200,652),(172,652)),((222,937),(250,937),(262,1100),(232,1100)))])
    # ------------------------------------------------------------------ perimeter ring
    E=edges(ring_xz(F)); hq=[np.array(p) for p in np.asarray(orient(HL,1.).exterior.coords)[:-1]]; PASS=[]; SHOPS=[]; kshop=0
    for k,(a,b,L) in enumerate(E):
        a,b=np.array(a),np.array(b); u=(b-a)/L; nrm=np.array([-u[1],u[0]]); side='corner' if nrm[0]>.3 and nrm[1]>.3 else 'front' if nrm[1]>.9 else 'east' if nrm[0]>.9 else 'west' if nrm[0]<-.8 else 'back'
        pr_=sorted(((p-a)@u for p in hq if abs((p-a)@nrm+T5)<.05)); s0,s1=pr_[0],pr_[-1]                       # hall wall span along this edge
        n=max(1,round((s1-s0)/4.3)) if side!='corner' else 1; cw=(s1-s0)/n; cells=[[s0+j*cw,s0+(j+1)*cw,'shop'] for j in range(n)]
        if side=='corner': cells=[[s0+.7,s1-.7,'pass']]
        elif side=='front': cells[2][2]='pass'
        elif side=='east': cells[5][2]='pass'; cells[8][2]='shut'
        elif side=='west': [c.__setitem__(2,'blank') for c in cells]; cells[7][2]='pass'
        else: [c.__setitem__(2,'shut' if j%2 else 'blank') for j,c in enumerate(cells)]; cells[len(cells)//2][2]='pass' if L>25.5 and a[0]>20 else 'shut'
        ops=[]; up=[]
        for j,c in enumerate(cells):
            x0,x1,t=c; mid=a+u*(x0+x1)/2; g=gs(*(mid+nrm*.4)); c+=[g,None]
            if t=='pass': ops.append(opening(x0+.15,x1-.15,g-.3,HS-.1,0,'void',c=c))
            elif t in('shop','shut'): ops.append(opening(x0+.45,x1-.45,g+.06,3.25,0,'void',c=c))
            if side!='corner':
                up.append(opening(x0+.28,x1-.28,4.62,6.60,0,'void'))
        with m.face(a,b):
            ta,tb=(1.7 if side=='east' else 0.),(L-1.7 if side=='corner' else L); wall(m,L,HP,.30,SKY,ops+up,y0=-1.3,grid=2.0,outline=sbox(ta,-1.3,tb,HP)); m.box(ta-.02 if ta==0 else ta,tb+.02 if tb==L else tb,HP-.02,HP+.10,-.36,.08,BLU,solid=False)
            with m.nosolid():
                m.box(ta,tb,4.22,4.48,-.02,.08,BLU,skip='z'); m.box(ta,tb,6.72,HP-.02,-.02,.05,BLU,skip='z'); m.box(0,L,-1.3,.55+max(gs(*a),gs(*b))*0,0,.03,'terrazzo#8B8F88',skip='zyxX') if False else None
                for o in up:                                                                               # wide steel windows of the upper floor
                    a0_,b0_=o['x0'],o['x1']; m.panel((a0_,o['y0'],b0_,o['y1']),'glass_dark',-.20)
                    with m.lod(MID): [m.box(x-.03,x+.03,o['y0'],o['y1'],-.21,-.14,'metal_paint~3A4046') for x in np.linspace(a0_+.03,b0_-.03,5)]; m.box(a0_,b0_,5.92,5.98,-.21,-.14,'metal_paint~3A4046')
            if side in('front','east'):                                                                    # blue awnings where the 2022 aerial photo shows them (metres along the street)
                for j,c in enumerate(cells):
                    if c[2]!='shop': continue
                    ca,cb=c[0]+.18,c[1]-.18; q_=[Point(*(a+u*x+nrm*.7)) for x in(ca,(ca+cb)/2,cb)]
                    if sum(AW.contains(p_) for p_ in q_)<2: continue
                    with m.nosolid(): 
                        G=np.array([[(x,3.62,.04),(x,2.92,1.30),(x,2.66,1.32)] for x in np.linspace(ca,cb,2)]); 
                        for fl in(False,True): m.loft(G,'fabric~2B4C9C',flat=True,flip=fl)
                        [m.tube([(x,3.0,.04),(x,2.90,1.28)],.018,'metal_paint#lgrey',n=4) for x in(ca+.04,cb-.04)]
            for j,c in enumerate(cells):
                x0,x1,t,g,_=c; xm=(x0+x1)/2
                if t=='pass':
                    PASS.append((side,a+u*xm,a+u*xm-nrm*T5,x1-x0,g)); 
                    with m.solid('stone'):
                        for q,x in enumerate((x0+.0,x1)):                                                 # tiled side walls, floor ramp, ceiling
                            s=1 if q==0 else -1; m.quad(*[(x+s*.12,y,z) for y,z in(((-1.2,-T5),(-1.2,0),(HS,0),(HS,-T5)) if s<0 else ((-1.2,0),(-1.2,-T5),(HS,-T5),(HS,0)))],'w:wall_tile_subway',nu=3,nv=2)
                        m.quad((x0+.1,g,.0),(x1-.1,g,.0),(x1-.1,0,-T5),(x0+.1,0,-T5),'w:floor_concrete_polished',nu=3,nv=3); m.quad((x0+.1,HS-.1,-T5),(x1-.1,HS-.1,-T5),(x1-.1,HS-.1,-.3),(x0+.1,HS-.1,-.3),WHT,nu=2,nv=2); m.quad((x1+.1,g-.25,.9),(x0-.1,g-.25,.9),(x0-.1,g+.0,0),(x1+.1,g+.0,0),CON) if False else m.quad((x0-.1,g-.01,.9),(x1+.1,g-.01,.9),(x1+.1,g,0),(x0-.1,g,0),CON)
                    for x,s in((x0+.18,1),(x1-.18,-1)):                                                     # folded lattice gate
                        with m.nosolid(): [m.box(x+s*.05*q,x+s*(.05*q+.012),g+.05,HS-.2,-.32-.02*(q%2),-.29-.02*(q%2),'metal_paint#green',skip='yY') for q in range(9)]
                    lamp(m,xm,HS-.2,-2.8,1.6); B.light(*m.pt((xm,HS-.4,-2.8))[0],1600,(.93,.97,1.),8)
                elif t in('shop','shut'):
                    kshop+=1; col=SHOPC[(kshop*4)%len(SHOPC)]; g_=g+.06; opn=t=='shop' and kshop%4!=2; o=(x0+.45,x1-.45)
                    with fab(m,col),m.nosolid(): m.box(o[0]-.17,o[0],g_,3.42,0,.035,'plaster',skip='zy'); m.box(o[1],o[1]+.17,g_,3.42,0,.035,'plaster',skip='zy'); m.box(o[0]-.17,o[1]+.17,3.25,3.42,0,.036,'plaster',skip='zy')
                    sg=('s_lucho','s_puestito','s_yolita','s_perol','s_chacrita','s_andahua','s_nelly','s_pocha','s_batan','s_maruja','s_ande','s_comadre')
                    if t=='shop': art(m,sg[(kshop*5)%len(sg)],xm,3.72,.05,w=2.6,box_=.05,boxmat='metal_paint#dgrey')
                    if opn:
                        with m.nosolid(): m.box(o[0],o[1],3.02,3.25,-.27,-.05,'metal_paint#grey',skip='Y'); m.box(xm-.6,xm+.6,HS-.16,HS-.11,-2.1,-2.0,'em_cool',skip='Y')
                        z1=-T5+.12; P_=[(x0+.10,g_),(x1-.10,g_)]
                        with m.solid('ceramic'): m.quad((x0+.1,g_,-.0),(x1-.1,g_,-.0),(x1-.1,g_,z1),(x0+.1,g_,z1),('w:floor_tile_beige','w:floor_tile_checker','w:floor_terrazzo')[kshop%3],nu=2,nv=2)
                        ic=('plaster#F1EBDD','plaster#CFE3DC','plaster#F3E3B8','plaster#E9D3CC')[kshop%4]; m.quad((x0+.1,g_,-.3),(x0+.1,g_,z1),(x0+.1,HS,z1),(x0+.1,HS,-.3),ic,nu=2,nv=2); g0=m.parts[-1]; m.quad((x1-.1,g_,z1),(x1-.1,g_,-.3),(x1-.1,HS,-.3),(x1-.1,HS,z1),ic,nu=2,nv=2); m.quad((x0+.1,g_,z1),(x1-.1,g_,z1),(x1-.1,HS,z1),(x0+.1,HS,z1),ic,nu=2,nv=2); m.quad((x0+.1,HS-.1,z1),(x1-.1,HS-.1,z1),(x1-.1,HS-.1,-.3),(x0+.1,HS-.1,-.3),WHT); m.panel(sbox(x0+.1,g_,x1-.1,HS).difference(sbox(o[0],g_-.1,o[1],3.25)),ic,-.305,back=True)
                        fx=((('shelf_gondola_food',x0+.62,-1.9,PI/2),('shelf_gondola_drinks',x0+.62,-3.1,PI/2),('shelf_gondola',x0+.62,-4.3,PI/2),('fridge_display',x1-.9,z1+.45,0),('counter_shop',x1-1.05,-1.5,PI),('pos_terminal',x1-1.3,-1.5,0,1.1)),(('bakery_case',xm-.5,-1.3,0),('counter_shop',x1-.9,-1.3,0),('shelf_gondola',xm,z1+.5,0),('table_restaurant_4',x0+.75,-3.4,PI/2),('plastic_chair',x0+.75,-2.6,PI),('plastic_chair',x0+.75,-4.2,0)),(('counter_glass',xm-.6,-1.3,0),('counter_glass',xm+.6,-1.3,0),('shelf_gondola_clean',xm-1.,z1+.5,0),('shelf_gondola_pharmacy',xm+.1,z1+.5,0),('ph:cardboard_boxes',x1-.6,z1+.7,.2)),(('clothes_rack',x0+.55,-2.2,PI/2),('clothes_rack',x0+.55,-3.9,PI/2),('clothes_table',xm+.3,-2.4,0),('mannequin_f',x1-.6,-.9,0),('counter_shop',x1-1.0,z1+.9,0)))[kshop%4]
                        for q in fx: pr(B,m,q[0],q[1],g_+(q[4] if len(q)>4 else 0),q[2],q[3])
                        B.light(*m.pt((xm,HS-.5,-2.2))[0],1500,(1,.95,.86),6,when='always'); B.zones.append(dict(id=f'local_{kshop}',kind='room',poly=[[round(float(v),2) for v in m.pt((x,0,z))[0][[0,2]]] for x,z in((x0,0),(x1,0),(x1,z1),(x0,z1))],y=round(g_,2),h=round(HS-g_,2))); SHOPS.append(m.pt((xm,g_,-2.6))[0])
                    else:
                        m.panel((o[0],g_,o[1],3.25),'shutter#'+('7F8A8C','5E7F8F','8C7B5E','6F8F7A')[kshop%4],-.12,grid=None); m.box(xm-.12,xm+.12,g_+.02,g_+.10,-.12,-.08,'steel',solid=False)
        # hall side of the ring
        ha,hb=a+u*s0-nrm*T5,a+u*s1-nrm*T5; LH=s1-s0; holes=[sbox(LH-(c[1]-.12-s0),-1.4,LH-(c[0]+.12-s0),HS-.1) for c in cells if c[2]=='pass']
        with i.face(hb,ha):
            Q=sbox(0,-.05,LH,HC); hU=unary_union(holes) if holes else Polygon(); i.panel(Q.intersection(sbox(0,-1,LH,2.2)).difference(hU),'w:wall_tile_subway' if side!='back' else 'w:wall_tile_kitchen',0,grid=2.2); i.panel(Q.intersection(sbox(0,2.2,LH,HC)).difference(hU),CRM,0,grid=2.2); i.box(0,LH,2.2,2.28,0,.03,MINT,solid=False) if not holes else [i.box(p_.bounds[0],p_.bounds[2],2.2,2.28,0,.03,MINT,solid=False) for p_ in polys(sbox(0,2.2,LH,2.28).difference(hU))]
            i.prism(sbox(0,-.05,LH,HC).intersection(hU.buffer(.14,join_style=2)).difference(hU),0,.05,MINT,solid=False) if holes else None
            if side in('front','corner'):                                                                  # office windows over the entrance side (mint balcony band)
                i.box(0,LH,4.25,5.15,0,.75,MINT,bevel=.04,solid=False); 
                with i.nosolid(): [i.box(x-.9,x+.9,5.2,6.15,0,.02,'glass_win',skip='z') or i.box(x-.94,x+.94,5.62,5.68,0,.04,'metal_paint#white') for x in np.arange(1.6,LH-1,2.6)]
    # ------------------------------------------------------------------ floors, roofs, oval shell
    with i.solid('stone'): i.floor(HL.buffer(.02),0,'concrete_floor#A8A298',grid=2.6)
    sk=[]
    for X,Z in((-17.2,4),(-17.0,-6),(-16.5,13),(15.6,8),(15.8,-3),(15.2,-14),(-9,24.5),(4,25)): x,z=W(X,Z); q=affinity.rotate(sbox(x-.8,z-1.9,x+.8,z+1.9),-math.degrees(psi),origin=(x,z)); (sk.append(q) if HL.buffer(-1.).contains(q) and not OV(1.12).intersects(q) else None)
    SK=unary_union(sk); m.floor(F.buffer(-.3,join_style=2).difference(OV(.985)).difference(SK),HR,'w:roof_concrete_dusty',grid=3.2)
    with i.nosolid(): i.floor(HL.buffer(.02).difference(OV(.97)).difference(SK),HC,WHT,down=True,grid=2.8); i.floor(SK.buffer(.01),HC+.30,'em_day',down=True); [i.quad((*[p_[0],HC,p_[1]],),(q_[0],HC,q_[1]),(q_[0],HC+.3,q_[1]),(p_[0],HC+.3,p_[1]),WHT) for g in polys(SK) for p_,q_,_ in edges([tuple(v) for v in np.asarray(orient(g,-1.).exterior.coords)[:-1]])]
    for g in polys(SK):
        pass
        c_=g.centroid; B.light(c_.x,HC-.2,c_.y,1800,(.80,.90,1.),10,when='day',note='skylight')
    for a,b,L in edges([tuple(p) for p in np.asarray(orient(F.buffer(-.3,join_style=2),1.).exterior.coords)[:-1]]): m.quad((a[0],HR-.05,a[1]),(b[0],HR-.05,b[1]),(b[0],HP,b[1]),(a[0],HP,a[1]),CRM,nu=max(1,int(L/3)))
    UPR=Polygon(A((285,650),(270,555),(315,455),(450,383),(560,377),(1165,378),(1265,395),(1505,585),(1580,665),(1600,765),(1370,1300),(1250,1295),(560,1215),(480,1213),(385,1085),(335,870))).buffer(0); BM='concrete_worn~9C9488'; RFM='w:roof_concrete_dusty~8F877C'
    m.extrude(UPR.difference(OV(.985)),HR-.02,HU,BM,top=RFM,grid=3.2)
    bm=lambda *P,w=.17,h=.52:m.extrude(LineString(A(*P)).buffer(w,cap_style=2,join_style=2),HU-.02,HU+h,BM,solid=False)
    with m.nosolid():
        RV=[(338.6,-372.5),(341,-364.8),(347.5,-358.4),(355.5,-356),(378,-356.2),(385.3,-359.8),(389.8,-367),(390.4,-375.3),(387.8,-382.8),(382,-388),(375,-390.8),(359.2,-392.2),(351,-391.2),(343.5,-386.6),(339.2,-379.6)]; rv=[(ca_*(x-361.86)-sa_*(z+371.45),sa_*(x-361.86)+ca_*(z+371.45)) for x,z in RV]; m.extrude(Polygon(rv).buffer(.18,join_style=2).difference(Polygon(rv).buffer(-.18,join_style=2)),HU-.02,HU+.60,BM)
        for q in(((275,555),(435,682)),((315,455),(497,583)),((375,415),(512,562)),((445,385),(548,540)),((545,378),(618,490)),((285,648),(425,710)),((1395,645),(1515,600)),((1430,718),(1580,672)),((1455,795),(1598,765)),((462,1003),(385,1085),(557,1213),(592,1132)),((1200,1180),(1250,1290)),((1350,1105),(1430,1135),(1370,1300),(1250,1293)),((1410,1185),(1250,1288))): bm(*q)
        m.extrude(Polygon(A((1265,398),(1530,390),(1562,570),(1505,573))),HU+.35,HU+.42,'metal_paint#lgrey',top='corrugated~8E8A84')
    nA=56; ring=lambda s,y,n=nA:np.column_stack([ov(s,n)[:,0],np.full(n+1,y),ov(s,n)[:,1]])
    with m.nosolid(),i.nosolid():
        i.loft(np.array([ring(.97,HC),ring(.97,6.98)]),CON); fixn(i,hall_ref); m.loft(np.array([ring(.985,HR-.05),ring(.985,6.98)]),CON); fixn(m,lambda p:-hall_ref(p)); m.loft(np.array([ring(.985,6.98),ring(.945,6.98)]),CON); fixn(m,(0,1,0))
        bo=ov(1.,nA); ao=spine(bo); ts=(0,.16,.32,.48,.64,.78,.90,1.0); row=lambda t,dy=0.:np.column_stack([(ao+(bo-ao)*t)[:,0],np.full(nA+1,8.9+4.8*(1-t**1.9)+dy),(ao+(bo-ao)*t)[:,1]])
        m.loft(np.array([row(t) for t in ts]),'concrete_worn~D9D6C6',cu=True); fixn(m,(0,1,0))
        # ribs drawn on the shell: four across, five round each end, ridge beam (aerial photo 2022: pale green, blue in later street pictures)
        hx=(SP[1]-SP[0])/np.hypot(*(SP[1]-SP[0])); nx_=np.array([-hx[1],hx[0]]); RIB=[(SP[0]+(SP[1]-SP[0])*q,sg*nx_) for q in(0,1/3,2/3,1) for sg in(-1,1)]+[(SP[0],-hx*math.cos(a)+nx_*math.sin(a)) for a in np.radians((-60,-30,0,30,60))]+[(SP[1],hx*math.cos(a)+nx_*math.sin(a)) for a in np.radians((-60,-30,0,30,60))]; edge=OV(1.).exterior; RB=[]
        for a_,d_ in RIB: h_=LineString([tuple(a_),tuple(a_+d_*30)]).intersection(edge); b_=np.array([h_.x,h_.y]); RB.append((np.array(a_),b_))
        for a_,b_ in RB:
            d_=(b_-a_)/np.hypot(*(b_-a_)); n_=np.array([-d_[1],d_[0]]); G=np.array([[(*(a_+(b_-a_)*t+n_*w),8.9+4.8*(1-t**1.9)+h) for w,h in((-.17,-.03),(-.13,.10),(.13,.10),(.17,-.03))] for t in np.linspace(.02,1,12)])[:,:,[0,2,1]]; m.loft(G,'plaster~A9C2C6',flat=True); fixn(m,(0,1,0))
        m.tube([(SP[0][0],13.72,SP[0][1]),(SP[1][0],13.72,SP[1][1])],.42,'concrete_smooth~B9C4BE',n=10)
        off=np.asarray(OV(1.).buffer(2.75,quad_segs=8).exterior.coords); lr=LineString(off); ou=[]
        for p_,a_ in zip(bo,ao): d_=(p_-a_)/np.hypot(*(p_-a_)); h_=LineString([tuple(p_),tuple(p_+d_*9)]).intersection(lr); h_=h_ if h_.geom_type=='Point' else h_.geoms[0]; ou.append((h_.x,h_.y))
        ou=np.array(ou); O_=lambda y,q=ou:np.column_stack([q[:,0],np.full(nA+1,y),q[:,1]]); I_=lambda y:np.column_stack([bo[:,0],np.full(nA+1,y),bo[:,1]])
        m.loft(np.array([I_(8.92),O_(8.70)]),'pavers~9D9286'); fixn(m,(0,1,0)); m.loft(np.array([O_(8.72),O_(8.36)]),BLU); fixn(m,lambda p:-hall_ref(p)); m.loft(np.array([O_(8.36),I_(8.52)]),SKY); fixn(m,(0,-1,0))
        i.loft(np.array([row(t,-.18) for t in ts[:-1]+(.985,)]),WHT,cu=True); fixn(i,(0,-1,0))
        with m.lod(ALL): m.loft(np.array([row(t,-.18) for t in(.78,.90,1.0)]),WHT,cu=True); fixn(m,(0,-1,0))
        gy_=8.62
        m.loft(np.array([ring(.95,6.98,44),ring(.95,9.02,44)]),'glass'); q=ov(.95,44,close=False); qa=ov(.95,44)
        with m.lod(MID): [m.tube([(x,6.98,z),(x,9.05,z)],.035,'metal_paint#white',n=4,cap=False) for x,z in q]
        m.tube([(x,8.1,z) for x,z in q],.028,'metal_paint#white',n=4,closed=True)
        for k in range(18):                                                                              # radial ribs under the shell
            t=ov(1.,18,a0=.0,close=False)[k]; d=t-C0; L=np.hypot(*d); d/=L; tn=np.array([-d[1],d[0]]); G=[]
            for s in(.16,.4,.62,.82,1.0): p=C0+(t-C0)*s; y=float(yp(p)[0])-.17; dp=.20+.22*s; G.append([(*(p-tn*.10),y),(*(p-tn*.10),y-dp),(*(p+tn*.10),y-dp),(*(p+tn*.10),y)])
            G=np.array(G)[:,:,[0,2,1]]; i.loft(G,CON,flat=True); g=i.parts[-1]; r=g['p']-np.array([C0[0]+d[0]*L*.5,float(yp(C0+(t-C0)*.5)[0])-.10,C0[1]+d[1]*L*.5]); lat=r-np.outer(r@np.array([d[0],0,d[1]]),[d[0],0,d[1]]); 
            if (g['n']*lat).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        with i.at(C0[0],0,C0[1]): i.lathe([(0,13.0),(1.9,13.0),(2.1,13.1),(2.1,13.35)],24,CON)
    legs=[]; LEG=[]
    for k in range(8):                                                                                   # raking legs
        t=PI/8+k*PI/4; o=ov(1.,8,a0=PI/8,close=False)[k]; d=o-C0; L=np.hypot(*d); d/=L; tn=np.array([-d[1],d[0]]); p0,p1=C0+(o-C0)*.63,C0+(o-C0)*.925; y1=float(yp(p1)[0])-.1; sec=lambda p,y,a_,b_:[(*(p+tn*sa*a_+d*sb*b_),y) for sa,sb in((-1,-1),(1,-1),(1,1),(-1,1))]; A_,B_=[np.array(v)[:,[0,2,1]] for v in(sec(p0,-.05,.60,.24),sec(p1,y1,.27,.20))]; cen=(A_.mean(0)+B_.mean(0))/2
        for q in range(4): r=(q+1)%4; i.quad(A_[q],A_[r],B_[r],B_[q],'plaster#EDEAE0',nu=1,nv=4); fixn(i,lambda p:p.mean(0)-cen+0*p)
        pl=Polygon([tuple(p0+tn*sa*.85+d*sb*.5) for sa,sb in((-1,-1),(1,-1),(1,1),(-1,1))]); i.extrude(pl,0,.32,MINT,bevel=.03); legs.append(pl.buffer(.1)); LEG.append(o)
    cols=[tuple(p) for p in ov(1.15,14,a0=PI/14,close=False)]
    for x,z in cols:
        i.cyl(x,z,.13,0,HC,'metal_paint#white',n=12,cap=False); d=np.array([x,z])-C0; d/=np.hypot(*d); hit=LineString([(x,z),(x+d[0]*40,z+d[1]*40)]).intersection(HL.exterior); far=math.dist((x,z),(hit.x,hit.y)) if hit.geom_type=='Point' else 8
        with i.at(x,0,z,yaw=math.atan2(d[0],d[1])): i.box(-.11,.11,HC-.40,HC,-1.75,far,WHT,skip='YzZ',solid=False)
    # ------------------------------------------------------------------ mezzanine
    BL=LineString([(47,-28.3),(8.89,-35.69),(-29,-38.3)]).buffer(T5+7.0,cap_style=2,join_style=2); MZ=HL.intersection(BL); u=np.array([.2805,-.9599]); wpt=np.array([18.91,24.05])+np.array([-u[1],u[0]])*-1*0; inn=np.array([-.9599,-.2805]); base=np.array([18.91,24.05])+inn*(T5+1.05); ln=LineString([tuple(base),tuple(base+u*70)]).intersection(MZ); s0=np.array(ln.coords[0]); 
    if math.dist(s0,base)>math.dist(ln.coords[-1],base): s0=np.array(ln.coords[-1])
    nst=20; run=.28; foot=s0-u*nst*run; syaw=math.atan2(-u[0],-u[1]); stp=Polygon([tuple(foot+inn*w_+u*l_) for w_,l_ in((-1.0,-1.3),(1.0,-1.3),(1.0,nst*run),(-1.0,nst*run))])
    with i.at(foot[0],0,foot[1],yaw=syaw): i.stairs(1.7,nst,MZY/nst,run,'terrazzo#A9A69C',side=MINT); railing(i,[(-.82,.0,0),(-.82,MZY,-nst*run)],h=.95,every=1.4,mat='metal_paint#green',rails=(.35,.65)) if True else None
    i.floor(MZ.buffer(.02),MZY,'w:floor_terrazzo',grid=2.4); i.floor(MZ,MZY-.30,WHT,down=True,grid=2.6,solid=False); fr=MZ.exterior.difference(HL.exterior.buffer(.12)); fr=fr if fr.geom_type=='LineString' else max(fr.geoms,key=lambda g:g.length); gap=Polygon([tuple(s0+inn*w_+u*l_) for w_,l_ in((-1.1,-1),(.95,-1),(.95,1),(-1.1,1))]); fr2=fr.difference(gap); fr2=fr2 if fr2.geom_type=='LineString' else max(fr2.geoms,key=lambda g:g.length)
    fc=[tuple(p) for p in fr.coords]; ins=np.array(MZ.centroid.coords[0])
    for (pts,y0,y1,mt,sol) in((fc,MZY-.42,MZY+.0,MINT,False),([tuple(p) for p in fr2.coords],MZY-.0,MZY+1.0,MINT,True)):
        for p_,q_ in zip(pts[:-1],pts[1:]):
            p_,q_=np.array(p_),np.array(q_); L=math.dist(p_,q_); nn=np.array([-(q_-p_)[1],(q_-p_)[0]])/L; s=1 if (ins-p_)@nn<0 else -1; pa,pb=(p_,q_) if s>0 else (q_,p_)
            with i.face(tuple(pa),tuple(pb)): i.box(0,L,y0,y1,-.14,0,mt,solid=sol,skip='xX'); i.box(0,L,y1-.03,y1+.05,-.18,.04,WHT,solid=False,bevel=.012) if sol else None
    for t in np.linspace(.06,.94,6): p=fr.interpolate(t,normalized=True); q=np.array([p.x,p.y])+(ins-np.array([p.x,p.y]))/np.hypot(*(ins-np.array([p.x,p.y])))*.6; i.cyl(q[0],q[1],.17,0,MZY-.3,'plaster#EDEAE0',n=12,cap=False); cols.append(tuple(q))
    # ------------------------------------------------------------------ stalls
    occ=[l for l in legs]+[Point(c).buffer(.22) for c in cols]+[stp]; HLb=HL.buffer(.05); cnt={}; num=[0]
    plaza=OV(.60); cor=unary_union([LineString([tuple(q),tuple(C0)]).buffer(1.75 if s!='corner' else 2.6,cap_style=2) for s,p,q,w_,g in PASS]).union(LineString([tuple(foot-u*1.2),tuple(foot-u*1.2+inn*9),tuple(C0)]).buffer(1.1)); walk=HL.buffer(-.0)
    TY=dict(fruit=(st_fruit,['s_pocha']),veg=(st_veg,['s_chacrita']),sacks=(st_sacks,['s_batan','s_comadre']),papa=(lambda *a,**k:st_sacks(*a,spices=False,**k),['s_ande']),groc=(st_groc,['s_lucho']),meat=(st_meat,['s_novillo']),pollo=(lambda *a,**k:st_meat(*a,kind='pollo',**k),['s_jacinto']),fish=(st_fish,['s_caballa']),cheese=(st_cheese,['s_andahua']),flor=(st_flowers,['s_maruja']),food=(st_food,['s_nelly']),cake=(st_cake,['s_yolita']),house=(st_house,['s_perol']),cloth=(st_cloth,['s_puestito']))
    def place(ty,x,z,yaw,w,d,y=0.,front=.15,chk=True):
        c_,s_=math.cos(yaw),math.sin(yaw); R=Polygon([(x+a_*c_+b_*s_,z-a_*s_+b_*c_) for a_,b_ in((-w/2,front),(w/2,front),(w/2,-d),(-w/2,-d))])
        if chk and (not HLb.contains(R) or any(R.intersects(o) for o in occ if y<1)): return False
        if y<1: occ.append(R.buffer(-.04))
        num[0]+=1; k=cnt.get(ty,0); cnt[ty]=k+1; fn,sg=TY[ty]; sign=sg[k] if k<len(sg) else (SHOPC[(k*5+len(ty))%len(SHOPC)],f'{num[0]:02d}')
        with i.at(x,y,z,yaw=yaw): fn(B,i,w,d,k*3+len(ty),sign=sign)
        if num[0]%2: B.light(x+.9*s_,y+2.25,z+.9*c_,1100,(.95,.97,1.),5.5,when='always')
        return True
    seqW=dict(west=['meat','meat','pollo','meat','fish','fish','pollo','fish','meat','fish','pollo','meat','fish','meat','pollo'],back=['food','pollo','food','food','meat','food','food','fish','food','food'],east=['groc','sacks','cheese','groc','house','cake','groc','sacks','house','cloth','groc','cheese'],front=['flor','groc','cake','flor','cloth','house','flor','groc'],corner=['flor','cake'])
    for k,(a,b,L) in enumerate(E):                                                                       # along the hall walls
        a,b=np.array(a),np.array(b); u_=(b-a)/L; nrm=np.array([-u_[1],u_[0]]); side='corner' if nrm[0]>.3 and nrm[1]>.3 else 'front' if nrm[1]>.9 else 'east' if nrm[0]>.9 else 'west' if nrm[0]<-.8 else 'back'; pr_=sorted(((p-a)@u_ for p in hq if abs((p-a)@nrm+T5)<.05)); s0_,s1_=pr_[0]+.1,pr_[-1]-.1; w,d=2.86,2.35; n=int((s1_-s0_)/w); off=(s1_-s0_-n*w)/2; pc=[(p@u_-a@u_,w_) for s,p,q,w_,g in PASS if s==side and abs((p-a)@nrm)<.1]; j=0
        for q in range(n):
            t=s0_+off+(q+.5)*w
            if any(abs(t-c)<w_/2+w/2+.35 for c,w_ in pc): continue
            p=a+u_*t-nrm*(T5+.04+d); ok=place(seqW[side][j%len(seqW[side])],p[0],p[1],math.atan2(-nrm[0],-nrm[1]),w-.03,d); j+=ok
            if side=='back': 
                p=a+u_*t-nrm*(T5+.04+2.6); inside=MZ.buffer(.1).contains(Point(p)); (place('food',p[0],p[1],math.atan2(-nrm[0],-nrm[1]),w-.03,2.6,y=MZY,chk=False) if inside and q%1==0 and HLb.contains(Point(p).buffer(1.2)) else None)
    isl=['fruit','fruit','veg','fruit','papa','veg','fruit','sacks','veg','fruit','cheese','groc','veg','papa','fruit','sacks','cloth','house']; j=0; d=1.78; w=2.8
    inner=HL.buffer(-(2.4+1.9))
    for X in(-15.4,-9.4,-3.2,3.2,9.4,15.4):
        for Z in np.arange(-24,25,2.84):
            Zs=Z+(0 if int((Z+24)/2.84)%4 else 0); g=int((Z+24)/2.84)
            if g%5==4: continue                                                                             # cross aisles
            for s in(1,-1):
                x,z=W(X+s*d,Zs); yaw=psi+s*PI/2; c_,s_=math.cos(yaw),math.sin(yaw); R=Polygon([(x+a_*c_+b_*s_,z-a_*s_+b_*c_) for a_,b_ in((-w/2,.25),(w/2,.25),(w/2,-d),(-w/2,-d))])
                if not inner.contains(R) or R.intersects(plaza) or R.intersects(cor): continue
                j+=place(isl[j%len(isl)],x,z,yaw,w,d)
    # round juice bar in the middle of the oval, tables around
    with i.at(C0[0],0,C0[1]):
        i.lathe([(1.95,.08),(1.95,1.0)],24,'w:tile_mosaic_small'); i.lathe([(2.2,.98),(2.2,1.03),(1.50,1.03),(1.50,.98)],24,'stone_white'); i.lathe([(1.52,1.0),(1.52,0)],24,'plaster#white'); i.cyl(0,0,.16,0,3.0,'metal_paint#white',n=10,cap=False); i.lathe([(.55,0),(.55,.9),(0,.9)],14,'steel')
        with i.nosolid():
            for k in range(16): 
                a0,a1=k*PI/8,(k+1)*PI/8
                with fab(i,'F4F1EA' if k%2 else 'C8322B'): i.lathe([(2.75,2.30),(2.75,2.52),(.25,3.15)],1,'fabric',a0=a0,a1=a1); i.lathe([(.25,3.14),(2.74,2.51),(2.74,2.30)],1,'fabric',a0=a0,a1=a1)
            for k in range(8): a_=k*PI/4+PI/8; i.tube([(2.05*math.sin(a_),1.0,2.05*math.cos(a_)),(2.05*math.sin(a_),2.66,2.05*math.cos(a_))],.025,'metal_paint#white',n=6)
            for k in range(4):
                with i.at(0,0,0,yaw=k*PI/2): art(i,'s_rosita',0,2.40,2.80,w=2.1)
            i.lathe([(1.35,2.60),(1.35,2.56)],16,'em_warm')
        for k in range(12): a_=k*PI/6; pr(B,i,'ph:bar_stool_b',2.55*math.sin(a_),0,2.55*math.cos(a_),a_)
        for k in range(4): a_=k*PI/2+.4; pr(B,i,'blender_mixer',1.75*math.sin(a_),1.03,1.75*math.cos(a_),a_+PI); pr(B,i,'ph:crate_'+('apples','pears','lemons','pomegranates')[k],1.75*math.sin(a_+.6),1.03,1.75*math.cos(a_+.6),a_+.6)
    B.light(C0[0],2.5,C0[1],1800,(1,.85,.62),7,when='always')
    for k in range(10):
        X,Z=(-3.9,3.9)[k%2],(-9.6,-6.0,5.2,8.8,12.)[k//2]*1.; x,z=W(X,Z); 
        if not OV(.60).contains(Point(x,z).buffer(.9)) or any(Point(x,z).buffer(1.1).intersects(o) for o in occ): continue
        B.prop('table_restaurant_4',x,0,z,psi+PI/2); [B.prop('plastic_chair',*[v for v in(W(X+dx,Z+dz)[0],0,W(X+dx,Z+dz)[1])],psi+(PI if dz>0 else 0)) for dx in(-.3,.3) for dz in(-.75,.75)]
    for t in np.linspace(.12,.80,5): 
        p=fr.interpolate(t,normalized=True); q=np.array([p.x,p.y]); v=(ins-q)/np.hypot(*(ins-q)); q=q+v*1.7; B.prop('table_restaurant_4',q[0],MZY,q[1],psi); [B.prop('plastic_chair',q[0]+s*.75*cs*0+s*.8*sn,MZY,q[1]+s*.8*cs,psi+(PI if s>0 else 0)) for s in(-1,1)]
    # paper pennants between the legs, boxes and sacks at the island ends
    tops=[tuple(C0+(o-C0)*.86) for o in LEG]
    for k in range(8):                                                                                   # pennants
        a_,b_=np.array(tops[k]),np.array(tops[(k+1)%8]); n=int(math.dist(a_,b_)/.36); ya=6.55; 
        with i.nosolid(),i.lod(L0|L1):
            rope(i,(a_[0],ya,a_[1]),(b_[0],ya,b_[1]),.55,.005,'plastic_black',n=3,k=10); q=(b_-a_)/np.hypot(*(b_-a_))
            for j in range(n):
                t=(j+.5)/n; p=a_+(b_-a_)*t; y=ya-4*.55*t*(1-t); 
                with fab(i,('C8322B','F4F1EA','E3B23C','2E7D6B')[j%4]): i.add([(p[0]-q[0]*.13,y,p[1]-q[1]*.13),(p[0]+q[0]*.13,y,p[1]+q[1]*.13),(p[0],y-.34,p[1])],np.tile([-q[1],0,q[0]],(3,1)),[(0,0),(.26,0),(.13,.34)],[(0,2,1),(0,1,2)],'fabric')
    for k,g in enumerate(occ[len(legs)+len(cols)+1:]):
        if k%3==1:
            c_=np.array(g.centroid.coords[0]); q=np.array(g.exterior.coords)[:4]; e=(q[1]+q[2])/2; e=e+(e-c_)/np.hypot(*(e-c_))*.34
            if HL.buffer(-.3).contains(Point(e)) and not any(Point(e).buffer(.25).intersects(o) for o in occ) and not cor.intersects(Point(e)): B.prop(('cardboard_box','ph:crate_plastic_b','ph:cardboard_boxes','ph:crate_wood_long','ph:crate_plastic_a','trash_can')[(k//3)%6],e[0],0,e[1],k*1.3)
    # shrine by the front passage
    sp=[q for s,p,q,w_,g in PASS if s=='corner'][0]; f=C0-sp; f=f/np.hypot(*f); tq=np.array([-f[1],f[0]]); q=sp+f*3.2+tq*3.9
    if HL.contains(Point(q).buffer(.6)):
        with i.at(q[0],0,q[1],yaw=math.atan2(f[0],f[1])):
            i.box(-.45,.45,0,.95,-.35,.35,'w:wall_tile_blue'); i.box(-.5,.5,.95,1.0,-.4,.4,'stone_white')
            with i.nosolid():
                statue(i,0,1.0,-.05,.62,'plaster#EFE6D2',pose='pray',base=False,res=.6); [i.box(x-.012,x+.012,1.0,1.92,z-.012,z+.012,'brass') for x in(-.42,.42) for z in(-.32,.32)]; i.box(-.46,.46,1.92,1.97,-.36,.36,'brass'); i.quad((-.42,1.,.32),(.42,1.,.32),(.42,1.92,.32),(-.42,1.92,.32),'glass'); bulbs(i,(-.42,1.95,.36),(.42,1.95,.36),.10,n=9,r=.014,mat='em_aji')
                for s in(-1,1): bucket(i,s*.62,.15,.10,.22,'F4F1EA'); bunch(i,s*.62,.16,.15,.12,.34,('E3477A','F6F2EA')[s>0],seed=5+s)
        B.light(q[0]+f[0]*.8,1.8,q[1]+f[1]*.8,350,(1,.70,.35),3.5,when='always')
    for k,o in enumerate(ov(.42,6,a0=.3,close=False)): 
        x,z=o; i.tube([(x,float(yp((x,z))[0])-.5,z),(x,6.1,z)],.012,'plastic_black',n=4); 
        with i.at(x,5.75,z),i.nosolid(): i.lathe([(.30,0),(.24,.22),(.07,.36)],14,'metal_paint#green'); i.lathe([(.07,.35),(.23,.21),(.29,.0)],14,'metal_paint#white'); i.lathe([(.001,.06),(.11,.12),(.0,.2)],8,'em_cool') if False else ellipsoid(i,0,.12,0,.10,.10,.10,'em_cool',n=8,k=5)
        B.light(x,5.6,z,5200,(.93,.97,1.),14,when='night')
    # ------------------------------------------------------------------ corner tower and sign
    ca=[(a,b,L) for a,b,L in E if (b[1]-a[1])<-2 and abs(b[0]-a[0])>2 and L<15][0]; a,b,L=ca
    with m.face(a,b):
        pass
    DC=Point(8.1,30.09); DR=DC.buffer(3.0,quad_segs=12); DO=DR.difference(F.buffer(-.02)); hole=DC.buffer(2.78,quad_segs=12)
    for y0_,y1_,mt in((-1.3,2.9,SKY),(2.9,HR,BLU)): m.extrude(DO,y0_,y1_,mt,cap=False)
    m.extrude(DR.difference(hole),HR-.05,12.5,BLU); m.floor(hole,11.4,RFM)                       # open drum, top 12.5 +-0.6 m, inside not known (stairs)
    dw=math.atan2(-.35,.94)                                                                       # ribbed fin with the clock box, street side
    with m.at(8.1,0,30.09,yaw=dw):
        m.box(-.42,.42,-1.3,12.9,2.90,3.22,'concrete_worn~A8A9A6',bevel=.04); [m.box(x-.05,x+.05,.2,12.95,3.20,3.32,'concrete_smooth~B9BAB6') for x in(-.27,0,.27)]
        m.box(-.95,.95,9.35,10.75,3.18,3.62,'concrete_smooth~B4B8BA',bevel=.05)
        with m.nosolid(): m.prism(Polygon(circle(0,10.05,.55,24)),3.60,3.68,'metal_paint~6B7076',front='plaster~D9DAD6',smooth=30); [m.panel(Polygon([(-w,10.05-.08),(w,10.05-.08),(w*.6,10.05+l_),(-w*.6,10.05+l_)]),'plastic_black',3.69) for w,l_ in((.03,.40),)]; m.panel((0,10.02,.30,10.08),'plastic_black',3.69)
    e2=[(a_,b_,L_) for a_,b_,L_ in E if b_[1]<a_[1]-20][0]; A0,B0=np.array(a),np.array(b); u1=(B0-A0)/L; u2=(np.array(e2[1])-np.array(e2[0]))/e2[2]; c1,c2=B0-u1*1.7,B0+u2*1.7; ou_=(u1-u2)/np.hypot(*(u1-u2)); K0=B0; bz=[tuple((1-t)**2*c1+2*t*(1-t)*K0+t*t*c2) for t in np.linspace(0,1,9)]; PTH=LineString([tuple(A0+u1*1.6)]+bz+[tuple(B0+u2*4.2)]); n1=np.array([-u1[1],u1[0]])
    skin=lambda y0_,y1_,w,mt,q=PTH:m.extrude(q.buffer(w,cap_style=2,join_style=1),y0_,y1_,mt,solid=False)
    lo_=LineString([PTH.interpolate(t) for t in np.linspace(float(PTH.project(Point(*(B0-u1*2.35)))),PTH.length-.15,14)]); m.extrude(lo_.buffer(.13,cap_style=2,join_style=1),-1.3,4.06,SKY)
    skin(4.05,8.3,.16,SKY); skin(4.05,4.42,.18,BLU); skin(7.20,7.66,.19,BLU); skin(8.22,8.36,.22,SKY)
    ds=float(PTH.project(Point(*(A0+u1*3.7)))); skin(4.42,7.66,.19,BLU,LineString([PTH.interpolate(ds),PTH.interpolate(ds+.42)]))
    with m.nosolid():                                                                             # rounded canopy over the entrance, 4.3 m
        P0=A0+u1*2.6; CN=[tuple(P0+u1*x+n1*(.1+1.9*math.sin(math.acos(max(-1,min(1,(x-3.3)/3.3))))**.55)) for x in np.linspace(0,6.6,25)]; CP=Polygon(CN+[tuple(P0+u1*6.6),tuple(P0)]).buffer(0); m.extrude(CP,4.08,4.34,BLU,top=RFM,bevel=.03)
    with m.face(a,b):
        text3d(m,'MERCADO','ArchivoBlack',(4.45+L-1.75)/2,5.85,1.12,.12,BLU,.17,maxw=L-6.2)
    with m.face(e2[0],e2[1]): text3d(m,'1','ArchivoBlack',2.15,5.85,1.05,.12,BLU,.17,maxw=1.)
    with m.face(a,b):
        for x in np.linspace(2.4,L-1.5,4): m.box(x-.3,x+.3,3.98,4.02,1.2,1.5,'em_soft',solid=False)
        for x in(3.2,L-2.6): B.light(*m.pt((x,3.8,1.5))[0],2200,(1,.86,.62),9); B.light(*m.pt((x,8.6,4.2))[0],2600,(1,.92,.78),8,'spot',dir=[round(float(v),3) for v in (m.M[:3,:3]@np.array([0,-.72,-.69]))],cone=75,note='sign wash')
    for x,z in((-26,33.0),(-13,33.0),(0,33.0),(20.5,12),(24.5,-2),(28.6,-16)): B.light(x,3.9+gs(x,z)*0,z,1700,(1,.88,.66),9)
    # street life
    for id,x,z,y in(('cart_fruit',13.2,35.6,.6),('umbrella_patio',21.9,20.4,0),('umbrella_patio',24.6,11.2,0),('umbrella_patio',30.8,-10.0,0),('dumpster',22.0,-37.6,2.9),('trash_bags',24.6,-37.4,1.),('ph:cardboard_boxes',19.4,-37.0,.4),('storage_cart' if False else 'ph:storage_cart',16.5,-37.6,.3),('kiosk_newspaper',-22.5,34.8,0)): B.prop(id,x,gs(x,z),z,y)
    for k,(x,z) in enumerate(((21.9,20.4),(24.6,11.2),(30.8,-10.))): g=gs(x,z); [B.prop(q,x+dx,g,z+dz,.3*k) for q,dx,dz in(('ph:crate_wood_long',-.6,0),('ph:crate_'+CR[k*2],-.8,.7),('ph:crate_'+CR[k*2+3],.7,.5),('ph:stool_wood',.5,-.6))]
    # roof clutter
    for id,x,z in(('water_tank_black',-22,10),('water_tank_black',-20.4,9.6),('ac_roof',18,6),('ac_roof',19.2,1),('vent_turbine',-18,-22),('vent_turbine',21,-20),('satellite_dish',-24,22),('ac_roof',-3,27.5)): B.prop(id,x,HU if UPR.contains(Point(x,z)) else HR,z,psi)
    B.zones.append(dict(id='hall',kind='room',poly=[[round(float(x),2),round(float(z),2)] for x,z in np.asarray(HL.exterior.coords)[:-1]],y=0,h=13.)); B.zones.append(dict(id='mezzanine',kind='room',poly=[[round(float(x),2),round(float(z),2)] for x,z in np.asarray(MZ.exterior.coords)[:-1]],y=MZY,h=2.9))
    B.cut(F.buffer(-.10)); c=C0
    B.np('centro',c[0]+3.2,0,c[1]+3.5,'path')
    for k,(s,p,q,w_,g) in enumerate(PASS): f=(p-q)/np.hypot(*(p-q)); o=p+f*2.2; B.np(f'calle_{s}_{k}',o[0],gs(*o),o[1],'entrance',links=[f'puerta_{s}_{k}']); B.np(f'puerta_{s}_{k}',p[0]-f[0]*T5/2,g/2,p[1]-f[1]*T5/2,'path',links=['centro'])
    p=foot-u*.9; B.np('escalera',p[0],0,p[1],'stairs',links=['centro']); p=s0+u*1.2; B.np('mezzanine',p[0],MZY,p[1],'path',links=['escalera']); q=W(-5.5,-14.); B.np('pasillo',q[0],0,q[1],'path',links=['centro'])
    X_=lambda X,Z,y:(W(X,Z)[0],y,W(X,Z)[1])
    B.cam('corner',(27,1.75,43),(12,4.4,24),62); B.cam('street',(36,1.8,2),(20,3,16),70); B.cam('aerial',(38,34,52),(0,2,-4),56); B.cam('hall',X_(1.5,19.0,1.65),X_(-1,-6,2.9),78,int=1,ev=1.3); B.cam('oval',X_(-5.8,-8.6,1.65),X_(3,8,4.3),84,int=1,ev=1.3); B.cam('mezz',X_(3,-20.5,MZY+1.65),X_(-1,8,2.6),82,int=1,ev=1.3); B.cam('aisle',X_(12.4,10,1.6),X_(12.0,-12,1.3),74,int=1,ev=1.4); B.cam('west',X_(-12.4,-10,1.6),X_(-13.4,12,1.4),74,int=1,ev=1.4)
    B.sun=[48,250]; B.notes='Mercado N.° 1 de Surquillo; roofs, drum and sign wall from the 2022 aerial photo and street photographs (heights +-0.2 to 0.8 m); inside a reconstruction, shops and stalls carry generic signs, not real tenants.'; print('stalls',num[0],cnt); return B
if __name__=='__main__': build().finish(rays=26,dist=4.,lods=((1,None),(2,(.4,.02)),(4,(.13,.2))),maxd=(45,130,None),int_lods=((1,None),(2,(.35,.02)),(4,(.12,.12))),int_maxd=(16,40,140),dirt=.8)
