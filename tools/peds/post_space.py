"""Reserve safe standing room for street workers and their customers.

The kerb samples are suggestions. An offset from a path can be on a turn,
in a parked car or on the wrong side of a stall. Keep the job and its hours
and find the closest usable position at that stall or on the adjoining walk.
"""
import math

import numpy as np
import shapely as sh
from shapely import STRtree


def _lines(graph, offset):
    # Horizontal coordinates first, with the deck height retained as Z.
    xyh=graph['pt'].reshape(-1,3)[:,[0,2,1]]
    off=graph[offset]
    return sh.linestrings(xyh,indices=np.repeat(np.arange(len(off)-1),np.diff(off)))


def _boxes(centre, yaw, width, depth):
    side=np.stack([np.cos(yaw),-np.sin(yaw)],axis=-1)*(width[:,None]/2)
    fwd=np.stack([-side[:,1],side[:,0]],axis=-1)*(depth/width)[:,None]
    return sh.polygons(centre[:,None,:]+side[:,None,:]*np.array([[-1],[1],[1],[-1]])+
                       fwd[:,None,:]*np.array([[-1],[-1],[1],[1]]))


def _size(prop):
    # The newsstand and snack kiosk both have a 2.40 x 1.80 collision
    # box in props_03_vendors.py. The roof and magazine racks overhang it.
    return (2.4,1.8) if prop[0] in ('kiosk_newspaper','kiosk_snack') else prop[5][:2]


def _props(props):
    # Lamp arms, tree crowns and signal heads do not occupy the whole kerb.
    poles=('street_lamp','floodlight_pole','utility_pole','telephone_pole','sign_','traffic_light')
    boxes=[]
    for prop in props:
        t,x,z,a,r,size=prop
        w,d=_size(prop); h=size[2]
        if h<.2 or t in ('traffic_light_head','ped_signal_head','traffic_light_beam','tree_grate'):
            continue
        if t.startswith(poles): w=d=.34
        elif r==.35: w=d=.7   # trunk, see load_props
        boxes.append((x,z,a,max(.1,w),max(.1,d)))
    if not boxes: return STRtree([])
    v=np.asarray(boxes)
    return STRtree(_boxes(v[:,:2],*v[:,2:].T))


def _front(kind):
    """First customer in posts.ts queueOf, or room for the display or chair."""
    if kind.startswith('kiosk_'): return 2.1
    if kind.startswith('cart_'): return 1.72
    if kind in ('tamalero','cambista','artisan','shoeshine','painter'): return 1.05
    return 0.


class Space:
    def __init__(self,ped,roads,parking,buildings,props):
        m,a=ped
        walk=np.isin(np.asarray(m['types'])[a['e_type']],['sidewalk','path','plaza','promenade','beach'])
        self.walk=STRtree(_lines(a,'e_off')[walk])
        self.width=a['e_w'][walk]
        meta,roads=roads
        self.lanes=STRtree(_lines(roads,'l_off'))
        # Pedestrian avoidance covers up to half the bus width + .77 m
        # (behave.ts persons). Allow more for the rear axle cutting corners.
        bend=(roads['l_kind']!=0)&(roads['l_turn']!=meta['turns'].index('straight'))
        self.buffer=np.where(bend,2.45,2.22)
        self.buffer[(roads['l_flags']&meta['flags']['roundabout'])!=0]=3.18
        bays=parking['p_pos'].reshape(-1,3)
        self.parking=STRtree(_boxes(bays[:,[0,2]],parking['p_yaw'],parking['p_w'],parking['p_len']))
        self.buildings=STRtree([sh.Polygon(b['poly'],b.get('holes') or None) for b in buildings
                                if b.get('use')!='canopy' and b.get('roof')!='canopy'])
        self.props=_props(props)

    def clear(self,xy):
        pts=sh.points(xy)
        ok=np.ones(len(pts),bool)
        for tree,d in ((self.props,.32),(self.buildings,.37),(self.parking,.46)):
            i,_=tree.query(pts,predicate='dwithin',distance=d)
            ok[i]=False
        i,j=self.lanes.query(pts,predicate='dwithin',distance=self.buffer.max())
        lane=self.lanes.geometries[j]
        close=sh.distance(lane,pts[i])<self.buffer[j]
        if close.any():
            i=i[close]; lane=lane[close]; p=pts[i]
            walk=self.walk.geometries[self.walk.nearest(p)]
            deck=sh.get_z(sh.line_interpolate_point(lane,sh.line_locate_point(lane,p)))
            foot=sh.get_z(sh.line_interpolate_point(walk,sh.line_locate_point(walk,p)))
            ok[i[np.abs(deck-foot)<3.6]]=False
        return ok

    def usable(self,candidates,d):
        xy=candidates[:,:2]
        ok=self.clear(xy)
        if d and ok.any():
            a=candidates[ok,2]
            ok[ok]=self.clear(xy[ok]+d*np.stack([np.sin(a),np.cos(a)],axis=-1))
        return ok

    def nearby(self,xy,radius):
        """Both margins of the nearest pedestrian paths, facing across them."""
        p=sh.Point(xy)
        ids=self.walk.query(p,predicate='dwithin',distance=radius)
        dist=sh.distance(self.walk.geometries[ids],p)
        ids=ids[np.lexsort((ids,dist))[:12]]
        if not len(ids): return np.empty((0,3))
        offsets=np.array([0,.9,-.9,1.8,-1.8,3,-3,5,-5,8,-8,12,-12])
        g=self.walk.geometries[ids,None]
        pos=sh.line_locate_point(g,p)
        length=sh.length(g)
        station=np.clip(pos+offsets,0,length)
        def at(s):
            v=sh.line_interpolate_point(g,s)
            return np.stack([sh.get_x(v),sh.get_y(v)],axis=-1)
        q=at(station)
        t=at(station+.16)-at(np.maximum(station-.16,0))
        norm=np.linalg.norm(t,axis=-1)
        side=np.stack([t[...,1],-t[...,0]],axis=-1)/np.maximum(.001,norm[...,None])
        half=np.clip(self.width[ids]/2-.27,.37,1.35)
        pairs=[]
        for sign in (1,-1):
            yaw=np.arctan2(-sign*side[...,0],-sign*side[...,1])
            for w in (half,np.minimum(.56,half),np.full(len(half),.18)):
                v=q+sign*side*w[:,None,None]
                pairs.append(np.concatenate([v,yaw[...,None]],axis=-1)[norm>.001])
        a=np.concatenate(pairs)
        return a[np.argsort(np.linalg.norm(a[:,:2]-xy,axis=1),kind='stable')]


def _at_stall(prop,d):
    """Keep the worker beside their own counter. Sell along the exposed
    face where the back is in traffic. The cargo tricycle is parked sideways.
    """
    t,x,z,a,_,size=prop
    w,h=np.asarray(_size(prop))/2
    f=np.array([math.sin(a),math.cos(a)])
    r=np.array([f[1],-f[0]])
    out=[]
    for n,tangent,depth,half in ((f,r,h,w),(r,-f,w,h),(-r,f,w,h),(-f,-r,h,w)):
        for sign in (1,-1):
            for gap in (.38,.54,.76):
                for along in (d/2,min(half,.45),half+.12,-.22):
                    xy=[x,z]+n*(depth+gap)-sign*along*tangent
                    out.append((*xy,math.atan2(sign*tangent[0],sign*tangent[1])))
    # On a narrow corner have the customer approach diagonally.
    a=np.asarray(out)
    yield a
    if d: yield np.concatenate([a+[0.,0.,turn] for turn in (.33,-.33,.66,-.66,1.,-1.)])


def place(shopping,shops,anchors,ped,roads,parking,buildings,props):
    """Change poses only, after trade selection. No renumbering or new RNG draws."""
    space=Space(ped,roads,parking,buildings,props)
    posts=np.flatnonzero(np.asarray(shopping['sb'])==0xffffffff)
    kinds=[shops[shopping['sc'][i]] for i in posts]
    poses=np.column_stack([shopping[k] for k in ('sx','sz','sa')]).astype(float)[posts]
    fronts=np.array([_front(k) for k in kinds])
    ok=space.clear(poses[:,:2])
    users=fronts>0
    a=poses[users,2]
    ok[users]&=space.clear(poses[users,:2]+fronts[users,None]*np.stack([np.sin(a),np.cos(a)],axis=-1))
    moved=0
    for k in np.flatnonzero(~ok):
        i=posts[k]; xy=poses[k,:2]; d=fronts[k]
        def options():
            if i in anchors:
                yield from _at_stall(anchors[i],d)
                return
            for r in (5.,16.,36.):
                q=space.nearby(xy,r)
                yield q
                if d:
                    yield np.vstack([q+[0,0,math.pi/2],q-[0,0,math.pi/2]])
        for candidates in options():
            if not len(candidates): continue
            valid=space.usable(candidates,d)
            for q in candidates[valid]:
                if np.any(np.sum((poses[ok,:2]-q[:2])**2,axis=1)<1.65**2): continue
                poses[k]=q
                for key,v in zip(('sx','sz','sa'),q): shopping[key][i]=float(v)
                moved+=1; ok[k]=True
                break
            if ok[k]: break
        if not ok[k]:
            raise ValueError(f"No safe space for {kinds[k]} near {xy}")
    return moved
