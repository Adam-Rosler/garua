"""Grau. The pale Y is both a walkable viewpoint and the dining room ceiling."""
import math
import numpy as np
import shapely
from shapely import LineString, Point, Polygon
from shapely.affinity import translate
from shapely.ops import unary_union

from base import (
    Site, PI, L0, L1, L2, MID, trace, circle, post, footprint, at_height, unit, polygon, beam,
    surface, along, plane, shear, polys, PLANTS, TREES, SHELTERS, METAL, STEEL, CREAM, CONCRETE,
    SLATE, WHITE, TIMBER,
)

WALL='concrete_smooth#c6bdac'
GLASS='glass_green'
FRAME='metal_paint#574e49'
BRICK='concrete_worn#a67561'
CANVAS='fabric#c5b6a5'
TURF='w:turf_synthetic'
WICKER='wood_paint_worn#735741'
CHAIR='metal_paint#3c3a37'
LOW=-1.90


def guard(m,pts,y,h=1.,posts=1.145):
    """Round steel top rail, lower rail, pierced sides and two rows of tension cables."""
    path=[]
    for a,b in zip(pts,pts[1:]):
        n=max(1,round(math.dist(a,b)/posts))
        path.extend(np.linspace(a,b,n,endpoint=False))
    path.append(pts[-1])
    yy=np.full(len(path),y) if np.isscalar(y) else y(np.array(path))
    for (x,z),g in zip(path,yy):
        post(m,x,z,g,g+h,.025,FRAME,plate=False,solid=False)
        with m.lod(MID):
            m.cyl(x,z,.058,g,g+.036,METAL,n=8)
    for dy,r,mask in [(h,.034,7),(.23,.014,MID),(.487,.006,L0),(.728,.006,L0)]:
        with m.lod(mask):
            m.tube([(x,g+dy,z) for (x,z),g in zip(path,yy)],r,FRAME if dy==h else STEEL,
                   n=8 if dy==h else 5)
    for a,b,ga,gb in zip(path,path[1:],yy,yy[1:]):
        # Simplified collision stops falls without requiring a physical body per cable.
        with m.face(a,b,min(ga,gb)):
            m.wbox(0,math.dist(a,b),-.054,h+abs(ga-gb),-.026,.026,'metal')


def glazed(m,a,b,y0,y1,door=False,offset=0.):
    length=math.dist(a,b)
    if length<.058:return
    with m.face(a,b,y0):
        h=y1-y0
        if door:
            gap=min(1.17,length-.09)
            for s in (-1,1):
                if length-gap>.125:
                    with m.at((length+s*gap)/2+offset,0,0,sc=[s,1,1]):
                        size=(length-gap)*.5-s*offset
                        m.box(0,size,0,h,-.027,.027,GLASS)
                        m.wbox(0,size,0,h,-.039,.039,'glass')
                        m.box(-.021,.021,0,h,-.044,.044,FRAME)
                        m.tube([(.037,.699,.06),(.037,1.08,.06)],.013,STEEL,n=7)
            m.box(0,length,h-.05,h,-.057,.057,FRAME)
            return
        sections=max(1,round(length/1.03))
        m.box(.011,length-.011,.091,h-.057,-.012,.012,GLASS)
        m.box(0,length,0,.103,-.061,.061,FRAME)
        m.box(0,length,h-.065,h,-.061,.061,FRAME)
        m.wbox(0,length,0,h,-.047,.047,'glass')
        for j in range(sections):
            x=j*length/sections
            m.box(x-.027,x+.027,.082,h,-.042,.042,FRAME,bevel=.004)
        with m.lod(MID):
            m.box(0,length,.791,.806,.012,.017,'metal_paint#a6a89e')
            m.box(0,length,.753,.762,.012,.017,'metal_paint#a6a89e')


def chair(m):
    # Bent tubular frame, back and individual short timber slats
    with m.lod(MID):
        for x in (-.19,.19):
            m.tube([(x,.008,.208),(x,.407,.167),(x,.421,-.177),(x,.01,-.217)],
                   .017,CHAIR,n=5)
            m.tube([(x,.398,-.169),(x,.833,-.233)],.015,CHAIR,n=5)
        for z in (-.153,-.051,.051,.153):
            m.box(-.215,.215,.417,.454,z-.046,z+.046,WICKER)
        with m.at(0,.736,-.216,pitch=-.098):
            for y in [-.052,.054]:
                m.box(-.225,.225,y-.048,y+.048,-.015,.015,WICKER)
    with m.lod(L2):
        m.box(-.214,.214,.394,.456,-.194,.193,WICKER)
        m.box(-.196,.196,.015,.814,-.206,-.167,CHAIR)
    m.wbox(-.183,.183,.01,.453,-.192,.187,'metal')
    m.wbox(-.183,.183,.452,.815,-.226,-.171,'metal')


def table(m,d=.81,inside=False):
    with m.lod(MID):
        m.cyl(0,0,.245,0,.053,CHAIR,n=10,r1=.186)
        m.cyl(0,0,.049,.048,.708,CHAIR,n=9)
        m.cyl(0,0,d*.5,.69,.743,CHAIR,n=16,bevel=.007)
        m.cyl(0,0,d*.48,.743,.753,WICKER,n=16)
    with m.lod(L2):
        m.cyl(0,0,.065,0,.7,CHAIR,n=5)
        m.cyl(0,0,d*.5,.692,.751,CHAIR,n=8)
    m.wbox(-d*.382,d*.382,0,.751,-d*.382,d*.382,'wood')
    with m.lod(L0):
        with m.at(.145,.753,-.107,yaw=.296):
            m.box(-.082,.082,0,.125,-.043,.043,STEEL,bevel=.009)
            m.box(-.057,.057,.125,.162,-.009,.009,'paper')
        for x in (-.146,-.075):
            m.cyl(x,-.149,.024,.754,.837,'glass_frost',n=8)
            m.cyl(x,-.149,.023,.837,.859,STEEL,n=8,r1=.012)
        if inside:
            m.cyl(.026,.222,.093,.754,.77,'tile_white',n=12,r1=.122)


def umbrella(m,d,h):
    r=d/2
    m.cyl(0,0,.038,0,h,FRAME,n=9)
    m.cyl(0,0,.206,0,.063,SLATE,n=10,r1=.172,bevel=.014)
    for mask,n in [(L0,7),(L1,4),(L2,2)]:
        with m.lod(mask):
            for j in range(6):
                u=np.linspace(0,1,n)
                rim=circle(6,r,PI/6)
                a,b=rim[j],rim[(j+1)%6]
                edge=(1-u[:,None])*a+u[:,None]*b
                # Panels bow just below their ribs. Alternating bolt seams
                # break up the broad beige canopy without painted logos.
                rows=[]
                for f in np.linspace(.021,1,max(2,n-2)):
                    xy=edge*f
                    y=h-.348*f-.065*f*np.sin(u*PI)-.017*math.sin(f*PI)
                    rows.append(np.column_stack((xy[:,0],y,xy[:,1])))
                g=np.array(rows)
                with m.tint(.938 if j%2 else 1.):
                    m.loft(g,CANVAS,flip=True)
                    m.loft(g-[0,.009,0],CANVAS,c=(.737,.691,.612))
                    m.loft([g[-1]-[0,.104,0],g[-1]],CANVAS)
                    m.loft([g[-1]-[0,.104,0],g[-1]],CANVAS,flip=True)
                if mask==L0:
                    m.tube([(.0,h-.026,0),at_height(a,h-.359)],.012,FRAME,n=6)
                    m.tube([(.0,h-.62,0),at_height(a*.643,h-.257)],.01,FRAME,n=5)
                    m.tube(g[-1]-[0,.107,0],.009,CANVAS,n=5)
    with m.lod(MID):
        m.cyl(0,0,.081,h-.035,h+.082,CANVAS,n=9,r1=.044)
        m.cyl(0,0,.059,h-.706,h-.567,FRAME,n=8)


def ramp_awning(m,o,ramp,landing):
    """Oblong canvas on the upper side of the dining terrace. Cantilever
    the long edge over the sloping path and leave its full width clear."""
    w,d=o['l']/2,o['w']/2
    a,b=m.xz([ramp['a'],ramp['b']])
    direction=unit(b-a)
    normal=direction[::-1]*[1,-1]
    def local(x,z):
        return m.pt([x,0,z])[0,::2]-a
    def edge(z):
        run=local(w,z)@direction/math.dist(a,b)
        return o['h']+(landing-LOW)*(1-run)
    canvas='fabric'+o['col']
    def point(x,z):
        f=(x+w)/(2*w)
        h=(1-f)*(o['h']-.21)+f*edge(z)
        # Crosswise seams give the membrane a small amount of slack.
        return np.array([x,h-.078*math.sin(PI*f),z])
    for z in [-d*.95,d*.95]:
        offset=local(w*.95,z)@normal
        outer=w*.95-max(0.,ramp['w']*.5+.18-offset)/abs((local(1,z)-local(0,z))@normal)
        for x in [-w*.95,outer]:
            post(m,x,z,0,point(x,z)[1]-.043,.038,WHITE)
        beam(m,point(-w,z)-[0,.095,0],point(w,z)-[0,.095,0],.065,.084,WHITE)
        beam(m,[outer,point(outer,z)[1]-.36,z],point(w*.88,z)-[0,.10,0],.044,.053,WHITE)
    for mask,n in ((MID,9),(L2,3)):
        with m.lod(mask):
            panels=np.array([[point(x,z) for x in np.linspace(-w,w,n)]
                             for z in [-d,0,d]])
            m.loft(panels,canvas,flip=True)
            m.loft(panels-[0,.012,0],canvas)
            for side in (panels[0],panels[:,-1],panels[-1,::-1],panels[::-1,0]):
                m.loft([side,side-[0,.129,0]],canvas)
                m.loft([side,side-[0,.129,0]],canvas,flip=True)
                if mask==MID:
                    m.tube(side-[0,.129,0],.012,'fabric#99816b',n=5)
                    m.tube(side-[0,.042,0],.026,WHITE,n=6)


def marquee(m,q):
    w,d=q['l']/2,q['w']/2
    h=q['h']
    pyramid=q['kind']=='tent'
    eaves=2.20 if pyramid else h-.237
    canvas=CANVAS if pyramid else 'fabric'+q['col']
    corners=np.array([[-w,d],[w,d],[w,-d],[-w,-d]])
    for x,z in corners:
        post(m,x*.95,z*.95,0,eaves,.039,WHITE,solid=True)
    for j,a in enumerate(corners):
        b=corners[(j+1)%4]
        with m.tint(.943 if j%2 else 1):
            for mask,n in [(MID,8),(L2,2)]:
                with m.lod(mask):
                    g=[]
                    for f in np.linspace(.004,1.0,max(2,n-2)):
                        u=np.linspace(0,1,n)
                        edge=f*(a*(1.-u[:,None])+b*u[:,None])
                        rise=(1-f)*h+f*eaves-.071*np.sin(u*PI)*f-.088*math.sin(f*PI)
                        g.append(np.column_stack((edge[:,0],rise,edge[:,1])))
                    g=np.array(g)
                    m.loft(g,canvas,flip=True)
                    m.loft(g-[0,.011,0],canvas,c=(.77,.74,.68))
                    m.loft([g[-1]-[0,.162,0],g[-1]],canvas)
                    m.loft([g[-1]-[0,.162,0],g[-1]],canvas,flip=True)
                    if mask==MID:
                        m.tube(g[-1]-[0,.164,0],.014,'fabric#99816b',n=6)
                        beam(m,at_height(a*.95,eaves-.081),at_height(b*.95,eaves-.081),
                             .048,.061,WHITE)
                        m.tube([at_height(a*.95,eaves-.081),(0,h-.121,0)],.029,WHITE,n=7)
    m.cyl(0,0,.096,h-.106,h+.047,canvas,n=8,r1=.066)
    if pyramid:
        m.light((0,2.453,0),93,6.3,direction=[0,-1,0],outer=1.23)
        m.cyl(0,0,.014,2.53,h-.025,FRAME,n=6)
        m.cyl(0,0,.223,2.53,2.723,FRAME,n=12,r1=.075)
        m.cyl(0,0,.189,2.522,2.531,'em_soft',n=10)
        for x in (-1.332,1.332):
            for z in (-1.331,1.331):
                with m.at(x,0,z):
                    table(m)
                    for i in (0,PI):
                        with m.at(yaw=i),m.at(0,0,-.711):
                            chair(m)

def serving_rooms(m,t,roof):
    # Three open restaurant bays. Dining floor inset very slightly below the
    # artificial turf to keep the glazing and entrance thresholds distinct.
    floor=roof.buffer(-.068,join_style='mitre')
    with m.solid('wood'):
        m.extrude(floor,LOW-.112,LOW+.016,FRAME,top='wood_deck')
    with m.solid('concrete'):
        m.extrude(roof.buffer(.018,join_style='mitre'),-.101,.012,WALL,
                  top='concrete_smooth#d8d4c8',bot='plaster#dfded3',grid=1.04,bevel=.012)
    p=m.xz(t['edges'][340]['pts'])
    guard(m,p,.01)
    for j,(a,b) in enumerate(zip(p,p[1:])):
        # Dark perimeter band, posts visible from both sides, shaded uplights.
        with m.face(a,b):
            w=math.dist(a,b)
            m.box(0,w,-.086,-.021,-.02,.024,FRAME)
            with m.lod(MID):
                m.box(0,w,-.097,-.086,-.018,.024,METAL)
            if w>.728:
                m.box(-.084,.081,LOW,-.078,-.135,.036,FRAME,bevel=.008)
        # Align the south opening with the aisle between the measured chairs.
        glazed(m,a,b,LOW+.016,-.101,door=j in (3,6,8),offset=-.273 if j==8 else 0.)
    # A solid retaining core under the approach supports the viewing deck.
    core=m.xz([[-1784.66,-255.59],[-1786.68,-257.92],[-1786.59,-258.0],
               [-1786.88,-260.88],[-1785.82,-263.82]])
    with m.solid('concrete'):
        for a,b in zip(core,core[1:]):
            with m.face(a,b):
                m.box(-.018,math.dist(a,b)+.018,LOW,-.069,-.069,.115,WALL)
    # Along the east wall a fluted timber bar, between the two side bays.
    with m.face(core[2],core[3],LOW+.017):
        w=math.dist(core[2],core[3])
        with m.solid('wood'):
            m.box(.08,w-.08,0,.797,-.6,-.073,WICKER)
            m.box(.056,w-.056,.799,.846,-.663,-.028,'granite',bevel=.016)
        with m.lod(MID):
            for x in np.arange(.126,w-.106,.103):
                m.box(x-.016,x+.016,0,.78,-.619,-.59,TIMBER)
            for y in (1.094,1.388):
                m.box(.129,w-.129,y,y+.024,-.313,-.077,WICKER)
                for j,x in enumerate(np.linspace(.22,w-.273,9)):
                    m.cyl(x,-.157,.042,y+.025,y+.148,'glass_green',n=8,r1=.032)
                    m.cyl(x,-.157,.022,y+.148,y+.214,'glass_green',n=7)
    for x,z in [(-3.326,.348),(1.771,-4.227),(3.257,2.961)]:
        with m.at(x,LOW+.017,z,yaw=.52):
            table(m,.629,True)
            for a in (0,PI):
                with m.at(yaw=a),m.at(0,0,-.625):
                    chair(m)
    for x,z in [(-2.715,.503),(.198,-.583),(1.869,-4.298),(3.32,2.911)]:
        m.cyl(x,z,.092,-.118,-.097,'em_soft',n=10)
        m.light((x,-.149,z),21,3.54,direction=[0,-1,0],outer=1.21)
    # Two returns to the axis path. The exact strip at the deck mouth is
    # missing from the paving trace, so join it to the first measured field.
    bridge=Polygon(m.xz([(-1786.88,-260.88),(-1786.59,-258),(-1785.67,-258.29),
                           (-1783.24,-258.72),(-1783.39,-261.36),(-1785.83,-260.89)]))
    with m.solid('concrete'):
        m.extrude(bridge,LOW-.05,.012,WALL,top=CREAM)
        m.extrude(m.local(polygon(t['surfaces'][11157])),LOW-.04,.014,WALL,
                  top='concrete_smooth#b58b84')
    guard(m,m.xz(t['edges'][345]['pts'])[:2],.013,h=.95)
    m.border(translate(roof,m.x,m.z))
    m.counts.update(viewArea=round(roof.area,2),clearance=1.783,entries=3)


def kitchen(m,t,k):
    g=m.local(polygon(t['surfaces'][11318])).simplify(.065)
    with m.solid('concrete'):
        m.extrude(k,LOW,LOW+2.3,'plaster#d6d1c8')
        m.extrude(k.buffer(.071,join_style='mitre'),LOW+2.25,LOW+2.405,
                  'metal_paint#cccdd0',top='concrete_smooth#d5d2cd',bot=WALL)
    a,b=m.xz([(-1786.68,-253.64),(-1784.56,-250.95)])
    with m.face(a,b,LOW):
        m.box(.192,2.891,.882,2.114,-.022,.044,FRAME,bevel=.012)
        m.box(.241,2.84,.952,2.062,.044,.049,'glass_dark')
        m.box(.146,2.93,.838,.889,-.009,.365,'granite',bevel=.013)
        with m.lod(MID):
            for x in (.202,1.012,1.857,2.846):
                m.box(x-.015,x+.015,.899,2.116,.05,.075,FRAME)
            m.box(.273,2.788,1.995,2.018,.062,.074,'em_soft')
            for x in np.linspace(.29,2.88,5):
                beam(m,[x,.677,.003],[x,.861,.312],.017,.019,METAL)
    # Stainless flue and grease hood with a few open louvres on the flat roof.
    with m.at(*[k.centroid.x,LOW+2.405,k.centroid.y],yaw=.67),m.lod(MID):
        m.box(-.47,.47,0,.226,-.305,.305,METAL,bevel=.014)
        m.box(-.495,.495,.313,.358,-.323,.323,WHITE,bevel=.008)
        for y in [.228,.26,.292]:
            m.box(-.45,.45,y,y+.016,-.294,.294,STEEL)
    points=m.xz([(-1784.4,-250.88),(-1781.01,-253.64),(-1780.14,-252.36),(-1783.34,-249.66)])
    a,b,c,d=points
    for p,q in ((a,b),(d,c)):
        beam(m,at_height(p,LOW+2.182),at_height(q,LOW+2.182),.086,.131,TIMBER)
    for p in (c,d):
        with m.solid('wood'):
            beam(m,at_height(p,LOW),at_height(p,LOW+2.228),.093,.093,TIMBER,solid=True)
    count=round(math.dist(a,b)/.137)
    for u in np.linspace(0,1,count):
        beam(m,at_height(a+(b-a)*u,LOW+2.281),at_height(d+(c-d)*u,LOW+2.281),
             .102,.074,'wood_paint_worn#d0aa80',bevel=.005)
    m.border(translate(k,m.x,m.z))
    m.border(translate(g,m.x,m.z))
    m.counts.update(kitchenSlats=count)


def entry_profile(m,t,dx,dz):
    """Match each top sill to the path, which climbs north of the deck.
    Use a patch at each threshold to ignore individual raised edging stones."""
    levels=t['levels']
    steps=levels[48]
    def sill(a,b):
        a,b=m.xz([a,b])
        fwd=unit(b-a)
        p=a-.61*fwd+np.linspace(-.35,.35,9)[:,None]*fwd[::-1]*[1,-1]
        return max(0.,float(np.median(m.grade(*p.T)-p@[dx,dz]))+.055)
    upper=sill(levels[50]['a'],levels[50]['b'])
    start=sill(steps['b'],steps['a'])
    landing=start-steps['n']*steps['rise']
    m.counts['entryHeights']=[round(h,4) for h in (upper,start,landing)]
    return upper,start,landing


def approach(m,t,patio,profile):
    # Two survey ramps meet the same landing as the four approach steps.
    upper_y,stairs_y,landing_y=profile
    levels=t['levels']
    def strip(a,b,w,z0,z1):
        d=unit(b-a)
        n=d[::-1]*[1,-1]*w
        return Polygon([a+n+d*z0,a-n+d*z0,a-n+d*z1,a+n+d*z1])
    upper=levels[50]
    u,v=m.xz([upper['a'],upper['b']])
    ramp=strip(u,v,upper['w']*.5+.03,0,math.dist(u,v))
    stairs=levels[48]
    c,d=m.xz([stairs['b'],stairs['a']])
    # Join both top edges to the curving path. The two traced rectangles
    # overlap at one corner. Trim the steps so the full ramp stays clear.
    clip=patio.buffer(.067,join_style='mitre')
    top=strip(u,v,1.19,-1.43,.021).intersection(clip)
    foot=strip(c,d,1.575,-3.5,.006).difference(ramp.union(top)).intersection(clip)
    with m.solid('concrete'):
        m.extrude(top,LOW,upper_y+.011,WALL,top=CREAM)
        m.extrude(foot,LOW,stairs_y+.014,WALL,top=CREAM)
    landing=unary_union([m.local(polygon(levels[i])) for i in (47,49)]).buffer(.071,join_style='mitre')
    # Clip the turning pad at the start of the second slope. The source
    # outlines overlap for 0.66 m, which would leave a step across the ramp.
    lower=levels[51]
    a,b=m.xz([lower['a'],lower['b']])
    landing=landing.difference(strip(a,b,lower['w']*.5+.028,.037,1.44))
    with m.solid('concrete'):
        m.extrude(landing,LOW-.04,landing_y,WALL,top='concrete_smooth#b5a899')
    for i,q in enumerate([levels[50],levels[51]]):
        a,b=m.xz((q['a'],q['b']))
        h,end=(upper_y,landing_y) if i==0 else (landing_y,LOW)
        drop=end-h
        d=math.dist(a,b)
        with m.at(a[0],h,a[1],yaw=along(a,b)):
            w=q['w']/2+.03
            with m.solid('concrete'):
                m.loft([[[x,dy,z] for x in (-w,w)] for dy,z in [(0,0),(drop,d)]],
                       BRICK,flip=True,solid=True)
            for s in (-1,1):
                x=w*s
                m.loft([[(x,LOW-h-.14,z) for z in [0,d]],[(x,0,0),(x,drop,d)]],
                       WALL,flip=s>0)
                beam(m,[x,.021,0],[x,drop+.021,d],.061,.07,CREAM)
            def ramp_top(coords):
                return coords[:,1]*drop/d
            guard(m,np.array([[-w,.666 if i else 0.],[-w,d]]),ramp_top,.895)
            if i==0:
                guard(m,np.array([[w,.091],[w,d-.135]]),ramp_top,.895)
    q=levels[48]
    a,b=m.xz([q['b'],q['a']])
    length=math.dist(a,b)
    direction=unit(b-a)
    with m.solid('concrete'):
        for j in range(q['n']):
            z=j*length/q['n']
            end=(j+1)*length/q['n']
            y=stairs_y-q['rise']*(j+1)
            step=strip(a,b,1.313,z,end+.035).difference(ramp)
            nosing=strip(a,b,1.291,end-.064,end).difference(ramp)
            m.extrude(step,LOW,y,'concrete_smooth#b9b2aa',bevel=.007,solid=False)
            # Keep the broad, level part of each tread. Ease only the 15 cm
            # riser so the underside of the player's foot can roll onto it.
            rise=q['rise']+(.014 if j==0 else 0.)
            def tread(p):
                return y+rise*np.clip(1-((p-a)@direction-z)/.248,0,1)
            for t0,t1 in ((z,z+.248),(z+.248,end)):
                part=strip(a,b,1.313,t0,t1).difference(ramp)
                m.walk_strip(part,direction,tread,LOW)
            m.extrude(nosing,y-.002,y+.005,'metal_paint#ebc54a',solid=False)
    m.counts.update(ramps=2,entrySteps=4)

def apron(m,patio,dx,dz,profile):
    """Line the terrain opening. A continuous retaining face and seaward
    planting verge cover the coarse rim even when a triangle spans a corner."""
    edge=shapely.orient_polygons(patio,exterior_cw=True).exterior
    corners=np.array(edge.coords)[:-1]
    spans=np.roll(corners,-1,axis=0)-corners
    d=unit(spans)
    n=d[:,::-1]*[-1,1]
    mitre=unit(n+np.roll(n,1,axis=0))
    mitre/=np.sum(mitre*n,axis=1,keepdims=True)
    # Work on the original corners before subdividing. Interpolating both
    # ends of each mitre keeps the strip from folding over itself at turns.
    outer=corners+mitre*1.595
    short=np.sum((np.roll(outer,-1,axis=0)-outer)*d,axis=1)<.28
    outer=corners+mitre*np.where(short|np.roll(short,1),1.29,1.595)[:,None]
    assert Polygon(outer).is_valid and Polygon(outer).contains(patio.buffer(.783,join_style='mitre'))
    lengths=np.maximum(np.linalg.norm(spans,axis=1),np.linalg.norm(np.roll(outer,-1,axis=0)-outer,axis=1))
    count=np.ceil(lengths/.466).astype(int)
    def sample(points):
        return np.concatenate([np.linspace(a,b,n,endpoint=False)
                               for a,b,n in zip(points,np.roll(points,-1,axis=0),count)])
    p,normal,out=map(sample,(corners,mitre,outer))
    def original(a):
        return m.grade(*a.T)-a@[dx,dz]
    def row(a,y):
        return np.column_stack((a[:,0],np.broadcast_to(y,len(a)),a[:,1]))
    def strip(a,b,mat,flip=False,solid=False,flat=False):
        m.loft([np.vstack([a,a[0]]),np.vstack([b,b[0]])],mat,flip=flip,
               cu=True,solid=solid,flat=flat)
    end=original(out)
    # The two exterior path approaches stay flush. On the cliff side, drop the
    # coping with the existing slope instead of building another storey.
    a=np.clip(end+.10,LOW+.063,1.32)
    for _ in range(4):
        a=.25*(np.roll(a,-1)+2*a+np.roll(a,1))
    upper,stairs,_=profile
    path=stairs+.011+(upper-stairs)*np.clip((-p[:,1]-12.23)/2.91,0,1)
    a=np.where(p[:,1]<-11.45,path,a)
    low=LOW-.049
    cap=p+normal*.191
    with m.solid('concrete'):
        strip(row(p,low),row(p,a-.078),'w:stone_clad_grey',flip=True,solid=True)
        strip(row(p-normal*.022,a-.078),row(p-normal*.022,a),CREAM,flip=True,solid=True)
        strip(row(cap,a),row(p-normal*.022,a),CREAM,solid=True)
        strip(row(cap,a-.067),row(cap,a),CREAM,solid=True)
        # Cover the cut boundary with a chamfered strip of matching paving.
        # A narrow outer return reaches unaltered ground on either side.
        y=np.maximum(end+.06,LOW+.02)
        mid=(out+cap)*.5
        blend=np.maximum((a-.067+y)*.5,original(mid)+.095)
        strip(row(out,y),row(mid,blend),WALL,solid=True)
        strip(row(mid,blend),row(cap,a-.067),WALL,solid=True)
        strip(row(out,np.minimum(end-.15,y-.30)),row(out,y),WALL,solid=True)
    # Recessed movement joints and dark bronze pads for the rail posts.
    with m.lod(MID):
        for j in range(0,len(p),4):
            if a[j]-LOW<.12:continue
            u=p[j]-normal[j]*.003
            m.tube([at_height(u,LOW),at_height(u,a[j]-.081)],.007,FRAME,n=5)
    # The lower cliff edge has a true guard on the ocean side. Keep the lower
    # patio open around the furniture and the north entrance.
    m.counts['apronLength']=round(edge.length,2)


def restaurant():
    t=trace('faro_grau')
    m=Site('grau_viewpoint_restaurant',dist=(30,101))
    levels=t['levels']
    objects=t['objects']
    # The path, observation deck and landing share a gentle underlying grade.
    # Fit only the walk to the east. The lower terrace is deliberately excluded.
    samples=np.stack(np.meshgrid(np.arange(-1783.18,-1774,.57),
                                 np.arange(-261.07,-258.75,.46)),axis=2).reshape(-1,2)
    y,dx,dz=plane(samples,(m.x,m.z))
    dx,dz=np.clip([dx,dz],-.022,.022)
    m.y=surface(-1783.91,-259.53)-dx*(-1783.91-m.x)-dz*(-259.53-m.z)+.052
    roof=m.local(polygon(t['surfaces'][11156]))
    k=m.local(polygon(t['surfaces'][11317])).simplify(.035)
    # The turf trace contains a cut-out for the tent and another for a paved
    # strip. The eye-level patio continues beneath each of them.
    terrace=m.local(polygon(t['surfaces'][11320])).simplify(.11)
    footprint_parts=[terrace,roof,k,m.local(polygon(t['surfaces'][11318])),
                     m.local(polygon(t['surfaces'][11158])),
                     m.local(Polygon([(-1795.03,-253.47),(-1796.36,-259.08),(-1790.27,-265.96),
                       (-1786.41,-261.84),(-1785.31,-251.49),(-1792.23,-246.15),
                       (-1797.42,-250.21)]))]
    for i in [499,*range(500,578,6),579]:
        q=objects[i]
        x,z=m.xz((q['x'],q['z']))
        if q['kind']=='umbrella':
            footprint_parts.append(Point(x,z).buffer(1.037,quad_segs=6))
        else:
            footprint_parts.append(footprint(x,z,q['l'],q['w'],q['yaw']))
    for i in [47,49]:
        footprint_parts.append(m.local(polygon(levels[i])))
    for i in [48,50,51]:
        q=levels[i]
        footprint_parts.append(LineString(m.xz([q['a'],q['b']])).buffer(q['w']*.5,cap_style='flat'))
    # Smooth the cut into a single constructed perimeter, following the
    # outermost traced turf corners and allowing room behind each chair.
    rim=[(-2.49,-15.51),(-3.34,-13.52),(-4.44,-7.77),(-8.31,1.55),
         (-10.067,3.49),(-12.21,6.411),(-11.26,8.894),(-7.98,13.77),
         (-7.334,15.315),(-5.62,17.97),(-4.08,18.14),(.956,12.348),
         (4.374,8.626),(6.377,9.402),(10.17,6.39),(6.859,1.86),
         (5.312,2.784),(4.174,1.415),(3.671,-3.229),(4.129,-4.724),
         (5.928,-4.30),(5.597,-7.83),(5.019,-8.965),(2.88,-10.396),
         (1.528,-12.933),(-.276,-12.307),(-.889,-15.763)]
    patio=Polygon(rim)
    assert patio.is_valid
    covered=unary_union(footprint_parts).intersection(patio).area
    m.counts['surveyCoverage']=round(covered/unary_union(footprint_parts).area,4)
    profile=entry_profile(m,t,dx,dz)
    apron(m,patio,dx,dz,profile)
    # The top footpath is restored at the deck mouth, and all sides of the
    # lower floor area get a continuous foundation including on the steep west.
    with m.solid('concrete'):
        m.extrude(patio.buffer(.188).simplify(.08),LOW-3.6,LOW-.021,
              'w:stone_clad_grey',top=CONCRETE,solid=True)
        m.extrude(patio,LOW-.025,LOW,WALL,top=TURF,grid=1.931)
    with m.lod(MID):
        lip=patio.difference(patio.buffer(-.104))
        m.extrude(lip,LOW-.03,LOW+.035,CREAM)
    # Steel rail along the cliff. Seats face the sea just inside this rail.
    west=m.xz([(-1796.95,-259.7),(-1797.73,-257.17),(-1799.79,-254.31),
               (-1801.91,-252.13),(-1800.93,-249.87),(-1797.73,-245.00),
               (-1797.10,-243.42),(-1795.54,-241.17),(-1794.26,-240.72),
               (-1793.16,-241.74)])
    guard(m,west,LOW)
    serving_rooms(m,t,roof)
    kitchen(m,t,k)
    approach(m,t,patio,profile)
    for j in range(498,581):
        if j==578:continue
        o=objects[j]
        x,z=m.xz((o['x'],o['z']))
        with m.at(x,profile[2] if j==580 else LOW,z,yaw=o['yaw']):
            if o['kind']=='awning' or o['kind']=='tent':
                if j==580:
                    # Two stanchions on the landing carry the entrance canopy.
                    for xt in (-1.015,1.015):
                        post(m,xt,-.342,0,2.027,.039,FRAME)
                        beam(m,[xt,1.719,-.342],[xt,2.073,.28],.038,.052,FRAME)
                    m.box(-1.065,1.065,1.94,2.012,-.382,-.302,FRAME,bevel=.005)
                    with m.at(0,2.081,0,pitch=-.152):
                        m.box(-1.125,1.125,-.038,.052,-.437,.437,'fabric#916f5b',bevel=.009)
                        m.box(-1.128,1.128,-.143,.051,-.439,-.431,'fabric#916f5b')
                        for xt in (-1.015,1.015):
                            m.box(xt-.03,xt+.03,-.09,-.03,-.401,.423,FRAME)
                        with m.lod(MID):
                            m.box(-1.129,1.129,-.135,-.114,-.441,-.429,'fabric#ece1ca')
                            for xt in np.linspace(-1.122,1.122,7):
                                m.tube([(xt,.052,.432),(xt,.052,-.431),(xt,-.14,-.44)],
                                       .006,'fabric#ad9180',n=5,cap=False)
                elif j==498:
                    ramp_awning(m,o,levels[51],profile[2])
                else:
                    marquee(m,o)
                m.border(footprint(o['x'],o['z'],o['l'],o['w'],o['yaw']))
            elif o['kind']=='umbrella':
                umbrella(m,o['l'],o['h'])
                m.border(Point(o['x'],o['z']).buffer(o['l']/2,quad_segs=3))
            elif o['kind']=='chair':
                chair(m)
            elif o['kind']=='table':
                table(m,o['l'])
            else:
                raise ValueError(o)
    boundary=translate(patio,m.x,m.z)
    # The bake supplies no replacement terrain file. A small margin protects
    # the visible floors from the half-metre tessellation of the terrain cut.
    cut=boundary.buffer(.783,join_style='mitre').simplify(.019)
    cut=Polygon(max(polys(cut),key=lambda p:p.area).exterior)
    m.cut(cut,m.y+LOW-1.28,dx,dz)
    m.cuts[-1].update(ceiling=max(profile)+.128,surface='wood_deck')
    m.border(boundary)
    m.replace(boundary.buffer(1.91),('balustrade_malecon',))
    m.replace(boundary.buffer(.237),SHELTERS+PLANTS+TREES+(
        'balustrade_malecon','railing_malecon','post_park','fence_park','craft_stall',
        'umbrella','parasol','chair','table','bench','tent','stool','rock_moss'))
    m.counts.update(umbrellas=13,patioArea=round(patio.area,2),patioDrop=-LOW,
                    tracedTables=13,tracedChairs=52)
    shear(m,dx,dz)
    return m.finish()
