"""Bus-rapid-transit island station in the expressway trench: raised platform, gull-wing canopies, glass screens with sliding doors, fare gates, stair and lift to the overpass."""
from lm import *; from parts import *; from stalls import *
K=.0082; XA,XB=-1.75,6.25; XC=2.25; PY=.95; WH,DG='metal_paint#E9E7E0','metal_paint#3A3F45'
def shear(B,k):
    """tilt the finished flat model along z to follow the trench gradient"""
    for m in(B.m,B.i):
        for q in m.parts: q['p'][:,1]+=k*q['p'][:,2]
        for s,p,i in m.walk: p[:,1]+=k*p[:,2]
    for L in(B.props,B.lights,B.nav,B.doors): 
        for d in L: d['pos'][1]=round(d['pos'][1]+k*d['pos'][2],3)
    for c in B.cams: c['eye'][1]+=k*c['eye'][2]; c['at'][1]+=k*c['at'][2]
def wing(m,z0,z1,lit=True):
    """gull-wing canopy: valley over the platform axis, eaves over the bus lanes"""
    yv,ye=4.15,5.25; hw=5.55; n=int(round((z1-z0)/5.5)); Z=np.linspace(z0,z1,n+1)
    for s in(-1,1):
        xe=XC+s*hw; a,b=(XC,yv),(xe,ye); f=lambda x:yv+(ye-yv)*abs(x-XC)/hw
        P=[(XC,yv+.16,z1),(xe,ye+.16,z1),(xe,ye+.16,z0),(XC,yv+.16,z0)]; m.quad(*(P if s>0 else [P[1],P[0],P[3],P[2]]),'corrugated#white',uv=[(z1,0),(z1,hw),(z0,hw),(z0,0)] if s>0 else [(z1,hw),(z1,0),(z0,0),(z0,hw)],nu=2,nv=n)
        Q=[(p[0],p[1]-.20,p[2]) for p in P]; m.quad(*([Q[1],Q[0],Q[3],Q[2]] if s>0 else Q),WH,nu=2,nv=n,solid=False)
        with m.nosolid(): 
            m.box(min(xe,xe+s*.05),max(xe,xe+s*.05),ye-.10,ye+.24,z0,z1,'metal_paint#2F7C86'); [m.quad(*( [(XC,yv-.05,z),(xe,ye-.05,z),(xe,ye+.18,z),(XC,yv+.18,z)] if (s>0)==(z==z1) else [(xe,ye-.05,z),(XC,yv-.05,z),(XC,yv+.18,z),(xe,ye+.18,z)]),'metal_paint#2F7C86') for z in(z0,z1)]
            for z in Z:                                                  # tapered ribs + raked struts
                G=[(XC+s*.10,yv-.40),(xe-s*.25,ye-.16),(xe-s*.25,ye-.04),(XC+s*.10,yv-.04)]; 
                with m.at(0,0,z): m.prism(Polygon(G),-.05,.05,DG,back=DG,solid=False)
                m.tube([(XC+s*.16,2.35,z),(XC+s*2.9,f(XC+s*2.9)-.24,z)],.055,DG,n=8)
            for x in(XC+s*1.9,XC+s*3.8): m.tube([(x,f(x)-.09,z0),(x,f(x)-.09,z1)],.05,DG,n=6)
            if lit: m.quad(*[(XC+s*2.55-.06,f(XC+s*2.55)-.055+.0,z1-.6),(XC+s*2.55-.06,f(XC+s*2.55)-.055,z0+.6),(XC+s*2.55+.06,f(XC+s*2.55)-.055,z0+.6),(XC+s*2.55+.06,f(XC+s*2.55)-.055,z1-.6)],'em_cool')
    for z in Z: m.cyl(XC,z,.15,PY,yv-.02,DG,n=14); m.box(XC-.24,XC+.24,PY,PY+.03,z-.24,z+.24,'steel_dark',solid=False); m.box(XC-.2,XC+.2,2.2,2.5,z-.13,z+.13,DG,bevel=.02,solid=False)
    m.box(XC-.16,XC+.16,yv-.02,yv+.13,z0,z1,'steel_dark',solid=False)
def screens(B,m,stops,z0,z1):
    """glazed edge screens with triple sliding door bays at each stop"""
    bays=[z+d for z in stops for d in(-6.2,0,6.2)]; W=1.9
    for x,s in((XA+.22,-1),(XB-.22,1)):
        cut=sorted(bays); e=[z0]+[v for b in cut for v in(b-W/2,b+W/2)]+[z1]
        for a,b in zip(e[::2],e[1::2]):
            n=max(1,round((b-a)/2.2)); zs=np.linspace(a,b,n+1)
            with m.nosolid():
                for z in zs: m.box(x-.035,x+.035,PY,PY+2.35,z-.035,z+.035,DG)
                m.box(x-.04,x+.04,PY+.02,PY+.10,a,b,DG); m.box(x-.04,x+.04,PY+2.27,PY+2.35,a,b,DG); m.box(x-.03,x+.03,PY+.95,PY+1.0,a,b,'steel')
                for p,q in zip(zs[:-1],zs[1:]): m.quad(*[(x,PY+.10,p+.04),(x,PY+.10,q-.04),(x,PY+2.27,q-.04),(x,PY+2.27,p+.04)],'glass'); m.box(x-.007,x+.007,PY+1.34,PY+1.40,p+.04,q-.04,'plaster#white')
            m.wtri([(x,PY,a),(x,PY,b),(x,PY+2.35,b),(x,PY+2.35,a)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'glass')
        for k,b in enumerate(cut):
            with m.nosolid(): m.box(x-.09,x+.09,PY+2.20,PY+2.50,b-W/2-.95,b+W/2+.95,DG,bevel=.01); m.box(x-.045,x+.045,PY,PY+2.2,b-W/2-.05,b-W/2,'steel'); m.box(x-.045,x+.045,PY,PY+2.2,b+W/2,b+W/2+.05,'steel'); 
            with m.at(x,PY+2.35,b,yaw=-PI/2 if s>0 else PI/2),m.nosolid(): text3d(m,f'PUERTA {k%3+1}  ·  {"NORTE" if s<0 else "SUR"}','BarlowCondensed-Semi' if False else 'BarlowCondensed',0,-.055,.11,.004,'em_aji',z=.092,seg=2,lod=L0)
            for hinge,ya in(('left',0),('right',0)):
                nm='slide_'+hinge
                if nm not in _leaf:
                    q=Mesh(nm); g=1 if hinge=='left' else -1; x0,x1=sorted((0,g*W/2)); 
                    for u in(x0,x1-.05): q.box(u,u+.05,0,2.16,-.02,.02,'steel')
                    q.box(x0+.05,x1-.05,0,.08,-.02,.02,'steel'); q.box(x0+.05,x1-.05,2.10,2.16,-.02,.02,'steel'); q.box(x0+.05,x1-.05,.08,2.10,-.005,.005,'glass'); q.box(x0+.05,x1-.05,1.30,1.36,-.007,.007,'plaster#white'); _leaf[nm]=q
                zz=b-W/2 if (hinge=='left')==(s<0) else b+W/2; B.door(f'anden_{"o" if s<0 else "e"}{k}_{hinge[0]}',x,PY+.01,zz,PI/2*(-1 if s<0 else 1),W/2,2.16,_leaf[nm],kind='slide',hinge=hinge,open=.88,auto='bus')
_leaf={}
def build():
    _leaf.clear(); B=LM('via_expresa_station',lift=0.); m=B.m; Z0,Z1=-60.,57.; 
    with m.solid('stone'):
        B.cut(Polygon([(XA+.05,Z0+.05),(XB-.05,Z0+.05),(XB-.05,Z1+15),(XA+.05,Z1+15)]))
        m.box(XA,XB,-.9,PY-.02,Z0,Z1,'concrete_smooth',skip='Y'); m.floor((XA+.34,Z0,XB-.34,Z1),PY,'terrazzo#C9C6BD',grid=3.)
        for x0,x1 in((XA,XA+.34),(XB-.34,XB)): m.box(x0,x1,PY-.10,PY,Z0,Z1,'granite_dark',bevel=.01)
        with m.nosolid():
            for x in(XA+.52,XB-.94): m.floor((x,Z0+1,x+.42,Z1-1),PY+.004,'w:tactile_yellow',grid=6.)
            for x,s in((XA,-1),(XB,1)): m.box(min(x,x+s*.09),max(x,x+s*.09),.55,.82,Z0+.5,Z1-.5,'rubber',bevel=.02); m.box(min(x,x+s*.01),max(x,x+s*.01),.86,.92,Z0,Z1,'plaster#E3B23C')
        # north end: ramp down to lane level for staff + railing
        railing(m,[(XA+.2,PY,-44.),(XA+.2,PY,Z0+.2),(XB-.2,PY,Z0+.2),(XB-.2,PY,-44.)],h=1.1,every=2.,mat='steel',rails=(.25,.5,.75)); railing(m,[(XA+.2,PY,37.5),(XA+.2,PY,Z1)],h=1.1,every=2.,mat='steel',rails=(.25,.5,.75)); railing(m,[(XB-.2,PY,37.5),(XB-.2,PY,Z1)],h=1.1,every=2.,mat='steel',rails=(.25,.5,.75))
        wing(m,-42.,-18.); wing(m,11.,36.5)
        # low glass link roof between the canopies
        with m.nosolid():
            for z in np.linspace(-16.5,9.5,6): m.cyl(XC,z,.09,PY,3.55,DG,n=10); m.box(XC-2.3,XC+2.3,3.50,3.60,z-.05,z+.05,DG)
            for x in(-2.3,-.75,.75,2.3): m.box(XC+x-.03,XC+x+.03,3.60,3.66,-18,11,DG)
            m.box(XC-2.4,XC+2.4,3.66,3.69,-18,11,'glass_frost'); m.box(XC-.05,XC+.05,3.40,3.45,-16,9,'em_cool')
        screens(B,m,(-29.,25.),-43.,37.)
        # fare line
        zg=42.; 
        for k in range(5):
            x=XA+1.35+k*1.05; m.box(x-.13,x+.13,PY,PY+1.02,zg-.75,zg+.75,'steel',bevel=.02)
            with m.nosolid(): m.box(x-.10,x+.10,PY+1.02,PY+1.05,zg-.6,zg+.6,'plastic_black'); m.floor((x-.05,zg+.35,x+.05,zg+.5),PY+1.055,'em_green'); 
            if k<4:
                with m.nosolid(): [m.box(x+.15,x+.48,PY+.35,PY+.95,zg-.01+q,zg+.01+q,'glass_green') for q in(0,)]; m.box(x+.57,x+.90,PY+.35,PY+.95,zg-.01,zg+.01,'glass_green')
        for a,b in((XA+.3,XA+1.2),(XA+5.7,XB-.3)): m.box(a,b,PY,PY+1.1,zg-.02,zg+.02,'glass',solid=True); 
        booth(m,B,XB-2.0,46.2)
        for k,z in enumerate((47.2,48.5)): 
            m.box(XA+.55,XA+1.15,PY,PY+1.75,z-.42,z+.42,'metal_paint#2F7C86',bevel=.03)
            with m.at(XA+1.15,PY,z,yaw=PI/2),m.nosolid(): m.panel((-.26,1.10,.26,1.48),'em_teal',.004); m.box(-.10,.10,.80,.98,0,.02,'plastic_black'); m.box(-.2,.2,.45,.60,0,.015,'steel_dark')
        # signs
        for ya in(0,PI):
            with m.at(XA+1.6,PY+1.75,39.0,yaw=ya): art(m,'ruta',0,0,.03,box_=.03)
        for ya in(0,PI):
            with m.at(XC,PY+2.0,-17.2,yaw=ya): art(m,'ruta',0,0,.03,box_=.03)
        with m.at(XC,PY+2.0,-17.2): m.box(-1.25,-1.2,-2,.4,-.03,.03,'steel_dark',solid=False); m.box(1.2,1.25,-2,.4,-.03,.03,'steel_dark',solid=False)
        for z,ya in((36.62,0.),(10.88,PI),(-17.88,0.),(-42.12,PI)):
            with m.at(XC,4.62,z,yaw=ya): art(m,'estacion',0,.34,.02,w=4.6,em=True,box_=.10,boxmat='metal_paint#1F5C64')
        for s,x in((-1,XC-5.62),(1,XC+5.62)):
            for z in(-30.,23.7):
                with m.at(x,5.08,z,yaw=s*PI/2): art(m,'estacion',0,0,.03,w=4.,box_=.06,boxmat='metal_paint#1F5C64')
        for z in(-36,-24.5,18.,31.): led(m,XC,3.35,z,('B  3 min','C  7 min','B  1 min','A  9 min')[int(abs(z))%4])
        for z in(-38.5,-33,-22.,14.,28.2,33.): seat(m,XC-1.2,z,PI/2); seat(m,XC+1.2,z,-PI/2); B.np(f'banco{len(B.nav)}',XC-1.4,PY+.45,z,'sit',yaw=-PI/2)
        for z in(-26,16,40.2,52): B.prop('bin_recycling',XC,PY,z,PI/2)
        access(m,B,Z1)
    for z in np.arange(-39,-19,5.5).tolist()+np.arange(14,36,5.5).tolist():
        for s in(-1,1): B.light(XC+s*2.55,4.35,z,1900,(.86,.94,1.),8)
    for z in(-13,-3,6): B.light(XC,3.35,z,1300,(.86,.94,1.),7)
    for z in(41,48,55): B.light(XC,3.4,z,1200,(1,.9,.75),7)
    N=[('norte',-52),('a1',-35),('a2',-29),('a3',-22),('c1',-8),('c2',4),('b1',19),('b2',25),('b3',31),('gate',42),('hall',50),('stair0',57.5)]
    for k,(n,z) in enumerate(N): B.np(n,XC-.6 if n not in('gate',) else XA+1.87,PY,z,'gate' if n=='gate' else 'path',links=[N[k-1][0]] if k else [])
    for z in(-29,25): [B.np(f'fila{x:+.0f}_{z}',XA+1.3 if x<0 else XB-1.3,PY,z+2,'queue',yaw=x*PI/2,links=['a2' if z<0 else 'b2']) for x in(-1,1)]
    B.cam('platform',(3.4,2.65,38.5),(.8,2.1,10),72); B.cam('lane',(12.5,1.9,-8),(3,3.0,20),70); B.cam('aerial',(34,24,52),(2,1,10),50); B.cam('stairs',(1.4,2.6,48),(1.2,4.0,66),72); B.cam('west',(-12,6.6,-52),(2,2,-26),62); B.cam('gates',(XC,2.6,50),(XC,1.9,36),70)
    shear(B,K); B.sun=[55,20]; B.notes='Platform between the two bus lanes (centre lines x -3.5 and +8 local). Upper link ends at local (0,79) at overpass sidewalk level: deck_437191069 needs a 3 m gap in its parapet there. Station layout approximate; station name verified, no operator logo.'; return B
def booth(m,B,x,z):
    with m.at(x,PY,z):
        m.box(-.95,.95,0,1.05,-1.2,1.2,DG); 
        with m.nosolid(): 
            for a,b in((-.93,-1.18),(.93,-1.18),(-.93,1.18),(.93,1.18)): m.box(a-.04,a+.04,1.05,2.4,b-.04,b+.04,'steel_dark')
            m.box(-.9,.9,1.05,2.4,-1.19,-1.17,'glass'); m.box(-.9,.9,1.05,2.4,1.17,1.19,'glass'); m.box(-.94,-.92,1.05,2.4,-1.15,1.15,'glass'); m.box(.92,.94,1.05,2.4,-1.15,1.15,'glass'); m.box(-1.1,1.1,2.4,2.55,-1.35,1.35,'metal_paint#2F7C86',bevel=.02); m.box(-.5,.5,2.36,2.39,-.6,.6,'em_soft')
        m.wbox(-.95,.95,1.05,2.5,-1.2,1.2,'glass')
def led(m,x,y,z,t):
    with m.nosolid():
        for s,ya in((1,0),(-1,PI)):
            with m.at(x,y,z,yaw=ya): m.box(-.78,.78,-.17,.17,0,.07,'plastic_black',bevel=.01); text3d(m,t,'BarlowCondensed',0,-.075,.15,.004,'em_aji',z=.07,seg=2,lod=L0|L1,maxw=1.35)
        [m.box(x+d-.012,x+d+.012,y+.17,y+.95,z-.012,z+.012,'steel_dark') for d in(-.6,.6)]
def seat(m,x,z,ya):
    with m.at(x,PY,z,yaw=ya):
        m.box(-.95,.95,.42,.46,-.20,.22,'steel',bevel=.01); 
        with m.nosolid(): m.box(-.95,.95,.56,.86,-.25,-.225,'steel',bevel=.008); [m.box(s*.7-.03,s*.7+.03,0,.42,-.18,.18,'steel_dark') for s in(-1,1)]; [m.box(s*.7-.02,s*.7+.02,.44,.72,-.235,-.20,'steel_dark') for s in(-1,1)]
def access(m,B,Z1):
    """stair (climbs south) + lift tower + link bridge to the overpass sidewalk"""
    top=6.60; n=34; run=.29; x0,x1=-.95,1.95; zs=Z1+.6; L=n*run; zt=zs+L; CO='concrete_smooth'
    with m.at((x0+x1)/2,PY,zs,yaw=PI): m.stairs(x1-x0,n,(top-PY)/n,run,'granite',side=CO,nose=.02)
    m.box(XA,XB,-.9,PY-.02,Z1,zs+1.2,CO,skip='Y'); m.floor((XA,Z1,XB,zs+1.2),PY,'terrazzo#C9C6BD',grid=3.); m.box(XA,XB,-.9,-.02,zs+1.2,zt+3.2,CO)
    ln=79.0; m.box(x0-.25,4.0,top-.28,top-.02,zt,ln,CO,skip='Y'); m.floor((x0-.25,zt,4.0,ln),top,'w:sidewalk_slab',grid=3.); m.box(4.0,6.2,top-.28,top,zt+.0,zt+2.4,CO)
    for z in(zt+.5,zt+5.,ln-1.4): 
        for x in(x0+.1,3.6): m.box(x-.2,x+.2,-.9,top-.26,z-.2,z+.2,CO,bevel=.02)
    ps=[(x0+.03,PY,Z1+.6),(x0+.03,top,zt),(x0+.03,top,ln-.1)]; qs=[(x1-.03,PY,Z1+.6),(x1-.03,top,zt)]
    for p in(ps,qs): railing(m,p,h=1.05,every=1.6,mat='steel',rails=(.12,),glass='glass'); 
    railing(m,[(x1-.03,top,zt),(4.0,top,zt)],h=1.05,every=1.6,mat='steel',rails=(.12,),glass='glass'); railing(m,[(3.95,top,zt+2.5),(3.95,top,ln-.1)],h=1.05,every=1.6,mat='steel',rails=(.12,),glass='glass')
    # lift tower
    a0,a1,b0,b1=4.05,6.15,zt+.1,zt+2.3; H=top+3.1
    with m.nosolid():
        for x in(a0,a1):
            for z in(b0,b1): m.box(x-.07,x+.07,PY-1.,H,z-.07,z+.07,DG)
        for y in(PY+2.6,top-.2,H-.1): m.box(a0,a1,y,y+.1,b0-.05,b0+.05,DG); m.box(a0,a1,y,y+.1,b1-.05,b1+.05,DG); m.box(a0-.05,a0+.05,y,y+.1,b0,b1,DG); m.box(a1-.05,a1+.05,y,y+.1,b0,b1,DG)
        for q in([(a1,b1),(a1,b0)],[(a1,b0),(a0,b0)],[(a0,b1),(a1,b1)]): 
            (x,z),(u,w)=q; m.quad((x,PY,z),(u,PY,w),(u,H-.1,w),(x,H-.1,z),'glass_green')
        m.box(a0-.15,a1+.15,H,H+.14,b0-.15,b1+.15,'metal_paint#2F7C86',bevel=.02); m.box(a0+.1,a1-.1,PY+.05,PY+2.3,b0+.1,b1-.1,'steel',bevel=.01)
    m.wbox(a0,a1,PY-1,H,b0,b1,'glass'); B.prop('elevator_door',a0-.03,PY,(b0+b1)/2,-PI/2); B.prop('elevator_door',a0-.03,top,(b0+b1)/2,-PI/2)
    m.box(XA+.0,XB,-.9,PY,zs+1.2,zs+1.35,CO)
    # stair roof: light steel frames + translucent sheet
    with m.nosolid():
        for k in range(6):
            z=zs+k*L/5; y=PY+(top-PY)*k/5; [m.tube([(x,y,z),(x,y+2.75,z)],.045,DG,n=8) for x in(x0-.12,x1+.12)]; m.box(x0-.2,x1+.2,y+2.72,y+2.80,z-.04,z+.04,DG)
        G=np.array([[(x0-.4,PY+2.84+(top-PY)*k/5,zs+k*L/5+(-.4 if k==0 else .4 if k==5 else 0)),(x1+.4,PY+2.84+(top-PY)*k/5,zs+k*L/5+(-.4 if k==0 else .4 if k==5 else 0))] for k in range(6)]); m.loft(G,'glass_poly')
    for k in range(3): B.light((x0+x1)/2,PY+2.6+(top-PY)*(k+.5)/3,zs+L*(k+.5)/3,900,(.9,.95,1.),6)
    B.np('stair1',.5,top,zt+.6,'path',links=['stair0']); B.np('puente',1.2,top,ln-.6,'entrance',links=['stair1']); B.np('lift0',a0-.8,PY,(b0+b1)/2 if False else Z1+.5,'path',links=['stair0'])
if __name__=='__main__': build().finish(rays=26,dist=5.,lods=((1,None),(2,(.45,.02)),(4,(.15,.25))),maxd=(45,140,None),dirt=.5)
