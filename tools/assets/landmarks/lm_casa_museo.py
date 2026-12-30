"""Republican one-storey house museum (Casa Museo Ricardo Palma; plan, façade details and furniture are a free reconstruction): recessed columned porch, rooms round a galleried patio, furnished interior."""
from lm import *; from parts import *; from stalls import *; from rooms import *
WL,TR,IN='plaster#D9A79B','plaster#white','plaster#ivory'
def build():
    B=LM('casa_museo'); m,i=B.m,B.i; gs=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0]); F=B.foot(); q=[(14.65,-17.84),(-14.61,-17.97),(-14.67,-.21),(.78,-.21),(.78,-4.2),(7.2,-4.2),(7.2,-.21),(14.6,-.21)]; F=Polygon(q); fl=.45; H=fl+4.25; HP=fl+5.35; T0=.42
    XA,XB,XC,XD=-5.0,.78,7.2,7.2; PT=sbox(-4.6,-14.2,7.2,-8.2)                         # patio (open sky)
    gal=PT.difference(sbox(-2.9,-12.6,5.5,-9.8))                                         # galleries under tiled lean-to
    y0=min(gs(*p) for p in q)-.6
    with m.solid('stone'),i.solid('stone'):
        E=edges(ring_xz(F)); 
        for k,(a,b,L) in enumerate(E):
            mz=(a[1]+b[1])/2; mx=(a[0]+b[0])/2; front=abs(a[1]-b[1])<.01 and mz>-1; porch=abs(mz+4.2)<.01
            with m.face(a,b):
                Mi=np.linalg.inv(m.M)
                if front: n=4 if L>10 else 2; ops=[W_(L*(j+.5)/n,1.25,fl+.55,fl+2.75,rise=.22,nx=2,ny=4,hood='flat',key=.2,grille=True,gl='glass') for j in range(n)]
                elif porch: ops=[W_(L/2,1.7,fl+.02,fl+2.55,rise=.45,void=True,key=.24,sill=False),W_(1.05,.95,fl+.75,fl+2.45,rise=.18,ny=4,grille=True,gl='glass'),W_(L-1.05,.95,fl+.75,fl+2.45,rise=.18,ny=4,grille=True,gl='glass')]
                elif L<5: ops=[]
                elif abs(mx)>14: ops=[W_(L*(j+.5)/4,1.05,fl+1.0,fl+2.75,ny=3,surround=True,gl='glass') for j in range(4)]
                else: ops=[W_(L*(j+.5)/6,.9,fl+1.9,fl+2.75,ny=1,gl='glass') for j in(0,1,4,5)]
                facade(m,L,HP,WL,ops,y0=y0,t=T0,trim=TR,frame='wood_paint#6E2620',mi=i,mat_in=IN,grid=1.7,arw=.18)
                with m.nosolid():
                    m.box(-.02,L+.02,y0,fl-.02,0,.07,'granite',bevel=.012); m.sweep(prof('cornice',.42,.34),[(0,0),(L,0)],TR,y=HP-.95); m.sweep(prof('string',.12,.08),[(0,0),(L,0)],TR,y=HP-1.35); m.sweep(prof('coping',.12,.10),[(0,0),(L,0)],TR,y=HP-.02) if False else m.box(-.06,L+.06,HP-.03,HP+.09,-T0-.04,.08,TR,bevel=.02)
                    if front or porch:
                        ps=[0,L] if not front else [0,L*.5,L]
                        for x in ps: x0=min(max(x-.24,0),L-.48); pilaster(m,x0,x0+.48,fl,HP-.95,.09,TR)
        if True:
            with m.nosolid():
                for x in(-14.35,-10.6,-6.95,-3.2,.45,7.55,11.,14.3): urn(m,x,HP+.09,-.45,.72,TR,lite=True,n=10)
        # porch: steps, floor, columns, entablature with the sign, lamp
        m.floor((.78,-4.2,7.2,.35),fl,'hydraulic_a',grid=1.6); m.box(.78,7.2,y0,fl-.012,.02,.35,'granite',bevel=.01); 
        with m.at(3.99,gs(4,1.2)-.0,.35+3*.32): m.stairs(6.42,3,(fl-gs(4,1.2))/3,.32,'granite',side='granite',nose=.015)
        for x in(1.12,3.0,4.98,6.86): column(m,x,.02,fl,3.55,.17,TR,'tuscan',n=22)
        with m.nosolid():
            m.box(.70,7.28,fl+3.55,fl+3.78,-.20,.24,TR); m.box(.70,7.28,fl+3.78,fl+4.12,-.17,.21,WL); 
        with m.at(0,0,.24): m.sweep(prof('cornice',.30,.24),[(.70,0),(7.28,0)],TR,y=fl+4.12)
        m.box(.70,7.28,fl+4.12,fl+4.42,-.20,.24,TR,solid=False); art(m,'casa_museo',3.99,fl+3.95,.225,w=1.12) if False else None
        with m.at(3.99,fl+3.865,.21),m.nosolid(): text3d(m,'CASA MUSEO  RICARDO PALMA','CinzelDecorative',0,0,.17,.022,'bronze',seg=4,lod=MID,maxw=5.6)
        m.floor((.78,-4.2,7.2,.2),fl+3.55,'wood_paint#white',down=True); m.floor((.70,-4.25,7.28,.24),fl+4.44,'w:roof_pavers',grid=3.)
        with m.at(3.99,fl+3.5,-2.0): lantern(m,0,0,0,.6)
        B.light(3.99,fl+3.0,-2.0,900,(1,.78,.5),7)
        with m.face((-14.6,-.21),(.78,-.21)): art(m,'casa_museo',13.4,fl+1.75,.03,w=1.15,box_=.03,boxmat='bronze') if False else None
        # roof slab with parapet inside faces, teatinas
        roof=F.buffer(-T0,join_style=2).difference(PT.buffer(.0)); tz=[(-9.8,-4.0),(10.8,-3.9),(-9.8,-14.7),(-2.2,-6.4)]; m.floor(roof,H+.35,'w:roof_concrete_dusty',grid=3.)
        for a,b,L in edges([tuple(p) for p in np.asarray(orient(F.buffer(-T0,join_style=2),1.).exterior.coords)[:-1]]): m.quad((a[0],H+.3,a[1]),(b[0],H+.3,b[1]),(b[0],HP,b[1]),(a[0],HP,a[1]),TR,nu=max(1,int(L/3)))
        sk=[]
        for k,(x,z) in enumerate(tz): teatina(m,i,x,z,H,H+.35,w=1.7,d=1.2,mat=TR); sk.append(sbox(x-.77,z-.52,x+.77,z+.52)); B.light(x,H-.2,z,900,(.80,.90,1.),7,when='day',note='skylight')
        SK=unary_union(sk)
        # patio walls (exterior surfaces), gallery roof
        px=[(-4.6,-8.2),(7.2,-8.2),(7.2,-14.2),(-4.6,-14.2)]
        ring=[(-4.6,-8.2),(-4.6,-14.2),(7.2,-14.2),(7.2,-8.2)]                              # inside-facing: walk with the patio on the right hand
        for k,(a,b,L) in enumerate(edges(ring)):
            o=[]
            names={'n':[(1.35,1.7),(-2.7,1.05),(5.6,1.05)],'s':[(1.35,1.7),(-2.9,1.05),(5.5,1.05)],'w':[(-9.6,1.0),(-13.0,1.0)],'e':[(-9.6,1.0),(-13.0,1.0)]}
            side='n' if abs(a[1]+8.2)<.01 and abs(b[1]+8.2)<.01 else 's' if abs(a[1]+14.2)<.01 and abs(b[1]+14.2)<.01 else 'w' if abs(a[0]+4.6)<.01 else 'e'
            for c,w in names[side]: d=abs((c-a[0]) if side in 'ns' else (c-a[1])); o.append(D_(d,w,2.35,rise=.42 if w>1.5 else .2))
            with m.face(a,b):
                wall(m,L,HP,.30,WL,[dict(v,ring=[(x,y+fl) for x,y in v['ring']],y0=v['y0']+fl,y1=v['y1']+fl) for v in o],mi=i,mat_in=IN,grid=1.7); [architrave(m,v['x0'],v['x1'],fl,v['y1']+fl,.14,.045,TR,v['rise']) for v in o]
                with m.nosolid(): m.sweep(prof('coping',.12,.08),[(0,0),(L,0)],TR,y=HP-.05)
        m.floor(PT,fl-.02,'hydraulic_b',grid=1.8,solid=True); m.floor(sbox(-2.9,-12.6,5.5,-9.8),fl-.015,'cobble',grid=1.4)
        yr0,yr1=fl+2.75,fl+3.35; IN4=[(-2.9,-9.8),(5.5,-9.8),(5.5,-12.6),(-2.9,-12.6)]; OUT4=[(-4.6,-8.2),(7.2,-8.2),(7.2,-14.2),(-4.6,-14.2)]
        for k in range(4):
            a,b=OUT4[k],OUT4[(k+1)%4]; c,d=IN4[(k+1)%4],IN4[k]; P=[(d[0],yr0,d[1]),(c[0],yr0,c[1]),(b[0],yr1,b[1]),(a[0],yr1,a[1])]; g=np.cross(np.subtract(P[1],P[0]),np.subtract(P[2],P[0])); P=P if g[1]>0 else [P[1],P[0],P[3],P[2]]; m.quad(*P,'roof_clay',nu=5,nv=2,solid=False); m.quad(*[(p[0],p[1]-.09,p[2]) for p in(P[1],P[0],P[3],P[2])],'wood_paint#white',nu=5,solid=False)
        for x,z in [(-2.8,-9.9),(-.0,-9.9),(2.7,-9.9),(5.4,-9.9),(5.4,-12.5),(2.7,-12.5),(0,-12.5),(-2.8,-12.5)]: column(m,x,z,fl-.02,2.62,.075,'wood_paint#6E2620','lite',n=12)
        with m.nosolid(): [m.box(min(a[0],b[0])-.06,max(a[0],b[0])+.06,fl+2.58,fl+2.76,min(a[1],b[1])-.06,max(a[1],b[1])+.06,'wood_paint#6E2620') for a,b in(((-2.8,-9.9),(5.4,-9.9)),((5.4,-9.9),(5.4,-12.5)),((5.4,-12.5),(-2.8,-12.5)),((-2.8,-12.5),(-2.8,-9.9)))]
        # patio fountain + pots
        with m.at(1.3,fl-.02,-11.2): m.lathe([(.95,-.05),(.95,.42),(.99,.46),(.99,.52),(.80,.52),(.78,.46),(.78,.06)],8,'stone_white#D8D2C4',flat=True); m.floor(Polygon(circle(0,0,.80,8,PI/8,PI/8+2*PI)),.10,'tile_blue'); m.lathe([(.16,.05),(.12,.55),(.10,.95),(.36,1.08),(.42,1.16),(.36,1.17),(0,1.10)],18,'stone_white#D8D2C4'); 
        with m.at(1.3,fl-.02,-11.2),m.nosolid(): m.floor(Polygon(circle(0,0,.80,8,PI/8,PI/8+2*PI)),.38,'water')
        B.fx=[dict(type='fountain_jet',pos=[1.3,round(fl+1.15,2),-11.2],height=.45,radius=.02)]
        for x,z,s in((-2.2,-10.4,1.),(4.8,-10.4,.8),(4.8,-12.0,1.),(-2.2,-12.0,.9)): 
            with m.nosolid(): pot(m,x,fl-.02,z,.55,0,n=14)
            B.plant('geranium_bed' if s<1 else 'bougainvillea',x,z,y=fl+.45,scale=.35)
        with m.lod(MID): [lantern(m,x,fl+2.6,z,.40) for x,z in((1.3,-9.0),(1.3,-13.4))]
        B.light(1.3,fl+2.1,-9.0,350,(1,.76,.46),6); B.light(1.3,fl+2.1,-13.4,350,(1,.76,.46),6)
        # ------------------------------------------------------------------ interior rooms
        hw=lambda x0,z0,x1,z1,mt,y=fl+.02:i.floor((x0,z0,x1,z1),y,mt,grid=2.)
        R={'salon':(-14.19,-7.0,-5.0,-.63,'parquet'),'escritorio':(-4.86,-7.9,.36,-.63,'wood_floor'),'zaguan':(.50,-7.9,7.10,-4.62,'hydraulic_a'),'estudio':(7.62,-7.4,14.18,-.63,'wood_floor'),'dormitorio':(-14.19,-12.3,-4.9,-7.14,'wood_floor'),'comedor':(-14.19,-17.45,-4.9,-12.44,'parquet'),'galeria':(-4.76,-17.45,7.34,-14.5,'tile_checker'),'revelado':(7.5,-12.3,14.18,-7.54,'tile_white'),'oficina':(7.5,-17.45,14.18,-12.44,'wood_floor')}
        for n,(x0,z0,x1,z1,mt) in R.items(): hw(x0-.08,z0-.08,x1+.08,z1+.08,mt); P=sbox(x0,z0,x1,z1); i.floor(P.buffer(.1).difference(SK),H,'ceiling' if n in('revelado','oficina') else 'plaster#white',down=True,grid=2.4); cornice_room(i,P,H); B.zones.append(dict(id=n,kind='room',poly=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y=fl+.02,h=round(H-fl,2)))
        pt=lambda a,b,A,B_,ops,**k:partition(i,a,b,H-fl-.02,.14,A,B_,ops,y=fl+.02,**k)
        GRN,BLU,RED,OCH='plaster#7F9A86','plaster#8FA3B5','plaster#9A4A40','plaster#D9B56A'
        pt((-14.19,-7.0),(-5.0,-7.0),GRN,BLU,[D_(6.9,1.1,2.45)])                               # salon | dormitorio
        pt((-5.0,-7.0) if False else (-4.86,-7.9),(-4.86,-.63),RED,GRN,[D_(4.1,1.3,2.5,rise=.0)]) if False else pt((-4.86,-.63),(-4.86,-7.9),GRN,RED,[D_(3.1,1.3,2.5)])      # salon | escritorio
        pt((.50,-.63) if False else (.50,-4.62),(.50,-7.9),RED,OCH,[D_(1.7,1.2,2.5)]) if False else pt((.50,-4.4),(.50,-7.9),RED,OCH,[D_(1.75,1.2,2.5)])                        # escritorio | zaguan
        pt((7.62,-4.4),(7.62,-7.4),OCH,GRN,[D_(1.6,1.2,2.5)]); pt((7.5,-7.4),(14.18,-7.4),BLU,'tile_white',[D_(5.3,.95,2.2)])                  # zaguan | estudio ; estudio | revelado
        pt((-14.19,-12.3),(-4.9,-12.3),BLU,OCH,[D_(6.9,1.1,2.4)]); pt((7.5,-12.3),(14.18,-12.3),'plaster#white','plaster#white',[]) 
        pt((-4.9,-14.5),(-4.9,-17.45),OCH,'plaster#white',[D_(1.6,1.2,2.4)]) ; pt((7.48,-14.5),(7.48,-17.45),'plaster#white','plaster#white',[D_(1.6,1.,2.3)])
        furnish(B,i,fl+.02,H)
        # doors
        L_=leaf('puerta_principal_l',.84,2.52,'wood_dark',style='panel',hinge='left',rows=(.22,.50,.28)); R2=leaf('puerta_principal_r',.84,2.52,'wood_dark',style='panel',hinge='right',rows=(.22,.50,.28)); B.door('principal_l',3.99-.85,fl+.02,-4.42,0,.84,2.52,L_,hinge='left'); B.door('principal_r',3.99+.85,fl+.02,-4.42,0,.84,2.52,R2,hinge='right')
        with m.at(3.99,fl+2.55,-4.40),m.nosolid(): P=Polygon([(-.85,0)]+[( .85*math.cos(t),.45*math.sin(t)) for t in np.linspace(PI,0,13)]); m.prism(P.difference(P.buffer(-.05)),-.04,.04,'wood_dark',back='wood_dark'); m.panel(P,'glass',0); [m.box(-.015,.015,0,.44,-.02,.02,'wood_dark') if a==0 else None for a in(0,)]
        d1=leaf('puerta_revelado',.91,2.16,'wood_paint#white',style='panel',hinge='left'); B.door('revelado',12.80-.455,fl+.02,-7.47,0,.91,2.16,d1,hinge='left'); d2=leaf('puerta_oficina',.96,2.26,'wood_paint#white',style='panel',hinge='left'); B.door('oficina',7.41,fl+.02,-16.60+.5,PI/2,.96,2.26,d2,hinge='left',locked=True)
    N=[('calle',4,gs(4,3),3.2,'entrance'),('porche',4,fl,-1.5,'path'),('zaguan',4,fl+.02,-6,'path'),('patio_n',1.35,fl,-9.0,'path'),('patio_s',1.35,fl,-13.4,'path'),('galeria',1.35,fl+.02,-16,'path')]; [B.np(n,x,y,z,k,links=[N[j-1][0]] if j else []) for j,(n,x,y,z,k) in enumerate(N)]
    for n,x,z,l in(('escritorio',-1.8,-5.5,'zaguan'),('salon',-9,-3.4,'escritorio'),('estudio',10.5,-5.6,'zaguan'),('dormitorio',-9.5,-9.8,'salon'),('comedor',-8.0,-14.,'dormitorio'),('revelado',10.5,-9.5,'estudio')): B.np(n,x,fl+.02,z,'path',links=[l])
    B.np('guia',2.0,fl+.02,-5.6,'staff',yaw=PI/2)
    B.cam('front',(-3.5,1.75,9.6),(1.6,2.4,-2),66); B.cam('porch',(4.0,1.9,5.2),(4,2.6,-4),66); B.cam('aerial',(17,17,14),(0,0,-9),54); B.cam('patio',(-4.0,fl+1.65,-8.7),(4,fl+1.2,-12.6),78,ev=0); B.cam('salon',(-5.6,fl+1.6,-6.4),(-12.5,fl+1.2,-2),76,int=1,ev=1.9); B.cam('escritorio',(-.2,fl+1.6,-7.2),(-3.6,fl+1.1,-1.6),78,int=1,ev=1.9); B.cam('estudio',(8.1,fl+1.6,-1.2),(13,fl+1.1,-6.2),78,int=1,ev=1.9); B.cam('comedor',(-5.6,fl+1.6,-13.0),(-12,fl+1.0,-16),76,int=1,ev=1.9); B.cam('zaguan',(4,fl+1.6,-7.6),(4,fl+1.6,-3),80,int=1,ev=1.6); B.cam('revelado',(13.6,fl+1.6,-8.1),(9,fl+1.2,-11.6),78,int=1,ev=2.2); B.cam('dormitorio',(-5.6,fl+1.6,-7.7),(-13,fl+.9,-11.5),76,int=1,ev=1.9); B.cam('galeria',(6.8,fl+1.6,-15.0),(-3,fl+1.5,-16.4),72,int=1,ev=1.9)
    B.sun=[48,60]; B.notes='Casa Museo Ricardo Palma (OSM, municipal monument record). Footprint from OSM; plan, façade and furnishing are a free reconstruction, not a record of the real house. Style: Lima republican house c. 1910 (patio, teatinas, iron grilles).'; return B
def furnish(B,i,y,H):
    P=lambda id,x,z,yaw=0.,h=0.,**k:B.prop(id,x,y+h,z,yaw,**k); L=lambda x,z,h=2.9,lm=650:B.light(x,y+h,z,lm,(1,.78,.50),6,when='always')
    # salon
    rug(i,-9.6,-3.7,4.2,2.8,y); P('ph:sofa_carved',-9.6,-1.6,PI); P('ph:armchair_carved',-11.9,-3.4,PI/2); P('ph:armchair_carved',-7.3,-3.4,-PI/2); P('ph:coffee_table_carved',-9.6,-3.5,0); P('ph:console_carved',-13.85,-3.7,PI/2); P('ph:clock_mantel',-13.85,-3.7,PI/2,.82); P('ph:mirror_ornate',-14.12,-3.7,PI/2,1.35); P('ph:clock_grandfather',-6.1,-6.65,0); P('ph:vase_ceramic_a',-9.6,-3.5,0,.45); P('ph:screen_panels',-13.0,-6.2,.6); P('ph:chandelier_carved',-9.6,-3.7,0,H-y-.0,hang=True); L(-9.6,-3.7,2.6,1500)
    for k,(x,n) in enumerate(((-12.6,'retrato_0'),(-10.9,'retrato_1'),(-8.9,'retrato_2'))): picture(i,n,x,y+1.95,-6.99,0,w=.72,frame='gold_leaf',fw=.07)
    # escritorio
    rug(i,-2.2,-3.9,2.8,2.0,y,'carpet#2F4A46'); P('desk_home',-2.2,-3.2,PI); P('ph:chair_highback',-2.2,-2.3,PI); P('ph:lamp_oil',-1.7,-3.1,0,.76); P('ph:notebook_open',-2.3,-3.3,PI,.76); P('ph:papers_loose',-2.8,-3.2,.3,.76); P('ph:spectacles',-2.05,-3.45,.5,.76)
    for x in(-4.3,-3.2): P('bookshelf_a',x,-7.55,0)
    P('ph:encyclopedia_set',-.2,-2.2,-PI/2,.8); P('ph:commode_long',.0,-2.4,-PI/2); P('ph:pocket_watch',-1.4,-3.35,0,.76); pendant(i,-2.2,-3.9,H,1.2); L(-2.2,-3.9,2.3,800); picture(i,'retrato_3',-1.0,y+1.9,-7.88,0,w=.70,frame='gold_leaf',fw=.07); picture(i,'mapa_litoral',.36,y+1.8,-3.0,-PI/2,w=1.1)
    # zaguan: ticket desk, guest book
    P('ph:console_table',5.9,-4.95,PI); P('ph:notebook_open',5.9,-4.95,PI,.80); P('ph:vase_ceramic_c',6.4,-4.93,0,.80); P('ph:lantern_hanging',3.9,-6.2,0,H-y,hang=True); L(3.9,-6.2,2.7,900); picture(i,'retrato_4',.64,y+1.95,-4.98,PI/2,w=.62,frame='gold_leaf',fw=.06); picture(i,'casa_museo',.64,y+1.95,-7.33,PI/2,w=1.0)
    for k,z in enumerate((-4.98,-7.02)): P('ph:chair_carved',7.15,z,-PI/2)
    # estudio fotografico: backdrop, camera on tripod, lights
    picture(i,'art_mar',10.9,y+1.55,-7.38,0,w=2.7,frame='wood_dark',fw=.04); rug(i,10.9,-6.1,2.6,1.7,y,'carpet#6E6A5C'); P('ph:chair_carved',10.7,-6.4,0); P('ph:stool_pedestal',11.8,-6.6,0); P('ph:vase_ceramic_b',11.8,-6.6,0,.62)
    with i.at(10.9,y,-3.0,yaw=PI): bellows_camera(i)
    P('ph:floodlight_tripod',8.5,-3.4,2.4); P('ph:cabinet_glass',13.85,-3.0,-PI/2); P('ph:camera_film',13.8,-3.0,-PI/2,1.1); vitrine(i,8.35,-1.5,1.3,.6,y=y,yaw=PI/2) if False else vitrine(i,12.6,-1.3,1.6,.6,y=y,yaw=0); P('camera_dslr',12.3,-1.3,.2,.96) if False else P('ph:camera_film',12.3,-1.3,.2,.96); P('ph:watch',12.9,-1.3,0,.96); L(10.9,-4.0,2.9,900); pendant(i,10.9,-3.9,H,1.0)
    for k in range(3): picture(i,f'foto_{k}',14.17,y+1.75,-6.6+k*.7,-PI/2,w=.52)
    # dormitorio
    P('ph:bed_gothic',-12.9,-9.9,PI/2); P('nightstand_a',-13.8,-8.5,PI/2); P('ph:lamp_oil',-13.8,-8.5,0,.55); P('ph:armoire_gothic',-8.7,-12.0,0) if False else P('ph:armoire_gothic',-10.9,-7.45,PI); P('dresser',-5.35,-10.6,-PI/2); P('ph:mirror_ornate',-4.98,-10.6,-PI/2,1.3); P('suitcase',-11.2,-11.5,.3); rug(i,-10.6,-9.9,1.9,2.6,y,'carpet#7A5A72'); picture(i,'art_bodegon',-14.18,y+1.95,-9.9,PI/2,w=1.0); pendant(i,-9.6,-9.7,H,1.1); L(-9.6,-9.7,2.4,600)
    # comedor
    P('dining_table_a',-9.6,-14.9,PI/2 if False else 0); [P('ph:chair_carved',-9.6+dx,-14.9+s*.85,0 if s<0 else PI) for dx in(-.7,0,.7) for s in(-1,1)]; [P('ph:plate',-9.6+dx,-14.9+s*.35,0,.76) for dx in(-.7,0,.7) for s in(-1,1)]; P('ph:candle_triple',-9.6,-14.9,0,.76); P('ph:cupboard_tall',-13.75,-15.6,PI/2); P('sideboard',-9.6,-17.1,0); P('ph:teapot',-9.9,-17.1,0,.85); P('ph:jug_ceramic',-9.2,-17.1,0,.85); P('ph:chandelier_b',-9.6,-14.9,0,H-y,hang=True); L(-9.6,-14.9,2.5,1300); picture(i,'art_bajada',-14.18,y+1.95,-13.6,PI/2,w=.85,frame='gold_leaf',fw=.06)
    # galeria: photo exhibition
    for k in range(6): picture(i,f'foto_{k}',-3.9+k*1.9,y+1.62,-17.44,0,w=.95 if k!=4 else .62,frame='wood_dark')
    for x in(-2.6,1.3+.0,5.2): vitrine(i,x,-15.0-.0,1.5,.55,y=y); P(('ph:postcards','ph:notebook_closed','ph:camera_film')[int((x+3)//3)%3],x-.3,-15.0,.2,.96); P(('ph:pocket_watch','ph:spectacles','ph:postcards')[int((x+3)//3)%3],x+.35,-15.0,-.3,.96)
    P('ph:bench_low',1.3,-16.2,0); [ (i.box(x-.05,x+.05,H-.14,H-.02,-16.35,-16.25,'metal_paint#black',solid=False),B.light(x,H-.2,-16.3,520,(1,.88,.70),4.5,'spot',when='always',dir=[0,-.75,-.66],cone=60)) for x in(-3,-1.1,.8,2.7,4.6,6.4)]
    # darkroom + office
    P('prep_table_steel',10.2,-11.85,0) if False else table(i,9.9,-11.8,3.6,.7,.9,y=y,top='wood_old',leg='wood_dark'); [P(n,x,-11.8,.3*k,.9) for k,(n,x) in enumerate((('ph:lab_bottles',8.6),('ph:lab_glassware',9.4),('ph:tub_plastic',10.2),('ph:projector_8mm',11.2)))]; P('ph:shelf_low',13.8,-9.8,-PI/2); P('washbasin',8.0,-9.5,PI/2)
    with i.nosolid(): i.tube([(7.7,y+2.3,-10.9),(14.0,y+2.3,-10.9)],.006,'steel',n=4); [picture(i,f'foto_{k%6}',8.6+k*.62,y+2.08,-10.92,0,w=.36,frame=None) for k in range(8)]; ellipsoid(i,10.9,y+3.3,-9.8,.09,.11,.09,'em_red',n=10,k=7)
    B.light(10.9,y+3.1,-9.8,420,(1,.10,.05),7,when='always',note='safelight')
    P('desk_office',11.2,-15.2,0); P('office_chair',11.2,-14.4,PI); P('laptop',11.2,-15.2,0,.74); P('filing_cabinet',13.8,-16.6,-PI/2); P('bookshelf_b',9.0,-17.15,0); L(11.,-15.,3.4,1500)
def bellows_camera(m):
    """studio field camera on a wooden tripod"""
    with m.nosolid():
        for a in(0,2.09,4.19): m.tube([(.05*math.sin(a),1.12,.05*math.cos(a)),(.42*math.sin(a),0,.42*math.cos(a))],.018,'wood_oak',n=6)
        m.box(-.17,.17,1.12,1.15,-.26,.26,'wood_oak',bevel=.005); m.box(-.17,.17,1.15,1.50,-.26,-.20,'wood_oak',bevel=.006); m.box(-.13,.13,1.17,1.45,.18,.22,'wood_oak',bevel=.006)
        G=[]; n=12
        for k in range(n+1): t=k/n; w=.155-.035*t-(.014 if k%2 else 0); h=.155-.03*t-(.014 if k%2 else 0); z=-.20+.38*t; c=1.325-.01*t; G.append([(-w,c-h,z),(w,c-h,z),(w,c+h,z),(-w,c+h,z),(-w,c-h,z)])
        m.loft(np.array(G),'leather',flat=True,cu=True); g=m.parts[-1]; 
        if (g['n']*(g['p']-g['p'].mean(0))*[1,1,0]).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        with m.at(0,1.31,.22): m.prism(Polygon(circle(0,0,.055,18)),0,.10,'brass',smooth=30); m.panel(circle(0,0,.043,16),'glass_win',.101)
    m.wbox(-.3,.3,0,1.5,-.3,.3,'wood')
if __name__=='__main__': build().finish(rays=30,dist=4.,lods=((1,None),(2,(.4,.02)),(4,(.13,.2))),maxd=(40,120,None),int_lods=((1,None),(2,(.4,.02)),(4,(.15,.2))),dirt=.7)
