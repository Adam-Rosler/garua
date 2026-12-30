"""7 farallon_plaza: open-air mall cut into the edge of the cliff.  Every outline (galleries, courts, terraces, roofs, stairs, escalators, parapets, canopies, pergolas, planters, parasols)
was measured on the 5 cm aerial photo and on photographs and lies in mall_plan.json; heights from counted stairs and people.  Larcomar; shop fronts carry generic signs and, like the interiors, do not depict real tenants.
Levels: P 0 esplanade, G -3.8 gallery, C -7.7 courts, L -11.3 lower yard with the cinema, T -14.3 cafe terrace, V -17.4 viewpoint terrace.  Local +X along the cliff (south-east), +Z = sea."""
import json,os
from lm import *; from shops import *; from rooms import *; from mall_kit import *; from mall_rooms import cinema,vwall
import mall_site as MS, ground
from shapely import affinity
def fill_gaps(B,H,st=.1,mat='concrete_smooth~B9B5AC'):
    """floors under the narrow slots between slabs and walls: raster of rays straight down inside the opening; every place that meets nothing gets a floor at the level of its lowest neighbour"""
    import cv2; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    T=np.concatenate([q['p'][q['i']] for q in B.m.parts+B.i.parts if q['lod']&1 and mats.get(q['mat'])['alpha']=='opaque']).astype(np.float32); T=T[np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,1]>1e-7]; sc=rs.EmbreeScene(); TriangleMesh(sc,T); x0,z0,x1,z1=H.bounds; X,Z=np.meshgrid(np.arange(x0,x1,st),np.arange(z0,z1,st)); In=shapely.contains_xy(H.buffer(.02),X,Z); o=np.column_stack([X[In],np.full(In.sum(),60.),Z[In]]).astype(np.float32); r=sc.run(o,np.tile(np.float32([0,-1,0]),(len(o),1)),output=True); Y=np.full(X.shape,np.nan); Y[In]=np.where(r['primID']>=0,60.-r['tfar'],np.nan); G=(In&np.isnan(Y)).astype(np.uint8); n,L,S,C=cv2.connectedComponentsWithStats(G,connectivity=8); K=np.ones((9,9),np.uint8); A=0; k_=0
    for k in range(1,n):
        x,z,w,h,a=S[k]
        if a*st*st<.012: continue
        j,i=slice(max(0,z-6),z+h+6),slice(max(0,x-6),x+w+6); g=(L[j,i]==k).astype(np.uint8); ring=(cv2.dilate(g,K)>0)&(g==0); y=Y[j,i][ring]; y=y[np.isfinite(y)]
        if len(y)<4: continue
        lev=float(np.percentile(y,12 if a*st*st<3 else 50)); P=unary_union([sbox(X[0,0]+(i.start+c.start)*st-st/2,Z[0,0]+(j.start+q)*st-st/2,X[0,0]+(i.start+c.stop)*st-st/2,Z[0,0]+(j.start+q)*st+st/2) for q in range(g.shape[0]) for c in np.ma.clump_masked(np.ma.masked_array(g[q],g[q]>0))]) if g.any() else None
        if P is None: continue
        P=P.buffer(.16,join_style=2).intersection(H); q=P.simplify(.06); P=q if q.is_valid else P
        with B.m.solid('stone'): B.m.floor(P,lev-.015,mat,grid=12.)
        A+=a*st*st; k_+=1
    print('slots closed:',k_,'m2',round(A,1))
def under_floors(B,H,st=.1,far=1.3,mat=FLW):
    """the outlines of the floors were traced from above, where roofs, bridge and balconies hide the last metre before the shop fronts: carry each floor on to the wall wherever nothing at all lies below"""
    import cv2; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    T=np.concatenate([np.asarray(p,float).reshape(-1,3)[np.asarray(i).reshape(-1,3)] for w in(B.m,B.i) for _,p,i in w.walk]).astype(np.float32); n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); up=n[:,1]>.35*np.maximum(np.linalg.norm(n,axis=1),1e-9); F=rs.EmbreeScene(); TriangleMesh(F,T[up]); W=rs.EmbreeScene(); TriangleMesh(W,T[abs(n[:,1])<.05*np.linalg.norm(n,axis=1)])
    x0,z0,x1,z1=H.bounds; X,Z=np.meshgrid(np.arange(x0,x1,st),np.arange(z0,z1,st)); In=shapely.contains_xy(H,X,Z); o=np.column_stack([X[In],0*X[In],Z[In]]).astype(np.float32); jobs=[]
    for lev in(YG,YC,YL,YT):
        o[:,1]=lev+.9; r=F.run(o,np.tile(np.float32([0,-1,0]),(len(o),1)),output=True); y=np.full(X.shape,np.nan); y[In]=np.where(r['primID']>=0,lev+.9-r['tfar'],-999); at=abs(y-lev)<.03; none=y<-900; R=at.copy()
        for k in range(int(far/st)):                                                    # grow over the empty cells, but not through walls
            G=np.zeros_like(R)
            for dj,di in((0,1),(0,-1),(1,0),(-1,0)):
                c=np.roll(R,(dj,di),(0,1))&none&~R&~G; j,i=np.nonzero(c)
                if not len(j): continue
                q=np.column_stack([X[j,i]-di*st,np.full(len(j),lev+.5),Z[j,i]-dj*st]).astype(np.float32); w=W.run(q,np.tile(np.float32([di,0,dj]),(len(q),1)),output=True); f=~((w['primID']>=0)&(w['tfar']<st)); G[j[f],i[f]]=True
            if not G.any(): break
            R|=G
        jobs.append((lev,R&~at))
    for lev,g in jobs:
        g=cv2.morphologyEx(g.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8)); P=unary_union([sbox(X[0,0]+(c.start-.5)*st,Z[0,0]+(j-.5)*st,X[0,0]+(c.stop-.5)*st,Z[0,0]+(j+.5)*st) for j in range(g.shape[0]) if g[j].any() for c in np.ma.clump_masked(np.ma.masked_array(g[j],g[j]>0))])
        if P.is_empty: continue
        P=P.buffer(.14,join_style=2).simplify(.14).buffer(0).intersection(H); print('floor under cover at',lev,round(P.area,1),'m2')
        with B.m.solid('stone'),B.m.lod(L0|L1): B.m.floor(P,lev-.006,mat,grid=14.)
def build():
    B=LM('farallon_plaza'); m,i=B.m,B.i; g=Kit2(B); rs=np.random.RandomState(7); A=MS.areas(); C=A['cliff']; f=MS.field(B,A); sea=inside(C.buffer(.6)); far_=lambda P:inside(P)
    # ------------------------------------------------------------ floors
    GW,GE,CW,CE,LP,TER=A['GW'],A['GE'],A['CW'],A['CE'],A['LP'],A['TER']; bridge,view=PG('bridge'),close_(PG('view','view_n','strip_g'),.2)
    CEI='plaster#EDEAE2'
    with m.solid('stone'):
        for P,y,ang in((GW,YG,-1.05),(GE.difference(bridge.buffer(.02)),YG,.45),(bridge,YG,-.532),(CW,YC,-1.05),(A['CM'],YC,.532),(CE,YC,.60)): m.floor(P,y,FLW,grid=6.,uvrot=ang)
        m.floor(A['STR'],YC,'planks~D2D0CD',grid=6.,uvrot=.46); m.floor(LP,YL,FLW,grid=4.); m.floor(PG('well_floor'),YL,'concrete_floor',grid=4.); m.floor(A['TF'],YT,'pavers~8D7F72',grid=4.); m.floor(view,YV,'concrete_floor~A9A59C',grid=6.); m.floor(PG('lowprom').buffer(.1).difference(sbox(80,31,99.8,36)),YL,'concrete_floor~B1AEA6',grid=5.); m.floor(PG('slab'),YG-.2,'concrete_smooth',grid=4.); m.floor(PG('ledge').difference(PG('gal_w').buffer(.05)),YG-.3,'concrete_worn',grid=4.)
    with m.nosolid():
        m.floor(GW,YG-.42,CEI,down=True,grid=5.); m.floor(GE,YG-.42,CEI,down=True,grid=5.); m.floor(A['STR'].union(CE).union(A['CM']).buffer(-.05),YC-.38,CEI,down=True,grid=9.)
        dashes(m,CW,YC+.006,-1.05,2.75,1.55,.56,.12,'planks~4E5156',1); dashes(m,A['CM'],YC+.006,.532,2.6,1.6,.56,.12,'planks~4E5156',2); dashes(m,bridge,YG+.006,-.532,2.7,1.5,.56,.12,'planks~5A5D61',3); dashes(m,GW.union(GE.difference(bridge)),YG+.006,.3,3.2,1.7,.5,.12,'planks~6A6D70',4); dashes(m,A['STR'],YC+.006,.46,2.05,.62,1.1,.30,'planks~8E8F90',5)
        for k in PLAN['marks']:
            P=Polygon(k['p']).buffer(0); y={-3.8:YG,-7.7:YC}[k['y']]
            if not P.is_empty and k['c']!='#2f5574': m.floor(P,y+.009,'planks~'+k['c'][1:].upper())
        m.floor(PG('floorart'),YC+.010,'epoxy' if 0 else 'plaster~29BFD0'); m.floor(affinity.scale(affinity.rotate(Point(-17.6,-7.9).buffer(.75),0),1.,.75),YC+.014,'plaster~E08A4A'); m.floor(PG('mat'),YC+.012,'concrete_smooth~2F5574'); m.floor(PG('frame').difference(PG('mulch')),YC+.010,'granite_dark'); m.floor(PG('band'),YC+.010,'planks~4A4D52')
        m.floor(PG('cafe_t'),YC+.012,'w:wood_deck~4A3F38'); m.floor(PG('strip_g'),YV+.012,TRF,grid=5.)
    # ------------------------------------------------------------ slab edges and glass rails of the galleries
    opn_=unary_union([CW.buffer(.3),A['CM'].buffer(.3),CE.buffer(.3),A['STR'].buffer(.3),LP]).difference(GW).difference(GE)
    edge(m,close_(GW.union(PG('st_wide').buffer(.1)),.1),YG,inside(opn_)); edge(m,GE,YG,inside(opn_)); edge(m,GW,YG-.02,inside(PG('well_floor').buffer(.8)),lit=False)
    edge(m,unary_union([A['CM'],CE,A['STR']]).buffer(.01),YC,inside(LP.buffer(.35)),d=.38); edge(m,CW,YC,inside(PG('void_w')),d=.38); edge(m,A['STR'],YC,inside(PG('void_e')),d=.38)
    RL34=[p for p in RL(34) if p[0]<24.3]+[(26.85,-9.85)]; RL35=[(30.95,-9.42),(31.9,-9.72),(33.1,-10.05)]+[p for p in RL(35) if p[0]>34.]
    for q in(RL34,RL35,[RL(51)[-1],(73.75,30.8),(73.75,29.8),(76.95,29.65),(77.1,28.95),(78.2,28.36)]): frail(m,q,YG,'glass')
    frail(m,[(17.6,22.5),(12.6,29.35),(10.75,29.0)],YC,'white')
    for k,y,kd in((2,YG,'glass'),(5,YG,'glass'),(18,YG,'glass'),(45,YG,'glass'),(46,YG,'glass'),(48,YG,'glass'),(50,YG,'glass'),(51,YG,'glass'),(15,YG-.2,'black'),(16,YG,'black'),(21,YC,'glass'),(22,YC,'glass'),(44,YC,'glass'),(29,YP,'green'),(30,YP,'green'),(32,YP,'green'),(41,YC,'white')): frail(m,RL(k),y,kd)
    frail(m,[(54.3,15.6),(56.0,17.9),(58.6,19.7),(63.2,22.7),(69.75,27.2),(72.3,25.05)],YC,'glass'); frail(m,RL(43),YC,'glass')
    # ------------------------------------------------------------ rim of the esplanade: retaining wall, parapet with coping, pillars and green rail
    for q in(MS.RIMW,MS.RIME):
        lowwall(m,q,YP,1.10,t=.30,down=.95,mat='plaster#EFEDE7')
        with m.nosolid(): m.tube([(a,1.32,b) for a,b in q],.028,GST,n=6); w=resamp(q,2.); [m.cyl(a,b,.016,1.08,1.32,GST,n=5) for a,b in w]; m.sweep([(.155,-.95),(.155,-.72),(.26,-.72),(.26,-.95),(.155,-.95)],q,'metal_paint~3A3E42')
    for a,b in PLAN['pillars']:
        if LineString(RL(13)).distance(Point(a,b))<.6:
            with m.at(a,0,b,yaw=0.): m.box(-.25,.25,-.6,1.12,-.25,.25,'plaster#ABABA8',skip='y',bevel=.02); m.box(-.30,.30,1.12,1.20,-.30,.30,'plaster#9C9C9A',bevel=.015)
            continue
        if min(LineString(MS.RIMW).distance(Point(a,b)),LineString(MS.RIME).distance(Point(a,b)))<.6: 
            with m.at(a,0,b,yaw=.2): m.box(-.24,.24,-.6,1.24,-.24,.24,'plaster#EFEDE7',skip='y',bevel=.02); m.box(-.28,.28,1.24,1.31,-.28,.28,COP,bevel=.015)
    gy=lambda x,z:float(np.interp(x,(-127,-105,-90,-76,-71),(-.54,-.47,-.41,-.33,-.18))) if x<-76 else float(np.interp(z,(-4.4,18.7),(-.10,-.33)))          # the esplanade falls towards the west
    lowwall(m,[(a,gy(a,b),b) for a,b in RL(4)],0,1.10,t=.25,down=.75); lowwall(m,[(a,gy(a,b),b) for a,b in resamp(RL(3),6.)],0,1.25,t=.30,down=.6); lowwall(m,RL(6),YP,1.0,t=.30,down=1.6); lowwall(m,RL(13),-.25,.95,t=.30,down=.70,mat='plaster#B4B4B0',cop='plaster#A6A6A3')
    with m.nosolid(): m.tube([(a,1.0,b) for a,b in RL(14)],.028,GST,n=6); m.tube([(a,.88,b) for a,b in RL(14)],.012,GST,n=4)          # grey parapet, capped piers, one tube: photo of 3 Jan 2025
    lowwall(m,RL(56),YP,.25,t=.25,down=.6); frail(m,RL(56),YP+.1,'glass',1.0)
    for k in(0,1): lowwall(m,RL(k),-.53,.5,t=.3,down=.5,mat='plaster~CDBB98')
    # ------------------------------------------------------------ glass canopies over the shop fronts
    with m.nosolid():
        for n in('can_nw','can_n','can_ne','can_e'):
            P=PG(n); m.floor(P.buffer(-.02),-.70,'glass_dark',grid=6.); m.floor(P.buffer(-.02),-.74,'glass_dark',down=True,grid=6.)
            rim_=lambda o,j:shapely.distance(LineString(MS.RIMW),shapely.points(o))+0>.9; rim2=lambda o,j:shapely.distance(LineString(MS.RIME),shapely.points(o))>.9
            for q,c in runs(P,(lambda o,j:rim_(o,j)&rim2(o,j))): m.sweep([(-.08,-.90),(.04,-.90),(.04,-.62),(-.08,-.62),(-.08,-.90)],q,'metal_paint#white')
        for b in PLAN['beams']:
            if b['k']=='c': m.tube([(*(b['a'][0],),-.80,b['a'][1]),(b['b'][0],-.80,b['b'][1])],max(.05,b['w']*.45),'metal_paint#white',n=4,twist=PI/4)
            elif b['y']>-5: m.tube([(b['a'][0],-1.05,b['a'][1]),(b['b'][0],-1.05,b['b'][1])],max(.10,b['w']*.4),'metal_paint#white',n=4,twist=PI/4)
    MS.shell_walls(g,A,f,C)
    MS.drum(g,A,rs); MS.stairs(g,A,f); MS.roofs(g,A,f); MS.loose(g,A,rs); MS.shops_(g,A); cin=dict(outer=False,entry='patio_cine')
    with g.at(-1,YL+5,-5.5,yaw=PI): cinema(g,**cin)
    MS.cinefront(g); MS.dock(g,A); MS.ground_(g,A,f,C,rs); MS.nav(g); MS.lights(g)
    under_floors(B,unary_union([Polygon(q.exterior) for q in polys(A['hole'])]).buffer(1.4)); fill_gaps(B,unary_union([Polygon(q.exterior) for q in polys(A['hole'])]))
    foot=unary_union([A['hole'],LineString(MS.RIMW).buffer(.3),LineString(MS.RIME).buffer(.3),C]).buffer(.05); B.cut(A['hole'].buffer(-.04)); B.more=dict(complete=True)
    B.sun=[52,20]; B.notes='Real plan (all outlines within a few decimetres of the 2022 aerial photo), generic shop signs (no real tenants). Levels: esplanade 0, gallery -3.8, courts -7.7, cinema yard -11.3, cafe terrace -14.3, viewpoint terrace -17.4, control level -16.3, loading dock -12.2 (reached by car through the garage exit ramp and a tunnel). The cliff between the terraces and z = 80 is part of the model because the terrain model keeps the plateau too far out.'
    for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_walls.json'))):      # recesses between the shop blocks that were open to the sky behind: the wall up to the ceiling, drawn on the side one can stand on (collision: the seals)
        P=np.array(q['line'],float); s_=q['side']; u=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(P,axis=0).T))]); mt_='concrete_board' if q['near'] and q['near'].startswith('concrete_board') else CEM
        with B.m.nosolid():
            for (a,b),(c,d),u0,u1 in zip(P[:-1],P[1:],u[:-1],u[1:]):
                l=math.hypot(c-a,d-b); n=(-(d-b)/l*s_,0,(c-a)/l*s_); y0,y1=q['y0']-.35,q['y1']
                B.m.add([(a,y0,b),(c,y0,d),(c,y1,d),(a,y1,b)],[n]*4,[(u0,-y0),(u1,-y0),(u1,-y1),(u0,-y1)],[(0,1,2),(0,2,3)] if s_>0 else [(0,2,1),(0,3,2)],mt_,(.92,.92,.92))
    for q in([(59.35,-5.91),(60.11,-5.32)],): frail(B.m,q,YG,'glass')
    for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_seals.json'))):      # collision only: edges of floors where one could walk into nothing
        for (a,b),(c,d) in zip(q['line'][:-1],q['line'][1:]): B.m.wtri([(a,q['y0'],b),(c,q['y0'],d),(c,q['y1'],d),(a,q['y1'],b)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
    for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_solid.json'))):      # collision only, on surfaces that are drawn already (wall ends, posts, balustrades) but stopped nobody; kind 'edge' = beside escalators and stairs with a drop of 1.5 m or more
        (a,b),(c,d)=q['line']; B.m.wtri([(a,q['y0'],b),(c,q['y0'],d),(c,q['y1'],d),(a,q['y1'],b)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
    # exit ramp: where two straight pieces meet at an angle a wedge of floor and of the side wall was missing; loading dock: the end of the ramp beside the gate wall was open
    B.m.add([(114.,-3.3,-46.2),(112.701,-3.3,-43.833),(112.974,-3.3,-43.92)],[(0,1,0)]*3,[(114.,-46.2),(112.701,-43.833),(112.974,-43.92)],[(0,1,2)],'w:concrete_road',(.92,.92,.92))
    for (a,b),(c,d),y0,y1,n in(((112.701,-43.833),(112.974,-43.92),-3.4,.96,(-.304,0,-.953)),((70.301,-24.933),(71.,-24.933),-12.25,-9.05,(0,0,-1))):
        l=math.hypot(c-a,d-b); B.m.add([(a,y0,b),(c,y0,d),(c,y1,d),(a,y1,b)],[n]*4,[(0,-y0),(l,-y0),(l,-y1),(0,-y1)],[(0,2,1),(0,3,2)],'concrete_board',(.92,.92,.92))
    # places where one could walk but no floor was drawn (the plates in mall_site.py only carried people), 28 Dec 2026: the paving runs on to the walls, 1 cm lower so that it disappears under the paving that is there
    with B.m.solid('stone'):
        for q in([(-18.6,-9.),(-14.25,-9.),(-14.25,-8.6),(-16.,-1.7),(-18.6,-1.7)],[(75.9,20.),(79.32,20.),(79.32,22.9),(75.9,22.9)],[(8.7,-11.1),(10.55,-12.5),(11.,-12.2),(11.35,-9.),(11.35,-7.8),(9.5,-9.7)],[(74.2,24.0),(75.9,23.7),(75.9,24.9),(74.2,24.95)],[(-5.4,12.95),(-3.0,12.95),(-3.0,13.6),(-5.4,13.6)]): B.m.floor(Polygon(q),YC-.012,FLW,grid=3.)
        B.m.floor(Polygon([(-12.2,-14.3),(-4.7,-14.5),(9.6,-14.8),(9.6,-13.4),(-12.2,-13.4)]),YG-.012,FLW,grid=3.)
        B.m.floor(Polygon([(79.4,31.45),(86.5,31.2),(90.,31.35),(90.,32.1),(79.4,32.1)]),YV-.012,'concrete_floor~A9A59C',grid=6.); B.m.floor(Polygon([(69.0,27.3),(66.2,30.7),(64.8,30.6),(67.4,26.2)]),YV-.012,'concrete_floor~A9A59C',grid=6.)
        B.m.floor(Polygon([(-69.2,13.1),(-66.8,12.8),(-66.8,16.45),(-69.2,16.45)]),YG-.012,FLW,grid=3.)
    # walls that were missing between two others (one looked in under the city); each leads from the end of one wall to the end of the next.  Third number: which side is seen
    for (a,b),(c,d),y0,y1,(ex,ez),mt_ in(((8.89,-10.9),(9.6,-9.84),YC-.3,YG-.3,(11.,-10.),CEM),((123.6,21.5),(125.15,19.8),YL-.3,-.3,(127.,23.),'concrete_board~A9A59C'),((55.42,18.4),(56.22,18.3),YV-.2,YC,(56.,22.),'plaster~DDD8CC'),((-85.05,-10.25),(-86.05,-4.95),YG-.4,-.03,(-90.,-7.),'plaster~DDD8CC'),((93.9,31.6),(94.,31.),-15.6,YP-.35,(96.,33.),'concrete_board~A9A59C'),((-47.1,-2.6),(-47.1,-2.1),YG-.3,YG+2.95,(-45.,-2.3),CEM),((-102.95,2.05),(-104.05,3.75),YG-.4,-.03,(-100.,5.),'plaster~DDD8CC'),((94.,31.),(98.7,32.),-15.6,YL+.05,(95.,34.),'concrete_board~A9A59C'),((98.7,32.),(99.9,31.57),-15.6,YL+.05,(100.,34.),'concrete_board~A9A59C'),((-35.62,-13.83),(-35.3,-13.76),YG-.3,YG+2.95,(-35.4,-12.),'plaster~DDD8CC'),((-4.83,13.68),(-4.7,12.92),YC-.3,YG-.42,(-4.2,13.6),CEM),((99.29,11.45),(99.03,11.9),YG-.3,YG+2.95,(98.,10.8),CEM),((58.28,-1.0),(58.6,-1.27),YL-.3,YL+2.6,(57.6,-1.2),CEM),((55.52,17.9),(55.33,18.45),YV-.2,YC-.4,(54.9,18.1),'plaster~DDD8CC'),((115.36,-50.62),(116.32,-50.24),-2.6,.35,(116.5,-52.),'concrete_board~A9A59C'),((116.3,-50.27),(116.5,-49.9),-2.6,.35,(117.,-51.),'concrete_board~A9A59C'),((-113.42,29.85),(-113.42,31.2),YG-1.6,YG-.03,(-112.,31.),'concrete_smooth~BDB9B0')):
        l=math.hypot(c-a,d-b); n=np.array([-(d-b)/l,0,(c-a)/l]); s_=1 if n[0]*(ex-a)+n[2]*(ez-b)>0 else -1
        P=[(a,y0,b),(c,y0,d),(c,y1,d),(a,y1,b)]; B.m.add(P,[n*s_]*4,[(0,-y0),(l,-y0),(l,-y1),(0,-y1)],[(0,1,2),(0,2,3)] if s_>0 else [(0,2,1),(0,3,2)],mt_,(.92,.92,.92)); B.m.wtri(P,[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    # the same stair further down: open underneath towards the glass front; a cheek wall under the steps and the landing, and one across the end (assumption: no photo shows this corner)
    _b=YV-.2; _q=[(84.1,YV-.05),(86.5,YV+1.48),(88.3,YV+1.48),(90.,YV+2.75)]
    _w=[([(a,_b,31.93),(c,_b,31.93),(c,d,31.93),(a,b,31.93)],(0,0,-1),[(0,2,1),(0,3,2)]) for (a,b),(c,d) in zip(_q,_q[1:])]
    _w.append(([(90.,_b,31.1),(90.,_b,31.95),(90.,YV+3.1,31.95),(90.,YV+3.1,31.1)],(-1,0,0),[(0,1,2),(0,2,3)]))
    for P,nn,tt in _w:
        B.m.add(P,[nn]*4,[(p_[0]+p_[2],-p_[1]) for p_ in P],tt,'concrete_board~A9A59C',(.8,.8,.8)); B.m.wtri(P,[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    # stair beside the viewpoint: its steps ended 0.7 m before the wall behind them; a sloping strip just below the steps closes the slot
    B.m.add([(93.9,-13.45,31.0),(93.9,-13.45,32.1),(98.7,-11.65,32.1),(98.7,-11.65,31.95)],[(-.35,.94,0)]*4,[(93.9,31.),(93.9,32.1),(98.7,32.1),(98.7,31.95)],[(0,1,2),(0,2,3)],'concrete_floor',(.85,.85,.85))
    B.m.wtri([(93.9,-13.45,31.0),(93.9,-13.45,32.1),(98.7,-11.65,32.1),(98.7,-11.65,31.95)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    # slits of 0.05 to 0.7 m left open in the floors, in front of shop doors and beside columns; one saw the level below or nothing at all (slits.py, 28 Dec 2026).  Paving 1 cm below the floor beside it
    with B.m.solid('stone'),B.m.lod(L0):
        for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_slits.json'))): B.m.floor(Polygon(q['p']).buffer(0),q['y']-.012,FLW if q['y']>-8 else 'concrete_floor~A9A59C',grid=20.)
    # garage entry ("INGRESO"): the ramp of the street goes down to a portal that this model does not have, one drove or walked into nothing.  Closed roller gate at the foot of the ramp: the portal is real (aerial photo 2022), that it is shut is an assumption until the way in is built
    with B.m.face((116.52,-53.75),(115.40,-50.50)),B.m.solid('metal'):
        L_=math.dist((116.52,-53.75),(115.40,-50.50)); B.m.box(0,.22,-2.6,.35,-.14,.10,'concrete_board~A9A59C'); B.m.box(L_-.22,L_,-2.6,.35,-.14,.10,'concrete_board~A9A59C'); B.m.box(.22,L_-.22,.0,.35,-.14,.10,'concrete_board~A9A59C'); B.m.box(.22,L_-.22,-2.6,0.,-.08,-.03,'shutter#8A8F8C')
    for x,y,z,h in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mall_net.json')))['at']: B.m.wtri([(x-h,y,z-h),(x+h,y,z-h),(x+h,y,z+h),(x-h,y,z+h)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    # closed door: the lift at the west end of the gallery (its house stands on the esplanade on the aerial photo of 2022; the door itself is an assumption)
    for a,b,y0,h,mt_ in(((-103.96,3.61),(-103.31,2.61),YG,2.15,'metal_paint~A9ADB0'),):
        with B.m.face(a,b),B.m.solid('stone'): B.m.box(0,math.dist(a,b),y0,y0+h,-.03,.05,mt_)
    # store room behind the locked door "deposito" beside the control room: the door can be kicked in and there was nothing behind it.  Bare small room, size is an assumption (no photo)
    _x0,_x1,_z0,_z1,_y0,_y1=63.6,66.2,-19.02,-16.7,-16.3,-13.8; _a,_b,_t=64.42,65.53,-14.17
    def _f(P,n,uv,mt):
        q=np.cross(np.subtract(P[1],P[0]),np.subtract(P[2],P[0])); tt=[(0,1,2),(0,2,3)] if float(np.dot(q,n))>0 else [(0,2,1),(0,3,2)]; B.m.add(P,[n]*4,uv,tt,mt,(.8,.8,.8)); B.m.wtri(P,[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    _r=lambda x0,x1,z,y0,y1:[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)]; _s=lambda x,z0,z1:[(x,_y0,z0),(x,_y0,z1),(x,_y1,z1),(x,_y1,z0)]; _h=lambda y,z0:[(_x0-.05,y,z0),(_x1+.05,y,z0),(_x1+.05,y,_z1+.05),(_x0-.05,y,_z1+.05)]      # floor and ceiling run under the walls and the dock's floor: no slit of sky
    for P,n in((_r(_x0,_x1,_z1,_y0,_y1),(0,0,-1)),(_r(_x0,_a,_z0,_y0,_y1),(0,0,1)),(_r(_b,_x1,_z0,_y0,_y1),(0,0,1)),(_r(_a,_b,_z0,_t,_y1),(0,0,1)),(_s(_x0,_z0,_z1),(1,0,0)),(_s(_x1,_z0,_z1),(-1,0,0))): _f(P,n,[(p_[0]+p_[2],-p_[1]) for p_ in P],'plaster~DDD8CC')
    for P,n,mt in((_h(_y0,-19.5),(0,1,0),'concrete_floor~A9A59C'),(_h(_y1,_z0-.05),(0,-1,0),'plaster~DDD8CC')): _f(P,n,[(p_[0],p_[2]) for p_ in P],mt)
    frail(B.m,[(-68.4,21.8),(-65.4,22.0),(-62.3,22.2)],YG,'glass')      # edge of the gallery: the paving ends here on the aerial photo of 2022; the kind of railing is carried on from its neighbour (assumption)
    MS.cams(B); return B
if __name__=='__main__': build().finish(rays=24,maxd=(55,150,None),lods=((1,None),(2,(.36,.035)),(4,(.13,.15))),int_lods=((1,None),(2,(.30,.03)),(4,(.20,.10))),int_maxd=(32,75,150),dist=5.)
