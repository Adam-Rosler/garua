"""Site geometry of the mall: areas, own cliff ground, walls, drum with the pool terrace, stairs, arched roofs, shop rows, dock with its tunnel, navigation."""
from lm import *; from shops import *; from rooms import *; from mall_kit import *; from mall_rooms import vwall,terr_set
from shapely import affinity; from shapely.ops import nearest_points as nearest_pts
import ground,relief,yard
RIMW=[(-46.2,15.9),(-46.7,5.8),(-47.,-2.4),(-42.4,-5.3),(-40.4,-7.1),(-38.6,-9.2),(-37.1,-11.6),(-36.3,-13.6),(-35.5,-13.8),(-27.8,-13.9),(-12.5,-14.1),(-12.2,-13.1),(-10.6,-10.7)]
RIME=[(9.3,-10.9),(11.4,-14.5),(23.2,-14.9),(34.9,-14.),(46.4,-12.8),(57.9,-11.6),(70.8,-9.4),(75.1,-8.1),(79.5,-5.9),(86.1,-2.),(89.3,.7),(92.2,3.5),(94.9,6.4),(96.7,8.4),(98.3,10.6)]
FST=[(68.,-7.7),(75.,-5.2),(81.2,-1.7),(86.8,2.6),(92.2,8.1)]                                               # shop fronts under the gallery along the eastern strip
LPW=[(94.0,31.0),(98.7,32.0),(101.9,30.85),(107.3,29.6),(112.5,27.9),(117.9,25.1),(123.6,21.5)]              # tall wall between the lower promenade and the esplanade
RI,RO=10.82,13.62; AW=(-1.345,-2.342); AE=(1.345,2.415)
# three flights with two landings on each side (treads and landings read on the aerial photo 2022, rises 9+7+6 = 22 of 17 cm; slope and first landing agree with the photographs 190855605 and 190855668 of 2018)
FW=((-1.345,-1.555,9),(-1.793,-1.958,7),(-2.200,-2.342,6)); FE=((1.345,1.555,9),(1.815,1.980,7),(2.275,2.415,6)); RISE=3.8/22
TW=((1.300,0.),(1.515,-9*RISE),(1.762,-9*RISE),(1.930,-16*RISE),(2.165,-16*RISE),(2.310,-3.8)); TE=((1.300,0.),(1.515,-9*RISE),(1.785,-9*RISE),(1.950,-16*RISE),(2.240,-16*RISE),(2.385,-3.8))      # upper edge of the outer side
def trim(a): a=np.asarray(a,float); t=np.abs(a); return np.where(a<0,np.interp(t,*zip(*TW)),np.interp(t,*zip(*TE)))
def nosing(F):
    y=0.; q=[]
    for a,b,n in F: q.append((a,y)); y-=n*RISE; q.append((b,y))
    return q                                                      # curved stairs of the drum: radii, lathe angles of head and foot
RAMP=[(116.6,-19.4),(115.2,-23.2),(115.2,-26.6),(116.8,-30.),(118.7,-32.9),(119.9,-36.2),(120.,-39.7),(118.3,-43.),(116.,-45.3),(114.,-46.2)]      # real garage exit ramp, 5 m wide
TUN=[(114.,-46.2),(110.6,-47.9),(104.,-50.2),(92.,-51.2),(83.5,-50.2),(77.,-45.5),(74.,-38.5),(73.,-31.),(73.,-25.)]      # tunnel down to the loading dock (own design)
def arc(r,a0,a1,n=24): return [(r*math.sin(a),r*math.cos(a)) for a in np.linspace(a0,a1,n)]
def sector(r0,r1,a0,a1,n=24): return Polygon(arc(r0,a0,a1,n)+arc(r1,a1,a0,n))
def yW(z): return -2.75-2.1*np.clip((np.asarray(z,float)-16.3)/16.,0,1.1)**1.7
def yE(x,z): return -3.95-2.2*np.clip(((np.asarray(x,float)-53.9)*.152+(np.asarray(z,float)-6.6)*.988)/16.,0,1.2)**1.7
def areas():
    A={}
    PAS=sbox(-12.6,-14.,11.4,-4.).difference(Point(0,0).buffer(RI-.07,quad_segs=24)).intersection(Polygon([(0,0),(-21.8,-20.6),(0,-40),(21.5,-21.)])); A['PAS']=PAS
    A['GW']=close_(unary_union([PG('gal_w','gal_s1','gal_s2','deck_nw','gal_n','wavy'),PAS]),.25)
    A['GE']=close_(PG('gal_e','bridge'),.2); A['GWELL']=PG('gal_well')
    bw=Polygon([(-44.2,15.4),(-44.2,-3.9),(-37.2,-11.3),(-16.2,-11.3),(-15.3,-9.8),(-36.4,-9.4),(-42.4,-3.2),(-41.9,14.9)]); ring=Polygon([(-9.4,13.9),(-13.2,10.),(-16.4,4.),(-16.9,-2.1),(-15.,-9.6),(-12.,-11.),(0,0),(0,14)])
    cw=close_(unary_union([PG('court','gap_w','yard_w','st_wide'),bw]),.2).difference(PG('void_w')); A['CW']=max(polys(cw),key=lambda q:q.area)
    be=Polygon([(10.6,-12.3),(24.2,-12.2),(24.2,-10.35),(34.2,-10.3),(34.2,-11.4),(45.2,-10.1),(50.9,-9.3),(51.1,-7.0),(45.,-8.),(34.,-9.),(24.,-9.8),(9.9,-9.8)]); tri=Polygon([(10.7,20.),(16.3,21.),(18.3,22.35),(12.6,29.4),(10.7,29.)])
    A['CM']=max(polys(close_(unary_union([PG('mid','balcony','cafe_t','ring'),be,tri,Polygon([(33.,-10.),(24.,-10.),(24.,-5.),(33.,-5.)])]),.25).difference(PG('platform').buffer(-.05))),key=lambda q:q.area)
    LP=close_(unary_union([PG('yard','void_e'),sbox(51.1,-11.5,66.9,-5.5),sbox(66.,-11.5,68.,-7.7)]),.3); A['LP']=LP
    A['STR']=max(polys(close_(unary_union([PG('strip'),Polygon(FST+[(91.4,8.7),(85.6,2.9),(78.8,-1.5),(73.3,-4.3),(67.9,-6.2)])]),.2).difference(LP)),key=lambda q:q.area)
    A['CE']=max(polys(close_(PG('east','curv','frame'),.2).difference(LP).difference(A['STR'].buffer(.01))),key=lambda q:q.area); A['CM']=A['CM'].difference(A['CE']).difference(A['CW'])
    A['SW']=sector(RI,RO+.12,*AW); A['SE']=sector(RI,RO+.12,*AE); A['BW']=sector(9.47,RI,*AW); A['BE']=sector(9.55,RI,*AE)
    T_=close_(unary_union([PG('terrace'),sector(8.,9.5,*AW)]),.1).intersection(sbox(-20,-11.6,20,20)); A['TER']=max(polys(T_.difference(unary_union([A['SW'],A['SE'],A['BW'],A['BE']]).buffer(.005))),key=lambda q:q.area)
    A['DRUM']=close_(unary_union([A['TER'],A['SW'],A['SE'],A['BW'],A['BE'],PG('rail_s')]),.15)
    A['TF']=close_(unary_union([PG('terr_c'),sbox(-11.3,29.3,11.8,32.)]),.2)
    deep='gal_w ledge well_floor gal_well wall_w wall_se wavy gal_s1 gal_s2 slab deck_nw court gal_n yard_w turf cornice lattice rail_s mid gal_e yard void_e east strip frame curv bridge view view_n strip_g roof_w roof_e balcony terr_c svc facade_s dark_m lowprom walkway st_wide st_walk st_south st_se st_wa st_wb st_wc st_paint'.split()
    stairV=Polygon([(83.,31.6),(100.2,31.8),(100.2,35.7),(83.,35.7)]); tower=Polygon([(123.75,21.55),(125.05,19.95),(129.35,25.4),(132.85,25.5),(130.0,28.35)]).buffer(0); path=Polygon([(131.2,16.8),(134.95,17.0),(134.95,21.25),(131.0,20.9)]); A['tower'],A['path'],A['stairV']=tower,path,stairV
    S=close_(unary_union([PG(*deep),tri,stairV,tower,path,A['DRUM'],A['TF'],sbox(7.4,17.4,10.6,29.6),LineString(RL(56)).buffer(1.3,cap_style=2)]),.45); S=unary_union([Polygon(q.exterior,[h for h in q.interiors if Polygon(h).area>8]) for q in polys(S)]); S=S.difference(Polygon([(78.2,28.45),(95.75,13.9),(101.9,20.3),(104.6,18.1),(120.,10.),(124.,21.2)]+LPW[::-1][:-1]+[(93.9,30.7),(85.,29.6),(78.,29.4)]).buffer(-.02))
    BIG=Polygon([(-127.6,31.2),(-120,29.5),(-90,24),(-66,22.5),(-52,21),(-44,18.5),(-31,19.6),(-24,21),(0,24),(12,24),(15.5,20.5),(31,20.8),(32,17.5),(54,15.5),(58,24),(66,32.5),(84,33),(98,33.5),(106,32),(118,28),(127,25),(131.2,21.5),(138,21.5),(138,56),(116,62),(104,72),(96,84),(60,83),(-122,83)])
    st=close_(unary_union([S,PG('ledge','slab')]),.4); C=max(polys(BIG.difference(st).difference(Polygon(ROOF).union(Polygon(PLAZA))).buffer(-.05).buffer(.05)),key=lambda q:q.area); C=max(polys(C.union(sbox(-24.2,29.6,-11.2,33.4)).union(Polygon([(30.6,23.2),(55.2,17.7),(55.6,20.6),(31.2,26.1)])).buffer(.02).buffer(-.02)),key=lambda q:q.area); A['cliff']=C; A['BIG']=BIG; A['struct']=S
    rl=LineString(RAMP).buffer(2.75,cap_style=2); A['ramp']=rl; H=unary_union([S,C.buffer(.05)]); H=close_(H,.1).difference(Polygon(PLAZA).buffer(-.05)).difference(Polygon(ROOF).buffer(-.05)); H=max(polys(H),key=lambda q:q.area); A['well']=close_(PG('well_floor','gal_well','wall_w','wall_se'),.45); A['hole']=unary_union([Polygon(H.exterior,[h for h in H.interiors if Polygon(h).area>3]),rl,A['well'],path]); return A          # the sunken patio in the west is a separate opening
ROOF=[(126.2,18.5),(125.15,19.8),(129.4,25.25),(132.9,25.42),(134.1,24.35),(135.45,24.2),(135.05,21.35),(127.9,20.95)]      # planted roof behind the south-east stair (aerial 2022)
PLAZA=[(130.1,28.45),(132.95,25.5),(134.15,24.4),(138.2,24.4),(138.2,31.7),(131.2,31.7)]
def field(B,A):
    """height of the cliff (local y) in and around the built parts: harmonic between the terrain outside and levels just below every edge"""
    b=lambda n,e=.6:close_(PG(*n.split()),.3).buffer(e); fx=[(b('gal_w ledge'),YG-1.1),(b('gal_s1 gal_s2 slab deck_nw wavy',.8),YG-1.0),(b('court yard_w st_wide'),YC-.9),(b('roof_w').intersection(sbox(-40,20,20,40)),YC-1.7),(b('balcony mid').intersection(sbox(10,15,32,30)).union(Polygon([(10.7,20.),(16.3,21.),(18.6,22.6),(12.6,29.7),(10.7,29.)])),YC-.9),(b('roof_e'),YC-2.6),(b('terr_c',.5),YT-.8),(b('view view_n',.6),YV-.8),(A['stairV'].buffer(.4),-14.6),(b('lowprom',.6),YL-.7),(A['tower'].buffer(.4),-10.3),(A['path'].buffer(.3),-2.4),(Polygon(PLAZA).buffer(.3),-.4)]
    # below 24 m under the promenade, under every terrace, the game's terrain model counts as it is (built from road profiles and 30 m satellite heights, not a survey of the cliff); between it and the terraces the slope is interpolated.  No invented gullies: their places show on the aerial photo, their depth is unknown
    D=unary_union([A['BIG'],PG('lowprom'),sbox(-100,14,-40,27)]).buffer(.5); x0,z0,x1,z1=D.bounds; gx,gz=np.meshgrid(np.arange(x0,x1,1.),np.arange(z0,z1,1.)); low=(B.gh(gx,gz)<-24)&(gz>44)
    built=unary_union([p for p,_ in fx]).buffer(3.); LOW=shapely.union_all(shapely.box(gx[low]-.5,gz[low]-.5,gx[low]+.5,gz[low]+.5)).difference(built)
    return ground.harmonic(D,B.gh,1.,fixed=[(LOW,B.gh)]+fx)
def bw(m,p0,p1,y0,y1,mat,grid=2.6,sf='stone'):
    with m.face(p0,p1),m.solid(sf): m.panel((0,y0,math.dist(p0,p1),y1),mat,0,grid=grid)
def chain(m,q,y0,y1,mat,grid=2.6): [bw(m,a,b,y0,y1,mat,grid) for a,b in zip(q[:-1],q[1:])]
def shell_walls(g,A,f,C):
    m=g.m; sea=inside(C.buffer(.7)); W='plaster~DDD8CC'; CC='concrete_smooth~BDB9B0'; GY='plaster~8F959A'; V=close_(PG('view','view_n','strip_g'),.2)
    wall_down(m,close_(A['GW'].union(PG('slab')),.1),YG-.4,W,sea,lambda x,z:f(x,z)-.7); edge(m,close_(A['GW'].union(PG('slab')),.1),YG-.01,sea,d=.4,lit=False)
    wall_down(m,A['CW'],YC-.02,CC,sea,lambda x,z:f(x,z)-.7); wall_down(m,A['CM'],YC-.02,CC,sea,lambda x,z:f(x,z)-.7)
    wall_down(m,A['TF'],YT,'w:stone_clad_grey',sea,lambda x,z:f(x,z)-.8); wall_down(m,V,YV,CC,sea,lambda x,z:f(x,z)-.8); wall_down(m,PG('lowprom').buffer(.1),YL,CC,sea,lambda x,z:f(x,z)-.8)
    # below the buildings: from the court level down to the slope or to the cafe terrace
    we=[(-24.,17.4),(-24.,31.)]; ws=[(-24.,31.),(-11.4,29.9)]; 
    with m.solid('stone'): relief.strip(m,resamp(ws+[(7.35,28.33)],2.4),-15.,YC,GY,normal=1); relief.strip(m,resamp([(7.35,28.33),(10.65,28.06)],2.4),YT+2.75,YC,GY,normal=1); relief.strip(m,resamp([(10.65,28.06),(12.5,27.9)],2.4),-15.,YC,GY,normal=1); relief.strip(m,resamp(we,2.4),-12.,YC,W,normal=1); relief.strip(m,resamp([(12.5,27.9),(10.7,17.4)],2.4),-12.,YC,W,normal=1)
    es=[(31.0,23.6),(55.4,18.2)]
    with m.solid('stone'): relief.strip(m,resamp([(30.1,11.2)]+es+[(54.,7.4)],2.4),-13.5,YC,GY,normal=1); relief.strip(m,resamp([(30.1,11.2),(31.0,23.6)],2.),YC,-5.0,W,normal=1); relief.strip(m,resamp([(55.4,18.2),(54.0,7.4)],2.),YC,-4.6,W,normal=1); relief.strip(m,resamp(es,2.4),YC,-6.05,W,normal=1)
    with m.face(*es): L=math.dist(*es); [art(m,'vitral_0',0,0,0,w=.01) if 0 else m.panel((x,YC+.5,x+3.2,YC+1.5),'glass_win',.012,solid=False) or m.prism(sbox(x-.08,YC+.42,x+3.28,YC+1.58).difference(sbox(x,YC+.5,x+3.2,YC+1.5)),0,.05,DKM,solid=False) for x in np.arange(1.2,L-3.4,4.3)]
    # glazed front of the three storeys above the viewpoint terrace
    def glassfront(a,b,y0,y1,floors,step=1.7):
        L=math.dist(a,b); n=max(1,round(L/step))
        with m.face(a,b):
            m.wbox(0,L,y0,y1,-.3,0,'glass')
            with m.nosolid():
                m.panel((0,y0,L,y1),'glass_win',-.12,grid=3.); ys=np.linspace(y0,y1,floors+1)
                for k,y in enumerate(ys): m.box(0,L,y-.42 if k else y,y if k else y+.12,-.16,.10,CEM if 0<k<floors else DKM,skip='xX')
                with m.lod(MID): [m.box(x-.035,x+.035,y0,y1,-.12,.05,DKM,skip='yY') for x in np.linspace(0,L,n+1)]
                [m.floor((.2,-.18,L-.2,-.13),y-.43,'em_soft',down=True) for y in ys[1:]]
    glassfront((56.2,18.35),(69.0,27.3),YV,YC-.02,2); glassfront((69.0,27.3),(66.2,30.7),YV,YC-.02,2); glassfront((66.0,30.75),(74.4,30.95),YV,YG-.42,3); fs=[(74.4,30.95),(79.4,31.5),(86.5,31.25),(93.9,31.55)]; [glassfront(a,b,YV,YP-.35,4) for a,b in zip(fs[:-1],fs[1:])]
    bw(m,(72.6,25.2),(69.0,27.3),YC-.4,YG-.4,W); chain(m,[(74.4,30.95),(68.2,30.4)][::-1],YG-.42,YG,CEM)
    with m.solid('stone'): m.floor(Polygon(fs+[(93.9,30.6),(85.5,30.45),(79.,29.9),(75.,29.4)]),YP+.0,BEI,grid=4.)
    lowwall(m,[(76.2,29.2),(79.6,30.0),(85.6,30.45),(92.,30.45),(96.4,31.6),(102.3,30.6),(108.3,29.0),(114.3,26.7),(120.2,23.5),(125.4,19.9),(130.9,16.3)],YP,.62,t=.75,down=.5,mat='concrete_smooth~B9B6AE',ch=.05)
    q=[(76.4,29.6),(79.6,30.3),(85.6,30.75),(92.,30.75),(96.4,31.9),(102.4,30.9),(108.4,29.3),(114.5,27.0),(120.4,23.8),(125.6,20.2),(131.1,16.6)]; frail(m,q,YP+.5,'glass',.95)
    chain(m,LPW,YL,YP-.02,'concrete_board~A9A59C'); [m.box(-.22,.22,YL,YP-.5,-.22,.22,'concrete_smooth~B4B0A7') for _ in ()]
    # rock-like mass between the flights, bridge side wall, walkway slot, light well
    mass=PG('dark_m'); m.extrude(mass.buffer(-.1),-15.5,-12.3,'w:cliff_conglomerate~5C5852',grid=1.2,solid=False); 
    wall_shops(g); slot=close_(PG('walkway','st_walk').union(Polygon([(-69.4,7.7),(-66.8,7.7),(-66.8,16.5),(-71.3,16.5),(-71.3,7.7)])),.3); A['slot']=slot
    with m.solid('stone'):
        for q,c in runs(slot,lambda o,j:~shapely.contains_xy(A['GW'].buffer(.1),o[:,0],o[:,1])): relief.strip(m,resamp(q,2.4,c),YG,YP-.05,W,normal=-1)
        for n in('wall_w','wall_se'): P=PG(n).buffer(-.02); m.extrude(P,YL,1.02,CC,grid=2.8,top=COP)
        for q,c in runs(PG('well_floor').buffer(.05),lambda o,j:shapely.contains_xy(PG('gal_well').buffer(.4),o[:,0],o[:,1])): relief.strip(m,resamp(q,2.),YL,YG-.42,CC,normal=-1)
        gwe=PG('gal_well'); wf_=PG('well_floor'); gwe=close_(gwe.union(wf_.buffer(1.).difference(wf_.buffer(-.10)).intersection(gwe.buffer(.9)).difference(PG('wall_w','wall_se'))),.05); gwe=max(polys(gwe),key=lambda q:q.area)          # the drawn floor ends in teeth up to .3 m short of the well; it runs to the railing, which stands on the edge
        m.floor(gwe,YG,FLW,grid=3.); m.floor(gwe,YG-.42,CEM,down=True)
    edge(m,gwe,YG,inside(wf_.buffer(-.12)))          # front of the gallery slab over the light well
    arc_=[(-103.95,3.95),(-101.85,1.45),(-99.0,-1.5),(-96.15,-4.25),(-93.08,-6.47),(-90.1,-8.4),(-87.0,-9.9),(-84.75,-10.95)]; lowwall(m,smooth_path(arc_,1.2),YP,1.05,t=.36,down=.95,mat='plaster~D9CDB8'); frail(m,[(-85.1,-10.45),(-85.4,-8.9),(-86.2,-7.1),(-86.15,-5.7)],YP,'glass')          # curved parapet of the light well and its glass end, aerial photo 2022
    # plain walls of the gallery and court level between the shops
    bw(m,(-38.6,-9.2),(-37.1,-11.6),YG,-.85,W); bw(m,(-37.1,-11.6),(-36.3,-13.6),YG,-.85,W); bw(m,(-36.3,-13.6),(-35.5,-13.8),YG,-.85,W); bw(m,(92.2,3.5),(94.9,6.4),YG,-.85,W); bw(m,(94.9,6.4),(98.3,10.6),YG,-.85,W)
    chain(m,[(-44.2,-3.0),(-44.2,-3.9),(-37.2,-11.3),(-35.6,-11.3)],YC,YG-.42,W); bw(m,(-16.4,-11.3),(16.95*math.sin(-2.14),16.95*math.cos(-2.14)),YC,YG-.42,W); bw(m,(-44.2,15.3),(-44.2,14.0),YC,YG-.42,W); bw(m,(-41.9,14.9),(-37.9,15.45),YC,YG-.42,W) if 0 else bw(m,(-44.2,15.35),(-38.2,15.5),YC,YG-.42,W)
    chain(m,[(24.2,-12.2),(24.2,-10.35),(34.2,-10.3),(34.2,-11.4)],YC,YG-.42,W); chain(m,[(45.2,-10.1),(50.9,-9.3),(51.1,-7.1)],YC,YG-.42,W) if 0 else bw(m,(45.2,-10.1),(51.1,-9.3),YC,YG-.42,W); bw(m,(8.9,-10.9),(10.6,-12.3),YC,YG-.42,W)
    for p,n,x in(((-38.6,-9.2),'poster_marea',1.4),((-44.2,-3.9),'poster_niebla',2.6),((-44.2,-3.9),'poster_combi',5.0),((-44.2,-3.9),'poster_cuy',7.4)):
        a,b,y=((-38.6,-9.2),(-37.1,-11.6),YG) if p[0]>-40 else ((-44.2,-3.9),(-37.2,-11.3),YC)
        with m.face(a,b): art(m,n,x,y+1.55,.06,w=1.15,em=True,box_=.05,frame=DKM)
    with m.face((45.2,-10.1),(51.1,-9.3)): [art(m,n,1.4+2.*k,YC+1.55,.06,w=1.15,em=True,box_=.05,frame=DKM) for k,n in enumerate(('poster_gato','poster_medianoche'))]
    # lower yard with the cinema: walls all round, white V-shaped wall above
    with m.solid('stone'):
        sty=PG('st_yard').buffer(.35); op=lambda o,j:~((o[:,1]<-11.4)|((o[:,1]<-9.5)&(o[:,0]>51.3)&(o[:,0]<67.8))|shapely.contains_xy(sty,o[:,0],o[:,1]))
        for q,c in runs(A['LP'],op): relief.strip(m,resamp(q,2.),YL,YC-.36,W,normal=-1)
    bw(m,(51.1,-7.2),(51.1,-11.5),YC-.4,YG-.42,W) if 0 else None
    with m.solid('stone'): relief.strip(m,[(51.1,-11.5),(51.1,-7.2)],YL,YG-.42,W,toward=(60,-9)); relief.strip(m,[(68.,-11.5),(68.,-7.7)],YL,YG-.42,W,toward=(60,-9)); m.extrude(PG('wall_v').buffer(-.02),YC-.02,YC+1.0,'plaster#F3F1EB',top=COP,grid=2.)
    with m.solid('stone'):
        for q,c in runs(PG('void_w'),lambda o,j:np.ones(len(o),bool)): relief.strip(m,resamp(q,2.,c),YL,YC-.3,W,normal=-1)
        m.floor(PG('void_w'),YL,'w:floor_concrete_polished')
    lf=leaf('puerta_metal_bajada',1.0,2.1,'metal_paint#5E7466',style='flush',handle='steel'); 
    # under the bridge, beside the escalators and the painted stair
    chain(m,[(79.95,19.75),(79.3,20.2),(79.3,22.8),(76.1,22.8),(76.1,24.8),(72.6,25.2)],YC,YG-.42,W); bw(m,(92.2,8.1),(92.05,9.5),YC,YG-.42,W); chain(m,[(68.,-7.75),(67.,-6.25),(66.1,-2.8)],YC-.38,YG-.42,W); chain(m,[(-47.3,22.0),(-44.15,21.5),(-41.9,19.45),(-37.6,19.4)],YC-1.2,YG-.4,W)
# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def hstair(m,a0,a1,r0,r1,yt,yb,n,mat):
    pstair(m,[(r1*math.sin(a),r1*math.cos(a)) for a in np.linspace(a1,a0,n+1)] if a0>a1 else [(r0*math.sin(a),r0*math.cos(a)) for a in np.linspace(a1,a0,n+1)],[(r0*math.sin(a),r0*math.cos(a)) for a in np.linspace(a1,a0,n+1)] if a0>a1 else [(r1*math.sin(a),r1*math.cos(a)) for a in np.linspace(a1,a0,n+1)],yb,yt,n,mat,nose=None)
def lattice(m,R,a0,a1,lo):
    """branch screen of the round building.  Eight panels traced from the photographs of Dec 2018 (lattice_ribs.json, a0-a2 left of the shop window, b0-b4 right of it) stand where they were seen; the panels nobody photographed repeat b1-b4.  Leaves the shop window free"""
    M=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'lattice_ribs.json'))); f=lambda r:(lambda u,v:np.column_stack([r*np.sin(np.asarray(u)/R),np.asarray(v,float),r*np.cos(np.asarray(u)/R)]))
    P=[(-1.8626,'a0'),(-1.7896,'a1'),(-1.7137,'a2'),(-.8946,'b0'),(-.8492,'b1'),(-.7734,'b2'),(-.6942,'b3'),(-.6119,'b4')]; c=0
    for a in np.arange(-1.300,-.93,.0751): P.append((float(a),'b%d'%(1+c%4))); c+=1
    for a in(-1.375,-1.450,-1.525): P.append((a,'b%d'%(1+c%4))); c+=1
    a=-.5304
    while a<a1: k='b%d'%(1+c%4); c+=1; P.append((a,k)); a+=M[k]['w']/R
    a=-1.8626
    while a>a0: k='b%d'%(1+c%4); c+=1; a-=M[k]['w']/R; P.append((a,k))
    U=np.linspace(a0*R,a1*R,240); T=np.minimum(trim(U/R),0.)-.02; face=Polygon([(U[0],lo),(U[-1],lo)]+[(u,max(lo+.02,float(t))) for u,t in zip(U[::-1],T[::-1])]).buffer(0).difference(sbox(-1.640*R,lo-1,-.8946*R,-1.60)); G=[]
    for a,k in P:
        u=a*R; w=M[k]['w']; g=[LineString([(u+q[i],q[i+1]) for i in range(0,len(q)-1,2)]).buffer(q[-1]/2,quad_segs=1,cap_style=2,join_style=2) for q in M[k]['s']]; g+=[sbox(u+.006,lo,u+.042,.0),sbox(u+w-.036,lo,u+w,.0),sbox(u+.006,lo,u+w,lo+.045)]; G.append(unary_union(g).intersection(sbox(u+.006,lo,u+w,.1)))
    top=LineString([(u,t-.03) for u,t in zip(U,T) if t>lo+.1]).buffer(.03,cap_style=2); P_=unary_union(G+[top,sbox(-1.640*R,-1.62,-.8946*R,-1.565)]).intersection(face).buffer(0).simplify(.004); P_=unary_union([g for g in polys(P_) if g.area>.01]); cr='plaster~EFEAE0'
    with m.nosolid():
        i0=len(m.parts); PF=unary_union([g for g in polys(P_.simplify(.05)) if g.area>.06])
        with m.lod(L0): m.mapped(P_,f(R),cr,(1.2,2.))
        with m.lod(L1|L2): m.mapped(PF,f(R),cr,(1.2,2.))
        for g in m.parts[i0:]:
            if (g['n'][:,0]*g['p'][:,0]+g['n'][:,2]*g['p'][:,2]).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        with m.lod(L0):                                                        # thickness of the sheets
            for g in polys(P_):
                for r in [g.exterior]+list(g.interiors): q=np.asarray(r.simplify(.03).coords); m.loft(np.stack([f(R)(q[:,0],q[:,1]),f(R-.05)(q[:,0],q[:,1])]),'plaster~D8D2C6',flat=True)
        # shop window: two plain light panels, two glazed openings, dark post at the right end, light beam above (positions from the same photographs)
        def pane(a,b,y0,y1,r,mat):
            q=np.linspace(a,b,max(2,int((b-a)*R/.7)+1))
            for p,o in zip(q[:-1],q[1:]): m.quad((r*math.sin(p),y0,r*math.cos(p)),(r*math.sin(o),y0,r*math.cos(o)),(r*math.sin(o),y1,r*math.cos(o)),(r*math.sin(p),y1,r*math.cos(p)),mat)
        pane(-1.627,-1.4614,lo-.03,-1.74,R+.02,'plaster~EADFC8'); pane(-1.370,-.9995,lo-.03,-1.74,R+.02,'plaster~EADFC8'); pane(-1.640,-.8720,-1.74,-1.60,R+.04,'plaster~E4DCCB')
        for a,b in((-1.4614,-1.370),(-.9995,-.912)): pane(a,b,lo-.03,-1.74,R-.10,'glass_win'); [m.cyl((R-.03)*math.sin(q),(R-.03)*math.cos(q),.035,lo,-1.74,'metal_paint~2C3033',n=6,solid=False) for q in(a+.002,b-.002)]
        pane(-.912,-.8946,lo-.03,-1.60,R+.03,'metal_paint~2C3033'); pane(-1.640,-1.627,lo-.03,-1.74,R,'metal_paint~8E8F90'); pane(-1.640,-.8946,lo-.10,lo-.02,R+.05,'metal_paint~2C3033')
def timberfront(m,a,b,y0,top,step=1.55,timber=0.,fr='wood_brown~6E4630',slat='wood_brown~84482E'):
    """front of the arched pavilions (photos 2014, 2015, 2017): glazing in brown timber frames right up to the curved roof, the share `timber` of the length closed with red-brown boards"""
    L=math.dist(a,b); n=max(1,round(L/step)); d=(np.array(b)-a)/L; ty=lambda u:float(np.ravel(top(np.array([a[0]+d[0]*u]),np.array([a[1]+d[1]*u])))[0])
    with m.face(a,b): v=[(0,y0,0),(L,y0,0),(L,y0+2.6,0),(0,y0+2.6,0)]; m.wtri(v,[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'glass')
    with m.face(a,b),m.nosolid():
        for k in range(n):
            u0,u1=L*k/n,L*(k+1)/n; t0,t1=ty(u0),ty(u1); wood=(k+.5)/n<timber
            m.quad((u0,y0,.05),(u1,y0,.05),(u1,t1,.05),(u0,t0,.05),slat if wood else 'glass_win')
            if wood:
                with m.lod(L0): [m.box(u-.012,u+.012,y0,min(ty(u-.02),ty(u+.02)),.05,.062,'wood_brown~4A2C1E',skip='yY') for u in np.arange(u0+.2,u1,.2)]
            else:
                with m.lod(L0|L1): ym=y0+(min(t0,t1)-y0)*.62; m.box(u0,u1,ym-.03,ym+.03,.03,.11,fr,skip='xX')
            m.box(u0-.05,u0+.05,y0,min(ty(max(0,u0-.05)),ty(u0+.05)),.03,.14,fr,skip='yY')
        m.box(L-.05,L+.05,y0,ty(L),.03,.14,fr,skip='yY'); m.box(0,L,y0-.08,y0+.08,.03,.16,fr)
        for k in range(n): u0,u1=L*k/n,L*(k+1)/n; m.quad((u0,ty(u0)-.12,.13),(u1,ty(u1)-.12,.13),(u1,ty(u1)+.02,.13),(u0,ty(u0)+.02,.13),fr)
def drum(g,A,rs):
    m,B=g.m,g.B; W='plaster~E9E2D2'; TER=A['TER']; R=5.93
    with m.solid('stone'): m.floor(TER.difference(Point(0,0).buffer(R-.1,quad_segs=20)),YP,BEI,grid=3.,uvrot=.785); m.floor(A['BW'],YP-.12,'w:soil',grid=2.); m.floor(A['BE'],YP-.12,'w:soil',grid=2.)
    with m.nosolid(): m.extrude(A['PAS'].intersection(LineString([(0,0),(-21.8,-20.6)]).buffer(.36)),YP-.615,YP-.01,'plaster#EDEAE2',top='concrete_smooth')          # the ceiling reaches .3 m past the parapet: closed on top
    with m.nosolid(): m.floor(A['PAS'],YP-.62,'plaster#EDEAE2',down=True,grid=4.); [m.floor((x-.5,-12.9,x+.5,-12.75),YP-.625,'em_soft',down=True) for x in(-8,-4,0,4,8)]
    # collision only: closed corners and hairline cracks where one could have stepped through the floor (walker.py)
    for x0,z0,x1,z1,y in((5.,-13.6,12.,-7.4,lambda x,z:YC-.06),(76.,20.,81.5,24.2,lambda x,z:YC-.06),(83.,12.,87.,15.2,lambda x,z:YC-.06),(-19.,-9.,-13.,-2.5,lambda x,z:YC-.06),(-69.,21.6,-62.2,22.3,lambda x,z:YG-.06),(111.6,-47.,116.,-43.2,lambda x,z:-3.8+.125*(x-112)+.07*(z+47))): m.wtri([(x,y(x,z),z) for x,z in((x0,z0),(x0,z1),(x1,z1),(x1,z0))],[(0,1,2),(0,2,3)],'stone')
    m.wtri([(8.7,YC-.1,-11.05),(9.75,YC-.1,-9.6),(9.75,YC+3.8,-9.6),(8.7,YC+3.8,-11.05)],[(0,1,2),(0,2,3)],'stone')    # closes the slit between the drum wall and the corner of the lower hall
    # overflow pool
    with m.solid('stone'): m.extrude(Point(0,0).buffer(R,quad_segs=20).difference(Point(0,0).buffer(R-.42,quad_segs=20)),YP-.05,YP+.42,'granite_dark',grid=1.6,bevel=.02)
    m.floor(Point(0,0).buffer(R-.4,quad_segs=20),YP+.30,'granite_dark~565A5E',grid=2.,solid=False); m.floor(Point(0,0).buffer(R-.415,quad_segs=20),YP+.34,'water_thin',grid=2.,solid=False)          # dark stone just under a skin of water (photos 2017, aerial 2022); m.wbox(-3.9,3.9,YP-.1,YP+.34,-3.9,3.9,'water')
    for r,n,h in((0,1,3.0),(2.0,6,2.2),(4.3,8,1.5)):
        for k in range(n): a=2*PI*k/n+.2; x,z=r*math.sin(a),r*math.cos(a); m.cyl(x,z,.06,YP+.30,YP+.44,'steel',n=8,solid=False); B.fx.append(dict(type='fountain_jet',pos=[round(x,2),YP+.44,round(z,2)],height=h,radius=.10))
    V,I=tess(Point(0,0).buffer(6.0,quad_segs=10),3.); m.wtri(np.column_stack([V[:,0],np.full(len(V),YP+.08),V[:,1]]),I[:,[0,2,1]],'stone')      # whoever climbs in stands on the basin
    # wall of the drum: lower part hidden behind the shops, ledge with turf, band with the shop names, thin projecting slab
    ang=lambda o:np.abs(np.arctan2(o[:,0],o[:,1])); keep=lambda o,j:(o[:,1]>-10.2)&(np.hypot(o[:,0],o[:,1])>13.); keep2=lambda o,j:keep(o,j)&(ang(o)<1.300); WB='plaster~CDC5B6'
    with m.solid('stone'):
        for q,c in runs(A['DRUM'],keep): relief.strip(m,resamp(q,1.6,c),YC,-4.35,W,normal=1)
        for q,c in runs(A['DRUM'],keep2): q=resamp(q,2.2,c); relief.strip(m,q,-4.35,-2.1,WB,normal=1); relief.strip(m,q,-2.1,YP-.02,WB,normal=1)
        for sg,foot in((-1,2.345),(1,2.418)):                                  # outer side of the two stairs: its upper edge goes down with the flights
            t=np.unique(np.concatenate([np.linspace(1.295,foot,22),[q[0] for q in (TW if sg<0 else TE)]])); a=sg*t; y=trim(a); pt=lambda r,k,yy:(r*math.sin(a[k]),yy,r*math.cos(a[k]))
            for k in range(len(a)-1):
                o=lambda P,n:P if sg*n>0 else [P[1],P[0],P[3],P[2]]; lo=-4.35
                m.quad(*o([pt(14.02,k,lo),pt(14.02,k+1,lo),pt(14.02,k+1,y[k+1]),pt(14.02,k,y[k])],1),WB if sg<0 else W); m.quad(*o([pt(RO,k,YG-.05),pt(RO,k+1,YG-.05),pt(RO,k+1,max(YG,y[k+1])),pt(RO,k,max(YG,y[k]))],-1),W)
                m.quad(*o([pt(14.10,k,y[k]),pt(14.10,k+1,y[k+1]),pt(RO-.02,k+1,y[k+1]),pt(RO-.02,k,y[k])],1),'plaster#F4F2EC'); m.quad(*o([pt(14.10,k,y[k]-.12),pt(14.10,k+1,y[k+1]-.12),pt(14.10,k+1,y[k+1]),pt(14.10,k,y[k])],1),'metal_paint~3A3632')
            k=len(a)-1; m.quad(*o([pt(14.02,k,-4.35),pt(RO,k,-4.35),pt(RO,k,y[k]),pt(14.02,k,y[k])],1),W)
        m.floor(PG('turf'),-4.35,TRF,grid=2.)
    RIM=[(-2.21,17.22),(-1.91,16.6),(-1.79,16.51),(-1.69,16.38),(-1.57,16.25),(-1.43,16.25),(-1.3,16.37),(-1.2,16.47),(-1.1,16.43),(-.93,16.19),(-.79,16.29),(-.66,16.61),(-.57,16.65),(-.53,16.01),(-.35,14.91)]; rim=[(r*math.sin(a),r*math.cos(a)) for a,r in RIM]
    with m.solid('stone'): m.extrude(PG('cornice'),-5.04,-4.90,'plaster#F6F4EF',grid=2.4,bot=CEM); chain(m,rim,-4.92,-4.40,'plaster~D6D1C7')
    with m.nosolid(): m.sweep([(-.16,-4.50),(.05,-4.50),(.05,-4.27),(-.16,-4.27),(-.16,-4.50)],rim,'plaster#F6F4EF')
    for n,a in(('m_orilla',-1.93),('m_tablista',-1.51),('m_barrilete',-1.13),('m_flor',-.76)):
        r=float(np.interp(a,*zip(*RIM))); c=np.array([r*math.sin(a),r*math.cos(a)]); d=np.array([math.cos(a),-math.sin(a)])
        with m.face(tuple(c-d*.95),tuple(c+d*.95),0.): m.box(-.02,1.92,-4.885,-4.455,.02,.10,'plastic_black'); art(m,n,.95,-4.67,.105,h=.36,em=True)
    for a,r in((-2.12,17.0),(-1.69,16.42),(-1.33,16.42),(-.92,16.25),(-.62,16.62)):
        with m.at(r*math.sin(a),-5.72,r*math.cos(a),yaw=a),m.nosolid(): m.box(-.06,.06,-.15,.15,-.05,.10,'plastic_black',bevel=.01); m.floor((-.04,-.02,.04,.08),-.152,'em_soft',down=True)
    m.sweep([(-.19,-.06),(.09,-.06),(.09,.02),(-.19,.02),(-.19,-.06)],arc(14.02,-1.300,1.300,40),'plaster#F4F2EC',solid=False)
    lattice(m,14.24,-2.300,.281,-4.05)
    frail(m,arc(13.98,-1.283,1.283,34),YP,'black',1.05)
    for sg,foot in((-1,2.335),(1,2.405)):
        with m.at(13.95*math.sin(sg*1.307),0,13.95*math.cos(sg*1.307),yaw=sg*1.307),m.solid('stone'): m.box(-.235,.235,YP-.02,YP+1.0,-.17,.17,'plaster#F4F2EC',bevel=.01)
        t=np.unique(np.concatenate([np.linspace(1.33,foot,9),[q[0] for q in (TW if sg<0 else TE)][1:-1]])); frail(m,[(13.88*math.sin(sg*v),float(trim(sg*v)),13.88*math.cos(sg*v)) for v in t],0,'black',1.0)
    # rails that close the ends of the stair wells and of the planting beds (the beds and the line at the north ends are on the aerial photo; the short closing pieces follow from the wells being open)
    pr=lambda r,a:(r*math.sin(a),r*math.cos(a)); frail(m,[(-10.62,-10.72),pr(13.66,AW[1]-.012),pr(9.5,AW[1]-.012)],YP,'green'); frail(m,[(9.32,-10.9),pr(13.66,AE[1]+.012),pr(9.5,AE[1]+.012)],YP,'green'); frail(m,[RL(29)[0],pr(RI+.1,AW[0]+.012)],YP,'green'); frail(m,[RL(30)[-1],pr(RI+.1,AE[0]-.012)],YP,'green')
    # inner walls of the passage and of the two stair slots
    with m.solid('stone'):
        relief.strip(m,arc(RI-.05,AW[1],AE[1]-2*PI,20),YG,YP-.62,W,toward=(0,-40))
        for a,b in(AW,AE): relief.strip(m,arc(RI,a,b,14),YG,YP-.12,W,normal=1 if a<0 else -1)
    for F in(FW,FE):
        y=YP; N_=nosing(F)
        for k,(a,b,n) in enumerate(F):
            hstair(m,a,b,RI,RO,y,y-n*RISE,n,'planks~5A5D61'); y-=n*RISE
            if k<2:
                with m.solid('stone'): m.floor(sector(RI,RO,b,F[k+1][0],10),y,'planks~5A5D61',grid=2.)
        for rr in(RI+.10,): frail(m,[(rr*math.sin(a+(b-a)*t),ya+(yb-ya)*t+(.17 if ya!=yb and t<1 else 0),rr*math.cos(a+(b-a)*t)) for (a,ya),(b,yb) in zip(N_[:-1],N_[1:]) for t in(0,.5)]+[(rr*math.sin(N_[-1][0]),YG,rr*math.cos(N_[-1][0]))],0,'black',.95)
    with m.nosolid(): 
        q=[(-12.21,-13.08),(-10.6,-10.75)]; m.quad((q[1][0],YG,q[1][1]),(q[0][0],YG,q[0][1]),(q[0][0],YP-.1,q[0][1]),(q[1][0],YP-.1,q[1][1]),'glass')
    # pergolas, posts, benches round the pool
    for o in PLAN['objects']:
        r=math.hypot(o['x'],o['z'])
        if o['kind']=='pergola' and r<13: pergola(m,o['x'],o['z'],YP,o['yaw'])
        if o['kind']=='post' and r<13: ppost(m,o['x'],o['z'],YP,o['yaw'])
        if o['kind']=='pergola' and r>=13: pergola(m,o['x'],o['z'],YP,o['yaw'])                 # the eleven shades along the rim of the esplanade
        if o['kind']=='post' and r>=13: ppost(m,o['x'],o['z'],YP,o['yaw'])
        if o['kind']=='bench' and r<9: bench(m,o['x'],o['z'],YP,o['yaw'])
    for p in PLAN['plants']:
        q=np.array(p['poly'][0][0] if not np.isscalar(p['poly'][0][0][0]) else p['poly'][0]); c=q.reshape(-1,2).mean(0) if q.dtype!=object else np.zeros(2)
        if 'stair' in p['note'] and math.hypot(*c)<14: B.plant('shrub_b' if rs.rand()<.4 else 'shrub_a',c[0],c[1],YP-.12,scale=rs.uniform(.5,.75),variant=int(rs.randint(2)))
        if 'clipped' in p['note'] and c[1]>-11.4: B.plant('shrub_a',c[0],c[1],YP,scale=.7,variant=0)
    for k in range(5): a=-1.18-.27*k; g.lt(14.2*math.sin(a),-5.6,14.2*math.cos(a),1,when='off') if 0 else None
    for a in(.4,2.0,3.6,5.2): g.lt(9.*math.sin(a),YP+3.4,9.*math.cos(a),1500,(1,.86,.66),10,'night')
# ---------------------------------------------------------------------------------------------------------------------------------------------------------
PAINT=('E4572E','F2B632','2A9D8F','3B6FB6','F28AA5','F4EFE2','6C4AB6')
def sflight(m,*a,**k):
    """flight with a floor to walk on (Mesh.stairs only writes the walk ramp inside solid())"""
    with m.solid('stone'): yard.flight(m,*a,**k)
def stairs(g,A,f):
    m,B=g.m,g.B; W='plaster~DDD8CC'; DK='planks~5A5D61'; bl=dict(h=.95,every=1.5,rails=(.15,.32,.49,.66,.83),mat=BAR,top=.024,rail=.009); fl=sflight
    # wide stair of the west court: two flights with a landing
    fl(m,(-28.45,17.36),(-32.4,17.36),3.75,YC,(YC+YG)/2,DK,12,rail=bl,side=W); 
    ya=(YC+YG)/2; pstair(m,[(-34.25,15.48),(-37.33,15.48)],[(-34.35,17.25),(-37.45,17.25)],ya,YG,12,DK,nose=None); pstair(m,[(-34.35,17.25),(-37.45,17.25)],[(-34.55,19.1),(-38.25,19.1)],ya,YG,12,DK,nose=None)          # curved head, aerial photo 2022

    with m.solid('stone'): m.extrude([(-32.35,15.48),(-32.35,19.23),(-34.56,19.23),(-34.35,17.25),(-34.25,15.48)],YC,ya,W,top=DK,grid=3.); m.extrude([(-38.4,15.45),(-37.33,15.45),(-37.45,17.25),(-38.25,19.25),(-38.4,19.25)],YG-.42,YG,W,top=FLW); m.floor(LineString(RL(27)).buffer(.17,cap_style=2),YG+.004,'plaster#F3F1EB',solid=False); m.extrude([(-40.45,15.25),(-38.25,15.25),(-38.25,19.25),(-40.45,19.45)],YG-.42,YG-.004,W,top=FLW,grid=3.)
    railing(m,[(-37.35,YG,15.55),(-34.28,ya+.16,15.55),(-32.35,ya,15.55)],**bl); frail(m,[RL(21)[0],(-37.86,15.42)],YC,'glass'); frail(m,[RL(21)[-1],(-33.1,15.42)],YC,'glass')
    for a,b,y0,y1 in((-28.45,-32.4,YC+.16,(YC+YG)/2),(-34.35,-37.45,(YC+YG)/2+.16,YG)): railing(m,[(a,y0,17.36),(b,y1,17.36)],**bl)
    lowwall(m,[(-41.9,YG,19.55),(-38.2,YG,19.42),(-34.5,(YC+YG)/2,19.42),(-32.4,(YC+YG)/2,19.42),(-28.4,YC,19.42)],0,1.05,t=.24,down=1.2,mat='plaster#F3F1EB'); lowwall(m,RL(17),YG,1.05,t=.25,down=.5,mat='plaster#F3F1EB'); lowwall(m,RL(28)+[(-24.4,31.)][:0],YC,.7,t=.4,down=1.,mat='w:stone_clad_grey',cop='w:stone_clad_grey')
    lowwall(m,[(-30.2,19.3),(-30.3,20.4),(-30.35,23.2),(-24.6,24.6)],YC,.95,t=.2,down=.9)
    fl(m,(-37.45,13.12),(-32.75,13.25),1.85,YL,YC,'concrete_floor',20,rail=bl)                             # down to the lower corridor (closed door)
    fl(m,(28.72,-6.85),(28.98,-9.62),8.5,-5.4,YG,DK,9,side=W)
    for (xa,za),(xb,zb) in(((26.45,-6.8),(26.75,-9.8)),((28.55,-6.6),(28.9,-9.65)),((30.68,-6.3),(30.95,-9.4))): 
        for o in(-.09,.09): railing(m,[(xa+o,-5.2,za),(xb+o,YG,zb)],h=.95,every=1.45,rails=(.55,),mat='steel',top=.03)
    P=PG('platform')
    with m.solid('stone'): m.extrude(P,YC-.02,-5.4,W,top=DK,grid=2.)
    frail(m,[(24.52,-5.2,-6.75),(24.73,YG,-9.75)],0,'black',.95); frail(m,[(32.95,-5.2,-6.75),(33.2,YG,-9.6)],0,'black',.95)
    lowwall(m,RL(40),-5.4,1.0,t=.16,down=.35,mat='metal_paint~34383C',cop='metal_paint~34383C')
    m.extrude(PG('ring'),-5.02,-4.86,'plaster#F6F4EE',bot='plaster#F6F4EE',solid=False,grid=2.4); [m.cyl(28.45+8.25*math.sin(a),-7.05+8.25*math.cos(a),.055,YC,-5.0,'metal_paint#white',n=10) for a in(-1.45,-.75,0,.75,1.45)]; [m.cyl(28.45+5.35*math.sin(a),-7.05+5.35*math.cos(a),.045,YC,-5.0,'metal_paint#white',n=8) for a in(-1.1,-.35,.35,1.1)]
    fl(m,(54.55,-2.4),(55.65,2.95),3.85,YL,YC,DK,20,rail=bl,side=W); railing(m,[(54.55,YL+.18,-2.4),(55.65,YC,2.95)],**bl)
    # painted stair with an own pattern of kites
    fl(m,(73.95,14.75),(74.2,24.45),3.55,YC,YG,'concrete_floor',26,side=W,rail=dict(h=.95,every=1.8,rails=(.5,),mat='metal_paint~3A3E42',top=.03)); n=26; d=np.array([.25,9.7]); u=np.array([9.7,-.25])/9.703; rs=np.random.RandomState(12); h=3.9/n
    tone=lambda s,t:PAINT[int(abs(math.floor(s*1.1+.55*math.floor(t/4.3)*2+((t%4.3)/4.3 if int(math.floor(s*1.1))%2 else 1-(t%4.3)/4.3)*1.9)*3+math.floor(t/6.1)))%7]
    with m.nosolid(),m.lod(L0|L1):
        for k in range(n):
            for j in range(6):
                a,b=-1.72+3.44*j/6,-1.72+3.44*(j+1)/6; c0=np.array([73.95,14.75])+d*k/n; c1=np.array([73.95,14.75])+d*(k+1)/n; y=YC+h*(k+1); col='wood_paint~'+tone((a+b)/2+1.8,k*.62); e=np.array([d[0],d[1]])/9.703*.004
                p,q,r,s=c0-u*b-e,c0-u*a-e,c1-u*a-e,c1-u*b-e; m.quad((p[0],y-h+.002,p[1]),(q[0],y-h+.002,q[1]),(q[0],y,q[1]),(p[0],y,p[1]),col); 
                if (m.parts[-1]['n'][0]@m.M[:3,:3])[2]>0: m.parts[-1]['n']*=-1; m.parts[-1]['i']=m.parts[-1]['i'][:,[0,2,1]]
                m.quad((p[0],y+.004,p[1]),(q[0],y+.004,q[1]),(r[0],y+.004,r[1]),(s[0],y+.004,s[1]),col); upright(m)
    with m.lod(L2),m.nosolid(): m.quad((72.25,YC+.1,14.7),(75.7,YC+.1,14.7),(75.9,YG+.05,24.4),(72.45,YG+.05,24.4),'wood_paint~5FA8A0'); upright(m)
    # stairs beside the walkway, south stair, stairs of the lower promenade
    yb=YG+12*(YP-YG)/23; fl(m,(-68.02,16.25),(-68.02,12.45),1.95,YG,yb,DK,12,rail=bl); fl(m,(-68.02,11.45),(-68.02,7.72),1.95,yb,YP,DK,11,rail=bl)
    with m.solid('stone'): m.box(-69.0,-67.04,yb-.3,yb,11.45,12.45,W,top=DK); m.floor(sbox(-69.0,7.35,-67.04,7.74),YP-.004,BEI)
    lowwall(m,[(-66.78,7.55),(-66.78,12.9),(-67.08,14.2),(-67.05,16.46)],YP,.75,t=.36,down=.95,mat='plaster#B4B4B0',cop='plaster#A6A6A3')
    for a,b in((-66.72,7.75),(-66.72,13.35)):
        with m.at(a,0,b): m.box(-.30,.30,-.6,1.02,-.28,.28,'plaster#ABABA8',skip='y',bevel=.02); m.box(-.34,.34,1.02,1.10,-.32,.32,'plaster#9C9C9A',bevel=.015)
    fl(m,(-70.1,8.75),(-70.1,11.75),1.75,YG-1.65,YG,DK,10,side=W)
    with m.solid('stone'): m.box(-71.05,-69.15,YG-1.95,YG-1.65,7.75,8.75,W,top=DK); m.floor(sbox(-71.3,11.75,-69.05,14.9),YG-.004,FLW)
    for q in([(-71.05,11.9),(-71.05,7.75)],[(-71.05,7.75),(-69.12,7.75)],[(-69.12,7.75),(-69.12,11.9)]): bw(m,*q,YG-1.7,YP-.1,W)
    with m.at(-70.1,YG-1.65,7.77): m.panel((-.5,0,.5,2.1),'metal_paint#5E7466',.02)
    frail(m,[(a+.12,b) for a,b in RL(9)[:-2]]+[(-70.95,8.6)],YP,'black',1.05); frail(m,[(-70.9,7.72),(-69.12,7.68)],YP,'glass')
    fl(m,(97.15,11.85),(102.9,18.7),2.9,YG,YP,DK,24,rail=dict(h=.95,every=1.9,rails=(.5,),mat='steel',top=.026)); railing(m,[(97.15,YG+.16,11.85),(102.9,YP,18.7)],h=.95,every=1.9,rails=(.5,),mat='steel',top=.026)
    P=PG('st_south')
    with m.solid('stone'):
        for q,c in runs(P.buffer(.02),lambda o,j:(o[:,1]>12.4)|(o[:,0]>99)): relief.strip(m,resamp(q,2.4),YG,YP-.02,W,normal=-1)
    lowwall(m,RL(57),YP,1.05,t=.2,down=.5,mat='metal_paint~9BA0A3'); lowwall(m,RL(58),YP,1.05,t=.25,down=.5)
    ys=[YV]+[YV+(YL-YV)*k/33 for k in(10,19,27,33)]; F=[((83.95,33.75),(86.85,33.6)),((88.35,33.55),(91.2,33.5)),((92.4,33.55),(95.0,33.7)),((97.9,33.4),(99.85,33.4))]; YW='metal_paint~E3B520'
    for k,(a,b) in enumerate(F): 
        d_=np.subtract(b,a)/math.dist(a,b); nn=np.array([-d_[1],d_[0]])*1.55; pstair(m,[tuple(np.array(a)-nn),tuple(np.array(b)-nn)],[tuple(np.array(a)+nn),tuple(np.array(b)+nn)],ys[k],ys[k+1],(10,9,8,6)[k],'concrete_floor~A9A59C',nose=YW)
        frail(m,[(a[0],ys[k]+.18,a[1]),(b[0],ys[k+1],b[1])],0,'black',.95)
    with m.solid('stone'): m.floor(sbox(82.4,31.9,84.0,35.35),YV-.004,'concrete_floor~A9A59C')
    for k,(x0,x1) in enumerate(((86.8,88.4),(91.15,92.45),(94.95,97.95))):
        with m.solid('stone'): m.box(x0,x1,ys[k+1]-.3,ys[k+1],32.0,35.25,'concrete_floor~A9A59C')
    q=[(83.5,YV,35.35),(83.95,YV+.1,35.35),(86.85,ys[1],35.3),(88.35,ys[1],35.3),(91.2,ys[2],35.2),(92.4,ys[2],35.25),(95.,ys[3],35.35),(97.9,ys[3],35.1),(99.4,YL,34.9)]; lowwall(m,q,0,1.0,t=.28,down=3.4,mat='concrete_smooth~BDB9B0')
    lowwall(m,[(98.5,34.0),(100.3,34.75),(103.,34.25),(106.1,33.85),(106.35,34.),(106.75,35.1),(107.7,36.25),(109.25,37.2),(111.4,37.4),(112.65,36.8),(113.55,35.75),(113.8,34.1),(114.1,32.7),(116.3,31.),(119.05,29.7),(120.7,29.62),(122.45,29.85),(127.3,29.35),(128.9,28.)],YL,1.0,t=.28,down=.6)
    # west stairs from the promenade to the gallery
    L_=[(-113.15,27.0),(-117.2,27.9),(-120.9,28.7),(-123.95,30.1)]; R_=[(-113.75,30.55),(-118.0,31.1),(-121.4,31.9),(-124.6,33.1)]; yk=-.53; h_=(yk-YG)/23; y1=YG+12*h_; TW='w:pavers_grey~A8A39A'                               # 12 treads, landing, 11 fan-shaped treads, and 7 along the sea wall that leave the fan at its 4th tread (aerial photo 2022; their heights follow from the count)
    pstair(m,[(-114.07,30.54),(-118.05,31.17)],[(-113.17,26.93),(-116.98,27.76)],YG,y1,12,TW,nose=None); pstair(m,[(-119.40,31.50),(-120.3,31.55),(-121.3,31.27)],[(-117.96,28.06),(-121.69,28.9)],y1,yk,11,TW,nose=None); pstair(m,[(-120.5,31.80),(-122.5,32.45),(-124.61,33.21)],[(-120.5,31.45),(-122.5,31.60),(-123.97,31.25)],y1+4*h_,yk,7,TW,nose=None)
    with m.solid('stone'):
        m.extrude([(-116.98,27.7),(-118.05,31.35),(-119.45,31.6),(-117.96,27.98)],YG-.2,y1,CC if 'CC' in dir() else W,top=TW,grid=3.)
        K=Polygon([(-127.95,30.55),(-127.0,31.7),(-125.9,32.95),(-125.0,33.75),(-124.6,33.25),(-123.95,31.25),(-122.5,31.58),(-121.32,31.24),(-121.66,29.0),(-122.0,29.2),(-124.2,29.6)]).buffer(0); m.extrude(K,yk-.35,yk-.002,'concrete_smooth~BDB9B0',top='pavers~D9C79C',grid=2.5)
    lowwall(m,[(-127.75,30.6),(-126.9,31.65),(-125.85,32.85),(-124.95,33.6)],yk,.5,t=.3,down=2.6,mat='plaster~CDBB98')
    side_wall(m,L_,yk-.02,YG-.3,W,(-118,30)); lowwall(m,[(-113.75,YG+.05,30.72),(-118.05,y1+.05,31.32),(-119.45,y1+.05,31.68),(-120.6,y1+4*h_+.05,31.98),(-124.6,yk+.05,33.32)],0,1.0,t=.28,down=1.6,mat='concrete_smooth~BDB9B0')
    # south-east stair and the corner round it as the aerial photo of 2022 shows them: landing under a planted roof, white strip with ten treads beside the lower promenade, solar canopies
    fl(m,(133.25,20.35),(133.05,17.35),3.3,-2.0,YP,DK,11,side=W); railing(m,[(133.25,-1.8,20.35),(133.05,YP,17.35)],h=.95,every=1.8,rails=(.5,),mat='metal_paint~E3B520',top=.026); lowwall(m,RL(61),YP,.55,t=.28,down=2.6); lowwall(m,RL(62),YP,.55,t=.28,down=2.6)
    with m.solid('stone'): m.floor(A['path'],-2.0,'w:pavers_grey~A8A39A',grid=2.5); m.floor(sbox(131.4,16.9,134.8,17.4),YP-.003,'concrete_floor~B1AEA6')
    CB='plaster~D9D4C8'; bw(m,(134.95,21.2),(131.1,20.85),-2.1,YP+.5,W)
    with m.face((134.95,21.2),(131.1,20.85),-2.0): m.panel((1.35,0,2.35,2.1),'metal_paint#5E7466',.03)              # what lies behind the landing cannot be seen: closed door
    with m.solid('stone'): m.extrude(Polygon(ROOF),YP-.35,YP+.30,'plaster~C9C2B4',top='w:soil',grid=2.2)
    lowwall(m,ROOF+ROOF[:1],YP+.30,.22,t=.22,down=.3,mat=CB,cop=CB)
    for x,z,q in ((127.2,21.6,.5),(128.6,22.6,.7),(130.1,23.4,.6),(131.6,22.7,.6),(133.2,23.2,.7),(130.6,24.6,.5),(132.4,24.5,.55),(134.4,22.4,.5)): B.plant('grass_tuft' if 0 else 'shrub_b',x,z,YP+.28,scale=q*.55)
    YS=YL+10*.165; u=np.array([.682,.731]); n_=np.array([.731,-.682]); c=np.array([124.72,22.0]); pt=lambda a,b:tuple(c+u*a+n_*b)
    with m.solid('stone'): m.extrude(Polygon(A['tower'].exterior).difference(Polygon([pt(-1.9,-1.4),pt(0,-1.4),pt(0,-.1),pt(3.95,-.1),pt(3.95,1.12),pt(-1.9,1.12)])),YL-.3,YS,CB,top='concrete_smooth~E4E1D8',grid=2.4)
    fl(m,pt(0,.52),pt(3.95,.52),1.2,YL,YS,'concrete_floor~B9B5AC',10,rail=dict(h=.95,every=1.3,rails=(.5,),mat='steel',top=.026)); m.floor(Polygon([pt(-1.9,-1.),pt(0,-1.),pt(0,1.12),pt(-1.9,1.12)]),YL-.003,'concrete_floor~B1AEA6')
    for q in(ROOF[1:4],[(132.9,25.45),(130.0,28.35)]): chain(m,q[::-1],YL-.3,YP+.05,'concrete_worn~A39A8A')
    frail(m,[pt(3.95,-.02),pt(8.0,-.02)],YS,'white'); frail(m,[pt(8.2,.1),pt(8.2,1.3),(130.0,28.3)],YS,'white'); frail(m,[(132.95,25.6),(130.15,28.4),(131.2,31.6),(137.9,31.7)],YP-.2,'white')
    for Q,y in(([(128.25,29.05),(130.5,31.5),(129.05,32.96),(126.7,30.2)],YS+2.4),([(130.5,31.8),(137.1,32.15),(137.1,34.1),(130.45,33.7)],YP+2.0)):          # place and size measured; heights estimated from their shadows
        P=Polygon(Q); f0=lambda x,z:float(f(np.array([x]),np.array([z]))[0])
        with m.nosolid(): m.extrude(P,y,y+.05,'glass_dark',bot='metal_paint#white'); [m.tube([(a[0],y-.03,a[1]),(b[0],y-.03,b[1])],.04,'metal_paint#white',n=4) for a,b in zip(Q,Q[1:]+Q[:1])]; [m.cyl(x,z,.05,min(f0(x,z),y-.5)-.2,y,'metal_paint#white',n=8) for x,z in Q]
    # escalators and the moving walkway
    E_=dict(side='metal_paint~3C4043')
    for k,(x,s) in enumerate(((-40.12,'down'),(-38.55,'up'))):
        with g.at(x,YG,13.75,yaw=PI): escalator(g,f'escalera_o{k+1}',YG-YC,s,**E_)
    for k,(x,s) in enumerate(((76.73,'up'),(78.63,'down'))):
        with g.at(x,YG,20.75,yaw=PI): escalator(g,f'escalera_e{k+1}',YG-YC,s,**E_)
    with g.at(68.3,YC,-.35,yaw=math.atan2(-.945,-.33)): escalator(g,'escalera_cine',YC-YL,'up',**E_)
    walkway(g,(-71.15,-4.2),(-73.35,14.5),YP,YG,'cinta')
def escalator(g,name,rise=5.,sgn='down',side='metal_paint#white'):
    """in the current transform: top comb at z=0/y=0, runs down towards +Z at 30 degrees; clear step width 1.0, overall 1.6"""
    m=g.m; run=rise/math.tan(math.radians(30)); n=round(rise/.2); e=run
    with m.nosolid():
        for q in range(n): y=-q*rise/n; h=rise/n; z=q*run/n; m.quad((-.5,y-h,z),(.5,y-h,z),(.5,y,z),(-.5,y,z),'steel_dark'); m.quad((-.5,y-h,z+run/n),(.5,y-h,z+run/n),(.5,y-h,z),(-.5,y-h,z),'metal_plate')
        for z0,z1,y in((-1.7,0.,0),(e,e+1.75,-rise)): m.box(-.5,.5,y-.05,y+.012,z0,z1,'metal_plate',skip='y'); 
        U=[(-1.7,0),(0,0),(e,-rise),(e+1.75,-rise)]
        for s in(-1,1):
            for (za,ya),(zb,yb) in zip(U[:-1],U[1:]):
                a,b=((.5,.8) if s>0 else (-.8,-.5)); q=[(a,ya+.07,za),(a,yb+.07,zb),(b,yb+.07,zb),(b,ya+.07,za)]; m.quad(*q,'steel')
                q=[(s*.5,ya-.25,za),(s*.5,yb-.25,zb),(s*.5,yb+.07,zb),(s*.5,ya+.07,za)]; m.quad(*(q if s<0 else [q[1],q[0],q[3],q[2]]),'steel')
            with m.at(yaw=-PI/2):
                x=-s*.8; P=Polygon([(-1.7,.07),(0,.07),(e,-rise+.07),(e+1.75,-rise+.07),(e+1.75,-rise),(e-1.9,-rise),(0,-1.12),(-1.7,-1.12)]); m.panel(P,side,x,back=s>0)
                gl=Polygon([(-1.45,.07),(0,.07),(e,-rise+.07),(e+1.5,-rise+.07),(e+1.5,-rise+.86),(e+.18,-rise+.88),(.12,.90),(-1.45,.90)])
                with m.lod(MID): m.panel(gl,'glass',-s*.62)
            t=[(-1.42,.12),(-1.62,.5),(-1.42,.88),(-.2,.94),(.12,.90),(e+.1,-rise+.90),(e+.35,-rise+.86),(e+1.5,-rise+.84),(e+1.70,-rise+.48),(e+1.5,-rise+.12)]; m.tube([(s*.62,y,z) for z,y in t],.038,'rubber',n=6)
        m.quad((.8,-1.12,-1.7),(-.8,-1.12,-1.7),(-.8,-1.12,0),(.8,-1.12,0),side); m.quad((.8,-1.12,0),(-.8,-1.12,0),(-.8,-rise,e-1.9),(.8,-rise,e-1.9),side,nv=4)
    m.wtri([(-.5,0,-1.7),(.5,0,-1.7),(.5,0,0),(-.5,0,0),(-.5,-rise,e),(.5,-rise,e),(-.5,-rise,e+1.75),(.5,-rise,e+1.75)],[(0,3,2),(0,2,1),(3,4,5),(3,5,2),(4,6,7),(4,7,5)],'metal')
    for s in(-1,1):
        for w_ in(.55,.8): v=[(s*w_,.0,-1.7),(s*w_,0,0),(s*w_,-rise,e),(s*w_,-rise,e+1.75)]; v=v+[(a,b+.95,c) for a,b,c in v]; I=[t_ for q in range(3) for t_ in((q,q+1,q+5),(q,q+5,q+4))]; m.wtri(v,I+[(a,c,b) for a,b,c in I],'glass')
        m.wtri([(s*.55,.95,-1.7),(s*.8,.95,-1.7),(s*.8,.95,0),(s*.55,.95,0),(s*.8,-rise+.95,e),(s*.55,-rise+.95,e)],[(0,3,2),(0,2,1),(3,5,4),(3,4,2)],'metal'); m.wtri([(s*.8,0,0),(s*.8,-rise,e),(s*.8,-1.12,0),(s*.8,-rise,e-1.9)],[(0,1,3),(0,3,2),(0,3,1),(0,2,3)],'metal')
    m.wtri([(-.8,-1.12,0),(.8,-1.12,0),(.8,-rise,e-1.9),(-.8,-rise,e-1.9)],[(0,1,2),(0,2,3)],'metal')
    p0,p1=m.pt((0,0,-.2))[0],m.pt((0,-rise,e+.2))[0]; q=(p0,p1) if sgn=='down' else (p1,p0); g.B.zones.append(dict(id=name,kind='escalator',a=[round(float(v),2) for v in q[0]],b=[round(float(v),2) for v in q[1]],w=1.0,speed=.5))
# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def roofs(g,A,f):
    m,B=g.m,g.B; FA='metal_paint~34373A'; SOF='w:wood_slats'
    def shellroof(whole,bands,yf,th=.5):
        """arched roof: bands of turf (slightly raised) and mineral stripes, dark fascia, timber soffit"""
        rest=whole.buffer(.01)
        for P,mat,up in bands: P=P.intersection(whole); rest=rest.difference(P.buffer(.005)); h=lambda x,z,up=up:yf(x,z)+up; m.floor(P.buffer(.03),h,mat,grid=2.2,solid=True)
        h=lambda x,z:yf(x,z)+.12; m.floor(rest.buffer(.0),h,TRF,grid=2.2,solid=True); m.floor(whole,lambda x,z:yf(x,z)-th,SOF,grid=2.4,down=True,solid=False)
        q=resamp(np.asarray(orient(whole,-1.).exterior.coords)[:-1],2.2,True); y=yf(q[:,0],q[:,1])
        with m.solid('stone'): relief.strip(m,q,y-th-.12,y+.20,FA,normal=1)
        with m.nosolid(): relief.strip(m,q*1.0,y+.20,y+.201,FA,normal=1); m.tube(np.column_stack([q[:,0],y+.21,q[:,1]]),.05,'metal_paint#white',n=6)
    BE_,PK='concrete_smooth~B4A99D','concrete_smooth~AF9F92'
    RW,RE=max(polys(PG('roof_w')),key=lambda q:q.area),max(polys(PG('roof_e')),key=lambda q:q.area)
    shellroof(RW,[(PG('wb2'),BE_,.02),(PG('wb3'),TRF,.12),(PG('wb4'),PK,.02)],lambda x,z:yW(z)); shellroof(RE,[(PG('eb2'),BE_,.02),(PG('eb3'),TRF,.12),(PG('eb4'),PK,.02)],yE)
    ue=lambda x,z:yE(x,z)-.58; uw=lambda x,z:yW(np.asarray(z))-.58
    timberfront(m,(31.05,23.7),(55.45,18.3),YC-1.15,ue); timberfront(m,(55.45,18.2),(54.05,7.4),YC+.02,ue,timber=.55); timberfront(m,(30.05,11.2),(30.95,23.6),YC+.02,ue,timber=.45)
    timberfront(m,(12.55,27.95),(10.75,17.45),YC-1.0,uw,timber=.35); timberfront(m,(-24.05,17.4),(-24.05,31.),YC+.02,uw,timber=.4)
    # end walls of the west building, inner stair to the cafe terrace
    W='plaster~DDD8CC'
    with m.solid('stone'):
        for q in([(-24.,17.4),(-24.,31.)],[(12.45,27.9),(10.7,17.4)]): q=resamp(q,1.6); relief.strip(m,q,YC,yW(q[:,1])-.5,W,normal=1)
        for q in([(7.35,17.4),(7.35,28.3)],[(10.6,28.0),(10.6,17.4)]): q=resamp(q,1.8); relief.strip(m,q,YT,yW(q[:,1])-.5,'plaster#EFEAE0',toward=(9.,22.))
        m.box(7.35,10.6,YC-.3,YC,17.3,18.4,FLW); m.floor(sbox(7.35,28.0,10.6,30.6),YT,'pavers~8D7F72'); m.floor(sbox(7.35,17.4,10.6,29.),YT+.0,'concrete_floor')
        sflight(m,(8.98,29.0),(8.98,18.4),3.1,YT,YC,'planks~5A5D61',36,rail=dict(h=.95,every=1.8,rails=(.5,),mat='steel',top=.026))
    # under the flight: its underside and the wall behind it; the floor used to run out into nothing there (not on any photo: closed with the plaster of the side walls)
    with m.nosolid():
        with m.face((7.35,17.4),(10.6,17.4)): m.panel(sbox(0,YT,3.25,YC-.28),'plaster#EFEAE0',0,grid=2.)
        m.quad((10.6,YT-.05,29.),(7.35,YT-.05,29.),(7.35,YC-.05,18.4),(10.6,YC-.05,18.4),'plaster#EFEAE0')
    g.lt(8.98,YC+2.6,20.,1100,(1,.88,.70),8); g.lt(8.98,YT+3.2,27.,900,(1,.88,.70),8)
    with m.nosolid(): art(m,'way_2',0,0,0,w=.01) if 0 else None
    with m.face((10.6,17.35),(7.35,17.35),YC): m.box(0,3.25,2.75,4.4,-.3,0,FA,skip='xXY'); art(m,'way_2',1.62,3.35,.03,w=2.4,box_=.04,em=True)
    # canopies and front of the cafe on the terrace below
    for x0,x1,z0,z1 in((-11.3,-4.0,30.35,32.1),(-3.9,3.6,30.2,31.95),(3.75,11.8,29.7,31.4)): awning(m,[(x0,z0),(x1,z0-.12),(x1,z1),(x0,z1+.1)],YT+2.55,YT+4.6,'metal_corrugated~C9C8C4' if 0 else 'metal_paint~C6C5C0',posts=True,floor=YT)
    # wavy roof over the west gallery, small restaurant with sail between the two arched roofs
    P=PG('wavy'); hw=lambda x,z:-.72+0*x; q=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'wavy_curve.json')))   # lapped sheets, joints measured on the aerial photo (rib_curve.py): every .61 m, all the same curve
    cz,cx,st=np.array(q['z']),np.array(q['dx']),q['step']; off=lambda z:np.interp(z,cz,cx); zz=np.linspace(15.6,22.4,18)
    with m.nosolid():
        for k in range(int((P.bounds[0]-1-q['phase'])//st),int((P.bounds[2]+5-q['phase'])//st)+1):
            x0=q['phase']+k*st; a=np.column_stack([x0+off(zz),zz]); e=Polygon(np.concatenate([a,(a+[st,0])[::-1]])).intersection(P)
            for p_ in ([e] if e.geom_type=='Polygon' else list(getattr(e,'geoms',[]))):
                if p_.geom_type!='Polygon' or p_.area<.01: continue
                m.floor(p_,lambda x,z,x0=x0:-.72+.045*np.clip((np.asarray(x)-off(np.asarray(z))-x0)/st,0,1),'metal_paint~D8D6CF',grid=9.,solid=False)
            l=LineString(a).intersection(P)
            for g_ in ([l] if l.geom_type=='LineString' else list(getattr(l,'geoms',[]))):
                if g_.geom_type=='LineString' and g_.length>.1: relief.strip(m,np.array(g_.coords),-.722,-.675,'metal_paint~B9B7B0',normal=1); relief.strip(m,np.array(g_.coords),-.722,-.675,'metal_paint~B9B7B0',normal=-1)
        m.floor(P,lambda x,z:hw(x,z)-.05,'metal_paint~D8D6CF',grid=.9,down=True,solid=False)
        # blue strip of the gallery floor along the edge of that roof with its white rim: seen on the aerial photo of 2022 only, water or a blue floor is unknown
        S1=PG('gal_s1'); m.floor(S1,lambda x,z:YG+.012+0*x,'plaster~7C90AC',grid=2.,solid=False); e=[p for p in S1.exterior.coords if p[1]>22.3 and p[0]>-62.6]; e=np.array(sorted(set(e)))
        for a,b in list(zip(e,e[1:]))+[((-57.62,21.95),(-57.58,22.55))]:
            n=np.array([-(b[1]-a[1]),b[0]-a[0]])/max(math.dist(a,b),1e-6)*.06; m.floor(Polygon([a+n,b+n,b-n,a-n]),lambda x,z:YG+.03+0*x,WHT,grid=5.,solid=False)
    R=PG('roof_r'); m.extrude(R,-4.62,-4.45,'metal_paint~A7B0A6',bot=WHT,solid=False); b=R.buffer(-.25,join_style=2); q=list(orient(b,-1.).exterior.coords)[:-1]
    for a,c in zip(q,q[1:]+q[:1]): 
        if math.dist(a,c)>.8:
            with m.at(y=YC): glazed(m,a,c,WHT,gh=2.7,H=3.08,sill=.7,step=1.3,t=.16)
    g.p('bar_counter',13.2,YC,15.2,0); g.p('bar_counter',15.3,YC,15.2,0); g.p('bar_shelf',14.2,YC,14.35,0); g.p('coffee_machine',13.0,YC+1.1,15.2,0); g.lt(14.4,YC+2.6,15.2,1100,(1,.84,.60),6)
    with m.face((10.75,16.45),(17.9,16.6),YC): art(m,'m_pulpo',3.5,2.9,.06,w=3.0,em=True,box_=.05,boxmat=DKM)
    S=PG('sail'); hs=lambda x,z:-4.62-.35*np.sin(np.clip((x-11.1)/6.6,0,1)*PI)*np.sin(np.clip((z-16.3)/4.7,0,1)*PI); m.floor(S,hs,'w:awning_canvas~E9E2CF',grid=1.,solid=False); m.floor(S,lambda x,z:hs(x,z)-.03,'w:awning_canvas~E9E2CF',grid=1.,down=True,solid=False); [m.cyl(x,z,.045,YC,-4.6,'metal_paint#white',n=8) for x,z in((11.35,20.4),(17.3,20.6),(14.3,20.95))]
    # cafe pavilion of the west court
    P=PG('pav'); q=list(orient(P,-1.).exterior.coords)[:-1]; WS='metal_paint#white'
    with m.nosolid():
        m.floor(P,-4.13,'glass_frost',grid=2.); m.floor(P,-4.16,'glass_frost',grid=2.,down=True); m.sweep([(-.10,-4.34),(.10,-4.34),(.10,-4.06),(-.10,-4.06),(-.10,-4.34)],q,WS,closed=True)
        x0,z0,x1,z1=P.bounds; [m.box(x0,x1,-4.22,-4.13,z0+(z1-z0)*k/4-.04,z0+(z1-z0)*k/4+.04,WS) for k in(1,2,3)]; [m.box(x0+(x1-x0)*k/6-.04,x0+(x1-x0)*k/6+.04,-4.22,-4.13,z0,z1,WS) for k in range(1,6)]
    for a,c in zip(q,q[1:]+q[:1]):
        L=math.dist(a,c); n=max(2,round(L/1.7))
        with m.face(a,c,YC):
            with m.nosolid(): [m.box(L*k/n-.06,L*k/n+.06,0,3.4,-.12,0,WS,skip='yY') for k in range(n+1)]; m.box(0,L,2.62,2.72,-.10,-.02,WS)
            with m.lod(MID),m.solid('glass'): op=(1,) if L>5 and a[1]<12 else (); [m.panel((L*k/n,.05,L*(k+1)/n,2.62),'glass',-.06) for k in range(n) if k not in op]
    c=np.array(P.centroid.coords[0]); g.p('bakery_case',c[0]-1.3,YC,c[1]+1.1,PI); g.p('bakery_case',c[0]+.3,YC,c[1]+1.1,PI); g.p('coffee_machine',c[0]+1.7,YC+.95,c[1]+1.15,0); g.p('counter_shop',c[0]+1.8,YC,c[1]+1.1,PI); [g.p('ph:patio_table',c[0]-2.2+2.1*k,YC,c[1]-.8,0) or g.p('ph:patio_chair',c[0]-2.9+2.1*k,YC,c[1]-.8,PI/2) for k in range(3)]; g.lt(c[0],YC+3.,c[1],1400,(1,.86,.64),7)
    ST='w:awning_canvas~D9DDE3'
    for n,(hi,lo) in dict(aw1=('x1','x0'),aw4=('x0','x1'),aw3=('z1','z0'),aw2=('z0','z1')).items():
        b=PG(n).bounds; v=dict(x0=b[0],z0=b[1],x1=b[2],z1=b[3]); 
        if hi[0]=='x': H_=[(v[hi],b[1]),(v[hi],b[3])]; L_=[(v[lo],b[3]),(v[lo],b[1])]
        else: H_=[(b[0],v[hi]),(b[2],v[hi])]; L_=[(b[2],v[lo]),(b[0],v[lo])]
        awning(m,H_+L_,-5.15,-4.62,ST); upright(m,1) if 0 else None
        # black stripes (photograph 190942188, Mar 2022)
        with m.nosolid(),m.lod(L0|L1):
            a0,a1,c1,c0=[np.array(p) for p in H_+L_]; L=np.hypot(*(a1-a0)); k_=int(L/.36)
            for k in range(0,k_,2): t0,t1=k/k_,(k+1)/k_; p,q_,r,s=a0+(a1-a0)*t0,a0+(a1-a0)*t1,c0+(c1-c0)*t1,c0+(c1-c0)*t0; m.quad((s[0],-5.145,s[1]),(r[0],-5.145,r[1]),(q_[0],-4.615,q_[1]),(p[0],-4.615,p[1]),'w:awning_canvas~33363C'); upright(m)
    b=PG('aw5').bounds; awning(m,[(b[2],b[1]),(b[2],b[3]),(b[0],b[3]),(b[0],b[1])],-5.2,-4.8,'w:awning_canvas~E6E2D8',floor=YC); m.box(b[2]-.7,b[2]-.1,YC,YC+1.05,b[1]+.2,b[3]-.2,'wood_oak',top='w:counter_marble')
    # food kiosk between the parasols
    with m.at(49.85,YC,-3.62,yaw=-.155):
        with m.solid('metal'): m.box(-2.15,2.15,0,1.05,-3.15,3.05,'metal_paint~3A3E42',top='w:counter_granite',skip='y'); m.box(-1.6,1.6,0,3.0,-2.6,2.5,'metal_paint~2C3033',skip='yY')
        with m.nosolid():
            m.box(-2.3,2.3,2.98,3.16,-3.3,.05,'metal_paint~3F4347',bot='x') if 0 else m.box(-2.3,2.3,2.98,3.16,-3.3,.02,'metal_paint~43474B'); m.box(-2.4,2.3,2.80,2.96,.02,3.2,'metal_paint~B9BBBA'); [m.box(x-.05,x+.05,1.05,2.98,z-.05,z+.05,'metal_paint~2C3033',skip='yY') for x in(-2.1,2.1) for z in(-3.05,0,2.95)]
            for z,n in((-3.36,0),(3.26,1)):
                with m.at(0,0,z,yaw=PI if z<0 else 0): art(m,('m_aji','m_cancha')[n],0,2.55,.0,w=2.3,em=True,box_=.05)
            for s in(-1,1):
                with m.at(s*1.61,0,-.1,yaw=s*PI/2): [art(m,'menu_cafe',-1.4+1.4*k,2.05,.0,w=1.1,em=True,box_=.03) for k in range(3)]; m.floor((-2.4,.05,2.4,.13),2.93,'em_soft',down=True)
    g.p('cash_register',51.6,YC+1.05,-4.4,-PI/2); g.p('stove_industrial',48.4,YC,-6.0,PI) if 0 else None; g.lt(49.8,YC+2.6,-7.2,800,(1,.82,.55),5); g.lt(49.8,YC+2.6,.2,800,(1,.82,.55),5)
    for n,c_ in(('k_c1','E6DFCC'),('k_c2','E6DFCC'),('k_red','B8696E')):
        b=PG(n); q=np.asarray(orient(b.minimum_rotated_rectangle,-1.).exterior.coords)[:-1]; ctr=np.array([49.85,-3.62]); d=[np.hypot(*(((q[k]+q[(k+1)%4])/2)-ctr)) for k in range(4)]; k=int(np.argmin(d)); a_=[tuple(q[(k+j)%4]) for j in range(4)]; awning(m,[a_[0],a_[1],a_[2],a_[3]],-5.25,-4.85,'w:awning_canvas~'+c_)
    for n in('awn1','awn2'):                                                                                 # food stands below the gallery
        b=PG(n).bounds; awning(m,[(b[0],b[1]),(b[2],b[1]),(b[2],b[3]),(b[0],b[3])],-5.0,-4.55,'w:awning_canvas~E9E2CF',floor=YC); xm=(b[0]+b[2])/2; m.box(b[0]+.3,b[2]-.3,YC,YC+1.0,-9.2,-8.6,'wood_oak',top='w:counter_marble'); g.p('bakery_case',xm-.6,YC,-9.9,0); g.p('cash_register',xm+.9,YC+1.0,-8.9,0)
    for n in('cube1','cube2','cube3','cube4'):
        P=PG(n).minimum_rotated_rectangle; q=np.asarray(orient(P,-1.).exterior.coords)[:-1]; c=q.mean(0); m.extrude(P,-5.33,-5.05,WS,top=TRF,bot=WS,solid=False); [m.box(*sorted((c[0]+(p[0]-c[0])*.95-.04,c[0]+(p[0]-c[0])*.95+.04)),YC,-5.33,*sorted((c[1]+(p[1]-c[1])*.95-.04,c[1]+(p[1]-c[1])*.95+.04)),WS,skip='yY') for p in q]
        o=min((o for o in PLAN['objects'] if o['kind']=='shade_cube'),key=lambda o:math.hypot(o['x']-c[0],o['z']-c[1])); bench(m,c[0]-.62*math.sin(o['yaw'])*0-.0,c[1]+.70,YC,o['yaw']+PI/2 if 0 else math.atan2(-(q[1]-q[0])[1],(q[1]-q[0])[0]),1.8,.5,TIM,'steel')
# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def loose(g,A,rs):
    m,B=g.m,g.B; lev={-11.3:YL,-3.8:YG,-7.7:YC,-14.3:YT,-17.4:YV,0:YP,0.:YP,-6.7:-6.7}
    def lv(o):
        if o.get('y') is not None: return lev.get(o['y'],o['y'])
        p=Point(o['x'],o['z']); 
        for P,y in((A['GWELL'],YG),(PG('well_floor'),YL),(A['GE'],YG),(A['GW'],YG),(A['CW'],YC),(A['CM'],YC),(A['CE'],YC),(A['STR'],YC),(PG('lowprom'),YL),(PG('view','view_n'),YV)):
            if P.buffer(.3).contains(p): return y
        return YP
    col=lambda n:'B8605F' if 'coral' in n else 'B8696E' if 'pink' in n else '8B8A3E' if 'olive' in n else '1F4A35' if 'green' in n else 'F2F0EA' if 'white,' in n or 'white;' in n else '3A3D42' if 'dark' in n else 'DDD3BD' if 'beige' in n else 'E9E2CF'
    for o in PLAN['objects']:
        x,z,k,n=o['x'],o['z'],o['kind'],o.get('note') or ''; y=lv(o); r=math.hypot(x,z)
        if k=='umbrella':
            if 'stripes' in n: parasol(m,x,z,y,3.0,2.75,'F2F0EA',o['yaw'],6); [m.lathe([(1.59*q/5,2.2+.55*(1-q/5)+.012),(1.59*(q-.5)/5,2.2+.55*(1-(q-.5)/5)+.012)],6,'plastic_black',flat=True,solid=False) for q in(1.4,2.4,3.4,4.4)] if 0 else None
            else: parasol(m,x,z,y,min(o['l'],3.8),o['h'],col(n),o['yaw'],8 if 'octagonal' in n else 4)
            if y==YC and 'coral' in n: B.prop('table_restaurant_4' if 0 else 'ph:patio_table',x,y,z,.2); [B.prop('ph:patio_chair',x+math.sin(a)*.74,y,z+math.cos(a)*.74,a+PI) for a in(0,PI/2,PI,3*PI/2)]
            elif y in(YT,) or 'cream' in n or 'pink' in n: B.prop('ph:patio_table',x+.5,y,z+.35,.3); [B.prop('ph:patio_chair',x+.5+math.sin(a)*.72,y,z+.35+math.cos(a)*.72,a+PI) for a in(.3,2.4,4.4)]
            elif 'olive' in n: m.box(x-.7,x+.7,y,y+.95,z-.35,z+.35,'metal_paint~2F3A2E',top='wood_oak'); B.prop('cash_register',x+.4,y+.95,z,PI/2)
        elif k=='planter_pot':
            r_=.62 if 'big round' in n else .36       # five of them stood in the air outside the gallery's edge: onto the nearest place where the whole foot has a floor
            for P_,y_ in((A['GE'],YG),(A['GW'],YG)):
                if y==y_ and P_.buffer(.3).contains(Point(x,z)) and not P_.buffer(-r_*.72).contains(Point(x,z)): q_=nearest_pts(P_.buffer(-r_*.72),Point(x,z))[0]; x,z=q_.x,q_.y; break
            if 'box' in n: m.box(x-.45,x+.45,y,y+.6,z-.22,z+.22,'plaster#F3F0EA',top='w:soil',bevel=.02); B.plant('shrub_b',x,z,y+.55,scale=.5)
            elif 'big round' in n: ballpot(m,x,z,y,.62); B.plant('agave',x,z,y+.85,scale=.8)
            else: ballpot(m,x,z,y,.36); B.plant('ficus_topiary' if 0 else 'shrub_a',x,z,y+.45,scale=.6,variant=int(rs.randint(2)))
        elif k=='planter_seat_ring': seatring(B,x,z,y)
        elif k=='bench' and r>9:
            if 'white' in n: m.box(x-.0,x+.0,y,y,z,z,'x') if 0 else bench(m,x,z,y,o['yaw'],o['l'],.42,'plastic_white','steel')
            else: bench(m,x,z,y,o['yaw'],o['l'],.55,'wood_brown~6E2F26' if 'red' in n else TIM,'steel')
        elif k=='bin': B.prop('bin_recycling',x,y,z,o['yaw'])
        elif k=='lamp_park': lampost(m,x,z,y,o['h']); g.lt(x,y+o['h']-.2,z,700,(1,.90,.74),7,'night')
        elif k=='light_column': lightcol(m,x,z,y,o['h'],.2,o['yaw'])
        elif k=='sign_board':
            if 'column' in n: lightcol(m,x,z,y,2.45,.45,o['yaw'])
            else:
                with m.at(x,y,z,yaw=o['yaw']): m.box(-.55,.55,.12,2.45,-.07,.07,'metal_paint~2C3033',bevel=.02); art(m,'m_directorio',0,1.3,.075,h=2.0,em=True); 
                with m.at(x,y,z,yaw=o['yaw']+PI): art(m,('poster_marea','poster_combi')[int(x>0)],0,1.3,.075,h=2.0 if 0 else 1.5,em=True)
        elif k=='storage_box': m.box(x-o['l']/2,x+o['l']/2,y,y+o['h'],z-o['w']/2,z+o['w']/2,'metal_paint#white',bevel=.03,rot=True)
        elif k=='stool': m.cyl(x,z,.17,y,y+.45,'plastic_white',n=12,bevel=.02)
        elif k=='food_cart': B.prop('cart_icecream' if 0 else 'kiosk_snack',x,y,z,o['yaw']) if 0 else (m.box(x-.45,x+.45,y,y+.95,z-.28,z+.28,'metal_paint~1F4A35',top='wood_oak',bevel=.02),B.prop('coffee_machine',x,y+.95,z,o['yaw']))
        elif k=='bike_rack': 
            with m.at(x,y,z,yaw=o['yaw']):
                for q in np.arange(-o['l']/2+.3,o['l']/2,.6): m.tube([(q,0,-.25),(q,.75,-.18),(q,.75,.18),(q,0,.25)],.022,'steel',n=6)
                m.wbox(-o['l']/2,o['l']/2,0,.8,-.3,.3,'metal')
        elif k=='wall_lamp': continue                                        # drawn below, on the piers between the shop fronts (photographs of 2018)
        elif k=='kiosk' and 'bicycle' in n:
            with m.at(x,y,z,yaw=o['yaw']): m.box(-1.3,1.3,0,2.45,-.95,.95,'metal_paint#white',skip='yY'); m.box(-1.42,1.42,2.45,2.62,-1.08,1.08,'metal_paint~2B62A8'); m.box(-1.0,1.0,1.05,2.1,.95,.97,'glass_win',solid=False); art(m,'m_pedal',0,2.27,.97,w=1.7,em=True)
        elif k=='kiosk' and 'cabinet' in n: 
            with m.at(x,y,z,yaw=o['yaw']): m.box(-o['l']/2,o['l']/2,0,o['h'],-o['w']/2,o['w']/2,'metal_paint#white',bevel=.02,skip='y')
        elif k=='pylon': pylon(m,x,z,YP,o['yaw'])
        elif k=='rope_post': 
            with m.at(x,YP,z): m.lathe([(.16,0),(.16,.03),(.03,.06),(.03,.86),(.05,.90),(0,.93)],12,'brass',solid=False)
        elif k=='table' and y==YC: m.box(x-.24,x+.24,y,y+.72,z-.24,z+.24,'plastic_white',bevel=.02)
    rp=[(o['x'],YP+.78,o['z']) for o in PLAN['objects'] if o['kind']=='rope_post']; rope(m,rp) if 0 else [m.tube([a,((a[0]+b[0])/2,a[1]-.16,(a[2]+b[2])/2),b],.018,'velvet#7A1F24',n=6) for a,b in zip(rp[:-1],rp[1:])]
    # green tents on the gallery bulge
    for x,z in((60.7,-6.9),(62.0,-5.2),(63.9,-4.6)): parasol(m,x,z,YG,2.7,2.7,'1F4A35',.5); B.prop('ph:patio_table',x+.45,YG,z,.3); [B.prop('ph:patio_chair',x+.45+math.sin(a)*.72,YG,z+math.cos(a)*.72,a+PI) for a in(.8,3.9)]
    # planting measured on the photo
    for p in PLAN['plants']:
        n=p['note']
        if 'stair' in n or 'clipped' in n or 'pot' in n: continue
        q=p['poly']
        while not np.isscalar(q[0][0][0]): q=q[0]
        P=Polygon(q[0]) if len(np.shape(q[0]))==2 and not np.isscalar(q[0][0]) else Polygon(q); P=P.buffer(0); 
        if P.is_empty: continue
        c=P.centroid; sp=p['sp']; y=YG if c.y<27 and c.x<98 and ('galle' in n or 'planter' in n or 'wavy' in n) else YC if 'white wall' in n else YP
        if 'white wall' in n: m.box(c.x-.3,c.x+.3,YC,YC+.45,c.y-.22,c.y+.22,'plaster#F3F0EA',top='w:soil'); B.plant('shrub_a',c.x,c.y,YC+.42,scale=.5)
        elif sp=='agave' and c.x>60 and c.x<100: ballpot(m,c.x,c.y,YG,.55); B.plant('agave',c.x,c.y,YG+.78,scale=.85)
        elif sp=='agave': B.plant('agave',c.x,c.y,y if c.x<0 else YP,scale=.75)
        elif 'row' in n: B.plant('shrub_b',c.x,c.y,YP,scale=.45)
        elif 'trough' in n or 'parapet box' in n:
            L=LineString([(76.4,29.4),(79.6,30.1),(85.6,30.55),(92.,30.55),(96.4,31.7),(102.3,30.7),(108.3,29.1),(114.3,26.8),(120.2,23.6),(125.4,20.),(130.9,16.4)]); 
            if 'trough' in n and c.x>100: [B.plant('iceplant_mat' if k%3 else 'shrub_b',*(lambda q:(q.x,q.y))(L.interpolate(s)),YP+.52,scale=.4) for k,s in enumerate(np.arange(1,L.length-1,1.15))]
        elif sp=='bougainvillea': pass
        elif sp.startswith('wedelia') and c.x<110 and P.area>30: pass                                       # triangular bed: drawn with the esplanade by the tracer of the place
        elif sp.startswith('wedelia') or sp=='shrub_b' or sp=='shrub_a':
            x0,z0,x1,z1=P.bounds; 
            for x in np.arange(x0+.4,x1,.9):
                for z in np.arange(z0+.4,z1,.9):
                    if P.contains(Point(x,z)): B.plant('iceplant_mat' if sp.startswith('wed') else sp,x,z,y,scale=.5)
    L=[(-11.0,43.2),(-9.2,41.2),(-7.4,38.3),(8.6,35.8),(10.4,34.2),(11.3,32.6)]; [B.plant(('bougainvillea','shrub_b','hibiscus')[k%3],x,z,YT,scale=.6) for k,(x,z) in enumerate(L)]; [B.plant('palm_phoenix',x,z,YT,scale=q) for x,z,q in((-8.69,34.51,.22),(2.56,32.42,.26))]; [B.plant('shrub_b',x,32.55,YT,scale=.55) for x in np.arange(-10.6,11.,1.6) if abs(x-9)>1.7]
    lowwall(m,RL(33),YT,.95,t=.35,down=.5,mat='w:stone_clad_grey'); [m.box(x-.22,x+.22,YT,YT+1.12,z-.22,z+.22,'plaster#F3F0EA',bevel=.02) for x,z in RL(33)[::3]]
    lowwall(m,RL(52),YV,.9,t=.35,down=.5,mat='w:stone_clad_beige~CFC6B4',cop='w:stone_clad_beige~D8D0C0'); frail(m,RL(53),YV+.88,'glass',1.0)
    b=PG('bar'); m.extrude(b,YV+1.05,YV+1.12,'w:counter_granite'); m.extrude(b.buffer(-.15,join_style=2),YV,YV+1.05,'metal_paint~1C1E20'); m.extrude(b.buffer(.15,join_style=2),-15.32,-15.2,'metal_paint~1C1E20',bot='metal_paint~1C1E20',solid=False); [m.box(x-.04,x+.04,YV+1.1,-15.3,z-.04,z+.04,'metal_paint~1C1E20',skip='yY') for x,z in list(b.buffer(-.1,join_style=2).exterior.coords)[:-1]]; g.lt(b.centroid.x,-15.5,b.centroid.y,700,(1,.82,.55),6)
    for k in range(5): x,z=61.+k*1.9,40.5+.7*(k%2); terr_set(g,x,z,YV,3,k,umb=k%2==0)
# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def cut_(p0,p1,n): return [(tuple(np.add(p0,np.subtract(p1,p0)*k/n)),tuple(np.add(p0,np.subtract(p1,p0)*(k+1)/n))) for k in range(n)]
def shops_(g,A):
    """Signs: a name stands on a front only where the mall's own floor plan (larcomar.com/mapa, read 28 Dec 2026) puts that shop on that floor; its points lie on our front lines to within
    0.4 m for most shops. Plain lettering, no logos. Taken down that day: Renzo Costa (only a pick-up counter now), Pardos Chicken and Puku Puku (on the lowest floor by the light well, where the model has no shop fronts yet).
    Nike: right floor, the plan's point lies 12 m behind this front, so the exact front is open. Same day, 18 more fronts with exactly one shop of the plan in front of them (Anntarah to Scalpers); the display behind some of them does not suit the shop yet. All other fronts have no sign.  Widths of the single units are ours, the rows of fronts are measured."""
    B,m=g.B,g.m; sd=[0]
    def U(s,y,D,kind,brand,name,**k): sd[0]+=1; unit(g,s[0],s[1],y,D,kind,brand,name,seed=sd[0],**k)
    def V(s,y,kind,brand,**k): sd[0]+=1; vit(g,s[0],s[1],y,kind,brand,seed=sd[0],**k)
    G=dict(H=2.95,gh=2.28,ch=2.75,sw=2.8); GV=dict(H=2.95,gh=2.28)
    a=cut_((-35.45,-13.83),(-12.6,-14.12),4); U(a[0],YG,8.6,'alpaca','r_kuna','tejidos',**G); U(a[1],YG,8.6,'ropa',None,'ropa',door=.3,**G); U(a[2],YG,8.6,'zapato','r_anntarah','zapateria',**G); U(a[3],YG,8.6,'libro','r_carati','libreria',door=.65,**G)
    a=cut_((-46.25,15.5),(-46.98,-2.3),3); V(a[0],YG,'hogar',None,**GV); U(a[1],YG,7.6,'lina','r_trattoria','plateria',**G); U(a[2],YG,7.6,'perfume',None,'perfumeria',door=.6,**G)
    V(((-47.,-2.4),(-42.4,-5.3)),YG,'zapato',None,**GV); V(((-42.4,-5.3),(-38.6,-9.2)),YG,'ropa',None,**GV)
    q=cut_((-12.2,-13.9),(9.9,-14.35),3); h=tuple(np.add(q[2][0],np.subtract(q[2][1],q[2][0])*.43)); [V(s,YG,kd,b,**GV) for s,kd,b in((q[0],'alpaca',None),(q[1],'hogar','r_bimba'),((q[2][0],h),'joya','r_oakley'),((h,q[2][1]),'ropa',None))]
    F=dict(H=3.46,gh=2.62,ch=3.2,sw=3.4); a=cut_((-35.5,-11.3),(-16.4,-11.3),3); U(a[0],YC,8.6,'cafe',None,'cafe_neblina',door=.6,tables=4,**F) if 0 else U(a[0],YC,8.6,'cafe','r_samsung','cafe_neblina',door=.6,**F); U(a[1],YC,8.6,'helado',None,'heladeria',**F); U(a[2],YC,8.6,'pan',None,'panaderia',door=.3,**F)
    a=cut_((-44.2,14.),(-44.2,-3.),3); V(a[0],YC,'banco',None,H=3.46,gh=2.62); U(a[1],YC,8.0,'botica',None,'botica',**F); V(a[2],YC,'tel',None,H=3.46,gh=2.62)
    R_=[(16.95*math.sin(-2.14),16.95*math.cos(-2.14)),(16.33*math.sin(-1.69),16.33*math.cos(-1.69)),(16.30*math.sin(-1.33),16.30*math.cos(-1.33)),(16.16*math.sin(-.92),16.16*math.cos(-.92)),(16.6*math.sin(-.6),16.6*math.cos(-.6))]; [V((p,q),YC,kd,b,H=2.66,gh=2.2) for p,q,kd,b in zip(R_[:-1],R_[1:],('ropa','surf','deporte','hogar'),(None,None,'r_perurail','r_papelaria'))]; bw(m,R_[-1],(-4.95,14.62),YC,-4.86,'plaster~E9E2D2'); bw(m,(-4.95,14.62),(-4.75,13.6),YC,-4.86,'plaster~E9E2D2'); m.floor(PG('turf','cornice'),-5.045,CEM,down=True,solid=False)
    E_=arc(14.5,.80,2.155,4); [V((p,q),YC,kd,b,H=3.1,gh=2.35) for p,q,kd,b in zip(E_[:-1],E_[1:],('grano','pan','helado'),(None,None,'r_besofrances'))]; m.extrude(sector(13.6,14.66,.79,2.165,8),YC+3.1,YC+3.36,'plaster#F4F2EC',bot=CEM); [bw(m,*s,YC,YC+3.2,'plaster~E9E2D2') for s in((arc(13.7,.80,.80,1)[0],E_[0]),(E_[-1],arc(13.7,2.155,2.155,1)[0]))]
    # under the arched roofs: restaurants with windows on both sides, surf shop, bowling alley
    w=dict(H=4.38,gh=2.95,ch=2.75,hs=2.86,ext='plaster~DDD8CC'); U(((7.3,17.35),(-4.7,17.35)),YC,10.9,'mar','r_popular','cevicheria',back='glass',**w); U(((-4.7,17.35),(-15.2,17.35)),YC,11.8,'fogon','r_mangos','polleria',back='glass',door=.4,**w); U(((-15.2,17.35),(-23.9,17.35)),YC,8.7,'surf','r_bonbonniere','surf_neblina',door=.4,**w)
    U(((53.7,7.55),(30.3,11.15)),YC,8.4,'lina','r_tanta','restaurante',door=.12,H=3.2,gh=2.45,ch=2.85,sw=5.,ext='plaster~DDD8CC')
    V(((-11.3,30.45),(-1.8,30.0)),YT,'lina',None,H=3.4,gh=2.5,sw=4.4); V(((-1.8,30.0),(7.3,29.55)),YT,'cafe',None,H=3.4,gh=2.5,sw=3.6); bw(m,(-11.3,30.45),(7.3,29.55),YT+3.4,-7.75,'plaster~DDD8CC')
    # north-east gallery along the rim of the esplanade
    r=RIME; s=cut_(r[1],r[2],2)+cut_(r[2],r[3],2)+[(r[3],r[4])]+cut_(r[4],r[5],2)+cut_(r[5],r[6],2)+[(r[6],r[7]),(r[7],r[8]),(r[8],r[9]),(r[9],(92.2,3.5))]
    J=[('v','ropa','r_levis'),('u','juguete','r_salomon','jugueteria'),('v','zapato','r_rkf'),('u','hogar',None,'hogar'),('u','ropa',None,'desigual'),('v','ropa','r_desigual'),('u','barber',None,'barberia'),('v','cafe','r_starbucks'),('u','tel','r_ishop','electronica'),('v','ropa',None),('v','hogar','r_columbia'),('v','deporte','r_puma'),('v','deporte','r_under')]
    for q,j in zip(s,J):
        if j[0]=='u': U(q,YG,8.6 if j[1]!='super_' else 9.4,j[1],j[2],j[3],**G)
        elif j[0]=='v': V(q,YG,j[1],j[2],**GV)
        else: U(q,YG,4.,j[1],j[2],'proximo',shut=True,**G)
    # court level under that gallery, along the eastern strip and under the bridge
    c=dict(H=3.46,gh=2.6); a=cut_((10.6,-12.3),(24.2,-12.2),2)+cut_((34.2,-11.4),(45.2,-10.1),2); [V(q,YC,kd,b,**c) for q,kd,b in zip(a,('lina','alpaca','zapato','mar'),('r_boss','r_isadora',None,None))]
    [V(q,YC,kd,b,**c) for q,kd,b in zip(zip(FST[:-1],FST[1:]),('bol','cafe','alpaca','pan'),(None,None,'r_hm',None))]; [V(q,YC,kd,b,**c) for q,kd,b in zip(cut_((92.0,9.5),(79.95,19.75),2),('fogon','fogon'),(None,'r_miniso'))]
    # west gallery under the esplanade, gallery of the light well, rooms under the playground
    q=LineString(RL(3)); L=q.length; pt=lambda t:(lambda p:(p.x,p.y))(q.interpolate(t*L)); s=[(pt(k/6),pt((k+1)/6)) for k in range(6)]
    for k,j in enumerate((('v','fogon',None),('v','deporte','r_nike'),('v','mar','r_tgi'),('u','cafe',None,'cafe'),('v','lina',None),('v','lina',None))): U(s[k],YG,7.6,j[1],j[2],j[3],**G) if j[0]=='u' else V(s[k],YG,j[1],j[2],**GV)
    for q,kd,b in zip(cut_((-103.,2.2),(-85.1,-10.),3),('zapato','zapato','ropa'),('r_converse','r_hush','r_scalpers')): V(q,YG,kd,b,**GV)
    for q,kd,b in zip(cut_((-66.5,16.35),(-55.6,16.1),2),('juguete','gym'),(None,None)): V(q,YG,kd,b,**GV)
    bw(m,(-55.6,16.1),(-46.2,15.9),YG,-.85,'plaster~DDD8CC')
def cinefront(g):
    """tall front of the cinema in the lower yard: marquee sign over the glazed doors, posters on both sides"""
    m=g.m; H=YG-.42-YL
    with m.face((47.95,-11.5),(68.,-11.5),YL):
        with m.solid('stone'): m.panel((0,4.4,20.05,H),'plaster#6A1420',0,grid=2.6)
        with m.nosolid():
            m.box(1.6,18.6,4.25,4.40,0,1.7,'plaster#4A1014',bevel=.03); m.box(4.5,16.6,4.55,6.55,.02,.22,'plaster#4A1014',bevel=.03); art(m,'m_farol',10.55,5.55,.235,w=10.6,em=True)
            for x in np.arange(4.75,16.5,.48): [ellipsoid(m,x,y,.24,.035,.035,.03,'em_warm',n=6,k=4) for y in(4.66,6.44)]
        art(m,'poster_medianoche',5.6-1.6,1.9,.06,w=1.3,em=True,box_=.05,frame='brass') if 0 else None
    with m.solid('stone'): m.floor(sbox(47.95,-11.8,68.,-11.42),YL-.006,'planks~8E8F90',grid=3.)          # sill between the yard and the hall
    for z in(-9.6,-8.4): g.lt(58.,YL+3.9,z,1500,(1,.78,.50),9)
def fixn(m,want):
    """turn the faces of the last part towards the direction field want(p) -> vectors"""
    q=m.parts[-1]; 
    if (q['n']*want(q['p'])).sum()<0: q['n']*=-1; q['i']=q['i'][:,[0,2,1]]; sf,wp,wi=m.walk[-1]; m.walk[-1]=(sf,wp,wi[:,[0,2,1]])
def dock(g,A):
    """loading yard behind the cinema, reached by car through the garage exit ramp in the park and a tunnel"""
    m,B=g.m,g.B; YD=YL-.9; CON='concrete_worn'; CB='concrete_board'; X0,X1,Z0,Z1=71.,84.,-26.,-10.; CH_=-8.35; wt=5.4
    def loftc(rows,mat,c):
        with m.solid('concrete'): m.loft(np.array(rows),mat,solid=True); fixn(m,lambda p:c-p)
    q=np.asarray(smooth_path(TUN,1.6)); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(q,axis=0).T))]); y=-3.3+(YD+3.3)*s/s[-1]; d=np.gradient(q,axis=0); d/=np.hypot(*d.T)[:,None]; n=np.column_stack([-d[:,1],d[:,0]]); R,L=q+n*wt/2,q-n*wt/2; row=lambda P,yy:np.column_stack([P[:,0],yy,P[:,1]]); ce=np.minimum(y+3.15,-.42); M_=m.M; Cn=lambda k:np.tile(row(q,(y+ce)/2),(k,1))@M_[:3,:3].T+M_[:3,3]
    loftc([row(R,y),row(q,y),row(L,y)],'w:concrete_road',Cn(3)); loftc([row(R,ce),row(L,ce)],CB,Cn(2)); [loftc([row(P,y),row(P,(y+ce)/2),row(P,ce)],CB,Cn(3)) for P in(R,L)]
    with m.nosolid():
        for P,sg in((R,-1),(L,1)): k=np.tile(n*sg,(2,1)); m.loft(np.array([row(P+n*sg*.02,y+.35),row(P+n*sg*.02,y+.60)]),'metal_paint~E3B520'); fixn_=m.parts[-1]; w=np.column_stack([k[:,0],0*k[:,0],k[:,1]]); ((fixn_['n']*w).sum()<0) and (fixn_['n'].__imul__(-1),fixn_.__setitem__('i',fixn_['i'][:,[0,2,1]]))
        for k in range(3,len(q)-2,5): x,z=q[k]; m.box(x-.6,x+.6,ce[k]-.10,ce[k]-.03,z-.08,z+.08,'metal_paint#white'); m.floor((x-.55,z-.06,x+.55,z+.06),ce[k]-.105,'em_cool',down=True)
    for k in range(5,len(q)-2,9): g.lt(q[k][0],ce[k]-.4,q[k][1],1300,(.93,.97,1.),9)
    # open ramp from the street of the hotel down to the portal, retaining walls with parapet
    q=np.asarray(smooth_path(RAMP,1.6)); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(q,axis=0).T))]); h0=float(B.gh(np.array([q[0][0]]),np.array([q[0][1]]))[0])-.15; y=h0+(-3.3-h0)*(s/s[-1])**1.15; d=np.gradient(q,axis=0); d/=np.hypot(*d.T)[:,None]; n=np.column_stack([-d[:,1],d[:,0]]); R,L=q+n*2.5,q-n*2.5
    G_=lambda P:np.asarray(B.gh(P[:,0],P[:,1])); up_=row(q,y+50)@M_[:3,:3].T+M_[:3,3]; loftc([row(R,y),row(q,y),row(L,y)],'w:concrete_road',np.tile(up_,(3,1)))
    for P in(R,L):
        t=np.maximum(G_(P),y)+.02; mid=row(q,(y+t)/2)@M_[:3,:3].T+M_[:3,3]; loftc([row(P,y-.1),row(P,t)],CB,np.tile(mid,(2,1))); k=[j for j in range(len(q)) if t[j]-y[j]>.35]; sg=1 if P is R else -1
        if len(k)>1: lowwall(m,[(P[j][0]+n[j][0]*sg*.12,t[j],P[j][1]+n[j][1]*sg*.12) for j in k],0,.95,t=.24,down=.4)
    a=np.array(TUN[0])+d[-1]*.15; nn=n[-1]; p0,p1=tuple(a-nn*2.95),tuple(a+nn*2.95)
    f=np.array([-(p1[1]-p0[1]),p1[0]-p0[0]]); 
    if np.dot(f,-d[-1])<0: p0,p1=p1,p0
    with m.face(p0,p1):
        with m.solid('stone'): m.box(0,5.9,-.42,1.15,-.15,.15,WHT); m.box(0,.22,-3.4,-.42,-.15,.15,WHT); m.box(5.68,5.9,-3.4,-.42,-.15,.15,WHT)
        art(m,'sg_anden',2.95,.35,.17,w=3.2,box_=.02); [m.tube([(2.95+s_*2.2,-.42,.1),(2.95+s_*2.2,-.62,.1)],.01,'steel',n=4) for s_ in(-1,1)]; m.tube([(.4,-.64,.1),(5.5,-.64,.1)],.05,'metal_paint#E3A91C',n=8)
    # yard
    with m.solid('concrete'): m.floor((X0,Z0,X1,Z1),YD,'w:concrete_road',grid=3.2)
    with m.nosolid(): m.floor((X0,Z0,X1,Z1),CH_,CB,down=True,grid=3.2)
    xm=73.; bw(m,(X1,Z0),(X1,Z1),YD,CH_,CB) if 0 else None
    def iw(a,b,P=None,mt=CB):                                                                                 # walls seen from inside the yard: a->b with the yard on the right hand
        with m.solid('stone'),m.face(a,b): m.panel(P if P is not None else sbox(0,YD,math.dist(a,b),CH_),mt,0,grid=2.8)
    iw((X0,Z0),(X1,Z0),sbox(0,YD,13,CH_).difference(sbox(xm-X0-wt/2,YD-1,xm-X0+wt/2,YD+3.15))); iw((X1,Z0),(X1,Z1)); iw((X1,Z1),(X0,Z1)); dz=-11.77; op=sbox(-10-dz-.02-0,YL,-10-dz+1.02,YL+2.14) ; iw((X0,Z1),(X0,Z0),sbox(0,YD,16,CH_).difference(op))
    with m.face((X0,Z1),(X0,Z0)):
        with m.nosolid():
            for z in(5.4,9.6): m.panel((z-1.6,YL,z+1.6,YL+2.7),'shutter#8A8F8C',.03); m.prism(sbox(z-1.72,YL,z+1.72,YL+2.85).difference(sbox(z-1.6,YL-1,z+1.6,YL+2.7)),0,.12,'metal_paint#E3A91C'); [m.box(z+s_*1.35-.12,z+s_*1.35+.12,YL-.62,YL-.12,2.4,2.54,'rubber') for s_ in(-1,1)]
            art(m,'sg_anden',7.5,YL+2.6-.0,.05,w=1.0,box_=.02) if 0 else None; o=op.bounds; m.prism(sbox(o[0]-.1,YL,o[2]+.1,YL+2.24).difference(sbox(o[0],YL-1,o[2],YL+2.14)),-.14,.03,DKM); art(m,'sg_personal',(o[0]+o[2])/2,YL+2.5,.03,box_=.02)
    lf=leaf('puerta_metal_anden',1.0,2.10,'metal_paint#5E7466',style='flush',handle='steel'); lf._solid='metal'
    with g.at(-1,YL+5,-5.5,yaw=PI): g.door('dock_door',-72.0,-5.,6.27,-PI/2,1.0,2.10,lf,open=1.6,note='freight stair to the loading platform')
    with m.solid('concrete'): m.box(X0,X0+2.4,YD,YL,-21.5,Z1,CON,skip='yxZ',bevel=.015)
    sflight(m,(X0+1.2,-23.0),(X0+1.2,-21.5),2.2,YD,YL,CON,5,side=CON)
    with m.nosolid():
        m.box(X0+2.3,X0+2.415,YL-.16,YL+.012,-21.5,Z1,'metal_paint#E3A91C',skip='y'); [m.box(X0+2.29,X0+2.42,YL-.161,YL+.014,z,z+.35,'metal_paint#black',skip='y') for z in np.arange(-21.3,Z1-.4,.8)]
        for z in(-19.8,-15.6,-11.4): m.box(X0+3.4,X1-2.,YD,YD+.006,z,z+.12,'metal_paint#E3A91C',skip='y')
        for x in(74.5,78.5,82.):
            for z in(-22.,-16.,-11.5): m.box(x-.6,x+.6,CH_-.09,CH_-.02,z-.08,z+.08,'metal_paint#white'); m.floor((x-.55,z-.06,x+.55,z+.06),CH_-.095,'em_cool',down=True)
        for z in(-24.,-18.,-13.): m.tube([(X0,CH_-.35,z),(X1,CH_-.35,z)],.09,'metal_paint#B3231C' if z==-18. else 'steel',n=8)
        for k in range(2):
            with m.at(80.+k*2.4,YD,Z1-.85,yaw=PI): m.box(-1.05,1.05,.18,1.25,-.55,.55,'metal_paint#2E5D4B',bevel=.03); m.box(-1.1,1.1,1.25,1.32,-.6,.62,'metal_paint#24483A',bevel=.02); [m.cyl(sx*.85,sz*.4,.09,0,.18,'rubber',n=8) for sx in(-1,1) for sz in(-1,1)]; m.wbox(-1.1,1.1,0,1.3,-.6,.6,'metal')
    for p in(('pallet_boxes',X0+.9,YL,-19.6,.1),('pallet_boxes',X0+.9,YL,-16.0,-.1),('forklift',81.5,YD,-23.6,PI/2+.2),('ph:cardboard_boxes',X0+.7,YL,-14.0,.3),('trash_bags',77.6,YD,-10.8,.4),('traffic_cone',75.0,YD,-14.2,0),('traffic_cone',75.0,YD,-18.4,0),('crate_wood',X0+.8,YL,-20.9,.2)): g.p(*p)
    for x,z in((77.5,-22.),(77.5,-14.)): g.lt(x,CH_-.5,z,2600,(.93,.97,1.),12)
    A['ramp3']=np.column_stack([q[:,0],y,q[:,1]])
# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def ground_(g,A,f,C,rs):
    """the cliff between the terraces and the old slope below: conglomerate with gullies, dry patches and planted patches as on the photo"""
    m,B=g.m,g.B; x0,z0,x1,z1=C.bounds; xs=np.arange(x0-2,x1+3,1.); zs=np.arange(z0-2,z1+3,1.); X,Z=np.meshgrid(xs,zs); Y=f(X,Z); dy=np.diff(Y,axis=0,prepend=Y[:1]); S=np.cumsum(np.sqrt(1+dy**2),axis=0)
    from scipy.ndimage import map_coordinates; from scipy.spatial import Delaunay
    here=os.path.dirname(os.path.abspath(__file__)); CG=json.load(open(os.path.join(here,'cliff_green.json'))); gr=unary_union([Polygon(q).buffer(0) for q in CG['grass']])
    # one surface: tan conglomerate or dark grey fill, share of each and both colours measured on the aerial photo of 2022 (trace_rock.py); where weeds grow (trace_green.py) the soil turns green-brown over about a metre and carries plants
    CT=json.load(open(os.path.join(here,'cliff_tone.json'))); T=np.array(CT['tone']); lin=lambda c:np.array([((v/255+.055)/1.055)**2.4 for v in c]); tan='%02X%02X%02X'%tuple(CT['tan']); base=lin(CT['tan']); dk=lin(CT['dark'])/base; wd=lin((104,106,72))/base; tone=lambda x,z:map_coordinates(T,[(z-CT['z0'])/CT['step'],(x-CT['x0'])/CT['step']],order=1,mode='nearest')
    al=math.atan(float(np.median(np.abs(dy[np.abs(dy)>.25])))); ca,sa=math.cos(al),math.sin(al)                          # the texture lies on one plane of the mean slope: no shear between neighbouring columns
    edge=gr.boundary; sd=lambda x,z:np.where(shapely.contains_xy(gr,x,z),1.,-1.)*shapely.distance(edge,shapely.points(x,z)); weeds=lambda x,z:np.clip(.5+(sd(x,z)+1.1*(noise(np.column_stack([x,0*x,z]),1.7,5,3)-.5))/1.3,0,1)
    def net(E,gd,fine):
        """triangles over E: about gd wide, `fine` where weeds end"""
        o=[]
        for Q in polys(E):
            hot=gr.boundary.buffer(1.6).intersection(Q) if fine else Polygon(); x0,z0,x1,z1=Q.bounds; P=[np.array(r.coords)[:-1] for r in (lambda q:[q.exterior,*q.interiors])(shapely.segmentize(Q,gd*.7))]
            for g_,R_ in((gd,Q.buffer(-gd*.4).difference(hot)),)+(((fine,hot.buffer(-fine*.3).intersection(Q.buffer(-fine*.4))),) if fine else ()):
                X,Z=np.meshgrid(np.arange(x0,x1,g_),np.arange(z0,z1,g_*.87)); X=X+(np.arange(len(X))%2)[:,None]*g_/2; k=shapely.contains_xy(R_,X.ravel(),Z.ravel()); P.append(np.column_stack([X.ravel()[k],Z.ravel()[k]]))
            V=np.unique(np.round(np.concatenate(P),3),axis=0); I=Delaunay(V).simplices; c=V[I].mean(1); A_=(V[I[:,1],0]-V[I[:,0],0])*(V[I[:,2],1]-V[I[:,0],1])-(V[I[:,1],1]-V[I[:,0],1])*(V[I[:,2],0]-V[I[:,0],0]); I=np.where((A_>0)[:,None],I,I[:,[0,2,1]]); I=I[shapely.contains_xy(Q.buffer(.01),*c.T)&(np.abs(A_)>1e-3)]; o.append((V,I))
        return o
    # south-west gallery: the slope ended up to 2 m before the slab and 0.8 m below it, one looked in under the mall.  It runs on until it is below the slab, and a plain wall closes what is left up to the underside
    gws=close_(unary_union([A['GW'],PG('slab')]),.1); cov=unary_union([gws,PG('ledge')]).buffer(.1).buffer(-.1); CX=unary_union([C.buffer(.35),C.buffer(2.9).intersection(sbox(-113.4,10.,-60.,40.)).difference(gws.buffer(-.45))]); CX=max(polys(CX.buffer(.03).buffer(-.03)),key=lambda q:q.area)
    for q,c in runs(CX,lambda o,j:(o[:,0]<-59.5)&(o[:,1]<36)&shapely.contains_xy(cov.buffer(.02),o[:,0],o[:,1]),.6):
        with m.solid('stone'): relief.strip(m,resamp(q,1.2,c),f(resamp(q,1.2,c)[:,0],resamp(q,1.2,c)[:,1])-.4,YG-.03 if gws.buffer(.1).contains(Point(*np.asarray(q).mean(0))) or q[:,0].min()>-113.4 else YG-.29,'concrete_smooth~BDB9B0',normal=-1)
    with m.solid('stone'): relief.strip(m,[(-113.75,30.6),(-118.0,31.15),(-121.4,31.95),(-124.6,33.15)],YG-1.5,YG-.1,'concrete_smooth~BDB9B0',toward=(-119,40))
    # front edge of the gallery floor towards the planted ledge: its 0.4 m face was missing between paving and ceiling
    front=lambda o,j:(o[:,0]>-113.4)&(o[:,0]<-52)&(o[:,1]>np.interp(o[:,0],[-101,-89,-78,-64,-55],[25.,23.6,21.,18.2,18.]))&~shapely.contains_xy(C.buffer(.7),o[:,0],o[:,1])
    for q,c in runs(gws,front,.6):
        with m.nosolid(): relief.strip(m,resamp(q,2.4,c),YG-.42,YG,CEM,normal=1)
    for mask,gd,fine in((L0,2.2,.9),(L1,3.6,1.8),(L2,7.,None)):
        for V,I in net(CX,gd,fine):
            y=f(V[:,0],V[:,1]); e=.4; nx=-(f(V[:,0]+e,V[:,1])-f(V[:,0]-e,V[:,1]))/(2*e); nz=-(f(V[:,0],V[:,1]+e)-f(V[:,0],V[:,1]-e))/(2*e); nrm=np.column_stack([nx,np.ones(len(V)),nz]); nrm/=np.linalg.norm(nrm,axis=1,keepdims=True); p=np.column_stack([V[:,0],y,V[:,1]]); uv=np.column_stack([V[:,0],V[:,1]*ca-y*sa])
            t=tone(V[:,0],V[:,1])[:,None]; w=weeds(V[:,0],V[:,1])[:,None]*.85; c=(dk+(1-dk)*t)*(1-w)+wd*w
            with m.lod(mask): m.add(p,nrm,uv,I[:,[0,2,1]],'w:cliff_dirt~'+tan,c)
    V,I=tess(CX,3.); m.wtri(np.column_stack([V[:,0],f(V[:,0],V[:,1]),V[:,1]]),I[:,[0,2,1]],'dirt')
    Y1=lambda x,z:float(f(np.array([x]),np.array([z]))[0]); Ci=C.buffer(-.25); k=0                                        # place and spread of every bush: aerial photo 2022 (trace_green.py); species and height are not visible from above
    for x,z,r_,kd in CG['bush']:
        if not Ci.contains(Point(x,z)): continue
        k+=1; sp,R0=('bougainvillea',1.65) if kd=='red' else (('shrub_b',1.28) if k%3 else ('shrub_a',1.15)); B.plant(sp,x,z,Y1(x,z)-.06,scale=max(.3,r_/R0))
    print('bushes on the cliff',k); r2=np.random.RandomState(77); n=0                      # weeds: extent from the photo, the single plants are ours
    for q in polys(gr.intersection(Ci)):
        x0,z0,x1,z1=q.bounds
        for x in np.arange(x0,x1,1.15):
            for z in np.arange(z0,z1,1.15):
                X_,Z_=x+r2.uniform(-.55,.55),z+r2.uniform(-.55,.55)
                if q.contains(Point(X_,Z_)) and r2.rand()<.25+.75*min(1,q.exterior.distance(Point(X_,Z_))/1.2): n+=1; B.plant(('grass_clump_a','weeds','grass_clump_b')[r2.randint(3)],X_,Z_,Y1(X_,Z_)-.05,scale=r2.uniform(.6,1.05))
    print('weeds on the cliff',n)
def lights(g):
    for x,z in((-31.,-11.5),(-24.,-11.5),(-17.,-11.6),(-44.6,3.),(-44.6,11.),(-40.6,-6.4),(-6.,-12.2),(6.,-12.4),(17.,-12.6),(29.,-12.2),(40.,-11.5),(52.,-10.),(74.,-6.7),(85.,-.8),(91.,5.),(-57.,20.5),(-72.,22.5),(-88.,24.5),(-104.,27.)): g.lt(x,-1.05,z,1100,(1,.88,.70),8,'night')
    for x,z in((-37.,-10.4),(-24.,-10.4),(-43.,5.),(17.,-11.3),(40.,-10.),(72.,-5.6),(83.,1.2),(88.,11.),(-14.,-10.)): g.lt(x,YG-.6,z,1200,(1,.86,.66),8,'night')
    for x,z in((-28.,3.),(28.,4.),(45.,3.),(63.,14.),(80.,5.)): g.lt(x,YC+5.5,z,2600,(1,.90,.74),15,'night')
    for x,z in((66.,38.),(82.,38.),(64.,30.)): g.lt(x,YV+3.6,z,1500,(1,.86,.64),12,'night')
    for x,z in((-6.,35.),(2.,36.),(7.,34.)): g.lt(x,YT+2.3,z,700,(1,.80,.52),6,'night')
    for x,z in((103.,32.),(112.,31.),(121.,27.)): g.lt(x,YL+3.4,z,1100,(1,.88,.70),9,'night')
def wall_shops(g):
    """shops of the gallery under the row of pylons (photograph 59775953, Jan 2015: dark glazed fronts between light piers under a thin ribbed canopy, dark grey band above; no newer picture of this side found)"""
    m=g.m; p,q=np.array((95.62,13.88)),np.array((78.19,28.34)); d=(q-p)/np.hypot(*(q-p)); n=np.array([-d[1],d[0]]); cu=[p,p+d*7.55,p+d*15.1,q]
    for k,(kd,b) in enumerate((('cafe','m_te'),('mar','m_cachema'),('hogar','m_retama'))): vit(g,tuple(cu[k]),tuple(cu[k+1]),YG,kd,b,H=2.95,gh=2.28,seed=70+k)
    bw(m,tuple(p),tuple(q),YG+2.95,YP-.05,'plaster~55585A'); C=[p,q,q+n*.95,p+n*.95]; m.extrude(Polygon([tuple(c) for c in C]),YG+2.96,YG+3.06,'corrugated~B9BBBA',solid=False)
def nav(g):
    N=g.np
    N('street',-52.,YP,-9.,'entry',.8); N('explanada_n',0.,YP,-18.,links=['street']); N('terraza_n',0,YP,-10.6,links=['explanada_n']); N('terraza',7.4,YP,3.6,'plaza',links=['terraza_n']); N('terraza_o',-8.2,YP,3.2,links=['terraza_n']); N('terraza_s',0,YP,11.9,'view',0.,['terraza','terraza_o'])
    am=lambda A_,t:(12.2*math.sin(A_[0]+(A_[1]-A_[0])*t),12.2*math.cos(A_[0]+(A_[1]-A_[0])*t))
    for n,A_,F in(('o',AW,FW),('e',AE,FE)):
        p=am(A_,-.18); q=am(A_,1.10); at=lambda a:(12.2*math.sin(a),12.2*math.cos(a)); u,v=at((F[0][1]+F[1][0])/2),at((F[1][1]+F[2][0])/2)
        N(f'caracol_{n}1',p[0],YP,p[1],links=['terraza_o' if n=='o' else 'terraza']); N(f'caracol_{n}2',u[0],-9*RISE,u[1],links=[f'caracol_{n}1']); N(f'caracol_{n}3',v[0],-16*RISE,v[1],links=[f'caracol_{n}2']); N(f'caracol_{n}0',q[0],YG,q[1],links=[f'caracol_{n}3'])
    N('paso_n',0,YG,-12.4,links=['caracol_o0','caracol_e0']); N('gal_n1',-14.5,YG,-12.2,links=['caracol_o0']); N('gal_n2',-24.,YG,-12.2,links=['gal_n1']); N('gal_n3',-35.6,YG,-11.6,links=['gal_n2']); N('gal_o1',-43.9,YG,-3.6,links=['gal_n3']); N('gal_o2',-44.6,YG,6.,links=['gal_o1']); N('gal_o3',-44.2,YG,14.6,links=['gal_o2']); N('mirador_o',-43.5,YG,18.,'view',0.,['gal_o3']); N('esc_o_alto',-39.3,YG,16.2,links=['mirador_o']); N('esc_o_bajo',-39.3,YC,4.4,links=['esc_o_alto']); N('escalera_o_alto',-38.2,YG,17.4,links=['mirador_o']); N('escalera_o_bajo',-27.2,YC,17.3,links=['escalera_o_alto'])
    N('gal_oo1',-50.5,YG,19.3,links=['mirador_o']); N('gal_oo2',-66.,YG,20.6,links=['gal_oo1']); N('cinta_baja',-73.,YG,17.5,links=['gal_oo2']); N('gal_oo3',-92.,YG,25.5,links=['cinta_baja']); N('gal_oo4',-111.5,YG,28.7,links=['gal_oo3']); N('escalera_oo',-125.0,-.53,31.9,links=['gal_oo4']); N('cinta_alta',-71.,YP,-6.,links=['street']); N('cinta_media',-71.9,YG/2,5.2,links=['cinta_alta','cinta_baja'])
    N('patio_o',-28.,YC,2.,'plaza',links=['esc_o_bajo','escalera_o_bajo']); N('patio_o2',-20.5,YC,8.4,links=['patio_o']); N('paso_s',-6.,YC,15.6,links=['patio_o2']); N('patio_c0',14.5,YC,11.5,links=['paso_s']); N('patio_c',28.,YC,5.4,'plaza',links=['patio_c0']); N('patio_c2',17.,YC,-9.8,links=['patio_c']); N('patio_c3',44.,YC,3.6,links=['patio_c']); N('plataforma',28.5,-5.4,-4.6,'view',links=[]); N('escalera_cafe',8.98,YC,17.7,links=['patio_c0','paso_s']); N('cafe_terraza',8.6,YT,31.8,links=['escalera_cafe']); N('cafe_mesas',-4.6,YT,33.2,'plaza',links=['cafe_terraza'])
    N('terrace',63.,YC,17.6,'plaza',0.,['patio_c3']); N('patio_e',57.2,YC,5.4,links=['terrace','patio_c3']); N('escenario',64.,YC,11.4,links=['terrace','patio_e']); N('esc_e_bajo',77.7,YC,11.2,links=['patio_e','terrace']); N('esc_e_alto',77.7,YG,23.6,links=['esc_e_bajo']); N('puente',84.,YG,18.2,links=['esc_e_alto']); N('escalera_s_bajo',96.2,YG,10.9,links=['puente']); N('escalera_s_alto',103.7,YP,19.7,links=['escalera_s_bajo']); N('mirador_puente',71.,YG,29.,'view',0.,['esc_e_alto'])
    N('gal_e1',14.,YG,-12.7,links=['caracol_e0']); N('gal_e2',29.,YG,-12.,links=['gal_e1']); N('gal_e3',46.,YG,-10.7,links=['gal_e2']); N('gal_e4',62.,YG,-8.4,links=['gal_e3']); N('gal_e5',77.,YG,-5.,links=['gal_e4']); N('gal_e6',90.,YG,4.6,links=['gal_e5','escalera_s_bajo']); N('franja',78.,YC,2.,links=['patio_e','esc_e_bajo'])
    N('patio_cine_alto',56.2,YC,3.9,links=['patio_e','patio_c3']); N('patio_cine_bajo',54.4,YL,-3.6,links=['patio_cine_alto']); N('patio_cine',58.,YL,-8.8,'plaza',links=['patio_cine_bajo'])
    N('mirador_v',70.,YV,37.,'plaza',0.,[]); N('mirador_v2',82.,YV,34.6,links=['mirador_v']); N('paseo_bajo1',101.5,YL,32.6,links=['mirador_v2']); N('paseo_bajo2',120.,YL,27.,links=['paseo_bajo1']); N('paseo_bajo3',129.6,YL+1.65,26.6,'view',links=['paseo_bajo2']); N('escalera_se',133.1,YP,15.9,links=['escalera_s_alto']); N('rellano_se',133.1,-2.,20.7,links=['escalera_se'])
    N('dock',79.,YL-.9,-17.5,'vehicle',math.atan2(-6.,-8.),['dock_door']); N('dock_door',72.1,YL,-12.3,'door',PI/2,['freight_top']); N('ramp_foot',73.,YL-.9,-26.6,'drive',0.,['dock']); 
    q=np.asarray(smooth_path(TUN,1.6)); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(q,axis=0).T))]); prev='ramp_foot'
    for j,t in enumerate((.80,.55,.30,.0)): k=int(np.argmin(abs(s/s[-1]-t))); N(f'tunel{j+1}' if t else 'ramp_mid',q[k][0],-3.3+(YL-.9+3.3)*s[k]/s[-1],q[k][1],'drive',links=[prev]); prev=f'tunel{j+1}' if t else 'ramp_mid'
    N('ramp_1',118.7,-1.17,-33.,'drive',links=[prev]); N('ramp_top',116.6,.3,-18.6,'drive',links=['ramp_1'])
def cams(B):
    B.cam('sea_aerial',(-10,30,112),(4,-9,6),58); B.cam('park_aerial',(-40,32,-52),(14,-8,8),60); B.cam('court_w',(-13.5,1.7,-10.2),(-34,-7,6),76); B.cam('court_c',(12.5,1.75,-13.6),(36,-7,8),76); B.cam('fan',(92.5,1.7,4.6),(62,-7,14),70); B.cam('floor_w',(-29,YC+1.7,13.5),(-14,-3.2,-4),76); B.cam('floor_c',(48,YC+1.7,6),(18,-4.4,4),74); B.cam('floor_e',(60,YC+1.7,15.5),(80,-4.8,3),76); B.cam('gallery',(-18,YG+1.7,-11.7),(-42,-3.2,-6),74); B.cam('drum',(9.6,1.7,9.2),(-5,1.6,-6),78); B.cam('cinefront',(56.4,YL+1.7,-2.6),(60,-8.4,-11.5),80); B.cam('view',(88.4,YV+1.7,39.6),(62,-12.6,24),72); B.cam('cafe',(11.2,YT+1.7,33),(-8,YT+1.5,35),74); B.cam('lowprom',(126.,YL+1.7,28.2),(98,-8.4,31.5),70); B.cam('gal_oo',(-108,YG+1.7,28.4),(-70,-3.,19),66); B.cam('beach',(20,-60,190),(10,-14,10),34)
    B.cam('cinema',(51.2,YL+1.7,-13.7),(62,YL+1.3,-20),78,int=1,ev=1.3); B.cam('control',(49.2,-14.6,-18.1),(59,-15.1,-12.9),78,int=1,ev=1.5); B.cam('dock',(82.8,-10.4,-24.6),(71,-10.8,-13),76,ev=2.); B.cam('ramp',(117.4,1.9,-15.6),(117.6,-1.6,-32),66); B.cam('cevicheria',(6.4,YC+1.7,18.4),(-3,YC+.9,26),76,int=1,ev=.7); B.cam('bowling',(51.6,YC+1.7,9.2),(38,YC+1.,17),76,int=1,ev=1.3); B.cam('books',(-17.8,YG+1.7,-14.6),(-14.,YG+1.1,-21),76,int=1,ev=.8)
