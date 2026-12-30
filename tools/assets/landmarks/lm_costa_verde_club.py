"""Surf beach and beach club below the cliffs, laid out from the 2022 aerial survey: round plaza with the footbridge stair, red-paved beach front with board stands,
surf school shack, cevicheria under the stair, breakwater head with an (original) bronze; between the carriageways the club: hip-roofed club house, two pools, courts, terraces."""
from yard import *; from stalls import canopy,fab,C
W=lambda *q:[(x+846.,z-800.) for x,z in q]
P_=lambda *q:Polygon(W(*q))
Y=4.42; T1=7.20; TC=6.95; T2=6.35; CON='w:lot_concrete~C9C3B8'; RED='pavers~C7A8A0'; WALL='concrete_worn~A39D92'; WHT='plaster#F0EEE6'; TER='concrete_smooth~E6E5E1'; BLUE='metal_paint~7FA8C6'; ORA='terracotta~CF9068'
U=np.array([.784,-.621]); V=np.array([.621,.784]); A0=np.array([14.3,-2.2])
uv=lambda u,v:tuple(A0+U*u+V*v); uvb=lambda u0,v0,u1,v1:Polygon([uv(u0,v0),uv(u1,v0),uv(u1,v1),uv(u0,v1)])
YU=math.atan2(-U[1],U[0])                                                       # yaw that turns local +X into U (local +Z = V)
EDGE=W((-869.75,828.25),(-864.5,832.5),(-858.5,838.3),(-851.9,843.8),(-845.8,850.4),(-839.2,856.4),(-832,861.4),(-826,865.5),(-822.2,869),(-817.2,872.6),(-814.5,874.6),(-804,881.6),(-799,885.6),(-793,889.4),(-785.9,894.4),(-780,899.6))
INN=W((-862.6,826.2),(-856,831.7),(-848.8,841),(-844.2,846),(-835.9,853.7),(-832.6,856.4),(-826,861.4),(-819.4,865.2),(-812.8,869.6),(-809.5,872.4),(-800.2,878.4),(-793,883.4),(-788.6,886.7),(-780,893.4))
APR=P_((-872.75,798),(-874.5,800),(-876,799.75),(-878,800.75),(-880,802.1),(-881.5,803.4),(-882.75,804.6),(-884.5,805.75),(-887,807.1),(-888.75,807.6),(-890.5,808.4),(-891.6,809.75),(-891.9,811.25),(-891,812.6),(-889,813.6),(-887,814),(-885.5,813.6),(-884.5,813),(-882,815.25),(-877,820.25),(-872,825),(-869.75,828.25),(-862.6,826.2),(-860,822),(-862.5,816),(-864.5,811),(-866,807),(-867,804.5),(-869.4,802.1),(-869.9,800))
PN=P_((-880.6,775.25),(-878.25,779.25),(-875.75,783.5),(-873.85,788),(-874.5,794.75),(-872.35,795.6),(-872.35,799.3),(-872.75,798),(-874.5,800),(-869.9,800),(-868,794.5),(-867,786),(-872.75,779),(-874.75,775.5),(-880,773)).buffer(0)
RMP=P_((-880.6,775.4),(-878.35,779.3),(-875.85,783.6),(-873.95,788),(-874.6,794.7),(-878,793.6),(-879.2,791),(-880.8,779))
DKW=P_((-878.25,793.4),(-872.35,795.6),(-872.35,799.25),(-873.5,799.9),(-880.25,797.25))
CC=W((-873.6,808.1))[0]
def build():
    B=LM('costa_verde_club',y0=0,lift=0); m=B.m; g=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0])
    front=Polygon(EDGE+INN[::-1]).buffer(0); lot=P_((-866.4,785.6),(-858,797.6),(-849.6,808.6),(-846,812.6),(-840,821),(-825,841),(-805,866),(-793,880),(-780.6,892.4),(-780,893.4)); lot=Polygon(list(lot.exterior.coords)[:-1]+INN[::-1]+W((-862.6,826.2),(-860,822),(-862.5,816),(-864.5,811),(-866,807),(-867,804.5),(-869.4,802.1),(-869.9,800),(-868,794.5),(-867,786))).buffer(0)
    for P in(front,APR,PN,RMP,DKW): B.cut(P.buffer(-.03))
    B.cut(lot,'flat',Y); 
    if B.cuts: B.cuts[-1]['surface']='dirt'
    plaza(B,g,front); bridge(B,g); shacks(B,g,front); club(B,g); club2(B,g); nav(B,g); cams(B,g); B.sun=[52,60]
    B.notes='Everything measured on the 2022 aerial photo. The footbridge (deck puente_makaha of the ground data) is part of this model: 13.2 m over the upper, 10.2 m over the lower carriageway. The buildings have no verified public name: signs are generic, the bronze is an own design.'
    return B
def slab(B,P,y,mat,uvrot=0.,wall=WALL,deep=1.6,cap=None,m=None,grid=2.5):
    """level paving with its own edge down into the ground"""
    m=m or B.m
    for p in polys(shp(P)):
        m.floor(p,y,mat,grid=grid,uvrot=uvrot)
        for r in[p.exterior]+list(p.interiors):
            for a,b,L in edges(ring_xz(Polygon(r))):
                lo=min(float(B.gh(np.array([a[0]]),np.array([a[1]]))[0]),float(B.gh(np.array([b[0]]),np.array([b[1]]))[0]),y)-deep
                m.quad((a[0],lo,a[1]),(b[0],lo,b[1]),(b[0],y,b[1]),(a[0],y,a[1]),wall,nu=max(1,int(L/2.5)))
def plaza(B,g,front):
    m=B.m; a=math.atan2(-.64,.77)
    with m.solid('stone'):
        slab(B,front,Y,RED,a); slab(B,APR.difference(Point(*CC).buffer(5.6)),Y-.02,CON,.4); slab(B,PN,Y-.01,RED,1.1)
        # low kerb wall towards the beach
        for q in(EDGE[1:8],EDGE[9:11],EDGE[12:]): m.sweep([(-.11,-.3),(-.11,.20),(.11,.20),(.11,-.3)],[(x,Y,z) for x,z in q],WALL,smooth=20,solid=True)
        m.sweep([(-.06,-.2),(-.06,.06),(.06,.06),(.06,-.2)],[(x,Y,z) for x,z in INN],'w:kerb_concrete',smooth=20)
        for q in(W((-872.6,798.3),(-874.5,800),(-876,799.75),(-878,800.75),(-880,802.1),(-881.5,803.4),(-882.75,804.6),(-884.5,805.75),(-887,807.1),(-888.75,807.6),(-890.5,808.4),(-891.6,809.75),(-891.9,811.25),(-891,812.6),(-889,813.6),(-887,814),(-885.6,813.6)),W((-882,815.25),(-877,820.25),(-872,825),(-869.75,828.25))): m.sweep([(-.10,-.3),(-.10,.16),(.10,.16),(.10,-.3)],[(x,Y,z) for x,z in q],WALL,smooth=20,solid=True)
        # The breakwater path reaches the sand through the 3.36 m opening
        # in the apron kerb. Continue down the retaining face to the beach.
        top = np.array(W((-883.25,814.125))[0])
        foot = top + np.array([-2.25,2.5]) * (5.5 / math.hypot(2.25,2.5))
        flight(m, foot, top, 2.8, g(*foot)-.06, Y-.02, 'concrete_worn',
               side=WALL, n=18, rail=dict(h=1., every=1.6, rails=(.40,.72),
                   mat='metal_paint#B0302E', post=.03, top=.03))
        # beach ramp with red rail, boardwalk steps
        q=np.array(RMP.exterior.coords)[:-1]; m.floor(RMP,lambda x,z:Y-.02-np.clip((z+24.6)/18.2,0,1)*1.75,CON,grid=1.5)
        railing(m,[(x,Y,z) for x,z in W((-880.5,775.3),(-878.25,779.25),(-875.75,783.5),(-873.85,788),(-874.45,794.7))],1.0,2.2,rails=(.33,.66),mat='metal_paint#B0302E',post=.03,topmat='metal_paint#B0302E',top=.03)
        m.sweep([(-.1,-2.2),(-.1,0),(.1,0),(.1,-2.2)],[(x,Y,z) for x,z in W((-880.5,775.3),(-878.25,779.25),(-875.75,783.5),(-873.85,788),(-874.45,794.7))],WALL,solid=True)
    with m.solid('wood'): p0,p1=W((-879.1,795.4))[0],W((-872.6,797.7))[0]; flight(m,p0,p1,3.9,2.55,Y,'w:wood_planks_weathered~A79C8C',n=7,side='w:wood_planks_weathered')
    # lower paved ledge with painted parapet
    led=P_((-816.1,876.4),(-805.7,884.0),(-804.3,882.2),(-814.4,874.8)); slab(B,led,Y-.75,RED,a)
    q=W((-816.1,876.4),(-805.7,884.0)); L=math.dist(*q)
    with m.solid('stone'),m.face(q[0],q[1],Y-.75):
        m.box(0,L,-1.4,.55,-.24,-.02,WALL)
        for k in range(18): x=k*L/18; m.box(x+.01,x+L/18-.01,-.5,.54,-.02,.0,('plaster#C8452F','plaster#E8E2D4','plaster#D9742C')[k%3])
    with m.solid('stone'): [flight(m,p,q_,1.6,Y-.75-.62,Y,'concrete_worn',n=4) for p,q_ in((W((-820.7,872.1))[0],W((-819.7,870.7))[0]),)]; flight(m,W((-849.9,848.2))[0],W((-848.3,846.6))[0],2.2,g(*W((-849.9,848.2))[0])-.05,Y,'concrete_worn')
    # round plaza: raised paving in wedges, three steps to the stair landing, ramp ring on the seaward side
    x,z=CC; yr=Y+.30; cols=('8F8C86','B7AD9C','A49E94','C5B9A4','7E7F80','B1A48F')
    with m.solid('stone'),m.at(x,0,z):
        m.lathe([(5.6,-.6),(5.6,yr)],64,WALL,solid=True); rs=np.random.RandomState(4)
        for k in range(24):
            a0,a1=k*PI/12+.02,(k+1)*PI/12-.02
            for j,(r0,r1) in enumerate(((2.62,3.9),(3.94,5.0),(5.04,5.58))): m.floor(Polygon([(r*math.sin(t),r*math.cos(t)) for r,ts in((r1,np.linspace(a0,a1,5)),(r0,np.linspace(a1,a0,5))) for t in ts]),yr,'w:sidewalk_slab_old~'+cols[rs.randint(6)],uvrot=(a0+a1)/2)
        m.floor(Point(0,0).buffer(5.6).difference(Point(0,0).buffer(2.6)),yr-.008,'w:sidewalk_slab~D2CDC2',solid=False)
        for k,(r,yy) in enumerate(((2.6,.15),(2.2,.30),(1.8,.45))): m.lathe([(r,yr+yy-.15),(r,yr+yy),(r-.45 if k<2 else 0,yr+yy)],40,'concrete_smooth~B9B4A9' if k<2 else 'w:sidewalk_slab~6F6E6C',solid=True)
        # ramp ring with yellow edges (W and N side)
        def rr(r0,r1,t0,t1,f,mat,n=22):
            t=np.linspace(t0,t1,n); G=np.stack([np.column_stack([r*np.sin(t),[f(v) for v in np.linspace(0,1,n)],r*np.cos(t)]) for r in(r1,r0)]); m.loft(G,mat,solid=True); pq=m.parts[-1]
            if pq['n'][:,1].mean()<0: pq['n']*=-1; pq['i']=pq['i'][:,[0,2,1]]
        rr(5.6,7.4,-2.9,-2.05,lambda v:Y+.01+.29*v,CON); rr(5.6,7.4,-2.05,-1.6,lambda v:Y+.30,'w:sidewalk_slab_old~A8A196',8); rr(5.6,7.4,-1.6,-.2,lambda v:Y+.30-.29*v,CON)
        with m.nosolid(): [rr(r,r+.10,-2.9,-.2,lambda v:Y+.018+(.29*min(1,v*2.7/.85) if v*2.7<1.3 else .29*max(0,1-(v*2.7-1.3)/1.4)),'plaster#E3B23C',40) for r in(5.66,7.28)]
        m.lathe([(7.4,-.6),(7.4,Y+.0)],40,WALL,a0=-2.9,a1=-.2,solid=True)
    # gravel beds, benches, lamps
    bed=P_((-869.4,802.1),(-867,804.5),(-866,807),(-866.1,809.2),(-868.0,809.0),(-868.1,806.5),(-869.4,804.1),(-870.6,803.0)); m.floor(bed,Y+.02,'w:gravel~CDBFA6',grid=2.); bed2=P_((-877.4,814.2),(-875.6,815.4),(-873.4,815.9),(-871,815.2),(-869.4,814),(-870.4,812.6),(-873.4,814.4),(-876.4,813.4)); m.floor(bed2,Y+.02,'w:gravel~CDBFA6',grid=2.)
    for bx,bz in((-870,804.5),(-868.75,806.1),(-868.2,808.1),(-875.1,813.6),(-873.1,813.8),(-871,813.3)): p=W((bx,bz))[0]; B.prop('bench_wood',p[0],yr if math.dist(p,CC)<5.6 else Y,p[1],math.atan2(x-p[0],z-p[1]))
    for sp,bx,bz,s in(('agave',-869,803.4,.7),('shrub_b',-867.9,802.6,.8),('agave',-867.9,805.4,.7),('shrub_a',-867.1,807.0,.9),('geranium_bed',-867.1,803.4,.6),('agave',-873,815,.6),('shrub_b',-875.4,814.9,.5),('agave',-870.6,814.4,.5)): p=W((bx,bz))[0]; B.plant(sp,p[0],p[1],Y+.02,None,s)
    for bx,bz in((-870.9,803.9),(-876.25,813.25),(-880.6,800.9),(-884,807)): p=W((bx,bz))[0]; B.prop('street_lamp_park',p[0],Y if bx<-880 else yr,p[1],0)
    for bx,bz,yw in((-886.4,812.9,.4),(-866.6,797.5,-1.6),(-857,836.4,2.4),(-838,856,2.4),(-823.4,866.7,2.4),(-800.8,882.2,2.4)): p=W((bx,bz))[0]; B.prop('bin_street',p[0],Y,p[1],yw)
    # head of the breakwater: half round of red pavers, curved wall, bronze "Peine del Mar" (three combing waves)
    p=W((-888.0,810.2))[0]; half=Point(*p).buffer(2.45,quad_segs=10).intersection(P_((-892,806),(-887.3,806),(-885.4,814),(-892,814))); m.floor(half,Y+.0,RED,uvrot=.4)
    with m.solid('stone'): arc=[(p[0]+2.45*math.cos(t),Y,p[1]+2.45*math.sin(t)) for t in np.linspace(PI*.62,PI*1.42,18)]; m.sweep([(-.14,-.4),(-.14,.95),(.14,.95),(.14,-.4)],arc,'plaster#E4E0D4',solid=True,smooth=30)
    with m.solid('metal'),m.at(p[0]-.35,Y,p[1],yaw=.35):
        m.box(-1.15,1.15,0,.28,-.55,.55,'stone_slab',bevel=.02)
        for k,(s_,zz) in enumerate(((1.,0.),(.78,.30),(.60,-.30))):
            t=np.linspace(0,1,15); R=1.25*s_; cx=[(-.95+1.7*u*s_+(.42*s_*np.sin(u*PI*1.15) if u>.5 else 0),.28+R*np.sin(u*PI*.60)*1.05-.55*max(0,u-.72)*s_) for u in t]
            pts=[(a_,b_,zz) for a_,b_ in cx]; m.tube(pts,.085*s_,'bronze',n=8,solid=True)
            for i in range(2,14): a_,b_=cx[i]; ln=.42*s_*(1-abs(i-8)/9.); m.tube([(a_,b_,zz),(a_+.05,b_-ln*.6,zz+.02),(a_+.13,b_-ln,zz+.05)],.022*s_,'bronze',n=5)
    # breakwater stones
    rs=np.random.RandomState(11); pts=[]
    line_=LineString(W((-874,797.8),(-878,799),(-880.4,800.6),(-884,803.6),(-888.6,805.6),(-892.6,808),(-894,811),(-892.6,814.6),(-888.6,816.4)))
    for k in range(95):
        t=rs.rand()*line_.length; c=line_.interpolate(t); d=rs.rand()**1.4*(6.5 if t<22 else 3.4); q=line_.interpolate(min(line_.length,t+.5)); dx,dz=q.x-c.x,q.y-c.y; l=math.hypot(dx,dz) or 1; n=(dz/l,-dx/l); px,pz=c.x+n[0]*(d+.3),c.y+n[1]*(d+.3); s=rs.uniform(.7,1.9); gy=g(px,pz); pts.append((px,pz,s,max(0.,(Y-1.0-d*.45)-gy)*.55))
    boulders(B,pts,'rock_cliff~6A6661',5)
def deck(B,q0,q1,w,y0,y1,mat='concrete_smooth~C7CACB',th=.55,rail=True,beam=.85,open0=0.,open1=0.):
    """footbridge deck between plan points: slab with edge beams, two girders, blue rails"""
    m=B.m; L=math.dist(q0,q1); yaw=math.atan2(-(q1[0]-q0[0]),-(q1[1]-q0[1]))
    with m.at(M=T(q0[0],y0,q0[1],yaw=yaw,pitch=math.atan2(y1-y0,L))):
        D=math.hypot(L,y1-y0); m.box(-w/2,w/2,-.16,0,-D,0,'concrete_worn~A8A49C',top=mat)
        for s in(-1,1): m.box(min(s*w*.5,s*(w*.5-.28)),max(s*w*.5,s*(w*.5-.28)),-beam+.3,.12,-D,0,'concrete_worn~B4B0A8'); m.box(s*w*.24-.14,s*w*.24+.14,-beam,-.15,-D,0,'concrete_worn~9C988F')
        n=max(1,int(D/6)); [m.box(-w/2+.05,w/2-.05,.001,.006,-(k+.62)*D/n,-(k+.38)*D/n,'concrete_smooth~9CA0A2',solid=False,skip='x') for k in range(n)]
    u=np.array([math.cos(yaw),-math.sin(yaw)])
    if rail:
        direction = (np.array(q1)-np.array(q0))/L
        for side in (-1,1):
            # The two upper spans share a landing with the stair to the
            # promenade. End their handrails at the edge of that landing.
            off = u*side*(w/2-.10)
            a = np.array(q0)+off+open0*direction
            b = np.array(q1)+off-open1*direction
            railing(m,[(a[0],y0+.10,a[1]),(b[0],y1+.10,b[1])],1.02,2.0,
                    rails=(),bal=.13,balr=.009,mat=BLUE,topmat=BLUE,top=.028,post=.026)
def bridge(B,g):
    m=B.m; yr=Y+.75; YC,YA=10.2,13.2
    with m.solid('stone'):
        # stair to the plaza: three flights of ten risers with two landings
        lo,hi=np.array(W((-873.0,808.75))[0]),np.array(W((-860.2,815.9))[0]); L=math.dist(lo,hi); u=(hi-lo)/L; ri=(YC-yr)/30; f=3.3; ld=(L-3*f)/2.
        for k in range(3):
            s0=k*(f+ld); a=lo+u*s0; b=a+u*f; ya=yr+k*10*ri; flight(m,a,b,2.35,ya,ya+10*ri,'concrete_smooth~8E8F90',n=10,rail=dict(h=1.0,every=1.5,rails=(.35,.68),mat=BLUE,topmat=BLUE,post=.026)); o=np.array([-u[1],u[0]])
            for s in(-1,1): q=[a+o*s*1.2,b+o*s*1.2]; m.sweep([(-.09,-.50),(-.09,.14),(.09,.14),(.09,-.50)],[(q[0][0],ya+.05,q[0][1]),(q[1][0],ya+10*ri+.05,q[1][1])],'concrete_worn~B4B0A8',solid=False)
            m.quad(*[(p[0],y,p[1]) for p,y in((b-o*1.2,ya+10*ri-.42),(b+o*1.2,ya+10*ri-.42),(a+o*1.2,ya-.42),(a-o*1.2,ya-.42))][::-1],'concrete_worn~A8A49C',solid=False)
            if k<2: deck(B,b,b+u*ld,2.5,ya+10*ri,ya+10*ri,beam=.5)
        for s0 in(f+ld/2,2*f+1.5*ld): c=lo+u*s0; yy=yr+(10 if s0<f+ld else 20)*ri-.4; m.box(c[0]-.22,c[0]+.22,Y-.6,yy,c[1]-.22,c[1]+.22,'concrete_worn~B4B0A8')
        # head platform, deck over the lower carriageway
        c0,c1=np.array(W((-856.5,817.35))[0]),np.array(W((-840.35,803.5))[0]); deck(B,c0,c1,3.9,YC,YC); hp=P_((-860.6,815.0),(-857.75,815.5),(-855.25,819.25),(-857.0,820.6),(-859.6,818.0)); m.extrude(hp,YC-.7,YC+.004,'concrete_worn~B4B0A8',top='concrete_smooth~C7CACB',bot='concrete_worn')
        railing(m,[(x,YC,z) for x,z in W((-855.2,819.1),(-857.0,820.5),(-857.35,820.15))],1.05,1.6,rails=(),bal=.13,balr=.009,mat=BLUE,topmat=BLUE,top=.028)
        # stepped link between the roofs of the clubs (two flights of nine)
        b0,b1=np.array(W((-840.0,803.0))[0]),np.array(W((-819.7,785.4))[0]); Lb=math.dist(b0,b1); ub=(b1-b0)/Lb; o=np.array([-ub[1],ub[0]]); r9=(YA-YC)/18; s=[0,4.6,4.6+2.7,4.6+2.7+7.0,4.6+2.7+7.0+2.7,Lb]
        rl=dict(h=1.0,every=1.5,rails=(.35,.68),mat=BLUE,topmat=BLUE,post=.026)
        deck(B,b0+ub*s[0],b0+ub*s[1],2.3,YC,YC,beam=.6); flight(m,b0+ub*s[1],b0+ub*s[2],2.1,YC,YC+9*r9,'concrete_smooth~8E8F90',n=9,rail=rl); deck(B,b0+ub*s[2],b0+ub*s[3],2.3,YC+9*r9,YC+9*r9,beam=.6); flight(m,b0+ub*s[3],b0+ub*s[4],2.1,YC+9*r9,YA,'concrete_smooth~8E8F90',n=9,rail=rl); deck(B,b0+ub*s[4],b0+ub*s[5],2.3,YA,YA,beam=.6,open1=1.66)
        for a_,b_,y_ in((1,2,YC),(3,4,YC+9*r9)): a,b=b0+ub*s[a_],b0+ub*s[b_]; m.quad(*[(p[0],y,p[1]) for p,y in((b-o*1.1,y_+9*r9-.36),(b+o*1.1,y_+9*r9-.36),(a+o*1.1,y_-.36),(a-o*1.1,y_-.36))][::-1],'concrete_worn~A8A49C',solid=False)
        # deck over the upper carriageway up to the slope
        a0,a1=np.array(W((-818.9,785.0))[0]),np.array(W((-808.0,757.0))[0]); deck(B,a0,a1,3.75,YA,YA,open0=2.04)
        for (x,z),yy,w in((W((-848.9,810.2))[0],YC,2.6),(W((-841.3,803.3))[0],YC,2.4),(W((-830.6,794.6))[0],YC+1.5,1.4),(W((-819.0,785.6))[0],YA,2.6),(W((-809.4,760.6))[0],YA,2.6)):
            y0=min(g(x,z),yy-1.2)-.8; m.cyl(x,z,.36,y0,yy-1.15,'concrete_worn~B4B0A8',n=18); m.box(x-w/2,x+w/2,yy-1.2,yy-.8,z-.35,z+.35,'concrete_worn~B4B0A8',bevel=.03)
    # lamps on the bridge
    for q in(b0+ub*2,b0+ub*11,b1,a0+(a1-a0)*.55,c0+(c1-c0)*.1): p=q+o*(1.05 if q is not b1 else 0); y=YC if p[1]>1 else YA; B.light(p[0],y+2.6 if False else y+1.05,p[1],420,(1,.86,.66),7,when='night')
def ola(B,g):
    """'La Ola Zurda': open cevicheria in the shade of the stair: tiled terraces, curved bench, counter, light steel pergola"""
    m=B.m
    for P in(P_((-864.9,809.9),(-862.3,809.4),(-859.2,809.9),(-858.7,814.6),(-861.9,812.7)),P_((-864.4,815.6),(-860.6,818.2),(-860.0,819.4),(-863.4,820.4))): m.extrude(P.buffer(0),Y-.3,Y+.12,WALL,top=ORA)
    with m.solid('stone'):
        for c_,r,a0,a1 in((W((-864.9,813.4))[0],3.6,-1.45,-.35),(W((-866.2,813.2))[0],5.2,.75,1.45)): m.sweep([(-.24,-.2),(-.24,.44),(.24,.44),(.24,-.2)],[(c_[0]+r*math.cos(t),Y,c_[1]+r*math.sin(t)) for t in np.linspace(a0,a1,12)],'plaster#E9E6DD',solid=True)
        # counter with kitchen box under the head platform
        p,q=W((-860.4,819.3))[0],W((-857.1,822.6))[0]; L=math.dist(p,q)
    with m.solid('wood'),m.face(p,q,Y):
        m.box(0,L,0,.98,-.55,0,'wood_paint#2C6E8F',top='wood_oak',bevel=.01); m.box(-.03,L+.03,.98,1.03,-.62,.08,'wood_oak',bevel=.01)
        for k in range(7): m.box(k*L/7+.02,(k+1)*L/7-.02,.05,.94,0,.012,('wood_paint#2C6E8F','wood_paint#E9E4D6')[k%2])
        m.box(0,L,0,2.5,-3.0,-2.9,'wood_paint#E9E4D6'); m.box(-.06,.04,0,2.5,-3.0,-1.7,'wood_paint#E9E4D6'); m.box(L-.04,L+.06,0,2.5,-3.0,-1.7,'wood_paint#E9E4D6'); m.box(.2,L-.2,1.2,1.24,-2.9,-2.6,'wood_oak'); m.box(.2,L-.2,1.65,1.69,-2.9,-2.6,'wood_oak')
        art(m,'olazurda',L/2,2.72,.08,w=3.3,box_=.06); art(m,'art_mar',L*.28,1.9,-2.89,w=.8,frame='wood_oak')
    with m.nosolid():
        # pergola of light steel over the terrace
        R_=W((-860,820),(-857.25,818.75),(-854,821),(-857,823.75))
        for a,b,_ in edges(R_): m.box(0,0,0,0,0,0,BLUE) if False else m.tube([(a[0],Y+2.72,a[1]),(b[0],Y+2.72,b[1])],.045,BLUE,n=6)
        for x,z in R_: m.cyl(x,z,.05,Y-.2,Y+2.75,BLUE,n=8)
        for t in np.linspace(.12,.88,7): a=np.array(R_[0])*(1-t)+np.array(R_[1])*t; b=np.array(R_[3])*(1-t)+np.array(R_[2])*t; m.tube([(a[0],Y+2.78,a[1]),(b[0],Y+2.78,b[1])],.022,BLUE,n=5)
        m.floor(Polygon(R_),Y+2.82,'glass_poly',solid=False)
    B.light(*[(R_[0][0]+R_[2][0])/2,Y+2.55,(R_[0][1]+R_[2][1])/2],1400,(1,.80,.55),8,when='night'); c_=[(p[0]+q[0])/2,(p[1]+q[1])/2]
    for x,z,yw in((-862.4,811.4,.4),(-860.4,811.9,1.1),(-862.9,818.6,.8),(-861.4,819.4,.2),(-866.2,819.6,1.9),(-864.6,821.8,.5)): w=W((x,z))[0]; B.prop('ph:patio_table',w[0],Y+(.12 if x>-865 and z<820 else 0),w[1],yw); [B.prop('plastic_chair',w[0]+.75*math.sin(yw+k*2.09),Y+(.12 if x>-865 and z<820 else 0),w[1]+.75*math.cos(yw+k*2.09),yw+k*2.09+PI) for k in range(3)]
    for x,z in((-865.7,820.9),): w=W((x,z))[0]; B.prop('umbrella_patio',w[0],Y,w[1],0)
    for id,x,z,yw,yy in(('stove_industrial',-857.0,820.2,-2.4,0),('sink_industrial',-858.2,819.2,-2.4,0),('fridge_display',-855.9,821.3,-2.4,0),('plates_stack',-859.6,820.0,.7,1.03),('coffee_machine',-858.0,821.7,.7,1.03)): w=W((x,z))[0]; B.prop(id,w[0],Y+yy,w[1],yw)
    B.np('ola',*[W((-861.5,821.6))[0][0],Y,W((-861.5,821.6))[0][1]],kind='counter',yaw=math.atan2(.7,-.7),links=['walk1'])
def board(B,x,z,yw,lean=True,k=0,y=None): B.prop(('surfboard','surfboard_b','surfboard_c')[k%3],x,Y if y is None else y,z,yw)
def shacks(B,g,front):
    m=B.m; ola(B,g); ax=math.atan2(-(EDGE[14][1]-EDGE[13][1]),EDGE[14][0]-EDGE[13][0])
    # surf school: timber deck over the beach, shack with counter towards the promenade
    c=W((-797.6,888.9))[0]; d=np.array([.80,.60]); n=np.array([-.60,.80]); yaw=math.atan2(-n[0],-n[1])+0.                                   # +Z looks inland (towards the promenade)
    with m.at(c[0],0,c[1],yaw=yaw):
        with m.solid('wood'):
            m.box(-3.6,3.4,Y-.14,Y+.02,-2.9,1.15,'w:wood_planks_weathered~9A8A74',top='w:wood_deck'); [m.box(x-.09,x+.09,-.2,Y-.14,z-.09,z+.09,'wood_old') for x in(-3.4,-.1,3.2) for z in(-2.7,-.2)]
            with m.at(-2.6,g(c[0]-.6*3.0-.8*2.6,c[1]+.8*3.0-.6*2.6)-.1,-5.0): m.stairs(1.9,max(3,round((Y-(g(c[0]-.6*3.0-.8*2.6,c[1]+.8*3.0-.6*2.6)-.1))/.18)),(Y+.02-(g(c[0]-.6*3.0-.8*2.6,c[1]+.8*3.0-.6*2.6)-.1))/max(3,round((Y-(g(c[0]-.6*3.0-.8*2.6,c[1]+.8*3.0-.6*2.6)-.1))/.18)),.29,'w:wood_planks_weathered') if False else None
            # shack 3.6 x 2.6
            H=2.45; w0,w1,z0,z1=-1.3,2.9,-2.5,.1
            for a,b,ops in(((w0,z0),(w0,z1),()),((w1,z1),(w1,z0),())):
                with m.face(a,b,Y+.02): L=math.dist(a,b); m.box(0,L,0,H,-.07,0,'lapboard#2C6E8F' if False else 'wood_paint#3E8FA8')
            with m.face((w1,z0),(w0,z0),Y+.02): L=w1-w0; m.box(0,L,0,H,-.07,0,'wood_paint#3E8FA8')
            with m.face((w0,z1),(w1,z1),Y+.02):
                L=w1-w0; m.box(0,L,0,1.0,-.07,0,'wood_paint#E9E4D6'); m.box(0,L,2.05,H,-.07,0,'wood_paint#3E8FA8'); m.box(0,.12,1.0,2.05,-.07,0,'wood_paint#3E8FA8'); m.box(L-.12,L,1.0,2.05,-.07,0,'wood_paint#3E8FA8'); m.box(-.02,L+.02,1.0,1.05,-.45,.16,'wood_oak',bevel=.01)
                [m.box(k*L/9+.015,(k+1)*L/9-.015,.03,.97,0,.012,('wood_paint#3E8FA8','wood_paint#E9E4D6','wood_paint#D8752B')[k%3],solid=False) for k in range(9)]
                art(m,'surf',L/2,2.86,.10,w=3.2,box_=.05,boxmat='wood_oak'); art(m,'alquiler',.62,1.72,-1.9,w=.7)
                with m.at(0,2.03,.02,pitch=1.15): m.box(.12,L-.12,0,.98,-.02,.02,'wood_paint#E9E4D6',solid=False)
            with m.at((w0+w1)/2,Y+H+.10,(z0+z1)/2,pitch=.07): m.box(-(w1-w0)/2-.35,(w1-w0)/2+.35,0,.09,-1.75,1.75,'corrugated~E3E4E2')
            for y_ in(1.35,1.85): m.box(w0+.1,w1-.1,Y+y_,Y+y_+.03,z0+.07,z0+.42,'wood_old')
            for sd in(-1,1): m.box(sd*0-3.6 if sd<0 else 3.32,-3.52 if sd<0 else 3.4,Y,Y+.95,-2.9,-2.82,'wood_old')
            railing(m,[(3.36,Y+.02,.9),(3.36,Y+.02,-2.86),(-.2,Y+.02,-2.86)],.95,1.4,rails=(.5,),mat='wood_old',post=.045,top=.04)
        w=lambda x,z:(c[0]+math.cos(yaw)*x+math.sin(yaw)*z,c[1]-math.sin(yaw)*x+math.cos(yaw)*z)
    lp=lambda x,y,z:(*[w(x,z)[0],y,w(x,z)[1]],)
    B.light(*lp(.8,Y+2.35,.35),900,(1,.82,.58),7,when='night'); B.light(*lp(.8,Y+2.1,-1.2),800,(1,.86,.66),5,when='night')
    for id,x,yy,z,yw in(('surfboard_rack',-2.5,.02,-1.9,PI),('surfboard_rack',-3.0,0,1.9,0),('office_chair',1.6,.02,-1.3,0),('ph:life_jacket',2.4,1.45,-2.36,0),('ph:lifebuoy',-1.39,1.5,-1.2,-PI/2),('locker_row',.2,.02,-2.1,0),('cardboard_box',2.3,1.38,-2.3,.3),('fan_standing',2.4,.02,-1.9,2.6)): q=lp(x,Y+yy,z); B.prop(id,*q,yaw+yw)
    for k in range(9): x,z=-6.7+k*.44,.15+(k%2)*.15; q=lp(x,Y,z); B.prop(('surfboard_c','surfboard_b','surfboard')[k%3],*q,yaw+PI*(k%2)+.06*(k%3))
    surfp=w(.8,1.25); keep=w(.8,-1.0); B.np('surf',surfp[0],Y,surfp[1],kind='counter',yaw=yaw+PI,links=['walk6']); B.np('surf_keeper',keep[0],Y+.02,keep[1],kind='staff',yaw=yaw)
    # white kiosks along the edge
    for k,(x,z) in enumerate(W((-792.6,889.0),(-790.2,890.7),(-786.4,893.2),(-782.1,896.4))):
        with m.solid('metal'),m.at(x,Y,z,yaw=yaw):
            col=('wood_paint#E9E4D6','wood_paint#3E8FA8','wood_paint#E9E4D6','wood_paint#E3B23C')[k]; m.box(-.62,.62,0,1.0,-.55,.45,col); m.box(-.62,.62,1.0,2.1,-.55,-.5,col); m.box(-.62,-.57,1.0,2.1,-.55,.45,col); m.box(.57,.62,1.0,2.1,-.55,.45,col); m.box(-.75,.75,2.1,2.17,-.68,.75,'metal_paint#white'); m.box(-.68,.68,1.0,1.04,.2,.62,'wood_oak')
            with m.nosolid():
                with fab(m,('D8752B','2F62A3','E3B23C','A8283A')[k]): m.quad((-.75,1.98,.98),(.75,1.98,.98),(.75,2.15,.45),(-.75,2.15,.45),'fabric'); m.quad((-.75,1.80,.98),(.75,1.80,.98),(.75,1.98,.98),(-.75,1.98,.98),'fabric')
        B.light(x,Y+1.95,z,350,(1,.84,.6),4,when='night')
    # board stands and sun shades along the promenade (as on the photo)
    rs=np.random.RandomState(2)
    for (a,b,n) in((W((-857.4,840.2))[0],W((-852.2,844.6))[0],10),(W((-850.6,846.6))[0],W((-845.2,852.0))[0],11),(W((-839.6,857.2))[0],W((-833.6,861.2))[0],8),(W((-827.6,865.6))[0],W((-823.6,868.8))[0],7)):
        a,b=np.array(a),np.array(b); u=(b-a)/math.dist(a,b); nn=np.array([-u[1],u[0]]); yw=math.atan2(nn[0],nn[1]); L=math.dist(a,b); o=-nn*1.05
        with m.nosolid(): m.tube([(a[0]+o[0],Y+.95,a[1]+o[1]),(b[0]+o[0],Y+.95,b[1]+o[1])],.028,'wood_old',n=6); [m.tube([(q[0]+o[0],Y-.02,q[1]+o[1]),(q[0]+o[0],Y+.98,q[1]+o[1])],.03,'wood_old',n=6) for q in(a+u*t for t in np.linspace(0,L,4))]
        for k in range(n): p=a+u*(k+.5)*L/n-nn*.92; B.prop(('surfboard_c','surfboard_b','surfboard_c','surfboard')[rs.randint(4)],p[0],Y,p[1],yw+rs.uniform(-.05,.05))
    for x,z,c_,t_ in((-853.7,836.9,'7A2B3A','F0E6D2'),(-849.0,846.7,'2F4FA3','F0E6D2')):
        w_=W((x,z))[0]
        with m.at(w_[0],Y,w_[1],yaw=ax): [m.cyl(a,b,.025,0,2.1,'steel',n=6) for a in(-1.1,1.1) for b in(-1.1,1.1)]; canopy(m,2.4,2.4,2.1,.75,c=c_,trim=t_)
        B.prop('table_restaurant_4',w_[0],Y,w_[1],ax); B.prop('plastic_chair',w_[0]+.5,Y,w_[1]-.8,ax+2.6)
    for x,z in((-853.0,834.9),(-843.9,848),(-842.5,849.8),(-834.7,855.2),(-829.5,860),(-804.7,876.5),(-880.9,816.3),(-879.5,817.4)): w_=W((x,z))[0]; B.prop('beach_umbrella',w_[0],max(Y if x>-870 else 0,g(*w_)) if x>-870 else g(*w_),w_[1],rs.uniform(0,6))
    for x,z,yw in((-880.0,818.6,.9),(-878.7,819.8,.8)): w_=W((x,z))[0]; B.prop('beach_lounger',w_[0],g(*w_),w_[1],yw)
    B.prop('cart_churros',*[W((-846.4,846.9))[0][0],Y,W((-846.4,846.9))[0][1]],ax+PI); B.prop('cart_icecream',*[W((-866.5,800.4))[0][0],Y,W((-866.5,800.4))[0][1]],1.2); B.prop('lifeguard_tower',*[W((-868.5,836.8))[0][0],g(*W((-868.5,836.8))[0]),W((-868.5,836.8))[0][1]],math.atan2(-.64,.77)); B.prop('viewpoint_binocular',*[W((-884.4,807.2))[0][0],Y,W((-884.4,807.2))[0][1]],-2.6)
    # open beach showers
    for x,z in((-868.9,798.4),(-836.5,854.6)):
        w_=W((x,z))[0]
        with m.solid('metal'),m.at(w_[0],Y,w_[1],yaw=ax): m.box(-.45,.45,-.02,.05,-.45,.45,'concrete_worn'); m.cyl(0,-.3,.03,0,2.15,'steel',n=8); m.tube([(0,2.12,-.3),(0,2.2,-.15),(0,2.16,.05)],.02,'steel',n=6); m.cyl(0,.05,.09,2.10,2.14,'steel',n=12)
def club(B,g):
    """club house and first terrace, three courts"""
    m=B.m; PL=P_((-815.2,783.7),(-798.0,814.4),(-818.0,830.4),(-838.4,803.6)); B.cut(PL.buffer(-.04)); q=[(6.4,2.6)]; pc=np.array(W((-825.3,806.5))[0])
    pw=unary_union([Point(*pc).buffer(3.55,quad_segs=12),Point(*W((-827.6,803.6))[0]).buffer(2.35,quad_segs=10),Point(*W((-821.9,807.8))[0]).buffer(1.9,quad_segs=10)]).buffer(.5).buffer(-.5)
    ct=lambda u0,v0,u1,v1:uvb(u0,v0,u1,v1); c1=P_((-815.4,817.9),(-803.0,808.6),(-794.4,822.0),(-804.5,830.6)); c2=P_((-821.6,822.8),(-815.4,817.9),(-804.5,830.6),(-812.0,836.6)); sh=.0
    with m.solid('stone'):
        hole=pool(B,pw,T1); t1=PL.difference(unary_union([c1,c2]).buffer(.05)).difference(hole); m.floor(t1,T1,TER,grid=2.5)
        # retaining wall + parapet towards both roads
        rl=W((-838.4,803.6),(-821.7,822.7)); rs_=W((-836.9,802.3),(-837.9,803.0),(-838.35,803.75),(-821.7,825.4))
        wt=lambda q,y0,y1,t=.25,mat=WHT,cap='concrete_worn':(m.sweep([(-t/2,-(y1-y0)),(-t/2,0),(t/2,0),(t/2,-(y1-y0))],[(x,y1,z) for x,z in q],mat,smooth=20,solid=True),m.sweep([(-t/2-.04,0),(-t/2-.04,.06),(t/2+.04,.06),(t/2+.04,0)],[(x,y1,z) for x,z in q],cap,smooth=20))
        wt(W((-838.2,803.65),(-818.1,830.2)),3.6,T1+.9); wt(W((-838.2,803.65),(-815.3,783.95)),3.6,T1+1.9,mat=WHT); wt(W((-815.3,783.95),(-798.2,814.4)),6.0,T1+1.7)
        # club house: two hipped pavilions, two storeys, glazed towards the pool
        for (u0,v0,u1,v1),sd in(((1.1,1.1,11.5,12.9),0),((5.2,12.9,16.4,22.3),1)):
            R=[uv(u0,v1),uv(u1,v1),uv(u1,v0),uv(u0,v0)]; H1=2.95; H2=5.7
            for i,(a,b,L) in enumerate(edges(R)):
                with m.face(a,b,T1):
                    if (sd==0 and i==0) or(sd==1 and i==2): 
                        m.box(0,L,0,H2,-.2,0,WHT); continue
                    glaz=(i==3) or(i==0); n=int(L//2.6); ops=[]; x0=(L-n*2.6)/2
                    for k in range(n): c=x0+2.6*(k+.5); ops+=[W_(c,2.25,.02 if glaz else 1.0,2.55,nx=2,ny=1,sill=False),W_(c,2.25,3.75,5.15,nx=3,ny=1,sill=not glaz)]
                    facade(m,L,H2,WHT,ops,0,t=.22,depth=.12,trim='concrete_smooth#lgrey',frame='metal_paint#dgrey',lit=.3,seed=i+sd*5); m.box(-.05,L+.05,H1+.02,H1+.22,0,.06,'plaster#3C5E7A',solid=False)
                    if glaz: m.box(-.1,L+.1,H1+.30,H1+.42,0,1.35,'concrete_smooth#lgrey'); railing(m,[(0,H1+.42,1.27),(L,H1+.42,1.27)],.95,1.6,rails=(),mat='steel',glass='glass',top=.02)
        with m.nosolid():
            for (u0,v0,u1,v1) in((0,0,12.6,13.0),(4.1,12.7,17.5,23.4)):
                cx,cz=uv((u0+u1)/2,(v0+v1)/2)
                with m.at(cx,0,cz,yaw=YU): hip(m,-(u1-u0)/2,(u1-u0)/2,-(v1-v0)/2,(v1-v0)/2,T1+5.75+(.02 if v0 else 0),2.5,'shingle~8B827C',over=.05,ridge='metal_paint~A48B78')
        # small patio house by the palms
        with m.at(*[uv(15.4,8.0)[0],0,uv(15.4,8.0)[1]],yaw=YU): m.box(-2.9,2.9,T1,T1+3.0,-2.6,2.6,WHT); m.box(-3.0,3.0,T1+3.0,T1+3.12,-2.7,2.7,WHT,top='terracotta~B78C74'); m.box(-3.0,3.0,T1+3.1,T1+3.6,-2.72,-2.56,WHT); m.box(-3.0,3.0,T1+3.1,T1+3.6,2.56,2.72,WHT); m.box(2.86,3.0,T1+3.1,T1+3.6,-2.6,2.6,WHT)
    for u,v,s in((14.0,2.2,1.),(16.0,3.6,1.1),(14.8,5.0,.9)): p=uv(u,v); B.plant('palm_phoenix',p[0],p[1],T1,None,s); 
    # loungers and parasols as on the photo
    rs=np.random.RandomState(7); E0,E1=np.array(W((-836.0,804.9))[0]),np.array(W((-820.4,825.0))[0]); u=(E1-E0)/math.dist(E0,E1); nn=np.array([u[1],-u[0]])
    for k in range(11): p=E0+u*(.9+k*2.05)+nn*.75; B.prop('beach_lounger',p[0],T1,p[1],math.atan2(nn[0],nn[1])+rs.uniform(-.15,.15)+PI)
    for k in range(3): p=np.array(W((-833.2,799.6))[0])+U*(k*1.1)+V*.4; B.prop('beach_lounger',p[0],T1,p[1],math.atan2(V[0],V[1])+PI)
    for k in range(4): p=np.array(W((-822.8,818.6))[0])+U*(k*1.25)-V*.6; B.prop('beach_lounger',p[0],T1,p[1],math.atan2(-V[0],-V[1])+PI)
    for k in range(12): t=k*PI/6; p=pc+np.array([math.cos(t),math.sin(t)])*5.05; m.cyl(p[0],p[1],.05,T1,T1+.32,'metal_paint#white',n=8,solid=False) if Polygon(pw).buffer(.4).disjoint(Point(*p)) else None
    # courts
    with m.solid('rubber'):
        OR,BL_='w:rubber_playground~E0A98A','w:rubber_playground~5E9CC6'
        b1=P_((-810.6,819.5),(-804,814.4),(-796.4,824.2),(-802.6,829.5)); b2=P_((-818,825.6),(-812,821.2),(-804.5,830.8),(-810.3,835.2)); b3=P_((-809.6,835.6),(-802.6,830.8),(-795.5,840.4),(-802,845.8))
        for c_,b in((c1,b1),(c2,b2)): m.floor(c_.difference(b),TC,OR,grid=3.,uvrot=.67); m.floor(b,TC,BL_,grid=3.,uvrot=.67)
    for b in(b1,b2,b3): courtlines(B,b)
    with m.solid('stone'): wt(W((-821.6,822.8),(-815.4,817.9),(-803.0,808.6)),TC-.2,T1+.95,.2); wt(W((-821.6,822.8),(-812.0,836.6),(-802.3,849.2)),3.6,TC+1.0,.22)
    fence_(B,W((-815.4,817.9),(-804.5,830.6)),TC,2.6); fence_(B,W((-821.6,822.8),(-812.0,836.6),(-802.3,849.2)),TC+1.0,1.8); fence_(B,W((-798.1,814.6),(-793.9,822.2)),TC,3.2); fence_(B,W((-812.0,836.6),(-804.5,830.6),(-794.4,822.0)),TC,2.2)
    for x,z,yw in((-812.8,820.4,.9),(-800.6,811.2,2.4),(-806.4,832.6,2.4)): p=W((x,z))[0]; mast_(B,p[0],p[1],TC,7.5,yw)
def fence_(B,q,y,h,every=2.6,mat='metal_paint#dgrey'):
    m=B.m; q=seg_(q,every); P=np.column_stack([q[:,0],np.full(len(q),y+h),q[:,1]])
    with m.nosolid(): [m.cyl(x,z,.03,y,y+h,mat,n=7) for x,z in q]; m.tube(P,.024,mat,n=5); m.tube(P-[0,h/2,0],.018,mat,n=4)
    for a,b in zip(P[:-1],P[1:]):
        with m.nosolid(): m.quad((a[0],y,a[2]),(b[0],y,b[2]),tuple(b),tuple(a),'mesh_grille')
        m.wtri([(a[0],y,a[2]),(b[0],y,b[2]),tuple(b),tuple(a)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
def mast_(B,x,z,y,h,yaw):
    m=B.m; m.cyl(x,z,.09,y-.3,y+h,'metal_paint#lgrey',n=10,r1=.06)
    with m.nosolid(),m.at(x,y+h-.2,z,yaw=yaw): m.box(-.8,.8,-.04,.04,-.04,.04,'metal_paint#lgrey'); [(m.box(a-.2,a+.2,-.32,-.04,.02,.18,'metal_paint#dgrey',bevel=.02),m.panel((a-.17,-.29,a+.17,-.07),'em_cool',.185)) for a in(-.5,.5)]
    B.light(x+math.sin(yaw)*.3,y+h-.4,z+math.cos(yaw)*.3,9000,(.95,.97,1),20,type='spot',dir=[round(math.sin(yaw)*.6,3),-.8,round(math.cos(yaw)*.6,3)],cone=115,when='night')
def courtlines(B,b,y=None,net=True):
    """white lines of a small racket court over the blue rectangle b, posts and net"""
    m=B.m; y=TC if y is None else y; q=np.array(b.exterior.coords)[:-1]; e=[math.dist(q[k],q[(k+1)%4]) for k in range(4)]; k0=0 if e[0]<e[1] else 1; q=np.roll(q,-k0,0); f=lambda s,t:q[0]*(1-s)*(1-t)+q[1]*s*(1-t)+q[2]*s*t+q[3]*(1-s)*t
    def ln(a,b_,w=.055):
        a,b_=f(*a),f(*b_); d=(b_-a)/math.dist(a,b_); n=np.array([-d[1],d[0]])*w/2; P=Polygon([a-n-d*w/2,b_-n+d*w/2,b_+n+d*w/2,a+n-d*w/2])
        with m.nosolid(),m.lod(MID): m.floor(P,y+.006,'plaster#white')
    for a,b_ in(((0,0),(1,0)),((1,0),(1,1)),((1,1),(0,1)),((0,1),(0,0)),((.06,0),(.06,1)),((.94,0),(.94,1)),((.06,.30),(.94,.30)),((.06,.70),(.94,.70)),((.5,0),(.5,.30)),((.5,.70),(.5,1))): ln(a,b_)
    if net:
        a,c=f(-.04,.5),f(1.04,.5)
        with m.solid('metal'): [m.cyl(p[0],p[1],.045,y,y+1.05,'metal_paint#dgrey',n=8) for p in(a,c)]
        with m.nosolid(): m.quad((a[0],y+.08,a[1]),(c[0],y+.08,c[1]),(c[0],y+.95,c[1]),(a[0],y+.95,a[1]),'mesh_grille'); u=(c-a)/math.dist(a,c); nn=np.array([-u[1],u[0]])*.012; m.quad((a[0]+nn[0],y+.92,a[1]+nn[1]),(c[0]+nn[0],y+.92,c[1]+nn[1]),(c[0]+nn[0],y+1.0,c[1]+nn[1]),(a[0]+nn[0],y+1.0,a[1]+nn[1]),'plaster#white'); m.quad((c[0]-nn[0],y+.92,c[1]-nn[1]),(a[0]-nn[0],y+.92,a[1]-nn[1]),(a[0]-nn[0],y+1.0,a[1]-nn[1]),(c[0]-nn[0],y+1.0,c[1]-nn[1]),'plaster#white')
        m.wtri([(a[0],y,a[1]),(c[0],y,c[1]),(c[0],y+1.,c[1]),(a[0],y+1.,a[1])],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
def club2(B,g):
    """second plot: third court, changing rooms under light roofs, lawn, long white pool terrace, service house"""
    m=B.m; PL=P_((-818.0,830.4),(-798.0,814.4),(-780.6,844.2),(-735.8,919.4),(-742.9,924.9),(-796.6,857.7)); own=P_((-815.2,783.7),(-798.0,814.4),(-818.0,830.4),(-838.4,803.6)); PL=PL.difference(own); B.cut(PL.buffer(-.04))
    c1=P_((-815.4,817.9),(-803.0,808.6),(-794.4,822.0),(-804.5,830.6)); c2=P_((-821.6,822.8),(-815.4,817.9),(-804.5,830.6),(-812.0,836.6)); c3=P_((-812.0,836.6),(-804.5,830.6),(-801.9,828.6),(-791.6,841.4),(-802.3,849.4)); b3=P_((-809.6,835.6),(-802.6,830.8),(-795.5,840.4),(-802,845.8))
    lawn=P_((-797.4,856.7),(-789.7,850.9),(-785,857.2),(-792.2,863.3)); serv=P_((-751.8,914.4),(-746.2,910.4),(-737.6,919.6),(-742.6,924.2)); pw=P_((-783.6,866.1),(-782.4,865.0),(-779.1,864.9),(-769.7,875.2)); 
    pw=unary_union([P_((-784.0,867.6),(-782.9,865.6),(-779.2,864.9),(-769.6,875.2),(-774.6,879.7),(-776.0,879.0)),Point(*W((-772.5,877.3))[0]).buffer(2.1,quad_segs=10)]).buffer(.25).buffer(-.25)
    hedge=P_((-778.4,848.6),(-775.6,851.8),(-764.6,869.6),(-759.8,879.4),(-752.6,893.2),(-750.6,898.4),(-752.4,897.9),(-757.6,888.8),(-764.4,880.2),(-770.2,868.6),(-778.6,855.2),(-782.6,851.7)).buffer(0).intersection(PL)
    with m.solid('rubber'): m.floor(c3.difference(b3),TC,'w:rubber_playground~E0A98A',grid=3.,uvrot=.67); m.floor(b3,TC,'w:rubber_playground~5E9CC6',grid=3.,uvrot=.67)
    ter=PL.difference(unary_union([c1,c2,c3,lawn,serv,hedge]).buffer(.02)); up=ter.intersection(P_((-830,800),(-770,800),(-770,846),(-782.7,851.7),(-789.7,850.9),(-797.4,856.7),(-803,850),(-830,840))); lo=ter.difference(up)
    with m.solid('stone'):
        hole=pool(B,pw,T2,cw=.45); m.floor(up,TC-.0,'concrete_smooth~B9B7B1',grid=3.); far=lo.intersection(P_((-771.5,891),(-762.5,883.6),(-700,860),(-700,960),(-771.5,960))); m.floor(lo.difference(far).difference(hole),T2,TER,grid=2.5); m.floor(far,T2-.02,'pavers~DDDCD8',grid=2.5,uvrot=.69)
        wt=lambda q,y0,y1,t=.25,mat=WHT,cap='concrete_worn':(m.sweep([(-t/2,-(y1-y0)),(-t/2,0),(t/2,0),(t/2,-(y1-y0))],[(x,y1,z) for x,z in q],mat,smooth=20,solid=True),m.sweep([(-t/2-.04,0),(-t/2-.04,.06),(t/2+.04,.06),(t/2+.04,0)],[(x,y1,z) for x,z in q],cap,smooth=20))
        wt(W((-802.3,849.4),(-796.5,857.6),(-751.9,914.0)),3.6,T2+.95); wt(W((-798.2,814.4),(-780.8,844.3),(-751.3,893.9),(-746.0,902.8),(-740.0,912.6)),5.0,T1+1.3); wt(W((-782.6,851.7),(-778.6,855.2),(-770.2,868.6),(-764.4,880.2),(-757.6,888.8),(-752.4,897.9)),T2-.3,T2+.5,.18)
        flight(m,W((-788.2,854.0))[0],W((-787.0,852.4))[0],2.4,T2,TC,'stone_white'); m.quad(*[(p[0],y,p[1]) for p,y in zip(W((-797.4,856.7),(-789.7,850.9),(-789.7,850.9),(-797.4,856.7)),(T2-.1,T2-.1,TC,TC))],WHT); m.quad(*[(p[0],y,p[1]) for p,y in zip(W((-786.0,851.6),(-782.6,851.7),(-782.6,851.7),(-786.0,851.6)),(T2-.1,T2-.1,TC,TC))],WHT)
        # changing rooms: two light sheds
        for P,h,ti,mat in((P_((-801.0,828.3),(-793.9,825.4),(-785.8,836.0),(-778.8,848.0),(-782.7,851.4),(-791.4,841.0)),3.0,.0,'corrugated~C9C8C2'),(P_((-802.0,849.8),(-791.2,841.2),(-783.6,851.0),(-789.7,850.7),(-797.3,856.4)),2.75,.0,'corrugated~BDBCB7')):
            P=P.buffer(-.35); r=ring_xz(P)
            for a,b,L in edges(r):
                if L<.6: continue
                with m.face(a,b,TC): n=int(L//2.4); facade(m,L,h,WHT,[W_((k+.5)*L/n,1.3,1.75,2.35,nx=2,ny=1) for k in range(n)] if n else [],0,t=.2,depth=.08,frame='metal_paint#dgrey',seed=n)
            m.extrude(P.buffer(.45,join_style=2),TC+h,TC+h+.10,'metal_paint#white',top=mat,bot='metal_paint#white')
    with m.solid('grass'): m.floor(lawn,T2+.03,'w:grass_dry~7C8A4B',grid=2.,c=None); m.floor(hedge,T2+.35,'w:soil',grid=2.)
    with m.solid('stone'): hs=W((-796.5,857.6),(-792.2,863.3)); 
    # hedge along the upper road, shade umbrellas and loungers (positions of the photo)
    hp=[W(p)[0] for p in((-780,852.6),(-777.4,855.0),(-774.8,858.6),(-772.4,862.4),(-770,866.2),(-767.4,870.4),(-765.2,874.6),(-763.2,878.0),(-760.6,882.2),(-757.8,886.8),(-755.4,890.8),(-753,895.0))]
    for k,p in enumerate(hp): B.plant(('shrub_a','bougainvillea','shrub_b','hibiscus')[k%4],p[0],p[1],T2+.35,None,.8+.1*(k%3))
    for x,z in((-785.3,858.2),(-787.4,860.7),(-785.2,863.0),(-782.4,861.0),(-777.3,858.2),(-775.2,860.6),(-773.9,865.6),(-767.8,874.5),(-770.9,885.9),(-769.6,887.6),(-767,889.9),(-764.9,892.0),(-758.2,890.2),(-751.3,904.9),(-781.4,876.2)): p=W((x,z))[0]; B.prop('umbrella_patio',p[0],T2,p[1],.5)
    rs=np.random.RandomState(5); lx=W((-768.6,878.8),(-771.2,881.2),(-766.8,881.0),(-769.4,883.4),(-765.0,883.2),(-767.4,885.4),(-764.7,887.9),(-762.6,885.8),(-760.4,888.2),(-763.1,890.2),(-761,892.6),(-763.6,894.6),(-758.8,895.2),(-761.4,897.2),(-776.0,853.6) if False else (-774.6,882.6),(-772.4,884.8),(-788.8,857.8),(-783.0,856.6),(-780.8,859.4),(-778.4,862.0),(-776.4,867.0),(-774.0,869.6),(-771.8,872.0),(-786.2,866.0),(-783.8,869.6),(-781.6,872.6),(-779.4,875.6))
    for k,p in enumerate(lx): B.prop('beach_lounger',p[0],T2,p[1],2.45+rs.uniform(-.12,.12)+(0 if k%2 else .05)); (B.prop('beach_lounger',p[0]+.9*V[0]*-.0+.75*U[0],T2,p[1]+.75*U[1],2.45+rs.uniform(-.1,.1)) if k<14 else None)
    a=W((-756.6,900.3),(-752.3,904.7)); 
    with m.solid('wood'): m.sweep([(-.3,0),(-.3,.45),(.3,.45),(.3,0)],[(x,T2,z) for x,z in a],'wood_deck',solid=True)
    # thatched huts, service house with roof terrace (starts at the level of the lower road)
    for (cx,cz),w,d in((W((-749.6,910.0))[0],4.0,3.4),(W((-747.6,902.4))[0],3.4,3.6)):
        with m.solid('wood'),m.at(cx,T2,cz,yaw=YU): [m.cyl(a,b,.08,0,2.4,'wood_old',n=8) for a in(-w/2+.3,w/2-.3) for b in(-d/2+.3,d/2-.3)]; hip(m,-w/2,w/2,-d/2,d/2,2.4,1.15,'w:estera_reed~8E7E68',over=.25,soffit='w:estera_reed'); m.box(-w/2+.4,w/2-.4,0,.95,-d/2+.45,-d/2+.95,'wood_dark',top='wood_oak'); 
        [B.prop('bar_stool',cx+U[0]*k+V[0]*-.2,T2,cz+U[1]*k+V[1]*-.2,YU+PI) for k in(-.9,0,.9)]
    with m.solid('stone'):
        r=ring_xz(serv); y0=4.0; H=T2+2.95-y0
        for i,(a,b,L) in enumerate(edges(r)):
            with m.face(a,b,y0): n=int(L//2.7); ops=[W_((k+.5)*L/n,1.5,H-1.95,H-.75,nx=2,ny=1) for k in range(n)]+([W_((k+.5)*L/n,1.0,1.4,2.4,nx=1,ny=1,grille=True) for k in range(n)] if L>6 else []); facade(m,L,H,WHT,ops,0,t=.22,depth=.12,frame='metal_paint#dgrey',seed=i+3,lit=.25)
        m.floor(serv,T2+2.95,'w:floor_tile_checker~C9CFC8',grid=2.5,uvrot=.69); 
        for a,b,L in edges(r):
            with m.face(a,b,T2+2.95): m.box(0,L,-.05,.95,-.18,0,WHT,top='concrete_worn')
    p=W((-744.2,918.9))[0]; B.prop('umbrella_patio',p[0],T2+2.95,p[1],0); B.prop('ph:patio_table',p[0]+.9,T2+2.95,p[1]+.4,0); [B.prop('plastic_chair',p[0]+.9+.8*math.cos(t),T2+2.95,p[1]+.4+.8*math.sin(t),-t-PI/2) for t in(0,2.1,4.2)]
    for x,z in((-801.6,843.6),(-776.4,849.8),(-771.2,891.4),(-755.6,905.6),(-783.6,862.4)): p=W((x,z))[0]; B.light(p[0],T2+3.0,p[1],1300,(1,.86,.64),11,when='night')
def nav(B,g):
    yr=Y+.30; w=lambda x,z:W((x,z))[0]
    def n(id,x,z,y=Y,kind='path',yaw=None,links=()): p=w(x,z); B.np(id,p[0],y,p[1],kind=kind,yaw=yaw,links=links)
    n('shore',-818.0,884.0,g(*w(-818,884))+.02,'beach',math.atan2(-.8,.6),['ledge']); n('ledge',-810.6,880.2,Y-.75,'path',None,['walk5'])
    n('tip',-886.2,810.6,Y,'view',-PI/2,['plaza']); n('plaza',-878.2,812.6,Y+.02,'path',None,['walk0','ramp_n']); n('disc',-873.6,807.6,Y+.75,'path',None,['plaza','stair_top']); n('stair_top',-859.0,817.2,10.2,'path',None,['deck1']); n('deck1',-841.0,804.2,10.2,'path',None,['deck2']); n('deck2',-819.6,785.6,13.2,'path',None,['deck3']); n('deck3',-808.6,758.6,13.2,'path')
    n('ramp_n',-870.6,797.4,Y,'path',None,['promenade_n']); n('promenade_n',-877.0,776.4,Y); n('walk0',-868.6,826.6,Y,'path',None,['walk1']); n('walk1',-861.0,833.0,Y,'path',None,['walk2']); n('walk2',-848.6,844.6,Y,'path',None,['walk3']); n('walk3',-835.4,856.6,Y,'path',None,['walk4']); n('walk4',-822.4,866.2,Y,'path',None,['walk5']); n('walk5',-808.6,875.6,Y,'path',None,['walk6']); n('walk6',-798.6,882.4,Y,'path',None,['walk7']); n('walk7',-783.4,893.6,Y)
    n('beach_stairs',-850.3,848.8,g(*w(-850.3,848.8)),'path',None,['walk2']); n('pool',-831.6,810.4,T1,'path'); n('pool2',-774.2,883.3,T2,'path')
def cams(B,g):
    c=lambda n,e,a,f=62,**k:B.cam(n,(W(e[:2])[0][0],e[2],W(e[:2])[0][1]),(W(a[:2])[0][0],a[2],W(a[:2])[0][1]),f,**k)
    c('aerial',(-900,870,48),(-828,820,4),58); c('plaza',(-886,820,7.2),(-866,808,5.6),66); c('front',(-840,853,6.1),(-800,882,5.2),62); c('surf',(-802.4,880.0,6.05),(-796.6,889.6,5.6),66); c('clubhouse',(-836.8,806.6,8.9),(-815,802,8.8),70); c('pool2',(-790.5,864.4,8.1),(-762,888,6.6),66); c('tip',(-881,806.4,6.0),(-889,811,5.2),58); c('stair',(-868,822.4,6.0),(-858,812,8.2),70); c('road',(-834,828,6.2),(-822,806,8),66); c('courts',(-789.4,812,13),(-806,832,7),62)
if __name__=='__main__': build().finish(rays=26,maxd=(60,190,None))
