"""Cliff-top paraglider launch: turf launch ramp, windsocks, ticket kiosk, gear racks under a shade sail, spectator steps, safety line."""
from lm import *; from parts import *; from stalls import *
def rim_line(B,x0,x1,n=40,drop=.9):
    """z of the cliff rim (seaward) for each x"""
    xs=np.linspace(x0,x1,n); o=[]
    for x in xs: z=np.arange(-14,60,.5); h=B.gh(np.full(len(z),x),z); lim=float(B.gh(np.array([x]),np.array([-14.]))[0])-1.6; k=np.where(h<lim)[0]; o.append(z[k[0]] if len(k) else 60)
    return xs,np.array(o)
def sail(m,P,mat='w:awning_canvas',c='F2A900',sagk=.22,n=10):
    """tensioned hypar shade sail between four corners"""
    P=[np.array(p,float) for p in P]; U=np.linspace(0,1,n+1); G=np.zeros((n+1,n+1,3))
    for i,v in enumerate(U):
        for j,u in enumerate(U):
            q=(1-u)*(1-v)*P[0]+u*(1-v)*P[1]+u*v*P[2]+(1-u)*v*P[3]; ce=sum(P)/4; pull=sagk*(4*u*(1-u)*(1-4*v*(1-v))+4*v*(1-v)*(1-4*u*(1-u)))*.5; G[i,j]=q+(ce-q)*pull*.55
    with m.nosolid(),m.tint(tuple(np.array(C(c))/.45)):
        m.loft(G,mat); g=m.parts[-1]
        if g['n'][:,1].mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        m.loft(G-[0,.012,0],mat); g=m.parts[-1]
        if g['n'][:,1].mean()>0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
def build():
    B=LM('parapuerto'); m=B.m; gh=B.gh; gs=lambda x,z:float(gh(np.array([x]),np.array([z]))[0]); xs,zr=rim_line(B,-34,20); from scipy.ndimage import minimum_filter1d,gaussian_filter1d; ze=gaussian_filter1d(minimum_filter1d(zr,5),1.5)-1.1; rim=lambda x:float(np.interp(x,xs,ze))
    with m.solid('stone'):
        # ------------------------------------------------ launch ramp: synthetic turf over a timber-edged pad, chevrons
        f=lambda x,z:gh(x,z)+.045; xa,xb=-9.,5.; z1=min(rim(x) for x in np.linspace(xa,xb,8))-.2; z0=z1-17; R=Polygon([(xa,z0),(xb,z0),(xb+1.6,z1),(xa-1.6,z1)]); w=R.buffer(-.22)
        m.floor(w,f,'w:turf_synthetic',grid=1.6); B.cut(R.buffer(-.05)); ed=ring_xz(R); m.sweep([(0,-.35),(0,.07),(-.22,.07),(-.22,-.2)],[(x,gs(x,z),z) for x,z in np.array(seg(ed))],'wood_deck',closed=True,solid=True)
        with m.nosolid():
            cx=(xa+xb)/2
            for k in range(3): zc=z0+3.2+k*4.4; m.floor(Polygon([(cx-3.4,zc),(cx,zc+2.2),(cx+3.4,zc),(cx+3.4,zc+.42),(cx,zc+2.62),(cx-3.4,zc+.42)]),lambda x,z:gh(x,z)+.055,'plaster#white',grid=1.)
            m.floor((xa+.4,z1-1.0,xb-.4,z1-.82),lambda x,z:gh(x,z)+.056,'plaster#F2A900',grid=1.5)
        # safety rope line along the rim, open at the ramp
        for a,b in((-33.5,xa-2.2),(xb+2.2,19.)):
            X=np.arange(a,b+.1,2.4); P=[(x,gs(x,rim(x)-.4),rim(x)-.4) for x in X]
            for p in P: m.box(p[0]-.06,p[0]+.06,p[1]-.4,p[1]+1.05,p[2]-.06,p[2]+.06,'timber',bevel=.015)
            with m.nosolid():
                for p,q in zip(P[:-1],P[1:]): [rope(m,(p[0],p[1]+h,p[2]),(q[0],q[1]+h,q[2]),.09,.016,'fabric#C9B78F',n=5,k=6) for h in(.55,.97)]
            for p,q in zip(P[:-1],P[1:]): m.wtri([p,q,(q[0],q[1]+1.05,q[2]),(p[0],p[1]+1.05,p[2])],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'cloth')
        for x in(-24,-14,10.5): z=rim(x)-.55; y=gs(x,z); m.box(x-.03,x+.03,y,y+1.75,z-.03,z+.03,'steel_dark'); 
        for x in(-24,10.5):
            z=rim(x)-.55
            with m.at(x,gs(x,z)+1.28,z-.035,yaw=PI): art(m,'aviso_derrumbe',0,0,.03,box_=.02)
        # ------------------------------------------------ kiosk
        kx,kz=17.2,-8.0; y=gs(kx,kz)+.12; ya=-.30
        with m.at(kx,y,kz,yaw=ya): kiosk(m,B,kx,y,kz,ya)
        # ------------------------------------------------ gear racks under the sail
        sx,sz=5.6,-7.4; y=max(gs(sx+dx,sz+dz) for dx in(-4,4) for dz in(-3,3))+.10; m.floor(rrect(sx-4.6,sz-3.1,sx+4.6,sz+3.1,.5),y,'wood_deck',grid=2.,uvrot=PI/2); m.extrude(rrect(sx-4.6,sz-3.1,sx+4.6,sz+3.1,.5),y-.6,y-.012,'wood_deck',top='wood_deck'); B.cut(Polygon(rrect(sx-4.5,sz-3.0,sx+4.5,sz+3.0,.5)))
        C4=[(sx-5.0,y+2.7,sz-3.6),(sx+5.0,y+4.0,sz-3.6),(sx+5.0,y+2.7,sz+3.6),(sx-5.0,y+4.2,sz+3.6)]
        for p in C4: 
            b=(p[0]+(.25 if p[0]>sx else -.25),gs(p[0],p[2])-.3,p[2]+(.3 if p[2]>sz else -.3)); m.tube([b,(p[0]+(.06 if p[0]>sx else -.06),p[1]+.12,p[2]+(.06 if p[2]>sz else -.06))],.065,'metal_paint#white',n=10,solid=True)
        sail(m,C4)
        for k,z in enumerate((sz-1.9,sz+1.6)):
            m.box(sx-3.4,sx+3.4,y+1.72,y+1.80,z-.04,z+.04,'timber'); [m.box(x-.05,x+.05,y,y+1.80,z-.05,z+.05,'timber') for x in np.linspace(sx-3.4,sx+3.4,4)]; m.box(sx-3.4,sx+3.4,y+.42,y+.48,z-.32,z+.32,'wood_deck')
            for j in range(6): B.prop('paraglider_harness_pack',sx-2.8+j*1.12,y+.48,z,PI*(k==0)+.1*math.sin(j*3))
            with m.nosolid():
                for j in range(9):                                       # rolled wings hung on pegs, helmets
                    x=sx-3.0+j*.75; 
                    with fab(m,FAB[(j*3+k*2)%7]): m.lathe_=0; ellipsoid(m,x,y+1.28,z+.03,.13,.34,.12,'fabric',n=9,k=7)
                    m.tube([(x,y+1.72,z+.05),(x,y+1.60,z+.05)],.008,'steel_dark',n=4)
                    with m.tint(tuple(np.array(C(('F0E6D2','A8283A','2F62A3','E3B23C')[j%4]))/.55)): ellipsoid(m,x+.36,y+1.90,z,.12,.10,.145,'metal_paint',n=10,k=6)
        # ------------------------------------------------ spectator steps + benches
        tx,tz=-21.,3.; yt=gs(tx,tz)
        for k in range(3): m.box(tx-4.5,tx+4.5,yt-.4,yt+.40*(k+1),tz-1.0-k*.78,tz-.22-k*.78,'concrete_smooth#A9A59C',bevel=.02); m.box(tx-4.4,tx+4.4,yt+.40*(k+1),yt+.40*(k+1)+.045,tz-.86-k*.78,tz-.30-k*.78,'wood_deck',bevel=.01)
        for k in range(12): B.np(f'grada{k}',tx-3.8+(k%4)*2.5,yt+.45*(k//4+1),tz-.6-(k//4)*.78,'sit',yaw=0)
        # wind mast with anemometer, radio box
        x,z=-13.2,rim(-13.2)-3.4; y=gs(x,z); m.cyl(x,z,.045,y-.3,y+6.4,'metal_paint#white',n=10); 
        with m.nosolid():
            m.box(x-.5,x+.5,y+6.05,y+6.08,z-.015,z+.015,'steel'); [m.tube([(x+.5+.20*math.sin(a),y+6.25,z+.20*math.cos(a)),(x+.5,y+6.25,z)],.006,'steel',n=4) or ellipsoid(m,x+.5+.22*math.sin(a),y+6.25,z+.22*math.cos(a),.045,.045,.045,'plastic_black',n=7,k=5) for a in(0,2.1,4.2)]; m.cyl(x+.5,z,.012,y+6.06,y+6.25,'steel',n=6); m.box(x-.60,x-.30,y+6.10,y+6.26,z-.004,z+.004,'metal_paint#red'); m.box(x-.16,x+.16,y+1.1,y+1.55,z+.04,z+.16,'metal_paint#lgrey',bevel=.01); m.panel((x-.11,y+1.30,x+.11,y+1.47),'em_teal',z+.163)
        with m.at(-10.8,gs(-10.8,rim(-10.8)-9),rim(-10.8)-9,yaw=PI): [m.box(s*.42-.03,s*.42+.03,0,1.72,-.03,.03,'timber') for s in(-1,1)]; art(m,'reglas_vuelo',0,1.16,.035,box_=.03)
        # paver walk from the malecon to the kiosk and ramp
        wk=unary_union([LineString([(0,-16),(-1.5,-9),(-2,z0-1)]).buffer(1.1),LineString([(0,-14),(9,-12.2),(14.8,-10)]).buffer(1.0)]).difference(Polygon(rrect(sx-4.7,sz-3.2,sx+4.7,sz+3.2,.5))).difference(R).simplify(.05); m.floor(wk,lambda x,z:gh(x,z)+.035,'w:pavers_grey',grid=1.8); B.cut(wk.buffer(-.04)); [m.sweep([(0,-.3),(0,.055),(-.10,.055),(-.10,-.1)],[(x,gs(x,z),z) for x,z in seg(ring_xz(p))],'granite',closed=True,smooth=30) for p in polys(wk)]
    for x,z in((xa-3.2,rim(xa-3.2)-1.6),(xb+3.4,rim(xb+3.4)-1.6)): B.prop('windsock',x,gs(x,z),z)
    for k,x in enumerate((-15.,-28,8.4)): z=rim(x)-6.2+k; B.prop('banner_pole',x,gs(x,z),z,.2*k,variant=k)
    [B.prop('bench_wood',x,gs(x,-13.5),-13.5,0) for x in(-14,-26)]; B.prop('bin_recycling',12.2,gs(12.2,-11.6),-11.6,.2)
    yl=gs(-2,z1-2)+.05; B.np('launch',-2,yl,z1-2.2,'launch',yaw=0,links=['ramp']); B.np('ramp',-2,gs(-2,z0+2)+.05,z0+2,'path',links=['walk']); B.np('walk',-1.5,gs(-1.5,-9)+.04,-9,'path',links=['malecon','kiosk']); B.np('malecon',0,gs(0,-16),-16,'entrance'); B.np('kiosk',15.4,gs(15.4,-5.6),-5.4,'counter',yaw=PI*.92); [B.np(f'pilot{k}',-7+k*3.3,gs(-7+k*3.3,z0-1.5),z0-1.6,'wait',yaw=0,links=['ramp']) for k in range(4)]
    B.zones=[dict(id='launch',kind='takeoff',poly=[[xa,z0],[xb,z0],[xb+1.6,z1],[xa-1.6,z1]],heading=0),dict(id='landing_top',kind='landing',poly=[[-32,6],[-11,6],[-11,24],[-32,24]])]
    B.light(5.6,gs(5.6,-7.4)+2.7,-7.4,900,(1,.80,.52),8); 
    B.cam('ramp',(-2.5,1.75,z0-6.5),(-2,.4,z1),70); B.cam('kiosk',(11.,1.8,1.5),(15,1.6,-8),62); B.cam('aerial',(30,22,-24),(-3,0,10),54); B.cam('sail',(-2.5,1.75,-13),(6,1.5,-7),66); B.cam('sea',(-28,2.0,-3),(2,1.2,16),70); B.cam('steps',(-12,1.7,12),(-21,.8,2),66)
    B.sun=[42,320]; B.notes='Lawn from OSM; rim line from the DTM; kiosk at the mapped position. Launch ramp, sail and racks are plausible inventions.'; return B
def seg(q): import shapely; return np.asarray(shapely.segmentize(Polygon(q).exterior,1.5).coords)[:-1]
def kiosk(m,B,kx,ky,kz,ya):
    W,D,H=4.6,2.6,2.75; TL='metal_paint#1F6A73'; WD='wood_oak#C9A27C'
    m.box(-W/2-.5,W/2+.5,-.7,0,-D/2-.4,D/2+1.3,'concrete_worn',top='w:pavers_grey',bevel=.02)
    ring=[(-W/2,D/2),(-W/2,-D/2),(W/2,-D/2),(W/2,D/2)]
    for a,b,L in edges(ring_xz(Polygon(ring))):
        fr=abs(a[1]-D/2)<.01 and abs(b[1]-D/2)<.01; rt=abs(a[0]-W/2)<.01 and abs(b[0]-W/2)<.01
        ops=[opening(.35,L-1.35,1.02,2.18)] if fr else [opening(.8,1.7,0,2.1)] if rt else []
        with m.face(a,b): 
            wall(m,L,H,.10,WD,ops,mat_in='wood_paint#cream',grid=1.6)
            with m.nosolid(): [m.box(x-.012,x+.012,.02,H-.02,-.002,.012,'wood_dark') for x in np.arange(.2,L,.2) if not any(o['x0']-.02<x<o['x1']+.02 for o in ops)]
    m.floor((-W/2+.1,-D/2+.1,W/2-.1,D/2-.1),.02,'wood_floor')
    m.box(-W/2+.30,W/2-1.30,.98,1.04,D/2-.22,D/2+.34,'wood_dark',bevel=.012); m.box(-W/2+.2,W/2-1.2,2.18,2.24,D/2-.02,D/2+.06,TL)
    m.box(-W/2-.45,W/2+.45,H,H+.14,-D/2-.35,D/2+.95,TL,bevel=.02); m.floor((-W/2-.4,-D/2-.3,W/2+.4,D/2+.9),H-.005,'wood_oak#C9A27C',down=True)
    with m.nosolid(): art(m,'parapuerto',0,H+.56,D/2+.55,em=False,box_=.06,boxmat=TL); [m.box(s*1.3-.03,s*1.3+.03,H+.1,H+.9,D/2+.42,D/2+.48,'steel_dark') for s in(-1,1)]; art(m,'tarifa_vuelo',W/2-.72,1.62,D/2+.02,box_=.02,boxmat='wood_dark'); m.box(-.8,.8,H+.16,H+.22,-1.0,-.1,'steel_dark'); m.panel((-.76,-.0,.76,.02),'glass_dark',0) if False else None
    with m.at(-1.0,H+.45,-.35,pitch=-1.05),m.nosolid(): m.box(-.8,.8,-.5,.5,-.03,.02,'glass_win'); m.box(-.82,.82,-.52,.52,-.04,.0,'steel')
    with m.at(-W/2,1.75,0,yaw=-PI/2): art(m,'st_salida',0,0,.02,w=1.,box_=.02) if False else None
    L=leaf('kiosk_door',.88,2.08,'wood_oak',style='plank',hinge='left'); p=m.pt((W/2-.05,0.02,D/2-.8-.9+.9))[0]
    # door in the right-hand wall (facade x .8-1.7 from the front corner)
    q=m.pt((W/2-.06,.02,D/2-.81))[0]; B.door('kiosk',*q,ya+PI/2,.88,2.08,L,hinge='left',locked=True); c=m.pt((0,2.5,.2))[0]; B.light(*c,700,(1,.84,.6),4.5,when='night'); c=m.pt((-.6,2.55,D/2+.7))[0]; B.light(*c,600,(1,.84,.6),5)
    for id_,x,z,y in(('cash_register',.9,D/2-.05,1.04),('ph:radio_military',-.4,D/2-.12,1.04),('ph:binoculars',-1.2,D/2-.08,1.04),('stool_metal' if False else 'bar_stool',.2,.15,.02),('shelf_gondola' if False else 'ph:rack_steel_a',-1.4,-D/2+.45,.02)): w=m.pt((x,y,z))[0]; B.prop(id_,*w,ya)
if __name__=='__main__': build().finish(rays=30,dist=4.,lods=((1,None),(2,(.42,.02)),(4,(.13,.2))),maxd=(35,110,None),dirt=.6)
