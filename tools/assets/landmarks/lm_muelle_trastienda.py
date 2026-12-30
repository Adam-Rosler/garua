"""La Rosa Náutica: long pier on the breakwater with an original timber pavilion restaurant standing on piles (own design, not a copy of the real pavilion).
Facts used: OSM pier + deck outline, breakwater from the terrain model, 10-12 m overall height.  Own composition: octagonal dining hall with lantern, two-storey
end pavilion with a bar upstairs, east wing with foyer, bar, kitchen and the back room that gives the place its name.  y = metres above sea level."""
from lm import *; from parts import *; from stalls import *; from rooms import *; from market import pr,packs,shelves,wax
from shapely import affinity
LAP='lapboard#F1E7CD'; WHT='wood_paint#FBF6EA'; SHG='shingle#5F7376'; TEAL='wood_paint#2C6A70'; DKW='w:wood_deck'; PIL='timber#5B4C3C'; PIW='timber#2F3029'; RED='wood_paint#8C2F2A'; DK=4.60; CE='lapboard#F6F1E2'
K8=1/math.cos(PI/8)
def octa(cx,cz,ap): return Polygon([(cx+ap*K8*math.sin(PI/8+k*PI/4),cz+ap*K8*math.cos(PI/8+k*PI/4)) for k in range(8)])
def scallop(m,a,b,y,out=.0,drop=.24,w=.24,mat=WHT):
    """gingerbread fascia between plan points a->b (outside on the right hand)"""
    L=math.dist(a,b); n=max(1,round(L/w)); s=L/n
    with m.face(a,b,y),m.nosolid():
        with m.lod(L0|L1):
            pts=[(0,0)]; 
            for k in range(n): pts+=[(k*s+s*(.5-.5*math.cos(t)),-drop*.45-drop*.55*math.sin(t)) for t in(0,.7,PI/2,PI-.7)]
            pts+=[(L,-drop*.45),(L,0)]; m.panel(pts,mat,out+.02); m.panel(pts,mat,out,back=True)
        with m.lod(L0): [m.panel(Polygon(circle((k+.5)*s,-drop*.42,.032,6)),'plaster_hole',out+.022) for k in range(n)]
        with m.lod(L2): m.panel((0,-drop*.7,L,0),mat,out+.02)
def xrail(m,pts,y,h=1.0,every=2.0,skip=()):
    """timber railing with crossed infill; pts plan polyline, deck on the left hand side"""
    for j,(a,b) in enumerate(zip(pts[:-1],pts[1:])):
        L=math.dist(a,b)
        if j in skip or L<.25: continue
        n=max(1,round(L/every)); s=L/n
        with m.face(a,b,y):
            with m.nosolid():
                for k in range(n+(j==len(pts)-2)): m.box(k*s-.05,k*s+.05,0,h+.06,-.05,.05,WHT,skip='y'); 
                with m.lod(L0): [m.box(k*s-.07,k*s+.07,h+.06,h+.10,-.07,.07,WHT) for k in range(n)]
                m.box(0,L,h-.05,h,-.045,.045,WHT); m.box(0,L,.10,.16,-.03,.03,WHT)
                for k in range(n):
                    x0,x1=k*s+.05,(k+1)*s-.05
                    with m.lod(MID): 
                        for u0,u1 in(((x0,.16),(x1,h-.05)),((x0,h-.05),(x1,.16))): d=np.array([u1[0]-u0[0],u1[1]-u0[1]]); d=d/np.hypot(*d); q=np.array([-d[1],d[0]])*.026; m.prism(Polygon([(u0[0]-q[0],u0[1]-q[1]),(u1[0]-q[0],u1[1]-q[1]),(u1[0]+q[0],u1[1]+q[1]),(u0[0]+q[0],u0[1]+q[1])]),-.018 if u0[1]<.5 else -.002,.002 if u0[1]<.5 else .018,TEAL,back=TEAL)
                    with m.lod(L0): m.box((x0+x1)/2-.07,(x0+x1)/2+.07,h/2+.03-.07,h/2+.03+.07,-.026,.026,WHT,bevel=.01)
            m.wbox(0,L,0,h,-.05,.05,'wood')
def lamp2(m,x,z,y=DK,h=3.5):
    """pier lamp: fluted post, two globes"""
    with m.at(x,y,z):
        m.lathe([(.16,0),(.16,.10),(.10,.22),(.075,.5),(.062,h-.5),(.085,h-.42),(.055,h-.36),(.05,h),(0,h+.05)],10,'metal_paint#1F4C52')
        with m.nosolid():
            m.tube([(-.42,h-.05,0),(-.30,h-.22,0),(0,h-.30,0),(.30,h-.22,0),(.42,h-.05,0)],.022,'metal_paint#1F4C52',n=6)
            for s in(-1,1): m.lathe; ellipsoid(m,s*.42,h+.14,0,.17,.18,.17,'em_soft',n=12,k=7); 
            with m.lod(L0): [m.at(0,0,0) for _ in()]; [m.lathe([(.05,h-.07),(.10,h-.04),(.10,h-.01)],8,'metal_paint#1F4C52') for _ in(0,)]
def build():
    B=LM('muelle_trastienda',y0=0.0,lift=0.); m,i=B.m,B.i; gs=lambda x,z:float(B.gh(np.array([x],float),np.array([z],float))[0]); rs=np.random.RandomState(5); m._solid='wood'; i._solid='wood'
    D=Polygon([(-2.8,110.3),(-14.1,104.3),(-16.0,107.1),(-18.6,107.7),(-22.8,105.3),(-23.8,102.3),(-31.0,104.3),(-36.4,102.1),(-37.9,97.1),(-39.8,95.4),(-42.7,96.0),(-47.6,94.1),(-49.2,89.8),(-47.2,86.1),(-42.7,85.0),(-39.0,86.6),(-37.0,86.4),(-33.8,81.0),(-24.0,77.2),(-15.7,82.6),(-2.8,78.4)])
    H8=octa(-26.5,91.0,8.8); E8=octa(-43.3,90.5,4.1); LK=sbox(-39.21,88.8,-35.29,92.2); WG=sbox(-17.71,84.5,-3.6,101.5); U=unary_union([H8,E8,LK,WG]); PD=unary_union([sbox(-.2,-12.,6.4,113.5),Polygon([(-2.85,78.38),(-.1,79.2),(-.1,113.4),(-2.85,110.32)])]).buffer(.01,join_style=2); OR=unary_union([D.buffer(.02,join_style=2),PD])
    # ------------------------------------------------------------------ decks and piles
    m.floor(D.difference(U.buffer(-.1)),DK,DKW,grid=2.2,uvrot=PI/2); m.floor(D,DK-.10,PIL,down=True,grid=3.0,solid=False); m.floor(PD,DK,DKW,grid=2.4,uvrot=0.); m.floor(PD,DK-.10,PIL,down=True,grid=3.,solid=False)
    for a,b,L in edges(ring_xz(OR.simplify(.02))):                                                       # fascia beam
        with m.face(a,b): m.box(0,L,DK-.52,DK+.02,-.18,.02,PIL,solid=False)
    P0=Mesh('pile'); P0.cyl(0,0,.17,0,1,PIL,n=8,cap=False); pts=[]
    for ix in range(19):
        for iz in range(13):
            x,z=-48.5+ix*2.55+rs.uniform(-.08,.08),78.4+iz*2.6
            if D.buffer(-.35).contains(Point(x,z)): pts.append((x,z))
    for v in np.linspace(0,1,64)[:-1]: q=D.buffer(-.4).exterior.interpolate(v,normalized=True); (pts.append((q.x,q.y)) if q.x<-3.4 else None)
    with m.nosolid():
        for x,z in pts:
            g=gs(x,z)-.6; m.cyl(x,z,.165,1.3,DK-.45,PIL,n=8,cap=False); m.cyl(x,z,.19,g,1.32,PIW,n=8,cap=False,c=(.72,.85,.62))
        for x in np.arange(-48.5,-3,5.1):                                                                # cap beams + diagonal braces
            for g_ in polys(D.intersection(sbox(x-.12,70,x+.12,115))): a_=g_.bounds; m.box(x-.12,x+.12,DK-.45,DK-.12,a_[1],a_[3],PIL,skip='Y')
        for z in np.arange(78.4,110,5.2):
            for g_ in polys(D.intersection(sbox(-60,z-.10,0,z+.10))): a_=g_.bounds; m.box(a_[0],a_[2],DK-.42,DK-.14,z-.10,z+.10,PIL,skip='Y')
        ex=[p for p in np.asarray(D.buffer(-.4).exterior.coords) if p[0]<-3.5]
        with m.lod(MID):
            for a,b in zip(ex[:-1],ex[1:]):
                L=math.dist(a,b)
                if L<1.5: continue
                n=max(1,round(L/3.2)); a,b=np.array(a),np.array(b)
                for k in range(n): p,q=a+(b-a)*k/n,a+(b-a)*(k+1)/n; m.tube([(p[0],1.0,p[1]),(q[0],DK-.5,q[1])],.075,PIW,n=5,cap=False); m.tube([(q[0],1.0,q[1]),(p[0],DK-.5,p[1])],.075,PIW,n=5,cap=False)
        m.wtri([(x,y,z) for x,z in [(p[0],p[1]) for p in ex] for y in(-1.,DK)],[(2*k,2*k+2,2*k+3) for k in range(len(ex)-1)]+[(2*k,2*k+3,2*k+1) for k in range(len(ex)-1)],'wood') if False else None
    for z in np.arange(-10,113,6.2):                                                                      # pier bents on the breakwater
        g=min(gs(x,z) for x in(.2,3,6)); m.box(.3,5.9,DK-1.0,DK-.50,z-.35,z+.35,'concrete_worn'); [m.box(x-.3,x+.3,g-1.2,DK-1.0,z-.3,z+.3,'concrete_worn') for x in(1.0,5.2)]
    for x in(.6,3.1,5.6): m.box(x-.12,x+.12,DK-.50,DK-.12,-12,113.4,PIL,skip='Y',solid=False)
    y1=gs(3,-16)+.03; m.quad((-.2,y1,-16.4),(-.2,DK,-12),(6.4,DK,-12),(6.4,y1,-16.4),'concrete_worn') if False else None; m.floor(sbox(-.2,-16.4,6.4,-11.98),lambda x,z:y1+(DK-y1)*np.clip((np.asarray(z)+16.4)/4.4,0,1),'concrete_smooth#B9B4A8',grid=1.5)
    for x,s in((-.2,1),(6.4,-1)): m.box(x-.12,x+.12,.6,DK+.3,-16.4,-11.9,'concrete_smooth#B9B4A8')
    m.box(-.2,6.4,.6,y1-.01,-16.42,-16.2,'concrete_smooth#B9B4A8')
    # ------------------------------------------------------------------ railings
    xrail(m,[(-.05,-11.9),(-.05,78.4)] ,DK) if False else None
    west=[(-.05,79.3),(-.05,-11.9)]; east=[(6.25,-11.9),(6.25,113.3)]; xrail(m,west,DK); xrail(m,east,DK)
    dl=[(-2.8,110.2),(-14.1,104.2),(-16.0,107.0),(-18.6,107.6),(-22.8,105.2),(-23.8,102.2),(-31.0,104.2),(-36.4,102.0),(-37.8,97.0),(-39.7,95.3),(-42.7,95.9),(-47.5,94.0),(-49.1,89.8),(-47.1,86.2),(-42.7,85.1),(-39.0,86.7),(-36.9,86.5),(-33.7,81.1),(-24.0,77.3),(-15.7,82.7),(-2.8,78.5),(-.05,79.3)]
    dl=[tuple(p) for p in dl]; xrail(m,dl,DK); xrail(m,[(6.25,113.3),(-.1,113.3),(-2.8,110.2)],DK,skip=())
    for k,z in enumerate(np.arange(-6,112,11.5)): x=(.45,5.85)[k%2]; lamp2(m,x,z); B.light(x,DK+3.65,z,1900,(1,.84,.60),13)
    for x,z in((-15.9,105.9),(-30.6,103.4),(-37.2,96.9),(-46.6,93.5),(-46.6,87.0),(-33.4,82.0),(-24.0,78.2),(-6,79.9)): lamp2(m,x,z,h=2.7); B.light(x,DK+2.85,z,1200,(1,.84,.60),9)
    # entrance gate on the shore
    for x in(-.1,6.3):
        m.box(x-.22,x+.22,DK-.3,DK+4.0,-11.6,-11.16,LAP); m.box(x-.28,x+.28,DK+4.0,DK+4.1,-11.66,-11.1,WHT)
        with m.at(x,DK+4.1,-11.38,yaw=PI/8),m.nosolid(): m.lathe([(.42,0),(.10,.62),(0,.95)],8,SHG,flat=True)
    with m.nosolid():
        A=[(3.1+3.0*math.cos(t),2.9+1.15*math.sin(t)) for t in np.linspace(PI,0,15)]
        with m.at(0,DK,-11.38): m.prism(Polygon([(.1,2.9)]+A+[(6.1,2.9),(6.1,3.3)]+[(3.1+3.35*math.cos(t),3.0+1.5*math.sin(t)) for t in np.linspace(.12,PI-.12,15)]+[(.1,3.3)]).buffer(0),-.07,.07,WHT,back=WHT); art(m,'trastienda',3.1,3.62,-.10,w=2.7,back=False,frame='wood_dark',fw=.04) if False else None
        with m.at(3.1,DK+3.35,-11.38,yaw=PI): m.box(-1.7,1.7,-.36,.36,-.05,.05,'wood_dark',bevel=.02); art(m,'trastienda',0,0,.055,w=3.2)
        with m.at(3.1,DK+3.35,-11.38): art(m,'trastienda',0,0,.055,w=3.2)
    B.light(3.1,DK+4.4,-13.0,900,(1,.82,.55),7)
    # ------------------------------------------------------------------ kiosks along the pier
    for k,(z,nm) in enumerate(((22.0,'s_puestito'),(45.0,'s_rosita'),(58.0,'s_yolita'),(69.0,'s_ande'))):
        c=(4.75,z); O=octa(*c,1.02)
        for a,b,L in edges(ring_xz(O)):
            mid=((a[0]+b[0])/2,(a[1]+b[1])/2); fr=mid[0]<c[0]-.9
            with m.face(a,b,DK): 
                if fr or abs(mid[1]-c[1])>.9 and mid[0]<c[0]+.2 and False: wall(m,L,2.45,.05,LAP,[opening(.06,L-.06,1.0,2.15,0)],mat_in=WHT); m.box(-.1,L+.1,.96,1.0,-.1,.22,'wood_oak',solid=False)
                else: m.panel((0,0,L,2.45),LAP); m.panel((0,0,L,2.45),WHT,-.05,back=True)
                m.box(-.04,.04,0,2.5,-.05,.05,WHT,solid=False)
            scallop(m,(c[0]+(a[0]-c[0])*1.32,c[1]+(a[1]-c[1])*1.32),(c[0]+(b[0]-c[0])*1.32,c[1]+(b[1]-c[1])*1.32),DK+2.40,drop=.16,w=.18)
        with m.at(c[0],DK,c[1],yaw=PI/8),m.nosolid(): m.lathe([(1.48,2.38),(.62,3.05),(.05,4.1)],8,SHG,flat=True); m.lathe([(0,2.36),(1.47,2.37)],8,WHT,flat=True); m.lathe([(.05,4.05),(.09,4.15),(.02,4.32),(0,4.6)],8,WHT)
        with m.at(c[0]-1.06,DK+2.66,c[1],yaw=-PI/2): art(m,nm,0,0,.38,w=1.25)
        packs(m,1.0,DK+1.0,z,.2,.3,k) if False else None; B.light(c[0]-.2,DK+2.1,c[1],420,(1,.86,.62),3.5); B.prop('ph:stool_painted',c[0]+.2,DK,c[1],.4)
    for z in(12,33,64): B.prop('bench_wood',5.55,DK,z,-PI/2)
    for z in(2,30,75): B.prop('viewpoint_binocular',5.7,DK,z,PI/2)
    for z in(16,52,78): B.prop('bin_street',.55,DK,z,PI/2)
    B.prop('ph:lifebuoy',.12,DK+.35,40,PI/2); B.prop('ph:lifebuoy',.12,DK+.35,8,PI/2)
    # ------------------------------------------------------------------ pavilion walls
    EH={'H':DK+3.6,'E':DK+3.15,'L':DK+3.0,'W':DK+3.4}
    def body(x,z):
        p=Point(x,z).buffer(.05)
        return 'W' if WG.buffer(.05).contains(p) and x>-17.8 else 'E' if E8.buffer(.05).intersects(p) and x<-39.0 else 'L' if LK.buffer(.06).intersects(p) else 'H'
    AWN=[]
    for a,b,L in edges(ring_xz(U)):
        mx,mz=(a[0]+b[0])/2,(a[1]+b[1])/2; t=body(mx,mz); H=EH[t]-DK
        if L<.3: 
            with m.face(a,b,DK),i.face(a,b,DK): m.panel((0,0,L,H),LAP)
            continue
        n=max(1,round((L-.5)/2.3)) if t!='E' else 1; s=(L-.3)/n; ww=min(1.72,s-.42) if t!='E' else L-1.0; ops=[]
        nrm=(-(b[1]-a[1])/L,(b[0]-a[0])/L); main=t=='W' and nrm[0]>.9; terr=t=='H' and nrm[1]<-.9
        for k in range(n):
            x=.15+(k+.5)*s; px=a[0]+(b[0]-a[0])*x/L; pz=a[1]+(b[1]-a[1])*x/L
            if main:
                if abs(pz-93)<1.3: ops.append(W_(L-(93-min(a[1],b[1])) if a[1]>b[1] else 93-a[1],1.86,0,2.5,rise=.0,void=1,door=1)) if not any(o.get('door') for o in ops) else None; continue
                if abs(pz-93)<2.6: continue
                if pz<89.4: 
                    if abs(pz-87)<1.2 and not any(o.get('svc') for o in ops): ops.append(W_(L-(87-min(a[1],b[1])) if a[1]>b[1] else 87-a[1],.98,0,2.15,void=1,svc=1))
                    continue
            if terr and k==n//2: ops.append(W_(L/2,1.86,0,2.5,void=1,door=1)); continue
            small=t=='W' and (nrm[1]<-.9 or pz>96.6 and nrm[0]>.5 or nrm[1]>.9 and px>-11.5)
            ops.append(W_(x,.95 if small else ww,1.55 if small else .78,2.55,nx=2 if small else 3,ny=2,split=None if small else None))
        n0=len(m.parts)
        with m.face(a,b,DK),i.face(a,b,DK):
            facade(m,L,H,LAP,ops,t=.18,depth=.05,trim=WHT,frame=TEAL,glass='glass',mi=i,mat_in=CE,reveal=WHT,arw=.12,ard=.035,grid=2.2)
            with m.nosolid():
                m.box(0,L,0,.32,0,.03,TEAL,skip='z') if not any(o.get('void') for o in ops) else [m.box(p.bounds[0],p.bounds[2],0,.32,0,.03,TEAL,skip='z') for p in polys(sbox(0,0,L,.32).difference(unary_union([sbox(o['x0']-.14,-1,o['x1']+.14,1) for o in ops if o.get('void')])))]
                for x in(0,L): m.box(x-.09,x+.09,0,H,-.06,.05,WHT,skip='yY')
                with m.lod(L2): [m.panel((o['x0'],o['y0'],o['x1'],o['y1']),'glass_win',-.14) for o in ops if not o.get('void')]
                if t=='H' and nrm[1]>.2 or t=='E' and False:
                    for o in ops:
                        if o.get('void'): continue
                        x0,x1=o['x0']-.1,o['x1']+.1; k6=6; 
                        for q in range(k6):                                                               # striped awnings on the terrace side
                            u0,u1=x0+(x1-x0)*q/k6,x0+(x1-x0)*(q+1)/k6
                            with fab(m,'2C6A70' if q%2 else 'F4EEDD'): m.quad((u0,2.28,.95),(u1,2.28,.95),(u1,2.86,.04),(u0,2.86,.04),'fabric'); m.quad((u1,2.27,.95),(u0,2.27,.95),(u0,2.85,.04),(u1,2.85,.04),'fabric'); m.quad((u0,2.12,.95),(u1,2.12,.95),(u1,2.28,.95),(u0,2.28,.95),'fabric'); m.quad((u1,2.12,.948),(u0,2.12,.948),(u0,2.28,.948),(u1,2.28,.948),'fabric')
                    with m.lod(L0): [m.tube([(x,2.28,.93),(x,2.10,.03)],.010,'iron',n=4) for o in ops if not o.get('void') for x in(o['x0']-.08,o['x1']+.08)]
                elif t in('H','W') and not main:                                                          # flower boxes elsewhere
                    for k,o in enumerate(ops):
                        if o.get('void') or o['y0']>1: continue
                        m.box(o['x0'],o['x1'],o['y0']-.32,o['y0']-.12,.05,.27,TEAL); c_=m.pt(((o['x0']+o['x1'])/2,o['y0']-.13,.16))[0]; B.plant('geranium_bed',c_[0],c_[2],c_[1],yaw=math.atan2(nrm[0],nrm[1]),scale=.55)
        for q in ops:
            if q.get('door') or q.get('svc'):
                p=np.array(a)+(np.array(b)-np.array(a))*(q['x0']+q['x1'])/2/L; yw=math.atan2(nrm[0],nrm[1]); c_,s_=math.cos(yw),math.sin(yw); tag='principal' if main and q.get('door') else 'terraza' if terr else 'servicio'; ins=np.array(nrm)*-.09
                if q.get('door'):
                    Lf=leaf('puerta_vidrio_l',.92,2.48,'wood_paint#2C6A70',style='glass',hinge='left',rows=(.32,.68),handle='brass'); Rt=leaf('puerta_vidrio_r',.92,2.48,'wood_paint#2C6A70',style='glass',hinge='right',rows=(.32,.68),handle='brass')
                    B.door(tag+'_l',p[0]+ins[0]-c_*.925,DK,p[1]+ins[1]+s_*.925,yw,.92,2.48,Lf,hinge='left'); B.door(tag+'_r',p[0]+ins[0]+c_*.925,DK,p[1]+ins[1]-s_*.925,yw,.92,2.48,Rt,hinge='right')
                else: Sv=leaf('puerta_servicio',.94,2.12,'wood_paint#2C6A70',style='plank',hinge='left'); B.door(tag,p[0]+ins[0]-c_*.47,DK,p[1]+ins[1]+s_*.47,yw,.94,2.12,Sv,hinge='left',locked=True)
    # ------------------------------------------------------------------ roofs
    def roof8(c,prof_,mat=SHG,mm=m):
        with mm.at(c[0],0,c[1],yaw=PI/8): mm.lathe([(r*K8,y) for r,y in prof_],8,mat,flat=True)
    hc=(-26.5,91.0); ec=(-43.3,90.5); y0=EH['H']
    with m.nosolid():
        roof8(hc,[(9.62,y0-.10),(9.62,y0+.02),(8.35,y0+2.30),(8.10,y0+2.45),(3.12,y0+4.25)]); roof8(hc,[(8.75,y0-.12),(9.62,y0-.10)],WHT); roof8(hc,[(3.02,y0+4.15),(3.02,y0+4.62)],WHT); roof8(hc,[(3.02,y0+5.55),(3.02,y0+5.80)],WHT); roof8(hc,[(3.0,y0+5.72),(3.62,y0+5.70)],WHT); roof8(hc,[(3.62,y0+5.70),(3.62,y0+5.80),(2.1,y0+6.75),(.10,y0+9.0)])
        with m.at(hc[0],0,hc[1]): m.lathe([(.12,y0+8.9),(.20,y0+9.05),(.10,y0+9.2),(.05,y0+9.4),(0,y0+10.4)],8,'brass')
        for a,b,L in edges(ring_xz(octa(*hc,3.02))):                                                       # lantern windows (exterior frame + glass)
            with m.face(a,b,y0+4.62): m.panel(sbox(0,0,L,.93).difference(unary_union([sbox(.12+k*(L-.12)/3,.06,(k+1)*(L-.12)/3,.87) for k in range(3)])),WHT,0); m.panel(sbox(0,0,L,.93).difference(unary_union([sbox(.12+k*(L-.12)/3,.06,(k+1)*(L-.12)/3,.87) for k in range(3)])),WHT,-.05,back=True); m.panel((.1,.05,L-.1,.88),'glass',-.02)
        for a,b,L in edges(ring_xz(octa(*hc,9.62))): scallop(m,a,b,y0-.08)
        for k in range(8):                                                                                  # round-headed dormers on the steep band
            if k in(2,): continue
            yw=k*PI/4
            with m.at(hc[0],y0+.62,hc[1],yaw=yw),m.at(0,0,9.22):
                A=arch_ring(-.55,.55,0,.75,.55,10); m.prism(A,-.80,0,WHT); m.prism(Polygon(A).buffer(.10).intersection(sbox(-2,0,2,3)),-.80,.06,SHG,front=WHT,smooth=40); m.panel(Polygon(A).buffer(-.12),'em_win' if k%3==0 else 'glass_win',.065); m.box(-.03,.03,.12,1.18,.065,.09,WHT); m.box(-.42,.42,.55,.60,.065,.09,WHT)
        ye=EH['E']; roof8(ec,[(5.1,ye-.10),(5.1,ye+.0),(4.22,ye+.75)]); roof8(ec,[(4.08,ye-.12),(5.1,ye-.10)],WHT); y2=ye+.45; yt=ye+3.15; roof8(ec,[(5.0,yt-.08),(5.0,yt+.02),(3.6,yt+.72),(2.4,yt+1.85),(.10,yt+3.9)]); roof8(ec,[(3.9,yt-.10),(5.0,yt-.08)],WHT)
        with m.at(ec[0],0,ec[1]): m.lathe([(.12,yt+3.8),(.18,yt+3.95),(.09,yt+4.1),(.03,yt+4.3),(0,yt+5.1)],8,'brass')
        for a,b,L in edges(ring_xz(octa(*ec,5.1))): scallop(m,a,b,ye-.08)
        for a,b,L in edges(ring_xz(octa(*ec,5.0))): scallop(m,a,b,yt-.06)
        gable_roof(m,-38.72,-35.78,88.8,92.2,EH['L'],1.05,SHG,over=.45,axis='x',soffit=WHT)
        # east wing: mansard with a flat top
        yw_=EH['W']; o0=affinity.scale(WG,1,1); r0=ring_xz(o0.buffer(.62,join_style=2)); r1=ring_xz(o0.buffer(-.75,join_style=2)); n4=len(r0)
        for k in range(4):
            a,b,c,d=r0[k],r0[(k+1)%4],r1[(k+1)%4],r1[k]; L=math.dist(a,b); m.quad((a[0],yw_,a[1]),(b[0],yw_,b[1]),(c[0],yw_+2.35,c[1]),(d[0],yw_+2.35,d[1]),SHG,nu=max(1,int(L/3)),nv=1); m.quad((a[0],yw_-.12,a[1]),(b[0],yw_-.12,b[1]),(b[0],yw_,b[1]),(a[0],yw_,a[1]),WHT); scallop(m,a,b,yw_-.10)
        m.floor(o0.buffer(.62,join_style=2).difference(o0.buffer(-.1,join_style=2)),yw_-.12,WHT,down=True); m.floor(o0.buffer(-.75,join_style=2),yw_+2.33,'w:roof_membrane',grid=3.); m.sweep([(-.08,2.25),(.14,2.25),(.14,2.42),(-.08,2.42),(-.08,2.25)],[(p[0],yw_,p[1]) for p in r1],WHT,closed=True)
        for a,b,L in edges(r0):
            nn=(-(b[1]-a[1])/L,(b[0]-a[0])/L)
            if nn[0]<-.5: continue
            for x in np.linspace(3.2,L-3.2,max(2,round((L-6)/4.5)+1)):
                with m.face(a,b,yw_+.35),m.at(x,0,-.22): A=arch_ring(-.5,.5,0,.80,.5,10); m.prism(A,-1.3,0,WHT); m.prism(Polygon(A).buffer(.10).intersection(sbox(-2,0,2,3)),-1.3,.06,SHG,front=WHT,smooth=40); m.panel(Polygon(A).buffer(-.12),'glass_win',.065); m.box(-.025,.025,.12,1.18,.065,.09,WHT)
        for x,z in((-14.8,86.6),(-12.6,86.6),(-7.5,87.2)):
            with m.at(x,yw_+2.3,z): m.cyl(0,0,.34,0,1.1,'steel',n=14); m.lathe([(.34,1.05),(.52,1.15),(.52,1.35),(.36,1.42),(.36,1.62),(.50,1.66),(.50,1.78),(0,1.95)],14,'steel_dark')
        for id,x,z in(('ac_roof',-11.5,97.5),('ac_roof',-9.2,97.5),('vent_turbine',-7.,91.),('water_tank_blue',-14.8,98.6)): B.prop(id,x,yw_+2.33,z,0)
    # upper storey of the end pavilion
    F2=ye+.30
    for a,b,L in edges(ring_xz(octa(*ec,4.1))):
        with m.face(a,b,F2),i.face(a,b,F2):
            facade(m,L,yt-F2,LAP,[W_(L/2,L-.9,.72,2.42,nx=3,ny=1)],t=.16,depth=.05,trim=WHT,frame=TEAL,glass='glass',mi=i,mat_in=CE,reveal=WHT,arw=.12,ard=.03,grid=2.4)
            with m.nosolid(): [m.box(x-.08,x+.08,0,yt-F2,-.05,.05,WHT,skip='yY') for x in(0,L)]; 
            with m.lod(L2): m.panel((.45,.72,L-.45,2.42),'glass_win',-.14)
    # entrance loggia between pier and wing
    for z in(90.4,95.6):
        for x in(-3.45,-.35): m.box(x-.11,x+.11,DK,DK+3.0,z-.11,z+.11,WHT); 
    with m.nosolid():
        for z in(90.4,95.6):
            A=Polygon([(-3.45,2.2)]+[(-1.9+1.38*math.cos(t),2.2+.65*math.sin(t)) for t in np.linspace(PI,0,13)]+[(-.35,2.2),(-.35,3.0),(-3.45,3.0)])
            with m.at(0,DK,z): m.prism(A,-.05,.05,WHT,back=WHT)
        A=Polygon([(90.4,2.2)]+[(93+2.45*math.cos(t),2.2+.68*math.sin(t)) for t in np.linspace(PI,0,15)]+[(95.6,2.2),(95.6,3.0),(90.4,3.0)])
        with m.at(-.35,DK,0,yaw=PI/2): m.prism(affinity.affine_transform(A,[-1,0,0,1,0,0]),-.05,.05,WHT,back=WHT)
        for k in range(14): z=90.45+k*.39; m.box(-3.6,-.2,DK+3.02,DK+3.10,z-.03,z+.03,WHT)
        [m.box(x-.05,x+.05,DK+2.95,DK+3.02,90.2,95.8,WHT) for x in(-3.0,-1.9,-.8)]; text3d
        with m.at(-.28,DK+3.42,93,yaw=PI/2): m.box(-1.9,1.9,-.34,.34,-.05,.05,'wood_dark',bevel=.02); art(m,'trastienda',0,0,.055,w=3.4)
    B.light(-1.6,DK+2.75,93,900,(1,.82,.55),6)
    for z in(89.9,96.1): B.prop('planter_round',-1.6,DK,z,0)
    # ------------------------------------------------------------------ service house on the breakwater
    SV=sbox(-1.6,115.0,7.2,141.0)
    for a,b,L in edges(ring_xz(SV)):
        with m.face(a,b,DK): facade(m,L,3.3,LAP,[W_(x,1.1,1.1,2.3,nx=2,ny=2,shutter=TEAL) for x in np.linspace(2.2,L-2.2,max(1,round(L/4.4)))] if L>12 else ([W_(L/2,1.0,0,2.1,void=1)] if a[1]<120 and b[1]<120 else []),t=.18,depth=.05,trim=WHT,frame=TEAL,glass='glass_win',reveal=WHT,arw=.10,ard=.03,grid=2.6)
    with m.at(2.8-.5,DK,115.09,yaw=PI): m.box(-.99,.0,.0,2.1,.0,.05,'wood_paint#2C6A70') 
    m.extrude(SV,DK-1.6,DK,'concrete_worn',top=None); r0=ring_xz(SV.buffer(.55,join_style=2)); r1=ring_xz(SV.buffer(-1.0,join_style=2)); yv=DK+3.3
    with m.nosolid():
        for k in range(4): a,b,c,d=r0[k],r0[(k+1)%4],r1[(k+1)%4],r1[k]; m.quad((a[0],yv,a[1]),(b[0],yv,b[1]),(c[0],yv+2.2,c[1]),(d[0],yv+2.2,d[1]),SHG,nu=max(1,int(math.dist(a,b)/3))); m.quad((a[0],yv-.12,a[1]),(b[0],yv-.12,b[1]),(b[0],yv,b[1]),(a[0],yv,a[1]),WHT); scallop(m,a,b,yv-.1)
        m.floor(SV.buffer(.55,join_style=2).difference(SV),yv-.12,WHT,down=True); m.floor(SV.buffer(-1.0,join_style=2),yv+2.2,'w:roof_membrane',grid=3.); m.sweep([(-.08,2.1),(.12,2.1),(.12,2.28),(-.08,2.28),(-.08,2.1)],[(p[0],yv,p[1]) for p in r1],WHT,closed=True)
    B.prop('ac_roof',2,yv+2.2,121,0); B.prop('water_tank_blue',3.4,yv+2.2,135,0); B.prop('antenna_cell',2.6,yv+2.2,128,0)
    m.floor(sbox(-.2,113.4,6.4,115.1),DK,DKW,grid=2.4); 
    # light beacon at the tip
    yb=gs(3.2,178)+.1
    with m.at(3.2,yb,178): m.lathe([(1.3,-1.5),(1.3,.9),(1.1,1.05),(0,1.05)],14,'concrete_worn'); m.lathe([(.32,1.0),(.22,5.2)],10,'metal_paint#2F7D4F'); m.lathe([(.55,5.2),(.55,5.28),(0,5.28)],10,'steel_dark'); m.lathe([(.55,5.19),(.0,5.19)],10,'steel_dark'); m.lathe([(.13,5.28),(.15,5.6),(.12,5.75)],10,'em_green'); m.lathe([(.18,5.75),(0,5.9)],10,'steel_dark')
    B.light(3.2,yb+5.5,178,1500,(.2,1,.45),30,note='flashing green, 1 s on 2 s off')
    # ------------------------------------------------------------------ armour rocks (instanced props)
    bl=['ph:boulder_a','ph:boulder_c','ph:boulder_d','ph:rock_moss_a','ph:rock_moss_b','ph:rock_moss_c','ph:boulder_b']
    for side,xs in((-1,(-1.6,-3.4)),(1,(8.6,10.4))):
        for r_,x0 in enumerate(xs):
            z=-12+rs.uniform(0,2)
            while z<184:
                x=x0+rs.uniform(-.7,.7); z+=rs.uniform(1.9,3.1)
                if side<0 and 76<z<112 and r_==1: pass
                if 113<z<143 and (-2.8 if side<0 else 7.8) and ((side<0 and x>-2.6) or (side>0 and x<8.4)): continue
                y=gs(x,z)-.45; B.prop(bl[rs.randint(len(bl))],x,round(y,2),z,rs.uniform(0,6.28),scale=round(rs.uniform(.75,1.25),2))
    z=144.
    while z<185: z+=rs.uniform(1.6,2.6); x=rs.uniform(.5,6.5); (B.prop(bl[rs.randint(len(bl))],x,round(gs(x,z)-.55,2),z,rs.uniform(0,6.28),scale=round(rs.uniform(.7,1.2),2)) if math.hypot(x-3.2,z-178)>2.4 else None)
    interior(B,i,gs,rs,dict(H8=H8,E8=E8,LK=LK,WG=WG,EH=EH,F2=F2,yt=yt,hc=hc,ec=ec))
    N=[('orilla',3.1,gs(3.1,-19),-19,'entrance'),('muelle_0',3.1,DK,0,'path'),('muelle_1',2.6,DK,35,'path'),('muelle_2',2.6,DK,70,'path'),('muelle_3',2.6,DK,93,'path'),('entrada',-2.0,DK,93,'path'),('foyer',-6.0,DK,93,'path'),('bar',-13,DK,93.4,'path'),('salon',-24,DK,91,'path')]
    for j,(n,x,y,z,k) in enumerate(N): B.np(n,x,y,z,k,links=[N[j-1][0]] if j else [])
    B.np('punta',2.6,DK,112,'path',links=['muelle_3']); B.np('terraza_s',-26.5,DK,80.6,'path',links=['salon']); B.np('mirador',-41.2,DK,91.4,'path',links=['salon']); B.np('altillo',-43.6,F2,92.4,'path',links=['mirador'])
    B.cam('approach',(2.2,DK+1.65,49),(-9,DK+2.6,92),62); B.cam('shore',(34,8,-6),(-14,6,88),40); B.cam('sea',(-62,9,66),(-26,6.5,92),62); B.cam('aerial',(38,52,18),(-16,2,98),52); B.cam('loggia',(4.9,DK+1.65,97.6),(-4,DK+2.0,92.4),70); B.cam('deck',(-22,DK+1.65,79.6),(-38,DK+2.2,88),72); B.cam('gate',(3.0,gs(3,-22)+1.65,-22.5),(3.1,DK+2.2,0),62)
    B.cam('salon',(-19.0,DK+1.65,95.2),(-30,DK+2.4,88.4),80,int=1,ev=.9); B.cam('lantern',(-26.0,DK+1.4,96),(-27,DK+6.4,88.6),84,int=1,ev=.9); B.cam('bar',(-5.0,DK+1.65,95.4),(-15.6,DK+1.5,90.4),78,int=1,ev=1.0); B.cam('altillo',(-41.0,F2+1.6,93.0),(-45.5,F2+1.2,88.6),80,int=1,ev=.9); B.cam('cocina',(-4.4,DK+1.65,89.0),(-14,DK+1.3,86.0),78,int=1,ev=1.0); B.cam('trastienda',(-11.7,DK+1.65,100.8),(-16.4,DK+1.0,97.6),80,int=1,ev=1.2)
    B.sun=[40,250]; B.notes='y is metres above sea level (pos.y = 0). Pavilion is an original design on the OSM deck outline; the shore reception building (OSM 443113140) is left to the generic building system. Breakwater armour is listed as rock props.'; return B
def cloth_table(m,B,x,z,y,r=.52,seed=0,seats=4,light=True):
    """round table with a white cloth, laid"""
    with m.at(x,y,z),m.nosolid():
        n=20; G=[]; 
        for rr,yy,w in((.001,.752,0),(r*.96,.752,0),(r,.742,0),(r*1.03,.60,.35),(r*1.06,.42,1.)): G.append([((rr+.028*w*math.sin(5*a+seed))*math.sin(a),yy+.02*w*math.cos(5*a+seed),(rr+.028*w*math.sin(5*a+seed))*math.cos(a)) for a in np.linspace(0,2*PI,n+1)])
        with fab(m,'F3EFE4'): m.loft(np.array(G),'fabric',cu=True); g=m.parts[-1]
        if g['n'][:,1].mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        m.cyl(0,0,.05,.0,.45,'wood_dark',n=8,cap=False); m.lathe([(.26,0),(.24,.03),(.05,.06)],10,'wood_dark')
        with m.lod(L0):
            for k in range(seats): a=k*2*PI/seats+PI/4; ca,sa=math.sin(a),math.cos(a); m.lathe; m.box(.33*ca-.05,.33*ca+.05,.754,.765,.33*sa-.05,.33*sa+.05,'fabric')
    m.wbox(x-r,x+r,y,y+.75,z-r,z+r,'wood')
    for k in range(seats): a=k*2*PI/seats+PI/4; B.prop('dining_chair_b',x+(r+.28)*math.sin(a),y,z+(r+.28)*math.cos(a),a+PI); B.prop('ph:plate',x+(r-.17)*math.sin(a),y+.753,z+(r-.17)*math.cos(a),a)
    B.prop('ph:candle_single' if seed%2 else 'bottle_a',x,y+.753,z,0)
    if light: B.light(x,y+1.25,z,140,(1,.72,.40),2.6,when='always',note='table candle')
def interior(B,i,gs,rs,G):
    H8,E8,LK,WG,EH,F2,yt,hc,ec=[G[k] for k in('H8','E8','LK','WG','EH','F2','yt','hc','ec')]; y=DK; BEAM='wood_dark'
    with i.solid('wood'): i.floor(H8.buffer(-.05),y+.012,'w:floor_wood_dark',grid=2.4,uvrot=PI/2); i.floor(LK.union(E8.buffer(-.02)).buffer(-.02),y+.012,'w:floor_wood_dark',grid=2.4,uvrot=PI/2)
    # octagonal ceiling: boarded faces, ribs, lantern
    yh=EH['H']; prof_=[(8.62,yh-.05),(7.7,yh+1.95),(3.0,yh+3.95)]
    with i.nosolid():
        with i.at(hc[0],0,hc[1],yaw=PI/8): i.lathe([(r*K8,v) for r,v in prof_[::-1]][::-1][::-1],8,CE,flat=True); i.lathe([(3.0*K8,yh+4.75),(3.0*K8,yh+3.95)],8,WHT,flat=True); i.lathe([(0,yh+7.4),(3.0*K8,yh+5.62)],8,CE,flat=True)
        for k in range(8):
            a=PI/8+k*PI/4; q=[(hc[0]+(r*K8-.05)*math.sin(a),v-.05,hc[1]+(r*K8-.05)*math.cos(a)) for r,v in prof_]; i.tube(q,.085,BEAM,n=6); i.cyl(hc[0]+8.45*K8*math.sin(a),hc[1]+8.45*K8*math.cos(a),.10,y,yh-.05,WHT,n=8,cap=False)
        for ap,v,r in((7.62,yh+1.9,.09),(3.05,yh+3.9,.10)): i.tube([(hc[0]+ap*K8*math.sin(PI/8+k*PI/4),v,hc[1]+ap*K8*math.cos(PI/8+k*PI/4)) for k in range(8)],r,BEAM,n=6,closed=True)
        for k in range(4): a=k*PI/4+PI/8; r=7.62*K8; i.tube([(hc[0]+r*math.sin(a),yh+1.9,hc[1]+r*math.cos(a)),(hc[0]-r*math.sin(a),yh+1.9,hc[1]-r*math.cos(a))],.055,BEAM,n=6) if k%2==0 else None
        # glass net floats on ropes and a ship's lamp ring
        for k in range(13):
            a=k*2.4; r=1.0+.52*(k%5); x,z=hc[0]+r*math.sin(a),hc[1]+r*math.cos(a); v=yh+1.0-.55*(k%4)*.8+.2*(k%3); s=.13+.03*(k%4); rope(i,(x,v+s,z),(x*.5+hc[0]*.5,yh+5.3,z*.5+hc[1]*.5),0,.006,'fabric',n=4,k=2)
            with i.tint((.55,.95,.80) if k%3 else (.95,.75,.35)): ellipsoid(i,x,v,z,s,s,s,'glass_frost',n=12,k=8)
            with i.lod(L0),fab(i,'8A7550'): [i.tube([(x+s*1.02*math.cos(t)*math.sin(q),v+s*1.02*math.sin(t),z+s*1.02*math.cos(t)*math.cos(q)) for t in np.linspace(-1.5,1.5,7)],.005,'fabric',n=3,cap=False) for q in(0,2.1,4.2)]
            if k%2==0: B.light(x,v-.05,z,320,(1,.80,.50) if k%3==0 else (.75,1,.85),7,when='always')
        i.tube([(hc[0]+2.6*math.sin(t),yh+1.55,hc[1]+2.6*math.cos(t)) for t in np.linspace(0,2*PI,25)[:-1]],.045,'iron',n=6,closed=True)
        for k in range(8): a=k*PI/4; x,z=hc[0]+2.6*math.sin(a),hc[1]+2.6*math.cos(a); ellipsoid(i,x,yh+1.68,z,.09,.12,.09,'em_warm',n=9,k=6); i.tube([(x,yh+1.55,z),(hc[0]+.8*math.sin(a),yh+3.9,hc[1]+.8*math.cos(a))],.007,'iron',n=3)
    B.light(hc[0],yh+1.4,hc[1],5200,(1,.78,.50),13,when='always'); B.prop('rowboat',hc[0],yh+2.35,hc[1],.6,hang=True)
    for s in(-1,1):
        with i.nosolid(): i.tube([(hc[0]+s*1.2*math.sin(.6),yh+2.5,hc[1]+s*1.2*math.cos(.6)),(hc[0]+s*.8,yh+5.6,hc[1]+s*.8)],.012,'fabric',n=4)
    sk=0
    for r,n,a0 in((6.9,11,.2),(3.6,5,.0)):
        for k in range(n):
            a=a0+k*2*PI/n; x,z=hc[0]+r*math.sin(a),hc[1]+r*math.cos(a)
            if (x>-20.6 and 89<z<95) or (x<-32.0 and 89<z<92.6) or (z<85.5 and abs(x-hc[0])<1.6): continue
            sk+=1; cloth_table(i,B,x,z,y+.012,r=.56 if r>5 else .74,seed=k,seats=4 if r>5 else 6)
    for k,(x,z,q) in enumerate(((-19.4,96.2,-2.3),(-19.3,86.3,-.8),(-33.6,95.9,2.3))): B.prop(('ph:cabinet_glass','sideboard','ph:clock_grandfather')[k],x,y,z,q)
    # link and end pavilion, ground floor: lounge around the spiral stair
    with i.nosolid(): i.floor(LK.buffer(.1),EH['L']-.02,CE,down=True)
    hole=Polygon(circle(-41.35,88.55,1.18,20)); 
    with i.nosolid(): i.floor(E8.buffer(-.02).difference(hole),EH['E']-.02,CE,down=True); [i.lathe for _ in()]
    with i.at(-41.35,0,88.55),i.nosolid(): i.lathe([(1.18,F2),(1.18,EH['E']-.02)],20,WHT)
    with i.solid('metal'): spiral_stair(i,-41.35,88.55,.07,1.06,y+.012,F2,rise=.205,per_turn=15,a0=.5,mat='wood_dark',col='metal_paint#1F4C52',rail='brass')
    with i.solid('wood'): i.floor(E8.buffer(-.02).difference(hole),F2,'w:floor_wood_dark',grid=2.2)
    railing(i,[(-41.35+1.22*math.sin(t),F2,88.55+1.22*math.cos(t)) for t in np.linspace(1.9,1.9+4.9,14)],h=.98,every=.6,mat='brass',rails=(.5,))
    for k,(x,z,q) in enumerate(((-45.6,88.6,.7),(-45.7,92.2,2.4),(-42.6,93.4,3.1))): B.prop('ph:armchair_carved' if k<2 else 'ph:sofa_carved',x,y,z,q)
    B.prop('coffee_table_c',-44.1,y,91.0,.3); B.prop('fruit_bowl',-44.1,y+.49,91.0,0); rug(i,-44.0,90.8,2.6,2.0,y+.012,'carpet#7E2F2C'); B.light(-43.6,y+2.5,90.8,900,(1,.80,.52),6,when='always'); pendant(i,-43.9,91.0,EH['E']-.05,.55)
    # upstairs bar with sea view
    with i.nosolid():
        with i.at(ec[0],0,ec[1],yaw=PI/8): i.lathe([(0,yt+3.1),(2.2*K8,yt+1.55),(3.95*K8,yt-.06)][::-1][::-1],8,CE,flat=True)
        for k in range(8): a=PI/8+k*PI/4; i.tube([(ec[0]+3.9*K8*math.sin(a),yt-.1,ec[1]+3.9*K8*math.cos(a)),(ec[0]+2.15*K8*math.sin(a),yt+1.47,ec[1]+2.15*K8*math.cos(a)),(ec[0],yt+3.0,ec[1])],.05,BEAM,n=5)
        i.lathe
    for a in np.linspace(2.2,5.6,5): x,z=ec[0]+3.0*math.sin(a),ec[1]+3.0*math.cos(a); B.prop('ph:bar_stool_b',x+.62*math.sin(a+1.57),F2,z+.62*math.cos(a+1.57),a+.6); B.prop('ph:bar_stool_b',x-.62*math.sin(a+1.57),F2,z-.62*math.cos(a+1.57),a-.6); i.cyl(x,z,.36,F2+1.02,F2+1.06,'wood_oak',n=16); i.cyl(x,z,.04,F2,F2+1.02,'iron',n=8,cap=False); B.prop('ph:lantern_brass',x,F2+1.06,z,0); B.light(x,F2+1.3,z,160,(1,.70,.38),2.8,when='always')
    B.light(ec[0],yt+.9,ec[1],900,(1,.80,.52),6,when='always'); pendant(i,ec[0],ec[1],yt+2.7,1.6,mat='glass_frost'); B.prop('ph:bar_stool_c',ec[0]+2.4,F2,ec[1]+1.9,2.) if False else None
    # ------------------------------------------------------------------ east wing
    yw=EH['W']-.06; x0,x1,z0,z1=-17.71+.18,-3.6-.18,84.5+.18,101.5-.18; zk,zr=89.6,96.4; pt=lambda a,b,A,Bm,o,**k:partition(i,a,b,yw-y,.12,A,Bm,o,y,trim='wood_paint#FBF6EA',skirt='wood_paint#2C6A70',**k)
    i.floor(sbox(x0-.1,zk,x1+.1,zr),y+.012,'w:floor_tile_checker',grid=2.2); i.floor(sbox(x0-.1,z0-.1,x1+.1,zk),y+.012,'w:floor_tile_beige',grid=2.2); i.floor(sbox(-11.2,zr,x1+.1,z1+.1),y+.012,'hydraulic_a',grid=2.); i.floor(sbox(x0-.1,zr,-11.2,z1+.1),y+.012,'w:floor_wood_dark',grid=2.)
    with i.nosolid(): i.floor(sbox(x0-.1,z0-.1,x1+.1,z1+.1),yw,CE,down=True,grid=2.4); [i.box(x-.07,x+.07,yw-.18,yw,zk+.06,zr-.06,BEAM,skip='Y') for x in np.arange(x0+1.2,x1,1.75)]
    # opening to the hall: arch in the shared wall
    L=17.0; 
    for q,mat_ in((0,CE),):
        with i.face((-17.71,101.5),(-17.71,84.5),y): P=sbox(.18,0,L-.18,yw-y).difference(Polygon(arch_ring(6.3,10.7,-.01,2.35,.55,14))); i.panel(P,CE,-.10,back=True,grid=2.4); i.panel(sbox(6.84,0,14.16,EH['H']-y).difference(Polygon(arch_ring(6.3,10.7,-.01,2.35,.55,14))) if False else sbox(6.86,0,14.14,EH['H']-y+.02).difference(Polygon(arch_ring(6.3,10.7,-.01,2.35,.55,14))),CE,.08,grid=2.4); i.prism(Polygon(arch_ring(6.16,10.84,-.01,2.35,.69,14)).difference(Polygon(arch_ring(6.3,10.7,-.02,2.35,.55,14))),-.14,.12,WHT,back=WHT,smooth=30)
    for (xa,za,zb,hh) in((-35.29,87.36,94.64,EH['H']-y),(-39.21,88.8,92.2,EH['E']-y)):                       # hall|link|pavilion walls with wide openings
        with i.face((xa,zb),(xa,za),y): LL=zb-za; o=Polygon(arch_ring(LL/2-1.15,LL/2+1.15,-.01,2.15,.45,12)); i.panel(sbox(0,0,LL,hh).difference(o),CE,.05); i.panel(sbox(0,0,LL,hh).difference(o),CE,-.09,back=True); i.prism(Polygon(arch_ring(LL/2-1.27,LL/2+1.27,-.01,2.15,.57,12)).difference(o),-.12,.09,WHT,back=WHT,smooth=30)
    pt((x1+.1,zk),(x0-.1,zk),'w:wall_tile_kitchen',CE,[D_(2.2,.95,2.1),D_(12.4,1.1,2.1)]); pt((x0-.1,zr),(x1+.1,zr),'w:wall_tile_blue',CE,[D_(2.6,.95,2.1),D_(8.2,.85,2.1),D_(12.2,.85,2.1)]); pt((-11.2,z1+.05),(-11.2,zr+.06),'w:wall_tile_blue',CE,[]); pt((-7.45,z1+.05),(-7.45,zr+.06),'w:wall_tile_blue','w:wall_tile_blue',[])
    d1=leaf('puerta_interior',.91,2.06,'wood_paint#2C6A70',style='panel',hinge='left'); d2=leaf('puerta_bano',.81,2.06,'wood_paint#2C6A70',style='panel',hinge='left')
    B.door('trastienda',x0-.1+2.6-.455,y,zr+.06,0 if False else PI*0,.91,2.06,d1,hinge='left',note='back room'); B.door('bano_1',x0-.1+8.2-.405,y,zr+.06,0,.81,2.06,d2,hinge='left'); B.door('bano_2',x0-.1+12.2-.405,y,zr+.06,0,.81,2.06,d2,hinge='left')
    # foyer + bar
    P=lambda id,x,z,yaw=0.,h=0.,**k:B.prop(id,x,y+.012+h,z,yaw,**k)
    P('counter_shop',-6.6,95.6,PI); P('ph:notebook_open',-6.4,95.5,PI,1.08); P('plant_pot_d',-4.6,95.5,0); P('plant_pot_a',-4.5,90.3,0); P('coat_hanger',-8.9,95.8,0); picture(i,'art_mar',-9.6,y+1.8,zr-.02 if False else zr-.03,PI,w=1.5); picture(i,'mapa_litoral',-13.6,y+1.85,zr-.03,PI,w=1.1)
    for k in range(3): P('bar_counter',-15.6+k*2.02,91.25,0); P('bar_shelf',-15.5+k*1.85,zk+.28,0)
    P('beer_tap',-13.4,91.15,PI,1.08); P('coffee_machine',-11.0,91.1,PI,1.08); [P('ph:bar_stool_c',-16.2+k*.95,92.1,PI) for k in range(6)]; [P(('bottle_a','bottle_b','ph:bottle_c')[k%3],-15.9+k*.5,91.2,0,1.08) for k in range(4)]
    for x,z in((-15.6,93.6),(-12.8,93.6),(-9.2,93.2),(-5.6,93.0)): B.light(x,y+2.6,z,1500,(1,.80,.52),6.5,when='always'); pendant(i,x,z,yw-.02,.55,r=.15)
    for k,x in enumerate((-9.2,-7.7,-6.2)): picture(i,f'foto_{(k*2+1)%6}',x,y+1.75,zk+.03,0,w=.85 if (k*2+1)%6!=4 else .6)
    for k in range(3): B.light(-15.5+k*1.85,y+1.7,zk+.6,260,(1,.70,.36),2.4,when='always',note='back bar')
    P('table_restaurant_2',-15.6,95.4,0); P('dining_chair_b',-16.3,95.4,PI/2); P('dining_chair_b',-14.9,95.4,-PI/2)
    # kitchen
    for id,x,z,q in(('stove_industrial',-15.8,85.25,0),('stove_industrial',-14.5,85.25,0),('fryer',-13.6,85.2,0),('prep_table_steel',-12.0,85.1,0),('prep_table_steel',-10.4,85.1,0),('sink_industrial',-8.6,85.1,0),('prep_table_steel',-13.4,87.2,0),('prep_table_steel',-11.9,87.2,0),('prep_table_steel',-9.6,87.2,0),('fridge',-6.8,85.1,0),('fridge',-6.0,85.1,0),('ph:rack_steel_a',-16.9,88.0,PI/2),('ph:storage_cart',-6.4,88.9,PI),('trash_can',-7.6,85.0,0)): P(id,x,z,q)
    for x in(-15.8,-14.3): P('hood_industrial',x,85.25,0,1.95)
    for id,x,z,q,h in(('cutting_board',-13.2,87.2,.1,1.0),('ph:knife_fish',-12.8,87.2,.3,1.0),('pot',-15.6,85.3,0,.98),('pan',-14.4,85.3,.4,.98),('plates_stack',-11.6,87.2,0,1.0),('plates_stack',-11.2,87.2,.4,1.0),('ph:crate_limes',-9.6,87.2,.2,1.0),('ph:pot_brass',-14.9,85.4,0,.98),('ph:crate_onions',-5.0,88.6,.1,0),('ph:crate_potatoes',-5.0,88.6,.0,.31)): P(id,x,z,q,h)
    for x in(-14.4,-8.2):
        B.light(x,y+2.9,87.,1900,(.95,.97,1.),6.5,when='always'); 
        with i.nosolid(): i.box(x-.6,x+.6,yw-.06,yw,86.9,87.1,'em_cool',skip='Y')
    # restrooms
    for k,xc in enumerate((-9.3,-5.6)):
        P('toilet',xc-.9,100.9,PI); P('toilet',xc+.75,100.9,PI); i.box(xc-.09-.02,xc-.09+.02,y+.15,y+2.0,99.7,z1,'metal_paint#sand' if False else 'wood_paint#FBF6EA'); P('washbasin',xc-1.25 if k else xc-1.45,98.4,PI/2); P('mirror_bath',xc-1.55 if k else xc-1.75,98.4,PI/2,1.25); P('hand_dryer',xc+1.55 if not k else xc+1.6,98.2,-PI/2,1.1); B.light(xc,y+2.8,99,800,(1,.93,.82),4,when='always')
        with i.nosolid(): i.cyl(xc,99,.16,yw-.06,yw,'em_soft',n=14)
    # back room: the real trastienda - card table, charts, contraband crates
    xb,zb=-14.4,98.9; P('table_restaurant_4' if False else 'dining_table_b',xb,zb,0); [P('dining_chair_a' if k%2 else 'ph:chair_carved',xb+.95*math.sin(a),zb+.95*math.cos(a),a+PI) for k,a in enumerate((.3,1.6,2.8,4.1,5.2))]; P('ph:playing_cards' if False else 'ph:postcards',xb+.1,zb,.4,.765); P('bottle_glass',xb-.25,zb+.2,0,.765); P('ph:lantern_brass',xb+.28,zb-.2,0,.765)
    P('filing_cabinet',-16.9,100.7,PI/2); P('ph:cabinet_drawers',-13.3,100.95,PI); P('ph:crate_equipment',-16.7,97.2,PI/2); P('ph:crate_equipment_long',-16.8,98.6,PI/2); P('ph:barrel_wood_old',-12.0,97.2,0); P('ph:crate_wood_long',-11.95,100.6,PI/2); picture(i,'plano_malecon',-14.6,y+1.75,z1-.02,PI,w=1.7) if False else picture(i,'plano_malecon',-12.75,y+1.85,zr+.15,0,w=1.7); picture(i,'foto_2',-11.35,y+1.7,98.4,-PI/2,w=.6); rug(i,xb,zb,2.6,2.3,y+.012,'carpet#5B2B2A')
    with i.nosolid(): i.tube([(xb,yw,zb),(xb,y+1.95,zb)],.006,'plastic_black',n=3); 
    with i.at(xb,y+1.78,zb),i.nosolid(): i.lathe([(.30,0),(.10,.16),(.03,.20)],14,'metal_paint#green'); i.lathe([(.03,.195),(.095,.155),(.29,.0)],14,'metal_paint#white'); ellipsoid(i,0,.06,0,.045,.06,.045,'em_warm',n=8,k=5)
    B.light(xb,y+1.80,zb,700,(1,.74,.42),4.5,when='always')
    for n,P_,h in(('salon',H8,3.6),('mirador',E8,3.1),('enlace',LK,3.0)): B.zones.append(dict(id=n,kind='room',poly=[[round(float(a),2),round(float(b),2)] for a,b in np.asarray(P_.exterior.coords)[:-1]],y=round(y,2),h=h if n!='salon' else 9.0))
    B.zones.append(dict(id='altillo',kind='room',poly=[[round(float(a),2),round(float(b),2)] for a,b in np.asarray(E8.exterior.coords)[:-1]],y=round(F2,2),h=4.5))
    for n,a in(('bar',(x0,zk,x1,zr)),('cocina',(x0,z0,x1,zk)),('trastienda',(x0,zr,-11.2,z1)),('banos',(-11.2,zr,x1,z1))): B.zones.append(dict(id=n,kind='room',poly=[[round(v,2) for v in q] for q in((a[0],a[1]),(a[2],a[1]),(a[2],a[3]),(a[0],a[3]))],y=round(y,2),h=round(yw-y,2)))
if __name__=='__main__': build().finish(rays=26,dist=4.,lods=((1,None),(2,(.4,.02)),(4,(.12,.2))),maxd=(45,140,None),int_lods=((1,None),(2,(.4,.02)),(4,(.13,.12))),int_maxd=(18,45,140),dirt=.7)
