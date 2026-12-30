"""Office tower on Av. Larco without a name outside (inside the missions it houses the invented developer Grupo Farallón).  Original design: a chiselled glass prism with irregular 'strata' bands, bronze fins and a
stone service spine, on the footprint of an office block at the corner of Av. Larco and the Malecón.  Double-height lobby, fourteen fitted office floors, lift, emergency stair and a top-floor office with terrace."""
from farallon_offices import DEPARTMENTS, offices
from lm import *; from parts import *; from stalls import C,fab,FAB; from rooms import *; from market import pr,num
BRZ='metal_paint#5A4632'; STN='w:stone_clad_beige'; SPD='metal_paint#3A3028'; GRA='w:floor_marble'; WHT='plaster#F4F1EA'; WOOD='wood_oak'; DKW='wood_dark'
V=[(-8.80,-17.87),(-13.13,-7.79),(-3.09,-.79),(11.95,1.89),(14.32,-13.48)]; YL=8.4; FH=3.7; NF=14; YT=YL+NF*FH; YR=YT+5.4
def build():
    B=LM('farallon_tower'); m,i=B.m,B.i; gs=lambda x,z:float(B.gh(np.array([x],float),np.array([z],float))[0]); rs=np.random.RandomState(8); m._solid='glass'; i._solid='stone'
    c0=np.mean(V,0); R0=[np.array(p) for p in ring_xz(Polygon(V))]; idx={tuple(np.round(p,2)):k for k,p in enumerate(V)}; ord_=[idx[tuple(np.round(p,2))] for p in R0]     # ring order: outside on the right hand
    mv=lambda d:[p+(c0-p)/np.hypot(*(c0-p))*d.get(k,0) for k,p in zip(ord_,R0)]
    K=[(YL,mv({})),(34.3,mv({1:1.7,3:2.0,0:.4})),(YT,mv({2:1.9,4:1.4,0:.6})),(YR+2.6,mv({1:1.2,2:2.6,3:.9,4:2.0,0:1.6}))]
    def ring(y):
        for (y0,a),(y1,b) in zip(K[:-1],K[1:]):
            if y<=y1+1e-6: t=(y-y0)/(y1-y0); return [p+(q-p)*t for p,q in zip(a,b)]
        return K[-1][1]
    n5=5; NAME={}; 
    for k in range(5): a,b=ord_[k],ord_[(k+1)%5]; NAME[k]={frozenset((0,1)):'W',frozenset((1,2)):'SW',frozenset((2,3)):'S',frozenset((3,4)):'E',frozenset((4,0)):'N'}[frozenset((a,b))]
    top={0:YR+.9,1:YR+1.7,2:YR+3.4,3:YR+2.6,4:YR+1.1}                                                     # chiselled crown heights per corner
    cols={k:max(3,round(math.dist(R0[k],R0[(k+1)%5])/1.5)) for k in range(5)}; P3=lambda q,y:(q[0],y,q[1])
    # ------------------------------------------------------------------ curtain wall
    sp=[.55,1.25,.70,1.75,.60,.95,1.45,.55,1.10,.65,1.60,.75,1.30,.60]
    def pane(p,mat,n0,jit=.006):
        p=np.asarray(p); n=n0+rs.normal(0,jit,3); n/=np.linalg.norm(n); m.add(p,np.tile(n,(4,1)),[(0,0),(1,0),(1,1),(0,1)],[(0,1,2),(0,2,3)],mat)
    for f in range(NF):
        y0,y1=YL+f*FH,YL+(f+1)*FH; r0,r1=ring(y0),ring(y1); s=sp[f]; ys=y0+s; rm=ring(ys)
        for k in range(5):
            a0,b0,a1,b1,am,bm=r0[k],r0[(k+1)%5],r1[k],r1[(k+1)%5],rm[k],rm[(k+1)%5]; n=cols[k]; nn=np.cross(np.array(P3(b0,y0))-P3(a0,y0),np.array(P3(a1,y1))-P3(a0,y0)); nn/=np.linalg.norm(nn)
            stone=NAME[k]=='N'
            with m.lod(L0|L1):
                for c in range(n):
                    u0,u1=c/n,(c+1)/n; q=[a0+(b0-a0)*u0,a0+(b0-a0)*u1,am+(bm-am)*u1,am+(bm-am)*u0,a1+(b1-a1)*u1,a1+(b1-a1)*u0]
                    if stone and .20<(u0+u1)/2<.78: continue
                    pane([P3(q[0],y0),P3(q[1],y0),P3(q[2],ys),P3(q[3],ys)],SPD,nn,.003); pane([P3(q[3],ys),P3(q[2],ys),P3(q[4],y1),P3(q[5],y1)],(lambda v:'em_win' if v<.17 else 'glass_blind' if v<.30 else 'glass_win')(rs.rand()),nn)
            with m.lod(L2):
                m.quad(P3(a0,y0),P3(b0,y0),P3(bm,ys),P3(am,ys),SPD,solid=False); m.quad(P3(am,ys),P3(bm,ys),P3(b1,y1),P3(a1,y1),'glass_win',solid=False)
            m.wtri([P3(a0,y0),P3(b0,y0),P3(b1,y1),P3(a1,y1)],[(0,1,2),(0,2,3)],'glass')
            with m.lod(MID),m.nosolid():                                                                  # floor caps
                m.tube([P3(am+(am-c0)*.004,ys),P3(bm+(bm-c0)*.004,ys)],.05,BRZ,n=4,cap=False)
    for (y0,_),(y1,_) in zip(K[:2],K[1:3]):                                                               # bronze fins
        r0,r1=ring(y0),ring(y1)
        for k in range(5):
            n=cols[k]; u=(r0[(k+1)%5]-r0[k]); u/=np.hypot(*u); nm=np.array([-u[1],u[0]])
            for c in range(n+1):
                t=c/n; 
                if NAME[k]=='N' and .20<t<.78: continue
                p,q=r0[k]+(r0[(k+1)%5]-r0[k])*t,r1[k]+(r1[(k+1)%5]-r1[k])*t; d=.34 if c%3==0 else .14; w=.035
                with m.lod(L0|L1 if c%3==0 else L0):
                    A,D=[P3(v+u*w*s+nm*e,y) for v,y,s,e in((p,y0,-1,0),(q,y1,-1,0))],None; g=lambda v,y,s,e:P3(v+u*w*s+nm*e,y); m.quad(g(p,y0,-1,d),g(p,y0,1,d),g(q,y1,1,d),g(q,y1,-1,d),BRZ,solid=False); m.quad(g(p,y0,-1,0),g(p,y0,-1,d),g(q,y1,-1,d),g(q,y1,-1,0),BRZ,solid=False); m.quad(g(p,y0,1,d),g(p,y0,1,0),g(q,y1,1,0),g(q,y1,1,d),BRZ,solid=False)
    # ------------------------------------------------------------------ stone service spine on the north side
    k=[q for q in range(5) if NAME[q]=='N'][0]; E_,A_=R0[k],R0[(k+1)%5]; L=math.dist(E_,A_); X0,X1=4.2,18.2
    with m.face(tuple(E_),tuple(A_)):
        with m.solid('stone'): 
            m.panel((X0,-1.5,X1,YR+5.4),STN,.55,grid=5.); [m.quad(*q,STN,nv=14,solid=True) for q in(((X0,-1.5,-6.),(X0,-1.5,.55),(X0,YR+5.4,.55),(X0,YR+5.4,-6.)),((X1,-1.5,.55),(X1,-1.5,-6.),(X1,YR+5.4,-6.),(X1,YR+5.4,.55)))]; m.panel((X0,YR,X1,YR+5.4),STN,-5.6,back=True,grid=5.); m.quad((X0,YR+5.4,.55),(X1,YR+5.4,.55),(X1,YR+5.4,-6.),(X0,YR+5.4,-6.),'w:roof_concrete_dusty')
        with m.nosolid():
            for f in range(-1,NF+1): 
                y=YL+f*FH+.02 if f>=0 else 4.4; m.box(X0-.02,X1+.02,y-.02,y+.02,.53,.565,BRZ,skip='zyY'); m.box(13.9,14.3,y+1.0,y+2.9,.50,.56,'em_win' if f%4==1 else 'glass_win',skip='z')
        with m.at((X0+X1)/2,YR+3.55,.56): m.prism(sbox(-1.1,-1.1,1.1,1.1),0,.10,BRZ); art(m,'logo_farallon',0,0,.105,w=2.0,em=True)
        with m.at((X0+X1)/2,YR+3.55,-5.61,yaw=PI): art(m,'logo_farallon',-4.6,0,.10,w=2.4,em=True)
        with m.at(X0-.01,YR+3.3,-2.8,yaw=-PI/2): art(m,'logo_farallon',0,0,.06,w=2.6,em=True)
    # ------------------------------------------------------------------ crown, roof
    rT=ring(YT); tp=ring(YR+2.6); ro=Polygon([tuple(p) for p in ring(YR)]); m.floor(ro.buffer(-.1),YR+.30,'w:roof_membrane',grid=4.); m.floor(ro.buffer(-.05),YR-.10,WHT,down=True,grid=3.); 
    for k in range(5):
        a,b=rT[k],rT[(k+1)%5]; o0,o1=ord_[k],ord_[(k+1)%5]; ya,yb=top[o0],top[o1]; at=lambda p,q,y:p+(q-p)*(y-YT)/(YR+2.6-YT); a1,b1=at(a,tp[k],ya),at(b,tp[(k+1)%5],yb); open_=NAME[k] in('SW','S'); n=cols[k]; nn=np.cross(np.array(P3(b,YT))-P3(a,YT),np.array(P3(a1,ya))-P3(a,YT)); nn/=np.linalg.norm(nn); u=(b-a)/np.hypot(*(b-a)); nm=np.array([-u[1],u[0]])
        for c in range(n):
            u0,u1=c/n,(c+1)/n; 
            if NAME[k]=='N' and .20<(u0+u1)/2<.78: continue
            p0,p1,q0,q1=a+(b-a)*u0,a+(b-a)*u1,a1+(b1-a1)*u0,a1+(b1-a1)*u1; h0,h1=ya+(yb-ya)*u0,ya+(yb-ya)*u1; yr=YR+.02; s0,s1=(yr-YT)/(h0-YT),(yr-YT)/(h1-YT); r0,r1=p0+(q0-p0)*s0,p1+(q1-p1)*s1
            if not open_: 
                pane([P3(p0,YT),P3(p1,YT),P3(r1,yr),P3(r0,yr)],'glass',nn,.004)
                with m.lod(L2): pane([P3(p0,YT),P3(p1,YT),P3(r1,yr),P3(r0,yr)],'glass_win',nn,.004)
            pane([P3(r0,yr+.35),P3(r1,yr+.35),P3(q1,h1),P3(q0,h0)],'glass_green',nn,.004)
            m.quad(P3(r0,yr-.15),P3(r1,yr-.15),P3(r1,yr+.35),P3(r0,yr+.35),SPD,solid=False); m.quad(P3(r1,yr-.15),P3(r0,yr-.15),P3(r0,yr+.35),P3(r1,yr+.35),SPD,solid=False)
        for c in range(n+1):
            t=c/n
            if NAME[k]=='N' and .20<t<.78 or open_ and c%3: continue
            p,q,h=a+(b-a)*t,a1+(b1-a1)*t,ya+(yb-ya)*t; d=.34 if c%3==0 else .14; g=lambda v,y,s,e:P3(v+u*.035*s+nm*e,y)
            with m.lod(MID),m.nosolid(): m.quad(g(p,YT,-1,d),g(p,YT,1,d),g(q,h,1,d),g(q,h,-1,d),BRZ); m.quad(g(p,YT,-1,-.1),g(p,YT,-1,d),g(q,h,-1,d),g(q,h,-1,-.1),BRZ); m.quad(g(p,YT,1,d),g(p,YT,1,-.1),g(q,h,1,-.1),g(q,h,1,d),BRZ); m.quad(g(p,YT,1,-.1),g(p,YT,-1,-.1),g(q,h,-1,-.1),g(q,h,1,-.1),BRZ)
        m.tube([P3(a1,ya),P3(b1,yb)],.07,BRZ,n=6); m.wtri([P3(a,YR+.2),P3(b,YR+.2),P3(b1,yb),P3(a1,ya)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'glass')
        m.quad(P3(a,YT-.35),P3(b,YT-.35),P3(b,YT+.06),P3(a,YT+.06),SPD,solid=False)
        if not open_: m.wtri([P3(a,YT),P3(b,YT),P3(b1,YR),P3(a1,YR)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'glass')
        with m.nosolid(): m.tube([P3(a*.98+c0*.02,YR+.42),P3(b*.98+c0*.02,YR+.42)],.03,'em_warm',n=4)                         # crown glow line
    B.light(c0[0],YR+1.6,c0[1],5200,(1,.72,.40),24,note='crown glow')
    for id,x,z in(('ac_roof',5.5,-6),('ac_roof',7.6,-6.4),('vent_turbine',2.6,-8.0),('antenna_cell',9.6,-9.2),('water_tank_concrete',-6.5,-10.2)): B.prop(id,x,YR+.30,z,.18)
    # ------------------------------------------------------------------ ground floor: recessed glass lobby, columns, canopy
    Lp=Polygon([tuple(p) for p in R0]).buffer(-1.0,join_style=2); lr=[np.array(p) for p in ring_xz(Lp)]; g0=min(gs(*p) for p in R0)
    with m.solid('stone'): B.pad(Polygon(V).buffer(.55,join_style=2),0.,'granite',2.0,kerb='granite_dark',kw=.3,deep=1.5)
    # The stone spine reaches the pavement. Its stair and lift shaft run
    # through both the recessed north wall and the canopy's inner soffit.
    axis=(A_-E_)/math.dist(A_,E_)
    outward=np.array([-axis[1],axis[0]])
    spine=Polygon([E_+axis*x+outward*z for x,z in ((X0,-5.4),(X1,-5.4),(X1,.2),(X0,.2))])
    m.floor(Polygon(V).buffer(-.02).difference(Lp.buffer(-.2)).difference(spine),YL-.35,BRZ,down=True,grid=3.,solid=False)
    for k in range(5): a,b=R0[k],R0[(k+1)%5]; m.quad(P3(a,YL-.35),P3(b,YL-.35),P3(b,YL+.02),P3(a,YL+.02),SPD,solid=False)
    ent=None
    for k in range(5):
        a,b=lr[k],lr[(k+1)%5]; L=math.dist(a,b); u=(b-a)/L; nm=np.array([-u[1],u[0]]); side='E' if nm[0]>.9 else 'N' if nm[1]<-.9 else 'S' if nm[1]>.9 else 'W' if nm[0]<-.8 else 'SW'
        with m.face(tuple(a),tuple(b)),m.solid('glass'):
            if side=='N':
                offset=float((a-E_)@axis)
                for left,right in ((0,X0-offset),(X1-offset,L)):
                    panel=sbox(left,0,right,YL-.35)
                    m.panel(panel,STN,0,grid=4.)
                    m.panel(panel,WHT,-.2,back=True,grid=4.)
                continue
            n=max(2,round(L/1.9)); door=(L/2-1.15,L/2+1.15) if side=='E' else None; P=sbox(0,0,L,YL-.35); P=P.difference(sbox(door[0],-.1,door[1],2.75)) if door else P; m.panel(P,'glass',0)
            with m.nosolid():
                for c in range(n+1): x=L*c/n; (m.box(x-.035,x+.035,0,YL-.35,-.16,.04,BRZ,skip='yY') if not(door and door[0]-.2<x<door[1]+.2) else m.box(x-.035,x+.035,2.75,YL-.35,-.16,.04,BRZ,skip='yY'))
                for y in(2.75,5.4): m.box(0,L,y,y+.07,-.12,.03,BRZ)
                m.box(0,door[0],0,.10,-.12,.03,BRZ) if door else m.box(0,L,0,.10,-.12,.03,BRZ); m.box(door[1],L,0,.10,-.12,.03,BRZ) if door else None
            if door:
                ent=(a+u*L/2,u,nm); 
                with m.nosolid(): [m.box(x-.06,x+.06,0,2.8,-.14,.08,BRZ) for x in door]; m.box(L/2-3.4,L/2+3.4,3.05,3.35,-.1,3.0,BRZ,bevel=.03); m.box(L/2-3.2,L/2+3.2,3.03,3.05,.2,2.8,'em_soft'); art(m,'farallon',L/2,3.75,3.02,w=2.4) if False else text3d(m,'OFICINAS','Poppins-SemiBold',L/2,3.52,.34,.05,'steel',2.88)
                dl=leaf('puerta_vidrio_corp_l',1.10,2.70,'metal_paint#5A4632',style='glass',hinge='left',rows=(1,),fr=.06,handle='steel'); dr=leaf('puerta_vidrio_corp_r',1.10,2.70,'metal_paint#5A4632',style='glass',hinge='right',rows=(1,),fr=.06,handle='steel'); yw=math.atan2(nm[0],nm[1]); p=a+u*door[0]-nm*.05; B.door('lobby_l',p[0],.0,p[1],yw,1.10,2.70,dl,hinge='left'); p=a+u*door[1]-nm*.05; B.door('lobby_r',p[0],.0,p[1],yw,1.10,2.70,dr,hinge='right')
                for x in(L/2-2.4,L/2+2.4): B.light(*m.pt((x,2.9,1.6))[0],1400,(1,.86,.66),8)
    for k in range(5):                                                                                    # corner + edge columns
        a,b=R0[k],R0[(k+1)%5]; L=math.dist(a,b); u=(b-a)/L; nm=np.array([-u[1],u[0]])
        for t in((.0,.5) if NAME[k]!='N' else (.0,)):
            if NAME[k]=='E' and t==.5: continue
            p=a+(b-a)*t+(c0-(a+(b-a)*t))/np.hypot(*(c0-(a+(b-a)*t)))*.62; 
            with m.solid('stone'): m.cyl(p[0],p[1],.34,0,YL-.34,'concrete_smooth#CFC9BC',n=20,cap=False)
    # sign slab on the Larco corner
    q=np.array([16.6,-1.0]); B.prop('planter_concrete',16.2,gs(16.2,-10.5),-10.5,PI/2); B.prop('planter_concrete',16.0,gs(16.,-3.6),-3.6,PI/2)
    with m.at(16.9,gs(16.9,.6),.6,yaw=1.05): m.box(-1.6,1.6,-.6,1.25,-.18,.18,STN,bevel=.02); art(m,'farallon',0,.72,.185,w=2.6)
    interior(B,i,gs,rs,dict(Lp=Lp,rT=rT,ro=ro,E=E_,A=A_,X0=X0,X1=X1,ent=ent,ring=ring,NAME=NAME,cols=cols))
    p,u,nm=ent; o=p+nm*4.5; B.np('calle',o[0],gs(*o),o[1],'entrance',links=['puerta']); B.np('puerta',p[0],0,p[1],'path',links=['lobby']); B.np('lobby',4.5,0,-5.2,'path',links=['puerta'])
    B.cam('street',(33,1.8,10),(3,17,-8),70); B.cam('corner',(30,2.2,-24),(2,24,-7),82); B.cam('aerial',(46,88,46),(1,44,-8),54); B.cam('entrance',(24,1.7,-9.5),(8,3.6,-5),66); B.cam('seaside',(-34,30,44),(1,40,-8),60); B.cam('crown',(20,YR+7,20),(-1,YT+2.6,-7),64)
    B.cam('lobby',(4.6,1.65,-4.4),(-10,3.3,-10.6),82,int=1,ev=.7); B.cam('lobby2',(-7.5,1.65,-8.6),(8,2.6,-5),82,int=1,ev=.7); B.cam('office',(-3.4,YT+1.65,-10.6),(-9.6,YT+1.2,-7.0),86,int=1,ev=.8); B.cam('office2',(-11.0,YT+1.65,-9.0),(-3,YT+1.2,-12.4),84,int=1,ev=.8); B.cam('meeting',(11.6,YT+1.65,-9.8),(5.5,YT+1.1,-3),80,int=1,ev=.8); B.cam('gallery',(4.4,YT+1.65,-3.4),(1.8,YT+1.5,-9.6),84,int=1,ev=.8)
    B.sun=[44,215]; B.notes='Own design with neutral signs; the company inside exists only in the story. Replaces the office block OSM 636402602; taller than the real one (71 m to the spine) for the story. The lift and emergency stair connect the lobby, fourteen office floors and the executive suite.'; return B
def maquette(m,y):
    """white presentation model of the developer's malecon project under acrylic"""
    m.box(-1.25,1.25,0,.86,-.75,.75,'wood_paint#2B2F31',bevel=.01); m.box(-1.3,1.3,.86,.90,-.8,.8,'metal_paint#white')
    with m.nosolid():
        for k in range(6): m.extrude(Polygon([(-1.2,-.7),(1.2,-.7),(1.2,.02+.07*k),(.5,.10+.055*k),(-.1,-.02+.08*k),(-.7,.08+.05*k),(-1.2,.0+.07*k)][::1]).buffer(0),.90+.05*(5-k),.95+.05*(5-k),'paper')
        for x,z,w,h in((-.9,-.45,.16,.52),(-.62,-.38,.13,.66),(-.35,-.5,.18,.44),(.0,-.4,.14,.78),(.28,-.48,.15,.58),(.62,-.36,.13,.70),(.92,-.48,.17,.48)): m.box(x-w/2,x+w/2,1.2,1.2+h,z-w/2,z+w/2,'glass_poly' if h>.6 else 'paper')
        for k in range(26): x,z=-1.1+.088*k,-.12+.10*math.sin(k*1.7); ellipsoid(m,x,1.215 if z<-.02 else 1.05,z,.022,.03,.022,'leaf_ds',n=5,k=3,c=(.35,.5,.25))
        m.box(-1.27,1.27,.90,2.10,-.77,.77,'glass',skip='y')
def interior(B,i,gs,rs,G):
    Lp,rT,ro,E_,A_,X0,X1,ent=[G[k] for k in('Lp','rT','ro','E','A','X0','X1','ent')]; H=YL-.45; P=lambda id,x,z,yaw=0.,h=0.,y=0.,**k:B.prop(id,x,y+h,z,yaw,**k)
    m=i; face=lambda:i.face(tuple(E_),tuple(A_)); tq=lambda x,z:(lambda p:(float(p[0]),float(p[2])))((np.array([[x,0,z]])@FM[:3,:3].T+FM[:3,3])[0])
    with face(): FM=i.M.copy()
    yaw_core=math.atan2(FM[0,2],FM[2,2])                                                                  # +Z of the core frame (north)
    CO=Polygon([tq(x,z) for x,z in((X0,-5.4),(X1,-5.4),(X1,.2),(X0,.2))])
    with i.solid('stone'): i.floor(Lp.buffer(.1).difference(CO.buffer(-.05)),.012,GRA,grid=2.4); 
    with i.nosolid():
        i.floor(Lp.buffer(.1).difference(CO.buffer(-.05)),H,WHT,down=True,grid=2.8)
        for k in range(9): x=-9+2.4*k; [i.box(x-.03,x+.03,H-.05,H,-14+1.2*0,.6,'em_soft',skip='Y') for _ in(0,) if False]
        for g in polys(Lp.buffer(-1.1,join_style=2).difference(Lp.buffer(-1.25,join_style=2)).difference(CO.buffer(.3))): i.floor(g,H-.02,'em_soft',down=True)
    # Keep the original lobby and executive suite anchors. Intermediate
    # stops share the same service core, without crossing the shaft with slabs.
    lifts=(6.4,8.7,11.0); dv=15.5
    assert len(DEPARTMENTS)==NF
    mid=[(round(YL+j*FH,2),FH-.33,STN,'p'+str(j+1)) for j in range(NF)]
    levels=[(0.,H,STN,'pb'),*mid,(YT,YR-.12-YT,WOOD,'p15')]
    for y,h,mt,key in levels:
        with face(),i.at(0,y,0):
            ops=[opening(x-.55,x+.55,0,2.3,0) for x in lifts]+[opening(dv-.5,dv+.5,0,2.15,0)]
            Q=sbox(X0,0,X1,h).difference(unary_union([Polygon(o['ring']) for o in ops])); i.panel(Q,mt,-5.4,back=True,grid=2.4); i.prism(Q,-5.4,-5.2,mt,face=False)
            for x,s in((X0,-1),(X1,1)): i.quad(*(((x,0,-5.4),(x,0,.0),(x,h,.0),(x,h,-5.4)) if s>0 else ((x,0,.0),(x,0,-5.4),(x,h,-5.4),(x,h,.0)))[::-1] if False else (((x,0,.0),(x,0,-5.4),(x,h,-5.4),(x,h,.0)) if s>0 else ((x,0,-5.4),(x,0,.0),(x,h,.0),(x,h,-5.4))),mt,nu=3,nv=3)
            with i.nosolid():
                for x in lifts: i.prism(sbox(x-.68,0,x+.68,2.42).difference(sbox(x-.55,-.1,x+.55,2.3)),-5.44,-5.38,'steel',back='steel'); i.box(x+.95,x+1.03,1.05,1.25,-5.43,-5.40,'steel'); i.box(x-.18,x+.18,2.55,2.66,-5.43,-5.40,'plastic_black'); 
                i.prism(sbox(dv-.6,0,dv+.6,2.25).difference(sbox(dv-.5,-.1,dv+.5,2.15)),-5.44,-5.38,'steel',back='steel')
            for q,x in enumerate(lifts):                                                                   # cabins: the middle one works
                if q==1: i.box(x-.55,x+.55,-.04,.012,-5.365,-5.165,'granite_dark',skip='y')
                if q!=1: 
                    with i.solid('metal'): i.panel((x-.55,0,x+.55,2.3),'steel',-5.26,back=True); i.box(x-.006,x+.006,0,2.3,-5.275,-5.258,'steel_dark',solid=False)
            i.floor(sbox(X1-5.1,-5.37,X1-.1,-3.08),.012,'concrete_floor')
            i.floor(sbox(X1-5.1,-5.37,X1-.1,-3.15),h,WHT,down=True)
            i.quad((X1-5.1,0,-5.2),(X1-5.1,0,-.3),(X1-5.1,h,-.3),(X1-5.1,h,-5.2),WHT); i.quad((X1-.1,0,-.3),(X1-.1,0,-5.2),(X1-.1,h,-5.2),(X1-.1,h,-.3),WHT); i.panel(sbox(X1-5.1,0,X1-.1,h).difference(sbox(dv-.5,-.1,dv+.5,2.15)),WHT,-5.2)
        for q,x in enumerate(lifts):
            if q==1:
                for s,hg in((-1,'left'),(1,'right')):
                    M_=Mesh('ascensor_'+hg[0]); w=.552; M_._solid='metal'; M_.box(0 if s<0 else -w,w if s<0 else 0,0,2.3,-.02,.02,'steel'); c=tq(x+s*.55,-5.28); B.door(f'ascensor_{key}_{hg[0]}',c[0],y,c[1],yaw_core+0,w,2.3,M_,kind='slide',hinge=hg,open=.52,auto='lift',slide=[round(-.52 if s<0 else .52,2),0,0])
    # lift shaft + car (car is a node so the engine can move it)
    x=lifts[1]
    with face():
        with i.solid('metal'):
            car=Mesh('ascensor_cabina'); 
        with i.nosolid(): i.quad((x-.85,0,-3.5),(x+.85,0,-3.5),(x+.85,YT+3,-3.5),(x-.85,YT+3,-3.5),'concrete_smooth'); i.quad((x-.85,0,-5.2),(x-.85,0,-3.5),(x-.85,YT+3,-3.5),(x-.85,YT+3,-5.2),'concrete_smooth'); i.quad((x+.85,0,-3.5),(x+.85,0,-5.2),(x+.85,YT+3,-5.2),(x+.85,YT+3,-3.5),'concrete_smooth')
        for y0,y1 in zip([v[0]+2.3 for v in levels],[v[0] for v in levels[1:]]+[YT+3]): i.quad((x+.85,y0,-5.2),(x-.85,y0,-5.2),(x-.85,y1,-5.2),(x+.85,y1,-5.2),'concrete_smooth',solid=False)
    car._solid='metal'; car.box(-.74,.74,-.06,0,-.76,.76,'granite_dark'); car.quad((-.74,0,-.76),(.74,0,-.76),(.74,2.35,-.76),(-.74,2.35,-.76),'mirror'); car.quad((-.74,0,.76),(-.74,0,-.76),(-.74,2.35,-.76),(-.74,2.35,.76),DKW); car.quad((.74,0,-.76),(.74,0,.76),(.74,2.35,.76),(.74,2.35,-.76),DKW); car.floor(sbox(-.74,-.76,.74,.76),2.35,'steel',down=True); 
    with car.nosolid(): car.box(-.5,.5,2.32,2.35,-.5,.5,'em_soft',skip='Y'); car.tube([(-.68,.95,-.70),(.68,.95,-.70)],.018,'steel',n=6); car.box(.70,.74,.95,1.45,.30,.50,'steel'); [car.box(.695,.70,1.02+.055*k,1.05+.055*k,.36+.06*(k%2),.39+.06*(k%2),'em_aji') for k in range(7)]
    with car.nosolid():
        for s in (-1,1):
            car.box(s*.74,s*.55,0,2.35,.67,.70,'steel_dark')
        car.box(-.55,.55,2.29,2.35,.67,.70,'steel_dark')
        car.box(-.62,.62,.088,.108,-.757,-.749,'em_soft')
    cp=tq(x,-4.40)
    B.extra.append(car)
    stops=[dict(id=key,y=round(y,2)) for y,_,_,key in levels]
    for stop,(es,en,*_) in zip(stops[1:-1],DEPARTMENTS):
        stop['detail']=dict(es=es,en=en)
    stops[0]['detail']=dict(es='Recepción y salida',en='Reception and exit')
    stops[-1]['detail']=dict(es='Gerencia y terraza',en='Executive suite and terrace')
    B.anim.append(dict(node='ascensor_cabina',kind='lift',pos=[round(cp[0],3),0.,round(cp[1],3)],
                       yaw=round(yaw_core+PI,4),stops=stops,speed=3.5,
                       doors={key:['ascensor_'+key+'_l','ascensor_'+key+'_r'] for _,_,_,key in levels},
                       note='car model origin = floor centre, opening towards local +Z'))
    # emergency stair: 4 flights of 2.10 to 8.40, then 28 flights of 1.85
    xs0,xs1=X1-4.95,X1-.25; za,zb=-3.05,-.40; w=(zb-za)/2-.04; run=3.0; ya=0.
    with face():
        with i.solid('stone'):
            y=0.; k=0
            while y<YT-.1:
                h=2.10 if y<YL-.1 else FH/2; n=12 if h>2 else 11; d=k%2; z0=za if d==0 else zb-w; s=1 if d==0 else -1; xa=xs0+.95 if d==0 else xs1-.95; rn=(xs1-xs0-1.9)/n
                with i.lod(L0|L1),i.nosolid():
                    for q in range(n): x_=xa+s*q*rn; xq=(min(x_,x_+s*rn),max(x_,x_+s*rn)); i.quad((xq[0],y+(q+1)*h/n,z0+w),(xq[1],y+(q+1)*h/n,z0+w),(xq[1],y+(q+1)*h/n,z0),(xq[0],y+(q+1)*h/n,z0),'concrete_floor'); X_=x_; i.quad(*(((X_,y+q*h/n,z0),(X_,y+q*h/n,z0+w),(X_,y+(q+1)*h/n,z0+w),(X_,y+(q+1)*h/n,z0)) if s<0 else ((X_,y+q*h/n,z0+w),(X_,y+q*h/n,z0),(X_,y+(q+1)*h/n,z0),(X_,y+(q+1)*h/n,z0+w))),'concrete_floor')
                xe=xa+s*n*rn; A_4=[(xa,y,z0),(xa,y,z0+w),(xe,y+h,z0+w),(xe,y+h,z0)]; i.wtri(A_4,[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
                with i.nosolid(): 
                    q4=[(xa,y-.16,z0),(xe,y+h-.16,z0),(xe,y+h-.16,z0+w),(xa,y-.16,z0+w)]; i.quad(*(q4 if s>0 else [q4[1],q4[0],q4[3],q4[2]]),WHT); g_=i.parts[-1]; 
                    if g_['n'][:,1].mean()>0: g_['n']*=-1; g_['i']=g_['i'][:,[0,2,1]]
                    ze=z0+w if d==0 else z0; i.quad((min(xa,xe),y+(-.16 if s>0 else h-.16),ze),(max(xa,xe),y+(h-.16 if s>0 else -.16),ze),(max(xa,xe),y+(h if s>0 else 0)+.0,ze),(min(xa,xe),y+(0 if s>0 else h),ze),WHT) if False else None
                    with i.lod(L0): i.tube([(xa,y+.95,z0+(w if d==0 else 0)),(xe,y+h+.95,z0+(w if d==0 else 0))],.02,'steel_dark',n=5); [i.tube([(xa+s*n*rn*t,y+h*t,z0+(w if d==0 else 0)),(xa+s*n*rn*t,y+h*t+.95,z0+(w if d==0 else 0))],.012,'steel_dark',n=4,cap=False) for t in(.05,.35,.65,.95)]
                lx=(xs1-.95,xs1+.1) if d==0 else (xs0-.1,xs0+.95); i.box(lx[0],lx[1],y+h-.16,y+h,za-.05,zb+.05,'concrete_floor',skip='')
                y+=h; k+=1
            # Close the narrow slot between opposing flights behind the rail.
            # Stop at the rail ends, leaving both turning landings unobstructed.
            i.wbox(xs0+.98,xs1-.98,0,YT+.9,(za+zb)/2-.035,(za+zb)/2+.035,'metal')
            for (a,b) in(((xs0-.1,za-.1),(xs1+.1,za-.1)),((xs1+.1,zb+.1),(xs0-.1,zb+.1)),((xs1+.1,za-.1),(xs1+.1,zb+.1)),((xs0-.1,zb+.1),(xs0-.1,za-.1))):
                L=math.dist(a,b); per=a[1]==b[1]==za-.1
                with i.face(a,b): 
                    Q=sbox(0,-.05,L,YR-.2)
                    if per:
                        Q=Q.difference(unary_union([sbox(.08,v,1.05,v+2.22) for v,_,_,_ in levels]))
                    i.panel(Q,WHT,0,back=True)
                    if per: i.panel(Q,WHT,.0,solid=False)
        i.floor(sbox(xs0-.1,za-.1,xs1+.1,zb+.1),.012,'concrete_floor')
        for y in np.arange(2.6,YT+4,FH): i.box((xs0+xs1)/2-.5,(xs0+xs1)/2+.5,y,y+.05,zb+.03,zb+.09,'em_cool',solid=False); 
    for y in list(np.arange(2.6,YT+4,FH*2)): c=tq((xs0+xs1)/2,-1.7); B.light(c[0],y,c[1],700,(.94,.97,1),6,when='always')
    for y,_,_,key in levels:
        c=tq(dv-.485,-5.30)
        Dv=leaf('puerta_cortafuego',.97,2.12,'metal_paint#8C8F8E',style='flush',hinge='right',handle='steel')
        B.door('escalera_'+key,c[0],y,c[1],yaw_core+PI,.97,2.12,Dv,hinge='right')
        c=tq(dv,-4.2)
        B.light(c[0],y+2.6,c[1],600,(.94,.97,1),4,when='always')
        if key in ('pb','p15'):
            c=tq(dv,-5.46)
            B.prop('exit_sign',c[0],y+2.3,c[1],yaw_core+PI)
        else:
            with face(),i.at(dv,y+2.4,-5.44,yaw=PI),i.nosolid():
                i.box(-.36,.36,-.095,.095,-.03,.03,'metal_paint#276D53')
                num(i,'SALIDA',0,-.055,.15,'em_soft',.032)
    for floor,(y,_,_,_) in enumerate(mid,start=1):
        offices(B,i,face,tq,G['ring'],CO,y,FH,floor,G['cols'])
    # ---------------- lobby: strata wall, desk, lounge, maquette, gates
    lr=ring_xz(Lp); W_e=[(a,b,L) for a,b,L in edges(lr) if (-(b[1]-a[1])/L)<-.8][0]; a,b,L=W_e
    with i.face(b,a),i.nosolid():                                                                          # seen from inside: layered 'cliff' relief in front of the west glazing
        n=30; 
        for k in range(11):
            y0,y1=.0+k*.74,.0+k*.74+.70; X=np.linspace(.2,L-.2,n); z=.45+.24*np.sin(X*.55+k*.9)+.16*np.sin(X*1.3-k*1.7)+.05*k%.3; Gs=np.stack([np.column_stack([X,np.full(n,y),z]) for y in(y0,y1)]); i.loft(Gs,(STN,'w:wall_wood_panel','concrete_smooth#B9AE9C')[k%3] if k%4 else BRZ); fix_z(i,1); i.loft(np.stack([np.column_stack([X,np.full(n,y1),z]),np.column_stack([X,np.full(n,y1),np.full(n,.02)])]),BRZ); fix_y(i,1); i.loft(np.stack([np.column_stack([X,np.full(n,y0),z]),np.column_stack([X,np.full(n,y0),np.full(n,.02)])]),BRZ); fix_y(i,-1)
    with i.face(b,a): i.wbox(0,L,0,3.,0,.75,'stone')
    for t in(.2,.5,.8): p=np.array(b)+(np.array(a)-np.array(b))*t; q=np.array([.92,.39])*1.5; B.light(p[0]+q[0],.5,p[1]+q[1],1500,(1,.74,.45),7,'spot',when='always',dir=[-.35,.9,-.1],cone=80,note='wall washer')
    with i.at(-3.2,0,-6.2,yaw=1.30):                                                                       # reception desk
        P_=Polygon([(-2.3,-.45),(2.3,-.45),(2.6,.0),(2.3,.45),(-2.3,.45),(-2.6,0)]); i.extrude(P_,0,.12,BRZ,cap=False); i.extrude(P_.buffer(.05),.12,1.04,STN,cap=False); i.extrude(P_.buffer(.09),1.04,1.10,'granite_dark',bot='granite_dark',bevel=.01); 
        with i.nosolid(): i.extrude(P_.buffer(-.02),.10,.13,'em_soft') if False else None; art(i,'farallon',0,.62,.51,w=1.9)
        for x in(-1.1,.9): pr(B,i,'office_chair',x,0,-1.05,.2); pr(B,i,'monitor',x,1.10,-.12,PI)
    cy=yaw_core; 
    for x in(6.4,8.7,11.0): pass
    for k in range(4):                                                                                     # access gates in front of the lifts
        c=tq(5.6+k*1.55,-7.4); 
        with i.at(c[0],0,c[1],yaw=cy): i.box(-.10,.10,0,1.0,-.65,.65,'steel',bevel=.02); i.box(-.07,.07,1.0,1.02,-.6,.6,'granite_dark'); 
        if k<3:
            c2=tq(5.6+k*1.55+.10,-7.4); 
            with i.at(c2[0],0,c2[1],yaw=cy),i.nosolid(): i.box(0,.62,.35,.95,-.008,.008,'glass'); i.box(.72,1.35,.35,.95,-.008,.008,'glass')
    with i.at(6.8,0,-3.2,yaw=.18): maquette(i,0)
    B.light(6.8,3.2,-3.2,1300,(1,.95,.86),5,'spot',when='always',dir=[0,-1,0],cone=70)
    rug(i,1.2,-3.4,3.6,2.8,.012,'carpet#6A5A48'); P('ph:sofa_carved' if False else 'sofa_a',1.2,-2.1,PI+.17); P('armchair_b',-.6,-3.6,PI/2); P('armchair_b',3.0,-3.9,-PI/2); P('coffee_table_c',1.2,-3.5,.2); P('plant_pot_d',10.3,-1.2,0); P('plant_pot_d',11.6,-9.4,1); P('plant_pot_d',-2.4,-2.6,2)
    with i.nosolid():                                                                                      # suspended bronze rods
        for k in range(60):
            a_=k*2.4; r=.22*math.sqrt(k); x,z=1.4+r*math.cos(a_)*1.5,-5.6+r*math.sin(a_)*.9; y=3.6+1.5*math.sin(k*.9)*.5+.02*k; i.tube([(x,y,z),(x,y+.9,z)],.018,BRZ if k%3 else 'em_warm',n=5); i.tube([(x,y+.9,z),(x,H,z)],.003,'steel_dark',n=3,cap=False)
    B.light(1.4,4.2,-5.6,4200,(1,.80,.55),12,when='always',note='chandelier'); B.light(9.5,5.5,-6,2600,(1,.90,.76),10,when='always'); B.light(-6,5.5,-9,2600,(1,.90,.76),10,when='always')
    B.zones.append(dict(id='lobby',kind='room',poly=[[round(float(x),2),round(float(z),2)] for x,z in np.asarray(Lp.exterior.coords)[:-1]],y=0,h=round(H,2)))
    # ---------------- top floor
    y=YT; Ht=YR-.10-YT; T5=Polygon([tuple(p) for p in rT]); c0=np.array(T5.centroid.coords[0]); G_in=[]
    es=edges([tuple(p) for p in rT]); C2=None
    # terrace strip along the two sea-facing sides
    sea=[]; 
    for k,(a,b,L) in enumerate(es):
        if G['NAME'][k] in('SW','S'): sea.append(LineString([a,b]).buffer(2.5,cap_style=2,join_style=2))
    TE=unary_union(sea+[Point(*[p for p in rT if min(math.dist(p,q) for q in((-3.09,-.79),))<2.3][0]).buffer(2.45)]).intersection(T5); IN=T5.difference(TE).buffer(-.02).buffer(0); IN=max(polys(IN),key=lambda g:g.area).simplify(.25)
    i.floor(IN.buffer(.05).difference(CO.buffer(-.05)),y+.012,'w:floor_parquet_oak',grid=2.2); 
    with B.m.solid('stone'): B.m.floor(TE,y,'w:wood_deck',grid=2.2); B.m.floor(T5,y-.33,BRZ,down=True,solid=False)
    with i.nosolid(): i.floor(IN.buffer(.05).difference(CO.buffer(-.05)),YR-.12,WHT,down=True,grid=2.4)
    for k,(a,b,L) in enumerate(es):
        if G['NAME'][k] in('SW','S'):
            with B.m.face(a,b,y): B.m.panel((.05,.02,L-.05,1.12),'glass',-.10); B.m.box(0,L,1.10,1.15,-.14,-.06,'steel',solid=False)
            B.m.wtri([(a[0],y,a[1]),(b[0],y,b[1]),(b[0],y+1.15,b[1]),(a[0],y+1.15,a[1])],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'glass')
    dr=[]                                                                                                  # glazed wall between rooms and terrace
    for a,b,L in edges(ring_xz(IN)):
        mid=Point((a[0]+b[0])/2,(a[1]+b[1])/2)
        if T5.exterior.distance(mid)<.4: continue
        u=(np.array(b)-np.array(a))/L; nm=np.array([-u[1],u[0]]); big=L>5
        with B.m.face(a,b,y),B.m.solid('glass'):
            o=[L/2-.95,L/2+.95] if big else None; Q=sbox(0,0,L,Ht); Q=Q.difference(sbox(o[0],-.1,o[1],2.5)) if o else Q; B.m.panel(Q,'glass',0); n=max(1,round(L/1.6))
            with B.m.nosolid():
                for c in range(n+1): x=L*c/n; lo=2.5 if o and o[0]<x<o[1] else 0; B.m.box(x-.03,x+.03,lo,Ht,-.08,.04,BRZ,skip='yY')
                B.m.box(0,L,2.5,2.57,-.07,.04,BRZ); B.m.box(0,L,Ht-.12,Ht,-.07,.04,BRZ)
        if big:
            yw=math.atan2(nm[0],nm[1]); a_=np.array(a); 
            for s,hg,xx in((1,'left',L/2-.95),(-1,'right',L/2+.95)): p=a_+u*xx-nm*.05; Df=leaf('puerta_terraza_'+hg[0],.93,2.46,'metal_paint#5A4632',style='glass',hinge=hg,rows=(1,),fr=.05,handle='steel'); B.door(f'terraza_{len(dr)}_{hg[0]}',p[0],y,p[1],yw,.93,2.46,Df,hinge=hg)
            dr.append(tuple(a_+u*L/2+nm*1.2))
    # partitions
    cf=lambda x:np.array(tq(x,-5.42)); q0=cf(15.0+3.2); q1=cf(4.2); 
    def cutline(p,d):
        g=LineString([tuple(p),tuple(np.array(p)+np.array(d)*30)]).intersection(IN); g=g if g.geom_type=='LineString' else max(g.geoms,key=lambda h:h.length); cs=np.array(g.coords); return cs[0],cs[-1]
    PZ=lambda p0,p1,A,Bm,ops,**k:partition(i,tuple(p0),tuple(p1),Ht,.14,A,Bm,ops,y+.012,trim=DKW,skirt=DKW,**k)
    s_=cf(13.0)+np.array([.0,.0]); a0,a1=cutline(s_,np.array([math.sin(yaw_core+PI),math.cos(yaw_core+PI)])); La=math.dist(a0,a1); PZ(a0,a1,WOOD,WHT,[D_(La*.45,1.7,2.5)]); mid=a0+(a1-a0)*.45
    un=(a1-a0)/La; na=np.array([-un[1],un[0]]); yw=math.atan2(na[0],na[1])
    for s,hg in((-1,'left'),(1,'right')): Do=leaf('puerta_gerencia_'+hg[0],.83,2.46,DKW,style='panel',hinge=hg,rows=(.3,.7),handle='brass'); p=mid+un*s*.84-na*.07; B.door('gerencia_'+hg[0],p[0],y+.012,p[1],yw,.83,2.46,Do,hinge=hg)
    s2=cf(6.0-.9); b0,b1=cutline(s2,np.array([math.sin(yaw_core+PI),math.cos(yaw_core+PI)])); L2_=math.dist(b0,b1)                                                             # glass wall of the meeting room
    with i.face(tuple(b0),tuple(b1),y+.012),i.solid('glass'):
        Q=sbox(0,0,L2_,Ht).difference(sbox(L2_*.38,-.1,L2_*.38+1.0,2.3)); i.panel(Q,'glass',0); 
        with i.nosolid(): [i.box(x-.025,x+.025,0 if not(L2_*.38<x<L2_*.38+1.) else 2.3,Ht,-.04,.04,'metal_paint#black',skip='yY') for x in np.linspace(0,L2_,6)]; i.box(0,L2_,2.3,2.35,-.04,.04,'metal_paint#black'); i.box(0,L2_*.38,0,.06,-.04,.04,'metal_paint#black'); i.box(L2_*.38+1,L2_,0,.06,-.04,.04,'metal_paint#black')
    ub=(b1-b0)/L2_; nb=np.array([-ub[1],ub[0]])
    # president's office (west side)
    Py=y+.012; ea,eb,eL=[(np.array(a),np.array(b),L) for k,(a,b,L) in enumerate(es) if G['NAME'][k]=='SW'][0]; eu=(eb-ea)/eL; en=np.array([-eu[1],eu[0]]); view=math.atan2(en[0],en[1]); dk=ea+eu*eL*.46-en*4.35
    with i.at(dk[0],Py,dk[1],yaw=view+PI):                                                                   # big desk, chair with its back to the sea view
        i.box(-1.3,1.3,.70,.76,-.48,.48,DKW,bevel=.012); i.box(-1.2,-.75,0,.70,-.4,.4,DKW); i.box(.75,1.2,0,.70,-.4,.4,DKW); i.box(-.75,.75,.2,.70,.30,.34,DKW); pr(B,i,'office_chair',0,0,-.95,0); pr(B,i,'laptop',.0,.76,-.1,PI); pr(B,i,'table_lamp',.95,.76,-.1,.4); pr(B,i,'ph:papers_loose',-.7,.765,.05,.3); pr(B,i,'ph:clock_telephone' if False else 'cup',-.35,.76,-.25,0); art(i,'informe',.45,.768,0,w=.21) if False else None
        with i.at(-.45,.768,.12,pitch=-PI/2),i.nosolid(): art(i,'informe',0,0,0,w=.21)
        for s in(-.7,.7): pr(B,i,'armchair_a',s,0,1.25,PI)
    rug(i,*(dk-en*.55),4.0,3.2,Py,'carpet#3B4A4C','carpet#B49A5E',yaw=view)
    nw=[(a,b,L) for a,b,L in edges(ring_xz(IN)) if (-(b[1]-a[1])/L)<-.8][0]; a,b,L=nw
    with i.face(b,a,Py): i.box(.3,L*.62,0,2.9,.04,.44,DKW,bevel=.01); [i.box(.36+k*(L*.62-.4)/4,.36+(k+1)*(L*.62-.4)/4-.05,.95+.62*r_,1.48+.62*r_,.20,.445,'plaster_hole',skip='z') if False else None for k in range(4) for r_ in range(3)]; shelf_books(i,.36,L*.62-.06,(.9,1.35,1.8,2.25),.45,seed=3)
    picture(i,'corte_acantilado',*(lambda p:(p[0],Py+1.75,p[1]))(a0+un*(La*.45-2.3)+na*(-.17)),yw+PI,w=1.5); picture(i,'plano_malecon',*(lambda p:(p[0],Py+1.8,p[1]))(a0+un*(La*.45+1.95)+na*(-.17)),yw+PI,w=1.8) if La*.55>3 else None
    p=cf(17.0); picture(i,'art_neblina',*(lambda q:(q[0],Py+1.8,q[1]))(cf(16.9)+np.array([math.sin(yaw_core+PI),math.cos(yaw_core+PI)])*.03),yaw_core+PI,w=1.9); P('sofa_a',*(cf(16.8)+np.array([math.sin(yaw_core+PI),math.cos(yaw_core+PI)])*.75),yaw_core+PI,y=Py) if False else None
    P('ph:cabinet_lacquer',-9.0,-14.2,PI/2+.4,y=Py); P('ph:globe' if False else 'ph:compass',-7.0,-6.6,0,.76,y=Py) if False else None; P('bar_shelf',-6.2,-16.55,yaw_core+PI,y=Py); P('plant_pot_d',-11.0,-9.6,0,y=Py); P('sofa_a',-6.6,-15.2,yaw_core+PI,y=Py); P('coffee_table_a',-6.9,-13.9,yaw_core,y=Py); P('armchair_a',-8.6,-13.6,PI/2,y=Py)
    # gallery / secretary
    g=(a0+b0)/2; P('desk_office',2.1,-4.6,view+.8,y=Py); P('office_chair',2.6,-3.8,view+.8+PI,y=Py); P('monitor',2.1,-4.6,view+.8,.74,y=Py); P('sofa_a',*( (cf(9.9)+cf(9.9)*0)+np.array([math.sin(yaw_core+PI),math.cos(yaw_core+PI)])*4.6),yaw_core,y=Py) if False else None; P('plant_pot_a',4.2,-3.4,0,y=Py); 
    with i.at(1.0,Py,-7.4,yaw=yaw_core+PI): i.box(-.45,.45,0,.95,-.45,.45,'metal_paint#white'); [i.box(-.35+.12*k,-.25+.12*k,.95,1.25+.10*((k*3)%5),-.2+.05*(k%3),.05+.05*(k%3),'glass_poly' if k%2 else 'paper',solid=False) for k in range(6)]; i.box(-.45,.45,.95,1.75,-.45,.45,'glass',skip='y',solid=False)
    # meeting room
    mc=np.array([9.3,-5.4]); ym=.16
    with i.at(mc[0],Py,mc[1],yaw=ym):
        i.extrude(rrect(-.75,-2.3,.75,2.3,.5),.70,.75,'wood_oak',bot='wood_oak',bevel=.01); [i.box(-.3,.3,0,.70,z-.06,z+.06,'metal_paint#black') for z in(-1.4,1.4)]
        for z in(-1.7,-.85,0,.85,1.7): [pr(B,i,'office_chair',s*1.15,0,z,-s*PI/2) for s in(-1,1)]
        pr(B,i,'laptop',.3,.75,-.9,-PI/2); pr(B,i,'cup',-.4,.75,.4,0); pr(B,i,'ph:papers_loose',-.3,.755,-1.2,.2); art(i,'plano_malecon',0,0,0,w=1.0) if False else None
        with i.at(0,.757,.35,pitch=-PI/2),i.nosolid(): art(i,'plano_malecon',0,0,0,w=1.25)
        with i.nosolid(): i.box(-.05,.05,2.75,2.80,-1.9,1.9,'em_soft',skip='Y'); [i.tube([(0,2.8,z),(0,Ht,z)],.004,'steel',n=3,cap=False) for z in(-1.7,1.7)]
        pr(B,i,'tv_flat',0,.0,-3.4,0) if False else None
    for x,z,lm in((dk[0],dk[1]-.8,2200),(-7.0,-13.6,1300),(1.4,-6.6,1500),(9.3,-5.4,2400),(3.4,-3.2,900)): B.light(x,y+3.2,z,lm,(1,.86,.66),8,when='always'); 
    with i.nosolid():
        for x,z in((-5.6,-10.2),(-8.6,-10.6),(-3.6,-8.6),(-7.0,-13.6),(1.4,-6.6),(3.4,-3.2),(.2,-3.8)): i.cyl(x,z,.10,YR-.14,YR-.125,'em_soft',n=12)
    for k,(a,b,L) in enumerate(es):                                                                       # terrace furniture along the two glass balustrades
        if G['NAME'][k] not in('SW','S'): continue
        a,b=np.array(a),np.array(b); u=(b-a)/L; nm=np.array([-u[1],u[0]]); yw=math.atan2(nm[0],nm[1]); at=lambda t,d:a+u*t-nm*d
        for id,t,d,q in((('viewpoint_binocular',L*.5,.55,0),('ph:patio_table',2.0,1.3,0),('ph:patio_chair',1.35,1.25,PI/2),('ph:patio_chair',2.7,1.35,-PI/2),('planter_concrete',L-1.6,.6,0)) if G['NAME'][k]=='SW' else (('beach_lounger',3.4,1.4,.25),('beach_lounger',4.7,1.4,.15),('umbrella_patio',4.05,1.2,0),('planter_concrete',L-2.0,.6,0),('ph:patio_table',L-4.6,1.3,0),('ph:patio_chair',L-5.3,1.3,PI/2),('ph:patio_chair',L-3.9,1.3,-PI/2))): p=at(t,d); B.prop(id,p[0],y,p[1],yw+q)
        if G['NAME'][k]=='S': p=at(.6,1.3); q=at(L-1,1.5); B.cam('terrace',(p[0],y+1.65,p[1]),(q[0],y+1.3,q[1]),80,ev=0)
    N=[('ascensor_pb',*tq(8.7,-6.3),0.,['lobby']),('ascensor_p15',*tq(8.7,-6.3),Py,['ascensor_pb']),('galeria',.6,-6.0,Py,['ascensor_p15']),('gerencia',-5.2,-9.4,Py,['galeria']),('reuniones',6.6,-7.2,Py,['galeria']),('escalera_pb',*tq(15.5,-6.3),0.,['lobby']),('escalera_p15',*tq(15.5,-6.3),Py,['escalera_pb','gerencia'])]
    for n,x,z,yy,l in N: B.np(n,x,yy,z,'stairs' if 'esc' in n else 'path',links=l)
    if dr: B.np('terraza',dr[0][0],y,dr[0][1],'path',links=['gerencia'])
    R=lambda g:[[round(float(a),2),round(float(b),2)] for a,b in np.asarray(g.exterior.coords)[:-1]]
    big=sbox(-40,-40,40,40); lw=Polygon([tuple(a0-un*9+na*0),tuple(a1+un*9),tuple(a1+un*9-na*30),tuple(a0-un*9-na*30)]); lb=Polygon([tuple(b0-ub*9),tuple(b1+ub*9),tuple(b1+ub*9+nb*30),tuple(b0-ub*9+nb*30)]); fr=IN.difference(CO)
    for n,g in(('gerencia',fr.intersection(lw)),('reuniones',fr.intersection(lb)),('galeria',fr.difference(lw).difference(lb))):
        g=max(polys(g),key=lambda q:q.area,default=None)
        if g is not None: B.zones.append(dict(id=n,kind='room',poly=R(g),y=round(Py,2),h=round(Ht,2)))
def fix_z(m,s):
    g=m.parts[-1]; d=m.M[:3,:3]@np.array([0,0,1.])*s
    if (g['n']@d).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
def fix_y(m,s):
    g=m.parts[-1]
    if g['n'][:,1].mean()*s<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
def shelf_books(m,x0,x1,ys,z,seed=0,H=.34):
    """open shelves with book spines"""
    rs=np.random.RandomState(seed)
    with m.nosolid():
        for y in ys:
            m.box(x0,x1,y-.025,y,z-.26,z+.01,'wood_dark'); m.box(x0,x1,y,y+H+.08,z-.27,z-.26,'plaster_hole',skip='zyYxX') if False else None; x=x0+.03
            while x<x1-.08:
                if rs.rand()<.10: x+=rs.uniform(.08,.3); continue
                w,h=rs.uniform(.025,.055),H*rs.uniform(.68,.98)
                with fab(m,('6E2A26','2E4038','2B3A55','8A7550','3A2A22','A89878','51303F')[rs.randint(7)]),m.lod(L0|L1): m.box(x,x+w-.002,y,y+h,z-.20,z-.02,'leather',skip='yz')
                x+=w
if __name__=='__main__': build().finish(rays=26,dist=4.,lods=((1,None),(2,(.45,.02)),(4,(.5,.2))),maxd=(70,260,None),int_lods=((1,None),(2,(.4,.02)),(4,(.15,.15))),int_maxd=(16,40,90),dirt=.5)
