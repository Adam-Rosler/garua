"""Reiche's paired play towers. No downloaded shapes, decoration or brands."""
import math
import numpy as np
from shapely.ops import unary_union

from base import (
    Site, TAU, PI, L0, L1, L2, MID, trace, circle, post, ellipsoid, footprint, unit, along,
    PLANTS, STEEL,
)
import mats

# Satin moulded plastic has a broader highlight than the lacquered steel.
for key,col in {'sea':'39aaa8','cherry':'c44731','orange':'ef7731','sky':'7eb8d8',
                'blue':'2a65b9','sun':'f2c346','navy':'214568'}.items():
    name='park_'+key
    mats.EXTRA[name]=dict(mats.R(base=mats.hexlin(col),rough=.411,metal=0,cc=.165,
                                  surface='plastic'),name=name)
SEA='park_sea'; CHERRY='park_cherry'; ORANGE='park_orange'; SKY='park_sky'
BLUE='park_blue'; SUN='park_sun'; NAVY='park_navy'
FRAME='metal_paint#913b30'
TEAL='metal_paint#276c75'


def tower(m,p,h,roof):
    with m.at(*[p[0],0,p[1]],yaw=.8):
        with m.solid('metal'):
            m.box(-.602,.602,h-.092,h,-.593,.593,CHERRY,bevel=.017)
        for x in (-.535,.535):
            for z in (-.534,.534):
                y=3.04 if roof else 2.21
                post(m,x,z,m.ground_at(x,z),y,.042,FRAME)
                if not roof:
                    ellipsoid(m,(x,y,z),(.061,.065,.061),SUN,n=8)
        # Keep the entrances to the bridge and the slides open.
        z=-.537 if roof else .537
        m.tube([(-.532,h+.672,z),(.532,h+.672,z)],.037,SEA,n=9)
        for x in np.linspace(-.411,.411,7):
            m.cyl(x,z,.015,h,h+.672,TEAL,n=6)
        m.wbox(-.53,.53,h,h+.666,z-.025,z+.025,'metal')
        if not roof:
            return
        # Two slopes with a projecting ridge and regularly spaced moulded ribs.
        for j in (-1,1):
            with m.at(0,0,0,sc=[1,1,j]):
                with m.at(0,3.268,.293,pitch=.564):
                    m.box(-.682,.682,-.052,.052,-.359,.351,SEA,bevel=.034)
                    with m.lod(MID):
                        for x in np.linspace(-.64,.64,9):
                            m.tube([(x,.048,-.325),(x,.048,.321)],.016,SEA,n=7)
        m.tube([(-.692,3.447,0),(.692,3.447,0)],.053,SEA,n=10)
        for x in (-.572,.572):
            m.tube([(x,3.028,-.532),(x,3.416,0),(x,3.027,.532)],.044,TEAL,n=8)
        m.wbox(-.666,.666,3.035,3.26,-.568,.568,'plastic')
        # A shallow ladder with rounded handles extending above the platform.
        with m.at(-.537,0,0,yaw=-PI/2):
            for x in (-.342,.342):
                g=m.ground_at(x,.79)
                with m.solid('metal'):
                    m.tube([(x,g,.812),(x,h,.063),(x,h+.486,.034),(x,h+.647,-.036),
                         (x,h+.678,-.183)],.024,FRAME,n=7,solid=True)
            for j in range(1,7):
                f=j/7
                m.tube([(-.336,h*f,.812-.745*f),(.336,h*f,.812-.745*f)],.026,
                    SUN if j%2 else SEA,n=8)
            # Continuous walk liner between the rungs.
            with m.lod(0), m.solid('metal'):
                m.loft([[(-.34,.011,.804),(.34,.011,.804)],
                        [(-.34,h,.034),(.34,h,.034)]],FRAME,solid=True,
                        keep=np.array([[True]]))


def bridge(m,a,b):
    ori=along(a,b)
    d=math.dist(a,b)
    y=lambda t:1.469-.123*t-.188*math.sin(PI*t)
    length=d-1.069
    with m.at(a[0],0,a[1],yaw=ori),m.at(0,0,.541):
        n=10
        for j in range(n):
            t=(j+.5)/n
            with m.at(0,y(t)-.037,t*length,pitch=math.atan2(y(j/n)-y((j+1)/n),length/n)):
                m.box(-.456,.456,-.032,.036,-length/n*.472,length/n*.472,
                      [SUN,CHERRY,SEA,CHERRY][j%4],bevel=.011)
        with m.solid('metal'):
            m.loft([[(x,y(t)-.067,t*length) for x in (-.436,.436)] for t in np.linspace(0,1,8)],
                   FRAME,flip=True,solid=True)
        for x in (-.436,.436):
            for dh,thickness in ((-.048,.035),(.621,.028)):
                path=[(x,y(t)+dh,t*length) for t in np.linspace(0,1,10)]
                with m.solid('metal'):
                    m.tube(path,thickness,FRAME,n=8,solid=dh>0)
            for t in np.linspace(.059,.941,9):
                m.cyl(x,t*length,.015,y(t),y(t)+.628,TEAL,n=6)
                with m.lod(L0):
                    ellipsoid(m,(x,y(t)+.62,t*length),(.028,.032,.027),SUN,n=7)


def chute(m,path,width,mat):
    """Thick moulded open slide, curled rim along both sides and a continuous walk liner."""
    p=np.array(path)
    left=unit(np.gradient(p[:,[0,2]],axis=0))[:,::-1]*[1,-1]
    left=np.column_stack([left[:,0],np.zeros(len(p)),left[:,1]])
    v=np.array([0,1,0])
    rolled=np.array([[-1.11,.168],[-1.069,.217],[-.953,.224],[-.878,.201],
        [-.859,.066],[-.733,.016],[-.499,.002],[.51,.002],[.733,.016],[.859,.066],
        [.878,.201],[.953,.224],[1.069,.217],[1.11,.168],[1.06,.035],[.90,-.047],
        [.61,-.066],[-.61,-.066],[-.90,-.047],[-1.06,.035],[-1.11,.168]])
    for mask,verts,s in [(MID,rolled,1),(L2,rolled[[0,3,5,8,10,13,15,18,20]],3)]:
        r=np.unique(np.r_[np.arange(0,len(p),s),len(p)-1])
        g=p[r,None]+left[r,None]*verts[None,:,0,None]*width+v*verts[None,:,1,None]
        with m.lod(mask):
            m.loft(g,mat,flip=True,cu=True)
            for j in (0,-1):
                # Close the reinforced return at the entry and the foot.
                tangent=np.cross(left[r[j]],v)
                with m.at(*p[r[j]],yaw=math.atan2(tangent[0],tangent[2])):
                    m.panel(verts[:-1]*[width,1.],mat,back=j==0)
    with m.lod(L0):
        for sign in (-1,1):
            m.tube(p+left*sign*width+v*.219,.012,mat,n=6)
    g=np.array([p-left*width,p+left*width])
    k=np.arange(len(p)-1); n=len(p)
    tri=np.concatenate([np.stack([k,k+1,k+n],1),np.stack([k+1,k+1+n,k+n],1)])
    m.wtri(g.reshape(-1,3),tri,'plastic')
    for i in (int(n*.52),n-3):
        x,y,z=p[i]
        post(m,x,z,m.ground_at(x,z),y-.046,.042,TEAL,solid=False)


def pipe(m,a):
    # The registered photo and the marked midpoint both place the exit NE
    # of the tower. Its compass direction in the prose was reversed.
    with m.at(a[0],0,a[1],yaw=2.398),m.at(0,0,.539):
        for mask,n,steps in [(L0,20,18),(L1,14,10),(L2,8,6)]:
            with m.lod(mask):
                t=np.linspace(0,1,steps)
                y=1.794-1.225*(.5-.5*np.cos(t*PI))
                z=2.662*t
                for r,flip in ((.347,False),(.312,True)):
                    ang=np.linspace(0,TAU,n+1)
                    g=np.stack([np.stack((r*np.cos(ang),v+r*np.sin(ang),np.full(len(ang),w)),1)
                                for v,w in zip(y,z)])
                    m.loft(g,BLUE,flip=flip,cu=True)
                    if not flip:outer=g
                    else:
                        m.loft([outer[0],g[0]],BLUE,flip=True,cu=True)
                        m.loft([outer[-1],g[-1]],BLUE,cu=True)
                if mask==L1:
                    path=np.column_stack([np.zeros_like(t),y-.31,z])
                    with m.lod(0), m.solid('plastic'):
                        m.tube(path+[0,.31,0],.281,BLUE,n=6,solid=True)
        with m.lod(MID):
            for t in [0,.28,.72,1.]:
                y=1.794-1.225*(.5-.5*math.cos(t*PI))
                with m.at(0,y,t*2.662,pitch=PI/2):
                    loop_path=[(x,0,z) for x,z in circle(16,.349)]
                    m.tube(loop_path,.028,NAVY if t<.99 else BLUE,n=7,closed=True)
                    with m.lod(L0):
                        for x,z in circle(8,.356):
                            m.cyl(x,z,.014,-.037,.038,STEEL,n=6)
        post(m,0,2.394,m.ground_at(0,2.394),.267,.057,FRAME)


def palm(m):
    x,z=m.xz((-2194.8,-679.8))
    post(m,x,z,m.grade(x,z),3.217,.063,TEAL)
    with m.at(x,3.205,z):
        for j in range(7):
            with m.at(yaw=TAU*j/7,pitch=.04*(j%3)):
                q=np.linspace(0,1,8)
                center=np.column_stack([0*q,.153*np.sin(q*PI)-.107*q*q,.81*q])
                radii=.143*np.sin(.107+q*2.99)**.57
                leaf=np.stack([center+np.column_stack((s*radii,-.065*abs(s)*np.sin(PI*q),q*0))
                               for s in (-1,0,1)],1)
                m.loft(leaf,SEA,flip=True)
                m.loft(leaf-[0,.023,0],SEA)
                for i in (0,-1):
                    m.loft([leaf[:,i],leaf[:,i]-[0,.023,0]],SEA,flip=i==0)
                with m.lod(MID):
                    m.tube(center,.014,SEA,n=6)
        ellipsoid(m,(0,.071,0),(.103,.132,.109),SEA,n=12)
        for a,b in circle(3,.101):
            ellipsoid(m,(a,-.058,b),(.061,.076,.061),SUN,n=8)


def playground():
    m=Site('playset_reiche',dist=(28,79))
    a=m.xz((-2197.2,-683.3))
    b=m.xz((-2195.2,-681.0))
    tower(m,a,1.469,True)
    tower(m,b,1.346,False)
    bridge(m,a,b)
    pipe(m,a)
    u=np.linspace(0.,1.,19)
    y=1.34-1.105*(.5-.5*np.cos(u*PI))
    for x in [-.238,.238]:
        with m.at(*at(b),yaw=-.686):
            chute(m,np.column_stack((0*u+x,y,.507+u*1.734)),.213,SKY)
    q=np.linspace(0.,1.,32)
    angle=-PI*.452-PI*q*.911
    path=np.column_stack((1.91+.988*np.sin(angle),1.35-1.129*(.5-.5*np.cos(q*PI)),
                          1.117+.907*np.cos(angle)))
    chute(m,path,.284,ORANGE)
    with m.at(*at(b),yaw=.8):
        m.box(-.11,.793,1.262,1.344,.01,.832,CHERRY,bevel=.037)
        m.wbox(-.11,.793,1.262,1.344,.01,.832,'plastic')
        for x in (-.27,.27):
            m.tube([(x,1.33,.5),(x,1.94,.55),(x,1.94,.69),(x,1.36,.75)],.024,FRAME,n=8)
    # Short arched climbing bars beside the palm shade.
    x,z=m.xz((-2193.9,-680.))
    with m.at(x,0,z,yaw=.8):
        p=np.linspace(-PI*.35,PI*.49,12)
        curve=np.column_stack((.89+.841*np.cos(p),.71*np.sin(p)))
        for s in (-1,1):
            path=np.column_stack((0*p+s*.373,curve))
            with m.solid('metal'):
                m.tube(np.vstack(([s*.373,-.163,curve[0,1]],path,[s*.373,-.163,curve[-1,1]])),
                     .036,BLUE,n=8,solid=True)
        for y,z in curve[::2]:
            m.tube([(-.38,y,z),(.38,y,z)],.025,BLUE,n=7)
    palm(m)
    objects=[o for o in trace('reiche')['objects']
             if o['kind'].startswith('playground_') and math.dist((o['x'],o['z']),(m.x,m.z))<4.5]
    outline=unary_union([footprint(o['x'],o['z'],o['l'],o['w'],o['yaw']) for o in objects])
    m.border(outline)
    m.replace(outline.convex_hull.buffer(.773),('playground','slide','play_set','climber','playset')+PLANTS)
    # The coarse prop set also places a tower slide and climber south of
    # the measured ones. Retain the separate roundabout and spring toy.
    m.replace(outline.convex_hull.buffer(2.67),('playground_slide','playground_climber','playground_tower','playground_shade'))
    m.counts.update(towers=2,slides=4,palmLeaves=7)
    return m.finish()


def at(point):
    return point[0],0,point[1]
