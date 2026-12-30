"""Interior helpers: partitions with trimmed doorways, skirtings, ceilings, skylights, rugs, wall pictures."""
from kit import *; from parts import *; from stalls import *
def _skirt(m,L,ops,h,d,mat,z,back=False):
    xs=[0]; [xs.extend([o['x0']-.10,o['x1']+.10]) for o in sorted(ops,key=lambda o:o['x0']) if o['y0']<h]; xs.append(L)
    with m.nosolid(),m.lod(L0|L1):
        for a,b in zip(xs[::2],xs[1::2]):
            if b-a>.05: m.box(a,b,0,h,*((z,z+d) if not back else (z-d,z)),mat,bevel=.006,skip='xX' if False else '')
def partition(m,p0,p1,H,t=.14,A='plaster#white',B=None,ops=(),y=0.,trim='wood_dark',skirt='wood_dark',sh=.14,grid=1.6,arw=.10,wains=None):
    """wall standing on p0->p1 (outer face on the right hand), thickness to the left; ops along the wall. A = right face, B = left face"""
    L=math.dist(p0,p1); ops=list(ops); B=B or A
    with m.face(p0,p1,y):
        wall(m,L,H,t,A,ops,mat_in=B,grid=grid)
        if skirt: _skirt(m,L,ops,sh,.018,skirt,0); _skirt(m,L,ops,sh,.018,skirt,-t,True)
        if trim:
            for o in ops:
                if o.get('trim',True): 
                    r=o['rise']; architrave(m,o['x0'],o['x1'],o['y0'],o['y1'],arw,.022,trim,r,foot=o['y0']<.05)
                    with m.at(L,0,-t,yaw=PI): architrave(m,L-o['x1'],L-o['x0'],o['y0'],o['y1'],arw,.022,trim,r,foot=o['y0']<.05)
        if wains:
            mt,hh=wains; xs=[0]; [xs.extend([o['x0']-arw,o['x1']+arw]) for o in sorted(ops,key=lambda o:o['x0']) if o['y0']<hh]; xs.append(L)
            for a,b in zip(xs[::2],xs[1::2]):
                if b-a>.1:
                    with m.nosolid(): m.box(a,b,sh,hh,0,.02,mt); m.box(a,b,hh,hh+.05,0,.04,trim or mt,bevel=.008); m.box(a,b,sh,hh,-t-.02,-t,mt); m.box(a,b,hh,hh+.05,-t-.04,-t,trim or mt,bevel=.008)
def D_(x,w=1.,h=2.3,rise=0.,**k): return opening(x-w/2,x+w/2,0,h,rise,'door',**k)
def cornice_room(m,P,y,mat='plaster#white',h=.16,p=.14):
    """plaster cove along a room perimeter, facing inwards"""
    q=[tuple(v) for v in np.asarray(orient(P if hasattr(P,'exterior') else Polygon(P),1.).exterior.coords)[:-1]]
    with m.nosolid(),m.lod(L0|L1): m.sweep([(0,0),(.02,.01),(.04,h*.4),(p*.6,h*.8),(p,h*.92),(p,h)],q,mat,closed=True,y=y-h)
def rug(m,x,z,w,d,y,mat='carpet#8E3B32',border='carpet#D9C48E',yaw=0.):
    with m.at(x,y,z,yaw=yaw),m.nosolid(): m.floor((-w/2,-d/2,w/2,d/2),.012,border); m.floor((-w/2+.09,-d/2+.09,w/2-.09,d/2-.09),.015,mat); m.floor(sbox(-w/2+.20,-d/2+.20,w/2-.20,d/2-.20).difference(sbox(-w/2+.235,-d/2+.235,w/2-.235,d/2-.235)),.018,border); m.extrude((-w/2,-d/2,w/2,d/2),0,.012,border,cap=False)
def picture(m,name,x,y,z,yaw,w=None,frame='wood_dark',fw=.05,fd=.035):
    with m.at(x,y,z,yaw=yaw): art(m,name,0,0,.02,w=w,frame=frame,fw=fw,fd=fd)
def teatina(m,mi,x,z,y0,y1,w=1.5,d=1.1,h=1.35,mat='plaster#white',face=0.):
    """Lima roof lantern: sloped wedge skylight; m exterior, mi interior shaft (ceiling y0, roof y1)"""
    with m.at(x,y1,z,yaw=face):
        q=[(-d/2,0),(d/2,0),(d/2,h),(-d/2,.25)]
        with m.at(yaw=PI/2): m.prism(Polygon([(a,b) for a,b in q]),-w/2,w/2,mat,back=mat)
        with m.at(0,0,0): window(m,-w/2+.12,w/2-.12,.30,h-.12,-.0+d/2-d+.0,0,3,2,frame='wood_paint#white') if False else None
        with m.face((-d/2+.0,0),(-d/2+.0,0.001)) if False else m.at(yaw=-0.): m.box(-w/2+.10,w/2-.10,.22,h-.10,d/2-.01,d/2+.012,'glass_win',solid=False)
    with mi.at(x,0,z,yaw=face): 
        for a,b,c,e in(((-w/2+.08,-d/2+.08),(w/2-.08,-d/2+.08),0,0),((w/2-.08,-d/2+.08),(w/2-.08,d/2-.08),0,0),((w/2-.08,d/2-.08),(-w/2+.08,d/2-.08),0,0),((-w/2+.08,d/2-.08),(-w/2+.08,-d/2+.08),0,0)): mi.quad((a[0],y0,a[1]),(b[0],y0,b[1]),(b[0],y1+.30,b[1]),(a[0],y1+.30,a[1]),mat,solid=False)
        with mi.nosolid(): mi.floor((-w/2+.08,-d/2+.08,w/2-.08,d/2-.08),y1+.30,'em_day',down=True)
    return sbox(-w/2+.08,-d/2+.08,w/2-.08,d/2-.08) if not face else None
def pendant(m,x,z,y,L=.8,r=.17,mat='glass_frost',cord='plastic_black'):
    with m.nosolid(): m.tube([(x,y,z),(x,y-L,z)],.006,cord,n=4); m.cyl(x,z,.05,y-.03,y,'brass',n=10); ellipsoid(m,x,y-L-r*.8,z,r,r*.85,r,'em_soft',n=14,k=9); m.lathe_=0
def table(m,x,z,w,d,h,y=0.,top='wood_oak',leg='wood_dark',yaw=0.,t=.035):
    with m.at(x,y,z,yaw=yaw): m.box(-w/2,w/2,h-t,h,-d/2,d/2,top,bevel=.008); m.box(-w/2+.05,w/2-.05,h-t-.08,h-t,-d/2+.05,d/2-.05,leg,solid=False); [m.box(sx*(w/2-.07)-.025,sx*(w/2-.07)+.025,0,h-t,sz*(d/2-.07)-.025,sz*(d/2-.07)+.025,leg,solid=False) for sx in(-1,1) for sz in(-1,1)]
def vitrine(m,x,z,w=1.5,d=.6,h=.95,y=0.,yaw=0.,mat='wood_dark'):
    """museum table case with glass box"""
    with m.at(x,y,z,yaw=yaw):
        m.box(-w/2,w/2,h-.12,h,-d/2,d/2,mat,bevel=.008); [m.box(sx*(w/2-.05)-.02,sx*(w/2-.05)+.02,0,h-.12,sz*(d/2-.05)-.02,sz*(d/2-.05)+.02,mat,solid=False) for sx in(-1,1) for sz in(-1,1)]; m.wbox(-w/2,w/2,0,h+.28,-d/2,d/2,'wood')
        with m.nosolid(): m.floor((-w/2+.03,-d/2+.03,w/2-.03,d/2-.03),h+.004,'velvet#6E2620'); m.box(-w/2+.02,w/2-.02,h,h+.26,-d/2+.02,d/2-.02,'glass'); [m.box(sx*(w/2-.02)-.008,sx*(w/2-.02)+.008,h,h+.265,sz*(d/2-.02)-.008,sz*(d/2-.02)+.008,'brass') for sx in(-1,1) for sz in(-1,1)]
