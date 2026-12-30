"""Continuous coastal edges, street furniture and night lighting."""
import math
import numpy as np
from shapely import LineString, Point, Polygon

from base import (
    Site, WANTED, TAU, PI, L0, L1, L2, MID, trace, circle, sleeve, post, loop, globe, ellipsoid,
    footprint, at_height, unit, polygon, beads, beam, surface, along, TREES, LIGHTS, METAL,
    STEEL, DARK, CREAM, WHITE,
)
from monuments import ground_spot


def edge_samples(line,spacing):
    distances=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.array(line.coords),axis=0),axis=1))]
    u=np.unique(np.r_[distances,np.linspace(0,line.length,round(line.length/spacing)+1)])
    u=u[np.r_[np.diff(u)>.015,True]]
    p=np.array([line.interpolate(t).coords[0] for t in u])
    d=unit(np.diff(p,axis=0))
    out=unit(np.vstack([d[:1],d[:-1]+d[1:],d[-1:]]))[:,::-1]*[-1,1]
    # A miter measured from the centre line, including the abrupt turn into the lane.
    out=out/np.einsum('ij,ij->i',out,np.vstack([d,d[-1:]])[:,::-1]*[-1,1])[:,None]
    return p,out,u


def masonry(m,p,out,u,y,width,h,coping,stone,depth,far=False):
    # Continuous UV coordinates through every corner. The soiled plinth band
    # is dark at the foot, with a little salt wash under the light-coloured cap.
    uv=u*2.8/(12*.24) if stone=='w:brick_red' else u
    for s in (-1,1):
        local=p+out*(s*width/2)
        rows=[];tex=[];c=[]
        for g,v in [(-depth,.51),(.06,.636),(.31,1.),(h,.932)]:
            if far and 0<g<h: continue
            rows.append(np.column_stack((local[:,0],y+g,local[:,1])))
            tex.append(np.stack((uv,np.full_like(u,-g)),1))
            shade=v*(.899+.095*np.sin(u*1.09+g))
            c.append(np.stack([shade+.031,shade,shade-.022],1))
        m.loft(rows,stone,flip=s<0,uv=tex,c=np.array(c))
    # Concrete cap projecting beyond the brickwork. End faces are below the piers.
    def row(v,t):
        a=p+out*v
        return np.column_stack((a[:,0],y+t,a[:,1]))
    a,b=h-.009,h+.05
    v=coping*.5
    for j,(q,r) in enumerate([((width*.46,a),(v,a)),((v,a),(v,b)),((v,b),(-v,b)),
                             ((-v,b),(-v,a)),((-v,a),(-width*.46,a))]):
        if far and j in (0,4):continue
        m.loft([row(*q),row(*r)],CREAM)
    if not far:
        for j in (0,-1):
            dir_=out[j]
            a0=p[j]-dir_*width*.5
            a1=p[j]+dir_*width*.5
            g=np.array([[at_height(q,y[j]+dy) for q in (a0,a1)] for dy in (-depth,h)])
            m.loft(g,stone,flip=j==-1)
        for s in (-1,1):
            G=[row(s*width*.5,-depth),row(s*width*.5,h+.05)]
            k=np.arange(len(u)-1); n=len(u)
            f=np.concatenate((np.stack((k,k+1,k+1+n),1),np.stack((k,k+1+n,k+n),1)))
            m.wtri(np.vstack(G),f if s==1 else f[:,::-1],'stone')
        m.wtri(np.vstack((row(width*.5,h+.05),row(-width*.5,h+.05))),f,'stone')


def malecon():
    edge=trace('domodossola')['edges'][0]
    line=LineString(edge['pts'])
    p,out,u=edge_samples(line,1.08)
    # Landward probe keeps the masonry at the height of the walk, including
    # where the adjacent cliff drops by a metre within a single span.
    h0=surface(*(p-out*.32).T)
    wall=surface(*p.T)
    y=np.maximum(.25*np.convolve(np.pad(h0,1,mode='edge'),[1,2,1],mode='valid'),wall-.801)
    pier=beads(None,line,edge['gap'],end=True)
    us=np.linspace(0,line.length,len(pier))
    groups=math.ceil(line.length/34.)
    limits=np.round(np.linspace(0,len(u)-1,groups+1)).astype(int)
    for k,(i,j) in enumerate(zip(limits,limits[1:])):
        name='parapeto_ladrillo_malecon'
        center=p[(i+j)//2]
        idx=np.argmin([math.dist(center,q[:2]) for q in WANTED[name]['where']])
        m=Site(name,int(idx),center=center,height=y[(i+j)//2],suffix=f'_{k}',dist=(28,97))
        top=j+1
        def section(points,far):
            masonry(m,m.xz(p[points]),out[points],u[points],y[points]-m.y,.171,.825,.214,
                    'w:brick_red',1.76,far=far)
        with m.lod(MID):
            section(np.arange(i,top),False)
        with m.lod(L2):
            section(np.unique(np.r_[np.arange(i,j,3),j]),True)
        count=0
        for t,q in zip(us,pier):
            if t<u[i] or (t>=u[j] and k<groups-1): continue
            v=np.argmin(np.abs(u-t))
            x,z=m.xz(q+.201*out[v])
            with m.at(x,np.interp(t,u,y)-m.y,z,yaw=math.atan2(*out[v])):
                with m.solid('stone'):
                    m.box(-.151,.151,-1.65,.825,-.151,.151,'w:brick_red')
                    m.box(-.164,.164,.821,.874,-.165,.165,CREAM,bevel=.005)
                with m.lod(L0):
                    for side in (-1,1):
                        with m.at(yaw=side*PI/2):
                            m.panel((-.149,-.108,.149,.113),'w:brick_red',.152,c=(.61,.592,.535))
            count+=1
        border=LineString(p[i:top])
        m.border(border.buffer(.10,cap_style='flat'))
        m.replace(border.buffer(.35),('brick_wall','parapet','wall_low','wall_brick','low_wall'))
        m.replace(border.buffer(.121),TREES+('shrub_a','shrub_b'))
        m.counts.update(piers=count,length=round(border.length,3),nominalHeight=.87)
        yield m.finish()


def ribbon(m,x,y,z):
    with m.at(x,y,z):
        path=[]
        for t in np.linspace(-2.20,2.20,13):
            path.append([.027*math.sin(1.875*t),.035*math.cos(t),.001*t])
        a=np.asarray(path)
        perp=unit(np.gradient(a[:,:2],axis=0))[:,::-1]*[.006,-.006]
        b=np.column_stack((perp,np.zeros(len(a))))
        m.loft([a-b,a+b],'iron')


def memorial():
    edge=trace('domodossola')['edges'][28]
    line=LineString(edge['pts'])
    p,out,u=edge_samples(line,.71)
    y=np.maximum(surface(*(p-out*.413).T),surface(*p.T)-.775)
    m=Site('panel_memorial',1,center=line.interpolate(.5,normalized=True).coords[0],
           height=np.median(y),dist=(21,78))
    masonry(m,m.xz(p),out,u,y-m.y,.369,.759,.391,'w:stone_clad_grey',.427)
    xz=beads(m,line,.62,end=True)
    ys=np.interp(np.linspace(0,line.length,len(xz)),u,y)-m.y
    # Street face follows the western and southern perimeter. All panels are
    # blank apart from a mourning ribbon. The steel frame covers the returns.
    for j,(a,b) in enumerate(zip(xz,xz[1:])):
        y0,y1=ys[j:j+2]
        w=math.dist(a,b)
        with m.face(m.xz(a),m.xz(b),y0):
            m.box(-.025,.025,.773,2.064,-.026,.026,'iron')
            if j==len(xz)-2:
                m.box(w-.025,w+.025,.773,2.064+y1-y0,-.026,.026,'iron')
            for k in range(2):
                g=.821+.621*k+.5*(y1-y0)
                with m.lod(MID):
                    m.box(.009,w-.009,g,g+.603,-.021,.035,'metal_paint#eeefed',bevel=.002)
                    ribbon(m,.071,g+.543,.039)
            with m.lod(L2):
                m.box(.011,w-.011,.814,2.05,-.021,.035,WHITE)
            with m.lod(MID):
                for v in (.81,1.427,2.052):
                    beam(m,[0,v,-.037],[w,v+y1-y0,-.037],.032,.031,DARK)
            m.wbox(-.016,w+.016,.772,2.052,-.029,.036,'metal')
            if j%3==0:
                with m.lod(MID):
                    m.tube([(0,2.016,0),(0,2.132,0),(0,2.149,.211)],
                           .014,'iron',n=6)
                    with m.at(0,2.123,.212,pitch=.54):
                        m.cyl(0,0,.044,-.046,.066,DARK,n=9,r1=.032)
                        m.cyl(0,0,.034,-.048,-.045,'em_soft',n=9)
                m.light((0,2.072,.203),2.75,1.65,direction=(.11,-1,-.537),outer=.758)
    m.border(line.buffer(.19,cap_style='flat'))
    m.replace(line.buffer(.322),('fence','post_park','wall_brick','wall_low','railing'))
    m.counts.update(panels=2*(len(xz)-1),posts=len(xz),spots=len(m.lights),length=round(line.length,3))
    return m.finish()


def name_board():
    m=Site('letrero_parque',dist=(16,56))
    with m.facing():
        for x in (-1.152,1.152):
            post(m,x,0,m.ground_at(x,0),1.423,.047,WHITE)
        with m.solid('metal'):
            m.box(-1.675,1.675,.55,1.55,-.056,.056,WHITE,bevel=.015)
        with m.lod(MID):
            for x in (-1.627,1.627):
                for y in (.614,1.48):
                    ellipsoid(m,(x,y,.056),(.009,.009,.004),STEEL,n=8)
            m.box(-1.69,1.69,1.542,1.572,-.071,.079,WHITE,bevel=.009)
            for y in (.662,1.432):
                m.box(-1.643,1.643,y,y+.028,-.073,-.054,STEEL)
        m.label((0,1.05,.06),3.206,.889,'park')
    for q in trace('domodossola')['objects']:
        p=(q['x'],q['z'])
        if q['kind']=='ground_spot' and math.dist(p,(m.x,m.z))<3.:
            ground_spot(m,*m.xz(p),target=(0,1.12,0))
            m.replace(Point(*p).buffer(.36),LIGHTS+('spot',))
    m.counts.update(spots=len(m.lights))
    return m.finish(types=('sign_board','sign_park','sign_info','letrero','park_sign','expo_panel'),pad=1.24)

def lamp_head(m,pos,drop=False):
    with m.at(*pos):
        if drop:
            with m.lod(MID):
                sleeve(m,[(-.029,.148,.247,0,.022),(.024,.15,.261,0,.014),
                    (.069,.112,.231,0,.014),(.091,.051,.153,0,.01)],WHITE,n=14)
                sleeve(m,[(-.098,.046,.083,0,.047),(-.082,.086,.156,0,.047),
                          (-.037,.142,.22,0,.031),(-.021,.145,.226,0,.032)],'em_soft',n=14)
                m.tube([(0,.015,-.362),(0,.026,-.161)],[.031,.052],WHITE,n=8)
            with m.lod(L2):
                ellipsoid(m,(0,.022,0),(.15,.071,.275),WHITE,n=6)
                m.box(-.113,.113,-.066,-.016,-.151,.231,'em_soft')
        else:
            m.box(-.151,.151,-.026,.054,-.3,.30,WHITE,bevel=.018)
            m.box(-.119,.119,-.038,-.023,-.108,.267,'em_cool',bevel=.005)
            with m.lod(MID):
                m.box(-.132,.132,-.061,-.027,-.272,-.147,METAL,bevel=.008)
                m.box(-.114,.114,.051,.076,-.266,-.042,METAL,bevel=.009)
            with m.lod(L0):
                for v in np.linspace(-.038,.036,3):
                    m.box(v-.003,v+.003,-.041,-.036,-.115,.274,METAL)
                for t in np.linspace(-.25,-.063,8):
                    m.box(-.103,.103,.073,.086,t,t+.009,WHITE)
            m.tube([(0,.001,-.448),(0,.011,-.218)],[.04,.048],METAL,n=8)
        m.light((0,-.108,.035),185 if drop else 560,12 if drop else 21,
                (.926,.962,1.) if not drop else (1,.91,.785),direction=[0,-1,.188],outer=1.12)


def lights(name):
    for i,(x,z,yaw) in enumerate(WANTED[name]['where']):
        m=Site(name,i,dist=(17,61) if name=='lampara_globo_baja' else (28,118))
        if name=='lampara_globo_baja':
            globe(m,0,0)
        else:
            triple=name=='triple_arm_street_lamp'
            drop=name=='lamp_stairwalk_reiche'
            height=4 if drop else 8.97 if triple else 6.4
            r=.061 if drop else .114
            mat=METAL if triple else WHITE
            post(m,0,0,0,height,r,mat)
            with m.lod(MID):
                m.cyl(0,0,1.42*r,.042,.66,mat,n=12,r1=r*1.09)
                for y in [.16,.648,height-.101]:
                    m.cyl(0,0,r*(1.24 if y>.35 else 1.48),y-.016,y+.016,METAL,n=12)
                m.box(-r*.426,r*.426,.233,.477,r*1.18,r*1.327,mat,bevel=.006)
                with m.lod(L0):
                    for y in [.25,.46]:
                        ellipsoid(m,(0,y,r*1.345),(.009,.009,.005),'iron',n=6)
            if triple:
                targets=[(yaw+j*TAU/3,3.3) for j in range(3)]
                m.cyl(0,0,.157,height-.345,height+.032,METAL,n=12,r1=.165)
            else:
                # The request lists zero yaw for the stair lamps. The companion
                # trace resolves the orientation and the asymmetric double heads.
                o=min((q for q in trace('reiche')['objects'] if q.get('head' if drop else 'heads')),
                      key=lambda q: math.dist((x,z),(q['x'],q['z'])))
                heads=[o['head']] if drop else o['heads']
                assert math.dist((x,z),(o['x'],o['z']))<.14
                targets=[(along((x,z),q),math.dist((x,z),q)) for q in heads]
            for a,d in targets:
                with m.at(yaw=a):
                    if triple:
                        m.tube([(0,8.843,0),(0,9.43,d-.394),(0,9.435,d-.224)],
                               [.073,.042,.04],METAL,n=10)
                        with m.lod(MID):
                            m.tube([(0,8.508,0),(0,8.934,.489)],.026,METAL,n=7)
                        lamp_head(m,(0,9.426,d))
                    else:
                        top=4.702 if drop else 9.923
                        for mask,n,steps in [(L0,10,14),(L1,7,8),(L2,5,4)]:
                            with m.lod(mask):
                                t=np.linspace(0,PI/2,steps)
                                path=np.column_stack((np.zeros_like(t),height-.067+(top-height+.08)*np.sin(t),
                                    (.012 if not drop else 0)+(d-.324)*(1-np.cos(t))))
                                m.tube(path,np.linspace(.048 if drop else .084,.032 if drop else .042,steps),WHITE,n=n)
                        lamp_head(m,(0,top,d),drop)
            m.counts.update(heads=len(targets),reach=[round(float(t[1]),2) for t in targets])
        if name in ("mast_double_arm_reiche","triple_arm_street_lamp"):
            m.replace(Point(m.x,m.z).buffer(.64),TREES)
        yield m.finish(types=LIGHTS,pad=1.27)


def bench():
    m=Site('bench_concrete_iron_back',dist=(16,58))
    with m.facing(),m.solid('concrete'):
        for x in (-.65,.65):
            m.box(x-.13,x+.13,m.ground_at(x,0)-.087,.365,-.192,.221,CREAM,bevel=.023)
        m.box(-.95,.95,.358,.463,-.221,.229,'concrete_smooth#dddcd6',bevel=.02)
        with m.solid('metal'):
            for x in (-.81,.81):
                beam(m,[x,.358,-.171],[x,.771,-.3],.049,.049,'iron',bevel=.005)
                m.box(x-.044,x+.044,.339,.425,-.234,-.217,METAL,bevel=.005,solid=False)
            m.box(-.93,.93,.694,.811,-.323,-.275,'iron',bevel=.006)
            with m.lod(MID):
                m.box(-.881,.881,.616,.659,-.29,-.251,'iron',bevel=.005,solid=False)
                for x in np.linspace(-.742,.742,9):
                    m.tube([(x,.636,-.26),(x,.73,-.293)],.009,'iron',n=6)
        for x in [-.813,.813]:
            with m.lod(L0):
                ellipsoid(m,(x,.757,-.271),(.011,.011,.006),METAL,n=8)
    return m.finish(types=('bench',),pad=1.1)


def tables():
    name='table_flower_reiche'
    for i in range(len(WANTED[name]['where'])):
        m=Site(name,i,dist=(16,58))
        chalk='concrete_smooth#e1dfd5'
        with m.facing():
            for mask,n in [(MID,20),(L2,8)]:
                with m.lod(mask):
                    m.lathe([(.222,-.165),(.201,.092),(.155,.449),(.176,.61),(.301,.676),
                        (.374,.678),(.396,.704),(.386,.743),(.376,.753),(0,.753)],n,chalk)
            m.wbox(-.301,.301,-.104,.753,-.301,.301,'concrete')
            for j in range(4):
                with m.at(yaw=j*PI*.5):
                    y=m.ground_at(.0,.665)
                    with m.lod(MID):
                        m.prism([(-.122,-.088),(.122,-.088),(.109,.211),(.058,.266),
                            (-.058,.266),(-.109,.211)],.076,.71,chalk,bevel=.009)
                        m.cyl(0,.679,.137,y-.065,.359,chalk,n=12,r1=.185)
                    with m.lod(L2):
                        m.cyl(0,.679,.147,y-.083,.359,chalk,n=6)
                    with m.at(0,0,.68,sc=(1,1,.773)):
                        for mask,n in [(MID,16),(L2,7)]:
                            with m.lod(mask):
                                m.lathe([(.146,.274),(.29,.337),(.348,.352),
                                    (.37,.381),(.366,.419),(.349,.438),(0,.438)],n,chalk)
                    m.wbox(-.288,.288,y-.086,.438,.444,.93,'concrete')
        m.replace(Point(m.x,m.z).buffer(1.04),('hedge','shrub_a','shrub_b'))
        m.counts['petals']=4
        yield m.finish(types=('table','bench_picnic','picnic','chair'),pad=1.)

BLUE='metal_paint#2368a3'


def bicycle(m,color):
    # Upright step-through with low chain guard, luggage rack, basket and kick stand.
    dark='rubber'
    for j,z in enumerate((-.283,-1.272)):
        for mask,n,n2 in [(L0,24,7),(L1,16,5),(L2,9,4)]:
            with m.lod(mask):
                wheel=circle(n,.302)
                loop(m,[(0,.33+y,z+v) for y,v in wheel],.028,dark,n=n2)
                if mask!=L2:
                    loop(m,[(0,.33+y*.915,z+v*.915) for y,v in wheel],.015,STEEL,n=n2)
        with m.lod(L0):
            for k,(y,v) in enumerate(circle(16,.277)):
                m.tube([(-.026 if k%2 else .026,.33,z),(0,.33+y,z+v)],.0026,STEEL,n=3,cap=False)
            m.tube([(-.067,.33,z),(.067,.33,z)],.03,STEEL,n=9)
            arc=np.linspace(-.918,1.7 if j==0 else .896,12)
            path=[(0,.33+.347*math.cos(a),z+.347*math.sin(a)) for a in arc]
            m.tube(path,.026,color,n=6,cap=False)
        for sign in (-1,1):
            p=[(sign*.053,.33,z)]
            if j==0:
                p.extend([(sign*.058,.344,-.493),(0,.342,-.683),(0,.784,-.627),
                         (sign*.05,.64,-.362),(sign*.053,.33,z)])
            else:
                p.extend([(sign*.048,.45,-1.234),(0,.819,-1.168)])
            with m.lod(MID if sign==-1 else 7):
                m.tube(p,.017,color,n=6)
    m.tube([(0,.341,-.683),(0,.461,-.945),(0,.798,-1.167),(0,.911,-1.143)],
           [.037,.045,.036,.031],color,n=8)
    with m.lod(MID):
        m.tube([(0,.583,-.653),(0,.519,-.822),(0,.639,-1.061)],.016,color,n=6)
        m.tube([(0,.733,-.646),(0,.894,-.604)],.022,STEEL,n=7)
        m.tube([(0,.916,-1.143),(0,1.019,-1.122)],.019,STEEL,n=7)
        m.tube([(-.251,1.052,-1.007),(-.172,1.05,-1.084),(0,1.008,-1.145),
                (.172,1.05,-1.084),(.251,1.052,-1.007)],.016,STEEL,n=7)
        for s in (-1,1):
            m.tube([(s*.179,1.05,-1.079),(s*.251,1.054,-1.003)],.023,'rubber',n=7)
            beam(m,[s*.084,.689,-.475],[s*.084,.69,-.111],.017,.014,STEEL)
            beam(m,[s*.051,.33,-.288],[s*.084,.69,-.124],.013,.013,STEEL)
        m.tube([(-.075,.343,-.68),(.08,.343,-.68)],.058,'iron',n=10)
        beam(m,[.072,.336,-.686],[.072,.34,-.307],.028,.048,color)
        with m.at(0,.744,-1.334):
            m.box(-.144,.144,0,.024,-.121,.121,BLUE)
            for s in (-1,1):
                m.box(-.153,.153,.024,.169,s*.112-.006,s*.112+.006,BLUE)
                m.box(s*.148-.007,s*.148+.007,.012,.167,-.119,.119,BLUE)
                m.tube([(s*.122,.101,.021),(s*.03,.045,.192)],.012,METAL,n=5)
    with m.lod(L0):
        for s in (-1,1):
            m.tube([(s*.081,.34,-.676),(s*.08,.34+s*.092,-.678+s*.103)],
                   .009,STEEL,n=5)
            m.box(s*.117-.045,s*.117+.045,.327+s*.092,.351+s*.092,
                  -.706+s*.103,-.654+s*.103,'rubber')
            m.tube([(s*.171,1.043,-1.092),(s*.118,.978,-1.178),(s*.014,.742,-1.157)],
                   .003,'rubber',n=4)
        m.box(-.036,.036,.604,.647,.034,.057,'metal_paint#b5332a')
    with m.lod(L2):
        m.tube([(-.23,1.04,-1.034),(.23,1.04,-1.034)],.026,STEEL,n=5)
        m.tube([(0,.79,-1.167),(0,1.044,-1.04)],.028,STEEL,n=5)
        m.box(-.137,.137,.75,.915,-1.437,-1.242,BLUE)
    ellipsoid(m,(0,.908,-.633),(.104,.038,.146),'rubber',n=8)
    m.wbox(-.179,.179,.031,.921,-1.52,-.132,'metal')


def stations():
    from base import plane, shear
    t=trace('faro_grau')
    all_docks=[q for q in t['objects'] if q['kind']=='bike_dock']
    assert len(all_docks)==24
    for i,row in enumerate((all_docks[:20],all_docks[20:])):
        m=Site('bike_station_grau',i,dist=(19,66))
        # The paving trace is clipped where the station meets another path.
        # Extend it only to the kerb under the surveyed line of blue docks.
        pads=[footprint(q['x'],q['z']-.64,.684,2.03) for q in row]
        slab=polygon(t['surfaces'][[11593,11462][i]])
        slab=slab.union(Polygon([p for g in pads for p in g.exterior.coords]).convex_hull).convex_hull
        slab=slab.buffer(.021,join_style='mitre')
        points=beads(m,slab.exterior,.78)
        y,dx,dz=plane(points,(m.x,m.z))
        m.y=y+.042
        with m.solid('concrete'):
            m.extrude(m.local(slab),-.224,0,'concrete_smooth#dcdbd6',bevel=.008)
            kerb=m.local(slab.buffer(.086,join_style='mitre').difference(slab))
            m.extrude(kerb,-.207,.017,CREAM,bevel=.006)
        bikes=0
        for j,q in enumerate(row):
            x,z=m.xz((q['x'],q['z']))
            # The terminal is almost on the centre of the first eastern bay.
            occupied=j in ((0,1,4,6,9,10,14,18) if i==0 else (2,3))
            with m.at(x,0,z):
                with m.solid('metal'):
                    m.box(-.175,.175,0,.098,-.197,.217,DARK,bevel=.008)
                    m.box(-.155,.155,.087,.707,.017,.214,BLUE,bevel=.028)
                for s in (-1,1):
                    m.box(s*.105-.042,s*.105+.042,.078,.476,-.218,.095,BLUE,bevel=.012)
                    with m.lod(L0):
                        m.cyl(s*.132,-.138,.012,.093,.115,STEEL,n=6)
                with m.lod(MID):
                    m.box(-.156,.156,.706,.747,.007,.219,DARK,bevel=.009)
                    m.box(-.098,.098,.512,.656,.211,.224,'plastic_black',bevel=.007)
                    m.box(-.065,.063,.611,.63,.224,.227,
                          'metal_paint#d54b35' if occupied else 'metal_paint#75b98e')
                    m.box(-.085,.085,.272,.487,.007,.027,'iron')
                if occupied:
                    bicycle(m,BLUE if j%3 else 'metal_paint#3f81ad')
                    bikes+=1
        if i:
            q=next(q for q in t['objects'] if q['kind']=='bike_terminal')
            x,z=m.xz((q['x'],q['z']))
            with m.at(x,0,z):
                with m.solid('metal'):
                    m.box(-.252,.252,0,.118,-.182,.182,STEEL,bevel=.009)
                    m.box(-.227,.227,.105,2.20,-.141,.141,DARK,bevel=.024)
                m.box(-.24,.24,1.876,2.187,-.152,.151,BLUE,bevel=.018)
                m.label((0,2.033,.155),.418,.232,'bike')
                with m.lod(MID):
                    m.box(-.194,.194,1.248,1.577,.138,.158,'iron')
                    m.box(-.169,.169,1.264,1.557,.157,.161,'glass_win')
                    m.box(-.172,.172,.931,1.148,.135,.185,STEEL,bevel=.008)
                    m.box(-.1,.1,1.058,1.103,.185,.198,'iron')
            m.replace(Point(q['x'],q['z']).buffer(.44),('terminal','bike','bicycle'))
        m.replace(slab.buffer(4.58),('bike_dock','bike_share','bicycle','bike_rack','bike_station'))
        m.replace(slab,TREES)
        m.border(slab)
        shear(m,dx,dz)
        m.counts.update(docks=len(row),bikes=bikes,terminal=i)
        yield m.finish()


def build():
    yield from malecon()
    yield memorial()
    yield name_board()
    for name in ('lampara_globo_baja','triple_arm_street_lamp','mast_double_arm_reiche','lamp_stairwalk_reiche'):
        yield from lights(name)
    yield bench()
    yield from tables()
    yield from stations()
