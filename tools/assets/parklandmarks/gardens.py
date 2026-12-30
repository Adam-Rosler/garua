"""Hand-measured beds. Keep the survey's holes, stems, turns and narrow passages.
The top and side shell keeps its shape in the distance. Free leaves and raised
flower heads close to the player cast their own shadows."""
import numpy as np
import shapely
from shapely.ops import unary_union

from base import Site, trace, polygon, polys, tess, unit, PLANTS, TAU, L0, L1, L2, MID
import mats

PETAL='park_petals'
mats.EXTRA[PETAL]=dict(mats.R(base=(.93,.655,.035),rough=.78,metal=0,
    surface='foliage',ds=True),name=PETAL)


def hedge_material(color):
    name='park_leaf_'+color
    if name not in mats.EXTRA:
        factors=np.asarray(mats.hexlin(color))/np.asarray([.0491,.0892,.0205])
        mats.EXTRA[name]=dict(mats.R(set='w:hedge_leaves',base=factors.tolist(),
            surface='foliage',metres=1.05,nk=.88),name=name)
    return name


def point_field(m, region, step):
    if region.is_empty:
        return np.empty((0,2))
    a,b,c,d=region.bounds
    x,z=np.meshgrid(np.arange(a+.01,c,step),np.arange(b+.01,d,step))
    p=np.column_stack((x.ravel(),z.ravel()))
    p+=m.rng.uniform(-step*.47,step*.47,size=p.shape)
    shapely.prepare(region)
    return p[shapely.contains_xy(region,p[:,0],p[:,1])]


def scatter(m,shape,height,color,flower=False,sparse=False):
    """Folded blades along the planting, and lobed marigold heads in amber or saffron."""
    rng=m.rng
    xy=point_field(m,shape,.30 if sparse else .207 if flower else .345)
    n=len(xy)
    if not n:
        return
    # Above mown grass there is no opaque hedge core.
    ground=m.grade(*xy.T)
    top=ground+rng.uniform(.914 if flower else .78,1.048 if flower else 1.08,n)*height
    leaf=hedge_material('749246' if flower else color)
    a=rng.uniform(0,TAU,n)
    count=3 if flower else 2
    angles=np.repeat(a,count)+np.tile(np.arange(count)*2.4,n)
    radius=rng.uniform(.041,.092,len(angles))
    le=np.column_stack((np.sin(angles)*radius,np.cos(angles)*radius))
    across=le[:,::-1]*[-.37,.37]
    middle=xy.repeat(count,axis=0)
    start=np.repeat(top-(.07 if not sparse else .092),count)
    rise=rng.uniform(.064,.129,len(start))
    p=np.stack([middle,middle+.56*le+across,middle+le,middle+.56*le-across],1)
    y=start[:,None]+rise[:,None]*[0,.70,1,.56]
    P=np.stack((p[:,:,0],y,p[:,:,1]),2).reshape(-1,3)
    normals=unit(np.column_stack([-le[:,0],radius,-le[:,1]])).repeat(4,axis=0)
    ix=np.arange(len(start))[:,None,None]*4+np.array([[0,1,2],[0,2,3]])
    # Lighter tips and darker stems give the small leaves volume in open shade.
    c=(rng.uniform(.72,1.,len(start))[:,None]*[.50,.78,1.,.82]).ravel()
    with m.lod(L0):
        m.add(P,normals,P[:,[0,2]]*2,ix.reshape(-1,3),leaf,c=np.stack([c,c,c,c*.4+.6],1))
    m.counts['leafPairs']=m.counts.get('leafPairs',0)+len(start)
    if not flower:
        return
    if sparse:
        sel=rng.random(n)<.28
        xy,top=xy[sel],top[sel]
    if len(xy):
        marigolds(m,xy,top)


def marigolds(m,xy,top):
    """A fluted outer whorl around six turned-in petals and a recessed eye."""
    n=len(xy)
    rng=m.rng
    r=rng.uniform(.031,.054,n)
    angle=rng.uniform(0,TAU,(n,1))
    g=rng.uniform(.19,.96,n)
    shade=np.stack((rng.uniform(.82,1.,n),g,.06+.86*g),1)
    # Use a separate ring of alternating tips and folds at eye level.
    for mask,petals in ((L0,6),(L1,5)):
        close=mask==L0
        count=petals*2 if close else petals
        outside=np.arange(count)
        q=angle+outside*TAU/count
        if close:
            high=outside%2==0
            radius=np.where(high,.99,.678)*rng.uniform(.927,1.06,(n,count))
            height=np.where(high,.49,.135)+rng.uniform(-.13,.13,(n,count))
            # Offset the inner row so its creases run between the tips.
            q=np.column_stack((q,q[:,1::2]+.17))
            radius=np.column_stack((radius,rng.uniform(.39,.54,(n,petals))))
            height=np.column_stack((height,rng.uniform(.711,.998,(n,petals))))
            tri=[]
            for k in range(petals):
                a,b,c=2*k,2*k+1,(2*k+2)%count
                d,e=count+k,count+(k+1)%petals
                tri.extend([(a,b,d),(b,e,d),(b,c,e),(d,e,count+petals)])
            tone=np.ones((n,count+petals+1,3))
            tone[:,1:count:2,:]=[.78,.54,.34]
            tone[:,count:-1,:]=[.96,1.,.7]
            tone[:,-1,:]=[.53,.284,.174]
        else:
            radius=.965
            height=.47+.154*np.sin(3*q)
            tri=np.stack((outside,(outside+1)%count,np.full(count,count)),1)
            tone=np.ones((n,count+1,3))
            tone[:,-1,:]=[.81,.79,.45]
        v=np.stack((np.sin(q)*radius,height,np.cos(q)*radius),axis=2)
        eye=np.zeros((n,1,3))
        eye[:,0,1]=.604 if close else .815
        v=np.concatenate((v,eye),axis=1)
        # A slight lean gives individual heads their own sun and shadow side.
        v[:,:,1]+=np.cos(angle)*v[:,:,0]*.24+np.sin(angle)*v[:,:,2]*.24
        base=np.column_stack((xy[:,0],top,xy[:,1]))
        P=v*r[:,None,None]+base[:,None,:]
        N=unit(v+[0,.19,0])
        I=np.arange(n)[:,None,None]*P.shape[1]+np.asarray(tri)
        C=shade[:,None,:]*tone
        with m.lod(mask):
            m.add(P.reshape(-1,3),N.reshape(-1,3),v[:,:,[0,2]].reshape(-1,2),
                  I.reshape(-1,3),PETAL,c=C.reshape(-1,3))
    m.counts['flowers']=m.counts.get('flowers',0)+n


def bed(m,world,height,color,flower=False,sparse=False):
    """Build in local space, drape against real triangles only after tessellation."""
    if world.is_empty:
        return
    shape=m.local(world)
    m.replace(world.buffer(.115),PLANTS)
    m.counts['bedArea']=round(m.counts.get('bedArea',0)+world.area,2)
    if sparse:
        scatter(m,shape,height,color,True,True)
        return
    m.border(world)
    # Contour loops run clockwise in x,z. The side normals therefore face outward.
    for lod,tol,step in [(L0,.019,.58),(L1,.041,1.15),(L2,.086,2.05)]:
        mat=hedge_material(('7a792e' if lod!=L2 else color) if flower else color)
        with m.lod(lod):
            S=shape.simplify(tol)
            verts,indices=tess(S,grid=(1.55 if lod==L0 else 3.5 if lod==L1 else None))
            if not len(indices):
                continue
            def canopy(xz):
                # Repeatable, continuous variation so the sides meet the lid.
                u,v=xz.T
                v0=.5+.23*np.sin(u*4.2+v*2.3)+.16*np.cos(v*3.-u*3.5)+.11*np.sin(v*12.)
                return m.grade(u,v)+height*(.89+.085*v0),v0
            y,v=canopy(verts)
            P=np.column_stack([verts[:,0],y,verts[:,1]])
            N=unit(np.column_stack((.16*np.sin(verts[:,0]*7),np.ones(len(P)),.15*np.sin(verts[:,1]*6))))
            t=.65+.35*v
            C=np.column_stack([t,t,.1+.90*t,.90+.10*t])
            m.add(P,N,verts,indices[:,::-1],mat,c=C)
            # A continuous textured curtain, dark at the roots, with a slight rolled shoulder.
            for region in polys(S):
                region=shapely.orient_polygons(region,exterior_cw=True)
                for ring in [region.exterior,*region.interiors]:
                    xy=np.array(shapely.segmentize(ring,step).coords)
                    if len(xy)<4:
                        continue
                    y,v=canopy(xy)
                    y-=.005
                    # Bisect the *unit* tangents, so one long edge cannot
                    # reverse the normals of its shorter neighbour in a turn.
                    d=np.diff(xy,axis=0)
                    tangent=unit(unit(d)+np.roll(unit(d),1,axis=0))
                    outward=np.vstack((tangent,tangent[:1]))[:,::-1]*[-1,1]
                    edge=np.linalg.norm(d,axis=1)
                    span=np.minimum(edge,np.roll(edge,1))
                    shoulder=np.minimum(1.,np.r_[span,span[0]]/.116)
                    uvx=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
                    layers=[(-.024,-height-.115,.24),(.016,-.055,.68),(0,.017,.95)] if lod==L0 else [(0,-height-.12,.30),(0,.025,.88)]
                    g=[];colors=[];uv=[];normals=[]
                    for off,dy,shade in layers:
                        p=xy+(off*shoulder[:,None])*outward
                        normals.append(np.column_stack((outward[:,0],np.full(len(xy),.17 if off==0 else .015),outward[:,1])))
                        g.append(np.stack([p[:,0],y+dy,p[:,1]],1))
                        t=shade*(.76+.24*v)
                        colors.append(np.stack([t,t,t,.55+.45*t],1))
                        uv.append(np.stack([uvx,-y-dy],1))
                    a=np.arange(len(g)*len(xy)).reshape(len(g),-1)[:-1,:-1].ravel()
                    idx=a[:,None,None]+np.array([[0,1,len(xy)+1],[0,len(xy)+1,len(xy)]])
                    m.add(np.vstack(g),np.vstack(normals),np.vstack(uv),idx.reshape(-1,3),mat,c=np.vstack(colors))
    scatter(m,shape,height,color,flower)


def figures():
    T=trace('reiche')
    for fig in T['figures']:
        name=fig['name']
        m=Site('nazca_figure_'+name,dist=(19,66))
        m.shade=False
        m.reduce=False
        outline=unary_union([polygon(p) for p in T['plants'] if p.get('figure')==name])
        m.counts.update(lineMetres=fig['length_m'],width=fig['w'])
        color={'condor':'708047','spider':'697945','lizard':'713e35','monkey':'743932'}.get(name,'dca32b')
        # On narrow bands, generic plant strips are generated by averaging
        # pairs of contour vertices. Some fall in the spiral or between wings.
        # Suppress just the matching species there and preserve the open lawn.
        species='flower_patch_a' if 'Tagetes' in fig['sp'] else 'alternanthera'
        m.replace(outline.convex_hull.buffer(.18),('hedge',species))
        bed(m,outline,fig['h'],color,flower='Tagetes' in fig['sp'])
        yield m.finish()


def grau_beds():
    T=trace('faro_grau')
    plants=T['plants']
    m=Site('hedge_maze_fish',dist=(24,90))
    m.reduce=False
    m.shade=False
    hedge=unary_union([polygon(p) for p in plants if 'maze of low hedges' in p.get('note','')])
    m.replace(hedge.convex_hull.buffer(.11),('hedge',))
    bed(m,hedge,.60,'416435')
    earth=unary_union([polygon(q) for q in T['surfaces'] if q.get('note')=='floor of the hedge maze' and polygon(q).intersects(hedge.envelope)])
    # The terrain bake already owns the dirt. A narrow rust-coloured top dressing
    # keeps the entrances and the spiral readable on both terrain vintages.
    soil=m.local(earth.difference(hedge).simplify(.045))
    with m.lod(MID):
        p,i=tess(soil,grid=1.25)
        h=m.grade(*p.T)+.022
        m.add(np.column_stack((p[:,0],h,p[:,1])),np.tile([0,1,0],(len(p),1)),p,i[:,::-1],'dust_gravel#eca276')
    m.counts['pathArea']=round(earth.area,2)
    yield m.finish()

    for i,(parts,fill) in enumerate([([234,237],233),([235,238],236),([245],None)]):
        m=Site('clipped_yellow_ring_beds',i,dist=(19,72))
        m.reduce=False
        m.shade=False
        area=unary_union([polygon(plants[k]) for k in parts])
        bed(m,area,.30,'bfb225' if i<2 else '642938')
        if fill is not None:
            bed(m,polygon(plants[fill]).difference(area),.115,'72834b',sparse=True)
        else:
            # The maroon ring surrounds dry lawn. The generic planting
            # generator fills its hole with an extra hundred shrubs.
            m.replace(area.convex_hull,('alternanthera',))
        yield m.finish()
