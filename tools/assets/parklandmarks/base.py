"""Construction in the survey frame. The only imported shape library is the city's landmark kit."""
from functools import lru_cache
import json
import math
import os
from pathlib import Path
import sys

import numpy as np
import shapely
from shapely import Polygon, Point, box
from shapely.affinity import rotate, translate

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'assets_src/parklandmarks'
PUBLIC = ROOT / 'public'
DATA = Path(os.environ.get('GARUA_GROUND', PUBLIC / 'data'))
sys.path[:0] = [str(ROOT / 'tools/common'), str(ROOT / 'tools/assets/landmarks')]
from gbin import read_gbin
from kit import Mesh, T, PI, L0, L1, L2, MID, polys, tess, smooth_path

WANTED = {p['name']: p for p in json.loads((ROOT / 'geo/build/muni/wanted.json').read_text())}
DARK = 'metal_paint#343536'
BRASS = 'brass'
METAL = 'w:steel_galvanized'
STEEL = 'w:steel_brushed_clean'
CREAM = 'concrete_smooth#dfd6be'
WHITE = 'metal_paint#e4e4dc'
RED = 'wood_paint#9a2c22'
SLATE = 'granite_dark'
TIMBER = 'timber'
CONCRETE = 'concrete_worn'
TAU = PI*2


@lru_cache(maxsize=3)
def trace(place):
    return json.loads((ROOT / f'data_src/trace/{place}.json').read_text())


def polygon(p):
    return Polygon(p['poly'], p.get('holes') or []).buffer(0)


def footprint(x, z, w, d, yaw=0):
    return translate(rotate(box(-w/2, -d/2, w/2, d/2), -yaw, use_radians=True), x, z)


def circle(n, r=1., a0=0., center=(0., 0.)):
    a = np.arange(n)*TAU/n+a0
    return np.stack((r*np.sin(a), r*np.cos(a)), axis=-1)+center


def along(a, b):
    return math.atan2(b[0]-a[0], b[1]-a[1])


def at_height(p, y):
    return (p[0], y, p[1])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def beam(m, a, b, w, d, mat, bevel=0., solid=False):
    """A mitre-free rectangular strut of width w, vertical section d."""
    v = np.subtract(b, a)
    length = np.linalg.norm(v)
    if length < 1e-5:
        return
    with m.at(*a, yaw=math.atan2(v[0], v[2]), pitch=-math.asin(np.clip(v[1]/length, -1., 1.))):
        m.box(-w/2,w/2,-d/2,d/2,0,length,mat,bevel=bevel,solid=solid)


def loop(m, pts, r, mat, n=8, **kw):
    m.tube(pts, r, mat, n=n, closed=True, **kw)


def beads(m, line, step, end=False):
    """Divide a line into whole spans close to step metres."""
    n=max(1, round(line.length/step))
    return np.array([line.interpolate(i/n, normalized=True).coords[0] for i in range(n+int(end))])


def ellipsoid(m, p, radii, mat, n=16, lat=None, **kw):
    t=np.linspace(-PI/2, PI/2, (lat or max(4,n//2))+1)
    with m.at(*p, sc=radii):
        m.lathe(np.stack((np.cos(t), np.sin(t)),1),n,mat,smooth=100,**kw)


def sleeve(m, rings, mat, n=16, cap=True, **kw):
    """Shaped horizontal rings (y, radius x, radius z, centre x, centre z)."""
    a=np.linspace(0,TAU,n+1)
    g=np.array([np.stack((x+rx*np.sin(a),np.full_like(a,y),z+rz*np.cos(a)),1)
                for y,rx,rz,x,z in rings])
    m.loft(g,mat,cu=True,**kw)
    if cap:
        for i in [0,-1]:
            if min(rings[i][1:3])>.001:
                m.floor(g[i,:-1][:,[0,2]],rings[i][0],mat,down=(i==0),solid=False)


def post(m, x,z, y0,y1, r, mat=DARK, plate=True, solid=True):
    """Tubular post, welded collar, plate, washers and bolt heads."""
    with m.at(x,0,z):
        with m.lod(MID):
            m.cyl(0,0,r,y0,y1,mat,n=12,solid=False)
        with m.lod(L2):
            m.cyl(0,0,r,y0,y1,mat,n=5,solid=False)
        if plate:
            with m.lod(MID):
                m.cyl(0,0,r*2.25,y0-.09,y0+.04,mat,n=12,solid=False,bevel=.006)
                m.cyl(0,0,r*1.25,y0+.04,y0+.13,mat,n=12,r1=r,solid=False)
            with m.lod(L0):
                for u,v in circle(4,r*1.72,PI/4):
                    m.cyl(u,v,.012,y0+.039,y0+.058,METAL,n=6,solid=False)
        if solid:
            m.wbox(-r,r,y0-.07,y1,-r,r,'metal')


def plaque(m, p, w, h, mat=SLATE, ink='brass', n=4, pitch=0):
    """Plain ruled inset and four fixings, without a copied inscription or seal."""
    with m.at(*p,pitch=pitch):
        m.box(-w/2,w/2,-h/2,h/2,-.02,.01,mat,bevel=.008,solid=False)
        with m.lod(MID):
            for x,z in ((i*w*.427,j*h*.414) for i in (-1,1) for j in (-1,1)):
                ellipsoid(m,(x,z,.012),(.009,.009,.005),ink,n=6)
            for j,t in enumerate(np.linspace(.22,-.22,n)):
                half=w*([.20,.31,.27,.24,.30][j%5])
                m.panel((-half,t*h-.004,half,t*h+.004),ink,.011)


@lru_cache(maxsize=20)
def _tile(tx,tz):
    meta,a=read_gbin(DATA / 'ground' / f'{tx}_{tz}.gbin')
    p=a['pos'].reshape(-1,4)[:,:3]*[meta['qxz'],meta['qy'],meta['qxz']]
    p+=[meta['ox'],meta['y0'],meta['oz']]
    faces=a['idx'].reshape(-1,3)
    ok=np.zeros(len(faces),bool)
    for g in meta['groups']:
        if g['surface']<40:
            ok[g['start']//3:(g['start']+g['count'])//3]=True
    pp=p[faces[ok]]
    normals=np.cross(pp[:,1]-pp[:,0], pp[:,2]-pp[:,0])
    sel=normals[:,1]>1e-8
    pp,normals=pp[sel],normals[sel]
    triangles=shapely.polygons(pp[:,:,[0,2]])
    return shapely.STRtree(triangles),pp[:,0],normals


def surface(x,z):
    """Highest unpainted triangle, using the same quantized data as World.groundY."""
    x,z=np.broadcast_arrays(np.asarray(x,float),np.asarray(z,float))
    p=np.stack([x.ravel(),z.ravel()],1)
    out=np.full(len(p),-np.inf)
    tiles=np.floor(p/128).astype(int)
    for tx,tz in set(map(tuple,tiles)):
        k=np.flatnonzero((tiles[:,0]==tx)&(tiles[:,1]==tz))
        tree,a,n=_tile(tx,tz)
        q=shapely.points(p[k])
        i,j=tree.query(q,predicate='intersects')
        idx=k[i]
        v=a[j]
        h=v[:,1]-((p[idx,0]-v[:,0])*n[j,0]+(p[idx,1]-v[:,2])*n[j,2])/n[j,1]
        np.maximum.at(out,idx,h)
        # Ground cuts may leave a thin slit at a retaining wall.
        miss=k[~np.isfinite(out[k])]
        if len(miss):
            adj=tree.nearest(shapely.points(p[miss]))
            out[miss]=a[adj,1]
    return float(out[0]) if x.ndim==0 else out.reshape(x.shape)


def base_height(x,z,r=.25,percentile=50):
    p=circle(8,r,center=(x,z))
    return float(np.percentile(surface(p[:,0],p[:,1]),percentile))


def local_poly(p, m):
    return translate(p,-m.x,-m.z)


class Site(Mesh):
    """Local x/z are east/south until a builder explicitly enters facing()."""
    def __init__(self,name,i=0,*,center=None,height=None,dist=(28,90),suffix=''):
        record=WANTED[name]
        self.request=name
        self.number=i
        self.x,self.z,self.yaw=record['where'][i]
        if center is not None:
            self.x,self.z=center
        self.y=surface(self.x,self.z) if height is None else height
        self.x,self.y,self.z=map(float,(self.x,self.y,self.z))
        super().__init__(name+'_'+str(i)+suffix)
        self.record=record
        self.dist=dist
        self.lights=[]
        self.signs=[]
        self.outline=[]
        self.replaces=[]
        self.cuts=[]
        self.counts={}
        self.reduce=True
        self.rng=np.random.default_rng(600+sum((j+1)*ord(c) for j,c in enumerate(self.name)))

    def facing(self):
        return self.at(yaw=self.yaw)

    def xz(self,pts):
        return np.asarray(pts,float)-[self.x,self.z]

    def grade(self,x,z):
        return surface(np.asarray(x)+self.x,np.asarray(z)+self.z)-self.y

    def local(self,g):
        return local_poly(g,self)

    def ground_at(self,x,z):
        """Grade below a local point even inside a rotated context."""
        v=self.pt([x,0,z])[0]
        return self.grade(v[0],v[2])-v[1]

    def border(self,poly):
        for geom in polys(poly):
            for ring in [geom.exterior,*geom.interiors]:
                self.outline.append(np.round(np.array(ring.coords)[:-1],3).tolist())

    def replace(self,poly,ids):
        self.replaces.append((poly,ids))

    def label(self,p,w,h,kind,yaw=0):
        q=self.pt(p)[0]+[self.x,self.y,self.z]
        d=self.M[:3,:3]@[math.sin(yaw),0,math.cos(yaw)]
        self.signs.append(dict(pos=q.tolist(),w=w,h=h,kind=kind,yaw=math.atan2(d[0],d[2])))

    def light(self,p,cd,reach,color=(1,.807,.554),direction=None,outer=1.25):
        q=self.pt(p)[0]+[self.x,self.y,self.z]
        rec=dict(pos=np.round(q,4).tolist(),color=np.round(np.array(color)*cd,3).tolist(),range=reach)
        if direction is not None:
            rec.update(dir=np.round(unit(self.M[:3,:3]@direction),5).tolist(),spot=True,inner=outer*.64,outer=outer)
        self.lights.append(rec)

    def walk_strip(self,poly,direction,height,bottom):
        """Walk twin of a stair flight. Keep the inclined top and both cheeks.
        Internal end walls at successive risers would catch the Jolt capsule."""
        for area in polys(shapely.orient_polygons(poly,exterior_cw=True)):
            points,faces=tess(area)
            if not len(faces):continue
            y=height(points)
            self.wtri(np.column_stack((points[:,0],y,points[:,1])),faces[:,::-1])
            for ring in (area.exterior,*area.interiors):
                edge=np.asarray(ring.coords)
                h=height(edge)
                for i,(a,b) in enumerate(zip(edge,edge[1:])):
                    if abs((b-a)@direction)<.35*math.dist(a,b):continue
                    self.wtri([at_height(a,bottom),at_height(b,bottom),at_height(b,h[i+1]),at_height(a,h[i])],
                              [(0,1,2),(0,2,3)])

    def cut(self,poly,base,dx=0.,dz=0.):
        """A temporary underlay inside a replacement deck. The game uses its existing carve service."""
        assert isinstance(poly, Polygon) and poly.is_valid and not poly.interiors
        self.cuts.append(dict(poly=np.round(np.asarray(poly.exterior.coords)[:-1],3).tolist(),
                              base=round(base,4),x=self.x,z=self.z,dx=round(dx,6),dz=round(dz,6)))

    def finish(self,*,types=None,pad=.38):
        if not self.outline:
            self.border(footprint(self.x,self.z,self.record['l'],self.record['w'],self.yaw))
        if types:
            self.replace(Point(self.x,self.z).buffer(pad),types)
        return self


PLANTS=('hedge','alternanthera','geranium_bed','flower_patch','grass_clump','weeds','shrub_a','shrub_b','ficus_topiary','agave')
TREES=('palm_','ficus','molle_costeno','jacaranda','tipuana','araucaria','eucalyptus')
MONUMENTS=('sculpture','plinth','bust','statue','monument','obelisk')
LIGHTS=('street_lamp','lamp_park','park_lamp','lamp_post','lamp_globe','floodlight')
SHELTERS=('gazebo','pergola','shelter','sunshade','kiosk','awning','canopy')

def globe(m,x,z,h=3.1):
    green='metal_paint#25413b'
    y=m.ground_at(x,z)
    post(m,x,z,y,y+h-.297,.05,green)
    with m.at(x,y,z):
        with m.lod(MID):
            m.lathe([(.049,h-.537),(.075,h-.495),(.064,h-.455),(.095,h-.368),
                (.114,h-.351),(.115,h-.318),(.078,h-.31)],12,green)
            m.cyl(0,0,.113,h-.353,h-.327,'iron',n=12,bevel=.005)
        for mask,n in [(L0,16),(L1,10),(L2,6)]:
            with m.lod(mask):
                ellipsoid(m,(0,h-.175,0),(.175,.175,.175),'em_soft',n=n)
        m.light((0,h-.168,0),56,8.6,(1,.889,.664))

def plane(points,center):
    """Robust local affine grade. Ignore stepped features and the cliff edge."""
    p=np.asarray(points)
    A=np.column_stack((np.ones(len(p)),p-np.asarray(center)))
    h=surface(*p.T)
    keep=np.ones(len(h),bool)
    for _ in range(5):
        coeff=np.linalg.lstsq(A[keep],h[keep],rcond=None)[0]
        d=h-A@coeff
        cut=max(.038,1.9*np.median(np.abs(d[keep])))
        keep2=np.abs(d)<cut
        if keep2.sum()<max(5,len(p)*.32): break
        keep=keep2
    return coeff


def shear(m,dx,dz):
    """Tilt a whole deck and its walk twin. Do not mutate aliased buffers in place."""
    A=np.array([[1.,0.,0.],[dx,1.,dz],[0.,0.,1.]])
    inv=np.linalg.inv(A)
    for q in m.parts:
        q['p']=q['p']@A.T
        q['n']=unit(q['n']@inv)
    m.walk=[(s,p@A.T,i) for s,p,i in m.walk]
    for r in m.lights+m.signs:
        x,y,z=r['pos']
        r['pos'][1]=y+dx*(x-m.x)+dz*(z-m.z)
    m.counts.update(slopeX=round(dx,6),slopeZ=round(dz,6))
