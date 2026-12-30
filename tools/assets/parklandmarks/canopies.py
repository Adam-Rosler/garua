"""Rabin, El Libro, the Chinese garden, the clay courts and the Reiche plaza."""
import math

import numpy as np
from shapely import Polygon, Point, LineString

from base import (
    Site, TAU, PI, L0, L1, L2, MID, circle, at_height, trace, surface, polygon, unit, post,
    beam, ellipsoid, footprint, LIGHTS, DARK, BRASS, STEEL, CREAM, WHITE, RED, TIMBER, METAL,
    SHELTERS,
)
import mats

LACQUER='wood_paint#822a27'
DARKRED='wood_paint#591d1b'
TILE='metal_paint#293237'
TRUSS='metal_paint#65453a'
PAPER='em_lantern'
# The translucent sleeve lights up. The scene material uses 150× at night.
mats.EXTRA[PAPER]=dict(mats.get('fabric#cb3b27'),name=PAPER,em=[.32,.041,.008])
mats.EXTRA['park_glass']=dict(mats.R(base=(.69,.24,.18),rough=.2,metal=0,
    alpha='blend',a=.43,tr=.52,sh='glass',surface='glass',ds=True),name='glass_pale_red')


def pavilion():
    name='chinese_pavilion'
    x,z=-1598.25,56.45
    # The new terrain includes the surveyed terrace. On the old terrain bring
    # the missing 1.20 m in the model. The support skirt works in either case.
    outside=surface(x-.12,z+5.49)
    height=max(outside+1.2,surface(x,z))+.035
    m=Site(name,height=height,dist=(34,107))
    terrace=m.local(polygon(trace('faro_grau')['levels'][21]))
    with m.solid('stone'):
        m.extrude(terrace.buffer(.03,join_style='mitre'),-1.76,-.13,'stone_ashlar',top='granite')
        m.extrude(terrace.buffer(.095,join_style='mitre'),-.13,0.,'granite',bevel=.016)
    with m.lod(MID):
        m.extrude(terrace.buffer(.075,join_style='mitre'),-.31,-.255,'stone_slab',bevel=.007)
        m.floor(terrace.buffer(-.21),.006,'stone_slab',uvrot=PI/8)
        m.floor(terrace.buffer(-.28),.012,'granite',uvrot=PI/4)
    # Seven south treads. Match the top of any existing treads to avoid a lip.
    rise=(height-outside)/7
    with m.at(-.13,-7*rise,5.4),m.solid('stone'):
        m.stairs(1.08,7,rise,.362,'granite',nose=.025,bevel=.01)
        for s in (-1,1):
            a=(s*.59,.85,-.025)
            b=(s*.59,7*rise+.85,-2.51)
            m.tube([a,b],.041,DARKRED,n=9,solid=True)
            for t in np.linspace(0,1,4):
                v=np.array(a)*(1-t)+np.array(b)*t
                m.cyl(v[0],v[2],.045,v[1]-1.06,v[1],DARKRED,n=9,solid=False)
        for s in (-1,1):
            with m.at(s*.605,0,0,yaw=PI/2):
                m.prism([(-.015,-.26),(2.59,-.26),(2.59,7*rise+.095),(-.015,.17)],-.06,.06,'granite',solid=False)
    # Radial roof. u traverses a facet and t runs from finial to roll-up eave.
    rim=2.975
    half=math.tan(PI/8)
    def roof(u,t):
        u,t=np.broadcast_arrays(u,t)
        rad=.09+t*(rim-.09)
        y=3.61+1.26*(1-t)**2.15+.47*u*u*t**2.4
        return np.stack([u*rad*half,y,rad],axis=-1)
    # Each bay has its own real framing, not a transparent silhouette.
    col_r=2.235
    bay_depth=col_r*math.cos(PI/8)
    half_w=col_r*math.sin(PI/8)
    for i in range(8):
        with m.at(yaw=i*PI/4):
            with m.at(half_w,0,bay_depth):
                with m.solid('stone'):
                    m.lathe([(0,0),(.177,0),(.187,.036),(.176,.065),(.16,.075),
                             (.181,.135),(.178,.17),(.15,.218),(0,.218)],16,'stone_white')
                with m.solid('wood'):
                    m.cyl(0,0,.112,.205,3.24,LACQUER,16,r1=.103)
                with m.lod(MID):
                    for y in (.225,2.83,3.093):
                        m.cyl(0,0,.121,y,y+.03,BRASS,14)
                    for j in range(3):
                        with m.at(0,2.965+.121*j,0,yaw=j*PI/4):
                            length=.245+j*.103
                            m.box(-length,length,0,.108,-.115,.115,DARKRED,bevel=.012)
                            if j!=2:
                                m.box(-.105,.105,.104,.16,-.108,.108,RED)
                with m.lod(L0):
                    # Small interlocking corbels carry the eave overhang.
                    for s in (-1,1):
                        beam(m,(0,2.72,0),(.345*s,3.08,0),.09,.095,LACQUER)
                    beam(m,(0,2.9,0),(.33,3.62,.76),.10,.115,RED,.008)
            with m.at(0,0,bay_depth):
                for y,h,b,paint in [(2.78,.18,.125,LACQUER),(3.08,.115,.127,DARKRED),(3.315,.18,.18,LACQUER)]:
                    m.box(-half_w,half_w,y,y+h,-b/2,b/2,paint,bevel=.012)
                for y in [2.765,2.565]:
                    with m.lod(MID):
                        m.box(-half_w,half_w,y,y+.032,-.025,.025,DARKRED)
                # Original stepped lattice frieze, with a suspended lantern in
                # each alternate opening. Leave N, E and S unobstructed.
                with m.lod(L0):
                    for j in range(6):
                        cx=(j-2.5)*.249
                        a=2.57 if j%2==0 else 2.42
                        with m.at(cx,0,0):
                            for s in (-1,1):
                                m.box(.094*s-.014,.094*s+.014,a,2.798,-.017,.017,LACQUER)
                            m.box(-.105,.105,a,a+.028,-.022,.022,LACQUER)
                            m.box(-.041,.041,a+.074,a+.092,-.023,.023,BRASS)
                if i%2==1:
                    lantern(m,(0,2.44,.16))
                if i not in (0,2,4):
                    m.box(-half_w,half_w,.369,.451,-.25,.176,LACQUER,bevel=.019)
                    m.box(-half_w,half_w,.902,.956,.184,.287,LACQUER,bevel=.018)
                    m.wbox(-half_w,half_w,.364,.454,-.25,.17,'wood')
                    m.wbox(-half_w,half_w,.433,.956,.16,.269,'wood')
                    with m.lod(MID):
                        for s in (-1,1):
                            m.box(.53*s-.05,.53*s+.05,0,.39,-.20,.15,DARKRED,bevel=.01)
                        for u in np.linspace(-.69,.69,10):
                            for a,b in zip([(.42,.138),(.65,.252),(.79,.28)],[(.65,.252),(.79,.28),(.92,.24)]):
                                beam(m,(u,*a),(u,*b),.043,.04,LACQUER)
                    with m.lod(L2):
                        m.box(-half_w,half_w,.45,.915,.20,.24,LACQUER)
            for mask,num,div in [(L0,14,9),(L1,8,5),(L2,4,4)]:
                u,t=np.meshgrid(np.linspace(-1,1,num+1),np.linspace(0,1,div+1))
                g=roof(u,t)
                with m.lod(mask):
                    m.loft(g,TILE,flip=True)
                    m.loft(g-[0,.127,0],DARKRED)
                    m.loft(np.stack([g[-1]-[0,.13,0],g[-1]],0),LACQUER)
                    if mask==L1:
                        m.wtri(g.reshape(-1,3),np.array(m.parts[-3]['i']),'tile')
            with m.lod(MID):
                ridge=roof(1,np.linspace(0,1,8))
                path=np.vstack([ridge,[ridge[-1]+[.04,.115,.11],ridge[-1]+[.067,.306,.16],ridge[-1]+[.071,.565,.18]]])
                m.tube(path,np.r_[np.linspace(.095,.077,8),.061,.046,.011],TILE,n=8)
                for u in np.linspace(-.87,.87,5):
                    m.tube(roof(u,np.linspace(.24,1,5))-[0,.123,0],.052,LACQUER,n=5)
            with m.lod(L0):
                for j,u in enumerate(np.linspace(-.927,.927,14)):
                    rib=roof(u,np.linspace(.1,1,10))
                    m.tube(rib+[0,.014,0],np.linspace(.013,.048,len(rib)),TILE,n=7)
                    with m.at(*(rib[-1]+[0,.014,.005]),pitch=PI/2):
                        m.lathe([(.042,-.012),(.056,-.003),(.055,.008),(.023,.014),(0,.009)],8,TILE)
                    if j%2==0:
                        m.tube(roof(u,np.linspace(.33,.96,6))-[0,.15,0],.025,RED,n=5)
    m.lathe([(.17,4.77),(.16,4.908),(.117,4.96),(.079,5.01),(.105,5.05),
             (.13,5.18),(.105,5.294),(.043,5.34),(.035,5.38),(0,5.4)],20,BRASS)
    m.border(Polygon(circle(8,rim/math.cos(PI/8),PI/8,(x,z))))
    m.counts.update(columns=8,openBays=3,lanterns=4,roofRibs=112,terraceY=round(height,3))
    return m.finish(types=SHELTERS,pad=2.35)


def lantern(m,p):
    with m.at(*p):
        m.lathe([(.03,-.127),(.112,-.09),(.154,-.018),(.142,.064),(.077,.118),(.03,.126)],12,PAPER)
        with m.lod(MID):
            m.cyl(0,0,.026,.12,.385,BRASS,n=7)
            m.cyl(0,0,.062,-.142,-.107,BRASS,n=10)
            m.cyl(0,0,.019,-.26,-.141,RED,n=8,r1=.01)
        with m.lod(L0):
            for a in np.linspace(0,TAU,8,endpoint=False):
                with m.at(yaw=a):
                    m.tube([(0,-.12,.046),(0,-.079,.121),(0,0,.159),(0,.071,.134),(0,.111,.083)],.004,BRASS,n=4,cap=False)
        m.light((0,-.147,0),16,4.2,(1,.45,.191))


def strips(poly,axis,step):
    """Intersections with parallel slats in the measured roof triangle."""
    axis=unit(axis)
    side=np.array([-axis[1],axis[0]])
    c=np.asarray(poly.centroid.coords[0])
    for i in range(-math.ceil(9/step),math.ceil(9/step)+1):
        ctr=c+side*i*step
        line=LineString([ctr-12*axis,ctr+12*axis]).intersection(poly)
        for piece in getattr(line,'geoms',[line]):
            if piece.length>.1:
                yield np.asarray(piece.coords[0]),np.asarray(piece.coords[-1])


def triangle_roof(m,points,feet,kind):
    p=m.xz(points)
    g=Polygon(p)
    center=p.mean(0)
    h=m.record['h']
    wooden=kind=='wood'
    louvre=kind=='louvre'
    mat=TIMBER if wooden else TRUSS
    a0=unit(p[1]-p[0])
    def corners(frac):
        return (p-center)*frac+center
    m.border(Polygon(points))
    m.replace(Polygon(points).buffer(-.044),LIGHTS)
    for a,b in zip(p,np.roll(p,-1,axis=0)):
        start,end=at_height(a,h-.13),at_height(b,h-.13)
        if wooden:
            beam(m,start,end,.12,.19,mat,.016)
        else:
            m.tube([start,end],.060,mat,n=9)
            if not louvre:
                m.tube([at_height(a,h-.44),at_height(b,h-.44)],.044,mat,n=8)
                with m.lod(MID):
                    t=np.linspace(0,1,max(4,round(np.linalg.norm(a-b)/.5)))
                    vs=[at_height(a+(b-a)*s,h-.44 if j%2==0 else h-.13) for j,s in enumerate(t)]
                    m.tube(vs,.027,mat,n=6)
    # Four structural struts crossing the louvres at right angles.
    for a,b in strips(g,a0[::-1]*[-1,1],1.31):
        if wooden:
            pts=[at_height(a+(b-a)*t,h-.27-.40*math.sin(PI*t)) for t in np.linspace(0,1,10)]
            for u,v in zip(pts,pts[1:]):
                beam(m,u,v,.11,.145,mat,.01)
            with m.lod(MID):
                for q in pts[2:-2:2]:
                    beam(m,q,(q[0],h-.09,q[2]),.065,.07,mat)
        else:
            m.tube([at_height(a,h-.219),at_height(b,h-.219)],.047,mat,n=7)
    if louvre:
        inner=Polygon(corners(.46))
        with m.lod(MID):
            m.floor(inner,h-.121,'park_glass')
        for a,b in zip(corners(.46),np.roll(corners(.46),-1,axis=0)):
            beam(m,at_height(a,h-.106),at_height(b,h-.106),.13,.15,TRUSS)
        g=g.difference(inner)
    elif not wooden:
        q=Polygon(corners(.63))
        m.extrude(q,h-.129,h-.101,'corrugated#e8e3d6',bot='corrugated#ddd7c5')
        g=g.difference(q)
    slats=0
    for a,b in strips(g,a0,.30 if louvre else .43 if wooden else .24):
        slats+=1
        beam(m,at_height(a,h-.061),at_height(b,h-.061),.058 if wooden else .087,.111 if louvre else .073,
             WHITE if louvre else 'wood_brown' if wooden else 'wood_oak',.004)
    for j,f in enumerate(feet):
        x,z=m.xz(f)
        y=m.grade(x,z)
        if louvre:
            with m.solid('concrete'):
                m.cyl(x,z,.75,y-.45,y+.51,'concrete_smooth#cdc8bd',n=22,bevel=.045)
            with m.lod(MID):
                m.cyl(x,z,.38,y+.51,y+.56,METAL,n=18,bevel=.01)
                for a,b in circle(8,.294,center=(x,z)):
                    m.cyl(a,b,.026,y+.56,y+.602,STEEL,n=6)
            start=np.array([x,y+.54,z])
            near=np.argsort(np.linalg.norm(p-np.array([x,z]),axis=1))
            # An inclined rising white main support and two fork arms.
            fork=np.array(at_height(.73*np.array([x,z])+.27*center,h-1.11))
            with m.solid('metal'):
                m.tube([start,fork],.129,WHITE,n=12,solid=True)
            for b in (p[near[0]],center,p[near[1]]*.4+center*.6):
                m.tube([fork,at_height(b,h-.162)],.075,WHITE,n=9)
            m.replace(Point(f).buffer(.64),('bollard','plinth','planter'))
        else:
            if wooden:
                with m.solid('wood'):
                    m.box(x-.092,x+.092,y-.19,h-.18,z-.092,z+.092,mat,bevel=.012)
                m.box(x-.121,x+.121,y-.1,y+.34,z-.121,z+.121,DARK,bevel=.01)
            else:
                post(m,x,z,y,h-.11,.064,mat)
            for b in p:
                if np.linalg.norm([x-b[0],z-b[1]])>1.:
                    a=at_height([x,z],h-.99)
                    d=at_height(np.array([x,z])*.82+.18*b,h-.22)
                    if wooden: beam(m,a,d,.097,.11,mat,.008)
                    else: m.tube([a,d],.035,mat,n=7)
    m.counts.update(slats=slats,supports=len(feet))
    return m.finish(types=SHELTERS,pad=2.1)


def triangles():
    steel=[(-1620.1,-109.8),(-1613.4,-107.2),(-1619.6,-102)]
    m=Site('steel_pergola_triangle')
    # A shallow stepped passage was absent from the first terrain export.
    # On newer tiles its real stairs already carry the player.
    q=m.local(polygon(trace('faro_grau')['surfaces'][9369]))
    if abs(m.grade(-.8,3.9)-m.grade(1,-1.75))<.33:
        with m.solid('concrete'):
            for j in range(4):
                strip=q.intersection(Polygon([[-9,-8],[9,-8],[9,4.5-j*1.21],[-9,4.5-j*1.21]]))
                m.extrude(strip,-.2,.09*(j+1),CREAM)
                with m.lod(MID):
                    edge=strip.intersection(Polygon([[-9,4.42-j*1.21],[9,4.42-j*1.21],[9,4.50-j*1.21],[-9,4.50-j*1.21]]))
                    m.floor(edge,.09*(j+1)+.003,'concrete_smooth#deae26')
    yield triangle_roof(m,steel,steel,'steel')
    for i,(corners,feet) in enumerate([
        ([(-1663.15,7.7),(-1660.45,15.75),(-1668.1,13.45)],[(-1665.9,9.5),(-1664.1,15.4)]),
        ([(-1660.8,16.7),(-1652.3,19.1),(-1657.9,23.35)],[(-1660.2,19.2),(-1653.9,21.2)])]):
        m=Site('louvre_pergola_triangle',i)
        yield triangle_roof(m,corners,feet,'louvre')
    wood=[(-2058.37,-528.63),(-2051.79,-523.6),(-2058.55,-521.35)]
    yield triangle_roof(Site('pergola_triangle_reiche'),wood,wood,'wood')


def gazebo():
    m=Site('gazebo_octagon_reiche')
    p=Polygon(circle(8,1.9,PI/8))
    m.border(Polygon(circle(8,1.9,PI/8,(m.x,m.z))))
    with m.solid('concrete'):
        m.extrude(p,3.39,3.60,'concrete_smooth#c9ccca',bot='concrete_board',bevel=.017)
        for x,z in circle(4,1.36,PI/4):
            m.cyl(x,z,.105,-.12,3.40,'concrete_smooth#c6c6bd',n=14,bevel=.015)
            m.cyl(x,z,.189,-.08,.26,'granite',n=12,bevel=.02,solid=False)
            m.cyl(x,z,.115,3.15,3.38,CREAM,r1=.258,n=12,solid=False)
    with m.lod(MID):
        m.extrude(p.buffer(-.042),3.352,3.39,'metal_paint#848581',bot='concrete_board')
        m.cyl(0,0,.22,3.285,3.368,DARK,n=16)
        ellipsoid(m,(0,3.274,0),(.172,.067,.172),'em_soft',n=12)
        for x,z in circle(8,1.68,PI/8):
            beam(m,[0,3.33,0],[x,3.33,z],.091,.066,'concrete_smooth#aba998')
    m.light([0,3.17,0],113,5.)
    return m.finish(types=SHELTERS,pad=1.2)


def sails():
    m=Site('shade_sail_field',dist=(38,114))
    m.counts['sails']=0
    def sail(a,b,c,paint):
        m.counts['sails']+=1
        a,b,c=map(np.asarray,(a,b,c))
        # Map a triangular subdivision through bowed edge cables.
        for mask,div in [(L0,9),(L1,4),(L2,2)]:
            grid=[];index=[];k=0
            for row in range(div+1):
                for col in range(div-row+1):
                    u,v=row/div,col/div
                    w=1-u-v
                    pivot=(a+b+c)/3
                    p=u*a+v*b+w*c
                    p+=(pivot-p)*(.022+.047*max(0,1-max(u,v,w))*3)
                    p[1]-=.045+.38*(u*v+v*w+w*u)
                    grid.append(p)
                    if col<div-row:
                        stride=div-row+1
                        index.append([k,k+stride,k+1])
                        if col+1<div-row:
                            index.append([k+1,k+stride,k+stride+1])
                    k+=1
            v=np.array(grid); i=np.array(index)
            if np.cross(a-c,b-c)[1]<0: i=i[:,::-1]
            n=np.zeros_like(v)
            face=np.cross(v[i[:,1]]-v[i[:,0]],v[i[:,2]]-v[i[:,0]])
            for j in range(3): np.add.at(n,i[:,j],face)
            n=unit(n)
            with m.lod(mask):
                for sign in (1,-1):
                    m.add(v,n*sign,v[:,[0,2]],i[:,::sign],paint)
                if mask==L0:
                    for vertex in [a,b,c]:
                        q=vertex+(pivot-vertex)*.022
                        m.tube([vertex,q-[0,.045,0]],.008,STEEL,n=5)
                    for A,B in ((a,b),(b,c),(c,a)):
                        path=[]
                        for t in np.linspace(0,1,10):
                            p=A*t+B*(1-t)
                            p+=(pivot-p)*(.022+.141*min(t,1-t))
                            p[1]-=.045+.38*t*(1-t)
                            path.append(p)
                        m.tube(path,.012,'fabric#327e72',n=5,cap=False)
    with m.facing():
        points={}
        for j in range(5):
            for i in (-1,1):
                x,z=i*3.8,j*4-8
                bottom=m.ground_at(x,z)
                post(m,x,z,bottom,3.60,.052,'metal_paint#485f5c')
                points[i,j]=np.array([x,3.56-((j+i//2)%2)*.105,z])
                if j>0:
                    m.tube([points[i,j-1],points[i,j]],.029,DARK,n=7)
            m.tube([points[-1,j],points[1,j]],.018,METAL,n=6)
        # The two halves are related by a half-turn. Four triangles fill a
        # rectangle and a trapezoid on each side of the central tension wire.
        # Their shared aperture has the two opposing triangular cuts seen from above.
        def centre(j):
            return np.array([0.,3.51,4.*j-8.])
        for s,j,k in [(1,0,1),(-1,4,-1)]:
            a,b=points[s,j],centre(j)
            c,d=centre(j+k),points[s,j+k]
            e,f,g=centre(2),points[s,j+4*k],centre(j+4*k)
            sail(a,b,c,'fabric#4f9a90')
            sail(a,c,d,'fabric#4b978b')
            sail(d,e,f,'fabric#498f85')
            sail(e,g,f,'fabric#529d94')
        m.tube([(0,3.51,-8),(0,3.51,8)],.02,METAL,n=8)
    m.border(footprint(m.x,m.z,7.6,16,m.yaw))
    m.counts.update(posts=10,bays=8)
    return m.finish(types=SHELTERS,pad=3.)


def players_shelter(i):
    m=Site('players_shelter',i,dist=(22,65))
    with m.facing():
        for x in [-.824,.824]:
            post(m,x,-.29,m.ground_at(x,-.29),2.115,.042,WHITE)
            beam(m,(x,2.16,-.393),(x,2.105,.403),.055,.065,DARK)
            beam(m,(x,1.77,-.29),(x,2.13,.235),.038,.046,WHITE)
            m.box(x-.044,x+.044,.364,.405,-.286,.275,WHITE)
            m.box(x-.044,x+.044,-.045,.401,.155,.223,DARK)
        m.wbox(-1,1,.36,.475,-.253,.252,'wood')
        m.wbox(-1,1,.47,.83,-.27,-.23,'wood')
        with m.solid('metal'),m.at(0,2.15,0,pitch=.054):
            m.box(-1.1,1.1,-.036,.037,-.425,.425,'corrugated#b57367',bevel=.005)
            for x in [-1.09,1.09]:
                m.box(x-.011,x+.011,-.067,.035,-.426,.426,'metal_paint#bf796b',solid=False)
        for j in range(5):
            m.box(-1,1,.408,.47,-.245+j*.1,-.155+j*.1,'wood_paint#bb9e80',bevel=.006)
        for j in range(3):
            m.box(-1,1,.528+j*.107,.623+j*.107,-.264,-.211,'wood_paint#c3a486',bevel=.006)
    # Each measured pair of white tubs has its own offsets from the fence.
    tubs=[o for o in trace('faro_grau')['objects'] if o.get('kind')=='bin' and
          'white tub' in o.get('note','') and math.dist((m.x,m.z),(o['x'],o['z']))<2.6]
    assert len(tubs)==2
    for o in tubs:
        x,z=m.xz([o['x'],o['z']])
        with m.at(x,m.grade(x,z),z):
            m.lathe([(0,-.043),(.197,-.043),(.238,.532),(.25,.544),(.25,.593),(.241,.6),
                     (.212,.599),(.215,.563),(.18,.07),(0,.07)],16,'concrete_smooth#ebeae4')
            m.cyl(0,0,.209,.357,.414,'w:mulch',n=12)
            m.wbox(-.178,.178,-.025,.58,-.178,.178,'concrete')
        m.replace(Point(o['x'],o['z']).buffer(.21),('bin_street','bin_park','planter'))
    m.counts.update(tubs=len(tubs))
    return m.finish(types=('bench','shelter','awning'),pad=1.)


def build():
    yield pavilion()
    yield from triangles()
    yield gazebo()
    yield sails()
    for i in range(3):
        yield players_shelter(i)
