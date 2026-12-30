"""Original cast and carved figures in the positions and dimensions of the park survey."""
import math
import numpy as np
from shapely import Point, Polygon, LineString

from base import (
    Site, TAU, PI, L0, L1, L2, MID, trace, circle, sleeve, post, loop, ellipsoid, footprint,
    at_height, plaque, unit, polygon, beads, surface, MONUMENTS, PLANTS, LIGHTS, BRASS, DARK,
    CREAM, SLATE,
)
from gardens import bed, point_field
import mats

FEATHERS='park_ebony'
IRON='park_iron'
PATINA='park_bronze'
mats.EXTRA[FEATHERS]=dict(mats.R(base=(.023,.027,.033),rough=.265,metal=.55,cc=.46,
    surface='metal'),name=FEATHERS)
mats.EXTRA[IRON]=dict(mats.R(base=(.194,.065,.040),rough=.48,metal=.72,cc=.08,
    surface='metal'),name=IRON)
mats.EXTRA[PATINA]=dict(mats.R(base=(.147,.087,.049),rough=.47,metal=.82,
    surface='metal'),name=PATINA)


def frustum(m,y0,y1,w,d,w1,d1,mat,solid=False):
    a=np.array([[-1,1],[1,1],[1,-1],[-1,-1],[-1,1]])
    b=a*[w/2,d/2]; t=a*[w1/2,d1/2]
    g=[[at_height(p,y) for p in P] for y,P in [(y0,b),(y1,t)]]
    m.loft(g,mat,flat=True,solid=solid)
    if w1>.0001:
        m.floor(t[:-1],y1,mat,solid=solid)


def eagle(m):
    # Curved mantle, breast, short layered tail and clawed feet. The two wings
    # have different sweeps, with long convex primaries and overlapping coverts.
    for mask,n in [(L0,22),(L1,12),(L2,7)]:
        with m.lod(mask):
            sleeve(m,[(.13,.125,.137,0,-.04),(.24,.17,.19,0,-.012),
                (.43,.21,.243,0,.018),(.61,.269,.29,0,.067),
                (.87,.333,.351,0,.084),(1.02,.322,.30,0,.089),
                (1.17,.22,.245,0,.101),(1.29,.18,.19,.018,.105),
                (1.37,.16,.142,.04,.12)],FEATHERS,n)
            for s in (-1,1):
                m.tube([(s*.118,.52,-.017),(s*.128,.258,.068),(s*.11,.108,.13)],
                       [.109,.069,.056],FEATHERS,n=n)
                ellipsoid(m,(s*.11,.089,.162),(.079,.065,.14),FEATHERS,n=n)
            with m.at(.032,1.39,.119,yaw=1.17,pitch=.09):
                sleeve(m,[(-.218,.177,.197,0,-.015),(-.05,.195,.211,0,-.022),
                    (.082,.212,.242,0,-.026),(.181,.203,.208,0,-.041),
                    (.251,.148,.16,0,-.02),(.286,.055,.071,0,.006),
                    (.29,.014,.019,0,.011)],FEATHERS,n)
                m.tube([(0,.032,.135),(0,.026,.24),(0,.016,.328),(0,-.019,.399),
                    (0,-.125,.377)],[.094,.092,.066,.038,.006],'iron',n=n)
                if mask!=L2:
                    m.tube([(0,-.059,.162),(0,-.073,.258),(0,-.057,.343)],
                           [.058,.039,.012],FEATHERS,n=n)
                    for s in (-1,1):
                        ellipsoid(m,(s*.164,.067,.122),(.043,.038,.047),'iron',n=10)
                        ellipsoid(m,(s*.195,.073,.144),(.016,.018,.019),'bronze',n=8)
                        m.tube([(s*.194,.09,-.035),(s*.206,.117,.112),(s*.114,.101,.222)],
                               [.002,.025,.016],FEATHERS,n=8)
    for s in (-1,1):
        with m.at(0,0,-.02,yaw=s*.097,sc=[s,1,1]):
            outline=[(.158,.861),(.247,1.04),(.433,1.32),(.81,1.473),
                (.881,1.42),(.803,.631),(.66,.48),(.38,.362),(.231,.363)]
            with m.lod(MID):
                m.prism(outline,-.106,.022,FEATHERS,bevel=.03)
            with m.lod(L2):
                m.prism(outline,-.097,.023,FEATHERS)
            with m.lod(L0):
                for j in (-1,0,1):
                    u=.11+j*.04
                    m.tube([(u,.095,.211),(u+j*.023,.088,.282),
                           (u+j*.036,.049,.328),(u+j*.04,.018,.322)],
                           [.028,.026,.019,.003],'iron',n=7)
                for j in range(3):
                    u=.058+j*.063
                    m.tube([(u,.568,-.12),(u*1.1,.368,-.247),(u*1.35,.098,-.399)],
                           [.078,.067,.016],FEATHERS,n=9)
            # Each quill is an asymmetric shallow shell along a Bezier arc.
            for layer in range(3):
                count=8+layer
                for j,t in enumerate(np.linspace(0,1,count)):
                    a=np.array([.21+.47*t,.385+layer*.143+.099*t,.053+.041*(2-layer)])
                    b=np.array([.368+.36*t,.695+.158*layer+.07*t,.158+.032*(2-layer)])
                    c=np.array([.461+.451*t,1.349+.146*t+.029*math.sin(t*PI),-.075])
                    if layer==0:
                        c=c*.54+a*.46
                    elif layer==1:
                        c=c*.79+a*.21
                    for mask,num in ([(L0,7),(L1,4)] if layer==2 else [(L0,6)]):
                        with m.lod(mask):
                            u=np.linspace(0,1,num)[:,None]
                            center=(1-u)**2*a+2*u*(1-u)*b+u*u*c
                            r=.063*np.sin(PI*(.125+.856*u))**.54 if layer<2 else .058*np.sin(PI*(.17+.78*u))**.44
                            if layer==2:
                                r[-1]=.022
                            m.tube(center,r[:,0],FEATHERS,n=7 if num>5 else 4)
                            if mask==L0:
                                m.tube(center[:-1]+np.column_stack((r[:-1,0]*.13,r[:-1,0]*.05,r[:-1,0]*.92)),
                                    np.linspace(.005,.001,num-1),FEATHERS,n=4)
    with m.lod(L0):
        for k in range(4):
            for theta in np.linspace(-.93,.93,8-k%2):
                u=math.sin(theta)
                d=.265+.039*k
                a=[u*d,.565+k*.12,.077+math.cos(theta)*d]
                with m.at(*a,yaw=theta,pitch=-.39+.22*k):
                    ellipsoid(m,(0,0,0),(.047,.123,.019),FEATHERS,n=8)


def pyramid():
    m=Site('aguila_piramide',dist=(22,72))
    heights=np.array([0,.34,.657,1.068,1.372,1.702,2.011,2.403,2.74])
    block_count=0
    with m.facing():
        with m.solid('stone'):
            frustum(m,-.245,2.727,2.594,2.794,1.302,1.352,'concrete_worn#635951',True)
        with m.lod(L2):
            frustum(m,-.05,2.74,2.55,2.75,1.35,1.4,'stone_ashlar')
        for side in range(4):
            w,d,wt,dt=(2.55,2.75,1.35,1.40) if side%2==0 else (2.75,2.55,1.40,1.35)
            tilt=math.atan((d-dt)/5.48)
            with m.lod(MID), m.at(yaw=side*PI/2), m.at(0,0,d*.5,pitch=-tilt):
                for k,(ya,yb) in enumerate(zip(heights,heights[1:])):
                    a=(w+(wt-w)*(ya/2.74))*.5
                    b=(w+(wt-w)*(yb/2.74))*.5
                    n=max(3,round((a+b)/.57)+(k+side)%2)
                    edges=np.linspace(-1,1,n+1)
                    edges[1:-1]+=m.rng.uniform(-.16,.16,n-1)
                    for p,q in zip(edges,edges[1:]):
                        base=ya/math.cos(tilt)+.005 if k else -.105
                        h=yb/math.cos(tilt)-.006
                        P=[(p*a+.005,base),(q*a-.005,base),(q*b-.005,h),(p*b+.005,h)]
                        shade=m.rng.choice([[.95,.75,.57],[.89,.705,.621],[.652,.512,.421],
                            [1.,.905,.748],[.813,.734,.671],[.546,.52,.501]])
                        with m.tint(shade):
                            m.prism(P,-.047,m.rng.uniform(.008,.024),'stone_slab',bevel=.006)
                        block_count+=1
            if side==0:
                with m.at(0,0,d*.5,pitch=-tilt):
                    plaque(m,(0,1.425,.044),.65,.6,'marble_white',ink='bronze',n=6)
        m.box(-.679,.679,2.713,2.74,-.7,.7,'stone_slab',bevel=.009)
        m.cyl(0,0,.357,2.735,2.791,FEATHERS,n=14,r1=.303,bevel=.01)
        with m.at(0,2.74,0):
            eagle(m)
        m.wbox(-.235,.235,2.715,4.258,-.198,.323,'metal')
        m.wbox(-.827,.827,3.204,4.103,-.186,.098,'metal')
    m.counts.update(blocks=block_count,courses=8,wingFeathers=54)
    return m.finish(types=MONUMENTS,pad=1.985)


def ground_spot(m,x,z,target=(0,1.325,0)):
    g=m.ground_at(x,z)
    v=unit(np.array(target)-[x,g+.117,z])
    with m.at(x,g,z,yaw=math.atan2(v[0],v[2])):
        m.cyl(0,0,.096,-.095,.069,DARK,n=12,r1=.071)
        with m.at(0,.146,0,pitch=math.acos(v[1])):
            m.cyl(0,0,.073,-.081,.057,DARK,n=12,r1=.088)
            m.cyl(0,0,.083,.057,.081,'iron',n=12)
            m.cyl(0,0,.067,.081,.084,'em_soft',n=12)
            m.light((0,.147,0),72,4.1,direction=[0,1,0],outer=.615)


def obelisk():
    m=Site('obelisco_marmol',dist=(23,79))
    white='marble_white'
    with m.facing():
        with m.solid('stone'):
            for y,h,r in [(-.175,.15,.825),(.15,.28,.54)]:
                with m.tint(.88):
                    m.box(-r,r,y,h,-r,r,'granite',bevel=.012)
            frustum(m,.28,.51,.49,.49,.616,.616,white,True)
            frustum(m,.516,2.559,.49,.49,.27,.27,white,True)
        m.box(-.311,.311,.492,.517,-.311,.311,white,bevel=.005)
        frustum(m,2.559,2.72,.27,.27,.0001,.0001,white)
        plaque(m,(0,1.001,.229),.27,.46,SLATE,'marble_white',7,-.0538)
    for entry in trace('domodossola')['objects'][127:130]:
        ground_spot(m,*m.xz((entry['x'],entry['z'])))
        m.replace(Point(entry['x'],entry['z']).buffer(.27),LIGHTS+('spot',))
    # Keep the approach side clear of leaves.
    p=polygon(trace('domodossola')['plants'][9])
    gap=footprint(m.x+math.sin(m.yaw)*1.54,m.z+math.cos(m.yaw)*1.54,1.35,1.49,m.yaw)
    stems=[Point(o['x'],o['z']).buffer(.18) for o in trace('domodossola')['objects'][127:130]]
    m.replace(p,PLANTS)
    flowers=p.difference(footprint(m.x,m.z,1.67,1.67,m.yaw)).difference(gap)
    for light in stems:
        flowers=flowers.difference(light)
    bed(m,flowers,.27,'dfa32b',True)
    # Two narrow crescents beyond the surveyed round bed. Canna spathes and a
    # low golden outer rim with a light rope edging, open towards the path.
    arc=np.linspace(m.yaw+.63,m.yaw+TAU-.63,47)
    line=LineString(np.stack((2.235*np.sin(arc),2.235*np.cos(arc)),1)+[m.x,m.z])
    red=line.buffer(.216,cap_style='flat')
    golden=line.buffer(.367,cap_style='flat').difference(red)
    bed(m,red,.288,'517634')
    bed(m,golden,.201,'a9aa43')
    with m.lod(MID):
        pts=point_field(m,m.local(red),.245)
        for x,z in pts:
            h=m.grade(x,z)+.209; top=h+m.rng.uniform(.155,.27)
            m.tube([(x,h,z),(x,top,z+.016)],.006,'metal_paint#4f6824',n=4)
            for s in (-1,1):
                with m.at(x+s*.019,top,z,yaw=m.rng.uniform(-PI,PI),roll=s*.36):
                    ellipsoid(m,(0,0,0),(.031,.069,.028),'fabric#c53726',n=6)
        coords=np.stack((2.626*np.sin(arc),2.626*np.cos(arc)),1)
        points=beads(m,LineString(coords),1.45,end=True)
        wire=[]
        for x,z in points:
            y=m.grade(x,z)
            m.cyl(x,z,.014,y-.055,y+.35,'wood_paint#886941',n=6)
            pos=np.array([x,y+.321,z])
            if len(wire):
                wire.append((wire[-1]+pos)/2-[0,.059,0])
            wire.append(pos)
        m.tube(wire,.006,'fabric#ebe7db',n=5)
    m.border(footprint(m.x,m.z,1.65,1.65,m.yaw))
    m.counts.update(spots=3,cannas=len(pts))
    return m.finish(types=MONUMENTS,pad=1.15)

def portrait(m,mat=PATINA):
    """A cast, long-haired fictional traveller. Origin at the throat, height to crown .358 m."""
    for mask,n in [(L0,22),(L1,12),(L2,7)]:
        with m.lod(mask):
            sleeve(m,[(-.096,.099,.08,0,-.003),(.028,.074,.075,0,.019),
                      (.149,.094,.081,0,.003)],mat,n)
            sleeve(m,[(.067,.038,.043,0,.099),(.084,.063,.069,0,.069),
                (.121,.092,.091,0,.041),(.177,.103,.11,0,.019),
                (.206,.111,.119,0,.009),(.235,.114,.125,0,.009),
                (.281,.104,.105,0,.009),(.324,.076,.083,0,-.002),
                (.341,.025,.036,0,-.006)],mat,n)
            ellipsoid(m,(-.008,.239,-.048),(.122,.117,.119),mat,n=n)
            if mask==L2:
                continue
            # Ridged nose, planes of cheeks, a fine recessed lip and raised brows.
            sleeve(m,[(.137,.015,.009,0,.134),(.149,.024,.023,0,.142),(.16,.019,.022,0,.144),
                (.201,.012,.015,0,.124),(.223,.019,.011,0,.118)],mat,n=8)
            m.tube([(-.04,.12,.125),(-.018,.124,.138),(0,.121,.144),(.017,.124,.138),
                    (.038,.12,.125)],[.002,.006,.005,.006,.002],mat,n=6)
            ellipsoid(m,(0,.111,.132),(.031,.008,.011),mat,n=9)
            for s in (-1,1):
                with m.at(sc=[s,1,1]):
                    ellipsoid(m,(.099,.164,-.006),(.019,.037,.021),mat,n=10)
                    m.tube([(.013,.208,.127),(.047,.221,.124),(.069,.216,.109),(.093,.203,.085)],
                           [.009,.012,.011,.003],mat,n=7)
                    m.tube([(.018,.186,.125),(.042,.192,.126),(.068,.187,.11)],
                           [.005,.007,.004],mat,n=7)
                    m.tube([(.018,.185,.125),(.042,.18,.121),(.068,.187,.11)],
                           [.002,.004,.004],mat,n=6)
                    if mask==L0:
                        ellipsoid(m,(.042,.185,.12),(.009,.008,.007),'iron',n=8)
                        for j in range(5):
                            p=.102-.021*j
                            m.tube([(p,.277-.006*j,.077),(.105-.019*j,.312+.007*j,.026),
                                (.123-.017*j,.296+.011*j,-.061),(.113-.018*j,.218,-.124),
                                (.096-.015*j,.079,-.132),(.119-.008*j,-.029,-.15)],
                                [.008,.022,.027,.022,.025,.008],mat,n=7)
                        m.tube([(.105,.154,-.006),(.117,.18,-.003),(.119,.188,-.018),
                               (.107,.162,-.018)],.005,mat,n=6)
    with m.lod(L0):
        for j in range(6):
            m.tube([(-.106+.006*j,.241+.007*j,.059),(-.063,.296+.006*j,.091-.004*j),
                (.011,.305+.01*j,.091-.009*j),(.077,.288+.006*j,.076-.001*j),
                (.113,.246,.059)],[.003,.012,.017,.013,.005],mat,n=7)


def bust():
    m=Site('busto_plinto',dist=(16,56))
    with m.facing():
        with m.solid('concrete'):
            m.box(-.425,.425,-.12,.972,-.625,.625,'plaster#e3e2dd',bevel=.018)
            m.box(-.426,.426,.972,1,-.626,.626,'stone_white',bevel=.005)
        plaque(m,(0,.56,.639),.356,.241,PATINA,BRASS)
        m.cyl(0,0,.212,1,1.046,PATINA,n=12,r1=.192)
        sleeve(m,[(1.033,.19,.162,0,0),(1.122,.276,.136,0,.005),
            (1.223,.31,.144,0,-.01),(1.262,.271,.126,0,-.009),
            (1.329,.115,.105,0,-.006),(1.353,.087,.078,0,-.003)],PATINA,n=16)
        with m.at(0,1.332,-.005,yaw=-.26,pitch=.053):
            portrait(m)
        with m.lod(MID):
            for s in (-1,1):
                with m.at(sc=[s,1,1]):
                    m.tube([(.082,1.331,-.052),(.083,1.337,.067),(.054,1.238,.138),
                        (0,1.133,.145)],[.021,.023,.016,.006],PATINA,n=7)
                    m.tube([(.082,1.324,.053),(.141,1.255,.11),(.074,1.161,.14),
                        (.036,1.092,.146)],[.015,.031,.011,.002],PATINA,n=6)
            for y in [1.109,1.058]:
                ellipsoid(m,(0,y,.154),(.009,.009,.005),'bronze',n=8)
        m.wbox(-.165,.165,1,1.646,-.123,.147,'metal')
    return m.finish(types=MONUMENTS,pad=.98)


def stepped():
    m=Site('piedra_escalonada',dist=(17,61))
    with m.facing(), m.solid('stone'):
        for j,b in enumerate([.675,.475,.30]):
            with m.tint((.83,.744,.66)):
                m.box(-b,b,(-.16 if not j else .30*j),.30*(j+1),-b,b,'granite',bevel=.018)
        with m.at(yaw=PI/2):
            m.prism([(-.184,.90),(.184,.90),(.184,1.075),(-.184,.958)],-.234,.234,'granite')
        plaque(m,(0,1.029,0),.45,.35,SLATE,'marble_white',n=6,pitch=-1.266)
    q=trace('domodossola')['objects'][123]
    with m.at(q['x']-m.x,surface(q['x'],q['z'])-m.y,q['z']-m.z,yaw=q['yaw']):
        with m.solid('stone'), m.tint((.62,.46,.355)):
            m.box(-.45,.45,-.156,.464,-.35,.35,'granite',bevel=.012)
            m.box(-.448,.448,.465,.5,-.35,.35,'stone_slab',bevel=.008)
    m.replace(Point(q['x'],q['z']).buffer(.52),MONUMENTS)
    return m.finish(types=MONUMENTS,pad=.91)


def dragon():
    m=Site('granite_dragon',dist=(19,66))
    stone='granite'; green='metal_paint#315144'
    with m.facing():
        with m.solid('stone'):
            m.box(-.454,.454,-.19,.112,-1.247,1.226,'concrete_smooth#436c52',bevel=.024)
            m.box(-.465,.465,.108,.147,-1.26,1.25,green,bevel=.009)
        m.wbox(-.254,.254,.14,.648,-1.017,.697,'stone')
        m.wbox(-.198,.198,.47,1.264,.524,1.02,'stone')
        # Serpentine spine gently coils across the plinth, lifting at the neck.
        def spine(t):
            return np.array([.167*math.sin((t+.15)*PI*4),
                  .323+.124*math.sin((t-.151)*PI*5.13)+.104*(1-t)**8+.79*t**8,
                  -1.231+t*1.99])
        def radius(t):
            return .024+.159*(1-(1-t)**8)
        for mask,steps,n in [(L0,58,16),(L1,34,10),(L2,18,6)]:
            t=np.linspace(0.,1.,steps)
            with m.lod(mask):
                m.tube([spine(u) for u in t],radius(t),stone,n=n)
                if mask==L2:
                    continue
                for u in np.linspace(.07,.975,21):
                    p=spine(u); s=radius(u)
                    d=unit(spine(u+.001)-spine(u-.001))
                    across=unit(np.cross([0,1,0],d))
                    normal=np.cross(d,across)
                    m.tube([p+normal*s*.71,p+normal*s*1.17,p+normal*s*1.58-d*.065],
                       [.33*s,.22*s,.006],stone,n=7)
            # Crescent tiles roll over the spine in staggered bands.
            if mask==L0:
                with m.lod(mask):
                    for j,u in enumerate(np.linspace(.105,.962,29)):
                        p=spine(u); s=radius(u)
                        d=unit(spine(u+.001)-spine(u-.001))
                        across=unit(np.cross([0,1,0],d)); normal=np.cross(d,across)
                        for a in np.r_[-1.96:-.21:.45,.23:2.06:.45]+.096*(j%2):
                            v=normal*math.cos(a)+across*math.sin(a)
                            b=unit(np.cross(d,v))
                            q=p+v*s*.985
                            m.tube([q-b*.039+d*.021,q-b*.028-d*.012+v*.007,q-d*.041+v*.01,
                                    q+b*.029-d*.017+v*.008,q+b*.037+d*.019],
                                   [.004,.01,.012,.011,.004],stone,n=4)
        # Hind legs and splayed claw tips, forefeet leaning on the plinth.
        for u in [.221,.717]:
            for s in (-1,1):
                a=spine(u); p=[.31*s,.22,a[2]+.081]
                m.tube([a,[.24*s,.375,a[2]-.107],[.277*s,.254,a[2]-.01],p],
                       [.079,.092,.066,.068],stone,n=8)
                with m.lod(MID):
                    for j in (-1,0,1):
                        m.tube([p,[p[0]+j*.04,.207,p[2]+.078],[p[0]+j*.062,.151,p[2]+.12]],
                               [.032,.029,.009],stone,n=6)
        with m.at(.139,1.122,.769,yaw=-.18,pitch=-.13):
            # Hollow mouth, ridged snout and separate jaw; replace the whisker
            # curls with sweeping, shell-like cheek fins on this original figure.
            ellipsoid(m,(0,0,-.018),(.204,.223,.221),stone,n=14)
            ellipsoid(m,(0,.025,.153),(.145,.104,.226),stone,n=14)
            ellipsoid(m,(0,.021,.365),(.16,.113,.116),stone,n=14)
            m.tube([(0,-.094,.019),(0,-.204,.142),(0,-.247,.294),(0,-.236,.389)],
                   [.123,.094,.069,.058],stone,n=12)
            with m.lod(MID):
                ellipsoid(m,(0,-.102,.099),(.122,.083,.081),SLATE,n=12)
                m.tube([(0,-.149,.13),(0,-.17,.206),(0,-.182,.341)],[.06,.04,.015],SLATE,n=8)
            for s in (-1,1):
                with m.at(sc=(s,1,1)):
                    m.tube([(.121,.121,-.035),(.183,.265,-.128),(.218,.354,-.224),
                            (.203,.412,-.263)],[.062,.044,.026,.006],stone,n=8)
                    with m.lod(MID):
                        m.tube([(.179,.248,-.123),(.252,.282,-.136),(.279,.334,-.206)],
                               [.03,.022,.004],stone,n=7)
                        ellipsoid(m,(.157,.077,.136),(.053,.057,.055),'bronze',n=10)
                        with m.at(.184,.083,.168,yaw=.597):
                            ellipsoid(m,(0,0,.007),(.009,.034,.01),'iron',n=7)
                        m.tube([(.072,.113,.245),(.148,.144,.171),(.203,.137,.078),
                             (.25,.126,-.061)],[.023,.043,.033,.005],stone,n=8)
                        ellipsoid(m,(.073,.101,.426),(.029,.021,.024),SLATE,n=8)
                        m.tube([(.11,-.035,.333),(.111,-.09,.329),(.112,-.138,.307)],
                               [.026,.017,.002],stone,n=7)
                        m.tube([(.084,-.196,.372),(.09,-.122,.377)],[.018,.004],stone,n=7)
                        for j in range(4):
                            m.tube([(.153,.023-j*.051,.094),(.226,.042-j*.049,-.027),
                                   (.258,.082-j*.071,-.185),(.241,.128-j*.077,-.282)],
                                   [.043,.047,.034,.003],stone,n=8)
                    with m.lod(L0):
                        m.tube([(.094,-.019,.432),(.16,.002,.436),(.249,-.015,.358),
                           (.311,-.043,.225),(.311,-.006,.118),(.27,.022,.138)],
                           [.013,.016,.015,.014,.012,.005],stone,n=7)
                        for j in range(3):
                            m.tube([(.102,-.026,.265-.038*j),(.101,-.099,.257-.038*j)],
                                   [.014,.002],stone,n=6)
    q=(-1571.3,70.15)
    x,z=m.xz(q)
    with m.at(x,m.grade(x,z),z,yaw=2.9):
        post(m,0,0,0,1.376,.041,green)
        m.box(-.225,.225,1,1.60,-.038,.038,'wood_paint#723626',bevel=.009)
        m.panel((-.197,1.027,.197,1.57),'paper',.04)
        m.label((0,1.296,.041),.385,.534,'dragon')
    m.replace(Point(*q).buffer(.41),('sign_info','sign_board','sign_park'))
    m.counts.update(spines=21,scales=29*9)
    return m.finish(types=MONUMENTS,pad=1.44)

def books():
    m=Site('book_monument',dist=(22,73))
    with m.facing():
        with m.solid('concrete'):
            m.box(-1.60,1.60,-.224,.30,-1.675,1.675,CREAM,bevel=.025)
        m.box(-1.427,1.427,.293,.313,-1.513,1.513,'concrete_smooth#a0929e',bevel=.014)
        for k in (-1,1):
            with m.at(0,.313,.70*k):
                m.box(-.168,.168,0,.798,-.186,.207,'concrete_smooth#819488',bevel=.046)
                for side in (-1,1):
                    # Curl from the spine towards the outside edge of a page.
                    with m.at(sc=[side,1,1]):
                        def surface_page(u,v):
                            y=.087+v*(.885+.107*np.sin(PI*u*.917)+.027*u)
                            return [.037+u*.986,y,.102-.153*np.sin(u*PI)+.096*u-.136*v]
                        for mask,div in [(L0,17),(L1,9),(L2,4)]:
                            with m.lod(mask):
                                g=np.array([[surface_page(u,v) for u in np.linspace(0,1,div)]
                                            for v in [0,1]])
                                r=g-[0.,0.,.138]
                                m.loft(g,'marble_white')
                                m.loft(r,'stone_white',flip=True)
                                m.loft([g[1],r[1]],'marble_white')
                                m.loft([g[0],r[0]],'stone_white',flip=True)
                                m.loft([g[:,-1],r[:,-1]],'stone_white',flip=True)
                                m.loft([g[:,0],r[:,0]],'stone_white')
                        # Bas-relief lines, a few uneven endings and decorative
                        # grooves around the edge of each white cement leaf.
                        with m.lod(MID):
                            for j in range(6):
                                b=[.72,.84,.76,.83,.88,.57][j]
                                v=.743-.095*j-.025*side
                                g=np.array([surface_page(u,v) for u in np.linspace(.132,b,11)])
                                m.tube(g,.008,'concrete_smooth#b7b9aa',n=5)
                            for off in (.038,.093):
                                g=np.array([surface_page(u,1) for u in np.linspace(.052,.995,17)])
                                m.tube(g-[0,0,off],.005,'concrete_smooth#b7b9aa',n=5)
                        with m.solid('concrete'):
                            m.box(.083,.953,.01,.147,-.17,.156,CREAM,bevel=.018)
                        m.wbox(.02,1.022,.117,1.022,-.25,.073,'concrete')
                m.cyl(0,0,.071,.713,.974,'concrete_smooth#92aa99',n=12)
    slab=footprint(m.x,m.z,3.20,3.35,m.yaw)
    m.border(slab)
    m.replace(slab,PLANTS)
    border=polygon(trace('faro_grau')['plants'][215]).difference(slab)
    bed(m,border.difference(slab.buffer(.354,join_style='mitre')),.241,'637527')
    bed(m,border.intersection(slab.buffer(.354,join_style='mitre')),.207,'8d4836')
    m.counts['leaves']=4
    m.replace(border.buffer(.211),MONUMENTS)
    return m.finish(types=MONUMENTS,pad=2.2)


def mariner():
    """A mariner with a star of rising, copper-coloured sails, facing the ocean."""
    from base import globe
    m=Site('grau_monument',dist=(22,81))
    with m.facing():
        with m.solid('stone'):
            m.cyl(0,0,.684,-.16,.151,'granite',n=30,bevel=.024)
            m.cyl(0,0,.49,.149,.261,SLATE,n=16,bevel=.019)
        m.cyl(0,0,.42,.253,.317,IRON,n=14,r1=.389)
        for j in range(7):
            with m.at(yaw=j*TAU/7):
                # Hammered sails retain their curves in silhouette from all directions.
                h=[.91,1.324,1.886,2.107,1.71,1.27,.912][j]
                for mask,num in [(MID,9),(L2,4)]:
                    with m.lod(mask):
                        g=[]
                        for t in np.linspace(0,1,num):
                            w=.702*(1-.925*t)
                            g.append([[.163*math.sin(u*PI)*(1-.565*t)+.042*t,
                                       .215+t*h-.09*u*(1-t)+.221*(1-t)*math.sin(u*PI),
                                       .047+u*w+.18*t] for u in np.linspace(0,1,7)])
                        g=np.array(g); r=g-[.041,0,0]
                        m.loft(g,IRON,flip=True)
                        m.loft(r,IRON)
                        m.loft([g[:,-1],r[:,-1]],IRON)
                        m.loft([g[0],r[0]],IRON,flip=True)
                        m.loft([g[-1],r[-1]],IRON)
                        if mask==MID:
                            m.tube(g[:,-1],.012,'bronze',n=6)
                            m.tube(g[:,3]+[.008,0,0],.009,IRON,n=5)
        # The helmsman looks northwest over the shorter tips of the sails.
        with m.at(0,0,.026,yaw=.61):
            sleeve(m,[(.40,.164,.138,0,0),(.96,.215,.159,0,.013),
                    (1.286,.227,.176,0,.001),(1.513,.241,.173,0,.009),
                    (1.876,.336,.189,0,.024),(1.984,.317,.165,0,.003),
                    (2.09,.125,.118,0,.001),(2.137,.084,.08,0,0)],IRON,n=16)
            with m.at(0,2.102,.018,yaw=.22,sc=1.11):
                portrait(m,IRON)
            for s in (-1,1):
                with m.at(sc=[s,1,1]):
                    m.tube([(.231,1.917,0),(.344,1.87,.027),(.349,1.596,.128),
                        (.227,1.609,.367),(.162,1.668,.401)],
                        [.112,.081,.075,.061,.047],IRON,n=9)
                    ellipsoid(m,(.164,1.682,.406),(.064,.061,.073),IRON,n=10)
                    with m.lod(MID):
                        m.tube([(.098,2.104,.031),(.199,1.984,.142),(.062,1.758,.192),
                            (.041,1.495,.19)],[.023,.051,.019,.002],IRON,n=7)
                        for k in range(5):
                            ellipsoid(m,(.073,1.717-k*.076,.178),(.014,.016,.013),'bronze',n=6)
                        for j in range(4):
                            y=1.648+.017*j
                            m.tube([(.203,y,.435),(.187,y,.469),(.146,y,.47)],
                                   [.009,.011,.008],IRON,n=6)
            rim=circle(22,.254,center=(0,1.475))
            loop(m,[(x,y,.431) for x,y in rim],.021,'bronze',n=8)
            for x,y in rim[::3]:
                m.tube([(x,y,.431),(0,1.475,.431)],.009,'bronze',n=6)
        m.wbox(-.358,.358,.25,2.21,-.326,.374,'metal')
    objects=trace('faro_grau')['objects']
    for i in (661,662,669,670):
        q=objects[i]
        x,z=m.xz((q['x'],q['z']))
        if i<669:
            globe(m,x,z,3.2)
            m.replace(Point(q['x'],q['z']).buffer(.67),LIGHTS)
            continue
        w,d=q['l']/2,q['w']/2
        with m.at(x,m.grade(x,z),z,yaw=q['yaw']),m.solid('concrete'):
            m.box(-w,w,-.127,q['h'],-d,d,'marble_white',bevel=.015)
        m.replace(Point(q['x'],q['z']).buffer(.48),MONUMENTS+('bench',))
    m.counts.update(sails=7,globes=2)
    return m.finish(types=MONUMENTS,pad=4.16)


def moon():
    m=Site('viewpoint_ring_reiche',dist=(18,54))
    n=round(TAU*1.38/.25)
    for j in range(n):
        a=j*TAU/n
        with m.at(yaw=a):
            h=m.ground_at(0,1.38)
            g=[(-.106,h-.057,1.38)]
            for t in np.linspace(-PI/2,PI/2,9):
                g.append((.106*math.sin(t),h+.38+.106*math.cos(t),1.38))
            g.append((.106,h-.057,1.38))
            with m.lod(MID):
                m.tube(g,.014,'iron',n=6)
            with m.lod(L2):
                m.tube(g[::2],.015,'iron',n=3)
            with m.at(0,h,1.38):
                m.wbox(-.124,.124,-.03,.476,-.03,.03,'metal')
    with m.lod(MID):
        for y in (.079,.321):
            loop(m,[(x,m.grade(x,z)+y,z) for x,z in circle(n,1.374)],.012,'iron',n=6)
    with m.at(.05,0,-.15,yaw=.55):
        with m.solid('stone'):
            frustum(m,-.12,.363,.725,.59,.562,.389,'granite',True)
        with m.at(0,.474,0,pitch=.77):
            oval=Polygon(circle(38)*[.5,.375])
            crescent=Point(-.022,.026).buffer(.284).difference(Point(.061,.153).buffer(.215))
            m.extrude(oval.difference(crescent),-.135,.163,'granite',bevel=.009)
            m.extrude(crescent,-.132,.104,SLATE)
            m.wbox(-.452,.452,-.13,.161,-.325,.325,'stone')
        m.cyl(-.264,-.31,.073,m.ground_at(-.264,-.31)-.036,.132,'marble_white',n=14)
    m.counts['hoops']=n
    return m.finish(types=MONUMENTS+('hoop','rail','fence_park','post_park'),pad=1.59)


def build():
    for make in (pyramid,obelisk,bust,stepped,dragon,books,mariner,moon):
        yield make()
