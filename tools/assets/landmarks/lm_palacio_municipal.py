"""Town hall on the corner of the park, on the official survey outline with facade positions and heights read from photographs that were
solved as cameras against that outline (+-0.3 m): stone corner portal, clock tower, balcony + arcade towards the park, long front on Av. Larco with side portal, roofs, courts, tents."""
from lm import *; from parts import *
import shapely
YL,WH,ST,FZ,WD,BL='stucco~E1DBC9','stucco~ECEAE3','stone_ashlar~8A857D','stucco~CFCABB','wood_paint~54301F','wood_paint~5E2C20'
A_,E_,C_,D_=(-44.14,32.43),(-63.55,22.32),(-73.58,41.57),(-61.74,47.72); SW,ES,EN=(-58.37,82.42),(-40.85,83.49),(-38.35,42.67); PS,PN=(-36.99,39.41),(-39.91,33.84); H=13.0; FB=11.42
ARC=tuple(11.04+1.41*k for k in range(-3,4)); AS=11.24; DY=.17      # arcade centres and spring height; the balcony floor lies DY above the first drawing
def dirs(a,b): a,b=np.array(a,float),np.array(b,float); L=np.hypot(*(b-a)); d=(b-a)/L; return a,d,np.array([-d[1],d[0]]),L
def at_(f,s,o=0.): a,d,n,L=f; return tuple(a+d*s+n*o)
def sq(m,x,y,z,p,mat=WH,yaw=0.):
    """square-plan turned piece, p = [(half width, height)]"""
    with m.nosolid(),m.at(x,y,z,yaw=yaw+PI/4): m.lathe([(r*1.41421,v) for r,v in p],4,mat,flat=True)
def fin(m,x,y,z,k=1.,mat=WH,yaw=0.): sq(m,x,y,z,[(.40*k,0),(.40*k,.20*k),(.31*k,.29*k),(.235*k,.55*k),(.20*k,.92*k),(.29*k,1.0*k),(.29*k,1.20*k),(.20*k,1.28*k),(0,1.31*k)],mat,yaw)
def brk(m,x0,x1,y1=12.95,pr=.20,dx=(1,1)):
    """bracket pilaster of the top floor: panel on a stepped console; dx 0 = no step on that side (wraps a corner)"""
    w=x1-x0; a,b=dx
    with m.nosolid():
        m.box(x0,x1,11.40,y1,0,pr,WH,bevel=.015,skip='z'); m.box(x0-.06*a,x1+.06*b,11.23,11.40,0,pr+.08,WH,bevel=.02,skip='z'); m.box(x0+.02*a,x1-.02*b,11.07,11.23,0,pr+.02,WH,bevel=.02,skip='z')
        with m.lod(MID): m.prism(sbox(x0+.15,11.58,x1-.15,y1-.16),pr,pr+.035,WH,bevel=.014); m.box(x0+w*.14*a,x1-w*.14*b,10.93,11.07,0,pr*.72,WH,bevel=.02,skip='z'); m.box(x0+w*.30*a,x1-w*.30*b,10.82,10.93,0,pr*.42,WH,bevel=.015,skip='z')
def frieze(m,a,b,wins=(),arc=None,shields=(),seed=1):
    """textured ochre frieze between two brackets with the white moulding below that jumps over the windows (x0,x1,top)"""
    P=sbox(a,FB,b,12.95); q=[(a,FB)]
    for x0,x1,t in wins: P=P.difference(sbox(x0-.17,FB-1,x1+.17,t+.17)); q+=[(x0-.17,FB),(x0-.17,t+.17),(x1+.17,t+.17),(x1+.17,FB)]
    q.append((b,FB)); L=LineString(q)
    if arc:
        U=unary_union([Point(c,AS).buffer(.70,quad_segs=8) for c in arc]); z=sbox(arc[0]-.70,FB-2,arc[-1]+.70,FB); P=P.difference(U).difference(z); L=L.difference(U.union(z))
    m.prism(P,0,.03,FZ,solid=False,grid=1.2)
    with m.nosolid(),m.lod(MID): m.prism(L.buffer(.075,join_style=2,cap_style=2),0,.09,WH,bevel=.02)
    for k,x in enumerate(shields): arms(m,x,12.02,.38,.44,seed+k)
def arms(m,x,y,w,h,k):
    """small painted coats of arms, invented"""
    c=('D6D1C2','B4B0A4','C6C0AF','CFC9B8','A9A79E')      # 2021: paint nearly the colour of the wall (dark and blue enamel in photographs before 2010)
    a,b=c[k%5],c[(k*3+1)%5]; shield(m,x,y,.03,w,h,.06,'plaster~8F8B7F',inner='plaster~'+a)
    with m.lod(L0),m.nosolid():
        t=k%4
        if t==0: m.prism(sbox(x-w*.36,y+h*.45,x+w*.36,y+h*.62),.06,.072,'plaster~'+b)
        elif t==1: m.prism(Polygon([(x,y+h*.86),(x+w*.26,y+h*.5),(x,y+h*.16),(x-w*.26,y+h*.5)]),.06,.072,'plaster~'+b)
        elif t==2: [m.prism(sbox(x+w*(j*.24-.05),y+h*.2,x+w*(j*.24+.05),y+h*.88),.06,.072,'plaster~'+b) for j in(-1,0,1)]
        else: m.prism(Point(x,y+h*.55).buffer(w*.24,quad_segs=5),.06,.072,'plaster~'+b)
        m.prism(Polygon([(x-w*.3,y+h*1.02),(x+w*.3,y+h*1.02),(x+w*.38,y+h*1.24),(x+w*.16,y+h*1.12),(x,y+h*1.28),(x-w*.16,y+h*1.12),(x-w*.38,y+h*1.24)]),.03,.08,'stone_slab~5E5A52')
def win(m,x,w,y0,y1,split=.70,z=-.22,seed=0,frame=WD,sill=True,n=2,lit=.12):
    g='em_win' if _random_(seed)<lit else 'glass_win'; window(m,x-w/2,x+w/2,y0,y1,z,0,n,2,fw=.085,fd=.08,bar=.075,frame=frame,glass=g,top_split=y0+(y1-y0)*split)
    if sill:
        with m.nosolid(),m.lod(MID): m.box(x-w/2-.18,x+w/2+.18,y0-.14,y0,-.02,.15,WH,bevel=.03); m.box(x-w/2-.10,x+w/2+.10,y0-.22,y0-.14,0,.08,WH,bevel=.02,skip='z')
def _random_(k): return (math.sin(k*127.1+3.7)*43758.5453)%1
def balconet(m,x,w=2.12):
    """carved timber parapet in front of a first-floor window on a moulded shelf with seven little blocks"""
    with m.nosolid():
        m.box(x-w/2-.04,x+w/2+.04,4.02,4.28,0,.44,WH,bevel=.03,skip='z'); m.box(x-w/2+.02,x+w/2-.02,3.92,4.02,0,.38,WH,bevel=.02,skip='z')
        with m.lod(MID): [m.box(x+(k-3)*.315-.075,x+(k-3)*.315+.075,3.72,3.92,.0,.34,WH,bevel=.02,skip='z') for k in range(7)]
        with m.at(0,.06,0): rail(m,x-w/2+.06,x+w/2-.06,.36)
        for s in(-1,1): m.box(x+s*(w/2-.03)-.045,x+s*(w/2-.03)+.045,4.28,5.24,.02,.42,BL,bevel=.012)
def gwin(m,x,w,y0,y1,pr=.20,glass='glass_win',sill=False):
    """ground floor window with projecting spear grille and moulded lintel"""
    window(m,x-w/2,x+w/2,y0,y1,-.24,0,2,3,frame='wood_dark',glass=glass)
    with m.nosolid():
        with m.lod(L0|L1):
            n=max(8,round(w/.135)); b=Mesh('b'); b.cyl(0,0,.011,y0-.06,y1+.02,'metal_paint~4A4238',n=4,cap=False); m.inst(b,[T(x-w/2+w*k/n,0,pr) for k in range(n+1)],solid=False)
            for y in(y0,y0+(y1-y0)*.36,y1-.30,y1): m.box(x-w/2-.03,x+w/2+.03,y-.012,y+.012,pr-.014,pr+.014,'metal_paint~4A4238')
            for s in(-1,1): m.box(x+s*w/2-.012,x+s*w/2+.012,y0+.1,y0+.13,0,pr,'metal_paint~4A4238'); m.box(x+s*w/2-.012,x+s*w/2+.012,y1-.3,y1-.27,0,pr,'metal_paint~4A4238')
        m.box(x-w/2-.18,x+w/2+.18,y1+.16,y1+.27,0,pr+.08,'plaster~A9A394',bevel=.02,skip='z'); m.box(x-w/2-.10,x+w/2+.10,y1+.03,y1+.16,0,pr+.03,'plaster~C9C2AB',bevel=.02,skip='z'); m.box(x-.12,x+.12,y1+.27,y1+.45,0,.12,'plaster~A9A394',bevel=.02,skip='z')
        if sill: m.box(x-w/2-.22,x+w/2+.22,y0-.22,y0-.08,0,pr+.09,WH,bevel=.03,skip='z')
def cons(m,x,y,w=.5,d=1.2,h=1.05):
    """scrolled balcony console in three receding tiers"""
    with m.nosolid(),m.at(M=np.array([[0,0,1.,x],[0,1,0,y],[1,0,0,0],[0,0,0,1]])):
        p=[(0,-h),(d*.10,-h),(d*.16,-h*.90),(d*.18,-h*.80),(d*.34,-h*.78),(d*.40,-h*.66),(d*.42,-h*.54),(d*.62,-h*.52),(d*.70,-h*.40),(d*.73,-h*.26),(d*.96,-h*.24),(d,-h*.12),(d,0),(0,0)]; m.prism(p,-w/2,w/2,WH,back=WH,smooth=35)
        with m.lod(L0): m.prism(Polygon(p).buffer(-.07),w/2,w/2+.03,WH); 
    with m.lod(L0),m.nosolid(): [m.box(x+s*w*.27-.03,x+s*w*.27+.03,y-.16,y-.03,d-.02,d+.03,WH) for s in(-1,1)]
def wmain(m,f,ops,y0=-1.,seed=1,t=.42,c=None,L=None,h=None):
    """plain facade wall with openings (x,w,y0,y1[,rise]); windows are added by the caller"""
    facade(m,L or f[3],h or H,YL,[W_(o[0],o[1],o[2],o[3],o[4] if len(o)>4 else 0,void=True,surround=False,**({'n':16} if len(o)>4 else {})) for o in ops],y0=y0,t=t,trim=WH,seed=seed,c=c)
def string(m,x0,x1,y=3.92,h=.24,p=.13):
    with m.nosolid(),m.lod(MID): m.sweep([(0,0),(p*.35,.02),(p*.45,h*.35),(p*.9,h*.45),(p,h*.55),(p,h*.85),(p*.8,h),(0,h)],[(x0,0),(x1,0)],WH,y=y)
CORN=[(0,0),(.09,.02),(.09,.17),(.15,.20),(.22,.30),(.24,.36),(.55,.40),(.60,.43),(.60,.55),(.66,.60),(.73,.70),(.75,.74),(.75,.78),(0,.80)]
def breaks(f,s0,s1,br,o=.16):
    """cornice line along a facade with forward breaks at the brackets (x0,x1)"""
    q=[(s0,0)] if not any(abs(a-s0)<.01 for a,b in br) else []
    for a,b in br: q+=[(a,0)]*int(a>s0+.01)+[(a,o),(b,o)]+[(b,0)]*int(b<s1-.01)
    if not any(abs(b-s1)<.01 for a,b in br): q.append((s1,0))
    return [at_(f,*v) for v in q]
def build():
    B=LM('palacio_municipal',y0=86.04); m=B.m; l=lambda *p:[tuple(v) for v in B.l([tuple(q) for q in p])]; F=lambda a,b:dirs(*l(a,b)); g=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0])
    fN,fW,fNS,fS,fE,fP=F(A_,E_),F(E_,C_),F(C_,D_),F(SW,ES),F(ES,EN),F(PS,PN)
    face=lambda f:m.face(tuple(f[0]),at_(f,f[3]))
    # yellow body: survey outline, the portal stone stands 0.6 m in front of its chamfer wall
    cN=F((-40.65,33.57),(-43.50,32.09)); cE=F((-37.72,42.31),(-37.60,40.23)); X=lambda f,g_:(lambda t:tuple(f[0]+f[1]*t))(np.linalg.solve(np.column_stack([f[1],-g_[1]]),g_[0]-g_[2]*.6-f[0])[0]); k0,k1=X(cE,fP),X(cN,fP)
    rN=l((-43.50,32.09),(-43.59,32.26),(-43.77,32.17),(-43.86,32.35),(-44.04,32.26),A_); rW=l(D_,(-59.79,43.97),(-59.18,44.30)); arc=l(*[(-47.77+11.8*math.cos(t),41.24+11.8*math.sin(t)) for t in np.linspace(math.atan2(44.30-41.24,-59.18+47.77),math.atan2(49.57-41.24,-56.10+47.77),8)[1:]]); rS=l((-56.66,58.72),(-58.31,58.62),(-58.69,64.71),(-59.98,64.63),(-60.27,69.32),(-57.58,69.49),SW); rE=l(EN,(-38.15,42.68),(-38.13,42.48),(-37.93,42.50),(-37.93,42.30),(-37.72,42.31))
    BODY=[k1]+rN+l(E_,C_)+rW+arc+rS+l(ES)+rE+[k0]; BP=orient(Polygon(BODY),-1); BP=BP if BP.is_valid else BP.buffer(0)
    CA=Polygon(l((-50.79,59.28),(-45.59,59.6),(-44.84,47.21),(-46.12,47.13),(-46.11,46.83),(-50.01,46.59))); CB=Polygon(l((-52.1,67.75),(-46.0,68.1),(-46.55,78.2),(-52.7,77.85)))
    UP=Polygon(l((-58.37,82.42),(-57.3,65.0),(-56.92,58.71),(-56.66,58.72),(-56.1,49.57),(-50.21,49.93),(-50.79,59.28),(-47.05,59.51),(-46.72,54.13),(-45.26,54.22),(-45.74,61.95),(-45.43,63.37),(-45.97,67.95),(-51.42,67.61),(-52.06,77.96),(-52.36,82.79))).buffer(0)
    UP=UP.difference(Polygon(l((-70,77.4),(-40,78.2),(-40,90),(-70,90)))).buffer(0)      # south strip is an ordinary low roof under pink sheets: aerial photo 2022, nothing rises above the south cornice on 28 Sep 2021
    done=set(); mark=lambda f:done.add((round(f[0][0],2),round(f[0][1],2)))
    with m.solid('stone'):
        # ------------------------------------------------------------------------------------------------------- north front towards the park (21.9 m)
        with face(fN):
            top=[(2.58,1.24,10.05,11.69),(19.44,1.30,10.05,11.69)]; first=[(2.49,1.60,5.24,7.59),(19.48,1.70,5.24,7.59)]; gr=[(2.47,1.70),(6.66,1.75),(11.02,1.90),(15.28,1.85),(19.43,1.77)]; bl=(6.77,11.03,15.29); fr=((6.74,1.85),(11.02,1.85),(15.21,1.85))
            wmain(m,fN,top+first+[(x,w,1.0,3.3) for x,w in gr]+[(c,.88,9.97,AS,.44) for c in ARC]+[(c,2.78,4.07+DY,7.59,1.39) for c in bl],t=.5)
            for k,o in enumerate(top+first): win(m,*o,seed=k+3)
            for x,w in gr: gwin(m,x,w,1.0,3.3)
            for k,c in enumerate(ARC): window(m,c-.44,c+.44,9.97,AS,-.24,.44,1,2,fw=.05,frame=WD,glass='em_win' if k in(1,4) else 'glass_win',top_split=10.87)
            # arcade: scalloped archivolts on little imposts, sill on corbels
            U=unary_union([Point(c,AS).buffer(.66,quad_segs=10) for c in ARC]).difference(unary_union([Point(c,AS).buffer(.455,quad_segs=10) for c in ARC])).intersection(sbox(5.6,AS,16.5,12.2))
            with m.nosolid():
                with m.lod(MID): m.prism(U,0,.10,WH,bevel=.03,smooth=35)
                with m.lod(L2): m.panel(U.simplify(.05),WH,.06)
                ps=[(ARC[0]-.56,.34)]+[((a+b)/2,b-a-.88+.04) for a,b in zip(ARC,ARC[1:])]+[(ARC[-1]+.56,.34)]
                for x,w in ps:
                    m.box(x-w/2,x+w/2,11.12,11.24,0,.15,WH,bevel=.02,skip='z'); m.box(x-w/2+.05,x+w/2-.05,11.02,11.12,0,.11,WH,bevel=.02,skip='z')
                    with m.lod(L0): m.box(x-.12,x+.12,10.93,11.02,0,.07,WH,bevel=.02,skip='z'); m.box(x-.16,x+.16,9.69,9.83,0,.10,WH,bevel=.03,skip='z')
                m.box(6.02,16.02,9.83,9.97,-.02,.17,WH,bevel=.03); m.box(6.12,15.92,9.77,9.83,0,.09,WH,skip='z')
            # blind arches with french windows, imposts and lanterns
            for k,c in enumerate(bl):
                a=Polygon(arch_ring(c-1.39,c+1.39,4.07+DY,7.59,1.39,18)); x,w=fr[k]
                with m.at(0,0,-.16): facade(m,9,9,YL,[W_(x,w,4.07+DY,7.59,void=True,surround=False)],t=.25,outline=a,trim=WH); win(m,x,w,4.09+DY,7.59,.76,z=-.08,seed=k*5+1,sill=False)
                o=Point(c,7.59).buffer(1.76,quad_segs=14).difference(Point(c,7.59).buffer(1.57,quad_segs=14)).intersection(sbox(c-3,7.59,c+3,11))
                if k==0: o=o.union(sbox(c-1.76,4.07+DY,c-1.57,7.59))
                if k==2: o=o.union(sbox(c+1.57,4.07+DY,c+1.76,7.59))
                with m.nosolid(): m.prism(o.buffer(0),0,.09,WH,bevel=.03,smooth=35)
            for x in(8.90,13.16):
                with m.nosolid():
                    for w,y0,y1,p in((1.30,7.42,7.61,.30),(1.16,7.28,7.42,.24),(.98,7.14,7.28,.19),(.60,7.00,7.14,.13),(.28,6.88,7.00,.08)): m.box(x-w/2,x+w/2,y0,y1,0,p,WH,bevel=.025,skip='z')
                lantern(m,x,8.45,.42,.62,'bronze',arm=.40)
            # balcony
            d=1.41
            with m.at(0,DY,0):
                m.box(4.35,17.9,3.84,4.06,0,d,WH,top='terracotta~B0623F',skip='z')
                with m.nosolid(): 
                    m.sweep([(0,0),(.05,.02),(.07,.09),(.13,.12),(.15,.18),(.15,.26),(0,.26)],[(4.35,0),(4.35,d),(17.9,d),(17.9,0)],WH,y=3.80)
                    PX=(4.60,8.88,13.12,17.52)
                    for x in PX:
                        m.box(x-.30,x+.30,4.06,4.30,d-.52,d+.05,WH,bevel=.02); m.box(x-.25,x+.25,4.30,5.10,d-.47,d,WH,bevel=.02); m.box(x-.31,x+.31,5.10,5.24,d-.53,d+.06,WH,bevel=.03); sq(m,x,5.24,d-.235,[(.24,0),(.20,.07),(.10,.13),(0,.15)])
                    for x in PX: cons(m,x,3.80)
                    for a,b in list(zip(PX,PX[1:])): rail(m,a+.30,b-.30,d-.23)
                    for x in(PX[0],PX[-1]):
                        with m.face((x,d-.5) if x>9 else (x,0),(x,0) if x>9 else (x,d-.5)): rail(m,.0,d-.5,0)
                m.wbox(4.35,17.9,4.06,5.1,d-.30,d-.16,'wood'); [m.wbox(x-.06,x+.06,4.06,5.1,0,d-.2,'wood') for x in(4.6,17.65)]
            string(m,0,4.3); string(m,17.95,fN[3]); BN=[(.08,.83),(4.16,4.93),(17.10,17.95),(fN[3]-.95,fN[3]+.16)]
            for k,(a,b) in enumerate(BN): brk(m,a,b,dx=(1,0 if k==3 else 1))
            tw=[(o[0]-o[1]/2,o[0]+o[1]/2,o[3]) for o in top]; frieze(m,.83,4.16,[tw[0]],shields=(2.58,)); frieze(m,4.93,17.10,arc=ARC,shields=[11.04+1.41*(k-3.5) for k in range(8)],seed=2); frieze(m,17.95,fN[3]-.95,[tw[1]],shields=(19.41,),seed=3)
            for x in(.45,4.55,17.52,21.25): fin(m,x,13.72,.24,1.22)
            fin(m,21.45,13.72,-.75,1.22); mark(fN)
        # ----------------------------------------------------------------------------------------------------------------------- Larco front (40.9 m)
        c0=20.05; LE=fE[3]; LO=.20      # the ground storey stands LO in front of the upper wall (corner in photograph 112192379)
        with face(fE):
            ops=[]; tw=[]; cs=(5.06,9.32,13.58); sg=[c0+s*c for c in cs for s in(-1,1)]
            for x in sg: ops+=[(x-.54,.75,10.04,11.70),(x+.54,.75,10.04,11.70)]; tw.append((x-.915,x+.915,11.70))
            for x in(2.38,38.02): ops.append((x,1.30,10.11,11.71)); tw.append((x-.65,x+.65,11.71))
            ops.append((c0,.74,10.71,11.93)); f1=sg+[2.50,38.15]; fo=[(x,1.84,4.40,7.58) for x in sg]+[(x,1.69,5.24,7.58) for x in f1[6:]]; gr=[(x,1.75,1.0,3.13) for x in f1]
            wmain(m,fE,ops+fo+gr+[(20.10,1.75,.30,3.25),(20.10,1.45,5.75,7.891)],t=.45)
            PC=20.10; m.prism(sbox(0,-1,LE,4.0).difference(unary_union([sbox(x-w/2,a,x+w/2,b) for x,w,a,b in gr]+[sbox(PC-2.1,-1,PC+2.1,4.0)])),0,LO,YL,grid=1.3)
            for k,o in enumerate(ops): win(m,*o,seed=k+11,sill=False,n=1)
            for x in(2.38,38.02):
                with m.nosolid(),m.lod(MID): m.box(x-.83,x+.83,9.96,10.11,-.02,.15,WH,bevel=.03)
            for k,o in enumerate(fo): win(m,*o,seed=k+31,sill=k>5,split=.755 if k<6 else .68)
            for x in f1[6:]: 
                with m.nosolid(),m.lod(MID): m.prism(sbox(x-.98,4.15,x+.98,5.10),0,.03,YL)
            for x in sg: balconet(m,x)
            for o in gr:
                with m.at(0,0,LO): gwin(m,*o,glass='glass',sill=True)
            larco_windows=[at_(fE,o[0])[0] for o in gr]
            string(m,0,c0-3.1,p=LO+.13); string(m,c0+3.1,LE,p=LO+.13); BE=[(-.16,.75),(c0-16.22,c0-15.41),(c0-3.39,c0-2.56),(c0+2.37,c0+3.19),(c0+15.41,c0+16.22),(LE-.78,LE-.02)]
            for k,(a,b) in enumerate(BE): brk(m,a,b,dx=(0 if k==0 else 1,1))
            tw=sorted(tw)
            for k,((a,b),(c,d)) in enumerate(zip(BE,BE[1:])):
                w=[t for t in tw if b<t[0]<c]; xs=[(t[0]+t[1])/2 for t in w]
                if k!=2: frieze(m,b,c,w,shields=[(p+q)/2 for p,q in zip([b+.0]+xs,xs+[c])][1:-1]+xs,seed=k*3)
            for x in(.35,1.25,c0-15.8,c0+15.8,LE-.4): fin(m,x,13.72,.24,1.22)
            sideportal(m,PC); mark(fE)
        # ---------------------------------------------------------------------------------------------------------------------- south front (17.55 m)
        LS=fS[3]
        with face(fS):
            x=LS-2.42; ops=[(x,1.50,.30,3.15),(x,1.25,5.2,7.55)]; wmain(m,fS,ops); win(m,x,1.25,5.2,7.55,seed=5)
            # The south pavement slopes down from the corner.
            for j in range(5):
                m.box(x-1.10-.06*j,x+1.10+.06*j,-1,.30-j*.145,-.64,.46+.32*j,'granite',bevel=.012)
            with m.nosolid():
                architrave(m,x-.75,x+.75,.30,3.15,.24,.16,WH); m.box(x-1.12,x+1.12,3.39,3.62,0,.22,WH,bevel=.03); m.sweep(prof('cornice',.22,.20),[(x-1.12,.10),(x+1.12,.10)],WH,y=3.60); [m.box(x+s*.93-.14,x+s*.93+.14,3.95,4.35,0,.20,WH,bevel=.03) for s in(-1,1)]
            string(m,0,LS); brk(m,LS-4.68,LS-3.92); brk(m,LS-.75,LS+.0,dx=(1,0)); frieze(m,LS-3.92,LS-.75,shields=(LS-2.35,),seed=8); [fin(m,q,13.72,.26) for q in(LS-4.3,LS-.35)]
            # cultural banner (original)
            art(m,'art_litoral' if False else 'art_0',6.6,8.55,.10,w=6.6,h=6.6,box_=.06) if False else banner(m,6.9,8.3,6.4,6.6); mark(fS)
        # ----------------------------------------------------------------------------------------------------------------------- west and rear walls
        with face(fW):
            o=[(4.05,.95,10.35,11.35)]; wmain(m,fW,o); win(m,*o[0],seed=2); brk(m,0,.75,dx=(0,1)); brk(m,5.6,6.35); frieze(m,.75,5.6,[(3.57,4.53,11.35)],shields=(2.2,),seed=4); string(m,0,fW[3]); fin(m,.45,13.72,.28); fin(m,5.97,13.72,.28); mark(fW)
        with face(fNS):
            o=[(1.9+k*3.15,1.15,y,y+1.35) for k in range(4) for y in(10.2,6.0,1.7)]; wmain(m,fNS,o); [win(m,*q,seed=k,lit=.3) for k,q in enumerate(o)]; mark(fNS)
        for nm,f in(('n',cN),('e',cE)):
            a0=f[0]; b0=k0 if nm=='e' else at_(f,f[3]); p0=tuple(a0) if nm=='e' else k1; L=math.dist(p0,b0); xc=L-1.02 if nm=='e' else L-1.75
            ov=unary_union([sbox(xc-.17,6.42,xc+.17,7.43),sbox(xc-.26,6.62,xc+.26,7.23),Point(xc,6.60).buffer(.17,quad_segs=5),Point(xc,7.25).buffer(.17,quad_segs=5)])
            with m.face(p0,b0):
                wall(m,L,H,.42,YL,[dict(ring=list(ov.exterior.coords)[:-1]),dict(ring=[(xc-.24,1.6),(xc+.24,1.6),(xc+.24,2.55),(xc-.24,2.55)])],y0=-1.); m.panel(ov.buffer(.02),'glass_win',-.28); m.panel(sbox(xc-.26,1.58,xc+.26,2.57),'glass_win',-.28); string(m,0,L)
                with m.nosolid(),m.lod(MID): m.prism(ov.buffer(.09).difference(ov),0,.03,YL,bevel=.01); grille(m,xc-.24,xc+.24,1.6,2.55,.08,'metal_paint~4A4238',gap=.12,r=.010)
        # every other outline edge is a plain wall
        for a,b,L in edges([tuple(q) for q in ring_xz(BP)]):
            key=(round(a[0],2),round(a[1],2))
            if key in done or math.dist(a,k1)<.05 or math.dist(a,rE[-1])<.02: continue
            wd=[(L*(k+.5)/max(1,int(L/3.4)),1.1,y,y+1.5) for k in range(max(1,int(L/3.4))) for y in(1.6,5.6,9.9)] if L>4 and math.dist(a,k0)>.05 else []
            if math.dist(a,k0)<.05: # chamfer wall behind the stone portal: open where the doorway and the upper window are
                q0=float(np.dot(np.array(k0)-fP[0],fP[1])); u=3.22-q0
                with m.face(a,b): wall(m,L,H,.5,YL,[opening(u-1.55,u+1.55,-.99,4.35,1.50,'v',n=16),opening(u-.75,u+.75,8.6,10.80,.75,'v')],y0=-1.)
                continue
            with m.face(a,b): facade(m,L,H,YL,[W_(*q,void=True,surround=False) for q in wd],y0=-1.,t=.4); [win(m,*q,seed=int(L*7)+i,lit=.3) for i,q in enumerate(wd)]
        # ------------------------------------------------------------------------------------------------------------------------ cornices, parapets
        wrap=lambda f,s,o:at_(f,s,o); o=.16; CNo=.6; nL=fN[3]
        e0=at_(fP,5.72+.0,-.6); path=[e0,k1,at_(cN,cN[3])]+rN[1:-1]+breaks(fN,0,nL,[(max(0,a),min(nL,b)) for a,b in BN[:-1]])[:-1]+[at_(fN,nL-.95),at_(fN,nL-.95,o),tuple(np.array(at_(fN,nL,o))+fN[1]*o),at_(fW,.75,o),at_(fW,.75),at_(fW,5.6),at_(fW,5.6,o),at_(fW,6.35,o),at_(fW,6.35),at_(fW,6.6)]
        m.sweep(CORN,path,WH,y=12.93,solid=False)
        path=[at_(fS,LS-5.0),at_(fS,LS-4.68),at_(fS,LS-4.68,o),at_(fS,LS-3.92,o),at_(fS,LS-3.92),at_(fS,LS-.75),at_(fS,LS-.75,o),tuple(np.array(at_(fS,LS,o))+fS[1]*o),at_(fE,.75,o),at_(fE,.75)]+[at_(fE,*q) for a,b in BE[1:3] for q in((a,0),(a,o),(b,o),(b,0))]
        m.sweep(CORN,path,WH,y=12.93,solid=False)
        path=[at_(fE,*q) for a,b in BE[3:5] for q in((a,0),(a,o),(b,o),(b,0))]+[at_(fE,LE)]+rE[1:]+[k0,at_(fP,.70,-.6)]
        m.sweep(CORN,path,WH,y=12.93,solid=False)
        rim=BP.buffer(-.02).difference(BP.buffer(-.40)); lo=unary_union([Polygon([at_(fW,6.6,.5),at_(fW,22.5,.5),at_(fNS,14,.5),tuple(np.array(D_)*0+l((-59.0,49.5))[0]),l((-56.0,49.5))[0],l((-56.0,83.6))[0],l((-46.0,84.2))[0],l((-46.0,81.6))[0],l((-54.5,60))[0],l((-55,47))[0],l((-62,44))[0],l((-70,39))[0]])]).buffer(0)
        m.extrude(rim.difference(lo),12.8,13.72,WH,grid=3.,smooth=20); m.extrude(rim.intersection(lo),12.8,13.45,'plaster~CDBFA2',grid=3.,smooth=20)
        roofs(m,B,l,BP,CA,CB,UP,fE,fN); portal(m,B,fP); tower(m,B,fP)
    # ----------------------------------------------------------------------------------------------------------------------------------- lights
    WARM=(1,.74,.42)
    for s in(1.6,6.4,10.9,15.4,20.2): x,z=at_(fN,s,1.9); B.light(x,.35,z,1500,WARM,14,'spot',dir=[-fN[2][0]*.34,1,-fN[2][1]*.34],cone=74)
    for s in(1.8,7.2,12.4,28.6,33.8,39.):x,z=at_(fE,s,1.7); B.light(x,.35,z,1500,WARM,14,'spot',dir=[-fE[2][0]*.32,1,-fE[2][1]*.32],cone=74)
    x,z=at_(fN,10.8,1.0); B.light(x,8.9,z,900,(1,.93,.82),8,note='arcade'); x,z=at_(fP,3.2,4.6); B.light(x,.5,z,5200,(1,.86,.64),26,'spot',dir=[-fP[2][0]*.42,1,-fP[2][1]*.42],cone=50); x,z=at_(fP,3.25,1.1); B.light(x,5.0,z,1400,(1,.80,.50),10,note='portal lamps')
    t=tower_c(fP); B.light(t[0],25.6,t[1],1500,(1,.95,.88),7,note='belfry'); [B.light(t[0]+fP[2][0]*a+fP[1][0]*b,17.2,t[1]+fP[2][1]*a+fP[1][1]*b,2600,(1,.95,.86),16,'spot',dir=[-(fP[2][0]*a+fP[1][0]*b)*.045,1,-(fP[2][1]*a+fP[1][1]*b)*.045],cone=60) for a,b in((3.3,2.6),(3.3,-2.6),(-1.5,3.6),(-1.5,-3.6))]
    x,z=at_(fE,20.4,2.2); B.light(x,3.6,z,700,(1,.80,.50),7)
    # ----------------------------------------------------------------------------------------------------------------------------- nav and cameras
    ya=math.atan2(fP[2][0],fP[2][1]); P_=lambda f,s,o,id,k='path',**q:(lambda v:B.np(id,v[0],g(*v),v[1],k,**q))(at_(f,s,o))
    P_(fP,3.25,3.4,'portal','entrance',yaw=ya+PI,links=['corner']); P_(fP,3.25,9.5,'corner',links=['larco_n','park_n']); P_(fE,37,4.6,'larco_n',links=['corner','larco_m']); P_(fE,20.4,4.6,'larco_m',links=['larco_n','larco_s']); P_(fE,2,4.6,'larco_s',links=['larco_m','south']); P_(fS,LS-2.4,3.2,'south','entrance',yaw=math.atan2(fS[2][0],fS[2][1])+PI,links=['larco_s']); P_(fN,2,7.5,'park_n',links=['corner','park_m']); P_(fN,11,7.5,'park_m',links=['park_n','park_s']); P_(fN,20.5,7.5,'park_s',links=['park_m'])
    cm=lambda n,f,s,o,y,at,fov,**k:(lambda v,w:B.cam(n,(v[0],y,v[1]),(w[0],at[2],w[1]),fov,**k))(at_(f,s,o),at_(*at[:2],0)) if False else (lambda v,w:B.cam(n,(v[0],y,v[1]),(w[0],at[2],w[1]),fov,**k))(at_(f,s,o),at_(at[0],at[1],0.))
    cm('corner',fP,2.0,25,1.7,(fP,3.2,10.5),66); cm('portal',fP,3.0,11.5,1.7,(fP,3.25,6.6),70); cm('park',fN,11,24,1.7,(fN,10.6,7.4),58); cm('park2',fN,17,15,1.7,(fN,9.6,7.),76); cm('larco',fE,40,19,1.7,(fE,20,7.),74); cm('south',fE,-19,13,1.7,(fE,8,7.6),64); cm('balcony',fN,14.6,7.4,5.6,(fN,9.4,7.6),66); cm('tower',fP,-3,17,16.,(fP,3.2,20.),58)
    v=at_(fP,12,46); w=at_(fP,3.2,-14); B.cam('aerial',(v[0],44,v[1]),(w[0],8,w[1]),50); v=at_(fE,20,46); w=at_(fE,20,-10); B.cam('roof',(v[0],62,v[1]),(w[0],10,w[1]),46)
    from palacio_rooms import public_floor
    public_floor(B,at_,fP,fE,fS,larco_windows)
    
    # beds along Larco: one dense row of dark red bushes (photo 28 Sep 2021, aerial 2022); outer edge from the aerial photo, back edge at the plinth. The catalogue has no tall red shrub: escancel, enlarged, about .6 m instead of about 1 m
    B.more['beds']=[]
    for (x0,z0),(x1,z1),w in(((-36.90,39.4),(-36.95,41.8),.6),((-37.55,44.1),(-38.15,53.9),1.25),((-39.40,69.9),(-39.60,73.6),.9),((-39.80,75.8),(-40.10,81.8),.8)):
        L=math.hypot(x1-x0,z1-z0); ux,uz=(x1-x0)/L,(z1-z0)/L; h=w/2; B.more['beds'].append(dict(kind='red bushes',poly=[[round(x+q*-uz*h,2),round(z+q*ux*h,2)] for x,z,q in((x0,z0,-1),(x1,z1,-1),(x1,z1,1),(x0,z0,1))]))
        n=max(2,round(L/.55))
        for k in range(n): t=(k+.5)*L/n; v=l((x0+ux*t,z0+uz*t))[0]; B.plant('alternanthera',v[0],v[1],yaw=k*PI/2+.1,scale=1.6+.1*(k%3),variant=3 if k%3 else 4)
    B.notes='Official survey outline and photographic facade dimensions (±0.3 m). The walkable ground-floor public rooms, coats of arms and banner are original designs.'
    return B
def rail(m,x0,x1,z):
    """red-brown timber balustrade: carved lower panel, short spindles, hand rail"""
    L=x1-x0
    m.box(x0,x1,4.12,4.20,z-.04,z+.04,BL,bevel=.01); m.box(x0,x1,4.66,4.73,z-.04,z+.04,BL,bevel=.01); m.box(x0,x1,5.0,5.10,z-.055,z+.055,BL,bevel=.02); m.box(x0,x1,4.20,4.66,z-.015,z+.015,BL)
    with m.lod(L0):
        n=max(1,round(L/.62)); w=L/n; q=[]
        for k in range(n):
            a=x0+k*w; q+=[sbox(a+.03,4.23,a+.07,4.63),sbox(a+.07,4.59,a+w*.62,4.63),sbox(a+w*.58,4.36,a+w*.62,4.63),sbox(a+w*.30,4.36,a+w*.62,4.40),sbox(a+w*.30,4.36,a+w*.34,4.50),sbox(a+.07,4.23,a+w-.05,4.27),sbox(a+w*.80,4.23,a+w*.84,4.63)]
        m.prism(unary_union(q),z+.015,z+.035,BL)
    with m.lod(MID): n=max(1,round(L/.115)); b=Mesh('b'); b.box(-.018,.018,4.73,5.0,-.018,.018,BL,skip='yY'); m.inst(b,[T(x0+L*(k+.5)/n,0,z) for k in range(n)],solid=False)
def banner(m,x,y,w,h):
    """large cultural poster on the blank wall: original composition"""
    with m.nosolid():
        m.box(x-w/2-.05,x+w/2+.05,y-h/2-.05,y+h/2+.05,.03,.09,'metal_paint#dgrey'); m.panel((x-w/2,y-h/2,x+w/2,y+h/2),'fabric~23384A',.095); f=lambda P,c,z:m.prism(P.intersection(sbox(x-w/2,y-h/2,x+w/2,y+h/2)),.095,.097+z*.002,'fabric~'+c,sides=False)
        f(Point(x+w*.12,y+h*.16).buffer(w*.23,quad_segs=16),'E0A53C',1)
        for k,c in enumerate(('B5472E','C98A3A','2F6B74','18424E')): t=np.linspace(-.5,.5,30); f(Polygon([(x+w*a,y-h*(.02+.085*k)+h*.05*math.sin(a*9+k*1.3)) for a in t]+[(x+w*.5,y-h*.5),(x-w*.5,y-h*.5)]).buffer(0),c,2+k)
        text3d(m,'TEMPORADA',"Poppins-SemiBold",x-w*.44,y-h*.40,.40,.004,'fabric~F0E9D8',z=.106,align='l'); text3d(m,'música y teatro en el parque','Poppins',x-w*.44,y-h*.46,.20,.004,'fabric~F0E9D8',z=.106,align='l'); text3d(m,'2026','Poppins-SemiBold',x+w*.44,y-h*.40,.40,.004,'fabric~E0A53C',z=.106,align='r')
def sideportal(m,x):
    """stone frontispiece of the Larco front as measured in the photograph of 28 Sep 2021 (112192841): wide arch between piers, ledge at 5.4 m, stepped blocks, window stage with a flat cornice at 9.5 m.
    Not visible in any photograph found: the inside of the arch behind the trees; the door leaves keep their place"""
    S=ST; WO='wood_paint~A0562B'
    with m.at(x,0,0):
        A=Polygon(arch_ring(-1.30,1.30,-1,2.95,1.30,20)); m.prism(sbox(-2.12,-1,2.12,4.55).difference(A),0,.46,S,grid=1.2,smooth=25)
        # timber filling round the leaves: side posts, transom and fan light
        F=A.difference(sbox(-.875,-1,.875,3.25)).intersection(sbox(-1.3,.30,1.3,5)); fan=F.intersection(sbox(-1.2,3.42,1.2,5)).buffer(-.05); m.prism(F.difference(fan),-.12,-.02,WO); m.panel(fan,'glass_win',-.08)
        with m.nosolid(),m.lod(MID): m.prism(unary_union([LineString([(0,3.36),(1.4*math.cos(a),3.36+1.4*math.sin(a))]).buffer(.022) for a in np.linspace(0,PI,9)[1:-1]]).intersection(fan),-.07,-.03,WO); m.prism(Point(0,2.95).buffer(1.52,quad_segs=12).difference(Point(0,2.95).buffer(1.30,quad_segs=12)).intersection(sbox(-2,2.95,2,5)),.46,.54,S,bevel=.02,smooth=30)
        for s in(-1,1):
            m.box(s*2.45-.40,s*2.45+.40,-1,.95,0,.72,S,bevel=.03,skip='z'); m.box(s*2.45-.44,s*2.45+.44,.95,1.08,0,.76,S,bevel=.03,skip='z'); m.box(s*2.45-.34,s*2.45+.34,1.08,4.40,0,.60,S,bevel=.03,skip='z')
            with m.nosolid(): m.box(s*2.45-.40,s*2.45+.40,4.22,4.40,0,.67,S,bevel=.02,skip='z')
        m.box(-2.90,2.90,4.40,5.02,0,.62,S,bevel=.03,skip='z'); m.sweep([(0,0),(.05,.02),(.10,.12),(.22,.18),(.26,.30),(.26,.36),(0,.38)],[(-2.90,0),(-2.90,.62),(2.90,.62),(2.90,0)],S,y=5.02)
        with m.nosolid():
            for s in(-1,1):
                m.prism([(s*1.8,5.40),(s*2.80,5.40),(s*2.72,5.62),(s*2.50,5.70),(s*2.46,5.98),(s*1.8,5.98)][::s],0,.52,S,bevel=.02); m.box(s*2.05-.42,s*2.05+.42,5.98,6.12,0,.56,S,bevel=.02,skip='z'); m.box(s*2.02-.28,s*2.02+.28,6.12,6.28,0,.48,S,bevel=.02,skip='z'); m.box(s*2.0-.20,s*2.0+.20,6.28,6.78,.04,.42,S,bevel=.02); m.box(s*2.0-.25,s*2.0+.25,6.78,6.90,.0,.47,S,bevel=.02)
        P=sbox(-1.80,5.40,1.80,8.871).difference(sbox(-.725,5.75,.725,7.891)); m.prism(P,0,.24,S,grid=1.2)
        with m.nosolid():
            for s in(-1,1):
                for a,b,d in((1.42,1.82,.40),(1.08,1.36,.32)): m.box(min(s*a,s*b),max(s*a,s*b),5.40,7.741,0,d,S,bevel=.02,skip='z'); m.box(min(s*a,s*b)-.05,max(s*a,s*b)+.05,7.741,7.921,0,d+.06,S,bevel=.02,skip='z'); m.box(min(s*a,s*b)-.02,max(s*a,s*b)+.02,7.921,8.681,0,d,S,bevel=.02,skip='z')
            m.box(-1.90,1.90,8.681,8.821,0,.48,S,bevel=.02,skip='z'); m.box(-1.84,1.84,8.821,8.971,0,.42,S,skip='z'); m.sweep(prof('cornice',.38,.38),[(-1.86,0),(-1.86,.42),(1.86,.42),(1.86,0)],S,y=8.951); m.box(-1.86,1.86,8.951,9.331,0,.42,S,skip='z')
            m.box(-1.0,1.0,7.891,8.061,.24,.34,S,bevel=.02,skip='z')
        window(m,-.725,.725,5.75,7.891,-.20,0,2,2,frame=WD,glass='glass_win',top_split=7.281,fw=.08,bar=.07)
        for k in range(4):
            w=2.35+.16*k
            m.box(-w,w,-1,.30-.14*k,-.54,1.05+.35*k,'granite',bevel=.012,skip='z')

def arms_stone(m,x,y,z,w,h,S): shield(m,x,y,z,w,h,.14,S,inner=S); [m.lod(L0) and None for _ in()]
def roofs(m,B,l,BP,CA,CB,UP,fE,fN):
    """roofs as on the 2022 photo"""
    sh=lambda *p:Polygon(l(*p)).buffer(0); GR,PK='w:roof_concrete_dusty~A39B8E','corrugated~BFA196'
    inner=BP.buffer(-.38); c0=l((-47.77,41.24))[0]; rot=Point(c0).buffer(5.05,quad_segs=16); NW=sh((-67.6,30.0),(-57.0,34.4),(-60.3,40.6),(-62.9,46.7),(-72.9,41.5)); ring_=Point(c0).buffer(11.9,quad_segs=24).difference(rot).intersection(sh((-60.6,39.2),(-53.0,38.9),(-47.8,41.2),(-49.9,46.55),(-50.25,50.0),(-60.2,50.5))); grs=sh((-45.0,46.3),(-39.0,45.9),(-40.0,59.0),(-42.2,59.4),(-42.6,66.6),(-40.9,67.4),(-41.6,82.6),(-47.0,82.4),(-46.0,67.9),(-45.4,63.4),(-45.6,60),(-45.1,54))
    base=inner.difference(unary_union([CA,CB,UP,rot,NW,ring_,grs])); m.floor(base,13.0,GR,grid=2.5); m.floor(grs.intersection(inner).difference(unary_union([CA,CB,UP])),13.02,'turf~46643A',grid=2.5)
    m.floor(ring_.intersection(inner),lambda x,z:13.05+.38*np.clip((11.9-np.hypot(np.asarray(x)-c0[0],np.asarray(z)-c0[1]))/6.8,0,1),'concrete_smooth~A8A08F',grid=1.4)
    with m.nosolid(),m.lod(MID):
        for a in np.linspace(math.radians(118),math.radians(196),5): u=np.array([math.cos(a),math.sin(a)]); q=[l((-47.77+u[0]*r,41.24+u[1]*r))[0] for r in(5.2,11.4)]; m.tube([(q[0][0],13.44,q[0][1]),(q[1][0],13.12,q[1][1])],.09,'concrete_smooth~B9B1A0',n=5)
    # NW wing: low pitched sheet roof, ridge along the wing
    a,b,c,d,e=l((-59.9,31.0),(-66.6,44.0),(-63.0,29.5),(-72.2,41.0),(-56.3,33.2)); r=np.array(a); u=np.array(b)-r; u/=np.hypot(*u); n=np.array([-u[1],u[0]]); f=lambda x,z:13.75-.115*np.abs((np.asarray(x)-r[0])*n[0]+(np.asarray(z)-r[1])*n[1]); m.floor(NW.intersection(inner),f,PK,grid=1.6,uvrot=math.atan2(u[0],u[1])); m.extrude(NW.intersection(inner).buffer(-.03),12.5,13.0,'plaster~CDBFA2',cap=False)
    # skylight/equipment terrace in front of it and the roof garden
    for x,z,w,h,y in((-61.6,27.2,1.6,1.1,1.1),(-59.6,28.0,1.1,.9,.8),(-62.6,28.6,1.4,.8,1.0)): q=l((x,z))[0]; m.box(q[0]-w/2,q[0]+w/2,13,13+y,q[1]-h/2,q[1]+h/2,'metal_paint#lgrey',bevel=.03)
    m.floor(sh((-57.5,30.2),(-53.6,31.6),(-50.6,34.0),(-54.6,40.2),(-57.4,37.6)).intersection(base),13.02,'w:asphalt_worn~77757A',grid=2.); m.floor(sh((-51.5,31.0),(-46.0,33.2),(-46.0,34.8),(-51.5,33.0)).intersection(base),13.025,'concrete_smooth~B0A797',grid=2.)
    # rotunda: drum, low dome, cap
    with m.at(c0[0],0,c0[1]):
        m.lathe([(5.05,12.6),(5.05,13.72)],40,'plaster~CDBFA2'); m.lathe([(5.30,13.66),(5.42,13.72),(5.42,13.86),(4.85,13.90),(4.6,13.84),(3.6,14.12),(2.4,14.36),(1.45,14.46)],40,'concrete_smooth~D6D0C0'); m.lathe([(1.45,14.40),(1.45,14.62),(1.32,14.66),(1.22,14.98),(.92,15.32),(.48,15.55),(0,15.62)],24,'plaster~EDEBE4')
    # courts: sunk walls, paved floors, furniture, spiral stair
    for Cc,mt in((CA,'w:floor_tile_terracotta' if False else 'pavers~C9B4A2'),(CB,'pavers_grey' if False else 'pavers~B9A896')):
        m.floor(Cc,9.3,mt,grid=2.)
        for a,b,L in edges([tuple(q) for q in ring_xz(Cc)]):
            n_=int(L/2.6) if L>4 else 0; ops=[W_(L*(k+.5)/n_,1.3,9.32 if k%2 else 10.1,11.6,void=True,surround=False) for k in range(n_)]
            with m.face(b,a): facade(m,L,13.35,'plaster~D8B7A0',ops,y0=9.2,t=.25); [win(m,(o['x0']+o['x1'])/2,1.3,o['y0'],o['y1'],z=-.16,seed=k+int(L),sill=False,lit=.4) for k,o in enumerate(ops)]
        m.extrude(Cc.buffer(.30,join_style=2).difference(Cc),13.0,13.5,'plaster~C99A88',grid=3.)
    q=l((-48.3,57.4))[0]; spiral_stair(m,q[0],q[1],.09,1.35,9.3,13.0,a0=.8,mat='wood_brown',rail='steel_dark')
    for i,x,z,y in(('sofa_a',-49.2,49.0,1.57),('coffee_table_a',-48.0,49.2,0),('ph:patio_table',-47.4,52.6,0),('ph:patio_chair',-48.3,52.6,1.57),('ph:patio_chair',-46.5,52.5,-1.57),('ph:patio_table',-48.6,54.6,0),('ph:patio_chair',-48.6,55.5,3.14),('potted_a' if False else 'planter_round',-45.6,57.6,0)): q=l((x,z))[0]; B.prop(i,q[0],9.3,q[1],y)
    for x,z,s in((-51.3,69.4,.7),(-51.4,71.0,.8),(-51.5,74.2,.6),(-51.2,76.6,1.)): q=l((x,z))[0]; B.plant('shrub_a',q[0],q[1],9.3,scale=s)
    # fourth storey over the west range
    for g_ in polys(UP):
        q=[tuple(v) for v in ring_xz(g_)]
        for a,b,L in edges(q):
            n_=int(L/3.2) if L>4 else 0; ops=[W_(L*(k+.5)/n_,1.3,13.7,15.0,void=True,surround=False) for k in range(n_)]
            with m.face(a,b): facade(m,L,15.75,'plaster~D8C3A4',ops,y0=12.9,t=.2); [win(m,(o['x0']+o['x1'])/2,1.3,13.7,15.0,z=-.14,seed=k+int(L*3),sill=False,lit=.3) for k,o in enumerate(ops)]
        ter=sh((-59,49),(-49.8,49.4),(-50.4,59.6),(-58,59.1)); metal=sh((-58,59.1),(-51.4,59.5),(-51.7,65.2),(-58.4,64.8)); pk=sh((-59,77.2),(-46,78),(-46.3,83),(-59.4,82.8)); red=sh((-58.4,64.8),(-51.7,65.2),(-51.8,67.7),(-58.5,67.3)); g2=g_.buffer(-.2)
        m.extrude(g_.difference(g_.buffer(-.22)),15.6,16.15,'plaster~C99A88',grid=3.); m.floor(g2.difference(unary_union([metal,pk,red])),15.62,GR,grid=2.5); m.floor(g2.intersection(metal),15.75,'corrugated~A9A8AC',grid=2.); m.floor(g2.intersection(pk),15.75,'corrugated~C29C90',grid=2.); m.floor(g2.intersection(red),15.64,'terracotta~A05A44',grid=2.)
    lo_=sh((-58.0,77.5),(-46.2,78.1),(-46.5,82.4),(-57.9,81.9)); m.extrude(lo_,13.0,13.32,'plaster~C99A88',top='corrugated~C29C90',grid=2.)
    q=sh((-49.9,60.1),(-46.0,60.3),(-46.2,63.7),(-50.1,63.4)); m.extrude(q,15.6,18.0,'plaster~D8C3A4',top=GR,grid=2.5); q=l((-54.0,58.0))[0]
    with m.at(q[0],15.62,q[1]): m.lathe([(1.45,2.35),(.1,2.95),(0,2.96)],8,'fabric~8E8578',flat=True); m.lathe([(1.40,2.32),(0,2.6)],8,'fabric~8E8578',flat=True) if False else None; [m.cyl(1.2*math.sin(a),1.2*math.cos(a),.03,0,2.4,'metal_paint#lgrey',n=5,cap=False) for a in np.arange(4)*PI/2]
    for i,x,z in(('water_tank_black',-52.9,53.2),('water_tank_black',-51.6,53.6),('ac_roof',-55.8,52.6),('ac_roof',-56.8,55.2),('ac_roof',-51.6,57.0),('vent_turbine',-55.5,72.0),('antenna_tv',-48.0,62.0)): q=l((x,z))[0]; B.prop(i,q[0],15.63 if i!='antenna_tv' else 18.0,q[1],.06)
    for x,z in((-59.4,38.4),(-57.0,39.6)): q=l((x,z))[0]; B.prop('ac_roof',q[0],13.05,q[1],.5)
    # raised pavilion over the middle of the Larco front
    PV=orient(sh((-42.34,66.12),(-41.96,59.83),(-40.5,59.92),(-40.46,59.29),(-39.62,59.34),(-40.09,66.89),(-40.92,66.83)),-1); m.extrude(PV,12.9,15.05,YL,top=GR,grid=2.); q=ring_xz(PV); m.sweep([(0,0),(.08,.02),(.08,.14),(.18,.24),(.20,.30),(.42,.34),(.46,.38),(.46,.50),(.54,.60),(0,.62)],q,WH,closed=True,y=14.95); m.floor(PV,15.55,GR,grid=2.5)
    s0=float(np.dot(np.array(l((-40.09,66.89))[0])-fE[0],fE[1])); s1=float(np.dot(np.array(l((-39.62,59.34))[0])-fE[0],fE[1]))
    with m.face(tuple(fE[0]),at_(fE,fE[3])),m.nosolid():
        # parapet of the middle bay, photograph of 28 Sep 2021: the wall runs on to 14.1 m, white band with two pilasters, corner blocks on scrolls, heavy cornice, stepped crest
        q0,q1=17.49,22.42; m.box(q0-.95,q1+.95,13.0,15.1,-.62,0,YL,skip='y'); m.box(q0,q1,14.12,15.1,0,.05,WH,bevel=.01,skip='z'); m.box(q0,q1,14.06,14.16,0,.10,WH,bevel=.02,skip='z')
        for x in(18.88,20.75):
            m.box(x-.34,x+.34,14.12,15.1,0,.13,WH,bevel=.02,skip='z'); m.box(x-.40,x+.40,14.02,14.16,0,.20,WH,bevel=.02,skip='z'); m.box(x-.26,x+.26,13.90,14.02,0,.14,WH,bevel=.02,skip='z'); m.box(x-.12,x+.12,13.80,13.90,0,.08,WH,bevel=.02,skip='z')
        for a,b in((16.42,17.62),(22.29,23.49)):
            m.box(a,b,13.70,14.02,-.8,.34,WH,bevel=.03); m.box(a+.08,b-.08,14.02,15.1,-.8,.16,WH,bevel=.02)
            for k,(y,r_) in enumerate(((14.20,.17),(14.53,.15),(14.83,.13))):
                for x in((a+.26),(b-.26)): m.box(x-.19,x+.19,y-r_,y+r_,.10,.16+r_*1.5,WH,bevel=min(.09,r_*.6))
            with m.lod(MID): m.prism(Point((a+b)/2,14.52).buffer(.27,quad_segs=7),.14,.34,WH,bevel=.05,smooth=30); m.prism(Point((a+b)/2,14.52).buffer(.13,quad_segs=5),.34,.40,WH,bevel=.03,smooth=30)
        path=[(16.36,-.8),(16.36,.30),(17.66,.30),(17.66,.05),(18.50,.05),(18.50,.13),(19.26,.13),(19.26,.05),(20.37,.05),(20.37,.13),(21.13,.13),(21.13,.05),(22.25,.05),(22.25,.30),(23.55,.30),(23.55,-.8)]
        m.sweep([(0,0),(.07,.02),(.09,.13),(.20,.22),(.22,.29),(.44,.34),(.48,.38),(.48,.50),(.56,.60),(0,.62)],path,WH,y=15.06); m.floor([(16.3,-.8),(16.3,.3),(17.7,.3),(17.7,.06),(22.2,.06),(22.2,.3),(23.6,.3),(23.6,-.8)],15.68,WH) if False else m.box(16.36,23.55,15.06,15.68,-.8,.06,WH,skip='z')
        C_=[(18.25,15.62),(18.25,16.10),(18.42,16.10),(18.42,16.32),(18.72,16.32),(18.72,16.60),(19.02,16.60),(19.02,16.50),(19.30,16.50),(19.30,16.66),(19.72,16.66),(19.72,16.50),(20.02,16.50),(20.02,16.60),(20.32,16.60),(20.32,16.32),(20.62,16.32),(20.62,15.62)]; m.prism([(x+.62,y) for x,y in C_],-.42,-.02,WH,back=WH,bevel=.03)
        sq(m,21.55,15.66,-.22,[(.26,0),(.26,.30),(.36,.40),(.36,.52),(.24,.62),(.20,.90),(0,.98)],WH)
        for x in(16.98,22.92): fin(m,x,15.66,-.16,1.20)
        for x in(s0+.32,s1-.32): fin(m,x,15.55,-1.9,.95)
        # hedge planters along the parapet
    with m.face(tuple(fE[0]),at_(fE,fE[3])):
        for a,b in((1.2,s0-.3),(s1+.3,39.4)): m.box(a,b,13.0,13.45,-1.30,-.62,'plaster~E9E4D8',bevel=.02)
        for a,b in((1.2,s0-.3),(s1+.3,39.4)):
            for k in range(int((b-a)/1.0)): v=at_(fE,a+.5+k,-.96); B.plant('hedge',v[0],v[1],13.40,math.atan2(-fE[1][1],fE[1][0]),.85+.12*((k*7)%3))
    for s in np.arange(1.,16.6,1.): v=at_(fN,2.2+s,-.95); B.plant('hedge',v[0],v[1],13.0,math.atan2(-fN[1][1],fN[1][0]),.8)
    for t in np.linspace(math.radians(196),math.radians(262),9): v=l((-47.77+6.2*math.cos(t),41.24+6.2*math.sin(t)))[0]; B.plant('hedge',v[0],v[1],13.0,1.51-t+PI/2,.9)
    for x,z,s in((-57.0,29.6,1.),(-56.2,30.4,.9),(-55.6,33.9,.8),(-56.7,35.6,.8),(-58.3,31.6,.6)): v=l((x,z))[0]; B.plant('shrub_a',v[0],v[1],13.0,scale=s)
    # tents of the roof terrace
    for x,z,w in((-41.4,44.8,4.4),(-41.7,49.6,4.4),(-41.9,54.3,4.4),(-43.3,68.6,3.4),(-43.4,72.3,4.4),(-43.7,76.7,4.4),(-44.0,80.9,4.4)):
        q=l((x,z))[0]; h=w/2
        with m.at(q[0],13.02,q[1],yaw=math.atan2(-fE[1][1],fE[1][0])),m.nosolid():
            t=np.linspace(-1,1,9); G=np.array([[(h*a,2.10+1.0*max(0,1-max(abs(a),abs(b)))**1.35,h*b) for a in t] for b in t[::-1]]); m.loft(G,'fabric~A79D88'); m.loft(G-[0,.012,0],'fabric~8F8672',flip=True)
            for a in(-1,1):
                m.cyl(a*(h-.05),h-.05,.035,0,2.11,'metal_paint#lgrey',n=6,cap=False); m.cyl(a*(h-.05),-h+.05,.035,0,2.11,'metal_paint#lgrey',n=6,cap=False)
                m.quad((-h*1,1.88,a*h),(h,1.88,a*h),(h,2.11,a*h),(-h,2.11,a*h),'fabric~A79D88'); m.quad((a*h,1.88,-h),(a*h,1.88,h),(a*h,2.11,h),(a*h,2.11,-h),'fabric~A79D88')
        for a,b in((-1.1,-1.),(1.1,1.)): B.prop('ph:patio_table',q[0]+a,13.02,q[1]+b,0.); [B.prop('ph:patio_chair',q[0]+a+.85*c,13.02,q[1]+b,-c*PI/2) for c in(-1,1)]
def tower_c(fP): return at_(fP,3.08,-3.35)      # centre from photographs 112192841 and 'Miraflores Town hall (Lima, Peru)', about +-0.15 m
def portal(m,B,fP):
    """two-tier stone portal after the photographs (general composition; the carving is simplified and the arms are invented)"""
    S=ST; cx=3.22; bw=-.60
    def two(x0,x1,y0,y1,z1,z0=bw,bev=.02,**k):
        for s in(-1,1): m.box(min(s*x0,s*x1),max(s*x0,s*x1),y0,y1,z0,z1,S,bevel=bev,skip='z',**k)
    with m.face(tuple(fP[0]),at_(fP,fP[3])),m.at(cx,0,0):
        # masonry plane with the arched opening; upper part narrower
        V=Polygon(arch_ring(-1.475,1.475,-1,4.35,1.40,20)); o=[(-3.45,-1),(3.45,-1),(3.45,7.0),(2.45,7.0),(2.45,12.4),(-2.45,12.4),(-2.45,7.0),(-3.45,7.0)]; UW=Polygon(arch_ring(-.68,.68,8.82,10.80,.68,14)); m.prism(Polygon(o).difference(V).difference(UW),bw-.55,bw+.10,S,grid=1.5,back=S,smooth=25)
        with m.nosolid():
            # reveal arch, lintel band, archivolt, fan light
            for s in(-1,1): m.box(min(s*1.475,s*1.60),max(s*1.475,s*1.60),0,3.93,bw,bw+.22,S,bevel=.02)
            m.box(-1.62,1.62,3.93,4.10,bw-.5,bw+.24,S,bevel=.02); m.box(-1.70,1.70,4.10,4.35,bw-.5,bw+.32,S,bevel=.03)
            for r0,r1,d in((1.40,1.55,.18),(1.55,1.78,.26),(1.78,1.92,.18)): m.prism(Point(0,4.35).buffer(r1,quad_segs=14).difference(Point(0,4.35).buffer(r0,quad_segs=14)).intersection(sbox(-3,4.35,3,8)),bw+.08,bw+d,S,bevel=.015,smooth=30)
            m.prism(unary_union([sbox(-2.02,5.72,2.02,6.10),sbox(-1.62,6.02,1.62,6.42),sbox(-1.05,6.38,1.05,6.66)]).difference(Point(0,4.35).buffer(1.92,quad_segs=14)),bw+.08,bw+.22,S,bevel=.025)
            m.panel(Polygon(arch_ring(-1.40,1.40,4.35,4.35,1.40,20)),'glass_win',bw-.34); fw=WD
            fan=[Point(0,4.35).buffer(1.40,quad_segs=14).difference(Point(0,4.35).buffer(1.30,quad_segs=14)),Point(0,4.35).buffer(.82,quad_segs=12).difference(Point(0,4.35).buffer(.76,quad_segs=12)),Point(0,4.35).buffer(.22,quad_segs=8)]+[LineString([(0,4.35),(1.34*math.cos(a),4.35+1.34*math.sin(a))]).buffer(.022) for a in np.linspace(0,PI,17)[1:-1]]+[sbox(-1.4,4.35,1.4,4.43)]
            with m.lod(MID): m.prism(unary_union(fan).intersection(sbox(-1.41,4.35,1.41,6)),bw-.33,bw-.27,fw)
            with m.lod(L0): m.prism(unary_union([Point(.80*math.cos(a),4.35+.80*math.sin(a)).buffer(.085,quad_segs=4) for a in np.linspace(.1,PI-.1,16)]),bw-.27,bw-.25,fw)
        # pedestals with bulging flanks
        for s in(-1,1):
            with m.nosolid():
                q=[(1.62,0),(3.38,0),(3.42,.10),(3.42,.42),(3.30,.52),(3.42,.72),(3.50,1.05),(3.44,1.42),(3.28,1.66),(3.30,1.80),(1.62,1.80)]; m.prism([(s*a,b) for a,b in q],bw,-.03,S,bevel=.04,smooth=30); m.box(min(s*1.55,s*3.52),max(s*1.55,s*3.52),1.80,2.0,bw,.05,S,bevel=.04,skip='z'); m.box(min(s*1.60,s*3.46),max(s*1.60,s*3.46),-1,.36,bw,.04,S,bevel=.03,skip='z')
                with m.lod(MID): m.prism(sbox(min(s*1.86,s*3.12),.62,max(s*1.86,s*3.12),1.52),-.03,.02,S,bevel=.025)
            m.wbox(min(s*1.58,s*3.45),max(s*1.58,s*3.45),-1,2.0,bw,.0,'stone')
            for x in(2.03,2.90):
                with m.nosolid():
                    z=-.30; m.box(s*x-.31,s*x+.31,2.0,2.14,z-.30,z+.30,S,bevel=.02); m.lathe([(.29,2.14),(.31,2.20),(.27,2.28),(.265,2.34)],16,S) if False else None
                    with m.at(s*x,0,z):
                        m.lathe([(.30,2.14),(.31,2.20),(.27,2.27),(.255,2.32),(.262,3.16),(.29,3.20),(.29,3.28),(.245,3.32),(.225,5.02),(.27,5.06),(.27,5.12),(.23,5.16),(.24,5.30),(.29,5.36),(.27,5.44),(.31,5.52)],16,S,smooth=45)
                        with m.lod(L0):
                            for j in range(8):
                                for h_ in (1,-1): t=np.linspace(0,1,9); a=j*PI/4+h_*t*PI*.75; m.tube(np.column_stack([.266*np.sin(a),2.36+t*.76,.266*np.cos(a)]),.012,S,n=3,cap=False)
                            for y in(5.20,5.30,5.40): [ellipsoid(m,.275*math.sin(a),y,.275*math.cos(a),.035,.05,.035,S,n=5,k=4) for a in np.arange(10)*PI/5] if y==5.30 else None
                    m.box(s*x-.33,s*x+.33,5.52,5.64,z-.32,z+.32,S,bevel=.02)
                    m.box(s*x-.27,s*x+.27,5.86,6.72,bw,z+.24,S,bevel=.02)
            with m.nosolid():
                two(1.55,3.42,5.64,5.86,.02) if s>0 else None; two(1.62,3.36,6.72,6.92,.00) if s>0 else None
                m.box(s*2.465-.13,s*2.465+.13,5.90,6.66,bw,-.42,'stone_ashlar~4A4742'); two(3.30,3.62,2.0,6.7,bw+.16) if s>0 else None
        # main cornice: runs over the column pairs, climbs in steps to the balcony
        CO=[(0,0),(.06,.02),(.08,.10),(.20,.16),(.24,.22),(.24,.30),(.32,.38),(0,.40)]
        for s in(-1,1): 
            with m.nosolid():
                m.box(min(s*1.45,s*3.55),max(s*1.45,s*3.55),6.90,7.02,bw,.02,S,skip='z'); p=[(1.45,bw+.1),(1.45,.02),(3.66,.02),(3.66,bw-.25)]; p=p if s>0 else [(-a,b) for a,b in p[::-1]]; m.sweep(CO,p,S,y=6.92) if False else m.sweep(CO,[(-3.66,bw-.25),(-3.66,.02),(-1.45,.02)] if s<0 else [(1.45,.02),(3.66,.02),(3.66,bw-.25)],S,y=6.92)
                # stepped attic with pinnacles
                a=lambda x0,x1,y0,y1,z1,b=.03:m.box(min(s*x0,s*x1),max(s*x0,s*x1),y0,y1,bw-.1,z1,S,bevel=b,skip='z')
                a(1.55,3.42,7.30,7.86,-.04); a(1.62,3.34,7.86,7.98,.02); a(1.40,2.42,7.98,8.62,-.10); a(1.36,2.46,8.62,8.74,-.04)
                sq(m,s*3.02,7.98,-.34,[(.32,0),(.32,.22),(.25,.30),(.23,.40),(.33,.48),(.33,.58),(.22,.62),(.19,1.02),(.25,1.08),(.25,1.18),(0,1.22)],S); sq(m,s*2.22,8.74,-.36,[(.36,0),(.36,.16),(.27,.24),(.25,.36),(.36,.44),(.36,.54),(.24,.58),(.21,.98),(.28,1.04),(.28,1.16),(0,1.20)],S)
        with m.nosolid():
            m.box(-1.55,1.55,7.30,7.72,bw,-.20,S,bevel=.02); CC=[(0,0),(.05,.02),(.08,.10),(.16,.15),(.16,.24),(0,.26)]; m.sweep(CC,[(-1.62,bw),(-1.62,-.16),(1.62,-.16),(1.62,bw)],S,y=7.56)
            # bowed balcony on an urn-shaped corbel
            bow=[(-1.98,bw)]+[(-1.98,-.05)]+[(1.05*math.sin(t),.10+.34*math.cos(t)) for t in np.linspace(-PI/2,PI/2,13)]+[(1.98,-.05),(1.98,bw)]; m.extrude(Polygon(bow).buffer(0),7.86,8.62,S,bevel=.05,smooth=35); m.extrude(Polygon(bow).buffer(.10).intersection(sbox(-3,bw,3,2)),8.62,8.80,S,bevel=.03,smooth=35); m.extrude(Polygon(bow).buffer(.06).intersection(sbox(-3,bw,3,2)),7.76,7.88,S,bevel=.02,smooth=35)
            m.prism([(-.30,6.55),(.30,6.55),(.36,6.62),(.30,6.70),(.44,6.92),(.62,7.30),(.80,7.56),(.80,7.78),(-.80,7.78),(-.80,7.56),(-.62,7.30),(-.44,6.92),(-.30,6.70),(-.36,6.62)],bw,-.02,S,bevel=.05,smooth=30); [volute(m,s*.58,7.02,bw+.35,.20,.18,S,hand=s) for s in(-1,1)]
            railing(m,[(-1.10,8.80,bw+.15),(-1.10,8.80,.05)]+[(1.05*math.sin(t),8.80,.02+.36*math.cos(t)) for t in np.linspace(-PI/2+.2,PI/2-.2,9)]+[(1.10,8.80,.05),(1.10,8.80,bw+.15)],h=1.0,every=9,bal=.12,balr=.010,post=.02,rails=(.06,),mat='iron',top=.030,topmat='brass',walk=False)
            # aedicule: paired piers, arched window, broken cornice, arms, pinnacles
            for x0,x1,z1 in((1.02,1.58,-.16),(1.66,2.16,-.30)):
                two(x0,x1,8.80,9.10,z1+.05); two(x0+.04,x1-.04,9.10,11.55,z1); two(x0-.02,x1+.02,10.45,10.56,z1+.04); two(x0-.03,x1+.03,11.55,11.72,z1+.06); two(x0+.02,x1-.02,11.72,12.36,z1-.02)
            two(2.16,2.40,8.80,12.36,-.46)
            for r0,r1,d in((.68,.80,.20),(.80,.96,.28)): m.prism(Polygon(arch_ring(-r1,r1,8.82,10.80,r1,14)).difference(Polygon(arch_ring(-r0,r0,8.0,10.80,r0,14))),bw+.08,bw+d,S,bevel=.015,smooth=30)
            m.prism(Polygon([(-1.02,11.85),(1.02,11.85),(1.02,12.5),(-1.02,12.5)]).buffer(0),bw+.05,bw+.24,S,bevel=.02); m.sweep([(0,0),(.04,.02),(.06,.10),(0,.12)],[(-.98,bw+.2),(.98,bw+.2)],S,y=11.70)
            for s in(-1,1): m.sweep(CO,[(-2.52,bw-.15),(-2.52,-.30),(-1.02,-.18)] if s<0 else [(1.02,-.18),(2.52,-.30),(2.52,bw-.15)],S,y=12.32); two(.92,2.44,12.36,12.7,-.22) if s>0 else None
            two(.70,2.10,12.70,13.12,-.34); two(.70,2.28,12.70,12.86,-.24); two(.66,1.62,13.12,13.30,-.30); [sq(m,s*1.30,13.30,-.62,[(.24,0),(.24,.12),(.17,.18),(.16,.56),(.22,.62),(.22,.74),(0,.77)],S) for s in(-1,1)]
            m.box(-.74,.74,12.40,13.15,bw,-.32,S,bevel=.04); shield(m,0,12.62,-.34,.92,1.12,.20,S,inner='stone_ashlar~8E897F'); [volute(m,s*.60,13.05,-.40,.24,.16,S,hand=s) for s in(-1,1)]; [m.tube([(-.30,12.98+k*.19,-.20),(-.10,13.03+k*.19,-.19),(.10,12.95+k*.19,-.19),(.30,13.0+k*.19,-.20)],.022,S,n=5) for k in range(3)]
            m.lathe([(.26,13.78),(.30,13.86),(.30,13.94),(.24,13.98),(.30,14.16),(.18,14.30),(.05,14.36),(.07,14.44),(0,14.50)],10,S) if False else None
            with m.at(0,0,-.42): m.lathe([(.26,13.72),(.31,13.80),(.31,13.90),(.25,13.94),(.32,14.12),(.20,14.26),(.05,14.32),(.07,14.40),(0,14.46)],10,S)
            m.panel(Polygon(arch_ring(-.66,.66,8.82,10.80,.66,14)),'glass_win',bw-.24); r_=Polygon(arch_ring(-.68,.68,8.82,10.80,.68,14)); m.prism(unary_union([r_.difference(r_.buffer(-.075)),sbox(-.035,8.82,.035,11.45),sbox(-.68,10.74,.68,10.83),sbox(-.68,9.55,.68,9.61)]).intersection(r_),bw-.23,bw-.16,WD)
            # raking pole with the national colours
            m.tube([(.05,9.1,.32),(-.62,12.55,2.05)],.030,'metal_paint#lgrey',n=7); ellipsoid(m,-.63,12.62,2.08,.055,.055,.055,'brass',n=8,k=6); flag(m,-.60,12.45,2.00,-2.3,1.55,1.0,droop=.75)
            for s in(-1,1): # three-lamp clusters
                m.tube([(s*2.465,3.95,-.18),(s*2.465,4.02,.18),(s*2.465,4.35,.34)],.030,'bronze',n=6); m.box(s*2.465-.09,s*2.465+.09,3.75,4.25,-.30,-.16,'bronze',bevel=.02)
                for dx,y,zz in((0,5.12,.36),(-.42,4.86,.30),(.42,4.86,.30)):
                    if dx: m.tube([(s*2.465,4.05,.14),(s*2.465+dx*.6,4.02,.24),(s*2.465+dx,4.24,.30)],.020,'bronze',n=5)
                    m.lathe if False else lantern(m,s*2.465+dx,y,zz,.66,'bronze')
        # steps, vestibule floor, side rail; the open doorway is closed by the two leaves
        m.box(-1.62,1.62,-1,.30,bw-1.2,-.02,'granite',bevel=.02); m.box(-3.1,3.1,-1,.0,0,.75,'granite',bevel=.02); m.box(-2.6,2.6,-1,.15,-.02,.38,'granite',bevel=.02); m.panel((-1.50,3.93,1.50,5.8),'plaster~3A352E',bw-.62,solid=True)
        with m.nosolid(): m.tube([(3.0,.0,.30),(3.0,.92,.30),(3.0,.92,2.2),(3.0,.0,2.2)],.022,'brass',n=6); [m.tube([(3.0,0,z),(3.0,.92,z)],.014,'iron',n=5) for z in(.68,1.06,1.44,1.82)]
    ya=math.atan2(fP[2][0],fP[2][1]); n=fP[2]
    for s,hg in((-1,'left'),(1,'right')):
        lf=leaf(f'door_palacio_{hg[0]}',1.465,3.60,WD,t=.09,style='panel',hinge=hg,rows=(1.1,1,1,.7),cols=2,fr=.11,handle='brass'); q=np.array(at_(fP,cx+s*1.468,bw-.40)); B.door('portal_'+hg[0],q[0],.31,q[1],ya,1.465,3.60,lf,hinge=hg,open=1.5*(-1 if hg=='left' else 1))
def tower(m,B,fP):
    c=tower_c(fP); d,n=fP[1],fP[2]; M=np.eye(4); M[:3,0]=d[0],0,d[1]; M[:3,2]=n[0],0,n[1]; M[:3,3]=c[0],0,c[1]; w=2.19; r4=range(4)
    with m.at(M=M):
        # base tier: yellow block with white bracket clusters on the corners
        hw=3.70; zf=w-.06; zb=zf-5.9; BL_=sbox(-hw,zb,hw,zf); m.extrude(BL_.buffer(-.02),12.8,15.45,YL,top='w:roof_concrete_dusty~A39B8E',grid=2.5)
        def cluster(sx,sz,cx,cz,pr=.16):
            """L-shaped pair of bracket panels on one corner of the tier, cornice block and pinnacles above"""
            with m.nosolid():
                for ax in(0,1): # ax 0: panels on the front/back face, 1: on the side face
                    for k in(0,1):
                        t=.36+k*.72
                        for y0,y1,ww,p in((14.42,15.34,.60,pr),(14.26,14.42,.68,pr+.07),(14.10,14.26,.52,pr*.8),(13.96,14.10,.30,pr*.5)):
                            u0,u1=cx-sx*(t-ww/2),cx-sx*(t+ww/2) 
                            if ax==0: m.box(min(u0,u1),max(u0,u1),y0,y1,min(cz,cz+sz*p),max(cz,cz+sz*p),WH,bevel=.018)
                            else: v0,v1=cz-sz*(t-ww/2),cz-sz*(t+ww/2); m.box(min(cx,cx+sx*p),max(cx,cx+sx*p),y0,y1,min(v0,v1),max(v0,v1),WH,bevel=.018)
                a=1.50; q=sbox(min(cx+sx*.14,cx-sx*a),min(cz+sz*.14,cz-sz*a),max(cx+sx*.14,cx-sx*a),max(cz+sz*.14,cz-sz*a)); m.sweep([(0,0),(.08,.02),(.10,.12),(.22,.20),(.34,.24),(.36,.36),(.44,.44),(0,.46)],ring_xz(q),WH,closed=True,y=15.26); m.floor(q,15.71,WH)
                for ax,ay in((.30,.30),(1.05,.30),(.30,1.05)):
                    x,z=cx-sx*ax,cz-sz*ay; m.box(x-.32,x+.32,15.70,16.50,z-.32,z+.32,WH,bevel=.02); sq(m,x,16.42,z,[(.32,0),(.42,.10),(.42,.22),(.34,.27),(0,.28)])
                    fin(m,x,16.68,z,.98 if ax==ay else .78)
        for sx in(-1,1): cluster(sx,1,sx*hw,zf); cluster(sx,-1,sx*hw,zb)
        with m.nosolid(): 
            for sx in(-1,1): p=[(sx*hw,zb+1.4),(sx*hw,zf-1.4)]; p=p if sx<0 else p[::-1]; m.sweep([(0,0),(.08,.02),(.10,.12),(.22,.20),(.34,.24),(.36,.36),(.44,.44),(0,.46)],p,WH,y=15.26); m.box(sx*hw-.18,sx*hw+.18,15.70,16.2,zb+1.5,zf-1.5,WH,bevel=.02)
            m.sweep([(0,0),(.08,.02),(.10,.12),(.22,.20),(.34,.24),(.36,.36),(.44,.44),(0,.46)],[(hw-1.4,zb),(-hw+1.4,zb)],WH,y=15.26)
        # shaft with clocks and one slit window
        m.box(-w,w,12.8,23.75,-w,w,YL,skip='yY')
        for k in r4:
            with m.at(yaw=k*PI/2),m.nosolid():
                y=20.95; I='metal_paint~2B2723'; R=lambda a,b:Point(0,y).buffer(a,quad_segs=10).difference(Point(0,y).buffer(b,quad_segs=10))
                m.panel(Point(0,y).buffer(.70,quad_segs=8),'plaster~D9D5C6',w+.004); 
                with m.lod(MID): m.prism(R(.70,.645),w,w+.05,I,smooth=30); m.prism(R(.455,.42),w,w+.045,I,smooth=30)
                with m.lod(L0|L1):
                    for j in range(12): a=j*PI/6; u=np.array([math.sin(a),math.cos(a)]); t=np.array([u[1],-u[0]]); m.prism(unary_union([LineString([u*.47+t*v+[0,y],u*.64+t*v+[0,y]]).buffer(.013,cap_style=2) for v in((0,) if j%3 else (-.045,0,.045))]),w,w+.04,I)
                for a,q,b in((-.96,.36,.034),(.18,.56,.026)): u=np.array([math.sin(a),math.cos(a)]); t=np.array([u[1],-u[0]])*b; m.prism([tuple(-u*.12+t+[0,y]),tuple(-u*.12-t+[0,y]),tuple(u*q-t*.2+[0,y]),tuple(u*q+t*.2+[0,y])],w+.05,w+.065,'brass')
        with m.at(yaw=PI): m.panel((-.3,17.2,.3,18.2),'glass_win',w+.004); architrave(m,-.3,.3,17.2,18.2,.10,.05,WH)
        with m.at(0,.56,0):
            # gallery: bracket table with round recesses, cornice, balustrade
            with m.nosolid():
                for k in r4:
                    with m.at(yaw=k*PI/2):
                        q=[-1.83,-1.0,-.34,.34,1.0,1.83] if False else [-1.85,-.93,0,.93,1.85]
                        m.prism(sbox(-w-.30,22.02,w+.30,22.98).difference(unary_union([Point((a+b)/2,22.45).buffer((b-a)/2-.24,quad_segs=8).union(sbox((a+b)/2-(b-a)/2+.24,21,(a+b)/2+(b-a)/2-.24,22.45)) for a,b in zip(q,q[1:])])),w,w+.30,WH,smooth=30); m.panel((-w,21.9,w,22.98),'plaster~D5CDBA',w+.012)
                        for x in q:
                            for y0,y1,ww,p in((22.02,22.92,.50,.36),(21.86,22.02,.58,.40),(21.70,21.86,.42,.28),(21.56,21.70,.24,.15)): m.box(x-ww/2,x+ww/2,y0,y1,w-.01,w+p,WH,bevel=.018,skip='z')
                q=sbox(-w-.34,-w-.34,w+.34,w+.34); m.sweep([(0,0),(.06,.02),(.08,.10),(.20,.18),(.36,.22),(.38,.33),(.46,.42),(0,.44)],ring_xz(q),WH,closed=True,y=22.94); m.floor(q.buffer(.4,join_style=2),23.36,WH)
            e=w+.38; z0=23.38; balustrade(m,[(-e,z0,e),(e,z0,e),(e,z0,-e),(-e,z0,-e)],h=.92,mat=WH,closed=True,gap=.21,r=.062,simple=True)
            with m.nosolid():
                for k in r4:
                    with m.at(yaw=k*PI/2):
                        m.box(e-.26,e+.26,z0,z0+1.02,e-.26,e+.26,WH,bevel=.02); fin(m,e,z0+1.02,e,.72)
                        for x in(-.84,.84): m.box(x-.21,x+.21,z0,z0+.98,e-.20,e+.20,WH,bevel=.02); sq(m,x,z0+.98,e,[(.17,0),(.12,.08),(0,.13)])
            # belfry
            v=1.50; yb=z0
            for k in r4:
                with m.at(yaw=k*PI/2):
                    with m.at(0,0,v): m.prism(sbox(-v,yb,v,27.12).difference(Polygon(arch_ring(-.565,.565,yb+.02,26.03,.565,14))),-.36,0,YL,back=YL,smooth=25)
                    with m.nosolid():
                        architrave(m,-.565,.565,25.95,26.03,.13,.06,WH,.565,foot=False)
                        for s in(-1,1):
                            for y0,y1,ww,p in((26.42,27.1,.62,.14),(26.28,26.42,.70,.20),(26.14,26.28,.50,.12),(26.02,26.14,.28,.07)): x=s*(v-.31); m.box(x-ww/2,x+ww/2,y0,y1,v,v+p,WH,bevel=.018,skip='z')
            with m.nosolid():
                q=sbox(-v-.10,-v-.10,v+.10,v+.10); m.sweep([(0,0),(.06,.02),(.08,.10),(.18,.17),(.32,.20),(.34,.32),(.42,.42),(0,.44)],ring_xz(q),WH,closed=True,y=27.08); m.floor(q.buffer(.38,join_style=2),27.50,WH); m.floor(sbox(-v,-v,v,v),27.06,'plaster~CDBF9C',down=True)
                for sx in(-1,1):
                    for sz in(-1,1): fin(m,sx*(v-.02),27.50,sz*(v-.02),.74); fin(m,sx*(v-.66),27.50,sz*(v-.02),.68); fin(m,sx*(v-.02),27.50,sz*(v-.66),.68)
                sq(m,0,27.50,0,[(1.12,0),(1.12,.16),(.98,.22),(.66,.42),(.46,.72),(.36,1.05),(0,1.12)]); m.lathe([(.44,24.9),(.45,24.96),(.36,25.1),(.29,25.4),(.24,25.62),(.10,25.74),(0,25.76)],16,'bronze'); m.box(-1.3,1.3,25.76,25.92,-.08,.08,'wood_dark')
        m.wbox(-hw,hw,12.8,15.6,zb,zf,'stone'); m.wbox(-w,w,15.6,23.92,-w,w,'stone')
if __name__=='__main__': build().finish(dist=2.5,dirt=.12)
