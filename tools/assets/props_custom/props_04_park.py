from kit import *
from parts import *
from props_01_lights import anchor
from props_02_street import slat
PK='park'; PG_='playground'
def bolts4(x,z,w,y=.012,s=.010): [screw('galv',x+sx*w,y,z+sz*w,s,'y',hexa=True) for sx in(-1,1) for sz in(-1,1)]
@prop('fountain_small',PK,(2.7,1.85,2.7),mass=3200,mat='stone',anchored=True,breaks=(12,'stone'),lods=4,notes='water jets: runtime may add particles at [0,1.80,0] and drips from r=0.55 y=1.28')
def f():
    C_='concrete'; k=40
    prism(C_,[(1.35*math.cos(math.radians(a)),1.35*math.sin(math.radians(a))) for a in np.arange(8)*45+22.5],0,.09,'xz',b=.02)
    lathe(C_,[(1.22,.09),(1.22,.13),(1.17,.17),(1.17,.36),(1.20,.40),(1.25,.43),(1.26,.47),(1.25,.51),(1.20,.525),(1.02,.525),(1.00,.50),(1.00,.16),(.0,.15)],k,crease=35)
    lathe('mosaic',[(1.1705,.185),(1.1705,.345)],k,g=False) if L()<3 else None; lathe('mosaic*0.8',[(.995,.45),(.995,.17),(0,.165)],k,g=False)
    lathe(C_,[(.30,.15),(.30,.24),(.25,.28),(.17,.34),(.13,.50),(.12,.66),(.15,.80),(.13,.90),(.16,1.0),(.30,1.10),(.50,1.20),(.56,1.27),(.565,1.30),(.54,1.31),(.50,1.285),(.30,1.20),(.10,1.17),(.09,1.17),(.085,1.30),(.11,1.36),(.07,1.42),(.06,1.55),(.10,1.62),(.17,1.69),(.18,1.72),(.16,1.725),(.10,1.70),(.02,1.69),(.02,1.76),(0,1.76)],30,crease=45)
    dqw=lambda r,y: lathe('water',[(r,y),(0,y+.0005)],32,g=False); dqw(.998,.44); dqw(.51,1.288); dqw(.155,1.722)
    if L()<2:
        n=14 if L()==0 else 7
        for i in range(n): a=2*PI*i/n+rnd(-.1,.1); t=np.linspace(0,1,7); r=.56+.17*t; y=1.30-.86*t**2; surf('water',lambda u,v,a=a:((.56+.17*v)*np.sin(a+(u-.5)*.16*(1-.5*v)),1.302-.86*v**2,(.56+.17*v)*np.cos(a+(u-.5)*.16*(1-.5*v))),2,6,two=True)
        sphere('water',.05,0,1.80,0,10,sy=1.5); [tube('water',[(.0,1.76,0)]+[(.16*t*math.sin(a),1.76+.18*t*(1.0)-.24*t*t,.16*t*math.cos(a)) for t in(.3,.6,.9,1.1)],.009,5,g=False) for a in np.arange(5)*2*PI/5]
        [cyl('chrome',.018,.38,.46,.75*math.sin(a),.75*math.cos(a),s=8) for a in np.arange(6)*PI/3]
    ccyl(1.25,0,.52); ccyl(.3,.5,1.75); sup(.525,-.4,.4,1.02,1.2)
@prop('flagpole',PK,(2.2,9.1,.6),mass=140,anchored=True,breaks=(3,'metal'),lods=4,notes='node `flag` = cloth, hoist edge on the pole at x=0; wave it in a vertex shader by |x|')
def f():
    cb('concrete',0,0,0,.60,.30,.60,.02); cyl('concrete',.20,.30,.36,s=24,b=.01); anchor(.26,.36); lathe('paint#eceeec',[(.057,.378),(.055,2.0),(.045,5.5),(.030,8.85),(.034,8.86),(.034,8.90),(0,8.90)],18,crease=30); sphere('brass',.075,0,8.98,0,18); lathe('brass',[(.03,8.89),(.045,8.905),(.02,8.93)],14)
    cable('rope',(.05,1.3,.03),(.045,8.8,.02),0,.004,4,2); cable('rope',(.065,1.3,.03),(.055,8.8,.02),0,.004,4,2); box('steel_brushed',.05,.085,1.22,1.27,.0,.055,.004) if L()<2 else None
    with node('flag',(.045,7.12,0),type='cloth',axis='y'):
        fn=lambda u,v:(.05+2.05*u-.08*u*np.sin(v*3),7.12+1.42*(v)-.17*u*u,.13*np.sin(u*9.5+v*1.3)*u**.6+.04*np.sin(u*17-v*2)*u); surf('a_textile',fn,22,5,two=True,raw=rect('a_textile:flag')[1])
        [cyl('steel_brushed',.012,8.54+0*i,8.56,.052,.0,s=8) for i in(0,1)] if L()==0 else None
    ccyl(.06,.3,8.9); cbox(-.3,.3,0,.36,-.3,.3)
@prop('balustrade_malecon',PK,(2.0,.98,.34),mass=520,mat='stone',anchored=True,breaks=(9,'stone'),notes='chain every 2.0 m along x; pier at x=-1 (half) and x=+1 (half)')
def f():
    C_='paint_aged#d9cfb8'; prism(C_,[(-.17,0),(.17,0),(.17,.10),(.14,.13),(-.14,.13),(-.17,.10)],-1,1,'zy',b=.006); prism(C_,[(-.13,.80),(.13,.80),(.17,.84),(.17,.90),(.14,.955),(.06,.975),(-.06,.975),(-.14,.955),(-.17,.90),(-.17,.84)],-1,1,'zy',b=.006)
    for s in(-1,1): box(C_,s*1-(.13 if s>0 else 0),s*1+(0 if s>0 else .13),.13,.80,-.13,.13,.008); box(C_,s*1-(.10 if s>0 else -.03),s*1+(-.03 if s>0 else .10),.20,.73,.128,.138,.004) if L()<2 else None
    P=[(.055,.13),(.075,.135),(.075,.17),(.05,.185),(.045,.20),(.072,.26),(.083,.33),(.078,.40),(.05,.52),(.036,.62),(.034,.68),(.05,.70),(.05,.72),(.036,.735),(.062,.76),(.075,.765),(.075,.80)]
    for i in range(7): lathe(C_,P if L()<2 else P[1::3]+[P[-1]],16,-.75+i*.25,0,0,crease=45,mn=5)
    cbox(-1,1,0,.98,-.16,.16); sup(.975,-1,1,-.06,.06)
@prop('railing_malecon',PK,(2.0,1.12,.16),mass=46,anchored=True,breaks=(4,'metal'),notes='chain every 2.0 m along x; post at x=-1; add railing_malecon_end for the last post')
def f(): rail(-1)
def rail(x,only=False):
    B='paint_aged#e6e9e6'
    prism(B,[(-.055,0),(.035,0),(.030,.92),(.055,1.06),(.02,1.08),(-.02,1.06),(-.035,.92)],x-.007,x+.007,'zy',b=.002); cb('galv',x,0,-.01,.13,.012,.16,.002); bolts4(x,-.01,.045)
    if L()==0: [cyl(B,.030,y-.0,y+.001,x,0,s=8) for y in()]
    if not only:
        tube('steel_brushed',[(-1,1.085,.018),(1,1.085,.018)],.0245,14); 
        for i,y in enumerate((.18,.34,.50,.66,.82)): tube(B,[(-1,y,.0),(1,y,.0)],.010,8)
        tube(B,[(-1,.95,.0),(1,.95,.0)],.014,8); cbox(-1,1,0,1.1,-.04,.05)
    else: cyl('steel_brushed',.0245,x-.008,x+.03,1.085,.018,axis='x',s=14); cbox(x-.05,x+.05,0,1.1,-.05,.05)
@prop('railing_malecon_end',PK,(.13,1.1,.16),mass=6,anchored=True,variantOf='railing_malecon')
def f(): rail(0,True)
@prop('viewpoint_binocular',PK,(.62,1.62,.62),mass=85,anchored=True,breaks=(3,'metal'),notes='node `head` yaws/pitches; eyepieces face -z, objective lenses +z')
def f():
    B='paint_aged#1f5f8a'; lathe('iron_cast',[(.26,0),(.26,.03),(.20,.05),(.10,.09),(.075,.16),(.065,.90),(.085,.93),(.09,.98),(.05,1.02),(.045,1.10)],24,crease=40); [screw('galv',.21*math.cos(a),.035,.21*math.sin(a),.014,'y',hexa=True) for a in np.arange(4)*PI/2+.5]; box('concrete',-.31,.31,-.02,.0,-.31,.31,.004)
    if L()<2: box('diamond_plate',-.18,.18,.13,.15,-.42,-.12,.004); prism('iron_cast',[(-.30,.13),(-.08,.13),(-.08,.05)],-.012,.012,'zy')
    with node('head',(0,1.12,0),type='gimbal',axis='y',range=(-170,170)):
        prism(B,[(-.11,1.10),(.11,1.10),(.11,1.16),(.06,1.20),(-.06,1.20),(-.11,1.16)],-.045,.045,b=.006); sdf(B,S.u(S.box((0,1.36,0),(.17,.115,.19),.055),S.cyl((-.085,1.38,.20),.066,.09,2,.01),S.cyl((.085,1.38,.20),.066,.09,2,.01),S.box((0,1.22,0),(.06,.06,.05),.02),k=.035),(-.22,1.12,-.24),(.22,1.52,.34),.010,2600,key='h')
        for s in(-1,1): lathe('chrome',[(.062,.29),(.070,.295),(.070,.31),(.060,.312),(.056,.300)],22,s*.085,1.38,0,axis='z'); lathe('glass_tint',[(.057,.300),(0,.306)],20,s*.085,1.38,0,axis='z',g=False); dq('plastic#07080a',(s*.085,1.38,.296),.09,.09); lathe('rubber',[(.018,-.24),(.030,-.235),(.034,-.215),(.026,-.185),(.026,-.17)][::-1] if False else [(.026,.17),(.026,.185),(.034,.215),(.030,.235),(.018,.24)],14,s*.034,1.40,0,axis='z') if False else None
        with at(0,1.40,0,ry=180): [lathe('rubber',[(.026,.17),(.026,.195),(.033,.215),(.030,.235),(.017,.238),(0,.232)],14,s*.033,0,0,axis='z') for s in(-1,1)]; box('steel_brushed',-.055,.055,-.15,-.075,.185,.196,.004); box('plastic#0a0b0c',.012,.022,-.13,-.10,.1962,.1966,0); dq('a_panel:serial',(-.022,-.112,.1966),.05,.035)
        [tube('chrome',[(s*.16,1.34,-.05),(s*.215,1.34,-.05),(s*.215,1.34,-.16)],.011,8,fil=.03) for s in(-1,1)]
    ccyl(.2,0,1.5)
RD='paint#d1361f';YL='paint#efb41c';BL='paint#2272b8';GN='paint#3f9a4a'
def scr_tube(m,p,r=.024,s=10,**k): tube(m,p,r,s,**k)
@prop('playground_slide',PG_,(.95,2.25,3.4),mass=160,anchored=True,breaks=(6,'plastic'),lods=4)
def f():
    # platform at y=1.35, ladder at -z, chute towards +z
    for x in(-.38,.38):
        for z in(-.95,-.25): tube(BL,[(x,0,z),(x,2.05,z)],.030,12); sphere(YL,.038,x,2.06,z,12); lathe('concrete',[(.08,-.01),(.08,.02),(.03,.03)],12,x,0,z)
    box('diamond_plate#c9ccd0',-.40,.40,1.32,1.35,-.98,-.22,.004); sup(1.35,-.36,.36,-.95,-.25)
    for x in(-.38,.38): tube(YL,[(x,1.95,-.95),(x,1.95,-.25)],.018,8); tube(YL,[(x,1.62,-.95),(x,1.62,-.25)],.014,8); [tube(YL,[(x,1.35,z),(x,1.95,z)],.009,6) for z in(-.78,-.60,-.42)] if L()<2 else None
    surf('plastic#efb41c',lambda u,v:((u-.5)*.9,2.0+.32*np.sin(u*PI),-.98+.76*v),12,1,thick=.018); 
    # ladder
    for x in(-.24,.24): tube(RD,[(x,0,-1.62),(x,1.36,-.98),(x,1.95,-.93)],.018,10,fil=.12)
    for i in range(5): y=.24+i*.235; z=-1.62+.64*y/1.36; box('diamond_plate#c9ccd0',-.24,.24,y-.012,y+.012,z-.05,z+.05,.004)
    # chute
    pth=cr([(0,1.36,-.24),(0,1.28,-.02),(0,.98,.42),(0,.62,.94),(0,.34,1.36),(0,.25,1.68),(0,.24,1.98)],4); w=.24; P_='plastic#d1361f'
    sec=[(-w-.03,.15),(-w-.02,.17),(-w,.17),(-w+.01,.05),(-w+.05,.012),(0,0),(w-.05,.012),(w-.01,.05),(w,.17),(w+.02,.17),(w+.03,.15),(w+.012,.03),(w-.04,-.012),(0,-.02),(-w+.04,-.012),(-w-.012,.03)][::-1]; tube(P_,pth,sec=[(a,b) for a,b in sec],up=(0,1,0),crease=50,g=True)
    [tube(BL,[(s*.2,0,1.42),(s*.2,.32,1.36)],.020,8) for s in(-1,1)]; tube(BL,[(-.2,.31,1.365),(.2,.31,1.365)],.016,8); dq('a_street:juegos',(0,1.02,-.22),.5,.34,off=.02) if False else None
    cbox(-.40,.40,1.30,1.36,-.98,-.22); [cbox(x-.03,x+.03,0,2.05,z-.03,z+.03) for x in(-.38,.38) for z in(-.95,-.25)]; chull([(x,y,z) for x in(-.27,.27) for y,z in((1.40,-.22),(1.2,-.22),(.44,1.3),(.2,1.3),(.42,2.0),(.2,2.0))])
def chain(p0,p1,r=.004,mat='galv'):
    """welded chain (alternating oval links), falls back to a rod"""
    p0=np.array(p0,float);p1=np.array(p1,float); d=np.linalg.norm(p1-p0)
    if L()>0: rod(mat,p0,p1,r*.9,4,caps=False); return
    n=int(d/(r*7.4)); 
    if n>34: rod(mat,p0,p1,r*1.1,5,caps=False); return
    u=(p1-p0)/d; 
    for i in range(n):
        c=p0+u*(i+.5)*d/n; a=np.cross(u,[0,0,1] if i%2 else [1,0,0]); a/=np.linalg.norm(a); l=d/n*.66; t=np.linspace(0,2*PI,8,endpoint=False); tube(mat,[c+u*l*math.cos(q)+a*r*1.7*math.sin(q) for q in t],r*.62,4,closed=True,g=False)
@prop('playground_swing',PG_,(3.1,2.3,1.6),mass=120,anchored=True,breaks=(5,'metal'),lods=4,notes='nodes seat_a, seat_b swing about x at y=2.16')
def f():
    tube(BL,[(-1.45,2.18,0),(1.45,2.18,0)],.038,14)
    for s in(-1,1): tube(RD,[(s*1.42,2.20,.02),(s*1.52,0,.78)],.030,12); tube(RD,[(s*1.42,2.20,-.02),(s*1.52,0,-.78)],.030,12); tube(RD,[(s*1.48,.95,.45),(s*1.48,.95,-.45)],.018,8); cyl(YL,.055,min(s*1.36,s*1.48),max(s*1.36,s*1.48),2.18,0,axis='x',s=16); [lathe('concrete',[(.09,-.01),(.09,.02),(.03,.03)],12,s*1.52,0,z) for z in(-.78,.78)]
    for k,x in(('seat_a',-.68),('seat_b',.68)):
        with node(k,(x,2.15,0),type='hinge',axis='x',range=(-55,55)):
            for s in(-1,1): cyl('galv',.014,2.115,2.145,x+s*.21,0,s=10); rod('galv',(x+s*.21,2.12,0),(x+s*.215,.50,0),.0045,5) if L()>0 else [chain((x+s*.21,2.12,0),(x+s*.213,1.2,0),.0055),chain((x+s*.213,1.2,0),(x+s*.215,.50,0),.0055)]
            surf('rubber',lambda u,v:(x+(u-.5)*.46,.46-.045*np.sin(u*PI)+.0*v,(v-.5)*.17),10,1,thick=.016,flip=True)
    [cbox(s*1.47-.08,s*1.47+.08,0,2.2,-.78,.78) for s in(-1,1)]; cbox(-1.45,1.45,2.14,2.22,-.04,.04)
@prop('playground_climber',PG_,(2.6,1.6,2.6),mass=130,anchored=True,breaks=(6,'metal'),lods=4)
def f():
    R=1.28; cs=[RD,YL,BL,GN]; n=10; hs=[0,.55,1.03,1.38,1.56]; rs=[math.sqrt(max(0,1-(h/1.58)**2))*R for h in hs]; P=[[(r*math.cos(2*PI*(i+.5*(j%2))/n),h,r*math.sin(2*PI*(i+.5*(j%2))/n)) for i in range(n)] for j,(h,r) in enumerate(zip(hs,rs))]
    for j in range(len(hs)):
        for i in range(n):
            if j>0: tube(cs[j%4],[P[j][i],P[j][(i+1)%n]],.0155,8,caps=False)
            if j<len(hs)-1:
                a,b=((i,i),(i,(i-1)%n)) if j%2==0 else ((i,(i+1)%n),(i,i)); tube(cs[(j+1)%4],[P[j][a[0]],P[j+1][a[1]]],.0155,8,caps=False); tube(cs[(j+1)%4],[P[j][b[0]],P[j+1][b[1]]],.0155,8,caps=False)
            if L()<2: sphere('steel_brushed',.026,*P[j][i],10)
    [lathe('concrete',[(.09,-.01),(.09,.02),(.03,.03)],12,p[0],0,p[2]) for p in P[0]] if L()<2 else None; chull([(R*math.cos(a)*q,h,R*math.sin(a)*q) for a in np.arange(8)*PI/4 for q,h in((1,0),(.75,1.03),(.25,1.56))])
@prop('playground_seesaw',PG_,(2.9,1.0,.5),mass=62,anchored=True,breaks=(4,'wood'),notes='node `beam` rocks about z +-16 deg')
def f():
    for s in(-1,1): tube(BL,[(s*.30,0,.20*0+s*.0),(0,.56,.0)],.026,12) if False else None; tube(BL,[(-.28,0,s*.17),(0,.56,s*.13),(.28,0,s*.17)],.024,12,fil=.08); [lathe('concrete',[(.07,-.01),(.07,.02),(.026,.03)],12,x,0,s*.17) for x in(-.28,.28)]
    cyl('galv',.020,-.18,.18,0,.55,axis='z',s=12)
    with node('beam',(0,.55,0),type='hinge',axis='z',range=(-16,16)):
        with at(0,.55,0,rz=14):
            prism(YL,rrect(.12,.075,.015,2,0,.02),-1.40,1.40,'zy',b=.003); cyl('metal_dark',.034,-.07,.07,0,0,axis='z',s=14)
            for s in(-1,1): box('plastic#2272b8',s*1.18-.17,s*1.18+.17,.058,.095,-.15,.15,.015); tube(RD,[(s*.86,.055,0),(s*.86,.32,0)],.014,8); tube(RD,[(s*.86,.32,-.17),(s*.86,.32,.17)],.013,8); [cyl('rubber',.018,min(z,z+q),max(z,z+q),s*.86,.32,axis='z',s=8) for z,q in((.10,.08),(-.10,-.08))]; lathe('rubber',[(0,-.10),(.05,-.09),(.06,-.05),(.05,-.018)],12,s*1.30,0,0)
    cbox(-1.4,1.4,.3,.75,-.1,.1); cbox(-.3,.3,0,.6,-.18,.18)
G1='paint#e9a81c';G2='paint#1c6f78'
def gbase(x,z,w=.22): cb('galv',x,0,z,w,.012,w,.002); bolts4(x,z,w*.36,.012,.012); [lathe('plastic#1a1c1e',[(.018,.012),(.018,.028),(0,.034)],10,x+sx*w*.36,0,z+sz*w*.36) for sx in(-1,1) for sz in(-1,1)] if L()==0 else None
@prop('gym_out_a','gym_outdoor',(1.35,1.75,.7),mass=95,anchored=True,breaks=(5,'metal'),lods=4,notes='air walker; nodes leg_l, leg_r swing about x at y=1.20',seats=[dict(pos=[0,.30,0],yaw=0,pose='stand')])
def f():
    for s in(-1,1): gbase(s*.52,0); cyl(G2,.057,.012,1.32,s*.52,0,s=20); sphere(G2,.057,s*.52,1.32,0,16,a0=0); 
    tube(G1,[(-.52,1.16,0),(.52,1.16,0)],.030,14); tube(G1,[(-.52,1.24,.0),(-.52,1.55,.10),(.52,1.55,.10),(.52,1.24,.0)],.019,12,fil=.12); [cyl('rubber',.024,x-.09,x+.09,1.55,.10,axis='x',s=12) for x in(-.22,.22)]
    for k,x,a in(('leg_l',-.17,18),('leg_r',.17,-18)):
        with node(k,(x,1.16,0),type='hinge',axis='x',range=(-35,35)):
            with at(x,1.16,0,rx=a): cyl(G2,.046,-.07,.07,0,0,axis='x',s=16); tube(G1,[(0,0,0),(0,-.86,0)],.020,12); box('diamond_plate#30363a',-.075,.075,-.885,-.865,-.17,.17,.006); [box('plastic#1a1c1e',-.08,.08,-.88,-.82,z-.01,z+.01,.004) for z in(-.17,.17)]; lathe('plastic#1a1c1e',[(0,.072),(.035,.074),(.038,.085),(0,.09)],12,0,0,0,axis='x') if L()<2 else None
    with at(.52,0,0): box('plastic#e8ebe8',-.0,.0,0,0,0,0) if False else None
    sign('a_street:gym_inst',-.52,.98,.062,.17,.22); [cbox(s*.52-.06,s*.52+.06,0,1.35,-.06,.06) for s in(-1,1)]; cbox(-.52,.52,1.1,1.56,-.03,.12)
@prop('gym_out_b','gym_outdoor',(1.0,1.75,1.55),mass=110,anchored=True,breaks=(5,'metal'),lods=4,notes='seated pull-down/chest press; node `lever` pivots about x at y=1.62',seats=[dict(pos=[0,.50,-.18],yaw=0)])
def f():
    gbase(0,.42,.26); cyl(G2,.057,.012,1.66,0,.42,s=20); sphere(G2,.057,0,1.66,.42,16,a0=0); tube(G1,[(0,.30,.40),(0,.34,-.02),(0,.44,-.18)],.028,12,fil=.12); sdf('plastic#1c6f78',S.u(S.box((0,.47,-.18),(.20,.018,.17),.016),S.box((0,.72,-.36),(.19,.24,.016),.015,R=Rm('x',-10)[:3,:3]),k=.05),(-.25,.40,-.45),(.25,1.0,.05),.012,900,key='s'); tube(G1,[(0,.44,-.18),(0,.52,-.42),(0,.80,-.40)],.022,10,fil=.06); [tube(G1,[(0,.20,.42),(s*.16,.16,.46)],.016,8) for s in(-1,1)]; [box('diamond_plate#30363a',s*.16-.06,s*.16+.06,.145,.165,.38,.56,.005) for s in(-1,1)]
    with node('lever',(0,1.58,.42),type='hinge',axis='x',range=(-25,30)):
        cyl(G2,.050,-.09,.09,1.58,.42,axis='x',s=16); tube(G1,[(0,1.60,.42),(0,1.66,.12),(0,1.50,-.12)],.026,12,fil=.10); tube(G1,[(-.44,1.36,-.26),(-.36,1.52,-.12),(.36,1.52,-.12),(.44,1.36,-.26)],.019,12,fil=.06); [rod('rubber',(s*.44,1.36,-.26),(s*.405,1.43,-.195),.024,12) for s in(-1,1)]; tube(G1,[(0,1.56,.42),(0,1.30,.66)],.022,10); cyl('iron_cast',.10,-.05,.05,1.28,.68,axis='x',s=20)
    sign('a_street:gym_inst',0,1.05,.482,.17,.22) if True else None; ccyl(.06,0,1.7,0,.42); cbox(-.2,.2,0,.98,-.42,.05)
@prop('gym_out_c','gym_outdoor',(1.5,1.65,.8),mass=100,anchored=True,breaks=(5,'metal'),lods=4,notes='double tai-chi wheels; nodes wheel_l/wheel_r spin about their axis')
def f():
    gbase(0,0,.28); cyl(G2,.062,.012,1.52,0,0,s=20); sphere(G2,.062,0,1.52,0,16,a0=0); tube(G1,[(-.44,1.02,.0),(-.20,1.22,.0),(.20,1.22,.0),(.44,1.02,.0)],.026,12,fil=.10)
    for k,s in(('wheel_l',-1),('wheel_r',1)):
        with at(s*.44,1.02,0,rx=-18): cyl(G2,.038,-.04,.10,0,0,axis='z',s=16)
        with node(k,(s*.44,1.02,0),type='spin',axis='z',tilt=-18):
            with at(s*.44,1.02,0,rx=-18): 
                q=np.linspace(0,2*PI,seg(36,12),endpoint=False); tube(G1,np.c_[.27*np.cos(q),.27*np.sin(q),np.full(len(q),.14)],.016,10,closed=True,g=False); cyl('plastic#1a1c1e',.05,.10,.155,0,0,axis='z',s=16)
                for i in range(4): a=PI/2*i+.4; tube(G1,[(0,0,.13),(.27*math.cos(a),.27*math.sin(a),.14)],.012,8)
                for i in range(2): a=PI*i+.4; cyl('rubber',.022,.15,.25,.20*math.cos(a),.20*math.sin(a),axis='z',s=12)
    sign('a_street:gym_inst',0,.80,.067,.17,.22); ccyl(.07,0,1.5); cbox(-.7,.7,.72,1.32,.0,.25)
@prop('pingpong_concrete',PK,(2.74,.92,1.525),mass=1100,mat='stone',anchored=True,breaks=(7,'stone'),lods=4)
def f():
    box('concrete',-1.37,1.37,.70,.76,-.7625,.7625,.010); sup(.76,-1.35,1.35,-.74,.74); box('paint_aged#2c6f86',-1.355,1.355,.7595,.7606,-.7475,.7475,0,skip='-y'); [box('paint#f2f2ee',*a,.7600,.7612,*b,0,skip='-y') for a,b in(((-1.355,1.355),(-.7475,-.7275)),((-1.355,1.355),(.7275,.7475)),((-1.355,-1.335),(-.7475,.7475)),((1.335,1.355),(-.7475,.7475)),((-1.355,1.355),(-.0015,.0015)))]
    for s in(-1,1): prism('concrete',[(-.52,0),(.52,0),(.44,.70),(-.44,.70)],s*.85-.06,s*.85+.06,'zy',b=.012)
    prism('steel_perf#aab0b0',[(-.80,.76),(.80,.76),(.80,.905),(-.80,.905)],-.0015,.0015,'zy',b=0); box('steel_brushed',-.008,.008,.905,.920,-.80,.80,.002); [box('steel_brushed',-.008,.008,.72,.92,z-.008,z+.008,.002) for z in(-.80,.80)]; cbox(-1.37,1.37,.70,.76,-.76,.76); [cbox(s*.85-.06,s*.85+.06,0,.7,-.5,.5) for s in(-1,1)]; cbox(-.01,.01,.76,.92,-.8,.8)
@prop('chess_table',PK,(1.75,.78,1.75),mass=520,mat='stone',anchored=True,breaks=(6,'stone'),seats=[dict(pos=[.68*math.sin(a),.46,.68*math.cos(a)],yaw=round(a+PI,3)) for a in np.arange(4)*PI/2])
def f():
    lathe('concrete',[(.24,0),(.24,.04),(.13,.10),(.11,.30),(.12,.62),(.24,.70)],26,crease=40); prism('terrazzo#d8d4c8',rrect(.80,.80,.04,3),.70,.765,'xz',b=.010); dq('a_games:chess',(0,.765,0),.50,.50,'+y'); sup(.766,-.38,.38,-.38,.38)
    for a in np.arange(4)*PI/2: x,z=.68*math.sin(a),.68*math.cos(a); lathe('concrete',[(.15,0),(.15,.03),(.10,.08),(.09,.25),(.13,.38)],20,x,0,z,crease=40); cyl('terrazzo#d8d4c8',.165,.38,.46,x,z,s=24,b=.012); ccyl(.16,0,.46,x,z)
    # The activity places all 32 movable pieces. The concrete table stays
    # empty between games, as it does when the chess players pack up.
    ccyl(.12,0,.7); cbox(-.4,.4,.7,.766,-.4,.4)
@prop('basket_hoop',PK,(1.8,3.95,1.7),mass=230,anchored=True,breaks=(5,'metal'),lods=4,notes='rim centre at [0,3.05,.52]; board front at z=.12')
def f():
    P_='paint_aged#2c4f7a'; cb('concrete',0,-.02,-1.15,.55,.10,.55,.012); tube(P_,[(0,.0,-1.15),(0,2.95,-1.15),(0,3.35,-.70),(0,3.35,.02)],.057,16,fil=.35,fs=6); tube(P_,[(0,2.55,-1.12),(0,3.22,-.10)],.024,10); tube(P_,[(-.55,3.55,.03),(0,3.35,-.35),(.55,3.55,.03)],.018,8); tube(P_,[(-.45,3.05,.03),(0,3.34,-.25),(.45,3.05,.03)],.018,8)
    box('wood_paint#f2f2ee',-.90,.90,2.90,3.95,.06,.10,.006); dq('a_games:bb',(0,3.425,.10),1.78,1.03,off=.0008); frame(P_,-.91,.91,2.89,3.96,.045,.062,.05) if L()<2 else None
    R_='paint_aged#d8501c'; q=np.linspace(0,2*PI,seg(32,12),endpoint=False); tube(R_,np.c_[.2285*np.cos(q),np.full(len(q),3.05),.52+.2285*np.sin(q)],.0095,8,closed=True,g=False); box(R_,-.08,.08,2.98,3.10,.10,.112,.002); [tube(R_,[(s*.06,3.04,.11),(s*.16,3.05,.52-.165)],.009,6) for s in(-1,1)]; tube(R_,[(0,2.99,.11),(0,3.04,.295)],.008,6)
    lathe('net',[(.13,2.66),(.135,2.78),(.17,2.92),(.226,3.045)],16,0,0,.52,g=False)
    cyl('foam' if False else 'canvas#c83a20',.10,.08,1.9,0,-1.15,s=18,b=.02); cbox(-.9,.9,2.9,3.95,.04,.12); ccyl(.10,0,3.0,0,-1.15); cbox(-.06,.06,3.0,3.4,-1.15,.05)
@prop('goal_futsal',PK,(3.16,2.08,1.1),mass=58,anchored=True,breaks=(4,'metal'),lods=4,notes='mouth faces +z')
def f():
    W_='paint_aged#ecece6'; r=.04
    for s in(-1,1): tube(W_,[(s*1.54,0,.45),(s*1.54,2.04,.45)],r,16); tube('galv',[(s*1.54,2.03,.45),(s*1.54,2.0,-.10),(s*1.54,.02,-.55)],.016,8,fil=.12); tube('galv',[(s*1.54,.02,-.55),(s*1.54,.02,.45)],.016,8); [box('paint#c8201a',s*1.54-.0405,s*1.54+.0405,y,y+.20,.4095,.4905,0) for y in()]
    tube(W_,[(-1.58,2.04,.45),(1.58,2.04,.45)],r,16); tube('galv',[(-1.54,.02,-.55),(1.54,.02,-.55)],.016,8); 
    if L()<2: [lathe('paint_aged#b8261c',[(r+.0008,y),(r+.0008,y+.20)],16,s*1.54,0,.45,g=False) for s in(-1,1) for y in(.2,.6,1.0,1.4,1.8)]; [lathe('paint_aged#b8261c',[(r+.0008,x),(r+.0008,x+.20)],16,0,2.04,.45,axis='x',g=False) for x in(-1.3,-.9,-.5,-.1,.3,.7,1.1)]
    Z=lambda t: np.interp(t,[0,.25,1],[.42,-.10,-.55]); Y=lambda t: np.interp(t,[0,.25,1],[2.02,1.99,.03]); sg=lambda u,v:.05*np.sin(u*PI)*np.sin(v*PI)
    surf('net',lambda u,v:((u-.5)*3.06,Y(v)-sg(u,v)*.6,Z(v)-sg(u,v)*2),6,8,uvs=(3.06*.55,2.7*.55),flip=True)
    for s in(-1,1): V=[(s*1.54,.03,.42),(s*1.54,.03,-.54),(s*1.54,1.98,-.10),(s*1.54,2.0,.42)]; emit('net',V,[(s,0,0)]*4,np.array([(v[2],-v[1]) for v in V])*.55,[(0,1,2),(0,2,3)] if s<0 else [(0,2,1),(0,3,2)])
    [cbox(s*1.54-.05,s*1.54+.05,0,2.05,-.5,.5) for s in(-1,1)]; cbox(-1.58,1.58,2,2.08,.41,.49); cbox(-1.5,1.5,0,1.9,-.58,-.50)
@prop('tennis_net',PK,(12.8,1.12,.2),mass=70,anchored=True,breaks=(3,'fabric'),lods=4)
def f():
    G_='paint_aged#1f4a34'; [cyl(G_,.045,0,1.09,s*6.36,0,s=18) for s in(-1,1)]; [lathe('metal_dark',[(.046,1.09),(.05,1.10),(.03,1.12),(0,1.12)],16,s*6.36,0,0) for s in(-1,1)]; box('metal_dark',6.40,6.45,.72,.86,-.03,.03,.004); tube('galv',[(6.45,.79,0),(6.50,.79,0),(6.50,.79,.10)],.007,6)
    h=lambda x: 1.07-.156*(1-np.abs(x)/6.36)**1.0; n=seg(20,4)*2; xs=np.linspace(-6.31,6.31,n+1); V=[];U=[]
    for x in xs: V+=[(x,.04,0),(x,h(x),0)]; U+=[(x*.55,-.04*.55),(x*.55,-h(x)*.55)]
    F=[]; [F.extend([(2*i,2*i+2,2*i+3),(2*i,2*i+3,2*i+1)]) for i in range(n)]; emit('net#26292a',V,[(0,0,1)]*len(V),U,F)
    prev=[(x,h(x),0) for x in xs]; tube('canvas#f0f0ea',prev,sec=[(.010,-.045),(.010,.012),(-.010,.012),(-.010,-.045)],up=(0,1,0),g=False); box('canvas#f0f0ea',-.028,.028,.0,.915,-.006,.006,0); box('canvas#f0f0ea',-6.31,-6.26,.04,1.05,-.004,.004,0); box('canvas#f0f0ea',6.26,6.31,.04,1.05,-.004,.004,0); cbox(-6.4,6.4,0,1.0,-.03,.03)
@prop('cat_shelter',PK,(1.35,.95,.62),mass=48,mat='wood',anchored=True,breaks=(8,'wood'),notes='three-door community shelter, Parque Kennedy')
def f():
    W_='wood_paint#3f7f5a'; T_='wood_paint#e8dcc0'
    for x in(-.60,0,.60): box('wood_ext',x-.03,x+.03,0,.12,-.24,.24,.004)
    box(W_,-.66,.66,.12,.145,-.27,.27,.003); box(W_,-.65,.65,.145,.62,-.27,-.25,.002)
    n=3; hs=[circ(.105,18,-.43+i*.43,.345) for i in range(n)]; arch=[[(-.43+i*.43-.10,.19),(-.43+i*.43+.10,.19)]+arc(-.43+i*.43,.34,.10,0,180,8) for i in range(n)]; prism(W_,[(-.65,.145),(.65,.145),(.65,.62),(-.65,.62)],.245,.265,b=.002,holes=arch)
    for s in(-1,1): prism(W_,[(-.27,.145),(.265,.145),(.265,.62),(0,.84),(-.27,.62)],s*.65-.010,s*.65+.010,'zy',b=.002)
    for x in(-.215,.215): box('wood_pine',x-.008,x+.008,.145,.60,-.25,.245,0)
    for s in(-1,1):
        with at(0,.845,0,rx=s*39.2): [box('wood_paint#a8482c',-.70,.70,-.006+.006*(i%2),.010+.006*(i%2),min(s*(.0+i*.10),s*(.112+i*.10)),max(s*(.0+i*.10),s*(.112+i*.10)),.003) for i in range(4 if L()<2 else 1)] if L()<2 else box('wood_paint#a8482c',-.70,.70,-.006,.012,min(0,s*.40),max(0,s*.40),0)
    box('wood_paint#8a3a22',-.71,.71,.85,.875,-.03,.03,.004); 
    for i in range(3):
        if L()<2: cushion('canvas#c9b48a',.34,.07,.40,-.43+i*.43,.146,-.02,wr=.01,seed=i)
        if L()<3:
            g_=8 if L()<2 else 4
            with keep(): prism(T_,[(-.43+i*.43-.125,.19),(-.43+i*.43-.10,.19)]+arc(-.43+i*.43,.34,.10,180,0,g_)+[(-.43+i*.43+.10,.19),(-.43+i*.43+.125,.19)]+arc(-.43+i*.43,.34,.125,0,180,g_),.265,.275,b=.001)
    with at(0,.70,.266): box(T_,-.20,.20,-.085,.05,-.012,.004,.002);  text('wood_paint#3f7f5a','GATITOS',.042,.004,0,-.042,.004) if L()<2 else None
    dq('a_stick:gato',(.6605,.42,0),.15,.20,'+x',rot=-3)
    cbox(-.68,.68,0,.87,-.3,.3)
@prop('cat_bowl',PK,(.19,.06,.19),mount='floor',mass=.3,mat='metal',knock=1,cat='small')
def f(): lathe('steel_smooth',[(0,.004),(.075,.004),(.092,0),(.094,.004),(.078,.052),(.076,.054),(.073,.050),(.060,.012),(0,.010)],28,crease=60); [sphere('crust#8a5a30',.0065,.045*math.sqrt(rnd())*math.cos(a),.017+rnd(0,.010),.045*math.sqrt(rnd())*math.sin(a),6,sy=.6) for a in np.random.default_rng(1).uniform(0,6.28,60)] if L()==0 else lathe('crust#8a5a30',[(.056,.016),(.03,.024),(0,.026)],12,g=False)
