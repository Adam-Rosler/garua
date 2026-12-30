"""Concrete runs, a recessed bowl with real transition curves, bleachers and the BMX start.

The survey's court faces describe a plan. Heights on sloping faces are their
approximate mid-heights. They must meet the flat faces at the actual coping.
"""
import math
from functools import lru_cache
import numpy as np
import shapely
from shapely import LineString, Point, Polygon, box
from shapely.affinity import translate, rotate
from shapely.ops import unary_union

from base import (
    Site, PI, L0, L1, L2, MID, trace, circle, post, loop, smooth_path, footprint, at_height,
    unit, polygon, beads, beam, plane, shear, tess, polys, PLANTS, TREES, METAL, STEEL, DARK,
    CREAM,
)

PALE='concrete_smooth#c4c1ba'
WORN='concrete_floor#aba79f'
SIDE='concrete_board#b2aea9'
CHALK='concrete_smooth#dedcd4'
IRON='w:steel_galvanized'
EDGE='metal_paint#635e55'
PAINT='metal_paint#e6cc58'
O=np.array([-1921.,-437.])


def face(i):
    return trace('reiche')['surfaces'][i]


@lru_cache(maxsize=None)
def shape(i):
    return translate(polygon(face(i)),* -O)


def pts(i):
    return np.array(face(i)['poly'])-O


def world(geom):
    return translate(geom,*O)


# Retain the kinks on the outer surveyed boundary but remove the draw order
# slits between adjacent slabs (those are sometimes narrower than one cm).
COURT=Polygon([(-37.52,-9.23),(-33.38,-7.78),(-29.84,-6.39),(-24.26,-4.06),
    (-8.08,-5.27),(-8.08,-7.12),(9.9,-8.49),(9.94,-6.33),(14.71,-6.70),
    (14.71,-9.01),(34.86,-10.61),(34.94,-8.54),(40.18,-8.86),(40.56,-2.54),
    (41.,4.54),(27.76,5.41),(16.91,6.13),(-.40,7.4),(-26.92,9.43),
    (-29.5,9.36),(-29.65,6.8),(-32.04,7.04),(-43.,5.39),(-41.72,2.29),
    (-41.94,.32),(-41.03,.31)]).buffer(0)


@lru_cache(maxsize=1)
def court_grade():
    bare=COURT.difference(unary_union([shape(i) for i in range(1748,1800)]).buffer(.23))
    grid=np.stack(np.meshgrid(np.arange(-42,41,.65),np.arange(-10,9,.65)),axis=-1).reshape(-1,2)
    samples=grid[shapely.contains_xy(bare,*grid.T)]+O
    y,dx,dz=plane(samples,O)
    # The playing surface sits slightly proud of the underlying court apron.
    return y+.052,dx,dz


def basin(m):
    # Intersect two independent, gently rounded contours with the same radial
    # lines. The survey includes the inner flat, so a fixed inward offset would
    # lose the asymmetry and pinch the neck of the kidney.
    centre=np.array([-31.08,-.357])
    directions=circle(132)
    rays=shapely.linestrings(np.stack((np.broadcast_to(centre,directions.shape),
                                             centre+directions*22),axis=1))
    rings=[]
    for i in (1748,1749):
        contour=Polygon(smooth_path(pts(i),.11,closed=True))
        d=shapely.distance(Point(*centre),shapely.intersection(rays,contour.boundary))
        assert np.isfinite(d).all()
        ring=centre+d[:,None]*directions
        rings.append(np.vstack((ring,ring[:1])))
    outer,inner=rings
    assert Polygon(outer).contains(Polygon(inner))
    lengths=np.r_[0,np.cumsum(np.linalg.norm(np.diff(outer,axis=0),axis=1))]
    for mask,steps in [(L0,17),(L1,10),(L2,5)]:
        g=[];c=[];uv=[]
        with m.lod(mask):
            for t in np.linspace(0,PI/2,steps):
                f=1-math.cos(t)
                xz=outer*(1-f)+inner*f
                h=-1.6*math.sin(t)
                layer=np.column_stack((xz[:,0],np.full(len(xz),h),xz[:,1]))
                g.append(layer)
                # Mineral deposits darken the upper band of the transition.
                v=.763+.19*f+.064*np.sin(xz[:,0]*1.83+.31*h)*np.sin(xz[:,1]*.859)
                v+=.095*math.exp(-24*(t-1.33)**2)
                c.append(np.column_stack((v+.018,v,v-.037,np.full_like(v,.70+.24*math.cos(t)))))
                uv.append(np.stack((lengths,np.full_like(lengths,t*1.73)),1))
            with m.solid('concrete'):
                m.loft(g,WORN,uv=uv,c=np.array(c),cu=True,solid=mask==L0)
    with m.solid('concrete'):
        m.floor(Polygon(inner),-1.6,'concrete_floor#b8b4a8',grid=1.42)
    with m.lod(MID):
        loop(m,[(x,.003,z) for x,z in outer[:-1]],.039,IRON,n=8)
        # A broken band of chalk residue on the west side, and dark expansion
        # joints at the lip. Tiny line-work is kept out of the far mesh.
        g=[]
        for t in [1.43,1.493]:
            f=1-math.cos(t)
            xy=outer*(1-f)+inner*f
            g.append(np.stack([xy[:,0],np.full(len(xy),-1.6*math.sin(t)+.004),xy[:,1]],1))
        keep=(inner[:-1,0]<-34.72)&(np.cos(lengths[:-1]*3.56)<.94)
        m.loft(g,CHALK,keep=keep[None,:])
        with m.at(-30.031,-1.6,.121):
            m.cyl(0,0,.123,-.011,.004,'iron',n=16)
            for a in np.linspace(-.085,.085,8):
                h=math.sqrt(.103**2-a*a)
                m.box(a-.006,a+.006,.003,.007,-h,h,STEEL)
    hole=Polygon(outer)
    m.counts.update(bowlDepth=1.6,bowlRim=round(hole.length,3),
        bowlSpan=np.round(np.ptp(outer,axis=0),3).tolist(),
        bowlFloorArea=round(Polygon(inner).area,2))
    return hole


def deck(m,hole):
    # Exact continuous walk twin. Expansion joints and varying slab mixes are
    # visual details and don't split the physics mesh into disconnected plates.
    slab=COURT.buffer(.085,join_style='mitre').difference(hole)
    V,I=tess(slab)
    m.wtri(np.column_stack((V[:,0],np.zeros(len(V)),V[:,1])),I[:,::-1],'concrete')
    with m.lod(L2):
        m.floor(slab,0,PALE)
    with m.lod(MID):
        for j in range(1734,1748):
            field=shape(j).intersection(slab)
            if field.area<.02:continue
            color=face(j).get('col','#aaa9a0')
            m.floor(field,0,'concrete_floor'+color,grid=2.35)
            slab=slab.difference(field)
        m.floor(slab,0,'concrete_floor#b8b7af',grid=2.33)
    contour=shapely.orient_polygons(COURT.buffer(.085,join_style='mitre'),exterior_cw=True)
    edge=np.array(contour.exterior.coords)
    with m.solid('concrete'):
        m.loft([[at_height(p,h) for p in edge] for h in (-.48,0)],SIDE,flat=True,solid=True)
    with m.lod(L0):
        # Scored 3.2 m bays, aligned with the skew of the long axis.
        voids=unary_union([shape(i) for i in range(1751,1791)]).buffer(.012)
        free=COURT.difference(hole.buffer(.075)).difference(voids)
        for i in range(-13,13):
            a=i*3.20+.834
            seam=LineString([(a-.76,-12),(a+.76,12)]).buffer(.006)
            m.floor(seam.intersection(free),.003,SIDE)
        for i in range(-2,3):
            a=i*3.52+1.063
            seam=LineString([(-44,a+2.88),(44,a-2.88)]).buffer(.006)
            m.floor(seam.intersection(free),.003,SIDE)
    # Park grading is only applied to resident game terrain. All published
    # ground packs stay intact. Lower the soil below the bowl by an extra 1.66.
    cut=world(COURT.buffer(-.64,join_style='mitre'))
    _,dx,dz=court_grade()
    m.cut(cut,m.y-1.25,dx,dz)
    m.cuts[-1].update(deep=np.round(np.asarray(world(hole.buffer(.93)).simplify(.105).exterior.coords)[:-1],3).tolist(),
                      drop=1.66,ceiling=1.67)
    m.border(world(COURT))
    m.border(world(hole))
    m.counts['deckArea']=round(COURT.area-hole.area,2)
    m.replace(world(COURT.buffer(.02)),PLANTS+TREES+('skate','ramp_box','grind_rail','bleacher','bench','picnic','boulder'))

def span(i):
    p=pts(i)
    order=np.argsort(p[:,0])
    def pair(ids):
        q=p[ids]
        return q[np.argsort(q[:,1])[[0,-1]]]
    return pair(order[:2]),pair(order[-2:])


def bank(m,a,b,h0,h1,mat=PALE,curve=False,capped=False):
    """The two north/south pairs bound the run. Coordinates remain on the
    survey, including non-parallel ends. Close the exposed concrete cheeks."""
    a=np.array(a);b=np.array(b)
    divs=[(L0,19),(L1,11),(L2,5)] if curve else [(7,2)]
    for mask,num in divs:
        f=np.linspace(0,1,num)
        u,v=f,f
        if curve:
            u=np.sin(f*PI/2)
            v=1-np.cos(f*PI/2)
            if h1<h0:
                u,v=v,u
        xy=a[None,:,:]+(b-a)[None,:,:]*u[:,None,None]
        y=np.maximum(.003,h0+v*(h1-h0))
        g=np.stack((xy[:,:,0],y[:,None]+np.zeros((1,2)),xy[:,:,1]),axis=-1)
        shade=.79+.198*f+.015*np.cos(f*16)
        if h1<h0:shade=shade[::-1]
        c=np.repeat(shade,2)[:,None]*np.ones((1,3))
        with m.lod(mask),m.solid('concrete'):
            solid=bool(mask&1)
            m.loft(g,mat,c=c,solid=solid)
            low=g.copy();low[:,:,1]=-.061
            for j in (0,1):
                m.loft([low[:,j],g[:,j]],SIDE,flip=not j,solid=solid)
            if capped:
                for k in (0,-1):
                    if g[k,0,1]>.01:
                        m.loft([low[k],g[k]],SIDE,flip=k==-1,solid=solid)
            if mask==L0:
                # Fine wear lines catch the light on the transitions.
                normals=np.gradient(g,axis=0)
                n=unit(np.cross(g[:,1]-g[:,0],normals.mean(1)))
                for off in (.103,.704):
                    strip=[]
                    for t in (off,off+.012):
                        strip.append(g[:,0]*(1-t)+g[:,1]*t+n*.003)
                    m.loft(strip,CHALK,flip=True,c=(.82,.795,.767))


def block(m,i,h,mat=PALE,edge=False):
    area=shape(i)
    with m.solid('concrete'):
        m.extrude(area,-.067,h,SIDE,top=mat,bevel=.009,solid=False)
        # The bevel is visual only. Keep a continuous walk edge at landings.
        with m.lod(0):
            m.extrude(area,-.067,h,SIDE)
    if edge:
        p=np.array(area.exterior.coords)
        with m.lod(MID):
            for a,b in zip(p,p[1:]):
                if math.dist(a,b)>.47:
                    beam(m,at_height(a,h-.006),at_height(b,h-.006),.042,.025,EDGE)


def steps(m,i,n,h):
    a,b=span(i)
    # Meet the tread centres, including the skew of each surveyed flight.
    # Split the walk surface into quads so it touches the full landing.
    direction=unit((b-a).mean(0))
    prev=a-(b-a)*.5/n
    for k in range(n):
        q=a+(b-a)*k/n
        r=a+(b-a)*(k+1)/n
        with m.solid('concrete'):
            m.extrude([q[0],q[1],r[1],r[0]],-.032,h*(k+1)/n,SIDE,top=PALE,bevel=.006,solid=False)
            centre=(q+r)*.5
            def tread(p):
                # The two rows need not be parallel. Assign each corner to
                # its survey row before triangulating the resulting quad.
                start=np.linalg.norm(p[:,None]-prev,axis=2).min(1)
                finish=np.linalg.norm(p[:,None]-centre,axis=2).min(1)
                return h/n*(k+(start>finish))
            m.walk_strip(Polygon([prev[0],prev[1],centre[1],centre[0]]),direction,tread,-.032)
            prev=centre
            if k==n-1:
                m.walk_strip(Polygon([centre[0],centre[1],b[1],b[0]]),direction,
                             lambda p: np.full(len(p),h),-.032)
        with m.lod(MID):
            g=h*(k+1)/n
            m.tube([at_height(p,g-.009) for p in q],.013,EDGE,n=5)


def skate_rails(m):
    for j in (42,43,44):
        q=trace('reiche')['edges'][j]
        a,b=np.array(q['pts'])-O
        u={42:[-7.7,-5.68,-4.67,-2.52,.5],43:[a[0],-.44,b[0]],44:[a[0],b[0]]}[j]
        h={42:[0,0,.6,.6,0],43:[0,.42,.016],44:[0,0]}[j]
        line=np.stack([u,np.asarray(h)+q['h'],np.interp(u,[a[0],b[0]],[a[1],b[1]])],1)
        with m.solid('metal'):
            if j==44:
                beam(m,*line,.086,.061,EDGE,bevel=.008,solid=True)
            else:
                m.tube(line,.035,STEEL,n=10,solid=True)
        for x0,y0,z0 in line:
            y=y0-q['h']
            post(m,x0,z0,y,y0-.011,.026,EDGE)
    for j in [45,46,47,48]:
        o=trace('reiche')['edges'][j]
        xz=np.array(o['pts'])-O
        section=LineString(xz).buffer(o['w']*.57,cap_style='flat',join_style='mitre')
        with m.solid('concrete'):
            m.extrude(section,-.34,o['h']+.035,SIDE,top=CREAM,bevel=.009)
        if j in (47,48):
            h=o['h']+.368
            m.tube([at_height(p,h) for p in xz],.041,STEEL,n=9)
            for x,z in beads(m,LineString(xz),1.6,end=True):
                m.cyl(x,z,.028,o['h'],h,METAL,n=7)
    o=trace('reiche')['edges'][51]
    a,b=np.array(o['pts'])-O
    with m.solid('metal'):
        m.tube([at_height(a,-.13),at_height(a,o['h']),at_height(b,o['h']),at_height(b,-.13)],
               .036,PAINT,n=9,solid=True)
    # The round northern lookout and entrance railings sit beyond this apron.


def obstacles(m):
    block(m,1751,.5)
    bank(m,*span(1752),.5,0)
    block(m,1753,1.2,PALE,True)
    bank(m,span(1754)[0],span(1755)[1],1.2,0,'concrete_smooth#cdcac3',True)
    # Ramp box, funbox and slanted kerb
    bank(m,*span(1756),0,.60,CHALK)
    block(m,1757,.60,WORN)
    bank(m,span(1758)[0],span(1759)[1],.60,0,WORN,True)
    bank(m,*span(1760),0,.7,WORN)
    block(m,1761,.7,PALE)
    bank(m,*span(1762),.7,0,CHALK)
    block(m,1763,.8,PALE,True)
    steps(m,1764,4,.60)
    block(m,1765,.60,WORN)
    bank(m,*span(1766),.60,0,CHALK)
    block(m,1767,.674,WORN,True)
    block(m,1768,.4,PALE,True)
    bank(m,*span(1769),.42,0,PALE,capped=True)
    # Long spine, concave eastern transition, two-sided large quarter
    bank(m,*span(1770),0,1.2,WORN,True)
    block(m,1771,1.2,PALE,True)
    bank(m,span(1772)[0],span(1773)[1],1.2,0,PALE,True)
    bank(m,*span(1774),0,1.5,WORN,True)
    block(m,1775,1.5,PALE,True)
    bank(m,*span(1776),1.5,0,CHALK,True)
    # Five-step run. The east landing is the same height as the last tread.
    steps(m,1779,5,.686)
    a,b=span(1779)
    bank(m,b,b+np.array([2.164,-.118]),.686,0,PALE,capped=True)
    block(m,1780,.738,PALE,True)
    block(m,1781,.738,WORN,True)
    block(m,1782,.45,PALE,True)
    # The pyramid's crown is a short ridge meeting the long south edge.
    heights={(28.45,4.91):.504,(29.41,3.72):.71,(27.5,2.11):.037,(29.83,2.):.048}
    for j,mat in enumerate([WORN,PALE,SIDE,PALE],1783):
        v,i=tess(shape(j))
        g=np.array([[x,heights.get((round(x,2),round(z,2)),.004),z] for x,z in v])
        i=i[:,::-1]
        n=unit(np.cross(g[i[:,1]]-g[i[:,0]],g[i[:,2]]-g[i[:,0]]))
        p=g[i.ravel()]
        with m.solid('concrete'):
            m.add(p,np.repeat(n,3,axis=0),p[:,[0,2]],np.arange(len(p)).reshape(-1,3),mat,solid=True)
    ridge=[[26.44,.004,5.10],[28.45,.504,4.91],[31.47,.004,4.78]]
    with m.solid('concrete'):
        m.loft([[[x,-.05,z] for x,_,z in ridge],ridge],SIDE,solid=True)
    with m.lod(MID):
        m.tube([ridge[1],(29.41,.71,3.72)],.014,EDGE,n=6)
    # Northern and southern measured corners of the last bank
    p=pts(1787)
    bank(m,p[[6,7]],p[[5,0]],0,1.2,WORN)
    block(m,1788,1.2,PALE,True)
    block(m,1789,1.6,PALE,True)
    block(m,1790,.4,WORN,True)
    skate_rails(m)
    m.counts.update(steps=[4,5],grindRails=3,banks=12)


def court():
    y,dx,dz=court_grade()
    m=Site('skatepark_reiche',height=y,dist=(46,144))
    deck(m,basin(m))
    obstacles(m)
    shear(m,dx,dz)
    return m.finish()


def bleachers(i):
    y,dx,dz=court_grade()
    m=Site('bleachers_skatepark',i,dist=(24,96))
    start,length=(1793,18.2) if i==0 else (1797,20.2)
    # Derive the seat centres from the three actual strips. A yaw of 0.05
    # from the point list is only a rough direction.
    strips=unary_union([shape(j) for j in range(start,start+3)])
    edge=LineString(max([LineString((a,b)) for q in polys(strips.convex_hull)
                    for a,b in zip(q.exterior.coords,list(q.exterior.coords)[1:])],key=lambda e:e.length))
    a,b=sorted(edge.coords)
    yaw=math.atan2(a[1]-b[1],b[0]-a[0])
    center=np.array(strips.centroid.coords[0])+O
    m.x,m.z=center
    m.y=y+dx*(m.x-O[0])+dz*(m.z-O[1])
    m.yaw=yaw
    fields=round(length/2.4)
    with m.facing():
        for k in range(3):
            h=(k+1)*.4
            z=.68-k*.68
            with m.solid('concrete'):
                m.box(-length/2,length/2,-.197,h-.043,z-.342,z+.342,SIDE,bevel=.012)
            m.wbox(-length/2,length/2,h-.055,h+.004,z-.34,z+.34,'wood')
            with m.lod(L2):
                m.box(-length/2,length/2,h-.047,h+.008,z-.341,z+.341,'wood_paint_worn#b58f7e')
            with m.lod(MID):
                for j in range(fields):
                    x0=-length/2+j*length/fields
                    x1=x0+length/fields
                    for l in range(3):
                        tz=z+.219*(l-1)
                        with m.tint(m.rng.uniform(.805,1.)):
                            m.box(x0+.006,x1-.006,h-.055,h+.011,tz-.106,tz+.106,
                                  'wood_paint_worn#dab9ab',bevel=.004,uo=j*.379,vo=tz)
                        with m.lod(L0):
                            for xf in [x0+.055,x1-.055]:
                                m.cyl(xf,tz,.009,h+.01,h+.013,METAL,n=6)
                            if m.rng.random()>.42:
                                x=m.rng.uniform(x0+.11,x1-.4)
                                m.floor((x,tz-.002,x+.19,tz+.004),h+.013,'wood_old')
    poly=footprint(m.x,m.z,length,2.04,yaw)
    m.border(poly)
    m.replace(poly.buffer(.155),('bench','bleacher','picnic_table'))
    m.counts.update(tiers=3,boards=9*fields,fields=fields,length=length,seatHeights=[.4,.8,1.2])
    shear(m,dx,dz)
    return m.finish()

def bmx():
    m=Site('bmx_start_gate',dist=(28,87))
    xz=np.array([m.x,m.z])
    hill=m.local(polygon(face(1819))).union(m.local(polygon(face(1820))))
    fall=next(q for q in trace('reiche')['levels'] if q.get('note','').startswith('start hill:'))
    samples=beads(m,hill.buffer(.741).exterior,.64)
    # Avoid the extra lip of the uphill approach at the western end.
    y,dx,dz=plane(samples[samples[:,0]>-4.46]+xz,xz)
    m.y=y+.052
    rise=fall['dy'];run=fall['a'][0]-m.x
    approach=-1964.5-m.x; platform=-1961.87-m.x
    def grade(x,z):
        return rise*np.clip(np.minimum((x-approach)/(platform-approach),1-x/run),0.,1.)
    hill=hill.union(box(platform,-3.76,-.13,3.69)).union(box(approach,-3.521,platform+.1,3.461))
    hill=hill.union(box(-.14,-3.18,run,3.01)).buffer(.044,join_style='mitre')
    def paint(area,offset,mat,solid=False):
        for a,b in [(approach-.4,platform),(platform,0.),(0.,run+.4)]:
            stripe=area.intersection(box(a,-4.5,b,4.5))
            if stripe.is_empty:continue
            m.floor(stripe,lambda x,z: grade(x,z)+offset,mat,solid=solid)
    with m.solid('concrete'):
        paint(hill,0,WORN,True)
        ring=shapely.orient_polygons(hill,exterior_cw=True).exterior
        v=np.asarray(shapely.segmentize(ring,.21).coords)
        g=np.column_stack((v[:,0],grade(*v.T),v[:,1]))
        b=g.copy();b[:,1]=-.284
        m.loft([b,g],SIDE,flat=True,solid=True)
    marks=trace('reiche')['marks']
    for j in range(525,535):
        q=marks[j]
        region=LineString(m.xz(q['pts'])).buffer(q['w']*.5,cap_style='flat')
        paint(region.intersection(hill),.004,PAINT if j<528 else CHALK)
    # Broad stencil digits laid on the actual slope, lane 1 to the south.
    for j in range(535,541):
        q=marks[j]
        x,z=m.xz((q['x'],q['z']))
        corners=np.array([[-.145,-.26],[.145,-.26],[-.145,0],[.145,0],[-.145,.26],[.145,.26]])
        segments=[(0,1),(1,3),(3,5),(4,5),(2,4),(0,2),(2,3)]
        active=['','12','01346','01236','1256','02356','023456'][int(q['text'])]
        glyph=unary_union([LineString(corners[list(segments[int(s)])]).buffer(.044,cap_style='square') for s in active])
        paint(translate(rotate(glyph,90),x,z),.005,CHALK)
    with m.at(0,rise+.027,0,yaw=PI/2):
        m.tube([(-3.089,.011,0),(3.089,.011,0)],.045,'iron',n=10)
        with m.at(pitch=.469):
            for v in (.064,.901):
                m.box(-3.057,3.057,v-.026,v+.026,-.032,.032,'iron',bevel=.005)
            for x in np.linspace(-3,3,7):
                m.box(x-.025,x+.025,.066,.905,-.03,.03,'iron',bevel=.004)
                with m.lod(MID):
                    m.tube([(x-.128,.051,0),(x+.128,.051,0)],.064,STEEL,n=10)
                    beam(m,[x,.891,.001],[x+(-.172 if x>0 else .172),.899,.001],.069,.066,PAINT)
                with m.lod(L0):
                    for s in (-1,1):
                        m.cyl(x+s*.076,0,.012,-.074,.021,IRON,n=7)
            m.wbox(-3.049,3.049,0,.922,-.038,.039,'metal')
        for x in (-3.132,3.132):
            with m.solid('metal'):
                m.box(x-.069,x+.069,-.032,.137,-.149,.093,EDGE,bevel=.009)
                beam(m,[x,.051,-.574],[x,.438,.183],.057,.059,DARK)
    # The original ground may contain rectangular placeholder rises. The
    # visible bank and the collision bank now share one measured profile.
    boundary=translate(hill,*xz)
    m.cut(boundary.buffer(-.672,join_style='mitre').simplify(.049),m.y-1.23,dx,dz)
    m.cuts[-1]['ceiling']=1.61
    m.border(boundary)
    m.replace(boundary.buffer(.123),PLANTS+('bmx','start_gate','ramp_box','skate','bollard'))
    m.counts.update(lanes=6,hillRise=rise,downhillRun=round(run,3),gateWidth=6.11)
    shear(m,dx,dz)
    return m.finish()


def build():
    yield court()
    yield bleachers(0)
    yield bleachers(1)
    yield bmx()
