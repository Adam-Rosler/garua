"""Right-triangulated irregular network (Evans et al. 1998 / 'martini'): crack-free adaptive mesh of a (2^k+1)^2 height grid. Vectorised."""
import numpy as np
def errors(h,extra=None):
    """hierarchical error per grid vertex; extra: own-error floor per vertex (np.inf forces full resolution there)"""
    n=h.shape[0]; assert h.shape[0]==h.shape[1] and (n-1)&(n-2)==0; E=np.zeros_like(h) if extra is None else extra.astype(np.float32).copy(); s=1; N=n-1
    while s<N:
        d=2*s
        # hypotenuse along x: (odd s, multiple of 2s), then along z
        a=np.abs((h[0::d,0:N:d]+h[0::d,d::d])*.5-h[0::d,s::d]); b=np.abs((h[0:N:d,0::d]+h[d::d,0::d])*.5-h[s::d,0::d]); Ex=E[0::d,s::d]; Ez=E[s::d,0::d]; np.maximum(Ex,a,out=Ex); np.maximum(Ez,b,out=Ez)
        if s>1:                                                                                   # children: centres of half size cells
            c=E[s//2::s,s//2::s]; m=c.shape[0]                                                    # centres at (i+.5)*s
            # x-edge midpoint (row j*d, col (2i+1)*s): neighbours rows j*d±s/2, cols (2i+1)s±s/2
            p=np.pad(c,1,constant_values=0); R=np.arange(Ex.shape[0])*2; C=np.arange(Ex.shape[1])*2
            for dr in(0,1):
                for dc in(1,2): np.maximum(Ex,p[np.ix_(R+dr,C+dc)],out=Ex)
            R=np.arange(Ez.shape[0])*2; C=np.arange(Ez.shape[1])*2
            for dr in(1,2):
                for dc in(0,1): np.maximum(Ez,p[np.ix_(R+dr,C+dc)],out=Ez)
        # diagonal hypotenuse midpoints = centres of the 2s cells
        m=N//d; i=np.arange(m); par=((i[:,None]+i[None])&1)==0; A=h[0:N:d,0:N:d]; B=h[d::d,d::d]; C_=h[0:N:d,d::d]; D=h[d::d,0:N:d]; ctr=h[s::d,s::d]
        e=np.where(par,np.abs((A+B)*.5-ctr),np.abs((C_+D)*.5-ctr)); Ec=E[s::d,s::d]; np.maximum(Ec,e,out=Ec)
        np.maximum(Ec,E[0:N:d,s::d],out=Ec); np.maximum(Ec,E[d::d,s::d],out=Ec); np.maximum(Ec,E[s::d,0:N:d],out=Ec); np.maximum(Ec,E[s::d,d::d],out=Ec); s=d
    return E
def mesh(E,tol):
    """triangles (m,3,2) int grid coordinates (col,row), counter-clockwise seen from above with +z down the rows. tol: float or per-vertex array"""
    N=E.shape[0]-1; T=np.array([[0,0,N,N,N,0],[N,N,0,0,0,N]],np.int32); out=[]; tol=np.broadcast_to(tol,E.shape)
    while len(T):
        ax,az,bx,bz,cx,cz=T.T; mx=(ax+bx)>>1; mz=(az+bz)>>1; leaf=(np.abs(ax-cx)+np.abs(az-cz))<=1; sp=(~leaf)&(E[mz,mx]>tol[mz,mx]); q=T[~sp]
        out.append(q); a,b,c,d,e,f,mx,mz=(v[sp] for v in(ax,az,bx,bz,cx,cz,mx,mz)); T=np.concatenate([np.stack([e,f,a,b,mx,mz],1),np.stack([c,d,e,f,mx,mz],1)])
    q=np.concatenate(out).reshape(-1,3,2); a=q[:,1]-q[:,0]; b=q[:,2]-q[:,0]; f=(a[:,0]*b[:,1]-a[:,1]*b[:,0])>0; q[f]=q[f][:,::-1]; return q
def index(tri):
    """(verts (n,2), idx (m,3))"""
    f=tri.reshape(-1,2); k=f[:,1].astype(np.int64)*65536+f[:,0]; u,i,inv=np.unique(k,return_index=True,return_inverse=True); return f[i],inv.reshape(-1,3).astype(np.uint32)
if __name__=='__main__':
    n=257; y,x=np.mgrid[0:n,0:n]; h=(np.sin(x/20)*5+np.cos(y/31)*8+np.hypot(x-90,y-40)*.05).astype(np.float32); E=errors(h); 
    for tol in(.01,.1,.5): 
        t=mesh(E,tol); v,i=index(t); a=v[i]; ar=np.abs((a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0]))/2; print(tol,len(t),ar.sum(),(n-1)**2)
        # T-junction test: no vertex lies on the inside of another triangle's edge
        S=set(map(tuple,v)); bad=0
        for tr in t[:4000]:
            for p,q in((0,1),(1,2),(2,0)):
                m=(tr[p]+tr[q]); 
                if (m%2==0).all() and (int(m[0]//2),int(m[1]//2)) in S and max(abs(tr[p]-tr[q]))>1: bad+=1
        print('t-junctions',bad)
