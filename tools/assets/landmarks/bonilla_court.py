"""Original walkable sports hall fitted to the Bonilla coliseum shell."""
from math import pi, cos, sin
import numpy as np
from shapely import affinity
from shapely.geometry import Point, Polygon, LineString, box
from shapely.ops import unary_union
from kit import MID, L0, L2
from parts import facade, W_, leaf, text3d, window

# Plan in landmark metres. Both generator and paving share the same ring.
CENTRE = (73.6,41.6)
R, HALF, N = 21.6,10.,11
LEVEL = .30
RISE = .235  # seven tiers remain within the stream’s ground-height search above the falling plaza
BLUE, NAVY = 'metal_paint#2C5FB3','metal_paint#1A355C'
WHITE, CREAM = 'metal_paint#white','plaster#F0EEE6'
GOLD, RED = 'metal_paint#F0AD38','metal_paint#E95728'
FONT = 'BarlowCondensed-SemiBold'


def ring():
    q = [(HALF+R*sin(t),R*cos(t)) for t in np.linspace(0,pi,N+1)]
    return (q + [(-x,-z) for x,z in q])[::-1]


def _slab():
    # The two entrance blocks are recessed relative to the ends of the oval.
    return Polygon(ring()).difference(unary_union(
        [box(-10,min(s*20.2,s*22),10,max(s*20.2,s*22)) for s in (-1,1)]))


def footprint():
    p = _slab().union(box(-2.3,-24.8,2.3,24.8))
    return affinity.translate(p,*CENTRE)


def kickplate(m,length,door):
    """Interior wall protection starts at the court plane. The shell below
    that plane sees the outdoor light, so stop the finish at the floor."""
    ranges = ((0,length/2-1.21),(length/2+1.21,length)) if door else ((0,length),)
    with m.nosolid():
        for a,b in ranges:
            m.box(a,b,LEVEL+.006,LEVEL+1.13,-.40,-.288,BLUE)
            m.box(a,b,LEVEL+1.13,LEVEL+1.17,-.415,-.288,WHITE)
            m.box(a,b,LEVEL+.003,LEVEL+.127,-.423,-.288,NAVY)


def entrance(B,m,side):
    """A pair of sliding leaves between fixed side lights in the original opening."""
    ops = [W_(10.8,4.20,LEVEL,3.30,void=True,sill=False,surround=False)]
    for x in (4,17.6):
        ops.append(W_(x,2.2,.05,2.6,nx=2,ny=1,gl=BLUE,sill=False,surround=False))
    facade(m,21.6,4.5,CREAM,ops,-.60,t=.2,depth=.12,frame=WHITE,
           lit=0.,mi=B.i,mat_in=CREAM)
    with m.at(10.8,LEVEL,0):
        window(m,-2.1,2.1,2.51,3.,-.074,nx=4,ny=1,glass='glass_frost',frame=BLUE)
        m.box(-2.14,2.14,2.43,2.57,-.225,.01,BLUE)
        for s,hinge in ((-1,'left'),(1,'right')):
            x0,x1 = sorted((s*1.05,s*2.1))
            window(m,x0,x1,0,2.46,-.04,nx=1,ny=2,glass='glass',frame=BLUE)
            key = 'coliseo_'+('s' if side>0 else 'n')+'_'+hinge[0]
            model = leaf('glass_bonilla_'+hinge,1.04,2.42,BLUE,t=.05,style='glass',
                         hinge=hinge,rows=(.46,.54),glass='glass',handle='steel',fr=.08)
            p = m.pt((s*1.045,.005,-.165))[0]
            B.door(key,*p,0 if side>0 else pi,1.04,2.42,model,kind='slide',
                   hinge=hinge,open=1.055,auto='entrance')
        with m.nosolid(),m.at(0,0,-.228,yaw=pi):
            m.box(-.53,.53,2.57,2.92,-.02,.015,'metal_paint#1E6F49')
            text3d(m,'SALIDA',FONT,0,2.648,.17,.004,'em_soft',z=.019,seg=2,track=.06,flat_lod=False)


def _approach(B,m,y0,side):
    """Join the sloping court plaza to a single continuous flat playing floor."""
    cx,cz = CENTRE
    z0,z1 = sorted((side*20.2,side*24.8))
    def ramp(x,z):
        g = B.gh(x+cx,np.full_like(z,cz+side*24.8))-y0
        return LEVEL+(g-LEVEL)*(np.abs(z)-20.2)/4.6
    with m.solid('stone'):
        m.floor(box(-2.3,z0,2.3,z1),ramp,'concrete_smooth',grid=.45)
        for sign in (-1,1):
            x = sign*2.3
            q = np.array([z0,z1])
            h = ramp(np.full_like(q,x),q)
            m.quad((x,-.58,z0),(x,-.58,z1),(x,h[1],z1),(x,h[0],z0),'concrete_smooth')
            z = side*20.91
            m.box(10*sign-.145,10*sign+.145,-.61,4.35,z-.735,z+.735,CREAM)
    coords = m.pt((0,float(B.gh(np.array([cx]),np.array([cz+side*26.5]))[0])-y0,side*26.5))[0]
    B.np('coliseo_'+('s' if side>0 else 'n'),*coords,'entrance',yaw=pi if side>0 else 0,
         links=['parking' if side>0 else 'plaza','cancha'])


def _basket(m,sign):
    # The padded base stands behind the baseline. The rim is at regulation height.
    with m.at(sign*12.425,0,0,yaw=-sign*pi/2):
        with m.solid('metal'):
            m.box(-.73,.73,0,.62,-4.28,-2.37,NAVY,bevel=.07)
            m.box(-.29,.29,.57,2.97,-2.93,-2.57,BLUE,bevel=.04)
            m.box(-.9,.9,2.89,3.94,-.41,-.35,'glass_frost')
        with m.nosolid():
            m.box(-.37,.37,.54,1.95,-3.0,-2.47,'leather#295797',bevel=.04)
            for x in (-.21,.21):
                for y in (1.91,3.24):
                    m.tube([(x,y,-2.7),(x,3.24,-.4)],.049,WHITE,n=6)
            m.box(-.925,.925,2.835,2.935,-.44,-.30,RED,bevel=.014)
            for halfw,bottom,top in ((.89,2.9,3.94),(.295,3.05,3.50)):
                outline = box(-halfw,bottom,halfw,top)
                m.panel(outline.difference(outline.buffer(-.043,join_style=2)),WHITE,-.344)
            m.box(-.084,.084,3.,3.058,-.35,-.219,RED)
            rim = [(.225*cos(a),3.05,.225*sin(a)) for a in np.linspace(0,2*pi,29)]
            m.tube(rim,.014,RED,n=6,cap=False)
            with m.lod(MID):
                for j in range(12):
                    a=j*pi/6
                    for t in (-1,1):
                        m.tube([(r*cos(a+t*u),h,r*sin(a+t*u))
                                for r,h,u in ((.22,3.04,0),(.143,2.85,.28),(.133,2.64,.55))],
                               .004,WHITE,n=3,cap=False)


def _court(m):
    arena=box(-16.8,-9.7,16.8,9.7)
    court=box(-14,-7.5,14,7.5)
    with m.solid('wood'):
        m.floor(arena.difference(court),0,'wood_paint#2259A8',grid=1.6)
        m.floor(court,0,'wood_floor',grid=1.15)
    with m.nosolid():
        lines=[court.boundary,LineString([(0,-7.5),(0,7.5)]),
               Point(0,0).buffer(1.8,quad_segs=18).boundary]
        m.floor(Point(0,0).buffer(1.76,quad_segs=18),.011,'wood_paint#244E85')
        # Painted sunburst roundel at centre court.
        ray=[((1.42 if i%2==0 else .73)*cos(i*pi/12),
              (1.42 if i%2==0 else .73)*sin(i*pi/12)) for i in range(24)]
        m.floor(Polygon(ray),.014,'wood_paint#EAB649')
        m.floor(Point(0,0).buffer(.59,quad_segs=12),.017,'wood_paint#F6F0D2')
        for s in (-1,1):
            lane=box(min(s*8.2,s*14),-2.45,max(s*8.2,s*14),2.45)
            lines += [lane.boundary,Point(s*8.2,0).buffer(1.8,quad_segs=18).boundary]
            m.floor(lane,.01,'wood_paint#306EB2')
            # Both three-point arcs end in straight 90 cm corner setbacks.
            a=np.arcsin(6.6/6.75)
            arc=[(s*(12.425-6.75*cos(t)),6.75*sin(t)) for t in np.linspace(-a,a,47)]
            lines.append(LineString([(s*14,-6.6),*arc,(s*14,6.6)]))
            lines.append(LineString([(s*(12.425-1.25*cos(t)),1.25*sin(t))
                                     for t in np.linspace(-pi/2,pi/2,23)]))
            for k in range(3):
                x=s*(9.71+k*.87)
                for d in (-1,1):
                    lines.append(LineString([(x,d*2.45),(x,d*2.66)]))
            with m.at(0,.014,s*8.95,yaw=0 if s>0 else pi,pitch=-pi/2):
                text3d(m,'MIRAFLORES',FONT,0,0,.78,.002,WHITE,seg=2,track=.2,flat_lod=False)
        m.floor(unary_union([q.buffer(.028,join_style=2,cap_style=2) for q in lines]),.020,
                'wood_paint#FFF9DF',grid=2.8)
    for s in (-1,1):
        _basket(m,s)


def _stands(m):
    """Eight banks of seats, leaving the central entrances and end runoffs clear."""
    with m.solid('stone'):
        for j in range(7):
            a = 10.95 + j*.86
            h = (j+1)*RISE
            for x0,x1 in ((2.84,9.78),(11.26,18.20)):
                m.box(x0,x1,0,h,a,a+.864,'concrete_smooth')
                with m.nosolid():
                    m.box(x0,x1,h-.042,h,a-.012,a+.036,GOLD)
                    color = BLUE if (j+1)%4 else WHITE
                    with m.lod(L2):
                        m.box(x0+.12,x1-.12,h+.32,h+.69,a+.60,a+.72,color)
                        m.box(x0+.12,x1-.12,h+.32,h+.39,a+.23,a+.60,color)
                    with m.lod(MID):
                        for k in range(11):
                            x=x0+.375+k*.62
                            m.box(x-.258,x+.258,h+.318,h+.389,a+.24,a+.70,color)
                            m.box(x-.258,x+.258,h+.36,h+.69,a+.65,a+.724,color)
                            with m.lod(L0):
                                m.box(x-.075,x+.075,h,h+.34,a+.37,a+.58,NAVY)
                # One box per continuous row prevents the player being caught
                # between seat backs, with the stepped aisle still walkable.
                m.wbox(x0,x1,h,h+.68,a+.23,a+.73,'metal')
            for k in (0,1):
                z=a+.43*k
                y=h+(k-1)*RISE/2
                m.box(9.78,11.26,0,y,z,z+.43,'concrete_floor')
                m.box(9.78,11.26,y,y+.009,z,z+.054,GOLD,solid=False)
        m.box(2.84,18.2,0,7*RISE,16.97,17.91,'concrete_floor')
        m.box(2.84,18.2,0,7*RISE+1.10,17.89,18.06,NAVY)
    with m.nosolid():
        for x in (2.89,18.15):
            for k in range(5):
                z=11.35+1.54*k
                h=RISE+1.54*k*RISE/.86
                m.cyl(x,z,.034,h-.31,h+.93,WHITE,n=6)
            m.tube([(x,RISE+.93,11.35),(x,RISE+.93+6.16*RISE/.86,17.51)],.043,WHITE,n=6)


def _roof(B,m):
    """A lined vaulted soffit below the existing two cladding shells."""
    def y(x,z):
        a=np.maximum(0,np.abs(x)-HALF)
        return 8.45+2.83*(1-(a*a+z*z)/(R*R))

    with m.nosolid():
        p=Polygon(ring())
        m.floor(p,y,'corrugated~C0CCCF',grid=1.65,down=True)
        m.floor(p,lambda x,z:y(x,z)+.12,'metal_paint#5D7A89',grid=1.65)
        for x in (-25,-21,-16,-11,-5.5,0,5.5,11,16,21,25):
            e=np.sqrt(R*R-max(0,abs(x)-HALF)**2)-.65
            zs=np.linspace(-e,e,17)
            top=[(x,y(x,z)-.13,z) for z in zs]
            m.tube(top,.129,NAVY,n=5,cap=False)
            m.tube([(x,h-.59,z) for x,h,z in top],.083,NAVY,n=5,cap=False)
            with m.lod(MID):
                m.tube([(x,h-.59*(j%2),z) for j,(x,h,z) in enumerate(top)],.052,BLUE,n=4)
        for x,z in ([(x,z) for x in (-19,-12,-4,4,12,19) for z in (-5.5,5.5)]
                    +[(x,z) for x in (-8,8) for z in (-13.3,13.3)]):
            h=y(x,z)-1.48
            for t in (-.54,.54):
                m.cyl(x+t,z,.015,h,y(x+t,z),NAVY,n=5)
            m.box(x-.90,x+.90,h-.18,h,z-.30,z+.30,NAVY)
            m.box(x-.84,x+.84,h-.22,h-.18,z-.27,z+.27,'em_soft')
            B.light(*m.pt((x,h-.53,z))[0],26000,(.92,.965,1),16,when='always')


def _scoreboard(m):
    with m.nosolid():
        m.box(-3.04,3.04,4.93,7.68,-.33,0,BLUE,bevel=.095)
        m.box(-2.89,2.89,5.06,7.56,0,.051,'plastic_black')
        for x in (-2.1,2.1):
            m.cyl(x,-.2,.064,7.58,9.2,NAVY,n=6)
        for x,label in ((-1.96,'LOCAL'),(1.96,'VISITA')):
            text3d(m,label,FONT,x,7.02,.30,.01,WHITE,z=.065,track=.09,seg=2,flat_lod=False)
            text3d(m,'00',FONT,x,5.51,.92,.01,'em_warm',z=.065,track=.09,seg=2,flat_lod=False)
        text3d(m,'10:00',FONT,0,6.21,.54,.01,'em_soft',z=.065,track=.06,seg=2,flat_lod=False)
        text3d(m,'BONILLA',FONT,0,5.50,.28,.01,GOLD,z=.065,track=.08,seg=2,flat_lod=False)


def interior(B,exterior,y0):
    """Stitch the reserved slab, paired entrances and interior into one collision mesh."""
    cx,cz=CENTRE
    m=B.i
    plan=_slab()
    assert plan.is_valid and plan.contains(box(-16.8,-9.7,16.8,9.7))
    for side in (-1,1):
        _approach(B,exterior,y0,side)
    with m.at(cx,y0+LEVEL,cz):
        with m.solid('stone'):
            m.extrude(plan,-.94,0,'concrete_smooth',top='concrete_floor',grid=1.9,cap=False)
            # No buried lower floor under the tiers. Ground queries must
            # resolve to the seating aisle, including when placing a player.
            banks=[box(min(sx*2.84,sx*18.2),min(sz*10.95,sz*18.06),
                       max(sx*2.84,sx*18.2),max(sz*10.95,sz*18.06)) for sx in (-1,1) for sz in (-1,1)]
            apron=plan.difference(unary_union([box(-16.8,-9.7,16.8,9.7),*banks]))
            m.floor(apron,0,'concrete_floor',grid=1.65)
        _court(m)
        for sx in (-1,1):
            for sz in (-1,1):
                with m.at(sc=(sx,1,sz)):
                    _stands(m)
            with m.at(sx*27.15,0,0,yaw=-sx*pi/2):
                _scoreboard(m)
            with m.at(0,0,sx*19.57,yaw=pi if sx>0 else 0),m.nosolid():
                m.box(-9.36,9.36,5.18,7.66,-.08,0,NAVY)
                for y in (5.28,7.5):
                    m.box(-9.22,9.22,y,y+.055,0,.015,GOLD)
                text3d(m,'COLISEO BONILLA',FONT,0,5.84,1.12,.025,WHITE,z=.014,track=.12,seg=2,flat_lod=False)
                for s in (-1,1):
                    for dx in (-.32,0,.32):
                        m.box(s*7.65+dx-.15,s*7.65+dx+.15,5.77,7.05,0,.02,
                              'metal_paint#C73440' if dx else WHITE)
        _roof(B,m)
        B.np('cancha',*m.pt((0,0,0))[0],'sport',links=['coliseo_s','coliseo_n'])
        B.cam('cancha',m.pt((10.5,3.8,-15.9))[0],m.pt((0,1.45,0))[0],73)
        B.zones.append(dict(id='coliseo',kind='room',y=round(y0+LEVEL,3),h=11.35,
                            poly=[[round(x+cx,3),round(z+cz,3)] for x,z in list(plan.exterior.coords)[:-1]]))
