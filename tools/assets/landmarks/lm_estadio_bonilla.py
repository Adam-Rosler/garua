"""Municipal sports complex on the cliff top, laid out from the 2022 aerial survey: dirt running track and worn field, concrete grandstand with vomitories and a
commentators' cabin on curved blue ribs, blue-roofed oval coliseum with two raised arched bays, administration building, ball courts, synthetic five-a-side pitch, car park."""
from yard import *; from stalls import *
import bonilla_court as court
W=lambda *q:[(x+2600.,z+1230.) for x,z in q]
BL='plaster#2C5FB3'; BD='plaster#1F4586'; WH='plaster#F0EEE6'; LB='metal_paint~969EA4'; CON='concrete_worn'; UP='concrete_smooth~CDC3B0'; LO='concrete_worn~ABA59A'; ROOF='corrugated~4F8DB8'; ROOF2='corrugated~5B99C2'; STEP='plaster_worn~DDCFA9'
COMP=W((-2664.3,-1299.9),(-2664.6,-1262),(-2665.4,-1228),(-2665.1,-1197.9),(-2662.8,-1186.5),(-2658.4,-1177.7),(-2651.5,-1171.1),(-2641.4,-1167),(-2618.7,-1164.5),(-2598.5,-1162.8),(-2590,-1160.5),(-2584,-1158.3),(-2578.8,-1155),(-2571.9,-1148.6),(-2565.8,-1140.7),(-2559.8,-1132.9),(-2554,-1125.3),(-2548.3,-1117.8),(-2541.6,-1109.3),(-2532.5,-1099.9),(-2526.5,-1095.4),(-2521.6,-1091.9),(-2518.6,-1094.2),(-2514.4,-1101.4),(-2506.4,-1102.6),(-2499.3,-1099.9),(-2491.4,-1097.5),(-2491.2,-1108),(-2489.3,-1130.5),(-2488.4,-1161),(-2493.2,-1166.2),(-2488.8,-1171),(-2487.8,-1177.7),(-2487.3,-1191),(-2487.8,-1202),(-2488.8,-1212.4),(-2505.5,-1229.4),(-2508.8,-1228.8),(-2541.2,-1260.6),(-2543,-1263.6),(-2541.2,-1266.9),(-2551.9,-1279.1),(-2562,-1289.2),(-2570.4,-1297.2),(-2576.3,-1303.5),(-2581.1,-1308.8),(-2599.2,-1327.4),(-2606.1,-1333.3),(-2611,-1338.6),(-2623.7,-1346),(-2638.9,-1342.8),(-2648.9,-1331.4),(-2655.2,-1321.1),(-2661.3,-1310))
OVAL=LineString(W((-2622.3,-1290.6),(-2622.3,-1200))).buffer(34.2,quad_segs=20)
def build():
    B=LM('estadio_bonilla'); m=B.m; C=Polygon(COMP); B.cut(C.buffer(-.05)); g1=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0])
    with m.solid('dirt'): grounds(B,C)
    with m.solid('stone'): stand(B,g1); coliseum(B,g1); admin(B,g1); avenue(B,g1); minipitch(B,g1); sheds(B,g1)
    # perimeter walls
    with m.solid('stone'):
        wallp(B,COMP[:23],1.15,.18,WH,cap='concrete_worn',st=4.); fence(B,COMP[:23],1.0,2.6,y0=1.2,mat='metal_paint#2C5FB3')
        wallp(B,W((-2491.4,-1097.5),(-2491.2,-1108),(-2489.3,-1130.5),(-2488.4,-1161),(-2493.2,-1166.2),(-2488.8,-1171),(-2487.8,-1177.7),(-2487.3,-1191),(-2487.8,-1202)),3.0,.2,WH,cap='concrete_worn',st=5.,base=(.6,BL))
        wallp(B,W((-2543,-1263.6),(-2541.2,-1266.9),(-2551.9,-1279.1),(-2562,-1289.2),(-2570.4,-1297.2),(-2576.3,-1303.5),(-2581.1,-1308.8),(-2599.2,-1327.4),(-2606.1,-1333.3)),2.6,.2,WH,cap='concrete_worn',st=5.,base=(.5,BL))
        wallp(B,W((-2623.7,-1346),(-2638.9,-1342.8),(-2648.9,-1331.4),(-2655.2,-1321.1),(-2661.3,-1310),(-2664.3,-1299.9)),2.0,.18,WH,cap='concrete_worn',st=5.)
    for x,z,yw in((-2516.6,-1147.5,PI/2),(-2517.6,-1133,PI/2),(-2518.6,-1119.4,PI/2),(-2490.2,-1131.5,-PI/2),(-2491.2,-1117,-PI/2),(-2489.6,-1146,-PI/2)): p=W((x,z))[0]; mast(B,*p,13.,yw,3)
    for x,z,yw in((-2538.6,-1227.2,PI/2),(-2661.5,-1296,PI/2),(-2662.5,-1204,PI/2),(-2584,-1190,-PI/2),(-2586,-1312,-2.2)): p=W((x,z))[0]; mast(B,*p,15.,yw,5,lum=38000,rng=48,cross=3.)
    nav(B,g1); cams(B,g1); B.sun=[52,215]
    B.more['interior']=True
    B.notes='Plan measured on the 2022 aerial photo (lean of high edges removed). Heights from the 2.5-D raster scaled to storeys and from photographs. The public coliseum interior and court are original designs.'
    return B
def grounds(B,C):
    m=B.m; X=lambda *q:Polygon(W(*q)); green=X((-2569,-1165.5),(-2554.5,-1153.3),(-2548.6,-1153.5),(-2548.5,-1128.3),(-2553.7,-1127.2),(-2560.2,-1134.7),(-2566.2,-1142.5),(-2572.4,-1150.3),(-2577.6,-1155.4))
    lot=X((-2645.4,-1192.2),(-2605.4,-1192.2),(-2605.4,-1178),(-2602.5,-1172.2),(-2611,-1168.6),(-2627,-1167.6),(-2638,-1170),(-2645.4,-1175.6)); wl=X((-2700,-1400),(-2578,-1400),(-2578.6,-1194),(-2578.6,-1172.4),(-2590,-1171),(-2600,-1169.5),(-2618,-1165.4),(-2641,-1167.6),(-2700,-1190)); dirt=C.intersection(wl).difference(OVAL).difference(lot)
    south=C.intersection(X((-2700,-1190),(-2641,-1167.6),(-2618,-1165.4),(-2600,-1169.5),(-2590,-1171),(-2578.6,-1172.4),(-2566.5,-1172.0),(-2563,-1166.2),(-2569,-1165.5),(-2577.6,-1155.4),(-2584,-1150),(-2700,-1100))).difference(green)
    pave=C.difference(unary_union([wl,south,green,lot,OVAL.buffer(.1)])); asph=X((-2546.6,-1161.5),(-2510.6,-1159.9),(-2510.6,-1155.2),(-2519.5,-1155),(-2521.7,-1108),(-2496,-1107.2),(-2491,-1097),(-2499,-1099),(-2515,-1101),(-2522,-1091),(-2560,-1128),(-2553.7,-1127.2),(-2548.5,-1128.3),(-2548.3,-1161.5)).buffer(0).intersection(pave); mp=X((-2519.8,-1155.6),(-2489.0,-1154.6),(-2491.2,-1108.0),(-2522,-1108.0)).intersection(pave)
    asph=asph.difference(mp); pave=pave.difference(unary_union([asph,mp]))
    # The old paving followed the slope through the building. Keep it
    # outside the court's level slab and the two entrance ramps.
    pave=pave.difference(court.footprint())
    surf(B,dirt,'dust~A88C78',0,3.,wear=((1.02,1.17,1.28),9.,.1))
    with m.solid('grass'):
        surf(B,OVAL.difference(lot),'w:grass_dry~ACA088',0,1.8); f=m.parts[-1]; p=f['p']; x,z=p[:,0],p[:,2]; cx,cz=-19.,-24.; n1=noise(p[:,[0,2]],9.,4,3)-.5; n2=noise(p[:,[0,2]],3.,7,2)-.5
        e=1.25*np.exp(-((x-cx-.12*(z-cz))/19.)**2-((z-cz)/44.)**4)+n1*1.1+n2*.45+.35*np.exp(-((x+52)/8)**2-((z+62)/9)**2); k=np.clip((e-.18)*1.25,0,1)[:,None]; f['c'][:,:3]*=k+(1-k)*np.array([.36,.45,.30])          # base = bare bleached ground, the worn green of the edges sits in the vertex colour (colours read off the 2022 aerial photo)
        surf(B,green,'w:grass_wild~7E8154',0,2.5,wear=((.60,.75,.62),6.,.45))
    with m.solid('gravel'): surf(B,lot,'w:gravel~8E8B86',0,3.); surf(B,south,'w:asphalt_worn~8C8883',0,3.)
    with m.solid('stone'): surf(B,pave,'w:pavers_grey~9A9189',0,3.,wear=((.85,.84,.84),8.,.1))
    with m.solid('asphalt'): surf(B,asph,'w:asphalt_worn',0,3.)
    with m.solid('grass'): surf(B,mp,'w:turf_synthetic~2F4A2E',0,2.6)
    k_=ring_xz(OVAL); q=seg_(k_,2.5,True); m.sweep([(.06,-.2),(.06,.05),(-.06,.05),(-.06,-.2)],[(x,float(y),z) for (x,z),y in zip(q,B.gh(q[:,0],q[:,1]))],'concrete_worn',closed=True)
    # no painted lanes: the 2022 aerial photo (5 cm) shows none on the dirt
    # long jump, throwing sector, circle
    with m.solid('sand'): surf(B,X((-2648.9,-1304.9),(-2604.7,-1306.2),(-2604.7,-1303.2),(-2648.9,-1301.9)),'dust~A98F78',.014); surf(B,X((-2604.7,-1306.3),(-2597,-1306.3),(-2597,-1301.0),(-2604.7,-1301.0)),'sand~C2AF92',.016); surf(B,X((-2624.8,-1319.1),(-2604,-1313.6),(-2603.6,-1312),(-2624.5,-1307.9)),'dust~B5A592',.016)
    x,z=W((-2603.3,-1312.8))[0]; surf(B,Point(x,z).buffer(1.05),'concrete_worn~B5B0A6',.02); x,z=W((-2636.2,-1317.4))[0]; surf(B,Point(x,z).buffer(1.25),'concrete_worn~B5B0A6',.02)
    # courts on the plaza
    b0,b1=X((-2556.8,-1247.2),(-2538.9,-1247.2),(-2539.2,-1213.6),(-2556.8,-1213.6)),X((-2537.8,-1246.8),(-2535.2,-1246.8),(-2535.2,-1247.9),(-2529.6,-1247.8),(-2523.9,-1242.3),(-2524,-1214.6),(-2537.8,-1214.6))
    with m.solid('rubber'):
        surf(B,b0,'w:rubber_playground~2B4796',.016,3.); surf(B,b1,'w:rubber_playground~3350A0',.016,3.); surf(B,X((-2552.2,-1238.4),(-2543.1,-1238.4),(-2543.2,-1220.2),(-2552.2,-1220.2)),'w:rubber_playground~7E4C60',.026,3.); surf(B,X((-2537,-1236.4),(-2525.4,-1236.4),(-2525.4,-1217),(-2537,-1217)),'w:rubber_playground~B06E7E',.026,3.)
    for r in(W((-2536,-1235.8),(-2527,-1235.8),(-2527,-1217.8),(-2536,-1217.8)),W((-2552.1,-1238.3),(-2543.2,-1238.3),(-2543.2,-1220.3),(-2552.1,-1220.3)),W((-2556.4,-1244.3),(-2541.1,-1244.3),(-2541.1,-1215),(-2556.4,-1215))): line(B,r,.05,off=.034,closed=True)
    for z in(-1229.8,-1226.8,-1223.8): line(B,W((-2536,z),(-2527,z)),.05,off=.034)
    for z in(-1232.2,-1229.3,-1226.4): line(B,W((-2552.1,z),(-2543.2,z)),.05,off=.034)
    line(B,W((-2531.5,-1235.8),(-2531.5,-1217.8)),.05,off=.034); c=W((-2546.8,-1229.4))[0]; line(B,circle(*c,1.8,24),.05,off=.034,closed=True)
    for zz,a in((-1243.9,0),(-1215.4,PI)): c=W((-2548.75,zz))[0]; line(B,[(c[0]+6.6*math.cos(t),c[1]+(1 if a==0 else -1)*6.6*math.sin(t)) for t in np.linspace(0,PI,20)],.05,off=.034); line(B,[(c[0]-1.8,c[1]),(c[0]-1.8,c[1]+(5.4 if a==0 else -5.4)),(c[0]+1.8,c[1]+(5.4 if a==0 else -5.4)),(c[0]+1.8,c[1])],.05,off=.034)
    for z,yw in((-1245.6,0),(-1214.1,PI)): x,zz=W((-2548.75,z))[0]; B.prop('basket_hoop',x,float(B.gh(np.array([x]),np.array([zz]))[0])+.03,zz,yw)
    for (x,z) in W((-2541.9,-1229.3),(-2553.3,-1229.3)): y=float(B.gh(np.array([x]),np.array([z]))[0]); m.cyl(x,z,.05,y,y+2.55,'metal_paint#2C5FB3',n=10)
    for (x,z) in W((-2537.2,-1226.8),(-2525.8,-1226.8)): y=float(B.gh(np.array([x]),np.array([z]))[0]); m.cyl(x,z,.05,y,y+2.55,'metal_paint#2C5FB3',n=10)
    for a,b in((W((-2541.9,-1229.3))[0],W((-2553.3,-1229.3))[0]),(W((-2537.2,-1226.8))[0],W((-2525.8,-1226.8))[0])):
        y=float(B.gh(np.array([a[0]]),np.array([a[1]]))[0])
        with m.nosolid(): m.quad((a[0],y+1.45,a[1]),(b[0],y+1.45,b[1]),(b[0],y+2.43,b[1]),(a[0],y+2.43,a[1]),'mesh_grille'); m.box(min(a[0],b[0]),max(a[0],b[0]),y+2.38,y+2.45,a[1]-.01,a[1]+.01,'fabric#white')
    c=W((-2516.8,-1225.3))[0]; line(B,circle(*c,1.75,28),.12,'plaster#E3B23C',.014,closed=True)
    # car park: bays
    for k in range(4): line(B,W((-2545.6,-1151.7+2.52*k),(-2540,-1151.4+2.52*k)),.10)
    for k in range(15): line(B,W((-2523.9-.09*k,-1150.7+2.46*k),(-2520.0-.09*k,-1150.5+2.46*k)),.10)
    for x0,x1 in((-2535,-2536),(-2531.4,-2532.5),(-2527.7,-2528.9)): line(B,W((x0,-1141.4),(x1,-1115.5)),.10)
    line(B,W((-2546.5,-1161.6),(-2538.2,-1161.6),(-2538.2,-1160.0),(-2510.4,-1159.8),(-2510.4,-1161.7),(-2502.6,-1161.7),(-2502.6,-1163.3)),.16,'plaster#E3B23C'); line(B,W((-2557.7,-1172.2),(-2554.5,-1168.6),(-2550.5,-1165.6),(-2546.4,-1163.6)),.35,'plaster#E3B23C')
    surf(B,X((-2525.4,-1118.4),(-2521.6,-1118.3),(-2521.8,-1114.8),(-2525.6,-1114.8)),'w:asphalt_worn~3F7FB5',.012)
    for k in range(5): line(B,W((-2525.6+1.0*k,-1114.4),(-2525.0+.75*k,-1109.4+.2*k)),.34,'plaster#E3B23C')
    for k in range(5): a=W((-2561.6+k*2.3,-1163.9+k*2.05))[0]; b=W((-2566.6+k*2.3,-1161.2+k*2.05+2.6))[0]; line(B,[a,(a[0]+5.2,a[1]-3.0)],.10)
def tier(m,R,t0,rows,dep,y0,rise,mat,holes=None,low=None,edge=None,uv=0.):
    """concrete seating rows (stand frame: X along, z=-t); low(k)=underside height"""
    for k in range(rows):
        a,b=t0+k*dep,t0+(k+1)*dep; band=R.intersection(sbox(-50,-b,300,-a)); band=band if holes is None else band.difference(holes); y=y0+k*rise
        for g in polys(band):
            if g.area<.05: continue
            m.extrude(g,low(k) if low else y-rise-.02,y,mat,bot=mat if low else None,uo=k*.37)
            if edge:
                x0,_,x1,_=g.bounds
                with m.nosolid(),m.lod(MID): m.box(x0+.02,x1-.02,y+.002,y+.010,-a-.10,-a-.01,edge,skip='yz')
def stand(B,g1):
    m=B.m; p0,p1=W((-2577.8,-1299.0),(-2578.9,-1193.8)); L=math.dist(p0,p1); yb=g1(p0[0]+8,-15.)-.02; D,R1=.68,.38; vom=[(14.5,19.4),(29.7,34.7),(45.6,49.7),(55.1,60.0),(71.1,75.0),(86.0,91.0)]
    aL=[7.0,16.7,32.1,47.4,57.5,73.5,88.5,98.1]; aU=[13.6,28.6,44.6,60.9,75.9,84.9]
    with m.face(p0,p1,yb):
        low=Polygon([(0,0),(L,0),(L,-2.4),(101.4,-5.62),(3.5,-5.62),(0,-2.0)]); up=Polygon([(7,-6.6),(98.8,-6.6),(98.8,-9.6),(86.4,-20.2),(19.7,-20.2),(7,-9.2)]); hole=unary_union([sbox(a,-10.05,b,-6.5) for a,b in vom])
        tier(m,low,.15,8,D,1.35,R1,LO,low=lambda k:-.4,edge=STEP); yA=1.35+R1*7
        m.extrude(Polygon([(3.5,-5.55),(101.4,-5.55),(101.4,-6.62),(3.5,-6.62)]),-.4,yA,LO,top='concrete_smooth~B9B2A4')
        yU=yA+.80; ru=.42; tier(m,up,6.6,16,.85,yU,ru,UP,hole,low=lambda k:yU+(k-1)*ru-.32 if k>6 else yA-.4 if k<4 else yU+(k-1)*ru-.32,edge='plaster_worn~EDE4D0'); topy=yU+15*ru
        # front wall, rail, half steps in the aisles
        m.box(0,L,-.5,1.95,-.02,.16,BL,bevel=.02,top=WH); q=[(0,1.95,.07),(L,1.95,.07)]; railing(m,q,.55,2.4,rails=(.5,),mat='metal_paint#lgrey',post=.02)
        for xa in aL:
            for k in range(8): m.box(xa-.55,xa+.55,1.35+R1*(k-1) if k else .9,1.35+R1*k-R1/2,-.15-D*k,-.15-D*k+.33,STEP)
            m.wtri([(xa-.55,1.05,.2),(xa+.55,1.05,.2),(xa+.55,yA+.02,-.15-D*7.2),(xa-.55,yA+.02,-.15-D*7.2)],[(0,1,2),(0,2,3)],'stone')
        for xa in aU:
            for k in range(1,16): m.box(xa-.5,xa+.5,yU+ru*(k-1),yU+ru*k-ru/2,-6.6-.85*k,-6.6-.85*k+.42,STEP)
            m.box(xa-.5,xa+.5,yA,yA+.27,-6.6,-5.95,STEP); m.box(xa-.5,xa+.5,yA,yA+.54,-6.6,-6.27,STEP); m.wtri([(xa-.5,yA,-5.5),(xa+.5,yA,-5.5),(xa+.5,yU+.02,-6.65),(xa-.5,yU+.02,-6.65),(xa+.5,topy,-6.6-.85*15.1),(xa-.5,topy,-6.6-.85*15.1)],[(0,1,2),(0,2,3),(3,2,4),(3,4,5)],'stone')
        # rail between aisle and upper tier
        xs=[7.2]+[v for a in aU for v in(a-.55,a+.55)]+[98.6]
        for a,b in zip(xs[::2],xs[1::2]):
            c=[(a,b)]
            for u,v in vom: c=[w for s,e in c for w in((s,min(e,u)),(max(s,v),e)) if w[1]-w[0]>.3]
            for s,e in c: railing(m,[(s,yU,-6.72),(e,yU,-6.72)],.55,2.,rails=(.5,),mat='metal_paint#6E92B5',post=.018)
        # vomitories: stairs down under the tier, frames, tunnel, rear gates
        y1=.12; n=round((yA-y1)/.17); ri=(yA-y1)/n; run=.29; z1=-6.75-n*run
        for a,b in vom:
            cx=(a+b)/2; w=b-a-.3
            with m.at(cx,y1,z1,yaw=PI): m.stairs(w,n,ri,run,'concrete_worn')
            for x,s in((a,1),(b,-1)): m.box(x-.0,x+s*.15,-.3,yA+.02,z1,-6.6,'plaster_worn#lgrey'); m.panel(Polygon([(0,0),(1,0),(1,1)]),'plaster#white',0) if False else None
            for s,x in((1,a+.075),(-1,b-.075)):
                for k in range(4): y=yU+k*ru; m.box(x-.075,x+.075,yA,y+.02,-6.6-.85*(k+1),-6.6-.85*k,'plaster_worn#lgrey')
                railing(m,[(x,yU+.02,-6.7),(x,yU+3*ru+.02,-10.0)],.95,1.2,rails=(.33,.66),mat='metal_paint#6E92B5',post=.022)
            railing(m,[(a,yU+4*ru,-10.12),(b,yU+4*ru,-10.12)],.95,1.3,rails=(.33,.66),mat='metal_paint#6E92B5',post=.022)
            m.box(a,b,4.45,yU+4*ru,-10.2,-10.05,'plaster_worn#lgrey'); m.floor((a,-15,b,-10.1),4.45,'plaster_worn#lgrey',down=True); m.floor((a,-15.1,b,z1),y1,'concrete_worn')
            for x,s in((a,1),(b,-1)): m.box(x,x+s*.12,0,4.45,-15,z1,'plaster_worn#lgrey')
            c=m.pt((cx,4.2,-12.5))[0]; B.light(*c,1500,(1,.93,.80),9,when='always'); m.box(cx-.6,cx+.6,4.34,4.44,-12.6,-12.4,'em_soft',solid=False)
        # rear: ground floor with arched gates, white slab, window strip, ribs, soffit is the underside of the rows
        XA,XB=13.9,92.3
        with m.face((XB,-15.),(XA,-15.)):
            LL=XB-XA; ops=[]
            for a,b in vom: c=XB-(a+b)/2; ops.append(W_(c,2.9,.10,2.35,1.05,void=True,arw=.22))
            for x in(3.5,12.5,17,23.2,40.6,46,51.5,58,67.5,71.5): ops.append(W_(x,1.05,.10,2.2,void=False,nx=1,ny=1,gl='metal_paint#2C5FB3',sill=False) if x in(12.5,46,67.5) else W_(x,1.9,1.35,2.6,nx=3,ny=1))
            facade(m,LL,4.2,WH,ops,-.4,t=.25,depth=.14,trim=BL,frame='metal_paint#white',lit=.0,ard=.04); m.box(0,LL,-.4,.55,0,.03,BL)
        for a,b,L_ in edges([(98.6,-9.4),(98.6,-5.7)])[:1]+edges([(92.3,-15),(98.6,-9.4)])[:1]+edges([(7.2,-9.0),(13.9,-15)])[:1]+edges([(7.2,-5.7),(7.2,-9.0)])[:1]:
            with m.face(b,a): wall(m,L_,4.4,.2,WH,[],y0=-.4); m.box(0,L_,-.4,.55,0,.03,BL)
        m.extrude(Polygon([(XB+.6,-14.2),(XB+.9,-16.3),(XA-.9,-16.3),(XA-.6,-14.2)]),4.15,4.5,WH,bot=WH,bevel=.03)
        with m.face((XB,-13.3),(XA,-13.3)): wall(m,XB-XA,6.95,.2,'plaster_worn#lgrey',[opening(0.4,XB-XA-.4,5.05,6.25)],y0=4.45); m.panel((.4,5.05,XB-XA-.4,6.25),'glass_win',-.12); [m.box(x-.04,x+.04,5.05,6.25,-.14,-.02,'metal_paint#lgrey',solid=False) for x in np.arange(1.6,XB-XA-.4,1.3)]
        rib=lambda T:[(13.3,4.5),(13.95,4.5)]+[(13.95+(T-13.95)*(1-math.cos(t)),4.5+(topy-1.0-4.5)*math.sin(t)) for t in np.linspace(.12,PI/2,9)]+[(T,topy+.1),(13.3,yU+7*ru-.55)]
        for x in np.linspace(20.0,86.1,14):
            T_=20.25 if not 41<x<66.4 else 22.0
            with m.at(x,0,0,yaw=PI/2): m.prism(rib(T_),-.19,.19,BL,back=BL,smooth=20)
        m.box(19.7,41.,topy-1.25,topy+1.0,-20.55,-20.2,BL,bevel=.03); m.box(66.2,86.4,topy-1.25,topy+1.0,-20.55,-20.2,BL,bevel=.03)
        for a,b,s in(((19.7,-20.2),(7,-9.2),1),((98.8,-9.6),(86.4,-20.2),-1)):
            LL=math.dist(a,b); lo,hi=(yU+1.6,topy+1.0)
            with m.face(a,b): P=[(0,topy-1.25),(LL,yU-.2),(LL,yU+2.4),(0,topy+1.0)] if s>0 else [(0,yU-.2),(LL,topy-1.25),(LL,topy+1.0),(0,yU+2.6)]; m.prism(P,0,.3,BL,back=BL)
        cabin(B,m,topy)
        # benches for the substitutes
        for a,b in((40.3,46.0),(59.1,65.3)): m.box(a,b,2.15,2.27,.1,1.5,'concrete_smooth~C9A78E',bevel=.02); m.box(a,b,-.1,2.15,.16,.24,BL); [m.box(x-.04,x+.04,0,2.15,1.36,1.44,'metal_paint#white') for x in(a+.1,(a+b)/2,b-.1)]; m.box(a+.3,b-.3,.40,.46,.45,.85,'wood_paint#blue'); m.box(a+.3,b-.3,0,.40,.62,.68,'metal_paint#dgrey')
        pts=[(x,yA,-6.1) for x in(10,24,40,54,68,82,95)]; w=[m.pt(p)[0] for p in pts]
        for k,p in enumerate(w): B.np(f'pasillo{k}',*p,'path',links=[f'pasillo{k+1}'] if k<6 else ['vomitorio5'])
        for k,(a,b) in enumerate(vom): q=m.pt(((a+b)/2,yA,-6.2))[0]; r=m.pt(((a+b)/2,y1,-15.6))[0]; B.np(f'vomitorio{k}',*q,'path',links=[f'puerta{k}',f'pasillo{min(6,k+1)}']); B.np(f'puerta{k}',*r,'path',links=['plaza'])
        for k,(x,t,y) in enumerate(((24,2.5,1.35+R1*3),(37,2.5,1.35+R1*3),(52,1.9,1.35+R1*2),(66,12.2,yU+6*ru),(38,12.2,yU+6*ru),(80,14.,yU+8*ru))): q=m.pt((x,y,-t))[0]; B.np(f'tribuna{k}',*q,'sit',yaw=-PI/2)
def cabin(B,m,topy):
    x0,x1=41.,66.2; y=topy+.15; m.extrude((x0,-22.1,x1,-17.7),y-.35,y,WH,bot=WH); m.box(x0,x1,y-.75,y+.72,-22.35,-22.1,BL,bevel=.03)
    for x in(x0,x1-.2): m.box(x,x+.2,y,y+2.55,-22.1,-17.7,WH)
    m.box(x0,x1,y,y+.95,-17.9,-17.7,WH); m.box(x0,x1,y+.72,y+1.05,-22.2,-22.0,WH)
    for k in range(13): x=x0+.2+(x1-x0-.4)*k/12; m.box(x-.06,x+.06,y+.72,y+2.5,-22.16,-22.04,WH); m.box(x-.05,x+.05,y+.95,y+2.5,-17.86,-17.74,'metal_paint#dgrey')
    m.panel((x0+.2,y+1.05,x1-.2,y+1.95),'glass_win',-22.12,back=True); m.panel((x0+.2,y+.95,x1-.2,y+2.5),'glass_dark',-17.80); m.box(x0,x1,y+1.95,y+2.55,-22.25,-22.0,BL)
    pr=[(17.2,y+2.55),(17.2,y+2.75),(20.4,y+2.95)]+[(20.4+2.1*math.sin(t),y+1.75+1.2*math.cos(t)) for t in np.linspace(.2,1.45,7)]+[(22.35,y+1.85),(20.4,y+2.55)]
    with m.at(x0-.3,0,0,yaw=PI/2): m.prism(pr,0,x1-x0+.6,LB,back=LB,smooth=40)
    with m.face((x1,-22.35),(x0,-22.35)): text3d(m,'COMPLEJO DEPORTIVO NIÑO HÉROE MANUEL BONILLA','Poppins-SemiBold.ttf' if False else 'ArchivoBlack-Regular.ttf' if False else FONT,(x1-x0)/2,y-.25,.62,.05,'plaster#white',track=.12,maxw=x1-x0-2)
    c=m.pt(((x0+x1)/2,y+2.2,-19.6))[0]; B.light(*c,1500,(1,.9,.72),9)
import glob
FONT=os.path.basename(sorted(glob.glob(sites.wf.path('assets_src/landmarks/fonts/*Archivo*')))[0]).rsplit('.',1)[0]
def coliseum(B,g1):
    m=B.m; cx,cz=court.CENTRE; y0=g1(cx,cz)-.05; r=court.R; e=court.HALF; n=court.N; E=9.4
    with m.at(cx,y0,cz):
        ring=court.ring()
        N=len(ring)
        for k in range(N):
            a,b=ring[k],ring[(k+1)%N]; L=math.dist(a,b)
            if L>10: continue                                                                     # long sides are closed by the end blocks
            # The ring runs counterclockwise. Orient the facade to the plaza.
            with m.face(b,a):
                door=k%4==1; ops=[W_(L/2,L-1.1,5.55,8.35,nx=6,ny=3,sill=False,surround=False,fw=.05,gl='glass_frost')]+([W_(L/2,2.4,.05,2.7,nx=2,ny=1,gl='metal_paint#2C5FB3',sill=False,surround=False)] if door else [W_(L/2,1.6,3.0,3.9,nx=3,ny=1,surround=False)] if k%2==0 else [])
                facade(m,L,E,WH,ops,-.68,t=.3,depth=.16,frame='metal_paint#white',lit=0.,mi=B.i,mat_in=WH); m.box(0,L,-.5,.9,0,.04,BL) if not door else [m.box(p,q,-.5,.9,0,.04,BL) for p,q in((0,L/2-1.25),(L/2+1.25,L))]
                m.box(0,L,4.35,4.95,0,.10,BL); m.box(-.32,.32,-.5,E+.2,-.1,.62,BL,bevel=.04); m.box(0,L,E-.55,E,0,.25,BL)
                m.box(0,L,4.35,4.95,-.36,-.27,BL,solid=False)
                m.box(-.25,.25,-.5,E,-.62,-.25,BL,bevel=.026)
                with B.i.at(M=m.M):
                    court.kickplate(B.i,L,door)
        with m.solid('metal'):
            for s in(1,-1):
                pr=[(r+1.05,E-.12),(r+1.05,E+.10)]+[((r+1.0)*(1-u),E+.12+3.7*(1-(1-u)**1.75)) for u in(.12,.28,.46,.64,.82,.94,1.)]; a0=0 if s>0 else PI
                with m.at(s*e,0,0): 
                    m.lathe(pr,44,ROOF,a0,a0+PI,smooth=60,uref=r*.75)
                    with m.nosolid(),m.lod(MID):
                        for k in range(n+1): t=a0+PI*k/n; m.tube([(q[0]*math.sin(t),q[1]+.05,q[0]*math.cos(t)) for q in pr[1:-1]],.05,'metal_paint~3F78A3',n=4,cap=False)
                        for f in(2,4): m.lathe([(pr[f][0]+.12,pr[f][1]-.02),(pr[f][0]+.12,pr[f][1]+.05),(pr[f][0]-.10,pr[f][1]+.09)],44,'metal_paint~3F78A3',a0,a0+PI)
                m.lathe_=0
            # raised arched bays across the short axis
            def arc(z,ye,yc,n=18): R=((z*z)+(yc-ye)**2)/(2*(yc-ye)); a=math.asin(z/R); return [(R*math.sin(t),yc-R+R*math.cos(t)) for t in np.linspace(-a,a,n)]
            for hw,z,ye,yc,mt in((10.9,23.1,E+.35,13.95,ROOF2),(5.7,25.0,E+1.0,15.35,ROOF)):
                o=arc(z,ye,yc); P=Polygon([(u,v) for u,v in o]+[(u*.985,v-1.25) for u,v in o[::-1]])
                with m.at(-hw,0,0,yaw=PI/2): m.prism([(-u,v) for u,v in P.exterior.coords[:-1]],0,2*hw,mt,front='metal_paint~2B4F78',back='metal_paint~2B4F78',smooth=30)
                G=np.array([[(x,v+.02,u) for x in(-hw,hw)] for u,v in o]); 
        for s in(1,-1):
            for hw,z0,z1,y1,H in((10.9,19.6,22.9,4.4,E+.3),(5.7,22.9,24.8,4.4,E+.95)):
                P=sbox(-hw,min(s*z0,s*z1),hw,max(s*z0,s*z1)); m.extrude(P,y1,H,WH,bot=WH); m.extrude(P.buffer(.10,join_style=2),y1-.1,y1+.55,BL,bot=BL); m.extrude(P.buffer(.10,join_style=2),H-.7,H,BL,bot=BL)
            for x in(-10.7,-5.5,5.5,10.7): z=s*(24.4 if abs(x)<6 else 22.6); m.box(x-.35,x+.35,-.5,4.5,z-.35,z+.35,BL,bevel=.04)
            for x in(-10.7,-5.5,5.5,10.7):
                z=s*(24.4 if abs(x)<6 else 22.6)
                with m.at(x,0,z,yaw=PI/2 if s<0 else -PI/2): m.prism([(0,2.6),(0,4.5),(-2.4,4.5)] if s<0 else [(0,2.6),(0,4.5),(-2.4,4.5)],-.18,.18,BL,back=BL)
            a,b=((-10.8,s*20.2),(10.8,s*20.2)) if s>0 else ((10.8,s*20.2),(-10.8,s*20.2))
            a,b=(b,a) if (b[0]-a[0])*s<0 else (a,b)
            with m.face(a,b):
                court.entrance(B,m,s)
            a,b=((-5.7,s*24.8),(5.7,s*24.8)) if s>0 else ((5.7,s*24.8),(-5.7,s*24.8))
            with m.face(a,b):
                L=11.4; m.panel((1.2,5.3,L-1.2,E-.1),'glass_win',.012); [m.box(x-.05,x+.05,5.3,E-.1,0,.08,'metal_paint#white',solid=False) for x in np.linspace(1.2,L-1.2,8)]; [m.box(1.2,L-1.2,y-.04,y+.04,0,.08,'metal_paint#white',solid=False) for y in(5.3,6.7,8.0,E-.1)]
                text3d(m,'COLISEO',FONT,L/2,4.52,.34,.05,'plaster#white',z=.10,track=.2)
        for s in(1,-1): c=m.pt((0,4.0,s*22.6))[0]; B.light(*c,2600,(1,.92,.78),12); m.box(-1.2,1.2,4.22,4.29,s*22.6-.12,s*22.6+.12,'em_soft',solid=False)
        court.interior(B,m,y0)
def block(B,m,P,y0,H,base=BL,ops=None,mat=WH,roof='w:roof_concrete_dusty~CFC4B2',lit=.15,seed=3,par=.55):
    """plain building volume with windows per edge: ops(k, L) -> openings"""
    r=ring_xz(shp(P))
    for k,(a,b,L) in enumerate(edges(r)):
        with m.face(a,b,y0): facade(m,L,H+par,mat,ops(k,L) if ops else [],-.6,t=.2,depth=.14,frame='metal_paint#white',lit=lit,seed=seed+k,surround=False) if False else facade(m,L,H+par,mat,ops(k,L) if ops else [],-.6,t=.2,depth=.14,frame='metal_paint#white',lit=lit,seed=seed+k); m.box(0,L,-.6,.45,0,.025,base) if base and not any(o['y0']<.4 for o in(ops(k,L) if ops else [])) else None
    m.floor(shp(P).buffer(-.18,join_style=2),y0+H,roof,grid=3.); q=shp(P); m.extrude(q.buffer(.05,join_style=2).difference(q.buffer(-.22,join_style=2)),y0+H+par-.09,y0+H+par,'concrete_worn')
    return y0+H
def win(L,y0,y1,w=1.4,every=2.3,mg=.8,**k):
    n=max(0,int((L-2*mg+every-w)//every)); s=(L-(n*every-(every-w)))/2; return [W_(s+w/2+every*j,w,y0,y1,nx=2,ny=1,surround=False,**k) for j in range(n)]
def admin(B,g1):
    m=B.m; x,z=W((-2569,-1190))[0]; y=g1(x,z); P=W((-2574.1,-1195.2),(-2568.7,-1198.2),(-2563.4,-1194.2),(-2563.4,-1182),(-2568.7,-1177),(-2574.1,-1182.4))
    block(B,m,P,y,6.9,ops=lambda k,L:win(L,1.1,2.3)+win(L,4.4,5.8)+([W_(L/2,1.6,.05,2.4,nx=2,ny=1,gl='glass_dark',surround=False,sill=False)] if False else [])); B.prop('ac_roof',x+2,y+6.9,z+4,.4); B.prop('ac_roof',x+3.5,y+6.9,z+7,.4); B.prop('water_tank_black' if False else 'vent_turbine',x-1,y+6.9,z-2,0)
    block(B,m,W((-2569.9,-1198.0),(-2564.4,-1203.4),(-2559.4,-1200.8),(-2563.2,-1194.6)),y,6.4,ops=lambda k,L:win(L,4.3,5.6),seed=9)
    block(B,m,W((-2567.4,-1177.6),(-2563.0,-1181.8),(-2559.9,-1175.0),(-2562.6,-1172.2)),y,3.2,ops=lambda k,L:win(L,1.0,2.3),seed=14,roof='tile_beige~B08573')
    # terrace wall + open stair with two tall blades towards the plaza
    a=W((-2560.6,-1203.0))[0]
    with m.at(a[0],y,a[1],yaw=PI/2+.75):
        m.stairs(3.0,20,.17,.30,'plaster_worn~DDB95A',side=WH); m.box(-1.5,1.5,3.2,3.4,-8.6,-6.0,WH)
        for s in(-1,1): railing(m,[(s*1.45,0,0),(s*1.45,3.4,-6.0)],1.0,1.4,rails=(.33,.66),mat='metal_paint#2C5FB3')
        for s,h in((-1,10.5),(1,9.4)):
            with m.at(s*2.15,0,-.4+.6*s): m.prism([(-.75,-.4),(.75,-.4),(.18,h),(-.30,h-.5)],-.14,.14,WH,back=WH,bevel=.02)
    B.np('admin',*[*(lambda q:(q[0],y,q[1]))(W((-2560.6,-1188))[0])],'entrance',yaw=-PI/2,links=['parking'])
def avenue(B,g1):
    """boundary along the avenue: thick wall with fan-shaped ticket canopies, gatehouse"""
    m=B.m; A,Z=W((-2542.0,-1260.2),(-2509.4,-1227.9)); wallp(B,[A,Z],3.1,1.35,WH,cap='concrete_worn',st=4.5,base=(.6,BL)); d=np.subtract(Z,A); L=np.hypot(*d); d=d/L; n=np.array([d[1],-d[0]])                # n points to the avenue
    for k in range(8):
        s=5.2+k*4.72; c=np.array(A)+d*s+n*.68; y=g1(*c); a=math.atan2(n[0],n[1])
        with m.at(c[0],y+2.55,c[1],yaw=a):
            with m.nosolid():
                m.floor([(1.75*math.sin(t),1.75*math.cos(t)) for t in np.linspace(-PI/2,PI/2,15)],.10,'glass_poly'); m.lathe([(1.70,.02),(1.78,.02),(1.78,.10),(1.70,.10)],14,'metal_paint#2C5FB3',-PI/2,PI/2)
                for t in np.linspace(-PI/2,PI/2,7): m.tube([(0,.35,0),(1.74*math.sin(t),.08,1.74*math.cos(t))],.018,'metal_paint#2C5FB3',n=5)
            m.box(-.75,.75,-1.55,-.35,.0,.04,'glass_win'); m.box(-.85,.85,-1.66,-1.55,.0,.28,'concrete_smooth'); m.box(-.82,.82,-.35,-.25,0,.08,BL)
        if k%2==0: B.light(c[0]+n[0]*.8,y+2.5,c[1]+n[1]*.8,700,(1,.88,.66),6)
    x,z=W((-2498,-1219.5))[0]; y=g1(x,z); P=W((-2509.7,-1227.4),(-2506.0,-1230.2),(-2489.6,-1212.9),(-2493.3,-1209.7)); block(B,m,P,y,3.3,ops=lambda k,L:win(L,1.0,2.1) if L>10 else [],seed=21); block(B,m,W((-2509.6,-1227.2),(-2507.0,-1229.8),(-2504.2,-1227.2),(-2506.8,-1224.6)),y+3.3,2.6,base=None,ops=lambda k,L:win(L,.9,1.9,w=1.0),seed=25)
    block(B,m,W((-2493.6,-1209.8),(-2490.2,-1207.0),(-2488.9,-1203.2),(-2492.0,-1202.2),(-2494.6,-1207.4)),y,2.7,seed=30)
def minipitch(B,g1):
    m=B.m; R=W((-2515.0,-1153.3),(-2494.0,-1152.2),(-2496.0,-1109.9),(-2516.8,-1110.9)); O,Q,S,T_=map(np.array,R); P=lambda u,v:tuple(O*(1-u)*(1-v)+Q*u*(1-v)+S*u*v+T_*(1-u)*v)
    line(B,R,.10,off=.014,closed=True); line(B,[P(0,.5),P(1,.5)],.10,off=.014)
    c=P(.5,.5); line(B,circle(*c,3.,28),.08,off=.014,closed=True)
    for v0,v1 in((0,.176),(1,.824)): line(B,[P(.17,v0),P(.17,v1),P(.83,v1),P(.83,v0)],.10,off=.014)
    for v,yw in((0,0),(1,PI)): x,z=P(.5,v); B.prop('goal_futsal',x,g1(x,z),z,yw+.05,scale=1.25)
    F=W((-2515.7,-1154.5),(-2492.8,-1153.9),(-2495.1,-1108.4),(-2517.8,-1109.4)); net(B,F,6.5,closed=True,every=6.); fence(B,[F[0],F[1]],1.1,3.,mesh='mesh_grille',mat='metal_paint#2C5FB3'); fence(B,[F[2],F[3]],1.1,3.,mat='metal_paint#2C5FB3')
    # east terrace: five concrete steps against the boundary wall; west: three rows of coloured shells
    a,b=W((-2495.0,-1109.2),(-2492.9,-1150.6)); L=math.dist(a,b); y=g1(*a)
    with m.face(a,b,y): tier(m,sbox(0,-3.1,L,0),.0,5,.62,.40,.38,'concrete_worn~C2BBAE',low=lambda k:-.6,edge=None)
    a,b=W((-2516.3,-1151.6),(-2517.9,-1112.9)); L=math.dist(a,b); y=g1(*a)
    with m.face(b,a,y): pass
    with m.face(a,b,y):
        tier(m,sbox(0,0,L,.01),0,1,.1,.1,.1,CON) if False else None
    d=np.subtract(b,a)/L; n=np.array([-d[1],d[0]])                                                       # towards the car park (west)
    M=np.eye(4); M[:3,0]=-d[0],0,-d[1]; M[:3,2]=-n[0],0,-n[1]; M[:3,3]=b[0],y,b[1]
    with m.at(M=M):                                                                                   # X from south to north, Z towards the pitch
        tier(m,sbox(0,-2.1,L,0),.0,3,.70,.45,.36,'concrete_worn~B8B2A6',low=lambda k:-.6); seat=Mesh('s'); seat.box(-.21,.21,.30,.35,-.20,.20,'plastic_white',bevel=.015); seat.box(-.21,.21,.35,.66,-.21,-.17,'plastic_white',bevel=.015); seat.box(-.03,.03,0,.30,-.05,.05,'steel_dark')
        cols=[C(c)/np.array([.72,.72,.70]) for c in('B9323A','EDEAE2','2F5FA8')]; Ms,tt=[],[]
        for k in range(3):
            for j in range(int(L/.5)-1): Ms.append(T(.5+j*.5,.45+k*.36,-.35-k*.70)); tt.append(cols[(j//5+k)%3])
        with m.lod(MID): m.inst(seat,Ms,np.array(tt),solid=False)
        railing(m,[(0,.45+.72,-2.05),(L,.45+.72,-2.05)],1.0,2.2,rails=(.33,.66),mat='metal_paint#2C5FB3')
        for x0,x1 in((-3.2,-.05),(L+.05,L+3.3)): m.box(x0,x1,-.4,.45,-2.1,-1.2,'plaster_worn~DDAE3A'); m.box(x0,x1,-.4,.25,-1.2,-.6,'plaster_worn~DDAE3A')
        for k,x in enumerate((6,14,22,31)): q=m.pt((x,.81,-1.05))[0]; B.np(f'grada{k}',*q,'sit',yaw=PI/2)
def sheds(B,g1):
    m=B.m; x,z=W((-2619,-1190))[0]; y=g1(x,z)
    TX='w:awning_canvas~F2F2EE'
    # the white marquee of the 2022 aerial stood on the pitch only from about Oct 2021 to Mar 2022 (Sentinel-2: absent 31 Mar 2021, bright 15 Jan - 4 Feb 2022, gone 5 Apr 2022): left out; gravel and lawn run on underneath
    b1=g1(*W((-2619,-1337))[0]); block(B,m,W((-2623.5,-1334.6),(-2613.6,-1333.6),(-2613.0,-1339.0),(-2618.6,-1341.8),(-2621.9,-1340.4)),b1,2.9,ops=lambda k,L:win(L,1.0,2.0),seed=40); b2=g1(*W((-2650,-1333))[0]); block(B,m,W((-2648.8,-1337.2),(-2644.5,-1334.2),(-2647.0,-1330.6),(-2651.2,-1333.6)),b2,2.8,seed=44)
    b3=g1(*W((-2550,-1122))[0]); block(B,m,W((-2558.0-.4,-1126.8),(-2552.6,-1130.4),(-2548.6,-1125.9),(-2553.6,-1121.7)),b3,3.0,ops=lambda k,L:win(L,1.0,2.0),seed=50); block(B,m,W((-2546.8,-1109.7),(-2542.4,-1113.4),(-2539.8,-1110.2),(-2543.8,-1105.9)),b3,2.8,ops=lambda k,L:win(L,1.0,2.0),seed=54)
    a,b=W((-2552.6,-1121.9),(-2543.6,-1110.9)); d=np.subtract(b,a); L=np.hypot(*d)
    with m.face(a,b,b3),m.solid('metal'): m.quad((0,2.5,-.2),(L,2.5,-.2),(L,2.9,-4.4),(0,2.9,-4.4),'corrugated~9AA3A8'); m.quad((L,2.46,-.2),(0,2.46,-.2),(0,2.86,-4.4),(L,2.86,-4.4),'corrugated~7E868A'); [m.box(x-.05,x+.05,-.3,2.5,-.35,-.25,'metal_paint#dgrey') for x in np.linspace(.3,L-.3,5)]
    # sentry box and marquee of the car park
    x,z=W((-2538.2,-1157.6))[0]; y=g1(x,z)
    with m.nosolid(): m.quad((x-1.5,y+2.5,z+1.5),(x+1.5,y+2.5,z+1.5),(x,y+3.6,z),(x,y+3.6,z),TX); m.quad((x+1.5,y+2.5,z+1.5),(x+1.5,y+2.5,z-1.5),(x,y+3.6,z),(x,y+3.6,z),TX); m.quad((x+1.5,y+2.5,z-1.5),(x-1.5,y+2.5,z-1.5),(x,y+3.6,z),(x,y+3.6,z),TX); m.quad((x-1.5,y+2.5,z-1.5),(x-1.5,y+2.5,z+1.5),(x,y+3.6,z),(x,y+3.6,z),TX)
    [m.cyl(x+i*1.45,z+j*1.45,.025,y-.1,y+2.5,'metal_paint#white',n=6) for i in(-1,1) for j in(-1,1)]
def nav(B,g1):
    def N(id,x,z,kind='path',yaw=None,links=()): p=W((x,z))[0]; B.np(id,p[0],g1(*p),p[1],kind,yaw,links)
    N('plaza',-2519,-1225,links=['courts','gate_av','coliseo_n']); N('courts',-2539.4,-1231,links=['plaza']); N('gate_av',-2544.2,-1262.4,'entrance',links=['plaza']); N('parking',-2533,-1156,links=['gate_s']); N('gate_s',-2519,-1097.5,'entrance',links=['parking']); N('field_gate',-2580.4,-1186,links=['parking','track0'])
    T=[(-2583.5,-1200),(-2583.5,-1245),(-2583.5,-1290.6),(-2594.8,-1318.1),(-2622.3,-1329.4),(-2649.8,-1318.1),(-2661.0,-1290.6),(-2661.0,-1245),(-2661.0,-1200),(-2649.8,-1172.6),(-2622.3,-1166),(-2594.8,-1172.6)]
    for k,(x,z) in enumerate(T): N(f'track{k}',x,z,'jog',links=[f'track{(k+1)%12}'])
    for k,(x,z) in enumerate(((-2622,-1262),(-2610,-1240),(-2634,-1230),(-2618,-1285))): N(f'field{k}',x,z,'sport',yaw=k*1.4)
    for k,(x,z) in enumerate(((-2504,-1131),(-2509,-1120),(-2500,-1143),(-2548,-1229),(-2531.5,-1223))): N(f'game{k}',x,z,'sport',yaw=k*1.1)
def cams(B,g1):
    c=lambda n,e,a,f=60:B.cam(n,(e[0]+2600,g1(e[0]+2600,e[1]+1230)+e[2],e[1]+1230),(a[0]+2600,g1(a[0]+2600,a[1]+1230)+a[2],a[1]+1230),f)
    c('aerial',(-2660,-1150,75),(-2565,-1235,0),58); c('stand',(-2606,-1262,1.7),(-2570,-1236,6),68); c('rear',(-2521,-1217,1.8),(-2560,-1246,6),70); c('coliseo',(-2536,-1141,1.8),(-2526,-1180,6),66); c('plaza',(-2546,-1256,1.8),(-2526,-1200,6),68); c('pitch',(-2513,-1106,3.2),(-2505,-1140,.5),66); c('track',(-2584,-1318,1.7),(-2582,-1240,3),64); c('seats',(-2569,-1262,8.6),(-2590,-1225,0),70); c('avenue',(-2512,-1252,1.7),(-2530,-1236,1.5),64); c('top',(-2560,-1200,48),(-2538,-1205,0),62)
if __name__=='__main__': build().finish(rays=30,dist=6.,lods=((1,None),(2,(.45,.03)),(4,(.16,.25))),maxd=(70,220,None),dirt=.8)
