"""Terrain access for the landmarks (geo/build/dtm.npz) + helpers for patches that must meet the terrain."""
import os,functools,numpy as np,sites
from sites import wf
from scipy.ndimage import map_coordinates
@functools.lru_cache(None)
def dtm(): d=np.load(wf.path('geo/build/dtm.npz')); return d['h'].astype(np.float64),float(d['x0']),float(d['z0']),float(d['step'])
def H(x,z):
    """bilinear terrain height at world x,z (arrays ok)"""
    h,x0,z0,s=dtm(); x=np.asarray(x,float); z=np.asarray(z,float); r=map_coordinates(h,[((z-z0)/s).ravel(),((x-x0)/s).ravel()],order=1,mode='nearest').reshape(x.shape); return r if r.ndim else float(r)
def local(s,y0=0.):
    """height function in a landmark's local plan coordinates (minus y0)"""
    def f(lx,lz): lx=np.asarray(lx,float); w=sites.l2w(s,np.column_stack([lx.ravel(),np.asarray(lz,float).ravel()])); r=np.asarray(H(w[:,0],w[:,1]))-y0; return r.reshape(lx.shape)
    return f
def harmonic(poly,fb,step=2.,iters=4000,fixed=None):
    """smooth height field inside a polygon (local coords) that equals fb(x,z) on/outside its boundary; fixed: [(poly,y)] interior constraints. -> interpolator f(x,z)"""
    import shapely; x0,z0,x1,z1=poly.bounds; xs=np.arange(x0-2*step,x1+3*step,step); zs=np.arange(z0-2*step,z1+3*step,step); X,Z=np.meshgrid(xs,zs); ins=shapely.contains_xy(poly.buffer(-step*.6),X,Z); A=fb(X,Z); A=np.where(ins,A[~ins].mean() if (~ins).any() else 0,A); fx=np.zeros_like(ins)
    for p,y in(fixed or []): m=shapely.contains_xy(p,X,Z); A[m]=y(X[m],Z[m]) if callable(y) else y; fx|=m
    free=ins&~fx; from scipy.sparse import coo_matrix; from scipy.sparse.linalg import spsolve; n=int(free.sum()); 
    if n:
        k=-np.ones(A.shape,int); k[free]=np.arange(n); r,c=np.where(free); row,col,val,b=[np.arange(n)],[np.arange(n)],[np.full(n,4.)],np.zeros(n)
        for dr,dc in((0,1),(0,-1),(1,0),(-1,0)): q=k[r+dr,c+dc]; m=q>=0; row.append(np.arange(n)[m]); col.append(q[m]); val.append(np.full(m.sum(),-1.)); b[~m]+=A[r+dr,c+dc][~m]
        A[free]=spsolve(coo_matrix((np.concatenate(val),(np.concatenate(row),np.concatenate(col))),shape=(n,n)).tocsc(),b)
    def f(x,z): x=np.asarray(x,float); return map_coordinates(A,[((np.asarray(z,float)-zs[0])/step).ravel(),((x-xs[0])/step).ravel()],order=1,mode='nearest').reshape(x.shape)
    return f
