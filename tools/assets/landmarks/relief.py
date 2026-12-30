"""Own ground for places whose real relief is missing in the terrain model: outlines from the official survey, a level field solved between the terrain outside and given levels inside,
banks down to the terrain, and small surface helpers that follow such a field.  All coordinates landmark-local unless a name says 'world'."""
import sys,math,numpy as np,shapely
from shapely.geometry import Polygon,LineString,Point,MultiPolygon,box as sbox
from shapely.ops import unary_union
import sites,ground
from kit import polys,tess,orient
def official(layer,bounds,site=None,**eq):
    """polygons of a layer of the municipal survey that touch the world box -> [(Polygon, props)], shifted into the site's plan when a site is given; eq: property=value filter"""
    sys.path[:0]=[sites.wf.path('tools/survey')]; import muni; b=sbox(*bounds); R=[]
    for g,p in muni.layer(layer):
        if g is None or not g.intersects(b) or any(str(p.get(k) or '')!=v for k,v in eq.items()): continue
        for q in getattr(g,'geoms',[g]):
            if q.geom_type!='Polygon' or not q.intersects(b): continue
            f=(lambda c:sites.w2l(site,np.asarray(c)[:,:2])) if site else (lambda c:np.asarray(c)[:,:2]); q=Polygon(f(q.exterior.coords),[f(h.coords) for h in q.interiors]); R.append((q if q.is_valid else q.buffer(0),p))
    return R
def field(D,G,fixed,step=.5): return ground.harmonic(D,G,step,fixed=fixed)
def bank(U,edge,G,lev,slope=.22,reach=12.,step=.5,tol=.03,zone=None):
    """region outside U along the polyline `edge` where the terrain stands higher than a slope that falls away from the edge: it has to be removed. -> U + that region"""
    L=LineString(edge); Z_=L.buffer(reach).difference(U); Z_=Z_ if zone is None else Z_.intersection(zone); x0,z0,x1,z1=Z_.bounds; X,Z=np.meshgrid(np.arange(x0,x1+step,step),np.arange(z0,z1+step,step)); p=np.column_stack([X.ravel(),Z.ravel()]); p=p[shapely.contains_xy(Z_,p[:,0],p[:,1])]
    q=shapely.get_coordinates(shapely.line_interpolate_point(L,shapely.line_locate_point(L,shapely.points(p)))); d=np.hypot(*(p-q).T); on=G(p[:,0],p[:,1])>lev(q[:,0],q[:,1])-slope*d-tol; c=shapely.union_all(shapely.box(p[on,0]-step*.51,p[on,1]-step*.51,p[on,0]+step*.51,p[on,1]+step*.51)); T_=U.union(c.buffer(step*.6)).buffer(1.2).buffer(-1.2).simplify(.2).union(U); T_=max(polys(T_),key=lambda g:g.area); return Polygon(T_.exterior)
def polar(m,P,y,mat,rm,c=None,grid=.9,solid=None,uo=0.):
    """level or callable floor whose texture runs around the origin (angle * rm, radius)"""
    for g in polys(P):
        V,I=tess(g,grid)
        if not len(I): continue
        Y=np.full(len(V),y) if np.isscalar(y) else y(V[:,0],V[:,1]); a=np.arctan2(V[:,0],-V[:,1]); r=np.hypot(V[:,0],V[:,1]); m.add(np.column_stack([V[:,0],Y,V[:,1]]),np.tile([0,1.,0],(len(V),1)),np.column_stack([a*rm+uo,-r]),I[:,[0,2,1]],mat,c,**({} if solid is None else {'solid':solid}))
def strip(m,pts,y0,y1,mat,toward=None,normal=None,uo=0.,vo=0.,c=None,solid=None,smooth=True):
    """vertical band along a polyline from y0 to y1 (numbers or arrays); its front looks towards the point `toward`, or to the side given by normal=+1 (right of the path) / -1"""
    p=np.asarray(pts,float); n=len(p); d=np.gradient(p,axis=0); d/=np.maximum(np.hypot(*d.T),1e-9)[:,None]; N=np.column_stack([-d[:,1],d[:,0]])
    sg=(1 if ((np.asarray(toward)-p)*N).sum(1).mean()>0 else -1) if normal is None else normal; N=N*sg; s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(p,axis=0).T))]); a=np.broadcast_to(y0,n); b=np.broadcast_to(y1,n); P=np.concatenate([np.column_stack([p[:,0],a,p[:,1]]),np.column_stack([p[:,0],b,p[:,1]])]); k=np.arange(n-1); I=np.concatenate([np.stack([k,k+1,k+n+1],1),np.stack([k,k+n+1,k+n],1)])
    t=np.cross(P[I[0][1]]-P[I[0][0]],P[I[0][2]]-P[I[0][0]]); I=I if t[0]*N[0,0]+t[2]*N[0,1]>0 else I[:,[0,2,1]]; N3=np.column_stack([N[:,0],np.zeros(n),N[:,1]]); m.add(P,np.concatenate([N3,N3]),np.concatenate([np.column_stack([s*sg+uo,-a+vo]),np.column_stack([s*sg+uo,-b+vo])]),I,mat,c,**({} if solid is None else {'solid':solid}))
    if m._solid and solid is not False: m.wtri(P,np.concatenate([I,I[:,[0,2,1]]]),m._solid)
def lines(g):
    """LineStrings of any geometry"""
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    return [q for h in getattr(g,'geoms',[]) for q in lines(h)]
def fan_rail(m,path,h=1.05,every=2.1,mat='metal_paint~25282B',bars=8,seed=0):
    """black park railing: posts, two top rails, foot rail, bars leaning like a fan (every other panel mirrored). path = [(x,y,z)]"""
    p=np.asarray(path,float); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(p[:,[0,2]],axis=0),axis=1))]); n=max(1,round(s[-1]/every)); q=np.stack([np.interp(np.linspace(0,s[-1],n+1),s,p[:,k]) for k in range(3)],1)
    from kit import MID,NEAR
    with m.nosolid():
        for x,y,z in q: m.cyl(x,z,.030,y-.25,y+h+.03,mat,n=8)
        for f,r in((h,.024),(h-.16,.014),(.12,.014)): m.tube(q+[0,f,0],r,mat,n=6)
        with m.lod(MID):
            for k,(a,b) in enumerate(zip(q[:-1],q[1:])):
                for j in range(bars):
                    t=(j+.5)/bars; u=.5+(t-.5)*.42 if k%2 else t; v=t if k%2 else .5+(t-.5)*.42; m.tube([a+(b-a)*u+[0,.12,0],a+(b-a)*v+[0,h-.16,0]],.008,mat,n=4,cap=False)
    k=np.arange(n); P=np.concatenate([q-[0,.3,0],q+[0,h,0]]); I=np.concatenate([np.stack([k,k+1,k+n+2],1),np.stack([k,k+n+2,k+n+1],1)]); m.wtri(P,np.concatenate([I,I[:,[0,2,1]]]),'metal')
